import { DatabaseSync, backup } from "node:sqlite";
import { mkdirSync, statSync, existsSync, rmSync } from "node:fs";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { join } from "node:path";
export const encode = (b) => deflateRawSync(JSON.stringify(b));
export const json = (row) =>
  typeof row.data === "string" ? row.data : inflateRawSync(row.data).toString();
const size = (p) => (existsSync(p) ? statSync(p).size : 0);
const check = (db) => {
  if (
    db.prepare("pragma integrity_check").get().integrity_check !== "ok" ||
    db.prepare("pragma foreign_key_check").get()
  )
    throw Error("Database validation failed");
};
function writer(db) {
  const match = db.prepare(
    "insert into matches(id,first_seq,last_seq,started,status) values(?,?,?,?,'live') on conflict(id) do update set last_seq=excluded.last_seq",
  );
  const inning = db.prepare(
    "insert into innings values(?,?,?,?,?,?,?,?,?,?) on conflict(id) do update set runs=excluded.runs,wickets=excluded.wickets,legal=excluded.legal,extras=excluded.extras,last_seq=excluded.last_seq,done=excluded.done",
  );
  const finish = db.prepare(
    "update matches set status='completed',completed=?,winner=?,margin=?,result=? where id=?",
  );
  const link = db.prepare(
    "update balls set match_id=?,innings_id=? where seq=?",
  );
  return (b) => {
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
    match.run(id, b.seq, b.seq, b.time ?? null);
    inning.run(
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
    );
    link.run(id, i, b.seq);
    if (i % 2 === 0 && s.done) {
      let diff = s.target - 1 - s.runs,
        w = diff > 0 ? "India" : diff < 0 ? "Australia" : null,
        m = diff > 0 ? diff : diff < 0 ? 10 - s.wickets : 0;
      finish.run(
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
  };
}
function migrate(db, file) {
  db.exec("PRAGMA foreign_keys=ON; BEGIN IMMEDIATE");
  try {
    db.exec(`create table history_version(version integer, backup text);
create table matches(id integer primary key, first_seq integer,last_seq integer,started integer,status text,completed integer,winner text,margin integer,result text);
create index completed_matches on matches(status,id desc);
create index match_dates on matches(completed);
create table innings(id integer primary key,match_id integer references matches(id),team text,runs integer,wickets integer,legal integer,extras integer,first_seq integer,last_seq integer,done integer,unique(match_id,team));
alter table balls add column match_id integer references matches(id);
alter table balls add column innings_id integer references innings(id);
create index match_balls on balls(match_id,seq);
create index innings_balls on balls(innings_id,seq);`);
    let record = writer(db),
      cursor = 0,
      previous;
    const batch = db.prepare(
      "select seq,data from balls where seq>? order by seq limit 250",
    );
    while (true) {
      let rows = batch.all(cursor);
      if (!rows.length) break;
      for (let row of rows) {
        let b = JSON.parse(row.data);
        if (
          b.seq !== row.seq ||
          row.seq !== cursor + 1 ||
          b.innings !==
            (previous ? previous.innings + Number(previous.done) : 1)
        )
          throw Error(
            "Incomplete historical sequence near " +
              row.seq +
              ". Migration cancelled.",
          );
        record(b);
        previous = b.score;
        cursor = row.seq;
      }
    }
    if (
      db
        .prepare("select count(*) n from balls where match_id is not null")
        .get().n !== db.prepare("select count(*) n from balls").get().n
    )
      throw Error("Missing links");
    db.prepare("insert into history_version values(1,?)").run(file);
    check(db);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
export async function setup(db) {
  db.exec("pragma foreign_keys=ON");
  if (
    !db
      .prepare("select 1 from sqlite_master where name='history_version'")
      .get()
  ) {
    let file = null;
    if (db.location()) {
      mkdirSync("backups", { recursive: true, mode: 0o700 });
      file = join("backups", "before-history-" + Date.now() + ".sqlite");
      await backup(db, file);
      let copy = new DatabaseSync(file, { readOnly: true }),
        trial = file + ".trial";
      try {
        check(copy);
        await backup(copy, trial);
      } finally {
        copy.close();
      }
      let test = new DatabaseSync(trial);
      try {
        migrate(test, file);
      } finally {
        test.close();
        rmSync(trial, { force: true });
      }
      console.error("Verified backup and trial migration:", file);
    }
    migrate(db, file);
  }
  if (db.prepare("select version from history_version").get().version !== 1)
    throw Error("Unexpected version");
  return writer(db);
}
const overs = (n) => Math.floor(n / 6) + "." + (n % 6);
export function historyRoutes(app, db, get, all) {
  const root = "/api/history/matches";
  const innings = (id) =>
    all("select * from innings where match_id=? order by id", id);
  const ids = (v) => Number(String(v).replace(/^M/i, ""));
  const valid = (n) => Number.isSafeInteger(n) && n > 0;
  function details(id) {
    let m = get("select * from matches where id=? and status='completed'", id);
    if (!m) return null;
    m.innings = innings(id).map((i) => {
      let score = JSON.parse(
        json(get("select data from balls where seq=?", i.last_seq)),
      ).score;
      let bowl = {},
        fall = [],
        total = 0;
      for (let row of all(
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
        JSON.parse(
          get("select data from summaries where i=?", i.id)?.data || "{}",
        ).highlights || [];
      return {
        ...i,
        overs: overs(i.legal),
        rate: score.rate,
        players: score.players,
        bowling: Object.values(bowl),
        fall,
        highlights,
      };
    });
    return m;
  }
  app.get(root, (r, res) => {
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
    if (result) {
      where += " and coalesce(winner,'Tie')=?";
      p.push(result);
    }
    if (date) {
      where += " and completed>=? and completed<?";
      p.push(Date.parse(date), Date.parse(date) + 86400000);
    }
    let total = get("select count(*) n from matches where " + where, ...p).n;
    let matches = all(
      "select * from matches where " +
        where +
        " order by id desc limit ? offset ?",
      ...p,
      limit,
      (page - 1) * limit,
    );
    if (matches.length) {
      let rows = all(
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
    (r, res) => {
      let id = ids(r.params.id),
        m = valid(id) && details(id);
      if (!m) return res.status(404).json({ error: "Match unavailable" });
      res.json(m);
    },
  );
  app.get(root + "/:id/balls", (r, res) => {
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
      !get("select id from matches where id=? and status='completed'", id)
    )
      return res.status(404).json({ error: "Match unavailable" });
    let rows = all(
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
  app.get("/api/admin/database/stats", (r, res) => {
    if (r.user?.role !== "admin")
      return res.status(r.user ? 403 : 401).json({ error: "Admin only" });
    let counts = {};
    for (let table of ["matches", "innings", "balls", "users", "picks", "chat"])
      counts[table] = get("select count(*) n from " + table).n;
    let avg = Math.round(
      get(
        "select avg(length(cast(data as blob))) n from (select data from balls order by seq desc limit 200)",
      ).n || 0,
    );
    res.json({
      ...counts,
      completed: get("select count(*) n from matches where status='completed'")
        .n,
      active: get("select id from matches where status='live'")?.id ?? null,
      bytes: size(db.location() || ""),
      wal: size(db.location() + "-wal"),
      averageBytes: avg,
      dailyPayload: avg * 43200,
      backup: get("select backup from history_version").backup,
      archiveDryRun: get(
        "select count(*) n,sum(last_seq-first_seq+1) deliveries from matches where status='completed' and completed<?",
        Date.now() - 90 * 86400000,
      ),
    });
  });
  return (q) => {
    let ref = q.match(/match\s*#?\s*M?(\d+)/i);
    if (!ref && !/previous match|last match/i.test(q)) return null;
    let id = ref
      ? Number(ref[1])
      : get("select max(id) id from matches where status='completed'").id;
    let m = valid(id) && details(id);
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
