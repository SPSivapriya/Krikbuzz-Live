import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { connectionMessage } from "./public/polish.js";
assert.equal(connectionMessage(null, false).title, "Waiting for live scores");
assert.equal(
  connectionMessage(1700000000000, true).title,
  "Showing saved scores",
);
const src = readFileSync("public/sw.js", "utf8");
let urls, pending;
const fake = {
  self: { location: { origin: "https://krik.example" } },
  caches: {
    open: async () => ({
      addAll: async (list) => {
        urls = list;
      },
      match: async (p) =>
        p === "/" ? new Response("cached shell") : undefined,
    }),
  },
  fetch: async () => {
    throw Error("offline");
  },
  URL,
  Response,
};
runInNewContext(src, fake);
fake.self.oninstall({ waitUntil: (p) => (pending = p) });
await pending;
for (const name of [
  "polish.css",
  "polish.js",
  "history.html",
  "history.js",
  "replay.js",
  "profiles.html",
  "profiles.js",
  "rosters.js",
  "profile-stats.js",
  "fans.js",
])
  assert.ok(urls.includes("/" + name) && existsSync("public/" + name), name);
function fetchEvent(path, method = "GET", auth = false) {
  pending = undefined;
  fake.self.onfetch({
    request: {
      url: new URL(path, fake.self.location.origin).href,
      method,
      headers: { has: () => auth },
    },
    respondWith: (r) => (pending = r),
  });
  return pending;
}
assert.equal(fetchEvent("/api/matches"), undefined);
assert.equal(fetchEvent("/api"), undefined); // reserved API path
assert.equal(fetchEvent("/", "POST"), undefined);
assert.equal(fetchEvent("/", "GET", true), undefined);
assert.equal(fetchEvent("https://elsewhere.example/"), undefined);
assert.equal(
  await (await fetchEvent("/?match=odi-live")).text(),
  "cached shell",
);
assert.equal((await fetchEvent("/unknown")).status, 503);
console.log(
  "PASS connection status, cached public screens, API and authorization exclusion, offline fallback",
);
