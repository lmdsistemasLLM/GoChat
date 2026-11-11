import { Router } from "express";
import { Op } from "sequelize";
import multer from "multer";
import isAuth, { isAdmin } from "../middleware/isAuth.js";
import uploadConfig from "../config/upload.js";
import AppError from "../errors/AppError.js";
import { assertStrongPassword } from "../helpers/Security.js";
import User from "../models/User.js";
import UserQueue from "../models/UserQueue.js";
import Ticket from "../models/Ticket.js";
import Company from "../models/Company.js";
import Plan from "../models/Plan.js";
import Queue from "../models/Queue.js";
import { findUserWithRelations, serializeUser, userIncludes } from "../helpers/SerializeUser.js";
import { emitToCompany } from "../libs/socket.js";
import { pagination } from "../helpers/Query.js";

const routes = Router();
const upload = multer(uploadConfig);

const PERMISSION_FIELDS = [
  "allTicket", "allowGroup", "allHistoric", "allUserChat", "userClosePendingTicket",
  "allowSeeMessagesInPendingTickets", "showReturnQueueButton", "showTransferTicketButton",
  "showDashboard", "allowRealTime", "allowConnections", "showContacts", "showCampaign", "showFlow"
];
const BASIC_FIELDS = ["name", "email", "password", "profile", "startWork", "endWork", "farewellMessage", "whatsappId", "defaultTheme", "defaultMenu"];

const pick = (body: Record<string, unknown>, fields: string[]): Record<string, unknown> =>
  Object.fromEntries(fields.filter(f => body[f] !== undefined).map(f => [f, body[f]]));

const emitUser = (companyId: number, action: string, user: unknown, userId?: number): void => {
  emitToCompany(companyId, `company-${companyId}-user`, { action, user, userId });
};

const setQueues = async (userId: number, queueIds?: number[]): Promise<void> => {
  if (!Array.isArray(queueIds)) return;
  await UserQueue.destroy({ where: { userId } });
  await UserQueue.bulkCreate(queueIds.map(queueId => ({ userId, queueId })));
};

routes.get("/users", isAuth, async (req, res) => {
  const { limit, offset } = pagination(req, 40);
  const search = String(req.query.searchParam ?? "").trim();
  const where: Record<string, unknown> = { companyId: req.user.companyId };
  if (search) Object.assign(where, { [Op.or]: [{ name: { [Op.iLike]: `%${search}%` } }, { email: { [Op.iLike]: `%${search}%` } }] });
  const { count, rows } = await User.findAndCountAll({
    where,
    include: [{ model: Queue, as: "queues", attributes: ["id", "name", "color"], through: { attributes: [] } }, "whatsapp"],
    distinct: true,
    limit,
    offset,
    order: [["name", "ASC"]]
  });
  res.json({ users: rows, count, hasMore: count > offset + rows.length });
});

routes.get("/users/list", isAuth, async (req, res) => {
  const users = await User.findAll({
    where: { companyId: req.user.companyId },
    attributes: ["id", "name", "email", "profile", "online", "profileImage", "startWork", "endWork"],
    include: [{ model: Queue, as: "queues", attributes: ["id", "name", "color"], through: { attributes: [] } }],
    order: [["name", "ASC"]]
  });
  res.json(users);
});

routes.get("/users/:userId", isAuth, async (req, res) => {
  const user = await User.findOne({ where: { id: Number(req.params.userId), companyId: req.user.companyId }, include: userIncludes });
  if (!user) throw new AppError("ERR_NO_USER_FOUND", 404);
  res.json(serializeUser(user));
});

// Tour de boas-vindas do próprio usuário: { completed: true } marca como visto; false volta a mostrar
routes.post("/users/me/tour", isAuth, async (req, res) => {
  const user = await User.findByPk(req.user.id);
  if (!user) throw new AppError("ERR_NO_USER_FOUND", 404);
  await user.update({ tourCompletedAt: req.body?.completed === false ? null : new Date() });
  res.json({ tourCompletedAt: user.tourCompletedAt });
});

routes.post("/users", isAuth, isAdmin, async (req, res) => {
  const { companyId } = req.user;
  const company = await Company.findByPk(companyId, { include: [{ model: Plan, as: "plan" }] });
  if (company?.plan && (await User.count({ where: { companyId } })) >= company.plan.users) {
    throw new AppError("ERR_USER_LIMIT");
  }
  const { email, password, name } = req.body;
  if (!name || !email || !password) throw new AppError("ERR_USER_INVALID");
  assertStrongPassword(password);
  if (await User.count({ where: { email: String(email).toLowerCase() } })) throw new AppError("ERR_DUPLICATED_EMAIL");

  const user = await User.create({
    ...pick(req.body, [...BASIC_FIELDS, ...PERMISSION_FIELDS]),
    email: String(email).toLowerCase().trim(),
    companyId,
    super: false
  });
  await setQueues(user.id, req.body.queueIds);
  const full = await findUserWithRelations(user.id);
  emitUser(companyId, "create", full, user.id);
  res.json(serializeUser(full!));
});

routes.put("/users/:userId", isAuth, async (req, res) => {
  const targetId = Number(req.params.userId);
  const isSelf = targetId === req.user.id;
  if (!isSelf && req.user.profile !== "admin" && !req.user.super) throw new AppError("ERR_NO_PERMISSION", 403);

  const user = await User.findOne({ where: { id: targetId, companyId: req.user.companyId } });
  if (!user) throw new AppError("ERR_NO_USER_FOUND", 404);

  // Usuário comum só altera dados básicos do próprio perfil
  const fields = req.user.profile === "admin" || req.user.super
    ? [...BASIC_FIELDS, ...PERMISSION_FIELDS]
    : ["name", "password", "farewellMessage", "defaultTheme", "defaultMenu"];
  const data = pick(req.body, fields);
  if (!data.password) delete data.password;
  else assertStrongPassword(data.password);
  if (data.email) {
    data.email = String(data.email).toLowerCase().trim();
    const dup = await User.count({ where: { email: data.email as string, id: { [Op.ne]: user.id } } });
    if (dup) throw new AppError("ERR_DUPLICATED_EMAIL");
  }
  await user.update(data);
  if (fields.includes("profile")) await setQueues(user.id, req.body.queueIds);

  const full = await findUserWithRelations(user.id);
  emitUser(req.user.companyId, "update", full, user.id);
  res.json(serializeUser(full!));
});

// "Os atendimentos abertos deste usuário serão movidos para a fila."
routes.delete("/users/:userId", isAuth, isAdmin, async (req, res) => {
  const user = await User.findOne({ where: { id: Number(req.params.userId), companyId: req.user.companyId } });
  if (!user) throw new AppError("ERR_NO_USER_FOUND", 404);
  if (user.super) throw new AppError("ERR_NO_PERMISSION", 403);
  await Ticket.update({ userId: null, status: "pending" }, { where: { userId: user.id, status: "open" } });
  await user.destroy();
  emitUser(req.user.companyId, "delete", null, user.id);
  res.json({ message: "User deleted" });
});

// Avatar do usuário
routes.post("/users/:userId/media-upload", isAuth, upload.single("profileImage"), async (req, res) => {
  const targetId = Number(req.params.userId);
  if (targetId !== req.user.id && req.user.profile !== "admin") throw new AppError("ERR_NO_PERMISSION", 403);
  const user = await User.findOne({ where: { id: targetId, companyId: req.user.companyId } });
  if (!user || !req.file) throw new AppError("ERR_NO_USER_FOUND", 404);
  await user.update({ profileImage: `company${req.user.companyId}/${req.file.filename}` });
  const full = await findUserWithRelations(user.id);
  emitUser(req.user.companyId, "update", full, user.id);
  res.json(serializeUser(full!));
});

// Preferência de menu aberto/fechado
routes.put("/users/toggleChangeWidht/:userId", isAuth, async (req, res) => {
  const user = await User.findByPk(req.user.id);
  if (!user) throw new AppError("ERR_NO_USER_FOUND", 404);
  await user.update({ defaultMenu: req.body.defaultMenu ?? (user.defaultMenu === "open" ? "closed" : "open") });
  res.json({ defaultMenu: user.defaultMenu });
});

export default routes;
