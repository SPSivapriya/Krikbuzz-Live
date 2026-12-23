import { DatabaseSync } from "node:sqlite";
import { fresh, advance, next } from "./engine.js";
import { setup, encode, json } from "./records.js";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "history-"));
process.chdir(dir);
let db = new DatabaseSync("legacy.sqlite");
db.exec("create table balls(seq integer primary key,data text);begin");
let s = fresh(),
  add = db.prepare("insert into balls values(?,?)"),
  raw = 0,
  compressed = 0;
for (let n = 1; n <= 1100; n++) {
  if (s.done) s = next(s);
  let b = advance(s, n % 17 === 0 ? "Wd" : n % 13 === 0 ? "W" : n % 3);
  add.run(n, JSON.stringify(b));
  raw += JSON.stringify(b).length;
  compressed += encode(b).length;
  assert.deepEqual(JSON.parse(json({ data: encode(b) })), b);
}
db.exec("commit");
await setup(db);
await setup(db);
let backup = new DatabaseSync(
  db.prepare("select backup from history_version").get().backup,
  { readOnly: true },
);
assert.deepEqual(
  db.prepare("select seq,data from balls order by seq").all(),
  backup.prepare("select * from balls order by seq").all(),
);
assert.equal(
  db.prepare("select count(*) n from balls where match_id is null").get().n,
  0,
);
assert.equal(
  db.prepare("select count(*) n from matches").get().n,
  Math.ceil(s.innings / 2),
);
assert.equal(db.prepare("select count(*) n from innings").get().n, s.innings);
assert.equal(
  db
    .prepare("select count(*) n from matches where status=" + "'completed'")
    .get().n,
  Math.floor((s.innings - 1 + Number(s.done)) / 2),
);
console.log(
  "PASS 1100 rows, verified backup, repeat migration, matches, innings, payload bytes",
  raw,
  compressed,
);
backup.close();
db.close();
let bad = new DatabaseSync(":memory:");
bad.exec(
  "create table balls(seq integer primary key,data text);insert into balls values(1,'invalid')",
);
await assert.rejects(setup(bad));
assert.equal(bad.prepare("pragma table_info(balls)").all().length, 2);
bad.close();
console.log("PASS migration rollback");
process.chdir(tmpdir());
rmSync(dir, { recursive: true, force: true });
