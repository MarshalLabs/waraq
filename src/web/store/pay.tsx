/** Card payment and quotes, as the buyer sees them. */
import type { Hono } from "hono";
import type { Db } from "../../db.ts";
import { limit } from "../../core/auth.ts";
import { config } from "../../config.ts";
import { UserError, notFound } from "../../core/util.ts";
import { after } from "../../modules/after.ts";
import { link } from "../../modules/links.ts";
import { checkPayments, isTestPay, openPayment, payAtDoor, settlePayment, told } from "../../modules/pay.ts";
import { acceptQuote, declineQuote, readQuote } from "../../modules/quotes.ts";
import { cash, type Ctx } from "../../themes/kit.tsx";
import { done, fmtDate, form, ip, type C, type Env } from "../http.tsx";
import { Layout } from "./view.tsx";

interface Tools { tenant: <T>(c: C, fn: (db: Db) => Promise<T>) => Promise<T>; ctx: (c: C, db: Db) => Promise<Ctx> }
/** These two are called by the payment company, so they arrive from another site on purpose. Neither trusts what it is told without proof. */
export const fromOutside = (path: string) => /\/pay\/(told|back\/[\w-]+)$/.test(path);

export function mountPay(store: Hono<Env>, { tenant, ctx }: Tools) {
  store.post("/pay/told", async (c) => { await told(c.get("store"), await c.req.text(), c.req.header("signature") ?? ""); return c.json({ ok: true }); });
  /** The buyer comes back. Nothing in this request is believed: we ask the payment company ourselves, then show the order. */
  const back = async (c: C) => {
    const key = c.req.param("key")!; await limit(`payback:${ip(c)}`, 60, 600);
    const o = await tenant(c, (db) => db.one("select id, paid_at from orders where token = $1", [key])); if (!o) throw notFound();
    if (!o.paid_at) await checkPayments(c.get("store").id, o.id).catch((e) => console.error(JSON.stringify({ at: new Date().toISOString(), error: `payment check: ${e.message}` })));
    return c.redirect(`${c.get("base")}/order/${key}`, 303);
  };
  store.get("/pay/back/:key", back); store.post("/pay/back/:key", back);
  store.post("/order/:token/pay", async (c) => { await limit(`pay:${ip(c)}`, 20, 600); return done(c, await openPayment(c.get("store"), c.req.param("token")!)); });
  store.post("/order/:token/door", async (c) => { const k = c.req.param("token")!, id = await tenant(c, async (db) => { await payAtDoor(db, k); return (await db.one("select id from orders where token = $1", [k]))!.id; }); await after(c.get("store").id, id, "new"); return done(c, `${c.get("base")}/order/${k}`); });

  // ── the pretend payment page, never in production ──
  if (!config.prod) {
    const open = (c: C, db: Db) => db.one("select p.*, o.token, o.number from payments p join orders o on o.id = p.order_id where o.token = $1 and p.provider = 'test' and p.state = 'open' order by p.created_at desc limit 1", [c.req.param("key")]);
    store.get("/pay/test/:key", (c) => tenant(c, async (db) => { const x = await ctx(c, db), p = await open(c, db), { t } = x; if (!p || !isTestPay(await link(db, "pay"))) throw notFound(); return c.html(<Layout x={x} title={t("دفع تجريبي", "Test payment")} noindex bare page="flow"><section class="wrap narrow order"><h1>{t("صفحة دفع للتجربة", "A test payment page")}</h1><p>{t("هون بتكون صفحة شركة الدفع الحقيقية. ما في فلوس بتنسحب.", "The payment company's real page goes here. No money moves.")}</p><div class="receipt"><p class="t"><span>{t(`طلب ${p.number}`, `Order ${p.number}`)}</span><b>{cash(x, p.amount)}</b></p></div><form method="post" action={`${x.base}/pay/test/${p.token}`} data-ajax class="twobtn"><button class="btn" name="as" value="paid">{t("ادفع", "Pay")}</button><button class="btn ghost" name="as" value="failed">{t("خلّي البطاقة تنرفض", "Decline the card")}</button><p class="err" role="alert" hidden></p></form></section></Layout>); }));
    store.post("/pay/test/:key", async (c) => { const f = await form(c), k = c.req.param("key")!, id = await tenant(c, async (db) => { const p = await open(c, db); if (!p || !isTestPay(await link(db, "pay"))) throw notFound(); return settlePayment(db, { ref: p.ref, payment: p.id, amount: p.amount, currency: p.currency, state: f.as === "paid" ? "paid" : "failed" }); }); if (id) await after(c.get("store").id, id, "new"); return done(c, `${c.get("base")}/order/${k}`); });
  }

  // ── quotes ──
  store.get("/quote/:key", (c) => tenant(c, async (db) => {
    const x = await ctx(c, db), { t } = x, q = await readQuote(db, c.req.param("key")!); if (!q) throw notFound(); c.header("Cache-Control", "no-store"); c.header("Referrer-Policy", "no-referrer");
    const o = q.order_id ? await db.one("select token from orders where id = $1", [q.order_id]) : null, live = q.state === "open" && !q.late;
    return c.html(<Layout x={x} title={t(`عرض سعر ${q.number}`, `Quote ${q.number}`)} noindex bare page="flow"><section class="wrap narrow order"><h1>{t(`عرض سعر لـ ${q.name}`, `A quote for ${q.name}`)}</h1><p>{live ? <>{t("صالح لغاية", "Good until")} <b>{fmtDate(q.good_until, x.lang)}</b></> : q.state === "accepted" ? t("وافقت على هالعرض، وصار طلب.", "You accepted this quote. It is now an order.") : q.state === "declined" ? t("هالعرض انرفض.", "This quote was declined.") : t("انتهت مدة العرض. اطلب واحد جديد من المتجر.", "This quote has ended. Ask the shop for a new one.")}</p>{q.note && <p class="quoted">{q.note}</p>}
      <div class="receipt">{q.items.map((i: any) => <p><span>{i.name}<small> {cash(x, i.price)} × {i.qty}</small></span><b>{cash(x, i.price * i.qty)}</b></p>)}<p><span>{t("التوصيل إلى", "Delivery to")} {q.address}</span><b>{q.shipping ? cash(x, q.shipping) : t("مجاني", "Free")}</b></p>{q.tax > 0 && <p><span>{x.set.tax_name}{q.tax_inclusive && t(" (ضمن السعر)", " (included)")}</span><b>{cash(x, q.tax)}</b></p>}<p class="t"><span>{t("المجموع", "Total")}</span><b>{cash(x, q.total)}</b></p></div>
      {live && <form method="post" action={`${x.base}/quote/${q.token}`} data-ajax class="twobtn"><button class="btn" name="say" value="yes">{t("موافق، اطلبه", "I accept, order it")}</button><button class="btn ghost" name="say" value="no">{t("مش مناسب", "Not for me")}</button><p class="err" role="alert" hidden></p></form>}{live && <p class="fine">{t("الدفع عند الاستلام.", "You pay on delivery.")}</p>}{o && <a class="btn wide" href={`${x.base}/order/${o.token}`}>{t("تابع الطلب", "Follow the order")}</a>}{x.set.phone && <p>{t("عندك سؤال؟ اتصل على", "A question? Call")} <a href={`tel:${x.set.phone}`}><bdi dir="ltr">{x.set.phone}</bdi></a></p>}</section></Layout>);
  }));
  store.post("/quote/:key", async (c) => {
    const f = await form(c), k = c.req.param("key")!; await limit(`quote:${ip(c)}`, 30, 600);
    if (f.say === "no") { await tenant(c, (db) => declineQuote(db, k)); return done(c, `${c.get("base")}/quote/${k}`); } if (f.say !== "yes") throw new UserError("اختر جواب.", "Choose an answer.");
    const o = await tenant(c, (db) => acceptQuote(db, k)); await after(c.get("store").id, o.id, "new"); return done(c, `${c.get("base")}/order/${o.token}`);
  });
}
