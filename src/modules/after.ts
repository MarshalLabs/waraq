/** What follows once an order is saved: a message to the buyer, an email to the owner, a tax invoice. Nothing here can undo or slow the order itself. */
import { config } from "../config.ts";
import { money } from "../core/util.ts";
import { iam, withTenant } from "../db.ts";
import { tellAds } from "./ads.ts";
import { fileInvoice } from "./jofotara.ts";
import { queue } from "./outbox.ts";
import { tellBuyer } from "./whatsapp.ts";

export async function after(tenant: string, order: string, status: string) {
  try {
    await tellBuyer(tenant, order, status); await fileInvoice(tenant, order, status); await tellAds(tenant, order, status);
    if (status === "new" && config.smtp) await tellOwner(tenant, order);
  } catch (e: any) { console.error(JSON.stringify({ at: new Date().toISOString(), error: `after order: ${e.message}` })); }
}
async function tellOwner(tenant: string, order: string) {
  const o = await withTenant(tenant, null, async (d) => (await d.one("select mail_orders from settings"))!.mail_orders ? d.one("select number, name, city, total, payment, (select string_agg(i.name || ' × ' || i.qty, '، ') from order_items i where i.order_id = o.id) items from orders o where id = $1", [order]) : null); if (!o) return;
  const w = await iam.one("select u.email, t.name, t.currency from iam.memberships m join iam.users u on u.id = m.user_id join iam.tenants t on t.id = m.tenant_id where m.tenant_id = $1 and m.role = 'owner' and u.email_verified_at is not null", [tenant]); if (!w) return;
  // The buyer's phone and address stay in the panel. An email can be forwarded or read on another screen.
  await queue({ tenant, channel: "email", kind: "order", to: w.email, once: `mail:${order}`, subject: `طلب جديد رقم ${o.number} بقيمة ${money(o.total, w.currency, "ar")}`, body: `${o.name}، ${o.city}\n${o.items}\n${config.origin}/app/orders/${order}` });
}
/** Reminds the owner before the plan ends. Nothing renews by itself, so silence would close a shop. */
export async function remindPlans() {
  const l = await iam.all(`select t.id, t.name, u.email, coalesce(t.paid_until, t.trial_ends_at) as until, t.paid_until is null as trial from iam.tenants t join iam.memberships m on m.tenant_id = t.id and m.role = 'owner' join iam.users u on u.id = m.user_id
    where t.status = 'active' and u.email_verified_at is not null and coalesce(t.paid_until, t.trial_ends_at) between now() - interval '1 day' and now() + interval '3 days'`);
  for (const t of l) {
    const over = t.until < new Date(), day = new Date(t.until).toLocaleDateString("ar-JO-u-nu-latn", { timeZone: "Asia/Amman", day: "numeric", month: "long" });
    await queue({ tenant: t.id, channel: "email", kind: "plan", to: t.email, once: `plan:${t.id}:${over ? "end" : "soon"}:${new Date(t.until).toISOString().slice(0, 10)}`, subject: over ? `انتهت مدة ${t.name}` : `${t.trial ? "التجربة" : "الاشتراك"} بينتهي ${day}`,
      body: over ? `متجرك بيضل مفتوح 7 أيام كمان عشان ما تخسر طلبات. بياناتك محفوظة، وبتقدر تنزّلها بأي وقت.\n${config.origin}/app/plan` : `ما في شي بينسحب منك لحاله. إذا بدك تكمّل، اختار الخطة من هون.\n${config.origin}/app/plan` });
  }
}
