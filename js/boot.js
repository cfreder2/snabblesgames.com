// The cartridge drops into the console; when it seats, pixel lightning bursts across the page.
// Everything moves in whole "pixels" of the art so it stays crisp. Click the console to replay.
(function () {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;
  const rig = document.querySelector(".rig");
  if (!rig) return;
  const cart = rig.querySelector(".c-cart");
  const led = rig.querySelector(".c-led");
  const word = document.querySelector(".c-word");
  const zap = document.querySelector(".zap");

  // the hero already says the name: keep the header's logo out of the way until the hero scrolls off
  const hero = rig.closest(".hero");
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => root.classList.toggle("hero-on", e.isIntersecting), { rootMargin: "-72px 0px 0px 0px" }).observe(hero);
  } else {
    root.classList.remove("hero-on");
  }

  if (reduce) { root.classList.remove("boot"); return; }

  const COLORS = { core: "#f8f9fa", bolt: "#96f5fc", glow: "#02c8f0", halo: "#077096" };
  let busy = false;

  const px = () => parseFloat(getComputedStyle(rig.closest(".hero")).getPropertyValue("--px")) || 3;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise(requestAnimationFrame);

  async function tween(ms, step) {
    const t0 = performance.now();
    for (;;) {
      const t = Math.min(1, (performance.now() - t0) / ms);
      step(t);
      if (t >= 1) return;
      await frame();
    }
  }

  // ---- the drop ------------------------------------------------------------------
  async function drop() {
    const p = px();
    const top = rig.getBoundingClientRect().top;
    const from = Math.ceil((top + 64 * p + 40) / p); // start just above the top of the window, in art pixels
    led.style.opacity = 0;
    word.style.opacity = 0;
    // fall with gravity, snapped to whole art pixels
    await tween(520, (t) => {
      const y = -Math.round(from * (1 - t * t));
      cart.style.transform = `translateY(${y * p}px)`;
    });
    // seat: a small bounce and a shake
    const shake = [[-1, 0], [1, -2], [-1, 0], [1, -1], [0, 0]];
    for (const [dx, dy] of shake) {
      rig.style.transform = `translate(${dx * p}px, 0)`;
      cart.style.transform = `translateY(${dy * p}px)`;
      await wait(45);
    }
    rig.style.transform = "";
    cart.style.transform = "";
  }

  // ---- power on --------------------------------------------------------------------
  async function powerOn() {
    led.style.opacity = 1;
    // the name flickers on like an old screen
    const seq = [1, 0, 1, 0.3, 1, 0.6, 1];
    for (const o of seq) { word.style.opacity = o; await wait(55); }
  }

  // ---- lightning -------------------------------------------------------------------
  function boltPath(x, y, angle, length, rng) {
    const pts = [[x, y]];
    let a = angle, len = 0;
    while (len < length) {
      const seg = 3 + rng() * 6;
      a = angle + (rng() - 0.5) * 1.3;
      x += Math.cos(a) * seg; y += Math.sin(a) * seg; len += seg;
      pts.push([x, y]);
    }
    return pts;
  }

  function line(mask, w, h, x0, y0, x1, y1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      if (x0 >= 0 && y0 >= 0 && x0 < w && y0 < h) mask[y0 * w + x0] = 1;
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  function rngFrom(seed) {
    return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  }

  async function lightning() {
    const p = px();
    const cell = p * 2;                       // lightning pixels are a little chunkier than the art
    const W = Math.ceil(innerWidth / cell), H = Math.ceil(innerHeight / cell);
    zap.width = W; zap.height = H;
    zap.style.display = "block";
    const ctx = zap.getContext("2d");
    const r = cart.getBoundingClientRect();
    const ox = (r.left + r.width / 2) / cell, oy = (r.top + r.height * 0.45) / cell;
    const reach = Math.hypot(W, H);
    const colors = [COLORS.halo, COLORS.glow, COLORS.bolt, COLORS.core].map((c) => [
      parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]);

    // frames: [how far the bolts reach (0..1), how many bolts, alpha, flash]
    const frames = [
      [0.25, 10, 1, 0.35], [0.6, 10, 1, 0.2], [1, 11, 1, 0.1], [1, 9, 1, 0], [1, 7, 0.9, 0],
      [1, 9, 1, 0.08], [1, 6, 0.75, 0], [1, 5, 0.55, 0], [1, 3, 0.35, 0], [1, 2, 0.18, 0],
    ];
    const img = ctx.createImageData(W, H);
    const level = new Uint8Array(W * H);
    let seed = (Math.random() * 1e9) >>> 0;
    for (const [far, count, alpha, flash] of frames) {
      const rng = rngFrom(seed++);
      const core = new Uint8Array(W * H);
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.5;
        const pts = boltPath(ox, oy, ang, reach * far * (0.6 + rng() * 0.5), rng);
        for (let k = 1; k < pts.length; k++) {
          line(core, W, H, pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1]);
          if (rng() < 0.12) {                // a forked branch
            const b = boltPath(pts[k][0], pts[k][1], ang + (rng() < 0.5 ? -0.8 : 0.8), 10 + rng() * 30, rng);
            for (let j = 1; j < b.length; j++) line(core, W, H, b[j - 1][0], b[j - 1][1], b[j][0], b[j][1]);
          }
        }
      }
      // glow: core 3, next ring 2, then 1
      level.fill(0);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!core[y * W + x]) continue;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
          const d = Math.max(Math.abs(dx), Math.abs(dy));
          const v = d === 0 ? 3 : (dx === 0 || dy === 0) ? 2 : 1;
          if (v > level[Y * W + X]) level[Y * W + X] = v;
        }
      }
      const d = img.data;
      const fa = Math.round(flash * 255);
      for (let i = 0; i < W * H; i++) {
        const v = level[i], o = i * 4;
        if (v) {
          const c = colors[v];
          d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2];
          d[o + 3] = Math.round((v === 1 ? 0.55 : 1) * alpha * 255);
        } else if (fa) {
          d[o] = 150; d[o + 1] = 245; d[o + 2] = 252; d[o + 3] = fa;
        } else {
          d[o + 3] = 0;
        }
      }
      ctx.putImageData(img, 0, 0);
      await wait(65);
    }
    ctx.clearRect(0, 0, W, H);
    zap.style.display = "none";
  }

  async function play() {
    if (busy) return;
    busy = true;
    await drop();
    await Promise.all([powerOn(), lightning()]);
    busy = false;
  }

  async function replay() {
    if (busy) return;
    busy = true;
    const p = px();
    // pop the cartridge back out, then drop it in again
    led.style.opacity = 0;
    await tween(160, (t) => { cart.style.transform = `translateY(${-Math.round(t * 30) * p}px)`; });
    busy = false;
    play();
  }

  function start() {
    // take over from the CSS starting state
    cart.style.transform = "translateY(-200vh)";
    led.style.opacity = 0;
    word.style.opacity = 0;
    root.classList.remove("boot");
    setTimeout(play, 250);
  }

  rig.addEventListener("click", replay);
  if (document.readyState === "complete") start();
  else addEventListener("load", start);
})();
