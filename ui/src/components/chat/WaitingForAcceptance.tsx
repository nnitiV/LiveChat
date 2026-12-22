import { useChatStore } from "@/store/useChatStore";
import { Room } from "@/types/chat.type";

type WaitingForAcceptanceProps = {
    getRoomDisplayName: (room: Room) => string;
}

export default function WaitingForAcceptance({
  getRoomDisplayName,
}: WaitingForAcceptanceProps) {
  const activeRoom = useChatStore((state) => state.activeRoom);
  return (
    <div className="text-gray-500 font-medium flex items-center gap-2">
      <svg
        className="w-5 h-5 animate-spin"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
        />
      </svg>
      Waiting for {activeRoom ? getRoomDisplayName(activeRoom) : "requested user"} to accept your request...
    </div>
  );
}
