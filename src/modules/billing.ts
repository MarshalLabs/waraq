/** Answering plan requests. The owner of Kolshi checks the transfer at the bank, then says yes or no here. */
import { iam, iamTx, type Row } from "../db.ts";
import { PLANS, plan } from "./plans.ts";
import { queue } from "./outbox.ts";
import { config } from "../config.ts";

export const waiting = () => iam.all(`select r.id, r.kind, r.plan, r.months, r.amount, r.note, r.created_at, t.name, t.slug, u.email from iam.plan_requests r join iam.tenants t on t.id = r.tenant_id
  left join lateral (select u.email from iam.memberships m join iam.users u on u.id = m.user_id where m.tenant_id = t.id and m.role = 'owner' limit 1) u on true where r.state = 'waiting' order by r.created_at`);

/** The new last day. Days already paid are never lost: on a new plan they are changed to days of the same value. */
export function newEnd(t: { plan: string; paid_until: Date | null; trial_ends_at: Date }, next: string, months: number, now = Date.now()): Date {
  const end = (t.paid_until ?? t.trial_ends_at).getTime(), left = Math.max(0, end - now), old = PLANS.find((p) => p.id === t.plan);
  const kept = t.paid_until && old && old.id !== next ? left * old.price / plan(next).price : left, d = new Date(now + kept), day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months); if (d.getUTCDate() !== day) d.setUTCDate(0); // 31 January + 1 month is the last day of February
  return d;
}
export async function answer(id: string, yes: boolean): Promise<Row | null> {
  const r = await iamTx<Row | null>(async (db) => {
    const q = await db.one("select * from iam.plan_requests where id = $1 and state = 'waiting' for update", [id]); if (!q) return null;
    const t = (await db.one("select * from iam.tenants where id = $1 for update", [q.tenant_id]))!;
    await db.run("update iam.plan_requests set state = $2 where id = $1", [id, yes ? "accepted" : "refused"]);
    if (yes && q.kind === "pay") await db.run("update iam.tenants set plan = $2, paid_until = $3 where id = $1", [t.id, q.plan, newEnd(t as any, q.plan, q.months)]);
    if (yes && q.kind === "refund") await db.run("update iam.tenants set paid_until = now() where id = $1", [t.id]);
    await db.run("insert into iam.security_events(kind, tenant_id, detail) values ('plan_answered', $1, $2)", [t.id, `${q.kind} ${q.plan} ${yes ? "accepted" : "refused"}`]);
    return { ...q, shop: t.name, until: (await db.one("select paid_until from iam.tenants where id = $1", [t.id]))!.paid_until };
  });
  if (!r) return null;
  const to = await iam.one("select u.email from iam.memberships m join iam.users u on u.id = m.user_id where m.tenant_id = $1 and m.role = 'owner' limit 1", [r.tenant_id]);
  if (to) await queue({ tenant: r.tenant_id, channel: "email", kind: "plan", to: to.email, once: `plan-answer:${id}`,
    subject: r.kind === "refund" ? (yes ? "رجّعنالك المبلغ" : "بخصوص طلب الاسترجاع") : yes ? `اشتراك ${r.shop} شغّال` : "ما لقينا التحويل",
    body: `${r.kind === "refund" ? (yes ? "المبلغ راجع على نفس الحساب اللي حوّلت منه." : "رد على هذا البريد عشان نحكي فيه.") : yes ? `خطتك «${plan(r.plan).name[0]}» مدفوعة. بتقدر تشوف التاريخ من صفحة الاشتراك.` : "تأكّد من رقم التحويل واطلب الخطة مرة ثانية من صفحة الاشتراك."}\n${config.origin}/app/plan` });
  return r;
}
