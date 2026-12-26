import type { Child } from "hono/jsx";
import type { Row } from "../../db.ts";
import { money } from "../../core/util.ts";
import { SECTION_NAMES, theme, type Section, type Theme } from "../../themes/index.ts";
import { asset, fontHref } from "../assets.ts";
import { Html, imageUrl, pick, whatsapp, type C, type Lang } from "../http.tsx";

export const I = {
  cart: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.2 11.5H6.2zM9 8V6.5a3 3 0 0 1 6 0V8" /></svg>,
  search: <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>,
  check: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>,
  phone: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h3.5l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5V18a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2z" /></svg>,
};
export const pairs = (s: string) => s.split("\n").map((l) => l.split("|").map((x) => x.trim())).filter((p) => p[0]);
const Paras = ({ text }: { text: string }) => <>{text.split(/\n+/).filter(Boolean).map((p) => <p>{p}</p>)}</>;
export { Paras };

export interface Ctx { c: C; lang: Lang; t: (a: string, e: string) => string; base: string; set: Row; store: Row; th: Theme; cartCount: number; cats: Row[]; preview: boolean; q: string }
export const cash = (x: Ctx, v: number) => money(v, x.store.currency, x.lang);

export function Layout(p: { x: Ctx; title?: string; desc?: string; image?: string; json?: object; noindex?: boolean; bare?: boolean; children?: Child }) {
  const { x } = p, { t, base, set, th } = x, name = pick(x.lang, set, "name"), title = p.title ? `${p.title} | ${name}` : `${name}${pick(x.lang, set, "tagline") ? " | " + pick(x.lang, set, "tagline") : ""}`;
  const link = (h: string) => base + h + x.q, other = x.lang === "ar" ? "en" : "ar";
  const wa = set.phone && whatsapp(set.phone, x.store.country, "");
  const note = pick(x.lang, set, "announcement");
  return <Html lang={x.lang} title={title} css={[fontHref(th.display), ...(th.body !== th.display ? [fontHref(th.body)] : []), asset("store.css"), `${base}/theme.css?t=${th.id}${x.preview ? "" : (set.accent ?? "").replace("#", "&a=")}`]} js={asset("store.js")}
    attrs={{ "data-head": th.head, "data-hero": th.hero, "data-card": th.card }}
    head={<><meta name="description" content={(p.desc || pick(x.lang, set, "tagline") || name).slice(0, 160)} /><meta property="og:title" content={title} />{p.noindex && <meta name="robots" content="noindex" />}
      {p.json && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(p.json).replace(/</g, "\\u003c") }}></script>}</>}>
    <a class="skip" href="#main">{t("انتقل للمحتوى", "Skip to content")}</a>
    {note && !p.bare && <div class="note">{note}</div>}
    <header class="head">
      <a class="brand" href={link("/")}>{set.logo ? <img src={imageUrl(set.logo, base, 480)} alt={name} /> : name}</a>
      {!p.bare && <><nav aria-label={t("الرئيسية", "Main")}><a href={link("/shop")}>{t("كل المنتجات", "All products")}</a>{x.cats.slice(0, 5).map((k) => <a href={link(`/shop?cat=${encodeURIComponent(k.slug)}`)}>{pick(x.lang, k, "name")}</a>)}</nav>
        <div class="tools"><form action={base + "/shop"} role="search"><input name="q" type="search" aria-label={t("ابحث عن منتج", "Search products")} placeholder={t("ابحث", "Search")} /><button aria-label={t("بحث", "Search")}>{I.search}</button></form>
          <a class="lang" href={`?lang=${other}`} lang={other}>{other === "en" ? "EN" : "ع"}</a>
          <a class="cart" href={link("/cart")} aria-label={t(`السلة، ${x.cartCount} قطع`, `Cart, ${x.cartCount} items`)}>{I.cart}<b>{x.cartCount}</b></a></div></>}
      {p.bare && set.phone && <a class="call" href={`tel:${set.phone}`}>{I.phone}<bdi dir="ltr">{set.phone}</bdi></a>}
    </header>
    <main id="main">{p.children}</main>
    <footer class="foot"><div><strong>{name}</strong><p>{pick(x.lang, set, "tagline")}</p></div>
      <div><a href={link("/shop")}>{t("كل المنتجات", "All products")}</a><a href={link("/page/delivery")}>{t("التوصيل والإرجاع", "Delivery and returns")}</a><a href={link("/page/privacy")}>{t("الخصوصية", "Privacy")}</a></div>
      <div>{set.phone && <a href={`tel:${set.phone}`}><bdi dir="ltr">{set.phone}</bdi></a>}{wa && <a href={wa} rel="noopener">{t("راسلنا واتساب", "WhatsApp us")}</a>}{set.email && <a href={`mailto:${set.email}`}>{set.email}</a>}{set.instagram && <a href={`https://instagram.com/${set.instagram}`} rel="noopener"><bdi>@{set.instagram}</bdi></a>}{set.address && <span>{set.address}</span>}{set.tax_number && <span>{t("الرقم الضريبي", "Tax number")}: <bdi>{set.tax_number}</bdi></span>}</div></footer>
  </Html>;
}

export function Price({ x, p }: { x: Ctx; p: Row }) {
  return <span class="price">{p.max_price > p.price && <small>{x.t("من", "from")} </small>}<b>{cash(x, p.price)}</b>{p.compare_at && <s>{cash(x, p.compare_at)}</s>}</span>;
}
export function Card({ x, p, h = 3 }: { x: Ctx; p: Row; h?: 2 | 3 }) {
  const name = pick(x.lang, p, "name"), out = p.free <= 0, H = h === 2 ? "h2" : "h3";
  return <article class={out ? "card out" : "card"}><a href={`${x.base}/p/${encodeURIComponent(p.slug)}${x.q}`}>
    <div class="pic"><img src={imageUrl(p.image, x.base, 480)} alt="" loading="lazy" width="400" height="400" />{out ? <span class="tag">{x.t("نفد", "Sold out")}</span> : p.compare_at && <span class="tag sale">{x.t("خصم", "Sale")} {Math.round((1 - p.price / p.compare_at) * 100)}%</span>}</div>
    <div class="info"><H>{name}</H><Price x={x} p={p} /></div></a></article>;
}
export interface HomeData { featured: Row[]; fresh: Row[]; cats: Row[] }
export function Sections({ x, sections, data }: { x: Ctx; sections: Section[]; data: HomeData }) {
  const { t, lang, base } = x, L = (s: any, f: string) => pick(lang, s, f), go = (h: string) => base + h + x.q;
  return <>{sections.map((s, i) => {
    const title = "title_ar" in s ? L(s, "title") : "";
    switch (s.type) {
      case "hero": return <section class="hero"><div class="txt">{i === 0 ? <h1>{title}</h1> : <h2>{title}</h2>}<p>{L(s, "text")}</p><a class="btn" href={go("/shop")}>{L(s, "button") || t("تسوّق الآن", "Shop now")}</a></div><div class="art"><img src={x.th.hero === "stack" ? imageUrl(s.image, base).replace("/art/", "/art/wide-") : imageUrl(s.image, base)} alt="" width="400" height="400" /></div></section>;
      case "products": { const list = (s.source === "featured" && data.featured.length ? data.featured : data.fresh).slice(0, s.count); return list.length ? <section class="wrap"><div class="row"><h2>{title}</h2><a href={go("/shop")}>{t("شوف الكل", "See all")}</a></div><div class="grid">{list.map((p) => <Card x={x} p={p} />)}</div></section> : null; }
      case "categories": return data.cats.length ? <section class="wrap"><h2>{title}</h2><div class="cats">{data.cats.map((k) => <a href={go(`/shop?cat=${encodeURIComponent(k.slug)}`)}><img src={imageUrl(k.image, base, 480)} alt="" loading="lazy" width="400" height="400" /><span>{L(k, "name")}</span></a>)}</div></section> : null;
      // Until the owner writes it, buyers never see an unfinished part. The owner's preview shows what to write.
      case "story": return !L(s, "text") && !x.preview ? null : <section class="story"><div class="art"><img src={imageUrl(s.image, base)} alt="" loading="lazy" width="400" height="400" /></div><div class="txt"><h2>{title}</h2><Paras text={L(s, "text") || t("اكتب هون كيف بدأ متجرك، ومين وراه، وليش الناس بترجعلك. ثلاث جمل بتكفي. الزبائن ما بيشوفوا هالجزء قبل ما تكتبه.", "Write how your shop started, who is behind it and why people come back. Three sentences are enough. Buyers do not see this part until you write it.")} /></div></section>;
      case "promises": return <section class="why wrap"><ul>{pairs(L(s, "items")).map(([a, b]) => <li>{I.check}<div><strong>{a}</strong>{b && <span>{b}</span>}</div></li>)}</ul></section>;
      case "banner": return <section class="banner"><h2>{title}</h2><a class="btn" href={x.set.phone ? `tel:${x.set.phone}` : go("/shop")}>{L(s, "button")}</a></section>;
      case "faq": return <section class="wrap faq"><h2>{title}</h2>{pairs(L(s, "items")).map(([a, b]) => <details><summary>{a}</summary><p>{b}</p></details>)}</section>;
      case "contact": return <section class="wrap contact"><h2>{title}</h2><p>{x.set.phone && <a href={`tel:${x.set.phone}`}><bdi dir="ltr">{x.set.phone}</bdi></a>} {x.set.email && <a href={`mailto:${x.set.email}`}>{x.set.email}</a>} {x.set.address}</p></section>;
    }
  })}</>;
}
export { SECTION_NAMES, theme };

/** The order form. Same fields in the cart checkout and on sales pages: name, phone, area, address. */
export function OrderFields({ x, zones, v = {} }: { x: Ctx; zones: Row[]; v?: Record<string, string> }) {
  const { t } = x;
  return <>
    <label>{t("الاسم", "Name")}<input name="name" required maxlength={120} autocomplete="name" value={v.name} /></label>
    <label>{t("رقم الهاتف", "Phone number")}<input name="phone" required type="tel" inputmode="tel" autocomplete="tel" dir="ltr" placeholder={x.store.country === "PS" ? "0599 123 456" : "0791 234 567"} value={v.phone} /><small>{t("بنتصل فيك لتأكيد الطلب.", "We call you to confirm the order.")}</small></label>
    <fieldset class="zones"><legend>{t("منطقة التوصيل", "Delivery area")}</legend>{zones.map((z, i) => <label class="pickone"><input type="radio" name="zone" value={z.id} required checked={i === 0} data-fee={z.fee} data-free={z.free_over ?? ""} /><span>{pick(x.lang, z, "name")}{z.days && <small> {t(`خلال ${z.days} أيام`, `within ${z.days} days`)}</small>}</span><b>{z.fee ? cash(x, z.fee) : t("مجاني", "Free")}</b></label>)}</fieldset>
    <label>{t("العنوان بالتفصيل", "Full address")}<textarea name="address" required rows={2} maxlength={300} autocomplete="street-address" placeholder={t("المدينة، الحي، الشارع، رقم البناية", "City, area, street, building")}>{v.address}</textarea></label>
    <div class="trap" aria-hidden="true"><label>Website<input name="website" tabindex={-1} autocomplete="off" /></label></div>
  </>;
}
