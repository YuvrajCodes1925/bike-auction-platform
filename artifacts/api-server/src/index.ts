import { createServer } from "http";
import app from "./app";
import { logger } from "./lib/logger";
import { initSocket, getIO } from "./lib/socket";
import { startAuctionLifecycle } from "./lib/auction-lifecycle";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const server = createServer(app);
initSocket(server);

// Start auction lifecycle manager (auto-activate / auto-close)
startAuctionLifecycle(getIO, 30_000);

server.listen(port, () => {
  logger.info({ port }, "Server listening");
});

server.on("error", (err) => {
  logger.error({ err }, "Server error");
  process.exit(1);
});

// Graceful shutdown
const shutdown = (signal: string) => {
  logger.info({ signal }, "Shutting down gracefully");
  server.close(() => {
    logger.info("HTTP server closed");
    process.exit(0);
  });
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
