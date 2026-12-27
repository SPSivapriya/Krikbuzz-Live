# Phase 13 — Teams and players

Merge this patch over Phase 12. Preserve other public files. Run node phase13-test.mjs and npm start. Open /profiles.html or Teams & players above the live cards. Test the links in Squads, Scorecard and History.

This frontend uses the existing same-origin history endpoints. No database, environment, CI or dependency change. Deploy the merged public folder. Online access is required for history. The directory matches the simulator roster at build time. Re-run the roster test if engine.js changes.

Team records load 50 completed fixtures at a time. Player records fetch up to five scorecards sequentially per batch. Load more until the full-history label appears for the current filters. The latest five included records use the existing history API order. Changing page resets the loaded set. The match count describes team fixtures, not confirmed player appearances. Batting innings count batters who faced a ball, scored, or were dismissed. A zero-ball non-striker who never batted is excluded. Test innings are combined for rates. Head-to-head filters use opponents recorded in the innings.

Checks used simulator data and mock history responses in Chromium at widths 375 and 1440. Verify the deployed API separately.
