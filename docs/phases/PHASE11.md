# Krikbuzz Live — Phase 11 UI & Live Match Experience

This update builds on Phase 10 and the GitHub checks fix. It changes the frontend and adds a pure JavaScript test. There are no database migrations, new packages, API keys or hosting configuration changes.

## Install in VS Code

1. Stop the local server with Ctrl+C and back up or commit your current code.
2. Extract the ZIP into a temporary directory. Copy all contents into the existing project root containing server.js. Merge the public and .github directories. Replace matching files without deleting other files. Keep .env, node_modules and database settings.
3. Run npm start and open http://localhost:5000. Press Ctrl+F5. Close other tabs for this site if an older service worker remains active.
4. The top match cards, new On the field panel and three live insight cards should appear. Try the Dark button, Motion toggle, commentary filters and mobile navigation.

## Features

- Compact scoreboard with an illustrative animated overhead cricket pitch. Every fresh delivery drives a short outcome animation. The motion control is saved in the browser. Reduced-motion preferences are respected. No ball-tracking coordinates are invented.
- At the crease lists the active batsmen and striker, runs, balls and strike rate. The partnership uses the latest stored wicket and the current score. When a preceding wicket is outside the recent feed, it reports that limitation rather than guessing.
- Match situation provides current and required run rates, innings or chase progress, and format-aware balls remaining.
- Momentum uses the existing heuristic win estimate during a limited-overs chase. Test matches and first innings show a clear explanation instead of arbitrary percentages. The last five completed overs are shown only when available in the recent feed.
- Commentary filters select boundaries, wickets, extras or all recent balls. The full scorecard, overs, squads, graphs and stats remain accessible.
- Dark theme for match centre and history is remembered. Mobile bottom navigation provides direct links to live matches, predictions, leaderboard, fan zone and history.
- The existing simulator, authentication, predictions, AI, chat, notifications and offline scorecard are preserved.

## Test and release

Run node phase11-test.mjs for deterministic tests. The workflow runs this test alongside existing tests. Full regression tests still require a disposable TEST_DATABASE_URL. Never test against a production database.

Use VS Code Source Control to stage the changed files, or run:

    git add public/index.html public/history.html public/app.js public/experience.css public/match-experience.js public/theme.js public/sw.js phase11-test.mjs .github/workflows/ci.yml PHASE11.md
    git commit -m "Phase 11 interactive live match experience"
    git push

Check GitHub Actions, then ensure Render and Vercel serve the same new commit. Keep your ALLOWED_ORIGINS and backend URL unchanged. Check in an incognito window if an older version appears.

## Scope

This phase contains the UI and live match experience. Interactive historical replay, player profiles, fan polls and prediction achievements remain planned for later phases. The animation is a symbolic representation of simulated outcomes. Real push and microphone behavior still depend on browser permissions and device support.
