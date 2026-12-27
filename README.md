# Krikbuzz Live

[Open the match centre](https://krikbuzz-live-nine-xi.vercel.app) · [History](https://krikbuzz-live-nine-xi.vercel.app/history.html) · [Teams and players](https://krikbuzz-live-nine-xi.vercel.app/profiles.html)

Three **simulated** fixtures run continuously while the simulator process is running. Use `/?match=demo` for T20, `/?match=odi-live` for ODI or `/?match=test-live` for Test. No external cricket score provider is required. The history page includes replay, scorecards, highlights and comparisons. Open a player from the Teams page to filter results by format and opposition.

## Run locally

Use Node.js 24 or newer, npm and an empty PostgreSQL database or a Neon development branch. The database role must be allowed to create tables. The CI reference environment uses PostgreSQL 17 and Redis 7.

1. From the folder containing package.json run `npm ci`.
2. Create a private .env at that location. Read .env.example and .env.postgres.example as templates. Set DATABASE_URL to the development connection string. When using Neon, copy the pooled URL for the server and the direct URL for DATABASE_URL_UNPOOLED. Both must point at the same branch and database. Leave the latter unset if no separate direct URL is needed. Never put working credentials in the templates, browser files, Git commits or support ZIPs.
3. Run the commands below and open [localhost](http://localhost:5000). Existing installations already at schema version 4 need no new migration.

```sh
npm run build:static
npm run db:migrate
npm start
```

For local testing without a model provider, set AI_MODE=off. Sign up to submit predictions, ask questions and chat. To promote a registered test user, run `node --env-file=.env server.js promote fan@example.org` with that user's email in your development environment. Sign in again after promotion.

## How requests travel

- Vercel serves public/ including locally built icons, flags and fonts. vercel.json forwards /api requests to Render with caching disabled. The browser opens a separate secure WebSocket directly to Render.
- Render runs server.js with Express and ws. A simulator writes each delivery under a stream lock in PostgreSQL. A committed event can then be broadcast. Sequence numbers continue through match loops.
- PostgreSQL persists users, hashed sessions, deliveries, innings, results, picks, chat and fan activity. When enabled, completed archives are compressed with gzip and stored in the database. The archive reader reconstructs deliveries for replay and statistics.
- Optional Redis distributes updates to other backend instances. Use one simulator instance. Set FOLLOWER=1 on additional instances using the same database, Redis and channel. Sequence reconciliation catches missed broadcasts. Auth throttles are process-local.
- phase7/ai.mjs is the shared AI implementation. Local commentary is available immediately. Batched model calls run in the background. Known queries use recorded statistics. An AI-selected intent must be supported before the server renders a statistical answer. Unsupported questions return a refusal. Moderation also applies local checks. Full mode may reject requests while the provider is unavailable.
- The service worker caches the public shell, excluding APIs and requests with authorization. Saved scores may be stale while disconnected. The dashboard shares one socket with the floating scores. History and profiles stop their background socket while minimized.

## Configuration

| Variable                          | Meaning                                                                                                                                                                                                                                      |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PORT                              | HTTP and WebSocket port, default 5000. Use the platform-provided port on Render.                                                                                                                                                             |
| DATABASE_URL                      | Required runtime PostgreSQL URL.                                                                                                                                                                                                             |
| DATABASE_URL_UNPOOLED             | Optional direct URL used by database CLI commands in preference to DATABASE_URL.                                                                                                                                                             |
| DB_POOL_MAX                       | Per-instance connection pool, 1–100, default 10.                                                                                                                                                                                             |
| DB_SSL, DB_CA_FILE                | true forces TLS even locally. Remote connections require certificate validation. Optional CA file path for a custom trust root.                                                                                                              |
| ALLOWED_ORIGINS                   | Comma-separated exact frontend origins. Include https://krikbuzz-live-nine-xi.vercel.app in production.                                                                                                                                      |
| TRUST_PROXY_HOPS                  | Trusted proxy count for throttling, 0–8. Verify against the actual forwarding path.                                                                                                                                                          |
| WS_CONNECT_ORIGIN                 | Optional exact WebSocket origin permitted by Express CSP. If moving hosts also update public/config.js and the Vercel CSP and API destination.                                                                                               |
| REDIS_URL, REDIS_CHANNEL          | Optional Redis URL and pub/sub channel. Use an isolated channel per environment.                                                                                                                                                             |
| FOLLOWER, MANUAL                  | Set FOLLOWER=1 for an additional instance without automatic generation, or MANUAL=1 to disable automatic periodic ticks for testing.                                                                                                         |
| TICK_INTERVAL_MS                  | Integer 1500–30000, default 2000. The demo timer is capped at 3000. A value of 5000 runs ODI and Test every five seconds while demo stays on a three-second schedule. Actual delivery times depend on hosting, network and database latency. |
| ARCHIVE_AFTER_DAYS                | Optional positive integer up to 36500. Enables periodic archiving of eligible completed fixtures. Leave unset to keep manual control.                                                                                                        |
| AI_MODE                           | off, eco (default) or full.                                                                                                                                                                                                                  |
| GEMINI_API_KEY, GEMINI_MODEL      | Backend-only provider key and model name. Default model is gemini-2.5-flash.                                                                                                                                                                 |
| AI_DAILY_LIMIT, AI_RPM            | Provider call budgets, defaults 100 daily and 5 per minute. Check your provider's limits.                                                                                                                                                    |
| CONTACT                           | Set a valid mailto: URI for VAPID Web Push.                                                                                                                                                                                                  |
| TEST_DATABASE_URL, TEST_REDIS_URL | Disposable direct PostgreSQL and Redis endpoints for integration tests. Never use production.                                                                                                                                                |

## HTTP contract

Send JSON bodies. Sign-up and login return a token and user. Include `Authorization: Bearer <token>` for protected actions. In this table `S` means `/api/matches/:stream` and `H` means `/api/history/matches`.

| Request                                                        | Purpose                                                                                                                                                                                |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET /api/health, /api/ready                                    | Process status and database readiness respectively.                                                                                                                                    |
| POST /api/auth/signup, /api/auth/login                         | Supply email and password, plus name for signup. New users are fans.                                                                                                                   |
| POST /api/logout                                               | Revoke the current session.                                                                                                                                                            |
| GET /api/matches, GET S                                        | Match cards, or stream snapshot with up to 80 recent balls, chat and fan context.                                                                                                      |
| GET S/balls?since=0&limit=500                                  | Ordered exclusive cursor page. Integer limit 1–500, default 500. Returns balls, next and hasMore. Invalid cursor or limit returns 400.                                                 |
| GET S/analytics?matchId=1                                      | Analytics for the stream's current or requested match.                                                                                                                                 |
| POST S/predictions                                             | Authenticated. Supply innings ID, over number and bucket 0-5, 6-10 or 11+. One prediction before play starts for that over. Exact bucket earns 10 points and adjacent earns 3.         |
| GET S/picks, GET S/leaderboard                                 | Personal picks require sign-in. The leaderboard is public.                                                                                                                             |
| GET S/chat, POST S/chat                                        | Read messages or post text while signed in. Five attempts per ten seconds. A blocked message returns 422 and throttling returns 429.                                                   |
| POST S/ask                                                     | Authenticated question of up to 300 characters. Returns answer and optionally fallback status.                                                                                         |
| GET S/crowd, POST S/crowd                                      | Read counts or send kind, match and choice. For vote use a team. For react include the current ball sequence as ball and use a supported emoji. Writing requires sign-in.              |
| GET S/fan?page=1, POST /api/fan/favourite                      | Signed-in fan history and favourite team. Send an empty team string to clear.                                                                                                          |
| POST S/push                                                    | Authenticated Web Push subscription for wickets.                                                                                                                                       |
| POST S/simulate                                                | Admin-only simulator step.                                                                                                                                                             |
| GET H                                                          | Completed matches. Filter with team, opponent, format, result, UTC date, page and limit (maximum 50).                                                                                  |
| GET H/:id, H/:id/scorecard, H/:id/highlights                   | Completed fixture details.                                                                                                                                                             |
| GET H/:id/balls                                                | History page with optional before, innings and limit (maximum 100). Use the returned next cursor as before.                                                                            |
| GET /api/history/players/:team/:name/stats                     | URL-encode both path segments. Optional format, opponent, page and limit (maximum 5). Returns matches, cards, pageTotals and pagination. Load subsequent pages for full career totals. |
| GET /api/admin/database/stats, /api/admin/ai/usage?stream=demo | Admin-only monitoring.                                                                                                                                                                 |

### Reconnect without missing deliveries

Open `/ws?matchId=demo&since=123&cards=1` with ws locally or wss in production. Use the last fully processed seq for this stream. The server replays missed balls before live balls. A ball has type ball, seq, score and delivery data. Ignore duplicate sequences, reconnect on gaps and advance the cursor only after applying a ball. Optional cards=1 adds card events for the other streams. Other events include commentary, leaderboard, chat, crowd and innings_summary. Only ball events advance the selected stream cursor.

For HTTP recovery, process each page in order. While hasMore is true, request the next page with since set to the previous next. Then open the WebSocket from that cursor. The HTTP cap does not truncate WebSocket replay.

## Data maintenance

Run `npm run db:verify` to check delivery sequences, innings and archives. Preview candidates with `npm run db:archive -- --days 7 --limit 10`. After reviewing a backup and the candidate list, add `--apply` to archive eligible fixtures. Restore a fixture using `npm run db:restore -- --match 1` with its actual ID. Compression reduces space but does not stop database growth. Expired sessions and chat throttle rows are pruned at startup and hourly.

## Testing and deployment

Set TEST_DATABASE_URL, TEST_REDIS_URL and AI_MODE=off in the terminal environment before the integration suite. Test schemas are created and dropped automatically. The AI tests use simulated provider responses. See .github/workflows/ci.yml for the service setup.

```sh
npm ci
npm run build:static
npm run format:check
npm test
node phase7-test.mjs
node test-runner.js phase7-postgres-test.mjs
npm run test:phase8
npm run test:phase9
npm run test:phase10
node phase11-test.mjs
node phase12-test.mjs
node phase13-test.mjs
node test-runner.js phase14-test.mjs
node phase15-test.mjs
```

Use `npm run format` for Prettier fixes. Keep the tests at their existing paths. Historical phase notes are under docs/phases/.

1. Create a dedicated production Neon database and initialize it once using db:migrate against the intended production branch. Verify the direct and pooled endpoints point to the same branch. For an existing schema version 4 deployment, skip initialization.
2. In Render use the repo root, Node 24+, build command `npm ci`, start command `npm start`, and health path `/api/ready`. Set secrets on the backend and configure origins. A sleeping service pauses simulation. Continuous delivery requires a running backend.
3. In Vercel use the repo root. Allow vercel.json to install with npm ci, build with npm run build:static and publish public/. Check any dashboard overrides. Keep database and AI secrets off the frontend. Deploy the backend first where possible.
4. Confirm both platforms serve the intended commit. Open the site, check the three feeds, profile filters, registration and replay. For a read-only delivery test against your service run `node check-live.mjs https://krikbuzz-live-backend-z5uj.onrender.com 1 https://krikbuzz-live-nine-xi.vercel.app`. Cross-host timing requires synchronized clocks.
