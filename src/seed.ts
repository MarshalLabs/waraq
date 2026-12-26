/** Fills a demo business with realistic, invented data through the same functions the app uses. */
import { withTenant, closeDb, iam } from "./db.ts";
import { createTenant, createUser } from "./core/auth.ts";
import { setupTenant } from "./modules/store.ts";
import { saveProduct } from "./modules/catalog.ts";
import { advance, placeOrder, sellNow, settle } from "./modules/orders.ts";
import { moveMoney, recordExpense } from "./modules/accounting.ts";
import { createPurchase, receivePurchase } from "./modules/inventory.ts";
import { config } from "./config.ts";
import pg from "pg";
import { HOMES, SHOPS } from "./themes/samples.ts";

if (config.prod) throw new Error("The demo data is not for production.");
const PW = "kahwa-sabah-1984";
let r = 7; const rnd = (n: number) => (r = (r * 48271) % 2147483647) % n; // same data every time
const people = [["سارة العبدالله", "0790000101"], ["أحمد خليل", "0790000102"], ["نور حدّاد", "0780000103"], ["ليث المصري", "0770000104"], ["رنا عودة", "0790000105"], ["خالد نمر", "0780000106"], ["هبة صالح", "0770000107"], ["يوسف طه", "0790000108"], ["دانا شاهين", "0780000109"], ["عمر الخطيب", "0790000110"]];
const EMAIL = "demo@maktabti.example", MAIN = "waraq", BUY = 0.48; // what stock costs, as a part of the selling price
let user = (await iam.one("select id from iam.users where email = $1", [EMAIL]))?.id as string | undefined;
/** One real shop per template, made the way an owner would make it. */
for (const [th, shop] of Object.entries(SHOPS).sort(([a]) => (a === MAIN ? -1 : 1))) {
  const main = th === MAIN, slug = main ? "maktabti" : shop.slug, name = shop.name[0];
  if (await iam.one("select 1 from iam.tenants where slug = $1", [slug])) { console.log(slug, "exists"); continue; }
  user ??= await createUser(EMAIL, "محمد", PW);
  const owner = user, t = await createTenant(owner, { slug, name, country: "JO", currency: "JOD" }), run = <T,>(f: (d: any) => Promise<T>) => withTenant(t, owner, f);
  await run((d) => setupTenant(d, { name, country: "JO", currency: "JOD", theme: th, phone: "0790000000" }));
  await run(async (d) => {
    await d.run("update settings set published = true, cashback_bp = 300, name_en = $1, tagline_ar = $2, tagline_en = $3, announcement_ar = $4, announcement_en = $5, transfer_note = 'كليك: KOLSHI-DEMO (مثال)'", [shop.name[1], ...shop.tagline, ...shop.note]);
    await d.run("update shipping_zones set free_over = $1", [th === "khudra" ? 20_000 : 60_000]);
    await d.run("update pages set draft = $1, live = $1 where slug = 'home'", [JSON.stringify(HOMES[th])]);
    if (main) await moveMoney(d, "capital", 1_500_000, "رأس مال البداية");
  });
  const vids: string[] = [], cost: number[] = [], cid: string[] = [];
  await run(async (d) => {
    await d.run("delete from categories");
    for (const [i, [ar, en]] of shop.cats.entries()) cid.push((await d.one("insert into categories(slug, name_ar, name_en, sort) values ($1,$2,$3,$4) returning id", [ar.replace(/ /g, "-"), ar, en, i]))!.id);
  });
  for (const p of shop.items) await run(async (d) => { // one by one, so they keep their order
      // A small sample size costs far less than the full bottle.
      const price = (o: string) => /عيّنة/.test(o) ? 4_000 : /^50 /.test(o) ? Math.round((p.price * 0.64) / 500) * 500 : p.price;
      const id = await saveProduct(d, { slug: p.slug, name_ar: p.ar, name_en: p.en, body_ar: p.body_ar, body_en: p.body_en, category: cid[p.cat], status: "active", featured: !!p.featured, option_name: p.option ?? "", image: p.image, specs: p.specs, gallery: p.gallery, breaks: p.breaks, tint: p.tint, cut: !!p.cut },
        (p.options ?? [""]).map((o, k) => ({ title: o, sku: "", barcode: null, price: price(o), compare_at: p.was ?? null, ...(main ? {} : { qty: th === "jumla" ? 400 : 6 + rnd(30) - (k === 2 && p.options!.length > 5 && rnd(4) === 0 ? 99 : 0), cost: Math.round(price(o) * BUY) }) })).map((v) => ({ ...v, qty: v.qty && v.qty < 0 ? 0 : v.qty })));
      vids.push(...(await d.all("select id from variants where product_id = $1 order by sort", [id])).map((v: any) => v.id)); cost.push(Math.round(p.price * BUY));
  });
  await run((d) => d.run("insert into discounts(code, kind, value, min_subtotal) values ('AHLAN','percent',10,10000)"));
  if (!main) { console.log(slug, "ready"); continue; }
  await run(async (d) => {
    const sup = (await d.one("insert into suppliers(name, phone) values ('دار النشر (مثال)', '') returning id"))!.id, p = await createPurchase(d, { supplier: sup, tax: 0, items: vids.map((v, i) => ({ variant_id: v, qty: i === 4 ? 9 : 28, cost: cost[i] })) }); await receivePurchase(d, p);
    await d.run(`insert into funnels(slug, layout, title_ar, title_en, pitch_ar, pitch_en, points_ar, points_en, faq_ar, faq_en, variant_id, offers, bump_variant, bump_price, upsell_variant, upsell_price, live) values ('akl','bundle','شو نطبخ اليوم؟ خلص السؤال','What do we cook today? Answered','80 طبخة بيت، مكتوبة على مقاس عيلة من خمسة، ومعظمها بأقل من ساعة.','80 home recipes, written for a family of five, most of them under an hour.','80 طبخة | مرتّبة حسب الوقت اللي عندك\nمقادير بالكاسة والملعقة | بدون ميزان\nورق بيتحمّل المطبخ | بتمسحه بفوطة','80 recipes | Sorted by the time you have\nCups and spoons | No scale needed\nPaper made for kitchens | Wipes clean','بينفع لمبتدئ؟ | نعم. كل طبخة فيها الخطوات بالترتيب وصورة.\nإذا ما عجبني؟ | افحصه قبل ما تدفع، وبترجعه مع المندوب.','Is it for beginners? | Yes. Every recipe has steps in order and a picture.\nWhat if I do not like it? | Look at it before you pay and hand it back to the courier.',$1,$2,$3,5500,$4,6900,true)`, [vids[5], JSON.stringify([{ qty: 1, price: 14000 }, { qty: 2, price: 25000 }, { qty: 3, price: 34500 }]), vids[6], vids[2]]);
  });
  const zone = (await run((d) => d.all("select id, name_ar from shipping_zones order by sort"))) as any[], fid = ((await run((d) => d.one("select id from funnels"))) as any).id, made: string[] = [];
  for (let i = 0; i < 46; i++) { const p = people[rnd(rnd(3) ? 10 : 4)], z = zone[rnd(2)], fun = i % 5 === 2; await run(async (d) => { const o = await placeOrder(d, { channel: fun ? "funnel" : "store", funnel: fun ? fid : null, payment: "cod", name: p[0], phone: "+962" + p[1].slice(1), city: z.name_ar, address: "شارع الجامعة، بناية 12 (مثال)", zone: z.id, items: fun ? [{ variant_id: vids[5], qty: 2, total: 25000 }] : [{ variant_id: vids[rnd(8)], qty: 1 + rnd(2) }, ...(rnd(2) ? [{ variant_id: vids[rnd(8)], qty: 1 }] : [])] }).catch(() => null); if (o) made.push(o.id); }); }
  for (const [i, id] of made.entries()) await run(async (d) => { const age = made.length - i; if (age <= 4) return; if (age <= 6) { await advance(d, id, "confirmed"); return; } if (i % 17 === 5) { await advance(d, id, "cancelled"); return; } await advance(d, id, "confirmed"); await advance(d, id, "shipped"); if (age <= 10) return; await advance(d, id, i % 11 === 3 ? "refused" : "delivered"); });
  await run(async (d) => { const l = await d.all("select id from orders where status = 'delivered' order by number limit 18"); await settle(d, l.map((x: any) => x.id), 32_000, "1000"); for (const [a, v, m] of [["6020", 45_000, "إعلان انستغرام"], ["6030", 12_500, "كرتون وتغليف"], ["6000", 60_000, "إيجار المخزن"]] as const) await recordExpense(d, { account: a, from: "1000", amount: v, memo: m, day: null }); for (let i = 0; i < 4; i++) await sellNow(d, [{ variant_id: vids[rnd(8)], qty: 1 }], null, "", 0);
    const k = await d.all("select id from customers order by name limit 4"); await d.run("insert into activities(customer_id, kind, body) values ($1,'note','بتحب كتب عمر 6 سنوات، وبتطلب آخر الشهر.')", [k[0].id]); await d.run("insert into tasks(customer_id, title, due) values ($1,'أتصل بخصوص طلب الروضة', current_date)", [k[1].id]); await d.run("insert into deals(customer_id, title, amount, stage) values ($1,'100 كتاب لروضة',380000,'offer'),($2,'هدايا نهاية الفصل',150000,'talking'),($3,'ركن قراءة لمدرسة',620000,'new')", [k[1].id, k[2].id, k[3].id]); await d.run("insert into visits(key, hits) values ('home',412),('product',268),('cart',74),('checkout',61),($1,143) on conflict do nothing", ["f:" + fid]); });
  // Spread the demo orders over the last two weeks. Only the owner login can rewrite dates.
  const o = new pg.Client({ connectionString: process.env.DATABASE_OWNER_URL }); await o.connect(); await o.query("begin"); await o.query("select set_config('app.tenant_id',$1,true)", [t]); await o.query("update orders set created_at = now() - make_interval(hours => ((select max(number) from orders) - number)::int * 7) - interval '20 minutes'"); await o.query("commit"); await o.end();
  console.log(`${slug}: ${EMAIL} / ${PW}`);
}
await closeDb();
