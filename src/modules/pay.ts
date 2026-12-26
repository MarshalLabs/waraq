/** Paying online. The buyer types the card on the payment company's own page, so no card number ever reaches this system.
 *  An order is paid only when the company says so: by a signed message, or when we ask it directly. The buyer's browser is never believed. */
import { createHmac } from "node:crypto";
import { config } from "../config.ts";
import { fullStoreUrl } from "../core/address.ts";
import { same } from "../core/crypto.ts";
import { PAYTABS, call } from "../core/net.ts";
import { UserError, decimals } from "../core/util.ts";
import { iam, withTenant, type Db, type Row } from "../db.ts";
import { audit } from "../core/audit.ts";
import { post } from "./accounting.ts";
import { liveLink, type Link } from "./links.ts";
import { after } from "./after.ts";
import { advance } from "./orders.ts";
import { Skip, queue, sendWith } from "./outbox.ts";

export interface Answer { ref: string; payment: string; state: "paid" | "failed" | "open"; amount: number; currency: string }
interface Company { start(l: Link, p: Row, o: Row, back: string, tell: string): Promise<{ ref: string; url: string }>; heard(l: Link, raw: string, sig: string): Answer; ask(l: Link, ref: string): Promise<Answer> }
export const toText = (v: number, cur: string) => (v / 10 ** decimals(cur)).toFixed(decimals(cur));
const units = (v: unknown, cur: string) => Math.round(Number(v) * 10 ** decimals(cur));
const no = () => new UserError("تعذّر فتح صفحة الدفع. جرّب مرة ثانية، أو ادفع عند الاستلام.", "We couldn't open the payment page. Try again, or pay on delivery.", 502);

const read = (j: any): Answer => ({ ref: String(j?.tran_ref ?? ""), payment: String(j?.cart_id ?? ""), state: j?.payment_result?.response_status === "A" ? "paid" : ["D", "E", "X", "V"].includes(j?.payment_result?.response_status) ? "failed" : "open", amount: units(j?.cart_amount, String(j?.cart_currency ?? "")), currency: String(j?.cart_currency ?? "") });
const COMPANIES: Record<string, Company> = {
  paytabs: {
    async start(l, p, o, back, tell) {
      const r = await call(`${PAYTABS[l.settings.region] ?? PAYTABS.JO}/payment/request`, { profile_id: Number(l.settings.profile), tran_type: "sale", tran_class: "ecom", cart_id: p.id, cart_currency: p.currency, cart_amount: Number(toText(p.amount, p.currency)), cart_description: `Order ${o.number}`, paypage_lang: "ar", callback: tell, return: back }, { authorization: l.secret });
      const u = r.json?.redirect_url; if (r.status !== 200 || typeof u !== "string" || !r.json.tran_ref || !URL.canParse(u) || new URL(u).protocol !== "https:" || !/(^|\.)paytabs\.(com|sa)$/.test(new URL(u).hostname)) { console.error(JSON.stringify({ at: new Date().toISOString(), error: `paytabs ${r.status} ${String(r.json?.message ?? "").slice(0, 200)}` })); throw no(); }
      return { ref: r.json.tran_ref, url: u };
    },
    heard(l, raw, sig) {
      const want = createHmac("sha256", l.secret).update(raw).digest("hex");
      if (!/^[0-9a-f]{64}$/.test(sig) || !same(sig, want)) throw new UserError("توقيع غير صحيح.", "Wrong signature.", 401);
      return read(JSON.parse(raw));
    },
    async ask(l, ref) { const r = await call(`${PAYTABS[l.settings.region] ?? PAYTABS.JO}/payment/query`, { profile_id: Number(l.settings.profile), tran_ref: ref }, { authorization: l.secret }); if (r.status !== 200 || r.json?.tran_ref !== ref) throw new Error(`paytabs query ${r.status}`); return read(r.json); },
  },
  /** A pretend payment page, to try the whole path. It does not exist in production. */
  test: {
    async start(_, p, __, back) { return { ref: `T${p.id}`, url: back.replace("/pay/back/", "/pay/test/") }; },
    heard() { throw new UserError("غير متاح.", "Not available.", 404); },
    async ask() { throw new Skip("test payments are answered by their own page"); },
  },
};
const company = (l: Link) => { const k = l.settings.company; if (!COMPANIES[k] || (k === "test" && config.prod)) throw no(); return COMPANIES[k]; };
export const canPay = async (db: Db) => { const l = await liveLink(db, "pay"); return !!l && !(l.settings.company === "test" && config.prod); };

const HOLD = 60 * 60; // goods are held this long for a card order that is not paid
/** Opens the payment page for an order. The amount comes from the order, never from the browser. */
export async function openPayment(shop: { id: string; slug: string; currency: string }, token: string): Promise<string> {
  const r = await withTenant(shop.id, null, async (d) => {
    const o = await d.one("select * from orders where token = $1 for update", [token]), l = await liveLink(d, "pay");
    if (!o || o.payment !== "card" || o.status !== "new") throw new UserError("هذا الطلب ما بينتظر دفع.", "This order is not waiting for a payment.", 409);
    if (o.paid_at) throw new UserError("هذا الطلب مدفوع.", "This order is already paid.", 409); if (!l) throw no();
    if ((await d.one("select count(*)::int n from payments where order_id = $1", [o.id]))!.n >= 10) throw new UserError("محاولات كثيرة. تواصل مع المتجر.", "Too many tries. Contact the shop.", 429);
    const p = (await d.one("insert into payments(order_id, provider, ref, amount, currency) values ($1,$2,gen_random_uuid()::text,$3,$4) returning *", [o.id, l.settings.company, o.total, shop.currency]))!;
    return { o, l, p };
  });
  // The outside call happens after the transaction, so a slow payment company never holds the database.
  const a = await company(r.l).start(r.l, r.p, r.o, fullStoreUrl(shop.slug, `/pay/back/${r.o.token}`), fullStoreUrl(shop.slug, "/pay/told"));
  await withTenant(shop.id, null, (d) => d.run("update payments set ref = $2 where id = $1", [r.p.id, a.ref]));
  await queue({ tenant: shop.id, channel: "paycheck", kind: "check", data: { order: r.o.id }, once: `pay:${r.o.id}`, in: HOLD });
  return a.url;
}
/** Writes down an answer from the payment company. The same answer can arrive many times. */
export async function settlePayment(db: Db, a: Answer): Promise<string | null> {
  const p = /^[0-9a-f-]{36}$/.test(a.payment) ? await db.one("select * from payments where id = $1 for update", [a.payment]) : undefined;
  if (!p || p.ref !== a.ref) throw new UserError("دفعة غير معروفة.", "Unknown payment.", 404);
  if (p.state === "paid" || a.state === "open") return null;
  if (a.state === "failed") { await db.run("update payments set state = 'failed' where id = $1", [p.id]); return null; }
  if (a.amount !== p.amount || a.currency !== p.currency) throw new UserError("المبلغ لا يطابق الطلب.", "The amount does not match the order.", 409);
  await db.run("update payments set state = 'paid', paid_at = now() where id = $1", [p.id]);
  const o = (await db.one("select * from orders where id = $1 for update", [p.order_id]))!;
  // Paid twice, or paid after the order was cancelled or changed: the shop must give this money back, so it is never booked as a sale.
  if (o.paid_at || o.payment !== "card" || o.status === "cancelled" || o.total !== p.amount) { await audit(db, "card_refund_needed", o.id, { amount: p.amount }); return null; }
  await db.run("update orders set paid_at = now(), updated_at = now() where id = $1", [o.id]);
  await post(db, `دفع بالبطاقة، طلب #${o.number}`, "payment", o.id, [["1010", o.total, 0], ["1100", 0, o.total]]);
  await audit(db, "card_paid", o.id, { amount: p.amount });
  return o.id;
}
export async function told(shop: { id: string }, raw: string, sig: string) {
  return withTenant(shop.id, null, async (d) => { const l = await liveLink(d, "pay"); if (!l) throw new UserError("غير متاح.", "Not available.", 404); let a: Answer; try { a = company(l).heard(l, raw, sig); } catch (e) { if (e instanceof SyntaxError) throw new UserError("رسالة غير مفهومة.", "Unreadable message.", 400); throw e; } return settlePayment(d, a); }).then((id) => { if (id) return after(shop.id, id, "new"); });
}
/** Asks the payment company about every open payment of an order. Covers a message that never arrived. */
export async function checkPayments(tenant: string, order: string): Promise<string | null> {
  const r = await withTenant(tenant, null, async (d) => ({ l: await liveLink(d, "pay"), ps: await d.all("select * from payments where order_id = $1 and state = 'open' order by created_at desc", [order]) }));
  if (!r.l) return null; let paid: string | null = null;
  for (const p of r.ps) if (p.provider === r.l.settings.company) { const a = await company(r.l).ask(r.l, p.ref); if (a.state === "open") continue; paid = (await withTenant(tenant, null, (d) => settlePayment(d, a))) ?? paid; }
  if (paid) await after(tenant, paid, "new");
  return paid;
}
sendWith("paycheck", async (r) => {
  await checkPayments(r.tenant_id, r.data.order).catch((e) => { if (!(e instanceof Skip)) throw e; });
  await withTenant(r.tenant_id, null, async (d) => {
    if (await d.one("select 1 from payments where order_id = $1 and state = 'open' and created_at > now() - interval '20 minutes'", [r.data.order])) throw new Error("the buyer may still be paying");
    const o = await d.one("select id, status, payment, paid_at from orders where id = $1", [r.data.order]);
    if (o?.status === "new" && o.payment === "card" && !o.paid_at) { await advance(d, o.id, "cancelled"); await audit(d, "order_status", o.id, { to: "cancelled", why: "not_paid" }); }
  });
});
/** The buyer changed their mind and pays at the door. */
export async function payAtDoor(db: Db, token: string) {
  const n = await db.run("update orders set payment = 'cod', updated_at = now() where token = $1 and payment = 'card' and status = 'new' and paid_at is null", [token]);
  if (!n) throw new UserError("ما بنقدر نغيّر طريقة الدفع لهذا الطلب.", "This order's payment can't be changed.", 409);
}
export const refundsNeeded = (db: Db, order: string) => db.all("select p.* from payments p join orders o on o.id = p.order_id where p.order_id = $1 and p.state = 'paid' and (o.status in ('cancelled','refused','returned') or o.payment <> 'card' or p.id <> (select id from payments x where x.order_id = o.id and x.state = 'paid' order by paid_at limit 1))", [order]);
export const isTestPay = (l: Link | null) => l?.settings.company === "test" && !config.prod;
export const shopOf = (tenant: string) => iam.one("select id, slug, name, currency, country from iam.tenants where id = $1", [tenant]);
