import { Router } from "express";
import { Op } from "sequelize";
import isAuth, { isAdmin } from "../middleware/isAuth.js";
import { canSeeFlows, requirePlan } from "../middleware/permissions.js";
import AppError from "../errors/AppError.js";
import FlowCampaign from "../models/FlowCampaign.js";
import FlowBuilder from "../models/FlowBuilder.js";
import Whatsapp from "../models/Whatsapp.js";
import QueueIntegration from "../models/QueueIntegration.js";
import Prompt from "../models/Prompt.js";
import Queue from "../models/Queue.js";
import QueueOption from "../models/QueueOption.js";
import { emitToCompany } from "../libs/socket.js";
import { testIntegration } from "../services/IntegrationServices/IntegrationService.js";

// /flowcampaign (campanhas de frase), /queueIntegration e /prompt (Talk.Ai)
const routes = Router();

const INTEGRATION_TYPES = ["chatbot", "flowbuilder", "openai", "dialogflow", "n8n", "webhook", "typebot"];

const nullIfEmpty = (data: Record<string, any>, keys: string[]): Record<string, any> => {
  for (const k of keys) if (data[k] === "" || data[k] === undefined) data[k] = null;
  return data;
};

// ---------------- /flowcampaign ----------------
const findCampaign = async (id: number, companyId: number): Promise<FlowCampaign> => {
  const campaign = await FlowCampaign.findOne({ where: { id, companyId } });
  if (!campaign) throw new AppError("ERR_NOT_FOUND", 404);
  return campaign;
};

const validateCampaign = async (data: Record<string, any>, companyId: number): Promise<void> => {
  if (!String(data.name ?? "").trim() || !String(data.phrase ?? "").trim()) throw new AppError("ERR_FLOWCAMPAIGN_INVALID");
  if (!(await FlowBuilder.count({ where: { id: data.flowId, companyId } }))) throw new AppError("ERR_FLOW_NOT_FOUND", 404);
  if (!(await Whatsapp.count({ where: { id: data.whatsappId, companyId } }))) throw new AppError("ERR_NO_WAPP_FOUND", 404);
};

routes.get("/flowcampaign", isAuth, canSeeFlows, async (req, res) => {
  const flow = await FlowCampaign.findAll({
    where: { companyId: req.user.companyId },
    include: [
      { model: FlowBuilder, as: "flow", attributes: ["id", "name"] },
      { model: Whatsapp, as: "whatsapp", attributes: ["id", "name"] }
    ],
    order: [["id", "DESC"]]
  });
  res.json({ flow });
});

routes.get("/flowcampaign/:id", isAuth, canSeeFlows, async (req, res) => {
  res.json({ details: await findCampaign(Number(req.params.id), req.user.companyId) });
});

routes.post("/flowcampaign", isAuth, canSeeFlows, async (req, res) => {
  const { name, phrase, flowId, whatsappId, status = true } = req.body;
  await validateCampaign(req.body, req.user.companyId);
  const campaign = await FlowCampaign.create({
    name: String(name).trim(), phrase: String(phrase).trim(), flowId, whatsappId, status: Boolean(status), companyId: req.user.companyId
  });
  res.json(campaign);
});

// Atualizar: { id, name, phrase, flowId, whatsappId, status }
routes.put("/flowcampaign", isAuth, canSeeFlows, async (req, res) => {
  const campaign = await findCampaign(Number(req.body.id), req.user.companyId);
  const data = { ...campaign.toJSON(), ...req.body };
  await validateCampaign(data, req.user.companyId);
  await campaign.update({
    name: String(data.name).trim(), phrase: String(data.phrase).trim(), flowId: data.flowId, whatsappId: data.whatsappId,
    status: Boolean(data.status)
  });
  res.json(campaign);
});

routes.delete("/flowcampaign/:id", isAuth, canSeeFlows, async (req, res) => {
  const campaign = await findCampaign(Number(req.params.id), req.user.companyId);
  await campaign.destroy();
  res.json({ message: "Flow campaign deleted" });
});

// ---------------- /queueIntegration ----------------
const emitIntegration = (companyId: number, action: string, queueIntegration: unknown, integrationId?: number): void => {
  emitToCompany(companyId, `company-${companyId}-queueIntegration`, { action, queueIntegration, integrationId });
};

const findIntegration = async (id: number, companyId: number): Promise<QueueIntegration> => {
  const integration = await QueueIntegration.findOne({ where: { id, companyId } });
  if (!integration) throw new AppError("ERR_NO_INTEGRATION_FOUND", 404);
  return integration;
};

const integrationData = (body: Record<string, any>): Record<string, any> => {
  const data = { ...body };
  delete data.id;
  delete data.companyId;
  if (data.type !== undefined && !INTEGRATION_TYPES.includes(data.type)) throw new AppError("ERR_INTEGRATION_INVALID_TYPE");
  if (data.name !== undefined && !String(data.name).trim()) throw new AppError("ERR_INTEGRATION_NAME_REQUIRED");
  if (data.jsonContent && typeof data.jsonContent === "object") data.jsonContent = JSON.stringify(data.jsonContent);
  return nullIfEmpty(data, ["flowId", "promptId"]);
};

const integrationList = async (req: any, res: any): Promise<void> => {
  const searchParam = String(req.query.searchParam ?? "").trim();
  const where: Record<string, any> = { companyId: req.user.companyId };
  if (searchParam) where.name = { [Op.iLike]: `%${searchParam}%` };
  if (req.query.type) where.type = String(req.query.type);
  const queueIntegrations = await QueueIntegration.findAll({ where, order: [["name", "ASC"]] });
  res.json({ queueIntegrations, count: queueIntegrations.length, hasMore: false });
};

// Selects de fila/conexão/opção também listam integrações (sem exigir admin)
routes.get("/queueIntegration", isAuth, requirePlan("useIntegrations"), integrationList);

routes.get("/queueIntegration/:integrationId", isAuth, requirePlan("useIntegrations"), async (req, res) => {
  res.json(await findIntegration(Number(req.params.integrationId), req.user.companyId));
});

routes.post("/queueIntegration", isAuth, isAdmin, requirePlan("useIntegrations"), async (req, res) => {
  const data = integrationData(req.body);
  if (!data.type || !data.name) throw new AppError("ERR_INTEGRATION_NAME_REQUIRED");
  const integration = await QueueIntegration.create({ ...data, companyId: req.user.companyId });
  emitIntegration(req.user.companyId, "update", integration, integration.id);
  res.json(integration);
});

routes.post("/queueIntegration/testSession", isAuth, isAdmin, requirePlan("useIntegrations"), async (req, res) => {
  try {
    const result = await testIntegration(integrationData(req.body) as any, req.user.companyId);
    res.json({ ok: true, result });
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(`ERR_TEST_INTEGRATION: ${(err as Error).message}`);
  }
});

routes.put("/queueIntegration/:integrationId", isAuth, isAdmin, requirePlan("useIntegrations"), async (req, res) => {
  const integration = await findIntegration(Number(req.params.integrationId), req.user.companyId);
  await integration.update(integrationData(req.body));
  emitIntegration(req.user.companyId, "update", integration, integration.id);
  res.json(integration);
});

// "...será removida das filas e conexões vinculadas"
routes.delete("/queueIntegration/:integrationId", isAuth, isAdmin, requirePlan("useIntegrations"), async (req, res) => {
  const integration = await findIntegration(Number(req.params.integrationId), req.user.companyId);
  await Queue.update({ integrationId: null }, { where: { integrationId: integration.id } });
  await Whatsapp.update({ integrationId: null }, { where: { integrationId: integration.id } });
  await QueueOption.update({ integrationId: null }, { where: { integrationId: integration.id } });
  await integration.destroy();
  emitIntegration(req.user.companyId, "delete", null, integration.id);
  res.json({ message: "Integration deleted" });
});

// ---------------- /prompt (Talk.Ai) ----------------
const emitPrompt = (companyId: number, action: string, prompt: unknown, promptId?: number): void => {
  emitToCompany(companyId, `company-${companyId}-prompt`, { action, prompt, promptId });
};

const findPrompt = async (id: number, companyId: number): Promise<Prompt> => {
  const prompt = await Prompt.findOne({ where: { id, companyId }, include: [{ model: Queue, as: "queue", attributes: ["id", "name", "color"] }] });
  if (!prompt) throw new AppError("ERR_NO_PROMPT_FOUND", 404);
  return prompt;
};

const promptData = (body: Record<string, any>): Record<string, any> => {
  const data: Record<string, any> = {};
  for (const key of ["name", "prompt", "apiKey", "model", "maxTokens", "temperature", "maxMessages", "queueId", "voice", "voiceKey", "voiceRegion"]) {
    if (body[key] !== undefined) data[key] = body[key];
  }
  for (const key of ["maxTokens", "maxMessages"]) if (data[key] !== undefined) data[key] = Number(data[key]) || 0;
  if (data.temperature !== undefined) data.temperature = Number(data.temperature) || 0;
  return nullIfEmpty(data, data.queueId !== undefined ? ["queueId"] : []);
};

// A API Key nunca volta para o navegador completa
const maskPrompt = (prompt: Prompt): Record<string, unknown> => {
  const json = prompt.toJSON() as Record<string, any>;
  json.apiKey = json.apiKey ? `${String(json.apiKey).slice(0, 5)}...${String(json.apiKey).slice(-4)}` : "";
  return json;
};

routes.get("/prompt", isAuth, requirePlan("useOpenAi"), async (req, res) => {
  const prompts = await Prompt.findAll({
    where: { companyId: req.user.companyId },
    include: [{ model: Queue, as: "queue", attributes: ["id", "name", "color"] }],
    order: [["name", "ASC"]]
  });
  res.json({ prompts: prompts.map(maskPrompt), count: prompts.length, hasMore: false });
});

routes.get("/prompt/:promptId", isAuth, requirePlan("useOpenAi"), async (req, res) => {
  res.json(maskPrompt(await findPrompt(Number(req.params.promptId), req.user.companyId)));
});

routes.post("/prompt", isAuth, isAdmin, requirePlan("useOpenAi"), async (req, res) => {
  const data = promptData(req.body);
  if (!String(data.name ?? "").trim() || !String(data.prompt ?? "").trim() || !String(data.apiKey ?? "").trim()) {
    throw new AppError("ERR_PROMPT_INVALID");
  }
  const prompt = await Prompt.create({ ...data, companyId: req.user.companyId });
  const full = await findPrompt(prompt.id, req.user.companyId);
  emitPrompt(req.user.companyId, "update", maskPrompt(full), prompt.id);
  res.json(maskPrompt(full));
});

routes.put("/prompt/:promptId", isAuth, isAdmin, requirePlan("useOpenAi"), async (req, res) => {
  const prompt = await findPrompt(Number(req.params.promptId), req.user.companyId);
  const data = promptData(req.body);
  // Chave mascarada (sem alteração) mantém a atual
  if (!data.apiKey || String(data.apiKey).includes("...")) delete data.apiKey;
  await prompt.update(data);
  const full = await findPrompt(prompt.id, req.user.companyId);
  emitPrompt(req.user.companyId, "update", maskPrompt(full), prompt.id);
  res.json(maskPrompt(full));
});

routes.delete("/prompt/:promptId", isAuth, isAdmin, requirePlan("useOpenAi"), async (req, res) => {
  const prompt = await findPrompt(Number(req.params.promptId), req.user.companyId);
  await Queue.update({ promptId: null }, { where: { promptId: prompt.id } });
  await Whatsapp.update({ promptId: null }, { where: { promptId: prompt.id } });
  await QueueIntegration.update({ promptId: null }, { where: { promptId: prompt.id } });
  await prompt.destroy();
  emitPrompt(req.user.companyId, "delete", null, prompt.id);
  res.json({ message: "Prompt deleted" });
});

export default routes;
