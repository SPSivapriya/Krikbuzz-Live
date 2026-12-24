import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
if (!process.env.TEST_DATABASE_URL)
  throw Error("Set TEST_DATABASE_URL to a disposable PostgreSQL database");
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
const schema = (process.env.KB_TEST_SCHEMA =
  "kb_test_" + randomBytes(10).toString("hex"));
const { run, pool, migrate } = await import("./db.js");
try {
  await run("create schema " + schema);
  if ((await run("select current_schema() as s")).rows[0].s !== schema)
    throw Error("Test isolation failed");
  await migrate();
  await migrate();
  for (const file of process.argv.slice(2)) {
    const r = spawnSync(process.execPath, [file], { stdio: "inherit" });
    if (r.status !== 0) throw Error(file + " failed");
  }
} finally {
  await run("drop schema if exists " + schema + " cascade");
  await pool.end();
}
