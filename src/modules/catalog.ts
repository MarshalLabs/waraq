import type { Db } from "../db.ts";
import { UserError, digits, parseMoney, slugify } from "../core/util.ts";
import { count, defaultLocation } from "./inventory.ts";

export const PRODUCT_LIST = `
  select p.*, c.name_ar as cat_ar, c.name_en as cat_en, c.slug as cat_slug,
         min(v.price) price, max(v.price) max_price, max(v.compare_at) compare_at, count(v.id)::int variants, min(v.id::text) first_variant,
         coalesce(sum(s.free), 0)::int free, min(v.sku) sku,
         (select round(avg(r.stars), 1)::float8 from reviews r where r.product_id = p.id and r.state = 'shown') stars, (select count(*)::int from reviews r where r.product_id = p.id and r.state = 'shown') votes
    from products p
    left join categories c on c.tenant_id = p.tenant_id and c.id = p.category_id
    join variants v on v.tenant_id = p.tenant_id and v.product_id = p.id and v.active
    left join lateral (select sum(on_hand - reserved) free from stock_levels l join locations o on o.tenant_id = l.tenant_id and o.id = l.location_id and o.is_default
                        where l.tenant_id = v.tenant_id and l.variant_id = v.id) s on true`;

export interface ProductInput { id?: string; slug?: string; name_ar: string; name_en: string; body_ar: string; body_en: string; category: string | null; status: string; featured: boolean; option_name: string; option2_name?: string; image?: string | null; specs?: Record<string, string>; gallery?: string[]; breaks?: { qty: number; off: number }[]; tint?: string | null; cut?: boolean }
export interface VariantInput { id?: string; title: string; o1?: string; o2?: string; sku: string; barcode: string | null; price: number; compare_at: number | null; qty?: number; cost?: number | null }

/** The price of one piece when this many are bought. Breaks are sorted by quantity; the last one reached applies. */
export function unitPrice(price: number, breaks: { qty: number; off: number }[] | null | undefined, qty: number): number {
  const b = (breaks ?? []).filter((k) => qty >= k.qty).at(-1);
  return b ? Math.round((price * (100 - b.off)) / 100) : price;
}
async function freeSlug(db: Db, table: "products" | "categories" | "funnels", name: string, self?: string): Promise<string> {
  const base = slugify(name);
  const taken = new Set((await db.all(`select slug from ${table} where slug like $1 || '%' and id is distinct from $2::uuid`, [base.replace(/[%_\\]/g, "\\$&"), self ?? null])).map((r) => r.slug));
  for (let i = 1; ; i++) { const s = i === 1 ? base : `${base}-${i}`; if (!taken.has(s)) return s; }
}
export { freeSlug };

export async function saveProduct(db: Db, p: ProductInput, variants: VariantInput[]): Promise<string> {
  if (!variants.length || variants.length > 100) throw new UserError("أضف سعرًا واحدًا على الأقل.", "Add at least one price.");
  let id = p.id;
  if (id) {
    const n = await db.run(
      "update products set name_ar=$2, name_en=$3, body_ar=$4, body_en=$5, category_id=$6, status=$7, featured=$8, option_name=$9, image=coalesce($10, image) where id=$1",
      [id, p.name_ar, p.name_en, p.body_ar, p.body_en, p.category, p.status, p.featured, p.option_name, p.image ?? null]);
    if (!n) throw new UserError("المنتج غير موجود.", "The product does not exist.", 404);
  } else {
    id = (await db.one("insert into products(slug, name_ar, name_en, body_ar, body_en, category_id, status, featured, option_name, image) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id",
      [await freeSlug(db, "products", p.slug ?? p.name_ar), p.name_ar, p.name_en, p.body_ar, p.body_en, p.category, p.status, p.featured, p.option_name, p.image ?? null]))!.id as string;
  }
  await db.run("update products set specs = coalesce($2, specs), gallery = coalesce($3, gallery), breaks = coalesce($4, breaks), tint = coalesce($5, tint), cut = coalesce($6, cut) where id = $1",
    [id, p.specs ? JSON.stringify(p.specs) : null, p.gallery ? JSON.stringify(p.gallery) : null, p.breaks ? JSON.stringify([...p.breaks].sort((a, b) => a.qty - b.qty)) : null, p.tint ?? null, p.cut ?? null]);
  if (p.option2_name !== undefined) await db.run("update products set option2_name = $2 where id = $1", [id, p.option2_name]);
  const pairs = variants.map((v) => `${v.o1 ?? ""}|${v.o2 ?? ""}`); if (variants.some((v) => v.o2) && new Set(pairs).size < pairs.length) throw new UserError("في خيارين متشابهين. كل لون مع مقاسه مرة وحدة.", "Two options are the same. Each pair appears once.");
  const keep: string[] = [], loc = await defaultLocation(db);
  for (const [sort, v] of variants.entries()) {
    if (v.compare_at !== null && v.compare_at <= v.price) throw new UserError("السعر قبل الخصم لازم يكون أعلى من السعر.", "The old price must be higher than the price.");
    let vid = v.id;
    try {
      if (vid) {
        const n = await db.run("update variants set title=$3, sku=coalesce(nullif($4,''),sku), barcode=$5, price=$6, compare_at=$7, sort=$8, o1=$9, o2=$10, active=true where id=$1 and product_id=$2", [vid, id, v.title, v.sku, v.barcode, v.price, v.compare_at, sort, v.o1 ?? "", v.o2 ?? ""]);
        if (!n) throw new UserError("الخيار غير موجود.", "The option does not exist.", 404);
      } else {
        vid = (await db.one("insert into variants(product_id, title, sku, barcode, price, compare_at, sort, o1, o2) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id",
          [id, v.title, v.sku || await autoSku(db), v.barcode, v.price, v.compare_at, sort, v.o1 ?? "", v.o2 ?? ""]))!.id as string;
        await db.run("insert into stock_levels(variant_id, location_id) values ($1,$2)", [vid, loc]);
      }
    } catch (e: any) {
      if (e.code === "23505") throw new UserError(`رمز المنتج أو الباركود «${v.sku || v.barcode}» مستخدم لمنتج ثاني.`, `The code or barcode "${v.sku || v.barcode}" is used by another product.`);
      throw e;
    }
    if (v.qty) await count(db, vid!, loc, v.qty, v.cost ?? 0, "رصيد افتتاحي");
    keep.push(vid!);
  }
  await db.run("update variants set active = false where product_id = $1 and not id = any($2::uuid[])", [id, keep]);
  return id;
}
async function autoSku(db: Db) {
  for (;;) {
    const n = (await db.one("insert into counters as c(name, value) values ('sku', 1001) on conflict (tenant_id, name) do update set value = c.value + 1 returning value"))!.value;
    if (!(await db.one("select 1 from variants where sku = $1", [String(n)]))) return String(n);
  }
}

// ── bring products from another platform ──
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  const t = text.replace(/^\uFEFF/, "");
  const sep = (t.split("\n")[0].match(/;/g)?.length ?? 0) > (t.split("\n")[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
// Column names used by Shopify and WooCommerce exports, plus plain Arabic and English ones.
const COLS: Record<string, string[]> = {
  group: ["handle", "parent"], name: ["title", "name", "الاسم", "اسم المنتج"], body: ["body (html)", "description", "الوصف"], price: ["variant price", "sale price", "price", "السعر", "سعر المنتج"],
  regular: ["variant compare at price", "regular price", "السعر قبل الخصم"], sku: ["variant sku", "sku", "الرمز", "رمز المنتج sku"], qty: ["variant inventory qty", "stock", "quantity", "الكمية"],
  cost: ["cost per item", "cost", "سعر التكلفة", "التكلفة"], option: ["option1 value", "attribute 1 value(s)", "الخيار"], option2: ["option2 value", "attribute 2 value(s)", "الخيار الثاني"], name1: ["option1 name", "attribute 1 name"], name2: ["option2 name", "attribute 2 name"], barcode: ["variant barcode", "gtin, upc, ean, or isbn", "barcode", "الباركود"], type: ["type"],
};
const plain = (s: string) => s.replace(/<(br|\/p|\/li|\/h\d)[^>]*>/gi, "\n").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\n{3,}/g, "\n\n").trim();

export async function importProducts(db: Db, text: string, cur: string): Promise<{ added: number; skipped: string[] }> {
  const [head, ...rows] = parseCsv(text);
  if (!head || !rows.length) throw new UserError("الملف فارغ.", "The file is empty.");
  if (rows.length > 5000) throw new UserError("الحد الأعلى 5000 سطر بالملف الواحد.", "The limit is 5,000 rows per file.");
  const h = head.map((x) => x.trim().toLowerCase()), at = (k: string) => { for (const n of COLS[k]) { const i = h.indexOf(n); if (i >= 0) return i; } return -1; };
  const col = Object.fromEntries(Object.keys(COLS).map((k) => [k, at(k)]));
  if (col.name < 0 || (col.price < 0 && col.regular < 0)) throw new UserError("ما لقينا عمود الاسم أو السعر. صدّر الملف من شوبيفاي أو ووكومرس، أو سمّ الأعمدة: الاسم، السعر.", "We couldn't find a name or price column. Use a Shopify or WooCommerce export, or name the columns: name, price.");
  const get = (r: string[], k: string) => (col[k] >= 0 ? (r[col[k]] ?? "").trim() : "");
  const groups = new Map<string, string[][]>();
  rows.forEach((r, i) => {
    const key = get(r, "group") || (get(r, "type") === "variable" ? get(r, "sku") : "") || `row${i}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  });
  let added = 0; const skipped: string[] = [];
  const num = (s: string) => { const c = digits(s).replace(/[^\d.]/g, ""); if (!c) return null; const [a, b = ""] = c.split("."); return parseMoney(`${a || 0}${b ? "." + b.slice(0, cur === "JOD" ? 3 : 2) : ""}`, cur); };
  for (const rs of groups.values()) {
    const first = rs.find((r) => get(r, "name")), name = first ? get(first, "name").slice(0, 160) : "";
    const vs: VariantInput[] = [];
    for (const r of rs) {
      const sale = num(get(r, "price")), reg = num(get(r, "regular")), price = sale ?? reg;
      if (price === null || get(r, "type") === "variable") continue; // Shopify's extra picture rows have no price
      const qty = Number(digits(get(r, "qty")).replace(/[^\d-]/g, "") || 0), o1 = get(r, "option") === "Default Title" ? "" : get(r, "option").slice(0, 40), o2 = get(r, "option2").slice(0, 40);
      vs.push({ title: [o1, o2].filter(Boolean).join("، ").slice(0, 60), ...(o2 ? { o1, o2 } : {}), sku: get(r, "sku").slice(0, 60), barcode: get(r, "barcode").replace(/^'/, "").slice(0, 40) || null, price, compare_at: reg !== null && reg > price ? reg : null, qty: Math.max(0, Math.min(99999, qty || 0)), cost: num(get(r, "cost")) });
    }
    if (!name || !vs.length) { if (name) skipped.push(name); continue; }
    const seen = new Set<string>(); for (const v of vs) { if (v.sku && (seen.has(v.sku) || (await db.one("select 1 from variants where sku = $1", [v.sku])))) v.sku = ""; seen.add(v.sku); if (v.barcode && (await db.one("select 1 from variants where barcode = $1", [v.barcode]))) v.barcode = null; }
    await saveProduct(db, { name_ar: name, name_en: "", body_ar: plain(get(first!, "body")).slice(0, 5000), body_en: "", category: null, status: "active", featured: false, option_name: vs.length > 1 ? get(first!, "name1").slice(0, 40) || "الخيار" : "", option2_name: vs.some((v) => v.o2) ? get(first!, "name2").slice(0, 40) || "الخيار الثاني" : "" }, vs.slice(0, 100));
    added++;
  }
  return { added, skipped };
}
