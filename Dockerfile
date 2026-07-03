###############################################################################
# Stage 1 – Build
###############################################################################
FROM node:24-alpine AS builder

# Enable corepack for pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Copy workspace manifests and lockfile first (better Docker layer caching)
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY tsconfig.json tsconfig.base.json ./

# Copy all package.json files so pnpm can resolve the workspace graph
COPY scripts/package.json ./scripts/
COPY lib/db/package.json ./lib/db/
COPY lib/api-spec/package.json ./lib/api-spec/
COPY lib/api-zod/package.json ./lib/api-zod/
COPY lib/api-client-react/package.json ./lib/api-client-react/
COPY artifacts/api-server/package.json ./artifacts/api-server/
COPY artifacts/bike-auction/package.json ./artifacts/bike-auction/

RUN pnpm install --frozen-lockfile

# Copy all source
COPY . .

# Build the API server
RUN pnpm --filter @workspace/api-server run build

###############################################################################
# Stage 2 – Production image
###############################################################################
FROM node:24-alpine AS runner

RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

ENV NODE_ENV=production

# Copy workspace manifests
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY tsconfig.json tsconfig.base.json ./
COPY scripts/package.json ./scripts/
COPY lib/db/package.json ./lib/db/
COPY lib/api-spec/package.json ./lib/api-spec/
COPY lib/api-zod/package.json ./lib/api-zod/
COPY lib/api-client-react/package.json ./lib/api-client-react/
COPY artifacts/api-server/package.json ./artifacts/api-server/
COPY artifacts/bike-auction/package.json ./artifacts/bike-auction/

RUN pnpm install --frozen-lockfile --prod

# Copy built API server
COPY --from=builder /app/artifacts/api-server/dist ./artifacts/api-server/dist

# Copy OpenAPI spec (needed at runtime for Swagger UI)
COPY lib/api-spec/openapi.yaml ./lib/api-spec/openapi.yaml

EXPOSE 5000

CMD ["node", "--enable-source-maps", "artifacts/api-server/dist/index.mjs"]
