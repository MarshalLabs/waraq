// Panel helpers. Forms work without this file except the shop editor and the counter.
const ar = document.documentElement.lang === "ar", $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const offline = ar ? "تعذّر الاتصال. تأكد من الإنترنت وجرّب مرة ثانية." : "No connection. Check your internet and try again.";
const alertLine = (f, text) => { const err = $(".err", f); err.textContent = text; err.hidden = false; };
async function send(f, btn) {
  const body = f.enctype === "multipart/form-data" ? new FormData(f) : new URLSearchParams(new FormData(f));
  if (btn?.name) body.set(btn.name, btn.value);
  const r = await fetch(f.action, { method: "POST", body, headers: { "x-fetch": "1" } });
  if (!r.headers.get("content-type")?.includes("json")) return { ok: r.ok, html: await r.text() };
  const j = await r.json(); return { ok: r.ok, to: j.to, error: j.error };
}
document.addEventListener("submit", async (e) => {
  const f = e.target; if (f.matches("[action='/logout']") && window.held?.()) { e.preventDefault(); e.stopImmediatePropagation(); alertLine(f, ar ? "في مبيعات على هالجهاز لسا ما انبعتت. استنى الإنترنت وبعدها اطلع." : "Some sales on this device are not sent yet. Wait for the internet, then log out."); return; }
  if (!f.matches("form[data-ajax]") || f.hasAttribute("data-page") || f.action.endsWith("/account/mfa")) return;
  e.preventDefault(); if (f.dataset.busy) return; f.dataset.busy = 1;
  if (f.matches("[action='/logout']")) await globalThis.caches?.delete("pos").catch(() => {}); // the kept counter page leaves with the person
  const err = $(".err", f), btn = e.submitter; err.hidden = true; btn?.setAttribute("aria-busy", "true");
  try { const r = await send(f, btn); if (r.ok) { dirty = false; const u = new URL(r.to, location); if (u.href === location.href) location.reload(); else location.href = u; return; } err.textContent = r.error ?? offline; } catch { err.textContent = offline; }
  err.hidden = false; err.scrollIntoView({ block: "center" }); delete f.dataset.busy; btn?.removeAttribute("aria-busy");
});
// Warn before losing typed work in long forms.
let dirty = false; $$("form.editor,form.stack.narrow").forEach((f) => f.addEventListener("input", () => (dirty = true)));
addEventListener("beforeunload", (e) => { if (dirty && document.body.classList.contains("panel")) e.preventDefault(); });
$$("[data-send]").forEach((s) => s.addEventListener("change", () => s.form.requestSubmit()));
$("[data-print]")?.addEventListener("click", () => print());
$("[data-menu]")?.addEventListener("click", (e) => { e.preventDefault(); document.body.classList.toggle("open"); });
document.addEventListener("click", (e) => { if (document.body.classList.contains("open") && !e.target.closest(".side,[data-menu]")) document.body.classList.remove("open"); });

// product options and purchase lines
const renumber = (box, p) => [...box.children].forEach((r, i) => $$("[name]", r).forEach((x) => (x.name = x.name.replace(new RegExp(`^${p}\\d+_`), `${p}${i}_`))));
const vars = $("#vars");
$("[data-addvar]")?.addEventListener("click", () => {
  const n = vars.lastElementChild.cloneNode(true); vars.classList.add("many");
  $$("input", n).forEach((i) => { if (!/_(price|cost|old)$/.test(i.name)) i.value = ""; }); $("[name$=_title]", n).readOnly = false;
  const o = $("output", n); if (o) o.closest(".field").remove();
  if (!$("[name$=_qty]", n)) for (const [k, l] of [["qty", ar ? "الكمية عندك" : "Pieces you have"], ["cost", ar ? "كم كلّفتك القطعة؟" : "Your cost per piece"]]) { const w = document.createElement("label"); w.className = "field"; const s = document.createElement("span"); s.textContent = l; const i = document.createElement("input"); i.name = `v0_${k}`; i.dir = "ltr"; i.inputMode = "decimal"; w.append(s, i); $("details", n).before(w); }
  vars.append(n); renumber(vars, "v"); $("[name$=_title]", n).focus();
});
vars?.addEventListener("click", (e) => { if (e.target.matches("[data-drop]") && vars.children.length > 1) { e.target.closest("[data-var]").remove(); renumber(vars, "v"); if (vars.children.length === 1) vars.classList.remove("many"); } });
$("[data-addline]")?.addEventListener("click", () => { const l = $("#lines"), n = l.lastElementChild.cloneNode(true); $$("input,select", n).forEach((i) => (i.value = "")); l.append(n); renumber(l, "i"); });
$("[name=photo]")?.addEventListener("change", (e) => { const i = $("[data-photo]"), f = e.target.files[0]; if (i && f) { i.hidden = false; const r = new FileReader(); r.onload = () => (i.src = r.result); r.readAsDataURL(f); } });

// money typed by people: "12.5" → smallest unit
const west = (s) => s.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace("٫", ".").replace(/[,٬\s]/g, "");
const toUnits = (s, d) => { const m = /^(\d+)(?:\.(\d*))?$/.exec(west(s || "")); return m ? +m[1] * 10 ** d + +(m[2] ?? "").slice(0, d).padEnd(d, "0") : 0; };
const show = (v, d) => { const n = v < 0, a = Math.abs(v), b = 10 ** d; let f = String(a % b).padStart(d, "0").replace(/0+$/, ""); if (f.length === 1) f += "0"; return (n ? "-" : "") + Math.floor(a / b).toLocaleString("en-US") + (f ? "." + f : ""); };
const st = $("[data-settle]");
if (st) { const d = +st.dataset.dec, run = () => ($("[data-net]").textContent = show($$("[name=ids]:checked", st).reduce((s, i) => s + +i.dataset.v, 0) - toUnits(st.fee.value, d), d)); st.addEventListener("input", run); run(); }

// counter
const pos = $(".pos");
if (pos) {
  const d = +pos.dataset.dec, bp = +pos.dataset.bp, bill = new Map(), list = $("#bill"), f = $(".bill"), cur = (v) => pos.dataset.cur.replace("{}", show(v, d)), scan = $("#scan"), tiles = $$(".tiles button"), msg = $(".codemsg", f); let deal = null, wait, owed = 0; const due = () => owed;
  const draw = () => {
    list.replaceChildren(...[...bill.values()].map((l) => { const li = document.createElement("li"), n = document.createElement("span"), q = document.createElement("div"), b = document.createElement("b"), minus = document.createElement("button"), plus = document.createElement("button"), c = document.createElement("output"); n.textContent = l.name; b.textContent = cur(l.price * l.q); minus.type = plus.type = "button"; minus.textContent = "−"; plus.textContent = "+"; minus.ariaLabel = ar ? "نقّص" : "Less"; plus.ariaLabel = ar ? "زيد" : "More"; c.textContent = l.q; minus.onclick = () => { l.q--; if (!l.q) bill.delete(l.id); draw(); }; plus.onclick = () => { if (l.q < l.free) l.q++; draw(); }; q.append(minus, c, plus); li.append(n, q, b); return li; }));
    if (!bill.size) list.textContent = list.dataset.empty;
    const sum = [...bill.values()].reduce((s, l) => s + l.price * l.q, 0), off = !f.code.value.trim() ? toUnits(f.discount.value, d) : !deal || deal.error || sum < deal.min ? 0 : deal.kind === "percent" ? Math.round((sum * deal.value) / 100) : deal.value;
    f.discount.disabled = !!f.code.value.trim(); msg.textContent = f.code.value.trim() && deal ? deal.error ?? (off ? `−${cur(Math.min(off, sum))}` : deal.text) : "";
    let t = Math.max(0, sum - off); t += Math.round(t * bp / 10000);
    owed = t; $("#total").textContent = cur(t); const g = toUnits($("#given").value, d); $("#change").textContent = g >= t && bill.size ? cur(g - t) : ""; f.items.value = JSON.stringify([...bill.values()].map((l) => ({ id: l.id, q: l.q }))); $("button.big", f).disabled = !bill.size;
  };
  const add = (b) => { const l = bill.get(b.dataset.id) ?? { id: b.dataset.id, name: b.dataset.name, price: +b.dataset.price, free: +b.dataset.free, q: 0 }; if (l.q < l.free) l.q++; if (l.q) bill.set(l.id, l); draw(); };
  tiles.forEach((b) => b.addEventListener("click", () => add(b))); f.addEventListener("input", draw); draw();
  f.code.addEventListener("input", () => { deal = null; clearTimeout(wait); const v = f.code.value.trim(); if (v) wait = setTimeout(async () => { try { const r = await (await fetch(`/app/pos/code?code=${encodeURIComponent(v)}`)).json(); if (f.code.value.trim() === v) { deal = r; draw(); } } catch { msg.textContent = offline; } }, 300); });
  // ── without internet: a sale is written on this device first, then sent. Each has its own key, so it can never be saved twice. ──
  const box = `waraq-pos-${pos.dataset.shop}`, off = "offline" in pos.dataset, net = $(".net", f), shelf = $(".held");
  const kept = () => { try { return JSON.parse(localStorage.getItem(box)) ?? []; } catch { return []; } }, keep = (l) => { localStorage.setItem(box, JSON.stringify(l)); show2(); };
  window.held = () => kept().length > 0;
  const show2 = () => { const l = kept(); shelf.hidden = !l.length; $("ul", shelf).replaceChildren(...l.map((s) => { const li = document.createElement("li"), a = document.createElement("span"), b = document.createElement("b"); a.textContent = `${new Date(s.at).toLocaleTimeString(ar ? "ar-JO-u-nu-latn" : "en-GB", { hour: "numeric", minute: "2-digit" })} · ${s.names}`; b.textContent = cur(s.expect); li.append(a, b); if (s.bad) { const p = document.createElement("p"), again = document.createElement("button"), drop = document.createElement("button"); p.className = "bad"; p.textContent = s.bad; again.type = drop.type = "button"; again.className = drop.className = "link"; again.textContent = ar ? "جرّب مرة ثانية" : "Try again"; drop.textContent = ar ? "امسحها" : "Delete it"; again.onclick = () => { keep(kept().map((x) => (x.key === s.key ? { ...x, bad: "" } : x))); sync(); }; drop.onclick = () => { if (drop.dataset.sure) keep(kept().filter((x) => x.key !== s.key)); else { drop.dataset.sure = 1; drop.textContent = ar ? "متأكد؟ البيع ما رح ينحفظ" : "Sure? The sale will not be saved"; } }; li.append(p, again, drop); } return li; })); };
  const one = async (s, key) => { const b = new URLSearchParams({ _csrf: key, items: s.items, key: s.key, at: s.at, expect: s.expect, phone: s.phone, name: s.name, discount: s.discount, code: s.code ?? "" }), r = await fetch("/app/pos", { method: "POST", body: b, headers: { "x-fetch": "1" }, signal: AbortSignal.timeout(9000) }); if (!r.headers.get("content-type")?.includes("json")) throw new Error("login"); return { ok: r.ok, status: r.status, ...(await r.json()) }; };
  let busy = false;
  const sync = async () => {
    if (busy || !kept().some((s) => !s.bad)) return; busy = true;
    try { const k = await (await fetch("/app/pos/key", { signal: AbortSignal.timeout(6000) })).json(); if (k.shop !== pos.dataset.shop) return; for (const s of kept().filter((x) => !x.bad)) { const r = await one(s, k.key); if (r.ok) keep(kept().filter((x) => x.key !== s.key)); else if (r.status < 500 && r.status !== 429) keep(kept().map((x) => (x.key === s.key ? { ...x, bad: r.error } : x))); else break; } if (!kept().length) { net.textContent = ar ? "كل المبيعات انحفظت." : "All sales are saved."; net.hidden = false; } }
    catch { /* still no connection: the next try is in 15 seconds */ } finally { busy = false; }
  };
  if (off) {
    show2(); sync(); addEventListener("online", sync); setInterval(sync, 15_000);
    f.addEventListener("submit", async (e) => {
      e.preventDefault(); e.stopImmediatePropagation(); if (f.dataset.busy || !bill.size) return; f.dataset.busy = 1; const b = $("button.big", f), err = $(".err", f); err.hidden = true; net.hidden = true; b.setAttribute("aria-busy", "true");
      const s = { key: crypto.randomUUID(), at: Date.now(), items: f.items.value, expect: due(), names: [...bill.values()].map((l) => `${l.name} × ${l.q}`).join("، "), phone: f.phone.value, name: f.name.value, discount: f.code.value.trim() ? "" : f.discount.value, code: f.code.value.trim() };
      const clear = () => { for (const l of bill.values()) { const t = tiles.find((x) => x.dataset.id === l.id); if (t) { t.dataset.free -= l.q; $("small", t).textContent = +t.dataset.free > 0 ? (ar ? `متوفر ${t.dataset.free}` : `${t.dataset.free} in stock`) : ar ? "نفد" : "Sold out"; t.disabled = +t.dataset.free <= 0; } } bill.clear(); for (const i of [f.phone, f.name, f.discount, f.code, $("#given")]) i.value = ""; deal = null; draw(); scan.focus(); };
      try { const r = await one(s, f._csrf.value); if (r.ok) { clear(); net.textContent = ar ? `تم البيع بـ ${cur(s.expect)}` : `Sold for ${cur(s.expect)}`; net.hidden = false; } else { err.textContent = r.error; err.hidden = false; } }
      catch (x) { if (x.message === "login") { err.textContent = ar ? "خلصت مدة دخولك. افتح صفحة الدخول بنافذة ثانية، وبعدها كمّل." : "Your login has ended. Log in on another tab, then continue."; err.hidden = false; } else if (s.code) { err.textContent = ar ? "الأكواد بدها إنترنت. شيل الكود وكمّل، أو استنى." : "Codes need the internet. Remove the code, or wait."; err.hidden = false; } else { keep([...kept(), s]); clear(); net.textContent = ar ? "ما في إنترنت. البيع محفوظ على هالجهاز." : "No internet. The sale is kept on this device."; net.hidden = false; } }
      delete f.dataset.busy; b.removeAttribute("aria-busy");
    }, true);
    // Keeps this page on the device, so it opens even with no internet at all.
    navigator.serviceWorker?.register("/pos-sw.js", { scope: "/app/pos" }).then(async () => { const c = await caches.open("pos"); await c.delete("/app/pos"); await c.add("/app/pos"); const have = new Set((await c.keys()).map((r) => r.url)); await Promise.all([...new Set(performance.getEntriesByType("resource").map((r) => r.name))].filter((u) => u.startsWith(location.origin) && /\/(assets|app\/media)\//.test(u) && !have.has(u)).map((u) => c.add(u).catch(() => {}))); }).catch(() => {});
  }
  scan.addEventListener("input", () => { const q = west(scan.value).toLowerCase(); tiles.forEach((b) => (b.hidden = !!q && !b.dataset.find.includes(scan.value.trim().toLowerCase()) && b.dataset.code !== q)); });
  scan.addEventListener("keydown", (e) => { if (e.key !== "Enter") return; e.preventDefault(); const v = west(scan.value), b = tiles.find((x) => x.dataset.code === v && !x.disabled) ?? tiles.find((x) => !x.hidden && !x.disabled); if (b) { add(b); scan.value = ""; tiles.forEach((x) => (x.hidden = false)); } });
}

// quotes: more lines, and the normal price as a start
const ql = $("#qlines");
if (ql) {
  $("[data-addq]").addEventListener("click", () => { const n = ql.lastElementChild.cloneNode(true), i = ql.children.length; $$("[name]", n).forEach((x) => { x.name = x.name.replace(/^l\d+/, `l${i}`); x.value = x.name.endsWith("_q") ? "1" : ""; }); ql.append(n); $("select", n).focus(); });
  ql.addEventListener("change", (e) => { if (e.target.matches("[data-price]")) $("[name$=_p]", e.target.closest(".qline")).value = e.target.selectedOptions[0].dataset.p ?? ""; });
}
$$("[data-copy]").forEach((i) => i.addEventListener("focus", () => i.select()));

document.querySelector(".tabs [aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" });
// Sizes of the bars. The page's rules allow no styles inside the HTML, so they are set here.
$$(".bars i,.line i,.fall i,.path i,.meter i").forEach((i) => { for (const [k, v] of Object.entries(i.dataset)) i.style.setProperty(`--${k}`, v); });
// The small card beside a product follows what the owner types.
const seen = $("[data-seen-name]");
if (seen) { const empty = seen.textContent, pr = $("[data-seen-price]"), n = $("[name=name_ar]"), v = $("[name=v0_price]");
  n.addEventListener("input", () => (seen.textContent = n.value.trim() || empty)); v?.addEventListener("input", () => { const x = v.value.replace(/[^\d.٠-٩]/g, ""); pr.textContent = x ? pr.dataset.cur.replace("{}", x) : ""; }); }

// The order board: drag a card to where the order is now. The buttons on each card do the same without dragging.
const kan = $("[data-board]");
if (kan) {
  const order = ["new", "confirmed", "shipped", "delivered"], f = $("#move"), sure = $("#sure"), note = $(".note2"), cols = $$("[data-col]", kan); let card, ghost, dx, dy, from, over, hide;
  const step = (a, k) => { const s = a.dataset.from, i = order.indexOf(s); if (k === "off") return s === "shipped" ? "refused" : s === "delivered" ? (kan.dataset.back === undefined ? null : "returned") : i >= 0 ? "cancelled" : null; return i >= 0 && order.indexOf(k) > i ? k : null; };
  const say = (t) => { note.textContent = t; note.hidden = false; clearTimeout(hide); hide = setTimeout(() => (note.hidden = true), 4500); };
  const count = (col, n, v) => { const b = $("[data-n]", col), s = $("[data-v]", col), now = +s.dataset.v + v; b.textContent = +b.textContent + n; s.dataset.v = now; const m = /[\d.,]+/.exec(s.textContent)[0], d = (kan.querySelector("article a b")?.textContent.match(/\.(\d+)/)?.[1] ?? "").length || 2, k = kan.dataset.unit ??= String(10 ** (/د\.أ|JOD/.test(s.textContent) ? 3 : 2)); s.textContent = s.textContent.replace(m, (now / k).toLocaleString("en-US", { minimumFractionDigits: now % k ? d : 0, maximumFractionDigits: 3 })); };
  async function move(a, k) {
    const to = step(a, k); if (!to) return; if (k === "off") { $("p", sure).textContent = sure.dataset[to]; sure.returnValue = ""; sure.showModal(); await new Promise((r) => sure.addEventListener("close", r, { once: true })); if (sure.returnValue !== "yes") return; }
    const was = a.closest("[data-col]"), spot = a.nextSibling, col = cols.find((c) => c.dataset.col === k), v = +a.dataset.total; $(".cards", col).prepend(a); a.classList.add("sent"); count(was, -1, -v); count(col, 1, v);
    const undo = (t) => { spot ? spot.before(a) : $(".cards", was).append(a); count(col, -1, -v); count(was, 1, v); a.classList.remove("sent"); say(t); };
    try { f.to.value = to; const r = await fetch(`/app/orders/${a.dataset.id}/to`, { method: "POST", body: new URLSearchParams(new FormData(f)), headers: { "x-fetch": "1" } }), j = await r.json(); if (!r.ok) return undo(j.error); a.dataset.from = to; a.classList.remove("sent", "late"); const fresh = new DOMParser().parseFromString(await (await fetch(location.href)).text(), "text/html").querySelector(`[data-id="${a.dataset.id}"]`); if (fresh) a.replaceWith(document.adoptNode(fresh)); } catch { undo(offline); }
  }
  kan.addEventListener("click", (e) => { const b = e.target.closest("[data-next]"); if (b) move(b.closest("article"), b.dataset.next); });
  kan.addEventListener("pointerdown", (e) => { const a = e.target.closest("article"); if (!a || e.button || e.pointerType === "touch" || e.target.closest("button,.do a")) return; card = a; from = [e.clientX, e.clientY]; });
  addEventListener("pointermove", (e) => {
    if (!card) return; if (!ghost) { if (Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 7) return; const r = card.getBoundingClientRect(); dx = from[0] - r.left; dy = from[1] - r.top; ghost = card.cloneNode(true); ghost.classList.add("fly"); ghost.style.width = r.width + "px"; document.body.append(ghost); card.classList.add("gone"); kan.classList.add("moving"); cols.forEach((c) => c.classList.toggle("shut", !step(card, c.dataset.col) && !c.contains(card))); getSelection().removeAllRanges(); }
    e.preventDefault(); ghost.style.translate = `${e.clientX - dx}px ${e.clientY - dy}px`; const c = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest?.("[data-col]")).find(Boolean); over = c && step(card, c.dataset.col) ? c : null; cols.forEach((x) => x.classList.toggle("here", x === over)); const r = kan.getBoundingClientRect(); if (e.clientX < r.left + 60) kan.scrollLeft -= 14; else if (e.clientX > r.right - 60) kan.scrollLeft += 14;
  });
  const end = (e) => { if (!card) return; const a = card, k = over?.dataset.col; card = over = null; if (!ghost) return; ghost.remove(); ghost = null; a.classList.remove("gone"); kan.classList.remove("moving"); cols.forEach((c) => c.classList.remove("shut", "here")); addEventListener("click", (x) => { x.preventDefault(); x.stopPropagation(); }, { capture: true, once: true }); setTimeout(() => dispatchEvent(new Event("click", { cancelable: true }))); if (k && e.type === "pointerup") move(a, k); };
  addEventListener("pointerup", end); addEventListener("pointercancel", end); kan.addEventListener("dragstart", (e) => e.preventDefault());
}

// Colors and sizes: the owner types the words, the list makes itself. Rows that already exist keep their price, code and stock.
const maker = $("[data-maker]");
if (maker) {
  const words = (k) => [...new Set($(`[data-vals="${k}"]`, maker).value.split(/[,،\n]/).map((x) => x.trim().slice(0, 40)).filter(Boolean))], val = (r, k) => $(`[name$=_${k}]`, r), told = $("[data-made]", maker);
  const lock = () => $$("[data-var]", vars).forEach((r) => (val(r, "title").readOnly = !!val(r, "o2").value)); lock();
  $("[data-make]", maker).addEventListener("click", () => {
    const a = words(1), b = words(2), all = a.length ? (b.length ? a.flatMap((x) => b.map((y) => [x, y])) : a.map((x) => [x, ""])) : [];
    if (!all.length) { told.textContent = ar ? "اكتب قيم الخيار الأول." : "Type the first option's values."; $("[data-vals]", maker).focus(); return; }
    if (all.length > 100) { told.textContent = ar ? `هدول ${all.length} خيار. أكثر شي 100 للمنتج.` : `That is ${all.length} options. A product can have 100.`; return; }
    const rows = [...vars.children], key = (r) => (val(r, "o2").value ? `${val(r, "o1").value}|${val(r, "o2").value}` : `${val(r, "title").value.trim()}|`), have = new Map(rows.map((r) => [key(r), r])), plain = rows.length === 1 && !val(rows[0], "title").value ? rows[0] : null, last = rows.at(-1), out = [];
    for (const [x, y] of all) {
      let r = have.get(`${x}|${y}`); if (!r && plain && !out.length) r = plain;
      if (!r) { $("[data-addvar]").click(); r = vars.lastElementChild; for (const k of ["price", "old", "cost"]) if (val(r, k) && val(last, k)) val(r, k).value = val(last, k).value; }
      val(r, "title").value = y ? `${x} / ${y}` : x; val(r, "o1").value = y ? x : ""; val(r, "o2").value = y; out.push(r);
    }
    const gone = rows.filter((r) => !out.includes(r)).length; vars.replaceChildren(...out); vars.classList.add("many"); renumber(vars, "v"); lock(); dirty = true;
    told.textContent = (ar ? `صاروا ${out.length} خيار.` : `${out.length} options now.`) + (gone ? (ar ? ` شلنا ${gone} مش بالقائمة. لسا ما انحفظ شي.` : ` ${gone} not in the list were removed. Nothing is saved yet.`) : ar ? " عبّي الكمية عند كل واحد." : " Fill in how many you have of each."); (document.activeElement ?? {}).blur?.();
  });
}

// WhatsApp opens with the message ready, and the list remembers that it was sent.
$$("form[data-open]").forEach((f) => f.addEventListener("submit", () => open(f.dataset.open, "_blank", "noopener")));
$$("[data-copy]").forEach((i) => i.addEventListener("click", async () => { i.select(); try { await navigator.clipboard.writeText(i.value); } catch { return; } let s = i.nextElementSibling; if (!s?.matches(".copied")) { s = document.createElement("small"); s.className = "copied"; s.setAttribute("role", "status"); i.after(s); } s.textContent = ar ? "انتسخ" : "Copied"; }));
const utm = $("[data-utm]");
if (utm) { const v = (k) => $(`[data-u=${k}]`, utm).value.trim(), run = () => { const u = new URL(utm.dataset.utm.replace(/\/$/, "") + v("to")); u.searchParams.set("utm_source", v("s")); if (v("c")) u.searchParams.set("utm_campaign", v("c")); $("[data-out]", utm).value = u.href; }; utm.addEventListener("input", (e) => { if (!e.target.matches("[data-out]")) run(); }); run(); }

// Salaries: what each person takes, and what leaves the cash box.
const payf = $("[data-pay]");
if (payf) { const d = +payf.dataset.dec, cur = (v) => payf.dataset.cur.replace("{}", show(v, d)), run = () => { let all = 0; for (const r of $$("tbody tr", payf)) { const n = (k) => { const i = $(`[name^=${k}_]`, r); return i ? toUnits(i.value, d) : 0; }, net = +r.dataset.base + n("extra") - n("cut") - n("adv"), on = $("[type=checkbox]", r).checked; $("[data-net]", r).textContent = cur(net); $("[data-net]", r).classList.toggle("bad", net < 0); r.classList.toggle("off", !on); if (on) all += net; } $("[data-all]", payf).textContent = cur(all); }; payf.addEventListener("input", run); run(); }

// All prices: change many at once, look, then save.
const grid = $("[data-grid]");
if (grid) {
  const d = +grid.dataset.dec, note = $("[data-changed]", grid), plain = (v) => show(v, d).replace(/,/g, ""), run = () => { const n = $$("[data-was]", grid).filter((i) => { const c = i.value !== i.dataset.was; i.classList.toggle("chg", c); return c; }).length; note.textContent = n ? (ar ? `${n} تغيير لسا ما انحفظ` : `${n} changes not saved yet`) : ""; };
  const by = (sale) => { const p = Number(west($("[data-by]", grid).value).replace("%", "")); if (!p || p <= -100 || p > 1000) { $("[data-by]", grid).focus(); return; } const step = 10 ** Math.max(0, d - 2) * 5; for (const r of $$("tbody tr", grid)) { const a = $("[name^=p_]", r), o = $("[name^=o_]", r), was = toUnits(a.value, d), v = Math.max(step, Math.round((was * (100 + p)) / 100 / step) * step); if (sale) { if (v >= was) continue; if (!o.value) o.value = plain(was); } a.value = plain(v); if (!sale && o.value && toUnits(o.value, d) <= v) o.value = ""; } run(); };
  $("[data-raise]", grid).addEventListener("click", () => by(false)); $("[data-sale]", grid).addEventListener("click", () => by(true)); grid.addEventListener("input", run);
}

// The box that finds and does. It asks the server while the owner types; nothing changes until a button in it is pressed.
const box = $("#ask");
if (box) {
  const q = $("[name=q]", box), out = $(".asked", box), hint = out.innerHTML; let wait, turn = 0;
  const open = () => { if (!box.open) box.showModal(); q.focus(); q.select(); };
  const run = async () => { const v = q.value.trim(), me = ++turn; if (!v) { out.innerHTML = hint; return; } try { const r = await fetch(`/app/ask?part=1&q=${encodeURIComponent(v)}`), h = await r.text(); if (me !== turn) return; if (r.redirected || !r.ok) { location.href = "/app/ask?q=" + encodeURIComponent(v); return; } out.innerHTML = h; } catch { if (me === turn) out.textContent = offline; } };
  $$("[data-ask]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); document.body.classList.remove("open"); open(); }));
  addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.code === "KeyK") { e.preventDefault(); open(); } });
  q.addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(run, 160); });
  box.addEventListener("click", (e) => { if (e.target === box) box.close(); const b = e.target.closest("[data-try]"); if (b) { q.value = b.textContent; q.focus(); run(); } });
  box.addEventListener("keydown", (e) => { if (!["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) return; const l = $$(".asked li a,.asked li button", box), i = l.indexOf(document.activeElement); if (e.key === "Enter") { if (e.target === q) { e.preventDefault(); l[0]?.focus(); } return; } e.preventDefault(); (l[i + (e.key === "ArrowDown" ? 1 : -1)] ?? q).focus(); });
}
document.addEventListener("click", (e) => { const n = $(".new[open]"); if (n && !n.contains(e.target)) n.open = false; });

// Many orders at once: only the steps that fit the chosen orders are offered.
const many = $("[data-many]");
if (many) {
  const bar = $(".bulk", many), all = $("[data-all]", many), picks = $$("[name=ids]", many), run = () => { const on = picks.filter((x) => x.checked); bar.hidden = !on.length; all.checked = on.length === picks.length; all.indeterminate = !!on.length && !all.checked; $("[data-count]", bar).textContent = ar ? `اخترت ${on.length}` : `${on.length} chosen`; $$("[data-for]", bar).forEach((b) => { const n = on.filter((x) => x.dataset.s === b.dataset.for).length; b.hidden = !n; }); };
  all.addEventListener("change", () => { picks.forEach((x) => (x.checked = all.checked)); run(); }); many.addEventListener("change", run); run();
  $("[data-slips]", bar).addEventListener("click", () => open(`/app/orders/slips?ids=${picks.filter((x) => x.checked).map((x) => x.value).join(",")}`, "_blank", "noopener"));
}
// The browser's own file button speaks the browser's language, not the shop's. This one speaks the panel's.
$$("[type=file]").filter((i) => !i.closest(".drop")).forEach((i) => { const w = document.createElement("span"), b = document.createElement("b"), n = document.createElement("span"); w.className = "filepick"; b.textContent = i.multiple ? (ar ? "اختار ملفات" : "Choose files") : ar ? "اختار ملف" : "Choose a file"; const say = () => (n.textContent = i.files.length > 1 ? (ar ? `${i.files.length} ملفات` : `${i.files.length} files`) : i.files[0]?.name ?? (ar ? "أو اسحبه لهون" : "or drop it here")); i.before(w); w.append(b, n, i); i.addEventListener("change", say); say(); });

// Opening a shop: two short steps, and the shop on the side follows what is typed.
{ const f = $("[data-steps]"); if (f) {
  const steps = $$("[data-step]", f), name = f.elements.shop, slug = f.elements.slug; let mine = false, wait = 0;
  const go = (n) => { steps.forEach((x, i) => (x.hidden = i !== n)); scrollTo(0, 0); (n ? f.elements.name : name).focus(); };
  const next = () => { for (const i of $$("input", steps[0])) if (!i.checkValidity()) { if (i === slug) i.closest("details").open = true; i.reportValidity(); return; } go(1); };
  const line = (v) => $$("[data-slug]").forEach((x) => (x.textContent = v || "my-shop"));
  steps[1].hidden = true; $$("[data-next],[data-back]", f).forEach((b) => (b.hidden = false)); $("[data-next]", f).onclick = next; $("[data-back]", f).onclick = () => go(0);
  steps[0].addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches("input")) { e.preventDefault(); next(); } });
  slug.oninput = () => { mine = !!slug.value; line(slug.value); };
  name.oninput = () => {
    const b = $("[data-shopname]"); b.textContent = name.value.trim() || b.dataset.empty; if (mine) return; clearTimeout(wait); slug.value = "";
    wait = setTimeout(async () => { const v = name.value; try { const r = await fetch("/signup/address?shop=" + encodeURIComponent(v)); if (!r.ok) return; const j = await r.json(); if (!mine && v === name.value) { slug.value = j.slug; line(j.slug); } } catch { /* the server picks an address if this fails */ } }, 300);
  };
  f.addEventListener("change", (e) => { if (!e.target.dataset.look) return; const old = $("[data-look-now]"), n = old.cloneNode(); n.src = e.target.dataset.look; old.replaceWith(n); $("[data-look-name]").textContent = e.target.dataset.called; });
} }
