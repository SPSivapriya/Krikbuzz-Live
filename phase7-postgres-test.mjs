import assert from "node:assert/strict";
import { createMatchAI } from "./phase7/ai.mjs";
import { get, all, run, tx, pool } from "./db.js";
import { advance, fresh, facts } from "./engine.js";
import { record } from "./records.js";
import { setTimeout as wait } from "node:timers/promises";
if (
  !/^kb_test_[a-f0-9]+$/.test(process.env.KB_TEST_SCHEMA) ||
  (await get("select current_schema() s")).s !== process.env.KB_TEST_SCHEMA
)
  throw Error("Run via test-runner.js in a disposable database");
let n = 0,
  events = [];
const deps = {
  get,
  all,
  run,
  tx,
  facts,
  env: {
    GEMINI_API_KEY: "mock",
    AI_DAILY_LIMIT: "3",
    AI_COMMENTARY_DAILY: "1",
    AI_BATCH_SIZE: "6",
  },
  digest: (t) => t,
  emit: (m) => events.push(m),
  request: async (_, opts) => {
    n++;
    const data = JSON.parse(JSON.parse(opts.body).contents[0].parts[0].text);
    const text = Array.isArray(data)
      ? JSON.stringify(data.map((x) => ({ id: x.id, line: "Four for {bat}!" })))
      : "ALLOW";
    return {
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }),
    };
  },
};
try {
  const a = createMatchAI(deps),
    b = createMatchAI(deps),
    s = fresh();
  for (let i = 0; i < 6; i++) {
    const d = { ...advance(s, 4), stream: "demo" };
    await tx(() => record(d));
    a.enqueue(d);
  }
  for (let i = 0; i < 100 && events.length < 6; i++) await wait(20);
  assert.equal(events.length, 6);
  assert.equal(
    (await get("select count(*) n from balls where data->>'ai'='true'")).n,
    6,
  );
  assert.equal(await a.answer("last over", s), "Over 1: 24 runs.");
  await Promise.all(
    Array.from({ length: 15 }, (_, i) =>
      (i % 2 ? a : b).moderate("Hello " + i),
    ),
  );
  assert.equal(n, 3);
  assert.equal((await createMatchAI(deps).usage()).total, 3);
  console.log(
    "PASS PostgreSQL persistence, six commentary events, shared caps under concurrency",
  );
} finally {
  await pool.end();
}
