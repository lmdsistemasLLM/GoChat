import Whatsapp from "../models/Whatsapp.js";
import { isEncrypted } from "./Crypto.js";
import logger from "../utils/logger.js";

// Ao iniciar: tokens de conexões ainda em texto são regravados cifrados (e ganham o tokenHash de busca)
export const migrateSecrets = async (): Promise<void> => {
  const whatsapps = await Whatsapp.findAll({ attributes: ["id", "token", "tokenHash", "send_token"] });
  let migrated = 0;
  for (const w of whatsapps) {
    const rawToken = w.getDataValue("token");
    const rawSend = w.getDataValue("send_token");
    const needsToken = rawToken && (!isEncrypted(rawToken) || !w.getDataValue("tokenHash"));
    const needsSend = rawSend && !isEncrypted(rawSend);
    if (!needsToken && !needsSend) continue;
    if (needsToken) w.token = w.token; // getter devolve o texto; setter cifra e calcula o hash
    if (needsSend) w.send_token = w.send_token;
    await w.save({ fields: ["token", "tokenHash", "send_token"], hooks: false });
    migrated += 1;
  }
  if (migrated) logger.info({ migrated }, "Tokens de conexões convertidos para formato cifrado");
};
