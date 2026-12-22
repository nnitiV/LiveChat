/* eslint-disable @next/next/no-img-element */
import { MessageAttachment } from "@/types/chat.type";
import { formatFileSize } from "@/utils/format";
import { useState } from "react";

interface AttachmentItemProps {
  attachment: MessageAttachment;
  isMe: boolean;
  onMediaLoad?: () => void;
  onExpand?: (attachment: MessageAttachment) => void;
}

export default function AttachmentItem({
  attachment,
  isMe,
  onMediaLoad,
  onExpand,
}: AttachmentItemProps) {
  const [mediaError, setMediaError] = useState(false);
  const isImage = attachment.mimeType.startsWith("image/");
  const isVideo = attachment.mimeType.startsWith("video/");

  if (isImage && !mediaError) {
    return (
      <button
        type="button"
        onClick={() => onExpand?.(attachment)}
        className="block overflow-hidden rounded-xl cursor-zoom-in"
      >
        <img
          src={attachment.url}
          alt={attachment.fileName}
          loading="lazy"
          onLoad={onMediaLoad}
          onError={() => setMediaError(true)}
          className="max-w-full w-full max-h-80 object-cover rounded-xl hover:opacity-95 transition-opacity"
        />
      </button>
    );
  }

  if (isVideo && !mediaError) {
    return (
      <div className="overflow-hidden rounded-xl bg-black/90">
        <video
          src={attachment.url}
          controls
          playsInline
          preload="metadata"
          onLoadedMetadata={onMediaLoad}
          onError={() => setMediaError(true)}
          className="w-full max-h-80 rounded-xl bg-black block"
        />
      </div>
    );
  }

  // Fallback for PDFs, docs, archives, OR expired 4-hour media SAS URLs:
  return (
    <a
      href={attachment.url}
      target="_blank"
      rel="noopener noreferrer"
      download={attachment.fileName}
      className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-colors min-w-50 max-w-65 ${
        isMe
          ? "bg-orange-700/60 border-orange-400/40 text-white hover:bg-orange-700"
          : "bg-gray-50 border-gray-200 text-gray-800 hover:bg-gray-100"
      }`}
    >
      <div
        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
          isMe
            ? "bg-orange-800/70 text-orange-100"
            : "bg-orange-100 text-orange-600"
        }`}
      >
        <svg
          className="w-5 h-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
          />
        </svg>
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium truncate">{attachment.fileName}</p>
        <p
          className={`text-[11px] ${
            isMe ? "text-orange-100/80" : "text-gray-500"
          }`}
        >
          {formatFileSize(attachment.size)}
          {(isImage || isVideo) && mediaError ? " • Link expired" : ""}
        </p>
      </div>
    </a>
  );
}