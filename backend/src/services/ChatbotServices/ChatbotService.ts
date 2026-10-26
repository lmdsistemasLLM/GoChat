import { Op } from "sequelize";
import Ticket from "../../models/Ticket.js";
import Contact from "../../models/Contact.js";
import Whatsapp from "../../models/Whatsapp.js";
import Queue from "../../models/Queue.js";
import QueueOption from "../../models/QueueOption.js";
import User from "../../models/User.js";
import UserQueue from "../../models/UserQueue.js";
import UserRating from "../../models/UserRating.js";
import TicketTraking from "../../models/TicketTraking.js";
import { sendText } from "../MessageServices/SendMessageService.js";
import { formatBody } from "../../helpers/FormatBody.js";
import { getSettings } from "../../helpers/DefaultSettings.js";
import { isWithinSchedule, isInCollectiveVacation } from "../../helpers/Schedules.js";
import ShowTicketService from "../TicketServices/ShowTicketService.js";
import { createTicketLog, emitTicketUpdate } from "../TicketServices/TicketEvents.js";
import QueueIntegration from "../../models/QueueIntegration.js";
import Prompt from "../../models/Prompt.js";
import FlowCampaign from "../../models/FlowCampaign.js";
import { continueFlow, startFlow } from "../FlowBuilderServices/FlowExecutor.js";
import { activateIntegration, activatePrompt, handleIntegrationMessage } from "../IntegrationServices/IntegrationService.js";
import logger from "../../utils/logger.js";

const BACK = "#";

const menuLine = (option: string | number, title: string): string => `*[ ${option} ]* - ${title}`;

const reloadTicket = (ticket: Ticket): Promise<Ticket> => ShowTicketService(ticket.id, ticket.companyId);

const updateAndEmit = async (ticket: Ticket, data: Record<string, unknown>): Promise<Ticket> => {
  const oldStatus = ticket.status;
  await ticket.update(data);
  const full = await reloadTicket(ticket);
  emitTicketUpdate(full, oldStatus);
  return full;
};

const sendBot = (ticket: Ticket, text: string): Promise<unknown> =>
  sendText(ticket, formatBody(text, ticket), { raw: true });

// Posição do ticket entre os pendentes da fila
const sendQueuePosition = async (ticket: Ticket, settings: Record<string, string>): Promise<void> => {
  if (settings.sendQueuePosition !== "enabled" || !ticket.queueId) return;
  const position = await Ticket.count({
    where: { queueId: ticket.queueId, status: "pending", companyId: ticket.companyId, id: { [Op.lte]: ticket.id } }
  });
  if (position > 0 && settings.sendQueuePositionMessage) {
    await sendBot(ticket, formatBody(settings.sendQueuePositionMessage, ticket, null, { position }));
  }
};

// "Escolher atendente aleatório": entrega o ticket a um atendente online da fila
const pickRandomUser = async (queueId: number): Promise<number | null> => {
  const links = await UserQueue.findAll({ where: { queueId } });
  if (!links.length) return null;
  const users = await User.findAll({ where: { id: links.map(l => l.userId), online: true } });
  if (!users.length) return null;
  return users[Math.floor(Math.random() * users.length)].id;
};

const optionsMenu = (message: string, options: QueueOption[], withBack: boolean): string => {
  const lines = options
    .sort((a, b) => Number(a.option) - Number(b.option))
    .map(o => menuLine(o.option, o.title));
  if (withBack) lines.push(menuLine(BACK, "Voltar Menu Principal"));
  return `${message ?? ""}\n\n${lines.join("\n")}`.trim();
};

const rootOptions = (queueId: number): Promise<QueueOption[]> =>
  QueueOption.findAll({ where: { queueId, parentId: null }, order: [["option", "ASC"]] });

// Integração da fila (queueIntegration) ou prompt Talk.Ai da fila
const startQueueAutomation = async (ticket: Ticket, queue: Queue, body: string): Promise<boolean> => {
  if (queue.integrationId) {
    const integration = await QueueIntegration.findOne({ where: { id: queue.integrationId, companyId: ticket.companyId } });
    if (integration && await activateIntegration(ticket, integration, body)) return true;
  }
  if (queue.promptId) {
    const prompt = await Prompt.findOne({ where: { id: queue.promptId, companyId: ticket.companyId } });
    if (prompt) return activatePrompt(ticket, prompt, body);
  }
  return false;
};

// Entra numa fila: saudação da fila + menu de opções (se houver) ou integração da fila
export const enterQueue = async (ticket: Ticket, queue: Queue, settings: Record<string, string>, body = ""): Promise<Ticket> => {
  const options = await rootOptions(queue.id);
  const randomUser = settings.userRandom === "enabled" ? await pickRandomUser(queue.id) : null;
  ticket = await updateAndEmit(ticket, {
    queueId: queue.id,
    chatbot: options.length > 0,
    queueOptionId: null,
    userId: randomUser ?? ticket.userId
  });
  await createTicketLog(ticket.id, "queue", null, queue.id);
  await TicketTraking.update({ queueId: queue.id }, { where: { ticketId: ticket.id, finishedAt: null } });

  // Fora do expediente da fila (Agendamento de Expediente = Por fila)
  if (settings.scheduleType === "queue" && !isWithinSchedule(queue.schedules)) {
    if (queue.outOfHoursMessage) await sendBot(ticket, queue.outOfHoursMessage);
    await ticket.update({ isOutOfHour: true });
    return ticket;
  }

  if (queue.integrationId || queue.promptId) {
    if (queue.greetingMessage) await sendBot(ticket, queue.greetingMessage);
    if (await startQueueAutomation(ticket, queue, body)) return ShowTicketService(ticket.id, ticket.companyId);
  }

  if (options.length > 0) {
    await sendBot(ticket, optionsMenu(queue.greetingMessage, options, true));
  } else {
    if (queue.greetingMessage) await sendBot(ticket, queue.greetingMessage);
    await sendQueuePosition(ticket, settings);
  }
  return ticket;
};

const sendMainMenu = async (ticket: Ticket, whatsapp: Whatsapp, queues: Queue[]): Promise<void> => {
  const lines = queues.map((q, i) => menuLine(i + 1, q.name));
  const greetingText = whatsapp.greetingMessage || "Olá! Escolha uma opção:";
  await sendBot(ticket, `${greetingText}\n\n${lines.join("\n")}`);
};

// Fila de entrada (nenhuma fila definida ainda)
const verifyQueue = async (
  ticket: Ticket, whatsapp: Whatsapp, body: string, settings: Record<string, string>
): Promise<void> => {
  const queues = [...(whatsapp.queues ?? [])].sort((a, b) => a.orderQueue - b.orderQueue);

  if (queues.length === 0) {
    if (ticket.amountUsedBotQueues === 0 && whatsapp.greetingMessage) {
      await sendBot(ticket, whatsapp.greetingMessage);
      await ticket.update({ amountUsedBotQueues: 1 });
    }
    return;
  }

  if (queues.length === 1) {
    if (settings.sendGreetingMessageOneQueues === "enabled" && whatsapp.greetingMessage) {
      await sendBot(ticket, whatsapp.greetingMessage);
    }
    await enterQueue(ticket, queues[0], settings, body);
    return;
  }

  const choice = queues[Number(body.trim()) - 1];
  if (/^\d+$/.test(body.trim()) && choice) {
    await enterQueue(ticket, choice, settings, body);
    return;
  }

  // "Enviar bot x vezes" — depois do limite, o ticket aguarda atendimento humano
  if (whatsapp.maxUseBotQueues > 0 && ticket.amountUsedBotQueues >= whatsapp.maxUseBotQueues) {
    if (whatsapp.sendIdQueue && !ticket.queueId) {
      const fallback = await Queue.findByPk(whatsapp.sendIdQueue);
      if (fallback) await enterQueue(ticket, fallback, settings);
    }
    return;
  }

  await sendMainMenu(ticket, whatsapp, queues);
  await ticket.update({ amountUsedBotQueues: ticket.amountUsedBotQueues + 1 });
};

// Navegação na árvore de opções da fila
const handleQueueOptions = async (
  ticket: Ticket, whatsapp: Whatsapp, body: string, settings: Record<string, string>
): Promise<void> => {
  const answer = body.trim();
  const current = ticket.queueOptionId ? await QueueOption.findByPk(ticket.queueOptionId) : null;
  const options = current
    ? await QueueOption.findAll({ where: { parentId: current.id } })
    : await rootOptions(ticket.queueId);

  if (answer === BACK) {
    if (current?.parentId) {
      const parent = await QueueOption.findByPk(current.parentId);
      const siblings = await QueueOption.findAll({ where: { parentId: current.parentId } });
      await ticket.update({ queueOptionId: parent?.id ?? null });
      await sendBot(ticket, optionsMenu(parent?.message ?? "", siblings, true));
    } else if (current) {
      const queue = await Queue.findByPk(ticket.queueId);
      await ticket.update({ queueOptionId: null });
      await sendBot(ticket, optionsMenu(queue?.greetingMessage ?? "", await rootOptions(ticket.queueId), true));
    } else {
      // Volta para o menu principal de filas
      const updated = await updateAndEmit(ticket, { queueId: null, chatbot: false, queueOptionId: null });
      const queues = [...(whatsapp.queues ?? [])].sort((a, b) => a.orderQueue - b.orderQueue);
      if (queues.length > 1) await sendMainMenu(updated, whatsapp, queues);
    }
    return;
  }

  const selected = options.find(o => String(o.option).trim() === answer);
  if (!selected) {
    if (options.length) {
      await sendBot(ticket, optionsMenu("Opção inválida, por favor escolha uma das opções abaixo:", options, true));
    }
    return;
  }

  if (selected.message) await sendBot(ticket, selected.message);

  switch (selected.optionType) {
    case "attendent":
      if (selected.forwardUserId) {
        await updateAndEmit(ticket, { userId: selected.forwardUserId, chatbot: false, queueOptionId: selected.id });
        await createTicketLog(ticket.id, "redirect", selected.forwardUserId, ticket.queueId);
      }
      return;
    case "queue":
      if (selected.forwardQueueId) {
        const queue = await Queue.findByPk(selected.forwardQueueId);
        if (queue) await enterQueue(ticket, queue, settings);
      }
      return;
    case "integration": {
      const integration = selected.integrationId
        ? await QueueIntegration.findOne({ where: { id: selected.integrationId, companyId: ticket.companyId } })
        : null;
      const updated = await updateAndEmit(ticket, { chatbot: false, queueOptionId: selected.id });
      if (integration) await activateIntegration(updated, integration, "");
      return;
    }
    case "file":
      await updateAndEmit(ticket, { chatbot: false, queueOptionId: selected.id });
      return;
    default: {
      const children = await QueueOption.findAll({ where: { parentId: selected.id } });
      if (selected.closeTicket || selected.exitChatbot) {
        await updateAndEmit(ticket, { chatbot: false, queueOptionId: selected.id, ...(selected.closeTicket ? { status: "closed" } : {}) });
        return;
      }
      if (children.length) {
        await ticket.update({ queueOptionId: selected.id });
        // Opção única é escolhida automaticamente (queueModal.bot.toolTip)
        if (children.length === 1) {
          await handleQueueOptions(await reloadTicket(ticket), whatsapp, String(children[0].option), settings);
          return;
        }
        await sendBot(ticket, optionsMenu("", children, true));
      } else {
        await updateAndEmit(ticket, { chatbot: false, queueOptionId: selected.id });
        await sendQueuePosition(ticket, settings);
      }
    }
  }
};

// Avaliação NPS (0 a 10)
const handleRating = async (ticket: Ticket, whatsapp: Whatsapp, body: string): Promise<void> => {
  const rate = Number(body.trim());
  if (!/^\d{1,2}$/.test(body.trim()) || rate < 0 || rate > 10) {
    if (ticket.amountUsedBotQueuesNPS < (whatsapp.maxUseBotQueuesNPS || 3)) {
      await ticket.update({ amountUsedBotQueuesNPS: ticket.amountUsedBotQueuesNPS + 1 });
      if (whatsapp.ratingMessage) await sendBot(ticket, whatsapp.ratingMessage);
    } else {
      await updateAndEmit(ticket, { status: "closed" });
    }
    return;
  }

  await UserRating.create({ ticketId: ticket.id, companyId: ticket.companyId, userId: ticket.userId, rate });
  await TicketTraking.update(
    { rated: true, ratingAt: new Date(), finishedAt: new Date() },
    { where: { ticketId: ticket.id, finishedAt: null } }
  );
  const farewell = ticket.queue?.complationMessage || whatsapp.complationMessage;
  if (farewell) await sendBot(ticket, farewell);
  await updateAndEmit(ticket, { status: "closed", amountUsedBotQueuesNPS: 0 });
  await createTicketLog(ticket.id, "closed", ticket.userId, ticket.queueId);
};

// LGPD: solicita consentimento antes do atendimento
const handleLgpd = async (ticket: Ticket, contact: Contact, body: string, settings: Record<string, string>): Promise<boolean> => {
  if (settings.enableLGPD !== "enabled" || ticket.isGroup) return false;
  if (contact.lgpdAcceptedAt && settings.lgpdConsent !== "enabled") return false;
  if (ticket.lgpdAcceptedAt) return false;

  if (ticket.status === "lgpd") {
    const answer = body.trim();
    if (answer === "1") {
      await contact.update({ lgpdAcceptedAt: new Date() });
      await updateAndEmit(ticket, { status: "pending", lgpdAcceptedAt: new Date() });
      return false; // segue para o bot
    }
    if (answer === "2") {
      await sendBot(ticket, "Entendemos. Seu atendimento foi encerrado. Caso mude de ideia, envie uma nova mensagem.");
      await updateAndEmit(ticket, { status: "closed" });
      await createTicketLog(ticket.id, "clientClosed");
      return true;
    }
    await sendBot(ticket, "Por favor, responda *1* para aceitar ou *2* para recusar.");
    return true;
  }

  const lgpdText = [
    settings.lgpdMessage || "Para continuar o atendimento precisamos do seu consentimento para o tratamento dos seus dados pessoais (LGPD).",
    settings.lgpdLink ? `\nPolítica de privacidade: ${settings.lgpdLink}` : "",
    "\n\n*[ 1 ]* - Aceito\n*[ 2 ]* - Não aceito"
  ].join("");
  await sendBot(ticket, lgpdText);
  await updateAndEmit(ticket, { status: "lgpd", lgpdSendMessageAt: new Date() });
  return true;
};

// Ponto de entrada: mensagem recebida do contato (não fromMe, não grupo)
export const handleIncomingMessage = async (ticket: Ticket, contact: Contact, body: string): Promise<void> => {
  try {
    const whatsapp = await Whatsapp.findByPk(ticket.whatsappId, { include: [{ model: Queue, as: "queues" }] });
    if (!whatsapp) return;
    const settings = await getSettings(ticket.companyId);

    if (ticket.status === "nps") {
      await handleRating(ticket, whatsapp, body);
      return;
    }

    if (await handleLgpd(ticket, contact, body, settings)) return;
    ticket = await reloadTicket(ticket);

    // Férias coletivas
    if (isInCollectiveVacation(whatsapp.collectiveVacationStart, whatsapp.collectiveVacationEnd)) {
      if (whatsapp.collectiveVacationMessage && ticket.status !== "open") {
        await sendBot(ticket, whatsapp.collectiveVacationMessage);
      }
      return;
    }

    // Fora do expediente (por conexão)
    if (settings.scheduleType === "connection" && ticket.status !== "open" && !isWithinSchedule(whatsapp.schedules)) {
      if (whatsapp.outOfHoursMessage) await sendBot(ticket, whatsapp.outOfHoursMessage);
      await ticket.update({ isOutOfHour: true });
      return;
    }

    // Fluxo em execução (Flow Builder): resposta a menu/pergunta
    if (ticket.flowWebhook && ticket.status === "chatbot" && await continueFlow(ticket, body)) return;

    if (contact.disableBot || ticket.userId || ticket.status === "open") return;

    // Conversa dentro de uma integração (Typebot, Dialogflow, n8n, webhook, OpenAI)
    if (ticket.useIntegration && await handleIntegrationMessage(ticket, body)) return;

    // Campanha de frase (flowcampaign): a frase dispara o fluxo
    const phrase = body.trim().toLowerCase();
    if (phrase) {
      const campaigns = await FlowCampaign.findAll({ where: { companyId: ticket.companyId, whatsappId: whatsapp.id, status: true } });
      const match = campaigns.find(c => c.phrase.trim().toLowerCase() === phrase);
      if (match && await startFlow(ticket, match.flowId)) return;
    }

    if (!ticket.queueId) {
      // Fluxo de boas-vindas da conexão (só na primeira interação do ticket)
      if (whatsapp.flowIdWelcome && !ticket.lastFlowId && ticket.amountUsedBotQueues === 0) {
        if (await startFlow(ticket, whatsapp.flowIdWelcome)) return;
      }
      // Integração da conexão
      if (whatsapp.integrationId && !ticket.integrationId) {
        const integration = await QueueIntegration.findOne({ where: { id: whatsapp.integrationId, companyId: ticket.companyId } });
        if (integration && await activateIntegration(ticket, integration, body)) return;
      }
      if (whatsapp.promptId && !ticket.promptId) {
        const prompt = await Prompt.findOne({ where: { id: whatsapp.promptId, companyId: ticket.companyId } });
        if (prompt && await activatePrompt(ticket, prompt, body)) return;
      }
      await verifyQueue(ticket, whatsapp, body, settings);
      return;
    }

    if (ticket.chatbot) {
      await handleQueueOptions(ticket, whatsapp, body, settings);
    }
  } catch (err) {
    logger.error({ err, ticketId: ticket.id }, "Erro no chatbot");
  }
};
