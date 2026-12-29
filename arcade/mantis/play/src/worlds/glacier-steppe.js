/*
 * The steppe: the first act of THE GLACIER (glacier.js). In from the open country, before the
 * ice: warm lights, trees, animals; then up through the hill and down off it to the lake.
 * World x -8,400 to -380. Heights are over the lake's ice (H, up): everything is at -H.
 *
 *   1  the camp       -8,400 to -6,520. Huts of mammoth bone, fires, dogs. LOW through it, over
 *                     the pond, where the children slide: the first ice, with snow at both ends;
 *                     MIDDLE over the huts; HIGH off the hide six of them hold: land on it, and
 *                     they throw you
 *   2  the forest     -6,520 to -4,480. LOW between the trunks; MIDDLE and HIGH the boughs: each
 *                     is bent under its snow. Stood on, it lets its snow go, and springs up, and
 *                     so do you: bough to bough to the tops, and off them to the hill
 *   3  the cave       -4,480 to -2,880. LOW through the hill, by the painted hall: what is on the
 *                     wall runs while you do; HIGH over the hill, by its shoulder of rock
 *   4  the fall       -2,880 to -380. A river, frozen as it went over. HIGH the long slide down
 *                     its ice, to a lip; MIDDLE a reindeer's back, across the flat; LOW the
 *                     ledges by the fall, and the snow
 */
import { makeMover } from '../traps.js';
import { makeBug } from '../bugs.js';
import { glow, poly } from '../draw.js';
import { drawFigure } from '../figure.js';
import { strataUnder } from '../strata.js';
const { sin, cos, abs, max, min, floor, PI, hypot } = Math;
const hash = n => { const s = sin(n * 127.1 + 21.3) * 43758.5453; return s - floor(s); };
const ss = u => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
const mix = (a, b, u) => a + (b - a) * u, mod = (a, n) => ((a % n) + n) % n;
const seg = (p, ...q) => { p.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) p.lineTo(q[i], q[i + 1]); };
const ICE = '#3df5ff', ICEC = '#eaffff', SNOW = '#f4fbff', WARM = '#ffb35a', WARMC = '#fff1d6', BONE = '#ffeccb', HIDE = '#d08a52', OCH = '#e8743a', PINE = '#4fd0b0';

export const STEPPE0 = -8400;
const H = [[-9600, 80], [-8900, 104], [-8400, 84], [-7960, 104], [-7620, 92], [-7470, 78], [-7130, 78], [-7000, 96], [-6700, 130], [-6520, 190], [-6260, 270], [-5960, 292], [-5740, 372], [-5440, 392], [-5240, 476], [-4900, 500], [-4720, 572], [-4480, 598],
  [-4380, 588], [-4060, 552], [-3800, 612], [-3420, 632], [-3160, 716], [-2960, 742], [-2836, 742], [-2790, 640], [-2716, 634], [-2664, 520], [-2590, 512], [-2538, 396], [-2456, 386], [-2404, 270], [-2316, 258], [-2262, 150], [-2100, 118], [-1700, 82], [-1250, 66], [-900, 74], [-640, 40], [-380, 0], [200, 8], [380, 0]];
export const STEPPE = H.map(([x, h]) => [x, -h]);
const at = (P, x) => { if (x <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const [ax, ay] = P[i - 1], [bx, by] = P[i]; return ay + (by - ay) * (x - ax) / (bx - ax); } return P[P.length - 1][1]; };
const gh = x => at(H, x), gy = x => -at(H, x);
const POND = [-7462, -7140], HEAD = 26;
const HUTS = [[-8060, 270, 196], [-7740, 220, 160], [-6820, 300, 226]];                // centre, width, height
const HIDEB = { x: -7010, h: 62, half: 52 };
// the hill over the cave: its back, its underside
const HILL = { top: [[-4330, 872], [-4240, 960], [-4020, 1010], [-3700, 1086], [-3340, 1130], [-3060, 1112], [-2930, 1086]], low: [[-4330, 742], [-4160, 776], [-3900, 812], [-3640, 866], [-3300, 872], [-3060, 912], [-2930, 902]] };
const SLIDE = [[-2930, 1086], [-2800, 1072], [-2600, 980], [-2380, 842], [-2140, 690], [-1900, 560], [-1700, 474], [-1540, 428], [-1430, 420], [-1350, 446]];
// the trees: x, height, and the boughs on them: side, how far up
const TREES = [[-6180, 640], [-5880, 700], [-5570, 660], [-5270, 760], [-4960, 700], [-4660, 640]].map(([x, h], i) => ({ x, h, b: gh(x), boughs: [[i & 1 ? 1 : -1, 128], [i & 1 ? -1 : 1, 296], [i & 1 ? 1 : -1, 462], ...(i === 3 ? [[-1, 628]] : [])] }));
const BOUGH = 58, HERD = { n: 6, x0: -2230, x1: -560, v: 235, back: 92 };
const SHELF = [-3590, -3430, 758];

export function buildSteppe() {
  const polys = [], D = (pts, o) => { const p = Object.assign(pts.map(([x, h]) => [x, -h]), { cloud: true, paved: true, low: true, under: 14 }, o); polys.push(p); return p; };
  for (const [x, w, h] of HUTS) D(Array.from({ length: 9 }, (_, i) => { const u = i / 8 * 2 - 1; return [x + u * w / 2, gh(x) + 64 + (h - 64) * Math.sqrt(1 - u * u * 0.98)]; }));
  D([[-8330, 172], [-8322, 176], [-8190, 176], [-8182, 172]]);                                        // a rack, fish drying on it
  D(HILL.top, { low: false, under: 180 }); const slide = D(SLIDE, { low: false });
  for (const [a, b, h] of [[-4560, -4440, 716], [SHELF[0], SHELF[1], SHELF[2]], [-2800, -2610, 768]]) D([[a, h - 4], [a + 10, h], [b - 10, h], [b, h - 4]]);
  const boughs = []; TREES.forEach((T, k) => T.boughs.forEach(([s, up], j) => boughs.push({ T, k, j, s, x: T.x + s * (BOUGH + 6), h: T.b + up, st: 'laden', t: 9, on: 0, a: 0 })));

  return {
    polys, slide, boughs, hide: { t: 9, sag: 0, on: 0 }, deer: [], run: 0, paint: 0, fallen: [], fast: 0, now: 0,
    checkpoints: [[-8200, gy(-8200)], [-6480, gy(-6480)], [-4470, gy(-4470)], [-2900, gy(-2900)]].map(([x, y]) => ({ x, y })),
    hints: [
      { x: -7990, y: -470, title: 'THE STEPPE', line: 'the last warm place before the ice' },
      { x: -7010, y: -390, title: 'THE HIDE', line: 'they throw anyone who asks · stand on it to ask' },
      { x: -6330, y: -640, title: 'THE LADEN BOUGHS', line: 'stand on one: it lets its snow go, and you' },
      { x: -2980, y: -1330, title: 'THE FALL', line: 'it stopped one night, all of it · the long way down is quick' },
    ],
    secrets: [
      { id: 'nest', x: TREES[3].x, y: -(TREES[3].b + TREES[3].h + 18), r: 66, title: "THE OWL'S NEST", line: 'a bead of blue glass · nobody will make glass for six thousand years' },
      { id: 'hands', x: (SHELF[0] + SHELF[1]) / 2, y: -SHELF[2] - 34, r: 62, title: 'THE SMALL HANDS', line: 'twenty-one hands, in red · and one that is not a hand: two hooks' },
    ],
    hang(b) {
      const { add, calm } = b, Hd = HIDEB;
      this.hidePl = add(makeMover(Hd.half, () => ({ x: Hd.x, y: -(gh(Hd.x) + Hd.h) + this.hide.sag, a: 0 }), { r: 5, n: 3 })); this.hidePl.noDraw = true;
      for (const q of boughs) { q.pl = add(makeMover(BOUGH, () => ({ x: q.x, y: -q.h + q.a * 60, a: q.s * (0.16 + q.a * 0.5) }), { r: 5, n: 3 })); q.pl.noDraw = true; }
      for (let i = 0; i < HERD.n; i++) {
        const d = { i, x: HERD.x0, k: 0 }, L = HERD.x1 - HERD.x0; const place = t => { const u = mod(t * HERD.v / L + i / HERD.n * 1.0, 1); d.u = u; d.x = HERD.x0 + L * u; d.k = min(ss(u / 0.05), ss((1 - u) / 0.05)); d.ph = d.x / 26; d.y = (gy(d.x - 40) + gy(d.x + 40)) / 2; return d; };
        place(0); d.pl = add(makeMover(40, t => { place(t); return { x: d.x, y: d.k > 0.3 ? d.y - HERD.back + 3 * sin(d.ph * 2) : 6000, a: 0 }; }, { r: 6, n: 3 })); d.pl.noDraw = true; this.deer.push(d);
      }
      // the buntings: up off the hide to the first tree; over the tops, to the hill; over the lip of the slide
      for (const [x, h] of [[-6990, 420], [-6860, 540], [-6680, 640], [-6500, 716], [-6330, 760], [-6030, 960], [-5720, 1020], [-5420, 1090], [-5110, 1130], [-4810, 1130], [-4520, 1090], [-1220, 560], [-1040, 480], [-860, 380]]) calm('moth', x, -h);
      calm('gnat', -5730, gy(-5730) - 120); calm('gnat', -3700, gy(-3700) - 110);
    },
    confine(m, px, py) {
      const x = m.pos.x, P = HILL, a = P.top[0][0], b = P.top[P.top.length - 1][0]; if (x < a || x > b || m.state === 'dead') return;
      const lo = -at(P.low, x) + HEAD, hi = -at(P.top, x); if (m.pos.y >= lo || m.pos.y <= hi + 4) return;
      if (m.state === 'lunge') { m.state = 'air'; m.lungeBug = null; }
      if (px < a || px > b) { m.pos.x = px; m.vel.x = 0; if (m.state === 'ground') m.leaveSurface(); return; }
      if (py >= -at(P.low, px) + HEAD - 3) { m.pos.y = lo; if (m.vel.y < 0) m.vel.y = 0; } else { m.pos.y = hi - 20; m.vel.y = min(0, m.vel.y); }
    },
    frame(m) {
      const { x, y } = m.pos; if (x > -400) return null;
      if (x > -4400 && x < -2930 && y > -at(HILL.low, x)) return { zoom: 0.82 };
      if (x > -2960) return { zoom: 0.62, ax: x + 130, ay: y - (y > -300 ? 130 : 20), k: 0.6 };
      if (x > -6520) return { zoom: 0.64, ax: x + 70, ay: y - (y > gy(x) - 200 ? 110 : 0), k: 0.6 };
      return { zoom: 0.72, ax: x + 70, ay: y - 90, k: 0.5 };
    },
    update(dt, t, m, fx, inp) {
      this.now = t; if (m.pos.x > 300) return; const alive = m.state !== 'dead', on = () => alive && m.state === 'ground' && m.surf ? m.surf.ch : null, x = m.pos.x;
      const ch = on();
      // ---- the pond, and the slide
      if (ch && ch.poly) {
        const braking = !inp || inp.stick.x * m.gs <= 0.2 * abs(m.gs);
        if (ch.poly === slide) {
          ch.ice = x > -2870 ? 0.5 : false; ch.belt = x > -2870 ? 430 * ss((x + 2870) / 260) : 0; this.fast = min(1, this.fast + dt * 2);
          if (x > SLIDE[SLIDE.length - 1][0] - 34) { m.leaveSurface(); m.leftT = 0.2; m.vel.x = max(560, m.vel.x); m.vel.y = -600; if (fx) { fx.sfx('release', 700); fx.burst(x, m.pos.y + 16, 18, [ICE, '#ffffff'], 320); } }
          else if (fx && m.gs > 260 && Math.random() < dt * 26) fx.burst(x - 20, m.pos.y + 20, 2, [ICE, '#ffffff'], 130);
        } else if (ch.poly[0][0] === STEPPE[0][0]) ch.ice = x > POND[0] && x < POND[1] ? (braking ? 0.05 : 0.14) : false;
      } else this.fast = max(0, this.fast - dt);
      // ---- the hide: it takes you, they lift, and up you go
      const Q = this.hide, onH = ch && ch.plant === this.hidePl; Q.t += dt; Q.on = onH ? Q.on + dt : 0;
      Q.sag = onH ? 26 * ss(Q.on / 0.16) - 34 * ss((Q.on - 0.2) / 0.1) : Q.t < 0.7 ? -14 * sin(Q.t * 16) * (1 - Q.t / 0.7) : 0;
      if (onH && Q.on > 0.28) { m.leaveSurface(); m.leftT = 0.25; m.vel.y = -1240; m.vel.x = max(-60, min(150, m.vel.x * 0.4 + 60)); m.glideT = 1; Q.t = 0; Q.on = 0; if (fx) { fx.sfx('rebound', 640); fx.sfx('whistle'); fx.burst(x, m.pos.y + 20, 14, [WARM, '#ffffff'], 260); } }
      // ---- the boughs
      for (const q of boughs) {
        const here = ch && ch.plant === q.pl; q.t += dt;
        if (q.st === 'laden') { q.on = here ? q.on + dt : 0; q.a = 0.5 + 0.5 * ss(q.on / 0.3); if (q.on > 0.3) { q.st = 'sprung'; q.t = 0; m.leaveSurface(); m.leftT = 0.25; m.vel.y = -1000; m.vel.x = max(-140, min(190, m.vel.x)); if (fx) { fx.sfx('puff'); fx.sfx('rebound', 480 + 90 * q.j); fx.burst(q.x, -q.h + 10, 26, [SNOW, '#cfeeff', '#ffffff'], 240); } } }
        else { q.a = -0.55 * Math.exp(-q.t * 2.2) * cos(q.t * 13); if (q.t > 6 && abs(x - q.x) > 260) { q.st = 'laden'; q.on = 0; } }
        q.snow = q.st === 'laden' ? ss((q.t - 6) / 1.2) : 0; if (q.st === 'laden' && q.t < 6) q.snow = 1;
      }
      // ---- the reindeer: at the flat's end they go up into the dark, and you do not
      for (const d of this.deer) if (ch && ch.plant === d.pl && d.u > 0.93) { m.leaveSurface(); m.leftT = 0.3; m.vel.x = 260; m.vel.y = -480; if (fx) fx.sfx('release', 420); break; }
      // ---- the wall: what is on it goes while you go; and the painter gets on
      if (x > -4400 && x < -2900) this.run += abs(m.vel.x || m.gs || 0) * dt * (alive ? 1 : 0); if (abs(x + 3060) < 330 && m.pos.y > -900) this.paint = min(1, this.paint + dt / 5);
    },
  };
}
export const STEPPE_SECTIONS = [['the camp', -8200, -6480, [-8190, gy(-8190) - 40]], ['the forest', -6480, -4470, [-6470, gy(-6470) - 40]], ['the painted hall', -4470, -2900, [-4460, gy(-4460) - 40]], ['the fall', -2900, 80, [-2890, gy(-2890) - 40]]];

/* ================================================================ drawn */
const inV = (v, a, b) => b > v.x0 && a < v.x1;
const lamp = (ctx, x, y, r, c, a) => { if (a < 0.005) return; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
const light = (ctx, f) => { ctx.globalCompositeOperation = 'lighter'; f(); ctx.globalCompositeOperation = 'source-over'; };

function fire(ctx, x, y, s, t, big = 260) {
  const k = 0.85 + 0.1 * sin(t * 9 + x) + 0.05 * sin(t * 23 + x); light(ctx, () => { lamp(ctx, x, y - 20 * s, big * s, '255,140,50', 0.42 * k); lamp(ctx, x, y - 14 * s, big * 0.4 * s, '255,190,90', 0.5 * k); });
  const lg = new Path2D(); seg(lg, x - 24 * s, y - 2, x + 18 * s, y - 13 * s); seg(lg, x + 24 * s, y - 2, x - 18 * s, y - 13 * s); ctx.strokeStyle = '#4a2410'; ctx.lineWidth = 7 * s; ctx.stroke(lg); ctx.strokeStyle = 'rgba(255,160,80,0.8)'; ctx.lineWidth = 1.3; ctx.stroke(lg);
  for (const [w, h, c] of [[19, 60, 'rgba(255,96,30,0.85)'], [12, 44, 'rgba(255,170,60,0.95)'], [6, 25, '#fff3c8']]) { const f = new Path2D(), a = 5 * sin(t * 7 + x + w), H2 = h * s * (0.86 + 0.14 * sin(t * 11 + w)); f.moveTo(x - w * s, y - 5 * s); f.bezierCurveTo(x - w * 1.3 * s, y - H2 * 0.5, x - w * 0.2 * s + a, y - H2 * 0.55, x + a * 1.4, y - H2); f.bezierCurveTo(x + w * 0.5 * s + a, y - H2 * 0.6, x + w * 1.4 * s, y - H2 * 0.45, x + w * s, y - 5 * s); f.closePath(); ctx.fillStyle = c; ctx.fill(f); }
  ctx.fillStyle = '#ffd27a'; for (let i = 0; i < 6; i++) { const u = mod(t * (0.5 + 0.3 * hash(i + x)) + hash(i * 3 + x), 1); ctx.globalAlpha = 1 - u; ctx.fillRect(x + 22 * sin(u * 6 + i * 2) * s, y - (30 + 150 * u) * s, 2.2, 2.2); } ctx.globalAlpha = 1;
}
// one of the people: furs, a hood; arm 0..1 how high the hands are; sit; spear
function person(p, x, y, s, f, ph, o = {}) {
  const X = a => x + a * s * f, Y = b => y - b * s, w = o.sit ? 0 : 7 * sin(ph), d = o.sit ? 20 : 0, a = o.arm ?? 0.2;
  if (o.sit) { p.moveTo(X(-10), Y(0)); p.lineTo(X(-10), Y(14)); p.lineTo(X(22), Y(16)); p.lineTo(X(24), Y(0)); p.closePath(); } else { p.moveTo(X(-7), Y(26)); p.lineTo(X(-7 - w), Y(0)); p.lineTo(X(1 - w), Y(0)); p.lineTo(X(1), Y(20)); p.lineTo(X(2 + w), Y(0)); p.lineTo(X(10 + w), Y(0)); p.lineTo(X(8), Y(26)); p.closePath(); }
  p.moveTo(X(-13), Y(20 - d * 0.7)); p.lineTo(X(-10), Y(58 - d)); p.quadraticCurveTo(X(0), Y(68 - d), X(9), Y(58 - d)); p.lineTo(X(13), Y(20 - d * 0.7)); p.lineTo(X(7), Y(24 - d * 0.7)); p.lineTo(X(0), Y(18 - d * 0.7)); p.lineTo(X(-7), Y(24 - d * 0.7)); p.closePath();
  p.moveTo(X(9.5), Y(71 - d)); p.arc(X(1), Y(71 - d), 8.5 * s, 0, PI * 2); p.moveTo(X(6), Y(57 - d)); p.lineTo(X(24), Y(42 - d + 34 * a)); p.lineTo(X(25), Y(47 - d + 36 * a)); p.lineTo(X(4), Y(62 - d)); p.closePath();
  if (o.spear) { p.moveTo(X(22), Y(-1)); p.lineTo(X(25), Y(100)); p.lineTo(X(27), Y(116)); p.lineTo(X(29), Y(100)); p.lineTo(X(25), Y(-1)); p.closePath(); }
}
const folk = (ctx, p, edge = WARM, fill = '#2c1c22') => { ctx.fillStyle = fill; ctx.fill(p); glow(ctx, p, edge, WARMC, 1, 0.75); };
/* A beast, side on, feet at (x, y), as one outline: the kinds differ in a few numbers. ph: its
   stride. Drawn as itself out on the snow, and as paint on the cave's wall. */
function beast(p, x, y, s, f, ph, kind) {
  const X = a => x + a * s * f, Y = b => y - b * s, K = { deer: [58, 30, 34, 78], horse: [58, 34, 36, 74], bull: [56, 46, 44, 66], rhino: [44, 52, 48, 50], dog: [30, 20, 28, 40] }[kind], [leg, th, ln] = K, t = leg + th;
  for (const [a, q] of [[-ln + 4, 0], [-ln + 13, PI], [ln - 14, PI * 0.9], [ln - 4, -0.2]]) { const w = 15 * sin(ph + q), k = max(0, cos(ph + q)) * 8, W = kind === 'rhino' ? 8 : kind === 'bull' ? 6 : 4; p.moveTo(X(a - W), Y(leg + 8)); p.lineTo(X(a - W * 0.6 + w * 0.4), Y(leg * 0.5 + k * 0.4)); p.lineTo(X(a - W * 0.5 + w), Y(k)); p.lineTo(X(a + W * 0.7 + w), Y(k)); p.lineTo(X(a + W * 0.7 + w * 0.4), Y(leg * 0.5 + k * 0.4)); p.lineTo(X(a + W), Y(leg + 8)); p.closePath(); }
  const b = 1.6 * sin(ph * 2); p.moveTo(X(-ln - 5), Y(t - 6 + b)); p.quadraticCurveTo(X(-ln * 0.4), Y(t + 3 + b), X(ln * 0.45), Y(t + (kind === 'bull' ? 13 : kind === 'rhino' ? 10 : 2) + b));
  if (kind === 'deer') { p.lineTo(X(ln + 10), Y(t + 24 + b)); p.lineTo(X(ln + 16), Y(t + 34 + b)); p.lineTo(X(ln + 34), Y(t + 25 + b)); p.lineTo(X(ln + 32), Y(t + 19 + b)); p.lineTo(X(ln + 18), Y(t + 18 + b)); p.lineTo(X(ln + 8), Y(t - 16 + b)); }
  else if (kind === 'horse') { p.lineTo(X(ln + 14), Y(t + 28 + b)); p.lineTo(X(ln + 18), Y(t + 34 + b)); p.lineTo(X(ln + 38), Y(t + 14 + b)); p.lineTo(X(ln + 32), Y(t + 7 + b)); p.lineTo(X(ln + 18), Y(t + 12 + b)); p.lineTo(X(ln + 7), Y(t - 18 + b)); }
  else if (kind === 'dog') { p.lineTo(X(ln + 5), Y(t + 12 + b)); p.lineTo(X(ln + 8), Y(t + 21 + b)); p.lineTo(X(ln + 12), Y(t + 13 + b)); p.lineTo(X(ln + 24), Y(t + 7 + b)); p.lineTo(X(ln + 12), Y(t + 2 + b)); p.lineTo(X(ln + 3), Y(t - 12 + b)); }
  else { p.lineTo(X(ln + 6), Y(t + 2 + b)); p.lineTo(X(ln + 30), Y(t - 12 + b)); p.lineTo(X(ln + 36), Y(t - 30 + b)); p.lineTo(X(ln + 24), Y(t - 34 + b)); p.lineTo(X(ln + 6), Y(t - 30 + b)); }
  p.quadraticCurveTo(X(ln * 0.4), Y(leg - (kind === 'bull' || kind === 'rhino' ? 6 : 0) + b), X(-ln * 0.3), Y(leg + 4 + b)); p.quadraticCurveTo(X(-ln - 8), Y(leg + 2 + b), X(-ln - 5), Y(t - 6 + b)); p.closePath();
  const h = new Path2D(), q = t + b;
  if (kind === 'deer') for (const o of [0, 5]) { h.moveTo(X(ln + 14 + o), Y(q + 33)); h.bezierCurveTo(X(ln - 14 + o), Y(q + 50), X(ln - 12 + o), Y(q + 76), X(ln + 14 + o), Y(q + 82)); h.moveTo(X(ln - 3 + o), Y(q + 54)); h.lineTo(X(ln - 14 + o), Y(q + 62)); h.moveTo(X(ln - 4 + o), Y(q + 68)); h.lineTo(X(ln - 13 + o), Y(q + 78)); h.moveTo(X(ln + 12 + o), Y(q + 35)); h.quadraticCurveTo(X(ln + 22 + o), Y(q + 44), X(ln + 30 + o), Y(q + 42)); }
  if (kind === 'bull') { h.moveTo(X(ln + 22), Y(q - 8)); h.quadraticCurveTo(X(ln + 34), Y(q + 18), X(ln + 52), Y(q + 12)); h.moveTo(X(ln + 18), Y(q - 5)); h.quadraticCurveTo(X(ln + 26), Y(q + 26), X(ln + 44), Y(q + 26)); }
  if (kind === 'rhino') { h.moveTo(X(ln + 32), Y(q - 16)); h.quadraticCurveTo(X(ln + 44), Y(q - 2), X(ln + 46), Y(q + 28)); h.moveTo(X(ln + 25), Y(q - 9)); h.lineTo(X(ln + 31), Y(q + 8)); }
  if (kind === 'horse') for (let i = 0; i < 6; i++) { h.moveTo(X(ln - 6 + i * 4), Y(q + 4 + i * 5)); h.lineTo(X(ln - 13 + i * 4), Y(q + 8 + i * 5)); }
  if (kind === 'dog') { h.moveTo(X(-ln - 4), Y(q - 6)); h.quadraticCurveTo(X(-ln - 22), Y(q + 2), X(-ln - 16), Y(q + 18 + 4 * sin(ph * 3))); }
  return h;
}
// a hut: a ring of tusks and jaws, hides over it, and the light of who is in it
// (what does not move of it is painted once, at twice its size: its bones are a third of the camp's frame)
const HUTC = [];
function hutArt(x, w, h, i) {
  const c = document.createElement('canvas'), ctx = c.getContext('2d'), b = -gh(x), X0 = x - w / 2 - 60, Y0 = b - h - 40; c.width = (w + 120) * 2; c.height = (h + 70) * 2; ctx.scale(2, 2); ctx.translate(-X0, -Y0); ctx.lineCap = ctx.lineJoin = 'round';
  const W = w / 2, d = new Path2D(), rib = new Path2D(), jaw = new Path2D(), seam = new Path2D(), top = u => -(gh(x) + 64 + (h - 64) * Math.sqrt(1 - u * u * 0.98)); d.moveTo(x - W, b + 6); d.lineTo(x - W, top(-1)); for (let k = 1; k <= 14; k++) { const u = k / 7 - 1; d.lineTo(x + u * W, top(u) + 3); } d.lineTo(x + W, b + 6); d.closePath();
  const g = ctx.createRadialGradient(x, b - 30, 10, x, b - 40, W * 1.3); g.addColorStop(0, '#a8562a'); g.addColorStop(0.55, '#5c2f2c'); g.addColorStop(1, '#241c34'); ctx.fillStyle = g; ctx.fill(d);
  for (let k = -3; k <= 3; k++) { const u = k / 3.6; seam.moveTo(x + u * W, b); seam.quadraticCurveTo(x + u * W * 1.02, (b + top(u)) / 2 - 20, x + u * W * 0.55, top(u * 0.55) + 6); } for (const q of [0.35, 0.68]) { seam.moveTo(x - W * (1 - q * 0.12), mix(b, top(0), q)); seam.quadraticCurveTo(x, mix(b, top(0), q) - 16, x + W * (1 - q * 0.12), mix(b, top(0), q)); } ctx.strokeStyle = 'rgba(30,14,20,0.55)'; ctx.lineWidth = 2; ctx.stroke(seam);
  // tusks, crossed over the door and leaned all round; jaws stacked at the foot
  for (let k = -4; k <= 4; k++) { if (abs(k) < 1) continue; const u = k / 4; rib.moveTo(x + u * W * 1.04, b + 4); rib.quadraticCurveTo(x + u * W * 1.14, mix(b, top(u * 0.8), 0.7), x + u * W * 0.7, top(u * 0.7) - 6); } for (const s of [-1, 1]) { rib.moveTo(x + s * 38, b + 2); rib.bezierCurveTo(x + s * 58, b - 60, x + s * 30, b - 112, x - s * 12, b - 118); } glow(ctx, rib, BONE, '#fff', 3.6, 0.72);
  for (let k = 0; k < 9; k++) { const X = x - W + 8 + k * (w - 16) / 8; if (abs(X - x) < 36) continue; jaw.moveTo(X - 13, b + 2); jaw.quadraticCurveTo(X, b - 26, X + 13, b + 2); jaw.moveTo(X - 7, b + 2); jaw.quadraticCurveTo(X, b - 13, X + 7, b + 2); } glow(ctx, jaw, BONE, '#fff', 1.8, 0.65);
  // snow on its back
  const sn = new Path2D(); for (let k = 0; k <= 10; k++) { const u = (k / 10 - 0.5) * 1.5; k ? sn.lineTo(x + u * W, top(u) + 1) : sn.moveTo(x + u * W, top(u) + 1); } for (let k = 10; k >= 0; k--) { const u = (k / 10 - 0.5) * 1.5; sn.lineTo(x + u * W, top(u) + 10 + 9 * hash(k + i * 7)); } sn.closePath(); ctx.fillStyle = 'rgba(226,242,255,0.9)'; ctx.fill(sn);
  return { c, X0, Y0, w: w + 120, h: h + 70 };
}
function hut(ctx, x, w, h, t, i) {
  const b = -gh(x), dr = new Path2D(), A = HUTC[i] || (HUTC[i] = hutArt(x, w, h, i)); ctx.drawImage(A.c, A.X0, A.Y0, A.w, A.h);
  dr.moveTo(x - 27, b + 2); dr.quadraticCurveTo(x - 29, b - 62, x, b - 80); dr.quadraticCurveTo(x + 29, b - 62, x + 27, b + 2); dr.closePath(); const f = 0.8 + 0.1 * sin(t * 6 + i) + 0.06 * sin(t * 17 + i); light(ctx, () => lamp(ctx, x, b - 34, 130, '255,150,60', 0.5 * f)); ctx.fillStyle = `rgba(255,186,96,${f})`; ctx.fill(dr); const who = new Path2D(); person(who, x - 6, b, 0.62, i & 1 ? 1 : -1, 0, { sit: true, arm: 0.5 + 0.3 * sin(t + i) }); ctx.fillStyle = 'rgba(70,24,16,0.9)'; ctx.save(); ctx.clip(dr); ctx.fill(who); ctx.restore(); glow(ctx, dr, WARM, WARMC, 1.3, 0.8);
  ctx.fillStyle = 'rgba(200,215,240,0.06)'; for (let k = 0; k < 6; k++) { const u = mod(t * 0.1 + k / 6 + i * 0.3, 1); ctx.beginPath(); ctx.arc(x + 14 * sin(u * 5 + i) + 60 * u, b - h - 10 - 190 * u, 10 + 34 * u, 0, PI * 2); ctx.fill(); }
}
// a spruce: tiers of dark needle, snow along each
function spruce(f, sn, x, b, h, w, seed) {
  const n = 5; f.rect(x - w * 0.045, b - h * 0.2, w * 0.09, h * 0.22);
  for (let k = 0; k < n; k++) { const u = k / n, y0 = b - h * (0.12 + 0.76 * u), W = w * 0.5 * (1 - u * 0.88) * (0.86 + 0.28 * hash(seed + k)), y1 = y0 - h * 0.27; f.moveTo(x, y1); f.quadraticCurveTo(x + W * 0.35, y0 - h * 0.06, x + W, y0 + h * 0.025); f.lineTo(x + W * 0.55, y0 - h * 0.002); f.lineTo(x + W * 0.25, y0 + h * 0.022); f.lineTo(x - W * 0.2, y0); f.lineTo(x - W * 0.55, y0 + h * 0.02); f.lineTo(x - W, y0 + h * 0.022); f.quadraticCurveTo(x - W * 0.35, y0 - h * 0.06, x, y1); f.closePath(); for (const s of [-1, 1]) { sn.moveTo(x + s * W * 0.14, y0 - h * 0.115); sn.quadraticCurveTo(x + s * W * 0.42, y0 - h * 0.05, x + s * W, y0 + h * 0.02); sn.quadraticCurveTo(x + s * W * 0.5, y0 - h * 0.022, x + s * W * 0.14, y0 - h * 0.075); sn.closePath(); } }
}
let WOOD = null;
function wood() {
  if (WOOD) return WOOD; WOOD = [];
  for (const [L, n, fill, snow] of [[0, 34, '#0b2440', 'rgba(140,190,230,0.30)'], [1, 23, '#0d3040', 'rgba(190,226,250,0.55)']]) for (let i = 0; i < n; i++) { const x = -6620 + (i + 0.6 * hash(i + L * 50)) * 2160 / n, h = (L ? 250 : 330) + 170 * hash(i * 3 + L), q = WOOD.find(w => w.L === L && w.x1 > x && w.x0 < x && w.n < 6) || (WOOD.push({ L, n: 0, x0: x - 90, x1: x + 330, f: new Path2D(), s: new Path2D(), fill, snow }), WOOD[WOOD.length - 1]); if (abs(x) < 4460) continue; spruce(q.f, q.s, x, gy(x) + (L ? 5 : -14), h, h * 0.56, i + L * 40); q.n++; q.x0 = min(q.x0, x - h * 0.3); q.x1 = max(q.x1, x + h * 0.3); }
  WOOD.sort((a, b) => a.L - b.L); return WOOD;
}
function tree(ctx, T, C, t, v) {
  const { x, h, b } = T, y = -b, tr = new Path2D(), bk = new Path2D(), nd = new Path2D(), sn = new Path2D(); tr.moveTo(x - 17, y + 6); tr.quadraticCurveTo(x - 9, y - h * 0.4, x - 3, y - h); tr.lineTo(x + 3, y - h); tr.quadraticCurveTo(x + 10, y - h * 0.4, x + 19, y + 6); tr.closePath(); const g = ctx.createLinearGradient(x - 16, 0, x + 16, 0); g.addColorStop(0, '#2a1a28'); g.addColorStop(1, '#6a4238'); ctx.fillStyle = g; ctx.fill(tr); for (let i = 0; i < 14; i++) seg(bk, x - 8 + 14 * hash(i + x), y - i * h / 15, x - 6 + 14 * hash(i + x), y - i * h / 15 - 22); ctx.strokeStyle = 'rgba(255,200,160,0.2)'; ctx.lineWidth = 1.2; ctx.stroke(bk); ctx.strokeStyle = 'rgba(230,170,130,0.6)'; ctx.stroke(tr);
  for (let k = 0; k < 7; k++) { const u = k / 6, Y0 = y - h * (0.3 + 0.62 * u), W = 128 * (1 - u * 0.72) * (0.85 + 0.3 * hash(k + x)), sw = 3 * sin(t * 0.9 + k + x); for (const s of [-1, 1]) { nd.moveTo(x, Y0 - 40); nd.quadraticCurveTo(x + s * W * 0.5, Y0 - 24, x + s * W + sw, Y0 + 14); for (let j = 5; j >= 0; j--) nd.lineTo(x + s * W * j / 6 + sw * j / 6, Y0 - 12 + 22 * j / 6 + (j & 1 ? 15 : 2)); nd.closePath(); sn.moveTo(x + s * 8, Y0 - 36); sn.quadraticCurveTo(x + s * W * 0.5, Y0 - 25, x + s * W + sw, Y0 + 13); sn.quadraticCurveTo(x + s * W * 0.5, Y0 - 8, x + s * 8, Y0 - 22); sn.closePath(); } }
  ctx.fillStyle = 'rgba(14,66,70,0.94)'; ctx.fill(nd); ctx.strokeStyle = 'rgba(110,225,195,0.55)'; ctx.lineWidth = 1.2; ctx.stroke(nd); ctx.fillStyle = 'rgba(220,240,255,0.82)'; ctx.fill(sn);
}
function boughArt(ctx, q, t) {
  const s = q.s, cx = q.x, cy = -q.h + q.a * 60, a = s * (0.16 + q.a * 0.5); ctx.save(); ctx.translate(cx, cy); ctx.rotate(a); const n = new Path2D(), w = new Path2D(), l = new Path2D(); w.moveTo(-s * (BOUGH + 6), 6); w.quadraticCurveTo(0, 3, s * BOUGH, 0); for (let i = -5; i <= 5; i++) { const X = i * BOUGH / 5; n.moveTo(X, 2); n.lineTo(X - s * 7, 20 + 7 * hash(i + q.k)); n.lineTo(X + s * 7, 3); } ctx.fillStyle = '#12605c'; ctx.fill(n); glow(ctx, n, PINE, '#fff', 0.9, 0.7); glow(ctx, w, '#d8a080', '#fff', 3.4, 0.7); seg(l, -BOUGH, 0, BOUGH, 0);
  if (q.snow > 0.02) { const k = q.snow, sn = new Path2D(); sn.moveTo(-BOUGH - 3, 4); sn.quadraticCurveTo(-BOUGH - 4, -14 * k, -BOUGH * 0.55, -17 * k); sn.quadraticCurveTo(-BOUGH * 0.1, -28 * k, BOUGH * 0.4, -19 * k); sn.quadraticCurveTo(BOUGH + 6, -16 * k, BOUGH + 3, 4); sn.closePath(); ctx.fillStyle = '#e8f5ff'; ctx.fill(sn); glow(ctx, sn, '#bfe6ff', '#fff', 1.4, 0.9); const sh = new Path2D(); sh.moveTo(-BOUGH, 3); sh.quadraticCurveTo(0, -6 * k, BOUGH, 3); sh.closePath(); ctx.fillStyle = 'rgba(110,160,220,0.5)'; ctx.fill(sh); } else glow(ctx, l, '#ffffff', '#fff', 2.2, 0.95);
  ctx.restore();
  if (q.st === 'sprung' && q.t < 1.1) { const f = new Path2D(); for (let i = 0; i < 16; i++) { const X = cx + (hash(i) - 0.5) * BOUGH * 2.2, Y = -q.h + 30 + 900 * q.t * q.t * (0.6 + 0.6 * hash(i + 3)), r = (3 + 8 * hash(i + 7)) * (1 - q.t * 0.6); f.moveTo(X + r, Y); f.arc(X, Y, r, 0, PI * 2); } ctx.fillStyle = `rgba(236,247,255,${1 - q.t / 1.1})`; ctx.fill(f); }
}

export function drawSteppeBack(R, v, C) {
  if (v.x0 > -200) return; const { ctx } = R, t = R.t;
  // ---- the camp
  if (inV(v, -8700, -6400)) {
    light(ctx, () => { lamp(ctx, -7900, gy(-7900) - 60, 420, '255,130,60', 0.2); lamp(ctx, -6900, gy(-6900) - 60, 380, '255,130,60', 0.18); });
    // a line of hides on poles; the fish rack; a sledge and its load; the wood
    if (inV(v, -8380, -8130)) { const p = new Path2D(), f = new Path2D(), q = -176; for (const x of [-8316, -8196]) { seg(p, x - 14, gy(x) + 2, x + 6, q - 16); seg(p, x + 18, gy(x) + 2, x - 4, q - 16); } seg(p, -8322, q, -8190, q); seg(p, -8322, q + 36, -8190, q + 36); for (let i = 0; i < 9; i++) for (const y of [q, q + 36]) { const x = -8312 + i * 14.5, s = 1.4 * sin(t * 1.4 + i); f.moveTo(x, y + 2); f.quadraticCurveTo(x + 6 + s, y + 14, x + s, y + 25); f.lineTo(x + 5 + s, y + 31); f.lineTo(x - 5 + s, y + 31); f.lineTo(x + s, y + 25); f.quadraticCurveTo(x - 6 + s, y + 14, x, y + 2); } glow(ctx, p, '#d8a070', '#fff', 2.4, 0.6); ctx.fillStyle = '#c87850'; ctx.fill(f); glow(ctx, f, '#ffb890', '#fff', 0.8, 0.6); }
    for (const [i, [x, w, h]] of HUTS.entries()) if (inV(v, x - w, x + w)) hut(ctx, x, w, h, t, i);
    if (inV(v, -7640, -7480)) { const x = -7560, y = gy(-7560), s = new Path2D(), l = new Path2D(); s.moveTo(x - 66, y - 2); s.lineTo(x + 52, y - 2); s.quadraticCurveTo(x + 76, y - 6, x + 72, y - 30); seg(s, x - 60, y - 22, x + 62, y - 22); for (const d of [-44, 0, 40]) seg(s, x + d, y - 2, x + d, y - 22); l.moveTo(x - 54, y - 22); l.quadraticCurveTo(x - 50, y - 60, x - 8, y - 58); l.quadraticCurveTo(x + 44, y - 58, x + 46, y - 22); l.closePath(); ctx.fillStyle = '#7a4430'; ctx.fill(l); glow(ctx, l, HIDE, '#fff', 1.1, 0.7); glow(ctx, s, BONE, '#fff', 2.2, 0.8); }
    fire(ctx, -7900, gy(-7900) + 2, 1, t); fire(ctx, -6660, gy(-6660) + 2, 0.85, t);
    const p = new Path2D(); for (const [x, f, o] of [[-7948, 1, { sit: true, arm: 0.3 + 0.2 * sin(t * 1.4) }], [-7852, -1, { sit: true, arm: 0.6 }], [-7990, 1, { arm: 0.4 + 0.5 * max(0, sin(t * 0.8)) }], [-8252, 1, { arm: 0.8 + 0.1 * sin(t * 2) }], [-6706, 1, { sit: true, arm: 0.3 }], [-6618, -1, { sit: true, arm: 0.4 + 0.2 * sin(t * 1.1) }], [-6560, 1, { spear: 1, arm: 0.1 }]]) person(p, x, gy(x) + 1, x === -6560 ? 1.05 : 0.95, f, 0, o); { const q = mod(t * 30, 900), x = -8380 + q; if (x < -7600) person(p, x, gy(x) + 1, 0.95, 1, t * 4, { spear: 1 }); }
    // the children, on the pond: a run at it, and then all the way over
    for (let i = 0; i < 3; i++) { const u = mod(t * 0.22 + i / 3, 1), f = i & 1 ? -1 : 1, x = mix(f > 0 ? POND[0] - 30 : POND[1] + 30, f > 0 ? POND[1] + 20 : POND[0] - 20, u); person(p, x, gy(x) + 1, 0.62, f, u < 0.12 ? t * 14 : 0.9, { arm: 0.9 + 0.2 * sin(t * 8 + i) }); } folk(ctx, p);
    const d = new Path2D(); for (const [x, f, w] of [[-7800, -1, 0], [-7690, 1, 0], [-6590, -1, 0]]) { const h = beast(d, x, gy(x) + 1, 0.72, f, w + 0.4 * sin(t * 2 + x), 'dog'); d.addPath(h); } { const u = mod(t * 0.13, 2), f = u < 1 ? 1 : -1, x = mix(-7500, -6900, f > 0 ? u : 2 - u); beast(d, x, gy(x) + 1, 0.72, f, t * 15, 'dog'); } ctx.fillStyle = '#5a6a90'; ctx.fill(d); glow(ctx, d, '#cfe0ff', '#fff', 0.9, 0.7);
    // the hide, and the six who hold it
    if (inV(v, -7140, -6880)) { const Q = C.hide, X = HIDEB.x, y = gy(X), y0 = y - HIDEB.h, w = new Path2D(), lift = Q.on > 0.18 || Q.t < 0.35 ? 1 : 0; for (const [dx, f] of [[-92, 1], [-74, 1], [74, -1], [92, -1]]) person(w, X + dx, gy(X + dx) + 1, dx % 4 ? 0.98 : 0.92, f, 0, { arm: 0.42 + 0.7 * lift }); folk(ctx, w, WARM, '#3c2230'); const h = new Path2D(), e = new Path2D(), s = Q.sag; h.moveTo(X - 62, y0 - 2 - 8 * lift); h.quadraticCurveTo(X, y0 + s * 2 + 6, X + 62, y0 - 2 - 8 * lift); h.lineTo(X + 54, y0 + 9 - 8 * lift); h.quadraticCurveTo(X, y0 + s * 2 + 20, X - 54, y0 + 9 - 8 * lift); h.closePath(); ctx.fillStyle = '#b86a3c'; ctx.fill(h); e.moveTo(X - 62, y0 - 2 - 8 * lift); e.quadraticCurveTo(X, y0 + s * 2 + 6, X + 62, y0 - 2 - 8 * lift); glow(ctx, h, HIDE, '#fff', 1, 0.7); glow(ctx, e, '#ffd8a8', '#fff', 2.6, 1); }
  }
  // ---- the open country: a rhino in its wool, digging; and very far off, tusks
  if (inV(v, -6560, -6340)) { const p = new Path2D(), h = beast(p, -6440, gy(-6440) - 8, 1.25, 1, 0.3 * sin(t * 0.6), 'rhino'), w = new Path2D(); for (let i = 0; i < 16; i++) { const x = -6500 + i * 8; seg(w, x, gy(-6440) - 92 - 14 * sin(i / 5), x - 5, gy(-6440) - 62); } ctx.fillStyle = '#33263e'; ctx.fill(p); ctx.strokeStyle = 'rgba(220,170,140,0.3)'; ctx.lineWidth = 1.4; ctx.stroke(w); glow(ctx, p, '#c08a78', '#fff', 1, 0.7); glow(ctx, h, BONE, '#fff', 2.8, 0.9); }
  // ---- the forest
  if (inV(v, -6800, -4300)) {
    for (const q of wood()) if (inV(v, q.x0, q.x1)) { ctx.fillStyle = q.fill; ctx.fill(q.f); ctx.fillStyle = q.snow; ctx.fill(q.s); }
    // eyes, in it: two, and gone, and two
    ctx.fillStyle = '#ffe08a'; for (let i = 0; i < 7; i++) if (sin(t * 0.4 + i * 1.9) > 0.35) { const x = -6350 + i * 270, y = gy(x) - 34 - 50 * hash(i); ctx.fillRect(x, y, 4, 3); ctx.fillRect(x + 11, y, 4, 3); }
    for (const T of TREES) if (inV(v, T.x - 190, T.x + 190)) tree(ctx, T, C, t, v);
    // the owl, on its nest at the top of the tallest
    const T = TREES[3]; if (inV(v, T.x - 80, T.x + 80)) { const x = T.x, y = -(T.b + T.h), n = new Path2D(), o = new Path2D(), e = new Path2D(), lk = 3 * Math.sign(sin(t * 0.7)); for (let i = 0; i < 12; i++) seg(n, x - 30 + 5 * i, y + 8 - 6 * hash(i), x - 18 + 5 * hash(i + 4) * i, y + 2 + 9 * hash(i + 6)); glow(ctx, n, '#c09070', '#fff', 1.6, 0.7); o.moveTo(x + 14, y + 2); o.quadraticCurveTo(x + 8, y - 34, x + 24, y - 40); o.lineTo(x + 27, y - 45); o.lineTo(x + 32, y - 41); o.lineTo(x + 38, y - 45); o.quadraticCurveTo(x + 52, y - 26, x + 40, y + 2); o.closePath(); ctx.fillStyle = '#dcecff'; ctx.fill(o); glow(ctx, o, '#fff', '#fff', 1, 0.8); ctx.fillStyle = '#ffb030'; for (const d of [-4, 5]) { e.moveTo(x + 33 + d + lk, y - 32); e.arc(x + 30 + d + lk, y - 32, 3, 0, PI * 2); } ctx.fill(e); light(ctx, () => lamp(ctx, x - 8, y - 6, 60, '80,170,255', 0.55 + 0.15 * sin(t * 2))); ctx.fillStyle = '#7fd0ff'; ctx.beginPath(); ctx.arc(x - 8, y - 5, 4.5, 0, PI * 2); ctx.fill(); }
    for (const [x, f] of [[-5990, 1], [-5080, -1]]) if (inV(v, x - 40, x + 40)) { const p = new Path2D(), y = gy(x) + 1, h = 7 * max(0, sin(t * 1.3 + x)); p.ellipse(x, y - 11 - h * 0.3, 14, 9, 0, 0, PI * 2); p.moveTo(x + f * 20, y - 19 - h); p.arc(x + f * 13, y - 19 - h, 7, 0, PI * 2); p.ellipse(x + f * 9, y - 34 - h, 3, 10, -0.2 * f, 0, PI * 2); p.ellipse(x + f * 15, y - 34 - h, 3, 10, 0.1 * f, 0, PI * 2); ctx.fillStyle = '#e6f2ff'; ctx.fill(p); }
  }
  if (inV(v, -4480, -2780)) hall(ctx, C, t, v);
  if (inV(v, -3000, -1200)) icefall(ctx, C, v, t);
  // ---- the flat: the file of them, going over
  if (inV(v, -2400, -400)) { const far = new Path2D(); for (let i = 0; i < 9; i++) { const x = -2150 + mod(t * 46 + i * 178, 1620); far.addPath(beast(far, x, gy(x) - 34, 0.4, 1, t * 5 + i * 2, 'deer')); } const rg = new Path2D(), X = []; for (let x = -2130; x <= -400; x += 40) X.push([x, gy(x) - 33 * ss((x + 2130) / 200) * ss((-400 - x) / 300) - 5 * sin(x * 0.013)]); rg.moveTo(-2130, gy(-2130) + 8); for (const q of X) rg.lineTo(...q); rg.lineTo(-400, 30); rg.closePath(); ctx.fillStyle = '#0e2c4e'; ctx.fill(rg); const re = new Path2D(); seg(re, ...X.flat()); ctx.strokeStyle = 'rgba(170,215,245,0.4)'; ctx.lineWidth = 2; ctx.stroke(re); ctx.globalAlpha = 0.6; ctx.fillStyle = '#2a527c'; ctx.fill(far); ctx.strokeStyle = 'rgba(170,210,240,0.7)'; ctx.lineWidth = 1; ctx.stroke(far); ctx.globalAlpha = 1; }
}
// the painted hall: the wall, lamps of fat along it, and all that is on it, going the way you go
function hall(ctx, C, t, v) {
  const w = new Path2D(); w.moveTo(-4470, gy(-4470) + 4); w.lineTo(-4400, -700); for (const [x, h] of HILL.low) w.lineTo(x, -h - 6); w.lineTo(-2890, -860); w.lineTo(-2850, gy(-2850) + 4); for (let i = H.length - 1; i >= 0; i--) if (H[i][0] < -2850 && H[i][0] > -4470) w.lineTo(H[i][0], -H[i][1] + 4); w.closePath(); ctx.save(); ctx.clip(w); const g = ctx.createLinearGradient(0, -900, 0, -560); g.addColorStop(0, '#24141e'); g.addColorStop(1, '#54301f'); ctx.fillStyle = g; ctx.fillRect(-4480, -960, 1700, 480);
  const f = new Path2D(); for (let i = 0; i < 22; i++) { const x = -4460 + i * 76; f.moveTo(x, -950); f.lineTo(x + 40 * (hash(i) - 0.5), -780 + 60 * hash(i + 2)); f.lineTo(x + 60, -640); f.lineTo(x + 30, -500); } ctx.strokeStyle = 'rgba(255,190,140,0.09)'; ctx.lineWidth = 1.6; ctx.stroke(f);
  const L = [-4210, -3860, -3270, -3000]; light(ctx, () => { for (const x of L) lamp(ctx, x, gy(x) - 90, 300, '255,140,50', 0.42 + 0.05 * sin(t * 8 + x)); lamp(ctx, -4470, -650, 260, '120,200,255', 0.3); lamp(ctx, -2850, -800, 260, '120,200,255', 0.34); });
  // the herd in paint: three colours of earth; two rows; they keep pace with you, near enough
  const K = ['horse', 'bull', 'deer', 'horse', 'bull', 'horse', 'deer']; for (const [row, col, par, s, n, up, fill] of [[0, '#ffcf8a', 0.34, 0.5, 13, 150, 'rgba(120,50,20,0.55)'], [1, OCH, 0.52, 0.8, 10, 46, 'rgba(190,70,30,0.62)']]) { const p = new Path2D(), h = new Path2D(), span = 1750; for (let i = 0; i < n; i++) { const x = -4520 + mod(i * span / n + C.run * par + 60 * hash(i + row * 9), span), b = gy(x) - up - 14 * hash(i * 3 + row); if (x > -3150 || !inV(v, x - 90, x + 90) || (!row && at(HILL.low, x) - gh(x) < 208)) continue; h.addPath(beast(p, x, b, s * (0.9 + 0.25 * hash(i + 5)), 1, C.run * 0.075 * (row ? 1 : 1.2) + i * 1.7, K[(i + row * 2) % 7])); } ctx.fillStyle = fill; ctx.fill(p); p.addPath(h); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = col; ctx.globalAlpha = 0.2; ctx.lineWidth = 6; ctx.stroke(p); ctx.globalAlpha = 0.95; ctx.lineWidth = 2.1; ctx.stroke(p); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }   // (paint: two strokes, not glow's four)
  const dt = new Path2D(); for (let i = 0; i < 40; i++) { const x = -4380 + i * 37, y = gy(x) - 210 - 50 * hash(i); dt.moveTo(x + 3, y); dt.arc(x, y, 3, 0, PI * 2); } ctx.fillStyle = 'rgba(232,116,58,0.6)'; ctx.fill(dt);
  // the hands, over the shelf; and the one that is not one
  { const p = new Path2D(), q = new Path2D(); ctx.fillStyle = 'rgba(58,28,26,0.93)'; ctx.beginPath(); ctx.ellipse((SHELF[0] + SHELF[1]) / 2, -SHELF[2] - 52, 112, 58, 0, 0, PI * 2); ctx.fill(); for (let i = 0; i < 22; i++) { const x = SHELF[0] + 6 + (i % 8) * 20 + 6 * hash(i), y = -SHELF[2] - 26 - floor(i / 8) * 25 - 6 * hash(i + 3); if (i === 12) continue; p.moveTo(x + 5, y); p.arc(x, y, 5, 0, PI * 2); for (let k = 0; k < 4; k++) p.rect(x - 5 + k * 3, y - 13 + abs(k - 1.5), 1.9, 9); p.rect(x + 5, y - 5, 5, 1.8); } ctx.fillStyle = 'rgba(240,120,64,0.85)'; ctx.fill(p); const x = -3506, y = -SHELF[2] - 48; q.moveTo(x - 4, y + 12); q.quadraticCurveTo(x - 6, y - 8, x - 14, y - 14); q.quadraticCurveTo(x - 16, y - 4, x - 9, y + 1); q.moveTo(x + 4, y + 12); q.quadraticCurveTo(x + 6, y - 8, x + 14, y - 14); q.quadraticCurveTo(x + 16, y - 4, x + 9, y + 1); light(ctx, () => lamp(ctx, x, y, 90, '125,255,184', 0.3)); glow(ctx, q, '#9dffb0', '#fff', 2.4, 1); }
  // the painter; and what it has just seen come in: a line at a time
  { const x = -3060, y = gy(-3060), p = new Path2D(), sc = new Path2D(); seg(sc, x - 46, y, x - 34, y - 46, x + 30, y - 46, x + 42, y); seg(sc, x - 42, y - 18, x + 38, y - 18); glow(ctx, sc, '#d8a070', '#fff', 2.6, 0.7); person(p, x - 6, y - 47, 0.86, 1, 0, { arm: 0.75 + 0.18 * sin(t * 3) }); folk(ctx, p); if (C.paint > 0.02) { const k = C.paint, X = x + 62; ctx.save(); ctx.beginPath(); ctx.rect(X - 74, y - 40 - 176 * k, 160, 176 * k + 44); ctx.clip(); drawFigure(ctx, { x: X, y: y - 56, s: 1.25, f: -1, dye: '#ff8a4a', pose: 'stand', look: 0.2 }, 1); ctx.restore(); } }
  for (const x of L) { const y = gy(x), p = new Path2D(); p.moveTo(x - 15, y - 40); p.quadraticCurveTo(x, y - 24, x + 15, y - 40); p.closePath(); seg(p, x, y - 31, x - 12, y + 2); seg(p, x, y - 31, x + 12, y + 2); glow(ctx, p, BONE, '#fff', 1.8, 0.7); fire(ctx, x, y - 34, 0.42, t, 200); } ctx.restore();
}
// the river that stopped: curtains and pipes of ice from the hill's lip to the flat; the slide is the last of it to go
function icefall(ctx, C, v, t) {
  const top = x => -at(SLIDE, x), bot = x => gy(x), b = new Path2D(), p = new Path2D(), q = new Path2D(), dr = new Path2D(), X0 = -2926, X1 = -2130; b.moveTo(X0, top(X0)); for (let x = X0; x <= X1; x += 40) b.lineTo(x, top(x)); for (let x = X1; x >= X0; x -= 40) b.lineTo(x, bot(x) + 6); b.closePath(); const g = ctx.createLinearGradient(0, -1100, 0, -120); g.addColorStop(0, '#5ac8f0'); g.addColorStop(0.35, '#1f6ea8'); g.addColorStop(1, '#0d3a6a'); ctx.globalAlpha = 0.72; ctx.fillStyle = g; ctx.fill(b); ctx.globalAlpha = 1;
  // its pipes: each a run of ice with a light edge; what still moves, inside
  for (let i = 0; i < 34; i++) { const x = X0 + 8 + i * 23.6, y0 = top(x) + 8, y1 = bot(x) + 4, w = 9 + 9 * hash(i), k = 16 * (hash(i + 4) - 0.5); (i & 1 ? p : q).moveTo(x - w, y0); (i & 1 ? p : q).bezierCurveTo(x - w * 0.6 + k, mix(y0, y1, 0.3), x - w * 1.3, mix(y0, y1, 0.7), x - w * 0.8, y1); if (i % 3 === 0) { const u = mod(t * 0.16 + hash(i + 8), 1); dr.rect(x, mix(y0, y1, u), 2.4, 40 * (1 - u) + 10); } } ctx.strokeStyle = 'rgba(190,240,255,0.42)'; ctx.lineWidth = 3; ctx.stroke(p); ctx.strokeStyle = 'rgba(110,210,255,0.36)'; ctx.lineWidth = 6; ctx.stroke(q); light(ctx, () => { ctx.fillStyle = 'rgba(190,250,255,0.6)'; ctx.fill(dr); lamp(ctx, -2560, -560, 420, '60,210,255', 0.20 + 0.03 * sin(t * 0.8)); });
  // beyond it, the tongue it left in the air: an arch of ice on three legs
  const a = new Path2D(), hg = new Path2D(); a.moveTo(X1 - 30, top(X1 - 30)); for (const [x, h] of SLIDE) if (x > X1) a.lineTo(x, -h); a.lineTo(-1352, -420); a.quadraticCurveTo(-1450, -372, -1560, -372); for (const [x, w] of [[-1640, 26], [-1900, 34]]) { a.lineTo(x + w + 20, top(x) + 74); a.quadraticCurveTo(x + w * 0.6, top(x) + 130, x + w * 0.8, bot(x) + 4); a.lineTo(x - w * 0.8, bot(x) + 4); a.quadraticCurveTo(x - w * 0.5, top(x) + 150, x - w - 34, top(x - 60) + 88); } a.lineTo(X1 - 30, bot(X1 - 30)); a.closePath(); const g2 = ctx.createLinearGradient(0, -700, 0, -80); g2.addColorStop(0, '#48b4e4'); g2.addColorStop(1, '#123e70'); ctx.globalAlpha = 0.8; ctx.fillStyle = g2; ctx.fill(a); ctx.globalAlpha = 1; glow(ctx, a, ICE, ICEC, 1, 0.45);
  for (let x = -2100; x < -1450; x += 21) { const h = 14 + 58 * hash(x) ** 2, y = top(x) + 34 + 34 * ss((x + 2100) / 100); hg.moveTo(x - 6, y - 8); hg.lineTo(x + 1, y + h); hg.lineTo(x + 7, y - 8); } ctx.fillStyle = 'rgba(150,230,255,0.5)'; ctx.fill(hg); glow(ctx, hg, ICE, ICEC, 0.8, 0.6);
}

export function drawSteppeMid(R, v, C) {
  if (v.x0 > -200) return; const { ctx } = R, t = R.t;
  if (inV(v, -4340, -2920)) {
    const p = new Path2D(), lo = new Path2D(), dr = new Path2D(), T = HILL.top.map(([x, h]) => [x, -h]), L = HILL.low.map(([x, h]) => [x, -h]); T.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); for (let i = L.length - 1; i >= 0; i--) p.lineTo(...L[i]); p.closePath(); ctx.fillStyle = '#0c2444'; ctx.fill(p); ctx.save(); ctx.clip(p); strataUnder(R, T, v); ctx.restore(); L.forEach(([x, y], i) => i ? lo.lineTo(x, y) : lo.moveTo(x, y)); lo.moveTo(...T[0]); lo.lineTo(...L[0]); lo.moveTo(...T[T.length - 1]); lo.lineTo(...L[L.length - 1]); glow(ctx, lo, '#e0a070', '#fff', 1.4, 0.7);
    for (let x = -4300; x < -2950; x += 46) { const y = -at(HILL.low, x), h = 10 + 36 * hash(x) ** 2; dr.moveTo(x - 9, y - 3); dr.lineTo(x, y + h); dr.lineTo(x + 10, y - 3); } ctx.fillStyle = '#3a2430'; ctx.fill(dr); glow(ctx, dr, '#e0a070', '#fff', 0.9, 0.5);
  }
  // rock shelves: the hill's shoulder, the hands' shelf, the ledge out over the fall
  for (const [a, b, h, c] of [[-4560, -4440, 716, '#0f2c50'], [SHELF[0], SHELF[1], SHELF[2], '#4a2c28'], [-2800, -2610, 768, '#0f2c50']]) if (inV(v, a - 20, b + 20)) { const p = poly([[a, -h + 4], [a + 10, -h], [b - 10, -h], [b, -h + 4], [b - 18, -h + 34], [(a + b) / 2 + 14, -h + 58], [a + 22, -h + 38]]); ctx.fillStyle = c; ctx.fill(p); glow(ctx, p, '#8fc8f0', '#fff', 1, 0.6); }
  // ---- what is stood on: the snow of it, the brightest there is
  const d = new Path2D(), s = new Path2D(); for (const p of C.polys) { if (!inV(v, p[0][0], p[p.length - 1][0])) continue; if (p === C.slide) p.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); else p.forEach(([x, y], i) => i ? d.lineTo(x, y) : d.moveTo(x, y)); } glow(ctx, d, '#cfeeff', '#ffffff', 2.4, 1); if (inV(v, -2940, -1340)) { ctx.strokeStyle = 'rgba(61,245,255,0.22)'; ctx.lineWidth = 16; ctx.stroke(s); glow(ctx, s, ICE, '#ffffff', 3.2, 1); light(ctx, () => { const g = new Path2D(); for (let i = 0; i < 9; i++) { const u = mod(t * 0.4 + i / 9, 1), x = mix(-2880, -1380, u), a = -at(SLIDE, x), b = -at(SLIDE, x + 60); seg(g, x, a + 5, x + 60, b + 5); } ctx.strokeStyle = 'rgba(234,255,255,0.7)'; ctx.lineWidth = 2; ctx.stroke(g); }); }
  for (const q of C.boughs) if (inV(v, q.x - 90, q.x + 90)) boughArt(ctx, q, t);
  // ---- the reindeer you can ride
  for (const e of C.deer) if (e.k > 0.02 && inV(v, e.x - 110, e.x + 110)) { const p = new Path2D(), h = beast(p, e.x - 4, e.y + 2, 1.0, 1, e.ph, 'deer'), l = new Path2D(); ctx.globalAlpha = e.k; const g = ctx.createLinearGradient(0, e.y - 100, 0, e.y); g.addColorStop(0, '#a88a7c'); g.addColorStop(1, '#6e5a62'); ctx.fillStyle = g; ctx.fill(p); glow(ctx, p, '#f0cdb0', '#fff', 1.2, 0.85); glow(ctx, h, BONE, '#fff', 2.4, 0.95); seg(l, e.x - 38, e.y - 91 + 3 * sin(e.ph * 2), e.x + 22, e.y - 91 + 3 * sin(e.ph * 2)); glow(ctx, l, '#fff', '#fff', 2.4, 0.95); ctx.globalAlpha = 1; }
}

export function drawSteppeFront(R, v, C) {
  if (v.x0 > 400) return; const { ctx } = R, t = R.t;
  // ---- the snow lying on the ground: thick, blue under its lip; grass through it, on the open part
  const x0 = max(v.x0 - 20, -9600), x1 = min(v.x1 + 20, 410); const lie = (a, b, k) => { if (b <= a) return; const p = new Path2D(), e = new Path2D(), X = []; for (let x = floor(a / 28) * 28; x < b + 28; x += 28) X.push(max(a, min(b, x))); X.forEach((x, i) => i ? p.lineTo(x, gy(x) - 2) : p.moveTo(x, gy(x) - 2)); for (const x of X.reverse()) p.lineTo(x, gy(x) + k * (15 + 11 * sin(x * 0.021) + 7 * hash(floor(x / 28)))); p.closePath(); ctx.fillStyle = 'rgba(214,236,255,0.86)'; ctx.fill(p); X.forEach((x, i) => { const y = gy(x) + k * (15 + 11 * sin(x * 0.021) + 7 * hash(floor(x / 28))) - 3; i ? e.lineTo(x, y) : e.moveTo(x, y); }); ctx.strokeStyle = 'rgba(90,150,220,0.6)'; ctx.lineWidth = 5; ctx.stroke(e); };
  lie(x0, min(x1, POND[0]), 1); lie(max(x0, POND[1]), min(x1, -4470), 1); lie(max(x0, -2850), x1, 0.8);
  // the pond: glass, the marks of the slides on it, the fires in it
  if (inV(v, POND[0], POND[1])) { const y = gy(POND[0] + 60), a = POND[0], b = POND[1], p = poly([[a, y - 1], [b, y - 1], [b - 26, y + 40], [a + 30, y + 44]]), g = ctx.createLinearGradient(0, y, 0, y + 44); g.addColorStop(0, 'rgba(150,240,255,0.92)'); g.addColorStop(1, 'rgba(20,90,150,0.75)'); ctx.fillStyle = g; ctx.fill(p); const s = new Path2D(), e = new Path2D(); for (let i = 0; i < 7; i++) { const X = a + 40 + i * 38; s.moveTo(X, y + 9 + 4 * (i % 3)); s.quadraticCurveTo(X + 40, y + 5 + 5 * (i % 3), X + 90, y + 12 + 3 * (i % 3)); } ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2; ctx.stroke(s); seg(e, a, y - 1, b, y - 1); glow(ctx, e, ICE, '#fff', 2.6, 1); }
  // grass, dry, over the snow; tracks, very large, that go the way you go
  if (inV(v, -9400, 400)) { const p = new Path2D(); for (let i = max(0, floor((v.x0 + 9400) / 23)); i < 426 && i * 23 - 9400 < v.x1; i++) { if (i > 148 && i < 390) continue; const x = -9400 + i * 23 + 13 * hash(i); if (hash(i + 70) < 0.4 || (x > POND[0] - 10 && x < POND[1] + 10)) continue; const y = gy(x) + 1, s = 4 * sin(t * 1.7 + x * 0.02); for (const d of [-4, 0, 4]) { p.moveTo(x + d * 0.4, y); p.quadraticCurveTo(x + d, y - 12, x + d * 2 + s, y - 17 - 14 * hash(i + d)); } } ctx.strokeStyle = 'rgba(255,206,140,0.62)'; ctx.lineWidth = 1.3; ctx.stroke(p); }
  if (inV(v, -2050, -400)) { const p = new Path2D(); for (let i = 0; i < 13; i++) { const x = -2010 + i * 122, y = gy(x) + 10; if (!inV(v, x - 30, x + 30)) continue; p.moveTo(x + 23, y); p.ellipse(x, y, 23, 6, 0, 0, PI * 2); for (const d of [-12, 0, 12]) { p.moveTo(x + 24 + 4, y + d * 0.4); p.ellipse(x + 26, y + d * 0.35, 4, 2.2, 0, 0, PI * 2); } } ctx.fillStyle = 'rgba(70,130,200,0.75)'; ctx.fill(p); }
}
