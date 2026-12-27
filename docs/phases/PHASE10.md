# Krikbuzz Live • Phase 10

## Update in VS Code on Windows

1. Stop the server with Ctrl+C. Keep a backup of the working Phase 9 code. Compare any files you edited yourself before replacing them.
2. Extract the ZIP to a temporary folder. Copy its contents into the existing directory containing server.js and package.json. Merge folders including public, docs and .github. Keep all other files, including .env. The ZIP has no credentials, database files or dependencies.
3. From that folder run `npm start` with Node 24 or later. Working Phase 9 installations need no new packages, environment variables or migrations. Use a separate development database if production is running.
4. Open http://localhost:5000 or your configured port. Close older tabs and reopen to activate the updated offline cache. Click Scorecard while online, wait for the batting table, then test offline. Only a previously viewed card matching the saved delivery can be restored. Browser storage limits apply.
5. Sign in and try Best economy, Last 5 overs, Boundaries and Compare teams. The six-legal-ball minimum for bowling economy is a display choice. Last 5 overs excludes any unfinished over. Team comparison lists innings, including multiple Test innings. Answers use stored facts without calling Gemini for those specific questions.

## Release

Check `git status --short` and `git diff`. Stage the files from this ZIP in VS Code Source Control, excluding local secrets. Commit to your deployment branch through your normal review process. Check the GitHub Actions verify job. Release both Render and Vercel from the same commit. Keep ALLOWED_ORIGINS equal to your production frontend origin. The existing backend hostname is preserved. Check both services finished deploying before testing.

With the app running, use a second PowerShell terminal. Start with one connection. Replace the example frontend address with the actual origin to check browser origin handling.

    npm run check:live -- http://localhost:5000 1
    npm run check:live -- https://krikbuzz-live-backend-z5uj.onrender.com 1 https://example.vercel.app
    npm run check:live -- https://krikbuzz-live-backend-z5uj.onrender.com 50 https://example.vercel.app

Run only against your own service within its hosting limits. The script opens read-only sockets, checks six common deliveries, disconnects and compares sequence continuity on replay. It needs an active simulator and synchronized clocks. A 403 suggests checking ALLOWED_ORIGINS. If it times out, inspect Render logs, service availability and the feed age in System status. For offline errors, first visit online and verify the service worker has installed.

Rollback by restoring the previous code and redeploying both services. Close all tabs before reopening. No schema rollback is needed.

See [submission notes](docs/phase10/README.md) and [test report](docs/phase10/TESTS.md).
