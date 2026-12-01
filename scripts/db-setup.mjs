// One-time local PostgreSQL bootstrap (owner-approved 2026-12-01).
// Reads PG_ADMIN_URL (superuser, temporary) from .env, creates a least-privilege role and database,
// writes DATABASE_URL to .env and removes PG_ADMIN_URL. Never prints passwords. Idempotent.
//   node scripts/db-setup.mjs [--db smart_learning_ai] [--role slai_app] [--keep-admin-url]
import { randomBytes } from "node:crypto";
import pg from "pg";
import { readEnv, updateEnv } from "./lib-env.mjs";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const dbName = opt("--db", "smart_learning_ai");
const role = opt("--role", "slai_app");
const ident = /^[a-z_][a-z0-9_]{0,62}$/;
if (!ident.test(dbName) || !ident.test(role)) {
  console.error("ERROR: --db/--role must be lowercase identifiers");
  process.exit(2);
}

const env = readEnv();
if (!env.PG_ADMIN_URL) {
  console.error("ERROR: PG_ADMIN_URL is not set in .env (postgres://postgres:<password>@localhost:5432/postgres)");
  process.exit(2);
}
if (env.DATABASE_URL) {
  console.log("DATABASE_URL already present in .env — nothing to do. Remove it first to recreate credentials.");
  process.exit(0);
}

const admin = new pg.Client({ connectionString: env.PG_ADMIN_URL });
const password = randomBytes(24).toString("hex");
try {
  await admin.connect();
  const { rows: v } = await admin.query("SHOW server_version");
  console.log(`Connected as admin to PostgreSQL ${v[0].server_version}`);

  const roleExists = (await admin.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [role])).rowCount > 0;
  // Identifiers are validated above; the password is hex so it is safe inside a literal.
  if (roleExists) {
    await admin.query(`ALTER ROLE ${role} WITH LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE`);
    console.log(`Role ${role} existed: password rotated`);
  } else {
    await admin.query(`CREATE ROLE ${role} WITH LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE`);
    console.log(`Role ${role} created`);
  }

  const dbExists = (await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName])).rowCount > 0;
  if (dbExists) {
    console.log(`Database ${dbName} already exists (left untouched; ownership not changed)`);
  } else {
    await admin.query(`CREATE DATABASE ${dbName} OWNER ${role} ENCODING 'UTF8' TEMPLATE template0`);
    console.log(`Database ${dbName} created (owner ${role}, UTF8)`);
  }
  await admin.query(`REVOKE CONNECT ON DATABASE ${dbName} FROM PUBLIC`);
  await admin.query(`GRANT CONNECT ON DATABASE ${dbName} TO ${role}`);
} catch (e) {
  console.error(`ERROR: ${e.message}`);
  process.exit(1);
} finally {
  await admin.end().catch(() => {});
}

const u = new URL(env.PG_ADMIN_URL);
const appUrl = `postgres://${role}:${password}@${u.hostname}:${u.port || 5432}/${dbName}`;

// Verify the new credentials before touching .env further.
const check = new pg.Client({ connectionString: appUrl });
try {
  await check.connect();
  const { rows } = await check.query("SELECT current_user, current_database()");
  console.log(`Verified app login: ${rows[0].current_user}@${rows[0].current_database}`);
} catch (e) {
  console.error(`ERROR: app role cannot connect: ${e.message}`);
  process.exit(1);
} finally {
  await check.end().catch(() => {});
}

updateEnv({ DATABASE_URL: appUrl, ...(args.includes("--keep-admin-url") ? {} : { PG_ADMIN_URL: null }) });
console.log("Wrote DATABASE_URL to .env" + (args.includes("--keep-admin-url") ? "" : " and removed PG_ADMIN_URL"));
