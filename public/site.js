// What is typed in one name box shows in the others.
const $$ = (s) => [...document.querySelectorAll(s)];
$$("[data-name]").forEach((i) => i.addEventListener("input", () => $$("[data-name]").forEach((o) => (o.value = i.value))));

// One order, played by the visitor: buyer, courier, cash. Everything is already in the page; the step decides what shows.
const live = document.querySelector("[data-live]"), calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
for (const b of $$("[data-go]")) b.addEventListener("click", () => {
  const from = live.querySelector(".buyer img"), a = from.getBoundingClientRect(), show = () => (live.dataset.step = b.dataset.go), desk = live.querySelector(".desk");
  if (b.dataset.go !== "1" || calm) { show(); live.querySelector(b.dataset.go === "0" ? "[data-go='1']" : ".desk")?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" }); return; }
  if (innerWidth <= 860) { show(); return desk.scrollIntoView({ block: "start", behavior: "smooth" }); }
  const to = live.querySelector(".ord ul").getBoundingClientRect(), f = from.cloneNode(), rtl = document.documentElement.dir === "rtl", x = (rtl ? to.right - 54 : to.left) - a.left;
  f.className = "flying"; Object.assign(f.style, { left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px", transformOrigin: "0 0" }); document.body.append(f);
  f.animate([{ transform: "none" }, { transform: `translate(${x / 2}px,-70px) scale(.6) rotate(${rtl ? -8 : 8}deg)`, offset: 0.45 }, { transform: `translate(${x}px,${to.top + 12 - a.top}px) scale(${54 / a.width})` }], { duration: 720, easing: "cubic-bezier(.4,0,.2,1)" }).onfinish = () => { f.remove(); show(); };
});
