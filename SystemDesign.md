# System Design

## Overall Design

Velocity Auctions is a monolithic-per-artifact system: one React SPA, one Express+Socket.IO backend process, one PostgreSQL database. Real-time bidding is layered on top of a conventional REST API — Socket.IO events act as low-latency notifications, while REST/PostgreSQL remains the durable source of truth. This design was chosen for simplicity and speed of delivery over a distributed/microservice approach, at the documented cost of limited horizontal scalability (see [Tradeoffs.md](./Tradeoffs.md)).

## Component Diagram

```mermaid
graph TB
    subgraph Client Layer
        SPA[React 19 SPA<br/>wouter + TanStack Query]
    end

    subgraph Edge
        Proxy[Reverse Proxy<br/>nginx / Replit router]
    end

    subgraph Backend Process
        direction TB
        ExpressApp[Express 5 App<br/>routes + middleware]
        SocketIO[Socket.IO Server<br/>path=/api/socket.io]
        Lifecycle[Auction Lifecycle Loop<br/>30s interval]
    end

    Drizzle[Drizzle ORM]
    PG[(PostgreSQL 16)]

    SPA -->|REST via generated hooks| Proxy
    SPA <-->|WebSocket / polling| Proxy
    Proxy --> ExpressApp
    Proxy --> SocketIO
    ExpressApp --> Drizzle
    Lifecycle --> Drizzle
    Drizzle --> PG
    ExpressApp -.emit.-> SocketIO
    Lifecycle -.emit.-> SocketIO
    SocketIO -.push.-> SPA
```

## Data Flow

```mermaid
graph LR
    A[User Action in UI] --> B[Orval-generated TanStack Query hook]
    B --> C[custom-fetch.ts adapter<br/>injects Authorization header]
    C --> D[Express route handler]
    D --> E[requireAuth / requireRole]
    E --> F[Business logic + Drizzle query]
    F --> G[(PostgreSQL)]
    F --> H{Real-time relevant?}
    H -->|yes| I[Socket.IO emit to auction:{id} room]
    H -->|no| J[JSON response]
    I --> J
    J --> K[TanStack Query cache update]
    I --> L[Connected clients in room]
    L --> M[Local state update + cache invalidation]
```

## Auction Workflow

```mermaid
flowchart TD
    Start([Seller starts sell wizard]) --> Step1[Step 1: POST /bikes<br/>creates bike record]
    Step1 --> Step2[Step 2: POST /auctions<br/>bikeId, startingPrice,<br/>reservePrice?, startTime, endTime]
    Step2 --> StatusCheck{startTime <= now?}
    StatusCheck -->|yes| Active[status = active<br/>bike.status = in_auction]
    StatusCheck -->|no| Upcoming[status = upcoming<br/>bike.status = in_auction]
    Upcoming --> Loop30[30s lifecycle loop:<br/>activatePendingAuctions]
    Loop30 -->|startTime elapsed| Active
    Active --> Bidding[Buyers place bids via<br/>POST /auctions/:id/bids]
    Bidding --> EndCheck{endTime elapsed?<br/>checked every 30s, or<br/>manual close call}
    EndCheck -->|no| Bidding
    EndCheck -->|yes| CloseFn[closeAuction shared function]
    CloseFn --> Winner{Any bids?}
    Winner -->|yes| SetWinner[winnerId = top bid<br/>ORDER BY amount DESC,<br/>createdAt DESC<br/>bike.status = sold]
    Winner -->|no| NoWinner[winnerId = null<br/>bike.status = available]
    SetWinner --> Closed([status = closed])
    NoWinner --> Closed
    Closed --> Emit[emit auction:closed<br/>to Socket.IO room]
```

## Authentication Workflow

```mermaid
sequenceDiagram
    participant U as User
    participant SPA as React SPA
    participant API as Express API
    participant DB as PostgreSQL

    U->>SPA: Submit login form
    SPA->>API: POST /api/auth/login {email, password}
    API->>DB: SELECT * FROM users WHERE email = ? LIMIT 1
    alt user found
        API->>API: bcrypt.compare(password, hash)
        alt password matches
            API->>API: signToken({userId, role}) — 7d expiry
            API-->>SPA: 200 {token, user}
            SPA->>SPA: setToken(), setUser() in localStorage
            SPA->>U: Redirect to /dashboard
        else password mismatch
            API-->>SPA: 401 {error: "Invalid credentials"}
        end
    else user not found
        API-->>SPA: 401 {error: "Invalid credentials"}
    end
```

## Socket Workflow

```mermaid
sequenceDiagram
    participant U as User (browser tab)
    participant SPA as auction-detail.tsx
    participant SIO as Socket.IO Server

    U->>SPA: Navigate to /auctions/3
    SPA->>SIO: connect (path=/api/socket.io, transports=[websocket,polling])
    SIO-->>SPA: connect ack
    SPA->>SIO: emit join:auction (3)
    SIO->>SIO: socket.join("auction:3")

    par Real-time updates
        SIO-->>SPA: bid:new {id, auctionId, bidderName, amount, createdAt}
        SPA->>SPA: prepend to liveBids (cap 20), update livePrice
        SPA->>SPA: queryClient.invalidateQueries(getGetAuctionQueryKey(3))
    and
        SIO-->>SPA: auction:closed {winnerId, winnerName, finalPrice}
        SPA->>SPA: render winner panel
    end

    U->>SPA: Navigate away
    SPA->>SIO: emit leave:auction (3)
    SPA->>SIO: socket.disconnect()
```

## Deployment Workflow

```mermaid
flowchart TD
    subgraph "CI/Build"
        A[esbuild bundles backend<br/>-> dist/index.mjs] 
        B[Vite builds frontend<br/>-> dist/public]
    end

    subgraph "Docker Compose Startup Order"
        DB[db: Postgres 16 starts] --> DBHealthy{pg_isready?}
        DBHealthy -->|healthy| Migrate[migrate: drizzle-kit push]
        Migrate --> MigrateDone{exit 0?}
        MigrateDone -->|success| API[api: node dist/index.mjs]
        API --> APIHealth{/api/healthz == 200?}
        APIHealth -->|healthy| Web[web: nginx serves SPA,<br/>proxies /api/ -> api:5000]
    end

    A --> API
    B --> Web
```

## Sequence Diagram: Full Bid Placement (End-to-End)

```mermaid
sequenceDiagram
    participant B as Buyer Browser
    participant SPA as React SPA
    participant API as Express Route
    participant MW as requireAuth/requireRole
    participant DB as PostgreSQL
    participant SIO as Socket.IO
    participant Others as Other Connected Clients

    B->>SPA: Enter bid amount, click "Place Bid"
    SPA->>API: POST /api/auctions/3/bids {amount: 800}<br/>Authorization: Bearer <token>
    API->>MW: requireAuth -> verifyToken
    MW->>MW: requireRole("buyer","admin")
    MW->>API: req.user attached
    API->>DB: SELECT * FROM auctions WHERE id=3
    API->>API: check status=="active", now<=endTime, amount>currentPrice
    API->>DB: INSERT INTO bids (...)
    API->>DB: UPDATE auctions SET current_price='800.00' WHERE id=3
    API->>DB: SELECT name FROM users WHERE id=bidderId
    API->>SIO: io.to("auction:3").emit("bid:new", payload)
    SIO-->>Others: bid:new
    API-->>SPA: 201 {id, auctionId, bidderName, amount, createdAt}
    SPA->>SPA: update local state (own client)
    Others->>Others: update liveBids/livePrice, invalidate query cache
```
