/** Dahab. Jewellery hangs. Every piece comes down from the top of the page on its own chain, with nothing around it, and its price is explained. */
import type { Row } from "../../db.ts";
import { Brand, Buy, BigPrice, CartLink, Contact, Facts, Faq, Img, L, LangLink, Legal, Links, Menu, Nothing, Paras, SearchBox, Sorter, cash, go, nameOf, num, pairs, pics, sizeOf, source, spec, storyText, to, vars, type Ctx, type ProductData, type Skin } from "../kit.tsx";
import { decimals } from "../../core/util.ts";

/** Necklaces are photographed with their chain running out of the picture, so they start at the very top. Everything else gets a thread. */
const tall = (p: Row) => { const [w, h] = sizeOf(p.image); return h / w > 1.55; };
const DROP = [0, 34, 12, 48, 22, 6, 40, 18]; // how far down each piece hangs, in percent of the thread
const Hang = ({ x, p, i, w, now }: { x: Ctx; p: Row; i: number; w: number; now?: boolean }) => { const t = tall(p); return <a class={`hang ${t ? "chain" : "thread"} ${vars(x, { d: `${DROP[i % DROP.length]}%`, w: `${w}%`, s: `${(5 + (i % 3) * 0.7).toFixed(1)}s`, l: `${(-i * 1.3).toFixed(1)}s` })}`} href={to(x, p)}><span class="swing"><Img x={x} src={p.image} sizes="(max-width:800px) 60vw, 26vw" now={now} /></span><span class="tag"><strong>{nameOf(x, p)}</strong><span>{cash(x, p.price)}</span></span></a>; };
const width = (p: Row) => (tall(p) ? 100 : sizeOf(p.image)[0] > sizeOf(p.image)[1] ? 74 : 58);

/** Weight × gram price + workmanship. The gram price is what remains, so the three lines always add up to the real price. */
function Sum({ x, d }: { x: Ctx; d: ProductData }) {
  const w = num(d.p, "weight"), m = num(d.p, "making"), k = num(d.p, "karat"), u = 10 ** decimals(x.store.currency); if (!w || !m || m * u >= d.first.price) return null;
  const gram = Math.round((d.first.price - m * u) / w), gold = d.first.price - m * u;
  return <section class="sum3"><h2>{x.t("من وين إجا السعر؟", "Where does the price come from?")}</h2><dl><div><dt>{x.t(`${w} غرام دهب${k ? ` عيار ${k}` : ""}`, `${w} grams of${k ? ` ${k} karat` : ""} gold`)}<small>{x.t("سعر الغرام مع الحجر", "Per gram, stone included")} {cash(x, gram)}</small></dt><dd>{cash(x, gold)}</dd></div><div><dt>{x.t("المصنعية", "Workmanship")}<small>{x.t("شغل الصايغ", "The goldsmith's work")}</small></dt><dd>{cash(x, m * u)}</dd></div><div class="t"><dt>{x.t("السعر", "Price")}</dt><dd>{cash(x, d.first.price)}</dd></div></dl></section>;
}
/** A ring laid on the screen. The person matches the circle to it; a bank card sets the true scale first. */
const Sizer = ({ x }: { x: Ctx }) => <details class="sizer"><summary>{x.t("ما بعرف مقاسي", "I don't know my size")}</summary><div data-sizer>
  <p>{x.t("1. حط أي بطاقة بنك على المستطيل، وحرّك الخط لحد ما يصير بعرضها.", "1. Lay any bank card on the rectangle and move the slider until the width matches.")}</p><input type="range" min="200" max="460" value="324" data-card aria-label={x.t("عرض البطاقة", "Card width")} /><i class="card"></i>
  <p>{x.t("2. حط خاتم بيناسبك على الدائرة، وحرّك الخط لحد ما تختفي تحت حافته من جوّا.", "2. Lay a ring that fits on the circle and move the slider until the circle fills the inside of the ring.")}</p><input type="range" min="46" max="66" value="54" data-ring aria-label={x.t("قياس الخاتم", "Ring size")} /><i class="ring"></i><p><strong>{x.t("مقاسك", "Your size")} <b data-size>54</b></strong></p></div></details>;

export const dahab: Skin = {
  Head: ({ x }) => <header class="thin"><Brand x={x} /><nav aria-label={x.t("الرئيسية", "Main")}><Links x={x} n={4} /></nav><div class="tools"><LangLink x={x} /><CartLink x={x} word /><Menu x={x} /></div></header>,
  Foot: ({ x }) => <footer class="foot"><nav><Links x={x} n={6} /></nav><div><Contact x={x} /></div><div><Legal x={x} /></div></footer>,
  home: (x, sections, d) => {
    let h1 = false;
    return <>{sections.map((s, n) => {
      if (s.type === "products") { const ls = source(s, d); return ls.length > 0 && <section class={n ? "row again" : "row"} aria-label={L(x, s, "title")}>{ls.map((p, i) => <Hang x={x} p={p} i={i} w={width(p)} now={n === 0 && i < 4} />)}</section>; }
      if (s.type === "hero") { const H = h1 ? "h2" : "h1"; h1 = true; return <section class="line1"><H>{L(x, s, "title")}</H><p>{L(x, s, "text")}</p><a class="btn" href={go(x, "/shop")}>{L(x, s, "button")}</a></section>; }
      if (s.type === "story") {
        const text = storyText(x, s), p = d.all.find((a) => num(a, "weight") && num(a, "making") && tall(a)); if (!text) return null;
        return <section class="scale">{p && <a class="piece" href={to(x, p)}><Img x={x} src={p.image} sizes="40vw" /></a>}<div><h2>{L(x, s, "title")}</h2><Paras text={text} />{p && <ul class="tri"><li><b>{num(p, "weight")}</b><span>{x.t("غرام", "grams")}</span></li><li><b>{num(p, "karat")}</b><span>{x.t("عيار", "karat")}</span></li><li><b>{num(p, "making")}</b><span>{x.t("مصنعية", "workmanship")}</span></li></ul>}</div></section>;
      }
      if (s.type === "categories") return <nav class="names" aria-label={L(x, s, "title")}>{x.cats.map((k) => <a href={go(x, `/shop?cat=${encodeURIComponent(k.slug)}`)}>{nameOf(x, k)}</a>)}</nav>;
      if (s.type === "faq") return <section class="wrap narrow faq"><h2>{L(x, s, "title")}</h2><Faq x={x} s={s} /></section>;
      if (s.type === "promises") return <section class="vows">{pairs(L(x, s, "items")).map(([a, b]) => <p><strong>{a}</strong> {b}</p>)}</section>;
      if (s.type === "banner") return <section class="line1"><h2>{L(x, s, "title")}</h2><a class="btn" href={x.set.phone ? `tel:${x.set.phone}` : go(x, "/shop")}>{L(x, s, "button")}</a></section>;
      return <section class="line1"><h2>{L(x, s, "title")}</h2><p class="reach"><Contact x={x} /></p></section>;
    })}</>;
  },
  list: (x, d) => <>{d.list.length ? <section class="row all">{d.list.map((p, i) => <Hang x={x} p={p} i={i} w={width(p)} now={i < 4} />)}</section> : <Nothing x={x} />}<header class="line1 small"><h1>{d.title}</h1><nav class="names" aria-label={x.t("الأقسام", "Categories")}>{x.cats.map((k) => <a href={go(x, `/shop?cat=${encodeURIComponent(k.slug)}`)} aria-current={k.slug === d.cat ? "page" : undefined}>{nameOf(x, k)}</a>)}</nav><div class="tools2"><SearchBox x={x} value={d.q} /><Sorter x={x} d={d} /></div></header></>,
  product: (x, d) => {
    const { p, first } = d, shots = pics(p), ring = d.vs.length > 1 && d.vs.every((v) => /^\d{2}$/.test(v.title)), stone = spec(x, p, "stone");
    return <><article class="worn"><div class={tall(p) ? "neck" : "neck thread"}><span class="swing"><Img x={x} src={p.image} alt={nameOf(x, p)} sizes="(max-width:800px) 80vw, 46vw" now cls="big" /></span>{shots.length > 1 && <div class="mini2">{shots.map((s, i) => <button type="button" data-show={i} aria-pressed={i === 0 ? "true" : "false"} aria-label={x.t(`صورة ${i + 1}`, `Picture ${i + 1}`)}><Img x={x} src={s} sizes="70px" /></button>)}</div>}</div>
      <div class="card1"><h1>{nameOf(x, p)}</h1><div class="body"><Paras text={L(x, p, "body")} />{stone && <p>{stone}</p>}</div><BigPrice x={x} v={first} /><Buy x={x} d={d} noqty>{ring && <Sizer x={x} />}</Buy><Facts x={x} d={d} /></div></article>
      <Sum x={x} d={d} />
      {d.more.length > 0 && <section class="row again">{d.more.slice(0, 5).map((m, i) => <Hang x={x} p={m} i={i + 1} w={width(m)} />)}</section>}</>;
  },
};
