import type { Db, Row } from "../db.ts";
import { token } from "../core/crypto.ts";
import { UserError } from "../core/util.ts";
import { post, type Line } from "./accounting.ts";
import { earn, undo } from "./credit.ts";
import { unitPrice } from "./catalog.ts";
import { defaultLocation, next, putIn, release, reserve, takeOut } from "./inventory.ts";

export type Status = "new" | "confirmed" | "shipped" | "delivered" | "cancelled" | "refused" | "returned";
/** The only allowed steps. Anything else is refused, whatever the browser sends. */
export const NEXT: Record<Status, Status[]> = {
  new: ["confirmed", "cancelled"], confirmed: ["shipped", "cancelled"], shipped: ["delivered", "refused"],
  delivered: ["returned"], cancelled: [], refused: [], returned: [],
};
export const statusName: Record<Status, [string, string]> = {
  new: ["جديد", "New"], confirmed: ["مؤكد", "Confirmed"], shipped: ["مع التوصيل", "With courier"], delivered: ["تم التسليم", "Delivered"],
  cancelled: ["ملغي", "Cancelled"], refused: ["رُفض الاستلام", "Refused"], returned: ["مرتجع", "Returned"],
};

export function taxOn(net: number, bp: number, inclusive: boolean): number {
  return inclusive ? net - Math.round((net * 10_000) / (10_000 + bp)) : Math.round((net * bp) / 10_000);
}
export function totals(o: { subtotal: number; discount: number; shipping: number; tax_bp: number; tax_inclusive: boolean }) {
  const net = o.subtotal - o.discount + o.shipping, tax = taxOn(net, o.tax_bp, o.tax_inclusive);
  return { tax, total: o.tax_inclusive ? net : net + tax };
}

export async function upsertCustomer(db: Db, c: { name: string; phone: string; city?: string; address?: string; source: string; marketing?: boolean }) {
  // An online order never overwrites what the business already knows about a person: the phone in it is not proven.
  const r = (await db.one(
    `insert into customers(name, phone, city, address, source, marketing_ok) values ($1,$2,$3,$4,$5,$6)
     on conflict (tenant_id, phone) do update set city = case when customers.city = '' then excluded.city else customers.city end,
       address = case when customers.address = '' then excluded.address else customers.address end
     returning id, blocked`, [c.name, c.phone, c.city ?? "", c.address ?? "", c.source, c.marketing ?? false]))!;
  if (r.blocked && (c.source === "store" || c.source === "funnel")) throw new UserError("تعذّر إتمام الطلب. تواصل مع المتجر.", "We couldn't place this order. Please contact the store.", 403);
  return r.id as string;
}

export type NewItem = { variant_id: string; qty: number; price?: number; total?: number; kind?: "main" | "bump" | "upsell" };
export interface NewOrder {
  channel: "store" | "funnel" | "pos" | "manual"; payment: "cod" | "transfer" | "cash" | "card"; items: NewItem[];
  name?: string; phone?: string; city?: string; address?: string; note?: string; marketing?: boolean;
  zone?: string | null; code?: string; funnel?: string | null; version?: string; customer?: string | null; discount?: number;
  /** A delivery price agreed in a quote. */ shipping?: number; /** The counter's own key for a sale, so sending it twice saves it once. */ key?: string;
}

/** Prices always come from the database (or a funnel offer the server looked up), never from the browser. */
export async function placeOrder(db: Db, o: NewOrder): Promise<{ id: string; number: number; token: string; total: number }> {
  if (!o.items.length || o.items.length > 60) throw new UserError("السلة فارغة.", "The cart is empty.");
  const set = (await db.one("select tax_bp, tax_inclusive from settings"))!;
  const vs = await db.all(
    `select v.id, v.price, v.sku, v.title, v.active, p.status, p.name_ar, p.breaks from variants v join products p on p.tenant_id = v.tenant_id and p.id = v.product_id
      where v.id = any($1::uuid[])`, [o.items.map((i) => i.variant_id)]);
  const lines = o.items.map((i) => {
    const v = vs.find((x) => x.id === i.variant_id);
    if (!v || !v.active || v.status !== "active") throw new UserError("أحد المنتجات لم يعد متاحًا.", "One of the products is no longer available.", 409);
    if (!Number.isInteger(i.qty) || i.qty < 1 || i.qty > 999) throw new UserError("الكمية غير صحيحة.", "The quantity is not valid.");
    const total = i.total ?? (i.price ?? unitPrice(v.price, v.breaks, i.qty)) * i.qty;
    return { variant_id: v.id, qty: i.qty, price: Math.round(total / i.qty), total, name: v.name_ar + (v.title ? ` (${v.title})` : ""), sku: v.sku, kind: i.kind ?? "main" };
  });
  const subtotal = lines.reduce((s, l) => s + l.total, 0);

  let discount = Math.min(o.discount ?? 0, subtotal), code: string | null = null;
  if (o.code) {
    const d = await db.one("select * from discounts where code = $1 for update", [o.code.trim().toUpperCase()]);
    if (!d || !d.active || (d.ends_on && d.ends_on < today()) || (d.max_uses !== null && d.uses >= d.max_uses)) throw new UserError("كود الخصم غير صالح أو منتهي.", "This discount code is not valid or has ended.");
    if (subtotal < d.min_subtotal) throw new UserError("قيمة الطلب أقل من الحد المطلوب لهذا الكود.", "The order is below the minimum for this code.");
    discount = Math.min(d.kind === "percent" ? Math.round((subtotal * d.value) / 100) : d.value, subtotal);
    code = d.code;
    await db.run("update discounts set uses = uses + 1 where id = $1", [d.id]);
  }
  let shipping = 0;
  if (o.channel !== "pos") {
    const z = o.zone ? await db.one("select * from shipping_zones where id = $1 and active", [o.zone]) : undefined;
    if (!z) throw new UserError("اختر منطقة التوصيل.", "Choose the delivery area.");
    shipping = o.shipping ?? (z.free_over !== null && subtotal - discount >= z.free_over ? 0 : z.fee);
  }
  const t = totals({ subtotal, discount, shipping, ...set } as any);
  const location = await defaultLocation(db);
  const customer = o.customer ?? (o.phone ? await upsertCustomer(db, { name: o.name || "زبون", phone: o.phone, city: o.city, address: o.address, source: o.channel, marketing: o.marketing }) : null);

  await reserve(db, location, lines);
  const number = await next(db, "order"), tok = token(18);
  const r = (await db.one(
    `insert into orders(number, token, channel, funnel_id, customer_id, payment, name, phone, city, address, note, zone_id, location_id,
                        subtotal, discount, shipping, tax, total, tax_bp, tax_inclusive, discount_code, page_version, client_key)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23) returning id`,
    [number, tok, o.channel, o.funnel ?? null, customer, o.payment, o.name ?? "", o.phone ?? "", o.city ?? "", o.address ?? "", o.note ?? "", o.zone ?? null, location,
      subtotal, discount, shipping, t.tax, t.total, set.tax_bp, set.tax_inclusive, code, o.version ?? "", o.key ?? null]))!;
  for (const l of lines) await addLine(db, r.id, l);
  return { id: r.id, number, token: tok, total: t.total };
}
const addLine = (db: Db, order: string, l: Row) =>
  db.run("insert into order_items(order_id, variant_id, name, sku, qty, price, total, kind) values ($1,$2,$3,$4,$5,$6,$7,$8)", [order, l.variant_id, l.name, l.sku, l.qty, l.price, l.total, l.kind]);

/** One-tap add after ordering. Works once, for 30 minutes, and only before the shop confirms. */
export async function addUpsell(db: Db, orderToken: string) {
  const o = await db.one("select * from orders where token = $1 for update", [orderToken]);
  if (!o || o.status !== "new" || !o.funnel_id || o.payment === "card" || Date.now() - o.created_at.getTime() > 30 * 60_000) throw new UserError("انتهى وقت هذا العرض.", "This offer has ended.", 409);
  if (await db.one("select 1 from order_items where order_id = $1 and kind = 'upsell'", [o.id])) return;
  const f = await db.one(
    `select f.upsell_price, v.id, v.sku, v.title, p.name_ar from funnels f join variants v on v.tenant_id = f.tenant_id and v.id = f.upsell_variant
      join products p on p.tenant_id = v.tenant_id and p.id = v.product_id where f.id = $1 and v.active and p.status = 'active'`, [o.funnel_id]);
  if (!f) throw new UserError("انتهى وقت هذا العرض.", "This offer has ended.", 409);
  await reserve(db, o.location_id, [{ variant_id: f.id, qty: 1 }]);
  await addLine(db, o.id, { variant_id: f.id, name: f.name_ar + (f.title ? ` (${f.title})` : ""), sku: f.sku, qty: 1, price: f.upsell_price, total: f.upsell_price, kind: "upsell" });
  o.subtotal += f.upsell_price;
  const t = totals(o as any);
  await db.run("update orders set subtotal = $2, tax = $3, total = $4, updated_at = now() where id = $1", [o.id, o.subtotal, t.tax, t.total]);
}

const receivable = (o: Row) => (o.payment === "cod" ? "1110" : o.payment === "transfer" || o.payment === "card" ? "1100" : "1000");
/** Splits an order into the amounts the books need. goods + ship + tax is always exactly total. */
function split(o: Row) {
  const shipTax = taxOn(o.shipping, o.tax_bp, o.tax_inclusive);
  const ship = o.tax_inclusive ? o.shipping - shipTax : o.shipping;
  return { ship, tax: o.tax, goods: o.total - o.tax - ship };
}

export async function advance(db: Db, id: string, to: Status): Promise<Row> {
  const o = await db.one("select * from orders where id = $1 for update", [id]);
  if (!o) throw new UserError("الطلب غير موجود.", "The order does not exist.", 404);
  if (!NEXT[o.status as Status].includes(to)) throw new UserError("لا يمكن نقل الطلب إلى هذه الحالة.", "The order can't move to this status.", 409);
  if (o.payment === "card" && !o.paid_at && to === "confirmed") throw new UserError("الزبون لسا ما دفع بالبطاقة. إذا ما دفع خلال ساعة، الطلب بينلغي لحاله.", "The buyer has not paid by card yet. If they don't within an hour, the order is cancelled by itself.", 409);
  const items = await db.all("select id, variant_id, qty, cost from order_items where order_id = $1", [id]);
  const ref = `#${o.number}`, cost = items.reduce((s, i) => s + i.cost, 0);

  if (to === "cancelled") {
    await release(db, o.location_id, items as any);
    if (o.discount_code) await db.run("update discounts set uses = greatest(uses - 1, 0) where code = $1", [o.discount_code]);
    if (o.paid_at) await post(db, `إرجاع دفعة ${ref}`, "refund", id, [["1100", o.total, 0], ["1010", 0, o.total]]);
  }
  if (to === "shipped") {
    const total = await fixCost(db, o, items);
    await post(db, `خروج بضاعة ${ref}`, "shipment", id, [["1210", total, 0], ["1200", 0, total]]);
  }
  if (to === "delivered") await deliver(db, o, cost, "1210");
  if (to === "refused") {
    await putBack(db, o, items);
    await post(db, `رجوع بضاعة، رُفض الاستلام ${ref}`, "refused", id, [["1200", cost, 0], ["1210", 0, cost]]);
    if (o.paid_at) await post(db, `إرجاع دفعة ${ref}`, "refund", id, [["1100", o.total, 0], ["1010", 0, o.total]]);
  }
  if (to === "returned") {
    await putBack(db, o, items);
    const s = split(o);
    // Money that already reached the shop goes out again; money still with the courier is simply no longer owed.
    const from = o.payment === "cash" || o.settled_at ? "1000" : ["transfer", "card"].includes(o.payment) && o.paid_at ? "1010" : receivable(o);
    await post(db, `مرتجع ${ref}، إشعار دائن لفاتورة ${o.invoice_no}`, "return", id,
      [["4900", s.goods, 0], ["4010", s.ship, 0], ["2100", s.tax, 0], [from, 0, o.total], ["1200", cost, 0], ["5000", 0, cost]]);
  }
  if (to === "delivered") await earn(db, o);
  if (to === "returned") await undo(db, o);
  await db.run("update orders set status = $2, updated_at = now() where id = $1", [id, to]);
  return { ...o, status: to };
}
async function fixCost(db: Db, o: Row, items: Row[]): Promise<number> {
  const costs = await takeOut(db, o.location_id, items as any, `#${o.number}`, true);
  // Share each variant's cost over its lines; the last line takes the remainder.
  for (const [variant, total] of costs) {
    const ls = items.filter((i) => i.variant_id === variant), qty = ls.reduce((s, l) => s + l.qty, 0);
    let left = total;
    for (const [k, l] of ls.entries()) {
      l.cost = k === ls.length - 1 ? left : Math.round((total * l.qty) / qty); left -= l.cost;
      await db.run("update order_items set cost = $2 where id = $1", [l.id, l.cost]);
    }
  }
  return [...costs.values()].reduce((a, b) => a + b, 0);
}
const putBack = (db: Db, o: Row, items: Row[]) =>
  putIn(db, o.location_id, items.map((i) => ({ variant_id: i.variant_id, qty: i.qty, value: i.cost })), "return", `#${o.number}`);

async function deliver(db: Db, o: Row, cost: number, goodsFrom: "1210" | "1200") {
  const s = split(o), inv = await next(db, "invoice");
  const lines: Line[] = [[receivable(o), o.total, 0], ["4000", 0, s.goods], ["4010", 0, s.ship], ["2100", 0, s.tax], ["5000", cost, 0], [goodsFrom, 0, cost]];
  await post(db, `فاتورة ${inv}، طلب #${o.number}`, "invoice", o.id, lines);
  await db.run("update orders set invoice_no = $2, invoiced_at = now() where id = $1", [o.id, inv]);
}

/** Counter sale: goods leave, the invoice is issued and cash is recorded in one step. */
export async function sellNow(db: Db, items: NewItem[], phone: string | null, name: string, discount: number, code?: string, key?: string, note?: string) {
  const r = await placeOrder(db, { channel: "pos", payment: "cash", items, phone: phone ?? undefined, name, discount, code, key, note });
  const o = (await db.one("select * from orders where id = $1", [r.id]))!;
  const li = await db.all("select id, variant_id, qty, cost from order_items where order_id = $1", [r.id]);
  await deliver(db, o, await fixCost(db, o, li), "1200");
  await earn(db, o);
  await db.run("update orders set status = 'delivered', paid_at = now(), updated_at = now() where id = $1", [r.id]);
  return r;
}
export async function markPaid(db: Db, id: string) {
  const o = await db.one("update orders set paid_at = now() where id = $1 and payment = 'transfer' and paid_at is null and status in ('new','confirmed','shipped','delivered') returning *", [id]);
  if (!o) throw new UserError("هذا الطلب مدفوع أو لا يُدفع بالتحويل.", "This order is already paid or isn't paid by transfer.", 409);
  await post(db, `تحويل من زبون، طلب #${o.number}`, "payment", id, [["1010", o.total, 0], ["1100", 0, o.total]]);
}
/** The courier hands over cash for many orders at once and keeps its fee. */
export async function settle(db: Db, ids: string[], fee: number, to: "1000" | "1010") {
  const os = await db.all("select id, total from orders where id = any($1::uuid[]) and payment = 'cod' and status = 'delivered' and settled_at is null order by id for update", [ids]);
  if (!os.length || os.length !== new Set(ids).size) throw new UserError("بعض الطلبات تمت تسويتها. حدّث الصفحة.", "Some orders were already settled. Refresh the page.", 409);
  const sum = os.reduce((s, o) => s + o.total, 0);
  if (fee < 0 || fee > sum) throw new UserError("أجرة التوصيل أكبر من المبلغ.", "The courier fee is more than the amount.");
  await post(db, `تسوية توصيل، ${os.length} طلب`, "settlement", "", [[to, sum - fee, 0], ["5100", fee, 0], ["1110", 0, sum]]);
  for (const [i, o] of os.entries()) {
    const share = i === os.length - 1 ? fee - Math.floor(fee / os.length) * (os.length - 1) : Math.floor(fee / os.length);
    await db.run("update orders set settled_at = now(), paid_at = now(), courier_fee = $2 where id = $1", [o.id, share]);
  }
  return sum - fee;
}
export const findCode = (db: Db, code: string) =>
  db.one("select * from discounts where code = $1 and active and (ends_on is null or ends_on >= $2) and (max_uses is null or uses < max_uses)", [code.trim().toUpperCase(), today()]);
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Amman" });
