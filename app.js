// Scroll-reveal for sections + swatch color-selection highlight
document.querySelectorAll("section .inner, .gallery-card, .order-card").forEach((el) => {
  el.classList.add("reveal");
});

const io = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) entry.target.classList.add("visible");
    });
  },
  { threshold: 0.15 }
);
document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

document.querySelectorAll(".swatch").forEach((sw) => {
  sw.style.cursor = "pointer";
  sw.addEventListener("click", () => {
    document.querySelectorAll(".swatch").forEach((s) => (s.style.outline = "none"));
    sw.style.outline = "3px solid white";
  });
});
