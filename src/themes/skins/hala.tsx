/** Hala. A gift is a box, not a product. The buyer fills it piece by piece, sees it full, and the price is always in front of them. */
import type { Row } from "../../db.ts";
import { BigPrice, Brand, Buy, CartLink, Contact, Facts, I, Img, L, LangLink, Legal, Links, Menu, Nothing, Paras, Price, Quick, Said, SearchBox, Sorter, cash, nameOf, num, source, spec, sums, to, type Ctx, type Skin } from "../kit.tsx";

const SIZES = [9, 16, 25];
function Box({ x, list, title, text, button, h = "h1" }: { x: Ctx; list: Row[]; title: string; text?: string; button?: string; h?: "h1" | "h2" }) {
  const H = h, ls = list.filter((p) => p.image && p.variants < 2 && p.free > 0 && !num(p, "count"));
  return <section class="maker" data-box {...sums(x)}>
    <div class="side"><H>{title}</H>{text && <p class="sub">{text}</p>}
      <div class="sizes" role="radiogroup" aria-label={x.t("حجم العلبة", "Box size")}>{SIZES.map((n) => <label><input type="radio" name="size" value={n} checked={n === 9} /><span>{x.t(`${n} ${n < 11 ? "حبات" : "حبة"}`, `${n} pieces`)}</span></label>)}</div>
      <div class="lid"><ol class="slots" data-slots aria-label={x.t("علبتك", "Your box")}>{Array.from({ length: 9 }, () => <li></li>)}</ol></div>
      <p class="left" role="status" data-left data-one={x.t("باقي حبة وحدة", "1 piece to go")} data-many={x.t("باقي {}", "{} to go")} data-full={x.t("العلبة جاهزة", "The box is ready")}>{x.t("باقي 9", "9 to go")}</p>
      <div class="acts"><button type="button" class="btn" data-takebox disabled>{button ?? x.t("أضف العلبة للسلة", "Add the box to the cart")} <b data-boxsum>{cash(x, 0)}</b></button><button type="button" class="btn ghost" data-fill>{x.t("عبّيها عني", "Fill it for me")}</button></div></div>
    <ul class="tray">{ls.map((p) => <li><button type="button" data-put={p.first_variant} data-price={p.price} data-free={p.free} data-name={nameOf(x, p)} class={p.cut ? undefined : "flat"}><Img x={x} src={p.image} sizes="200px" /><strong>{nameOf(x, p)}</strong><span>{spec(x, p, "inside")}</span><b>{cash(x, p.price)}</b></button>{spec(x, p, "has") && <small>{x.t("فيها ", "Contains ")}{spec(x, p, "has")}</small>}</li>)}</ul></section>;
}
const Piece = ({ x, p, h = "h2" }: { x: Ctx; p: Row; h?: "h2" | "h3" }) => { const H = h; return <li class={p.cut ? undefined : "flat"}><a href={to(x, p)}><Img x={x} src={p.image} sizes="(max-width:899px) 50vw, 25vw" /><H>{nameOf(x, p)}</H><span>{spec(x, p, "inside")}</span></a><p><Price x={x} p={p} /><Quick x={x} p={p} label={I.plus} /></p></li>; };

export const hala: Skin = {
  Head: ({ x }) => <header class="mast"><div class="tools"><Menu x={x} /><nav aria-label={x.t("الرئيسية", "Main")}><Links x={x} n={2} /></nav></div><Brand x={x} /><div class="tools end"><LangLink x={x} /><CartLink x={x} word /></div></header>,
  Foot: ({ x }) => <footer class="foot"><Brand x={x} /><p>{L(x, x.set, "tagline")}</p><div><Contact x={x} /></div><div><Legal x={x} /></div></footer>,
  home: (x, sections, d) => {
    let used = false;
    return sections.map((s) => {
      if (s.type === "hero") { const h = used ? "h2" : "h1"; used = true; return <Box x={x} list={d.all} title={L(x, s, "title")} text={L(x, s, "text")} button={L(x, s, "button")} h={h} />; }
      if (s.type === "products") return <section class="shelf1"><h2>{L(x, s, "title")}</h2><ul class="pieces">{source(s, d).map((p) => <Piece x={x} p={p} h="h3" />)}</ul></section>;
      return <Said x={x} s={s} />;
    });
  },
  list: (x, d) => <section class="shelf1"><header><h1>{d.title}</h1><div><SearchBox x={x} value={d.q} /><Sorter x={x} d={d} /></div></header>{d.list.length ? <ul class="pieces">{d.list.map((p) => <Piece x={x} p={p} />)}</ul> : <Nothing x={x} />}</section>,
  product: (x, d) => {
    const { p, first } = d;
    return <><article class="bite"><div class={p.cut ? "plate1" : "plate1 flat"}><Img x={x} src={p.image} alt={nameOf(x, p)} sizes="(max-width:899px) 90vw, 50vw" now /></div><div class="about"><h1>{nameOf(x, p)}</h1>{spec(x, p, "inside") && <p class="inside">{spec(x, p, "inside")}</p>}<BigPrice x={x} v={first} /><div class="body"><Paras text={L(x, p, "body")} /></div><Buy x={x} d={d} />{spec(x, p, "has") && <p class="has"><strong>{x.t("انتبه، فيها: ", "Note, contains: ")}</strong>{spec(x, p, "has")}</p>}<Facts x={x} d={d} /></div></article>
      {d.more.length > 0 && <section class="shelf1"><h2>{x.t("جيرانها بالعلبة", "Her neighbours in the box")}</h2><ul class="pieces">{d.more.slice(0, 4).map((m) => <Piece x={x} p={m} h="h3" />)}</ul></section>}</>;
  },
};
