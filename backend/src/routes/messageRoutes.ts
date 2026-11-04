import { Router, Request } from "express";
import fs from "fs";
import multer from "multer";
import path from "path";
import isAuth from "../middleware/isAuth.js";
import uploadConfig from "../config/upload.js";
import AppError from "../errors/AppError.js";
import Message from "../models/Message.js";
import Ticket from "../models/Ticket.js";
import User from "../models/User.js";
import ShowTicketService from "../services/TicketServices/ShowTicketService.js";
import { messageIncludes } from "../services/MessageServices/CreateMessageService.js";
import { contactJid, sendMedia, sendText } from "../services/MessageServices/SendMessageService.js";
import { getWbot } from "../libs/wbot.js";
import { emitToCompany } from "../libs/socket.js";
import logger from "../utils/logger.js";
import { emitTicketUpdate } from "../services/TicketServices/TicketEvents.js";

const routes = Router();
const upload = multer(uploadConfig);
const PAGE_SIZE = 30;

// GET /messages/:ticketId — histórico paginado (mais recentes primeiro)
routes.get("/messages/:ticketId", isAuth, async (req, res) => {
  const ticket = await ShowTicketService(Number(req.params.ticketId), req.user.companyId);
  const user = await User.findByPk(req.user.id);
  const pageNumber = Math.max(1, Number(req.query.pageNumber ?? 1));

  // "Permitir ver tickets pendentes" desabilitado: atendente não vê mensagens antes de aceitar
  if (ticket.status === "pending" && user?.allowSeeMessagesInPendingTickets === "disabled" && user.profile !== "admin") {
    res.json({ messages: [], ticket, count: 0, hasMore: false });
    return;
  }

  // Histórico do contato em todos os tickets dele nesta conexão
  const tickets = await Ticket.findAll({
    where: { contactId: ticket.contactId, companyId: req.user.companyId, whatsappId: ticket.whatsappId },
    attributes: ["id"]
  });
  const { count, rows } = await Message.findAndCountAll({
    where: { ticketId: tickets.map(t => t.id), companyId: req.user.companyId },
    include: messageIncludes,
    limit: PAGE_SIZE,
    offset: (pageNumber - 1) * PAGE_SIZE,
    order: [["createdAt", "DESC"], ["id", "DESC"]]
  });

  // Marca como lidas
  if (pageNumber === 1 && ticket.unreadMessages > 0 && ticket.userId === req.user.id) {
    await ticket.update({ unreadMessages: 0 });
    await Message.update({ read: true }, { where: { ticketId: ticket.id, read: false } });
    emitTicketUpdate(await ShowTicketService(ticket.id, req.user.companyId));
  }

  res.json({ messages: rows.reverse(), ticket, count, hasMore: count > pageNumber * PAGE_SIZE });
});

// Encaminhar para outro contato (forwardMessageModal)
routes.post("/messages/forward", isAuth, async (req, res) => {
  const { messageId, ticketId } = req.body;
  const message = await Message.findOne({ where: { id: Number(messageId), companyId: req.user.companyId } });
  if (!message) throw new AppError("ERR_NO_MESSAGE_FOUND", 404);
  const target = await ShowTicketService(Number(ticketId), req.user.companyId);
  if (message.mediaType !== "chat" && message.getDataValue("mediaUrl")) {
    const file = path.join(uploadConfig.directory, `company${req.user.companyId}`, message.getDataValue("mediaUrl"));
    await sendMedia(target, file, { caption: message.mediaType === "document" ? "" : message.body, userId: req.user.id });
  } else {
    await sendText(target, message.body, { userId: req.user.id, isForwarded: true, raw: true });
  }
  res.json({ ok: true });
});

// Envios já processados por id gerado no navegador (clientMessageId). Se a resposta se perder no caminho
// ("Network Error") e o atendente tentar de novo, a mesma mensagem não é reenviada ao cliente.
const recentSends = new Map<string, { at: number; done: Promise<unknown> }>();
const DEDUPE_MS = 5 * 60 * 1000;
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of recentSends) if (now - v.at > DEDUPE_MS) recentSends.delete(k);
}, 60_000).unref();

// POST /messages/:ticketId — texto ou mídias (campo "medias")
routes.post("/messages/:ticketId", isAuth, upload.array("medias"), async (req, res) => {
  const files = (req.files as Express.Multer.File[]) ?? [];
  const clientId = String(req.body.clientMessageId ?? "").slice(0, 80);
  const dedupeKey = clientId ? `${req.user.id}:${req.params.ticketId}:${clientId}` : "";
  const previous = dedupeKey ? recentSends.get(dedupeKey) : undefined;
  if (previous) {
    files.forEach(f => fs.unlink(f.path, () => undefined));
    await previous.done.catch(() => undefined);
    logger.info({ ticketId: req.params.ticketId, userId: req.user.id }, "Envio repetido ignorado (já processado)");
    res.json({ ok: true, duplicate: true });
    return;
  }
  let finish: (v?: unknown) => void = () => undefined;
  let fail: (e: unknown) => void = () => undefined;
  if (dedupeKey) {
    const done = new Promise((resolve, reject) => { finish = resolve; fail = reject; });
    recentSends.set(dedupeKey, { at: Date.now(), done });
  }
  try {
    await handleSend(req, files);
    finish();
  } catch (err) {
    // Falhou de verdade: libera para tentar de novo
    if (dedupeKey) recentSends.delete(dedupeKey);
    fail(err);
    throw err;
  }
  res.json({ ok: true });
});

const handleSend = async (req: Request, files: Express.Multer.File[]): Promise<void> => {
  const ticket = await ShowTicketService(Number(req.params.ticketId), req.user.companyId);
  const { body = "", quotedMsg, isPrivate } = req.body;
  const user = await User.findByPk(req.user.id);
  const privateMsg = isPrivate === true || isPrivate === "true";

  if (ticket.status === "closed" && !privateMsg) throw new AppError("ERR_TICKET_CLOSED");

  const quoted = quotedMsg
    ? await Message.findOne({ where: { id: typeof quotedMsg === "object" ? quotedMsg.id : JSON.parse(quotedMsg).id, companyId: req.user.companyId } })
    : null;

  // Assinatura do atendente ("*Nome:*\nmensagem")
  const signed = (text: string): string => {
    const sign = req.body.signMessage === true || req.body.signMessage === "true";
    return sign && user && text ? `*${user.name}:*\n${text}` : text;
  };

  if (files.length) {
    for (const [index, file] of files.entries()) {
      await sendMedia(ticket, file.path, {
        caption: index === 0 ? signed(body) : "",
        userId: req.user.id,
        quotedMsg: quoted,
        isPrivate: privateMsg,
        originalName: Buffer.from(file.originalname, "latin1").toString("utf8"),
        isRecordedAudio: file.originalname.startsWith("audio-record")
      });
    }
  } else {
    await sendText(ticket, signed(body), { quotedMsg: quoted, userId: req.user.id, isPrivate: privateMsg });
  }
};

// Apagar mensagem (para todos)
routes.delete("/messages/:messageId", isAuth, async (req, res) => {
  const message = await Message.findOne({ where: { id: Number(req.params.messageId), companyId: req.user.companyId }, include: messageIncludes });
  if (!message) throw new AppError("ERR_NO_MESSAGE_FOUND", 404);
  const ticket = await ShowTicketService(message.ticketId, req.user.companyId);
  if (message.fromMe && message.dataJson && ticket.channel === "whatsapp") {
    try {
      const raw = JSON.parse(message.dataJson);
      await getWbot(ticket.whatsappId).sendMessage(contactJid(ticket), { delete: raw.key });
    } catch {
      throw new AppError("ERR_DELETE_WAPP_MSG");
    }
  }
  await message.update({ isDeleted: true });
  emitToCompany(req.user.companyId, `company-${req.user.companyId}-appMessage`, { action: "update", message });
  res.json(message);
});

// Editar mensagem enviada
routes.post("/messages/edit/:messageId", isAuth, async (req, res) => {
  const message = await Message.findOne({ where: { id: Number(req.params.messageId), companyId: req.user.companyId }, include: messageIncludes });
  if (!message || !message.fromMe) throw new AppError("ERR_NO_MESSAGE_FOUND", 404);
  const ticket = await ShowTicketService(message.ticketId, req.user.companyId);
  const { body } = req.body;
  if (message.dataJson && ticket.channel === "whatsapp" && !message.isPrivate) {
    const raw = JSON.parse(message.dataJson);
    await getWbot(ticket.whatsappId).sendMessage(contactJid(ticket), { text: body, edit: raw.key });
  }
  await message.update({ body, isEdited: true });
  emitToCompany(req.user.companyId, `company-${req.user.companyId}-appMessage`, { action: "update", message });
  res.json(message);
});

// Reagir
routes.post("/messages/:messageId/reactions", isAuth, async (req, res) => {
  const message = await Message.findOne({ where: { id: Number(req.params.messageId), companyId: req.user.companyId }, include: messageIncludes });
  if (!message?.dataJson) throw new AppError("ERR_NO_MESSAGE_FOUND", 404);
  const ticket = await ShowTicketService(message.ticketId, req.user.companyId);
  const { emoji } = req.body;
  const raw = JSON.parse(message.dataJson);
  await getWbot(ticket.whatsappId).sendMessage(contactJid(ticket), { react: { text: emoji ?? "", key: raw.key } });
  const reactions = (message.reactions ?? []).filter(r => r.from !== "me");
  if (emoji) reactions.push({ emoji, from: "me" });
  await message.update({ reactions });
  emitToCompany(req.user.companyId, `company-${req.user.companyId}-appMessage`, { action: "update", message });
  res.json(message);
});

export default routes;
