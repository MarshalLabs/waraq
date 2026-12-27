/** Subh. Nobody asks for a serum, they ask what to do in the morning. The page is one day: the sky moves from morning to night, and the bottles stand in the order they are used. */
import type { Row } from "../../db.ts";
import { BigPrice, Brand, Buy, CartLink, Contact, Facts, I, Img, L, LangLink, Legal, Links, Menu, Nothing, Paras, Price, Quick, Said, SearchBox, Sorter, cash, nameOf, num, sizeOf, source, spec, sums, to, vars, type Ctx, type Skin } from "../kit.tsx";

const SKIN = [["عادية", "normal"], ["دهنية", "oily"], ["جافة", "dry"], ["حساسة", "sensitive"]];
const at = (p: Row, when: "am" | "pm") => { const w = String(p.specs?.when ?? "").toLowerCase(); return !/gift|هدي/.test(w) && (!w || /both|الاثنين|كل/.test(w) || (when === "am" ? /صبح|صباح|morning/.test(w) : /ليل|مساء|night/.test(w))); };
/** Bottles keep their real size beside each other, as long as the pictures were taken from one distance. */
const tall = (x: Ctx, p: Row, tallest: number) => vars(x, { h: `${Math.round(Math.max(34, (sizeOf(p.image)[1] / tallest) * 100))}%` });
function Shelf({ x, list, when, title, clock }: { x: Ctx; list: Row[]; when: "am" | "pm"; title: string; clock: string }) {
  const ls = list.filter((p) => p.image && at(p, when)).sort((a, b) => (num(a, "step") ?? 99) - (num(b, "step") ?? 99)).slice(0, 6), top = Math.max(1, ...ls.map((p) => sizeOf(p.image)[1])), sum = ls.reduce((s, p) => s + p.price, 0), wait = ls.reduce((s, p) => s + (num(p, "wait") ?? 1), 0);
  return ls.length > 0 && <section class={`day ${when}`} data-routine {...sums(x)}><header><p class="clock" aria-hidden="true"><bdi dir="ltr">{clock}</bdi></p><h2>{title}</h2><p>{x.t(`${ls.length} خطوات، ${wait} دقايق.`, `${ls.length} steps, ${wait} minutes.`)}</p></header>
    <ol>{ls.map((p, i) => <li data-skin={String(p.specs?.skin ?? "")} data-price={p.price} data-v={p.variants > 1 ? "" : p.first_variant}><a href={to(x, p)}><span class={p.cut ? `up ${tall(x, p, top)}` : "up flat"}><Img x={x} src={p.image} sizes="(max-width:899px) 60vw, 18vw" now={when === "am"} /></span><i>{i + 1}</i><strong>{nameOf(x, p)}</strong><small>{spec(x, p, "amount")}</small></a><p><b>{cash(x, p.price)}</b><Quick x={x} p={p} label={I.plus} /></p></li>)}</ol>
    <div class="whole"><p><span>{when === "am" ? x.t("روتين الصبح كامل", "The full morning") : x.t("روتين الليل كامل", "The full night")}</span> <b data-daysum>{cash(x, sum)}</b></p><button type="button" class="btn" data-takeday>{x.t("خذهم كلهم", "Take them all")}</button></div></section>;
}
const Bottle = ({ x, p, h = "h2" }: { x: Ctx; p: Row; h?: "h2" | "h3" }) => { const H = h; return <li><a href={to(x, p)}><span class={p.cut ? "pane" : "pane flat"}><Img x={x} src={p.image} sizes="(max-width:899px) 50vw, 25vw" /></span><H>{nameOf(x, p)}</H><small>{spec(x, p, "does")}</small></a><p><Price x={x} p={p} /><Quick x={x} p={p} label={I.plus} /></p></li>; };

export const subh: Skin = {
  Head: ({ x }) => <header class="mast"><Brand x={x} /><nav aria-label={x.t("الرئيسية", "Main")}><Links x={x} n={4} /></nav><div class="tools"><LangLink x={x} /><CartLink x={x} /><Menu x={x} /></div></header>,
  Foot: ({ x }) => <footer class="foot"><Brand x={x} /><p>{L(x, x.set, "tagline")}</p><div><Contact x={x} /></div><div><Legal x={x} /></div></footer>,
  home: (x, sections, d) => {
    let used = false;
    return sections.map((s) => {
      if (s.type === "hero") { const H = used ? "h2" : "h1"; used = true; return <><section class="ask"><H>{L(x, s, "title")}</H><p>{L(x, s, "text")}</p><fieldset data-skins><legend class="skip2">{x.t("نوع البشرة", "Skin type")}</legend>{SKIN.map(([a, e], i) => <label><input type="radio" name="skin" value={e} checked={!i} /><span>{x.t(a, e[0].toUpperCase() + e.slice(1))}</span></label>)}</fieldset></section><Shelf x={x} list={d.all} when="am" title={x.t("الصبح", "Morning")} clock="7:00" /><Shelf x={x} list={d.all} when="pm" title={x.t("الليل", "Night")} clock="10:30" /></>; }
      if (s.type === "products") return <section class="rack1"><h2>{L(x, s, "title")}</h2><ul class="bottles">{source(s, d).map((p) => <Bottle x={x} p={p} h="h3" />)}</ul></section>;
      return <Said x={x} s={s} />;
    });
  },
  list: (x, d) => <section class="rack1"><header><h1>{d.title}</h1><div><SearchBox x={x} value={d.q} /><Sorter x={x} d={d} /></div></header>{d.list.length ? <ul class="bottles">{d.list.map((p) => <Bottle x={x} p={p} />)}</ul> : <Nothing x={x} />}</section>,
  product: (x, d) => {
    const { p, first } = d, am = at(p, "am"), pm = at(p, "pm"), step = num(p, "step"), rows = [["does", x.t("شو بتعمل", "What it does")], ["amount", x.t("قدّيش بتحط", "How much")], ["star", x.t("المادة الفعّالة", "Active ingredient")]].map(([k, l]) => [l, spec(x, p, k)]).filter(([, v]) => v);
    return <><article class={`one ${am && pm ? "" : am || !pm ? "am" : "pm"}`}><div class={p.cut ? "pane" : "pane flat"}><Img x={x} src={p.image} alt={nameOf(x, p)} sizes="(max-width:899px) 80vw, 40vw" now /></div><div class="about">{(am || pm) && <p class="whenis">{step && <b>{x.t(`الخطوة ${step}`, `Step ${step}`)}</b>} {am && pm ? x.t("الصبح والليل", "Morning and night") : am ? x.t("الصبح", "Morning") : x.t("الليل", "Night")}</p>}<h1>{nameOf(x, p)}</h1><BigPrice x={x} v={first} /><div class="body"><Paras text={L(x, p, "body")} /></div>{rows.length > 0 && <dl class="how1">{rows.map(([a, b]) => <><dt>{a}</dt><dd>{b}</dd></>)}</dl>}<Buy x={x} d={d} /><Facts x={x} d={d} /></div></article>
      {d.more.length > 0 && <section class="rack1"><h2>{x.t("وبعدها؟", "And after it?")}</h2><ul class="bottles">{d.more.slice(0, 4).map((m) => <Bottle x={x} p={m} h="h3" />)}</ul></section>}</>;
  },
};
