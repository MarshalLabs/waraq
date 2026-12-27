import type { Child } from "hono/jsx";
import { csrfFor } from "../../core/crypto.ts";
import { can, roleName, type Permission } from "../../core/permissions.ts";
import { asset, fontHref } from "../assets.ts";
import { Html, cash, flash, imageUrl, type C } from "../http.tsx";
import type { profitAndLoss } from "../../modules/accounting.ts";
import qrcode from "qrcode-generator";
import { statusName, type Status } from "../../modules/orders.ts";

const P = (d: string) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
export const icons = {
  home: P("M4 11l8-7 8 7v9h-5v-6H9v6H4z"), orders: P("M5 8h14l-1.2 11.5H6.2zM9 8V6.5a3 3 0 0 1 6 0V8"), pos: P("M4 5h16v11H4zM9 20h6M12 16v4M8 9h8M8 12h4"), products: P("M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"),
  stock: P("M4 20V9l8-5 8 5v11M8 20v-8h8v8M8 16h8"), purchases: P("M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a1.8 1.8 0 1 0 0-3.6A1.8 1.8 0 0 0 7 19zM17 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z"), customers: P("M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2.200.8 3.500 2.700 3.500 5.500"),
  store: P("M4 9l1.500-5h13L20 9M4 9v11h16V9M4 9c0 3 4 3 4 0 0 3 4 3 4 0 0 3 4 3 4 0 0 3 4 3 4 0M10 20v-5h4v5"), funnels: P("M4 5h16l-6 7v7l-4-2v-5z"), offers: P("M12 3h8v8l-9.500 9.500-8-8zM16.500 8.500a1 1 0 1 0 0-2 1 1 0 0 0 0 2z"), left: P("M3 4h2.500l2 11h10l2-8H6.500M9 20a1.300 1.300 0 1 0 0-2.600A1.300 1.300 0 0 0 9 20zM16.500 20a1.300 1.300 0 1 0 0-2.600 1.300 1.300 0 0 0 0 2.600z"), reviews: P("M12 4l2.400 5 5.500.7-4 3.800 1 5.500-4.900-2.700L7.100 19l1-5.500-4-3.800 5.500-.7z"), ads: P("M4 10v4l3 .5L9 20h2.500L10 15l9 3V5L7 9.500zM21.500 10v3"), reports: P("M4 20V10h4v10M10 20V4h4v16M16 20v-7h4v7M3 20h18"), staff: P("M12 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM5 20c0-4 3-6 7-6s7 2 7 6zM12 14v3"), couriers: P("M3 7h11v9H3zM14 10h4l3 3v3h-7M7.500 18.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM17 18.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM5 4h6"), money: P("M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 9v6M18 9v6"), call: P("M6 3h4l1.500 5-2.500 1.500a12 12 0 0 0 5.500 5.500L16 12.500l5 1.500v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z"), chat: P("M4 20l1.300-4A8.200 8.200 0 1 1 8.500 19zM9 9.500c0 3 2.500 5.500 5.500 5.500"), settings: P("M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM9 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z"),
};
type Nav = [href: string, key: keyof typeof icons, ar: string, en: string, perm: Permission, group?: [string, string]];
const NAV: Nav[] = [
  ["/app", "home", "الرئيسية", "Home", "home"], ["/app/orders/board", "orders", "الطلبات", "Orders", "orders"], ["/app/pos", "pos", "بيع مباشر", "Sell now", "pos"], ["/app/customers", "customers", "الزبائن", "Customers", "customers"],
  ["/app/products", "products", "المنتجات", "Products", "products", ["البضاعة", "Goods"]], ["/app/stock", "stock", "المخزون", "Stock", "stock"], ["/app/purchases", "purchases", "المشتريات", "Buying", "purchases"],
  ["/app/store", "store", "متجري", "My shop", "store", ["بيع أكثر", "Sell more"]], ["/app/funnels", "funnels", "صفحات البيع", "Sales pages", "funnels"], ["/app/offers", "offers", "العروض والأكواد", "Offers and codes", "funnels"], ["/app/left", "left", "سلات ما كملت", "Left baskets", "customers"], ["/app/reviews", "reviews", "آراء الزبائن", "Reviews", "store"], ["/app/ads", "ads", "الإعلانات", "Ads", "funnels"],
  ["/app/reports", "reports", "التقارير", "Reports", "finance", ["المكتب", "Office"]], ["/app/money", "money", "الفلوس", "Money", "finance"], ["/app/staff", "staff", "الموظفين والرواتب", "Staff and salaries", "finance"], ["/app/couriers", "couriers", "شركات التوصيل", "Couriers", "settings"], ["/app/settings", "settings", "الإعدادات", "Settings", "settings"],
];

export function Panel({ c, title, on, actions, wide, fonts = [], badge = {}, children }: { c: C; title: string; on: string; actions?: Child; wide?: boolean; fonts?: string[]; badge?: Partial<Record<keyof typeof icons, number>>; children?: Child }) {
  const s = c.get("session"), { t, lang } = c.var, msg = flash(c), items = NAV.filter((n) => can(s.role!, n[4])), bar = items.filter((n) => ["home", "orders", "pos", "products"].includes(n[1]));
  const Item = ([href, key, ar, en]: Nav) => <a href={href} aria-current={on === key ? "page" : undefined}>{icons[key]}<span>{t(ar, en)}</span>{badge[key] ? <i>{badge[key]}</i> : null}</a>;
  return <Html lang={lang} title={`${title} | ${s.tenantName}`} bar="#14183a" css={[fontHref("IBM Plex Sans Arabic"), ...new Set(["Alexandria", ...fonts].map(fontHref)), asset("panel.css")]} js={[asset("panel.js")]} body={wide ? "panel wide" : "panel"}>
    <a class="skip" href="#main">{t("انتقل للمحتوى", "Skip to content")}</a>
    <aside class="side" id="menu"><a class="logo" href="/app"><img src="/assets/icon.svg" alt="" width="34" height="34" /><span>{s.tenantName}</span></a><nav aria-label={t("القائمة", "Menu")}>{items.map((n, i) => <>{n[5] && i > 0 && <p>{t(...n[5])}</p>}{Item(n)}</>)}</nav>
      <div class="me"><a href="/app/account"><b>{s.userName}</b><small>{t(...roleName[s.role!])}</small></a><a href={`?lang=${lang === "ar" ? "en" : "ar"}`}>{lang === "ar" ? "English" : "عربي"}</a><F c={c} action="/logout"><button class="link">{t("خروج", "Log out")}</button></F></div></aside>
    <main id="main"><header class="top"><h1>{title}</h1><div class="actions">{actions}</div></header>{msg && <p class="flash" role="status">{msg}</p>}{on !== "plan" && <PlanNote c={c} />}{children}</main>
    <nav class="bar" aria-label={t("تنقّل سريع", "Quick menu")}>{bar.map(Item)}<a href="#menu" data-menu>{P("M4 7h16M4 12h16M4 17h16")}<span>{t("المزيد", "More")}</span></a></nav></Html>;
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
