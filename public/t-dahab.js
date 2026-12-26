// The ring helper. A bank card is 85.6 mm wide everywhere, so matching it gives this screen's true scale.
const box = document.querySelector("[data-sizer]");
if (box) {
  const card = box.querySelector("[data-card]"), ring = box.querySelector("[data-ring]"), out = box.querySelector("[data-size]");
  const draw = () => { box.style.setProperty("--cw", card.value + "px"); box.style.setProperty("--rw", (ring.value / Math.PI) * (card.value / 85.6) + "px"); out.textContent = ring.value; };
  box.addEventListener("input", draw); draw();
  ring.addEventListener("change", () => { const near = [...document.querySelectorAll(".opts label")].map((l) => [l, Math.abs(+l.textContent - ring.value)]).sort((a, b) => a[1] - b[1])[0]?.[0].querySelector("input"); if (near && !near.disabled) near.click(); });
}
