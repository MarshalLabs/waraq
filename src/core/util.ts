import { z } from "zod";

/** An error whose message is safe and useful to show to the person. */
export class UserError extends Error {
  status: number; en: string;
  constructor(ar: string, en: string, status = 400) { super(ar); this.en = en; this.status = status; }
}
export const notFound = () => new UserError("الصفحة غير موجودة.", "This page does not exist.", 404);

const DECIMALS: Record<string, number> = { JOD: 3, ILS: 2, USD: 2, SAR: 2, EGP: 2, AED: 2 };
const SYMBOL: Record<string, [string, string]> = {
  JOD: ["د.أ", "JOD"], ILS: ["₪", "₪"], USD: ["$", "$"], SAR: ["ر.س", "SAR"], EGP: ["ج.م", "EGP"], AED: ["د.إ", "AED"],
};
export const decimals = (cur: string) => DECIMALS[cur] ?? 2;

/** 12500 (fils) → "12.500", and "12.5" when short. Whole amounts drop the decimals. */
export function amount(v: number, cur: string, full = false): string {
  const d = decimals(cur), abs = Math.abs(v), base = 10 ** d;
  const whole = Math.floor(abs / base).toLocaleString("en-US");
  let frac = String(abs % base).padStart(d, "0");
  if (!full) { frac = frac.replace(/0+$/, ""); if (frac.length === 1) frac += "0"; }
  return (v < 0 ? "-" : "") + whole + (frac ? "." + frac : "");
}
export const money = (v: number, cur: string, lang = "ar", full = false) =>
  `${v < 0 && lang === "ar" ? "\u200e" : ""}${amount(v, cur, full)} ${SYMBOL[cur]?.[lang === "ar" ? 0 : 1] ?? cur}`;

const western = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/٫/g, ".").replace(/[٬,]/g, "");
export const digits = western;

/** "12.5" typed by a person → 12500 fils, without ever touching floating point. */
export function parseMoney(input: string, cur: string): number {
  const s = western(input.trim()), d = decimals(cur);
  const m = /^(\d{1,9})(?:\.(\d+))?$/.exec(s);
  if (!m || (m[2] ?? "").length > d) throw new UserError(`المبلغ «${input}» غير صحيح. اكتب رقمًا مثل 12.50`, `"${input}" is not a valid amount. Write a number like 12.50`);
  return Number(m[1]) * 10 ** d + Number((m[2] ?? "").padEnd(d, "0") || 0);
}

const DIAL: Record<string, string> = { JO: "962", PS: "970", SA: "966", AE: "971", EG: "20", IL: "972" };
/** Any way people write a phone → +9627… so one person is one customer. */
export function parsePhone(input: string, country: string): string {
  let s = western(input).replace(/[^\d+]/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  const cc = DIAL[country] ?? "962";
  if (!s.startsWith("+")) s = s.startsWith(cc) && s.length > 10 ? "+" + s : "+" + cc + s.replace(/^0+/, "");
  s = s.replace(/^\+(\d{2,3})0(?=5|7)/, "+$1");
  const ok = s.startsWith("+962") ? /^\+962(7[789]\d{7}|[2356]\d{7})$/ : /^\+(970|972)/.test(s) ? /^\+97[02]5\d{8}$/ : /^\+[1-9]\d{8,14}$/;
  if (!ok.test(s)) throw new UserError("رقم الهاتف غير صحيح. مثال: 0791234567", "The phone number is not valid. Example: 0791234567");
  return s;
}

export function slugify(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/[\u064B-\u0652]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "item";
}

export const uuid = z.uuid();
export function asUuid(v: string | undefined): string {
  const r = uuid.safeParse(v);
  if (!r.success) throw notFound();
  return r.data;
}
export type Form = Record<string, string>;
export const str = (f: Form, k: string, max = 200) => (f[k] ?? "").trim().slice(0, max);
export function required(f: Form, k: string, ar: string, en: string, max = 200): string {
  const v = str(f, k, max);
  if (!v) throw new UserError(`اكتب ${ar}.`, `Enter ${en}.`);
  return v;
}
export function int(v: string | undefined, min: number, max: number): number {
  const n = Number(western((v ?? "").trim() || "x"));
  if (!Number.isInteger(n) || n < min || n > max) throw new UserError(`اكتب رقمًا بين ${min} و${max}.`, `Enter a number between ${min} and ${max}.`);
  return n;
}
export function oneOf<T extends string>(v: string | undefined, list: readonly T[]): T {
  if (!list.includes(v as T)) throw new UserError("الاختيار غير صحيح.", "That choice is not valid.");
  return v as T;
}
export function day(v: string | undefined): string | null {
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) throw new UserError("التاريخ غير صحيح.", "The date is not valid.");
  return v;
}
