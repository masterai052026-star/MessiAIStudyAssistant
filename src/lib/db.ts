import pg from "pg";

// numeric -> JS number (scores/costs are small, bounded values); bigint counts -> number.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (v) => (v === null ? null : Number(v)));
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => (v === null ? null : Number(v)));
// date -> keep 'YYYY-MM-DD' string (avoids time-zone shifts)
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);

const g = globalThis as unknown as { __slaiPool?: pg.Pool };

export function pool(): pg.Pool {
  if (!g.__slaiPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not configured (see README: npm run db:setup)");
    g.__slaiPool = new pg.Pool({ connectionString: url, max: 10, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 5_000 });
  }
  return g.__slaiPool;
}

export type Queryable = Pick<pg.PoolClient, "query">;
type Param = string | number | boolean | null | Date | object;

export async function all<T>(sql: string, params: Param[] = [], c: Queryable = pool()): Promise<T[]> {
  return (await c.query(sql, params)).rows as T[];
}
export async function one<T>(sql: string, params: Param[] = [], c: Queryable = pool()): Promise<T | undefined> {
  return (await c.query(sql, params)).rows[0] as T | undefined;
}
export async function exec(sql: string, params: Param[] = [], c: Queryable = pool()): Promise<number> {
  return (await c.query(sql, params)).rowCount ?? 0;
}

/** Run fn inside a transaction on a dedicated client. */
export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const r = await fn(c);
    await c.query("COMMIT");
    return r;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

export async function getSetting(key: string, fallback = ""): Promise<string> {
  return (await one<{ value: string }>("SELECT value FROM settings WHERE key = $1", [key]))?.value ?? fallback;
}
export async function setSetting(key: string, value: string, c: Queryable = pool()) {
  await exec("INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [key, value], c);
}
