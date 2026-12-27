// The design studio. The page keeps one state (parts + look), saves it as a draft, and shows it in the preview.
const ar = document.documentElement.lang === "ar", $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const offline = ar ? "تعذّر الاتصال. تأكد من الإنترنت وجرّب مرة ثانية." : "No connection. Check your internet and try again.";
const form = $("#sections"), box = $(".secs"), note = $(".saved"), view = $("#preview"), lookPane = $("[data-look]");
let look = JSON.parse(lookPane.dataset.look), timer, last = Promise.resolve(), quiet = false, dirty = false;

// ── reading and writing one part ──
const swatch = (el, v) => { const i = $("input", el); el.dataset.now = v ?? ""; i.value = v || el.dataset.base; $("[data-clear]", el).hidden = !v; };
const press = (seg, v) => $$("button", seg).forEach((b) => b.setAttribute("aria-pressed", b.value === (v ?? "")));
function thumbs(p) { const k = $("[data-json=images]", p), urls = JSON.parse(k.dataset.urls || "[]"); $("ul", p).replaceChildren(...urls.map((u, i) => { const li = document.createElement("li"), b = Object.assign(document.createElement("button"), { type: "button", textContent: "×" }); b.dataset.out = i; b.setAttribute("aria-label", ar ? "شيل الصورة" : "Remove picture"); li.append(Object.assign(new Image(72, 72), { src: u, alt: "" }), b); return li; })); }
/** Lists are kept as text ("a | b" on each line). The owner sees a box for each piece and never the signs. */
function rows(l) {
  const area = $("textarea", l), cols = JSON.parse(l.dataset.cols), out = $("div", l), bar = /\s*\|\s*/;
  const put = () => { area.value = [...out.children].map((r) => $$("input", r).map((i) => i.value.replace(/\|/g, "/").trim())).filter((v) => v.some(Boolean)).map((v) => v.join(" | ").replace(/( \| )+$/, "")).join("\n"); area.dispatchEvent(new Event("input", { bubbles: true })); };
  const row = (v = []) => { const r = document.createElement("p"); r.append(...cols.map((c, i) => Object.assign(document.createElement("input"), { value: v[i] ?? "", placeholder: c, ariaLabel: c })), Object.assign(document.createElement("button"), { type: "button", textContent: "×", ariaLabel: ar ? "احذف السطر" : "Remove line", onclick: () => { r.remove(); put(); } })); return r; };
  out.replaceChildren(...(area.value ? area.value.split("\n") : [""]).map((v) => row(v.split(bar)))); out.oninput = (e) => { e.stopPropagation(); put(); };
  $("[data-more]", l).onclick = () => { const r = row(); out.append(r); $("input", r).focus(); };
}
const dressUp = (s) => { $$(".many", s).forEach(thumbs); $$(".list", s).forEach(rows); return s; };
function readPart(s) {
  const o = { type: s.dataset.type }, l = {};
  $$("[data-f]", s).forEach((i) => { const k = i.dataset.f; if (k === "from") { if (i.value.startsWith("cat:")) { o.source = "all"; o.cat = i.value.slice(4); } else o.source = i.value; } else if (!/^image/.test(k) || i.value) o[k] = i.value; });
  $$("[data-json]", s).forEach((i) => (o[i.dataset.json] = JSON.parse(i.value)));
  $$("[data-colour]", s).forEach((e) => { if (e.dataset.now) l[e.dataset.colour] = e.dataset.now; }); $$("[data-seg]", s).forEach((e) => { const v = $("[aria-pressed=true]", e)?.value; if (v) l[e.dataset.seg] = v; });
  if (Object.keys(l).length) o.look = l; return o;
}
function makePart(o, urls = {}) {
  const s = $(`[data-tpl=${o.type}]`).content.firstElementChild.cloneNode(true);
  $$("[data-f]", s).forEach((i) => { const k = i.dataset.f; i.value = k === "from" ? (o.cat ? `cat:${o.cat}` : o.source) : o[k] ?? ""; if (/^image/.test(k)) { const im = $("img", i.parentNode); if (urls[o[k]]) im.src = urls[o[k]]; else if (!o[k]) im.removeAttribute("src"); $("[data-noimg]", i.parentNode).hidden = !o[k]; } });
  $$("[data-json]", s).forEach((i) => { const v = o[i.dataset.json]; if (!v) { i.remove(); return; } i.value = JSON.stringify(v); if (i.dataset.json === "images") i.dataset.urls = JSON.stringify(v.map((x) => urls[x] ?? "")); });
  dressUp(s); $$("[data-colour]", s).forEach((e) => swatch(e, o.look?.[e.dataset.colour])); $$("[data-seg]", s).forEach((e) => press(e, o.look?.[e.dataset.seg]));
  $("summary small", s).textContent = o.title_ar ?? o.text_ar ?? ""; return s;
}
const parts = () => [...box.children], pictures = {};
const learn = () => parts().forEach((s) => { const m = $("[data-json=images]", s); $$("[data-f=image],[data-f=image2]", s).forEach((i) => { if (i.value && $("img", i.parentNode).src) pictures[i.value] = $("img", i.parentNode).src; }); if (m) JSON.parse(m.value).forEach((id, k) => (pictures[id] = JSON.parse(m.dataset.urls || "[]")[k])); });
const snap = () => JSON.stringify({ parts: parts().map(readPart), look });

// ── undo ──
const past = [], next = []; let now;
const buttons = () => { $("[data-undo]").disabled = !past.length; $("[data-redo]").disabled = !next.length; };
const keep = () => { const s = snap(); if (s === now) return false; past.push(now); if (past.length > 80) past.shift(); next.length = 0; now = s; buttons(); return true; };
function go(from, to) { if (!from.length) return; learn(); to.push(now); now = from.pop(); const s = JSON.parse(now); look = s.look; box.replaceChildren(...s.parts.map((p) => makePart(p, pictures))); solo(); showLook(); buttons(); save(true); }

// ── saving ──
const tell = (m) => view.contentWindow?.postMessage({ studio: 1, ...m }, new URL(view.src).origin);
const words = () => parts().flatMap((s, i) => $$("input[data-f],textarea[data-f]", s).filter((x) => /^(title|text|button)_/.test(x.dataset.f)).map((x) => ({ i, k: x.dataset.f, v: x.value })));
/** `whole`: the parts themselves changed, so the page is drawn again. Otherwise only its style changes, at once. */
function save(whole) {
  clearTimeout(timer); note.textContent = note.dataset.wait; form.sections.value = JSON.stringify(parts().map(readPart)); form.look.value = JSON.stringify(look); dirty = false;
  const body = new URLSearchParams(new FormData(form));
  return (last = last.then(async () => {
    try {
      const r = await fetch(form.action, { method: "POST", body, headers: { "x-fetch": "1" } }), j = await r.json(); if (!r.ok) { note.textContent = j.error; dirty = true; return false; }
      note.textContent = j.fixed ? note.dataset.fixed : note.dataset.ok; style = j; if (whole && !quiet) view.contentWindow.location.replace(view.src); else tell({ css: j.css, fonts: j.fonts, words: words() }); quiet = false; return true;
    } catch { note.textContent = offline; dirty = true; return false; }
  }));
}
let style;
const soon = (whole, ms = 650) => { dirty = true; clearTimeout(timer); timer = setTimeout(() => { if (keep()) save(whole); else { note.textContent = note.dataset.ok; dirty = false; } }, ms); };
addEventListener("beforeunload", (e) => { if (dirty) e.preventDefault(); });

// ── tabs, sizes, pages ──
const tab = (k) => { $$("[data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === k)); $$("[data-pane]").forEach((p) => (p.hidden = p.dataset.pane !== k)); };
$$("[data-tab]").forEach((b) => b.addEventListener("click", () => tab(b.dataset.tab)));
$$("[data-size]").forEach((b) => b.addEventListener("click", () => { document.body.classList.toggle("onphone", b.dataset.size === "phone"); $$("[data-size]").forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
$("#where").addEventListener("change", (e) => (view.src = e.target.value));
$("[data-undo]").addEventListener("click", () => go(past, next)); $("[data-redo]").addEventListener("click", () => go(next, past));
/** Shortcuts go by the place of the key, not its letter, so they work with an Arabic keyboard too. The preview sends its keys here. */
function key(k) {
  const s = parts().find((x) => x.open), cmd = k.ctrl;
  if (cmd && k.code === "KeyZ") k.shift ? go(next, past) : go(past, next); else if (cmd && k.code === "KeyY") go(next, past); else if (k.code === "Escape") whole();
  else if (!s) return false; else if (cmd && k.code === "KeyD") { learn(); const n = makePart(readPart(s), pictures); s.after(n); after = parts().indexOf(n); soon(true, 0); }
  else if (k.code === "Delete") { learn(); s.remove(); solo(); soon(true, 0); } else if (k.alt && k.code === "ArrowUp" && s.previousElementSibling) { s.previousElementSibling.before(s); after = parts().indexOf(s); soon(true, 0); } else if (k.alt && k.code === "ArrowDown" && s.nextElementSibling) { s.nextElementSibling.after(s); after = parts().indexOf(s); soon(true, 0); } else return false;
  return true;
}
addEventListener("keydown", (e) => { if (e.target.matches("input:not([type=color],[type=range]),textarea,select") && e.code !== "Escape") return; if (key({ code: e.code, ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey, alt: e.altKey })) e.preventDefault(); });
/** One part at a time: when it is chosen, the list steps aside and only its own settings stay. */
function solo() { const s = parts().find((x) => x.open); box.parentNode.parentNode.classList.toggle("solo", !!s); if (s) $(".crumb b").textContent = $("summary>span", s).textContent; }
const whole = () => { parts().forEach((s) => (s.open = false)); solo(); tell({ pick: -1 }); };
box.addEventListener("toggle", solo, true); $("[data-all]").addEventListener("click", whole);

// ── the look ──
function showLook() {
  $$("[data-colour]", lookPane).forEach((e) => swatch(e, look[e.dataset.colour])); $$("[data-seg]", lookPane).forEach((e) => press(e, look[e.dataset.seg]));
  $$("[data-slide]", lookPane).forEach((e) => { const i = $("input", e), v = look[e.dataset.slide]; i.value = v ?? (e.dataset.slide === "round" ? 0 : 100); $("output", e).textContent = i.value + i.dataset.unit; });
  $$("[data-fonts]", lookPane).forEach((e) => $$("button", e).forEach((b) => b.setAttribute("aria-checked", b.value === (look[e.dataset.fonts] ?? "")))); $("#css").value = look.css ?? "";
}
const set = (k, v, ms = 90) => { if (v === "" || v === undefined) delete look[k]; else look[k] = v; soon(false, ms); };
const wear = (l) => { const css = look.css; look = { ...l, ...(css ? { css } : {}) }; showLook(); soon(false, 0); };
lookPane.addEventListener("input", (e) => {
  const s = e.target.closest("[data-slide]"), c = e.target.closest("[data-colour]");
  if (s) { $("output", s).textContent = e.target.value + e.target.dataset.unit; set(s.dataset.slide, +e.target.value); } else if (c) { swatch(c, e.target.value); set(c.dataset.colour, e.target.value); }
  else if (e.target.id === "css") { const bad = /[<\\]|@import|@font-face|@charset|@namespace|url\s*\(|image-set|expression\s*\(|javascript:/i.test(e.target.value); $("#csserr").hidden = !bad; if (!bad) set("css", e.target.value, 600); }
});
lookPane.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return; const c = b.closest("[data-colour]"), g = b.closest("[data-seg]"), f = b.closest("[data-fonts]");
  if (b.matches("[data-clear]")) { swatch(c, ""); set(c.dataset.colour, ""); } else if (g) { press(g, b.value); set(g.dataset.seg, b.value); } else if (f) { $$("button", f).forEach((x) => x.setAttribute("aria-checked", x === b)); set(f.dataset.fonts, b.value); }
  else if (b.dataset.ready) wear(JSON.parse(b.dataset.ready)); else if (b.matches("[data-reset]")) { look = {}; showLook(); soon(false, 0); }
  else if (b.matches("[data-mix]")) wear(mix(Math.random() * 360)); else if (b.dataset.fromlogo) logo(b.dataset.fromlogo);
});
// Fonts are fetched only when their list opens. Names and swatches are painted here because the page allows no style in its HTML.
const face = (b) => { const f = b.dataset.face, h = `/assets/fonts/${f.toLowerCase().replace(/ /g, "-")}.css`; if (!$(`link[href="${h}"]`)) document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: h })); $("b", b).style.fontFamily = `"${f}"`; };
$$(".grp").forEach((g) => g.addEventListener("toggle", () => { if (g.open) $$("[data-face]", g).forEach(face); }));
$$("[data-ready]").forEach((b) => { const l = JSON.parse(b.dataset.ready); face(b); b.style.background = l.bg; b.style.color = l.ink; b.style.setProperty("--a", l.accent); b.style.setProperty("--p", l.pop); b.style.setProperty("--d", l.dark); });
const hsl = (h, s, l) => { const f = (n) => { const k = (n + h / 30) % 12, a = (s * Math.min(l, 100 - l)) / 100; return Math.round((255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))) / 100).toString(16).padStart(2, "0"); }; return `#${f(0)}${f(8)}${f(4)}`; };
const PAIRS = [["Alexandria", "IBM Plex Sans Arabic"], ["Lalezar", "Vazirmatn"], ["El Messiri", "Almarai"], ["Rakkas", "Changa"], ["Amiri", "Amiri"], ["Marhey", "Tajawal"], ["Cairo", "Cairo"], ["Reem Kufi", "Readex Pro"], ["Kufam", "Kufam"], ["Mirza", "Markazi Text"], ["Baloo Bhaijaan 2", "Tajawal"], ["Lemonada", "Almarai"]];
/** A colour family built from one hue: the page, the letters, the buttons and one strong opposite. */
function mix(h, strong) {
  const any = (a) => a[Math.floor(Math.random() * a.length)], night = Math.random() < 0.25, far = (h + any([30, 150, 180, 210, 330])) % 360, [head, text] = any(PAIRS);
  return night ? { bg: hsl(h, 32, 9), ink: hsl(h, 25, 94), accent: strong ?? hsl(far, 85, 64), dark: hsl(h, 34, 14), pop: hsl(far, 80, 62), head, text, round: any([0, 4, 10, 24]) } : { bg: hsl(h, any([20, 45, 70]), any([94, 96, 98])), ink: hsl(h, 55, 13), accent: strong ?? hsl(h, 72, 34), dark: hsl(h, 55, 13), pop: hsl(far, any([65, 85]), any([62, 72])), head, text, round: any([0, 4, 10, 32]) };
}
async function logo(src) {
  const im = new Image(); im.src = src; await im.decode(); const c = Object.assign(document.createElement("canvas"), { width: 48, height: 48 }), g = c.getContext("2d"); g.drawImage(im, 0, 0, 48, 48);
  const d = g.getImageData(0, 0, 48, 48).data, bins = {}; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; const [r, gg, b] = [d[i], d[i + 1], d[i + 2]], hi = Math.max(r, gg, b), lo = Math.min(r, gg, b), sat = hi ? (hi - lo) / hi : 0; if (sat < 0.25) continue; const k = `${r >> 5},${gg >> 5},${b >> 5}`; (bins[k] ??= [0, r, gg, b])[0] += sat; }
  const best = Object.values(bins).sort((a, b) => b[0] - a[0])[0]; if (!best) { wear({ bg: "#ffffff", ink: "#111111", accent: "#111111", dark: "#111111", pop: "#e9e9e6" }); return; }
  const [, r, gg, b] = best, hi = Math.max(r, gg, b), lo = Math.min(r, gg, b), k = hi - lo, h = hi === r ? ((gg - b) / k) * 60 : hi === gg ? ((b - r) / k) * 60 + 120 : ((r - gg) / k) * 60 + 240, hex = "#" + [r, gg, b].map((x) => x.toString(16).padStart(2, "0")).join(""), { head: _, text: __, ...l } = mix((h + 360) % 360, hex); wear(l);
}

// ── the parts ──
const chosen = (i, scroll) => { parts().forEach((s, k) => (s.open = k === i)); if (i >= 0) { tell({ pick: i, go: scroll }); } };
box.addEventListener("input", (e) => { const c = e.target.closest("[data-colour]"); if (c) { swatch(c, e.target.value); soon(false, 90); return; } if (e.target.matches("[data-upload]")) return; const s = e.target.closest(".sec"), k = e.target.dataset.f; if (/^(title|text)_ar/.test(k)) $("summary small", s).textContent = e.target.value; soon(true); });
box.addEventListener("click", (e) => {
  const b = e.target.closest("button"), sum = e.target.closest(".sec>summary"), s = e.target.closest(".sec");
  if (!b) { if (sum && !s.open) tell({ pick: parts().indexOf(s), go: 1 }); return; }
  if (b.closest(".mv")) { e.preventDefault(); learn(); if (b.matches("[data-up]")) s.previousElementSibling?.before(s); else if (b.matches("[data-down]")) s.nextElementSibling?.after(s); else if (b.matches("[data-twin]")) s.after(makePart(readPart(s), pictures)); else s.remove(); b.focus(); soon(true, 0); return; }
  const g = b.closest("[data-seg]"), c = b.closest("[data-colour]");
  if (g) { press(g, b.value); soon(false, 0); } else if (c) { swatch(c, ""); soon(false, 0); } else if (b.matches("[data-noimg]")) { const a = b.closest(".pickart"); $("[data-f]", a).value = ""; $("img", a).removeAttribute("src"); b.hidden = true; soon(true, 0); }
  else if (b.dataset.out) { const k = $("[data-json=images]", s), ids = JSON.parse(k.value), u = JSON.parse(k.dataset.urls); ids.splice(+b.dataset.out, 1); u.splice(+b.dataset.out, 1); k.value = JSON.stringify(ids); k.dataset.urls = JSON.stringify(u); thumbs(b.closest(".many")); soon(true, 0); }
});
box.addEventListener("change", async (e) => {
  if (!e.target.matches("[data-upload]") || !e.target.files.length) return; const p = e.target.closest(".pickart"), many = p.matches(".many"); note.textContent = note.dataset.wait;
  for (const file of [...e.target.files].slice(0, 12)) {
    const fd = new FormData(); fd.set("file", file); let r, j; try { r = await fetch("/app/store/image", { method: "POST", body: fd, headers: { "x-fetch": "1", "x-csrf": form._csrf.value } }); j = await r.json(); } catch { note.textContent = offline; return; } if (!r.ok) { note.textContent = j.error; return; }
    pictures[j.id] = j.url; if (many) { const k = $("[data-json=images]", p), ids = JSON.parse(k.value), u = JSON.parse(k.dataset.urls || "[]"); if (ids.length >= 12) break; ids.push(j.id); u.push(j.url); k.value = JSON.stringify(ids); k.dataset.urls = JSON.stringify(u); thumbs(p); } else { $("[data-f]", p).value = j.id; $("img", p).src = j.url; $("[data-noimg]", p).hidden = false; }
  }
  e.target.value = ""; soon(true, 0);
});
// ── adding: a tap puts the element after the open part, a drag puts it exactly where it is dropped ──
let after = -1, held, spot = -1;
function add(type, index) {
  const n = dressUp($(`[data-tpl=${type}]`).content.firstElementChild.cloneNode(true)), open = parts().findIndex((s) => s.open), list = parts(), last = list.findIndex((s) => s.dataset.type === "bar"), i = index ?? (open >= 0 ? open + 1 : last >= 0 ? last : list.length);
  list[i] ? list[i].before(n) : box.append(n); parts().forEach((s) => (s.open = s === n)); after = parts().indexOf(n); tab("parts"); n.scrollIntoView({ block: "nearest" }); soon(true, 0);
}
const shield = $(".shield"), frame = view.parentNode; let zoom = 1;
$$("[data-add]").forEach((b) => {
  let from, ghost;
  b.addEventListener("pointerdown", (e) => { if (e.button || e.pointerType === "touch") return; from = [e.clientX, e.clientY]; b.setPointerCapture(e.pointerId); });
  b.addEventListener("pointermove", (e) => {
    if (!from) return; if (!ghost) { if (Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 8) return; ghost = b.cloneNode(true); ghost.className = "lifted"; document.body.append(ghost); shield.hidden = false; document.body.classList.add("dragging"); }
    ghost.style.translate = `${e.clientX}px ${e.clientY}px`; const r = frame.getBoundingClientRect(), inside = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; spot = -1; tell(inside ? { over: (e.clientY - view.getBoundingClientRect().top) / zoom } : { over: null });
  });
  const end = (e) => { if (!from) return; from = null; if (!ghost) return; ghost.remove(); ghost = null; shield.hidden = true; document.body.classList.remove("dragging"); b.dataset.skip = 1; setTimeout(() => delete b.dataset.skip, 50); if (e.type === "pointerup") tell({ drop: b.dataset.add }); else tell({ over: null }); };
  b.addEventListener("pointerup", end); b.addEventListener("pointercancel", end); b.addEventListener("click", () => { if (!b.dataset.skip) add(b.dataset.add); });
});

// Dragging a part by its handle. The arrows do the same for keyboards and small screens.
box.addEventListener("pointerdown", (e) => { const g = e.target.closest(".grip"); if (!g) return; e.preventDefault(); held = g.closest(".sec"); held.classList.add("held"); box.setPointerCapture(e.pointerId); });
box.addEventListener("pointermove", (e) => { if (!held) return; const o = parts().find((s) => { const r = s.getBoundingClientRect(); return s !== held && e.clientY > r.top && e.clientY < r.bottom; }); if (!o) return; const r = o.getBoundingClientRect(); e.clientY < r.top + r.height / 2 ? o.before(held) : o.after(held); });
for (const k of ["pointerup", "pointercancel"]) box.addEventListener(k, () => { if (!held) return; held.classList.remove("held"); held = null; soon(true, 0); });

// ── words from the preview ──
addEventListener("message", (e) => {
  if (e.source !== view.contentWindow || e.origin !== new URL(view.src).origin || !e.data?.studio) return; const m = e.data;
  if (m.ready) { tell({ words: words(), ...(style ? { css: style.css, fonts: style.fonts } : {}) }); if (after >= 0) { tell({ pick: after, go: 1 }); after = -1; } }
  if (m.part && $("[data-tab=shop]")) tab("shop");
  if (typeof m.dropped === "string" && $(`[data-tpl="${CSS.escape(m.dropped)}"]`)) add(m.dropped, m.at);
  if (m.act && parts()[m.i]) { const p = parts(), s = p[m.i]; learn(); if (m.act === "move") { const o = p[m.to]; if (o === s) return; o ? o.before(s) : box.append(s); } else if (m.act === "twin") s.after(makePart(readPart(s), pictures)); else if (m.act === "del") s.remove(); else return; after = m.act === "del" ? -1 : parts().indexOf(s); soon(true, 0); }
  if (Number.isInteger(m.pick) && parts()[m.pick]) { tab("parts"); const s = parts()[m.pick]; parts().forEach((x) => (x.open = x === s)); s.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  if (m.word && parts()[m.word.i]) { const f = $$("[data-f]", parts()[m.word.i]).find((x) => x.dataset.f === m.word.k); if (f) { f.value = String(m.word.v).slice(0, 2000); dirty = true; if (m.word.k.startsWith("title_ar")) $("summary small", parts()[m.word.i]).textContent = f.value; } }
  if (m.key && typeof m.key.code === "string") key(m.key);
  if (m.typed && keep()) { quiet = true; save(true); }
});
$('form[action$="/live"]').addEventListener("submit", async (e) => { if (e.target.dataset.go) return; e.preventDefault(); e.stopImmediatePropagation(); clearTimeout(timer); keep(); if (!(await save(false))) return; e.target.dataset.go = 1; e.target.requestSubmit(); }, true);
parts().forEach(dressUp); now = snap(); learn();

// "Computer" must look like a computer: when there is less room than that, the page is drawn at full width and made smaller.
function fit() { const w = frame.clientWidth, wide = !document.body.classList.contains("onphone") && innerWidth > 860 && w < 1240; zoom = wide ? w / 1280 : 1; Object.assign(view.style, wide ? { width: "1280px", height: frame.clientHeight / zoom + "px", transformOrigin: "0 0", transform: `scale(${zoom})` } : { width: "", height: "", transform: "" }); }
new ResizeObserver(fit).observe(frame);
