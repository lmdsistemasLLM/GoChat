import { Op, WhereOptions, Includeable, literal } from "sequelize";
import Ticket from "../../models/Ticket.js";
import User from "../../models/User.js";
import Message from "../../models/Message.js";
import Contact from "../../models/Contact.js";
import TicketTag from "../../models/TicketTag.js";
import { ticketIncludes } from "./ShowTicketService.js";

export interface ListTicketsParams {
  searchParam?: string;
  pageNumber?: string;
  status?: string;
  showAll?: string;
  withUnreadMessages?: string;
  queueIds?: number[];
  tags?: number[];
  users?: number[];
  whatsappIds?: number[];
  sortTickets?: string; // ASC | DESC
  searchOnMessages?: string;
  dateStart?: string;
  dateEnd?: string;
  userId: number;
  companyId: number;
}

const PAGE_SIZE = 40;

const ListTicketsService = async (params: ListTicketsParams): Promise<{ tickets: Ticket[]; count: number; hasMore: boolean }> => {
  const {
    searchParam = "", pageNumber = "1", status, showAll, withUnreadMessages,
    queueIds = [], tags = [], users = [], whatsappIds = [], sortTickets = "DESC",
    searchOnMessages, dateStart, dateEnd, userId, companyId
  } = params;

  const user = await User.findByPk(userId, { include: ["queues"] });
  if (!user) return { tickets: [], count: 0, hasMore: false };

  const isAdmin = user.profile === "admin" || user.super;
  const userQueueIds = (user.queues ?? []).map(q => q.id);
  const allowNoQueue = user.allTicket === "enabled";

  // Filas visíveis ao usuário (filtradas pelo seletor "Filas" do frontend)
  let visibleQueues = queueIds.length ? queueIds.filter(id => isAdmin || userQueueIds.includes(id)) : userQueueIds;
  if (isAdmin && showAll === "true" && !queueIds.length) visibleQueues = [];

  let queueCondition: WhereOptions;
  if (visibleQueues.length) {
    queueCondition = { [Op.or]: [{ queueId: { [Op.in]: visibleQueues } }, ...(allowNoQueue ? [{ queueId: null }] : [])] };
  } else if (isAdmin && showAll === "true") {
    queueCondition = {};
  } else if (allowNoQueue) {
    queueCondition = { queueId: null };
  } else {
    queueCondition = { id: -1 }; // sem filas e sem permissão para tickets sem fila
  }

  const and: WhereOptions[] = [{ companyId }];

  switch (status) {
    case "open": {
      if (isAdmin && showAll === "true") and.push({ status: "open" });
      else if (user.allUserChat === "enabled") and.push({ status: "open" }, { [Op.or]: [{ userId }, queueCondition] });
      else and.push({ status: "open", userId });
      break;
    }
    case "pending": {
      and.push({ status: { [Op.in]: ["pending", "lgpd", "chatbot"] } });
      and.push({ [Op.or]: [{ userId }, { [Op.and]: [{ userId: null }, queueCondition] }, ...(isAdmin && showAll === "true" ? [{}] : [])] });
      break;
    }
    case "group": {
      if (!user.allowGroup && !isAdmin) return { tickets: [], count: 0, hasMore: false };
      and.push({ status: "group" });
      break;
    }
    case "closed": {
      and.push({ status: { [Op.in]: ["closed", "nps"] } });
      if (!(isAdmin && showAll === "true") && user.allHistoric !== "enabled") and.push({ userId });
      else and.push(queueCondition);
      break;
    }
    default: {
      if (status) and.push({ status });
      if (!(isAdmin && showAll === "true")) and.push({ [Op.or]: [{ userId }, queueCondition] });
    }
  }

  if (withUnreadMessages === "true") and.push({ unreadMessages: { [Op.gt]: 0 } });
  if (users.length) and.push({ userId: { [Op.in]: users } });
  if (whatsappIds.length) and.push({ whatsappId: { [Op.in]: whatsappIds } });
  if (dateStart) and.push({ updatedAt: { [Op.gte]: new Date(`${dateStart}T00:00:00`) } });
  if (dateEnd) and.push({ updatedAt: { [Op.lte]: new Date(`${dateEnd}T23:59:59`) } });

  if (tags.length) {
    const tagged = await TicketTag.findAll({ where: { tagId: { [Op.in]: tags } }, attributes: ["ticketId"] });
    and.push({ id: { [Op.in]: tagged.map(t => t.ticketId) } });
  }

  const term = searchParam.trim().toLowerCase();
  if (term) {
    const like = `%${term}%`;
    const or: WhereOptions[] = [
      { "$contact.name$": { [Op.iLike]: like } },
      { "$contact.number$": { [Op.like]: `%${term.replace(/\D/g, "") || term}%` } },
      { lastMessage: { [Op.iLike]: like } }
    ];
    if (/^\d+$/.test(term)) or.push({ id: Number(term) });
    if (searchOnMessages === "true") {
      const msgs = await Message.findAll({
        where: { companyId, body: { [Op.iLike]: like } },
        attributes: ["ticketId"],
        group: ["ticketId"],
        limit: 500
      });
      or.push({ id: { [Op.in]: msgs.map(m => m.ticketId) } });
    }
    and.push({ [Op.or]: or });
  }

  const offset = (Number(pageNumber) - 1) * PAGE_SIZE;
  const { count, rows } = await Ticket.findAndCountAll({
    where: { [Op.and]: and },
    include: ticketIncludes as Includeable[],
    distinct: true,
    subQuery: false,
    limit: PAGE_SIZE,
    offset,
    order: [
      [literal(`CASE WHEN "Ticket"."unreadMessages" > 0 THEN 0 ELSE 1 END`), "ASC"],
      ["updatedAt", sortTickets === "ASC" ? "ASC" : "DESC"]
    ]
  });

  return { tickets: rows, count, hasMore: count > offset + rows.length };
};

export default ListTicketsService;

// Contato referenciado no where via "$contact.*$" precisa estar no include (ticketIncludes)
export { Contact };
