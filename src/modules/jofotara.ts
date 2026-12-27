/** Jordan's national e-invoicing system (JoFotara). Makes the UBL 2.1 file the system asks for, and sends it with the shop's own keys.
 *  Built from the public format descriptions. It was never sent to the real system: the first real invoice should be checked by the shop's accountant. */
import { call } from "../core/net.ts";
import { audit } from "../core/audit.ts";
import { UserError } from "../core/util.ts";
import { withTenant, type Db, type Row } from "../db.ts";
import { next } from "./inventory.ts";
import { link, liveLink, trouble, type Link } from "./links.ts";
import { Final, Skip, queue, sendWith } from "./outbox.ts";

const x = (s: unknown) => String(s ?? "").replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "").replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
const jod = (v: number) => (v / 1000).toFixed(3);
/** Shares a whole amount over lines by weight. The shares always add up to the amount exactly. */
export function shareOut(amount: number, weights: number[]): number[] {
  const all = weights.reduce((a, b) => a + b, 0); if (!all) return weights.map((_, i) => (i ? 0 : amount));
  const raw = weights.map((w) => (amount * w) / all), out = raw.map(Math.floor); let left = amount - out.reduce((a, b) => a + b, 0);
  for (const i of raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]).map((p) => p[1])) { if (left <= 0) break; out[i]++; left--; }
  return out;
}
export interface InvoiceLine { name: string; qty: number; before: number; off: number; net: number; tax: number; gross: number }
/** Every line without tax, its share of the discount, and its tax. Sums equal the invoice the buyer has, to the last fils. */
export function invoiceLines(o: Row, items: Row[]): InvoiceLine[] {
  const parts = [...items.map((i) => ({ name: i.name as string, qty: i.qty as number, full: i.total as number, ship: false })), ...(o.shipping ? [{ name: "أجرة التوصيل", qty: 1, full: o.shipping as number, ship: true }] : [])];
  const offs = shareOut(o.discount, parts.map((p) => (p.ship ? 0 : p.full))), after = parts.map((p, i) => p.full - offs[i]), taxes = shareOut(o.tax, after);
  return parts.map((p, i) => {
    const net = after[i] - (o.tax_inclusive ? taxes[i] : 0), off = o.tax_inclusive ? Math.round((offs[i] * 10_000) / (10_000 + o.tax_bp)) : offs[i];
    return { name: p.name, qty: p.qty, before: net + off, off, net, tax: taxes[i], gross: net + taxes[i] };
  });
}
export function makeXml(p: { o: Row; items: Row[]; set: Row; link: Link; uuid: string; counter: number; date: string; original?: Row }): string {
  const { o, set } = p, taxed = o.tax_bp > 0, L = invoiceLines(o, p.items), sum = (k: "before" | "off" | "net" | "tax" | "gross") => L.reduce((a, l) => a + l[k], 0), owed = o.payment === "transfer" && !o.paid_at;
  const type = `0${owed ? 2 : 1}${taxed ? 2 : 1}`, cat = taxed ? "S" : "O", pct = (o.tax_bp / 100).toFixed(2), M = (tag: string, v: number) => `<cbc:${tag} currencyID="JO">${jod(v)}</cbc:${tag}>`;
  const scheme = `<cac:TaxScheme><cbc:ID schemeAgencyID="6" schemeID="UN/ECE 5153">VAT</cbc:ID></cac:TaxScheme>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2" xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2">
<cbc:ProfileID>reporting:1.0</cbc:ProfileID>
<cbc:ID>${x(p.original ? `R-${o.invoice_no}` : o.invoice_no)}</cbc:ID>
<cbc:UUID>${p.uuid}</cbc:UUID>
<cbc:IssueDate>${p.date}</cbc:IssueDate>
<cbc:InvoiceTypeCode name="${type}">${p.original ? 381 : 388}</cbc:InvoiceTypeCode>
<cbc:Note>${x(`طلب ${o.number}`)}</cbc:Note>
<cbc:DocumentCurrencyCode>JOD</cbc:DocumentCurrencyCode>
<cbc:TaxCurrencyCode>JOD</cbc:TaxCurrencyCode>
${p.original ? `<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${x(o.invoice_no)}</cbc:ID><cbc:UUID>${p.original.uuid}</cbc:UUID><cbc:DocumentDescription>${jod(o.total)}</cbc:DocumentDescription></cac:InvoiceDocumentReference></cac:BillingReference>\n` : ""}<cac:AdditionalDocumentReference><cbc:ID>ICV</cbc:ID><cbc:UUID>${p.counter}</cbc:UUID></cac:AdditionalDocumentReference>
<cac:AccountingSupplierParty><cac:Party><cac:PostalAddress><cac:Country><cbc:IdentificationCode>JO</cbc:IdentificationCode></cac:Country></cac:PostalAddress><cac:PartyTaxScheme><cbc:CompanyID>${x(set.tax_number)}</cbc:CompanyID>${scheme}</cac:PartyTaxScheme><cac:PartyLegalEntity><cbc:RegistrationName>${x(p.link.settings.legal || set.name_ar)}</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingSupplierParty>
<cac:AccountingCustomerParty><cac:Party><cac:PostalAddress><cac:Country><cbc:IdentificationCode>JO</cbc:IdentificationCode></cac:Country></cac:PostalAddress><cac:PartyTaxScheme>${scheme}</cac:PartyTaxScheme><cac:PartyLegalEntity><cbc:RegistrationName>${x(o.name)}</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party>${o.phone ? `<cac:AccountingContact><cbc:Telephone>${x(o.phone)}</cbc:Telephone></cac:AccountingContact>` : ""}</cac:AccountingCustomerParty>
<cac:SellerSupplierParty><cac:Party><cac:PartyIdentification><cbc:ID>${x(p.link.settings.source)}</cbc:ID></cac:PartyIdentification></cac:Party></cac:SellerSupplierParty>
${p.original ? `<cac:PaymentMeans><cbc:PaymentMeansCode listID="UN/ECE 4461">10</cbc:PaymentMeansCode><cbc:InstructionNote>${x("إرجاع بضاعة")}</cbc:InstructionNote></cac:PaymentMeans>\n` : ""}<cac:AllowanceCharge><cbc:ChargeIndicator>false</cbc:ChargeIndicator><cbc:AllowanceChargeReason>discount</cbc:AllowanceChargeReason>${M("Amount", sum("off"))}</cac:AllowanceCharge>
${taxed ? `<cac:TaxTotal>${M("TaxAmount", sum("tax"))}</cac:TaxTotal>\n` : ""}<cac:LegalMonetaryTotal>${M("TaxExclusiveAmount", sum("before"))}${M("TaxInclusiveAmount", sum("gross"))}${M("AllowanceTotalAmount", sum("off"))}${M("PayableAmount", sum("gross"))}</cac:LegalMonetaryTotal>
${L.map((l, i) => `<cac:InvoiceLine><cbc:ID>${i + 1}</cbc:ID><cbc:InvoicedQuantity unitCode="PCE">${l.qty}</cbc:InvoicedQuantity>${M("LineExtensionAmount", l.net)}${taxed ? `<cac:TaxTotal>${M("TaxAmount", l.tax)}${M("RoundingAmount", l.gross)}<cac:TaxSubtotal>${M("TaxAmount", l.tax)}<cac:TaxCategory><cbc:ID schemeAgencyID="6" schemeID="UN/ECE 5305">${cat}</cbc:ID><cbc:Percent>${pct}</cbc:Percent>${scheme}</cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal>` : ""}<cac:Item><cbc:Name>${x(l.name)}</cbc:Name></cac:Item><cac:Price><cbc:PriceAmount currencyID="JO">${Number((l.before / 1000 / l.qty).toFixed(9))}</cbc:PriceAmount><cac:AllowanceCharge><cbc:ChargeIndicator>false</cbc:ChargeIndicator><cbc:AllowanceChargeReason>DISCOUNT</cbc:AllowanceChargeReason>${M("Amount", l.off)}</cac:AllowanceCharge></cac:Price></cac:InvoiceLine>`).join("\n")}
</Invoice>
`;
}
/** Makes the file once and keeps it. The counter goes up by one for each file and never repeats. */
export async function prepare(db: Db, order: string, kind: "sale" | "return" = "sale"): Promise<Row> {
  const old = await db.one("select * from einvoices where order_id = $1 and kind = $2", [order, kind]); if (old) return old;
  const l = await link(db, "jofotara"), set = (await db.one("select * from settings"))!, o = await db.one("select *, invoiced_at::date::text as day from orders where id = $1 and invoice_no is not null for update", [order]);
  if (!o) throw new UserError("ما في فاتورة لهذا الطلب بعد. بتطلع لما الزبون يستلم.", "This order has no invoice yet. It is made when the buyer accepts the order.", 409);
  if (!l?.settings.source || !set.tax_number) throw new UserError("اكتب رقمك الضريبي ورقم تسلسل مصدر الدخل أولًا.", "Enter your tax number and income source number first.");
  if (kind === "return" && o.returned > 0) throw new UserError("هذا الطلب رجع على دفعات. اعمل إشعاره على موقع جوفوترة نفسه.", "This order came back in parts. Make its credit note on the JoFotara site itself.", 409);
  if (kind === "return" && o.status !== "returned") throw new UserError("الطلب مش مرتجع.", "This order was not returned.", 409);
  if (!o.name && o.total > 10_000_000) throw new UserError("فاتورة فوق 10,000 دينار بدها اسم الزبون.", "An invoice above 10,000 JOD needs the buyer's name.");
  const again = await db.one("select * from einvoices where order_id = $1 and kind = $2", [order, kind]); if (again) return again;
  const original = kind === "return" ? await prepare(db, order, "sale") : undefined, items = await db.all("select * from order_items where order_id = $1 order by id", [order]);
  const counter = await next(db, "einvoice"), uuid = (await db.one("select gen_random_uuid() u"))!.u, date = kind === "return" ? (await db.one("select current_date::text as d"))!.d : o.day;
  return (await db.one("insert into einvoices(order_id, kind, uuid, counter, xml) values ($1,$2,$3,$4,$5) returning *", [order, kind, uuid, counter, makeXml({ o, items, set, link: l, uuid, counter, date, original })]))!;
}
/** Queued when an order is delivered or returned, only for shops that connected their keys. */
export async function fileInvoice(tenant: string, order: string, status: string) {
  const kind = status === "delivered" ? "sale" : status === "returned" ? "return" : null; if (!kind) return;
  if (await withTenant(tenant, null, (d) => liveLink(d, "jofotara"))) await queue({ tenant, channel: "einvoice", kind, data: { order }, once: `jo:${order}:${kind}` });
}
sendWith("einvoice", async (r) => {
  const v = await withTenant(r.tenant_id, null, async (d) => { const l = await liveLink(d, "jofotara"); if (!l) throw new Skip("JoFotara is off"); try { return { l, e: await prepare(d, r.data.order, r.kind) }; } catch (e) { if (e instanceof UserError) throw new Final(e.message); throw e; } });
  if (v.e.state === "sent") return;
  const a = await call("https://backend.jofotara.gov.jo/core/invoices/", { invoice: Buffer.from(v.e.xml, "utf8").toString("base64") }, { "Client-Id": v.l.settings.client, "Secret-Key": v.l.secret });
  const st = a.json?.EINV_STATUS, why = JSON.stringify(a.json?.EINV_RESULTS?.ERRORS ?? a.json?.EINV_MESSAGE ?? a.text).slice(0, 600);
  if (a.status === 200 && (st === "SUBMITTED" || st === "ALREADY_SUBMITTED")) {
    await withTenant(r.tenant_id, null, async (d) => { await d.run("update einvoices set state = 'sent', sent_at = now(), qr = coalesce(nullif($3,''), qr), answer = '' where order_id = $1 and kind = $2", [r.data.order, r.kind, String(a.json.EINV_QR ?? "")]); await audit(d, "einvoice_sent", r.data.order, { kind: r.kind }); }); return;
  }
  if (a.status === 429 || a.status >= 502 || a.status === 0) throw new Error(`JoFotara ${a.status}`); // the system is busy or down
  await withTenant(r.tenant_id, null, async (d) => { await d.run("update einvoices set state = 'rejected', answer = $3 where order_id = $1 and kind = $2", [r.data.order, r.kind, `${a.status} ${why}`]); if (a.status === 403 || a.status === 401) await trouble(d, "jofotara", "wrong keys"); });
  throw new Final(`${a.status} ${why}`);
});
/** After fixing the cause: the file is made again with the same number and counter, then sent. */
export async function resend(tenant: string, order: string, kind: "sale" | "return") {
  await withTenant(tenant, null, async (d) => {
    const e = await d.one("select * from einvoices where order_id = $1 and kind = $2 for update", [order, kind]); if (e?.state === "sent") throw new UserError("هذه الفاتورة وصلت.", "This invoice was already accepted.", 409); if (!e) return;
    const l = (await link(d, "jofotara"))!, set = (await d.one("select * from settings"))!, o = (await d.one("select *, invoiced_at::date::text as day from orders where id = $1", [order]))!, items = await d.all("select * from order_items where order_id = $1 order by id", [order]), original = kind === "return" ? await d.one("select * from einvoices where order_id = $1 and kind = 'sale'", [order]) : undefined;
    await d.run("update einvoices set state = 'ready', answer = '', xml = $3 where order_id = $1 and kind = $2", [order, kind, makeXml({ o, items, set, link: l, uuid: e.uuid, counter: e.counter, date: kind === "return" ? e.created_at.toISOString().slice(0, 10) : o.day, original })]);
  });
  await queue({ tenant, channel: "einvoice", kind, data: { order }, once: `jo:${order}:${kind}:${Date.now()}` });
}
