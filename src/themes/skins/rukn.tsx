/** Rukn. The question with furniture is never "is it nice", it is "will it fit". So pieces stand next to each other at their true size, and every page measures. */
import type { Row } from "../../db.ts";
import { BigPrice, Brand, Buy, CartLink, Contact, Facts, Faq, Img, L, LangLink, Legal, Links, Menu, Nothing, Paras, Price, SearchBox, Sorter, go, nameOf, num, pairs, pics, source, spec, storyText, to, vars, type Ctx, type Skin } from "../kit.tsx";

const Cm = ({ x, n }: { x: Ctx; n: number }) => <bdi>{n} {x.t("سم", "cm")}</bdi>;
/** Items with a known height stand on one floor line. A 193 cm lamp is really four times a 48 cm one. */
function Lineup({ x, list, title, h }: { x: Ctx; list: Row[]; title: string; h: "h1" | "h2" }) {
  const H = h, ls = list.filter((p) => num(p, "h") && num(p, "w")), rest = list.filter((p) => !ls.includes(p));
  return <>{ls.length > 1 && <section class="floor"><div class="top"><H>{title}</H><p>{x.t("الخط الواحد 50 سم. اسحب لتشوف الباقي.", "Each line is 50 cm. Scroll sideways for more.")}</p></div>
    <div class="track" tabindex={0} role="region" aria-label={title}><div class="rule" aria-hidden="true">{[200, 150, 100, 50].map((n) => <i class={vars(x, { at: `${n / 2.1}%` })}><span><Cm x={x} n={n} /></span></i>)}</div>
      {ls.map((p) => <a href={to(x, p)} class={`stand ${vars(x, { h: num(p, "h"), w: num(p, "w") })}${/مراي|mirror/i.test(p.name_ar + p.name_en) ? " wall" : ""}`}><span class="obj"><Img x={x} src={p.image} sizes="30vw" /></span><span class="lab"><strong>{nameOf(x, p)}</strong><span><Cm x={x} n={num(p, "w")!} /></span><Price x={x} p={p} /></span></a>)}</div></section>}
    {rest.length > 0 && <section class="loose">{rest.map((p) => <Piece x={x} p={p} />)}</section>}</>;
}
const Piece = ({ x, p }: { x: Ctx; p: Row }) => <article class="piece"><a href={to(x, p)}><span class={p.cut ? "box" : "box full"}><Img x={x} src={p.image} sizes="(max-width:700px) 90vw, 32vw" /></span><strong>{nameOf(x, p)}</strong><Price x={x} p={p} />{num(p, "w") && <small><bdi>{num(p, "w")} × {num(p, "d") ?? "·"} × {num(p, "h")}</bdi> {x.t("سم", "cm")}</small>}</a></article>;

export const rukn: Skin = {
  Head: ({ x }) => <header class="sill"><Brand x={x} /><nav aria-label={x.t("الرئيسية", "Main")}><Links x={x} n={4} /></nav><div class="tools"><LangLink x={x} /><CartLink x={x} word /><Menu x={x} /></div></header>,
  Foot: ({ x }) => <footer class="foot"><div><Brand x={x} /><p>{L(x, x.set, "tagline")}</p></div><nav><Links x={x} n={6} /></nav><div><Contact x={x} /></div><div><Legal x={x} /></div></footer>,
  home: (x, sections, d) => {
    let h1 = false;
    return <>{sections.map((s) => {
      if (s.type === "hero") {
        const H = h1 ? "h2" : "h1"; h1 = true; const spots = (s.spots ?? []).map((k) => ({ ...k, p: d.all.find((p) => p.slug === k.slug) })).filter((k) => k.p), lead = d.all.find((p) => p.free > 0);
        return <section class={s.image ? "room" : "room plain"}>{s.image ? <div class="frame" data-pan><div class="photo"><Img x={x} src={s.image} sizes="(max-width:800px) 180vw, 100vw" now />{spots.map((k) => <details class={`spot ${vars(x, { x: `${k.x}%`, y: `${k.y}%` })}${k.x < 30 ? " a" : k.x > 65 ? " z" : ""}`} name="spot"><summary aria-label={nameOf(x, k.p!)}><i></i></summary><a href={to(x, k.p!)}><strong>{nameOf(x, k.p!)}</strong><Price x={x} p={k.p!} /><span>{x.t("شوف القطعة", "See the piece")}</span></a></details>)}</div></div> : lead && <a class="lead" href={to(x, lead)}><Img x={x} src={lead.image} sizes="60vw" now /></a>}
          <div class="say"><H>{L(x, s, "title")}</H><p>{L(x, s, "text")}</p><a class="btn" href={go(x, "/shop")}>{L(x, s, "button")}</a></div></section>;
      }
      if (s.type === "products") { const f = !h1; h1 = true; return <Lineup x={x} list={source(s, d)} title={L(x, s, "title")} h={f ? "h1" : "h2"} />; }
      if (s.type === "categories") return <section class="index"><h2>{L(x, s, "title")}</h2><ul>{x.cats.map((k) => { const n = d.all.filter((p) => p.category_id === k.id); return <li><a href={go(x, `/shop?cat=${encodeURIComponent(k.slug)}`)}><strong>{nameOf(x, k)}</strong><span class="peek">{n.slice(0, 4).map((p) => <Img x={x} src={p.image} sizes="120px" />)}</span><small>{x.t(`${n.length} قطع`, `${n.length} pieces`)}</small></a></li>; })}</ul></section>;
      if (s.type === "story") { const text = storyText(x, s), p = d.all.find((a) => num(a, "w") && a.cut); return text && <section class="measure">{p && <Measured x={x} p={p} />}<div><h2>{L(x, s, "title")}</h2><Paras text={text} /></div></section>; }
      if (s.type === "promises") return <section class="terms"><ul>{pairs(L(x, s, "items")).map(([a, b]) => <li><strong>{a}</strong><span>{b}</span></li>)}</ul></section>;
      if (s.type === "faq") return <section class="wrap narrow faq"><h2>{L(x, s, "title")}</h2><Faq x={x} s={s} /></section>;
      if (s.type === "banner") return <section class="wrap talk"><h2>{L(x, s, "title")}</h2><a class="btn" href={x.set.phone ? `tel:${x.set.phone}` : go(x, "/shop")}>{L(x, s, "button")}</a></section>;
      return <section class="wrap talk"><h2>{L(x, s, "title")}</h2><p class="reach"><Contact x={x} /></p></section>;
    })}</>;
  },
  list: (x, d) => <><header class="listhead"><h1>{d.title}</h1><div><SearchBox x={x} value={d.q} /><Sorter x={x} d={d} /></div></header>{d.list.length ? <div class="loose">{d.list.map((p) => <Piece x={x} p={p} />)}</div> : <Nothing x={x} />}</>,
  product: (x, d) => {
    const { p, first } = d, spin = p.specs?.spin && pics(p).slice(1).length >= 8 ? pics(p).slice(1) : null, shots = spin ? [] : pics(p), w = num(p, "w"), dp = num(p, "d");
    return <><article class="sheet"><div class="bench">
      {spin ? <figure class="spin" data-spin><div class="reel">{spin.map((s, i) => <Img x={x} src={s} sizes="(max-width:900px) 90vw, 50vw" now={i === 0} cls={i ? "" : "on"} />)}</div><figcaption><label>{x.t("لفّ الكرسي", "Turn it around")}<input type="range" min="0" max={spin.length - 1} value="0" /></label></figcaption></figure> : <Measured x={x} p={p} now />}
      {shots.length > 1 && <div class="thumbs">{shots.map((s, i) => <button type="button" data-show={i} aria-pressed={i === 0 ? "true" : "false"} aria-label={x.t(`صورة ${i + 1}`, `Picture ${i + 1}`)}><Img x={x} src={s} sizes="80px" /></button>)}</div>}</div>
      <div class="info"><h1>{nameOf(x, p)}</h1><BigPrice x={x} v={first} /><div class="body"><Paras text={L(x, p, "body")} /></div>
        {w && <table><tbody><tr><th scope="row">{x.t("العرض", "Width")}</th><td><Cm x={x} n={w} /></td></tr>{dp && <tr><th scope="row">{x.t("العمق", "Depth")}</th><td><Cm x={x} n={dp} /></td></tr>}{num(p, "h") && <tr><th scope="row">{x.t("الارتفاع", "Height")}</th><td><Cm x={x} n={num(p, "h")!} /></td></tr>}{spec(x, p, "material") && <tr><th scope="row">{x.t("المادة", "Material")}</th><td>{spec(x, p, "material")}</td></tr>}</tbody></table>}
        {w && w > 40 && <div class="fit" data-fit data-w={w} data-d={dp ?? 0}><strong>{x.t("بتوسع عندك؟", "Will it fit?")}</strong><label>{x.t("عرض مكانك بالسنتي", "Your space, width in cm")}<input type="number" inputmode="numeric" min="1" max="2000" /></label><p role="status" data-yes={x.t("بتوسع، وبيضل {} سم.", "It fits, with {} cm to spare.")} data-tight={x.t("بتوسع بالضبط، بس بيضل {} سم. اترك شوي مسافة للحركة.", "It just fits, with only {} cm left. Leave some room to move.")} data-no={x.t("ما بتوسع، ناقصك {} سم.", "It does not fit. You are {} cm short.")}></p></div>}
        <Buy x={x} d={d} /><Facts x={x} d={d} /></div></article>
      {d.more.length > 0 && <Lineup x={x} list={[p, ...d.more]} title={x.t("جنب قطع ثانية، بنفس المقياس", "Next to other pieces, at the same scale")} h="h2" />}</>;
  },
};
/** The picture with its real width and height drawn beside it, like a drawing from the workshop. */
const Measured = ({ x, p, now }: { x: Ctx; p: Row; now?: boolean }) => <figure class="measured"><Img x={x} src={p.image} alt={nameOf(x, p)} sizes="(max-width:900px) 90vw, 50vw" now={now} cls={now ? "big" : undefined} />{num(p, "w") && <><i class="dw"><Cm x={x} n={num(p, "w")!} /></i>{num(p, "h") && <i class="dh"><Cm x={x} n={num(p, "h")!} /></i>}</>}</figure>;
