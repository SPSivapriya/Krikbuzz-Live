import assert from "node:assert/strict";
import { fresh, advance, next } from "./engine.js";
import {
  liveDetails,
  ballLabel,
  matchesFilter,
} from "./public/match-experience.js";
const s = fresh("T20");
const balls = [];
for (const x of ["Wd", 4, 0, 1, 0, 6, 0, "W", 2, 0]) balls.push(advance(s, x));
const d = liveDetails(s, balls);
assert.equal(d.batters.length, 2);
assert.equal(d.batters[0].striker, true);
assert.equal(d.stand.runs, 2);
assert.equal(d.stand.legal, 2);
assert.equal(d.recent[0].total, 12);
assert.equal(d.recent.length, 1);
assert.equal(d.left, 120 - s.legal);
assert.equal(d.estimate, null);
assert.equal(balls.filter((b) => matchesFilter(b, "boundaries")).length, 2);
assert.equal(balls.filter((b) => matchesFilter(b, "extras")).length, 1);
assert.equal(balls.filter((b) => matchesFilter(b, "wickets")).length, 1);
assert.equal(ballLabel("Nb"), "No-ball");
assert.equal(liveDetails(s, balls.slice(-2)).stand, null);
const chase = fresh(
  "T20",
  2,
  2,
  0,
  [{ team: "Australia", runs: 155, wickets: 7, legal: 120, overs: "20.0" }],
  "India",
  ["India", "Australia"],
);
const b = advance(chase, 4);
const c = liveDetails(chase, [b]);
assert.equal(c.needed, 152);
assert.equal(c.left, 119);
assert(c.estimate.p > 0 && c.estimate.p < 100);
assert.equal(c.required, ((152 * 6) / 119).toFixed(2));
assert.equal(liveDetails(fresh("Test"), []).estimate, null);
assert.equal(liveDetails({ ...s, done: true }, balls).batters.length, 0);
console.log(
  "PASS live insight calculations, legal deliveries, incomplete partnership handling, commentary filters and format-aware chase probability",
);
