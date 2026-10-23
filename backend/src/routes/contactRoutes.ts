import { Router } from "express";
import { Op, WhereOptions } from "sequelize";
import multer from "multer";
import * as XLSX from "xlsx";
import fs from "fs";
import isAuth, { isAdmin } from "../middleware/isAuth.js";
import uploadConfig from "../config/upload.js";
import AppError from "../errors/AppError.js";
import Contact from "../models/Contact.js";
import ContactCustomField from "../models/ContactCustomField.js";
import ContactWallet from "../models/ContactWallet.js";
import ContactTag from "../models/ContactTag.js";
import Tag from "../models/Tag.js";
import User from "../models/User.js";
import Queue from "../models/Queue.js";
import Whatsapp from "../models/Whatsapp.js";
import Ticket from "../models/Ticket.js";
import { emitToCompany } from "../libs/socket.js";
import { getWbot, hasWbot } from "../libs/wbot.js";
import { pagination, numberArray } from "../helpers/Query.js";

const routes = Router();
const upload = multer(uploadConfig);

const contactIncludes = [
  { model: ContactCustomField, as: "extraInfo" },
  { model: Tag, as: "tags", attributes: ["id", "name", "color"], through: { attributes: [] } },
  {
    model: ContactWallet,
    as: "contactWallets",
    include: [
      { model: User, as: "wallet", attributes: ["id", "name"] },
      { model: Queue, as: "queue", attributes: ["id", "name"] }
    ]
  },
  { model: Whatsapp, as: "whatsapp", attributes: ["id", "name"] }
];

const emitContact = (companyId: number, action: string, contact: unknown, contactId?: number): void => {
  emitToCompany(companyId, `company-${companyId}-contact`, { action, contact, contactId });
};

const normalizeNumber = (number: string): string => String(number ?? "").replace(/\D/g, "");

const findContact = async (id: number, companyId: number): Promise<Contact> => {
  const contact = await Contact.findOne({ where: { id, companyId }, include: contactIncludes });
  if (!contact) throw new AppError("ERR_NO_CONTACT_FOUND", 404);
  return contact;
};

const saveExtraInfo = async (contactId: number, extraInfo?: { name: string; value: string }[]): Promise<void> => {
  if (!Array.isArray(extraInfo)) return;
  await ContactCustomField.destroy({ where: { contactId } });
  await ContactCustomField.bulkCreate(extraInfo.filter(e => e.name).map(e => ({ contactId, name: e.name, value: e.value })));
};

const saveTags = async (contactId: number, tags?: unknown): Promise<void> => {
  if (tags === undefined) return;
  const ids = numberArray(Array.isArray(tags) ? tags.map((t: any) => t?.id ?? t) : tags);
  await ContactTag.destroy({ where: { contactId } });
  await ContactTag.bulkCreate(ids.map(tagId => ({ contactId, tagId })));
};

// Verifica no WhatsApp se o número existe (ERR_WAPP_INVALID_CONTACT)
const checkNumber = async (companyId: number, number: string): Promise<string | null> => {
  const whatsapp = await Whatsapp.findOne({ where: { companyId, status: "CONNECTED", channel: "whatsapp" } });
  if (!whatsapp || !hasWbot(whatsapp.id)) return null;
  const [result] = (await getWbot(whatsapp.id).onWhatsApp(number).catch(() => [])) ?? [];
  if (!result?.exists) throw new AppError("ERR_WAPP_INVALID_CONTACT");
  return result.jid;
};

routes.get("/contacts", isAuth, async (req, res) => {
  const { limit, offset } = pagination(req, 20);
  const search = String(req.query.searchParam ?? "").trim();
  const tagIds = numberArray(req.query.tagsIds ?? req.query["tagsIds[]"]);
  const and: WhereOptions[] = [{ companyId: req.user.companyId }];
  if (search) {
    and.push({
      [Op.or]: [
        { name: { [Op.iLike]: `%${search}%` } },
        { number: { [Op.like]: `%${normalizeNumber(search) || search}%` } },
        { email: { [Op.iLike]: `%${search}%` } }
      ]
    });
  }
  if (tagIds.length) {
    const tagged = await ContactTag.findAll({ where: { tagId: tagIds }, attributes: ["contactId"] });
    and.push({ id: tagged.map(t => t.contactId) });
  }
  if (req.query.isGroup !== "true") and.push({ isGroup: false });

  const { count, rows } = await Contact.findAndCountAll({
    where: { [Op.and]: and },
    include: contactIncludes,
    distinct: true,
    limit,
    offset,
    order: [["name", "ASC"]]
  });
  res.json({ contacts: rows, count, hasMore: count > offset + rows.length });
});

routes.get("/contacts/list", isAuth, async (req, res) => {
  const search = String(req.query.name ?? req.query.searchParam ?? "").trim();
  const contacts = await Contact.findAll({
    where: {
      companyId: req.user.companyId,
      ...(search ? { [Op.or]: [{ name: { [Op.iLike]: `%${search}%` } }, { number: { [Op.like]: `%${normalizeNumber(search) || search}%` } }] } : {})
    },
    attributes: ["id", "name", "number", "email", "profilePicUrl", "isGroup"],
    limit: 50,
    order: [["name", "ASC"]]
  });
  res.json(contacts);
});

// Carteiras
routes.get("/contacts/wallets", isAuth, async (req, res) => {
  const search = String(req.query.searchParam ?? "").trim();
  const userId = req.query.userId ? Number(req.query.userId) : undefined;
  const wallets = await ContactWallet.findAll({
    where: { companyId: req.user.companyId, ...(userId ? { walletId: userId } : {}) },
    include: [
      {
        model: Contact,
        as: "contact",
        attributes: ["id", "name", "number", "email", "profilePicUrl"],
        where: search ? { [Op.or]: [{ name: { [Op.iLike]: `%${search}%` } }, { number: { [Op.like]: `%${search}%` } }] } : undefined
      },
      { model: User, as: "wallet", attributes: ["id", "name"] },
      { model: Queue, as: "queue", attributes: ["id", "name", "color"] }
    ],
    order: [["updatedAt", "DESC"]]
  });
  res.json(wallets);
});

routes.get("/contacts/:contactId", isAuth, async (req, res) => {
  res.json(await findContact(Number(req.params.contactId), req.user.companyId));
});

routes.post("/contacts", isAuth, async (req, res) => {
  const { companyId } = req.user;
  const { name, email, extraInfo, tags, disableBot, acceptAudioMessage, birthday } = req.body;
  const number = normalizeNumber(req.body.number);
  if (!name || number.length < 8) throw new AppError("ERR_CHECK_NUMBER");
  if (await Contact.count({ where: { number, companyId } })) throw new AppError("ERR_DUPLICATED_CONTACT");

  const jid = await checkNumber(companyId, number);
  const contact = await Contact.create({
    name, number, email: email ?? "", companyId, remoteJid: jid ?? undefined,
    disableBot: Boolean(disableBot), acceptAudioMessage: acceptAudioMessage ?? true, birthday: birthday || null
  });
  await saveExtraInfo(contact.id, extraInfo);
  await saveTags(contact.id, tags);
  const full = await findContact(contact.id, companyId);
  emitContact(companyId, "create", full, contact.id);
  res.json(full);
});

routes.put("/contacts/:contactId", isAuth, async (req, res) => {
  const contact = await findContact(Number(req.params.contactId), req.user.companyId);
  const { name, email, extraInfo, tags, disableBot, acceptAudioMessage, birthday } = req.body;
  const number = req.body.number !== undefined ? normalizeNumber(req.body.number) : contact.number;
  if (number !== contact.number && (await Contact.count({ where: { number, companyId: req.user.companyId } }))) {
    throw new AppError("ERR_DUPLICATED_CONTACT");
  }
  await contact.update({
    name: name ?? contact.name,
    number,
    email: email ?? contact.email,
    disableBot: disableBot ?? contact.disableBot,
    acceptAudioMessage: acceptAudioMessage ?? contact.acceptAudioMessage,
    birthday: birthday === "" ? null : birthday ?? contact.birthday,
    ...(number !== contact.number ? { remoteJid: null } : {})
  });
  await saveExtraInfo(contact.id, extraInfo);
  await saveTags(contact.id, tags);
  const full = await findContact(contact.id, req.user.companyId);
  emitContact(req.user.companyId, "update", full, contact.id);
  res.json(full);
});

routes.delete("/contacts/all", isAuth, isAdmin, async (req, res) => {
  await Contact.destroy({ where: { companyId: req.user.companyId, isGroup: false } });
  emitContact(req.user.companyId, "reload", null);
  res.json({ message: "Contacts deleted" });
});

routes.post("/contacts/bulk-delete", isAuth, isAdmin, async (req, res) => {
  const ids = numberArray(req.body.contactIds);
  await Contact.destroy({ where: { companyId: req.user.companyId, id: ids } });
  emitContact(req.user.companyId, "reload", null);
  res.json({ deleted: ids.length });
});

routes.delete("/contacts/:contactId", isAuth, async (req, res) => {
  const contact = await findContact(Number(req.params.contactId), req.user.companyId);
  await contact.destroy();
  emitContact(req.user.companyId, "delete", null, contact.id);
  res.json({ message: "Contact deleted" });
});

// Bloquear / desbloquear
routes.put("/contacts/block/:contactId", isAuth, async (req, res) => {
  const contact = await findContact(Number(req.params.contactId), req.user.companyId);
  const active = req.body.active ?? !contact.active;
  const whatsapp = await Whatsapp.findOne({ where: { companyId: req.user.companyId, status: "CONNECTED", channel: "whatsapp" } });
  if (whatsapp && hasWbot(whatsapp.id) && contact.remoteJid) {
    await getWbot(whatsapp.id).updateBlockStatus(contact.remoteJid, active ? "unblock" : "block").catch(() => undefined);
  }
  await contact.update({ active });
  emitContact(req.user.companyId, "update", contact, contact.id);
  res.json(contact);
});

// Vincular carteira (contactModal.assignWallet)
routes.put("/contacts/wallet/:contactId", isAuth, async (req, res) => {
  const contact = await findContact(Number(req.params.contactId), req.user.companyId);
  const userId = Number(req.body.userId ?? req.body.wallets?.[0] ?? req.user.id);
  let queueId = req.body.queueId ? Number(req.body.queueId) : undefined;
  if (!queueId) {
    const user = await User.findByPk(userId, { include: ["queues"] });
    queueId = user?.queues?.[0]?.id;
    if (!queueId) throw new AppError("ERR_USER_HAS_NO_QUEUES");
  }
  await ContactWallet.destroy({ where: { contactId: contact.id } });
  await ContactWallet.create({ contactId: contact.id, walletId: userId, queueId, companyId: req.user.companyId });
  const full = await findContact(contact.id, req.user.companyId);
  emitContact(req.user.companyId, "update", full, contact.id);
  res.json(full);
});

routes.delete("/contacts/wallet/:contactId", isAuth, async (req, res) => {
  const contact = await findContact(Number(req.params.contactId), req.user.companyId);
  await ContactWallet.destroy({ where: { contactId: contact.id } });
  const full = await findContact(contact.id, req.user.companyId);
  emitContact(req.user.companyId, "update", full, contact.id);
  res.json(full);
});

// Importar planilha (colunas: nome / numero / email)
routes.post("/contacts/import", isAuth, upload.single("file"), async (req, res) => {
  if (!req.file) throw new AppError("ERR_NO_FILE");
  const workbook = XLSX.read(fs.readFileSync(req.file.path));
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[workbook.SheetNames[0]]);
  fs.unlinkSync(req.file.path);

  const field = (row: Record<string, unknown>, keys: string[]): string => {
    const key = Object.keys(row).find(k => keys.includes(k.toLowerCase().trim()));
    return key ? String(row[key] ?? "").trim() : "";
  };

  let created = 0;
  for (const row of rows) {
    const name = field(row, ["nome", "name"]);
    const number = normalizeNumber(field(row, ["numero", "número", "number", "telefone", "phone", "whatsapp"]));
    const email = field(row, ["email", "e-mail"]);
    if (!number || number.length < 8) continue;
    const [, wasCreated] = await Contact.findOrCreate({
      where: { number, companyId: req.user.companyId },
      defaults: { name: name || number, number, email, companyId: req.user.companyId }
    });
    if (wasCreated) created += 1;
  }
  emitToCompany(req.user.companyId, `company-${req.user.companyId}-importContacts`, { action: "finished", created, total: rows.length });
  emitContact(req.user.companyId, "reload", null);
  res.json({ created, total: rows.length });
});

// Importar contatos do aparelho (WhatsApp conectado padrão)
routes.post("/contacts/sync", isAuth, async (req, res) => {
  const whatsapp = await Whatsapp.findOne({ where: { companyId: req.user.companyId, isDefault: true } });
  if (!whatsapp || !hasWbot(whatsapp.id)) throw new AppError("ERR_WAPP_NOT_INITIALIZED");
  const wbot = getWbot(whatsapp.id);
  const groups = await wbot.groupFetchAllParticipating().catch(() => ({}));
  emitToCompany(req.user.companyId, `company-${req.user.companyId}-syncContacts`, { action: "progress", groups: Object.keys(groups).length });
  res.json({ message: "Sincronização iniciada" });
});

// Exportar contatos para Excel
routes.get("/contacts-export", isAuth, async (req, res) => {
  const contacts = await Contact.findAll({ where: { companyId: req.user.companyId, isGroup: false }, include: contactIncludes, order: [["name", "ASC"]] });
  const sheet = XLSX.utils.json_to_sheet(contacts.map(c => ({
    nome: c.name, numero: c.number, email: c.email, tags: (c.tags ?? []).map(t => t.name).join(", ")
  })));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Contatos");
  const buffer = XLSX.write(book, { type: "buffer", bookType: "xlsx" });
  res.setHeader("Content-Disposition", "attachment; filename=contatos.xlsx");
  res.type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet").send(buffer);
});

// Tags do contato
routes.get("/contactTags/:contactId", isAuth, async (req, res) => {
  const contact = await findContact(Number(req.params.contactId), req.user.companyId);
  res.json(contact.tags);
});

routes.delete("/tags-contacts/:tagId/:contactId", isAuth, async (req, res) => {
  const contact = await findContact(Number(req.params.contactId), req.user.companyId);
  await ContactTag.destroy({ where: { contactId: contact.id, tagId: Number(req.params.tagId) } });
  res.json({ message: "removed" });
});

// Conversas do contato (usado no drawer)
routes.get("/contacts/:contactId/tickets", isAuth, async (req, res) => {
  const contact = await findContact(Number(req.params.contactId), req.user.companyId);
  const tickets = await Ticket.findAll({ where: { contactId: contact.id }, order: [["updatedAt", "DESC"]], limit: 20 });
  res.json(tickets);
});

export default routes;
