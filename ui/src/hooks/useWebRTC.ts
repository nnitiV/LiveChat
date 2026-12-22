import { useCallStore } from "@/store/useCallStore";
import { DefaultEventsMap } from "@socket.io/component-emitter";
import { Socket } from "socket.io-client";

// Public Google STUN servers (free and reliable for NAT traversal)
const rtcConfig = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

const pendingCandidates: Map<string, RTCIceCandidateInit[]> = new Map<string, RTCIceCandidateInit[]>();

export const addOrQueueIceCandidate = async (peerId: string, candidate: RTCIceCandidateInit) => {
  const peerConnection = useCallStore.getState().peers[peerId]?.connection;

  if (peerConnection && peerConnection.remoteDescription) {
    await peerConnection.addIceCandidate(candidate);
  } else {
    pendingCandidates.set(peerId || "", [...(pendingCandidates.get(peerId) || []), candidate]);
  }
};

export const flushPendingCandidates = async (peerId: string) => {
  const peerConnection = useCallStore.getState().peers[peerId]?.connection;
  const queuedCandidates = pendingCandidates.get(peerId);
  if (!peerConnection || !peerConnection.remoteDescription || !queuedCandidates) return;

  for (const candidate of queuedCandidates) {
    await peerConnection.addIceCandidate(candidate);
  }
  pendingCandidates.delete(peerId);
};

const createPeerConnection = (
  roomId: string,
  targetUserId: string,
  localStream: MediaStream,
  socket: Socket,
  peerName?: string,
) => {
  const pc = new RTCPeerConnection(rtcConfig);

  useCallStore.getState().addPeer(targetUserId, peerName, pc, null);

  pc.ontrack = (event) => {
    useCallStore.getState().setPeerStream(targetUserId, event.streams[0]);
  };

  localStream.getTracks().forEach((track) => {
    pc.addTrack(track, localStream);
  });

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      socket.emit("ice_candidate", {
        roomId,
        targetUserId,
        candidate: event.candidate,
      });
    }
  };

  return pc;
};

export const initiateCall = async (
  roomId: string,
  targetUserId: string,
  socket: Socket, 
  userName: string
) => {
  const store = useCallStore.getState();

  try {
    // 1. Get local hardware access
    const localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });

    // 2. Create the WebRTC Connection
    const pc = createPeerConnection(roomId, targetUserId, localStream, socket, userName);

    // 5. Generate the Offer and set it locally
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    // 6. Update global store (swaps UI to the main video screen)
    store.setCalling(roomId, localStream);

    // 7. Fire the offer over Socket.io to the target user
    socket.emit("call_offer", {
      roomId,
      targetUserId,
      isGroup: false,
      offer,
    });

  } catch (error) {
    console.error("Failed to initiate call:", error);
    store.endCall();
  }
};

export const acceptCall = async (socket: Socket) => {
  const store = useCallStore.getState();
  const { roomId, offer, callerId, callerName } = store;

  if (!roomId || !offer || !callerId) return;

  try {
    // 1. Get the receiver's hardware access
    const localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });

    // 2. Create the connection
    const pc = createPeerConnection(roomId, callerId, localStream, socket, callerName || undefined);

    // 6. The Core WebRTC Handshake (Accepting the Offer)
    await pc.setRemoteDescription(offer);
    await flushPendingCandidates(callerId);
    
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);

    // 7. Update UI to the video room
    store.setCallActive(localStream, roomId, store.isGroup);

    // 8. Send the answer back to the Caller
    socket.emit("call_answer", { roomId, targetUserId: callerId, answer });

  } catch (error) {
    console.error("Failed to accept call:", error);
    store.endCall();
  }
};

export const rejoinCallOffer = async (
  roomId: string,
  isGroup: boolean,
  existingParticipants: string[],
  socket: Socket<DefaultEventsMap, DefaultEventsMap>,
) => {
  const store = useCallStore.getState();

  try {
    // 1. Get local hardware access
    const localStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true,
    });
    store.setRejoiningCall(roomId, isGroup, localStream);

    await Promise.all(
      existingParticipants.map(async (participantId) => {
        pendingCandidates.delete(participantId);

        const pc = createPeerConnection(
          roomId,
          participantId,
          localStream,
          socket,
        );

        // 5. Generate the Offer and set it locally
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        // 7. Fire the offer over Socket.io to the target user
        socket.emit("rejoin_call_offer", {
          roomId,
          targetUserId: participantId,
          offer,
        });
      }),
    );
  } catch (error) {
    console.error("Failed to rejoin call:", error);
    store.endCall();
  }
};

export const handleRejoinOffer = async (roomId: string, senderId: string, offer: RTCSessionDescriptionInit, socket: Socket) => {
  const store = useCallStore.getState();
  const { peers } = store;

  if(!peers) return;

  try {
    // 1. Tear down the dead connection and clear the frozen remote video
    const existingPeerName = peers[senderId]?.peerName;
    peers[senderId]?.connection.close();
    pendingCandidates.delete(senderId);
    
    // 2. Reuse existing tracks (preserving mute/camera toggles) with a safe fallback
    const localStream =
      store.localStream ??
      (await navigator.mediaDevices.getUserMedia({ video: true, audio: true }));

    // 2. Create the connection
    const pc = createPeerConnection(roomId, senderId!, localStream, socket, existingPeerName);

    // 6. The Core WebRTC Handshake (Accepting the Offer)
    await pc.setRemoteDescription(offer);
    await flushPendingCandidates(senderId);

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);

    // 7. Update UI to the video room
    store.setRejoiningCall(roomId, store.isGroup, localStream)

    // 8. Send the answer back to the Caller
    socket.emit("call_answer", { roomId, targetUserId: senderId, answer });
  } catch(error) {
    console.error("Failed to handle rejoin offer:", error);
    store.endCall();
  }
}

export const joinGroupCall = async (roomId: string, socket: Socket) => {
  const store = useCallStore.getState();
  try {
    // 1. Get local hardware access
    const localStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true,
    });

    store.setCallActive(localStream, roomId, true);

    socket.emit(
      "join_group_call",
      { roomId },
      async ({ existingParticipants }: { existingParticipants: string[] }) => {
        try {
          await Promise.all(
            existingParticipants.map(async (participantId) => {
              pendingCandidates.delete(participantId);

              const pc = createPeerConnection(
                roomId,
                participantId,
                localStream,
                socket,
              );

              // 5. Generate the Offer and set it locally
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);

              // 7. Fire the offer over Socket.io to the target user
              socket.emit("call_offer", {
                roomId,
                targetUserId: participantId,
                isGroup: true,
                offer,
              });
            }),
          );
        } catch (err) {
          console.error("Failed to negotiate group peers:", err);
          store.endCall();
        }
      },
    );
  } catch (e) {
    console.error(e);
    store.endCall();
  }
}

// In useWebRTC.ts: answer a newcomer's offer silently while already in a group call
export const acceptGroupPeerOffer = async (
  roomId: string,
  callerId: string,
  callerName: string | undefined,
  offer: RTCSessionDescriptionInit,
  socket: Socket,
) => {
  const store = useCallStore.getState();

  try {
    pendingCandidates.delete(callerId);

    const localStream =
      store.localStream ??
      (await navigator.mediaDevices.getUserMedia({ video: true, audio: true }));

    const pc = createPeerConnection(
      roomId,
      callerId,
      localStream,
      socket,
      callerName,
    );

    await pc.setRemoteDescription(offer);
    await flushPendingCandidates(callerId);

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);

    socket.emit("call_answer", { roomId, targetUserId: callerId, answer });
  } catch (error) {
    console.error("Failed to accept group peer offer:", error);
    store.removePeer(callerId);
  }
};

export const clearAllPendingCandidates = () => pendingCandidates.clear();