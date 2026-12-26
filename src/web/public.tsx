import { Landing } from "./landing.tsx";
import { storeUrl } from "./admin/shop.tsx";
import { config } from "../config.ts";
import { Hono } from "hono";
import * as auth from "../core/auth.ts";
import { UserError, oneOf, required, str } from "../core/util.ts";
import { withTenant } from "../db.ts";
import { setupTenant } from "../modules/store.ts";
import { THEMES } from "../themes/index.ts";
import { SHOPS } from "../themes/samples.ts";
import { asset, fontHref } from "./assets.ts";
import { Html, clearSession, done, form, imageUrl, meta, sessionToken, setSession, type C, type Env } from "./http.tsx";
import { Field } from "./admin/view.tsx";
import type { Child } from "hono/jsx";

export const pub = new Hono<Env>();
const Page = ({ c, title, cls, children }: { c: C; title: string; cls: string; children?: Child }) => <Html lang={c.var.lang} title={title} css={[fontHref("IBM Plex Sans Arabic"), fontHref("Aref Ruqaa"), asset("panel.css")]} js={[asset("panel.js")]} body={cls}>{children}</Html>;
const Box = ({ c, title, children }: { c: C; title: string; children?: Child }) => <Page c={c} title={`${title} | Kolshi`} cls="gate"><main><a class="logo" href="/"><img src="/assets/icon.svg" alt="" width="40" height="40" /><span>{c.var.t("كلشي", "Kolshi")}</span></a><h1>{title}</h1>{children}<p class="alt"><a href={`?lang=${c.var.lang === "ar" ? "en" : "ar"}`}>{c.var.lang === "ar" ? "English" : "عربي"}</a></p></main></Page>;
const Err = () => <p class="err" role="alert" hidden></p>;

/** Links to the sample shops appear only where those shops exist (the demo site). */
const DEMO: Record<string, string> = { oud: "layl", waraq: "maktabti" }; let samples: Promise<Set<string>> | null = null;
pub.get("/", async (c) => {
  samples ??= Promise.all(THEMES.map(async (x) => ((await auth.tenantBySlug(DEMO[x.id] ?? x.id)) ? x.id : ""))).then((l) => new Set(l.filter(Boolean)));
  const have = config.demo ? await samples : new Set<string>(); return c.html(<Landing c={c} demo={(id) => (have.has(id) ? storeUrl(DEMO[id] ?? id) : "")} />);
});

/** Arabic letters to a web address: "محل سارة" becomes "mhl-sara". The owner can change it. */
const LATIN: Record<string, string> = { ا: "a", أ: "a", إ: "e", آ: "a", ب: "b", ت: "t", ث: "th", ج: "j", ح: "h", خ: "kh", د: "d", ذ: "th", ر: "r", ز: "z", س: "s", ش: "sh", ص: "s", ض: "d", ط: "t", ظ: "z", ع: "a", غ: "gh", ف: "f", ق: "q", ك: "k", ل: "l", م: "m", ن: "n", ه: "h", ة: "a", و: "o", ي: "i", ى: "a", ئ: "e", ؤ: "o", ء: "" };
export const slugFor = (name: string) => [...name.toLowerCase()].map((l) => LATIN[l] ?? l).join("").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 36);
async function freeAddress(name: string) { const base = slugFor(name).padEnd(3, "0"); if (!RESERVED.has(base) && !(await auth.tenantBySlug(base))) return base; for (let i = 2; i < 60; i++) if (!(await auth.tenantBySlug(`${base}-${i}`))) return `${base}-${i}`; return ""; }
pub.get("/signup", async (c) => { const { t } = c.var, shop = (c.req.query("shop") ?? "").trim().slice(0, 40), pickd = THEMES.some((x) => x.id === c.req.query("theme")) ? c.req.query("theme") : THEMES[0].id, slug = shop ? await freeAddress(shop) : ""; return c.html(<Box c={c} title={t("افتح متجرك", "Open your shop")}><form method="post" action="/signup" data-ajax class="stack">
  <Field label={t("اسم المتجر", "Shop name")}><input name="shop" required maxlength={80} value={shop} autofocus={!shop} /></Field><Field label={t("رابط المتجر بالإنجليزي", "Shop address in English letters")} hint={t("حروف صغيرة وأرقام، مثل: my-shop", "Small letters and numbers, such as: my-shop")}><input name="slug" required pattern="[a-z0-9][a-z0-9\-]{1,38}[a-z0-9]" dir="ltr" autocapitalize="none" value={slug} /></Field>
  <Field label={t("وين بتبيع؟", "Where do you sell?")}><select name="place">{[["JO-JOD", t("الأردن (دينار)", "Jordan (JOD)")], ["PS-ILS", t("فلسطين (شيكل)", "Palestine (ILS)")], ["PS-JOD", t("فلسطين (دينار)", "Palestine (JOD)")], ["SA-SAR", t("السعودية (ريال)", "Saudi Arabia (SAR)")], ["AE-AED", t("الإمارات (درهم)", "UAE (AED)")], ["EG-EGP", t("مصر (جنيه)", "Egypt (EGP)")]].map(([v, l]) => <option value={v}>{l}</option>)}</select></Field>
  <fieldset class="picks"><legend>{t("شو بتبيع؟ بنجهّز قالب مناسب.", "What do you sell? We set up a matching template.")}</legend>{THEMES.map((x, i) => <label><input type="radio" name="theme" value={x.id} checked={x.id === pickd} /><span><img src={imageUrl(SHOPS[x.id].items[0].image, "", 480)} alt="" width="80" height="80" />{t(...x.fits)}</span></label>)}</fieldset>
  <Field label={t("اسمك", "Your name")}><input name="name" required minlength={2} maxlength={80} autocomplete="name" /></Field><Field label={t("بريدك", "Your email")}><input name="email" type="email" required dir="ltr" autocomplete="email" /></Field><Field label={t("كلمة المرور", "Password")} hint={t("12 حرف على الأقل. جملة قصيرة أسهل للحفظ.", "At least 12 characters. A short sentence is easier to remember.")}><input name="password" type="password" required minlength={12} autocomplete="new-password" /></Field><Err /><button class="btn big">{t("افتح المتجر", "Open my shop")}</button></form><p class="alt">{t("عندك حساب؟", "Have an account?")} <a href="/login">{t("ادخل", "Log in")}</a></p></Box>); });
const RESERVED = new Set("www app api admin panel mail login shop store help support status static assets cdn kolshi test".split(" "));
pub.post("/signup", async (c) => {
  const f = await form(c), m = meta(c); await auth.limit(`signup:${m.ip}`, 8, 3600);
  const email = str(f, "email", 200).toLowerCase(), slug = str(f, "slug", 40).toLowerCase(), [country, currency] = oneOf(f.place, ["JO-JOD", "PS-ILS", "PS-JOD", "SA-SAR", "AE-AED", "EG-EGP"]).split("-"), shop = required(f, "shop", "اسم المتجر", "the shop name", 80), name = required(f, "name", "اسمك", "your name", 80), th = oneOf(f.theme, THEMES.map((x) => x.id));
  if (shop.length < 2 || name.length < 2) throw new UserError("الاسم قصير جدًا.", "The name is too short.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UserError("البريد غير صحيح.", "The email is not valid.");
  if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug) || RESERVED.has(slug) || (await auth.tenantBySlug(slug))) throw new UserError("رابط المتجر مأخوذ أو غير صالح. جرّب غيره.", "This shop address is taken or not valid. Try another.");
  const user = await auth.createUser(email, name, f.password ?? ""), tenant = await auth.createTenant(user, { slug, name: shop, country, currency });
  await withTenant(tenant, user, (d) => setupTenant(d, { name: shop, country, currency, theme: th }));
  setSession(c, await auth.sessionFor(user, tenant, false, m)); return done(c, "/app");
});
pub.get("/login", (c) => { const { t } = c.var; return c.html(<Box c={c} title={t("أهلًا برجوعك", "Welcome back")}><form method="post" action="/login" data-ajax class="stack"><Field label={t("البريد", "Email")}><input name="email" type="email" required dir="ltr" autocomplete="username" autofocus /></Field><Field label={t("كلمة المرور", "Password")}><input name="password" type="password" required autocomplete="current-password" /></Field><Err /><button class="btn big">{t("ادخل", "Log in")}</button></form><p class="alt">{t("ما عندك متجر؟", "No shop yet?")} <a href="/signup">{t("افتح واحد", "Open one")}</a></p></Box>); });
pub.post("/login", async (c) => { const f = await form(c); setSession(c, await auth.login(str(f, "email"), (f.password ?? "").slice(0, 200), meta(c))); return done(c, "/app"); });
pub.get("/mfa", async (c) => { const { t } = c.var, k = sessionToken(c), s = k ? await auth.loadSession(k) : null; if (!s) return c.redirect("/login"); if (!s.mfaPending) return c.redirect("/app"); return c.html(<Box c={c} title={t("الرمز من هاتفك", "The code on your phone")}><form method="post" action="/mfa" data-ajax class="stack"><Field label={t("6 أرقام من تطبيق الرموز، أو رمز احتياطي", "6 digits from your codes app, or a backup code")}><input name="code" required autocomplete="one-time-code" dir="ltr" autofocus maxlength={12} /></Field><Err /><button class="btn big">{t("كمّل", "Continue")}</button></form></Box>); });
pub.post("/mfa", async (c) => { const f = await form(c), k = sessionToken(c), s = k ? await auth.loadSession(k) : null; if (!s?.mfaPending) return done(c, "/login"); setSession(c, await auth.passMfa(s, f.code ?? "", meta(c))); return done(c, "/app"); });
pub.post("/logout", async (c) => { const k = sessionToken(c); if (k) await auth.logout(k); clearSession(c); return done(c, "/login"); });
pub.get("/invite/:key", async (c) => { const { t } = c.var, i = await auth.readInvite(c.req.param("key")); c.header("Referrer-Policy", "no-referrer"); if (!i) return c.html(<Box c={c} title={t("الدعوة منتهية", "This invite has ended")}><p>{t("اطلب من صاحب المتجر رابط جديد.", "Ask the shop owner for a new link.")}</p></Box>, 410); return c.html(<Box c={c} title={t(`انضم إلى ${i.tenant}`, `Join ${i.tenant}`)}><p><bdi dir="ltr">{i.email}</bdi></p><form method="post" action={`/invite/${c.req.param("key")}`} data-ajax class="stack">{!i.has_user && <Field label={t("اسمك", "Your name")}><input name="name" required minlength={2} maxlength={80} autocomplete="name" /></Field>}<Field label={i.has_user ? t("كلمة مرور حسابك", "Your account's password") : t("اختر كلمة مرور (12 حرف على الأقل)", "Choose a password (at least 12 characters)")}><input name="password" type="password" required autocomplete={i.has_user ? "current-password" : "new-password"} /></Field><Err /><button class="btn big">{t("انضم", "Join")}</button></form></Box>); });
pub.post("/invite/:key", async (c) => { const f = await form(c); setSession(c, await auth.acceptInvite(c.req.param("key"), str(f, "name", 80), (f.password ?? "").slice(0, 200), meta(c))); return done(c, "/app"); });
