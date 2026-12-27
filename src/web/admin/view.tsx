import type { Child } from "hono/jsx";
import { csrfFor } from "../../core/crypto.ts";
import { can, roleName, type Permission } from "../../core/permissions.ts";
import { asset, fontHref } from "../assets.ts";
import { Html, cash, db, flash, imageUrl, type C } from "../http.tsx";
import type { profitAndLoss } from "../../modules/accounting.ts";
import qrcode from "qrcode-generator";
import { statusName, type Status } from "../../modules/orders.ts";

const P = (d: string) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
export const icons = {
  search: P("M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.500 4.500"), print: P("M7 9V4h10v5M7 17H4v-8h16v8h-3M7 14h10v6H7z"), home: P("M4 11l8-7 8 7v9h-5v-6H9v6H4z"), orders: P("M5 8h14l-1.2 11.5H6.2zM9 8V6.5a3 3 0 0 1 6 0V8"), pos: P("M4 5h16v11H4zM9 20h6M12 16v4M8 9h8M8 12h4"), products: P("M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"),
  stock: P("M4 20V9l8-5 8 5v11M8 20v-8h8v8M8 16h8"), purchases: P("M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a1.8 1.8 0 1 0 0-3.6A1.8 1.8 0 0 0 7 19zM17 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z"), customers: P("M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2.200.8 3.500 2.700 3.500 5.500"),
  store: P("M4 9l1.500-5h13L20 9M4 9v11h16V9M4 9c0 3 4 3 4 0 0 3 4 3 4 0 0 3 4 3 4 0 0 3 4 3 4 0M10 20v-5h4v5"), funnels: P("M4 5h16l-6 7v7l-4-2v-5z"), offers: P("M12 3h8v8l-9.500 9.500-8-8zM16.500 8.500a1 1 0 1 0 0-2 1 1 0 0 0 0 2z"), left: P("M3 4h2.500l2 11h10l2-8H6.500M9 20a1.300 1.300 0 1 0 0-2.600A1.300 1.300 0 0 0 9 20zM16.500 20a1.300 1.300 0 1 0 0-2.600 1.300 1.300 0 0 0 0 2.600z"), reviews: P("M12 4l2.400 5 5.500.7-4 3.800 1 5.500-4.900-2.700L7.100 19l1-5.500-4-3.800 5.500-.7z"), ads: P("M4 10v4l3 .5L9 20h2.500L10 15l9 3V5L7 9.500zM21.500 10v3"), reports: P("M4 20V10h4v10M10 20V4h4v16M16 20v-7h4v7M3 20h18"), staff: P("M12 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM5 20c0-4 3-6 7-6s7 2 7 6zM12 14v3"), couriers: P("M3 7h11v9H3zM14 10h4l3 3v3h-7M7.500 18.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM17 18.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM5 4h6"), money: P("M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 9v6M18 9v6"), call: P("M6 3h4l1.500 5-2.500 1.500a12 12 0 0 0 5.500 5.500L16 12.500l5 1.500v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z"), chat: P("M4 20l1.300-4A8.200 8.200 0 1 1 8.500 19zM9 9.500c0 3 2.500 5.500 5.500 5.500"), settings: P("M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM9 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z"),
};
type Sub = [href: string, ar: string, en: string, perm: Permission];
interface Nav { group?: [string, string]; key: keyof typeof icons; ar: string; en: string; sub: Sub[] }
/** Eight places in three groups: the daily work, growing the shop, and running it. Pages that belong together open under their place. */
const NAV: Nav[] = [
  { key: "home", ar: "الرئيسية", en: "Home", sub: [["/app", "الرئيسية", "Home", "home"]] },
  { key: "orders", ar: "الطلبات", en: "Orders", sub: [["/app/orders/board", "كل الطلبات", "All orders", "orders"], ["/app/pos", "بيع مباشر", "Sell now", "pos"], ["/app/quotes", "عروض الأسعار", "Quotes", "orders"], ["/app/orders/settle", "حساب المندوب", "Courier cash", "refund"], ["/app/couriers", "شركات التوصيل", "Couriers", "settings"]] },
  { key: "products", ar: "المنتجات", en: "Products", sub: [["/app/products", "كل المنتجات", "All products", "products"], ["/app/stock", "المخزون", "Stock", "stock"], ["/app/purchases", "المشتريات", "Buying", "purchases"], ["/app/products/prices", "الأسعار", "Prices", "products"], ["/app/labels", "الملصقات", "Labels", "products"]] },
  { key: "customers", ar: "الزبائن", en: "Customers", sub: [["/app/customers", "كل الزبائن", "All customers", "customers"], ["/app/customers/tasks", "المتابعات", "Follow-ups", "customers"], ["/app/left", "سلات ما كملت", "Left baskets", "customers"], ["/app/reviews", "الآراء", "Reviews", "store"]] },
  { group: ["كبّر محلك", "Grow"], key: "store", ar: "متجري", en: "My shop", sub: [["/app/store", "الشكل والقوالب", "Look and templates", "store"]] },
  { key: "ads", ar: "التسويق", en: "Marketing", sub: [["/app/funnels", "صفحات البيع", "Sales pages", "funnels"], ["/app/offers", "العروض", "Offers", "funnels"], ["/app/settings/codes", "أكواد الخصم", "Discount codes", "settings"], ["/app/ads", "الإعلانات", "Ads", "funnels"]] },
  { group: ["الإدارة", "Run"], key: "money", ar: "الفلوس", en: "Money", sub: [["/app/money", "الربح والمصاريف", "Profit and costs", "finance"], ["/app/reports", "التقارير", "Reports", "finance"], ["/app/staff", "الموظفين", "Staff", "finance"], ["/app/money/books", "الدفاتر", "The books", "finance"]] },
  { key: "settings", ar: "الإعدادات", en: "Settings", sub: [["/app/settings", "الإعدادات", "Settings", "settings"]] },
];
const NEW: Sub[] = [["/app/products/new", "منتج", "Product", "products"], ["/app/pos", "بيع مباشر", "Counter sale", "pos"], ["/app/funnels/new", "صفحة بيع", "Sales page", "funnels"], ["/app/customers#add", "زبون", "Customer", "customers"], ["/app/quotes/new", "عرض سعر", "Quote", "orders"], ["/app/purchases/new", "فاتورة شراء", "Purchase", "purchases"], ["/app/money#cost", "مصروف", "Cost", "finance"]];
/** The page we are on: the longest address in the menu that the current one starts with. */
function place(path: string, on: string) {
  let best = "", key = ""; if (/^\/app\/orders(\/(?!settle)|$)/.test(path)) path = "/app/orders/board";
  for (const n of NAV) for (const [h] of n.sub) if ((path === h || (h !== "/app" && path.startsWith(h + "/"))) && h.length > best.length) { best = h; key = n.key; }
  return { best, key: key || on };
}
async function Fresh({ c }: { c: C }) { const n = (await db(c, (d) => d.one("select count(*)::int n from orders where status = 'new'")))!.n; return n ? <i>{n}</i> : <></>; }

export function Panel({ c, title, on, actions, wide, fonts = [], children }: { c: C; title: string; on: string; actions?: Child; wide?: boolean; fonts?: string[]; children?: Child }) {
  const s = c.get("session"), { t, lang } = c.var, msg = flash(c), may = (x: Sub) => can(s.role!, x[3]), here = place(c.req.path, on), items = NAV.map((n) => ({ ...n, sub: n.sub.filter(may) })).filter((n) => n.sub.length), fresh = NEW.filter(may), bar = items.filter((n) => ["home", "orders", "products"].includes(n.key)), word = t("ابحث أو اكتب شو بدك", "Search or say what you want");
  const Item = (n: Nav) => <a href={n.sub[0][0]} aria-current={here.key === n.key ? (here.best === n.sub[0][0] ? "page" : "true") : undefined}>{icons[n.key]}<span>{n.sub.length === 1 ? t(n.sub[0][1], n.sub[0][2]) : t(n.ar, n.en)}</span>{n.key === "orders" && can(s.role!, "orders") && <Fresh c={c} />}</a>;
  return <Html lang={lang} title={`${title} | ${s.tenantName}`} bar="#e4e8f1" css={[fontHref("IBM Plex Sans Arabic"), ...new Set(["Alexandria", ...fonts].map(fontHref)), asset("panel.css")]} js={[asset("panel.js")]} body={wide ? "panel wide" : "panel"}>
    <a class="skip" href="#main">{t("انتقل للمحتوى", "Skip to content")}</a>
    <aside class="side" id="menu"><a class="logo" href="/app"><img src="/assets/icon.svg" alt="" width="34" height="34" /><span>{s.tenantName}</span></a>
      <div class="quick"><a class="askbar" href="/app/ask" data-ask>{icons.search}<span>{t("ابحث أو نفّذ", "Find or do")}</span><kbd>Ctrl K</kbd></a>{fresh.length > 0 && <details class="new"><summary aria-label={t("أضف جديد", "Add new")}>{P("M12 5v14M5 12h14")}</summary><div>{fresh.map(([h, a, e]) => <a href={h}>{t(a, e)}</a>)}</div></details>}</div>
      <nav aria-label={t("القائمة", "Menu")}>{items.map((n) => <>{n.group && <small>{t(...n.group)}</small>}{here.key === n.key ? <div class="tab on">{Item(n)}{n.sub.length > 1 && <ul>{n.sub.map(([h, a, e]) => <li><a href={h} aria-current={h === here.best ? "page" : undefined}>{t(a, e)}</a></li>)}</ul>}</div> : <div class="tab">{Item(n)}</div>}</>)}</nav>
      <div class="me"><a href="/app/account"><b>{s.userName}</b><small>{t(...roleName[s.role!])}</small></a><a href={`?lang=${lang === "ar" ? "en" : "ar"}`}>{lang === "ar" ? "English" : "عربي"}</a><F c={c} action="/logout"><button class="link">{t("خروج", "Log out")}</button></F></div></aside>
    <main id="main"><header class="top"><h1>{title}</h1><div class="actions">{actions}</div></header>{msg && <p class="flash" role="status">{msg}</p>}{on !== "plan" && <PlanNote c={c} />}{children}</main>
    <nav class="bar" aria-label={t("تنقّل سريع", "Quick menu")}>{bar.slice(0, 2).map(Item)}<a class="mid" href="/app/ask" data-ask aria-label={word}>{icons.search}<span>{t("ابحث", "Find")}</span></a>{bar.slice(2).map(Item)}<a href="#menu" data-menu>{P("M4 7h16M4 12h16M4 17h16")}<span>{t("المزيد", "More")}</span></a></nav>
    <dialog class="ask" id="ask" aria-label={word}><form method="dialog"><label>{icons.search}<input type="search" name="q" autocomplete="off" placeholder={word} aria-label={word} /></label><button aria-label={t("سكّر", "Close")}>Esc</button></form><div class="asked" aria-live="polite" data-hint><p>{t("اكتب اسم زبون أو منتج أو رقم طلب. أو اكتب الشغلة نفسها:", "Type a buyer, a product or an order number. Or write the job itself:")}</p><div class="try">{([["orders", "أكّد 12", "confirm 12"], ["products", "سعر العطر 9", "price perfume 9"], ["stock", "زيد 5 عطر", "add 5 perfume"], ["finance", "مصروف 20 إعلانات", "expense 20 ads"]] as [Permission, string, string][]).filter((x) => can(s.role!, x[0])).map(([, a, e]) => <button type="button" data-try>{t(a, e)}</button>)}</div></div></dialog></Html>;
}
/** Said early and plainly: the owner should never be surprised by a closed shop. */
function PlanNote({ c }: { c: C }) {
  const { standing: p, role } = c.get("session"), { t } = c.var; if (role !== "owner" || (p.state !== "grace" && p.state !== "ended" && p.days > 3)) return null;
  return <a class="strip" href="/app/plan">{p.state === "ended" ? t("انتهت المدة ومتجرك مسكّر للزبائن. جدّد عشان يفتح.", "Your time has ended and your shop is closed to buyers. Renew to open it.") : p.state === "grace" ? t("انتهت المدة. متجرك مفتوح كم يوم زيادة عشان ما تخسر طلبات. جدّد هلأ.", "Your time has ended. Your shop stays open a few more days so you lose no orders. Renew now.") : p.state === "trial" ? t(`باقي ${p.days === 1 ? "يوم" : p.days === 2 ? "يومين" : p.days + " أيام"} من التجربة. اختار خطتك.`, `${p.days} ${p.days === 1 ? "day" : "days"} left in your trial. Choose a plan.`) : t(`اشتراكك بينتهي بعد ${p.days === 1 ? "يوم" : p.days === 2 ? "يومين" : p.days + " أيام"}. ما بيتجدّد لحاله.`, `Your plan ends in ${p.days} ${p.days === 1 ? "day" : "days"}. It doesn't renew by itself.`)}</a>;
}
/** Every form in the panel: carries the CSRF key and shows its own errors without losing what was typed. */
export function F({ c, action, children, ...rest }: { c: C; action: string; children?: Child; [k: string]: any }) {
  return <form method="post" action={action} data-ajax {...rest}><input type="hidden" name="_csrf" value={csrfFor(c.get("session").token)} />{children}<p class="err" role="alert" hidden></p></form>;
}
export const Field = ({ label, hint, children }: { label: string; hint?: string; children?: Child }) => <label class="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
/** The products of an order as small pictures. */
export const Pics = ({ l }: { l: (string | null)[] }) => <span class="pics" aria-hidden="true">{l.slice(0, 3).map((x) => <img src={imageUrl(x, "/app", 480)} alt="" width="54" height="54" loading="lazy" />)}</span>;
export const Status_ = ({ c, s }: { c: C; s: string }) => <span class={`pill s-${s}`}>{c.var.t(...statusName[s as Status])}</span>;
export const Empty = ({ title, text, href, cta }: { title: string; text: string; href?: string; cta?: string }) => <div class="empty"><strong>{title}</strong><p>{text}</p>{href && <a class="btn" href={href}>{cta}</a>}</div>;
export const Tabs = ({ items, on }: { items: [string, string, number?][]; on: string }) => <nav class="tabs">{items.map(([h, l, n]) => <a href={h} aria-current={h === on ? "page" : undefined}>{l}{n ? <b>{n}</b> : null}</a>)}</nav>;
export const Num = ({ c, v }: { c: C; v: number }) => <bdi class={v < 0 ? "num neg" : "num"}>{cash(c, v)}</bdi>;
export const settingsTabs = (c: C, on: string) => { const { t } = c.var, own = c.get("session").role === "owner"; return <Tabs on={on} items={[["/app/settings", t("المتجر", "Shop")], ["/app/settings/delivery", t("التوصيل", "Delivery")], ["/app/settings/tax", t("الضريبة", "Tax")], ["/app/settings/links", t("الربط", "Connections")],
  ...(own ? [["/app/settings/team", t("الفريق", "Team")], ["/app/plan", t("الاشتراك", "Plan")], ["/app/settings/data", t("بياناتك", "Your data")]] as [string, string][] : []), ["/app/settings/log", t("سجل النشاط", "Activity log")]]} />; };
export const offerTabs = (c: C, on: string) => { const { t } = c.var; return <Tabs on={on} items={[["/app/offers", t("عروض بتنحسب لحالها", "Automatic offers")], ...(can(c.get("session").role!, "settings") ? [["/app/settings/codes", t("أكواد ورصيد", "Codes and credit")]] as [string, string][] : [])]} />; };
/** Stars as text for the owner's lists; the number is read out by screen readers. */
export const Stars5 = ({ n }: { n: number }) => <span class="s5" role="img" aria-label={`${n}/5`}>{"★".repeat(Math.round(n))}<i>{"★".repeat(5 - Math.round(n))}</i></span>;
export function Qr({ text, label }: { text: string; label: string }) {
  const q = qrcode(0, "M"); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ""; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return <svg class="qr" viewBox={`-3 -3 ${n + 6} ${n + 6}`} role="img" aria-label={label}><rect x="-3" y="-3" width={n + 6} height={n + 6} fill="#fff" /><path d={d} fill="#000" /></svg>;
}

type Balance = { code: string; balance: number }; type Pl = Awaited<ReturnType<typeof profitAndLoss>>;
/** Every dinar of the business, by the place it is in right now. */
export function moneyParts(c: C, all: Balance[]) {
  const { t } = c.var, b = (...k: string[]) => all.filter((x) => k.includes(x.code)).reduce((a, x) => a + x.balance, 0);
  const parts = ([["m1", b("1000", "1010"), t("معك: الصندوق والبنك", "With you: cash and bank"), "/app/money/books"], ["m2", b("1110"), t("مع المندوب", "With the courier"), "/app/orders/settle"], ["m3", b("1200", "1210"), t("بضاعة بسعر التكلفة", "Goods, at cost"), "/app/stock"], ["m4", b("1100"), t("عند الزبائن", "Owed by customers"), "/app/orders"]] as [string, number, string, string][]).filter((x) => x[1] > 0);
  return { parts, whole: parts.reduce((a, x) => a + x[1], 0), owe: b("2000") };
}
export function Where({ c, all }: { c: C; all: Balance[] }) {
  const { t } = c.var, { parts, whole, owe } = moneyParts(c, all);
  return <section class="card where"><h2>{t("وين مصاريك هلأ", "Where your money is now")}</h2><b class="whole"><bdi>{cash(c, whole)}</bdi></b><div class="line" aria-hidden="true">{parts.map(([k, v]) => <i class={k} data-f={Math.round((v / (whole || 1)) * 1000)}></i>)}</div><ul>{parts.map(([k, v, l, h]) => <li><i class={k}></i><a href={h}>{l}</a><b><bdi>{cash(c, v)}</bdi></b></li>)}</ul>{owe > 0 && <p>{t("وعليك للموردين", "You owe suppliers")} <bdi>{cash(c, owe)}</bdi></p>}</section>;
}
/** Sales at the top, each cost takes its piece, and what is left is the owner's. */
export function Fall({ c, pl }: { c: C; pl: Pl }) {
  const { t } = c.var, pc = (v: number) => pl.income > 0 ? Math.min(100, Math.max(0, Math.round((v / pl.income) * 1000) / 10)) : 0; let sunk = 0;
  return <dl class="fall"><dt>{t("مبيعات تسلّمت", "Delivered sales")}</dt><dd><i data-w="100" data-a="0"></i><Num c={c} v={pl.income} /></dd>{([[t("تكلفة البضاعة", "Cost of goods"), pl.cogs], ...pl.costs.map((k) => [t(k.name_ar, k.name_en), k.balance])] as [string, number][]).map(([l, v]) => { sunk += v; return <><dt>{l}</dt><dd class="out"><i data-w={pc(v)} data-a={Math.max(0, 100 - pc(sunk))}></i><Num c={c} v={-v} /></dd></>; })}<dt class="t">{t("الباقي إلك", "Left for you")}</dt><dd class="t"><i data-w={pc(pl.profit)} data-a="0"></i><Num c={c} v={pl.profit} /></dd></dl>;
}
