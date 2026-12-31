import { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { LoginUserSchema, RegisterUserSchema } from "../types/user.types.js";
import { authService } from "../service/authService.js";

const maxTokenAge = 7 * 24 * 60 * 60 * 1000;
const cookieSameSite: "lax" | "none" =
  process.env.NODE_ENV === "production" ? "none" : "lax";

export const authController = {
  register: asyncHandler(async (req: Request, res: Response) => {
    const validatedUser = RegisterUserSchema.parse(req.body);
    const registeredUser = await authService.register(validatedUser);
    res
      .status(201)
      .json({ message: "User created with success!", user: registeredUser });
  }),
  login: asyncHandler(async (req: Request, res: Response) => {
    const validatedData = LoginUserSchema.parse(req.body);
    const userAgentString = req.headers["user-agent"] || "";
    const {
      safeUser: user,
      accessToken,
      refreshToken,
      expiresAt,
    } = await authService.login(
      validatedData,
      userAgentString,
      validatedData.deviceId,
    );

    if (refreshToken) {
      res.cookie("refresh_token", refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: cookieSameSite,
        expires: expiresAt ?? undefined,
      });
    }
    res.cookie("is_logged_in", "true", {
      secure: process.env.NODE_ENV === "production",
      sameSite: cookieSameSite,
      maxAge: maxTokenAge,
    });
    res.status(200).json({ message: "Logged in!", user, accessToken });
  }),
  logout: asyncHandler(async (req: Request, res: Response) => {
    const token = req.cookies.refresh_token;
    if (!token) {
      return res.status(200).json({ message: "Already logged out." });
    }
    await authService.logoutUser(token);
    res.clearCookie("refresh_token", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: cookieSameSite,
    });

    res.clearCookie("is_logged_in");
    res.clearCookie("user_role");

    res.status(200).json({ message: "Logged out successfully!" });
  }),
  refreshToken: asyncHandler(async (req: Request, res: Response) => {
    const incomingToken = req.cookies.refresh_token;
    if (!incomingToken) {
      res.status(401).json({ message: "No refresh token cookie provided." });
      return;
    }
    const { accessToken, refreshToken, expiresAt } =
      await authService.refreshSession(incomingToken);
    if (refreshToken) {
      res.cookie("refresh_token", refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: cookieSameSite,
        expires: expiresAt ?? undefined,
      });
    }
    res.status(200).json({ accessToken, expiresAt });
  }),
};
