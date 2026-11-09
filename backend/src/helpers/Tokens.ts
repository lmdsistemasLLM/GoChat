import jwt from "jsonwebtoken";
import { Response } from "express";
import authConfig from "../config/auth.js";
import User from "../models/User.js";

export const createAccessToken = (user: User): string =>
  jwt.sign(
    { id: user.id, profile: user.profile, companyId: user.companyId, super: user.super },
    authConfig.secret,
    { expiresIn: authConfig.expiresIn }
  );

export const createRefreshToken = (user: User): string =>
  jwt.sign(
    { id: user.id, tokenVersion: user.tokenVersion, companyId: user.companyId },
    authConfig.refreshSecret,
    { expiresIn: authConfig.refreshExpiresIn }
  );

// Refresh token vai em cookie httpOnly "jrt"
export const sendRefreshToken = (res: Response, token: string): void => {
  res.cookie("jrt", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" || res.req.secure,
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
};
