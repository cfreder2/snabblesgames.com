/*
 * The city on the way to THE WORKSHOP (workshop.js): from the hill where he tried a wing, down
 * into Florence. World x -7,900 to -420; the courtyard goes on from there. The rule is the
 * workshop's, met out of doors: everything answers a weight, and you are one.
 *
 *   1  the hills        -7,900 to -5,650: from 700 up, down the vine terraces. LOW the steps;
 *                       MIDDLE two children and a plank: one comes down, you go up; HIGH the
 *                       tried wing on its wire, quick if you stand forward and slow if back
 *   2  the river        -5,650 to -3,750: a gate tower, and a bridge with shops on it. LOW the
 *                       bridge; MIDDLE the shops' roofs, by the nets that go down and come up
 *                       against a basket of stones
 *   3  the building     -3,750 to -2,080: a giant half out of his marble. LOW under him; MIDDLE
 *      site             the treadwheel crane, which carries you up the scaffold; HIGH the
 *                       counterweight: a tub, and a stone let go
 *   4  the dyers' lanes -2,080 to -420: LOW the market; MIDDLE the lines of wet cloth, which give
 *                       under you and give it back; HIGH the roofs and the loggia
 *
 * Heights are written up; y is down.
 */
import { makeMover } from '../traps.js';
import { makeDriven } from '../plants.js';
import { glow } from '../draw.js';
import { hash, ss, mod, P, pg, pl, seg, inV, sheet, lay, lamp, crowd, dyed, people, pace, crossing, stepOff } from './drawn.js';
const { sin, cos, abs, max, min, floor, round, PI, atan2, hypot } = Math;
const BRASS = '#ffc44a', BRASSC = '#fff6d0', TERRA = '#ff8a4a', TERC = '#ffe8d0', PLAS = '#ffb47a', CREAM = '#fff0dc', WOODC = '#d89a5a', LEAF = '#9adf6a', LEAFC = '#ecffd8', MARB = '#f4ecff';
const up = pts => pts.map(([x, h]) => [x, -h]);

export const CITY0 = -7900;
const BR = { x0: -5350, x1: -3750 }, deckH = x => 110 + 70 * sin(PI * (x - BR.x0) / (BR.x1 - BR.x0)), RIV = { x0: -5110, x1: -3990, y: 40 };
export const HILLS = Object.assign(up([[-9100, 800], [-7950, 705], [-7300, 660], [-7190, 652], [-7186, 572], [-6900, 552], [-6896, 462], [-6480, 442], [-6476, 352], [-6100, 326], [-5900, 240], [-5650, 146], [-5480, 114], [BR.x0, 108], [-5305, 60], [-5280, 10], [-5125, 8], [RIV.x0, -60]]), { body: 'rock' });
export const STREETS = up([[RIV.x1, -60], [RIV.x1 + 15, 8], [-3830, 10], [-3795, 60], [BR.x1, 108], [-3600, 112], [-3500, 130], [-2080, 130], [-1960, 100], [-1500, 92], [-1380, 60], [-900, 50], [-760, 20], [-420, 0]]);
const SPAN = Array.from({ length: 41 }, (_, i) => { const x = BR.x0 + i * 40; return [x, -deckH(x)]; });
const at = (P, x) => { if (x <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (x < P[i][0]) { const [ax, ay] = P[i - 1], [bx, by] = P[i]; return bx === ax ? by : ay + (by - ay) * (x - ax) / (bx - ax); } return P[P.length - 1][1]; };
export const cityY = x => x < BR.x0 ? at(HILLS, x) : x > BR.x1 ? at(STREETS, x) : at(SPAN, x);
const gh = x => -cityY(x);
// the wing's wire: from the brow of the hill to the gate tower
const WIRE = { x0: -7265, h0: 690, x1: -5735, h1: 482 }, wireH = u => WIRE.h0 + (WIRE.h1 - WIRE.h0) * u - 95 * sin(PI * u);
const PLANK = { x: -6690, h: 486, half: 118, T: 2.4 }, PERG = [-6470, -6120, 575], GATE = { x0: -5640, x1: -5480, top: 470 };
// houses you may walk the roofs of: x0, x1, eave, ridge, what it is
const HOUSES = [[-6040, -5800, 430, 505, 'farm'], [-5245, -5065, 350, 415, 'shop'], [-5055, -4865, 405, 480, 'shop'], [-4235, -4045, 400, 475, 'shop'], [-4035, -3850, 340, 405, 'shop'], [-1985, -1725, 430, 505, 'house'], [-1400, -1170, 500, 585, 'house']];
const roofOf = ([a, b, e, r]) => { const s = (r - e) * 1.25; return up([[a - 18, e - 12], [a + s, r], [b - s, r], [b + 18, e - 12]]); };
const WALKWAY = [-4850, -4250, 354, 384];   // over the bridge's open middle
const NETS = [{ x: -4985, mast: -5150, top: 500, ph: 0 }, { x: -4150, mast: -4300, top: 500, ph: 4.6 }], NT = 9.2;
const CRANE = { x: -3560, R: 112, px: -3345, lo: 138, hi: 622 }, SCAF = [295, 455, 615], SX = [[-3270, -3060], [-2790, -2580]], GIANT = -2925, HAND = [-2998, -2904, 562];
const TUB = { x: -2470, st: -2360, lo: 138, hi: 470, top: 640 };
const LINES = [[-1712, -1412, 330], [-1712, -1412, 480], [-1160, -835, 290], [-1160, -835, 430]], LOG = { x0: -830, x1: -490, h: 350 };
const DYE = ['#c8324a', '#2f6ad8', '#e8a020', '#3aa06a', '#9a4ad0', '#f0e2c8'];

export function buildCity(ledge) {
  const deck = Object.assign(SPAN.map(q => q.slice()), { cloud: true, paved: true, under: 18 }), L = (a, b, h) => ledge(a, b, -h, 13);
  const cl = pts => Object.assign(pts, { cloud: true, paved: true, under: 16 });
  const W = {
    polys: [deck, L(...PERG), L(GATE.x0 - 14, GATE.x1 + 14, GATE.top), ...[...HOUSES, WALKWAY].map(h => cl(roofOf(h))), ...SCAF.flatMap(h => SX.map(([a, b]) => L(a, b, h))), L(...HAND), L(LOG.x0, LOG.x1, LOG.h)],
    br: BR, wing: { u: 0, v: 0, st: 'wait', t: 0, lean: 0, on: false }, plank: { a: -0.2, t: 0, kid: 0 }, crane: { h: CRANE.lo, turn: 0 }, tub: { h: TUB.lo, st: 'rest', t: 0, v: 0 }, sag: LINES.map(() => ({ d: 0, v: 0, x: 0, was: false })), flock: -1, sc: null,
    checkpoints: [[-7700, -684], [-6420, -347], [-5400, -112], [-3560, -122], [-2060, -124], [-900, -50]].map(([x, y]) => ({ x, y: cityY(x) })),
    hints: [
      { x: -7600, y: -920, title: 'THE TRIED WING', line: 'the first one, on a wire · stand forward and it is quick, back and it is slow' },
      { x: -6800, y: -760, title: 'THE PLANK', line: 'one comes down · the other goes up' },
      { x: -5300, y: -640, title: 'THE BRIDGE OF SHOPS', line: 'over it by the street, or its roofs · the nets go down, and come up' },
      { x: -3480, y: -400, title: 'THE TREADWHEEL', line: 'a man walks, and never gets anywhere · the stone does' },
      { x: -2490, y: -430, title: 'THE COUNTERWEIGHT', line: 'stand in the tub · they let the stone go' },
      { x: -1800, y: -700, title: 'THE DYERS\' LANES', line: 'a wet cloth gives · {jump} as it gives it back' },
    ],
    secret: { id: 'hand', x: -2950, y: -HAND[2] - 26, r: 62, title: 'IN THE GIANT\'S HAND', line: 'a chisel, a heel of bread, a flower in a cup · he was in there all along' },
    hang({ add, calm, dove }) {
      const mv = (half, f, o) => { const p = add(makeMover(half, f, { r: 4, n: 3, ...o })); p.noDraw = true; return p; };
      const G = this.wing; G.pl = mv(92, () => ({ x: WIRE.x0 + (WIRE.x1 - WIRE.x0) * G.u, y: -wireH(G.u), a: this.wing.lean }), { n: 4 });
      this.plank.pl = mv(PLANK.half, () => ({ x: PLANK.x, y: -PLANK.h, a: this.plank.a }), { n: 5 });
      // the nets: down into the river, a while, and up over the roofs with what is in them
      const netH = (n, t) => { const u = mod(t + n.ph, NT); return u < 1.5 ? -30 : u < 4.6 ? -30 + (n.top + 30) * ss((u - 1.5) / 3.1) : u < 6.6 ? n.top : n.top - (n.top + 30) * ss((u - 6.6) / 2.6); };
      this.nets = NETS.map(n => ({ ...n, pl: mv(76, t => ({ x: n.x, y: -netH(n, t), a: 0.02 * sin(t * 1.3 + n.x) })) }));
      const C = this.crane; C.pl = mv(66, t => { const u = mod(t, 15), k = u < 6 ? ss(u / 6) : u < 8.4 ? 1 : u < 13 ? 1 - ss((u - 8.4) / 4.6) : 0; const h = CRANE.lo + (CRANE.hi - CRANE.lo) * k; C.turn = -h / 46; C.v = h - C.h; C.h = h; return { x: CRANE.px, y: -h, a: 0.015 * sin(t * 1.9) }; });
      const T = this.tub; T.pl = mv(48, () => ({ x: TUB.x, y: -T.h, a: 0 }));
      // the lines of cloth: they hang, and hang lower where you stand
      this.sag.forEach((s, i) => { const [a, b, h] = LINES[i], N = 11, p = Array.from({ length: N }, (_, k) => [a + (b - a) * k / (N - 1), -h]); s.pl = add(makeDriven('cloth', p, p.map(() => 4), pl => { const C2 = pl.chains[0].nodes; for (let k = 0; k < N; k++) { const n = pl.nodes[C2[k]], x = p[k][0], u = k / (N - 1), q = max(0.12, min(0.88, (s.x - a) / (b - a))), w = u < q ? u / q : (1 - u) / (1 - q); n.x = x; n.y = -h + 20 * sin(PI * u) + s.d * w * (2 - w); } })); s.pl.noDraw = true; });
      for (const [k, x, h] of [['fly', -7480, 830], ['fly', -6560, 800], ['fly', -6380, 730], ['fly', -6200, 700], ['fly', -5900, 660], ['fly', -5560, 620], ['fly', -4980, 620], ['fly', -4330, 620], ['fly', -3950, 560], ['fly', -3345, 760], ['fly', -2690, 770], ['fly', -2400, 860], ['fly', -1860, 640], ['fly', -1560, 620], ['fly', -1290, 720], ['fly', -1000, 570], ['fly', -660, 500], ['fly', -520, 440]]) calm(k, x, -h);
      for (const [x, h] of [[-7030, 850], [-6780, 810], [-5330, 700], [-4760, 680], [-4560, 700], [-3680, 640], [-2200, 900], [-2040, 820], [-1420, 760], [-340, 380]]) dove(x, -h);
    },
    update(dt, t, m, fx) {
      const alive = m.state !== 'dead', on = p => alive && m.state === 'ground' && !!m.surf && m.surf.ch.plant === p, near = (x, d = 900) => fx && abs(m.pos.x - x) < d;
      const cast = (vx, vy, p, cols) => { m.leaveSurface(); m.leftT = 0.16; m.vel.x = vx; m.vel.y = vy; if (fx) { fx.sfx('rebound', p); fx.ring(m.pos.x, m.pos.y + 14, cols[0], 90); fx.burst(m.pos.x, m.pos.y + 14, 12, cols, 260); } };
      if (alive && m.state === 'ground') crossing(m, this.ground, BR);
      stepOff(m, dt, on(this.plank.pl) || (this.wing.st === 'end' && on(this.wing.pl)) || (this.crane.h > 595 && on(this.crane.pl)) || (m.pos.y < -470 && this.nets.some(n => on(n.pl))) || this.sag.some(s => on(s.pl)) || (this.tub.st === 'rest' && on(this.tub.pl)));
      // ---- the wing: your weight is what steers it, forward or back
      const G = this.wing, o = on(G.pl), D = WIRE.x1 - WIRE.x0, gx = WIRE.x0 + D * G.u, off = o ? max(-1, min(1, (m.pos.x - gx) / 80)) : 0; G.t += dt; G.idle = o ? 0 : (G.idle || 0) + dt;
      let want = 0;
      if (G.st === 'wait') { G.u = 0; if (o && G.t > 0.4) { G.st = 'go'; G.t = 0; if (fx) { fx.sfx('release', 300); fx.shake(2); } } else if (!o) G.t = 0; }
      else if (G.st === 'go') { want = 270 + 150 * off; if (G.u > 0.86) want *= max(0.25, (1 - G.u) / 0.14); if (G.idle > 3.2) { G.st = 'back'; } if (G.u >= 0.999) { G.st = 'end'; G.t = 0; if (o && fx) { fx.sfx('impact'); fx.shake(3); } } }
      else if (G.st === 'end') { if (G.idle > 1.5) G.st = 'back'; }
      else { want = -420; if (o) { G.st = 'go'; } if (G.u <= 0.001) { G.st = 'wait'; G.t = 0; } }
      G.v += max(-600 * dt, min(420 * dt, want - G.v)); G.u = max(0, min(1, G.u + G.v * dt / D)); G.lean += ((G.st === 'go' ? 0.1 + 0.16 * off : 0.02) - G.lean) * min(1, dt * 4);
      // ---- the children's plank: up in the air, she comes down, and up goes whoever is on this end
      const Q = this.plank, u0 = Q.t; Q.t = mod(Q.t + dt, PLANK.T); Q.kid = Q.t < 0.9 ? sin(PI * Q.t / 0.9) : 0;
      if (u0 < 0.9 && Q.t >= 0.9) { if (near(PLANK.x, 700)) fx.sfx('knock'); if (on(Q.pl) && m.pos.x < PLANK.x - 6) { const k = min(1, (PLANK.x - m.pos.x) / 90); cast(230 + 130 * k, -820 - 330 * k, 620, [LEAF, '#ffffff']); } }
      Q.a += ((Q.t > 0.9 && Q.t < 1.7 ? 0.24 : -0.24) - Q.a) * min(1, dt * (Q.t > 0.9 && Q.t < 1.1 ? 26 : 6));
      // ---- the counterweight: somebody in the tub, and up there they knock the stone off
      const T = this.tub, oT = on(T.pl); T.t += dt;
      if (T.st === 'rest') { T.h = TUB.lo; if (!oT) T.t = 0; else if (T.t > 0.75) { T.st = 'up'; T.t = 0; T.v = 0; if (fx) { fx.sfx('whoosh' in fx ? 'whoosh' : 'whiff'); fx.sfx('knock'); } } }
      else if (T.st === 'up') { T.v += 5200 * dt; T.h += T.v * dt; if (T.h >= TUB.hi) { T.h = TUB.hi; T.st = 'hold'; T.t = 0; if (oT) { cast(340, -1240, 420, [BRASS, '#ffffff']); } if (near(TUB.x)) { fx.sfx('impact'); fx.shake(6); fx.burst(TUB.st, -140, 14, ['#d8c8b8', '#ffb47a'], 220); } } }
      else if (T.st === 'hold') { if (T.t > 1.3) { T.st = 'wind'; T.t = 0; } }
      else { T.h = TUB.lo + (TUB.hi - TUB.lo) * (1 - ss(T.t / 2.6)); if (T.t >= 2.6) { T.st = 'rest'; T.t = 0; } }
      // ---- the cloth: it gives by how hard you land, and gives it back: jump as it does
      this.sag.forEach((s, i) => {
        const c = on(s.pl), [a, b] = LINES[i]; if (c) { if (!s.was) s.v += 300 + 0.35 * max(0, s.fall || 0); s.x = m.pos.x; }
        else if (s.was && m.state === 'air' && m.vel.y < -300) { const k = max(0, min(1, -s.v / 260)); if (k > 0.15) { m.vel.y -= 420 * k; if (fx) { fx.sfx('rebound', 560); fx.ring(m.pos.x, m.pos.y + 16, DYE[i], 90); } } s.v += 260; }
        if (m.state === 'air' && m.pos.x > a && m.pos.x < b) s.fall = max(0, m.vel.y);
        s.was = c; s.v += ((c ? 30 : 0) - s.d) * 95 * dt - s.v * 3.2 * dt; s.d += s.v * dt; if (s.d > 62) { s.d = 62; s.v = min(0, s.v); } if (s.d < -16) { s.d = -16; s.v = max(0, s.v); }
      });
      // ---- the pigeons in the market: up, all of them, when you come
      if (this.flock < 0) { if (alive && m.pos.x > -1250 && m.pos.x < -850 && m.pos.y > -160) { this.flock = 0; if (fx) fx.sfx('whiff'); } } else { this.flock += dt; if (this.flock > 9 && abs(m.pos.x + 1040) > 700) this.flock = -1; }
    },
  };
  return W;
}

/* ================================================================ drawn */
const y = h => -h;
const cypress = (q, x, b, h) => { const f = q.F('#14261c'), l = q.S('rgba(154,223,106,0.42)', 1.4), g = q.F('rgba(255,190,110,0.13)'), w = h * 0.105; f.moveTo(x - w * 0.5, y(b)); f.bezierCurveTo(x - w * 1.5, y(b + h * 0.3), x - w * 0.9, y(b + h * 0.7), x, y(b + h)); f.bezierCurveTo(x + w * 0.9, y(b + h * 0.7), x + w * 1.5, y(b + h * 0.3), x + w * 0.5, y(b)); f.closePath(); g.moveTo(x, y(b + h)); g.bezierCurveTo(x + w * 0.9, y(b + h * 0.7), x + w * 1.5, y(b + h * 0.3), x + w * 0.5, y(b)); g.bezierCurveTo(x + w * 0.5, y(b + h * 0.4), x + w * 0.2, y(b + h * 0.7), x, y(b + h)); l.moveTo(x - w * 0.5, y(b)); l.bezierCurveTo(x - w * 1.5, y(b + h * 0.3), x - w * 0.9, y(b + h * 0.7), x, y(b + h)); l.bezierCurveTo(x + w * 0.9, y(b + h * 0.7), x + w * 1.5, y(b + h * 0.3), x + w * 0.5, y(b)); for (let k = 1; k < 6; k++) { const u = k / 6; l.moveTo(x + w * 0.7 * (1 - u) - 3, y(b + h * u * 0.9)); l.lineTo(x + w * 0.2, y(b + h * (u * 0.9 + 0.1))); l.moveTo(x - w * 0.8 * (1 - u) - 1, y(b + h * (u * 0.9 - 0.05))); l.lineTo(x - w * 0.3, y(b + h * (u * 0.9 + 0.06))); } };
const archP = (p, x, b, w, h) => { const r = w / 2; p.moveTo(x - r, y(b)); p.lineTo(x - r, y(b + h - r)); p.arc(x, y(b + h - r), r, PI, 2 * PI); p.lineTo(x + r, y(b)); p.closePath(); };
const PLASTER = ['#4a2a1c', '#54301e', '#4a2430', '#40302c'];
function casa(S, [x0, x1, e, r, kind], b, i) {
  const q = S.at(x0 - 60, x1 + 60), w = x1 - x0, wall = q.F(PLASTER[i & 3]), dk = q.F('#1a0d0c', 0.9), lit = q.F('#ffbe62', 0.85), warm = q.F('#a8582c', 0.55), st = q.S('rgba(255,196,140,0.42)', 1.4), ed = q.G(PLAS, TERC, 0.8, 0.5), sh = q.F('#2c5a4a'), she = q.S('rgba(150,230,190,0.55)', 1.2);
  pg(wall, [[x0, y(b - (kind === 'shop' ? 14 : 46))], [x0, y(e)], [x1, y(e)], [x1, y(b - (kind === 'shop' ? 14 : 46))]]); seg(ed, x0, y(b), x0, y(e)); seg(ed, x1, y(b), x1, y(e)); q.F('rgba(255,206,140,0.10)').rect(x0, y(e), w * 0.34, e - b);
  const n = max(2, round(w / 78)), cw = w / n;
  if (kind === 'shop') {   // open to the street: a counter let down, what is sold hung over it, somebody behind
    const wares = q.F(['#ffd27a', '#ff8a6a', '#8ad0c0', '#e8b0ff'][i & 3], 0.95), cnt = q.G(WOODC, CREAM, 1, 0.7); for (let k = 0; k < n; k++) { const X = x0 + (k + 0.5) * cw; archP(dk, X, b, cw - 16, 122); archP(st, X, b, cw - 16, 122); archP(lit.g || (lit.g = q.F('#ffb050', 0.42)), X, b + 38, cw - 28, 76); q.lamp(X, y(b + 80), 90, 0.32); seg(cnt, X - cw / 2 + 6, y(b + 40), X + cw / 2 - 6, y(b + 40)); seg(cnt, X - cw / 2 + 14, y(b + 40), X - cw / 2 + 24, y(b + 8)); for (let j = 0; j < 5; j++) { const wx = X - cw * 0.32 + j * cw * 0.16, wy = b + 92 - 5 * (j & 1); seg(st, wx, y(wy + 14), wx, y(wy)); if (i & 1) wares.rect(wx - 3, y(wy), 6, 13); else { wares.moveTo(wx + 5, y(wy - 4)); wares.arc(wx, y(wy - 4), 5, 0, PI * 2); } } }
    // the struts it leans out over the river on
    const ss2 = q.G(WOODC, CREAM, 0.9, 0.45); for (let X = x0 + 24; X < x1; X += 52) seg(ss2, X, y(b - 20), X + 14, y(b - 46));
  } else { const X = x0 + cw * 0.5; archP(dk, X, b, 52, 104); archP(ed, X, b, 52, 104); for (let k = 1; k < n; k++) { const Z = x0 + (k + 0.5) * cw; archP(warm, Z, b + 26, 38, 64); archP(st, Z, b + 26, 38, 64); } }
  const f0 = b + (kind === 'shop' ? 146 : 132); seg(st, x0, y(f0), x1, y(f0)); seg(st, x0, y(f0 + 6), x1, y(f0 + 6));
  for (let h = f0 + 18, f = 0; h + 62 < e; h += 98, f++) for (let k = 0; k < n; k++) { const X = x0 + (k + 0.5) * cw, on = hash(x0 + k * 5 + f * 3) < 0.55; archP(on ? lit : dk, X, h, 30, 58); archP(st, X, h, 30, 58); if (on) q.lamp(X, y(h + 30), 54, 0.26); for (const s of [-1, 1]) { sh.rect(X + s * 23 - 7, y(h + 48), 14, 48); she.rect(X + s * 23 - 7, y(h + 48), 14, 48); for (let j = 1; j < 5; j++) seg(she, X + s * 23 - 7, y(h + j * 10), X + s * 23 + 7, y(h + j * 10)); } if (hash(k + f + x0) < 0.4) { q.F('#c8643a').rect(X - 17, y(h), 34, 9); const l = q.S(LEAF, 1.6), fl = q.F('#ff7a8a'); for (let j = 0; j < 7; j++) { seg(l, X - 13 + j * 4.4, y(h), X - 15 + j * 5, y(h + 11 + 4 * (j & 1))); if (j & 1) { fl.moveTo(X - 12 + j * 5, y(h + 15)); fl.arc(X - 15 + j * 5, y(h + 15), 3, 0, PI * 2); } } } }
  tiles(q, x0, x1, e, r);
}
function tiles(q, x0, x1, e, r) {
  const s = (r - e) * 1.25, R = q.F('#8a3c1e'), ln = q.S('rgba(255,170,110,0.6)', 1.3), un = q.F('#2a120c'), ed = q.S('rgba(255,170,110,0.8)', 1.4); pg(R, [[x0 - 18, y(e - 12)], [x0 + s, y(r)], [x1 - s, y(r)], [x1 + 18, y(e - 12)]]); un.rect(x0 - 12, y(e - 12), x1 - x0 + 24, 9); seg(ed, x0 - 18, y(e - 12), x1 + 18, y(e - 12));
  for (let k = 0, h = e; h < r - 4; h += 15, k++) { const u = (h - e) / (r - e), a = x0 + s * u, c = x1 - s * u; for (let X = a + (k & 1) * 8; X < c - 8; X += 17) { ln.moveTo(X, y(h)); ln.quadraticCurveTo(X + 8, y(h - 8), X + 16, y(h)); } }
}

function scene() {
  const B = sheet(), M = sheet(), F = sheet();
  // ---- the hills behind: vines in rows, a villa, cypresses along the crest
  const crest = x => 400 + 70 * sin(x / 420 + 1) + 34 * sin(x / 170) + 230 * ss((-6350 - x) / 700) - 330 * ss((x + 5850) / 700);
  for (let X0 = -9000; X0 < -5040; X0 += 480) {
    const q = B.at(X0, X0 + 480), top = []; q.pic = [-1000, 120]; for (let x = X0; x <= X0 + 480; x += 24) top.push([x, y(crest(x))]); pg(q.F('#4c3a2e'), [...top, [X0 + 480.5, 120], [X0, 120]]); pg(q.F('rgba(255,180,100,0.10)'), [...top, ...top.map(([x, Y]) => [x, Y + 60]).reverse()]); pl(q.S('rgba(255,214,160,0.7)', 1.4), top);
    const v = q.S('rgba(150,190,90,0.5)', 5), v2 = q.S('rgba(210,230,130,0.35)', 1.3); for (let r = 0; r < 13; r++) { const f = x => crest(x) - 34 - r * 36 - 14 * sin(x / 140 + r * 0.6); const g = floor(X0 / 480) * 7 + r; if (hash(g) < 0.2) continue; for (let x = X0; x < X0 + 480; x += 24) if (hash(floor(x / 72) + r * 13) > 0.12) { v.moveTo(x + 2, y(f(x))); v.lineTo(x + 21, y(f(x + 21))); v2.moveTo(x + 2, y(f(x) + 4)); v2.lineTo(x + 21, y(f(x + 21) + 4)); } }
    if (X0 < -5700) for (let k = 0; k < 6; k++) if (hash(X0 + k) < 0.7) { const cx = X0 + 40 + k * 74, h = 70 + 50 * hash(cx), b = crest(cx) - 6, f = q.F('#1c2c22'); f.moveTo(cx - 5, y(b)); f.quadraticCurveTo(cx - 13, y(b + h * 0.4), cx, y(b + h)); f.quadraticCurveTo(cx + 13, y(b + h * 0.4), cx + 5, y(b)); }
    if (X0 === -6600 || X0 === -8040) { const hx = X0 + 250, b = crest(hx) - 14; q.F('#7a4a30').rect(hx - 60, y(b + 54), 120, 60); q.F('#7a4a30').rect(hx + 26, y(b + 100), 34, 60); pg(q.F('#b05028'), [[hx - 68, y(b + 52)], [hx - 50, y(b + 72)], [hx + 22, y(b + 72)], [hx + 26, y(b + 52)]]); pg(q.F('#b05028'), [[hx + 20, y(b + 98)], [hx + 43, y(b + 116)], [hx + 66, y(b + 98)]]); const l = q.F('#ffd890'); for (let k = 0; k < 4; k++) l.rect(hx - 50 + k * 20, y(b + 36), 8, 13); l.rect(hx + 39, y(b + 86), 8, 12); }
  }
  // ---- dry walls between the terraces, vines on their poles, olives
  for (const [a, h, d] of [[-7186, 652, 80], [-6896, 552, 90], [-6476, 442, 90]]) { const q = F.at(a - 60, a + 20), f = q.F('#5a3a2a'), s = q.S('rgba(255,206,150,0.5)', 1.3); f.rect(a - 32, y(h) + 3, 30, d - 2); for (let r = 0; r * 15 < d - 4; r++) { seg(s, a - 32, y(h) + 3 + r * 15, a - 2, y(h) + 3 + r * 15); seg(s, a - 22 + (r & 1) * 11, y(h) + 3 + r * 15, a - 22 + (r & 1) * 11, min(y(h) + 18 + r * 15, y(h) + d)); } }
  for (const [a, b] of [[-7140, -6930], [-6500, -6500], [-6440, -6140], [-7860, -7680]]) for (let x = a; x < b; x += 52) { const g = gh(x), q = B.at(x - 40, x + 40), p = q.S('#a8743a', 2.4), l = q.F('#3c5c22', 0.95), le = q.S('rgba(190,230,110,0.75)', 1.3), gr = q.F('#7a3a8a'); seg(p, x, y(g - 3), x, y(g + 66)); for (let k = 0; k < 7; k++) { const X = x - 20 + 40 * hash(x + k), Y = g + 24 + 40 * hash(x * 2 + k), s = 7 + 5 * hash(k + x * 3), L = [[X - s, y(Y)], [X - s * 0.3, y(Y + s)], [X + s, y(Y + s * 0.3)], [X + s * 0.4, y(Y - s)]]; pg(l, L); pg(le, L); } for (let k = 0; k < 6; k++) { const X = x + 7 + (k % 3) * 5 - floor(k / 3) * -2.5, Y = g + 30 - floor(k / 3) * 6; gr.moveTo(X + 3, y(Y)); gr.arc(X, y(Y), 3, 0, PI * 2); } }
  for (const [x, h] of [[-7830, 250], [-7520, 300], [-7455, 230], [-7090, 240], [-6060, 230], [-5720, 210], [-5690, 280]]) cypress(B.at(x - 60, x + 60), x, gh(x) - 6, h);
  // ---- where the wing was built: a mast on the brow, his table, drawings held down with stones
  { const q = B.at(-7420, -7180), e = q.G(WOODC, CREAM, 1.6, 0.75), x = WIRE.x0; seg(e, x - 54, y(640), x - 20, y(870)); seg(e, x + 40, y(640), x - 20, y(870)); seg(e, x - 40, y(740), x + 14, y(740)); const t = q.G(WOODC, CREAM, 1.1, 0.7), g = gh(-7560); seg(t, -7610, y(g + 46), -7500, y(g + 46)); seg(t, -7600, y(g + 46), -7606, y(g)); seg(t, -7510, y(g + 46), -7504, y(g)); const p = q.F('#f6e2b4', 0.9), k = q.S('#8a4a1a', 1.2); pg(p, [[-7602, y(g + 49)], [-7560, y(g + 49)], [-7556, y(g + 74)], [-7598, y(g + 74)]]); pl(k, [[-7594, y(g + 55)], [-7580, y(g + 68)], [-7564, y(g + 58)]]); q.x0 = -7640; }
  // ---- the pergola
  { const [a, b, h] = PERG, q = B.at(a - 30, b + 30), e = q.G('#c88a4a', CREAM, 1.2, 0.6), l = q.F('#36561f', 0.95), le = q.S('rgba(190,230,110,0.75)', 1.3), gr = q.F('#8a429a'), ge = q.S('rgba(240,180,255,0.6)', 1); for (let x = a + 20; x < b; x += 77) { seg(e, x, y(h - 6), x, y(gh(x))); seg(e, x, y(h - 60), x + 38, y(h - 8)); } for (let k = 0; k < 46; k++) { const X = a + (b - a) * hash(k + 0.5), Y = h - 12 - 46 * hash(k + 9) ** 1.5, s = 8 + 7 * hash(k + 3), L = [[X - s, y(Y)], [X - s * 0.3, y(Y + s * 0.8)], [X + s, y(Y + s * 0.3)], [X + s * 0.2, y(Y - s)]]; pg(l, L); pg(le, L); } for (let k = 0; k < 7; k++) { const X = a + 34 + k * 46; for (let r = 0; r < 4; r++) for (let j = 0; j < 4 - r; j++) { const u = X + (j - (3 - r) / 2) * 8, Y = h - 26 - r * 8; gr.moveTo(u + 4.4, y(Y)); gr.arc(u, y(Y), 4.4, 0, PI * 2); if (j === 0) { ge.moveTo(u, y(Y + 3)); ge.arc(u, y(Y), 3, -PI / 2, PI, true); } } } }
  // ---- the gate in the city's wall
  { const { x0, x1, top } = GATE, x = (x0 + x1) / 2, q = B.at(x0 - 330, x1 + 60), w = q.F('#5a3a2a'), s = q.S('rgba(255,206,150,0.4)', 1.3), e = q.G(PLAS, TERC, 1.1, 0.7), dk = q.F('#1a0d0c'), li = q.F('#ffbe62', 0.9); w.rect(x0, y(top), x1 - x0, top - 80); for (let h = 170, r = 0; h < top; h += 24, r++) { seg(s, x0, y(h), x1, y(h)); for (let X = x0 + (r & 1 ? 20 : 40); X < x1; X += 40) seg(s, X, y(h), X, y(min(top, h + 24))); } seg(e, x0, y(100), x0, y(top)); seg(e, x1, y(100), x1, y(top)); archP(dk, x, 100, 104, 176); archP(e, x, 100, 104, 176); for (const [X, h] of [[x - 36, 320], [x + 36, 320], [x, 392]]) { archP(li, X, h, 20, 42); archP(e, X, h, 20, 42); q.lamp(X, y(h + 20), 60, 0.3); }
    const f = q.F('#f4e8d8'), rd = q.F('#d8342e'); pg(f, [[x - 17, y(306)], [x + 17, y(306)], [x + 15, y(282)], [x, y(270)], [x - 15, y(282)]]); for (const k of [0, 1, 2]) { const a = k * 2 * PI / 3 - PI / 2; pg(rd, [[x, y(288)], [x + 11 * cos(a - 0.4), y(288) + 11 * sin(a - 0.4)], [x + 13 * cos(a), y(288) + 13 * sin(a)], [x + 11 * cos(a + 0.4), y(288) + 11 * sin(a + 0.4)]]); } }
  // ---- over the river, the other bank's houses; the weir and its mills
  for (let x = -5480, i = 0; x < -3600; i++) { const w = 88 + 80 * hash(i + 31), h = 150 + 150 * hash(i + 17), q = B.at(x - 14, x + w + 14), f = q.F(['#6a4034', '#7a4a34', '#66404a'][i % 3], 0.8), r = q.F('#a8502c', 0.8), l = q.F('#ffd890', 0.7), e = q.S('rgba(255,214,170,0.35)', 1.1), tw = hash(i + 5) < 0.18; const H = tw ? h + 130 : h, W2 = tw ? 46 : w; f.rect(x, y(H), W2, H - 20); pg(r, [[x - 8, y(H - 2)], [x + W2 * 0.3, y(H + 26)], [x + W2 * 0.7, y(H + 26)], [x + W2 + 8, y(H - 2)]]); pg(e, [[x - 8, y(H - 2)], [x + W2 * 0.3, y(H + 26)], [x + W2 * 0.7, y(H + 26)], [x + W2 + 8, y(H - 2)]]); for (let k = 0; k < 12; k++) if (hash(i * 11 + k) < 0.4) l.rect(x + 12 + (k % 3) * (W2 - 30) / 2, y(H - 34 - floor(k / 3) * 44), 8, 14); x += W2 + 2; }
  { const q = B.at(-5130, -3960), wa = q.F('#3c6a78', 0.85), wh = q.S('rgba(240,250,255,0.7)', 2), e = q.S('rgba(200,240,255,0.4)', 1.2); wa.rect(-5130, y(42), 1170, 90); pl(wh, Array.from({ length: 40 }, (_, k) => [-5100 + k * 29, y(24 + 6 * sin(k * 1.7))])); for (let k = 0; k < 60; k++) { const X = -5100 + k * 19; seg(e, X, y(22), X + 3, y(-4 - 8 * hash(k))); } }
  // ---- the bridge: three arches; its shops; the open middle
  { const q = B.at(BR.x0 - 10, BR.x1 + 10), f = q.F('#4a2c20'), s = q.S('rgba(255,206,150,0.36)', 1.3), e = q.G(PLAS, TERC, 1.1, 0.7), n = 3, a0 = -5080, wA = (4018 - 5080 + 0) * -1 / n, rib = []; const top = SPAN.map(([X, Y]) => [X, Y + 2]);
    const un = []; for (let k = n - 1; k >= 0; k--) { const xa = a0 + k * wA + 32, xb = a0 + (k + 1) * wA - 32; un.push([xb, 90]); for (let i = 0; i <= 14; i++) { const u = 1 - i / 14, X = xa + (xb - xa) * u; un.push([X, y(8 + (deckH(X) - 46) * sin(PI * u) ** 0.62)]); } un.push([xa, 90]); }
    f.moveTo(top[0][0], top[0][1]); for (const p of top) f.lineTo(...p); f.lineTo(BR.x1, 60); f.lineTo(a0 + n * wA + 30, 90); for (const p of un) f.lineTo(...p); f.lineTo(a0 - 30, 90); f.lineTo(BR.x0, 60); f.closePath(); q.f.reverse();
    for (let k = 0; k < n; k++) { const xa = a0 + k * wA + 32, xb = a0 + (k + 1) * wA - 32, o = []; for (let i = 0; i <= 14; i++) { const u = i / 14, X = xa + (xb - xa) * u, Y = 8 + (deckH(X) - 46) * sin(PI * u) ** 0.62; o.push([X, y(Y)]); if (i && i < 14) seg(s, X, y(Y), X + (u - 0.5) * 16, y(Y + 15)); } pl(e, o); }
    for (let k = 0; k <= n; k++) { const X = a0 + k * wA; pg(q.F('#5a382a'), [[X - 32, 90], [X - 32, y(60)], [X, y(84)], [X + 32, y(60)], [X + 32, 90]]); pl(s, [[X - 32, 60], [X - 32, y(60)], [X, y(84)], [X + 32, y(60)], [X + 32, 60]]); seg(s, X, y(84), X, 60); }
    // the open middle: three arches on pillars, the sky through them
    const m = B.at(-4860, -4240), ar = m.G(PLAS, TERC, 1, 0.65), fl = m.F('#4a2c20'); fl.rect(-4850, y(352), 600, 40); for (let k = 0; k < 4; k++) { const X = -4850 + k * 200, b = deckH(X); fl.rect(X - 8, y(312), 16, 312 - b); seg(ar, X - 8, y(b), X - 8, y(312)); seg(ar, X + 8, y(b), X + 8, y(312)); if (k < 3) { ar.moveTo(X + 8, y(292)); ar.quadraticCurveTo(X + 100, y(336), X + 192, y(292)); } } tiles(m, ...WALKWAY); }
  // ---- the nets' masts, each with its beam and wheel
  for (const n of NETS) { const q = B.at(min(n.mast, n.x) - 60, n.x + 60), e = q.G(WOODC, CREAM, 1.8, 0.75), T = n.top + 200; seg(e, n.mast, 60, n.mast, y(T - 20)); seg(e, n.mast, y(T - 90), n.x, y(T)); seg(e, n.mast, y(T - 230), n.mast + (n.x - n.mast) * 0.5, y(T - 46)); seg(e, n.mast, y(T - 20), n.x, y(T)); const w = q.G(BRASS, BRASSC, 1, 0.8); for (const [X, Y] of [[n.x, T], [n.mast, T - 20]]) { w.moveTo(X + 11, y(Y)); w.arc(X, y(Y), 11, 0, PI * 2); } }
  // ---- behind the building site and the lanes: the city, near and warm, wall behind wall
  for (let x = -3740, i = 0; x < -440; i++) { const w = 120 + 110 * hash(i + 41), g = gh(x + w / 2), tw = i % 7 === 3, h = g + (tw ? 640 : 230 + 210 * hash(i + 7)), W2 = tw ? 74 : w, q = B.at(x - 20, x + W2 + 20), f = q.F(['#5a3830', '#6a4030', '#583844', '#64442f'][i & 3], 0.92), l = q.F('#ffd890', 0.6), d = q.F('#2a1614', 0.7), e = q.S('rgba(255,214,170,0.32)', 1.1), r = q.F('#9a4826', 0.95); f.rect(x, y(h), W2, h - g + 40); if (tw) { for (let k = 0; k < 4; k++) f.rect(x - 6 + k * 24, y(h + 18), 14, 20); pg(e, [[x, y(g)], [x, y(h)], [x + W2, y(h)], [x + W2, y(g)]]); } else { const R = [[x - 12, y(h - 4)], [x + 44, y(h + 36)], [x + W2 - 44, y(h + 36)], [x + W2 + 12, y(h - 4)]]; pg(r, R); pg(e, R); } for (let H = h - 60, f2 = 0; H > g + 60; H -= 74, f2++) for (let k = 0; k * 46 < W2 - 34; k++) archP(hash(i * 5 + k * 3 + f2) < 0.36 ? l : d, x + 22 + k * 46, H, 15, 30); x += W2 * 0.97; }
  HOUSES.forEach((h, i) => casa(B, h, h[4] === 'shop' ? gh((h[0] + h[1]) / 2) : gh(h[1]), i));
  // ---- the giant, half out of his stone
  { const x = GIANT, b = 130, q = B.at(x - 200, x + 200), rock = q.F('#8a7a90'), rk2 = q.F('#6c5e76'), re = q.G('#d8c8f0', '#fff', 1.1, 0.7), fc = q.S('rgba(240,230,255,0.45)', 1.3), body = q.F('#cfc2cc'), sh = q.F('#9a8a9c', 0.9), be = q.G(MARB, '#ffffff', 1.4, 0.95), dt = q.S('rgba(90,70,100,0.8)', 1.6);
    const R = [[x - 86, y(b)], [x - 92, y(b + 74)], [x - 66, y(b + 88)], [x - 40, y(b + 100)], [x + 20, y(b + 380)], [x + 6, y(b + 600)], [x + 40, y(b + 682)], [x + 100, y(b + 640)], [x + 128, y(b + 520)], [x + 116, y(b + 350)], [x + 134, y(b + 180)], [x + 122, y(b)]]; pg(rock, R); pg(re, R); pg(rk2, [[x + 100, y(b + 640)], [x + 128, y(b + 520)], [x + 116, y(b + 350)], [x + 134, y(b + 180)], [x + 122, y(b)], [x + 70, y(b)], [x + 84, y(b + 240)], [x + 62, y(b + 420)]]); for (const [a, c, d, f] of [[62, 420, 116, 350], [84, 240, 134, 180], [84, 240, 70, 0], [62, 420, 100, 640], [62, 420, 84, 240], [-92, 74, 122, 60], [40, 682, 62, 420]]) seg(fc, x + a, y(b + c), x + d, y(b + f));
    for (let k = 0; k < 40; k++) { const X = x + 24 + 86 * hash(k), Y = b + 120 + 480 * hash(k + 50); seg(fc, X, y(Y), X + 7, y(Y - 12)); }
    // carved: legs, body, the arm brought up, the hand open, the head turned
    const L1 = [[x - 74, y(b + 84)], [x - 40, y(b + 84)], [x - 34, y(b + 100)], [x - 46, y(b + 190)], [x - 26, y(b + 330)], [x - 76, y(b + 336)], [x - 74, y(b + 210)], [x - 66, y(b + 110)]], L2 = [[x - 12, y(b + 96)], [x + 26, y(b + 96)], [x + 12, y(b + 200)], [x + 34, y(b + 336)], [x - 28, y(b + 332)], [x - 16, y(b + 210)]], T = [[x - 78, y(b + 330)], [x + 34, y(b + 330)], [x + 26, y(b + 400)], [x + 46, y(b + 520)], [x + 30, y(b + 556)], [x - 6, y(b + 574)], [x - 60, y(b + 566)], [x - 92, y(b + 540)], [x - 80, y(b + 470)], [x - 66, y(b + 400)]], A = [[x - 92, y(b + 542)], [x - 112, y(b + 500)], [x - 124, y(b + 420)], [x - 112, y(b + 392)], [x - 62, y(b + 410)], [x - 24, y(b + 420)], [x - 20, y(b + 432)], [x - 74, y(b + 432)], [x - 92, y(b + 440)], [x - 82, y(b + 490)]];
    for (const p of [L1, L2, T, A]) { pg(body, p); pg(be, p); } pg(sh, [[x + 4, y(b + 332)], [x + 34, y(b + 330)], [x + 26, y(b + 400)], [x + 46, y(b + 520)], [x + 30, y(b + 556)], [x + 4, y(b + 500)]]); const hd = [[x - 34, y(b + 572)], [x - 32, y(b + 596)], [x - 44, y(b + 612)], [x - 50, y(b + 626)], [x - 44, y(b + 640)], [x - 42, y(b + 664)], [x - 22, y(b + 684)], [x + 10, y(b + 684)], [x + 26, y(b + 660)], [x + 22, y(b + 620)], [x + 8, y(b + 596)], [x + 10, y(b + 572)]]; pg(body, hd); pg(be, hd);
    for (let k = 0; k < 9; k++) { const X = x - 34 + k * 7, Y = b + 676 - 3 * abs(k - 4); dt.moveTo(X + 6, y(Y)); dt.arc(X, y(Y), 6, 0, PI * 1.5); } seg(dt, x - 40, y(b + 643), x - 26, y(b + 645)); dt.moveTo(x - 29, y(b + 636)); dt.arc(x - 33, y(b + 636), 4, 0, PI * 2); seg(dt, x - 42, y(b + 614), x - 28, y(b + 613)); dt.moveTo(x - 66, y(b + 510)); dt.quadraticCurveTo(x - 40, y(b + 488), x - 18, y(b + 508)); dt.quadraticCurveTo(x + 6, y(b + 490), x + 26, y(b + 512)); seg(dt, x - 20, y(b + 500), x - 24, y(b + 400)); for (const h of [470, 445]) { dt.moveTo(x - 50, y(b + h)); dt.quadraticCurveTo(x - 22, y(b + h - 10), x + 8, y(b + h)); } dt.moveTo(x - 50, y(b + 222)); dt.arc(x - 60, y(b + 222), 11, 0, PI); dt.moveTo(x + 6, y(b + 214)); dt.arc(x - 4, y(b + 214), 11, 0, PI); q.lamp(x - 40, y(b + 620), 170, 0.2); }
  // ---- the scaffold; the crane's mast, its arm
  for (const [a, b] of SX) { const q = B.at(a - 20, b + 20), e = q.G(WOODC, CREAM, 1.2, 0.6), r = q.S('rgba(255,206,150,0.6)', 2); for (const X of [a + 12, b - 12]) seg(e, X, y(118), X, y(SCAF[2] + 70)); seg(e, a + 12, y(SCAF[2] + 62), b - 12, y(SCAF[2] + 62)); for (let k = 0; k < 3; k++) { const h0 = k ? SCAF[k - 1] : 130; seg(e, k & 1 ? b - 12 : a + 12, y(h0), k & 1 ? a + 12 : b - 12, y(SCAF[k])); const lx = k & 1 ? a + 40 : b - 62; seg(r, lx, y(h0), lx, y(SCAF[k] + 16)); seg(r, lx + 20, y(h0), lx + 20, y(SCAF[k] + 16)); for (let h = h0 + 14; h < SCAF[k]; h += 16) seg(r, lx, y(h), lx + 20, y(h)); } }
  { const { x, px } = CRANE, q = B.at(x - 160, px + 60), e = q.G(WOODC, CREAM, 2, 0.8); seg(e, x + 110, y(120), x + 118, y(800)); seg(e, x + 118, y(800), px, y(880)); seg(e, x + 116, y(640), px - 30, y(872)); seg(e, x + 118, y(800), x - 100, y(125)); seg(e, x - 60, y(120), x, y(CRANE.R + 138)); seg(e, x + 60, y(120), x, y(CRANE.R + 138)); const w = q.G(BRASS, BRASSC, 1.1, 0.9); w.moveTo(px + 13, y(880)); w.arc(px, y(880), 13, 0, PI * 2); }
  { const q = B.at(TUB.x - 90, TUB.st + 80), e = q.G(WOODC, CREAM, 1.8, 0.8), T = TUB.top; for (const X of [TUB.x - 66, TUB.st + 52]) seg(e, X, y(122), X, y(T)); seg(e, TUB.x - 80, y(T), TUB.st + 66, y(T)); seg(e, TUB.x - 66, y(T - 70), TUB.x - 10, y(T)); seg(e, TUB.st + 52, y(T - 70), TUB.st, y(T)); const w = q.G(BRASS, BRASSC, 1.1, 0.9); for (const X of [TUB.x, TUB.st]) { w.moveTo(X + 13, y(T - 16)); w.arc(X, y(T - 16), 13, 0, PI * 2); } }
  // blocks waiting, a mason's yard
  { const q = B.at(-3300, -2100); for (const [x, w, h] of [[-3240, 90, 44], [-3130, 60, 34], [-2690, 100, 52], [-2660, 50, 90], [-2250, 110, 58], [-2205, 56, 98]]) { q.F('#a898a8').rect(x, y(130 + h), w, h > 60 ? h - 52 : h); q.G(MARB, '#fff', 0.9, 0.7).rect(x, y(130 + h), w, h > 60 ? h - 52 : h); } }
  // ---- the loggia: arches open on the market, a statue in one, a terrace over
  { const { x0, x1, h } = LOG, q = B.at(x0 - 30, x1 + 30), b = gh(-700), f = q.F('#5c3a30'), dk = q.F('#2a1512'), e = q.G(PLAS, TERC, 1.1, 0.75), n = 3, w = (x1 - x0) / n, s = q.S('rgba(255,206,150,0.5)', 1.3); f.rect(x0, y(h), x1 - x0, h - b + 30); for (let k = 0; k < n; k++) { const X = x0 + (k + 0.5) * w; archP(dk, X, b, w - 18, 222); archP(e, X, b, w - 18, 222); seg(s, X - w / 2 + 9, y(b + 172), X - w / 2 - 6, y(b + 172)); q.lamp(X, y(b + 180), 110, 0.45); const l = q.F('#ffd070'); l.moveTo(X + 6, y(b + 186)); l.arc(X, y(b + 186), 6, 0, PI * 2); seg(s, X, y(b + 192), X, y(b + 222)); const c = X + w / 2; if (k < n - 1) { const o = q.S('rgba(190,220,255,0.8)', 2.4); o.moveTo(c + 15, y(b + 236)); o.arc(c, y(b + 236), 15, 0, PI * 2); } } seg(e, x0, y(h - 38), x1, y(h - 38)); for (let X = x0 + 8; X < x1; X += 16) seg(s, X, y(h - 6), X, y(h - 32)); const st = q.F('#d8ccd4'), X = x0 + 1.5 * w; pg(st, [[X - 18, y(b)], [X - 18, y(b + 40)], [X + 18, y(b + 40)], [X + 18, y(b)]]); pg(st, [[X - 12, y(b + 40)], [X - 8, y(b + 90)], [X - 13, y(b + 126)], [X + 13, y(b + 126)], [X + 9, y(b + 90)], [X + 13, y(b + 40)]]); pg(st, [[X + 10, y(b + 124)], [X + 30, y(b + 148)], [X + 25, y(b + 152)], [X + 5, y(b + 130)]]); st.moveTo(X + 9, y(b + 138)); st.arc(X, y(b + 138), 9, 0, PI * 2); }
  // his street door: the workshop's outer wall, and its lamp
  { const q = B.at(-440, -380), e = q.G(PLAS, TERC, 1.4, 0.7), s = q.F('#4a2c20'); for (let k = 0; k < 20; k++) s.rect(-424, -860 + k * 43, k & 1 ? 26 : 38, 40); seg(e, -424, 0, -424, -866); q.lamp(-440, -210, 120, 0.7); q.F('#ffd070').rect(-446, -222, 12, 20); seg(e, -424, -228, -440, -228); }
  // ---- the dyers: vats, and cloth steeping
  [-1690, -1590, -1500].forEach((x, i) => { const g = gh(x), q = B.at(x - 60, x + 60), v = q.F('#5a3018'), e = q.G(WOODC, CREAM, 1.1, 0.7), d = q.F(DYE[i]), s = q.S('rgba(255,206,150,0.5)', 1.4); const V = [[x - 38, y(g + 52)], [x + 38, y(g + 52)], [x + 32, y(g - 2)], [x - 32, y(g - 2)]]; pg(v, V); pg(e, V); d.ellipse(x, y(g + 52), 37, 7, 0, 0, PI * 2); for (const h of [14, 38]) seg(s, x - 34, y(g + h), x + 34, y(g + h)); });
  // the stalls: striped cloth over, fruit under
  [[-1330, 0], [-1220, 2], [-700 + 330, 4]].forEach(([x, c], i) => { if (i === 2) return; const g = gh(x), q = B.at(x - 70, x + 70), e = q.G(WOODC, CREAM, 1, 0.6), a = q.F(DYE[c]), w = q.F(CREAM, 0.95); for (const s of [-46, 46]) seg(e, x + s, y(g), x + s, y(g + 128)); for (let k = 0; k < 8; k++) pg(k & 1 ? w : a, [[x - 46 + k * 11.5, y(g + 146)], [x - 34.5 + k * 11.5, y(g + 146)], [x - 36 + k * 13.5 - 6, y(g + 114)], [x - 50 + k * 13.5 - 6, y(g + 114)]]); q.F('#6a3a1c').rect(x - 48, y(g + 46), 96, 34); const fr = [q.F('#ff9a3a'), q.F('#d8342e'), q.F('#a8d84a')]; for (let k = 0; k < 21; k++) { const X = x - 42 + (k % 11) * 8.4, Y = g + 50 + floor(k / 11) * 7, p = fr[floor((k % 11) / 4)]; p.moveTo(X + 5, y(Y)); p.arc(X, y(Y), 5, 0, PI * 2); } });
  // ---- the ways that are walked, brightest
  const way = pts => { const q = M.at(pts[0][0] - 20, pts[pts.length - 1][0] + 20); pl(q.G(BRASS, BRASSC, 1.8, 1), pts); };
  way(SPAN.slice(0, 21)); way(SPAN.slice(20)); for (const h of [...HOUSES, WALKWAY]) way(roofOf(h));
  for (const [a, b, h, w] of [[...PERG, 9], [GATE.x0 - 14, GATE.x1 + 14, GATE.top, 14], ...SCAF.flatMap(h => SX.map(([a, b]) => [a, b, h, 8])), [LOG.x0, LOG.x1, LOG.h, 12]]) { const q = M.at(a - 10, b + 10); q.F('#4a2a18').rect(a, y(h), b - a, w); if (w === 14) for (let k = 0; k < 6; k++) q.F('#5a3a2a').rect(a + 4 + k * 32, y(h) + 14, 18, 12); way(up([[a, h], [b, h]])); }
  // in the giant's hand
  { const [a, b, h] = HAND, q = M.at(a - 40, b + 40), f = q.F('#cfc2cc'), e = q.G(MARB, '#fff', 1.4, 1), fl = q.G('#ff7ae0', '#fff', 1.1, 1), P2 = [[a, y(h)], [b, y(h)], [b + 4, y(h - 10)], [b - 22, y(h - 26)], [a + 24, y(h - 30)], [a - 8, y(h - 14)]]; pg(f, P2); pg(e, P2); for (let k = 0; k < 4; k++) pl(e, [[b - 26 + k * 9, y(h)], [b - 14 + k * 9, y(h + 10 - k)], [b - 6 + k * 7, y(h - 4)]]); q.F('#c8883a').ellipse(a + 26, y(h + 6), 12, 7, 0, 0, PI * 2); seg(q.G('#c8d8ff', '#fff', 1.6, 0.9), a + 42, y(h + 2), a + 66, y(h + 8)); q.F('#e8a060').rect(a + 10 + 62, y(h + 13), 10, 13); const X = a + 77, Y = y(h + 36); seg(fl, X, y(h + 12), X, Y + 6); for (let k = 0; k < 5; k++) { const c = k * 2 * PI / 5 - PI / 2; pg(fl, [[X, Y], [X + 12 * cos(c - 0.35), Y + 12 * sin(c - 0.35)], [X + 12 * cos(c + 0.35), Y + 12 * sin(c + 0.35)]]); } q.lamp(X, Y, 100, 0.5, 1); }
  return { B: B.list, M: M.list, F: F.list };
}

// somebody of the town. s: 1 is about a hundred tall. o.gown, o.cap, o.arm (0 down .. 1 up), o.load
function soul(C, x, Y0, s, f, step, col, edge, o = {}) {
  const X = a => x + a * s * f, Y = b => Y0 - b * s, k = 8 * sin(step), e = dyed(C.by, edge), w = dyed(C.wear, col);
  if (o.gown) { const g = [[X(-17 - k * 0.3), Y(0)], [X(-9), Y(52)], [X(-9), Y(76)], [X(8), Y(76)], [X(8), Y(52)], [X(18 + k * 0.3), Y(0)]]; pg(w, g); pg(e, g); }
  else { const hose = dyed(C.by, '#ffd8a0'); for (const q of [k, -k]) { pl(hose, [[X(0), Y(42)], [X(q * 0.6 + 2), Y(22)], [X(q), Y(0)], [X(q + 6), Y(0)]]); } const g = [[X(-13), Y(36)], [X(-9), Y(76)], [X(9), Y(76)], [X(14), Y(36)]]; pg(w, g); pg(e, g); seg(e, X(-10), Y(52), X(11), Y(52)); }
  C.skin.moveTo(X(1) + 8.5 * s, Y(88)); C.skin.arc(X(1), Y(88), 8.5 * s, 0, PI * 2);
  if (o.cap) { const c = dyed(C.wear, o.cap); pg(c, [[X(-10), Y(90)], [X(-9), Y(100)], [X(8), Y(101)], [X(11), Y(92)]]); } else pg(C.f, [[X(-10), Y(80)], [X(-9), Y(96)], [X(2), Y(99)], [X(9), Y(94)], [X(-2), Y(90)]]);
  const a = o.arm || 0, hx = X(18 + 4 * sin(a * 3)), hy = Y(48 + 56 * a); pl(e, [[X(2), Y(72)], [X(14), Y(58 + 24 * a)], [hx, hy]]); if (!a) pl(e, [[X(-3), Y(72)], [X(-13), Y(56)], [X(-10 - k * 0.5), Y(42)]]);
  if (o.load) { const c = dyed(C.wear, o.load); c.rect(min(X(-14), X(14)), Y(120), 28 * s, 18 * s); }
  return [hx, hy];
}

export function drawCityBack(R, v, W) {
  if (v.x0 > -370) return;
  const { ctx } = R, t = R.t, S = W.sc || (W.sc = scene());
  lay(ctx, S.B, v, t);
  // ---- the wire
  if (inV(v, WIRE.x0 - 40, GATE.x0 + 60)) { const w = P(); for (let k = 0; k <= 24; k++) { const u = k / 24, X = WIRE.x0 + (WIRE.x1 - WIRE.x0) * u, H = wireH(u) + 176; k ? w.lineTo(X, -H) : w.moveTo(X, -H); } w.lineTo(GATE.x0 + 20, -GATE.top - 150); ctx.strokeStyle = 'rgba(255,226,180,0.85)'; ctx.lineWidth = 1.8; ctx.stroke(w); const p = P(); seg(p, GATE.x0 + 20, -GATE.top, GATE.x0 + 20, -GATE.top - 160); glow(ctx, p, WOODC, CREAM, 1.8, 0.8); }
  // ---- the treadwheel, and the man who walks in it
  if (inV(v, CRANE.x - 140, CRANE.x + 140)) { const { x, R: r } = CRANE, cy = -(130 + r + 8), a = W.crane.turn, f = P(), e = P(), s = P(); f.arc(x, cy, r, 0, PI * 2); f.moveTo(x + r - 16, cy); f.arc(x, cy, r - 16, 0, PI * 2, true); for (const q of [r, r - 16, 16]) { e.moveTo(x + q, cy); e.arc(x, cy, q, 0, PI * 2); } for (let k = 0; k < 24; k++) { const c = a + k * PI / 12; seg(s, x + (r - 16) * cos(c), cy + (r - 16) * sin(c), x + r * cos(c), cy + r * sin(c)); if (k % 6 === 0) seg(s, x, cy, x + (r - 16) * cos(c), cy + (r - 16) * sin(c)); } ctx.fillStyle = 'rgba(30,14,8,0.5)'; ctx.beginPath(); ctx.arc(x, cy, r, 0, PI * 2); ctx.fill(); ctx.fillStyle = '#5a341a'; ctx.fill(f, 'evenodd'); ctx.strokeStyle = 'rgba(255,206,150,0.7)'; ctx.lineWidth = 1.7; ctx.stroke(s); glow(ctx, e, WOODC, CREAM, 1.4, 0.9); const C = crowd(); soul(C, x + 8, cy + r - 22, 1, abs(W.crane.v) > 0.02 && W.crane.v < 0 ? -1 : 1, a * 6, '#c8662a', '#ffd8a0', { cap: '#d8342e' }); people(ctx, C); }
  // ---- the smoke of the city's chimneys, the birds over it
  { const p = P(); for (let i = 0; i < 9; i++) { const X = -7600 + mod(i * 811 + t * (14 + i), 7000), Y = -900 - 90 * sin(i * 2.1) - 20 * sin(t * 0.4 + i), w = 9 + 4 * sin(t * 5 + i * 2); if (!inV(v, X - 20, X + 20)) continue; p.moveTo(X - 13, Y - w * 0.5); p.quadraticCurveTo(X - 5, Y - w * 0.6, X, Y); p.quadraticCurveTo(X + 5, Y - w * 0.6, X + 13, Y - w * 0.5); } ctx.strokeStyle = 'rgba(40,24,40,0.75)'; ctx.lineWidth = 2; ctx.stroke(p); }
  // ---- people about their business
  const C = crowd(), go = (a, b, sp, ph, s, col, ed, o) => { const [x, f] = pace(a, b, sp, ph, t); if (inV(v, x - 80, x + 80)) soul(C, x, cityY(x), s, f, t * sp / 9 + ph, col, ed, o); }, st = (x, s, f, col, ed, o, dy = 0) => { if (inV(v, x - 80, x + 80)) return soul(C, x, cityY(x) - dy, s, f, 0.3 * sin(t * 1.2 + x), col, ed, o); }, work = x => 0.5 + 0.5 * sin(t * 2.2 + x);
  st(-7480, 1.02, -1, '#8a2430', '#ffb0a0', { cap: '#3a1420', arm: 0.5 + 0.06 * sin(t * 3) }); st(-7340, 0.92, 1, '#2c4a7a', '#a8c8ff', { cap: '#c8a030', arm: W.wing.st === 'go' ? 0.8 + 0.2 * sin(t * 9) : 0 });
  go(-7130, -6940, 18, 0, 1, '#5a6a2a', '#dcf09a', { load: '#8a4a6a' }); st(-6420, 1, 1, '#6a3a6a', '#e8b8f0', { gown: true, arm: 0.9 }); go(-6400, -6180, 16, 90, 1, '#7a4a24', '#ffd8a0', { cap: '#e8c070', load: '#7a3a8a' });
  go(-5470, -5260, 22, 10, 1, '#3a5a7a', '#a8d0ff', { cap: '#d8342e' }); go(-5230, -4300, 30, 300, 1.02, '#7a2430', '#ffb0a0', { gown: true }); go(-4900, -3780, 34, 900, 1, '#2c5a4a', '#a0e8c8', { cap: '#3a1420', load: '#c88a3a' }); st(-4620, 1, -1, '#c88a2a', '#ffe2a0', { gown: true }); st(-4574, 1.05, 1, '#3a3a7a', '#b8b8ff', { cap: '#d8342e' }); go(-4200, -3820, 20, 40, 0.66, '#d8662a', '#ffd0a0', {});
  go(-3480, -3080, 26, 0, 1, '#6a4a2a', '#ffd8a0', { cap: '#e8c070', load: '#b8a8b8' }); st(-2620, 1, -1, '#7a2430', '#ffb0a0', { cap: '#3a1420', arm: 0.7 }); go(-2300, -2090, 20, 70, 1, '#3a5a7a', '#a8d0ff', { cap: '#c8a030' });
  st(-1640, 1, 1, '#2f5aa8', '#a8c8ff', { arm: 0.35 + 0.3 * work(1) }); st(-1545, 0.98, -1, '#a83a4a', '#ffb0b8', { gown: true, arm: 0.35 + 0.3 * work(3) }); st(-1375, 1, 1, '#c88a2a', '#ffe2a0', { gown: true }); st(-1268, 1, -1, '#4a6a2a', '#d0f0a0', { cap: '#d8342e', arm: 0.4 + 0.2 * work(2) }); go(-1160, -880, 24, 20, 1, '#6a3a7a', '#e8b8ff', { gown: true }); go(-1120, -860, 40, 180, 0.62, '#d8662a', '#ffd0a0', {}); go(-800, -450, 28, 100, 1.02, '#8a2430', '#ffb0a0', { cap: '#3a1420' }); st(-470, 1, 1, '#3a4a7a', '#b8c8ff', { cap: '#c8a030', load: '#e8d8b0' });
  // the masons, on their planks: a chisel, a hammer, a chip
  const chips = P(); [[-3090, 0, -1], [-2770, 1, -1], [-3080, 2, 1], [-2760, 2, -1]].forEach(([x, k, f0], i) => { if (!inV(v, x - 80, x + 80)) return; const f = x < GIANT ? 1 : -1, u = mod(t * 1.3 + i * 0.37, 1), a = u < 0.75 ? 0.45 + 0.5 * u : 0.8 - (u - 0.75) * 1.4, [hx, hy] = soul(C, x, -SCAF[k], 0.96, f, 0, ['#7a4a24', '#3a5a7a', '#6a3a4a', '#5a6a2a'][i], '#ffe0b8', { cap: '#f0e2c8', arm: a }); const w = dyed(C.by, '#ffffff'); seg(w, hx, hy, hx + 6 * f, hy - 14); seg(w, hx - 1, hy - 14, hx + 12 * f, hy - 14); for (let j = 0; j < 3; j++) { const q = mod(u + 0.2, 1); chips.rect(x + f * 34 - f * q * (20 + j * 16), -SCAF[k] - 74 - 40 * q + 150 * q * q + j * 5, 4, 4); } });
  // the children at the plank: she jumps, he counts
  if (inV(v, PLANK.x - 160, PLANK.x + 200)) { const Q = W.plank, X = PLANK.x + 88, Y = -PLANK.h + 88 * Math.tan(Q.a) - 4 - 92 * Q.kid; soul(C, X, Y, 0.62, -1, 1.2 * Q.kid, '#d8662a', '#ffd0a0', { gown: true, arm: Q.kid }); soul(C, PLANK.x + 176, cityY(PLANK.x + 176), 0.66, -1, 0, '#2f6ad8', '#b8d0ff', { arm: 0.5 + 0.4 * Q.kid }); }
  C.face = '#e0a078'; people(ctx, C); ctx.fillStyle = '#fff'; ctx.fill(chips);
}

export function drawCityMid(R, v, W) {
  if (v.x0 > -370) return;
  const { ctx } = R, t = R.t, S = W.sc || (W.sc = scene());
  lay(ctx, S.M, v, t);
  const ends = pl0 => { const C = pl0.chains[0].nodes; return [pl0.nodes[C[0]], pl0.nodes[C[C.length - 1]]]; };
  // ---- the tried wing: a bat's, spread over the plank you stand on, hung from its wire
  { const G = W.wing, [a, b] = ends(G.pl), x = (a.x + b.x) / 2, Y = (a.y + b.y) / 2; if (inV(v, x - 330, x + 330)) {
    ctx.save(); ctx.translate(x, Y); const w = P(), rib = P(), rope = P(), dk = P(), wh = P(), fl = 6 * sin(t * 3.1) * min(1, abs(G.v) / 200), hy = -176; ctx.rotate(G.lean);
    for (const s of [-1, 1]) { const T = [s * 268, -84 + fl], J = [s * 128, -168 - fl * 0.4]; w.moveTo(0, -120); w.quadraticCurveTo(s * 60, -166, ...J); w.quadraticCurveTo(s * 210, -150, ...T); let px = T[0], py = T[1]; for (let k = 1; k <= 4; k++) { const X = s * (268 - 62 * k), Yk = -58 - 6 * k + (k === 4 ? -10 : 0); w.quadraticCurveTo((px + X) / 2, min(py, Yk) - 26, X, Yk); px = X; py = Yk; pl(rib, [J, [X, Yk]]); } w.closePath(); pl(rib, [[0, -120], J, T]); }
    ctx.fillStyle = 'rgba(246,226,180,0.62)'; ctx.fill(w); ctx.strokeStyle = 'rgba(150,90,40,0.7)'; ctx.lineWidth = 1.2; ctx.stroke(w); glow(ctx, rib, WOODC, CREAM, 1.5, 0.9);
    seg(rope, 0, hy, -80, 0); seg(rope, 0, hy, 80, 0); seg(rope, 0, hy, 0, -118); ctx.strokeStyle = 'rgba(255,230,190,0.85)'; ctx.lineWidth = 1.6; ctx.stroke(rope); wh.moveTo(9, hy); wh.arc(0, hy, 9, 0, PI * 2); glow(ctx, wh, BRASS, BRASSC, 1.2, 1); ctx.fillStyle = '#4a2a18'; ctx.fillRect(-92, 0, 184, 9); seg(dk, -92, 0, 92, 0); glow(ctx, dk, BRASS, BRASSC, 1.9, 1); ctx.restore(); } }
  // ---- the plank on its barrel
  if (inV(v, PLANK.x - 160, PLANK.x + 160)) { const [a, b] = ends(W.plank.pl), g = gh(PLANK.x), bar = P(), hp = P(), p = P(); bar.ellipse(PLANK.x, -(g + (PLANK.h - g) / 2), 34, (PLANK.h - g) / 2, 0, 0, PI * 2); hp.ellipse(PLANK.x, -(g + (PLANK.h - g) / 2), 20, (PLANK.h - g) / 2 - 5, 0, 0, PI * 2); hp.moveTo(PLANK.x + 5, -(g + 12)); hp.arc(PLANK.x, -(g + 12), 5, 0, PI * 2); ctx.fillStyle = '#6a3818'; ctx.fill(bar); glow(ctx, bar, WOODC, CREAM, 1.2, 0.8); ctx.strokeStyle = 'rgba(255,206,150,0.6)'; ctx.lineWidth = 1.3; ctx.stroke(hp); seg(p, a.x, a.y, b.x, b.y); ctx.strokeStyle = '#6a3818'; ctx.lineWidth = 9; ctx.stroke(p); glow(ctx, p, BRASS, BRASSC, 1.8, 1); }
  // ---- boats, some way off
  for (const [x, s, ph] of [[-4700, 0.9, 0], [-4480, 0.7, 2]]) { const X = x + 40 * sin(t * 0.12 + ph), Y = 34 + 2 * sin(t * 1.3 + ph); if (!inV(v, X - 90, X + 90)) continue; const h = P(); pg(h, [[X - 76 * s, Y - 16], [X - 54 * s, Y + 8], [X + 54 * s, Y + 8], [X + 78 * s, Y - 18]]); ctx.fillStyle = '#4a2614'; ctx.fill(h); glow(ctx, h, WOODC, CREAM, 1, 0.8); const C = crowd(); soul(C, X - 34 * s, Y, 0.9 * s, 1, 0.4 * sin(t), '#7a4a24', '#ffd8a0', { cap: '#e8c070', arm: 0.5 + 0.2 * sin(t) }); people(ctx, C); const o = P(); seg(o, X - 18 * s, Y - 54 * s, X - 78 * s, Y + 16); ctx.strokeStyle = '#ffd8a0'; ctx.lineWidth = 2.4; ctx.stroke(o); }
  // ---- the nets, and the stones that go down as they come up
  for (const n of W.nets) if (inV(v, n.x - 220, n.x + 120)) {
    const [a, b] = ends(n.pl), x = (a.x + b.x) / 2, Y = (a.y + b.y) / 2, T = -(n.top + 200), rp = P(), nt = P(), fr = P(), dk = P(), k0 = (Y - 30) / -(n.top + 30), sy = T + 130 + (n.top - 60) * k0, tx = n.mast + 0;
    seg(rp, x, T, x, Y - 92); for (const s of [-76, 76]) { rp.moveTo(x, Y - 92); rp.quadraticCurveTo(x + s * 0.8, Y - 70, x + s, Y); } seg(rp, n.mast, T + 20, n.mast - 16, sy); seg(rp, n.mast, T + 20, x, T); ctx.strokeStyle = 'rgba(255,230,190,0.85)'; ctx.lineWidth = 1.7; ctx.stroke(rp);
    for (let k = 1; k < 10; k++) { const X = x - 76 + k * 15.2; nt.moveTo(X, Y); nt.quadraticCurveTo(X * 0.6 + x * 0.4, Y + 40, x + (X - x) * 0.25, Y + 56); } for (const q of [0.35, 0.7]) { nt.moveTo(x - 76 * (1 - q * 0.45), Y + 40 * q); nt.quadraticCurveTo(x, Y + 40 * q + 20, x + 76 * (1 - q * 0.45), Y + 40 * q); } fr.moveTo(x - 76, Y); fr.quadraticCurveTo(x - 50, Y + 60, x, Y + 58); fr.quadraticCurveTo(x + 50, Y + 60, x + 76, Y); ctx.fillStyle = 'rgba(200,230,240,0.14)'; ctx.fill(fr); ctx.strokeStyle = 'rgba(220,240,255,0.55)'; ctx.lineWidth = 1.1; ctx.stroke(nt);
    const fi = P(); for (let k = 0; k < 4; k++) { const X = x - 26 + k * 17, F0 = Y + 40 - 5 * abs(sin(t * 7 + k * 2)), s = k & 1 ? 1 : -1; fi.moveTo(X - 9 * s, F0); fi.quadraticCurveTo(X, F0 - 7, X + 8 * s, F0); fi.lineTo(X + 14 * s, F0 - 5); fi.lineTo(X + 14 * s, F0 + 5); fi.lineTo(X + 8 * s, F0); fi.quadraticCurveTo(X, F0 + 7, X - 9 * s, F0); } if (Y < 10) { ctx.fillStyle = '#d8f0ff'; ctx.fill(fi); } seg(dk, a.x, a.y, b.x, b.y); glow(ctx, dk, BRASS, BRASSC, 1.9, 1);
    const bk = P(), so = P(); pg(bk, [[n.mast - 34, sy], [n.mast + 2, sy], [n.mast - 3, sy + 30], [n.mast - 29, sy + 30]]); for (let k = 0; k < 4; k++) { so.moveTo(n.mast - 28 + k * 8 + 6, sy - 3); so.arc(n.mast - 28 + k * 8, sy - 3, 6, 0, PI * 2); } ctx.fillStyle = '#a898a8'; ctx.fill(so); ctx.fillStyle = '#6a3818'; ctx.fill(bk); glow(ctx, bk, WOODC, CREAM, 1.1, 0.8);
    if (Y < 20 && Y > -400) { const d = P(); for (let k = 0; k < 7; k++) { const u = mod(t * 1.3 + k * 0.29, 1), X = x - 50 + k * 16; seg(d, X, Y + 50 + 120 * u * u, X, Y + 60 + 120 * u * u); } ctx.strokeStyle = 'rgba(200,235,255,0.7)'; ctx.lineWidth = 1.6; ctx.stroke(d); }
  }
  // ---- the crane's load, a slab in its sling
  if (inV(v, CRANE.px - 120, CRANE.px + 120)) { const [a, b] = ends(W.crane.pl), x = (a.x + b.x) / 2, Y = (a.y + b.y) / 2, r = P(), s = P(), d = P(); seg(r, x, -880, x, Y - 80); seg(r, x, Y - 80, a.x + 6, a.y); seg(r, x, Y - 80, b.x - 6, b.y); ctx.strokeStyle = 'rgba(255,230,190,0.9)'; ctx.lineWidth = 1.8; ctx.stroke(r); pg(s, [[a.x, a.y], [b.x, b.y], [b.x - 3, b.y + 34], [a.x + 3, a.y + 34]]); ctx.fillStyle = '#a898a8'; ctx.fill(s); glow(ctx, s, MARB, '#fff', 1, 0.8); seg(d, a.x, a.y, b.x, b.y); glow(ctx, d, BRASS, BRASSC, 1.9, 1); }
  // ---- the tub, and its stone
  if (inV(v, TUB.x - 90, TUB.st + 90)) { const T = W.tub, x = TUB.x, Y = -T.h, sh = TUB.top - 90 - (T.h - TUB.lo) * (TUB.top - 90 - 176) / (TUB.hi - TUB.lo), r = P(), b = P(), s = P(), d = P(), hp = P(); seg(r, x, -TUB.top + 16, x, Y - 70); seg(r, x, Y - 70, x - 44, Y); seg(r, x, Y - 70, x + 44, Y); seg(r, TUB.st, -TUB.top + 16, TUB.st, -sh - 4); seg(r, x, -TUB.top + 4, TUB.st, -TUB.top + 4); ctx.strokeStyle = 'rgba(255,230,190,0.9)'; ctx.lineWidth = 1.8; ctx.stroke(r); pg(b, [[x - 48, Y], [x + 48, Y], [x + 40, Y + 32], [x - 40, Y + 32]]); for (const h of [9, 23]) seg(hp, x - 46 + h * 0.2, Y + h, x + 46 - h * 0.2, Y + h); for (let k = -2; k <= 2; k++) seg(hp, x + k * 17, Y, x + k * 14.5, Y + 32); ctx.fillStyle = '#6a3818'; ctx.fill(b); ctx.strokeStyle = 'rgba(255,206,150,0.55)'; ctx.lineWidth = 1.2; ctx.stroke(hp); glow(ctx, b, WOODC, CREAM, 1.1, 0.8); seg(d, x - 48, Y, x + 48, Y); glow(ctx, d, BRASS, BRASSC, 1.9, 1); pg(s, [[TUB.st - 34, -sh], [TUB.st + 30, -sh - 5], [TUB.st + 36, -sh + 40], [TUB.st - 28, -sh + 46]]); ctx.fillStyle = '#a898a8'; ctx.fill(s); glow(ctx, s, MARB, '#fff', 1.2, 0.9); }
  // ---- the cloth on its lines: every piece a colour, dripping, the wind in it
  W.sag.forEach((s, i) => { const [a, b] = LINES[i]; if (!inV(v, a - 20, b + 20)) return; const n = s.pl.chains[0].nodes.map(k => s.pl.nodes[k]), N = 5, Yat = x => { const u = (x - a) / (b - a) * (n.length - 1), k = max(0, min(n.length - 2, floor(u))); return n[k].y + (n[k + 1].y - n[k].y) * (u - k); };
    const hem = P(), fold = P(), top = P(), w = (b - a - 24) / N; for (let k = 0; k < N; k++) { const x0 = a + 12 + k * w + 3, x1 = x0 + w - 6, H = 88 + 34 * hash(k + i * 5), c = DYE[(k * 2 + i) % 6], p = P(), q = 9 * sin(t * 1.5 + k * 0.8 + i), q2 = 9 * sin(t * 1.5 + k * 0.8 + i + 0.8); p.moveTo(x0, Yat(x0)); for (let j = 1; j <= 4; j++) { const X = x0 + (x1 - x0) * j / 4; p.lineTo(X, Yat(X)); } p.quadraticCurveTo(x1 + q2 * 0.4, Yat(x1) + H * 0.6, x1 + q2, Yat(x1) + H); p.quadraticCurveTo((x0 + x1) / 2 + q, Yat(x0) + H + 10, x0 + q, Yat(x0) + H - 2); p.quadraticCurveTo(x0 + q * 0.4, Yat(x0) + H * 0.6, x0, Yat(x0)); ctx.fillStyle = c; ctx.globalAlpha = 0.86; ctx.fill(p); hem.addPath(p); for (const u of [0.3, 0.62]) { const X = x0 + (x1 - x0) * u; fold.moveTo(X, Yat(X) + 6); fold.quadraticCurveTo(X + q * 0.3 + 3, Yat(X) + H * 0.5, X + q, Yat(X) + H * 0.92); } }
    ctx.globalAlpha = 1; ctx.strokeStyle = 'rgba(255,240,220,0.5)'; ctx.lineWidth = 1.2; ctx.stroke(hem); ctx.strokeStyle = 'rgba(40,10,20,0.35)'; ctx.lineWidth = 3; ctx.stroke(fold); n.forEach((p, k) => k ? top.lineTo(p.x, p.y) : top.moveTo(p.x, p.y)); glow(ctx, top, BRASS, BRASSC, 1.9, 1); });
  // ---- pigeons
  if (inV(v, -1500, -600)) { const p = P(), w = P(), T = W.flock; for (let i = 0; i < 15; i++) { const x0 = -1150 + i * 17 + 7 * sin(i * 5), q = T < 0 ? -1 : T - 0.05 * hash(i) * 6; if (T > 7) break; if (q < 0) { const x = x0 + 8 * sin(t * 0.7 + i), Y = cityY(x), n = max(0, sin(t * 3 + i * 1.7)); pg(p, [[x - 12, Y - 8], [x - 4, Y - 13], [x + 5, Y - 14 + n * 5], [x + 9, Y - 18 + n * 11], [x + 12, Y - 15 + n * 11], [x + 6, Y - 7], [x - 4, Y - 5]]); seg(w, x, Y - 5, x, Y); } else { const x = x0 + (i % 2 ? 1 : -0.6) * (90 + 20 * hash(i)) * q + 20 * sin(q * 2 + i), Y = cityY(x0) - 200 * q ** 0.8 - 40 * hash(i + 3) * q, f = sin(t * 22 + i); pg(p, [[x - 11, Y], [x, Y - 5], [x + 11, Y - 2], [x, Y + 4]]); pg(p, [[x - 4, Y - 2], [x - 9, Y - 3 - 14 * f], [x + 4, Y - 2]]); } } ctx.fillStyle = '#c8bccc'; ctx.fill(p); ctx.strokeStyle = '#ff9a7a'; ctx.lineWidth = 1.3; ctx.stroke(w); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.stroke(p); }
}

export function drawCityFront(R, v, W) {
  if (v.x0 > -370) return;
  const { ctx } = R, t = R.t, S = W.sc || (W.sc = scene()); lay(ctx, S.F, v, t);
  // the river gives back the light
  if (inV(v, RIV.x0, RIV.x1) && v.y1 > RIV.y) { const g = P(), w = P(); for (let k = 0; k < 26; k++) { const x = RIV.x0 + 30 + (RIV.x1 - RIV.x0 - 60) * hash(k), W2 = 20 + 40 * hash(k + 7) + 8 * sin(t * 2 + k), Y = RIV.y + 8 + 80 * hash(k + 3); (k % 3 ? g : w).rect(x - W2 / 2 + 6 * sin(t + k), Y, W2, 3); } ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,180,100,0.4)'; ctx.fill(g); ctx.fillStyle = 'rgba(255,240,210,0.5)'; ctx.fill(w); ctx.globalCompositeOperation = 'source-over'; }
}
