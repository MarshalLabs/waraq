import type { Child } from "hono/jsx";
import { raw } from "hono/html";
import { randomInt } from "node:crypto";
import type { Row } from "../../db.ts";
import { type HomeData, I, Img, Brand, cash, go, nameOf, pick, readable, vars, type Ctx, type Skin } from "../../themes/kit.tsx";
import { asset, fontHref } from "../assets.ts";
import { Html, imageUrl } from "../http.tsx";
import { config } from "../../config.ts";
import { lookCss, sectionCss } from "../../themes/look.ts";
import { OWN } from "../../themes/elements.ts";
import type { Part, Section } from "../../themes/index.ts";
import { Shared } from "./parts.tsx";
import { oud } from "../../themes/skins/oud.tsx";
import { rukn } from "../../themes/skins/rukn.tsx";
import { waraq } from "../../themes/skins/waraq.tsx";
import { bunn } from "../../themes/skins/bunn.tsx";
import { dahab } from "../../themes/skins/dahab.tsx";
import { khudra } from "../../themes/skins/khudra.tsx";
import { jumla } from "../../themes/skins/jumla.tsx";
import { haraka } from "../../themes/skins/haraka.tsx";
import { zayy } from "../../themes/skins/zayy.tsx";
import { hala } from "../../themes/skins/hala.tsx";
import { subh } from "../../themes/skins/subh.tsx";
import { jihaz } from "../../themes/skins/jihaz.tsx";

export const SKINS: Record<string, Skin> = { oud, rukn, waraq, bunn, dahab, khudra, jumla, haraka, zayy, hala, subh, jihaz };
export const skin = (x: Ctx) => SKINS[x.th.id];

/** On a phone the four things a buyer needs stay under the thumb. Haraka has its own bar, and product pages show the buying bar there. */
const Dock = ({ x, at }: { x: Ctx; at: string }) => <nav class="dock" aria-label={x.t("تنقّل سريع", "Quick links")}>
  <a href={go(x, "/")} aria-current={at === "home" ? "page" : undefined}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z" /></svg>{x.t("الرئيسية", "Home")}</a>
  <a href={go(x, "/shop")} aria-current={at === "list" ? "page" : undefined}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z" /></svg>{x.t("المنتجات", "Products")}</a>
  <a href={go(x, "/shop")} data-find>{I.search}{x.t("بحث", "Search")}</a>
  <a href={go(x, "/cart")} data-cart>{I.cart}{x.t("السلة", "Cart")}<b data-count hidden={!x.cartCount}>{x.cartCount}</b></a></nav>;
/** `bare` pages (order form, order, sales page) keep only the logo and the phone number, so nothing pulls the buyer away. */
export function Layout(p: { x: Ctx; title?: string; desc?: string; json?: object; noindex?: boolean; bare?: boolean; page: string; children?: Child }) {
  const { x } = p, { t, set, th } = x, name = nameOf(x, set), tag = pick(x.lang, set, "tagline"), title = p.title ? `${p.title} | ${name}` : `${name}${tag ? " | " + tag : ""}`, S = skin(x);
  const note = pick(x.lang, set, "announcement");
  // The page is made first, because its parts add the checked sizes and colours that go in the head.
  const body = String(<>
    <a class="skip" href="#main">{t("انتقل للمحتوى", "Skip to content")}</a>
    {p.bare ? <header class="barehead"><Brand x={x} />{set.phone && <a class="call" href={`tel:${set.phone}`}><bdi dir="ltr">{set.phone}</bdi></a>}</header> : <>{note && <div class="note"><p>{note}</p></div>}<div id="top"><S.Head x={x} /></div></>}
    <main id="main">{p.children}</main>
    {p.bare ? <footer class="barefoot"><a href={x.base + "/page/delivery"}>{t("التوصيل والإرجاع", "Delivery and returns")}</a><a href={x.base + "/page/privacy"}>{t("الخصوصية", "Privacy")}</a></footer> : <><S.Foot x={x} />{p.page !== "product" && p.page !== "cart" && th.id !== "haraka" && <Dock x={x} at={p.page} />}</>}</>);
  const { look } = x;
  const style = [...x.rules].map(([css, k]) => `.${k}{${css}}`).join("") , dressed = x.dress.join("") + lookCss(th.id, look, th);
  return <Html lang={x.lang} title={title} bar={look.pop ?? look.bg ?? th.bar} nonce={x.c.get("nonce")} style={style} body={`t-${th.id} pg-${p.page}`}
    css={[...new Set([look.head ?? th.fonts[0], look.text ?? th.fonts[1]])].map(fontHref).concat(asset("store.css"), asset(`t-${th.id}.css`), ...(p.page === "sale" ? [asset("sale.css")] : []))} attrs={x.preview ? { "data-panel": new URL(config.origin).origin } : undefined} js={[asset("store.js"), ...(x.preview ? [asset("studio.js")] : []), ...(th.js ? [asset(`t-${th.id}.js`)] : [])]}
    head={<>{(dressed || x.preview) && <style nonce={x.c.get("nonce")} id="look">{raw(dressed)}</style>}<meta name="description" content={(p.desc || tag || name).slice(0, 160)} /><meta property="og:title" content={title} />{p.noindex && <meta name="robots" content="noindex" />}
      {p.json && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(p.json).replace(/</g, "\\u003c") }}></script>}</>}>{raw(body)}</Html>;
}

/** The first page. The template draws its own parts, the shared ones come from one place, and each sits in a wrapper the owner can dress. */
export function Home({ x, sections, d }: { x: Ctx; sections: Section[]; d: HomeData }) {
  const shared = (s: Section) => !OWN.includes(s.type), own = skin(x).home(x, sections.filter((s) => !shared(s)), d); let k = 0;
  return <Dressed x={x} sections={sections} draw={(s) => (shared(s) ? Shared({ x, s: s as Part }) : own[k++])} />;
}
/** Puts each part in its wrapper and adds the owner's colours for it. The number on the wrapper is how the studio finds it. */
export const Dressed = ({ x, sections, draw }: { x: Ctx; sections: Section[]; draw: (s: Section) => Child }) => <>{sections.map((s, i) => { const part = draw(s); x.dress.push(sectionCss(i, s.look, x.look.ink ?? x.th.ink)); return part && <div class={`sct s${i} is-${s.type}`} data-sec={i}>{part}</div>; })}</>;

/** The order form. Same fields in the cart checkout and on sales pages: name, phone, area, address. */
export function OrderFields({ x, zones, v = {}, keep }: { x: Ctx; zones: Row[]; v?: Record<string, string>; keep?: boolean }) {
  const { t } = x, k = `w${randomInt(1e6)}`;
  return <>
    <label>{t("الاسم", "Name")}<input name="name" required maxlength={120} autocomplete="name" value={v.name} /></label>
    <label>{t("رقم الهاتف", "Phone number")}<input name="phone" required type="tel" inputmode="tel" autocomplete="tel" dir="ltr" placeholder={x.store.country === "PS" ? "0599 123 456" : "0791 234 567"} value={v.phone} /><small>{keep ? t("بنتصل فيك لتأكيد الطلب. وبنحفظ سلتك مع رقمك، عشان ترجعلها إذا انقطعت.", "We call you to confirm the order. We keep your basket with your number, so you can come back to it.") : t("بنتصل فيك لتأكيد الطلب.", "We call you to confirm the order.")}</small></label>
    <fieldset class="zones"><legend>{t("منطقة التوصيل", "Delivery area")}</legend>{zones.map((z, i) => <label class="pickone"><input type="radio" name="zone" value={z.id} required checked={i === 0} data-fee={z.fee} data-free={z.free_over ?? ""} /><span>{pick(x.lang, z, "name")}{z.days && <small> {t(`خلال ${z.days} أيام`, `within ${z.days} days`)}</small>}</span><b>{z.fee ? cash(x, z.fee) : t("مجاني", "Free")}</b></label>)}</fieldset>
    <label>{t("العنوان بالتفصيل", "Full address")}<textarea name="address" required rows={2} maxlength={300} autocomplete="street-address" placeholder={t("المدينة، الحي، الشارع، رقم البناية", "City, area, street, building")}>{v.address}</textarea></label>
    <div class="trap" aria-hidden="true"><label for={k}>Website</label><input id={k} name="website" tabindex={-1} autocomplete="off" /></div>
  </>;
}
/** Cash first, because that is how most people here pay. The others appear only when the shop set them up. */
export function PayWays({ x, card }: { x: Ctx; card: boolean }) {
  const { t, set } = x; if (!card && !set.transfer_note) return null;
  return <fieldset class="zones"><legend>{t("طريقة الدفع", "Payment")}</legend><label class="pickone"><input type="radio" name="payment" value="cod" checked /><span>{t("نقدًا عند الاستلام", "Cash on delivery")}<small> {t("ادفع بعد ما تشوف طلبك", "Pay after you see your order")}</small></span></label>{card && <label class="pickone"><input type="radio" name="payment" value="card" /><span>{t("بطاقة فيزا أو ماستركارد", "Visa or Mastercard")}<small> {t("بصفحة الدفع الآمنة", "On the secure payment page")}</small></span></label>}{set.transfer_note && <label class="pickone"><input type="radio" name="payment" value="transfer" /><span>{t("تحويل بنكي أو كليك", "Bank or CliQ transfer")}<small> {t("التفاصيل بتظهر بعد الطلب", "Details appear after you order")}</small></span></label>}</fieldset>;
}
export { Img, imageUrl, vars };
