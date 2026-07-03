import { pgTable, text, serial, timestamp, integer, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const bikeConditionEnum = pgEnum("bike_condition", ["new", "excellent", "good", "fair", "poor"]);
export const bikeStatusEnum = pgEnum("bike_status", ["available", "in_auction", "sold"]);

export const bikesTable = pgTable("bikes", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  brand: text("brand").notNull(),
  model: text("model").notNull(),
  year: integer("year").notNull(),
  condition: bikeConditionEnum("condition").notNull(),
  description: text("description").notNull(),
  imageUrl: text("image_url"),
  status: bikeStatusEnum("status").notNull().default("available"),
  sellerId: integer("seller_id").notNull().references(() => usersTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertBikeSchema = createInsertSchema(bikesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertBike = z.infer<typeof insertBikeSchema>;
export type Bike = typeof bikesTable.$inferSelect;
