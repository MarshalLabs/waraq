import { randomBytes } from "node:crypto";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { config } from "./config.ts";
import { UserError } from "./core/util.ts";
import { rawAppPool } from "./db.ts";
import { assets, asset, fontHref } from "./web/assets.ts";
import { Html, language, sameOrigin, signedIn, wantsJson, type C, type Env } from "./web/http.tsx";
import { pub } from "./web/public.tsx";
import { store } from "./web/store/routes.tsx";
import { sell } from "./web/admin/sell.tsx";
import { goods } from "./web/admin/goods.tsx";
import { people } from "./web/admin/people.tsx";
import { shop } from "./web/admin/shop.tsx";
import { studio } from "./web/admin/studio.tsx";
import { ask } from "./web/admin/ask.tsx";
import { home } from "./web/admin/home.tsx";
import { grow } from "./web/admin/grow.tsx";
import { office } from "./web/admin/office.tsx";
import { shopAt } from "./modules/domains.ts";
import { iam } from "./db.ts";

/** my-shop.example-shops.com/x → /s/my-shop/x. A shop's host can only ever reach that shop, never the panel. */
function getPath(req: Request): string {
  const u = new URL(req.url); if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, "") || "/";
  const host = (req.headers.get("host") ?? u.host).split(":")[0].toLowerCase();
  if (config.storeDomain && host.endsWith("." + config.storeDomain)) {
    const slug = host.slice(0, -config.storeDomain.length - 1);
    if (!/^[a-z0-9-]+$/.test(slug)) return "/404";
    return u.pathname.startsWith("/assets/") ? u.pathname : `/s/${slug}${u.pathname === "/" ? "" : u.pathname}`;
  }
  // A shop's own domain. Any other unknown host gets nothing, so the panel only ever opens on its own address.
  const own = shopAt(host); if (own) return u.pathname.startsWith("/assets/") ? u.pathname : `/s/${own}${u.pathname === "/" ? "" : u.pathname}`;
  if (config.prod && host !== new URL(config.origin).hostname && !["/healthz", "/tls-ask"].includes(u.pathname)) return "/404";
  if (config.storeDomain && /^\/s(\/|$)/.test(u.pathname)) return "/404"; // shops open only on their own address
  return u.pathname;
}
export const app = new Hono<Env>({ getPath });

app.use(async (c, next) => {
  c.set("nonce", randomBytes(16).toString("base64url"));
  await next();
  const isShop = c.req.path.startsWith("/s/") || c.get("store"), frame = c.get("preview") ? `'self' ${config.origin}` : "'none'";
  c.header("Content-Security-Policy", [
    "default-src 'none'", "script-src 'self'", `style-src 'self' 'nonce-${c.get("nonce")}'`, "font-src 'self'", "img-src 'self' data:", "connect-src 'self'", "form-action 'self'", "base-uri 'none'",
    `frame-src ${isShop ? "https://www.youtube-nocookie.com" : `'self'${config.storeDomain ? ` ${config.prod ? "https" : "http"}://*.${config.storeDomain}${config.prod ? "" : ":*"}` : ""}`}`, `frame-ancestors ${frame}`,
  ].join("; "));
  c.header("X-Content-Type-Options", "nosniff");
  if (!c.res.headers.has("Referrer-Policy")) c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  c.header("Cross-Origin-Opener-Policy", "same-origin");
  if (config.prod) c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
});
app.get("/healthz", async (c) => { await rawAppPool.query("select 1"); return c.text("ok"); });
/** The web server in front (Caddy) asks here before it gets a certificate, so nobody can make it fetch certificates for strangers. */
app.get("/tls-ask", async (c) => {
  const h = (c.req.query("domain") ?? "").toLowerCase(), sub = config.storeDomain && h.endsWith("." + config.storeDomain) ? h.slice(0, -config.storeDomain.length - 1) : "";
  const ok = h === new URL(config.origin).hostname || !!shopAt(h) || (/^[a-z0-9-]+$/.test(sub) && !!(await iam.one("select 1 from iam.tenants where slug = $1 and status = 'active'", [sub]))); return c.text(ok ? "yes" : "no", ok ? 200 : 404);
});
app.get("/pos-sw.js", async (c) => { const r = await assets.request("/pos-sw.js"); return c.body(await r.text(), 200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" }); });
app.route("/assets", assets);

const gallery = bodyLimit({ maxSize: 40 * 1024 * 1024, onError: () => { throw new UserError("الصور كبيرة. ارفعها على دفعتين.", "The pictures are too large. Upload them in two parts.", 413); } }), uploads = bodyLimit({ maxSize: 9 * 1024 * 1024, onError: () => { throw new UserError("الملف كبير.", "The file is too large.", 413); } }), small = bodyLimit({ maxSize: 256 * 1024, onError: () => { throw new UserError("البيانات كبيرة.", "Too much data.", 413); } });
app.use("/app/products/*", gallery); app.use("/app/*", async (c, next) => c.req.path.startsWith("/app/products/") ? next() : uploads(c, next)); app.use("/s/*", small); app.use("/login", small); app.use("/signup", small); app.use("/invite/*", small); app.use("/mfa", small); app.use("/forgot", small); app.use("/reset/*", small);

app.route("/s/:slug", store);
app.use("/app/*", language, sameOrigin, signedIn); app.use("/app", language, sameOrigin, signedIn);
app.route("/app/customers", people);
app.route("/app", ask); app.route("/app", home); app.route("/app", grow); app.route("/app", office); app.route("/app", sell); app.route("/app", goods); app.route("/app", shop); app.route("/app", studio);
for (const p of ["/", "/templates", "/features", "/pricing", "/credits", "/signup", "/login", "/mfa", "/logout", "/invite/*", "/forgot", "/reset/*", "/verify/*"]) app.use(p, language, sameOrigin);
app.route("/", pub);

function fail(c: C, status: number, ar: string, en: string) {
  const t = c.get("t") ?? ((a: string) => a), lang = c.get("lang") ?? "ar", msg = t(ar, en);
  if (wantsJson(c)) return c.json({ error: msg }, status as any);
  return c.html(<Html lang={lang} title={msg} css={[fontHref("IBM Plex Sans Arabic"), asset("panel.css")]} body="gate"><main><img src="/assets/icon.svg" alt="" width="56" height="56" /><h1>{msg}</h1><p><a class="btn" href={c.get("store") ? (c.get("base") || "") + "/" : "/"}>{t("ارجع للبداية", "Back to start")}</a></p></main></Html>, status as any);
}
app.notFound((c) => fail(c as any, 404, "الصفحة غير موجودة.", "This page does not exist."));
app.onError((e, c) => {
  if (e instanceof UserError) return fail(c as any, e.status, e.message, e.en);
  // The person gets a plain message. Details stay in the server log, without personal data.
  const id = Math.random().toString(36).slice(2, 8);
  console.error(JSON.stringify({ at: new Date().toISOString(), id, method: c.req.method, path: c.req.path.replace(/\/(order|invite|reset|verify|quote|back)\/[^/]+/, "/$1/…"), error: (e as any).code ? `${(e as any).code} ${e.message}` : e.stack }));
  const known = (e as any).code === "23503" || (e as any).code === "23514" || (e as any).code === "23505";
  return fail(c as any, known ? 409 : 500, known ? "القيم غير مقبولة. راجعها وجرّب مرة ثانية." : `صار خطأ عنّا، وما انحفظ شي. جرّب مرة ثانية. رمز الخطأ: ${id}`, known ? "These values are not accepted. Check them and try again." : `Something went wrong on our side and nothing was saved. Try again. Error code: ${id}`);
});
