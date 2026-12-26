import type { Db } from "../db.ts";
/** Written in the same transaction as the change, so there is never a change without its record. */
export const audit = (db: Db, action: string, target = "", detail: Record<string, unknown> = {}) =>
  db.run("insert into audit_log(action, target, detail) values ($1,$2,$3)", [action, target.slice(0, 200), JSON.stringify(detail)]);
