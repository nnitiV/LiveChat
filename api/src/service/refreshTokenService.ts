import crypto from "crypto";
import { Prisma } from "@prisma/client";
import * as refreshTokenRepository from "../repository/refreshTokenRepository.js";
import { prisma } from "../config/db.js";

export const refreshTokenService = {
  getRefreshToken: async (rawToken: string) => {
    const hash = crypto.createHash("sha256").update(rawToken).digest("hex");
    return await refreshTokenRepository.getRefreshToken(hash);
  },
  upsertRefreshToken: async (
    rawToken: string,
    userId: string,
    deviceId: string,
    expiresAt: Date,
    tx?: Prisma.TransactionClient,
  ) => {
    const client = tx || prisma;
    return await refreshTokenRepository.upsertRefreshToken(
      rawToken,
      userId,
      deviceId,
      expiresAt,
      client,
    );
  },
  deleteRefreshToken: async (rawToken: string,
    tx?: Prisma.TransactionClient,
  ) => {
    const client = tx || prisma;
    const hash = crypto.createHash("sha256").update(rawToken).digest("hex");
    return await refreshTokenRepository.deleteRefreshToken(hash, client);
  },
  deleteTokensByDeviceId: async (userId: string, deviceId: string,
    tx?: Prisma.TransactionClient,
  ) => {
    const client = tx || prisma;
    return await refreshTokenRepository.deleteTokensByDeviceId(
      userId,
      deviceId,
      client
    );
  },
};
