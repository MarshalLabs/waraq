/** People who almost bought: baskets left at the order form, and people waiting for something to come back. Also what buyers say after they receive an order. */
import { token } from "../core/crypto.ts";
import { UserError } from "../core/util.ts";
import type { Db, Row } from "../db.ts";

// ── baskets ──
export const KEEP_BASKET = 30; // days
/** One open basket for each phone. Old ones are erased, so numbers of people who never bought do not pile up. */
export async function keepBasket(db: Db, b: { phone: string; name: string; lines: { v: string; q: number }[]; total: number }) {
  await db.run("delete from baskets where order_id is null and updated_at < now() - make_interval(days => $1)", [KEEP_BASKET]);
  await db.run(`insert into baskets(token, phone, name, lines, total) values ($1,$2,$3,$4,$5) on conflict (tenant_id, phone) where order_id is null
    do update set name = case when excluded.name = '' then baskets.name else excluded.name end, lines = excluded.lines, total = excluded.total, updated_at = now()`, [token(18), b.phone, b.name, JSON.stringify(b.lines), b.total]);
}
/** The person ordered. A basket the shop had written about, or that was opened from its link, counts as won back; any other is simply not needed. */
export async function closeBasket(db: Db, phone: string, order: string) {
  await db.run("update baskets set order_id = $2, updated_at = now() where phone = $1 and order_id is null and (told_at is not null or opened_at is not null)", [phone, order]);
  await db.run("delete from baskets where phone = $1 and order_id is null", [phone]);
}
export async function openBasket(db: Db, tok: string): Promise<{ v: string; q: number }[] | null> {
  const b = await db.one("update baskets set opened_at = now() where token = $1 and order_id is null returning lines", [tok]); return b ? b.lines : null;
}
/** Left means: nothing happened for 20 minutes. */
export const leftBaskets = (db: Db) => db.all(`select b.*, (select json_agg(json_build_object('name_ar', p.name_ar, 'name_en', p.name_en, 'title', v.title, 'image', p.image, 'q', (l->>'q')::int)) from jsonb_array_elements(b.lines) l join variants v on v.id = (l->>'v')::uuid join products p on p.id = v.product_id) items
   from baskets b where order_id is null and updated_at < now() - interval '20 minutes' order by updated_at desc limit 200`);

// ── tell me when it is back ──
export async function waitFor(db: Db, variant: string, phone: string) {
  const v = await db.one("select v.id, coalesce(s.on_hand - s.reserved, 0) free from variants v left join (stock_levels s join locations l on l.id = s.location_id and l.is_default) on s.variant_id = v.id where v.id = $1 and v.active", [variant]);
  if (!v) throw new UserError("اختر الخيار المناسب.", "Choose an option.");
  if (v.free > 0) throw new UserError("هذا الخيار متوفر هلأ. بتقدر تطلبه.", "This one is available now. You can order it.", 409);
  await db.run("insert into waiters(variant_id, phone) values ($1,$2) on conflict (tenant_id, variant_id, phone) do update set told_at = null, created_at = now()", [variant, phone]);
}
export const waiting = (db: Db) => db.all(`select v.id, v.title, p.id product, p.slug, p.name_ar, p.name_en, p.image, coalesce(max(s.on_hand - s.reserved), 0)::int free, json_agg(json_build_object('id', w.id, 'phone', w.phone, 'at', w.created_at) order by w.created_at) people
   from waiters w join variants v on v.id = w.variant_id join products p on p.id = v.product_id left join (stock_levels s join locations l on l.id = s.location_id and l.is_default) on s.variant_id = v.id
  where w.told_at is null group by v.tenant_id, v.id, p.tenant_id, p.id order by (coalesce(max(s.on_hand - s.reserved), 0) > 0) desc, count(*) desc limit 200`);

// ── reviews ──
/** Only an order that was received can speak about its own products, once for each. */
export async function addReview(db: Db, orderToken: string, product: string, r: { stars: number; body: string }) {
  const o = await db.one("select o.id, o.name from orders o where token = $1 and status = 'delivered' and exists (select 1 from order_items i join variants v on v.id = i.variant_id where i.order_id = o.id and v.product_id = $2 and i.back < i.qty)", [orderToken, product]);
  if (!o) throw new UserError("بتقدر تكتب رأيك بعد ما تستلم الطلب.", "You can write a review once you receive the order.", 409);
  const wait = (await db.one("select reviews_wait from settings"))!.reviews_wait, parts = String(o.name || "زبون").trim().split(/\s+/), who = parts.length > 1 ? `${parts[0]} ${[...parts.at(-1)!][0]}.` : parts[0];
  if (!(await db.run("insert into reviews(order_id, product_id, stars, body, name, state) values ($1,$2,$3,$4,$5,$6) on conflict do nothing", [o.id, product, r.stars, r.body, who.slice(0, 60), wait ? "waiting" : "shown"]))) throw new UserError("كتبت رأيك بهالمنتج من قبل. شكرًا إلك.", "You already reviewed this product. Thank you.", 409);
}
export const reviewsOf = (db: Db, product: string) => db.all("select stars, body, name, reply, created_at from reviews where product_id = $1 and state = 'shown' order by (body <> '') desc, created_at desc limit 60", [product]) as Promise<Row[]>;
