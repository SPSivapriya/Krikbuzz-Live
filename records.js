import { get, all, run } from "./db.js";
const bind =
  (sql) =>
  (...args) =>
    run(sql, ...args);
const json = (row) => JSON.stringify(row.data);

const match = bind(
  "insert into matches(id,first_seq,last_seq,started,status) values(?,?,?,?,'live') on conflict(id) do update set last_seq=excluded.last_seq",
);
const inning = bind(
  "insert into innings values(?,?,?,?,?,?,?,?,?,?,?) on conflict(id) do update set runs=excluded.runs,wickets=excluded.wickets,legal=excluded.legal,extras=excluded.extras,last_seq=excluded.last_seq,done=excluded.done",
);
const finish = bind(
  "update matches set status='completed',completed=?,winner=?,margin=?,result=? where id=?",
);
export async function record(b) {
  let s = b.score,
    i = b.innings,
    id = Math.ceil(i / 2);
  if (
    !Number.isSafeInteger(i) ||
    i < 1 ||
    s.innings !== i ||
    s.seq !== b.seq ||
    !Array.isArray(s.players)
  )
    throw Error("Unsupported ball format at " + b.seq);
  await match(id, b.seq, b.seq, b.time ?? null);
  await inning(
    i,
    id,
    s.team,
    s.runs,
    s.wickets,
    s.legal,
    s.runs - s.players.reduce((a, p) => a + p.r, 0),
    b.seq,
    b.seq,
    +s.done,
    ((i - 1) % 2) + 1,
  );
  if (s.legal <= 1)
    await run(
      "insert into players select ?,unnest(?::text[]) on conflict do nothing",
      s.team,
      s.players.map((p) => p.name),
    );
  await run(
    "insert into balls(seq,match_id,innings_id,data) values(?,?,?,?)",
    b.seq,
    id,
    i,
    b,
  );
  if (i % 2 === 0 && s.done) {
    let diff = s.target - 1 - s.runs,
      w = diff > 0 ? "India" : diff < 0 ? "Australia" : null,
      m = diff > 0 ? diff : diff < 0 ? 10 - s.wickets : 0;
    await finish(
      b.time ?? null,
      w,
      m,
      w
        ? w +
            " won by " +
            m +
            " " +
            (diff > 0 ? "run" : "wicket") +
            (m === 1 ? "" : "s")
        : "Match tied",
      id,
    );
  }
}
const overs = (n) => Math.floor(n / 6) + "." + (n % 6);
export function historyRoutes(app) {
  const root = "/api/history/matches";
  const innings = (id) =>
    all("select * from innings where match_id=? order by id", id);
  const ids = (v) => Number(String(v).replace(/^M/i, ""));
  const valid = (n) => Number.isSafeInteger(n) && n > 0;
  async function details(id) {
    let m = await get(
      "select * from matches where id=? and status='completed'",
      id,
    );
    if (!m) return null;
    m.innings = await Promise.all(
      (await innings(id)).map(async (i) => {
        let score = JSON.parse(
          json(await get("select data from balls where seq=?", i.last_seq)),
        ).score;
        let bowl = {},
          fall = [],
          total = 0;
        for (let row of await all(
          "select data from balls where innings_id=? order by seq",
          i.id,
        )) {
          let b = JSON.parse(json(row)),
            p = (bowl[b.bowler] ??= { name: b.bowler, legal: 0, r: 0, w: 0 });
          p.legal += +b.legal;
          p.r += b.runs;
          p.w += +b.wicket;
          total += b.runs;
          if (b.wicket) fall.push(b.batter + " at " + total);
        }
        let highlights =
          (await get("select data from summaries where i=?", i.id))?.data
            .highlights || [];
        return {
          ...i,
          overs: overs(i.legal),
          rate: score.rate,
          players: score.players,
          bowling: Object.values(bowl),
          fall,
          highlights,
        };
      }),
    );
    return m;
  }
  app.get(root, async (r, res) => {
    let { page = 1, limit = 10, date, team, result } = r.query;
    page = Number(page);
    limit = Number(limit);
    if (
      !valid(page) ||
      page > 1e7 ||
      !valid(limit) ||
      limit > 50 ||
      (team && !["India", "Australia"].includes(team)) ||
      (result && !["India", "Australia", "Tie"].includes(result)) ||
      (date &&
        (!/^\d{4}-\d\d-\d\d$/.test(date) ||
          !Number.isFinite(Date.parse(date)) ||
          new Date(date).toISOString().slice(0, 10) !== date))
    )
      return res.status(400).json({ error: "Invalid filter" });
    let where = "status='completed'",
      p = [];
    if (team) {
      where +=
        " and exists(select 1 from innings where match_id=matches.id and team=?)";
      p.push(team);
    }
    if (result) {
      where += " and coalesce(winner,'Tie')=?";
      p.push(result);
    }
    if (date) {
      where += " and completed>=? and completed<?";
      p.push(Date.parse(date), Date.parse(date) + 86400000);
    }
    let total = (
      await get("select count(*) n from matches where " + where, ...p)
    ).n;
    let matches = await all(
      "select * from matches where " +
        where +
        " order by id desc limit ? offset ?",
      ...p,
      limit,
      (page - 1) * limit,
    );
    if (matches.length) {
      let rows = await all(
        "select * from innings where match_id in (" +
          matches.map(() => "?").join() +
          ") order by id",
        ...matches.map((m) => m.id),
      );
      for (let m of matches)
        m.innings = rows.filter((i) => i.match_id === m.id);
    }
    res.json({
      matches,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    });
  });
  app.get(
    [root + "/:id", root + "/:id/scorecard", root + "/:id/highlights"],
    async (r, res) => {
      let id = ids(r.params.id),
        m = valid(id) && (await details(id));
      if (!m) return res.status(404).json({ error: "Match unavailable" });
      res.json(m);
    },
  );
  app.get(root + "/:id/balls", async (r, res) => {
    let id = ids(r.params.id),
      limit = Number(r.query.limit ?? 30),
      before = Number(r.query.before ?? Number.MAX_SAFE_INTEGER),
      i = Number(r.query.innings ?? 0);
    if (
      !valid(limit) ||
      limit > 100 ||
      !valid(before) ||
      (r.query.innings !== undefined && (!valid(i) || Math.ceil(i / 2) !== id))
    )
      return res.status(400).json({ error: "Invalid cursor or innings" });
    if (
      !valid(id) ||
      !(await get(
        "select id from matches where id=? and status='completed'",
        id,
      ))
    )
      return res.status(404).json({ error: "Match unavailable" });
    let rows = await all(
      "select data from balls where " +
        (i ? "innings_id" : "match_id") +
        "=? and seq<? order by seq desc limit ?",
      i || id,
      before,
      limit + 1,
    );
    let balls = rows.slice(0, limit).map((row) => JSON.parse(json(row)));
    res.json({ balls, next: rows.length > limit ? balls.at(-1).seq : null });
  });
  app.get("/api/admin/database/stats", async (r, res) => {
    if (r.user?.role !== "admin")
      return res.status(r.user ? 403 : 401).json({ error: "Admin only" });
    let counts = {};
    for (let table of ["matches", "innings", "balls", "users", "picks", "chat"])
      counts[table] = (await get("select count(*) n from " + table)).n;
    const avg = Math.round(
      (
        await get(
          "select avg(pg_column_size(data)) n from (select data from balls order by seq desc limit 200) b",
        )
      ).n || 0,
    );
    res.json({
      ...counts,
      completed: (
        await get("select count(*) n from matches where status='completed'")
      ).n,
      active:
        (await get("select id from matches where status='live'"))?.id ?? null,
      bytes: (await get("select pg_database_size(current_database()) n")).n,
      averageBytes: avg,
      dailyPayload: avg * 43200,
      archiveDryRun: await get(
        "select count(*) n,sum(last_seq-first_seq+1) deliveries from matches where status='completed' and completed<?",
        Date.now() - 90 * 86400000,
      ),
    });
  });
  return async (q) => {
    let ref = q.match(/match\s*#?\s*M?(\d+)/i);
    if (!ref && !/previous match|last match/i.test(q)) return null;
    let id = ref
      ? Number(ref[1])
      : (await get("select max(id) id from matches where status='completed'"))
          .id;
    let m = valid(id) && (await details(id));
    if (!m) return "Completed match unavailable.";
    let list = m.innings.filter(
      (i) =>
        !/india|australia/i.test(q) ||
        q.toLowerCase().includes(i.team.toLowerCase()),
    );
    if (/top scor|most runs|most wickets/i.test(q)) {
      let bowling = /most wickets/i.test(q),
        key = bowling ? "w" : "r",
        ps = list.flatMap((i) =>
          bowling ? i.bowling : i.players.filter((p) => p.b),
        ),
        max = Math.max(...ps.map((p) => p[key]));
      if (ps.length)
        return (
          ps
            .filter((p) => p[key] === max)
            .map((p) => p.name)
            .join(", ") +
          " — " +
          max +
          (bowling ? " wickets" : " runs")
        );
    }
    if (/won|winner|result/i.test(q)) return m.result;
    if (/score|runs/i.test(q))
      return list
        .map(
          (i) => i.team + " " + i.runs + "/" + i.wickets + " (" + i.overs + ")",
        )
        .join(", ");
    return "I can’t answer that from the recorded match data.";
  };
}
