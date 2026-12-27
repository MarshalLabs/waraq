import { Landing } from "./landing.tsx";
import { Credits, Features, Looks, Pricing } from "./site.tsx";
import { storeUrl } from "../core/address.ts";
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
import { mailReady } from "../modules/outbox.ts";

export const pub = new Hono<Env>();
const Page = ({ c, title, cls, children }: { c: C; title: string; cls: string; children?: Child }) => <Html lang={c.var.lang} title={title} css={[fontHref("IBM Plex Sans Arabic"), fontHref("Aref Ruqaa"), asset("panel.css")]} js={[asset("panel.js")]} body={cls}>{children}</Html>;
const Box = ({ c, title, children }: { c: C; title: string; children?: Child }) => <Page c={c} title={`${title} | Waraq`} cls="gate"><main><a class="logo" href="/"><img src="/assets/icon.svg" alt="" width="40" height="40" /><span>{c.var.t("ورق", "Waraq")}</span></a><h1>{title}</h1>{children}<p class="alt"><a href={`?lang=${c.var.lang === "ar" ? "en" : "ar"}`}>{c.var.lang === "ar" ? "English" : "عربي"}</a></p></main></Page>;
const Err = () => <p class="err" role="alert" hidden></p>;

/** Links to the sample shops appear only where those shops exist (the demo site). */
const DEMO: Record<string, string> = { oud: "layl", waraq: "maktabti" }; let samples: Promise<Set<string>> | null = null;
const demos = async () => { samples ??= Promise.all(THEMES.map(async (x) => ((await auth.tenantBySlug(DEMO[x.id] ?? x.id)) ? x.id : ""))).then((l) => new Set(l.filter(Boolean))); const have = config.demo ? await samples : new Set<string>(); return (id: string) => (have.has(id) ? storeUrl(DEMO[id] ?? id) : ""); };
pub.get("/", async (c) => c.html(<Landing c={c} demo={await demos()} />));
pub.get("/templates", async (c) => c.html(<Looks c={c} demo={await demos()} />));
pub.get("/features", (c) => c.html(<Features c={c} />));
pub.get("/pricing", (c) => c.html(<Pricing c={c} />));
pub.get("/credits", (c) => c.html(<Credits c={c} />));

/** Arabic letters to a web address: "محل سارة" becomes "mhl-sara". The owner can change it. */
const LATIN: Record<string, string> = { ا: "a", أ: "a", إ: "e", آ: "a", ب: "b", ت: "t", ث: "th", ج: "j", ح: "h", خ: "kh", د: "d", ذ: "th", ر: "r", ز: "z", س: "s", ش: "sh", ص: "s", ض: "d", ط: "t", ظ: "z", ع: "a", غ: "gh", ف: "f", ق: "q", ك: "k", ل: "l", م: "m", ن: "n", ه: "h", ة: "a", و: "o", ي: "i", ى: "a", ئ: "e", ؤ: "o", ء: "" };
export const slugFor = (name: string) => [...name.toLowerCase()].map((l) => LATIN[l] ?? l).join("").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 36);
async function freeAddress(name: string) { const base = slugFor(name).padEnd(3, "0"); if (!RESERVED.has(base) && !(await auth.tenantBySlug(base))) return base; for (let i = 2; i < 60; i++) if (!(await auth.tenantBySlug(`${base}-${i}`))) return `${base}-${i}`; return ""; }
/** Where a shop with this name would live, for the line that updates while the owner types. */
pub.get("/signup/address", async (c) => { await auth.limit(`address:${meta(c).ip}`, 120, 600); const name = (c.req.query("shop") ?? "").trim().slice(0, 40); c.header("Cache-Control", "no-store"); return c.json({ slug: name ? await freeAddress(name) : "" }); });
pub.get("/signup", async (c) => {
  const { t } = c.var, shop = (c.req.query("shop") ?? "").trim().slice(0, 40), look = THEMES.find((x) => x.id === c.req.query("theme")) ?? THEMES[0], slug = shop ? await freeAddress(shop) : "", [before, after] = storeUrl("my-shop").replace(/^https?:\/\//, "").split("my-shop");
  const places: [string, string][] = [["JO-JOD", t("الأردن (دينار)", "Jordan (JOD)")], ["PS-ILS", t("فلسطين (شيكل)", "Palestine (ILS)")], ["PS-JOD", t("فلسطين (دينار)", "Palestine (JOD)")], ["SA-SAR", t("السعودية (ريال)", "Saudi Arabia (SAR)")], ["AE-AED", t("الإمارات (درهم)", "UAE (AED)")], ["EG-EGP", t("مصر (جنيه)", "Egypt (EGP)")]];
  return c.html(<Page c={c} title={`${t("افتح متجرك", "Open your shop")} | Waraq`} cls="gate start"><main>
    <header><a class="logo" href="/"><img src="/assets/icon.svg" alt="" width="36" height="36" /><span>{t("ورق", "Waraq")}</span></a><a href={`?lang=${c.var.lang === "ar" ? "en" : "ar"}`}>{c.var.lang === "ar" ? "English" : "عربي"}</a></header>
    <form method="post" action="/signup" data-ajax data-steps>
      <section data-step><h1>{t("شو اسم محلك؟", "What's your shop called?")}</h1>
        <input class="name" name="shop" required minlength={2} maxlength={80} value={shop} autofocus={!shop} aria-label={t("اسم المتجر", "Shop name")} placeholder={t("مثل: عطور سارة", "Such as: Sara Perfumes")} autocomplete="organization" />
        <details class="addr"><summary>{t("رابطه", "Address:")} <bdi dir="ltr">{before}<b data-slug>{slug || "my-shop"}</b>{after}</bdi> <u>{t("غيّره", "Change")}</u></summary><input name="slug" pattern="[a-z0-9][a-z0-9\-]{1,38}[a-z0-9]" dir="ltr" autocapitalize="none" value={slug} aria-label={t("رابط المتجر بالإنجليزي", "Shop address in English letters")} title={t("حروف إنجليزية صغيرة وأرقام، مثل my-shop", "Small letters and numbers, such as my-shop")} /></details>
        <fieldset class="picks"><legend>{t("وشو بتبيع؟", "And what do you sell?")}</legend>{THEMES.map((x) => <label><input type="radio" name="theme" value={x.id} checked={x.id === look.id} data-look={`/assets/demo/shots/${x.id}.webp`} data-called={t(...x.name)} /><span><img src={imageUrl(SHOPS[x.id].items[0].image, "", 480)} alt="" width="52" height="52" />{t(...x.fits)}</span></label>)}</fieldset>
        <button class="btn big" type="button" data-next hidden>{t("كمّل", "Continue")}</button></section>
      <section data-step><h2>{t("ومين صاحبه؟", "And who owns it?")}</h2>
        <Field label={t("اسمك", "Your name")}><input name="name" required minlength={2} maxlength={80} autocomplete="name" /></Field><Field label={t("وين بتبيع؟", "Where do you sell?")}><select name="place">{places.map(([v, l]) => <option value={v}>{l}</option>)}</select></Field><Field label={t("بريدك", "Your email")}><input name="email" type="email" required dir="ltr" autocomplete="email" /></Field><Field label={t("كلمة المرور", "Password")} hint={t("12 حرف على الأقل. جملة قصيرة أسهل للحفظ.", "At least 12 characters. A short sentence is easier to remember.")}><input name="password" type="password" required minlength={12} autocomplete="new-password" /></Field>
        <Err /><div class="pair"><button class="btn big">{t("افتح المتجر", "Open my shop")}</button><button class="btn quiet" type="button" data-back hidden>{t("رجوع", "Back")}</button></div><p class="alt">{t("14 يوم ببلاش، بدون بطاقة.", "14 days free, no card.")}</p></section>
    </form><p class="alt">{t("عندك حساب؟", "Have an account?")} <a href="/login">{t("ادخل", "Log in")}</a></p></main>
    <aside aria-hidden="true"><p class="looks">{t("شكل", "The look:")} <b data-look-name>{t(...look.name)}</b>. {t("بتغيّره وقت ما بدك.", "Change it any time.")}</p><div class="win"><p><b data-shopname data-empty={t("محلك", "Your shop")}>{shop || t("محلك", "Your shop")}</b><bdi dir="ltr">{before}<span data-slug>{slug || "my-shop"}</span>{after}</bdi></p><img src={`/assets/demo/shots/${look.id}.webp`} alt="" width="960" height="2250" data-look-now /></div></aside></Page>);
});
const RESERVED = new Set("templates features pricing credits signup www app api admin panel mail login shop store help support status static assets cdn kolshi waraq test".split(" "));
pub.post("/signup", async (c) => {
  const f = await form(c), m = meta(c); await auth.limit(`signup:${m.ip}`, 8, 3600);
  const email = str(f, "email", 200).toLowerCase(), slug = str(f, "slug", 40).toLowerCase() || (await freeAddress(str(f, "shop", 40))), [country, currency] = oneOf(f.place, ["JO-JOD", "PS-ILS", "PS-JOD", "SA-SAR", "AE-AED", "EG-EGP"]).split("-"), shop = required(f, "shop", "اسم المتجر", "the shop name", 80), name = required(f, "name", "اسمك", "your name", 80), th = oneOf(f.theme, THEMES.map((x) => x.id));
  if (shop.length < 2 || name.length < 2) throw new UserError("الاسم قصير جدًا.", "The name is too short.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UserError("البريد غير صحيح.", "The email is not valid.");
  if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug) || RESERVED.has(slug) || (await auth.tenantBySlug(slug))) throw new UserError("رابط المتجر مأخوذ أو غير صالح. جرّب غيره.", "This shop address is taken or not valid. Try another.");
  const user = await auth.createUser(email, name, f.password ?? ""), tenant = await auth.createTenant(user, { slug, name: shop, country, currency });
  await withTenant(tenant, user, (d) => setupTenant(d, { name: shop, country, currency, theme: th }));
  if (mailReady()) await auth.askVerify(user, email, c.var.lang === "ar");
  setSession(c, await auth.sessionFor(user, tenant, false, m)); return done(c, "/app");
});
pub.get("/login", (c) => { const { t } = c.var; return c.html(<Box c={c} title={t("أهلًا برجوعك", "Welcome back")}><form method="post" action="/login" data-ajax class="stack"><Field label={t("البريد", "Email")}><input name="email" type="email" required dir="ltr" autocomplete="username" autofocus /></Field><Field label={t("كلمة المرور", "Password")}><input name="password" type="password" required autocomplete="current-password" /></Field><Err /><button class="btn big">{t("ادخل", "Log in")}</button></form><p class="alt"><a href="/forgot">{t("نسيت كلمة المرور؟", "Forgot your password?")}</a></p><p class="alt">{t("ما عندك متجر؟", "No shop yet?")} <a href="/signup">{t("افتح واحد", "Open one")}</a></p></Box>); });
pub.post("/login", async (c) => { const f = await form(c); setSession(c, await auth.login(str(f, "email"), (f.password ?? "").slice(0, 200), meta(c))); return done(c, "/app"); });
pub.get("/mfa", async (c) => { const { t } = c.var, k = sessionToken(c), s = k ? await auth.loadSession(k) : null; if (!s) return c.redirect("/login"); if (!s.mfaPending) return c.redirect("/app"); return c.html(<Box c={c} title={t("الرمز من هاتفك", "The code on your phone")}><form method="post" action="/mfa" data-ajax class="stack"><Field label={t("6 أرقام من تطبيق الرموز، أو رمز احتياطي", "6 digits from your codes app, or a backup code")}><input name="code" required autocomplete="one-time-code" dir="ltr" autofocus maxlength={12} /></Field><Err /><button class="btn big">{t("كمّل", "Continue")}</button></form></Box>); });
pub.post("/mfa", async (c) => { const f = await form(c), k = sessionToken(c), s = k ? await auth.loadSession(k) : null; if (!s?.mfaPending) return done(c, "/login"); setSession(c, await auth.passMfa(s, f.code ?? "", meta(c))); return done(c, "/app"); });
pub.post("/logout", async (c) => { const k = sessionToken(c); if (k) await auth.logout(k); clearSession(c); return done(c, "/login"); });
pub.get("/invite/:key", async (c) => { const { t } = c.var, i = await auth.readInvite(c.req.param("key")); c.header("Referrer-Policy", "no-referrer"); if (!i) return c.html(<Box c={c} title={t("الدعوة منتهية", "This invite has ended")}><p>{t("اطلب من صاحب المتجر رابط جديد.", "Ask the shop owner for a new link.")}</p></Box>, 410); return c.html(<Box c={c} title={t(`انضم إلى ${i.tenant}`, `Join ${i.tenant}`)}><p><bdi dir="ltr">{i.email}</bdi></p><form method="post" action={`/invite/${c.req.param("key")}`} data-ajax class="stack">{!i.has_user && <Field label={t("اسمك", "Your name")}><input name="name" required minlength={2} maxlength={80} autocomplete="name" /></Field>}<Field label={i.has_user ? t("كلمة مرور حسابك", "Your account's password") : t("اختر كلمة مرور (12 حرف على الأقل)", "Choose a password (at least 12 characters)")}><input name="password" type="password" required autocomplete={i.has_user ? "current-password" : "new-password"} /></Field><Err /><button class="btn big">{t("انضم", "Join")}</button></form></Box>); });
pub.post("/invite/:key", async (c) => { const f = await form(c); setSession(c, await auth.acceptInvite(c.req.param("key"), str(f, "name", 80), (f.password ?? "").slice(0, 200), meta(c))); return done(c, "/app"); });

pub.get("/forgot", (c) => { const { t } = c.var; return c.html(<Box c={c} title={t("كلمة مرور جديدة", "A new password")}>{mailReady() ? <form method="post" action="/forgot" data-ajax class="stack"><p>{t("اكتب بريدك، وبنبعتلك رابط تختار منه كلمة جديدة.", "Enter your email. We send you a link to choose a new one.")}</p><Field label={t("البريد", "Email")}><input name="email" type="email" required dir="ltr" autocomplete="username" autofocus /></Field><Err /><button class="btn big">{t("ابعت الرابط", "Send the link")}</button></form> : <p>{t("إرسال البريد لسا مش شغّال على هالموقع. تواصل مع الدعم.", "Email isn't set up on this site yet. Contact support.")}</p>}<p class="alt"><a href="/login">{t("رجوع للدخول", "Back to log in")}</a></p></Box>); });
pub.post("/forgot", async (c) => { const f = await form(c); await auth.askReset(str(f, "email", 200).toLowerCase(), meta(c), c.var.lang === "ar"); return done(c, "/forgot/sent"); });
pub.get("/forgot/sent", (c) => { const { t } = c.var; return c.html(<Box c={c} title={t("شوف بريدك", "Check your email")}><p>{t("إذا هالبريد إله حساب عنا، الرابط صار عندك. شغّال ساعة وحدة. إذا ما لقيته، شوف البريد غير المرغوب.", "If this email has an account, the link is on its way. It works for one hour. If you can't find it, look in your spam folder.")}</p><p class="alt"><a href="/login">{t("رجوع للدخول", "Back to log in")}</a></p></Box>); });
const Gone = ({ c }: { c: C }) => <Box c={c} title={c.var.t("الرابط منتهي", "This link has ended")}><p>{c.var.t("كل رابط بيشتغل مرة وحدة ولمدة قصيرة.", "Each link works once, for a short time.")}</p><a class="btn" href="/forgot">{c.var.t("اطلب رابط جديد", "Ask for a new link")}</a></Box>;
pub.get("/reset/:key", async (c) => { const { t } = c.var, k = await auth.readKey(c.req.param("key"), "reset"); c.header("Referrer-Policy", "no-referrer"); c.header("Cache-Control", "no-store"); if (!k) return c.html(<Gone c={c} />, 410); return c.html(<Box c={c} title={t("اختار كلمة مرور جديدة", "Choose a new password")}><form method="post" action={`/reset/${c.req.param("key")}`} data-ajax class="stack"><input type="email" value={k.email} autocomplete="username" hidden readonly /><Field label={t("كلمة المرور الجديدة", "New password")} hint={t("12 حرف على الأقل. جملة قصيرة أسهل للحفظ.", "At least 12 characters. A short sentence is easier to remember.")}><input name="password" type="password" required minlength={12} autocomplete="new-password" autofocus /></Field><Err /><button class="btn big">{t("احفظها", "Save it")}</button></form></Box>); });
pub.post("/reset/:key", async (c) => { const f = await form(c); await auth.reset(c.req.param("key"), f.password ?? "", meta(c)); clearSession(c); return done(c, "/login"); });
// Opening the link is not enough: mail scanners open links too. The person presses the button.
pub.get("/verify/:key", async (c) => { const { t } = c.var; c.header("Referrer-Policy", "no-referrer"); if (!(await auth.readKey(c.req.param("key"), "verify"))) return c.html(<Box c={c} title={t("الرابط منتهي أو مستخدم", "This link has ended or was used")}><a class="btn" href="/app">{t("افتح لوحة التحكم", "Open the panel")}</a></Box>, 410); return c.html(<Box c={c} title={t("أكّد بريدك", "Confirm your email")}><form method="post" action={`/verify/${c.req.param("key")}`} data-ajax class="stack"><Err /><button class="btn big">{t("هاد بريدي", "This is my email")}</button></form></Box>); });
pub.post("/verify/:key", async (c) => { if (!(await auth.verify(c.req.param("key")))) throw new UserError("الرابط منتهي أو مستخدم.", "This link has ended or was used.", 410); return done(c, "/app", c.var.t("تأكّد بريدك.", "Your email is confirmed.")); });
