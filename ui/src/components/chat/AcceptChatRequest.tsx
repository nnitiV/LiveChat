import { useGlobalSocket } from "@/providers/SocketProvider";
import { useChatStore } from "@/store/useChatStore";
import { Room } from "@/types/chat.type";

type AcceptChatRequestProps = {
  getRoomDisplayName: (room: Room) => string;
  acceptRequest: () => void;
};
export default function AcceptChatRequest({ getRoomDisplayName, acceptRequest }: AcceptChatRequestProps) {
    const activeRoom = useChatStore((state) => state.activeRoom);
    const socket = useGlobalSocket();
  return (
    <div className="flex flex-col items-center gap-3">
      <p className="text-gray-800 font-medium">
        <span className="font-bold">{activeRoom && getRoomDisplayName(activeRoom)}</span>{" "}
        wants to start a private chat with you.
      </p>
      <div className="flex gap-3">
        <button
          onClick={acceptRequest}
          className="bg-orange-600 hover:bg-orange-700 text-white px-6 py-2 rounded-full text-sm font-semibold transition-colors shadow-sm"
        >
          Accept Request
        </button>
        <button
          onClick={() => socket?.emit("decline_request", activeRoom?.id)}
          className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-6 py-2 rounded-full text-sm font-semibold transition-colors"
        >
          Decline
        </button>
      </div>
    </div>
  );
}
