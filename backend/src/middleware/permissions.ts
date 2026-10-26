import { Request, Response, NextFunction } from "express";
import AppError from "../errors/AppError.js";
import Company from "../models/Company.js";
import Plan from "../models/Plan.js";
import User from "../models/User.js";

type Handler = (req: Request, res: Response, next: NextFunction) => Promise<void>;

// Recurso liberado pelo plano da empresa (useIntegrations, useOpenAi...)
export const requirePlan = (flag: "useIntegrations" | "useOpenAi" | "useCampaigns"): Handler =>
  async (req, _res, next) => {
    if (!req.user.super) {
      const company = await Company.findByPk(req.user.companyId, { include: [{ model: Plan, as: "plan" }] });
      if (company?.plan && company.plan[flag] === false) throw new AppError("ERR_NO_PERMISSION", 403);
    }
    next();
  };

// Automações (Flow Builder): admin ou usuário com "Ver automações" (showFlow)
export const canSeeFlows: Handler = async (req, _res, next) => {
  if (req.user.profile !== "admin" && !req.user.super) {
    const user = await User.findByPk(req.user.id, { attributes: ["id", "showFlow"] });
    if (user?.showFlow !== "enabled") throw new AppError("ERR_NO_PERMISSION", 403);
  }
  next();
};
