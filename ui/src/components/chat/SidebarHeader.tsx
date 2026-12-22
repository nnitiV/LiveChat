import { useLogoutMutation } from "@/hooks/useAuthMutation";
import { useGlobalSocket } from "@/providers/SocketProvider";
import { userService } from "@/services/userService";
import { urlBase64ToUint8Array } from "@/utils/pushUtils";

export default function SidebarHeader() {
  const { mutate: logout } = useLogoutMutation();
  const socket = useGlobalSocket();

  const subscribeToPushNotifications = async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      alert("Push notifications are not supported in this browser.");
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        alert("Notification permission denied.");
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      // NEXT.JS ENV SYNTAX HERE:
      const publicVapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY as string; 
      const convertedVapidKey = urlBase64ToUint8Array(publicVapidKey);

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedVapidKey,
      });

      // We will send this to your Node API in the next step!
      await userService.savePushSubscription(subscription); 
      
      alert("Push notifications enabled successfully!");
    } catch (error) {
      console.error("Failed to subscribe to push notifications:", error);
    }
  };

  return (
    <div className="p-4 border-b border-orange-900/50 flex justify-between items-center">
      <h1
        className="text-2xl font-bold cursor-pointer hover:text-orange-200 transition-colors"
        onClick={() => socket?.emit("check")}
      >
        Chat
      </h1>
      <div className="flex items-center gap-2">
        {/* NEW: Notification Bell Button */}
        <button
          onClick={subscribeToPushNotifications}
          title="Enable Notifications"
          className="p-1.5 text-orange-200 hover:text-white hover:bg-orange-800 rounded transition-colors"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
            />
          </svg>
        </button>

        <button
          className="text-xs font-semibold px-3 py-1.5 bg-red-500/20 hover:bg-red-500/40 rounded transition-colors uppercase tracking-wider"
          onClick={() => logout()}
        >
          Logout
        </button>
      </div>
    </div>
  );
}
