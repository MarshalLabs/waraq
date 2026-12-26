import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { config } from "../config.ts";

// One master secret, one derived key per purpose.
const key = (use: string) => Buffer.from(hkdfSync("sha256", config.secret, "kolshi", use, 32));
const csrfKey = key("csrf"), boxKey = key("totp-secrets");

export const token = (bytes = 32) => randomBytes(bytes).toString("base64url");
export const sha256 = (s: string) => createHash("sha256").update(s).digest();
export function same(a: string, b: string): boolean {
  const x = sha256(a), y = sha256(b);
  return timingSafeEqual(x, y);
}

// scrypt with OWASP's recommended cost (N=2^17, r=8, p=1): about 128 MB per attempt.
const N = 2 ** 17;
let running = 0; const queue: (() => void)[] = [];
async function kdf(pw: string, salt: Buffer): Promise<Buffer> {
  // At most 3 at once, so a flood of logins cannot use up the server's memory.
  if (running >= 3) await new Promise<void>((r) => queue.push(r)); else running++;
  try {
    return await new Promise((res, rej) =>
      scrypt(pw.normalize("NFKC"), salt, 32, { N, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }, (e, k) => (e ? rej(e) : res(k))));
  } finally {
    const next = queue.shift(); if (next) next(); else running--;
  }
}
export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$17$${salt.toString("base64")}$${(await kdf(pw, salt)).toString("base64")}`;
}
export async function checkPassword(pw: string, stored: string): Promise<boolean> {
  const [, , salt, hash] = stored.split("$");
  return timingSafeEqual(await kdf(pw, Buffer.from(salt, "base64")), Buffer.from(hash, "base64"));
}
/** Same work as a real check, so a login for an unknown email takes the same time. */
export const wasteTime = (pw: string) => kdf(pw, Buffer.alloc(16)).then(() => false);

export const csrfFor = (sessionToken: string) => createHmac("sha256", csrfKey).update(sessionToken).digest("base64url");

export function seal(plain: string): string {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", boxKey, iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}
export function open(sealed: string): string {
  const b = Buffer.from(sealed, "base64"), d = createDecipheriv("aes-256-gcm", boxKey, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

// ── TOTP (RFC 6238), the codes shown by authenticator apps ──
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function newTotpSecret(): string {
  return [...randomBytes(32)].map((b) => B32[b & 31]).join("");
}
export function totpAt(secret: string, step: number): string {
  let bits = ""; for (const ch of secret) bits += B32.indexOf(ch).toString(2).padStart(5, "0");
  const k = Buffer.from(bits.match(/.{8}/g)!.map((x) => parseInt(x, 2)));
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", k).update(msg).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
/** Returns the matched time step, or 0. A step that was already used is refused. */
export function checkTotp(secret: string, code: string, lastStep: number, now = Date.now()): number {
  const t = Math.floor(now / 30_000);
  for (const s of [t, t - 1, t + 1]) if (s > lastStep && same(totpAt(secret, s), code)) return s;
  return 0;
}
