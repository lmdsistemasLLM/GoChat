import { Router } from "express";
import rateLimit from "express-rate-limit";
import isAuth from "../middleware/isAuth.js";
import * as Auth from "../controllers/AuthController.js";
import ticketRoutes from "./ticketRoutes.js";
import messageRoutes from "./messageRoutes.js";
import whatsappRoutes from "./whatsappRoutes.js";
import queueRoutes from "./queueRoutes.js";
import userRoutes from "./userRoutes.js";
import contactRoutes from "./contactRoutes.js";
import tagRoutes from "./tagRoutes.js";
import quickMessageRoutes from "./quickMessageRoutes.js";
import settingRoutes from "./settingRoutes.js";
import dashboardRoutes from "./dashboardRoutes.js";
import companyRoutes from "./companyRoutes.js";
import apiRoutes from "./apiRoutes.js";
import oficialWebhookRoutes from "./oficialWebhookRoutes.js";
import scheduleRoutes from "./scheduleRoutes.js";
import chatRoutes from "./chatRoutes.js";
import reportRoutes from "./reportRoutes.js";
import flowBuilderRoutes from "./flowBuilderRoutes.js";
import automationRoutes from "./automationRoutes.js";

const routes = Router();

// Rate limit no login (o original responde "Muitas requisições. Tente novamente em instantes.")
const authLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "ERR_TOO_MANY_REQUESTS" }
});

routes.post("/auth/login", authLimiter, Auth.login);
routes.post("/auth/refresh_token", Auth.refreshToken);
routes.get("/auth/me", isAuth, Auth.me);
routes.delete("/auth/logout", isAuth, Auth.logout);
routes.post("/auth/signup", authLimiter, Auth.signup);
routes.post("/auth/validate-cnpj", authLimiter, Auth.validateCnpj);

routes.get("/version", (_req, res) => {
  res.json({ version: "5.1", backend: process.env.npm_package_version ?? "5.1.0" });
});

routes.use(ticketRoutes);
routes.use(messageRoutes);
routes.use(whatsappRoutes);
routes.use(queueRoutes);
routes.use(userRoutes);
routes.use(contactRoutes);
routes.use(tagRoutes);
routes.use(quickMessageRoutes);
routes.use(settingRoutes);
routes.use(dashboardRoutes);
routes.use(companyRoutes);
routes.use(apiRoutes);
routes.use(oficialWebhookRoutes);
routes.use(scheduleRoutes);
routes.use(chatRoutes);
routes.use(reportRoutes);
routes.use(flowBuilderRoutes);
routes.use(automationRoutes);

export default routes;
