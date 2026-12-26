import { DatabaseSync, backup } from "node:sqlite";
import { inflateRawSync } from "node:zlib";
import { mkdirSync, chmodSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { get, run, all, tx, lock, verify } from "./db.js";
import { record } from "./records.js";
const columns = {
  users: "id,email,name,hash,salt,role",
  sessions: "token,uid,expiry",
  chat: "id,name,text",
  limits: "uid,t",
  summaries: "i,data",
  subs: "endpoint,data",
  config: "id,data",
  picks: 'uid,innings,"over",bucket,points',
};
const history = {
  matches:
    "id,first_seq,last_seq,started,status,completed,winner,margin,result",
  innings: "id,match_id,team,runs,wickets,legal,extras,first_seq,last_seq,done",
};
function normalize(row) {
  const obj = { ...row };
  if (obj.hash) obj.hash = Buffer.from(obj.hash);
  if (obj.data !== undefined)
    obj.data = JSON.parse(
      typeof obj.data === "string"
        ? obj.data
        : inflateRawSync(obj.data).toString(),
    );
  return obj;
}
export async function transfer(source) {
  if (!source) throw Error("Supply --source ./match.sqlite");
  mkdirSync("backups", { recursive: true, mode: 0o700 });
  const file = "backups/pre-postgres-" + randomUUID() + ".sqlite";
  const original = new DatabaseSync(source, { readOnly: true });
  try {
    await backup(original, file);
  } finally {
    original.close();
  }
  chmodSync(file, 0o600);
  console.log("Private snapshot:", file);
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    if (
      db.prepare("pragma integrity_check").get().integrity_check !== "ok" ||
      db.prepare("pragma foreign_key_check").get()
    )
      throw Error("SQLite integrity failure");
    const hasHistory = !!db
      .prepare("select name from sqlite_master where name='history_version'")
      .get();
    if (
      hasHistory &&
      db.prepare("select version from history_version").get()?.version !== 1
    )
      throw Error("Unsupported history version");
    const tables = {
      ...columns,
      balls: "seq,data" + (hasHistory ? ",match_id,innings_id" : ""),
      ...(hasHistory ? history : {}),
    };
    const read = (name, cols = tables[name]) =>
      db
        .prepare(
          "select " +
            cols +
            " from " +
            name +
            " order by " +
            (name === "limits"
              ? "uid,t"
              : cols.split(",")[0] +
                (name === "picks" ? ',innings,"over"' : "")),
        )
        .iterate();
    const hash = createHash("sha256");
    for (const name of Object.keys(tables)) {
      hash.update(name);
      for (const row of read(name)) hash.update(JSON.stringify(normalize(row)));
    }
    const fingerprint = hash.digest("hex");
    return await tx(async () => {
      await lock();
      if (await get("select 1 from imports where fingerprint=?", fingerprint))
        return "Already imported. No changes.";
      for (const name of [
        ...Object.keys(columns),
        "balls",
        "match_archives",
        "matches",
        "innings",
        "imports",
        "players",
      ]) {
        if (await get("select 1 from " + name + " limit 1"))
          throw Error(
            "Target is not empty. Use a fresh database before first start.",
          );
      }
      let seq = 0,
        expected = 1;
      for (const row of read("balls")) {
        const { data: b } = normalize(row);
        if (
          row.seq !== ++seq ||
          b.seq !== seq ||
          b.innings !== expected ||
          b.type !== "ball" ||
          (hasHistory &&
            (row.match_id !== Math.ceil(expected / 2) ||
              row.innings_id !== expected))
        )
          throw Error("Sequence or link mismatch at " + seq);
        await record(b);
        if (b.score.done) expected++;
      }
      for (const [name, cols] of Object.entries(columns)) {
        const sql =
          "insert into " +
          name +
          "(" +
          cols +
          ") values(" +
          cols
            .split(",")
            .map(() => "?")
            .join() +
          ")";
        for (const row of read(name))
          await run(sql, ...Object.values(normalize(row)));
      }
      // Compare every field, including BLOB password hashes and decoded JSON, before commit.
      for (const [name, cols] of Object.entries(tables)) {
        const order =
          name === "limits"
            ? "uid,t"
            : name === "picks"
              ? 'uid,innings,"over"'
              : cols.split(",")[0] +
                (["sessions", "subs"].includes(name) ? ' collate "C"' : "");
        const rows = read(name);
        let count = 0;
        while (true) {
          const batch = await all(
            "select " +
              cols +
              " from " +
              name +
              " order by " +
              order +
              " limit 500 offset ?",
            count,
          );
          for (const dest of batch) {
            const src = rows.next();
            if (src.done || !isDeepStrictEqual(normalize(src.value), dest))
              throw Error("Mismatch in " + name + " row " + (count + 1));
            count++;
          }
          if (batch.length < 500) break;
        }
        if (!rows.next().done) throw Error("Missing rows in " + name);
        console.log("Checked", name, count);
      }
      for (const name of ["users", "chat"]) {
        const n = (await get("select coalesce(max(id),0)+1 n from " + name)).n;
        await run(
          "alter table " + name + " alter column id restart with " + Number(n),
        );
      }
      await verify();
      await run(
        "insert into imports(fingerprint,ball_count) values(?,?)",
        fingerprint,
        seq,
      );
      return "Imported and verified " + seq + " deliveries.";
    });
  } finally {
    db.close();
  }
}
