import * as roomRepository from "../repository/roomRepository.js";
import { MessageType, CreatingRoom } from "../types/chat.types.js";
import AppError from "../utils/AppError.js";
import { userService } from "./userService.js";
import { prisma } from "../config/db.js";
import { userRepository } from "../repository/userRepository.js";
import { Role, RoomStatus, RoomType } from "@prisma/client";
import { createAttachmentReadUrls, verifyUploadedBlob } from "./storageService.js";

// Building block: reusable attachment signer for any message returned from Prisma
const applySignedUrlMap = <T extends { attachments: { blobName: string }[] }>(
  msg: T,
  urlMap: Map<string, string>,
): Omit<T, "attachments"> & {
  attachments: (T["attachments"][number] & { url: string })[];
} => ({
  ...msg,
  attachments: msg.attachments.map((att) => ({
    ...att,
    url: urlMap.get(att.blobName) ?? "",
  })),
});

export const ensureDefaultUserRooms = async (room: CreatingRoom) => {
  const user = await userService.getUserById(room.userId);
  if (!user) {
    throw new AppError("User not found!", 404);
  }
  if (!room.roomName) {
    throw new AppError("Please, provide a room name.", 400);
  }
  const personalRoomName = `user_${user.id}`;
  const aiRoomName = `ai_${user.id}`;

  let rooms = await roomRepository.findActiveRoomsByUserId(user.id);

  if (!rooms.some((r) => r.name === personalRoomName)) {
    const personal = await roomRepository.createAndJoinRoom(
      { roomName: personalRoomName, userId: user.id, roomId: "" },
      user,
      RoomType.PRIVATE,
    );
    rooms = [...rooms, personal];
  }

  if (!rooms.some((r) => r.name === aiRoomName)) {
    const aiRoom = await roomRepository.createAndJoinRoom(
      { roomName: aiRoomName, userId: user.id, roomId: "" },
      user,
      RoomType.AI,
    );
    rooms = [...rooms, aiRoom];
  }

  const allPaths = rooms.flatMap((room) => room.messages.flatMap((msg) => msg.attachments.map((att) => att.blobName)));
  const urlMap = await createAttachmentReadUrls(allPaths);
  return rooms.map((room) => {
    const { messages: unreadCount } = room._count;
    return {
      ...room,
      messages: room.messages.map((msg) => applySignedUrlMap(msg, urlMap)),
      unreadMessagesCount: room._count?.messages ?? 0,
    };
  });
};

export const fetchMessageHistory = async (
  roomId: string,
  cursorMessageId: string,
  userId: string
) => {
  // Optional but recommended: Verify the requester is actually in the room
  const member = await roomRepository.getRoomMemberByUserIdAndRoomId(userId, roomId);
  if (!member) {
    throw new AppError("Unauthorized: You are not a member of this room.", 403);
  }

  // Fetch the previous 30 messages using the repository function we built
  const messages = await roomRepository.fetchMessageHistory(roomId, cursorMessageId, 30)
  const allPaths = messages.flatMap((msg) => msg.attachments.map((att) => att.blobName));
  const urlMap = await createAttachmentReadUrls(allPaths);
  return messages.map((msg) => applySignedUrlMap(msg, urlMap));
};

export const createRoom = async (room: CreatingRoom) => {
  const user = await userService.getUserById(room.userId);
  if (!user) {
    throw new AppError("User not found!", 404);
  }
  if (!room.roomName) {
    throw new AppError("Please, provide a room name.", 400);
  }
  const existingRoom = await roomRepository.findRoomByName(room.roomName);
  if (existingRoom) {
    throw new AppError("Room already exists!", 409);
  }

  const newRoom = await roomRepository.createAndJoinRoom(
    room,
    user,
    RoomType.GROUP,
  );
  return newRoom;
};

export const joinRoom = async (room: CreatingRoom) => {
  const user = await userService.getUserById(room.userId);
  if (!user) {
    throw new AppError("User not found!", 404);
  }
  if (!room.roomId) {
    throw new AppError("Please, provide a room id.", 400);
  }

  const existingRoom = await roomRepository.findRoomById(room.roomId);
  if (!existingRoom) {
    throw new AppError("Room not found!", 404);
  }

  const joinedRoom = await roomRepository.joinRoom(existingRoom, user);
  return joinedRoom;
};

export const getActiveRoomsByUserId = async (userId: string) => {
  const rooms = await roomRepository.findActiveRoomsByUserId(userId);

  const sortedRooms = rooms.sort((a, b) => {
    const isPersonalA = a.name === `user_${userId}`;
    const isPersonalB = b.name === `user_${userId}`;

    // Keep personal room at the top
    if (isPersonalA) return -1;
    if (isPersonalB) return 1;

    // Otherwise, sort descending by unread count
    return b._count.messages - a._count.messages;
  });

  const allPaths = sortedRooms.flatMap((room) => room.messages.flatMap((msg) => msg.attachments.map((att) => att.blobName)));
  const urlMap = await createAttachmentReadUrls(allPaths);
  return sortedRooms.map((room) => {
    const { messages: unreadCount } = room._count;
    return {
      ...room,
      messages: room.messages.map((msg) => applySignedUrlMap(msg, urlMap)),
      unreadMessagesCount: unreadCount,
    };
  });
};

export const sendMessage = async (payload: MessageType) => {
  const verifiedAttachments = await Promise.all(
    (payload.attachments || []).map(async (attachment) => {
      if (!attachment.blobName.startsWith(`${payload.roomId}/`)) {
        throw new AppError("Invalid attachment path for this room.", 400);
      }
      const size = await verifyUploadedBlob(attachment.blobName);
      return {
        ...attachment,
        size: size,
      };
    }),
  );
  const message = await roomRepository.sendMessageToRoom({
    ...payload,
    attachments: verifiedAttachments,
  });
  const urlMap = await createAttachmentReadUrls(message.attachments.map((att) => att.blobName));
  return applySignedUrlMap(message, urlMap);
};

export const readMessages = async (
  messagesIdToRead: string[],
  roomId: string,
  userId: string
) => {
  await roomRepository.readMessagesInRoom(messagesIdToRead.map((id) => id), roomId, userId);
  // await prisma.$transaction((tx) =>
  //   Promise.all(
  //     messagesIdToRead.map((id) => roomRepository.readMessage(id, userId, tx)),
  //   ),
  // );
};  

export const kickUser = async (
  adminId: string,
  kickedUserId: string,
  roomId: string,
) => {
  return await prisma.$transaction(async (tx) => {
    const kickedUser = await roomRepository.removeUserFromRoom(
      kickedUserId,
      roomId,
      tx,
    );
    const systemMessage = await roomRepository.sendMessageToRoom(
      {
        senderId: adminId,
        message: `${kickedUser.user.username} was kicked from the room.`,
        roomId,
        username: "System",
        isAi: false,
      },
      tx,
    );
    return { room: systemMessage.room, kickedUser };
  });
};

export const leaveRoom = async (roomId: string, userId: string) => {
  return await prisma.$transaction(async (tx) => {
    const userWhoLeft = await roomRepository.removeUserFromRoom(
      userId,
      roomId,
      tx,
    );
    if(userWhoLeft.role === Role.OWNER) {
      let roomMember = await roomRepository.getOldestAdminByRoomId(roomId, tx);
      if(!roomMember) {
        roomMember = await roomRepository.getOldestRoomMemberByRoomId(roomId, tx);
      }
      if (roomMember) {
        await roomRepository.updateUserRole(
          roomMember?.userId,
          roomId,
          Role.OWNER,
          tx,
        );
      } else {
        await roomRepository.updateRoomStatus(roomId, RoomStatus.DELETED, tx);
      }
    }
    const systemMessage = await roomRepository.sendMessageToRoom(
      {
        senderId: userId,
        message: `${userWhoLeft.user.username} left the room.`,
        roomId,
        username: "System",
        isAi: false,
      },
      tx,
    );
    return systemMessage.room;
  });
};

export const startPrivateChat = async (
  query: string,
  userInviterId: string,
) => {
  if (!query) {
    throw new AppError("Please, provide a valid query.", 400);
  }
  return await prisma.$transaction(async (tx) => {
    let requestedUser = await userRepository.getUserById(query, tx);
    if (!requestedUser) {
      requestedUser = await userRepository.getUserByUsername(query, tx);
    }
    if (!requestedUser) {
      throw new AppError("User not found.", 404);
    }
    const privateRoom = await roomRepository.createAndJoinRoomMultiple(
      RoomType.PRIVATE,
      RoomStatus.PENDING,
      [userInviterId, requestedUser.id],
      tx
    );
    return privateRoom;
  });
};

export const acceptRequest = async (roomId: string) => {
  if (!roomId) {
    throw new AppError("Please, provide a valid room id.", 400);
  }
  return await roomRepository.acceptRequest(roomId);
};

export const promoteUser = async (
  userToPromoteId: string,
  roomId: string,
  promoterId: string,
) => {
  return await prisma.$transaction(async (tx) => {
    const user = await roomRepository.getRoomMemberByUserIdAndRoomId(
      promoterId,
      roomId,
      tx,
    );
    if (!user) {
      throw new AppError("Promoter user not found.", 404);
    }
    if (user.role === Role.MEMBER) {
      throw new AppError("User has no permission to promote people.", 403);
    }

    const promotedUser = await roomRepository.promoteUser(
      userToPromoteId,
      roomId,
      tx
    );
    const messageSent = await roomRepository.sendMessageToRoom({
      message: `${promotedUser.user.username} was promoted to admin by ${user.user.username}.`,
      senderId: promoterId,
      roomId,
      username: "System",
      isAi: false,
    }, tx);
    return {room: promotedUser.room, message: messageSent};
  });
};

export const demoteUser = async (
  userToDemoteId: string,
  roomId: string,
  demoterId: string,
) => {
  return await prisma.$transaction(async (tx) => {
    const user = await roomRepository.getRoomMemberByUserIdAndRoomId(
      demoterId,
      roomId,
      tx,
    );
    if (!user) {
      throw new AppError("Demoter user not found.", 404);
    }
    if (user.role === Role.MEMBER) {
      throw new AppError("User has no permission to demote people.", 403);
    }

    const demotedUser = await roomRepository.demoteUser(
      userToDemoteId,
      roomId,
      tx
    );
    const messageSent = await roomRepository.sendMessageToRoom({
      message: `${demotedUser.user.username} was demoted to member by ${user.user.username}.`,
      senderId: demoterId,
      roomId,
      username: "System",
      isAi: false,
    }, tx);
    return {room: demotedUser.room, message: messageSent};
  });
};

export const updateTypingStatus = async (
  roomId: string,
  isTypingUserId: string,
  isTyping: boolean,
) => {
  return await roomRepository.updateTypingStatus(roomId, isTypingUserId, isTyping);
};

export const checkIfUserIsInRoom = async (roomId: string, userId: string) => {
  if(!roomId || !userId) {
    throw new AppError("Room ID and User ID are required.", 400);
  }
  const member = await roomRepository.getRoomMemberByUserIdAndRoomId(userId, roomId);
  
  return !!member;
}

export const getRoomTypeForMember = async (roomId: string, userId: string) => {
  if (!roomId || !userId) {
    throw new AppError("Room ID and User ID are required.", 400);
  }
  const member = await roomRepository.getRoomMemberByUserIdAndRoomId(
    userId,
    roomId,
  );
  return member?.room.type;
};

export const editMessage = async (
  roomId: string,
  messageId: string,
  userId: string,
  newMessage: string,
) => {
  const isMember = await checkIfUserIsInRoom(roomId, userId);
  if (!isMember) throw new AppError("You are not a member of this room.", 403);

  const existing = await roomRepository.findMessageById(messageId);
  if (!existing || existing.roomId !== roomId) {
    throw new AppError("Message not found.", 404);
  }
  if (existing.senderId !== userId || existing.username === "System") {
    throw new AppError("You cannot edit this message.", 403);
  }
  if (existing.isAi) {
    throw new AppError("You cannot edit this message.", 403);
  }
  const trimmed = newMessage.trim();
  if (!trimmed && existing.attachments.length === 0) {
    throw new AppError("Message text cannot be empty.", 400);
  }

  return await roomRepository.updateMessageText(messageId, trimmed);
};