import { useGlobalSocket } from "@/providers/SocketProvider";
import { Room, RoomType, TargetUserForChatType } from "@/types/chat.type";
import { RefObject, useEffect, useRef, useState } from "react";
import MainChatHeader from "./MainChatHeader";
import { useUserStore } from "@/store/useUserStore";
import { useChatStore } from "@/store/useChatStore";
import MessageList from "./MessageList";
import WaitingForAcceptance from "./WaitingForAcceptance";
import AcceptChatRequest from "./AcceptChatRequest";
import { useCallStore } from "@/store/useCallStore";
import VideoRoom from "./VideoRoom";
import { storageService } from "@/services/storageService";
import { formatFileSize } from "@/utils/format";

type MainChatProps = {
  messagesContainerRef: RefObject<HTMLDivElement | null>;
  isMembersMenuOpen: boolean;
  isIdCopied: boolean;
  setIsSidebarOpen: (isOpen: boolean) => void;
  getRoomDisplayName: (room: Room) => string;
  setTargetUserForChat: (user: TargetUserForChatType) => void;
  setIsMembersMenuOpen: (isOpen: boolean) => void;
  setIsIdCopied: (isCopied: boolean) => void;
  setIsScrolledUp: (isScrolledUp: boolean) => void;
};
type PendingAttachment = {
  id: string;
  file: File;
  previewUrl?: string;
};
const MAX_ATTACHMENTS = 5;
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const BLOCKED_MIME_TYPES = new Set([
  "text/html",
  "image/svg+xml",
  "application/xhtml+xml",
  "text/javascript",
  "application/x-msdownload",
]);

export default function MainChat({
  messagesContainerRef,
  isMembersMenuOpen,
  isIdCopied,
  setIsSidebarOpen,
  getRoomDisplayName,
  setTargetUserForChat,
  setIsMembersMenuOpen,
  setIsIdCopied,
  setIsScrolledUp,
}: MainChatProps) {
  const socket = useGlobalSocket();
  const user = useUserStore((state) => state.user);
  const status = useCallStore((state) => state.status);
  const isCallMinimized = useCallStore((state) => state.isCallMinimized);
  const setCallMinimized = useCallStore((state) => state.setCallMinimized);
  const callRoomId = useCallStore((state) => state.roomId);
  const endCall = useCallStore((state) => state.endCall);
  const isCallVisible = status === "calling" || status === "active";
  const {
    rooms,
    activeRoom,
    updateRoom,
    streamingReplies,
    clearAiStream,
  } = useChatStore((state) => state);
  const [message, setMessage] = useState<string>("");
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [selectedFiles, setSelectedFiles] = useState<PendingAttachment[]>([]);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isPending =
    rooms.find((r) => r.id === activeRoom?.id)?.status.toString() === "PENDING";
  const isStreaming = Boolean(
    activeRoom && streamingReplies[activeRoom.id]?.isStreaming,
  );

  useEffect(() => {
    const resetTimeout = setTimeout(() => {
      setSelectedFiles((prev) => {
        prev.forEach((item) => {
          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        });
        return [];
      });
    }, 0);

    return () => clearTimeout(resetTimeout);
  }, [activeRoom?.id]);

  const sendMessage = async () => {
    if (
      isUploading ||
      !activeRoom?.id ||
      (!message.trim() && selectedFiles.length === 0)
    )
      return;

    setIsUploading(true);
    try {
      const uploadedAttachments = await Promise.all(
        selectedFiles.map(async ({ file }) => {
          const mimeType = file.type || "application/octet-stream";
          const { blobName, uploadUrl } = await storageService.requestUploadUrl(
            file.name,
            mimeType,
            file.size,
            activeRoom.id,
          );
          await storageService.uploadFileToStorage(uploadUrl, file);

          return {
            blobName,
            fileName: file.name,
            mimeType,
          };
        }),
      );

      const payload = {
        message,
        senderId: user?.id,
        username: user?.username,
        attachments: uploadedAttachments,
        roomId: activeRoom.id,
        isAi: false,
      };

      const messageText = message;
      setMessage("");

      // NEW: Instantly kill the typing indicator when sending
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      setIsTyping(false);
      socket?.emit("typing", activeRoom.id, false);

      // Add the acknowledgment callback
      socket?.emit(
        "chat_message",
        payload,
        (response: { success: boolean; error?: string }) => {
          if (!response.success) {
            alert(`Message failed to send: ${response.error}`);
            setMessage(messageText);
            return;
          }

          // Only clear files once the message is safely saved in PostgreSQL
          setSelectedFiles((prev) => {
            prev.forEach((item) => {
              if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
            });
            return [];
          });
        },
      );
    } catch (error) {
      console.error("Error sending message:", error);
      alert(
        error instanceof Error
          ? error.message
          : "Failed to upload attachments.",
      );
    } finally {
      setIsUploading(false);
    }
  };

  const checkSenderChat = () => {
    if (activeRoom?.type === RoomType.PRIVATE) {
      const otherMember = activeRoom?.members?.find(
        (m) => m.userId !== user?.id,
      );
      return otherMember && (otherMember.role === "OWNER" ? false : true);
    }
    return false;
  };

  const acceptRequest = () => {
    socket?.emit(
      "accept_request",
      activeRoom?.id,
      (response: Room | { error: string }) => {
        if ("error" in response) {
          alert(response.error);
          return;
        }
        updateRoom(response);
      },
    );
  };

  const handleChangeMessage = (e: React.ChangeEvent<HTMLInputElement>) => {
    setMessage(e.target.value);
    // 1. If we aren't already marked as typing, tell the server we started
    if (!isTyping) {
      setIsTyping(true);
      socket?.emit("typing", activeRoom?.id, true);
    }

    // 2. Clear the old "stop typing" timer every time a new key is pressed
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    // 3. Set a new timer. If the user stops pressing keys for 2 seconds, emit false.
    typingTimeoutRef.current = setTimeout(() => {
      setIsTyping(false);
      socket?.emit("typing", activeRoom?.id, false);
    }, 2000);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files || []);
    // Reset input value immediately so selecting the same file again still triggers onChange
    e.target.value = "";

    if (incoming.length === 0) return;

    if (selectedFiles.length + incoming.length > MAX_ATTACHMENTS) {
      alert(`You can attach up to ${MAX_ATTACHMENTS} files per message.`);
      return;
    }

    const validAttachments: PendingAttachment[] = [];

    const AI_SUPPORTED_PREFIXES = ["image/", "audio/", "video/", "text/"];

    const isAiSupportedMimeType = (mimeType: string): boolean =>
      mimeType === "application/pdf" ||
      AI_SUPPORTED_PREFIXES.some((prefix) => mimeType.startsWith(prefix));

    for (const file of incoming) {
      const normalizedType = file.type.toLowerCase().split(";")[0].trim();
      
      if (
        activeRoom?.type === RoomType.AI &&
        !isAiSupportedMimeType(normalizedType)
      ) {
        alert(`"${file.name}" is not supported by the AI Assistant.`);
        continue;
      }
      
      if (BLOCKED_MIME_TYPES.has(normalizedType)) {
        alert(`"${file.name}" is not an allowed file type.`);
        continue;
      }

      if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
        alert(`"${file.name}" must be between 1 byte and 10 MB.`);
        continue;
      }

      validAttachments.push({
        id: crypto.randomUUID(),
        file,
        previewUrl: normalizedType.startsWith("image/")
          ? URL.createObjectURL(file)
          : undefined,
      });
    }

    if (validAttachments.length > 0) {
      setSelectedFiles((prev) => [...prev, ...validAttachments]);
    }
  };

  const removeAttachment = (id: string) => {
    setSelectedFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  return (
    <main className="relative flex h-full min-h-0 min-w-0 w-full flex-1 flex-col bg-[#EFEAE2]">
      {isCallVisible && !isCallMinimized ? (
        <VideoRoom />
      ) : (
        <>
          {/* Chat Header */}
          <MainChatHeader
            isMembersMenuOpen={isMembersMenuOpen}
            isIdCopied={isIdCopied}
            setIsSidebarOpen={setIsSidebarOpen}
            getRoomDisplayName={getRoomDisplayName}
            setTargetUserForChat={setTargetUserForChat}
            setIsMembersMenuOpen={setIsMembersMenuOpen}
            setIsIdCopied={setIsIdCopied}
          />

          {isCallVisible && isCallMinimized && (
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50 px-3 py-2 sm:px-4">
              <div className="flex min-w-0 items-center gap-2 text-sm font-medium text-emerald-800">
                <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
                <span className="truncate">Call in progress</span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCallMinimized(false)}
                  className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 sm:text-sm"
                >
                  Return to call
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (socket && callRoomId) {
                      socket.emit("end_call", { roomId: callRoomId });
                    }
                    endCall();
                  }}
                  className="rounded-lg px-2.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 sm:text-sm"
                >
                  End
                </button>
              </div>
            </div>
          )}

          {/* Message List */}
          <MessageList
            messagesContainerRef={messagesContainerRef}
            setIsScrolledUp={setIsScrolledUp}
          />

          {/* Input Area */}
          {activeRoom?.type === "PRIVATE" &&
          activeRoom?.status === "PENDING" ? (
            <div className="flex shrink-0 flex-col items-center justify-center border-t bg-white p-4 text-center sm:p-6">
              {checkSenderChat() ? (
                // SENDER VIEW
                <WaitingForAcceptance getRoomDisplayName={getRoomDisplayName} />
              ) : (
                // RECEIVER VIEW
                <AcceptChatRequest
                  getRoomDisplayName={getRoomDisplayName}
                  acceptRequest={acceptRequest}
                />
              )}
            </div>
          ) : (
            // STANDARD CHAT INPUT (For ACTIVE rooms)
            <div className="shrink-0 border-t bg-white p-2 sm:p-4">
              <div className="max-w-5xl mx-auto space-y-3">
                {/* Pending Attachments Preview Strip */}
                {selectedFiles.length > 0 && (
                  <div className="flex flex-wrap gap-2 p-2.5 bg-gray-50 border border-gray-200 rounded-2xl">
                    {selectedFiles.map((item) => (
                      <div
                        key={item.id}
                        className="relative group flex items-center gap-2.5 bg-white border border-gray-200 rounded-xl p-2 pr-8 shadow-xs max-w-55"
                      >
                        {item.previewUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.previewUrl}
                            alt={item.file.name}
                            className="w-11 h-11 rounded-lg object-cover shrink-0 border border-gray-100"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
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
                        )}

                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-gray-800 truncate">
                            {item.file.name}
                          </p>
                          <p className="text-[11px] text-gray-500">
                            {formatFileSize(item.file.size)}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeAttachment(item.id)}
                          disabled={isUploading}
                          aria-label={`Remove ${item.file.name}`}
                          className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-gray-100 hover:bg-red-100 text-gray-500 hover:text-red-600 flex items-center justify-center text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Input Controls Row */}
                <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    onChange={handleFileSelect}
                    disabled={isPending || isUploading || !activeRoom}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={
                      isPending ||
                      isUploading ||
                      !activeRoom ||
                      selectedFiles.length >= MAX_ATTACHMENTS
                    }
                    title="Attach files (max 5, up to 10 MB each)"
                    className="shrink-0 rounded-full bg-gray-100 p-2.5 text-gray-600 transition-colors hover:bg-gray-200 hover:text-orange-600 disabled:cursor-not-allowed disabled:opacity-50 sm:p-3"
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
                        d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"
                      />
                    </svg>
                  </button>

                  <input
                    type="text"
                    placeholder={
                      selectedFiles.length > 0
                        ? "Add a caption (optional)..."
                        : "Type your message..."
                    }
                    value={message}
                    disabled={isPending || isUploading || !activeRoom}
                    onChange={handleChangeMessage}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !isUploading) sendMessage();
                    }}
                    className="min-w-0 flex-1 rounded-full border-transparent bg-gray-100 px-3 py-3 outline-none transition-all focus:border-orange-500 focus:bg-white focus:ring-2 focus:ring-orange-200 disabled:opacity-50 sm:px-5"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      if (isStreaming && activeRoom) {
                        socket?.emit("stop_ai_stream", {
                          roomId: activeRoom.id,
                        });
                        clearAiStream(activeRoom.id);
                      } else {
                        sendMessage();
                      }
                    }}
                    disabled={
                      !isStreaming &&
                      (isPending ||
                        isUploading ||
                        !activeRoom ||
                        (!message.trim() && selectedFiles.length === 0))
                    }
                    className={`${isStreaming ? "bg-red-600 hover:bg-red-700" : "bg-orange-600 hover:bg-orange-700"} shrink-0 rounded-full px-4 py-3 font-semibold text-white shadow-sm transition-colors disabled:cursor-not-allowed disabled:bg-gray-400 sm:px-6`}
                  >
                    {isStreaming ? "Stop" : isUploading ? "Uploading..." : "Send"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </main>
  );
}
