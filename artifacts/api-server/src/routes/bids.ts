import { Router, IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import { db, bidsTable, auctionsTable, usersTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { getIO } from "../lib/socket";

const router: IRouter = Router();

router.get("/auctions/:auctionId/bids", async (req, res): Promise<void> => {
  const auctionId = parseInt(Array.isArray(req.params.auctionId) ? req.params.auctionId[0] : req.params.auctionId);
  if (isNaN(auctionId)) {
    res.status(400).json({ error: "Invalid auctionId" });
    return;
  }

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
    .where(eq(bidsTable.auctionId, auctionId))
    .orderBy(desc(bidsTable.createdAt));

  res.json(bids.map((b) => ({ ...b, amount: parseFloat(b.amount) })));
});

router.post("/auctions/:auctionId/bids", requireAuth, requireRole("buyer", "admin"), async (req, res): Promise<void> => {
  const auctionId = parseInt(Array.isArray(req.params.auctionId) ? req.params.auctionId[0] : req.params.auctionId);
  if (isNaN(auctionId)) {
    res.status(400).json({ error: "Invalid auctionId" });
    return;
  }

  const { amount } = req.body as { amount?: number };
  if (!amount || isNaN(amount)) {
    res.status(400).json({ error: "Valid amount is required" });
    return;
  }

  const [auction] = await db.select().from(auctionsTable).where(eq(auctionsTable.id, auctionId));
  if (!auction) {
    res.status(404).json({ error: "Auction not found" });
    return;
  }

  if (auction.status !== "active") {
    res.status(400).json({ error: "Auction is not active" });
    return;
  }

  const now = new Date();
  if (now > auction.endTime) {
    await db.update(auctionsTable).set({ status: "closed" }).where(eq(auctionsTable.id, auctionId));
    res.status(400).json({ error: "Auction has ended" });
    return;
  }

  const currentPrice = parseFloat(auction.currentPrice);
  if (amount <= currentPrice) {
    res.status(400).json({ error: `Bid must be higher than current price of $${currentPrice.toFixed(2)}` });
    return;
  }

  const [bid] = await db
    .insert(bidsTable)
    .values({
      auctionId,
      bidderId: req.user!.userId,
      amount: amount.toString(),
    })
    .returning();

  await db.update(auctionsTable).set({ currentPrice: amount.toString() }).where(eq(auctionsTable.id, auctionId));

  const [bidder] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, req.user!.userId));

  const bidPayload = {
    id: bid.id,
    auctionId: bid.auctionId,
    bidderId: bid.bidderId,
    bidderName: bidder?.name ?? null,
    amount: parseFloat(bid.amount),
    createdAt: bid.createdAt,
  };

  try {
    const io = getIO();
    io.to(`auction:${auctionId}`).emit("bid:new", bidPayload);
  } catch {
    // socket not ready in tests
  }

  res.status(201).json(bidPayload);
});

export default router;
