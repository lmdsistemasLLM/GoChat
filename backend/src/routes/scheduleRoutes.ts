import { Router } from "express";
import { Op } from "sequelize";
import multer from "multer";
import isAuth from "../middleware/isAuth.js";
import uploadConfig from "../config/upload.js";
import AppError from "../errors/AppError.js";
import Schedule from "../models/Schedule.js";
import Contact from "../models/Contact.js";
import User from "../models/User.js";
import Whatsapp from "../models/Whatsapp.js";
import { emitToCompany } from "../libs/socket.js";

const routes = Router();
const upload = multer(uploadConfig);

// Nome do evento conforme o bundle original: company{id}-schedule
const emitSchedule = (companyId: number, action: string, schedule: unknown, scheduleId?: number): void => {
  emitToCompany(companyId, `company${companyId}-schedule`, { action, schedule, scheduleId });
};

const include = [
  { model: Contact, as: "contact", attributes: ["id", "name", "number", "profilePicUrl"] },
  { model: User, as: "user", attributes: ["id", "name"] },
  { model: Whatsapp, as: "whatsapp", attributes: ["id", "name"] }
];

const findSchedule = async (id: number, companyId: number): Promise<Schedule> => {
  const schedule = await Schedule.findOne({ where: { id, companyId }, include });
  if (!schedule) throw new AppError("ERR_NO_SCHEDULE_FOUND", 404);
  return schedule;
};

routes.get("/schedules", isAuth, async (req, res) => {
  const where: Record<string, unknown> = { companyId: req.user.companyId };
  if (req.query.contactId) where.contactId = Number(req.query.contactId);
  if (req.query.start && req.query.end) {
    where.sendAt = { [Op.between]: [new Date(String(req.query.start)), new Date(String(req.query.end))] };
  }
  const search = String(req.query.searchParam ?? "").trim();
  if (search) where.body = { [Op.iLike]: `%${search}%` };
  const schedules = await Schedule.findAll({ where, include, order: [["sendAt", "ASC"]], limit: 1000 });
  res.json({ schedules, count: schedules.length, hasMore: false });
});

routes.get("/schedules/:id", isAuth, async (req, res) => {
  res.json(await findSchedule(Number(req.params.id), req.user.companyId));
});

const fields = ["body", "sendAt", "contactId", "ticketId", "whatsappId", "queueId", "assinar", "statusTicket", "openTicket", "intervalUnit", "intervalValue", "repeatCount", "nonBusinessDays"];
const pick = (body: Record<string, unknown>) => Object.fromEntries(fields.filter(f => body[f] !== undefined && body[f] !== "").map(f => [f, body[f]]));

routes.post("/schedules", isAuth, async (req, res) => {
  const data = pick(req.body);
  if (!data.body || !data.sendAt || !data.contactId) throw new AppError("ERR_SCHEDULE_INVALID");
  const schedule = await Schedule.create({ ...data, userId: req.user.id, companyId: req.user.companyId, status: "PENDENTE" });
  const full = await findSchedule(schedule.id, req.user.companyId);
  emitSchedule(req.user.companyId, "create", full, schedule.id);
  res.json(full);
});

routes.put("/schedules/:id", isAuth, async (req, res) => {
  const schedule = await findSchedule(Number(req.params.id), req.user.companyId);
  await schedule.update({ ...pick(req.body), status: "PENDENTE", sentAt: null });
  const full = await findSchedule(schedule.id, req.user.companyId);
  emitSchedule(req.user.companyId, "update", full, schedule.id);
  res.json(full);
});

routes.delete("/schedules/:id", isAuth, async (req, res) => {
  const schedule = await findSchedule(Number(req.params.id), req.user.companyId);
  await schedule.destroy();
  emitSchedule(req.user.companyId, "delete", null, schedule.id);
  res.json({ message: "Schedule deleted" });
});

routes.post("/schedules/:id/media-upload", isAuth, upload.single("file"), async (req, res) => {
  const schedule = await findSchedule(Number(req.params.id), req.user.companyId);
  if (!req.file) throw new AppError("ERR_NO_FILE");
  await schedule.update({ mediaPath: req.file.filename, mediaName: Buffer.from(req.file.originalname, "latin1").toString("utf8") });
  res.json(schedule);
});

routes.delete("/schedules/:id/media-upload", isAuth, async (req, res) => {
  const schedule = await findSchedule(Number(req.params.id), req.user.companyId);
  await schedule.update({ mediaPath: null, mediaName: null });
  res.json(schedule);
});

export default routes;
