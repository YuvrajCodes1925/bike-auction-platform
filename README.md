# Velocity Auctions

A real-time, peer-to-peer bike auction marketplace built as a TypeScript monorepo. Sellers list bikes into time-limited auctions; buyers compete with live bids delivered over WebSockets. The market — not a fixed listing price — determines the final sale price.

**Repository:** https://github.com/YuvrajCodes1925/bike-auction-platform

---

## Project Description

Velocity Auctions solves the problem of pricing opacity and slow negotiation in second-hand cycling gear sales. Instead of static "for sale" listings, sellers create time-boxed auctions on their bikes. Buyers place competing bids in real time, and the highest bid at auction close wins. Each auction is isolated in its own real-time "room," so many auctions can run concurrently without interfering with one another.

The system is composed of two deployable artifacts — a React single-page frontend and an Express/Socket.IO backend — sharing a common database schema, an OpenAPI-first API contract, and a generated TypeScript client.

## Project Objectives

- Provide transparent, competitive price discovery for second-hand bikes through live auctions.
- Deliver bid updates to all interested clients in real time with sub-second latency.
- Support multiple simultaneous, isolated auctions on a single platform instance.
- Enforce role-based access control (buyer / seller / admin) consistently across the API and UI.
- Maintain a single, contract-first source of truth for the API surface, eliminating hand-written client/server drift.

## Key Features

| Feature | Status |
|---|---|
| JWT authentication (register/login, 7-day tokens) | Implemented |
| Role-based access control (buyer, seller, admin) | Implemented |
| Bike catalog CRUD with filtering & search | Implemented |
| Auction creation, automatic activation & closing (30s lifecycle loop) | Implemented |
| Manual auction close by seller/admin | Implemented |
| Real-time bidding via Socket.IO rooms (`auction:{id}`) | Implemented |
| Admin dashboard (stats, user role management, auction oversight) | Implemented |
| Two-step "sell wizard" for listing a bike and launching an auction | Implemented |
| Security hardening: Helmet, CORS, tiered rate limiting | Implemented |
| Structured logging (Pino) with header redaction | Implemented |
| Health check endpoint with DB latency probe | Implemented |
| Vitest test suite (auth, auctions, bidding, health) | Implemented |
| Reserve price enforcement | **Not implemented** — `reservePrice` is stored and displayed but does not gate bid acceptance or winner selection |
| Refresh tokens / sliding session expiration | **Not implemented** — tokens expire in 7 days with no renewal path |
| Ownership check on `PATCH /api/auctions/:id` | **Not implemented** — any authenticated user may update any auction |

## Tech Stack

**Frontend:** React 19, Vite 5, TypeScript, TanStack Query v5, wouter (client-side routing), shadcn/ui (Radix UI + Tailwind CSS v4), Socket.IO client

**Backend:** Node.js 24, Express 5, TypeScript, Socket.IO 4, Drizzle ORM, drizzle-zod, Pino, Helmet, express-rate-limit, jsonwebtoken, bcrypt

**Database:** PostgreSQL 16

**API Contract & Codegen:** OpenAPI 3.1.0, Orval (generates React Query hooks and Zod schemas)

**Tooling:** pnpm workspaces (monorepo), esbuild (backend bundling), Vitest + Supertest (testing), Docker / Docker Compose, nginx (static hosting + reverse proxy)

## Architecture Overview

Velocity Auctions is a pnpm-workspace monorepo with two deployable artifacts and four shared libraries:

- **`@workspace/bike-auction`** — React SPA served as static files.
- **`@workspace/api-server`** — Express application bundled with esbuild; hosts REST routes, Socket.IO, and a background auction-lifecycle loop, all inside one Node.js process sharing a single `http.Server`.
- **`@workspace/db`** — Drizzle ORM schema definitions and the PostgreSQL connection pool.
- **`@workspace/api-spec`** — The OpenAPI 3.1.0 contract and Orval codegen configuration.
- **`@workspace/api-client-react`** — Generated TanStack Query hooks plus a custom fetch adapter that injects JWTs.
- **`@workspace/api-zod`** — Generated Zod schemas derived from the OpenAPI spec.

The frontend never hand-writes a `fetch` call — every request goes through an Orval-generated hook. The backend enforces auth and role checks in middleware before any route handler executes. Real-time updates flow over Socket.IO rooms scoped per auction (`auction:{id}`), while REST remains the source of truth, kept in sync via TanStack Query cache invalidation triggered by socket events.

See [Architecture.md](./Architecture.md) and [SystemDesign.md](./SystemDesign.md) for full diagrams and flow descriptions.

## Folder Structure

```
/
├── artifacts/
│   ├── api-server/            Express backend (deployed as a service)
│   │   ├── src/
│   │   │   ├── app.ts         Express app: middleware, Swagger, routing
│   │   │   ├── index.ts       HTTP server bootstrap, Socket.IO init, lifecycle start
│   │   │   ├── lib/           auction-lifecycle.ts, jwt.ts, logger.ts, socket.ts
│   │   │   ├── middlewares/   auth.ts (requireAuth, requireRole)
│   │   │   └── routes/        auth.ts, bikes.ts, auctions.ts, bids.ts, admin.ts, health.ts
│   │   └── tests/             Vitest suite (supertest): auth, auctions, bidding, health
│   └── bike-auction/           React + Vite SPA (deployed as static files)
│       └── src/
│           ├── App.tsx        Provider tree, route definitions
│           ├── components/    countdown.tsx, layout.tsx, ui/ (shadcn, 60+ files)
│           ├── hooks/         use-toast.ts
│           ├── lib/           auth.ts (JWT localStorage + auth-getter init)
│           └── pages/         home, auctions, auction-detail, bikes, bike-detail,
│                               dashboard, admin, sell, login, register, profile
├── lib/
│   ├── db/                    Shared PostgreSQL/Drizzle package (schema, pool)
│   ├── api-spec/               openapi.yaml (source of truth) + orval.config.ts
│   ├── api-client-react/       custom-fetch.ts + generated/ (hooks — do not edit)
│   └── api-zod/                generated/ (Zod schemas — do not edit)
├── Dockerfile                  Multi-stage API server image
├── Dockerfile.frontend         Multi-stage Vite + nginx image
├── docker-compose.yml          Full stack: Postgres + migrate + api + web
└── nginx.conf                  SPA fallback + /api proxy to backend
```

## Installation Steps

1. Install Node.js 24 and enable pnpm via corepack:
   ```bash
   corepack enable
   ```
2. Clone the repository and install dependencies from the workspace root:
   ```bash
   git clone https://github.com/YuvrajCodes1925/bike-auction-platform.git
   cd bike-auction-platform
   pnpm install
   ```
3. Provision a PostgreSQL 16 instance and set `DATABASE_URL` (see [Environment Variables](#environment-variables)).
4. Apply the database schema:
   ```bash
   pnpm --filter @workspace/db run push
   ```
5. Generate the API client and Zod schemas from the OpenAPI spec (required after any spec change, and on first setup if generated files are not checked in):
   ```bash
   pnpm --filter @workspace/api-spec run codegen
   ```

## Environment Variables

| Variable | Required | Used By | Description |
|---|---|---|---|
| `DATABASE_URL` | Yes | `@workspace/db` | PostgreSQL connection string. Module throws at import time if unset. |
| `PORT` | Yes | API server, Vite dev server | HTTP port. Both processes throw at startup if unset. |
| `SESSION_SECRET` | Recommended | API server (`jwt.ts`) | JWT signing secret (HS256). Falls back to the insecure default `"bike-auction-secret-dev"` if unset — must be overridden in production. |
| `BASE_PATH` | Yes (frontend) | `vite.config.ts` | Path prefix the frontend is mounted at (e.g. `/bike-auction` in Replit). |
| `ALLOWED_ORIGINS` | No | API server (CORS) | Comma-separated list of allowed origins. Defaults to `true` (all origins) in development. |
| `LOG_LEVEL` | No | API server (Pino) | Log verbosity. Defaults to `info`. |

## Running Locally

**Backend:**
```bash
pnpm --filter @workspace/api-server run dev
```
This runs `NODE_ENV=development`, builds via esbuild, then starts the bundled server. It boots the HTTP server, attaches Socket.IO to the same `http.Server` instance, and starts the 30-second auction lifecycle loop.

**Frontend:**
```bash
pnpm --filter @workspace/bike-auction run dev
```
Starts the Vite dev server, bound to `0.0.0.0` with `strictPort: true`.

## Running with Docker

```bash
docker compose up
```

This starts four services defined in `docker-compose.yml`:

1. **db** — PostgreSQL 16 Alpine with a health check (`pg_isready`).
2. **migrate** — one-shot container that runs `pnpm --filter @workspace/db run push` once `db` is healthy, then exits.
3. **api** — the built Express server, waits for `migrate` to complete successfully, exposes `5000:5000`, and is health-checked against `/api/healthz`.
4. **web** — nginx serving the built SPA on `3000:80`, proxying `/api/` to the `api` service and falling back to `index.html` for client-side routes.

## API Documentation

- Interactive Swagger UI is served by the running API server at `/api/docs` (reads `lib/api-spec/openapi.yaml` at startup).
- See [API.md](./API.md) in this repository for a static reference of every endpoint.

## Demo Credentials

No seeded demo accounts are described in the implementation report. Create accounts via `POST /api/auth/register`, selecting `role: "seller"` to obtain seller privileges (buyer is the default). Admin accounts cannot be self-assigned at registration and must be promoted by an existing admin via `PATCH /api/admin/users/:id/role`.

*(Placeholder — populate with actual seeded credentials if/when a seed script is added.)*

## Project Screenshots

*(Placeholder — add screenshots of the home page, auction detail/live bidding view, sell wizard, and admin dashboard.)*

## Future Improvements

- Enforce `reservePrice` so bids below the seller's reserve do not win the auction.
- Add an ownership check to `PATCH /api/auctions/:id` (currently any authenticated user can modify any auction).
- Introduce refresh tokens or sliding session expiration to avoid hard 7-day logouts.
- Replace in-memory bid-count aggregation on `GET /api/auctions` with a single SQL aggregate query to remove the current N+1-style pattern.
- Adopt Zod-based request validation in route handlers (generated schemas already exist under `@workspace/api-zod` but are not currently wired into most routes).
- Personal Socket.IO rooms per user for direct notifications (e.g., a "you won" toast) — proposed but not yet implemented.

## Contributors

**Yuvraj Singh** — B.Tech, Computer Science and Engineering, Vellore Institute of Technology, Chennai
Email: ysbhati1925@gmail.com

## License

*(Placeholder — no license file was described in the implementation report. Add a `LICENSE` file and reference it here, e.g. MIT.)*
