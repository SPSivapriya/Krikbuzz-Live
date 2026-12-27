# Krikbuzz Live Phase 7 • AI quota controls

## Install in VS Code

Use the three-match PostgreSQL Phase 6 backend, Node 24, and your existing installation. Stop the local server with Ctrl+C. Back up server.js outside the project or commit your current work first. Extract these files beside server.js. If the backend is in its own folder, extract there.

Run in the VS Code terminal

    Historical installer retired. The runtime imports phase7/ai.mjs directly.
    node phase7-test.mjs
    npm start

The installer embeds the AI code into server.js and checks JavaScript syntax before replacing it. Repeating the command leaves an installed copy alone. An unrecognized layout can cause a safe stop. Review the server.js changes before deployment, especially if you customized the AI routes. The installer does not touch your frontend, .env, Dockerfile, WebSocket URL, or package.json. No new dependencies or migrations. Undo by restoring the old server.js and restarting.

## Configuration

The default mode is eco. If GEMINI_API_KEY already exists in the backend environment, you can keep it. Without a key, eco uses local features only. For local practice with zero Gemini calls set AI_MODE=off. Configure these values only on the backend, using its .env locally and the backend hosting environment in production. Keep secrets out of Git and the frontend. Use an available model name for GEMINI_MODEL if your existing model is unavailable.

    AI_MODE=eco
    AI_DAILY_LIMIT=100
    AI_RPM=5
    AI_COMMENTARY_DAILY=60
    AI_SUMMARY_DAILY=15
    AI_BATCH_SIZE=12
    COMMENTARY_PER_MINUTE=4

These are example application limits. They do not reflect your actual Google account limits or guarantee zero charges. Lower them to match your provider dashboard. AI_DAILY_LIMIT counts outbound attempts for all features combined. The rolling minute cap also applies globally. An older COMMENTARY_PER_MINUTE value of 0 disables AI commentary. Eco defaults to 12 deliveries per request. At 2 seconds per ball, the earliest line in a group normally waits about 22 seconds plus network delay. Innings end flushes partial groups. With 60 commentary calls daily the maximum is 720 enhanced deliveries at this group size, often less. Continuous simulation can use that allowance within minutes. Keep AI off while developing if you need the allowance for a review.

Full mode defaults to groups of 3 unless AI_BATCH_SIZE is set. To attempt each delivery separately use AI_BATCH_SIZE=1. All caps remain active in full mode. Size your quota for three simultaneous streams, including summaries, chat and questions. The app cannot guarantee AI on every ball under a limited quota. No automatic catch-up for skipped batches or pending groups lost during a restart. Full mode rejects unverified chat with HTTP 503 if moderation is unavailable. In eco and off modes chat falls back to a basic local abuse filter that may miss harmful content. Detected abuse returns 422. AI_MODE=off prevents all external calls.

## How it works

Immediate local commentary travels with the score. The asynchronous worker requests one line per delivery using only delivery data. It checks sequence IDs, outcome words and restricted vocabulary before substituting names. Rejected or missing lines keep the local text. Accepted lines are saved in balls.data and sent via the existing WebSocket commentary event. The same line serves every viewer. No live score waits for Gemini. Summaries persist in the existing summaries table. A match result is included in the final innings highlights.

Simple questions use current innings calculations, PostgreSQL or the existing historical lookup. Try "Who is the best bowler?", "What happened in the last over?", "Required run rate?" and "Summarize this innings". Gemini can classify other wording into supported intents. Only backend facts are displayed. Some phrasing can still be misclassified. No general-purpose AI chat is added.

Repeated identical requests share work and a five-minute in-memory cache. The app stores the shared request ledger in config row 71007. The database must be shared for a shared cap. Separate local and production databases have separate counters even when they use the same Google project. Requests reset by Pacific calendar day. Provider 429 responses trigger a shared cooldown. Failed calls count conservatively. Admin-only GET /api/admin/ai/usage with the existing Bearer token reports attempts, limits, mode and cooldown. The footer indicates configuration only. Provider token limits and usage by other apps are outside this counter.

## Verify and deploy

The included tests use a fake provider. For database integration, set TEST_DATABASE_URL to a disposable PostgreSQL database in your terminal and run

    node test-runner.js phase7-postgres-test.mjs
    npm test

Deploy the modified server.js through your existing backend workflow. Verify the hosting environment settings and restart the backend. Check live commentary updates and /api/admin/ai/usage during a short test. Never publish .env files, .local-pg, database backups or tokens.
