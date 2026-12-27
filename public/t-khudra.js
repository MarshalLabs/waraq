// The basket on the page. Every number comes ready from the shop.
const side = document.querySelector("[data-basket]"), bar = document.querySelector("[data-bar]"), base = /^\/s\/[^/]+/.exec(location.pathname)?.[0] ?? "";
document.addEventListener("basket", ({ detail: s }) => {
  for (const i of document.querySelectorAll("[data-set]")) { const l = s.lines.find((x) => x.v === i.dataset.set); i.value = l?.qty ?? 0; i.classList.toggle("has", !!l); }
  document.querySelectorAll("[data-sumtext]").forEach((e) => (e.textContent = s.sum)); if (bar) { bar.hidden = !s.count; const n = bar.querySelector("[data-count]"); if (n) { n.textContent = s.count; n.hidden = !s.count; } }
  if (!side) return;
  side.querySelector(".none").hidden = s.count > 0; side.querySelector(".btn").hidden = !s.count;
  side.querySelector("ul").replaceChildren(...s.lines.map((l) => { const li = document.createElement("li"), n = document.createElement("span"), q = document.createElement("small"), b = document.createElement("b"); n.textContent = l.name; q.textContent = `${l.qty} × ${l.unit}`; n.append(q); b.textContent = l.total; li.append(n, b); return li; }));
  const f = side.querySelector(".free"); f.hidden = !s.free || !s.count;
  if (s.free) { f.querySelector("i").style.setProperty("--p", s.free.part + "%"); const t = f.querySelector("span"); t.textContent = s.free.left ? t.dataset.left.replace("{}", s.free.left) : t.dataset.done; }
});
document.addEventListener("change", (e) => e.target.dataset?.set && e.target.classList.toggle("has", +e.target.value > 0));
fetch(`${base}/cart/state`).then((r) => r.ok && r.json()).then((s) => s && document.dispatchEvent(new CustomEvent("basket", { detail: s }))).catch(() => {});
