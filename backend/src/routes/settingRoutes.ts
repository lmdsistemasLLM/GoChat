import { Router } from "express";
import isAuth, { isAdmin } from "../middleware/isAuth.js";
import AppError from "../errors/AppError.js";
import Setting from "../models/Setting.js";
import TicketFinalizationReason from "../models/TicketFinalizationReason.js";
import { DEFAULT_SETTINGS, ensureCompanySettings } from "../helpers/DefaultSettings.js";
import { emitToCompany } from "../libs/socket.js";

const routes = Router();

routes.get("/settings", isAuth, async (req, res) => {
  await ensureCompanySettings(req.user.companyId);
  const settings = await Setting.findAll({ where: { companyId: req.user.companyId }, order: [["key", "ASC"]] });
  res.json(settings);
});

routes.get("/settings/:key", isAuth, async (req, res) => {
  const setting = await Setting.findOne({ where: { companyId: req.user.companyId, key: req.params.key } });
  res.json(setting ?? { key: req.params.key, value: DEFAULT_SETTINGS[String(req.params.key)] ?? "" });
});

// Selects da aba OPÇÕES salvam ao alterar
routes.put("/settings/:key", isAuth, isAdmin, async (req, res) => {
  const key = String(req.params.key);
  if (key === "userCreation" && !req.user.super) throw new AppError("ERR_NO_PERMISSION", 403);
  const [setting] = await Setting.findOrCreate({
    where: { companyId: req.user.companyId, key },
    defaults: { key, value: String(req.body.value ?? ""), companyId: req.user.companyId }
  });
  await setting.update({ value: String(req.body.value ?? "") });
  emitToCompany(req.user.companyId, `company-${req.user.companyId}-settings`, { action: "update", setting });
  res.json(setting);
});

// Configuração pública usada no login/cadastro (criação de usuário habilitada?)
routes.get("/public-settings/:key", async (req, res) => {
  const allowed = ["userCreation", "appName", "primaryColorLight", "primaryColorDark"];
  if (!allowed.includes(String(req.params.key))) throw new AppError("ERR_NO_PERMISSION", 403);
  const setting = await Setting.findOne({ where: { companyId: 1, key: req.params.key } });
  res.json(setting?.value ?? DEFAULT_SETTINGS[String(req.params.key)] ?? null);
});

// Motivos de finalização (aba MOTIVOS)
routes.get("/ticketFinalizationReasons", isAuth, async (req, res) => {
  const reasons = await TicketFinalizationReason.findAll({ where: { companyId: req.user.companyId }, order: [["name", "ASC"]] });
  res.json(reasons);
});

routes.post("/ticketFinalizationReasons", isAuth, isAdmin, async (req, res) => {
  if (!req.body.name) throw new AppError("ERR_REASON_INVALID");
  const reason = await TicketFinalizationReason.create({ name: req.body.name, companyId: req.user.companyId });
  res.json(reason);
});

routes.put("/ticketFinalizationReasons/:id", isAuth, isAdmin, async (req, res) => {
  const reason = await TicketFinalizationReason.findOne({ where: { id: Number(req.params.id), companyId: req.user.companyId } });
  if (!reason) throw new AppError("ERR_REASON_NOT_FOUND", 404);
  await reason.update({ name: req.body.name });
  res.json(reason);
});

routes.delete("/ticketFinalizationReasons/:id", isAuth, isAdmin, async (req, res) => {
  await TicketFinalizationReason.destroy({ where: { id: Number(req.params.id), companyId: req.user.companyId } });
  res.json({ message: "deleted" });
});

export default routes;
