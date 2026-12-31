import { useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useCallStore } from "@/store/useCallStore";
import { useGlobalSocket } from "@/providers/SocketProvider";
import RemotePeerTile from "./RemotePeerTile";
import { startScreenShare, stopScreenShare } from "@/hooks/useWebRTC";

type VideoRoomProps = {
  isMinimized?: boolean;
};

const getGridClasses = (count: number): string => {
  if (count <= 1) return "grid-cols-1 grid-rows-1";
  if (count === 2) return "grid-cols-1 md:grid-cols-2 auto-rows-fr";
  if (count <= 4) return "grid-cols-2 auto-rows-fr";
  return "grid-cols-2 lg:grid-cols-3 auto-rows-fr";
};

export default function VideoRoom({ isMinimized = false }: VideoRoomProps) {
  const {
    status,
    roomId,
    localStream,
    screenStream,
    isMicMuted,
    isCameraOff,
    peers,
    isGroup,
    setCallMinimized,
    endCall,
    toggleMic,
    toggleCamera,
  } = useCallStore(
    useShallow((state) => ({
      status: state.status,
      roomId: state.roomId,
      localStream: state.localStream,
      screenStream: state.screenStream,
      isMicMuted: state.isMicMuted,
      isCameraOff: state.isCameraOff,
      peers: state.peers,
      isGroup: state.isGroup,
      setCallMinimized: state.setCallMinimized,
      endCall: state.endCall,
      toggleMic: state.toggleMic,
      toggleCamera: state.toggleCamera,
    })),
  );

  const peerList = Object.values(peers);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const socket = useGlobalSocket();
  const [isScreenSharePending, setIsScreenSharePending] = useState(false);

  const handleEndCall = () => {
    if (socket && roomId) {
      socket.emit("end_call", { roomId });
    }
    endCall();
  };

  const handleScreenShare = async () => {
    if (isScreenSharePending) return;
    setIsScreenSharePending(true);
    try {
      if (screenStream) {
        await stopScreenShare();
      } else {
        await startScreenShare();
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.error("Screen sharing failed:", error);
      alert(
        error instanceof Error ? error.message : "Unable to share your screen.",
      );
    } finally {
      setIsScreenSharePending(false);
    }
  };

  const containerClassName = isMinimized
    ? "absolute bottom-24 right-3 z-30 flex h-48 w-64 flex-col overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 shadow-2xl sm:bottom-5 sm:right-5 sm:h-56 sm:w-80"
    : "relative flex h-full min-h-0 flex-1 flex-col bg-zinc-950 p-2 pb-24 sm:p-4 sm:pb-24";

  useEffect(() => {
    const videoEl = localVideoRef.current;
    const previewStream = screenStream ?? localStream;
    if (!videoEl || !previewStream) return;

    videoEl.srcObject = previewStream;

    return () => {
      videoEl.srcObject = null;
    };
  }, [localStream, screenStream]);

  return (
    <div className={containerClassName}>
      {isMinimized ? (
        <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent px-2 py-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            Call in progress
          </span>
          <button
            type="button"
            onClick={() => setCallMinimized(false)}
            className="rounded-md bg-white/15 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-white/25"
            aria-label="Expand call"
            title="Expand call"
          >
            Expand
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setCallMinimized(true)}
          className="absolute left-4 top-4 z-20 inline-flex items-center gap-2 rounded-full border border-zinc-700 bg-zinc-900/90 px-3 py-2 text-sm font-medium text-white shadow-lg backdrop-blur-md transition-colors hover:bg-zinc-800"
          aria-label="Return to chats"
          title="Return to chats"
        >
          <svg
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M15 18l-6-6 6-6" />
            <path d="M9 12h12" />
            <path d="M3 5v14" />
          </svg>
          <span>Chats</span>
        </button>
      )}

      {/* Main Stage: Empty State vs. Dynamic Multi-Peer Grid */}
      {peerList.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-xl border border-zinc-800 bg-zinc-900/80 text-zinc-400">
          <div className="flex h-16 w-16 animate-pulse items-center justify-center rounded-full bg-zinc-800 text-2xl">
            <span aria-hidden="true">{isGroup ? "👥" : "📞"}</span>
          </div>
          <div className="text-center">
            <p className="text-lg font-medium text-zinc-200">
              {isGroup
                ? "Waiting for others to join..."
                : status === "calling"
                  ? "Ringing..."
                  : "Connecting..."}
            </p>
            {isGroup && (
              <p className="mt-1 text-xs text-zinc-500">
                Others in this room can join at any time
              </p>
            )}
          </div>
        </div>
      ) : (
        <div
          className={`grid min-h-0 flex-1 gap-3 ${getGridClasses(peerList.length)}`}
        >
          {peerList.map((peer) => (
            <RemotePeerTile key={peer.peerId} peer={peer} />
          ))}
        </div>
      )}

      {/* Local Video PiP (You) */}
      <div
        className={`group absolute bottom-24 right-3 z-10 aspect-video w-28 overflow-hidden rounded-xl border-2 border-zinc-700/80 bg-zinc-900 shadow-2xl transition-all sm:right-6 sm:w-48 ${
          isMinimized ? "hidden" : ""
        }`}
      >
        <video
          ref={localVideoRef}
          autoPlay
          playsInline
          muted
          className={`h-full w-full object-cover ${screenStream ? "object-contain" : "-scale-x-100"}`}
        />
        <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-0.5 text-xs font-medium text-white backdrop-blur-sm">
          You {isMicMuted ? "(Muted)" : ""}
        </span>
      </div>

      {/* Call Controls Bar */}
      <div
        className={`absolute left-1/2 z-10 flex -translate-x-1/2 items-center rounded-full border border-zinc-800 bg-zinc-900/90 shadow-2xl backdrop-blur-md ${
          isMinimized
            ? "bottom-2 gap-1 px-1.5 py-1"
            : "bottom-6 gap-2 px-2.5 py-2 sm:gap-3 sm:px-4 sm:py-2.5"
        }`}
      >
        <button
          type="button"
          onClick={toggleMic}
          aria-label={isMicMuted ? "Unmute microphone" : "Mute microphone"}
          aria-pressed={isMicMuted}
          className={`rounded-full transition-all ${
            isMinimized ? "p-2" : "p-3 sm:p-3.5"
          } ${
            isMicMuted
              ? "bg-red-500/20 text-red-400 hover:bg-red-500/30"
              : "bg-zinc-800 text-white hover:bg-zinc-700"
          }`}
        >
          {isMicMuted ? (
            <svg
              aria-hidden="true"
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="1" y1="1" x2="23" y2="23" />
              <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6" />
              <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23" />
              <line x1="12" y1="19" x2="12" y2="23" />
              <line x1="8" y1="23" x2="16" y2="23" />
            </svg>
          ) : (
            <svg
              aria-hidden="true"
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="22" />
            </svg>
          )}
        </button>

        {!isMinimized && (
          <button
            type="button"
            onClick={handleEndCall}
            className="rounded-full bg-red-600 px-4 py-3 text-sm font-semibold text-white shadow-lg transition-all hover:bg-red-500 active:scale-95 sm:px-6"
          >
            End Call
          </button>
        )}

        <button
          type="button"
          onClick={handleScreenShare}
          disabled={isScreenSharePending}
          title={screenStream ? "Stop sharing screen" : "Share screen"}
          aria-label={screenStream ? "Stop sharing screen" : "Share screen"}
          aria-pressed={Boolean(screenStream)}
          className={`rounded-full transition-all ${
            isMinimized ? "p-2" : "p-3 sm:p-3.5"
          } ${
            screenStream
              ? "bg-orange-500/20 text-orange-300 hover:bg-orange-500/30"
              : "bg-zinc-800 text-white hover:bg-zinc-700"
          } disabled:cursor-wait disabled:opacity-60`}
        >
          <svg
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="4" width="18" height="13" rx="2" />
            <path d="M8 21h8M12 17v4m-3-9 2-2 2 2m-2-2v5" />
          </svg>
        </button>

        <button
          type="button"
          onClick={toggleCamera}
          aria-label={isCameraOff ? "Turn camera on" : "Turn camera off"}
          aria-pressed={isCameraOff}
          className={`rounded-full transition-all ${
            isMinimized ? "p-2" : "p-3 sm:p-3.5"
          } ${
            isCameraOff
              ? "bg-red-500/20 text-red-400 hover:bg-red-500/30"
              : "bg-zinc-800 text-white hover:bg-zinc-700"
          }`}
        >
          {isCameraOff ? (
            <svg
              aria-hidden="true"
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="1" y1="1" x2="23" y2="23" />
              <path d="M21 17.18V10l-6-4v6.18" />
              <path d="M9 3h6v4l-1.5-1" />
              <path d="M2 10v6c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2v-4" />
            </svg>
          ) : (
            <svg
              aria-hidden="true"
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m22 8-6 4 6 4V8Z" />
              <rect x="2" y="6" width="14" height="12" rx="2" ry="2" />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
}