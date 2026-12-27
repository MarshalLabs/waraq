/** What every template is built from. A template decides how things look and where they go; prices, stock and forms come from here. */
import { readFileSync } from "node:fs";
import type { Child } from "hono/jsx";
import type { Row } from "../db.ts";
import { decimals, money } from "../core/util.ts";
export { word } from "../web/http.tsx";
import { fmtDate, imageUrl, pick, whatsapp, word, type C, type Lang } from "../web/http.tsx";
import type { Look } from "./look.ts";
import { readable, type Section, type Theme } from "./index.ts";

export { imageUrl, pick, readable };
export type { Section, Theme };
const SIZES: Record<string, [number, number]> = JSON.parse(readFileSync(new URL("./pictures.json", import.meta.url), "utf8"));

export interface Ctx { c: C; lang: Lang; t: (a: string, e: string) => string; base: string; set: Row; store: Row; th: Theme; cartCount: number; cats: Row[]; preview: boolean; q: string; rules: Map<string, string>; look: Look; /** Style of parts with their own colours, made by sectionCss. */ dress: string[] }
export interface HomeData { featured: Row[]; fresh: Row[]; all: Row[]; vars: Map<string, Row[]> }
export interface ListData { list: Row[]; cat: string; q: string; sort: string; title: string; vars: Map<string, Row[]>; filter?: { min: number | null; max: number | null; stock: boolean; sale: boolean; opts: string[]; used: number; facets: { name: string; values: string[] }[] } }
export interface ProductData { p: Row; vs: Row[]; first: Row; any: boolean; more: Row[]; zone: Row | null; reviews: Row[]; offers: string[] }
export interface CartData { lines: Row[]; sum: number }
export interface Skin {
  Head: (p: { x: Ctx }) => Child; Foot: (p: { x: Ctx }) => Child;
  /** One result for each part, in the same order. */
  home: (x: Ctx, sections: Section[], d: HomeData) => Child[];
  list: (x: Ctx, d: ListData) => Child;
  product: (x: Ctx, d: ProductData) => Child;
}

// ── addresses, words, numbers ──
export const go = (x: Ctx, path: string) => { const [h, hash] = path.split("#"); return x.base + h + (x.q ? (h.includes("?") ? "&" : "?") + x.q : "") + (hash ? "#" + hash : ""); };
export const to = (x: Ctx, p: Row) => go(x, `/p/${encodeURIComponent(p.slug)}`);
export const cash = (x: Ctx, v: number) => money(v, x.store.currency, x.lang);
export const L = (x: Ctx, s: any, f: string) => pick(x.lang, s, f);
export const nameOf = (x: Ctx, p: Row) => pick(x.lang, p, "name");
/** A product fact in the reader's language. Written as "عربي | English" when it needs both. */
export function spec(x: Ctx, p: Row, key: string): string {
  const [ar, en] = String(p.specs?.[key] ?? "").split("|").map((v) => v.trim());
  return (x.lang === "en" && en) || ar || "";
}
export const num = (p: Row, key: string) => { const v = parseFloat(String(p.specs?.[key] ?? "")); return Number.isFinite(v) ? v : null; };
export const pairs = (s: string) => s.split("\n").map((l) => l.split("|").map((v) => v.trim())).filter((p) => p[0]);
export const Paras = ({ text }: { text: string }) => <>{text.split(/\n+/).filter(Boolean).map((p) => <p>{p}</p>)}</>;
export const off = (p: Row) => (p.compare_at > p.price ? Math.round((1 - p.price / p.compare_at) * 100) : 0);

/** Position, size and colour of one element. Values are checked, then written once in the page's own style block; the page never has inline styles. */
export function vars(x: Ctx, v: Record<string, string | number | null | undefined>): string {
  const css = Object.entries(v).filter(([, a]) => /^(#[0-9a-f]{6}|-?\d{1,6}(\.\d{1,20})?(%|px|deg|vw|cqw|em|s)?)$/i.test(String(a ?? ""))).map(([k, a]) => `--${k}:${a}`).join(";");
  if (!css) return "";
  let k = x.rules.get(css); if (!k) x.rules.set(css, (k = `v${x.rules.size}`));
  return k;
}
/** The product's own colour with text that stays readable on it. */
export const tint = (x: Ctx, p: Row, fallback = "#e7e3da") => { const c = p.tint ?? fallback; return vars(x, { tint: c, tx: readable(c) }); };
export const mix = (a: string, b: string, k: number) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");

// ── pictures ──
export const sizeOf = (ref: string | null | undefined): [number, number] => SIZES[(ref ?? "").replace("demo:", "")] ?? [900, 900];
export const has = (ref: string) => ref.replace("demo:", "") in SIZES;
export function Img({ x, src, alt = "", sizes = "50vw", now, cls }: { x: Ctx; src: string | null | undefined; alt?: string; sizes?: string; now?: boolean; cls?: string }) {
  const [w, h] = sizeOf(src), big = imageUrl(src, x.base), small = imageUrl(src, x.base, 480);
  return <img src={big} srcset={small !== big ? `${small} ${Math.min(480, w)}w, ${big} ${Math.max(w, 481)}w` : undefined} sizes={sizes} alt={alt} width={w} height={h} loading={now ? "eager" : "lazy"} decoding="async" {...(now ? { fetchpriority: "high" } : {})} class={cls} />;
}
export const pics = (p: Row): string[] => [p.image, ...(p.gallery ?? [])].filter((r): r is string => !!r && (!r.startsWith("demo:") || has(r)));

// ── icons, one weight ──
const Svg = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
export const I = {
  cart: <Svg d="M5 8h14l-1.2 11.5H6.2zM9 8V6.5a3 3 0 0 1 6 0V8" />, search: <Svg d="M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM16 16l4.5 4.5" />, check: <Svg d="M5 12.5l4.5 4.5L19 7.5" />,
  phone: <Svg d="M6 4h3.5l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5V18a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2z" />, menu: <Svg d="M4 8h16M4 16h16" />, close: <Svg d="M6 6l12 12M18 6L6 18" />, plus: <Svg d="M12 5v14M5 12h14" />, minus: <Svg d="M5 12h14" />, down: <Svg d="M12 5v14M6 13l6 6 6-6" />,
};

// ── parts of a header, placed by each template ──
export const Brand = ({ x }: { x: Ctx }) => <a class="brand" href={go(x, "/")}>{x.set.logo ? <Img x={x} src={x.set.logo} alt={nameOf(x, x.set)} sizes="160px" now /> : nameOf(x, x.set)}</a>;
export const CartLink = ({ x, word }: { x: Ctx; word?: boolean }) => <a class="cart" href={go(x, "/cart")} aria-label={x.t("السلة", "Cart")}>{word ? <span>{x.t("السلة", "Cart")}</span> : I.cart}<b data-count hidden={!x.cartCount}>{x.cartCount}</b></a>;
export const LangLink = ({ x }: { x: Ctx }) => { const o = x.lang === "ar" ? "en" : "ar"; return <a class="lang" href={`?lang=${o}${x.q ? "&" + x.q : ""}`} lang={o}>{o === "en" ? "English" : "عربي"}</a>; };
export const SearchBox = ({ x, value, hint }: { x: Ctx; value?: string; hint?: string }) => <form class="searchbox" action={x.base + "/shop"} role="search">{x.q && x.q.split("&").map((kv) => { const [k, v] = kv.split("="); return <input type="hidden" name={k} value={decodeURIComponent(v)} />; })}<input name="q" type="search" value={value} aria-label={x.t("ابحث عن منتج", "Search products")} placeholder={hint ?? x.t("ابحث", "Search")} /><button aria-label={x.t("ابحث", "Search")}>{I.search}</button></form>;
export const Links = ({ x, n = 6 }: { x: Ctx; n?: number }) => <>{<a href={go(x, "/shop")}>{x.t("كل المنتجات", "All products")}</a>}{x.cats.slice(0, n).map((k) => <a href={go(x, `/shop?cat=${encodeURIComponent(k.slug)}`)}>{nameOf(x, k)}</a>)}</>;
/** Works without scripts: a details element that covers the page on phones. */
export const Menu = ({ x }: { x: Ctx }) => <details class="menu"><summary aria-label={x.t("القائمة", "Menu")}>{I.menu}</summary><div class="menubox"><nav aria-label={x.t("القائمة", "Menu")}><Links x={x} n={12} /></nav><SearchBox x={x} /><p><LangLink x={x} />{x.set.phone && <a href={`tel:${x.set.phone}`}><bdi dir="ltr">{x.set.phone}</bdi></a>}</p></div></details>;
export const Contact = ({ x }: { x: Ctx }) => { const s = x.set, wa = s.phone && whatsapp(s.phone, x.store.country, ""); return <>{s.phone && <a href={`tel:${s.phone}`}><bdi dir="ltr">{s.phone}</bdi></a>}{wa && <a href={wa} rel="noopener">{x.t("واتساب", "WhatsApp")}</a>}{s.email && <a href={`mailto:${s.email}`}>{s.email}</a>}{s.instagram && <a href={`https://instagram.com/${s.instagram}`} rel="noopener"><bdi dir="ltr">@{s.instagram}</bdi></a>}{s.address && <span>{s.address}</span>}{s.tax_number && <span>{x.t("الرقم الضريبي", "Tax number")} <bdi>{s.tax_number}</bdi></span>}</>; };
export const Legal = ({ x }: { x: Ctx }) => <><a href={go(x, "/page/delivery")}>{x.t("التوصيل والإرجاع", "Delivery and returns")}</a><a href={go(x, "/page/privacy")}>{x.t("الخصوصية", "Privacy")}</a><LangLink x={x} /></>;

// ── price and buying ──
export const STAR = <svg viewBox="0 0 24 24" class="star" aria-hidden="true"><path d="M12 2.8l2.8 6 6.5.8-4.800 4.500 1.300 6.500-5.800-3.300-5.800 3.300 1.300-6.500L2.700 9.600l6.500-.8z" /></svg>;
/** Five stars filled up to the average. The number is always written too. */
export const Stars = ({ x, n }: { x: Ctx; n: number }) => <span class={`rate ${vars(x, { part: `${Math.round(n * 20)}%` })}`} role="img" aria-label={x.t(`${n} من 5`, `${n} out of 5`)}><span>{[1, 2, 3, 4, 5].map(() => STAR)}</span><span>{[1, 2, 3, 4, 5].map(() => STAR)}</span></span>;
export const Price = ({ x, p }: { x: Ctx; p: Row }) => <span class="price">{p.votes > 0 && <span class="votes">{STAR}<b>{p.stars}</b> <small>({p.votes})</small></span>}{p.max_price > p.price && <small>{x.t("من", "from")} </small>}<b>{cash(x, p.price)}</b>{p.compare_at && <s>{cash(x, p.compare_at)}</s>}</span>;
export const BigPrice = ({ x, v }: { x: Ctx; v: Row }) => <p class="price big" data-price><b>{cash(x, v.price)}</b>{v.compare_at && <s>{cash(x, v.compare_at)}</s>}</p>;
export const Stepper = ({ x, name = "qty", value = 1, min = 1, attrs = {} }: { x: Ctx; name?: string; value?: number; min?: number; attrs?: Record<string, string> }) => <span class="stepper"><button type="button" data-step="1" aria-label={x.t("زيد واحد", "One more")}>{I.plus}</button><input type="number" name={name} value={value} min={min} max="999" inputmode="numeric" aria-label={x.t("الكمية", "Quantity")} {...attrs} /><button type="button" data-step="-1" aria-label={x.t("نقّص واحد", "One less")}>{I.minus}</button></span>;
// Colours people really write, so a small dot can stand beside the word. An unknown word simply has no dot.
const DOTS: [RegExp, string][] = [[/أسود|سوداء|black/i, "#17171a"], [/أبيض|بيضاء|white/i, "#ffffff"], [/كحلي|navy/i, "#1c2a57"], [/سماوي|sky/i, "#8cc7ea"], [/أزرق|زرقاء|blue/i, "#2a5bd0"], [/زيتي|olive/i, "#66702f"], [/أخضر|خضراء|green/i, "#2f8a4c"], [/نبيتي|عنابي|خمري|burgundy|maroon/i, "#6e1a2d"], [/أحمر|حمراء|red/i, "#cf2a27"], [/برتقالي|orange/i, "#ef7d22"], [/أصفر|yellow/i, "#f3c92c"], [/ذهبي|gold/i, "#c9a24b"], [/فضي|silver/i, "#c3c7cc"], [/رمادي|سكني|grey|gray/i, "#8b8e94"], [/بيج|beige/i, "#dcc9a8"], [/جملي|camel/i, "#b98750"], [/بنّ?ي|brown/i, "#6b432a"], [/زهري|وردي|pink/i, "#f09cb7"], [/فوشي|fuchsia/i, "#d1267f"], [/بنفسجي|موف|purple/i, "#7446a8"]];
export const dot = (s: string) => DOTS.find(([r]) => r.test(s))?.[1] ?? "";
const Choice = ({ x, name, v, on, out, attrs = {} }: { x: Ctx; name: string; v: string; on: boolean; out: boolean; attrs?: Record<string, string> }) => { const c = dot(v); return <label class={out ? "out" : ""}><input type="radio" name={name} value={attrs.value ?? v} checked={on} {...attrs} /><span class={c && "hasdot"}>{c && <i class={vars(x, { dot: c })}></i>}{word(x.lang, v)}</span></label>; };
/** The buying form of a product page. The template gives it a look and may put its own parts inside. */
export function Buy({ x, d, legend, add, children, noqty }: { x: Ctx; d: ProductData; legend?: string; add?: string; children?: Child; noqty?: boolean }) {
  const { t } = x, { vs, first, p } = d, uniq = (k: string) => [...new Set(vs.map((v) => v[k] as string))], pair = vs.length > 1 && vs.every((v) => v.o1 && v.o2), gone = vs.filter((v) => v.free <= 0);
  const prices = (v: Row) => ({ "data-price": cash(x, v.price), "data-old": v.compare_at ? cash(x, v.compare_at) : "" });
  return <>{(p.votes > 0 || d.offers.length > 0) && <div class="proof">{p.votes > 0 && <a class="sum5" href="#reviews"><Stars x={x} n={p.stars} /><b>{p.stars}</b> <span>{t(p.votes === 1 ? "تقييم واحد" : p.votes === 2 ? "تقييمين" : p.votes < 11 ? `${p.votes} تقييمات` : `${p.votes} تقييم`, `${p.votes} ${p.votes === 1 ? "review" : "reviews"}`)}</span></a>}{d.offers.map((o) => <span class="gift">{o}</span>)}</div>}
  <form method="post" action={go(x, "/cart")} data-ajax data-stay class="buyform" id="buy" data-map={pair ? JSON.stringify(vs.map((v) => [v.o1, v.o2, v.id, v.free > 0 ? 1 : 0, cash(x, v.price), v.compare_at ? cash(x, v.compare_at) : ""])) : undefined}>
    {pair ? <><input type="hidden" name="product" value={p.id} />{(["o1", "o2"] as const).map((k) => <fieldset class="opts"><legend>{word(x.lang, k === "o1" ? p.option_name : p.option2_name) || t("اختر", "Choose")}</legend><div>{uniq(k).map((o) => <Choice x={x} name={k} v={o} on={o === first[k]} out={!vs.some((v) => v[k] === o && v.free > 0 && (k === "o1" || v.o1 === first.o1))} />)}</div></fieldset>)}</>
      : vs.length > 1 ? <fieldset class="opts"><legend>{legend ?? (word(x.lang, p.option_name) || t("اختر", "Choose"))}</legend><div>{vs.map((v) => <Choice x={x} name="variant" v={v.title} on={v.id === first.id} out={v.free <= 0} attrs={{ value: v.id, ...prices(v), ...(v.free > 0 ? {} : { "data-out": "1" }) }} />)}</div></fieldset> : <input type="hidden" name="variant" value={first.id} />}
    {children}
    {d.any ? <div class="add">{!noqty && <Stepper x={x} />}<button class="btn">{add ?? t("أضف للسلة", "Add to cart")}</button><button class="btn ghost" name="now" value="1">{t("اطلب الآن", "Order now")}</button></div> : <p class="soldout">{t("خلص حاليًا.", "Sold out for now.")}</p>}
    <p class="err" role="alert" hidden></p></form>
  {gone.length > 0 && <details class="wait" open={!d.any}><summary>{d.any ? t("خيارك خلص؟ خبّروني لما يرجع", "Yours is sold out? Tell me when it is back") : t("خبّروني لما يرجع", "Tell me when it is back")}</summary><form method="post" action={go(x, "/wait")} data-ajax>{gone.length > 1 || d.any ? <select name="variant" aria-label={t("الخيار", "Option")}>{gone.map((v) => <option value={v.id}>{word(x.lang, v.title) || nameOf(x, p)}</option>)}</select> : <input type="hidden" name="variant" value={gone[0].id} />}<input name="phone" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" required placeholder={x.store.country === "PS" ? "0599 123 456" : "0791 234 567"} aria-label={t("رقم الهاتف", "Phone number")} /><button class="btn">{t("خبّروني", "Tell me")}</button><small>{t("رسالة وحدة بس، ورقمك ما بينستعمل لشي ثاني.", "One message only. Your number is used for nothing else.")}</small><p class="err" role="alert" hidden></p></form></details>}</>;
}
/** What buyers said. Every one comes from an order that was delivered, and the page says so. */
export function Reviews({ x, p, l }: { x: Ctx; p: Row; l: Row[] }) {
  const { t } = x; if (!l.length) return null;
  const part = (n: number) => Math.round((l.filter((r) => r.stars === n).length / l.length) * 100);
  return <section class="reviews" id="reviews"><header><h2>{t("شو حكوا اللي اشتروه", "What buyers say")}</h2><p class="avg"><b>{p.stars}</b><Stars x={x} n={p.stars} /><span>{t(`من ${p.votes} طلب تسلّم`, `from ${p.votes} delivered ${p.votes === 1 ? "order" : "orders"}`)}</span></p><ul class="split5">{[5, 4, 3, 2, 1].map((n) => <li><span>{n}</span><i class={vars(x, { part: `${part(n)}%` })}></i><small>{part(n)}%</small></li>)}</ul></header>
    <ul class="said5">{l.filter((r) => r.body || l.length < 6).slice(0, 24).map((r) => <li><Stars x={x} n={r.stars} />{r.body && <p>{r.body}</p>}<small><b>{r.name}</b> · {fmtDate(r.created_at, x.lang)}</small>{r.reply && <blockquote><b>{nameOf(x, x.set)}</b><p>{r.reply}</p></blockquote>}</li>)}</ul></section>;
}
/** One button that adds a product with no options, or opens the product when there is something to choose. */
export function Quick({ x, p, label, v }: { x: Ctx; p: Row; label?: Child; v?: Row }) {
  if (!v && p.variants > 1) return <a class="quick" href={to(x, p)}>{label ?? x.t("اختر", "Choose")}</a>;
  const out = (v ?? p).free <= 0;
  return <form method="post" action={go(x, "/cart")} data-ajax data-stay class="quickform"><input type="hidden" name="variant" value={v?.id ?? p.first_variant} /><button class="quick" disabled={out} aria-label={`${x.t("أضف للسلة", "Add to cart")}: ${nameOf(x, p)}${v?.title ? " " + v.title : ""}`}>{label ?? (out ? x.t("خلص", "Sold out") : x.t("أضف للسلة", "Add to cart"))}</button><p class="err" role="alert" hidden></p></form>;
}
export function Facts({ x, d }: { x: Ctx; d: ProductData }) {
  const { t } = x, { zone, first } = d;
  return <ul class="facts"><li>{t("بتدفع لما توصلك", "Pay when it arrives")}</li>{zone && <li>{t(`التوصيل ${nameOf(x, zone)} ${zone.fee ? cash(x, zone.fee) : "مجاني"}${zone.days ? `، خلال ${zone.days} أيام` : ""}`, `Delivery to ${nameOf(x, zone)}: ${zone.fee ? cash(x, zone.fee) : "free"}${zone.days ? `, within ${zone.days} days` : ""}`)}</li>}{first.free > 0 && first.free <= first.low_stock && <li>{t(`باقي ${first.free} في المخزن`, `${first.free} left in stock`)}</li>}</ul>;
}
export const PLACEHOLDER = { ar: "اكتب هون كيف بدأ متجرك، ومين وراه، وليش الناس بترجعلك. ثلاث جمل بتكفي. الزبائن ما بيشوفوا هالجزء قبل ما تكتبه.", en: "Write how your shop started, who is behind it and why people come back. Three sentences are enough. Buyers do not see this part until you write it." };
/** The story text, or in the owner's preview only, what to write there. Null hides the part from buyers. */
export const storyText = (x: Ctx, s: any) => L(x, s, "text") || (x.preview ? x.t(PLACEHOLDER.ar, PLACEHOLDER.en) : null);
export const source = (s: Extract<Section, { type: "products" }>, d: HomeData) => (s.cat ? d.all.filter((p) => p.cat_slug === s.cat) : s.source === "featured" && d.featured.length ? d.featured : s.source === "all" ? d.all : d.fresh).slice(0, s.count);
export const Faq = ({ x, s }: { x: Ctx; s: any }) => <>{pairs(L(x, s, "items")).map(([a, b]) => <details><summary>{a}</summary><p>{b}</p></details>)}</>;
const Keep = ({ x, d }: { x: Ctx; d: ListData }) => <>{d.cat && <input type="hidden" name="cat" value={d.cat} />}{d.q && <input type="hidden" name="q" value={d.q} />}{x.q && x.q.split("&").map((kv) => { const [k, v] = kv.split("="); return <input type="hidden" name={k} value={decodeURIComponent(v)} />; })}</>;
/** Order and filters in one form, so choosing one keeps the other. Works without scripts. */
export function Sorter({ x, d }: { x: Ctx; d: ListData }) {
  const { t } = x, f = d.filter, dec = decimals(x.store.currency), num = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v / 10 ** dec));
  return <form class="sorter"><Keep x={x} d={d} />
    {f && !x.q.endsWith("&sample=1") && <details class="filter"><summary class={f.used ? "on" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM8 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z" /></svg>{t("فلتر", "Filter")}{f.used > 0 && <b>{f.used}</b>}</summary><div class="fbox"><fieldset><legend>{t("السعر", "Price")}</legend><div class="fromto"><input name="min" inputmode="decimal" dir="ltr" value={num(f.min)} placeholder={t("من", "From")} aria-label={t("أقل سعر", "Lowest price")} /><input name="max" inputmode="decimal" dir="ltr" value={num(f.max)} placeholder={t("إلى", "To")} aria-label={t("أعلى سعر", "Highest price")} /></div></fieldset>
      {f.facets.map((g) => <fieldset><legend>{word(x.lang, g.name)}</legend><div class="chips">{g.values.map((v) => { const c = dot(v); return <label><input type="checkbox" name="o" value={v} checked={f.opts.includes(v)} /><span class={c && "hasdot"}>{c && <i class={vars(x, { dot: c })}></i>}{word(x.lang, v)}</span></label>; })}</div></fieldset>)}
      <label class="tick"><input type="checkbox" name="stock" value="1" checked={f.stock} /><span>{t("المتوفر بس", "In stock only")}</span></label><label class="tick"><input type="checkbox" name="sale" value="1" checked={f.sale} /><span>{t("عليه خصم", "On sale")}</span></label>
      <div class="fgo"><button class="btn">{t("اعرض النتائج", "Show results")}</button>{f.used > 0 && <a href={go(x, `/shop${d.cat ? `?cat=${encodeURIComponent(d.cat)}` : ""}`)}>{t("شيل الفلتر", "Clear")}</a>}</div></div></details>}
    <select name="sort" aria-label={t("الترتيب", "Sort")} data-submit>{[["new", t("الأحدث", "Newest")], ["best", t("الأكثر مبيعًا", "Best selling")], ["low", t("الأرخص أول", "Lowest price")], ["high", t("الأغلى أول", "Highest price")]].map(([v, l]) => <option value={v} selected={v === d.sort}>{l}</option>)}</select><noscript><button>{t("رتّب", "Sort")}</button></noscript></form>;
}
export const Nothing = ({ x }: { x: Ctx }) => <p class="empty">{x.t("ما لقينا شي بهالاسم. جرّب كلمة ثانية، أو", "Nothing by that name. Try another word, or")} <a href={go(x, "/shop")}>{x.t("شوف كل المنتجات", "see all products")}</a>.</p>;

// ── parts that several templates say in the same way ──
/** Currency pattern and decimals, for the few totals a page has to add up by itself before anything is in the basket. */
export const sums = (x: Ctx) => ({ "data-cur": cash(x, 0).replace("0", "{}"), "data-dec": String(decimals(x.store.currency)) });
/** Story, promises, questions, banner, contact and categories as plain text blocks. A template styles .said and may draw any of them itself. */
export function Said({ x, s }: { x: Ctx; s: Section }): Child {
  if (s.type === "story") { const text = storyText(x, s); return text && <section class={`said tale${s.image ? " withpic" : ""}`}><h2>{L(x, s, "title")}</h2><div><Paras text={text} /></div>{s.image && <Img x={x} src={s.image} />}</section>; }
  if (s.type === "promises") return <section class="said vows"><ul>{pairs(L(x, s, "items")).map(([a, b]) => <li><strong>{a}</strong>{b && <span>{b}</span>}</li>)}</ul></section>;
  if (s.type === "faq") return <section class="said faq"><h2>{L(x, s, "title")}</h2><div><Faq x={x} s={s} /></div></section>;
  if (s.type === "categories") return <nav class="said kinds" aria-label={L(x, s, "title")}>{x.cats.map((k) => <a href={go(x, `/shop?cat=${encodeURIComponent(k.slug)}`)}>{nameOf(x, k)}</a>)}</nav>;
  if (s.type === "banner") return <section class="said shout"><h2>{L(x, s, "title")}</h2><a class="btn" href={x.set.phone ? `tel:${x.set.phone}` : go(x, "/shop")}>{L(x, s, "button")}</a></section>;
  if (s.type === "contact") return <section class="said talk"><h2>{L(x, s, "title")}</h2><p class="reach"><Contact x={x} /></p></section>;
  return null;
}
