/** The first page of the day: what waits for you, how the month stands, and what to do about it. */
import { Hono } from "hono";
import { can } from "../../core/permissions.ts";
import { amount } from "../../core/util.ts";
import { storeUrl, fullStoreUrl } from "../../core/address.ts";
import { balances, profitAndLoss } from "../../modules/accounting.ts";
import { ideas, type Idea } from "../../modules/ideas.ts";
import { today } from "../../modules/orders.ts";
import { cash, db, fmtWhen, imageUrl, need, pick, whatsapp, type C, type Env } from "../http.tsx";
import { MESSAGE } from "./sell.tsx";
import { F, Fall, Field, Panel, Pics, Where, icons, moneyParts } from "./view.tsx";
export const home = new Hono<Env>();

/** Days of the month: how many passed, how many are left with today. */
export function pace(day: string, sold: number, goal: number) {
  const [y, m, d] = day.split("-").map(Number), all = new Date(Date.UTC(y, m, 0)).getUTCDate(), left = all - d + 1, missing = Math.max(0, goal - sold);
  return { left, missing, perDay: Math.ceil(missing / left), done: Math.min(100, Math.floor((sold / goal) * 100)), should: Math.round((d / all) * 100) };
}
function Suggest({ c, i }: { c: C; i: Idea }) {
  const { t, lang } = c.var, name = pick(lang, i, "name"), v = cash(c, i.v);
  const [say, why, href, act]: [string, string, string, string] =
    i.kind === "runout" ? [i.n < 1 ? t(`«${name}» خلص أو رح يخلص اليوم`, `"${name}" runs out today`) : t(`«${name}» بيخلص بعد ${i.n === 1 ? "يوم" : i.n === 2 ? "يومين" : `${i.n} أيام`}`, `"${name}" runs out in ${i.n} ${i.n === 1 ? "day" : "days"}`), t(`انباع ${i.m} آخر 30 يوم، ودخّل ${v}.`, `${i.m} sold in 30 days, worth ${v}.`), "/app/purchases/new", t("اطلب بضاعة", "Buy more")]
    : i.kind === "baskets" ? [t(`${v} بسلات ما كملت`, `${v} in left baskets`), t(`${i.n === 1 ? "زبون واحد كتب" : `${i.n} زبائن كتبوا`} رقمهم وما كمّلوا، ولسا ما حكيت معهم.`, `${i.n} ${i.n === 1 ? "buyer" : "buyers"} left a number and nobody wrote to them yet.`), "/app/left", t("ابعتلهم", "Message them")]
    : i.kind === "courier" ? [t(`${v} لسا مع المندوب`, `${v} is still with the courier`), t(`أقدم طلب تسلّم قبل ${i.m} يوم وما وصلك كاشه.`, `The oldest was delivered ${i.m} days ago and its cash has not reached you.`), "/app/orders/settle", t("حصّلهم", "Collect it")]
    : i.kind === "thin" ? [i.v < 0 ? t(`«${name}» بيخسّرك`, `"${name}" loses money`) : t(`«${name}» ربحه ${i.n}% بس`, `"${name}" keeps only ${i.n}%`), t(`انباع ${i.m} وما ضل منهم غير ${v}، قبل التوصيل والإعلان.`, `${i.m} sold and only ${v} was left, before delivery and ads.`), `/app/products/${i.id}`, t("عدّل السعر", "Change the price")]
    : i.kind === "asleep" ? [t(`«${name}» نايم من شهر`, `"${name}" has not sold in a month`), t(`${i.n} قطعة على الرف، حقهم ${v}. اعمل عليهم عرض.`, `${i.n} on the shelf, worth ${v} at cost. Put an offer on them.`), "/app/offers", t("اعمل عرض", "Make an offer")]
    : [t(`${i.n === 1 ? "زبون دايم غاب" : `${i.n} زبائن دايمين غابوا`}`, `${i.n} regular ${i.n === 1 ? "buyer has" : "buyers have"} gone quiet`), t(`اشتروا منك بـ ${v} وما طلبوا من شهرين.`, `They spent ${v} and have not ordered for two months.`), "/app/customers?g=sleepy", t("شوفهم", "See them")];
  return <li>{i.image !== undefined ? <img src={imageUrl(i.image, "/app", 480)} alt="" width="48" height="48" loading="lazy" /> : <span class="ico">{icons[i.kind === "baskets" ? "left" : i.kind === "courier" ? "couriers" : "customers"]}</span>}<div><strong>{say}</strong><small>{why}</small></div><a class="btn ghost" href={href}>{act}</a></li>;
}
home.get("/", need("home"), async (c) => {
  const { t, lang } = c.var, s = c.get("session"), role = s.role!, may = { orders: can(role, "orders"), stock: can(role, "stock"), customers: can(role, "customers"), finance: can(role, "finance"), settle: can(role, "refund") }, m0 = today().slice(0, 8) + "01", sells = role !== "stock";
  const d = await db(c, async (q) => ({
    set: (await q.one("select phone, published, goal from settings"))!,
    n: (await q.one(`select (select count(*) from products)::int products, (select count(*) from orders)::int orders,
       (select count(*) from orders where status = 'new')::int fresh, (select count(*) from orders where status = 'confirmed')::int toship,
       (select count(*) from orders where status = 'shipped' and updated_at < now() - interval '4 days')::int late,
       (select count(*) from tasks where done_at is null and due <= $1)::int tasks,
       (select coalesce(sum(total),0) from orders where status not in ('cancelled','refused','returned') and (created_at at time zone 'Asia/Amman')::date >= $2::date)::bigint as month,
       (select count(*) from (select v.id from variants v join products p on p.id = v.product_id left join stock_levels l on l.variant_id = v.id where v.active and p.status = 'active' group by v.id, v.low_stock having coalesce(sum(l.on_hand - l.reserved),0) <= v.low_stock) x)::int low`, [today(), m0]))!,
    days: await q.all(`select d::date::text as day, coalesce(sum(o.total) filter (where o.status not in ('cancelled','refused','returned')),0)::bigint total, count(o.id) filter (where o.status not in ('cancelled','refused','returned'))::int n
       from generate_series($1::date - 13, $1::date, '1 day') d left join orders o on (o.created_at at time zone 'Asia/Amman')::date = d::date group by d order by d`, [today()]),
    slips: may.orders ? await q.all(`select o.*, (select string_agg(i.name || case when i.qty > 1 then ' × ' || i.qty else '' end, '، ') from order_items i where i.order_id = o.id) items, array(select distinct p.image from order_items i join variants v on v.id = i.variant_id join products p on p.id = v.product_id where i.order_id = o.id limit 3) pics, (select count(*) from orders x where x.customer_id = o.customer_id and x.status = 'refused')::int refused from orders o where o.status = 'new' order by o.created_at limit 4`) : [],
    pl: may.finance ? await profitAndLoss(q, m0, null) : null, all: may.finance ? await balances(q, null, null) : [],
    best: await q.all(`select p.id, p.name_ar, p.name_en, p.image, sum(i.qty)::int qty, sum(i.total)::bigint total from order_items i join orders o on o.id = i.order_id join variants v on v.id = i.variant_id join products p on p.id = v.product_id where o.status not in ('cancelled','refused','returned') and o.created_at > now() - interval '30 days' group by p.tenant_id, p.id order by 5 desc, 6 desc limit 5`),
    ideas: await ideas(q, may),
  }));
  const steps: [boolean, string, string, string][] = [
    [d.n.products > 0, "/app/products/new", t("أضف أول منتج", "Add your first product"), t("اسم وصورة وسعر. دقيقة وحدة.", "A name, a picture and a price. One minute.")],
    [!!d.set.phone, "/app/settings", t("اكتب رقم المتجر", "Add your shop's phone number"), t("الزبون بيشوفه في كل صفحة.", "Buyers see it on every page.")],
    [d.set.published, "/app/store", t("اختر القالب وافتح المتجر", "Pick a template and open the shop"), t("12 قالب، وبتقدر تغيّره بأي وقت.", "12 templates. Change any time.")],
    [d.n.orders > 0, storeUrl(s.slug), t("جرّب طلب من متجرك", "Try an order in your own shop"), t("شوف اللي بيشوفه الزبون.", "See what your buyer sees.")],
  ], done = steps.filter((x) => x[0]).length;
  const todo = ([[may.orders ? d.n.toship : 0, "/app/orders?s=confirmed", t("جاهزة للتوصيل", "Ready to ship")], [may.orders ? d.n.late : 0, "/app/orders?s=shipped", t("مع التوصيل من أكثر من 4 أيام", "With the courier for over 4 days")], [may.stock ? d.n.low : 0, "/app/stock?low=1", t("منتجات قربت تخلص", "Products running low")], [may.customers ? d.n.tasks : 0, "/app/customers/tasks", t("متابعات زبائن لليوم", "Follow-ups due today")]] as [number, string, string][]).filter((x) => x[0] > 0);
  const now = d.days[13], max = Math.max(...d.days.map((x) => x.total), 1), week = d.days.slice(7).reduce((a, x) => a + x.total, 0), before = d.days.slice(0, 7).reduce((a, x) => a + x.total, 0), change = before ? Math.round(((week - before) / before) * 100) : 0;
  const hour = Number(new Date().toLocaleString("en-GB", { timeZone: "Asia/Amman", hour: "numeric" })), first = s.userName.split(" ")[0], hello = hour < 12 ? t("صباح الخير", "Good morning") : t("مساء الخير", "Good evening"), date = new Date().toLocaleDateString(lang === "ar" ? "ar-JO-u-nu-latn" : "en-GB", { timeZone: "Asia/Amman", weekday: "long", day: "numeric", month: "long" });
  const goal = d.set.goal ? pace(today(), d.n.month, d.set.goal) : null, whole = may.finance ? moneyParts(c, d.all).whole : 0, orders = (n: number) => lang === "en" ? `${n} ${n === 1 ? "order" : "orders"}` : n === 1 ? "طلب واحد" : n === 2 ? "طلبين" : n <= 10 ? `${n} طلبات` : `${n} طلب`;
  const GoalForm = () => <F c={c} action="/app/goal" class="goalf"><Field label={t("بكم بدك تبيع هالشهر؟", "How much do you want to sell this month?")}><input name="goal" inputmode="decimal" dir="ltr" value={d.set.goal ? amount(d.set.goal, s.currency).replace(/,/g, "") : ""} /></Field><button class="btn">{t("احفظ الهدف", "Save goal")}</button></F>;
  return c.html(<Panel c={c} title={`${hello}${lang === "ar" ? "،" : ","} ${first}`} on="home" actions={<><time class="day">{date}</time><a class="btn ghost" href={storeUrl(s.slug)} target="_blank" rel="noopener">{t("افتح متجري", "Open my shop")}</a></>}>
    {done < 4 && can(role, "settings") && <section class="setup"><h2>{t(`${done} من 4 خطوات وبتبلّش تبيع`, `${done} of 4 steps to your first sale`)}</h2><ol>{steps.map(([ok, h, a, b]) => <li class={ok ? "ok" : ""}><a href={h}><i aria-hidden="true"></i><span><strong>{a}{ok && <span class="sr"> {t("تمّت", "done")}</span>}</strong><small>{b}</small></span></a></li>)}</ol></section>}
    {d.slips.length > 0 && <section class="desk"><header><h2>{t("بتستنى تأكيدك", "Waiting for you")} <b>{d.n.fresh}</b></h2><a href="/app/orders/board">{t("كل الطلبات", "All orders")}</a></header><ul class="slips">{d.slips.map((o) => { const wa = whatsapp(o.phone, s.country, MESSAGE.new!(o, s.tenantName, cash(c, o.total), fullStoreUrl(s.slug, `/order/${o.token}`))); return <li><a class="to" href={`/app/orders/${o.id}`}><span class="serial">{o.number}</span><strong>{o.name}</strong><small>{o.city} · {fmtWhen(o.created_at, lang)}</small></a><div class="what"><Pics l={o.pics} /><small>{o.items}</small></div>{o.refused > 0 && <p class="bad">{t(`رفض ${o.refused} قبل. اتصل فيه أول.`, `Refused ${o.refused} before. Call first.`)}</p>}<b class="sum"><bdi>{cash(c, o.total)}</bdi></b><div class="acts"><F c={c} action={`/app/orders/${o.id}/to`}><input type="hidden" name="to" value="confirmed" /><input type="hidden" name="back" value="home" /><button class="btn">{t("أكّد", "Confirm")}</button></F><a class="ic" href={`tel:${o.phone}`} aria-label={t(`اتصل بـ ${o.name}`, `Call ${o.name}`)}>{icons.call}</a>{wa && <a class="ic" href={wa} target="_blank" rel="noopener" aria-label={t(`واتساب ${o.name}`, `WhatsApp ${o.name}`)}>{icons.chat}</a>}</div></li>; })}</ul></section>}
    {todo.length > 0 && <ul class="todo">{todo.map(([n, h, l]) => <li><a href={h}><b>{n}</b>{l}</a></li>)}</ul>}
    {!todo.length && !d.slips.length && done === 4 && <p class="calm">{t("ما في شي مستنّيك. اشرب قهوتك.", "Nothing is waiting for you. Have your coffee.")}</p>}
    {sells && d.n.orders > 0 && <div class="two">
      <section class="card sales"><div><h2>{t("مبيعات اليوم", "Sales today")}</h2><b class="amt"><bdi>{cash(c, now.total)}</bdi></b><p>{now.n ? <a href="/app/orders">{orders(now.n)}</a> : t("لسا ما إجا طلب", "No orders yet")}</p>
        <p class="wk">{t("آخر 7 أيام", "Last 7 days")} <b><bdi>{cash(c, week)}</bdi></b>{before > 0 && change !== 0 && <span class={change > 0 ? "good" : "bad"}>{change > 0 ? t(`أعلى ${change}%`, `up ${change}%`) : t(`أقل ${-change}%`, `down ${-change}%`)}</span>}</p></div>
        <ol class="bars tall" aria-label={t("مبيعات آخر 14 يوم", "Sales over the last 14 days")}>{d.days.map((x, i) => <li><i data-h={Math.round((x.total / max) * 100)}></i><span>{i === 13 ? t("اليوم", "Today") : Number(x.day.slice(8))}</span><em>{`${Number(x.day.slice(8))}/${Number(x.day.slice(5, 7))}: ${cash(c, x.total)}`}</em></li>)}</ol>
        {may.finance && (goal ? <div class="goal"><div><strong>{goal.missing ? t(`وصلت ${goal.done}% من هدف الشهر`, `${goal.done}% of this month's goal`) : t("وصلت هدف الشهر", "You reached this month's goal")}</strong><small>{goal.missing ? t(`باقي ${cash(c, goal.missing)}، يعني ${cash(c, goal.perDay)} كل يوم لآخر الشهر.`, `${cash(c, goal.missing)} to go, or ${cash(c, goal.perDay)} a day until the month ends.`) : t(`بعت بـ ${cash(c, d.n.month)}.`, `You sold ${cash(c, d.n.month)}.`)}</small></div><div class="meter line" aria-hidden="true"><i data-w={goal.done}></i><i class="pin" data-w={goal.should}></i></div><details><summary>{t("غيّر الهدف", "Change goal")}</summary><GoalForm /></details></div> : <details class="goal"><summary>{t("حط هدف لهالشهر", "Set a goal for this month")}</summary><GoalForm /></details>)}
      </section>
      {may.finance && whole > 0 ? <Where c={c} all={d.all} /> : null}</div>}
    <div class="two">
      <div class="pile">{d.ideas.length > 0 && <section class="card ideas"><header><h2>{t("شو بننصحك اليوم", "What we suggest today")}</h2><small>{t("محسوبة من أرقام متجرك", "Counted from your own numbers")}</small></header><ul>{d.ideas.map((i) => <Suggest c={c} i={i} />)}</ul></section>}
      {sells && d.best.length > 0 && <section class="card"><h2>{t("الأكثر مبيعًا، آخر 30 يوم", "Best sellers, last 30 days")}</h2><ol class="best">{d.best.map((p) => <li><a href={`/app/products/${p.id}`}><img src={imageUrl(p.image, "/app", 480)} alt="" loading="lazy" width="48" height="48" /><strong>{pick(lang, p, "name")}</strong><small>{t(`انباع ${p.qty}`, `${p.qty} sold`)}</small><b class="num"><bdi>{cash(c, p.total)}</bdi></b></a></li>)}</ol></section>}</div>
      {d.pl && d.pl.income > 0 && <section class="card"><header><h2>{d.pl.profit >= 0 ? t("ربحك الصافي هالشهر", "Your real profit this month") : t("إنت خسران هالشهر", "You are losing this month")}</h2><a href="/app/money">{t("التفاصيل", "Details")}</a></header><b class="amt"><bdi>{cash(c, d.pl.profit)}</bdi></b><Fall c={c} pl={d.pl} /></section>}</div></Panel>);
});
