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
/** The basket opens at the side of the page, so buying more or going on to order are both one tap away. */
let drawer;
function toast(s, v) { fill(s, v); if (!drawer.open) drawer.showModal(); $("[data-order]", drawer)?.focus({ preventScroll: true }); }
function fill(s, v) {
  if (!drawer) { drawer = el("dialog", "drawer"); drawer.setAttribute("aria-label", ar ? "السلة" : "Cart"); drawer.addEventListener("click", (e) => e.target === drawer && drawer.close()); document.body.append(drawer); }
  const head = el("header"), x = el("button", "x", "×"), list = el("ul"), foot = el("footer"), pic = (src) => { const i = el("img"); i.src = src; i.alt = ""; return i; };
  x.type = "button"; x.setAttribute("aria-label", ar ? "سكّر" : "Close"); x.onclick = () => drawer.close(); head.append(el("h2", "", ar ? "سلتك" : "Your cart"), x);
  if (!s.count) { const w = el("div", "bare0"), a = el("a", "btn", ar ? "شوف المنتجات" : "See products"); a.href = `${base}/shop`; w.append(el("p", "", ar ? "لسا فاضية." : "Still empty."), a); drawer.replaceChildren(head, w); return; }
  for (const l of s.lines) {
    const li = el("li", l.v === v ? "new" : ""), w = el("div"), st = el("span", "stepper"), n = el("input"), b = (t, d, label) => { const k = el("button", "", t); k.type = "button"; k.dataset.step = d; k.setAttribute("aria-label", label); return k; };
    n.type = "number"; n.min = 0; n.max = 99; n.value = l.qty; n.dataset.set = l.v; n.setAttribute("aria-label", ar ? `كمية ${l.name}` : `Quantity of ${l.name}`);
    st.append(b("+", 1, ar ? "زيد" : "More"), n, b("−", -1, ar ? "نقّص" : "Less")); w.append(el("strong", "", l.name), st); li.append(pic(l.img), w, el("b", "", l.total)); list.append(li);
  }
  const mid = el("div", "mid"); mid.append(list);
  if (s.free) { const g = el("div", "togo"), bar = el("i"), in0 = el("i"); in0.style.width = s.free.part + "%"; bar.append(in0); g.append(el("p", "", s.free.left ? (ar ? `باقي ${s.free.left} وبيصير التوصيل علينا` : `${s.free.left} more and delivery is free`) : ar ? "التوصيل علينا" : "Delivery is free"), bar); head.after(g); mid.prepend(g); }
  if (s.near) mid.append(el("p", "near", s.near));
  if (s.more?.length) { const m = el("section", "also"); m.append(el("h3", "", ar ? "بيلبقوا معها" : "Goes well with it")); for (const p of s.more) { const r = el("div"), a = el("a", "", p.name), k = el(p.v ? "button" : "a", "btn ghost", p.v ? (ar ? "ضيف" : "Add") : ar ? "اختار" : "Choose"); a.href = `${base}/p/${encodeURIComponent(p.slug)}`; k.setAttribute("aria-label", `${k.textContent} ${p.name}`); if (p.v) { k.type = "button"; k.onclick = () => take([[p.v, 1]], k); } else k.href = a.href; const w = el("span"); w.append(a, el("small", "", p.price)); r.append(pic(p.img), w, k); m.append(r); } mid.append(m); }
  const sum = el("p"), go = el("a", "btn wide", ar ? "كمّل الطلب" : "Continue to order"), all = el("b", "", s.deal?.off ? s.deal.after : s.sum); go.href = `${base}/checkout`; go.dataset.order = ""; sum.append(el("span", "", ar ? "المجموع قبل التوصيل" : "Subtotal before delivery"), all);
  if (s.deal) { const d = el("p", "won"); d.append(el("span", "", s.deal.name), el("b", "", s.deal.off ? "-" + s.deal.off : ar ? "توصيل مجاني" : "Free delivery")); foot.append(d); }
  foot.append(sum, go); const y = $(".mid", drawer)?.scrollTop ?? 0; drawer.replaceChildren(head, mid, foot); mid.scrollTop = y;
}
// The cart button opens the same drawer. Pages that already show the basket keep the plain link.
if (!$("[data-basket],[data-quiet]") && !location.pathname.endsWith("/cart")) for (const a of $$("a.cart,[data-cart]")) a.addEventListener("click", async (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); try { const r = await fetch(`${base}/cart/state`); if (!r.ok) throw 0; toast(await r.json()); } catch { location.href = a.href; } });
document.addEventListener("basket", (e) => drawer?.open && fill(e.detail));
// Search on the bottom bar: the box on this page if one shows, otherwise the one in the menu.
$("[data-find]")?.addEventListener("click", (e) => {
  const seen = $$("main .searchbox input[type=search],#top .searchbox input[type=search]").find((i) => i.offsetParent && !i.closest(".menu")), menu = $("details.menu"), box = seen ?? menu?.querySelector("input[type=search]");
  if (!box) return; e.preventDefault(); if (!seen) menu.open = true; box.focus({ preventScroll: true }); if (seen) box.scrollIntoView({ block: "center", behavior: "smooth" });
});
// Whenever the buy button is off the screen, above or below, a small bar keeps it within reach.
const buy = $("#buy .add"); if (buy && !$(".p-bar,.s-bar")) {
  const pbar = el("div", "buybar"), im = $("main img"), w = el("span"), pr = el("b"), k = el("button", "btn", $("button.btn, .btn", buy)?.textContent.trim() || (ar ? "أضف للسلة" : "Add to cart")), src = $("button.btn", buy); k.type = "button"; let met = false; k.onclick = () => { if (!met && $("#buy .opts")) $("#buy .opts").scrollIntoView({ block: "center", behavior: "smooth" }); else src.click(); };
  const low = () => { pr.textContent = $("[data-price].price b, [data-price] b, .price b")?.textContent ?? ""; k.disabled = src?.disabled; }; w.append(el("strong", "", $("h1")?.textContent ?? ""), pr);
  if (im) { const i = el("img"); i.src = im.currentSrc || im.src; i.alt = ""; pbar.append(i); } pbar.append(w, k);
  if (src) { document.body.append(pbar); $("#buy").addEventListener("change", () => setTimeout(low)); low(); new IntersectionObserver(([e]) => { low(); met ||= e.isIntersecting || e.boundingClientRect.top < 0; pbar.classList.toggle("on", !e.isIntersecting); }).observe(buy); }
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
const side = $(".summary"); if (side && matchMedia("(max-width: 900px)").matches) $("[data-fold]", side)?.removeAttribute("open"); // on a phone the form comes first; the total stays in view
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
