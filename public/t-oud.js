// The rail of dots follows the reader, and leaves when the last scent does.
const book = document.querySelector(".book"), dots = [...document.querySelectorAll(".dots a")];
if (book && "IntersectionObserver" in window) {
  new IntersectionObserver(([e]) => book.classList.toggle("live", e.isIntersecting), { rootMargin: "-50% 0px" }).observe(book);
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) dots.forEach((d) => d.classList.toggle("on", d.hash === "#" + e.target.id)); }), { rootMargin: "-50% 0px" });
  document.querySelectorAll(".chapter").forEach((c) => io.observe(c));
}
