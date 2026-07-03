import { Router, IRouter } from "express";
import { eq, ilike, and, SQL } from "drizzle-orm";
import { db, bikesTable, usersTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/bikes", async (req, res): Promise<void> => {
  const { status, sellerId, search } = req.query as {
    status?: string;
    sellerId?: string;
    search?: string;
  };

  const conditions: SQL[] = [];
  if (status) conditions.push(eq(bikesTable.status, status as "available" | "in_auction" | "sold"));
  if (sellerId) conditions.push(eq(bikesTable.sellerId, parseInt(sellerId)));

  const bikes = await db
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
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(bikesTable.createdAt);

  const filtered = search
    ? bikes.filter(
        (b) =>
          b.title.toLowerCase().includes(search.toLowerCase()) ||
          b.brand.toLowerCase().includes(search.toLowerCase()) ||
          b.model.toLowerCase().includes(search.toLowerCase())
      )
    : bikes;

  res.json(filtered);
});

router.post("/bikes", requireAuth, requireRole("seller", "admin"), async (req, res): Promise<void> => {
  const { title, brand, model, year, condition, description, imageUrl } = req.body as {
    title?: string;
    brand?: string;
    model?: string;
    year?: number;
    condition?: string;
    description?: string;
    imageUrl?: string;
  };

  if (!title || !brand || !model || !year || !condition || !description) {
    res.status(400).json({ error: "Missing required fields" });
    return;
  }

  const [bike] = await db
    .insert(bikesTable)
    .values({
      title,
      brand,
      model,
      year,
      condition: condition as "new" | "excellent" | "good" | "fair" | "poor",
      description,
      imageUrl: imageUrl ?? null,
      sellerId: req.user!.userId,
    })
    .returning();

  const [seller] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, bike.sellerId));
  res.status(201).json({ ...bike, sellerName: seller?.name ?? null });
});

router.get("/bikes/:id", async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const [row] = await db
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
    .where(eq(bikesTable.id, id));

  if (!row) {
    res.status(404).json({ error: "Bike not found" });
    return;
  }

  res.json(row);
});

router.patch("/bikes/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const [existing] = await db.select().from(bikesTable).where(eq(bikesTable.id, id));
  if (!existing) {
    res.status(404).json({ error: "Bike not found" });
    return;
  }

  if (req.user!.role !== "admin" && existing.sellerId !== req.user!.userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const { title, brand, model, year, condition, description, imageUrl, status } = req.body as Record<string, unknown>;
  const updates: Record<string, unknown> = {};
  if (title != null) updates.title = title;
  if (brand != null) updates.brand = brand;
  if (model != null) updates.model = model;
  if (year != null) updates.year = year;
  if (condition != null) updates.condition = condition;
  if (description != null) updates.description = description;
  if (imageUrl != null) updates.imageUrl = imageUrl;
  if (status != null) updates.status = status;

  const [updated] = await db.update(bikesTable).set(updates).where(eq(bikesTable.id, id)).returning();
  const [seller] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, updated.sellerId));
  res.json({ ...updated, sellerName: seller?.name ?? null });
});

router.delete("/bikes/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const [existing] = await db.select().from(bikesTable).where(eq(bikesTable.id, id));
  if (!existing) {
    res.status(404).json({ error: "Bike not found" });
    return;
  }

  if (req.user!.role !== "admin" && existing.sellerId !== req.user!.userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  await db.delete(bikesTable).where(eq(bikesTable.id, id));
  res.sendStatus(204);
});

export default router;
