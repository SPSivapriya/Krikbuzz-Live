# Krikbuzz Live • Phase 16

Apply this update over Phase 15. It contains changed files only. Back up any local edits to these files first.

1. Stop the local server with Ctrl+C. Extract the ZIP into a temporary folder.
2. Copy records.js, PHASE16.md and the public folder into the folder containing package.json. Merge public and replace matching files. Keep all other files, including .env.
3. Run `npm start`. No new dependencies or database migrations are required for this update.
4. Close all old Krikbuzz tabs and reopen the local app. Refresh once if the previous offline cache is still active.
5. Try registration and password visibility. Open the same live match in a second browser window with another fan account. React to the current delivery and watch both screens. Reduced motion or Motion off gives a still reaction. Voting closes when a match ends.
6. Try a player search under Teams and a format filter under History. Select a completed match to replay. The new format filter runs before pagination. The API accepts T20, ODI, Test and legacy T5.
7. For production, commit the changed public files and records.js to your connected Git branch. Check git status first and keep secrets out of Git. Verify Render has deployed records.js and Vercel has deployed the matching public files. The new filter needs the updated backend. If the two deploy automatically together, wait for both before testing. No environment changes are needed.

To roll back, restore the previous versions of the changed files, remove public/matchday.js and public/matchday.css and restart or redeploy both services.
