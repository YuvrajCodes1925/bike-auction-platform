# Deployment Guide

## Prerequisites

- Node.js 24
- pnpm (via `corepack enable`)
- PostgreSQL 16 (local instance, or use the provided Docker Compose `db` service)
- Docker and Docker Compose (only required for the containerized deployment path)

## Environment Setup

Set the following environment variables before running any service. See [README.md](./README.md#environment-variables) for the full table.

```bash
export DATABASE_URL="postgresql://<user>:<password>@<host>:5432/<database>"
export PORT=5000
export SESSION_SECRET="<long-random-string>"   # do not rely on the dev fallback in production
export BASE_PATH="/"                            # or a path prefix, e.g. /bike-auction
export ALLOWED_ORIGINS="https://your-frontend-domain.com"
export LOG_LEVEL=info
```

`DATABASE_URL` and `PORT` are hard requirements — both the API server and the Vite dev server throw at startup if unset. `SESSION_SECRET` has an insecure hardcoded development fallback (`"bike-auction-secret-dev"`) and **must** be explicitly set in any non-development environment.

## Database Setup

1. Ensure a reachable PostgreSQL 16 instance and that `DATABASE_URL` points to it.
2. From the workspace root, push the Drizzle schema (defined in `lib/db/src/schema/`) directly to the database:
   ```bash
   pnpm --filter @workspace/db run push
   ```
   This uses `drizzle-kit push` against the `postgresql` dialect as configured in `lib/db/drizzle.config.ts`. It creates the `user_role`, `bike_condition`, `bike_status`, and `auction_status` enums along with the `users`, `bikes`, `auctions`, and `bids` tables.
3. No seed script is described in the implementation report — demo data must be created manually via the registration and bike/auction creation endpoints.

## Running Backend

```bash
pnpm --filter @workspace/api-server run dev
```

This executes `NODE_ENV=development && pnpm run build && pnpm run start`, which:

1. Bundles the backend with esbuild (`build.mjs`) into `dist/index.mjs` (ESM, with linked source maps, external native modules like `bcrypt`, `pg-native`, `sharp` excluded from the bundle).
2. Starts the process: validates `PORT`, creates the shared `http.Server`, attaches Socket.IO (`initSocket`), starts the 30-second auction lifecycle loop (`startAuctionLifecycle`), and begins listening.

For production, build once and run the compiled output directly:

```bash
pnpm --filter @workspace/api-server run build
node --enable-source-maps artifacts/api-server/dist/index.mjs
```

## Running Frontend

```bash
pnpm --filter @workspace/bike-auction run dev
```

Starts the Vite dev server bound to `0.0.0.0` with `strictPort: true` and `allowedHosts: true` (needed for the Replit preview iframe). Reads `PORT` and `BASE_PATH` from the environment; `BASE_PATH` becomes the Vite `base` config, controlling asset and router path prefixing.

For a production build:

```bash
pnpm --filter @workspace/bike-auction run build
```

Output is written to `dist/public`, and should be served as static files (nginx is used in the Docker Compose path).

## Running Docker

```bash
docker compose up --build
```

Services started, in dependency order:

| Service | Image / Build | Purpose | Port | Depends On |
|---|---|---|---|---|
| `db` | `postgres:16-alpine` | Database. `POSTGRES_USER=velocity`, `POSTGRES_PASSWORD=velocity_secret`, `POSTGRES_DB=velocity_auctions`. Healthcheck: `pg_isready`. Persists via named volume `pgdata`. | `5432:5432` | — |
| `migrate` | `Dockerfile` (builder stage) | Runs `pnpm --filter @workspace/db run push`, then exits. | — | `db` (healthy) |
| `api` | `Dockerfile` (runner stage) | Express + Socket.IO server. `NODE_ENV=production`, `PORT=5000`. Healthcheck: `wget` against `/api/healthz`. `restart: unless-stopped`. | `5000:5000` | `migrate` (completed successfully) |
| `web` | `Dockerfile.frontend` | nginx serving the built SPA, proxies `/api/` to `api:5000`. | `3000:80` | `api` |

Stop and remove containers:

```bash
docker compose down
```

Remove the persisted database volume as well (destructive):

```bash
docker compose down -v
```

## Production Deployment

Two deployment topologies are supported by the implementation:

1. **Replit** — the `api-server` artifact is registered with path `["/api"]`; the `bike-auction` artifact is registered at root path `"/"`. Replit's global reverse proxy path-routes requests: anything under `/api` goes to the backend container, everything else to the frontend. Each artifact runs its own workflow (`pnpm --filter @workspace/api-server run dev` and `pnpm --filter @workspace/bike-auction run dev` respectively), reading `PORT` and `BASE_PATH` from workflow-provided environment variables.

2. **Docker Compose / self-hosted** — as described above. In front of the `web` and `api` containers, place your own TLS-terminating reverse proxy or load balancer if deploying beyond a single host. Because Socket.IO state and the auction lifecycle loop live in a single process's memory, **do not** run multiple replicas of the `api` service without adding a Socket.IO adapter (e.g., Redis) and coordinating the lifecycle loop — this is not implemented and is called out as a scalability gap in [Architecture.md](./Architecture.md#scalability-considerations).

## Environment Variables

| Variable | Required | Default | Notes |
|---|---|---|---|
| `DATABASE_URL` | Yes | none — throws at import | PostgreSQL connection string |
| `PORT` | Yes | none — throws at startup | HTTP port for API server and Vite dev server |
| `SESSION_SECRET` | Strongly recommended | `"bike-auction-secret-dev"` | JWT HMAC signing secret; insecure default must be overridden in production |
| `BASE_PATH` | Yes (frontend) | none | Path prefix for the SPA |
| `ALLOWED_ORIGINS` | No | `true` (all origins) in dev | Comma-separated CORS allow-list |
| `LOG_LEVEL` | No | `info` | Pino log level |

In Docker Compose, `DATABASE_URL` for `migrate` and `api` is pre-wired to `postgresql://velocity:velocity_secret@db:5432/velocity_auctions`, and `SESSION_SECRET` defaults to the placeholder `change_me_in_production_use_a_long_random_string` — **replace this value before deploying to production.**

## Troubleshooting

| Symptom | Likely Cause | Resolution |
|---|---|---|
| Process exits immediately with a thrown error referencing `DATABASE_URL` | `DATABASE_URL` not set | Set the variable before starting the API server or running `db` package scripts |
| API server fails to bind / throws about `PORT` | `PORT` not set or non-numeric | Set `PORT` to a numeric value |
| `GET /api/healthz` returns `503` | Database unreachable, or `SELECT 1` failing | Check Postgres connectivity, container health (`docker compose ps`), and `DATABASE_URL` correctness |
| Frontend calls fail with 401 despite a valid login | `@/lib/auth` module-level `setAuthTokenGetter` side effect not triggered (e.g., due to import ordering changes) | Ensure `App.tsx` imports `@/lib/auth` before any authenticated API call is made |
| CORS errors in the browser console | `ALLOWED_ORIGINS` does not include the frontend's origin | Add the exact origin (scheme + host + port) to `ALLOWED_ORIGINS` |
| Real-time bid updates not arriving | Socket.IO path mismatch behind a proxy | Confirm the reverse proxy forwards `/api/socket.io` (both WebSocket upgrade and polling) to the API container, matching `path: "/api/socket.io"` on both client and server |
| `docker compose up` — `api` never becomes healthy | `migrate` failed or `db` health check never passed | Check `docker compose logs migrate` and `docker compose logs db` |
| 429 responses during testing/dev | Rate limiter thresholds (200/15min global, 20/15min on auth) hit during rapid iteration | Wait for the window to reset, or reduce test request volume |
| Swagger UI at `/api/docs` fails to load assets | CSP/COEP blocking inline scripts | This is why `contentSecurityPolicy` and `crossOriginEmbedderPolicy` are disabled in Helmet's config — verify that configuration has not been re-enabled |
