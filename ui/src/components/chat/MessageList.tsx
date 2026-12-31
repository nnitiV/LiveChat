import { useGlobalSocket } from "@/providers/SocketProvider";
import { useChatStore } from "@/store/useChatStore";
import { useUserStore } from "@/store/useUserStore";
import { useEffect, useRef, useState } from "react";
import AttachmentItem from "./AttachmentItem";
import { Message, MessageAttachment, UpdatedMessage } from "@/types/chat.type";
import MediaLightbox from "./MediaLightBox";

type MessageListProps = {
  messagesContainerRef: React.RefObject<HTMLDivElement | null>;
  setIsScrolledUp: (isScrolledUp: boolean) => void;
};

export default function MessageList({
  messagesContainerRef,
  setIsScrolledUp,
}: MessageListProps) {
  const socket = useGlobalSocket();
  const user = useUserStore((state) => state.user);
  const { updateMessage } = useChatStore((state) => state);
  const activeRoom = useChatStore((state) => state.activeRoom);
  const streamingReplies = useChatStore((state) => state.streamingReplies);
  const [editText, setEditText] = useState<string>("");
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [messageEditing, setMessageEditing] = useState<{
    isEditing: boolean;
    messageId: string | undefined;
  }>({
    isEditing: false,
    messageId: "",
  });
  const [lightboxMedia, setLightboxMedia] = useState<MessageAttachment | null>(
    null,
  );
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const previousScrollHeightRef = useRef<number>(0);
  // Make sure you pull prependMessages from your store!
  const prependMessages = useChatStore((state) => state.prependMessages);

  const handleScroll = () => {
    if (!messagesContainerRef.current) return;

    const { scrollTop, scrollHeight, clientHeight } =
      messagesContainerRef.current;

    // Existing Smart Scroll Logic
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 100;
    setIsScrolledUp(!isAtBottom);

    // NEW: Infinite Scroll Trigger
    // We use < 5 instead of === 0 to make it feel smoother on mobile devices
    if (scrollTop < 5 && !isLoadingHistory) {
      loadMoreMessages();
    }
  };
  const loadMoreMessages = () => {
    if (!activeRoom || !activeRoom.messages || activeRoom.messages.length === 0)
      return;

    const cursorMessageId = activeRoom.messages[0].id; // The oldest message we currently see

    setIsLoadingHistory(true);

    // 1. Snapshot the scroll height BEFORE new messages render
    if (messagesContainerRef.current) {
      previousScrollHeightRef.current =
        messagesContainerRef.current.scrollHeight;
    }

    // 2. Fetch older messages from the backend
    socket?.emit(
      "fetch_history",
      activeRoom.id,
      cursorMessageId,
      (response: {
        success: boolean;
        messages: NonNullable<typeof activeRoom.messages>;
      }) => {
        if (response.success && response.messages.length > 0) {
          // Update global state
          prependMessages(activeRoom.id, response.messages);

          // 3. Wait for React to paint the new DOM nodes, then restore position
          requestAnimationFrame(() => {
            if (messagesContainerRef.current) {
              const newScrollHeight = messagesContainerRef.current.scrollHeight;
              const heightDifference =
                newScrollHeight - previousScrollHeightRef.current;

              // Nudge the scrollbar down by exactly the height of the new messages
              messagesContainerRef.current.scrollTop = heightDifference;
            }
          });
        }

        // Unlock the fetcher
        setIsLoadingHistory(false);
      },
    );
  };

  const typingUserIds = (activeRoom?.typingUsers || []) as unknown as string[];

  // Find the actual members who are typing, excluding the current user
  const typingMembers =
    activeRoom?.members?.filter(
      (m) => typingUserIds.includes(m.userId) && m.userId !== user?.id,
    ) || [];

  // Format the text (e.g., "Alice is typing", "Alice and Bob are typing")
  const getTypingText = () => {
    if (typingMembers.length === 0) return null;
    if (typingMembers.length === 1)
      return `${typingMembers[0].user?.username || "Someone"} is typing`;
    if (typingMembers.length === 2)
      return `${typingMembers[0].user?.username} and ${typingMembers[1].user?.username} are typing`;
    return `${typingMembers.length} people are typing`;
  };

  const typingText = getTypingText();
  // Pattern: run after the typing bubble mounts, using a threshold larger than the bubble height
  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container || typingMembers.length === 0) return;

    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;

    if (distanceFromBottom < 75) {
      container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
    }
  }, [typingMembers.length, messagesContainerRef]);

  const handleAttachmentLoad = () => {
    const container = messagesContainerRef.current;
    if (!container) return;

    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;

    if (distanceFromBottom < 200) {
      container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
    }
  };

  const handleMediaPlayCapture = (e: React.SyntheticEvent<HTMLDivElement>) => {
    const activeMedia = e.target;
    if (!(activeMedia instanceof HTMLMediaElement)) return;

    messagesContainerRef.current
      ?.querySelectorAll("video, audio")
      .forEach((media) => {
        if (media !== activeMedia) {
          (media as HTMLMediaElement).pause();
        }
      });
  };

  const handleSaveEdit = (msg: Message) => {
    const canSave =
      !isSaving &&
      editText.trim() !== msg.message.trim() &&
      (editText.trim().length > 0 || (msg.attachments?.length ?? 0) > 0);
    if (canSave) {
      setIsSaving(true);
      socket?.emit(
        "edit_message",
        {
          roomId: activeRoom?.id,
          messageId: messageEditing.messageId,
          newMessage: editText.trim(),
        },
        ({
          success,
          error,
          message,
        }: {
          success: boolean;
          error: string | null;
          message: UpdatedMessage;
        }) => {
          setIsSaving(false);
          if (success) {
            updateMessage(
              message.id,
              message.roomId,
              message.message,
              message.isEdited,
            );
            setMessageEditing({ isEditing: false, messageId: "" });
          } else {
            alert(error);
          }
        },
      );
    }
  };

  return (
    <>
      <div
        ref={messagesContainerRef}
        onScroll={handleScroll}
        onPlayCapture={handleMediaPlayCapture}
        className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto p-3 sm:p-4"
      >
        {activeRoom?.messages?.map((msg, index) => {
          const isMe = msg.senderId === user?.id && !msg.isAi;
          const isSystem = msg.username === "System";
          const isEditingThis =
            messageEditing.isEditing && messageEditing.messageId === msg.id;
          const hasAttachments = Boolean(
            msg.attachments && msg.attachments.length > 0,
          );
          const otherReaders = (msg.userIdRead ?? []).filter(
            (id) => id !== user?.id,
          );
          const isRead = otherReaders.length > 0;
          const canSave =
            !isSaving &&
            editText.trim() !== msg.message.trim() &&
            (editText.trim().length > 0 || hasAttachments);

          return (
            <div
              key={msg.id || index}
              className={`flex max-w-[92%] flex-col md:max-w-[70%] ${
                isMe ? "ml-auto items-end" : "mr-auto items-start"
              }`}
            >
              {!isMe && (
                <span className="text-xs text-gray-500 mb-1 ml-1">
                  {msg.username}
                </span>
              )}

              <div
                className={`text-sm md:text-base shadow-sm space-y-2 ${
                  hasAttachments ? "p-1.5" : "px-3.5 py-2.5"
                } ${
                  isMe
                    ? "bg-orange-600 text-white rounded-2xl rounded-tr-sm"
                    : "bg-white text-gray-800 rounded-2xl rounded-tl-sm border border-gray-100"
                }`}
              >
                {hasAttachments && (
                  <div className="space-y-1.5">
                    {msg.attachments!.map((attachment) => (
                      <AttachmentItem
                        key={attachment.id}
                        attachment={attachment}
                        isMe={isMe}
                        onMediaLoad={handleAttachmentLoad}
                        onExpand={(attachment) => setLightboxMedia(attachment)}
                      />
                    ))}
                  </div>
                )}

                {isEditingThis ? (
                  <div
                    className={`w-full min-w-0 space-y-2 ${
                      hasAttachments ? "px-1.5 pb-1" : "pt-0.5"
                    }`}
                  >
                    <textarea
                      rows={2}
                      autoFocus
                      disabled={isSaving}
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      onFocus={(e) => {
                        const len = e.currentTarget.value.length;
                        e.currentTarget.setSelectionRange(len, len);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape" && !isSaving) {
                          setMessageEditing({
                            isEditing: false,
                            messageId: undefined,
                          });
                        }
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleSaveEdit(msg);
                        }
                      }}
                      placeholder="Edit your message..."
                      className="w-full rounded-xl bg-orange-700/80 text-white placeholder-orange-200/70 border border-orange-300/40 focus:border-white focus:outline-none px-3 py-2 text-sm resize-none leading-relaxed disabled:opacity-60"
                    />

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-orange-100/75 hidden sm:inline">
                        Esc to cancel • Enter to save
                      </span>

                      <div className="flex items-center gap-1.5 ml-auto">
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            setMessageEditing({
                              isEditing: false,
                              messageId: undefined,
                            })
                          }
                          className="px-2.5 py-1 rounded-lg text-xs font-medium text-orange-100 hover:text-white hover:bg-orange-700/80 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(msg)}
                          disabled={!canSave}
                          className="px-3 py-1 rounded-lg text-xs font-semibold bg-white text-orange-600 hover:bg-orange-50 disabled:opacity-50 disabled:cursor-not-allowed shadow-xs transition-colors cursor-pointer"
                        >
                          {isSaving ? "Saving..." : "Save"}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {msg.message.trim().length > 0 && (
                      <p
                        className={`whitespace-pre-wrap wrap-break-word ${
                          hasAttachments ? "px-1.5" : ""
                        }`}
                      >
                        {msg.message}
                      </p>
                    )}

                    {(isMe || msg.isEdited) && (
                      <div
                        className={`flex items-center justify-end gap-2 text-[11px] ${
                          hasAttachments ? "px-1.5 pb-0.5" : ""
                        } ${isMe ? "text-orange-100/85" : "text-gray-400"}`}
                      >
                        {isMe && !isSystem && msg.id && (
                          <button
                            type="button"
                            onClick={() => {
                              setMessageEditing({
                                isEditing: true,
                                messageId: msg.id,
                              });
                              setEditText(msg.message);
                            }}
                            title="Edit message"
                            aria-label="Edit message"
                            className="inline-flex items-center gap-1 opacity-75 hover:opacity-100 hover:underline transition-opacity cursor-pointer"
                          >
                            <svg
                              className="w-3 h-3"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={2}
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z"
                              />
                            </svg>
                            <span>Edit</span>
                          </button>
                        )}

                        {msg.isEdited && (
                          <span className="italic opacity-80">(edited)</span>
                        )}

                        {isMe && (
                          <span
                            className="inline-flex items-center"
                            title={isRead ? "Read" : "Sent"}
                          >
                            {isRead ? (
                              <svg
                                className="w-4 h-4 text-sky-200"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={2.2}
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M2 12l5 5L17 7M9 17l3 3L22 10"
                                />
                              </svg>
                            ) : (
                              <svg
                                className="w-4 h-4 text-orange-200/80"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={2.2}
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M5 12l5 5L20 7"
                                />
                              </svg>
                            )}
                          </span>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
        {activeRoom &&
          streamingReplies[activeRoom.id]?.isStreaming && (
            <div className="flex flex-col mr-auto items-start max-w-[85%] md:max-w-[70%]">
              <span className="text-xs text-gray-500 mb-1 ml-1">
                AI Assistant
              </span>
              <div className="px-3.5 py-2.5 bg-white text-gray-800 rounded-2xl rounded-tl-sm border border-gray-100 shadow-sm text-sm md:text-base whitespace-pre-wrap wrap-break-word">
                {streamingReplies[activeRoom.id].content || (
                  <span className="flex gap-1 items-center py-1">
                    <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" />
                    <span
                      className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"
                      style={{ animationDelay: "150ms" }}
                    />
                    <span
                      className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"
                      style={{ animationDelay: "300ms" }}
                    />
                  </span>
                )}
              </div>
            </div>
          )}
        {typingMembers.length > 0 && (
          <div className="flex flex-col mr-auto items-start max-w-[85%] md:max-w-[70%] animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="px-4 py-3 bg-white text-gray-500 rounded-2xl rounded-tl-sm border border-gray-100 shadow-sm flex items-center gap-2">
              <span className="text-xs font-medium">{typingText}</span>
              <div className="flex gap-1 items-center mt-1">
                <div
                  className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"
                  style={{ animationDelay: "0ms" }}
                ></div>
                <div
                  className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"
                  style={{ animationDelay: "150ms" }}
                ></div>
                <div
                  className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"
                  style={{ animationDelay: "300ms" }}
                ></div>
              </div>
            </div>
          </div>
        )}
      </div>
      {lightboxMedia && (
        <MediaLightbox
          attachment={lightboxMedia}
          onClose={() => setLightboxMedia(null)}
        />
      )}
    </>
  );
}
