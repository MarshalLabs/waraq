// Three rows that slide on their own. The piece in the middle is the one in the look.
import { fmt, take } from "./store.js";
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
for (const m of document.querySelectorAll("[data-mirror]")) {
  const reels = [...m.querySelectorAll("[data-reel]")], whole = m.querySelector("[data-whole]"), pieces = [...m.querySelectorAll("[data-piece]")];
  const shown = () => pieces.filter((p) => !p.hidden), total = () => (whole.textContent = fmt(m, shown().reduce((s, p) => s + +p.dataset.price, 0)));
  const pick = (r, li) => {
    if (li.classList.contains("on") && r.dataset.ready) return; r.dataset.ready = 1;
    for (const o of r.querySelectorAll("li")) o.classList.toggle("on", o === li);
    r.style.setProperty("--tint", li.dataset.tint); const own = [...r.querySelectorAll("li")].map((o) => o.dataset.id); for (const p of pieces) if (own.includes(p.dataset.piece)) p.hidden = p.dataset.piece !== li.dataset.id; total();
  };
  const to = (r, li, how) => { const u = r.querySelector("ul"); u.scrollTo({ left: u.scrollLeft + li.getBoundingClientRect().left + li.offsetWidth / 2 - u.getBoundingClientRect().left - u.clientWidth / 2, behavior: calm ? "instant" : how ?? "smooth" }); };
  const middle = (r) => { const u = r.querySelector("ul").getBoundingClientRect(), c = u.left + u.width / 2; let best, d = 1e9; for (const li of r.querySelectorAll("li")) { const b = li.getBoundingClientRect(), k = Math.abs(b.left + b.width / 2 - c); if (k < d) (d = k), (best = li); } return best; };
  for (const r of reels) {
    const all = [...r.querySelectorAll("li")]; to(r, r.querySelector(".on"), "instant"); let t; r.querySelector("ul").addEventListener("scroll", () => { cancelAnimationFrame(t); t = requestAnimationFrame(() => pick(r, middle(r))); }, { passive: true });
    r.addEventListener("click", (e) => {
      const g = e.target.closest("[data-go]"), li = e.target.closest("li"), at = all.findIndex((l) => l.classList.contains("on"));
      if (g) to(r, all[(at + +g.dataset.go + all.length) % all.length]); else if (li && !li.classList.contains("on")) { e.preventDefault(); to(r, li); }
    });
  }
  m.querySelector("[data-mix]").addEventListener("click", () => reels.forEach((r) => { const l = [...r.querySelectorAll("li:not(.on)")]; to(r, l[Math.floor(Math.random() * l.length)]); }));
  m.querySelector("[data-takelook]").addEventListener("click", (e) => take(shown().map((p) => [p.querySelector("select,input").value, 1]), e.currentTarget));
}
