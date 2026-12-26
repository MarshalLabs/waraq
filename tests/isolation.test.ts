import { test, after } from "node:test"; import assert from "node:assert/strict";
import { Browser, PW, addProduct, closeDb, iam, openShop, order, publish, rawAppPool, rnd, withTenant } from "./helper.ts";
after(() => closeDb());
const a = await openShop(), b = await openShop(); const pa = await addProduct(a), pb = await addProduct(b); await publish(a); await publish(b);
const oa = await order(a, [[pa.v, 1]]); assert.equal(oa.status, 200, oa.error);
const ida = await a.db(async (d) => ({ order: (await d.one("select id, token from orders")), customer: (await d.one("select id from customers")).id, zone: (await d.one("select id from shipping_zones limit 1")).id, loc: (await d.one("select id from locations")).id }));
const TABLES = (await rawAppPool.query("select table_name t from information_schema.columns where table_schema='public' and column_name='tenant_id'")).rows.map((r) => r.t as string);

test("every business table has row security forced on", async () => {
  const r = (await rawAppPool.query("select relname, relrowsecurity e, relforcerowsecurity f from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname <> 'migrations'")).rows;
  assert.ok(TABLES.length >= 24); for (const x of r) assert.ok(x.e && x.f, x.relname + " is not protected");
});
test("without a business selected, the app login sees nothing at all", async () => { for (const t of TABLES) assert.equal((await rawAppPool.query(`select count(*)::int n from ${t}`)).rows[0].n, 0, t); });
test("raw SQL from shop B, with no filter, never returns a row of shop A", async () => { for (const t of TABLES) { const r = await b.db((d) => d.all(`select distinct tenant_id from ${t}`)); assert.ok(r.every((x: any) => x.tenant_id === b.id), t); } });
test("shop B cannot change, delete or insert rows as shop A", async () => {
  assert.equal(await b.db((d) => d.run("update products set name_ar = 'hacked' where tenant_id = $1", [a.id])), 0);
  assert.equal(await b.db((d) => d.run("delete from customers where tenant_id = $1", [a.id])), 0);
  await assert.rejects(b.db((d) => d.run("insert into customers(tenant_id, name, phone) values ($1,'x','+962790000001')", [a.id])), /row-level security/);
  await assert.rejects(b.db((d) => d.run("update products set tenant_id = $1", [a.id])), /row-level security|violates/);
});
test("a row can never point at another shop's row", async () => {
  await assert.rejects(b.db((d) => d.run("insert into variants(product_id, sku, price) values ($1,'x',1)", [pa.p])), /foreign key/);
  await assert.rejects(b.db((d) => d.run("insert into tasks(customer_id, title) values ($1,'x')", [ida.customer])), /foreign key/);
});
test("the app login cannot read passwords or sessions, and the login service cannot read business data", async () => {
  await assert.rejects(rawAppPool.query("select * from iam.users"), /permission denied/);
  await assert.rejects(rawAppPool.query("select * from iam.sessions"), /permission denied/);
  await assert.rejects(iam.all("select * from public.customers"), /permission denied/);
});
test("the app login cannot switch security off or become another role", async () => {
  for (const q of ["alter table orders disable row level security", "drop policy tenant_only on orders", "create table evil(x int)", "set role kolshi_owner", "set session authorization kolshi_owner"]) await assert.rejects(rawAppPool.query(q), Error, q);
});
test("accounts, stock movements and the activity log cannot be rewritten", async () => {
  for (const t of ["journal", "journal_lines", "stock_moves", "audit_log", "credits"]) { await assert.rejects(a.db((d) => d.run(`delete from ${t}`)), /permission denied/); await assert.rejects(a.db((d) => d.run(`update ${t} set id = id`)), /permission denied|identity|generated|can only be updated/); }
  await assert.rejects(a.db((d) => d.run("delete from orders")), /permission denied/);
});
test("the database refuses an entry that does not balance", async () => {
  await assert.rejects(a.db(async (d) => { const e = await d.one("insert into journal(memo, source) values ('x','x') returning id"); await d.run("insert into journal_lines(entry_id, account, debit) values ($1,'1000',500)", [e.id]); }), /not balanced/);
});
test("ids of shop A do not open anything in shop B's panel", async () => {
  for (const p of [`/app/orders/${ida.order.id}`, `/app/customers/${ida.customer}`, `/app/products/${pa.p}`, `/app/invoice/${ida.order.id}`]) assert.equal((await b.b.get(p)).status, 404, p);
  await b.b.get("/app/account");
  for (const [p, f] of [[`/app/orders/${ida.order.id}/to`, { to: "confirmed" }], [`/app/customers/${ida.customer}/forget`, {}], [`/app/customers/${ida.customer}/note`, { body: "x" }], [`/app/products/${pa.p}/archive`, {}], [`/app/products/${pa.p}`, { name_ar: "x", v0_price: "1" }], ["/app/stock/count", { variant: pa.v, location: ida.loc, counted: 5, cost: 1 }], ["/app/orders/settle", { ids: ida.order.id, fee: 0, to: "1000" }]] as [string, any][]) { const r = await b.b.post(p, f); assert.ok(r.status >= 400 && r.status < 500, `${p} gave ${r.status}`); }
  assert.equal((await a.db((d) => d.one("select status from orders"))).status, "new");
});
test("shop A's product cannot be put in shop B's cart, and its order page opens only in shop A", async () => {
  assert.ok((await new Browser().post(`/s/${b.slug}/cart`, { variant: pa.v, qty: 1 })).status >= 400);
  assert.equal((await new Browser().get(`/s/${a.slug}/order/${ida.order.token}`)).status, 200); assert.equal((await new Browser().get(`/s/${b.slug}/order/${ida.order.token}`)).status, 404);
  assert.equal((await new Browser().get(`/s/${a.slug}/order/${"x".repeat(24)}`)).status, 404);
});
test("pictures stay inside their shop, and a fake picture is refused", async () => {
  const sharp = (await import("sharp")).default, png = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#c33" } }).withMetadata({ exif: { IFD0: { Copyright: "SECRET-GPS" } } }).png().toBuffer();
  const r = await a.b.post("/app/store/image", { file: new File([new Uint8Array(png)], "x.png") }); assert.equal(r.status, 200, r.error);
  assert.equal((await new Browser().get(`/s/${a.slug}/media/${r.body.id}`)).status, 200); assert.equal((await new Browser().get(`/s/${b.slug}/media/${r.body.id}`)).status, 404); assert.equal((await b.b.get(`/app/media/${r.body.id}`)).status, 404);
  const raw = await new Browser().get(`/s/${a.slug}/media/${r.body.id}`); assert.ok(!raw.text.includes("SECRET-GPS")); assert.equal(raw.headers.get("content-type"), "image/webp");
  for (const bad of ["<svg xmlns='http://www.w3.org/2000/svg' onload='alert(1)'/>", "\x89PNG not really"]) assert.equal((await a.b.post("/app/store/image", { file: new File([bad], "x.png") })).status, 400);
  for (const p of ["../../../etc/passwd", "..%2f..%2f.env"]) assert.equal((await new Browser().get(`/s/${a.slug}/media/${p}`)).status, 404);
});
test("a draft preview key works for one shop only and cannot be changed", async () => {
  const { previewKey } = await import("../src/modules/store.ts"), k = previewKey(a.id); await b.b.post("/app/store/publish", {}); // shop B closed
  assert.equal((await new Browser().get(`/s/${b.slug}`)).status, 503); assert.equal((await new Browser().get(`/s/${b.slug}?preview=${k}`)).status, 503);
  assert.equal((await new Browser().get(`/s/${b.slug}?preview=${previewKey(b.id)}`)).status, 200);
  const [exp, sig] = k.split("."); assert.equal((await new Browser().get(`/s/${b.slug}?preview=${Number(exp) + 9999}.${sig}`)).status, 503);
});
