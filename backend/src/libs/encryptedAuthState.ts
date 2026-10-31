import fs from "fs/promises";
import path from "path";
import {
  AuthenticationCreds, AuthenticationState, BufferJSON, SignalDataTypeMap, initAuthCreds, proto
} from "@whiskeysockets/baileys";
import { decrypt, encrypt, isEncrypted } from "../helpers/Crypto.js";
import logger from "../utils/logger.js";

// Mesmo formato de pastas do useMultiFileAuthState do Baileys (sessions/{id}/*.json), mas cada arquivo
// é gravado cifrado com AES-256-GCM (ENCRYPTION_KEY). Arquivos antigos em texto continuam legíveis e
// são regravados cifrados na abertura da sessão (migração automática, sem novo QR Code).

// Uma fila por arquivo: leituras/escritas do mesmo arquivo nunca se sobrepõem
const locks = new Map<string, Promise<unknown>>();
const withLock = <T>(file: string, fn: () => Promise<T>): Promise<T> => {
  const previous = locks.get(file) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(fn);
  locks.set(file, next.finally(() => { if (locks.get(file) === next) locks.delete(file); }));
  return next;
};

const fixFileName = (file: string): string => file.replace(/\//g, "__").replace(/:/g, "-");

// Grava em arquivo temporário e renomeia: um desligamento no meio da escrita não corrompe a sessão
const atomicWrite = async (filePath: string, content: string): Promise<void> => {
  const tmp = `${filePath}.${process.pid}.tmp`;
  await fs.writeFile(tmp, content, { encoding: "utf-8", mode: 0o600 });
  await fs.rename(tmp, filePath);
};

const parse = (raw: string): unknown => JSON.parse(isEncrypted(raw) ? decrypt(raw) : raw, BufferJSON.reviver);

// Converte os arquivos em texto da pasta para o formato cifrado
const migrateFolder = async (folder: string): Promise<number> => {
  let migrated = 0;
  const files = (await fs.readdir(folder).catch(() => [] as string[])).filter(f => f.endsWith(".json"));
  for (const name of files) {
    const filePath = path.join(folder, name);
    await withLock(filePath, async () => {
      const raw = await fs.readFile(filePath, "utf-8").catch(() => null);
      if (raw === null || isEncrypted(raw)) return;
      JSON.parse(raw); // só migra JSON válido; arquivo corrompido fica como está
      await atomicWrite(filePath, encrypt(raw));
      migrated += 1;
    });
  }
  return migrated;
};

export const useEncryptedMultiFileAuthState = async (
  folder: string
): Promise<{ state: AuthenticationState; saveCreds: () => Promise<void> }> => {
  await fs.mkdir(folder, { recursive: true, mode: 0o700 });
  const migrated = await migrateFolder(folder);
  if (migrated) logger.info({ folder: path.basename(folder), migrated }, "Sessão WhatsApp: arquivos convertidos para formato cifrado");

  const writeData = (data: unknown, file: string): Promise<void> => {
    const filePath = path.join(folder, fixFileName(file));
    return withLock(filePath, () => atomicWrite(filePath, encrypt(JSON.stringify(data, BufferJSON.replacer))));
  };

  const readData = async (file: string): Promise<any> => {
    const filePath = path.join(folder, fixFileName(file));
    return withLock(filePath, async () => {
      const raw = await fs.readFile(filePath, "utf-8").catch(() => null);
      if (raw === null) return null;
      try {
        return parse(raw);
      } catch (err) {
        logger.error({ err, file }, "Sessão WhatsApp: não foi possível ler arquivo (chave ENCRYPTION_KEY trocada?)");
        return null;
      }
    });
  };

  const removeData = (file: string): Promise<void> => {
    const filePath = path.join(folder, fixFileName(file));
    return withLock(filePath, () => fs.unlink(filePath).catch(() => undefined));
  };

  const creds: AuthenticationCreds = (await readData("creds.json")) || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async <T extends keyof SignalDataTypeMap>(type: T, ids: string[]) => {
          const data: { [id: string]: SignalDataTypeMap[T] } = {};
          await Promise.all(ids.map(async id => {
            let value = await readData(`${type}-${id}.json`);
            if (type === "app-state-sync-key" && value) value = proto.Message.AppStateSyncKeyData.fromObject(value);
            data[id] = value;
          }));
          return data;
        },
        set: async data => {
          const tasks: Promise<void>[] = [];
          for (const category in data) {
            const entries = data[category as keyof SignalDataTypeMap] ?? {};
            for (const id in entries) {
              const value = entries[id];
              const file = `${category}-${id}.json`;
              tasks.push(value ? writeData(value, file) : removeData(file));
            }
          }
          await Promise.all(tasks);
        }
      }
    },
    saveCreds: () => writeData(creds, "creds.json")
  };
};
