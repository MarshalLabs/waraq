/** Automatic WhatsApp messages through Meta's Cloud API, from the shop's own number.
 *  Meta only lets a shop start a chat with a template it approved, so the shop adds these texts once in Meta's page. */
import { call } from "../core/net.ts";
import { withTenant, type Row } from "../db.ts";
import { fullStoreUrl } from "../core/address.ts";
import { liveLink, trouble } from "./links.ts";
import { Final, Skip, queue, sendWith } from "./outbox.ts";

export const TEXTS = {
  new: { name: "order_received", ar: "مرحبا {{1}}، وصلنا طلبك رقم {{2}} بقيمة {{3}}. رح نتواصل معك للتأكيد. تابعه من هون: {{4}}" },
  confirmed: { name: "order_confirmed", ar: "مرحبا {{1}}، أكّدنا طلبك رقم {{2}} بقيمة {{3}} وعم نجهّزه. تابعه من هون: {{4}}" },
  shipped: { name: "order_shipped", ar: "مرحبا {{1}}، طلبك رقم {{2}} صار مع التوصيل. المبلغ {{3}}. تابعه من هون: {{4}}" },
  delivered: { name: "order_delivered", ar: "مرحبا {{1}}، شكرًا إلك. وصلك طلبك رقم {{2}} بقيمة {{3}}. إذا في أي ملاحظة احكيلنا: {{4}}" },
} as const;
export type Step = keyof typeof TEXTS;
export const isStep = (s: string): s is Step => s in TEXTS;

/** Queued after the order is saved. One message per order and step, whatever happens. */
export async function tellBuyer(tenant: string, order: string, step: string) {
  if (!isStep(step)) return;
  const on = await withTenant(tenant, null, async (d) => { const l = await liveLink(d, "whatsapp"); return !!l && l.settings["on_" + step] === "1" && !!(await d.one("select 1 from orders where id = $1 and phone <> '' and channel <> 'pos'", [order])); });
  if (on) await queue({ tenant, channel: "whatsapp", kind: step, data: { order }, once: `wa:${order}:${step}` });
}
sendWith("whatsapp", async (r: Row) => {
  const step = r.kind as Step, m = await withTenant(r.tenant_id, null, async (d) => {
    const l = await liveLink(d, "whatsapp"), o = await d.one("select number, token, name, phone, total, status, payment, paid_at from orders where id = $1", [r.data.order]);
    return { l, o };
  });
  if (!m.l) throw new Skip("WhatsApp is off"); if (!m.o?.phone) throw new Skip("no phone");
  if (m.o.status !== step) throw new Skip("the order moved on"); // never tell a buyer something that is no longer true
  const t = await import("../db.ts").then((x) => x.iam.one("select slug, currency from iam.tenants where id = $1", [r.tenant_id])), { money } = await import("../core/util.ts");
  const text = [m.o.name || "زبوننا", String(m.o.number), money(m.o.total, t!.currency, "ar"), fullStoreUrl(t!.slug, `/order/${m.o.token}`)].map((s) => ({ type: "text", text: s.replace(/\s+/g, " ").slice(0, 200) }));
  await say(m.l.settings.number, m.l.secret, m.o.phone, m.l.settings["name_" + step] || TEXTS[step].name, m.l.settings.lang || "ar", text)
    .catch(async (e) => { if (e instanceof Final) await withTenant(r.tenant_id, null, (d) => trouble(d, "whatsapp", e.message)); throw e; });
});
async function say(number: string, key: string, to: string, name: string, lang: string, parameters: unknown[]) {
  const r = await call(`https://graph.facebook.com/v23.0/${encodeURIComponent(number)}/messages`, { messaging_product: "whatsapp", recipient_type: "individual", to: to.replace("+", ""), type: "template", template: { name, language: { code: lang }, components: [{ type: "body", parameters }] } }, { Authorization: `Bearer ${key}` });
  if (r.status === 200 && r.json?.messages?.[0]?.id) return;
  const why = `${r.status} ${r.json?.error?.message ?? ""}`.trim();
  if (r.status === 429 || r.status >= 500) throw new Error(why); // busy: try again later
  throw new Final(why);
}
