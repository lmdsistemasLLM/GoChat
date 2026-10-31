import axios from "axios";

// Backend: REACT_APP_BACKEND_URL (produção) ou o mesmo endereço pelo qual esta página foi aberta, na
// porta 8080. Assim quem abre http://192.168.x.x:3000 na rede usa http://192.168.x.x:8080 sozinho.
export const BACKEND_URL =
  import.meta.env.REACT_APP_BACKEND_URL || `${window.location.protocol}//${window.location.hostname}:8080`;

// Mídias vêm do backend como caminho relativo (/public/...): completa com o endereço do backend
export const mediaUrl = path => (path && path.startsWith("/public/") ? `${BACKEND_URL}${path}` : path || null);

const api = axios.create({ baseURL: BACKEND_URL, withCredentials: true });

export const openApi = axios.create({ baseURL: BACKEND_URL });

// O access token (15 min) fica só na memória da aba: um script injetado na página não acha o
// token no localStorage. Ao abrir/recarregar a página, a sessão é restaurada pelo cookie httpOnly
// de refresh (POST /auth/refresh_token), que scripts também não conseguem ler.
let accessToken = null;

// Versões antigas guardavam o token no localStorage: remove a cópia que tiver ficado
try {
  localStorage.removeItem("token");
} catch {
  /* modo privado */
}

export const getToken = () => accessToken;

export const setToken = token => {
  accessToken = token || null;
  if (token) api.defaults.headers.Authorization = `Bearer ${token}`;
  else delete api.defaults.headers.Authorization;
};

// Renovação automática do access token via cookie de refresh (POST /auth/refresh_token)
let refreshing = null;
const listeners = new Set();
export const onAuthLost = fn => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

api.interceptors.response.use(
  response => response,
  async error => {
    const original = error.config;
    const status = error.response?.status;
    const isAuthCall = original?.url?.includes("/auth/");
    const expired = error.response?.data?.error === "ERR_SESSION_EXPIRED";
    if ((status === 401 || status === 403) && expired && !original._retry && !isAuthCall && getToken()) {
      original._retry = true;
      try {
        refreshing = refreshing || api.post("/auth/refresh_token");
        const { data } = await refreshing;
        setToken(data.token);
        original.headers.Authorization = `Bearer ${data.token}`;
        return api(original);
      } catch (refreshError) {
        setToken(null);
        listeners.forEach(fn => fn());
        return Promise.reject(refreshError);
      } finally {
        refreshing = null;
      }
    }
    return Promise.reject(error);
  }
);

export default api;
