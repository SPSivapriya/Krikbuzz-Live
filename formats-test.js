import assert from "node:assert/strict";
import { fresh, next, advance, upgrade } from "./engine.js";
function play(s, x, n) {
  for (let i = 0; i < n; i++) {
    const b = advance(s, x);
    assert.ok(b.bowler && b.batter);
  }
}
for (const [format, count] of [
  ["T20", 120],
  ["ODI", 300],
]) {
  const a = fresh(format);
  play(a, "Wd", 1);
  play(a, "Nb", 1);
  play(a, "W", 1);
  assert.equal(a.wickets, 0);
  assert.equal(a.legal, 1);
  play(a, 0, count - 1);
  assert.equal(a.done, true);
  const b = next(a);
  play(b, 1, 3);
  assert.equal(b.result, "Australia won by 10 wickets");
  assert.equal(next(b).format, format === "T20" ? "ODI" : "Test");
}
let old = fresh("T5");
play(old, 0, 30);
for (const k of [
  "history",
  "format",
  "matchId",
  "ordinal",
  "maxOvers",
  "matchDone",
])
  delete old[k];
let chase = next(old);
play(chase, 1, 1);
assert.equal(next(chase).format, "T20");
assert.equal(next(chase).seq, 31);
let s = fresh("Test");
play(s, 0, 2700);
assert.equal(s.result, "Match drawn");
assert.equal(s.day, 5);
assert.equal(s.session, 3);
s = fresh("Test");
play(s, 6, 84);
assert.ok(s.declared);
s = next(s);
play(s, "W", 10);
s = next(s);
assert.equal(s.team, "Australia");
play(s, "W", 10);
assert.equal(s.result, "India won by an innings and 504 runs");
assert.equal(next(s).format, "T20");
s = fresh("Test");
play(s, 1, 10);
play(s, "W", 10);
s = next(s);
play(s, 1, 13);
play(s, "W", 10);
s = next(s);
play(s, 1, 8);
play(s, "W", 10);
s = next(s);
assert.equal(s.target, 6);
let tied = structuredClone(s);
play(tied, 1, 5);
play(tied, "W", 10);
assert.equal(tied.result, "Match tied");
play(s, 6, 1);
assert.equal(s.winner, "Australia");
s = next(s);
assert.equal(s.matchId, 2);
assert.equal(s.innings, 5);
console.log(
  "PASS legacy handoff, T20, ODI, free hit, declaration, follow-on, innings win, draw, chase, tie and rotation",
);
let series = fresh(),
  last = 0;
for (let fixture = 1; fixture <= 12; fixture++) {
  assert.equal(series.matchId, fixture);
  assert.equal(series.format, ["T20", "ODI", "Test"][(fixture - 1) % 3]);
  while (!series.matchDone) {
    if (series.done) series = next(series);
    const b = advance(series);
    assert.equal(b.seq, ++last);
    assert.ok(b.bowler && b.batter);
    assert.ok(series.wickets <= 10);
    if (series.maxOvers) assert.ok(series.legal <= series.maxOvers * 6);
    else assert.ok(series.elapsed + series.legal <= 2700);
  }
  assert.ok(series.result);
  series = next(series);
}
console.log("PASS 12 simulated fixtures with continuous replay numbers");
