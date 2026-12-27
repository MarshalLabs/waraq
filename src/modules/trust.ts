/** How likely is this buyer to accept the parcel? Counted from the shop's own history, with every reason said out loud. */
import type { Db } from "../db.ts";
export type Level = "low" | "mid" | "high";
export interface Past { ok: number; bad: number; cityAll: number; cityBad: number }
/** Low means low risk. Paid orders carry no risk of a refused parcel, whatever the past says. */
export function trust(o: { payment: string; paid_at: unknown }, p: Past): { level: Level; why: ("paid" | "refused" | "loyal" | "first" | "city")[] } {
  if (o.paid_at) return { level: "low", why: ["paid"] };
  const why: ("refused" | "loyal" | "first" | "city")[] = []; let points = 0;
  if (p.bad) { why.push("refused"); points += p.bad >= p.ok ? 3 : 1; }
  if (p.ok) { why.push("loyal"); if (!p.bad) points -= 1; } else if (!p.bad) { why.push("first"); points += 1; }
  // A city says something only after ten finished orders there.
  if (p.cityAll >= 10 && p.cityBad / p.cityAll >= 0.25) { why.push("city"); points += 1; }
  return { level: points >= 2 ? "high" : points >= 1 ? "mid" : "low", why };
}
export async function past(db: Db, o: { id: string; customer_id: string | null; city: string }): Promise<Past> {
  const a = o.customer_id ? await db.one("select count(*) filter (where status = 'delivered')::int ok, count(*) filter (where status = 'refused')::int bad from orders where customer_id = $1 and id <> $2", [o.customer_id, o.id]) : null;
  const b = await db.one("select count(*)::int n, count(*) filter (where status = 'refused')::int bad from orders where city = $1 and city <> '' and status in ('delivered','refused') and channel <> 'pos' and created_at > now() - interval '180 days'", [o.city]);
  return { ok: a?.ok ?? 0, bad: a?.bad ?? 0, cityAll: b!.n, cityBad: b!.bad };
}
