import fs from "fs";
import path from "path";
import pino from "pino";
import { fileURLToPath } from "url";

// Console + arquivo backend/logs/backend.log (para diagnosticar falhas sem acesso ao terminal)
const logsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "logs");
fs.mkdirSync(logsDir, { recursive: true });

const level = process.env.LOG_LEVEL || "info";

const logger = pino(
  { level, base: undefined, timestamp: pino.stdTimeFunctions.isoTime },
  pino.multistream([
    { level, stream: process.stdout },
    { level, stream: pino.destination({ dest: path.join(logsDir, "backend.log"), sync: true, append: true }) }
  ])
);

export default logger;
