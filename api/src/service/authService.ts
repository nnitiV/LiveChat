import crypto from "crypto";
import bcrypt from "bcrypt";
import { LoginUser, RegisterUser } from "../types/user.types.js";
import { userService } from "./userService.js";
import AppError from "../utils/AppError.js";
import { UAParser } from "ua-parser-js";
import jwt from "jsonwebtoken";
import { authRepository } from "../repository/authRepository.js";
import * as userDeviceRepository from "../repository/deviceRepository.js";
import { refreshTokenService } from "./refreshTokenService.js";
import { prisma } from "../config/db.js";

export const authService = {
  register: async (userData: RegisterUser) => {
    const email = userData.email;
    if (await userService.getUserByEmail(email)) {
      throw new AppError("Email alread in use.", 400);
    }
    if (await userService.getUserByUsername(userData.username)) {
      throw new AppError("Username alread in use.", 400);
    }
    const hashedPassword = await bcrypt.hash(userData.password, 12);
    const newUser = await authRepository.registerUser({
      ...userData,
      password: hashedPassword.toString(),
    });
    const { password, ...safeUser } = newUser;
    return safeUser;
  },

  login: async (
    userData: LoginUser,
    userAgentString: string,
    deviceId: string,
  ) => {
    const user =
      (await userService.getUserByEmail(userData.login)) ||
      (await userService.getUserByUsername(userData.login));
    if (!user) {
      throw new AppError("User don't exist.", 404);
    }
    if (!user.password) {
      throw new AppError("User password not provided.", 400);
    }
    const isPasswordValid = await bcrypt.compare(
      userData.password,
      user.password,
    );
    if (!isPasswordValid) {
      throw new AppError("Invalid password.", 401);
    }

    const parser = new UAParser(userAgentString);
    const browser = parser.getBrowser().name;
    const os = parser.getOS().name;
    if (!browser || !os) {
      throw new AppError("Unknown device.", 400);
    }

    const deviceName = `${browser} on ${os}`;
    return await prisma.$transaction(async (tx) => {
      await userDeviceRepository.upsertDevice(
        user.id,
        deviceId,
        deviceName,
        os,
        tx,
      );

      const secret = process.env.JWT_SECRET;
      if (!secret) {
        throw new AppError(
          "FATAL: JWT_SECRET is not defined in the variables.",
          500,
        );
      }
      const accessToken = jwt.sign({ sub: user.id }, secret, {
        expiresIn: "1h",
      });

      let refreshToken = null;
      let rawToken = null;
      if (userData.rememberMe) {
        rawToken = crypto.randomBytes(64).toString("hex");
        const hash = crypto.createHash("sha256").update(rawToken).digest("hex");
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
        refreshToken = await refreshTokenService.upsertRefreshToken(
          hash,
          user.id,
          deviceId,
          expiresAt,
          tx,
        );
      }
      const { password, ...safeUser } = user;
      return {
        safeUser,
        accessToken,
        refreshToken: rawToken,
        expiresAt: refreshToken ? refreshToken.expiresAt : null,
      };
    });
  },

  refreshSession: async (token: string) => {
    const storedToken = await refreshTokenService.getRefreshToken(token);
    if (!storedToken) {
      throw new AppError("No such token stored.", 401);
    }
    return await prisma.$transaction(async (tx) => {
      if (new Date() > storedToken.expiresAt) {
        await refreshTokenService.deleteRefreshToken(token, tx);
        throw new AppError("Token expired.", 401);
      }

      const secret = process.env.JWT_SECRET;
      if (!secret) {
        throw new AppError("There was an internal server error.", 500);
      }

      const accessToken = jwt.sign({ sub: storedToken.userId }, secret, {
        expiresIn: "1h",
      });

      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      const rawToken = crypto.randomBytes(64).toString("hex");
      const hash = crypto.createHash("sha256").update(rawToken).digest("hex");

      await refreshTokenService.upsertRefreshToken(
        hash,
        storedToken.userId,
        storedToken.deviceId,
        expiresAt,
        tx,
      );

      return { accessToken, refreshToken: rawToken, expiresAt };
    });
  },

  logoutUser: async (token: string) => {
    await refreshTokenService.deleteRefreshToken(token);
  },
};
