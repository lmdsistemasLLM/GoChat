import AppError from "../../errors/AppError.js";
import Ticket from "../../models/Ticket.js";
import Contact from "../../models/Contact.js";
import User from "../../models/User.js";
import Queue from "../../models/Queue.js";
import Whatsapp from "../../models/Whatsapp.js";
import Tag from "../../models/Tag.js";
import ContactCustomField from "../../models/ContactCustomField.js";
import QueueOption from "../../models/QueueOption.js";
import ContactWallet from "../../models/ContactWallet.js";

export const ticketIncludes = [
  {
    model: Contact,
    as: "contact",
    attributes: ["id", "name", "number", "email", "profilePicUrl", "acceptAudioMessage", "active", "disableBot", "remoteJid", "isGroup", "lgpdAcceptedAt", "channel", "companyId"],
    include: [
      { model: ContactCustomField, as: "extraInfo" },
      { model: Tag, as: "tags", attributes: ["id", "name", "color"], through: { attributes: [] } },
      { model: ContactWallet, as: "contactWallets", include: [{ model: User, as: "wallet", attributes: ["id", "name"] }] }
    ]
  },
  { model: User, as: "user", attributes: ["id", "name", "profileImage", "farewellMessage"] },
  { model: Queue, as: "queue", attributes: ["id", "name", "color", "greetingMessage", "complationMessage"] },
  { model: Whatsapp, as: "whatsapp", attributes: ["id", "name", "status", "channel", "greetingMessage", "complationMessage", "ratingMessage", "number", "color"] },
  { model: Tag, as: "tags", attributes: ["id", "name", "color", "kanban"], through: { attributes: [] } },
  { model: QueueOption, as: "queueOption", attributes: ["id", "title", "parentId"] }
];

const ShowTicketService = async (id: number | string, companyId: number): Promise<Ticket> => {
  const where = typeof id === "string" && id.includes("-") ? { uuid: id, companyId } : { id: Number(id), companyId };
  const ticket = await Ticket.findOne({ where, include: ticketIncludes });
  if (!ticket) throw new AppError("ERR_NO_TICKET_FOUND", 404);
  return ticket;
};

export default ShowTicketService;
