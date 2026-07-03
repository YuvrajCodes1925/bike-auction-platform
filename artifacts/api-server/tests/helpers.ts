import { createServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import type { Express } from "express";

/**
 * Build an HTTP server wrapping the Express app, for use with supertest.
 * We do NOT call listen() — supertest handles ephemeral port binding.
 */
export function createTestServer(app: Express) {
  return createServer(app);
}

/** Generate a unique email address for each test run to avoid collisions. */
export function uniqueEmail(prefix = "test") {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}@test.example`;
}
