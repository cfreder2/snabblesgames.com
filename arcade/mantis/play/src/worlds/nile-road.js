/*
 * The road to THE NILE (nile.js): out of the desert, down to the river. World x -8,650 to -380;
 * the bank with its first palms goes on from there. Heights are the bank's own, as in nile.js
 * (the bank at 0, y down); nile.js sets all of it down in the world.
 *
 *   1  the dunes     -8,650 to -5,600. Two vast legs of stone, and near them, half sunk, a
 *                    face. LOW over the crests; HIGH the legs' tops, and ibises on from them
 *   2  the avenue    -5,600 to -3,640: sphinxes, back and head, to hop along. At its end the
 *                    SCALES: stand on the near pan, it sinks, and the heart in the other
 *                    sends you up onto the temple's gate
 *   3  the court     -3,640 to -1,940: a pillared court, 440 deep, open to the river. LOW its
 *                    floor, when the flood is out; MIDDLE boats, when it is in; HIGH the roof
 *   4  the village   -1,940 to -380: roof to roof, to the river's bank
 *
 * The flood is met here where it does not drown you: what is left of its strength in the court
 * throws you back up, and on. (In the river itself it does not.) Pads lie along both stairs.
 */
import { makePalm } from '../plants.js';
import { makeMover } from '../traps.js';
import { makeBug } from '../bugs.js';
import { glow, poly } from '../draw.js';
import { drawFigure } from '../figure.js';
const { sin, cos, abs, max, min, floor, PI } = Math;
const hash = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };
const ss = u => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
const line = (p, x0, y0, x1, y1) => { p.moveTo(x0, y0); p.lineTo(x1, y1); };
const GOLD = '#ffc45a', GOLDC = '#fff4d6', DARK = '#24150c', STONE = '#3a2412';

export const ROAD0 = -8650;
const COURT = { x0: -3640, a: -3020, b: -2560, x1: -1940, floor: 430 };
// the dunes' crests and hollows, drawn through smoothly; then the paved way
const KEYS = [[ROAD0 - 1200, -60], [ROAD0 - 500, -190], [ROAD0, -90], [-8240, -70], [-7960, -10], [-7600, -210], [-7260, -20], [-6960, 10], [-6560, 0], [-6190, -240], [-5800, -20], [-5600, -10]];
export const ROAD = (() => {
  const o = [];
  for (let i = 0; i < KEYS.length - 1; i++) { const [ax, ay] = KEYS[i], [bx, by] = KEYS[i + 1], n = Math.round((bx - ax) / 50); for (let k = 0; k < n; k++) o.push([ax + (bx - ax) * k / n, ay + (by - ay) * ss(k / n)]); }
  o.push([-5600, -10], [COURT.x0, -10], [COURT.a, COURT.floor], [COURT.b, COURT.floor], [COURT.x1, -6], [-380, 0]);
  return o;
})();
export const roadY = x => { for (let i = 1; i < ROAD.length; i++) if (x <= ROAD[i][0]) { const [ax, ay] = ROAD[i - 1], [bx, by] = ROAD[i]; return ay + (by - ay) * max(0, x - ax) / (bx - ax); } return 0; };
const LEGS = [[-7030, 330], [-6830, 400]], FACE = [-6480, -5];
const SPHINX = [-5400, -5070, -4740, -4410], ODD = 2;       // (the third has not a man's head)
const SC = { x: -4010, top: -400, arm: 165, rest: -120, drop: 84, r: 62 };
const GATE = { x0: -3860, x1: -3680, top: -540 };
const SLABS = [[-3500, -3230, -400], [-3060, -2700, -430], [-2440, -2150, -390]], CAPS = [[-3140, -130], [-2620, -175], [-2060, -190]];
const HOUSES = [[-1810, -1570, 190], [-1520, -1330, 320], [-1190, -960, 200], [-915, -660, 340]], COTE = [-540, 430];

export function buildRoad() {
  const deck = (pts, o) => Object.assign(pts, { cloud: true, paved: true, low: true, under: 12 }, o), polys = [];
  const D = (...a) => { const p = deck(...a); polys.push(p); return p; };
  for (const [x, h] of LEGS) D([[x - 62, roadY(x) - h], [x + 62, roadY(x) - h + 6]]);
  D([[-6600, -128], [-6520, -196], [-6420, -210], [-6352, -168]]);                                                // the face's brow and crown
  for (const x of SPHINX) { D([[x - 112, -132], [x + 60, -138]]); D([[x + 62, -226], [x + 122, -226]]); }
  D([[GATE.x0 - 20, GATE.top], [GATE.x1 + 20, GATE.top]]);
  for (const [a, b, y] of SLABS) D([[a, y], [b, y]]);
  for (const [x, y] of CAPS) D([[x - 58, y], [x + 58, y]]);
  for (const [a, b, h] of HOUSES) D([[a - 8, -h], [b + 8, -h]]);
  D([[COTE[0] - 46, -COTE[1]], [COTE[0] + 46, -COTE[1]]]);

  const W = {
    polys, court: COURT, scales: { u: 0, v: 0, st: 'even', t: 0, flash: 0 }, scene: null,
    checkpoints: [[-8380, roadY(-8380)], [-5640, -10], [-3760, -10], [-1900, -5]],
    hints: [
      { x: -8060, y: -330, title: 'THE ROAD TO THE RIVER', line: 'off a crest, {jump} held · the dunes let you down gently' },
      { x: -4330, y: -430, title: 'THE SCALES', line: 'stand on the near pan · the heart outweighs you' },
      { x: -3420, y: -190, title: 'THE COURT', line: 'the river comes in and goes out · floor, boats or roof' },
    ],
    secrets: [
      { id: 'works', x: -6470, y: -238, r: 54, title: 'LOOK ON MY WORKS', line: 'nothing beside remains · it was not a king' },
      { id: 'court', x: -2790, y: 398, r: 60, title: 'UNDER THE FLOOD', line: 'cut where only low water shows it: one came in on a lily pad' },
    ],
    // b = { add, boat, ibis, bugs, OFF }
    hang(b) {
      const { OFF } = b, S = this.scales;
      for (const [x, h, l, s] of [[-8130, 300, 0.12, 51], [-5700, 380, -0.1, 52], [-1880, 400, 0.1, 53], [-610, 420, 0.06, 55]]) { b.add(makePalm(x, roadY(x) + OFF, { height: h, lean: l, seed: s })); }
      // the scales' pans: decks, hung from the beam's ends
      this.pans = [-1, 1].map(k => b.add(makeMover(SC.r, () => ({ x: SC.x + k * SC.arm, y: SC.rest - k * S.u * SC.drop + OFF, a: 0 }), { r: 4, n: 3 })));
      for (const p of this.pans) p.noDraw = true;
      this.boats = [[-2925, 78], [-2690, 78]].map(([x, h]) => { const q = b.boat(x, h, 'reed'); q.rest = COURT.floor + OFF; return q; });
      for (const x of [-3370, -3170, -2440, -2240]) b.pad(x, 130, roadY(x) - 8 + OFF, x & 8 ? 330 : 205);
      for (const [x, y] of [[-6690, -440], [-6540, -450], [-6390, -430], [-6240, -420], [-6080, -390]]) b.ibis(x, y);
      for (const [x, y] of [[-3640, -640], [-3350, -540], [-2570, -560], [-2310, -530]]) b.ibis(x, y);
      for (const [x, y, k] of [[-7620, -330, 'moth'], [-7430, -300, 'moth'], [-5240, -330, 'fly'], [-4905, -340, 'moth'], [-4575, -330, 'fly'], [-1445, -430, 'fly'], [-1070, -330, 'moth'], [-790, -460, 'fly']]) b.bugs.push(makeBug(k, x, y + OFF, { calm: true }));
    },
    // the water in the court at river level L (heights from the bank), or null: [x0, x1]
    pool(L) { if (L >= COURT.floor - 1) return null; const u = (COURT.floor - L) / (COURT.floor + 10), w = (COURT.floor - L) / (COURT.floor + 6); return [COURT.a - (COURT.a - COURT.x0) * u, COURT.b + (COURT.x1 - COURT.b) * w]; },
    update(dt, m, fx, OFF, L) {
      // the court's water: it throws you back, on toward the far stair
      if (m.pos.x > COURT.x0 && m.pos.x < COURT.x1 && (m.state === 'air' || m.state === 'ground') && m.pos.y > L - 16 && !this.pans.some(p => m.surf && m.surf.ch.plant === p)) {
        const c = this.pool(L - OFF), afloat = m.state === 'ground' && m.surf && m.surf.ch.kind !== 'ground';
        if (c && !afloat && m.pos.x > c[0] - 8 && m.pos.x < c[1] + 8 && (m.state === 'ground' || m.vel.y > 0)) { if (m.state === 'ground') m.leaveSurface(); m.leftT = 0.1; m.pos.y = L - 18; m.vel.y = -820; m.vel.x = max(m.vel.x, 190); if (fx) { fx.splash(m.pos.x, L); fx.sfx('rebound', 420); } }
      }
      const S = this.scales, on = p => m.state === 'ground' && m.surf && m.surf.ch.plant === p; S.t += dt; S.flash = max(0, S.flash - dt * 2);
      const near = on(this.pans[0]), far = on(this.pans[1]);
      // the near pan: it sinks under you, the beam creaks at its stop, and the heart comes down
      if (S.st === 'even') { const to = far ? 0.8 : 0, a = (to - S.u) * 60 - S.v * 9; S.v += a * dt; S.u += S.v * dt; if (near) { S.st = 'sink'; S.t = 0; if (fx) fx.sfx('knock'); } }
      else if (S.st === 'sink') { S.u = -ss(S.t / 0.6); if (!near && S.t > 0.15) { S.st = 'even'; S.v = 2; } else if (S.t > 0.95) { S.st = 'throw'; S.t = 0; } }
      else if (S.st === 'throw') {
        S.u = -1 + 2 * ss(S.t / 0.16);
        if (S.t > 0.09 && near) { m.leaveSurface(); m.leftT = 0.15; m.vel.x = 285; m.vel.y = -1370; S.flash = 1; if (fx) { fx.sfx('rebound', 900); fx.shake(4); fx.burst(m.pos.x, m.pos.y, 14, ['#ffe6a8', '#ffffff'], 300); } }
        if (S.t > 0.5) { S.st = 'even'; S.v = 0; }
      }
    },
  };
  return W;
}

/* ================================================================ drawn (set down OFF by nile.js) */
const inV = (v, a, b) => b > v.x0 && a < v.x1;
// lines of one look are gathered and stroked together (a court of columns was 200 strokes a frame):
// between gather() and spill(), what LG and LS are given waits
let bag = null;
const gather = () => { bag = new Map(); };
const put = (k, p, o) => { let e = bag.get(k); if (!e) bag.set(k, e = { ...o, p: new Path2D() }); e.p.addPath(p); };
const LG = (ctx, p, c, cc, w, a) => bag ? put(`g${c}${cc}${w}${a}`, p, { c, cc, w, a }) : glow(ctx, p, c, cc, w, a);
const LS = (ctx, p, c, w) => { if (bag) put(`s${c}${w}`, p, { c, w }); else { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(p); } };
const spill = ctx => { const b = bag; bag = null; for (const e of b.values()) if (e.cc) glow(ctx, e.p, e.c, e.cc, e.w, e.a); else { ctx.strokeStyle = e.c; ctx.lineWidth = e.w; ctx.stroke(e.p); } };
const fillLit = (ctx, p, fill, col = GOLD, w = 1, a = 0.6) => { ctx.fillStyle = fill; ctx.fill(p); LG(ctx, p, col, GOLDC, w, a); };
// what the low sun does to a stone face: warm from the right, going to nothing
const sunlit = (ctx, p, x0, x1, a = 0.3) => { const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, 'rgba(255,150,70,0)'); g.addColorStop(1, `rgba(255,170,80,${a})`); ctx.fillStyle = g; ctx.fill(p); };

function column(ctx, x, top, foot, o = {}) {   // papyrus: a bell of a capital, a waisted shaft in drums, bands of paint
  const r = o.r || 30, p = new Path2D(), c = new Path2D(), cut = new Path2D(), Y = top + 58;
  p.moveTo(x - r * 0.8, Y); p.lineTo(x - r, foot); p.lineTo(x + r, foot); p.lineTo(x + r * 0.8, Y); p.closePath();
  c.moveTo(x - 58, top + 12); c.quadraticCurveTo(x - 34, top + 30, x - r * 0.8, Y + 6); c.lineTo(x + r * 0.8, Y + 6); c.quadraticCurveTo(x + 34, top + 30, x + 58, top + 12); c.lineTo(x + 58, top); c.lineTo(x - 58, top); c.closePath();
  ctx.fillStyle = STONE; ctx.fill(p); ctx.fill(c); sunlit(ctx, p, x - r, x + r, 0.32); sunlit(ctx, c, x - 58, x + 58, 0.34);
  for (let y = Y + 74; y < foot - 20; y += 74) line(cut, x - r, y, x + r, y);
  for (let k = -3; k <= 3; k++) { line(cut, x + k * 5, Y + 4, x + k * 16, top + 14); }
  LS(ctx, cut, 'rgba(255,196,90,0.28)', 1.1);
  for (const [dy, col] of [[10, '#4fc8c0'], [18, '#e0603a'], [26, '#ffc45a']]) { ctx.fillStyle = col; ctx.globalAlpha = 0.5; ctx.fillRect(x - r * 0.82, Y + dy, r * 1.64, 5); } ctx.globalAlpha = 1;
  // a column of carving: a reed, water, an eye, a small mantis
  const g = new Path2D(); for (let y = Y + 100, k = 0; y < foot - 60; y += 74, k++) { const q = (k + (x | 0)) & 3; if (q === 0) { line(g, x, y + 16, x, y - 14); line(g, x, y - 14, x + 8, y - 4); } else if (q === 1) { g.moveTo(x - 12, y); for (let i = 1; i < 7; i++) g.lineTo(x - 12 + i * 4, y + (i & 1 ? -5 : 0)); } else if (q === 2) { g.moveTo(x - 12, y); g.quadraticCurveTo(x, y - 11, x + 12, y); g.quadraticCurveTo(x, y + 8, x - 12, y); g.moveTo(x + 3, y - 1); g.arc(x, y - 1, 3, 0, PI * 2); } else { line(g, x - 9, y + 12, x + 1, y); line(g, x + 1, y, x + 3, y - 14); line(g, x + 3, y - 10, x + 11, y - 4); line(g, x + 11, y - 4, x + 7, y - 14); g.moveTo(x, y - 15); g.lineTo(x + 7, y - 15); g.lineTo(x + 3, y - 20); g.closePath(); } }
  LS(ctx, g, 'rgba(255,214,140,0.6)', 1.3);
  LG(ctx, p, GOLD, GOLDC, 0.8, 0.45); LG(ctx, c, GOLD, GOLDC, 1, 0.7);
}
function sphinx(ctx, x, odd, t) {
  const f = -10, base = new Path2D(), b = new Path2D(), h = new Path2D(), d = new Path2D();
  base.rect(x - 140, f - 44, 290, 44); base.rect(x - 128, f - 52, 266, 8);
  const y = f - 52;
  b.moveTo(x - 126, y); b.quadraticCurveTo(x - 140, y - 58, x - 106, y - 70); b.quadraticCurveTo(x - 30, y - 80, x + 56, y - 76); b.lineTo(x + 70, y - 40); b.lineTo(x + 76, y - 22); b.lineTo(x + 134, y - 20); b.quadraticCurveTo(x + 142, y - 6, x + 132, y); b.closePath();
  if (odd) { h.moveTo(x + 58, y - 74); h.lineTo(x + 62, y - 116); h.lineTo(x + 52, y - 158); h.lineTo(x + 74, y - 164); h.lineTo(x + 116, y - 164); h.lineTo(x + 138, y - 154); h.lineTo(x + 112, y - 118); h.lineTo(x + 98, y - 106); h.lineTo(x + 92, y - 70); h.closePath(); }
  else { h.moveTo(x + 50, y - 72); h.lineTo(x + 56, y - 140); h.quadraticCurveTo(x + 62, y - 164, x + 90, y - 164); h.quadraticCurveTo(x + 118, y - 164, x + 120, y - 146); h.lineTo(x + 124, y - 126); h.lineTo(x + 117, y - 122); h.lineTo(x + 116, y - 104); h.lineTo(x + 104, y - 98); h.lineTo(x + 104, y - 66); h.lineTo(x + 84, y - 60); h.closePath(); }
  ctx.fillStyle = DARK; ctx.fill(base); for (const p of [b, h]) { ctx.fillStyle = STONE; ctx.fill(p); sunlit(ctx, p, x - 130, x + 140, 0.36); }
  line(d, x - 60, y - 72, x - 52, y - 30); d.moveTo(x - 112, y - 8); d.quadraticCurveTo(x - 96, y - 52, x - 56, y - 30); d.quadraticCurveTo(x - 40, y - 12, x - 60, y - 4); line(d, x + 20, y - 8, x + 128, y - 9); for (let k = 0; k < 4; k++) line(d, x + 112 + k * 6, y - 14, x + 112 + k * 6, y - 4);
  if (odd) { d.ellipse(x + 116, y - 148, 9, 7, 0.3, 0, PI * 2); line(d, x + 80, y - 164, x + 66, y - 206); line(d, x + 100, y - 164, x + 104, y - 210); } else { for (let k = 0; k < 6; k++) line(d, x + 53 + k * 1.5, y - 82 - k * 12, x + 86, y - 84 - k * 12); d.moveTo(x + 102, y - 138); d.lineTo(x + 114, y - 138); line(d, x + 110, y - 112, x + 116, y - 112); line(d, x + 104, y - 98, x + 101, y - 78); }
  LS(ctx, d, 'rgba(255,214,140,0.5)', 1.3);
  LG(ctx, base, GOLD, GOLDC, 0.9, 0.5); LG(ctx, b, GOLD, GOLDC, 1.1, 0.8); LG(ctx, h, GOLD, GOLDC, 1.1, 0.8);
  if (odd) { ctx.fillStyle = `rgba(120,255,190,${0.3 + 0.2 * sin(t * 1.3)})`; ctx.beginPath(); ctx.arc(x + 117, y - 148, 4, 0, PI * 2); ctx.fill(); }
}
// someone of the village: a kilt, a wig; k: 0 a jar on the head, 1 a hoe, 2 only walking
function villager(ctx, x, y, s, f, step, k, col) {
  ctx.save(); ctx.translate(x, y); ctx.scale(f * s, s); const a = 11 * sin(step), sk = new Path2D(), ki = poly([[-9, -52], [9, -52], [14 + abs(a) * 0.3, -24], [-13, -24]]);
  line(sk, -3, -26, -4 - a, 0); line(sk, 3, -26, 4 + a, 0); line(sk, 0, -52, 1, -80); if (k === 0) { line(sk, 1, -76, 12, -88); line(sk, 12, -88, 9, -102); } else { line(sk, 1, -76, 12, -60); line(sk, 12, -60, 20, -64); line(sk, 1, -76, -9 + a * 0.4, -54); }
  ctx.strokeStyle = '#7a4424'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke(sk); ctx.strokeStyle = 'rgba(255,190,120,0.6)'; ctx.lineWidth = 1.2; ctx.stroke(sk);
  fillLit(ctx, ki, '#e8dcc4', col, 0.9, 0.7); const hd = new Path2D(); hd.arc(2, -88, 8, 0, PI * 2); ctx.fillStyle = '#7a4424'; ctx.fill(hd); const wg = poly([[-8, -80], [-7, -96], [4, -99], [9, -93], [0, -90], [-1, -80]]); fillLit(ctx, wg, '#0c0806', col, 0.8, 0.5);
  if (k === 0) { const j = new Path2D(); j.moveTo(-5, -128); j.quadraticCurveTo(-16, -112, 0, -98); j.quadraticCurveTo(18, -112, 7, -128); j.closePath(); fillLit(ctx, j, '#8a4424', '#ffb070', 1, 0.8); } else if (k === 1) { const h = new Path2D(); line(h, 20, -64, -16, -104); line(h, -16, -104, -28, -90); glow(ctx, h, GOLD, GOLDC, 1.3, 0.8); }
  ctx.restore();
}
function camel(ctx, x, y, s, step, load) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); const p = new Path2D(), l = new Path2D(), a = 9 * sin(step), b = 9 * cos(step);
  p.moveTo(-42, -52); p.quadraticCurveTo(-38, -74, -18, -74); p.quadraticCurveTo(-4, -104, 12, -74); p.lineTo(34, -70); p.quadraticCurveTo(50, -64, 56, -98); p.lineTo(78, -96); p.lineTo(76, -88); p.lineTo(64, -86); p.quadraticCurveTo(62, -48, 36, -46); p.lineTo(-34, -44); p.closePath();
  line(l, -34, -48, -34 + a, 0); line(l, -26, -48, -26 - a, 0); line(l, 28, -48, 28 + b, 0); line(l, 36, -48, 36 - b, 0);
  ctx.strokeStyle = '#1c0d12'; ctx.lineWidth = 5; ctx.stroke(l); ctx.fillStyle = '#1c0d12'; ctx.fill(p); ctx.strokeStyle = 'rgba(255,180,110,0.55)'; ctx.lineWidth = 1.2; ctx.stroke(p);
  if (load) { ctx.fillStyle = ['#a8402c', '#2c7a78', '#b8842c'][load % 3]; ctx.globalAlpha = 0.8; ctx.fillRect(-22, -84, 40, 28); ctx.globalAlpha = 1; } ctx.restore();
}

// far off, behind it all: three great tombs, their gilded tops still in the sun; a caravan on a dune's back
function far(ctx, R, v) {
  if (v.x0 > -600) return;
  const cx = (v.x0 + v.x1) / 2, at = (x, k) => cx + (x - cx) * k, k = 0.34;
  for (const [x, w, h] of [[-9600, 1250, 640], [-6500, 1050, 560], [-4100, 760, 400]]) {
    const X = at(x, k), b = 60; if (!inV(v, X - w / 2, X + w / 2)) continue; const l = poly([[X - w / 2, b], [X, b - h], [X + w * 0.12, b]]), r = poly([[X + w * 0.12, b], [X, b - h], [X + w / 2, b]]);
    let g = ctx.createLinearGradient(0, b - h, 0, b); g.addColorStop(0, '#3a1a34'); g.addColorStop(1, 'rgba(46,20,44,0)'); ctx.fillStyle = g; ctx.fill(l); g = ctx.createLinearGradient(0, b - h, 0, b); g.addColorStop(0, '#a04e34'); g.addColorStop(1, 'rgba(110,48,48,0)'); ctx.fillStyle = g; ctx.fill(r);
    const c = 0.13, cap = poly([[X - w / 2 * c, b - h * (1 - c)], [X, b - h], [X + w / 2 * c, b - h * (1 - c)]]); ctx.fillStyle = '#d88a48'; ctx.fill(cap); const cr = poly([[X + w * 0.12 * c, b - h * (1 - c)], [X, b - h], [X + w / 2 * c, b - h * (1 - c)]]); ctx.fillStyle = '#ffdc96'; ctx.fill(cr); glow(ctx, cap, '#ffb060', GOLDC, 0.8, 0.6);
    ctx.globalCompositeOperation = 'lighter'; g = ctx.createRadialGradient(X, b - h, 0, X, b - h, 190); g.addColorStop(0, 'rgba(255,200,110,0.32)'); g.addColorStop(1, 'rgba(255,170,90,0)'); ctx.fillStyle = g; ctx.fillRect(X - 190, b - h - 190, 380, 380); ctx.globalCompositeOperation = 'source-over';
  }
  if (v.x0 > COURT.x0 && v.x1 < COURT.x1) return;   // (the court's wall is in front of all the rest)
  // the dune the caravan goes along
  const K = 0.6, dy = x => -120 - 70 * sin(x * 0.0016) - 26 * sin(x * 0.0043 + 1), p = new Path2D(); p.moveTo(v.x0, 200); 
  const un = X => X - cx * (1 - K); for (let X = v.x0; X <= v.x1 + 40; X += 40) p.lineTo(X, dy(un(X))); p.lineTo(v.x1 + 40, 200); p.closePath(); const g = ctx.createLinearGradient(0, -230, 0, 80); g.addColorStop(0, '#4a2030'); g.addColorStop(1, '#1a0c14'); ctx.fillStyle = g; ctx.fill(p); ctx.strokeStyle = 'rgba(255,170,100,0.35)'; ctx.lineWidth = 1.3; ctx.stroke(p);
  const head = -5000 + (R.t * 22) % 5200; for (let i = 0; i < 6; i++) { const u = head - i * 118, X = u + cx * (1 - K); if (inV(v, X - 80, X + 100)) camel(ctx, X, dy(u) + 3, 0.62, R.t * 2.6 + i * 1.7, i % 4 ? i : 0); }
}

export function drawRoadBack(ctx, R, v, W, L) {
  if (v.x0 > -200) return;
  const t = R.t; far(ctx, R, v);
  // ---- the legs, and the face
  for (const [i, [x, h]] of LEGS.entries()) if (inV(v, x - 140, x + 160)) {
    const f = roadY(x) + 30, y = roadY(x) - h, p = new Path2D(), d = new Path2D(), n = i ? 14 : -10;
    p.moveTo(x - 62, y); p.lineTo(x - 30, y + 10 + n); p.lineTo(x + 4, y - 2); p.lineTo(x + 30, y + 12); p.lineTo(x + 62, y + 6); p.quadraticCurveTo(x + 70, y + h * 0.3, x + 46, y + h * 0.45); p.quadraticCurveTo(x + 62, y + h * 0.7, x + 44, f - 70); p.lineTo(x + 120, f - 26); p.lineTo(x + 124, f); p.lineTo(x - 58, f); p.quadraticCurveTo(x - 40, y + h * 0.7, x - 50, y + h * 0.45); p.closePath();
    ctx.fillStyle = STONE; ctx.fill(p); sunlit(ctx, p, x - 60, x + 110, 0.42); d.moveTo(x - 46, y + h * 0.42); d.quadraticCurveTo(x, y + h * 0.5, x + 46, y + h * 0.42); d.moveTo(x - 22, y + h * 0.44); d.quadraticCurveTo(x, y + h * 0.36, x + 24, y + h * 0.44); line(d, x + 6, y + h * 0.5, x + 2, f - 60); d.moveTo(x - 10, y + 60); d.lineTo(x + 8, y + 96); d.lineTo(x - 4, y + 124); for (let k = 0; k < 4; k++) line(d, x + 72 + k * 13, f - 48 + k * 6, x + 76 + k * 13, f - 6); ctx.strokeStyle = 'rgba(255,214,140,0.4)'; ctx.lineWidth = 1.4; ctx.stroke(d); glow(ctx, p, GOLD, GOLDC, 1.2, 0.8);
  }
  if (inV(v, -6680, -6260)) {   // fallen, tipped back, sunk to the jaw: long-eyed, three-cornered
    const [x, y] = FACE, p = new Path2D(), d = new Path2D(); p.moveTo(x - 142, y + 30); p.lineTo(x - 128, y - 118); p.lineTo(x - 40, y - 190); p.lineTo(x + 60, y - 205); p.lineTo(x + 130, y - 160); p.lineTo(x + 150, y - 90); p.lineTo(x + 92, y - 20); p.lineTo(x + 70, y + 30); p.closePath(); ctx.fillStyle = STONE; ctx.fill(p); sunlit(ctx, p, x - 140, x + 150, 0.44);
    d.moveTo(x + 20, y - 128); d.quadraticCurveTo(x + 66, y - 168, x + 122, y - 128); d.quadraticCurveTo(x + 84, y - 84, x + 20, y - 128); d.moveTo(x + 90, y - 127); d.arc(x + 76, y - 127, 14, 0, PI * 2); d.moveTo(x - 6, y - 92); d.quadraticCurveTo(x + 40, y - 60, x + 104, y - 44); d.moveTo(x - 128, y - 118); d.lineTo(x - 30, y - 92); d.lineTo(x + 60, y - 205); for (let k = 0; k < 6; k++) line(d, x - 124 + k * 16, y - 104 + k * 4, x - 118 + k * 18, y + 10); d.moveTo(x - 70, y - 160); d.lineTo(x - 50, y - 130); d.lineTo(x - 62, y - 104); ctx.strokeStyle = 'rgba(255,214,140,0.62)'; ctx.lineWidth = 1.6; ctx.stroke(d); glow(ctx, p, GOLD, GOLDC, 1.2, 0.85);
    const an = new Path2D(); an.moveTo(x + 40, y - 203); an.quadraticCurveTo(x + 60, y - 262, x + 118, y - 280); an.moveTo(x + 86, y - 190); an.quadraticCurveTo(x + 118, y - 236, x + 166, y - 236); glow(ctx, an, GOLD, GOLDC, 2.4, 0.8);   // its feelers, broken short
  }
  // the pedestal: two trunkless legs' line of carving
  if (inV(v, -7180, -6700)) { const p = new Path2D(); p.rect(-7160, -30, 460, 60); fillLit(ctx, p, DARK, GOLD, 0.9, 0.5); ctx.strokeStyle = 'rgba(255,214,140,0.45)'; ctx.lineWidth = 1.4; ctx.beginPath(); for (let k = 0; k < 26; k++) { const x = -7142 + k * 17, q = hash(k); ctx.moveTo(x, -18); ctx.lineTo(x + (q < 0.5 ? 0 : 7), -4); if (q > 0.3) { ctx.moveTo(x + 8, -18); ctx.lineTo(x + 2, -11); } } ctx.stroke(); }
  // ---- the avenue
  gather(); SPHINX.forEach((x, i) => { if (inV(v, x - 180, x + 190)) sphinx(ctx, x, i === ODD, t); }); spill(ctx);
  if (inV(v, -5640, COURT.x0)) { const p = new Path2D(); for (let x = -5590; x < COURT.x0; x += 92) line(p, x, -8, x + 8, 6); ctx.strokeStyle = 'rgba(255,214,140,0.5)'; ctx.lineWidth = 1.4; ctx.stroke(p); }
  // ---- the temple's gate: two leaning towers and the way through; flags; carved gods the size of houses
  if (inV(v, GATE.x0 - 200, GATE.x1 + 260)) {
    const { x0, x1, top } = GATE, a = poly([[x0 - 40, -8], [x0 - 20, top], [x0 + 62, top], [x0 + 62, -8]]), b = poly([[x1 - 52, -8], [x1 - 52, top], [x1 + 20, top], [x1 + 40, -8]]), li = new Path2D(); li.rect(x0 + 60, top + 96, x1 - x0 - 110, 60);
    const gl = ctx.createLinearGradient(0, -260, 0, 0); gl.addColorStop(0, 'rgba(255,150,80,0.05)'); gl.addColorStop(1, 'rgba(255,170,90,0.32)'); ctx.fillStyle = gl; ctx.fillRect(x0 + 62, top + 150, x1 - x0 - 114, -top - 158);
    for (const p of [a, b, li]) { ctx.fillStyle = STONE; ctx.fill(p); sunlit(ctx, p, x0 - 40, x1 + 40, 0.36); glow(ctx, p, GOLD, GOLDC, 1.1, 0.75); }
    const w = new Path2D(); const mx = (x0 + 62 + x1 - 52) / 2, wy = top + 126; w.arc(mx, wy, 12, 0, PI * 2); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { w.moveTo(mx + s * 13, wy - 5 + k * 4); w.lineTo(mx + s * (32 - k * 5), wy - 10 + k * 7); } glow(ctx, w, '#ff8a50', '#ffe6c0', 1.2, 0.95);
    drawFigure(ctx, { x: x0 + 14, y: -110, s: 0.95, f: 1, dye: '#ffb45a', pose: 'stand', phase: 0, look: 1, alpha: 0.34 }, 1); drawFigure(ctx, { x: x1 - 8, y: -110, s: 0.95, f: -1, dye: '#ffb45a', pose: 'stand', phase: 0, look: 1, alpha: 0.34 }, 1);
    for (const [fx, i] of [[x0 - 58, 0], [x1 + 58, 1]]) { const q = new Path2D(); line(q, fx, -8, fx, top - 130); glow(ctx, q, '#c88a4a', GOLDC, 2.2, 0.7); const s = 7 * sin(t * 2.6 + i), fl = new Path2D(); fl.moveTo(fx, top - 130); fl.quadraticCurveTo(fx + 40, top - 140 + s, fx + 84, top - 116 - s); fl.quadraticCurveTo(fx + 40, top - 104 + s, fx, top - 98); fl.closePath(); fillLit(ctx, fl, i ? '#2c8a86' : '#b8402c', i ? '#6ae6e0' : '#ff8a6a', 0.9, 0.8); }
  }
  // ---- the court: its wall, its columns down to the floor, the light between them
  if (inV(v, COURT.x0, COURT.x1 + 40)) {
    const C = COURT, wall = poly([[C.x0 + 20, -330], [C.x1 - 20, -330], [C.x1, -6], [C.b, C.floor], [C.a, C.floor], [C.x0, -10]]); const g = ctx.createLinearGradient(0, -330, 0, C.floor); g.addColorStop(0, '#2c1622'); g.addColorStop(1, '#120a12'); ctx.fillStyle = g; ctx.fill(wall);
    ctx.save(); ctx.clip(wall); const q = new Path2D(); for (let y = -330, r = 0; y < C.floor; y += 46, r++) { line(q, C.x0, y, C.x1, y); for (let x = C.x0 + (r & 1) * 60; x < C.x1; x += 120) line(q, x, y, x, y + 46); } ctx.strokeStyle = 'rgba(255,190,110,0.09)'; ctx.lineWidth = 1.2; ctx.stroke(q);
    // the flood's own marks on the wall, year over year
    for (const [y, a] of [[24, 0.5], [70, 0.22], [128, 0.16]]) { ctx.strokeStyle = `rgba(90,220,210,${a})`; ctx.beginPath(); for (let x = C.x0 + 24 * max(0, floor((v.x0 - C.x0) / 24)); x < min(C.x1, v.x1); x += 24) { ctx.moveTo(x, y); ctx.lineTo(x + 12, y - 5); ctx.lineTo(x + 24, y); } ctx.stroke(); }
    // a painted frieze: a long boat, those who row it, one at its bow who is not like them
    gather(); for (let x = C.x0 + 120, k = 0; x < C.x1 - 100; x += 230, k++) { if (!inV(v, x - 10, x + 170)) continue; const b = new Path2D(); b.moveTo(x, -250); b.quadraticCurveTo(x + 80, -214, x + 160, -250); b.lineTo(x + 166, -268); b.moveTo(x, -250); b.lineTo(x - 6, -270); for (let i = 0; i < 5; i++) { line(b, x + 30 + i * 22, -236, x + 32 + i * 22, -256); b.moveTo(x + 36 + i * 22, -262); b.arc(x + 32 + i * 22, -262, 4, 0, PI * 2); line(b, x + 32 + i * 22, -250, x + 16 + i * 22, -218); } LS(ctx, b, ['rgba(255,170,90,0.45)', 'rgba(110,220,210,0.4)'][k & 1], 1.4); } spill(ctx);
    // shafts of the low sun between the roof's slabs
    ctx.globalCompositeOperation = 'lighter'; for (const x of [-3180, -2600, -2080]) { const s = ctx.createLinearGradient(0, -330, 0, 380); s.addColorStop(0, 'rgba(255,190,110,0.2)'); s.addColorStop(1, 'rgba(255,160,90,0)'); ctx.fillStyle = s; ctx.beginPath(); ctx.moveTo(x - 40, -330); ctx.lineTo(x + 70, -330); ctx.lineTo(x - 170, 400); ctx.lineTo(x - 330, 400); ctx.fill(); } ctx.globalCompositeOperation = 'source-over'; ctx.restore();
    // cut low on the wall, for low water
    const sx = -2790; ctx.save(); ctx.globalAlpha = W.secrets[1].found ? 1 : 0.7; const s = new Path2D(); s.rect(sx - 70, 268, 140, 118); s.moveTo(sx - 44, 366); s.quadraticCurveTo(sx, 382, sx + 44, 366); s.quadraticCurveTo(sx, 354, sx - 44, 366); glow(ctx, s, '#4fc8c0', '#e0fffa', 1.1, 0.8); drawFigure(ctx, { x: sx - 4, y: 362, s: 0.52, f: 1, dye: '#7af0c0', pose: 'stand', phase: 0, look: 1, alpha: 0.8 }, 1); ctx.restore();
    gather(); for (const [a, b, y] of SLABS) for (const x of [a + 46, b - 46]) if (inV(v, x - 60, x + 60)) column(ctx, x, y + 34, roadY(x) + 12);
    for (const [x, y] of CAPS) if (inV(v, x - 60, x + 60)) column(ctx, x, y, roadY(x) + 12, { r: 34 });
    for (const [a, b, y] of SLABS) if (inV(v, a, b)) { const p = new Path2D(); p.rect(a, y, b - a, 34); ctx.fillStyle = STONE; ctx.fill(p); sunlit(ctx, p, a, b, 0.36); const d = new Path2D(); for (let x = a + 16; x < b - 8; x += 22) { d.moveTo(x + 6, y + 17); d.arc(x, y + 17, 6, 0, PI * 2); line(d, x, y + 6, x, y + 28); } LS(ctx, d, 'rgba(255,150,80,0.5)', 1.1); LG(ctx, p, GOLD, GOLDC, 1, 0.7); }
    spill(ctx);
  }
  // ---- the village
  if (inV(v, -1960, -380)) {
    gather(); for (const [i, [a, b, h]] of HOUSES.entries()) if (inV(v, a - 60, b + 80)) {
      const p = poly([[a - 6, -4], [a, -h], [b, -h], [b + 6, -4]]), d = new Path2D(), dk = new Path2D(); ctx.fillStyle = '#3a2214'; ctx.fill(p); sunlit(ctx, p, a, b, 0.4);
      for (let y = -h + 26; y < -10; y += 22) for (let x = a + 10 + hash(y + i) * 30; x < b - 24; x += 46 + 30 * hash(x)) line(d, x, y, x + 15, y); LS(ctx, d, 'rgba(255,200,130,0.2)', 1.2);
      for (let x = a + 20; x < b - 10; x += 34) dk.rect(x, -h + 9, 9, 7); const D = a + (b - a) * (i & 1 ? 0.66 : 0.3); dk.moveTo(D - 21, -4); dk.lineTo(D - 18, -82); dk.lineTo(D + 18, -82); dk.lineTo(D + 21, -4); dk.closePath();
      ctx.fillStyle = '#120806'; ctx.fill(dk); const lit = 0.55 + 0.1 * sin(t * 5 + i) + 0.05 * sin(t * 13 + i); ctx.fillStyle = `rgba(255,170,80,${lit * 0.45})`; ctx.fillRect(D - 18, -80, 36, 76);
      for (let y = -h + 60, k = 0; y < -100; y += 104, k++) for (const u of [0.24, 0.72]) { const X = a + (b - a) * u; ctx.fillStyle = hash(i * 3 + k + u) > 0.35 ? `rgba(255,184,96,${lit})` : '#1a0c0a'; ctx.fillRect(X - 13, y, 26, 30); const w = new Path2D(); w.rect(X - 13, y, 26, 30); line(w, X - 4, y, X - 4, y + 30); line(w, X + 5, y, X + 5, y + 30); LG(ctx, w, GOLD, GOLDC, 0.8, 0.6); }
      ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(D, -40, 0, D, -40, 120); g.addColorStop(0, 'rgba(255,170,80,0.24)'); g.addColorStop(1, 'rgba(255,170,80,0)'); ctx.fillStyle = g; ctx.fillRect(D - 120, -160, 240, 180); ctx.globalCompositeOperation = 'source-over'; LG(ctx, p, GOLD, GOLDC, 1, 0.6); LG(ctx, dk, GOLD, GOLDC, 0.8, 0.6);
      // on its roof: jars, a mat's shade on poles, drying cloth
      const j = new Path2D(); for (const o of i & 1 ? [30, 52, 70] : [b - a - 60, b - a - 36]) { const X = a + o; j.moveTo(X - 6, -h - 26); j.quadraticCurveTo(X - 17, -h - 12, X, -h); j.quadraticCurveTo(X + 17, -h - 12, X + 6, -h - 26); j.closePath(); } fillLit(ctx, j, '#7a3c20', '#ffb070', 1, 0.7);
    }
    spill(ctx);
    // the dovecote, its birds
    if (inV(v, COTE[0] - 330, COTE[0] + 330)) { const [x, h] = COTE, p = poly([[x - 40, -2], [x - 30, -h + 90], [x - 42, -h], [x + 42, -h], [x + 30, -h + 90], [x + 40, -2]]), d = new Path2D(); ctx.fillStyle = '#3a2214'; ctx.fill(p); sunlit(ctx, p, x - 40, x + 40, 0.4); for (let r = 0; r < 9; r++) for (let k = -1; k <= 1; k++) d.rect(x + k * 19 - 4, -h + 26 + r * 40, 8, 10); ctx.fillStyle = '#120806'; ctx.fill(d); glow(ctx, p, GOLD, GOLDC, 1, 0.65);
    const bd = new Path2D(); for (let i = 0; i < 9; i++) { const a = t * (0.5 + 0.04 * i) + i * 0.7, X = x + cos(a) * (130 + 14 * i), Y = -h - 60 + sin(a * 1.3) * 60 - i * 7, f = 7 * sin(t * 9 + i * 2); bd.moveTo(X - 9, Y - f); bd.lineTo(X, Y); bd.lineTo(X + 9, Y - f); } ctx.strokeStyle = 'rgba(255,236,210,0.85)'; ctx.lineWidth = 1.7; ctx.stroke(bd); }
    // a line of washing between two roofs
    const ro = new Path2D(), ax = -1560, ay = -196, bx = -1524, by = -300; line(ro, ax, ay, bx, by); ro.moveTo(-1322, -300); ro.quadraticCurveTo(-1250, -210, -1194, -206); ctx.strokeStyle = 'rgba(255,220,170,0.5)'; ctx.lineWidth = 1.3; ctx.stroke(ro);
    for (let i = 0; i < 4; i++) { const u = 0.25 + i * 0.17, X = -1322 + 128 * u, Y = -300 + (94) * (1 - (1 - u) * (1 - u)) + 4, s = 4 * sin(t * 1.8 + i), c = poly([[X - 9, Y], [X + 9, Y + 3], [X + 9 + s, Y + 36], [X - 9 + s, Y + 32]]); fillLit(ctx, c, ['#e8dcc4', '#b8402c', '#e8dcc4', '#2c8a86'][i], '#ffe0b0', 0.8, 0.6); }
  }
  const go = (a, b, sp, ph) => { const l = b - a, u = ((t * sp + ph) % (2 * l) + 2 * l) % (2 * l); return u < l ? [a + u, 1] : [b - (u - l), -1]; };
  for (const [a, b, sp, ph, k] of [[-5560, -4600, 40, 100, 2], [-1840, -1240, 34, 0, 0], [-1150, -620, 30, 300, 1], [-1000, -420, 42, 500, 0]]) { const [x, f] = go(a, b, sp, ph); if (inV(v, x - 60, x + 60)) villager(ctx, x, roadY(x) - 1, 1, f, t * sp / 8, k, GOLD); }
}

export function drawRoadMid(ctx, R, v, W) {
  if (v.x0 > -200) return;
  const t = R.t, S = W.scales;
  // the decks' lines
  const dk = new Path2D(); for (const p of W.polys) if (inV(v, p[0][0], p[p.length - 1][0])) p.forEach(([x, y], i) => i ? dk.lineTo(x, y - W.OFF) : dk.moveTo(x, y - W.OFF)); glow(ctx, dk, GOLD, '#fffaf0', 2.2, 1);
  // ---- the scales
  if (inV(v, SC.x - 300, SC.x + 300)) {
    const a = S.u * 0.24, bx = k => SC.x + k * SC.arm * cos(a), by = k => SC.top - k * SC.arm * sin(a) * 2, p = new Path2D(), b = new Path2D(), ch = new Path2D();
    p.moveTo(SC.x - 9, -10); p.lineTo(SC.x - 6, SC.top); p.lineTo(SC.x + 6, SC.top); p.lineTo(SC.x + 9, -10); p.moveTo(SC.x - 50, -10); p.lineTo(SC.x - 34, -30); p.lineTo(SC.x + 34, -30); p.lineTo(SC.x + 50, -10); fillLit(ctx, p, '#33230f', GOLD, 1.2, 0.9);
    b.moveTo(bx(-1), by(-1)); b.lineTo(bx(1), by(1)); ctx.strokeStyle = '#33230f'; ctx.lineWidth = 11; ctx.stroke(b); glow(ctx, b, GOLD, GOLDC, 2, 1);
    const f = new Path2D(); f.moveTo(SC.x, SC.top - 8); f.quadraticCurveTo(SC.x - 22, SC.top - 58, SC.x + 6, SC.top - 92); f.quadraticCurveTo(SC.x + 24, SC.top - 60, SC.x, SC.top - 8); line(f, SC.x, SC.top - 8, SC.x + 4, SC.top - 86); fillLit(ctx, f, '#e8dcc4', '#8af0e0', 1, 0.9);   // the feather, on the post
    for (const k of [-1, 1]) {
      const X = SC.x + k * SC.arm, y = SC.rest - k * S.u * SC.drop; line(ch, bx(k), by(k), X - SC.r, y); line(ch, bx(k), by(k), X + SC.r, y);
      const pan = new Path2D(); pan.moveTo(X - SC.r - 6, y); pan.quadraticCurveTo(X, y + 46, X + SC.r + 6, y); pan.closePath(); fillLit(ctx, pan, '#5a3410', GOLD, 1.6, 1); const e = new Path2D(); line(e, X - SC.r - 6, y, X + SC.r + 6, y); glow(ctx, e, GOLD, '#fff', 2.4, 1);
      if (k > 0) { const q = 1 + 0.06 * sin(t * 4.6) + 0.04 * sin(t * 9.2), h = new Path2D(); h.moveTo(X, y - 2); h.bezierCurveTo(X - 40 * q, y - 30 * q, X - 30 * q, y - 62 * q, X, y - 44 * q); h.bezierCurveTo(X + 30 * q, y - 62 * q, X + 40 * q, y - 30 * q, X, y - 2); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(X, y - 30, 0, X, y - 30, 100); g.addColorStop(0, `rgba(255,80,60,${0.35 + 0.3 * S.flash})`); g.addColorStop(1, 'rgba(255,80,60,0)'); ctx.fillStyle = g; ctx.fillRect(X - 100, y - 130, 200, 200); ctx.globalCompositeOperation = 'source-over'; fillLit(ctx, h, '#8a1c20', '#ff6a5a', 1.4, 1); }
    }
    ctx.strokeStyle = 'rgba(255,214,140,0.75)'; ctx.lineWidth = 1.4; ctx.stroke(ch);
  }
}
// in front of it all: sand going by on the wind, thick at the ground, out in the dunes
export function drawRoadFront(ctx, R, v) {
  const k = max(0, min(1, (-5300 - (v.x0 + v.x1) / 2) / 900)); if (k <= 0) return;
  const t = R.t, p = new Path2D(), W = v.x1 - v.x0; for (let i = 0; i < 46; i++) { const sp = 260 + 240 * hash(i), x = v.x0 + (((hash(i + 50) * W + t * sp - v.x0 * 1) % W) + W) % W, y = roadY(x) - 6 - 190 * hash(i + 9) * hash(i + 9) + 6 * sin(t * 2 + i); p.moveTo(x, y); p.lineTo(x - 30 - 50 * hash(i + 3), y + 3); }
  ctx.strokeStyle = `rgba(255,206,140,${0.32 * k})`; ctx.lineWidth = 1.5; ctx.stroke(p);
  for (const c of KEYS) { if (c[1] > -100 || !inV(v, c[0] - 100, c[0] + 260)) continue; const q = new Path2D(); for (let i = 0; i < 9; i++) { const u = (t * 0.7 + i / 9) % 1; q.moveTo(c[0] + u * 190, c[1] - 6 - 40 * u - i * 2); q.lineTo(c[0] + u * 190 - 36, c[1] - 2 - 32 * u - i * 2); } ctx.strokeStyle = `rgba(255,220,160,${0.4 * k})`; ctx.stroke(q); }   // smoking off the crests
}
