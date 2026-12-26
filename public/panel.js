// Panel helpers. Forms work without this file except the shop editor and the counter.
const ar = document.documentElement.lang === "ar", $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const offline = ar ? "تعذّر الاتصال. تأكد من الإنترنت وجرّب مرة ثانية." : "No connection. Check your internet and try again.";
async function send(f, btn) {
  const body = f.enctype === "multipart/form-data" ? new FormData(f) : new URLSearchParams(new FormData(f));
  if (btn?.name) body.set(btn.name, btn.value);
  const r = await fetch(f.action, { method: "POST", body, headers: { "x-fetch": "1" } });
  if (!r.headers.get("content-type")?.includes("json")) return { ok: r.ok, html: await r.text() };
  const j = await r.json(); return { ok: r.ok, to: j.to, error: j.error };
}
document.addEventListener("submit", async (e) => {
  const f = e.target; if (!f.matches("form[data-ajax]") || f.hasAttribute("data-page") || f.action.endsWith("/account/mfa")) return;
  e.preventDefault(); if (f.dataset.busy) return; f.dataset.busy = 1;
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
  $$("input", n).forEach((i) => { if (!/_(price|cost|old)$/.test(i.name)) i.value = ""; });
  const o = $("output", n); if (o) o.closest("label").remove();
  if (!$("[name$=_qty]", n)) for (const [k, l] of [["qty", ar ? "الكمية عندك" : "Pieces you have"], ["cost", ar ? "كم كلّفتك القطعة؟" : "Your cost per piece"]]) { const w = document.createElement("label"); w.className = "field"; const s = document.createElement("span"); s.textContent = l; const i = document.createElement("input"); i.name = `v0_${k}`; i.dir = "ltr"; i.inputMode = "decimal"; w.append(s, i); $("details", n).before(w); }
  vars.append(n); renumber(vars, "v"); $("[name$=_title]", n).focus();
});
vars?.addEventListener("click", (e) => { if (e.target.matches("[data-drop]") && vars.children.length > 1) { e.target.closest("[data-var]").remove(); renumber(vars, "v"); if (vars.children.length === 1) vars.classList.remove("many"); } });
$("[data-addline]")?.addEventListener("click", () => { const l = $("#lines"), n = l.lastElementChild.cloneNode(true); $$("input,select", n).forEach((i) => (i.value = "")); l.append(n); renumber(l, "i"); });
$("[name=photo]")?.addEventListener("change", (e) => { const i = $("[data-photo]"), f = e.target.files[0]; if (i && f) { const r = new FileReader(); r.onload = () => (i.src = r.result); r.readAsDataURL(f); } });

// money typed by people: "12.5" → smallest unit
const west = (s) => s.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace("٫", ".").replace(/[,٬\s]/g, "");
const toUnits = (s, d) => { const m = /^(\d+)(?:\.(\d*))?$/.exec(west(s || "")); return m ? +m[1] * 10 ** d + +(m[2] ?? "").slice(0, d).padEnd(d, "0") : 0; };
const show = (v, d) => { const n = v < 0, a = Math.abs(v), b = 10 ** d; let f = String(a % b).padStart(d, "0").replace(/0+$/, ""); if (f.length === 1) f += "0"; return (n ? "-" : "") + Math.floor(a / b).toLocaleString("en-US") + (f ? "." + f : ""); };
const st = $("[data-settle]");
if (st) { const d = +st.dataset.dec, run = () => ($("[data-net]").textContent = show($$("[name=ids]:checked", st).reduce((s, i) => s + +i.dataset.v, 0) - toUnits(st.fee.value, d), d)); st.addEventListener("input", run); run(); }

// counter
const pos = $(".pos");
if (pos) {
  const d = +pos.dataset.dec, bp = +pos.dataset.bp, bill = new Map(), list = $("#bill"), f = $(".bill"), cur = (v) => pos.dataset.cur.replace("{}", show(v, d)), scan = $("#scan"), tiles = $$(".tiles button"), msg = $(".codemsg", f); let deal = null, wait;
  const draw = () => {
    list.replaceChildren(...[...bill.values()].map((l) => { const li = document.createElement("li"), n = document.createElement("span"), q = document.createElement("div"), b = document.createElement("b"), minus = document.createElement("button"), plus = document.createElement("button"), c = document.createElement("output"); n.textContent = l.name; b.textContent = cur(l.price * l.q); minus.type = plus.type = "button"; minus.textContent = "−"; plus.textContent = "+"; minus.ariaLabel = ar ? "نقّص" : "Less"; plus.ariaLabel = ar ? "زيد" : "More"; c.textContent = l.q; minus.onclick = () => { l.q--; if (!l.q) bill.delete(l.id); draw(); }; plus.onclick = () => { if (l.q < l.free) l.q++; draw(); }; q.append(minus, c, plus); li.append(n, q, b); return li; }));
    if (!bill.size) list.textContent = list.dataset.empty;
    const sum = [...bill.values()].reduce((s, l) => s + l.price * l.q, 0), off = !f.code.value.trim() ? toUnits(f.discount.value, d) : !deal || deal.error || sum < deal.min ? 0 : deal.kind === "percent" ? Math.round((sum * deal.value) / 100) : deal.value;
    f.discount.disabled = !!f.code.value.trim(); msg.textContent = f.code.value.trim() && deal ? deal.error ?? (off ? `−${cur(Math.min(off, sum))}` : deal.text) : "";
    let t = Math.max(0, sum - off); t += Math.round(t * bp / 10000);
    $("#total").textContent = cur(t); const g = toUnits($("#given").value, d); $("#change").textContent = g >= t && bill.size ? cur(g - t) : ""; f.items.value = JSON.stringify([...bill.values()].map((l) => ({ id: l.id, q: l.q }))); $("button.big", f).disabled = !bill.size;
  };
  const add = (b) => { const l = bill.get(b.dataset.id) ?? { id: b.dataset.id, name: b.dataset.name, price: +b.dataset.price, free: +b.dataset.free, q: 0 }; if (l.q < l.free) l.q++; if (l.q) bill.set(l.id, l); draw(); };
  tiles.forEach((b) => b.addEventListener("click", () => add(b))); f.addEventListener("input", draw); draw();
  f.code.addEventListener("input", () => { deal = null; clearTimeout(wait); const v = f.code.value.trim(); if (v) wait = setTimeout(async () => { try { const r = await (await fetch(`/app/pos/code?code=${encodeURIComponent(v)}`)).json(); if (f.code.value.trim() === v) { deal = r; draw(); } } catch { msg.textContent = offline; } }, 300); });
  scan.addEventListener("input", () => { const q = west(scan.value).toLowerCase(); tiles.forEach((b) => (b.hidden = !!q && !b.dataset.find.includes(scan.value.trim().toLowerCase()) && b.dataset.code !== q)); });
  scan.addEventListener("keydown", (e) => { if (e.key !== "Enter") return; e.preventDefault(); const v = west(scan.value), b = tiles.find((x) => x.dataset.code === v && !x.disabled) ?? tiles.find((x) => !x.hidden && !x.disabled); if (b) { add(b); scan.value = ""; tiles.forEach((x) => (x.hidden = false)); } });
}

// shop editor: change words, see the page
const sec = $("#sections");
if (sec) {
  const box = $(".secs"), note = $(".saved"), view = $("#preview"); let timer, last;
  const read = () => [...box.children].map((s) => { const o = { type: s.dataset.type }; $$("[data-f]", s).forEach((i) => { if (i.dataset.f !== "image" || i.value) o[i.dataset.f] = i.value; }); $$("[data-json]", s).forEach((i) => (o[i.dataset.json] = JSON.parse(i.value))); return o; });
  const save = async () => { note.textContent = note.dataset.wait; sec.sections.value = JSON.stringify(read()); try { const r = await send(sec); note.textContent = r.ok ? note.dataset.ok : r.error; if (r.ok) view.src = view.src; } catch { note.textContent = offline; } };
  const soon = () => { clearTimeout(timer); timer = setTimeout(() => (last = save()), 700); };
  box.addEventListener("input", (e) => { if (!e.target.matches("[data-upload]")) soon(); });
  box.addEventListener("click", (e) => { const b = e.target.closest(".mv button"); if (!b) return; e.preventDefault(); const s = b.closest(".sec"); if (b.matches("[data-up]")) s.previousElementSibling?.before(s); else if (b.matches("[data-down]")) s.nextElementSibling?.after(s); else s.remove(); b.focus(); soon(); });
  box.addEventListener("change", async (e) => { if (!e.target.matches("[data-upload]") || !e.target.files[0]) return; const fd = new FormData(); fd.set("file", e.target.files[0]); note.textContent = note.dataset.wait; const r = await fetch("/app/store/image", { method: "POST", body: fd, headers: { "x-fetch": "1", "x-csrf": sec._csrf.value } }), j = await r.json(); if (!r.ok) { note.textContent = j.error; return; } const p = e.target.closest(".pickart"); $("[data-f=image]", p).value = j.id; $("img", p).src = j.url; soon(); });
  $$("[data-add]").forEach((b) => b.addEventListener("click", () => { const n = $(`[data-tpl=${b.dataset.add}]`).content.firstElementChild.cloneNode(true); box.append(n); n.open = true; n.scrollIntoView({ block: "center" }); soon(); }));
  // Publishing waits for the last change to be saved.
  $('form[action$="/store/live"]').addEventListener("submit", async (e) => { if (e.target.dataset.go) return; e.preventDefault(); e.stopImmediatePropagation(); clearTimeout(timer); await last; await save(); e.target.dataset.go = 1; e.target.requestSubmit(); }, true);
}
