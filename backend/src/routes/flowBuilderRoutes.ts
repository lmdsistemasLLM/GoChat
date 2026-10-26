import { Router } from "express";
import multer from "multer";
import isAuth from "../middleware/isAuth.js";
import { canSeeFlows } from "../middleware/permissions.js";
import AppError from "../errors/AppError.js";
import uploadConfig from "../config/upload.js";
import FlowBuilder, { FlowEdge, FlowNode } from "../models/FlowBuilder.js";
import FlowCampaign from "../models/FlowCampaign.js";
import Whatsapp from "../models/Whatsapp.js";
import QueueIntegration from "../models/QueueIntegration.js";
import ShowTicketService from "../services/TicketServices/ShowTicketService.js";
import { startFlow } from "../services/FlowBuilderServices/FlowExecutor.js";

const routes = Router();
const upload = multer(uploadConfig);
const memoryUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

const NODE_TYPES = [
  "start", "message", "menu", "interval", "img", "audio", "video", "randomizer", "singleBlock", "ticket",
  "attendant", "tag", "removeTag", "typebot", "openai", "question", "condition", "webhook"
];

const emptyFlow = (): { nodes: FlowNode[]; connections: FlowEdge[] } => ({
  nodes: [{ id: "1", type: "start", position: { x: 250, y: 100 }, data: { label: "Inicio do fluxo" } }],
  connections: []
});

const findFlow = async (id: number, companyId: number): Promise<FlowBuilder> => {
  const flow = await FlowBuilder.findOne({ where: { id, companyId } });
  if (!flow) throw new AppError("ERR_FLOW_NOT_FOUND", 404);
  return flow;
};

// Normaliza nós/arestas vindos do editor (React Flow) ou de um JSON importado
const sanitizeFlow = (nodes: unknown, connections: unknown): { nodes: FlowNode[]; connections: FlowEdge[] } => {
  if (!Array.isArray(nodes) || !Array.isArray(connections)) throw new AppError("ERR_FLOW_INVALID");
  const cleanNodes = nodes
    .filter((n: any) => n && typeof n.id === "string" && NODE_TYPES.includes(n.type))
    .map((n: any) => ({
      id: n.id, type: n.type, position: { x: Number(n.position?.x) || 0, y: Number(n.position?.y) || 0 }, data: n.data ?? {}
    }));
  if (!cleanNodes.some(n => n.type === "start")) throw new AppError("ERR_FLOW_WITHOUT_START");
  const ids = new Set(cleanNodes.map(n => n.id));
  const cleanEdges = connections
    .filter((e: any) => e && ids.has(e.source) && ids.has(e.target))
    .map((e: any) => ({
      id: String(e.id ?? `e${e.source}-${e.target}-${e.sourceHandle ?? ""}`), source: e.source, target: e.target,
      sourceHandle: e.sourceHandle ?? null, targetHandle: e.targetHandle ?? null
    }));
  return { nodes: cleanNodes, connections: cleanEdges };
};

routes.get("/flowbuilder", isAuth, canSeeFlows, async (req, res) => {
  const flows = await FlowBuilder.findAll({
    where: { companyId: req.user.companyId },
    attributes: ["id", "name", "active", "userId", "createdAt", "updatedAt", "flow"],
    order: [["updatedAt", "DESC"]]
  });
  res.json({
    flows: flows.map(f => {
      const { flow, ...rest } = f.toJSON() as any;
      return { ...rest, nodesCount: flow?.nodes?.length ?? 0 };
    })
  });
});

routes.post("/flowbuilder", isAuth, canSeeFlows, async (req, res) => {
  const name = String(req.body.name ?? "").trim();
  if (!name) throw new AppError("ERR_FLOW_NAME_REQUIRED");
  const flow = await FlowBuilder.create({ name, companyId: req.user.companyId, userId: req.user.id, active: true, flow: emptyFlow() });
  res.json(flow);
});

// Renomear: { flowId, name }
routes.put("/flowbuilder", isAuth, canSeeFlows, async (req, res) => {
  const flow = await findFlow(Number(req.body.flowId), req.user.companyId);
  const name = String(req.body.name ?? "").trim();
  if (!name) throw new AppError("ERR_FLOW_NAME_REQUIRED");
  await flow.update({ name });
  res.json(flow);
});

routes.delete("/flowbuilder/:flowId", isAuth, canSeeFlows, async (req, res) => {
  const flow = await findFlow(Number(req.params.flowId), req.user.companyId);
  await FlowCampaign.destroy({ where: { flowId: flow.id } });
  await Whatsapp.update({ flowIdWelcome: null }, { where: { flowIdWelcome: flow.id } });
  await Whatsapp.update({ flowIdInactiveTime: null }, { where: { flowIdInactiveTime: flow.id } });
  await QueueIntegration.update({ flowId: null }, { where: { flowId: flow.id } });
  await flow.destroy();
  res.json({ message: "Flow deleted" });
});

routes.put("/flowbuilder/:flowId/toggle-active", isAuth, canSeeFlows, async (req, res) => {
  const flow = await findFlow(Number(req.params.flowId), req.user.companyId);
  await flow.update({ active: req.body.active === undefined ? !flow.active : Boolean(req.body.active) });
  res.json(flow);
});

routes.get("/flowbuilder/flow/:flowId", isAuth, canSeeFlows, async (req, res) => {
  const flow = await findFlow(Number(req.params.flowId), req.user.companyId);
  res.json({ flow });
});

// Salvar o editor: { idFlow, nodes, connections }
routes.post("/flowbuilder/flow", isAuth, canSeeFlows, async (req, res) => {
  const flow = await findFlow(Number(req.body.idFlow), req.user.companyId);
  await flow.update({ flow: sanitizeFlow(req.body.nodes, req.body.connections) });
  res.json(flow);
});

routes.post("/flowbuilder/duplicate", isAuth, canSeeFlows, async (req, res) => {
  const original = await findFlow(Number(req.body.flowId), req.user.companyId);
  const copy = await FlowBuilder.create({
    name: `${original.name} - Cópia`, companyId: req.user.companyId, userId: req.user.id, active: false, flow: original.flow
  });
  res.json(copy);
});

routes.get("/flowbuilder/:flowId/export", isAuth, canSeeFlows, async (req, res) => {
  const flow = await findFlow(Number(req.params.flowId), req.user.companyId);
  const fileName = `${flow.name.replace(/[^a-zA-Z0-9_-]+/g, "_") || "fluxo"}.json`;
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.json({ version: 1, name: flow.name, active: flow.active, flow: flow.flow });
});

// Importar: arquivo .json (campo "file") ou o próprio JSON no corpo
routes.post("/flowbuilder/import", isAuth, canSeeFlows, memoryUpload.single("file"), async (req, res) => {
  let data: any = req.body;
  if (req.file) {
    try {
      data = JSON.parse(req.file.buffer.toString("utf8"));
    } catch {
      throw new AppError("ERR_FLOW_INVALID");
    }
  }
  const source = data?.flow ?? data;
  const flowData = sanitizeFlow(source?.nodes, source?.connections ?? source?.edges);
  const flow = await FlowBuilder.create({
    name: String(data?.name || req.body?.name || "Fluxo importado"), companyId: req.user.companyId, userId: req.user.id,
    active: false, flow: flowData
  });
  res.json(flow);
});

// Uploads de mídia usados nos nós (arquivo salvo em public/company{id})
const mediaUpload = (route: string) =>
  routes.post(route, isAuth, canSeeFlows, upload.array("medias"), async (req, res) => {
    const files = (req.files as Express.Multer.File[]) ?? [];
    if (!files.length) throw new AppError("ERR_NO_FILE");
    res.json(files.map(f => ({ name: f.filename, originalName: f.originalname, mimetype: f.mimetype })));
  });
mediaUpload("/flowbuilder/img");
mediaUpload("/flowbuilder/audio");
mediaUpload("/flowbuilder/content");

// Disparar Fluxo manualmente em um ticket (triggerFlowModal)
routes.post("/flowbuilder/trigger/:ticketId", isAuth, async (req, res) => {
  const ticket = await ShowTicketService(Number(req.params.ticketId), req.user.companyId);
  const flow = await findFlow(Number(req.body.flowId), req.user.companyId);
  if (!flow.active) throw new AppError("ERR_FLOW_INACTIVE");
  const started = await startFlow(ticket, flow.id, { manual: true });
  if (!started) throw new AppError("ERR_FLOW_WITHOUT_START");
  res.json({ message: "Flow triggered", ticketId: ticket.id, flowId: flow.id });
});

export default routes;
