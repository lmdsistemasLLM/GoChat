import User from "../models/User.js";
import Company from "../models/Company.js";
import { emitToCompany } from "../libs/socket.js";
import logger from "../utils/logger.js";

// Avisa em tempo real os super admins (no namespace da empresa deles) sobre cadastros novos/decididos,
// para atualizar a lista de Empresas e o contador no menu.
export const notifySuperAdmins = async (action: "new" | "approved" | "rejected", company: Company): Promise<void> => {
  try {
    const supers = await User.findAll({ where: { super: true }, attributes: ["companyId"], group: ["companyId"] });
    const payload = { action, company: { id: company.id, name: company.name, approvalStatus: company.approvalStatus } };
    for (const { companyId } of supers) emitToCompany(companyId, "super-companyApproval", payload);
  } catch (err) {
    logger.warn({ err }, "Falha ao avisar super admins sobre cadastro");
  }
};

export const countPendingCompanies = (): Promise<number> => Company.count({ where: { approvalStatus: "pending" } });
