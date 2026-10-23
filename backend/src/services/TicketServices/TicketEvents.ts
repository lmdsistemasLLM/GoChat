import Ticket from "../../models/Ticket.js";
import LogTicket from "../../models/LogTicket.js";
import { emitToCompany } from "../../libs/socket.js";

// Payload padrão dos eventos company-*: { action, ticket, ticketId }
export const emitTicketUpdate = (ticket: Ticket, oldStatus?: string): void => {
  const event = `company-${ticket.companyId}-ticket`;
  if (oldStatus && oldStatus !== ticket.status) {
    emitToCompany(ticket.companyId, event, { action: "delete", ticketId: ticket.id, oldStatus });
  }
  emitToCompany(ticket.companyId, event, { action: "update", ticket, ticketId: ticket.id });
};

export const emitTicketDelete = (companyId: number, ticketId: number): void => {
  emitToCompany(companyId, `company-${companyId}-ticket`, { action: "delete", ticketId });
};

export const createTicketLog = async (
  ticketId: number,
  type: string,
  userId?: number | null,
  queueId?: number | null
): Promise<void> => {
  await LogTicket.create({ ticketId, type, userId: userId ?? null, queueId: queueId ?? null });
};
