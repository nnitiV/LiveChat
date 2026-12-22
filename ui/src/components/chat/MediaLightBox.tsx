/* eslint-disable @next/next/no-img-element */
import { MessageAttachment } from "@/types/chat.type";
import { useEffect } from "react";

interface MediaLightboxProps {
  attachment: MessageAttachment | null;
  onClose: () => void;
}

export default function MediaLightbox({
  attachment,
  onClose,
}: MediaLightboxProps) {
  useEffect(() => {
    if (!attachment) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [attachment, onClose]);

  if (!attachment) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={attachment.fileName}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-neutral-900/90 border border-white/10 p-3 rounded-2xl max-h-[90vh] max-w-5xl w-full flex flex-col gap-3 shadow-2xl"
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-4 text-white px-1 shrink-0">
          <span className="text-sm font-medium truncate">
            {attachment.fileName}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={attachment.url}
              download={attachment.fileName}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-lg transition-colors"
            >
              Download
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-lg cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>

        {/* Media Stage */}
        <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden">
          <img
            src={attachment.url}
            alt={attachment.fileName}
            className="max-h-full max-w-full object-contain rounded-lg"
          />
        </div>
      </div>
    </div>
  );
}
