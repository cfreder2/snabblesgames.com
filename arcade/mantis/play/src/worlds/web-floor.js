/*
 * The way into THE WEB (web.js): the forest's floor, in the last of the night. World x -8,000
 * to -380; the first log lies just past it. Nothing here is hunting you. It is a wood where
 * small things have been left on: toadstools, glow-worms, eyes.
 *
 *   1  the ring         -8,000 to -6,250: toadstools that throw you, each higher than the
 *                       last, and a pool to go over. LOW a plain jump; HIGH cap to cap
 *   2  the hollow log   -6,250 to -4,250: through it, under the glow-worms, or along its top;
 *                       where its top is broken in, a toadstool goes between the two
 *   3  the trapdoors    -4,250 to -2,560: lids of bark in the litter. Whoever lives under one
 *                       feels you stand there (the world's rule, at its smallest) and throws you
 *                       off her roof: up, and on, into the moths
 *   4  the gossamer     -2,560 to -380: her young are leaving home, each on a thread let out
 *                       on the wind. Ride one over the hill to the snag, or walk
 */
import { makeBlade, makeBroadleaf, makeStem, makeCap } from '../plants.js';
import { makeMover } from '../traps.js';
import { glow, poly } from '../draw.js';
const { sin, cos, abs, max, min, floor, PI } = Math;
const hash = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };
const ss = u => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
const line = (p, x0, y0, x1, y1) => { p.moveTo(x0, y0); p.lineTo(x1, y1); };
const SILK = '#cfe4ff', TEAL = '#58e0d8', VIO = '#b48aff', BARK = '#8a6a52', BARKC = '#ffe6cc';
const HUES = [TEAL, VIO, '#ff9ad0', '#8affb0'];

export const FLOOR0 = -8000, POOL = [-7060, -6740, 10];
const smooth = K => { const o = []; for (let i = 0; i < K.length - 1; i++) { const [ax, ay] = K[i], [bx, by] = K[i + 1], n = max(1, Math.round((bx - ax) / 70)); for (let k = 0; k < n; k++) o.push([ax + (bx - ax) * k / n, ay + (by - ay) * ss(k / n)]); } o.push(K[K.length - 1]); return o; };
export const FLOORA = [...smooth([[-9100, -60], [-8450, -150], [-8000, 0], [-7560, -16], [-7110, -14]]), [POOL[0], 14]];
export const FLOORB = [[POOL[1], 14], ...smooth([[-6690, -14], [-6200, 0], [-4400, 0], [-3960, 60], [-3240, 60], [-2560, -50], [-1980, -290], [-1300, -330], [-820, -130], [-380, 0]])];
const at = (P, x) => { for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const [ax, ay] = P[i - 1], [bx, by] = P[i]; return ay + (by - ay) * max(0, x - ax) / (bx - ax); } return P[P.length - 1][1]; };
export const floorY = x => x < POOL[0] ? at(FLOORA, x) : x > POOL[1] ? at(FLOORB, x) : POOL[2];
const LOG = { x0: -5920, x1: -4480, top: -330, gap: [-5270, -5060] };
const SHELF = [[-5640, -150], [-4790, -160]], LIDS = [-3880, -3560, -3200], LW = 52;
const SNAG = { x: -560, y: -400 }, G = { x0: -2440, y0: -120, x1: -800, y1: -650, P: 11, n: 4 };

export function buildFloor(earth) {
  const D = (pts, o) => earth(pts, Object.assign({ cloud: true, paved: true, low: true, under: 14 }, o));
  D([[LOG.x0 + 20, LOG.top + 10], [LOG.x0 + 60, LOG.top], [-5500, LOG.top - 10], [LOG.gap[0], LOG.top + 4]]); D([[LOG.gap[1], LOG.top + 6], [-4760, LOG.top - 4], [LOG.x1 - 20, LOG.top + 14]]);
  for (const [x, y] of SHELF) D([[x - 58, y + 3], [x, y - 4], [x + 58, y + 3]]);
  D([[SNAG.x - 86, SNAG.y + 6], [SNAG.x - 60, SNAG.y], [SNAG.x + 60, SNAG.y - 6], [SNAG.x + 86, SNAG.y + 2]]);
  return {
    checkpoints: [[-7800, -8], [-6240, 0], [-4300, 8], [-2600, -40]],
    hints: [
      { x: -7560, y: -330, title: 'THE FOREST FLOOR', line: 'a toadstool throws you: higher, if you hold {jump}' },
      { x: -4080, y: -270, title: 'SOMEONE IS HOME', line: 'a lid in the litter · stand on it, and she feels you' },
      { x: -2560, y: -400, title: 'GOSSAMER', line: 'her young are leaving, a thread each · ride one' },
    ],
    secrets: [{ id: 'case', x: SNAG.x, y: SNAG.y - 40, r: 66, title: 'AN EGG CASE', line: 'empty, and an old one · two hundred went out from here into the wood' }],
    lids: LIDS.map((x, i) => ({ x, y: floorY(x), i, a: 0, t: 9, st: 'shut', stood: 0 })), riders: [], owl: { look: 0, blink: 0 },
    hang(b) {
      const { add, scenery, calm } = b;
      for (const [x, st, w, bo] of [[-7690, 70, 140, 1000], [-7450, 130, 160, 1080], [-7190, 200, 190, 1150], [-6600, 90, 150, 1060], [-6090, 110, 170, 1320], [-5165, 64, 150, 1230]]) add(makeCap(x, floorY(x), { stalk: st, w, bounce: bo, seed: x & 15 })).chains[0].decor = true;   // (the stalk is not a thing to land on: only the cap)
      scenery(makeBlade(-7900, floorY(-7900), { height: 460, seed: 61, lean: 0.1 })); scenery(makeBroadleaf(-7320, floorY(-7320), { stalk: 120, len: 230, dir: -1, seed: 62 })); scenery(makeBlade(-6420, floorY(-6420), { height: 520, seed: 63, lean: -0.08 }));
      add(makeStem(-4060, floorY(-4060), { height: 520, seed: 64, branches: [{ at: 0.45, ang: 1.0, len: 130 }, { at: 0.8, ang: -1.0, len: 110 }] }));
      scenery(makeBroadleaf(-3380, floorY(-3380), { stalk: 130, len: 240, dir: 1, seed: 65 })); add(makeBlade(-2880, floorY(-2880), { height: 420, seed: 66, lean: 0.12 })); scenery(makeBlade(-1660, floorY(-1660), { height: 380, seed: 67, lean: 0.1 })); scenery(makeBroadleaf(-1120, floorY(-1120), { stalk: 90, len: 210, dir: 1, seed: 68 }));
      for (const [x, y] of [[-7060, -470], [-6900, -500], [-6740, -470], [-6580, -400], [-3700, -470], [-3530, -520], [-3360, -540], [-3190, -520], [-3010, -470], [-2700, -560], [-1700, -800]]) calm('moth', x, y);
      for (const [x, y] of [[-5480, -120], [-4930, -110], [-4640, -130], [-1500, -520], [-960, -520]]) calm('gnat', x, y);
      // the gossamer: each goes over the hill on the wind and is let go of at the far side
      for (let i = 0; i < G.n; i++) {
        const r = { i, u: 0, x: G.x0, y: G.y0 }; const go = t => { const u = ((t / G.P + i / G.n) % 1 + 1) % 1; r.u = u; r.x = G.x0 + (G.x1 - G.x0) * u; r.y = G.y0 + (G.y1 - G.y0) * ss(min(1, u * 1.25)) + 12 * sin(t * 1.6 + i * 2); return r; };
        r.pl = add(makeMover(44, t => { go(t); return { x: r.x, y: r.y, a: 0.05 * sin(t * 1.3 + i) }; }, { r: 4, n: 3, kind: 'gossamer' })); r.pl.noDraw = true; this.riders.push(r);
      }
    },
    update(dt, t, m, fx) {
      const alive = m.state !== 'dead', onG = () => alive && m.state === 'ground' && !!m.surf;
      for (const L of this.lids) {
        const on = onG() && m.surf.ch.kind === 'ground' && abs(m.pos.x - L.x) < LW && abs(m.pos.y - L.y) < 60; L.t += dt;
        if (L.st === 'shut') { L.stood = on ? L.stood + dt : 0; L.a = L.stood > 0.12 ? 0.05 * abs(sin(L.stood * 40)) : 0; if (L.stood > 0.34) { L.st = 'open'; L.t = 0; m.leaveSurface(); m.leftT = 0.15; m.vel.x = 330; m.vel.y = -1330; if (fx) { fx.sfx('rebound', 760); fx.sfx('knock'); fx.shake(4); fx.burst(L.x, L.y - 8, 18, ['#c8a078', '#58e0d8', '#e8dcc8'], 320); } } }
        else if (L.st === 'open') { L.a = 1.9 * ss(L.t / 0.1); if (L.t > 1.7) { L.st = 'shutting'; L.t = 0; } } else { L.a = 1.9 * (1 - ss(L.t / 0.35)); if (L.t > 0.5) { L.st = 'shut'; L.stood = 0; if (fx && abs(m.pos.x - L.x) < 700) fx.sfx('knock'); } }
      }
      // the thread lets go at the far side: whoever is on it goes on, down, on the wind
      for (const r of this.riders) if (r.u > 0.965 && onG() && m.surf.ch.plant === r.pl) { m.leaveSurface(); m.leftT = 0.2; m.vel.x = 260; m.vel.y = -520; if (fx) fx.sfx('release', 500); }
      this.owl.look += (max(-1, min(1, (m.pos.x + 1500) / 500)) - this.owl.look) * min(1, dt * 2.5);
    },
  };
}

/* ================================================================ drawn */
const inV = (v, a, b) => b > v.x0 && a < v.x1;
const lamp = (ctx, x, y, r, c, a) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c + Math.round(a * 255).toString(16).padStart(2, '0')); g.addColorStop(1, c + '00'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
// a toadstool with its light on: gills lit from inside
function toad(ctx, x, y, h, w, c, t, dim = 1) {
  const s = 3 * sin(t * 0.8 + x), top = y - h, st = new Path2D(), cp = new Path2D(), gl = new Path2D(); st.moveTo(x - w * 0.09, y); st.quadraticCurveTo(x - w * 0.05, y - h * 0.5, x + s - w * 0.07, top + 4); st.lineTo(x + s + w * 0.07, top + 4); st.quadraticCurveTo(x + w * 0.05, y - h * 0.5, x + w * 0.1, y); st.closePath();
  cp.moveTo(x + s - w / 2, top + 6); cp.quadraticCurveTo(x + s - w * 0.36, top - w * 0.44, x + s, top - w * 0.46); cp.quadraticCurveTo(x + s + w * 0.36, top - w * 0.44, x + s + w / 2, top + 6); cp.quadraticCurveTo(x + s, top + w * 0.12, x + s - w / 2, top + 6); for (let k = -4; k <= 4; k++) line(gl, x + s + k * w * 0.1, top + 7 + (4 - abs(k)) * w * 0.008, x + s + k * 0.018 * w, top + w * 0.12);
  const f = (0.75 + 0.25 * sin(t * 1.1 + x * 0.3)) * dim; ctx.globalCompositeOperation = 'lighter'; lamp(ctx, x + s, top + w * 0.1, w * 1.5, c, 0.26 * f); ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#16202c'; ctx.fill(st); ctx.fillStyle = '#121a2a'; ctx.fill(cp); glow(ctx, st, c, '#ffffff', 0.8, 0.5 * f); ctx.strokeStyle = c; ctx.globalAlpha = 0.6 * f; ctx.lineWidth = 1; ctx.stroke(gl); ctx.globalAlpha = 1; glow(ctx, cp, c, '#ffffff', 1.1, 0.85 * f);
  ctx.fillStyle = c; ctx.globalAlpha = 0.4 * f; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.ellipse(x + s + (k - 1.5) * w * 0.19, top - w * (0.2 + 0.1 * (k & 1)), w * 0.045, w * 0.028, 0, 0, PI * 2); ctx.fill(); } ctx.globalAlpha = 1;
}
function fern(ctx, x, y, h, d, t) {
  const p = new Path2D(), tx = x + d * h * 0.7 + 5 * sin(t * 0.9 + x), ty = y - h; p.moveTo(x, y); p.quadraticCurveTo(x + d * h * 0.1, y - h * 0.8, tx, ty);
  for (let k = 2; k < 13; k++) { const u = k / 13, X = (1 - u) * (1 - u) * x + 2 * u * (1 - u) * (x + d * h * 0.1) + u * u * tx, Y = (1 - u) * (1 - u) * y + 2 * u * (1 - u) * (y - h * 0.8) + u * u * ty, l = h * 0.34 * sin(PI * min(1, u * 0.9 + 0.12)); p.moveTo(X, Y); p.quadraticCurveTo(X + d * l * 0.2, Y - l * 0.6, X + d * l * 0.8, Y - l * 0.35); p.moveTo(X, Y); p.quadraticCurveTo(X + l * 0.3 * d, Y + l * 0.3, X + d * l * 0.5, Y + l * 0.75); }
  ctx.strokeStyle = 'rgba(80,190,150,0.55)'; ctx.lineWidth = 1.5; ctx.stroke(p);
}
function owl(ctx, x, y, o, t) {
  const hole = new Path2D(); hole.ellipse(x, y, 60, 82, 0, 0, PI * 2); ctx.fillStyle = '#02050a'; ctx.fill(hole); glow(ctx, hole, '#4f7f96', '#cfe8f4', 1.3, 0.7); ctx.save(); ctx.clip(hole);
  const b = poly([[x - 44, y + 90], [x - 42, y - 6], [x - 34, y - 46], [x - 14, y - 32], [x + 14, y - 32], [x + 34, y - 46], [x + 42, y - 6], [x + 44, y + 90]]); ctx.fillStyle = '#121a26'; ctx.fill(b); glow(ctx, b, '#8aa6c0', '#eef6ff', 1, 0.7); const f = new Path2D(); for (let r = 0; r < 4; r++) for (let k = -2; k <= 2; k++) { const X = x + k * 15 + (r & 1) * 7, Y = y + 24 + r * 15; f.moveTo(X - 6, Y); f.quadraticCurveTo(X, Y + 9, X + 6, Y); } ctx.strokeStyle = 'rgba(170,200,225,0.4)'; ctx.lineWidth = 1.1; ctx.stroke(f);
  const shut = (t % 5.2) < 0.18; for (const s of [-1, 1]) { const X = x + s * 17 + o.look * 6, Y = y - 10; if (shut) { ctx.strokeStyle = '#ffc860'; ctx.beginPath(); ctx.moveTo(X - 11, Y); ctx.lineTo(X + 11, Y); ctx.stroke(); continue; } ctx.globalCompositeOperation = 'lighter'; lamp(ctx, X, Y, 46, '#ffb040', 0.4); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#ffc860'; ctx.beginPath(); ctx.arc(X, Y, 12, 0, PI * 2); ctx.fill(); ctx.fillStyle = '#0a0806'; ctx.beginPath(); ctx.arc(X + o.look * 4, Y + 2, 6, 0, PI * 2); ctx.fill(); }
  const bk = poly([[x - 5 + o.look * 8, y + 2], [x + 5 + o.look * 8, y + 2], [x + o.look * 9, y + 16]]); ctx.fillStyle = '#c8a070'; ctx.fill(bk); ctx.restore();
}
function snail(ctx, x, y, t) {
  const b = new Path2D(), s = new Path2D(), e = new Path2D(); b.moveTo(x - 58, y); b.quadraticCurveTo(x - 20, y - 16, x + 20, y - 14); b.quadraticCurveTo(x + 44, y - 18, x + 46, y - 38); b.quadraticCurveTo(x + 62, y - 36, x + 62, y - 12); b.quadraticCurveTo(x + 60, y, x + 48, y); b.closePath(); s.arc(x - 4, y - 36, 31, 0, PI * 2); const sp = new Path2D(); for (let k = 0; k <= 40; k++) { const a = k * 0.36, r = 29 - k * 0.68; sp[k ? 'lineTo' : 'moveTo'](x - 4 + cos(a) * r, y - 36 + sin(a) * r); }
  line(e, x + 50, y - 34, x + 58, y - 60 + 3 * sin(t * 1.3)); line(e, x + 56, y - 32, x + 72, y - 54 + 3 * sin(t * 1.1 + 1)); ctx.fillStyle = '#1a2430'; ctx.fill(b); ctx.fillStyle = '#2a1c30'; ctx.fill(s); glow(ctx, b, '#8ac8c0', '#fff', 0.9, 0.7); glow(ctx, s, VIO, '#fff', 1.1, 0.9); ctx.strokeStyle = 'rgba(200,170,255,0.7)'; ctx.lineWidth = 1.4; ctx.stroke(sp); glow(ctx, e, '#8ac8c0', '#fff', 1.2, 0.8);
}
export function drawFloorBack(R, v, F) {
  if (v.x0 > -200) return;
  const { ctx } = R, t = R.t;
  // ---- the great trunks behind; one has someone in it. The moon, let down between them in shafts
  for (const [cx, w] of [[-7930, 260], [-7290, 200], [-6330, 330], [-4270, 280], [-2960, 220], [-1500, 380], [-860, 180]]) {
    if (!inV(v, cx - w, cx + w)) continue; const b0 = floorY(cx) + 60, x0 = cx - w / 2, x1 = cx + w / 2, top = v.y0 - 20, b = new Path2D(), k = new Path2D();
    b.moveTo(x0, top); b.lineTo(x0, b0 - 320); b.quadraticCurveTo(x0 - 6, b0 - 110, x0 - 90, b0); b.lineTo(x1 + 90, b0); b.quadraticCurveTo(x1 + 6, b0 - 110, x1, b0 - 320); b.lineTo(x1, top); const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, '#0e1a24'); g.addColorStop(0.35, '#08101a'); g.addColorStop(1, '#050a10'); ctx.fillStyle = g; ctx.fill(b);
    for (let i = 1; i < 7; i++) { const X = x0 + w * i / 7; for (let y = floor(top / 190) * 190; y < b0 - 40; y += 190) { const o = hash(i * 13 + y * 0.01 + cx) * 130; k.moveTo(X, y + o); k.quadraticCurveTo(X + 10 * sin(i * 3 + y), y + o + 60, X + 4 * sin(y), y + o + 120); } } ctx.strokeStyle = 'rgba(120,170,195,0.17)'; ctx.lineWidth = 1.5; ctx.stroke(k); glow(ctx, b, '#4f7f96', '#cfe8f4', 1.2, 0.5);
    // brackets of fungus up its side, lit
    for (let i = 0; i < 3; i++) { const y = b0 - 330 - i * 74, X = i & 1 ? x1 : x0, d = i & 1 ? 1 : -1, s = new Path2D(); s.moveTo(X, y - 10); s.quadraticCurveTo(X + d * 52, y - 14, X + d * 58, y + 4); s.quadraticCurveTo(X + d * 30, y + 16, X, y + 14); s.closePath(); ctx.fillStyle = '#142030'; ctx.fill(s); const c = HUES[(i + (cx & 3)) & 3]; ctx.globalCompositeOperation = 'lighter'; lamp(ctx, X + d * 28, y + 14, 80, c, 0.17); ctx.globalCompositeOperation = 'source-over'; glow(ctx, s, c, '#fff', 1, 0.75); }
  }
  if (inV(v, -1600, -1400)) owl(ctx, -1500, -800, F.owl, t);
  ctx.globalCompositeOperation = 'lighter'; for (const [x, w] of [[-7560, 150], [-6700, 210], [-5160, 130], [-3560, 240], [-2250, 180], [-1150, 130]]) if (inV(v, x - 500, x + 300)) { const b = floorY(x) + 6, g = ctx.createLinearGradient(0, b - 900, 0, b); g.addColorStop(0, 'rgba(170,205,255,0.13)'); g.addColorStop(1, 'rgba(170,205,255,0.03)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x + 330, b - 900); ctx.lineTo(x + 330 + w * 0.7, b - 900); ctx.lineTo(x + w / 2, b); ctx.lineTo(x - w / 2, b); ctx.fill(); } ctx.globalCompositeOperation = 'source-over';
  // ---- the hollow log's inside: its far wall, rings of light at the ends, the worms' threads
  if (inV(v, LOG.x0 - 60, LOG.x1 + 60)) {
    const { x0, x1, top, gap } = LOG, w = poly([[x0, 8], [x0 + 24, top + 60], [x0 + 60, top], [gap[0], top + 4], [gap[0] + 22, top + 46], [gap[0] + 62, top + 26], [gap[1] - 58, top + 54], [gap[1] - 20, top + 30], [gap[1], top + 6], [x1 - 40, top + 10], [x1 - 14, top + 80], [x1, 8]]);
    const g = ctx.createLinearGradient(0, top, 0, 0); g.addColorStop(0, '#0c0a10'); g.addColorStop(1, '#1c130f'); ctx.fillStyle = g; ctx.fill(w); ctx.save(); ctx.clip(w); const gr = new Path2D(); for (let r = 0; r < 9; r++) { const y = top + 34 + r * 36; gr.moveTo(x0, y); for (let x = x0; x < x1; x += 90) gr.quadraticCurveTo(x + 45, y + 12 * sin(x * 0.01 + r * 2), x + 90, y + 3 * sin(x + r)); } ctx.strokeStyle = 'rgba(200,150,110,0.15)'; ctx.lineWidth = 1.6; ctx.stroke(gr); ctx.globalCompositeOperation = 'lighter';
    for (const [x, c] of [[x0, '#7ab0e0'], [x1, '#7ab0e0'], [(gap[0] + gap[1]) / 2, '#a8c8ff']]) lamp(ctx, x, -140, 330, c, 0.22); const th = new Path2D(); for (let i = 0; i < 46; i++) { const x = x0 + 90 + i * 29; if (x > gap[0] - 10 && x < gap[1] + 10) continue; const L = 34 + 90 * hash(i + 2), s = 3 * sin(t * 1.2 + i); th.moveTo(x, top + 8); th.quadraticCurveTo(x, top + L * 0.6, x + s, top + L); const f = 0.5 + 0.5 * sin(t * 1.6 + i * 2.1); lamp(ctx, x + s, top + L, 26, TEAL, 0.5 * f + 0.15); ctx.fillStyle = '#d8fffa'; ctx.beginPath(); ctx.arc(x + s, top + L, 2.4, 0, PI * 2); ctx.fill(); for (let k = 1; k < 4; k++) { ctx.globalAlpha = 0.6; ctx.fillRect(x - 1, top + L * k / 4, 2, 2); ctx.globalAlpha = 1; } } ctx.strokeStyle = 'rgba(140,220,230,0.4)'; ctx.lineWidth = 1; ctx.stroke(th); ctx.restore(); glow(ctx, w, BARK, BARKC, 1.2, 0.55);
    for (const [x, y] of SHELF) { const s = new Path2D(); s.moveTo(x - 60, y + 3); s.lineTo(x, y - 4); s.lineTo(x + 60, y + 3); s.quadraticCurveTo(x + 30, y + 30, x, y + 30); s.quadraticCurveTo(x - 30, y + 30, x - 60, y + 3); ctx.globalCompositeOperation = 'lighter'; lamp(ctx, x, y + 24, 110, VIO, 0.24); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#221830'; ctx.fill(s); glow(ctx, s, VIO, '#fff', 1.2, 0.8); }
  }
  // ---- what grows along the floor, lit and unlit
  for (let i = 0, x = -8300; x < -420; i++, x += 74 + 90 * hash(i)) { if (!inV(v, x - 140, x + 140) || (x > POOL[0] - 40 && x < POOL[1] + 40) || LIDS.some(l => abs(l - x) < 80)) continue; const y = floorY(x) + 3, q = hash(i + 7), inLog = x > LOG.x0 - 30 && x < LOG.x1 + 30; if (q < 0.4) { const h = 16 + 44 * hash(i + 3); toad(ctx, x, y, h, h * 0.95 + 12, HUES[i & 3], t, inLog ? 0.7 : 0.9); if (q < 0.2) toad(ctx, x + h * 0.6 + 8, y, h * 0.5, h * 0.55 + 8, HUES[i & 3], t, 0.8); } else if (!inLog && q < 0.78) fern(ctx, x, y, 80 + 90 * hash(i + 4), q < 0.6 ? 1 : -1, t); }
  if (inV(v, POOL[0], POOL[1])) { ctx.fillStyle = '#070d10'; ctx.fillRect(POOL[0] - 4, 12, POOL[1] - POOL[0] + 8, 760); }   // (the pool's bed)
  // the snag: a trunk snapped off long ago, and what is on it
  if (inV(v, SNAG.x - 160, SNAG.x + 160)) { const { x, y } = SNAG, b0 = floorY(x) + 20, p = poly([[x - 86, y + 6], [x - 60, y], [x + 60, y - 6], [x + 86, y + 2], [x + 70, y + 120], [x + 76, b0 - 60], [x + 120, b0], [x - 118, b0], [x - 74, b0 - 70], [x - 68, y + 130]]), k = new Path2D(); ctx.fillStyle = '#0e1720'; ctx.fill(p); for (let i = -2; i <= 2; i++) { k.moveTo(x + i * 26, y + 16); k.quadraticCurveTo(x + i * 26 + 12, y + 170, x + i * 27, b0 - 30); } ctx.strokeStyle = 'rgba(150,190,205,0.22)'; ctx.lineWidth = 1.6; ctx.stroke(k); glow(ctx, p, '#6f9fb0', '#dff4ff', 1.2, 0.7); const sp = poly([[x + 52, y - 4], [x + 62, y - 74], [x + 74, y - 30], [x + 86, y + 2]]); ctx.fillStyle = '#0e1720'; ctx.fill(sp); glow(ctx, sp, '#6f9fb0', '#dff4ff', 1.1, 0.7);
    const c = new Path2D(), l = new Path2D(); c.moveTo(x - 26, y - 4); c.quadraticCurveTo(x - 34, y - 44, x, y - 50); c.quadraticCurveTo(x + 34, y - 44, x + 26, y - 6); c.closePath(); for (let i = 0; i < 6; i++) { l.moveTo(x - 28 + i, y - 10 - i * 7); l.quadraticCurveTo(x, y - 16 - i * 7.4, x + 28 - i, y - 11 - i * 7); } ctx.globalCompositeOperation = 'lighter'; lamp(ctx, x, y - 28, 110, '#8affc0', 0.22 + 0.06 * sin(t * 1.4)); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#3a3220'; ctx.fill(c); ctx.strokeStyle = 'rgba(230,210,150,0.6)'; ctx.lineWidth = 1.4; ctx.stroke(l); glow(ctx, c, '#d8c890', '#fff', 1.2, 0.9); }
  { const x = -4400 + 210 * sin(t * 0.045); if (inV(v, x - 100, x + 100)) snail(ctx, x, floorY(x), t); }
}
export function drawFloorMid(R, v, F) {
  if (v.x0 > -200) return;
  const { ctx } = R, t = R.t;
  if (inV(v, LOG.x0 - 60, LOG.x1 + 60)) {   // the log's top, a hand thick, mossed; its near rim along the floor
    const { x0, x1, top, gap } = LOG; for (const pts of [[[x0 + 20, top + 10], [x0 + 60, top], [-5500, top - 10], [gap[0], top + 4]], [[gap[1], top + 6], [-4760, top - 4], [x1 - 20, top + 14]]]) { const n = pts.length, p = poly([...pts, [pts[n - 1][0] - 8, pts[n - 1][1] + 26], [pts[0][0] + 6, pts[0][1] + 28]]), m = new Path2D(), e = new Path2D(); ctx.fillStyle = '#20160f'; ctx.fill(p); glow(ctx, p, BARK, BARKC, 1, 0.6); for (let x = pts[0][0] + 8; x < pts[n - 1][0] - 6; x += 9) { const y = top - 2 + 4 * sin(x * 0.01); line(m, x, y + 2, x + 3 * sin(x + t), y - 6 - 6 * hash(x)); } ctx.strokeStyle = 'rgba(88,220,150,0.6)'; ctx.lineWidth = 1.4; ctx.stroke(m); pts.forEach(([x, y], i) => i ? e.lineTo(x, y) : e.moveTo(x, y)); glow(ctx, e, '#6affb0', '#f0fff6', 2.2, 1); }
    for (const x of [x0 + 12, x1 - 12]) for (const [r, a] of [[1, 0.9], [0.8, 0.4], [0.6, 0.3]]) { const q = new Path2D(); q.ellipse(x, top / 2 + 6, 34 * r, (-top / 2 + 4) * r, 0, 0, PI * 2); if (r === 1) { ctx.globalAlpha = 0.3; ctx.fillStyle = '#1c130f'; ctx.fill(q); ctx.globalAlpha = 1; } glow(ctx, q, BARK, BARKC, r === 1 ? 1.6 : 0.8, a * 0.8); }
    const dk = new Path2D(); for (const [x, y] of SHELF) { dk.moveTo(x - 58, y + 3); dk.lineTo(x, y - 4); dk.lineTo(x + 58, y + 3); } glow(ctx, dk, VIO, '#fff', 2.2, 1);
  }
  if (inV(v, SNAG.x - 100, SNAG.x + 100)) { const { x, y } = SNAG, d = new Path2D(); d.moveTo(x - 86, y + 6); d.lineTo(x - 60, y); d.lineTo(x + 60, y - 6); d.lineTo(x + 86, y + 2); glow(ctx, d, '#6affb0', '#f0fff6', 2.2, 1); }
  // ---- the lids: bark, hinged with silk; under it, when it is up, eight small lights
  for (const L of F.lids) if (inV(v, L.x - 120, L.x + 120)) {
    const { x, y } = L, up = L.a; if (up > 0.3) { const h = new Path2D(); h.ellipse(x, y + 5, LW - 4, 13, 0, 0, PI * 2); ctx.fillStyle = '#010204'; ctx.fill(h); glow(ctx, h, SILK, '#fff', 1.1, 0.8); ctx.fillStyle = '#ff6a7a'; for (let k = 0; k < 8; k++) { ctx.beginPath(); ctx.arc(x - 15 + (k % 4) * 10, y + 1 + (k > 3 ? 6 : 0), 1.9, 0, PI * 2); ctx.fill(); } const lg = new Path2D(); for (const s of [-1, 1]) { lg.moveTo(x + s * 12, y + 4); lg.lineTo(x + s * 26, y - 24); lg.lineTo(x + s * 40, y - 3); } glow(ctx, lg, '#c8a0ff', '#fff', 1.6, 0.8); }
    ctx.save(); ctx.translate(x - LW, y); ctx.rotate(-up); const p = poly([[0, 0], [10, -9], [LW, -13], [LW * 2 - 12, -9], [LW * 2, 0], [LW, 6]]), r = new Path2D(); for (const q of [0.35, 0.62, 0.85]) { r.moveTo(LW - LW * q, -3); r.quadraticCurveTo(LW, -11 * q - 2, LW + LW * q, -3); } ctx.fillStyle = '#2c1e14'; ctx.fill(p); ctx.strokeStyle = 'rgba(255,220,180,0.45)'; ctx.lineWidth = 1.2; ctx.stroke(r); glow(ctx, p, '#c89868', BARKC, 1.4, 0.9); ctx.restore();
    const tw = new Path2D(); for (let k = 0; k < 7; k++) { const a = -PI + k * PI / 6; line(tw, x + cos(a) * LW * 1.05, y + 2 + sin(a) * 2, x + cos(a) * (LW + 34), y + 2 - abs(sin(a)) * 3); } ctx.strokeStyle = 'rgba(200,225,250,0.5)'; ctx.lineWidth = 1; ctx.stroke(tw);   // her trip-lines
  }
  // ---- the gossamer
  for (const r of F.riders) if (inV(v, r.x - 200, r.x + 200)) {
    const { x, y, u } = r, a = min(1, u * 9, (1 - u) * 14), p = new Path2D(), s = new Path2D(); for (let k = -3; k <= 3; k++) { p.moveTo(x + k * 7, y + 2); p.bezierCurveTo(x + k * 20 - 10, y - 70, x + k * 26 + 12 * sin(t * 1.4 + k + r.i), y - 130, x + k * 24 + 46 + 16 * sin(t * 1.1 + k), y - 210 - 10 * (k & 1)); }
    ctx.globalAlpha = a; ctx.strokeStyle = 'rgba(207,228,255,0.6)'; ctx.lineWidth = 1.2; ctx.stroke(p); ctx.globalCompositeOperation = 'lighter'; lamp(ctx, x + 20, y - 110, 130, SILK, 0.13); ctx.globalCompositeOperation = 'source-over'; s.moveTo(x - 46, y); s.quadraticCurveTo(x, y + 8, x + 46, y); glow(ctx, s, SILK, '#fff', 2.6, 1);
    const b = new Path2D(), l = new Path2D(); b.arc(x, y + 26, 9, 0, PI * 2); b.moveTo(x + 13, y + 18); b.arc(x + 8, y + 17, 5, 0, PI * 2); line(l, x, y + 5, x, y + 18); for (const d of [-1, 1]) for (let k = 0; k < 4; k++) { l.moveTo(x + d * 5, y + 22 + k * 2); l.lineTo(x + d * (16 + k), y + 13 + k * 7 + 2 * sin(t * 8 + k)); l.lineTo(x + d * (20 + k), y + 22 + k * 8); } ctx.fillStyle = '#1a1626'; ctx.fill(b); glow(ctx, b, '#c8b4ff', '#fff', 1, 0.9); ctx.strokeStyle = '#c8b4ff'; ctx.lineWidth = 1.2; ctx.stroke(l); ctx.fillStyle = '#ff8a9a'; ctx.fillRect(x + 8, y + 15, 2, 2); ctx.fillRect(x + 11, y + 17, 2, 2); ctx.globalAlpha = 1;
  }
}
export function drawFloorFront(R, v) {   // night mist along the ground; spores going up
  if (v.x0 > -300) return;
  const { ctx } = R, t = R.t; const x1 = min(v.x1, -300);
  for (const [h, a] of [[150, 0.03], [105, 0.035], [66, 0.04], [32, 0.045]]) { const p = new Path2D(); p.moveTo(v.x0, floorY(v.x0)); for (let x = v.x0; ; x = min(x1, x + 60)) { p.lineTo(x, floorY(x)); if (x >= x1) break; } for (let x = x1; ; x = max(v.x0, x - 60)) { p.lineTo(x, floorY(x) - h - 10 * sin(x * 0.008 + t * 0.4 + h)); if (x <= v.x0) break; } p.closePath(); ctx.fillStyle = `rgba(140,185,225,${a})`; ctx.fill(p); }
  ctx.globalCompositeOperation = 'lighter'; for (let i = floor(v.x0 / 90); i * 90 < x1; i++) { const u = (t * 0.06 + hash(i)) % 1, x = i * 90 + 24 * sin(t * 0.5 + i), Y = floorY(i * 90) - 20 - 330 * u; ctx.fillStyle = HUES[((i % 4) + 4) % 4]; ctx.globalAlpha = 0.75 * sin(u * PI); ctx.beginPath(); ctx.arc(x, Y, 1.9, 0, PI * 2); ctx.fill(); } ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
