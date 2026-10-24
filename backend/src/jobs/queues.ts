import Queue from "bull";
import { Op } from "sequelize";
import { addDays, addMinutes, addMonths, addWeeks, subMinutes, format, isWeekend } from "date-fns";
import { env } from "../config/env.js";
import Schedule from "../models/Schedule.js";
import Contact from "../models/Contact.js";
import Ticket from "../models/Ticket.js";
import Message from "../models/Message.js";
import User from "../models/User.js";
import Whatsapp from "../models/Whatsapp.js";
import FindOrCreateTicketService from "../services/TicketServices/FindOrCreateTicketService.js";
import UpdateTicketService from "../services/TicketServices/UpdateTicketService.js";
import ShowTicketService from "../services/TicketServices/ShowTicketService.js";
import { sendMedia, sendText } from "../services/MessageServices/SendMessageService.js";
import { formatBody } from "../helpers/FormatBody.js";
import { companyFolder } from "../config/upload.js";
import { emitToCompany } from "../libs/socket.js";
import logger from "../utils/logger.js";
import path from "path";
import { dispatchShipping, verifyScheduledCampaigns } from "../services/CampaignServices/CampaignService.js";

// Filas Bull (Redis): agendamentos e rotinas de tickets (expiração, redirecionamento)
export const scheduleQueue = new Queue("ScheduleMessages", env.redisUri);
export const ticketQueue = new Queue("TicketRoutines", env.redisUri);
// Campanhas: "verify" (programadas) e "dispatch" (um envio, com delay conforme /campaign-settings)
export const campaignQueue = new Queue("CampaignQueue", env.redisUri);

const nextSendAt = (schedule: Schedule): Date | null => {
  if (!schedule.intervalUnit || schedule.repeatCount <= 0) return null;
  if (schedule.repeatSent + 1 >= schedule.repeatCount) return null;
  const base = new Date(schedule.sendAt);
  const v = schedule.intervalValue || 1;
  let next: Date;
  switch (schedule.intervalUnit) {
    case "minutes": next = addMinutes(base, v); break;
    case "weeks": next = addWeeks(base, v); break;
    case "months": next = addMonths(base, v); break;
    default: next = addDays(base, v);
  }
  // Dias não úteis: enviar um dia útil antes / depois
  if (schedule.nonBusinessDays === "after") while (isWeekend(next)) next = addDays(next, 1);
  if (schedule.nonBusinessDays === "before") while (isWeekend(next)) next = addDays(next, -1);
  return next;
};

const processSchedules = async (): Promise<void> => {
  const due = await Schedule.findAll({
    where: { status: "PENDENTE", sendAt: { [Op.lte]: new Date() } },
    include: [{ model: Contact, as: "contact" }, { model: User, as: "user" }],
    limit: 50
  });

  for (const schedule of due) {
    try {
      const whatsapp = schedule.whatsappId
        ? await Whatsapp.findByPk(schedule.whatsappId)
        : (await Whatsapp.findOne({ where: { companyId: schedule.companyId, isDefault: true } })) ?? await Whatsapp.findOne({ where: { companyId: schedule.companyId } });
      if (!whatsapp || !schedule.contact) throw new Error("ERR_NO_DEF_WAPP_FOUND");

      const { ticket } = await FindOrCreateTicketService({
        contact: schedule.contact, whatsapp, unreadMessages: 0, companyId: schedule.companyId, fromMe: true
      });
      const full = await ShowTicketService(ticket.id, schedule.companyId);
      let body = formatBody(schedule.body, full, schedule.contact, { scheduledDate: format(new Date(schedule.sendAt), "dd/MM/yyyy HH:mm") });
      if (schedule.assinar && schedule.user) body = `*${schedule.user.name}:*\n${body}`;

      if (schedule.mediaPath) {
        await sendMedia(full, path.join(companyFolder(schedule.companyId), schedule.mediaPath), { caption: body, userId: schedule.userId });
      } else {
        await sendText(full, body, { userId: schedule.userId, raw: true });
      }

      // Status do ticket após o envio (aberto / pendente / fechado)
      if (schedule.openTicket && schedule.statusTicket !== full.status) {
        await UpdateTicketService({
          ticketData: { status: schedule.statusTicket, userId: schedule.statusTicket === "open" ? schedule.userId : full.userId, sendFarewellMessage: false },
          ticketId: full.id, companyId: schedule.companyId
        });
      } else if (!schedule.openTicket && full.status !== "open") {
        await UpdateTicketService({ ticketData: { status: "closed", sendFarewellMessage: false }, ticketId: full.id, companyId: schedule.companyId });
      }

      const next = nextSendAt(schedule);
      if (next) {
        await schedule.update({ sentAt: new Date(), sendAt: next, repeatSent: schedule.repeatSent + 1, status: "PENDENTE", ticketId: full.id });
      } else {
        await schedule.update({ sentAt: new Date(), status: "ENVIADA", ticketId: full.id });
      }
    } catch (err) {
      logger.error({ err, scheduleId: schedule.id }, "Erro ao enviar agendamento");
      await schedule.update({ status: "ERRO" });
    }
    emitToCompany(schedule.companyId, `company${schedule.companyId}-schedule`, { action: "update", schedule });
  }
};

const lastMessageOf = (ticketId: number): Promise<Message | null> =>
  Message.findOne({ where: { ticketId, isPrivate: false }, order: [["createdAt", "DESC"]] });

const processTicketRoutines = async (): Promise<void> => {
  const whatsapps = await Whatsapp.findAll();
  for (const whatsapp of whatsapps) {
    // Encerrar chats abertos após x minutos (inatividade)
    if (whatsapp.expiresTicket > 0) {
      const limit = subMinutes(new Date(), whatsapp.expiresTicket);
      const tickets = await Ticket.findAll({
        where: { whatsappId: whatsapp.id, status: { [Op.in]: ["open", "pending"] }, isGroup: false, updatedAt: { [Op.lt]: limit } },
        limit: 100
      });
      for (const ticket of tickets) {
        const last = await lastMessageOf(ticket.id);
        if (!last || new Date(last.createdAt) > limit) continue;
        if (whatsapp.whenExpiresTicket === "2" && !last.fromMe) continue; // só quando a última for do atendente
        const full = await ShowTicketService(ticket.id, ticket.companyId);
        if (whatsapp.expiresInactiveMessage) {
          await sendText(full, whatsapp.expiresInactiveMessage).catch(() => undefined);
        }
        await UpdateTicketService({ ticketData: { status: "closed", sendFarewellMessage: false }, ticketId: ticket.id, companyId: ticket.companyId }).catch(() => undefined);
      }
    }

    // Encerrar chats aguardando avaliação após x minutos
    if (whatsapp.expiresTicketNPS > 0) {
      const tickets = await Ticket.findAll({
        where: { whatsappId: whatsapp.id, status: "nps", updatedAt: { [Op.lt]: subMinutes(new Date(), whatsapp.expiresTicketNPS) } }
      });
      for (const ticket of tickets) {
        await ticket.update({ status: "closed" });
        emitToCompany(ticket.companyId, `company-${ticket.companyId}-ticket`, { action: "delete", ticketId: ticket.id });
      }
    }

    // Tempo em minutos para redirecionar para fila
    if (whatsapp.timeSendQueue > 0 && whatsapp.sendIdQueue) {
      const tickets = await Ticket.findAll({
        where: {
          whatsappId: whatsapp.id, status: "pending", queueId: null, isGroup: false,
          createdAt: { [Op.lt]: subMinutes(new Date(), whatsapp.timeSendQueue) }
        }
      });
      for (const ticket of tickets) {
        await UpdateTicketService({ ticketData: { queueId: whatsapp.sendIdQueue, chatbot: false }, ticketId: ticket.id, companyId: ticket.companyId }).catch(() => undefined);
      }
    }

    // Mensagem de inatividade (aviso antes de encerrar)
    if (whatsapp.timeInactiveMessage > 0 && whatsapp.inactiveMessage) {
      const limit = subMinutes(new Date(), whatsapp.timeInactiveMessage);
      const tickets = await Ticket.findAll({
        where: {
          whatsappId: whatsapp.id, status: { [Op.in]: ["open", "pending"] }, isGroup: false,
          sendInactiveMessage: { [Op.lt]: whatsapp.maxUseInactiveTime || 1 }, updatedAt: { [Op.lt]: limit }
        },
        limit: 100
      });
      for (const ticket of tickets) {
        const last = await lastMessageOf(ticket.id);
        if (!last || !last.fromMe || new Date(last.createdAt) > limit) continue;
        const full = await ShowTicketService(ticket.id, ticket.companyId);
        await sendText(full, whatsapp.inactiveMessage).catch(() => undefined);
        await ticket.update({ sendInactiveMessage: ticket.sendInactiveMessage + 1 });
      }
    }
  }
};

export const startQueues = async (): Promise<void> => {
  scheduleQueue.process("send", async () => processSchedules());
  ticketQueue.process("routines", async () => processTicketRoutines());

  campaignQueue.process("verify", async () => verifyScheduledCampaigns());
  // Um envio por vez: os intervalos entre mensagens já vêm no delay de cada job
  campaignQueue.process("dispatch", 1, async job => dispatchShipping(Number(job.data.shippingId)));

  scheduleQueue.on("failed", (_job, err) => logger.error({ err }, "ScheduleMessages falhou"));
  ticketQueue.on("failed", (_job, err) => logger.error({ err }, "TicketRoutines falhou"));
  campaignQueue.on("failed", (_job, err) => logger.error({ err }, "CampaignQueue falhou"));

  await scheduleQueue.add("send", {}, { repeat: { every: 30_000 }, removeOnComplete: true, removeOnFail: true, jobId: "schedule-send" });
  await ticketQueue.add("routines", {}, { repeat: { every: 60_000 }, removeOnComplete: true, removeOnFail: true, jobId: "ticket-routines" });
  await campaignQueue.add("verify", {}, { repeat: { every: 20_000 }, removeOnComplete: true, removeOnFail: true, jobId: "campaign-verify" });
  logger.info("Filas Bull iniciadas");
};
