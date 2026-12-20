(() => {
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hasGsap = Boolean(window.gsap && window.ScrollTrigger);
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const setLabel = (el, text) => {
    const t = $("[data-t]", el);
    if (!t) {
      el.textContent = text;
      return;
    }
    t.textContent = text;
    t.dataset.t = text;
  };
  const store = {
    get(k) {
      try {
        return localStorage.getItem(k);
      } catch (e) {
        return null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, v);
      } catch (e) {}
    },
  };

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

  const sound = (() => {
    const files = { kd: "media/sfx/key-down.mp3", ku: "media/sfx/key-up.mp3", sd: "media/sfx/space-down.mp3", su: "media/sfx/space-up.mp3" };
    let ctx = null;
    let buffers = null;
    let loading = null;
    let on = false;
    function load() {
      if (loading) return loading;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return Promise.reject(new Error("no audio"));
      ctx = ctx || new AC();
      loading = Promise.all(
        Object.entries(files).map(([k, url]) =>
          fetch(url)
            .then((r) => r.arrayBuffer())
            .then((buf) => new Promise((ok, bad) => ctx.decodeAudioData(buf, ok, bad)))
            .then((b) => [k, b])
        )
      ).then((pairs) => {
        buffers = Object.fromEntries(pairs);
      });
      return loading;
    }
    function play(name, gain = 1) {
      if (!on || !buffers || !ctx) return;
      if (ctx.state === "suspended") ctx.resume();
      const src = ctx.createBufferSource();
      src.buffer = buffers[name];
      src.playbackRate.value = 0.94 + Math.random() * 0.12;
      const g = ctx.createGain();
      g.gain.value = 0.65 * gain;
      src.connect(g).connect(ctx.destination);
      src.start();
    }
    function setOn(v) {
      on = v;
      if (!v) return Promise.resolve();
      return load().then(() => (ctx.state === "suspended" ? ctx.resume() : null));
    }
    return { play, setOn, isOn: () => on };
  })();

  const soundBtn = $(".nav-sound");
  function setSound(v) {
    soundBtn.setAttribute("aria-pressed", String(v));
    setLabel(soundBtn, v ? "Sound on" : "Sound off");
    store.set("ak-sound", v ? "on" : "off");
    sound.setOn(v).catch(() => {
      setLabel(soundBtn, "No sound here");
      soundBtn.disabled = true;
    });
  }
  soundBtn.addEventListener("click", () => {
    setSound(!sound.isOn());
    if (sound.isOn()) setTimeout(() => sound.play("kd"), 60);
  });
  if (store.get("ak-sound") === "on") {
    soundBtn.setAttribute("aria-pressed", "true");
    setLabel(soundBtn, "Sound on");
    const arm = () => {
      setSound(true);
      window.removeEventListener("pointerdown", arm);
      window.removeEventListener("keydown", arm);
    };
    window.addEventListener("pointerdown", arm);
    window.addEventListener("keydown", arm);
  }
  $$(".tl, .btn, .cap").forEach((el) => {
    const big = el.classList.contains("btn");
    el.addEventListener("pointerdown", () => {
      if (!el.disabled) sound.play(big ? "sd" : "kd", 0.8);
    });
    el.addEventListener("pointerup", () => {
      if (!el.disabled) sound.play(big ? "su" : "ku", 0.8);
    });
  });

  const live = $(".nav-live");
  function checkLive() {
    if (document.visibilityState === "hidden" || !window.fetch) return;
    const ctrl = window.AbortController ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 6000) : 0;
    fetch("https://decapi.me/twitch/uptime/itsthelastcookie", { cache: "no-store", signal: ctrl ? ctrl.signal : undefined })
      .then((r) => r.text().then((t) => [r.ok, t.trim()]))
      .then(([ok, t]) => {
        const isLive = ok && t.length > 0 && t.length < 80 && !/offline|error|not found|no user|invalid/i.test(t);
        live.classList.toggle("is-live", isLive);
        setLabel(live, isLive ? "Live now" : "Twitch");
        live.setAttribute("aria-label", isLive ? `ItsTheLastCookie is live on Twitch now, up for ${t}` : "ItsTheLastCookie on Twitch");
      })
      .catch(() => {})
      .finally(() => clearTimeout(timer));
  }
  checkLive();
  setInterval(checkLive, 120000);

  let viewer = null;
  const compareSrc = {
    white: { before: "media/board/white-close-stock", after: "media/board/white-close" },
    black: { before: "media/board/black-close-stock", after: "media/board/black-close" },
  };
  function setCompareColor(c) {
    const b = $(".cmp-before");
    const a = $(".cmp-after");
    if (!b || !a) return;
    b.srcset = `${compareSrc[c].before}-s.webp 1200w, ${compareSrc[c].before}.webp 2400w`;
    b.src = `${compareSrc[c].before}.webp`;
    a.srcset = `${compareSrc[c].after}-s.webp 1200w, ${compareSrc[c].after}.webp 2400w`;
    a.src = `${compareSrc[c].after}.webp`;
  }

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
    setCompareColor(c);
    if (viewer) viewer.setColor(c);
    updateAr();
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
  const hud = $(".hud");
  let heroVisible = true;
  let hudIntro = false;
  new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        heroVisible = e.isIntersecting;
        const inHero = e.intersectionRatio > 0.4;
        hud.classList.toggle("in-hero", inHero);
        if (!inHero && !hudIntro) {
          hudIntro = true;
          hud.classList.add("is-intro");
          setTimeout(() => hud.classList.remove("is-intro"), 4200);
        }
      }),
    { threshold: [0, 0.05, 0.4, 0.6] }
  ).observe(hero);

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

    const intro = gsap.timeline({ paused: true });
    intro.from(".hero-word", { yPercent: 108, duration: 1.25, ease: "expo.out", stagger: 0.12 }, 0);
    ["s", "a", "d", "w", "space"].forEach((k, i) => {
      const s = keyState[k];
      s.drop = -120 - i * 12;
      s.op = 0;
      intro.to(s, { drop: 0, duration: 0.95, ease: "back.out(1.9)" }, 0.28 + i * 0.09);
      intro.to(s, { op: 1, duration: 0.35, ease: "power1.out" }, 0.28 + i * 0.09);
    });
    intro.from(".hero-info > *", { y: 26, opacity: 0, duration: 0.9, ease: "expo.out", stagger: 0.07 }, 0.75);
    const heroImgs = $$('.hero-set[data-set="white"] img');
    const decoded = Promise.all(heroImgs.map((img) => (img.decode ? img.decode().catch(() => {}) : Promise.resolve())));
    Promise.race([decoded, new Promise((r) => setTimeout(r, 1600))]).then(() => intro.play());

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

  function scrubber({ section, dir, n, length, eager, priority, onProgress }) {
    const canvas = $("canvas", section);
    const ctx = canvas && canvas.getContext ? canvas.getContext("2d") : null;
    if (!ctx || !hasGsap || reduce) {
      section.classList.add("no-canvas");
      if (onProgress) onProgress(1, n - 1);
      return;
    }
    let frames = [];
    let set = "";
    let current = 0;
    const pick = () => (window.innerWidth / window.innerHeight < 0.82 ? "m" : "d");
    function nearest(i) {
      if (frames[i]) return frames[i];
      for (let d = 1; d < n; d++) {
        if (frames[i - d]) return frames[i - d];
        if (frames[i + d]) return frames[i + d];
      }
      return null;
    }
    function draw(i) {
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
    function size() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      draw(current);
    }
    function load() {
      const want = pick();
      if (want === set) return;
      set = want;
      frames = new Array(n);
      const order = [];
      const seen = new Set();
      [24, 12, 6, 3, 1].forEach((step) => {
        for (let i = 0; i < n; i += step) if (!seen.has(i)) (seen.add(i), order.push(i));
      });
      if (!seen.has(n - 1)) order.splice(1, 0, n - 1);
      let next = 0;
      const mine = set;
      const pump = () => {
        if (next >= order.length || mine !== set) return;
        const i = order[next++];
        const img = new Image();
        img.decoding = "async";
        img.onload = () => {
          if (mine !== set) return;
          frames[i] = img;
          if (Math.abs(i - current) <= 3 || i === 0) draw(current);
          pump();
        };
        img.onerror = pump;
        img.src = `media/${dir}/${mine}/${String(i + 1).padStart(3, "0")}.webp`;
      };
      for (let k = 0; k < 6; k++) pump();
    }
    function update(p) {
      const i = clamp(Math.floor(p * n), 0, n - 1);
      if (i !== current) {
        current = i;
        draw(i);
      }
      if (onProgress) onProgress(p, i);
    }
    new IntersectionObserver(
      (es, io) => {
        if (es.some((e) => e.isIntersecting)) {
          load();
          io.disconnect();
        }
      },
      { rootMargin: "120% 0px" }
    ).observe(section);
    if (eager) window.addEventListener("load", () => setTimeout(load, 400));
    size();
    window.addEventListener("resize", () => {
      size();
      if (set && pick() !== set) load();
    });
    ScrollTrigger.create({
      trigger: section,
      start: "top top",
      end: () => "+=" + window.innerHeight * length,
      pin: true,
      scrub: true,
      refreshPriority: priority || 0,
      onUpdate: (self) => update(self.progress),
      onRefresh: (self) => update(self.progress),
    });
    update(0);
  }

  const dipCount = $(".dip-count b");
  const dipFill = $(".dip-fill");
  const dipLines = $$(".dip-line").map((el) => ({ el, from: parseFloat(el.dataset.from), to: parseFloat(el.dataset.to) }));
  function lineOpacity(p, from, to) {
    const f = 0.05;
    const a = clamp((p - from) / f, 0, 1);
    const b = to > 1 ? 1 : clamp((to - p) / f, 0, 1);
    return Math.min(a, b);
  }
  scrubber({
    section: $(".dip"),
    dir: "dip",
    n: 120,
    length: 3.2,
    eager: true,
    priority: 7,
    onProgress: (p, i) => {
      dipCount.textContent = String(i + 1).padStart(3, "0");
      dipFill.style.transform = `scaleY(${p.toFixed(4)})`;
      showLines(dipLines, p);
    },
  });

  const fadeLines = (sel) => $$(sel).map((el) => ({ el, from: parseFloat(el.dataset.from), to: parseFloat(el.dataset.to) }));
  function showLines(lines, p) {
    lines.forEach((l) => {
      const o = lineOpacity(p, l.from, l.to);
      l.el.style.opacity = o.toFixed(3);
      l.el.style.transform = `translate3d(0, ${((1 - o) * 34).toFixed(1)}px, 0)`;
    });
  }

  const ph = { layer: $(".ph-layer"), z: $(".ph-z"), t: $(".ph-t"), g: $(".ph-g") };
  const printHud = $(".print-hud");
  const printLines = fadeLines(".print-line");
  const PF = { start: 14, first: 50, done: 190, layers: 51, height: 10.07 };
  function printDone(f) {
    if (f < PF.start) return [0, 0];
    if (f < PF.first) return [1, (f - PF.start) / (PF.first - PF.start) / PF.layers];
    if (f < PF.done) {
      const q = ((f - PF.first) / (PF.done - PF.first)) * (PF.layers - 1);
      const n = Math.min(PF.layers, 2 + Math.floor(q));
      return [n, (n - 1 + (q - Math.floor(q))) / PF.layers];
    }
    return [PF.layers, 1];
  }
  scrubber({
    section: $(".print"),
    dir: "print",
    n: 240,
    length: 4.2,
    eager: false,
    priority: 5,
    onProgress: (p, i) => {
      const [layers, frac] = printDone(i + 1);
      const secs = Math.round(frac * 32 * 60);
      ph.layer.textContent = String(layers).padStart(2, "0");
      ph.z.textContent = Math.min(layers * 0.2, PF.height).toFixed(1);
      ph.t.textContent = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
      ph.g.textContent = (frac * 1.25).toFixed(2);
      printHud.style.opacity = (1 - clamp((p - 0.8) / 0.04, 0, 1)).toFixed(3);
      showLines(printLines, p);
    },
  });

  const installSteps = fadeLines(".install-step");
  const installDots = $$(".install-dots span");
  scrubber({
    section: $(".install"),
    dir: "install",
    n: 120,
    length: 2.6,
    eager: false,
    priority: 3,
    onProgress: (p) => {
      if ($(".install").classList.contains("no-canvas")) return;
      showLines(installSteps, p);
      const step = p < 0.415 ? 0 : p < 0.66 ? 1 : 2;
      installDots.forEach((d, k) => d.classList.toggle("on", k <= step));
    },
  });

  const mm = hasGsap ? gsap.matchMedia() : null;
  if (!mm || reduce) $(".surface").classList.add("no-pin");
  if (mm && !reduce) {
    mm.add("(min-width: 801px)", () => {
      const track = $(".surface-track");
      const spFill = $(".sp-fill");
      const spCount = $(".sp-count b");
      const shotCount = $$(".shot").length;
      const distance = () => Math.max(0, track.scrollWidth - window.innerWidth);
      const slide = gsap.to(track, {
        x: () => -distance(),
        ease: "none",
        onUpdate() {
          const p = this.progress();
          spFill.style.transform = `scaleX(${p.toFixed(4)})`;
          spCount.textContent = String(clamp(Math.round(p * (shotCount - 1)), 0, shotCount - 1) + 1).padStart(2, "0");
        },
        scrollTrigger: {
          trigger: ".surface",
          start: "top top",
          end: () => "+=" + distance(),
          pin: true,
          scrub: 0.6,
          refreshPriority: 6,
          invalidateOnRefresh: true,
        },
      });
      $$(".shot").forEach((shot) => {
        const img = $("img", shot);
        gsap.fromTo(img, { xPercent: -3, scale: 1.12 }, {
          xPercent: 3,
          scale: 1.12,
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
          refreshPriority: 4,
          onRefresh: boardOrigin,
        },
      });
      boardTl.fromTo(boardImg, { scale: 2.05, yPercent: 0 }, { scale: 1, yPercent: -13, ease: "power2.inOut", duration: 1 }, 0)
        .from(".board-copy .label, .board-title", { y: 40, opacity: 0, stagger: 0.04, duration: 0.16, ease: "power2.out" }, 0.55)
        .from(".board-copy .ticks li", { y: 30, opacity: 0, stagger: 0.05, duration: 0.16, ease: "power2.out" }, 0.68);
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

  const cmpFrame = $(".compare-frame");
  const cmpRange = $(".cmp-range");
  function setCmp(v) {
    cmpFrame.style.setProperty("--pos", v + "%");
  }
  cmpRange.addEventListener("input", () => setCmp(cmpRange.value));
  setCmp(cmpRange.value);
  if (hasGsap && !reduce) {
    cmpRange.value = 8;
    setCmp(8);
    ScrollTrigger.create({
      trigger: cmpFrame,
      start: "top 72%",
      once: true,
      onEnter: () => {
        const o = { v: 8 };
        gsap.to(o, {
          v: 56,
          duration: 1.6,
          ease: "expo.out",
          onUpdate: () => {
            cmpRange.value = o.v;
            setCmp(o.v);
          },
        });
      },
    });
  }

  const spin = $(".spin");
  const spinStatus = $(".spin-status");
  const arLink = $(".spin-ar");
  const modelBtns = $$(".spin [data-model]");
  const flipBtn = $('.spin [data-act="flip"]');
  const spinBtn = $('.spin [data-act="spin"]');
  const isAndroid = /android/i.test(navigator.userAgent);
  const iosAr = (() => {
    const a = document.createElement("a");
    return Boolean(a.relList && a.relList.supports && a.relList.supports("ar"));
  })();
  function updateAr() {
    const c = root.dataset.color;
    const base = new URL(".", location.href).href;
    if (iosAr) {
      arLink.href = `media/3d/set-${c}.usdz#allowsContentScaling=0`;
      arLink.rel = "ar";
      arLink.hidden = false;
    } else if (isAndroid) {
      const file = encodeURIComponent(`${base}media/3d/set-${c}.glb`);
      const back = encodeURIComponent(`${base}#spin`);
      arLink.href = `intent://arvr.google.com/scene-viewer/1.0?file=${file}&mode=ar_preferred&resizable=false&title=AlienKeys#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=${back};end;`;
      arLink.hidden = false;
    }
  }
  updateAr();
  let spinPaused = reduce;
  function syncSpinUi() {
    spinBtn.setAttribute("aria-pressed", String(spinPaused));
    setLabel(spinBtn, spinPaused ? (reduce ? "Start spin" : "Resume spin") : "Pause spin");
  }
  syncSpinUi();
  function spinFailed() {
    spin.classList.add("is-failed");
    spinStatus.textContent = "The 3D view didn't load on this device. The renders above show every side of the key.";
    [...modelBtns, flipBtn, spinBtn].forEach((b) => (b.disabled = true));
  }
  function mountSpin() {
    if (spin.dataset.mounted) return;
    spin.dataset.mounted = "1";
    const probe = document.createElement("canvas");
    if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) {
      spinFailed();
      return;
    }
    spinStatus.textContent = "Loading 3D model";
    import("./viewer.js?v=7")
      .then((m) => m.mountViewer(spin, { color: root.dataset.color, reduce }))
      .then((v) => {
        viewer = v;
        viewer.setSpin(!spinPaused);
      })
      .catch(spinFailed);
  }
  new IntersectionObserver(
    (es, io) => {
      if (es.some((e) => e.isIntersecting)) {
        mountSpin();
        io.disconnect();
      }
    },
    { rootMargin: "700px 0px" }
  ).observe(spin);
  modelBtns.forEach((b) =>
    b.addEventListener("click", () => {
      modelBtns.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      spin.dataset.model = b.dataset.model;
      if (viewer) viewer.setModel(b.dataset.model).catch(spinFailed);
    })
  );
  flipBtn.addEventListener("click", () => {
    const on = flipBtn.getAttribute("aria-pressed") !== "true";
    flipBtn.setAttribute("aria-pressed", String(on));
    setLabel(flipBtn, on ? "Show top" : "Show bottom");
    if (viewer) viewer.setFlip(on);
  });
  spinBtn.addEventListener("click", () => {
    spinPaused = !spinPaused;
    syncSpinUi();
    if (viewer) viewer.setSpin(!spinPaused);
  });

  const path = $(".waterline path");
  function wave(p) {
    const amp = 6 + 54 * Math.pow(1 - p, 1.6);
    const base = 80 + 70 * (1 - p);
    const segs = 28;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const y = base - amp * (Math.sin(u * Math.PI * 3.2 + p * 7) * 0.6 + Math.sin(u * Math.PI * 7.1 - p * 11) * 0.4) * Math.sin(u * Math.PI);
      pts.push([u * 1440, y]);
    }
    let d = `M0 ${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      d += ` Q${x0.toFixed(1)} ${y0.toFixed(1)} ${((x0 + x1) / 2).toFixed(1)} ${((y0 + y1) / 2).toFixed(1)}`;
    }
    d += ` L1440 ${pts[segs][1].toFixed(1)} L1440 160 L0 160 Z`;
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
      legend[k].classList.toggle("on", spans.some(([a, b]) => t >= a && t <= b + 0.07));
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
    setLabel(toggle, paused ? "Play" : "Pause");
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
    userPaused = !video.paused;
    if (userPaused) video.pause();
    else playIfAllowed();
  });
  setPausedUi(true);
  new IntersectionObserver(
    (es) => {
      es.forEach((e) => (liveVisible = e.intersectionRatio > 0.35));
      playIfAllowed();
    },
    { threshold: [0, 0.35, 0.6] }
  ).observe(video);

  (function buildCallouts() {
    const box = $(".callouts");
    const B = {
      W: [0.4551, 0.1233, 0.5449, 0.2712],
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
  })();

  const hudToggle = $(".hud-toggle");
  let shortcuts = store.get("ak-shortcuts") !== "off";
  function setShortcuts(on) {
    shortcuts = on;
    hud.classList.toggle("is-off", !on);
    hudToggle.setAttribute("aria-pressed", String(on));
    setLabel(hudToggle, on ? "Shortcuts on" : "Shortcuts off");
    store.set("ak-shortcuts", on ? "on" : "off");
  }
  setShortcuts(shortcuts);
  hudToggle.addEventListener("click", () => setShortcuts(!shortcuts));

  const stops = () => $$("#top, #dip, #surface, #spin, #print, #board, .compare, .live, #black, #set, #install, #order, #faq");
  function step(dir) {
    const list = stops();
    const tops = list.map(anchorTop);
    const y = window.scrollY + window.innerHeight * 0.35;
    let idx = 0;
    tops.forEach((t, i) => {
      if (t <= y) idx = i;
    });
    goTo(list[clamp(idx + dir, 0, list.length - 1)]);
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
  const held = new Set();
  window.addEventListener("keydown", (e) => {
    if (!shortcuts || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable='true']")) return;
    const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    if (["W", "A", "S", "D"].includes(k)) {
      if (e.repeat) return;
      e.preventDefault();
      held.add(k);
      sound.play("kd");
      act(k);
    } else if (k === " " && heroVisible && !e.target.closest("button, a, summary, canvas")) {
      e.preventDefault();
      if (e.repeat) return;
      held.add(k);
      sound.play("sd");
      pressHero("space");
    }
  });
  window.addEventListener("keyup", (e) => {
    const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    if (!held.has(k)) return;
    held.delete(k);
    sound.play(k === " " ? "su" : "ku");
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
