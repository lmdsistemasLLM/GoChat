import { Router } from "express";
import { Op, QueryTypes } from "sequelize";
import { subDays, startOfDay, endOfDay, format } from "date-fns";
import isAuth from "../middleware/isAuth.js";
import sequelize from "../database/index.js";
import Ticket from "../models/Ticket.js";
import Contact from "../models/Contact.js";
import Message from "../models/Message.js";
import User from "../models/User.js";
import Queue from "../models/Queue.js";
import { ticketIncludes } from "../services/TicketServices/ShowTicketService.js";

const routes = Router();

const range = (q: Record<string, unknown>): { start: Date; end: Date } => {
  const end = q.date_to ? endOfDay(new Date(`${q.date_to}T12:00:00`)) : endOfDay(new Date());
  const start = q.date_from ? startOfDay(new Date(`${q.date_from}T12:00:00`)) : startOfDay(subDays(end, 6));
  return { start, end };
};

const pct = (current: number, previous: number): number =>
  previous === 0 ? (current > 0 ? 100 : 0) : Math.round(((current - previous) / previous) * 100);

// KPIs do Dashboard (cards com % vs. semana anterior)
routes.get("/dashboard", isAuth, async (req, res) => {
  const { companyId } = req.user;
  const { start, end } = range(req.query);
  const span = end.getTime() - start.getTime();
  const prevStart = new Date(start.getTime() - span - 1);
  const prevEnd = new Date(start.getTime() - 1);

  const countPeriod = async (s: Date, e: Date) => ({
    finalized: await Ticket.count({ where: { companyId, status: "closed", updatedAt: { [Op.between]: [s, e] } } }),
    newContacts: await Contact.count({ where: { companyId, isGroup: false, createdAt: { [Op.between]: [s, e] } } })
  });

  const current = await countPeriod(start, end);
  const previous = await countPeriod(prevStart, prevEnd);
  const inAttendance = await Ticket.count({ where: { companyId, status: "open" } });
  const waiting = await Ticket.count({ where: { companyId, status: { [Op.in]: ["pending", "chatbot", "lgpd"] } } });
  const groups = await Ticket.count({ where: { companyId, status: "group" } });
  const prevOpenCreated = await Ticket.count({ where: { companyId, createdAt: { [Op.between]: [prevStart, prevEnd] } } });
  const openCreated = await Ticket.count({ where: { companyId, createdAt: { [Op.between]: [start, end] } } });

  const [times] = await sequelize.query<{ avgWait: number | null; avgService: number | null }>(
    `SELECT
       AVG(EXTRACT(EPOCH FROM ("startedAt" - "queuedAt")) / 60) AS "avgWait",
       AVG(EXTRACT(EPOCH FROM ("finishedAt" - "startedAt")) / 60) AS "avgService"
     FROM "TicketTraking"
     WHERE "companyId" = :companyId AND "createdAt" BETWEEN :start AND :end
       AND "startedAt" IS NOT NULL`,
    { replacements: { companyId, start, end }, type: QueryTypes.SELECT }
  );

  const sent = await Message.count({ where: { companyId, fromMe: true, isPrivate: false, createdAt: { [Op.between]: [start, end] } } });
  const received = await Message.count({ where: { companyId, fromMe: false, createdAt: { [Op.between]: [start, end] } } });
  const activeAttendants = await User.count({ where: { companyId, online: true } });

  // NPS
  const [nps] = await sequelize.query<{ total: string; promoters: string; neutral: string; detractors: string; avg: number | null }>(
    `SELECT COUNT(*) AS total,
       COUNT(*) FILTER (WHERE rate >= 9) AS promoters,
       COUNT(*) FILTER (WHERE rate BETWEEN 7 AND 8) AS neutral,
       COUNT(*) FILTER (WHERE rate <= 6) AS detractors,
       AVG(rate) AS avg
     FROM "UserRatings" WHERE "companyId" = :companyId AND "createdAt" BETWEEN :start AND :end`,
    { replacements: { companyId, start, end }, type: QueryTypes.SELECT }
  );
  const ratedTotal = Number(nps?.total ?? 0);
  const npsScore = ratedTotal ? Math.round(((Number(nps.promoters) - Number(nps.detractors)) / ratedTotal) * 100) : 0;
  const waitingRating = await Ticket.count({ where: { companyId, status: "nps" } });
  const closedTotal = current.finalized;

  res.json({
    counters: {
      inAttendance,
      waiting,
      finalized: current.finalized,
      newContacts: current.newContacts,
      groups,
      activeAttendants,
      totalSentMessages: sent,
      totalReceivedMessages: received,
      averageWaitingTime: Number(times?.avgWait ?? 0),
      averageServiceTime: Number(times?.avgService ?? 0),
      variation: {
        inAttendance: pct(openCreated, prevOpenCreated),
        waiting: pct(openCreated, prevOpenCreated),
        finalized: pct(current.finalized, previous.finalized),
        newContacts: pct(current.newContacts, previous.newContacts)
      },
      nps: {
        totalCalls: closedTotal,
        callsWaitRating: waitingRating,
        callsWithoutRating: Math.max(0, closedTotal - ratedTotal),
        ratedCalls: ratedTotal,
        evaluationIndex: closedTotal ? Math.round((ratedTotal / closedTotal) * 100) : 0,
        score: npsScore,
        average: Number(nps?.avg ?? 0),
        promoters: Number(nps?.promoters ?? 0),
        neutral: Number(nps?.neutral ?? 0),
        detractors: Number(nps?.detractors ?? 0)
      }
    }
  });
});

// Volume de Conversas – últimos 7 dias
routes.get("/dashboard/ticketsDay", isAuth, async (req, res) => {
  const { start, end } = range(req.query);
  const rows = await sequelize.query<{ day: string; total: string }>(
    `SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS day, COUNT(*) AS total
     FROM "Tickets" WHERE "companyId" = :companyId AND "createdAt" BETWEEN :start AND :end
     GROUP BY 1 ORDER BY 1`,
    { replacements: { companyId: req.user.companyId, start, end }, type: QueryTypes.SELECT }
  );
  const days: { date: string; label: string; total: number }[] = [];
  for (let d = new Date(start); d <= end; d = new Date(d.getTime() + 86400000)) {
    const key = format(d, "yyyy-MM-dd");
    days.push({ date: key, label: format(d, "dd/MM"), total: Number(rows.find(r => r.day === key)?.total ?? 0) });
  }
  res.json({ count: days.reduce((a, b) => a + b.total, 0), data: days });
});

// Tickets por Fila
routes.get("/dashboard/ticketsQueues", isAuth, async (req, res) => {
  const { start, end } = range(req.query);
  const rows = await sequelize.query<{ queueId: number | null; total: string }>(
    `SELECT "queueId", COUNT(*) AS total FROM "Tickets"
     WHERE "companyId" = :companyId AND "createdAt" BETWEEN :start AND :end GROUP BY "queueId"`,
    { replacements: { companyId: req.user.companyId, start, end }, type: QueryTypes.SELECT }
  );
  const queues = await Queue.findAll({ where: { companyId: req.user.companyId } });
  res.json(rows.map(r => {
    const queue = queues.find(q => q.id === r.queueId);
    return { queueId: r.queueId, name: queue?.name ?? "Sem Fila", color: queue?.color ?? "#9E9E9E", total: Number(r.total) };
  }));
});

// Atendimentos por atendente
routes.get("/dashboard/ticketsUsers", isAuth, async (req, res) => {
  const { start, end } = range(req.query);
  const rows = await sequelize.query<any>(
    `SELECT u.id, u.name, u.online,
       COUNT(t.id) AS "totalAttendances",
       COUNT(t.id) FILTER (WHERE t.status = 'open') AS "openNow",
       COUNT(t.id) FILTER (WHERE t.status = 'closed') AS closed,
       AVG(r.rate) AS rating,
       AVG(EXTRACT(EPOCH FROM (tt."finishedAt" - tt."startedAt")) / 60) AS "avgServiceTime"
     FROM "Users" u
     LEFT JOIN "Tickets" t ON t."userId" = u.id AND t."updatedAt" BETWEEN :start AND :end
     LEFT JOIN "TicketTraking" tt ON tt."ticketId" = t.id AND tt."userId" = u.id
     LEFT JOIN "UserRatings" r ON r."ticketId" = t.id
     WHERE u."companyId" = :companyId
     GROUP BY u.id ORDER BY "totalAttendances" DESC`,
    { replacements: { companyId: req.user.companyId, start, end }, type: QueryTypes.SELECT }
  );
  res.json(rows.map((r: any) => ({
    ...r,
    totalAttendances: Number(r.totalAttendances),
    openNow: Number(r.openNow),
    closed: Number(r.closed),
    rating: r.rating ? Number(r.rating) : null,
    avgServiceTime: r.avgServiceTime ? Number(r.avgServiceTime) : null
  })));
});

// Painel em tempo real (/moments): tickets abertos/pendentes agrupados por atendente
routes.get("/dashboard/moments", isAuth, async (req, res) => {
  const tickets = await Ticket.findAll({
    where: { companyId: req.user.companyId, status: { [Op.in]: ["open", "pending"] } },
    include: ticketIncludes,
    order: [["updatedAt", "DESC"]]
  });
  res.json(tickets);
});

routes.get("/usersMoments", isAuth, async (req, res) => {
  const users = await User.findAll({
    where: { companyId: req.user.companyId },
    attributes: ["id", "name", "online", "profileImage"],
    order: [["name", "ASC"]]
  });
  res.json(users);
});

export default routes;
