// The recipe: cups times the brewer's measure.
for (const b of document.querySelectorAll("[data-brew]")) {
  const o = b.querySelector("output"), how = [...b.querySelectorAll(".how button")], out = (k) => b.querySelector(`[data-out=${k}]`);
  const draw = () => { const m = how.find((h) => h.getAttribute("aria-pressed") === "true"), n = +o.value; out("g").textContent = n * m.dataset.g; out("w").textContent = n * m.dataset.w; out("time").textContent = m.dataset.time; };
  b.querySelectorAll("[data-cup]").forEach((c) => c.addEventListener("click", () => { o.value = Math.max(1, Math.min(12, +o.value + +c.dataset.cup)); draw(); }));
  how.forEach((h) => h.addEventListener("click", () => { how.forEach((k) => k.setAttribute("aria-pressed", k === h)); draw(); }));
}
