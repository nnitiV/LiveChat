import z from "zod";

export const RoomSchema = z.object({
    roomId: z.string().min(1, "Room name is required"),
    roomName: z.string().min(1, "Room name is required"),
    userId: z.string().min(1, "User ID is required"),
})

export type CreatingRoom = z.infer<typeof RoomSchema>;

export const MessageAttachmentSchema = z.object({
  blobName: z.string().min(1),
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(100),
});

export const MessageSchema = z
  .object({
    message: z.string().default(""),
    senderId: z.string().min(1, "Sender ID is required"),
    username: z.string().min(1, "Username is required"),
    roomId: z.string().min(1, "Room ID is required"),
    attachments: z.array(MessageAttachmentSchema).max(5).optional(),
    isAi: z.boolean(),
  })
  .refine(
    (data) =>
      data.message.trim().length > 0 ||
      (data.attachments && data.attachments.length > 0),
    { message: "Message must contain text or at least one attachment." },
  );

export type MessageType = z.infer<typeof MessageSchema>;

export interface CreateMessagePayload {
  roomId: string;
  senderId: string;
  username: string;
  message: string;
  isAi: boolean;
  attachments?: {
    blobName: string;
    fileName: string;
    mimeType: string;
    size: number;
  }[];
}

export const EditMessageSchema = z.object({
  roomId: z.string().uuid(),
  messageId: z.string().uuid(),
  newMessage: z.string().max(4000),
});

export type EditMessageInput = z.infer<typeof EditMessageSchema>;