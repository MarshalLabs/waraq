import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is missing. Copy .env.example to .env and fill it in.`);
  return v;
}
const prod = process.env.NODE_ENV === "production";
const secret = Buffer.from(need("APP_SECRET"), "base64");
if (secret.length < 32) throw new Error("APP_SECRET must be at least 32 random bytes (openssl rand -base64 32).");
const origin = new URL(process.env.APP_ORIGIN ?? "http://localhost:4000").origin;
if (prod && !origin.startsWith("https://")) throw new Error("APP_ORIGIN must be https in production.");
if (prod && !process.env.STORE_DOMAIN) throw new Error("STORE_DOMAIN is required in production: stores must not share a host with the panel.");

export const config = {
  prod, secret, origin,
  /** The demo site links to the sample shops. */
  demo: process.env.DEMO === "1",
  port: Number(process.env.PORT ?? 4000),
  appUrl: need("DATABASE_APP_URL"),
  authUrl: need("DATABASE_AUTH_URL"),
  storeDomain: process.env.STORE_DOMAIN ?? "",
  trustProxy: process.env.TRUST_PROXY === "1",
  /** smtps://user:password@mail.example.com — empty means emails are not sent. */
  smtp: process.env.SMTP_URL ?? "",
  mailFrom: process.env.MAIL_FROM ?? "Kolshi <no-reply@localhost>",
  /** Where people pay for their plan, shown on the plan page. */
  payTo: process.env.PLAN_PAY_TO ?? "",
  dataDir: process.env.DATA_DIR ?? "./data",
};
