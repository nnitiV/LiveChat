import { NextFunction, Response } from "express";
import jwt from "jsonwebtoken";
import AppError from "../utils/AppError.js";
import { AuthRequest } from "../types/express.types.js";

export const protect = async (
  req: AuthRequest,
  _: Response,
  next: NextFunction,
) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer")) {
      throw new AppError("Not authorized to access this route.", 401);
    }

    const token = authHeader.split(" ")[1];
    const secret = process.env.JWT_SECRET;

    if (!token || !secret) {
      throw new AppError(
        "Authentication failed due to missing configurations.",
        401,
      );
    }
    let payload = null;
    try {
      payload = jwt.verify(token, secret);
    } catch (error: any) {
      if (error.name == "TokenExpiredError") {
        throw new AppError("Token expired.", 401);
      }
      if (error.name === "JsonWebTokenError") {
        throw new AppError("Invalid token signature.", 401);
      }

      throw error;
    }

    if (typeof payload === "string" || !payload?.sub) {
      throw new AppError("Invalid token payload structure.", 401);
    }
    req.user = { id: payload.sub };

    next();
  } catch (error) {
    next(error);
  }
};
