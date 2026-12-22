import AppError from "../utils/AppError.js";
import { supabaseAdmin } from "../config/supabase.js";

const bucketName = process.env.SUPABASE_STORAGE_BUCKET || "chat-attachments";

export async function createAttachmentUploadUrl(
  objectPath: string,
): Promise<string> {
  const { data, error } = await supabaseAdmin.storage
    .from(bucketName)
    .createSignedUploadUrl(objectPath);

  if (error || !data) {
    console.error("Upload URL generation failed:", error);
    throw new AppError("Failed to generate upload URL.", 502);
  }

  return data.signedUrl;
}

export async function createAttachmentReadUrls(
  objectPaths: string[],
  expiresInSeconds = 300,
): Promise<Map<string, string>> {
  const uniquePaths = [...new Set(objectPaths)];
  if (uniquePaths.length === 0) return new Map();

  const { data, error } = await supabaseAdmin.storage
    .from(bucketName)
    .createSignedUrls(uniquePaths, expiresInSeconds);

  if (error || !data) {
    console.error("Failed to sign attachment read URLs:", error);
    return new Map();
  }

  return new Map(
    data
      .filter(
        (item): item is typeof item & { path: string; signedUrl: string } =>
          Boolean(item.path && item.signedUrl),
      )
      .map((item) => [item.path, item.signedUrl]),
  );
}

const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;

export async function verifyUploadedBlob(objectPath: string): Promise<number> {
  const lastSlash = objectPath.lastIndexOf("/");
  if (lastSlash === -1 || lastSlash === objectPath.length - 1) {
    throw new AppError("Invalid attachment path.", 400);
  }
  const folder = objectPath.slice(0, lastSlash);
  const filename = objectPath.slice(lastSlash + 1);

  const { data, error } = await supabaseAdmin.storage
    .from(bucketName)
    .list(folder, { search: filename });

  if (error || !data) {
    console.error("Failed to inspect uploaded file:", error);
    throw new AppError("Failed to verify uploaded attachment.", 502);
  }

  const file = data.find((item) => item.name === filename);
  if (!file) {
    throw new AppError("Uploaded attachment not found.", 404);
  }

  const size = typeof file.metadata?.size === "number" ? file.metadata.size : 0;
  if (size <= 0 || size > MAX_ATTACHMENT_SIZE) {
    const { error: removeError } = await supabaseAdmin.storage
      .from(bucketName)
      .remove([objectPath]);
    if (removeError) {
      console.error("Failed to remove invalid attachment:", removeError);
    }
    throw new AppError(
      "Uploaded file is empty or exceeds the 10 MB limit.",
      400,
    );
  }

  return size;
}
