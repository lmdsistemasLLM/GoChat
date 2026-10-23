import { Router } from "express";
import { UniqueConstraintError } from "sequelize";
import isAuth, { isAdmin } from "../middleware/isAuth.js";
import AppError from "../errors/AppError.js";
import Queue from "../models/Queue.js";
import QueueOption from "../models/QueueOption.js";
import Company from "../models/Company.js";
import Plan from "../models/Plan.js";
import Ticket from "../models/Ticket.js";
import { emitToCompany } from "../libs/socket.js";
import { DEFAULT_SCHEDULES } from "../helpers/Schedules.js";

const routes = Router();

const emitQueue = (companyId: number, action: string, queue: unknown, queueId?: number): void => {
  emitToCompany(companyId, `company-${companyId}-queue`, { action, queue, queueId });
};

const findQueue = async (id: number, companyId: number): Promise<Queue> => {
  const queue = await Queue.findOne({ where: { id, companyId } });
  if (!queue) throw new AppError("ERR_QUEUE_NOT_FOUND", 404);
  return queue;
};

const saveQueue = async (fn: () => Promise<Queue>): Promise<Queue> => {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw new AppError("ERR_QUEUE_COLOR_ALREADY_EXISTS");
    throw err;
  }
};

routes.get("/queue", isAuth, async (req, res) => {
  const queues = await Queue.findAll({ where: { companyId: req.user.companyId }, order: [["orderQueue", "ASC"], ["name", "ASC"]] });
  res.json(queues);
});

routes.get("/queue/:queueId", isAuth, async (req, res) => {
  const queue = await findQueue(Number(req.params.queueId), req.user.companyId);
  const json = queue.toJSON() as Record<string, unknown>;
  if (!json.schedules || (json.schedules as unknown[]).length === 0) json.schedules = DEFAULT_SCHEDULES;
  res.json(json);
});

routes.post("/queue", isAuth, isAdmin, async (req, res) => {
  const { companyId } = req.user;
  const company = await Company.findByPk(companyId, { include: [{ model: Plan, as: "plan" }] });
  if (company?.plan && (await Queue.count({ where: { companyId } })) >= company.plan.queues) {
    throw new AppError("ERR_QUEUE_LIMIT");
  }
  if (!req.body.name || !req.body.color) throw new AppError("ERR_QUEUE_INVALID");
  const queue = await saveQueue(() => Queue.create({ ...req.body, companyId }));
  emitQueue(companyId, "update", queue, queue.id);
  res.json(queue);
});

routes.put("/queue/:queueId", isAuth, isAdmin, async (req, res) => {
  const queue = await findQueue(Number(req.params.queueId), req.user.companyId);
  const data = { ...req.body };
  delete data.companyId;
  await saveQueue(() => queue.update(data));
  emitQueue(req.user.companyId, "update", queue, queue.id);
  res.json(queue);
});

// "Os atendimentos dessa fila continuarão existindo, mas não terão mais nenhuma fila atribuída"
routes.delete("/queue/:queueId", isAuth, isAdmin, async (req, res) => {
  const queue = await findQueue(Number(req.params.queueId), req.user.companyId);
  await Ticket.update({ queueId: null }, { where: { queueId: queue.id } });
  await QueueOption.destroy({ where: { queueId: queue.id } });
  await queue.destroy();
  emitQueue(req.user.companyId, "delete", null, queue.id);
  res.json({ message: "Queue deleted" });
});

// ---- Opções do chatbot (árvore por fila) ----
routes.get("/queue-options", isAuth, async (req, res) => {
  const queueId = Number(req.query.queueId);
  const parentId = req.query.parentId ? Number(req.query.parentId) : null;
  await findQueue(queueId, req.user.companyId);
  const options = await QueueOption.findAll({ where: { queueId, parentId }, order: [["option", "ASC"]] });
  res.json(options);
});

routes.get("/chatbot/:optionId", isAuth, async (req, res) => {
  const option = await QueueOption.findByPk(Number(req.params.optionId), { include: [{ model: QueueOption, as: "children" }] });
  if (!option) throw new AppError("ERR_NO_OPTION_FOUND", 404);
  await findQueue(option.queueId, req.user.companyId);
  res.json(option);
});

routes.post("/chatbot", isAuth, isAdmin, async (req, res) => {
  const { queueId, parentId = null } = req.body;
  await findQueue(Number(queueId), req.user.companyId);
  const siblings = await QueueOption.count({ where: { queueId, parentId } });
  const option = await QueueOption.create({
    ...req.body,
    title: req.body.title || "Nova opção",
    option: req.body.option ?? String(siblings + 1)
  });
  res.json(option);
});

routes.put("/chatbot/:optionId", isAuth, isAdmin, async (req, res) => {
  const option = await QueueOption.findByPk(Number(req.params.optionId));
  if (!option) throw new AppError("ERR_NO_OPTION_FOUND", 404);
  await findQueue(option.queueId, req.user.companyId);
  const data = { ...req.body };
  delete data.queueId;
  await option.update(data);
  res.json(option);
});

routes.delete("/chatbot/:optionId", isAuth, isAdmin, async (req, res) => {
  const option = await QueueOption.findByPk(Number(req.params.optionId));
  if (!option) throw new AppError("ERR_NO_OPTION_FOUND", 404);
  await findQueue(option.queueId, req.user.companyId);
  // Remove a subárvore
  const removeTree = async (id: number): Promise<void> => {
    const children = await QueueOption.findAll({ where: { parentId: id } });
    for (const child of children) await removeTree(child.id);
    await QueueOption.destroy({ where: { id } });
  };
  await removeTree(option.id);
  res.json({ message: "Option deleted" });
});

export default routes;
