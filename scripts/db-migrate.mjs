// Apply db/migrations/*.sql in order, each in its own transaction, recording them in schema_migrations.
// Uses an advisory lock so concurrent runs are safe. Refuses to run if an applied file was modified.
//   node scripts/db-migrate.mjs            apply pending migrations
//   node scripts/db-migrate.mjs --status   list applied/pending
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import pg from "pg";
import { loadEnvIntoProcess } from "./lib-env.mjs";

loadEnvIntoProcess();
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("ERROR: DATABASE_URL is not set (run `npm run db:setup` first)");
  process.exit(2);
}
const dir = path.resolve("db/migrations");
const files = fs.readdirSync(dir).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("SELECT pg_advisory_lock(727001)");
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
  const applied = new Map((await client.query("SELECT version, checksum FROM schema_migrations")).rows.map((r) => [r.version, r.checksum]));
  let n = 0;
  for (const f of files) {
    const sql = fs.readFileSync(path.join(dir, f), "utf8");
    const sum = createHash("sha256").update(sql).digest("hex");
    if (applied.has(f)) {
      if (applied.get(f) !== sum) throw new Error(`applied migration ${f} was modified (checksum mismatch)`);
      if (process.argv.includes("--status")) console.log(`applied  ${f}`);
      continue;
    }
    if (process.argv.includes("--status")) {
      console.log(`pending  ${f}`);
      continue;
    }
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)", [f, sum]);
      await client.query("COMMIT");
      console.log(`applied  ${f}`);
      n++;
    } catch (e) {
      await client.query("ROLLBACK");
      throw new Error(`${f}: ${e.message}`);
    }
  }
  if (!process.argv.includes("--status")) console.log(n ? `${n} migration(s) applied` : "schema up to date");
} catch (e) {
  console.error(`ERROR: ${e.message}`);
  process.exitCode = 1;
} finally {
  await client.query("SELECT pg_advisory_unlock(727001)").catch(() => {});
  await client.end();
}
