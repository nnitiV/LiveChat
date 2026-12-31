import "dotenv/config";
import { createApp } from "./src/app.js";
import { abortAllAiStreams } from "./src/sockets/chatSocket.js";
import { prisma } from "./src/config/db.js";

const PORT = Number(process.env.PORT || process.env.BACKEND_PORT) || 3000;
const { server, io } = createApp();

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

let isShuttingDown = false;

const gracefulShutdown = (signal: string) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`${signal} received. Starting graceful shutdown...`);

  const forceExitTimer = setTimeout(() => {
    console.error("Graceful shutdown timed out. Forcing exit.");
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  abortAllAiStreams();

  io.close(() => {
    server.close(async () => {
      try {
        await prisma.$disconnect();
        console.log("Clean shutdown complete.");
        process.exit(0);
      } catch (err) {
        console.error("Error disconnecting Prisma:", err);
        process.exit(1);
      }
    });
  });
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));