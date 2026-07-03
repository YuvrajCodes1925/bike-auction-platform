# API Reference

All endpoints are rooted at `/api`. All responses are JSON unless noted otherwise. Interactive Swagger UI is available at `/api/docs` on a running server (generated from `lib/api-spec/openapi.yaml`, the contract's source of truth).

**Global middleware applied to all routes:** Helmet security headers, CORS (per `ALLOWED_ORIGINS`), Pino request logging, JSON/urlencoded body parsing (1MB limit), and a global rate limit of 200 requests/15 minutes per IP. `/api/auth/login` and `/api/auth/register` additionally carry a stricter rate limit of 20 requests/15 minutes per IP.

**Standard error shape:** `{ "error": "Human-readable message" }`. There is no `error_code` or trace ID field.

---

## Auth

### `POST /api/auth/register`

| | |
|---|---|
| **Method** | POST |
| **Auth Required** | No (rate-limited: 20/15min) |

**Request Body**
```json
{
  "name": "string (required)",
  "email": "string, valid email (required)",
  "password": "string, min 6 chars (required)",
  "role": "string, optional — only 'seller' is recognized; anything else defaults to 'buyer'. 'admin' cannot be self-assigned."
}
```

**Response `201`**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": { "id": 1, "name": "Alice", "email": "alice@example.com", "role": "buyer", "createdAt": "2026-07-03T10:00:00.000Z" }
}
```

**Error Responses**
| Status | Condition |
|---|---|
| 400 | Missing `name`, `email`, or `password` |
| 400 | `password.length < 6` |
| 400 | Email already registered |

---

### `POST /api/auth/login`

| | |
|---|---|
| **Method** | POST |
| **Auth Required** | No (rate-limited: 20/15min) |

**Request Body**
```json
{ "email": "string (required)", "password": "string (required)" }
```

**Response `200`**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": { "id": 1, "name": "Alice", "email": "alice@example.com", "role": "buyer", "createdAt": "2026-07-03T10:00:00.000Z" }
}
```

**Error Responses**
| Status | Condition |
|---|---|
| 400 | Missing `email` or `password` |
| 401 | No user found for email, or password mismatch — both return the same generic `"Invalid credentials"` to prevent user enumeration |

---

### `GET /api/auth/me`

| | |
|---|---|
| **Method** | GET |
| **Auth Required** | Yes (`requireAuth`) |

**Response `200`**
```json
{ "id": 1, "name": "Alice", "email": "alice@example.com", "role": "buyer", "createdAt": "2026-07-03T10:00:00.000Z" }
```

**Error Responses**
| Status | Condition |
|---|---|
| 401 | Missing / malformed / expired token |
| 404 | Token valid but user no longer exists |

---

## Bikes

### `GET /api/bikes`

| | |
|---|---|
| **Method** | GET |
| **Auth Required** | No |

**Query Params:** `status` (`available`\|`in_auction`\|`sold`), `sellerId` (integer), `search` (case-insensitive match against title/brand/model).

**Response `200`** — array of bike objects:
```json
[{ "id": 1, "title": "Trek Domane SL7", "brand": "Trek", "model": "Domane SL7", "year": 2023,
   "condition": "excellent", "description": "...", "imageUrl": "https://...",
   "status": "available", "sellerId": 2, "sellerName": "Bob", "createdAt": "..." }]
```

---

### `POST /api/bikes`

| | |
|---|---|
| **Method** | POST |
| **Auth Required** | Yes — `requireRole("seller", "admin")` |

**Request Body**
```json
{
  "title": "string (required)", "brand": "string (required)", "model": "string (required)",
  "year": "number (required)",
  "condition": "'new'|'excellent'|'good'|'fair'|'poor' (required)",
  "description": "string (required)",
  "imageUrl": "string (optional)"
}
```
`sellerId` is set server-side from `req.user.userId` and cannot be supplied by the client.

**Response `201`** — created bike object with `sellerName` resolved.

**Error Responses**
| Status | Condition |
|---|---|
| 400 | Missing required fields |
| 401 / 403 | Not authenticated / not a seller or admin |
| — | Invalid `condition` enum value causes an unhandled DB constraint error (not explicitly caught), surfacing as a 500 |

---

### `GET /api/bikes/:id`

| | |
|---|---|
| **Method** | GET |
| **Auth Required** | No |

**Response `200`** — single bike object. **Error:** `400` invalid id, `404` not found.

---

### `PATCH /api/bikes/:id`

| | |
|---|---|
| **Method** | PATCH |
| **Auth Required** | Yes (`requireAuth`) — ownership enforced in-handler (owner or admin only) |

**Request Body:** any subset of bike fields (only non-null/undefined fields are applied).

**Response `200`** — updated bike object.

**Error Responses**
| Status | Condition |
|---|---|
| 400 | Invalid id |
| 404 | Bike not found |
| 403 | Caller is neither the bike's `sellerId` nor an admin |

---

### `DELETE /api/bikes/:id`

| | |
|---|---|
| **Method** | DELETE |
| **Auth Required** | Yes (`requireAuth`) — same ownership rule as `PATCH` |

**Response `204`** — no body.

**Error Responses:** `400` invalid id, `404` not found, `403` not owner/admin. Note: deletion will fail at the database level with a foreign-key violation if the bike is referenced by an auction (no `ON DELETE CASCADE` is defined), though this is not explicitly caught in the handler.

---

## Auctions

### `GET /api/auctions`

| | |
|---|---|
| **Method** | GET |
| **Auth Required** | No |

**Query Params:** `status` (`upcoming`\|`active`\|`closed`\|`cancelled`), `bikeId` (integer).

**Response `200`** — array of auction objects joined with bike data, computed `bidCount`, and resolved `winnerName` where applicable.

> Bid counts are computed by loading the entire `bids` table and aggregating in application memory — an acknowledged N+1-style performance concern at scale (see [Tradeoffs.md](./Tradeoffs.md)).

---

### `POST /api/auctions`

| | |
|---|---|
| **Method** | POST |
| **Auth Required** | Yes — `requireRole("seller", "admin")`, plus in-handler ownership check |

**Request Body**
```json
{
  "bikeId": "number (required)",
  "startingPrice": "number (required)",
  "reservePrice": "number (optional)",
  "startTime": "ISO 8601 string (required)",
  "endTime": "ISO 8601 string (required)"
}
```

**Server Logic:** initial `status` = `"active"` if `startTime <= now`, else `"upcoming"`. `currentPrice` is initialized to `startingPrice`. The referenced bike's status is set to `"in_auction"`.

**Response `201`** — created auction object.

**Error Responses**
| Status | Condition |
|---|---|
| 400 | Missing `bikeId`, `startingPrice`, `startTime`, or `endTime` |
| 404 | Bike not found |
| 403 | Caller is neither the bike's owner nor an admin |

---

### `GET /api/auctions/:id`

| | |
|---|---|
| **Method** | GET |
| **Auth Required** | No |

**Response `200`** — full auction object including nested `bike`, resolved `winnerName`, and a `bids` array (all bids, oldest first).

**Error Responses:** `404` not found.

---

### `PATCH /api/auctions/:id`

| | |
|---|---|
| **Method** | PATCH |
| **Auth Required** | Yes (`requireAuth`) — **no ownership or role check is performed**; any authenticated user may update any auction. This is a documented gap, not intended behavior. |

**Request Body:** any subset of auction fields; numeric fields are coerced to strings for storage, date fields to `Date` objects.

**Response `200`** — updated auction object. **Error:** `400` invalid id, `404` not found.

---

### `POST /api/auctions/:id/close`

| | |
|---|---|
| **Method** | POST |
| **Auth Required** | Yes — `requireRole("admin", "seller")` |

**Server Logic:** validates the auction is not already closed. Non-admin callers may only close auctions currently `"active"`; admins may close regardless of status. Delegates to the shared `closeAuction(id)` function — the same function invoked by the automatic 30-second lifecycle loop, guaranteeing identical winner-selection and side-effect behavior for manual and automatic closes.

**Response `200`** — the closed auction, including resolved `winnerId`/`winnerName`.

**Error Responses**
| Status | Condition |
|---|---|
| 400 | Invalid id / auction already closed / non-admin attempting to close a non-active auction |
| 404 | Auction not found |

---

## Bids

### `GET /api/auctions/:auctionId/bids`

| | |
|---|---|
| **Method** | GET |
| **Auth Required** | No |

**Response `200`** — array of bids for the auction, newest first, each with resolved `bidderName`.

**Error:** `400` invalid `auctionId`.

---

### `POST /api/auctions/:auctionId/bids`

| | |
|---|---|
| **Method** | POST |
| **Auth Required** | Yes — `requireRole("buyer", "admin")` |

**Request Body**
```json
{ "amount": "number (required, must be strictly greater than the auction's currentPrice)" }
```

**Server Logic (in order):**
1. Validate `auctionId` and `amount`.
2. Fetch the auction; `404` if missing.
3. Reject with `400` if `status !== "active"`.
4. If `now > endTime`, update the auction to `"closed"` and reject with `400` (auction had expired but had not yet been swept by the lifecycle loop).
5. Reject with `400` if `amount <= currentPrice`.
6. Insert the bid, update `auction.currentPrice`, resolve the bidder's name.
7. Emit `bid:new` to Socket.IO room `auction:{auctionId}` (wrapped in try/catch so a missing socket layer, e.g. in tests, does not fail the bid).

**Response `201`**
```json
{ "id": 4, "auctionId": 1, "bidderId": 3, "bidderName": "Alice", "amount": 800.00, "createdAt": "2026-07-03T10:20:00.000Z" }
```

**Error Responses**
| Status | Condition |
|---|---|
| 400 | Invalid `auctionId`; missing/invalid `amount`; auction not active; auction expired; bid not strictly greater than `currentPrice` |
| 401 / 403 | Not authenticated / not a buyer or admin (sellers are explicitly forbidden from bidding) |
| 404 | Auction not found |

---

## Admin

All admin routes require `requireAuth` + `requireRole("admin")`.

### `GET /api/admin/stats`

Runs six parallel aggregate queries (user count, bike count, total auctions, active auctions, total bids, sum of `currentPrice` on closed auctions), plus the 10 most recent bids for an activity feed.

**Response `200`**
```json
{
  "totalUsers": 4, "totalBikes": 5, "totalAuctions": 2, "activeAuctions": 1,
  "totalBids": 3, "totalRevenue": 4200.00,
  "recentActivity": [{ "id": 1, "type": "bid", "description": "Alice placed a bid of $500.00", "createdAt": "..." }]
}
```

### `GET /api/admin/users`

**Response `200`** — array of `{ id, name, email, role, createdAt }`.

### `PATCH /api/admin/users/:id/role`

**Request Body:** `{ "role": "'admin' | 'buyer' | 'seller' (required)" }`

**Response `200`** — updated user object. **Error:** `400` invalid id or invalid role value, `404` user not found.

### `GET /api/admin/auctions`

Same shape as `GET /api/auctions` but unfiltered — returns all auctions regardless of status, with joined bike data and bid counts.

---

## Health

### `GET /api/healthz`

| | |
|---|---|
| **Method** | GET |
| **Auth Required** | No |

Pings the database with `SELECT 1` and measures latency.

**Response `200`** (DB reachable):
```json
{ "status": "ok", "uptime": 1234, "timestamp": "2026-07-03T12:00:00.000Z", "version": "0.0.0",
  "checks": { "database": { "status": "ok", "latencyMs": 3 } } }
```

**Response `503`** (DB unreachable):
```json
{ "status": "degraded", "checks": { "database": { "status": "error", "latencyMs": null } }, "...": "..." }
```

---

## HTTP Status Code Summary

| Code | Meaning in this API |
|---|---|
| 200 | Successful GET / PATCH / login |
| 201 | Successful creation (register, bike, auction, bid) |
| 204 | Successful deletion |
| 400 | Bad request — missing/invalid fields, expired auction, bid too low, already closed |
| 401 | Missing/invalid/expired token, or bad login credentials |
| 403 | Authenticated but wrong role, or not the resource owner |
| 404 | Resource not found |
| 503 | Database unreachable (health check only) |
