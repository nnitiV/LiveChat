import { useGlobalSocket } from "@/providers/SocketProvider";
import { Room, TargetUserForChatType } from "@/types/chat.type";
import MembersList from "./MembersList";
import CopyButton from "../icons/CopyIcon";
import GreenCheckmark from "../icons/GreenCheckmarkIcon";
import HamburguerIcon from "../icons/HamburguerIcon";
import UsersIcon from "../icons/UsersIcon";
import LeaveIcon from "../icons/LeaveIcon";
import CloseIcon from "../icons/CloseIcon";
import { useUserStore } from "@/store/useUserStore";
import { useChatStore } from "@/store/useChatStore";
import { initiateCall, joinGroupCall } from "@/hooks/useWebRTC";
import { useCallStore } from "@/store/useCallStore";
import { useShallow } from "zustand/react/shallow";

type MainChatHeaderProps = {
  isMembersMenuOpen: boolean;
  isIdCopied: boolean;
  setIsSidebarOpen: (isOpen: boolean) => void;
  getRoomDisplayName: (room: Room) => string;
  setTargetUserForChat: (user: TargetUserForChatType) => void;
  setIsMembersMenuOpen: (isOpen: boolean) => void;
  setIsIdCopied: (isCopied: boolean) => void;
};

export default function MainChatHeader({
  isMembersMenuOpen,
  isIdCopied,
  setIsSidebarOpen,
  getRoomDisplayName,
  setTargetUserForChat,
  setIsMembersMenuOpen,
  setIsIdCopied,
}: MainChatHeaderProps) {
  const socket = useGlobalSocket();
  const user = useUserStore((state) => state.user);
  const roomId = useChatStore((state) => state.activeRoom?.id);
  const { status, activeGroupCalls } = useCallStore(
    useShallow((state) => ({
      status: state.status,
      activeGroupCalls: state.activeGroupCalls,
    })),
  );
  const {
    rooms,
    activeRoom,
    setActiveRoom,
    getRoomByRoomId,
    updateRoom,
    removeRoom,
  } = useChatStore((state) => state);

  const activeGroupCall =
    roomId && activeRoom?.type !== "PRIVATE" && activeRoom?.type !== "AI"
      ? activeGroupCalls[roomId]
      : undefined;

  const leaveRoom = () => {
    socket?.emit(
      "leave_room",
      activeRoom?.id,
      (response: string | { error: string }) => {
        if (typeof response !== "string") {
          alert(response.error);
          return;
        }
        removeRoom(response);
        if (activeRoom?.id === response && rooms.length > 0) {
          setActiveRoom(rooms[0]);
        }
      },
    );
  };

  const copyRoomId = () => {
    if (activeRoom?.id) {
      navigator.clipboard.writeText(activeRoom.id);
      setIsIdCopied(true);
      setTimeout(() => setIsIdCopied(false), 2000);
    }
  };

  const handleStartCall = async () => {
    if (!socket || !user || !roomId) return;
    if (status !== "idle") {
      console.warn("Cannot start a call: already in a call or ringing.");
      return;
    }

    const room = getRoomByRoomId(roomId);
    if (!room || !room.members) return;

    if (room.type === "PRIVATE") {
      const targetUser = room.members.find(
        (member) => member.userId !== user.id,
      );
      if (!targetUser) return;

      await initiateCall(
        roomId,
        targetUser.userId,
        socket,
        getRoomDisplayName(room),
      );
    } else {
      await joinGroupCall(roomId, socket);
    }
  };

  return (
    <header className="relative z-10 flex min-h-16 shrink-0 items-center justify-between border-b bg-white px-3 py-3 shadow-sm sm:h-18 sm:px-4">
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden sm:gap-4">
        <button
          className="-ml-2 rounded-lg p-2 text-gray-600 transition-colors hover:bg-gray-100 md:hidden"
          onClick={() => setIsSidebarOpen(true)}
        >
          <HamburguerIcon />
        </button>
        <div className="flex min-w-0 flex-col overflow-hidden">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-base font-bold text-gray-800 sm:text-lg">
              {activeRoom ? getRoomDisplayName(activeRoom) : "Select a Room"}
            </h2>
            {activeGroupCall && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                Live Call
              </span>
            )}
          </div>
          {activeRoom && (
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="max-w-[38vw] truncate font-mono text-xs text-gray-500 sm:max-w-none">
                ID: {activeRoom.id}
              </span>
              <button
                onClick={copyRoomId}
                className="rounded p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
                title="Copy Room ID"
              >
                {isIdCopied ? <GreenCheckmark /> : <CopyButton />}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Call & Members Actions */}
      {activeRoom &&
        activeRoom.type !== "AI" &&
        getRoomDisplayName(activeRoom) !== "YOU" && (
        <div className="relative flex shrink-0 items-center gap-1 sm:gap-1.5">
          {activeGroupCall ? (
            <button
              onClick={handleStartCall}
              disabled={status !== "idle"}
              title={
                activeGroupCall.starterName
                  ? `Join call started by ${activeGroupCall.starterName}`
                  : "Join active group call"
              }
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 sm:px-3.5"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
              </span>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-3.5 w-3.5"
              >
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
              <span className="hidden sm:inline">Join Call</span>
            </button>
          ) : (
            <button
              onClick={handleStartCall}
              disabled={status !== "idle"}
              title={
                activeRoom.type === "PRIVATE"
                  ? "Start Call"
                  : "Start Group Call"
              }
              className="cursor-pointer rounded-lg p-2 text-black/75 transition-colors hover:bg-orange-800/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
              >
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
            </button>
          )}

          <button
            onClick={() => setIsMembersMenuOpen(!isMembersMenuOpen)}
            className={`flex cursor-pointer items-center gap-2 rounded-lg p-2 transition-colors ${
              isMembersMenuOpen
                ? "bg-orange-100 text-orange-700"
                : "hover:bg-orange-800/50 hover:text-white"
            }`}
            title="View Members"
          >
            <UsersIcon />
          </button>

          {/* Dropdown Menu */}
          {isMembersMenuOpen && (
            <div className="absolute right-0 top-full mt-2 w-[min(18rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-gray-100 bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b bg-gray-50 px-4 py-3">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Members — {activeRoom.members?.length || 0}
                </span>
                <button
                  onClick={() => setIsMembersMenuOpen(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <CloseIcon />
                </button>
              </div>

              <MembersList
                activeRoom={activeRoom}
                user={user}
                setTargetUserForChat={setTargetUserForChat}
                updateRoom={updateRoom}
                setActiveRoom={setActiveRoom}
              />

              {/* Footer Actions */}
              <footer className="border-t bg-gray-50 p-3">
                <button
                  onClick={leaveRoom}
                  className="flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold text-red-600 transition-colors hover:bg-red-100"
                >
                  <LeaveIcon />
                  Leave Group
                </button>
              </footer>
            </div>
          )}
        </div>
      )}
    </header>
  );
}