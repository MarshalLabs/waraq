/** Zayy. People buy a look, not a bag. Three rows slide on their own, the colours change with them, and one button takes the whole look. */
import type { Row } from "../../db.ts";
import { BigPrice, Brand, Buy, CartLink, Contact, Facts, Img, L, LangLink, Legal, Links, Menu, Nothing, Paras, Price, Said, SearchBox, Sorter, cash, go, nameOf, source, spec, sums, tint, to, word, type Ctx, type Skin } from "../kit.tsx";

const FALL = "#f2b6c1";
/** The rows of the look: the first three categories that have at least two pieces. */
const rowsOf = (x: Ctx, all: Row[]) => x.cats.map((k) => [k, all.filter((p) => p.cat_slug === k.slug && p.image)] as const).filter(([, l]) => l.length > 1).slice(0, 3);
function Mirror({ x, all, vars, title, text, button, h = "h1" }: { x: Ctx; all: Row[]; vars: Map<string, Row[]>; title: string; text?: string; button?: string; h?: "h1" | "h2" }) {
  const rows = rowsOf(x, all), H = h; if (rows.length < 2) return null;
  const first = rows.map(([, l], i) => l[Math.min(i, l.length - 1)]), sum = first.reduce((s, p) => s + p.price, 0);
  return <section class="mirror" data-mirror {...sums(x)}>
    <div class="reels">{rows.map(([k, l], i) => <div class={`reel ${tint(x, first[i], FALL)}`} data-reel role="group" aria-label={nameOf(x, k)}><button type="button" data-go="-1" aria-label={x.t(`السابق: ${nameOf(x, k)}`, `Previous: ${nameOf(x, k)}`)}>‹</button><ul>{l.map((p) => <li data-id={p.id} data-tint={p.tint ?? FALL} class={p === first[i] ? "on" : ""}><a href={to(x, p)}><Img x={x} src={p.image} alt={nameOf(x, p)} sizes="(max-width:899px) 60vw, 34vw" now={p === first[i]} /></a></li>)}</ul><button type="button" data-go="1" aria-label={x.t(`التالي: ${nameOf(x, k)}`, `Next: ${nameOf(x, k)}`)}>›</button></div>)}</div>
    <div class="ticket"><H>{title}</H>{text && <p>{text}</p>}
      <ol>{rows.map(([k, l], i) => <li><small>{nameOf(x, k)}</small>{l.map((p) => { const vs = vars.get(p.id) ?? []; return <div data-piece={p.id} data-price={p.price} hidden={p !== first[i]}><strong>{nameOf(x, p)}</strong><b>{cash(x, p.price)}</b>{vs.length > 1 ? <select aria-label={word(x.lang, p.option_name) || x.t("المقاس", "Size")}>{vs.map((v, n) => <option value={v.id} disabled={v.free <= 0} selected={n === vs.findIndex((q) => q.free > 0)}>{word(x.lang, v.title)}</option>)}</select> : <input type="hidden" value={vs[0]?.id ?? p.first_variant} />}</div>; })}</li>)}</ol>
      <p class="whole"><span>{x.t("الطلّة كاملة", "The whole look")}</span><b data-whole>{cash(x, sum)}</b></p>
      <div class="acts"><button type="button" class="btn" data-takelook>{button ?? x.t("خذ الطلّة كاملة", "Take the whole look")}</button><button type="button" class="btn ghost" data-mix>{x.t("فاجئني", "Surprise me")}</button></div></div></section>;
}
const Card = ({ x, p, h = "h2" }: { x: Ctx; p: Row; h?: "h2" | "h3" }) => { const H = h; return <li class={tint(x, p, FALL)}><a href={to(x, p)}><span class="pane"><Img x={x} src={p.image} sizes="(max-width:899px) 50vw, 30vw" /></span><span class="cap"><H>{nameOf(x, p)}</H><Price x={x} p={p} /></span></a></li>; };

export const zayy: Skin = {
  Head: ({ x }) => <header class="mast"><Brand x={x} /><nav aria-label={x.t("الرئيسية", "Main")}><Links x={x} n={4} /></nav><div class="tools"><LangLink x={x} /><CartLink x={x} word /><Menu x={x} /></div></header>,
  Foot: ({ x }) => <footer class="foot"><Brand x={x} /><p>{L(x, x.set, "tagline")}</p><div><Contact x={x} /></div><div><Legal x={x} /></div></footer>,
  home: (x, sections, d) => {
    let used = false;
    return sections.map((s) => {
      if (s.type === "hero") { const m = !used && Mirror({ x, all: d.all, vars: d.vars, title: L(x, s, "title"), text: L(x, s, "text"), button: L(x, s, "button") }); if (m) { used = true; return m; } const H = used ? "h2" : "h1"; used = true; return <section class="said shout"><H>{L(x, s, "title")}</H><p>{L(x, s, "text")}</p><a class="btn" href={go(x, "/shop")}>{L(x, s, "button")}</a></section>; }
      if (s.type === "products") return <section class="hang"><h2>{L(x, s, "title")}</h2><ul class="hung">{source(s, d).map((p) => <Card x={x} p={p} h="h3" />)}</ul></section>;
      return <Said x={x} s={s} />;
    });
  },
  list: (x, d) => <section class="hang"><header><h1>{d.title}</h1><div><SearchBox x={x} value={d.q} /><Sorter x={x} d={d} /></div></header>{d.list.length ? <ul class="hung">{d.list.map((p) => <Card x={x} p={p} />)}</ul> : <Nothing x={x} />}</section>,
  product: (x, d) => {
    const { p, first } = d, facts = [["fabric", x.t("الخامة", "Material")], ["fit", x.t("القياس", "Fit")], ["care", x.t("العناية", "Care")]].map(([k, l]) => [l, spec(x, p, k)]).filter(([, v]) => v);
    return <><article class={`worn ${tint(x, p, FALL)}`}><div class="pane"><Img x={x} src={p.image} alt={nameOf(x, p)} sizes="(max-width:899px) 100vw, 60vw" now /></div><div class="tag"><h1>{nameOf(x, p)}</h1><BigPrice x={x} v={first} /><div class="body"><Paras text={L(x, p, "body")} /></div><Buy x={x} d={d} />{facts.length > 0 && <dl class="made">{facts.map(([a, b]) => <><dt>{a}</dt><dd>{b}</dd></>)}</dl>}<Facts x={x} d={d} /></div></article>
      {d.more.length > 0 && <section class="hang"><h2>{x.t("البسيها مع", "Wear it with")}</h2><ul class="hung four">{d.more.slice(0, 4).map((m) => <Card x={x} p={m} h="h3" />)}</ul></section>}</>;
  },
};
