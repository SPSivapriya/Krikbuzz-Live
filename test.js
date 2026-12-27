import "./analytics-test.js";
import { groupInnings } from "./public/analytics.js";
import "./formats-test.js";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import WebSocket from "ws";
import { advance, fresh, points, bucket, facts } from "./engine.js";
if (!process.env.KB_TEST_SCHEMA) throw Error("Use npm test");
let dir = mkdtempSync(join(tmpdir(), "kb-")),
  proc,
  clients = [],
  token = "",
  email = "fan@example.org",
  password = "testing123";
async function boot() {
  proc = spawn(process.execPath, ["--import", "./test-seed.js", "server.js"], {
    env: {
      ...process.env,
      DB: join(dir, "test.db"),
      PORT: "5189",
      MANUAL: "1",
      FOLLOWER: "0",
      REDIS_URL: "",
      GEMINI_API_KEY: "",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await Promise.race([
    once(proc.stdout, "data"),
    once(proc, "exit").then(() => {
      throw Error("start failed");
    }),
  ]);
}
async function stop() {
  let p = once(proc, "exit");
  proc.kill();
  await p;
}
async function req(path, body, status = 200) {
  let r = await fetch(
    "http://127.0.0.1:5189/api/" +
      (path.includes("/") || path === "health" || path === "matches"
        ? path
        : "matches/demo/" + path),
    {
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + token,
      },
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
    },
  );
  let data = await r.json();
  assert.equal(r.status, status, path + JSON.stringify(data).slice(0, 80));
  return data;
}
let latencies = [];
async function connect(n, measure = true, stream = "demo") {
  let c = new WebSocket(
    "ws://127.0.0.1:5189/ws?matchId=" + stream + "&since=" + n,
  );
  clients.push(c);
  c.n = n;
  c.on("message", (msg) => {
    let m = JSON.parse(msg);
    if (m.type === "ball") {
      assert.equal(m.stream ?? "demo", stream);
      assert.equal(m.seq, ++c.n);
      if (measure) latencies.push(Date.now() - m.time);
    } else if (m.type === "chat") c.chat = m.text;
  });
  await once(c, "open");
  return c;
}
try {
  let s = fresh();
  for (let v of ["Wd", "Nb", 1, 2, 4, 6, 0, "W"]) advance(s, v);
  assert.equal(s.overs, "1.0");
  assert.equal(s.runs, 15);
  assert.equal(s.wickets, 1);
  assert.equal(s.rate, "15.00");
  for (let [i, x] of [5, 6, 11].entries())
    for (let [j, y] of [0, 10, 12].entries())
      assert.equal(points(bucket(x), bucket(y)), [10, 3, 0][Math.abs(i - j)]);
  await boot();
  assert.deepEqual(await req("health"), { status: "ok" });
  let user = { email, password, name: "Fan", role: "admin" };
  let a = await req("auth/signup", user);
  assert.equal(a.user.role, "fan");
  await req("auth/signup", user, 409);
  await req("auth/login", { email, password: "badpassword" }, 401);
  await req("simulate", {}, 401);
  token = (await req("auth/login", user)).token;
  await req("simulate", {}, 403);
  let pick = { innings: 1, over: 2, bucket: "6-10" };
  await req("predictions", { ...pick, over: 1 }, 409);
  await req("predictions", pick);
  await req("predictions", pick, 409);
  await req("chat", { text: "idiot" }, 422);
  for (let i = 0; i < 4; i++) await req("chat", { text: "Nice game" });
  await req("chat", { text: "Hello" }, 429);
  assert.equal(
    (await req("ask", { question: "Who is the top scorer?" })).answer,
    facts((await req("matches")).matches[0]).top,
  );
  assert.match(
    (await req("ask", { question: "Who will win?" })).answer,
    /can’t/,
  );
  await stop();
  execFileSync(process.execPath, ["server.js", "promote", email], {
    env: { ...process.env, DB: join(dir, "test.db") },
  });
  await boot();
  let n = (await req("matches")).matches[0].seq;
  assert.equal(n, 1);
  await Promise.all(Array.from({ length: 50 }, () => connect(n)));
  let last;
  for (let i = 0; i < 270; i++) last = await req("simulate", {});
  await sleep(120);
  assert.equal(latencies.length, 13500);
  assert.ok(Math.max(...latencies) < 1000);
  assert.ok(last.innings >= 3);
  const completed = (await req("history/matches?page=1&limit=1")).matches[0];
  const full = await req("analytics?matchId=" + completed.id);
  assert.equal(full.matchId, completed.id);
  assert.ok(full.balls.length > 80);
  const sums = groupInnings(full.balls, full.squads);
  for (const [j, i] of sums.entries()) {
    assert.equal(i.runs, completed.innings[j].runs);
    assert.equal(i.legal, completed.innings[j].legal);
    assert.equal(i.wickets, completed.innings[j].wickets);
  }
  assert.ok(Object.values(full.squads).every((s) => s.length === 11));
  await req(
    "matches/odi-live/analytics?matchId=" + completed.id,
    undefined,
    404,
  );
  await req("analytics?matchId=-1", undefined, 400);
  const now = await req("analytics");
  assert.equal(now.matchId, last.score.matchId);
  assert.equal(now.balls.at(-1).seq, last.seq);
  console.log(
    "PASS full fixture analytics, >80 deliveries, innings totals, match isolation",
  );
  assert.equal(completed.innings.length, 2);
  assert.equal((await req("history/matches/M1")).result, completed.result);
  assert.equal((await req("history/matches/1/balls?limit=3")).balls.length, 3);
  assert.equal(
    (await req("ask", { question: "Who won the previous match?" })).answer,
    completed.result,
  );
  assert.equal((await req("admin/database/stats")).balls, 273);
  assert.ok((await req("matches/demo")).balls.length);
  let replay = await connect(4, false);
  token = (await req("auth/signup", { ...user, email: "second@example.org" }))
    .token;
  await req("chat", { text: "Four!" });
  await sleep(350);
  assert.equal(replay.n, 271);
  assert.equal(replay.chat, "Four!");
  let rows = (await req("balls?since=4")).balls;
  assert.equal(rows.length, 267);
  for (const bad of ["0", "501", "-1", "1.2", "1&limit=2"])
    await req("balls?since=0&limit=" + bad, undefined, 400);
  let cursor = 4;
  const pages = [];
  for (let i = 0; i < 10; i++) {
    const page = await req("balls?since=" + cursor + "&limit=51");
    assert.ok(page.balls.length <= 51);
    pages.push(...page.balls.map((b) => b.seq));
    assert.equal(page.next, pages.at(-1));
    cursor = page.next;
    if (!page.hasMore) break;
  }
  assert.deepEqual(
    pages,
    rows.map((b) => b.seq),
  );
  let over = rows.find((b) => b.innings === 1 && b.over === 2 && b.complete);
  assert.equal(
    (await req("leaderboard")).leaderboard[0].points,
    points(pick.bucket, bucket(over.total)),
  );
  const active = (await req("matches")).matches;
  assert.deepEqual(
    active.map((s) => s.id),
    ["demo", "odi-live", "test-live"],
  );
  assert.equal(new Set(active.flatMap((s) => s.sides)).size, 6);
  assert.equal(active[0].format, "T20");
  assert.ok(active[0].matchId > 1);
  const [odi, test] = active.slice(1);
  assert.equal(odi.format, "ODI");
  assert.equal(test.format, "Test");
  assert.equal(odi.seq, 1);
  assert.equal(test.seq, 1);
  const o = await connect(0, false, odi.id),
    t = await connect(0, false, test.id);
  await req("matches/odi-live/chat", { text: "ODI only" });
  await req("matches/test-live/chat", { text: "Test only" });
  await req(
    "matches/odi-live/predictions",
    { ...pick, innings: test.innings },
    409,
  );
  await Promise.all(
    [odi, test].map((m) =>
      req("matches/" + m.id + "/predictions", { ...pick, innings: m.innings }),
    ),
  );
  assert.equal((await req("matches/odi-live")).picks.length, 1);
  assert.equal((await req("matches/test-live")).picks.length, 1);
  assert.equal((await req("matches/demo")).picks.length, 0);
  token = (await req("auth/login", user)).token;
  await Promise.all(
    [odi, test].map(async (m) => {
      for (let i = 0; i < 15; i++)
        await req("matches/" + m.id + "/simulate", {});
      const deliveries = (await req("matches/" + m.id + "/balls?since=0"))
        .balls;
      const completed = deliveries.find((b) => b.over === 2 && b.complete);
      assert.equal(
        (await req("matches/" + m.id + "/leaderboard")).leaderboard[0].points,
        points(pick.bucket, bucket(completed.total)),
      );
      assert.equal(
        (
          await req("matches/" + m.id + "/ask", {
            question: "Who is the top scorer?",
          })
        ).answer,
        facts(deliveries.at(-1).score).top,
      );
    }),
  );
  await sleep(100);
  assert.equal(t.n, 16);
  assert.equal(o.n, 16);
  assert.equal(replay.n, 271);
  assert.equal(t.chat, "Test only");
  assert.equal(o.chat, "ODI only");
  assert.equal(replay.chat, "Four!");
  const missed = await connect(3, false, test.id);
  await req("matches/test-live/simulate", {});
  await sleep(100);
  assert.equal(missed.n, 17);
  assert.equal(o.n, 16);
  console.log(
    "PASS stream isolation, squads, parallel predictions, Q&A, replay during live update",
  );
  console.log(
    "PASS scoring, auth, roles, restart, picks, leaderboard, chat, Q&A, replay, demo loops",
  );
  console.log(
    "50 clients × 270 deliveries: max",
    Math.max(...latencies),
    "ms, p95",
    latencies.sort((a, b) => a - b)[12825],
    "ms",
  );
} finally {
  clients.forEach((c) => c.terminate());
  if (proc?.exitCode == null && proc?.signalCode == null) await stop();
  rmSync(dir, { recursive: true, force: true });
}
