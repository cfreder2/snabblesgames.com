/*
 * The way there: the first act of THE GARDEN (garden.js). World x -8,800 to -1,700, and over the
 * nursery's hollow by a bough to the two rows. Everywhere you have been has seeded itself here:
 * a corner of each world, grown over, gone soft. Nobody waits yet: they are at home, old and
 * young, and look round as you come.
 *
 *   1  the first beds   -8,800 to -7,150. The flower you came by, shutting; a lighthouse with ivy
 *                       up it, a volcano no bigger than a hill that throws petals, a gate of the
 *                       temple. LOW the path; a lily that folds you up and throws you to HIGH:
 *                       three great leaves, to the windmill
 *   2  the ice          -7,150 to -5,660. A hill of it, snowdrops through it, a small obelisk on
 *                       top, and the windmill (its wind carries whoever is in the air). Down its
 *                       far side you slide, and off the end you skip over the water like a stone
 *   3  the two suns     -5,660 to -3,900. A pool with both of them in it. You walk on it. MIDDLE
 *                       a lily to a lotus; HIGH the seed pods that go over it, one after another
 *   4  the rocket       -3,900 to -2,700. Somebody's; a flowerpot now, with one good breath left
 *                       in it. Up on its nose, a lamp. Beyond, a web with the dew on it: it throws
 *   5  the cradle       -2,700 to -1,700. A great bough, and an egg case under it, and it hatches
 *                       as you come. They follow you, over the hollow, as far as the first flower;
 *                       they do not go in among the rows
 *
 * The world's rule holds: no water to drown in, nothing that hurts, no hole. The things that are
 * looked at are pictures made once (sprite), laid down turning a little; the rest is paths.
 */
import { makeMover } from '../traps.js';
import { glow } from '../draw.js';
import { drawFigure } from '../figure.js';
const { sin, cos, abs, max, min, floor, PI, hypot, sign } = Math;
const hash = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };
const ss = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const P = () => new Path2D();
const line = (p, x0, y0, x1, y1) => { p.moveTo(x0, y0); p.lineTo(x1, y1); };
const shape = (p, pts) => { p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); p.closePath(); };
const disc = (p, x, y, r) => { p.moveTo(x + r, y); p.arc(x, y, r, 0, PI * 2); };

export const WAY0 = -8800, WEND = -1700;
const G = 1520;                                                        // its weight: 0.8
const POOL = [-5660, -3930, -140];
const WEST = [[-9800, -130], [-8700, -130], [-8350, -90], [-7900, -90], [-7500, -170], [-7150, -170], [-6560, -560], [-6330, -575], [-6240, -560], [-5760, -165], [POOL[0], POOL[2]], [POOL[1], POOL[2]], [-3600, -230], [-2900, -230], [-2620, -330], [WEND, -330]];
const BOUGH = [[-1730, -322], [-1300, -326], [-960, -262], [-660, -118], [-500, 2]];   // over the nursery's hollow
const SLIDE = [-6240, -5700];
const LEAVES = [[-7360, -7180, -500], [-7060, -6890, -660], [-6790, -6620, -815]];
const LOTUS = [-4200, -4030, -450], HATCH = [-3700, -3590, -540], NOSE = [-3630, -3490, -905], BOUGHS = [[-2700, -2520, -600], [-2270, -2030, -760]];
const DECKS = [...LEAVES, LOTUS, HATCH, NOSE, ...BOUGHS];
const SPRINGS = [{ kind: 'lily', x: -7650, y: -200, half: 62, to: [-7270, -500], T: 0.95, hue: 330 }, { kind: 'lily', x: -4470, y: -196, half: 62, to: [-4115, -450], T: 0.85, hue: 265 }, { kind: 'web', x: -3110, y: -640, half: 74, to: [-2610, -600], T: 1.0, hue: 200 }];
const PODS = { n: 5, T: 15, x0: -5560, x1: -3830, y0: -296, y1: -600 };
const BREATH = { x: -3330, w: 74, y0: -225, y1: -1010 };
const MILL = { x: -6440, y: -566, h: 300 }, CASE = { x: -2170, y: -640 };
const on1 = (L, x) => { for (let i = 1; i < L.length; i++) if (x >= L[i - 1][0] && x <= L[i][0]) { const [ax, ay] = L[i - 1], [bx, by] = L[i]; return ay + (by - ay) * (x - ax) / (bx - ax); } return null; };
const top = x => on1(WEST, x);
const under = x => on1(BOUGH, x) ?? top(x) ?? 0;                        // what the young ones run on

/* ================================================================ what it adds to the build */
export function buildWay() {
  const deck = ([x0, x1, y]) => Object.assign([[x0, y + 4], [x0 + 10, y], [x1 - 10, y], [x1, y + 4]], { cloud: true, paved: true, under: 8, low: true });
  return {
    clk: 0, came: 0, springs: [], pods: [], toss: null, slide: { v: 0, skips: 0, n: 0 }, windy: false, rings: [], young: [], hatchT: -1, thrown: 0,
    polys: [Object.assign(WEST.map(q => q.slice()), { paved: true }), Object.assign(BOUGH.map(q => q.slice()), { cloud: true, paved: true, under: 8, low: true }), ...DECKS.map(deck)],
    checkpoints: [[-8620, -121], [-7120, -190], [-5630, -140], [-3580, -230], [-2560, -330]].map(([x, y]) => ({ x, y })),
    hints: [
      { x: -8480, y: -400, title: 'THE WAY THERE', line: 'everywhere you have been came up here too · nothing can hurt you' },
      { x: -7650, y: -400, title: 'THE LILY', line: 'get in · it folds, and it throws' },
      { x: -6200, y: -760, title: 'THE ICE', line: 'let go · you will skip' },
      { x: -5500, y: -500, title: 'SEED PODS', line: 'they are going your way' },
      { x: -3330, y: -480, title: 'THE ROCKET', line: 'one good breath left in it · hold {jump}' },
      { x: -2500, y: -500, title: 'THE CRADLE', line: 'they will want to come with you' },
    ],
    secrets: [{ id: 'rocket', x: -3560, y: -935, r: 64, title: 'THE LONG WAY ROUND', line: 'one of us came by rocket · it is a flowerpot now' }],
    top,
    hang({ add, mote }) {
      for (const d of SPRINGS) { const s = { ...d, x0: d.x, y0: d.y, cy: d.y, t: 0, fold: 0, kick: 0 }; s.pl = add(makeMover(s.half, () => ({ x: s.x, y: s.cy, a: 0 }), { n: 4, r: 5, kind: 'petal' })); s.pl.noDraw = true; this.springs.push(s); }
      for (let i = 0; i < PODS.n; i++) { const s = { i, x: 0, y: 0, a: 0, u: 0 }; s.pl = add(makeMover(58, () => ({ x: s.x, y: s.y, a: s.a }), { n: 4, r: 5, kind: 'seed' })); s.pl.noDraw = true; this.pods.push(s); } this.placePods();
      for (const [x, y, big] of [[-7970, -300], [-6960, -860], [-6700, -1050, 1], [-6180, -960], [-5960, -870], [-5740, -760, 1], [-5080, -640], [-4640, -740, 1], [-4260, -790], [-3330, -1120, 1], [-2880, -860], [-2400, -900], [-1820, -640], [-1500, -560, 1], [-1180, -470]]) mote(x, y, big);
      for (let i = 0; i < 13; i++) this.young.push({ i, x: CASE.x + 30 * (hash(i) - 0.5), y: CASE.y + 40, t0: 0.35 + i * 0.3, st: 'in', v: 0, f: 1, s: 0.23 + 0.09 * hash(i + 4), ph: hash(i + 9) * 6, back: 60 + i * 25 + 14 * hash(i + 2) });
    },
    placePods() { for (const s of this.pods) { const u = ((this.clk / PODS.T + s.i / PODS.n) % 1 + 1) % 1; s.wrapped = u < s.u - 0.5; s.u = u; s.x = PODS.x0 + (PODS.x1 - PODS.x0) * u; s.y = PODS.y0 + (PODS.y1 - PODS.y0) * ss(0, 1, u) - 46 * sin(u * PI * 3) * (1 - u * 0.4); s.a = 0.07 * sin(this.clk * 1.1 + s.i * 2); } },
    lift(x, y) { const d = abs(x - BREATH.x); return d < BREATH.w && y < BREATH.y0 + 12 && y > BREATH.y1 ? 2500 * (1 - 0.6 * (d / BREATH.w) ** 2) * min(1, (y - BREATH.y1) / 200) : 0; },
    wind(x, y) { return 430 * ss(-6640, -6440, x) * (1 - ss(-5700, -5300, x)) * ss(-420, -600, y); },
    frame(m) { const x = m.pos.x; return x < -7150 ? { zoom: 0.84 } : x < POOL[0] ? { zoom: 0.76 } : x < POOL[1] ? { zoom: 0.76 } : x < -2700 ? { zoom: 0.76, ...(m.pos.y > -480 && x > -3700 && x < -3150 ? { ax: x + 30, ay: m.pos.y - 170, k: 0.6 } : {}) } : { zoom: 0.8 }; },
    ring(x, y) { if (this.rings.length < 26) this.rings.push({ x, y, t: 0 }); },
    update(dt, t, m, fx, inp) {
      this.clk += dt; if (inp) this.came += dt;
      const alive = m.state !== 'dead', x = m.pos.x, y = m.pos.y, sx = inp ? inp.stick.x : 0, on = pl => m.state === 'ground' && m.surf && m.surf.ch.plant === pl;
      this.windy = x > -6700 && x < -5250 && y < -430;
      // ---- what folds, and throws
      for (const s of this.springs) {
        const r = alive && on(s.pl); s.kick = max(0, s.kick - dt * 1.6);
        if (r) { if (s.t === 0 && fx) fx.sfx('grab'); s.t += dt; } else s.t = max(0, s.t - dt * 2);
        const w = r ? ss(0, 0.5, s.t) : 0; s.fold += (w - s.fold) * min(1, dt * (r ? 12 : 5)); s.cy = s.y0 + (s.kind === 'web' ? 34 : 18) * s.fold - 12 * sin(s.kick * 16) * s.kick;
        if (r && s.t > 0.62) {
          s.t = 0; s.kick = 1; this.thrown++; this.toss = { tx: s.to[0], ty: s.to[1] - 26, T: s.T }; m.leaveSurface(); m.leftT = 0.15; m.vel.y = (this.toss.ty - y) / s.T - 0.5 * G * s.T; m.vel.x = (s.to[0] - x) / s.T;
          if (fx) { fx.sfx('rebound', s.kind === 'web' ? 620 : 460); fx.sfx('jump'); fx.burst(s.x, s.y0 - 20, 18, s.kind === 'web' ? ['#e6f2ff', '#ffffff'] : ['#ff9ad8', '#ffe6a0', '#ffffff'], 300); fx.ring(s.x, s.y0 - 10, '#ffd0f0', 150); }
        }
      }
      if (this.toss) { const q = this.toss; q.T -= dt; if (m.state !== 'air' || q.T <= 0.02 || sx < -0.6 || sx > 0.6 && q.T < 0.15) { if (m.state === 'air' && q.T <= 0.15) m.vel.x *= 0.45; this.toss = null; } else m.vel.x = (q.tx - x) / max(0.06, q.T); }
      // ---- the pods, one after another; at the end each tips its rider off, and goes round
      this.placePods(); for (const s of this.pods) if (s.wrapped && on(s.pl)) m.leaveSurface();
      // ---- the ice: down it you go, unless you hold back; off the end, over the water, and skip
      const S = this.slide, g = m.state === 'ground' && m.surf && m.surf.ch.poly && m.surf.ch.poly.length === WEST.length ? m.surf : null;
      if (alive && g && x > SLIDE[0] && x < SLIDE[1] && sx > -0.3) {
        S.v = min(640, max(S.v, m.gs, 60) + 760 * dt); m.gs = S.v; S.on = true;
        if (fx && S.v > 200 && hash(floor(t * 60)) < 0.5) fx.burst(x - 10, y + 20, 1, ['#dff6ff', '#ffffff'], 90);
      } else if (alive && g && S.on && S.v > 330 && x >= SLIDE[1] && x < POOL[0] + 120) {
        m.leaveSurface(); m.leftT = 0.12; m.vel.x = 640; m.vel.y = -470; S.on = false; S.v = 0; S.skips = 3; if (fx) { fx.sfx('jump'); fx.sfx('whistle'); fx.burst(x, y + 16, 14, ['#dff6ff', '#ffffff'], 260); }
      } else { S.on = false; S.v = 0; }
      if (S.skips > 0 && alive && x > POOL[0] && x < POOL[1] - 60) {
        if (g) { const k = 3 - S.skips; S.skips--; S.n++; this.ring(x, POOL[2]); if (fx) { fx.sfx('rebound', 520 + 120 * k); fx.burst(x, POOL[2] - 4, 14, ['#ffe6b0', '#ffc0e8', '#ffffff'], 240); } if (sx > -0.3) { m.leaveSurface(); m.leftT = 0.1; m.vel.x = 560 - 90 * k; m.vel.y = -360 + 70 * k; } else S.skips = 0; }
        else if (m.state !== 'air') S.skips = 0;
      } else if (S.skips > 0 && m.state === 'ground' && !S.on) S.skips = 0;
      // ---- rings on the water
      for (let i = this.rings.length - 1; i >= 0; i--) { this.rings[i].t += dt; if (this.rings[i].t > 2) this.rings.splice(i, 1); }
      if (g && x > POOL[0] && x < POOL[1] && (this.ringT = (this.ringT || 0) - dt * (0.35 + abs(m.vel.x) / 170)) <= 0) { this.ringT = 0.34; this.ring(x, POOL[2]); }
      // ---- the case: it hatches as you come; and they come too
      if (this.hatchT < 0) { if (alive && x > -2760) { this.hatchT = 0; if (fx) fx.sfx('checkpoint'); } } else this.hatchT += dt;
      if (this.hatchT >= 0) for (const q of this.young) {
        const T = this.hatchT - q.t0; if (T < 0) continue;
        if (q.st === 'in') { q.st = 'down'; if (fx && abs(x - q.x) < 900) fx.sfx('rebound', 900 + 60 * q.i); }
        if (q.st === 'down') { q.y += 150 * dt; q.x += 14 * cos(t * 2 + q.ph) * dt; if (q.y >= under(q.x)) { q.y = under(q.x); q.st = 'run'; } continue; }
        // after you, in a string; as far as the flower the other one came by, and there they stop and look
        const want = max(-2650, min(-190 - q.i * 34, x - sign(m.facing || 1) * q.back)), d = want - q.x, sp = abs(d) < 12 ? 0 : sign(d) * min(330, 60 + abs(d) * 1.4); q.v += (sp - q.v) * min(1, dt * 7); q.x += q.v * dt; if (abs(q.v) > 14) q.f = sign(q.v); else q.f = sign(x - q.x) || 1;
        const run = abs(q.v) > 60, h = run ? 16 * abs(sin(t * 8 + q.ph)) : 5 * max(0, sin(t * 2.2 + q.ph)); q.y = under(q.x) - h; q.walk = abs(q.v) > 20;
      }
    },
  };
}

/* ================================================================ pictures: flowers as big as houses, each painted once */
const pics = new Map();
const pic = (key, w, h, f) => { let c = pics.get(key); if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; const k = c.getContext('2d'); k.lineJoin = k.lineCap = 'round'; f(k); pics.set(key, c); } return c; };
const petal = (k, x, y, a, l, w, hue, li, al = 1) => {   // one petal: dark and deep at its foot, lit at its rim, veined
  k.save(); k.translate(x, y); k.rotate(a); const p = new Path2D(); p.moveTo(0, 0); p.bezierCurveTo(l * 0.25, -w * 0.9, l * 0.8, -w, l, 0); p.bezierCurveTo(l * 0.8, w, l * 0.25, w * 0.9, 0, 0);
  const g = k.createLinearGradient(0, 0, l, 0); g.addColorStop(0, `hsla(${hue - 26},80%,${li * 0.34}%,${al})`); g.addColorStop(0.55, `hsla(${hue},78%,${li * 0.74}%,${al})`); g.addColorStop(1, `hsla(${hue + 14},92%,${li * 1.12}%,${al})`); k.fillStyle = g; k.fill(p);
  k.strokeStyle = `hsla(${hue + 10},100%,86%,0.75)`; k.lineWidth = 1.5; k.stroke(p); k.strokeStyle = `hsla(${hue + 6},100%,82%,0.22)`; k.lineWidth = 1; k.beginPath(); for (const v of [-0.5, -0.24, 0, 0.24, 0.5]) { k.moveTo(l * 0.08, 0); k.quadraticCurveTo(l * 0.5, v * w * 1.3, l * 0.9, v * w * 0.5); } k.stroke(); k.restore();
};
// open, looking at you; in cup, from the side; a clock of down
const openF = hue => pic('o' + hue, 520, 520, k => { const c = 260; for (const [n, l, w, li, o] of [[11, 246, 62, 48, 0], [9, 196, 56, 58, 0.3], [7, 138, 44, 68, 0.1]]) for (let i = 0; i < n; i++) petal(k, c, c, i / n * PI * 2 + o, l, w, hue + (i % 2) * 6, li); const g = k.createRadialGradient(c, c, 4, c, c, 62); g.addColorStop(0, '#fff6c8'); g.addColorStop(0.5, '#ffc860'); g.addColorStop(1, 'rgba(190,80,40,0.1)'); k.fillStyle = g; k.beginPath(); k.arc(c, c, 62, 0, PI * 2); k.fill(); k.fillStyle = '#fffbe0'; for (let i = 0; i < 70; i++) { const a = i * 2.4, r = 6.2 * Math.sqrt(i); k.fillRect(c + cos(a) * r - 1.5, c + sin(a) * r - 1.5, 3, 3); } });
const cupF = hue => pic('c' + hue, 480, 400, k => { const x = 240, y = 380; for (let i = -4; i <= 4; i++) petal(k, x, y, -PI / 2 + i * 0.27, 330 - 14 * abs(i), 66, hue + 8, 40); k.fillStyle = '#ffe6a0'; for (let i = -5; i <= 5; i++) { const a = -PI / 2 + i * 0.12; k.fillRect(x + cos(a) * 270 - 3, y + sin(a) * 270 - 5, 6, 12); k.strokeStyle = 'rgba(255,230,160,0.5)'; k.beginPath(); k.moveTo(x, y); k.lineTo(x + cos(a) * 265, y + sin(a) * 265); k.stroke(); } for (const i of [-3, 3, -2, 2, -1, 1, 0]) petal(k, x, y, -PI / 2 + i * 0.36, 236 + 8 * abs(i), 60, hue, 60); });
const downF = () => pic('d', 420, 420, k => { const c = 210; const g = k.createRadialGradient(c, c, 20, c, c, 205); g.addColorStop(0, 'rgba(255,240,210,0.34)'); g.addColorStop(0.8, 'rgba(255,220,220,0.13)'); g.addColorStop(1, 'rgba(255,220,220,0)'); k.fillStyle = g; k.fillRect(0, 0, 420, 420); k.strokeStyle = 'rgba(255,248,232,0.6)'; k.lineWidth = 1; k.beginPath(); for (let i = 0; i < 120; i++) { const a = i * 2.4, r = 190 * Math.sqrt((i + 20) / 140), x = c + cos(a) * r, y = c + sin(a) * r; if (i % 2) { k.moveTo(c + cos(a) * 24, c + sin(a) * 24); k.lineTo(x, y); } for (let j = 0; j < 6; j++) { const b = a + (j - 2.5) * 0.42; k.moveTo(x, y); k.lineTo(x + cos(b) * 15, y + sin(b) * 15); } } k.stroke(); k.fillStyle = '#c9905a'; k.beginPath(); k.arc(c, c, 24, 0, PI * 2); k.fill(); });
const soft = c => pic('h' + c, 96, 96, k => { const g = k.createRadialGradient(48, 48, 0, 48, 48, 48); g.addColorStop(0, c); g.addColorStop(0.3, c + '66'); g.addColorStop(1, c + '00'); k.fillStyle = g; k.fillRect(0, 0, 96, 96); });
const lamp = (ctx, x, y, r, c, a, ry = r) => { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = max(0, min(1, a)); ctx.drawImage(soft(c), x - r, y - ry, r * 2, ry * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; };
const lay = (ctx, c, x, y, r, a = 0, al = 1, foot = false) => { ctx.save(); ctx.translate(x, y); if (a) ctx.rotate(a); ctx.globalAlpha = al; const s = r * 2 / c.width; ctx.drawImage(c, -r, foot ? -c.height * s * 0.95 : -r, r * 2, c.height * s); ctx.restore(); };
const line1 = (ctx, p, C, w, k) => { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = C; if (k > 0.5) { ctx.globalAlpha = 0.2 * k; ctx.lineWidth = w * 3.4; ctx.stroke(p); } ctx.globalAlpha = k; ctx.lineWidth = w * 1.25; ctx.stroke(p); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; };
const HONEY = '#ffc870', ROSE = '#ff7ac8', LILA = '#b48cff', SEAM = '#8ae8b0', ICE = '#a8e4ff', PEACH = '#ffb090';

// the great flowers: x, how tall, how wide, what kind, its hue; far ones first
const BLOOMS = [
  ...[[-8980, 520, 150, 'o', 300], [-8250, 640, 190, 'o', 338], [-7780, 500, 130, 'c', 280], [-7280, 760, 200, 'o', 18], [-6900, 700, 120, 'd', 0], [-5480, 560, 170, 'c', 325], [-5020, 700, 200, 'o', 285], [-4560, 540, 150, 'o', 350], [-4230, 760, 170, 'd', 0], [-3870, 620, 170, 'c', 300], [-3060, 700, 200, 'o', 330], [-2820, 520, 140, 'd', 0], [-1950, 760, 190, 'o', 290], [-1420, 700, 160, 'c', 335], [-1080, 560, 130, 'o', 20]].map(q => [...q, 1]),
  ...[[-8420, 380, 120, 'c', 345], [-8060, 470, 150, 'o', 290], [-7430, 330, 96, 'd', 0], [-7070, 420, 130, 'c', 310], [-5560, 300, 96, 'o', 340], [-3800, 420, 120, 'o', 318], [-2960, 420, 130, 'c', 345], [-2440, 360, 110, 'o', 340], [-1840, 330, 100, 'd', 0]].map(q => [...q, 0]),
];
const place = (x0, x1) => { const S = { x0, x1, f: [], l: [], fill(c) { const p = P(); this.f.push([c, p]); return p; }, on(c, w = 1, k = 0.7) { const p = P(); this.l.push([p, c, w, k]); return p; } }; return S; };
const ivy = (p, f, x, y0, y1, w, sd) => { p.moveTo(x, y0); let yy = y0, s = 1; const n = max(3, floor(abs(y1 - y0) / 34)); for (let i = 1; i <= n; i++) { const ny = y0 + (y1 - y0) * i / n, nx = x + w * sin(i * 1.7 + sd); p.quadraticCurveTo(x + w * s, (yy + ny) / 2, nx, ny); const d = i % 2 ? 1 : -1, r = 9 + 7 * hash(i + sd); f.moveTo(nx, ny); f.quadraticCurveTo(nx + d * r, ny - r, nx + d * r * 1.7, ny + 2); f.quadraticCurveTo(nx + d * r * 0.7, ny + r * 0.6, nx, ny); yy = ny; s = -s; } };
const leafAt = (p, x, y, a, l, w) => { const c = cos(a), s = sin(a); p.moveTo(x, y); p.quadraticCurveTo(x + c * l * 0.4 + s * w, y + s * l * 0.4 - c * w, x + c * l, y + s * l); p.quadraticCurveTo(x + c * l * 0.4 - s * w, y + s * l * 0.4 + c * w, x, y); };

function scene() {
  const out = [], add = s => (out.push(s), s);
  // ---- 1: a lighthouse; a volcano no bigger than a hill; a gate
  { const s = add(place(-8800, -8480)), b = s.fill('#33204a'), r = s.fill('#8a2c4a'), g = s.fill('#ffdf90'), lf = s.fill('#1d4a3a'), e = s.on('#ffd8c0', 1.2, 0.8), v = s.on(SEAM, 1.2, 0.75), x = -8640, y = -122;
    shape(b, [[x - 46, y], [x - 28, y - 260], [x + 28, y - 260], [x + 46, y]]); shape(e, [[x - 46, y], [x - 28, y - 260], [x + 28, y - 260], [x + 46, y]]); for (const u of [0.14, 0.5]) shape(r, [[x - 46 + 18 * u, y - 260 * u], [x + 46 - 18 * u, y - 260 * u], [x + 46 - 18 * (u + 0.17), y - 260 * (u + 0.17)], [x - 46 + 18 * (u + 0.17), y - 260 * (u + 0.17)]]);
    shape(b, [[x - 40, y - 260], [x + 40, y - 260], [x + 34, y - 272], [x - 34, y - 272]]); shape(e, [[x - 40, y - 260], [x + 40, y - 260], [x + 34, y - 272], [x - 34, y - 272]]); shape(g, [[x - 20, y - 272], [x + 20, y - 272], [x + 20, y - 306], [x - 20, y - 306]]); shape(r, [[x - 27, y - 306], [x + 27, y - 306], [x, y - 336]]); shape(e, [[x - 27, y - 306], [x + 27, y - 306], [x, y - 336]]); ivy(v, lf, x - 30, y, y - 230, 13, 1); ivy(v, lf, x + 24, y, y - 150, 11, 5); }
  { const s = add(place(-8300, -7900)), b = s.fill('#3a1530'), h = s.fill('#ff8a4a'), lf = s.fill('#1d4a3a'), e = s.on('#ff9a70', 1.2, 0.8), v = s.on(SEAM, 1, 0.6), x = -8110, y = -86; const c = [[x - 170, y], [x - 120, y - 50], [x - 78, y - 130], [x - 40, y - 204], [x - 16, y - 196], [x + 14, y - 204], [x + 34, y - 208], [x + 74, y - 128], [x + 130, y - 46], [x + 176, y]]; shape(b, c); shape(e, c); h.moveTo(x - 38, y - 203); h.lineTo(x + 32, y - 206); h.quadraticCurveTo(x + 20, y - 150, x + 26, y - 90); h.quadraticCurveTo(x + 8, y - 120, x + 4, y - 170); h.quadraticCurveTo(x - 10, y - 120, x - 22, y - 100); h.quadraticCurveTo(x - 20, y - 160, x - 38, y - 203); for (const [a, d] of [[-120, 1], [96, 2], [40, 3]]) ivy(v, lf, x + a, y, y - 70, 14, d); }
  { const s = add(place(-7960, -7760)), b = s.fill('#2b2350'), lf = s.fill('#1d4a3a'), e = s.on('#ffd890', 1.2, 0.8), v = s.on(SEAM, 1.1, 0.7), x = -7855, y = -96; const pts = [[x - 80, y], [x - 76, y - 170], [x + 76, y - 178], [x + 80, y - 6], [x + 44, y - 4], [x + 42, y - 128], [x - 42, y - 124], [x - 44, y]]; shape(b, pts); shape(e, pts); shape(b, [[x - 98, y - 170], [x - 84, y - 204], [x + 88, y - 212], [x + 98, y - 178]]); shape(e, [[x - 98, y - 170], [x - 84, y - 204], [x + 88, y - 212], [x + 98, y - 178]]); for (let i = 0; i < 6; i++) { const X = x - 64 + i * 25; e.rect(X, y - 197, 13, 13); } disc(e, x, y - 152, 11); ivy(v, lf, x - 62, y - 206, y - 40, 16, 8); ivy(v, lf, x + 66, y - 210, y - 100, 13, 3); }
  // ---- 2: the obelisk; crystals; snowdrops
  { const s = add(place(-7200, -5700)), b = s.fill('#4a2c40'), gd = s.fill('#ffd070'), ic = s.fill('rgba(110,190,255,0.32)'), lf = s.fill('#1d4a3a'), wh = s.fill('#f4f8ff'), e = s.on('#ffd890', 1.2, 0.85), ie = s.on('#c8f0ff', 1.1, 0.75), v = s.on(SEAM, 1, 0.7), x = -6660, y = -494;
    shape(b, [[x - 24, y + 10], [x - 15, y - 190], [x + 15, y - 190], [x + 24, y - 6]]); shape(e, [[x - 24, y + 10], [x - 15, y - 190], [x + 15, y - 190], [x + 24, y - 6]]); shape(gd, [[x - 15, y - 190], [x + 15, y - 190], [x, y - 218]]); for (let i = 0; i < 6; i++) { const yy = y - 170 + i * 25; if (i % 3 === 0) { e.moveTo(x - 7, yy); e.quadraticCurveTo(x, yy - 8, x + 7, yy); e.quadraticCurveTo(x, yy + 6, x - 7, yy); } else if (i % 3 === 1) { line(e, x, yy + 10, x, yy - 1); disc(e, x, yy - 4, 4); line(e, x - 5, yy + 2, x + 5, yy + 2); } else { e.moveTo(x - 8, yy); e.lineTo(x - 4, yy - 5); e.lineTo(x, yy); e.lineTo(x + 4, yy - 5); e.lineTo(x + 8, yy); } } ivy(v, lf, x - 18, y + 4, y - 110, 9, 2);
    for (const [cx, h, w, l] of [[-7010, 96, 20, -0.2], [-6985, 64, 16, 0.3], [-6830, 120, 24, 0.14], [-6800, 74, 16, -0.3], [-6270, 90, 20, 0.2], [-6120, 74, 18, 0.35], [-5990, 100, 20, 0.1], [-5860, 60, 16, 0.4]]) { const y0 = top(cx) + 12, X = cx + l * h, q = [[cx - w, y0], [X - w * 0.7, y0 - h * 0.72], [X, y0 - h], [X + w * 0.7, y0 - h * 0.76], [cx + w, y0]]; shape(ic, q); shape(ie, q); ie.moveTo(cx + 2, y0); ie.lineTo(X, y0 - h); }
    for (let i = 0; i < 44; i++) { const fx = -7120 + i * 32 + 14 * hash(i), y0 = top(fx), h = 22 + 16 * hash(i + 3), d = hash(i + 8) < 0.5 ? 1 : -1; v.moveTo(fx, y0); v.quadraticCurveTo(fx, y0 - h * 1.2, fx + d * 9, y0 - h); wh.moveTo(fx + d * 9, y0 - h); wh.quadraticCurveTo(fx + d * 9 - 8, y0 - h + 8, fx + d * 9 - 5, y0 - h + 14); wh.lineTo(fx + d * 9, y0 - h + 10); wh.lineTo(fx + d * 9 + 5, y0 - h + 14); wh.quadraticCurveTo(fx + d * 9 + 8, y0 - h + 8, fx + d * 9, y0 - h); } }
  // ---- the windmill's tower
  { const s = add(place(MILL.x - 80, MILL.x + 80)), b = s.fill('#3c2440'), rf = s.fill('#7a3050'), w = s.fill('#ffcf80'), lf = s.fill('#1d4a3a'), e = s.on('#ffd8a8', 1.2, 0.85), v = s.on(SEAM, 1.1, 0.7), { x, y, h } = MILL; const q = [[x - 46, y + 8], [x - 27, y - h + 30], [x + 27, y - h + 30], [x + 46, y + 8]]; shape(b, q); shape(e, q); rf.moveTo(x - 34, y - h + 32); rf.quadraticCurveTo(x - 28, y - h - 24, x, y - h - 30); rf.quadraticCurveTo(x + 28, y - h - 24, x + 34, y - h + 32); rf.closePath(); e.moveTo(x - 34, y - h + 32); e.quadraticCurveTo(x - 28, y - h - 24, x, y - h - 30); e.quadraticCurveTo(x + 28, y - h - 24, x + 34, y - h + 32); e.closePath(); for (const [a, c] of [[-6, -90], [4, -170]]) { w.rect(x + a - 8, y + c, 16, 22); e.rect(x + a - 8, y + c, 16, 22); } w.rect(x - 11, y - 34, 22, 40); ivy(v, lf, x - 38, y, y - 190, 14, 4); ivy(v, lf, x + 34, y, y - 120, 11, 9); }
  // ---- 3: reeds at the pool's edges; stones
  { const s = add(place(-5720, -3860)), g = s.on('#a0e8c0', 1, 0.6), hd = s.fill('#a05a58'); for (const [a, b] of [[-5690, -5440], [-4240, -3900]]) for (let x = a, i = 0; x < b; x += 15, i++) { const h = 70 + 120 * hash(x * 0.13), l = 16 * sin(x); g.moveTo(x, POOL[2]); g.quadraticCurveTo(x + l * 0.2, POOL[2] - h * 0.6, x + l, POOL[2] - h); if (i % 3 === 0) { hd.moveTo(x + l + 4, POOL[2] - h); hd.ellipse(x + l, POOL[2] - h, 4, 15, l * 0.01, 0, PI * 2); } } }
  // ---- 4: the rocket; a factory's arm that waters; a teapot
  { const s = add(place(-3760, -3380)), b = s.fill('#4a4468'), d = s.fill('#322c50'), r = s.fill('#a03c5c'), w = s.fill('#ffd890'), lf = s.fill('#1f5240'), e = s.on('#ffe6e0', 1.4, 0.85), sm = s.on('#c8b8f0', 1, 0.35), v = s.on(SEAM, 1.2, 0.8), x = -3560, y = -222;
    for (const k of [-1, 1]) { const f = [[x + k * 56, y - 210], [x + k * 128, y - 60], [x + k * 122, y + 6], [x + k * 60, y - 40]]; shape(r, f); shape(e, f); }
    const body = p => { p.moveTo(x - 62, y - 30); p.quadraticCurveTo(x - 84, y - 330, x - 48, y - 560); p.quadraticCurveTo(x - 30, y - 650, x - 20, y - 676); p.lineTo(x + 20, y - 676); p.quadraticCurveTo(x + 30, y - 650, x + 48, y - 560); p.quadraticCurveTo(x + 84, y - 330, x + 62, y - 30); p.closePath(); }; body(b); body(e); d.moveTo(x + 10, y - 30); d.quadraticCurveTo(x + 34, y - 330, x + 14, y - 676); d.lineTo(x + 20, y - 676); d.quadraticCurveTo(x + 30, y - 650, x + 48, y - 560); d.quadraticCurveTo(x + 84, y - 330, x + 62, y - 30); d.closePath();
    shape(d, [[x - 40, y - 30], [x + 40, y - 30], [x + 56, y + 8], [x - 56, y + 8]]); shape(e, [[x - 40, y - 30], [x + 40, y - 30], [x + 56, y + 8], [x - 56, y + 8]]); for (const yy of [-120, -240, -470, -590]) { sm.moveTo(x - 70, y + yy); sm.quadraticCurveTo(x, y + yy + 14, x + 70, y + yy); }
    disc(d, x, y - 400, 40); disc(w, x, y - 400, 31); disc(e, x, y - 400, 40); disc(d, x, y - 530, 20); disc(w, x, y - 530, 14); disc(e, x, y - 530, 20); w.rect(x - 60, y - 390 + 4, 0, 0); shape(d, [[x - 68, y - 318], [x - 66, y - 388], [x - 34, y - 392], [x - 34, y - 318]]); shape(w, [[x - 62, y - 320], [x - 60, y - 380], [x - 40, y - 383], [x - 40, y - 320]]);
    ivy(v, lf, x - 58, y, y - 520, 22, 1); ivy(v, lf, x + 50, y - 10, y - 600, 20, 6); ivy(v, lf, x - 10, y - 40, y - 300, 26, 11); ivy(v, lf, x + 96, y, y - 130, 14, 3); }
  { const s = add(place(-3420, -3220)), b = s.fill('#322c50'), e = s.on('#ffd0b0', 1.2, 0.85), lf = s.fill('#1f5240'), v = s.on(SEAM, 1, 0.7), { x } = BREATH, y = -228; shape(b, [[x - 60, y + 6], [x - 36, y - 40], [x + 36, y - 40], [x + 60, y + 6]]); shape(e, [[x - 60, y + 6], [x - 36, y - 40], [x + 36, y - 40], [x + 60, y + 6]]); line(e, x - 47, y - 18, x + 47, y - 18); ivy(v, lf, x + 64, y + 4, y - 60, 10, 2); }
  { const s = add(place(-3040, -2760)), b = s.fill('#5a4030'), pt = s.fill('#4a5a90'), e = s.on('#ffc890', 1.2, 0.85), pe = s.on('#c8d8ff', 1.2, 0.8), gr = s.on(SEAM, 1.2, 0.8), y = -230; shape(b, [[-3036, y], [-3028, y - 26], [-2976, y - 26], [-2968, y]]); shape(e, [[-3036, y], [-3028, y - 26], [-2976, y - 26], [-2968, y]]); const X = -2850, Y = y; pt.moveTo(X - 40, Y); pt.quadraticCurveTo(X - 66, Y - 62, X - 26, Y - 76); pt.lineTo(X + 26, Y - 76); pt.quadraticCurveTo(X + 66, Y - 62, X + 40, Y); pt.closePath(); pe.moveTo(X - 40, Y); pe.quadraticCurveTo(X - 66, Y - 62, X - 26, Y - 76); pe.lineTo(X + 26, Y - 76); pe.quadraticCurveTo(X + 66, Y - 62, X + 40, Y); pe.closePath(); pe.moveTo(X + 52, Y - 26); pe.quadraticCurveTo(X + 78, Y - 36, X + 86, Y - 74); pe.moveTo(X - 52, Y - 20); pe.quadraticCurveTo(X - 92, Y - 34, X - 50, Y - 62); for (let i = 0; i < 5; i++) { gr.moveTo(X - 14 + i * 7, Y - 76); gr.quadraticCurveTo(X - 26 + i * 13, Y - 110, X - 40 + i * 20, Y - 128 - 16 * (i % 2)); } }
  // ---- 5: the great bough, up out of the ground, over, and on across the hollow
  { const s = add(place(-2760, -440)), b = s.fill('#2a1838'), bk = s.on('#d8a0c8', 1, 0.4), e = s.on('#ffd0c0', 1.4, 0.75), lf = s.fill('#225a46'), v = s.on(SEAM, 1.1, 0.7);
    b.moveTo(-2470, -300); b.bezierCurveTo(-2400, -480, -2440, -640, -2360, -780); b.bezierCurveTo(-2300, -880, -2160, -900, -2010, -800); b.bezierCurveTo(-2140, -850, -2260, -820, -2300, -730); b.bezierCurveTo(-2340, -620, -2310, -460, -2330, -300); b.closePath(); e.moveTo(-2470, -330); e.bezierCurveTo(-2400, -480, -2440, -640, -2360, -780); e.bezierCurveTo(-2300, -880, -2160, -900, -2010, -800); e.bezierCurveTo(-2140, -850, -2260, -820, -2300, -730); e.bezierCurveTo(-2340, -620, -2310, -460, -2330, -330); for (const d of [30, 62, 90]) { bk.moveTo(-2470 + d, -330); bk.bezierCurveTo(-2400 + d * 0.8, -480, -2440 + d, -640, -2360 + d * 0.5, -780 + d * 0.4); }
    b.moveTo(-2420, -520); b.quadraticCurveTo(-2520, -600, -2660, -604); b.quadraticCurveTo(-2520, -580, -2400, -470); b.closePath(); e.moveTo(-2420, -520); e.quadraticCurveTo(-2520, -600, -2660, -604);
    for (let i = 0; i < 26; i++) { const u = i / 25, x = -2430 + 420 * u, y = -700 - 170 * sin(PI * min(1, u * 1.15)), a = -PI / 2 + (hash(i) - 0.5) * 2.6; leafAt(lf, x, y, a, 44 + 30 * hash(i + 5), 13); leafAt(v, x, y, a, 44 + 30 * hash(i + 5), 13); }
    // the bridge: the same wood, lying over the hollow
    b.moveTo(-1760, -330); for (const [x, y] of BOUGH) b.lineTo(x, y); b.lineTo(-560, 10); b.lineTo(-690, -86); b.lineTo(-980, -232); b.lineTo(-1310, -298); b.lineTo(-1760, -286); b.closePath(); bk.moveTo(-1740, -304); bk.lineTo(-1300, -311); bk.lineTo(-970, -247); bk.lineTo(-670, -100); e.moveTo(-1700, -288); e.lineTo(-1310, -298); e.lineTo(-980, -232); e.lineTo(-690, -86); for (let i = 0; i < 15; i++) { const x = -1660 + i * 72, y = on1(BOUGH, x) + 22, a = PI / 2 + (hash(i + 30) - 0.5) * 1.4; leafAt(lf, x, y, a, 34 + 22 * hash(i), 10); leafAt(v, x, y, a, 34 + 22 * hash(i), 10); } }
  // ---- grass, and small flowers in it, all the way; more where nothing slides
  for (let x0 = -9600; x0 < -500; x0 += 500) { const s = add(place(x0, x0 + 520)), g = s.on('#8fe0a8', 0.9, 0.5), cs = [['#ff9ad8', '#ffd0f0'], ['#ffe08a', '#fff6d0'], ['#c0a0ff', '#e8dcff']].map(c => [s.fill(c[0]), c[1]]);
    for (let i = 0; i < 38; i++) { const x = x0 + i * 13.2 + 8 * hash(x0 + i); if (x > POOL[0] - 40 && x < POOL[1] || x > -6260 && x < -5700 || x > -520) continue; const y = x > WEND ? on1(BOUGH, x) : top(x); if (y === null) continue; const h = 9 + 22 * hash(x) ** 2, l = 12 * (hash(x + 1) - 0.5); g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.3, y - h * 0.6, x + l, y - h); if (hash(x + 5) < 0.42) { const p = cs[floor(hash(x + 6) * 3)][0], r = 4 + 4 * hash(x + 9); for (let k = 0; k < 5; k++) { const a = k * 1.257 + x; disc(p, x + l + cos(a) * r * 0.75, y - h - 2 + sin(a) * r * 0.75, r * 0.55); } } } }
  return out;
}

/* ================================================================ who lives here
   x, how big, which way, dye; what: stand (its head follows you), sleep, walk (between), pair */
const D = ['#7dffc8', '#ffd98a', '#ff9ad8', '#bfa8ff'], OLD = '#efe2d0', YOUNG = '#a8ffb8';
const FOLK = [
  { x: -8380, s: 0.95, f: 1, d: OLD, what: 'sleep' }, { x: -8000, s: 0.9, f: -1, d: D[1] }, { x: -7930, s: 0.34, f: -1, d: YOUNG, what: 'hop' }, { x: -7560, s: 0.85, f: 1, d: D[3], what: 'walk', w: 150 }, { x: -7200, s: 1, f: -1, d: D[2] },
  { x: -6900, s: 0.8, f: 1, d: D[0], what: 'walk', w: 110 }, { x: -6540, s: 0.9, f: 1, d: OLD }, { x: -6480, s: 0.36, f: -1, d: YOUNG, what: 'hop' },
  { x: -5590, s: 0.9, f: 1, d: D[2], what: 'drink' }, { x: -4860, s: 0.95, f: 1, d: D[1] }, { x: -4790, s: 0.95, f: -1, d: D[3] }, { x: -4825, s: 0.3, f: 1, d: YOUNG, what: 'hop' }, { x: -4010, s: 0.9, f: -1, d: D[0], what: 'drink' },
  { x: -3740, s: 0.85, f: 1, d: D[2] }, { x: -3200, s: 0.92, f: -1, d: D[1], what: 'walk', w: 90 }, { x: -2900, s: 0.4, f: 1, d: YOUNG, what: 'hop' }, { x: -2760, s: 0.95, f: 1, d: OLD, what: 'sleep' },
  { x: -2560, s: 1, f: 1, d: D[0], what: 'up' }, { x: -1980, s: 0.95, f: -1, d: D[2], what: 'up' }, { x: -1860, s: 0.85, f: -1, d: OLD, what: 'up' },
];
const FLY = [[-8300, -620, 900, 0.5, 26], [-6100, -1150, 1300, 0.42, 34], [-4700, -960, 1000, 0.5, 29], [-2900, -1120, 1200, 0.4, 37]];

export function drawWayBack(R, v, L, m) {
  if (v.x0 > -380) return;
  const { ctx } = R, t = R.t, S = L.scene || (L.scene = scene()), see = (a, b) => b > v.x0 && a < v.x1;
  ctx.lineJoin = ctx.lineCap = 'round';
  // a warm low light lying along the ground, all the way
  for (let x = floor(v.x0 / 700) * 700; x < min(v.x1, -900); x += 700) if (x > -9900) lamp(ctx, x + 350, (top(x + 350) ?? -330) - 120, 640, floor(x / 700) % 2 ? ROSE : HONEY, 0.13, 330);
  // ---- the great flowers: the far ones dimmer; each turns a little
  const stems = P(), stemF = P(), lf = P();
  for (const far of [1, 0]) { for (const [x, h, r, k, hue, f] of BLOOMS) { if (f !== far || !see(x - r - 90, x + r + 90)) continue; const y = (top(x) ?? under(x)) + 6, sw = 7 * sin(t * 0.4 + x), X = x + 30 * sin(x) + sw, w = far ? 8 : 6; stems.moveTo(x - w, y); stems.quadraticCurveTo(x - w + 26 * cos(x), y - h * 0.5, X, y - h); stems.moveTo(x + w, y); stems.quadraticCurveTo(x + w + 26 * cos(x), y - h * 0.5, X, y - h); stemF.moveTo(x - w, y); stemF.quadraticCurveTo(x - w + 26 * cos(x), y - h * 0.5, X, y - h); stemF.quadraticCurveTo(x + w + 26 * cos(x), y - h * 0.5, x + w, y); for (const [u, d] of [[0.3, 1], [0.5, -1]]) leafAt(lf, x + 12 * cos(x), y - h * u, d > 0 ? -0.5 : PI + 0.5, r * 0.95, r * 0.2); }
    ctx.globalAlpha = far ? 0.65 : 1; ctx.fillStyle = '#1c3a3a'; ctx.fill(stemF); ctx.fill(lf); ctx.globalAlpha = 1; line1(ctx, stems, SEAM, 1, far ? 0.35 : 0.6); line1(ctx, lf, SEAM, 1, far ? 0.3 : 0.55); 
    for (const [x, h, r, k, hue, f] of BLOOMS) { if (f !== far || !see(x - r - 90, x + r + 90)) continue; const y = (top(x) ?? under(x)) + 6 - h, X = x + 30 * sin(x) + 7 * sin(t * 0.4 + x); if (y > v.y1 + r || y + r < v.y0) continue; lamp(ctx, X, y, r * 1.9, k === 'd' ? HONEY : hue > 310 || hue < 60 ? ROSE : LILA, far ? 0.2 : 0.3); lay(ctx, k === 'o' ? openF(hue) : k === 'c' ? cupF(hue) : downF(), X, k === 'c' ? y + r * 0.8 : y, r, k === 'o' ? 0.12 * sin(t * 0.23 + x) : 0.05 * sin(t * 0.4 + x), far ? 0.72 : 1, k === 'c'); } }
  for (const [x, y, w, sp, T] of FLY) { const u = (t / T + hash(x)) % 1, X = x - w + 2 * w * u; if (see(X - 80, X + 80)) drawFigure(ctx, { x: X, y: y + 60 * sin(u * 9), s: sp, f: 1, dye: D[floor(hash(x) * 4)], pose: 'fly', phase: t * 2.4 + u, alpha: 0.75 * sin(u * PI) ** 0.5, glow: 0.5 }, R.z); }
  for (const s of S) if (see(s.x0, s.x1)) { for (const [c, p] of s.f) { ctx.fillStyle = c; ctx.fill(p); } for (const [p, c, w, k] of s.l) line1(ctx, p, c, w, k); }

  const warm = P(), pale = P(), leaf = P(), rose = P();
  // ---- 1: the flower you came by: it shuts. The lamp goes round; the volcano throws petals
  if (see(-9000, -7700)) {
    const x = -8790, y = -128, shut = ss(0.8, 4.2, L.came), top_ = y - 190; leaf.moveTo(x - 30, y); leaf.quadraticCurveTo(x - 46, y - 100, x, top_); leaf.moveTo(x - 34, y - 60); leaf.quadraticCurveTo(x - 90, y - 110, x - 120, y - 70);
    lamp(ctx, x, top_ - 20, 210, ROSE, 0.55 * (1 - shut) + 0.12); const c = cupF(325); ctx.save(); ctx.translate(x, top_ + 12); ctx.scale(1 - 0.55 * shut, 1 + 0.08 * shut); lay(ctx, c, 0, 0, 120, 0, 1, true); ctx.restore();
    const a = t * 0.7; for (const k of [0, PI]) { const w = cos(a + k); if (abs(w) < 0.05) continue; const X = -8640, Y = -411; ctx.globalCompositeOperation = 'lighter'; const g = ctx.createLinearGradient(X, 0, X + w * 520, 0); g.addColorStop(0, `rgba(255,226,150,${0.34 * abs(w)})`); g.addColorStop(1, 'rgba(255,226,150,0)'); ctx.fillStyle = g; shape_(ctx, [[X, Y - 7], [X + w * 520, Y - 60], [X + w * 520, Y + 60], [X, Y + 7]]); ctx.globalCompositeOperation = 'source-over'; } lamp(ctx, -8640, -411, 80, HONEY, 0.8);
    lamp(ctx, -8110, -290, 150, '#ff8a50', 0.5 + 0.1 * sin(t * 3)); for (let i = 0; i < 22; i++) { const u = (t * 0.22 + hash(i)) % 1, d = (hash(i + 3) - 0.5) * 520, X = -8110 + d * u + 14 * sin(t * 2 + i), Y = -290 - 250 * u * (1.5 - u * 0.6) + 330 * u * u * u * 1.2; ctx.save(); ctx.translate(X, Y); ctx.rotate(t * 1.6 + i); ctx.globalAlpha = min(1, 5 * (1 - u)); ctx.fillStyle = ['#ff9a60', '#ff86c0', '#ffd98a'][i % 3]; ctx.beginPath(); ctx.ellipse(0, 0, 7, 3.4, 0, 0, PI * 2); ctx.fill(); ctx.restore(); } ctx.globalAlpha = 1;
  }
  // ---- 2: the sails, each of them a petal; what the wind has in it
  if (see(MILL.x - 260, MILL.x + 260)) { const { x, y, h } = MILL, Y = y - h + 6; lamp(ctx, x, y - 90, 130, HONEY, 0.35); for (let i = 0; i < 6; i++) lay2(ctx, x, Y, t * 0.9 + i / 6 * PI * 2, 176, i % 2 ? 345 : 20); disc(warm, x, Y, 13); lamp(ctx, x, Y, 60, HONEY, 0.7); }
  if (see(-6700, -5200)) { ctx.globalCompositeOperation = 'lighter'; const p = P(); for (let i = 0; i < 26; i++) { const u = (t * (0.22 + 0.08 * hash(i)) + hash(i + 5)) % 1, X = -6480 + 1240 * u, Y = -1080 + 440 * hash(i + 9) + 40 * sin(u * 7 + i); p.moveTo(X, Y); p.quadraticCurveTo(X - 40, Y + 5 * sin(i), X - 60 - 50 * hash(i), Y - 4); } ctx.strokeStyle = 'rgba(255,236,214,0.3)'; ctx.lineWidth = 1.6; ctx.stroke(p); ctx.fillStyle = 'rgba(255,244,226,0.85)'; for (let i = 0; i < 12; i++) { const u = (t * 0.16 + hash(i + 50)) % 1; disc_(ctx, -6460 + 1300 * u, -1040 + 520 * hash(i + 60) + 60 * u + 20 * sin(t + i), 2.6); } ctx.globalCompositeOperation = 'source-over'; }
  // ---- 3: lanterns let go over the water, going up slowly
  if (see(-5700, -3850)) for (let i = 0; i < 9; i++) { const u = (t * 0.018 + hash(i + 70)) % 1, X = -5560 + 185 * i + 26 * sin(t * 0.3 + i), Y = POOL[2] - 60 - 900 * u, a = min(1, 8 * u) * (1 - u); lamp(ctx, X, Y, 74, '#ff9050', 0.6 * a); ctx.globalAlpha = a; ctx.fillStyle = '#ffb870'; ctx.beginPath(); ctx.moveTo(X - 11, Y + 14); ctx.quadraticCurveTo(X - 18, Y - 14, X, Y - 18); ctx.quadraticCurveTo(X + 18, Y - 14, X + 11, Y + 14); ctx.fill(); ctx.globalAlpha = 1; }
  // ---- 4: its windows; the breath; an arm, kept on: it waters
  if (see(-3800, -2700)) {
    lamp(ctx, -3560, -622, 110, HONEY, 0.6); lamp(ctx, -3560, -752, 60, HONEY, 0.5); lamp(ctx, -3611, -575, 90, HONEY, 0.55); lamp(ctx, -3560, -960, 150, HONEY, 0.55 + 0.1 * sin(t * 2)); disc(warm, -3528, -948, 7); line(warm, -3528, -941, -3524, -905);
    lamp(ctx, BREATH.x, -270, 130, '#ff9a60', 0.6 + 0.1 * sin(t * 5)); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createLinearGradient(0, -240, 0, BREATH.y1); g.addColorStop(0, 'rgba(255,190,120,0.24)'); g.addColorStop(1, 'rgba(255,160,210,0)'); ctx.fillStyle = g; for (const w of [46, 34, 20, 9]) { ctx.globalAlpha = 0.34; ctx.fillRect(BREATH.x - w, BREATH.y1, w * 2, -240 - BREATH.y1); } ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 26; i++) { const u = (t * 0.4 + hash(i)) % 1, X = BREATH.x + 52 * (hash(i + 4) - 0.5) * 2 * (0.5 + u * 0.5) + 10 * sin(t * 3 + i), Y = -270 - 760 * u; ctx.globalAlpha = 1 - u; ctx.fillStyle = ['#ffd98a', '#ff9ad8', '#fff2dc'][i % 3]; ctx.beginPath(); ctx.ellipse(X, Y, 3.2, 7, sin(t * 3 + i), 0, PI * 2); ctx.fill(); } ctx.globalAlpha = 1;
    const a = 0.25 * sin(t * 0.8), ex = -3002 + 30 * sin(a), ey = -350, hx = ex + 74 * cos(-0.5 + a), hy = ey + 74 * sin(-0.5 + a) + 34; for (const [x0, y0, x1, y1] of [[-3002, -256, ex, ey], [ex, ey, hx, hy]]) { ctx.strokeStyle = '#6a4a34'; ctx.lineWidth = 15; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); line(warm, x0 - 7, y0, x1 - 6, y1); line(warm, x0 + 7, y0, x1 + 6, y1); } disc(warm, ex, ey, 9); shape(pale, [[hx - 12, hy], [hx + 14, hy], [hx + 12, hy + 24], [hx - 10, hy + 24]]); line(pale, hx + 14, hy + 16, hx + 34, hy); ctx.fillStyle = '#bfe4ff'; for (let i = 0; i < 9; i++) { const u = (t * 1.3 + i / 9) % 1; ctx.globalAlpha = 0.8 * (1 - u); ctx.fillRect(hx + 34 + 26 * u, hy + 2 + 90 * u * u, 2, 6); } ctx.globalAlpha = 1;
  }
  // ---- the web, with the dew on it
  { const s = L.springs[2]; if (see(s.x - 330, s.x + 330)) { const p = P(), q = P(), y = s.y0, sag = s.cy - y, A = [[-3500, -800], [-3290, -960], [-3110, -900], [-2900, -930], [-2700, -600], [-2920, -470], [-3110, -420], [-3320, -470]]; const cx = s.x, cy = y + sag; for (const [ax, ay] of A) line(p, cx, cy, ax, ay); for (let r = 1; r <= 7; r++) A.forEach(([ax, ay], i) => { const [bx, by] = A[(i + 1) % 8], u = 0.1 + r * 0.085, x0 = cx + (ax - cx) * u, y0 = cy + (ay - cy) * u, x1 = cx + (bx - cx) * u, y1 = cy + (by - cy) * u; p.moveTo(x0, y0); p.quadraticCurveTo((x0 + x1) / 2 * 0.94 + cx * 0.06, (y0 + y1) / 2 * 0.94 + cy * 0.06, x1, y1); if (r % 2) disc(q, x0, y0, 2.6); disc(q, (x0 + x1) / 2 * 0.95 + cx * 0.05, (y0 + y1) / 2 * 0.95 + cy * 0.05, 1.7); }); line1(ctx, p, '#dfe8ff', 0.8, 0.45 + 0.5 * s.kick); ctx.fillStyle = `rgba(255,240,216,${0.8 + 0.2 * sin(t * 3)})`; ctx.fill(q); } }
  // ---- 5: the egg case, hung by its thread, and what comes down out of it
  if (see(-2400, -1900)) { const h = L.hatchT, x = CASE.x + 5 * sin(t * 0.6), y = CASE.y, k = h < 0 ? 0 : ss(0, 0.6, h), c = P(); line(pale, x, y - 70, CASE.x - 10, -845); c.moveTo(x, y - 74); c.bezierCurveTo(x + 56, y - 60, x + 54, y + 40, x + 14, y + 62); c.lineTo(x - 14, y + 62); c.bezierCurveTo(x - 54, y + 40, x - 56, y - 60, x, y - 74); lamp(ctx, x, y, 210, HONEY, 0.45 + 0.35 * k + 0.12 * sin(t * (h < 0 ? 4 : 1.5))); ctx.fillStyle = '#a8683c'; ctx.fill(c); for (let i = 0; i < 7; i++) { const yy = y - 50 + i * 16, w = 40 * sin(PI * (i + 1.6) / 9.2); warm.moveTo(x - w, yy); warm.quadraticCurveTo(x, yy + 11, x + w, yy); } for (let i = 0; i < 5; i++) lamp(ctx, x - 20 + 10 * i, y - 30 + 22 * (i % 3), 16, '#e8ff9a', 0.5 + 0.4 * sin(t * 2 + i * 2)); line1(ctx, c, '#ffd8a8', 1.4, 0.9); }
  // ---- who lives here
  for (const q of FOLK) {
    let x = q.x, f = q.f, pose = 'stand', ph = 0; if (q.what === 'walk') { const a = t * 0.24 + hash(q.x) * 6; x += q.w * sin(a); f = cos(a) > 0 ? 1 : -1; pose = abs(cos(a)) > 0.25 ? 'walk' : 'stand'; ph = x / 60 * f; } if (!see(x - 120, x + 120)) continue;
    let y = (top(x) ?? 0) + 1, look = max(-1, min(1, (m.pos.x - x) * f / 260)), rise = 0.12 + 0.12 * sin(t * 0.9 + q.x);
    if (q.what === 'sleep') { look = -1; rise = 0.1 * sin(t * 0.9); } else if (q.what === 'drink') look = sin(t * 0.5 + q.x) > 0.2 ? -1 : look; else if (q.what === 'hop') { y -= 26 * max(0, sin(t * 3.1 + q.x)); if (abs(m.pos.x - x) < 300) f = sign(m.pos.x - x) || 1; } else if (q.what === 'up') { if (L.hatchT < 6) look = 0.9; rise = 0.5; }
    drawFigure(ctx, { x, y, s: q.s, f, dye: q.d, pose, phase: ph, look, rise, glow: 0.55 }, R.z);
  }
  if (see(-3700, -3450)) drawFigure(ctx, { x: -3590, y: -905, s: 0.8, f: 1, dye: OLD, look: max(-1, min(1, (m.pos.x + 3590) / 260)), rise: 0.1 * sin(t), glow: 0.7 }, R.z);
  line1(ctx, warm, '#ffc890', 1.1, 0.85); line1(ctx, pale, '#f0e8ff', 1, 0.75); line1(ctx, leaf, SEAM, 1.3, 0.75);
}
const shape_ = (ctx, pts) => { ctx.beginPath(); ctx.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) ctx.lineTo(...pts[i]); ctx.closePath(); ctx.fill(); };
const disc_ = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, PI * 2); ctx.fill(); };
const one = hue => pic('p' + hue, 260, 100, k => petal(k, 4, 50, 0, 250, 44, hue, 60));
const lay2 = (ctx, x, y, a, l, hue) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.drawImage(one(hue), 0, -l * 0.19, l, l * 0.38); ctx.restore(); };

export function drawWayMid(R, v, L) {
  if (v.x0 > -380) return;
  const { ctx } = R, t = R.t, see = (a, b) => b > v.x0 && a < v.x1, treads = P(), veins = P(), body = P();
  // ---- the leaves and boughs of the high way: broad, lit along the top
  const pad = (x0, x1, y, stem) => { const c = (x0 + x1) / 2; body.moveTo(x0 - 26, y - 8); body.quadraticCurveTo(x0, y + 2, x0 + 14, y); body.lineTo(x1 - 14, y); body.quadraticCurveTo(x1, y + 2, x1 + 30, y - 12); body.quadraticCurveTo(x1 - 10, y + 34, c, y + 30); body.quadraticCurveTo(x0 + 8, y + 32, x0 - 26, y - 8); line(treads, x0 + 6, y, x1 - 6, y); for (let i = -3; i <= 3; i++) { veins.moveTo(c, y + 28); veins.quadraticCurveTo(c + i * 14, y + 12, c + i * 24, y + 3); } if (stem !== null) { veins.moveTo(c, y + 28); veins.quadraticCurveTo(c + 20, (y + stem) / 2, c - 10, stem); veins.moveTo(c + 7, y + 28); veins.quadraticCurveTo(c + 28, (y + stem) / 2, c, stem); } };
  for (const [x0, x1, y] of DECKS) if (see(x0 - 40, x1 + 40)) pad(x0, x1, y, x0 < -6500 ? top((x0 + x1) / 2 - 10) : null);
  if (see(LOTUS[0] - 80, LOTUS[1] + 80)) { const x = (LOTUS[0] + LOTUS[1]) / 2; veins.moveTo(x - 6, LOTUS[2] + 28); veins.quadraticCurveTo(x + 20, -300, x - 4, POOL[2]); veins.moveTo(x + 6, LOTUS[2] + 28); veins.quadraticCurveTo(x + 32, -300, x + 8, POOL[2]); lamp(ctx, x, LOTUS[2] - 20, 170, ROSE, 0.4); lay(ctx, cupF(300), x, LOTUS[2] + 20, 104, 0, 0.95, true); }
  ctx.fillStyle = '#1f5a48'; ctx.fill(body); line1(ctx, veins, SEAM, 1, 0.6); line1(ctx, body, SEAM, 1.1, 0.7); glow(ctx, treads, '#ffe6a0', '#fffbe8', 1.8, 1);
  // the bough over the hollow, lit where it is walked
  if (see(BOUGH[0][0], BOUGH[4][0])) { const p = P(); BOUGH.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); glow(ctx, p, '#ffe6a0', '#fffbe8', 1.6, 0.9); }
  // ---- the lilies: five petals behind you, and as you sit they come up round you
  for (const s of L.springs) { if (s.kind === 'web' || !see(s.x - 220, s.x + 220)) continue; const y = s.cy + 12, k = s.fold, st = P(); st.moveTo(s.x - 5, y + 10); st.lineTo(s.x - 8, (top(s.x) ?? POOL[2]) + 4); st.moveTo(s.x + 5, y + 10); st.lineTo(s.x + 8, (top(s.x) ?? POOL[2]) + 4); line1(ctx, st, SEAM, 1.4, 0.75); lamp(ctx, s.x, y - 40, 190, s.hue > 300 ? ROSE : LILA, 0.4 + 0.35 * k + 0.4 * s.kick); for (const i of [-4, 4, -3, 3, -2, 2, -1, 1, 0]) lay2(ctx, s.x, y, -PI / 2 + i * (0.36 - 0.2 * k + 0.05 * s.kick * sin(t * 30)), 150 + 12 * k, s.hue + 6 * (i & 1)); const e = P(); e.moveTo(s.x - s.half, s.cy); e.lineTo(s.x + s.half, s.cy); glow(ctx, e, '#ffe6a0', '#fffbe8', 1.8, 1); }
  { const s = L.springs[2]; if (see(s.x - 100, s.x + 100)) { const e = P(); e.moveTo(s.x - s.half, s.cy); e.quadraticCurveTo(s.x, s.cy + 5, s.x + s.half, s.cy); glow(ctx, e, '#e6f2ff', '#ffffff', 2, 1); lamp(ctx, s.x, s.cy, 130, ICE, 0.35 + 0.4 * s.kick, 50); } }
  // ---- the pods: a wing, turning, a seed under it; a flat place on the wing's shoulder
  for (const s of L.pods) { if (!see(s.x - 160, s.x + 160)) continue; const a = min(1, s.u * 14, (1 - s.u) * 14), sp = cos(L.clk * 5 + s.i), p = P(); ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a); ctx.globalAlpha = a; for (const k of [1, -1]) { ctx.save(); ctx.scale(k * (0.55 + 0.45 * abs(sp)), 1); ctx.rotate(-0.2); ctx.globalAlpha = a * 0.92; ctx.drawImage(one(28), 6, -34, 150, 58); ctx.restore(); } ctx.globalAlpha = a; ctx.fillStyle = '#8a4a2c'; ctx.beginPath(); ctx.ellipse(0, 26, 14, 21, 0, 0, PI * 2); ctx.fill(); ctx.restore(); const c = cos(s.a), n = sin(s.a); p.moveTo(s.x - 58 * c, s.y - 58 * n); p.lineTo(s.x + 58 * c, s.y + 58 * n); lamp(ctx, s.x, s.y, 120, HONEY, 0.4 * a, 60); glow(ctx, p, '#ffe6a0', '#fffbe8', 1.8, a); ctx.globalAlpha = 1; }
  // ---- the young: down on threads; then after you
  if (L.hatchT >= 0) { const th = P(); for (const q of L.young) { if (q.st === 'in' || !see(q.x - 40, q.x + 40)) continue; if (q.st === 'down') { line(th, q.x, q.y - 14, CASE.x + 8 * sin(q.ph), CASE.y + 60); } drawFigure(ctx, { x: q.x, y: q.y, s: q.s, f: q.f, dye: YOUNG, pose: q.walk ? 'walk' : 'stand', phase: q.x / 14 * q.f, look: 0.5, rise: 0.4, glow: 1 }, R.z); } line1(ctx, th, '#ffffff', 0.7, 0.4); }
}

/* Over the ground: the pool, with the sky and both suns in it, and whoever stands on it; and the ice. */
export function drawWayFront(R, v, L, m) {
  if (v.x0 > POOL[1] + 40 && v.x0 > -500) return;
  const { ctx } = R, t = R.t, [x0, x1, y] = POOL, see = (a, b) => b > v.x0 && a < v.x1;
  if (see(x0, x1)) {
    const a = max(x0, v.x0), b = min(x1, v.x1), Wd = ctx.canvas.width, Ht = ctx.canvas.height, bot = max(y + 60, min(y + 620, v.y1)), D = bot - y;
    ctx.save(); const cl = P(); cl.moveTo(x0, y); cl.lineTo(x1, y); cl.quadraticCurveTo(x1 - 40, y + 330, x1 - 260, y + 640); cl.lineTo(x0 + 260, y + 640); cl.quadraticCurveTo(x0 + 40, y + 330, x0, y); ctx.clip(cl);
    const g = ctx.createLinearGradient(0, y, 0, y + 420); g.addColorStop(0, '#f0a878'); g.addColorStop(0.12, '#c4607a'); g.addColorStop(0.4, '#5a2a78'); g.addColorStop(1, '#12062c'); ctx.fillStyle = g; ctx.fillRect(a, y, b - a, D);
    // the flowers of the far bank, upside down in it
    for (const [x, h, r, k, hue, f] of BLOOMS) { if (k === 'c' || x < x0 - 60 || x > x1 + 60 || !see(x - r, x + r)) continue; ctx.save(); ctx.translate(x + 30 * sin(x) + 7 * sin(t * 0.4 + x), y + h * 0.42); ctx.scale(1, -0.5); ctx.globalAlpha = 0.34; const c = k === 'o' ? openF(hue) : downF(); ctx.drawImage(c, -r, -r, r * 2, r * 2); ctx.restore(); }
    // both suns: each a disc drawn out into a long road of light, broken by the water
    ctx.globalCompositeOperation = 'lighter';
    for (const [fx, r, col, sd] of [[0.66, 0.1, '255,214,130', 1], [0.8, 0.042, '255,170,220', 7]]) { const X = (Wd * fx - Wd / 2) / R.z + R.cam.x, rr = Ht * r / R.z; const gg = ctx.createRadialGradient(X, y + rr * 0.9, 0, X, y + rr * 0.9, rr * 4); gg.addColorStop(0, `rgba(${col},0.55)`); gg.addColorStop(0.25, `rgba(${col},0.26)`); gg.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = gg; ctx.fillRect(X - rr * 4, y, rr * 8, rr * 5); ctx.fillStyle = `rgba(${col},0.85)`; ctx.beginPath(); for (let i = 0; i < 26; i++) { const yy = y + 4 + i * i * 0.55 + i * 5, w = rr * (0.96 - i * 0.022) * (0.62 + 0.38 * sin(t * 1.7 + i * 2.1 + sd)), o = 12 * sin(t * 1.1 + i * 1.3 + sd) * (i / 12); ctx.rect(X - w + o, yy, w * 2, max(1.6, 5.5 - i * 0.15)); } ctx.globalAlpha = 0.6; ctx.fill(); ctx.globalAlpha = 1; }
    // lights going about under it, slowly
    for (let i = 0; i < 9; i++) { const X = x0 + 160 + (x1 - x0 - 320) * ((hash(i) + t * 0.006 * (1 + hash(i + 3)) * (i % 2 ? 1 : -1) + 10) % 1), Y = y + 110 + 190 * hash(i + 7) + 14 * sin(t * 0.7 + i); if (see(X - 50, X + 50)) { ctx.globalAlpha = 0.5; ctx.drawImage(soft(i % 3 ? '#7ad0ff' : HONEY), X - 38, Y - 38, 76, 76); ctx.globalAlpha = 0.8; ctx.fillStyle = '#e8fbff'; ctx.beginPath(); ctx.ellipse(X, Y, 8, 3.4, 0, 0, PI * 2); ctx.fill(); } } ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,236,220,0.2)'; ctx.lineWidth = 1.2; ctx.beginPath(); for (let i = 0; i < 40; i++) { const Y = y + 8 + 9 * (i % 14) + (i % 14) ** 1.7, X = x0 + 40 + (x1 - x0 - 120) * hash(i + 20) + 20 * sin(t * 0.5 + i), w = 26 + 60 * hash(i + 31); ctx.moveTo(X, Y); ctx.lineTo(X + w, Y); } ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    // you, and them, upside down
    const mir = (o) => { ctx.save(); ctx.translate(0, y * 2 + 3); ctx.scale(1, -1); drawFigure(ctx, o, R.z); ctx.restore(); };
    for (const q of FOLK) if (q.x > x0 && q.x < x1 && !q.w && see(q.x - 90, q.x + 90)) mir({ x: q.x, y: y, s: q.s, f: q.f, dye: q.d, alpha: 0.4, look: 0 });
    if (m.pos.x > x0 - 60 && m.pos.x < x1 + 60 && m.state !== 'dead') { const h = y - 24 - m.pos.y; mir({ x: m.pos.x, y: m.state === 'ground' && h < 10 ? y : m.pos.y + 10, s: 1, f: m.facing || 1, dye: null, pose: m.state === 'ground' ? abs(m.vel.x) > 30 ? 'walk' : 'stand' : 'fly', phase: m.state === 'ground' ? m.pos.x / 60 : t * 3, alpha: 0.5 * max(0.25, 1 - h / 700) }); }
    ctx.restore();
    // pads lying on it; the light along its top; the rings
    const pads = P(), pe = P(), lot = []; for (let i = 0; i < 15; i++) { const X = x0 + 150 + i * 104 + 40 * hash(i), w = 26 + 26 * hash(i + 2), Y = y + 5 + 2 * sin(t * 0.8 + i); if (!see(X - 60, X + 60)) continue; pads.moveTo(X + w, Y); pads.ellipse(X, Y, w, 5.5, 0, 0.25, PI * 2); if (i % 4 === 1) lot.push([X, Y, 292 + 30 * (i % 3)]); } ctx.fillStyle = '#1f6a50'; ctx.fill(pads); line1(ctx, pads, SEAM, 0.9, 0.7); for (const [X, Y, h] of lot) { lamp(ctx, X, Y - 12, 50, ROSE, 0.4); for (const i of [-3, 3, -2, 2, -1, 1, 0]) lay2(ctx, X, Y, -PI / 2 + i * 0.36, 34, h === 292 ? 300 : 330); }
    const rg = P(); for (const r of L.rings) for (const d of [0, 0.25]) { const u = r.t / 2 - d; if (u <= 0) continue; const q = 8 + 130 * u; rg.moveTo(r.x + q, r.y + 3); rg.ellipse(r.x, r.y + 3, q, q * 0.13, 0, 0, PI * 2); } ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,240,226,0.4)'; ctx.lineWidth = 1.5; ctx.stroke(rg); ctx.globalCompositeOperation = 'source-over';
    line(pe, a, y, b, y); glow(ctx, pe, '#ffe0c0', '#ffffff', 1.4, 0.95);
  }
  // ---- the ice: thick, blue, lit from inside; its face a line you could cut yourself on
  if (see(-7170, -5700)) {
    const q = P(), e = P(), f = P(), X = [-7150, -6560, -6330, -6240, -5760, -5700]; q.moveTo(-7170, -165); for (const x of X) q.lineTo(x, top(x)); q.lineTo(-5690, -90); q.lineTo(-5900, 30); q.lineTo(-6300, -190); q.lineTo(-6600, -230); q.lineTo(-7000, -60); q.closePath();
    const g = ctx.createLinearGradient(0, -575, 0, 20); g.addColorStop(0, 'rgba(206,242,255,0.86)'); g.addColorStop(0.22, 'rgba(96,170,240,0.78)'); g.addColorStop(0.7, 'rgba(50,60,150,0.62)'); g.addColorStop(1, 'rgba(24,12,60,0)'); ctx.fillStyle = g; ctx.fill(q);
    X.forEach((x, i) => i ? e.lineTo(x, top(x)) : e.moveTo(x, top(x))); for (let i = 0; i < 22; i++) { const x = -7100 + i * 64 + 30 * hash(i), y0 = top(x); if (y0 === null) continue; const l = 50 + 130 * hash(i + 2); f.moveTo(x, y0 + 4); f.lineTo(x + 24 * (hash(i + 5) - 0.5) - 16, y0 + l * 0.5); f.lineTo(x + 60 * (hash(i + 8) - 0.4), y0 + l); }
    line1(ctx, f, '#e8faff', 0.9, 0.4); glow(ctx, e, '#c8f0ff', '#ffffff', 1.8, 1); const u = (t * 0.12) % 1, sx = -7150 + 1500 * u, sy = top(sx); if (sy !== null) lamp(ctx, sx, sy, 90, '#ffffff', 0.5 * sin(u * PI), 26);
    if (L.slide.on) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(230,250,255,0.6)'; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i < 5; i++) { ctx.moveTo(m.pos.x - 20 - i * 12, m.pos.y - 26 + i * 9); ctx.lineTo(m.pos.x - 80 - i * 20, m.pos.y - 76 + i * 9); } ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; }
  }
  // ---- petals coming down, everywhere, slowly
  for (let i = 0; i < 26; i++) { const w = v.x1 - v.x0, h = v.y1 - v.y0, X = v.x0 + (((hash(i) * w - v.x0 * 1 + t * (14 + 20 * hash(i + 3))) % w) + w) % w, Y = v.y0 + (((hash(i + 7) * h - v.y0 + t * (22 + 18 * hash(i + 5))) % h) + h) % h; if (X > -1200) continue; ctx.save(); ctx.translate(X + 12 * sin(t + i), Y); ctx.rotate(t * 0.8 + i); ctx.scale(1, 0.4 + 0.5 * abs(sin(t * 1.3 + i))); ctx.globalAlpha = 0.75; ctx.fillStyle = ['#ffb0dc', '#ffd8a0', '#d8c0ff'][i % 3]; ctx.beginPath(); ctx.ellipse(0, 0, 6, 3.6, 0, 0, PI * 2); ctx.fill(); ctx.restore(); } ctx.globalAlpha = 1;
}
