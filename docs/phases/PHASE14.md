# Phase 14 — Fan zone
Merge into the Phase 13 root beside package.json. Back up local edits before replacing existing files. Keep .env private. No new npm dependencies.

1. Stop the server. Run npm run db:migrate using the intended database. This applies migrations through 004, adding fan_favourites, fan_votes and fan_reactions without dropping prior data. Repeat on each distinct deployment database before starting the new backend.
2. Run npm start. Open Fan zone and sign in. Try My profile, choose a favourite, predict an over, vote, and react. Use a second signed-in browser to see live counts.
3. For deployment, ensure the production migration completed, deploy the backend before the frontend and close previous tabs to activate the updated service worker. If both automatically deploy on push, run the migration against the target first.
4. Optional automated integration test with TEST_DATABASE_URL set to a separate disposable PostgreSQL database:
   node --env-file-if-exists=.env test-runner.js phase14-test.mjs
   The runner creates and removes a temporary schema. Run npm test for regression checks.

The profile is a snapshot when opened. Reopen to refresh. Points, exact accuracy, badges and streaks use the selected stream across its simulated fixtures. A scored 0 or 3 ends the streak. Pending and voided overs are excluded. History shows ten picks per page. Badges unlock at one exact pick, three consecutive exact picks and 100 total points. Medals use the existing leaderboard order. One favourite per account across streams. One permanent winner vote per account per fixture. One reaction per account per current delivery. Only the most recent reaction per fan per stream is retained. Counts are public and anonymous. Redis settings are unchanged.
