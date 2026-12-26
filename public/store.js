// Small helpers. The shop works without this file; it only makes things quicker.
const fmt = (el, v) => { const d = +el.dataset.dec, b = 10 ** d; let f = String(v % b).padStart(d, "0").replace(/0+$/, ""); if (f.length === 1) f += "0"; return el.dataset.cur.replace("{}", Math.floor(v / b).toLocaleString("en-US") + (f ? "." + f : "")); };
const tax = (v, bp) => v + Math.round(v * bp / 10000);
for (const f of document.querySelectorAll("form[data-ajax]")) f.addEventListener("submit", async (e) => {
  e.preventDefault(); if (f.dataset.busy) return; f.dataset.busy = 1;
  const err = f.querySelector(".err"), btn = e.submitter, body = new URLSearchParams(new FormData(f)); if (btn?.name) body.set(btn.name, btn.value);
  err.hidden = true; btn?.setAttribute("aria-busy", "true");
  try {
    const r = await fetch(f.action, { method: "POST", body, headers: { "x-fetch": "1" } }), j = await r.json();
    if (r.ok) { if (new URL(j.to, location).pathname === location.pathname) location.reload(); else location.href = j.to; return; }
    err.textContent = j.error;
  } catch { err.textContent = document.documentElement.lang === "ar" ? "تعذّر الاتصال. تأكد من الإنترنت وجرّب مرة ثانية." : "No connection. Check your internet and try again."; }
  err.hidden = false; err.scrollIntoView({ block: "center" }); delete f.dataset.busy; btn?.removeAttribute("aria-busy");
});
document.querySelectorAll("[data-submit]").forEach((s) => s.addEventListener("change", () => s.form.submit()));
document.querySelectorAll("form[data-auto] input").forEach((i) => i.addEventListener("change", () => i.form.submit()));
document.querySelectorAll(".opts input").forEach((i) => i.addEventListener("change", () => {
  const p = document.querySelector("[data-price].price"); p.querySelector("b").textContent = i.dataset.price;
  let s = p.querySelector("s"); if (i.dataset.old) { s ??= p.appendChild(document.createElement("s")); s.textContent = i.dataset.old; } else s?.remove();
}));
const shipFor = (sub) => { const z = document.querySelector("[name=zone]:checked"); return !z ? 0 : z.dataset.free !== "" && sub >= +z.dataset.free ? 0 : +z.dataset.fee; };
const side = document.querySelector(".summary");
if (side) document.querySelectorAll("[name=zone]").forEach((z) => z.addEventListener("change", () => {
  const sub = +side.dataset.sub, ship = shipFor(sub), total = tax(sub + ship, +side.dataset.bp);
  side.querySelector("[data-ship]").textContent = ship ? fmt(side, ship) : document.documentElement.lang === "ar" ? "مجاني" : "Free";
  const t = side.querySelector("[data-tax]"); if (t) t.textContent = fmt(side, total - sub - ship);
  document.querySelectorAll("[data-total]").forEach((e) => (e.textContent = fmt(side, total)));
}));
const sum = document.querySelector("[data-sum]");
if (sum) { const b = sum.closest("button"), run = () => { let v = 0; document.querySelectorAll("[data-amount]:checked").forEach((i) => (v += +i.dataset.amount)); sum.textContent = fmt(b, tax(v + shipFor(v), +b.dataset.bp)); }; document.querySelectorAll(".funnelform input").forEach((i) => i.addEventListener("change", run)); run(); }
