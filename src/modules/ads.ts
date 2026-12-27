/** Tells the shop's own ad accounts which orders really happened. It is sent from the server: no outside script ever runs in a shop.
 *  Only buyers who came from an ad on that network are reported, and their phone goes as a fingerprint (SHA-256), never as a number.
 *  Built from the public descriptions of each company. It was never sent to a real ad account. */
import { createHash } from "node:crypto";
import { fullStoreUrl } from "../core/address.ts";
import { call } from "../core/net.ts";
import { decimals } from "../core/util.ts";
import { iam, withTenant, type Db, type Row } from "../db.ts";
import { liveLink, trouble } from "./links.ts";
import { Final, Skip, queue, sendWith } from "./outbox.ts";

export const NETS = ["meta", "tiktok", "snap"] as const;
export type Net = (typeof NETS)[number];
export interface From { source: string; medium: string; campaign: string; clicks: Record<string, string>; at: number }
const CLICKS: Record<string, Net | "google"> = { fbclid: "meta", ttclid: "tiktok", sccid: "snap", gclid: "google" };
const HOSTS: [RegExp, string][] = [[/(^|\.)instagram\.com$/, "instagram"], [/(^|\.)(facebook\.com|fb\.me)$/, "facebook"], [/(^|\.)tiktok\.com$/, "tiktok"], [/(^|\.)snapchat\.com$/, "snapchat"], [/(^|\.)google\.[a-z.]+$/, "google"], [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"], [/^(t\.co|x\.com|twitter\.com)$/, "x"], [/(^|\.)(whatsapp\.com|wa\.me)$/, "whatsapp"], [/(^|\.)(t\.me|telegram\.org)$/, "telegram"]];
const clean = (s: string | null, n = 80) => (s ?? "").replace(/[\u0000-\u001f<>"'\\]/g, "").trim().slice(0, n);
const ALIAS: Record<string, string> = { fb: "facebook", ig: "instagram", meta: "facebook", snap: "snapchat", tt: "tiktok", an: "facebook", msg: "facebook" };

/** Reads the address a visitor arrived with. Null when it says nothing, so the last known source stays. */
export function arrived(url: string, referer: string | undefined): From | null {
  const q = new URL(url).searchParams, clicks: Record<string, string> = {};
  for (const [k, v] of q) { const n = k.toLowerCase(); if (n in CLICKS && /^[\w.~-]{4,400}$/.test(v)) clicks[n] = v; }
  let source = clean(q.get("utm_source")).toLowerCase(); source = ALIAS[source] ?? source;
  if (!source) { const c = Object.keys(clicks)[0]; if (c) source = { meta: "facebook", tiktok: "tiktok", snap: "snapchat", google: "google" }[CLICKS[c]]; }
  if (!source && referer && URL.canParse(referer)) { const h = new URL(referer).hostname, mine = new URL(url).hostname; if (h !== mine) source = HOSTS.find(([r]) => r.test(h))?.[1] ?? (/^[a-z0-9.-]{3,60}$/.test(h) ? h.replace(/^www\./, "") : ""); }
  return source ? { source, medium: clean(q.get("utm_medium")), campaign: clean(q.get("utm_campaign")), clicks, at: Date.now() } : null;
}
/** The network an order came from, by its click or by the name in the address. */
export function netOf(o: { source: string }, clicks: Record<string, string>): Net | null {
  for (const [k, n] of Object.entries(CLICKS)) if (clicks[k] && n !== "google") return n;
  return ({ facebook: "meta", instagram: "meta", tiktok: "tiktok", snapchat: "snap" } as Record<string, Net>)[o.source] ?? null;
}
/** Writes the source on the order. The rest is kept apart only when an ad account is connected, and for 60 days at most. */
export async function noteSource(db: Db, order: string, f: From | null, seen: { ip: string; ua: string; url: string }) {
  if (!f) return;
  await db.run("update orders set source = $2, medium = $3, campaign = $4 where id = $1", [order, f.source, f.medium, f.campaign]);
  await db.run("delete from order_ads where created_at < now() - interval '60 days'");
  const net = netOf(f, f.clicks); if (!net || !(await liveLink(db, net))) return;
  await db.run("insert into order_ads(order_id, clicks, ip, ua, url) values ($1,$2,$3,$4,$5) on conflict do nothing", [order, JSON.stringify({ ...f.clicks, at: String(f.at) }), seen.ip.slice(0, 60), seen.ua.slice(0, 400), seen.url.slice(0, 300)]);
}
/** Called after every change of an order. */
export async function tellAds(tenant: string, order: string, status: string) {
  if (status !== "new" && status !== "delivered") return;
  const net = await withTenant(tenant, null, async (d) => { const r = await d.one("select o.source, a.clicks from orders o join order_ads a on a.order_id = o.id where o.id = $1", [order]), n = r && netOf(r as any, r.clicks); if (!n) return null; const l = await liveLink(d, n); return l && (l.settings.when === "delivered") === (status === "delivered") ? n : null; });
  if (net) await queue({ tenant, channel: "ads", kind: net, data: { order, at: Math.floor(Date.now() / 1000) }, once: `ads:${net}:${order}` });
}
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export interface Sale { id: string; at: number; phone: string; value: number; currency: string; items: { id: string; qty: number; price: number }[]; clicks: Record<string, string>; ip: string; ua: string; url: string }
/** The same sale in the words of each company. */
export function message(net: Net, pixel: string, key: string, s: Sale): { url: string; body: unknown; headers: Record<string, string> } {
  const num = s.phone.replace(/\D/g, ""), ids = s.items.map((i) => i.id), qty = s.items.reduce((n, i) => n + i.qty, 0);
  if (net === "meta") return { url: `https://graph.facebook.com/v23.0/${pixel}/events`, headers: { Authorization: `Bearer ${key}` }, body: { data: [{ event_name: "Purchase", event_time: s.at, event_id: s.id, event_source_url: s.url, action_source: "website",
    user_data: { ph: [hash(num)], ...(s.ip ? { client_ip_address: s.ip } : {}), ...(s.ua ? { client_user_agent: s.ua } : {}), ...(s.clicks.fbclid ? { fbc: `fb.1.${s.clicks.at || s.at * 1000}.${s.clicks.fbclid}` } : {}) }, custom_data: { currency: s.currency, value: s.value, content_type: "product", content_ids: ids, num_items: qty, order_id: s.id } }] } };
  if (net === "snap") return { url: `https://tr.snapchat.com/v3/${pixel}/events?access_token=${encodeURIComponent(key)}`, headers: {}, body: { data: [{ event_name: "PURCHASE", event_time: s.at, event_id: s.id, event_source_url: s.url, action_source: "WEB",
    user_data: { ph: [hash(num)], ...(s.ip ? { client_ip_address: s.ip } : {}), ...(s.ua ? { client_user_agent: s.ua } : {}), ...(s.clicks.sccid ? { sc_click_id: s.clicks.sccid } : {}) }, custom_data: { currency: s.currency, value: s.value, content_ids: ids, num_items: String(qty), order_id: s.id } }] } };
  return { url: "https://business-api.tiktok.com/open_api/v1.3/event/track/", headers: { "Access-Token": key }, body: { event_source: "web", event_source_id: pixel, data: [{ event: "CompletePayment", event_time: s.at, event_id: s.id,
    user: { phone: hash("+" + num), ...(s.ip ? { ip: s.ip } : {}), ...(s.ua ? { user_agent: s.ua } : {}), ...(s.clicks.ttclid ? { ttclid: s.clicks.ttclid } : {}) }, page: { url: s.url }, properties: { currency: s.currency, value: s.value, content_type: "product", contents: s.items.map((i) => ({ content_id: i.id, quantity: i.qty, price: i.price })) } }] } };
}
const good = (net: Net, a: { status: number; json: any }) => a.status === 200 && (net === "meta" ? a.json?.events_received > 0 : net === "tiktok" ? a.json?.code === 0 : a.json?.status === "VALID" || a.json?.status === "SUCCESS");
sendWith("ads", async (r) => {
  const net = r.kind as Net, t = await iam.one("select slug, currency from iam.tenants where id = $1", [r.tenant_id]);
  const v = await withTenant(r.tenant_id, null, async (d) => {
    const l = await liveLink(d, net); if (!l) throw new Skip("off");
    const o = await d.one("select o.id, o.phone, o.total, o.status, a.clicks, a.ip, a.ua, a.url from orders o join order_ads a on a.order_id = o.id where o.id = $1", [r.data.order]); if (!o || !o.phone) throw new Skip("gone");
    if (["cancelled", "refused", "returned"].includes(o.status)) throw new Skip("the order did not happen"); return { l, o: o as Row, items: await d.all("select v.sku, i.qty, i.price from order_items i join variants v on v.id = i.variant_id where order_id = $1", [o.id]) };
  });
  const unit = 10 ** decimals(t!.currency), m = message(net, v.l.settings.pixel, v.l.secret, { id: v.o.id, at: r.data.at, phone: v.o.phone, value: v.o.total / unit, currency: t!.currency, items: v.items.map((i) => ({ id: i.sku, qty: i.qty, price: i.price / unit })), clicks: v.o.clicks, ip: v.o.ip, ua: v.o.ua, url: v.o.url || fullStoreUrl(t!.slug, "/") });
  const a = await call(m.url, m.body, m.headers); if (good(net, a)) return;
  if (a.status === 429 || a.status >= 500 || a.status === 0) throw new Error(`${net} ${a.status}`);
  const why = String(a.json?.error?.message ?? a.json?.message ?? a.json?.reason ?? a.text).replaceAll(v.l.secret, "…").slice(0, 200);
  await withTenant(r.tenant_id, null, (d) => trouble(d, net, `${a.status} ${why}`)); throw new Final(`${a.status} ${why}`);
});
