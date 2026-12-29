/*
 * The air of each world: what the light does over a level, start to goal, and what hangs
 * in it. Nothing here is touched or stood on.
 *
 *   the journey    how far through the level you are, 0 at the spawn, 1 at the goal. Each
 *                  world's light moves with it: the meadow's night ends as you reach the
 *                  flower, the marsh's sunset goes down into dusk and its first stars, the
 *                  spore moon's aurora gathers, the volcano's storm comes on.
 *   rays           light from the moon or the sun, in broad faint shafts
 *   mist           low drifts over the ground, far side of everything you stand on
 *   the lantern    the mantis lights what is near it (draw.js strokes plants and ground
 *                  with this), brighter for a moment at a landing or a kill
 */
const { sin, cos, PI, max, min, abs, floor } = Math;
const ss = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const hash = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };

// how far through the level: eased, so a respawn does not snap the sky
export function journey(R, G) {
  const w = G.world, x0 = w.spawn.x, x1 = G.goalX ?? w.bounds.x1;
  const p = max(0, min(1, (R.cam.x - x0) / ((x1 - x0) || 1)));
  if (R.jWorld !== w) { R.jWorld = w; R.jp = p; }
  R.jp += (p - R.jp) * 0.03;
  return R.jp;
}

const AIR = {
  meadow: { mist: '120,255,220', mistA: 0.055, rays: '150,255,225', raysA: 0.036, lantern: '200,255,230' },
  marsh: { mist: '255,160,150', mistA: 0.07, rays: '255,190,120', raysA: 0.06, lantern: '255,240,200' },
  alien: { mist: '170,120,255', mistA: 0.06, lantern: '230,210,255' },
  prehistoric: { mist: '255,90,40', mistA: 0.05, lantern: '255,230,190' },
  harbour: { mist: '255,235,200', mistA: 0.035, rays: '255,225,160', raysA: 0.036, lantern: '255,250,225' },
  temple: { mist: '150,255,190', mistA: 0.06, rays: '255,230,150', raysA: 0.045, lantern: '255,244,200' },
  sakaar: { lantern: '255,230,255' },
};
const air = R => (R.own && R.own.air) || AIR[R.T.layers] || AIR[R.T.air] || {};

/* ---------------------------------------------------------------- the sky's own light */
// Over the sky, its body and its stars; under the far silhouettes.
export function drawAtmosSky(R, G, Wd, Ht) {
  const { ctx } = R, t = R.t, p = journey(R, G), kind = R.T.layers, A = air(R);
  if (kind === 'meadow') {
    const d = R.dawn = ss(0.4, 1, p);
    // the river of stars, thinning as the night ends
    if (!R.milky) { R.milky = []; for (let i = 0; i < 170; i++) { const u = hash(i), s = (hash(i + 400) - 0.5) * (0.5 + 0.5 * hash(i + 900)); R.milky.push({ u, s, m: hash(i + 77), p: hash(i + 33) * 6 }); } }
    const night = 1 - 0.9 * d;
    ctx.globalCompositeOperation = 'lighter';
    ctx.save(); ctx.translate(Wd * 0.4 - R.cam.x * R.z * 0.012, Ht * 0.2); ctx.rotate(-0.42);
    const band = ctx.createLinearGradient(0, -Ht * 0.16, 0, Ht * 0.16);
    band.addColorStop(0, 'rgba(60,160,170,0)'); band.addColorStop(0.5, `rgba(70,170,180,${0.07 * night})`); band.addColorStop(1, 'rgba(60,160,170,0)');
    ctx.fillStyle = band; ctx.fillRect(-Wd * 0.8, -Ht * 0.16, Wd * 1.9, Ht * 0.32);
    for (const s of R.milky) {
      ctx.fillStyle = `rgba(190,255,240,${night * (0.18 + 0.5 * s.m) * (0.75 + 0.25 * sin(t * 1.7 + s.p))})`;
      const r = (0.5 + s.m) * R.dpr; ctx.fillRect((s.u * 1.9 - 0.8) * Wd, s.s * Ht * 0.22, r, r);
    }
    ctx.restore();
    // a shooting star, now and then
    const n = floor(t / 6.5), u = (t / 6.5 - n) * 6.5;
    if (hash(n + 5) < 0.55 && u < 0.7 && night > 0.3) {
      const x = Wd * (0.15 + 0.7 * hash(n)), y = Ht * (0.05 + 0.25 * hash(n + 1)), k = u / 0.7, dir = hash(n + 2) < 0.5 ? -1 : 1;
      const hx = x + dir * k * Wd * 0.2, hy = y + k * Ht * 0.09, len = Wd * 0.07 * sin(PI * k);
      const g = ctx.createLinearGradient(hx, hy, hx - dir * len, hy - len * 0.45);
      g.addColorStop(0, `rgba(230,255,245,${0.85 * night})`); g.addColorStop(1, 'rgba(230,255,245,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 1.6 * R.dpr; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - dir * len, hy - len * 0.45); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    // first light: the far end of the meadow is the end of the night
    if (d > 0.01) {
      const hz = max(Ht * 0.5, min(Ht, Ht / 2 + (0 - R.cam.y) * R.z));
      const g = ctx.createLinearGradient(0, 0, 0, hz);
      g.addColorStop(0, `rgba(26,34,84,${0.42 * d})`); g.addColorStop(0.5, `rgba(96,58,112,${0.34 * d})`);
      g.addColorStop(0.74, `rgba(232,120,96,${0.36 * d})`); g.addColorStop(0.9, `rgba(255,186,110,${0.46 * d})`); g.addColorStop(1, `rgba(255,214,150,${0.5 * d})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, Wd, Ht);
      // where the sun will come up
      const sx = Wd * 0.8 - R.cam.x * R.z * 0.012, sy = hz + Ht * (0.04 - 0.08 * ss(0.7, 1, p));
      const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, Ht * 0.7);
      sg.addColorStop(0, `rgba(255,224,160,${0.5 * d})`); sg.addColorStop(0.3, `rgba(255,150,100,${0.2 * d})`); sg.addColorStop(1, 'rgba(255,120,90,0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = sg; ctx.fillRect(0, 0, Wd, Ht); ctx.globalCompositeOperation = 'source-over';
      if (d > 0.5) { R.bodyX = sx; R.bodyY = sy; }
    }
  } else if (kind === 'marsh') {
    // the sun going: the top of the sky turns to night and the first stars come out
    const d = R.dusk = ss(0.25, 1, p);
    const g = ctx.createLinearGradient(0, 0, 0, Ht * 0.85);
    g.addColorStop(0, `rgba(6,4,26,${0.75 * d})`); g.addColorStop(0.6, `rgba(30,10,52,${0.4 * d})`); g.addColorStop(1, 'rgba(40,10,50,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, Wd, Ht * 0.85);
    if (d > 0.05) for (const s of R.stars) {
      const x = ((s.x - R.cam.x * 0.03) % 4000 + 4000) % 4000 / 4000 * Wd, y = s.y / 900 * Ht * 0.5;
      ctx.fillStyle = `rgba(255,226,214,${d * (1 - y / (Ht * 0.5)) * (0.3 + 0.3 * sin(t * 1.3 + s.p))})`;
      ctx.fillRect(x, y, s.s * R.dpr, s.s * R.dpr);
    }
    // waders going home, far off, in a ragged line
    ctx.strokeStyle = 'rgba(20,6,24,0.7)'; ctx.lineWidth = 1.4 * R.dpr; ctx.beginPath();
    for (let f = 0; f < 2; f++) {
      const u = ((t * 0.008 + f * 0.47) % 1), fx = Wd * (1.15 - u * 1.4), fy = Ht * (0.2 + 0.14 * f) + sin(t * 0.2 + f) * Ht * 0.01;
      for (let k = 0; k < 9; k++) {
        const side = k % 2 ? 1 : -1, r = floor((k + 1) / 2), x = fx + r * Ht * 0.022, y = fy + side * r * Ht * 0.011, w = Ht * 0.008, fl = sin(t * 5 + k * 0.9 + f) * 0.7;
        ctx.moveTo(x - w, y - w * fl); ctx.lineTo(x, y); ctx.lineTo(x + w, y - w * fl);
      }
    }
    ctx.stroke();
  } else if (kind === 'alien') {
    // the aurora: curtains of light across the top of the sky, gathering as you go on
    const k0 = 0.45 + 0.55 * p;
    ctx.globalCompositeOperation = 'lighter';
    // (each a curtain: a bright lower hem that wanders, the light fading upward from it)
    for (const [y0, amp, h, col, sp, ph] of [[0.3, 0.04, 0.3, '90,255,200', 0.11, 0], [0.38, 0.05, 0.26, '255,110,230', 0.08, 2.1], [0.2, 0.03, 0.2, '120,170,255', 0.14, 4.4]]) {
      const hem = [], N = 22;
      for (let i = 0; i <= N; i++) { const x = i / N * Wd, q = x / Wd * 5 - R.cam.x * 0.0004; hem.push([x, Ht * (y0 + amp * (sin(q * 1.3 + t * sp + ph) + 0.6 * sin(q * 2.9 - t * sp * 1.7 + ph)))]); }
      const path = new Path2D(); path.moveTo(0, hem[0][1] - Ht * h);
      for (let i = 0; i <= N; i++) path.lineTo(hem[i][0], hem[i][1] - Ht * h);
      for (let i = N; i >= 0; i--) path.lineTo(hem[i][0], hem[i][1]);
      path.closePath();
      const g = ctx.createLinearGradient(0, Ht * (y0 - amp * 1.6 - h), 0, Ht * (y0 + amp * 1.6));
      g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(0.75, `rgba(${col},${0.07 * k0})`); g.addColorStop(1, `rgba(${col},${0.15 * k0})`);
      ctx.fillStyle = g; ctx.fill(path);
      // its folds: fine bright threads standing on the hem
      ctx.lineWidth = 1.3 * R.dpr; ctx.beginPath();
      for (let i = 0; i <= N * 2; i += 2) { const a = hem[min(N, i >> 1)], b = hem[min(N, (i + 1) >> 1)], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, fl = 0.5 + 0.5 * sin(i * 2.3 + t * 0.7 + ph); ctx.moveTo(x, y); ctx.lineTo(x - Ht * 0.003, y - Ht * h * (0.2 + 0.5 * fl)); }
      ctx.strokeStyle = `rgba(${col},${0.07 * k0})`; ctx.stroke();
      ctx.strokeStyle = `rgba(${col},${0.25 * k0})`; ctx.lineWidth = 1.6 * R.dpr; ctx.beginPath(); ctx.moveTo(hem[0][0], hem[0][1]); for (const [x, y] of hem) ctx.lineTo(x, y); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  } else if (kind === 'prehistoric') {
    // the storm in the plume: lightning, more of it the further you go
    const every = 5.5 - 3 * p, n = floor(t / every), u = t - n * every;
    if (hash(n + 11) < 0.5 + 0.4 * p && u < 0.42) {
      const par = 0.05, zz = R.z * (0.55 + par * 0.5), vx = Wd * 0.8 - R.cam.x * par * zz;
      const base = Ht * 0.9 - R.cam.y * par * zz * (R.T.layerVPar ?? 0.5), peak = base - Ht * 0.78;
      const fl = (u < 0.08 ? 1 : u < 0.16 ? 0.25 : u < 0.22 ? 0.8 : max(0, 1 - (u - 0.22) / 0.2)) ;
      let x = vx + Ht * (0.08 + 0.3 * hash(n)), y = peak - Ht * (0.3 + 0.1 * hash(n + 1));
      const bolt = new Path2D(); bolt.moveTo(x, y);
      for (let k = 1; k <= 7; k++) { x += (hash(n * 7 + k) - 0.55) * Ht * 0.06; y += Ht * 0.045; bolt.lineTo(x, y); if (k === 3) { bolt.lineTo(x + Ht * 0.05, y + Ht * 0.05); bolt.moveTo(x, y); } }
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(x, y - Ht * 0.15, 0, x, y - Ht * 0.15, Ht * 0.5);
      g.addColorStop(0, `rgba(255,190,150,${0.22 * fl})`); g.addColorStop(1, 'rgba(255,120,80,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, Wd, Ht);
      ctx.strokeStyle = `rgba(255,170,120,${0.35 * fl})`; ctx.lineWidth = 4 * R.dpr; ctx.stroke(bolt);
      ctx.strokeStyle = `rgba(255,244,220,${0.9 * fl})`; ctx.lineWidth = 1.3 * R.dpr; ctx.stroke(bolt);
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  // shafts of light from the moon or the sun
  if (A.rays && R.bodyX !== undefined && !R.lean) {
    const bx = R.bodyX, by = R.bodyY, len = max(Wd, Ht) * 0.9;
    const rays = new Path2D();
    for (let k = 0; k < 11; k++) {
      const a = k / 11 * PI * 2 + sin(t * 0.07 + k * 1.9) * 0.12 + t * 0.006, w = 0.035 + 0.05 * hash(k + 3) * (0.7 + 0.3 * sin(t * 0.3 + k));
      rays.moveTo(bx, by); rays.lineTo(bx + cos(a - w) * len, by + sin(a - w) * len); rays.lineTo(bx + cos(a + w) * len, by + sin(a + w) * len); rays.closePath();
    }
    const g = ctx.createRadialGradient(bx, by, 0, bx, by, len);
    const a = A.raysA * (kind === 'meadow' ? max(1 - (R.dawn || 0), (R.dawn || 0) * 1.4) : 1), col = kind === 'meadow' && R.dawn > 0.5 ? '255,200,140' : A.rays;
    // (from round the disc outward: never across its face)
    g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(0.09, `rgba(${col},0)`); g.addColorStop(0.14, `rgba(${col},${a})`); g.addColorStop(0.5, `rgba(${col},${a * 0.35})`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fill(rays); ctx.globalCompositeOperation = 'source-over';
  }
}

/* ---------------------------------------------------------------- mist */
// Low drifts over the ground line, behind the world: far ones slow and wide, near ones
// quicker. They stand on the ground, so a climb leaves them below.
export function drawMist(R, G, Wd, Ht) {
  const A = air(R);
  if (!A.mist || R.lean) return;   // (lean: a device that cannot keep its frame rate does without, main.js)
  const { ctx } = R, t = R.t;
  const gy = Ht / 2 + ((G.world.seaLevel ?? 20) - R.cam.y) * R.z;
  if (gy < -Ht * 0.2 || gy > Ht * 1.6) return;
  const dawn = R.T.layers === 'meadow' ? (R.dawn || 0) : 0;
  const col = dawn > 0.02 ? `${Math.round(120 + 135 * dawn)},${Math.round(255 - 70 * dawn)},${Math.round(220 - 60 * dawn)}` : A.mist;
  ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 4; k++) {
    const par = 0.25 + 0.15 * k, span = Wd * 1.9, rx = Wd * (0.26 + 0.2 * hash(k + 1)), ry = Ht * (0.05 + 0.035 * hash(k + 9));
    const x = (((hash(k) * span - R.cam.x * R.z * par + t * (6 + 5 * hash(k + 4)) * R.dpr) % span) + span) % span - Wd * 0.45;
    const y = gy - Ht * (0.02 + 0.05 * hash(k + 20)) + sin(t * 0.13 + k * 2) * Ht * 0.008;
    ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    const a = 1.5 * A.mistA * (0.7 + 0.5 * hash(k + 30)) * (1 + 0.6 * dawn);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.6, `rgba(${col},${a * 0.45})`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';
}

/* ---------------------------------------------------------------- the lantern */
// A stroke style that is bright near the mantis and nothing a little way off: whatever is
// stroked with it (in world space) is lit by the animal. null when it would light nothing.
export function lantern(R, G) {
  const m = G.mantis, A = air(R);
  if (!m || m.state === 'dead' || !A.lantern) return null;
  // steady and low; a landing, a kill or a catch flares it
  const flare = max(0, 1 - (m.landedT || 9) / 0.5) * min(1, (m.landImpact || 0) / 500 + 0.35), pop = max(0, 1 - (G.comboPop ?? 1) / 0.45);
  const k = 0.3 + 0.5 * flare + 0.55 * pop, r = 230 + 120 * max(flare, pop);
  const g = R.ctx.createRadialGradient(m.pos.x, m.pos.y, 0, m.pos.x, m.pos.y, r);
  g.addColorStop(0, `rgba(${A.lantern},${min(1, k)})`); g.addColorStop(0.45, `rgba(${A.lantern},${k * 0.35})`); g.addColorStop(1, `rgba(${A.lantern},0)`);
  return { style: g, x: m.pos.x, y: m.pos.y, r };
}

/* ---------------------------------------------------------------- the light on the world */
// Over the world, under the vignette: the colour of the hour on everything.
export function drawAtmosFront(R, G, Wd, Ht) {
  const { ctx } = R, kind = R.T.layers;
  if (kind === 'meadow' && R.dawn > 0.02) {
    const d = R.dawn, g = ctx.createLinearGradient(0, 0, Wd, Ht * 0.3);
    g.addColorStop(0, 'rgba(255,150,100,0)'); g.addColorStop(1, `rgba(255,170,110,${0.1 * d})`);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(0, 0, Wd, Ht); ctx.globalCompositeOperation = 'source-over';
  } else if (kind === 'marsh' && R.dusk > 0.02) {
    const g = ctx.createLinearGradient(0, 0, 0, Ht);
    g.addColorStop(0, `rgba(10,6,40,${0.22 * R.dusk})`); g.addColorStop(1, 'rgba(10,6,40,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, Wd, Ht);
  }
}
