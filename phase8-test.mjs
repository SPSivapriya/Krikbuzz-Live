import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { get, all, run, tx, pool, verify } from "./db.js";
import { fresh, next, advance } from "./engine.js";
import { record } from "./records.js";
import {
  archiveCandidates,
  archiveMatch,
  restoreMatch,
  fixtureRows,
  streamBatch,
} from "./archive.js";
import WebSocket from "ws";
if (
  !/^kb_test_[a-f0-9]+$/.test(process.env.KB_TEST_SCHEMA) ||
  (await get("select current_schema() s")).s !== process.env.KB_TEST_SCHEMA
)
  throw Error("Use test-runner.js with disposable TEST_DATABASE_URL");
const redis = process.env.TEST_REDIS_URL || "",
  servers = [],
  clients = new Set();
let token = "";
const origin = (port) => "http://127.0.0.1:" + port;
async function req(path, body, status = 200, port = 5194, auth = token) {
  const r = await fetch(origin(port) + "/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + auth,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let v = await r.json();
  assert.equal(r.status, status, path + " " + JSON.stringify(v).slice(0, 100));
  return v;
}
async function boot(port, follower) {
  const proc = spawn(process.execPath, ["server.js"], {
    env: {
      ...process.env,
      PORT: String(port),
      MANUAL: "1",
      FOLLOWER: follower ? "1" : "0",
      REDIS_URL: redis,
      REDIS_CHANNEL: "phase8-" + process.env.KB_TEST_SCHEMA,
      AI_MODE: "off",
      GEMINI_API_KEY: "",
      ARCHIVE_AFTER_DAYS: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  servers.push(proc);
  let log = "";
  proc.stderr.on("data", (d) => (log += String(d)));
  proc.stdout.on("data", (d) => (log += String(d)));
  for (let i = 0; i < 150; i++) {
    if (proc.exitCode !== null) throw Error("server exited " + log);
    if (
      await fetch(origin(port) + "/api/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      return;
    await sleep(50);
  }
  throw Error("not ready " + log);
}
async function connect(seq, port = 5194, measure = false) {
  const c = new WebSocket(
    "ws://127.0.0.1:" + port + "/ws?matchId=demo&since=" + seq,
  );
  clients.add(c);
  c.n = seq;
  c.latencies = [];
  c.failure = null;
  c.on("message", (raw) => {
    const m = JSON.parse(raw);
    if (m.type === "ball") {
      if (m.seq !== c.n + 1)
        c.failure = "sequence " + m.seq + " expected " + (c.n + 1);
      c.n = m.seq;
      if (measure) c.latencies.push(Date.now() - m.time);
    } else if (m.type === "chat") c.chat = m.text;
  });
  await once(c, "open");
  return c;
}
async function waitFor(test, ms = 10000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (test()) return;
    await sleep(20);
  }
  throw Error("Timed out waiting for events");
}
try {
  // Complete a 20-over match, then start another. Preserve all original JSON.
  let s = fresh("T20", 1, 1);
  await tx(async () => {
    while (!s.done) await record({ ...advance(s, 1), stream: "demo" });
    s = next(s);
    while (!s.done) await record({ ...advance(s, 6), stream: "demo" });
    s = fresh("T20", 2, 3, s.seq, [], "India", ["India", "Australia"]);
    for (let i = 0; i < 8; i++)
      await record({ ...advance(s, 1), stream: "demo" });
  });
  await run(
    "update matches set completed=? where id=1",
    Date.now() - 8 * 86400000,
  );
  await boot(5194, false);
  const allBefore = (await req("matches/demo/balls?since=0")).balls;
  const before = await req("history/matches/1");
  const page = await req("history/matches/1/balls?limit=15");
  const analytics = await req("matches/demo/analytics?matchId=1");
  const orig = await fixtureRows(1);
  const first = before.innings[0];
  const profilePath =
    "history/players/" +
    encodeURIComponent(first.team) +
    "/" +
    encodeURIComponent(first.players[0].name) +
    "/stats?format=" +
    before.format;
  const profileStats = await req(profilePath);
  assert.ok(profileStats.cards.some((c) => c.id === 1));
  assert.deepEqual(
    (await archiveCandidates(7)).map((x) => x.id),
    [1],
  );
  assert.equal(await archiveMatch(2, 0), null);
  const packed = await archiveMatch(1, 7);
  assert.ok(packed.rawBytes > packed.compressedBytes);
  assert.equal(await archiveMatch(1, 7), null);
  assert.deepEqual(await fixtureRows(1), orig);
  assert.deepEqual((await req("matches/demo/balls?since=0")).balls, allBefore);
  assert.deepEqual(await req("history/matches/1"), before);
  assert.deepEqual(await req(profilePath), profileStats);
  assert.deepEqual(await req("history/matches/1/balls?limit=15"), page);
  assert.deepEqual(await req("matches/demo/analytics?matchId=1"), analytics);
  const replay = await connect(4);
  await waitFor(() => replay.n === s.seq);
  assert.equal(replay.failure, null);
  assert.equal((await verify()).n, s.seq);
  assert.deepEqual(await streamBatch("demo", 5, 11), orig.slice(5, 11));
  assert.equal(await restoreMatch(1), true);
  assert.deepEqual(await fixtureRows(1), orig);
  assert.equal(await archiveMatch(1, 7).then((x) => x.balls), orig.length);
  assert.equal(
    await get("select count(*) n from balls where match_id=1").then((x) => x.n),
    0,
  );
  console.log(
    "PASS archive dry run, checksum, hot/cold replay, historical scorecard and analytics, restore",
  );
  console.log(
    "Compression:",
    packed.rawBytes,
    "=>",
    packed.compressedBytes,
    "bytes (raw JSON vs gzip)",
  );
  replay.terminate();
  clients.delete(replay);
  await req("admin/ai/usage", undefined, 401);
  const fan = await req("auth/signup", {
    name: "Scale fan",
    email: "scale@example.org",
    password: "test123456",
  });
  token = fan.token;
  await req("admin/ai/usage", undefined, 403);
  await req("admin/database/stats", undefined, 403);
  await run("update users set role='admin' where email=?", "scale@example.org");
  const stats = await req("admin/database/stats");
  assert.equal(stats.archivedBalls, orig.length);
  assert.equal(stats.balls, allBefore.length + 2);
  const ai = await req("admin/ai/usage?stream=demo");
  assert.equal(ai.mode, "off");
  assert.equal(ai.redis, !!redis);
  if (redis) await boot(5195, true);
  let high = s.seq;
  for (const count of [50, 100, 500]) {
    const group = await Promise.all(
      Array.from({ length: count }, (_, j) =>
        connect(high, redis && j % 2 ? 5195 : 5194, true),
      ),
    );
    await sleep(100);
    const start = high;
    for (let i = 0; i < 12; i++) {
      const b = await req("matches/demo/simulate", {});
      high = b.seq;
      await waitFor(() => group.every((c) => c.n === high));
    }
    const timings = group.flatMap((c) => c.latencies).sort((a, b) => a - b);
    assert.equal(timings.length, count * 12);
    assert.ok(group.every((c) => !c.failure));
    assert.ok(timings.at(-1) < 1000, "Real-time latency exceeded 1 second");
    console.log(
      "PASS",
      count + " clients",
      high - start + " balls",
      timings.length + " deliveries",
      "p95",
      timings[Math.floor(timings.length * 0.95)] + "ms",
      "max",
      timings.at(-1) + "ms",
      redis ? "across two Redis instances" : "single instance",
    );
    for (const c of group) {
      c.terminate();
      clients.delete(c);
    }
  }
  const r = await connect(high - 4, redis ? 5195 : 5194);
  const b = await req("matches/demo/simulate", {});
  high = b.seq;
  await waitFor(() => r.n === high);
  assert.equal(r.failure, null);
  if (redis) {
    const chat = await req(
      "matches/demo/chat",
      { text: "Good match!" },
      200,
      5194,
    );
    await waitFor(() => r.chat === chat.text);
    // Store a committed delivery without publishing to simulate a lost Redis event.
    let st = (
      await get(
        "select data from balls where stream='demo' order by seq desc limit 1",
      )
    ).data.score;
    const missed = { ...advance(st, 0), stream: "demo" };
    await tx(() => record(missed));
    await waitFor(() => r.n === missed.seq, 5000);
    assert.equal(r.failure, null);
    console.log(
      "PASS two-instance chat and recovery of a committed but unpublished ball",
    );
  }
  console.log("PASS permissions, monitoring, reconnect while live");
} finally {
  for (const c of clients) c.terminate();
  await Promise.all(
    servers.map(async (p) => {
      if (p.exitCode !== null) return;
      const done = once(p, "exit");
      p.kill("SIGTERM");
      const kill = setTimeout(() => p.kill("SIGKILL"), 12000);
      await done;
      clearTimeout(kill);
    }),
  );
  await pool.end();
}
