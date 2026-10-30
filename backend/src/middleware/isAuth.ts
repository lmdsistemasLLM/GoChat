import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import AppError from "../errors/AppError.js";
import authConfig from "../config/auth.js";

interface TokenPayload {
  id: number;
  profile: string;
  companyId: number;
  super: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user: { id: number; profile: string; companyId: number; super: boolean };
    }
  }
}

const isAuth = (req: Request, _res: Response, next: NextFunction): void => {
  const authHeader = req.headers.authorization;
  if (!authHeader) throw new AppError("ERR_SESSION_EXPIRED", 401);

  const [, token] = authHeader.split(" ");
  try {
    const decoded = jwt.verify(token, authConfig.secret, { algorithms: ["HS256"] }) as TokenPayload;
    req.user = {
      id: decoded.id,
      profile: decoded.profile,
      companyId: decoded.companyId,
      super: decoded.super
    };
  } catch {
    throw new AppError("ERR_SESSION_EXPIRED", 403);
  }
  next();
};

export const isAdmin = (req: Request, _res: Response, next: NextFunction): void => {
  if (req.user.profile !== "admin" && !req.user.super) throw new AppError("ERR_NO_PERMISSION", 403);
  next();
};

export const isSuper = (req: Request, _res: Response, next: NextFunction): void => {
  if (!req.user.super) throw new AppError("ERR_NO_PERMISSION", 403);
  next();
};

export default isAuth;
