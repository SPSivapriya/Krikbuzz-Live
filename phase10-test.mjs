import assert from "node:assert/strict";
import { fresh, advance } from "./engine.js";
import { record } from "./records.js";
import { get, all, pool, tx } from "./db.js";
import { matchStats } from "./match-stats.js";
if (
  !/^kb_test_[a-f0-9]+$/.test(process.env.KB_TEST_SCHEMA) ||
  (await get("select current_schema() s")).s !== process.env.KB_TEST_SCHEMA
)
  throw Error("Use test-runner.js with a disposable TEST_DATABASE_URL");
try {
  const s = fresh();
  const ask = (q) => matchStats(q, s, "demo", all);
  const play = async (x) => record(advance(s, x));
  await tx(async () => {
    await play("Wd");
    assert.match(await ask("Best economy?"), /six legal/);
    assert.match(await ask("Last 5 overs?"), /No completed/);
    for (const n of [4, 6, 0, 0, 0, 0]) await play(n);
    assert.match(await ask("How many boundaries were scored?"), /2 boundaries/);
    assert.match(await ask("Which bowler has the best economy?"), /11.00/);
    for (let i = 0; i < 30; i++) await play(i === 0 ? "W" : 0);
    await play("Nb");
    assert.match(
      await ask("What happened in the previous five overs?"),
      /Total 0 runs and 1 wicket/,
    );
    assert.match(await ask("Compare both teams' performances."), /yet to bat/);
    assert.equal(await ask("Who will have the best economy tomorrow?"), null);
    assert.equal(await ask("How many boundaries in 2010?"), null);
    assert.match(
      await matchStats("Last 5 overs?", s, "odi-live", all),
      /unavailable/,
    );
  });
  console.log(
    "PASS PostgreSQL boundaries, economy, completed overs, team scores, unsupported questions and stream isolation",
  );
} finally {
  await pool.end();
}
