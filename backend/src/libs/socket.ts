import { Server as HttpServer } from "http";
import { Server as HttpsServer } from "https";
import { Server, Socket } from "socket.io";
import jwt from "jsonwebtoken";
import authConfig from "../config/auth.js";
import { corsOrigin } from "../helpers/Origins.js";
import User from "../models/User.js";
import logger from "../utils/logger.js";

let io: Server;

interface TokenPayload { id: number; profile: string; companyId: number; super: boolean }

// Um namespace por empresa ("/{companyId}"), como no Whaticket SaaS.
// Rooms: status de ticket ("open", "pending", "closed", "group"), "notification",
// uuid do ticket aberto na tela (joinChatBox) e "user-{id}".
export const initIO = (httpServer: HttpServer | HttpsServer): Server => {
  io = new Server(httpServer, {
    cors: { origin: corsOrigin, credentials: true }
  });

  const companies = io.of(/^\/\d+$/);

  companies.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    try {
      const decoded = jwt.verify(String(token), authConfig.secret, { algorithms: ["HS256"] }) as TokenPayload;
      const nsCompany = Number(socket.nsp.name.slice(1));
      if (decoded.companyId !== nsCompany) return next(new Error("ERR_NO_PERMISSION"));
      socket.data.user = decoded;
      return next();
    } catch {
      return next(new Error("ERR_SESSION_EXPIRED"));
    }
  });

  companies.on("connection", async (socket: Socket) => {
    const { id: userId } = socket.data.user as TokenPayload;
    socket.join(`user-${userId}`);
    await User.update({ online: true }, { where: { id: userId } }).catch(() => undefined);
    emitToCompany(socket.data.user.companyId, `company-${socket.data.user.companyId}-user`, {
      action: "update-online", userId, online: true
    });

    socket.on("joinChatBox", (ticketId: string) => socket.join(String(ticketId)));
    socket.on("leaveChatBox", (ticketId: string) => socket.leave(String(ticketId)));
    socket.on("joinNotification", () => socket.join("notification"));
    socket.on("leaveNotification", () => socket.leave("notification"));
    socket.on("joinTickets", (status: string) => socket.join(status));
    socket.on("leaveTickets", (status: string) => socket.leave(status));
    socket.on("userStatus", async () => {
      await User.update({ online: true }, { where: { id: userId } }).catch(() => undefined);
    });

    socket.on("disconnect", async () => {
      const remaining = await socket.nsp.in(`user-${userId}`).fetchSockets();
      if (remaining.length === 0) {
        await User.update({ online: false }, { where: { id: userId } }).catch(() => undefined);
        emitToCompany(socket.data.user.companyId, `company-${socket.data.user.companyId}-user`, {
          action: "update-online", userId, online: false
        });
      }
    });
  });

  logger.info("Socket.IO inicializado");
  return io;
};

export const getIO = (): Server => {
  if (!io) throw new Error("Socket.IO não inicializado");
  return io;
};

export const emitToCompany = (companyId: number, event: string, payload: unknown): void => {
  getIO().of(`/${companyId}`).emit(event, payload);
};

export const emitToRooms = (companyId: number, rooms: string[], event: string, payload: unknown): void => {
  if (!rooms.length) return;
  getIO().of(`/${companyId}`).to(rooms).emit(event, payload);
};
