import makeWASocket, {
  Browsers,
  DisconnectReason,
  WASocket,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore
} from "@whiskeysockets/baileys";
import { useEncryptedMultiFileAuthState } from "./encryptedAuthState.js";
import path from "path";
import fs from "fs";
import pino from "pino";
import { fileURLToPath } from "url";
import Whatsapp from "../models/Whatsapp.js";
import AppError from "../errors/AppError.js";
import logger from "../utils/logger.js";
import { emitToCompany } from "./socket.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sessionsFolder = path.resolve(__dirname, "..", "..", "sessions");

export type Session = WASocket & { id: number; companyId: number };

const sessions = new Map<number, Session>();
const reconnecting = new Set<number>();
const baileysLogger = pino({ level: "silent" });

type Listener = (wbot: Session, whatsapp: Whatsapp) => void;
let onSessionReady: Listener = () => undefined;

// O listener de mensagens é registrado de fora para evitar dependência circular
export const setSessionListener = (fn: Listener): void => {
  onSessionReady = fn;
};

const sessionPath = (id: number): string => path.join(sessionsFolder, String(id));

const emitSession = (whatsapp: Whatsapp): void => {
  emitToCompany(whatsapp.companyId, `company-${whatsapp.companyId}-whatsappSession`, {
    action: "update",
    session: whatsapp
  });
};

export const getWbot = (whatsappId: number): Session => {
  const session = sessions.get(whatsappId);
  if (!session) throw new AppError("ERR_WAPP_NOT_INITIALIZED");
  return session;
};

export const hasWbot = (whatsappId: number): boolean => sessions.has(whatsappId);

export const removeWbot = async (whatsappId: number, logout = true): Promise<void> => {
  const session = sessions.get(whatsappId);
  sessions.delete(whatsappId);
  if (!session) return;
  try {
    if (logout) await session.logout();
    else session.end(undefined);
  } catch (err) {
    logger.warn({ err, whatsappId }, "Erro ao encerrar sessão");
  }
};

export const deleteSessionFiles = (whatsappId: number): void => {
  fs.rmSync(sessionPath(whatsappId), { recursive: true, force: true });
};

interface InitOptions {
  pairingNumber?: string; // número para pairing code (DDI+DDD+número)
}

export const initWASocket = async (whatsapp: Whatsapp, options: InitOptions = {}): Promise<Session> => {
  const { id, companyId } = whatsapp;
  // Nunca dois sockets para o mesmo número: o WhatsApp derruba um ("replaced") e eles entram em loop
  const previous = sessions.get(id);
  if (previous) {
    sessions.delete(id);
    try { previous.end(undefined); } catch { /* já fechado */ }
  }
  // Chaves da sessão gravadas cifradas (AES-256-GCM); arquivos antigos em texto são convertidos aqui
  const { state, saveCreds } = await useEncryptedMultiFileAuthState(sessionPath(id));
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined as any }));

  const sock = makeWASocket({
    version,
    logger: baileysLogger,
    auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, baileysLogger) },
    browser: Browsers.appropriate("Chrome"),
    markOnlineOnConnect: false,
    syncFullHistory: Boolean(whatsapp.importOldMessagesEnable),
    generateHighQualityLinkPreview: true
  }) as Session;

  sock.id = id;
  sock.companyId = companyId;
  sessions.set(id, sock);

  sock.ev.on("creds.update", saveCreds);

  let pairingRequested = false;

  sock.ev.on("connection.update", async update => {
    const { connection, lastDisconnect, qr } = update;
    // Socket antigo (substituído por reinício/reconexão): seus eventos não podem mexer na sessão atual,
    // senão o "close" dele apaga a sessão nova e dispara outra reconexão, e as duas se derrubam em loop
    if (sessions.get(id) !== sock) return;
    await whatsapp.reload().catch(() => undefined);

    if (qr) {
      if (options.pairingNumber && !state.creds.registered && !pairingRequested) {
        pairingRequested = true;
        try {
          const code = await sock.requestPairingCode(options.pairingNumber.replace(/\D/g, ""));
          await whatsapp.update({ status: "PAIRING", pairingCode: code, qrcode: "" });
          emitSession(whatsapp);
        } catch (err) {
          logger.error({ err, id }, "Falha ao gerar pairing code");
        }
        return;
      }
      if (options.pairingNumber) return;

      // Após 3 QR codes sem leitura a sessão é encerrada (comportamento Whaticket)
      if (whatsapp.retries >= 3) {
        await whatsapp.update({ status: "DISCONNECTED", qrcode: "", retries: 0 });
        emitSession(whatsapp);
        await removeWbot(id, false);
        deleteSessionFiles(id);
        return;
      }
      await whatsapp.update({ qrcode: qr, status: "qrcode", retries: whatsapp.retries + 1, number: "" });
      emitSession(whatsapp);
    }

    if (connection === "open") {
      const number = sock.user?.id ? sock.user.id.split(":")[0].split("@")[0] : "";
      await whatsapp.update({ status: "CONNECTED", qrcode: "", pairingCode: "", retries: 0, number, lastSync: new Date() });
      emitSession(whatsapp);
      logger.info({ id, number }, "Sessão WhatsApp conectada");
      onSessionReady(sock, whatsapp);
    }

    if (connection === "close") {
      const statusCode = (lastDisconnect?.error as any)?.output?.statusCode;
      sessions.delete(id);
      // Motivo da queda (401 = aparelho desconectado pelo celular/WhatsApp, 440 = sessão aberta em
      // outro lugar, 428/408 = conexão perdida, 515 = reinício pedido pelo WhatsApp)
      logger.warn({
        id, statusCode,
        reason: Object.entries(DisconnectReason).find(([, code]) => code === statusCode)?.[0] ?? "desconhecido",
        error: (lastDisconnect?.error as Error | undefined)?.message,
        data: (lastDisconnect?.error as any)?.data
      }, "Sessão WhatsApp encerrada");

      if (statusCode === DisconnectReason.loggedOut || statusCode === 403) {
        deleteSessionFiles(id);
        await whatsapp.update({ status: "DISCONNECTED", qrcode: "", pairingCode: "", retries: 0, session: "" });
        emitSession(whatsapp);
        return;
      }

      if (whatsapp.status === "DISCONNECTED") return; // desconectado manualmente

      if (!reconnecting.has(id)) {
        reconnecting.add(id);
        await whatsapp.update({ status: "OPENING" });
        emitSession(whatsapp);
        setTimeout(() => {
          reconnecting.delete(id);
          if (sessions.has(id)) return; // já foi reaberta (ex.: Reiniciar Conexões)
          initWASocket(whatsapp, options).catch(err => logger.error({ err, id }, "Falha ao reconectar"));
        }, statusCode === DisconnectReason.restartRequired ? 500 : 3000);
      }
    }
  });

  return sock;
};
