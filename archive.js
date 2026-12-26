import { get, all, run, tx } from "./db.js";
import { gzip, gunzip } from "node:zlib";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
const pack = promisify(gzip),
  unpack = promisify(gunzip);
const sha = (b) => createHash("sha256").update(b).digest("hex");
const cols = "seq,innings_id,match_id,stream,provider_event_id,data";
const maxRaw = 64 * 1024 * 1024;
const retained = new Map(),
  pending = new Map();
let cacheBytes = 0;
async function decode(a, fresh = false) {
  const key = a.match_id + ":" + a.checksum;
  if (!fresh && retained.has(key)) return retained.get(key).rows;
  if (!fresh && pending.has(key)) return pending.get(key);
  const task = (async () => {
    const bytes = await unpack(a.payload, { maxOutputLength: maxRaw });
    if (bytes.length !== a.raw_bytes || sha(bytes) !== a.checksum)
      throw Error("Archive checksum failed");
    const rows = JSON.parse(bytes);
    if (
      !Array.isArray(rows) ||
      rows.length !== a.ball_count ||
      rows.some(
        (r, i) =>
          r.seq !== a.first_seq + i ||
          r.data.seq !== r.seq ||
          r.data.innings !== r.innings_id ||
          r.match_id !== a.match_id ||
          r.stream !== a.stream,
      ) ||
      rows.at(-1).seq !== a.last_seq
    )
      throw Error("Invalid archive sequence");
    // Limit cached uncompressed JSON size; a large fixture still works uncached.
    const weight = bytes.length * 2;
    if (weight <= 16 * 1024 * 1024) {
      while (
        retained.size &&
        (cacheBytes + weight > 16 * 1024 * 1024 || retained.size >= 8)
      ) {
        const k = retained.keys().next().value;
        cacheBytes -= retained.get(k).weight;
        retained.delete(k);
      }
      if (retained.has(key)) cacheBytes -= retained.get(key).weight;
      retained.set(key, { rows, weight });
      cacheBytes += weight;
    }
    return rows;
  })().finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}
const archiveFor = (id) =>
  get("select * from match_archives where match_id=?", id);
// Within one MVCC snapshot, the move/restore is atomic to all readers.
export async function fixtureRows(id) {
  return tx(async () => {
    const a = await archiveFor(id);
    return a
      ? decode(a)
      : all("select " + cols + " from balls where match_id=? order by seq", id);
  }, true);
}
export async function fixturePage(id, innings, before, limit) {
  return tx(async () => {
    const a = await archiveFor(id);
    if (a)
      return (await decode(a))
        .filter((r) => r.seq < before && (!innings || r.innings_id === innings))
        .slice(-limit)
        .reverse();
    return all(
      "select " +
        cols +
        " from balls where match_id=?" +
        (innings ? " and innings_id=?" : "") +
        " and seq<? order by seq desc limit ?",
      id,
      ...(innings ? [innings] : []),
      before,
      limit,
    );
  }, true);
}
export async function fixtureAnalytics(id, hot, project) {
  return tx(async () => {
    const a = await archiveFor(id);
    return a ? (await decode(a)).map(project) : hot();
  }, true);
}
export async function streamBatch(stream, after, end, limit = 100) {
  return tx(async () => {
    const a = await get(
      "select match_id,first_seq,last_seq from match_archives where stream=? and last_seq>? and first_seq<=? order by first_seq limit 1",
      stream,
      after,
      end,
    );
    if (a && a.first_seq <= after + 1) {
      const rows = await decode(await archiveFor(a.match_id));
      return rows.slice(
        Math.max(0, after - a.first_seq + 1),
        Math.min(
          rows.length,
          end - a.first_seq + 1,
          after - a.first_seq + 1 + limit,
        ),
      );
    }
    return all(
      "select seq,data from balls where stream=? and seq>? and seq<=? order by seq limit ?",
      stream,
      after,
      Math.min(end, a ? a.first_seq - 1 : end),
      limit,
    );
  }, true);
}
// Default manual dry run. No live fixture or stream head can be archived.
export async function archiveCandidates(days = 7, limit = 10) {
  if (
    !Number.isSafeInteger(days) ||
    days < 0 ||
    days > 36500 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100
  )
    throw Error("Invalid archive policy");
  return all(
    `select m.id,m.stream,m.first_seq,m.last_seq,m.completed
    from matches m where status='completed' and completed<=?
    and exists(select 1 from matches newer where newer.stream=m.stream and newer.id>m.id)
    and not exists(select 1 from match_archives a where a.match_id=m.id)
    order by m.completed,m.id limit ?`,
    Date.now() - Math.max(60000, days * 86400000),
    limit,
  );
}
export async function archiveMatch(id, days = 7) {
  if (
    !Number.isSafeInteger(days) ||
    days < 0 ||
    days > 36500 ||
    !Number.isSafeInteger(id) ||
    id < 1
  )
    throw Error("Invalid archive policy");
  return tx(async () => {
    await run("select pg_advisory_xact_lock(874624)");
    const m = await get(
      `select m.* from matches m where m.id=? and m.status='completed' and m.completed<=?
      and exists(select 1 from matches newer where newer.stream=m.stream and newer.id>m.id)
      and not exists(select 1 from match_archives a where a.match_id=m.id)`,
      id,
      Date.now() - Math.max(60000, days * 86400000),
    );
    if (!m) return null;
    // Row locks prevent a delayed AI commentary UPDATE from changing rows mid-copy.
    const rows = await all(
      "select " + cols + " from balls where match_id=? order by seq for update",
      id,
    );
    if (
      rows.length !== m.last_seq - m.first_seq + 1 ||
      rows.some((r, i) => r.seq !== m.first_seq + i || r.stream !== m.stream)
    )
      throw Error("Refusing archive: incomplete fixture");
    const raw = Buffer.from(JSON.stringify(rows));
    if (raw.length > maxRaw)
      throw Error("Fixture exceeds archive safety limit");
    const payload = await pack(raw, { level: 6 });
    const checksum = sha(raw);
    const a = {
      match_id: id,
      stream: m.stream,
      first_seq: m.first_seq,
      last_seq: m.last_seq,
      ball_count: rows.length,
      raw_bytes: raw.length,
      checksum,
      payload,
    };
    await decode(a);
    await run(
      "insert into match_archives(match_id,stream,first_seq,last_seq,ball_count,ai_count,raw_bytes,checksum,payload) values(?,?,?,?,?,?,?,?,?)",
      id,
      m.stream,
      m.first_seq,
      m.last_seq,
      rows.length,
      rows.filter((r) => r.data.ai === true).length,
      raw.length,
      checksum,
      payload,
    );
    // Preserve declaration flags even when a pre-migration writer finished an innings.
    await run(
      "update innings i set declared=coalesce((b.data->'score'->>'declared')::boolean,false) from balls b where b.innings_id=i.id and b.seq=i.last_seq and i.match_id=?",
      id,
    );
    const result = await run("delete from balls where match_id=?", id);
    if (result.rowCount !== rows.length) throw Error("Archive delete mismatch");
    return {
      id,
      balls: rows.length,
      rawBytes: raw.length,
      compressedBytes: payload.length,
    };
  });
}
export async function restoreMatch(id) {
  if (!Number.isSafeInteger(id) || id < 1) throw Error("Invalid fixture ID");
  return tx(async () => {
    await run("select pg_advisory_xact_lock(874624)");
    const a = await archiveFor(id);
    if (!a) return false;
    const rows = await decode(a);
    // Parameter bounded, preserving every column and the original sequence.
    for (let i = 0; i < rows.length; i += 100) {
      const batch = rows.slice(i, i + 100);
      await run(
        "insert into balls(seq,innings_id,match_id,stream,provider_event_id,data) values " +
          batch.map(() => "(?,?,?,?,?,?::jsonb)").join(","),
        ...batch.flatMap((r) => [
          r.seq,
          r.innings_id,
          r.match_id,
          r.stream,
          r.provider_event_id,
          r.data,
        ]),
      );
    }
    await run("delete from match_archives where match_id=?", id);
    return true;
  });
}
export async function storageStats() {
  return tx(async () => {
    const counts = {};
    for (const t of ["matches", "innings", "balls", "users", "picks", "chat"])
      counts[t] = (await get("select count(*) n from " + t)).n;
    const a = await get(
      "select count(*) fixtures,coalesce(sum(ball_count),0)::bigint balls,coalesce(sum(octet_length(payload)),0)::bigint bytes,coalesce(sum(raw_bytes),0)::bigint raw_bytes from match_archives",
    );
    const avg = Number(
      (
        await get(
          "select coalesce(avg(pg_column_size(data)),0) n from (select data from balls order by seq desc limit 200) b",
        )
      ).n,
    );
    return {
      ...counts,
      balls: counts.balls + a.balls,
      hotBalls: counts.balls,
      archivedBalls: a.balls,
      archivedFixtures: a.fixtures,
      archiveBytes: a.bytes,
      archiveRawBytes: a.raw_bytes,
      completed: (
        await get("select count(*) n from matches where status='completed'")
      ).n,
      active:
        (await get("select id from matches where status='live' limit 1"))?.id ??
        null,
      bytes: (await get("select pg_database_size(current_database()) n")).n,
      ballsTableBytes: (await get("select pg_total_relation_size('balls') n"))
        .n,
      archiveTableBytes: (
        await get("select pg_total_relation_size('match_archives') n")
      ).n,
      averageBytes: Math.round(avg),
      dailyPayload: Math.round(avg * 129600),
      archiveDryRun: await get(
        "select count(*) n,coalesce(sum(last_seq-first_seq+1),0)::bigint deliveries from matches m where status='completed' and completed<? and not exists(select 1 from match_archives a where a.match_id=m.id) and exists(select 1 from matches newer where newer.stream=m.stream and newer.id>m.id)",
        Date.now() - 7 * 86400000,
      ),
    };
  }, true);
}
export async function verifyStorage() {
  return tx(async () => {
    const ranges =
      await all(`select stream,first_seq,last_seq,count(*) n,min(seq) low,max(seq) high from (
      select m.stream,m.first_seq,m.last_seq,b.seq from matches m join balls b on b.match_id=m.id
    ) x group by stream,first_seq,last_seq
    union all select stream,first_seq,last_seq,ball_count::bigint n,first_seq low,last_seq high from match_archives order by stream,first_seq`);
    const ends = new Map();
    for (const r of ranges) {
      if (
        r.first_seq !== (ends.get(r.stream) || 0) + 1 ||
        r.n !== r.last_seq - r.first_seq + 1 ||
        r.low !== r.first_seq ||
        r.high !== r.last_seq
      )
        throw Error("Sequence mismatch");
      ends.set(r.stream, r.last_seq);
    }
    if (
      await get(`select 1 from innings i left join balls b on b.innings_id=i.id and b.seq=i.last_seq
      where not exists(select 1 from match_archives a where a.match_id=i.match_id) and
      (b.seq is null or (b.data->'score'->>'runs')::int<>i.runs or (b.data->'score'->>'wickets')::int<>i.wickets or (b.data->'score'->>'legal')::int<>i.legal) limit 1`)
    )
      throw Error("Innings mismatch");
    const ids = await all(
      "select match_id from match_archives order by match_id",
    );
    for (const { match_id } of ids) {
      const rows = await decode(await archiveFor(match_id), true);
      const last = new Map();
      for (const r of rows) last.set(r.innings_id, r);
      for (const i of await all(
        "select * from innings where match_id=?",
        match_id,
      )) {
        const b = last.get(i.id),
          s = b?.data.score;
        if (
          !s ||
          b.seq !== i.last_seq ||
          s.runs !== i.runs ||
          s.wickets !== i.wickets ||
          s.legal !== i.legal
        )
          throw Error("Archived innings mismatch");
      }
    }
    return {
      n: ends.get("demo") || 0,
      latest: ends.get("demo") || 0,
      archivedFixtures: ids.length,
    };
  }, true);
}
