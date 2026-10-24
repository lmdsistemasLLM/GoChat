import { Router, Request, Response, NextFunction } from "express";
import { Op, WhereOptions, literal } from "sequelize";
import multer from "multer";
import * as XLSX from "xlsx";
import fs from "fs";
import isAuth from "../middleware/isAuth.js";
import uploadConfig from "../config/upload.js";
import AppError from "../errors/AppError.js";
import Campaign from "../models/Campaign.js";
import CampaignShipping from "../models/CampaignShipping.js";
import CampaignSetting from "../models/CampaignSetting.js";
import ContactList from "../models/ContactList.js";
import ContactListItem from "../models/ContactListItem.js";
import Contact from "../models/Contact.js";
import ContactTag from "../models/ContactTag.js";
import Company from "../models/Company.js";
import Plan from "../models/Plan.js";
import User from "../models/User.js";
import Whatsapp from "../models/Whatsapp.js";
import { emitToCompany } from "../libs/socket.js";
import { pagination } from "../helpers/Query.js";
import {
  CAMPAIGN_STATUS, campaignStats, cancelCampaign, checkWhatsappNumber, deleteCampaignJobs, emitCampaign,
  getCampaignSettings, normalizeNumber, recurrencePreview, restartCampaign, showCampaign
} from "../services/CampaignServices/CampaignService.js";

const routes = Router();
const upload = multer(uploadConfig);

// Recurso do plano (useCampaigns) + permissão do usuário (admin ou "Ver campanhas")
const canUseCampaigns = async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
  if (req.user.super) return next();
  const company = await Company.findByPk(req.user.companyId, { include: [{ model: Plan, as: "plan" }] });
  if (company?.plan && company.plan.useCampaigns === false) throw new AppError("ERR_NO_PERMISSION", 403);
  if (req.user.profile !== "admin") {
    const user = await User.findByPk(req.user.id, { attributes: ["id", "showCampaign"] });
    if (user?.showCampaign !== "enabled") throw new AppError("ERR_NO_PERMISSION", 403);
  }
  next();
};

const guard = [isAuth, canUseCampaigns];

const emitList = (companyId: number, action: string, record: unknown, id?: number): void => {
  emitToCompany(companyId, `company-${companyId}-ContactList`, { action, record, id });
};
const emitItem = (companyId: number, action: string, record: unknown, id?: number): void => {
  emitToCompany(companyId, `company-${companyId}-ContactListItem`, { action, record, id });
};

// ======================= /campaign-settings =======================
routes.get("/campaign-settings", ...guard, async (req, res) => {
  const settings = await getCampaignSettings(req.user.companyId);
  // Formato do original: lista de { key, value }
  res.json(Object.entries(settings).map(([key, value]) => ({ key, value: key === "variables" ? JSON.stringify(value) : value })));
});

routes.post("/campaign-settings", ...guard, async (req, res) => {
  const companyId = req.user.companyId;
  const input = (req.body?.settings ?? req.body ?? {}) as Record<string, unknown>;
  const allowed = ["messageInterval", "longerIntervalAfter", "greaterInterval", "variables"];
  for (const key of allowed) {
    if (input[key] === undefined) continue;
    let value: string;
    if (key === "variables") {
      const list = typeof input[key] === "string" ? JSON.parse(String(input[key]) || "[]") : input[key];
      if (!Array.isArray(list)) throw new AppError("ERR_CAMPAIGN_SETTINGS_INVALID");
      value = JSON.stringify(list.filter(v => v?.key).map(v => ({ key: String(v.key).replace(/[{}\s]/g, ""), value: String(v.value ?? "") })));
    } else {
      const n = Number(input[key]);
      if (!Number.isFinite(n) || n < 0) throw new AppError("ERR_CAMPAIGN_SETTINGS_INVALID");
      value = String(Math.floor(n));
    }
    const [row, created] = await CampaignSetting.findOrCreate({ where: { key, companyId }, defaults: { key, value, companyId } });
    if (!created) await row.update({ value });
  }
  const settings = await getCampaignSettings(companyId);
  emitToCompany(companyId, `company-${companyId}-campaignSettings`, { action: "update", settings });
  res.json(settings);
});

// ======================= /contact-lists =======================
const listWithCount = {
  include: [[literal('(SELECT COUNT(*) FROM "ContactListItems" i WHERE i."contactListId" = "ContactList"."id")::int'), "contactsCount"]] as [ReturnType<typeof literal>, string][]
};

const findList = async (id: number, companyId: number): Promise<ContactList> => {
  const list = await ContactList.findOne({ where: { id, companyId }, attributes: { include: listWithCount.include } });
  if (!list) throw new AppError("ERR_NO_CONTACTLIST_FOUND", 404);
  return list;
};

routes.get("/contact-lists", ...guard, async (req, res) => {
  const { limit, offset } = pagination(req, 20);
  const search = String(req.query.searchParam ?? "").trim();
  const where: WhereOptions = { companyId: req.user.companyId, ...(search ? { name: { [Op.iLike]: `%${search}%` } } : {}) };
  const { rows, count } = await ContactList.findAndCountAll({
    where, attributes: { include: listWithCount.include }, order: [["name", "ASC"]], limit, offset
  });
  res.json({ records: rows, count, hasMore: count > offset + rows.length });
});

routes.get("/contact-lists/list", ...guard, async (req, res) => {
  const lists = await ContactList.findAll({
    where: { companyId: req.user.companyId }, attributes: { include: listWithCount.include }, order: [["name", "ASC"]]
  });
  res.json(lists);
});

routes.get("/contact-lists/:id", ...guard, async (req, res) => {
  res.json(await findList(Number(req.params.id), req.user.companyId));
});

routes.post("/contact-lists", ...guard, async (req, res) => {
  const name = String(req.body?.name ?? "").trim();
  if (!name) throw new AppError("ERR_CONTACTLIST_INVALID_NAME");
  const list = await ContactList.create({ name, companyId: req.user.companyId });
  const full = await findList(list.id, req.user.companyId);
  emitList(req.user.companyId, "create", full, list.id);
  res.json(full);
});

// "Contatos salvos": cria a lista a partir dos contatos da empresa (opcionalmente por tags)
routes.post("/contact-lists/from-contacts", ...guard, async (req, res) => {
  const companyId = req.user.companyId;
  const name = String(req.body?.name ?? "").trim() || `Contatos salvos ${new Date().toLocaleDateString("pt-BR")}`;
  const tagIds = (Array.isArray(req.body?.tagIds) ? req.body.tagIds : []).map(Number).filter(Boolean);
  const contactIds = (Array.isArray(req.body?.contactIds) ? req.body.contactIds : []).map(Number).filter(Boolean);

  const where: WhereOptions = { companyId, isGroup: false, active: true };
  if (contactIds.length) Object.assign(where, { id: { [Op.in]: contactIds } });
  if (tagIds.length) {
    const links = await ContactTag.findAll({ where: { tagId: { [Op.in]: tagIds } } });
    const ids = links.map(l => l.contactId).filter(id => !contactIds.length || contactIds.includes(id));
    Object.assign(where, { id: { [Op.in]: ids } });
  }
  const contacts = await Contact.findAll({ where, order: [["name", "ASC"]] });

  const list = await ContactList.create({ name, companyId });
  const seen = new Set<string>();
  const items = contacts
    .map(c => ({ name: c.name, number: normalizeNumber(c.number), email: c.email ?? "", contactListId: list.id, companyId, isWhatsappValid: true }))
    .filter(i => i.number && !seen.has(i.number) && seen.add(i.number));
  if (items.length) await ContactListItem.bulkCreate(items);

  const full = await findList(list.id, companyId);
  emitList(companyId, "create", full, list.id);
  res.json(full);
});

routes.put("/contact-lists/:id", ...guard, async (req, res) => {
  const list = await findList(Number(req.params.id), req.user.companyId);
  const name = String(req.body?.name ?? "").trim();
  if (!name) throw new AppError("ERR_CONTACTLIST_INVALID_NAME");
  await list.update({ name });
  const full = await findList(list.id, req.user.companyId);
  emitList(req.user.companyId, "update", full, list.id);
  res.json(full);
});

routes.delete("/contact-lists/:id", ...guard, async (req, res) => {
  const list = await findList(Number(req.params.id), req.user.companyId);
  await ContactListItem.destroy({ where: { contactListId: list.id } });
  await list.destroy();
  emitList(req.user.companyId, "delete", null, list.id);
  res.json({ message: "Contact list deleted" });
});

// Importar planilha (colunas nome / numero / email) — contactListItems.buttons.import
routes.post("/contact-lists/:id/upload", ...guard, upload.single("file"), async (req, res) => {
  const companyId = req.user.companyId;
  const list = await findList(Number(req.params.id), companyId);
  if (!req.file) throw new AppError("ERR_NO_FILE");
  let rows: Record<string, unknown>[] = [];
  try {
    const workbook = XLSX.read(fs.readFileSync(req.file.path));
    rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[workbook.SheetNames[0]]);
  } finally {
    fs.unlink(req.file.path, () => undefined);
  }

  const field = (row: Record<string, unknown>, keys: string[]): string => {
    const key = Object.keys(row).find(k => keys.includes(k.toLowerCase().trim()));
    return key ? String(row[key] ?? "").trim() : "";
  };

  let created = 0;
  for (const row of rows) {
    const number = normalizeNumber(field(row, ["numero", "número", "number", "telefone", "phone", "whatsapp", "celular"]));
    if (!number || number.length < 8) continue;
    const name = field(row, ["nome", "name"]) || number;
    const email = field(row, ["email", "e-mail"]);
    const isWhatsappValid = await checkWhatsappNumber(companyId, number);
    const [item, wasCreated] = await ContactListItem.findOrCreate({
      where: { number, contactListId: list.id },
      defaults: { name, number, email, contactListId: list.id, companyId, isWhatsappValid }
    });
    if (wasCreated) created += 1;
    else await item.update({ name, email, isWhatsappValid });
  }
  emitItem(companyId, "reload", null);
  emitList(companyId, "update", await findList(list.id, companyId), list.id);
  res.json({ created, total: rows.length });
});

// ======================= /contact-list-items =======================
const findItem = async (id: number, companyId: number): Promise<ContactListItem> => {
  const item = await ContactListItem.findOne({ where: { id, companyId } });
  if (!item) throw new AppError("ERR_NO_CONTACTLISTITEM_FOUND", 404);
  return item;
};

routes.get("/contact-list-items", ...guard, async (req, res) => {
  const { limit, offset } = pagination(req, 20);
  const search = String(req.query.searchParam ?? "").trim();
  const where: WhereOptions = { companyId: req.user.companyId, contactListId: Number(req.query.contactListId) || 0 };
  if (search) {
    Object.assign(where, {
      [Op.or]: [
        { name: { [Op.iLike]: `%${search}%` } },
        { number: { [Op.like]: `%${normalizeNumber(search) || search}%` } },
        { email: { [Op.iLike]: `%${search}%` } }
      ]
    });
  }
  const { rows, count } = await ContactListItem.findAndCountAll({ where, order: [["name", "ASC"]], limit, offset });
  res.json({ contacts: rows, count, hasMore: count > offset + rows.length });
});

routes.get("/contact-list-items/:id", ...guard, async (req, res) => {
  res.json(await findItem(Number(req.params.id), req.user.companyId));
});

const itemData = async (body: Record<string, unknown>, companyId: number) => {
  const number = normalizeNumber(body.number);
  if (!number || number.length < 8) throw new AppError("ERR_CHECK_NUMBER");
  return {
    name: String(body.name ?? "").trim() || number,
    number,
    email: String(body.email ?? "").trim(),
    isWhatsappValid: await checkWhatsappNumber(companyId, number)
  };
};

routes.post("/contact-list-items", ...guard, async (req, res) => {
  const companyId = req.user.companyId;
  const list = await findList(Number(req.body?.contactListId), companyId);
  const data = await itemData(req.body ?? {}, companyId);
  if (await ContactListItem.findOne({ where: { number: data.number, contactListId: list.id } })) {
    throw new AppError("ERR_DUPLICATED_CONTACT");
  }
  const item = await ContactListItem.create({ ...data, contactListId: list.id, companyId });
  emitItem(companyId, "create", item, item.id);
  res.json(item);
});

routes.put("/contact-list-items/:id", ...guard, async (req, res) => {
  const companyId = req.user.companyId;
  const item = await findItem(Number(req.params.id), companyId);
  const data = await itemData({ ...item.toJSON(), ...req.body }, companyId);
  const dup = await ContactListItem.findOne({ where: { number: data.number, contactListId: item.contactListId, id: { [Op.ne]: item.id } } });
  if (dup) throw new AppError("ERR_DUPLICATED_CONTACT");
  await item.update(data);
  emitItem(companyId, "update", item, item.id);
  res.json(item);
});

routes.delete("/contact-list-items/:id", ...guard, async (req, res) => {
  const item = await findItem(Number(req.params.id), req.user.companyId);
  await item.destroy();
  emitItem(req.user.companyId, "delete", null, item.id);
  res.json({ message: "Contact deleted" });
});

// ======================= /campaigns =======================
const findCampaign = async (id: number, companyId: number): Promise<Campaign> => {
  const campaign = await showCampaign(id, companyId);
  if (!campaign) throw new AppError("ERR_NO_CAMPAIGN_FOUND", 404);
  return campaign;
};

const campaignFields = [
  "name", "message1", "message2", "message3", "message4", "message5",
  "confirmationMessage1", "confirmationMessage2", "confirmationMessage3", "confirmationMessage4", "confirmationMessage5",
  "confirmation", "scheduledAt", "contactListId", "tagListId", "whatsappId", "queueId", "openTicket", "statusTicket",
  "isRecurring", "recurrenceType", "recurrenceInterval", "recurrenceEndDate", "maxExecutions", "nonBusinessDays", "fileListId"
];
const nullable = ["scheduledAt", "contactListId", "tagListId", "whatsappId", "queueId", "recurrenceEndDate", "recurrenceType", "fileListId"];

const campaignData = async (body: Record<string, unknown>, companyId: number): Promise<Record<string, unknown>> => {
  const data: Record<string, unknown> = {};
  for (const f of campaignFields) {
    if (body[f] === undefined) continue;
    data[f] = nullable.includes(f) && (body[f] === "" || body[f] === null) ? null : body[f];
  }
  if (data.name !== undefined && !String(data.name).trim()) throw new AppError("ERR_CAMPAIGN_INVALID_NAME");
  if (data.contactListId) await findList(Number(data.contactListId), companyId);
  if (data.whatsappId && !(await Whatsapp.findOne({ where: { id: Number(data.whatsappId), companyId } }))) {
    throw new AppError("ERR_NO_WAPP_FOUND", 404);
  }
  if (data.isRecurring === false || data.isRecurring === "false") {
    Object.assign(data, { isRecurring: false, nextScheduledAt: null });
  }
  return data;
};

// Status derivado: com agendamento → Programada; sem → Inativa
const validateAndStatus = (campaign: Campaign | Record<string, unknown>): string => {
  const c = campaign as Record<string, unknown>;
  const hasMessage = [1, 2, 3, 4, 5].some(i => String(c[`message${i}`] ?? "").trim());
  if (!hasMessage) throw new AppError("ERR_CAMPAIGN_NO_MESSAGE");
  if (!c.contactListId && !c.tagListId) throw new AppError("ERR_CAMPAIGN_NO_AUDIENCE");
  if (c.isRecurring && !c.recurrenceType) throw new AppError("ERR_CAMPAIGN_RECURRENCE_INVALID");
  return c.scheduledAt ? CAMPAIGN_STATUS.scheduled : CAMPAIGN_STATUS.inactive;
};

routes.get("/campaigns", ...guard, async (req, res) => {
  const { limit, offset } = pagination(req, 20);
  const search = String(req.query.searchParam ?? "").trim();
  const where: WhereOptions = { companyId: req.user.companyId };
  if (search) Object.assign(where, { name: { [Op.iLike]: `%${search}%` } });
  if (req.query.status) Object.assign(where, { status: String(req.query.status) });
  if (req.query.isRecurring === "true" || req.query.isRecurring === "false") {
    Object.assign(where, { isRecurring: req.query.isRecurring === "true" });
  }
  const { rows, count } = await Campaign.findAndCountAll({
    where,
    include: [
      { model: ContactList, as: "contactList", attributes: ["id", "name"] },
      { model: Whatsapp, as: "whatsapp", attributes: ["id", "name", "channel"] }
    ],
    order: [["createdAt", "DESC"]],
    limit,
    offset,
    distinct: true
  });
  res.json({ records: rows, count, hasMore: count > offset + rows.length });
});

routes.get("/campaigns/:id", ...guard, async (req, res) => {
  res.json(await findCampaign(Number(req.params.id), req.user.companyId));
});

routes.post("/campaigns", ...guard, async (req, res) => {
  const companyId = req.user.companyId;
  const data = await campaignData(req.body ?? {}, companyId);
  if (!data.name) throw new AppError("ERR_CAMPAIGN_INVALID_NAME");
  const status = validateAndStatus(data);
  const campaign = await Campaign.create({
    ...data, status, companyId, userId: req.user.id, executionCount: 0,
    nextScheduledAt: data.isRecurring ? data.scheduledAt ?? null : null
  });
  const full = await findCampaign(campaign.id, companyId);
  emitCampaign(companyId, "create", full, campaign.id);
  res.json(full);
});

routes.put("/campaigns/:id", ...guard, async (req, res) => {
  const companyId = req.user.companyId;
  const campaign = await findCampaign(Number(req.params.id), companyId);
  // Em andamento / finalizada: "Apenas Visualização" (cancelar antes de editar)
  if (![CAMPAIGN_STATUS.inactive, CAMPAIGN_STATUS.scheduled, CAMPAIGN_STATUS.cancelled].includes(campaign.status as never)) {
    throw new AppError("ERR_CAMPAIGN_READONLY");
  }
  const data = await campaignData(req.body ?? {}, companyId);
  const merged = { ...campaign.toJSON(), ...data } as Record<string, unknown>;
  const status = campaign.status === CAMPAIGN_STATUS.cancelled ? CAMPAIGN_STATUS.cancelled : validateAndStatus(merged);
  if (campaign.status === CAMPAIGN_STATUS.cancelled) validateAndStatus(merged);
  await campaign.update({ ...data, status, nextScheduledAt: merged.isRecurring ? merged.scheduledAt ?? null : null });
  const full = await findCampaign(campaign.id, companyId);
  emitCampaign(companyId, "update", full, campaign.id);
  res.json(full);
});

routes.delete("/campaigns/:id", ...guard, async (req, res) => {
  const companyId = req.user.companyId;
  const campaign = await findCampaign(Number(req.params.id), companyId);
  await deleteCampaignJobs(campaign.id);
  await CampaignShipping.destroy({ where: { campaignId: campaign.id } });
  await campaign.destroy();
  emitCampaign(companyId, "delete", null, campaign.id);
  res.json({ message: "Campaign deleted" });
});

routes.post("/campaigns/:id/cancel", ...guard, async (req, res) => {
  const companyId = req.user.companyId;
  const campaign = await findCampaign(Number(req.params.id), companyId);
  await cancelCampaign(campaign);
  const full = await findCampaign(campaign.id, companyId);
  emitCampaign(companyId, "update", full, campaign.id);
  res.json(full);
});

routes.post("/campaigns/:id/restart", ...guard, async (req, res) => {
  const companyId = req.user.companyId;
  const campaign = await findCampaign(Number(req.params.id), companyId);
  validateAndStatus(campaign.toJSON());
  await restartCampaign(campaign);
  const full = await findCampaign(campaign.id, companyId);
  emitCampaign(companyId, "update", full, campaign.id);
  res.json(full);
});

routes.post("/campaigns/:id/stop-recurrence", ...guard, async (req, res) => {
  const companyId = req.user.companyId;
  const campaign = await findCampaign(Number(req.params.id), companyId);
  const changes: Record<string, unknown> = { isRecurring: false, nextScheduledAt: null };
  // Já executou ao menos uma vez e estava aguardando a próxima: encerra
  if (campaign.status === CAMPAIGN_STATUS.scheduled && campaign.executionCount > 0) {
    Object.assign(changes, { status: CAMPAIGN_STATUS.finished });
  }
  await campaign.update(changes);
  const full = await findCampaign(campaign.id, companyId);
  emitCampaign(companyId, "update", full, campaign.id);
  res.json(full);
});

routes.get("/campaigns/:id/recurrence-preview", ...guard, async (req, res) => {
  const campaign = await findCampaign(Number(req.params.id), req.user.companyId);
  const count = Math.min(20, Math.max(1, Number(req.query.count ?? 5)));
  res.json({ dates: recurrencePreview(campaign, count) });
});

routes.get("/campaigns/:id/stats", ...guard, async (req, res) => {
  const campaign = await findCampaign(Number(req.params.id), req.user.companyId);
  res.json(await campaignStats(campaign));
});

routes.get("/campaigns/:id/shipping", ...guard, async (req, res) => {
  const campaign = await findCampaign(Number(req.params.id), req.user.companyId);
  const { limit, offset } = pagination(req, Math.min(100, Number(req.query.limit ?? 20)));
  const where: WhereOptions = { campaignId: campaign.id };
  switch (String(req.query.status ?? "")) {
    case "delivered": Object.assign(where, { deliveredAt: { [Op.ne]: null } }); break;
    case "failed": Object.assign(where, { failedAt: { [Op.ne]: null } }); break;
    case "confirmed": Object.assign(where, { confirmedAt: { [Op.ne]: null } }); break;
    case "pending": Object.assign(where, { deliveredAt: null, confirmationRequestedAt: null, failedAt: null }); break;
    default: break;
  }
  const { rows, count } = await CampaignShipping.findAndCountAll({
    where,
    include: [
      { model: Contact, as: "contact", attributes: ["id", "name", "number"] },
      { model: ContactListItem, as: "contactListItem", attributes: ["id", "name", "number", "email"] }
    ],
    order: [["id", "ASC"]],
    limit,
    offset
  });
  res.json({ records: rows, count, hasMore: count > offset + rows.length });
});

routes.post("/campaigns/:id/media-upload", ...guard, upload.single("file"), async (req, res) => {
  const campaign = await findCampaign(Number(req.params.id), req.user.companyId);
  if (!req.file) throw new AppError("ERR_NO_FILE");
  await campaign.update({ mediaPath: req.file.filename, mediaName: Buffer.from(req.file.originalname, "latin1").toString("utf8") });
  emitCampaign(req.user.companyId, "update", campaign, campaign.id);
  res.json(campaign);
});

routes.delete("/campaigns/:id/media-upload", ...guard, async (req, res) => {
  const campaign = await findCampaign(Number(req.params.id), req.user.companyId);
  await campaign.update({ mediaPath: null, mediaName: null });
  emitCampaign(req.user.companyId, "update", campaign, campaign.id);
  res.json(campaign);
});

export default routes;
