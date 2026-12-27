/** Sample reviews, offers, left baskets, couriers and staff for the demo shops. Every reviewer carries the word «مثال», because no real person wrote these. */
import pg from "pg";
import { config } from "./config.ts";
import { closeDb, iam, withTenant, type Db } from "./db.ts";
import { saveProduct, type VariantInput } from "./modules/catalog.ts";
import { addReview, keepBasket, waitFor } from "./modules/reach.ts";
import { advance, placeOrder } from "./modules/orders.ts";
import { giveAdvance, paySalaries } from "./modules/staff.ts";
import { today } from "./modules/orders.ts";

if (config.prod) throw new Error("The demo data is not for production.");
const WHO = [["سارة العبدالله", "+962790000101"], ["أحمد خليل", "+962790000102"], ["نور حدّاد", "+962780000103"], ["ليث المصري", "+962770000104"], ["رنا عودة", "+962790000105"], ["خالد نمر", "+962780000106"], ["هبة صالح", "+962770000107"], ["يوسف طه", "+962790000108"], ["دانا شاهين", "+962780000109"]];
const SAY: Record<string, [number, string][]> = {
  oud: [[5, "ريحته ثابتة للّيل، وكل ما ألبسه حدا بيسألني شو حاطط."], [5, "طلبت العيّنة أول، وبعد يومين طلبت الحجم الكبير."], [4, "العطر فخم. بس كنت بتمنى العلبة تكون أكبر."], [5, "أهديته لأبوي وصار ما يغيّره."]],
  rukn: [[5, "وصلت مغلّفة منيح، والتركيب أخذ ربع ساعة."], [5, "اللون مثل الصورة بالزبط. رتّبت الصالون عليها."], [4, "مريحة وحلوة. التوصيل تأخر يوم عن الموعد."], [5, "المقاسات المكتوبة بالصفحة وفّرت علي وجع راس."]],
  waraq: [[5, "بنتي بتطلب أقراه كل ليلة. الرسومات بتجنّن."], [5, "الورق سميك والحروف كبيرة، مناسب لعمر 5 سنين."], [4, "القصة حلوة وقصيرة. يا ريت في جزء ثاني."], [5, "طلبته لابن أختي وصار كتابه المفضّل."], [3, "حلو بس وصلني طرف الغلاف مثني."]],
  bunn: [[5, "ريحة البن عبّت البيت أول ما فتحت الكيس."], [5, "تاريخ التحميص مكتوب، وكان قبل ثلاث أيام بس."], [4, "ناعم ومتوازن. بحبه أغمق شوي."]],
  dahab: [[5, "دقيق وأنعم من الصورة. العلبة لحالها هدية."], [5, "طلبت المقاس من الأداة اللي بالصفحة وطلع مزبوط."], [4, "حلو كثير، بس السلسلة أقصر مما توقعت."]],
  khudra: [[5, "البندورة وصلت مثل ما بختارها بإيدي."], [5, "طلبت الصبح ووصل قبل الغدا."], [4, "كله طازة. نقصتني حبة أفوكادو ورجّعولي حقها."]],
  jumla: [[5, "السعر واضح حسب الكمية، ما احتجت أتصل أسأل."], [4, "طلبنا 200 قطعة ووصلوا بيومين."], [5, "صار إلنا ثالث طلب للمطعم. نفس الجودة."]],
  haraka: [[5, "خفيف كثير. ركضت فيه 10 كيلو من أول يوم."], [5, "المقاس مزبوط على الجدول."], [4, "مريح، بس بده يومين ليتعوّد عليه رجلك."], [3, "حلو، بس اللون أغمق من الصورة شوي."]],
  zayy: [[5, "لبسته بعرس وكل البنات سألوني من وين."], [5, "نسّقت الطقم كله من الصفحة وطلع لايق."], [4, "الجلد ناعم. خذوا نص مقاس أكبر."]],
  hala: [[5, "اخترت الحبات وحدة وحدة لأمي. فرحت كثير."], [5, "وصلت باردة ومرتّبة مثل الصورة."], [4, "طعمها بيجنّن. كنت بتمنى علبة أكبر."]],
  subh: [[5, "بشرتي حساسة وما هيّجها. صرت على الثانية."], [4, "خفيف وبيمتص بسرعة. الريحة قوية شوي."], [5, "الروتين المكتوب بالصفحة سهّل علي الترتيب."]],
  jihaz: [[5, "العزل ممتاز بالمكتب، والبطارية بتضل أسبوع."], [5, "المقارنة بالصفحة ساعدتني أختار."], [4, "الصوت نظيف. الحجم أكبر مما توقعت."]],
};
const REPLY = "شكرًا إلك. رجّعنالك نص المبلغ، والقطعة الجاي هدية.";
const days = (n: number) => new Date(Date.now() - n * 864e5).toISOString();

export async function growth(t: string, owner: string, th: string) {
  const main = th === "waraq", run = <T,>(f: (d: Db) => Promise<T>) => withTenant(t, owner, f);
  if (await run((d) => d.one("select 1 from offers"))) return false;
  const made: string[] = [], old: [string, number][] = [];
  await run(async (d) => {
    // Two choices on one product: fabric with size, size with width, color with plug.
    const two: Record<string, [string, string, string, string[], string[], number]> = { rukn: ["sofa", "القماش", "المقاس", ["بيج", "رمادي", "زيتي"], ["مقعدين", "3 مقاعد"], 85_000], haraka: ["white", "المقاس", "العرض", ["40", "41", "42", "43", "44", "45"], ["عادي", "عريض"], 0], jihaz: ["over", "اللون", "الوصلة", ["أسود", "أبيض", "كحلي"], ["USB-C", "Lightning"], 0] }, w = two[th];
    if (w) {
      const [slug, a, b, l, m, more] = w, p = (await d.one("select * from products where slug = $1", [slug]))!, vs = await d.all("select * from variants where product_id = $1 and active order by sort", [p.id]);
      const list: VariantInput[] = l.flatMap((x, i) => m.map((y, k) => { const was = k === 0 ? vs.find((v) => v.title === x) ?? (i === 0 ? vs[0] : undefined) : undefined; return { id: was?.id, title: `${x} / ${y}`, o1: x, o2: y, sku: was?.sku ?? "", barcode: null, price: vs[0].price + k * more, compare_at: vs[0].compare_at, ...(was ? {} : { qty: (i * 3 + k * 5) % 7 === 5 ? 0 : 4 + ((i + k) % 5), cost: Math.round(vs[0].price * 0.48) }) }; }));
      await saveProduct(d, { id: p.id, name_ar: p.name_ar, name_en: p.name_en, body_ar: p.body_ar, body_en: p.body_en, category: p.category_id, status: p.status, featured: p.featured, option_name: a, option2_name: b, image: p.image }, list);
    }
    const [o1, o2] = main || ["hala", "zayy", "subh"].includes(th) ? [["اشترِ 2 وخذ 1 ببلاش", "Buy 2, get 1 free", "bxgy", 2, 1, 0, "percent", 100], ["توصيل مجاني فوق 25 د.أ", "Free delivery above 25 JOD", "spend", 0, 0, 25_000, "ship", 0]] : [["خصم 10% فوق 50 د.أ", "10% off above 50 JOD", "spend", 0, 0, 50_000, "percent", 10], ["القطعة الثانية بنص السعر", "Second piece at half price", "bxgy", 1, 1, 0, "percent", 50]];
    for (const [i, o] of [o1, o2].entries()) await d.run("insert into offers(name_ar, name_en, kind, buy, give, min_spend, reward, value, active) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)", [...o, i === 0 || main]);
  });
  const vs = await run((d) => d.all("select distinct on (p.created_at, p.id) v.id, p.id pid, v.price from products p join variants v on v.product_id = p.id join stock_levels l on l.variant_id = v.id where v.active and l.on_hand - l.reserved > 3 order by p.created_at, p.id, v.sort")), zone = (await run((d) => d.one("select id, name_ar from shipping_zones order by sort limit 1")))!, say = SAY[th];
  // Every shop gets a few delivered orders, and each brings a review for what was in it.
  for (let i = 0; i < Math.min(vs.length * 2, 14); i++) await run(async (d) => {
    const v = vs[i % Math.min(vs.length, 6)], k = WHO[i % WHO.length], o = await placeOrder(d, { channel: "store", payment: "cod", name: k[0], phone: k[1], city: zone.name_ar, address: "شارع الجامعة، بناية 12 (مثال)", zone: zone.id, items: [{ variant_id: v.id, qty: 1 }] }).catch(() => null); if (!o) return;
    for (const s of ["confirmed", "shipped", "delivered"] as const) await advance(d, o.id, s); made.push(o.id); old.push([o.id, 16 + i * 2]);
    const [stars, body] = say[(i + Math.floor(i / 6)) % say.length]; await addReview(d, o.token, v.pid, { stars, body });
    await d.run("update reviews set name = name || ' (مثال)', created_at = $2, reply = $3 where order_id = $1", [o.id, days(13 + i * 2), stars === 3 ? REPLY : ""]);
  });
  if (main) await run(async (d) => {
    await d.run("insert into couriers(name, phone, track) values ('توصيل عمّان (مثال)', '+962790000201', 'https://courier.example/track?no={}'), ('سريع المحافظات (مثال)', '+962790000202', '')");
    const y = await d.all("select id from couriers order by name"), src = [["instagram", "فيديو الهدية"], ["instagram", "صورة العيد"], ["facebook", "إعلان الأمهات"], ["tiktok", "قراءة قبل النوم"], ["", ""], ["google", ""]], os = await d.all("select id, number, status from orders where channel in ('store','funnel') order by number");
    for (const [i, o] of os.entries()) { const s = src[(i * 5 + (o.status === "refused" ? 3 : 0)) % 6]; await d.run("update orders set source = $2, medium = $3, campaign = $4 where id = $1", [o.id, s[0], s[1] ? "paid" : "", s[1]]); if (["shipped", "delivered", "refused"].includes(o.status)) await d.run("update orders set courier_id = $2, waybill = $3 where id = $1", [o.id, y[i % 3 ? 0 : 1].id, `JO${10_400 + i * 7}`]); }
    const two = (n: number) => vs.slice(n, n + 2).map((v, i) => ({ v: v.id as string, q: i ? 1 : 2 }));
    for (const [i, k] of [["لينا حمدان", "+962790000301"], ["", "+962780000302"], ["معن الزعبي", "+962770000303"], ["عبير منصور", "+962790000304"]].entries()) { const l = two(i); await keepBasket(d, { phone: k[1], name: k[0], lines: l, total: l.reduce((a, x) => a + x.q * vs.find((v) => v.id === x.v)!.price, 0) }); await d.run("update baskets set updated_at = now() - make_interval(hours => $2), told_at = $3 where phone = $1", [k[1], 2 + i * 9, i === 2 ? days(0.6) : null]); }
    const o = await placeOrder(d, { channel: "store", payment: "cod", name: "روان شهاب", phone: "+962790000305", city: zone.name_ar, address: "شارع الجامعة، بناية 12 (مثال)", zone: zone.id, items: two(3).map((x) => ({ variant_id: x.v, qty: x.q })) }); await keepBasket(d, { phone: "+962790000305", name: "روان شهاب", lines: two(3), total: o.total }); await d.run("update baskets set told_at = now(), order_id = $1 where phone = '+962790000305'", [o.id]); for (const s of ["confirmed", "shipped"] as const) await advance(d, o.id, s); old.push([o.id, 2]);
    for (const [n, job, pay] of [["هديل", "تغليف وتجهيز", 320_000], ["عمر", "خدمة الزبائن", 380_000], ["سامر", "سائق", 290_000]] as const) await d.run("insert into staff(name, job, salary, started) values ($1,$2,$3,current_date - 200)", [`${n} (مثال)`, job, pay]);
    const l = await d.all("select id, name from staff order by name"), last = new Date(Date.UTC(+today().slice(0, 4), +today().slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
    await paySalaries(d, last, "1000", [{ staff: l[0].id, extra: 25_000, cut: 0, advance: 0 }]); await giveAdvance(d, l[1].id, 40_000, "1000");
    for (let i = 1; i < 14; i++) await d.run("insert into visits(day, key, hits) values (current_date - $1::int, 'product', $2), (current_date - $1::int, 'cart', $3), (current_date - $1::int, 'checkout', $4), (current_date - $1::int, 'home', $5) on conflict do nothing", [i, 34 + ((i * 17) % 23), 11 + ((i * 5) % 7), 7 + ((i * 3) % 4), 50 + ((i * 13) % 31)]);
  });
  // Somebody waits for whatever is sold out.
  await run(async (d) => { const out = await d.all("select v.id from variants v join stock_levels l on l.variant_id = v.id where v.active group by v.tenant_id, v.id having max(l.on_hand - l.reserved) <= 0 limit 3"); for (const [i, v] of out.entries()) for (const k of WHO.slice(i, i + 3 - i)) await waitFor(d, v.id, k[1]); });
  // Only the owner login can rewrite dates.
  const c = new pg.Client({ connectionString: process.env.DATABASE_OWNER_URL }); await c.connect();
  try { await c.query("begin"); await c.query("select set_config('app.tenant_id',$1,true)", [t]); for (const [id, n] of old) await c.query("update orders set created_at = now() - make_interval(days => $2), updated_at = now() - make_interval(days => $2) where id = $1", [id, Math.floor(n)]); await c.query("commit"); } finally { await c.end(); }
  return true;
}
if (process.argv[1]?.endsWith("seed-growth.ts")) {
  const u = (await iam.one("select id from iam.users where email = 'demo@maktabti.example'"))!.id;
  for (const t of await iam.all("select t.id, t.slug from iam.tenants t join iam.memberships m on m.tenant_id = t.id where m.user_id = $1 order by t.slug", [u])) { const th = (await withTenant(t.id, u, (d) => d.one("select theme from settings")))!.theme; console.log(t.slug, (await growth(t.id, u, th)) ? "ready" : "already there"); }
  await closeDb();
}
