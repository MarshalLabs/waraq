// Small helpers. The shop works without this file; it only makes things quicker.
const ar = document.documentElement.lang === "ar", $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const base = /^\/s\/[^/]+/.exec(location.pathname)?.[0] ?? "";
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
export const fmt = (e, v) => { const d = +e.dataset.dec, b = 10 ** d; let f = String(v % b).padStart(d, "0").replace(/0+$/, ""); if (f.length === 1) f += "0"; return e.dataset.cur.replace("{}", Math.floor(v / b).toLocaleString("en-US") + (f ? "." + f : "")); };
const tax = (v, bp) => v + Math.round(v * bp / 10000);
const offline = ar ? "تعذّر الاتصال. تأكد من الإنترنت وجرّب مرة ثانية." : "No connection. Check your internet and try again.";
const post = async (url, body, stay) => { const r = await fetch(url, { method: "POST", body, headers: { "x-fetch": "1", ...(stay ? { "x-stay": "1" } : {}) } }), j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error), { said: true }); return j; };

/** The basket changed: every counter on the page follows, and a template may listen for "basket". */
function basket(s) {
  for (const b of $$("[data-count]")) { b.textContent = s.count; b.hidden = !s.count; }
  document.dispatchEvent(new CustomEvent("basket", { detail: s }));
}
let gone;
function toast(s, v) {
  $(".toast")?.remove(); clearTimeout(gone);
  const l = s.lines.find((x) => x.v === v), t = el("div", "toast"), i = el("img"), w = el("div"), a = el("a", "btn", ar ? "شوف السلة" : "See cart"); t.setAttribute("role", "status");
  i.src = l.img; i.alt = ""; w.append(el("strong", "", ar ? "صارت بالسلة" : "It is in the cart"), el("span", "", `${l.name} × ${l.qty}`)); a.href = `${base}/cart`;
  const x = el("button", "", "×"); x.type = "button"; x.setAttribute("aria-label", ar ? "سكّر" : "Close"); x.onclick = () => t.remove();
  t.append(i, w, a, x); document.body.append(t); gone = setTimeout(() => t.matches(":hover,:focus-within") || t.remove(), 6000);
}
for (const f of $$("form[data-ajax]")) f.addEventListener("submit", async (e) => {
  e.preventDefault(); if (f.dataset.busy) return; f.dataset.busy = 1;
  const err = $(".err", f), btn = e.submitter, body = new URLSearchParams(new FormData(f)); if (btn?.name) body.set(btn.name, btn.value);
  err.hidden = true; btn?.setAttribute("aria-busy", "true");
  const stay = "stay" in f.dataset && btn?.name !== "now";
  try {
    const j = await post(f.action, body, stay);
    if (j.said) { say(j.said); f.reset(); } else if (!j.to) { basket(j); if (!("quiet" in f.dataset)) toast(j, body.get("variant")); }
    else if (new URL(j.to, location).pathname === location.pathname) return location.reload(); else return void (location.href = j.to);
  } catch (x) { err.textContent = x.said ? x.message : offline; err.hidden = false; err.scrollIntoView({ block: "nearest" }); }
  delete f.dataset.busy; btn?.removeAttribute("aria-busy");
});
// Plus and minus around a quantity. The number can always be typed as well.
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-step]"); if (!b) return;
  const i = $("input", b.closest(".stepper")), v = Math.max(+i.min, Math.min(+i.max, (+i.value || 0) + +b.dataset.step));
  if (v !== +i.value) { i.value = v; i.dispatchEvent(new Event("change", { bubbles: true })); }
});
/** Quantities that go straight to the basket: <input data-set="variant id">. */
const wait = {};
document.addEventListener("change", (e) => {
  const v = e.target.dataset?.set; if (!v) return;
  clearTimeout(wait[v]);
  wait[v] = setTimeout(async () => {
    try { const s = await post(`${base}/cart/set`, new URLSearchParams({ variant: v, qty: e.target.value || 0 })); if (s.short !== undefined) { for (const i of $$(`[data-set="${v}"]`)) i.value = s.short; say(ar ? `المتوفر ${s.short} بس.` : `Only ${s.short} available.`); } basket(s); }
    catch (x) { say(x.said ? x.message : offline); }
  }, 250);
});
export function say(text) { $(".toast")?.remove(); clearTimeout(gone); const t = el("div", "toast say", text); t.setAttribute("role", "alert"); document.body.append(t); gone = setTimeout(() => t.remove(), 5000); }
$$("[data-submit]").forEach((s) => s.addEventListener("change", () => s.form.submit()));
$$("form[data-auto] input").forEach((i) => i.addEventListener("change", () => i.form.submit()));
const priceNow = (now, old) => { for (const p of $$("[data-price].price")) { $("b", p).textContent = now; let s = $("s", p); if (old) { s ??= p.appendChild(document.createElement("s")); s.textContent = old; } else s?.remove(); } };
/** A sold out choice opens "tell me when it is back" for exactly that piece. */
const wait4 = (id) => { const w = $("details.wait"), b = $$("#buy .add .btn"); b.forEach((x) => (x.disabled = !!id)); if (!w) return; if (id) { const s = $("select", w); if (s) s.value = id; w.open = true; } else w.open = false; };
$$(".opts [name=variant]").forEach((i) => i.addEventListener("change", () => { priceNow(i.dataset.price, i.dataset.old); wait4(i.dataset.out ? i.value : ""); }));
const two = $("form[data-map]");
if (two) {
  const map = JSON.parse(two.dataset.map), run = (e) => {
    const v = (k) => $(`[name=${k}]:checked`, two).value, a = v("o1"), b = v("o2"), hit = map.find((m) => m[0] === a && m[1] === b);
    for (const i of $$("[name=o2]", two)) i.parentNode.classList.toggle("out", !map.some((m) => m[0] === a && m[1] === i.value && m[3]));
    if (hit) { priceNow(hit[4], hit[5]); wait4(hit[3] ? "" : hit[2]); } else { $$("#buy .add .btn").forEach((x) => (x.disabled = true)); }
  };
  two.addEventListener("change", (e) => e.target.matches("[name=o1],[name=o2]") && run()); if ($(".add", two)) run();
}
// The filter closes with Escape or a press outside it.
const filt = $("details.filter"); if (filt) { document.addEventListener("click", (e) => filt.contains(e.target) || filt.removeAttribute("open")); document.addEventListener("keydown", (e) => e.key === "Escape" && filt.removeAttribute("open")); $("form.sorter").addEventListener("submit", (e) => $$("input:not([type=checkbox])", e.target).forEach((i) => (i.disabled = !i.value))); }
// The phone typed at the order form is kept with the basket, as the line under the field says.
const keepf = $("form[data-keep]"); if (keepf) { let last = ""; const go = () => { const p = keepf.phone.value.trim(), n = $("[name=name]", keepf).value; if (p.replace(/\D/g, "").length < 9 || p + n === last) return; last = p + n; fetch(`${base}/checkout/keep`, { method: "POST", body: new URLSearchParams({ phone: p, name: $("[name=name]", keepf).value }), headers: { "x-fetch": "1" }, keepalive: true }).catch(() => {}); }; for (const k of ["phone", "name"]) $(`[name=${k}]`, keepf).addEventListener("change", go); }
const shipFor = (sub) => { const z = $("[name=zone]:checked"); return !z || $(".summary")?.dataset.shipfree ? 0 : z.dataset.free !== "" && sub >= +z.dataset.free ? 0 : +z.dataset.fee; };
const side = $(".summary");
if (side) $$("[name=zone]").forEach((z) => z.addEventListener("change", () => {
  const sub = +side.dataset.sub, ship = shipFor(sub), total = tax(sub + ship, +side.dataset.bp);
  $("[data-ship]", side).textContent = ship ? fmt(side, ship) : ar ? "مجاني" : "Free";
  const t = $("[data-tax]", side); if (t) t.textContent = fmt(side, total - sub - ship);
  $$("[data-total]").forEach((e) => (e.textContent = fmt(side, total)));
}));
const sum = $("[data-sum]");
if (sum) {
  const b = sum.closest("[data-cur]"), run = () => {
    let v = 0; $$("[data-amount]:checked").forEach((i) => (v += +i.dataset.amount));
    $$("[data-sum]").forEach((e) => (e.textContent = fmt(b, tax(v + shipFor(v), +b.dataset.bp))));
    const o = $("[name=offer]:checked"); if (o) $$("[data-price-now]").forEach((e) => (e.textContent = fmt(b, +o.dataset.amount)));
  };
  document.addEventListener("change", (e) => e.target.matches("[data-amount],[name=zone]") && run()); run();
  // The bar with the price stays at the bottom of a phone until the order form itself is on screen.
  const bar = $("[data-bar]"), f = $("#order"); if (bar && f) new IntersectionObserver(([e]) => bar.classList.toggle("off", e.isIntersecting || e.boundingClientRect.top < 0)).observe(f);
}
// Close the phone menu with Escape, and after choosing a link inside the same page.
const menu = $(".menu"); if (menu) { menu.addEventListener("toggle", () => document.documentElement.classList.toggle("locked", menu.open)); document.addEventListener("keydown", (e) => e.key === "Escape" && menu.removeAttribute("open")); }
// Product pictures: tap a small one and it takes the big place.
const big = $(".big");
if (big) $$("[data-show]").forEach((b, i, all) => b.addEventListener("click", () => {
  const s = $("img", b); big.srcset = s.srcset; big.src = s.src; big.classList.toggle("flat", i > 0); all.forEach((o) => o.setAttribute("aria-pressed", o === b));
}));
/** One of several: a row of choices (radio buttons) shows the matching part. [data-pick=name] and [data-for=name]. */
for (const g of $$("[data-pick]")) { const parts = $$(`[data-for="${g.dataset.pick}"] > *`), run = () => { const at = $$("input", g).findIndex((i) => i.checked); parts.forEach((p, i) => p.classList.toggle("on", i === at)); }; g.addEventListener("change", run); run(); }

// shared parts: before and after, countdown, product pictures
document.querySelectorAll("[data-ba] input").forEach((i) => i.addEventListener("input", () => i.parentNode.style.setProperty("--at", i.value + "%")));
document.querySelectorAll("[data-until]").forEach((s) => { const b = s.querySelectorAll("b"), end = +s.dataset.until, t = setInterval(tick, 1000); function tick() { const l = end - Date.now(); if (l <= 0) { clearInterval(t); s.remove(); return; } [l / 864e5, (l / 36e5) % 24, (l / 6e4) % 60, (l / 1e3) % 60].forEach((v, k) => (b[k].textContent = String(Math.floor(v)).padStart(2, "0"))); } });
document.querySelectorAll("[data-shots]").forEach((f) => f.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; const s = b.querySelector("img"), m = f.querySelector(":scope>img"); m.srcset = s.srcset; m.src = s.src; f.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); }));

/** Puts several pieces in the basket, one after the other, and stops with the shop's own words if one cannot go in. `list` is [variant, quantity]. */
export async function take(list, b) {
  b.setAttribute("aria-busy", "true"); let s;
  try { for (const [variant, qty] of list) s = await post(`${base}/cart`, new URLSearchParams({ variant, qty }), true); if (s) toast(s, list[0][0]); return true; }
  catch (x) { say(x.said ? x.message : offline); return false; } finally { b.removeAttribute("aria-busy"); if (s) basket(s); }
}
