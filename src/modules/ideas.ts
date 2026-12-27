/** Advice for the owner, made only from the shop's own numbers. Each one says why, and leads to the page that acts on it. */
import type { Db } from "../db.ts";
export interface Idea { kind: "runout" | "baskets" | "asleep" | "courier" | "thin" | "quiet"; weight: number; name_ar?: string; name_en?: string; image?: string | null; n: number; v: number; m: number; id?: string }

export async function ideas(db: Db, may: { stock: boolean; customers: boolean; finance: boolean; settle: boolean }): Promise<Idea[]> {
  const out: Idea[] = [];
  if (may.stock) {
    // Days left at the speed of the last 30 days. Fewer than 3 sold says nothing about speed.
    const r = await db.one(`select p.id, p.name_ar, p.name_en, p.image, s.sold, l.free, floor(l.free * 30.0 / s.sold)::int days, (s.sold * v.price)::bigint worth
      from (select i.variant_id, sum(i.qty)::int sold from order_items i join orders o on o.id = i.order_id where o.status not in ('cancelled','refused','returned') and o.created_at > now() - interval '30 days' group by 1 having sum(i.qty) >= 3) s
      join variants v on v.id = s.variant_id join products p on p.id = v.product_id and p.status = 'active' join (select variant_id, greatest(sum(on_hand - reserved),0)::int free from stock_levels group by 1) l on l.variant_id = v.id
      where v.active and l.free * 30.0 / s.sold < 10 order by worth desc limit 1`);
    if (r) out.push({ kind: "runout", weight: 90, name_ar: r.name_ar, name_en: r.name_en, image: r.image, n: r.days, v: r.worth, m: r.sold, id: r.id });
    const a = await db.one(`select p.id, p.name_ar, p.name_en, p.image, sum(l.on_hand)::int n, sum(l.value)::bigint v from products p join variants v on v.product_id = p.id join stock_levels l on l.variant_id = v.id
      where p.status = 'active' and p.created_at < now() - interval '30 days' and l.on_hand > 0 and not exists (select 1 from order_items i join variants w on w.id = i.variant_id join orders o on o.id = i.order_id where w.product_id = p.id and o.status not in ('cancelled','refused','returned') and o.created_at > now() - interval '30 days')
      group by p.tenant_id, p.id order by 6 desc limit 1`);
    if (a) out.push({ kind: "asleep", weight: 50, name_ar: a.name_ar, name_en: a.name_en, image: a.image, n: a.n, v: a.v, m: 30, id: a.id });
  }
  if (may.customers) {
    const b = await db.one("select count(*)::int n, coalesce(sum(total),0)::bigint v from baskets where order_id is null and told_at is null and updated_at < now() - interval '20 minutes'");
    if (b!.n) out.push({ kind: "baskets", weight: 80, n: b!.n, v: b!.v, m: 0 });
    const q = await db.one("select count(*)::int n, coalesce(sum(spent),0)::bigint v from (select sum(o.total - o.returned) spent from orders o where o.customer_id is not null and o.status = 'delivered' group by o.customer_id having count(*) >= 2 and max(o.created_at) < now() - interval '60 days') x");
    if (q!.n) out.push({ kind: "quiet", weight: 40, n: q!.n, v: q!.v, m: 60 });
  }
  if (may.settle) {
    const k = await db.one("select count(*)::int n, coalesce(sum(total - returned),0)::bigint v, coalesce(max(extract(day from now() - updated_at)),0)::int m from orders where status = 'delivered' and payment = 'cod' and settled_at is null");
    if (k!.n && k!.m >= 7) out.push({ kind: "courier", weight: 85, n: k!.n, v: k!.v, m: k!.m });
  }
  if (may.finance) {
    const x = await db.one(`select p.id, p.name_ar, p.name_en, p.image, sum(i.qty)::int n, sum(i.total)::bigint sold, sum(i.cost)::bigint cost from order_items i join orders o on o.id = i.order_id join variants v on v.id = i.variant_id join products p on p.id = v.product_id
      where o.status = 'delivered' and i.qty > i.back and o.created_at > now() - interval '30 days' and i.cost > 0 group by p.tenant_id, p.id having sum(i.qty) >= 3 and sum(i.total) > 0 and sum(i.cost) > sum(i.total) * 0.8 order by 5 desc limit 1`);
    if (x) out.push({ kind: "thin", weight: 70, name_ar: x.name_ar, name_en: x.name_en, image: x.image, n: Math.round(((x.sold - x.cost) / x.sold) * 100), v: x.sold - x.cost, m: x.n, id: x.id });
  }
  return out.sort((a, b) => b.weight - a.weight).slice(0, 3);
}
