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
    options: {
      source: { type: "string" },
      days: { type: "string" },
      limit: { type: "string" },
      apply: { type: "boolean", default: false },
      match: { type: "string" },
    },
  });
  if (cmd === "migrate") {
    await migrate();
    console.log("PostgreSQL schema ready");
  } else if (cmd === "archive") {
    const { archiveCandidates, archiveMatch } = await import("./archive.js");
    const days = Number(values.days ?? 7),
      limit = Number(values.limit ?? 10);
    const candidates = await archiveCandidates(days, limit);
    console.log(
      values.apply ? "Archiving eligible fixtures" : "Dry run; no changes",
      candidates,
    );
    if (values.apply)
      for (const m of candidates) console.log(await archiveMatch(m.id, days));
  } else if (cmd === "restore") {
    const { restoreMatch } = await import("./archive.js");
    console.log(
      (await restoreMatch(Number(values.match)))
        ? "Restored"
        : "No archive for fixture",
    );
  } else if (cmd === "verify")
    console.log("Sequence and innings checked", await verify());
  else if (cmd === "import")
    console.log(
      await (await import("./sqlite-import.js")).transfer(values.source),
    );
  else throw Error("Use db:migrate, db:import, db:verify, archive or restore");
} catch (e) {
  console.error("Database command failed:", e.code || e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
