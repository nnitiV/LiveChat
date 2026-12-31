"use client";
import MainChat from "@/components/chat/MainChat";
import SearchModal from "@/components/chat/SearchModal";
import Sidebar from "@/components/chat/Sidebar";
import StartPrivateChatModal from "@/components/chat/StartPrivateChatModal";
import useChatListener from "@/hooks/useChatListener";
import { useGlobalSocket } from "@/providers/SocketProvider";
import { useChatStore } from "@/store/useChatStore";
import { useUserStore } from "@/store/useUserStore";
import { Room, RoomType, TargetUserForChatType } from "@/types/chat.type";
import { useEffect, useRef, useState } from "react";

export default function Chat() {
  const {
    activeRoom,
    setActiveRoom,
    addRoom,
    updateMessages,
  } = useChatStore((state) => state);
  const user = useUserStore((state) => state.user);
  const socket = useGlobalSocket();
  // 1. Add refs for scrolling
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [isMembersMenuOpen, setIsMembersMenuOpen] = useState(false);
  const [isIdCopied, setIsIdCopied] = useState(false);
  const [targetUserForChat, setTargetUserForChat] = useState<TargetUserForChatType | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useChatListener();

  useEffect(() => {
    // Mark messages as read when the active room changes and there are unread messages - Possible separated function for this logic
    if (activeRoom && user && activeRoom.unreadMessagesCount > 0) {
      const messagesToRead = activeRoom.messages.filter(
        (msg) => !msg.userIdRead.find((userId) => userId === user.id),
      );
      if (messagesToRead.length <= 0) return;
      socket?.emit(
        "read_message",
        messagesToRead.map((msg) => msg.id),
      );
      updateMessages(activeRoom.id, messagesToRead, 0);
    }
  }, [activeRoom, user, updateMessages, socket]);

  // Scroll logic
  useEffect(() => {
    if (!messagesContainerRef.current) return;

    // If you are NOT scrolled up reading history, snap to bottom
    if (!isScrolledUp) {
      messagesContainerRef.current.scrollTo({
        top: messagesContainerRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [activeRoom?.messages, isScrolledUp]);

  // Snap to bottom logic
  useEffect(() => {
    if (messagesContainerRef.current) {
      // Instantly snap to bottom on room change, reset scroll state
      messagesContainerRef.current.scrollTop =
        messagesContainerRef.current.scrollHeight;
      setIsScrolledUp(false);
    }
  }, [activeRoom?.id]);

  // Reset state whenever the modal closes
  const closeSearchModal = () => {
    setIsSearchModalOpen(false);
    setSearchQuery("");
    setSearchError(null);
  };

  // Handle Escape key to close the modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isSearchModalOpen) {
        closeSearchModal(); // <-- Use the clean handler here
      }
    };

    if (isSearchModalOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSearchModalOpen]);

  const getRoomDisplayName = (room: Room | null) => {
    if (!room) return "Select a room";

    if (room.type === RoomType.AI) return "AI Assistant";

    if (room.name.split("user_")[1] === user?.id) return "YOU";

    if (room.type === RoomType.PRIVATE) {
      const otherMember = room.members?.find((m) => m.userId !== user?.id);
      return otherMember
        ? otherMember.user?.username || otherMember.userId
        : "You";
    }

    return room.name; // Fallback to standard name for GROUP chats
  };

  const handleStartPrivateChat = () => {
    const query = searchQuery.trim();
    if (!query) return;

    if (query === user?.username || query === user?.id) {
      setSearchError("You cannot start a direct message with yourself.");
      return;
    }

    // Socket emit with callback
    socket?.emit(
      "start_private_chat",
      query,
      (response: { error?: string; room?: Room }) => {
        if (response.error) {
          setSearchError(response.error);
          return;
        }

        if (response.room) {
          addRoom(response.room);
          setActiveRoom(response.room);
          setIsSearchModalOpen(false);
          closeSearchModal();
        }
      },
    );
  };
  return (
    <>
      {/* Main area */}
      <div className="flex h-dvh min-h-0 w-full min-w-0 overflow-hidden bg-gray-50 font-sans">
        <Sidebar
          isSidebarOpen={isSidebarOpen}
          setIsSidebarOpen={setIsSidebarOpen}
          setIsSearchModalOpen={setIsSearchModalOpen}
          getRoomDisplayName={getRoomDisplayName}
          setIsIdCopied={setIsIdCopied}
          setIsMembersMenuOpen={setIsMembersMenuOpen}
        />

        {/* Main Chat Area */}
        <MainChat
          getRoomDisplayName={getRoomDisplayName}
          messagesContainerRef={messagesContainerRef}
          setIsScrolledUp={setIsScrolledUp}
          setIsSidebarOpen={setIsSidebarOpen}
          setTargetUserForChat={setTargetUserForChat}
          isIdCopied={isIdCopied}
          isMembersMenuOpen={isMembersMenuOpen}
          setIsIdCopied={setIsIdCopied}
          setIsMembersMenuOpen={setIsMembersMenuOpen}
        />
      </div>
      
      {/* User Search Modal */}
      {isSearchModalOpen && (
        <SearchModal
        searchError={searchError}
        closeSearchModal={closeSearchModal}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        handleStartPrivateChat={handleStartPrivateChat}
        />
      )}
      {/* Target User Modal */}
      {targetUserForChat && (
        <StartPrivateChatModal
          targetUserForChat={targetUserForChat}
          setTargetUserForChat={setTargetUserForChat}
          handleStartPrivateChat={handleStartPrivateChat}
        />
      )}
    </>
  );
}
