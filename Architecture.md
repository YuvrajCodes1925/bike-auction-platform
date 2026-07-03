# Architecture

## System Overview

Velocity Auctions is a pnpm-workspace monorepo consisting of two deployable artifacts and four shared libraries, all written in TypeScript.

- **Frontend artifact** — `@workspace/bike-auction`, a Vite-built React 19 SPA served as static files. Talks to the backend exclusively via REST and WebSocket.
- **Backend artifact** — `@workspace/api-server`, a single Express 5 process that also hosts the Socket.IO server and a background auction-lifecycle loop, all attached to one `http.Server` instance.
- **Shared libraries** — `@workspace/db` (Drizzle schema + connection pool), `@workspace/api-spec` (OpenAPI contract + Orval config), `@workspace/api-client-react` (generated hooks + fetch adapter), `@workspace/api-zod` (generated Zod schemas).

## Architecture Style

The system follows a **contract-first, monolith-per-artifact** style:

- The backend is a single-process monolith (not microservices) — one Express app, one Socket.IO server, one lifecycle loop, sharing one `http.Server`.
- The API contract (OpenAPI YAML) is the single source of truth; both the frontend client and backend Zod validators are code-generated from it, preventing drift.
- Real-time state propagation is layered on top of REST: Socket.IO events are used as an invalidation/notification signal, while REST + PostgreSQL remains the durable source of truth.

```mermaid
graph TB
    subgraph "Client"
        SPA[React SPA<br/>bike-auction]
    end

    subgraph "Reverse Proxy"
        Proxy[nginx / Replit path router<br/>'/' -> frontend, '/api' -> backend]
    end

    subgraph "Backend Process (single Node.js process)"
        Express[Express 5 App]
        Socket[Socket.IO Server]
        Lifecycle[Auction Lifecycle Loop<br/>setInterval 30s]
        HTTP[Shared http.Server]
    end

    DB[(PostgreSQL 16)]

    SPA -- REST --> Proxy
    SPA -- WebSocket --> Proxy
    Proxy --> HTTP
    HTTP --> Express
    HTTP --> Socket
    Express --> DB
    Lifecycle --> DB
    Lifecycle -. emits events .-> Socket
    Express -. emits events .-> Socket
```

## Frontend Architecture

- **Runtime:** React 19 + Vite 5, built as a static SPA — no server-side rendering.
- **Routing:** `wouter`, a minimal hook-based router. `base` is set from `import.meta.env.BASE_URL` to support path-prefixed mounting behind the reverse proxy.
- **Provider tree:** `QueryClientProvider` (TanStack Query v5, `retry: 1`, `staleTime: 30_000`) → `TooltipProvider` (Radix UI) → `WouterRouter` → `Layout` → route `Switch`.
- **Data fetching:** Exclusively through Orval-generated TanStack Query hooks in `@workspace/api-client-react`. No hand-written `fetch` calls exist in the frontend.
- **Auth bootstrapping:** `App.tsx` imports `@/lib/auth` for its side effect, which calls `setAuthTokenGetter(() => getToken())` on module load. From that point every generated hook automatically attaches `Authorization: Bearer <token>` if a token is present in `localStorage`.
- **UI system:** shadcn/ui (Radix primitives + Tailwind CSS v4), components copied locally into `src/components/ui/` for full customization. Visual identity: black-on-white with rose-600 (`#e11d48`) accent, all-caps/tight-tracking/heavy-weight typography.

```mermaid
graph TD
    A[main.tsx] --> B[App.tsx]
    B --> C[QueryClientProvider]
    C --> D[TooltipProvider]
    D --> E[WouterRouter]
    E --> F[Layout - header/footer shell]
    F --> G[Switch: route pages]
    G --> H["/ home"]
    G --> I["/auctions, /auctions/:id"]
    G --> J["/bikes, /bikes/:id"]
    G --> K["/dashboard"]
    G --> L["/admin"]
    G --> M["/sell"]
    G --> N["/login, /register, /profile"]
```

## Backend Architecture

- **Runtime:** Express 5 on Node.js 24, ESM (`"type": "module"`), bundled by esbuild into a single `dist/index.mjs`.
- **Process bootstrap (`index.ts`):** validates `PORT`, creates one `http.Server` from the Express app, calls `initSocket(server)`, calls `startAuctionLifecycle(getIO, 30_000)`, then `server.listen(port)`. `SIGTERM`/`SIGINT` trigger `server.close()` for graceful shutdown.
- **Middleware stack (fixed order):** `helmet()` → `cors()` → `pinoHttp()` → `express.json`/`urlencoded` (1MB limit) → global rate limiter (200/15min) → auth-specific rate limiter (20/15min on login/register) → Swagger UI at `/api/docs` → `/api` router → 404 handler → global error handler.
- **Route modules:** `auth.ts`, `bikes.ts`, `auctions.ts`, `bids.ts`, `admin.ts`, `health.ts`, each mounted under `/api`.
- **Auth middleware:** `requireAuth` (JWT verification, attaches `req.user`), `requireRole(...roles)` (403 if role not permitted).

```mermaid
graph LR
    Req[Incoming Request] --> Helmet[helmet]
    Helmet --> Cors[cors]
    Cors --> PinoHttp[pinoHttp logging]
    PinoHttp --> BodyParse[express.json / urlencoded]
    BodyParse --> RateLimit[global rate limiter 200/15min]
    RateLimit --> AuthRate[auth rate limiter 20/15min<br/>on /auth/login, /auth/register]
    AuthRate --> Swagger[/api/docs Swagger UI]
    Swagger --> Router["/api router"]
    Router --> Handler[Route handler:<br/>requireAuth -> requireRole -> logic]
    Handler --> NotFound[404 handler]
    NotFound --> ErrorHandler[Global error handler]
```

## Database Architecture

PostgreSQL 16, accessed through Drizzle ORM (`@workspace/db`). Connection pool via `pg.Pool` with a single `connectionString: DATABASE_URL`; the module throws at import time if `DATABASE_URL` is unset. Four tables: `users`, `bikes`, `auctions`, `bids`. All numeric currency columns use `numeric(12,2)` and are `parseFloat()`'d before being returned as JSON (Postgres/node-postgres returns numerics as strings). See [DatabaseDesign.md](./DatabaseDesign.md) for full column-level detail.

```mermaid
erDiagram
    USERS ||--o{ BIKES : "sells"
    USERS ||--o{ BIDS : "places"
    USERS ||--o{ AUCTIONS : "wins (optional)"
    BIKES ||--o{ AUCTIONS : "is auctioned in"
    AUCTIONS ||--o{ BIDS : "receives"

    USERS {
        serial id PK
        text name
        text email UK
        text password_hash
        enum role
        timestamptz created_at
        timestamptz updated_at
    }
    BIKES {
        serial id PK
        text title
        text brand
        text model
        integer year
        enum condition
        text description
        text image_url
        enum status
        integer seller_id FK
        timestamptz created_at
        timestamptz updated_at
    }
    AUCTIONS {
        serial id PK
        integer bike_id FK
        numeric starting_price
        numeric current_price
        numeric reserve_price
        enum status
        integer winner_id FK
        timestamptz start_time
        timestamptz end_time
        timestamptz created_at
        timestamptz updated_at
    }
    BIDS {
        serial id PK
        integer auction_id FK
        integer bidder_id FK
        numeric amount
        timestamptz created_at
    }
```

## Authentication Flow

JWT-based (HS256), signed with `SESSION_SECRET` (falls back to an insecure development default if unset). Payload: `{ userId, role }`. Expiry: 7 days, no refresh token mechanism.

```mermaid
sequenceDiagram
    participant C as Client
    participant API as Express API
    participant DB as PostgreSQL

    C->>API: POST /api/auth/register {name,email,password,role?}
    API->>DB: SELECT ... WHERE email = ? (duplicate check)
    API->>API: bcrypt.hash(password, 10)
    API->>DB: INSERT INTO users ...
    API->>API: signToken({userId, role})
    API-->>C: 201 {token, user}
    C->>C: store token + user in localStorage

    Note over C,API: Subsequent requests
    C->>API: GET /api/... (Authorization: Bearer token)
    API->>API: requireAuth: verifyToken(token)
    API->>API: requireRole(...roles) check
    API-->>C: 200 / 401 / 403
```

## Authorization Flow

Three roles — `buyer` (default), `seller` (self-selectable at registration), `admin` (not self-assignable, only granted via `PATCH /admin/users/:id/role`). Enforced at two layers:

- **API layer (authoritative):** `requireAuth` + `requireRole(...roles)` middleware on protected routes. Ownership checks (e.g., a seller may only modify their own bikes/auctions) are performed inside individual route handlers by comparing `req.user.userId` against the resource's owner column, with an admin bypass.
- **Frontend layer (defense in depth only):** conditional rendering based on `user.role` — e.g., the `/admin` page redirects non-admins, the `/sell` page shows an access-denied screen to non-sellers, and the nav bar hides links the user cannot use.

| Role | Can Bid | Can List Bikes | Can Create Auctions | Can Close Own Auctions | Admin Tools |
|---|---|---|---|---|---|
| Buyer | Yes | No | No | No | No |
| Seller | No | Yes | Yes (own bikes) | Yes | No |
| Admin | No (not a buyer role) | Yes | Yes (any bike) | Yes (any auction) | Yes |

> **Note:** `PATCH /api/auctions/:id` currently has **no ownership check** — any authenticated user, regardless of role, can update any auction's fields. This is a known gap, not a designed capability.

## Auction Lifecycle

```mermaid
stateDiagram-v2
    [*] --> upcoming: startTime > now
    [*] --> active: startTime <= now
    upcoming --> active: lifecycle loop activates<br/>(startTime <= now)
    active --> closed: endTime elapsed (automatic,<br/>30s loop) OR manual close<br/>(seller/admin)
    closed --> [*]
```

- **Creation:** `POST /auctions` computes initial status by comparing `startTime` to `now`.
- **Activation:** `activatePendingAuctions()` runs every 30 seconds, promotes `upcoming` → `active` when `startTime <= now`, emits `auction:started`.
- **Closing:** `closeExpiredAuctions()` runs every 30 seconds and calls the shared `closeAuction()` function for any `active` auction whose `endTime` has passed. The same function is invoked by the manual `POST /auctions/:id/close` route, guaranteeing identical close semantics for automatic and manual closes.
- **Winner selection:** highest bid by `ORDER BY amount DESC, createdAt DESC LIMIT 1` (amount first, later timestamp as tiebreaker).
- **Reserve price is not enforced** — it is stored and displayed but does not block a winner selection or bid acceptance below that threshold.

## Socket.IO Real-Time Flow

Socket.IO attaches to the same `http.Server` as Express, using path `/api/socket.io` (matches proxy path-based routing) and CORS `origin: "*"`. Transports: `["websocket", "polling"]`.

```mermaid
sequenceDiagram
    participant C1 as Client A (viewing auction 3)
    participant C2 as Client B (bidder)
    participant S as Socket.IO Server
    participant API as Express Route

    C1->>S: connect (path=/api/socket.io)
    C1->>S: emit join:auction (3)
    S->>S: socket.join("auction:3")

    C2->>API: POST /api/auctions/3/bids {amount:800}
    API->>API: validate auth, role, status, endTime, amount
    API->>API: insert bid, update currentPrice
    API->>S: getIO().to("auction:3").emit("bid:new", payload)
    S-->>C1: bid:new event
    C1->>C1: update liveBids/livePrice state,<br/>invalidate TanStack Query cache

    Note over S: Every 30s, lifecycle loop checks endTime
    S-->>C1: auction:closed event (when expired)
    C1->>C1: emit leave:auction on unmount, disconnect()
```

| Event | Direction | Payload | Emitted By |
|---|---|---|---|
| `join:auction` | client → server | `auctionId: number` | `auction-detail.tsx` on mount |
| `leave:auction` | client → server | `auctionId: number` | `auction-detail.tsx` on unmount |
| `bid:new` | server → room | bid object | `bids.ts` route, after successful insert |
| `auction:closed` | server → room | `{auctionId, status, winnerId, winnerName, finalPrice}` | `closeAuction()` in lifecycle manager |
| `auction:started` | server → room | `{auctionId, status}` | `activatePendingAuctions()` |

Each auction has its own isolated room (`auction:{id}`), so multiple simultaneous auctions do not cross-emit to unrelated clients. The `tryEmit` helper wraps lifecycle emissions in try/catch so the loop still functions in test environments where Socket.IO is not initialized.

## Component Interaction

```mermaid
graph TB
    subgraph Frontend
        Pages --> Hooks[Generated TanStack Query Hooks]
        Pages --> SocketClient[Socket.IO Client]
        Hooks --> Fetch[custom-fetch.ts adapter]
    end

    subgraph Backend
        Fetch -->|REST + Bearer token| Router[Express Router]
        SocketClient -->|WebSocket| SocketServer[Socket.IO Server]
        Router --> Middlewares[requireAuth / requireRole]
        Middlewares --> RouteHandlers[Route Handlers]
        RouteHandlers --> Drizzle[Drizzle ORM]
        RouteHandlers -->|emit| SocketServer
        Lifecycle[Lifecycle Loop] --> Drizzle
        Lifecycle -->|emit| SocketServer
    end

    Drizzle --> Postgres[(PostgreSQL)]
```

## Scalability Considerations

As implemented, the system is a **single-process** design:

- Socket.IO state (`io` singleton) and the auction lifecycle `setInterval` both live in one process's memory. Running multiple API server replicas would require a Socket.IO adapter (e.g., Redis) for cross-instance room broadcast, and would need the lifecycle loop to be coordinated (e.g., leader election or moved to a dedicated worker) to avoid duplicate closes across replicas — neither is implemented.
- `GET /api/auctions` computes bid counts by pulling the entire `bids` table into memory and aggregating in JavaScript, rather than a single SQL `GROUP BY`. This is a known N+1-style bottleneck at scale.
- The database connection uses a single `pg.Pool`; no read replica or connection pooling proxy (e.g., PgBouncer) is described.
- Each auction's real-time traffic is isolated to its own Socket.IO room, which limits fan-out cost per auction as the number of concurrent auctions grows.

## Security Considerations

See [Assumptions.md](./Assumptions.md) and [Tradeoffs.md](./Tradeoffs.md) for further discussion. Summary of implemented controls:

- Helmet security headers (CSP and COEP disabled specifically to allow Swagger UI).
- CORS restricted via `ALLOWED_ORIGINS` in production; open in development.
- Two-tier rate limiting (200/15min global, 20/15min on auth endpoints).
- bcrypt password hashing, 10 salt rounds.
- JWT auth with role-based middleware; role changes require an existing admin.
- Sensitive headers (`Authorization`, `Cookie`, `Set-Cookie`) redacted from logs.
- **Gaps:** no refresh tokens; `SESSION_SECRET` has an insecure default fallback; `PATCH /auctions/:id` lacks an ownership check; most request validation is manual (generated Zod schemas exist but are largely unused at runtime).

## Logging

Pino is the sole logger. Configured via `LOG_LEVEL` (default `info`). `pino-pretty` colorized output in non-production environments; raw JSON in production. `pino-http` middleware logs every request (`method`, path-only `url`, `statusCode`) and auto-redacts `Authorization`, `Cookie`, and `Set-Cookie`. Route handlers use `req.log`; background code (e.g., the lifecycle manager) imports the singleton logger directly.

## Monitoring

- `GET /api/healthz` pings the database (`SELECT 1`), measures latency, and reports process uptime — returns `200` when healthy, `503` when the database is unreachable.
- No external APM, metrics exporter, or distributed tracing integration is described in the implementation report.
- Docker Compose wires this health check into the `api` service's container health check (`wget` against `/api/healthz`).

## Deployment Architecture

Two supported modes — see [Deployment.md](./Deployment.md) for full instructions.

```mermaid
graph TB
    subgraph "Docker Compose Deployment"
        DB[(db: Postgres 16 Alpine)]
        Migrate[migrate: one-shot schema push]
        API[api: Express + Socket.IO<br/>port 5000]
        Web[web: nginx + built SPA<br/>port 3000]

        DB -->|healthy| Migrate
        Migrate -->|completed| API
        Web -->|proxies /api/| API
    end
```

- **Replit:** two artifacts registered independently — `api-server` mounted at `/api`, `bike-auction` mounted at `/`. Replit's reverse proxy path-routes requests to the correct artifact.
- **Docker Compose:** four services (`db`, `migrate`, `api`, `web`) with explicit health-check-gated startup ordering; nginx in the `web` container proxies `/api/` to the `api` container and serves the SPA with `try_files` fallback for client-side routes.
