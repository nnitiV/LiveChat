import api from "@/lib/axios";
import { UploadUrlResponse } from "@/types/storage.type";

export const storageService = {
  requestUploadUrl: async (
    fileName: string,
    fileType: string,
    fileSize: number,
    roomId: string,
  ) => {
    const { data } = await api.post<UploadUrlResponse>(
      `/storage/rooms/${roomId}/attachments/upload-urls`,
      {
        attachmentName: fileName,
        attachmentType: fileType || "application/octet-stream",
        attachmentSize: fileSize,
      },
    );
    return data;
  },
  uploadFileToStorage: async (
    signedUrl: string,
    file: File,
    signal?: AbortSignal,
  ) => {
    const response = await fetch(signedUrl, {
      method: "PUT",
      headers: {
        "Content-Type": file.type || "application/octet-stream",
      },
      body: file,
      signal,
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(errorText)
      throw new Error(
        `Storage upload failed with status ${response.status}`,
      );
    }
  },
};
