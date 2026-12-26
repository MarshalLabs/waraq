/** Waraq. Nobody buys a book from a thumbnail. You pull it off the shelf, turn it over, and read the first page. So that is the shop. */
import type { Row } from "../../db.ts";
import { BigPrice, Brand, Buy, CartLink, Contact, Facts, Faq, Img, L, LangLink, Legal, Links, Menu, Nothing, Paras, Price, Quick, SearchBox, Sorter, cash, go, nameOf, num, pairs, readable, source, spec, storyText, to, vars, type Ctx, type Skin } from "../kit.tsx";

/** A real box in space: cover, spine and page edge. Its thickness comes from the number of pages. */
const thick = (p: Row) => Math.round(Math.min(66, 24 + (num(p, "pages") ?? 160) / 7));
const Book = ({ x, p, now, sizes = "300px" }: { x: Ctx; p: Row; now?: boolean; sizes?: string }) => { const c = p.tint ?? "#7a4a2c"; return <span class={`book ${vars(x, { c, ci: readable(c), t: `${thick(p)}px` })}`}><span class="cover"><Img x={x} src={p.image} alt={nameOf(x, p)} sizes={sizes} now={now} /></span><span class="spine" aria-hidden="true"><b>{nameOf(x, p)}</b><i>{spec(x, p, "author")}</i></span><span class="edge" aria-hidden="true"></span></span>; };
/** The shelf: spines side by side. Choosing one turns it to face the reader and opens a page beside it. */
const Shelf = ({ x, list, name, title }: { x: Ctx; list: Row[]; name: string; title: string }) => <section class="case"><h2>{title}</h2>
  <div class="shelf" data-pick={name} role="radiogroup" aria-label={title}>{list.map((p, i) => <label class={vars(x, { lt: `${thick(p)}px` })}><input type="radio" name={name} checked={i === Math.min(2, list.length - 1)} /><Book x={x} p={p} /></label>)}</div>
  <div class="pages" data-for={name}>{list.map((p) => <article><div><h3><a href={to(x, p)}>{nameOf(x, p)}</a></h3><p class="by">{spec(x, p, "author")}</p><p>{L(x, p, "body").split("\n")[0]}</p><Price x={x} p={p} /><div class="act"><a class="btn" href={to(x, p)}>{x.t("اقرأ أول صفحة", "Read the first page")}</a>{p.variants === 1 && <Quick x={x} p={p} />}</div></div>{p.specs?.first && <blockquote><Paras text={String(p.specs.first).split("\n").slice(0, 2).join("\n")} /></blockquote>}</article>)}</div></section>;

export const waraq: Skin = {
  Head: ({ x }) => <header class="sign"><Brand x={x} /><nav aria-label={x.t("الرئيسية", "Main")}><Links x={x} n={4} /></nav><div class="tools"><LangLink x={x} /><CartLink x={x} word /><Menu x={x} /></div></header>,
  Foot: ({ x }) => <footer class="foot"><p class="colo">{L(x, x.set, "tagline")}</p><div><Contact x={x} /></div><div><Legal x={x} /></div></footer>,
  home: (x, sections, d) => {
    let h1 = false, n = 0;
    return <>{sections.map((s) => {
      if (s.type === "hero") { const H = h1 ? "h2" : "h1"; h1 = true; return <section class={s.image ? "window" : "window bare"}>{s.image && <Img x={x} src={s.image} sizes="100vw" now />}<div><H>{L(x, s, "title")}</H><p>{L(x, s, "text")}</p><a class="btn" href="#shelf">{L(x, s, "button")}</a></div></section>; }
      if (s.type === "products") { const ls = source(s, d); return ls.length > 0 && <div id={n++ ? undefined : "shelf"}><Shelf x={x} list={ls} name={`s${n}`} title={L(x, s, "title")} /></div>; }
      if (s.type === "categories") {
        const moods = [...new Set(d.all.map((p) => spec(x, p, "mood")).filter(Boolean))].slice(0, 6);
        return <section class="when"><h2>{L(x, s, "title")}</h2>{moods.length > 1 ? <ul>{moods.map((m) => <li><h3>{m}</h3><div>{d.all.filter((p) => spec(x, p, "mood") === m).slice(0, 4).map((p) => <a href={to(x, p)}><Img x={x} src={p.image} alt={nameOf(x, p)} sizes="150px" /></a>)}</div></li>)}</ul> : <ul>{x.cats.map((k) => <li><h3><a href={go(x, `/shop?cat=${encodeURIComponent(k.slug)}`)}>{nameOf(x, k)}</a></h3></li>)}</ul>}</section>;
      }
      if (s.type === "story") { const text = storyText(x, s); return text && <section class="note1"><h2>{L(x, s, "title")}</h2><Paras text={text} /></section>; }
      if (s.type === "promises") return <section class="when">{pairs(L(x, s, "items")).map(([a, b]) => <p class="vow"><strong>{a}</strong> {b}</p>)}</section>;
      if (s.type === "faq") return <section class="wrap narrow faq"><h2>{L(x, s, "title")}</h2><Faq x={x} s={s} /></section>;
      if (s.type === "banner") return <section class="note1"><h2>{L(x, s, "title")}</h2><a class="btn" href={x.set.phone ? `tel:${x.set.phone}` : go(x, "/shop")}>{L(x, s, "button")}</a></section>;
      return <section class="note1"><h2>{L(x, s, "title")}</h2><p class="reach"><Contact x={x} /></p></section>;
    })}</>;
  },
  /** The list is a catalogue card index: small cover, then the words people choose by. */
  list: (x, d) => <><header class="listhead"><h1>{d.title}</h1><div><SearchBox x={x} value={d.q} hint={x.t("اسم الكتاب", "Book name")} /><Sorter x={x} d={d} /></div></header>{d.list.length ? <ol class="cards">{d.list.map((p) => <li><a href={to(x, p)}><Img x={x} src={p.image} sizes="130px" /><div><h2>{nameOf(x, p)}</h2><p class="by">{spec(x, p, "author")}</p><p>{L(x, p, "body").split("\n")[0]}</p><p class="meta">{[spec(x, p, "age"), num(p, "pages") && x.t(`${num(p, "pages")} صفحة`, `${num(p, "pages")} pages`)].filter(Boolean).join(" · ")}</p></div><b>{cash(x, p.price)}</b></a></li>)}</ol> : <Nothing x={x} />}</>,
  product: (x, d) => {
    const { p, first } = d, page = String(p.specs?.first ?? "").trim();
    return <><article class="open"><div class="desk"><Book x={x} p={p} now sizes="420px" /></div>
      <div class="about"><h1>{nameOf(x, p)}</h1>{spec(x, p, "author") && <p class="by">{spec(x, p, "author")}</p>}<div class="body"><Paras text={L(x, p, "body")} /></div><p class="meta">{[spec(x, p, "age"), num(p, "pages") && x.t(`${num(p, "pages")} صفحة`, `${num(p, "pages")} pages`)].filter(Boolean).join(" · ")}</p><BigPrice x={x} v={first} /><Buy x={x} d={d} /><Facts x={x} d={d} />{page && <a class="peek" href="#first">{x.t("اقرأ أول صفحة تحت", "Read the first page below")}</a>}</div></article>
      {page && <section class="spread" id="first"><div class="leaf title"><p>{spec(x, p, "author")}</p><h2>{nameOf(x, p)}</h2><p>{nameOf(x, x.set)}</p></div><div class="leaf text1"><Paras text={page} /><i>5</i></div></section>}
      {page && <p class="turn"><a class="btn" href="#buy">{x.t("بدّي أكمّلها", "I want to read the rest")}</a></p>}
      {d.more.length > 0 && <Shelf x={x} list={d.more} name="more" title={x.t("جنبه عالرف", "Next to it on the shelf")} />}</>;
  },
};
