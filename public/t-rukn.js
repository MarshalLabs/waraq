// On a phone the room is wider than the screen: start in the middle, the reader swipes to see the rest.
for (const f of document.querySelectorAll("[data-pan]")) { const go = () => { f.scrollLeft = (document.dir === "rtl" ? -1 : 1) * (f.scrollWidth - f.clientWidth) * .5; }; go(); f.querySelector("img")?.addEventListener("load", go, { once: true }); }
// Turn the piece: drag it, or use the slider, or the arrow keys on the slider.
for (const s of document.querySelectorAll("[data-spin]")) {
  const f = [...s.querySelectorAll("img")], r = s.querySelector("input"), reel = s.querySelector(".reel"); let from = null, at = 0;
  const show = (i) => { const n = ((i % f.length) + f.length) % f.length; f.forEach((e, k) => e.classList.toggle("on", k === n)); r.value = n; };
  f.forEach((e) => { e.loading = "eager"; e.draggable = false; }); r.addEventListener("input", () => show(+r.value));
  reel.addEventListener("pointerdown", (e) => { from = e.clientX; at = +r.value; reel.setPointerCapture(e.pointerId); });
  reel.addEventListener("pointermove", (e) => from !== null && show(at + Math.round((from - e.clientX) / 34)));
  for (const n of ["pointerup", "pointercancel"]) reel.addEventListener(n, () => (from = null));
}
const fit = document.querySelector("[data-fit]");
fit?.querySelector("input").addEventListener("input", (e) => {
  const p = fit.querySelector("p"), v = +e.target.value, left = v - +fit.dataset.w; p.className = ""; if (!v) return void (p.textContent = "");
  const k = left < 0 ? "no" : left < 10 ? "tight" : "yes"; p.className = k; p.textContent = p.dataset[k].replace("{}", Math.abs(left));
});
document.addEventListener("click", (e) => { for (const s of document.querySelectorAll(".spot[open]")) if (!s.contains(e.target)) s.removeAttribute("open"); });
const fr = document.querySelector(".frame"); if (fr && fr.scrollWidth > fr.clientWidth) fr.scrollLeft = (document.dir === "rtl" ? -1 : 1) * (fr.scrollWidth - fr.clientWidth) * 0.6;
