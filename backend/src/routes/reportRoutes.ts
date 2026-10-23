import { Router, Request } from "express";
import { Op, WhereOptions, QueryTypes } from "sequelize";
import * as XLSX from "xlsx";
import isAuth, { isAdmin } from "../middleware/isAuth.js";
import sequelize from "../database/index.js";
import Ticket from "../models/Ticket.js";
import Contact from "../models/Contact.js";
import User from "../models/User.js";
import Queue from "../models/Queue.js";
import Whatsapp from "../models/Whatsapp.js";
import ContactWallet from "../models/ContactWallet.js";
import UserRating from "../models/UserRating.js";
import { numberArray } from "../helpers/Query.js";

const routes = Router();

const STATUS_LABEL: Record<string, string> = { open: "Aberto", pending: "Pendente", closed: "Fechado", group: "Grupo", nps: "Avaliação", lgpd: "LGPD", chatbot: "Chatbot" };

// Filtros do Relatório de Atendimentos (§11): contato, conexão, status, usuários, filas, nota, datas, apenas avaliados
const buildWhere = (req: Request): WhereOptions => {
  const q = req.query;
  const and: WhereOptions[] = [{ companyId: req.user.companyId }];
  if (q.contactId) and.push({ contactId: Number(q.contactId) });
  const whatsapps = numberArray(q.whatsappIds);
  if (whatsapps.length) and.push({ whatsappId: whatsapps });
  if (q.status) and.push({ status: String(q.status) });
  const users = numberArray(q.userIds);
  if (users.length) and.push({ userId: users });
  const queues = numberArray(q.queueIds);
  if (queues.length) and.push({ queueId: queues });
  if (q.dateFrom) and.push({ createdAt: { [Op.gte]: new Date(`${q.dateFrom}T00:00:00`) } });
  if (q.dateTo) and.push({ createdAt: { [Op.lte]: new Date(`${q.dateTo}T23:59:59`) } });
  return { [Op.and]: and };
};

const loadRows = async (req: Request, limit?: number, offset?: number) => {
  const onlyRated = req.query.onlyRated === "true";
  const rate = req.query.rate !== undefined && req.query.rate !== "" ? Number(req.query.rate) : undefined;
  const ratingWhere = rate !== undefined ? { rate } : undefined;

  const { count, rows } = await Ticket.findAndCountAll({
    where: buildWhere(req),
    include: [
      { model: Contact, as: "contact", attributes: ["id", "name", "number"], include: [{ model: ContactWallet, as: "contactWallets", include: [{ model: User, as: "wallet", attributes: ["name"] }] }] },
      { model: User, as: "user", attributes: ["id", "name"] },
      { model: Queue, as: "queue", attributes: ["id", "name"] },
      { model: Whatsapp, as: "whatsapp", attributes: ["id", "name"] }
    ],
    distinct: true,
    order: [["createdAt", "DESC"]],
    limit,
    offset
  });

  const ids = rows.map(r => r.id);
  const ratings = ids.length ? await UserRating.findAll({ where: { ticketId: ids } }) : [];
  const times = ids.length
    ? await sequelize.query<{ ticketId: number; finishedAt: Date | null; minutes: number | null }>(
      `SELECT "ticketId", MAX("finishedAt") AS "finishedAt",
              SUM(EXTRACT(EPOCH FROM (COALESCE("finishedAt", NOW()) - COALESCE("startedAt", "queuedAt"))) / 60) AS minutes
       FROM "TicketTraking" WHERE "ticketId" IN (:ids) GROUP BY "ticketId"`,
      { replacements: { ids }, type: QueryTypes.SELECT }
    )
    : [];

  let data = rows.map(t => {
    const rating = ratings.find(r => r.ticketId === t.id);
    const time = times.find(x => Number(x.ticketId) === t.id);
    return {
      id: t.id,
      uuid: t.uuid,
      whatsapp: t.whatsapp?.name ?? "",
      contact: t.contact?.name ?? "",
      number: t.contact?.number ?? "",
      user: t.user?.name ?? "",
      queue: t.queue?.name ?? "",
      wallet: t.contact?.contactWallets?.[0]?.wallet?.name ?? "",
      status: t.status,
      statusLabel: STATUS_LABEL[t.status] ?? t.status,
      lastMessage: t.lastMessage ?? "",
      createdAt: t.createdAt,
      closedAt: t.status === "closed" ? time?.finishedAt ?? t.updatedAt : null,
      supportTime: time?.minutes ? Math.round(Number(time.minutes)) : null,
      nps: rating?.rate ?? null,
      saleValue: t.saleValue,
      nonSaleReason: t.nonSaleReason,
      summary: t.summary,
      finishedWithSale: t.finishedWithSale
    };
  });
  if (onlyRated) data = data.filter(d => d.nps !== null);
  if (ratingWhere) data = data.filter(d => d.nps === rate);
  return { count, data };
};

routes.get("/ticketreport/reports", isAuth, isAdmin, async (req, res) => {
  const pageSize = Math.min(Number(req.query.pageSize ?? 20), 200);
  const page = Math.max(1, Number(req.query.pageNumber ?? 1));
  const { count, data } = await loadRows(req, pageSize, (page - 1) * pageSize);
  res.json({ tickets: data, totalTickets: count, hasMore: count > page * pageSize });
});

routes.get("/ticketreport/reports/export", isAuth, isAdmin, async (req, res) => {
  const { data } = await loadRows(req, 10000, 0);
  const sheet = XLSX.utils.json_to_sheet(data.map(d => ({
    Ticket: d.id, Conexão: d.whatsapp, Cliente: d.contact, Número: d.number, Usuário: d.user, Fila: d.queue, Carteira: d.wallet,
    Status: d.statusLabel, "Últ. mensagem": d.lastMessage, "Data abertura": d.createdAt, "Data fechamento": d.closedAt ?? "",
    "Tempo de atendimento (min)": d.supportTime ?? "", NPS: d.nps ?? "", "Valor da venda": d.saleValue ?? "",
    "Motivo da não venda": d.nonSaleReason ?? "", "Resumo do atendimento": d.summary ?? "", "Finalizado com venda": d.finishedWithSale ? "Sim" : "Não"
  })));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Atendimentos");
  res.setHeader("Content-Disposition", "attachment; filename=relatorio_atendimentos.xlsx");
  res.type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet").send(XLSX.write(book, { type: "buffer", bookType: "xlsx" }));
});

// Relatório de Vendas (CRM do ticket)
routes.get("/ticketreport/vendas", isAuth, isAdmin, async (req, res) => {
  const where: Record<string, unknown> = { companyId: req.user.companyId, [Op.or]: [{ amount: { [Op.ne]: null } }, { saleValue: { [Op.ne]: null } }] };
  if (req.query.userId) where.userId = Number(req.query.userId);
  if (req.query.dateFrom || req.query.dateTo) {
    where.updatedAt = {
      ...(req.query.dateFrom ? { [Op.gte]: new Date(`${req.query.dateFrom}T00:00:00`) } : {}),
      ...(req.query.dateTo ? { [Op.lte]: new Date(`${req.query.dateTo}T23:59:59`) } : {})
    };
  }
  const tickets = await Ticket.findAll({
    where,
    include: [{ model: Contact, as: "contact", attributes: ["name"] }, { model: User, as: "user", attributes: ["name"] }],
    order: [["updatedAt", "DESC"]]
  });
  res.json(tickets.map(t => ({
    id: t.id, contact: t.contact?.name, user: t.user?.name, amount: t.amount, saleValue: t.saleValue,
    finishedWithSale: t.finishedWithSale, nonSaleReason: t.nonSaleReason, updatedAt: t.updatedAt
  })));
});

export default routes;
