/** Parts that every template shares. They take the template's letters, colours and corners, and add nothing of their own. */
import type { Child } from "hono/jsx";
import type { Part } from "../../themes/index.ts";
import { videoId } from "../../themes/elements.ts";
import { I, Img, L, Paras, go, pairs, type Ctx } from "../../themes/kit.tsx";
import { whatsapp } from "../http.tsx";

const Hint = ({ x, ar, en }: { x: Ctx; ar: string; en: string }) => (x.preview ? <p class="x-hint">{x.t(ar, en)}</p> : null);
/** Where a button goes. Phone and WhatsApp come from the shop's own settings. */
export function target(x: Ctx, link: string | undefined, fallback: string) {
  const v = link || fallback, { phone } = x.set;
  if (v === "tel:") return phone ? `tel:${phone}` : go(x, "/shop");
  if (v === "wa:") return (phone && whatsapp(phone, x.store.country, "")) || go(x, "/shop");
  return v.startsWith("#") ? v : go(x, v);
}
const Go = ({ x, s, to = "/shop" }: { x: Ctx; s: Part; to?: string }) => { const w = L(x, s, "button"); return w ? <a class="btn" href={target(x, s.link, to)}>{w}</a> : null; };
const H = ({ x, s }: { x: Ctx; s: Part }) => { const w = L(x, s, "title"); return w ? <h2>{w}</h2> : null; };
const P = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
/** The badge's icon comes from its words, so the owner never has to pick one. */
const SIGNS: [RegExp, string][] = [
  [/توصيل|شحن|deliver|ship/i, "M3 6h11v10H3zM14 9h4l3 4v3h-7M7.5 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM17 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z"], [/هدي|تغليف|gift|wrap/i, "M4 9h16v4H4zM5.5 13v7h13v-7M12 9v11M12 9c-5 0-5-5-2-5 2 0 2 3 2 5zM12 9c5 0 5-5 2-5-2 0-2 3-2 5z"],
  [/دفع|كاش|نقد|cash|pay/i, "M3 7h18v10H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM6 10v4M18 10v4"], [/ضمان|كفال|أصلي|guarant|warrant|original/i, "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4"],
  [/إرجاع|رجّ?ع|تبديل|return|exchange/i, "M4 9h11a5 5 0 0 1 0 10H8M4 9l4-4M4 9l4 4"], [/منرد|اتصل|واتساب|خدمة|دعم|answer|call|whatsapp|support/i, "M6 4h3.5l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5V18a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2z"],
  [/طبيعي|عضوي|natural|organic/i, "M5 19C5 9 11 5 20 4c0 9-4 15-12 14M5 20c2-5 5-8 9-10"], [/يوم|ساع|سريع|day|hour|fast/i, "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"], [/عائل|أهل|أطفال|حب|kid|famil|love/i, "M12 20S4 15 4 9a4 4 0 0 1 8-1.5A4 4 0 0 1 20 9c0 6-8 11-8 11z"],
];
export const Badges = ({ x, items }: { x: Ctx; items: string }) => { const l = items.split("\n").map((v) => v.trim()).filter(Boolean); return l.length ? <ul class="x-badges">{l.map((w) => { const g = SIGNS.find(([r]) => r.test(w)); return <li>{g ? <P d={g[1]} /> : I.check}<span>{w}</span></li>; })}</ul> : null; };

const DRAW: Partial<Record<Part["type"], (x: Ctx, s: Part) => Child>> = {
  picture: (x, s) => <section class={`x-pic x-${s.side ?? "start"}${s.image ? "" : " x-bare"}`}>{s.image ? <Img x={x} src={s.image} sizes={s.side === "behind" ? "100vw" : "(max-width:780px) 100vw, 50vw"} /> : <Hint x={x} ar="اختر صورة لهالجزء." en="Choose a picture for this part." />}<div><H x={x} s={s} /><Paras text={L(x, s, "text")} /><Go x={x} s={s} /></div></section>,
  gallery: (x, s) => <section class="x-gal"><H x={x} s={s} />{s.images?.length ? <ul class={`n${Math.min(s.images.length, 7)}`}>{s.images.map((src: string) => <li><Img x={x} src={src} sizes="(max-width:780px) 50vw, 33vw" /></li>)}</ul> : <Hint x={x} ar="ارفع صورك وبتترتّب لحالها." en="Upload your pictures and they arrange themselves." />}</section>,
  quotes: (x, s) => { const l = pairs(L(x, s, "items")); return l.length ? <section class="x-say"><H x={x} s={s} /><div>{l.map(([a, b]) => <figure><blockquote>{a}</blockquote>{b && <figcaption>{b}</figcaption>}</figure>)}</div></section> : <Hint x={x} ar="اكتب كلام حقيقي من زبائنك. الزوار ما بيشوفوا هالجزء قبل ما تكتبه." en="Write true words from your buyers. Visitors do not see this part until you do." />; },
  ticker: (x, s) => { const w = L(x, s, "text"); return w ? <section class="x-tick"><p>{w}</p>{[1, 2, 3, 4, 5, 6, 7].map(() => <p aria-hidden="true">{w}</p>)}</section> : null; },
  words: (x, s) => <section class="x-words"><H x={x} s={s} /><Paras text={L(x, s, "text")} /><Go x={x} s={s} /></section>,
  checks: (x, s) => <section class="x-checks"><H x={x} s={s} /><ul>{pairs(L(x, s, "items")).map(([a, b]) => <li>{I.check}<div><strong>{a}</strong>{b && <span>{b}</span>}</div></li>)}</ul></section>,
  steps: (x, s) => <section class="x-steps"><H x={x} s={s} /><ol>{pairs(L(x, s, "items")).map(([a, b], i) => <li><b>{i + 1}</b><strong>{a}</strong>{b && <span>{b}</span>}</li>)}</ol></section>,
  badges: (x, s) => <section class="x-badge"><Badges x={x} items={L(x, s, "items")} /></section>,
  numbers: (x, s) => <section class="x-nums"><dl>{pairs(L(x, s, "items")).map(([a, b]) => <div><dt>{b}</dt><dd>{a}</dd></div>)}</dl></section>,
  compare: (x, s) => <section class="x-vs"><H x={x} s={s} /><table><thead><tr><td></td><th scope="col">{L(x, s, "us")}</th><th scope="col">{L(x, s, "them")}</th></tr></thead><tbody>{pairs(L(x, s, "items")).map(([a, b, c]) => <tr><th scope="row">{a}</th><td class="yes">{I.check}<span>{b || x.t("موجود", "Yes")}</span></td><td class="no">{I.close}<span>{c || x.t("مش موجود", "No")}</span></td></tr>)}</tbody></table></section>,
  promise: (x, s) => <section class="x-vow"><P d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4" /><H x={x} s={s} /><Paras text={L(x, s, "text")} /></section>,
  /** One picture over the other. A range input moves the line, so fingers, mouse and arrow keys all work. */
  ba: (x, s) => <section class="x-ba"><H x={x} s={s} /><Paras text={L(x, s, "text")} />{s.image && s.image2 ? <div data-ba><Img x={x} src={s.image2} sizes="(max-width:780px) 100vw, 900px" alt={x.t("بعد", "After")} /><Img x={x} src={s.image} sizes="(max-width:780px) 100vw, 900px" alt={x.t("قبل", "Before")} cls="top" /><i>{x.t("قبل", "Before")}</i><i>{x.t("بعد", "After")}</i><input type="range" min="0" max="100" value="50" aria-label={x.t("حرّك لتشوف الفرق", "Move to see the difference")} /></div> : <Hint x={x} ar="اختر صورتين: قبل وبعد، بنفس الزاوية." en="Choose two pictures from the same angle: before and after." />}</section>,
  video: (x, s) => { const id = videoId(s.video ?? ""); return <section class="x-video"><H x={x} s={s} />{id ? <div><iframe src={`https://www.youtube-nocookie.com/embed/${id}?rel=0`} title={L(x, s, "title") || x.t("فيديو", "Video")} loading="lazy" allow="fullscreen; picture-in-picture" allowfullscreen></iframe></div> : <Hint x={x} ar="الصق رابط الفيديو من يوتيوب." en="Paste a YouTube link." />}</section>; },
  /** Counts to a date the owner set. When it passes, the part is gone: it never starts again. */
  until: (x, s) => { const at = s.until ? Date.parse(`${s.until}:00+03:00`) : 0, left = at - Date.now(); if (left <= 0) return <Hint x={x} ar={s.until ? "هالتاريخ راح، فالزبائن ما بيشوفوا العدّاد." : "اختر تاريخ حقيقي بينتهي فيه العرض."} en={s.until ? "This date has passed, so buyers do not see the countdown." : "Choose the true date the offer ends."} />; const n = [Math.floor(left / 864e5), Math.floor(left / 36e5) % 24, Math.floor(left / 6e4) % 60, Math.floor(left / 1e3) % 60], w = [x.t("يوم", "days"), x.t("ساعة", "hours"), x.t("دقيقة", "minutes"), x.t("ثانية", "seconds")]; return <section class="x-until" data-until={at}><H x={x} s={s} /><p role="timer">{n.map((v, i) => <span><b>{String(v).padStart(2, "0")}</b><small>{w[i]}</small></span>)}</p></section>; },
  button: (x, s) => <section class={`x-btn x-${s.size ?? "m"}`}><Go x={x} s={s} /></section>,
  gap: (_, s) => <div class={`x-gap x-${s.size ?? "m"}`}></div>,
  line: () => <hr class="x-line" />,
};
export const Shared = ({ x, s }: { x: Ctx; s: Part }): Child => DRAW[s.type]?.(x, s) ?? null;
