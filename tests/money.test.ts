import { test, after } from "node:test"; import assert from "node:assert/strict";
import { Browser, addProduct, checkBooks, closeDb, openShop, order, phone, publish, zone, type Shop } from "./helper.ts";
import { taxOn } from "../src/modules/orders.ts"; import { amount, parseMoney, parsePhone } from "../src/core/util.ts"; import { parseCsv } from "../src/modules/catalog.ts";
after(() => closeDb());
const step = async (s: Shop, id: string, ...to: string[]) => { for (const x of to) { const r = await s.b.post(`/app/orders/${id}/to`, { to: x }); assert.equal(r.status, 200, `${x}: ${r.error}`); } };
const last = (s: Shop) => s.db((d) => d.one("select * from orders order by number desc limit 1"));
const ok = (k: any) => assert.deepEqual([k.balanced, k.stockMatches, k.countsMatch], [true, true, true]);

test("money is read and shown exactly", () => { assert.equal(parseMoney("12.5", "JOD"), 12500); assert.equal(parseMoney("١٢٫٥", "JOD"), 12500); assert.equal(parseMoney("1,250", "ILS"), 125000); assert.equal(amount(12500, "JOD"), "12.50"); assert.equal(amount(12505, "JOD"), "12.505"); for (const x of ["-5", "1e9", "abc", "", "1.2345", "99999999999"]) assert.throws(() => parseMoney(x, "JOD"), Error, x); });
test("one person, one phone, however it is typed", () => { for (const x of ["0791234567", "00962791234567", "+962 79 123 4567", "٠٧٩١٢٣٤٥٦٧", "791234567", "+9620791234567"]) assert.equal(parsePhone(x, "JO"), "+962791234567", x); for (const x of ["123", "0691234567", "07912345678"]) assert.throws(() => parsePhone(x, "JO"), Error, x); });
test("tax is right in both ways of pricing", () => { assert.equal(taxOn(11600, 1600, true), 1600); assert.equal(taxOn(10000, 1600, false), 1600); });
test("quotes, line breaks and separators in a CSV are read correctly", () => assert.deepEqual(parseCsv('a,b\n"x, ""y""","1\n2"\n'), [["a", "b"], ['x, "y"', "1\n2"]]));

test("cash on delivery: order, ship, deliver, courier pays, and the profit is right", async () => {
  const s = await openShop(), p = await addProduct(s, { price: "10", qty: 10, cost: "4" }); await publish(s); ok(await checkBooks(s));
  assert.equal((await order(s, [[p.v, 3]])).status, 200); const o = await last(s); assert.equal(o.total, 32000); // 3 × 10 + 2 delivery
  const lv = () => s.db((d) => d.one("select on_hand, reserved from stock_levels")); assert.deepEqual(await lv(), { on_hand: 10, reserved: 3 });
  await step(s, o.id, "confirmed", "shipped"); let k = await checkBooks(s); ok(k); assert.equal(k.onTheWay, 12000); assert.deepEqual(await lv(), { on_hand: 7, reserved: 0 });
  await step(s, o.id, "delivered"); k = await checkBooks(s); ok(k); assert.deepEqual([k.sales, k.delivery, k.cogs, k.courier, k.onTheWay], [30000, 2000, 12000, 32000, 0]);
  assert.equal((await s.b.post("/app/orders/settle", { ids: o.id, fee: "1.5", to: "1000" })).status, 200); k = await checkBooks(s); ok(k); assert.deepEqual([k.cash, k.courier], [30500, 0]);
  assert.equal((await s.b.post("/app/orders/settle", { ids: o.id, fee: "1.5", to: "1000" })).status, 409, "the same cash cannot be counted twice");
  const home = await s.b.get("/app?lang=en"); assert.match(home.text, /18\.50|16\.50/); // 32 − 12 − 1.5 = 18.5
});
test("refused at the door: goods come back, no sale and no invoice", async () => { const s = await openShop(), p = await addProduct(s); await publish(s); await order(s, [[p.v, 2]]); const o = await last(s); await step(s, o.id, "confirmed", "shipped", "refused"); const k = await checkBooks(s); ok(k); assert.deepEqual([k.sales, k.cogs, k.courier, k.onTheWay], [0, 0, 0, 0]); assert.equal((await last(s)).invoice_no, null); assert.equal((await s.db((d) => d.one("select on_hand from stock_levels"))).on_hand, 10); });
test("a return after payment gives the money and the goods back", async () => { const s = await openShop(), p = await addProduct(s); await publish(s); await order(s, [[p.v, 2]]); const o = await last(s); await step(s, o.id, "confirmed", "shipped", "delivered"); await s.b.post("/app/orders/settle", { ids: o.id, fee: 0, to: "1000" }); await step(s, o.id, "returned"); const k = await checkBooks(s); ok(k); assert.equal(k.cash, 0); assert.equal(k.cogs, 0); assert.equal(k.returns, k.sales); });
test("an order cannot skip or repeat steps", async () => { const s = await openShop(), p = await addProduct(s); await publish(s); await order(s, [[p.v, 1]]); const o = await last(s); for (const x of ["shipped", "delivered", "returned", "new", "nonsense"]) assert.ok((await s.b.post(`/app/orders/${o.id}/to`, { to: x })).status >= 400, x); await step(s, o.id, "cancelled"); assert.equal((await s.b.post(`/app/orders/${o.id}/to`, { to: "cancelled" })).status, 409); assert.deepEqual(await s.db((d) => d.one("select on_hand, reserved from stock_levels")), { on_hand: 10, reserved: 0 }); });
test("a double click on Deliver makes one invoice", async () => { const s = await openShop(), p = await addProduct(s); await publish(s); await order(s, [[p.v, 1]]); const o = await last(s); await step(s, o.id, "confirmed", "shipped"); const r = await Promise.all(Array.from({ length: 5 }, () => s.b.post(`/app/orders/${o.id}/to`, { to: "delivered" }))); assert.equal(r.filter((x) => x.status === 200).length, 1); const k = await checkBooks(s); ok(k); assert.equal(k.sales, 10000); });
test("20 buyers, 5 pieces: exactly 5 orders, and invoice numbers have no gap", async () => {
  const s = await openShop(), p = await addProduct(s, { qty: 5 }); await publish(s); const z = await zone(s);
  const r = await Promise.all(Array.from({ length: 20 }, async () => { const b = new Browser(); await b.post(`/s/${s.slug}/cart`, { variant: p.v, qty: 1 }); return b.post(`/s/${s.slug}/checkout`, { name: "B", phone: phone(), address: "x", zone: z, payment: "cod" }); }));
  assert.equal(r.filter((x) => x.status === 200).length, 5); assert.deepEqual(await s.db((d) => d.one("select on_hand, reserved from stock_levels")), { on_hand: 5, reserved: 5 });
  const l = await s.db((d) => d.all("select id, number from orders order by number")); assert.deepEqual(l.map((x: any) => x.number), [1, 2, 3, 4, 5]); await Promise.all(l.map((o: any) => step(s, o.id, "confirmed", "shipped", "delivered")));
  assert.deepEqual((await s.db((d) => d.all("select invoice_no n from orders order by 1"))).map((x: any) => x.n), [1, 2, 3, 4, 5]); ok(await checkBooks(s));
});
test("counter sale with tax and discount, then buying at a new cost", async () => {
  const s = await openShop(), p = await addProduct(s, { price: "11.6", qty: 4, cost: "4" }); await s.b.post("/app/settings/tax", { rate: 16, tax_name: "ضريبة", tax_number: "1", inclusive: 1 });
  assert.equal((await s.b.post("/app/pos", { items: JSON.stringify([{ id: p.v, q: 1 }]) })).status, 200); let k = await checkBooks(s); ok(k); assert.deepEqual([k.cash, k.tax, k.sales, k.cogs], [11600, 1600, 10000, 4000]);
  assert.equal((await s.b.post("/app/purchases/new", { new_supplier: "S", i0_v: p.v, i0_q: 3, i0_c: "8", received: 1 })).status, 200); k = await checkBooks(s); ok(k); assert.equal((await s.db((d) => d.one("select value from stock_levels"))).value, 36000); // 3×4 + 3×8, average 6
  await s.b.post("/app/pos", { items: JSON.stringify([{ id: p.v, q: 1 }]), discount: "1.6" }); k = await checkBooks(s); ok(k); assert.equal(k.cogs, 10000); assert.equal(k.cash, 21600);
  const id = (await s.db((d) => d.one("select id from purchases"))).id; assert.ok((await s.b.post(`/app/purchases/${id}/pay`, { amount: 25, from: "1000" })).status >= 400, "cannot pay more than owed"); assert.equal((await s.b.post(`/app/purchases/${id}/pay`, { amount: 24, from: "1000" })).status, 200); assert.equal((await s.b.post(`/app/purchases/${id}/receive`, {})).status, 409); ok(await checkBooks(s));
});
test("odd costs never lose a fils", async () => { const s = await openShop(), p = await addProduct(s, { qty: 7, cost: "1.333" }); await s.b.post("/app/purchases/new", { new_supplier: "S", i0_v: p.v, i0_q: 5, i0_c: "0.777", received: 1 }); for (let i = 0; i < 12; i++) assert.equal((await s.b.post("/app/pos", { items: JSON.stringify([{ id: p.v, q: 1 }]) })).status, 200); const k = await checkBooks(s); ok(k); assert.equal(k.cogs, 7 * 1333 + 5 * 777); assert.equal((await s.db((d) => d.one("select on_hand, value from stock_levels"))).value, 0); });
test("stock count and cancelled transfer refund", async () => {
  const s = await openShop(), p = await addProduct(s); await publish(s); const loc = (await s.db((d) => d.one("select id from locations"))).id; assert.equal((await s.b.post("/app/stock/count", { variant: p.v, location: loc, counted: 8, why: "كسر" })).status, 200); ok(await checkBooks(s));
  await s.b.post("/app/settings", { name_ar: "متجر", transfer_note: "CliQ: X" }); await order(s, [[p.v, 1]], { payment: "transfer" }); const o = await last(s); assert.equal(o.payment, "transfer"); assert.equal((await s.b.post(`/app/orders/${o.id}/paid`, {})).status, 200); assert.equal((await checkBooks(s)).bank, 12000); assert.equal((await s.b.post(`/app/orders/${o.id}/paid`, {})).status, 409);
  await step(s, o.id, "cancelled"); const k = await checkBooks(s); ok(k); assert.deepEqual([k.bank, k.owed], [0, 0]);
});
