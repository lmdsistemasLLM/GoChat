import { io } from "socket.io-client";
import { BACKEND_URL, getToken } from "./api";

// Um socket por empresa: namespace "/{companyId}"
let socket = null;
let currentCompany = null;

export const getSocket = companyId => {
  if (socket && currentCompany === companyId) return socket;
  if (socket) socket.disconnect();
  currentCompany = companyId;
  socket = io(`${BACKEND_URL}/${companyId}`, {
    transports: ["websocket", "polling"],
    auth: cb => cb({ token: getToken() }),
    reconnection: true,
    reconnectionDelay: 2000
  });
  return socket;
};

export const disconnectSocket = () => {
  if (socket) socket.disconnect();
  socket = null;
  currentCompany = null;
};
