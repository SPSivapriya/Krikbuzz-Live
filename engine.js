export const teams = [
  "India",
  "Australia",
  "England",
  "South Africa",
  "New Zealand",
  "Pakistan",
  "Sri Lanka",
  "Bangladesh",
  "Afghanistan",
  "West Indies",
];
const names = [
  "A. Sharma,R. Singh,V. Kumar,S. Iyer,P. Rao,D. Patel,K. Yadav,M. Khan,S. Roy,R. Das,A. Dev",
  "T. Marsh,J. Smith,C. Green,A. Carey,B. Short,N. Ellis,M. Wade,J. Richardson,T. Head,M. Starc,J. Inglis",
  "J. Wells,O. Hayes,P. Cook,A. Reed,L. Chase,M. Stone,R. Hart,T. Moss,J. Ford,C. Brooks,B. Mills",
  "T. Nkosi,D. Ross,J. Smit,F. Jacobs,R. Naidoo,K. Botha,A. Dube,S. Mokoena,M. Zulu,P. Meyer,L. de Wit",
  "F. Finn,T. West,B. Cole,D. Martin,J. Grey,S. Wood,K. Lane,M. Young,R. Nash,H. Scott,A. Bell",
  "A. Raza,S. Ali,M. Aslam,U. Shah,F. Abbas,B. Akram,K. Tariq,H. Gul,R. Mir,A. Javed,I. Ahmed",
  "K. Perera,S. Silva,D. Fernando,T. Dias,R. Jayasuriya,N. Kumara,P. Mendis,H. Mathews,M. Shanaka,L. Rajapaksa,A. Senanayake",
  "M. Islam,T. Rahman,H. Karim,S. Hasan,R. Haque,A. Hossain,J. Das,K. Mahmud,F. Iqbal,N. Alam,Y. Ahmed",
  "Z. Khan,A. Shah,M. Nabi,T. Gul,R. Zadran,W. Ali,S. Rahim,H. Omar,B. Ahmad,N. Aziz,K. Haq",
  "D. Thomas,S. Lewis,R. Holder,K. George,A. Charles,J. Powell,M. King,T. Joseph,L. Hope,B. Chase,D. Clarke",
];
// The lineups are fictional simulator rosters, not real-world playing XI.
export function squad(team) {
  return (names[teams.indexOf(team)] || "")
    .split(",")
    .filter(Boolean)
    .map((name, i) => ({
      name,
      role:
        i === 3
          ? "Wicketkeeper"
          : i < 4
            ? "Batter"
            : i < 6
              ? "All-rounder"
              : "Bowler",
      captain: i === 1,
      viceCaptain: i === 2,
      keeper: i === 3,
    }));
}
export const bucket = (n) => (n < 6 ? "0-5" : n < 11 ? "6-10" : "11+");
export function points(a, b) {
  let v = ["0-5", "6-10", "11+"];
  return [10, 3, 0][Math.abs(v.indexOf(a) - v.indexOf(b))];
}
const limits = { T5: 5, T20: 20, ODI: 50, Test: null };
const rotation = { T5: "T20", T20: "ODI", ODI: "Test", Test: "T20" };
export function fresh(
  format = "T20",
  matchId = 1,
  innings = 1,
  seq = 0,
  history = [],
  team = "India",
  sides = teams.slice(0, 2),
) {
  if (!Object.hasOwn(limits, format)) throw Error("Unsupported format");
  const ordinal = history.length + 1;
  const gap = history.reduce(
    (n, r) => n + (team === r.team ? -r.runs : r.runs),
    0,
  );
  const target = ordinal === (format === "Test" ? 4 : 2) ? gap + 1 : 0;
  const elapsed = history.reduce((n, r) => n + r.legal, 0);
  return {
    format,
    sides,
    matchId,
    innings,
    seq,
    team,
    history,
    ordinal,
    target,
    elapsed,
    maxOvers: limits[format],
    previous: history.findLast((i) => i.team !== team) ?? null,
    runs: 0,
    wickets: 0,
    legal: 0,
    overs: "0.0",
    rate: "0.00",
    pair: [0, 1],
    players: names[teams.indexOf(team)]
      .split(",")
      .map((name) => ({ name, r: 0, b: 0, f: 0, s: 0 })),
    overRuns: 0,
    started: false,
    done: false,
    matchDone: false,
  };
}
// Five-over snapshots before the upgrade used global innings pairs.
export function upgrade(s) {
  if (s.format) {
    s.sides ??= teams.slice(0, 2);
    return s;
  }
  const ordinal = s.innings % 2 ? 1 : 2;
  const history =
    ordinal === 1
      ? []
      : [
          {
            ...s.previous,
            team: "India",
            legal:
              Math.floor(Number(s.previous.overs)) * 6 +
              Number(s.previous.overs.split(".")[1] || 0),
          },
        ];
  const state = {
    ...fresh("T5", Math.ceil(s.innings / 2), s.innings, s.seq, history, s.team),
    ...s,
  };
  if (s.done) finish(state);
  return state;
}
export function next(old) {
  const s = upgrade(old);
  if (!s.done) throw Error("Innings still active");
  if (s.matchDone)
    return fresh(rotation[s.format], s.matchId + 1, s.innings + 1, s.seq);
  const { team, runs, wickets, overs, legal, declared } = s;
  const history = [
    ...s.history,
    { team, runs, wickets, overs, legal, declared: !!declared },
  ];
  const follow =
    s.format === "Test" && s.ordinal === 2 && s.history[0].runs - s.runs >= 200;
  return fresh(
    s.format,
    s.matchId,
    s.innings + 1,
    s.seq,
    history,
    follow ? team : opponent(s),
    s.sides,
  );
}
const opponent = (s) => s.sides.find((t) => t !== s.team);
function finish(s) {
  const test = s.format === "Test";
  const expired = test && s.elapsed + s.legal >= 2700;
  const lead =
    s.runs +
    s.history.reduce((n, r) => n + (r.team === s.team ? r.runs : -r.runs), 0);
  s.lead = lead;
  const chase = s.target > 0 && lead > 0;
  s.declared =
    test &&
    s.ordinal < 4 &&
    !expired &&
    s.wickets < 10 &&
    s.legal % 6 === 0 &&
    (s.ordinal === 3 ? lead >= 350 : s.runs >= 500);
  const closed =
    s.wickets === 10 || s.declared || (!test && s.legal === 6 * s.maxOvers);
  s.done = !!(closed || chase || expired);
  if (!s.done) return;
  let winner = null,
    margin = 0,
    result = "";
  if (chase) {
    winner = s.team;
    margin = 10 - s.wickets;
    result =
      winner + " won by " + margin + " wicket" + (margin === 1 ? "" : "s");
  } else if (closed && test && s.ordinal === 3 && lead < 0) {
    winner = opponent(s);
    margin = -lead;
    result =
      winner +
      " won by an innings and " +
      margin +
      " run" +
      (margin === 1 ? "" : "s");
  } else if (closed && s.target) {
    if (lead === 0) result = "Match tied";
    else {
      winner = opponent(s);
      margin = -lead;
      result =
        winner + " won by " + margin + " run" + (margin === 1 ? "" : "s");
    }
  } else if (expired) result = "Match drawn";
  if (result) Object.assign(s, { winner, margin, result, matchDone: true });
}
function outcome(s) {
  // Cumulative probabilities per 1,000 deliveries, from extras through boundaries.
  const cut = {
    T20: [28, 39, 87, 430, 785, 868, 874, 960],
    ODI: [23, 31, 61, 543, 842, 910, 916, 982],
    Test: [7, 13, 30, 734, 882, 922, 927, 994],
    T5: [30, 45, 108, 375, 700, 810, 818, 922],
  }[s.format];
  const n = Math.random() * 1000;
  const x = ["Wd", "Nb", "W", 0, 1, 2, 3, 4, 6][
    cut.filter((t) => n >= t).length
  ];
  return s.freeHit && x === "W" ? 0 : x;
}
export function advance(s, x = outcome(s)) {
  if (s.done) throw Error("Innings complete");
  if (s.freeHit && x === "W") x = 0;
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
  if (s.format !== "Test") s.freeHit = x === "Nb" || (!legal && !!s.freeHit);
  if (s.format === "Test") {
    const index = Math.max(0, s.elapsed + s.legal - Number(legal));
    s.day = 1 + Math.floor(index / 540);
    s.session = 1 + Math.floor((index % 540) / 180);
  }
  finish(s);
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
    bowler: names[teams.indexOf(opponent(s))].split(",")[10 - ((over - 1) % 5)],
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
      ? lead.map((p) => p.name).join(" and ") +
        " — " +
        lead[0].r +
        (lead[0].r === 1 ? " run." : " runs.")
      : "No legal balls yet.",
    rate: "Run rate is " + s.rate + ".",
    wickets: s.wickets + " wickets down.",
    sixes: s.players.reduce((a, p) => a + p.s, 0) + " sixes.",
    fours: s.players.reduce((a, p) => a + p.f, 0) + " fours.",
    target:
      s.result ||
      (s.target
        ? "Target " +
          s.target +
          ". " +
          Math.max(0, s.target - s.runs) +
          " needed from " +
          (s.format === "Test"
            ? 2700 - s.elapsed - s.legal
            : s.maxOvers * 6 - s.legal) +
          " balls."
        : "No chase target has been set."),
    unknown: "I can’t answer that from the recorded match data.",
  };
}
