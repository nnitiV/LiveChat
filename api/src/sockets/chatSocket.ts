import { Server, Socket } from "socket.io";
import { EditMessageSchema, MessageSchema } from "../types/chat.types.js";
import AppError from "../utils/AppError.js";
import { notifyRoomMembers } from "../service/pushService.js";
import * as roomService from "../service/roomService.js";
import {
  formatMessagesForAi,
  resolveAttachmentsForAi,
  streamAiReply,
} from "../service/aiService.js";

const activeAiStreams = new Map<string, AbortController>();
const AI_SUPPORTED_MIME_PREFIXES = ["image/", "audio/", "video/", "text/"];
const BLOCKED_MIME_TYPES = new Set([
  "text/html",
  "text/javascript",
  "application/x-msdownload",
  "image/svg+xml",
  "application/xhtml+xml",
]);

const AI_RATE_LIMIT_WINDOW_MS = 60_000;
const aiPromptTimestamps = new Map<string, number[]>();
const timer = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of aiPromptTimestamps) {
    const newest = entry[entry.length - 1];
    const stale =
      newest === undefined || now - newest >= AI_RATE_LIMIT_WINDOW_MS;
    if (stale) aiPromptTimestamps.delete(key);
  }
}, AI_RATE_LIMIT_WINDOW_MS);

timer.unref();

const isAiRateLimited = (userId: string, maxPerMinute = 10): boolean => {
  const now = Date.now();
  const recent = (aiPromptTimestamps.get(userId) ?? []).filter(
    (ts) => now - ts < AI_RATE_LIMIT_WINDOW_MS,
  );
  if (recent.length >= maxPerMinute) {
    aiPromptTimestamps.set(userId, recent);
    return true;
  }
  recent.push(now);
  aiPromptTimestamps.set(userId, recent);
  return false;
};

const isAiSupportedMimeType = (mimeType: string): boolean => {
  const normalizedType = mimeType.toLowerCase().split(";")[0].trim();
  return (
    !BLOCKED_MIME_TYPES.has(normalizedType) &&
    (normalizedType === "application/pdf" ||
      AI_SUPPORTED_MIME_PREFIXES.some((prefix) =>
        normalizedType.startsWith(prefix),
      ))
  );
};

// Helper to start a fresh controller for a room
const createStreamController = (roomId: string) => {
  activeAiStreams.get(roomId)?.abort();
  const controller = new AbortController();
  activeAiStreams.set(roomId, controller);
  return controller;
};

export const registerChatHandlers = (io: Server, socket: Socket) => {
  socket.on("chat_message", async (payload, callback) => {
    try {
      const parsed = MessageSchema.safeParse({
        ...payload,
        senderId: socket.data.user.id,
        username: socket.data.user.username,
      });

      if (!parsed.success) {
        callback?.({ success: false, error: parsed.error.issues[0].message });
        return;
      }
      const roomType = await roomService.getRoomTypeForMember(
        parsed.data.roomId,
        parsed.data.senderId,
      );
      if (!roomType) {
        callback?.({
          success: false,
          error: "You are not a member of this room.",
        });
        return;
      }
      if (
        roomType === "AI" &&
        parsed.data.attachments?.some(
          (attachment) => !isAiSupportedMimeType(attachment.mimeType),
        )
      ) {
        callback?.({
          success: false,
          error:
            "The AI Assistant does not support one or more attached file types.",
        });
        return;
      }
      
      const savedMessage = await roomService.sendMessage(parsed.data);

      io.to(parsed.data.roomId).emit("chat_message", savedMessage);
      if (typeof callback === "function") {
        callback({ success: true });
      }

      if (savedMessage.room.type !== "AI") {
        const notificationBody =
          parsed.data.message.trim() ||
          `Sent ${parsed.data.attachments?.length ?? 1} attachment(s)`;
        notifyRoomMembers(
          parsed.data.roomId,
          parsed.data.senderId,
          parsed.data.username,
          notificationBody,
        ).catch(console.error);
      } else {
        const roomId = parsed.data.roomId;
        if (!isAiRateLimited(parsed.data.senderId)) {
          const controller = createStreamController(roomId);
          let fullText = "";

          try {
            io.to(roomId).emit("ai_stream_start", { roomId });
            const history = formatMessagesForAi(
              savedMessage.room.messages.slice(-20),
            );
            if (savedMessage.attachments.length > 0) {
              const attachments = await resolveAttachmentsForAi(
                savedMessage.attachments,
                controller.signal,
              );
              const lastTurn = history[history.length - 1];
              if (lastTurn && lastTurn.role === "user") {
                lastTurn.attachments = attachments;
              } else {
                history.push({ role: "user", content: "", attachments });
              }
            }
            for await (const chunk of streamAiReply(
              history,
              controller.signal,
            )) {
              fullText += chunk;
              io.to(roomId).emit("ai_stream_chunk", { roomId, chunk });
            }
          } catch (aiError) {
            if (!controller.signal.aborted) {
              console.error("AI stream failed:", aiError);
              io.to(roomId).emit("ai_stream_error", {
                roomId,
                error: "AI failed to respond.",
              });
            }
          } finally {
            if (activeAiStreams.get(roomId) === controller) {
              activeAiStreams.delete(roomId);
            }

            if (fullText.trim().length > 0) {
              try {
                const savedAiMessage = await roomService.sendMessage({
                  roomId,
                  senderId: parsed.data.senderId,
                  username: "AI Assistant",
                  message: fullText.trim(),
                  isAi: true,
                });
                io.to(roomId).emit("ai_stream_end", {
                  roomId,
                  message: savedAiMessage,
                });
              } catch (saveError) {
                console.error("Failed to persist AI message:", saveError);
                io.to(roomId).emit("ai_stream_error", {
                  roomId,
                  error: "Failed to save AI response.",
                });
              }
            } else if (controller.signal.aborted) {
              io.to(roomId).emit("ai_stream_error", { roomId, error: "" });
            }
          }
        } else {
          io.to(roomId).emit("ai_stream_error", {
            roomId,
            error:
              "Rate limit reached. Please wait a minute before sending another AI prompt.",
          });
          return;
        }
      }
    } catch (error) {
      console.error("Message failed:", error);

      if (typeof callback === "function") {
        const errorMessage =
          error instanceof AppError ? error.message : "Failed to save message.";
        callback({ success: false, error: errorMessage });
      }
    }
  });
  socket.on("edit_message", async (payload, callback) => {
    try {
      const userId = socket.data.user.id;
      if (!userId) {
        callback?.({ success: false, error: "User not authenticated" });
        return;
      }
      const parsed = EditMessageSchema.safeParse(payload);
      if (parsed.success) {
        const updatedMessage = await roomService.editMessage(
          parsed.data.roomId,
          parsed.data.messageId,
          userId,
          parsed.data.newMessage,
        );
        io.to(updatedMessage.roomId).emit("message_edited", {
          roomId: updatedMessage.roomId,
          id: updatedMessage.id,
          message: updatedMessage.message,
          isEdited: true,
        });
        callback?.({
          success: true,
          message: {
            roomId: updatedMessage.roomId,
            id: updatedMessage.id,
            message: updatedMessage.message,
            isEdited: true,
          },
        });
      } else {
        callback?.({ success: false, error: "Invalid message data" });
      }
    } catch (error) {
      console.error("Error editing message:", error);
      callback?.({
        success: false,
        error:
          error instanceof AppError ? error.message : "Failed to edit message",
      });
    }
  });
  socket.on("read_message", async (messagesIdsToRead, roomId) => {
    if (
      !Array.isArray(messagesIdsToRead) ||
      !messagesIdsToRead.length ||
      typeof roomId !== "string"
    )
      return;
    try {
      const userId = socket.data.user.id;
      await roomService.readMessages(messagesIdsToRead, roomId, userId);
      io.to(roomId).emit("messages_read", {
        roomId,
        userId,
        messageIds: messagesIdsToRead,
      });
    } catch (error) {
      console.error("Failed to mark messages as read:", error);
    }
  });
  socket.on("typing", async (roomId, isTyping) => {
    try {
      const userId = socket.data.user.id;
      await roomService.updateTypingStatus(roomId, userId, isTyping);
      socket.to(roomId).emit("typing", { userId, roomId, isTyping });
    } catch (error) {
      console.error("Failed to update typing status:", error);
    }
  });
  socket.on(
    "fetch_history",
    async (roomId: string, cursorId: string, callback) => {
      try {
        const userId = socket.data.user.id;

        // Fetch the older messages
        const historicalMessages = await roomService.fetchMessageHistory(
          roomId,
          cursorId,
          userId,
        );

        // Send them back to the specific client that requested them
        if (typeof callback === "function") {
          callback({ success: true, messages: historicalMessages });
        }
      } catch (error) {
        console.error("Failed to fetch history:", error);
        if (typeof callback === "function") {
          callback({
            success: false,
            error: "Failed to load older messages.",
            messages: [],
          });
        }
      }
    },
  );
  socket.on("stop_ai_stream", async (payload: string | { roomId?: string }) => {
    try {
      const roomId = typeof payload === "string" ? payload : payload?.roomId;
      if (
        typeof roomId === "string" &&
        roomId.trim().length > 0 &&
        (await roomService.checkIfUserIsInRoom(roomId, socket.data.user.id))
      ) {
        const controller = activeAiStreams.get(roomId);
        if (controller) {
          controller.abort();
          io.to(roomId).emit("ai_stream_aborted", { roomId });
        }
      }
    } catch (error) {
      console.error("Message failed:", error);
    }
  });
};
export const abortAllAiStreams = () => {
  for (const controller of activeAiStreams.values()) {
    controller.abort();
  }
  activeAiStreams.clear();
};