export const teams = ["India", "Australia"];
const names = [
  "A. Sharma,R. Singh,V. Kumar,S. Iyer,P. Rao,D. Patel,K. Yadav,M. Khan,S. Roy,R. Das,A. Dev",
  "T. Marsh,J. Smith,C. Green,A. Carey,B. Short,N. Ellis,M. Wade,J. Richardson,T. Head,M. Starc,J. Inglis",
];
export const bucket = (n) => (n < 6 ? "0-5" : n < 11 ? "6-10" : "11+");
export function points(a, b) {
  let v = ["0-5", "6-10", "11+"];
  return [10, 3, 0][Math.abs(v.indexOf(a) - v.indexOf(b))];
}
export function fresh(i = 1, seq = 0, previous = null) {
  return {
    innings: i,
    seq,
    team: teams[(i - 1) % 2],
    previous,
    target: i % 2 ? 0 : previous.runs + 1,
    runs: 0,
    wickets: 0,
    legal: 0,
    overs: "0.0",
    rate: "0.00",
    pair: [0, 1],
    players: names[(i - 1) % 2]
      .split(",")
      .map((name) => ({ name, r: 0, b: 0, f: 0, s: 0 })),
    overRuns: 0,
    started: false,
  };
}
export function next(s) {
  return fresh(
    s.innings + 1,
    s.seq,
    s.innings % 2 ? { runs: s.runs, wickets: s.wickets, overs: s.overs } : null,
  );
}
export function advance(
  s,
  x = ["Wd", "Nb", 0, 0, 0, 1, 1, 1, 1, 2, 2, 3, 4, 4, 6, "W"][
    Math.floor(Math.random() * 16)
  ],
) {
  let legal = !["Wd", "Nb"].includes(x),
    bat = typeof x === "number" ? x : 0,
    runs = legal ? bat : 1,
    wicket = x === "W",
    p = s.players[s.pair[0]],
    over = Math.floor(s.legal / 6) + 1,
    ball = (s.legal % 6) + 1;
  s.seq++;
  s.runs += runs;
  s.overRuns += runs;
  s.started = true;
  if (legal) {
    s.legal++;
    p.b++;
    p.r += bat;
    if (x === 4) p.f++;
    if (x === 6) p.s++;
    if (wicket) {
      p.out = true;
      s.wickets++;
      s.pair[0] = s.wickets + 1;
    }
    if (bat % 2) s.pair.reverse();
  }
  let complete = legal && s.legal % 6 === 0,
    total = s.overRuns;
  if (complete) {
    s.pair.reverse();
    s.overRuns = 0;
    s.started = false;
  }
  s.overs = Math.floor(s.legal / 6) + "." + (s.legal % 6);
  s.rate = s.legal ? ((6 * s.runs) / s.legal).toFixed(2) : "0.00";
  s.done =
    s.legal >= 30 || s.wickets === 10 || !!(s.target && s.runs >= s.target);
  let description =
    {
      Wd: "Wide",
      Nb: "No-ball",
      W: "Wicket",
      0: "Dot ball",
      4: "Four",
      6: "Six",
    }[x] || x + " run" + (x === 1 ? "" : "s");
  return {
    type: "ball",
    seq: s.seq,
    innings: s.innings,
    over,
    ball,
    x,
    runs,
    bat,
    legal,
    wicket,
    batter: p.name,
    bowler: names[s.innings % 2].split(",")[11 - over],
    complete,
    total,
    commentary:
      description +
      "! " +
      p.name +
      " " +
      (wicket
        ? "is out."
        : !legal
          ? "stays on strike."
          : bat
            ? "takes " + s.team + " to " + s.runs + "."
            : "adds nothing this ball."),
    score: structuredClone(s),
    time: Date.now(),
  };
}
export function facts(s) {
  let sorted = s.players.filter((p) => p.b).sort((a, b) => b.r - a.r),
    lead = sorted.filter((p) => p.r === sorted[0]?.r);
  return {
    score:
      s.team + " " + s.runs + "/" + s.wickets + " after " + s.overs + " overs.",
    top: lead.length
      ? lead.map((p) => p.name).join(" and ") + " — " + lead[0].r + " runs."
      : "No legal balls yet.",
    rate: "Run rate is " + s.rate + ".",
    wickets: s.wickets + " wickets down.",
    sixes: s.players.reduce((a, p) => a + p.s, 0) + " sixes.",
    fours: s.players.reduce((a, p) => a + p.f, 0) + " fours.",
    target: s.target
      ? "Target " +
        s.target +
        ". " +
        Math.max(0, s.target - s.runs) +
        " needed from " +
        (30 - s.legal) +
        " balls."
      : "No target in the first innings.",
    unknown: "I can’t answer that from the recorded match data.",
  };
}
