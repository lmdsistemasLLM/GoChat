import { Router } from "express";
import { Op } from "sequelize";
import multer from "multer";
import fs from "fs";
import path from "path";
import isAuth from "../middleware/isAuth.js";
import uploadConfig, { companyFolder } from "../config/upload.js";
import AppError from "../errors/AppError.js";
import QuickMessage from "../models/QuickMessage.js";
import User from "../models/User.js";
import { emitToCompany } from "../libs/socket.js";
import { pagination } from "../helpers/Query.js";

const routes = Router();
const upload = multer(uploadConfig);

// Nome do evento conforme o bundle original: company-{id}-quickemessage
const emitQuick = (companyId: number, action: string, record: unknown, id?: number): void => {
  emitToCompany(companyId, `company-${companyId}-quickemessage`, { action, record, id });
};

const visibleWhere = (userId: number, companyId: number) => ({
  companyId,
  [Op.or]: [{ userId }, { visao: true }, { geral: true }]
});

const findQuick = async (id: number, companyId: number): Promise<QuickMessage> => {
  const quick = await QuickMessage.findOne({ where: { id, companyId } });
  if (!quick) throw new AppError("ERR_NO_QUICKMESSAGE_FOUND", 404);
  return quick;
};

// Só o dono edita, a menos que "Permitir editar" (geral) esteja marcado
const canEdit = (quick: QuickMessage, userId: number, profile: string): boolean =>
  quick.userId === userId || quick.geral || profile === "admin";

routes.get("/quick-messages", isAuth, async (req, res) => {
  const { limit, offset } = pagination(req, 20);
  const search = String(req.query.searchParam ?? "").trim();
  const where = {
    [Op.and]: [
      visibleWhere(req.user.id, req.user.companyId),
      ...(search ? [{ [Op.or]: [{ shortcode: { [Op.iLike]: `%${search}%` } }, { message: { [Op.iLike]: `%${search}%` } }] }] : [])
    ]
  };
  const { count, rows } = await QuickMessage.findAndCountAll({
    where, limit, offset, order: [["shortcode", "ASC"]],
    include: [{ model: User, as: "user", attributes: ["id", "name"] }]
  });
  res.json({ records: rows, count, hasMore: count > offset + rows.length });
});

// Lista para o "/" do campo de mensagem
routes.get("/quick-messages/list", isAuth, async (req, res) => {
  const records = await QuickMessage.findAll({ where: visibleWhere(req.user.id, req.user.companyId), order: [["shortcode", "ASC"]] });
  res.json(records);
});

routes.get("/quick-messages/:id", isAuth, async (req, res) => {
  res.json(await findQuick(Number(req.params.id), req.user.companyId));
});

routes.post("/quick-messages", isAuth, async (req, res) => {
  const { shortcode, message, geral = false, visao = true } = req.body;
  if (!shortcode) throw new AppError("ERR_QUICKMESSAGE_INVALID");
  const record = await QuickMessage.create({ shortcode, message, geral, visao, userId: req.user.id, companyId: req.user.companyId });
  emitQuick(req.user.companyId, "create", record, record.id);
  res.json(record);
});

routes.put("/quick-messages/:id", isAuth, async (req, res) => {
  const record = await findQuick(Number(req.params.id), req.user.companyId);
  if (!canEdit(record, req.user.id, req.user.profile)) throw new AppError("ERR_NO_PERMISSION", 403);
  const { shortcode, message, geral, visao } = req.body;
  await record.update({ shortcode, message, geral, visao });
  emitQuick(req.user.companyId, "update", record, record.id);
  res.json(record);
});

routes.delete("/quick-messages/:id", isAuth, async (req, res) => {
  const record = await findQuick(Number(req.params.id), req.user.companyId);
  if (!canEdit(record, req.user.id, req.user.profile)) throw new AppError("ERR_NO_PERMISSION", 403);
  await record.destroy();
  emitQuick(req.user.companyId, "delete", null, record.id);
  res.json({ message: "Quick message deleted" });
});

const attach = async (id: number, companyId: number, file?: Express.Multer.File): Promise<QuickMessage> => {
  const record = await findQuick(id, companyId);
  if (!file) throw new AppError("ERR_NO_FILE");
  await record.update({ mediaPath: file.filename, mediaName: Buffer.from(file.originalname, "latin1").toString("utf8") });
  emitQuick(companyId, "update", record, record.id);
  return record;
};

routes.post("/quick-messages/:id/media-upload", isAuth, upload.single("file"), async (req, res) => {
  res.json(await attach(Number(req.params.id), req.user.companyId, req.file));
});

routes.post("/quick-messages/:id/audio-upload", isAuth, upload.single("file"), async (req, res) => {
  res.json(await attach(Number(req.params.id), req.user.companyId, req.file));
});

routes.delete("/quick-messages/:id/media-upload", isAuth, async (req, res) => {
  const record = await findQuick(Number(req.params.id), req.user.companyId);
  const file = record.getDataValue("mediaPath");
  if (file) fs.rmSync(path.join(companyFolder(req.user.companyId), file), { force: true });
  await record.update({ mediaPath: null, mediaName: null });
  emitQuick(req.user.companyId, "update", record, record.id);
  res.json(record);
});

export default routes;

export { uploadConfig };
