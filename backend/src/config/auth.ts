import { env } from "./env.js";

export default {
  secret: env.jwtSecret,
  expiresIn: "15m",
  refreshSecret: env.jwtRefreshSecret,
  refreshExpiresIn: "7d"
} as const;
