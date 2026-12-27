# Krikbuzz Live — Phase 6 update

## Apply to your existing project (Windows / VS Code)

This is an overlay for the **three-match PostgreSQL version (Phase 5)**. It is not a standalone application.

1. Stop the running server with Ctrl+C.
2. Make a backup of your existing project folder (or commit your changes in Git).
3. Extract this ZIP directly into the project root containing server.js, engine.js, package.json and public/. Allow replacements when asked. Do not put the ZIP contents inside another phase6 folder.
4. Keep your existing .env, DATABASE_URL and Gemini key. They are not in this ZIP.
5. From the VS Code terminal in the project root:
   ```powershell
   npm start
   ```
6. Open http://localhost:5000 (or your configured PORT). If old cached frontend files appear, press Ctrl+F5; if needed close all app tabs and reopen.
7. Select any of the three match cards, then Scorecard, Overs, Squads, Stats or Graphs. Select an innings from the dropdown to inspect it.

No new dependencies, tables, database migration or data deletion are needed. Your existing Neon PostgreSQL data, auth, scores, predictions and chat are preserved. Keep your normal deployment environment variables and Docker setup.

## What's new

- Full match scorecard from the complete delivery log rather than only recent commentary.
- Batting runs, balls, fours, sixes, strike rate, dismissal/active status and yet-to-bat list.
- Bowling overs, maidens, conceded runs, wickets and economy; extras breakdown; falls of wickets and partnership runs.
- Innings selector for current and completed innings in the selected fixture.
- Simulated playing XIs with assigned roles (C, VC, WK).
- Over-by-over delivery history, player statistics, Manhattan chart with wicket markers, cumulative worm, run-rate trend and partnership bars.
- A clearly labeled, uncalibrated limited-overs chase win estimate; decisive results show final certainty. No misleading live Test or first-innings probability.
- FOUR, SIX, WICKET, fifty, century and result celebrations; reduced-motion support.
- Loading and retry UI, accessible chart data tables and responsive layouts.

## How it works

GET /api/matches/:stream/analytics?matchId=<fixtureId> returns only one fixture's ordered, compact deliveries and simulated squads. Omit matchId for the current fixture. The existing match_balls index supports the lookup. The page loads this only when an advanced tab is opened, then adds sequenced WebSocket deliveries; an overlap between the HTTP response and the socket is deduplicated by seq. Reconnect or fixture change fetches a fresh snapshot. All numbers come from the stored delivery outcomes; no AI or additional database writes are required.

The simulator's existing rule set determines scorekeeping: wides and no-balls add extras and no legal ball, all recorded wickets are bowler-credited, and a maiden is a six-legal-ball over conceding zero runs. Exact dismissal type is not stored, so it is not invented. Teams and playing XI are fictional/demo rosters; this update does not connect a real cricket data provider. Archived History remains available as before. Full advanced analytics need an online fixture snapshot; the existing offline recent scorecard remains cached.

## Tests

No database needed:
```powershell
node analytics-test.js
```

Full suite (requires a separate disposable PostgreSQL TEST_DATABASE_URL, never point it at production):
```powershell
$env:TEST_DATABASE_URL="postgresql://...your-test-database..."
npm test
```

The test runner creates temporary schemas and removes them. Tested locally with isolated PostgreSQL: existing contract tests, match history/import, 50 concurrent WebSocket clients receiving 270 deliveries each, stream isolation, fixture analytics over 80 deliveries, prior innings totals, 2,700-ball Test innings, extras/maidens/partnerships/milestones. Browser smoke test verified all six tabs, innings selection, squads, mobile overflow, match switching, live score changes and reconnect. No external Gemini API key or production deployment was used for these tests.

## Files

- engine.js: expose fictional squad metadata.
- server.js: new read-only analytics endpoint; existing APIs unchanged.
- public/app.js, index.html: connect new tabs to fixture and socket state.
- public/analytics.js: pure statistics and estimate functions.
- public/analytics-view.js, analytics.css: responsive scorecard and chart views.
- public/sw.js: versioned frontend cache.
- analytics-test.js, test.js: new unit and integration coverage.
- PHASE6.md: instructions and explanation.
