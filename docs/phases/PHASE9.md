# Krikbuzz Live • Phase 9

## Install over working Phase 8

1. In VS Code stop npm start with Ctrl+C. Back up your project or commit the working code privately, excluding .env files. If you edited a file in this ZIP yourself, compare it before replacing it.
2. Extract into a temporary folder. Copy everything inside, including .github and public, into the project directory containing server.js. Merge folders, replace matching files and keep all other files. Do not delete the original public folder.
3. Run `npm start` in that directory with your regular environment. No dependency changes and no migration for a working Phase 8 schema (version 3). The update does not include db.js, database-cli.js, migrations or environment files.
4. Visit http://localhost:5000 (or your configured port). Close older tabs and reopen if the service worker still has a previous version. Check the score on two devices or tabs, reconnect after going offline and try login, prediction and chat. The match should catch up automatically. In an admin account, click your name and refresh System status.

## Before pushing to production

In the backend service environment on Render add ALLOWED_ORIGINS with your actual Vercel frontend origin. For example, replace both sample domains below with the sites you use, or specify one site alone.

    ALLOWED_ORIGINS=https://example.vercel.app,https://example.com

Use exact origins including https, no path or wildcard. Include a preview origin explicitly if testing a preview. Keep database, Redis and AI settings in the backend. Restart the backend after changing environment values. This setting matters for the direct WebSocket even when API requests use the Vercel proxy. Without it, cross-origin browser connections are refused. The same host and local loopback still work. Clients without an Origin header are supported for API and WebSocket tests. Authentication still applies.

The existing production backend is krikbuzz-live-backend-z5uj.onrender.com. If yours changed, update public/app.js, security.js and vercel.json together (WebSocket, security policy and API rewrites). Review git diff and git status before committing. Include .github/workflows/ci.yml. Never add .env files. The workflow runs on push and pull requests with temporary PostgreSQL and Redis services and no real AI key. It needs the existing Phase 7 and 8 test files. To gate releases, require the verify check on your production branch, merge only passing PRs and configure hosting to deploy that branch after checks. The workflow itself does not change deployment settings.

After deployment check /api/health for {"status":"ok"} and /api/ready for a working database. The frontend should show Connected and the WebSocket handshake should return 101. If it keeps retrying, verify the exact origin on Render, WebSocket hostname and hosting logs. The admin panel shows feed ages, DB pool, Redis, AI provider errors and process uptime. Provider counters reset on restart. Health alone does not prove live delivery. Test the deployed site separately.

## Limits and operations

- Existing 24-hour sessions expire on every authenticated request. Expired records are deleted at startup and hourly. Existing passwords and roles are preserved.
- Combined login/signup limits are 10 attempts per IP and email pair, 40 per IP every 15 minutes, counting successes. Wait for Retry-After on HTTP 429. API requests allow 3000 per IP each minute, including at most 120 replay requests. Chat retains its database-backed 5 per user per 10 seconds.
- Each IP can open up to 600 concurrent sockets with 900 handshake attempts per minute. The feed is receive-only. The server closes unexpected client data and caps frames/messages at 4 KiB. Ping/pong detects dead connections.
- New limits use bounded per-process counters. They reset on restart and are separate on each replica. TRUST_PROXY_HOPS defaults to 0, so clients behind a proxy may share one limit. Only change it when the proxy path is verified. For one trusted proxy overwriting X-Forwarded-For use 1. Vercel and direct WebSockets can follow different routes. Use shared edge limits before scaling.
- Database queries remain parameterized. Browser security headers and escaping complement input validation. This patch is not a full security audit.
- Optional tests require a separate disposable TEST_DATABASE_URL, never your production database. Run npm test, npm run test:phase8 and npm run test:phase9. Set TEST_REDIS_URL to a disposable Redis instance for the two-server test. No new paid service is required.
- Roll back by restoring the backed-up files, removing newly added files and redeploying both services. No schema rollback is needed.
