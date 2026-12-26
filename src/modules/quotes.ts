/** Price quotes. The buyer opens a private link and accepts, and the quote becomes a normal order with the agreed prices. */
import { token } from "../core/crypto.ts";
import { UserError } from "../core/util.ts";
import type { Db } from "../db.ts";
import { next } from "./inventory.ts";
import { placeOrder, totals, upsertCustomer } from "./orders.ts";

export interface QuoteItem { variant_id: string; name: string; qty: number; price: number }
export async function makeQuote(db: Db, q: { name: string; phone: string; address: string; zone: string; note: string; until: string; items: { variant_id: string; qty: number; price: number }[] }): Promise<string> {
  if (!q.items.length || q.items.length > 60) throw new UserError("أضف منتجًا للعرض.", "Add a product to the quote.");
  const set = (await db.one("select tax_bp, tax_inclusive from settings"))!, z = await db.one("select * from shipping_zones where id = $1 and active", [q.zone]); if (!z) throw new UserError("اختر منطقة التوصيل.", "Choose the delivery area.");
  if (q.until < (await db.one("select current_date::text d"))!.d) throw new UserError("تاريخ العرض صار بالماضي.", "The quote's last day is in the past.");
  const vs = await db.all("select v.id, v.title, p.name_ar from variants v join products p on p.id = v.product_id where v.id = any($1::uuid[]) and v.active and p.status = 'active'", [q.items.map((i) => i.variant_id)]);
  const items: QuoteItem[] = q.items.map((i) => { const v = vs.find((a) => a.id === i.variant_id); if (!v) throw new UserError("أحد المنتجات لم يعد متاحًا.", "One of the products is no longer available.", 409); if (!Number.isInteger(i.qty) || i.qty < 1 || i.qty > 999) throw new UserError("الكمية غير صحيحة.", "The quantity is not valid."); return { variant_id: v.id, name: v.name_ar + (v.title ? ` (${v.title})` : ""), qty: i.qty, price: i.price }; });
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0), shipping = z.free_over !== null && subtotal >= z.free_over ? 0 : z.fee, t = totals({ subtotal, discount: 0, shipping, tax_bp: set.tax_bp, tax_inclusive: set.tax_inclusive });
  const customer = await upsertCustomer(db, { name: q.name, phone: q.phone, city: z.name_ar, address: q.address, source: "manual" });
  return (await db.one(`insert into quotes(number, token, customer_id, name, phone, address, zone_id, note, items, subtotal, shipping, tax, tax_bp, tax_inclusive, total, good_until) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id`,
    [await next(db, "quote"), token(18), customer, q.name, q.phone, q.address, z.id, q.note, JSON.stringify(items), subtotal, shipping, t.tax, set.tax_bp, set.tax_inclusive, t.total, q.until]))!.id;
}
export const readQuote = (db: Db, key: string, lock = false) => db.one(`select *, good_until < current_date as late from quotes where token = $1${lock ? " for update" : ""}`, [key]);
/** Works once. The order must cost exactly what the quote says, or nothing happens. */
export async function acceptQuote(db: Db, key: string): Promise<{ id: string; token: string }> {
  const q = await readQuote(db, key, true); if (!q) throw new UserError("العرض غير موجود.", "This quote does not exist.", 404);
  if (q.state === "accepted") return (await db.one("select id, token from orders where id = $1", [q.order_id])) as any;
  if (q.state !== "open" || q.late) throw new UserError("انتهى هذا العرض. اطلب عرض جديد من المتجر.", "This quote has ended. Ask the shop for a new one.", 410);
  const o = await placeOrder(db, { channel: "manual", payment: "cod", items: q.items.map((i: QuoteItem) => ({ variant_id: i.variant_id, qty: i.qty, price: i.price })), name: q.name, phone: q.phone, address: q.address, city: (await db.one("select name_ar from shipping_zones where id = $1", [q.zone_id]))?.name_ar, zone: q.zone_id, shipping: q.shipping, customer: q.customer_id, note: `عرض سعر ${q.number}` });
  if (o.total !== q.total) throw new UserError("تغيّرت ضريبة المتجر بعد هذا العرض. اطلب عرض جديد.", "The shop's tax changed after this quote. Ask for a new one.", 409);
  await db.run("update quotes set state = 'accepted', order_id = $2, answered_at = now() where id = $1", [q.id, o.id]);
  return { id: o.id, token: o.token };
}
export async function declineQuote(db: Db, key: string) { await db.run("update quotes set state = 'declined', answered_at = now() where token = $1 and state = 'open'", [key]); }
