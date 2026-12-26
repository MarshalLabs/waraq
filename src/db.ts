import pg from "pg";
import { config } from "./config.ts";

// bigint → number. Safe: amounts are in fils/agorot and stay far below 2^53.
pg.types.setTypeParser(20, (v) => {
  const n = Number(v);
  if (!Number.isSafeInteger(n)) throw new Error("bigint out of safe range");
  return n;
});
pg.types.setTypeParser(1082, (v) => v); // date stays "YYYY-MM-DD"

const appPool = new pg.Pool({ connectionString: config.appUrl, max: 10, options: "-c timezone=Asia/Amman",  statement_timeout: 10_000 });
const authPool = new pg.Pool({ connectionString: config.authUrl, max: 5, statement_timeout: 10_000 });

export type Row = Record<string, any>;
export interface Db {
  all<T = Row>(sql: string, args?: unknown[]): Promise<T[]>;
  one<T = Row>(sql: string, args?: unknown[]): Promise<T | undefined>;
  run(sql: string, args?: unknown[]): Promise<number>;
}
const wrap = (q: { query: (sql: string, args?: any[]) => Promise<pg.QueryResult> }): Db => ({
  all: async (s, a) => (await q.query(s, a)).rows as any,
  one: async (s, a) => (await q.query(s, a)).rows[0] as any,
  run: async (s, a) => (await q.query(s, a)).rowCount ?? 0,
});

/** Identity database. It cannot see any business data. */
export const iam: Db = wrap(authPool);

export async function iamTx<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  return tx(authPool, fn);
}

async function tx<T>(pool: pg.Pool, fn: (db: Db) => Promise<T>, before?: (c: pg.PoolClient) => Promise<unknown>): Promise<T> {
  const c = await pool.connect();
  let broken: Error | undefined;
  try {
    await c.query("begin");
    await before?.(c);
    const out = await fn(wrap(c));
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback").catch((err) => { broken = err; });
    throw e;
  } finally {
    c.release(broken);
  }
}

/**
 * The only door to business data. The tenant is fixed for one transaction, and PostgreSQL
 * itself hides every other tenant's rows. Without this call every table looks empty.
 */
export function withTenant<T>(tenantId: string, userId: string | null, fn: (db: Db) => Promise<T>): Promise<T> {
  return tx(appPool, fn, (c) =>
    c.query("select set_config('app.tenant_id', $1, true), set_config('app.user_id', $2, true)", [tenantId, userId ?? ""]));
}

export const closeDb = () => Promise.all([appPool.end(), authPool.end()]);
export const rawAppPool = appPool; // tests only: proves what the role itself can do
