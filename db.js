import pg from "pg";
import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync } from "node:fs";
const env = process.env;
if (!env.DATABASE_URL)
  throw Error("Set DATABASE_URL in .env first. See POSTGRES.md");
const url = new URL(env.DATABASE_URL);
const tls =
  env.DB_SSL === "true" ||
  !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
  ["require", "verify-full", "verify-ca"].includes(
    url.searchParams.get("sslmode"),
  );
for (const k of [...url.searchParams.keys()])
  if (k.startsWith("ssl")) url.searchParams.delete(k);
const max = Number(env.DB_POOL_MAX || 10);
if (!Number.isInteger(max) || max < 1 || max > 100)
  throw Error("Invalid DB_POOL_MAX");
pg.types.setTypeParser(20, (v) => {
  const n = Number(v);
  if (!Number.isSafeInteger(n)) throw Error("Integer beyond JS safe range");
  return n;
});
const schema = env.KB_TEST_SCHEMA;
if (schema && !/^kb_test_[a-f0-9]+$/.test(schema))
  throw Error("Invalid test schema");
if (schema) url.searchParams.delete("options");
export const pool = new pg.Pool({
  connectionString: url.href,
  max,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
  options: schema ? "--search_path=" + schema : undefined,
  ssl: tls
    ? {
        rejectUnauthorized: true,
        ca: env.DB_CA_FILE ? readFileSync(env.DB_CA_FILE, "utf8") : undefined,
      }
    : false,
});
pool.on("error", (e) => console.error("Database connection error", e.code));
const scope = new AsyncLocalStorage();
// Only use ? placeholders in static SQL, never interpolate user input.
export function run(sql, ...args) {
  let i = 0;
  return (scope.getStore() || pool).query(
    sql.replaceAll("?", () => "$" + ++i),
    args,
  );
}
export async function all(sql, ...args) {
  return (await run(sql, ...args)).rows;
}
export async function get(sql, ...args) {
  return (await all(sql, ...args))[0];
}
export async function tx(fn, readOnly = false) {
  if (readOnly && scope.getStore()) return fn();
  const c = await pool.connect();
  try {
    await c.query(
      readOnly ? "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY" : "BEGIN",
    );
    const result = await scope.run(c, fn);
    await c.query("COMMIT");
    return result;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
export const lock = () => run("select pg_advisory_xact_lock(874621)");
export async function migrate() {
  await tx(async () => {
    await lock();
    await run(
      "create table if not exists schema_versions(version int primary key)",
    );
    if (!(await get("select 1 from schema_versions where version=1"))) {
      await run(
        readFileSync(new URL("./migrations/001.sql", import.meta.url), "utf8"),
      );
      await run("insert into schema_versions values(1)");
    }
    if (!(await get("select 1 from schema_versions where version=2"))) {
      await run(
        readFileSync(new URL("./migrations/002.sql", import.meta.url), "utf8"),
      );
      await run("insert into schema_versions values(2)");
    }
    if (!(await get("select 1 from schema_versions where version=3"))) {
      await run(
        readFileSync(new URL("./migrations/003.sql", import.meta.url), "utf8"),
      );
      await run("insert into schema_versions values(3)");
    }
    if (!(await get("select 1 from schema_versions where version=4"))) {
      await run(
        readFileSync(new URL("./migrations/004.sql", import.meta.url), "utf8"),
      );
      await run("insert into schema_versions values(4)");
    }
  });
}
export async function verify() {
  return (await import("./archive.js")).verifyStorage();
}
