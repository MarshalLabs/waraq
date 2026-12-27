/** Oud. A scent can't be smelled on a screen, so each one gets a place instead: a whole photograph, its name, and what happens to it through the day. */
import type { Row } from "../../db.ts";
import { Brand, BigPrice, Buy, CartLink, Contact, Facts, Faq, Img, L, Legal, Menu, Nothing, Paras, Quick, SearchBox, Sorter, cash, go, imageUrl, mix, nameOf, pairs, readable, source, spec, storyText, to, vars, type Ctx, type Skin } from "../kit.tsx";

const WARM = "#8a5a34";
/** The page takes its colours from the product. */
const air = (x: Ctx, p: Row) => { const c = p.tint ?? WARM; return vars(x, { tint: c, tx: readable(c) === "#ffffff" ? "#f6e7d3" : mix(c, "#1a0a04", 0.86), deep: mix(c, "#120805", 0.8), mist: readable(c) === "#ffffff" ? mix(c, "#120805", 0.8) : mix(c, "#ffffff", 0.82) }); };
/** A wide and a tall photograph when the owner has them. Otherwise the product stands in light of its own colour. */
const Scene = ({ x, p, now, tall }: { x: Ctx; p: Row; now?: boolean; tall?: boolean }) => {
  const [w, t] = p.gallery ?? [];
  if (!w && !p.cut && p.image) return <div class="shot"><Img x={x} src={p.image} sizes="60vw" now={now} alt={nameOf(x, p)} /></div>;
  if (!w) return <div class="glow"><Img x={x} src={p.image} sizes="60vw" now={now} alt={nameOf(x, p)} /></div>;
  return <picture class="scene">{t && <source media={tall ? "(min-width:1px)" : "(max-aspect-ratio:4/5)"} srcset={imageUrl(t, x.base)} />}<img src={imageUrl(w, x.base)} alt={nameOf(x, p)} loading={now ? "eager" : "lazy"} decoding="async" {...(now ? { fetchpriority: "high" } : {})} /></picture>;
};
const NOTES: [string, string, string, string][] = [["top", "أول ما ترشّه", "The first minutes", "15"], ["heart", "بعد ساعة", "After an hour", "60"], ["base", "آخر النهار", "By the evening", "100"]];

const Chapter = ({ x, p, vs, i, first }: { x: Ctx; p: Row; vs: Row[]; i: number; first: boolean }) => {
  const H = first ? "h1" : "h2", s = vs.find((v) => /عيّ?نة|sample/i.test(v.title)), big = vs[0] ?? p, last = spec(x, p, "lasts");
  return <section class={`chapter ${air(x, p)}${!p.cut && !p.gallery?.length ? " split" : ""}`} id={`c${i}`}><Scene x={x} p={p} now={i === 0} />
    <div class="name"><p>{spec(x, p, "mood")}</p><H><a href={to(x, p)}>{nameOf(x, p)}</a></H></div>
    <div class="about"><p>{NOTES.map(([k]) => spec(x, p, k)).filter(Boolean).slice(0, 2).join(x.t("، ", ", "))}</p>{last && <p>{x.t("بيدوم", "Lasts")} {last}</p>}
      <div class="act"><a class="btn" href={to(x, p)}>{x.t("اقرأ عنه", "Read about it")} <b>{cash(x, big.price)}</b></a>{s && s.free > 0 && <Quick x={x} p={p} v={s} label={<>{x.t("جرّب عيّنة", "Try a sample")} <b>{cash(x, s.price)}</b></>} />}</div></div></section>;
};

export const oud: Skin = {
  Head: ({ x }) => <header class="veil"><Menu x={x} /><Brand x={x} /><CartLink x={x} word /></header>,
  Foot: ({ x }) => <footer class="foot"><Brand x={x} /><p>{L(x, x.set, "tagline")}</p><div><Contact x={x} /></div><div><Legal x={x} /></div></footer>,
  home: (x, sections, d) => {
    let h1 = false;
    return sections.map((s) => {
      if (s.type === "products") { const ls = source(s, d), f = !h1; h1 = true; return ls.length > 0 && <div class="book"><nav class="dots" aria-label={L(x, s, "title")}>{ls.map((p, i) => <a href={`#c${i}`} aria-label={nameOf(x, p)}><span>{nameOf(x, p)}</span></a>)}</nav>{ls.map((p, i) => <Chapter x={x} p={p} vs={d.vars.get(p.id) ?? []} i={i} first={f && i === 0} />)}</div>; }
      if (s.type === "hero") {
        const H = h1 ? "h2" : "h1", ls = d.all.filter((p) => spec(x, p, "mood")).slice(0, 7); h1 = true;
        return <section class="mood"><div class="ask"><H>{L(x, s, "title")}</H><p>{L(x, s, "text")}</p>
          {ls.length > 1 ? <div class="words" data-pick="mood" role="radiogroup" aria-label={L(x, s, "title")}>{ls.map((p, i) => <label><input type="radio" name="mood" checked={i === 0} /><span>{spec(x, p, "mood")}</span></label>)}</div> : <a class="btn" href={go(x, "/shop")}>{L(x, s, "button")}</a>}</div>
          {ls.length > 1 && <div class="answers" data-for="mood">{ls.map((p, i) => <a href={to(x, p)} class={`${air(x, p)}${p.cut ? "" : " shot1"}${i ? "" : " on"}`}><Img x={x} src={p.image} sizes="(max-width:800px) 60vw, 34vw" /><strong>{nameOf(x, p)}</strong><span>{L(x, p, "body").split("\n")[0]}</span><b>{cash(x, p.max_price)}</b></a>)}</div>}</section>;
      }
      if (s.type === "story") { const text = storyText(x, s); return text && <section class="letter"><h2>{L(x, s, "title")}</h2><div><Paras text={text} /></div></section>; }
      if (s.type === "promises") return <section class="oaths"><ol>{pairs(L(x, s, "items")).map(([a, b]) => <li><strong>{a}</strong><span>{b}</span></li>)}</ol></section>;
      if (s.type === "categories") return <nav class="paths" aria-label={L(x, s, "title")}>{x.cats.map((k) => <a href={go(x, `/shop?cat=${encodeURIComponent(k.slug)}`)}>{nameOf(x, k)}</a>)}</nav>;
      if (s.type === "faq") return <section class="wrap narrow faq"><h2>{L(x, s, "title")}</h2><Faq x={x} s={s} /></section>;
      if (s.type === "banner") return <section class="letter"><h2>{L(x, s, "title")}</h2><a class="btn" href={x.set.phone ? `tel:${x.set.phone}` : go(x, "/shop")}>{L(x, s, "button")}</a></section>;
      return <section class="letter"><h2>{L(x, s, "title")}</h2><div class="reach"><Contact x={x} /></div></section>;
    });
  },
  list: (x, d) => <><header class="listhead"><h1>{d.title}</h1><div><SearchBox x={x} value={d.q} /><Sorter x={x} d={d} /></div></header>
    {d.list.length ? <div class="screens">{d.list.map((p) => <a href={to(x, p)} class={air(x, p)}><Scene x={x} p={p} tall /><span class="who"><strong>{nameOf(x, p)}</strong><em>{spec(x, p, "mood")}</em><span>{cash(x, p.max_price)}</span></span></a>)}</div> : <Nothing x={x} />}</>,
  product: (x, d) => {
    const { p, first } = d, last = spec(x, p, "lasts"), notes = NOTES.filter(([k]) => spec(x, p, k));
    return <article class={`one ${air(x, p)}`}><div class="look"><Scene x={x} p={p} now tall /></div>
      <div class="tale"><p class="kind">{spec(x, p, "mood")}</p><h1>{nameOf(x, p)}</h1><div class="body"><Paras text={L(x, p, "body")} /></div>
        <BigPrice x={x} v={first} /><Buy x={x} d={d} /><Facts x={x} d={d} />
        {notes.length > 0 && <section class="day"><h2>{x.t("كيف بيتغيّر على جلدك", "How it changes on your skin")}</h2><ol>{notes.map(([k, ar, en]) => <li class={k}><span>{x.t(ar, en)}</span><strong>{spec(x, p, k)}</strong></li>)}</ol>{last && <p>{x.t("بيدوم على الجلد", "Lasts on skin")} {last}</p>}</section>}</div>
      {d.more.length > 0 && <section class="others"><h2>{x.t("ولمزاج ثاني", "For another mood")}</h2><div class="screens">{d.more.slice(0, 4).map((m) => <a href={to(x, m)} class={air(x, m)}><Scene x={x} p={m} tall /><span class="who"><strong>{nameOf(x, m)}</strong><em>{spec(x, m, "mood")}</em><span>{cash(x, m.max_price)}</span></span></a>)}</div></section>}</article>;
  },
};
