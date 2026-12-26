import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { config } from "../config.ts";
import { withTenant, type Db } from "../db.ts";
import { UserError } from "../core/util.ts";
import type { Section } from "../themes/index.ts";
import { CHART } from "./accounting.ts";
import { starterHome, theme } from "../themes/index.ts";

const s = (n: number) => z.string().max(n).default("");
const image = z.string().regex(/^(art:[a-z]+:\d{1,2}|[0-9a-f-]{36})$/).optional();
const titles = { title_ar: s(120), title_en: s(120) };
/** Sections are data, never HTML. A shop (or a stolen shop account) cannot put a script on a page. */
const sectionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hero"), ...titles, text_ar: s(300), text_en: s(300), button_ar: s(40), button_en: s(40), image }),
  z.object({ type: z.literal("products"), ...titles, source: z.enum(["featured", "new", "all"]), count: z.coerce.number().int().min(2).max(24) }),
  z.object({ type: z.literal("categories"), ...titles }),
  z.object({ type: z.literal("story"), ...titles, text_ar: s(2000), text_en: s(2000), image }),
  z.object({ type: z.literal("promises"), items_ar: s(1000), items_en: s(1000) }),
  z.object({ type: z.literal("banner"), ...titles, button_ar: s(40), button_en: s(40) }),
  z.object({ type: z.literal("faq"), ...titles, items_ar: s(4000), items_en: s(4000) }),
  z.object({ type: z.literal("contact"), ...titles }),
]);
export function parseSections(json: string): Section[] {
  let v: unknown; try { v = JSON.parse(json); } catch { v = null; }
  const r = z.array(sectionSchema).max(20).safeParse(v);
  if (!r.success) throw new UserError("في خانة غير صحيحة بالصفحة.", "One of the fields on this page is not valid.");
  return r.data as Section[];
}

/** Categories to start with, by what the business sells. Buyers see one only after it has a product. */
const STARTER: Record<string, [string, string][]> = {
  khayt: [["نسائي", "Women"], ["رجالي", "Men"], ["أطفال", "Kids"]], waraq: [["كتب", "Books"], ["قرطاسية", "Stationery"], ["هدايا", "Gifts"]],
  oud: [["عطور", "Perfumes"], ["بخور وعود", "Incense and oud"], ["أطقم هدايا", "Gift sets"]], rukn: [["غرف جلوس", "Living rooms"], ["غرف نوم", "Bedrooms"], ["ديكور", "Decor"]],
  nabd: [["هواتف", "Phones"], ["سماعات", "Headphones"], ["إكسسوارات", "Accessories"]], zahr: [["عناية بالبشرة", "Skin care"], ["مكياج", "Make-up"], ["عناية بالشعر", "Hair care"]],
  bunn: [["قهوة", "Coffee"], ["أدوات التحضير", "Brewing tools"], ["هدايا", "Gifts"]], khudra: [["عسل وزيوت", "Honey and oils"], ["أعشاب وبهارات", "Herbs and spices"], ["تمور ومكسرات", "Dates and nuts"]],
  laab: [["ألعاب تعليمية", "Learning toys"], ["ألعاب جماعية", "Group games"], ["مستلزمات أطفال", "Kids' supplies"]], haraka: [["أحذية", "Shoes"], ["ملابس رياضية", "Sportswear"], ["معدات", "Equipment"]],
  dahab: [["خواتم", "Rings"], ["أساور وسلاسل", "Bracelets and chains"], ["ساعات", "Watches"]], jumla: [["عدد يدوية", "Hand tools"], ["عدد كهربائية", "Power tools"], ["مستهلكات", "Supplies"]],
};
/** First-time setup of a new business: chart of accounts, main store room, home page, delivery areas. */
export async function setupTenant(db: Db, t: { name: string; country: string; currency: string; theme: string; phone?: string }) {
  const th = theme(t.theme), home = JSON.stringify(starterHome(th));
  await db.run("insert into settings(name_ar, theme, tax_name, phone, tax_bp) values ($1,$2,$3,$4,0)", [t.name, th.id, t.country === "PS" ? "ضريبة القيمة المضافة" : "ضريبة المبيعات", t.phone ?? ""]);
  await db.run("insert into locations(name, is_default) values ('المخزن الرئيسي', true)");
  for (const [code, ar, en, type] of CHART) await db.run("insert into accounts(code, name_ar, name_en, type) values ($1,$2,$3,$4)", [code, ar, en, type]);
  await db.run("insert into pages(slug, title_ar, title_en, draft, live) values ('home','الرئيسية','Home',$1,$1)", [home]);
  for (const [i, [ar, en]] of (STARTER[th.id] ?? []).entries()) await db.run("insert into categories(slug, name_ar, name_en, sort) values ($1,$2,$3,$4)", [ar.replace(/ /g, "-"), ar, en, i]);
  const u = t.currency === "JOD" ? 1000 : 100;
  const zones: [string, string, number, string][] = t.country === "PS"
    ? [["الضفة الغربية", "West Bank", 20 * u, "1-3"], ["القدس", "Jerusalem", 30 * u, "2-4"]]
    : t.country === "JO" ? [["عمّان والزرقاء", "Amman and Zarqa", 2 * u, "1-2"], ["باقي المحافظات", "Other governorates", 3 * u, "2-4"]]
      : [["داخل المدينة", "Inside the city", 5 * u, "1-3"], ["خارج المدينة", "Other cities", 8 * u, "2-5"]];
  for (const [i, z] of zones.entries()) await db.run("insert into shipping_zones(name_ar, name_en, fee, days, sort) values ($1,$2,$3,$4,$5)", [z[0], z[1], z[2], z[3], i]);
}

// Page views are counted in memory and written together every few seconds. Writing on every view would make
// all visitors of one page wait for the same row.
const seen = new Map<string, Map<string, number>>();
export function hit(tenant: string, key: string) {
  const m = seen.get(tenant) ?? new Map<string, number>(); seen.set(tenant, m); m.set(key, (m.get(key) ?? 0) + 1);
}
export async function saveHits() {
  const batch = [...seen]; seen.clear();
  for (const [tenant, m] of batch) await withTenant(tenant, null, (db) => db.run("insert into visits as v(key, hits) select * from unnest($1::text[], $2::int[]) on conflict (tenant_id, day, key) do update set hits = v.hits + excluded.hits", [[...m.keys()], [...m.values()]]))
    .catch((e) => console.error(JSON.stringify({ at: new Date().toISOString(), error: `page views not saved: ${e.message}` })));
}

// ── pictures ──
const file = (tenant: string, id: string, small: boolean) => join(config.dataDir, "media", tenant, `${id}${small ? "-s" : ""}.webp`);
export async function saveImage(db: Db, tenant: string, f: File): Promise<string> {
  if (f.size > 8 * 1024 * 1024) throw new UserError("الصورة أكبر من 8 ميجا.", "The picture is larger than 8 MB.");
  const input = Buffer.from(await f.arrayBuffer());
  const png = input.subarray(0, 4).toString("hex") === "89504e47", jpg = input.subarray(0, 3).toString("hex") === "ffd8ff", webp = input.subarray(0, 4).toString() === "RIFF" && input.subarray(8, 12).toString() === "WEBP";
  if (!png && !jpg && !webp) throw new UserError("استخدم صورة JPG أو PNG أو WebP.", "Use a JPG, PNG or WebP picture.");
  const n = (await db.one("select count(*) n from media"))!.n;
  if (n >= 5000) throw new UserError("وصلت الحد الأعلى للصور.", "You reached the picture limit.");
  let big, small;
  try {
    // Drawn again from its pixels: hidden code, GPS location and other metadata never survive.
    const img = sharp(input, { limitInputPixels: 50_000_000, failOn: "error" }).rotate();
    big = await img.clone().resize(1400, 1400, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
    small = await img.clone().resize(480, 480, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
  } catch { throw new UserError("تعذّرت قراءة الصورة.", "We couldn't read this picture."); }
  const r = (await db.one("insert into media(width, height, bytes) values ($1,$2,$3) returning id", [big.info.width, big.info.height, big.info.size]))!;
  await mkdir(join(config.dataDir, "media", tenant), { recursive: true });
  await writeFile(file(tenant, r.id, false), big.data); await writeFile(file(tenant, r.id, true), small);
  return r.id;
}
/** Asks the database first, inside the tenant, so an id from another shop is simply not found. */
export async function readImage(db: Db, tenant: string, id: string, small: boolean): Promise<Buffer | null> {
  if (!/^[0-9a-f-]{36}$/.test(id) || !(await db.one("select 1 from media where id = $1", [id]))) return null;
  return readFile(file(tenant, id, small)).catch(() => null);
}
export const dropImage = (tenant: string, id: string) => Promise.all([unlink(file(tenant, id, false)), unlink(file(tenant, id, true))]).catch(() => {});

// ── draft preview: a short-lived signed key, because the shop lives on another domain than the panel ──
const mac = (m: string) => createHmac("sha256", config.secret).update("preview:" + m).digest("base64url");
export const previewKey = (tenant: string) => { const exp = Math.floor(Date.now() / 1000) + 7200; return `${exp}.${mac(`${tenant}.${exp}`)}`; };
export function validPreview(tenant: string, key: string | undefined): boolean {
  const [exp, sig] = (key ?? "").split(".");
  if (!sig || !(Number(exp) > Date.now() / 1000)) return false;
  const a = Buffer.from(sig), b = Buffer.from(mac(`${tenant}.${exp}`));
  return a.length === b.length && timingSafeEqual(a, b);
}
