/** Everything a shop owns, as spreadsheets that open in Excel, and the final erasing of a closed shop. */
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { config } from "../config.ts";
import { KEEP_DAYS } from "../core/auth.ts";
import { decimals } from "../core/util.ts";
import { iam, withTenant, type Db, type Row } from "../db.ts";
import { KEEP_BASKET } from "./reach.ts";

/** Text that starts like a formula is disarmed, so a buyer's name can't run something on the owner's computer. */
export const cell = (v: unknown) => { let s = v === null || v === undefined ? "" : v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : String(v); if (typeof v === "string" && /^[=+\-@\t\r]/.test(s) && !/^\+\d{8,15}$/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
const sheet = (rows: Row[], cols: string[]) => "\uFEFF" + [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n") + "\r\n";
export async function takeout(db: Db, currency: string): Promise<{ name: string; body: string }[]> {
  const d = 10 ** decimals(currency), m = (sql: string) => sql.replace(/\$(\w+(?:\.\w+)?)/g, (_, c) => `round(${c}::numeric / ${d}, ${decimals(currency)})::text as ${c.split(".").at(-1)}`);
  const get = async (name: string, sql: string) => { const l = await db.all(m(sql)); return { name: `${name}.csv`, body: sheet(l, l.length ? Object.keys(l[0]) : ["empty"]) }; };
  return [
    await get("products", "select p.name_ar, p.name_en, c.name_ar category, p.status, v.title as option, v.sku, v.barcode, $v.price, $v.compare_at, coalesce(sum(s.on_hand),0)::int in_stock, round(coalesce(sum(s.value),0)::numeric / " + d + ", 3)::text stock_cost, p.body_ar, p.body_en from products p join variants v on v.product_id = p.id left join categories c on c.id = p.category_id left join stock_levels s on s.variant_id = v.id group by p.tenant_id, p.id, v.tenant_id, v.id, c.tenant_id, c.id order by p.name_ar, v.sort"),
    await get("orders", "select number, created_at, status, channel, payment, name, phone, city, address, note, $subtotal, $discount, $shipping, $tax, $total, discount_code, paid_at, invoice_no, invoiced_at from orders order by number"),
    await get("order-lines", "select o.number as order_number, i.name, i.sku, i.qty, $i.price, $i.total, $i.cost from order_items i join orders o on o.id = i.order_id order by o.number"),
    await get("customers", "select name, phone, city, address, source, marketing_ok, blocked, created_at from customers order by created_at"),
    await get("stock-moves", "select m.at, p.name_ar, v.title as option, v.sku, l.name as location, m.qty, $m.value, m.reason, m.ref from stock_moves m join variants v on v.id = m.variant_id join products p on p.id = v.product_id join locations l on l.id = m.location_id order by m.at"),
    await get("purchases", "select to_jsonb(p) - 'tenant_id' as purchase from purchases p"), await get("suppliers", "select to_jsonb(s) - 'tenant_id' as supplier from suppliers s"),
    await get("accounts", "select j.id entry, j.day, j.memo, l.account, $l.debit, $l.credit from journal j join journal_lines l on l.entry_id = j.id order by j.id"),
    await get("quotes", "select number, name, phone, state, $total, good_until, items from quotes order by number"),
    await get("reviews", "select p.name_ar product, o.number as order_number, r.stars, r.body, r.name, r.state, r.reply, r.created_at from reviews r join products p on p.id = r.product_id join orders o on o.id = r.order_id order by r.created_at"),
    await get("offers", "select name_ar, kind, buy, give, $min_spend, reward, value, starts_on, ends_on, active from offers order by created_at"),
    await get("credit-notes", "select n.number, o.number as order_number, n.items, $n.goods, $n.tax, $n.total, n.restocked, n.created_at from credit_notes n join orders o on o.id = n.order_id order by n.number"),
    await get("baskets", "select phone, name, $total, created_at, order_id is not null as ordered from baskets order by created_at"), await get("waiting", "select w.phone, p.name_ar product, v.title as option, w.created_at, w.told_at from waiters w join variants v on v.id = w.variant_id join products p on p.id = v.product_id order by w.created_at"),
    await get("couriers", "select name, phone, track, active from couriers order by name"), await get("staff", "select name, job, phone, $salary, started, active from staff order by name"), await get("payslips", "select s.name, p.month, $p.base, $p.extra, $p.cut, $p.advance, $p.net, p.created_at from payslips p join staff s on s.id = p.staff_id order by p.created_at"),
    await get("activity", "select at, action, target, detail from audit_log order by id"),
  ];
}
/** Erases shops that were closed long enough ago: rows, pictures, and people who belong to no other shop. */
export async function eraseClosed(): Promise<number> {
  const l = await iam.all("select id from iam.tenants where status = 'closed' and closed_at < now() - make_interval(days => $1)", [KEEP_DAYS]);
  for (const t of l) {
    const people = await iam.all("select user_id from iam.memberships where tenant_id = $1", [t.id]);
    await iam.run("delete from iam.tenants where id = $1", [t.id]);
    await iam.run("delete from iam.users u where id = any($1::uuid[]) and not exists (select 1 from iam.memberships m where m.user_id = u.id)", [people.map((p) => p.user_id)]);
    await rm(join(config.dataDir, "media", t.id), { recursive: true, force: true });
  }
  return l.length;
}
/** Baskets nobody came back for leave after 30 days, also in a shop that gets no visitors. */
export async function dropOldBaskets() { for (const t of await iam.all("select id from iam.tenants where status <> 'closed'")) await withTenant(t.id, null, (d) => d.run("delete from baskets where order_id is null and updated_at < now() - make_interval(days => $1)", [KEEP_BASKET])); }
