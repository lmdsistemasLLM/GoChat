import Whatsapp from "../../models/Whatsapp.js";
import { initWASocket, setSessionListener } from "../../libs/wbot.js";
import { wbotMessageListener } from "./wbotMessageListener.js";
import { emitToCompany } from "../../libs/socket.js";
import logger from "../../utils/logger.js";

setSessionListener((wbot, whatsapp) => wbotMessageListener(wbot, whatsapp));

export const StartWhatsAppSession = async (whatsapp: Whatsapp, pairingNumber?: string): Promise<void> => {
  if (whatsapp.channel !== "whatsapp" || whatsapp.isOficial) return;
  await whatsapp.update({ status: "OPENING", qrcode: "", pairingCode: "" });
  emitToCompany(whatsapp.companyId, `company-${whatsapp.companyId}-whatsappSession`, { action: "update", session: whatsapp });
  try {
    await initWASocket(whatsapp, { pairingNumber });
  } catch (err) {
    logger.error({ err, id: whatsapp.id }, "Erro ao iniciar sessão");
    await whatsapp.update({ status: "DISCONNECTED" });
  }
};

// Ao subir o servidor, reconecta todas as sessões que não foram desconectadas manualmente
export const StartAllWhatsAppsSessions = async (): Promise<void> => {
  const whatsapps = await Whatsapp.findAll({ where: { channel: "whatsapp", isOficial: false } });
  for (const whatsapp of whatsapps) {
    if (whatsapp.status !== "DISCONNECTED") {
      StartWhatsAppSession(whatsapp).catch(() => undefined);
    }
  }
};
