import { lt, eq, desc } from "drizzle-orm";
import { db, auctionsTable, bidsTable, bikesTable, usersTable } from "@workspace/db";
import { logger } from "./logger";

let _getIO: (() => import("socket.io").Server) | null = null;

export function setSocketGetter(getter: () => import("socket.io").Server): void {
  _getIO = getter;
}

function tryEmit(event: string, room: string, payload: unknown): void {
  if (!_getIO) return;
  try {
    _getIO().to(room).emit(event, payload);
  } catch {
    // socket not ready
  }
}

/**
 * Close a single auction: pick highest bidder as winner, update statuses,
 * emit socket events.
 */
export async function closeAuction(auctionId: number): Promise<void> {
  const [auction] = await db
    .select()
    .from(auctionsTable)
    .where(eq(auctionsTable.id, auctionId));

  if (!auction || auction.status !== "active") return;

  // Get highest bid (desc by amount, then by createdAt for tie-break)
  const topBids = await db
    .select()
    .from(bidsTable)
    .where(eq(bidsTable.auctionId, auctionId))
    .orderBy(desc(bidsTable.amount), desc(bidsTable.createdAt))
    .limit(1);

  const winnerId = topBids.length > 0 ? topBids[0].bidderId : null;

  const [updated] = await db
    .update(auctionsTable)
    .set({ status: "closed", winnerId })
    .where(eq(auctionsTable.id, auctionId))
    .returning();

  if (winnerId) {
    await db
      .update(bikesTable)
      .set({ status: "sold" })
      .where(eq(bikesTable.id, auction.bikeId));
  } else {
    // No bids — return bike to available
    await db
      .update(bikesTable)
      .set({ status: "available" })
      .where(eq(bikesTable.id, auction.bikeId));
  }

  let winnerName: string | null = null;
  if (winnerId) {
    const [w] = await db
      .select({ name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, winnerId));
    winnerName = w?.name ?? null;
  }

  const closedPayload = {
    auctionId,
    status: "closed",
    winnerId,
    winnerName,
    finalPrice: parseFloat(updated.currentPrice),
  };

  tryEmit("auction:closed", `auction:${auctionId}`, closedPayload);

  logger.info({ auctionId, winnerId, winnerName }, "Auction closed by lifecycle manager");
}

/**
 * Activate auctions whose startTime has passed but are still "upcoming".
 */
async function activatePendingAuctions(): Promise<void> {
  const now = new Date();
  const upcoming = await db
    .select({ id: auctionsTable.id })
    .from(auctionsTable)
    .where(eq(auctionsTable.status, "upcoming"));

  for (const { id } of upcoming) {
    const [a] = await db.select().from(auctionsTable).where(eq(auctionsTable.id, id));
    if (a && new Date(a.startTime) <= now) {
      await db.update(auctionsTable).set({ status: "active" }).where(eq(auctionsTable.id, id));
      tryEmit("auction:started", `auction:${id}`, { auctionId: id, status: "active" });
      logger.info({ auctionId: id }, "Auction activated by lifecycle manager");
    }
  }
}

/**
 * Find and close all active auctions whose endTime has passed.
 */
async function closeExpiredAuctions(): Promise<void> {
  const now = new Date();
  const expired = await db
    .select({ id: auctionsTable.id })
    .from(auctionsTable)
    .where(eq(auctionsTable.status, "active"));

  for (const { id } of expired) {
    const [a] = await db.select().from(auctionsTable).where(eq(auctionsTable.id, id));
    if (a && new Date(a.endTime) <= now) {
      await closeAuction(id);
    }
  }
}

let intervalHandle: ReturnType<typeof setInterval> | null = null;

/**
 * Start the background auction lifecycle manager.
 * Runs every 30 seconds to activate upcoming and close expired auctions.
 */
export function startAuctionLifecycle(
  getter: () => import("socket.io").Server,
  intervalMs = 30_000,
): void {
  setSocketGetter(getter);

  const tick = async () => {
    try {
      await activatePendingAuctions();
      await closeExpiredAuctions();
    } catch (err) {
      logger.error({ err }, "Auction lifecycle tick error");
    }
  };

  // Run immediately on start
  tick();

  intervalHandle = setInterval(tick, intervalMs);
  logger.info({ intervalMs }, "Auction lifecycle manager started");
}

export function stopAuctionLifecycle(): void {
  if (intervalHandle !== null) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
