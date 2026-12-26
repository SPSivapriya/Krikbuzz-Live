import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { run, pool } from "./db.js";
if (!process.env.KB_TEST_SCHEMA)
  throw Error("Run through test-runner.js in an isolated test database");
const child = spawn(process.execPath, ["server.js"], {
  env: {
    ...process.env,
    PORT: "5194",
    MANUAL: "1",
    FOLLOWER: "0",
    REDIS_URL: "",
    AI_MODE: "off",
    GEMINI_API_KEY: "",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
const base = "matches/demo/";
async function call(route, token = "", body, status = 200) {
  const r = await fetch("http://127.0.0.1:5194/api/" + route, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const d = await r.json();
  assert.equal(r.status, status, JSON.stringify(d).slice(0, 90));
  return d;
}
try {
  await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(() => {
      throw Error("Server exited");
    }),
  ]);
  const { token, user } = await call("auth/signup", "", {
    email: "fan14@example.org",
    name: "Fan14",
    password: "testpass14",
  });
  const s = (await call("matches")).matches.find((m) => m.id === "demo");
  await call(base + "fan", "", undefined, 401);
  const vote = { match: s.matchId, choice: s.sides[0], kind: "vote" };
  await call(base + "crowd", "", vote, 401);
  await call(base + "crowd", token, vote);
  await call(base + "crowd", token, vote, 409);
  const reaction = {
    match: s.matchId,
    ball: s.seq,
    choice: "🔥",
    kind: "react",
  };
  await call(base + "crowd", token, { ...reaction, ball: 0 }, 409);
  await call(base + "crowd", token, reaction);
  await call(base + "crowd", token, reaction, 409);
  assert.equal((await call(base + "crowd")).votes[0].mine, false);
  assert.equal((await call("matches/odi-live/crowd")).votes.length, 0);
  await call("fan/favourite", token, { team: "unknown" }, 400);
  await call("fan/favourite", token, { team: "India" });
  for (const [i, p] of [3, 0, 10, 10, 10, -1, null].entries())
    await run(
      "insert into picks values(?,?,?,'6-10',?)",
      user.id,
      s.innings,
      i + 1,
      p,
    );
  const d = await call(base + "fan", token);
  assert.deepEqual(
    [
      d.favourite,
      d.played,
      d.wins,
      d.streak,
      d.best,
      d.points,
      d.history.length,
    ],
    ["India", 5, 3, 3, 3, 33, 7],
  );
  assert.equal((await call("matches/odi-live/fan", token)).played, 0);
  console.log(
    "PASS Phase 14 fan statistics, isolation, favourites, polls and reactions",
  );
} finally {
  child.kill();
  await pool.end();
}
