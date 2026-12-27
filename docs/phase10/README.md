# Krikbuzz Live

A mobile-first cricket match centre for three simulated streams. Full setup for an existing project is in [Phase 10](../../PHASE10.md). For a fresh checkout install Node 24 and dependencies with npm ci. Set DATABASE_URL to a dedicated PostgreSQL database and use npm run db:migrate, then npm start. If DATABASE_URL_UNPOOLED is set, point it at the same database and branch. Set GEMINI_API_KEY on the server for provider-backed features. See PHASE7.md for budget settings. Without credentials local fallbacks have limited language coverage.

## Architecture

```mermaid
flowchart TD
  Fan[Browser or installed PWA] -->|HTTPS| V[Vercel static frontend]
  V -->|API rewrites| A[Render Node API]
  Fan <-->|Direct secure WebSocket| A
  Sim[Simulator on leader] -->|Transaction| DB[(Neon PostgreSQL)]
  Sim -->|After commit| A
  A <--> DB
  A <-->|Optional pub/sub| R[Redis]
  R <--> F[Optional follower]
  F <--> DB
  A <-->|Budgeted requests| G[Gemini]
  A -->|Wicket alert| P[Web Push]
```

## Data model

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : owns
  USERS ||--o{ PICKS : predicts
  USERS ||--o{ CHAT : posts
  SERIES ||--o{ MATCHES : groups
  MATCHES ||--o{ INNINGS : contains
  INNINGS ||--o{ BALLS : records
  INNINGS ||--o{ PICKS : scores
  INNINGS ||--o| SUMMARIES : summarizes
  MATCHES ||--o| MATCH_ARCHIVES : archives
  TEAMS ||--o{ PLAYERS : fields
```

The public stream ID survives match restarts. A fixture ID identifies one match. An innings ID identifies a batting innings. Each stream has its own increasing sequence. Wides and no-balls advance the sequence and add runs without advancing the legal ball count. Archived matches retain compressed delivery data for replay. See migrations for the exact schema.

## API reference

Use JSON bodies and Authorization with Bearer followed by the session token on protected routes. M represents /api/matches/demo. Replace demo with odi-live or test-live for another stream.

| Method and route                                      | Access and purpose                                                   |
| ----------------------------------------------------- | -------------------------------------------------------------------- |
| GET /api/health and /api/ready                        | Process health and database readiness                                |
| POST /api/auth/signup                                 | email, password, name. Returns token and user                        |
| POST /api/auth/login                                  | email, password. Returns token and user                              |
| POST /api/logout                                      | Signed in. Revokes the token                                         |
| GET /api/matches and GET M                            | Stream list and current snapshot                                     |
| GET M/balls?since=42                                  | All stored deliveries after 42, in order                             |
| GET M/analytics?matchId=1                             | Compact fixture data for scorecards and graphs                       |
| POST M/predictions                                    | Signed in. Send numeric innings ID, over and bucket 0-5, 6-10 or 11+ |
| GET M/picks                                           | Signed-in user's recent predictions                                  |
| GET M/leaderboard                                     | Public standings                                                     |
| GET M/chat and POST M/chat                            | Public messages and authenticated posting with text                  |
| POST M/ask                                            | Signed in. Send question and read answer                             |
| POST M/push                                           | Signed in. Browser subscription including endpoint and keys          |
| POST M/simulate                                       | Admin only. Generates one delivery                                   |
| GET /api/history/matches?page=1&limit=10              | Completed fixtures, optional team, date and result filters           |
| GET /api/history/matches/1/scorecard                  | Completed match details                                              |
| GET /api/admin/ai/usage and /api/admin/database/stats | Admin monitoring                                                     |

Predictions lock when an over starts. One pick per fan per innings and over. Correct earns 10, adjacent earns 3 and otherwise 0. Expect HTTP 401 for expired sessions, 403 for denied access, 409 for duplicate or locked picks, 422 for rejected chat and 429 for throttling.

## Reconnect walkthrough

```mermaid
sequenceDiagram
  participant C as Fan
  participant H as WebSocket hub
  participant D as PostgreSQL
  C->>H: /ws?matchId=demo&since=41
  H->>D: Read missing deliveries in order
  D-->>H: 42 and 43
  Note over H: Record newer sequence numbers during replay
  H-->>C: ball 42
  H-->>C: ball 43
  H-->>C: ball 44
  Note over C: Ignore duplicates and reconnect on gaps
```

The hub reconciles its latest sequence with the database periodically. Commentary can arrive later and is attached by sequence. Chat, standings and highlights use separate events. The live check measures delivery timestamps, not the time until pixels appear.

## Demonstration and interview guide

1. Open two tabs and show the same stream. Explain that the server writes each ball before broadcasting. Switch streams to show independent scores.
2. Place a pick before an over and watch the leaderboard after it ends. Show simultaneous chat and an Ask response.
3. Ask about boundaries and compare with the batting table. Explain that supported stats come from stored records. For unfamiliar wording Gemini can select a supported intent and code calculates the numbers. Incorrect intent classification remains possible. Unsupported questions should return an unavailable answer.
4. Open Scorecard, disconnect briefly, reload offline and reconnect. Show the live test output for exact sequence ordering.
5. Explain scaling. At 100,000 fans the likely bottlenecks include socket memory, outbound bandwidth and mass reconnects. Measure event-loop lag, queue sizes and network throughput. Partition sockets across replicas, publish once through Redis, keep a single simulator leader and throttle replay. Redis carries events while PostgreSQL preserves missed deliveries. The 100,000-user capacity is unverified.
