# Krikbuzz Live — Phase 8

Built from krikbuzz-afterAI.zip, including your Phase 7 AI engine, existing production WebSocket URL and shutdown fix. No new npm packages are required.

## Install locally (Windows / VS Code)

1. Stop the server (Ctrl+C). Commit/back up your current working code and make a PostgreSQL backup.
2. Extract the update ZIP into the existing project root containing server.js and package.json. Allow file replacements. Keep your .env and deployment settings.
3. From the project root run:

    npm run db:migrate
    npm run db:verify
    npm start

Migration 003 adds an archive table and an innings declaration flag. Existing records are preserved. The updated server requires schema version 3. Repeat migrations are safe. Ensure DATABASE_URL (or DATABASE_URL_UNPOOLED for the CLI) points to the intended database.

4. Open the local site, Ctrl+F5, and check scores, graphs, history, chat and Ask the Match.

## System status
Sign in with your existing authorized admin account, then click the account name. The System status section shows actual backend AI request counts, remaining configured budget, enhanced commentary in the last 80 deliveries of the selected stream, socket count for this server, Redis status and hot/archived deliveries and size. Click Refresh to check the latest values. Fans cannot view the panel or call the detailed metrics APIs. The budget reported is your application's configured allowance, not Google's exact remaining quota.

If necessary, use the existing trusted admin promotion command on your own account in the intended environment:

    node --env-file-if-exists=.env server.js promote your-email@example.com

Sign in again. Never give an untrusted user the admin role.

## Database archive (safe default OFF)
The original records are retained losslessly. Completed fixtures can move to one gzip block per match in match_archives. Live fixtures and the latest fixture of each stream always remain in balls. SHA-256 and sequence checks validate the original JSON and relational columns, and the move is atomic. History, match analytics, HTTP and WebSocket replay transparently access archived balls. Predictions, users, matches, innings, chat and summaries remain untouched except for the new innings declaration flag.

The default does not automatically archive. First inspect eligible fixtures using the read-only dry run:

    npm run db:archive -- --days 7 --limit 10

After checking the output and confirming a backup, compress at most ten eligible fixtures:

    npm run db:archive -- --days 7 --limit 10 --apply
    npm run db:verify

Restore by numeric fixture ID, for example:

    npm run db:restore -- --match 123

Optional automatic maintenance (only after verifying dry run, archival and restore):

    ARCHIVE_AFTER_DAYS=7

Add this to the backend environment or remove it to turn automatic archival off. The leader checks every five minutes and processes at most three eligible fixtures per pass. Manual days=0 has a minimum one-minute grace period and stream-head exclusion. Automatic mode requires at least one day. The uncompressed archive safety limit is 64 MiB per fixture.

Storage caveats: compressed data remains in PostgreSQL; this is not external cold storage or a full backup. A tested 141-delivery match compressed from 172,859 raw JSON bytes to roughly 7.7 KB of gzip. PostgreSQL already compresses some values, so actual physical savings differ. Deleted rows/indexes may leave allocated pages that future writes can reuse after vacuum. Cloud usage, WAL and point-in-time history accounting may lag. Do not run VACUUM FULL casually on a live service. Archives still grow and may ultimately need external storage or a larger database. Move small batches and keep disk headroom.

## Redis (optional)
Without REDIS_URL the existing single backend continues working. No Redis purchase or download is required for the default deployment.

For multiple processes, configure the same database, same Redis TCP URL (redis:// or rediss://; not a REST URL), and same channel for both. Example backend environment settings:

    REDIS_URL=your_private_redis_connection_url
    REDIS_CHANNEL=krikbuzz-production

Keep production and development channels separate. Set FOLLOWER=1 on the extra API/WebSocket follower and keep the main simulator with FOLLOWER unset or 0. Never set FOLLOWER=1 on your only service. Configure hosting to route WebSocket requests to the desired server. Your existing single Render URL can remain as is until you scale. Redis credentials belong only on the backend. Test Redis before enabling it on production.

Replay is database-authoritative. Concurrent identical reads share an in-flight promise. When clients are connected, the backend checks stream head sequences about once each second to reconcile missed Pub/Sub events. Normal live fan-out is immediate; missed-event reconciliation may take longer than one second. The client detects a silent connection, reconnects and resumes its cursor. Prediction refresh now loads only the signed-in user's picks. Automatic ticks do not overlap within a stream locally. Orderly shutdown waits for active delivery operations and background AI/notification jobs; unfilled commentary batches keep their fallback text.

## Test your copy
Set TEST_DATABASE_URL to a disposable direct PostgreSQL connection in a private terminal. Do not use production for load tests. The runner uses temporary schemas and removes them. Set TEST_REDIS_URL for real two-instance Redis testing or omit it for one instance.

    npm test
    node phase7-test.mjs
    npm run test:phase8

The Phase 8 test checks archive eligibility and round-trip equality, history and analytics, archive replay, restoring, monitoring permissions, 50/100/500 concurrent clients and reconnect. With real Redis it also verifies cross-instance broadcast/chat and recovery of a stored but unpublished ball. Performance measurements are local, not a guarantee on your public hosting.

## Deploy with existing Vercel and Render services
- Preserve existing frontend/backend URLs, Neon connection, Gemini key and limits. No changes to vercel.json.
- Commit only intended changes on phase8-optimization. Review git status and staged files. Merge to production branch when ready. Your uploaded ZIP included local environment files, Git metadata and local database files. Exclude these and all credentials from future source uploads.
- Migration 003 must run against the production database before the updated backend starts. Use your existing backend deployment migration step, or temporarily configure its start command to: npm run db:migrate && npm start. The migration CLI uses DATABASE_URL_UNPOOLED if set. Alternatively run the migration locally with the production direct PostgreSQL URL in a temporary terminal environment, and remove the temporary environment variable afterward. Do not accidentally migrate only your local development database.
- Redeploy backend and frontend from the same commit. Check /api/health, match updates and account metrics. Do not enable archival when old and new backend versions are mixed.
- Leave ARCHIVE_AFTER_DAYS and REDIS_URL unset for first deployment unless you already use Redis. Once the updated app works, use the archive dry run and optionally enable the archive policy.
- Schema migration is additive. If reverting to Phase 7 after archiving, disable archival and restore ALL archived fixtures with the Phase 8 CLI before running the old backend; it cannot read compressed fixtures. Do not drop match_archives while it contains deliveries.

No production hosting, Neon database or Gemini account was modified during development.
