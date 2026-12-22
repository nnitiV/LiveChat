import { useGlobalSocket } from "@/providers/SocketProvider";
import { useChatStore } from "@/store/useChatStore";
import { useUserStore } from "@/store/useUserStore";
import { Room } from "@/types/chat.type";
import { useState } from "react";

type SidebarRoomActionsProps = {
  setIsSearchModalOpen: (isOpen: boolean) => void;
};

export default function SidebarRoomActions({
  setIsSearchModalOpen,
}: SidebarRoomActionsProps) {
  const user = useUserStore((state) => state.user);
  const socket = useGlobalSocket();
  const {
    rooms,
    setActiveRoom,
    addRoom,
  } = useChatStore((state) => state);
  const [newRoom, setNewRoom] = useState<string>("");

  const createNewRoom = () => {
    if (
      rooms.find((room) => room.id === newRoom) ||
      newRoom.startsWith("user")
    ) {
      alert("You can't enter a user's personal room.");
      return;
    }
    socket?.emit(
      "create_new_room",
      newRoom,
      user?.id,
      (response: Room | { error: string }) => {
        if ("error" in response) {
          alert(response.error);
          return;
        }
        addRoom(response);
        setActiveRoom(response);
      },
    );
    setNewRoom("");
  };

  const joinRoom = () => {
    if (
      rooms.find((room) => room.id === newRoom) ||
      newRoom.startsWith("user")
    ) {
      alert("You can't enter this room.");
      return;
    }
    socket?.emit(
      "join_room",
      newRoom,
      user?.id,
      (response: Room | { error: string }) => {
        if ("error" in response) {
          alert(response.error);
          return;
        }
        addRoom(response);
        setActiveRoom(response);
      },
    );
    setNewRoom("");
  };
  return (
    <div className="p-4 flex flex-col gap-3 border-b border-orange-900/50">
      <input
        className="p-2.5 w-full bg-orange-900/40 rounded border border-orange-800 outline-none focus:border-orange-400 placeholder:text-orange-800 text-sm transition-all"
        type="text"
        value={newRoom}
        onChange={(e) => setNewRoom(e.target.value)}
        placeholder="New room name or existing room id"
      />
      {/* Group Actions */}
      <div className="flex gap-2">
        <button
          onClick={createNewRoom}
          className="flex-1 bg-orange-600 hover:bg-orange-500 py-2 rounded text-sm font-semibold transition-colors"
        >
          Create
        </button>
        <button
          onClick={joinRoom}
          className="flex-1 bg-orange-800 hover:bg-orange-700 py-2 rounded text-sm font-semibold transition-colors"
        >
          Join
        </button>
      </div>

      {/* New Direct Message Trigger */}
      <div className="pt-3 mt-3 border-t border-orange-900/40">
        <button
          onClick={() => setIsSearchModalOpen(true)}
          className="w-full bg-orange-700/40 hover:bg-orange-600/60 hover:cursor-pointer py-2 rounded text-sm font-semibold transition-colors flex items-center justify-center gap-2"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 4v16m8-8H4"
            />
          </svg>
          New Direct Message
        </button>
      </div>
    </div>
  );
}
