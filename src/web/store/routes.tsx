import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { config } from "../../config.ts";
import { limit, tenantBySlug } from "../../core/auth.ts";
import { UserError, notFound, parsePhone, required, str, int, decimals } from "../../core/util.ts";
import { withTenant, type Db, type Row } from "../../db.ts";
import { PRODUCT_LIST } from "../../modules/catalog.ts";
import { takeAsCode } from "../../modules/credit.ts";
import { addUpsell, findCode, placeOrder, statusName, today, totals } from "../../modules/orders.ts";
import { hit, readImage, validPreview } from "../../modules/store.ts";
import { THEMES, starterHome, theme, themeCss, type Section } from "../../themes/index.ts";
import { cookieOpts, done, fmtDate, form, imageUrl, ip, language, pick, sameOrigin, type C, type Env } from "../http.tsx";
import { Card, Layout, OrderFields, Paras, Sections, cash, pairs, type Ctx } from "./view.tsx";

export const store = new Hono<Env>();
store.use(language, sameOrigin);

store.use(async (c, next) => {
  const slug = c.req.param("slug")!, s = await tenantBySlug(slug);
  if (!s) throw notFound();
  const onOwnHost = !!config.storeDomain && c.req.header("host")?.split(":")[0] === `${slug}.${config.storeDomain}`;
  c.set("store", s); c.set("base", onOwnHost ? "" : `/s/${slug}`);
  c.set("preview", validPreview(s.id, c.req.query("preview")));
  await next();
});
const tenant = <R,>(c: C, fn: (db: Db) => Promise<R>) => withTenant(c.get("store").id, null, fn);

type Line = { v: string; q: number };
const cartName = (c: C) => `cart_${c.get("store").slug}`;
function readCart(c: C): Line[] {
  try {
    const a = JSON.parse(getCookie(c, cartName(c)) ?? "[]");
    return Array.isArray(a) ? a.filter((l) => /^[0-9a-f-]{36}$/.test(l?.v) && Number.isInteger(l.q) && l.q > 0 && l.q < 1000).slice(0, 40) : [];
  } catch { return []; }
}
const writeCart = (c: C, l: Line[]) => setCookie(c, cartName(c), JSON.stringify(l), { ...cookieOpts, path: c.get("base") || "/", maxAge: 30 * 86400 });

async function ctx(c: C, db: Db): Promise<Ctx> {
  const set = (await db.one("select * from settings"))!, preview = c.get("preview");
  if (!set.published && !preview) throw new UserError("المتجر قيد التجهيز. ارجع قريبًا.", "This shop is being prepared. Come back soon.", 503);
  const want = preview ? c.req.query("theme") : undefined, lang = c.req.query("lang") || getCookie(c, "lang") ? c.get("lang") : set.default_lang;
  c.set("lang", lang); c.set("t", (a, e) => (lang === "ar" ? a : e));
  const cats = await db.all(`select c.*, (select p.image from products p where p.category_id = c.id and p.status = 'active' and p.image is not null order by p.featured desc, p.created_at limit 1) image
     from categories c where exists (select 1 from products p where p.category_id = c.id and p.status = 'active') order by c.sort, c.name_ar`);
  return { c, lang, t: c.get("t"), base: c.get("base"), set, store: c.get("store"), th: theme(want && THEMES.some((t) => t.id === want) ? want : set.theme), cartCount: readCart(c).reduce((s, l) => s + l.q, 0), cats, preview, q: "" };
}

store.get("/theme.css", async (c) => {
  const set = await tenant(c, (db) => db.one("select theme, accent from settings")), q = c.req.query("t"), own = !q || q === set!.theme;
  return c.body(themeCss(theme(own ? set!.theme : q!), own ? set!.accent : null), 200, { "Content-Type": "text/css", "Cache-Control": "public, max-age=300" });
});
store.get("/media/:id", async (c) => {
  const b = await tenant(c, (db) => readImage(db, c.get("store").id, c.req.param("id")!, c.req.query("s") === "1"));
  if (!b) throw notFound();
  return c.body(new Uint8Array(b), 200, { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" });
});

store.get("/", (c) => tenant(c, async (db) => {
  const x = await ctx(c, db), page = (await db.one("select draft, live from pages where slug = 'home'"))!;
  const sections: Section[] = x.preview ? (c.req.query("theme") ? starterHome(x.th) : page.draft) : page.live;
  if (!x.preview) hit(c.get("store").id, "home");
  const featured = await db.all(`${PRODUCT_LIST} where p.status = 'active' and p.featured group by p.tenant_id, p.id, c.tenant_id, c.id order by p.created_at desc limit 24`);
  const fresh = await db.all(`${PRODUCT_LIST} where p.status = 'active' group by p.tenant_id, p.id, c.tenant_id, c.id order by p.created_at desc limit 24`);
  return c.html(<Layout x={x} noindex={x.preview}><Sections x={x} sections={sections} data={{ featured, fresh, cats: x.cats }} /></Layout>);
}));

store.get("/shop", (c) => tenant(c, async (db) => {
  const x = await ctx(c, db), { t } = x, cat = c.req.query("cat") ?? "", q = (c.req.query("q") ?? "").trim().slice(0, 80), sort = c.req.query("sort") ?? "new";
  const order = ({ new: "p.created_at desc", low: "min(v.price)", high: "min(v.price) desc" } as Record<string, string>)[sort] ?? "p.created_at desc";
  const list = await db.all(`${PRODUCT_LIST} where p.status = 'active' and ($1 = '' or c.slug = $1) and ($2 = '' or p.name_ar ilike $3 or p.name_en ilike $3 or v.sku = $2)
     group by p.tenant_id, p.id, c.tenant_id, c.id order by ${order} limit 120`, [cat, q, `%${q.replace(/[%_\\]/g, "\\$&")}%`]);
  const k = x.cats.find((a) => a.slug === cat), title = q ? t(`نتائج «${q}»`, `Results for "${q}"`) : k ? pick(x.lang, k, "name") : t("كل المنتجات", "All products");
  return c.html(<Layout x={x} title={title} noindex={!!q}><section class="wrap shop"><h1>{title}</h1>
    <div class="filters"><a href={`${x.base}/shop`} aria-current={!cat && !q ? "page" : undefined}>{t("الكل", "All")}</a>{x.cats.map((a) => <a href={`${x.base}/shop?cat=${encodeURIComponent(a.slug)}`} aria-current={a.slug === cat ? "page" : undefined}>{pick(x.lang, a, "name")}</a>)}
      <form>{cat && <input type="hidden" name="cat" value={cat} />}{q && <input type="hidden" name="q" value={q} />}<select name="sort" aria-label={t("الترتيب", "Sort")} data-submit>{[["new", t("الأحدث", "Newest")], ["low", t("السعر: من الأقل", "Price: low first")], ["high", t("السعر: من الأعلى", "Price: high first")]].map(([v, l]) => <option value={v} selected={v === sort}>{l}</option>)}</select><noscript><button>{t("رتّب", "Sort")}</button></noscript></form></div>
    {list.length ? <div class="grid">{list.map((p) => <Card x={x} p={p} h={2} />)}</div> : <p class="empty">{t("ما في منتجات هون. جرّب كلمة ثانية أو شوف كل المنتجات.", "Nothing here. Try another word or see all products.")}</p>}</section></Layout>);
}));

store.get("/p/:p", (c) => tenant(c, async (db) => {
  const x = await ctx(c, db), { t } = x;
  const p = await db.one("select p.*, c.name_ar cat_ar, c.name_en cat_en, c.slug cat_slug from products p left join categories c on c.tenant_id = p.tenant_id and c.id = p.category_id where p.slug = $1 and p.status = 'active'", [c.req.param("p")]);
  if (!p) throw notFound();
  const vs = await db.all(`select v.*, coalesce(s.on_hand - s.reserved, 0)::int free from variants v left join (stock_levels s join locations l on l.id = s.location_id and l.is_default) on s.variant_id = v.id where v.product_id = $1 and v.active order by v.sort`, [p.id]);
  if (!vs.length) throw notFound();
  const more = await db.all(`${PRODUCT_LIST} where p.status = 'active' and p.id <> $1 and (p.category_id = $2 or $2::uuid is null) group by p.tenant_id, p.id, c.tenant_id, c.id order by p.featured desc, p.created_at desc limit 4`, [p.id, p.category_id]);
  const zone = await db.one("select * from shipping_zones where active order by sort limit 1"), first = vs.find((v) => v.free > 0) ?? vs[0], name = pick(x.lang, p, "name"), any = vs.some((v) => v.free > 0);
  if (!x.preview) hit(c.get("store").id, "product");
  const d = decimals(x.store.currency), url = `${c.req.header("host") ?? ""}${x.base}/p/${p.slug}`;
  return c.html(<Layout x={x} title={name} desc={pick(x.lang, p, "body")} json={{ "@context": "https://schema.org", "@type": "Product", name, description: pick(x.lang, p, "body").slice(0, 500), sku: first.sku, offers: vs.map((v) => ({ "@type": "Offer", price: (v.price / 10 ** d).toFixed(d), priceCurrency: x.store.currency, availability: `https://schema.org/${v.free > 0 ? "InStock" : "OutOfStock"}`, url: `https://${url}` })) }}>
    <section class="wrap product"><div class="pic"><img src={imageUrl(p.image, x.base)} alt={name} width="700" height="700" /></div>
      <div class="buy">{p.cat_slug && <a class="crumb" href={`${x.base}/shop?cat=${encodeURIComponent(p.cat_slug)}`}>{pick(x.lang, p, "cat")}</a>}<h1>{name}</h1>
        <p class="price big" data-price><b>{cash(x, first.price)}</b>{first.compare_at && <s>{cash(x, first.compare_at)}</s>}</p>
        <form method="post" action={`${x.base}/cart`} data-ajax>
          {vs.length > 1 ? <fieldset class="opts"><legend>{p.option_name || t("اختر", "Choose")}</legend>{vs.map((v) => <label><input type="radio" name="variant" value={v.id} checked={v.id === first.id} disabled={v.free <= 0} data-price={cash(x, v.price)} data-old={v.compare_at ? cash(x, v.compare_at) : ""} /><span>{v.title}</span></label>)}</fieldset> : <input type="hidden" name="variant" value={first.id} />}
          {any ? <div class="add"><label>{t("الكمية", "Quantity")}<input type="number" name="qty" value="1" min="1" max="99" inputmode="numeric" /></label><button class="btn">{t("أضف للسلة", "Add to cart")}</button><button class="btn ghost" name="now" value="1">{t("اطلب الآن", "Order now")}</button></div> : <p class="soldout">{t("نفد من المخزون حاليًا.", "Out of stock right now.")}</p>}
          <p class="err" role="alert" hidden></p></form>
        <ul class="facts"><li>{t("الدفع عند الاستلام متاح", "Cash on delivery available")}</li>{zone && <li>{t(`التوصيل ${pick(x.lang, zone, "name")}: ${zone.fee ? cash(x, zone.fee) : "مجاني"}${zone.days ? `، خلال ${zone.days} أيام` : ""}`, `Delivery to ${pick(x.lang, zone, "name")}: ${zone.fee ? cash(x, zone.fee) : "free"}${zone.days ? `, within ${zone.days} days` : ""}`)}</li>}{first.free > 0 && first.free <= first.low_stock && <li>{t(`باقي ${first.free} فقط في المخزن`, `Only ${first.free} left in stock`)}</li>}</ul>
        <div class="body"><Paras text={pick(x.lang, p, "body")} /></div></div></section>
    {more.length > 0 && <section class="wrap"><h2>{t("ممكن يعجبك كمان", "You may also like")}</h2><div class="grid">{more.map((m) => <Card x={x} p={m} />)}</div></section>}</Layout>);
}));

// ── cart ──
store.post("/cart", async (c) => {
  const f = await form(c), v = f.variant, q = int(f.qty || "1", 1, 99);
  if (!/^[0-9a-f-]{36}$/.test(v ?? "")) throw new UserError("اختر الخيار المناسب.", "Choose an option.");
  const cart = readCart(c), at = cart.find((l) => l.v === v);
  const want = (at?.q ?? 0) + q;
  await tenant(c, async (db) => {
    const s = await db.one("select coalesce(s.on_hand - s.reserved, 0) free from variants v left join (stock_levels s join locations l on l.id = s.location_id and l.is_default) on s.variant_id = v.id where v.id = $1 and v.active", [v]);
    if (!s || s.free < want) throw new UserError(s?.free > 0 ? `المتوفر ${s!.free} فقط.` : "نفد من المخزون.", s?.free > 0 ? `Only ${s!.free} available.` : "Out of stock.", 409);
    hit(c.get("store").id, "cart");
  });
  if (at) at.q = want; else cart.push({ v, q });
  writeCart(c, cart);
  return done(c, c.get("base") + (f.now ? "/checkout" : "/cart"));
});
store.post("/cart/update", async (c) => {
  const f = await form(c);
  writeCart(c, readCart(c).map((l) => ({ ...l, q: f.remove === l.v ? 0 : f[`q_${l.v}`] ? int(f[`q_${l.v}`], 0, 99) : l.q })).filter((l) => l.q > 0));
  return done(c, c.get("base") + "/cart");
});
async function cartLines(c: C, db: Db) {
  const cart = readCart(c); if (!cart.length) return [];
  const vs = await db.all(`select v.id, v.price, v.title, p.name_ar, p.name_en, p.image, p.slug, coalesce(s.on_hand - s.reserved, 0)::int free from variants v join products p on p.id = v.product_id
     left join (stock_levels s join locations l on l.id = s.location_id and l.is_default) on s.variant_id = v.id where v.id = any($1::uuid[]) and v.active and p.status = 'active'`, [cart.map((l) => l.v)]);
  return cart.flatMap((l) => { const v = vs.find((a) => a.id === l.v); return v ? [{ ...v, qty: l.q } as Row] : []; });
}
store.get("/cart", (c) => tenant(c, async (db) => {
  const x = await ctx(c, db), { t } = x, ls = await cartLines(c, db), sum = ls.reduce((s, l) => s + l.price * l.qty, 0), bad = ls.some((l) => l.free < l.qty);
  return c.html(<Layout x={x} title={t("السلة", "Cart")} noindex><section class="wrap narrow"><h1>{t("السلة", "Cart")}</h1>
    {!ls.length ? <div class="empty"><p>{t("سلتك فارغة.", "Your cart is empty.")}</p><a class="btn" href={`${x.base}/shop`}>{t("شوف المنتجات", "See products")}</a></div> : <form method="post" action={`${x.base}/cart/update`} class="cartlist" data-auto>
      {ls.map((l) => <div class="line"><img src={imageUrl(l.image, x.base, 480)} alt="" width="84" height="84" /><div><a href={`${x.base}/p/${encodeURIComponent(l.slug)}`}>{pick(x.lang, l, "name")}</a>{l.title && <small>{l.title}</small>}{l.free < l.qty && <small class="bad">{l.free > 0 ? t(`المتوفر ${l.free} فقط`, `Only ${l.free} available`) : t("نفد من المخزون", "Out of stock")}</small>}</div>
        <input type="number" name={`q_${l.id}`} value={l.qty} min="0" max="99" inputmode="numeric" aria-label={t("الكمية", "Quantity")} /><b>{cash(x, l.price * l.qty)}</b><button name="remove" value={l.id} class="x" aria-label={t("احذف", "Remove")}>×</button></div>)}
      <noscript><button class="btn ghost">{t("حدّث السلة", "Update cart")}</button></noscript>
      <p class="sum"><span>{t("المجموع قبل التوصيل", "Subtotal before delivery")}</span><b>{cash(x, sum)}</b></p></form>}
    {ls.length > 0 && (bad ? <p class="bad">{t("عدّل الكميات عشان تكمل.", "Fix the quantities to continue.")}</p> : <a class="btn wide" href={`${x.base}/checkout`}>{t("كمّل الطلب", "Continue to order")}</a>)}</section></Layout>);
}));

const zonesOf = (db: Db) => db.all("select * from shipping_zones where active order by sort, name_ar");
store.get("/checkout", (c) => tenant(c, async (db) => {
  const x = await ctx(c, db), { t } = x, ls = await cartLines(c, db); if (!ls.length) return c.redirect(`${x.base}/cart`);
  const zones = await zonesOf(db), sum = ls.reduce((s, l) => s + l.price * l.qty, 0);
  hit(c.get("store").id, "checkout");
  const code = (c.req.query("code") ?? "").toUpperCase().slice(0, 20); let off = 0, codeMsg = "";
  if (code) {
    await limit(`code:${ip(c)}`, 20, 600);
    const d = await findCode(db, code);
    if (!d) codeMsg = t("الكود غير صالح أو منتهي.", "This code is not valid or has ended."); else if (sum < d.min_subtotal) codeMsg = t(`الكود للطلبات فوق ${cash(x, d.min_subtotal)}.`, `This code needs an order above ${cash(x, d.min_subtotal)}.`); else off = Math.min(sum, d.kind === "percent" ? Math.round((sum * d.value) / 100) : d.value);
  }
  const fee = zones[0] ? (zones[0].free_over !== null && sum - off >= zones[0].free_over ? 0 : zones[0].fee) : 0, tot = totals({ subtotal: sum, discount: off, shipping: fee, tax_bp: x.set.tax_bp, tax_inclusive: x.set.tax_inclusive });
  return c.html(<Layout x={x} title={t("إتمام الطلب", "Checkout")} noindex bare><section class="wrap checkout"><div class="left"><h1>{t("بيانات التوصيل", "Delivery details")}</h1>
    <form method="post" action={`${x.base}/checkout`} data-ajax id="order"><OrderFields x={x} zones={zones} />
      <fieldset class="zones"><legend>{t("طريقة الدفع", "Payment")}</legend><label class="pickone"><input type="radio" name="payment" value="cod" checked /><span>{t("نقدًا عند الاستلام", "Cash on delivery")}<small> {t("ادفع بعد ما تشوف طلبك", "Pay after you see your order")}</small></span></label>{x.set.transfer_note && <label class="pickone"><input type="radio" name="payment" value="transfer" /><span>{t("تحويل بنكي أو كليك", "Bank or CliQ transfer")}<small> {t("التفاصيل بتظهر بعد الطلب", "Details appear after you order")}</small></span></label>}</fieldset>
      <label>{t("ملاحظة (اختياري)", "Note (optional)")}<input name="note" maxlength={300} /></label>
      <label class="tick"><input type="checkbox" name="marketing" value="1" /><span>{t("ابعتولي العروض الجديدة (اختياري)", "Send me new offers (optional)")}</span></label>
      {off > 0 && <input type="hidden" name="code" value={code} />}<p class="err" role="alert" hidden></p>
      <button class="btn wide">{t("أكّد الطلب", "Place order")} <span data-total>{cash(x, tot.total)}</span></button><p class="fine">{t("ما بنطلب أي معلومات بطاقة. بنستخدم بياناتك للتوصيل فقط.", "We never ask for card details. Your details are used only for delivery.")}</p></form></div>
    <aside class="summary" data-sub={sum - off} data-bp={x.set.tax_inclusive ? 0 : x.set.tax_bp} data-dec={decimals(x.store.currency)} data-cur={cash(x, 0).replace("0", "{}")}><h2>{t("طلبك", "Your order")}</h2>{ls.map((l) => <p class="mini"><img src={imageUrl(l.image, x.base, 480)} alt="" width="52" height="52" /><span>{pick(x.lang, l, "name")}{l.title && ` (${l.title})`}<small> × {l.qty}</small></span><b>{cash(x, l.price * l.qty)}</b></p>)}
      <form class="code"><input name="code" value={code} placeholder={t("كود الخصم", "Discount code")} aria-label={t("كود الخصم", "Discount code")} dir="ltr" /><button class="btn ghost">{t("طبّق", "Apply")}</button></form>{codeMsg && <p class="bad" role="alert">{codeMsg}</p>}
      <dl><dt>{t("المنتجات", "Products")}</dt><dd>{cash(x, sum)}</dd>{off > 0 && <><dt>{t("الخصم", "Discount")}</dt><dd>-{cash(x, off)}</dd></>}<dt>{t("التوصيل", "Delivery")}</dt><dd data-ship>{fee ? cash(x, fee) : t("مجاني", "Free")}</dd>{!x.set.tax_inclusive && x.set.tax_bp > 0 && <><dt>{x.set.tax_name}</dt><dd data-tax>{cash(x, tot.tax)}</dd></>}<dt class="t">{t("المطلوب", "Total")}</dt><dd class="t" data-total>{cash(x, tot.total)}</dd></dl></aside></section></Layout>);
}));
async function buyer(c: C, f: Record<string, string>) {
  if (f.website) throw new UserError("تعذّر إرسال الطلب.", "We couldn't send the order.");
  const id = c.get("store").id;
  await limit(`order:${id}:${ip(c)}`, 40, 3600); // many buyers share one mobile network address
  const phone = parsePhone(required(f, "phone", "رقم الهاتف", "your phone number", 30), c.get("store").country);
  await limit(`order:${id}:${phone}`, 6, 3600);
  return { name: required(f, "name", "اسمك", "your name", 120), phone, address: required(f, "address", "عنوانك", "your address", 300), zone: /^[0-9a-f-]{36}$/.test(f.zone ?? "") ? f.zone : null, note: str(f, "note", 300), marketing: f.marketing === "1" };
}
store.post("/checkout", async (c) => {
  const f = await form(c), b = await buyer(c, f);
  const o = await tenant(c, async (db) => {
    const x = await ctx(c, db), ls = await cartLines(c, db), z = b.zone ? await db.one("select name_ar from shipping_zones where id = $1", [b.zone]) : null;
    return placeOrder(db, { ...b, city: z?.name_ar, channel: "store", payment: f.payment === "transfer" && x.set.transfer_note ? "transfer" : "cod", code: str(f, "code", 20) || undefined, items: ls.map((l) => ({ variant_id: l.id, qty: l.qty })) });
  });
  writeCart(c, []);
  return done(c, `${c.get("base")}/order/${o.token}`);
});

store.get("/order/:token", (c) => tenant(c, async (db) => {
  const x = await ctx(c, db), { t } = x, o = await db.one("select * from orders where token = $1", [c.req.param("token")]); if (!o) throw notFound();
  c.header("Cache-Control", "no-store"); c.header("Referrer-Policy", "no-referrer");
  const items = await db.all("select * from order_items where order_id = $1", [o.id]), steps = ["new", "confirmed", "shipped", "delivered"], at = steps.indexOf(o.status);
  const f = o.funnel_id && o.status === "new" && Date.now() - o.created_at.getTime() < 30 * 60_000 && !items.some((i) => i.kind === "upsell") ? await db.one(`select f.upsell_price, v.price, p.name_ar, p.name_en, p.image from funnels f join variants v on v.id = f.upsell_variant join products p on p.id = v.product_id join stock_levels s on s.variant_id = v.id where f.id = $1 and p.status = 'active' and s.on_hand > s.reserved limit 1`, [o.funnel_id]) : null;
  const S = (statusName as any)[o.status], won = o.status === "delivered" ? await db.one("select e.amount, k.code from credits e left join credits k on k.order_id = e.order_id and k.kind = 'taken' where e.order_id = $1 and e.kind = 'earned'", [o.id]) : null;
  return c.html(<Layout x={x} title={t(`طلب ${o.number}`, `Order ${o.number}`)} noindex bare><section class="wrap narrow order"><h1>{o.status === "new" ? t("وصلنا طلبك، شكرًا إلك", "We got your order, thank you") : S[x.lang === "ar" ? 0 : 1]}</h1>
    <p>{t(`رقم الطلب ${o.number}. احفظ هذه الصفحة عشان تتابع طلبك.`, `Order number ${o.number}. Keep this page to follow your order.`)}</p>
    {f && <form method="post" action={`${x.base}/order/${o.token}/add`} class="upsell" data-ajax><img src={imageUrl(f.image, x.base, 480)} alt="" width="120" height="120" /><div><strong>{t("ضيفها على نفس التوصيلة؟", "Add this to the same delivery?")}</strong><span>{pick(x.lang, f, "name")}</span><p class="price"><b>{cash(x, f.upsell_price)}</b>{f.price > f.upsell_price && <s>{cash(x, f.price)}</s>}</p><button class="btn">{t("ضيفها لطلبي", "Add to my order")}</button><p class="err" role="alert" hidden></p></div></form>}
    {at >= 0 && <ol class="steps">{steps.map((s, i) => <li class={i <= at ? "on" : ""} aria-current={i === at ? "step" : undefined}>{(statusName as any)[s][x.lang === "ar" ? 0 : 1]}</li>)}</ol>}
    {o.payment === "transfer" && !o.paid_at && <div class="pay"><strong>{t("بيانات التحويل", "Transfer details")}</strong><Paras text={x.set.transfer_note} /></div>}
    <div class="receipt">{items.map((i) => <p><span>{i.name} × {i.qty}</span><b>{cash(x, i.total)}</b></p>)}{o.discount > 0 && <p><span>{t("الخصم", "Discount")}</span><b>-{cash(x, o.discount)}</b></p>}<p><span>{t("التوصيل", "Delivery")}</span><b>{o.shipping ? cash(x, o.shipping) : t("مجاني", "Free")}</b></p>{o.tax > 0 && <p><span>{x.set.tax_name}{o.tax_inclusive && t(" (ضمن السعر)", " (included)")}</span><b>{cash(x, o.tax)}</b></p>}<p class="t"><span>{o.payment === "cod" && at < 3 ? t("ادفع عند الاستلام", "Pay on delivery") : t("المجموع", "Total")}</span><b>{cash(x, o.total)}</b></p></div>
    {won && <div class="credit"><strong>{t(`إلك ${cash(x, won.amount)} لطلبك الجاي`, `You have ${cash(x, won.amount)} for your next order`)}</strong>{won.code ? <p>{t("اكتب هذا الكود وإنت بتطلب. بيشتغل مرة وحدة.", "Enter this code when you order. It works once.")} <b><bdi dir="ltr">{won.code}</bdi></b></p> : <form method="post" action={`${x.base}/order/${o.token}/credit`} data-ajax><button class="btn">{t("اعطيني الكود", "Give me the code")}</button><p class="err" role="alert" hidden></p></form>}</div>}
    <p class="fine">{fmtDate(o.created_at, x.lang, true)}</p>{x.set.phone && <p>{t("لتعديل الطلب اتصل على", "To change the order, call")} <a href={`tel:${x.set.phone}`}><bdi dir="ltr">{x.set.phone}</bdi></a></p>}</section></Layout>);
}));
store.post("/order/:token/credit", async (c) => {
  await tenant(c, async (db) => { const o = await db.one("select id, customer_id from orders where token = $1 and status = 'delivered'", [c.req.param("token")]); if (!o?.customer_id) throw notFound(); return takeAsCode(db, o.customer_id, o.id); });
  return done(c, `${c.get("base")}/order/${c.req.param("token")}`);
});
store.post("/order/:token/add", async (c) => { await tenant(c, (db) => addUpsell(db, c.req.param("token")!)); return done(c, `${c.get("base")}/order/${c.req.param("token")}`); });

// ── sales pages ──
store.get("/f/:f", (c) => tenant(c, async (db) => {
  const x = await ctx(c, db), { t } = x;
  const f = await db.one(`select f.*, v.price, v.title vtitle, p.name_ar, p.name_en, p.body_ar, p.body_en, p.image, coalesce(s.on_hand - s.reserved, 0)::int free from funnels f join variants v on v.id = f.variant_id join products p on p.id = v.product_id
     left join (stock_levels s join locations l on l.id = s.location_id and l.is_default) on s.variant_id = v.id where f.slug = $1 and (f.live or $2)`, [c.req.param("f"), x.preview]); if (!f) throw notFound();
  const bump = f.bump_variant ? await db.one(`select v.price, p.name_ar, p.name_en, p.image from variants v join products p on p.id = v.product_id join stock_levels s on s.variant_id = v.id where v.id = $1 and v.active and p.status = 'active' and s.on_hand > s.reserved limit 1`, [f.bump_variant]) : null;
  const zones = await zonesOf(db), P = pick(x.lang, f, "points"), offers: { qty: number; price: number }[] = f.offers;
  if (!x.preview) hit(c.get("store").id, `f:${f.id}`);
  const best = offers.length > 1 ? offers.reduce((a, b) => (b.price / b.qty < a.price / a.qty ? b : a)) : null;
  const Points = P && (f.layout === "compare" ? <section class="wrap versus"><h2>{t("شو الفرق؟", "What is the difference?")}</h2><table><thead><tr><th></th><th>{pick(x.lang, f, "name")}</th><th>{t("البديل", "The alternative")}</th></tr></thead><tbody>{pairs(P).map(([a, b, d]) => <tr><th scope="row">{a}</th><td class="yes">{b || t("نعم", "Yes")}</td><td>{d || t("لا", "No")}</td></tr>)}</tbody></table></section> : <section class="why wrap"><ul>{pairs(P).map(([a, b]) => <li><i></i><div><strong>{a}</strong>{b && <span>{b}</span>}</div></li>)}</ul></section>);
  const Form = <section class="funnelform" id="order"><form method="post" action={`${x.base}/f/${encodeURIComponent(f.slug)}`} data-ajax><h2>{t("اطلب الآن، والدفع عند الاستلام", "Order now, pay on delivery")}</h2>
    <fieldset class="zones offers"><legend>{t("اختر الكمية", "Choose the quantity")}</legend>{offers.map((o, i) => <label class="pickone"><input type="radio" name="offer" value={i} checked={best ? o === best : i === 0} disabled={f.free < o.qty} data-amount={o.price} /><span>{o.qty === 1 ? t("قطعة واحدة", "One piece") : o.qty === 2 ? t("قطعتين", "Two pieces") : t(`${o.qty} قطع`, `${o.qty} pieces`)}{f.price * o.qty > o.price && <small> {t("بتوفّر", "you save")} {cash(x, f.price * o.qty - o.price)}</small>}</span><b>{cash(x, o.price)}</b></label>)}</fieldset>
    <OrderFields x={x} zones={zones} />{bump && <label class="bump"><input type="checkbox" name="bump" value="1" data-amount={f.bump_price} /><img src={imageUrl(bump.image, x.base, 480)} alt="" width="64" height="64" /><span><strong>{t("ضيف", "Add")} {pick(x.lang, bump, "name")}</strong><small>{t("بسعر", "for")} {cash(x, f.bump_price)}{bump.price > f.bump_price && <> <s>{cash(x, bump.price)}</s></>}</small></span></label>}
    <p class="err" role="alert" hidden></p>{f.free > 0 ? <button class="btn wide" data-bp={x.set.tax_inclusive ? 0 : x.set.tax_bp} data-dec={decimals(x.store.currency)} data-cur={cash(x, 0).replace("0", "{}")}>{t("أكّد الطلب", "Place order")} <span data-sum></span></button> : <p class="soldout">{t("نفد من المخزون حاليًا.", "Out of stock right now.")}</p>}<p class="fine">{t("ما في دفع الآن. بنتصل نأكد، وبتدفع لما توصلك.", "Nothing to pay now. We call to confirm, and you pay on arrival.")}</p></form></section>;
  const Hero = <section class={`fhero ${f.layout}`}><div class="txt"><h1>{pick(x.lang, f, "title")}</h1><Paras text={pick(x.lang, f, "pitch")} /><p class="price big"><b>{cash(x, offers[0].price)}</b>{f.price > offers[0].price && <s>{cash(x, f.price)}</s>}</p><a class="btn" href="#order">{t("اطلبه الآن", "Order it now")}</a></div><div class="art"><img src={imageUrl(f.image, x.base)} alt={pick(x.lang, f, "name")} width="500" height="500" /></div></section>;
  const Body = pick(x.lang, f, "body") && <section class="wrap narrow text"><h2>{t("تفاصيل المنتج", "About the product")}</h2><Paras text={pick(x.lang, f, "body")} /></section>;
  const Faq = pick(x.lang, f, "faq") && <section class="wrap faq"><h2>{t("أسئلة شائعة", "Common questions")}</h2>{pairs(pick(x.lang, f, "faq")).map(([a, b]) => <details><summary>{a}</summary><p>{b}</p></details>)}</section>;
  return c.html(<Layout x={x} title={pick(x.lang, f, "title")} desc={pick(x.lang, f, "pitch")} noindex={x.preview} bare>{f.layout === "direct" || f.layout === "bundle" ? <>{Hero}{Form}{Points}{Body}{Faq}</> : <>{Hero}{Points}{Body}{Form}{Faq}</>}</Layout>);
}));
store.post("/f/:f", async (c) => {
  const f = await form(c), b = await buyer(c, f);
  const o = await tenant(c, async (db) => {
    await ctx(c, db);
    const fn = await db.one("select * from funnels where slug = $1 and live", [c.req.param("f")]); if (!fn) throw notFound();
    const offer = fn.offers[int(f.offer || "0", 0, fn.offers.length - 1)], z = b.zone ? await db.one("select name_ar from shipping_zones where id = $1", [b.zone]) : null;
    return placeOrder(db, { ...b, city: z?.name_ar, channel: "funnel", funnel: fn.id, payment: "cod", items: [{ variant_id: fn.variant_id, qty: offer.qty, total: offer.price }, ...(f.bump && fn.bump_variant ? [{ variant_id: fn.bump_variant, qty: 1, total: fn.bump_price, kind: "bump" as const }] : [])] });
  });
  return done(c, `${c.get("base")}/order/${o.token}`);
});

const INFO: Record<string, { title: [string, string] }> = { delivery: { title: ["التوصيل والإرجاع", "Delivery and returns"] }, privacy: { title: ["الخصوصية", "Privacy"] } };
store.get("/page/:page", (c) => tenant(c, async (db) => {
  const x = await ctx(c, db), { t } = x, p = INFO[c.req.param("page")!]; if (!p) throw notFound();
  const zones = await zonesOf(db);
  return c.html(<Layout x={x} title={t(...p.title)}><section class="wrap narrow text"><h1>{t(...p.title)}</h1>{c.req.param("page") === "delivery" ? <><table><tbody>{zones.map((z) => <tr><th scope="row">{pick(x.lang, z, "name")}</th><td>{z.fee ? cash(x, z.fee) : t("مجاني", "Free")}</td><td>{z.days && t(`${z.days} أيام`, `${z.days} days`)}</td></tr>)}</tbody></table><p>{t("افحص طلبك قبل الدفع. إذا كان فيه خطأ أو تلف، تواصل معنا وبنرتّب الإرجاع أو التبديل.", "Check your order before you pay. If something is wrong or damaged, contact us and we will arrange a return or exchange.")}</p></> : <><p>{t("بنجمع اسمك ورقمك وعنوانك عشان نوصّل طلبك ونرد عليك. ما بنبيع بياناتك.", "We collect your name, phone and address to deliver your order and answer you. We do not sell your data.")}</p><p>{t("الموقع بيستخدم ملفات ضرورية للسلة واللغة فقط، وما بيتتبّعك بين المواقع.", "This site uses only the cookies it needs for the cart and language. It does not follow you to other sites.")}</p><p>{t("بتقدر تطلب نسخة من بياناتك أو حذفها بالتواصل معنا.", "You can contact us to ask for a copy of your data or to delete it.")}</p></>}</section></Layout>);
}));
store.get("/sitemap.xml", (c) => tenant(c, async (db) => {
  const set = await db.one("select published from settings"); if (!set!.published) throw notFound();
  const o = `https://${c.req.header("host")}${c.get("base")}`.replace(/[<>&'"]/g, ""), ps = await db.all("select slug from products where status = 'active' limit 5000");
  return c.body(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${["/", "/shop", ...ps.map((p) => `/p/${encodeURIComponent(p.slug)}`)].map((u) => `<url><loc>${o}${u}</loc></url>`).join("")}</urlset>`, 200, { "Content-Type": "application/xml" });
}));
