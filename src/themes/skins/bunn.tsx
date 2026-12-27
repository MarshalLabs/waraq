/** Bunn. Coffee people choose by taste, not by country. Posters pull them in, the taste map decides, and the recipe makes sure the cup is good. */
import type { Row } from "../../db.ts";
import { BigPrice, Brand, Buy, CartLink, Contact, Facts, Faq, Img, L, LangLink, Legal, Links, Menu, Nothing, Paras, Price, SearchBox, Sorter, cash, go, nameOf, num, pairs, source, spec, storyText, tint, to, vars, word, type Ctx, type Skin } from "../kit.tsx";

const fit = (x: Ctx, name: string, k = 150, max = 24) => vars(x, { fs: `${Math.min(max, k / Math.max(4, [...name].length)).toFixed(2)}cqw` });
const Poster = ({ x, p, kind, h = "h2" }: { x: Ctx; p: Row; kind: string; h?: "h2" | "h3" }) => { const H = h, name = nameOf(x, p), notes = spec(x, p, "notes").split(/[،,]/).map((n) => n.trim()).filter(Boolean); return <article class={`poster ${kind} ${tint(x, p, "#e4570f")}`}><a href={to(x, p)}><H class={fit(x, name, kind === "wide" ? 88 : 118, kind === "wide" ? 17 : 27)}>{name}</H><span class={p.cut ? "bag" : "bag print"}><Img x={x} src={p.image} sizes={kind === "wide" ? "50vw" : "36vw"} /></span><ul>{notes.map((n) => <li>{n}</li>)}</ul><span class="foot1"><span>{spec(x, p, "origin")}</span><Price x={x} p={p} /></span></a></article>; };
const KIND = ["wide", "tall", "tall", "tall", "tall", "wide flip"];
/** Two questions people can answer without knowing coffee: fruity or nutty, light or strong. */
const TasteMap = ({ x, list, title }: { x: Ctx; list: Row[]; title: string }) => { const ls = list.filter((p) => num(p, "fruit") !== null && num(p, "bold") !== null); return ls.length > 2 && <section class="taste"><div class="ask"><h2>{title}</h2><p>{x.t("اكبس على النقطة الأقرب لذوقك.", "Tap the dot closest to your taste.")}</p><div data-for="taste" class="hit">{ls.map((p) => <a href={to(x, p)} class={tint(x, p, "#e4570f")}><Img x={x} src={p.image} sizes="120px" /><span><strong>{nameOf(x, p)}</strong>{spec(x, p, "notes")}<b>{cash(x, p.price)}</b></span></a>)}</div></div>
  <div class="map" data-pick="taste" role="radiogroup" aria-label={title}><i class="n">{x.t("قوية", "Strong")}</i><i class="s">{x.t("خفيفة", "Light")}</i><i class="e">{x.t("فواكه وحموضة", "Fruity")}</i><i class="w">{x.t("شوكولاتة ومكسرات", "Chocolate and nuts")}</i>{ls.map((p, i) => <label class={`${tint(x, p, "#e4570f")} ${vars(x, { px: `${8 + num(p, "fruit")! * 0.84}%`, py: `${8 + num(p, "bold")! * 0.84}%` })}`}><input type="radio" name="taste" checked={i === 1} /><span>{nameOf(x, p)}</span></label>)}</div></section>; };
const Brew = ({ x }: { x: Ctx }) => <section class="brew" data-brew><div><h2>{x.t("كم كاسة؟", "How many cups?")}</h2><div class="cups"><button type="button" data-cup="-1" aria-label={x.t("كاسة أقل", "One cup less")}>−</button><output>2</output><button type="button" data-cup="1" aria-label={x.t("كاسة زيادة", "One cup more")}>+</button></div></div>
  <div class="how" role="group" aria-label={x.t("طريقة التحضير", "Brewing method")}>{[["filter", "فلتر", "Filter", 15, 240, x.t("3 دقايق", "3 minutes"), "93°"], ["pot", "غلّاية", "Pot", 7, 70, x.t("لحد ما ترتفع الرغوة", "Until the foam rises"), x.t("نار هادية", "Low heat")], ["esp", "إسبريسو", "Espresso", 18, 36, x.t("28 ثانية", "28 seconds"), "9 bar"]].map(([k, ar, en, g, w, time, heat], i) => <button type="button" aria-pressed={i ? "false" : "true"} data-g={String(g)} data-w={String(w)} data-time={String(time)} data-heat={String(heat)}>{x.t(String(ar), String(en))}</button>)}</div>
  <dl><div><dd data-out="g">30</dd><dt>{x.t("غرام قهوة", "grams of coffee")}</dt></div><div><dd data-out="w">480</dd><dt>{x.t("مل مي", "ml of water")}</dt></div><div><dd data-out="time">{x.t("3 دقايق", "3 minutes")}</dd><dt>{x.t("وقت", "time")}</dt></div></dl></section>;

export const bunn: Skin = {
  Head: ({ x }) => <header class="mast"><nav aria-label={x.t("الرئيسية", "Main")}><Links x={x} n={3} /></nav><Brand x={x} /><div class="tools"><LangLink x={x} /><CartLink x={x} word /><Menu x={x} /></div></header>,
  Foot: ({ x }) => <footer class="foot"><Brand x={x} /><p>{L(x, x.set, "tagline")}</p><div><Contact x={x} /></div><div><Legal x={x} /></div></footer>,
  home: (x, sections, d) => {
    let h1 = false;
    return sections.map((s) => {
      if (s.type === "hero") { const H = h1 ? "h2" : "h1"; h1 = true; return <section class={s.image ? "front" : "front bare"}><H class={fit(x, L(x, s, "title"), 158, 30)}>{L(x, s, "title")}</H>{s.image && <Img x={x} src={s.image} sizes="100vw" now />}<div><p>{L(x, s, "text")}</p><a class="btn" href="#coffee">{L(x, s, "button")}</a></div></section>; }
      if (s.type === "products") { const ls = source(s, d); return <><div class="posters" id="coffee" aria-label={L(x, s, "title")}>{ls.map((p, i) => <Poster x={x} p={p} kind={KIND[i % 6]} />)}</div><TasteMap x={x} list={d.all} title={x.t("مش عارف شو تختار؟", "Not sure which one?")} /><Brew x={x} /></>; }
      if (s.type === "story") { const text = storyText(x, s); return text && <section class="tell"><h2>{L(x, s, "title")}</h2><div><Paras text={text} /></div></section>; }
      if (s.type === "categories") return <nav class="lanes" aria-label={L(x, s, "title")}>{x.cats.map((k) => <a href={go(x, `/shop?cat=${encodeURIComponent(k.slug)}`)}>{nameOf(x, k)}</a>)}</nav>;
      if (s.type === "promises") return <section class="tell"><h2>{x.t("وعد", "A promise")}</h2><div>{pairs(L(x, s, "items")).map(([a, b]) => <p><strong>{a}</strong>{b && <><br />{b}</>}</p>)}</div></section>;
      if (s.type === "faq") return <section class="qa faq"><h2>{L(x, s, "title")}</h2><div><Faq x={x} s={s} /></div></section>;
      if (s.type === "banner") return <section class="tell"><h2>{L(x, s, "title")}</h2><a class="btn" href={x.set.phone ? `tel:${x.set.phone}` : go(x, "/shop")}>{L(x, s, "button")}</a></section>;
      return <section class="tell"><h2>{L(x, s, "title")}</h2><p class="reach"><Contact x={x} /></p></section>;
    });
  },
  list: (x, d) => <><header class="listhead"><h1>{d.title}</h1><div><SearchBox x={x} value={d.q} /><Sorter x={x} d={d} /></div></header>{d.list.length ? <ul class="menu1">{d.list.map((p) => <li class={tint(x, p, "#e4570f")}><a href={to(x, p)}><h2>{nameOf(x, p)}</h2><span class="n">{spec(x, p, "notes")}</span><Img x={x} src={p.image} sizes="200px" /><Price x={x} p={p} /></a></li>)}</ul> : <Nothing x={x} />}</>,
  product: (x, d) => {
    const { p, first } = d, name = nameOf(x, p), notes = spec(x, p, "notes").split(/[،,]/).map((n) => n.trim()).filter(Boolean), roast = num(p, "roast");
    return <><article class={`cup ${tint(x, p, "#e4570f")}`}><h1 class={fit(x, name, 165, 34)}>{name}</h1><div class={p.cut ? "bag" : "bag print"}><Img x={x} src={p.image} alt={name} sizes="(max-width:900px) 80vw, 40vw" now /></div>
      <div class="left"><p class="origin">{spec(x, p, "origin")}</p><ul>{notes.map((n) => <li>{n}</li>)}</ul>{roast && <p class="roast"><span>{x.t("التحميص", "Roast")}</span>{[1, 2, 3, 4, 5].map((i) => <i class={i <= roast ? "on" : ""}></i>)}<b class="skip2">{roast}/5</b></p>}</div>
      <div class="deal"><div class="body"><Paras text={L(x, p, "body")} /></div><BigPrice x={x} v={first} /><Buy x={x} d={d} legend={p.option_name ? x.t(`${p.option_name}: شو بتستخدم؟`, `${word("en", p.option_name)}: what do you brew with?`) : undefined} /><Facts x={x} d={d} /></div></article>
      <Brew x={x} />
      {d.more.length > 0 && <div class="posters three">{d.more.slice(0, 3).map((m) => <Poster x={x} p={m} kind="tall" />)}</div>}</>;
  },
};
