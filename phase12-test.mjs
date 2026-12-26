import assert from "node:assert/strict";
import { timeline, aggregate } from "./public/replay.js";
import { advance, fresh } from "./engine.js";
const s = fresh("T20");
const balls = ["Wd", "Nb", 1, 4, 0, 0, 0, 0, "W", 6].map((x) => advance(s, x));
const pages = [
  { balls: balls.slice(6).reverse(), next: balls[6].seq },
  { balls: balls.slice(0, 6).reverse(), next: null },
];
const rows = await timeline(async (cursor) => {
  assert.equal(cursor, pages.length === 2 ? "" : "&before=" + balls[6].seq);
  return pages.shift();
});
assert.equal(rows.length, 10);
assert.equal(rows.at(-1).legal, 8);
assert.deepEqual(
  aggregate(rows).map((g) => [g.runs, g.wickets, g.total]),
  [
    [7, 0, 7],
    [6, 1, 13],
  ],
);
await assert.rejects(
  timeline(async () => ({ balls: [balls[0]], next: balls[0].seq })),
  /Invalid order/,
);
assert.deepEqual(aggregate([]), []);
console.log("Phase 12 replay tests passed");
