import { Server, Socket } from "socket.io";
import { userService } from "../service/userService.js";

interface ActiveCall {
  roomId: string;
  isGroup: boolean;
  participants: Set<string>;
  disconnectTimers: Map<string, NodeJS.Timeout>;
}

const activeCalls = new Map<string, ActiveCall>();

const removeUserFromCall = (roomId: string, userId: string, io: Server) => {
  const call = activeCalls.get(roomId);
  if (!call) return;

  call.participants.delete(userId);
  const timer = call.disconnectTimers.get(userId);
  if (timer) {
    clearTimeout(timer);
    call.disconnectTimers.delete(userId);
  }

  if (call.participants.size === 0) {
    call.disconnectTimers.forEach((t) => clearTimeout(t));
    activeCalls.delete(roomId);
    if (!call.isGroup) {
      io.to(roomId).emit("call_ended");
    } else {
      io.to(roomId).emit("group_call_ended", { roomId });
    }
  } else {
    io.to(roomId).emit("user_left_call", { userId });
  }
};

export const registerCallHandlers = (io: Server, socket: Socket) => {
  socket.on("call_offer", ({ roomId, targetUserId, isGroup, offer }) => {
    // Broadcast to the room (excluding the caller)
    const call = activeCalls.get(roomId);
    const callerId = socket.data.user.id;
    if (!callerId) return;
    if (call) {
      call.participants.add(callerId);
    } else {
      activeCalls.set(roomId, {
        roomId,
        isGroup: isGroup,
        participants: new Set([callerId]),
        disconnectTimers: new Map(),
      });
    }
    const recipient = targetUserId ?? roomId;
    socket.to(recipient).emit("receive_call_offer", {
      roomId,
      callerId,
      callerName: socket.data.user.id.username,
      isGroup,
      offer,
    });
  });
  socket.on("call_answer", ({ roomId, targetUserId, answer }) => {
    const call = activeCalls.get(roomId);
    if (!call) {
      console.warn(`No active call found for roomId: ${roomId}`);
      return;
    }
    const userId = socket.data.user.id;
    if (!userId) return;
    call.participants.add(userId);
    const recipient = targetUserId ?? roomId;
    socket
      .to(recipient)
      .emit("receive_call_answer", { senderId: userId, answer });
  });
  socket.on("ice_candidate", ({ roomId, targetUserId, candidate }) => {
    const recipient = targetUserId ?? roomId;
    const userId = socket.data.user.id;
    if (!userId) return;
    socket
      .to(recipient)
      .emit("receive_ice_candidate", { senderId: userId, candidate });
  });
  socket.on("join_group_call", ({ roomId }, callback) => {
    const call = activeCalls.get(roomId);
    const userId = socket.data.user.id;
    if (!userId) return;
    if (call) {
      const existingParticipants = Array.from(call.participants).filter(
        (id) => id !== userId,
      );
      call.participants.add(userId);
      clearTimeout(call.disconnectTimers.get(userId)); // Clear any existing disconnect timer for this user
      call.disconnectTimers.delete(userId); // Clear any existing disconnect timer for this user
      socket.join(roomId);
      callback?.({ success: true, existingParticipants });
    } else {
      activeCalls.set(roomId, {
        roomId,
        isGroup: true,
        participants: new Set([userId]),
        disconnectTimers: new Map(),
      });
      socket.join(roomId);
      socket
        .to(roomId)
        .emit("group_call_started", {
          roomId,
          userId,
          starterName: socket.data.user.id.username,
        });
      callback?.({
        success: true,
        existingParticipants: [],
      });
    }
  });
  socket.on("end_call", ({ roomId }) => {
    const call = activeCalls.get(roomId);
    const userId = socket.data.user.id;
    if (!userId) return;
    if (call) {
      if (call.isGroup) {
        call.participants.delete(userId);
        clearTimeout(call.disconnectTimers.get(userId));
        call.disconnectTimers.delete(userId);
        if (call.participants.size === 0) {
          activeCalls.delete(roomId);
          io.to(roomId).emit("group_call_ended", { roomId });
        }
        socket.to(roomId).emit("user_left_call", { userId });
      } else {
        activeCalls.delete(roomId);
        socket.to(roomId).emit("call_ended");
      }
    }
  });
  socket.on("check_active_call", () => {
    const userId = socket.data.user.id;
    if (!userId) return;

    activeCalls.forEach((call, roomId) => {
      if (call.participants.has(userId)) {
        const timer = call.disconnectTimers.get(userId);
        if (timer) {
          clearTimeout(timer);
          call.disconnectTimers.delete(userId);
        }
        const existingParticipants = Array.from(call.participants).filter(
          (id) => id !== userId,
        );
        // Send the room info back so the client can rejoin
        socket.join(roomId);
        socket.emit("active_call_found", {
          roomId,
          isGroup: call.isGroup,
          existingParticipants,
        });
      }
    });
  });
  socket.on("rejoin_call_offer", ({ roomId, targetUserId, offer }) => {
    const userId = socket.data.user.id;
    if (!userId) return;
    const recipient = targetUserId ?? roomId;
    socket.to(recipient).emit("receive_rejoin_offer", {
      roomId,
      senderId: userId,
      offer,
    });
  });
};

export const handleCallDisconnect = (io: Server, userId: string) => {
  activeCalls.forEach((call, roomId) => {
    if (call.participants.has(userId)) {
      io.to(roomId).emit("peer_reconnecting", { roomId, userId });

      const existing = call.disconnectTimers.get(userId);
      if (existing) clearTimeout(existing);

      const timer = setTimeout(() => {
        removeUserFromCall(roomId, userId, io);
      }, 30000);

      call.disconnectTimers.set(userId, timer);
    }
  });
};