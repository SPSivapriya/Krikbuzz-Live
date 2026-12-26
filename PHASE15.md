# Phase 15 — Final UI polish and release checks

Merge this ZIP into the root of your Phase 14 project (where package.json lives).
Keep your .env files and all other files. No new npm packages, database tables,
environment variables or deployment configuration changes are required.
Phase 14 migration version 4 must already be present.

## Local verification

1. Stop npm start, merge the files, run node phase15-test.mjs.
2. Start npm start. Visit localhost:5000. Close old application tabs first and
   reopen to activate the new service worker. Ctrl+F5 can refresh the page.
3. Check mobile and desktop, light and dark mode, scoreboard, ball feed,
   predictions, leaderboard, Ask the match, fan chat, replay and fan profile.
4. Open the app online once to cache the public screens; reload. Disconnect
   network, reload the live match, and verify the saved score notice.
   Reconnect and check that balls catch up in order.
5. In DevTools, emulate prefers-reduced-motion: reduce and check the event
   celebration remains readable without animation.

The history and profiles page shells can now open offline; history, player
statistics and authenticated actions still require a network connection.
The cached roster directory does not require a database request.
No API responses or bearer tokens are cached by the new service worker.
Older open tabs can keep the previous service worker active until closed.

## Automated regression checks

CI includes phases 12–15. Retain the test files from those patches.
For local tests, configure TEST_DATABASE_URL to a separate disposable PostgreSQL
database (never your live production database). Run npm test and
npm run test:phase10. The isolated-schema runner is also used by
node --env-file-if-exists=.env test-runner.js phase14-test.mjs.
The checks use AI_MODE=off when running without provider credentials.
Phase 15 unit tests need no database.

## Production checklist

- Verify migration 4 on the production database, and confirm Render uses
  the correct production DATABASE_URL. If DATABASE_URL_UNPOOLED is set,
  it must identify the same branch and database.
- Do not commit .env files or secret values. Inspect git status and diff.
- Push only the intended changed files. Deploy and verify Render first, then
  Vercel frontend. Confirm GET /api/health reports status ok.
- Verify the production WebSocket connection, allowed origins, and replay
  by using two browsers, disconnecting one briefly, then reconnecting.
- Verify AI configuration and fallback, including refusing unsupported
  questions. Verify real push notifications and voice input on a compatible
  device with permissions enabled.
- Verify GitHub Actions on the new commit. Local tests do not establish
  production availability, latency, AI quota or provider quality.
- Run the existing live load test only against a test deployment you control.
  A single local 50-client result does not prove capacity at 100,000 clients.

## Local test evidence

Unit tests in phases 11–13 and 15 passed. Phase 14 integration passed
against disposable PostgreSQL. npm test and npm run test:phase10 passed.
The npm test load run measured 50 clients × 270 deliveries, max 83 ms,
p95 6 ms in this local environment. Chromium tests at widths 375 and 1440
covered sign-up, voting, fan profile, scorecard, event celebration, offline
scorecard, cached directory/history shell, reconnect and theme. Screenshots
reviewed. Production hosts and physical push/voice were not tested.
