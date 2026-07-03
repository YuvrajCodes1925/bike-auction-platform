# Database Design

Database engine: **PostgreSQL 16**, accessed via **Drizzle ORM**. Schema is defined in `lib/db/src/schema/` and applied with `drizzle-kit push` (schema push, not versioned migrations). All four tables use `serial` primary keys, `timestamp with time zone` for date columns, and PostgreSQL enum types (`pgEnum`) for constrained fields.

## Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ BIKES : "seller_id"
    USERS ||--o{ BIDS : "bidder_id"
    USERS ||--o{ AUCTIONS : "winner_id (optional)"
    BIKES ||--o{ AUCTIONS : "bike_id"
    AUCTIONS ||--o{ BIDS : "auction_id"
```

---

## Table: `users`

**Purpose:** Stores all platform accounts (buyers, sellers, admins) and their credentials.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `serial` | **PK** | Auto-incrementing |
| `name` | `text` | `NOT NULL` | |
| `email` | `text` | `NOT NULL`, **UNIQUE** | Used for login lookup |
| `password_hash` | `text` | `NOT NULL` | bcrypt hash, 10 salt rounds |
| `role` | `user_role` enum (`admin`, `buyer`, `seller`) | `NOT NULL`, default `buyer` | `admin` not self-assignable at registration |
| `created_at` | `timestamptz` | `NOT NULL`, default `now()` | |
| `updated_at` | `timestamptz` | `NOT NULL`, default `now()` | Auto-updates via Drizzle `.$onUpdate()` on any `update()` call |

**Relationships:** One-to-many with `bikes` (as seller), one-to-many with `bids` (as bidder), zero-or-one-to-many with `auctions` (as winner).

**Indexes:** Implicit unique index on `email` (from the `UNIQUE` constraint). No other explicit indexes are described in the implementation report.

---

## Table: `bikes`

**Purpose:** Catalog of listable bike items; the object that gets auctioned.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `serial` | **PK** | |
| `title` | `text` | `NOT NULL` | |
| `brand` | `text` | `NOT NULL` | |
| `model` | `text` | `NOT NULL` | |
| `year` | `integer` | `NOT NULL` | |
| `condition` | `bike_condition` enum (`new`, `excellent`, `good`, `fair`, `poor`) | `NOT NULL` | |
| `description` | `text` | `NOT NULL` | |
| `image_url` | `text` | nullable | No default |
| `status` | `bike_status` enum (`available`, `in_auction`, `sold`) | `NOT NULL`, default `available` | Transitions driven by auction lifecycle |
| `seller_id` | `integer` | `NOT NULL`, **FK → `users.id`** | Every bike must have an owner |
| `created_at` | `timestamptz` | `NOT NULL`, default `now()` | |
| `updated_at` | `timestamptz` | `NOT NULL`, default `now()`, auto-updates | |

**Relationships:** Many-to-one with `users` via `seller_id`. One-to-many with `auctions` via `bikes.id ← auctions.bike_id` (a bike may be relisted across multiple auctions over time).

**Foreign Keys:** `seller_id → users.id` (`NO ACTION` on delete/update — no cascade defined; deleting a referenced user fails at the database level).

**Indexes:** No explicit secondary indexes described. `GET /api/bikes` filters by `status`, `sellerId`, and free-text `search` (the latter applied in-memory, not via a database index/full-text search).

---

## Table: `auctions`

**Purpose:** Represents a time-boxed bidding event for exactly one bike.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `serial` | **PK** | |
| `bike_id` | `integer` | `NOT NULL`, **FK → `bikes.id`** | |
| `starting_price` | `numeric(12,2)` | `NOT NULL` | |
| `current_price` | `numeric(12,2)` | `NOT NULL` | Updated on every accepted bid |
| `reserve_price` | `numeric(12,2)` | nullable | Stored/displayed only — **not enforced** in bid or close logic |
| `status` | `auction_status` enum (`upcoming`, `active`, `closed`, `cancelled`) | `NOT NULL`, default `upcoming` | `cancelled` is defined in the enum but no route in the report transitions an auction to it |
| `winner_id` | `integer` | nullable, **FK → `users.id`** | Nullable because an auction may close with zero bids |
| `start_time` | `timestamptz` | `NOT NULL` | |
| `end_time` | `timestamptz` | `NOT NULL` | |
| `created_at` | `timestamptz` | `NOT NULL`, default `now()` | |
| `updated_at` | `timestamptz` | `NOT NULL`, default `now()`, auto-updates | |

**Relationships:** Many-to-one with `bikes` via `bike_id`. Many-to-one (optional) with `users` via `winner_id`. One-to-many with `bids` via `auctions.id ← bids.auction_id`.

**Foreign Keys:** `bike_id → bikes.id` (`NOT NULL`, `NO ACTION`), `winner_id → users.id` (nullable, `NO ACTION`).

**Indexes:** No explicit secondary indexes described. `GET /api/auctions` filters by `status` and `bikeId` and orders by `end_time`; these would benefit from indexes on `status` and `bike_id` at scale, though none is documented as present.

---

## Table: `bids`

**Purpose:** Immutable ledger of every bid placed against an auction.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `serial` | **PK** | |
| `auction_id` | `integer` | `NOT NULL`, **FK → `auctions.id`** | |
| `bidder_id` | `integer` | `NOT NULL`, **FK → `users.id`** | |
| `amount` | `numeric(12,2)` | `NOT NULL` | |
| `created_at` | `timestamptz` | `NOT NULL`, default `now()` | **No `updated_at`** — bids are immutable by design |

**Relationships:** Many-to-one with `auctions` via `auction_id`. Many-to-one with `users` via `bidder_id`.

**Foreign Keys:** `auction_id → auctions.id` (`NOT NULL`, `NO ACTION`), `bidder_id → users.id` (`NOT NULL`, `NO ACTION`).

**Indexes:** No explicit secondary indexes described. Winner selection queries `ORDER BY amount DESC, created_at DESC LIMIT 1` per auction — this ordering pattern would benefit from a composite index on `(auction_id, amount DESC, created_at DESC)`, though none is documented as present.

---

## Cross-Table Notes

- **No `ON DELETE CASCADE` anywhere in the schema.** All foreign keys use PostgreSQL's default `NO ACTION`. Practical implication: a `users` row cannot be deleted while referenced by any `bikes.seller_id`, `bids.bidder_id`, or `auctions.winner_id` row — the delete will fail with a foreign-key constraint violation, and no route handler in the report explicitly catches or translates this into a user-friendly error.
- **Type derivation:** every table uses Drizzle's `$inferSelect` to produce a TypeScript type (`User`, `Bike`, `Auction`, `Bid`), and `createInsertSchema` from `drizzle-zod` generates a corresponding Zod insert schema — though these generated Zod schemas are not wired into most route handlers at runtime (validation there is manual).
- **Currency handling:** all monetary columns are `numeric(12,2)` for exact decimal precision. `node-postgres` returns `numeric` values as strings, so every route handler that returns a price field explicitly calls `parseFloat()` before sending the JSON response.
