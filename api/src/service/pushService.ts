// src/service/pushService.ts
import webpush from "web-push";
import { prisma } from "../config/db.js";

// Initialize with your VAPID keys from the backend .env
webpush.setVapidDetails(
  "mailto:admin@yourdomain.com", // A contact email for the push service
  process.env.VAPID_PUBLIC_KEY as string,
  process.env.VAPID_PRIVATE_KEY as string
);

export const notifyRoomMembers = async (
  roomId: string,
  senderId: string,
  senderName: string,
  messageText: string
) => {
  // 1. Get all room members EXCEPT the sender
  const members = await prisma.roomMember.findMany({
    where: { 
      roomId: roomId, 
      userId: { not: senderId } 
    },
    select: { userId: true }
  });
  
  const targetUserIds = members.map((m) => m.userId);
  if (targetUserIds.length === 0) return;

  // 2. Fetch all valid push subscriptions for these users
  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId: { in: targetUserIds } }
  });

  // 3. Format the payload exactly how the Service Worker expects it
  const payload = JSON.stringify({
    title: `New message from ${senderName}`,
    body: messageText,
    url: `/`, // You can eventually add query params here to deep-link to the room
  });

  // 4. Fire off the notifications concurrently
  const pushPromises = subscriptions.map(async (sub) => {
    const pushSub = {
      endpoint: sub.endpoint,
      keys: { p256dh: sub.p256dh, auth: sub.auth }
    };

    try {
      await webpush.sendNotification(pushSub, payload);
    } catch (error: any) {
      // 410 Gone or 404 Not Found means the user revoked permission or the browser invalidated the token
      if (error.statusCode === 410 || error.statusCode === 404) {
        await prisma.pushSubscription.delete({ where: { id: sub.id } });
      } else {
        console.error("Push notification failed:", error);
      }
    }
  });

  await Promise.all(pushPromises);
};