# Krikbuzz Live • History update

This overlay is for the original Krikbuzz-Live.zip running on Node.js 24. It needs engine.js, public/app.js, public/style.css, the original dependencies and other files already in that project. It contains no database or secrets.

1. Stop every running instance with Ctrl+C, close SQLite viewers and copy your whole project to a separate safe folder. Include match.sqlite, any matching WAL/SHM files and .env. If DB points elsewhere, also back up that database. Keep backups private.
2. Extract this ZIP separately. Copy its contents directly into the folder containing package.json and server.js. Merge public/ and replace only server.js, public/index.html and public/sw.js. If you have changed those files since the original ZIP, compare them first. Do not delete other files in public/.
3. Open that folder in VS Code. If node_modules is missing, run npm ci. No new npm packages are needed. Run node history-test.js and npm test for disposable database checks.
4. Run npm start. Allow extra disk space for a SQLite backup and temporary trial copy. On first launch the migration creates backups/before-history-*.sqlite, checks it and runs a trial before migrating in a transaction. Start additional Redis processes only after this finishes.
5. Visit http://localhost:5000/history.html. Hard refresh the live page if needed. Both teams are fixed in this version. Filter by winner or date (UTC). Match numbers are permanent. In Ask the match try "Who won match 1?" or "What was the score of the previous match?" Admins can expand Database usage below the history list.

## Data and recovery

The original demo uses consecutive global innings. Match 1 contains innings 1 and 2, match 2 contains 3 and 4 and so on. A result appears after the chase ends. Incomplete current games stay live. If migration detects missing sequence numbers or malformed records it stops instead of guessing. Keep the backup and review the error before retrying.

The new matches and innings tables link to balls through match_id and innings_id. Indexes cover match/innings and seq. The migration retains all existing JSON strings. New balls use compressed JSON blobs in balls.data to keep complete replay snapshots. Use the app or API to read them. SQLite Viewer may say BLOB and old json_extract queries will not read compressed rows. No old rows are deleted. Adding indexes and summaries can increase the existing file size. Player and bowling statistics come from the selected innings snapshot and its deliveries. No additional player tables are needed for this five-over simulator.

Do not run old code against the upgraded database. To undo the upgrade stop all processes, keep the entire upgraded directory intact and run the separate pre-upgrade project copy. Restoring that copy returns to its old data. New activity after migration will only be in the upgraded copy.

## API

GET /api/history/matches?page=1&limit=10 (max 50) accepts result=India, Australia or Tie and date=YYYY-MM-DD in UTC. GET /api/history/matches/1, /1/scorecard and /1/highlights return the full selected match. /1/balls?limit=30&before=100 accepts a global innings ID via innings, with next as the exclusive cursor. The original demo and global seq remain unchanged. GET /api/admin/database/stats requires admin authentication. The archive dry run counts games older than 90 days. No automated file movement or deletion is enabled. The database continues to grow. Use a private persistent disk.

## Limits

Tested with synthetic legacy data, including backup comparison and repeat migration. The included history-test.js compares encoded payload sizes, not whole database size. No claim of million-row performance, public deployment, actual archive movement or live Gemini verification. Existing match Q&A supports a limited set of English historical queries. New history pages require connectivity. The live scoreboard retains original offline support.
