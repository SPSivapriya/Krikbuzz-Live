# Phase 12 — Match history

Merge public/ into the Phase 11 public/ folder. Copy phase12-test.mjs and this guide beside package.json. Keep all other files. No dependency or database changes.

Run node phase12-test.mjs and npm start. Visit /history.html and choose Replay or Compare on a completed fixture. Reload the page if an older tab is open.

Replay loads one innings at a time in pages of 100 from the existing history API. The slider counts all deliveries. Overs count legal balls only. Use the arrow keys on the slider to step. The charts show the full innings including future overs, with the cursor on the selected over. Use the over breakdown for exact values and keyboard navigation. Compare uses the saved scorecard and distinguishes performances by innings number.

Replay needs an online connection to load the innings. Long Test innings may take longer. No changes to the live stream, database, deployment settings or GitHub workflow.

Local verification covered engine-generated delivery fixtures, mocked history API playback in headless Chromium at 375 and 1440 pixels, and the existing formats, analytics and Phase 11 tests. Verify a completed fixture against your own API after deploying.
