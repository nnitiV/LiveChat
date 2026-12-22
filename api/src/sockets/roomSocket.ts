import { Server, Socket } from "socket.io";
import * as roomService from "../service/roomService.js";
import AppError from "../utils/AppError.js";

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof AppError ? error.message : fallback;

const acknowledge = (callback: unknown, response: unknown) => {
  if (typeof callback === "function") callback(response);
};

export const registerRoomHandlers = (io: Server, socket: Socket) => {
  socket.on("get_my_active_rooms", async (callback) => {
    try {
      const rooms = await roomService.getActiveRoomsByUserId(socket.data.user.id);
      acknowledge(callback, rooms);
    } catch (error) {
      console.error("Failed to get active rooms:", error);
      acknowledge(callback, {
        error: getErrorMessage(error, "Failed to get active rooms."),
      });
    }
  });
  socket.on("create_new_room", async (roomName, userId, callback) => {
    try {
      if (String(roomName).startsWith("user") || String(roomName).startsWith("ai")) {
        acknowledge(callback, { error: "Invalid room name." });
        return;
      }

      const joinedRoom = await roomService.createRoom({
        roomName,
        userId,
        roomId: "",
      });

      socket.join(joinedRoom.id);
      acknowledge(callback, {
        id: joinedRoom.id,
        name: roomName,
        type: "PUBLIC",
        status: "ACTIVE",
        members: joinedRoom.members,
        messages: joinedRoom.messages,
      });
    } catch (error) {
      console.error("Failed to create room:", error);
      acknowledge(callback, {
        error: getErrorMessage(error, "Failed to create room."),
      });
    }
  });
  socket.on("join_room", async (roomId, userId, callback) => {
    try {
      if (String(roomId).startsWith("user")) {
        acknowledge(callback, { error: "Invalid room ID." });
        return;
      }

      const joinedRoom = await roomService.joinRoom({
        roomId,
        userId,
        roomName: "",
      });
      socket.join(joinedRoom.id);
      io.to(joinedRoom.id).emit("join_room", joinedRoom);
      acknowledge(callback, {
        id: joinedRoom.id,
        name: joinedRoom.name,
        type: "PUBLIC",
        status: "ACTIVE",
        members: joinedRoom.members,
        messages: joinedRoom.messages,
      });
    } catch (error) {
      console.error("Failed to join room:", error);
      acknowledge(callback, {
        error: getErrorMessage(error, "Failed to join room."),
      });
    }
  });
  socket.on("kick_user", async (adminId, kickedUserId, roomId, callback) => {
    try {
      const { room, kickedUser } = await roomService.kickUser(
        adminId,
        kickedUserId,
        roomId,
      );
      socket.to(room.id).emit("kick_user", kickedUser.userId, room);
      socket.in(kickedUser.userId).socketsLeave(room.id);
      acknowledge(callback, room);
    } catch (error) {
      console.error("Failed to kick user:", error);
      acknowledge(callback, {
        error: getErrorMessage(error, "Failed to kick user."),
      });
    }
  });
  socket.on("leave_room", async (roomId, callBack) => {
    try {
      const room = await roomService.leaveRoom(
        roomId,
        socket.handshake.auth.user.id,
      );
      socket.in(socket.handshake.auth.user.id).socketsLeave(room.id);
      socket.to(room.id).emit("update_room", room);
      acknowledge(callBack, room.id);
    } catch (error) {
      console.error("Failed to leave room:", error);
      acknowledge(callBack, {
        error: getErrorMessage(error, "Failed to leave room."),
      });
    }
  });
  socket.on("start_private_chat", async (query, callback) => {
    try {
      const privateRoom = await roomService.startPrivateChat(
        query,
        socket.handshake.auth.user.id,
      );
      privateRoom.members.map((member) => {
        io.in(member.user.id).socketsJoin(privateRoom.id);
      });
      const socketsInRoom = await io.in(privateRoom.id).fetchSockets();
      socket.to(privateRoom.id).emit("start_private_chat", privateRoom);
      acknowledge(callback, { error: null, room: privateRoom });
    } catch (error) {
      console.error("Failed to start private chat:", error);
      acknowledge(callback, {
        error: getErrorMessage(error, "Failed to start private chat."),
        room: null,
      });
    }
  });
  socket.on("accept_request", async (roomId, callback) => {
    try {
      const room = await roomService.acceptRequest(roomId);
      socket.to(room.id).emit("accept_request", room);
      acknowledge(callback, room);
    } catch (error) {
      console.error("Failed to accept request:", error);
      acknowledge(callback, {
        error: getErrorMessage(error, "Failed to accept request."),
      });
    }
  });
  socket.on("promote_user", async (userId, roomId) => {
    try {
      const { room, message } = await roomService.promoteUser(
        userId,
        roomId,
        socket.handshake.auth.user.id,
      );
      io.to(room.id).emit("promote_user", room);
      io.to(message.roomId).emit("chat_message", message);
    } catch (error) {
      console.error("Failed to promote user:", error);
    }
  });
  socket.on("demote_user", async (userId, roomId) => {
    try {
      const { room, message } = await roomService.demoteUser(
        userId,
        roomId,
        socket.handshake.auth.user.id,
      );
      io.to(room.id).emit("demote_user", room);
      io.to(message.roomId).emit("chat_message", message);
    } catch (error) {
      console.error("Failed to demote user:", error);
    }
  });
};
