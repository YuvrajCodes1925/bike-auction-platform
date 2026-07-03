# Final Project Report: Velocity Auctions

**Author:** Yuvraj Singh
**Program:** B.Tech, Computer Science and Engineering, Vellore Institute of Technology, Chennai
**Contact:** ysbhati1925@gmail.com
**Repository:** https://github.com/YuvrajCodes1925/bike-auction-platform

---

## 1. Introduction

Velocity Auctions is a real-time, peer-to-peer bike auction marketplace built as a full-stack TypeScript monorepo. It was developed to demonstrate an end-to-end engineering capability spanning contract-first API design, real-time systems, relational data modeling, authentication/authorization, and containerized deployment. This report documents the problem the system addresses, the engineering solution delivered, and an honest account of what was built, what tradeoffs were made, and what remains incomplete.

## 2. Problem Statement

Second-hand bike sales on fixed-price listing platforms suffer from pricing opacity: sellers must guess a price, buyers cannot easily gauge fair market value, and negotiation is slow and asynchronous. There is no mechanism for price discovery through open competition, and no platform-native way to run multiple simultaneous, isolated, time-boxed sales events with live buyer participation.

## 3. Solution

Velocity Auctions replaces fixed-price listings with time-limited auctions. Sellers list a bike and configure an auction window (start time, end time, starting price, optional reserve price); buyers place competing bids that are broadcast to all interested clients within roughly a second via WebSockets. The highest bid at close wins, determined server-side by a single, shared closing function used both by a background scheduler and by manual seller/admin actions — ensuring identical, auditable close semantics regardless of trigger. Each auction runs in an isolated real-time channel, so the platform can host many concurrent auctions without cross-talk.

## 4. Architecture

The system is a pnpm-workspace monorepo with two deployable artifacts — a React 19 SPA frontend and an Express 5 + Socket.IO backend — and four shared libraries: a Drizzle ORM database package, an OpenAPI 3.1.0 contract package, a generated React Query client package, and a generated Zod validation package. The backend runs as a single Node.js process: one `http.Server` instance hosts both the Express app and the Socket.IO server, alongside a background `setInterval` loop that activates and closes auctions every 30 seconds. PostgreSQL 16 is the sole data store, modeled as four tables (`users`, `bikes`, `auctions`, `bids`) with foreign-key-enforced relationships. Full diagrams are provided in [Architecture.md](./Architecture.md) and [SystemDesign.md](./SystemDesign.md).

## 5. Features

- JWT-based registration and login with bcrypt password hashing (10 salt rounds).
- Three-tier role-based access control (buyer, seller, admin), enforced primarily at the API layer via middleware and in-handler ownership checks.
- Full bike catalog CRUD with status-driven lifecycle (`available` → `in_auction` → `sold`/`available`).
- Fully automated auction lifecycle (creation, scheduled activation, scheduled or manual close) with a shared, single-source-of-truth close function.
- Real-time bidding over Socket.IO, scoped to per-auction rooms, with REST-backed cache invalidation for eventual consistency.
- An admin dashboard exposing platform-wide statistics, a recent-activity feed, user role management, and full auction oversight.
- A two-step "sell wizard" for listing a bike and launching its auction, including the option to auction an existing bike without relisting.
- Standard security hardening: Helmet headers, configurable CORS, two-tier rate limiting, and redacted structured logging.
- A health-check endpoint that actively probes database connectivity and latency.
- A Vitest + Supertest test suite covering authentication, auction listing/creation, the full bidding flow (including outbidding and rejection cases), and health checks.

## 6. Technology Stack

Frontend: React 19, Vite 5, TanStack Query v5, wouter, shadcn/ui (Radix + Tailwind CSS v4), Socket.IO client. Backend: Node.js 24, Express 5, Socket.IO 4, Drizzle ORM + drizzle-zod, Pino, Helmet, express-rate-limit, jsonwebtoken, bcrypt. Data: PostgreSQL 16. Contract/Codegen: OpenAPI 3.1.0 + Orval. Tooling: pnpm workspaces, esbuild, Vitest, Docker/Docker Compose, nginx. A full rationale for each choice is in [Tradeoffs.md](./Tradeoffs.md).

## 7. Implementation Details

The API contract in `lib/api-spec/openapi.yaml` is the single source of truth: Orval generates both the frontend's TanStack Query hooks (`@workspace/api-client-react`) and the backend's Zod validation schemas (`@workspace/api-zod`) from this one file, which is intended to eliminate frontend/backend drift on request and response shapes. The frontend never issues a hand-written `fetch` call — all data access flows through generated hooks backed by a custom fetch adapter that transparently injects the JWT from `localStorage` on every request, once `@/lib/auth`'s module-level side effect has registered the token getter.

On the backend, the middleware pipeline is fixed and ordered deliberately: Helmet, then CORS, then request logging, then body parsing, then two tiers of rate limiting, then Swagger UI, then the API router itself, followed by 404 and global error handlers. Every protected route composes `requireAuth` (JWT verification) with `requireRole(...)` (role whitelist) before the handler body runs; several handlers additionally perform an in-code ownership check (comparing the resource's owner column to `req.user.userId`, with an admin bypass).

The auction lifecycle is the system's centerpiece: a `setInterval` loop, started alongside the HTTP server, activates due `upcoming` auctions and closes expired `active` auctions every 30 seconds by calling shared functions — the same `closeAuction()` used by the manual "close now" endpoint. Winner selection is deterministic: highest `amount`, with the most recent `createdAt` as a tiebreaker.

## 8. Challenges

- **Keeping automatic and manual auction closing behaviorally identical.** An early version of the closing logic used an ascending sort on bid amount, which would have selected the *lowest* bid as the winner. This was resolved by extracting a single shared `closeAuction()` function used by both the scheduled sweep and the manual close route, with an explicit `ORDER BY amount DESC, createdAt DESC` — eliminating the possibility of the two code paths diverging again.
- **Making Socket.IO testable.** Because the lifecycle manager and bid route both emit events through a shared `getIO()` accessor, calling it before `initSocket()` runs (as happens in the Supertest-driven test suite, which exercises the Express app directly without a real HTTP/socket server) would throw. This was addressed with a `tryEmit` helper that silently no-ops on failure, letting business logic and tests run independently of the real-time layer.
- **Proxy-compatible routing for both REST and WebSocket traffic.** Running behind a path-based reverse proxy (Replit's router, and nginx in Docker Compose) required aligning the Socket.IO path (`/api/socket.io`) with the same `/api` prefix used for REST, so a single proxy rule could route both.

## 9. Solutions

The shared `closeAuction()` function, the `tryEmit` defensive wrapper, and the consistent `/api`-prefixed routing for both REST and WebSocket traffic (described above) represent the concrete solutions adopted. More broadly, the contract-first OpenAPI/Orval pipeline served as a structural solution to keeping two independently evolving codebases (frontend and backend) synchronized on API shape without manual bookkeeping.

## 10. Security

Authentication uses HS256-signed JWTs (`SESSION_SECRET`, 7-day expiry, no refresh mechanism) carrying `{ userId, role }`. Passwords are hashed with bcrypt at 10 rounds. Authorization is enforced primarily server-side via `requireAuth`/`requireRole` middleware plus per-handler ownership checks, with frontend role-based UI hiding treated explicitly as non-authoritative defense in depth. Helmet applies standard security headers (with CSP and COEP intentionally disabled only to permit Swagger UI's inline assets). CORS is restricted via `ALLOWED_ORIGINS` in production. Two-tier rate limiting (200/15min global, 20/15min on auth endpoints) mitigates brute-force and credential-stuffing risk. Sensitive headers are redacted from all logs. Known, unresolved gaps are documented transparently in [Assumptions.md](./Assumptions.md) and [Tradeoffs.md](./Tradeoffs.md) — notably the missing ownership check on `PATCH /api/auctions/:id`, the insecure default `SESSION_SECRET` fallback, and `localStorage`-based token storage.

## 11. Testing

A Vitest test suite (using Supertest against the Express app in-process, without a bound HTTP port) covers four areas: `auth.test.ts` (registration validation, login success/failure, `/me`), `auctions.test.ts` (listing, creation, detail retrieval, filters), `bidding.test.ts` (the full bidding flow including successful outbidding, rejection cases, and the closing lifecycle), and `health.test.ts`. This provides coverage of the system's core business logic and API contracts, though it does not include frontend component tests, end-to-end browser tests, or load/concurrency testing of the bidding path.

## 12. Deployment

The system supports two deployment modes: Replit, where two independently registered artifacts are path-routed by Replit's reverse proxy; and Docker Compose, a four-service topology (`db`, `migrate`, `api`, `web`) with explicit health-check-gated startup ordering, culminating in an nginx container that serves the built SPA and proxies `/api/` traffic to the backend container. Full instructions are in [Deployment.md](./Deployment.md).

## 13. Limitations

- Reserve price is stored and displayed but not enforced in bidding or winner-selection logic.
- `PATCH /api/auctions/:id` has no ownership or role restriction — any authenticated user can modify any auction.
- The system is single-process; Socket.IO state and the lifecycle loop do not support horizontal scaling without additional infrastructure (e.g., a Redis adapter and coordinated scheduling).
- Bid-count aggregation on the auction list endpoint is computed in application memory rather than via SQL, which will not scale linearly with bid volume.
- No refresh-token or session-revocation mechanism exists; expired sessions require a full re-login.
- Most request validation is manual rather than using the already-generated Zod schemas, creating a risk of validation logic drifting from the OpenAPI contract over time.
- No seed script or documented demo credentials are provided for evaluators.

## 14. Future Scope

Prioritized next steps, consistent with [Tradeoffs.md](./Tradeoffs.md#future-improvements): enforce reserve price; close the `PATCH /auctions/:id` authorization gap; replace in-memory bid-count aggregation with SQL aggregation; introduce a Socket.IO adapter and coordinated scheduling to enable horizontal scaling; adopt the generated Zod schemas for runtime request validation; add refresh tokens or sliding session expiration; migrate JWT storage to an httpOnly cookie with CSRF protection; and add a database seed script with documented demo accounts. A previously proposed (not yet implemented) enhancement is a personal Socket.IO room per user to deliver a direct "you won" notification the moment an auction they participated in closes.

## 15. Conclusion

Velocity Auctions delivers a working, end-to-end real-time auction marketplace: authenticated, role-restricted bike listing and auctioning; live, room-scoped bidding over WebSockets; a deterministic, single-source-of-truth auction lifecycle; an admin oversight layer; and a contract-first API that keeps frontend and backend in sync by construction. The implementation is transparent about its current scope boundaries — reserve price enforcement, horizontal scalability, and a small number of authorization and validation gaps — all of which are documented rather than glossed over, and all of which form a concrete, prioritized roadmap for continued development.
