import { useChatStore } from "@/store/useChatStore";
import { Room } from "@/types/chat.type";

type RoomListpProps = {
  setIsSidebarOpen: (isOpen: boolean) => void;
  setIsMembersMenuOpen: (isOpen: boolean) => void;
  setIsIdCopied: (isCopied: boolean) => void;
  getRoomDisplayName: (room: Room) => string;
};

export default function RoomList({
  setIsSidebarOpen,
  setIsMembersMenuOpen,
  setIsIdCopied,
  getRoomDisplayName,
}: RoomListpProps) {
  const { rooms, activeRoom, setActiveRoom } = useChatStore((state) => state);
  return (
    <ul className="flex-1 overflow-y-auto">
      {rooms.map((room, index) => {
        const roomName = getRoomDisplayName(room);
        const isActive = activeRoom?.id === room.id;

        return (
          <li
            key={index}
            onClick={() => {
              if (room.id === activeRoom?.id) return;
              setActiveRoom(room);
              setIsMembersMenuOpen(false);
              setIsIdCopied(false);
              setIsSidebarOpen(false);
            }}
            className={`
              cursor-pointer p-4 border-b border-orange-900/30 transition-all flex justify-between items-center
              ${isActive ? "bg-orange-900 border-l-4 border-l-orange-500" : "hover:bg-orange-900/40 border-l-4 border-l-transparent"}
            `}
          >
            <span className="block font-medium truncate">{roomName}</span>
            {room.unreadMessagesCount > 0 && (
              <span className="bg-yellow-500/50 p-1 px-3 rounded-full">
                {" "}
                {room.unreadMessagesCount}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
