import { useGlobalSocket } from "@/providers/SocketProvider";
import { useChatStore } from "@/store/useChatStore";
import { useUserStore } from "@/store/useUserStore";
import { Message, Room } from "@/types/chat.type";
import { useEffect } from "react";

export default function useChatListener() {
  const socket = useGlobalSocket();
  const user = useUserStore((state) => state.user);
  const activeRoom = useChatStore((state) => state.activeRoom);
  const {
    addMessage,
    setActiveRoom,
    addRoom,
    updateRoom,
    setRooms,
    removeRoom,
    updateTypingStatus,
    markMessagesAsRead,
    updateMessage,
    startAiStream,
    appendAiChunk,
    finishAiStream,
    clearAiStream,
  } = useChatStore.getState();
  useEffect(() => {
    socket?.on("chat_message", (msg: Message) => {
      const currentActiveRoomId = useChatStore.getState().activeRoom?.id;
      const isViewingRoom =
        msg.roomId === currentActiveRoomId &&
        document.visibilityState === "visible";

      addMessage(msg, isViewingRoom || msg.userIdRead.includes(user?.id ?? ""));

      if (isViewingRoom && msg.id && !msg.userIdRead.includes(user?.id ?? "")) {
        socket?.emit("read_message", [msg.id], msg.roomId);
      }
    });

    socket?.on("join_room", (room) => {
      updateRoom(room);
    });

    socket?.on("private_message", (msg: Message) => {
      addMessage(msg, !!msg.userIdRead.find((id) => id === user?.id));
    });

    socket?.on("chat_request", (room) => {
      if (room.senderId === user?.id) setActiveRoom(room);
      addRoom(room);
    });

    socket?.on("recover", (rooms: Room[]) => {
      setActiveRoom(rooms[0]);
      setRooms(rooms);
    });

    socket?.on("kick_user", (userId: string, room: Room) => {
      const { activeRoom: currentActive, rooms: currentRooms } =
        useChatStore.getState();

      if (user?.id === userId) {
        removeRoom(room.id);
        if (currentActive?.id === room.id) {
          const nextRoom =
            currentRooms.filter((r) => r.id !== room.id)[0] || null;
          setActiveRoom(nextRoom);
        }
      } else if (room.members?.some((member) => member.userId === user?.id)) {
        updateRoom(room);
        if (currentActive?.id === room.id) {
          setActiveRoom(room);
        }
      }
    });

    socket?.on("start_private_chat", (privateRoom: Room) => {
      addRoom(privateRoom);
    });

    socket?.on("accept_request", (room: Room) => {
      updateRoom(room);
    });

    socket?.on("promote_user", (room: Room) => {
      updateRoom(room);
    });

    socket?.on("demote_user", (room: Room) => {
      updateRoom(room);
    });

    socket?.on("update_room", (room) => updateRoom(room));

    socket?.on("typing", ({ userId, roomId, isTyping }) => {
      updateTypingStatus(roomId, userId, isTyping);
    });
    socket?.on("messages_read", ({ roomId, userId, messageIds }) =>
      markMessagesAsRead(roomId, userId, messageIds, user?.id),
    );
    socket?.on("message_edited", ({ roomId, id, message, isEdited }) =>
      updateMessage(id, roomId, message, isEdited),
    );
    socket?.on("ai_stream_start", ({ roomId }: { roomId: string }) =>
      startAiStream(roomId),
    );
    socket?.on(
      "ai_stream_chunk",
      ({ roomId, chunk }: { roomId: string; chunk: string }) =>
        appendAiChunk(roomId, chunk),
    );
    socket?.on(
      "ai_stream_end",
      ({ roomId, message }: { roomId: string; message: Message }) =>
        finishAiStream(roomId, message),
    );
    socket?.on(
      "ai_stream_error",
      ({ roomId, error }: { roomId: string; error: string }) => {
        clearAiStream(roomId);
        if (error) alert(error);
      },
    );
    socket?.on("ai_stream_aborted", ({ roomId }: { roomId: string }) =>
      clearAiStream(roomId),
    );

    return () => {
      socket?.off("chat_message");
      socket?.off("join_room");
      socket?.off("private_message");
      socket?.off("chat_request");
      socket?.off("recover");
      socket?.off("accept_request");
      socket?.off("kick_user");
      socket?.off("start_private_chat");
      socket?.off("promote_user");
      socket?.off("demote_user");
      socket?.off("update_room");
      socket?.off("typing");
      socket?.off("messages_read");
      socket?.off("message_edited");
      socket?.off("ai_stream_start");
      socket?.off("ai_stream_chunk");
      socket?.off("ai_stream_end");
      socket?.off("ai_stream_error");
      socket?.off("ai_stream_aborted");
    };
  }, [
    addMessage,
    addRoom,
    markMessagesAsRead,
    removeRoom,
    setActiveRoom,
    setRooms,
    socket,
    user?.id,
    startAiStream,
    appendAiChunk,
    finishAiStream,
    clearAiStream,
    updateMessage,
    updateRoom,
    updateTypingStatus,
  ]);
  useEffect(() => {
    if (!socket || !user?.id || !activeRoom?.id) return;

    const markVisibleRoomRead = () => {
      if (document.visibilityState !== "visible") return;

      const unreadIds = useChatStore.getState().activeRoom?.messages
        .filter((m) => m.id && !m.userIdRead?.includes(useUserStore.getState().user?.id || ""))
        .map((m) => m.id as string);

      if (unreadIds && unreadIds.length > 0) {
        socket.emit("read_message", unreadIds, activeRoom?.id);
        markMessagesAsRead(activeRoom?.id || "", useUserStore.getState().user?.id || "", unreadIds, useUserStore.getState().user?.id || "");
      }
    };

    markVisibleRoomRead();
    window.addEventListener("focus", markVisibleRoomRead);
    document.addEventListener("visibilitychange", markVisibleRoomRead);

    return () => {
      window.removeEventListener("focus", markVisibleRoomRead);
      document.removeEventListener("visibilitychange", markVisibleRoomRead);
    };
  }, [
    markMessagesAsRead,
    socket,
    activeRoom?.id,
    activeRoom?.messages,
    user?.id,
  ]);
}
