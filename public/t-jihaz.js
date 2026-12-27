// Changing one side brings the new pair from the shop, so prices and stock are always the real ones.
const base = /^\/s\/[^/]+/.exec(location.pathname)?.[0] ?? "";
document.addEventListener("change", (e) => {
  const k = e.target.dataset?.side; if (!k) return; const r = e.target.closest("[data-ring]"), q = new URLSearchParams(location.search); for (const s of r.querySelectorAll("[data-side]")) q.set(s.dataset.side, s.value);
  location.href = `${base}/?${q}#fight`;
});
