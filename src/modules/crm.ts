import { UserError } from "../core/util.ts";
import type { Db } from "../db.ts";
/** One row per person with everything the shop needs to know, counted from the real orders. */
export const PEOPLE = `
  select k.*, count(o.id) filter (where o.status not in ('cancelled'))::int orders, count(o.id) filter (where o.status = 'delivered')::int got, count(o.id) filter (where o.status = 'refused')::int refused,
         coalesce(sum(o.total - o.returned) filter (where o.status = 'delivered'),0)::bigint spent, max(o.created_at) last_at
    from customers k left join orders o on o.tenant_id = k.tenant_id and o.customer_id = k.id`;
export const SEGMENTS: Record<string, { name: [string, string]; having: string; tip: [string, string] }> = {
  fresh: { name: ["جدد", "New"], having: "count(o.id) filter (where o.status not in ('cancelled')) = 1 and max(o.created_at) > now() - interval '30 days'", tip: ["اشترى مرة وحدة هالشهر. رسالة شكر بتخليه يرجع.", "Bought once this month. A thank-you brings them back."] },
  loyal: { name: ["أوفياء", "Loyal"], having: "count(o.id) filter (where o.status = 'delivered') >= 3", tip: ["استلم 3 طلبات أو أكثر. جرّب معهم الجديد أولًا.", "Accepted 3 orders or more. Show them new things first."] },
  sleepy: { name: ["غابوا", "Gone quiet"], having: "count(o.id) filter (where o.status = 'delivered') >= 1 and max(o.created_at) < now() - interval '60 days'", tip: ["ما طلب من شهرين. كود خصم صغير بيرجّعه.", "No order for two months. A small code can bring them back."] },
  risky: { name: ["بيرفضوا الاستلام", "Refuse deliveries"], having: "count(o.id) filter (where o.status = 'refused') >= 1", tip: ["اتصل قبل ما تشحن، أو اطلب تحويل.", "Call before you ship, or ask for a transfer."] },
};
/** Removes who the person is but keeps the accounts correct, as tax records must stay. */
export async function forget(db: Db, id: string) {
  if (await db.one("select 1 from orders where customer_id = $1 and status in ('new','confirmed','shipped')", [id])) throw new UserError("عنده طلب شغّال. خلّص الطلب أو ألغِه أولًا.", "This person has an open order. Finish or cancel it first.", 409);
  const fake = "+99" + String(Math.floor(1e10 + Math.random() * 8.9e10));
  await db.run("update orders set name = 'زبون محذوف', phone = '', address = '', city = '', note = '' where customer_id = $1", [id]);
  await db.run("update quotes set name = 'زبون محذوف', phone = '', address = '', note = '', state = case when state = 'open' then 'declined' else state end where customer_id = $1", [id]);
  const phone = (await db.one("select phone from customers where id = $1", [id]))?.phone ?? "";
  await db.run("update reviews set name = 'زبون' where order_id in (select id from orders where customer_id = $1)", [id]); await db.run("delete from order_ads where order_id in (select id from orders where customer_id = $1)", [id]);
  if (phone) { await db.run("delete from baskets where phone = $1", [phone]); await db.run("delete from waiters where phone = $1", [phone]); }
  await db.run("delete from activities where customer_id = $1", [id]); await db.run("delete from tasks where customer_id = $1", [id]); await db.run("delete from deals where customer_id = $1", [id]);
  return db.run("update customers set name = 'زبون محذوف', phone = $2, email = '', city = '', address = '', tags = '{}', marketing_ok = false where id = $1", [id, fake]);
}
