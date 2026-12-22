import { Message, Room, RoomType } from "@/types/chat.type";
import { create } from "zustand";

interface ChatStore {
  rooms: Room[];
  activeRoom: Room | null;
  streamingReplies: Record<string, { content: string; isStreaming: boolean }>;
  setActiveRoom: (room: Room) => void;
  addRoom: (room: Room) => void;
  getPrivateRoomByUserId: (userId: string) => Room | undefined;
  getRoomByRoomId: (roomId: string) => Room | undefined;
  updateRoom: (room: Room) => void;
  setRooms: (rooms: Room[]) => void;
  addMessage: (message: Message, isFromMyself: boolean) => void;
  prependMessages: (roomId: string, olderMessages: Message[]) => void;
  updateMessages: (
    roomId: string,
    messages: Message[],
    readCount?: number,
  ) => void;
  updateMessage: (
    id: string,
    roomId: string,
    message: string,
    isEdited?: boolean,
  ) => void;
  removeRoom: (roomId: string) => void;
  updateTypingStatus: (
    roomId: string,
    userId: string,
    isTyping: boolean,
  ) => void;
  markMessagesAsRead: (
    roomId: string,
    readerId: string,
    messageIds: string[],
    currentUserId?: string,
  ) => void;
  startAiStream: (roomId: string) => void;
  appendAiChunk: (roomId: string, chunk: string) => void;
  finishAiStream: (roomId: string, message: Message) => void;
  clearAiStream: (roomId: string) => void;
}

const appendMessageToRooms = (
  state: Pick<ChatStore, "rooms" | "activeRoom">,
  message: Message,
  isRead: boolean,
) => {
  const roomIndex = state.rooms.findIndex((r) => r.id === message.roomId);
  if (roomIndex === -1) return state;

  const roomToUpdate = state.rooms[roomIndex];
  const updatedRoom: Room = {
    ...roomToUpdate,
    messages: [...roomToUpdate.messages, message],
    unreadMessagesCount:
      isRead || state.activeRoom?.id === message.roomId
        ? 0
        : roomToUpdate.unreadMessagesCount + 1,
  };

  const remainingRooms = state.rooms.filter((r) => r.id !== message.roomId);

  return {
    rooms: [updatedRoom, ...remainingRooms],
    activeRoom:
      state.activeRoom?.id === updatedRoom.id
        ? updatedRoom
        : state.activeRoom,
  };
};

export const useChatStore = create<ChatStore>((set, get) => ({
  rooms: [],
  activeRoom: null,
  streamingReplies: {},
  setActiveRoom: (room: Room) => set(() => ({ activeRoom: room })),
  addRoom: (room: Room) => set((state) => ({ rooms: [...state.rooms, room] })),
  getPrivateRoomByUserId: (userId: string) => {
    const state = get();
    return state.rooms.find(
      (room) =>
        room.type === RoomType.PRIVATE &&
        room.members?.some((member) => member.userId === userId),
    );
  },
  getRoomByRoomId: (roomId: string) => {
    const state = get();
    return state.rooms.find((room) => room.id === roomId);
  },
  updateRoom: (room: Room) =>
    set((state) => ({
      rooms: state.rooms.map((r) => (r.id === room.id ? room : r)),
      activeRoom: state.activeRoom?.id === room.id ? room : state.activeRoom,
    })),
  setRooms: (rooms: Room[]) => set(() => ({ rooms })),
  addMessage: (message, isRead) =>
    set((state) => {
      const roomIndex = state.rooms.findIndex((r) => r.id === message.roomId);
      if (roomIndex === -1) return state;

      const roomToUpdate = state.rooms[roomIndex];

      // Add the new message
      const updatedRoom = {
        ...roomToUpdate,
        messages: [...roomToUpdate.messages, message],
        // Increment unread count if it's not the active room or not read
        unreadMessagesCount:
          isRead || state.activeRoom?.id === message.roomId
            ? 0
            : roomToUpdate.unreadMessagesCount + 1,
      };

      // Remove the old room and put the updated one at the very top (index 0)
      const remainingRooms = state.rooms.filter((r) => r.id !== message.roomId);

      return {
        rooms: [updatedRoom, ...remainingRooms],
        // Also update activeRoom reference if you are currently looking at it
        activeRoom:
          state.activeRoom?.id === updatedRoom.id
            ? updatedRoom
            : state.activeRoom,
      };
    }),
  prependMessages: (roomId, olderMessages) => {
    set((state) => {
      // If there are no messages to prepend, do nothing
      if (!olderMessages.length) return state;

      return {
        rooms: state.rooms.map((room) => {
          if (room.id !== roomId) return room;
          return {
            ...room,
            // Put the older messages at the start of the array
            messages: [...olderMessages, ...room.messages],
          };
        }),
        activeRoom:
          state.activeRoom?.id === roomId
            ? {
                ...state.activeRoom,
                messages: [...olderMessages, ...state.activeRoom.messages],
              }
            : state.activeRoom,
      };
    });
  },
  removeRoom: (roomId: string) => {
    set((state) => ({
      rooms: state.rooms.filter((room) => room.id !== roomId),
    }));
  },
  updateMessages: (roomId, messages, readCount) => {
    const messageMap = new Map(messages.map((msg) => [msg.id, msg]));
    set((state) => ({
      rooms: state.rooms.map((room) => {
        if (room.id !== roomId) return room;
        return {
          ...room,
          messages: room.messages.map(
            (message) => messageMap.get(message.id) || message,
          ),
          unreadMessagesCount:
            readCount !== undefined ? readCount : room.unreadMessagesCount,
        };
      }),
      activeRoom:
        state.activeRoom?.id === roomId
          ? {
              ...state.activeRoom,
              messages: state.activeRoom.messages.map(
                (message) => messageMap.get(message.id) || message,
              ),
            }
          : state.activeRoom,
    }));
  },
  updateMessage: (id, roomId, message, isEdited) => {
    const updateRoomMessage = (room: Room): Room => ({
      ...room,
      messages: room.messages.map((msg) =>
        msg.id === id
          ? { ...msg, message, ...(isEdited !== undefined && { isEdited }) }
          : msg,
      ),
    });

    set((state) => ({
      rooms: state.rooms.map((room) =>
        room.id === roomId ? updateRoomMessage(room) : room,
      ),
      activeRoom:
        state.activeRoom?.id === roomId
          ? updateRoomMessage(state.activeRoom)
          : state.activeRoom,
    }));
  },
  updateTypingStatus: (roomId: string, userId: string, isTyping: boolean) => {
    set((state) => {
      const normalizeTypingUsers = (
        typingUsers?: Room["typingUsers"],
      ): string[] =>
        (typingUsers || []).map((typingUser) =>
          typeof typingUser === "string" ? typingUser : typingUser.userId,
        );

      return {
        rooms: state.rooms.map((room) => {
          if (room.id !== roomId) return room;

          const currentTyping = normalizeTypingUsers(room.typingUsers);
          const newTyping = isTyping
            ? Array.from(new Set([...currentTyping, userId]))
            : currentTyping.filter((id) => id !== userId);

          return {
            ...room,
            typingUsers: newTyping as unknown as Room["typingUsers"],
          } as Room;
        }),
        activeRoom:
          state.activeRoom?.id === roomId
            ? ({
                ...state.activeRoom,
                typingUsers: (() => {
                  const currentTyping = normalizeTypingUsers(
                    state.activeRoom.typingUsers,
                  );
                  const newTyping = isTyping
                    ? Array.from(new Set([...currentTyping, userId]))
                    : currentTyping.filter((id) => id !== userId);

                  return newTyping as unknown as Room["typingUsers"];
                })(),
              } as Room)
            : state.activeRoom,
      };
    });
  },
  markMessagesAsRead: (roomId, readerId, messageIds, currentUserId) =>
    set((state) => {
      const targetIds = new Set(messageIds);
      const isSelf = Boolean(currentUserId && readerId === currentUserId);

      const updateRoomMessages = (room: Room): Room => {
        let newlyReadBySelf = 0;

        const updatedMessages = room.messages.map((msg) => {
          if (!msg.id || !targetIds.has(msg.id)) return msg;

          const alreadyRead = msg.userIdRead?.includes(readerId) ?? false;
          if (isSelf && !alreadyRead) newlyReadBySelf += 1;

          return alreadyRead
            ? msg
            : { ...msg, userIdRead: [...(msg.userIdRead ?? []), readerId] };
        });

        return {
          ...room,
          messages: updatedMessages,
          unreadMessagesCount: isSelf
            ? Math.max(0, room.unreadMessagesCount - newlyReadBySelf)
            : room.unreadMessagesCount,
        };
      };

      return {
        rooms: state.rooms.map((r) =>
          r.id === roomId ? updateRoomMessages(r) : r,
        ),
        activeRoom:
          state.activeRoom?.id === roomId
            ? updateRoomMessages(state.activeRoom)
            : state.activeRoom,
      };
    }),
  startAiStream: (roomId) =>
    set((state) => ({
      streamingReplies: {
        ...state.streamingReplies,
        [roomId]: { content: "", isStreaming: true },
      },
    })),
  appendAiChunk: (roomId, chunk) =>
    set((state) => {
      const current = state.streamingReplies[roomId];
      if (!current) return state;
      return {
        streamingReplies: {
          ...state.streamingReplies,
          [roomId]: { ...current, content: current.content + chunk },
        },
      };
    }),
  finishAiStream: (roomId, message) =>
    set((state) => {
      const remainingStreams = { ...state.streamingReplies };
      delete remainingStreams[roomId];
      return {
        ...appendMessageToRooms(state, message, false),
        streamingReplies: remainingStreams,
      };
    }),
  clearAiStream: (roomId) =>
    set((state) => {
      const remainingStreams = { ...state.streamingReplies };
      delete remainingStreams[roomId];
      return { streamingReplies: remainingStreams };
    }),
}));
