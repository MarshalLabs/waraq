/** Sales pages: one product, one offer, the order form on the page. Four page shapes, each dressed by the shop's template. */
import type { Child } from "hono/jsx";
import { getCookie, setCookie } from "hono/cookie";
import type { Hono } from "hono";
import type { Db, Row } from "../../db.ts";
import { decimals, notFound, parseMoney } from "../../core/util.ts";
import { placeOrder } from "../../modules/orders.ts";
import { hit } from "../../modules/store.ts";
import { I, Img, L, Paras, Said, cash, nameOf, pairs, pics, tint, vars, type Ctx } from "../../themes/kit.tsx";
import { cookieOpts, done, fmtDate, form, word, type C, type Env } from "../http.tsx";
import { int } from "../../core/util.ts";
import { canPay } from "../../modules/pay.ts";
import { Dressed, Layout, OrderFields, PayWays } from "./view.tsx";
import { Badges, Shared } from "./parts.tsx";
import type { Part, Section } from "../../themes/index.ts";
import { lookSchema } from "../../themes/look.ts";
import { OWN, salesParts } from "../../themes/elements.ts";
import { whatsapp } from "../http.tsx";

interface Tools { tenant: <T>(c: C, fn: (db: Db) => Promise<T>) => Promise<T>; ctx: (c: C, db: Db) => Promise<Ctx>; buyer: (c: C, f: Record<string, string>) => Promise<any>; zonesOf: (db: Db) => Promise<Row[]>; payWay: (db: Db, f: Record<string, string>, x: Ctx) => Promise<"cod" | "transfer" | "card">; finish: (c: C, o: { id: string; token: string }, card: boolean) => Promise<Response>; placed: (c: C, db: Db, o: { id: string }, phone: string) => Promise<void> }
interface Offer { qty: number; price: number }
export interface Sale { x: Ctx; f: Row; offers: Offer[]; best: number; over: boolean; bump: Row | null; opts: Row[]; zones: Row[]; v: string; title: string; pitch: string; card: boolean }

/** After the end date the offer is really over: the page and the order both go back to the normal price. */
export const isOver = (f: Row, now = Date.now()) => !!f.ends_at && new Date(f.ends_at).getTime() <= now;
export const offersOf = (f: Row, price: number): Offer[] => (isOver(f) ? [{ qty: 1, price }] : f.offers);
/** The choice that costs least per piece is marked. One piece stays chosen until the buyer picks more. */
export const bestOf = (o: Offer[]) => (o.length < 2 ? 0 : o.reduce((b, a, i) => (a.price / a.qty < o[b].price / o[b].qty ? i : b), 0));

const count = (x: Ctx, n: number) => (n === 1 ? x.t("قطعة وحدة", "One") : n === 2 ? x.t("قطعتين", "Two") : x.t(`${n} قطع`, `${n} pieces`));
const saved = (s: Sale, o: Offer) => s.f.price * o.qty - o.price;
const Radio = ({ s, i }: { s: Sale; i: number }) => <input type="radio" name="offer" value={i} form="order" checked={i === 0} disabled={s.f.free < s.offers[i].qty} data-amount={s.offers[i].price} />;
const Go = ({ s, label }: { s: Sale; label?: string }) => <a class="btn go" href="#order">{label ?? s.x.t("اطلبه الآن", "Order it now")} <b data-price-now>{cash(s.x, s.offers[0].price)}</b></a>;
const Pic = ({ s, src, now, sizes = "50vw" }: { s: Sale; src?: string; now?: boolean; sizes?: string }) => <Img x={s.x} src={src ?? s.f.image ?? s.f.pimage} alt={src ? "" : nameOf(s.x, s.f)} sizes={sizes} now={now} />;

// ── parts every shape uses ──
/** Everything that arrives, each with what it is worth, then the price. Worth is shown only where the owner wrote it. */
function Stack({ s }: { s: Sale }) {
  const { x, f } = s, rows = pairs(L(x, f, "stack")).map(([a, b, c]) => { let w = 0; try { w = c ? parseMoney(c, x.store.currency) : 0; } catch { w = 0; } return { a, b, w }; });
  if (!rows.length) return null;
  const worth = rows.reduce((n, r) => n + r.w, 0), one = s.offers[0].price;
  return <section class="s-stack"><div><h2>{x.t("كل هاد بيوصلك", "All of this arrives")}</h2><ul>{rows.map((r) => <li><strong>{r.a}</strong>{r.b && <span>{r.b}</span>}{r.w > 0 && <b>{cash(x, r.w)}</b>}</li>)}</ul>
    <div class="s-sum">{worth > one && <p><span>{x.t("لو اشتريتهم لحالهم", "Bought one by one")}</span><s>{cash(x, worth)}</s></p>}<p class="now"><span>{x.t("سعرهم مع بعض", "Together")}</span><b>{cash(x, one)}</b></p><Go s={s} /></div></div></section>;
}
const Promise_ = ({ s }: { s: Sale }) => { const [a, b] = L(s.x, s.f, "promise").split("|").map((v) => v.trim()); return a ? <section class="s-promise"><p class="big">{a}</p>{b && <p>{b}</p>}</section> : null; };
function How({ s }: { s: Sale }) {
  const { x, zones } = s, { t } = x, z = zones[0];
  return <section class="s-how"><h2>{t("شو بيصير بعد ما تطلب", "What happens after you order")}</h2><ol><li><strong>{t("بنتصل فيك", "We call you")}</strong><span>{t("منأكّد الطلب والعنوان.", "To confirm the order and the address.")}</span></li><li><strong>{t("بنوصّله لبابك", "We bring it to your door")}</strong><span>{z?.days ? t(`خلال ${z.days} أيام في ${nameOf(x, z)}.`, `Within ${z.days} days in ${nameOf(x, z)}.`) : t("على عنوانك.", "To your address.")}</span></li><li><strong>{t("بتشوفه، بعدين بتدفع", "You look, then you pay")}</strong><span>{t("ما عجبك؟ رجّعه مع المندوب.", "Not happy? Hand it back to the courier.")}</span></li></ol></section>;
}
const Doubts = ({ s }: { s: Sale }) => { const q = pairs(L(s.x, s.f, "faq")); return q.length ? <section class="s-faq faq"><h2>{s.x.t("قبل ما تسأل", "Before you ask")}</h2><div>{q.map(([a, b], i) => <details open={i === 0}><summary>{a}</summary><p>{b}</p></details>)}</div></section> : null; };
/** Only true limits: a date the owner set, or the count that is really in the store room. */
function Limit({ s }: { s: Sale }) {
  const { x, f, over } = s, { t } = x, few = f.free > 0 && f.free <= Math.max(5, f.low_stock);
  return f.ends_at && !over ? <p class="s-limit">{t("السعر لغاية", "This price ends")} <b>{fmtDate(f.ends_at, x.lang, true)}</b>{t("، وبعدها بيرجع", ", then it goes back to")} <b>{cash(x, f.price)}</b></p> : few ? <p class="s-limit">{t(`باقي ${f.free} في المخزن`, `${f.free} left in stock`)}</p> : null;
}
function Order({ s, cards }: { s: Sale; cards?: boolean }) {
  const { x, f, offers, bump, zones, v } = s, { t } = x;
  return <form method="post" action={`${x.base}/f/${encodeURIComponent(f.slug)}`} data-ajax id="order" class="s-form"><h2>{t("وين نوصّله؟", "Where do we bring it?")}</h2><input type="hidden" name="v" value={v} />
    {!cards && offers.length > 1 && <fieldset class="zones"><legend>{t("كم قطعة؟", "How many?")}</legend>{offers.map((o, i) => <label class="pickone"><Radio s={s} i={i} /><span>{count(x, o.qty)}{saved(s, o) > 0 && <small> {t(`أوفر بـ ${cash(x, saved(s, o))}`, `save ${cash(x, saved(s, o))}`)}</small>}</span><b>{cash(x, o.price)}</b></label>)}</fieldset>}
    {!cards && offers.length === 1 && <input type="radio" name="offer" value="0" checked hidden data-amount={offers[0].price} />}
    {s.opts.length > 1 && <fieldset class="opts"><legend>{word(x.lang, f.option_name) || t("اختر", "Choose")}</legend><div>{s.opts.map((o) => <label><input type="radio" name="variant" value={o.id} required checked={o.id === s.opts.find((k) => k.free > 0)?.id} disabled={o.free <= 0} /><span>{word(x.lang, o.title)}</span></label>)}</div></fieldset>}
    <OrderFields x={x} zones={zones} />
    {bump && <label class="s-bump"><input type="checkbox" name="bump" value="1" data-amount={f.bump_price} /><Img x={x} src={bump.image} sizes="96px" /><span><strong>{t("ضيف معه", "Add")} {nameOf(x, bump)}</strong><small>{cash(x, f.bump_price)}{bump.price > f.bump_price && <s>{cash(x, bump.price)}</s>}{t("، بنفس التوصيلة", ", in the same delivery")}</small></span></label>}
    <PayWays x={x} card={s.card} />
    <p class="err" role="alert" hidden></p>
    {f.free > 0 ? <button class="btn wide" data-bp={x.set.tax_inclusive ? 0 : x.set.tax_bp} data-dec={decimals(x.store.currency)} data-cur={cash(x, 0).replace("0", "{}")}>{t("أكّد الطلب", "Place order")} <span data-sum></span></button> : <p class="soldout">{t("خلص من المخزن حاليًا.", "Out of stock right now.")}</p>}
    <p class="fine">{s.card || x.set.transfer_note ? t("المبلغ شامل التوصيل.", "The amount includes delivery.") : t("المبلغ شامل التوصيل. ما في دفع هلأ، بتدفع نقدًا لما توصلك.", "The amount includes delivery. Nothing to pay now: you pay cash when it arrives.")}</p></form>;
}
const Bar = ({ s }: { s: Sale }) => <div class="s-bar" data-bar><span><small>{nameOf(s.x, s.f)}</small><b data-price-now>{cash(s.x, s.offers[0].price)}</b></span><a class="btn" href="#order">{s.x.t("اطلبه", "Order")}</a></div>;
const Was = ({ s }: { s: Sale }) => { const o = s.offers[0], was = Math.max(s.f.price, s.f.compare_at ?? 0); return <p class="price big"><b>{cash(s.x, o.price)}</b>{was > o.price && <s>{cash(s.x, was)}</s>}</p>; };

// ── four shapes ──
const SHAPES: Record<string, (s: Sale) => Child> = {
  /** Direct: a buyer who already wants it. Picture and order form share the first screen. */
  direct: (s) => { const { x, f } = s, P = pairs(L(x, f, "points")), g = pics({ image: f.image ?? f.pimage, gallery: f.gallery }).slice(1, 5); return <>
    <section class="s-first"><figure class={f.cut && !f.image ? "cut" : ""}><Pic s={s} now sizes="55vw" />{g.length > 1 && <div class="s-more">{g.map((r) => <Pic s={s} src={r} sizes="160px" />)}</div>}</figure><div><h1>{s.title}</h1><Paras text={s.pitch} /><Was s={s} /><Limit s={s} />{P.length > 0 && <ul class="s-ticks">{P.map(([a, b]) => <li>{I.check}<span><strong>{a}</strong>{b && <> {b}</>}</span></li>)}</ul>}<Order s={s} /></div></section>
    <Stack s={s} /><Promise_ s={s} /><Doubts s={s} /><How s={s} /></>; },
  /** Story: a product that needs explaining. Reads like a letter, one idea at a time, and asks at the end. */
  story: (s) => { const { x, f } = s, P = pairs(L(x, f, "points")), g = pics({ image: f.pimage, gallery: f.gallery }); return <>
    <section class={`s-cover ${f.cut && !f.image ? "cut" : ""}`}><Pic s={s} now sizes="100vw" /><h1>{s.title}</h1></section>
    <section class="s-letter"><div class="lead"><Paras text={s.pitch} /></div>{L(x, f, "body") && <div><Paras text={L(x, f, "body")} /></div>}</section>
    {P.length > 0 && <section class="s-chapters">{P.map(([a, b], i) => <article><div><h2>{a}</h2>{b && <p>{b}</p>}</div>{g[i % Math.max(1, g.length)] && i < g.length && <Pic s={s} src={g[i]} sizes="60vw" />}</article>)}</section>}
    <Promise_ s={s} /><Stack s={s} /><section class="s-close"><div><h2>{x.t("إذا وصلت لهون", "If you read this far")}</h2><Was s={s} /><Limit s={s} /><How s={s} /></div><Order s={s} /></section><Doubts s={s} /></>; },
  /** Bundle: the choice is how many. Each choice shows what really arrives, the cheapest per piece stands out. */
  bundle: (s) => { const { x, f, offers, best } = s, { t } = x, P = pairs(L(x, f, "points")); return <>
    <section class="s-pick"><h1>{s.title}</h1><Paras text={s.pitch} /><Limit s={s} /><fieldset class={`s-cards n${offers.length}`}><legend>{t("كم قطعة؟", "How many?")}</legend>{offers.map((o, i) => <label class={i === best && offers.length > 1 ? "best" : ""}><Radio s={s} i={i} /><span class="heap">{Array.from({ length: o.qty }, (_, k) => <i class={vars(x, { k: `${k - (o.qty - 1) / 2}` })}><Pic s={s} now sizes="280px" /></i>)}</span><strong>{count(x, o.qty)}</strong><b>{cash(x, o.price)}</b>{o.qty > 1 && <small>{t(`${cash(x, Math.round(o.price / o.qty))} للوحدة`, `${cash(x, Math.round(o.price / o.qty))} each`)}</small>}{saved(s, o) > 0 && <em>{t(`بتوفّر ${cash(x, saved(s, o))}`, `You save ${cash(x, saved(s, o))}`)}</em>}</label>)}</fieldset><Go s={s} label={t("كمّل بهالاختيار", "Continue with this")} /></section>
    {P.length > 0 && <section class="s-three">{P.map(([a, b]) => <div><h2>{a}</h2>{b && <p>{b}</p>}</div>)}</section>}
    <Stack s={s} /><section class="s-close"><div><Promise_ s={s} /><How s={s} /></div><Order s={s} cards /></section><Doubts s={s} /></>; },
  /** Comparison: the buyer already has another way. Two columns, line by line, the product stands between them. */
  compare: (s) => { const { x, f } = s, { t } = x, P = pairs(L(x, f, "points")); return <>
    <section class={`s-versus ${f.cut && !f.image ? "cut" : ""}`}><h1>{s.title}</h1><div class="s-mid"><Pic s={s} now sizes="60vw" /></div><div class="s-under"><Paras text={s.pitch} /><Was s={s} /><Limit s={s} /><Go s={s} /></div></section>
    {P.length > 0 && <section class="s-table"><table><thead><tr><td></td><th scope="col">{nameOf(x, f)}</th><th scope="col">{t("البديل", "The other way")}</th></tr></thead><tbody>{P.map(([a, b, c]) => <tr><th scope="row">{a}</th><td class="yes">{I.check}<span>{b || t("موجود", "Yes")}</span></td><td class="no">{I.close}<span>{c || t("مش موجود", "No")}</span></td></tr>)}</tbody></table></section>}
    <Promise_ s={s} /><Stack s={s} /><section class="s-close"><div><h2>{t("جرّبه بنفسك", "Try it yourself")}</h2><How s={s} /></div><Order s={s} /></section><Doubts s={s} /></>; },
};

// ── the parts only a sales page has, for pages the owner built by hand ──
const Shots = ({ s }: { s: Sale }) => { const g = pics({ image: s.f.image ?? s.f.pimage, gallery: s.f.gallery }).slice(0, 6); return <figure class={`p-shots${s.f.cut && !s.f.image ? " cut" : ""}`} data-shots><Pic s={s} src={g[0]} now sizes="(max-width:860px) 100vw, 50vw" />{g.length > 1 && <div>{g.map((r, i) => <button type="button" aria-pressed={i === 0 ? "true" : "false"} aria-label={s.x.t(`صورة ${i + 1}`, `Picture ${i + 1}`)}><Pic s={s} src={r} sizes="90px" /></button>)}</div>}</figure>; };
const Cost = ({ s }: { s: Sale }) => { const { x, f, offers } = s, now = offers[0].price, was = Math.max(f.price, f.compare_at ?? 0); return <p class="p-cost"><b data-price-now>{cash(x, now)}</b>{was > now && <><s>{cash(x, was)}</s><em>{x.t(`بتوفّر ${cash(x, was - now)}`, `You save ${cash(x, was - now)}`)}</em></>}</p>; };
const Ask = ({ s }: { s: Sale }) => { const { x, f } = s, { phone } = x.set, to = phone && whatsapp(phone, x.store.country, x.t(`مرحبا، بدّي أطلب ${nameOf(x, f)}`, `Hello, I would like to order ${nameOf(x, f)}`)); return to ? <a class="btn ghost p-ask" href={to} rel="noopener">{x.t("أو اطلب على واتساب", "Or order on WhatsApp")}</a> : null; };
const SALE: Partial<Record<Part["type"], (s: Sale, p: Part, form: boolean) => Child>> = {
  /** `form` is true when no order form was put elsewhere on the page, so a page can never lose its order form. */
  offer: (s, p, form) => { const { x } = s, title = s.v === "b" ? s.title : L(x, p, "title") || s.title, text = s.v === "b" ? s.pitch : L(x, p, "text") || s.pitch, side = p.shape === "side", label = L(x, p, "button") || x.t("اطلب الآن", "Order now"); return <section class={`p-offer ${side ? "p-side" : "p-center"}`}>{!side && <div class="p-say"><h1>{title}</h1><Paras text={text} /></div>}<Shots s={s} /><div class="p-buy">{side && <><h1>{title}</h1><Paras text={text} /></>}<Cost s={s} /><Limit s={s} />{side && form ? <Order s={s} /> : <><a class="btn go" href="#order">{label}</a><p class="p-calm">{x.t("ما بتدفع إشي هلأ. بتدفع لما يوصلك.", "You pay nothing now. You pay when it arrives.")}</p></>}<Badges x={x} items={L(x, p, "items")} /></div></section>; },
  order: (s, p) => <section class="p-order"><div>{L(s.x, p, "title") && <h2>{L(s.x, p, "title")}</h2>}<p class="p-what"><Pic s={s} sizes="70px" /><span><strong>{nameOf(s.x, s.f)}</strong><b data-price-now>{cash(s.x, s.offers[0].price)}</b></span></p><Order s={s} /><Ask s={s} /></div></section>,
  bundle: (s, p) => {
    const { x, f } = s, rows = pairs(L(x, f, "stack")).map(([a, b, c]) => { let w = 0; try { w = c ? parseMoney(c, x.store.currency) : 0; } catch { w = 0; } return { a, b, w }; }), worth = rows.reduce((n, r) => n + r.w, 0), now = s.offers[0].price;
    if (!rows.length) return x.preview ? <p class="x-hint">{x.t("اكتب شو بيوصل الزبون من إعدادات الصفحة، وبيظهر هون.", "Write what the buyer gets in the page settings and it appears here.")}</p> : null;
    return <section class="p-bundle"><div><h2>{L(x, p, "title")}</h2><ul>{rows.map((r) => <li><strong>{r.a}</strong>{r.b && <span>{r.b}</span>}{r.w > 0 && <small>{x.t(`لحاله بـ ${cash(x, r.w)}`, `${cash(x, r.w)} alone`)}</small>}</li>)}</ul><dl>{worth > now && <><dt>{x.t("لو اشتريتهم كل واحد لحال", "Bought one by one")}</dt><dd><s>{cash(x, worth)}</s></dd></>}<dt class="t">{x.t("سعرهم مع بعض", "Together")}</dt><dd class="t">{cash(x, now)}</dd>{worth > now && <><dt class="g">{x.t("بتوفّر", "You save")}</dt><dd class="g">{cash(x, worth - now)}</dd></>}</dl>{L(x, p, "button") && <a class="btn go" href="#order">{L(x, p, "button")}</a>}</div></section>;
  },
  bar: (s, p) => { const { x, f } = s; return <aside class="p-bar" data-bar><Pic s={s} sizes="60px" /><span><small>{nameOf(x, f)}</small><b data-price-now>{cash(x, s.offers[0].price)}</b></span><a class="btn" href="#order">{L(x, p, "button") || x.t("اطلب الآن", "Order now")}</a></aside>; },
};
function Built({ s, parts }: { s: Sale; parts: Section[] }) {
  // One order form only: a second one would send the first one's choices. Without any, it goes at the end.
  let seen = false; const list = parts.filter((p) => p.type !== "order" || (!seen && (seen = true))), side = list.some((p) => p.type === "offer" && (p as Part).shape === "side"), all = seen || side ? list : [...list, { type: "order", title_ar: "اطلبه هون", title_en: "Order here" } as Part];
  let used = false; return <Dressed x={s.x} sections={all} draw={(p) => { const own = SALE[p.type as Part["type"]]; if (!own) return OWN.includes(p.type) ? Said({ x: s.x, s: p }) : Shared({ x: s.x, s: p as Part }); const form = p.type === "offer" && !seen && !used; if (form) used = true; return own(s, p as Part, form); }} />;
}

export function mountSales(store: Hono<Env>, { tenant, ctx, buyer, zonesOf, payWay, finish, placed }: Tools) {
  store.get("/f/:f", (c) => tenant(c, async (db) => {
    const x = await ctx(c, db);
    const f = await db.one(`select f.*, v.price, v.compare_at, v.low_stock, p.name_ar, p.name_en, p.image pimage, p.gallery, p.cut, p.tint, p.option_name, p.id pid, coalesce(s.on_hand - s.reserved, 0)::int free from funnels f join variants v on v.id = f.variant_id join products p on p.id = v.product_id
       left join (stock_levels s join locations l on l.id = s.location_id and l.is_default) on s.variant_id = v.id where f.slug = $1 and (f.live or $2)`, [c.req.param("f"), x.preview]); if (!f) throw notFound();
    const bump = f.bump_variant ? (await db.one(`select v.price, p.name_ar, p.name_en, p.image from variants v join products p on p.id = v.product_id join stock_levels s on s.variant_id = v.id where v.id = $1 and v.active and p.status = 'active' and s.on_hand > s.reserved limit 1`, [f.bump_variant]) ?? null) : null;
    const opts = f.choose ? await db.all("select v.id, v.title, coalesce(sum(s.on_hand - s.reserved), 0)::int free from variants v left join (stock_levels s join locations l on l.id = s.location_id and l.is_default) on s.variant_id = v.id where v.product_id = $1 and v.active group by v.tenant_id, v.id order by v.sort", [f.pid]) : [];
    if (opts.length > 1) f.free = Math.max(...opts.map((o) => o.free));
    // Two versions: each visitor keeps the one they saw first. The cookie holds one letter and nothing about the person.
    let v = ""; if (f.testing && f.b_title_ar) { const k = `pv_${f.id.slice(0, 8)}`, had = getCookie(c, k), ask = x.preview ? c.req.query("v") : undefined; v = ask === "a" || ask === "b" ? ask : had === "a" || had === "b" ? had : Math.random() < 0.5 ? "a" : "b"; if (!had && !x.preview) setCookie(c, k, v, { ...cookieOpts, path: x.base || "/", maxAge: 30 * 86400 }); }
    if (!x.preview) { hit(c.get("store").id, `f:${f.id}`); if (v) hit(c.get("store").id, `f:${f.id}:${v}`); }
    const offers = offersOf(f, f.price), b = v === "b", s: Sale = { x, f, offers, best: bestOf(offers), over: isOver(f), bump, opts, zones: await zonesOf(db), v, title: L(x, f, b ? "b_title" : "title"), pitch: L(x, f, b && f.b_pitch_ar ? "b_pitch" : "pitch"), card: await canPay(db) };
    const made = x.preview ? f.design_draft ?? f.design : f.design, parts: Section[] | null = made?.sections ?? (["box", "column"].includes(f.layout) || (x.preview && c.req.query("parts")) ? salesParts(f) : null);
    if (made?.look) x.look = { ...x.look, ...lookSchema.catch({}).parse(made.look) };
    if (parts) return c.html(<Layout x={x} title={s.title} desc={s.pitch} noindex={x.preview} bare page="sale"><div class={`sale built ${f.layout} ${tint(x, f)}`}><Built s={s} parts={parts} /></div></Layout>);
    return c.html(<Layout x={x} title={s.title} desc={s.pitch} noindex={x.preview} bare page="sale"><div class={`sale s-${f.layout} ${tint(x, f)}`}>{(SHAPES[f.layout] ?? SHAPES.direct)(s)}<Bar s={s} /></div></Layout>);
  }));
  store.post("/f/:f", async (c) => {
    const f = await form(c), b = await buyer(c, f);
    const o = await tenant(c, async (db) => {
      const x = await ctx(c, db);
      const fn = await db.one("select f.*, v.price, v.product_id from funnels f join variants v on v.id = f.variant_id where f.slug = $1 and f.live", [c.req.param("f")]); if (!fn) throw notFound();
      const offers = offersOf(fn, fn.price), offer = offers[int(f.offer || "0", 0, offers.length - 1)], z = b.zone ? await db.one("select name_ar from shipping_zones where id = $1", [b.zone]) : null;
      const want = fn.choose && /^[0-9a-f-]{36}$/.test(f.variant ?? "") ? (await db.one("select id from variants where id = $1 and product_id = $2 and active", [f.variant, fn.product_id]))?.id : null;
      const made = await placeOrder(db, { ...b, city: z?.name_ar, channel: "funnel", funnel: fn.id, version: fn.testing && (f.v === "a" || f.v === "b") ? f.v : "", payment: await payWay(db, f, x), items: [{ variant_id: want ?? fn.variant_id, qty: offer.qty, total: offer.price }, ...(f.bump && fn.bump_variant ? [{ variant_id: fn.bump_variant, qty: 1, total: fn.bump_price, kind: "bump" as const }] : [])] });
      await placed(c, db, made, b.phone); return made;
    });
    return finish(c, o, f.payment === "card");
  });
}
