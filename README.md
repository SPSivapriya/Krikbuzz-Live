# Krikbuzz Live

Open the extracted krikbuzz folder in VS Code. Use Node.js 24 LTS with npm. Run the following from this directory.

    npm ci
    npm start

Open http://localhost:5000 in a browser. Leave the terminal open. Stop with Ctrl+C. No separate frontend build or database installation is required. Opening index.html directly won't work.

## First match

Select Sign in → New fan? Create account. Use an email, display name and password of 8–128 characters. Try a prediction before the next over, watch the leaderboard when the over closes, open two tabs to check chat and ask who leads the current innings. Each tab has its own 24-hour bearer session. Click your name to sign out. For a local admin, register first, then run the following with your own registered address while using the same database.

    node --env-file-if-exists=.env server.js promote you@example.com

Refresh the page and open your account to simulate an extra ball. Public signup always assigns fan. This is a local role management command, with no default password.

## AI and notifications

Copy .env.example to .env in this directory and supply a Gemini key and a model available to your account. Restart npm start. Never put a key in browser code. Each ball can trigger a paid request (roughly 43,200 per day if run continuously), plus chat, questions and summaries. Check quotas and billing before enabling this. Without a key the app runs with factual templates, a limited English chat filter and rule-based question matching. These local substitutes do not provide full AI moderation or language understanding.

Gemini gets a delivery for commentary, with a factual line already shown while generation runs. Generated commentary is filtered but may still contain errors. Questions are mapped to a known statistic. The server renders the answer from stored current-innings data, including ties. Unrecognized questions receive a refusal. The optional AI summary selects three computed facts. With a key configured, moderation errors block new messages and return 503. Rejected messages return 422. Attempts count toward five per rolling ten seconds.

Use a supported browser on localhost or HTTPS. The bell requests wicket push permission after sign-in. Set CONTACT in .env to a valid mailto address for Web Push. The microphone uses the browser's speech recognition service, which may send audio to its provider. For offline viewing, visit once online and allow the service worker to install. Reload offline to see the last locally saved scorecard. No submissions are queued.

## Design and contract

Express serves the static, dependency-light JavaScript client and native ws endpoint on one port. SQLite in WAL mode keeps users, hashed sessions, scrypt password hashes, ball snapshots, predictions, chat and push keys in match.sqlite. Keep the DB and its sidecar files private on persistent local disk. The app uses one fixed simulated match, demo. Each pair of five-over innings is a new India vs Australia fixture. This simplified simulator has single-run wides and no-balls, legal-ball wickets, a ten-wicket limit and a chase target. No byes, reviews, free hits or real sports data. The match starts a fresh innings at the next tick. The leaderboard spans all demo cycles.

GET /api/health, GET /api/matches, POST /api/auth/signup and /login under /api/auth follow the assignment. Use Authorization: Bearer TOKEN on protected requests. Under /api/matches/demo use GET /balls?since=0, GET /leaderboard, GET or POST /chat, POST /predictions, POST /ask and admin POST /simulate. GET /api/matches/demo gives the dashboard snapshot. Send JSON bodies. For predictions use innings and over as one-based integers, with bucket "0-5", "6-10" or "11+". Innings IDs increase across games. The first delivery locks its over including extras. All runs count. Points are 10, 3 or 0. Unfinished or unplayed overs are void (-1 excluded from totals). SQLite write transactions serialize picks and deliveries.

Connect /ws?matchId=demo&since=N with the last applied integer seq. The server synchronously queues database records after N before handling new live events. The client ignores duplicates and reconnects on gaps. Score updates are committed before broadcast. Commentary arrives as a separate update by seq. New page loads fetch recent history. The database retains the entire ball stream. Very long replays can consume memory and stall other clients.

## Verification

    npm test

This launches an isolated server on port 5189 using a disposable database. A repeatable simulation drives 50 WebSocket clients over 72 deliveries. Tests check sequencing, timing, replay, API behavior, roles, storage after restart, scoring, prediction locks, chat and local answers. No AI key required. For the optional UI smoke test start the app with a fresh test database on port 5000, install Python and Playwright, then run these in a second terminal.

    python -m pip install playwright
    python -m playwright install chromium
    python browser_test.py

The smoke test creates a fan and sends a message. It saves browser-preview.png. Use a test instance only.

## Optional Redis two-process demo

Start Redis locally. In two PowerShell terminals in this directory run the first and second blocks respectively. Both processes must share the same local database and Redis. Use one simulator only.

    $env:REDIS_URL="redis://127.0.0.1:6379"
    npm start

    $env:REDIS_URL="redis://127.0.0.1:6379"
    $env:FOLLOWER="1"
    $env:PORT="5001"
    npm start

Both servers serve browser clients. The follower receives broadcasts over Redis Pub/Sub. This is a single-host scaling demonstration. Pub/Sub doesn't guarantee delivery during Redis outages. Reconnect to recover persisted balls. For 100,000 fans, outbound traffic and connection memory need measurement. Move to shared PostgreSQL, a durable event stream, replay pagination, a single elected simulator, multiple WebSocket gateways and load balancing. Add monitoring, authentication and AI request throttling, operational backups, TLS, abuse controls and email verification before public launch. Use an always-on host supporting WebSockets and persistent storage.
