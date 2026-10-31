import { env } from "../config/env.js";

// Origens (endereços do frontend) que podem chamar a API e o Socket.IO com cookies.
// - FRONTEND_URL: uma ou mais URLs separadas por vírgula (ex.: https://app.seudominio.com)
// - ALLOW_LAN_ORIGINS=true: aceita também o frontend aberto por IP da rede local (192.168.x.x,
//   10.x.x.x, 172.16-31.x.x) ou localhost, em qualquer porta. Útil para outros computadores do
//   escritório acessarem pelo IP desta máquina. Não libera endereços da internet.
const configured = env.frontendUrl.split(",").map(u => u.trim().replace(/\/+$/, "")).filter(Boolean);
const allowLan = process.env.ALLOW_LAN_ORIGINS === "true";

const isPrivateHost = (host: string): boolean => {
  if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || a === 127;
};

export const isAllowedOrigin = (origin: string | undefined): boolean => {
  if (!origin) return true; // chamadas sem navegador (curl, webhooks, apps)
  const normalized = origin.replace(/\/+$/, "");
  if (configured.includes(normalized)) return true;
  if (!allowLan) return false;
  try {
    const url = new URL(normalized);
    return (url.protocol === "http:" || url.protocol === "https:") && isPrivateHost(url.hostname);
  } catch {
    return false;
  }
};

// Formato aceito pelo pacote cors e pelo Socket.IO
export const corsOrigin = (origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void): void => {
  cb(null, isAllowedOrigin(origin));
};
