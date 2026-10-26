import path from "path";
import fs from "fs";
import Ticket from "../../models/Ticket.js";
import FlowBuilder, { FlowEdge, FlowNode } from "../../models/FlowBuilder.js";
import Queue from "../../models/Queue.js";
import TicketTag from "../../models/TicketTag.js";
import ContactTag from "../../models/ContactTag.js";
import Prompt from "../../models/Prompt.js";
import QueueIntegration from "../../models/QueueIntegration.js";
import { sendMedia, sendText } from "../MessageServices/SendMessageService.js";
import { formatBody } from "../../helpers/FormatBody.js";
import { getSettings } from "../../helpers/DefaultSettings.js";
import { companyFolder } from "../../config/upload.js";
import ShowTicketService from "../TicketServices/ShowTicketService.js";
import { createTicketLog, emitTicketUpdate } from "../TicketServices/TicketEvents.js";
import { enterQueue } from "../ChatbotServices/ChatbotService.js";
import { activateIntegration, activatePrompt } from "../IntegrationServices/IntegrationService.js";
import logger from "../../utils/logger.js";

// Executor do Flow Builder.
// Estado no ticket: flowWebhook = fluxo ativo, flowStopped = id do fluxo, flowNodeId = nó aguardando
// resposta (menu/pergunta), dataWebhook = { variables, prevStatus }, status "chatbot" durante a execução.

const MAX_STEPS = 300;
const MAX_INTERVAL_SEC = 3600;

interface FlowState {
  variables: Record<string, string>;
  prevStatus?: string;
}

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

const stateOf = (ticket: Ticket): FlowState => {
  const data = ticket.dataWebhook && typeof ticket.dataWebhook === "object" ? ticket.dataWebhook : {};
  return { variables: { ...(data.variables ?? {}) }, prevStatus: data.prevStatus };
};

const updateAndEmit = async (ticket: Ticket, data: Record<string, unknown>): Promise<Ticket> => {
  const oldStatus = ticket.status;
  await ticket.update(data);
  const full = await ShowTicketService(ticket.id, ticket.companyId);
  emitTicketUpdate(full, oldStatus);
  return full;
};

const render = (text: string | undefined, ticket: Ticket, state: FlowState): string =>
  formatBody(text ?? "", ticket, null, state.variables);

// Achata objetos para variáveis acessíveis como {{resposta.campo.sub}}
const flatten = (prefix: string, value: unknown, out: Record<string, string>, depth = 0): void => {
  if (value !== null && typeof value === "object" && depth < 4) {
    out[prefix] = JSON.stringify(value);
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) flatten(`${prefix}.${k}`, v, out, depth + 1);
    return;
  }
  out[prefix] = value === undefined || value === null ? "" : String(value);
};

const nextNode = (flow: FlowBuilder["flow"], nodeId: string, handle?: string | null): FlowNode | undefined => {
  const edges: FlowEdge[] = flow.connections ?? [];
  const edge = edges.find(e => e.source === nodeId && (handle === undefined || (e.sourceHandle ?? null) === handle))
    ?? (handle !== undefined ? undefined : edges.find(e => e.source === nodeId));
  return edge ? flow.nodes.find(n => n.id === edge.target) : undefined;
};

const menuText = (node: FlowNode, ticket: Ticket, state: FlowState): string => {
  const options: { number: number; value: string }[] = node.data.arrayOption ?? [];
  const lines = options.map(o => `*[ ${o.number} ]* - ${o.value}`);
  return `${render(node.data.message, ticket, state)}\n\n${lines.join("\n")}`.trim();
};

const mediaPath = (ticket: Ticket, file: string | undefined): string | null => {
  if (!file) return null;
  const full = path.join(companyFolder(ticket.companyId), path.basename(file));
  return fs.existsSync(full) ? full : null;
};

const sendNodeMedia = async (ticket: Ticket, file: string | undefined, caption?: string): Promise<void> => {
  const full = mediaPath(ticket, file);
  if (!full) {
    logger.warn({ ticketId: ticket.id, file }, "Flow: arquivo de mídia não encontrado");
    return;
  }
  await sendMedia(ticket, full, { caption });
};

const compare = (left: string, operator: string, right: string): boolean => {
  const a = (left ?? "").trim().toLowerCase();
  const b = (right ?? "").trim().toLowerCase();
  switch (operator) {
    case "notEquals": return a !== b;
    case "contains": return a.includes(b);
    case "notContains": return !a.includes(b);
    case "startsWith": return a.startsWith(b);
    case "greaterThan": return Number(a) > Number(b);
    case "lessThan": return Number(a) < Number(b);
    case "exists": return a.length > 0;
    case "notExists": return a.length === 0;
    default: return a === b;
  }
};

const callWebhook = async (node: FlowNode, ticket: Ticket, state: FlowState): Promise<void> => {
  const method = String(node.data.method ?? "POST").toUpperCase();
  let headers: Record<string, string> = { "Content-Type": "application/json" };
  try {
    if (node.data.headers) headers = { ...headers, ...JSON.parse(render(node.data.headers, ticket, state)) };
  } catch {
    logger.warn({ ticketId: ticket.id }, "Flow: cabeçalhos do webhook não são JSON válido");
  }
  const defaultBody = JSON.stringify({
    ticketId: ticket.id, contact: { name: ticket.contact?.name, number: ticket.contact?.number }, variables: state.variables
  });
  const body = method === "GET" ? undefined : (node.data.body ? render(node.data.body, ticket, state) : defaultBody);
  try {
    const res = await fetch(render(node.data.url, ticket, state), { method, headers, body, signal: AbortSignal.timeout(20000) });
    const text = await res.text();
    let parsed: unknown = text;
    try { parsed = JSON.parse(text); } catch { /* resposta em texto */ }
    if (node.data.variable) flatten(node.data.variable, parsed, state.variables);
    state.variables[`${node.data.variable || "webhook"}_status`] = String(res.status);
  } catch (err) {
    logger.warn({ err, ticketId: ticket.id }, "Flow: falha ao chamar webhook");
    if (node.data.variable) state.variables[node.data.variable] = "";
    state.variables[`${node.data.variable || "webhook"}_status`] = "0";
  }
};

const applyTags = async (ticket: Ticket, tagIds: number[], add: boolean): Promise<void> => {
  for (const tagId of tagIds.map(Number).filter(Boolean)) {
    if (add) {
      await TicketTag.findOrCreate({ where: { ticketId: ticket.id, tagId } });
      await ContactTag.findOrCreate({ where: { contactId: ticket.contactId, tagId } });
    } else {
      await TicketTag.destroy({ where: { ticketId: ticket.id, tagId } });
      await ContactTag.destroy({ where: { contactId: ticket.contactId, tagId } });
    }
  }
};

// Encerra o fluxo e devolve o ticket ao status anterior (ou Aguardando)
export const finishFlow = async (ticket: Ticket, extra: Record<string, unknown> = {}): Promise<Ticket> => {
  const state = stateOf(ticket);
  const status = ticket.status === "chatbot" ? (state.prevStatus === "open" && ticket.userId ? "open" : "pending") : ticket.status;
  return updateAndEmit(ticket, {
    flowWebhook: false, flowStopped: null, flowNodeId: null, status,
    dataWebhook: { variables: state.variables }, ...extra
  });
};

const persist = async (ticket: Ticket, state: FlowState, data: Record<string, unknown> = {}): Promise<void> => {
  await ticket.update({ dataWebhook: { variables: state.variables, prevStatus: state.prevStatus }, ...data });
};

// Percorre o fluxo a partir de `node` até precisar de resposta do contato ou terminar
const run = async (ticket: Ticket, flow: FlowBuilder, startNode: FlowNode | undefined, state: FlowState): Promise<void> => {
  let node = startNode;
  let steps = 0;

  while (node && steps++ < MAX_STEPS) {
    // O fluxo pode ter sido encerrado/parado por um atendente durante um intervalo
    await ticket.reload();
    if (!ticket.flowWebhook || ticket.flowStopped !== flow.id) return;
    ticket = await ShowTicketService(ticket.id, ticket.companyId);
    const d = node.data ?? {};

    switch (node.type) {
      case "start":
        break;

      case "message":
        if (d.text) await sendText(ticket, render(d.text, ticket, state), { raw: true });
        break;

      case "interval":
        await persist(ticket, state);
        await sleep(Math.min(Number(d.sec) || 0, MAX_INTERVAL_SEC) * 1000);
        break;

      case "img":
      case "video":
        await sendNodeMedia(ticket, d.url, d.caption ? render(d.caption, ticket, state) : undefined);
        break;

      case "audio":
        await sendNodeMedia(ticket, d.url);
        break;

      case "singleBlock":
        for (const el of (d.elements ?? []) as { type: string; value: string; caption?: string }[]) {
          if (el.type === "message" && el.value) await sendText(ticket, render(el.value, ticket, state), { raw: true });
          else if (el.type === "interval") await sleep(Math.min(Number(el.value) || 0, MAX_INTERVAL_SEC) * 1000);
          else if (["img", "audio", "video"].includes(el.type)) await sendNodeMedia(ticket, el.value, el.caption);
        }
        break;

      case "randomizer": {
        const percent = Math.max(0, Math.min(100, Number(d.percent ?? 50)));
        node = nextNode(flow.flow, node.id, Math.random() * 100 < percent ? "a" : "b");
        continue;
      }

      case "condition": {
        const left = state.variables[d.variable] ?? "";
        const ok = compare(left, d.operator ?? "equals", render(d.value ?? "", ticket, state));
        node = nextNode(flow.flow, node.id, ok ? "true" : "false");
        continue;
      }

      case "webhook":
        await callWebhook(node, ticket, state);
        await persist(ticket, state);
        break;

      case "tag":
        await applyTags(ticket, d.tagIds ?? (d.tagId ? [d.tagId] : []), true);
        break;

      case "removeTag":
        await applyTags(ticket, d.tagIds ?? (d.tagId ? [d.tagId] : []), false);
        break;

      case "menu":
        await sendText(ticket, menuText(node, ticket, state), { raw: true });
        await persist(ticket, state, { flowNodeId: node.id });
        return;

      case "question":
        if (d.message) await sendText(ticket, render(d.message, ticket, state), { raw: true });
        await persist(ticket, state, { flowNodeId: node.id });
        return;

      // Enviar para fila: encerra o fluxo e entra na fila (saudação, opções, integração da fila)
      case "ticket": {
        const queue = d.queueId ? await Queue.findOne({ where: { id: d.queueId, companyId: ticket.companyId } }) : null;
        const finished = await finishFlow(ticket, { status: "pending" });
        if (queue) await enterQueue(finished, queue, await getSettings(ticket.companyId), "");
        return;
      }

      // Transferir para atendente: encerra o fluxo e entrega o ticket ao usuário
      case "attendant": {
        const data: Record<string, unknown> = { status: d.userId ? "open" : "pending", userId: d.userId || null, chatbot: false };
        if (d.queueId) data.queueId = d.queueId;
        const finished = await finishFlow(ticket, data);
        await createTicketLog(finished.id, "redirect", (d.userId as number) || null, finished.queueId);
        return;
      }

      // Typebot: o restante da conversa segue pela integração escolhida
      case "typebot": {
        const integration = d.integrationId
          ? await QueueIntegration.findOne({ where: { id: d.integrationId, companyId: ticket.companyId } })
          : null;
        const finished = await finishFlow(ticket, { status: "pending" });
        if (integration) await activateIntegration(finished, integration, "");
        return;
      }

      // OpenAI (Talk.Ai): o restante da conversa é respondido pela IA
      case "openai": {
        const prompt = d.promptId ? await Prompt.findOne({ where: { id: d.promptId, companyId: ticket.companyId } }) : null;
        const finished = await finishFlow(ticket, { status: "pending" });
        if (prompt) await activatePrompt(finished, prompt, "");
        return;
      }

      default:
        logger.warn({ type: node.type, ticketId: ticket.id }, "Flow: tipo de nó desconhecido");
    }

    node = nextNode(flow.flow, node.id);
  }

  await finishFlow(ticket);
};

// Erro no meio do fluxo (ex.: falha de envio): encerra para o ticket não ficar preso em "chatbot"
const runSafe = (ticket: Ticket, flow: FlowBuilder, node: FlowNode | undefined, state: FlowState): void => {
  run(ticket, flow, node, state).catch(async err => {
    logger.error({ err, ticketId: ticket.id, flowId: flow.id }, "Erro ao executar fluxo");
    try {
      await ticket.reload();
      if (ticket.flowWebhook && ticket.flowStopped === flow.id) await finishFlow(ticket);
    } catch (finishErr) {
      logger.error({ err: finishErr, ticketId: ticket.id }, "Erro ao encerrar fluxo");
    }
  });
};

const loadFlow = async (flowId: number, companyId: number): Promise<FlowBuilder | null> =>
  FlowBuilder.findOne({ where: { id: flowId, companyId } });

// Inicia um fluxo no ticket (boas-vindas, frase de campanha, integração ou disparo manual)
export const startFlow = async (ticket: Ticket, flowId: number, opts: { manual?: boolean } = {}): Promise<boolean> => {
  const flow = await loadFlow(flowId, ticket.companyId);
  if (!flow || (!flow.active && !opts.manual)) return false;
  const start = flow.flow?.nodes?.find(n => n.type === "start");
  if (!start) return false;

  const previous = stateOf(ticket);
  const state: FlowState = {
    variables: previous.variables,
    prevStatus: ticket.status === "chatbot" ? previous.prevStatus : ticket.status
  };
  ticket = await updateAndEmit(ticket, {
    status: "chatbot", flowWebhook: true, flowStopped: flow.id, lastFlowId: flow.id, flowNodeId: null,
    dataWebhook: { variables: state.variables, prevStatus: state.prevStatus }
  });
  await createTicketLog(ticket.id, "flow", null, ticket.queueId);

  // Executa em segundo plano para não segurar a requisição (intervalos podem durar minutos)
  runSafe(ticket, flow, start, state);
  return true;
};

// Resposta do contato a um nó de menu/pergunta. Retorna true se a mensagem foi consumida pelo fluxo.
export const continueFlow = async (ticket: Ticket, body: string): Promise<boolean> => {
  if (!ticket.flowWebhook || !ticket.flowStopped) return false;
  // Fluxo rodando (sem nó aguardando): ignora mensagens até chegar num menu/pergunta
  if (!ticket.flowNodeId) return true;

  const flow = await loadFlow(ticket.flowStopped, ticket.companyId);
  const node = flow?.flow?.nodes?.find(n => n.id === ticket.flowNodeId);
  if (!flow || !node) {
    await finishFlow(ticket);
    return false;
  }

  const state = stateOf(ticket);
  const answer = body.trim();
  let next: FlowNode | undefined;

  if (node.type === "menu") {
    const option = (node.data.arrayOption ?? []).find((o: { number: number; value: string }) =>
      String(o.number) === answer || o.value?.trim().toLowerCase() === answer.toLowerCase());
    if (!option) {
      await sendText(ticket, `Opção inválida.\n\n${menuText(node, ticket, state)}`, { raw: true });
      return true;
    }
    if (node.data.variable) state.variables[node.data.variable] = option.value;
    next = nextNode(flow.flow, node.id, `a${option.number}`);
  } else {
    state.variables[node.data.variable || "resposta"] = answer;
    next = nextNode(flow.flow, node.id);
  }

  await persist(ticket, state, { flowNodeId: null });
  runSafe(ticket, flow, next, state);
  return true;
};
