import fs from "fs";
import path from "path";
import mime from "mime-types";
import { format } from "date-fns";
import {
  WAMessage,
  downloadMediaMessage,
  getContentType,
  isJidGroup,
  isJidStatusBroadcast,
  isJidBroadcast,
  isLidUser,
  jidNormalizedUser,
  normalizeMessageContent,
  proto
} from "@whiskeysockets/baileys";
import { Session } from "../../libs/wbot.js";
import Whatsapp from "../../models/Whatsapp.js";
import Message from "../../models/Message.js";
import Contact from "../../models/Contact.js";
import Ticket from "../../models/Ticket.js";
import { companyFolder } from "../../config/upload.js";
import CreateOrUpdateContactService from "../ContactServices/CreateOrUpdateContactService.js";
import { handleCampaignConfirmation } from "../CampaignServices/CampaignService.js";
import FindOrCreateTicketService from "../TicketServices/FindOrCreateTicketService.js";
import ShowTicketService from "../TicketServices/ShowTicketService.js";
import CreateMessageService, { messageIncludes, updateTicketLastMessage } from "../MessageServices/CreateMessageService.js";
import { sendText } from "../MessageServices/SendMessageService.js";
import { handleIncomingMessage } from "../ChatbotServices/ChatbotService.js";
import { getSettings } from "../../helpers/DefaultSettings.js";
import { emitToCompany } from "../../libs/socket.js";
import logger from "../../utils/logger.js";

const MEDIA_TYPES: Record<string, string> = {
  imageMessage: "image",
  videoMessage: "video",
  ptvMessage: "video",
  audioMessage: "audio",
  documentMessage: "document",
  documentWithCaptionMessage: "document",
  stickerMessage: "sticker"
};

export const getMessageType = (msg: WAMessage): string | undefined => {
  const content = normalizeMessageContent(msg.message);
  return content ? getContentType(content) : undefined;
};

export const getBodyMessage = (msg: WAMessage): string => {
  const content = normalizeMessageContent(msg.message);
  if (!content) return "";
  const type = getContentType(content);
  switch (type) {
    case "conversation": return content.conversation ?? "";
    case "extendedTextMessage": return content.extendedTextMessage?.text ?? "";
    case "imageMessage": return content.imageMessage?.caption ?? "";
    case "videoMessage": return content.videoMessage?.caption ?? "";
    case "documentMessage": return content.documentMessage?.caption || content.documentMessage?.fileName || "Arquivo";
    case "audioMessage": return "Áudio";
    case "stickerMessage": return "Figurinha";
    case "locationMessage":
    case "liveLocationMessage": {
      const loc = content.locationMessage ?? content.liveLocationMessage;
      return `https://maps.google.com/maps?q=${loc?.degreesLatitude},${loc?.degreesLongitude}&z=17`;
    }
    case "contactMessage": return content.contactMessage?.vcard ?? "";
    case "contactsArrayMessage":
      return (content.contactsArrayMessage?.contacts ?? []).map(c => c.vcard).join("\n");
    case "buttonsResponseMessage": return content.buttonsResponseMessage?.selectedDisplayText ?? "";
    case "listResponseMessage":
      return content.listResponseMessage?.singleSelectReply?.selectedRowId || content.listResponseMessage?.title || "";
    case "templateButtonReplyMessage": return content.templateButtonReplyMessage?.selectedId ?? "";
    case "interactiveResponseMessage":
      return content.interactiveResponseMessage?.body?.text ?? "";
    case "reactionMessage": return content.reactionMessage?.text ?? "";
    default: return "";
  }
};

const mediaTypeOf = (type?: string): string => {
  if (!type) return "chat";
  if (MEDIA_TYPES[type]) return MEDIA_TYPES[type];
  if (type === "locationMessage" || type === "liveLocationMessage") return "location";
  if (type === "contactMessage") return "vcard";
  if (type === "contactsArrayMessage") return "contactsArray";
  return "chat";
};

// Número do contato: prefere o telefone (PN) quando o jid é LID
const resolveContactJid = (msg: WAMessage, isGroup: boolean): { jid: string; number: string } => {
  const key = msg.key;
  let jid = isGroup ? key.participant ?? "" : key.remoteJid ?? "";
  const alt = isGroup ? key.participantAlt : key.remoteJidAlt;
  const pnJid = isLidUser(jid) && alt ? alt : jid;
  const number = jidNormalizedUser(pnJid).split("@")[0];
  if (!isGroup) jid = key.remoteJid ?? jid;
  return { jid, number };
};

const downloadMedia = async (wbot: Session, msg: WAMessage, companyId: number): Promise<string | null> => {
  try {
    const buffer = await downloadMediaMessage(msg, "buffer", {}, {
      logger: undefined as any,
      reuploadRequest: wbot.updateMediaMessage
    });
    const content = normalizeMessageContent(msg.message);
    const type = content ? getContentType(content) : undefined;
    const media: any = type ? (content as any)[type] : null;
    const mimetype: string = media?.mimetype?.split(";")[0] ?? "application/octet-stream";
    const ext = mime.extension(mimetype) || "bin";
    const original: string | undefined = media?.fileName;
    const base = original
      ? path.basename(original, path.extname(original)).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 50)
      : type?.replace("Message", "") ?? "media";
    const fileName = `${Date.now()}_${base}.${original ? path.extname(original).slice(1) || ext : ext}`;
    fs.writeFileSync(path.join(companyFolder(companyId), fileName), buffer);
    return fileName;
  } catch (err) {
    logger.warn({ err, id: msg.key.id }, "ERR_WAPP_DOWNLOAD_MEDIA");
    return null;
  }
};

const handleReaction = async (msg: WAMessage, companyId: number): Promise<void> => {
  const reaction = msg.message?.reactionMessage;
  if (!reaction?.key?.id) return;
  const target = await Message.findOne({ where: { wid: reaction.key.id, companyId } });
  if (!target) return;
  const from = msg.key.fromMe ? "me" : msg.key.participant || msg.key.remoteJid || "";
  const list = (target.reactions ?? []).filter(r => r.from !== from);
  if (reaction.text) list.push({ emoji: reaction.text, from });
  await target.update({ reactions: list });
  await target.reload({ include: messageIncludes });
  emitToCompany(companyId, `company-${companyId}-appMessage`, { action: "update", message: target });
};

// Mensagem apagada (REVOKE) ou editada (MESSAGE_EDIT)
const handleProtocol = async (msg: WAMessage, companyId: number): Promise<boolean> => {
  const protocol = msg.message?.protocolMessage;
  if (!protocol?.key?.id) return false;
  const target = await Message.findOne({ where: { wid: protocol.key.id, companyId } });
  if (!target) return true;

  if (protocol.type === proto.Message.ProtocolMessage.Type.REVOKE) {
    await target.update({ isDeleted: true });
  } else if (protocol.type === proto.Message.ProtocolMessage.Type.MESSAGE_EDIT) {
    const edited = protocol.editedMessage;
    const text = edited?.conversation ?? edited?.extendedTextMessage?.text ?? target.body;
    await target.update({ body: text, isEdited: true });
  } else {
    return true;
  }
  await target.reload({ include: messageIncludes });
  emitToCompany(companyId, `company-${companyId}-appMessage`, { action: "update", message: target });
  return true;
};

const handleMessage = async (wbot: Session, msg: WAMessage, whatsapp: Whatsapp): Promise<void> => {
  const { companyId } = whatsapp;
  const remoteJid = msg.key.remoteJid ?? "";
  if (!msg.message || isJidStatusBroadcast(remoteJid) || isJidBroadcast(remoteJid)) return;

  const type = getMessageType(msg);
  if (!type || type === "senderKeyDistributionMessage" || type === "messageContextInfo") return;
  if (type === "reactionMessage") return handleReaction(msg, companyId);
  if (type === "protocolMessage") {
    await handleProtocol(msg, companyId);
    return;
  }

  // Já gravada (mensagem enviada pelo sistema)
  if (msg.key.id && (await Message.count({ where: { wid: msg.key.id, companyId } }))) return;

  const isGroup = Boolean(isJidGroup(remoteJid));
  const settings = await getSettings(companyId);
  if (isGroup && (settings.CheckMsgIsGroup === "enabled" || !whatsapp.allowGroup)) return;

  const fromMe = Boolean(msg.key.fromMe);
  const body = getBodyMessage(msg);
  const mediaType = mediaTypeOf(type);
  const hasMedia = Boolean(MEDIA_TYPES[type]);
  if (!body && !hasMedia && mediaType === "chat") return;

  let groupContact: Contact | null = null;
  if (isGroup) {
    const meta = await wbot.groupMetadata(remoteJid).catch(() => null);
    groupContact = await CreateOrUpdateContactService({
      name: meta?.subject || remoteJid.split("@")[0],
      number: remoteJid.split("@")[0],
      remoteJid,
      isGroup: true,
      companyId,
      whatsappId: whatsapp.id
    });
  }

  let contact: Contact;
  if (fromMe && !isGroup) {
    const { jid, number } = resolveContactJid(msg, false);
    contact = await CreateOrUpdateContactService({ name: number, number, remoteJid: jid, companyId, whatsappId: whatsapp.id });
  } else {
    const { jid, number } = resolveContactJid(msg, isGroup);
    const profilePicUrl = await wbot.profilePictureUrl(jid, "image").catch(() => undefined);
    contact = await CreateOrUpdateContactService({
      name: msg.pushName || number,
      number,
      remoteJid: jid,
      profilePicUrl,
      companyId,
      whatsappId: whatsapp.id
    });
  }

  // Contato bloqueado: ignora
  if (!contact.active && !fromMe) return;

  const { ticket } = await FindOrCreateTicketService({
    contact, whatsapp, unreadMessages: fromMe ? 0 : 1, companyId, groupContact, fromMe
  });

  const mediaFile = hasMedia ? await downloadMedia(wbot, msg, companyId) : null;

  const content = normalizeMessageContent(msg.message);
  const contextInfo = (content as any)?.[type]?.contextInfo as proto.IContextInfo | undefined;
  const quoted = contextInfo?.stanzaId
    ? await Message.findOne({ where: { wid: contextInfo.stanzaId, companyId } })
    : null;

  await CreateMessageService({
    wid: msg.key.id ?? undefined,
    ticketId: ticket.id,
    contactId: fromMe ? null : contact.id,
    body: body || (mediaFile ?? ""),
    fromMe,
    read: fromMe,
    mediaType,
    mediaUrl: mediaFile,
    ack: fromMe ? 1 : 0,
    quotedMsgId: quoted?.id ?? null,
    queueId: ticket.queueId,
    remoteJid,
    participant: msg.key.participant ?? null,
    dataJson: JSON.stringify(msg),
    isForwarded: Boolean(contextInfo?.isForwarded),
    channel: "whatsapp",
    createdAt: msg.messageTimestamp ? new Date(Number(msg.messageTimestamp) * 1000) : undefined
  }, companyId);

  await updateTicketLastMessage(ticket, hasMedia && !body ? `📎 ${mediaType}` : body);
  if (!fromMe) await Whatsapp.increment("receivedMessages", { where: { id: whatsapp.id } });

  if (fromMe || isGroup) return;

  // Áudio de contatos não autorizados
  if (mediaType === "audio" && settings.acceptAudioMessageContact === "disabled" && !contact.acceptAudioMessage) {
    await sendText(ticket, "*Mensagem automática:*\n\nInfelizmente não conseguimos ouvir áudios por este canal. Por favor, envie uma mensagem de texto.", { raw: true });
    return;
  }

  // Resposta a uma mensagem de confirmação de campanha
  if (await handleCampaignConfirmation(ticket, contact).catch(() => false)) return;

  await handleIncomingMessage(ticket, contact, body);
};

// Atualização de ack (enviado / entregue / lido)
const handleAck = async (key: proto.IMessageKey, status: number, companyId: number): Promise<void> => {
  if (!key.id) return;
  const message = await Message.findOne({ where: { wid: key.id, companyId } });
  if (!message) return;
  const ack = Math.max(0, status - 1);
  if (ack <= message.ack) return;
  await message.update({ ack });
  emitToCompany(companyId, `company-${companyId}-appMessage`, { action: "update", message });
};

// Ligações recebidas (por id), para saber o ticket e se fomos nós que recusamos.
// Observação: o WhatsApp não avisa os aparelhos conectados quando uma ligação atendida no celular
// termina (só manda accept + terminate imediato), então não dá para detectar "em ligação" sozinho.
// O sinal confiável é o "reject" que chega quando o atendente recusa a ligação no celular.
interface TrackedCall { ticketId: number; systemRejected: boolean; at: number }
const trackedCalls = new Map<string, TrackedCall>();
const CALL_TTL_MS = 10 * 60 * 1000;

const pruneCalls = (): void => {
  for (const [id, c] of trackedCalls) if (Date.now() - c.at > CALL_TTL_MS) trackedCalls.delete(id);
};

// Quem liga vem como LID (ex.: 51844701262026@lid). Usa o contato que já tem esse jid, ou o número
// real (callerPn) quando o WhatsApp envia; só cria contato pelo LID em último caso.
const resolveCallContact = async (call: { from: string; callerPn?: string }, whatsapp: Whatsapp): Promise<Contact> => {
  const jid = jidNormalizedUser(call.from);
  const existing = await Contact.findOne({ where: { remoteJid: jid, companyId: whatsapp.companyId } });
  if (existing) return existing;
  const pn = call.callerPn ? jidNormalizedUser(call.callerPn).split("@")[0].replace(/\D/g, "") : "";
  const number = pn || jid.split("@")[0];
  return CreateOrUpdateContactService({ name: number, number, remoteJid: jid, companyId: whatsapp.companyId, whatsappId: whatsapp.id });
};

export const wbotMessageListener = (wbot: Session, whatsapp: Whatsapp): void => {
  wbot.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify" && type !== "append") return;
    for (const msg of messages) {
      try {
        await handleMessage(wbot, msg, whatsapp);
      } catch (err) {
        logger.error({ err, id: msg.key.id }, "Erro ao processar mensagem");
      }
    }
  });

  wbot.ev.on("messages.update", async updates => {
    for (const { key, update } of updates) {
      if (typeof update.status === "number") {
        await handleAck(key, update.status, whatsapp.companyId).catch(() => undefined);
      }
    }
  });

  // Ligações:
  // - "Rejeitar ligações" (acceptCallWhatsapp) habilitado: recusa toda ligação e envia AcceptCallWhatsappMessage;
  // - desabilitado: a ligação toca normalmente no celular. Com "ligação em andamento" (callBusyEnabled)
  //   habilitado, quando o atendente recusa a ligação no celular o contato recebe callBusyMessage.
  wbot.ev.on("call", async calls => {
    const settings = await getSettings(whatsapp.companyId);
    pruneCalls();
    for (const call of calls) {
      logger.info({ whatsappId: whatsapp.id, callId: call.id, status: call.status, from: call.from, callerPn: call.callerPn }, "Evento de ligação");
      try {
        if (call.status === "offer") {
          const rejectAll = settings.acceptCallWhatsapp === "enabled";
          const contact = await resolveCallContact(call, whatsapp);
          const { ticket } = await FindOrCreateTicketService({ contact, whatsapp, unreadMessages: 1, companyId: whatsapp.companyId });
          trackedCalls.set(call.id, { ticketId: ticket.id, systemRejected: rejectAll, at: Date.now() });
          await CreateMessageService({
            wid: call.id,
            ticketId: ticket.id,
            contactId: contact.id,
            body: `Chamada de ${call.isVideo ? "vídeo" : "voz"} ${rejectAll ? "recusada" : "recebida"} às ${format(new Date(), "HH:mm")}`,
            fromMe: false,
            mediaType: "call_log",
            channel: "whatsapp"
          }, whatsapp.companyId);
          if (rejectAll) {
            await wbot.rejectCall(call.id, call.from).catch(() => undefined);
            if (settings.AcceptCallWhatsappMessage?.trim()) await sendText(ticket, settings.AcceptCallWhatsappMessage, { raw: true });
          }
          continue;
        }

        // Atendente recusou no celular (não foi o sistema): mensagem de ligação em andamento
        if (call.status === "reject" && settings.acceptCallWhatsapp !== "enabled" && settings.callBusyEnabled === "enabled") {
          const tracked = trackedCalls.get(call.id);
          if (!tracked || tracked.systemRejected) continue;
          tracked.systemRejected = true; // evita enviar duas vezes
          if (!settings.callBusyMessage?.trim()) continue;
          const ticket = await ShowTicketService(tracked.ticketId, whatsapp.companyId);
          await sendText(ticket, settings.callBusyMessage, { raw: true });
        }
      } catch (err) {
        logger.error({ err, callId: call.id }, "Erro ao processar chamada");
      }
    }
  });
};

export const reloadTicketMessages = async (ticket: Ticket): Promise<Message[]> =>
  Message.findAll({ where: { ticketId: ticket.id }, include: messageIncludes, order: [["createdAt", "ASC"]] });
