/** A shop's own accounts at other services. The secret part is sealed with a key that is not in the database, and is never shown again. */
import { open, seal } from "../core/crypto.ts";
import type { Db } from "../db.ts";

export type LinkKind = "pay" | "whatsapp" | "jofotara" | "meta" | "tiktok" | "snap";
export interface Link { kind: LinkKind; live: boolean; settings: Record<string, string>; secret: string; trouble: string; checked: Date | null }
export async function link(db: Db, kind: LinkKind): Promise<Link | null> {
  const r = await db.one("select * from integrations where kind = $1", [kind]);
  return r ? { kind, live: r.live, settings: r.settings, secret: r.sealed ? open(r.sealed) : "", trouble: r.trouble, checked: r.checked_at } : null;
}
export const liveLink = async (db: Db, kind: LinkKind) => { const l = await link(db, kind); return l?.live ? l : null; };
/** An empty secret keeps the saved one, so the owner can change a setting without finding the key again. */
export async function saveLink(db: Db, kind: LinkKind, live: boolean, settings: Record<string, string>, secret: string) {
  await db.run(`insert into integrations(kind, live, settings, sealed, checked_at) values ($1,$2,$3,$4, now())
    on conflict (tenant_id, kind) do update set live = excluded.live, settings = excluded.settings, sealed = case when excluded.sealed = '' then integrations.sealed else excluded.sealed end, checked_at = now(), trouble = ''`,
    [kind, live, settings, secret ? seal(secret) : ""]);
}
export const trouble = (db: Db, kind: LinkKind, text: string) => db.run("update integrations set trouble = $2 where kind = $1", [kind, text.slice(0, 300)]);
