import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import WebSocket from "ws";
import { get, run, pool } from "./db.js";
if (
  !/^kb_test_[a-f0-9]+$/.test(process.env.KB_TEST_SCHEMA) ||
  (await get("select current_schema() s")).s !== process.env.KB_TEST_SCHEMA
)
  throw Error("Use npm run test:phase9 with a disposable database");
const host = "127.0.0.1:5198",
  origin = "https://example.test";
let token = "",
  child;
const request = (path, body, headers = {}) =>
  fetch("http://" + host + "/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      origin,
      authorization: "Bearer " + token,
      "content-type": "application/json",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  });
async function check(status, ...args) {
  const r = await request(...args);
  assert.equal(r.status, status, args[0]);
  return r;
}
function socket(since = 0, site = origin) {
  const c = new WebSocket("ws://" + host + "/ws?matchId=demo&since=" + since, {
    origin: site,
    handshakeTimeout: 3000,
  });
  c.on("error", () => {});
  return c;
}
try {
  await run(
    "insert into users(name,email,hash,salt,role) values('Test','old@example.org',?,'salt','fan')",
    Buffer.from("unused"),
  );
  await run("insert into sessions select 'old',id,1 from users");
  await run("insert into limits select id,1 from users");
  child = spawn(process.execPath, ["server.js"], {
    env: {
      ...process.env,
      PORT: "5198",
      NODE_ENV: "production",
      TRUST_PROXY_HOPS: "0",
      MANUAL: "1",
      FOLLOWER: "0",
      REDIS_URL: "",
      GEMINI_API_KEY: "",
      AI_MODE: "off",
      ARCHIVE_AFTER_DAYS: "",
      ALLOWED_ORIGINS: origin,
    },
    stdio: "inherit",
  });
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw Error("server stopped");
    if (
      await request("health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await wait(75);
  }
  await check(404, "missing");
  for (const name of ["", "a".repeat(33), "x\ny"]) {
    await check(400, "auth/signup", {
      email: "invalid@example.org",
      name,
      password: "sample-pass",
    });
  }
  const health = await check(200, "health");
  assert.deepEqual(await health.json(), { status: "ok" });
  assert.equal(health.headers.get("access-control-allow-origin"), origin);
  assert.equal(health.headers.get("x-content-type-options"), "nosniff");
  assert.match(
    health.headers.get("content-security-policy"),
    /frame-ancestors 'none'/,
  );
  await check(200, "ready");
  await check(403, "health", undefined, { origin: "https://other.test" });
  await check(400, "auth/signup", "{");
  await check(413, "auth/signup", { name: "a".repeat(9000) });
  await check(400, "matches/demo/balls?since=1&since=2");
  assert.equal((await get("select count(*) n from sessions")).n, 0);
  assert.equal((await get("select count(*) n from limits")).n, 0);
  const user = {
    email: "fan@example.org",
    password: "test-pass-9",
    name: "Test fan",
    role: "admin",
  };
  const signup = await (await check(200, "auth/signup", user)).json();
  assert.equal(signup.user.role, "fan");
  token = signup.token;
  await check(403, "matches/demo/simulate", {});
  await check(403, "admin/ai/usage");
  await check(400, "matches/demo/push", {
    endpoint: "https://bad.test/",
    keys: {},
  });
  await check(400, "matches/demo/ask", { question: "a\0b" });
  assert.equal(
    (
      await (
        await check(200, "matches/demo/ask", {
          question: "explain the outfield",
        })
      ).json()
    ).fallback,
    true,
  );
  await run("update users set role='admin' where email=?", user.email);
  const stats = await (await check(200, "admin/ai/usage")).json();
  assert.equal(stats.feeds.length, 3);
  assert.equal(stats.provider.failures, 0);
  await run("update sessions set expiry=1");
  await check(401, "matches/demo/chat", { text: "hello" });
  for (let i = 0; i < 9; i++)
    await check(401, "auth/login", { ...user, password: "wrong-pass" });
  assert.ok(
    Number((await check(429, "auth/login", user)).headers.get("retry-after")) >
      0,
  );
  for (const [cursor, site, status] of [
    ["-1", origin, 400],
    [0, "https://other.test", 403],
  ]) {
    const c = socket(cursor, site);
    const [, response] = await once(c, "unexpected-response");
    assert.equal(response.statusCode, status);
    response.resume();
    c.terminate();
  }
  for (const [size, code] of [
    [1, 1008],
    [5000, 1009],
  ]) {
    const c = socket();
    const [data] = await once(c, "message");
    assert.equal(JSON.parse(data).seq, 1);
    const closed = new Promise((resolve) => c.once("close", resolve));
    c.send("x".repeat(size));
    assert.equal(await closed, code);
  }
  console.log(
    "PASS origin checks, headers, validation, cleanup, permissions, expiry, throttling, monitoring, WebSocket replay and frame limits",
  );
} finally {
  if (child && child.exitCode === null) {
    const done = once(child, "exit");
    child.kill();
    await done;
  }
  await pool.end();
}
