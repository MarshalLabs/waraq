/** The numbers an owner decides with. All of them come from the orders and the books; none is estimated. */
import type { Db, Row } from "../db.ts";

const LOCAL = "(o.created_at at time zone 'Asia/Amman')::date";
// What an order really left: without tax, cost, courier and returned pieces.
const GAIN = "(o.total - o.tax - coalesce(n.goods,0) - o.courier_fee - k.cost)";
const JOIN = `cross join lateral (select coalesce(sum(round(i.cost::numeric * (i.qty - i.back) / i.qty)),0)::bigint cost from order_items i where i.order_id = o.id) k left join lateral (select sum(goods)::bigint goods from credit_notes c where c.order_id = o.id) n on true`;
const COUNTS = `count(*)::int orders, count(*) filter (where o.status = 'delivered')::int got, count(*) filter (where o.status in ('refused','returned'))::int back, count(*) filter (where o.status in ('new','confirmed','shipped'))::int open, coalesce(sum(o.total - o.returned) filter (where o.status = 'delivered'),0)::bigint sales, coalesce(sum(${GAIN}) filter (where o.status = 'delivered'),0)::bigint gain`;
export interface Report { steps: { views: number; cart: number; checkout: number; orders: number; got: number }; days: Row[]; sources: Row[]; cities: Row[]; couriers: Row[]; products: Row[]; deals: Row[]; hours: Row[] }

export async function report(db: Db, from: string, to: string): Promise<Report> {
  const p = [from, to], W = `${LOCAL} between $1::date and $2::date`, by = (what: string, more = "", limit = 30) => db.all(`select ${what} as key, ${COUNTS} from orders o ${JOIN} where ${W} and o.channel <> 'pos' ${more} group by 1 order by 2 desc limit ${limit}`, p);
  const v = await db.all("select key, sum(hits)::int n from visits where day between $1::date and $2::date and key in ('home','product','cart','checkout') group by key", p), n = (k: string) => v.find((x) => x.key === k)?.n ?? 0;
  const all = (await db.one(`select count(*)::int orders, count(*) filter (where status = 'delivered')::int got from orders o where ${W} and channel in ('store')`, p))!;
  return {
    steps: { views: n("product"), cart: n("cart"), checkout: n("checkout"), orders: all.orders, got: all.got },
    days: await db.all(`select d::date::text as key, coalesce(sum(o.total) filter (where o.status not in ('cancelled','refused','returned')),0)::bigint sales, count(o.id) filter (where o.status not in ('cancelled','refused','returned'))::int orders from generate_series($1::date, $2::date, '1 day') d left join orders o on ${LOCAL} = d::date group by d order by d`, p),
    sources: await by("case when o.source <> '' then o.source when o.channel = 'manual' then 'manual' else 'direct' end"),
    cities: await by("nullif(o.city, '')", "and o.city <> ''"),
    couriers: await db.all(`select y.name as key, ${COUNTS}, coalesce(sum(o.total - o.returned) filter (where o.status = 'delivered' and o.payment = 'cod' and o.settled_at is null),0)::bigint holds from orders o join couriers y on y.id = o.courier_id ${JOIN} where ${W} group by y.name order by 2 desc`, p),
    products: await db.all(`select p.id, p.name_ar, p.name_en, p.image, sum(i.qty - i.back)::int sold, sum(m.net)::bigint sales, sum(m.net - m.cost)::bigint gain, (select count(*)::int from order_items x join orders z on z.id = x.order_id join variants w on w.id = x.variant_id where w.product_id = p.id and z.status in ('refused','returned') and (z.created_at at time zone 'Asia/Amman')::date between $1::date and $2::date) back
      from orders o join order_items i on i.order_id = o.id join variants v on v.id = i.variant_id join products p on p.id = v.product_id
      cross join lateral (select round(i.total::numeric * (i.qty - i.back) / i.qty * case when o.subtotal = 0 then 0 else (o.subtotal - o.discount)::numeric / o.subtotal end * case when o.tax_inclusive then 10000.0 / (10000 + o.tax_bp) else 1 end) net, round(i.cost::numeric * (i.qty - i.back) / i.qty) as cost) m
      where ${W} and o.status = 'delivered' group by p.tenant_id, p.id order by gain desc limit 40`, p),
    deals: await db.all(`select coalesce(nullif(o.offer_name, ''), o.discount_code) as key, o.offer_name <> '' auto, count(*)::int orders, sum(o.discount)::bigint off, coalesce(sum(o.total) filter (where o.status = 'delivered'),0)::bigint sales from orders o where ${W} and (o.offer_name <> '' or o.discount_code is not null) and o.status <> 'cancelled' group by 1, 2 order by 3 desc limit 20`, p),
    hours: await db.all(`select extract(hour from o.created_at at time zone 'Asia/Amman')::int as key, count(*)::int orders from orders o where ${W} and o.channel in ('store','funnel') group by 1 order by 1`, p),
  };
}
