const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Single rAF-throttled scroll dispatcher: every scroll-driven effect below
// registers here instead of its own raw "scroll" listener. A raw listener
// per effect (progress bar + parallax + reveal section, 3 separate handlers)
// each forcing a synchronous layout read (getBoundingClientRect) on every
// native scroll event caused real jank, especially during a CSS
// `scroll-behavior: smooth` animated scroll which fires scroll events much
// faster than the display can paint. One rAF tick, one layout pass, all
// effects read from it.
const scrollEffects = [];
function onScrollEffect(fn) {
  scrollEffects.push(fn);
}
let scrollTicking = false;
function scheduleScrollUpdate() {
  if (scrollTicking) return;
  scrollTicking = true;
  requestAnimationFrame(() => {
    scrollEffects.forEach((fn) => fn());
    scrollTicking = false;
  });
}
window.addEventListener("scroll", scheduleScrollUpdate, { passive: true });
window.addEventListener("resize", scheduleScrollUpdate, { passive: true });

// ---------- scroll progress bar ----------
(() => {
  const bar = document.getElementById("scroll-progress");
  if (!bar) return;
  onScrollEffect(() => {
    const doc = document.documentElement;
    const max = doc.scrollHeight - doc.clientHeight;
    bar.style.width = max > 0 ? `${(doc.scrollTop / max) * 100}%` : "0%";
  });
})();

// ---------- word-by-word headline reveal (h1/h2), Koèsia-style deliberate arrival ----------
(() => {
  const targets = document.querySelectorAll("#hero h1, section h2");
  targets.forEach((el) => {
    const text = el.textContent;
    el.innerHTML = "";
    el.classList.add("word-reveal");
    text.split(" ").forEach((word, i, arr) => {
      const wrap = document.createElement("span");
      wrap.className = "word";
      const inner = document.createElement("span");
      inner.textContent = word + (i < arr.length - 1 ? "\u00A0" : "");
      if (word.toLowerCase() === "supposed") inner.style.color = "var(--moss)";
      inner.style.transitionDelay = prefersReducedMotion ? "0s" : `${i * 45}ms`;
      wrap.appendChild(inner);
      el.appendChild(wrap);
    });
  });

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          io.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.4 }
  );
  targets.forEach((el) => io.observe(el));
})();

// ---------- fade-up reveal for cards/sections ----------
document.querySelectorAll("section .inner, .gallery-card, .order-card").forEach((el) => {
  el.classList.add("reveal");
});
const fadeIo = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) entry.target.classList.add("visible");
    });
  },
  { threshold: 0.15 }
);
document.querySelectorAll(".reveal").forEach((el) => fadeIo.observe(el));

// ---------- swatch color selection ----------
document.querySelectorAll(".swatch").forEach((sw) => {
  sw.style.cursor = "pointer";
  sw.addEventListener("click", () => {
    document.querySelectorAll(".swatch").forEach((s) => (s.style.outline = "none"));
    sw.style.outline = "3px solid var(--bone)";
  });
});

// ---------- hero image parallax (subtle, moves slower than scroll) ----------
if (!prefersReducedMotion) {
  (() => {
    const img = document.querySelector(".hero-img");
    const hero = document.getElementById("hero");
    if (!img || !hero) return;
    onScrollEffect(() => {
      const offset = hero.getBoundingClientRect().top * -0.08;
      img.style.transform = `translateY(${offset}px)`;
    });
  })();
}

// ---------- magnetic pull on the primary CTA buttons ----------
if (!prefersReducedMotion) {
  document.querySelectorAll(".btn-primary").forEach((btn) => {
    btn.addEventListener("mousemove", (e) => {
      const rect = btn.getBoundingClientRect();
      const x = e.clientX - rect.left - rect.width / 2;
      const y = e.clientY - rect.top - rect.height / 2;
      btn.style.transform = `translate(${x * 0.12}px, ${y * 0.3}px)`;
    });
    btn.addEventListener("mouseleave", () => {
      btn.style.transform = "translate(0, 0)";
    });
  });
}

// ---------- reveal section: white model dips into the void, black rises out ----------
(() => {
  const section = document.getElementById("reveal");
  const whiteImg = document.getElementById("model-white");
  const blackImg = document.getElementById("model-black");
  const label = document.getElementById("reveal-label");
  if (!section) return;

  // easeInOutCubic: gives the transition weight/deceleration instead of a
  // linear 1:1 scroll-to-motion mapping, reads as considerably more deliberate
  function ease(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  onScrollEffect(() => {
    const rect = section.getBoundingClientRect();
    const total = rect.height - window.innerHeight;
    let raw = total > 0 ? (-rect.top) / total : 0;
    raw = Math.max(0, Math.min(1, raw));
    const progress = prefersReducedMotion ? raw : ease(raw);

    // overlapping fade ranges so there's no dead gap at the midpoint:
    // white fades out over 0-0.6, black fades in over 0.4-1.0
    const a = Math.max(0, Math.min(1, progress / 0.6));
    const b = Math.max(0, Math.min(1, (progress - 0.4) / 0.6));

    const whiteY = a * 140;
    const whiteOpacity = 1 - a;
    const whiteScale = 1 - a * 0.15;
    const whiteBlur = a * 10;

    const blackY = (1 - b) * 140;
    const blackOpacity = b;
    const blackScale = 0.85 + b * 0.15;

    whiteImg.style.transform = `translateY(${whiteY}px) scale(${whiteScale})`;
    whiteImg.style.opacity = whiteOpacity;
    whiteImg.style.filter = `drop-shadow(0 20px 36px rgba(0,0,0,0.6)) blur(${whiteBlur}px)`;

    blackImg.style.transform = `translateY(${blackY}px) scale(${blackScale})`;
    blackImg.style.opacity = blackOpacity;

    if (label) label.textContent = raw < 0.5 ? "White" : "Black";
  });
})();

// run every registered effect once on load (initial state, no scroll yet)
scrollEffects.forEach((fn) => fn());
