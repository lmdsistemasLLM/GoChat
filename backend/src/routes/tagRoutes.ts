import { Router } from "express";
import { Op, fn, col } from "sequelize";
import isAuth from "../middleware/isAuth.js";
import AppError from "../errors/AppError.js";
import Tag from "../models/Tag.js";
import ContactTag from "../models/ContactTag.js";
import TicketTag from "../models/TicketTag.js";
import Ticket from "../models/Ticket.js";
import Setting from "../models/Setting.js";
import Whatsapp from "../models/Whatsapp.js";
import { ticketIncludes } from "../services/TicketServices/ShowTicketService.js";
import { emitToCompany } from "../libs/socket.js";
import { pagination } from "../helpers/Query.js";
import { getWbot, hasWbot } from "../libs/wbot.js";

const routes = Router();

// Evento com o nome exato do bundle: company{id}-tag
const emitTag = (companyId: number, action: string, tag: unknown, tagId?: number): void => {
  emitToCompany(companyId, `company${companyId}-tag`, { action, tag, tagId });
};

const findTag = async (id: number, companyId: number): Promise<Tag> => {
  const tag = await Tag.findOne({ where: { id, companyId } });
  if (!tag) throw new AppError("ERR_NO_TAG_FOUND", 404);
  return tag;
};

routes.get("/tags", isAuth, async (req, res) => {
  const { limit, offset } = pagination(req, Number(req.query.limit ?? 20));
  const search = String(req.query.searchParam ?? "").trim();
  const kanban = req.query.kanban !== undefined ? Number(req.query.kanban) : 0;
  const where = {
    companyId: req.user.companyId,
    kanban,
    ...(search ? { name: { [Op.iLike]: `%${search}%` } } : {})
  };
  const { count, rows } = await Tag.findAndCountAll({ where, limit, offset, order: [["laneOrder", "ASC"], ["name", "ASC"]] });
  const ids = rows.map(t => t.id);
  const contactCounts = await ContactTag.findAll({ where: { tagId: ids }, attributes: ["tagId", [fn("COUNT", col("contactId")), "total"]], group: ["tagId"], raw: true }) as any[];
  const ticketCounts = await TicketTag.findAll({ where: { tagId: ids }, attributes: ["tagId", [fn("COUNT", col("ticketId")), "total"]], group: ["tagId"], raw: true }) as any[];
  const tags = rows.map(t => ({
    ...t.toJSON(),
    contactsCount: Number(contactCounts.find(c => c.tagId === t.id)?.total ?? 0),
    ticketsCount: Number(ticketCounts.find(c => c.tagId === t.id)?.total ?? 0)
  }));
  res.json({ tags, count, hasMore: count > offset + rows.length });
});

routes.get("/tags/list", isAuth, async (req, res) => {
  const kanban = req.query.kanban !== undefined ? Number(req.query.kanban) : undefined;
  const tags = await Tag.findAll({
    where: { companyId: req.user.companyId, ...(kanban !== undefined ? { kanban } : {}) },
    order: [["laneOrder", "ASC"], ["name", "ASC"]]
  });
  res.json(tags);
});

// Lanes do Kanban com seus tickets
routes.get("/tag/kanban", isAuth, async (req, res) => {
  const lanes = await Tag.findAll({ where: { companyId: req.user.companyId, kanban: 1 }, order: [["laneOrder", "ASC"], ["id", "ASC"]] });
  res.json({ lista: lanes });
});

routes.get("/ticket/kanban", isAuth, async (req, res) => {
  const where: Record<string, unknown> = { companyId: req.user.companyId, status: { [Op.in]: ["open", "pending"] } };
  if (req.query.dateStart) where.updatedAt = { [Op.gte]: new Date(`${req.query.dateStart}T00:00:00`) };
  if (req.user.profile !== "admin") where.userId = req.user.id;
  const tickets = await Ticket.findAll({ where, include: ticketIncludes, order: [["updatedAt", "DESC"]], limit: 500 });
  res.json({ tickets });
});

routes.get("/company-kanban/lane-order", isAuth, async (req, res) => {
  const lanes = await Tag.findAll({ where: { companyId: req.user.companyId, kanban: 1 }, attributes: ["id", "laneOrder"], order: [["laneOrder", "ASC"]] });
  res.json(lanes.map(l => l.id));
});

routes.post("/company-kanban/lane-order", isAuth, async (req, res) => {
  const order: number[] = req.body.order ?? [];
  await Promise.all(order.map((id, index) => Tag.update({ laneOrder: index }, { where: { id, companyId: req.user.companyId } })));
  res.json({ ok: true });
});

routes.get("/tags/:tagId", isAuth, async (req, res) => {
  res.json(await findTag(Number(req.params.tagId), req.user.companyId));
});

routes.post("/tags", isAuth, async (req, res) => {
  if (!req.body.name) throw new AppError("ERR_TAG_INVALID");
  const tag = await Tag.create({ ...req.body, companyId: req.user.companyId });
  emitTag(req.user.companyId, "create", tag, tag.id);
  res.json(tag);
});

routes.put("/tags/:tagId", isAuth, async (req, res) => {
  const tag = await findTag(Number(req.params.tagId), req.user.companyId);
  const data = { ...req.body };
  delete data.companyId;
  await tag.update(data);
  emitTag(req.user.companyId, "update", tag, tag.id);
  res.json(tag);
});

routes.delete("/tags/:tagId", isAuth, async (req, res) => {
  const tag = await findTag(Number(req.params.tagId), req.user.companyId);
  await tag.destroy();
  emitTag(req.user.companyId, "delete", null, tag.id);
  res.json({ message: "Tag deleted" });
});

// Adiciona/remove tags de um contato em lote
routes.post("/tags/sync", isAuth, async (req, res) => {
  const { contactId, tags = [] } = req.body;
  const ids: number[] = tags.map((t: any) => Number(t?.id ?? t));
  await ContactTag.destroy({ where: { contactId } });
  await ContactTag.bulkCreate(ids.map(tagId => ({ contactId, tagId })));
  res.json({ ok: true });
});

// Importar Labels (etiquetas do WhatsApp Business)
routes.post("/tags/import-labels/:whatsappId", isAuth, async (req, res) => {
  const whatsapp = await Whatsapp.findOne({ where: { id: Number(req.params.whatsappId), companyId: req.user.companyId } });
  if (!whatsapp || !hasWbot(whatsapp.id)) throw new AppError("ERR_WAPP_NOT_INITIALIZED");
  const labels: any[] = (getWbot(whatsapp.id) as any).labels ?? [];
  let created = 0;
  for (const label of labels) {
    const [, isNew] = await Tag.findOrCreate({
      where: { name: label.name, companyId: req.user.companyId, kanban: 0 },
      defaults: { name: label.name, companyId: req.user.companyId, color: "#A4CCCC" }
    });
    if (isNew) created += 1;
  }
  res.json({ created });
});

export default routes;

export { Setting };
