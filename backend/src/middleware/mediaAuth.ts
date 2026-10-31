import path from "path";
import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import authConfig from "../config/auth.js";
import User from "../models/User.js";
import { securityLog } from "../helpers/Security.js";

// Arquivos de mídia (/public/company{id}/...) só para usuários logados da própria empresa (ou super admin).
//
// Imagens, áudios e vídeos são carregados direto pelo navegador (<img>, <audio>, link "abrir") e não
// levam o header Authorization. Por isso a prova de login é o cookie httpOnly de sessão "jrt" (refresh
// token), que o navegador envia sozinho para o backend e que scripts da página não conseguem ler.
// Requer frontend e backend no mesmo site (ex.: app.seudominio.com e api.seudominio.com), condição que
// o login por cookie já exige.

interface CachedUser { companyId: number; super: boolean; tokenVersion: number; at: number }
const cache = new Map<number, CachedUser>();
const CACHE_MS = 60_000; // sessão revogada (troca de senha) perde o acesso a mídias em até 1 min

const loadUser = async (id: number): Promise<CachedUser | null> => {
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit;
  const user = await User.unscoped().findByPk(id, { attributes: ["id", "companyId", "super", "tokenVersion"] });
  if (!user) {
    cache.delete(id);
    return null;
  }
  const entry = { companyId: user.companyId, super: Boolean(user.super), tokenVersion: user.tokenVersion ?? 0, at: Date.now() };
  cache.set(id, entry);
  return entry;
};

const deny = (req: Request, res: Response, status: number, reason: string): void => {
  securityLog("media_denied", req, { reason });
  res.status(status).json({ error: status === 401 ? "ERR_SESSION_EXPIRED" : status === 400 ? "ERR_VALIDATION" : "ERR_NO_PERMISSION" });
};

const mediaAuth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const token: string | undefined = req.cookies?.jrt;
  if (!token) return deny(req, res, 401, "sem_cookie");

  let decoded: { id: number; tokenVersion: number };
  try {
    decoded = jwt.verify(token, authConfig.refreshSecret, { algorithms: ["HS256"] }) as typeof decoded;
  } catch {
    return deny(req, res, 401, "cookie_invalido");
  }

  const user = await loadUser(decoded.id).catch(() => null);
  if (!user || user.tokenVersion !== decoded.tokenVersion) return deny(req, res, 401, "sessao_revogada");

  // req.path aqui é relativo a /public: "/company3/arquivo.jpg". A checagem usa o caminho já
  // decodificado e normalizado, o mesmo que o express.static vai abrir: "company2/..%2Fcompany1/x"
  // vira "/company1/x" e é recusado para quem é da empresa 2.
  let resolved: string;
  try {
    resolved = path.posix.normalize(decodeURIComponent(req.path).replace(/\\/g, "/"));
  } catch {
    return deny(req, res, 400, "caminho_invalido");
  }
  if (resolved.includes("\0") || resolved.startsWith("/..")) return deny(req, res, 400, "caminho_invalido");
  const folder = /^\/company(\d+)\//.exec(resolved);
  if (!user.super && (!folder || Number(folder[1]) !== user.companyId)) {
    return deny(req, res, 403, "outra_empresa");
  }

  // Mídia privada: o navegador não deve guardar em cache compartilhado
  res.setHeader("Cache-Control", "private, max-age=3600");
  next();
};

export default mediaAuth;
