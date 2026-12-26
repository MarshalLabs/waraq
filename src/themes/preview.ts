/** Sample products shaped like database rows, so a template can be seen full before the owner has added anything. */
import type { Row } from "../db.ts";
import { decimals } from "../core/util.ts";
import { SHOPS } from "./samples.ts";

const id = (n: number, k = 0) => `00000000-0000-4000-8000-${String(n * 100 + k).padStart(12, "0")}`;
export function sampleRows(theme: string, currency: string): { list: Row[]; cats: Row[]; vars: Map<string, Row[]> } {
  const s = SHOPS[theme], unit = 10 ** decimals(currency) / 1000, vars = new Map<string, Row[]>();
  const cats = s.cats.map(([ar, en], i) => ({ id: id(900, i), slug: ar.replace(/ /g, "-"), name_ar: ar, name_en: en, image: s.items.find((p) => p.cat === i)?.image }));
  const list = s.items.map((p, i): Row => {
    const price = Math.round(p.price * unit), old = p.was ? Math.round(p.was * unit) : null, opts = p.options ?? [""];
    const vs = opts.map((title, k): Row => ({ id: id(i + 1, k), title, price, compare_at: old, free: 20, low_stock: 3, sku: `${1001 + i}`, active: true }));
    vars.set(id(i + 1), vs);
    return { ...p, id: id(i + 1), slug: p.slug, name_ar: p.ar, name_en: p.en, price, max_price: price, compare_at: old, variants: opts.length, first_variant: vs[0].id, free: 40, sku: vs[0].sku, gallery: p.gallery ?? [], breaks: p.breaks ?? [], cut: !!p.cut, tint: p.tint ?? null, option_name: p.option ?? "", category_id: cats[p.cat].id, cat_ar: cats[p.cat].name_ar, cat_en: cats[p.cat].name_en, cat_slug: cats[p.cat].slug };
  });
  return { list, cats, vars };
}
