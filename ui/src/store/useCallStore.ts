import { clearAllPendingCandidates } from "@/hooks/useWebRTC";
import { CallStatus, PeerConnectionData } from "@/types/call.type";
import { create } from "zustand";

interface CallState {
  status: CallStatus;
  isCallMinimized: boolean;
  roomId: string | null;
  callerId: string | null;
  callerName: string | null;
  isGroup: boolean;
  offer: RTCSessionDescriptionInit | null;
  isMicMuted: boolean;
  isCameraOff: boolean;

  // The actual WebRTC objects
  localStream: MediaStream | null;
  screenStream: MediaStream | null;
  screenAudioContext: AudioContext | null;
  peers: Record<string, PeerConnectionData>; // Mapping of peerId to PeerConnectionData
  activeGroupCalls: Record<string, { starterName?: string }>,

  // Actions
  toggleMic: () => void;
  toggleCamera: () => void;
  setScreenStream: (stream: MediaStream | null) => void;
  setScreenAudioContext: (context: AudioContext | null) => void;
  setCallMinimized: (isMinimized: boolean) => void;
  setIncomingCall: (
    roomId: string,
    callerId: string,
    callerName: string,
    isGroup: boolean,
    offer: RTCSessionDescriptionInit,
  ) => void;
  setCallActive: (
    local: MediaStream,
    roomId?: string,
    isGroup?: boolean
  ) => void;
  setRejoiningCall: (
    roomId: string,
    isGroup: boolean,
    local: MediaStream,
  ) => void;
  setCalling: (
    roomId: string,
    local: MediaStream,
  ) => void;
  endCall: () => void;
  addPeer: (peerId: string, peerName: string | undefined, pc: RTCPeerConnection, stream: MediaStream | null) => void;
  setPeerStream: (peerId: string, stream: MediaStream | null) => void;
  setPeerReconnecting: (peerId: string, isReconnecting: boolean) => void;
  removePeer: (peerId: string) => void;
  setGroupCallActive: (roomId: string, starterName?: string) => void;
  clearGroupActive: (roomId: string) => void;
}

export const useCallStore = create<CallState>((set, get) => ({
  status: "idle",
  isCallMinimized: false,
  isGroup: false,
  roomId: null,
  callerId: null,
  callerName: null,
  offer: null,
  isMicMuted: false,
  isCameraOff: false,
  localStream: null,
  screenStream: null,
  screenAudioContext: null,
  peers: {},
  activeGroupCalls: {},
  setIncomingCall: (roomId, callerId, callerName, isGroup, offer) =>
    set({ status: "ringing", roomId, callerId, callerName, isGroup, offer }),

  setCalling: (roomId, local) =>
    set({
      status: "calling",
      isCallMinimized: false,
      roomId,
      localStream: local,
    }),

  setCallActive: (local, roomId?, isGroup?) =>
    set({
      status: "active",
      isCallMinimized: false,
      localStream: local,
      roomId: roomId ?? get().roomId,
      isGroup: isGroup ?? get().isGroup,
    }),

  setRejoiningCall: (roomId, isGroup, local) =>
    set({
      roomId,
      isGroup,
      status: "active",
      isCallMinimized: false,
      localStream: local,
    }),

  toggleMic: () => {
    const { localStream, isMicMuted } = get();
    if (localStream) {
      localStream.getAudioTracks().forEach((track) => {
        // If it was muted (true), we enable it (true). If it was active (false), we disable it (false).
        track.enabled = isMicMuted;
      });
      set({ isMicMuted: !isMicMuted });
    }
  },

  toggleCamera: () => {
    const { localStream, isCameraOff } = get();
    if (localStream) {
      localStream.getVideoTracks().forEach((track) => {
        track.enabled = isCameraOff;
      });
      set({ isCameraOff: !isCameraOff });
    }
  },
  setScreenStream: (stream) => set({ screenStream: stream }),
  setScreenAudioContext: (context) => set({ screenAudioContext: context }),
  setCallMinimized: (isMinimized) => set({ isCallMinimized: isMinimized }),
  endCall: () => {
    const { localStream, screenStream, screenAudioContext } = get();
    // Hardware cleanup: turn off the camera light!
    localStream?.getTracks().forEach((track) => track.stop());
    screenStream?.getTracks().forEach((track) => track.stop());
    if (screenAudioContext && screenAudioContext.state !== "closed") {
      void screenAudioContext.close().catch((error: unknown) => {
        console.error("Failed to close screen-share audio context:", error);
      });
    }
    const peers = get().peers;
    // Close all peer connections and stop their streams
    Object.values(peers).forEach((peerData) => {
      peerData.connection.close();
      peerData.stream?.getTracks().forEach((track) => track.stop());
    });
    clearAllPendingCandidates();
    set({
      status: "idle" as CallStatus,
      isCallMinimized: false,
      isCameraOff: false,
      isMicMuted: false,
      isGroup: false,
      roomId: null,
      callerId: null,
      callerName: null,
      offer: null,
      localStream: null,
      screenStream: null,
      screenAudioContext: null,
      peers: {},
    });
  },

  addPeer: (peerId, peerName, pc, stream) => {
    set((state) => ({
      peers: {
        ...state.peers,
        [peerId]: {
          peerId,
          peerName,
          connection: pc,
          stream,
          isReconnecting: false,
        },
      },
    }));
  },

  setGroupCallActive: (roomId, starterName) => {
    set((state) => ({
      activeGroupCalls: {
        ...state.activeGroupCalls,
        [roomId]: {
          starterName,
        }
      }
    }))
  },

  setPeerStream: (peerId, stream) => {
    set((state) => {
      const peerData = state.peers[peerId];
      if (peerData) {
        return {
          peers: {
            ...state.peers,
            [peerId]: { ...peerData, stream },
          },
        };
      }
      return {};
    });
  },

  setPeerReconnecting: (peerId, isReconnecting) => {
    set((state) => {
      const peerData = state.peers[peerId];
      if (peerData) {
        return {
          peers: {
            ...state.peers,
            [peerId]: { ...peerData, isReconnecting },
          },
        };
      }
      return {};
    });
  },

  removePeer: (peerId) => {
    const { peers } = get();
    if (peers[peerId]) {
      // Close the peer connection and stop its stream
      peers[peerId].connection.close();
      peers[peerId].stream?.getTracks().forEach((track) => track.stop());
      set((state) => {
        const remainingPeers = { ...state.peers };
        delete remainingPeers[peerId];
        return { peers: remainingPeers };
      });
    }
  },

  clearGroupActive: (roomId) => {
    const { activeGroupCalls } = get();
    if(activeGroupCalls[roomId]) {
      set(state => {
        const remainingGroupCalls = { ...state.activeGroupCalls };
        delete remainingGroupCalls[roomId];
        return { activeGroupCalls: remainingGroupCalls }
      })
    }
  },
}));