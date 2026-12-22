import { useEffect } from "react";
import { useGlobalSocket } from "@/providers/SocketProvider";
import { useCallStore } from "@/store/useCallStore";
import {
  ReceiveAnswerPayload,
  ReceiveIceCandidatePayload,
  ReceiveOfferPayload,
} from "@/types/call.type";
import { useChatStore } from "@/store/useChatStore";
import { acceptGroupPeerOffer, addOrQueueIceCandidate, flushPendingCandidates, handleRejoinOffer, rejoinCallOffer } from "./useWebRTC";

export default function CallManager() {
  const socket = useGlobalSocket();

  useEffect(() => {
    if (!socket) return;

    const handleReceiveOffer = ({
      roomId,
      callerId,
      callerName,
      isGroup,
      offer,
    }: ReceiveOfferPayload) => {
      const state = useCallStore.getState();

      if (isGroup && state.status === "active" && state.roomId === roomId) {
        acceptGroupPeerOffer(roomId, callerId, callerName, offer, socket);
        return;
      }

      state.setIncomingCall(
        roomId,
        callerId,
        callerName,
        isGroup || false,
        offer,
      );
    };
    const handleReceiveAnswer = async ({ answer, senderId }: ReceiveAnswerPayload) => {
      // 1. Get the active connection from the store
      const pc = useCallStore.getState().peers[senderId]?.connection;

      if (pc) {
        await pc.setRemoteDescription(answer);
        await flushPendingCandidates(senderId);
        // 3. Upgrade caller's UI state from "calling" to "active"
        useCallStore.setState({ status: "active" });
      }
    };
    const handleReceiveIceCandidate = async ({
      senderId,
      candidate,
    }: ReceiveIceCandidatePayload) => {
      try {
        // 4. Feed the network routes into the connection
        await addOrQueueIceCandidate(senderId, candidate);
      } catch (error) {
        console.error("Error adding ICE candidate:", error);
      }
    };
    const handleCallEnded = () => {
      useCallStore.getState().endCall(); // Triggers hardware cleanup and resets UI
    };
    const handleRejoinCallOffer = ({
      roomId,
      existingParticipants,
      isGroup,
    }: {
      roomId: string;
      existingParticipants: string[];
      isGroup: boolean;
    }) => {
      // 1. Stamp roomId into the store immediately (before getUserMedia awaits)
      useCallStore.setState({ roomId, isGroup });

      // 2. If rooms already loaded from DB, switch activeRoom right now
      const room = useChatStore.getState().getRoomByRoomId(roomId);
      if (room) {
        useChatStore.getState().setActiveRoom(room);
      }

      rejoinCallOffer(roomId, isGroup, existingParticipants, socket);
    };
    const handleReceiveRejoinOffer = ({
      roomId,
      senderId,
      offer,
    }: {
      roomId: string;
      senderId: string;
      offer: RTCSessionDescriptionInit;
    }) => {
      handleRejoinOffer(roomId, senderId, offer, socket);
    };
    const handlePeerReconnecting = ({ userId } : {roomId: string, userId: string}) => {
      useCallStore.getState().setPeerReconnecting(userId, true);
    };
    const handleConnect = () => {
      socket.emit("check_active_call");
    };
    const handleUserLeftCall = ({ userId }: { userId: string }) => {
      useCallStore.getState().removePeer(userId);
    };
    const handleGroupCallStarted = ({
      roomId,
      starterName,
    }: {
      roomId: string;
      starterName?: string;
    }) => {
      useCallStore.getState().setGroupCallActive(roomId, starterName);
    };

    const handleGroupCallEnded = ({ roomId }: { roomId: string }) => {
      useCallStore.getState().clearGroupActive(roomId);
    };
    socket.on("receive_call_offer", handleReceiveOffer);
    socket.on("receive_call_answer", handleReceiveAnswer);
    socket.on("receive_ice_candidate", handleReceiveIceCandidate);
    socket.on("active_call_found", handleRejoinCallOffer);
    socket.on("call_ended", handleCallEnded);
    socket.on("receive_rejoin_offer", handleReceiveRejoinOffer);
    socket.on("peer_reconnecting", handlePeerReconnecting);
    socket.on("user_left_call", handleUserLeftCall);
    socket.on("connect", handleConnect);
    socket.on("group_call_started", handleGroupCallStarted);
    socket.on("group_call_ended", handleGroupCallEnded);
    
    if (socket.connected) {
      handleConnect();
    }

    return () => {
      socket.off("receive_call_offer", handleReceiveOffer);
      socket.off("receive_call_answer", handleReceiveAnswer);
      socket.off("receive_ice_candidate", handleReceiveIceCandidate);
      socket.off("call_ended", handleCallEnded);
      socket.off("active_call_found", handleRejoinCallOffer);
      socket.off("receive_rejoin_offer", handleReceiveRejoinOffer);
      socket.off("peer_reconnecting", handlePeerReconnecting);
      socket.off("user_left_call", handleUserLeftCall);
      socket.off("connect", handleConnect);
      socket.off("group_call_started", handleGroupCallStarted);
      socket.off("group_call_ended", handleGroupCallEnded);
    };
  }, [socket]);
  return null;
}
