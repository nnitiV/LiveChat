// src/sockets/index.ts
import { Server, Socket } from "socket.io";
import * as roomService from "../service/roomService.js";
import { userService } from "../service/userService.js";
import { registerChatHandlers } from "./chatSocket.js";
import { registerRoomHandlers } from "./roomSocket.js";
import { registerCallHandlers, handleCallDisconnect } from "./callSocket.js";
import jwt from "jsonwebtoken";

export interface AccessTokenPayload {
  id: string;
  username: string;
}

export const initializeSockets = (io: Server) => {
  // Runs BEFORE the client receives "connect"
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      const secret = process.env.JWT_SECRET;

      if (!token || typeof token !== "string" || !secret) {
        return next(new Error("Unauthorized socket connection"));
      }

      const payload = jwt.verify(token, secret);
      if (typeof payload === "string" || !payload.sub) {
        return next(new Error("Invalid token payload"));
      }

      const user = await userService.getUserById(payload.sub);
      if (!user) {
        return next(new Error("User not found"));
      }

      socket.data.user = { id: user.id, username: user.username };
      next();
    } catch {
      next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", async (socket: Socket) => {
    const user = socket.data.user;

    // 1. Register all listeners synchronously on tick 0
    registerChatHandlers(io, socket);
    registerRoomHandlers(io, socket);
    registerCallHandlers(io, socket);

    socket.on("disconnect", async (reason) => {
      handleCallDisconnect(io, user.id);

      const activeSockets = await io.in(user.id).fetchSockets();
      if (activeSockets.length === 0) {
        await userService.updateUserStatus(user.id, "OFFLINE");
      }
    });

    // 2. Async room joins & presence run safely after listeners are ready
    try {
      await userService.updateUserStatus(user.id, "ONLINE");
      const rooms = await roomService.ensureDefaultUserRooms({
        roomName: `user_${user.id}`,
        userId: user.id,
        roomId: "",
      });
      socket.join(user.id);
      socket.join(rooms.map((room) => room.id));
    } catch (error) {
      console.error("Error initializing user socket rooms:", error);
    }
  });
};;