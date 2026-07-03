import { Router, IRouter } from "express";
import { eq, count, sum } from "drizzle-orm";
import { db, usersTable, bikesTable, auctionsTable, bidsTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/admin/stats", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  const [[{ total: totalUsers }], [{ total: totalBikes }], [{ total: totalAuctions }], [{ total: activeAuctions }], [{ total: totalBids }], [{ revenue }]] = await Promise.all([
    db.select({ total: count() }).from(usersTable),
    db.select({ total: count() }).from(bikesTable),
    db.select({ total: count() }).from(auctionsTable),
    db.select({ total: count() }).from(auctionsTable).where(eq(auctionsTable.status, "active")),
    db.select({ total: count() }).from(bidsTable),
    db.select({ revenue: sum(auctionsTable.currentPrice) }).from(auctionsTable).where(eq(auctionsTable.status, "closed")),
  ]);

  const recentBids = await db
    .select({
      id: bidsTable.id,
      amount: bidsTable.amount,
      bidderName: usersTable.name,
      createdAt: bidsTable.createdAt,
    })
    .from(bidsTable)
    .leftJoin(usersTable, eq(bidsTable.bidderId, usersTable.id))
    .orderBy(bidsTable.createdAt)
    .limit(10);

  const recentActivity = recentBids.map((b) => ({
    id: b.id,
    type: "bid",
    description: `${b.bidderName ?? "User"} placed a bid of $${parseFloat(b.amount).toFixed(2)}`,
    createdAt: b.createdAt,
  }));

  res.json({
    totalUsers: Number(totalUsers),
    totalBikes: Number(totalBikes),
    totalAuctions: Number(totalAuctions),
    activeAuctions: Number(activeAuctions),
    totalBids: Number(totalBids),
    totalRevenue: revenue ? parseFloat(String(revenue)) : 0,
    recentActivity,
  });
});

router.get("/admin/users", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  const users = await db
    .select({ id: usersTable.id, name: usersTable.name, email: usersTable.email, role: usersTable.role, createdAt: usersTable.createdAt })
    .from(usersTable)
    .orderBy(usersTable.createdAt);
  res.json(users);
});

router.patch("/admin/users/:id/role", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const { role } = req.body as { role?: string };
  if (!role || !["admin", "buyer", "seller"].includes(role)) {
    res.status(400).json({ error: "Valid role required" });
    return;
  }

  const [updated] = await db
    .update(usersTable)
    .set({ role: role as "admin" | "buyer" | "seller" })
    .where(eq(usersTable.id, id))
    .returning({ id: usersTable.id, name: usersTable.name, email: usersTable.email, role: usersTable.role, createdAt: usersTable.createdAt });

  if (!updated) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  res.json(updated);
});

router.get("/admin/auctions", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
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
    .orderBy(auctionsTable.createdAt);

  const bidCounts = await db.select({ auctionId: bidsTable.auctionId }).from(bidsTable);
  const countMap: Record<number, number> = {};
  for (const b of bidCounts) {
    countMap[b.auctionId] = (countMap[b.auctionId] ?? 0) + 1;
  }

  res.json(
    rows.map((r) => ({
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
      winnerName: null,
      bidCount: countMap[r.id] ?? 0,
      startTime: r.startTime,
      endTime: r.endTime,
      createdAt: r.createdAt,
    }))
  );
});

export default router;
