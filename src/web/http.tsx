import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { getConnInfo } from "@hono/node-server/conninfo";
import { config } from "../config.ts";
import { csrfFor, same } from "../core/crypto.ts";
import { loadSession, type Session } from "../core/auth.ts";
import { can, type Permission } from "../core/permissions.ts";
import { UserError, money, parsePhone, type Form } from "../core/util.ts";
import { withTenant, type Db } from "../db.ts";
import type { Child } from "hono/jsx";

export type Lang = "ar" | "en";
export type T = (ar: string, en: string) => string;
export type Env = { Variables: { session: Session; lang: Lang; t: T; nonce: string; store: any; base: string; settings: any; preview: boolean } };
export type C = Context<Env>;

const COOKIE = config.prod ? "__Host-waraq" : "waraq";
export const cookieOpts = { httpOnly: true, secure: config.prod, sameSite: "Lax", path: "/" } as const;
export const setSession = (c: C, t: string) => setCookie(c, COOKIE, t, { ...cookieOpts, maxAge: 7 * 86400 });
export const clearSession = (c: C) => deleteCookie(c, COOKIE, { path: "/", secure: config.prod });
export const sessionToken = (c: C) => getCookie(c, COOKIE);

export function ip(c: C): string {
  if (config.trustProxy) {
    const last = c.req.header("x-forwarded-for")?.split(",").at(-1)?.trim(); // the last hop is ours; earlier ones can be faked
    if (last && /^[0-9a-f.:]+$/i.test(last)) return last;
  }
  try { return getConnInfo(c).remote.address ?? "0.0.0.0"; } catch { return "127.0.0.1"; }
}
export const meta = (c: C) => ({ ip: ip(c), ua: c.req.header("user-agent") ?? "" });

export const language: MiddlewareHandler<Env> = async (c, next) => {
  const q = c.req.query("lang"), saved = getCookie(c, "lang");
  if (q === "ar" || q === "en") setCookie(c, "lang", q, { ...cookieOpts, maxAge: 31536000 });
  const lang: Lang = q === "en" || (q !== "ar" && saved === "en") ? "en" : "ar";
  c.set("lang", lang); c.set("t", (ar, en) => (lang === "ar" ? ar : en));
  await next();
};

/** Browsers always send Origin (or Sec-Fetch-Site) with a POST. A different site is refused before anything runs. */
export const sameOrigin: MiddlewareHandler<Env> = async (c, next) => {
  if (c.req.method !== "GET" && c.req.method !== "HEAD") {
    const o = c.req.header("origin"), site = c.req.header("sec-fetch-site");
    const okOrigin = o ? URL.canParse(o) && new URL(o).host === c.req.header("host") : site === "same-origin";
    if (!okOrigin) throw new UserError("الطلب مرفوض لأنه جاي من موقع ثاني.", "Refused: this request came from another site.", 403);
  }
  await next();
};

export const signedIn: MiddlewareHandler<Env> = async (c, next) => {
  const tok = sessionToken(c), s = tok ? await loadSession(tok) : null;
  if (!s) return c.redirect("/login");
  if (s.mfaPending) return c.redirect("/mfa");
  if (!s.tenantId || !s.role) { clearSession(c); return c.redirect("/login"); }
  c.set("session", s);
  c.header("Cache-Control", "no-store");
  if (c.req.method !== "GET" && c.req.method !== "HEAD") {
    const sent = c.req.header("x-csrf") ?? String((await c.req.parseBody())._csrf ?? "");
    if (!same(sent, csrfFor(s.token))) throw new UserError("انتهت صلاحية الصفحة. حدّثها وجرّب مرة ثانية.", "This page expired. Refresh it and try again.", 403);
  }
  await next();
};
export const need = (p: Permission): MiddlewareHandler<Env> => async (c, next) => {
  if (!can(c.get("session").role!, p)) throw new UserError("هذا القسم مش ضمن صلاحياتك. اطلبها من المالك.", "Your role can't open this. Ask the owner.", 403);
  await next();
};

export async function form(c: C): Promise<Form> {
  const b = await c.req.parseBody({ all: true }), out: Form = {};
  for (const [k, v] of Object.entries(b)) if (typeof v === "string") out[k] = v.replace(/\0/g, ""); else if (Array.isArray(v)) out[k] = v.filter((x) => typeof x === "string").join(",");
  return out;
}
export const wantsJson = (c: C) => c.req.header("x-fetch") === "1";
/** Ends a form: the script follows the address, a browser without script is redirected. */
export function done(c: C, to: string, msg?: string) {
  if (msg) setCookie(c, "flash", encodeURIComponent(msg), { ...cookieOpts, maxAge: 20 });
  return wantsJson(c) ? c.json({ to }) : c.redirect(to, 303);
}
export function flash(c: C): string {
  const f = getCookie(c, "flash"); if (!f) return "";
  deleteCookie(c, "flash", { path: "/" });
  try { return decodeURIComponent(f); } catch { return ""; }
}
export const db = <R,>(c: C, fn: (db: Db) => Promise<R>) => { const s = c.get("session"); return withTenant(s.tenantId!, s.userId, fn); };
export const cash = (c: C, v: number, full = false) => money(v, c.get("session").currency, c.get("lang"), full);

export const pick = (lang: Lang, row: any, field: string): string => (lang === "en" && row[field + "_en"]) || row[field + "_ar"] || "";
/** Owners write options once, in Arabic. An English visitor gets the usual words in English and everything else as it was written. */
const WORDS: [RegExp, string][] = ([["عيّ?نة", "Sample"], ["مل", "ml"], ["لتر", "L"], ["غم|غرام", "g"], ["كغم?|كيلو", "kg"], ["سم", "cm"], ["المقاس|مقاس", "Size"], ["الحجم|حجم", "Size"], ["اللون|لون", "Color"], ["الطحنة|طحنة", "Grind"], ["حب", "Whole beans"], ["غلّ?اية", "Pot"], ["فلتر", "Filter"], ["إسبريسو", "Espresso"],
  ["أسود", "Black"], ["أبيض", "White"], ["أحمر", "Red"], ["أزرق", "Blue"], ["أخضر", "Green"], ["أصفر", "Yellow"], ["رمادي", "Grey"], ["بيج", "Beige"], ["بني|بنّي", "Brown"], ["زهري", "Pink"], ["ذهبي", "Gold"], ["فضي", "Silver"], ["صغير", "Small"], ["وسط", "Medium"], ["كبير", "Large"]] as const)
  .map(([a, e]) => [new RegExp(`(?<![\\p{L}\\p{M}])(?:${a})(?![\\p{L}\\p{M}])`, "gu"), e]);
export const word = (lang: Lang, s: string | null | undefined): string => lang === "en" ? WORDS.reduce((v, [a, e]) => v.replace(a, e), s ?? "") : s ?? "";
/** An uploaded picture, or one that ships with a sample shop. Anything else gets the neutral placeholder. */
export function imageUrl(ref: string | null | undefined, base: string, w = 0): string {
  const small = w > 0 && w <= 480;
  if (ref && /^[0-9a-f-]{36}$/.test(ref)) return `${base}/media/${ref}${small ? "?s=1" : ""}`;
  const m = /^demo:([a-z]+\/[a-z0-9-]+)$/.exec(ref ?? "");
  return m ? `/assets/demo/${m[1]}${small ? "-s" : ""}.webp` : "/assets/empty.svg";
}
/** Opens WhatsApp with the message ready. The person still presses send. Empty when the number can't have WhatsApp. */
export function whatsapp(phone: string, country: string, text: string): string {
  try { const p = parsePhone(phone, country); return /^\+962[2356]/.test(p) ? "" : `https://wa.me/${p.slice(1)}?text=${encodeURIComponent(text)}`; } catch { return ""; }
}
export function Html(p: { lang: Lang; title: string; css: string[]; js?: string[]; style?: string; nonce?: string; bar?: string; body?: string; attrs?: Record<string, string>; head?: Child; children?: Child }) {
  return (<>{hon("<!DOCTYPE html>")}<html lang={p.lang} dir={p.lang === "ar" ? "rtl" : "ltr"}>
    <head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" /><title>{p.title}</title>
      {p.css.map((h) => <link rel="stylesheet" href={h} />)}<link rel="icon" href="/assets/icon.svg" />{p.bar && <meta name="theme-color" content={p.bar} />}{p.head}
      {p.style && <style nonce={p.nonce}>{hon(p.style)}</style>}{p.js?.map((j) => <script src={j} type="module"></script>)}</head>
    <body class={p.body} {...p.attrs}>{p.children}</body></html></>);
}
import { raw } from "hono/html";
const hon = raw; // only for the fixed doctype line above, and for style rules made of checked numbers and colours (see vars in themes/kit.tsx)
export const fmtDate = (d: Date | string, lang: Lang, time = false) =>
  new Date(d).toLocaleString(lang === "ar" ? "ar-JO-u-nu-latn" : "en-GB", { timeZone: "Asia/Amman", day: "numeric", month: "short", year: "numeric", ...(time ? { hour: "numeric", minute: "2-digit" } : {}) });

/** A time people say out loud: today 2:53, yesterday, or the date. */
export function fmtWhen(d: Date | string, lang: Lang): string {
  const x = new Date(d), key = (v: Date) => v.toLocaleDateString("en-CA", { timeZone: "Asia/Amman" }), loc = lang === "ar" ? "ar-JO-u-nu-latn" : "en-GB", ago = Math.round((Date.parse(key(new Date())) - Date.parse(key(x))) / 864e5);
  if (ago === 0) return x.toLocaleTimeString(loc, { timeZone: "Asia/Amman", hour: "numeric", minute: "2-digit" });
  if (ago === 1) return lang === "ar" ? "أمس" : "Yesterday";
  if (ago > 1 && ago < 7) return lang === "ar" ? (ago === 2 ? "قبل يومين" : `قبل ${ago} أيام`) : `${ago} days ago`;
  return x.toLocaleDateString(loc, { timeZone: "Asia/Amman", day: "numeric", month: "short", ...(key(x).slice(0, 4) === key(new Date()).slice(0, 4) ? {} : { year: "numeric" }) });
}
