import z from "zod";
import { StorageAttachmentSchema } from "../types/storage.types.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { Response } from "express";
import { createAttachmentUploadUrl } from "../service/storageService.js";
import path from "node:path";
import crypto from "node:crypto";
import { checkIfUserIsInRoom } from "../service/roomService.js";
import { AuthRequest } from "../types/express.types.js";

export const getAttachmentUrl = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    const roomIdResult = z.string().uuid().safeParse(req.params.roomId);
    if (!roomIdResult.success) {
      return res.status(400).json({ message: "Invalid room ID." });
    }
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ message: "User ID is required." });
    }

    const attachmentRequestResult = StorageAttachmentSchema.safeParse(
      req.body,
    );
    if (!attachmentRequestResult.success) {
      return res
        .status(400)
        .json({ message: attachmentRequestResult.error.issues[0].message });
    }
    const attachmentRequest = attachmentRequestResult.data;

    if ((await checkIfUserIsInRoom(roomIdResult.data, userId)) === false) {
      return res
        .status(403)
        .json({ message: "User is not a member of the room." });
    }
    if (
      attachmentRequest.attachmentType.length > 100 ||
      ["text/html", "text/javascript", "application/x-msdownload", "image/svg+xml", "application/xhtml+xml"].includes(
        attachmentRequest.attachmentType.toLowerCase().split(";")[0].trim(),
      )
    ) {
      return res
        .status(400)
        .json({ message: "Attachment type is invalid or too long." });
    }
    if (attachmentRequest.attachmentName.length > 255) {
      return res.status(400).json({ message: "Attachment name is too long." });
    }
    if (attachmentRequest.attachmentSize > 10 * 1024 * 1024) {
      return res
        .status(400)
        .json({ message: "Attachment size exceeds the limit of 10MB." });
    }

    const cleanName = path.posix
      .basename(attachmentRequest.attachmentName.replace(/\\/g, "/"))
      .replace(/[^a-zA-Z0-9._-]/g, "_");
    const blobName = `${roomIdResult.data}/${crypto.randomUUID()}-${cleanName}`;
    const uploadUrl = await createAttachmentUploadUrl(blobName);

    res.status(201).json({
      message: "Attachment URL generated successfully!",
      blobName,
      uploadUrl,
    });
  },
);
