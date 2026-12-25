# Krikbuzz Live • Three simultaneous matches

This is an update for the PostgreSQL + Formats edition. Keep your existing project, .env, migrations/001.sql, package files and public assets. This guide replaces the single-stream instructions in FORMATS.md.

## Windows and VS Code

1. Stop the server with Ctrl+C. Stop any other simulator pointing at the same database. Save a private backup of the project and a database restore point. A separate Neon branch is useful for rehearsal.
2. Extract the ZIP to a temporary folder. Copy the CONTENTS into the existing project next to package.json. Merge public and migrations with the existing folders. Replace matching files after reviewing any edits you made yourself. Check that migrations contains BOTH 001.sql and 002.sql.
3. Use the existing Node 24 setup and DATABASE_URL in .env. Run npm ci only if dependencies are missing. No new packages, API keys or SQLite imports are required.
4. Run these separately from the project folder. Stop if any command fails.

    npm run db:migrate
    npm run db:verify
    npm start

The migration adds a stream column and indexes, adds the new teams, and renames the demo series. Previous matches default to demo. The verification command checks sequence continuity on all streams and compares innings totals with recorded balls. Its printed count is for demo. Do not run an older server after switching to three streams. For rollback restore a matching database copy and previous project, keeping the newer database as a backup.

5. Open http://localhost:5000 or your configured port. If you still see one card, close old app tabs and refresh with Ctrl+F5. Swipe on a phone and tap the card to switch. Use /?match=odi-live or /?match=test-live to link directly.

## How the streams work

Fresh databases start with India vs Australia in demo (T20), England vs South Africa in odi-live (ODI), and New Zealand vs Pakistan in test-live (Test). An existing demo continues its old fixture, even an ODI or Test, until it finishes. Its subsequent fixtures use T20. Teams rotate automatically without a team playing two live games. All scores and player squads are simulated. West Indies uses a custom team emblem.

Each stream has a separate chat, cumulative leaderboard, recent picks, replay sequence and Q&A context. Scores persist across fixtures in that stream. Predictions are unique per user, innings and over. The chat limit applies across streams per account. The notification button subscribes this browser to one selected stream at a time. History combines completed fixtures and keeps their unique numeric IDs. Users share their existing login across all matches.

The API accepts demo, odi-live or test-live in /api/matches/:id and /ws?matchId=:id&since=N. Use a separate cursor for each stream. The optional cards=1 flag sends score summaries for other streams as type card. The original WebSocket contract only sends events for the selected stream by default. Global numeric innings IDs are independent of innings numbers shown within a fixture.

## Check Neon data

Run this read-only query in the Neon SQL Editor twice, several seconds apart.

    SELECT stream, max(seq) AS latest_ball, count(*) AS stored_balls
    FROM balls GROUP BY stream ORDER BY stream;

To monitor storage use this query.

    SELECT pg_size_pretty(pg_total_relation_size('balls')) AS balls_and_indexes;

At two seconds per delivery, three continuous streams can generate 129,600 rows a day. The full snapshots and indexes consume storage. Monitor your database quota and keep backups. No automatic deletion or archival is enabled, so replay remains intact. Stop npm start with Ctrl+C when you finish local testing.

If GEMINI_API_KEY is set, each ball can trigger a commentary request. Optional COMMENTARY_PER_MINUTE in .env caps those requests across all three streams per server process. 0 disables generated commentary. Without a cap the app attempts all deliveries. Local factual lines cover missing keys, rejected output and failures. Q&A, moderation and summaries have separate calls. For evaluation leave the cap unset and verify your provider quota.

## Tests and deployment

node formats-test.js checks cricket rules locally. For npm test set TEST_DATABASE_URL to a disposable direct PostgreSQL connection with schema creation permission, and keep port 5189 free. Tests use their own temporary schemas and disable external services. The suite checks 50 simultaneous demo sockets, other streams, prediction isolation, restart, replay and migration fixtures.

Use one simulator process with a persistent WebSocket-capable host. Run npm run db:migrate as a release step before starting the new code. Keep secrets in the host's environment settings. If scaling to multiple web instances use the same dedicated Redis and database, and set FOLLOWER=1 on additional processes only. Keep each server on the same version.
