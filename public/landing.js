// The word changes by itself until the visitor touches anything. Whatever they type becomes the shop's sign.
const $$ = (s) => [...document.querySelectorAll(s)], stage = document.querySelector("[data-stage]"), picks = $$("[name=trade]");
let timer; const stop = () => { clearInterval(timer); timer = 0; }, set = () => { const v = picks.find((p) => p.checked).value; $$("[data-theme]").forEach((i) => (i.value = v)); };
if (!matchMedia("(prefers-reduced-motion:reduce)").matches) timer = setInterval(() => { if (document.hidden || scrollY > innerHeight * 0.6) return; const i = picks.findIndex((p) => p.checked); picks[(i + 1) % picks.length].checked = true; set(); }, 2600);
stage.addEventListener("pointerdown", stop); stage.addEventListener("focusin", stop); picks.forEach((p) => p.addEventListener("change", () => { stop(); set(); }));
$$("[data-name]").forEach((i) => i.addEventListener("input", () => { $$("[data-name]").forEach((o) => (o.value = i.value)); $$("[data-sign]").forEach((s) => (s.textContent = i.value.trim() || s.dataset.empty)); }));
