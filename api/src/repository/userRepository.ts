import { Prisma, UserStatus } from "@prisma/client";
import { prisma } from "../config/db.js";
import { Subscription } from "../types/user.types.js";

export const userRepository = {
  getUserByEmail: async (email: string, tx?: Prisma.TransactionClient) => {
    const client = tx || prisma;
    return await client.user.findUnique({
      where: { email },
    });
  },
  getUserByUsername: async (username: string, tx?: Prisma.TransactionClient) => {
    const client = tx || prisma;
    return await client.user.findUnique({
      where: { username },
    });
  },
  getUserById: async (id: string, tx?: Prisma.TransactionClient) => {
    const client = tx || prisma;
    return await client.user.findUnique({
      where: { id },
    });
  },
  updateUserStatus: async (userId: string, status: UserStatus, tx?: Prisma.TransactionClient) => {
    const client = tx || prisma;
    return await client.user.update({
      where: { id: userId },
      data: { status },
    });
  },
  savePushSubscription: async (userId: string, subscription: Subscription, tx?: Prisma.TransactionClient) => {
    const client = tx || prisma;
   
    // Save or update the subscription in the database
    return await client.pushSubscription.upsert({
      where: { endpoint: subscription.endpoint },
      update: {
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        userId: userId,
      },
      create: {
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        userId: userId,
      },
    });
  }
};
