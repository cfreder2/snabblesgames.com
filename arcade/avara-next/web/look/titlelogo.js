// The Avara Next logo on the title screen, in 3D (the letterforms are brand/logo/logo.js's: seven angular
// shapes, extruded and bevelled; no font). It draws on a canvas of its own laid over the menu's <h1 class="logo">,
// which stays in the page as the title's text (for screen readers, and as the fallback if this cannot start).
//
// AVARA is gunmetal and catches a glint (a TSL shader): a narrow band of light sweeps across it now and then on
// the diagonal, stronger where a face turns away from the eye (the bevels flash first), tinted a little by the neon.
// NEXT, the A's keystones and the line along the plate are neon: tubes set into the dark plate, a near-white core
// going to the full colour on their sides, with a soft halo round them (a blurred copy of each shape, added on top).
// The neon is the level's accent (shared.js, levelAccent: --level-accent on the page), so the logo picks out the map
// behind the menu; when the level changes it eases to the new colour.
// The letters drop into place one after another the first time the title shows (not with reduced motion); the
// plate NEXT sits in drops in with them, so it is never on screen empty. Before that, the loading screen's flat logo
// (index.html, #loading-logo) glides from the middle of the screen onto the spot, and each of its pieces goes as
// the 3D one lands on it.
//
// Only the title draws it: when the menu has no h1.logo on show (a match, the Esc menu, Settings) the loop
// stops; nothing runs and nothing is drawn. Its own renderer (WebGPU, or WebGL 2 where there is none, or with ?gl).
import * as THREE from "three/webgpu";
import { Fn, uniform, vec3, float, mix, positionWorld, normalView, normalWorld, texture, exp, max, pow, dot, abs } from "three/tsl";

import { GLYPHS, shapeOf, glyphShape, slanted } from "./logofont.js";

// A word: one group per letter (so each can drop in on its own), centred on x, sitting on y 0.
function word(text, { size, gap, depth, bevel, material, accent, halo, glows, slant = 0 }) {
  const g = new THREE.Group(), k = size / 10, letters = [];
  let x = 0;
  for (const ch of text) {
    const gl = slanted(GLYPHS[ch], slant), L = new THREE.Group();
    const opts = { depth: depth / k, bevelEnabled: true, bevelThickness: bevel / k, bevelSize: (bevel / k) * 0.8, bevelSegments: 1, curveSegments: 1 };
    const geo = new THREE.ExtrudeGeometry(glyphShape(gl), opts);
    geo.translate(-gl.w / 2, 0, -depth / k / 2);
    L.add(new THREE.Mesh(geo, material));
    const front = depth / k / 2 + bevel / k;
    if (halo && glows) L.add(haloOf([gl.outline], -gl.w / 2, front + 0.05, halo, 0.6, 0.5)); // tight and faint: a wide one rounds thin letters into a bubble
    if (gl.keystone && accent) {
      const kg = new THREE.ExtrudeGeometry(shapeOf(gl.keystone), { ...opts, depth: (depth / k) * 0.6 });
      kg.translate(-gl.w / 2, 0, (-depth / k) * 0.3);
      L.add(new THREE.Mesh(kg, accent));
      // the keystone's halo, at its own face, sunk in the A's notch: the A's legs hide what spills past them
      if (halo) L.add(haloOf([gl.keystone], -gl.w / 2, (depth / k) * 0.3 + bevel / k + 0.05, halo, 0.8));
    }
    L.position.x = x + gl.w / 2;
    letters.push(L);
    x += gl.w + gap / k;
  }
  const width = x - gap / k;
  for (const L of letters) { L.position.x = (L.position.x - width / 2) * k; L.scale.setScalar(k); L.userData.home = L.position.clone(); g.add(L); }
  g.userData.width = width * k;
  g.userData.letters = letters;
  return g;
}

// A small studio for the metal to reflect: dark walls and a few bright panels (as the brand renders).
function studio(renderer) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x0b0d12);
  const panel = (w, h, color, intensity, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); env.add(m);
  };
  panel(12, 3, 0xffffff, 6, [0, 9, 4]);
  panel(4, 8, 0xffd9b8, 3.2, [-9, 2, 3]);
  panel(3, 8, 0x5fd4ff, 1.8, [9, 1, -2]);
  panel(20, 2, 0xffffff, 1.2, [0, -6, 6]);
  panel(14, 6, 0xc9d4e6, 1.6, [2, 3, 10]);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(env, 0.02).texture;
  pm.dispose();
  return tex;
}

// ---- the shaders ----

// Neon: the tube's core is near white where it faces the eye and the full colour on its sides and bevels.
function neonCore(accent) {
  return Fn(() => {
    const facing = abs(dot(normalView, vec3(0, 0, 1)));
    const core = mix(vec3(accent), vec3(1, 1, 1), pow(facing, 4).mul(0.25));
    return core.mul(mix(float(0.95), float(1.3), facing));
  })();
}

// A halo: a plane in front of a neon part, carrying a blurred copy of its shapes (drawn once, on a 2D canvas), added
// on in the accent (a uniform). `polys` in the part's own units; x offset `dx`; at depth `z`; `m`: the margin the
// glow spreads to.
const PPU = 22; // the halo texture's pixels per unit
const HALO = 0.38; // how strong
function haloOf(polys, dx, z, accent, m = 2.6, strength = 1) {
  const xs = polys.flat().map((p) => p[0]), ys = polys.flat().map((p) => p[1]);
  const x0 = Math.min(...xs) - m, x1 = Math.max(...xs) + m, y0 = Math.min(...ys) - m, y1 = Math.max(...ys) + m;
  const c = document.createElement("canvas");
  c.width = Math.ceil((x1 - x0) * PPU); c.height = Math.ceil((y1 - y0) * PPU);
  const g = c.getContext("2d");
  const fill = (blur, alpha) => {
    g.filter = `blur(${blur * PPU}px)`; g.globalAlpha = alpha; g.fillStyle = "#fff";
    for (const poly of polys) {
      g.beginPath();
      poly.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"]((x - x0) * PPU, (y1 - y) * PPU));
      g.closePath(); g.fill();
    }
  };
  fill(m * 0.3, 0.6); fill(m * 0.1, 0.45); // soft, and close: both die out well inside the margin
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  mat.colorNode = vec3(accent);
  mat.opacityNode = texture(tex).r.mul(HALO * strength);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), mat);
  plane.position.set(dx + (x0 + x1) / 2, (y0 + y1) / 2, z);
  plane.renderOrder = 2;
  return plane;
}

// The glint on the gunmetal: a band of light on the diagonal that sweeps across every few seconds, brightest on
// faces turned from the eye (the bevels and edges), a little of the neon's colour in it; and the neon's light on
// faces turned down toward the plate.
function glint(sweep, accent) {
  return Fn(() => {
    const d = positionWorld.x.mul(0.8).add(positionWorld.y.mul(0.6));
    const band = exp(pow(d.sub(sweep), 2).mul(-0.045));   // a soft band ~7 units wide
    const edge = pow(float(1).sub(abs(dot(normalView, vec3(0, 0, 1)))), 1.6).mul(0.85).add(0.15);
    const spill = max(normalWorld.y.negate(), 0).mul(0.16);
    return mix(vec3(1.0, 0.93, 0.8), vec3(accent), 0.25).mul(band.mul(edge).mul(1.35)).add(vec3(accent).mul(spill));
  })();
}

// ---- the logo ----

function build() {
  const sweep = uniform(-60), accent = uniform(new THREE.Color(DEFAULT_ACCENT));
  const metal = new THREE.MeshPhysicalNodeMaterial({ color: 0xa3abb8, metalness: 1, roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.18, flatShading: true });
  metal.emissiveNode = glint(sweep, accent);
  const plate = new THREE.MeshPhysicalNodeMaterial({ color: 0x1d2026, metalness: 0.9, roughness: 0.45, flatShading: true });
  const neon = new THREE.MeshBasicNodeMaterial();
  neon.colorNode = neonCore(accent);
  const halo = accent;

  const logo = new THREE.Group();
  const avara = word("AVARA", { size: 10, gap: 0.9, depth: 3.2, bevel: 0.45, material: metal, accent: neon, halo });
  logo.add(avara);
  // NEXT sits in a slot cut into a dark plate under the right of the word. The plate, its line and NEXT are one
  // group (the plate drops in as a piece, and NEXT's letters drop into it, so they can never fall behind it).
  const next = word("NEXT", { size: 3.6, gap: 0.9, depth: 0.7, bevel: 0.06, material: neon, halo, glows: true, slant: 0.24 });
  const pw = next.userData.width + 2.4, right = avara.userData.width / 2;
  const plateG = new THREE.Group();
  plateG.position.set(right - pw / 2, -4.3, 0.2);
  plateG.userData.home = plateG.position.clone();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(pw, 5.2, 1.4), plate);
  next.position.set(0, -1.8, 0.7);
  const line = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.22, 0.3), neon);
  line.position.set(0, 2.7, 0.75);
  const lineHalo = haloOf([[[-pw / 2, 2.59], [pw / 2, 2.59], [pw / 2, 2.81], [-pw / 2, 2.81]]], 0, 0.95, halo, 0.6, 0.7);
  plateG.add(slab, next, line, lineHalo);
  logo.add(plateG);
  // left-aligned: the title sits at the left of its column, so the logo's left edge is the canvas's
  const box = new THREE.Box3().setFromObject(logo), mid = box.getCenter(new THREE.Vector3());
  logo.position.sub(mid);
  const holder = new THREE.Group();
  holder.add(logo);
  // the order they drop in: A V A R A, then the plate, and NEXT's letters into it right behind it (they ride on
  // the plate, so they come in from further out, and land just after it: it is not seen empty)
  // (`slot`: they sit half sunk in the plate, so their landing may not overshoot back more than a hair)
  const pieces = [];
  avara.userData.letters.forEach((Lt, i) => pieces.push({ obj: Lt, delay: 0.1 + i * 0.075 }));
  pieces.push({ obj: plateG, delay: 0.1 + 5 * 0.075 });
  next.userData.letters.forEach((Lt, i) => pieces.push({ obj: Lt, delay: 0.49 + i * 0.05, slot: true }));
  return { holder, logo, pieces, sweep, accent, size: box.getSize(new THREE.Vector3()) };
}

const DEFAULT_ACCENT = "#ffc23a"; // Fumarole's gold, as shared.js has it
// AVARA's front, where the loading screen's flat logo is laid (logo units)
const FRONT = 3.2 / 2 + 0.45;
const easeOutBack = (t) => { const c = 1.9; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };

export function mountTitleLogo(menuRoot) {
  const q = new URLSearchParams(location.search);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = document.createElement("canvas");
  canvas.id = "title-logo";
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);

  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, alpha: true, forceWebGL: q.has("gl") });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const L = build();
  scene.add(L.holder);
  const key = new THREE.DirectionalLight(0xffe2c4, 2.2); key.position.set(-6, 10, 12);
  const rim = new THREE.DirectionalLight(0x7fdcff, 1.6); rim.position.set(10, 4, -8);
  scene.add(key, rim);
  const camera = new THREE.PerspectiveCamera(26, 2, 1, 400);
  camera.position.set(0, 3, 112);
  camera.lookAt(0, 0, 0);

  let ready = false, running = false, failed = false, shownAt = -1, introDone = reduce, w0 = 0, h0 = 0, x0 = 0, y0 = 0, loaded = false;
  // the drop-in waits for the page (and the scene behind the menu) to have come up, so it is not played to a black screen
  // (with the loading screen, that is when it lifts: avara:ready, from index.html; its logo glides to the title meanwhile)
  const onLoad = (wait) => setTimeout(() => { loaded = true; }, wait);
  if (!window.avaraLoading || window.avaraLoading.isDone()) { if (document.readyState === "complete") onLoad(350); else addEventListener("load", () => onLoad(350), { once: true }); }
  else addEventListener("avara:ready", () => { handoff(); onLoad(550); }, { once: true });

  // The neon's colour: the level's accent, from the page (shared.js sets --level-accent and says so); eased to.
  const target = new THREE.Color();
  const readAccent = (c) => { try { target.setStyle(c || getComputedStyle(document.documentElement).getPropertyValue("--level-accent").trim() || DEFAULT_ACCENT); } catch { target.set(DEFAULT_ACCENT); } };
  readAccent(); L.accent.value.copy(target);
  addEventListener("avara:accent", (e) => readAccent(e.detail));
  const pointer = { x: 0, y: 0 };
  addEventListener("pointermove", (e) => { pointer.x = e.clientX / innerWidth - 0.5; pointer.y = e.clientY / innerHeight - 0.5; });
  const clock = new THREE.Timer();

  // Lay the canvas over the title's box (a margin round it for the letters' sway and the glow).
  const place = (h1) => {
    const r = h1.getBoundingClientRect();
    const w = Math.round(r.width * 1.16), h = Math.round(w / 2.05);
    x0 = Math.round(r.left - r.width * 0.06); y0 = Math.round(r.top + r.height / 2 - h / 2);
    canvas.style.left = `${x0}px`;
    canvas.style.top = `${y0}px`;
    if (w !== w0 || h !== h0) {
      w0 = w; h0 = h;
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const half = Math.max(L.size.y * 0.62, (L.size.x * 0.56) / camera.aspect);
      camera.fov = (2 * Math.atan(half / camera.position.length()) * 180) / Math.PI;
      camera.updateProjectionMatrix();
    }
  };

  const title = () => {
    if (getComputedStyle(menuRoot).display === "none") return null;
    const h1 = menuRoot.querySelector("h1.logo");
    return h1 && h1.offsetParent ? h1 : null;
  };

  // ---- the hand-off from the loading screen: its flat logo (index.html) glides from the middle of the screen onto
  // where the 3D one stands (warped to its perspective), then each piece of it goes as the 3D piece lands on it ----
  let ho = null;
  const vp = new THREE.Vector3();
  // the flat logo's corners on screen if it lay on AVARA's front: top left, top right, bottom right, bottom left
  const quad = (vb) => {
    if (!running) L.holder.rotation.set(0.06, -0.18, 0);
    L.holder.updateMatrixWorld(true); camera.updateMatrixWorld();
    return [[vb.x, vb.y], [vb.x + vb.width, vb.y], [vb.x + vb.width, vb.y + vb.height], [vb.x, vb.y + vb.height]].map(([x, y]) => {
      L.logo.localToWorld(vp.set(x, -y, FRONT)).project(camera);
      return [x0 + ((vp.x + 1) / 2) * w0, y0 + ((1 - vp.y) / 2) * h0];
    });
  };
  // the CSS transform that takes a w by h box onto the four points (a homography)
  const warp = (w, h, [[ax, ay], [bx, by], [cx, cy], [dx, dy]]) => {
    const dx1 = bx - cx, dx2 = dx - cx, dy1 = by - cy, dy2 = dy - cy, sx = ax - bx + cx - dx, sy = ay - by + cy - dy;
    const den = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / den, k = (dx1 * sy - sx * dy1) / den;
    const a = bx - ax + g * bx, b = dx - ax + k * dx, d = by - ay + g * by, e = dy - ay + k * dy;
    return `matrix3d(${a / w},${d / w},0,${g / w},${b / h},${e / h},0,${k / h},0,0,1,0,${ax},${ay},0,1)`;
  };
  function handoff() {
    const svg = document.getElementById("loading-logo"), h1 = title();
    if (!svg || reduce || failed || !h1) return; // it fades with the loading screen
    const r = svg.getBoundingClientRect();
    document.body.appendChild(svg);
    Object.assign(svg.style, { position: "fixed", left: "0", top: "0", width: `${r.width}px`, height: `${r.height}px`, zIndex: "101", transformOrigin: "0 0" });
    ho = { svg, w: r.width, h: r.height, vb: svg.viewBox.baseVal, t0: performance.now(), from: [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]] };
    requestAnimationFrame(glide);
  }
  function glide(now) {
    if (!ho) return;
    const h1 = title();
    if (!h1) { endHandoff(); return; }
    place(h1);
    const u = Math.min(1, (now - ho.t0) / 650), e = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
    const to = quad(ho.vb);
    ho.svg.style.transform = warp(ho.w, ho.h, ho.from.map(([x, y], i) => [x + (to[i][0] - x) * e, y + (to[i][1] - y) * e]));
    // above the loading screen while it fades, then under the 3D logo, whose letters come in over it
    if (u >= 1) ho.svg.style.zIndex = "20";
    requestAnimationFrame(glide);
  }
  function endHandoff() { if (ho) { ho.svg.remove(); ho = null; } }
  const landed = (i) => {
    if (!ho) return;
    const part = ho.svg.querySelector(`[data-piece="${i}"]`);
    if (part && !part.classList.contains("gone")) part.classList.add("gone");
    if (!ho.svg.querySelector("[data-piece]:not(.gone)")) { const svg = ho.svg; ho = null; setTimeout(() => svg.remove(), 200); }
  };

  function frame() {
    const h1 = title();
    if (!h1) { stop(); return; }
    place(h1);
    clock.update(); const t = clock.getElapsed();
    L.accent.value.lerp(target, reduce ? 1 : 1 - Math.exp(-clock.getDelta() / 0.15)); // ~0.6 s to a new level's colour
    if (shownAt < 0 && (loaded || introDone)) shownAt = t;
    const s = shownAt < 0 ? 0 : t - shownAt;
    // the letters (and the plate, among them) drop in, one after another
    if (!introDone) {
      for (const { obj, delay, slot } of L.pieces) {
        const a = Math.min(1, Math.max(0, (s - delay) / 0.55)), e = easeOutBack(a);
        obj.position.copy(obj.userData.home);
        // past home the ease overshoots back (up to 12%): NEXT's letters, half sunk in the plate, would vanish
        // into it, so theirs is cut to a small push (0.3 at most) that keeps them in the slot
        obj.position.z += e > 1 && slot ? (1 - e) * 2.5 : (1 - e) * 46;
        obj.position.y += (1 - e) * 6;
        obj.rotation.set((1 - e) * -0.9, (1 - e) * 0.5, 0);
        obj.visible = a > 0;
      }
      // the flat logo's piece goes once the 3D one has come down onto it (it reaches its place a third of the way in)
      L.pieces.forEach(({ delay }, i) => { if (s - delay > 0.55 * 0.34) landed(i); });
      if (s > 2.2) { introDone = true; for (const { obj } of L.pieces) { obj.position.copy(obj.userData.home); obj.rotation.set(0, 0, 0); obj.visible = true; } }
    }
    if (introDone && ho) L.pieces.forEach((_, i) => landed(i));
    // the glint: one pass every 5.5 s, from off the left to off the right
    const period = 5.5, u = ((s + 1.2) % period) / period;
    L.sweep.value = reduce ? -60 : -46 + u * 140;
    // a slow sway, and a little toward the pointer
    const sway = reduce ? 0 : Math.sin(t * 0.35) * 0.12;
    L.holder.rotation.y += (-0.18 + sway + pointer.x * 0.3 - L.holder.rotation.y) * 0.06;
    L.holder.rotation.x += (0.06 + pointer.y * 0.16 - L.holder.rotation.x) * 0.06;
    renderer.render(scene, camera);
  }

  function start() {
    if (running || !ready || !title()) return;
    running = true;
    canvas.style.display = "block";
    document.body.classList.add("logo3d");
    renderer.setAnimationLoop(frame);
  }
  function stop() {
    if (!running) return;
    running = false;
    renderer.setAnimationLoop(null);
    endHandoff();
    canvas.style.display = "none";
    document.body.classList.remove("logo3d");
  }

  // The menu re-renders its markup on every page and state: watch it, and start or stop with the title.
  new MutationObserver(() => (title() ? start() : stop())).observe(menuRoot, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"] });

  // Every material's pipeline is built before the first frame (all pieces are on show here), so the drop-in does not
  // stall on each piece's first frame.
  renderer.init().then(() => {
    scene.environment = studio(renderer);
    return renderer.compileAsync(scene, camera);
  }).then(() => {
    ready = true;
    start();
  }, (err) => {
    console.warn("title logo: no renderer, the title stays as text", err);
    failed = true;
    endHandoff();
    canvas.remove();
  });
  return { start, stop };
}

// Mounted on the menu once the page has it (menu.js imports this file).
const boot = () => { const m = document.getElementById("menu"); if (m) mountTitleLogo(m); };
if (document.readyState === "loading") addEventListener("DOMContentLoaded", boot, { once: true }); else boot();
