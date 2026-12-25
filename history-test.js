import { DatabaseSync } from "node:sqlite";
import { fresh, advance, next } from "./engine.js";
import { deflateRawSync } from "node:zlib";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { transfer } from "./sqlite-import.js";
import { pool, get, run } from "./db.js";
import { scryptSync } from "node:crypto";
if (!process.env.KB_TEST_SCHEMA) throw Error("Use npm test");
const dir = mkdtempSync(join(tmpdir(), "kb-history-"));
const cwd = process.cwd();
process.chdir(dir);
try {
  const db = new DatabaseSync("legacy.sqlite");
  db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,name TEXT,hash TEXT,salt TEXT,role TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INT,expiry INT);
CREATE TABLE IF NOT EXISTS balls(seq INTEGER PRIMARY KEY,data TEXT);
CREATE TABLE IF NOT EXISTS picks(uid INT,innings INT,over INT,bucket TEXT,points INT,PRIMARY KEY(uid,innings,over));
CREATE TABLE IF NOT EXISTS chat(id INTEGER PRIMARY KEY,name TEXT,text TEXT);
CREATE TABLE IF NOT EXISTS limits(uid INT,t INT);
CREATE TABLE IF NOT EXISTS summaries(i INTEGER PRIMARY KEY,data TEXT);
CREATE TABLE IF NOT EXISTS subs(endpoint TEXT PRIMARY KEY,data TEXT);
CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY,data TEXT);`);
  db.prepare("insert into users values(1,?,?,?,?,?)").run(
    "test@example.org",
    "Fan",
    scryptSync("testing123", "salt", 64),
    "salt",
    "fan",
  );
  db.exec(`insert into sessions values('test',1,1234567890123);
insert into picks values(1,1,2,'6-10',10);
insert into limits values(1,1234567890123);
insert into chat values(5,'Fan','India');
insert into config values(1,'{"key":"test"}');
insert into subs values('test','{"endpoint":"test"}');
insert into summaries values(1,'{"highlights":[]}');
begin`);
  let s = fresh("T5");
  const add = db.prepare("insert into balls values(?,?)");
  for (let i = 1; i <= 1100; i++) {
    if (s.done)
      s = s.matchDone
        ? fresh("T5", s.matchId + 1, s.innings + 1, s.seq)
        : next(s);
    const b = advance(s, i % 17 === 0 ? "Wd" : i % 13 === 0 ? "W" : i % 3);
    const data = JSON.stringify(b);
    add.run(i, i <= 200 ? data : deflateRawSync(data));
  }
  db.exec("commit;update balls set seq=1200 where seq=12");
  await assert.rejects(transfer("legacy.sqlite"), /Sequence/);
  assert.equal((await get("select count(*) n from balls")).n, 0);
  db.exec("update balls set seq=12 where seq=1200");
  db.close();
  assert.match(await transfer("legacy.sqlite"), /1100/);
  assert.match(await transfer("legacy.sqlite"), /Already imported/);
  assert.deepEqual(
    (await get("select data from balls where seq=1100")).data.score,
    s,
  );
  assert.equal(
    (await get("insert into chat(name,text) values('a','b') returning id")).id,
    6,
  );
  assert.equal(
    (await get("select count(*) n from matches")).n,
    Math.ceil(s.innings / 2),
  );
  console.log("PASS rollback, 1100 mixed deliveries, hash, retry and identity");
} finally {
  await pool.end();
  process.chdir(cwd);
  rmSync(dir, { recursive: true, force: true });
}
