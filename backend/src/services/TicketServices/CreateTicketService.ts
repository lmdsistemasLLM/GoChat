import { Op } from "sequelize";
import AppError from "../../errors/AppError.js";
import Ticket from "../../models/Ticket.js";
import Contact from "../../models/Contact.js";
import Whatsapp from "../../models/Whatsapp.js";
import User from "../../models/User.js";
import TicketTraking from "../../models/TicketTraking.js";
import ShowTicketService from "./ShowTicketService.js";
import { createTicketLog, emitTicketUpdate } from "./TicketEvents.js";
import { ACTIVE_STATUSES } from "./FindOrCreateTicketService.js";

interface Request {
  contactId: number;
  status?: string;
  userId: number;
  queueId?: number | null;
  whatsappId?: number | null;
  companyId: number;
}

// Novo ticket iniciado pelo atendente (newTicketModal)
const CreateTicketService = async ({ contactId, status = "open", userId, queueId, whatsappId, companyId }: Request): Promise<Ticket> => {
  const contact = await Contact.findOne({ where: { id: contactId, companyId } });
  if (!contact) throw new AppError("ERR_NO_CONTACT_FOUND", 404);

  let connectionId = whatsappId;
  if (!connectionId) {
    const user = await User.findByPk(userId);
    connectionId = user?.whatsappId ?? null;
  }
  const whatsapp = connectionId
    ? await Whatsapp.findOne({ where: { id: connectionId, companyId } })
    : await Whatsapp.findOne({ where: { companyId, isDefault: true } }) ?? await Whatsapp.findOne({ where: { companyId } });
  if (!whatsapp) throw new AppError("ERR_NO_DEF_WAPP_FOUND");

  // showTicketOpenModal: contato já em atendimento
  const existing = await Ticket.findOne({
    where: { contactId, companyId, whatsappId: whatsapp.id, status: { [Op.in]: ACTIVE_STATUSES } },
    include: [{ model: User, as: "user", attributes: ["id", "name"] }, "queue"]
  });
  if (existing) {
    throw new AppError(JSON.stringify({
      code: "ERR_OTHER_OPEN_TICKET",
      ticketId: existing.id,
      uuid: existing.uuid,
      status: existing.status,
      userId: existing.userId,
      user: existing.user?.name ?? null,
      queue: (existing as any).queue?.name ?? null
    }), 409);
  }

  const ticket = await Ticket.create({
    contactId,
    status,
    userId: status === "open" ? userId : null,
    queueId: queueId ?? null,
    whatsappId: whatsapp.id,
    companyId,
    isGroup: contact.isGroup,
    channel: whatsapp.channel,
    fromMe: true
  });

  await TicketTraking.create({ ticketId: ticket.id, companyId, whatsappId: whatsapp.id, userId, queueId, queuedAt: new Date(), startedAt: status === "open" ? new Date() : null });
  await createTicketLog(ticket.id, "create", userId, queueId);
  if (status === "open") await createTicketLog(ticket.id, "open", userId, queueId);

  const full = await ShowTicketService(ticket.id, companyId);
  emitTicketUpdate(full);
  return full;
};

export default CreateTicketService;
