import { Op } from "sequelize";
import { subMinutes } from "date-fns";
import Ticket from "../../models/Ticket.js";
import Contact from "../../models/Contact.js";
import Whatsapp from "../../models/Whatsapp.js";
import TicketTraking from "../../models/TicketTraking.js";
import ContactWallet from "../../models/ContactWallet.js";
import ShowTicketService from "./ShowTicketService.js";
import { createTicketLog, emitTicketUpdate } from "./TicketEvents.js";
import { getSetting } from "../../helpers/DefaultSettings.js";

export const ACTIVE_STATUSES = ["open", "pending", "group", "nps", "lgpd", "chatbot"];

interface Params {
  contact: Contact;
  whatsapp: Whatsapp;
  unreadMessages: number;
  companyId: number;
  groupContact?: Contact | null;
  fromMe?: boolean;
}

const FindOrCreateTicketService = async ({
  contact, whatsapp, unreadMessages, companyId, groupContact, fromMe = false
}: Params): Promise<{ ticket: Ticket; isNew: boolean }> => {
  const owner = groupContact ?? contact;
  const isGroup = Boolean(groupContact);

  let ticket = await Ticket.findOne({
    where: { status: { [Op.in]: ACTIVE_STATUSES }, contactId: owner.id, whatsappId: whatsapp.id, companyId },
    order: [["id", "DESC"]]
  });

  if (ticket) {
    if (!fromMe && unreadMessages > 0) await ticket.increment("unreadMessages", { by: unreadMessages });
    return { ticket: await ShowTicketService(ticket.id, companyId), isNew: false };
  }

  // "Criar novo ticket em x minutos": reabre o último ticket fechado dentro da janela
  if (!isGroup && whatsapp.timeCreateNewTicket > 0) {
    ticket = await Ticket.findOne({
      where: {
        contactId: owner.id,
        whatsappId: whatsapp.id,
        companyId,
        status: "closed",
        updatedAt: { [Op.gte]: subMinutes(new Date(), whatsapp.timeCreateNewTicket) }
      },
      order: [["updatedAt", "DESC"]]
    });
    if (ticket) {
      const oldStatus = ticket.status;
      await ticket.update({ status: "pending", unreadMessages, amountUsedBotQueues: 0 });
      await TicketTraking.create({ ticketId: ticket.id, companyId, whatsappId: whatsapp.id, userId: ticket.userId, queuedAt: new Date() });
      await createTicketLog(ticket.id, "reopen", null, ticket.queueId);
      const full = await ShowTicketService(ticket.id, companyId);
      emitTicketUpdate(full, oldStatus);
      return { ticket: full, isNew: false };
    }
  }

  const groupStatus = whatsapp.groupAsTicket ? "pending" : "group";

  // Carteira: contato vinculado a atendente fixo entra direto para ele
  let userId: number | null = null;
  let queueId: number | null = null;
  if (!isGroup && (await getSetting(companyId, "DirectTicketsToWallets")) === "enabled") {
    const wallet = await ContactWallet.findOne({ where: { contactId: owner.id, companyId } });
    if (wallet) {
      userId = wallet.walletId;
      queueId = wallet.queueId;
    }
  }

  ticket = await Ticket.create({
    contactId: owner.id,
    status: isGroup ? groupStatus : "pending",
    isGroup,
    unreadMessages,
    whatsappId: whatsapp.id,
    companyId,
    userId,
    queueId,
    channel: whatsapp.channel,
    fromMe
  });

  await TicketTraking.create({ ticketId: ticket.id, companyId, whatsappId: whatsapp.id, userId, queueId, queuedAt: new Date() });
  await createTicketLog(ticket.id, "create");

  const full = await ShowTicketService(ticket.id, companyId);
  emitTicketUpdate(full);
  return { ticket: full, isNew: true };
};

export default FindOrCreateTicketService;
