/** Jumla. The buyer already knows the list. So the shop is the order sheet: code, pack, quantity, and a price that drops in front of them. */
import type { Row } from "../../db.ts";
import { unitPrice } from "../../modules/catalog.ts";
import { BigPrice, Brand, Buy, CartLink, Contact, Facts, Faq, Img, L, LangLink, Legal, Menu, Nothing, Paras, Quick, SearchBox, Stepper, cash, go, nameOf, pairs, source, spec, storyText, to, vars, type Ctx, type Skin } from "../kit.tsx";

type Break = { qty: number; off: number };
const tiers = (p: Row, price: number) => [{ qty: 1, off: 0 }, ...((p.breaks ?? []) as Break[])].map((b, i, a) => ({ ...b, to: a[i + 1]?.qty, unit: unitPrice(price, p.breaks, b.qty) }));
const Line = ({ x, p, vs }: { x: Ctx; p: Row; vs: Row[] }) => {
  const one = vs.length <= 1, ts = tiers(p, p.price);
  return <tr class={p.free <= 0 ? "out" : ""} data-line={p.first_variant}><td class="ph"><a href={to(x, p)} tabindex={-1} aria-hidden="true"><Img x={x} src={p.image} sizes="72px" /></a></td>
    <td class="code"><bdi>{p.sku}</bdi></td><th scope="row"><a href={to(x, p)}>{nameOf(x, p)}</a><small>{spec(x, p, "material")}</small></th><td class="pack">{spec(x, p, "pack")}</td>
    <td class="tiers"><ul>{ts.map((t, i) => <li data-from={t.qty} class={i ? "" : "on"}><span>{t.to ? <bdi dir="ltr">{t.qty}–{t.to - 1}</bdi> : ts.length > 1 ? <bdi dir="ltr">{t.qty}+</bdi> : x.t("السعر", "Price")}</span><b>{cash(x, t.unit)}</b></li>)}</ul></td>
    <td class="qty">{p.free <= 0 ? x.t("غير متوفر", "Not available") : one ? <><Stepper x={x} name="q" value={0} min={0} attrs={{ "data-set": p.first_variant }} /><noscript><Quick x={x} p={p} /></noscript></> : <a class="btn ghost" href={to(x, p)}>{x.t("اختر", "Choose")}</a>}</td><td class="tot" data-tot></td></tr>;
};
const Sheet = ({ x, list, vars: v }: { x: Ctx; list: Row[]; vars: Map<string, Row[]> }) => <table class="sheet"><thead><tr><th></th><th>{x.t("الكود", "Code")}</th><th>{x.t("الصنف", "Item")}</th><th>{x.t("التعبئة", "Pack")}</th><th>{x.t("السعر حسب الكمية", "Price by quantity")}</th><th>{x.t("الكمية", "Quantity")}</th><th>{x.t("المجموع", "Total")}</th></tr></thead>
  {[...x.cats, null].map((k) => { const ls = list.filter((p) => (k ? p.category_id === k.id : !x.cats.some((c) => c.id === p.category_id))); return ls.length > 0 && <tbody>{k && <tr class="group" id={`k-${k.slug}`}><th colspan={7}>{nameOf(x, k)}<small>{x.t(`${ls.length} أصناف`, `${ls.length} items`)}</small></th></tr>}{ls.map((p) => <Line x={x} p={p} vs={v.get(p.id) ?? []} />)}</tbody>; })}</table>;
const Tabs = ({ x, on, here }: { x: Ctx; on?: string; here?: boolean }) => <nav class="tabs" aria-label={x.t("الأقسام", "Categories")}>{!here && <a href={go(x, "/shop")} aria-current={!on ? "page" : undefined}>{x.t("الكل", "All")}</a>}{x.cats.map((k) => <a href={here ? `#k-${k.slug}` : go(x, `/shop?cat=${encodeURIComponent(k.slug)}`)} aria-current={on === k.slug ? "page" : undefined}>{nameOf(x, k)}</a>)}</nav>;

export const jumla: Skin = {
  Head: ({ x }) => <header class="plate"><Brand x={x} /><p>{L(x, x.set, "tagline")}</p>{x.set.phone && <a class="call" href={`tel:${x.set.phone}`}><bdi dir="ltr">{x.set.phone}</bdi></a>}<LangLink x={x} /><CartLink x={x} word /><Menu x={x} /></header>,
  Foot: ({ x }) => <><footer class="foot"><Brand x={x} /><div><Contact x={x} /></div><div><Legal x={x} /></div></footer><div class="total" data-total-bar hidden><p><b data-lines>0</b> {x.t("أصناف", "items")}</p><p class="sumline">{x.t("المجموع قبل التوصيل", "Total before delivery")} <strong data-sumtext></strong></p><a class="btn" href={go(x, "/cart")}>{x.t("راجع الطلبية", "Review the order")}</a></div></>,
  home: (x, sections, d) => sections.map((s, n) => {
    const deal = s.type === "hero" ? d.all.find((p) => p.image && p.cut && p.free > 0 && tiers(p, p.price).length > 2) : undefined, steps = deal ? tiers(deal, deal.price).slice(0, 4) : [];
    if (s.type === "hero") return <section class="find"><h1>{L(x, s, "title")}</h1><p>{L(x, s, "text")}</p><SearchBox x={x} hint={x.t("كود أو اسم، مثل: 1001 أو كفوف", "Code or name, such as: 1001 or gloves")} />{deal && <a class="stairs" href={to(x, deal)} aria-label={nameOf(x, deal)}><Img x={x} src={deal.image} sizes="20vw" now /><ol>{steps.map((t, i) => <li class={vars(x, { h: `${Math.round(100 - (i * 62) / (steps.length - 1 || 1))}%` })}><b>{cash(x, t.unit)}</b><span>{x.t(i ? `من ${t.qty}` : "حبة وحدة", i ? `from ${t.qty}` : "just one")}</span></li>)}</ol></a>}</section>;
    if (s.type === "products") return <><Tabs x={x} here />{n === 0 && <h1 class="skip2">{L(x, s, "title")}</h1>}<Sheet x={x} list={source(s, d)} vars={d.vars} /></>;
    if (s.type === "promises") return <section class="terms"><table><tbody>{pairs(L(x, s, "items")).map(([a, b]) => <tr><th scope="row">{a}</th><td>{b}</td></tr>)}</tbody></table></section>;
    if (s.type === "story") { const text = storyText(x, s); return text && <section class="wrap narrow talk"><h2>{L(x, s, "title")}</h2><Paras text={text} /></section>; }
    if (s.type === "faq") return <section class="wrap narrow faq"><h2>{L(x, s, "title")}</h2><Faq x={x} s={s} /></section>;
    if (s.type === "categories") return null;
    if (s.type === "banner") return <section class="wrap narrow talk"><h2>{L(x, s, "title")}</h2><a class="btn" href={x.set.phone ? `tel:${x.set.phone}` : go(x, "/shop")}>{L(x, s, "button")}</a></section>;
    return <section class="wrap narrow talk"><h2>{L(x, s, "title")}</h2><p class="reach"><Contact x={x} /></p></section>;
  }),
  list: (x, d) => <><section class="find short"><h1>{d.title}</h1><SearchBox x={x} value={d.q} hint={x.t("كود أو اسم", "Code or name")} /></section><Tabs x={x} on={d.cat} />{d.list.length ? <Sheet x={x} list={d.list} vars={d.vars} /> : <Nothing x={x} />}</>,
  product: (x, d) => {
    const { p, first } = d, ts = tiers(p, first.price), max = ts[0].unit;
    return <><article class="spec"><div class="pic"><Img x={x} src={p.image} alt={nameOf(x, p)} sizes="50vw" now /></div><div class="data"><p class="big"><bdi>{first.sku}</bdi></p><h1>{nameOf(x, p)}</h1><table><tbody>{spec(x, p, "pack") && <tr><th scope="row">{x.t("التعبئة", "Pack")}</th><td>{spec(x, p, "pack")}</td></tr>}{spec(x, p, "material") && <tr><th scope="row">{x.t("المواصفات", "Details")}</th><td>{spec(x, p, "material")}</td></tr>}{first.free > 0 && <tr><th scope="row">{x.t("في المخزن", "In stock")}</th><td>{first.free}</td></tr>}</tbody></table>
      {ts.length > 1 ? <ol class="steps2">{ts.map((t, i) => <li data-from={t.qty} class={`${i ? "" : "on "}${vars(x, { h: `${Math.round((t.unit / max) * 100)}%` })}`}><b>{cash(x, t.unit)}</b><i></i><span>{x.t(i ? `من ${t.qty}` : "أقل", i ? `from ${t.qty}` : "fewer")}</span>{t.off > 0 && <em><bdi>{t.off}%-</bdi></em>}</li>)}</ol> : <BigPrice x={x} v={first} />}
      <Buy x={x} d={d} add={x.t("أضف للطلبية", "Add to the order")} /><div class="body"><Paras text={L(x, p, "body")} /></div><Facts x={x} d={d} /></div></article>
      {d.more.length > 0 && <Sheet x={x} list={d.more} vars={new Map()} />}</>;
  },
};
