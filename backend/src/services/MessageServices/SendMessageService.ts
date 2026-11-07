import fs from "fs";
import path from "path";
import mime from "mime-types";
import { AnyMessageContent, WAMessage } from "@whiskeysockets/baileys";
import AppError from "../../errors/AppError.js";
import Ticket from "../../models/Ticket.js";
import Message from "../../models/Message.js";
import Whatsapp from "../../models/Whatsapp.js";
import { getWbot } from "../../libs/wbot.js";
import { companyFolder } from "../../config/upload.js";
import CreateMessageService, { updateTicketLastMessage } from "./CreateMessageService.js";
import { formatBody } from "../../helpers/FormatBody.js";
import { sendOficialText, sendOficialMedia } from "../WhatsappOficial/OficialApi.js";
import logger from "../../utils/logger.js";
import { toVoiceNote } from "./AudioConvert.js";

export const contactJid = (ticket: Ticket): string => {
  const c = ticket.contact;
  if (c.remoteJid) return c.remoteJid;
  return `${c.number}@${c.isGroup ? "g.us" : "s.whatsapp.net"}`;
};

const quotedPayload = (quotedMsg?: Message | null): WAMessage | undefined => {
  if (!quotedMsg?.dataJson) return undefined;
  try {
    return JSON.parse(quotedMsg.dataJson) as WAMessage;
  } catch {
    return undefined;
  }
};

const bumpSent = async (whatsappId: number): Promise<void> => {
  await Whatsapp.increment("sentMessages", { where: { id: whatsappId } }).catch(() => undefined);
};

interface TextOptions {
  quotedMsg?: Message | null;
  userId?: number | null;
  isPrivate?: boolean;
  isForwarded?: boolean;
  // Mensagens automáticas (bot, saudação) não recebem formatação de variáveis duas vezes
  raw?: boolean;
}

// Envia texto pelo canal do ticket e grava a mensagem (fromMe)
export const sendText = async (ticket: Ticket, text: string, opts: TextOptions = {}): Promise<Message> => {
  const body = opts.raw ? text : formatBody(text, ticket);

  if (opts.isPrivate) {
    const msg = await CreateMessageService({
      ticketId: ticket.id, body, fromMe: true, read: true, mediaType: "chat", ack: 3,
      userId: opts.userId, isPrivate: true, quotedMsgId: opts.quotedMsg?.id ?? null, queueId: ticket.queueId
    }, ticket.companyId);
    return msg;
  }

  if (ticket.channel === "whatsapp_oficial") {
    const wid = await sendOficialText(ticket, body);
    const msg = await CreateMessageService({
      wid, ticketId: ticket.id, body, fromMe: true, read: true, mediaType: "chat", ack: 1,
      contactId: ticket.contactId, userId: opts.userId, quotedMsgId: opts.quotedMsg?.id ?? null,
      queueId: ticket.queueId, channel: ticket.channel
    }, ticket.companyId);
    await updateTicketLastMessage(ticket, body);
    await bumpSent(ticket.whatsappId);
    return msg;
  }

  const wbot = getWbot(ticket.whatsappId);
  let sent: WAMessage | undefined;
  try {
    sent = await wbot.sendMessage(
      contactJid(ticket),
      { text: body, contextInfo: opts.isForwarded ? { forwardingScore: 1, isForwarded: true } : undefined },
      { quoted: quotedPayload(opts.quotedMsg) }
    );
  } catch (err) {
    logger.error({ err }, "Erro ao enviar mensagem");
    throw new AppError("ERR_SENDING_WAPP_MSG");
  }

  const msg = await CreateMessageService({
    wid: sent?.key.id ?? undefined,
    ticketId: ticket.id,
    body,
    fromMe: true,
    read: true,
    mediaType: "chat",
    ack: 1,
    contactId: ticket.contactId,
    userId: opts.userId,
    quotedMsgId: opts.quotedMsg?.id ?? null,
    queueId: ticket.queueId,
    remoteJid: sent?.key.remoteJid,
    dataJson: sent ? JSON.stringify(sent) : null,
    isForwarded: opts.isForwarded,
    channel: ticket.channel
  }, ticket.companyId);

  await updateTicketLastMessage(ticket, body);
  await bumpSent(ticket.whatsappId);
  return msg;
};

const mediaKind = (mimetype: string): "image" | "video" | "audio" | "document" => {
  if (mimetype.startsWith("image/") && mimetype !== "image/gif") return "image";
  if (mimetype.startsWith("video/")) return "video";
  if (mimetype.startsWith("audio/")) return "audio";
  return "document";
};

interface MediaOptions {
  caption?: string;
  userId?: number | null;
  quotedMsg?: Message | null;
  isPrivate?: boolean;
  originalName?: string;
  isRecordedAudio?: boolean;
}

// filePath: caminho absoluto já salvo em public/company{id}
export const sendMedia = async (ticket: Ticket, filePath: string, opts: MediaOptions = {}): Promise<Message> => {
  const fileName = path.basename(filePath);
  let mimetype = mime.lookup(filePath) || "application/octet-stream";
  const kind = mediaKind(mimetype);
  const caption = opts.caption ? formatBody(opts.caption, ticket) : "";
  const displayName = opts.originalName ?? fileName;
  const bodyText = caption || displayName;

  // Arquivo precisa estar na pasta da empresa para ser servido em /public
  const folder = companyFolder(ticket.companyId);
  let storedName = fileName;
  if (path.dirname(path.resolve(filePath)) !== path.resolve(folder)) {
    storedName = `${Date.now()}_${fileName}`;
    fs.copyFileSync(filePath, path.join(folder, storedName));
  }

  // Áudio gravado no sistema vira mensagem de voz (OGG/Opus + ptt), como um áudio gravado no celular
  let voiceNote = false;
  if (kind === "audio" && opts.isRecordedAudio) {
    const ogg = await toVoiceNote(path.join(folder, storedName));
    if (ogg) {
      fs.unlink(path.join(folder, storedName), () => undefined);
      storedName = path.basename(ogg);
      mimetype = "audio/ogg; codecs=opus";
      voiceNote = true;
    }
  }

  if (opts.isPrivate) {
    return CreateMessageService({
      ticketId: ticket.id, body: bodyText, fromMe: true, read: true, mediaType: kind, mediaUrl: storedName,
      ack: 3, userId: opts.userId, isPrivate: true, queueId: ticket.queueId
    }, ticket.companyId);
  }

  let wid: string | undefined;
  let dataJson: string | null = null;
  let remoteJid: string | null | undefined = null;

  if (ticket.channel === "whatsapp_oficial") {
    wid = await sendOficialMedia(ticket, path.join(folder, storedName), kind, caption, displayName);
  } else {
    const wbot = getWbot(ticket.whatsappId);
    const buffer = fs.readFileSync(path.join(folder, storedName));
    let content: AnyMessageContent;
    if (kind === "image") content = { image: buffer, caption, mimetype };
    else if (kind === "video") content = { video: buffer, caption, mimetype };
    // Gravado no sistema: mensagem de voz (ptt). Arquivo de áudio anexado: vai como arquivo de áudio
    else if (kind === "audio") content = { audio: buffer, mimetype: mimetype === "audio/mp3" ? "audio/mpeg" : mimetype, ptt: voiceNote };
    else content = { document: buffer, mimetype, fileName: displayName, caption };

    try {
      const sent = await wbot.sendMessage(contactJid(ticket), content, { quoted: quotedPayload(opts.quotedMsg) });
      wid = sent?.key.id ?? undefined;
      remoteJid = sent?.key.remoteJid;
      dataJson = sent ? JSON.stringify(sent) : null;
    } catch (err) {
      logger.error({ err }, "Erro ao enviar mídia");
      throw new AppError("ERR_SENDING_WAPP_MSG");
    }
  }

  const msg = await CreateMessageService({
    wid, ticketId: ticket.id, body: bodyText, fromMe: true, read: true, mediaType: kind, mediaUrl: storedName,
    ack: 1, contactId: ticket.contactId, userId: opts.userId, quotedMsgId: opts.quotedMsg?.id ?? null,
    queueId: ticket.queueId, remoteJid, dataJson, channel: ticket.channel
  }, ticket.companyId);

  await updateTicketLastMessage(ticket, `📎 ${bodyText}`);
  await bumpSent(ticket.whatsappId);
  return msg;
};
