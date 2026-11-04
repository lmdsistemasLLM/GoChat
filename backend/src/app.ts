import "reflect-metadata";
import path from "path";
import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { ValidationError as SequelizeValidationError } from "sequelize";
import uploadConfig from "./config/upload.js";
import routes from "./routes/index.js";
import AppError from "./errors/AppError.js";
import logger from "./utils/logger.js";
import { securityLog } from "./helpers/Security.js";
import { corsOrigin } from "./helpers/Origins.js";
import mediaAuth from "./middleware/mediaAuth.js";

const app = express();

app.set("trust proxy", 1);
app.disable("x-powered-by");

// HTTPS obrigatório em produção (atrás do proxy com TLS): FORCE_HTTPS=true no .env
if (process.env.FORCE_HTTPS === "true") {
  app.use((req, res, next) => {
    if (req.secure || req.path.startsWith("/webhook/")) return next();
    res.redirect(308, `https://${req.headers.host}${req.originalUrl}`);
  });
}

app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  // HSTS só tem efeito em HTTPS; 180 dias, incluindo subdomínios
  strictTransportSecurity: { maxAge: 15552000, includeSubDomains: true }
}));
app.use(cors({ credentials: true, origin: corsOrigin }));
app.use(cookieParser());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// Limite geral por IP (o login tem limite próprio e mais rígido em routes/index.ts)
app.use(rateLimit({
  windowMs: 60_000,
  limit: 1200,
  standardHeaders: true,
  legacyHeaders: false,
  skip: req => req.path.startsWith("/webhook/") || req.path.startsWith("/public/"),
  handler: (req, res) => {
    securityLog("rate_limited", req);
    res.status(429).json({ error: "ERR_TOO_MANY_REQUESTS" });
  }
}));

// Diagnóstico: pedidos lentos, com erro 5xx ou cuja conexão caiu antes da resposta (o navegador mostra
// "Network Error" nesse caso) ficam registrados no log
app.use((req, res, next) => {
  const start = Date.now();
  res.on("close", () => {
    const ms = Date.now() - start;
    if (!res.writableFinished) {
      logger.warn({ method: req.method, path: req.originalUrl.split("?")[0], ms }, "Requisição interrompida antes da resposta");
    } else if (ms > 8000 || res.statusCode >= 500) {
      logger.warn({ method: req.method, path: req.originalUrl.split("?")[0], status: res.statusCode, ms }, "Requisição lenta ou com erro");
    }
  });
  next();
});

// Arquivos de mídia: nunca executar no domínio do backend (um .html/.svg enviado por um contato
// poderia rodar script com acesso ao cookie de sessão). Sem sniffing, sandbox e download forçado.
const DOWNLOAD_ONLY = new Set([".html", ".htm", ".xhtml", ".svg", ".xml", ".js", ".mjs", ".css", ".php", ".shtml"]);
app.use("/public", mediaAuth, express.static(uploadConfig.directory, {
  dotfiles: "deny",
  index: false,
  setHeaders: (res, filePath) => {
    const ext = path.extname(filePath).toLowerCase();
    res.setHeader("X-Content-Type-Options", "nosniff");
    // O visualizador de PDF do navegador não abre com "sandbox"; PDF não executa script na página
    if (ext !== ".pdf") {
      res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox");
    }
    if (DOWNLOAD_ONLY.has(ext)) {
      res.setHeader("Content-Type", "application/octet-stream");
      res.setHeader("Content-Disposition", "attachment");
    }
  }
}));
app.use(routes);

app.use((_req, res) => {
  res.status(404).json({ error: "ERR_NOT_FOUND" });
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) logger.error(err.message);
    // Acessos negados entram no monitoramento (exceto login com senha errada, já registrado à parte)
    if (err.statusCode === 403 || (err.statusCode === 401 && err.message !== "ERR_INVALID_CREDENTIALS" && err.message !== "ERR_SESSION_EXPIRED")) {
      securityLog("access_denied", req, { error: err.message, status: err.statusCode });
    }
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  if (err instanceof SequelizeValidationError) {
    res.status(400).json({ error: err.errors[0]?.message ?? "ERR_VALIDATION" });
    return;
  }
  // JSON malformado / corpo grande demais (body-parser)
  const status = (err as { status?: number })?.status;
  if (status === 400 || status === 413) {
    res.status(status).json({ error: status === 413 ? "ERR_PAYLOAD_TOO_LARGE" : "ERR_VALIDATION" });
    return;
  }
  logger.error({ err }, "Erro interno");
  res.status(500).json({ error: "ERR_INTERNAL_SERVER_ERROR" });
});

export default app;
