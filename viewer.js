import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const MODELS = {
  w: { url: "media/3d/w.glb", dist: 0.054, label: "W key" },
  space: { url: "media/3d/space.glb", dist: 0.215, label: "Spacebar" },
};

function layerLines(mat, strength) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLayer = { value: 0.0002 };
    shader.uniforms.uLayerStrength = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vObjY;\nvarying vec3 vUpView;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvObjY = position.y;\nvUpView = normalize((modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);"
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vObjY;\nvarying vec3 vUpView;\nuniform float uLayer;\nuniform float uLayerStrength;")
      .replace(
        "#include <normal_fragment_maps>",
        [
          "#include <normal_fragment_maps>",
          "{",
          "  float ph = vObjY / uLayer * PI;",
          "  float perPx = fwidth(vObjY) / uLayer;",
          "  float aa = 1.0 - smoothstep(0.28, 0.5, perPx);",
          "  float dh = sin(2.0 * ph);",
          "  vec3 up = normalize(vUpView);",
          "  vec3 t = up - normal * dot(normal, up);",
          "  normal = normalize(normal + t * dh * uLayerStrength * aa);",
          "}",
        ].join("\n")
      );
  };
  mat.customProgramCacheKey = () => "layers" + strength;
}

export async function mountViewer(root, opts = {}) {
  const canvas = root.querySelector(".spin-canvas");
  const status = root.querySelector(".spin-status");
  const hotspotEls = [...root.querySelectorAll(".hs")];
  const reduce = Boolean(opts.reduce);
  let running = false;
  let visible = false;
  let idleTimer = 0;
  let raf = 0;
  let last = performance.now();

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.38;

  const camera = new THREE.PerspectiveCamera(28, 1, 0.002, 4);
  const keyLight = new THREE.DirectionalLight(0xffffff, 3.4);
  keyLight.position.set(-0.6, 0.9, 0.5);
  const rimA = new THREE.DirectionalLight(0xffffff, 3.2);
  rimA.position.set(0.8, 0.35, -0.7);
  const rimB = new THREE.DirectionalLight(0xffffff, 2.0);
  rimB.position.set(-0.8, 0.2, -0.6);
  scene.add(keyLight, rimA, rimB);

  const mats = {
    white: new THREE.MeshPhysicalMaterial({ color: 0xdedcd6, roughness: 0.46, metalness: 0, sheen: 0.35, sheenRoughness: 0.7, sheenColor: 0xffffff, specularIntensity: 0.55 }),
    black: new THREE.MeshPhysicalMaterial({ color: 0x141415, roughness: 0.3, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.4, specularIntensity: 0.7 }),
  };
  layerLines(mats.white, 0.07);
  layerLines(mats.black, 0.1);

  const pivot = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.add(pivot);
  scene.add(tilt);

  const draco = new DRACOLoader().setDecoderPath("vendor/three/addons/libs/draco/gltf/");
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const cache = {};
  let current = null;
  let color = opts.color || "white";

  function prepare(gltf) {
    const g = new THREE.Group();
    const obj = gltf.scene;
    obj.traverse((o) => {
      if (o.isMesh) {
        o.material = mats[color];
        o.geometry.computeBoundingBox();
      }
    });
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const c = box.getCenter(new THREE.Vector3());
    obj.position.sub(c);
    g.add(obj);
    const size = box.getSize(new THREE.Vector3());
    g.userData.size = size;
    return g;
  }

  function load(name, onProgress) {
    if (cache[name]) return Promise.resolve(cache[name]);
    return new Promise((resolve, reject) => {
      loader.load(
        MODELS[name].url,
        (gltf) => {
          cache[name] = prepare(gltf);
          resolve(cache[name]);
        },
        (e) => {
          if (onProgress && e.total) onProgress(e.loaded / e.total);
        },
        reject
      );
    });
  }

  const state = {
    yaw: -0.55,
    pitch: 0,
    vYaw: 0,
    vPitch: 0,
    targetPitch: 0,
    spinning: !reduce,
    lastInput: performance.now(),
    dragging: false,
    dist: MODELS.w.dist,
    distTarget: MODELS.w.dist,
    enter: 1,
    flipped: false,
  };

  function hotspotPoints(name, size) {
    const hy = size.y / 2;
    if (name === "space") {
      return [
        { el: "stem", pos: new THREE.Vector3(0, -hy + 0.0025, 0), normal: new THREE.Vector3(0, -1, 0) },
        { el: "stab", pos: new THREE.Vector3(0.05, -hy + 0.0025, 0), normal: new THREE.Vector3(0, -1, 0) },
        { el: "top", pos: new THREE.Vector3(-0.03, hy - 0.001, 0), normal: new THREE.Vector3(0, 1, 0) },
      ];
    }
    return [
      { el: "stem", pos: new THREE.Vector3(0, -hy + 0.0025, 0), normal: new THREE.Vector3(0, -1, 0) },
      { el: "top", pos: new THREE.Vector3(0, hy - 0.0008, 0), normal: new THREE.Vector3(0, 1, 0) },
    ];
  }
  let hotspots = [];

  async function setModel(name) {
    root.dataset.model = name;
    if (status) status.textContent = "Loading 3D model";
    const g = await load(name, (p) => {
      if (status) status.textContent = `Loading 3D model, ${Math.round(p * 100)}%`;
    });
    if (current) pivot.remove(current);
    current = g;
    current.traverse((o) => {
      if (o.isMesh) o.material = mats[color];
    });
    pivot.add(current);
    hotspots = hotspotPoints(name, g.userData.size);
    hotspotEls.forEach((el) => (el.hidden = !hotspots.some((h) => h.el === el.dataset.hs)));
    state.model = name;
    state.distTarget = MODELS[name].dist * (state.flipped ? 1.28 : 1);
    if (state.enter >= 1 && !reduce) state.enter = 0;
    if (status) status.textContent = `${MODELS[name].label} loaded. Drag or use the arrow keys to turn it.`;
    root.classList.add("is-ready");
    kick();
  }

  function setColor(c) {
    color = c;
    Object.values(cache).forEach((g) =>
      g.traverse((o) => {
        if (o.isMesh) o.material = mats[c];
      })
    );
    kick();
  }

  function setFlip(on) {
    state.flipped = on;
    state.targetPitch = on ? -2.45 : 0;
    state.distTarget = MODELS[state.model || "w"].dist * (on ? 1.28 : 1);
    state.lastInput = performance.now();
    kick();
  }

  function setSpin(on) {
    state.spinning = on;
    kick();
  }

  let w = 1;
  let h = 1;
  function resize() {
    const r = canvas.getBoundingClientRect();
    w = Math.max(1, Math.round(r.width));
    h = Math.max(1, Math.round(r.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    kick();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  let px = 0;
  let py = 0;
  let pid = null;
  canvas.addEventListener("pointerdown", (e) => {
    pid = e.pointerId;
    state.dragging = true;
    px = e.clientX;
    py = e.clientY;
    state.vYaw = 0;
    state.vPitch = 0;
    canvas.setPointerCapture(e.pointerId);
    root.classList.add("is-dragging");
    kick();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!state.dragging || e.pointerId !== pid) return;
    const dx = e.clientX - px;
    const dy = e.clientY - py;
    px = e.clientX;
    py = e.clientY;
    state.vYaw = dx * 0.0105;
    state.yaw += state.vYaw;
    if (e.pointerType === "mouse") {
      state.targetPitch = Math.max(-2.6, Math.min(0.9, state.targetPitch + dy * 0.009));
      state.pitch = state.targetPitch;
    }
    state.lastInput = performance.now();
    kick();
  });
  const end = (e) => {
    if (e.pointerId !== pid) return;
    state.dragging = false;
    pid = null;
    root.classList.remove("is-dragging");
    state.lastInput = performance.now();
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("keydown", (e) => {
    const step = 0.26;
    if (e.key === "ArrowLeft") state.yaw -= step;
    else if (e.key === "ArrowRight") state.yaw += step;
    else if (e.key === "ArrowUp") state.targetPitch = Math.max(-2.6, state.targetPitch - step);
    else if (e.key === "ArrowDown") state.targetPitch = Math.min(0.9, state.targetPitch + step);
    else return;
    e.preventDefault();
    state.lastInput = performance.now();
    kick();
  });

  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  function placeHotspots() {
    if (!current) return;
    const vis = root.classList.contains("is-ready");
    hotspots.forEach((hs) => {
      const el = hotspotEls.find((x) => x.dataset.hs === hs.el);
      if (!el) return;
      v.copy(hs.pos);
      pivot.localToWorld(v);
      n.copy(hs.normal).transformDirection(pivot.matrixWorld);
      camDir.copy(camera.position).sub(v).normalize();
      const facing = n.dot(camDir);
      v.project(camera);
      const x = (v.x * 0.5 + 0.5) * w;
      const y = (-v.y * 0.5 + 0.5) * h;
      const on = vis && facing > 0.25 && v.z < 1;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      el.classList.toggle("on", on);
    });
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let moving = false;
    if (!state.dragging) {
      if (Math.abs(state.vYaw) > 0.00005) {
        state.yaw += state.vYaw;
        state.vYaw *= Math.pow(0.9, dt * 60);
        moving = true;
      }
      const idle = now - state.lastInput > 2200;
      if (state.spinning && idle && !state.flipped) {
        state.yaw += dt * 0.42;
        moving = true;
      }
    }
    const dp = state.targetPitch - state.pitch;
    if (Math.abs(dp) > 0.0005) {
      state.pitch += dp * (1 - Math.pow(0.0015, dt));
      moving = true;
    }
    const dd = state.distTarget - state.dist;
    if (Math.abs(dd) > 0.00001) {
      state.dist += dd * (1 - Math.pow(0.002, dt));
      moving = true;
    }
    if (state.enter < 1) {
      state.enter = Math.min(1, state.enter + dt / 0.9);
      moving = true;
    }
    const k = 1 - Math.pow(1 - state.enter, 3);
    pivot.rotation.y = state.yaw;
    tilt.rotation.x = state.pitch;
    tilt.position.y = (1 - k) * 0.012;
    const el = 0.32;
    camera.position.set(0, Math.sin(el) * state.dist, Math.cos(el) * state.dist);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    placeHotspots();
    if (visible && (moving || state.dragging)) {
      raf = requestAnimationFrame(frame);
    } else {
      running = false;
      if (visible && state.spinning && !state.flipped) {
        clearTimeout(idleTimer);
        idleTimer = setTimeout(kick, Math.max(60, 2260 - (now - state.lastInput)));
      }
    }
  }
  function kick() {
    if (!visible) return;
    if (!running) {
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    } else if (!raf) {
      raf = requestAnimationFrame(frame);
    }
  }
  new IntersectionObserver((es) => {
    visible = es.some((e) => e.isIntersecting);
    if (visible) kick();
  }).observe(canvas);

  await setModel(opts.model || "w");
  return { setModel, setColor, setFlip, setSpin };
}
