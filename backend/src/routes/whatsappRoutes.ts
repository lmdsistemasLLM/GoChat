import { Router } from "express";
import { Op } from "sequelize";
import crypto from "crypto";
import isAuth, { isAdmin, isSuper } from "../middleware/isAuth.js";
import AppError from "../errors/AppError.js";
import Whatsapp from "../models/Whatsapp.js";
import Queue from "../models/Queue.js";
import WhatsappQueue from "../models/WhatsappQueue.js";
import Company from "../models/Company.js";
import Plan from "../models/Plan.js";
import Ticket from "../models/Ticket.js";
import User from "../models/User.js";
import { StartWhatsAppSession } from "../services/WbotServices/StartWhatsAppSession.js";
import { deleteSessionFiles, getWbot, hasWbot, removeWbot } from "../libs/wbot.js";
import { emitToCompany } from "../libs/socket.js";
import { DEFAULT_SCHEDULES } from "../helpers/Schedules.js";
import { listTemplates } from "../services/WhatsappOficial/OficialApi.js";
import logger from "../utils/logger.js";

const routes = Router();

const queueInclude = { model: Queue, as: "queues", attributes: ["id", "name", "color", "greetingMessage", "orderQueue"], through: { attributes: [] } };

const emitWhatsapp = (whatsapp: Whatsapp, action = "update"): void => {
  emitToCompany(whatsapp.companyId, `company-${whatsapp.companyId}-whatsapp`, { action, whatsapp, whatsappId: whatsapp.id });
  emitToCompany(whatsapp.companyId, `company-${whatsapp.companyId}-whatsappSession`, { action, session: whatsapp });
};

const checkConnectionsPermission = async (userId: number): Promise<void> => {
  const user = await User.findByPk(userId);
  if (user && user.profile !== "admin" && !user.super && user.allowConnections !== "enabled") {
    throw new AppError("ERR_NO_PERMISSION", 403);
  }
};

const findWhatsapp = async (id: number, companyId: number): Promise<Whatsapp> => {
  const whatsapp = await Whatsapp.findOne({ where: { id, companyId }, include: [queueInclude] });
  if (!whatsapp) throw new AppError("ERR_NO_WAPP_FOUND", 404);
  return whatsapp;
};

const setQueues = async (whatsapp: Whatsapp, queueIds?: number[]): Promise<void> => {
  if (!Array.isArray(queueIds)) return;
  await WhatsappQueue.destroy({ where: { whatsappId: whatsapp.id } });
  await WhatsappQueue.bulkCreate(queueIds.map(queueId => ({ whatsappId: whatsapp.id, queueId })));
};

// Foi informado tempo para redirecionar fila, porém não foi selecionada fila (whatsappModal.errorSendQueue)
const validate = (data: Record<string, any>, queueCount: number): void => {
  if (Number(data.timeSendQueue) > 0 && !data.sendIdQueue) throw new AppError("ERR_SEND_QUEUE_REQUIRED");
  if (queueCount > 1 && data.greetingMessage !== undefined && !String(data.greetingMessage ?? "").trim()) {
    throw new AppError("ERR_WAPP_GREETING_REQUIRED");
  }
};

routes.get("/whatsapp", isAuth, async (req, res) => {
  const whatsapps = await Whatsapp.findAll({
    where: { companyId: req.user.companyId },
    include: [queueInclude],
    attributes: { exclude: ["session", "send_token"] },
    order: [["id", "ASC"]]
  });
  res.json(whatsapps);
});

routes.get("/whatsapp/filter", isAuth, async (req, res) => {
  const whatsapps = await Whatsapp.findAll({
    where: { companyId: req.user.companyId, ...(req.query.session ? { status: "CONNECTED" } : {}) },
    attributes: ["id", "name", "status", "channel", "number", "color"],
    order: [["name", "ASC"]]
  });
  res.json(whatsapps);
});

// Super admin: Gerenciar conexões (todas as empresas)
routes.get("/whatsapp/all", isAuth, isSuper, async (_req, res) => {
  const whatsapps = await Whatsapp.findAll({
    include: [{ model: Company, as: "company", attributes: ["id", "name"] }],
    attributes: { exclude: ["session", "send_token", "qrcode"] },
    order: [["companyId", "ASC"], ["id", "ASC"]]
  });
  res.json(whatsapps);
});

routes.get("/whatsapp/:whatsappId", isAuth, async (req, res) => {
  const whatsapp = await findWhatsapp(Number(req.params.whatsappId), req.user.companyId);
  const json = whatsapp.toJSON() as Record<string, unknown>;
  delete json.session;
  if (!json.schedules || (json.schedules as unknown[]).length === 0) json.schedules = DEFAULT_SCHEDULES;
  res.json(json);
});

routes.post("/whatsapp", isAuth, async (req, res) => {
  await checkConnectionsPermission(req.user.id);
  const { companyId } = req.user;
  const company = await Company.findByPk(companyId, { include: [{ model: Plan, as: "plan" }] });
  const count = await Whatsapp.count({ where: { companyId } });
  if (company?.plan && count >= company.plan.connections) throw new AppError("ERR_CONNECTION_LIMIT", 400);

  const { queueIds = [], ...data } = req.body;
  validate(data, queueIds.length);

  const hasDefault = await Whatsapp.count({ where: { companyId, isDefault: true } });
  const isDefault = data.isDefault || !hasDefault;
  if (isDefault) await Whatsapp.update({ isDefault: false }, { where: { companyId } });

  const channel = data.isOficial ? "whatsapp_oficial" : data.channel ?? "whatsapp";
  const whatsapp = await Whatsapp.create({
    ...data,
    channel,
    isDefault,
    companyId,
    status: channel === "whatsapp_oficial" ? "CONNECTED" : "OPENING",
    token: data.token || crypto.randomBytes(16).toString("hex"),
    schedules: data.schedules?.length ? data.schedules : DEFAULT_SCHEDULES
  });
  await setQueues(whatsapp, queueIds);
  const full = await findWhatsapp(whatsapp.id, companyId);
  emitWhatsapp(full, "update");

  if (channel === "whatsapp") StartWhatsAppSession(full).catch(err => logger.error({ err }, "start session"));
  res.status(200).json(full);
});

routes.put("/whatsapp/:whatsappId", isAuth, async (req, res) => {
  await checkConnectionsPermission(req.user.id);
  const whatsapp = await findWhatsapp(Number(req.params.whatsappId), req.user.companyId);
  const { queueIds, ...data } = req.body;
  validate(data, Array.isArray(queueIds) ? queueIds.length : whatsapp.queues.length);
  delete data.session;
  delete data.status;
  delete data.qrcode;
  delete data.companyId;

  if (data.isDefault) {
    await Whatsapp.update({ isDefault: false }, { where: { companyId: req.user.companyId, id: { [Op.ne]: whatsapp.id } } });
  } else if (data.isDefault === false && whatsapp.isDefault) {
    const others = await Whatsapp.count({ where: { companyId: req.user.companyId, id: { [Op.ne]: whatsapp.id } } });
    if (others === 0) throw new AppError("ERR_NO_OTHER_WHATSAPP");
  }

  // Ativar importação exige ler o QR Code novamente (whatsappModal.importAlert)
  const importChanged = data.importOldMessagesEnable && !whatsapp.importOldMessagesEnable;
  await whatsapp.update(data);
  await setQueues(whatsapp, queueIds);
  if (importChanged && hasWbot(whatsapp.id)) {
    await removeWbot(whatsapp.id, true);
    deleteSessionFiles(whatsapp.id);
    StartWhatsAppSession(whatsapp).catch(() => undefined);
  }

  const full = await findWhatsapp(whatsapp.id, req.user.companyId);
  emitWhatsapp(full);
  res.json(full);
});

// Contatos, usuários, agendamentos, campanhas etc. guardam a conexão sem ON DELETE: desvincula
// (SET NULL) antes de excluir, senão o Postgres recusa e a tela mostra "Erro interno".
// Tickets da conexão são apagados em cascata (com mensagens), como no Whaticket.
const destroyWhatsapp = async (whatsapp: Whatsapp): Promise<void> => {
  const sequelize = Whatsapp.sequelize!;
  await sequelize.transaction(async transaction => {
    const replacements = { id: whatsapp.id };
    const [refs] = await sequelize.query(
      `SELECT c.conrelid::regclass::text AS tbl, a.attname AS col
         FROM pg_constraint c
         JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
        WHERE c.contype = 'f' AND c.confrelid = '"Whatsapps"'::regclass AND c.confdeltype IN ('a', 'r')`,
      { transaction }
    ) as [{ tbl: string; col: string }[], unknown];
    for (const { tbl, col } of refs) {
      await sequelize.query(`UPDATE ${tbl} SET "${col}" = NULL WHERE "${col}" = :id`, { replacements, transaction });
    }
    // Agendamentos apontam para tickets que serão apagados em cascata
    await sequelize.query(
      `UPDATE "Schedules" SET "ticketId" = NULL WHERE "ticketId" IN (SELECT id FROM "Tickets" WHERE "whatsappId" = :id)`,
      { replacements, transaction }
    );
    await whatsapp.destroy({ transaction });
  });
};

routes.delete("/whatsapp/:whatsappId", isAuth, isAdmin, async (req, res) => {
  const whatsapp = await findWhatsapp(Number(req.params.whatsappId), req.user.companyId);
  const ticketCount = await Ticket.count({ where: { whatsappId: whatsapp.id, status: { [Op.in]: ["open", "pending"] } } });
  if (ticketCount > 0) throw new AppError("ERR_WAPP_HAS_OPEN_TICKETS");
  if (hasWbot(whatsapp.id)) await removeWbot(whatsapp.id, true);
  deleteSessionFiles(whatsapp.id);
  await destroyWhatsapp(whatsapp);
  emitToCompany(req.user.companyId, `company-${req.user.companyId}-whatsapp`, { action: "delete", whatsappId: whatsapp.id });
  res.json({ message: "Whatsapp deleted." });
});

// ---- Sessão (QR Code / pairing code) ----
routes.post("/whatsappsession/:whatsappId", isAuth, async (req, res) => {
  await checkConnectionsPermission(req.user.id);
  const whatsapp = await findWhatsapp(Number(req.params.whatsappId), req.user.companyId);
  if (!hasWbot(whatsapp.id)) await StartWhatsAppSession(whatsapp);
  res.json({ message: "Starting session." });
});

// Novo QR CODE
routes.put("/whatsappsession/:whatsappId", isAuth, async (req, res) => {
  await checkConnectionsPermission(req.user.id);
  const whatsapp = await findWhatsapp(Number(req.params.whatsappId), req.user.companyId);
  if (hasWbot(whatsapp.id)) await removeWbot(whatsapp.id, false);
  deleteSessionFiles(whatsapp.id);
  await whatsapp.update({ retries: 0, qrcode: "", session: "" });
  await StartWhatsAppSession(whatsapp);
  res.json({ message: "Starting session." });
});

routes.post("/whatsappsession/:whatsappId/pairing-code", isAuth, async (req, res) => {
  await checkConnectionsPermission(req.user.id);
  const whatsapp = await findWhatsapp(Number(req.params.whatsappId), req.user.companyId);
  const phone = String(req.body.phoneNumber ?? req.body.number ?? "").replace(/\D/g, "");
  if (phone.length < 10) throw new AppError("ERR_WAPP_INVALID_CONTACT");
  if (hasWbot(whatsapp.id)) await removeWbot(whatsapp.id, false);
  deleteSessionFiles(whatsapp.id);
  await whatsapp.update({ retries: 0, qrcode: "" });
  await StartWhatsAppSession(whatsapp, phone);
  res.json({ message: "Pairing code requested." });
});

// Desconectar
routes.delete("/whatsappsession/:whatsappId", isAuth, async (req, res) => {
  await checkConnectionsPermission(req.user.id);
  const whatsapp = await findWhatsapp(Number(req.params.whatsappId), req.user.companyId);
  await whatsapp.update({ status: "DISCONNECTED", qrcode: "", pairingCode: "", session: "" });
  if (hasWbot(whatsapp.id)) await removeWbot(whatsapp.id, true);
  deleteSessionFiles(whatsapp.id);
  emitWhatsapp(whatsapp);
  res.json({ message: "Session disconnected." });
});

// Reiniciar Conexões
routes.post("/whatsapp-restart", isAuth, async (req, res) => {
  await checkConnectionsPermission(req.user.id);
  const whatsapps = await Whatsapp.findAll({ where: { companyId: req.user.companyId, channel: "whatsapp" } });
  for (const whatsapp of whatsapps) {
    if (whatsapp.status === "DISCONNECTED") continue;
    if (hasWbot(whatsapp.id)) await removeWbot(whatsapp.id, false);
    StartWhatsAppSession(whatsapp).catch(() => undefined);
  }
  res.json({ message: "Whatsapp restart." });
});

// Latência / health score do card de conexões
routes.get("/whatsapp/:whatsappId/health", isAuth, async (req, res) => {
  const whatsapp = await findWhatsapp(Number(req.params.whatsappId), req.user.companyId);
  let latency: number | null = null;
  if (whatsapp.status === "CONNECTED" && hasWbot(whatsapp.id)) {
    const started = Date.now();
    await getWbot(whatsapp.id).fetchStatus(getWbot(whatsapp.id).user?.id ?? "").catch(() => undefined);
    latency = Date.now() - started;
  }
  const healthScore = whatsapp.status !== "CONNECTED" ? 0 : latency === null ? 80 : latency < 800 ? 100 : latency < 2000 ? 85 : 60;
  await whatsapp.update({ latency, healthScore, lastSync: new Date() });
  res.json({ latency, healthScore, lastSync: whatsapp.lastSync, sentMessages: whatsapp.sentMessages, receivedMessages: whatsapp.receivedMessages });
});

// Templates da API Oficial (template-manager)
routes.get("/whatsapp/sync-templates/:whatsappId", isAuth, async (req, res) => {
  const whatsapp = await Whatsapp.findOne({ where: { id: Number(req.params.whatsappId), companyId: req.user.companyId } });
  if (!whatsapp) throw new AppError("ERR_NO_WAPP_FOUND", 404);
  res.json(await listTemplates(whatsapp));
});

export default routes;
