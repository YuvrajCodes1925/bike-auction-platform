# Assumptions

This document lists assumptions implicit in the implementation, inferred strictly from the provided implementation report. It does not speculate about intent beyond what the code's observed behavior implies.

## Business Assumptions

- The platform assumes a single currency, represented as `numeric(12,2)` with no currency code field — multi-currency support is out of scope.
- A bike listing maps to a single physical item owned by exactly one seller (`bikes.seller_id` is `NOT NULL`); there is no concept of shared or fractional ownership.
- A bike may be relisted into multiple auctions over its lifetime (e.g., after a "no bids" close returns it to `available`), which is why `auctions.bike_id` is a many-to-one relationship rather than one-to-one.
- Sellers cannot bid on any auction (enforced by `requireRole("buyer", "admin")` on the bid endpoint), implying the platform assumes no seller ever needs to purchase through the auction mechanism, including on their own listings.
- The `reservePrice` field is treated as informational metadata for the buyer/seller UI rather than a binding constraint — the implementation assumes reserve price enforcement is not required for the current scope (explicitly not enforced in bid or close logic).
- Admin accounts are assumed to be provisioned only by promotion from an existing admin (`PATCH /admin/users/:id/role`), never by self-registration — implying at least one admin must be created out-of-band (e.g., directly in the database) to bootstrap the system.

## Technical Assumptions

- The system assumes a single Node.js process is sufficient for the API server; Socket.IO state and the auction lifecycle `setInterval` both rely on in-process memory with no cross-instance coordination (no Redis adapter, no distributed lock).
- The 30-second lifecycle polling interval is assumed to be an acceptable latency for auction start/close accuracy — auctions may become active or closed up to ~30 seconds later than their nominal `startTime`/`endTime`.
- The frontend assumes it is always served from the same origin (or a CORS-permitted origin) as the API, since the Socket.IO client connects to `window.location.origin`.
- TypeScript's strict typing (e.g., TanStack Query v5 requiring explicit `queryKey`) is assumed to be enforced at build time; there is no runtime fallback for missing query keys.
- The implementation assumes PostgreSQL's default foreign-key behavior (`NO ACTION`) is acceptable — deletions of referenced rows (e.g., a user with bikes, bids, or auction wins) are expected to fail rather than cascade, and no handler explicitly catches or surfaces this as a friendly error.
- Numeric values returned from PostgreSQL as strings (due to the `numeric` type) are assumed to always be successfully parsed via `parseFloat()` in every route handler that returns currency fields; no explicit `NaN` handling is shown.

## Deployment Assumptions

- The implementation assumes deployment behind a reverse proxy that performs path-based routing (`/api` → backend, `/` → frontend) — both the Replit artifact model and the Docker Compose `nginx` configuration follow this pattern.
- The Docker Compose `SESSION_SECRET` default (`change_me_in_production_use_a_long_random_string`) is assumed to be manually replaced by an operator before production use; nothing in the code enforces a non-default value.
- The system assumes `DATABASE_URL`, `PORT`, and `BASE_PATH` will always be supplied by the hosting environment; both the API server and Vite dev server throw immediately at startup if they are absent, rather than falling back to safe defaults.
- Migrations are assumed to be applied via `drizzle-kit push` (schema push) rather than a versioned migration history — there is no described migration file directory or rollback mechanism.

## Database Assumptions

- All four tables (`users`, `bikes`, `auctions`, `bids`) are assumed to reside in a single PostgreSQL database/schema, accessed through one shared connection pool (`@workspace/db`).
- `bids` rows are assumed to be immutable once created — the schema intentionally omits an `updated_at` column for this table, unlike the other three.
- The `winner_id` column on `auctions` is nullable by design, reflecting the assumption that an auction may legitimately close with zero bids.
- Enum values (`user_role`, `bike_condition`, `bike_status`, `auction_status`) are assumed to be a closed, fixed set for the current scope — extending them requires a schema migration, and there is no dynamic/config-driven enum mechanism.
- No soft-delete pattern is assumed; `DELETE /api/bikes/:id` performs a hard delete, constrained only by foreign-key integrity.

## Security Assumptions

- The implementation assumes `SESSION_SECRET` will be set to a strong, unique value in any environment where token forgery would be a real risk; the insecure default (`"bike-auction-secret-dev"`) is explicitly a development convenience, not a production-safe assumption.
- JWTs are assumed to be acceptable as the sole session mechanism for up to 7 days with no revocation path — the implementation assumes the absence of a token-revocation or refresh-token requirement is acceptable for this project's scope.
- Role-based access is assumed sufficient defense at the API layer; the frontend's role-based UI hiding is explicitly treated as non-authoritative ("defense in depth"), consistent with the backend being the sole enforcement point.
- Rate limiting is assumed sufficient to mitigate credential-stuffing and brute-force risk on auth endpoints (20 attempts/15 min); no CAPTCHA, account lockout, or anomaly detection is layered on top.
- CORS is assumed safe to leave fully open (`origin: true`) in development, on the assumption that development environments are not exposed to untrusted origins — production environments are expected to set `ALLOWED_ORIGINS` explicitly.
