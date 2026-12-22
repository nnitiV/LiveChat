import { Prisma } from "@prisma/client";
import { prisma } from "../config/db.js";

export const upsertDevice = async (
  userId: string,
  deviceId: string,
  deviceName: string,
  os: string,
  tx?: Prisma.TransactionClient
) => {
  const client = tx || prisma;
  return await client.userDevice.upsert({
    where: {
      userId_deviceId: { userId, deviceId },
    },
    update: {
      lastActiveAt: new Date(),
      deviceName,
      os,
    },
    create: {
      userId,
      deviceId,
      deviceName,
      os,
    },
  });
};

export const getDevicesByUserId = async (userId: string, tx?: Prisma.TransactionClient) => {
  const client = tx || prisma;
  return await client.userDevice.findMany({
    where: { userId },
    orderBy: { lastActiveAt: "desc" },
  });
};

export const deleteDevice = async (userId: string, deviceId: string,  tx?: Prisma.TransactionClient) => {
  const client = tx || prisma;
  return await client.userDevice.delete({
    where: {
      userId_deviceId: { userId, deviceId },
    },
  });
};