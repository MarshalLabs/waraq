import { Hono } from "hono";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { readFile } from "node:fs/promises";

const FONT_DIR = new URL("../../node_modules/@fontsource/", import.meta.url), PUBLIC = new URL("../../public/", import.meta.url);
const TYPES: Record<string, string> = { css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", svg: "image/svg+xml" };
const files = new Map(readdirSync(PUBLIC).filter((n) => /\.\w+$/.test(n)).map((n) => { const b = readFileSync(new URL(n, PUBLIC)); return [n, { b, v: createHash("sha256").update(b).digest("hex").slice(0, 10) }]; }));
/** Address with a content version, so browsers keep files forever and still get new ones at once. */
export const asset = (name: string) => `/assets/${name}?v=${files.get(name)?.v ?? 0}`;
export const fontHref = (family: string) => `/assets/fonts/${family.toLowerCase().replace(/ /g, "-")}.css`;

const FOREVER = "public, max-age=31536000, immutable";
export const assets = new Hono();
assets.get("/demo/:shop{[a-z]+}/:file{[a-z0-9-]+\\.webp}", async (c) => {
  const b = await readFile(new URL(`demo/${c.req.param("shop")}/${c.req.param("file")}`, PUBLIC)).catch(() => null);
  return b ? c.body(new Uint8Array(b), 200, { "Content-Type": "image/webp", "Cache-Control": "public, max-age=604800" }) : c.notFound();
});
assets.get("/photos/:file{[a-z-]+\\.webp}", async (c) => {
  const b = await readFile(new URL(`photos/${c.req.param("file")}`, PUBLIC)).catch(() => null);
  return b ? c.body(new Uint8Array(b), 200, { "Content-Type": "image/webp", "Cache-Control": "public, max-age=604800" }) : c.notFound();
});
assets.get("/fonts/:file{[a-z0-9-]+\\.css}", async (c) => {
  const f = c.req.param("file").replace(".css", ""), dir = new URL(`${f}/`, FONT_DIR);
  if (!existsSync(dir)) return c.notFound();
  let css = "";
  for (const w of [300, 400, 500, 600, 700, 800, 900]) {
    const u = new URL(`${w}.css`, dir); if (!existsSync(u)) continue;
    css += (await readFile(u, "utf8")).replace(/\/\*[\s\S]*?\*\//g, "").split("@font-face").filter((b) => /-(arabic|latin)-\d/.test(b)).map((b) => "@font-face" + b).join("").replace(/url\(\.\/files\//g, `url(/assets/fonts/${f}/`);
  }
  return c.body(css, 200, { "Content-Type": TYPES.css, "Cache-Control": FOREVER });
});
assets.get("/fonts/:family{[a-z0-9-]+}/:file{[a-z0-9-]+\\.woff2}", async (c) => {
  const b = await readFile(new URL(`${c.req.param("family")}/files/${c.req.param("file")}`, FONT_DIR)).catch(() => null);
  return b ? c.body(new Uint8Array(b), 200, { "Content-Type": "font/woff2", "Cache-Control": FOREVER }) : c.notFound();
});
assets.get("/:file{[a-z0-9.-]+}", (c) => {
  const f = files.get(c.req.param("file"));
  return f ? c.body(new Uint8Array(f.b), 200, { "Content-Type": TYPES[c.req.param("file").split(".").pop()!] ?? "application/octet-stream", "Cache-Control": c.req.query("v") ? FOREVER : "public, max-age=3600" }) : c.notFound();
});
