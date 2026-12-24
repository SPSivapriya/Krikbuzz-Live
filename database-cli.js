import { parseArgs } from "node:util";
// Use Neon's direct connection for migrations and bulk imports.
if (process.env.DATABASE_URL_UNPOOLED)
  process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;
const { pool, migrate, verify } = await import("./db.js");
try {
  const {
    positionals: [cmd],
    values,
  } = parseArgs({
    allowPositionals: true,
    options: { source: { type: "string" } },
  });
  if (cmd === "migrate") {
    await migrate();
    console.log("PostgreSQL schema ready");
  } else if (cmd === "verify")
    console.log("Sequence and innings checked", await verify());
  else if (cmd === "import")
    console.log(
      await (await import("./sqlite-import.js")).transfer(values.source),
    );
  else throw Error("Use db:migrate, db:import or db:verify");
} catch (e) {
  console.error("Database command failed:", e.code || e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
