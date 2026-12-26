/** Plan requests, answered from the server.  npm run plans            shows who is waiting
 *                                            npm run plans -- yes ID  after the money is in the bank (or returned, for a refund)
 *                                            npm run plans -- no ID */
import { closeDb } from "./db.ts";
import { money } from "./core/util.ts";
import { answer, waiting } from "./modules/billing.ts";

const [say, id = ""] = process.argv.slice(2);
if (say === "yes" || say === "no") {
  const r = /^[0-9a-f-]{36}$/.test(id) ? await answer(id, say === "yes") : null;
  console.log(!r ? "No waiting request has this ID." : say === "no" ? `${r.shop}: refused. We emailed the owner.` : r.kind === "refund" ? `${r.shop}: marked as returned.` : `${r.shop}: ${r.plan} is paid until ${r.until.toISOString().slice(0, 10)}. We emailed the owner.`);
} else {
  const l = await waiting(); if (!l.length) console.log("Nobody is waiting.");
  for (const r of l) console.log(`${r.id}\n  ${r.kind === "refund" ? "REFUND" : `${r.plan}, ${r.months} months`}  ${money(r.amount, "JOD", "en")}  ${r.name} (${r.slug}, ${r.email})${r.note ? `\n  note: ${r.note}` : ""}`);
}
await closeDb();
