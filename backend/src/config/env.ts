import "dotenv/config";

const required = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new Error(`Variável de ambiente ${key} não definida`);
  return value;
};

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 8080),
  backendUrl: process.env.BACKEND_URL || "http://localhost:8080",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:3000",
  db: {
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || "postgres",
    pass: process.env.DB_PASS || "",
    name: process.env.DB_NAME || "connexachat"
  },
  jwtSecret: required("JWT_SECRET"),
  jwtRefreshSecret: required("JWT_REFRESH_SECRET"),
  redisUri: process.env.REDIS_URI || "redis://127.0.0.1:6379",
  adminEmail: process.env.ADMIN_EMAIL || "admin@admin.com",
  adminPassword: process.env.ADMIN_PASSWORD || "",
  storageQuotaMb: Number(process.env.STORAGE_QUOTA_MB || 1024)
};
