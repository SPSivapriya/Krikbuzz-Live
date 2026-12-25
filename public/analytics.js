// Shared, pure statistics: the simulator's stored delivery log is the source of truth.
export const overs = (n) => Math.floor(n / 6) + "." + (n % 6);
export const rate = (r, n, scale = 6) =>
  n ? ((r * scale) / n).toFixed(2) : "0.00";
export const fixtureId = (s) =>
  s?.matchId ?? (s ? Math.ceil(s.innings / 2) : null);
export function compact(b) {
  const {
    seq,
    innings,
    over,
    ball,
    x,
    runs,
    bat,
    legal,
    wicket,
    batter,
    bowler,
  } = b;
  const { team, done, declared, pair, players } = b.score;
  return {
    seq,
    innings,
    over,
    ball,
    x,
    runs,
    bat,
    legal,
    wicket,
    batter,
    bowler,
    score: {
      team,
      done,
      declared,
      active: pair?.map((i) => players?.[i]?.name).filter(Boolean) || [],
    },
  };
}
export function inningsStats(deliveries, roster = []) {
  const bat = new Map(),
    bowl = new Map(),
    perOver = new Map(),
    falls = [],
    stands = [];
  let runs = 0,
    wickets = 0,
    legal = 0,
    extra = { Wd: 0, Nb: 0, other: 0 };
  let partnership = { runs: 0, balls: 0, names: new Set() };
  let beforePair = roster
    .slice(0, 2)
    .map((p) => (typeof p === "string" ? p : p.name));
  function endStand() {
    stands.push({ ...partnership, names: [...partnership.names] });
    partnership = { runs: 0, balls: 0, names: new Set() };
  }
  for (const b of deliveries) {
    for (const name of beforePair)
      if (!bat.has(name))
        bat.set(name, { name, r: 0, b: 0, f: 0, s: 0, out: false });
    const p = bat.get(b.batter) || {
      name: b.batter,
      r: 0,
      b: 0,
      f: 0,
      s: 0,
      out: false,
    };
    const q = bowl.get(b.bowler) || {
      name: b.bowler,
      legal: 0,
      r: 0,
      w: 0,
      m: 0,
    };
    const o = perOver.get(b.over) || {
      over: b.over,
      runs: 0,
      wickets: 0,
      legal: 0,
      balls: [],
      bowler: b.bowler,
    };
    bat.set(p.name, p);
    bowl.set(q.name, q);
    perOver.set(b.over, o);
    const n = Number(b.legal),
      w = Number(b.wicket);
    runs += b.runs;
    legal += n;
    wickets += w;
    p.r += b.bat;
    p.b += n;
    p.f += Number(b.x === 4);
    p.s += Number(b.x === 6);
    q.r += b.runs;
    q.legal += n;
    q.w += w;
    extra[b.x === "Wd" || b.x === "Nb" ? b.x : "other"] += b.runs - b.bat;
    o.runs += b.runs;
    o.wickets += w;
    o.legal += n;
    o.balls.push(b.x);
    o.cumulative = runs;
    o.totalLegal = legal;
    o.rate = Number(rate(runs, legal));
    partnership.runs += b.runs;
    partnership.balls += n;
    partnership.names.add(b.batter);
    // Infer the two participants from the prior delivery's active pair when available.
    const active = b.score.active || [];
    for (const name of beforePair) partnership.names.add(name);
    if (!w) for (const name of active) partnership.names.add(name);
    beforePair = active;
    if (w) {
      p.out = true;
      p.dismissal = "Out · " + b.bowler;
      falls.push({ name: p.name, runs, wicket: wickets, overs: overs(legal) });
      endStand();
    }
  }
  const last = deliveries.at(-1)?.score;
  // A non-striker can be at the crease without having faced a delivery.
  for (const name of last?.active || [])
    if (!last.done && !bat.has(name))
      bat.set(name, { name, r: 0, b: 0, f: 0, s: 0, out: false });
  if (partnership.balls || partnership.runs) endStand();
  const overRows = [...perOver.values()];
  for (const o of overRows)
    if (o.legal === 6 && o.runs === 0) bowl.get(o.bowler).m++;
  const names = roster.map((p) => (typeof p === "string" ? p : p.name));
  return {
    team: last?.team,
    done: !!last?.done,
    declared: !!last?.declared,
    runs,
    wickets,
    legal,
    extra,
    batting: [...bat.values()],
    bowling: [...bowl.values()],
    falls,
    stands,
    overRows,
    yet: names.filter((name) => !bat.has(name)),
    active: last?.done ? [] : last?.active || [],
    current:
      last?.done || deliveries.at(-1)?.wicket
        ? { runs: 0, balls: 0 }
        : stands.at(-1) || { runs: 0, balls: 0 },
  };
}
export function groupInnings(balls, squads) {
  const groups = new Map();
  for (const b of balls) {
    if (!groups.has(b.innings)) groups.set(b.innings, []);
    groups.get(b.innings).push(b);
  }
  return [...groups].map(([id, deliveries], i) => ({
    id,
    ordinal: i + 1,
    ...inningsStats(deliveries, squads[deliveries[0].score.team] || []),
  }));
}
export function winEstimate(s) {
  if (s.matchDone && s.winner)
    return { team: s.winner, p: 100, label: "Final result" };
  if (s.result === "Match tied")
    return { team: s.team, p: 50, label: "Final result: tie" };
  if (s.format === "Test" || !s.target || !s.maxOvers || s.done) return null;
  const left = s.maxOvers * 6 - s.legal,
    needed = Math.max(0, s.target - s.runs);
  if (needed === 0) return { team: s.team, p: 100, label: "Target reached" };
  if (left <= 0 || s.wickets >= 10)
    return { team: s.team, p: 0, label: "Chase ended" };
  // Heuristic, not a calibrated model: required rate compared with current/format baseline and wickets remaining.
  const baseline = s.format === "ODI" ? 5.3 : 8;
  const observed = (s.runs * 6 + baseline * 18) / (s.legal + 18);
  const z = (observed - (needed * 6) / left) / 2 + (10 - s.wickets - 5) * 0.22;
  const p = Math.max(1, Math.min(99, Math.round(100 / (1 + Math.exp(-z)))));
  return {
    team: s.team,
    p,
    label: "Estimated chase probability · uncalibrated heuristic",
  };
}
export function celebration(b, prev) {
  if (b.score.matchDone && b.score.winner) return b.score.winner + " WIN!";
  if (b.score.matchDone) return b.score.result || "MATCH COMPLETE";
  const now = b.score.players?.find((p) => p.name === b.batter)?.r || 0;
  const before =
    prev?.innings === b.innings
      ? prev.players?.find((p) => p.name === b.batter)?.r || 0
      : now - b.bat;
  if (now >= 100 && before < 100) return b.batter + " · 100!";
  if (now >= 50 && before < 50) return b.batter + " · 50!";
  return b.wicket ? "WICKET!" : b.x === 6 ? "SIX!" : b.x === 4 ? "FOUR!" : null;
}
