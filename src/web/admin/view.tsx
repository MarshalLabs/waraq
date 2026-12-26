import type { Child } from "hono/jsx";
import { csrfFor } from "../../core/crypto.ts";
import { can, roleName, type Permission } from "../../core/permissions.ts";
import { asset, fontHref } from "../assets.ts";
import { Html, cash, flash, type C } from "../http.tsx";
import qrcode from "qrcode-generator";
import { statusName, type Status } from "../../modules/orders.ts";

const P = (d: string) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
export const icons = {
  home: P("M4 11l8-7 8 7v9h-5v-6H9v6H4z"), orders: P("M5 8h14l-1.2 11.5H6.2zM9 8V6.5a3 3 0 0 1 6 0V8"), pos: P("M4 5h16v11H4zM9 20h6M12 16v4M8 9h8M8 12h4"), products: P("M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"),
  stock: P("M4 20V9l8-5 8 5v11M8 20v-8h8v8M8 16h8"), purchases: P("M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a1.8 1.8 0 1 0 0-3.6A1.8 1.8 0 0 0 7 19zM17 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z"), customers: P("M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2.200.8 3.500 2.700 3.500 5.500"),
  store: P("M4 9l1.500-5h13L20 9M4 9v11h16V9M4 9c0 3 4 3 4 0 0 3 4 3 4 0 0 3 4 3 4 0 0 3 4 3 4 0M10 20v-5h4v5"), funnels: P("M4 5h16l-6 7v7l-4-2v-5z"), money: P("M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 9v6M18 9v6"), settings: P("M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM9 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z"),
};
type Nav = [href: string, key: keyof typeof icons, ar: string, en: string, perm: Permission, group?: [string, string]];
const NAV: Nav[] = [
  ["/app", "home", "الرئيسية", "Home", "home"], ["/app/orders", "orders", "الطلبات", "Orders", "orders"], ["/app/pos", "pos", "بيع مباشر", "Sell now", "pos"],
  ["/app/products", "products", "المنتجات", "Products", "products", ["البضاعة", "Goods"]], ["/app/stock", "stock", "المخزون", "Stock", "stock"], ["/app/purchases", "purchases", "المشتريات", "Buying", "purchases"],
  ["/app/customers", "customers", "الزبائن", "Customers", "customers", ["الناس والمتجر", "People and shop"]], ["/app/store", "store", "متجري", "My shop", "store"], ["/app/funnels", "funnels", "صفحات البيع", "Sales pages", "funnels"],
  ["/app/money", "money", "الفلوس", "Money", "finance", ["المكتب", "Office"]], ["/app/settings", "settings", "الإعدادات", "Settings", "settings"],
];

export function Panel({ c, title, on, actions, wide, fonts = [], children }: { c: C; title: string; on: string; actions?: Child; wide?: boolean; fonts?: string[]; children?: Child }) {
  const s = c.get("session"), { t, lang } = c.var, msg = flash(c), items = NAV.filter((n) => can(s.role!, n[4])), bar = items.filter((n) => ["home", "orders", "pos", "products"].includes(n[1]));
  const Item = ([href, key, ar, en]: Nav) => <a href={href} aria-current={on === key ? "page" : undefined}>{icons[key]}<span>{t(ar, en)}</span></a>;
  return <Html lang={lang} title={`${title} | ${s.tenantName}`} css={[fontHref("IBM Plex Sans Arabic"), ...new Set(["Aref Ruqaa", ...fonts].map(fontHref)), asset("panel.css")]} js={[asset("panel.js")]} body={wide ? "panel wide" : "panel"}>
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
export const Status_ = ({ c, s }: { c: C; s: string }) => <span class={`pill s-${s}`}>{c.var.t(...statusName[s as Status])}</span>;
export const Empty = ({ title, text, href, cta }: { title: string; text: string; href?: string; cta?: string }) => <div class="empty"><strong>{title}</strong><p>{text}</p>{href && <a class="btn" href={href}>{cta}</a>}</div>;
export const Tabs = ({ items, on }: { items: [string, string, number?][]; on: string }) => <nav class="tabs">{items.map(([h, l, n]) => <a href={h} aria-current={h === on ? "page" : undefined}>{l}{n ? <b>{n}</b> : null}</a>)}</nav>;
export const Num = ({ c, v }: { c: C; v: number }) => <bdi class={v < 0 ? "num neg" : "num"}>{cash(c, v)}</bdi>;
export const settingsTabs = (c: C, on: string) => { const { t } = c.var, own = c.get("session").role === "owner"; return <Tabs on={on} items={[["/app/settings", t("المتجر", "Shop")], ["/app/settings/delivery", t("التوصيل", "Delivery")], ["/app/settings/codes", t("أكواد الخصم", "Discount codes")], ["/app/settings/tax", t("الضريبة", "Tax")], ["/app/settings/links", t("الربط", "Connections")],
  ...(own ? [["/app/settings/team", t("الفريق", "Team")], ["/app/plan", t("الاشتراك", "Plan")], ["/app/settings/data", t("بياناتك", "Your data")]] as [string, string][] : []), ["/app/settings/log", t("سجل النشاط", "Activity log")]]} />; };
export function Qr({ text, label }: { text: string; label: string }) {
  const q = qrcode(0, "M"); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ""; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return <svg class="qr" viewBox={`-3 -3 ${n + 6} ${n + 6}`} role="img" aria-label={label}><rect x="-3" y="-3" width={n + 6} height={n + 6} fill="#fff" /><path d={d} fill="#000" /></svg>;
}
