import { Router, Request, Response, NextFunction } from "express";
import multer from "multer";
import { lookupHash } from "../helpers/Crypto.js";
import AppError from "../errors/AppError.js";
import uploadConfig from "../config/upload.js";
import Whatsapp from "../models/Whatsapp.js";
import Contact from "../models/Contact.js";
import Company from "../models/Company.js";
import Plan from "../models/Plan.js";
import CreateOrUpdateContactService from "../services/ContactServices/CreateOrUpdateContactService.js";
import FindOrCreateTicketService from "../services/TicketServices/FindOrCreateTicketService.js";
import UpdateTicketService from "../services/TicketServices/UpdateTicketService.js";
import ShowTicketService from "../services/TicketServices/ShowTicketService.js";
import { sendMedia, sendText } from "../services/MessageServices/SendMessageService.js";
import { getWbot, hasWbot } from "../libs/wbot.js";
import User from "../models/User.js";

const routes = Router();
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      apiWhatsapp?: Whatsapp;
    }
  }
}

// Authorization: Bearer <token cadastrado na conexão>
const isApiAuth = async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "").trim();
  if (!token) throw new AppError("ERR_SESSION_EXPIRED", 401);
  const whatsapp = await Whatsapp.findOne({ where: { tokenHash: lookupHash(token) } });
  if (!whatsapp) throw new AppError("ERR_SESSION_EXPIRED", 401);
  const company = await Company.findByPk(whatsapp.companyId, { include: [{ model: Plan, as: "plan" }] });
  if (company?.plan && !company.plan.useExternalApi) throw new AppError("ERR_NO_PERMISSION", 403);
  req.apiWhatsapp = whatsapp;
  // Multer usa req.user.companyId para escolher a pasta
  (req as any).user = { companyId: whatsapp.companyId };
  next();
};

const uploadMedia = multer(uploadConfig);

// POST /api/messages/send — body: number, body, userId, queueId, sendSignature, closeTicket; medias (multipart)
routes.post("/api/messages/send", isApiAuth, uploadMedia.array("medias"), async (req, res) => {
  const whatsapp = req.apiWhatsapp!;
  const { companyId } = whatsapp;
  const number = String(req.body.number ?? "").replace(/\D/g, "");
  const body = String(req.body.body ?? "");
  const userId = req.body.userId ? Number(req.body.userId) : null;
  const queueId = req.body.queueId ? Number(req.body.queueId) : null;
  const sendSignature = req.body.sendSignature === true || req.body.sendSignature === "true";
  const closeTicket = req.body.closeTicket === true || req.body.closeTicket === "true";

  if (number.length < 10) throw new AppError("ERR_WAPP_INVALID_CONTACT");

  let remoteJid: string | undefined;
  if (whatsapp.channel === "whatsapp") {
    if (!hasWbot(whatsapp.id)) throw new AppError("ERR_WAPP_NOT_INITIALIZED");
    const [result] = (await getWbot(whatsapp.id).onWhatsApp(number).catch(() => [])) ?? [];
    if (!result?.exists) throw new AppError("ERR_WAPP_INVALID_CONTACT");
    remoteJid = result.jid;
  }

  const contact: Contact = await CreateOrUpdateContactService({ name: number, number, remoteJid, companyId, whatsappId: whatsapp.id });
  const { ticket } = await FindOrCreateTicketService({ contact, whatsapp, unreadMessages: 0, companyId, fromMe: true });

  if (userId || queueId) {
    await UpdateTicketService({
      ticketData: { status: userId ? "open" : ticket.status, userId: userId ?? ticket.userId, queueId: queueId ?? ticket.queueId },
      ticketId: ticket.id,
      companyId
    });
  }
  const current = await ShowTicketService(ticket.id, companyId);

  const user = userId ? await User.findByPk(userId) : null;
  const text = sendSignature && user && body ? `*${user.name}:*\n${body}` : body;
  const files = (req.files as Express.Multer.File[]) ?? [];

  if (files.length) {
    for (const [i, file] of files.entries()) {
      await sendMedia(current, file.path, { caption: i === 0 ? text : "", userId, originalName: file.originalname });
    }
  } else {
    if (!text) throw new AppError("ERR_INVALID_BODY");
    await sendText(current, text, { userId });
  }

  if (closeTicket) {
    await UpdateTicketService({ ticketData: { status: "closed", sendFarewellMessage: false }, ticketId: ticket.id, companyId });
  }

  res.json({ mensagem: "Mensagem enviada", ticketId: ticket.id });
});

export default routes;

