import { Router } from "express";
import { Op } from "sequelize";
import isAuth from "../middleware/isAuth.js";
import AppError from "../errors/AppError.js";
import Ticket from "../models/Ticket.js";
import LogTicket from "../models/LogTicket.js";
import User from "../models/User.js";
import Queue from "../models/Queue.js";
import TicketTag from "../models/TicketTag.js";
import Tag from "../models/Tag.js";
import ListTicketsService from "../services/TicketServices/ListTicketsService.js";
import ShowTicketService from "../services/TicketServices/ShowTicketService.js";
import CreateTicketService from "../services/TicketServices/CreateTicketService.js";
import UpdateTicketService from "../services/TicketServices/UpdateTicketService.js";
import { createTicketLog, emitTicketDelete, emitTicketUpdate } from "../services/TicketServices/TicketEvents.js";
import { numberArray, queryString } from "../helpers/Query.js";

const routes = Router();

// GET /tickets — inbox (abas Atendendo / Aguardando / Grupos / Resolvidos)
routes.get("/tickets", isAuth, async (req, res) => {
  const result = await ListTicketsService({
    searchParam: queryString(req, "searchParam"),
    pageNumber: queryString(req, "pageNumber"),
    status: queryString(req, "status"),
    showAll: queryString(req, "showAll"),
    withUnreadMessages: queryString(req, "withUnreadMessages"),
    queueIds: numberArray(req.query.queueIds ?? req.query["queueIds[]"]),
    tags: numberArray(req.query.tags ?? req.query["tags[]"]),
    users: numberArray(req.query.users ?? req.query["users[]"]),
    whatsappIds: numberArray(req.query.whatsapps ?? req.query["whatsapps[]"]),
    sortTickets: queryString(req, "sortTickets"),
    searchOnMessages: queryString(req, "searchOnMessages"),
    dateStart: queryString(req, "dateStart"),
    dateEnd: queryString(req, "dateEnd"),
    userId: req.user.id,
    companyId: req.user.companyId
  });
  res.json(result);
});

routes.post("/tickets", isAuth, async (req, res) => {
  const { contactId, status, queueId, whatsappId, userId } = req.body;
  const ticket = await CreateTicketService({
    contactId, status, queueId, whatsappId, userId: userId ?? req.user.id, companyId: req.user.companyId
  });
  res.status(200).json(ticket);
});

routes.get("/tickets/u/:uuid", isAuth, async (req, res) => {
  const ticket = await ShowTicketService(String(req.params.uuid), req.user.companyId);
  await createTicketLog(ticket.id, "access", req.user.id, ticket.queueId);
  res.json(ticket);
});

routes.get("/tickets/:ticketId", isAuth, async (req, res) => {
  const ticket = await ShowTicketService(Number(req.params.ticketId), req.user.companyId);
  res.json(ticket);
});

routes.put("/tickets/:ticketId", isAuth, async (req, res) => {
  const ticket = await UpdateTicketService({
    ticketData: req.body,
    ticketId: Number(req.params.ticketId),
    companyId: req.user.companyId,
    actingUserId: req.user.id
  });
  res.json(ticket);
});

// Valor de prospecção / venda (CRM do ticket)
routes.patch("/tickets/:ticketId/crm", isAuth, async (req, res) => {
  const ticket = await ShowTicketService(Number(req.params.ticketId), req.user.companyId);
  const { amount, saleValue, finishedWithSale, nonSaleReason, summary, appointments } = req.body;
  await ticket.update({ amount, saleValue, finishedWithSale, nonSaleReason, summary, appointments });
  const full = await ShowTicketService(ticket.id, req.user.companyId);
  emitTicketUpdate(full);
  res.json(full);
});

routes.delete("/tickets/:ticketId", isAuth, async (req, res) => {
  const user = await User.findByPk(req.user.id);
  if (user?.profile !== "admin" && !user?.super) throw new AppError("ERR_NO_PERMISSION", 403);
  const ticket = await ShowTicketService(Number(req.params.ticketId), req.user.companyId);
  await ticket.destroy();
  emitTicketDelete(req.user.companyId, ticket.id);
  res.json({ message: "ticket deleted" });
});

// "Resolver Todos" (ticketsManager)
routes.post("/tickets/closeAll", isAuth, async (req, res) => {
  const { status = "pending", queueIds } = req.body ?? {};
  const where: Record<string, unknown> = { companyId: req.user.companyId, status };
  const ids = numberArray(queueIds);
  if (ids.length) where.queueId = { [Op.in]: ids };
  if (req.user.profile !== "admin") where.userId = req.user.id;
  const tickets = await Ticket.findAll({ where });
  for (const ticket of tickets) {
    await UpdateTicketService({
      ticketData: { status: "closed", sendFarewellMessage: false },
      ticketId: ticket.id,
      companyId: req.user.companyId,
      actingUserId: req.user.id
    }).catch(() => undefined);
  }
  res.json({ closed: tickets.length });
});

// Logs do Ticket
routes.get("/tickets-log/:ticketId", isAuth, async (req, res) => {
  const ticket = await ShowTicketService(Number(req.params.ticketId), req.user.companyId);
  const logs = await LogTicket.findAll({
    where: { ticketId: ticket.id },
    include: [
      { model: User, as: "user", attributes: ["id", "name"] },
      { model: Queue, as: "queue", attributes: ["id", "name"] }
    ],
    order: [["createdAt", "DESC"]]
  });
  res.json(logs);
});

// Transferir Tickets (página Conexões): move tickets abertos/pendentes de uma conexão para outra
routes.post("/transfer-tickets", isAuth, async (req, res) => {
  const { fromWhatsappId, toWhatsappId } = req.body;
  const [count] = await Ticket.update(
    { whatsappId: toWhatsappId },
    { where: { companyId: req.user.companyId, whatsappId: fromWhatsappId, status: { [Op.in]: ["open", "pending", "group"] } } }
  );
  res.json({ transferred: count });
});

// Tags do ticket
routes.put("/ticket-tags/:ticketId/:tagId", isAuth, async (req, res) => {
  const ticket = await ShowTicketService(Number(req.params.ticketId), req.user.companyId);
  const tag = await Tag.findOne({ where: { id: Number(req.params.tagId), companyId: req.user.companyId } });
  if (!tag) throw new AppError("ERR_NO_TAG_FOUND", 404);
  // Lanes do Kanban são exclusivas: um ticket fica em uma lane por vez
  if (tag.kanban === 1) {
    const lanes = await Tag.findAll({ where: { companyId: req.user.companyId, kanban: 1 }, attributes: ["id"] });
    await TicketTag.destroy({ where: { ticketId: ticket.id, tagId: lanes.map(l => l.id) } });
  }
  await TicketTag.findOrCreate({ where: { ticketId: ticket.id, tagId: tag.id } });
  const full = await ShowTicketService(ticket.id, req.user.companyId);
  emitTicketUpdate(full);
  res.json(full);
});

routes.delete("/ticket-tags/:ticketId", isAuth, async (req, res) => {
  const ticket = await ShowTicketService(Number(req.params.ticketId), req.user.companyId);
  const tagId = req.query.tagId ? Number(req.query.tagId) : undefined;
  await TicketTag.destroy({ where: { ticketId: ticket.id, ...(tagId ? { tagId } : {}) } });
  const full = await ShowTicketService(ticket.id, req.user.companyId);
  emitTicketUpdate(full);
  res.json(full);
});

// Sincroniza a lista de tags (não-kanban) do ticket de uma vez
routes.post("/ticket-tags/:ticketId/sync", isAuth, async (req, res) => {
  const ticket = await ShowTicketService(Number(req.params.ticketId), req.user.companyId);
  const tagIds = numberArray(req.body.tags);
  const nonKanban = await Tag.findAll({ where: { companyId: req.user.companyId, kanban: 0 }, attributes: ["id"] });
  await TicketTag.destroy({ where: { ticketId: ticket.id, tagId: nonKanban.map(t => t.id) } });
  const valid = nonKanban.map(t => t.id).filter(id => tagIds.includes(id));
  await TicketTag.bulkCreate(valid.map(tagId => ({ ticketId: ticket.id, tagId })));
  const full = await ShowTicketService(ticket.id, req.user.companyId);
  emitTicketUpdate(full);
  res.json(full);
});

export default routes;
