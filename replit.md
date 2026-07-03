# Velocity Auctions

A production-ready bike auction platform where buyers bid in real-time on premium cycling gear listed by verified sellers, with live Socket.IO updates and an admin dashboard.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm --filter @workspace/bike-auction run dev` — run the frontend (Vite, port 22856)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string, `SESSION_SECRET` — JWT signing secret

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 + Socket.IO (WebSocket path: `/api/socket.io`)
- DB: PostgreSQL + Drizzle ORM
- Auth: JWT (jsonwebtoken + bcrypt), role-based (admin / seller / buyer)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec at `lib/api-spec/`)
- Frontend: React + Vite + Wouter + TanStack Query + Tailwind + shadcn/ui
- Build: esbuild (CJS bundle for API server)

## Where things live

- `lib/db/src/schema/` — Drizzle DB schema (source of truth): `users`, `bikes`, `auctions`, `bids`
- `lib/api-spec/openapi.yaml` — OpenAPI spec (source of truth for API contract)
- `lib/api-client-react/src/generated/` — Generated React Query hooks & Zod schemas (do not edit)
- `lib/api-client-react/src/custom-fetch.ts` — Auth token injection via `setAuthTokenGetter`
- `artifacts/api-server/src/` — Express server: routes, middlewares, Socket.IO
- `artifacts/bike-auction/src/pages/` — Frontend pages
- `artifacts/bike-auction/src/lib/auth.ts` — Token storage and auth getter setup

## Architecture decisions

- **Contract-first API**: OpenAPI spec → Orval codegen → typed hooks. Never manually write fetch calls on the frontend.
- **JWT in localStorage**: `setAuthTokenGetter` injects `Authorization: Bearer` on every API call via the custom fetch layer.
- **Socket.IO live bidding**: Frontend joins room `auction:{id}`, receives `bid:new` events. Path is `/api/socket.io`.
- **Role-based access**: Admin sees admin dashboard; sellers see sell/dashboard with their bikes; buyers see live auctions. Enforced both on API (JWT middleware) and UI.
- **Seed users**: All use password `password123`. Hashed with bcrypt rounds=10.

## Product

- **Home**: Hero with live auction count + real auction cards + bike grid
- **Auctions list**: Filter by active/upcoming/closed; live countdowns
- **Auction detail**: Full bid history, real-time Socket.IO updates, place-bid form for buyers
- **Bikes list/detail**: Browse all bikes, view active auction for each
- **Login / Register**: JWT auth stored in localStorage
- **Dashboard**: Role-aware — seller sees their bikes+auctions+earnings; buyer sees live auctions
- **Admin dashboard**: Stats overview, user management (role changes), auction table
- **Sell**: 2-step wizard — create bike listing → launch auction
- **Profile**: Name, role, join date, logout

## Seed data

| Email | Password | Role |
|---|---|---|
| admin@bikeauction.com | password123 | admin |
| seller@bikeauction.com | password123 | seller |
| buyer@bikeauction.com | password123 | buyer |
| alice@bikeauction.com | password123 | buyer |

## User preferences

_Populate as needed._

## Gotchas

- `socket.io-client` must be in `devDependencies` of `@workspace/bike-auction` (it's a Vite bundle artifact). It is already installed.
- `useGetMe` requires `queryKey: getGetMeQueryKey()` in its options object due to strict TanStack Query v5 types.
- Auth token getter is initialized by importing `@/lib/auth` in App.tsx — the side effect sets up `setAuthTokenGetter`.
- Do not run `pnpm run dev` at workspace root — use workflows or per-package `--filter`.
- Socket.IO joins room `auction:{id}` on connect; remember to emit `leave:auction` on cleanup.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
