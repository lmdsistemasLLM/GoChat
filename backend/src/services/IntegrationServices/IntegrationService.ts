import crypto from "crypto";
import fs from "fs";
import path from "path";
import mime from "mime-types";
import { Op } from "sequelize";
import Ticket from "../../models/Ticket.js";
import Message from "../../models/Message.js";
import Prompt from "../../models/Prompt.js";
import QueueIntegration from "../../models/QueueIntegration.js";
import { sendMedia, sendText } from "../MessageServices/SendMessageService.js";
import { companyFolder } from "../../config/upload.js";
import ShowTicketService from "../TicketServices/ShowTicketService.js";
import { createTicketLog, emitTicketUpdate } from "../TicketServices/TicketEvents.js";
import { startFlow } from "../FlowBuilderServices/FlowExecutor.js";
import logger from "../../utils/logger.js";

// Integrações de fila/conexão (§6.4): chatbot, flowbuilder, openai, dialogflow, n8n, webhook, typebot.
// Ticket em integração: useIntegration = true + integrationId (ou promptId para o Talk.Ai).

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

const updateAndEmit = async (ticket: Ticket, data: Record<string, unknown>): Promise<Ticket> => {
  const oldStatus = ticket.status;
  await ticket.update(data);
  const full = await ShowTicketService(ticket.id, ticket.companyId);
  emitTicketUpdate(full, oldStatus);
  return full;
};

const reply = (ticket: Ticket, text: string): Promise<unknown> => sendText(ticket, text, { raw: true });

// Sai da integração e deixa o ticket aguardando atendimento humano
export const stopIntegration = async (ticket: Ticket, extra: Record<string, unknown> = {}): Promise<Ticket> =>
  updateAndEmit(ticket, {
    useIntegration: false, integrationId: null, promptId: null, typebotSessionId: null, typebotStatus: false, ...extra
  });

const fetchJson = async (url: string, init: RequestInit = {}): Promise<{ status: number; data: any }> => {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30000) });
  const text = await res.text();
  let data: any = text;
  try { data = text ? JSON.parse(text) : null; } catch { /* texto puro */ }
  return { status: res.status, data };
};

// Baixa uma mídia externa para a pasta da empresa e envia pelo canal do ticket
const sendRemoteMedia = async (ticket: Ticket, url: string, caption?: string): Promise<void> => {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
    const type = res.headers.get("content-type")?.split(";")[0] ?? "application/octet-stream";
    const ext = mime.extension(type) || path.extname(new URL(url).pathname).slice(1) || "bin";
    const file = path.join(companyFolder(ticket.companyId), `${Date.now()}_integration.${ext}`);
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    await sendMedia(ticket, file, { caption });
  } catch (err) {
    logger.warn({ err, url }, "Integração: falha ao baixar mídia, enviando link");
    await reply(ticket, caption ? `${caption}\n${url}` : url);
  }
};

const contactPayload = (ticket: Ticket) => ({
  id: ticket.contact?.id, name: ticket.contact?.name, number: ticket.contact?.number, email: ticket.contact?.email
});

// ---------------- Webhook / n8n ----------------
// Envia a mensagem para a URL. Resposta opcional: { reply | message | text: string, messages: string[], end: boolean }
const handleWebhook = async (ticket: Ticket, integration: QueueIntegration, body: string): Promise<void> => {
  if (!integration.urlN8N) return;
  const payload = {
    event: "message", integration: { id: integration.id, type: integration.type, name: integration.name },
    ticket: { id: ticket.id, uuid: ticket.uuid, status: ticket.status, queueId: ticket.queueId, whatsappId: ticket.whatsappId },
    contact: contactPayload(ticket), message: body, companyId: ticket.companyId
  };
  try {
    const { data } = await fetchJson(integration.urlN8N, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
    });
    if (!data || typeof data !== "object") return;
    const texts: string[] = [];
    for (const key of ["reply", "message", "text", "output"]) if (typeof data[key] === "string") texts.push(data[key]);
    if (Array.isArray(data.messages)) texts.push(...data.messages.filter((m: unknown) => typeof m === "string"));
    for (const text of texts) await reply(ticket, text);
    if (data.end === true) await stopIntegration(ticket);
  } catch (err) {
    logger.warn({ err, integrationId: integration.id }, "Integração webhook/n8n: falha na chamada");
  }
};

// ---------------- Typebot ----------------
// API pública do viewer: /api/v1/typebots/{slug}/startChat e /api/v1/sessions/{id}/continueChat
const richTextToString = (nodes: any[]): string =>
  (nodes ?? []).map(node => {
    if (typeof node.text === "string") {
      let t = node.text;
      if (node.bold) t = `*${t}*`;
      if (node.italic) t = `_${t}_`;
      return t;
    }
    if (node.type === "a" && node.url) return `${richTextToString(node.children)} (${node.url})`;
    if (node.type === "variable") return (node.children ?? []).map((c: any) => richTextToString(c.children ?? [c])).join("");
    const inner = richTextToString(node.children ?? []);
    return node.type === "p" ? `${inner}\n` : inner;
  }).join("");

interface TypebotResponse {
  sessionId?: string;
  messages?: any[];
  input?: any;
}

const typebotBase = (integration: QueueIntegration): string => (integration.urlN8N ?? "").replace(/\/+$/, "");

const typebotStart = async (integration: QueueIntegration, ticket: Ticket | null, message?: string): Promise<{ status: number; data: TypebotResponse }> =>
  fetchJson(`${typebotBase(integration)}/api/v1/typebots/${integration.typebotSlug}/startChat`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...(message ? { message: { type: "text", text: message } } : {}),
      isStreamEnabled: false,
      prefilledVariables: ticket ? {
        number: ticket.contact?.number, pushName: ticket.contact?.name, name: ticket.contact?.name, ticketId: ticket.id
      } : {}
    })
  });

const typebotContinue = async (integration: QueueIntegration, sessionId: string, message: string) =>
  fetchJson(`${typebotBase(integration)}/api/v1/sessions/${sessionId}/continueChat`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: { type: "text", text: message } })
  });

const deliverTypebot = async (ticket: Ticket, integration: QueueIntegration, data: TypebotResponse): Promise<string[]> => {
  const delay = Math.max(0, Number(integration.typebotDelayMessage) || 0);
  for (const msg of data.messages ?? []) {
    const content = msg.content ?? {};
    if (msg.type === "text") {
      const text = content.type === "markdown" ? content.markdown : richTextToString(content.richText ?? []);
      if (text?.trim()) await reply(ticket, text.trim());
    } else if (["image", "video", "audio"].includes(msg.type) && content.url) {
      await sendRemoteMedia(ticket, content.url);
    } else if (msg.type === "embed" && content.url) {
      await reply(ticket, content.url);
    }
    if (delay) await sleep(delay);
  }

  // Botões viram lista numerada; o número digitado é convertido no texto do botão
  const items: string[] = (data.input?.items ?? []).map((i: any) => String(i.content ?? "")).filter(Boolean);
  if (items.length) await reply(ticket, items.map((item, idx) => `*[ ${idx + 1} ]* - ${item}`).join("\n"));
  return items;
};

const handleTypebot = async (ticket: Ticket, integration: QueueIntegration, body: string): Promise<void> => {
  const answer = body.trim();
  const state = (ticket.dataWebhook && typeof ticket.dataWebhook === "object") ? ticket.dataWebhook : {};
  const lower = answer.toLowerCase();

  if (integration.typebotKeywordFinish && lower === integration.typebotKeywordFinish.trim().toLowerCase()) {
    await stopIntegration(ticket, { status: "closed" });
    await createTicketLog(ticket.id, "clientClosed");
    return;
  }

  const expired = integration.typebotExpires > 0 && state.typebotLastAt
    && Date.now() - Number(state.typebotLastAt) > integration.typebotExpires * 60_000;
  const restart = integration.typebotKeywordRestart && lower === integration.typebotKeywordRestart.trim().toLowerCase();

  let sessionId = ticket.typebotSessionId;
  if (restart || expired) {
    sessionId = null as unknown as string;
    if (restart && integration.typebotRestartMessage) await reply(ticket, integration.typebotRestartMessage);
  }

  try {
    let result: { status: number; data: TypebotResponse };
    if (!sessionId) {
      result = await typebotStart(integration, ticket);
    } else {
      const choices: string[] = state.typebotChoices ?? [];
      const message = /^\d+$/.test(answer) && choices[Number(answer) - 1] ? choices[Number(answer) - 1] : answer;
      result = await typebotContinue(integration, sessionId, message);
    }

    if (result.status >= 400 || !result.data || typeof result.data !== "object") {
      if (integration.typebotUnknownMessage) await reply(ticket, integration.typebotUnknownMessage);
      return;
    }

    const choices = await deliverTypebot(ticket, integration, result.data);
    const newSession = result.data.sessionId ?? sessionId;

    if (!result.data.input) {
      // Fim do fluxo do Typebot: o ticket segue para atendimento humano
      await stopIntegration(ticket, { status: ticket.status === "chatbot" ? "pending" : ticket.status });
      return;
    }
    await ticket.update({
      typebotSessionId: newSession, typebotStatus: true,
      dataWebhook: { ...state, typebotChoices: choices, typebotLastAt: Date.now() }
    });
  } catch (err) {
    logger.warn({ err, integrationId: integration.id }, "Integração Typebot: falha na chamada");
  }
};

// ---------------- Dialogflow (REST v2 com conta de serviço) ----------------
const googleTokens = new Map<number, { token: string; expiresAt: number }>();

const base64url = (input: string | Buffer): string => Buffer.from(input).toString("base64url");

const googleAccessToken = async (integration: QueueIntegration): Promise<{ token: string; projectId: string }> => {
  const credentials = JSON.parse(integration.jsonContent || "{}");
  const projectId = integration.projectName || credentials.project_id;
  const cached = googleTokens.get(integration.id);
  if (cached && cached.expiresAt > Date.now() + 60_000) return { token: cached.token, projectId };

  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(JSON.stringify({
    iss: credentials.client_email, scope: "https://www.googleapis.com/auth/dialogflow",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600
  }));
  const signature = crypto.createSign("RSA-SHA256").update(`${header}.${claims}`).sign(credentials.private_key, "base64url");
  const { data } = await fetchJson("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${header}.${claims}.${signature}` })
  });
  if (!data?.access_token) throw new Error(`Dialogflow: falha na autenticação (${JSON.stringify(data)})`);
  googleTokens.set(integration.id, { token: data.access_token, expiresAt: Date.now() + Number(data.expires_in ?? 3600) * 1000 });
  return { token: data.access_token, projectId };
};

const dialogflowDetect = async (integration: QueueIntegration, sessionId: string, text: string) => {
  const { token, projectId } = await googleAccessToken(integration);
  const { status, data } = await fetchJson(
    `https://dialogflow.googleapis.com/v2/projects/${projectId}/agent/sessions/${encodeURIComponent(sessionId)}:detectIntent`,
    {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ queryInput: { text: { text, languageCode: integration.language || "pt-BR" } } })
    }
  );
  if (status >= 400) throw new Error(`Dialogflow: ${JSON.stringify(data)}`);
  return data?.queryResult ?? {};
};

const handleDialogflow = async (ticket: Ticket, integration: QueueIntegration, body: string): Promise<void> => {
  if (!body.trim()) return;
  try {
    const result = await dialogflowDetect(integration, `${ticket.companyId}-${ticket.contact?.number ?? ticket.contactId}`, body);
    const texts: string[] = [];
    for (const m of result.fulfillmentMessages ?? []) texts.push(...(m.text?.text ?? []));
    if (!texts.length && result.fulfillmentText) texts.push(result.fulfillmentText);
    for (const text of texts.filter(Boolean)) await reply(ticket, text);
    if (result.intent?.endInteraction) await stopIntegration(ticket);
  } catch (err) {
    logger.warn({ err, integrationId: integration.id }, "Integração Dialogflow: falha na chamada");
  }
};

// ---------------- OpenAI (Talk.Ai) ----------------
const TRANSFER_ACTION = "Ação: Transferir para o setor de atendimento";

export const openAiChat = async (prompt: Prompt, messages: { role: string; content: string }[]): Promise<string> => {
  const { status, data } = await fetchJson("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${prompt.apiKey}` },
    body: JSON.stringify({
      model: prompt.model || "gpt-4o-mini", messages,
      max_tokens: prompt.maxTokens || 100, temperature: prompt.temperature ?? 1
    })
  });
  if (status >= 400) throw new Error(`OpenAI: ${data?.error?.message ?? status}`);
  return String(data?.choices?.[0]?.message?.content ?? "").trim();
};

const handleOpenAi = async (ticket: Ticket, prompt: Prompt): Promise<void> => {
  const history = await Message.findAll({
    where: { ticketId: ticket.id, isPrivate: { [Op.not]: true }, mediaType: { [Op.in]: ["chat", "conversation", "extendedTextMessage"] } },
    order: [["createdAt", "DESC"]],
    limit: Math.max(1, prompt.maxMessages || 10)
  });
  const firstName = (ticket.contact?.name ?? "").split(" ")[0];
  const system = [
    `Nas respostas utilize o nome ${firstName || "do cliente"} para identificar o cliente.`,
    `Sua resposta deve usar no máximo ${prompt.maxTokens || 100} tokens e cuide para não truncar o final.`,
    `Quando a resposta requer uma transferência para o setor de atendimento, comece sua resposta com '${TRANSFER_ACTION}'.`,
    prompt.prompt
  ].join("\n");
  const messages = [
    { role: "system", content: system },
    ...history.reverse().filter(m => m.body).map(m => ({ role: m.fromMe ? "assistant" : "user", content: m.body }))
  ];

  try {
    const answer = await openAiChat(prompt, messages);
    if (answer.includes(TRANSFER_ACTION)) {
      const rest = answer.replace(TRANSFER_ACTION, "").trim();
      if (rest) await reply(ticket, rest);
      await stopIntegration(ticket, { queueId: prompt.queueId ?? ticket.queueId, chatbot: false, status: "pending" });
      await createTicketLog(ticket.id, "queue", null, prompt.queueId ?? ticket.queueId);
      return;
    }
    if (answer) await reply(ticket, answer);
  } catch (err) {
    logger.warn({ err, promptId: prompt.id }, "Talk.Ai: falha na chamada à OpenAI");
  }
};

// ---------------- Entrada ----------------

// Coloca o ticket em uma integração e processa a mensagem atual
export const activateIntegration = async (ticket: Ticket, integration: QueueIntegration, body: string): Promise<boolean> => {
  switch (integration.type) {
    case "flowbuilder":
      return integration.flowId ? startFlow(ticket, integration.flowId) : false;
    case "chatbot":
      return false; // usa as opções do chatbot da fila
    case "openai": {
      const prompt = integration.promptId ? await Prompt.findOne({ where: { id: integration.promptId, companyId: ticket.companyId } }) : null;
      return prompt ? activatePrompt(ticket, prompt, body) : false;
    }
    default: {
      const updated = await updateAndEmit(ticket, {
        useIntegration: true, integrationId: integration.id, chatbot: false, typebotSessionId: null
      });
      await handleIntegrationMessage(updated, body);
      return true;
    }
  }
};

export const activatePrompt = async (ticket: Ticket, prompt: Prompt, body: string): Promise<boolean> => {
  const updated = await updateAndEmit(ticket, { useIntegration: true, promptId: prompt.id, integrationId: null, chatbot: false });
  if (body.trim()) await handleOpenAi(updated, prompt);
  return true;
};

// Mensagem recebida em ticket que já está numa integração. Retorna true se foi tratada.
export const handleIntegrationMessage = async (ticket: Ticket, body: string): Promise<boolean> => {
  if (!ticket.useIntegration) return false;

  if (ticket.promptId) {
    const prompt = await Prompt.findOne({ where: { id: ticket.promptId, companyId: ticket.companyId } });
    if (!prompt) {
      await stopIntegration(ticket);
      return false;
    }
    await handleOpenAi(ticket, prompt);
    return true;
  }

  const integration = ticket.integrationId
    ? await QueueIntegration.findOne({ where: { id: ticket.integrationId, companyId: ticket.companyId } })
    : null;
  if (!integration) {
    await stopIntegration(ticket);
    return false;
  }

  switch (integration.type) {
    case "typebot": await handleTypebot(ticket, integration, body); break;
    case "dialogflow": await handleDialogflow(ticket, integration, body); break;
    case "n8n":
    case "webhook": await handleWebhook(ticket, integration, body); break;
    default:
      await stopIntegration(ticket);
      return false;
  }
  return true;
};

// POST /queueIntegration/testSession — valida a configuração sem ticket
export const testIntegration = async (data: Partial<QueueIntegration> & { type: string }, companyId: number): Promise<unknown> => {
  const integration = QueueIntegration.build({ ...data, id: 0, companyId });
  switch (integration.type) {
    case "typebot": {
      const { status, data: res } = await typebotStart(integration, null);
      if (status >= 400) throw new Error(`Typebot respondeu ${status}`);
      return { sessionId: res?.sessionId, messages: res?.messages?.length ?? 0 };
    }
    case "dialogflow":
      return { fulfillmentText: (await dialogflowDetect(integration, `test-${companyId}`, "Olá")).fulfillmentText };
    case "n8n":
    case "webhook": {
      const { status } = await fetchJson(integration.urlN8N, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event: "test", companyId })
      });
      if (status >= 400) throw new Error(`Webhook respondeu ${status}`);
      return { status };
    }
    case "openai": {
      const prompt = integration.promptId ? await Prompt.findOne({ where: { id: integration.promptId, companyId } }) : null;
      if (!prompt) throw new Error("Prompt não encontrado");
      return { answer: await openAiChat(prompt, [{ role: "system", content: prompt.prompt }, { role: "user", content: "Olá" }]) };
    }
    default:
      return { ok: true };
  }
};
