import path from "path";
import { Op } from "sequelize";
import { addDays, addMinutes, addMonths, addWeeks, isWeekend } from "date-fns";
import Campaign from "../../models/Campaign.js";
import CampaignShipping from "../../models/CampaignShipping.js";
import CampaignSetting from "../../models/CampaignSetting.js";
import ContactListItem from "../../models/ContactListItem.js";
import Contact from "../../models/Contact.js";
import ContactTag from "../../models/ContactTag.js";
import Ticket from "../../models/Ticket.js";
import Whatsapp from "../../models/Whatsapp.js";
import FindOrCreateTicketService from "../TicketServices/FindOrCreateTicketService.js";
import UpdateTicketService from "../TicketServices/UpdateTicketService.js";
import ShowTicketService from "../TicketServices/ShowTicketService.js";
import CreateOrUpdateContactService from "../ContactServices/CreateOrUpdateContactService.js";
import { sendMedia, sendText } from "../MessageServices/SendMessageService.js";
import { campaignQueue } from "../../jobs/queues.js";
import { companyFolder } from "../../config/upload.js";
import { emitToCompany } from "../../libs/socket.js";
import { getWbot, hasWbot } from "../../libs/wbot.js";
import logger from "../../utils/logger.js";

export const CAMPAIGN_STATUS = {
  inactive: "INATIVA",
  scheduled: "PROGRAMADA",
  process: "EM_ANDAMENTO",
  cancelled: "CANCELADA",
  finished: "FINALIZADA"
} as const;

export interface CampaignSettings {
  messageInterval: number; // segundos (0 = sem intervalo)
  longerIntervalAfter: number; // mensagens (0 = não definido)
  greaterInterval: number; // segundos
  variables: { key: string; value: string }[];
}

const DEFAULT_SETTINGS: CampaignSettings = { messageInterval: 20, longerIntervalAfter: 20, greaterInterval: 60, variables: [] };

export const getCampaignSettings = async (companyId: number): Promise<CampaignSettings> => {
  const rows = await CampaignSetting.findAll({ where: { companyId } });
  const settings: CampaignSettings = { ...DEFAULT_SETTINGS, variables: [] };
  for (const row of rows) {
    if (row.key === "variables") {
      try {
        const parsed = JSON.parse(row.value ?? "[]");
        settings.variables = Array.isArray(parsed) ? parsed : [];
      } catch {
        settings.variables = [];
      }
    } else if (row.key in DEFAULT_SETTINGS) {
      const n = Number(row.value);
      (settings as unknown as Record<string, number>)[row.key] = Number.isFinite(n) && n >= 0 ? n : 0;
    }
  }
  return settings;
};

export const emitCampaign = (companyId: number, action: string, record: unknown, id?: number): void => {
  emitToCompany(companyId, `company-${companyId}-campaign`, { action, record, id });
};

export const normalizeNumber = (number: unknown): string => String(number ?? "").replace(/\D/g, "");

// Verifica o número numa conexão Baileys ativa; sem conexão para checar, considera válido
export const checkWhatsappNumber = async (companyId: number, number: string): Promise<boolean> => {
  const whatsapp = await Whatsapp.findOne({ where: { companyId, status: "CONNECTED", channel: "whatsapp" } });
  if (!whatsapp || !hasWbot(whatsapp.id)) return true;
  try {
    const [result] = (await getWbot(whatsapp.id).onWhatsApp(number)) ?? [];
    return Boolean(result?.exists);
  } catch {
    return true;
  }
};

// ---------- Recorrência ----------
export const nextRecurrenceDate = (
  from: Date, type: string | null | undefined, interval: number, nonBusinessDays = "normal"
): Date | null => {
  if (!type) return null;
  const v = Math.max(1, interval || 1);
  let next: Date;
  switch (type) {
    case "minutes": next = addMinutes(from, v); break;
    case "weeks": next = addWeeks(from, v); break;
    case "months": next = addMonths(from, v); break;
    case "days": next = addDays(from, v); break;
    default: return null;
  }
  if (type !== "minutes") {
    if (nonBusinessDays === "after") while (isWeekend(next)) next = addDays(next, 1);
    if (nonBusinessDays === "before") while (isWeekend(next)) next = addDays(next, -1);
  }
  return next;
};

// Próximas execuções (GET /campaigns/:id/recurrence-preview)
export const recurrencePreview = (campaign: Pick<Campaign,
  "scheduledAt" | "isRecurring" | "recurrenceType" | "recurrenceInterval" | "recurrenceEndDate" | "maxExecutions" | "executionCount" | "nonBusinessDays"
>, count = 5): Date[] => {
  if (!campaign.scheduledAt) return [];
  const dates: Date[] = [new Date(campaign.scheduledAt)];
  if (!campaign.isRecurring) return dates;
  const remaining = campaign.maxExecutions > 0 ? campaign.maxExecutions - (campaign.executionCount ?? 0) : Infinity;
  const end = campaign.recurrenceEndDate ? new Date(campaign.recurrenceEndDate) : null;
  while (dates.length < Math.min(count, remaining)) {
    const next = nextRecurrenceDate(dates[dates.length - 1], campaign.recurrenceType, campaign.recurrenceInterval, campaign.nonBusinessDays);
    if (!next || (end && next > end)) break;
    dates.push(next);
  }
  return dates;
};

// ---------- Mensagens ----------
const pickRandom = <T>(list: T[]): T | undefined => list[Math.floor(Math.random() * list.length)];

const campaignMessages = (campaign: Campaign, prefix: "message" | "confirmationMessage"): string[] =>
  [1, 2, 3, 4, 5]
    .map(i => (campaign as unknown as Record<string, string | null>)[`${prefix}${i}`])
    .filter((m): m is string => Boolean(m && m.trim()));

// Variáveis {nome}, {numero}, {email} e as personalizadas do /campaigns-config
export const applyVariables = (
  text: string, contact: { name?: string | null; number?: string | null; email?: string | null }, variables: CampaignSettings["variables"]
): string => {
  let result = text
    .replace(/\{nome\}/gi, contact.name ?? "")
    .replace(/\{numero\}/gi, contact.number ?? "")
    .replace(/\{email\}/gi, contact.email ?? "");
  for (const variable of variables) {
    if (!variable?.key) continue;
    const key = variable.key.replace(/[{}]/g, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result.replace(new RegExp(`\\{${key}\\}`, "g"), variable.value ?? "");
  }
  return result;
};

interface Recipient { name: string; number: string; email: string; contactListItemId: number | null }

const getAudience = async (campaign: Campaign): Promise<Recipient[]> => {
  if (campaign.contactListId) {
    const items = await ContactListItem.findAll({
      where: { contactListId: campaign.contactListId, isWhatsappValid: true },
      order: [["id", "ASC"]]
    });
    return items.map(i => ({ name: i.name, number: i.number, email: i.email, contactListItemId: i.id }));
  }
  if (campaign.tagListId) {
    const links = await ContactTag.findAll({ where: { tagId: campaign.tagListId } });
    const contacts = await Contact.findAll({
      where: { id: { [Op.in]: links.map(l => l.contactId) }, companyId: campaign.companyId, isGroup: false, active: true },
      order: [["id", "ASC"]]
    });
    return contacts.map(c => ({ name: c.name, number: c.number, email: c.email, contactListItemId: null }));
  }
  return [];
};

// ---------- Fila ----------
const randomSeconds = (max: number): number => (max > 0 ? 1 + Math.floor(Math.random() * max) : 0);

// Atrasos cumulativos: intervalo randômico entre envios e intervalo maior a cada N mensagens
export const buildDelays = (total: number, settings: CampaignSettings, startInMs = 0): number[] => {
  const delays: number[] = [];
  let acc = Math.max(0, startInMs);
  for (let i = 0; i < total; i++) {
    if (i > 0) {
      acc += randomSeconds(settings.messageInterval) * 1000;
      if (settings.longerIntervalAfter > 0 && i % settings.longerIntervalAfter === 0) acc += settings.greaterInterval * 1000;
    }
    delays.push(acc);
  }
  return delays;
};

const enqueueShippings = async (campaign: Campaign, shippings: CampaignShipping[]): Promise<void> => {
  const settings = await getCampaignSettings(campaign.companyId);
  const start = campaign.scheduledAt ? new Date(campaign.scheduledAt).getTime() - Date.now() : 0;
  const delays = buildDelays(shippings.length, settings, start);
  for (let i = 0; i < shippings.length; i++) {
    const job = await campaignQueue.add(
      "dispatch",
      { shippingId: shippings[i].id, campaignId: campaign.id },
      { delay: delays[i], removeOnComplete: true, removeOnFail: true }
    );
    await shippings[i].update({ jobId: String(job.id) });
  }
};

const removeJobs = async (campaignId: number): Promise<void> => {
  const pending = await CampaignShipping.findAll({ where: { campaignId, deliveredAt: null, jobId: { [Op.ne]: null } } });
  for (const shipping of pending) {
    const job = await campaignQueue.getJob(shipping.jobId).catch(() => null);
    await job?.remove().catch(() => undefined);
    await shipping.update({ jobId: null });
  }
};

export const showCampaign = (id: number, companyId: number): Promise<Campaign | null> =>
  Campaign.findOne({
    where: { id, companyId },
    include: ["contactList", { association: "whatsapp", attributes: ["id", "name", "status", "channel"] }]
  });

// Inicia uma execução: monta os envios (mensagem sorteada por contato) e agenda na fila
export const startCampaign = async (campaign: Campaign): Promise<void> => {
  const settings = await getCampaignSettings(campaign.companyId);
  const audience = await getAudience(campaign);
  const execution = (campaign.executionCount ?? 0) + 1;
  const messages = campaignMessages(campaign, "message");
  const confirmations = campaignMessages(campaign, "confirmationMessage");

  await campaign.update({ status: CAMPAIGN_STATUS.process, executionCount: execution, completedAt: null });

  const shippings: CampaignShipping[] = [];
  for (const recipient of audience) {
    const number = normalizeNumber(recipient.number);
    if (!number) continue;
    const message = applyVariables(pickRandom(messages) ?? "", recipient, settings.variables);
    const confirmationMessage = campaign.confirmation && confirmations.length
      ? applyVariables(pickRandom(confirmations) ?? "", recipient, settings.variables)
      : null;
    const data = {
      number, message, confirmationMessage, confirmation: Boolean(confirmationMessage), contactListItemId: recipient.contactListItemId,
      deliveredAt: null, confirmationRequestedAt: null, confirmedAt: null, failedAt: null, errorMessage: null, jobId: null, execution
    };
    const [shipping, created] = await CampaignShipping.findOrCreate({ where: { campaignId: campaign.id, number }, defaults: data });
    if (!created) await shipping.update(data);
    shippings.push(shipping);
  }

  // Remove envios de execuções anteriores para números que saíram da lista
  await CampaignShipping.destroy({ where: { campaignId: campaign.id, execution: { [Op.ne]: execution } } });

  emitCampaign(campaign.companyId, "update", await showCampaign(campaign.id, campaign.companyId), campaign.id);
  if (!shippings.length) {
    await finishCampaignIfDone(campaign.id);
    return;
  }
  await enqueueShippings(campaign, shippings);
};

// Envios que ainda aguardam disparo
const pendingWhere = (campaignId: number) => ({
  campaignId, deliveredAt: null, confirmationRequestedAt: null, failedAt: null
});

export const finishCampaignIfDone = async (campaignId: number): Promise<void> => {
  const campaign = await Campaign.findByPk(campaignId);
  if (!campaign || campaign.status !== CAMPAIGN_STATUS.process) return;
  const pending = await CampaignShipping.count({ where: pendingWhere(campaignId) });
  if (pending > 0) return;

  const now = new Date();
  const reachedMax = campaign.maxExecutions > 0 && campaign.executionCount >= campaign.maxExecutions;
  let next = campaign.isRecurring && !reachedMax
    ? nextRecurrenceDate(new Date(campaign.scheduledAt ?? now), campaign.recurrenceType, campaign.recurrenceInterval, campaign.nonBusinessDays)
    : null;
  // Execuções atrasadas (servidor parado) não se acumulam: pula para a próxima data futura
  while (next && next <= now) {
    next = nextRecurrenceDate(next, campaign.recurrenceType, campaign.recurrenceInterval, campaign.nonBusinessDays);
  }
  if (next && campaign.recurrenceEndDate && next > new Date(campaign.recurrenceEndDate)) next = null;

  if (next) {
    await campaign.update({ status: CAMPAIGN_STATUS.scheduled, scheduledAt: next, nextScheduledAt: next, completedAt: now });
  } else {
    await campaign.update({ status: CAMPAIGN_STATUS.finished, completedAt: now, nextScheduledAt: null });
  }
  emitCampaign(campaign.companyId, "update", await showCampaign(campaign.id, campaign.companyId), campaign.id);
};

const resolveWhatsapp = async (campaign: Campaign): Promise<Whatsapp | null> => {
  if (campaign.whatsappId) return Whatsapp.findByPk(campaign.whatsappId);
  return (await Whatsapp.findOne({ where: { companyId: campaign.companyId, isDefault: true } }))
    ?? Whatsapp.findOne({ where: { companyId: campaign.companyId } });
};

// Abre (ou devolve) o ticket do contato e aplica o "Abrir ticket" da campanha
const ticketFor = async (campaign: Campaign, shipping: CampaignShipping): Promise<{ ticket: Ticket; isNew: boolean }> => {
  const whatsapp = await resolveWhatsapp(campaign);
  if (!whatsapp) throw new Error("ERR_NO_DEF_WAPP_FOUND");
  const item = shipping.contactListItemId ? await ContactListItem.findByPk(shipping.contactListItemId) : null;
  const contact = await CreateOrUpdateContactService({
    name: item?.name || shipping.number, number: shipping.number, email: item?.email ?? "",
    companyId: campaign.companyId, whatsappId: whatsapp.id, channel: whatsapp.channel
  });
  if (shipping.contactId !== contact.id) await shipping.update({ contactId: contact.id });
  const { ticket, isNew } = await FindOrCreateTicketService({
    contact, whatsapp, unreadMessages: 0, companyId: campaign.companyId, fromMe: true
  });
  return { ticket: await ShowTicketService(ticket.id, campaign.companyId), isNew };
};

const deliverMessage = async (campaign: Campaign, ticket: Ticket, message: string): Promise<void> => {
  if (campaign.mediaPath) {
    await sendMedia(ticket, path.join(companyFolder(campaign.companyId), campaign.mediaPath), {
      caption: message, userId: campaign.userId, originalName: campaign.mediaName ?? undefined
    });
  } else {
    await sendText(ticket, message, { userId: campaign.userId, raw: true });
  }
};

const applyTicketStatus = async (campaign: Campaign, ticket: Ticket, isNew: boolean): Promise<void> => {
  if (campaign.openTicket === "enabled") {
    if (campaign.statusTicket && campaign.statusTicket !== ticket.status) {
      await UpdateTicketService({
        ticketData: {
          status: campaign.statusTicket,
          userId: campaign.statusTicket === "open" ? campaign.userId : ticket.userId,
          queueId: campaign.queueId ?? ticket.queueId,
          sendFarewellMessage: false
        },
        ticketId: ticket.id, companyId: campaign.companyId
      });
    }
  } else if (isNew) {
    // Ticket criado só para o disparo: fecha para não poluir "Aguardando"
    await UpdateTicketService({ ticketData: { status: "closed", sendFarewellMessage: false }, ticketId: ticket.id, companyId: campaign.companyId });
  }
};

// Job "dispatch": um envio
export const dispatchShipping = async (shippingId: number): Promise<void> => {
  const shipping = await CampaignShipping.findByPk(shippingId);
  if (!shipping) return;
  const campaign = await Campaign.findByPk(shipping.campaignId);
  if (!campaign || campaign.status !== CAMPAIGN_STATUS.process) return;
  if (shipping.deliveredAt || shipping.confirmationRequestedAt || shipping.failedAt) return;

  let opened: { ticket: Ticket; isNew: boolean } | null = null;
  try {
    opened = await ticketFor(campaign, shipping);
    if (shipping.confirmation && shipping.confirmationMessage) {
      await sendText(opened.ticket, shipping.confirmationMessage, { userId: campaign.userId, raw: true });
      await shipping.update({ confirmationRequestedAt: new Date(), jobId: null });
    } else {
      await deliverMessage(campaign, opened.ticket, shipping.message ?? "");
      await shipping.update({ deliveredAt: new Date(), jobId: null });
    }
    await applyTicketStatus(campaign, opened.ticket, opened.isNew).catch(err => logger.warn({ err, shippingId }, "Campanha: falha ao ajustar ticket"));
  } catch (err) {
    logger.error({ err, shippingId, campaignId: campaign.id }, "Campanha: erro no envio");
    const errorMessage = (err as { message?: string })?.message ?? String(err);
    await shipping.update({ failedAt: new Date(), errorMessage, jobId: null });
    // Ticket aberto só para este disparo não fica em "Aguardando" sem mensagem
    if (opened?.isNew) {
      await UpdateTicketService({ ticketData: { status: "closed", sendFarewellMessage: false }, ticketId: opened.ticket.id, companyId: campaign.companyId })
        .catch(() => undefined);
    }
  }

  emitCampaign(campaign.companyId, "shipping", { campaignId: campaign.id, shippingId }, campaign.id);
  await finishCampaignIfDone(campaign.id);
};

// Job "verify": campanhas programadas cujo horário chegou
export const verifyScheduledCampaigns = async (): Promise<void> => {
  const due = await Campaign.findAll({
    where: { status: CAMPAIGN_STATUS.scheduled, scheduledAt: { [Op.lte]: addMinutes(new Date(), 1) } },
    limit: 20
  });
  for (const campaign of due) {
    // Troca atômica de status evita iniciar a mesma campanha duas vezes
    const [changed] = await Campaign.update(
      { status: CAMPAIGN_STATUS.process },
      { where: { id: campaign.id, status: CAMPAIGN_STATUS.scheduled } }
    );
    if (!changed) continue;
    await startCampaign(campaign).catch(err => logger.error({ err, campaignId: campaign.id }, "Campanha: erro ao iniciar"));
  }
};

export const cancelCampaign = async (campaign: Campaign): Promise<void> => {
  await campaign.update({ status: CAMPAIGN_STATUS.cancelled });
  await removeJobs(campaign.id);
};

// Reiniciar Disparos: reenvia o que ficou pendente ou falhou
export const restartCampaign = async (campaign: Campaign): Promise<void> => {
  const total = await CampaignShipping.count({ where: { campaignId: campaign.id } });
  if (!total) {
    await campaign.update({ scheduledAt: campaign.scheduledAt && new Date(campaign.scheduledAt) > new Date() ? campaign.scheduledAt : new Date() });
    await startCampaign(campaign);
    return;
  }
  await removeJobs(campaign.id);
  await CampaignShipping.update(
    { failedAt: null, errorMessage: null },
    { where: { campaignId: campaign.id, deliveredAt: null, confirmationRequestedAt: null } }
  );
  await campaign.update({ status: CAMPAIGN_STATUS.process, completedAt: null, scheduledAt: new Date() });
  const pending = await CampaignShipping.findAll({ where: pendingWhere(campaign.id), order: [["id", "ASC"]] });
  if (!pending.length) {
    await finishCampaignIfDone(campaign.id);
    return;
  }
  await enqueueShippings(campaign, pending);
};

export const deleteCampaignJobs = removeJobs;

// Resposta do contato a uma mensagem de confirmação: envia a mensagem da campanha
export const handleCampaignConfirmation = async (ticket: Ticket, contact: Contact): Promise<boolean> => {
  const shipping = await CampaignShipping.findOne({
    where: { number: contact.number, confirmationRequestedAt: { [Op.ne]: null }, confirmedAt: null },
    include: [{ model: Campaign, as: "campaign", where: { companyId: ticket.companyId } }],
    order: [["confirmationRequestedAt", "DESC"]]
  });
  if (!shipping?.campaign) return false;
  const campaign = shipping.campaign;
  if (campaign.status === CAMPAIGN_STATUS.cancelled) return false;

  try {
    const full = await ShowTicketService(ticket.id, ticket.companyId);
    await deliverMessage(campaign, full, shipping.message ?? "");
    await shipping.update({ confirmedAt: new Date(), deliveredAt: new Date() });
  } catch (err) {
    logger.error({ err, shippingId: shipping.id }, "Campanha: erro ao enviar após confirmação");
    await shipping.update({ confirmedAt: new Date() });
  }
  emitCampaign(campaign.companyId, "shipping", { campaignId: campaign.id, shippingId: shipping.id }, campaign.id);
  return true;
};

// Estatísticas do relatório (/campaigns/:id/stats)
export const campaignStats = async (campaign: Campaign): Promise<Record<string, number>> => {
  const id = campaign.id;
  const [total, delivered, confirmationRequested, confirmed, failed, pending] = await Promise.all([
    CampaignShipping.count({ where: { campaignId: id } }),
    CampaignShipping.count({ where: { campaignId: id, deliveredAt: { [Op.ne]: null } } }),
    CampaignShipping.count({ where: { campaignId: id, confirmationRequestedAt: { [Op.ne]: null } } }),
    CampaignShipping.count({ where: { campaignId: id, confirmedAt: { [Op.ne]: null } } }),
    CampaignShipping.count({ where: { campaignId: id, failedAt: { [Op.ne]: null } } }),
    CampaignShipping.count({ where: pendingWhere(id) })
  ]);
  let validContacts = total;
  if (campaign.contactListId) {
    validContacts = await ContactListItem.count({ where: { contactListId: campaign.contactListId, isWhatsappValid: true } });
  }
  const done = total - pending;
  return {
    total, validContacts, delivered, confirmationRequested, confirmed, failed, pending,
    percent: total ? Math.round((done / total) * 100) : 0,
    execution: campaign.executionCount ?? 0
  };
};
