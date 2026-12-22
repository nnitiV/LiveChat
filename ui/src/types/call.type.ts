export type CallStatus = "idle" | "ringing" | "calling" | "active";

export interface ReceiveOfferPayload {
  roomId: string;
  callerId: string;
  callerName: string;
  isGroup?: boolean;
  offer: RTCSessionDescriptionInit;
}

export interface ReceiveAnswerPayload {
  answer: RTCSessionDescriptionInit;
  senderId: string; // ID of the peer sending the answer
}

export interface ReceiveIceCandidatePayload {
  candidate: RTCIceCandidateInit; // Native WebRTC type for network candidates
  senderId: string; // ID of the peer sending the candidate
}

export interface PeerConnectionData {
  peerId: string;
  peerName?: string;
  stream: MediaStream | null;
  connection: RTCPeerConnection;
  isReconnecting: boolean;
} 