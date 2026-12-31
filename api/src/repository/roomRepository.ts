import {
  AttachmentStatus,
  Prisma,
  Role,
  Room,
  RoomStatus,
  RoomType,
  User,
} from "@prisma/client";
import { MessageType, CreatingRoom, CreateMessagePayload } from "../types/chat.types.js";
import { prisma } from "../config/db.js";
import { verifyUploadedBlob } from "../service/storageService.js";

export const createRoomMember = async (
  roomId: string,
  userId: string,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.roomMember.create({
    data: { roomId, userId },
    include: { room: true, user: true },
  });
};

export const fetchMessageHistory = async (
  roomId: string,
  cursorMessageId: string,
  limit: number = 30,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;

  // We want older messages, so we order descending and take the ones
  // that come BEFORE our cursor.
  const messages = await client.message.findMany({
    where: { roomId },
    orderBy: { createdAt: "desc" },
    include: { attachments: true },
    take: limit,
    skip: 1, // Skip the cursor itself so we don't duplicate it
    cursor: {
      id: cursorMessageId,
    },
  });

  // Reverse them back to chronological order for the frontend
  return messages.reverse();
};

export const findRoomById = async (
  roomId: string,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.room.findFirst({
    where: { id: roomId },
    include: { members: true, messages: true },
  });
};

export const findRoomByName = async (
  roomName: string,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.room.findFirst({
    where: { name: roomName },
    include: { members: true, messages: true },
  });
};

export const findMessageById = async (messageId: string, tx?: Prisma.TransactionClient) => {
  const client = tx || prisma;
  return await client.message.findFirst({
    where: { id: messageId },
    include: { attachments: true, room: true },
  });
}

export const findActiveRoomsByUserId = async (
  userId: string,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;

  const rooms = await client.room.findMany({
    where: {
      status: { not: RoomStatus.DELETED },
      members: {
        some: { userId },
      },
    },
    orderBy: { type: "desc" },
    include: {
      members: {
        include: { user: true },
      },
      // 1. Fetch only the newest 30 messages to save memory
      messages: {
        include: { attachments: true },
        orderBy: { createdAt: "desc" },
        take: 30,
      },
      // 2. Independently count ALL unread messages for the badge
      _count: {
        select: {
          messages: {
            where: {
              NOT: {
                userIdRead: {
                  has: userId,
                },
              },
            },
          },
        },
      },
    },
  });

  // 3. Reverse the 30 messages back to chronological order for the UI
  return rooms.map((room) => ({
    ...room,
    messages: room.messages.reverse(),
  }));
};

export const joinRoom = async (
  room: Room,
  joiningUser: User,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.room.update({
    where: { id: room.id },
    data: {
      ...room,
      members: {
        create: {
          userId: joiningUser.id,
        },
      },
      messages: {
        create: {
          message: `${joiningUser.username} has joined the room.`,
          senderId: joiningUser.id,
          username: "System",
          userIdRead: [joiningUser.id],
        },
      },
    },
    include: {
      members: {
        include: {
          user: true,
        },
      },
      messages: true,
    },
  });
};

export const createAndJoinRoom = async (
  room: CreatingRoom,
  roomOwner: User,
  roomType: RoomType,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.room.create({
    data: {
      name: room.roomName,
      type: roomType,
      status: RoomStatus.ACTIVE,
      messages: {
        create: {
          message: `${roomOwner.username} Has created the room.`,
          senderId: roomOwner.id,
          username: "System",
          userIdRead: [roomOwner.id],
        },
      },
      members: {
        create: {
          role: Role.OWNER,
          user: {
            connect: { id: roomOwner.id },
          },
        },
      },
    },
    include: {
      members: {
        include: { user: true },
      },
      // 1. Fetch only the newest 30 messages to save memory
      messages: {
        include: { attachments: true },
        orderBy: { createdAt: "desc" },
        take: 30,
      },
      // 2. Independently count ALL unread messages for the badge
      _count: {
        select: {
          messages: {
            where: {
              NOT: {
                userIdRead: {
                  has: room.userId,
                },
              },
            },
          },
        },
      },
    },
  });
};

export const createAndJoinRoomMultiple = async (
  roomType: RoomType,
  roomStatus: RoomStatus,
  roomMembersIds: string[],
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.room.create({
    data: {
      name: "",
      type: roomType,
      status: roomStatus,
      members: {
        create: roomMembersIds.map((memberId, index) => ({
          role: index === 0 ? Role.OWNER : Role.MEMBER,
          user: {
            connect: { id: memberId },
          },
        })),
      },
    },
    include: {
      members: {
        include: {
          user: true,
        },
      },
      messages: true,
    },
  });
};

export const sendMessageToRoom = async (
  payload: CreateMessagePayload,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.message.create({
    data: {
      roomId: payload.roomId, // or connect: { id: payload.roomId }
      senderId: payload.senderId,
      username: payload.username,
      message: payload.message,
      userIdRead: payload.isAi ? [] : [payload.senderId],
      isAi: payload.isAi,
      attachments: payload.attachments?.length
        ? {
            create: payload.attachments.map((attachment) => ({
              blobName: attachment.blobName,
              fileName: attachment.fileName,
              mimeType: attachment.mimeType,
              size: attachment.size,
              status: AttachmentStatus.ATTACHED,
              room: { connect: { id: payload.roomId } },
              uploader: { connect: { id: payload.senderId } },
            })),
          }
        : undefined,
      createdAt: new Date(),
    },
    include: {
      attachments: true,
      room: {
        include: {
          members: { include: { user: true } },
          messages: { orderBy: { createdAt: "asc" } },
        },
      },
    },
  });
};

export const readMessage = async (
  id: string,
  userId: string,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.message.update({
    where: { id },
    data: {
      userIdRead: {
        push: userId,
      },
    },
  });
};

export const readMessagesInRoom = async (
  messageIds: string[],
  roomId: string,
  userId: string,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.message.updateMany({
    where: {
      id: { in: messageIds },
      roomId,
      NOT: { userIdRead: { has: userId } },
    },
    data: {
      userIdRead: { push: userId },
    },
  });
};

export const removeUserFromRoom = async (
  kickedUserId: string,
  roomId: string,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.roomMember.delete({
    where: { userId_roomId: { roomId, userId: kickedUserId } },
    include: { user: true, room: true },
  });
};

export const acceptRequest = async (
  roomId: string,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.room.update({
    where: { id: roomId },
    data: {
      status: RoomStatus.ACTIVE,
    },
    include: { members: { include: { user: true } }, messages: true },
  });
};

export const getRoomMemberByUserIdAndRoomId = async (
  userId: string,
  roomId: string,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.roomMember.findFirst({
    where: { roomId, userId },
    include: { user: true, room: true },
  });
};

export const getOldestAdminByRoomId = async (
  roomId: string,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.roomMember.findFirst({
    where: { roomId, role: Role.ADMIN },
    include: { user: true, room: true },
    orderBy: { createdAt: "asc" },
  });
};

export const getOldestRoomMemberByRoomId = async (
  roomId: string,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.roomMember.findFirst({
    where: { roomId },
    include: { user: true, room: true },
    orderBy: { createdAt: "asc" },
  });
};

export const updateUserRole = async (
  userId: string,
  roomId: string,
  role: Role,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.roomMember.update({
    where: { userId_roomId: { userId, roomId } },
    data: {
      role,
    },
    include: {
      user: true,
      room: {
        include: {
          members: {
            include: {
              user: true,
            },
          },
          messages: {
            orderBy: {
              createdAt: "asc",
            },
          },
        },
      },
    },
  });
};

export const updateRoomStatus = async (
  roomId: string,
  status: RoomStatus,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.room.update({
    where: { id: roomId },
    data: {
      status,
    },
    include: { members: { include: { user: true } }, messages: true },
  });
};

export const promoteUser = async (
  userId: string,
  roomId: string,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.roomMember.update({
    where: { userId_roomId: { userId, roomId } },
    data: {
      role: Role.ADMIN,
    },
    include: {
      user: true,
      room: {
        include: {
          members: {
            include: {
              user: true,
            },
          },
          messages: {
            orderBy: {
              createdAt: "asc",
            },
          },
        },
      },
    },
  });
};

export const demoteUser = async (
  userId: string,
  roomId: string,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.roomMember.update({
    where: { userId_roomId: { userId, roomId } },
    data: {
      role: Role.MEMBER,
    },
    include: {
      user: true,
      room: {
        include: {
          members: {
            include: {
              user: true,
            },
          },
          messages: {
            orderBy: {
              createdAt: "asc",
            },
          },
        },
      },
    },
  });
};

export const updateTypingStatus = async (
  roomId: string,
  isTypingUserId: string,
  isTyping: boolean,
  tx?: Prisma.TransactionClient,
) => {
  const client = tx || prisma;
  return await client.roomMember.update({
    where: { userId_roomId: { userId: isTypingUserId, roomId } },
    data: { isTyping },
  });
};

export const updateMessageText = async (messageId: string, newMessage: string, tx?: Prisma.TransactionClient) => {
  const client = tx || prisma;
  return await client.message.update({
    where: { id: messageId },
    data: { message: newMessage, isEdited: true },
  });
};
