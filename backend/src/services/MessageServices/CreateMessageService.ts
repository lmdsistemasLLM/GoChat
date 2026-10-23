import Message from "../../models/Message.js";
import Ticket from "../../models/Ticket.js";
import Contact from "../../models/Contact.js";
import User from "../../models/User.js";
import { emitToCompany } from "../../libs/socket.js";
import ShowTicketService from "../TicketServices/ShowTicketService.js";

export interface MessageData {
  wid?: string;
  ticketId: number;
  body: string;
  contactId?: number | null;
  userId?: number | null;
  fromMe?: boolean;
  read?: boolean;
  mediaType?: string;
  mediaUrl?: string | null;
  ack?: number;
  quotedMsgId?: number | null;
  queueId?: number | null;
  remoteJid?: string | null;
  participant?: string | null;
  dataJson?: string | null;
  isPrivate?: boolean;
  isForwarded?: boolean;
  channel?: string;
  createdAt?: Date;
}

export const messageIncludes = [
  { model: Contact, as: "contact", attributes: ["id", "name", "number", "profilePicUrl"] },
  { model: User, as: "user", attributes: ["id", "name"] },
  {
    model: Message,
    as: "quotedMsg",
    include: [{ model: Contact, as: "contact", attributes: ["id", "name"] }]
  }
];

// Grava (ou atualiza, se o wid já existe) e emite company-{id}-appMessage
const CreateMessageService = async (data: MessageData, companyId: number): Promise<Message> => {
  let message = data.wid ? await Message.findOne({ where: { wid: data.wid, companyId } }) : null;
  if (message) {
    await message.update({ ...data, companyId });
  } else {
    message = await Message.create({ ...data, companyId });
  }

  await message.reload({ include: messageIncludes });
  const ticket = await ShowTicketService(data.ticketId, companyId);

  emitToCompany(companyId, `company-${companyId}-appMessage`, {
    action: "create",
    message,
    ticket,
    contact: ticket.contact
  });

  return message;
};

export const updateTicketLastMessage = async (ticket: Ticket, body: string): Promise<void> => {
  await ticket.update({ lastMessage: body?.slice(0, 255) ?? "" });
};

export default CreateMessageService;
