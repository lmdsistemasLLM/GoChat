import { Router } from "express";
import fs from "fs";
import path from "path";
import mime from "mime-types";
import Whatsapp from "../models/Whatsapp.js";
import { lookupHash } from "../helpers/Crypto.js";
import Message from "../models/Message.js";
import CreateOrUpdateContactService from "../services/ContactServices/CreateOrUpdateContactService.js";
import FindOrCreateTicketService from "../services/TicketServices/FindOrCreateTicketService.js";
import CreateMessageService, { updateTicketLastMessage } from "../services/MessageServices/CreateMessageService.js";
import { handleIncomingMessage } from "../services/ChatbotServices/ChatbotService.js";
import { downloadOficialMedia } from "../services/WhatsappOficial/OficialApi.js";
import { handleCampaignConfirmation } from "../services/CampaignServices/CampaignService.js";
import { companyFolder } from "../config/upload.js";
import { emitToCompany } from "../libs/socket.js";
import logger from "../utils/logger.js";

// Webhook da Meta Cloud API. URL de callback: {BACKEND_URL}/webhook/oficial/{token da conexão}
const routes = Router();

routes.get("/webhook/oficial/:token", async (req, res) => {
  const whatsapp = await Whatsapp.findOne({ where: { tokenHash: lookupHash(req.params.token), channel: "whatsapp_oficial" } });
  if (whatsapp && req.query["hub.mode"] === "subscribe" && req.query["hub.verify_token"] === whatsapp.token) {
    res.status(200).send(String(req.query["hub.challenge"]));
    return;
  }
  res.sendStatus(403);
});

const ACK: Record<string, number> = { sent: 1, delivered: 2, read: 3 };

routes.post("/webhook/oficial/:token", async (req, res) => {
  res.sendStatus(200); // a Meta exige resposta rápida
  try {
    const whatsapp = await Whatsapp.findOne({ where: { tokenHash: lookupHash(req.params.token), channel: "whatsapp_oficial" }, include: ["queues"] });
    if (!whatsapp) return;
    const { companyId } = whatsapp;

    for (const entry of req.body?.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value ?? {};

        for (const status of value.statuses ?? []) {
          const message = await Message.findOne({ where: { wid: status.id, companyId } });
          if (message && ACK[status.status] > message.ack) {
            await message.update({ ack: ACK[status.status] });
            emitToCompany(companyId, `company-${companyId}-appMessage`, { action: "update", message });
          }
        }

        for (const msg of value.messages ?? []) {
          const profile = (value.contacts ?? []).find((c: any) => c.wa_id === msg.from);
          const contact = await CreateOrUpdateContactService({
            name: profile?.profile?.name ?? msg.from,
            number: msg.from,
            companyId,
            whatsappId: whatsapp.id,
            channel: "whatsapp_oficial"
          });
          const { ticket } = await FindOrCreateTicketService({ contact, whatsapp, unreadMessages: 1, companyId });

          let body = "";
          let mediaType = "chat";
          let mediaUrl: string | null = null;
          const media = msg.image ?? msg.video ?? msg.audio ?? msg.document ?? msg.sticker;

          if (msg.type === "text") body = msg.text?.body ?? "";
          else if (msg.type === "button") body = msg.button?.text ?? "";
          else if (msg.type === "interactive") body = msg.interactive?.button_reply?.title ?? msg.interactive?.list_reply?.title ?? "";
          else if (msg.type === "location") {
            mediaType = "location";
            body = `https://maps.google.com/maps?q=${msg.location.latitude},${msg.location.longitude}&z=17`;
          } else if (media?.id) {
            mediaType = msg.type === "document" ? "document" : msg.type;
            body = media.caption ?? media.filename ?? "";
            try {
              const { buffer, mimetype } = await downloadOficialMedia(whatsapp, media.id);
              const name = `${Date.now()}_${(media.filename ? path.parse(media.filename).name : msg.type).replace(/[^a-zA-Z0-9_-]/g, "_")}.${mime.extension(mimetype) || "bin"}`;
              fs.writeFileSync(path.join(companyFolder(companyId), name), buffer);
              mediaUrl = name;
            } catch (err) {
              logger.warn({ err }, "ERR_WAPP_DOWNLOAD_MEDIA");
            }
          }

          const quoted = msg.context?.id ? await Message.findOne({ where: { wid: msg.context.id, companyId } }) : null;
          await CreateMessageService({
            wid: msg.id, ticketId: ticket.id, contactId: contact.id, body: body || mediaUrl || "", fromMe: false,
            mediaType, mediaUrl, quotedMsgId: quoted?.id ?? null, queueId: ticket.queueId, channel: "whatsapp_oficial",
            dataJson: JSON.stringify(msg), createdAt: new Date(Number(msg.timestamp) * 1000)
          }, companyId);
          await updateTicketLastMessage(ticket, body || `📎 ${mediaType}`);
          await Whatsapp.increment("receivedMessages", { where: { id: whatsapp.id } });
          if (await handleCampaignConfirmation(ticket, contact).catch(() => false)) continue;
          await handleIncomingMessage(ticket, contact, body);
        }
      }
    }
  } catch (err) {
    logger.error({ err }, "Erro no webhook oficial");
  }
});

export default routes;
