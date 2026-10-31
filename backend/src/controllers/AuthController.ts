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
import { notifySuperAdmins } from "../helpers/CompanyApproval.js";
import bcrypt from "bcryptjs";
import {
  BCRYPT_ROUNDS, assertLoginAllowed, assertStrongPassword, clearLoginFailures, registerLoginFailure
} from "../helpers/Security.js";

const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", BCRYPT_ROUNDS);

export const login = async (req: Request, res: Response): Promise<Response> => {
  const { email, password } = req.body ?? {};
  if (!email || !password || typeof email !== "string" || typeof password !== "string") {
    throw new AppError("ERR_INVALID_CREDENTIALS", 401);
  }
  assertLoginAllowed(email, req);

  const user = await User.unscoped().findOne({ where: { email: email.toLowerCase().trim() } });
  // Compara mesmo sem usuário para o tempo de resposta não revelar quais emails existem
  const valid = user ? await user.checkPassword(password) : await bcrypt.compare(password, DUMMY_HASH);
  if (!user || !valid) {
    registerLoginFailure(email, req);
    throw new AppError("ERR_INVALID_CREDENTIALS", 401);
  }
  clearLoginFailures(email);

  const company = await Company.findByPk(user.companyId);
  assertCompanyAccess(company, user);

  await company?.update({ lastLogin: new Date() });
  await user.update({ online: true });

  sendRefreshToken(res, createRefreshToken(user));
  const full = await findUserWithRelations(user.id);
  emitToCompany(user.companyId, `company-${user.companyId}-user`, { action: "update-online", userId: user.id, online: true });

  return res.status(200).json({ token: createAccessToken(user), user: serializeUser(full!) });
};

// Empresa inativa, com cadastro aguardando aprovação ou recusado não entra (super admin sempre entra)
const assertCompanyAccess = (company: Company | null, user: User): void => {
  if (user.super) return;
  if (company?.approvalStatus === "pending") throw new AppError("ERR_COMPANY_PENDING_APPROVAL", 403);
  if (company?.approvalStatus === "rejected") throw new AppError("ERR_COMPANY_REJECTED", 403);
  if (!company?.status) throw new AppError("ERR_NO_PERMISSION", 401);
};

export const refreshToken = async (req: Request, res: Response): Promise<Response> => {
  const token: string | undefined = req.cookies?.jrt;
  if (!token) throw new AppError("ERR_SESSION_EXPIRED", 401);

  let decoded: { id: number; tokenVersion: number };
  try {
    decoded = jwt.verify(token, authConfig.refreshSecret, { algorithms: ["HS256"] }) as typeof decoded;
  } catch {
    res.clearCookie("jrt");
    throw new AppError("ERR_SESSION_EXPIRED", 401);
  }

  const user = await User.unscoped().findByPk(decoded.id);
  if (!user || user.tokenVersion !== decoded.tokenVersion) {
    res.clearCookie("jrt");
    throw new AppError("ERR_SESSION_EXPIRED", 401);
  }
  // Empresa desativada ou com acesso recusado depois do login perde a sessão na próxima renovação
  try {
    assertCompanyAccess(await Company.findByPk(user.companyId), user);
  } catch (err) {
    res.clearCookie("jrt");
    throw err;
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
    companyName: Yup.string().trim().required().min(2).max(120),
    name: Yup.string().trim().required().min(2).max(120),
    email: Yup.string().trim().email().required().max(254),
    password: Yup.string().required().max(128),
    phone: Yup.string().required().max(30),
    planId: Yup.number().optional(), // tela de cadastro sem plano: usa o plano padrão
    document: Yup.string().optional().max(30),
    // LGPD: aceite da Política de Privacidade é obrigatório e fica registrado no usuário
    acceptPrivacy: Yup.boolean().oneOf([true], "ERR_PRIVACY_NOT_ACCEPTED").required("ERR_PRIVACY_NOT_ACCEPTED")
  });
  const data = await schema.validate(req.body, { abortEarly: true, stripUnknown: true }).catch(err => {
    throw new AppError(err.message);
  });
  assertStrongPassword(data.password);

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
    recurrence: plan.recurrence,
    // Cadastro público só libera o acesso depois da aprovação do super admin
    approvalStatus: "pending"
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
    showFlow: "enabled",
    privacyAcceptedAt: new Date()
  });

  await notifySuperAdmins("new", company);
  return res.status(201).json({ companyId: company.id, approvalStatus: "pending" });
};
