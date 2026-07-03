import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { logger } from "../lib/logger";

const router: IRouter = Router();

router.get("/healthz", async (_req, res): Promise<void> => {
  const start = Date.now();
  let dbOk = false;
  let dbLatencyMs: number | null = null;

  try {
    await db.execute(sql`SELECT 1`);
    dbOk = true;
    dbLatencyMs = Date.now() - start;
  } catch (err) {
    logger.error({ err }, "Health check DB ping failed");
  }

  const status = dbOk ? "ok" : "degraded";
  const code = dbOk ? 200 : 503;

  res.status(code).json({
    status,
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version ?? "unknown",
    checks: {
      database: {
        status: dbOk ? "ok" : "error",
        latencyMs: dbLatencyMs,
      },
    },
  });
});

export default router;
