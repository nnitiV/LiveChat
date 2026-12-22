import { useRef } from "react";

export default function LocalVideoStream() {
  // 1. Create a reference to the physical DOM element
  const localVideoRef = useRef<HTMLVideoElement>(null);

  const startLocalStream = async () => {
    try {
      // 2. Request hardware access from the OS
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true, // You can toggle these based on UI buttons later
      });

      // 3. Bind the live stream object directly to the DOM element
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      // TODO: Save this 'stream' to a state or store so we can send it to the RTCPeerConnection later

    } catch (error) {
      console.error("Camera access denied or hardware error:", error);
    }
  };

  return (
    <div className="flex flex-col items-center p-4 bg-zinc-900 rounded-xl">
      {/* 
        autoPlay: Forces the video to play once the stream is attached 
        playsInline: Required for iOS Safari to not force full-screen 
        muted: CRITICAL for your local video, otherwise you will hear a harsh audio feedback loop of your own voice 
      */}
      <video
        ref={localVideoRef}
        autoPlay
        playsInline
        muted
        className="w-full max-w-sm aspect-video bg-black rounded-lg border border-zinc-800 object-cover shadow-lg"
      />
      
      <button
        onClick={startLocalStream}
        className="mt-4 px-6 py-2 bg-orange-600 hover:bg-orange-500 text-white font-semibold rounded-lg transition-colors"
      >
        Turn on Camera
      </button>
    </div>
  );
}