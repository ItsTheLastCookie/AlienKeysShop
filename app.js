(() => {
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hasGsap = Boolean(window.gsap && window.ScrollTrigger);
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  if (hasGsap) {
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });
  }

  let lenis = null;
  if (hasGsap && !reduce && window.Lenis) {
    lenis = new Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.95 });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  function anchorTop(el) {
    const host = el.parentElement && el.parentElement.classList.contains("pin-spacer") ? el.parentElement : el;
    return host.getBoundingClientRect().top + window.scrollY;
  }

  function goTo(el) {
    if (!el) return;
    const y = anchorTop(el);
    if (lenis) lenis.scrollTo(y, { duration: 1.5, easing: (t) => 1 - Math.pow(1 - t, 4) });
    else window.scrollTo({ top: y, behavior: reduce ? "auto" : "smooth" });
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
    el.focus({ preventScroll: true });
  }

  $$('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const id = a.getAttribute("href");
      if (id.length < 2) return;
      const el = document.querySelector(id);
      if (!el) return;
      e.preventDefault();
      goTo(el);
      history.replaceState(null, "", id);
    });
  });

  const colorLabels = $$(".color-now");
  const heroSets = { white: $('.hero-set[data-set="white"]'), black: $('.hero-set[data-set="black"]') };
  function setColor(c) {
    if (root.dataset.color === c) return;
    root.dataset.color = c;
    $$(".switch [data-color]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.color === c)));
    colorLabels.forEach((n) => (n.textContent = c === "white" ? "White" : "Black"));
    $$(".color-now-lc").forEach((n) => (n.textContent = c));
    $$(".color-other-lc").forEach((n) => (n.textContent = c === "white" ? "black" : "white"));
    heroSets.white.setAttribute("aria-hidden", String(c !== "white"));
    heroSets.black.setAttribute("aria-hidden", String(c !== "black"));
  }
  $$(".switch [data-color]").forEach((b) => b.addEventListener("click", () => setColor(b.dataset.color)));

  const KEYS = ["w", "a", "s", "d", "space"];
  const DEPTH = { w: 1.0, a: 0.8, s: 0.9, d: 0.72, space: 0.5 };
  const keyState = {};
  KEYS.forEach((k) => {
    keyState[k] = { px: 0, py: 0, tx: 0, ty: 0, press: 0, drop: 0, op: 1, els: $$(`.hero-set .layer[data-k="${k}"]`) };
  });
  function paintKeys() {
    KEYS.forEach((k) => {
      const s = keyState[k];
      s.px += (s.tx - s.px) * 0.08;
      s.py += (s.ty - s.py) * 0.08;
      s.els.forEach((el) => {
        el.style.setProperty("--px", s.px.toFixed(2) + "px");
        el.style.setProperty("--py", s.py.toFixed(2) + "px");
        el.style.setProperty("--press", s.press.toFixed(2) + "px");
        el.style.setProperty("--drop", s.drop.toFixed(2) + "px");
        el.style.setProperty("--op", s.op.toFixed(3));
      });
    });
  }

  const hero = $(".hero");
  let heroVisible = true;
  new IntersectionObserver((es) => es.forEach((e) => {
    heroVisible = e.isIntersecting;
    const hudEl = document.querySelector(".hud");
    if (hudEl) hudEl.classList.toggle("in-hero", e.intersectionRatio > 0.4);
  }), { threshold: [0, 0.05, 0.4, 0.6] }).observe(hero);

  if (hasGsap) {
    gsap.ticker.add(() => {
      if (heroVisible) paintKeys();
    });
  }

  if (hasGsap && finePointer && !reduce) {
    hero.addEventListener("pointermove", (e) => {
      const r = hero.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5;
      const ny = (e.clientY - r.top) / r.height - 0.5;
      KEYS.forEach((k) => {
        keyState[k].tx = nx * 34 * DEPTH[k];
        keyState[k].ty = ny * 22 * DEPTH[k];
      });
    });
    hero.addEventListener("pointerleave", () => KEYS.forEach((k) => ((keyState[k].tx = 0), (keyState[k].ty = 0))));
  }

  function pressHero(k) {
    if (!hasGsap || !heroVisible) return;
    const s = keyState[k];
    gsap.killTweensOf(s, "press");
    gsap.timeline()
      .to(s, { press: k === "space" ? 9 : 13, duration: 0.07, ease: "power2.in" })
      .to(s, { press: 0, duration: 0.7, ease: "elastic.out(1, 0.42)" });
  }

  function splitWords(el) {
    const text = el.textContent.trim().replace(/\s+/g, " ");
    el.setAttribute("aria-label", text);
    el.textContent = "";
    text.split(" ").forEach((word, i, arr) => {
      const w = document.createElement("span");
      w.className = "w";
      w.setAttribute("aria-hidden", "true");
      const wi = document.createElement("span");
      wi.className = "wi";
      wi.textContent = word;
      w.appendChild(wi);
      el.appendChild(w);
      if (i < arr.length - 1) el.appendChild(document.createTextNode(" "));
    });
    return $$(".wi", el);
  }

  if (hasGsap && !reduce) {
    $$("[data-split]").forEach((el) => {
      const words = splitWords(el);
      gsap.from(words, {
        yPercent: 115,
        rotate: 4,
        duration: 1.15,
        ease: "expo.out",
        stagger: 0.07,
        scrollTrigger: { trigger: el, start: "top 86%", once: true },
      });
    });

    const intro = gsap.timeline({ delay: 0.1 });
    intro.from(".hero-word", { yPercent: 108, duration: 1.25, ease: "expo.out", stagger: 0.12 }, 0);
    ["s", "a", "d", "w", "space"].forEach((k, i) => {
      const s = keyState[k];
      s.drop = -120 - i * 12;
      s.op = 0;
      intro.to(s, { drop: 0, duration: 0.95, ease: "back.out(1.9)" }, 0.28 + i * 0.09);
      intro.to(s, { op: 1, duration: 0.35, ease: "power1.out" }, 0.28 + i * 0.09);
    });
    intro.from(".hero-info > *", { y: 26, opacity: 0, duration: 0.9, ease: "expo.out", stagger: 0.07 }, 0.75);

    gsap.to(".hero-stage", {
      yPercent: -14,
      scale: 0.92,
      ease: "none",
      scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true },
    });
    gsap.to(".hero-title", {
      yPercent: 18,
      ease: "none",
      scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true },
    });
  }

  const dip = $(".dip");
  const canvas = $(".dip-canvas");
  const ctx = canvas.getContext ? canvas.getContext("2d") : null;
  const N = 120;
  let frames = [];
  let frameSet = "";
  let current = 0;
  const countEl = $(".dip-count b");
  const fillEl = $(".dip-fill");
  const lines = $$(".dip-line").map((el) => ({ el, from: parseFloat(el.dataset.from), to: parseFloat(el.dataset.to) }));

  function pickSet() {
    return window.innerWidth / window.innerHeight < 0.82 ? "m" : "d";
  }
  function nearest(i) {
    if (frames[i]) return frames[i];
    for (let d = 1; d < N; d++) {
      if (frames[i - d]) return frames[i - d];
      if (frames[i + d]) return frames[i + d];
    }
    return null;
  }
  function drawFrame(i) {
    if (!ctx) return;
    const img = nearest(i);
    if (!img) return;
    const cw = canvas.width;
    const ch = canvas.height;
    const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
    const w = img.naturalWidth * s;
    const h = img.naturalHeight * s;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
  }
  function sizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    drawFrame(current);
  }
  function loadFrames() {
    const set = pickSet();
    if (set === frameSet) return;
    frameSet = set;
    frames = new Array(N);
    const order = [];
    const seen = new Set();
    [24, 12, 6, 3, 1].forEach((step) => {
      for (let i = 0; i < N; i += step) if (!seen.has(i)) (seen.add(i), order.push(i));
    });
    if (!seen.has(N - 1)) order.splice(1, 0, N - 1);
    let next = 0;
    const pump = () => {
      if (next >= order.length || set !== frameSet) return;
      const i = order[next++];
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        if (set !== frameSet) return;
        frames[i] = img;
        if (Math.abs(i - current) <= 3 || i === 0) drawFrame(current);
        pump();
      };
      img.onerror = pump;
      img.src = `media/dip/${set}/${String(i + 1).padStart(3, "0")}.webp`;
    };
    for (let k = 0; k < 6; k++) pump();
  }
  function lineOpacity(p, from, to) {
    const f = 0.05;
    const a = Math.min(1, Math.max(0, (p - from) / f));
    const b = to > 1 ? 1 : Math.min(1, Math.max(0, (to - p) / f));
    return Math.min(a, b);
  }
  function updateDip(p) {
    const i = Math.min(N - 1, Math.max(0, Math.floor(p * N)));
    if (i !== current) {
      current = i;
      drawFrame(i);
    }
    countEl.textContent = String(i + 1).padStart(3, "0");
    fillEl.style.transform = `scaleY(${p.toFixed(4)})`;
    lines.forEach((l) => {
      const o = lineOpacity(p, l.from, l.to);
      l.el.style.opacity = o.toFixed(3);
      l.el.style.transform = `translate3d(0, ${((1 - o) * 34).toFixed(1)}px, 0)`;
    });
  }

  if (ctx && hasGsap && !reduce) {
    const startLoad = () => loadFrames();
    new IntersectionObserver((es, io) => {
      if (es.some((e) => e.isIntersecting)) {
        startLoad();
        io.disconnect();
      }
    }, { rootMargin: "120% 0px" }).observe(dip);
    window.addEventListener("load", () => setTimeout(startLoad, 400));
    sizeCanvas();
    window.addEventListener("resize", () => {
      sizeCanvas();
      if (pickSet() !== frameSet && frameSet) loadFrames();
    });
    ScrollTrigger.create({
      trigger: dip,
      start: "top top",
      end: () => "+=" + window.innerHeight * 3.2,
      pin: true,
      scrub: true,
      onUpdate: (self) => updateDip(self.progress),
      onRefresh: (self) => updateDip(self.progress),
    });
    updateDip(0);
  } else {
    root.classList.add("no-canvas");
  }

  const mm = hasGsap ? gsap.matchMedia() : null;
  if (mm && !reduce) {
    mm.add("(min-width: 801px)", () => {
      const track = $(".surface-track");
      const distance = () => Math.max(0, track.scrollWidth - window.innerWidth);
      const slide = gsap.to(track, {
        x: () => -distance(),
        ease: "none",
        scrollTrigger: {
          trigger: ".surface",
          start: "top top",
          end: () => "+=" + distance(),
          pin: true,
          scrub: 0.6,
          invalidateOnRefresh: true,
        },
      });
      $$(".shot").forEach((shot) => {
        const img = $("img", shot);
        gsap.fromTo(img, { xPercent: -5, scale: 1.16 }, {
          xPercent: 5,
          scale: 1.05,
          ease: "none",
          scrollTrigger: { trigger: shot, containerAnimation: slide, start: "left right", end: "right left", scrub: true },
        });
      });

      const boardImg = $(".board-img");
      const boardOrigin = () => {
        const W = boardImg.clientWidth;
        const H = boardImg.clientHeight;
        const s = Math.max(W / 2400, H / 1350);
        const dw = 2400 * s;
        const dh = 1350 * s;
        boardImg.style.transformOrigin = `${((W - dw) / 2 + 0.25 * dw).toFixed(1)}px ${((H - dh) / 2 + 0.52 * dh).toFixed(1)}px`;
      };
      boardOrigin();
      const boardTl = gsap.timeline({
        scrollTrigger: {
          trigger: ".board-pin",
          start: "top top",
          end: () => "+=" + window.innerHeight * 1.5,
          pin: true,
          scrub: 0.5,
          onRefresh: boardOrigin,
        },
      });
      boardTl.fromTo(boardImg, { scale: 2.05, yPercent: 0 }, { scale: 1, yPercent: -13, ease: "power2.inOut", duration: 1 }, 0)
        .from(".board-copy .label, .board-title", { y: 40, opacity: 0, stagger: 0.06, duration: 0.3, ease: "power2.out" }, 0.5)
        .from(".board-copy .ticks li", { y: 30, opacity: 0, stagger: 0.08, duration: 0.3, ease: "power2.out" }, 0.66);
    });
    mm.add("(max-width: 800px)", () => {
      $$(".shot").forEach((shot) => {
        gsap.from(shot, {
          clipPath: "inset(18% 0 18% 0)",
          y: 40,
          duration: 1.1,
          ease: "expo.out",
          scrollTrigger: { trigger: shot, start: "top 88%", once: true },
        });
      });
      gsap.fromTo(".board-img", { scale: 1.35 }, {
        scale: 1,
        ease: "none",
        scrollTrigger: { trigger: ".board-media", start: "top bottom", end: "bottom 30%", scrub: true },
      });
    });
  }

  const path = $(".waterline path");
  function wave(p) {
    const amp = 6 + 54 * Math.pow(1 - p, 1.6);
    const base = 80 + 70 * (1 - p);
    const n = 28;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const y = base - amp * (Math.sin(u * Math.PI * 3.2 + p * 7) * 0.6 + Math.sin(u * Math.PI * 7.1 - p * 11) * 0.4) * Math.sin(u * Math.PI);
      pts.push([u * 1440, y]);
    }
    let d = `M0 ${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      d += ` Q${x0.toFixed(1)} ${y0.toFixed(1)} ${((x0 + x1) / 2).toFixed(1)} ${((y0 + y1) / 2).toFixed(1)}`;
    }
    d += ` L1440 ${pts[n][1].toFixed(1)} L1440 160 L0 160 Z`;
    path.setAttribute("d", d);
  }
  if (hasGsap && !reduce) {
    ScrollTrigger.create({ trigger: ".black", start: "top bottom", end: "top 25%", scrub: true, onUpdate: (s) => wave(s.progress), onRefresh: (s) => wave(s.progress) });
    wave(0);
  } else {
    wave(1);
  }

  const video = $(".live-video");
  const toggle = $(".live-toggle");
  const legend = Object.fromEntries($$(".live-legend span").map((s) => [s.dataset.k, s]));
  const PRESS = {
    W: [[0.1, 1.2], [2.05, 2.65], [3.3, 3.55]],
    A: [[0.45, 0.62], [1.55, 1.75], [3.3, 3.48]],
    S: [[1.3, 1.5], [2.85, 3.02]],
    D: [[0.85, 1.02], [2.05, 2.65]],
    Space: [[1.85, 1.98], [3.7, 3.83]],
  };
  let userPaused = reduce;
  let liveVisible = false;
  function syncLegend() {
    const t = video.currentTime % 4;
    Object.entries(PRESS).forEach(([k, spans]) => {
      const on = spans.some(([a, b]) => t >= a && t <= b + 0.07);
      legend[k].classList.toggle("on", on);
    });
  }
  function legendLoop() {
    syncLegend();
    if (!video.paused) {
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(legendLoop);
      else requestAnimationFrame(legendLoop);
    }
  }
  function setPausedUi(paused) {
    toggle.setAttribute("aria-pressed", String(paused));
    $(".key-label", toggle).textContent = paused ? "Play" : "Pause";
  }
  function playIfAllowed() {
    if (liveVisible && !userPaused) {
      if (video.preload === "none") video.preload = "auto";
      const p = video.play();
      if (p && p.catch) p.catch(() => setPausedUi(true));
    } else {
      video.pause();
    }
  }
  video.addEventListener("play", () => {
    setPausedUi(false);
    legendLoop();
  });
  video.addEventListener("pause", () => setPausedUi(true));
  toggle.addEventListener("click", () => {
    userPaused = !video.paused ? true : false;
    if (userPaused) video.pause();
    else playIfAllowed();
  });
  setPausedUi(true);
  new IntersectionObserver((es) => {
    es.forEach((e) => (liveVisible = e.intersectionRatio > 0.35));
    playIfAllowed();
  }, { threshold: [0, 0.35, 0.6] }).observe(video);

  function buildCallouts() {
    const box = $(".callouts");
    const B = {
      W: [0.4551, 0.1233, 0.5449, 0.2712],
      S: [0.4565, 0.3614, 0.5435, 0.5019],
      D: [0.6005, 0.358, 0.6931, 0.5053],
      SPACE: [0.219, 0.716, 0.781, 0.8759],
    };
    const pct = (v) => (v * 100).toFixed(2) + "%";
    const sp = B.SPACE;
    const dimS = document.createElement("div");
    dimS.className = "co co-dim";
    Object.assign(dimS.style, { left: pct(sp[0] + 0.012), width: pct(sp[2] - sp[0] - 0.024), top: pct(sp[3] + 0.035) });
    dimS.innerHTML = "<span>118.1 mm · 6.25u</span>";
    const w = B.W;
    const dimW = document.createElement("div");
    dimW.className = "co co-v";
    Object.assign(dimW.style, { left: pct(w[2] + 0.03), top: pct(w[1] + 0.012), height: pct(w[3] - w[1] - 0.03) });
    dimW.innerHTML = "<span>18.2 mm</span>";
    const d = B.D;
    const dimD = document.createElement("div");
    dimD.className = "co co-dim";
    Object.assign(dimD.style, { left: pct(d[0] + 0.006), width: pct(d[2] - d[0] - 0.012), top: pct(d[3] + 0.035) });
    dimD.innerHTML = "<span>18.0 mm</span>";
    box.append(dimS, dimW, dimD);
  }
  buildCallouts();

  const hud = $(".hud");
  const hudToggle = $(".hud-toggle");
  let shortcuts = true;
  try {
    shortcuts = localStorage.getItem("ak-shortcuts") !== "off";
  } catch (e) {}
  function setShortcuts(on) {
    shortcuts = on;
    hud.classList.toggle("is-off", !on);
    hudToggle.setAttribute("aria-pressed", String(on));
    hudToggle.textContent = on ? "Shortcuts on" : "Shortcuts off";
    try {
      localStorage.setItem("ak-shortcuts", on ? "on" : "off");
    } catch (e) {}
  }
  setShortcuts(shortcuts);
  hudToggle.addEventListener("click", () => setShortcuts(!shortcuts));

  const stops = () => $$("#top, #dip, #surface, #board, .live, #black, #set, #order, #faq");
  function step(dir) {
    const list = stops();
    const tops = list.map(anchorTop);
    const y = window.scrollY + window.innerHeight * 0.35;
    let idx = 0;
    tops.forEach((t, i) => {
      if (t <= y) idx = i;
    });
    const target = Math.min(list.length - 1, Math.max(0, idx + dir));
    goTo(list[target]);
  }
  function flashCap(k) {
    const cap = $(`.cap[data-act="${k}"]`);
    if (!cap) return;
    cap.classList.add("is-down");
    setTimeout(() => cap.classList.remove("is-down"), 140);
  }
  function act(k) {
    flashCap(k);
    if (k === "W") step(-1);
    if (k === "S") step(1);
    if (k === "A") setColor("white");
    if (k === "D") setColor("black");
    pressHero(k.toLowerCase());
  }
  $$(".cap").forEach((c) => c.addEventListener("click", () => act(c.dataset.act)));
  window.addEventListener("keydown", (e) => {
    if (!shortcuts || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable='true']")) return;
    const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    if (["W", "A", "S", "D"].includes(k)) {
      if (e.repeat) return;
      e.preventDefault();
      act(k);
    } else if (k === " " && heroVisible) {
      pressHero("space");
    }
  });

  const nav = $(".nav");
  let lastY = window.scrollY;
  function onNavScroll(y) {
    nav.classList.toggle("is-solid", y > 40);
    if (y > window.innerHeight * 0.85 && y > lastY + 3) nav.classList.add("is-hidden");
    else if (y < lastY - 3 || y < 80) nav.classList.remove("is-hidden");
    lastY = y;
  }
  if (lenis) lenis.on("scroll", (l) => onNavScroll(l.scroll));
  else window.addEventListener("scroll", () => onNavScroll(window.scrollY), { passive: true });
  onNavScroll(window.scrollY);

  if (hasGsap && !reduce) {
    gsap.fromTo(".order-media", { y: 70 }, {
      y: -50,
      ease: "none",
      scrollTrigger: { trigger: ".order", start: "top bottom", end: "bottom top", scrub: true },
    });
  }

  if (hasGsap) {
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ScrollTrigger.refresh());
    window.addEventListener("load", () => ScrollTrigger.refresh());
  }
})();
