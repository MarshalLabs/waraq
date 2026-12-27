import { Hono } from "hono";
import type { Child } from "hono/jsx";
import { getCookie, setCookie } from "hono/cookie";
import { config } from "../../config.ts";
import { limit, tenantBySlug } from "../../core/auth.ts";
import { UserError, digits, notFound, parsePhone, required, str, int, decimals, money } from "../../core/util.ts";
import { withTenant, type Db, type Row } from "../../db.ts";
import { PRODUCT_LIST, unitPrice } from "../../modules/catalog.ts";
import { arrived, noteSource, type From } from "../../modules/ads.ts";
import { bestDeal, nearly, offersFor, running, type Piece } from "../../modules/offers.ts";
import { addReview, closeBasket, keepBasket, openBasket, reviewsOf, waitFor } from "../../modules/reach.ts";
import { takeAsCode } from "../../modules/credit.ts";
import { addUpsell, findCode, placeOrder, statusName, today, totals } from "../../modules/orders.ts";
import { hit, readImage, validPreview } from "../../modules/store.ts";
import { THEMES, starterHome, theme, type Section } from "../../themes/index.ts";
import { HOMES, SHOPS } from "../../themes/samples.ts";
import { lookSchema } from "../../themes/look.ts";
import { sampleRows } from "../../themes/preview.ts";
import { Img, Paras, Reviews, STAR, cash, go, pairs, type Ctx } from "../../themes/kit.tsx";
import { cookieOpts, done, fmtDate, form, imageUrl, ip, language, pick, sameOrigin, word, type C, type Env } from "../http.tsx";
import { mountSales } from "./sale.tsx";
import { fromOutside, mountPay } from "./pay.tsx";
import { after } from "../../modules/after.ts";
import { canPay, openPayment } from "../../modules/pay.ts";
import { standing } from "../../modules/plans.ts";
import { shopAt } from "../../modules/domains.ts";
import { Home, Layout, OrderFields, PayWays, skin } from "./view.tsx";

export const store = new Hono<Env>();
store.use(language, (c, next) => (fromOutside(c.req.path) ? next() : sameOrigin(c, next)));

store.use(async (c, next) => {
  const slug = c.req.param("slug")!, s = await tenantBySlug(slug);
  if (!s) throw notFound();
  const host = (c.req.header("host") ?? "").split(":")[0].toLowerCase(), onOwnHost = (!!config.storeDomain && host === `${slug}.${config.storeDomain}`) || shopAt(host) === slug;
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

const fromName = (c: C) => `from_${c.get("store").slug}`;
/** Where this visitor came from, kept in the shop's own cookie for 30 days. No outside script and nothing about the person. */
function cameFrom(c: C): From | null { try { const f = JSON.parse(getCookie(c, fromName(c)) ?? "null"); return f && typeof f.source === "string" && typeof f.clicks === "object" ? { source: str(f, "source", 80), medium: str(f, "medium", 80), campaign: str(f, "campaign", 80), clicks: Object.fromEntries(Object.entries(f.clicks ?? {}).filter(([k, v]) => /^(fbclid|ttclid|sccid|gclid)$/.test(k) && typeof v === "string" && /^[\w.~-]{4,400}$/.test(v))) as Record<string, string>, at: Number(f.at) || Date.now() } : null; } catch { return null; } }

async function ctx(c: C, db: Db): Promise<Ctx> {
  const set = (await db.one("select * from settings"))!, preview = c.get("preview");
  // A shop whose plan ended long ago closes to buyers. Orders already placed stay open to the people who placed them.
  const b = c.get("store"), late = standing({ plan: b.plan, paidUntil: b.paid_until, trialUntil: b.trial_ends_at }).state === "ended" && !/\/(order|pay)\//.test(c.req.path);
  if ((!set.published || late) && !preview) throw new UserError("المتجر قيد التجهيز. ارجع قريبًا.", "This shop is being prepared. Come back soon.", 503);
  if (!preview && c.req.method === "GET") { const f = arrived(c.req.url, c.req.header("referer")); if (f) setCookie(c, fromName(c), JSON.stringify(f), { ...cookieOpts, path: c.get("base") || "/", maxAge: 30 * 86400 }); }
  const want = preview ? c.req.query("theme") : undefined, lang = c.req.query("lang") || getCookie(c, "lang") ? c.get("lang") : set.default_lang;
  c.set("lang", lang); c.set("t", (a, e) => (lang === "ar" ? a : e));
  const cats = await db.all(`select c.*, (select p.image from products p where p.category_id = c.id and p.status = 'active' and p.image is not null order by p.featured desc, p.created_at limit 1) image
     from categories c where exists (select 1 from products p where p.category_id = c.id and p.status = 'active') order by c.sort, c.name_ar`);
  const ok = want && THEMES.some((t) => t.id === want), th = theme(ok ? want : set.theme), sample = !!ok && preview && c.req.query("sample") === "1";
  const looks = (preview ? set.look_draft : set.look) ?? {}, look = sample && c.req.query("look") !== "1" ? {} : lookSchema.catch({}).parse(looks[th.id] ?? {});
  return { c, lang, look, t: c.get("t"), base: c.get("base"), set: sample ? { ...set, ...asSample(th.id) } : set, store: c.get("store"), th, cartCount: readCart(c).reduce((s, l) => s + l.q, 0), cats: sample ? sampleRows(th.id, c.get("store").currency).cats : cats, preview, rules: new Map(), dress: [],
    q: preview ? `preview=${encodeURIComponent(c.req.query("preview")!)}${ok ? `&theme=${want}` : ""}${sample ? "&sample=1" : ""}` : "" };
}
/** When an owner looks at a template before adding products, the template shows its own sample shop. */
const asSample = (id: string) => ({ name_ar: SHOPS[id].name[0], name_en: SHOPS[id].name[1], tagline_ar: SHOPS[id].tagline[0], tagline_en: SHOPS[id].tagline[1], announcement_ar: SHOPS[id].note[0], announcement_en: SHOPS[id].note[1], logo: null });
const isSample = (x: Ctx) => x.q.endsWith("&sample=1");
const list = (db: Db, where: string, args: unknown[] = [], order = "p.featured desc, p.created_at, p.id", limit: number | string = 120) => db.all(`${PRODUCT_LIST} where p.status = 'active' ${where} group by p.tenant_id, p.id, c.tenant_id, c.id order by ${order} limit ${limit}`, args);
/** The options of every product on the page, for templates that let people pick a size without opening it. */
async function options(db: Db, ps: Row[]) {
  const vs = await db.all(`select v.*, coalesce(s.on_hand - s.reserved, 0)::int free from variants v left join (stock_levels s join locations l on l.id = s.location_id and l.is_default) on s.variant_id = v.id where v.product_id = any($1::uuid[]) and v.active order by v.sort`, [ps.map((p) => p.id)]);
  const m = new Map<string, Row[]>(); for (const v of vs) m.set(v.product_id, [...(m.get(v.product_id) ?? []), v]);
  return m;
}

store.get("/media/:id", async (c) => {
  const b = await tenant(c, (db) => readImage(db, c.get("store").id, c.req.param("id")!, c.req.query("s") === "1"));
  if (!b) throw notFound();
  return c.body(new Uint8Array(b), 200, { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" });
});

store.get("/", (c) => tenant(c, async (db) => {
  const x = await ctx(c, db), page = (await db.one("select draft, live from pages where slug = 'home'"))!, own = theme(x.set.theme).id === x.th.id;
  const sections: Section[] = isSample(x) ? HOMES[x.th.id] : !x.preview ? page.live : own ? page.draft : starterHome(x.th);
  if (!x.preview) hit(c.get("store").id, "home");
  if (isSample(x)) { const m = sampleRows(x.th.id, x.store.currency); return c.html(<Layout x={x} noindex page="home"><Home x={x} sections={sections} d={{ featured: m.list.filter((p) => p.featured), fresh: m.list, all: m.list, vars: m.vars }} /></Layout>); }
  const all = await list(db, "", [], undefined, 60), fresh = [...all].sort((a, b) => b.created_at - a.created_at);
  return c.html(<Layout x={x} noindex={x.preview} page="home"><Home x={x} sections={sections} d={{ featured: all.filter((p) => p.featured), fresh, all, vars: await options(db, all) }} /></Layout>);
}));

const PER = 60;
store.get("/shop", (c) => tenant(c, async (db) => {
  const x = await ctx(c, db), { t } = x, Q = (k: string, n = 80) => (c.req.query(k) ?? "").trim().slice(0, n), cat = Q("cat"), q = Q("q"), sort = Q("sort") || "new", d = decimals(x.store.currency);
  const cost = (s: string) => { const n = Number(digits(s)); return s && Number.isFinite(n) && n >= 0 && n < 1e7 ? Math.round(n * 10 ** d) : null; };
  const pickd = { min: cost(Q("min", 12)), max: cost(Q("max", 12)), stock: Q("stock") === "1", sale: Q("sale") === "1", opts: (c.req.queries("o") ?? []).slice(0, 20).map((o) => o.slice(0, 60)) }, used = [pickd.min !== null, pickd.max !== null, pickd.stock, pickd.sale].filter(Boolean).length + pickd.opts.length;
  const k = x.cats.find((a) => a.slug === cat), title = q ? t(`نتائج «${q}»`, `Results for "${q}"`) : k ? pick(x.lang, k, "name") : t("كل المنتجات", "All products");
  const show = (ls: Row[], vs: Map<string, Row[]>, facets: { name: string; values: string[] }[], more: Child = null) => c.html(<Layout x={x} title={title} noindex={!!q || used > 0 || x.preview} page="list">{skin(x).list(x, { list: ls, cat, q, sort, title, vars: vs, filter: { ...pickd, used, facets } })}{more}</Layout>);
  if (isSample(x)) { const m = sampleRows(x.th.id, x.store.currency), ls = m.list.filter((p) => (!cat || p.cat_slug === cat) && (!q || p.name_ar.includes(q) || p.name_en.toLowerCase().includes(q.toLowerCase()) || p.sku === q)); if (sort !== "new") ls.sort((a, b) => (sort === "low" ? 1 : -1) * (a.price - b.price)); return show(ls, m.vars, []); }
  const order = ({ new: "p.created_at desc, p.id", low: "min(v.price), p.id", high: "min(v.price) desc, p.id", best: "(select coalesce(sum(i.qty), 0) from order_items i join variants w on w.id = i.variant_id where w.product_id = p.id) desc, p.id" } as Record<string, string>)[sort] ?? "p.created_at desc, p.id", page = Math.min(500, Math.max(1, Math.trunc(Number(c.req.query("page"))) || 1));
  // Each choice narrows the list in the database. An option counts when one and the same piece has it.
  const FREE = "exists (select 1 from stock_levels sl join locations lo on lo.id = sl.location_id and lo.is_default where sl.variant_id = f.id and sl.on_hand > sl.reserved)";
  const got = await list(db, `and ($1 = '' or c.slug = $1) and ($2 = '' or p.name_ar ilike $3 or p.name_en ilike $3 or v.sku = $2) and exists (select 1 from variants f where f.product_id = p.id and f.active and ($4::bigint is null or f.price >= $4) and ($5::bigint is null or f.price <= $5) and (not $6 or ${FREE}) and (not $7 or f.compare_at > f.price)
      and (cardinality($8::text[]) = 0 or f.title = any($8) or ((f.o1 = any($8) or not exists (select 1 from variants g where g.product_id = p.id and g.o1 = any($8))) and (f.o2 = any($8) or not exists (select 1 from variants g where g.product_id = p.id and g.o2 = any($8))) and (f.o1 = any($8) or f.o2 = any($8)))))`,
    [cat, q, `%${q.replace(/[%_\\]/g, "\\$&")}%`, pickd.min, pickd.max, pickd.stock, pickd.sale, pickd.opts], order, `${PER + 1} offset ${(page - 1) * PER}`);
  const ls = got.slice(0, PER), seen = await db.all(`select p.option_name n1, p.option2_name n2, v.title, v.o1, v.o2 from variants v join products p on p.id = v.product_id left join categories c on c.id = p.category_id where p.status = 'active' and v.active and v.title <> '' and ($1 = '' or c.slug = $1) order by p.created_at, v.sort limit 3000`, [cat]), groups = new Map<string, Set<string>>();
  const put = (n: string, v: string) => { if (v) groups.set(n || t("الخيار", "Option"), (groups.get(n || t("الخيار", "Option")) ?? new Set()).add(v)); };
  for (const v of seen) if (v.o2) { put(v.n1, v.o1); put(v.n2, v.o2); } else put(v.n1, v.title);
  const facets = [...groups].map(([name, v]) => ({ name, values: [...v].slice(0, 24) })).filter((g) => g.values.length > 1).slice(0, 4);
  const to2 = (n: number) => { const u = new URLSearchParams(new URL(c.req.url).searchParams); n > 1 ? u.set("page", String(n)) : u.delete("page"); return `${x.base}/shop${u.size ? "?" + u : ""}`; };
  return show(ls, await options(db, ls), facets, (page > 1 || got.length > PER) && <nav class="morepages" aria-label={t("الصفحات", "Pages")}>{page > 1 && <a class="btn ghost" href={to2(page - 1)}>{t("اللي قبل", "Previous")}</a>}{got.length > PER && <a class="btn" href={to2(page + 1)}>{t("كمان منتجات", "More products")}</a>}</nav>);
}));

store.get("/p/:p", (c) => tenant(c, async (db) => {
  const x = await ctx(c, db), slug = c.req.param("p");
  if (isSample(x)) {
    const m = sampleRows(x.th.id, x.store.currency), p = m.list.find((a) => a.slug === slug); if (!p) throw notFound();
    const vs = m.vars.get(p.id)!; return c.html(<Layout x={x} title={pick(x.lang, p, "name")} noindex page="product">{skin(x).product(x, { p, vs, first: vs[0], any: true, reviews: [], offers: [], more: [...m.list.filter((a) => a !== p && a.category_id === p.category_id), ...m.list.filter((a) => a !== p && a.category_id !== p.category_id)].slice(0, 8), zone: null })}</Layout>);
  }
  const p = await db.one("select p.*, c.name_ar cat_ar, c.name_en cat_en, c.slug cat_slug from products p left join categories c on c.tenant_id = p.tenant_id and c.id = p.category_id where p.slug = $1 and p.status = 'active'", [slug]);
  if (!p) throw notFound();
  const vs = (await options(db, [p])).get(p.id) ?? []; if (!vs.length) throw notFound();
  const more = await list(db, "and p.id <> $1", [p.id], `(p.category_id = '${/^[0-9a-f-]{36}$/.test(p.category_id ?? "") ? p.category_id : p.id}') desc nulls last, p.featured desc, p.created_at`, 8);
  const zone = (await db.one("select * from shipping_zones where active order by sort limit 1")) ?? null, first = vs.find((v) => v.free > 0) ?? vs[0], name = pick(x.lang, p, "name"), any = vs.some((v) => v.free > 0);
  Object.assign(p, { price: Math.min(...vs.map((v) => v.price)), max_price: Math.max(...vs.map((v) => v.price)), compare_at: first.compare_at, variants: vs.length, sku: first.sku, free: vs.reduce((s, v) => s + v.free, 0), first_variant: vs[0].id });
  if (!x.preview) hit(c.get("store").id, "product");
  const reviews = await reviewsOf(db, p.id), offers = offersFor(await running(db), p.category_id).map((o) => pick(x.lang, o, "name")), votes = (await db.one("select count(*)::int n, round(avg(stars), 1)::float8 a from reviews where product_id = $1 and state = 'shown'", [p.id]))!; Object.assign(p, { stars: votes.a, votes: votes.n });
  const d = decimals(x.store.currency), url = `${c.req.header("host") ?? ""}${x.base}/p/${p.slug}`;
  return c.html(<Layout x={x} title={name} desc={pick(x.lang, p, "body")} page="product" noindex={x.preview} json={{ "@context": "https://schema.org", "@type": "Product", name, description: pick(x.lang, p, "body").slice(0, 500), sku: first.sku, ...(p.image && /^[0-9a-f-]{36}$/.test(p.image) ? { image: `https://${c.req.header("host")}${imageUrl(p.image, x.base)}` } : {}), ...(p.votes ? { aggregateRating: { "@type": "AggregateRating", ratingValue: p.stars, reviewCount: p.votes }, review: reviews.slice(0, 10).map((r) => ({ "@type": "Review", author: { "@type": "Person", name: r.name }, datePublished: new Date(r.created_at).toISOString().slice(0, 10), reviewRating: { "@type": "Rating", ratingValue: r.stars }, ...(r.body ? { reviewBody: r.body } : {}) })) } : {}), offers: vs.map((v) => ({ "@type": "Offer", price: (v.price / 10 ** d).toFixed(d), priceCurrency: x.store.currency, availability: `https://schema.org/${v.free > 0 ? "InStock" : "OutOfStock"}`, url: `https://${url}` })) }}>{skin(x).product(x, { p, vs, first, any, more, zone, reviews, offers })}<Reviews x={x} p={p} l={reviews} /></Layout>);
}));

// ── cart ──
store.post("/cart", async (c) => {
  const f = await form(c), q = int(f.qty || "1", 1, 99); let v: string | undefined = f.variant;
  // Without scripts a page with two options sends the two choices; the matching piece is found here.
  if (!v && /^[0-9a-f-]{36}$/.test(f.product ?? "") && f.o1 && f.o2) { v = (await tenant(c, (db) => db.one("select id from variants where product_id = $1 and o1 = $2 and o2 = $3 and active", [f.product, f.o1.slice(0, 60), f.o2.slice(0, 60)])))?.id; if (!v) throw new UserError("هذا اللون مش موجود بهالمقاس.", "This pair is not available."); }
  if (!/^[0-9a-f-]{36}$/.test(v ?? "")) throw new UserError("اختر الخيار المناسب.", "Choose an option.");
  if (v!.startsWith("00000000-0000-4000-8000-")) throw new UserError("هاي معاينة بمنتجات مثال. البيع بيشتغل على منتجاتك.", "This is a preview with sample products. Selling works on your own.");
  const cart = readCart(c), at = cart.find((l) => l.v === v);
  const want = (at?.q ?? 0) + q;
  await tenant(c, async (db) => {
    const s = await db.one("select coalesce(s.on_hand - s.reserved, 0) free from variants v left join (stock_levels s join locations l on l.id = s.location_id and l.is_default) on s.variant_id = v.id where v.id = $1 and v.active", [v]);
    if (!s || s.free < want) throw new UserError(s?.free > 0 ? `المتوفر ${s!.free} فقط.` : "نفد من المخزون.", s?.free > 0 ? `Only ${s!.free} available.` : "Out of stock.", 409);
    hit(c.get("store").id, "cart");
  });
  if (at) at.q = want; else cart.push({ v, q });
  writeCart(c, cart);
  if (f.now || c.req.header("x-stay") !== "1") return done(c, c.get("base") + (f.now ? "/checkout" : "/cart"));
  return c.json(await tenant(c, (db) => cartState(c, db, cart)));
});
/** Sets one line to an exact quantity, for templates where people fill the basket without leaving the page. */
store.post("/cart/set", async (c) => {
  const f = await form(c), v = f.variant ?? "", q = int(f.qty || "0", 0, 999); if (!/^[0-9a-f-]{36}$/.test(v)) throw notFound();
  const cart = readCart(c).filter((l) => l.v !== v || q > 0), at = cart.find((l) => l.v === v);
  return c.json(await tenant(c, async (db) => {
    const s = await db.one("select coalesce(s.on_hand - s.reserved, 0)::int free from variants v left join (stock_levels s join locations l on l.id = s.location_id and l.is_default) on s.variant_id = v.id where v.id = $1 and v.active", [v]);
    const can = Math.max(0, Math.min(q, s?.free ?? 0)); if (at) at.q = can; else if (can) cart.push({ v, q: can });
    const keep = cart.filter((l) => l.q > 0); writeCart(c, keep);
    return { ...(await cartState(c, db, keep)), short: can < q ? can : undefined };
  }));
});
store.get("/cart/state", async (c) => { c.header("Cache-Control", "no-store"); return c.json(await tenant(c, (db) => cartState(c, db, readCart(c)))); });
/** What people here bought in the same order, then others from the same section. Only what is in stock. A piece with one choice goes in with one tap; the others open their page. */
const goesWith = (db: Db, ls: Row[], n: number) => (ls.length ? db.all(`select p.slug, p.name_ar, p.name_en, p.image, v.id variant, v.price, (select count(*)::int from variants o where o.product_id = p.id and o.active) = 1 one from products p join variants v on v.product_id = p.id and v.active join stock_levels s on s.variant_id = v.id join locations l on l.id = s.location_id and l.is_default
  where p.status = 'active' and s.on_hand > s.reserved and v.id = (select o.id from variants o where o.product_id = p.id and o.active order by o.sort, o.id limit 1) and not (v.id = any($1::uuid[])) and p.slug <> all($2::text[])
  order by (select count(*) from order_items a join order_items b on b.order_id = a.order_id where a.variant_id = any($1::uuid[]) and b.variant_id = v.id) desc, (p.category_id = any($3::uuid[])) desc nulls last, p.featured desc, p.created_at, p.id limit $4`, [ls.map((l) => l.id), ls.map((l) => l.slug), ls.map((l) => l.category_id).filter(Boolean), n]) : Promise.resolve([] as Row[]));
const piece = (l: Row): Piece => ({ unit: l.unit, qty: l.qty, total: l.total, category_id: l.category_id });
/** "One more piece and the offer is yours." Says only what is true for this basket right now. */
const nearText = (n: NonNullable<ReturnType<typeof nearly>>, lang: "ar" | "en", cur: string) => { const what = pick(lang, n.offer, "name"); return n.pieces ? (lang === "ar" ? `ضيف ${n.pieces === 1 ? "قطعة" : n.pieces === 2 ? "قطعتين" : `${n.pieces} قطع`} كمان وبتاخد العرض: ${what}` : `Add ${n.pieces} more to get: ${what}`) : lang === "ar" ? `باقي ${money(n.money, cur, lang)} وبتاخد العرض: ${what}` : `${money(n.money, cur, lang)} more to get: ${what}`; };
/** The basket as the page shows it. Amounts are ready to print; the browser never works out a price. */
async function cartState(c: C, db: Db, cart: Line[]) {
  const cur = c.get("store").currency, lang = c.get("lang"), ls = await cartLines(c, db, cart), sum = ls.reduce((s, l) => s + l.total, 0), z = await db.one("select min(free_over) free_over from shipping_zones where active and free_over is not null");
  const run = await running(db), basket = ls.map(piece), d = bestDeal(basket, run, null, null), near = nearly(basket, run);
  const more = await goesWith(db, ls, 3);
  return { more: more.map((p) => ({ v: p.one ? p.variant : "", slug: p.slug, name: pick(lang, p, "name"), price: money(p.price, cur, lang), img: imageUrl(p.image, c.get("base"), 480) })), deal: d.offer ? { name: pick(lang, d.offer, "name"), off: d.off ? money(d.off, cur, lang) : "", after: money(sum - d.off, cur, lang) } : null, near: near && nearText(near, lang, cur), count: ls.reduce((s, l) => s + l.qty, 0), sum: money(sum, cur, lang), free: z?.free_over ? { left: sum >= z.free_over ? "" : money(z.free_over - sum, cur, lang), part: Math.min(100, Math.round((sum / z.free_over) * 100)) } : null, lines: ls.map((l) => ({ v: l.id, name: pick(lang, l, "name") + (l.title ? ` (${word(lang, l.title)})` : ""), qty: l.qty, unit: money(l.unit, cur, lang), total: money(l.total, cur, lang), img: imageUrl(l.image, c.get("base"), 480) })) };
}
store.post("/cart/update", async (c) => {
  const f = await form(c);
  writeCart(c, readCart(c).map((l) => ({ ...l, q: f.remove === l.v ? 0 : f[`q_${l.v}`] ? int(f[`q_${l.v}`], 0, 99) : l.q })).filter((l) => l.q > 0));
  return done(c, c.get("base") + "/cart");
});
async function cartLines(c: C, db: Db, cart = readCart(c)) {
  if (!cart.length) return [];
  const vs = await db.all(`select v.id, v.price, v.title, p.name_ar, p.name_en, p.image, p.slug, p.breaks, p.category_id, p.cut, p.tint, coalesce(s.on_hand - s.reserved, 0)::int free from variants v join products p on p.id = v.product_id
     left join (stock_levels s join locations l on l.id = s.location_id and l.is_default) on s.variant_id = v.id where v.id = any($1::uuid[]) and v.active and p.status = 'active'`, [cart.map((l) => l.v)]);
  return cart.flatMap((l) => { const v = vs.find((a) => a.id === l.v); if (!v) return []; const unit = unitPrice(v.price, v.breaks, l.q); return [{ ...v, qty: l.q, unit, total: unit * l.q } as Row]; });
}
store.get("/cart", (c) => tenant(c, async (db) => {
  const x = await ctx(c, db), { t } = x, ls = await cartLines(c, db), sum = ls.reduce((s, l) => s + l.total, 0), bad = ls.some((l) => l.free < l.qty), run = await running(db), basket = ls.map(piece), deal = bestDeal(basket, run, null, null), near = nearly(basket, run);
  return c.html(<Layout x={x} title={t("السلة", "Cart")} noindex page="cart"><section class="wrap narrow"><h1>{t("السلة", "Cart")}</h1>
    {!ls.length ? <div class="empty"><p>{t("سلتك فارغة.", "Your cart is empty.")}</p><a class="btn" href={`${x.base}/shop`}>{t("شوف المنتجات", "See products")}</a></div> : <form method="post" action={`${x.base}/cart/update`} class="cartlist" data-auto>
      {ls.map((l) => <div class="line"><Img x={x} src={l.image} sizes="96px" /><div><a href={`${x.base}/p/${encodeURIComponent(l.slug)}`}>{pick(x.lang, l, "name")}</a>{l.title && <small>{word(x.lang, l.title)}</small>}{l.free < l.qty && <small class="bad">{l.free > 0 ? t(`المتوفر ${l.free} فقط`, `Only ${l.free} available`) : t("نفد من المخزون", "Out of stock")}</small>}</div>
        <input type="number" name={`q_${l.id}`} value={l.qty} min="0" max="99" inputmode="numeric" aria-label={t("الكمية", "Quantity")} /><b>{cash(x, l.total)}</b><button name="remove" value={l.id} class="x" aria-label={t("احذف", "Remove")}>×</button></div>)}
      <noscript><button class="btn ghost">{t("حدّث السلة", "Update cart")}</button></noscript>
      <p class="sum"><span>{t("المجموع قبل التوصيل", "Subtotal before delivery")}</span><b>{cash(x, sum)}</b></p>{deal.offer && deal.off > 0 && <p class="sum won"><span>{pick(x.lang, deal.offer, "name")}</span><b>-{cash(x, deal.off)}</b></p>}{deal.offer && deal.off > 0 && <p class="sum"><span>{t("بيصير", "Now")}</span><b>{cash(x, sum - deal.off)}</b></p>}{deal.offer && deal.ship && <p class="sum won"><span>{pick(x.lang, deal.offer, "name")}</span><b>{t("توصيل مجاني", "Free delivery")}</b></p>}{near && <p class="near">{nearText(near, x.lang, x.store.currency)}</p>}</form>}
    {ls.length > 0 && (bad ? <p class="bad">{t("عدّل الكميات عشان تكمل.", "Fix the quantities to continue.")}</p> : <a class="btn wide" href={`${x.base}/checkout`}>{t("كمّل الطلب", "Continue to order")}</a>)}</section></Layout>);
}));

const zonesOf = (db: Db) => db.all("select * from shipping_zones where active order by sort, name_ar");
store.get("/checkout", (c) => tenant(c, async (db) => {
  const x = await ctx(c, db), { t } = x, ls = await cartLines(c, db); if (!ls.length) return c.redirect(`${x.base}/cart`);
  const zones = await zonesOf(db), sum = ls.reduce((s, l) => s + l.total, 0), card = await canPay(db);
  hit(c.get("store").id, "checkout");
  const code = (c.req.query("code") ?? "").toUpperCase().slice(0, 20); let codeMsg = "", good: Row | null = null;
  if (code) {
    await limit(`code:${ip(c)}`, 20, 600);
    const d = await findCode(db, code);
    if (!d) codeMsg = t("الكود غير صالح أو منتهي.", "This code is not valid or has ended."); else if (sum < d.min_subtotal) codeMsg = t(`الكود للطلبات فوق ${cash(x, d.min_subtotal)}.`, `This code needs an order above ${cash(x, d.min_subtotal)}.`); else good = d;
  }
  const run = await running(db), basket = ls.map(piece), deal = bestDeal(basket, run, good, zones[0] ?? null), near = nearly(basket, run), off = deal.off, fee = deal.shipping, tot = totals({ subtotal: sum, discount: off, shipping: fee, tax_bp: x.set.tax_bp, tax_inclusive: x.set.tax_inclusive });
  if (deal.kept) codeMsg = t("العرض اللي على سلتك بيوفّرلك أكثر من الكود، فاستعملناه. الكود بيضل إلك.", "The offer on your basket saves you more than the code, so we used it. The code stays yours.");
  return c.html(<Layout x={x} title={t("إتمام الطلب", "Checkout")} noindex bare page="flow"><section class="wrap checkout"><div class="left"><h1>{t("بيانات التوصيل", "Delivery details")}</h1>
    <form method="post" action={`${x.base}/checkout`} data-ajax id="order" data-keep><OrderFields x={x} zones={zones} keep />
      <PayWays x={x} card={card} />
      <label>{t("ملاحظة (اختياري)", "Note (optional)")}<input name="note" maxlength={300} /></label>
      <label class="tick"><input type="checkbox" name="marketing" value="1" /><span>{t("ابعتولي العروض الجديدة (اختياري)", "Send me new offers (optional)")}</span></label>
      {good && <input type="hidden" name="code" value={code} />}<p class="err" role="alert" hidden></p>
      <button class="btn wide">{t("أكّد الطلب", "Place order")} <span data-total>{cash(x, tot.total)}</span></button><p class="fine">{card ? t("إذا اخترت البطاقة، بتكتبها بصفحة شركة الدفع نفسها. المتجر ما بيشوف رقمها.", "If you pay by card, you type it on the payment company's own page. The shop never sees the number.") : t("ما بنطلب أي معلومات بطاقة. بنستخدم بياناتك للتوصيل فقط.", "We never ask for card details. Your details are used only for delivery.")}</p></form></div>
    <aside class="summary" data-sub={sum - off} data-shipfree={deal.ship ? "1" : undefined} data-bp={x.set.tax_inclusive ? 0 : x.set.tax_bp} data-dec={decimals(x.store.currency)} data-cur={cash(x, 0).replace("0", "{}")}><details open data-fold><summary><h2>{t("طلبك", "Your order")}</h2><b data-total>{cash(x, tot.total)}</b></summary>{ls.map((l) => <p class="mini"><Img x={x} src={l.image} sizes="96px" /><span>{pick(x.lang, l, "name")}{l.title && ` (${word(x.lang, l.title)})`}<small> × {l.qty}</small></span><b>{cash(x, l.total)}</b></p>)}
      <form class="code"><input name="code" value={code} placeholder={t("كود الخصم", "Discount code")} aria-label={t("كود الخصم", "Discount code")} dir="ltr" /><button class="btn ghost">{t("طبّق", "Apply")}</button></form>{codeMsg && <p class="bad" role="alert">{codeMsg}</p>}
      <dl><dt>{t("المنتجات", "Products")}</dt><dd>{cash(x, sum)}</dd>{off > 0 && <><dt>{deal.offer ? pick(x.lang, deal.offer, "name") : t("الخصم", "Discount")}</dt><dd>-{cash(x, off)}</dd></>}<dt>{t("التوصيل", "Delivery")}</dt><dd data-ship>{fee ? cash(x, fee) : t("مجاني", "Free")}</dd>{!x.set.tax_inclusive && x.set.tax_bp > 0 && <><dt>{x.set.tax_name}</dt><dd data-tax>{cash(x, tot.tax)}</dd></>}<dt class="t">{t("المطلوب", "Total")}</dt><dd class="t" data-total>{cash(x, tot.total)}</dd></dl>{near && <p class="near">{nearText(near, x.lang, x.store.currency)} <a href={`${x.base}/shop`}>{t("شوف المنتجات", "See products")}</a></p>}</details></aside></section></Layout>);
}));
const payWay = async (db: Db, f: Record<string, string>, x: Ctx) => (f.payment === "transfer" && x.set.transfer_note ? "transfer" : f.payment === "card" && (await canPay(db)) ? "card" : "cod") as "transfer" | "card" | "cod";
/** The order is saved. A card buyer goes on to the payment page; if that page can't open, the order still waits on its own page with a button to try again. */
async function finish(c: C, o: { id: string; token: string }, card: boolean) {
  const s = c.get("store"), here = `${c.get("base")}/order/${o.token}`;
  if (card) { const url = await openPayment(s, o.token).catch((e) => { if (!(e instanceof UserError)) console.error(JSON.stringify({ at: new Date().toISOString(), error: `payment page: ${e.message}` })); return ""; }); if (url) return done(c, url); }
  else await after(s.id, o.id, "new");
  return done(c, here);
}
async function buyer(c: C, f: Record<string, string>) {
  if (f.website) throw new UserError("تعذّر إرسال الطلب.", "We couldn't send the order.");
  const id = c.get("store").id;
  await limit(`order:${id}:${ip(c)}`, 40, 3600); // many buyers share one mobile network address
  const phone = parsePhone(required(f, "phone", "رقم الهاتف", "your phone number", 30), c.get("store").country);
  await limit(`order:${id}:${phone}`, 6, 3600);
  return { name: required(f, "name", "اسمك", "your name", 120), phone, address: required(f, "address", "عنوانك", "your address", 300), zone: /^[0-9a-f-]{36}$/.test(f.zone ?? "") ? f.zone : null, note: str(f, "note", 300), marketing: f.marketing === "1" };
}
/** The number is typed but the order is not sent yet. The form says so in plain words under the phone field. */
store.post("/checkout/keep", async (c) => {
  const f = await form(c); await limit(`keep:${ip(c)}`, 60, 3600); let phone: string; try { phone = parsePhone(f.phone ?? "", c.get("store").country); } catch { return c.json({ ok: false }); }
  const cart = readCart(c); if (!cart.length) return c.json({ ok: false });
  await tenant(c, async (db) => { const ls = await cartLines(c, db, cart); if (ls.length) await keepBasket(db, { phone, name: str(f, "name", 120), lines: ls.map((l) => ({ v: l.id, q: l.qty })), total: ls.reduce((s, l) => s + l.total, 0) }); });
  return c.json({ ok: true });
});
/** The link in the shop's message: puts the same pieces back in the basket. It shows nothing about the person. */
store.get("/back/:token", async (c) => {
  await limit(`back:${ip(c)}`, 60, 3600); c.header("Referrer-Policy", "no-referrer");
  const l = await tenant(c, (db) => openBasket(db, c.req.param("token"))); if (l) writeCart(c, l.filter((x) => /^[0-9a-f-]{36}$/.test(x.v) && x.q > 0 && x.q < 1000).slice(0, 40));
  return c.redirect(`${c.get("base")}/cart`);
});
/** After any online order: where it came from, and the basket it finishes. */
async function placed(c: C, db: Db, o: { id: string }, phone: string) {
  const u = new URL(c.req.url), b = c.get("base"); await noteSource(db, o.id, cameFrom(c), { ip: ip(c), ua: c.req.header("user-agent") ?? "", url: `https://${c.req.header("host") ?? u.host}${b}/` }); await closeBasket(db, phone, o.id);
}
store.post("/checkout", async (c) => {
  const f = await form(c), b = await buyer(c, f);
  const o = await tenant(c, async (db) => {
    const x = await ctx(c, db), ls = await cartLines(c, db), z = b.zone ? await db.one("select name_ar from shipping_zones where id = $1", [b.zone]) : null;
    const o = await placeOrder(db, { ...b, city: z?.name_ar, channel: "store", payment: await payWay(db, f, x), code: str(f, "code", 20) || undefined, items: ls.map((l) => ({ variant_id: l.id, qty: l.qty })) });
    await placed(c, db, o, b.phone); return o;
  });
  writeCart(c, []);
  return finish(c, o, f.payment === "card");
});

store.get("/order/:token", (c) => tenant(c, async (db) => {
  const x = await ctx(c, db), { t } = x, o = await db.one("select * from orders where token = $1", [c.req.param("token")]); if (!o) throw notFound();
  c.header("Cache-Control", "no-store"); c.header("Referrer-Policy", "no-referrer");
  const items = await db.all("select i.*, p.image, p.cut, p.tint, p.name_en pname, p.name_ar parname, p.id pid, v.title from order_items i left join variants v on v.id = i.variant_id left join products p on p.id = v.product_id where i.order_id = $1 order by i.id", [o.id]), steps = ["new", "confirmed", "shipped", "delivered"], at = steps.indexOf(o.status);
  const lastPay = o.payment === "card" ? await db.one("select state from payments where order_id = $1 order by created_at desc limit 1", [o.id]) : null;
  const f = o.funnel_id && o.payment !== "card" && o.status === "new" && Date.now() - o.created_at.getTime() < 30 * 60_000 && !items.some((i) => i.kind === "upsell") ? await db.one(`select f.upsell_price, v.price, p.name_ar, p.name_en, p.image from funnels f join variants v on v.id = f.upsell_variant join products p on p.id = v.product_id join stock_levels s on s.variant_id = v.id where f.id = $1 and p.status = 'active' and s.on_hand > s.reserved limit 1`, [o.funnel_id]) : null;
  const S = (statusName as any)[o.status], won = o.status === "delivered" ? await db.one("select e.amount, k.code from credits e left join credits k on k.order_id = e.order_id and k.kind = 'taken' where e.order_id = $1 and e.kind = 'earned'", [o.id]) : null;
  const said = o.status === "delivered" ? await db.all("select product_id, stars from reviews where order_id = $1", [o.id]) : [], ask = o.status !== "delivered" ? [] : [...new Map(items.filter((i) => i.pid && i.back < i.qty && !said.some((r) => r.product_id === i.pid)).map((i) => [i.pid, i])).values()].slice(0, 8);
  const courier = o.courier_id && ["shipped", "delivered"].includes(o.status) ? await db.one("select name, phone, track from couriers where id = $1", [o.courier_id]) : null;
  return c.html(<Layout x={x} title={t(`طلب ${o.number}`, `Order ${o.number}`)} noindex bare page="flow"><section class="wrap narrow order"><h1>{o.status === "new" && o.payment === "card" && !o.paid_at ? t("باقي الدفع", "One step left: payment") : o.status === "new" ? t("وصلنا طلبك، شكرًا إلك", "We got your order, thank you") : S[x.lang === "ar" ? 0 : 1]}</h1>
    <p>{t(`رقم الطلب ${o.number}. احفظ هذه الصفحة عشان تتابع طلبك.`, `Order number ${o.number}. Keep this page to follow your order.`)}</p>
    {o.payment === "card" && o.status === "new" && (o.paid_at ? <p class="paid">{t("وصل الدفع بالبطاقة. ما في شي تدفعه عند الاستلام.", "Your card payment arrived. Nothing to pay on delivery.")}</p> : <div class="pay"><p>{lastPay?.state === "failed" ? t("البطاقة ما مشت، وما انسحب منك شي. جرّب مرة ثانية أو ادفع عند الاستلام.", "The card did not go through and nothing was taken. Try again, or pay on delivery.") : t("طلبك محجوز ساعة. ادفع بالبطاقة، أو غيّرها لدفع عند الاستلام.", "Your order is held for an hour. Pay by card, or change to cash on delivery.")}</p><form method="post" action={`${x.base}/order/${o.token}/pay`} data-ajax><button class="btn">{t("ادفع", "Pay")} {cash(x, o.total)}</button><p class="err" role="alert" hidden></p></form><form method="post" action={`${x.base}/order/${o.token}/door`} data-ajax><button class="btn ghost">{t("بدفع عند الاستلام", "Pay on delivery instead")}</button><p class="err" role="alert" hidden></p></form></div>)}
    {f && <form method="post" action={`${x.base}/order/${o.token}/add`} class="upsell" data-ajax><Img x={x} src={f.image} sizes="96px" /><div><strong>{t("ضيفها على نفس التوصيلة؟", "Add this to the same delivery?")}</strong><span>{pick(x.lang, f, "name")}</span><p class="price"><b>{cash(x, f.upsell_price)}</b>{f.price > f.upsell_price && <s>{cash(x, f.price)}</s>}</p><button class="btn">{t("ضيفها لطلبي", "Add to my order")}</button><p class="err" role="alert" hidden></p></div></form>}
    {at >= 0 && <ol class="steps">{steps.map((s, i) => <li class={i <= at ? "on" : ""} aria-current={i === at ? "step" : undefined}>{(statusName as any)[s][x.lang === "ar" ? 0 : 1]}</li>)}</ol>}
    {courier && o.status === "shipped" && <div class="pay way"><strong>{t(`طلبك مع ${courier.name}`, `Your order is with ${courier.name}`)}</strong>{o.waybill && <p>{t("رقم الشحنة", "Tracking number")} <b><bdi dir="ltr">{o.waybill}</bdi></b></p>}{courier.track && o.waybill && <a class="btn ghost" href={courier.track.replace("{}", encodeURIComponent(o.waybill))} rel="noopener noreferrer" target="_blank">{t("تابع الشحنة", "Track it")}</a>}{courier.phone && <p><a href={`tel:${courier.phone}`}><bdi dir="ltr">{courier.phone}</bdi></a></p>}</div>}
    {ask.length > 0 && <section class="asks" id="review"><h2>{t("كيف طلع؟", "How was it?")}</h2><p>{t("رأيك بيساعد اللي بعدك يختار. بيظهر اسمك الأول وأول حرف من الثاني.", "Your words help the next buyer choose. We show your first name and one letter of your last name.")}</p>{ask.map((i) => <form method="post" action={`${x.base}/order/${o.token}/review`} data-ajax class="ask1"><input type="hidden" name="product" value={i.pid} /><Img x={x} src={i.image} sizes="72px" /><fieldset class="stars5"><legend>{(x.lang === "en" && i.pname) || i.parname}</legend>{[5, 4, 3, 2, 1].map((n) => <><input type="radio" name="stars" id={`s${i.pid}${n}`} value={n} required /><label for={`s${i.pid}${n}`} title={t(`${n} من 5`, `${n} of 5`)}><span class="skip">{t(`${n} من 5`, `${n} of 5`)}</span>{STAR}</label></>)}</fieldset><textarea name="body" rows={2} maxlength={1000} placeholder={t("شو عجبك، وشو كان ممكن يكون أحسن؟ (اختياري)", "What did you like, and what could be better? (optional)")} aria-label={t("رأيك", "Your review")}></textarea><button class="btn">{t("ابعت رأيي", "Send my review")}</button><p class="err" role="alert" hidden></p></form>)}</section>}
    {said.length > 0 && !ask.length && <p class="paid">{t("وصلنا رأيك، شكرًا إلك.", "We got your review, thank you.")}</p>}
    {o.payment === "transfer" && !o.paid_at && <div class="pay"><strong>{t("بيانات التحويل", "Transfer details")}</strong><Paras text={x.set.transfer_note} /></div>}
    <div class="receipt">{items.map((i) => <p class="got"><Img x={x} src={i.image} sizes="72px" /><span>{x.lang === "en" && i.pname ? `${i.pname}${i.title ? ` (${word("en", i.title)})` : ""}` : i.name} × {i.qty}</span><b>{cash(x, i.total)}</b></p>)}{o.discount > 0 && <p><span>{o.offer_name || t("الخصم", "Discount")}</span><b>-{cash(x, o.discount)}</b></p>}<p><span>{t("التوصيل", "Delivery")}</span><b>{o.shipping ? cash(x, o.shipping) : t("مجاني", "Free")}</b></p>{o.tax > 0 && <p><span>{x.set.tax_name}{o.tax_inclusive && t(" (ضمن السعر)", " (included)")}</span><b>{cash(x, o.tax)}</b></p>}<p class="t"><span>{o.payment === "cod" && at < 3 ? t("ادفع عند الاستلام", "Pay on delivery") : t("المجموع", "Total")}</span><b>{cash(x, o.total)}</b></p>{o.returned > 0 && <p><span>{t("رجعلك عن القطع المرتجعة", "Returned to you for the pieces you sent back")}</span><b>{cash(x, o.returned)}</b></p>}</div>
    {won && <div class="credit"><strong>{t(`إلك ${cash(x, won.amount)} لطلبك الجاي`, `You have ${cash(x, won.amount)} for your next order`)}</strong>{won.code ? <p>{t("اكتب هذا الكود وإنت بتطلب. بيشتغل مرة وحدة.", "Enter this code when you order. It works once.")} <b><bdi dir="ltr">{won.code}</bdi></b></p> : <form method="post" action={`${x.base}/order/${o.token}/credit`} data-ajax><button class="btn">{t("اعطيني الكود", "Give me the code")}</button><p class="err" role="alert" hidden></p></form>}</div>}
    <p class="fine">{fmtDate(o.created_at, x.lang, true)}</p>{x.set.phone && <p>{t("لتعديل الطلب اتصل على", "To change the order, call")} <a href={`tel:${x.set.phone}`}><bdi dir="ltr">{x.set.phone}</bdi></a></p>}</section></Layout>);
}));
store.post("/order/:token/credit", async (c) => {
  await tenant(c, async (db) => { const o = await db.one("select id, customer_id from orders where token = $1 and status = 'delivered'", [c.req.param("token")]); if (!o?.customer_id) throw notFound(); return takeAsCode(db, o.customer_id, o.id); });
  return done(c, `${c.get("base")}/order/${c.req.param("token")}`);
});
store.post("/order/:token/review", async (c) => {
  const f = await form(c), k = c.req.param("token")!; await limit(`review:${ip(c)}`, 30, 3600);
  await tenant(c, (db) => addReview(db, k, /^[0-9a-f-]{36}$/.test(f.product ?? "") ? f.product : "00000000-0000-0000-0000-000000000000", { stars: int(f.stars, 1, 5), body: str(f, "body", 1000) }));
  return done(c, `${c.get("base")}/order/${k}`);
});
store.post("/wait", async (c) => {
  const f = await form(c); await limit(`wait:${ip(c)}`, 20, 3600); const phone = parsePhone(required(f, "phone", "رقم الهاتف", "your phone number", 30), c.get("store").country);
  await tenant(c, async (db) => { let v = f.variant; if (!v && f.o1 && f.o2 && /^[0-9a-f-]{36}$/.test(f.product ?? "")) v = (await db.one("select id from variants where product_id = $1 and o1 = $2 and o2 = $3 and active", [f.product, f.o1.slice(0, 60), f.o2.slice(0, 60)]))?.id; if (!/^[0-9a-f-]{36}$/.test(v ?? "")) throw new UserError("اختر الخيار المناسب.", "Choose an option."); await waitFor(db, v!, phone); });
  return c.req.header("x-fetch") === "1" ? c.json({ said: c.get("t")("تمام. بنبعتلك رسالة وحدة أول ما يرجع.", "Done. We send you one message when it is back.") }) : done(c, `${c.get("base")}/shop`);
});
store.post("/order/:token/add", async (c) => { await tenant(c, (db) => addUpsell(db, c.req.param("token")!)); return done(c, `${c.get("base")}/order/${c.req.param("token")}`); });

mountSales(store, { tenant, ctx, buyer, zonesOf, payWay, finish, placed });
mountPay(store, { tenant, ctx });

const INFO: Record<string, { title: [string, string] }> = { delivery: { title: ["التوصيل والإرجاع", "Delivery and returns"] }, privacy: { title: ["الخصوصية", "Privacy"] } };
store.get("/page/:page", (c) => tenant(c, async (db) => {
  const x = await ctx(c, db), { t } = x, p = INFO[c.req.param("page")!]; if (!p) throw notFound();
  const zones = await zonesOf(db), ads = !!(await db.one("select 1 from integrations where live and kind in ('meta','tiktok','snap')"));
  return c.html(<Layout x={x} title={t(...p.title)} page="text"><section class="wrap narrow text"><h1>{t(...p.title)}</h1>{c.req.param("page") === "delivery" ? <><table><tbody>{zones.map((z) => <tr><th scope="row">{pick(x.lang, z, "name")}</th><td>{z.fee ? cash(x, z.fee) : t("مجاني", "Free")}</td><td>{z.days && t(`${z.days} أيام`, `${z.days} days`)}</td></tr>)}</tbody></table><p>{t("افحص طلبك قبل الدفع. إذا كان فيه خطأ أو تلف، تواصل معنا وبنرتّب الإرجاع أو التبديل.", "Check your order before you pay. If something is wrong or damaged, contact us and we will arrange a return or exchange.")}</p></> : <><p>{t("بنجمع اسمك ورقمك وعنوانك عشان نوصّل طلبك ونرد عليك. ما بنبيع بياناتك.", "We collect your name, phone and address to deliver your order and answer you. We do not sell your data.")}</p><p>{t("الموقع بيستخدم ملفات للسلة واللغة، وملف بيتذكّر من أي رابط أو إعلان وصلت، لمدة 30 يوم. ما في برامج تتبّع من شركات ثانية.", "This site keeps your cart and language, and remembers for 30 days which link or ad you came from. No other company's tracking runs here.")}</p><p>{t("إذا كتبت رقمك وما كمّلت الطلب، بنحفظ سلتك 30 يوم وممكن نبعتلك رسالة وحدة عنها.", "If you type your number and don't finish, we keep your basket for 30 days and may send you one message about it.")}</p>{ads && <p>{t("إذا وصلت من إعلان، بنخبر شركة الإعلان إنه الطلب صار: قيمته، ورقمك كبصمة مشفّرة مش كرقم.", "If you came from an ad, we tell that ad company the order happened: its value, and your phone as a scrambled fingerprint, not as a number.")}</p>}<p>{t("بتقدر تطلب نسخة من بياناتك أو حذفها بالتواصل معنا.", "You can contact us to ask for a copy of your data or to delete it.")}</p></>}</section></Layout>);
}));
store.get("/sitemap.xml", (c) => tenant(c, async (db) => {
  const set = await db.one("select published from settings"); if (!set!.published) throw notFound();
  const o = `https://${c.req.header("host")}${c.get("base")}`.replace(/[<>&'"]/g, ""), ps = await db.all("select slug from products where status = 'active' limit 5000");
  return c.body(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${["/", "/shop", ...ps.map((p) => `/p/${encodeURIComponent(p.slug)}`)].map((u) => `<url><loc>${o}${u}</loc></url>`).join("")}</urlset>`, 200, { "Content-Type": "application/xml" });
}));
/** The product list Meta, Google, TikTok and Snapchat read for shopping ads. One row for each option. */
store.get("/feed.xml", (c) => tenant(c, async (db) => {
  const set = (await db.one("select published, name_ar from settings"))!; if (!set.published) throw notFound(); const cur = c.get("store").currency, d = decimals(cur), root = `https://${c.req.header("host")}`, o = root + c.get("base");
  const esc = (s: unknown) => String(s ?? "").replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "").replace(/[<>&"']/g, (k) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[k]!), m = (v: number) => `${(v / 10 ** d).toFixed(d)} ${cur}`;
  const l = await db.all(`select v.sku, v.title, v.price, v.compare_at, v.barcode, v.o1, v.o2, p.id, p.slug, p.name_ar, p.body_ar, p.image, p.option_name, p.option2_name, k.name_ar cat, coalesce(s.on_hand - s.reserved, 0) free from variants v join products p on p.id = v.product_id left join categories k on k.id = p.category_id left join (stock_levels s join locations lo on lo.id = s.location_id and lo.is_default) on s.variant_id = v.id where v.active and p.status = 'active' and p.image is not null order by p.created_at, v.sort limit 20000`);
  const T = (k: string, v: unknown) => (v ? `<g:${k}>${esc(v)}</g:${k}>` : ""), opt = (v: Row, re: RegExp) => (re.test(v.option_name) ? v.o1 || v.title : re.test(v.option2_name) ? v.o2 : "");
  c.header("Cache-Control", "public, max-age=900");
  return c.body(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${esc(set.name_ar)}</title><link>${esc(o)}/</link><description>${esc(set.name_ar)}</description>${l.map((v) => `<item>${T("id", v.sku)}${T("item_group_id", v.id)}${T("title", v.name_ar + (v.title ? ` (${v.title})` : ""))}${T("description", (v.body_ar || v.name_ar).slice(0, 4900))}${T("link", `${o}/p/${encodeURIComponent(v.slug)}`)}${T("image_link", root + imageUrl(v.image, c.get("base")))}${T("availability", v.free > 0 ? "in stock" : "out of stock")}${T("price", m(v.compare_at ?? v.price))}${v.compare_at ? T("sale_price", m(v.price)) : ""}${T("condition", "new")}${T("brand", set.name_ar)}${v.barcode && /^\d{8,14}$/.test(v.barcode) ? T("gtin", v.barcode) : "<g:identifier_exists>no</g:identifier_exists>"}${T("product_type", v.cat)}${T("color", opt(v, /لون|colou?r/i))}${T("size", opt(v, /مقاس|حجم|size/i))}</item>`).join("")}</channel></rss>`, 200, { "Content-Type": "application/xml; charset=utf-8" });
}));
