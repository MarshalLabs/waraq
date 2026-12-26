import type { Db } from "../db.ts";
import { UserError } from "../core/util.ts";
import { post } from "./accounting.ts";

type Need = { variant_id: string; qty: number };
const merge = (items: Need[]) => {
  const m = new Map<string, number>();
  for (const i of items) m.set(i.variant_id, (m.get(i.variant_id) ?? 0) + i.qty);
  // Always lock in the same order, so two orders can never wait for each other forever.
  return [...m].map(([variant_id, qty]) => ({ variant_id, qty })).sort((a, b) => (a.variant_id < b.variant_id ? -1 : 1));
};
async function lock(db: Db, variant: string, location: string) {
  await db.run("insert into stock_levels(variant_id, location_id) values ($1,$2) on conflict do nothing", [variant, location]);
  return (await db.one("select on_hand, reserved, value from stock_levels where variant_id = $1 and location_id = $2 for update", [variant, location]))!;
}
const short = () => new UserError("الكمية المطلوبة غير متوفرة.", "There isn't enough stock.", 409);
const move = (db: Db, v: string, l: string, qty: number, value: number, reason: string, ref: string) =>
  db.run("insert into stock_moves(variant_id, location_id, qty, value, reason, ref) values ($1,$2,$3,$4,$5,$6)", [v, l, qty, value, reason, ref]);

export const defaultLocation = async (db: Db): Promise<string> => (await db.one("select id from locations where is_default"))!.id;

export async function reserve(db: Db, location: string, items: Need[]) {
  for (const i of merge(items)) {
    const s = await lock(db, i.variant_id, location);
    if (s.on_hand - s.reserved < i.qty) throw short();
    await db.run("update stock_levels set reserved = reserved + $3 where variant_id = $1 and location_id = $2", [i.variant_id, location, i.qty]);
  }
}
export async function release(db: Db, location: string, items: Need[]) {
  for (const i of merge(items)) {
    await lock(db, i.variant_id, location);
    await db.run("update stock_levels set reserved = reserved - $3 where variant_id = $1 and location_id = $2", [i.variant_id, location, i.qty]);
  }
}
/** Goods leave at average cost. Returns the cost of each variant. The last piece takes all remaining value, so nothing is lost to rounding. */
export async function takeOut(db: Db, location: string, items: Need[], ref: string, wasReserved: boolean): Promise<Map<string, number>> {
  const costs = new Map<string, number>();
  for (const i of merge(items)) {
    const s = await lock(db, i.variant_id, location);
    const free = wasReserved ? s.on_hand : s.on_hand - s.reserved;
    if (free < i.qty) throw short();
    const cost = i.qty === s.on_hand ? s.value : Math.round((s.value * i.qty) / s.on_hand);
    await db.run("update stock_levels set on_hand = on_hand - $3, reserved = reserved - $4, value = value - $5 where variant_id = $1 and location_id = $2",
      [i.variant_id, location, i.qty, wasReserved ? i.qty : 0, cost]);
    await move(db, i.variant_id, location, -i.qty, -cost, "sale", ref);
    costs.set(i.variant_id, cost);
  }
  return costs;
}
export async function putIn(db: Db, location: string, items: { variant_id: string; qty: number; value: number }[], reason: string, ref: string) {
  for (const i of [...items].sort((a, b) => (a.variant_id < b.variant_id ? -1 : 1))) {
    await lock(db, i.variant_id, location);
    await db.run("update stock_levels set on_hand = on_hand + $3, value = value + $4 where variant_id = $1 and location_id = $2", [i.variant_id, location, i.qty, i.value]);
    await move(db, i.variant_id, location, i.qty, i.value, reason, ref);
  }
}
/** Stock count: the person types what is really on the shelf. The difference goes to the books. */
export async function count(db: Db, variant: string, location: string, counted: number, unitCost: number | null, why: string) {
  const s = await lock(db, variant, location);
  const diff = counted - s.on_hand;
  if (!diff) return;
  if (counted < s.reserved) throw new UserError(`في ${s.reserved} قطعة محجوزة لطلبات. ألغِ الطلبات أولًا.`, `${s.reserved} pieces are reserved for orders. Cancel those orders first.`, 409);
  const opening = s.on_hand === 0 && !(await db.one("select 1 from stock_moves where variant_id = $1 limit 1", [variant]));
  let value: number;
  if (diff > 0) {
    const avg = unitCost ?? (s.on_hand ? Math.round(s.value / s.on_hand) : null);
    if (avg === null) throw new UserError("اكتب تكلفة القطعة، لأن المخزون صفر.", "Enter the cost per piece, because the stock is zero.");
    value = avg * diff;
  } else value = counted === 0 ? -s.value : -Math.round((s.value * -diff) / s.on_hand);
  await db.run("update stock_levels set on_hand = $3, value = value + $4 where variant_id = $1 and location_id = $2", [variant, location, counted, value]);
  await move(db, variant, location, diff, value, opening ? "opening" : "adjust", why);
  await post(db, why || (opening ? "رصيد افتتاحي" : "جرد مخزون"), opening ? "opening" : "count", "", [["1200", value, 0], [opening ? "3000" : "5200", 0, value]]);
}
export async function transfer(db: Db, variant: string, from: string, to: string, qty: number) {
  if (from === to) throw new UserError("اختر مخزنين مختلفين.", "Choose two different places.");
  const [a, b] = [from, to].sort(); await lock(db, variant, a); await lock(db, variant, b);
  const s = await lock(db, variant, from);
  if (s.on_hand - s.reserved < qty) throw short();
  const value = qty === s.on_hand ? s.value : Math.round((s.value * qty) / s.on_hand);
  await db.run("update stock_levels set on_hand = on_hand - $3, value = value - $4 where variant_id = $1 and location_id = $2", [variant, from, qty, value]);
  await db.run("update stock_levels set on_hand = on_hand + $3, value = value + $4 where variant_id = $1 and location_id = $2", [variant, to, qty, value]);
  await move(db, variant, from, -qty, -value, "transfer", ""); await move(db, variant, to, qty, value, "transfer", "");
}

// ── buying ──
export async function createPurchase(db: Db, p: { supplier: string; items: { variant_id: string; qty: number; cost: number }[]; tax: number }) {
  if (!p.items.length) throw new UserError("أضف صنفًا واحدًا على الأقل.", "Add at least one item.");
  const goods = p.items.reduce((s, i) => s + i.qty * i.cost, 0);
  const no = await next(db, "purchase");
  const r = (await db.one("insert into purchases(number, supplier_id, location_id, goods, tax, total) values ($1,$2,$3,$4,$5,$6) returning id",
    [no, p.supplier, await defaultLocation(db), goods, p.tax, goods + p.tax]))!;
  for (const i of p.items) await db.run("insert into purchase_items(purchase_id, variant_id, qty, cost) values ($1,$2,$3,$4)", [r.id, i.variant_id, i.qty, i.cost]);
  return r.id as string;
}
export async function receivePurchase(db: Db, id: string) {
  const p = await db.one("update purchases set status = 'received', received_at = now() where id = $1 and status = 'ordered' returning *", [id]);
  if (!p) throw new UserError("تم استلام هذا الطلب أو إلغاؤه.", "This purchase was already received or cancelled.", 409);
  const items = await db.all("select variant_id, qty, cost from purchase_items where purchase_id = $1", [id]);
  await putIn(db, p.location_id, items.map((i) => ({ variant_id: i.variant_id, qty: i.qty, value: i.qty * i.cost })), "purchase", `P${p.number}`);
  await post(db, `استلام بضاعة، طلب شراء ${p.number}`, "purchase", id, [["1200", p.goods, 0], ["1300", p.tax, 0], ["2000", 0, p.total]]);
}
export async function payPurchase(db: Db, id: string, amount: number, from: string) {
  if (amount <= 0 || !["1000", "1010"].includes(from)) throw new UserError("اكتب المبلغ.", "Enter the amount.");
  const p = await db.one("select * from purchases where id = $1 for update", [id]);
  if (!p || p.status !== "received") throw new UserError("استلم البضاعة أولًا.", "Receive the goods first.");
  if (p.paid + amount > p.total) throw new UserError("المبلغ أكبر من المتبقي.", "The amount is more than what is left.");
  await db.run("update purchases set paid = paid + $2 where id = $1", [id, amount]);
  await post(db, `دفعة لمورد، طلب شراء ${p.number}`, "supplier_payment", id, [["2000", amount, 0], [from, 0, amount]]);
}
/** Gap-free numbers: the counter is part of the same transaction, so a failed order gives its number back. */
export async function next(db: Db, name: string): Promise<number> {
  return (await db.one("insert into counters as c(name, value) values ($1, 1) on conflict (tenant_id, name) do update set value = c.value + 1 returning value", [name]))!.value;
}
