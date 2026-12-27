# 🏏 Krikbuzz Live

**Every Ball. Every Moment.**

Krikbuzz Live is a mobile-first, AI-powered cricket match centre. It combines continuous simulated cricket, real-time scores, interactive fan predictions and grounded AI insights in one responsive web application.

- **Live application:** [krikbuzz-live-nine-xi.vercel.app](https://krikbuzz-live-nine-xi.vercel.app/)
- **GitHub repository:** [SPSivapriya/Krikbuzz-Live](https://github.com/SPSivapriya/Krikbuzz-Live)
- **Backend health:** [API health endpoint](https://krikbuzz-live-backend-z5uj.onrender.com/api/health)
- **Technical documentation:** [Architecture](architecture.md)

## Project overview

The project demonstrates how a live sports application can deliver fast, reliable score updates to many fans at once. A cricket simulator produces ball-by-ball events, PostgreSQL stores the results, and WebSockets distribute the updates to connected clients. When a fan reconnects, the server can replay missed deliveries in sequence.

All fixtures in this application are **simulated**. The project does not require a live sports data subscription.

## Features

| Area                | Features                                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Live cricket        | Concurrent T20, ODI and Test simulations, live scoreboard, commentary, scorecard, overs, squads and match analytics             |
| Fan engagement      | Over predictions, points, leaderboard, live chat, winner polls, emoji reactions and favourite teams                             |
| AI capabilities     | Gemini-assisted commentary, grounded match Q&A, chat moderation and innings highlights                                          |
| Match history       | Paginated results, detailed scorecards, replay, team records and player statistics                                              |
| User experience     | Cricket-themed opening animation, responsive blue interface, light/dark themes, floating live scores and reduced-motion support |
| Progressive web app | Cached app shell, saved scores when offline, wicket push notifications and browser-supported voice input                        |
| Reliability         | Sequenced deliveries, reconnect replay, persistent storage and optional Redis-based WebSocket distribution                      |

## Explore the live matches

| Format | Stream ID   | Match centre                                                                      |
| ------ | ----------- | --------------------------------------------------------------------------------- |
| T20    | `demo`      | [20-over match](https://krikbuzz-live-nine-xi.vercel.app/?match=demo)             |
| ODI    | `odi-live`  | [50-over match](https://krikbuzz-live-nine-xi.vercel.app/?match=odi-live)         |
| Test   | `test-live` | [Simulated Test match](https://krikbuzz-live-nine-xi.vercel.app/?match=test-live) |

The [History page](https://krikbuzz-live-nine-xi.vercel.app/history.html) displays saved fixtures. The [Teams and Players page](https://krikbuzz-live-nine-xi.vercel.app/profiles.html) provides historical statistics and filters.

## Technology stack

| Layer                   | Technology                                                             |
| ----------------------- | ---------------------------------------------------------------------- |
| Frontend                | HTML, CSS, JavaScript, service worker                                  |
| Backend                 | Node.js 24+, Express                                                   |
| Real-time communication | Native WebSocket client, `ws` server                                   |
| Database                | PostgreSQL hosted on Neon                                              |
| AI                      | Google Gemini API, with server-side data validation and local fallback |
| Optional scaling        | Redis Pub/Sub                                                          |
| Hosting                 | Vercel (frontend), Render (backend)                                    |
| Testing and automation  | Node.js tests, Prettier, GitHub Actions                                |

## How it works

```mermaid
flowchart TD
    U[Fan browser] -->|HTTPS| V[Vercel frontend]
    V -->|"REST API proxy"| R[Render backend]
    U <-->|Secure WebSocket| R
    R <-->|SQL| N[(Neon PostgreSQL)]
    R <-->|AI requests| G[Gemini API]
    R -.->|Optional Pub/Sub| P[(Redis)]
```

The match engine generates a delivery, updates its scoreboard and saves it to PostgreSQL. After the database transaction commits, the backend broadcasts the delivery. AI enrichment runs separately so model latency does not delay the score.

See [architecture.md](architecture.md) for the data model, API contract, security controls, and scaling strategy.

## Local development

### 1. Prerequisites

- Node.js 24 or newer and npm
- Git
- A PostgreSQL database or a Neon development branch
- A Gemini API key if you want external AI features (optional for local development)

### 2. Clone the repository

```bash
git clone https://github.com/SPSivapriya/Krikbuzz-Live.git
cd Krikbuzz-Live
npm ci
```

### 3. Configure the environment

In the project root, copy `.env.example` to `.env`. Set the values from your own development database.

Example structure (placeholders only):

```dotenv
DATABASE_URL=your_development_postgres_connection_string
PORT=5000
AI_MODE=off
GEMINI_API_KEY=
```

For Neon, use a pooled connection URL for runtime queries. If required for migrations, set `DATABASE_URL_UNPOOLED` to the direct connection for the **same database and branch**.

To enable Gemini, change `AI_MODE` to `eco` or `full` and set your private API key.

**Never commit a real database URL, API key or private .env file.** Use a separate database for local development and production.

### 4. Build and run

```bash
npm run build:static
npm run db:migrate
npm start
```

Open [http://localhost:5000](http://localhost:5000).

Database migrations are versioned and can be rerun safely. The simulator starts automatically and continuously creates deliveries while the backend is running. Create a fan account to participate in predictions, chat and other authenticated features.

## Project structure

```text
Krikbuzz-Live/
├── .github/workflows/       Automated CI checks
├── migrations/              Versioned PostgreSQL schema
├── phase7/ai.mjs             AI gateway and response validation
├── public/                  Frontend, assets and service worker
├── scripts/copy-vendor.mjs   Static asset build
├── server.js                HTTP API, WebSocket hub and simulation
├── engine.js                Cricket rules and score calculation
├── db.js                    Database pool and transactions
├── records.js               Match and history persistence
├── archive.js               Compressed historical deliveries
├── match-stats.js           Grounded match statistics
├── fans.js                  Fan engagement and profile endpoints
├── security.js              Security middleware
├── database-cli.js          Migration and maintenance commands
├── test.js                  Core integration tests
├── phase*-test.mjs           Additional automated tests
├── .env.example             Configuration template
├── .gitignore               Local/private file exclusions
├── package.json             Scripts and dependencies
├── vercel.json              Frontend deployment configuration
├── README.md
└── architecture.md
```

The phase-named test files are retained because the GitHub Actions workflow executes them. Generated icons, flags and fonts can be recreated with `npm run build:static`.

## Main API endpoints

| Method | Endpoint                         | Purpose                            |
| ------ | -------------------------------- | ---------------------------------- |
| GET    | `/api/health`                    | Process health                     |
| GET    | `/api/ready`                     | Database readiness                 |
| POST   | `/api/auth/signup`               | Register a fan                     |
| POST   | `/api/auth/login`                | Obtain an authentication token     |
| GET    | `/api/matches`                   | List current streams               |
| GET    | `/api/matches/:id/balls?since=0` | Replay deliveries after a sequence |
| POST   | `/api/matches/:id/predictions`   | Submit an over prediction          |
| GET    | `/api/matches/:id/leaderboard`   | Retrieve prediction scores         |
| POST   | `/api/matches/:id/chat`          | Submit moderated chat              |
| POST   | `/api/matches/:id/ask`           | Ask a grounded cricket question    |
| POST   | `/api/matches/:id/simulate`      | Admin-only simulation step         |

Protected requests use an `Authorization: Bearer <token>` header. Connect to `/ws?matchId=demo&since=0` for ordered live events.

## Testing

GitHub Actions uses isolated PostgreSQL and Redis services. Tests cover cricket scoring, authentication, authorization, prediction locking, ordered replay, simultaneous WebSocket clients, chat, AI validation, archiving and fan features.

Local checks:

```bash
npm run build:static
npm run format:check
npm test
```

Before integration tests, set `TEST_DATABASE_URL` to a disposable database. For the full CI suite also set `TEST_REDIS_URL` and `AI_MODE=off`. Never point tests at production. See [the CI workflow](.github/workflows/ci.yml) for the complete commands.

## Deployment

| Platform | Configuration                                                      |
| -------- | ------------------------------------------------------------------ |
| Neon     | Production PostgreSQL database; apply schema migrations            |
| Render   | Build: `npm ci`; start: `npm start`; readiness: `/api/ready`       |
| Vercel   | Install: `npm ci`; build: `npm run build:static`; output: `public` |

Set `DATABASE_URL`, `ALLOWED_ORIGINS`, and any Gemini or Redis credentials in Render's backend environment. The allowed origin in the current setup is `https://krikbuzz-live-nine-xi.vercel.app`.

Vercel proxies REST API calls to Render using `vercel.json`. Secure WebSocket connections go directly to Render using `public/config.js`. If the backend host changes, update both files and their security configuration.

A sleeping or stopped backend cannot keep simulating cricket. The continuous demo requires a running backend. Redis is optional for a single server.

## License

No new license has been assigned in this documentation update.
