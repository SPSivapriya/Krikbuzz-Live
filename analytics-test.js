import assert from "node:assert/strict";
import { fresh, advance, next, squad } from "./engine.js";
import {
  compact,
  inningsStats,
  groupInnings,
  winEstimate,
  celebration,
} from "./public/analytics.js";
const s = fresh("T20");
const balls = [];
for (const x of ["Wd", "Nb", 4, 6, 0, 0, 1, "W", 0, 0, 0, 0, 0, 0])
  balls.push(compact(advance(s, x)));
const result = inningsStats(balls, squad("India"));
assert.equal(result.runs, 13);
assert.equal(result.legal, 12);
assert.equal(result.wickets, 1);
assert.deepEqual(result.extra, { Wd: 1, Nb: 1, other: 0 });
assert.equal(
  result.batting.reduce((n, p) => n + p.r, 0),
  11,
);
assert.equal(
  result.bowling.reduce((n, p) => n + p.legal, 0),
  12,
);
assert.equal(
  result.bowling.reduce((n, p) => n + p.r, 0),
  13,
);
assert.equal(
  result.bowling.reduce((n, p) => n + p.w, 0),
  1,
);
assert.equal(
  result.bowling.reduce((n, p) => n + p.m, 0),
  1,
);
assert.equal(result.falls[0].runs, 13);
assert.equal(result.stands[0].runs, 13);
assert.equal(result.current.runs, 0);
assert.equal(result.overRows.length, 2);
assert.equal(result.overRows[0].runs, 13);
assert.equal(result.overRows[1].cumulative, 13);
assert.equal(result.batting.length, 3);
assert.equal(result.yet.length, 8);
for (const f of ["T20", "ODI", "Test"]) {
  const a = fresh(f),
    events = [];
  for (let j = 0; j < 70 && !a.done; j++)
    events.push(
      compact(
        advance(
          a,
          j % 15 === 0 ? "Wd" : j % 19 === 0 ? "W" : j % 7 === 0 ? 4 : 1,
        ),
      ),
    );
  const i = inningsStats(events, squad(a.team));
  assert.equal(i.runs, a.runs);
  assert.equal(i.legal, a.legal);
  assert.equal(i.wickets, a.wickets);
  assert.equal(
    i.stands.reduce((n, p) => n + p.runs, 0),
    a.runs,
  );
  assert.equal(
    i.batting.reduce((n, p) => n + p.r, 0),
    a.players.reduce((n, p) => n + p.r, 0),
  );
}
const first = fresh("T5");
const both = [];
while (!first.done) both.push(compact(advance(first, 1)));
const second = next(first);
both.push(compact(advance(second, 6)));
assert.equal(
  groupInnings(both, { India: squad("India"), Australia: squad("Australia") })
    .length,
  2,
);
assert.ok(winEstimate(second).p >= 1 && winEstimate(second).p <= 99);
assert.equal(winEstimate(fresh("Test")), null);
const milestone = fresh();
milestone.players[0].r = 48;
const prev = structuredClone(milestone);
assert.match(celebration(advance(milestone, 4), prev), /50!/);
assert.equal(squad("India").length, 11);
assert.equal(squad("India").filter((p) => p.captain).length, 1);
console.log(
  "Analytics tests passed: extras, legal balls, maidens, wickets, partnerships, formats, milestones, estimate.",
);
const century = fresh();
century.players[0].r = 98;
assert.match(
  celebration(advance(century, 6), {
    ...century,
    players: century.players.map((p, i) => (i === 0 ? { ...p, r: 98 } : p)),
  }),
  /100!/,
);
const test = fresh("Test");
const long = [];
while (!test.done) long.push(compact(advance(test, 0)));
assert.equal(long.length, 2700);
const longStats = inningsStats(long, squad(test.team));
assert.equal(longStats.overRows.length, 450);
assert.equal(
  longStats.bowling.reduce((n, p) => n + p.m, 0),
  450,
);
assert.equal(
  celebration({ score: { matchDone: true, winner: "India" } }, null),
  "India WIN!",
);
console.log("PASS century/win celebration and 2,700-ball Test analytics.");
