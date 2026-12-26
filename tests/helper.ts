// Every test talks to the real app and a real PostgreSQL, with the same restricted logins used in production.
const T = process.env.TEST_DB ?? "kolshi_test", at = (r: string) => process.env[`TEST_${r.toUpperCase()}_URL`] ?? `postgres://kolshi_${r}:dev@localhost:5432/${T}`;
Object.assign(process.env, { DATABASE_APP_URL: at("app"), DATABASE_AUTH_URL: at("auth"), DATABASE_OWNER_URL: at("owner"), APP_SECRET: "dGVzdC1vbmx5LXNlY3JldC1vZi0zMi1ieXRlcy1sb25nISE=", TRUST_PROXY: "1", NODE_ENV: "test", APP_ORIGIN: "http://localhost:4000", STORE_DOMAIN: "", DATA_DIR: "/tmp/kolshi-test-data" });
export const { app } = await import("../src/app.tsx");
export const { withTenant, rawAppPool, closeDb, iam } = await import("../src/db.ts");
import { randomBytes } from "node:crypto";

export const PW = "a long safe sentence 7";
export const rnd = () => randomBytes(4).toString("hex");
const ip = () => `10.${[...randomBytes(3)].join(".")}`;

/** A small browser: keeps cookies, sends Origin like a real one. */
export class Browser {
  jar = new Map<string, string>(); ip = ip(); csrf = "";
  headers(extra: Record<string, string> = {}) { return { host: "localhost:4000", "x-forwarded-for": this.ip, cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "), ...extra }; }
  async raw(path: string, init: RequestInit = {}) {
    const r = await app.request("http://localhost:4000" + path, init);
    for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(";")[0].split(/=(.*)/s); if (/max-age=0/i.test(c)) this.jar.delete(k); else this.jar.set(k, v); }
    return r;
  }
  async get(path: string) { const r = await this.raw(path, { headers: this.headers() }), text = await r.text(); this.csrf = /name="_csrf" value="([^"]+)"/.exec(text)?.[1] ?? this.csrf; return { status: r.status, text, headers: r.headers }; }
  async post(path: string, data: Record<string, any>, o: { csrf?: string; origin?: string | null } = {}) {
    const f = new FormData(); let multi = false;
    for (const [k, v] of Object.entries(data)) { if (v instanceof File) multi = true; f.set(k, v instanceof File ? v : String(v)); }
    if (this.csrf || o.csrf !== undefined) f.set("_csrf", o.csrf ?? this.csrf);
    const h = this.headers({ "x-fetch": "1", ...(o.origin === null ? {} : { origin: o.origin ?? "http://localhost:4000" }) });
    const r = await this.raw(path, { method: "POST", headers: h, body: multi ? f : new URLSearchParams(f as any) }), body = (await r.json().catch(() => ({}))) as any;
    return { status: r.status, to: body.to as string, error: body.error as string, body };
  }
}
export interface Shop { b: Browser; slug: string; email: string; id: string; user: string; db: (f: (d: any) => Promise<any>) => Promise<any> }
export async function openShop(place = "JO-JOD"): Promise<Shop> {
  const b = new Browser(), slug = "t" + rnd(), email = `${slug}@example.com`;
  const r = await b.post("/signup", { shop: `متجر ${slug}`, slug, place, theme: "waraq", name: "Test Owner", email, password: PW });
  if (r.to !== "/app") throw new Error("signup failed: " + r.error);
  await b.get("/app/account");
  const t = (await iam.one("select t.id, m.user_id from iam.tenants t join iam.memberships m on m.tenant_id = t.id where slug = $1", [slug]))!;
  return { b, slug, email, id: t.id, user: t.user_id, db: (f) => withTenant(t.id, t.user_id, f) };
}
/** Adds a product through the real form and returns its option id. */
export async function addProduct(s: Shop, p: { name?: string; price?: string; qty?: number; cost?: string } = {}) {
  const r = await s.b.post("/app/products/new", { name_ar: p.name ?? "كتاب " + rnd(), v0_price: p.price ?? "10", v0_qty: p.qty ?? 10, v0_cost: p.cost ?? "4", v0_title: "" });
  if (r.status !== 200) throw new Error(r.error);
  const v = await s.db((d) => d.one("select v.id, v.product_id, p.slug from variants v join products p on p.id = v.product_id order by p.created_at desc limit 1"));
  return { v: v.id as string, p: v.product_id as string, slug: v.slug as string };
}
export async function publish(s: Shop) { const r = await s.b.post("/app/store/publish", { on: 1 }); if (r.status !== 200) throw new Error(r.error); }
export const zone = (s: Shop) => s.db((d) => d.one("select id from shipping_zones order by sort limit 1")).then((r: any) => r.id as string);
export const phone = () => "079" + String(1000000 + (randomBytes(3).readUIntBE(0, 3) % 8999999));
export async function order(s: Shop, items: [string, number][], extra: Record<string, any> = {}, b = new Browser()) {
  for (const [v, q] of items) { const r = await b.post(`/s/${s.slug}/cart`, { variant: v, qty: q }); if (r.status !== 200) return { ...r, b }; }
  return { ...(await b.post(`/s/${s.slug}/checkout`, { name: "Buyer", phone: phone(), address: "Street 1", zone: await zone(s), payment: "cod", ...extra })), b };
}
/** The books must agree with themselves and with the shelves. */
export async function checkBooks(s: Shop) {
  return s.db(async (d) => {
    const t = await d.one("select coalesce(sum(debit),0)::bigint d, coalesce(sum(credit),0)::bigint c from journal_lines");
    const g = (code: string) => d.one("select coalesce(sum(debit - credit),0)::bigint n from journal_lines where account = $1", [code]).then((r: any) => r.n as number);
    const stock = (await d.one("select coalesce(sum(value),0)::bigint n from stock_levels")).n, moves = (await d.one("select coalesce(sum(value),0)::bigint n from stock_moves")).n, bad = await d.all("select 1 from stock_levels l where on_hand <> (select coalesce(sum(qty),0) from stock_moves m where m.variant_id = l.variant_id and m.location_id = l.location_id)");
    return { balanced: t.d === t.c, stockMatches: stock === (await g("1200")) && moves === stock, countsMatch: bad.length === 0, cash: await g("1000"), bank: await g("1010"), owed: await g("1100"), courier: await g("1110"), onTheWay: await g("1210"), sales: 0 - (await g("4000")), delivery: 0 - (await g("4010")), returns: await g("4900"), tax: 0 - (await g("2100")), cogs: await g("5000") };
  });
}
