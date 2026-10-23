import { Router } from "express";
import { Op } from "sequelize";
import { addMonths, format } from "date-fns";
import isAuth, { isSuper } from "../middleware/isAuth.js";
import AppError from "../errors/AppError.js";
import Company from "../models/Company.js";
import Plan from "../models/Plan.js";
import User from "../models/User.js";
import Invoice from "../models/Invoice.js";
import Announcement from "../models/Announcement.js";
import { ensureCompanySettings } from "../helpers/DefaultSettings.js";
import { emitToCompany, getIO } from "../libs/socket.js";

const routes = Router();

const RECURRENCE_MONTHS: Record<string, number> = { monthly: 1, bimonthly: 2, quarterly: 3, semester: 6, yearly: 12 };

// ---------- Planos ----------
routes.get("/plans/list", async (_req, res) => {
  // Público: usado no cadastro (somente planos públicos)
  res.json(await Plan.findAll({ where: { isPublic: true }, order: [["value", "ASC"]] }));
});

routes.get("/plans/all", isAuth, isSuper, async (_req, res) => {
  res.json(await Plan.findAll({ order: [["id", "ASC"]] }));
});

routes.post("/plans", isAuth, isSuper, async (req, res) => {
  res.json(await Plan.create(req.body));
});

routes.put("/plans/:id", isAuth, isSuper, async (req, res) => {
  const plan = await Plan.findByPk(Number(req.params.id));
  if (!plan) throw new AppError("ERR_NO_PLAN_FOUND", 404);
  res.json(await plan.update(req.body));
});

routes.delete("/plans/:id", isAuth, isSuper, async (req, res) => {
  if (await Company.count({ where: { planId: Number(req.params.id) } })) throw new AppError("ERR_PLAN_IN_USE");
  await Plan.destroy({ where: { id: Number(req.params.id) } });
  res.json({ message: "deleted" });
});

// ---------- Empresas (super admin) ----------
routes.get("/companies/list", isAuth, isSuper, async (req, res) => {
  const search = String(req.query.searchParam ?? "").trim();
  const companies = await Company.findAll({
    where: search ? { [Op.or]: [{ name: { [Op.iLike]: `%${search}%` } }, { email: { [Op.iLike]: `%${search}%` } }] } : {},
    include: [{ model: Plan, as: "plan" }],
    order: [["id", "ASC"]]
  });
  res.json(companies);
});

routes.get("/companies/listPlan/:companyId", isAuth, async (req, res) => {
  const companyId = Number(req.params.companyId);
  if (companyId !== req.user.companyId && !req.user.super) throw new AppError("ERR_NO_PERMISSION", 403);
  const company = await Company.findByPk(companyId, { include: [{ model: Plan, as: "plan" }] });
  res.json(company);
});

routes.get("/companiesPlan", isAuth, async (req, res) => {
  const company = await Company.findByPk(req.user.companyId, { include: [{ model: Plan, as: "plan" }] });
  res.json(company);
});

routes.post("/companies", isAuth, isSuper, async (req, res) => {
  const { name, email, password, phone, planId, document, dueDate, recurrence, status = true } = req.body;
  if (!name || !email || !password || String(password).length < 6) throw new AppError("ERR_COMPANY_INVALID");
  if (await User.count({ where: { email: String(email).toLowerCase() } })) throw new AppError("ERR_DUPLICATED_EMAIL");
  const company = await Company.create({
    name, email, phone, planId, document, status, recurrence: recurrence ?? "monthly",
    dueDate: dueDate || format(addMonths(new Date(), 1), "yyyy-MM-dd")
  });
  await ensureCompanySettings(company.id);
  await User.create({
    name: "Admin", email: String(email).toLowerCase(), password, profile: "admin", companyId: company.id,
    allTicket: "enabled", allHistoric: "enabled", allUserChat: "enabled", showDashboard: "enabled",
    allowRealTime: "enabled", allowConnections: "enabled", showCampaign: "enabled", showFlow: "enabled"
  });
  res.json(company);
});

routes.put("/companies/:id", isAuth, isSuper, async (req, res) => {
  const company = await Company.findByPk(Number(req.params.id));
  if (!company) throw new AppError("ERR_NO_COMPANY_FOUND", 404);
  const fields = ["name", "phone", "planId", "document", "status", "dueDate", "recurrence"];
  await company.update(Object.fromEntries(fields.filter(f => req.body[f] !== undefined).map(f => [f, req.body[f]])));
  emitToCompany(company.id, `company-${company.id}-company`, { action: "update", company });
  res.json(company);
});

routes.delete("/companies/:id", isAuth, isSuper, async (req, res) => {
  const id = Number(req.params.id);
  if (id === 1) throw new AppError("ERR_NO_PERMISSION", 403);
  await Company.destroy({ where: { id } });
  res.json({ message: "deleted" });
});

// Gerar Fatura
routes.post("/companies/:id/generate-invoice", isAuth, isSuper, async (req, res) => {
  const company = await Company.findByPk(Number(req.params.id), { include: [{ model: Plan, as: "plan" }] });
  if (!company) throw new AppError("ERR_NO_COMPANY_FOUND", 404);
  const invoice = await Invoice.create({
    companyId: company.id,
    detail: company.plan?.name ?? "Plano",
    value: company.plan?.value ?? "0",
    dueDate: company.dueDate,
    status: "open",
    users: company.plan?.users,
    connections: company.plan?.connections,
    queues: company.plan?.queues
  });
  emitToCompany(company.id, `company-${company.id}-payment`, { action: "create", invoice });
  res.json(invoice);
});

// ---------- Financeiro ----------
routes.get("/invoices/all", isAuth, async (req, res) => {
  const where = req.user.super && req.query.all === "true" ? {} : { companyId: req.user.companyId };
  res.json(await Invoice.findAll({ where, include: [{ model: Company, as: "company", attributes: ["id", "name"] }], order: [["dueDate", "DESC"]] }));
});

// Marcar como paga: renova o vencimento conforme a recorrência
routes.post("/invoices/:id/mark-paid", isAuth, isSuper, async (req, res) => {
  const invoice = await Invoice.findByPk(Number(req.params.id));
  if (!invoice) throw new AppError("ERR_NO_INVOICE_FOUND", 404);
  await invoice.update({ status: "paid" });
  const company = await Company.findByPk(invoice.companyId);
  if (company) {
    const months = RECURRENCE_MONTHS[company.recurrence] ?? 1;
    const base = company.dueDate && new Date(company.dueDate) > new Date() ? new Date(`${company.dueDate}T12:00:00`) : new Date();
    await company.update({ dueDate: format(addMonths(base, months), "yyyy-MM-dd"), status: true });
    emitToCompany(company.id, `company-${company.id}-payment`, { action: "paid", invoice, company });
  }
  res.json(invoice);
});

routes.post("/invoices/:id/payment-link", isAuth, async (req, res) => {
  const invoice = await Invoice.findOne({ where: { id: Number(req.params.id), ...(req.user.super ? {} : { companyId: req.user.companyId }) } });
  if (!invoice) throw new AppError("ERR_NO_INVOICE_FOUND", 404);
  // Sem gateway configurado, devolve o link salvo (definido pelo super admin)
  res.json({ paymentLink: invoice.paymentLink ?? null });
});

// ---------- Informativos ----------
routes.get("/announcements/for-company", isAuth, async (_req, res) => {
  res.json(await Announcement.findAll({ where: { status: true }, order: [["priority", "ASC"], ["createdAt", "DESC"]], limit: 20 }));
});

routes.get("/announcements", isAuth, isSuper, async (_req, res) => {
  res.json({ records: await Announcement.findAll({ order: [["createdAt", "DESC"]] }) });
});

routes.post("/announcements", isAuth, isSuper, async (req, res) => {
  const record = await Announcement.create({ ...req.body, companyId: req.user.companyId });
  getIO().of(/^\/\d+$/).emit("company-announcement", { action: "create", record });
  res.json(record);
});

routes.put("/announcements/:id", isAuth, isSuper, async (req, res) => {
  const record = await Announcement.findByPk(Number(req.params.id));
  if (!record) throw new AppError("ERR_NOT_FOUND", 404);
  await record.update(req.body);
  getIO().of(/^\/\d+$/).emit("company-announcement", { action: "update", record });
  res.json(record);
});

routes.delete("/announcements/:id", isAuth, isSuper, async (req, res) => {
  await Announcement.destroy({ where: { id: Number(req.params.id) } });
  getIO().of(/^\/\d+$/).emit("company-announcement", { action: "delete", id: Number(req.params.id) });
  res.json({ message: "deleted" });
});

export default routes;
