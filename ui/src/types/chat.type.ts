import { User } from "./user.type";

export enum RoomType {
  PRIVATE = "PRIVATE",
  GROUP = "GROUP",
  AI = "AI",
}

export enum RoomStatus {
  PENDING = "PENDING",
  ACTIVE = "ACTIVE",
  DELETED = "DELETED",
}

export enum Role {
  OWNER = "OWNER",
  ADMIN = "ADMIN",
  MEMBER = "MEMBER",
}

export interface Message {
  id?: string;
  senderId: string;
  message: string;
  username: string;
  roomId: string;
  room?: Room;
  userIdRead: string[];
  isEdited: boolean;
  attachments?: MessageAttachment[];
  isAi: boolean;
}

export interface MessageAttachment {
  id: string;
  blobName: string;
  fileName: string;
  mimeType: string;
  size: number;
  url: string;
}

export interface UpdatedMessage {
  id: string;
  roomId: string;
  message: string;
  isEdited: boolean;
}

export interface Room {
  id: string;
  name: string;
  type: RoomType;
  status: RoomStatus;
  owners?: User[];
  members?: RoomMember[];
  messages: Message[];
  unreadMessagesCount: number;
  typingUsers?: RoomMember[];
}

export interface RoomMember {
  id: string;
  role: Role;
  isTyping: boolean;
  userId: string;
  user?: User;
  roomId: string;
  room?: Room;
}

export const rolePriority: Record<string, number> = {
  OWNER: 1,
  ADMIN: 2,
  MEMBER: 3,
};

export interface TargetUserForChatType {
  id: string;
  username: string;
}