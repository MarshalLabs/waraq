import { randomBytes } from "node:crypto";
import { UserError } from "../core/util.ts";
import type { Db, Row } from "../db.ts";

export const balance = async (db: Db, customer: string) => (await db.one("select coalesce(sum(amount),0)::bigint n from credits where customer_id = $1", [customer]))!.n as number;

/** Runs when an order is accepted. Delivery and tax earn nothing. */
export async function earn(db: Db, o: Row) {
  if (!o.customer_id) return;
  const bp = (await db.one("select cashback_bp from settings"))!.cashback_bp, amount = Math.floor(((o.subtotal - o.discount) * bp) / 10_000);
  if (amount > 0) await db.run("insert into credits(customer_id, order_id, kind, amount) values ($1,$2,'earned',$3) on conflict do nothing", [o.customer_id, o.id, amount]);
}
/** A returned order takes back what it earned. If the credit was already used, the balance goes below zero and the next order fills it. */
export const undo = (db: Db, o: Row) =>
  db.run("insert into credits(customer_id, order_id, kind, amount) select customer_id, order_id, 'returned', -amount from credits where order_id = $1 and kind = 'earned' on conflict do nothing", [o.id]);

/**
 * Turns credit into a code that works once, in the shop and at the counter.
 * The team can take the whole balance. A buyer's order page can take only what that order earned: anyone can type
 * someone else's phone when ordering, so a phone number alone must never open that person's credit.
 */
export async function takeAsCode(db: Db, customer: string, order: string | null): Promise<{ code: string; amount: number }> {
  await db.one("select id from customers where id = $1 for update", [customer]);
  let amount = await balance(db, customer);
  if (order) {
    if (await db.one("select 1 from credits where order_id = $1 and kind in ('taken','returned')", [order])) throw new UserError("أخذت رصيد هذا الطلب من قبل.", "This order's credit was already taken.", 409);
    amount = Math.min(amount, (await db.one("select amount from credits where order_id = $1 and kind = 'earned'", [order]))?.amount ?? 0);
  }
  if (amount <= 0) throw new UserError("ما في رصيد.", "There is no credit.", 409);
  const code = "R" + randomBytes(5).toString("hex").toUpperCase();
  await db.run("insert into discounts(code, kind, value, min_subtotal, max_uses) values ($1,'amount',$2,$2,1)", [code, amount]);
  await db.run("insert into credits(customer_id, order_id, kind, amount, code) values ($1,$2,'taken',$3,$4)", [customer, order, -amount, code]);
  return { code, amount };
}
