import fs from "fs";
import path from "path";
import mime from "mime-types";
import AppError from "../../errors/AppError.js";
import Ticket from "../../models/Ticket.js";
import Whatsapp from "../../models/Whatsapp.js";
import logger from "../../utils/logger.js";

// WhatsApp API Oficial (Meta Cloud API): phone_number_id + send_token
// META_GRAPH_URL permite apontar para um mock em testes locais
const GRAPH = process.env.META_GRAPH_URL || "https://graph.facebook.com/v21.0";

const getConnection = async (ticket: Ticket): Promise<Whatsapp> => {
  const whatsapp = await Whatsapp.findByPk(ticket.whatsappId);
  if (!whatsapp?.phone_number_id || !whatsapp.send_token) throw new AppError("ERR_WAPP_NOT_INITIALIZED");
  return whatsapp;
};

const graphPost = async (whatsapp: Whatsapp, endpoint: string, body: unknown): Promise<any> => {
  const res = await fetch(`${GRAPH}/${whatsapp.phone_number_id}/${endpoint}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${whatsapp.send_token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    logger.error({ status: res.status, json }, "Erro na API Oficial");
    throw new AppError("ERR_SENDING_WAPP_MSG");
  }
  return json;
};

export const sendOficialText = async (ticket: Ticket, body: string): Promise<string | undefined> => {
  const whatsapp = await getConnection(ticket);
  const json = await graphPost(whatsapp, "messages", {
    messaging_product: "whatsapp",
    to: ticket.contact.number,
    type: "text",
    text: { body, preview_url: true }
  });
  return json?.messages?.[0]?.id;
};

const uploadMedia = async (whatsapp: Whatsapp, filePath: string): Promise<string> => {
  const form = new FormData();
  const mimetype = mime.lookup(filePath) || "application/octet-stream";
  form.append("messaging_product", "whatsapp");
  form.append("type", mimetype);
  form.append("file", new Blob([fs.readFileSync(filePath)], { type: mimetype }), path.basename(filePath));
  const res = await fetch(`${GRAPH}/${whatsapp.phone_number_id}/media`, {
    method: "POST",
    headers: { Authorization: `Bearer ${whatsapp.send_token}` },
    body: form
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok || !json.id) throw new AppError("ERR_SENDING_WAPP_MSG");
  return json.id;
};

export const sendOficialMedia = async (
  ticket: Ticket, filePath: string, kind: string, caption: string, fileName: string
): Promise<string | undefined> => {
  const whatsapp = await getConnection(ticket);
  const mediaId = await uploadMedia(whatsapp, filePath);
  const payload: Record<string, unknown> = { id: mediaId };
  if (kind !== "audio" && caption) payload.caption = caption;
  if (kind === "document") payload.filename = fileName;
  const json = await graphPost(whatsapp, "messages", {
    messaging_product: "whatsapp",
    to: ticket.contact.number,
    type: kind,
    [kind]: payload
  });
  return json?.messages?.[0]?.id;
};

export const downloadOficialMedia = async (whatsapp: Whatsapp, mediaId: string): Promise<{ buffer: Buffer; mimetype: string }> => {
  const meta: any = await (await fetch(`${GRAPH}/${mediaId}`, {
    headers: { Authorization: `Bearer ${whatsapp.send_token}` }
  })).json();
  const res = await fetch(meta.url, { headers: { Authorization: `Bearer ${whatsapp.send_token}` } });
  if (!res.ok) throw new AppError("ERR_WAPP_DOWNLOAD_MEDIA");
  return { buffer: Buffer.from(await res.arrayBuffer()), mimetype: meta.mime_type };
};

// Templates (WABA)
export const listTemplates = async (whatsapp: Whatsapp): Promise<any[]> => {
  if (!whatsapp.waba_id || !whatsapp.send_token) return [];
  const res = await fetch(`${GRAPH}/${whatsapp.waba_id}/message_templates?limit=200`, {
    headers: { Authorization: `Bearer ${whatsapp.send_token}` }
  });
  const json: any = await res.json().catch(() => ({}));
  return json?.data ?? [];
};

export const sendOficialTemplate = async (
  ticket: Ticket, name: string, language: string, components: unknown[] = []
): Promise<string | undefined> => {
  const whatsapp = await getConnection(ticket);
  const json = await graphPost(whatsapp, "messages", {
    messaging_product: "whatsapp",
    to: ticket.contact.number,
    type: "template",
    template: { name, language: { code: language }, components }
  });
  return json?.messages?.[0]?.id;
};
