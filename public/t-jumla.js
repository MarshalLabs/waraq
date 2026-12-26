// The sheet follows the basket: the reached price lights up, and each line shows its total. Amounts come from the shop.
const base = /^\/s\/[^/]+/.exec(location.pathname)?.[0] ?? "", bar = document.querySelector("[data-total-bar]");
const light = (box, q) => { const ls = [...box.querySelectorAll("[data-from]")], at = ls.findLastIndex((l) => q >= +l.dataset.from); ls.forEach((l, i) => l.classList.toggle("on", i === Math.max(0, at))); };
document.addEventListener("basket", ({ detail: s }) => {
  for (const r of document.querySelectorAll("[data-line]")) { const l = s.lines.find((x) => x.v === r.dataset.line), i = r.querySelector("[data-set]"); r.classList.toggle("has-qty", !!l); if (i) i.value = l?.qty ?? 0; r.querySelector("[data-tot]").textContent = l?.total ?? ""; light(r, l?.qty ?? 1); }
  document.querySelectorAll("[data-sumtext]").forEach((e) => (e.textContent = s.sum)); if (bar) { bar.hidden = !s.count; bar.querySelector("[data-lines]").textContent = s.lines.length; }
});
const one = document.querySelector(".spec"); one?.querySelector("[name=qty]")?.addEventListener("change", (e) => light(one, +e.target.value));
fetch(`${base}/cart/state`).then((r) => r.ok && r.json()).then((s) => s && document.dispatchEvent(new CustomEvent("basket", { detail: s }))).catch(() => {});
