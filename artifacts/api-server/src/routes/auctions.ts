import { Router, IRouter } from "express";
import { eq, and, SQL, desc } from "drizzle-orm";
import { db, auctionsTable, bikesTable, bidsTable, usersTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { closeAuction } from "../lib/auction-lifecycle";

const router: IRouter = Router();

router.get("/auctions", async (req, res): Promise<void> => {
  const { status, bikeId } = req.query as { status?: string; bikeId?: string };

  const conditions: SQL[] = [];
  if (status) conditions.push(eq(auctionsTable.status, status as "upcoming" | "active" | "closed" | "cancelled"));
  if (bikeId) conditions.push(eq(auctionsTable.bikeId, parseInt(bikeId)));

  const rows = await db
    .select({
      id: auctionsTable.id,
      bikeId: auctionsTable.bikeId,
      startingPrice: auctionsTable.startingPrice,
      currentPrice: auctionsTable.currentPrice,
      reservePrice: auctionsTable.reservePrice,
      status: auctionsTable.status,
      winnerId: auctionsTable.winnerId,
      startTime: auctionsTable.startTime,
      endTime: auctionsTable.endTime,
      createdAt: auctionsTable.createdAt,
      bikeTitle: bikesTable.title,
      bikeBrand: bikesTable.brand,
      bikeModel: bikesTable.model,
      bikeYear: bikesTable.year,
      bikeCondition: bikesTable.condition,
      bikeDescription: bikesTable.description,
      bikeImageUrl: bikesTable.imageUrl,
      bikeStatus: bikesTable.status,
      bikeSellerId: bikesTable.sellerId,
    })
    .from(auctionsTable)
    .leftJoin(bikesTable, eq(auctionsTable.bikeId, bikesTable.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(auctionsTable.endTime);

  const bidCounts = await db
    .select({ auctionId: bidsTable.auctionId })
    .from(bidsTable);

  const countMap: Record<number, number> = {};
  for (const b of bidCounts) {
    countMap[b.auctionId] = (countMap[b.auctionId] ?? 0) + 1;
  }

  const winnerIds = rows.map((r) => r.winnerId).filter(Boolean) as number[];
  const winners: Record<number, string> = {};
  if (winnerIds.length > 0) {
    const winnerRows = await db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable);
    for (const w of winnerRows) {
      winners[w.id] = w.name;
    }
  }

  const result = rows.map((r) => ({
    id: r.id,
    bikeId: r.bikeId,
    bike: {
      id: r.bikeId,
      title: r.bikeTitle ?? "",
      brand: r.bikeBrand ?? "",
      model: r.bikeModel ?? "",
      year: r.bikeYear ?? 0,
      condition: r.bikeCondition ?? "good",
      description: r.bikeDescription ?? "",
      imageUrl: r.bikeImageUrl ?? null,
      status: r.bikeStatus ?? "available",
      sellerId: r.bikeSellerId ?? 0,
      sellerName: null,
      createdAt: new Date().toISOString(),
    },
    startingPrice: parseFloat(r.startingPrice),
    currentPrice: parseFloat(r.currentPrice),
    reservePrice: r.reservePrice ? parseFloat(r.reservePrice) : null,
    status: r.status,
    winnerId: r.winnerId ?? null,
    winnerName: r.winnerId ? (winners[r.winnerId] ?? null) : null,
    bidCount: countMap[r.id] ?? 0,
    startTime: r.startTime,
    endTime: r.endTime,
    createdAt: r.createdAt,
  }));

  res.json(result);
});

router.post("/auctions", requireAuth, requireRole("seller", "admin"), async (req, res): Promise<void> => {
  const { bikeId, startingPrice, reservePrice, startTime, endTime } = req.body as {
    bikeId?: number;
    startingPrice?: number;
    reservePrice?: number;
    startTime?: string;
    endTime?: string;
  };

  if (!bikeId || !startingPrice || !startTime || !endTime) {
    res.status(400).json({ error: "bikeId, startingPrice, startTime, and endTime are required" });
    return;
  }

  const [bike] = await db.select().from(bikesTable).where(eq(bikesTable.id, bikeId));
  if (!bike) {
    res.status(404).json({ error: "Bike not found" });
    return;
  }

  if (req.user!.role !== "admin" && bike.sellerId !== req.user!.userId) {
    res.status(403).json({ error: "You can only auction your own bikes" });
    return;
  }

  const now = new Date();
  const start = new Date(startTime);
  const status = start <= now ? "active" : "upcoming";

  const [auction] = await db
    .insert(auctionsTable)
    .values({
      bikeId,
      startingPrice: startingPrice.toString(),
      currentPrice: startingPrice.toString(),
      reservePrice: reservePrice ? reservePrice.toString() : null,
      status,
      startTime: start,
      endTime: new Date(endTime),
    })
    .returning();

  await db.update(bikesTable).set({ status: "in_auction" }).where(eq(bikesTable.id, bikeId));

  res.status(201).json({
    ...auction,
    startingPrice: parseFloat(auction.startingPrice),
    currentPrice: parseFloat(auction.currentPrice),
    reservePrice: auction.reservePrice ? parseFloat(auction.reservePrice) : null,
    bidCount: 0,
    winnerId: null,
    winnerName: null,
    bike: { ...bike, sellerName: null },
  });
});

router.get("/auctions/:id", async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const [auction] = await db.select().from(auctionsTable).where(eq(auctionsTable.id, id));
  if (!auction) {
    res.status(404).json({ error: "Auction not found" });
    return;
  }

  const [bike] = await db
    .select({
      id: bikesTable.id,
      title: bikesTable.title,
      brand: bikesTable.brand,
      model: bikesTable.model,
      year: bikesTable.year,
      condition: bikesTable.condition,
      description: bikesTable.description,
      imageUrl: bikesTable.imageUrl,
      status: bikesTable.status,
      sellerId: bikesTable.sellerId,
      sellerName: usersTable.name,
      createdAt: bikesTable.createdAt,
    })
    .from(bikesTable)
    .leftJoin(usersTable, eq(bikesTable.sellerId, usersTable.id))
    .where(eq(bikesTable.id, auction.bikeId));

  const bids = await db
    .select({
      id: bidsTable.id,
      auctionId: bidsTable.auctionId,
      bidderId: bidsTable.bidderId,
      bidderName: usersTable.name,
      amount: bidsTable.amount,
      createdAt: bidsTable.createdAt,
    })
    .from(bidsTable)
    .leftJoin(usersTable, eq(bidsTable.bidderId, usersTable.id))
    .where(eq(bidsTable.auctionId, id))
    .orderBy(bidsTable.createdAt);

  let winnerName: string | null = null;
  if (auction.winnerId) {
    const [w] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, auction.winnerId));
    winnerName = w?.name ?? null;
  }

  res.json({
    id: auction.id,
    bikeId: auction.bikeId,
    bike: bike ?? null,
    startingPrice: parseFloat(auction.startingPrice),
    currentPrice: parseFloat(auction.currentPrice),
    reservePrice: auction.reservePrice ? parseFloat(auction.reservePrice) : null,
    status: auction.status,
    winnerId: auction.winnerId ?? null,
    winnerName,
    bidCount: bids.length,
    startTime: auction.startTime,
    endTime: auction.endTime,
    createdAt: auction.createdAt,
    bids: bids.map((b) => ({
      ...b,
      amount: parseFloat(b.amount),
    })),
  });
});

router.patch("/auctions/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const [auction] = await db.select().from(auctionsTable).where(eq(auctionsTable.id, id));
  if (!auction) {
    res.status(404).json({ error: "Auction not found" });
    return;
  }

  const { startingPrice, reservePrice, startTime, endTime, status } = req.body as Record<string, unknown>;
  const updates: Record<string, unknown> = {};
  if (startingPrice != null) updates.startingPrice = String(startingPrice);
  if (reservePrice != null) updates.reservePrice = String(reservePrice);
  if (startTime != null) updates.startTime = new Date(startTime as string);
  if (endTime != null) updates.endTime = new Date(endTime as string);
  if (status != null) updates.status = status;

  const [updated] = await db.update(auctionsTable).set(updates).where(eq(auctionsTable.id, id)).returning();
  res.json({
    ...updated,
    startingPrice: parseFloat(updated.startingPrice),
    currentPrice: parseFloat(updated.currentPrice),
    reservePrice: updated.reservePrice ? parseFloat(updated.reservePrice) : null,
    bidCount: 0,
    winnerId: updated.winnerId ?? null,
    winnerName: null,
    bike: null,
  });
});

router.post("/auctions/:id/close", requireAuth, requireRole("admin", "seller"), async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const [auction] = await db.select().from(auctionsTable).where(eq(auctionsTable.id, id));
  if (!auction) {
    res.status(404).json({ error: "Auction not found" });
    return;
  }

  if (auction.status === "closed") {
    res.status(400).json({ error: "Auction is already closed" });
    return;
  }

  if (req.user!.role !== "admin" && auction.status !== "active") {
    res.status(400).json({ error: "Only active auctions can be closed" });
    return;
  }

  // Use the shared lifecycle closer which picks the HIGHEST bid (desc) and fires socket events
  await closeAuction(id);

  // Reload fresh data for response
  const [updated] = await db.select().from(auctionsTable).where(eq(auctionsTable.id, id));
  const bids = await db.select().from(bidsTable).where(eq(bidsTable.auctionId, id));

  let winnerName: string | null = null;
  if (updated.winnerId) {
    const [w] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, updated.winnerId));
    winnerName = w?.name ?? null;
  }

  res.json({
    ...updated,
    startingPrice: parseFloat(updated.startingPrice),
    currentPrice: parseFloat(updated.currentPrice),
    reservePrice: updated.reservePrice ? parseFloat(updated.reservePrice) : null,
    bidCount: bids.length,
    winnerId: updated.winnerId ?? null,
    winnerName,
    bike: null,
  });
});

export default router;
