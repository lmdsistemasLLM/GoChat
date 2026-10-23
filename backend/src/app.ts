import "reflect-metadata";
import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { ValidationError as SequelizeValidationError } from "sequelize";
import { env } from "./config/env.js";
import uploadConfig from "./config/upload.js";
import routes from "./routes/index.js";
import AppError from "./errors/AppError.js";
import logger from "./utils/logger.js";

const app = express();

app.set("trust proxy", 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ credentials: true, origin: env.frontendUrl }));
app.use(cookieParser());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use("/public", express.static(uploadConfig.directory));
app.use(routes);

app.use((_req, res) => {
  res.status(404).json({ error: "ERR_NOT_FOUND" });
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) logger.error(err.message);
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  if (err instanceof SequelizeValidationError) {
    res.status(400).json({ error: err.errors[0]?.message ?? "ERR_VALIDATION" });
    return;
  }
  logger.error({ err }, "Erro interno");
  res.status(500).json({ error: "ERR_INTERNAL_SERVER_ERROR" });
});

export default app;
