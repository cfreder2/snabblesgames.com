/*
 * The road up to THE LANTERN GARDEN (lanterns.js): everybody is walking to the festival, and
 * so are you. World x -7,900 to -700; the school and the great gate go on from there.
 *
 *   1  the paddies   -7,900 to -5,760: rice terraces under the moon, 480 up. LOW the banks, step
 *                    by step; MIDDLE the water wheel, which carries you to the flume; HIGH a
 *                    lantern to the watcher's hut, and moths on from it
 *   2  the pass      -5,760 to -4,700: the flume fills a great length of bamboo. Stand on its
 *                    tail while it fills: it tips, and throws you out over the river
 *   3  the river     -4,700 to -3,360: five arches. LOW over them; MIDDLE a raft lantern, which,
 *                    lit, goes across and not up; HIGH the heat of the fire baskets the
 *                    cormorant boats carry, for spread wings
 *   4  the post town -3,360 to -700: LOW the street; MIDDLE the umbrellas going up it; HIGH the
 *                    roofs, then the great drum's beat, up to the carp in the wind and the
 *                    fire tower
 *
 * Heights are written up; y is down. Nothing here drowns you but the river itself, and there
 * is a bridge over that.
 */
import { makeMover } from '../traps.js';
import { makeDriven } from '../plants.js';
import { glow } from '../draw.js';
import { hash, ss, mod, P, pg, pl, seg, inV, sheet, lay, lamp, crowd, people, pace, crossing, stepOff } from './drawn.js';
const { sin, cos, abs, max, min, floor, round, PI } = Math;
const VER = '#ff5236', VERC = '#ffd9c4', GOLD = '#ffc45a', PAPER = '#fff0cc', WOOD = '#1b0d12', INDIGO = '#6f86ff', INDC = '#e4ebff', RICE = '#8be06a', RICEC = '#f0ffd8', TILE = '#141838';

export const ROAD0 = -7900;
const BR = { x0: -4700, x1: -3360, h: 62, n: 5, rise: 112 }, RIV = { x0: -4500, x1: -3560, y: 40 };
// the terraces: from, to, height
const PADDY = [[-9100, -7250, 0], [-7250, -6880, 80], [-6880, -6180, 170], [-6180, -5960, 270], [-5960, -5760, 370], [-5760, -5060, 480]];
const up = (pts) => pts.map(([x, h]) => [x, -h]);
export const ROADA = up([...PADDY.flatMap(([a, b, h]) => [[a, h], [b, h]]), [-4980, 440], [-4900, 330], [-4780, 100], [BR.x0, BR.h - 2], [-4655, 0], [-4640, -18], [-4515, -18], [RIV.x0, -60]]);
export const ROADB = up([[RIV.x1, -60], [RIV.x1 + 15, -18], [-3420, -18], [-3405, 0], [BR.x1, BR.h - 2], [-3300, 40], [-3020, 40], [-2940, 85], [-2450, 85], [-2370, 130], [-1230, 130], [-1140, 85], [-1010, 85], [-930, 40], [-800, 30], [-700, 6]]);
const at = (P, x) => { for (let i = 1; i < P.length; i++) if (x < P[i][0]) { const [ax, ay] = P[i - 1], [bx, by] = P[i]; return bx === ax ? by : ay + (by - ay) * max(0, x - ax) / (bx - ax); } return P[P.length - 1][1]; };
export const roadY = x => x < BR.x0 ? at(ROADA, x) : x > BR.x1 ? at(ROADB, x) : at(ARCH, x);
const ARCH = (() => { const o = [], w = (BR.x1 - BR.x0) / BR.n; for (let k = 0; k < BR.n; k++) for (let i = 0; i < 10; i++) { const u = i / 10; o.push([BR.x0 + (k + u) * w, -BR.h - BR.rise * sin(PI * u) ** 0.8]); } o.push([BR.x1, -BR.h]); return o; })();
const HUT = { x0: -7420, x1: -7260, h: 330 }, WH = { x: -6560, h: 420, R: 240, T: 13 }, FLUME = [[-6466, 636], [-5470, 588]];
const PIER = { x: BR.x0 + 3 * (BR.x1 - BR.x0) / 5, h: 6 };
const SHI = [{ x: -7010, h: 170, L: 95, v: [330, -1060] }, { x: -5590, h: 566, L: 150, v: [450, -1350], big: true }];
const BOATS = [[-4240, 0], [-3800, 2.4]], BASKET = 150;
// the town's houses: x0, x1, eave, ridge
const HOUSES = [[-3250, -2960, 260, 350, 'tea'], [-2850, -2540, 330, 430, 'umb'], [-2340, -2010, 470, 590, 'inn'], [-860, -720, 220, 290, 'gatehouse']];
const DRUM = { x: -1800, h: 130, top: 236, T: 1.7 }, POLE = { x: -1590, top: 760 }, CARP = [[400, 330, 0], [520, 300, 1], [640, 270, 2]];
const TOWER = { x0: -1190, x1: -1060, b: 100, top: 750 }, FLOORS = [270, 430, 590];
const WALK = { x0: -3290, x1: -2050, v: 60, n: 4, h: 158 };
const UMB = [['#c22a30', '#ff8a7a'], ['#3440b8', '#a8b8ff'], ['#c88a2a', '#ffe2a0'], ['#8a2a90', '#f0a0ff']];

// what it adds to the build: its ground (with lanterns.js's own `ledge`), then `hang`, after
// everything that was there before: b = { add, calm, lantern }
export function buildRoad(ledge) {
  const bridge = Object.assign(ARCH.map(q => q.slice()), { cloud: true, paved: true, under: 16 });
  const L = (x0, x1, h, o) => ledge(x0, x1, -h, o);
  const flume = Object.assign(up(FLUME), { cloud: true, paved: true, under: 14, belt: 150 });
  const roofs = HOUSES.map(([a, b, e, r]) => Object.assign(up([[a - 26, e + 12], [a, e], [a + (r - e) * 1.15, r], [b - (r - e) * 1.15, r], [b, e], [b + 26, e + 12]]), { cloud: true, paved: true, under: 18 }));
  const W = {
    polys: [bridge, L(HUT.x0, HUT.x1, HUT.h), flume, L(PIER.x - 46, PIER.x + 46, PIER.h), ...roofs, ...FLOORS.map(h => L(TOWER.x0, TOWER.x1, h)), L(TOWER.x0 - 20, TOWER.x1 + 20, TOWER.top)],
    shi: SHI.map(s => ({ ...s, y: -s.h, a: -0.42, st: 'fill', t: 1.2 * !!s.big, pour: 0 })), raft: { x: -4462, x0: -4462, x1: -3612, y: 26, st: 'moor', t: 0, u: 0, lit: 0, stand: 0, gone: 0 },
    drum: { t: 0, hit: 9 }, umb: [], carp: CARP.map(([h, len, i]) => ({ h, len, i, a: 0.1 })), wind: 1, basket: BOATS.map(() => [0, 0]), sc: null, wheel: 0,
    checkpoints: [[-7700, 0], [-6840, -170], [-5700, -480], [-4900, -330], [-3310, -44], [-1960, -130]].map(([x, y]) => ({ x, y })),
    hints: [
      { x: -7640, y: -240, title: 'THE ROAD UP', line: 'they are all going to the festival · {act} a lantern, and it takes you up with it' },
      { x: -6900, y: -430, title: 'THE WATER WHEEL', line: 'step on a bucket · it goes up full and comes down empty' },
      { x: -5760, y: -790, title: 'THE DEER SCARER', line: 'stand on its tail while it fills · it tips, and throws you' },
      { x: -4790, y: -330, title: 'THE RIVER', line: 'over by the arches · or hold {down} to the quay, and light the raft' },
      { x: -3220, y: -500, title: 'THE POST TOWN', line: 'an umbrella throws you: higher, if you hold {jump}' },
      { x: -1930, y: -430, title: 'THE GREAT DRUM', line: 'on the beat, up · the carp are full while the wind blows' },
    ],
    secret: { id: 'arch', x: PIER.x, y: -PIER.h - 6, r: 46, title: 'UNDER THE THIRD ARCH', line: 'rice, a candle, a flower in a cup · a place laid for someone small' },
    hang(b) {
      const { add, calm, lantern } = b, deck = (half, f, o) => { const p = add(makeMover(half, f, { r: 4, n: 3, ...o })); p.noDraw = true; return p; };
      lantern(-7500, -84, -7462, -HUT.h - 8);
      // the wheel: eight buckets, up on this side, tipped out at the top
      this.buckets = Array.from({ length: 8 }, (_, i) => deck(42, t => { const p = t * 2 * PI / WH.T + i * PI / 4; return { x: WH.x + WH.R * cos(p), y: -WH.h + WH.R * sin(p), a: 0 }; }));
      for (const s of this.shi) s.pl = deck(s.big ? 58 : 40, () => { const q = s.L - (s.big ? 52 : 34); return { x: s.x - q * cos(s.a), y: s.y - q * sin(s.a) - 9, a: s.a }; });
      const R = this.raft; R.pl = deck(46, t => ({ x: R.x, y: (R.gone > 0.5 ? 4000 : R.y) + 2 * sin(t * 1.4), a: 0.02 * sin(t) }));
      this.boats = BOATS.map(([x, ph], i) => deck(92, t => { const X = x + 46 * sin(t * 0.21 + ph); this.basket[i] = [X + BASKET, -58 + 3 * sin(t * 1.2 + ph)]; return { x: X, y: 20 + 3 * sin(t * 1.2 + ph), a: 0.015 * sin(t * 0.9 + ph) }; }, { n: 4 }));
      for (let i = 0; i < WALK.n; i++) {
        const U = { i, x: 0, y: 0, a: 0, dip: 0, v: 0 }, D = WALK.x1 - WALK.x0; this.umb.push(U);
        U.pl = deck(56, t => { const s = mod(t * WALK.v + i * D / WALK.n, D); U.x = WALK.x0 + s; U.a = min(1, s / 60, (D - s) / 60); U.step = t * 6 + i * 2; U.y = roadY(U.x) - WALK.h - 2 * abs(sin(U.step)) + U.dip * 16; return { x: U.x, y: U.a < 0.6 ? 4000 : U.y, a: 0 }; });
      }
      this.skin = deck(64, () => ({ x: DRUM.x, y: -DRUM.h - DRUM.top + 130, a: 0 }));
      // the carp: each hung from the pole by its mouth, and lifted by the wind
      for (const c of this.carp) {
        const N = 7, p = Array.from({ length: N }, (_, k) => [POLE.x + 16 + k * c.len / (N - 1), -c.h]);
        c.pl = add(makeDriven('carp', p, p.map(() => 5), (pl, t) => { const C = pl.chains[0].nodes; let x = POLE.x + 16, y = -c.h; for (let k = 0; k < N; k++) { const n = pl.nodes[C[k]]; n.x = x; n.y = y + 7 * this.wind * sin(t * 4 - k * 0.9 + c.i) * k / N; const a = c.a * (0.7 + 0.5 * k / N); x += cos(a) * c.len / (N - 1); y += sin(a) * c.len / (N - 1); } })); c.pl.noDraw = true;
      }
      for (const [k, x, h] of [['moth', -7160, 480], ['gnat', -7010, 520], ['moth', -6870, 560], ['gnat', -6730, 640], ['gnat', -6200, 760], ['moth', -5960, 740], ['gnat', -5320, 1000], ['moth', -5150, 1010], ['gnat', -4980, 980], ['moth', -4820, 910], ['gnat', -4350, 560], ['moth', -4090, 620], ['gnat', -3930, 580], ['moth', -3640, 640], ['gnat', -3470, 610], ['moth', -3310, 560], ['gnat', -2920, 560], ['moth', -2460, 620], ['gnat', -1900, 700], ['gnat', -1740, 760], ['gnat', -960, 800], ['moth', -820, 730], ['gnat', -680, 640], ['gnat', -545, 540]]) calm(k, x, -h);
    },
    // the heat over a fire basket: it bears spread wings to 560 up
    lift(x, y) { if (x < RIV.x0 - 100 || x > RIV.x1 + 200 || y < -640 || y > 60) return 0; let l = 0; for (const [bx] of this.basket) l = max(l, 1500 * max(0, 1 - (abs(x - bx) / 92) ** 2) * min(1, (y + 640) / 180)); return l; },
    update(dt, t, m, fx, inp, act) {
      const alive = m.state !== 'dead', on = p => alive && m.state === 'ground' && !!m.surf && m.surf.ch.plant === p, near = (x, d = 900) => fx && abs(m.pos.x - x) < d;
      const cast = (vx, vy, sfx, p, cols) => { m.leaveSurface(); m.leftT = 0.15; m.vel.x = vx; m.vel.y = vy; if (fx) { fx.sfx(sfx, p); fx.burst(m.pos.x, m.pos.y + 12, 14, cols, 280); } };
      m.inputStick = m.inputStick || { x: 0, y: 0 }; if (alive && m.state === 'ground') crossing(m, this.ground, BR);
      // ---- the wheel: at the top each bucket tips out what it has into the flume, you too
      this.wheel = t * 2 * PI / WH.T;
      this.buckets.forEach((p, i) => { const q = mod(this.wheel + i * PI / 4, 2 * PI); if (q > 1.6 * PI && q < 1.85 * PI && on(p)) cast(260, -330, 'splash', undefined, ['#a8d0ff', '#ffffff']); });
      // ---- the deer scarers: fill, tip (the tail flies up), pour, fall back on the stone: tok
      for (const s of this.shi) {
        s.t += dt; s.pour = max(0, s.pour - dt * 2.4); const T = s.big ? 2.7 : 2.2;
        if (s.st === 'fill') { s.a = -0.42 + 0.09 * ss((s.t - T + 0.5) / 0.5); if (s.t > T) { s.st = 'tip'; s.t = 0; } }
        else if (s.st === 'tip') { s.a = -0.33 + 0.9 * (s.t / 0.15) ** 2; if (on(s.pl) && s.t > 0.08) { cast(s.v[0], s.v[1], 'rebound', s.big ? 380 : 620, ['#c8f08a', '#a8d0ff', '#ffffff']); if (fx) fx.shake(s.big ? 5 : 2); } if (s.t > 0.15) { s.st = 'pour'; s.t = 0; s.a = 0.57; s.pour = 1; if (near(s.x)) fx.sfx('splash'); } }
        else if (s.st === 'pour') { if (s.t > 0.55) { s.st = 'back'; s.t = 0; } }
        else { s.a = 0.57 - 0.99 * min(1, s.t / 0.32) ** 2; if (s.t > 0.32) { s.st = 'fill'; s.t = 0; s.a = -0.42; if (near(s.x)) fx.sfx('knock'); } }
      }
      stepOff(m, dt, this.shi.some(s => on(s.pl)) || this.carp.some(c => on(c.pl)) || (this.raft.st === 'far' && on(this.raft.pl)));
      // ---- the raft lantern: lit, it goes across; at the far side it burns out, and is back
      const R = this.raft, onR = on(R.pl); R.t += dt; R.gone = max(0, R.gone - dt);
      if (R.st === 'moor') {
        R.x = R.x0; R.stand = onR ? R.stand + dt : max(0, R.stand - dt); R.lit = 0.5 * min(1, R.stand / 1.4);
        const hit = alive && ((act && (onR || (abs(m.pos.x - R.x) < 90 && abs(m.pos.y - R.y) < 90))) || (m.strikeT > 0 && m.strikeAt && abs(m.strikeAt.x - R.x) < 70 && abs(m.strikeAt.y - R.y) < 70));
        if (R.gone <= 0 && (hit || R.stand > 1.4)) { R.st = 'go'; R.t = 0; R.stand = 0; if (fx) { fx.sfx('rebound', 700); fx.ring(R.x, R.y - 40, '#ffd27a', 90); fx.burst(R.x, R.y - 40, 10, ['#ffd27a', '#ff8a4a', '#fff6d8'], 160); } }
      } else if (R.st === 'go') { R.lit = min(1, R.lit + dt * 4); const u = min(1, R.t / 7.5), e = u < 0.15 ? u * u / 0.3 : u > 0.85 ? 0.85 - (1 - u) ** 2 / 0.3 : u - 0.075; R.x = R.x0 + (R.x1 - R.x0) * e / 0.85; if (u >= 1) { R.st = 'far'; R.t = 0; } }
      else if (R.st === 'far') { R.lit = R.t > 2 ? 0.55 + 0.45 * sin(R.t * 34) : 1; if (R.t > 3 && !onR || R.t > 6) { R.st = 'moor'; R.t = 0; R.gone = 1; if (onR) m.leaveSurface(); if (near(R.x)) fx.sfx('puff'); } }
      // ---- the umbrellas: come down on one, and it throws you
      for (const U of this.umb) {
        U.v += (-U.dip * 240 - U.v * 10) * dt; U.dip += U.v * dt;
        if (on(U.pl)) { const h = inp && inp.jump ? 1 : 0; U.v = 8; U.dip = 0.5; cast(max(m.vel.x * 0.6, 0) + 130, -930 - 210 * h, 'rebound', 720, [UMB[U.i][1], '#ffffff']); if (fx) fx.ring(U.x, U.y, UMB[U.i][1], 80); }
      }
      // ---- the great drum: on the beat, off it
      const D = this.drum, b0 = floor(D.t / DRUM.T); D.t += dt; D.hit += dt;
      if (floor(D.t / DRUM.T) !== b0) { D.hit = 0; if (near(DRUM.x, 1100)) { fx.sfx('stomp'); if (near(DRUM.x, 420)) fx.shake(3); } if (on(this.skin)) { cast(390, -1330, 'rebound', 300, [GOLD, '#ffffff']); if (fx) fx.ring(DRUM.x, m.pos.y, GOLD, 150); } }
      // ---- the wind in the carp: it blows, it drops, it blows
      const w = mod(t, 7.5); this.wind = w < 5 ? ss(w / 0.9) : 1 - ss((w - 5) / 0.9);
      for (const c of this.carp) { const to = 1.25 - 1.17 * this.wind; c.a += (to - c.a) * min(1, dt * (2.4 - c.i * 0.3)); }
    },
  };
  return W;
}

/* ================================================================ drawn.
   What stands still is made once into paths (`scene`), by where it is; a frame fills and lights
   only what is in view. Lines of one look in a piece are one path. */
function machiya(S, [x0, x1, e, r, kind], b) {   // a town house: shop below, paper and a rail above, tiles
  const q = S.at(x0 - 70, x1 + 90), w = x1 - x0, y = h => -h, sk = b + 124, Q = '#5a68c8';
  pg(q.F('#0e0a18'), [[x0 + 14, y(b - 40)], [x0 + 14, y(e)], [x1 - 14, y(e)], [x1 - 14, y(b - 40)]]);
  const wood = q.S('rgba(255,150,90,0.34)', 1.6), bars = q.S('rgba(40,14,10,0.85)', 2.2), lit = q.F('#ffb45a', 0.62), dim = q.F('#6a4a78', 0.35), shade = q.F('#1a0a10', 0.8);
  // the shop: lattice, lit from in; a door with its cloth
  const n = max(3, round(w / 82)), cw = (w - 36) / n, door = kind === 'tea' ? 1 : n - 2;
  for (let i = 0; i < n; i++) { const X = x0 + 18 + i * cw; seg(wood, X, y(b), X, y(sk)); if (i === door) { lit.rect(X + 5, y(b + 96), cw - 10, 94); const c = ({ tea: ['#7a1a22', '#ff9a8a'], umb: ['#22307a', '#a8b8ff'], inn: ['#1c4a4a', '#9af0e0'] })[kind] || ['#5a2a10', GOLD]; const cl = q.F(c[0]), ce = q.G(c[1], '#ffffff', 0.7, 0.7), k = 3, nw = (cw - 6) / k; for (let j = 0; j < k; j++) { const a = X + 3 + j * nw; pg(cl, [[a, y(b + 100)], [a + nw - 2, y(b + 100)], [a + nw - 3, y(b + 56)], [a + 1, y(b + 56 + (j & 1) * 3)]]); pg(ce, [[a, y(b + 100)], [a + nw - 2, y(b + 100)], [a + nw - 3, y(b + 56)], [a + 1, y(b + 56 + (j & 1) * 3)]]); } const mo = q.S('rgba(255,250,235,0.85)', 2.4), mx = X + cw / 2; mo.moveTo(mx + 10, y(b + 78)); mo.arc(mx, y(b + 78), 10, 0, PI * 2); if (kind === 'tea') { seg(mo, mx - 6, y(b + 76), mx + 6, y(b + 76)); seg(mo, mx, y(b + 76), mx, y(b + 70)); } else if (kind === 'umb') { pl(mo, [[mx - 7, y(b + 75)], [mx, y(b + 84)], [mx + 7, y(b + 75)]]); seg(mo, mx, y(b + 84), mx, y(b + 71)); } else seg(mo, mx - 7, y(b + 78), mx + 7, y(b + 78)); }
    else { lit.rect(X + 6, y(b + 84), cw - 12, 60); for (let k = 1; k < 7; k++) seg(bars, X + 6 + k * (cw - 12) / 7, y(b + 84), X + 6 + k * (cw - 12) / 7, y(b + 24)); q.lamp(X + cw / 2, y(b + 50), 80, 0.2); shade.rect(X + 6, y(b + 24), cw - 12, 20); } }
  // the storeys over it: paper windows, somebody's shadow in one, a rail
  for (let h = sk + 14, f = 0; h < e - 70; h += 118, f++) {
    const T = min(e - 8, h + 104); seg(wood, x0 + 14, y(h), x1 - 14, y(h));
    for (let i = 0; i < n; i++) { const X = x0 + 26 + i * cw, on = hash(x0 + i * 3 + f * 7) < 0.66, H = min(66, T - h - 22), g = on ? lit : dim; g.rect(X, y(h + 14 + H), cw - 16, H); for (let k = 1; k < 4; k++) seg(bars, X + k * (cw - 16) / 4, y(h + 14 + H), X + k * (cw - 16) / 4, y(h + 14)); seg(bars, X, y(h + 14 + H / 2), X + cw - 16, y(h + 14 + H / 2)); if (on) q.lamp(X + cw / 2 - 8, y(h + 46), 62, 0.22);
      if (on && hash(x0 + i + f) > 0.45) { const s = q.F('#2a0e10', 0.7), mx = X + cw / 2 - 8, by = y(h + 14); pg(s, [[mx - 13, by], [mx - 11, by - 22], [mx - 4, by - 30], [mx + 5, by - 30], [mx + 12, by - 20], [mx + 13, by]]); s.moveTo(mx + 7, by - 38); s.arc(mx, by - 38, 7, 0, PI * 2); s.rect(mx - 3, by - 49, 6, 5); if (f) { s.rect(mx + 6, by - 26, 24, 3); } } }
    const rail = q.G('#c8643a', VERC, 0.8, 0.55); seg(rail, x0 + 6, y(h + 20), x1 - 6, y(h + 20)); for (let X = x0 + 8; X < x1; X += 24) seg(rail, X, y(h + 20), X, y(h));
  }
  const roof = (a, c, lo, hi, tipd) => { const sl = (hi - lo) * 1.15, p = [[a - 26, y(lo + 12)], [a, y(lo)], [a + sl, y(hi)], [c - sl, y(hi)], [c, y(lo)], [c + 26, y(lo + 12)], [c - 6, y(lo - 13)], [a + 6, y(lo - 13)]]; pg(q.F(TILE), p); const tl = q.S('rgba(130,150,255,0.33)', 1.4); for (let X = a + 6; X < c; X += 15) { const h = min(hi, lo + min(X - a, c - X) / 1.15); seg(tl, X, y(h) + 2, X, y(lo - 11)); } const ro = q.S('rgba(150,170,255,0.5)', 1.2); seg(ro, a + 4, y(lo - 13), c - 4, y(lo - 13)); return p; };
  roof(x0 - 14, x1 + 14, sk - 14, sk + 16); pl(q.G(INDIGO, INDC, 0.9, 0.6), [[x0 - 40, y(sk - 2)], [x0 - 14, y(sk - 14)], [x0 + 20, y(sk + 16)], [x1 - 20, y(sk + 16)], [x1 + 14, y(sk - 14)], [x1 + 40, y(sk - 2)]]);
  roof(x0, x1, e, r); const cap = q.F('#20264e'), s = (r - e) * 1.15; cap.rect(x0 + s - 6, y(r) - 1, w - 2 * s + 12, 9);
  // small red lanterns along the eaves of the shop
  const red = q.F('#ff6a3a', 0.95), rs = q.S('rgba(90,16,10,0.8)', 1); for (let X = x0 + 8, k = 0; X <= x1 - 4; X += 46, k++) { red.moveTo(X + 8, y(sk - 32)); red.ellipse(X, y(sk - 32), 8, 11, 0, 0, PI * 2); seg(rs, X - 7, y(sk - 28), X + 7, y(sk - 28)); seg(rs, X - 7, y(sk - 36), X + 7, y(sk - 36)); seg(wood, X, y(sk - 14), X, y(sk - 21)); q.lamp(X, y(sk - 32), 44, 0.4, 1); }
}
const parasol = (q, x, y, r, i, a0 = 0) => { const [c, l] = UMB[i & 3], f = q.F(c, 0.92), e = q.G(l, '#ffffff', 0.9, 0.8), ri = q.S('rgba(20,6,12,0.55)', 1.2), n = 14; pg(f, Array.from({ length: n }, (_, k) => [x + r * cos(a0 + k * 2 * PI / n), y + r * sin(a0 + k * 2 * PI / n)])); pg(e, Array.from({ length: n }, (_, k) => [x + r * cos(a0 + k * 2 * PI / n), y + r * sin(a0 + k * 2 * PI / n)])); for (let k = 0; k < n; k++) seg(ri, x, y, x + r * cos(a0 + k * 2 * PI / n), y + r * sin(a0 + k * 2 * PI / n)); const w = q.F('#fff0dc', 0.75); w.moveTo(x + r * 0.72, y); w.arc(x, y, r * 0.72, 0, PI * 2); w.moveTo(x + r * 0.54, y); w.arc(x, y, r * 0.54, 0, PI * 2, true); };

function scene() {
  const B = sheet(), M = sheet(), F = sheet(), y = h => -h;
  // ---- the far hillside: terrace over terrace, every one a mirror
  const crest = x => 390 + 95 * sin(x / 390) + 42 * sin(x / 171 + 1) - 680 * ss((x + 5400) / 700) + 90 * ss((x + 7000) / 900), bend = (x, r) => 30 + r * 40 + 13 * sin(x / 150 + r * 0.9) + 9 * sin(x / 67 - r * 1.3);
  for (let X0 = -9000; X0 < -4640; X0 += 480) {
    const q = B.at(X0, X0 + 480), top = []; q.pic = [-700, 200]; const ed = q.S('rgba(170,195,255,0.55)', 1.3), bank = q.S('rgba(120,220,150,0.34)', 2.2); for (let x = X0; x <= X0 + 480; x += 24) top.push([x, y(crest(x))]);
    pg(q.F('#0b1136'), [...top, [X0 + 480.5, 200], [X0, 200]]); pl(ed, top); const sh = q.F('#7f9cf0', 0.3), dk = q.F('#5a74d0', 0.24), sh2 = q.F('#ffe6b8', 0.42);
    // each terrace follows the hill round; its water is parted by low banks
    for (let r = 0; r < 15; r++) for (let x = X0, k = floor(X0 / 24); x < X0 + 480; x += 24, k++) { const e = x + 24, h = bend(x, r), h2 = bend(e, r); if (h > crest(x) - 26 || h2 > crest(e) - 26) continue; seg(bank, x, y(h) + 7, e, y(h2) + 7); const c = floor((k + r * 3) / 5); if (mod(k + r * 3, 5) === 4 && hash(c + r * 17) < 0.8) { seg(bank, x + 6, y(h) + 7, x + 16, y(h2) - 8); continue; } const w = 9 + 5 * sin(k * 0.7 + r), g = hash(c * 3 + r * 7); pg(g < 0.1 ? sh2 : g < 0.55 ? sh : dk, [[x, y(h) + 5], [x, y(h + w)], [e, y(h2 + w)], [e, y(h2) + 5]]); seg(ed, x, y(h + w), e, y(h2 + w)); }
    if (X0 < -5400) { const hx = X0 + 120 + 200 * hash(X0), hy = y(crest(hx)) + 8, h = q.F('#060a20'); for (const [d, k] of [[0, 1], [62, 0.75]]) { const Y = y(crest(hx + d)) + 10; pg(h, [[hx + d - 26 * k, Y + 14], [hx + d - 31 * k, Y - 10 * k], [hx + d, Y - 40 * k], [hx + d + 31 * k, Y - 10 * k], [hx + d + 26 * k, Y + 14]]); q.F('#ffc070', 0.9).rect(hx + d - 6, Y - 6, 11, 10); q.lamp(hx + d, Y - 2, 46, 0.4); } }
  }
  // ---- the banks between the paddies: stone, and grass along it
  PADDY.forEach(([a, b, h], i) => { if (i) { const q = F.at(a - 20, a + 60), s = q.S('rgba(255,190,130,0.4)', 1.3), h0 = PADDY[i - 1][2], f = q.F('#1a1734'); f.rect(a, y(h) + 5, 34, h - h0 - 3); for (let r = 0; r < 5; r++) { const Y = y(h) + 8 + r * (h - h0) / 5; if (Y > y(h0) - 6) break; seg(s, a, Y + 16, a + 34, Y + 16); seg(s, a + (r & 1 ? 12 : 22), Y, a + (r & 1 ? 12 : 22), Y + 16); } } });
  // ---- the watcher's hut on its legs; a rope of clappers from it
  { const q = B.at(HUT.x0 - 60, HUT.x1 + 460), w = q.G('#c8743a', VERC, 1.2, 0.7), h = HUT.h, lf = q.F(WOOD), l2 = q.F('#ffb45a', 0.55); for (const X of [HUT.x0 + 14, HUT.x1 - 14]) seg(w, X, 0, X, y(h)); seg(w, HUT.x0 + 14, 0, HUT.x1 - 14, y(h * 0.5)); seg(w, HUT.x1 - 14, y(h * 0.5), HUT.x0 + 14, y(h)); seg(w, HUT.x0 + 14, y(h * 0.5), HUT.x1 - 14, y(h * 0.5));
    lf.rect(HUT.x0 + 26, y(h + 84), 108, 84); l2.rect(HUT.x0 + 40, y(h + 66), 40, 44); const rf = q.F('#3a2c16'), re = q.G('#e0b060', PAPER, 1, 0.75), st = q.S('rgba(224,176,96,0.35)', 1.3); const T = [[HUT.x0 - 14, y(h + 66)], [HUT.x0 + 60, y(h + 150)], [HUT.x1 - 60, y(h + 150)], [HUT.x1 + 14, y(h + 66)]]; pg(rf, T); pg(re, T); for (let k = 1; k < 12; k++) { const u = k / 12; seg(st, HUT.x0 + 56 + 48 * u, y(h + 148), HUT.x0 - 10 + (HUT.x1 - HUT.x0 + 20) * u, y(h + 68)); } q.lamp(HUT.x0 + 60, y(h + 44), 90, 0.4);
    const ro = q.S('rgba(255,200,150,0.5)', 1.3), cl = q.F('#a8683a'); ro.moveTo(HUT.x1, y(h + 30)); ro.quadraticCurveTo(-7080, y(170), -6900, y(250)); seg(ro, -6900, y(250), -6900, y(80)); for (let k = 1; k < 9; k++) { const u = k / 9, X = (1 - u) ** 2 * HUT.x1 + 2 * u * (1 - u) * -7080 + u * u * -6900, Y = -((1 - u) ** 2 * (h + 30) + 2 * u * (1 - u) * 170 + u * u * 250); cl.rect(X - 5, Y, 10, 15); }
    seg(ro, HUT.x0 + 10, y(h), HUT.x0 + 10, y(h) + 20); }
  // ---- the lantern's post at the start, a wayside stone with a red bib, the scarecrow
  { const q = B.at(-7860, -7400), w = q.S('rgba(255,170,110,0.7)', 1.6); pl(w, [[-7558, 0], [-7558, -142]]); pl(w, [[-7558, -118], [-7500, -118], [-7500, -96]]); seg(w, -7558, -90, -7530, -118);
    for (const [x, s] of [[-7830, 1], [-7785, 0.8], [-7748, 0.62]]) { const f = q.F('#1c1e40'), e = q.G('#8f9cf0', INDC, 0.9, 0.6), k = q.F('#d8342e'), p = [[x - 16 * s, 0], [x - 15 * s, -46 * s], [x - 9 * s, -56 * s], [x + 9 * s, -56 * s], [x + 15 * s, -46 * s], [x + 16 * s, 0]]; pg(f, p); pg(e, p); for (const g of [f, e]) { g.moveTo(x + 13 * s, -68 * s); g.arc(x, -68 * s, 13 * s, 0, PI * 2); } pg(k, [[x - 15 * s, -52 * s], [x + 15 * s, -52 * s], [x + 9 * s, -28 * s], [x - 9 * s, -28 * s]]); const z = q.S('rgba(220,228,255,0.8)', 1.3); seg(z, x - 7 * s, -69 * s, x - 2 * s, -69 * s); seg(z, x + 2 * s, -69 * s, x + 7 * s, -69 * s); } q.F('#ffd896').rect(-7722, -9, 7, 9); q.lamp(-7718, -14, 70, 0.6); }
  { const x = -6000, b = 270, q = B.at(x - 90, x + 90), w = q.S('#a8743a', 4), k = q.F('#3a2c5a'), e = q.G('#b8a0ff', '#fff', 0.9, 0.6), h = q.F('#c89a4a'), he = q.G('#ffd890', '#fff', 0.9, 0.8); seg(w, x, y(b), x, y(b + 120)); seg(w, x - 64, y(b + 92), x + 64, y(b + 92)); const p = [[x - 60, y(b + 99)], [x + 60, y(b + 99)], [x + 56, y(b + 72)], [x + 18, y(b + 78)], [x + 20, y(b + 40)], [x - 20, y(b + 40)], [x - 18, y(b + 78)], [x - 56, y(b + 72)]]; pg(k, p); pg(e, p); pg(h, [[x - 34, y(b + 122)], [x, y(b + 144)], [x + 34, y(b + 122)]]); pg(he, [[x - 34, y(b + 122)], [x, y(b + 144)], [x + 34, y(b + 122)]]); const c = q.F('#060812'); pg(c, [[x + 30, y(b + 100)], [x + 38, y(b + 116)], [x + 50, y(b + 118)], [x + 60, y(b + 112)], [x + 46, y(b + 106)], [x + 42, y(b + 100)]]); }   // (and a crow, not scared)
  // ---- the wheel's frame, behind; the flume on its trestles
  { const q = B.at(WH.x - 300, WH.x + 300), w = q.F('#170b10'), e = q.G('#b8622e', VERC, 1.1, 0.6); for (const s of [-1, 1]) { const p = [[WH.x + s * 6, y(WH.h + 18)], [WH.x + s * 34, y(WH.h + 18)], [WH.x + s * 176, y(166)], [WH.x + s * 140, y(166)]]; pg(w, p); pg(e, p); } }
  { const [[ax, ah], [bx, bh]] = FLUME, H = x => ah + (bh - ah) * (x - ax) / (bx - ax), n = 7; for (let i = 0; i < n; i++) { const x = ax + 120 + i * 146, b = -at(ROADA, x), q = B.at(x - 60, x + 60), e = q.G('#a85a30', VERC, 1, 0.55), h = H(x) - 16; seg(e, x - 12, y(h), x - 34, y(b)); seg(e, x + 12, y(h), x + 34, y(b)); for (let k = b + 70, z = 0; k < h - 40; k += 110, z++) { const u = (h - k) / (h - b), u2 = (h - k - 60) / (h - b); seg(e, x - 12 - 22 * u, y(k), x + 12 + 22 * u, y(k)); seg(e, x - 12 - 22 * u, y(k), x + 12 + 22 * u2, y(k + 60)); } } }
  // ---- the pass: a thatched farmhouse, awake late
  { const x = -5230, b = 480, q = B.at(x - 260, x + 260), f = q.F(WOOD), t = q.F('#33260f'), te = q.G('#e8b860', PAPER, 1.3, 0.8), st = q.S('rgba(232,184,96,0.3)', 1.5), tri = q.F('#1c0f12'), li = q.F('#ffb45a', 0.7), ba = q.S('rgba(40,14,10,0.85)', 2); f.rect(x - 130, y(b + 104), 260, 110); pg(tri, [[x - 112, y(b + 100)], [x, y(b + 300)], [x + 112, y(b + 100)]]); pg(t, [[x - 196, y(b + 78)], [x - 34, y(b + 356)], [x + 34, y(b + 356)], [x + 196, y(b + 78)], [x + 150, y(b + 86)], [x - 150, y(b + 86)]]);
    pl(te, [[x - 196, y(b + 78)], [x - 34, y(b + 356)], [x + 34, y(b + 356)], [x + 196, y(b + 78)]]); pl(te, [[x - 112, y(b + 100)], [x, y(b + 300)], [x + 112, y(b + 100)]]); for (let k = 0; k < 13; k++) { const u = k / 12; for (const s of [-1, 1]) seg(st, x + s * (30 + 164 * u), y(b + 350 - 268 * u), x + s * (10 + 118 * u), y(b + 300 - 196 * u)); }
    for (const [X, H, W, Z] of [[x - 104, b + 22, 88, 62], [x + 18, b + 22, 88, 62], [x - 40, b + 128, 80, 46], [x - 20, b + 210, 40, 34]]) { li.rect(X, y(H + Z), W, Z); for (let k = 1; k < 5; k++) seg(ba, X + k * W / 5, y(H + Z), X + k * W / 5, y(H)); seg(ba, X, y(H + Z / 2), X + W, y(H + Z / 2)); q.lamp(X + W / 2, y(H + Z / 2), 100, 0.3); }
    for (let k = 0; k < 7; k++) seg(q.S('#c89a4a', 5), x - 24 + k * 8, y(b + 352), x - 24 + k * 8 + (k & 1 ? 8 : -8), y(b + 372)); }
  // ---- the bridge: five arches, their piers of stone, a rail with lamps
  { const w = (BR.x1 - BR.x0) / BR.n; for (let k = 0; k < BR.n; k++) {
    const a = BR.x0 + k * w, q = B.at(a - 40, a + w + 40), A = ARCH.slice(k * 10, k * 10 + 11), un = A.map(([x, Y], i) => [x, Y + 15 + 9 * sin(PI * i / 10)]).reverse(); pg(q.F('#2c0a0e'), [...A, ...un]); pl(q.G('#b83a2a', VERC, 0.9, 0.6), un);
    const br = q.S('rgba(255,110,80,0.4)', 1.6); for (let i = 1; i < 10; i++) { const [x, Y] = A[i]; seg(br, x, Y + 2, x, Y + 20); }
    const rl = q.G(VER, VERC, 1.1, 0.85), top = A.map(([x, Y]) => [x, Y - 34]); pl(rl, top); pl(rl, A.map(([x, Y]) => [x, Y - 18])); for (let i = 0; i < 11; i += 2) seg(rl, A[i][0], A[i][1], A[i][0], A[i][1] - 40);
    const cap = q.F(GOLD, 0.9); for (const i of [0, 4, 8]) { cap.moveTo(A[i][0] + 5, A[i][1] - 43); cap.arc(A[i][0], A[i][1] - 43, 5, 0, PI * 2); } q.lamp(A[5][0], A[5][1] - 52, 74, 0.42); const an = q.F('#ffd896', 0.95); an.rect(A[5][0] - 7, A[5][1] - 62, 14, 20);
    if (k) { const p = B.at(a - 60, a + 60), T = [[a - 34, -BR.h + 14], [a + 34, -BR.h + 14], [a + 46, 200], [a - 46, 200]], s = p.S('rgba(170,180,255,0.35)', 1.3); pg(p.F('#171936'), T); pg(p.G('#7f8ce0', INDC, 0.9, 0.5), T); for (let Y = -BR.h + 34, r = 0; Y < 40; Y += 20, r++) { seg(s, a - 37, Y, a + 37, Y); seg(s, a - 14 + (r & 1) * 26, Y - 20, a - 14 + (r & 1) * 26, Y); } }
  } }
  // under the third arch: a place laid
  { const { x, h } = PIER, q = M.at(x - 80, x + 80), s = q.F('#22254a'); s.rect(x - 46, y(h), 92, 16); const c = q.F('#fff0dc'), e = q.G('#ffb0e0', '#fff', 1, 0.9); pg(c, [[x - 28, y(h) - 10], [x - 10, y(h) - 10], [x - 14, y(h)], [x - 24, y(h)]]); c.moveTo(x - 10, y(h) - 10); c.arc(x - 19, y(h) - 10, 9, PI, 0); c.rect(x + 1, y(h) - 15, 6, 15); seg(e, x + 26, y(h), x + 26, y(h) - 24); for (let k = 0; k < 5; k++) { const a = k * 2 * PI / 5 - PI / 2; pg(e, [[x + 26, y(h) - 28], [x + 26 + 11 * cos(a - 0.35), y(h) - 28 + 11 * sin(a - 0.35)], [x + 26 + 11 * cos(a + 0.35), y(h) - 28 + 11 * sin(a + 0.35)]]); } q.lamp(x + 4, y(h) - 22, 110, 0.75); }
  // ---- the quays: posts, a rope, a willow on each bank
  for (const [a, b, wx] of [[-4640, -4515, -4800], [-3545, -3420, -3330]]) { const q = B.at(wx - 200, max(b, wx + 200)), e = q.G('#a85a30', VERC, 1, 0.6); for (const X of [a + 14, b - 10]) seg(e, X, 18, X, -10); const g = roadY(wx) + 4, tr = q.F('#0c1024'), te = q.S('rgba(150,170,255,0.4)', 1.4), lf = q.S('rgba(120,220,150,0.42)', 1.7); pg(tr, [[wx - 13, g], [wx - 6, g - 130], [wx - 22, g - 250], [wx - 4, g - 190], [wx + 20, g - 270], [wx + 8, g - 130], [wx + 13, g]]); pl(te, [[wx - 13, g], [wx - 6, g - 130], [wx - 22, g - 250]]); for (let k = 0; k < 22; k++) { const X = wx - 120 + k * 11.5, t0 = g - 230 - 70 * sin(PI * k / 21); lf.moveTo(wx + (X - wx) * 0.3, t0); lf.quadraticCurveTo(X, t0 - 26, X + 6 * sin(k), t0 + 110 + 60 * hash(k + wx)); } }
  // ---- the town, further back: roof behind roof
  for (let x = -3260, i = 0; x < -620; i++) { const w = 170 + 130 * hash(i + 2), b = -roadY(min(-710, x + w / 2)), e = b + 250 + 190 * hash(i + 4), q = B.at(x - 30, x + w + 30), f = q.F('#0a0b22'), l = q.F('#ffb45a', 0.3), ed = q.S('rgba(140,155,255,0.3)', 1.2); f.rect(x, y(e), w, e - b + 30); const T = [[x - 20, y(e - 4)], [x + 60, y(e + 62)], [x + w - 60, y(e + 62)], [x + w + 20, y(e - 4)]]; pg(q.F('#0e1130'), T); pg(ed, T); for (let k = 0; k < 6; k++) if (hash(i * 7 + k) < 0.5) l.rect(x + 14 + (k % 3) * (w - 28) / 3, y(e - 30 - 80 * floor(k / 3)), (w - 60) / 3, 40); x += w * (0.9 + 0.3 * hash(i)); }
  for (const h of HOUSES) machiya(B, h, -roadY((h[0] + h[1]) / 2));
  // the umbrella maker's: his work put out to dry
  { const q = B.at(-2560, -2360); parasol(q, -2505, -85 - 42, 42, 0, 0.1); parasol(q, -2432, -96 - 34, 34, 1, 0.3); parasol(q, -2470, -85 - 104, 30, 2, 0.2); }
  // ---- the square: the drum's stage; lanterns strung out from the carp's pole
  { const b = DRUM.h, x = DRUM.x, q = B.at(x - 190, x + 190), st = q.F('#2a0c10'), se = q.G(VER, VERC, 1, 0.7), cl = q.F('#f4ead8', 0.8), c2 = q.F('#c8302a', 0.95); st.rect(x - 160, y(b + 26), 320, 26); se.rect(x - 160, y(b + 26), 320, 26); for (let k = 0; k < 10; k++) (k & 1 ? cl : c2).rect(x - 160 + k * 32, y(b + 22), 32, 20); }
  { const q = B.at(POLE.x - 760, POLE.x + 560), p = q.G('#c8743a', VERC, 1.7, 0.8), r = q.S('rgba(255,190,130,0.5)', 1.3), d = q.F('#ff8a4a', 0.95), d2 = q.F('#ffd890', 0.95); seg(p, POLE.x, y(130), POLE.x, y(POLE.top)); for (const [X, H] of [[-2300, 610], [-1200, 380]]) { const h0 = 340; r.moveTo(POLE.x, y(h0)); const mx = (POLE.x + X) / 2, mh = (h0 + H) / 2 - 90; r.quadraticCurveTo(mx, y(mh), X, y(H)); const n = round(abs(X - POLE.x) / 58); for (let k = 1; k < n; k++) { const u = k / n, a = (1 - u) ** 2, c = 2 * u * (1 - u), z = u * u, lx = a * POLE.x + c * mx + z * X, ly = -(a * h0 + c * mh + z * H) + 14, g = k & 1 ? d : d2; g.moveTo(lx + 8, ly); g.ellipse(lx, ly, 8, 11, 0, 0, PI * 2); q.lamp(lx, ly, 46, 0.34, k & 1); } } }
  // ---- the fire tower: four legs, a ladder, a bell under a small roof
  { const { x0, x1, b, top } = TOWER, q = B.at(x0 - 60, x1 + 70), e = q.G('#b8622e', VERC, 1.3, 0.75), rg = q.S('rgba(255,170,110,0.5)', 2), rf = q.F('#3a0d10'), re = q.G(VER, VERC, 1.1, 0.9), bl = q.F('#5a4a20'), be = q.G(GOLD, PAPER, 1.1, 0.9); seg(e, x0 - 6, y(b - 20), x0 + 12, y(top + 96)); seg(e, x1 + 6, y(b - 20), x1 - 12, y(top + 96)); const L = [b, ...FLOORS, top]; for (let i = 0; i < L.length - 1; i++) { seg(e, x0, y(L[i]), x1, y(L[i + 1])); seg(e, x1, y(L[i]), x0, y(L[i + 1])); } for (let h = b + 10; h < top; h += 15) seg(rg, x0 + 52, y(h), x0 + 76, y(h)); seg(rg, x0 + 52, y(b), x0 + 52, y(top)); seg(rg, x0 + 76, y(b), x0 + 76, y(top));
    const T = [[x0 - 34, y(top + 86)], [x0 + 30, y(top + 134)], [x1 - 30, y(top + 134)], [x1 + 34, y(top + 86)], [x1 + 10, y(top + 78)], [x0 - 10, y(top + 78)]]; pg(rf, T); pg(re, T); const mx = (x0 + x1) / 2; pg(bl, [[mx - 13, y(top + 70)], [mx + 13, y(top + 70)], [mx + 17, y(top + 38)], [mx - 17, y(top + 38)]]); pg(be, [[mx - 13, y(top + 70)], [mx + 13, y(top + 70)], [mx + 17, y(top + 38)], [mx - 17, y(top + 38)]]); q.lamp(mx, y(top + 50), 120, 0.4); }
  // standing lamps along the road
  for (const x of [-7120, -6240, -5880, -5440, -4960, -3300, -2900, -2400, -1930, -1330, -980, -640]) { const g = roadY(x) + 2, q = B.at(x - 90, x + 90), f = q.F('#1a0a0e'), e = q.G('#d8743a', VERC, 0.9, 0.65), l = q.F('#ffd896', 0.9); f.rect(x - 4, g - 76, 8, 76); f.rect(x - 15, g - 112, 30, 38); l.rect(x - 11, g - 108, 22, 30); e.rect(x - 15, g - 112, 30, 38); pl(e, [[x - 21, g - 112], [x, g - 126], [x + 21, g - 112]]); seg(e, x, g - 74, x, g); q.lamp(x, g - 92, 130, 0.5); }
  // ---- the ways that are walked, brightest: over everything behind
  const way = (pts, c = GOLD, cc = PAPER) => { const q = M.at(pts[0][0] - 20, pts[pts.length - 1][0] + 20); pl(q.G(c, cc, 1.8, 1), pts); };
  way(ARCH.slice(0, 26)); way(ARCH.slice(25)); for (const [a, b, e, r] of HOUSES) way(up([[a - 26, e + 12], [a, e], [a + (r - e) * 1.15, r], [b - (r - e) * 1.15, r], [b, e], [b + 26, e + 12]]));
  for (const [a, b, h] of [[HUT.x0, HUT.x1, HUT.h], [PIER.x - 46, PIER.x + 46, PIER.h], ...FLOORS.map(h => [TOWER.x0, TOWER.x1, h]), [TOWER.x0 - 20, TOWER.x1 + 20, TOWER.top]]) { const q = M.at(a - 10, b + 10); q.F('#2a1410').rect(a, y(h), b - a, 11); seg(q.G(GOLD, PAPER, 1.8, 1), a, y(h), b, y(h)); }
  // the street's setts, under its line
  for (let x = -3300; x < -720; x += 430) { const q = F.at(x, x + 430), s = q.S('rgba(255,190,140,0.34)', 1.3), l = q.F('#ffb070', 0.07), pts = []; for (let X = x; X <= min(-712, x + 430); X += 43) pts.push([X, roadY(X)]); pl(s, pts.map(([X, Y]) => [X, Y + 17])); pl(s, pts.map(([X, Y]) => [X, Y + 36])); pts.forEach(([X, Y], i) => { seg(s, X, Y + 2, X, Y + 17); seg(s, X + 21, roadY(X + 21) + 17, X + 21, roadY(X + 21) + 36); if (hash(X) < 0.4 && i < pts.length - 1) pg(l, [[X, Y + 2], [pts[i + 1][0], pts[i + 1][1] + 2], [pts[i + 1][0], pts[i + 1][1] + 17], [X, Y + 17]]); }); }
  return { B: B.list, M: M.list, F: F.list };
}

/* the people: gathered into a few paths, all of them drawn at once. s: 1 is about a hundred
   tall; o.fan, o.hat, o.kasa (its umbrella's height), o.arms (0..1 raised, for the dance) */
function soul(C, x, y, s, f, step, col, o = {}) {
  const X = a => x + a * s * f, Y = b => y - b * s, k = 6 * sin(step), line = c => { let p = C.by.get(c); if (!p) C.by.set(c, p = P()); return p; };
  const robe = [[X(-11 - k), Y(0)], [X(-14), Y(34)], [X(-9), Y(76)], [X(8), Y(77)], [X(13), Y(36)], [X(11 + k), Y(0)], [X(3), Y(4)]]; pg(C.f, robe); pg(line(col), robe);
  C.skin.moveTo(X(1) + 8.5 * s, Y(88)); C.skin.arc(X(1), Y(88), 8.5 * s, 0, PI * 2); if (o.hat) { pg(C.f, [[X(-19), Y(91)], [X(1), Y(108)], [X(21), Y(91)]]); pg(line('#e8b860'), [[X(-19), Y(91)], [X(1), Y(108)], [X(21), Y(91)]]); } else { pg(C.f, [[X(-9), Y(86)], [X(-9), Y(98)], [X(1), Y(100)], [X(9), Y(95)], [X(0), Y(90)]]); C.f.moveTo(X(-4) + 5 * s, Y(102)); C.f.arc(X(-4), Y(102), 5 * s, 0, PI * 2); }
  const obi = line(GOLD); seg(obi, X(-11), Y(46), X(11), Y(47)); seg(obi, X(-12), Y(41), X(11.5), Y(42));
  const a = o.arms, h1 = a === undefined ? (o.kasa ? [12, 84] : [18, 50 + 3 * sin(step)]) : [18 + 6 * a, 62 + 44 * a], h2 = a === undefined ? [-13, 44 - 3 * sin(step)] : [-4 + 20 * (1 - a), 60 + 40 * a], ar = line(col); pl(ar, [[X(3), Y(74)], [X(h1[0] * 0.6 + 4), Y((h1[1] + 62) / 2)], [X(h1[0]), Y(h1[1])]]); pl(ar, [[X(3), Y(66)], [X(h1[0] * 0.7), Y(h1[1] - 14)], [X(h1[0]), Y(h1[1])]]); pl(ar, [[X(-3), Y(74)], [X(h2[0]), Y(h2[1])]]);
  if (o.fan) { const w = line('#fff0dc'), c = [X(h1[0]), Y(h1[1])]; seg(w, c[0], c[1], X(h1[0] + 5), Y(h1[1] + 9)); w.moveTo(X(h1[0] + 8) + 9 * s, Y(h1[1] + 17)); w.arc(X(h1[0] + 8), Y(h1[1] + 17), 9 * s, 0, PI * 2); }
  if (o.lamp) { const p = [X(h1[0] + 10), Y(h1[1] - 22)]; seg(line('#d8743a'), X(h1[0]), Y(h1[1]), X(h1[0] + 10), Y(h1[1] + 4)); seg(line('#d8743a'), X(h1[0] + 10), Y(h1[1] + 4), p[0], p[1]); C.lamps = C.lamps || []; C.lamps.push(p); }
}
// the great mountain, over the country you have come from: gone by the time you are in the garden
export function drawRoadSky(R, Wd, Ht) {
  const k = max(0, min(1, (-900 - R.cam.x) / 2200)); if (k <= 0) return;
  const { ctx } = R, x = Wd * (0.3 - (R.cam.x + 4600) / 46000), b = Ht * 0.86, h = Ht * 0.5, w = h * 1.35, q = [[x - w, b], [x - w * 0.42, b - h * 0.5], [x - w * 0.12, b - h * 0.96], [x - w * 0.05, b - h], [x + w * 0.06, b - h * 0.985], [x + w * 0.13, b - h * 0.95], [x + w * 0.44, b - h * 0.48], [x + w, b]];
  ctx.globalAlpha = k; const g = ctx.createLinearGradient(0, b - h, 0, b); g.addColorStop(0, '#202a6c'); g.addColorStop(0.6, '#1c1c56'); g.addColorStop(1, 'rgba(60,30,92,0)'); ctx.fillStyle = g; ctx.fill(pg(P(), q));
  const s = pg(P(), [[x - w * 0.27, b - h * 0.74], [x - w * 0.12, b - h * 0.96], [x - w * 0.05, b - h], [x + w * 0.06, b - h * 0.985], [x + w * 0.13, b - h * 0.95], [x + w * 0.29, b - h * 0.72], [x + w * 0.2, b - h * 0.78], [x + w * 0.15, b - h * 0.66], [x + w * 0.08, b - h * 0.79], [x + w * 0.01, b - h * 0.62], [x - w * 0.06, b - h * 0.78], [x - w * 0.13, b - h * 0.67], [x - w * 0.19, b - h * 0.8]]); ctx.fillStyle = 'rgba(214,226,255,0.5)'; ctx.fill(s);
  ctx.strokeStyle = 'rgba(200,214,255,0.55)'; ctx.lineWidth = 1.4 * R.dpr; ctx.stroke(pl(P(), q.slice(1, 7))); ctx.globalAlpha = 1;
}

export function drawRoadBack(R, v, W) {
  if (v.x0 > -500) return;
  const { ctx } = R, t = R.t, S = W.sc || (W.sc = scene());
  lay(ctx, S.B, v, t);
  // ---- the rice, in its rows, and what stands in it
  const rice = P(), tips = P();
  for (const [a, b, h] of PADDY) { if (!inV(v, a, b) || h === 480) continue; for (let x = floor(max(a + 44, v.x0) / 19) * 19; x < min(b - 14, v.x1); x += 19) { const g = 13 + 12 * hash(x), sw = 3 * sin(t * 1.1 + x * 0.012); for (const d of [-4, 0, 5]) { rice.moveTo(x, -h + 1); rice.lineTo(x + d + sw, -h - g + abs(d)); } if (hash(x + 3) < 0.3) { tips.moveTo(x + sw, -h - g); tips.lineTo(x + sw + 5, -h - g + 5); } } }
  ctx.strokeStyle = 'rgba(120,214,120,0.62)'; ctx.lineWidth = 1.5; ctx.stroke(rice); ctx.strokeStyle = '#ffe6a0'; ctx.lineWidth = 2; ctx.stroke(tips);
  for (const [x, h, f, ph] of [[-7170, 80, 1, 0], [-6330, 170, -1, 2.4], [-8020, 0, 1, 4]]) if (inV(v, x - 60, x + 60)) {   // herons, fishing
    const d = ss((sin(t * 0.5 + ph) - 0.72) / 0.2), y = -h, X = a => x + a * f, b = pg(P(), [[X(-30), y - 34], [X(-6), y - 52], [X(12), y - 48], [X(8), y - 38], [X(-12), y - 32]]), n = P(), l = P(), hx = 16 + 16 * d, hy = 88 - 70 * d; n.moveTo(X(10), y - 48); n.quadraticCurveTo(X(24 - 8 * (1 - d)), y - 62, X(hx), y - hy); n.lineTo(X(hx + 20), y - hy + 4 + 12 * d); seg(l, X(-4), y - 36, X(-4), y); seg(l, X(2), y - 36, X(4), y - 18); seg(l, X(4), y - 18, X(2), y); ctx.fillStyle = '#c8d4f8'; ctx.fill(b); glow(ctx, n, '#dfe8ff', '#fff', 1.6, 0.9); glow(ctx, l, '#a8b4e8', '#fff', 0.8, 0.6);
  }
  // ---- the wheel
  if (inV(v, WH.x - 300, WH.x + 300)) {
    ctx.save(); ctx.translate(WH.x, -WH.h); ctx.rotate(turn(W.wheel)); if (!S.wheel) { const w = S.wheel = { f: P(), e: P(), s: P() }; for (const r of [[250, 226], [96, 78]]) { w.f.moveTo(r[0], 0); w.f.arc(0, 0, r[0], 0, PI * 2); w.f.moveTo(r[1], 0); w.f.arc(0, 0, r[1], 0, PI * 2, true); for (const q of r) { w.e.moveTo(q, 0); w.e.arc(0, 0, q, 0, PI * 2); } } for (let i = 0; i < 16; i++) { const c = cos(i * PI / 8), s = sin(i * PI / 8); seg(w.s, 24 * c, 24 * s, 226 * c, 226 * s); seg(w.s, 250 * c, 250 * s, 274 * c, 274 * s); const c2 = cos((i + 0.5) * PI / 8), s2 = sin((i + 0.5) * PI / 8); seg(w.s, 226 * c2, 226 * s2, 250 * c2, 250 * s2); } w.f.moveTo(26, 0); w.f.arc(0, 0, 26, 0, PI * 2); w.e.moveTo(26, 0); w.e.arc(0, 0, 26, 0, PI * 2); }
    ctx.fillStyle = '#23100f'; ctx.fill(S.wheel.f, 'evenodd'); glow(ctx, S.wheel.s, '#a85a30', VERC, 1.5, 0.6); glow(ctx, S.wheel.e, '#e08a4a', PAPER, 1.4, 0.85); ctx.restore();
    const wet = P(); for (let i = 0; i < 26; i++) { const u = mod(t * 0.9 + i / 26 * 3.7, 1), a = -PI * (0.1 + 0.55 * hash(i)), x = WH.x + 250 * cos(a), y = -WH.h + 250 * sin(a); seg(wet, x, y + 380 * u * u, x, y + 380 * u * u + 14); } ctx.strokeStyle = 'rgba(180,210,255,0.55)'; ctx.lineWidth = 1.6; ctx.stroke(wet);
  }
  // ---- the smoke off the farm's roof; the river's heat
  if (inV(v, -5400, -5000)) { ctx.fillStyle = 'rgba(170,180,240,0.07)'; ctx.beginPath(); for (let i = 0; i < 8; i++) { const u = mod(t * 0.09 + i / 8, 1), x = -5230 + 90 * u * u + 10 * sin(u * 9 + t), y = -860 - 260 * u, r = 10 + 34 * u; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, PI * 2); } ctx.fill(); }
  // ---- those who are going, and those who have stopped
  const C = crowd(), who = (a, b, sp, ph, s, col, o) => { const [x, f] = pace(a, b, sp, ph, t); if (inV(v, x - 80, x + 80)) soul(C, x, roadY(x), s, f, t * sp / 9 + ph, col, o); }, st = (x, s, f, col, o) => { if (inV(v, x - 80, x + 80)) soul(C, x, roadY(x), s, f, 0.4 * sin(t * 1.3 + x), col, o); };
  st(-7690, 1, 1, '#a8b8ff', { lamp: true }); who(-7640, -7300, 24, 60, 0.98, '#ff9a8a', { hat: true }); st(-5380, 1, -1, '#9af0c0', { fan: true }); who(-5120, -4960, 20, 0, 0.66, '#ffd08a', { lamp: true });
  st(-4430 + 270, 1, 1, '#ffb0d0', { fan: true }); who(-4260, -3980, 22, 80, 1, '#a8b8ff', { lamp: true }); who(-3800, -3500, 26, 10, 1.02, '#ffd08a', { hat: true });
  who(-3230, -2990, 14, 0, 1, '#ffb0d0', { fan: true }); st(-2990, 0.62, -1, '#9af0c0', { fan: true }); who(-2840, -2570, 30, 120, 1, '#c8a0ff', { hat: true }); st(-2300, 1, 1, '#ff9a8a', { fan: true }); st(-2262, 0.96, -1, '#a8b8ff', { fan: true }); who(-1000, -760, 26, 30, 1, '#ffd08a', { lamp: true }); who(-980, -740, 23, 90, 0.64, '#ffb0d0', { fan: true });
  // the dance: all of them the same step, and a clap
  { const b = mod(W.drum.t / DRUM.T, 2), a = ss(b < 1 ? b * 1.6 : (2 - b) * 1.6); for (let i = 0; i < 7; i++) { const x = -1560 + i * 58 + 14 * sin(W.drum.t * PI / DRUM.T / 2); if (inV(v, x - 60, x + 60)) soul(C, x, roadY(x), 0.94 + 0.06 * (i & 1), i & 1 ? 1 : 1, W.drum.t * 2 * PI / DRUM.T, ['#ff9a8a', '#a8b8ff', '#ffd08a', '#ffb0d0', '#9af0c0', '#c8a0ff', '#ff9a8a'][i], { arms: a, hat: i % 3 === 1 }); } }
  // the drummers, one each side, a stick up while the other is down
  if (inV(v, DRUM.x - 200, DRUM.x + 200)) { const h = W.drum.hit, stage = -DRUM.h - 26; for (const s of [-1, 1]) { const u = ss(1 - h / 0.35) , x = DRUM.x + s * 112; soul(C, x, stage, 1.08, -s, 0, '#ff6a5a', { arms: 0.9 - 0.8 * u }); const w = C.by.get('#fff0dc') || C.by.set('#fff0dc', P()).get('#fff0dc'); seg(w, x - s * 22, stage - 108 + 40 * u, x - s * 52, stage - 128 + 58 * u); } }
  // under the umbrellas
  for (const U of W.umb) if (inV(v, U.x - 90, U.x + 90) && U.a > 0.5) soul(C, U.x - 8, roadY(U.x), 1.02, 1, U.step, UMB[U.i][1], { kasa: true });
  people(ctx, C);
}
const turn = a => a % (2 * PI);

export function drawRoadMid(R, v, W) {
  if (v.x0 > -500) return;
  const { ctx } = R, t = R.t, S = W.sc || (W.sc = scene());
  lay(ctx, S.M, v, t);
  // ---- the wheel's buckets, full on the way up
  if (inV(v, WH.x - 320, WH.x + 320)) { const f = P(), e = P(), wt = P(), d = P(); for (const p of W.buckets) { const C = p.chains[0].nodes, a = p.nodes[C[0]], b = p.nodes[C[2]], x = (a.x + b.x) / 2, y = a.y, q = [[x - 42, y], [x + 42, y], [x + 32, y + 30], [x - 32, y + 30]]; pg(f, q); pg(e, q); seg(d, x - 42, y, x + 42, y); if (x < WH.x + 40) wt.rect(x - 38, y + 4, 76, 7); } ctx.fillStyle = '#3a1a10'; ctx.fill(f); ctx.fillStyle = 'rgba(150,190,255,0.85)'; ctx.fill(wt); glow(ctx, e, '#e08a4a', PAPER, 1.1, 0.8); glow(ctx, d, GOLD, PAPER, 1.8, 1); }
  // ---- the flume, and its water going by
  if (inV(v, FLUME[0][0], FLUME[1][0] + 60)) {
    const [[ax, ah], [bx, bh]] = FLUME, f = pg(P(), [[ax, -ah], [bx, -bh], [bx, -bh + 20], [ax, -ah + 20]]), w = pl(P(), [[ax, -ah - 1], [bx, -bh - 1]]); ctx.fillStyle = '#2a1210'; ctx.fill(f); glow(ctx, f, '#b8622e', VERC, 1, 0.6); glow(ctx, w, '#8fb4ff', '#ffffff', 2, 1); ctx.save(); ctx.setLineDash([26, 40]); ctx.lineDashOffset = -t * 150; ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2; ctx.stroke(w); ctx.restore();
    const s = W.shi[1], m = [s.x + s.L * cos(s.a) - 16, s.y + s.L * sin(s.a) - 14], p = P(); for (let k = 0; k < 5; k++) { p.moveTo(bx - 1 + k, -bh); p.quadraticCurveTo(bx + 16 + k * 3, -bh + 4, m[0] + k * 3 + 1.5 * sin(t * 9 + k), max(-bh + 14, m[1])); } ctx.strokeStyle = 'rgba(170,205,255,0.75)'; ctx.lineWidth = 2; ctx.stroke(p);
  }
  // ---- the deer scarers: a length of bamboo on its stand, a stone, a basin
  for (const s of W.shi) if (inV(v, s.x - s.L - 60, s.x + s.L + 90)) {
    const g = roadY(s.x), r = s.big ? 21 : 13, L = s.L, st = P(), sf = P(), ba = P(), f = -0.42, tx = s.x - (L - 20) * cos(f), ty = s.y - (L - 20) * sin(f) + r;
    for (const k of [-1, 1]) seg(st, s.x + k * 5, s.y, s.x + k * r * 1.3, g); seg(st, s.x - r, s.y + 34, s.x + r, s.y + 34); glow(ctx, st, '#a8c85a', RICEC, 1.8, 0.7);
    pg(sf, [[tx - r * 1.5, g], [tx - r * 1.2, ty + 8], [tx - r * 0.4, ty + 1], [tx + r * 0.9, ty + 2], [tx + r * 1.7, ty + 12], [tx + r * 1.9, g]]); ctx.fillStyle = '#20234a'; ctx.fill(sf); glow(ctx, sf, '#8f9cf0', INDC, 1, 0.6);
    const bx = s.x + L * 0.95; pg(ba, [[bx - 46, g - 26], [bx + 52, g - 26], [bx + 38, g], [bx - 34, g]]); ctx.fillStyle = '#1c1f42'; ctx.fill(ba); glow(ctx, ba, '#8f9cf0', INDC, 1, 0.6); ctx.fillStyle = 'rgba(150,190,255,0.7)'; ctx.fillRect(bx - 42, g - 25, 90, 4);
    if (!s.big) { const sp = pl(P(), [[s.x + L + 44, g], [s.x + L + 44, s.y - 74], [s.x + L - 4, s.y - 62]]); glow(ctx, sp, '#a8c85a', RICEC, 2.4, 0.8); const dr = P(); seg(dr, s.x + L - 5, s.y - 58, s.x + L * cos(s.a) - 8, s.y + L * sin(s.a) - r); ctx.strokeStyle = 'rgba(170,205,255,0.8)'; ctx.lineWidth = 2.4; ctx.stroke(dr); }
    if (s.pour > 0 || s.st === 'pour') { const p = P(), mx = s.x + L * cos(s.a), my = s.y + L * sin(s.a); for (let k = 0; k < 7; k++) { p.moveTo(mx - 6 + k, my - r + k * 3); p.quadraticCurveTo(mx + 26 + k * 3, my, mx + 20 + k * 4 + 4 * sin(t * 20 + k), g - 26); } ctx.strokeStyle = `rgba(190,215,255,${0.8 * min(1, s.pour + 0.2)})`; ctx.lineWidth = 2.6; ctx.stroke(p); }
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a); const b = pg(P(), [[-L, -r * 0.8], [L - r, -r], [L + r * 0.6, r], [-L, r * 0.8]]), n = P(), top = P(); for (const q of [-0.55, 0.05, 0.62]) { seg(n, L * q, -r, L * q, r); seg(n, L * q + 5, -r, L * q + 5, r); } seg(top, -L, -r * 0.8, L - r, -r); ctx.fillStyle = '#24380f'; ctx.fill(b); if (s.st === 'fill') { ctx.fillStyle = 'rgba(150,190,255,0.5)'; const u = min(1, s.t / 2.4); ctx.fillRect(L - r - 0.9 * L * u, -r * 0.6, 0.9 * L * u, r * 1.4); } glow(ctx, b, RICE, RICEC, 1.3, 0.85); glow(ctx, n, '#c8f08a', RICEC, 1, 0.8); glow(ctx, top, '#e0ff9a', '#fff', 1.8, 1); ctx.restore();
  }
  // ---- the cormorant boats: a man in straw, his birds on their lines, a basket of fire
  W.boats.forEach((p, i) => {
    const C = p.chains[0].nodes, a = p.nodes[C[0]], b = p.nodes[C[3]], x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; if (!inV(v, x - 260, x + 330)) return; const [fx, fy] = W.basket[i];
    const h = pg(P(), [[x - 150, y - 26], [x - 92, y], [x + 92, y], [x + 148, y - 30], [x + 116, y + 26], [x - 116, y + 26]]), pole = P(), ln = P(), bird = P(), be = P(); ctx.fillStyle = '#20100e'; ctx.fill(h); glow(ctx, h, '#b8622e', VERC, 1, 0.65);
    pole.moveTo(x + 96, y); pole.quadraticCurveTo(x + 110, y - 120, fx, fy - 40); seg(pole, fx, fy - 40, fx, fy - 22); glow(ctx, pole, '#c8743a', VERC, 1.4, 0.8);
    const C2 = crowd(); soul(C2, x + 34, y, 1.02, 1, 0.3 * sin(t * 1.4 + i), '#e8b860', { hat: true }); soul(C2, x - 92, y - 6, 0.95, 1, 0.4 * sin(t * 1.1 + i), '#a8b8ff', { hat: true }); people(ctx, C2);
    for (let k = 0; k < 4; k++) { const X = x + 70 + k * 42 + 12 * sin(t * 0.7 + k * 1.9 + i), dv = ss((sin(t * 0.6 + k * 1.7 + i * 2) - 0.6) / 0.25), Y = 40 + 34 * dv; ln.moveTo(x + 52, y - 50); ln.quadraticCurveTo((x + X) / 2 + 30, y - 6, X, min(40, Y - 6)); if (dv < 0.7) { const q = [[X - 18, Y + 3], [X - 12, Y - 6], [X + 4, Y - 8], [X + 8, Y - 26], [X + 14, Y - 31], [X + 27, Y - 27], [X + 15, Y - 24], [X + 14, Y - 4], [X + 6, Y + 3]]; pg(bird, q); pg(be, q); } }
    ctx.strokeStyle = 'rgba(255,220,170,0.5)'; ctx.lineWidth = 1.1; ctx.stroke(ln); ctx.fillStyle = '#05060e'; ctx.fill(bird); glow(ctx, be, '#ff9a5a', '#fff', 0.8, 0.7);
    // the fire: and the heat going up from it, which you can see
    ctx.globalCompositeOperation = 'lighter'; lamp(ctx, fx, fy, 230 + 12 * sin(t * 11), 0.55); lamp(ctx, fx, fy, 90, 0.8, 1); const g = ctx.createLinearGradient(0, fy, 0, -620); g.addColorStop(0, 'rgba(255,150,70,0.2)'); g.addColorStop(1, 'rgba(255,150,70,0)'); ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(fx - 26, fy); ctx.lineTo(fx - 84, -620); ctx.lineTo(fx + 84, -620); ctx.lineTo(fx + 26, fy); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    const fl = P(), sp = P(); for (let k = -2; k <= 2; k++) { const H = 30 + 14 * sin(t * 13 + k * 2 + i) - 7 * abs(k); fl.moveTo(fx + k * 7 - 6, fy); fl.quadraticCurveTo(fx + k * 7 - 6, fy - H * 0.6, fx + k * 6 + 3 * sin(t * 9 + k), fy - H); fl.quadraticCurveTo(fx + k * 7 + 7, fy - H * 0.5, fx + k * 7 + 6, fy); } for (let k = 0; k < 22; k++) { const u = mod(t * (0.24 + 0.16 * hash(k)) + hash(k + 5), 1), X = fx + (hash(k + 9) - 0.5) * (30 + 120 * u) + 12 * sin(t * 2 + k + u * 6), Y = fy - 20 - 560 * u; sp.moveTo(X + 2.4, Y); sp.arc(X, Y, 2.4 * (1 - u * 0.6), 0, PI * 2); } ctx.fillStyle = '#ffb040'; ctx.fill(fl); ctx.fillStyle = '#ffd890'; ctx.fill(sp);
    const bk = P(); pl(bk, [[fx - 24, fy - 6], [fx - 14, fy + 18], [fx + 14, fy + 18], [fx + 24, fy - 6]]); for (const k of [-8, 0, 8]) seg(bk, fx + k * 1.4, fy - 2, fx + k, fy + 18); glow(ctx, bk, '#ff8a4a', '#fff', 1.4, 0.9); const dk = P(); seg(dk, x - 92, y, x + 92, y); glow(ctx, dk, GOLD, PAPER, 1.7, 1);
  });
  // ---- small lanterns let go on the water, for the dead; and the one that is yours
  if (inV(v, RIV.x0, RIV.x1)) { const bx = P(), fl = P(), D = RIV.x1 - RIV.x0 - 60; ctx.globalCompositeOperation = 'lighter'; const T = []; for (let i = 0; i < 13; i++) { const x = RIV.x0 + 30 + mod(t * 17 + i * D / 13 + 30 * hash(i), D), y = 38 + 2 * sin(t * 1.3 + i), e = min(1, (x - RIV.x0) / 60, (RIV.x1 - x) / 60); T.push([x, y]); bx.rect(x - 7, y - 21, 14, 18); fl.rect(x - 11, y - 3, 22, 4); lamp(ctx, x, y - 12, 52, 0.42 * e, i % 3 ? 0 : 1); } ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#ffcf8a'; ctx.fill(bx); ctx.fillStyle = '#5a2a1a'; ctx.fill(fl); }
  { const Q = W.raft; if (Q.gone < 0.5 && inV(v, Q.x - 200, Q.x + 200)) {
    const n = Q.pl.nodes[Q.pl.chains[0].nodes[1]], x = n.x, y = n.y, l = Q.lit, f = pg(P(), [[x - 50, y], [x + 50, y], [x + 42, y + 13], [x - 42, y + 13]]), b = P(), r = P(), d = P(); b.rect(x - 44, y - 58, 34, 54); for (let k = 1; k < 4; k++) seg(r, x - 44, y - 58 + k * 13.5, x - 10, y - 58 + k * 13.5); seg(r, x - 27, y - 58, x - 27, y - 4); if (l > 0.02) { ctx.globalCompositeOperation = 'lighter'; lamp(ctx, x - 27, y - 30, 170, 0.6 * l); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    ctx.fillStyle = l > 0.02 ? `rgba(255,${170 + 40 * l | 0},100,${0.4 + 0.55 * l})` : 'rgba(70,20,22,0.95)'; ctx.fill(b); ctx.strokeStyle = 'rgba(120,40,10,0.6)'; ctx.lineWidth = 1.2; ctx.stroke(r); glow(ctx, b, l > 0.4 ? '#ffd27a' : VER, PAPER, 1.1, 0.6 + 0.4 * l); ctx.fillStyle = '#2a1410'; ctx.fill(f); glow(ctx, f, '#c8743a', VERC, 0.9, 0.7); seg(d, x - 48, y, x + 48, y); glow(ctx, d, GOLD, PAPER, 1.8, 1); } }
  // ---- the umbrellas
  for (const U of W.umb) if (inV(v, U.x - 100, U.x + 100) && U.a > 0.02) {
    const { x, y } = U, [c, l] = UMB[U.i], r = 72 + 8 * U.dip, H = 36 - 14 * U.dip, d = P(), rb = P(), sh = P(), sc = P(); ctx.globalAlpha = 1; ctx.save(); if (U.a < 1) ctx.globalAlpha = U.a; seg(sh, x, y + 4, x, y + WALK.h - 80); ctx.strokeStyle = '#d8a060'; ctx.lineWidth = 3; ctx.stroke(sh);
    d.moveTo(x - r, y + H); d.quadraticCurveTo(x - r * 0.62, y - 2, x, y - 5); d.quadraticCurveTo(x + r * 0.62, y - 2, x + r, y + H); for (let k = 5; k >= 0; k--) { const a = x - r + 2 * r * k / 6, b2 = x - r + 2 * r * (k + 0.5) / 6; d.quadraticCurveTo(b2, y + H + 3, a, y + H); } ctx.fillStyle = c; ctx.fill(d); const spin = mod(t * 0.35 + U.i * 0.2, 1); for (let k = 0; k < 7; k++) { const q = cos(PI * (k + spin) / 7); rb.moveTo(x, y - 5); rb.quadraticCurveTo(x + r * 0.6 * q, y + 2, x + r * q, y + H); } ctx.strokeStyle = 'rgba(255,240,220,0.42)'; ctx.lineWidth = 1.3; ctx.stroke(rb); sc.moveTo(x - r * 0.72, y + 11); sc.quadraticCurveTo(x, y - 6, x + r * 0.72, y + 11); ctx.strokeStyle = 'rgba(255,244,226,0.85)'; ctx.lineWidth = 5; ctx.stroke(sc);
    if (U.a > 0.9) glow(ctx, d, l, '#ffffff', 1.4, 0.95); ctx.restore();
  }
  // ---- the great drum
  if (inV(v, DRUM.x - 120, DRUM.x + 120)) { const x = DRUM.x, b = -DRUM.h - 26, y = -DRUM.h - DRUM.top + 130 + 6 * max(0, 1 - W.drum.hit * 6), h = W.drum.hit, d = P(), s = P(), n = P(), m = P(); d.moveTo(x - 66, y); d.quadraticCurveTo(x - 92, (y + b) / 2, x - 62, b); d.lineTo(x + 62, b); d.quadraticCurveTo(x + 92, (y + b) / 2, x + 66, y); d.closePath(); s.ellipse(x, y, 66, 9, 0, 0, PI * 2); for (let k = -5; k <= 5; k++) { n.rect(x + k * 12.4 - 2, y + 11 - abs(k) * 0.6, 4, 4); n.rect(x + k * 11.8 - 2, b - 9, 4, 4); }
    for (let k = 0; k < 3; k++) { const a = k * 2 * PI / 3 + 0.5, X = x + 11 * cos(a), Y = (y + b) / 2 + 11 * sin(a); m.moveTo(X + 9, Y); m.arc(X, Y, 9, 0, PI * 1.3); } ctx.fillStyle = '#5a1512'; ctx.fill(d); glow(ctx, d, VER, VERC, 1.3, 0.8); ctx.fillStyle = '#ffd890'; ctx.fill(n); ctx.strokeStyle = '#ffd890'; ctx.lineWidth = 4; ctx.stroke(m); ctx.fillStyle = '#e8d8b8'; ctx.fill(s); glow(ctx, s, GOLD, '#fff', 1.8, 1);
    if (h < 0.5) { const r = P(); r.ellipse(x, y, 66 + 240 * h, 9 + 34 * h, 0, 0, PI * 2); ctx.globalAlpha = 1 - h * 2; ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; ctx.stroke(r); ctx.globalAlpha = 1; } }
  // ---- the carp
  if (inV(v, POLE.x - 60, POLE.x + 400)) {
    { const g = P(), x = POLE.x, y = -POLE.top - 4; for (let k = 0; k < 8; k++) { const a = t * 3 * (0.2 + W.wind) + k * PI / 4; seg(g, x, y, x + 26 * cos(a), y + 26 * sin(a)); g.moveTo(x + 26 * cos(a) + 3, y + 26 * sin(a)); g.arc(x + 26 * cos(a), y + 26 * sin(a), 3, 0, PI * 2); } glow(ctx, g, GOLD, PAPER, 1.1, 0.9); }
    W.carp.forEach((c, i) => { const n = c.pl.chains[0].nodes.map(k => c.pl.nodes[k]), N = n.length, tp = [], bt = []; n.forEach((p, k) => { const a = n[max(0, k - 1)], b = n[min(N - 1, k + 1)], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, w = (k === N - 1 ? 40 : 58 - 26 * k / (N - 2)) * (0.45 + 0.55 * W.wind); tp.push([p.x, p.y]); bt.push([p.x - dy / l * w, p.y + dx / l * w]); });
      const [cf, cl] = [['#141a3c', '#a8b8ff'], ['#8a1420', '#ff9a8a'], ['#123c6a', '#8ad8ff']][i], tx = (tp[N - 1][0] + bt[N - 1][0]) / 2 - 14, ty = (tp[N - 1][1] + bt[N - 1][1]) / 2, b = pg(P(), [...tp, [tx, ty], ...bt.slice().reverse()]), s = P(), top = pl(P(), tp), ey = P(); for (let k = 1; k < N - 1; k++) for (const u of [0.26, 0.6]) { const X = tp[k][0] + (bt[k][0] - tp[k][0]) * u, Y = tp[k][1] + (bt[k][1] - tp[k][1]) * u; s.moveTo(X + 12, Y - 12); s.quadraticCurveTo(X - 12, Y, X + 12, Y + 12); } const ex = tp[0][0] + 26, eY = (tp[0][1] + bt[0][1]) / 2 - 6; ey.arc(ex, eY, 10, 0, PI * 2);
      const ro = P(); seg(ro, POLE.x, -c.h, tp[0][0], tp[0][1]); seg(ro, POLE.x, -c.h, bt[0][0], bt[0][1]); ctx.strokeStyle = '#ffd890'; ctx.lineWidth = 1.4; ctx.stroke(ro); ctx.fillStyle = cf; ctx.fill(b); ctx.strokeStyle = cl; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.8; ctx.stroke(s); ctx.globalAlpha = 1; glow(ctx, b, cl, '#fff', 1.1, 0.7); glow(ctx, top, GOLD, PAPER, 1.8, W.wind > 0.5 ? 1 : 0.5); ctx.fillStyle = '#fff6e0'; ctx.fill(ey); ctx.fillStyle = '#0a0a14'; ctx.beginPath(); ctx.arc(ex + 1, eY, 5, 0, PI * 2); ctx.fill(); });
  }
}

// over the animal and the ground: the paddies' water, the moon in it; the river's lights
export function drawRoadFront(R, v, W, m) {
  if (v.x0 > -500) return;
  const { ctx } = R, t = R.t, S = W.sc || (W.sc = scene()); lay(ctx, S.F, v, t);
  const mx = R.bodyX !== undefined ? R.cam.x + (R.bodyX - R.canvas.width / 2) / R.z : -1e9;
  const wa = P(), ed = P(), gl = P(), br = P();
  for (const [a, b, h] of PADDY) { if (h === 480 || !inV(v, a, b)) continue; const x0 = max(v.x0, a + 34), x1 = min(v.x1, b); if (x1 < x0) continue; wa.rect(x0, -h - 5, x1 - x0, 17); seg(ed, x0, -h - 5, x1, -h - 5); for (let i = floor(x0 / 70); i * 70 < x1; i++) { const X = i * 70 + 26 * sin(t * 0.5 + i), w = 12 + 20 * hash(i); if (X > x0 && X + w < x1) seg(gl, X, -h + 1 + 6 * hash(i + 2), X + w, -h + 1 + 6 * hash(i + 2)); } for (let k = 0; k < 5; k++) { const w = 58 - k * 7 + 14 * sin(t * 1.7 + k * 1.4 + h), X = mx + 7 * sin(t * 1.1 + k * 2); if (X - w > x0 && X + w < x1) seg(br, X - w, -h - 3 + k * 3.2, X + w, -h - 3 + k * 3.2); } }
  ctx.fillStyle = 'rgba(62,92,190,0.5)'; ctx.fill(wa); ctx.strokeStyle = 'rgba(160,190,255,0.9)'; ctx.lineWidth = 1.8; ctx.stroke(ed); ctx.strokeStyle = 'rgba(214,226,255,0.6)'; ctx.lineWidth = 1.5; ctx.stroke(gl); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,236,190,0.7)'; ctx.lineWidth = 2.2; ctx.stroke(br); ctx.globalCompositeOperation = 'source-over';
  // where you wade, rings go out
  if (m && m.state === 'ground' && m.surf && m.surf.ch.kind === 'ground') { const q = PADDY.find(([a, b, h]) => h < 480 && m.pos.x > a + 34 && m.pos.x < b && abs(m.pos.y + h) < 50); if (q) { const r = P(), k = min(1, abs(m.gs || 0) / 120); for (let i = 0; i < 3; i++) { const u = mod(t * 1.3 + i / 3, 1); r.moveTo(m.pos.x + 14 + 44 * u, -q[2] - 3); r.ellipse(m.pos.x, -q[2] - 3, 14 + 44 * u, 2 + 5 * u, 0, 0, PI * 2); } ctx.strokeStyle = `rgba(220,232,255,${0.2 + 0.45 * k})`; ctx.lineWidth = 1.5; ctx.stroke(r); } }
  // the river gives back its fires
  if (inV(v, RIV.x0, RIV.x1) && v.y1 > RIV.y) { ctx.globalCompositeOperation = 'lighter'; const one = (x, w, a, c) => { if (x < RIV.x0 + 10 || x > RIV.x1 - 10) return; const p = P(); for (let k = 0; k < 8; k++) { const W2 = w * (1 - k * 0.08) * (0.7 + 0.3 * sin(t * 3 + k * 2 + x)); p.rect(x - W2 / 2 + 5 * sin(t * 1.6 + k * 1.7), RIV.y + 5 + k * 11, W2, 4); } ctx.fillStyle = `rgba(${c},${a})`; ctx.fill(p); }; for (const [x] of W.basket) one(x, 66, 0.4, '255,150,70'); one(W.raft.x - 27, 40, 0.35 * W.raft.lit, '255,196,110'); if (W.raft.gone > 0) ctx.globalAlpha = 1; const w = (BR.x1 - BR.x0) / BR.n; for (let k = 1; k < 4; k++) one(BR.x0 + (k + 0.5) * w, 26, 0.2, '255,196,110'); one(mx, 90, 0.22, '255,240,205'); ctx.globalCompositeOperation = 'source-over'; }
}
