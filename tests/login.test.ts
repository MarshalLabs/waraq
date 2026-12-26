import { test, after } from "node:test"; import assert from "node:assert/strict";
import { Browser, PW, addProduct, app, closeDb, iam, openShop, publish, rnd, type Shop } from "./helper.ts";
import { totpAt } from "../src/core/crypto.ts";
after(() => closeDb());
const s = await openShop(); const p = await addProduct(s); await publish(s);
const login = (b: Browser, email: string, password: string) => b.post("/login", { email, password });
async function member(shop: Shop, role: string) { const email = `${rnd()}@example.com`; await shop.b.post("/app/settings/team", { email, role }); const key = /invite\/([\w-]+)/.exec(decodeURIComponent(decodeURIComponent(shop.b.jar.get("flash") ?? "")))![1]; shop.b.jar.delete("flash"); const b = new Browser(), r = await b.post(`/invite/${key}`, { name: "Member", password: PW }); assert.equal(r.to, "/app", r.error); await b.get("/app/account"); return { b, email, key }; }

test("weak passwords are refused", async () => { for (const pw of ["short", "password1234", "aaaaaaaaaaaaaaa", "123456123456"]) assert.equal((await new Browser().post("/signup", { shop: "Shop", slug: "t" + rnd(), place: "JO-JOD", theme: "oud", name: "Name", email: `${rnd()}@e.com`, password: pw })).status, 400, pw); });
test("a wrong password and an unknown email give the same answer", async () => { const x = await login(new Browser(), s.email, "wrong wrong wrong"), y = await login(new Browser(), `${rnd()}@e.com`, "wrong wrong wrong"); assert.deepEqual([x.status, x.error], [y.status, y.error]); assert.equal(x.status, 401); });
test("the account locks after repeated wrong passwords, even for the right one", async () => {
  const t = await openShop(); for (let i = 0; i < 8; i++) await login(new Browser(), t.email, "wrong wrong " + i);
  assert.equal((await login(new Browser(), t.email, PW)).status, 401); assert.equal((await t.b.get("/app")).status, 200, "the open session keeps working");
});
test("one address cannot try many accounts", async () => { const b = new Browser(); let last = 0; await Promise.all(Array.from({ length: 34 }, () => login(b, `${rnd()}@e.com`, "x").then((r) => { if (r.status === 429) last++; }))); assert.ok(last >= 4); });
test("the session is stored only as a hash, the cookie is http-only, and logout ends it", async () => {
  const b = new Browser(), r = await b.raw("/login", { method: "POST", headers: b.headers({ origin: "http://localhost:4000", "x-fetch": "1" }), body: new URLSearchParams({ email: s.email, password: PW }) }), set = r.headers.getSetCookie().join();
  assert.match(set, /HttpOnly/i); assert.match(set, /SameSite=Lax/i); const tok = b.jar.get("kolshi")!;
  assert.equal((await iam.all("select 1 from iam.sessions where token_hash = $1::bytea", [Buffer.from(tok)])).length, 0);
  assert.equal((await b.get("/app")).status, 200); await b.post("/logout", {}); b.jar.set("kolshi", tok); assert.equal((await b.get("/app")).status, 302);
});
test("changing the password logs other devices out", async () => { const t = await openShop(), o = new Browser(); await login(o, t.email, PW); assert.equal((await o.get("/app")).status, 200); assert.equal((await t.b.post("/app/account/password", { current: PW, next: "another long sentence 9" })).status, 200); assert.equal((await o.get("/app")).status, 302); assert.equal((await t.b.get("/app")).status, 200); });
test("a form without the page key, or from another site, is refused", async () => {
  assert.equal((await s.b.post("/app/store/theme", { theme: "oud" }, { csrf: "wrong" })).status, 403); assert.equal((await s.b.post("/app/store/theme", { theme: "oud" }, { origin: "https://evil.example" })).status, 403); assert.equal((await s.b.post("/app/store/theme", { theme: "oud" }, { origin: null })).status, 403);
  assert.equal((await new Browser().post(`/s/${s.slug}/cart`, { variant: p.v, qty: 1 }, { origin: "https://evil.example" })).status, 403); assert.equal((await s.db((d) => d.one("select theme from settings"))).theme, "waraq");
});
test("two-step login: needs the code, a code works once, backup codes work once", async () => {
  const t = await openShop(), page = await t.b.raw("/app/account/mfa", { method: "POST", headers: t.b.headers({ origin: "http://localhost:4000" }), body: new URLSearchParams({ _csrf: t.b.csrf }) }), secret = /<bdi dir="ltr">([A-Z2-7 ]+)<\/bdi>/.exec(await page.text())![1].replace(/ /g, "");
  const stored = (await iam.one("select totp_secret from iam.users where email = $1", [t.email]))!.totp_secret; assert.ok(!stored.includes(secret), "the secret is encrypted in the database");
  const now = Math.floor(Date.now() / 30000), on = await t.b.raw("/app/account/mfa/on", { method: "POST", headers: t.b.headers({ origin: "http://localhost:4000" }), body: new URLSearchParams({ _csrf: t.b.csrf, code: totpAt(secret, now - 1) }) }), codes = [...(await on.text()).matchAll(/<li><bdi dir="ltr">(\w+)<\/bdi>/g)].map((m) => m[1]); assert.equal(codes.length, 8);
  const b = new Browser(); await login(b, t.email, PW); assert.equal((await b.get("/app")).headers.get("location"), "/mfa"); const old = b.jar.get("kolshi")!;
  assert.equal((await b.post("/mfa", { code: "000000" })).status, 401); assert.equal((await b.post("/mfa", { code: totpAt(secret, now - 1) })).status, 401, "a used code is refused");
  assert.equal((await b.post("/mfa", { code: totpAt(secret, now) })).to, "/app"); assert.equal((await b.get("/app")).status, 200); assert.notEqual(b.jar.get("kolshi"), old);
  const c = new Browser(); await login(c, t.email, PW); assert.equal((await c.post("/mfa", { code: codes[0] })).to, "/app"); const e = new Browser(); await login(e, t.email, PW); assert.equal((await e.post("/mfa", { code: codes[0] })).status, 401);
});
test("each role opens only its own pages, and cannot act outside them", async () => {
  const pages = ["orders", "pos", "products", "stock", "purchases", "customers", "store", "funnels", "money", "settings", "settings/team"], may: Record<string, string[]> = { sales: ["orders", "pos", "customers"], stock: ["products", "stock", "purchases"], accountant: ["orders", "purchases", "money"], admin: pages.slice(0, -1) };
  for (const role of Object.keys(may)) {
    const m = await member(s, role); assert.equal((await m.b.get("/app")).status, 200, role); await m.b.get("/app/account");
    for (const g of pages) assert.equal((await m.b.get("/app/" + g)).status, may[role].includes(g) ? 200 : 403, `${role} ${g}`);
    if (role !== "admin") for (const u of ["/app/store/theme", "/app/settings", "/app/settings/tax", "/app/settings/codes"]) assert.equal((await m.b.post(u, { theme: "oud" })).status, 403, role + u);
    assert.equal((await m.b.post("/app/settings/team", { email: "x@y.com", role: "admin" })).status, 403);
  }
});
test("removing a person closes their session at once, and an invite works once", async () => {
  const m = await member(s, "sales"), id = (await iam.one("select id from iam.users where email = $1", [m.email]))!.id; assert.equal((await new Browser().post(`/invite/${m.key}`, { name: "Second", password: PW })).status, 410);
  await s.b.post(`/app/settings/team/${id}`, { remove: 1 }); assert.equal((await m.b.get("/app/orders")).status, 302);
});
test("nobody can take the owner's place or change another shop's team", async () => { const t = await openShop(); assert.ok((await t.b.post(`/app/settings/team/${s.user}`, { role: "sales" })).status >= 400); assert.ok((await s.b.post(`/app/settings/team/${s.user}`, { remove: 1 })).status >= 400); assert.ok((await s.b.post("/app/settings/team", { email: "a@b.co", role: "owner" })).status >= 400); });
test("every page carries the protection headers", async () => { for (const u of ["/", "/login", `/s/${s.slug}`, "/nope"]) { const h = (await new Browser().get(u)).headers, csp = h.get("content-security-policy")!; assert.match(csp, /default-src 'none'/); assert.match(csp, /script-src 'self'(;|$)/); assert.match(csp, /frame-ancestors 'none'/); assert.ok(!/unsafe/.test(csp)); assert.equal(h.get("x-content-type-options"), "nosniff"); } });
test("an unexpected error shows no technical details", async () => { const r = await s.b.get("/app/orders?page=99999999999999999999"); assert.ok(!/select|postgres|at .*\.ts/i.test(r.text.replace(/<select/g, ""))); });
