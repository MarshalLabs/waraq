/** Calls to outside services. Only the fixed hosts below can ever be reached, so nothing a person types can aim a request at another machine. */
export const PAYTABS: Record<string, string> = { JO: "https://secure-jordan.paytabs.com", SA: "https://secure.paytabs.sa", AE: "https://secure.paytabs.com", EG: "https://secure-egypt.paytabs.com", GLOBAL: "https://secure-global.paytabs.com" };
const HOSTS = new Set([...Object.values(PAYTABS), "https://graph.facebook.com", "https://business-api.tiktok.com", "https://tr.snapchat.com", "https://backend.jofotara.gov.jo"].map((u) => new URL(u).host));
export interface Reply { status: number; json: any; text: string }
export type Caller = (url: string, body: unknown, headers: Record<string, string>) => Promise<Reply>;

const real: Caller = async (url, body, headers) => {
  const u = new URL(url); if (u.protocol !== "https:" || !HOSTS.has(u.host)) throw new Error(`host not allowed: ${u.host}`);
  const r = await fetch(u, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(15_000) });
  const text = (await r.text()).slice(0, 500_000); let json: any = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text };
};
let caller = real;
export const call: Caller = (u, b, h) => caller(u, b, h);
/** Tests answer in place of the outside service. */
export const answerWith = (f: Caller | null) => { caller = f ?? real; };
