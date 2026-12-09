import { Router, Request } from "express";
import { Op } from "sequelize";
import { addDays, addMonths, format } from "date-fns";
import isAuth, { isAdmin, isSuper } from "../middleware/isAuth.js";
import AppError from "../errors/AppError.js";
import { assertStrongPassword, securityLog } from "../helpers/Security.js";
import { countPendingCompanies, notifySuperAdmins } from "../helpers/CompanyApproval.js";
import Company from "../models/Company.js";
import Plan from "../models/Plan.js";
import User from "../models/User.js";
import Invoice from "../models/Invoice.js";
import Announcement from "../models/Announcement.js";
import { ensureCompanySettings } from "../helpers/DefaultSettings.js";
import { emitToCompany, getIO } from "../libs/socket.js";
import { documentoValido, normalizarDocumento } from "../utils/documento.js";

const routes = Router();

// CPF/CNPJ digitado pelo super admin: vazio = sem documento; senão precisa ser válido e é gravado
// sem pontuação e em maiúsculas (CNPJ alfanumérico). Só valida quando o valor muda.
const documentoDigitado = (valor: unknown, atual?: string | null): string | null => {
  const doc = normalizarDocumento(valor);
  if (!doc) return null;
  if (doc !== normalizarDocumento(atual) && !documentoValido(doc)) throw new AppError("ERR_INVALID_DOCUMENT");
  return doc;
};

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
  if (!name || !email || !password) throw new AppError("ERR_COMPANY_INVALID");
  assertStrongPassword(password);
  if (await User.count({ where: { email: String(email).toLowerCase() } })) throw new AppError("ERR_DUPLICATED_EMAIL");
  const company = await Company.create({
    name, email, phone, planId, document: documentoDigitado(document), status, recurrence: recurrence ?? "monthly",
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
  if (req.body.document !== undefined) req.body.document = documentoDigitado(req.body.document, company.document);
  await company.update(Object.fromEntries(fields.filter(f => req.body[f] !== undefined).map(f => [f, req.body[f]])));
  emitToCompany(company.id, `company-${company.id}-company`, { action: "update", company });
  res.json(company);
});

// ---------- Aprovação de novos cadastros (tela pública /signup) ----------
routes.get("/companies/pending-count", isAuth, isSuper, async (_req, res) => {
  res.json({ count: await countPendingCompanies() });
});

routes.post("/companies/:id/approve", isAuth, isSuper, async (req, res) => {
  const company = await Company.findByPk(Number(req.params.id), { include: [{ model: Plan, as: "plan" }] });
  if (!company) throw new AppError("ERR_NO_COMPANY_FOUND", 404);
  // O período de teste conta a partir da aprovação, não do cadastro
  const trialDays = company.plan?.trial ? company.plan.trialDays || 7 : 3;
  const dueDate = company.approvalStatus === "approved" ? company.dueDate : format(addDays(new Date(), trialDays), "yyyy-MM-dd");
  await company.update({ approvalStatus: "approved", approvalAt: new Date(), approvalBy: req.user.id, status: true, dueDate });
  securityLog("company_approved", req, { companyId: company.id });
  await notifySuperAdmins("approved", company);
  res.json(company);
});

routes.post("/companies/:id/reject", isAuth, isSuper, async (req, res) => {
  const company = await Company.findByPk(Number(req.params.id));
  if (!company) throw new AppError("ERR_NO_COMPANY_FOUND", 404);
  if (company.id === 1) throw new AppError("ERR_NO_PERMISSION", 403);
  await company.update({ approvalStatus: "rejected", approvalAt: new Date(), approvalBy: req.user.id });
  // Derruba sessões que existirem (ex.: acesso aprovado e depois recusado)
  await User.unscoped().increment("tokenVersion", { where: { companyId: company.id } });
  securityLog("company_rejected", req, { companyId: company.id });
  await notifySuperAdmins("rejected", company);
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
// Globais (super admin) vão para todas as empresas; os da empresa só para ela
const emitAnnouncement = (record: Announcement, payload: Record<string, unknown>): void => {
  if (record.isGlobal) getIO().of(/^\/\d+$/).emit("company-announcement", payload);
  else emitToCompany(record.companyId, "company-announcement", payload);
};

// Super admin gerencia os globais; admin da empresa gerencia só os da própria empresa
const manageableWhere = (user: Request["user"]) =>
  user.super ? { isGlobal: true } : { isGlobal: false, companyId: user.companyId };

const findManageable = async (id: number, user: Request["user"]): Promise<Announcement> => {
  const record = await Announcement.findOne({ where: { id, ...manageableWhere(user) } });
  if (!record) throw new AppError("ERR_NOT_FOUND", 404);
  return record;
};

const announcementData = (body: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(["priority", "title", "text", "status", "mediaPath", "mediaName"].filter(f => body[f] !== undefined).map(f => [f, body[f]]));

// Sino de informativos: globais + os da empresa do usuário
routes.get("/announcements/for-company", isAuth, async (req, res) => {
  res.json(await Announcement.findAll({
    where: { status: true, [Op.or]: [{ isGlobal: true }, { isGlobal: false, companyId: req.user.companyId }] },
    order: [["priority", "ASC"], ["createdAt", "DESC"]],
    limit: 20
  }));
});

routes.get("/announcements", isAuth, isAdmin, async (req, res) => {
  res.json({ records: await Announcement.findAll({ where: manageableWhere(req.user), order: [["createdAt", "DESC"]] }) });
});

routes.post("/announcements", isAuth, isAdmin, async (req, res) => {
  const record = await Announcement.create({
    ...announcementData(req.body), companyId: req.user.companyId, isGlobal: Boolean(req.user.super)
  });
  emitAnnouncement(record, { action: "create", record });
  res.json(record);
});

routes.put("/announcements/:id", isAuth, isAdmin, async (req, res) => {
  const record = await findManageable(Number(req.params.id), req.user);
  await record.update(announcementData(req.body));
  emitAnnouncement(record, { action: "update", record });
  res.json(record);
});

routes.delete("/announcements/:id", isAuth, isAdmin, async (req, res) => {
  const record = await findManageable(Number(req.params.id), req.user);
  await record.destroy();
  emitAnnouncement(record, { action: "delete", id: record.id });
  res.json({ message: "deleted" });
});

export default routes;
