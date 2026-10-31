import crypto from "crypto";
import { env } from "../config/env.js";

// Criptografia de dados sensíveis em repouso (tokens de integração no banco e chaves das sessões do
// WhatsApp em disco). AES-256-GCM com a chave ENCRYPTION_KEY do .env (32 bytes em base64/base64url).
// Formato: "enc:v1:" + base64url(iv[12] | tag[16] | ciphertext). Sem a chave os dados não podem ser lidos:
// guarde o .env em backup seguro, separado do backup do banco.
const PREFIX = "enc:v1:";

const loadKey = (): Buffer => {
  const raw = env.encryptionKey;
  const key = Buffer.from(raw, raw.includes("-") || raw.includes("_") ? "base64url" : "base64");
  if (key.length !== 32) throw new Error("ENCRYPTION_KEY precisa ter 32 bytes (base64). Gere com: node -e \"console.log(require('crypto').randomBytes(32).toString('base64url'))\"");
  return key;
};
const KEY = loadKey();
// Chave separada (derivada) para os índices de busca (HMAC), para não reutilizar a chave de cifra
const HMAC_KEY = crypto.createHmac("sha256", KEY).update("connexachat-lookup-v1").digest();

export const isEncrypted = (value: unknown): boolean => typeof value === "string" && value.startsWith(PREFIX);

export const encrypt = (plain: string): string => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", KEY, iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
};

// Valores antigos (ainda em texto) passam direto: a migração os regrava cifrados
export const decrypt = (value: string): string => {
  if (!isEncrypted(value)) return value;
  const buf = Buffer.from(value.slice(PREFIX.length), "base64url");
  const decipher = crypto.createDecipheriv("aes-256-gcm", KEY, buf.subarray(0, 12));
  decipher.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString("utf8");
};

export const encryptNullable = (value: string | null | undefined): string | null =>
  value === null || value === undefined || value === "" ? (value ?? null) : isEncrypted(value) ? value : encrypt(value);

export const decryptNullable = (value: string | null | undefined): string | null =>
  value === null || value === undefined || value === "" ? (value ?? null) : decrypt(value);

// Índice determinístico para buscar por um segredo sem guardá-lo em texto (ex.: token da API)
export const lookupHash = (value: string): string => crypto.createHmac("sha256", HMAC_KEY).update(value).digest("hex");
