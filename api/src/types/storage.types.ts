import z from "zod";

export const StorageAttachmentSchema = z.object({
  attachmentName: z.string().min(1),
  attachmentType: z.string().min(1),
  attachmentSize: z.number().positive(),
});