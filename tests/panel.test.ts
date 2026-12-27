import { test, after } from "node:test"; import assert from "node:assert/strict";
import { addProduct, Browser, checkBooks, closeDb, openShop, order, publish } from "./helper.ts";
import { trust } from "../src/modules/trust.ts"; import { pace } from "../src/web/admin/home.tsx"; import { fold } from "../src/web/admin/ask.tsx";
after(closeDb);
const past = (x = {}) => ({ ok: 0, bad: 0, cityAll: 0, cityBad: 0, ...x }), cod = { payment: "cod", paid_at: null };

test("will they accept: the answer follows the buyer's own history, and says why", () => {
  assert.deepEqual(trust(cod, past()), { level: "mid", why: ["first"] }); assert.equal(trust(cod, past({ ok: 3 })).level, "low"); assert.equal(trust(cod, past({ ok: 3, bad: 1 })).level, "mid"); assert.equal(trust(cod, past({ ok: 1, bad: 2 })).level, "high");
  assert.deepEqual(trust(cod, past({ cityAll: 10, cityBad: 4 })), { level: "high", why: ["first", "city"] }); assert.equal(trust(cod, past({ cityAll: 9, cityBad: 9 })).level, "mid", "nine orders say nothing about a city"); assert.equal(trust({ payment: "card", paid_at: new Date() }, past({ bad: 5 })).level, "low");
});
test("the month's goal: what is left is shared over the days that are left", () => {
  assert.deepEqual(pace("2026-12-27", 1_000_000, 1_500_000), { left: 5, missing: 500_000, perDay: 100_000, done: 66, should: 87 }); assert.deepEqual(pace("2028-02-29", 0, 1000), { left: 1, missing: 1000, perDay: 1000, done: 0, should: 100 }); assert.equal(pace("2026-12-01", 2000, 1000).missing, 0);
  assert.equal(fold("أكّد ٤٤"), "اكد 44"); assert.equal(fold("حِكايةٌ"), "حكايه");
});
test("find or do: finds by loose spelling, offers the job, and changes nothing until it is pressed", async () => {
  const s = await openShop(), p = await addProduct(s, { price: "10", cost: "4", qty: 5 }); await publish(s); await s.db((d) => d.run("update products set name_ar = 'حقيبة أروى' where id = (select product_id from variants where id = $1)", [p.v])); await order(s, [[p.v, 1]]);
  const o = (await s.db((d) => d.one("select id, number from orders")))!, ask = async (q: string) => (await s.b.get(`/app/ask?part=1&q=${encodeURIComponent(q)}`)).text, price = async () => (await s.db((d) => d.one("select price from variants where id = $1", [p.v])))!.price;
  assert.match(await ask("حقيبه اروي"), /حقيبة أروى/); assert.match(await ask(String(o.number)), new RegExp(o.id)); assert.match(await ask(`أكّد ${o.number}`), /value="confirmed"/); assert.doesNotMatch(await ask(`وصل ${o.number}`), /value="delivered"/, "only the next step is offered");
  assert.match(await ask("سعر حقيبه ٩"), /app\/ask\/price/); assert.equal(await price(), 10000); assert.match(await ask("مصروف 20 اعلانات"), /name="account" value="6020"/); assert.match(await ask("زيد 5 حقيبة"), /name="counted" value="10"/);
  assert.doesNotMatch(await ask("<script>alert(1)</script>"), /<script>alert/); assert.match(await ask("%"), /ما لقينا|Nothing/); assert.equal((await s.b.get("/app/ask?q=" + encodeURIComponent("خصم"))).status, 200);
  assert.equal((await s.b.post("/app/ask/price", { variant: p.v, price: "9" })).status, 200); assert.equal(await price(), 9000); assert.equal((await s.b.post("/app/ask/price", { variant: p.v, price: "0" })).status, 400);
  const other = await openShop(); assert.equal((await other.b.post("/app/ask/price", { variant: p.v, price: "1" })).status, 404); assert.equal(await price(), 9000); assert.doesNotMatch((await other.b.get(`/app/ask?part=1&q=${encodeURIComponent("حقيبة")}`)).text, /أروى/, "another shop finds nothing of mine");
});
test("many orders at once: only those at the step before move, stock and books stay right, and the slips print", async () => {
  const s = await openShop(), p = await addProduct(s, { price: "10", cost: "4", qty: 20 }); await publish(s); for (let i = 0; i < 3; i++) await order(s, [[p.v, 1]]);
  const l = await s.db((d) => d.all("select id from orders order by number")), ids = l.map((x: any) => x.id).join(","), many = (to: string, i = ids) => s.b.post("/app/orders/many", { ids: i, to }), st = async () => (await s.db((d) => d.all("select status from orders order by number"))).map((x: any) => x.status);
  assert.equal((await s.b.post(`/app/orders/${l[0].id}/to`, { to: "cancelled" })).status, 200); assert.equal((await many("confirmed")).status, 200); assert.deepEqual(await st(), ["cancelled", "confirmed", "confirmed"]);
  assert.equal((await many("delivered")).status, 200); assert.deepEqual(await st(), ["cancelled", "confirmed", "confirmed"], "no step is jumped"); await many("shipped"); await many("delivered"); const b = await checkBooks(s); assert.ok(b.balanced && b.stockMatches);
  assert.equal((await many("cancelled")).status, 400); assert.equal((await many("confirmed", "")).status, 400);
  const slip = await s.b.get(`/app/orders/slips?ids=${ids}`); assert.equal(slip.status, 200); assert.equal(slip.text.match(/class="wb"/g)!.length, 3); const other = await openShop(); assert.doesNotMatch((await other.b.get(`/app/orders/slips?ids=${ids}`)).text, /class="wb"/);
  for (const x of l) assert.equal((await s.b.get(`/app/orders/${x.id}`)).status, 200);
});
test("the goal and the advice: set, shown, removed, and nothing is advised without a reason", async () => {
  const s = await openShop(), p = await addProduct(s, { price: "10", cost: "9", qty: 10 }); await publish(s); let h = (await s.b.get("/app")).text; assert.doesNotMatch(h, /class="card ideas"/);
  assert.equal((await s.b.post("/app/goal", { goal: "100" })).status, 200); assert.equal((await s.b.post("/app/goal", { goal: "-5" })).status, 400); for (let i = 0; i < 4; i++) await order(s, [[p.v, 2]]);
  h = (await s.b.get("/app")).text; assert.match(h, /class="goal"/); assert.match(h, /class="card ideas"/); assert.match(h, /app\/purchases\/new/); assert.equal((await s.b.post("/app/goal", { goal: "" })).status, 200); assert.equal((await s.db((d) => d.one("select goal from settings")))!.goal, null);
});
test("opening a shop: the address comes from the name, and never lands on someone else's", async () => {
  const b = new Browser(), name = "متجر نور " + Math.random().toString(36).slice(2, 8), adr = async () => JSON.parse((await b.get(`/signup/address?shop=${encodeURIComponent(name)}`)).text).slug as string, first = await adr(); assert.match(first, /^mtjr-nor-/);
  const open = (n: number) => new Browser().post("/signup", { shop: name, place: "JO-JOD", theme: "oud", name: "Noor", email: `${first}${n}@example.com`, password: "jumla taweela sahla 5" }); assert.equal((await open(1)).to, "/app"); assert.equal(await adr(), first + "-2"); assert.equal((await open(2)).to, "/app"); assert.equal(await adr(), first + "-3"); assert.equal(JSON.parse((await b.get("/signup/address?shop=www")).text).slug, "www-2");
});
test("the side cart: what goes with it is in stock, not already in it, and follows real orders", async () => {
  const s = await openShop(), [a, bb, cc, out] = [await addProduct(s), await addProduct(s), await addProduct(s), await addProduct(s, { qty: 0 })]; await publish(s); await order(s, [[a.v, 1], [cc.v, 1]]);
  const b = new Browser(); await b.post(`/s/${s.slug}/cart`, { variant: a.v, qty: 1 }); const st = JSON.parse((await b.get(`/s/${s.slug}/cart/state`)).text); assert.equal(st.count, 1); const got = st.more.map((m: any) => m.v);
  assert.equal(got[0], cc.v, "bought together comes first"); assert.ok(got.includes(bb.v)); assert.ok(!got.includes(a.v) && !got.includes(out.v)); assert.deepEqual(JSON.parse((await new Browser().get(`/s/${s.slug}/cart/state`)).text).more, []);
});
