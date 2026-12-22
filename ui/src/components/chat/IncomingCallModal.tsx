import { useCallStore } from "@/store/useCallStore";
import { useGlobalSocket } from "@/providers/SocketProvider";
import { acceptCall } from "@/hooks/useWebRTC"; // Adjust import

export default function IncomingCallModal() {
  const { status, callerName, endCall } = useCallStore();
  const { roomId } = useCallStore((state) => state);
  const socket = useGlobalSocket();

  // Only render if we are currently ringing
  if (status !== "ringing") return null;

  const handleAccept = async () => {
    if (socket) await acceptCall(socket);
  };


const handleDecline = () => {
  if (socket && roomId) {
    socket.emit("end_call", { roomId });
  }
  endCall();
};

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-2xl shadow-2xl flex flex-col items-center max-w-sm w-full animate-in fade-in zoom-in duration-200">
        
        {/* Ringing Animation */}
        <div className="w-20 h-20 bg-zinc-800 rounded-full flex items-center justify-center mb-4 relative">
          <div className="absolute inset-0 border-4 border-orange-500 rounded-full animate-ping opacity-50"></div>
          <span className="text-3xl relative z-10">📞</span>
        </div>

        <h2 className="text-2xl font-bold text-white mb-1">{callerName}</h2>
        <p className="text-zinc-400 mb-8">Incoming video call...</p>

        <div className="flex w-full gap-4">
          <button
            onClick={handleDecline}
            className="flex-1 py-3 bg-red-500/20 text-red-500 hover:bg-red-500 hover:text-white rounded-xl font-semibold transition-colors"
          >
            Decline
          </button>
          <button
            onClick={handleAccept}
            className="flex-1 py-3 bg-green-500/20 text-green-500 hover:bg-green-500 hover:text-white rounded-xl font-semibold transition-colors"
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}