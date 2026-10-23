import { Router } from "express";
import { Op } from "sequelize";
import multer from "multer";
import isAuth from "../middleware/isAuth.js";
import uploadConfig from "../config/upload.js";
import AppError from "../errors/AppError.js";
import Chat from "../models/Chat.js";
import ChatUser from "../models/ChatUser.js";
import ChatMessage from "../models/ChatMessage.js";
import User from "../models/User.js";
import { emitToCompany, emitToRooms } from "../libs/socket.js";

// Chat interno entre usuários
const routes = Router();
const upload = multer(uploadConfig);

const chatInclude = [
  { model: ChatUser, as: "users", include: [{ model: User, as: "user", attributes: ["id", "name", "email", "profileImage", "online"] }] },
  { model: User, as: "owner", attributes: ["id", "name"] }
];
const messageInclude = [
  { model: User, as: "sender", attributes: ["id", "name", "profileImage"] },
  { model: ChatMessage, as: "replyTo", include: [{ model: User, as: "sender", attributes: ["id", "name"] }] }
];

const findChat = async (id: number | string, companyId: number, userId: number): Promise<Chat> => {
  const where = String(id).includes("-") ? { uuid: String(id), companyId } : { id: Number(id), companyId };
  const chat = await Chat.findOne({ where, include: chatInclude });
  if (!chat) throw new AppError("ERR_NO_CHAT_FOUND", 404);
  if (!chat.users.some(u => u.userId === userId)) throw new AppError("ERR_NO_PERMISSION", 403);
  return chat;
};

const notifyMembers = (chat: Chat, event: string, payload: Record<string, unknown>): void => {
  const rooms = chat.users.map(u => `user-${u.userId}`);
  emitToRooms(chat.companyId, rooms, event, payload);
  chat.users.forEach(u => emitToRooms(chat.companyId, [`user-${u.userId}`], `company-${chat.companyId}-chat-user-${u.userId}`, payload));
};

routes.get("/chats", isAuth, async (req, res) => {
  const memberships = await ChatUser.findAll({ where: { userId: req.user.id }, attributes: ["chatId"] });
  const search = String(req.query.searchParam ?? "").trim();
  const records = await Chat.findAll({
    where: {
      id: memberships.map(m => m.chatId),
      companyId: req.user.companyId,
      ...(search ? { title: { [Op.iLike]: `%${search}%` } } : {})
    },
    include: chatInclude,
    order: [["updatedAt", "DESC"]]
  });
  res.json({ records, count: records.length, hasMore: false });
});

routes.get("/chats/:id", isAuth, async (req, res) => {
  res.json(await findChat(String(req.params.id), req.user.companyId, req.user.id));
});

// Criar novo chat (1:1) ou Criar Grupo (title + users)
routes.post("/chats", isAuth, async (req, res) => {
  const { users = [], title = "", isGroup = false, description } = req.body;
  const memberIds: number[] = Array.from(new Set([req.user.id, ...users.map((u: any) => Number(u?.id ?? u))]));
  const valid = await User.count({ where: { id: memberIds, companyId: req.user.companyId } });
  if (valid !== memberIds.length) throw new AppError("ERR_NO_USER_FOUND", 404);

  // Reaproveita conversa 1:1 existente
  if (!isGroup && memberIds.length === 2) {
    const mine = await ChatUser.findAll({ where: { userId: req.user.id }, attributes: ["chatId"] });
    const candidates = await Chat.findAll({ where: { id: mine.map(m => m.chatId), isGroup: false }, include: chatInclude });
    const existing = candidates.find(c => c.users.length === 2 && c.users.some(u => u.userId === memberIds[1]));
    if (existing) {
      res.json(existing);
      return;
    }
  }

  const chat = await Chat.create({ title, description, isGroup: Boolean(isGroup) || memberIds.length > 2, ownerId: req.user.id, companyId: req.user.companyId });
  await ChatUser.bulkCreate(memberIds.map(userId => ({ chatId: chat.id, userId, isAdmin: userId === req.user.id })));
  const full = await findChat(chat.id, req.user.companyId, req.user.id);
  notifyMembers(full, `company-${req.user.companyId}-chat`, { action: "new-chat", record: full });
  res.json(full);
});

routes.put("/chats/:id", isAuth, async (req, res) => {
  const chat = await findChat(String(req.params.id), req.user.companyId, req.user.id);
  const { title, description, users } = req.body;
  await chat.update({ title: title ?? chat.title, description: description ?? chat.description });
  if (Array.isArray(users)) {
    const ids: number[] = Array.from(new Set([chat.ownerId, ...users.map((u: any) => Number(u?.id ?? u))]));
    await ChatUser.destroy({ where: { chatId: chat.id, userId: { [Op.notIn]: ids } } });
    for (const userId of ids) await ChatUser.findOrCreate({ where: { chatId: chat.id, userId }, defaults: { chatId: chat.id, userId } });
  }
  const full = await findChat(chat.id, req.user.companyId, req.user.id);
  notifyMembers(full, `company-${req.user.companyId}-chat`, { action: "update", record: full });
  res.json(full);
});

routes.delete("/chats/:id", isAuth, async (req, res) => {
  const chat = await findChat(String(req.params.id), req.user.companyId, req.user.id);
  if (chat.ownerId !== req.user.id && req.user.profile !== "admin") throw new AppError("ERR_NO_PERMISSION", 403);
  notifyMembers(chat, `company-${req.user.companyId}-chat`, { action: "delete", id: chat.id });
  await chat.destroy();
  res.json({ message: "deleted" });
});

routes.get("/chats/:id/messages", isAuth, async (req, res) => {
  const chat = await findChat(String(req.params.id), req.user.companyId, req.user.id);
  const page = Math.max(1, Number(req.query.pageNumber ?? 1));
  const { count, rows } = await ChatMessage.findAndCountAll({
    where: { chatId: chat.id }, include: messageInclude, limit: 30, offset: (page - 1) * 30, order: [["createdAt", "DESC"]]
  });
  res.json({ records: rows.reverse(), count, hasMore: count > page * 30 });
});

const sendChatMessage = async (chat: Chat, senderId: number, data: Partial<ChatMessage>): Promise<ChatMessage> => {
  const record = await ChatMessage.create({ ...data, chatId: chat.id, senderId });
  await record.reload({ include: messageInclude });
  await chat.update({ lastMessage: data.message || data.mediaName || "📎" });
  await ChatUser.increment("unreads", { where: { chatId: chat.id, userId: { [Op.ne]: senderId } } });
  const full = await Chat.findByPk(chat.id, { include: chatInclude });
  emitToCompany(chat.companyId, `company-${chat.companyId}-chat-${chat.id}`, { action: "new-message", newMessage: record, chat: full });
  notifyMembers(full!, `company-${chat.companyId}-chat`, { action: "new-message", chat: full, newMessage: record });
  return record;
};

routes.post("/chats/:id/messages", isAuth, async (req, res) => {
  const chat = await findChat(String(req.params.id), req.user.companyId, req.user.id);
  const { message, replyToId } = req.body;
  if (!message?.trim()) throw new AppError("ERR_INVALID_BODY");
  res.json(await sendChatMessage(chat, req.user.id, { message, replyToId: replyToId ?? null }));
});

routes.post("/chats/upload", isAuth, upload.single("file"), async (req, res) => {
  const chat = await findChat(String(req.body.chatId), req.user.companyId, req.user.id);
  if (!req.file) throw new AppError("ERR_NO_FILE");
  res.json(await sendChatMessage(chat, req.user.id, {
    message: req.body.message ?? "",
    mediaPath: `company${req.user.companyId}/${req.file.filename}`,
    mediaName: Buffer.from(req.file.originalname, "latin1").toString("utf8")
  }));
});

routes.post("/chats/:id/read", isAuth, async (req, res) => {
  const chat = await findChat(String(req.params.id), req.user.companyId, req.user.id);
  await ChatUser.update({ unreads: 0 }, { where: { chatId: chat.id, userId: req.user.id } });
  const full = await Chat.findByPk(chat.id, { include: chatInclude });
  emitToRooms(chat.companyId, [`user-${req.user.id}`], `company-${chat.companyId}-chat-user-${req.user.id}`, { action: "update", chat: full });
  res.json(full);
});

routes.put("/chats/messages/:messageId", isAuth, async (req, res) => {
  const record = await ChatMessage.findByPk(Number(req.params.messageId), { include: messageInclude });
  if (!record || record.senderId !== req.user.id) throw new AppError("ERR_NO_PERMISSION", 403);
  const chat = await findChat(record.chatId, req.user.companyId, req.user.id);
  await record.update({ message: req.body.message, isEdited: true });
  emitToCompany(chat.companyId, `company-${chat.companyId}-chat-${chat.id}`, { action: "update-message", message: record });
  res.json(record);
});

routes.delete("/chats/messages/:messageId", isAuth, async (req, res) => {
  const record = await ChatMessage.findByPk(Number(req.params.messageId), { include: messageInclude });
  if (!record) throw new AppError("ERR_NOT_FOUND", 404);
  const chat = await findChat(record.chatId, req.user.companyId, req.user.id);
  if (record.senderId !== req.user.id && req.user.profile !== "admin") throw new AppError("ERR_NO_PERMISSION", 403);
  await record.update({ isDeleted: true });
  emitToCompany(chat.companyId, `company-${chat.companyId}-chat-${chat.id}`, { action: "update-message", message: record });
  res.json(record);
});

routes.post("/chats/messages/:messageId/forward", isAuth, async (req, res) => {
  const record = await ChatMessage.findByPk(Number(req.params.messageId));
  if (!record) throw new AppError("ERR_NOT_FOUND", 404);
  await findChat(record.chatId, req.user.companyId, req.user.id);
  const target = await findChat(String(req.body.chatId), req.user.companyId, req.user.id);
  res.json(await sendChatMessage(target, req.user.id, {
    message: record.message, mediaPath: record.getDataValue("mediaPath"), mediaName: record.mediaName, isForwarded: true
  }));
});

export default routes;
