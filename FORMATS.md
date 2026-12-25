# Krikbuzz Live • T20, ODI and Test update

This update goes on top of the PostgreSQL version, including the previous history feature. It reuses the current database and dependencies. Keep your .env and Neon database. No SQLite import or new migration is required if you already saw “PostgreSQL schema ready”.

## Install in VS Code on Windows

1. Stop your running server with Ctrl+C. Stop other simulator instances using the same Neon branch. Keep a private backup of the project and use a separate Neon branch for testing if available.
2. Extract this ZIP into a temporary folder. Copy its contents into the folder containing your current package.json and db.js. Merge public, keeping the existing images, CSS and other files. Replace the matching files after comparing any local edits.
3. Open that folder in VS Code. In Terminal > New Terminal, run each command separately with Node.js 24.

    node -v
    node formats-test.js
    npm start

If node_modules is missing, run npm ci first. If you see a missing database table error, check that DATABASE_URL points to the intended Neon database and run npm run db:migrate. Keep .env private.

4. Open http://localhost:5000 (or your configured PORT). Refresh once if an old page is cached. You should see the format, current innings and next format. If a five-over fixture is underway it will finish before T20 begins. The match ID demo stays available. No manual selection is needed.
5. See /history.html for completed fixtures. Check the Neon SQL Editor with this read-only query.

    SELECT id, format, max_overs, status, result
    FROM matches ORDER BY id DESC LIMIT 10;

Test matches have a null max_overs value. The match result appears when a fixture finishes. Old five-over fixtures are labelled T5.

## Simulation rules

One simulated India vs Australia stream cycles through T20, ODI and Test. The same global delivery sequence and innings IDs continue across games and restarts. Each match also has its own innings numbers. Chat and leaderboard are shared across the demo series. Existing REST, WebSocket and sign-in routes are unchanged.

- T20 and ODI allow 20 and 50 overs per side. A successful chase or ten wickets can close an innings early. Five bowlers rotate. Wides and no-balls earn one extra and do not count toward the six legal balls. Limited overs feature a simplified free hit. Equal final scores are ties.
- Tests have up to four innings. A simulated day has 90 overs in three sessions, with a total time budget of 2,700 legal balls. The clock advances every delivery without real breaks. The simulator enforces a follow-on when India leads by at least 200 after two innings. Declarations occur at over boundaries at 500 runs in the first two innings or a lead of 350 in the third. It handles innings victories, fourth-innings targets, ties and draws.
- The timer aims at one delivery every two seconds. A full T20 takes about eight minutes, an ODI about twenty minutes and a full five-day Test about ninety minutes, excluding extras. Over predictions score 10, 3 or 0 points. Incomplete overs are void.
- This educational model uses generated outcomes, fixed squads and a simple clock. No external live feed, parallel fixtures, rain rules, Super Overs, byes or detailed dismissals are included. Live commentary shows recent balls. Completed matches retain paginated delivery history.

## Verification and recovery

node formats-test.js checks the simulator without contacting Neon. For the full suite set TEST_DATABASE_URL to a dedicated disposable PostgreSQL database with schema creation permission, then run npm test. Tests do not require Gemini. Keep port 5189 free. Do not use production for tests.

For deployment keep a single active simulator, the same DATABASE_URL and the existing websocket-capable server. After the first new-format delivery, the older server cannot correctly interpret new fixture IDs and Test innings. If reverting, restore a matching pre-update database snapshot in a separate branch and retain the newer records for recovery.
