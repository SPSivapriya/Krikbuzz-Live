// Read-only live delivery check. Run against a service you operate.
import WebSocket from "ws";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
const url = new URL(process.argv[2] || "http://localhost:5000");
const count = Number(process.argv[3] || 1);
assert([1, 50, 100, 500].includes(count), "Choose 1, 50, 100 or 500");
const sockets = new Set();
const options = { handshakeTimeout: 15000 };
if (process.argv[4]) options.origin = new URL(process.argv[4]).origin;
async function read(path) {
  const res = await fetch(new URL("/api/" + path, url), {
    signal: AbortSignal.timeout(30000),
    cache: "no-store",
  });
  assert.equal(res.status, 200, path);
  return res.json();
}
const ws = new URL("/ws", url);
ws.protocol = url.protocol === "https:" ? "wss:" : "ws:";
function connect(n) {
  const socket = new WebSocket(ws + "?matchId=demo&since=" + n, options);
  sockets.add(socket);
  const state = { n, times: new Map(), socket };
  socket.on("error", (e) => (state.error = e.message));
  socket.on("close", () => (state.error ||= "socket closed"));
  socket.on("message", (raw) => {
    const b = JSON.parse(raw);
    if (b.type !== "ball") return;
    if (b.seq !== state.n + 1 || !Number.isFinite(b.time))
      state.error = "Unexpected delivery at " + b.seq + " after " + state.n;
    state.n = b.seq;
    state.times.set(b.seq, Date.now() - b.time);
  });
  return state;
}
async function until(group, test) {
  for (let i = 0; i < 450; i++) {
    for (const c of group) if (c.error) throw Error(c.error);
    if (group.every(test)) return;
    await sleep(100);
  }
  throw Error("Timed out waiting for deliveries");
}
try {
  assert.deepEqual(await read("health"), { status: "ok" });
  assert.equal((await read("ready")).status, "ok");
  const head = (await read("matches")).matches.find((m) => m.id === "demo").seq;
  const group = [];
  for (let i = 0; i < count; i++) {
    group.push(connect(head));
    if (i % 25 === 24) await sleep(150);
  }
  await until(group, (c) => c.n > head);
  const first = Math.max(...group.map((c) => c.n)) + 1;
  await until(group, (c) => c.n >= first + 5);
  const delays = group
    .flatMap((c) => Array.from({ length: 6 }, (_, i) => c.times.get(first + i)))
    .sort((a, b) => a - b);
  console.log(
    count,
    "clients,",
    delays.length,
    "live deliveries. Timestamp delay in ms (requires synchronized clocks)",
    {
      min: delays[0],
      p95: delays[Math.ceil(0.95 * delays.length) - 1],
      max: delays.at(-1),
    },
  );
  const last = group[0].n;
  for (const c of group) c.socket.close();
  await sleep(6500);
  const missed = (await read("matches/demo/balls?since=" + last)).balls;
  assert(missed.length > 0, "No balls generated while disconnected");
  missed.forEach((b, i) => assert.equal(b.seq, last + 1 + i));
  const resume = connect(last);
  await until([resume], (c) => c.n > missed.at(-1).seq);
  console.log(
    "PASS ordered HTTP and WebSocket replay through live delivery",
    resume.n,
  );
  assert(
    delays[0] >= 0 && delays.at(-1) < 1000,
    "Check timestamp delay and clock synchronization",
  );
} finally {
  for (const s of sockets) s.terminate();
}
