import { createMatchAI } from "./phase7/ai.mjs";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
let saved,
  calls = 0,
  posts = [],
  events = [],
  reply = "ALLOW",
  status = 200;
const deps = {
  env: {
    GEMINI_API_KEY: "fake",
    AI_BATCH_SIZE: "2",
    AI_DAILY_LIMIT: "10",
    AI_RPM: "10",
  },
  tx: (fn) => fn(),
  get: async () => ({ data: structuredClone(saved) }),
  run: async (sql, v) => {
    if (sql.startsWith("insert into config")) saved = structuredClone(v);
    if (sql.startsWith("update balls")) posts.push(v);
    return { rowCount: 1 };
  },
  emit: (m) => events.push(m),
  digest: (x) => x,
  facts: () => ({ unknown: "unknown", score: "42/2" }),
  request: async () => {
    calls++;
    return {
      ok: status === 200,
      status,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: reply }] } }],
      }),
    };
  },
};
const a = createMatchAI(deps);
assert.equal(await a.answer("Current score?", {}), "42/2");
assert.equal(await a.moderate("1 d 1 0 t"), "BLOCK");
assert.equal(calls, 0);
const ball = (seq) => ({
  seq,
  stream: "demo",
  innings: 1,
  x: 4,
  batter: "A",
  bowler: "B",
  runs: 4,
  score: {},
});
reply = JSON.stringify([
  { id: 1, line: "Four for {bat}!" },
  { id: 2, line: "Six for {bat}!" },
]);
a.enqueue(ball(1));
assert.equal(calls, 0);
a.enqueue(ball(2));
await wait(20);
assert.equal(calls, 1);
assert.equal(events.length, 1);
assert.equal(posts[0].commentary, "Four for A!");
reply = "BLOCK";
assert.equal(await a.moderate("test chat"), "BLOCK");
assert.equal(await a.moderate("test chat"), "BLOCK");
assert.equal(calls, 2);
reply = "999";
assert.equal(await a.answer("Random?", {}), "unknown");
status = 429;
assert.equal(await a.moderate("Hi"), "ALLOW");
const count = calls;
assert.equal(await a.moderate("Hey"), "ALLOW");
assert.equal(calls, count);
const full = createMatchAI({ ...deps, env: { ...deps.env, AI_MODE: "full" } });
assert.equal(await full.moderate("more"), "UNAVAILABLE");
assert.equal((await full.usage()).total, count);
saved = undefined;
status = 200;
reply = "ALLOW";
const limited = createMatchAI({
  ...deps,
  env: { ...deps.env, AI_DAILY_LIMIT: "1" },
});
await limited.moderate("a");
await limited.moderate("b");
assert.equal(calls, count + 1);
console.log(
  "PASS grouped commentary, invalid output, local answers, disguised abuse, moderation cache, quota limits, cooldown and restart",
);
