import { Hono } from "hono";
import { audit } from "../../core/audit.ts";
import { can } from "../../core/permissions.ts";
import { UserError, asUuid, notFound, oneOf, parseMoney, parsePhone, str, amount, decimals } from "../../core/util.ts";
import { balances, profitAndLoss } from "../../modules/accounting.ts";
import { advance, markPaid, NEXT, findCode, sellNow, settle, statusName, today, type Status } from "../../modules/orders.ts";
import { cash, db, done, fmtDate, fmtWhen, form, imageUrl, need, pick, whatsapp, type C, type Env } from "../http.tsx";
import { Empty, F, Field, Num, Panel, Pics, Qr, Fall, Where, icons, moneyParts, Status_, Tabs } from "./view.tsx";
import { fullStoreUrl, storeUrl } from "../../core/address.ts";

import { has } from "../../modules/plans.ts";
import { csrfFor } from "../../core/crypto.ts";
import { after } from "../../modules/after.ts";
import { refundsNeeded } from "../../modules/pay.ts";
export const sell = new Hono<Env>();

// ── home: what to do now, then how the business is doing ──
sell.get("/", need("home"), async (c) => {
  const { t } = c.var, s = c.get("session"), role = s.role!, m0 = today().slice(0, 8) + "01";
  const d = await db(c, async (q) => ({
    set: (await q.one("select * from settings"))!,
    n: (await q.one(`select (select count(*) from products)::int products, (select count(*) from orders)::int orders,
       (select count(*) from orders where status = 'new')::int fresh, (select count(*) from orders where status = 'confirmed')::int toship,
       (select count(*) from orders where status = 'shipped' and updated_at < now() - interval '4 days')::int late,
       (select count(*) from orders where status = 'delivered' and payment = 'cod' and settled_at is null)::int unsettled,
       (select coalesce(sum(total),0)::bigint from orders where status = 'delivered' and payment = 'cod' and settled_at is null) courier,
       (select count(*) from tasks where done_at is null and due <= $1)::int tasks,
       (select count(*) from (select v.id from variants v join products p on p.id = v.product_id left join stock_levels l on l.variant_id = v.id where v.active and p.status = 'active' group by v.id, v.low_stock having coalesce(sum(l.on_hand - l.reserved),0) <= v.low_stock) x)::int low`, [today()]))!,
    days: await q.all(`select d::date::text as day, coalesce(sum(o.total) filter (where o.status not in ('cancelled','refused','returned')),0)::bigint total, count(o.id) filter (where o.status not in ('cancelled','refused','returned'))::int n
       from generate_series($1::date - 13, $1::date, '1 day') d left join orders o on (o.created_at at time zone 'Asia/Amman')::date = d::date group by d order by d`, [today()]),
    slips: await q.all(`select o.*, (select string_agg(i.name || ' × ' || i.qty, '، ') from order_items i where i.order_id = o.id) items, array(select distinct p.image from order_items i join variants v on v.id = i.variant_id join products p on p.id = v.product_id where i.order_id = o.id limit 3) pics, (select count(*) from orders x where x.customer_id = o.customer_id and x.status = 'refused')::int refused from orders o where o.status = 'new' order by o.created_at limit 5`),
    pl: await profitAndLoss(q, m0, null), all: await balances(q, null, null),
    best: await q.all(`select p.id, p.name_ar, p.name_en, p.image, sum(i.qty)::int qty, sum(i.total)::bigint total from order_items i join orders o on o.id = i.order_id join variants v on v.id = i.variant_id join products p on p.id = v.product_id where o.status not in ('cancelled','refused','returned') and o.created_at > now() - interval '30 days' group by p.tenant_id, p.id order by 5 desc, 6 desc limit 4`),
    rate: await q.one(`select count(*) filter (where status = 'delivered')::int ok, count(*) filter (where status in ('refused','returned'))::int bad from orders where payment = 'cod' and created_at > now() - interval '60 days'`),
  }));
  const steps: [boolean, string, string, string][] = [
    [d.n.products > 0, "/app/products/new", t("أضف أول منتج", "Add your first product"), t("اسم وصورة وسعر. دقيقة وحدة.", "A name, a picture and a price. One minute.")],
    [!!d.set.phone, "/app/settings", t("اكتب رقم المتجر", "Add your shop's phone number"), t("الزبون بيشوفه في كل صفحة.", "Buyers see it on every page.")],
    [d.set.published, "/app/store", t("اختر القالب وافتح المتجر", "Pick a template and open the shop"), t("12 قالب، كل واحد لنوع تجارة. وبتقدر تغيّره بأي وقت.", "12 templates, each for a kind of trade. Change any time.")],
    [d.n.orders > 0, storeUrl(s.slug), t("جرّب طلب من متجرك", "Try an order in your own shop"), t("شوف اللي بيشوفه الزبون.", "See what your buyer sees.")],
  ];
  const left = steps.filter((x) => !x[0]).length, todo: [number, string, string][] = [
    [d.n.fresh, "/app/orders?s=new", t("طلبات جديدة بدها تأكيد", "New orders to confirm")], [d.n.toship, "/app/orders?s=confirmed", t("طلبات جاهزة للتوصيل", "Orders ready to ship")],
    [d.n.late, "/app/orders?s=shipped", t("مع التوصيل من أكثر من 4 أيام", "With the courier for over 4 days")], ...(can(role, "stock") ? [[d.n.low, "/app/stock?low=1", t("منتجات قربت تخلص", "Products running low")] as [number, string, string]] : []), [d.n.tasks, "/app/customers/tasks", t("متابعات زبائن لليوم", "Customer follow-ups due")],
  ];
  const max = Math.max(...d.days.map((x) => x.total), 1), open = todo.filter((x) => x[0] > 0 && (role !== "stock" || x[1].includes("stock"))), fin = can(role, "finance");
  const now = d.days[13], week = d.days.slice(7).reduce((a, x) => a + x.total, 0), before = d.days.slice(0, 7).reduce((a, x) => a + x.total, 0), sells = role !== "stock", first = s.userName.split(" ")[0], hour = Number(new Date().toLocaleString("en-GB", { timeZone: "Asia/Amman", hour: "numeric" }));
  const orders = (n: number) => c.var.lang === "en" ? `${n} ${n === 1 ? "order" : "orders"}` : n === 1 ? "طلب واحد" : n === 2 ? "طلبين" : n < 11 ? `${n} طلبات` : `${n} طلب`, lone = c.var.lang === "ar" ? /^([\d.,-]+)(.*)$/ : /^(\D*)([\d.,-]+)$/, big = lone.exec(cash(c, now.total));
  const pl = d.pl, whole = fin ? moneyParts(c, d.all).whole : 0;
  const more = open.filter((x) => x[1] !== "/app/orders?s=new" || !d.slips.length);
  return c.html(<Panel c={c} title={hour < 12 ? t(`صباح الخير ${first}`, `Good morning ${first}`) : t(`مسا الخير ${first}`, `Good evening ${first}`)} on="home" badge={{ orders: d.n.fresh }} actions={<><a class="btn ghost" href={storeUrl(s.slug)} target="_blank" rel="noopener">{t("شوف المتجر", "View shop")}</a>{can(role, "products") && <a class="btn" href="/app/products/new">{t("أضف منتج", "Add product")}</a>}</>}>
    {left > 0 && can(role, "settings") && <section class="setup"><h2>{left === 4 ? t("أربع خطوات ومتجرك شغّال", "Four steps and your shop is running") : t(`باقي ${left} من 4`, `${left} of 4 left`)}</h2><ol>{steps.map(([ok, h, a, b]) => <li class={ok ? "ok" : ""}><a href={h}><i></i><div><strong>{a}</strong><small>{b}</small></div></a></li>)}</ol></section>}
    {sells && d.n.orders > 0 && <div class={fin && whole > 0 ? "two" : "one1"}>
      <section class="today"><div><h2>{t("مبيعات اليوم", "Sales today")}</h2><b class="amt"><bdi>{big ? (c.var.lang === "ar" ? <>{big[1]}<small>{big[2]}</small></> : <><small>{big[1]}</small>{big[2]}</>) : cash(c, now.total)}</bdi></b><p>{now.n ? <a href="/app/orders">{orders(now.n)}</a> : t("لسا ما إجا طلب", "No orders yet")}</p><p>{t("آخر 7 أيام:", "Last 7 days:")} <bdi>{cash(c, week)}</bdi> {before > 0 && week !== before && <span class={week > before ? "up" : ""}>{week > before ? t("أكثر من اللي قبله", "up on the week before") : t("أقل من اللي قبله", "down on the week before")}</span>}</p></div>
        <ol class="bars" aria-label={t("مبيعات آخر 14 يوم", "Sales over the last 14 days")}>{d.days.map((x, i) => <li title={`${x.day.slice(8)}/${x.day.slice(5, 7)}: ${cash(c, x.total)}`}><i data-h={Math.round((x.total / max) * 100)}></i><span>{i === 13 ? t("اليوم", "Today") : Number(x.day.slice(8))}</span></li>)}</ol></section>
      {fin && whole > 0 && <Where c={c} all={d.all} />}</div>}
    <div class="two"><div class="pile">
      {d.slips.length > 0 && can(role, "orders") && <section class="card wait"><header><h2>{t("طلبات بتستنى تأكيدك", "Orders waiting for you")}</h2>{d.n.fresh > d.slips.length && <a href="/app/orders?s=new">{t(`كلهم (${d.n.fresh})`, `All ${d.n.fresh}`)}</a>}</header><ul>{d.slips.map((o) => { const wa = whatsapp(o.phone, s.country, MESSAGE.new!(o, s.tenantName, cash(c, o.total), fullStoreUrl(s.slug, `/order/${o.token}`))); return <li><Pics l={o.pics} /><div><strong><a href={`/app/orders/${o.id}`}>{o.name}</a></strong><small>{o.items}</small>{o.refused > 0 ? <small class="bad">{t(`رفض ${o.refused} قبل. اتصل فيه أول.`, `Refused ${o.refused} before. Call first.`)}</small> : <small>{o.city} · {fmtWhen(o.created_at, c.var.lang)}</small>}</div><b class="num"><bdi>{cash(c, o.total)}</bdi></b><div class="acts"><F c={c} action={`/app/orders/${o.id}/to`}><input type="hidden" name="to" value="confirmed" /><input type="hidden" name="back" value="home" /><button class="btn">{t("أكّد", "Confirm")}</button></F><a class="ic" href={`tel:${o.phone}`} aria-label={t(`اتصل بـ ${o.name}`, `Call ${o.name}`)}>{icons.call}</a>{wa && <a class="ic" href={wa} target="_blank" rel="noopener" aria-label={t(`واتساب ${o.name}`, `WhatsApp ${o.name}`)}>{icons.chat}</a>}</div></li>; })}</ul></section>}
      {sells && d.best.length > 0 && <section class="card"><h2>{t("الأكثر مبيعًا هالشهر", "Best sellers, last 30 days")}</h2><div class="best">{d.best.map((p) => <a href={`/app/products/${p.id}`}><img src={imageUrl(p.image, "/app", 480)} alt="" loading="lazy" width="200" height="200" /><strong>{pick(c.var.lang, p, "name")}</strong><small>{t(`انباع ${p.qty}`, `${p.qty} sold`)} · <bdi>{cash(c, p.total)}</bdi></small></a>)}</div></section>}</div>
      <div class="pile">
      {more.length > 0 && <section class="card todo"><h2>{t("شو لازم تعمل كمان", "What else needs you")}</h2><ul>{more.map(([n, h, l]) => <li><a href={h}><b>{n}</b><span>{l}</span></a></li>)}</ul></section>}
      {!more.length && !d.slips.length && left < 4 && <p class="card calm">{t("ما في شي مستنّيك. اشرب قهوتك.", "Nothing is waiting for you. Have your coffee.")}</p>}
      {fin && pl && pl.income > 0 && <section class="card"><header><h2>{pl.profit >= 0 ? t("ربحك الصافي هالشهر", "Your real profit this month") : t("إنت خسران هالشهر", "You are losing this month")}</h2><a href="/app/money">{t("التفاصيل", "Details")}</a></header><Fall c={c} pl={pl} />
        {d.rate!.ok + d.rate!.bad >= 5 && <p class="lead">{t(`من كل 100 طلب، ${Math.round((d.rate!.ok / (d.rate!.ok + d.rate!.bad)) * 100)} بيستلموا.`, `Out of 100 orders, ${Math.round((d.rate!.ok / (d.rate!.ok + d.rate!.bad)) * 100)} are accepted at the door.`)}</p>}</section>}</div></div></Panel>);
});

// ── orders ──
/** Where an order can stand on the board. The last column takes everything that did not end in a sale. */
const BOARD = [["new", "جديدة", "New"], ["confirmed", "بنجهّزها", "Preparing"], ["shipped", "مع التوصيل", "With courier"], ["delivered", "وصلت", "Delivered"], ["off", "ما تمّت", "Did not happen"]] as const, WAY: Status[] = ["new", "confirmed", "shipped", "delivered"];
/** The step a drop means. A card may jump forward over a column, never back. */
export function stepFor(from: Status, column: string): Status | null {
  if (column === "off") return from === "shipped" ? "refused" : from === "delivered" ? "returned" : from === "new" || from === "confirmed" ? "cancelled" : null;
  const a = WAY.indexOf(from), b = WAY.indexOf(column as Status); return a >= 0 && b > a ? WAY[b] : null;
}
sell.get("/orders/board", need("orders"), async (c) => {
  const { t, lang } = c.var, q = (c.req.query("q") ?? "").trim().slice(0, 60), back = can(c.get("session").role!, "refund");
  const r = await db(c, async (d) => ({
    sums: await d.all("select case when status in ('cancelled','refused','returned') then 'off' else status end k, count(*)::int n, sum(total)::bigint v from orders where channel <> 'pos' and (status in ('new','confirmed','shipped') or updated_at > now() - interval '14 days') group by 1"),
    list: await d.all(`select * from (select o.*, (select string_agg(i.name || case when i.qty > 1 then ' × ' || i.qty else '' end, '، ') from order_items i where i.order_id = o.id) items, array(select distinct p.image from order_items i join variants v on v.id = i.variant_id join products p on p.id = v.product_id where i.order_id = o.id limit 3) pics,
        (select count(*) from orders x where x.customer_id = o.customer_id and x.status = 'refused' and x.id <> o.id)::int refused, extract(epoch from now() - o.updated_at)::int / 3600 hours, row_number() over (partition by case when o.status in ('cancelled','refused','returned') then 'off' else o.status end order by case when o.status in ('new','confirmed','shipped') then o.created_at end, o.updated_at desc) k
       from orders o where o.channel <> 'pos' and (o.status in ('new','confirmed','shipped') or o.updated_at > now() - interval '14 days') and ($1 = '' or o.number::text = $1 or o.name ilike $2 or o.phone like $2)) o where k <= 60 order by k`, [q, `%${q.replace(/[%_\\]/g, "\\$&").replace(/^0(?=7|5)/, "")}%`]),
  }));
  const shopName = c.get("session").tenantName, col = (o: any) => (WAY.includes(o.status) ? o.status : "off"), NEXTWORD: Partial<Record<Status, [string, string]>> = { new: ["أكّد", "Confirm"], confirmed: ["سلّمته للمندوب", "Gave to courier"], shipped: ["وصل", "Delivered"] };
  return c.html(<Panel c={c} title={t("الطلبات", "Orders")} on="orders" wide actions={<><Views c={c} on="board" /><form class="find"><input type="search" name="q" value={q} placeholder={t("رقم الطلب أو الاسم أو الهاتف", "Order number, name or phone")} aria-label={t("ابحث", "Search")} /></form>{back && <a class="btn ghost" href="/app/orders/settle">{t("تسوية التوصيل", "Courier cash")}</a>}</>}>
    <F c={c} action="/app/orders" id="move"><input type="hidden" name="to" /><input type="hidden" name="back" value="board" /></F>
    <div class="kan" data-board data-back={back ? "" : undefined}>{BOARD.map(([k, a, e]) => { const l = r.list.filter((o) => col(o) === k), s = r.sums.find((x) => x.k === k); return <section data-col={k} aria-label={t(a, e)}><header><h2>{t(a, e)}</h2><b data-n>{s?.n ?? 0}</b><span data-v={Number(s?.v ?? 0)}>{cash(c, Number(s?.v ?? 0))}</span>{(k === "delivered" || k === "off") && <small>{t("آخر 14 يوم", "Last 14 days")}</small>}</header><div class="cards">{l.map((o) => { const say = MESSAGE[o.status as Status], wa = say && o.phone ? whatsapp(o.phone, c.get("session").country, say(o, shopName, cash(c, o.total), fullStoreUrl(c.get("session").slug, `/order/${o.token}`))) : "", next = NEXTWORD[o.status as Status], late = (o.status === "new" && o.hours >= 12) || (o.status === "confirmed" && o.hours >= 48) || (o.status === "shipped" && o.hours >= 120); return <article data-id={o.id} data-from={o.status} data-total={o.total} tabindex={-1} class={late ? "late" : ""}>
        <a href={`/app/orders/${o.id}`} draggable="false"><span class="no">{o.number}</span><strong>{o.name || t("بدون اسم", "No name")}</strong><b>{cash(c, o.total)}</b></a><div class="what"><Pics l={o.pics} /><small>{o.items}</small></div>
        <p class="tags"><span>{o.city}</span><span class={late ? "hot" : ""}>{fmtWhen(o.status === "new" ? o.created_at : o.updated_at, lang)}</span>{o.refused > 0 && <span class="hot">{t(`رفض ${o.refused} قبل`, `Refused ${o.refused} before`)}</span>}{o.payment === "card" && <span class={o.paid_at ? "ok" : "hot"}>{o.paid_at ? t("مدفوع", "Paid") : t("بيستنى الدفع", "Waiting for payment")}</span>}{o.payment === "transfer" && <span class={o.paid_at ? "ok" : "hot"}>{o.paid_at ? t("وصل التحويل", "Transfer arrived") : t("بيستنى التحويل", "Waiting for transfer")}</span>}{k === "off" && <span>{t(...statusName[o.status as Status])}</span>}</p>
        {k !== "off" && <div class="do">{next && <button type="button" data-next={WAY[WAY.indexOf(o.status) + 1]}>{t(...next)}</button>}{wa && <a href={wa} target="_blank" rel="noopener">{t("واتساب", "WhatsApp")}</a>}</div>}</article>; })}</div><p class="none">{k === "new" ? t("ما في طلبات جديدة.", "No new orders.") : k === "off" ? t("اسحب هون الطلب اللي انلغى أو رجع.", "Drag a cancelled or returned order here.") : t("اسحب الطلب لهون.", "Drag an order here.")}</p></section>; })}</div>
    <dialog id="sure" data-cancelled={t("نلغي الطلب؟ الكمية المحجوزة بترجع متاحة.", "Cancel this order? Its reserved pieces become available again.")} data-refused={t("الزبون رفض الاستلام؟ البضاعة بترجع للمخزون وما بينزل بيع.", "The buyer refused it? The goods return to stock and no sale is recorded.")} data-returned={t("نسجّل مرتجع؟ المبلغ بيرجع للزبون والبضاعة للمخزون.", "Record a return? The money goes back and the goods return to stock.")}><p></p><form method="dialog"><button class="btn danger" value="yes">{t("نعم", "Yes")}</button><button class="btn ghost" value="no">{t("لا، اتركه", "No, leave it")}</button></form></dialog><p class="note2" role="status" hidden></p></Panel>);
});
const Views = ({ c, on }: { c: C; on: "board" | "list" }) => <nav class="views" aria-label={c.var.t("طريقة العرض", "View")}><a href="/app/orders/board" aria-current={on === "board" ? "page" : undefined}>{c.var.t("لوحة", "Board")}</a><a href="/app/orders" aria-current={on === "list" ? "page" : undefined}>{c.var.t("قائمة", "List")}</a></nav>;
sell.get("/orders", need("orders"), async (c) => {
  const { t } = c.var, s = c.req.query("s") ?? "", q = (c.req.query("q") ?? "").trim().slice(0, 60), page = Math.min(9999, Math.max(1, Math.trunc(Number(c.req.query("page"))) || 1));
  const r = await db(c, async (d) => ({
    counts: Object.fromEntries((await d.all("select status, count(*)::int n from orders group by status")).map((x) => [x.status, x.n])),
    list: await d.all(`select o.*, (select string_agg(i.name || ' × ' || i.qty, '، ') from order_items i where i.order_id = o.id) items, array(select distinct p.image from order_items i join variants v on v.id = i.variant_id join products p on p.id = v.product_id where i.order_id = o.id limit 3) pics,
        (select count(*) from orders x where x.customer_id = o.customer_id and x.status = 'refused')::int refused
       from orders o where ($1 = '' or o.status = $1) and ($2 = '' or o.number::text = $2 or o.name ilike $3 or o.phone like $3) order by o.created_at desc limit 51 offset $4`, [s, q, `%${q.replace(/[%_\\]/g, "\\$&").replace(/^0(?=7|5)/, "")}%`, (page - 1) * 50]),
  }));
  const tabs = ([["", t("الكل", "All")], ["new", t("جديدة", "New")], ["confirmed", t("مؤكدة", "Confirmed")], ["shipped", t("مع التوصيل", "With courier")], ["delivered", t("تسلّمت", "Delivered")], ["refused", t("مرفوضة", "Refused")]] as const).map(([k, l]) => [k ? `/app/orders?s=${k}` : "/app/orders", l, k && k !== "delivered" ? r.counts[k] : 0] as [string, string, number]);
  return c.html(<Panel c={c} title={t("الطلبات", "Orders")} on="orders" actions={<><Views c={c} on="list" /><a class="btn ghost" href="/app/quotes">{t("عروض الأسعار", "Quotes")}</a>{can(c.get("session").role!, "refund") && <a class="btn ghost" href="/app/orders/settle">{t("تسوية التوصيل", "Courier cash")}</a>}</>}>
    <Tabs items={tabs} on={s ? `/app/orders?s=${s}` : "/app/orders"} /><form class="find"><input type="search" name="q" value={q} placeholder={t("رقم الطلب أو الاسم أو الهاتف", "Order number, name or phone")} aria-label={t("ابحث", "Search")} /></form>
    {r.list.length ? <div class="rows">{r.list.slice(0, 50).map((o) => <a class="row" href={`/app/orders/${o.id}`}><b class="no">{o.number}</b><Pics l={o.pics} /><div class="grow"><strong>{o.name || t("بيع مباشر", "Counter sale")}</strong><small>{o.items}</small></div>{o.refused > 0 && <span class="pill warn">{t(`رفض ${o.refused} قبل`, `Refused ${o.refused} before`)}</span>}{o.payment === "card" && o.status === "new" && <span class={`pill ${o.paid_at ? "s-delivered" : "warn"}`}>{o.paid_at ? t("مدفوع بالبطاقة", "Paid by card") : t("بيستنى الدفع", "Waiting for payment")}</span>}<Status_ c={c} s={o.status} /><span class="when">{fmtWhen(o.created_at, c.var.lang)}</span><Num c={c} v={o.total} /></a>)}</div>
      : <Empty title={t("ما في طلبات هون", "No orders here")} text={t("طلبات المتجر وصفحات البيع والبيع المباشر بتظهر هون.", "Orders from your shop, sales pages and counter appear here.")} href="/app/funnels" cta={t("اعمل صفحة بيع", "Make a sales page")} />}
    <nav class="pager">{page > 1 && <a href={`?s=${s}&q=${encodeURIComponent(q)}&page=${page - 1}`}>{t("الأحدث", "Newer")}</a>}{r.list.length > 50 && <a href={`?s=${s}&q=${encodeURIComponent(q)}&page=${page + 1}`}>{t("الأقدم", "Older")}</a>}</nav></Panel>);
});
sell.get("/orders/settle", need("refund"), async (c) => {
  const { t } = c.var, list = await db(c, (d) => d.all("select o.id, o.number, o.name, o.city, o.total, o.updated_at, array(select distinct p.image from order_items i join variants v on v.id = i.variant_id join products p on p.id = v.product_id where i.order_id = o.id limit 3) pics from orders o where status = 'delivered' and payment = 'cod' and settled_at is null order by updated_at"));
  const sum = list.reduce((a, o) => a + o.total, 0), cur = c.get("session").currency;
  return c.html(<Panel c={c} title={t("تسوية التوصيل", "Courier cash")} on="orders">
    <p class="lead">{t("لما شركة التوصيل تسلّمك الكاش، علّم الطلبات واكتب أجرتها. الباقي بينزل بالصندوق لحاله.", "When the courier hands you the cash, tick the orders and enter their fee. The rest goes into your cash by itself.")}</p>
    {list.length ? <F c={c} action="/app/orders/settle" class="stack" data-settle data-dec={decimals(cur)}><div class="rows">{list.map((o) => <label class="row"><input type="checkbox" name="ids" value={o.id} checked data-v={o.total} /><b class="no">{o.number}</b><Pics l={o.pics} /><div class="grow"><strong>{o.name}</strong><small>{o.city}</small></div><time>{fmtDate(o.updated_at, c.var.lang)}</time><Num c={c} v={o.total} /></label>)}</div>
      <div class="cols"><Field label={t("أجرة شركة التوصيل من المبلغ", "Courier's fee from this amount")}><input name="fee" inputmode="decimal" value="0" dir="ltr" required /></Field><Field label={t("وين راح المبلغ؟", "Where did the money go?")}><select name="to"><option value="1000">{t("الصندوق", "Cash")}</option><option value="1010">{t("البنك أو كليك", "Bank or CliQ")}</option></select></Field></div>
      <button class="btn">{t("استلمت المبلغ", "I received the money")} <bdi data-net>{amount(sum, cur)}</bdi></button></F> : <Empty title={t("ما إلك شي عند شركات التوصيل", "Couriers hold nothing of yours")} text={t("الطلبات اللي تسلّمت بتظهر هون لحد ما يوصلك كاشها.", "Delivered orders wait here until their cash reaches you.")} />}</Panel>);
});
sell.post("/orders/settle", need("refund"), async (c) => {
  const f = await form(c), ids = (f.ids ?? "").split(",").filter(Boolean).map(asUuid), fee = parseMoney(f.fee || "0", c.get("session").currency);
  const net = await db(c, async (d) => { const n = await settle(d, ids, fee, oneOf(f.to, ["1000", "1010"])); await audit(d, "courier_settled", "", { orders: ids.length, net: n, fee }); return n; });
  return done(c, "/app/orders/settle", c.var.t(`تم. دخل ${cash(c, net)}.`, `Done. ${cash(c, net)} received.`));
});

const VERB: Record<Status, [string, string]> = { new: ["", ""], confirmed: ["أكّد الطلب", "Confirm order"], shipped: ["سلّمته للتوصيل", "Gave it to the courier"], delivered: ["الزبون استلم", "Buyer received it"], cancelled: ["ألغِ الطلب", "Cancel order"], refused: ["الزبون رفض الاستلام", "Buyer refused it"], returned: ["سجّل مرتجع", "Record a return"] };
/** The message a shop would type by hand at this step. Always in Arabic first, because the buyer reads it, not the shop. */
const MESSAGE: Partial<Record<Status, (o: any, shop: string, total: string, link: string) => string>> = {
  new: (o, shop, total) => `مرحبا ${o.name}، معك ${shop}. وصلنا طلبك رقم ${o.number} بقيمة ${total}. بتأكدلنا الطلب والعنوان: ${o.city}، ${o.address}؟`,
  confirmed: (o, shop, _, link) => `مرحبا ${o.name}، معك ${shop}. أكّدنا طلبك رقم ${o.number} وعم نجهّزه. تابعه من هون: ${link}`,
  shipped: (o, shop, total, link) => `مرحبا ${o.name}، طلبك رقم ${o.number} من ${shop} صار مع التوصيل. ${o.payment === "cod" ? `المبلغ عند الاستلام ${total}. ` : ""}تابعه من هون: ${link}`,
  delivered: (o, shop) => `مرحبا ${o.name}، شكرًا لطلبك من ${shop}. كل شي وصلك تمام؟`,
};
const NOTE: Partial<Record<Status, [string, string]>> = { refused: ["البضاعة بترجع للمخزون وما بينزل عليك بيع.", "The goods return to stock and no sale is recorded."], returned: ["المبلغ بيرجع للزبون والبضاعة للمخزون، وبيطلع إشعار دائن.", "The money goes back, the goods return to stock and a credit note is recorded."], cancelled: ["الكمية المحجوزة بترجع متاحة.", "The reserved pieces become available again."] };
sell.get("/orders/:id", need("orders"), async (c) => {
  const { t } = c.var, id = asUuid(c.req.param("id")), role = c.get("session").role!;
  const r = await db(c, async (d) => {
    const o = await d.one("select o.*, f.title_ar funnel from orders o left join funnels f on f.id = o.funnel_id where o.id = $1", [id]); if (!o) throw notFound();
    return { o, back: await refundsNeeded(d, id), items: await d.all("select i.*, p.image from order_items i join variants v on v.id = i.variant_id join products p on p.id = v.product_id where i.order_id = $1", [id]), log: await d.all("select at, action, detail from audit_log where target = $1 order by id", [id]), hist: o.customer_id ? await d.one("select count(*) filter (where status = 'delivered')::int ok, count(*) filter (where status = 'refused')::int bad from orders where customer_id = $1 and id <> $2", [o.customer_id, id]) : null };
  });
  const { o } = r, steps = NEXT[o.status as Status].filter((x) => x !== "returned" || can(role, "refund")), say = MESSAGE[o.status as Status], shopName = c.get("session").tenantName, wa = say && o.phone ? whatsapp(o.phone, c.get("session").country, say(o, shopName, cash(c, o.total), fullStoreUrl(c.get("session").slug, `/order/${o.token}`))) : "", courier = ["confirmed", "shipped"].includes(o.status) && o.phone ? `https://wa.me/?text=${encodeURIComponent(`${shopName}، طلب ${o.number}\n${o.name}\n${o.phone}\n${o.city}، ${o.address}\n${r.items.map((i) => `${i.name} × ${i.qty}`).join("، ")}\n${o.payment === "cod" ? `المطلوب من الزبون: ${cash(c, o.total)}` : "مدفوع"}${o.note ? `\nملاحظة: ${o.note}` : ""}`)}` : "", main = steps.find((x) => !["cancelled", "refused", "returned"].includes(x)), rest = steps.filter((x) => x !== main), cost = r.items.reduce((a, i) => a + i.cost, 0);
  return c.html(<Panel c={c} title={t(`طلب ${o.number}`, `Order ${o.number}`)} on="orders" actions={<><Status_ c={c} s={o.status} />{o.invoice_no && <a class="btn ghost" href={`/app/invoice/${o.id}`} target="_blank">{t("الفاتورة", "Invoice")}</a>}</>}>
    {r.back.length > 0 && <p class="warnbox">{t(`رجّع ${cash(c, r.back.reduce((a, p) => a + p.amount, 0))} للزبون من صفحة شركة الدفع. رقم العملية: `, `Return ${cash(c, r.back.reduce((a, p) => a + p.amount, 0))} to the buyer from your payment company's page. Reference: `)}<bdi dir="ltr">{r.back.map((p) => p.ref).join(", ")}</bdi></p>}
    <div class="split order"><div>
      {(main || (o.payment === "transfer" && !o.paid_at)) && <div class="next">{main && <F c={c} action={`/app/orders/${id}/to`}><input type="hidden" name="to" value={main} /><button class="btn big">{t(...VERB[main])}</button></F>}{o.payment === "transfer" && !o.paid_at && !["cancelled", "refused", "returned"].includes(o.status) && can(role, "refund") && <F c={c} action={`/app/orders/${id}/paid`}><button class="btn ghost big">{t("وصل التحويل", "Transfer arrived")}</button></F>}</div>}
      <div class="rows">{r.items.map((i) => <div class="row"><img src={imageUrl(i.image, "/app", 480)} alt="" width="52" height="52" /><div class="grow"><strong>{i.name}</strong><small>{i.sku}{i.kind !== "main" && ` · ${i.kind === "bump" ? t("إضافة مع الطلب", "Order add-on") : t("عرض بعد الطلب", "After-order offer")}`}</small></div><span>× {i.qty}</span><Num c={c} v={i.total} /></div>)}</div>
      <dl class="flow"><dt>{t("المنتجات", "Products")}</dt><dd><Num c={c} v={o.subtotal} /></dd>{o.discount > 0 && <><dt>{t("الخصم", "Discount")} {o.discount_code}</dt><dd><Num c={c} v={-o.discount} /></dd></>}<dt>{t("التوصيل", "Delivery")}</dt><dd><Num c={c} v={o.shipping} /></dd>{o.tax > 0 && <><dt>{t("الضريبة", "Tax")}{o.tax_inclusive && t(" (ضمن السعر)", " (included)")}</dt><dd><Num c={c} v={o.tax} /></dd></>}<dt class="t">{t("المجموع", "Total")}</dt><dd class="t"><Num c={c} v={o.total} /></dd>{can(role, "finance") && cost > 0 && <><dt>{t("ربح الطلب بعد التكلفة والتوصيل", "Order profit after cost and courier")}</dt><dd><Num c={c} v={o.total - o.tax - cost - o.courier_fee} /></dd></>}</dl>
    </div><aside>
      <h2>{t("الزبون", "Buyer")}</h2>{o.name ? <address><strong>{o.customer_id && can(role, "customers") ? <a href={`/app/customers/${o.customer_id}`}>{o.name}</a> : o.name}</strong>{o.phone && <a href={`tel:${o.phone}`}><bdi dir="ltr">{o.phone}</bdi></a>}<span>{o.city}</span><span>{o.address}</span>{wa && <a class="btn ghost" href={wa} target="_blank" rel="noopener">{t("ابعتله واتساب", "WhatsApp the buyer")}</a>}{courier && <a class="btn ghost" href={courier} target="_blank" rel="noopener">{t("ابعت العنوان للمندوب", "Send the address to the courier")}</a>}</address> : <p>{t("بيع مباشر بدون اسم", "Counter sale, no name")}</p>}
      {r.hist && <p class={r.hist.bad ? "warnbox" : ""}>{r.hist.bad ? t(`انتبه: رفض استلام ${r.hist.bad} طلب قبل. اتصل فيه قبل ما تشحن.`, `Careful: refused ${r.hist.bad} order(s) before. Call before you ship.`) : r.hist.ok ? t(`زبون راجع، استلم ${r.hist.ok} طلب قبل.`, `Returning buyer, accepted ${r.hist.ok} order(s) before.`) : t("أول طلب لهالزبون.", "First order from this buyer.")}</p>}
      {o.note && <p class="quote">{o.note}</p>}<p><small>{o.payment === "cod" ? t("الدفع عند الاستلام", "Cash on delivery") : o.payment === "transfer" ? t("تحويل", "Transfer") + (o.paid_at ? t("، وصل", ", received") : t("، لسا ما وصل", ", not received yet")) : o.payment === "card" ? t("بطاقة", "Card") + (o.paid_at ? t("، مدفوع", ", paid") : t("، لسا ما دفع", ", not paid yet")) : t("كاش", "Cash")}{o.settled_at && t("، والكاش وصلك", ", and the cash reached you")}{o.funnel && ` · ${t("من صفحة", "from page")} ${o.funnel}`}</small></p>
      {rest.length > 0 && <div class="other">{rest.map((x) => <details><summary>{t(...VERB[x])}</summary><F c={c} action={`/app/orders/${id}/to`}><p>{t(...(NOTE[x] ?? ["", ""]))}</p><input type="hidden" name="to" value={x} /><button class="btn danger">{t("متأكد", "Yes, I'm sure")}</button></F></details>)}</div>}
      <h2>{t("شو صار", "History")}</h2><ul class="log"><li><time>{fmtDate(o.created_at, c.var.lang, true)}</time> {t("وصل الطلب", "Order placed")}</li>{r.log.map((l) => <li><time>{fmtDate(l.at, c.var.lang, true)}</time> {l.detail.why === "not_paid" ? t("انلغى لحاله لأن البطاقة ما اندفعت", "Cancelled by itself: the card was not paid") : l.detail.to ? t(...statusName[l.detail.to as Status]) : t(...(({ transfer_received: ["وصل التحويل", "Transfer received"], card_paid: ["اندفع بالبطاقة", "Paid by card"], card_refund_needed: ["دفعة لازم ترجع للزبون", "A payment must go back to the buyer"], einvoice_sent: ["وصلت الفاتورة لجوفوترة", "Invoice sent to JoFotara"], pos_sale: ["بيع مباشر", "Counter sale"] } as Record<string, [string, string]>)[l.action] ?? ["تغيير", "Change"]))}</li>)}</ul></aside></div></Panel>);
});
sell.post("/orders/:id/to", need("orders"), async (c) => {
  const f = await form(c), id = asUuid(c.req.param("id")), to = oneOf(f.to, Object.keys(NEXT) as Status[]);
  if (to === "returned" && !can(c.get("session").role!, "refund")) throw new UserError("المرتجع بيسجّله المدير أو المحاسب.", "Returns are recorded by a manager or accountant.", 403);
  await db(c, async (d) => {
    // A card dropped two columns ahead passes through the column between, so stock and books stay right.
    const now = f.back === "board" ? ((await d.one("select status from orders where id = $1", [id]))?.status as Status | undefined) : undefined, a = now ? WAY.indexOf(now) : -1, b = WAY.indexOf(to);
    for (const step of a >= 0 && b > a ? WAY.slice(a + 1, b + 1) : [to]) { await advance(d, id, step); await audit(d, "order_status", id, { to: step }); }
  }); await after(c.get("session").tenantId!, id, to);
  if (f.back === "board") return c.json({ ok: true, to });
  return done(c, f.back === "home" ? "/app" : `/app/orders/${id}`, c.var.t(`تم: ${statusName[to][0]}`, `Done: ${statusName[to][1]}`));
});
sell.post("/orders/:id/paid", need("refund"), async (c) => {
  const id = asUuid(c.req.param("id")); await db(c, async (d) => { await markPaid(d, id); await audit(d, "transfer_received", id); });
  return done(c, `/app/orders/${id}`, c.var.t("تم تسجيل التحويل.", "Transfer recorded."));
});

// ── counter sale ──
sell.get("/pos", need("pos"), async (c) => {
  const { t } = c.var, cur = c.get("session").currency;
  const vs = await db(c, (d) => d.all(`select v.id, v.price, v.title, v.sku, v.barcode, p.name_ar, p.name_en, p.image, greatest(l.on_hand - l.reserved, 0)::int free from variants v join products p on p.id = v.product_id join stock_levels l on l.variant_id = v.id join locations o on o.id = l.location_id and o.is_default
     where v.active and p.status = 'active' order by p.featured desc, p.name_ar, v.sort limit 1000`));
  const set = await db(c, (d) => d.one("select tax_bp, tax_inclusive from settings"));
  return c.html(<Panel c={c} title={t("بيع مباشر", "Sell now")} on="pos" wide>{vs.length ? <div class="pos" data-shop={c.get("session").tenantId} data-offline={has(c.get("session").standing, "offline") ? "" : undefined} data-dec={decimals(cur)} data-cur={cash(c, 0).replace("0", "{}")} data-bp={set!.tax_inclusive ? 0 : set!.tax_bp}><div><input type="search" id="scan" placeholder={t("ابحث أو امسح الباركود", "Search or scan a barcode")} aria-label={t("ابحث أو امسح الباركود", "Search or scan a barcode")} autofocus />
    <div class="tiles">{vs.map((v) => <button type="button" data-id={v.id} data-price={v.price} data-free={v.free} data-name={pick(c.var.lang, v, "name") + (v.title ? ` (${v.title})` : "")} data-find={`${v.name_ar} ${v.name_en} ${v.sku}`.toLowerCase()} data-code={v.barcode ?? v.sku} disabled={v.free <= 0}><img src={imageUrl(v.image, "/app", 480)} alt="" loading="lazy" width="120" height="120" /><span>{pick(c.var.lang, v, "name")}{v.title && ` (${v.title})`}</span><b>{cash(c, v.price)}</b><small>{v.free > 0 ? t(`متوفر ${v.free}`, `${v.free} in stock`) : t("نفد", "Sold out")}</small></button>)}</div></div>
    <F c={c} action="/app/pos" class="bill"><h2>{t("الفاتورة", "Bill")}</h2><p class="net" role="status" hidden></p><ul id="bill" data-empty={t("اكبس على منتج عشان تضيفه.", "Tap a product to add it.")}></ul><input type="hidden" name="items" />
      <details><summary>{t("خصم أو زبون (اختياري)", "Discount or customer (optional)")}</summary><Field label={t("خصم", "Discount")}><input name="discount" inputmode="decimal" dir="ltr" /></Field><Field label={t("كود خصم أو رصيد", "Discount or credit code")}><input name="code" maxlength={20} dir="ltr" autocomplete="off" autocapitalize="characters" /></Field><p class="codemsg" role="status"></p><Field label={t("هاتف الزبون", "Customer's phone")}><input name="phone" type="tel" dir="ltr" /></Field><Field label={t("اسمه", "Name")}><input name="name" maxlength={120} /></Field></details>
      <p class="total"><span>{t("المطلوب", "To pay")}</span><b id="total"></b></p><Field label={t("الزبون دفع", "Customer gave")}><input id="given" inputmode="decimal" dir="ltr" /></Field><p class="total"><span>{t("الباقي إله", "Change")}</span><b id="change"></b></p><button class="btn big" disabled>{t("استلمت الكاش", "Cash received")}</button></F><section class="held" hidden><h2>{t("مبيعات محفوظة على هالجهاز", "Sales kept on this device")}</h2><p>{t("بتنبعت لحالها لما يرجع الإنترنت. لا تمسح بيانات المتصفح قبلها.", "They are sent by themselves when the internet is back. Don't clear your browser before that.")}</p><ul></ul></section></div>
    : <Empty title={t("أضف منتجات أولًا", "Add products first")} text={t("بعدها بتبيع من هون بضغطة.", "Then you can sell from here with one tap.")} href="/app/products/new" cta={t("أضف منتج", "Add a product")} />}</Panel>);
});
/** A fresh form key for sales that waited on the device while there was no internet. */
sell.get("/pos/key", need("pos"), (c) => c.json({ key: csrfFor(c.get("session").token), shop: c.get("session").tenantId }));
sell.get("/pos/code", need("pos"), async (c) => {
  const k = await db(c, (d) => findCode(d, (c.req.query("code") ?? "").slice(0, 20)));
  return c.json(k ? { kind: k.kind, value: k.value, min: k.min_subtotal, text: k.min_subtotal ? c.var.t(`للفواتير من ${cash(c, k.min_subtotal)}`, `For bills from ${cash(c, k.min_subtotal)}`) : "" } : { error: c.var.t("الكود غير صالح أو منتهي.", "This code is not valid or has ended.") });
});
sell.post("/pos", need("pos"), async (c) => {
  const f = await form(c), s = c.get("session"), key = f.key ? asUuid(f.key) : undefined, at = Number(f.at) || 0; let raw: any; try { raw = JSON.parse(f.items || "[]"); } catch { raw = []; }
  if (!Array.isArray(raw) || !raw.length) throw new UserError("أضف منتجًا للفاتورة.", "Add a product to the bill.");
  const items = raw.slice(0, 60).map((x) => ({ variant_id: asUuid(x?.id), qty: Number(x?.q) })), phone = str(f, "phone") ? parsePhone(f.phone, s.country) : null, discount = str(f, "discount") ? parseMoney(f.discount, s.currency) : 0;
  // The same sale can be sent twice when the internet comes and goes. The first one counts.
  const twice = key && (await db(c, (d) => d.one("select id, total from orders where client_key = $1", [key]))); if (twice) return done(c, "/app/pos", c.var.t("هذا البيع محفوظ من قبل.", "This sale was already saved."));
  const paid = Number(f.expect), note = at && Date.now() - at > 90_000 && at < Date.now() ? `بيع بدون إنترنت، ${fmtDate(new Date(at), "ar", true)}` : "";
  const r = await db(c, async (d) => { const o = await sellNow(d, items, phone, str(f, "name", 120), discount, str(f, "code", 20) || undefined, key, note); if (Number.isInteger(paid) && f.expect && paid !== o.total) await d.run("update orders set note = $2 where id = $1", [o.id, `${note}${note ? "، " : ""}انتبه: السعر تغيّر. الزبون دفع ${cash(c, paid)} والفاتورة ${cash(c, o.total)}`]); await audit(d, "pos_sale", o.id, { total: o.total, discount }); return o; }).catch((e) => { if (e?.code === "23505" && e.constraint === "orders_client_key") return null; throw e; });
  if (!r) return done(c, "/app/pos", c.var.t("هذا البيع محفوظ من قبل.", "This sale was already saved.")); await after(s.tenantId!, r.id, "delivered");
  return done(c, "/app/pos", c.var.t(`تم البيع. فاتورة بقيمة ${cash(c, r.total)}.`, `Sold. The bill was ${cash(c, r.total)}.`));
});

sell.get("/invoice/:id", async (c) => {
  if (!can(c.get("session").role!, "orders") && !can(c.get("session").role!, "finance")) throw notFound();
  const { t, lang } = c.var, id = asUuid(c.req.param("id"));
  const { o, items, set, qr } = await db(c, async (d) => ({ o: await d.one("select * from orders where id = $1 and invoice_no is not null", [id]), items: await d.all("select * from order_items where order_id = $1", [id]), set: (await d.one("select * from settings"))!, qr: (await d.one("select qr from einvoices where order_id = $1 and kind = 'sale' and state = 'sent' and qr <> ''", [id]))?.qr as string | undefined })); if (!o) throw notFound();
  const { Html } = await import("../http.tsx"), { asset, fontHref } = await import("../assets.ts");
  return c.html(<Html lang={lang} title={t(`فاتورة ${o.invoice_no}`, `Invoice ${o.invoice_no}`)} css={[fontHref("IBM Plex Sans Arabic"), asset("panel.css")]} js={[asset("panel.js")]} body="invoice"><article><header><div><h1>{pick(lang, set, "name")}</h1><p>{set.address}</p><p><bdi dir="ltr">{set.phone}</bdi></p>{set.tax_number && <p>{t("الرقم الضريبي", "Tax number")}: {set.tax_number}</p>}</div><div><h2>{t("فاتورة", "Invoice")} {o.invoice_no}</h2><p>{fmtDate(o.invoiced_at, lang)}</p><p>{t("طلب", "Order")} {o.number}</p>{o.status === "returned" && <p class="warnbox">{t("مرتجعة", "Returned")}</p>}</div></header>
    {o.name && <p>{t("إلى", "To")}: <strong>{o.name}</strong> <bdi dir="ltr">{o.phone}</bdi> {o.address}</p>}<table><thead><tr><th>{t("الصنف", "Item")}</th><th>{t("الكمية", "Qty")}</th><th>{t("السعر", "Price")}</th><th>{t("المجموع", "Total")}</th></tr></thead><tbody>{items.map((i) => <tr><td>{i.name}</td><td>{i.qty}</td><td>{cash(c, i.price, true)}</td><td>{cash(c, i.total, true)}</td></tr>)}</tbody></table>
    <dl class="flow">{o.discount > 0 && <><dt>{t("الخصم", "Discount")}</dt><dd>-{cash(c, o.discount, true)}</dd></>}{o.shipping > 0 && <><dt>{t("التوصيل", "Delivery")}</dt><dd>{cash(c, o.shipping, true)}</dd></>}{o.tax > 0 && <><dt>{set.tax_name} {o.tax_bp / 100}%{o.tax_inclusive && t(" ضمن السعر", " included")}</dt><dd>{cash(c, o.tax, true)}</dd></>}<dt class="t">{t("المجموع", "Total")}</dt><dd class="t">{cash(c, o.total, true)}</dd></dl>{qr && <Qr text={qr} label={t("رمز فاتورة نظام الفوترة الوطني", "National invoicing system code")} />}<button class="btn noprint" data-print>{t("اطبع", "Print")}</button></article></Html>);
});
