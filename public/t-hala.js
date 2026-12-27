// Fill the box: a tap on a piece puts it in the next empty place, a tap in the box takes it out.
import { fmt, say, take } from "./store.js";
const ar = document.documentElement.lang === "ar", calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
for (const m of document.querySelectorAll("[data-box]")) {
  const slots = m.querySelector("[data-slots]"), left = m.querySelector("[data-left]"), go = m.querySelector("[data-takebox]"), sum = m.querySelector("[data-boxsum]"), put = [...m.querySelectorAll("[data-put]")]; let size = 9, box = [];
  function draw(fresh = -1) {
    slots.style.setProperty("--n", Math.sqrt(size));
    slots.replaceChildren(...Array.from({ length: size }, (_, i) => { const li = document.createElement("li"), b = box[i]; if (!b) return li; const t = document.createElement("button"), im = document.createElement("img"); t.type = "button"; t.setAttribute("aria-label", (ar ? "شيل " : "Take out ") + b.dataset.name); im.src = b.querySelector("img").currentSrc || b.querySelector("img").src; im.alt = ""; t.className = b.className.replace("in", "").trim(); if (i === fresh && !calm) t.classList.add("drop"); t.append(im); t.onclick = () => { box.splice(i, 1); draw(); }; li.append(t); return li; }));
    const n = size - box.length; left.textContent = !n ? left.dataset.full : n === 1 ? left.dataset.one : left.dataset.many.replace("{}", n); left.classList.toggle("ok", !n); go.disabled = !!n; sum.textContent = fmt(m, box.reduce((s, b) => s + +b.dataset.price, 0));
    for (const b of put) { const k = box.filter((o) => o === b).length; b.dataset.n = k || ""; b.classList.toggle("in", k > 0); }
  }
  const add = (b) => { if (box.length >= size) return say(ar ? "العلبة مليانة. كبّرها أو شيل حبة." : "The box is full. Choose a bigger one or take a piece out."), false; if (box.filter((o) => o === b).length >= +b.dataset.free) return say(ar ? "خلصت هالحبة من المخزن." : "No more of this one in stock."), false; box.push(b); return true; };
  put.forEach((b) => b.addEventListener("click", () => add(b) && draw(box.length - 1)));
  m.querySelector(".sizes").addEventListener("change", (e) => { size = +e.target.value; box = box.slice(0, size); draw(); });
  m.querySelector("[data-fill]").addEventListener("click", () => { const ok = put.filter((b) => +b.dataset.free >= size); let i = 0; const l = [...(ok.length ? ok : put)].sort(() => Math.random() - 0.5); const one = () => { if (box.length >= size) return; box.push(l[i++ % l.length]); draw(box.length - 1); calm ? one() : setTimeout(one, 70); }; if (box.length >= size) box = []; one(); });
  go.addEventListener("click", async () => { const n = new Map(); for (const b of box) n.set(b.dataset.put, (n.get(b.dataset.put) ?? 0) + 1); if (await take([...n], go)) { box = []; draw(); } });
  draw();
}
