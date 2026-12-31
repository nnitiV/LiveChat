"use client";

import IncomingCallModal from "@/components/chat/IncomingCallModal";
import CallManager from "@/hooks/useCallListener";
import { authService } from "@/services/authService";
import { useAuthStore } from "@/store/useAuthStore";
import { useCallStore } from "@/store/useCallStore";
import { useChatStore } from "@/store/useChatStore";
import { useUserStore } from "@/store/useUserStore";
import { Room } from "@/types/chat.type";
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { io, Socket } from "socket.io-client";

const SocketContext = createContext<Socket | null>(null);

interface SocketProviderProps {
  children: ReactNode;
}

export const SocketProvider = ({ children }: SocketProviderProps) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const user = useUserStore((state) => state.user);
  const userId = user?.id;
  const isConnecting = useRef(false);
  const setActiveRoom = useChatStore((state) => state.setActiveRoom);
  const setRooms = useChatStore((state) => state.setRooms);

  useEffect(() => {
    if (!userId || isConnecting.current) return;
    isConnecting.current = true;
    let isRefreshing = false;

    const socket = io(
      process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3000",
      {
        transports: ["websocket"],
        auth: (cb) => {
          cb({ token: useAuthStore.getState().accessToken });
        },
      },
    );

    socket.on("connect", () => {
      setSocket(socket);
      socket.emit(
        "get_my_active_rooms",
        (response: Room[] | { error: string }) => {
          if ("error" in response) {
            console.error("Failed to load active rooms:", response.error);
            return;
          }
          setRooms(response);

          const activeCallRoomId = useCallStore.getState().roomId;
          const targetRoom =
            response.find((room) => room.id === activeCallRoomId) ?? response[0];

          if (targetRoom) {
            setActiveRoom(targetRoom);
          }
        },
      );
    });

    socket.on("connect_error", async (err) => {
      const isAuthError =
        err.message === "Invalid or expired token" ||
        err.message === "Unauthorized socket connection";

      if (!isAuthError || isRefreshing) return;
      isRefreshing = true;

      try {
        const data = await authService.refreshToken();
        useAuthStore.getState().setAuthData(data.accessToken, data.expiresAt);
        socket.connect();
      } catch {
        useAuthStore.getState().logout();
        useUserStore.getState().clearUser(); // match your user store's clear action
      } finally {
        isRefreshing = false;
      }
    });

    return () => {
      socket.disconnect();
      isConnecting.current = false;
      setSocket(null);
    };
  }, [setActiveRoom, setRooms, userId]);

  return (
    <SocketContext.Provider value={socket}>
      <CallManager />
      <IncomingCallModal />
      {children}
    </SocketContext.Provider>
  );
};

export const useGlobalSocket = () => useContext(SocketContext);