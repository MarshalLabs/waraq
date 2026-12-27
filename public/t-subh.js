// The skin type decides which steps stay in the routine, and the total follows.
import { fmt, take } from "./store.js";
const days = [...document.querySelectorAll("[data-routine]")], skins = document.querySelector("[data-skins]");
const run = () => {
  const s = skins?.querySelector(":checked")?.value, w = { normal: /عادي|normal|كل|all/i, oily: /دهني|oily|كل|all/i, dry: /جاف|dry|كل|all/i, sensitive: /حساس|sensitive|كل|all/i }[s];
  for (const d of days) { let v = 0, n = 0; for (const l of d.querySelectorAll("li")) { const no = w && l.dataset.skin && !w.test(l.dataset.skin); l.classList.toggle("skipit", !!no); l.querySelector("i").textContent = no ? "" : ++n; if (!no) v += +l.dataset.price; } d.querySelector("[data-daysum]").textContent = fmt(d, v); }
};
skins?.addEventListener("change", run); run();
for (const d of days) d.querySelector("[data-takeday]").addEventListener("click", (e) => { const l = [...d.querySelectorAll("li:not(.skipit)")]; const ask = l.find((x) => !x.dataset.v); if (ask) return void (location.href = ask.querySelector("a").href); take(l.map((x) => [x.dataset.v, 1]), e.currentTarget); });
