---
name: Bike Auction Platform quirks
description: Non-obvious decisions and sharp edges for the Velocity Auctions project
---

## Auth token injection
`setAuthTokenGetter` is called as a side effect in `artifacts/bike-auction/src/lib/auth.ts`. App.tsx imports `"@/lib/auth"` to trigger this. Without the import the custom-fetch layer never gets a token getter and all authenticated requests fail silently with 401.

**Why:** The Orval-generated fetch wrapper uses a module-level `_authTokenGetter` variable. It must be set before any API calls are made.

## useGetMe queryKey requirement
TanStack Query v5 (used here) requires `queryKey` in every `useQuery` options object. `useGetMe({ query: { retry: false } })` fails typecheck — must be `useGetMe({ query: { retry: false, queryKey: getGetMeQueryKey() } })`.

**Why:** The generated hook type is strict about queryKey presence.

## Socket.IO path
Frontend must connect with `{ path: "/api/socket.io" }`. Rooms are `auction:{id}`. Always emit `leave:auction` on component unmount cleanup.

## User passwords
All seed users use `password123`. The bcrypt hash stored is `$2b$10$9gREHDcYbgU1FOXAeeRc4eRfM0I2tjkzl6yH0VagweGPBu9z5KrNa`.

## socket.io-client in Vite app
Must be in `devDependencies` of `@workspace/bike-auction` (Vite bundles it). It ships its own TypeScript types — no `@types/socket.io-client` needed.

## Role type in admin
`useUpdateUserRole` expects `UserRoleUpdateRole` enum, not `string`. Import it from `@workspace/api-client-react` and cast: `role as UserRoleUpdateRole`.
