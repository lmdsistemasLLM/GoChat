import http from "http";
import fs from "fs";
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

  const server = http.createServer(app);
  initIO(server);

  server.listen(env.port, () => {
    logger.info(`ConnexaChat backend rodando na porta ${env.port}`);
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
