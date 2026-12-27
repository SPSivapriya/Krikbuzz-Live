# Verification report

The Phase 10 overlay was extracted over a clean Phase 9 copy and checked using Node 24, disposable PostgreSQL, Redis and Chromium. The remote tests sampled the existing Render backend before this update. Phase 10 has not been deployed by this package.

| Environment                             | Clients | Delivery observations | 95th percentile | Maximum |
| --------------------------------------- | ------: | --------------------: | --------------: | ------: |
| Existing Render backend                 |      50 |                   300 |          140 ms |  145 ms |
| Existing Render backend                 |     100 |                   600 |          147 ms |  163 ms |
| Local Phase 10 live simulator           |      50 |                   300 |           18 ms |   19 ms |
| Local Phase 10 contract suite           |      50 |                13,500 |           11 ms |   66 ms |
| Local Phase 10 two processes with Redis |      50 |                   600 |            7 ms |    8 ms |
| Local Phase 10 two processes with Redis |     100 |                 1,200 |            9 ms |   17 ms |
| Local Phase 10 two processes with Redis |     500 |                 6,000 |           17 ms |   23 ms |

The live probe used six shared sequential deliveries after warmup, then disconnected and verified sequence order through replay and the next live ball. Both remote samples passed. The remote probe used an environment-specific proxy adapter and no browser Origin header. Values are receipt time minus the server timestamp and may include clock skew. These short runs cannot guarantee sustained latency, Vercel browser access or production capacity at 500 clients.

## Reproduce locally

Set TEST_DATABASE_URL to a disposable database. For two processes also set TEST_REDIS_URL to a disposable Redis instance. Never supply production credentials for tests. Run each command from the project root.

    npm test
    node phase7-test.mjs
    node test-runner.js phase7-postgres-test.mjs
    npm run test:phase8
    npm run test:phase9
    npm run test:phase10

All passed. Coverage includes auth, roles, scores, picks, chat limits, mocked AI responses and budget controls, replay, archives, WebSocket frame and origin checks, recovery across replicas and Phase 10 statistics. Chromium checks included signup, chat, prediction, Ask shortcuts, matching offline scorecard, reconnect and a 375-pixel layout.

## After deployment

- Run the live check in PHASE10.md with the actual production origin. Verify all three score cards update without refresh.
- On a supported phone install the PWA over HTTPS. Open Scorecard online before reloading offline. Storage eviction can remove the saved copy.
- Sign in and tap the bell. Grant permission and wait for a wicket in the selected stream. Check delivery with the app in the background. Use a valid CONTACT value on Render for Web Push.
- Allow the microphone, ask about boundaries and compare with typed input. Recognition depends on the browser and its voice service.
- Inspect Gemini-backed commentary, moderation and three highlights after an innings. Verify provider counters in System status. Test quota exhaustion only in staging.
- Review GitHub Actions results. Confirm the same commit is active on both hosts.

Real push delivery, physical microphone recognition, device installation, live Gemini calls and hosted CI remain unverified.
