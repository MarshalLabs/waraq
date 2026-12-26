/** Khudra. A weekly shop is thirty small decisions, so nothing here opens a page: tap plus, watch the basket fill, finish. */
import type { Child } from "hono/jsx";
import type { Row } from "../../db.ts";
import { Brand, BigPrice, Buy, CartLink, Contact, Facts, Faq, I, Img, L, Legal, Menu, Nothing, Paras, Price, Quick, SearchBox, Stepper, go, nameOf, off, pairs, source, spec, storyText, tint, to, type Ctx, type Skin } from "../kit.tsx";

const Item = ({ x, p }: { x: Ctx; p: Row }) => {
  const one = p.variants === 1, unit = spec(x, p, "unit");
  return <article class={`item ${tint(x, p, "#eef0e6")}${p.free <= 0 ? " out" : ""}`}><a class={p.cut ? "pic" : "pic pile"} href={to(x, p)}><Img x={x} src={p.image} sizes="(max-width:700px) 44vw, 210px" />{off(p) > 0 && <b class="cutoff"><bdi>{off(p)}%-</bdi></b>}</a>
    <h3>{nameOf(x, p)}</h3><p class="unit">{unit}</p><Price x={x} p={p} />
    {p.free <= 0 ? <span class="gone">{x.t("خلص اليوم", "Gone for today")}</span> : one ? <><Stepper x={x} name="q" value={0} min={0} attrs={{ "data-set": p.first_variant }} /><noscript><Quick x={x} p={p} /></noscript></> : <Quick x={x} p={p} />}</article>;
};
const Basket = ({ x }: { x: Ctx }) => <aside class="basket" data-basket aria-live="polite"><h2>{x.t("سلتك", "Your basket")}</h2><p class="none">{x.t("فاضية. اكبس + على أي شي.", "Empty. Tap + on anything.")}</p><ul></ul><div class="free" hidden><i></i><span data-left={x.t("باقي {} والتوصيل علينا", "{} more and delivery is free")} data-done={x.t("التوصيل علينا", "Delivery is free")}></span></div><a class="btn wide" href={go(x, "/checkout")} hidden>{x.t("كمّل الطلب", "Finish the order")} <b data-sumtext></b></a></aside>;
const Market = ({ x, groups, on, top }: { x: Ctx; groups: [Row | null, Row[]][]; on?: string; top?: Child }) => <div class="market"><nav class="aisles" aria-label={x.t("الأقسام", "Categories")}>{x.cats.map((k) => <a href={groups.length > 1 ? `#k-${k.slug}` : go(x, `/shop?cat=${encodeURIComponent(k.slug)}`)} aria-current={on === k.slug ? "page" : undefined}><Img x={x} src={k.image} sizes="60px" /><span>{nameOf(x, k)}</span></a>)}</nav>
  <div class="stands">{top}{groups.map(([k, ls]) => <section id={k ? `k-${k.slug}` : undefined}>{k && <h2>{nameOf(x, k)}</h2>}<div class="stand">{ls.map((p) => <Item x={x} p={p} />)}</div></section>)}</div><Basket x={x} /></div>;
const byCat = (x: Ctx, ls: Row[]): [Row | null, Row[]][] => { const g = x.cats.map((k): [Row | null, Row[]] => [k, ls.filter((p) => p.category_id === k.id)]).filter(([, l]) => l.length), rest = ls.filter((p) => !x.cats.some((k) => k.id === p.category_id)); return rest.length ? [...g, [null, rest]] : g; };

export const khudra: Skin = {
  Head: ({ x }) => <header class="awning"><Brand x={x} /><SearchBox x={x} hint={x.t("بندورة، رز، شاي…", "Tomatoes, rice, tea…")} />{x.set.phone && <a class="call" href={`tel:${x.set.phone}`}>{I.phone}<bdi dir="ltr">{x.set.phone}</bdi></a>}<CartLink x={x} /><Menu x={x} /></header>,
  Foot: ({ x }) => <><footer class="foot"><Brand x={x} /><p>{L(x, x.set, "tagline")}</p><div><Contact x={x} /></div><div><Legal x={x} /></div></footer><a class="bar" href={go(x, "/checkout")} data-bar hidden><b data-count>0</b><span>{x.t("كمّل الطلب", "Finish the order")}</span><strong data-sumtext></strong></a></>,
  home: (x, sections, d) => {
    let h1 = false;
    return <>{sections.map((s) => {
      if (s.type === "hero") { h1 = true; const deals = d.all.filter((p) => p.cut && p.free > 0).slice(0, 3); return <section class="call1"><div><h1>{L(x, s, "title")}</h1><p>{L(x, s, "text")}</p></div>{deals.map((p, i) => <a class={`fly f${i}`} href={to(x, p)} tabindex={-1} aria-hidden="true"><Img x={x} src={p.image} sizes="30vw" now /></a>)}</section>; }
      if (s.type === "products") return <Market x={x} groups={byCat(x, source(s, d))} top={!h1 && <h1 class="skip2">{L(x, s, "title")}</h1>} />;
      if (s.type === "promises") return <section class="cards">{pairs(L(x, s, "items")).map(([a, b]) => <p><strong>{a}</strong><span>{b}</span></p>)}</section>;
      if (s.type === "story") { const text = storyText(x, s); return text && <section class="wrap narrow talk"><h2>{L(x, s, "title")}</h2><Paras text={text} /></section>; }
      if (s.type === "faq") return <section class="wrap narrow faq"><h2>{L(x, s, "title")}</h2><Faq x={x} s={s} /></section>;
      if (s.type === "categories") return null; // the aisles are always beside the stands
      if (s.type === "banner") return <section class="wrap narrow talk"><h2>{L(x, s, "title")}</h2><a class="btn" href={x.set.phone ? `tel:${x.set.phone}` : go(x, "/shop")}>{L(x, s, "button")}</a></section>;
      return <section class="wrap narrow talk"><h2>{L(x, s, "title")}</h2><p class="reach"><Contact x={x} /></p></section>;
    })}</>;
  },
  list: (x, d) => d.list.length ? <Market x={x} on={d.cat} groups={d.cat || d.q ? [[null, d.list]] : byCat(x, d.list)} top={<h1 class="lt">{d.title}</h1>} /> : <div class="wrap"><h1>{d.title}</h1><Nothing x={x} /></div>,
  product: (x, d) => {
    const { p, first } = d;
    return <><article class={`solo ${tint(x, p, "#eef0e6")}`}><div class={p.cut ? "pic" : "pic pile"}><Img x={x} src={p.image} alt={nameOf(x, p)} sizes="50vw" now /></div><div class="about"><h1>{nameOf(x, p)}</h1><p class="unit">{spec(x, p, "unit")}</p><BigPrice x={x} v={first} /><Paras text={L(x, p, "body")} /><Buy x={x} d={d} /><Facts x={x} d={d} /></div></article>
      {d.more.length > 0 && <section class="plus"><h2>{x.t("وشو معها؟", "And with it?")}</h2><div class="stand">{d.more.slice(0, 6).map((m) => <Item x={x} p={m} />)}</div></section>}</>;
  },
};
