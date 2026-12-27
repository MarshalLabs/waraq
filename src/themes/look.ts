/** The design studio's rules: what an owner may change, and the style it turns into. Every value is checked here, and text stays readable whatever colours are picked. */
import { z } from "zod";
import { readable } from "./index.ts";

/** Family → size that looks like 16px of the others, and the weight for headings. Arabic faces differ a lot in how big they draw. */
export const FONTS: Record<string, { px: number; w: number; kind: "plain" | "book" | "loud" }> = {
  "IBM Plex Sans Arabic": { px: 16, w: 700, kind: "plain" }, Alexandria: { px: 15.5, w: 600, kind: "plain" }, Cairo: { px: 16.5, w: 800, kind: "plain" }, Tajawal: { px: 17.5, w: 800, kind: "plain" }, Almarai: { px: 16.5, w: 800, kind: "plain" },
  "Readex Pro": { px: 16, w: 300, kind: "plain" }, Vazirmatn: { px: 16.5, w: 800, kind: "plain" }, "Noto Kufi Arabic": { px: 15.5, w: 700, kind: "plain" }, Kufam: { px: 16.5, w: 900, kind: "plain" }, Changa: { px: 17.5, w: 700, kind: "plain" },
  "Baloo Bhaijaan 2": { px: 17.5, w: 800, kind: "loud" }, "El Messiri": { px: 17, w: 600, kind: "book" }, "Reem Kufi": { px: 17.5, w: 500, kind: "book" }, Amiri: { px: 19, w: 700, kind: "book" }, "Markazi Text": { px: 20.5, w: 600, kind: "book" }, Mirza: { px: 20.5, w: 600, kind: "book" },
  "Aref Ruqaa": { px: 19, w: 400, kind: "book" }, Gulzar: { px: 18, w: 400, kind: "book" }, Rakkas: { px: 19, w: 400, kind: "loud" }, Lalezar: { px: 18, w: 400, kind: "loud" }, Marhey: { px: 16.5, w: 700, kind: "loud" }, Lemonada: { px: 15.5, w: 700, kind: "loud" },
};
const hex = z.string().toLowerCase().regex(/^#[0-9a-f]{6}$/).optional().catch(undefined), font = z.string().refine((f) => f in FONTS).optional().catch(undefined);
const pick = <T extends string>(...v: [T, ...T[]]) => z.enum(v).optional().catch(undefined);
/** Extra rules an expert may write. Nothing in it can load from outside, close the style block or hide behind an escape. */
export const cleanCss = (s: string) => (/[<\\]|@import|@font-face|@charset|@namespace|url\s*\(|\bsrc\s*\(|image-set|expression\s*\(|javascript:/i.test(s) ? null : s);
export const lookSchema = z.object({
  bg: hex, ink: hex, accent: hex, dark: hex, pop: hex, head: font, text: font,
  size: z.coerce.number().int().min(85).max(130).optional().catch(undefined), title: z.coerce.number().int().min(60).max(140).optional().catch(undefined),
  round: z.coerce.number().int().min(0).max(32).optional().catch(undefined), wide: z.coerce.number().int().min(0).max(200).optional().catch(undefined),
  btn: pick("fill", "line", "lift", "soft"), btnsize: pick("small", "big"), bold: pick("thin", "bold"), stick: pick("yes", "no"), move: pick("yes", "no"),
  css: z.string().max(4000).optional().catch(undefined),
});
export type Look = z.infer<typeof lookSchema>;
export const sectionLook = z.object({ bg: hex, ink: hex, space: z.coerce.number().int().min(0).max(3).optional().catch(undefined), align: pick("start", "center"), show: pick("none", "phone", "wide") }).optional().catch(undefined);
export type SectionLook = z.infer<typeof sectionLook>;

const light = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export const blend = (a: string, b: string, k: number) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
/** The wanted text colour when it can be read on this background, otherwise the closest one that can. */
export const on = (bg: string, want?: string, min = 4.5) => (want && contrast(bg, want) >= min ? want : readable(bg));

/** The owner's changes as style rules for one template. `base` holds the template's own colours, for the ones left alone. */
export function lookCss(theme: string, l: Look, base: { bg: string; ink: string }): string {
  const v: string[] = [], r: string[] = [], me = `body.t-${theme}`, bg = l.bg ?? base.bg, ink = on(bg, l.ink ?? base.ink);
  if (l.bg || l.ink) v.push(`--bg:${bg}`, `--ink:${ink}`, `--soft:${blend(bg, ink, 0.07)}`, `--paper:${blend(bg, ink, 0.04)}`, `--line:color-mix(in srgb,${ink} 18%,transparent)`);
  if (l.accent) v.push(`--accent:${l.accent}`, `--on:${readable(l.accent)}`);
  if (l.dark) v.push(`--dark:${l.dark}`, `--dt:${on(l.dark, bg)}`);
  if (l.pop) v.push(`--pop:${l.pop}`, `--pop2:${l.pop}`, `--desk:${l.pop}`, `--pt:${on(l.pop, l.ink ?? base.ink)}`, `--pt2:${on(l.pop, l.ink ?? base.ink)}`, `--pk:${on(l.pop, l.ink ?? base.ink)}`);
  if ((l.pop || l.dark) && !(l.pop && l.dark && contrast(l.pop, l.dark) >= 3)) v.push(`--dpop:${l.dark ? on(l.dark, l.pop, 3) : "var(--dt)"}`);
  if (l.head) v.push(`--display:"${l.head}"`, `--w:${FONTS[l.head].w}`);
  if (l.text) v.push(`--text:"${l.text}"`, "--z:1");
  if (l.bold) v.push(`--w:${l.bold === "bold" ? 800 : 300}`);
  if (l.text || l.size) r.push(`${me}{font-size:${l.text ? ((FONTS[l.text].px * (l.size ?? 100)) / 100).toFixed(2) + "px" : `calc(${l.size}% * var(--own,1.03))`}}`);
  if (l.title) r.push(`${me} main :is(h1,h2){zoom:${l.title / 100}}`);
  if (l.round !== undefined) { v.push(`--r:${l.round}px`); r.push(`${me} .btn,${me} .quick{border-radius:${l.round > 28 ? 99 : l.round}px}`); }
  if (l.wide !== undefined) v.push(`--pad:clamp(16px,${((4 * l.wide) / 100 + 1).toFixed(1)}vw,${Math.round(l.wide * 1.6 + 16)}px)`);
  if (l.btn === "line") r.push(`${me} .btn:not(.ghost){background:transparent;color:inherit;border:2px solid currentColor}`);
  if (l.btn === "soft") r.push(`${me} .btn:not(.ghost){background:color-mix(in srgb,var(--accent) 16%,var(--bg));color:var(--ink);border-color:transparent}`);
  if (l.btn === "lift") r.push(`${me} .btn:not(.ghost){box-shadow:5px 5px 0 color-mix(in srgb,currentColor 0%,var(--ink));border-color:var(--ink)}${me} .btn:not(.ghost):active{translate:4px 4px;box-shadow:1px 1px 0 var(--ink)}`);
  if (l.btnsize) r.push(`${me} .btn{${l.btnsize === "big" ? "min-height:64px;padding-inline:38px;font-size:1.14em" : "min-height:44px;padding-inline:20px"}}`);
  if (l.stick === "yes") r.push(`${me} #top{position:sticky;top:0;z-index:45;background:var(--bg)}`);
  if (l.move === "no") r.push(`${me} *{animation:none!important;transition:none!important}`);
  const css = l.css ? cleanCss(l.css) : "";
  return (v.length ? `${me}{${v.join(";")}}` : "") + r.join("") + (css ? `\n${css}` : "");
}
/** One part of the page with its own colours: every role gets them, so it works in all templates. */
export function sectionCss(i: number, l: SectionLook, ink: string): string {
  if (!l) return ""; const me = `body .sct.s${i}`, r: string[] = [];
  const any = l.bg || l.ink || l.space !== undefined || l.align; if (any) r.push(`${me}{display:block;clear:both}`);
  if (l.bg || l.ink) { const bg = l.bg, t = bg ? on(bg, l.ink ?? ink) : l.ink!; r.push(`${me}{${bg ? `--bg:${bg};--pop:${bg};--pop2:${bg};--dark:${bg};--desk:${bg};--soft:${blend(bg, t, 0.08)};--paper:${bg};background:${bg};` : ""}--ink:${t};--pt:${t};--pt2:${t};--pk:${t};--dt:${t};--dpop:${t};--line:color-mix(in srgb,${t} 22%,transparent);color:${t}}`); }
  if (l.space !== undefined) r.push(`${me}{padding-block:${[0, 28, 64, 120][l.space]}px}`);
  if (l.align) r.push(`${me}{text-align:${l.align}}${me} :is(h1,h2,p){${l.align === "center" ? "margin-inline:auto" : "margin-inline:0"}}`);
  if (l.show === "none") r.push(`${me}{display:none}`);
  if (l.show === "phone") r.push(`@media(min-width:781px){${me}{display:none}}`);
  if (l.show === "wide") r.push(`@media(max-width:780px){${me}{display:none}}`);
  return r.join("");
}

/** Complete looks to start from. They work on every template because every template is painted with the same five roles. */
export const LOOKS: { name: [string, string]; look: Look }[] = [
  { name: ["ليل وليمون", "Night and lemon"], look: { bg: "#101418", ink: "#f3f5ee", accent: "#d8f04a", dark: "#1c232a", pop: "#d8f04a", head: "Alexandria", text: "IBM Plex Sans Arabic", round: 4 } },
  { name: ["طين", "Clay"], look: { bg: "#f3e6da", ink: "#3b1f14", accent: "#b4472a", dark: "#3b1f14", pop: "#e2a070", head: "El Messiri", text: "Almarai", round: 0 } },
  { name: ["بحر", "Sea"], look: { bg: "#eef6f7", ink: "#0a2e3c", accent: "#006d8f", dark: "#0a2e3c", pop: "#7fd3d8", head: "Cairo", text: "Cairo", round: 10 } },
  { name: ["زيتون", "Olive"], look: { bg: "#f6f4e8", ink: "#2b3117", accent: "#5b6b1e", dark: "#2b3117", pop: "#c9cf7a", head: "Amiri", text: "Amiri", round: 2 } },
  { name: ["توت", "Berry"], look: { bg: "#fff5f7", ink: "#43102a", accent: "#b3124f", dark: "#43102a", pop: "#ffa9bf", head: "Marhey", text: "Tajawal", round: 24 } },
  { name: ["أبيض صارم", "Strict white"], look: { bg: "#ffffff", ink: "#0b0b0b", accent: "#0b0b0b", dark: "#0b0b0b", pop: "#e9e9e6", head: "Noto Kufi Arabic", text: "Noto Kufi Arabic", round: 0 } },
  { name: ["حلوى", "Candy"], look: { bg: "#fffbe9", ink: "#2a1a5e", accent: "#ff4f2e", dark: "#2a1a5e", pop: "#ffc933", head: "Baloo Bhaijaan 2", text: "Baloo Bhaijaan 2", round: 32 } },
  { name: ["كحلي وذهبي", "Navy and gold"], look: { bg: "#0f1b33", ink: "#f2e9d4", accent: "#e0b354", dark: "#0a1326", pop: "#e0b354", head: "Aref Ruqaa", text: "Markazi Text", round: 0 } },
];
