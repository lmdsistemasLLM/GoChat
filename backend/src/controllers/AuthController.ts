import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import * as Yup from "yup";
import { addDays, format } from "date-fns";
import AppError from "../errors/AppError.js";
import authConfig from "../config/auth.js";
import User from "../models/User.js";
import Company from "../models/Company.js";
import Plan from "../models/Plan.js";
import { createAccessToken, createRefreshToken, sendRefreshToken } from "../helpers/Tokens.js";
import { findUserWithRelations, serializeUser } from "../helpers/SerializeUser.js";
import { ensureCompanySettings, getSetting } from "../helpers/DefaultSettings.js";
import { emitToCompany } from "../libs/socket.js";

export const login = async (req: Request, res: Response): Promise<Response> => {
  const { email, password } = req.body ?? {};
  if (!email || !password) throw new AppError("ERR_INVALID_CREDENTIALS", 401);

  const user = await User.unscoped().findOne({ where: { email: String(email).toLowerCase().trim() } });
  if (!user || !(await user.checkPassword(String(password)))) {
    throw new AppError("ERR_INVALID_CREDENTIALS", 401);
  }

  const company = await Company.findByPk(user.companyId);
  if (!company?.status && !user.super) throw new AppError("ERR_NO_PERMISSION", 401);

  await company?.update({ lastLogin: new Date() });
  await user.update({ online: true });

  sendRefreshToken(res, createRefreshToken(user));
  const full = await findUserWithRelations(user.id);
  emitToCompany(user.companyId, `company-${user.companyId}-user`, { action: "update-online", userId: user.id, online: true });

  return res.status(200).json({ token: createAccessToken(user), user: serializeUser(full!) });
};

export const refreshToken = async (req: Request, res: Response): Promise<Response> => {
  const token: string | undefined = req.cookies?.jrt;
  if (!token) throw new AppError("ERR_SESSION_EXPIRED", 401);

  let decoded: { id: number; tokenVersion: number };
  try {
    decoded = jwt.verify(token, authConfig.refreshSecret) as typeof decoded;
  } catch {
    res.clearCookie("jrt");
    throw new AppError("ERR_SESSION_EXPIRED", 401);
  }

  const user = await User.unscoped().findByPk(decoded.id);
  if (!user || user.tokenVersion !== decoded.tokenVersion) {
    res.clearCookie("jrt");
    throw new AppError("ERR_SESSION_EXPIRED", 401);
  }

  sendRefreshToken(res, createRefreshToken(user));
  const full = await findUserWithRelations(user.id);
  return res.json({ token: createAccessToken(user), user: serializeUser(full!) });
};

export const me = async (req: Request, res: Response): Promise<Response> => {
  const user = await findUserWithRelations(req.user.id);
  if (!user) throw new AppError("ERR_NO_USER_FOUND", 404);
  return res.json(serializeUser(user));
};

export const logout = async (req: Request, res: Response): Promise<Response> => {
  const user = await User.findByPk(req.user.id);
  if (user) {
    await user.update({ online: false });
    emitToCompany(user.companyId, `company-${user.companyId}-user`, { action: "update-online", userId: user.id, online: false });
  }
  res.clearCookie("jrt");
  return res.send();
};

// Validação de CNPJ/CPF (dígitos verificadores)
const validDocument = (raw: string): boolean => {
  const doc = raw.replace(/\D/g, "");
  if (/^(\d)\1+$/.test(doc)) return false;
  const calc = (base: string, weights: number[]): number => {
    const sum = base.split("").reduce((acc, d, i) => acc + Number(d) * weights[i], 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  if (doc.length === 11) {
    const d1 = calc(doc.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]);
    const d2 = calc(doc.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
    return doc.endsWith(`${d1}${d2}`);
  }
  if (doc.length === 14) {
    const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const d1 = calc(doc.slice(0, 12), w1);
    const d2 = calc(doc.slice(0, 13), [6, ...w1]);
    return doc.endsWith(`${d1}${d2}`);
  }
  return false;
};

export const validateCnpj = async (req: Request, res: Response): Promise<Response> => {
  const { document } = req.body ?? {};
  const valid = validDocument(String(document ?? ""));
  const exists = valid
    ? await Company.count({ where: { document: String(document).replace(/\D/g, "") } })
    : 0;
  return res.json({ valid, available: valid && exists === 0 });
};

export const signup = async (req: Request, res: Response): Promise<Response> => {
  if ((await getSetting(1, "userCreation")) === "disabled") {
    throw new AppError("ERR_USER_CREATION_DISABLED", 403);
  }

  const schema = Yup.object({
    companyName: Yup.string().required().min(2),
    name: Yup.string().required().min(2),
    email: Yup.string().email().required(),
    password: Yup.string().required().min(5),
    phone: Yup.string().required(),
    planId: Yup.number().optional(), // tela de cadastro sem plano: usa o plano padrão
    document: Yup.string().optional()
  });
  const data = await schema.validate(req.body, { abortEarly: true }).catch(err => {
    throw new AppError(err.message);
  });

  if (await User.count({ where: { email: data.email.toLowerCase() } })) {
    throw new AppError("ERR_DUPLICATED_EMAIL");
  }
  if (data.document && !validDocument(data.document)) throw new AppError("ERR_INVALID_DOCUMENT");

  const plan = data.planId
    ? await Plan.findByPk(data.planId)
    : (await Plan.findOne({ where: { isPublic: true }, order: [["id", "ASC"]] })) ?? (await Plan.findOne({ order: [["id", "ASC"]] }));
  if (!plan || (data.planId && !plan.isPublic)) throw new AppError("ERR_NO_PLAN_FOUND", 404);

  const trialDays = plan.trial ? plan.trialDays || 7 : 3;
  const company = await Company.create({
    name: data.companyName,
    email: data.email.toLowerCase(),
    phone: data.phone.replace(/\D/g, ""),
    document: data.document?.replace(/\D/g, ""),
    planId: plan.id,
    status: true,
    dueDate: format(addDays(new Date(), trialDays), "yyyy-MM-dd"),
    recurrence: plan.recurrence
  });
  await ensureCompanySettings(company.id);

  await User.create({
    name: data.name,
    email: data.email.toLowerCase(),
    password: data.password,
    profile: "admin",
    companyId: company.id,
    allTicket: "enabled",
    allHistoric: "enabled",
    allUserChat: "enabled",
    showDashboard: "enabled",
    allowRealTime: "enabled",
    allowConnections: "enabled",
    showCampaign: "enabled",
    showFlow: "enabled"
  });

  return res.status(201).json({ companyId: company.id });
};
