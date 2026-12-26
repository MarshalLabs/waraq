import { readdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import pg from "pg";
if (existsSync(".env")) process.loadEnvFile(".env");

const url = process.env.DATABASE_OWNER_URL;
if (!url) throw new Error("DATABASE_OWNER_URL is missing");
const c = new pg.Client({ connectionString: url });
await c.connect();
await c.query("select pg_advisory_lock(727274)");
await c.query("create schema if not exists ops; create table if not exists ops.migrations (name text primary key, at timestamptz default now())");
const done = new Set((await c.query("select name from ops.migrations")).rows.map((r) => r.name));
const dir = new URL("../migrations/", import.meta.url);
for (const name of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
  if (done.has(name)) continue;
  await c.query("begin");
  try {
    await c.query(await readFile(new URL(name, dir), "utf8"));
    await c.query("insert into ops.migrations(name) values ($1)", [name]);
    await c.query("commit");
    console.log("applied", name);
  } catch (e) {
    await c.query("rollback");
    throw e;
  }
}
await c.end();
