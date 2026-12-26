/** Haraka. One product, one colour, one screen. The size is picked right there, so the shortest way to buy is one tap. */
import type { Row } from "../../db.ts";
import { Brand, BigPrice, Buy, CartLink, Contact, Facts, Faq, Img, L, Legal, Links, Menu, Nothing, Paras, Price, Quick, SearchBox, Sorter, cash, go, nameOf, off, pairs, pics, source, spec, storyText, tint, to, vars, word, type Ctx, type Skin } from "../kit.tsx";

/** Big enough to fill the width, whatever the length of the name. */
const giant = (x: Ctx, name: string) => vars(x, { fs: `${Math.min(34, 165 / Math.max(4, [...name].length)).toFixed(2)}vw` });
const Sizes = ({ x, p, vs }: { x: Ctx; p: Row; vs: Row[] }) => vs.length > 1
  ? <div class="sizes" role="group" aria-label={word(x.lang, p.option_name) || x.t("المقاس", "Size")}><span>{word(x.lang, p.option_name) || x.t("المقاس", "Size")}</span>{vs.slice(0, 8).map((v) => <Quick x={x} p={p} v={v} label={word(x.lang, v.title)} />)}</div>
  : <div class="sizes one"><Quick x={x} p={p} /></div>;
const Tag = ({ x, p }: { x: Ctx; p: Row }) => p.free <= 0 ? <b class="flag">{x.t("خلص", "Sold out")}</b> : off(p) ? <b class="flag"><bdi>{off(p)}%-</bdi></b> : null;

const Panel = ({ x, p, vs, kind, first, h }: { x: Ctx; p: Row; vs: Row[]; kind: string; first?: boolean; h: "h1" | "h2" }) => {
  const name = nameOf(x, p), use = spec(x, p, "use"), H = h, shots = pics(p);
  return <section class={`panel ${kind} ${tint(x, p, "#e6e6e1")}`}>
    <p class={`giant ${giant(x, name)}`} aria-hidden="true">{name}</p>
    <a class="shot" href={to(x, p)} tabindex={-1} aria-hidden="true"><Img x={x} src={kind === "strip" && shots[1] ? shots[1] : p.image} sizes={kind === "half" ? "60vw" : "90vw"} now={first} /></a>
    <div class="cap"><H><a href={to(x, p)}>{name}</a></H><p>{use && <span>{use}</span>}{spec(x, p, "weight") && <span>{spec(x, p, "weight")}</span>}</p><Price x={x} p={p} /><Tag x={x} p={p} /></div>
    <Sizes x={x} p={p} vs={vs} />
  </section>;
};
/** The rhythm: two full screens, a pair, another full screen, then a wall. Nothing repeats twice in a row. */
const KINDS = ["full", "full low", "half", "half", "full strip", "half", "half", "full"];
const Tile = ({ x, p, vs }: { x: Ctx; p: Row; vs: Row[] }) => { const s = pics(p); return <article class={`tile ${tint(x, p, "#e6e6e1")}`}><a href={to(x, p)}><Img x={x} src={p.image} sizes="(max-width:700px) 90vw, 45vw" cls="a" />{s[1] && <Img x={x} src={s[1]} sizes="45vw" cls="b" />}<h2>{nameOf(x, p)}</h2><p>{spec(x, p, "use")}</p><Price x={x} p={p} /></a><Tag x={x} p={p} /><Sizes x={x} p={p} vs={vs} /></article>; };

export const haraka: Skin = {
  Head: ({ x }) => <header class="rail"><Brand x={x} /><nav aria-label={x.t("الرئيسية", "Main")}><Links x={x} n={2} /></nav><LangTools x={x} /></header>,
  Foot: ({ x }) => <footer class="foot"><p class={`giant ${giant(x, nameOf(x, x.set))}`}>{nameOf(x, x.set)}</p><div><p>{L(x, x.set, "tagline")}</p><p><Contact x={x} /></p><p><Legal x={x} /></p></div></footer>,
  home: (x, sections, d) => {
    let h1 = false;
    return <>{sections.map((s) => {
      if (s.type === "products") return <>{source(s, d).map((p, i) => { const first = !h1; h1 = true; return <Panel x={x} p={p} vs={d.vars.get(p.id) ?? []} kind={KINDS[i % KINDS.length]} first={first} h={first ? "h1" : "h2"} />; })}</>;
      if (s.type === "hero") { const H = h1 ? "h2" : "h1"; h1 = true; return <section class="shout"><H>{L(x, s, "title")}</H><p>{L(x, s, "text")}</p><a class="btn" href={go(x, "/shop")}>{L(x, s, "button")}</a></section>; }
      if (s.type === "promises") return <section class="nums"><ul>{pairs(L(x, s, "items")).map(([a, b]) => { const m = /^([\d.,]+)\s*(.*)$/.exec(a); return <li>{m ? <strong><b>{m[1]}</b> {m[2]}</strong> : <strong class="w">{a}</strong>}<span>{b}</span></li>; })}</ul></section>;
      if (s.type === "story") { const text = storyText(x, s); return text && <section class="shout pale"><h2>{L(x, s, "title")}</h2><div><Paras text={text} /></div></section>; }
      if (s.type === "categories") return <nav class="lanes" aria-label={L(x, s, "title")}>{x.cats.map((k) => <a href={go(x, `/shop?cat=${encodeURIComponent(k.slug)}`)}>{nameOf(x, k)}</a>)}</nav>;
      if (s.type === "banner") return <section class="shout pale"><h2>{L(x, s, "title")}</h2><a class="btn" href={x.set.phone ? `tel:${x.set.phone}` : go(x, "/shop")}>{L(x, s, "button")}</a></section>;
      if (s.type === "faq") return <section class="wrap faq"><h2>{L(x, s, "title")}</h2><Faq x={x} s={s} /></section>;
      return <section class="shout pale"><h2>{L(x, s, "title")}</h2><p class="reach"><Contact x={x} /></p></section>;
    })}</>;
  },
  list: (x, d) => <><header class="listhead"><h1>{d.title}</h1><div><SearchBox x={x} value={d.q} /><Sorter x={x} d={d} /></div></header>{d.list.length ? <div class="wall">{d.list.map((p) => <Tile x={x} p={p} vs={d.vars.get(p.id) ?? []} />)}</div> : <Nothing x={x} />}</>,
  product: (x, d) => {
    const { p, first } = d, name = nameOf(x, p), shots = pics(p), w = spec(x, p, "weight"), use = spec(x, p, "use"), mw = /^([\d.,]+)\s*(.*)$/.exec(w);
    return <><section class={`stage ${tint(x, p, "#e6e6e1")}`}>
      <div class="see"><p class={`giant ${giant(x, name)}`} aria-hidden="true">{name}</p><div class="main"><Img x={x} src={p.image} alt={name} sizes="(max-width:900px) 100vw, 64vw" now cls="big" /></div>
        {shots.length > 1 && <div class="film" role="group" aria-label={x.t("صور المنتج", "Product pictures")}>{shots.map((s, i) => <button type="button" data-show={i} aria-pressed={i === 0 ? "true" : "false"} aria-label={x.t(`صورة ${i + 1}`, `Picture ${i + 1}`)}><Img x={x} src={s} sizes="140px" /></button>)}</div>}</div>
      <div class="deal"><h1>{name}</h1><BigPrice x={x} v={first} /><Buy x={x} d={d} noqty add={x.t("ضيفها للسلة", "Add to cart")} legend={p.option_name ? x.t(`اختر ${p.option_name}`, `Choose: ${word("en", p.option_name)}`) : undefined} /><Facts x={x} d={d} /></div>
    </section>
      <section class="told"><div class="say"><Paras text={L(x, p, "body")} /></div><dl>{mw ? <div><dd><b>{mw[1]}</b> {mw[2]}</dd><dt>{x.t("وزن الفردة", "One shoe weighs")}</dt></div> : w && <div><dd><b class="w">{w}</b></dd><dt>{x.t("الوزن", "Weight")}</dt></div>}{use && <div><dd><b class="w">{use}</b></dd><dt>{x.t("معمولة لـ", "Made for")}</dt></div>}</dl></section>
      {d.more.length > 0 && <section class="next"><h2>{x.t("أو هدول", "Or these")}</h2><div class="belt">{d.more.map((m) => <a href={to(x, m)} class={tint(x, m, "#e6e6e1")}><Img x={x} src={m.image} sizes="40vw" /><strong>{nameOf(x, m)}</strong><span>{cash(x, m.price)}</span></a>)}</div></section>}
      {d.any && <div class="stick"><span>{name}</span><b>{cash(x, first.price)}</b><a class="btn" href="#buy">{x.t("اختر واطلب", "Choose and order")}</a></div>}</>;
  },
};
const LangTools = ({ x }: { x: Ctx }) => <div class="tools"><CartLink x={x} /><Menu x={x} /></div>;
