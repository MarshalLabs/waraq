// Runs only in the owner's preview. Shows changes at once, and turns a tap on the page into "edit this part".
const panel = document.body.dataset.panel, up = window.parent;
if (panel && up !== window) {
  const sheet = new CSSStyleSheet(), tool = new CSSStyleSheet(), tell = (m) => up.postMessage({ studio: 1, ...m }, panel);
  tool.replaceSync(`[data-sec]{cursor:pointer}[data-sec].st-on>*,[data-sec].own.st-on{outline:3px solid #1b3fd8!important;outline-offset:-3px}[data-sec]:not(.st-on):hover>*{outline:2px dashed #1b3fd8!important;outline-offset:-2px}[contenteditable]{outline:3px solid #ffe25a!important;outline-offset:4px;cursor:text}`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet, tool];
  const place = "studio-place", secs = () => [...document.querySelectorAll("[data-sec]")], at = (i) => document.querySelector(`[data-sec="${i}"]`);
  const mark = (i, go) => { chosen = i; requestAnimationFrame(seat); secs().forEach((s) => s.classList.toggle("st-on", +s.dataset.sec === i)); const e = at(i)?.firstElementChild; if (go && e) e.scrollIntoView({ block: "start", behavior: "smooth" }); };
  let words = [];
  const same = (a, b) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();
  addEventListener("message", (e) => {
    if (e.origin !== panel || e.source !== up || !e.data?.studio) return; const m = e.data;
    if (m.css !== undefined) sheet.replaceSync(m.css);
    if (m.fonts) for (const h of m.fonts) if (/^\/assets\/fonts\/[a-z0-9-]+\.css$/.test(h) && !document.querySelector(`link[href="${h}"]`)) document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: h }));
    if (m.over !== undefined) aim(m.over); if (m.drop) { const t = drop(); if (t !== null) tell({ dropped: m.drop, at: t }); }
    if (m.words) words = m.words;
    if (m.pick !== undefined) mark(m.pick, m.go);
    if (m.word) { const s = at(m.word.i); if (s) for (const el of s.querySelectorAll("h1,h2,h3,p,a,button,strong,summary")) if (!el.children.length && el.dataset.k === m.word.k) el.textContent = m.word.v; }
  });
  // The handle on the chosen part, and the line that shows where a dragged part will land. Kept apart from the shop's own style.
  const host = document.createElement("div"), root = host.attachShadow({ mode: "open" }), css = new CSSStyleSheet(), ar = document.documentElement.lang === "ar"; document.body.append(host);
  css.replaceSync(`:host{all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483000}[hidden]{display:none!important}.t{position:absolute;display:flex;overflow:hidden;background:#15171c;border-radius:9px;pointer-events:auto;box-shadow:0 6px 20px #0004}.t button{all:unset;box-sizing:border-box;width:42px;height:42px;display:grid;place-items:center;cursor:pointer;color:#fff}.t button:hover{background:#1b3fd8}.t button:first-child{cursor:grab;touch-action:none;background:#ffe25a;color:#15171c;border-radius:9px;width:50px}.t button:focus-visible{outline:3px solid #ffe25a}svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.l{position:absolute;inset-inline:0;height:6px;background:#1b3fd8;translate:0 -3px}.l::after{content:"";position:absolute;left:50%;top:50%;translate:-50% -50%;width:34px;height:34px;border-radius:50%;background:#1b3fd8;border:4px solid #fff;box-sizing:border-box}`);
  root.adoptedStyleSheets = [css];
  const act = (k, d, a, e) => `<button data-k="${k}" aria-label="${ar ? a : e}" title="${ar ? a : e}"><svg viewBox="0 0 24 24"><path d="${d}"/></svg></button>`;
  root.innerHTML = `<div class="t" hidden>${act("drag", "M8 5v.01M16 5v.01M8 12v.01M16 12v.01M8 19v.01M16 19v.01", "اسحب", "Drag")}${act("up", "M12 19V5M6 11l6-6 6 6", "لفوق", "Move up")}${act("down", "M12 5v14M6 13l6 6 6-6", "لتحت", "Move down")}${act("twin", "M8 8h12v12H8zM16 8V4H4v12h4", "انسخ", "Copy")}${act("del", "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13", "احذف", "Remove")}</div><div class="l" hidden></div>`;
  const bar = root.querySelector(".t"), line = root.querySelector(".l"); let chosen = -1, to = null, pull = null;
  const span = (s) => { const r = [...s.children].map((c) => c.getBoundingClientRect()).filter((r) => r.height); return r.length ? { top: Math.min(...r.map((x) => x.top)), bottom: Math.max(...r.map((x) => x.bottom)) } : null; };
  const pinned = (s) => { const c = s.firstElementChild; return c && getComputedStyle(c).position === "fixed"; };
  const seat = () => { const s = at(chosen), r = s && span(s); bar.hidden = !r || !!pull; if (r) { bar.style.top = Math.max(6, Math.min(innerHeight - 54, r.top + 6)) + "px"; bar.style.left = Math.max(6, innerWidth / 2 - 109) + "px"; } };
  addEventListener("scroll", seat, { passive: true }); addEventListener("resize", seat);
  /** The gap closest to the pointer. The page scrolls by itself near its edges. */
  const aim = (y) => {
    if (y === null) { line.hidden = true; to = null; return; }
    if (y < 70) scrollBy({ top: -18, behavior: "instant" }); else if (y > innerHeight - 70) scrollBy({ top: 18, behavior: "instant" });
    const l = secs().filter((s) => !pinned(s)).map((s) => ({ i: +s.dataset.sec, r: span(s) })).filter((x) => x.r), gaps = l.map((x) => ({ i: x.i, y: x.r.top })); if (l.length) gaps.push({ i: l.at(-1).i + 1, y: l.at(-1).r.bottom }); else gaps.push({ i: 0, y: 80 });
    const g = gaps.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a)); to = g.i; line.hidden = false; line.style.top = Math.max(4, Math.min(innerHeight - 4, g.y)) + "px";
  };
  const drop = () => { const t = to; aim(null); return t; };
  const near = (i, step) => { const l = secs().map((s) => +s.dataset.sec), k = l.indexOf(i) + step; return step < 0 ? l[k] : l[k + 1] ?? (l[k] === undefined ? undefined : l[k] + 1); };
  bar.addEventListener("pointerdown", (e) => { if (e.target.closest("button")?.dataset.k !== "drag") return; e.preventDefault(); pull = chosen; bar.setPointerCapture(e.pointerId); [...at(pull).children].forEach((c) => (c.style.opacity = ".4")); });
  bar.addEventListener("pointermove", (e) => { if (pull !== null) aim(e.clientY); });
  const letGo = (e) => { if (pull === null) return; const i = pull, t = drop(); pull = null; [...at(i).children].forEach((c) => (c.style.opacity = "")); seat(); if (e.type === "pointerup" && t !== null && t !== i && t !== i + 1) tell({ act: "move", i, to: t }); };
  bar.addEventListener("pointerup", letGo); bar.addEventListener("pointercancel", letGo);
  bar.addEventListener("click", (e) => { const k = e.target.closest("button")?.dataset.k; if (!k || k === "drag") return; if (k === "up" || k === "down") { const t = near(chosen, k === "up" ? -1 : 1); if (t !== undefined) tell({ act: "move", i: chosen, to: t }); } else tell({ act: k, i: chosen }); });
  // A tap picks the part. A second tap on words inside it lets the owner type right there.
  document.addEventListener("click", (e) => {
    const s = e.target.closest("[data-sec]"); if (!s) { if (e.target.closest("#top,.note,footer")) { e.preventDefault(); tell({ part: e.target.closest(".note") ? "note" : "head" }); } return; }
    if (e.target.isContentEditable) { e.preventDefault(); return; }
    e.preventDefault(); e.stopPropagation(); const i = +s.dataset.sec, was = s.classList.contains("st-on"); if (!was) { mark(i); tell({ pick: i }); }
    if (e.target.closest("[data-ba],[data-shots] button,summary")) return; const el = e.target.closest("h1,h2,h3,p,a,button,strong"), w = el && !el.children.length && words.find((w) => w.i === i && same(w.v, el.textContent));
    if (!w || !was) return;
    el.dataset.k = w.k; el.contentEditable = "plaintext-only"; el.focus();
    const typed = () => { w.v = el.textContent; tell({ word: { i, k: w.k, v: el.textContent } }); };
    el.addEventListener("input", typed); el.addEventListener("keydown", (k) => { if (k.key === "Enter" || k.key === "Escape") { k.preventDefault(); el.blur(); } });
    el.addEventListener("blur", () => { el.removeAttribute("contenteditable"); el.removeEventListener("input", typed); tell({ typed: 1 }); }, { once: true });
  }, true);
  addEventListener("keydown", (e) => { if (e.target.isContentEditable) return; const cmd = e.ctrlKey || e.metaKey; if ((cmd && ["KeyZ", "KeyY", "KeyD"].includes(e.code)) || ["Delete", "Escape"].includes(e.code) || (e.altKey && /^Arrow(Up|Down)$/.test(e.code))) { e.preventDefault(); tell({ key: { code: e.code, ctrl: cmd, shift: e.shiftKey, alt: e.altKey } }); } });
  document.addEventListener("submit", (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, true);
  addEventListener("scroll", () => { try { sessionStorage.setItem(place, scrollY); } catch {} }, { passive: true });
  try { scrollTo({ top: +sessionStorage.getItem(place) || 0, behavior: "instant" }); } catch {}
  tell({ ready: 1 });
}
