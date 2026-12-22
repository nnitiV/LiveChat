import { PeerConnectionData } from "@/types/call.type";
import { useEffect, useRef } from "react";

export default function RemotePeerTile({ peer }: { peer: PeerConnectionData }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !peer.stream) return;

    videoEl.srcObject = peer.stream;
    videoEl.play().catch((err) => console.error("Playback blocked:", err));

    return () => {
      videoEl.srcObject = null;
    };
  }, [peer.stream]);

  return (
    <div className="relative h-full min-h-0 w-full min-w-0 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-lg">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className="h-full w-full object-cover"
      />

      {peer.isReconnecting ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 backdrop-blur-sm">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-white border-t-transparent" />
          <p className="text-sm font-medium text-white">Reconnecting...</p>
        </div>
      ) : !peer.stream ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-900 text-zinc-400">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-zinc-800 text-lg font-semibold text-zinc-200">
            {(peer.peerName?.[0] ?? "?").toUpperCase()}
          </div>
          <p className="text-sm">Connecting stream...</p>
        </div>
      ) : null}

      <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-md bg-black/60 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
        <span>{peer.peerName || `User ${peer.peerId.slice(0, 6)}`}</span>
      </div>
    </div>
  );
}
