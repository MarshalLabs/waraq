import { serve } from "@hono/node-server";
import { app } from "./app.tsx";
import { config } from "./config.ts";
import { closeDb, iam } from "./db.ts";
import { saveHits } from "./modules/store.ts";
import { remindPlans } from "./modules/after.ts";
import { loadDomains } from "./modules/domains.ts";
import { work } from "./modules/outbox.ts";
import { dropOldBaskets, eraseClosed } from "./modules/takeout.ts";

await loadDomains();
const quiet = (what: string, f: () => Promise<unknown>) => { let busy = false; return () => { if (busy) return; busy = true; f().catch((e) => console.error(JSON.stringify({ at: new Date().toISOString(), error: `${what}: ${e.message}` }))).finally(() => (busy = false)); }; };
const jobs = [setInterval(quiet("outbox", () => work()), 4000), setInterval(quiet("domains", loadDomains), 30_000), setInterval(quiet("daily", async () => { await remindPlans(); await eraseClosed(); await dropOldBaskets(); await iam.run("delete from iam.email_keys where expires_at < now() - interval '7 days'"); await iam.run("delete from iam.outbox where state <> 'waiting' and created_at < now() - interval '90 days'"); }), 3600_000)];
const server = serve({ fetch: app.fetch, port: config.port }, (i) => console.log(`Kolshi is running: ${config.origin} (port ${i.port})`));
const clean = setInterval(() => { iam.run("delete from iam.sessions where expires_at < now()").catch(() => {}); iam.run("delete from iam.rate_limits where resets_at < now()").catch(() => {}); }, 3600_000);
const views = setInterval(saveHits, 5000);
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => { clearInterval(clean); clearInterval(views); jobs.forEach(clearInterval); server.close(() => saveHits().then(closeDb).then(() => process.exit(0))); });
