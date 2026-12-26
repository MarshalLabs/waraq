import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Browser, addProduct, checkBooks, closeDb, openShop, order, phone, publish, type Shop } from "./helper.ts";

let s: Shop, v: string;
before(async () => { s = await openShop(); v = (await addProduct(s, { price: "10", qty: 100 })).v; await publish(s); assert.equal((await s.b.post("/app/settings/cashback", { rate: 5 })).status, 200); });
after(closeDb);
const go = async (id: string, ...to: string[]) => { for (const x of to) { const r = await s.b.post(`/app/orders/${id}/to`, { to: x }); assert.equal(r.status, 200, r.error); } };
const last = () => s.db((d) => d.one("select * from orders order by number desc limit 1"));
const codeOf = (id: string) => s.db((d) => d.one("select code, amount from credits where order_id = $1 and kind = 'taken'", [id]));
const bal = (k: string) => s.db((d) => d.one("select coalesce(sum(amount),0)::bigint n from credits where customer_id = $1", [k])).then((r: any) => r.n);
async function bought(p = phone()) { const r = await order(s, [[v, 2]], { phone: p }); assert.equal(r.status, 200, r.error); const o = await last(); await go(o.id, "confirmed", "shipped"); return { r, o, p }; }

test("an accepted order gives 5% of the goods, never of the delivery, and only on acceptance", async () => {
  const { r, o } = await bought(); assert.equal(await bal(o.customer_id), 0);
  await go(o.id, "delivered"); assert.equal(await bal(o.customer_id), 1000);
  assert.match((await r.b.get(r.to)).text, /order\/[^"]+\/credit/);
});
test("a buyer takes a code once, even with ten taps together, and it works once", async () => {
  const { r, o } = await bought(); assert.equal((await r.b.post(r.to + "/credit", {})).status, 404);
  await go(o.id, "delivered");
  const all = await Promise.all(Array.from({ length: 10 }, () => r.b.post(r.to + "/credit", {}))); assert.equal(all.filter((x) => x.status === 200).length, 1);
  const k = await codeOf(o.id); assert.equal(k.amount, -1000); assert.ok((await r.b.get(r.to)).text.includes(k.code)); assert.equal(await bal(o.customer_id), 0);
  const a = await order(s, [[v, 1]], { code: k.code }); assert.equal(a.status, 200, a.error); assert.equal((await last()).discount, 1000);
  assert.notEqual((await order(s, [[v, 1]], { code: k.code })).status, 200);
});
test("someone who orders with another person's phone can't reach that person's credit", async () => {
  const { o, p } = await bought(); await go(o.id, "delivered");
  const thief = await order(s, [[v, 1]], { phone: p }); assert.equal(thief.status, 200);
  const page = (await thief.b.get(thief.to)).text; assert.ok(!page.includes("/credit")); assert.notEqual((await thief.b.post(thief.to + "/credit", {})).status, 200); assert.equal(await bal(o.customer_id), 1000);
});
test("a return takes the credit back, also after it was used", async () => {
  const x = await bought(); await go(x.o.id, "delivered", "returned"); assert.equal(await bal(x.o.customer_id), 0); assert.notEqual((await x.r.b.post(x.r.to + "/credit", {})).status, 200);
  const y = await bought(); await go(y.o.id, "delivered"); await y.r.b.post(y.r.to + "/credit", {}); await go(y.o.id, "returned"); assert.equal(await bal(y.o.customer_id), -1000);
});
test("the team makes a code from the whole balance, uses it at the counter, and the books still balance", async () => {
  const p = phone(); for (let i = 0; i < 2; i++) { const x = await bought(p); await go(x.o.id, "delivered"); }
  const k = (await last()).customer_id; assert.equal((await s.b.post(`/app/customers/${k}/credit`, {})).status, 200); assert.equal(await bal(k), 0);
  const { code } = await s.db((d) => d.one("select code from credits where customer_id = $1 and kind = 'taken'", [k]));
  assert.equal(JSON.parse((await s.b.get(`/app/pos/code?code=${code}`)).text).value, 2000);
  const r = await s.b.post("/app/pos", { items: JSON.stringify([{ id: v, q: 1 }]), code, discount: "9" }); assert.equal(r.status, 200, r.error); assert.equal((await last()).total, 8000);
  assert.ok(JSON.parse((await s.b.get(`/app/pos/code?code=${code}`)).text).error);
  const b = await checkBooks(s); assert.ok(b.balanced && b.stockMatches && b.countsMatch);
});
test("another shop can't use or take this shop's credit", async () => {
  const { o } = await bought(); await go(o.id, "delivered"); const other = await openShop();
  assert.equal((await other.b.post(`/app/customers/${o.customer_id}/credit`, {})).status, 404); assert.equal((await new Browser().post(`/app/customers/${o.customer_id}/credit`, {})).status === 200, false); assert.equal(await bal(o.customer_id), 1000);
});
