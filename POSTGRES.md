# Krikbuzz Live • Windows / VS Code PostgreSQL upgrade

This is an overlay for the original Node.js Krikbuzz Live ZIP or the version with History installed. It relies on the existing engine.js, test-seed.js and other public assets. This guide supersedes the SQLite instructions in README.md and UPGRADE.md. No paid service is required for local database use.

## 1. Protect your current project

Stop every old server with Ctrl+C. Close SQLite editors. Copy the entire project to a private backup folder, including .env, match.sqlite and any .sqlite-wal or .sqlite-shm files. Work in a second copy. Keep the old server stopped through the transfer. If you customized your code, compare files in VS Code before replacing them, especially package.json, server.js and public/index.html.

Extract the ZIP somewhere separate. Copy its contents into the folder containing your existing package.json. Merge public and migrations. Replace matching files only. Keep .env and your database. The ZIP has neither. Keep .env, backups/, *.sqlite*, *.dump and node_modules/ out of Git and public/. Use Node.js 24. In VS Code open Terminal > New Terminal (PowerShell).

    node -v
    npm ci

If PowerShell blocks npm.ps1 use npm.cmd instead of npm. Installation rebuilds node_modules using the included lockfile.

## 2. Choose ONE database

A. Already have PostgreSQL locally? In pgAdmin connect to your local server, right-click Databases, choose Create > Database, name it krikbuzz and save. Use a NEW empty database. In the project's .env add these lines once. Replace YOUR_PASSWORD with your PostgreSQL password and adjust the username and port as needed. Percent-encode special URL characters, for example @ becomes %40.

    DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/krikbuzz
    DB_POOL_MAX=10

B. Have Docker Desktop instead? Use the lines above, choose a long random alphanumeric local password, and add POSTGRES_PASSWORD=theSamePassword to .env. Start Docker Desktop, then run these commands. Wait until the database shows healthy.

    docker compose -f compose.postgres.yaml up -d
    docker compose -f compose.postgres.yaml ps

The named volume retains data. To pause, use docker compose -f compose.postgres.yaml stop. Never use down -v for a database you want to keep. The initial password applies only when creating a new volume.

C. Hosted PostgreSQL? Create an empty database dedicated to Krikbuzz. Paste the provider's direct PostgreSQL connection URL as DATABASE_URL in .env. Remote connections enforce verified TLS. If a private CA is needed, set DB_CA_FILE to its trusted PEM path. No local PostgreSQL installation is needed. Use a direct endpoint for migrations and import. Import sends your users and match data to this database, so verify the destination first.

Keep existing GEMINI_API_KEY, CONTACT and other app settings. The old DB variable is ignored. For a single local app leave REDIS_URL unset, FOLLOWER and MANUAL unset. Never put database credentials into browser code.

## 3. Move the data BEFORE first start

Check the location of your old SQLite database. If your old .env used DB=somewhere.sqlite, use that path instead. Do not create a blank SQLite file. Run each command separately and stop if any fails.

    npm run db:migrate
    npm run db:import -- --source "./match.sqlite"
    npm run db:verify

Only skip db:import if you intentionally want a fresh app without existing data. db:migrate creates the tables. db:import opens the old database read-only and makes a private snapshot in backups/. It understands the original plain JSON and the History v1 compressed deliveries. It rebuilds demo match and innings records, verifies all imported fields including existing history, and commits in one transaction. The source and snapshot contain private information. Keep them secure. A repeat import of unchanged data skips the copy. Each attempt creates another snapshot.

Check the reported delivery count against your old balls table before starting. The verify command checks sequence continuity and innings scores. If the target is occupied, use a different fresh database. Starting the app early writes configuration and a ball. Do not delete tables to fix this. If validation fails, keep the original untouched and inspect the failure before proceeding. A broken sequence or an incompatible schema requires investigation.

## 4. Run

    npm start

Visit http://localhost:5000 (or your PORT), sign in with an existing account, open /history.html and compare a completed match. Check /api/ready. New deliveries now go to PostgreSQL. There is no dual writing to SQLite. The demo still runs roughly every two seconds with five-over innings. Real sports feeds and T20/ODI/Test simulation are separate work. No admin dashboard is needed. The protected simulation endpoint and existing roles remain.

Inspect PostgreSQL with pgAdmin Query Tool if desired.

    SELECT count(*) AS deliveries, max(seq) AS latest FROM balls;
    SELECT id, status, result FROM matches ORDER BY id DESC LIMIT 10;
    SELECT match_id, team, runs, wickets, legal FROM innings ORDER BY id DESC LIMIT 10;

## Tests and deployment

Create a disposable database krikbuzz_test. Set TEST_DATABASE_URL in .env to its connection URL. Use a direct connection with CREATE SCHEMA permission. Run npm test with port 5189 free. Tests create and remove their own randomly named schemas. They simulate users, 50 connections, replay, history, invalid input and import. They do not contact an LLM or push provider.

For deployment use a long-running Node 24 web service with WebSocket upgrades, HTTPS and a persistent managed PostgreSQL database. Build with npm ci --omit=dev, release with npm run db:migrate and start with npm start. Optionally build the merged project using docker build -f Dockerfile.postgres -t krikbuzz . The image excludes SQLite imports. Run the one-time transfer privately from your merged project against the destination before starting any services. Use the hosting secret settings and /api/ready for readiness. Keep one simulator. For additional web replicas configure the same dedicated REDIS_URL on all and FOLLOWER=1 on replicas only. Budget pool connections per process. Enable managed backups and practice restoring to a separate database.

Recovery before cutover: stop the new service, open your private original project and restart its old server. Recovery after cutover: preserve the PostgreSQL database and recover it from a PostgreSQL backup if needed. The old SQLite copy cannot include later writes. Keep a maintenance window until your checks pass.
