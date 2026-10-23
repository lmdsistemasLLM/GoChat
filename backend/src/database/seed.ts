import sequelize from "./index.js";
import Plan from "../models/Plan.js";
import Company from "../models/Company.js";
import User from "../models/User.js";
import Queue from "../models/Queue.js";
import TicketFinalizationReason from "../models/TicketFinalizationReason.js";
import { ensureCompanySettings } from "../helpers/DefaultSettings.js";
import { env } from "../config/env.js";
import logger from "../utils/logger.js";

// Cria o super admin (empresa 1), um plano padrão e as filas de exemplo
// observadas no ConnexaChat (Comercial, Financeiro, Suporte).
export const runSeed = async (): Promise<void> => {
  const [plan] = await Plan.findOrCreate({
    where: { name: "Plano Padrão" },
    defaults: { name: "Plano Padrão", users: 10, connections: 10, queues: 10, value: "0", isPublic: false }
  });

  let company = await Company.findByPk(1);
  if (!company) {
    company = await Company.create({
      name: "Empresa 1",
      email: env.adminEmail,
      planId: plan.id,
      status: true,
      dueDate: "2099-12-31",
      recurrence: "monthly"
    });
  }
  await ensureCompanySettings(company.id);

  const admin = await User.findOne({ where: { email: env.adminEmail } });
  if (!admin) {
    if (!env.adminPassword) throw new Error("Defina ADMIN_PASSWORD no .env para criar o super admin");
    await User.create({
      name: "Admin",
      email: env.adminEmail,
      password: env.adminPassword,
      profile: "admin",
      super: true,
      companyId: company.id,
      allTicket: "enabled",
      allHistoric: "enabled",
      allUserChat: "enabled",
      showDashboard: "enabled",
      allowRealTime: "enabled",
      allowConnections: "enabled",
      showCampaign: "enabled",
      showFlow: "enabled",
      allowGroup: true
    });
    logger.info(`Super admin criado: ${env.adminEmail}`);
  }

  if ((await Queue.count({ where: { companyId: company.id } })) === 0) {
    await Queue.bulkCreate([
      { name: "Comercial", color: "#2196F3", orderQueue: 1, companyId: company.id, greetingMessage: "Você está no setor Comercial." },
      { name: "Financeiro", color: "#4CAF50", orderQueue: 2, companyId: company.id, greetingMessage: "Você está no setor Financeiro." },
      { name: "Suporte", color: "#FF9800", orderQueue: 3, companyId: company.id, greetingMessage: "Você está no setor de Suporte." }
    ]);
  }

  if ((await TicketFinalizationReason.count({ where: { companyId: company.id } })) === 0) {
    await TicketFinalizationReason.bulkCreate([
      { name: "Problema resolvido", companyId: company.id },
      { name: "Dúvida esclarecida", companyId: company.id },
      { name: "Sem retorno do cliente", companyId: company.id }
    ]);
  }
};

const isDirectRun = process.argv[1]?.replace(/\\/g, "/").endsWith("database/seed.js");
if (isDirectRun) {
  sequelize
    .sync()
    .then(runSeed)
    .then(() => { logger.info("Seed concluído"); process.exit(0); })
    .catch(err => { logger.error(err); process.exit(1); });
}
