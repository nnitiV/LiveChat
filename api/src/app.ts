import cors from "cors";
import cookieParser from "cookie-parser";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { protect } from "./middleware/authMiddleware.js";
import globalErrorHandler from "./middleware/errorHandler.js";
import authRoutes from "./routes/authRoutes.js";
import storageRoutes from "./routes/storageRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import { initializeSockets } from "./sockets/index.js";
import helmet from "helmet";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { AuthRequest } from "./types/express.types.js";
import AppError from "./utils/AppError.js";
import { prisma } from "./config/db.js";

export const allowedOrigins = [
  process.env.UI_ORIGIN,
  "http://localhost:5173",
].filter((origin): origin is string => Boolean(origin));

export const createApp = () => {
  const app = express();
  const server = createServer(app);

  const io = new Server(server, {
    connectionStateRecovery: {},
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });

  const corsOptions: cors.CorsOptions = {
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new AppError("Blocked by Chat CORS Policy", 403));
    },
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Device-Id"],
    credentials: true,
  };

  app.set("trust proxy", 1); 
  app.use(helmet());
  app.use(cors(corsOptions));
  app.use(cookieParser());
  app.use(express.json({ limit: "100kb" }));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      message: "Too many failed auth attempts. Try again in 15 minutes.",
    },
  });
  app.use("/api/auth", authLimiter, authRoutes);
  app.get("/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`; // use your existing Prisma client import
    res.status(200).json({ status: "ok", uptime: process.uptime() });
  } catch {
    res.status(503).json({ status: "unhealthy" });
  }
});
  app.use(protect); 
  app.use("/api/user", userRoutes);
  
  const uploadLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 30,
    keyGenerator: (req: AuthRequest) =>
      req.user?.id || ipKeyGenerator(req.ip ?? ""),
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { message: "Upload limit reached. Please wait a moment." },
  });
  app.use("/api/storage", uploadLimiter, storageRoutes);

  app.use(globalErrorHandler);

  initializeSockets(io);

  return { app, server, io };
};
