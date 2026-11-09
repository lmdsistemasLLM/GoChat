import http from "http";
import https from "https";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import app from "./app.js";
import { env } from "./config/env.js";
import sequelize from "./database/index.js";
import { runSeed } from "./database/seed.js";
import { migrateSecrets } from "./helpers/MigrateSecrets.js";
import { initIO } from "./libs/socket.js";
import { StartAllWhatsAppsSessions } from "./services/WbotServices/StartWhatsAppSession.js";
import { startQueues } from "./jobs/queues.js";
import uploadConfig from "./config/upload.js";
import logger from "./utils/logger.js";

const start = async (): Promise<void> => {
  if (!fs.existsSync(uploadConfig.directory)) fs.mkdirSync(uploadConfig.directory, { recursive: true });

  await sequelize.authenticate();
  // Cria/ajusta as tabelas a partir dos models (alter mantém os dados)
  await sequelize.sync({ alter: true });
  await runSeed();
  await migrateSecrets();

  // HTTPS quando existe o certificado da rede local (scripts/generate-https-cert.ps1): o navegador só
  // libera o microfone em conexão segura, e quem acessa pelo IP não está em localhost
  const certDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "certs");
  const keyFile = path.join(certDir, "server.key");
  const certFile = path.join(certDir, "server.crt");
  const useHttps = fs.existsSync(keyFile) && fs.existsSync(certFile);
  const server = useHttps
    ? https.createServer({ key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }, app)
    : http.createServer(app);
  initIO(server);

  server.listen(env.port, () => {
    logger.info(`ConnexaChat backend rodando na porta ${env.port} (${useHttps ? "HTTPS" : "HTTP"})`);
  });

  await startQueues().catch(err => logger.error({ err }, "Falha ao iniciar filas (Redis está rodando?)"));
  await StartAllWhatsAppsSessions();

  const shutdown = (): void => {
    logger.info("Encerrando...");
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
};

process.on("unhandledRejection", reason => logger.error({ reason }, "unhandledRejection"));
process.on("uncaughtException", err => logger.error({ err }, "uncaughtException"));

start().catch(err => {
  logger.error({ err }, "Falha ao iniciar o servidor");
  process.exit(1);
});
