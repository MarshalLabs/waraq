/** Everything that leaves the system: emails, WhatsApp messages, tax invoices and payment checks.
 *  A row waits here until it is really done. A failed try waits longer each time, and one row never runs twice at once. */
import nodemailer, { type Transporter } from "nodemailer";
import { config } from "../config.ts";
import { iam, type Row } from "../db.ts";

export type Channel = "email" | "whatsapp" | "einvoice" | "paycheck" | "ads";
export interface Item { tenant?: string | null; channel: Channel; kind: string; to?: string; subject?: string; body?: string; data?: unknown; once?: string; in?: number }
/** `once` names the event, so the same message is never queued twice. `in` is a delay in seconds. */
export const queue = (m: Item) => iam.run(
  "insert into iam.outbox(tenant_id, channel, kind, recipient, subject, body, data, once, next_at) values ($1,$2,$3,$4,$5,$6,$7,$8, now() + make_interval(secs => $9)) on conflict (once) do nothing",
  [m.tenant ?? null, m.channel, m.kind, m.to ?? "", m.subject ?? "", m.body ?? "", JSON.stringify(m.data ?? {}), m.once ?? null, m.in ?? 0]);

/** The other side said no and will say no again: do not repeat. */
export class Final extends Error {}
/** Nothing to do any more, for example the shop turned the service off. */
export class Skip extends Error {}
type Sender = (r: Row) => Promise<void>;
const senders = new Map<Channel, Sender>();
export const sendWith = (c: Channel, f: Sender) => { senders.set(c, f); };

const WAIT = [60, 300, 1800, 7200, 21600, 43200]; // about a day in total
/** Sends what is due. Safe to run on several servers: each takes different rows. */
export async function work(max = 20, only?: string): Promise<number> {
  // The row is moved forward before the try. If the server dies in the middle, it is simply tried again later.
  const due = await iam.all(`update iam.outbox set tries = tries + 1, next_at = now() + interval '5 minutes' where id in
    (select id from iam.outbox where state = 'waiting' and next_at <= now() and ($2::uuid is null or tenant_id = $2) order by next_at limit $1 for update skip locked) returning *`, [max, only ?? null]);
  for (const r of due) {
    try { await senders.get(r.channel)!(r); await end(r.id, "sent", ""); }
    catch (e: any) {
      if (e instanceof Skip) await end(r.id, "skipped", e.message);
      else if (e instanceof Final || r.tries > WAIT.length) await end(r.id, "failed", e.message);
      else await iam.run("update iam.outbox set error = $2, next_at = now() + make_interval(secs => $3) where id = $1", [r.id, String(e.message).slice(0, 300), WAIT[r.tries - 1]]);
    }
  }
  return due.length;
}
// Links in emails open accounts, so the text is wiped once it has been sent.
const end = (id: number, state: string, error: string) => iam.run("update iam.outbox set state = $2, error = $3, sent_at = case when $2 = 'sent' then now() end, body = case when channel = 'email' then '' else body end where id = $1", [id, state, error.slice(0, 300)]);

// ── email ──
let mail: Transporter | null = null;
export const mailReady = () => !!config.smtp || !config.prod;
sendWith("email", async (r) => {
  if (!config.smtp) { if (config.prod) throw new Error("SMTP_URL is not set"); if (process.env.NODE_ENV !== "test") console.log(`[email, not sent on this machine] to ${r.recipient}: ${r.subject}\n${r.body}`); return; }
  mail ??= nodemailer.createTransport(config.smtp, { from: config.mailFrom, disableFileAccess: true, disableUrlAccess: true });
  try { await mail.sendMail({ to: { name: "", address: r.recipient }, subject: r.subject, text: r.body, html: page(r.subject, r.body), messageId: `<${r.id}.${new Date(r.created_at).getTime()}@${new URL(config.origin).hostname}>` }); }
  catch (e: any) { if (e.responseCode >= 500 && e.responseCode < 600 && e.command === "RCPT TO") throw new Final(e.message); throw e; }
});
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** One simple letter for every email. A line that is only a link becomes a button. */
export function page(title: string, body: string) {
  const ar = /[\u0600-\u06ff]/.test(title), lines = body.split("\n").filter(Boolean).map((l) => /^https?:\/\/\S+$/.test(l)
    ? `<p style="margin:24px 0"><a href="${esc(l)}" style="background:#1f3090;color:#fff;text-decoration:none;padding:14px 22px;border-radius:4px;font-weight:bold;display:inline-block">${ar ? "افتح" : "Open"}</a></p><p style="font-size:12px;color:#5b6480;word-break:break-all" dir="ltr">${esc(l)}</p>`
    : `<p style="margin:0 0 14px">${esc(l)}</p>`).join("");
  return `<!doctype html><html dir="${ar ? "rtl" : "ltr"}" lang="${ar ? "ar" : "en"}"><body style="margin:0;background:#eef1f8;padding:24px 12px;font:16px/1.7 Tahoma,Arial,sans-serif;color:#16204d"><div style="max-width:520px;margin:auto;background:#fff;padding:28px;border-top:6px solid #fbe88f"><h1 style="font-size:20px;margin:0 0 16px">${esc(title)}</h1>${lines}</div></body></html>`;
}
