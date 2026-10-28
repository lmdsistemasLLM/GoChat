import AppError from "../../errors/AppError.js";
import Ticket from "../../models/Ticket.js";
import Queue from "../../models/Queue.js";
import User from "../../models/User.js";
import TicketTraking from "../../models/TicketTraking.js";
import ShowTicketService from "./ShowTicketService.js";
import { createTicketLog, emitTicketUpdate } from "./TicketEvents.js";
import { sendText } from "../MessageServices/SendMessageService.js";
import { getSettings } from "../../helpers/DefaultSettings.js";
import { formatBody } from "../../helpers/FormatBody.js";
import logger from "../../utils/logger.js";

export interface TicketData {
  status?: string;
  userId?: number | null;
  queueId?: number | null;
  whatsappId?: number;
  // Fechamento
  sendFarewellMessage?: boolean;
  sendRating?: boolean;
  finalizationReasonId?: number | null;
  // Transferência
  msgTransfer?: string;
  isTransfered?: boolean;
  // CRM
  amount?: string | null;
  unreadMessages?: number;
  useIntegration?: boolean;
  chatbot?: boolean;
}

interface Request {
  ticketData: TicketData;
  ticketId: number | string;
  companyId: number;
  actingUserId?: number; // usuário que fez a ação (para logs/assinatura)
}

// Envia mensagem automática sem quebrar o fluxo se a sessão estiver fora
const safeSend = async (ticket: Ticket, text: string | null | undefined): Promise<void> => {
  if (!text || !text.trim()) return;
  try {
    await sendText(ticket, formatBody(text, ticket), { raw: true });
  } catch (err) {
    logger.warn({ err, ticketId: ticket.id }, "Falha ao enviar mensagem automática");
  }
};

const UpdateTicketService = async ({ ticketData, ticketId, companyId, actingUserId }: Request): Promise<Ticket> => {
  let ticket = await ShowTicketService(ticketId, companyId);
  const settings = await getSettings(companyId);
  const oldStatus = ticket.status;
  const oldUserId = ticket.userId;
  const oldQueueId = ticket.queueId;

  const {
    status, userId, queueId, whatsappId, sendFarewellMessage = true, sendRating = false,
    finalizationReasonId, msgTransfer, isTransfered
  } = ticketData;

  // ---------- Fechar / resolver ----------
  if (status === "closed" && oldStatus !== "closed") {
    if (settings.requiredTag === "enabled" && !(ticket.tags ?? []).some(t => !t.kanban)) {
      throw new AppError("ERR_REQUIRED_TAG");
    }

    // Resolver e enviar avaliação (NPS)
    if (sendRating && settings.userRating === "enabled" && ticket.whatsapp?.ratingMessage && !ticket.isGroup) {
      await ticket.update({ status: "nps", amountUsedBotQueuesNPS: 0, finalizationReasonId: finalizationReasonId ?? ticket.finalizationReasonId });
      await safeSend(ticket, ticket.whatsapp.ratingMessage);
      await createTicketLog(ticket.id, "closed", actingUserId, ticket.queueId);
      const full = await ShowTicketService(ticket.id, companyId);
      emitTicketUpdate(full, oldStatus);
      return full;
    }

    if (sendFarewellMessage && !ticket.isGroup && (oldStatus !== "pending" || settings.sendFarewellWaitingTicket === "enabled")) {
      const farewell = ticket.user?.farewellMessage || ticket.queue?.complationMessage || ticket.whatsapp?.complationMessage;
      await safeSend(ticket, farewell);
    }

    await TicketTraking.update(
      { finishedAt: new Date(), userId: ticket.userId },
      { where: { ticketId: ticket.id, finishedAt: null } }
    );
    await ticket.update({
      status: "closed",
      unreadMessages: 0,
      chatbot: false,
      queueOptionId: null,
      amountUsedBotQueues: 0,
      finalizationReasonId: finalizationReasonId ?? ticket.finalizationReasonId
    });
    await createTicketLog(ticket.id, "closed", actingUserId ?? ticket.userId, ticket.queueId);
    const full = await ShowTicketService(ticket.id, companyId);
    emitTicketUpdate(full, oldStatus);
    return full;
  }

  // ---------- Reabrir ----------
  if (oldStatus === "closed" && status && status !== "closed") {
    await TicketTraking.create({ ticketId: ticket.id, companyId, whatsappId: ticket.whatsappId, userId: userId ?? ticket.userId, queueId: ticket.queueId, queuedAt: new Date(), startedAt: status === "open" ? new Date() : null });
    await createTicketLog(ticket.id, "reopen", actingUserId, ticket.queueId);
  }

  // ---------- Transferência ----------
  const queueChanged = queueId !== undefined && queueId !== oldQueueId;
  const userChanged = userId !== undefined && userId !== oldUserId;
  const transferring = Boolean(isTransfered) || (oldStatus !== "pending" && (queueChanged || (userChanged && oldUserId && userId)));

  if (transferring) {
    if (msgTransfer) {
      await sendText(ticket, msgTransfer, { isPrivate: true, userId: actingUserId, raw: true });
    }
    // "Mensagem de transferência de setor/atendente": vale para troca de fila ou de atendente
    if (settings.sendMsgTransfTicket === "enabled" && !ticket.isGroup && (queueChanged || userChanged)) {
      const queue = await Queue.findByPk(queueChanged ? queueId! : ticket.queueId ?? -1);
      const destUser = userChanged && userId ? await User.findByPk(userId, { attributes: ["name"] }) : null;
      const text = (settings.transferMessage || "")
        .replace(/\$\{queue\.name\}/g, queue?.name ?? "")
        .replace(/\$\{user\.name\}/g, destUser?.name ?? "");
      await safeSend(ticket, text);
    }
    await createTicketLog(ticket.id, "transfered", actingUserId, oldQueueId);
    if (userId) await createTicketLog(ticket.id, "receivedTransfer", userId, queueId ?? oldQueueId);

    // Fechar ticket ao transferir para outra fila
    if (settings.closeTicketOnTransfer === "enabled" && queueChanged && !userId) {
      await ticket.update({ status: "closed", queueId, userId: null });
      const full = await ShowTicketService(ticket.id, companyId);
      emitTicketUpdate(full, oldStatus);
      return full;
    }
  }

  // Status ao transferir com usuário (Configuração "transferredTicketStatus")
  let nextStatus = status ?? ticket.status;
  if (transferring) {
    if (userId) nextStatus = settings.transferredTicketStatus === "pending" ? "pending" : "open";
    else if (queueChanged) nextStatus = "pending";
  }

  const update: Partial<Ticket> = {
    status: nextStatus,
    chatbot: ticketData.chatbot ?? (nextStatus === "open" ? false : ticket.chatbot)
  } as Partial<Ticket>;
  if (queueId !== undefined) update.queueId = queueId as number;
  if (userId !== undefined) update.userId = userId as number;
  if (whatsappId !== undefined) update.whatsappId = whatsappId;
  if (ticketData.unreadMessages !== undefined) update.unreadMessages = ticketData.unreadMessages;
  if (ticketData.amount !== undefined) update.amount = ticketData.amount as string;
  if (ticketData.useIntegration !== undefined) update.useIntegration = ticketData.useIntegration;
  if (queueChanged) update.queueOptionId = null as unknown as number;
  if (nextStatus === "pending" && oldStatus === "open" && !transferring) {
    // Devolver à fila
    update.userId = null as unknown as number;
  }

  await ticket.update(update);

  // ---------- Aceitar ----------
  if (oldStatus !== "open" && nextStatus === "open") {
    await TicketTraking.update(
      { startedAt: new Date(), userId: ticket.userId },
      { where: { ticketId: ticket.id, finishedAt: null, startedAt: null } }
    );
    if (!transferring) await createTicketLog(ticket.id, "open", ticket.userId, ticket.queueId);
    ticket = await ShowTicketService(ticket.id, companyId);
    if (!transferring && settings.sendGreetingAccepted === "enabled" && !ticket.isGroup && settings.greetingAcceptedMessage) {
      await safeSend(ticket, settings.greetingAcceptedMessage);
    }
  }

  if (nextStatus === "pending" && oldStatus === "open" && !transferring) {
    await createTicketLog(ticket.id, "pending", actingUserId, ticket.queueId);
  }

  const full = await ShowTicketService(ticket.id, companyId);
  emitTicketUpdate(full, oldStatus);
  return full;
};

export default UpdateTicketService;

export const getActingUser = (id: number): Promise<User | null> => User.findByPk(id);
