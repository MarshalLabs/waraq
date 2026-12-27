/** One box that finds anything, and does small jobs written the way people say them: "أكّد 44", "سعر ليل عمّان 9", "مصروف 20 إعلانات". Plain rules, so it costs nothing and never guesses: each job is shown in full and runs only when the owner presses it. */
import { Hono } from "hono";
import { audit } from "../../core/audit.ts";
import { can, type Permission } from "../../core/permissions.ts";
import { UserError, asUuid, notFound, parseMoney } from "../../core/util.ts";
import { today, type Status } from "../../modules/orders.ts";
import type { Child } from "hono/jsx";
import { cash, db, done, form, imageUrl, need, pick, type C, type Env } from "../http.tsx";
import { F, Panel, Status_, icons } from "./view.tsx";
export const ask = new Hono<Env>();

const west = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/٫/g, ".");
/** Letters people swap when typing fast count as the same letter. The SQL below folds the names the same way. */
export const fold = (s: string) => west(s).toLowerCase().replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim();
const F_ = (x: string) => `translate(lower(${x}), 'أإآةىًٌٍَُِّْـ', 'اااهي')`, like = (q: string) => `%${q.replace(/[%_\\]/g, "\\$&")}%`;

type Place = [href: string, ar: string, en: string, perm: Permission, words: string, icon: keyof typeof icons];
export const PLACES: Place[] = [
  ["/app/products/new", "ضيف منتج", "Add a product", "products", "جديد new product سلعة", "products"], ["/app/pos", "بيع مباشر", "Sell now", "pos", "كاشير فاتوره counter cashier", "pos"], ["/app/quotes/new", "اعمل عرض سعر", "Write a quote", "orders", "تسعير quote", "orders"], ["/app/purchases/new", "اشتري بضاعه", "Buy goods", "purchases", "مورد توريد supplier", "purchases"], ["/app/funnels/new", "اعمل صفحة بيع", "Make a sales page", "funnels", "هبوط landing funnel اعلان", "funnels"],
  ["/app/orders/board", "الطلبات", "Orders", "orders", "لوحه board", "orders"], ["/app/left", "سلات ما كملت", "Left baskets", "customers", "متروكه abandoned", "left"], ["/app/orders/settle", "حساب المندوب", "Courier cash", "refund", "تسويه توصيل settle", "couriers"], ["/app/couriers", "شركات التوصيل", "Couriers", "settings", "شحن ارامكس shipping", "couriers"],
  ["/app/products", "المنتجات", "Products", "products", "بضاعه", "products"], ["/app/stock", "المخزون", "Stock", "stock", "كميات جرد inventory", "stock"], ["/app/stock?low=1", "شو قرّب يخلص", "Running low", "stock", "ناقص low", "stock"], ["/app/products/prices", "كل الأسعار", "All prices", "products", "تنزيلات خصم سعر prices sale", "products"], ["/app/labels", "ملصقات باركود", "Barcode labels", "products", "طباعه print", "products"], ["/app/products/import", "استورد منتجات", "Import products", "products", "شوبيفاي اكسل shopify excel csv", "products"],
  ["/app/customers", "الزبائن", "Customers", "customers", "عملاء crm", "customers"], ["/app/customers/tasks", "المتابعات", "Follow-ups", "customers", "مهام tasks", "customers"], ["/app/reviews", "آراء الزبائن", "Reviews", "store", "تقييم نجوم stars", "reviews"],
  ["/app/store/edit", "غيّر شكل المتجر", "Design the shop", "store", "استوديو تصميم الوان خطوط studio design", "store"], ["/app/store", "القوالب", "Templates", "store", "قالب ثيم theme", "store"], ["/app/funnels", "صفحات البيع", "Sales pages", "funnels", "funnel", "funnels"], ["/app/offers", "العروض", "Offers", "funnels", "خصم هديه discount", "offers"], ["/app/settings/codes", "أكواد الخصم", "Discount codes", "settings", "كوبون coupon", "offers"], ["/app/ads", "الإعلانات", "Ads", "funnels", "فيسبوك تيك توك بيكسل pixel meta", "ads"],
  ["/app/reports", "التقارير", "Reports", "finance", "ارقام احصائيات analytics", "reports"], ["/app/money", "الفلوس والربح", "Money and profit", "finance", "ارباح مصاريف profit", "money"], ["/app/staff", "الموظفين والرواتب", "Staff and salaries", "finance", "سلفه معاش", "staff"],
  ["/app/settings", "إعدادات المتجر", "Shop settings", "settings", "اسم شعار رقم logo", "settings"], ["/app/settings/delivery", "أسعار التوصيل", "Delivery prices", "settings", "مناطق شحن zones", "settings"], ["/app/settings/tax", "الضريبة", "Tax", "settings", "tax", "settings"], ["/app/settings/links", "الربط: بطاقات، واتساب، جوفوترة", "Connections: cards, WhatsApp, JoFotara", "settings", "فيزا paytabs whatsapp فوتره", "settings"], ["/app/settings/team", "الفريق والصلاحيات", "Team and roles", "team", "موظف دعوه", "settings"], ["/app/settings/domain", "الدومين", "Your own domain", "settings", "رابط domain", "settings"],
];
const DO: [RegExp, Status][] = [[/^(?:اكد|تاكيد|confirm)\s*(?:طلب|#)?\s*(\d+)$/, "confirmed"], [/^(?:شحن|سلم|سلمت|ship)\s*(?:طلب|#)?\s*(\d+)$/, "shipped"], [/^(?:وصل|استلم|delivered)\s*(?:طلب|#)?\s*(\d+)$/, "delivered"]];
const JOB: Record<string, [string, string]> = { confirmed: ["أكّد الطلب", "Confirm order"], shipped: ["سلّم للتوصيل الطلب", "Hand to the courier, order"], delivered: ["الزبون استلم الطلب", "Buyer received order"] };
const COSTS: [RegExp, string][] = [[/ايجار|rent/, "6000"], [/اعلان|فيسبوك|انستا|تيك|ads?\b/, "6020"], [/تغليف|كرتون|اكياس|pack/, "6030"], [/توصيل|مندوب|courier/, "5100"]];

export async function answer(c: C, raw: string): Promise<{ jobs: Child[]; found: Child[] }> {
  const { t, lang } = c.var, s = c.get("session"), may = (p: Permission) => can(s.role!, p), q = fold(raw).slice(0, 80), jobs: Child[] = [], found: Child[] = [], cur = s.currency; if (!q) return { jobs, found };
  const Go = (href: string, icon: Child, title: Child, sub?: Child, end?: Child) => <li><a href={href}>{icon}<span><b>{title}</b>{sub && <small>{sub}</small>}</span>{end}</a></li>;
  const Do = (action: string, fields: Record<string, string | number>, icon: Child, title: Child, sub: Child) => <li><F c={c} action={action}>{Object.entries(fields).map(([k, v]) => <input type="hidden" name={k} value={String(v)} />)}<button>{icon}<span><b>{title}</b><small>{sub}</small></span><em>{t("نفّذ", "Do it")}</em></button></F></li>;
  const pic = (x: string | null) => <img src={imageUrl(x, "/app", 480)} alt="" width="40" height="40" />;
  await db(c, async (d) => {
    const step = may("orders") ? DO.map(([re, to]) => [re.exec(q)?.[1], to] as const).find((x) => x[0]) : undefined;
    if (step) { const o = await d.one("select id, number, name, status, total from orders where number = $1", [Number(step[0]) | 0]), before: Record<string, string> = { confirmed: "new", shipped: "confirmed", delivered: "shipped" };
      if (o && o.status === before[step[1]]) jobs.push(Do(`/app/orders/${o.id}/to`, { to: step[1] }, icons.orders, `${t(...JOB[step[1]])} ${o.number}`, <>{o.name} · <bdi>{cash(c, o.total)}</bdi></>)); }
    const cost = may("finance") && /^(?:مصروف|دفعت|صرفت|expense|spent)\s+([\d.,]+)\s*(.*)$/.exec(q);
    if (cost) try { const a = parseMoney(cost[1], cur), acc = COSTS.find((x) => x[0].test(cost[2]))?.[1] ?? "6090", n = await d.one("select name_ar, name_en from accounts where code = $1", [acc]); if (a > 0) jobs.push(Do("/app/money/expense", { amount: cost[1], account: acc, from: "1000", memo: cost[2], day: today() }, icons.money, <>{t("سجّل مصروف", "Record a cost of")} <bdi>{cash(c, a)}</bdi></>, `${pick(lang, n, "name")}، ${t("من الصندوق، بتاريخ اليوم", "from the cash box, dated today")}`)); } catch { /* not a sum of money: the box simply shows what it found */ }
    const price = may("products") && /^(?:سعر|غير سعر|price)\s+(.+?)\s+([\d.,]+)$/.exec(q), add = may("stock") && /^(?:زيد|ضيف|add)\s+(\d{1,5})\s+(.+)$/.exec(q);
    if (price) try { const v = parseMoney(price[2], cur), l = await d.all(`select v.id, v.title, v.price, p.name_ar, p.name_en, p.image from variants v join products p on p.id = v.product_id where v.active and p.status <> 'archived' and ${F_("p.name_ar || ' ' || p.name_en || ' ' || v.title")} like $1 order by p.name_ar, v.sort limit 4`, [like(price[1])]);
      if (v > 0) for (const x of l) if (x.price !== v) jobs.push(Do("/app/ask/price", { variant: x.id, price: price[2] }, pic(x.image), <>{t("خلّي سعر", "Set the price of")} {pick(lang, x, "name")}{x.title && ` (${x.title})`} <bdi>{cash(c, v)}</bdi></>, <>{t("هلأ", "Now")} <bdi>{cash(c, x.price)}</bdi></>)); } catch { /* same */ }
    if (add) { const l = await d.all(`select v.id, v.title, p.name_ar, p.name_en, p.image, l.on_hand, l.location_id from variants v join products p on p.id = v.product_id join stock_levels l on l.variant_id = v.id join locations o on o.id = l.location_id and o.is_default where v.active and p.status <> 'archived' and ${F_("p.name_ar || ' ' || p.name_en || ' ' || v.title")} like $1 order by p.name_ar, v.sort limit 4`, [like(add[2])]);
      for (const x of l) jobs.push(Do("/app/stock/count", { variant: x.id, location: x.location_id, counted: x.on_hand + Number(add[1]), why: t("إضافة سريعة", "Quick add") }, pic(x.image), t(`زيد ${add[1]} على ${pick(lang, x, "name")}${x.title ? ` (${x.title})` : ""}`, `Add ${add[1]} to ${pick(lang, x, "name")}${x.title ? ` (${x.title})` : ""}`), t(`العدد بيصير ${x.on_hand + Number(add[1])} بدل ${x.on_hand}`, `The count becomes ${x.on_hand + Number(add[1])} instead of ${x.on_hand}`))); }
    const word = q.replace(/^(?:طلب|order|#)\s*#?/, ""), num = /^\d+$/.test(word) ? word : "", phone = num.replace(/^0(?=[75])/, "");
    if (may("orders")) for (const o of await d.all(`select id, number, name, status, total - returned total, city from orders where ($2 <> '' and (number::text = $2 or (length($3) >= 4 and phone like '%' || $3 || '%'))) or ($2 = '' and name <> '' and ${F_("name")} like $1) order by (number::text = $2) desc, created_at desc limit 4`, [like(word), num, phone])) found.push(Go(`/app/orders/${o.id}`, icons.orders, <>{t("طلب", "Order")} <i class="serial">{o.number}</i> {o.name}</>, <>{o.city} · <bdi>{cash(c, o.total)}</bdi></>, <Status_ c={c} s={o.status} />));
    if (may("customers")) for (const x of await d.all(`select id, name, phone, city from customers where ($2 = '' and ${F_("name")} like $1) or (length($3) >= 4 and phone like '%' || $3 || '%') order by created_at desc limit 3`, [like(word), num, phone])) found.push(Go(`/app/customers/${x.id}`, icons.customers, x.name, <><bdi dir="ltr">{x.phone}</bdi> {x.city && `· ${x.city}`}</>));
    if (may("products")) for (const p of await d.all(`select p.id, p.name_ar, p.name_en, p.image, min(v.price)::bigint price, coalesce(sum((select sum(on_hand - reserved) from stock_levels l where l.variant_id = v.id)),0)::int free from products p join variants v on v.product_id = p.id and v.active where p.status <> 'archived' and (${F_("p.name_ar || ' ' || p.name_en")} like $1 or v.sku = $2 or v.barcode = $2) group by p.tenant_id, p.id order by p.name_ar limit 4`, [like(word), word])) found.push(Go(`/app/products/${p.id}`, pic(p.image), pick(lang, p, "name"), <><bdi>{cash(c, p.price)}</bdi> · {t(`متوفر ${p.free}`, `${p.free} in stock`)}</>));
  });
  for (const [h, ar, en, perm, words, ic] of PLACES) if (may(perm) && q.split(" ").every((w) => fold(`${ar} ${en} ${words}`).includes(w))) found.push(Go(h, icons[ic], t(ar, en)));
  return { jobs, found: found.slice(0, 12) };
}
export async function Results({ c, q }: { c: C; q: string }) {
  const { t } = c.var, r = await answer(c, q);
  return <>{r.jobs.length > 0 && <><h3>{t("نفّذ", "Do")}</h3><ul class="jobs">{r.jobs}</ul></>}{r.found.length > 0 && <><h3>{t("افتح", "Open")}</h3><ul>{r.found}</ul></>}{q && !r.jobs.length && !r.found.length && <p class="nothing">{t(`ما لقينا «${q}». جرّب اسم زبون أو منتج أو رقم طلب.`, `Nothing found for "${q}". Try a buyer, a product or an order number.`)}</p>}</>;
}
ask.get("/ask", async (c) => {
  const q = (c.req.query("q") ?? "").trim().slice(0, 80), { t } = c.var;
  if (c.req.query("part")) return c.html(<Results c={c} q={q} />);
  return c.html(<Panel c={c} title={t("ابحث أو نفّذ", "Find or do")} on=""><form class="find"><input type="search" name="q" value={q} autofocus aria-label={t("ابحث أو اكتب شو بدك", "Search or say what you want")} /></form><div class="asked"><Results c={c} q={q} /></div></Panel>);
});
ask.post("/ask/price", need("products"), async (c) => {
  const f = await form(c), id = asUuid(f.variant), price = parseMoney(f.price, c.get("session").currency); if (price <= 0) throw new UserError("اكتب سعر أكبر من صفر.", "Enter a price above zero.");
  const name = await db(c, async (d) => {
    const v = await d.one("select v.price, v.compare_at, p.name_ar, p.name_en from variants v join products p on p.id = v.product_id where v.id = $1 and v.active for update of v", [id]); if (!v) throw notFound();
    await d.run("update variants set price = $2, compare_at = case when compare_at > $2 then compare_at end where id = $1", [id, price]); await audit(d, "prices_changed", "", { changes: [{ id, from: v.price, to: price }] }); return pick(c.var.lang, v, "name");
  });
  return done(c, "/app/products", c.var.t(`سعر ${name} صار ${cash(c, price)}.`, `${name} now costs ${cash(c, price)}.`));
});
ask.post("/goal", need("finance"), async (c) => {
  const f = await form(c), g = f.goal?.trim() ? parseMoney(f.goal, c.get("session").currency) : null; if (g !== null && g <= 0) throw new UserError("اكتب هدف أكبر من صفر.", "Enter a goal above zero.");
  await db(c, async (d) => { await d.run("update settings set goal = $1", [g]); await audit(d, "goal_set", "", { goal: g }); });
  return done(c, "/app", g ? c.var.t(`هدف الشهر ${cash(c, g)}.`, `This month's goal is ${cash(c, g)}.`) : c.var.t("شلنا الهدف.", "Goal removed."));
});
