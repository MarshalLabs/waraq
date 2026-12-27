import test, { after } from "node:test";
import assert from "node:assert/strict";
import { Browser, addProduct, app, checkBooks, closeDb, iam, openShop, order, phone, publish, withTenant, zone, type Shop } from "./helper.ts";
const { answerWith } = await import("../src/core/net.ts"), { work } = await import("../src/modules/outbox.ts"), { bestDeal } = await import("../src/modules/offers.ts");
after(async () => { answerWith(null); await closeDb(); });

const go = async (s: Shop, id: string, ...to: string[]) => { for (const x of to) { const r = await s.b.post(`/app/orders/${id}/to`, { to: x }); assert.equal(r.status, 200, r.error); } };
const last = (s: Shop) => s.db((d) => d.one("select * from orders order by number desc limit 1"));
const offer = async (s: Shop, f: Record<string, any>) => { const r = await s.b.post("/app/offers", f); assert.equal(r.status, 200, r.error); };
const sound = async (s: Shop) => { const k = await checkBooks(s); assert.ok(k.balanced && k.stockMatches && k.countsMatch, JSON.stringify(k)); return k; };

test("offer: buy 2 get 1 takes the cheapest piece off, by itself, and the order remembers it", async () => {
  const s = await openShop(), a = await addProduct(s, { price: "10" }), b = await addProduct(s, { price: "6" }); await publish(s); await offer(s, { kind: "bxgy", buy: 2, give: 1, value: 100 });
  const r = await order(s, [[a.v, 2], [b.v, 1]]); assert.equal(r.status, 200, r.error); const o = await last(s);
  assert.equal(o.subtotal, 26000); assert.equal(o.discount, 6000); assert.ok(o.offer_id && o.offer_name); assert.equal(o.discount_code, null);
  await go(s, o.id, "confirmed", "shipped", "delivered"); await sound(s);
});
test("offer and code never add up: the buyer gets the one that saves more, in 500 random baskets", () => {
  let k = 11; const rnd = (n: number) => (k = (k * 48271) % 2147483647) % n;
  for (let i = 0; i < 500; i++) {
    const basket = Array.from({ length: 1 + rnd(4) }, () => { const unit = 500 * (1 + rnd(40)), qty = 1 + rnd(5); return { unit, qty, total: unit * qty, category_id: null } as any; }), sum = basket.reduce((x, p) => x + p.total, 0);
    const o = [{ id: "1", kind: "bxgy", category_id: null, buy: 1 + rnd(3), give: 1 + rnd(2), min_spend: 0, reward: "percent", value: 1 + rnd(100) }, { id: "2", kind: "spend", category_id: null, buy: 0, give: 0, min_spend: rnd(60) * 1000 + 1, reward: "amount", value: 1000 + rnd(90) * 1000 }] as any, code = { code: "X", kind: "percent", value: 1 + rnd(50), min_subtotal: 0 } as any, z = { fee: 2000, free_over: null } as any;
    const both = bestDeal(basket, o, code, z), off = bestDeal(basket, o, null, z), only = bestDeal(basket, [], code, z), pay = (d: any) => sum - d.off + d.shipping;
    assert.ok(both.off >= 0 && both.off <= sum); assert.equal(pay(both), Math.min(pay(off), pay(only)));
    assert.ok(!(both.offer && both.code), "one saving only");
  }
});
test("offer: free delivery above a sum counts only when it is reached, and a stopped or ended one does nothing", async () => {
  const s = await openShop(), a = await addProduct(s, { price: "10" }); await publish(s); await s.db((d) => d.run("update shipping_zones set free_over = null")); await offer(s, { kind: "spend", min: "20", reward: "ship" });
  await order(s, [[a.v, 1]]); assert.ok((await last(s)).shipping > 0); await order(s, [[a.v, 2]]); assert.equal((await last(s)).shipping, 0);
  const id = (await s.db((d) => d.one("select id from offers"))).id; await s.b.post(`/app/offers/${id}`, {}); await order(s, [[a.v, 2]]); assert.ok((await last(s)).shipping > 0);
  await s.b.post(`/app/offers/${id}`, {}); await s.db((d) => d.run("update offers set ends_on = current_date - 3")); await order(s, [[a.v, 2]]); assert.ok((await last(s)).shipping > 0);
  for (const bad of [{ kind: "sale", value: 0 }, { kind: "sale", value: 101 }, { kind: "bxgy", buy: 0, give: 1, value: 50 }, { kind: "spend", min: "-5", reward: "ship" }, { kind: "x" }]) assert.notEqual((await s.b.post("/app/offers", bad)).status, 200);
});
test("left basket: kept at the form, opened from its link, and counted as won back when it becomes an order", async () => {
  const s = await openShop(), a = await addProduct(s, { price: "10" }); await publish(s); const b = new Browser(), tel = phone(); await b.post(`/s/${s.slug}/cart`, { variant: a.v, qty: 2 });
  assert.equal((await b.post(`/s/${s.slug}/checkout/keep`, { phone: tel, name: "Lina" })).body.ok, true); assert.ok(!(await s.b.get("/app/left")).text.includes("Lina"), "20 minutes have not passed");
  await s.db((d) => d.run("update baskets set updated_at = now() - interval '1 hour'")); const page = (await s.b.get("/app/left")).text; assert.ok(page.includes("Lina") && page.includes("%2Fback%2F"));
  const { id, token } = await s.db((d) => d.one("select id, token from baskets")); assert.equal((await s.b.post(`/app/left/${id}/told`, {})).status, 200);
  const other = new Browser(); await other.get(`/s/${s.slug}/back/${token}`); assert.ok((await other.get(`/s/${s.slug}/cart`)).text.includes("20 ")); assert.ok(!(await other.get(`/s/${s.slug}/cart`)).text.includes("Lina"), "the link shows nothing about the person");
  const r = await other.post(`/s/${s.slug}/checkout`, { name: "Lina", phone: tel, address: "Street 1", zone: await zone(s), payment: "cod" }); assert.equal(r.status, 200, r.error); const w = await s.db((d) => d.one("select order_id from baskets")); assert.equal(w.order_id, (await last(s)).id);
});
test("left basket: an order without a message leaves nothing behind, and a wrong token opens nothing", async () => {
  const s = await openShop(), a = await addProduct(s); await publish(s); const b = new Browser(), tel = phone(); await b.post(`/s/${s.slug}/cart`, { variant: a.v, qty: 1 }); await b.post(`/s/${s.slug}/checkout/keep`, { phone: tel });
  await b.post(`/s/${s.slug}/checkout`, { name: "Buyer", phone: tel, address: "Street 1", zone: await zone(s), payment: "cod" }); assert.equal((await s.db((d) => d.one("select count(*)::int n from baskets"))).n, 0);
  const c = new Browser(); await c.get(`/s/${s.slug}/back/nothing`); assert.ok(!(await c.get(`/s/${s.slug}/cart`)).text.includes(a.v));
});
test("review: only after delivery, only for what was bought, once, and the owner can read it first", async () => {
  const s = await openShop(), a = await addProduct(s), x = await addProduct(s); await publish(s); await order(s, [[a.v, 1]]); const o = await last(s), b = new Browser(), say = (p: string, stars: any = 5, body = "Good") => b.post(`/s/${s.slug}/order/${o.token}/review`, { product: p, stars, body });
  assert.notEqual((await say(a.p)).status, 200); await go(s, o.id, "confirmed", "shipped", "delivered"); assert.notEqual((await say(x.p)).status, 200, "not in the order"); for (const n of [0, 6, "x"]) assert.notEqual((await say(a.p, n)).status, 200);
  assert.equal((await say(a.p, 4, "<b>Nice</b>")).status, 200); assert.notEqual((await say(a.p)).status, 200, "once"); const page = async () => (await new Browser().get(`/s/${s.slug}/p/${encodeURIComponent(a.slug)}`)).text; const t = await page(); assert.ok(t.includes("&lt;b&gt;Nice") && !t.includes("<b>Nice"));
  const id = (await s.db((d) => d.one("select id from reviews"))).id; await s.b.post(`/app/reviews/${id}`, { do: "reply", reply: "Thank you" }); assert.ok((await page()).includes("Thank you")); await s.b.post(`/app/reviews/${id}`, { do: "hide" }); assert.ok(!(await page()).includes("Nice"));
  await s.b.post("/app/reviews", { wait: 1 }); await order(s, [[x.v, 1]]); const o2 = await last(s); await go(s, o2.id, "confirmed", "shipped", "delivered"); await b.post(`/s/${s.slug}/order/${o2.token}/review`, { product: x.p, stars: 5, body: "Secret" }); assert.equal((await s.db((d) => d.one("select state from reviews where body = 'Secret'"))).state, "waiting");
});
test("two options: every pair has its own stock, the old rows keep theirs, and a sold-out pair takes a number", async () => {
  const s = await openShop(); const f: Record<string, any> = { name_ar: "Shoe", option_name: "Color", option2_name: "Size" }; let i = 0; for (const c of ["Black", "White"]) for (const z of ["41", "42"]) { Object.assign(f, { [`v${i}_title`]: `${c} / ${z}`, [`v${i}_o1`]: c, [`v${i}_o2`]: z, [`v${i}_price`]: "10", [`v${i}_qty`]: i === 3 ? 0 : 2, [`v${i}_cost`]: "4" }); i++; }
  assert.equal((await s.b.post("/app/products/new", f)).status, 200); const p = await s.db((d) => d.one("select id, slug from products")), vs = await s.db((d) => d.all("select * from variants order by sort")); assert.equal(vs.length, 4); await publish(s);
  const b = new Browser(); assert.equal((await b.post(`/s/${s.slug}/cart`, { product: p.id, o1: "White", o2: "41", qty: 1 })).status, 200); assert.ok((await b.get(`/s/${s.slug}/cart`)).text.includes("White / 41")); assert.notEqual((await b.post(`/s/${s.slug}/cart`, { product: p.id, o1: "White", o2: "42", qty: 1 })).status, 200); assert.notEqual((await b.post(`/s/${s.slug}/cart`, { product: p.id, o1: "Red", o2: "42", qty: 1 })).status, 200);
  assert.notEqual((await b.post(`/s/${s.slug}/wait`, { product: p.id, o1: "White", o2: "41", phone: phone() })).status, 200, "it is available"); const tel = phone(); for (let n = 0; n < 2; n++) assert.equal((await b.post(`/s/${s.slug}/wait`, { product: p.id, o1: "White", o2: "42", phone: tel })).status, 200); assert.equal((await s.db((d) => d.one("select count(*)::int n from waiters"))).n, 1);
  const again = { ...f, ...Object.fromEntries(vs.map((v: any, n: number) => [`v${n}_id`, v.id])) }; for (let n = 0; n < 4; n++) delete again[`v${n}_qty`]; assert.equal((await s.b.post(`/app/products/${p.id}`, again)).status, 200); const now = await s.db((d) => d.all("select id, o1, o2 from variants where active order by sort")); assert.deepEqual(now.map((v: any) => [v.id, v.o1, v.o2]), vs.map((v: any) => [v.id, v.o1, v.o2])); assert.ok((await s.b.get("/app/waiting")).text.includes("White / 42"));
  again.v1_o2 = "41"; assert.notEqual((await s.b.post(`/app/products/${p.id}`, again)).status, 200, "the same pair twice");
});
test("part of an order comes back: money, tax, stock and the credit note agree, and the rest can still come back", async () => {
  const s = await openShop(), a = await addProduct(s, { price: "10", qty: 10, cost: "4" }), b = await addProduct(s, { price: "7", qty: 10, cost: "3" }); await publish(s); await s.db((d) => d.run("update settings set tax_bp = 1600, tax_inclusive = true")); await order(s, [[a.v, 3], [b.v, 1]]); const o = await last(s), l = await s.db((d) => d.all("select id, variant_id from order_items where order_id = $1", [o.id])), i = l.find((x: any) => x.variant_id === a.v).id, stock = () => s.db((d) => d.one("select on_hand from stock_levels where variant_id = $1", [a.v])).then((r: any) => r.on_hand);
  const back = (n: number, shelf = 1) => s.b.post(`/app/orders/${o.id}/part`, { [`b_${i}`]: n, ...(shelf ? { shelf } : {}) }); assert.notEqual((await back(1)).status, 200, "not delivered yet"); await go(s, o.id, "confirmed", "shipped", "delivered"); assert.equal(await stock(), 7);
  assert.notEqual((await back(4)).status, 200, "more than was bought"); assert.equal((await back(1)).status, 200); assert.equal(await stock(), 8); assert.equal((await last(s)).returned, 10000); let k = await sound(s); assert.equal(k.courier, o.total - 10000);
  assert.equal((await back(1, 0)).status, 200); assert.equal(await stock(), 8, "broken pieces stay off the shelf"); await sound(s); assert.equal((await s.db((d) => d.one("select count(*)::int n from credit_notes"))).n, 2);
  assert.equal((await s.b.post("/app/orders/settle", { ids: o.id, fee: "2", to: "1000" })).status, 200); k = await sound(s); assert.equal(k.courier, 0); assert.equal(k.cash, o.total - 20000 - 2000);
  await go(s, o.id, "returned"); k = await sound(s); assert.equal(await stock(), 9); assert.equal(k.cash, -2000, "only the courier's fee is lost");
});
test("salaries: extra, deduction and advance land in the books, and nobody is paid twice for a month", async () => {
  const s = await openShop(); await s.b.post("/app/money/move", { kind: "capital", amount: "2000" }); assert.equal((await s.b.post("/app/staff", { name: "Omar", salary: "300" })).status, 200); const id = (await s.db((d) => d.one("select id from staff"))).id, m = new Date().toISOString().slice(0, 7), g = (a: string) => s.db((d) => d.one("select coalesce(sum(debit - credit),0)::bigint n from journal_lines where account = $1", [a])).then((r: any) => r.n), was = await g("1000");
  assert.equal((await s.b.post(`/app/staff/${id}/advance`, { amount: "50", from: "1000" })).status, 200); assert.equal(await g("1120"), 50000);
  const pay = { month: m, from: "1000", [`p_${id}`]: 1, [`extra_${id}`]: "20", [`cut_${id}`]: "10", [`adv_${id}`]: "30" }; assert.notEqual((await s.b.post("/app/staff/pay", { ...pay, [`adv_${id}`]: "60" })).status, 200, "more than was taken"); const two = await Promise.all([s.b.post("/app/staff/pay", pay), s.b.post("/app/staff/pay", pay)]); assert.deepEqual(two.map((r) => r.status === 200).sort(), [false, true]);
  assert.equal(await g("6010"), 310000); assert.equal(await g("1120"), 20000); assert.equal(was - (await g("1000")), 330000); assert.ok((await checkBooks(s)).balanced);
  await assert.rejects(s.db((d) => d.run("update payslips set net = 1")), "a slip cannot be changed");
});
test("ads: a sale is told only for people who came from that ad, only after they accept, and the phone is never sent as it is", async () => {
  const s = await openShop(), a = await addProduct(s); await publish(s); const sent: { url: string; body: any }[] = []; answerWith(async (url: string, body: any) => { sent.push({ url, body }); return { status: 200, json: { events_received: 1 }, text: "{}" }; });
  assert.equal((await s.b.post("/app/settings/links/meta", { pixel: "1234567890", secret: "EAAB-test-token", when: "delivered", live: 1 })).status, 200); assert.ok(!(await s.b.get("/app/ads")).text.includes("EAAB-test-token"));
  const b = new Browser(); await b.get(`/s/${s.slug}/?utm_source=facebook&utm_campaign=gift&fbclid=abc123`); const tel = phone(); await order(s, [[a.v, 1]], { phone: tel }, b); const o = await last(s); assert.equal(o.source, "facebook"); assert.equal(o.campaign, "gift"); await order(s, [[a.v, 1]]); const plain = await last(s); assert.equal(plain.source, "");
  await go(s, o.id, "confirmed", "shipped"); await work(20, s.id); assert.equal(sent.filter((x) => x.url.includes("1234567890")).length, 0, "nothing before delivery"); await go(s, o.id, "delivered"); await go(s, plain.id, "confirmed", "shipped", "delivered"); await work(20, s.id); const l = sent.filter((x) => x.url.includes("1234567890")); assert.equal(l.length, 1); const t = JSON.stringify(l[0].body); assert.ok(t.includes("Purchase") && !t.includes(tel.slice(1)) && !t.includes("Buyer")); answerWith(null);
});
test("reports: the profit they show is the profit in the books, also after a partial return", async () => {
  const s = await openShop(), a = await addProduct(s, { price: "10", cost: "4" }); await publish(s); await order(s, [[a.v, 3]]); const o = await last(s); await go(s, o.id, "confirmed", "shipped", "delivered"); const i = (await s.db((d) => d.one("select id from order_items"))).id; await s.b.post(`/app/orders/${o.id}/part`, { [`b_${i}`]: 1, shelf: 1 });
  const { report } = await import("../src/modules/reports.ts"), { profitAndLoss } = await import("../src/modules/accounting.ts"), day = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10), r = await s.db((d) => report(d, day, day)), pl = await s.db((d) => profitAndLoss(d, null, null)); assert.equal(r.sources[0].gain, pl.profit); assert.equal(r.products[0].sold, 2); assert.equal(r.products[0].gain, 12000);
  const c = await s.b.get("/app/reports/products.csv?d=7"); assert.equal(c.status, 200); assert.ok(c.text.includes("12.000")); assert.notEqual((await s.b.get("/app/reports/secrets.csv")).status, 200); assert.equal((await s.b.get("/app/reports")).status, 200);
});
test("all prices: saved together or not at all", async () => {
  const s = await openShop(), a = await addProduct(s, { price: "10" }), b = await addProduct(s, { price: "8" }), f = { [`p_${a.v}`]: "9", [`o_${a.v}`]: "10", [`l_${a.v}`]: 2, [`p_${b.v}`]: "8", [`o_${b.v}`]: "7", [`l_${b.v}`]: 2 }, price = (v: string) => s.db((d) => d.one("select price, compare_at from variants where id = $1", [v]));
  assert.notEqual((await s.b.post("/app/products/prices", f)).status, 200); assert.equal((await price(a.v)).price, 10000); f[`o_${b.v}`] = ""; assert.equal((await s.b.post("/app/products/prices", f)).status, 200); assert.deepEqual([(await price(a.v)).price, (await price(a.v)).compare_at], [9000, 10000]);
});
test("courier: chosen when the order leaves, seen by the buyer with a safe link, and settled alone", async () => {
  const s = await openShop(), a = await addProduct(s); await publish(s); assert.notEqual((await s.b.post("/app/couriers", { name: "X", track: "javascript:alert(1)" })).status, 200); assert.equal((await s.b.post("/app/couriers", { name: "Fast", track: "https://fast.example/t?n={}" })).status, 200); const y = (await s.db((d) => d.one("select id from couriers"))).id;
  await order(s, [[a.v, 1]]); const o = await last(s); await go(s, o.id, "confirmed"); assert.equal((await s.b.post(`/app/orders/${o.id}/to`, { to: "shipped", courier: y, waybill: 'A"1' })).status, 200); const t = (await new Browser().get(`/s/${s.slug}/order/${o.token}`)).text; assert.ok(t.includes("https://fast.example/t?n=A%221")); await go(s, o.id, "delivered"); assert.ok((await s.b.get(`/app/orders/settle?y=${y}`)).text.includes("Fast"));
});
test("no shop reads or changes another shop's reviews, baskets, offers, waiting people, couriers or salaries", async () => {
  const s = await openShop(), a = await addProduct(s), x = await openShop(); await publish(s); await offer(s, { kind: "sale", value: 20 }); await s.b.post("/app/couriers", { name: "Fast" }); await s.b.post("/app/staff", { name: "Omar", salary: "300" }); await s.db((d) => d.run("insert into baskets(token, phone, lines, total) values ($1,'+962790000000','[]',1)", ["tok" + s.slug])); await s.db((d) => d.run("insert into waiters(variant_id, phone) values ($1,'+962790000000')", [a.v])); await order(s, [[a.v, 1]]); const o = await last(s); await go(s, o.id, "confirmed", "shipped", "delivered"); await new Browser().post(`/s/${s.slug}/order/${o.token}/review`, { product: a.p, stars: 5, body: "x" });
  for (const t of ["reviews", "baskets", "offers", "waiters", "couriers", "staff", "payslips", "advances", "credit_notes", "order_ads"]) assert.equal((await x.db((d) => d.one(`select count(*)::int n from ${t}`))).n, 0, t);
  const id = async (t: string) => (await s.db((d) => d.one(`select id from ${t} limit 1`))).id; for (const [u, f] of [[`/app/offers/${await id("offers")}`, {}], [`/app/reviews/${await id("reviews")}`, { do: "hide" }], [`/app/staff/${await id("staff")}`, { name: "Z", salary: "1" }], [`/app/staff/${await id("staff")}/advance`, { amount: "1", from: "1000" }], ["/app/couriers", { id: await id("couriers"), name: "Z" }], [`/app/orders/${o.id}/part`, { b_00000000: 1 }]] as [string, any][]) assert.notEqual((await x.b.post(u, f)).status, 200, u);
  await x.b.get(`/s/${x.slug}/back/tok${s.slug}`); assert.equal((await s.db((d) => d.one("select opened_at from baskets"))).opened_at, null); assert.equal((await s.db((d) => d.one("select name from staff"))).name, "Omar");
});
test("erasing a person also cleans their review name, basket, waiting number and ad trail; the take-out file has the new tables", async () => {
  const s = await openShop(), a = await addProduct(s); await publish(s); const tel = phone(), full = "+962" + tel.slice(1); await order(s, [[a.v, 1]], { phone: tel, name: "Huda Nasser" }); const o = await last(s); await go(s, o.id, "confirmed", "shipped", "delivered"); await new Browser().post(`/s/${s.slug}/order/${o.token}/review`, { product: a.p, stars: 5, body: "ok" }); await s.db((d) => d.run("insert into baskets(token, phone, name, lines, total) values ($1,$2,'Huda','[]',1)", ["k" + s.slug, full])); await s.db((d) => d.run("insert into waiters(variant_id, phone) values ($1,$2)", [a.v, full]));
  const { takeout } = await import("../src/modules/takeout.ts"), files = await s.db((d) => takeout(d, "JOD")); for (const n of ["reviews", "offers", "credit-notes", "baskets", "waiting", "couriers", "staff", "payslips"]) assert.ok(files.some((f: any) => f.name === `${n}.csv`), n);
  assert.equal((await s.b.post(`/app/customers/${o.customer_id}/forget`, {})).status, 200); const all = JSON.stringify([await s.db((d) => d.all("select * from reviews")), await s.db((d) => d.all("select * from baskets")), await s.db((d) => d.all("select * from waiters")), await s.db((d) => d.all("select * from order_ads"))]); assert.ok(!all.includes("Huda") && !all.includes(full));
});
test("product feed: well formed, with real prices and stock, and names stay text", async () => {
  const s = await openShop(); await addProduct(s, { name: "A & B <x>", price: "12.5" }); await publish(s); await s.db((d) => d.run("update products set image = '00000000-0000-4000-8000-000000000000'")); const r = await new Browser().get(`/s/${s.slug}/feed.xml`); assert.equal(r.status, 200); assert.match(r.headers.get("content-type")!, /xml/); assert.ok(r.text.includes("A &amp; B &lt;x&gt;") && r.text.includes("12.500 JOD") && r.text.includes("in stock")); assert.ok(app && iam && withTenant);
});
