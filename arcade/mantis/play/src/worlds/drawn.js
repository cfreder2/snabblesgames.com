/*
 * What the first acts drawn by hand share (lanterns-road.js, workshop-road.js, house-garden.js):
 * a sheet of still things, each made once into paths and filled and lit only when in view; the
 * people, gathered into a few paths; and walking on from the ground's line to a bridge's.
 */
import { glow } from '../draw.js';   // used only inside functions (a cycle: never at load)
const { sin, max, min, floor, round, PI } = Math;
export const hash = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };
export const ss = u => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
export const mod = (a, n) => ((a % n) + n) % n;

export const P = () => new Path2D();
export const pg = (p, pts) => { pts.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); return p; };
export const pl = (p, pts) => { pts.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); return p; };
export const seg = (p, x0, y0, x1, y1) => { p.moveTo(x0, y0); p.lineTo(x1, y1); };
export const inV = (v, a, b) => b > v.x0 && a < v.x1;
export function sheet() {
  const list = [];
  return { list, at(x0, x1) { const q = { x0, x1, f: [], l: new Map(), lamps: [] }; list.push(q);
    q.F = (style, a = 1) => { const p = P(); q.f.push([p, style, a]); return p; };
    q.G = (e, c, w, k) => { const key = e + w + k; let o = q.l.get(key); if (!o) q.l.set(key, o = { p: P(), e, c, w, k }); return o.p; };   // a lit line
    q.S = (c, w) => q.G(c, null, w, 1);                                                                                                  // a plain one
    q.lamp = (x, y, r, a = 0.5, c = 0) => q.lamps.push([x, y, r, a, c]);
    return q; } };
}
let glowPic = null;
const lampPic = c => { glowPic = glowPic || []; if (!glowPic[c]) { const k = document.createElement('canvas'); k.width = k.height = 128; const g = k.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64), h = ['255,186,96', '255,110,70', '190,210,255'][c]; r.addColorStop(0, `rgba(${h},1)`); r.addColorStop(0.25, `rgba(${h},0.42)`); r.addColorStop(1, `rgba(${h},0)`); g.fillStyle = r; g.fillRect(0, 0, 128, 128); glowPic[c] = k; } return glowPic[c]; };
export const lamp = (ctx, x, y, r, a, c = 0) => { ctx.globalAlpha = max(0, min(1, a)); ctx.drawImage(lampPic(c), x - r, y - r, r * 2, r * 2); };
const ink = (ctx, q) => {
  for (const [p, s, a] of q.f) { ctx.globalAlpha = a; ctx.fillStyle = s; ctx.fill(p); }
  ctx.globalAlpha = 1;
  for (const o of q.l.values()) if (o.c) glow(ctx, o.p, o.e, o.c, o.w, o.k); else { ctx.strokeStyle = o.e; ctx.lineWidth = o.w; ctx.stroke(o.p); }
};
// a far band that is all pictures, whose pieces overlap: made into strips side by side, so nothing is laid down twice
const STRIP = 480;
export function strips(ctx, list, v) {
  const [y0, y1] = list[0].pic, z = 1.1, S = list.strips || (list.strips = new Map());
  for (let i = floor(max(v.x0, min(...list.map(q => q.x0))) / STRIP); i * STRIP < min(v.x1, max(...list.map(q => q.x1))); i++) {
    const x = i * STRIP; let c = S.get(i);
    if (!c) { S.set(i, c = document.createElement('canvas')); c.width = Math.ceil((STRIP + 1) * z); c.height = Math.ceil((y1 - y0) * z); const g = c.getContext('2d'); g.setTransform(z, 0, 0, z, -x * z, -y0 * z); for (const q of list) if (q.x1 > x && q.x0 < x + STRIP + 1) ink(g, q); }
    ctx.drawImage(c, x, y0, c.width / z, c.height / z);
  }
}
export function lay(ctx, list, v, t) {
  for (const q of list) {
    if (!inV(v, q.x0, q.x1)) continue;
    if (q.pic) {   // far, and all fine lines: made once into a picture
      const [y0, y1] = q.pic, z = 1.25; if (!q.img) { q.img = document.createElement('canvas'); q.img.width = Math.ceil((q.x1 - q.x0) * z); q.img.height = Math.ceil((y1 - y0) * z); const g = q.img.getContext('2d'); g.setTransform(z, 0, 0, z, -q.x0 * z, -y0 * z); ink(g, q); }
      ctx.drawImage(q.img, q.x0, y0, q.img.width / z, q.img.height / z);
    } else ink(ctx, q);
    if (q.lamps.length) { ctx.globalCompositeOperation = 'lighter'; for (const [x, y, r, a, c] of q.lamps) lamp(ctx, x, y, r, a * (0.86 + 0.09 * sin(t * 2.1 + x) + 0.05 * sin(t * 7.3 + x * 2)), c); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  }
}

// people: f what is dark on them, skin, wear what is worn (by its colour), by their lit lines
export const crowd = () => ({ f: P(), skin: P(), wear: new Map(), by: new Map() });
export const dyed = (map, c) => { let p = map.get(c); if (!p) map.set(c, p = P()); return p; };
export function people(ctx, C) {
  ctx.fillStyle = '#0d0918'; ctx.fill(C.f); for (const [c, p] of C.wear) { ctx.fillStyle = c; ctx.fill(p); } ctx.fillStyle = C.face || '#c88a68'; ctx.fill(C.skin); for (const [c, p] of C.by) { ctx.strokeStyle = c; ctx.lineWidth = 3.4; ctx.globalAlpha = 0.2; ctx.stroke(p); ctx.lineWidth = 1.5; ctx.globalAlpha = 0.9; ctx.stroke(p); } ctx.globalAlpha = 1;
  if (C.lamps) { ctx.fillStyle = '#ffb060'; ctx.beginPath(); for (const [x, y] of C.lamps) { ctx.moveTo(x + 7, y); ctx.ellipse(x, y, 7, 10, 0, 0, PI * 2); } ctx.fill(); ctx.globalCompositeOperation = 'lighter'; for (const [x, y] of C.lamps) lamp(ctx, x, y, 64, 0.5); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
}
// to and fro between a and b at v: where, and which way it faces
export const pace = (a, b, v, ph, t) => { const L = b - a, u = mod(t * v + ph, 2 * L); return u < L ? [a + u, 1] : [b - (u - L), -1]; };

/* A bridge you walk is a line of its own (`cloud`), and walking does not go from line to line:
   so this takes you on. A: the ground up to it, B: the ground after; both also run on down to
   the water, for whoever holds down. br: { x0, x1 } */
export function crossing(m, G, br) {
  const s = m.surf, x = m.pos.x, sx = m.inputStick ? m.inputStick.x : 0, sy = m.inputStick ? m.inputStick.y : 0; if (!s || !G) return;
  const go = (ch, X, d) => { const p = ch.poly; let k = p.length - 2, t = 0.99; for (let i = 1; i < p.length; i++) if (X <= p[i][0]) { k = i - 1; t = (X - p[k][0]) / ((p[i][0] - p[k][0]) || 1); break; } m.setSurface({ ch, k, t, side: ch.oneSided }, d, m.inputStick); };
  if (s.ch === G.A && sx > 0.25 && sy < 0.45 && x > br.x0 - 6 && x < br.x0 + 14) go(G.bridge, x + 8, 1);
  else if (s.ch === G.bridge && sx > 0.25 && x > br.x1 - 10) go(G.B, br.x1 + 6, 1);
  else if (s.ch === G.B && sx < -0.25 && sy < 0.45 && x < br.x1 + 4 && x > br.x1 - 14) go(G.bridge, x - 8, -1);
  else if (s.ch === G.bridge && sx < -0.25 && x < br.x0 + 10) go(G.A, br.x0 - 6, -1);
}

// a deck's end holds you, as a branch's does: held on at it a moment, off you step (when `ok`)
export function stepOff(m, dt, ok) {
  const sx = m.inputStick ? m.inputStick.x : 0, k = ok && m.state === 'ground' && m.blockDir && Math.sign(sx) === m.blockDir && Math.abs(sx) > 0.3;
  m.offT = k ? (m.offT || 0) + dt : 0; if (m.offT > 0.22) { m.offT = 0; m.leaveSurface(); m.leftT = 0.12; m.vel.x = sx * 230; m.vel.y = -90; }
}
