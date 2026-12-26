import assert from "node:assert/strict";
import { teams, squad } from "./engine.js";
import { rosters } from "./public/rosters.js";
import {
  performance,
  totals,
  result,
  opponent,
} from "./public/profile-stats.js";
assert.deepEqual(rosters, Object.fromEntries(teams.map((t) => [t, squad(t)])));
const name = "A. Sharma";
const bat = (r, b, out) => ({
  team: "India",
  players: [{ name, r, b, out, f: 1, s: 1 }],
});
const bowl = { team: "England", bowling: [{ name, legal: 7, r: 12, w: 2 }] };
const match = {
  id: 1,
  format: "Test",
  innings: [bat(31, 20, true), bowl, bat(29, 20, false), bowl],
  winner: "India",
};
const stats = totals([performance(match, "India", name)]);
assert.deepEqual(stats, {
  Runs: 60,
  Innings: 2,
  Average: "60.00",
  "Strike rate": "150.00",
  Highest: 31,
  Fours: 2,
  Sixes: 2,
  Wickets: 4,
  Overs: "2.2",
  Economy: "10.29",
});
assert.equal(
  totals([{ batting: [{ r: 2, b: 1 }], bowling: [{ legal: 0, r: 1 }] }])
    .Average,
  "—",
);
assert.equal(totals([]).Economy, "—");
assert.equal(opponent(match, "India"), "England");
assert.equal(result(match, "India"), "Win");
assert.equal(result(match, "England"), "Loss");
assert.equal(result({ result: "Match drawn" }, "India"), "Draw");
assert.equal(result({ result: "Tie" }, "India"), "Tie");
console.log("Phase 13 profiles passed");
