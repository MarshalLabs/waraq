// The design studio and the orders board: what an owner may change, and what stays impossible.
import { test, after } from "node:test"; import assert from "node:assert/strict";
import { Browser, addProduct, closeDb, openShop, order, phone, publish, zone } from "./helper.ts";
import { THEMES } from "../src/themes/index.ts"; import { ELEMENTS, blank, videoId } from "../src/themes/elements.ts"; import { cleanCss, contrast, lookCss, lookSchema } from "../src/themes/look.ts"; import { parseSections } from "../src/modules/store.ts"; import { stepFor } from "../src/web/admin/sell.tsx";
after(() => closeDb());
const s = await openShop(), p = await addProduct(s, { price: "10", qty: 100 }); await publish(s);
const draft = (sections: any[], look: any = {}, x = s) => x.b.post("/app/store/draft", { sections: JSON.stringify(sections), look: JSON.stringify(look) }), page = async (x = s, path = "") => (await new Browser().get(`/s/${x.slug}${path}`)).text;
const last = () => s.db((d) => d.one("select * from orders order by number desc limit 1"));

test("a draft is private until it is published, and an older version comes back", async () => {
  assert.equal((await draft([{ type: "hero", title_ar: "النسخة الأولى" }])).status, 200); assert.ok(!(await page()).includes("النسخة الأولى"));
  await s.b.post("/app/store/live", {}); assert.ok((await page()).includes("النسخة الأولى"));
  await draft([{ type: "hero", title_ar: "النسخة الثانية" }], { accent: "#ff0000" }); await s.b.post("/app/store/live", {}); assert.ok((await page()).includes("النسخة الثانية"));
  const v = await s.db((d) => d.one("select id from page_versions order by id desc limit 1")); assert.equal((await s.b.post("/app/store/back", { id: v.id })).status, 200); assert.ok((await page()).includes("النسخة الثانية"), "going back changes the draft only"); await s.b.post("/app/store/live", {}); assert.ok((await page()).includes("النسخة الأولى"));
});
test("one shop cannot bring back another shop's version", async () => { const x = await openShop(), v = await s.db((d) => d.one("select id from page_versions order by id desc limit 1")); assert.equal((await x.b.post("/app/store/back", { id: v.id })).status, 404); });
test("every element can be added, saved and opened in every template, in both languages", async () => {
  const all = ELEMENTS.filter((e) => e.where !== "sale").map((e) => blank(e.type)); parseSections(JSON.stringify(all)); assert.equal((await draft(all)).status, 200); await s.b.post("/app/store/live", {});
  for (const t of THEMES) { await s.b.post("/app/store/theme", { theme: t.id }); for (const l of ["ar", "en"]) assert.equal((await new Browser().get(`/s/${s.slug}?lang=${l}`)).status, 200, `${t.id} ${l}`); } await s.b.post("/app/store/theme", { theme: "waraq" });
});
test("words stay readable whatever colours the owner picks", () => {
  for (const t of THEMES) for (const bg of ["#ffffff", "#000000", "#777777", "#ffe600", "#0033cc"]) for (const c of ["#ffffff", "#111111", "#808080", "#ff2200"]) { const css = lookCss(t.id, { bg, ink: c, accent: c, dark: c, pop: c }, { bg: t.bg, ink: t.ink }), v = Object.fromEntries([...css.matchAll(/--([a-z0-9]+):(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]])); for (const [a, b] of [["bg", "ink"], ["accent", "on"], ["dark", "dt"], ["pop", "pt"]]) assert.ok(contrast(v[a], v[b]) >= 4.5, `${t.id} ${a} ${v[a]} ${v[b]}`); }
});
test("a wrong look value is dropped, and code cannot get in through it", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(lookSchema.parse({ accent: "red;}body{display:none", head: "Comic Sans", round: 9999, wide: 40, extra: 1 }))), { wide: 40 });
  for (const bad of ["a{background:url(//evil.example)}", "@import 'x'", "</style><script>", "a{b:\\75rl(x)}", "a{background:image-set('x' 1x)}", "@font-face{}", "a{background:src('//evil.example')}"]) assert.equal(cleanCss(bad), null, bad); assert.equal(cleanCss(".btn{letter-spacing:0}"), ".btn{letter-spacing:0}");
});
test("the server refuses forbidden CSS too, not only the page", async () => { assert.ok((await draft([{ type: "hero", title_ar: "x" }], { css: "a{background:url(//evil.example/x)}" })).status >= 400); assert.equal((await draft([{ type: "hero", title_ar: "x" }], { css: ".btn{text-decoration:underline}" })).status, 200); await s.b.post("/app/store/live", {}); assert.ok((await page()).includes(".btn{text-decoration:underline}")); });
test("a video can only be a YouTube address, and a button cannot run code", async () => {
  assert.equal(videoId("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ"); assert.equal(videoId("https://evil.example/embed/x"), null);
  for (const link of ["javascript:alert(1)", "data:text/html,x"]) { const r = await draft([{ ...blank("button"), link }]); if (r.status === 200) { await s.b.post("/app/store/live", {}); assert.ok(!/href="(javascript|data):/i.test(await page()), link); } }
});
test("a page built from parts still sells at the server's price", async () => {
  assert.equal((await s.b.post("/app/funnels/new", { layout: "column", variant: p.v, title_ar: "عرض", o1: 9, o2: 16, live: 1 })).status, 200); const f = await s.db((d) => d.one("select id, slug from funnels")), u = `/s/${s.slug}/f/${encodeURIComponent(f.slug)}`, z = await zone(s);
  assert.equal((await s.b.post(`/app/funnels/${f.id}/draft`, { sections: JSON.stringify([blank("offer"), { type: "words", title_ar: "كلام جديد" }, blank("bundle"), blank("order"), blank("faq")]), look: "{}" })).status, 200); assert.ok(!(await new Browser().get(u)).text.includes("كلام جديد")); await s.b.post(`/app/funnels/${f.id}/live`, {}); const b = new Browser(), t = await b.get(u); assert.equal(t.status, 200); assert.ok(t.text.includes("كلام جديد"));
  const o = await b.post(u, { offer: 1, price: 1, name: "B", phone: phone(), address: "x", zone: z }); assert.equal(o.status, 200, o.error); assert.equal((await last()).total, 18000);
});
test("the board: a card dropped far ahead walks through each step, and wrong moves are refused", async () => {
  assert.equal(stepFor("delivered", "new"), null); assert.equal(stepFor("new", "nowhere"), null);
  await order(s, [[p.v, 1]]); const o = await last(), before = (await s.db((d) => d.one("select on_hand from stock_levels where variant_id = $1", [p.v]))).on_hand, at = () => s.db((d) => d.one("select status from orders where id = $1", [o.id])).then((r: any) => r.status);
  const r = await s.b.post(`/app/orders/${o.id}/to`, { to: "shipped", back: "board" }); assert.equal(r.status, 200, r.error); assert.equal(await at(), "shipped"); assert.equal((await s.db((d) => d.one("select on_hand from stock_levels where variant_id = $1", [p.v]))).on_hand, before - 1, "the goods left the shelf once");
  assert.ok((await s.b.post(`/app/orders/${o.id}/to`, { to: "new", back: "board" })).status >= 400); assert.equal(await at(), "shipped"); const x = await openShop(); assert.equal((await x.b.post(`/app/orders/${o.id}/to`, { to: "delivered", back: "board" })).status, 404); assert.match((await s.b.get("/app/orders/board")).text, new RegExp(o.id));
  assert.equal((await s.b.post(`/app/orders/${o.id}/to`, { to: "delivered", back: "board" })).status, 200); const money = await s.b.get("/app/orders/settle"); assert.equal(money.status, 200); assert.match(money.text, new RegExp(o.id), "a delivered order waits for the courier's cash");
});
