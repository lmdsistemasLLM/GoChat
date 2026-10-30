import { Request } from "express";
import AppError from "../errors/AppError.js";
import logger from "../utils/logger.js";

// ---------- Senhas ----------
export const PASSWORD_MIN_LENGTH = 8;
export const BCRYPT_ROUNDS = 12;

// Regra para senhas novas (cadastro, criação/alteração de usuário). Senhas antigas continuam valendo.
export const assertStrongPassword = (password: unknown): void => {
  const value = String(password ?? "");
  if (value.length < PASSWORD_MIN_LENGTH || !/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    throw new AppError("ERR_WEAK_PASSWORD");
  }
};

// ---------- Tentativas de login por conta ----------
// Além do limite por IP (express-rate-limit), cada email é bloqueado por LOCK_MS após
// MAX_FAILURES senhas erradas seguidas dentro de WINDOW_MS. Em memória: vale para uma
// instância do backend (se houver várias, mover para o Redis).
const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;

interface Attempt { failures: number; first: number; lockedUntil: number }
const attempts = new Map<string, Attempt>();

const key = (email: string): string => email.toLowerCase().trim();

export const assertLoginAllowed = (email: string, req: Request): void => {
  const a = attempts.get(key(email));
  if (a && a.lockedUntil > Date.now()) {
    securityLog("login_blocked", req, { email: key(email), until: new Date(a.lockedUntil).toISOString() });
    throw new AppError("ERR_TOO_MANY_LOGIN_ATTEMPTS", 429);
  }
};

export const registerLoginFailure = (email: string, req: Request): void => {
  const k = key(email);
  const now = Date.now();
  const a = attempts.get(k);
  const current = a && now - a.first < WINDOW_MS ? a : { failures: 0, first: now, lockedUntil: 0 };
  current.failures += 1;
  if (current.failures >= MAX_FAILURES) {
    current.lockedUntil = now + LOCK_MS;
    securityLog("login_locked", req, { email: k, failures: current.failures });
  } else {
    securityLog("login_failed", req, { email: k, failures: current.failures });
  }
  attempts.set(k, current);
};

export const clearLoginFailures = (email: string): void => {
  attempts.delete(key(email));
};

// Limpeza periódica para o mapa não crescer indefinidamente
setInterval(() => {
  const now = Date.now();
  for (const [k, a] of attempts) if (a.lockedUntil < now && now - a.first > WINDOW_MS) attempts.delete(k);
}, 10 * 60 * 1000).unref();

// ---------- Monitoramento ----------
// Eventos de segurança vão para o log (console + backend/logs/backend.log) com a marca "security"
export const securityLog = (event: string, req: Request | null, extra: Record<string, unknown> = {}): void => {
  logger.warn({
    security: event,
    ip: req?.ip,
    method: req?.method,
    path: req?.originalUrl,
    userId: (req as Request & { user?: { id: number } })?.user?.id,
    ...extra
  }, `Segurança: ${event}`);
};
