import { iam, iamTx } from "../db.ts";
import { checkPassword, checkTotp, hashPassword, newTotpSecret, open, seal, sha256, token, wasteTime } from "./crypto.ts";
import { UserError } from "./util.ts";
import { config } from "../config.ts";
import { queue } from "../modules/outbox.ts";
import type { Role } from "./permissions.ts";
import { standing, type Standing } from "../modules/plans.ts";

export interface Session {
  token: string; userId: string; userName: string; email: string; mfaPending: boolean; totpEnabled: boolean;
  tenantId: string | null; slug: string; tenantName: string; country: string; currency: string; role: Role | null; createdAt: Date; verified: boolean; standing: Standing;
}
type Meta = { ip: string; ua: string };

export async function limit(key: string, max: number, seconds: number): Promise<void> {
  const r = await iam.one<{ hits: number }>(
    `insert into iam.rate_limits as l values ($1, 1, now() + make_interval(secs => $2))
     on conflict (key) do update set
       hits = case when l.resets_at < now() then 1 else l.hits + 1 end,
       resets_at = case when l.resets_at < now() then excluded.resets_at else l.resets_at end
     returning hits`, [key, seconds]);
  if (r!.hits > max) throw new UserError("محاولات كثيرة. انتظر قليلًا ثم جرّب مرة ثانية.", "Too many attempts. Wait a little, then try again.", 429);
}
export const event = (kind: string, m: Meta, userId: string | null, tenantId: string | null = null, detail = "") =>
  iam.run("insert into iam.security_events(kind, ip, user_id, tenant_id, detail) values ($1,$2,$3,$4,$5)", [kind, m.ip, userId, tenantId, detail.slice(0, 200)]);

const COMMON = ["password", "123456", "qwerty", "kolshi", "admin", "letmein", "iloveyou", "welcome"];
export function assertPassword(pw: string, email: string) {
  if (pw.length < 12 || pw.length > 200) throw new UserError("كلمة المرور لازم تكون 12 حرفًا على الأقل. جملة قصيرة أسهل للحفظ.", "Use at least 12 characters. A short sentence is easier to remember.");
  const low = pw.toLowerCase(), left = COMMON.concat(email.split("@")[0].toLowerCase()).filter((w) => w.length > 2).reduce((s, w) => s.replaceAll(w, ""), low);
  if (left.length < 6 || new Set(low).size < 5) throw new UserError("كلمة المرور سهلة التخمين. اختر غيرها.", "This password is easy to guess. Choose another.");
}

async function startSession(userId: string, tenantId: string | null, mfaPending: boolean, m: Meta): Promise<string> {
  const t = token();
  await iam.run(
    `insert into iam.sessions(token_hash, user_id, tenant_id, mfa_pending, ip, user_agent, expires_at)
     values ($1,$2,$3,$4,$5,$6, now() + case when $4 then interval '10 minutes' else interval '7 days' end)`,
    [sha256(t), userId, tenantId, mfaPending, m.ip, m.ua.slice(0, 200)]);
  return t;
}

export async function loadSession(t: string): Promise<Session | null> {
  // Joined with memberships on every request: removing a person works at once.
  const r = await iam.one(
    `update iam.sessions s set last_seen_at = now()
       from iam.users u
      where s.token_hash = $1 and u.id = s.user_id and s.expires_at > now() and s.last_seen_at > now() - interval '12 hours'
      returning s.tenant_id, s.mfa_pending, s.created_at, u.id, u.name, u.email, u.totp_enabled, u.email_verified_at`, [sha256(t)]);
  if (!r) return null;
  const m = r.tenant_id && await iam.one(
    `select m.role, t.slug, t.name, t.country, t.currency, t.plan, t.paid_until, t.trial_ends_at from iam.memberships m join iam.tenants t on t.id = m.tenant_id
      where m.tenant_id = $1 and m.user_id = $2 and t.status = 'active'`, [r.tenant_id, r.id]);
  return {
    token: t, userId: r.id, userName: r.name, email: r.email, mfaPending: r.mfa_pending, totpEnabled: r.totp_enabled, createdAt: r.created_at,
    tenantId: m ? r.tenant_id : null, slug: m?.slug ?? "", tenantName: m?.name ?? "", country: m?.country ?? "JO", currency: m?.currency ?? "JOD", role: m?.role ?? null,
    verified: !!r.email_verified_at, standing: standing({ plan: m?.plan ?? "trial", paidUntil: m?.paid_until ?? null, trialUntil: m?.trial_ends_at ?? new Date(0) }),
  };
}

export async function login(email: string, pw: string, m: Meta): Promise<string> {
  await limit(`login-ip:${m.ip}`, 30, 900);
  await limit(`login:${email.toLowerCase()}`, 10, 900);
  const u = await iam.one("select id, password_hash, totp_enabled, locked_until > now() as locked from iam.users where email = $1", [email]);
  const ok = u ? await checkPassword(pw, u.password_hash) : await wasteTime(pw);
  if (!u || !ok || u.locked) {
    if (u && !ok) await iam.run(
      `update iam.users set failed_logins = failed_logins + 1,
         locked_until = case when failed_logins + 1 >= 8 then now() + interval '15 minutes' else locked_until end where id = $1`, [u.id]);
    await event("login_failed", m, u?.id ?? null, u ? (await iam.one("select tenant_id from iam.memberships where user_id = $1 order by created_at limit 1", [u.id]))?.tenant_id ?? null : null);
    // One message for every cause, so nobody can find out which emails have accounts.
    throw new UserError("البريد أو كلمة المرور غير صحيحة.", "The email or password is wrong.", 401);
  }
  await iam.run("update iam.users set failed_logins = 0, locked_until = null where id = $1", [u.id]);
  const first = await iam.one("select tenant_id from iam.memberships where user_id = $1 order by created_at limit 1", [u.id]);
  await event("login", m, u.id, first?.tenant_id ?? null);
  return startSession(u.id, first?.tenant_id ?? null, u.totp_enabled, m);
}

export async function passMfa(s: Session, code: string, m: Meta): Promise<string> {
  await limit(`mfa:${s.userId}`, 6, 600);
  const u = (await iam.one("select totp_secret, totp_last_step from iam.users where id = $1", [s.userId]))!;
  const clean = code.replace(/\s/g, "");
  let ok = false;
  if (/^\d{6}$/.test(clean)) {
    const step = checkTotp(open(u.totp_secret), clean, u.totp_last_step);
    ok = step > 0 && (await iam.run("update iam.users set totp_last_step = $2 where id = $1 and totp_last_step < $2", [s.userId, step])) === 1;
  } else {
    ok = (await iam.run("update iam.recovery_codes set used_at = now() where user_id = $1 and code_hash = $2 and used_at is null", [s.userId, sha256(clean.toLowerCase())])) === 1;
  }
  if (!ok) { await event("mfa_failed", m, s.userId, s.tenantId); throw new UserError("الرمز غير صحيح أو مستخدم.", "The code is wrong or already used.", 401); }
  await logout(s.token); // new token after the second step, so an old one is worthless
  return startSession(s.userId, s.tenantId, false, m);
}

export async function beginTotp(s: Session): Promise<string> {
  if (s.totpEnabled) throw new UserError("التحقق بخطوتين مفعّل.", "Two-step login is already on.");
  const secret = newTotpSecret();
  await iam.run("update iam.users set totp_secret = $2 where id = $1 and not totp_enabled", [s.userId, seal(secret)]);
  return secret;
}
export async function enableTotp(s: Session, code: string, m: Meta): Promise<string[]> {
  await limit(`mfa:${s.userId}`, 6, 600);
  const u = (await iam.one("select totp_secret from iam.users where id = $1 and not totp_enabled", [s.userId]));
  const step = u?.totp_secret ? checkTotp(open(u.totp_secret), code.replace(/\s/g, ""), 0) : 0;
  if (!step) throw new UserError("الرمز غير صحيح. تأكد من ساعة هاتفك.", "The code is wrong. Check your phone's clock.");
  const codes = Array.from({ length: 8 }, () => token(8).toLowerCase().replace(/[^a-z0-9]/g, "x").slice(0, 10));
  await iamTx(async (db) => {
    await db.run("update iam.users set totp_enabled = true, totp_last_step = $2 where id = $1", [s.userId, step]);
    await db.run("delete from iam.recovery_codes where user_id = $1", [s.userId]);
    for (const c of codes) await db.run("insert into iam.recovery_codes(user_id, code_hash) values ($1,$2)", [s.userId, sha256(c)]);
    await db.run("delete from iam.sessions where user_id = $1 and token_hash <> $2", [s.userId, sha256(s.token)]);
  });
  await event("mfa_enabled", m, s.userId, s.tenantId);
  return codes;
}
export async function confirmPassword(s: Session, pw: string) {
  await limit(`confirm:${s.userId}`, 8, 900);
  const u = (await iam.one("select password_hash from iam.users where id = $1", [s.userId]))!;
  if (!(await checkPassword(pw, u.password_hash))) throw new UserError("كلمة المرور الحالية غير صحيحة.", "The current password is wrong.");
}
export async function disableTotp(s: Session, pw: string, m: Meta) {
  await confirmPassword(s, pw);
  await iam.run("update iam.users set totp_enabled = false, totp_secret = null where id = $1", [s.userId]);
  await event("mfa_disabled", m, s.userId, s.tenantId);
}
export async function changePassword(s: Session, current: string, next: string, m: Meta) {
  await confirmPassword(s, current);
  assertPassword(next, s.email);
  const h = await hashPassword(next);
  await iam.run("update iam.users set password_hash = $2 where id = $1", [s.userId, h]);
  await iam.run("delete from iam.sessions where user_id = $1 and token_hash <> $2", [s.userId, sha256(s.token)]);
  await event("password_changed", m, s.userId, s.tenantId);
}

export const logout = (t: string) => iam.run("delete from iam.sessions where token_hash = $1", [sha256(t)]);
export const logoutEverywhere = (s: Session) => iam.run("delete from iam.sessions where user_id = $1 and token_hash <> $2", [s.userId, sha256(s.token)]);

export async function createUser(email: string, name: string, pw: string): Promise<string> {
  assertPassword(pw, email);
  const h = await hashPassword(pw);
  const r = await iam.one("insert into iam.users(email, name, password_hash) values ($1,$2,$3) on conflict (email) do nothing returning id", [email, name, h]);
  if (!r) throw new UserError("تعذّر إنشاء الحساب بهذا البريد. إذا عندك حساب، سجّل الدخول.", "We couldn't create an account with this email. If you have one, log in.", 409);
  return r.id;
}
export async function createTenant(userId: string, t: { slug: string; name: string; country: string; currency: string }): Promise<string> {
  return iamTx(async (db) => {
    const r = await db.one("insert into iam.tenants(slug, name, country, currency) values ($1,$2,$3,$4) on conflict (slug) do nothing returning id", [t.slug, t.name, t.country, t.currency]);
    if (!r) throw new UserError("رابط المتجر مأخوذ. جرّب غيره.", "This store address is taken. Try another.", 409);
    await db.run("insert into iam.memberships(tenant_id, user_id, role) values ($1,$2,'owner')", [r.id, userId]);
    return r.id;
  });
}
export const sessionFor = startSession;

// ── team ──
export const team = (tenantId: string) => iam.all(
  "select u.id, u.name, u.email, u.totp_enabled, m.role from iam.memberships m join iam.users u on u.id = m.user_id where m.tenant_id = $1 order by m.created_at", [tenantId]);
export const events = (tenantId: string) => iam.all(
  "select e.at, e.kind, host(e.ip) as ip, u.name from iam.security_events e left join iam.users u on u.id = e.user_id where e.tenant_id = $1 order by e.id desc limit 50", [tenantId]);
export async function invite(s: Session, email: string, role: Role): Promise<string> {
  await limit(`invite:${s.tenantId}`, 30, 3600);
  const t = token();
  await iam.run("insert into iam.invites(token_hash, tenant_id, email, role, invited_by) values ($1,$2,$3,$4,$5)", [sha256(t), s.tenantId, email, role, s.userId]);
  return t;
}
export const readInvite = (t: string) => iam.one(
  `select i.email, i.role, i.tenant_id, t.name as tenant, exists(select 1 from iam.users u where u.email = i.email) as has_user
     from iam.invites i join iam.tenants t on t.id = i.tenant_id where i.token_hash = $1 and i.used_at is null and i.expires_at > now()`, [sha256(t)]);
export async function acceptInvite(t: string, name: string, pw: string, m: Meta): Promise<string> {
  await limit(`accept:${m.ip}`, 20, 900);
  const i = await readInvite(t);
  if (!i) throw new UserError("الدعوة منتهية أو مستخدمة.", "This invitation has expired or was used.", 410);
  let userId: string, mfa = false;
  if (i.has_user) {
    await limit(`login:${i.email.toLowerCase()}`, 10, 900);
    const u = (await iam.one("select id, password_hash, totp_enabled from iam.users where email = $1", [i.email]))!;
    if (!(await checkPassword(pw, u.password_hash))) throw new UserError("كلمة المرور غير صحيحة.", "The password is wrong.", 401);
    userId = u.id; mfa = u.totp_enabled;
  } else userId = await createUser(i.email, name, pw);
  await iamTx(async (db) => {
    if (!(await db.run("update iam.invites set used_at = now() where token_hash = $1 and used_at is null", [sha256(t)]))) throw new UserError("الدعوة مستخدمة.", "This invitation was used.", 410);
    await db.run("insert into iam.memberships(tenant_id, user_id, role) values ($1,$2,$3) on conflict do nothing", [i.tenant_id, userId, i.role]);
  });
  await event("joined", m, userId, i.tenant_id, i.role);
  return startSession(userId, i.tenant_id, mfa, m);
}
export async function setRole(s: Session, userId: string, role: Role | null, m: Meta) {
  if (userId === s.userId) throw new UserError("ما بتقدر تغيّر دورك بنفسك.", "You can't change your own role.");
  const n = role
    ? await iam.run("update iam.memberships set role = $3 where tenant_id = $1 and user_id = $2 and role <> 'owner'", [s.tenantId, userId, role])
    : await iam.run("delete from iam.memberships where tenant_id = $1 and user_id = $2 and role <> 'owner'", [s.tenantId, userId]);
  if (!n) throw new UserError("لا يمكن تعديل هذا العضو.", "This member can't be changed.");
  if (!role) await iam.run("delete from iam.sessions where tenant_id = $1 and user_id = $2", [s.tenantId, userId]);
  await event(role ? "role_changed" : "member_removed", m, userId, s.tenantId, role ?? "");
}
export const tenantBySlug = (slug: string) => iam.one("select id, slug, name, country, currency, plan, paid_until, trial_ends_at from iam.tenants where slug = $1 and status = 'active'", [slug]);

// ── links in emails: forgotten password and proving the address ──
async function emailKey(user: string, kind: "reset" | "verify", hours: number) {
  const t = token(); await iam.run("insert into iam.email_keys(token_hash, user_id, kind, expires_at) values ($1,$2,$3, now() + make_interval(hours => $4))", [sha256(t), user, kind, hours]); return t;
}
/** Always answers the same way and takes the same path, so nobody can find out which emails have accounts. */
export async function askReset(email: string, m: Meta, ar: boolean) {
  await limit(`reset-ip:${m.ip}`, 10, 3600); await limit(`reset:${email}`, 3, 3600);
  const u = await iam.one("select id from iam.users where email = $1", [email]); if (!u) return;
  const link = `${config.origin}/reset/${await emailKey(u.id, "reset", 1)}`; await event("reset_asked", m, u.id);
  await queue({ channel: "email", kind: "reset", to: email, subject: ar ? "كلمة مرور جديدة لحسابك في كلشي" : "A new password for your Kolshi account", body: ar ? `وصلنا طلب لتغيير كلمة مرورك. الرابط شغّال ساعة واحدة ومرة واحدة.\n${link}\nإذا مش إنت اللي طلبت، تجاهل الرسالة. كلمة مرورك ما تغيّرت.` : `Someone asked to change your password. The link works once, for one hour.\n${link}\nIf it was not you, ignore this email. Your password has not changed.` });
}
export const readKey = (t: string, kind: "reset" | "verify") => iam.one("select k.user_id, u.email from iam.email_keys k join iam.users u on u.id = k.user_id where k.token_hash = $1 and k.kind = $2 and k.used_at is null and k.expires_at > now()", [sha256(t), kind]);
export async function reset(t: string, pw: string, m: Meta) {
  await limit(`reset-use:${m.ip}`, 20, 900);
  const k = await readKey(t, "reset"), gone = () => new UserError("الرابط منتهي أو مستخدم. اطلب واحد جديد.", "This link has ended or was used. Ask for a new one.", 410); if (!k) throw gone();
  assertPassword(pw, k.email); const h = await hashPassword(pw);
  await iamTx(async (db) => {
    if (!(await db.run("update iam.email_keys set used_at = now() where token_hash = $1 and used_at is null", [sha256(t)]))) throw gone();
    // Opening the link also proves the address. Every other link and every open device stops working.
    await db.run("update iam.users set password_hash = $2, failed_logins = 0, locked_until = null, email_verified_at = coalesce(email_verified_at, now()) where id = $1", [k.user_id, h]);
    await db.run("update iam.email_keys set used_at = now() where user_id = $1 and kind = 'reset' and used_at is null", [k.user_id]);
    await db.run("delete from iam.sessions where user_id = $1", [k.user_id]);
  });
  await event("password_changed", m, k.user_id, null, "by email");
}
export async function askVerify(user: string, email: string, ar: boolean) {
  await limit(`verify:${user}`, 4, 3600);
  const link = `${config.origin}/verify/${await emailKey(user, "verify", 72)}`;
  await queue({ channel: "email", kind: "verify", to: email, subject: ar ? "أكّد بريدك في كلشي" : "Confirm your email for Kolshi", body: ar ? `كبسة وحدة عشان نتأكد إن البريد إلك. بنحتاجه إذا نسيت كلمة مرورك.\n${link}` : `One tap so we know this address is yours. We need it if you forget your password.\n${link}` });
}
export async function verify(t: string): Promise<boolean> {
  const k = await readKey(t, "verify"); if (!k) return false;
  await iam.run("update iam.email_keys set used_at = now() where token_hash = $1", [sha256(t)]); await iam.run("update iam.users set email_verified_at = coalesce(email_verified_at, now()) where id = $1", [k.user_id]); return true;
}

// ── leaving ──
export const KEEP_DAYS = 14;
/** Closes the shop at once. Everything is erased for good after 14 days, which leaves time for a change of mind. */
export async function closeTenant(s: Session, pw: string, m: Meta) {
  if (s.role !== "owner") throw new UserError("المالك فقط بيقدر يمسح المتجر.", "Only the owner can delete the shop.", 403);
  await confirmPassword(s, pw);
  await iam.run("update iam.tenants set status = 'closed', closed_at = now() where id = $1", [s.tenantId]); await iam.run("delete from iam.sessions where tenant_id = $1", [s.tenantId]);
  await event("shop_closed_for_good", m, s.userId, s.tenantId);
}
