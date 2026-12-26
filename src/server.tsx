import { serve } from "@hono/node-server";
import { app } from "./app.tsx";
import { config } from "./config.ts";
import { closeDb, iam } from "./db.ts";

const server = serve({ fetch: app.fetch, port: config.port }, (i) => console.log(`Kolshi is running: ${config.origin} (port ${i.port})`));
const clean = setInterval(() => { iam.run("delete from iam.sessions where expires_at < now()").catch(() => {}); iam.run("delete from iam.rate_limits where resets_at < now()").catch(() => {}); }, 3600_000);
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => { clearInterval(clean); server.close(() => closeDb().then(() => process.exit(0))); });
