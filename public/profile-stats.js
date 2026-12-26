export function opponent(match, team) {
  return match.innings.find((i) => i.team !== team)?.team;
}
export function result(match, team) {
  if (match.result === "Match drawn") return "Draw";
  if (!match.winner) return "Tie";
  return match.winner === team ? "Win" : "Loss";
}
export function performance(m, team, name) {
  const batting = [],
    bowling = [];
  for (const i of m.innings) {
    if (i.team === team) {
      const p = i.players.find((p) => p.name === name);
      if (p && (p.b || p.out || p.r)) batting.push(p);
    } else {
      const p = i.bowling.find((p) => p.name === name);
      if (p) bowling.push(p);
    }
  }
  return {
    id: m.id,
    format: m.format,
    opponent: opponent(m, team),
    batting,
    bowling,
  };
}
export function totals(games) {
  const bat = games.flatMap((g) => g.batting),
    bowl = games.flatMap((g) => g.bowling);
  const sum = (list, k) => list.reduce((v, p) => v + Number(p[k] || 0), 0);
  const rate = (n, d) => (d ? (n / d).toFixed(2) : "—");
  const runs = sum(bat, "r"),
    balls = sum(bat, "b"),
    legal = sum(bowl, "legal");
  return {
    Runs: runs,
    Innings: bat.length,
    Average: rate(runs, sum(bat, "out")),
    "Strike rate": rate(runs * 100, balls),
    Highest: bat.length ? bat.reduce((n, p) => Math.max(n, p.r), 0) : "—",
    Fours: sum(bat, "f"),
    Sixes: sum(bat, "s"),
    Wickets: sum(bowl, "w"),
    Overs: Math.floor(legal / 6) + "." + (legal % 6),
    Economy: rate(sum(bowl, "r") * 6, legal),
  };
}
