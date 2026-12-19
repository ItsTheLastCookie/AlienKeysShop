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

// ---------- reveal section: white model dips into the void, black rises out ----------
(() => {
  const section = document.getElementById("reveal");
  const whiteImg = document.getElementById("model-white");
  const blackImg = document.getElementById("model-black");
  const label = document.getElementById("reveal-label");
  if (!section) return;

  function update() {
    const rect = section.getBoundingClientRect();
    const total = rect.height - window.innerHeight;
    // progress 0 at section top reaching viewport top, 1 once it's scrolled past
    let progress = total > 0 ? (-rect.top) / total : 0;
    progress = Math.max(0, Math.min(1, progress));

    // overlapping fade ranges so there's no dead gap at the midpoint:
    // white fades out over 0-0.6, black fades in over 0.4-1.0
    const a = Math.max(0, Math.min(1, progress / 0.6));
    const b = Math.max(0, Math.min(1, (progress - 0.4) / 0.6));

    const whiteY = a * 140; // px, sinks downward
    const whiteOpacity = 1 - a;
    const whiteScale = 1 - a * 0.15;
    const whiteBlur = a * 10;

    const blackY = (1 - b) * 140; // starts below, rises to 0
    const blackOpacity = b;
    const blackScale = 0.85 + b * 0.15;

    whiteImg.style.transform = `translateY(${whiteY}px) scale(${whiteScale})`;
    whiteImg.style.opacity = whiteOpacity;
    whiteImg.style.filter = `drop-shadow(0 0 30px rgba(255,255,255,0.15)) blur(${whiteBlur}px)`;

    blackImg.style.transform = `translateY(${blackY}px) scale(${blackScale})`;
    blackImg.style.opacity = blackOpacity;

    if (label) label.textContent = progress < 0.5 ? "White" : "Black";
  }

  let ticking = false;
  window.addEventListener("scroll", () => {
    if (!ticking) {
      requestAnimationFrame(() => {
        update();
        ticking = false;
      });
      ticking = true;
    }
  });
  window.addEventListener("resize", update);
  update();
})();
