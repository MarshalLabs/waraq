/** A shop's own web address. The owner proves it with a DNS record, so nobody can claim an address that is not theirs. */
import { Resolver } from "node:dns/promises";
import { config } from "../config.ts";
import { token } from "../core/crypto.ts";
import { UserError } from "../core/util.ts";
import { iam } from "../db.ts";

type Lookup = { txt(h: string): Promise<string[]>; points(h: string): Promise<string[]> };
const dns = new Resolver({ timeout: 4000, tries: 2 }), none = () => [] as string[];
const real: Lookup = {
  txt: (h) => dns.resolveTxt(h).then((l) => l.map((p) => p.join("")), none),
  points: async (h) => [...(await dns.resolveCname(h).catch(none)), ...(await dns.resolve4(h).catch(none))],
};
let look = real; export const lookWith = (l: Lookup | null) => { look = l ?? real; };

const live = new Map<string, string>(); // host → shop address
export const shopAt = (host: string) => live.get(host);
export async function loadDomains() {
  const l = await iam.all("select d.host, t.slug from iam.domains d join iam.tenants t on t.id = d.tenant_id where d.verified_at is not null and t.status = 'active'");
  live.clear(); for (const d of l) live.set(d.host, d.slug);
}
export const domains = (tenant: string) => iam.all("select * from iam.domains where tenant_id = $1 order by created_at", [tenant]);
export function cleanHost(v: string): string {
  let h = v.trim().toLowerCase().replace(/^https?:\/\//, "").split(/[/?#:]/)[0].replace(/\.$/, "");
  try { h = new URL(`http://${h}`).hostname; } catch { h = ""; } // Arabic names become their xn-- form
  const bad = () => new UserError("اكتب الدومين لحاله، مثل: www.my-shop.com", "Enter only the domain, such as: www.my-shop.com");
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) || /^[\d.]+$/.test(h) || h.length > 180) throw bad();
  const ours = [new URL(config.origin).hostname, config.storeDomain].filter(Boolean); if (ours.some((o) => h === o || h.endsWith("." + o)) || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) throw bad();
  return h;
}
export async function addDomain(tenant: string, v: string) {
  const host = cleanHost(v); if ((await domains(tenant)).length >= 5) throw new UserError("5 دومينات بالكثير.", "Five domains at most.");
  // An unproven claim by another shop does not block the real owner: the newest claim replaces it, and only DNS decides.
  await iam.run("delete from iam.domains where host = $1 and verified_at is null and tenant_id <> $2", [host, tenant]);
  await iam.run("insert into iam.domains(host, tenant_id, token) values ($1,$2,$3) on conflict (host) do nothing", [host, tenant, `kolshi-${token(15)}`]);
  if (!(await iam.one("select 1 from iam.domains where host = $1 and tenant_id = $2", [host, tenant]))) throw new UserError("هذا الدومين مربوط بمتجر ثاني.", "This domain is connected to another shop.", 409);
}
export async function dropDomain(tenant: string, host: string) { await iam.run("delete from iam.domains where host = $1 and tenant_id = $2", [host, tenant]); await loadDomains(); }
export async function checkDomain(tenant: string, host: string): Promise<{ txt: boolean; points: boolean }> {
  const d = await iam.one("select host, token from iam.domains where host = $1 and tenant_id = $2", [host, tenant]); if (!d) throw new UserError("الدومين غير موجود.", "This domain does not exist.", 404);
  const t = await look.txt(`_kolshi.${host}`), p = await look.points(host), ok = t.includes(d.token);
  if (ok) { await iam.run("update iam.domains set verified_at = now() where host = $1 and tenant_id = $2", [host, tenant]); await loadDomains(); }
  return { txt: ok, points: p.length > 0 };
}
