/** Jihaz. People open ten tabs to compare two devices. Here two stand face to face, and every number says who wins and by how much. */
import type { Row } from "../../db.ts";
import type { SpecField } from "../index.ts";
import { BigPrice, Brand, Buy, CartLink, Contact, Facts, Img, L, LangLink, Legal, Links, Menu, Nothing, Paras, Price, Quick, Said, SearchBox, Sorter, cash, go, nameOf, num, source, spec, tint, to, vars, type Ctx, type Skin } from "../kit.tsx";

const FALL = "#c9ced6", LOW = ["weight", "charge", "price"], UNIT: Record<string, [string, string]> = { battery: ["ساعة", "h"], charge: ["دقيقة", "min"], weight: ["غ", "g"], power: ["", ""], warranty: ["شهر", "months"] };
const measures = (x: Ctx): SpecField[] => [...x.th.specs.filter((f) => f.kind === "number"), { key: "price", ar: "السعر", en: "Price" }];
const val = (p: Row, k: string) => (k === "price" ? p.price : num(p, k)), show = (x: Ctx, p: Row, k: string) => (k === "price" ? cash(x, p.price) : `${num(p, k)} ${x.t(...(UNIT[k] ?? ["", ""]))}`.trim());
const same = (a: Row, b: Row) => a.cat_slug === b.cat_slug;
/** Two devices of one kind, and a row for each number both have. The bars grow from the middle; the winner also gets the word. */
function Ring({ x, a, b, all }: { x: Ctx; a: Row; b: Row; all: Row[] }) {
  const rows = measures(x).filter((f) => val(a, f.key) !== null && val(b, f.key) !== null), Side = ({ p, k }: { p: Row; k: "a" | "b" }) => <div class={`corner ${k} ${tint(x, p, FALL)}`}><label><span class="skip2">{x.t("بدّل الجهاز", "Change the device")}</span><select name={k} data-side={k}>{all.map((q) => <option value={q.slug} selected={q === p} disabled={q === (k === "a" ? b : a)}>{nameOf(x, q)}</option>)}</select></label><a href={to(x, p)}><Img x={x} src={p.image} alt={nameOf(x, p)} sizes="(max-width:899px) 50vw, 34vw" now /></a><p class="best">{spec(x, p, "best")}</p><p class="buy1"><b>{cash(x, p.price)}</b><Quick x={x} p={p} /></p></div>;
  return <div class="ring" data-ring><Side p={a} k="a" /><table class="score"><caption class="skip2">{x.t("مقارنة", "Comparison")}</caption><tbody>{rows.map((f) => { const u = val(a, f.key)!, v = val(b, f.key)!, top = Math.max(u, v) || 1, low = LOW.includes(f.key), w = u === v ? 0 : u > v !== low ? 1 : 2; return <tr><td class={`${w === 1 ? "win " : ""}${vars(x, { w: `${Math.max(4, Math.round((u / top) * 100))}%` })}`}><b>{show(x, a, f.key)}</b></td><th scope="row">{x.t(f.ar.replace(/ \(.*/, ""), f.en.replace(/ \(.*/, ""))}{w > 0 && <small>{x.t(low ? "الأقل أحسن" : "الأكثر أحسن", low ? "Lower is better" : "Higher is better")}</small>}</th><td class={`${w === 2 ? "win " : ""}${vars(x, { w: `${Math.max(4, Math.round((v / top) * 100))}%` })}`}><b>{show(x, b, f.key)}</b></td></tr>; })}</tbody></table><Side p={b} k="b" /></div>;
}
function Fight({ x, all, title, text, h = "h1" }: { x: Ctx; all: Row[]; title: string; text?: string; h?: "h1" | "h2" }) {
  const H = h, pic = all.filter((p) => p.image), want = (k: string) => pic.find((p) => p.slug === x.c.req.query(k)), a = want("a") ?? pic[0], b = [want("b"), ...pic.filter((p) => p !== a && same(p, a))].find((p) => p && p !== a && same(p, a)); if (!a || !b) return null;
  const kinds = x.cats.map((k) => [k, pic.filter((p) => p.cat_slug === k.slug)] as const).filter(([, l]) => l.length > 1);
  return <section class="fight" id="fight"><header><H>{title}</H>{text && <p>{text}</p>}{kinds.length > 1 && <nav aria-label={x.t("النوع", "Kind")}>{kinds.map(([k, l]) => <a href={`${go(x, "/")}${x.q ? "&" : "?"}a=${encodeURIComponent(l[0].slug)}&b=${encodeURIComponent(l[1].slug)}#fight`} data-kind aria-current={k.slug === a.cat_slug ? "true" : undefined}>{nameOf(x, k)}</a>)}</nav>}</header><Ring x={x} a={a} b={b} all={pic.filter((p) => same(p, a))} /></section>;
}
const Unit = ({ x, p, h = "h2" }: { x: Ctx; p: Row; h?: "h2" | "h3" }) => { const H = h, ks = measures(x).filter((f) => f.key !== "price" && num(p, f.key) !== null).slice(0, 3); return <li class={tint(x, p, FALL)}><a href={to(x, p)}><span class="pane"><Img x={x} src={p.image} sizes="(max-width:899px) 50vw, 25vw" /></span><H>{nameOf(x, p)}</H><span class="bits">{ks.map((f) => <span>{show(x, p, f.key)}</span>)}</span></a><p><Price x={x} p={p} /><Quick x={x} p={p} /></p></li>; };

export const jihaz: Skin = {
  Head: ({ x }) => <header class="mast"><Brand x={x} /><SearchBox x={x} hint={x.t("شو بدّك تشتري؟", "What are you buying?")} /><nav aria-label={x.t("الرئيسية", "Main")}><Links x={x} n={4} /></nav><div class="tools"><LangLink x={x} /><CartLink x={x} /><Menu x={x} /></div></header>,
  Foot: ({ x }) => <footer class="foot"><Brand x={x} /><div><Contact x={x} /></div><div><Legal x={x} /></div></footer>,
  home: (x, sections, d) => {
    let used = false;
    return sections.map((s) => {
      if (s.type === "hero") { const h = used ? "h2" : "h1", f = Fight({ x, all: d.all, title: L(x, s, "title"), text: L(x, s, "text"), h }); used = true; const H = h; return f ?? <section class="said shout"><H>{L(x, s, "title")}</H><p>{L(x, s, "text")}</p></section>; }
      if (s.type === "products") return <section class="units1"><h2>{L(x, s, "title")}</h2><ul class="units">{source(s, d).map((p) => <Unit x={x} p={p} h="h3" />)}</ul></section>;
      return <Said x={x} s={s} />;
    });
  },
  list: (x, d) => <section class="units1"><header><h1>{d.title}</h1><Sorter x={x} d={d} /></header>{d.list.length ? <ul class="units">{d.list.map((p) => <Unit x={x} p={p} />)}</ul> : <Nothing x={x} />}</section>,
  product: (x, d) => {
    const { p, first } = d, rows = measures(x).filter((f) => f.key !== "price" && num(p, f.key) !== null), rival = d.more.find((m) => same(m, p) && m.image);
    return <><article class={`device ${tint(x, p, FALL)}`}><div class="pane"><Img x={x} src={p.image} alt={nameOf(x, p)} sizes="(max-width:899px) 100vw, 50vw" now /></div><div class="about"><h1>{nameOf(x, p)}</h1><p class="best">{spec(x, p, "best")}</p>{rows.length > 0 && <dl class="big1">{rows.map((f) => <div><dt>{x.t(f.ar.replace(/ \(.*/, ""), f.en.replace(/ \(.*/, ""))}</dt><dd>{show(x, p, f.key)}</dd></div>)}</dl>}<BigPrice x={x} v={first} /><div class="body"><Paras text={L(x, p, "body")} /></div><Buy x={x} d={d} /><Facts x={x} d={d} /></div></article>
      {rival && <section class="fight"><header><h2>{x.t("وإذا قارنته بغيره؟", "And next to another one?")}</h2></header><Ring x={x} a={p} b={rival} all={[p, ...d.more.filter((m) => same(m, p) && m.image)]} /></section>}</>;
  },
};
