/*
 * The coast above THE DEEP (deep.js): the way down to the sea, by moonlight and lamplight.
 * World x -8,400 to -380; the tide pool's shore goes on from there. Heights here are over
 * the sea's level (H, up), and everything is at Y(H).
 *
 *   1  the light       -8,400 to -6,040, on the headland. LOW the cliff path; MIDDLE the
 *                      keeper's roof, and his hoist up the tower; HIGH the gallery, and the
 *                      moths out along the beam
 *   2  the wreck       -6,040 to -4,560, on the sand. What the light falls on comes back
 *                      while it falls on it: twice a minute and more she is a whole ship. LOW
 *                      the sand; MIDDLE her ribs, the bow, the rock's own stair; HIGH her
 *                      yards, while they are there
 *   3  the blowhole    -4,560 to -2,700. LOW through the rock, by two lit pools: the rule (a
 *                      breath of air) where it cannot hurt; the second pool draws down, and
 *                      goes up through the roof with whatever is in it. HIGH the rock's back
 *   4  the bones       -2,700 to -380: a whale's, over a road the tide covers and uncovers.
 *                      LOW the road, wet or dry; MIDDLE a hermit crab's back, or a seal's
 *                      temper; HIGH the spine, end to end, and the flying fish over it
 *
 * Nothing here drowns you. Water on this side is the sea's own (coast.level, for deep.js):
 * you are in the bubble in it, and out of it again in a few steps.
 */
import { makeMover } from '../traps.js';
import { makeBug } from '../bugs.js';
import { glow, poly } from '../draw.js';
import { drawFigure } from '../figure.js';
import { strataUnder } from '../strata.js';
const { sin, cos, abs, max, min, floor, PI, hypot, exp } = Math;
const hash = n => { const s = sin(n * 127.1 + 11.7) * 43758.5453; return s - floor(s); };
const ss = u => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
const mix = (a, b, u) => a + (b - a) * u;
const line = (p, x0, y0, x1, y1) => { p.moveTo(x0, y0); p.lineTo(x1, y1); };
const CYAN = '#5ff2ff', VIO = '#b49cff', PALE = '#eaffff', GOLD = '#ffcf7a', GOLDC = '#fff6d8', BONE = '#d8e6ff', PINK = '#ff9ad8', WOOD = '#8fa0d8';

const SEA = -2600, Y = h => SEA - h;
export const COAST0 = -8400;
// the ground, shore path to tide pool: one line, walked end to end (the cave's floor is part of it)
const H = [[-9600, 430], [-8900, 470], [-8400, 462], [-8120, 474], [-7860, 520], [-7660, 556], [-7180, 556], [-6990, 535], [-6890, 430], [-6680, 412], [-6590, 285], [-6440, 266], [-6330, 112], [-6180, 94], [-6040, -60], [-5900, -118], [-5560, -138], [-5100, -146], [-4800, -128], [-4560, -92], [-4300, -88],
  [-4220, -98], [-4150, -290], [-3960, -300], [-3790, -100], [-3640, -84], [-3560, -88], [-3490, -98], [-3430, -300], [-3250, -306], [-3110, -100], [-2900, -70], [-2700, -66],
  [-2560, -100], [-2420, -172], [-1650, -178], [-1550, -400], [-1350, -408], [-1190, -178], [-860, -170], [-700, -24], [-540, 28], [-380, 40]];
export const COAST = H.map(([x, h]) => [x, Y(h)]);
const at = (P, x) => { if (x <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const [ax, ay] = P[i - 1], [bx, by] = P[i]; return ay + (by - ay) * (x - ax) / (bx - ax); } return P[P.length - 1][1]; };
export const coastY = x => at(COAST, x);
// the rock over the cave: two pieces, a shaft between them; each its top and its underside
const ROCK = [
  { top: [[-4470, 470], [-4400, 510], [-4180, 568], [-3800, 628], [-3560, 640], [-3420, 604]], low: [[-4470, 262], [-4300, 214], [-4060, 262], [-3800, 206], [-3580, 250], [-3420, 300]] },
  { top: [[-3270, 598], [-3120, 566], [-2990, 500], [-2860, 392], [-2740, 330]], low: [[-3270, 300], [-3130, 232], [-2980, 196], [-2850, 206], [-2740, 176]] },
].map(r => ({ x0: r.top[0][0], x1: r.top[r.top.length - 1][0], top: r.top.map(([x, h]) => [x, Y(h)]), low: r.low.map(([x, h]) => [x, Y(h)]) }));
const HEAD = 26;
const LAMP = { x: -7480, y: Y(1128), T: 12, reach: 2650 }, HOIST = { x: -7622, r: 34, y0: Y(574), y1: Y(1058), T: 11 };
const COT = { x0: -8030, x1: -7790, base: 508, eave: 610, ridge: 690 };
const POOLS = [{ x0: -4216, x1: -3802, h: -114 }, { x0: -3486, x1: -3122, h: -114 }], BLOW = { x: -3345, T: 7.5, draw: 4.4, go: 5.9, end: 6.9 };
const BAY = { x0: -2560, x1: -700, lo: -262, hi: -78, T: 27 };
// the ship: her keel in the sand, her stern to the light; what is left of her, and what comes back
const SHIP = { x0: -5870, x1: -5030, nest: [-5560, 748] };
const REAL = [[-5800, -5700, -24], [-5610, -5510, 34], [-5410, -5310, 62], [-5190, -5050, 112]], STAIR = [[-4900, -4790, 176], [-4730, -4630, 290], [-4590, -4500, 392]];
const GHOST = [[-5856, -5660, 214], [-5650, -5190, 128], [-5700, -5420, 392], [-5660, -5460, 602], [-5600, -5520, SHIP.nest[1]], [-5420, -5180, 350], [-5390, -5210, 540], [-5180, -5046, 196]];
const SEAL = { x: -1445, h: -118, w: 56 };
const SPINE = [[[-2330, -96], [-2210, -20], [-2060, 72], [-1870, 158], [-1680, 204], [-1505, 216]], [[-1385, 214], [-1250, 192], [-1120, 150], [-1050, 158], [-970, 196], [-860, 176], [-770, 96], [-716, 30]]];
const CRABS = { n: 3, x0: -2400, x1: -800, v: 215 };

export function buildCoast() {
  const deck = (pts, o) => Object.assign(pts.map(([x, h]) => [x, Y(h)]), { cloud: true, paved: true, low: true, under: 14 }, o), polys = [];
  const D = (pts, o) => { const p = deck(pts, o); polys.push(p); return p; };
  D([[COT.x0 - 18, COT.eave - 6], [(COT.x0 + COT.x1) / 2, COT.ridge], [COT.x1 + 18, COT.eave - 6]]);
  const gallery = D([[-7576, 1058], [-7384, 1058]]);
  D([[-6800, 452], [-6770, 474], [-6715, 474], [-6684, 450]]);                                   // a boat, keel up
  for (const [a, b, h] of [...REAL, ...STAIR]) D([[a, h - 5], [a + 14, h], [b - 14, h], [b, h - 5]]);
  const ghost = GHOST.map(([a, b, h]) => D([[a, h], [b, h]]));
  for (const r of ROCK) polys.push(Object.assign(r.top.map(q => q.slice()), { cloud: true, paved: true, under: 200 }));
  const seal = D([[SEAL.x - SEAL.w, SEAL.h + 26], [SEAL.x - 10, SEAL.h + 40], [SEAL.x + SEAL.w, SEAL.h + 28]]), spine = SPINE.map(s => D(s, { low: false }));

  const C = {
    polys, coastY, gallery, ghosts: ghost, crabs: [], fish: [], moths: [], petrels: [],
    light: { c: 0, s: 1, k: 0, solid: false }, hoist: { u: 0, top: false }, pool: [POOLS[0].h, POOLS[1].h], blow: { p: 0, k: 0, hit: 0 }, tide: BAY.lo, sealT: 9, bones: [], now: 0,
    vents: [{ x: -4055, y: coastY(-4055) }, { x: -2360, y: coastY(-2360) }, { x: -1385, y: coastY(-1385) }],
    checkpoints: [[-8200, coastY(-8200)], [-6250, coastY(-6250)], [-4700, coastY(-4700)], [-2680, coastY(-2680)]].map(([x, y]) => ({ x, y })),
    hints: [
      { x: -8010, y: Y(860), title: 'THE COAST', line: 'the light goes round · all night, for anyone' },
      { x: -6180, y: Y(330), title: 'WHAT THE LIGHT REMEMBERS', line: 'she is whole while it is on her · and will hold you' },
      { x: -4440, y: Y(90), title: 'THE SEA CAVE', line: 'walk in: the ring round you is your breath · it comes back at the top' },
      { x: -2500, y: Y(150), title: 'THE TIDE ROAD', line: 'the sea covers it and uncovers it · a hermit crab goes your way' },
    ],
    secrets: [
      { id: 'log', x: -7440, y: Y(1088), r: 50, title: "THE KEEPER'S LOG", line: 'last entry: a light under the water, going down · not one of ours' },
      { id: 'nest', x: SHIP.nest[0], y: Y(SHIP.nest[1] + 34), r: 60, title: "THE CROW'S NEST", line: 'cut in the rail: SAW IT AGAIN. GREEN. IT WAVED' },
    ],
    ground: null,
    hang(b) {
      const { add, bugs } = b, H0 = HOIST;
      this.hoistPl = add(makeMover(H0.r, t => { const q = ((t / H0.T) % 1 + 1) % 1, u = q < 0.08 ? 0 : q < 0.46 ? ss((q - 0.08) / 0.38) : q < 0.62 ? 1 : 1 - ss((q - 0.62) / 0.38); this.hoist.u = u; return { x: H0.x, y: mix(H0.y0, H0.y1, u), a: 0 }; }, { r: 5, n: 3 }));
      this.hoistPl.noDraw = true;
      for (let i = 0; i < CRABS.n; i++) {
        const c = { i, u: 0, x: CRABS.x0, y: 0, step: 0 }, P = (CRABS.x1 - CRABS.x0) / CRABS.v + 2;
        const place = t => { const q = (((t + i * P / CRABS.n) / P) % 1 + 1) % 1 * P, run = P - 2, u = max(0, min(1, (q - 1) / run)); c.u = u; c.sink = q < 1 ? 1 - ss(q) : q > P - 1 ? ss(q - P + 1) : 0; c.x = mix(CRABS.x0, CRABS.x1, u); c.step = u * 60; c.y = (coastY(c.x - 34) + coastY(c.x + 34)) / 2 + 96 * c.sink; return c; };
        place(0); c.pl = add(makeMover(40, t => { place(t); return { x: c.x, y: c.y - 82, a: 0 }; }, { r: 6, n: 3 })); c.pl.noDraw = true; this.crabs.push(c);
      }
      const moth = (x, h) => { const q = makeBug('moth', x, Y(h), { calm: true, draw: drawMoth }); q.i = bugs.length; bugs.push(q); return q; };
      for (const [x, h] of [[-7250, 1104], [-7020, 1070], [-6790, 1010], [-6560, 950], [-6330, 884], [-6100, 812], [-5880, 744]]) moth(x, h);
      for (const [x, h] of [[-3140, 850], [-2950, 780], [-2760, 680], [-2570, 570], [-2390, 450], [-4960, 520], [-4700, 590]]) moth(x, h);
      for (const x of [-5950, -5000, -3700, -2820]) bugs.push(makeBug('crab', x, coastY(x) - 9, { calm: true }));
      // flying fish: out of the bay in turn, over the bones, and in again
      for (let i = 0; i < 7; i++) { const f = makeBug('moth', -2230 + i * 200, Y(-200), { calm: true, bounce: 420, draw: drawFlyer, flyer: true, respawn: 3 }); f.i = i; f.x0 = -2230 + i * 200; bugs.push(f); this.fish.push(f); }
      for (const s of SPINE) for (let x = s[0][0] + 14; x < s[s.length - 1][0] - 6; x += 43) this.bones.push({ x, y: Y(at(s, x)), lit: 0 });
      for (let i = 0; i < 9; i++) { const x = -4330 + i * 88 + 40 * hash(i); this.petrels.push({ x, y: at(ROCK[0].top, min(x, -3440)), t: -1, d: hash(i + 4) < 0.5 ? -1 : 1, i }); }
    },
    // the sea's level at x (y), where there is any on this side; null: none
    level(x) {
      if (x > BAY.x0 && x < BAY.x1) return Y(this.tide);
      for (let i = 0; i < 2; i++) if (x > POOLS[i].x0 && x < POOLS[i].x1) return Y(this.pool[i]);
      return null;
    },
    wet(x, y) { const l = this.level(x); return l !== null && y > l + 6; },
    solidAt(x) { return coastY(x); },
    // the rock is rock: its underside and its two ends stop you
    confine(m, px, py) {
      const x = m.pos.x; if (x < ROCK[0].x0 || x > ROCK[1].x1 || m.state === 'dead') return;
      for (const r of ROCK) {
        if (x < r.x0 || x > r.x1) continue; const c = at(r.low, x), tp = at(r.top, x); if (m.pos.y >= c + HEAD || m.pos.y <= tp + 4) return;
        if (m.state === 'lunge') { m.state = 'air'; m.lungeBug = null; }
        if (px < r.x0 || px > r.x1) { m.pos.x = px; m.vel.x = 0; if (m.state === 'ground') m.leaveSurface(); return; }
        if (py >= at(r.low, px) + HEAD - 3) { m.pos.y = c + HEAD; if (m.vel.y < 0) m.vel.y = 0; } else { m.pos.y = tp - 20; m.vel.y = min(m.vel.y, 0); }
        return;
      }
    },
    frame(m) {
      const { x, y } = m.pos; if (x > -500) return null;
      if (x < -6900 && y < Y(700)) return { zoom: 0.62 };
      if (x < -6900) return { zoom: 0.72, ax: x + 60, ay: y - 170, k: 0.6 };
      if (x < -4600) return { zoom: 0.7, ax: x + 80, ay: y - (y > Y(200) ? 150 : 0), k: 0.6 };
      if (x < -2740 && y > Y(330)) return { zoom: 0.86 };
      return { zoom: 0.72 };
    },
    update(dt, t, m, fx, inp, ground) {
      this.now = t; const alive = m.state !== 'dead', x = m.pos.x, y = m.pos.y, onG = alive && m.state === 'ground' && !!m.surf, near = x < 200;
      const L = this.light, a = t / LAMP.T * PI * 2 - 1.7; L.c = cos(a); L.s = sin(a);
      // ---- the light on her: she comes in a breath, and goes in two
      const on = L.c > 0.5; L.k += ((on ? 1 : 0) - L.k) * min(1, dt * (on ? 5 : 1.5)); if (on !== L.on && on && fx && near && abs(x + 5450) < 1300) fx.sfx('puff'); L.on = on;
      const solid = L.k > 0.24; L.solid = solid;
      if (!this.chains && ground) this.chains = this.ghosts.map(p => ground.chains.find(c => c.poly === p));
      if (this.chains) for (const ch of this.chains) { ch.decor = !solid; if (!solid && m.surf && onG && m.surf.ch === ch) { m.leaveSurface(); m.leftT = 0.1; if (fx) { fx.sfx('puff'); fx.burst(x, y + 20, 12, [CYAN, PALE], 160); } } }
      if (!near) return;
      // ---- the hoist: at its top it tips you out on the gallery's side, if that is where you lean
      if (m.surf && onG && m.surf.ch.plant === this.hoistPl && this.hoist.u > 0.985 && inp && inp.stick.x > 0.3) { m.leaveSurface(); m.leftT = 0.12; m.vel.x = 210; m.vel.y = -330; if (fx) fx.sfx('knock'); }
      // ---- the pools; the second one breathes
      const B = this.blow, was = B.p; B.p = ((t % BLOW.T) + BLOW.T) % BLOW.T; const p = B.p;
      const draw = ss((p - BLOW.draw) / 1.2) * (1 - ss((p - BLOW.go) / 0.15)), up = p > BLOW.go ? 1 - ss((p - BLOW.go) / 1.2) : 0; B.k = p > BLOW.go && p < BLOW.end + 0.5 ? min(1, (p - BLOW.go) / 0.12) * (1 - ss((p - BLOW.end) / 0.5)) : 0; B.draw = draw;
      this.pool[0] = POOLS[0].h + 2 * sin(t * 0.9); this.pool[1] = POOLS[1].h - 96 * draw + 12 * up + 2 * sin(t * 1.1);
      if (fx && abs(x - BLOW.x) < 1100) { if (was < BLOW.draw && p >= BLOW.draw) fx.sfx('release', 300); if (was < BLOW.go && p >= BLOW.go) { fx.sfx('geyser'); fx.shake(5); } }
      if (alive && p > BLOW.go && p < BLOW.end && abs(x - BLOW.x) < 104 && y > Y(620)) {
        if (m.state === 'ground') m.leaveSurface(); else if (m.state !== 'air') { m.grab = null; m.lungeBug = null; m.state = 'air'; }
        m.leftT = 0.1; m.pos.x += (BLOW.x - x) * min(1, 9 * dt); m.vel.x = 0; m.vel.y = min(m.vel.y, -1230); m.glideT = 1; B.hit = 1;
      } else if (B.hit && alive && y <= Y(620)) { B.hit = 0; m.vel.x = max(m.vel.x, 200); m.vel.y = min(m.vel.y, -1020); if (fx) { fx.sfx('rebound', 900); fx.burst(x, y, 26, [PALE, CYAN], 420); } }
      else if (p > BLOW.end + 0.3) B.hit = 0;
      // ---- the tide
      this.tide = mix(BAY.lo, BAY.hi, 0.5 - 0.5 * cos(t / BAY.T * PI * 2));
      // ---- the seal does not care to be stood on
      this.sealT += dt; if (m.surf && onG && m.surf.ch.poly === seal) { m.leaveSurface(); m.leftT = 0.15; m.vel.y = -1130; m.vel.x = 60; this.sealT = 0; if (fx) { fx.sfx('snarl'); fx.sfx('rebound', 700); fx.burst(x, y + 14, 14, [PALE, CYAN], 300); } }
      // ---- a crab's journey ends: it digs itself in, and you are let down
      for (const c of this.crabs) if ((c.u >= 0.995 || c.sink > 0.02 && c.u > 0.5) && m.surf && onG && m.surf.ch.plant === c.pl) { m.leaveSurface(); m.leftT = 0.5; m.vel.x = 250; m.vel.y = -520; if (fx) fx.sfx('release', 400); }
      // ---- the bones ring, one by one, as you go along them
      for (const b of this.bones) { b.lit = max(0, b.lit - dt * 0.7); if (m.surf && onG && abs(b.x - x) < 24 && abs(b.y - y) < 60) { if (b.lit < 0.35 && fx) fx.sfx('knock', 0.35); b.lit = 1; } }
      for (const f of this.fish) { const q = ((t / 4.2 - f.i * 0.105) % 1 + 1) % 1, u = min(1, q / 0.5); f.hx = f.x0 + 190 * (u - 0.5); f.hy = mix(Y(this.tide) + 60, Y(330 + 26 * (f.i % 2)), sin(u * PI)); f.dir = 1; f.noTarget = u >= 1 || f.hy > Y(this.tide) - 20; if (f.alive) { f.x = f.hx; f.y = f.hy; f.vx = 190; f.vy = -cos(u * PI) * 400; } }
      for (const b of this.petrels) { if (b.t < 0 && alive && abs(b.x - x) < 170 && abs(b.y - y) < 190) b.t = 0; else if (b.t >= 0) { b.t += dt; if (b.t > 9 && abs(b.x - x) > 1300) b.t = -1; } }
    },
  };
  return C;
}
export const COAST_SECTIONS = [['the light', -8200, -6250], ['the wreck on the sand', -6250, -4700, [-6240, Y(140)]], ['the blowhole', -4700, -2680, [-4690, Y(-80)]], ['the bones', -2680, 80, [-2670, Y(-20)]]];

/* ================================================================ drawn */
const inV = (v, a, b) => b > v.x0 && a < v.x1;
const lamp = (ctx, x, y, r, c, a) => { if (a <= 0.004) return; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
const add = (ctx, f) => { ctx.globalCompositeOperation = 'lighter'; f(); ctx.globalCompositeOperation = 'source-over'; };

/* The night over the coast: the same sky, before you have gone down out of it. The moon
   is on the sea, and the sea is lit from inside wherever it breaks. Screen space. */
export function drawCoastSky(R, Wd, Ht) {
  const { ctx } = R, z = R.z, t = R.t, k = ss((900 - R.cam.x) / 1500); if (k < 0.02) return;
  const ys = Ht / 2 + (SEA - R.cam.y) * z, hz = min(ys, Ht * 1.05);
  ctx.save(); ctx.globalAlpha = k;
  let g = ctx.createLinearGradient(0, hz - Ht * 0.95, 0, hz); g.addColorStop(0, 'rgba(26,22,84,0)'); g.addColorStop(0.45, 'rgba(38,40,120,0.42)'); g.addColorStop(0.8, 'rgba(34,92,150,0.62)'); g.addColorStop(1, 'rgba(70,176,206,0.72)');
  ctx.fillStyle = g; ctx.fillRect(0, max(0, hz - Ht * 0.95), Wd, min(Ht, hz) - max(0, hz - Ht * 0.95));
  ctx.globalCompositeOperation = 'lighter';
  // long thin clouds, their undersides lit by the sea
  for (let i = 0; i < 7; i++) { const w = Wd * (0.24 + 0.34 * hash(i)), x = (((hash(i + 9) * 1.7 * Wd - R.cam.x * z * 0.03 - t * 3 * R.dpr) % (Wd * 1.7)) + Wd * 1.7) % (Wd * 1.7) - Wd * 0.4, y = hz - Ht * (0.1 + 0.5 * hash(i + 3)), h = Ht * 0.012 * (1 + hash(i + 5)); ctx.fillStyle = 'rgba(110,130,230,0.10)'; ctx.beginPath(); ctx.ellipse(x + w / 2, y, w / 2, h, 0, 0, PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(120,220,240,0.13)'; ctx.beginPath(); ctx.ellipse(x + w * 0.55, y + h * 0.8, w * 0.33, h * 0.35, 0, 0, PI * 2); ctx.fill(); }
  if (ys < Ht) {
    // the sea, brighter toward its edge; the moon's road; and the breakers coming in, alight
    g = ctx.createLinearGradient(0, ys, 0, ys + 240 * z); g.addColorStop(0, 'rgba(60,170,210,0.5)'); g.addColorStop(1, 'rgba(20,60,120,0.12)'); ctx.fillStyle = g; ctx.fillRect(0, ys, Wd, Ht - ys);
    const mx = R.bodyX ?? Wd * 0.6; ctx.fillStyle = 'rgba(210,250,255,0.42)'; for (let i = 0; i < 24; i++) { const u = i / 24, w = (16 + 90 * u) * z * (0.5 + 0.5 * hash(i)), y = ys + (3 + 170 * u ** 1.4) * z; ctx.globalAlpha = k * (0.45 + 0.55 * sin(t * 2.2 + i * 2.4)) * (1 - 0.6 * u); ctx.fillRect(mx - w / 2 + 26 * z * u * sin(t * 0.9 + i * 1.8), y, w, max(1, 2.2 * z)); }
    for (let i = 0; i < 6; i++) {
      const u = ((i / 6 + t * 0.028) % 1), y = ys + (10 + 165 * u ** 1.5) * z, p = new Path2D(), par = 0.35 + 0.6 * u, c0 = R.cam.x * par, st = 46; let on = false;
      for (let X = floor((c0 - Wd / 2 / z) / st) * st; X < c0 + Wd / 2 / z + st; X += st) { const q = sin(X * 0.0061 + i * 2.3) + 0.7 * sin(X * 0.0137 - t * 0.35 + i); if (q < 0.1 - u * 0.6) { on = false; continue; } const sx = Wd / 2 + (X - c0) * z, sy = y - (2 + 8 * u) * z * min(1.4, q + 0.6); on ? p.lineTo(sx, sy) : p.moveTo(sx, sy); on = true; }
      const a = k * sin(min(1, u * 1.15) * PI) * (0.25 + 0.65 * u); ctx.strokeStyle = CYAN; ctx.globalAlpha = a * 0.28; ctx.lineWidth = (4 + 12 * u) * z; ctx.stroke(p); ctx.strokeStyle = PALE; ctx.globalAlpha = a; ctx.lineWidth = (0.9 + 1.7 * u) * z; ctx.stroke(p);
    }
    // a ship, far out, going home
    const X = ((t * 5 * z + 300 * z - R.cam.x * z * 0.05) % (Wd * 1.4) + Wd * 1.4) % (Wd * 1.4) - Wd * 0.2; ctx.globalAlpha = k; ctx.fillStyle = 'rgba(255,214,140,0.9)'; for (const [dx, dy] of [[0, 5], [9, 5], [18, 5], [30, 14]]) ctx.fillRect(X + dx * z, ys - dy * z, 2.4 * z, 2.4 * z);
  }
  ctx.restore();
}

/* ---- its things */
const BEAM_END = L => ({ x: LAMP.x + LAMP.reach * L.c, y: Y(1128 - 1190 * abs(L.c)) });
function beam(ctx, L, front) {
  const e = BEAM_END(L), c = abs(L.c), dx = e.x - LAMP.x, dy = e.y - LAMP.y, l = hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, w = 40 + 210 * c, dim = 0.35 + 0.65 * max(0, L.s * 0.5 + 0.5);
  add(ctx, () => {
    if (c > 0.05) for (const [q, a] of front ? [[0.6, 0.05]] : [[1, 0.13], [0.45, 0.16]]) { const g = ctx.createLinearGradient(LAMP.x, LAMP.y, e.x, e.y); g.addColorStop(0, `rgba(255,240,190,${a * 2.6 * dim})`); g.addColorStop(0.3, `rgba(225,245,240,${a * 1.2 * dim})`); g.addColorStop(1, 'rgba(170,230,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(LAMP.x + nx * 7, LAMP.y + ny * 7); ctx.lineTo(e.x + nx * w * q, e.y + ny * w * q); ctx.lineTo(e.x - nx * w * q, e.y - ny * w * q); ctx.lineTo(LAMP.x - nx * 7, LAMP.y - ny * 7); ctx.fill(); }
    if (!front) { const toYou = max(0, L.s) * (1 - c) ** 1.5; lamp(ctx, LAMP.x, LAMP.y, 150 + 700 * toYou, '255,236,180', 0.55 + 0.4 * toYou); if (L.c > 0.2) lamp(ctx, e.x - 200, e.y + 40, 520, '170,235,255', 0.2 * L.c); }
  });
}
function tower(ctx, C, t) {
  const x = LAMP.x, b = Y(548), g0 = Y(1050), W = (y) => mix(44, 70, (y - g0) / (b - g0)), body = new Path2D(), d = new Path2D(), base = poly([[x - 92, b + 4], [x - 84, b - 34], [x + 84, b - 34], [x + 92, b + 4]]);
  body.moveTo(x - W(g0), g0); body.lineTo(x - W(b), b); body.lineTo(x + W(b), b); body.lineTo(x + W(g0), g0); body.closePath();
  const g = ctx.createLinearGradient(x - 70, 0, x + 70, 0); g.addColorStop(0, '#1a2550'); g.addColorStop(0.55, '#3c4f8c'); g.addColorStop(0.8, '#6d86c0'); g.addColorStop(1, '#33427a'); ctx.fillStyle = g; ctx.fill(body);
  // two dark bands round it, its courses, its stair's windows
  for (const [a, c] of [[0.2, 0.42], [0.64, 0.84]]) { const y0 = mix(g0, b, a), y1 = mix(g0, b, c); ctx.fillStyle = 'rgba(110,20,56,0.72)'; ctx.fill(poly([[x - W(y0), y0], [x + W(y0), y0], [x + W(y1), y1], [x - W(y1), y1]])); }
  for (let y = g0 + 26; y < b; y += 26) { const w = W(y); d.moveTo(x - w, y); d.quadraticCurveTo(x, y + 9, x + w, y); } ctx.strokeStyle = 'rgba(200,220,255,0.15)'; ctx.lineWidth = 1.1; ctx.stroke(d);
  for (let i = 0; i < 4; i++) { const y = b - 86 - i * 112, X = x + [-18, 16, -14, 12][i], q = new Path2D(); q.moveTo(X - 8, y); q.lineTo(X - 8, y - 20); q.quadraticCurveTo(X, y - 31, X + 8, y - 20); q.lineTo(X + 8, y); q.closePath(); const f = 0.7 + 0.12 * sin(t * 2 + i * 3); add(ctx, () => lamp(ctx, X, y - 12, 54, '255,190,100', 0.32)); ctx.fillStyle = `rgba(255,206,122,${f})`; ctx.fill(q); glow(ctx, q, GOLD, GOLDC, 0.8, 0.7); }
  ctx.fillStyle = '#1a2348'; ctx.fill(base); glow(ctx, base, VIO, '#fff', 1, 0.5); const dr = new Path2D(); dr.moveTo(x - 17, b); dr.lineTo(x - 17, b - 46); dr.quadraticCurveTo(x, b - 66, x + 17, b - 46); dr.lineTo(x + 17, b); ctx.fillStyle = '#4a2c14'; ctx.fill(dr); glow(ctx, dr, GOLD, GOLDC, 1, 0.8);
  glow(ctx, body, '#9db4ff', '#ffffff', 1.2, 0.7);
  // the gallery on its brackets; the lamp room; its cap, and what someone put on it for a vane
  const br = new Path2D(); for (const s of [-1, 1]) for (const o of [26, 44]) { br.moveTo(x + s * o, g0 + 46); br.quadraticCurveTo(x + s * (o + 14), g0 + 12, x + s * (o + 48), g0 + 6); } glow(ctx, br, '#9db4ff', '#fff', 1.2, 0.6);
  const fl = new Path2D(); fl.rect(x - 96, Y(1058), 192, 11); ctx.fillStyle = '#1c2650'; ctx.fill(fl);
  const rm = Y(1166), gl = new Path2D(); gl.rect(x - 34, rm, 68, Y(1058) - rm); ctx.fillStyle = 'rgba(255,226,150,0.30)'; ctx.fill(gl); const mu = new Path2D(); for (let k = -1; k <= 2; k++) line(mu, x - 17 + (k - 0.5) * 22, rm, x - 17 + (k - 0.5) * 22, Y(1058)); line(mu, x - 34, Y(1110), x + 34, Y(1110)); ctx.strokeStyle = 'rgba(20,24,50,0.8)'; ctx.lineWidth = 2; ctx.stroke(mu); glow(ctx, gl, GOLD, GOLDC, 1.2, 0.9);
  // the lens, turning
  const c = C.light.c, len = new Path2D(); len.ellipse(x, LAMP.y, 6 + 15 * abs(c), 24, 0, 0, PI * 2); ctx.fillStyle = '#fff8dc'; ctx.fill(len); glow(ctx, len, GOLD, '#fff', 1.4, 1);
  const cap = poly([[x - 44, rm], [x - 30, rm - 26], [x, rm - 44], [x + 30, rm - 26], [x + 44, rm]]); ctx.fillStyle = '#5a1436'; ctx.fill(cap); glow(ctx, cap, '#ff8ab8', '#fff', 1.1, 0.75); const vn = new Path2D(); line(vn, x, rm - 44, x, rm - 82); line(vn, x - 13, rm - 62, x + 13, rm - 62); glow(ctx, vn, GOLD, GOLDC, 1.3, 0.8); drawFigure(ctx, { x, y: rm - 80, s: 0.42, f: 0.6 + 0.4 * sin(t * 0.4), dye: '#ffcf7a', pose: 'stand', look: 0.4 }, 1);
  const ra = new Path2D(); line(ra, x - 96, Y(1090), x - 40, Y(1090)); line(ra, x + 40, Y(1090), x + 96, Y(1090)); for (const o of [-96, -76, -56, 56, 76, 96]) line(ra, x + o, Y(1058), x + o, Y(1090)); glow(ctx, ra, '#9db4ff', '#fff', 0.9, 0.6);
  // a stool, and the log open on it
  const lg = new Path2D(); line(lg, x + 30, Y(1058), x + 34, Y(1080)); line(lg, x + 54, Y(1058), x + 50, Y(1080)); const bk = poly([[x + 24, Y(1083)], [x + 41, Y(1080)], [x + 60, Y(1083)], [x + 58, Y(1090)], [x + 41, Y(1086)], [x + 26, Y(1090)]]); glow(ctx, lg, GOLD, GOLDC, 1.2, 0.8); ctx.fillStyle = '#fff2d0'; ctx.fill(bk);
}
function cottage(ctx, t) {
  const { x0, x1, base, eave, ridge } = COT, mx = (x0 + x1) / 2, w = new Path2D(), r = poly([[x0 - 18, Y(eave - 6)], [mx, Y(ridge)], [x1 + 18, Y(eave - 6)], [x1 + 18, Y(eave - 20)], [mx, Y(ridge - 18)], [x0 - 18, Y(eave - 20)]]);
  w.moveTo(x0, Y(base - 30)); w.lineTo(x0, Y(eave)); w.lineTo(mx, Y(ridge)); w.lineTo(x1, Y(eave)); w.lineTo(x1, Y(base + 4)); w.closePath(); const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, '#1c2852'); g.addColorStop(1, '#52689f'); ctx.fillStyle = g; ctx.fill(w);
  const st = new Path2D(); for (let i = 0; i < 22; i++) { const X = x0 + 16 + (x1 - x0 - 40) * hash(i), h = base + 14 + 90 * hash(i + 30); st.rect(X, Y(h), 13 + 9 * hash(i + 7), 6); } ctx.strokeStyle = 'rgba(200,220,255,0.14)'; ctx.lineWidth = 1; ctx.stroke(st);
  const ch = new Path2D(); ch.rect(x1 - 62, Y(ridge + 26), 26, 66); ctx.fillStyle = '#273462'; ctx.fill(ch); glow(ctx, ch, '#9db4ff', '#fff', 0.9, 0.5); ctx.fillStyle = 'rgba(170,190,240,0.07)'; for (let i = 0; i < 6; i++) { const u = (t * 0.11 + i / 6) % 1; ctx.beginPath(); ctx.arc(x1 - 49 + 90 * u * u, Y(ridge + 34) - 150 * u, 7 + 26 * u, 0, PI * 2); ctx.fill(); }
  for (const [X, W2] of [[x0 + 34, 40], [x1 - 78, 40], [mx - 11, 22]]) { const y = W2 < 30 ? Y(eave + 34) : Y(base + 78), f = 0.76 + 0.08 * sin(t * 1.9 + X) + 0.05 * sin(t * 7.3 + X); add(ctx, () => lamp(ctx, X + W2 / 2, y + 16, 96, '255,186,96', 0.32 * f)); ctx.fillStyle = `rgba(255,204,120,${f})`; ctx.fillRect(X, y, W2, 34); const q = new Path2D(); q.rect(X, y, W2, 34); line(q, X + W2 / 2, y, X + W2 / 2, y + 34); line(q, X, y + 17, X + W2, y + 17); glow(ctx, q, GOLD, GOLDC, 0.8, 0.7); }
  const d = new Path2D(); d.rect(mx - 17, Y(base + 72), 34, 74); ctx.fillStyle = '#123a52'; ctx.fill(d); glow(ctx, d, CYAN, '#fff', 0.9, 0.6); ctx.fillStyle = '#2a1a46'; ctx.fill(r); glow(ctx, w, '#9db4ff', '#fff', 0.9, 0.45);
}
function sheep(ctx, x, y, f, t, i) { ctx.save(); ctx.translate(x, y); ctx.scale(f, 1); const b = new Path2D(), l = new Path2D(), hd = new Path2D(), n = 3 * sin(t * 1.4 + i); for (let k = 0; k < 7; k++) { const a = k / 7 * PI * 2; b.moveTo(cos(a) * 16 + 8, -24 + sin(a) * 8); b.arc(cos(a) * 16, -24 + sin(a) * 8, 8, 0, PI * 2); } for (const o of [-12, -6, 8, 13]) line(l, o, -14, o, 0); hd.ellipse(24, -16 + n, 7, 5, 0.7, 0, PI * 2); ctx.strokeStyle = '#0a1024'; ctx.lineWidth = 3.4; ctx.stroke(l); ctx.fillStyle = '#8c9ed4'; ctx.fill(b); ctx.fillStyle = '#dbe6ff'; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.ellipse(-2, -31, 15, 5, 0, 0, PI * 2); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = '#0a1024'; ctx.fill(hd); ctx.restore(); }
function petrel(ctx, b, t) {
  if (b.t < 0) { const y = b.y - 2, p = new Path2D(), up = sin(t * 0.7 + b.i * 2) > 0.9 ? 3 : 0; p.moveTo(b.x - 13 * b.d, y - 5); p.quadraticCurveTo(b.x - 2 * b.d, y - 15, b.x + 5 * b.d, y - 15 - up); p.quadraticCurveTo(b.x + 10 * b.d, y - 22 - up, b.x + 13 * b.d, y - 15 - up); p.quadraticCurveTo(b.x + 7 * b.d, y - 3, b.x - 13 * b.d, y - 5); ctx.fillStyle = '#e4eeff'; ctx.fill(p); ctx.fillStyle = '#ffb040'; ctx.fillRect(b.x + 12 * b.d, y - 17 - up, 5 * b.d, 2.2); return; }
  const T = b.t, X = b.x + b.d * (60 * T + 90 * T * T * 0.6) + 20 * sin(T * 3 + b.i), YY = b.y - 210 * T + 14 * T * T - 14, f = 13 * sin(T * 21 + b.i), p = new Path2D(); if (T > 6) return; p.moveTo(X - 17, YY - f); p.quadraticCurveTo(X - 6, YY - 4 - f * 0.3, X, YY); p.quadraticCurveTo(X + 6, YY - 4 - f * 0.3, X + 17, YY - f); ctx.strokeStyle = `rgba(228,238,255,${min(1, 6 - T)})`; ctx.lineWidth = 3; ctx.stroke(p);
}
// a night moth: pale, furred, its wings lit through
function drawMoth(ctx, b, t) {
  const f = 0.35 + 0.65 * abs(sin(t * 9 + b.i * 1.3)), w = new Path2D(), d = new Path2D(), an = new Path2D(); for (const s of [-1, 1]) { w.moveTo(0, -3); w.quadraticCurveTo(s * 13 * f, -24, s * 27 * f, -17); w.quadraticCurveTo(s * 26 * f, -3, s * 9 * f, 1); w.quadraticCurveTo(s * 20 * f, 9, s * 13 * f, 16); w.quadraticCurveTo(s * 4 * f, 13, 0, 3); d.moveTo(s * 17 * f + 2.6, -11); d.arc(s * 17 * f, -11, 2.6, 0, PI * 2); an.moveTo(s * 1, -9); an.quadraticCurveTo(s * 4, -17, s * 9, -19); }
  add(ctx, () => lamp(ctx, 0, 0, 52, '255,226,170', 0.3)); ctx.fillStyle = 'rgba(214,196,255,0.55)'; ctx.fill(w); glow(ctx, w, '#ffe2b0', '#ffffff', 1.2, 0.95); ctx.fillStyle = '#7a4a9c'; ctx.fill(d); ctx.fillStyle = '#fff2dc'; ctx.beginPath(); ctx.ellipse(0, 0, 3.4, 10, 0, 0, PI * 2); ctx.fill(); ctx.strokeStyle = '#ffe2b0'; ctx.lineWidth = 1.1; ctx.stroke(an);
}
function drawFlyer(ctx, b, t) {
  const a = Math.atan2(b.vy || 0, b.vx || 1), p = poly([[20, 0], [6, -6], [-12, -3], [-23, -10], [-18, 0], [-23, 8], [-12, 3], [6, 5]]), w = new Path2D(), f = 5 * sin(t * 26 + b.i); w.moveTo(6, -4); w.lineTo(-10, -24 + f); w.lineTo(-14, -16 + f); w.lineTo(-3, -3); w.moveTo(5, 2); w.lineTo(-14, 15 - f); w.lineTo(-2, 3);
  ctx.save(); ctx.rotate(a); add(ctx, () => lamp(ctx, 0, 0, 46, '95,242,255', 0.35)); ctx.fillStyle = '#123a5a'; ctx.fill(p); ctx.fillStyle = 'rgba(150,240,255,0.4)'; ctx.fill(w); glow(ctx, p, CYAN, '#fff', 1.3, 1); glow(ctx, w, '#bff4ff', '#fff', 0.9, 0.9); ctx.fillStyle = '#fff'; ctx.fillRect(11, -3, 2.4, 2.4); ctx.restore();
}
/* ---- her: what is left (the ribs, the bow), and what the light brings back */
function shipReal(ctx, L, t) {
  const lit = L.k, far = new Path2D(), nr = new Path2D(), sand = x => coastY(x) + 10;
  for (let i = 0; i < 8; i++) { const x = -5815 + i * 88, h = [150, 216, 120, 236, 190, 90, 226, 176][i], b = sand(x); far.moveTo(x + 26, b); far.quadraticCurveTo(x - 26, b - h * 0.55, x + 20, b - h * 0.84); nr.moveTo(x - 6, b); nr.quadraticCurveTo(x - 62, b - h * 0.55, x - 8, b - h); }
  ctx.lineCap = 'butt'; ctx.strokeStyle = '#0c1430'; ctx.lineWidth = 12; ctx.stroke(far); ctx.strokeStyle = `rgba(143,160,216,${0.3 + 0.3 * lit})`; ctx.lineWidth = 1.2; ctx.stroke(far);
  // planks still on her, along the keel; a hole you can see the sea by
  const pk = new Path2D(); for (const [a, b, h, s] of [[-5862, -5480, 40, 0.02], [-5850, -5560, 62, 0.05], [-5320, -5080, 46, -0.05], [-5300, -5060, 70, -0.1]]) pk.moveTo(a, Y(-146 + h)), pk.lineTo(b, Y(-146 + h) + (b - a) * s), pk.lineTo(b - 9, Y(-146 + h) + (b - a) * s + 17), pk.lineTo(a + 6, Y(-146 + h) + 17), pk.closePath(); ctx.fillStyle = '#18204a'; ctx.fill(pk); glow(ctx, pk, WOOD, '#fff', 0.9, 0.5);
  ctx.strokeStyle = '#1a2450'; ctx.lineWidth = 15; ctx.stroke(nr); ctx.lineCap = 'round'; glow(ctx, nr, WOOD, '#f0f4ff', 1.5, 0.62 + 0.3 * lit);
  // the bow, down by the head; its lady (arms folded, long-necked)
  const bw = poly([[-5200, Y(108)], [-5046, Y(112)], [-5000, Y(150)], [-4990, Y(138)], [-5030, Y(60)], [-5062, sand(-5062)], [-5196, sand(-5196)]]), pl = new Path2D(); ctx.fillStyle = '#1a2352'; ctx.fill(bw); for (let k = 1; k < 6; k++) { pl.moveTo(-5198, Y(108 - k * 40)); pl.quadraticCurveTo(-5110, Y(100 - k * 40), -5036 - k * 5, Y(118 - k * 40)); } ctx.strokeStyle = 'rgba(160,180,240,0.3)'; ctx.lineWidth = 1.3; ctx.stroke(pl); glow(ctx, bw, WOOD, '#fff', 1.3, 0.75); ctx.fillStyle = `rgba(4,10,26,0.9)`; ctx.beginPath(); ctx.arc(-5120, Y(40), 13, 0, PI * 2); ctx.fill();
  drawFigure(ctx, { x: -4974, y: Y(112), s: 0.92, f: 1, dye: '#c8a46a', pose: 'stand', look: 0.6, rise: 0.8, tilt: -0.3 }, 1);
  const bm = new Path2D(); for (const [a, b, h] of REAL.slice(0, 3)) { bm.rect(a, Y(h - 1), b - a, 13); line(bm, a + 22, Y(h - 14), a + 6, sand(a)); line(bm, b - 22, Y(h - 14), b - 6, sand(b)); } ctx.strokeStyle = '#18204a'; ctx.lineWidth = 8; ctx.stroke(bm); ctx.fillStyle = '#18204a'; ctx.fill(bm); glow(ctx, bm, WOOD, '#fff', 1, 0.6);
  const st = new Path2D(); st.moveTo(-5570, Y(-140)); st.lineTo(-5566, Y(126)); st.lineTo(-5558, Y(104)); st.lineTo(-5550, Y(140)); st.lineTo(-5546, Y(-140)); ctx.fillStyle = '#121a3c'; ctx.fill(st); glow(ctx, st, WOOD, '#fff', 0.9, 0.5);
}
function shipGhost(ctx, L, t) {
  const k = L.k; if (k < 0.02) return; const fl = L.on ? 1 : 0.7 + 0.3 * sin(t * 26), a = k * fl;
  const hull = poly([[-5866, Y(258)], [-5860, Y(60)], [-5800, Y(-144)], [-5140, Y(-150)], [-5060, Y(-20)], [-5020, Y(196)], [-5180, Y(196)], [-5190, Y(128)], [-5650, Y(128)], [-5660, Y(214)]]), sp = new Path2D(), sl = new Path2D(), rg = new Path2D(), wl = new Path2D();
  for (const [x, h] of [[-5750, 560], [-5560, 840], [-5300, 700]]) { line(sp, x, Y(110), x, Y(h)); } line(sp, -5060, Y(190), -4850, Y(300));
  const sail = (x, w, h0, h1) => { const b = 26 + 9 * sin(t * 1.2 + x); sl.moveTo(x - w, Y(h1)); sl.lineTo(x + w, Y(h1)); sl.quadraticCurveTo(x + w + b, Y((h0 + h1) / 2), x + w * 1.08 + 6, Y(h0)); sl.quadraticCurveTo(x + b * 0.6, Y(h0 + 26), x - w * 1.05 + 8, Y(h0)); sl.quadraticCurveTo(x - w + b, Y((h0 + h1) / 2), x - w, Y(h1)); };
  sail(-5560, 136, 200, 388); sail(-5560, 98, 418, 598); sail(-5300, 116, 196, 346); sail(-5300, 88, 372, 536); sail(-5750, 74, 250, 430); sl.moveTo(-5290, Y(640)); sl.lineTo(-4862, Y(296)); sl.quadraticCurveTo(-5080, Y(290), -5262, Y(330)); sl.closePath();
  for (const [x, y0, X, y1] of [[-5560, 836, -5300, 690], [-5560, 836, -5750, 556], [-5300, 696, -4852, 300], [-5750, 556, -5862, 256], [-5560, 740, -5660, 130], [-5560, 740, -5470, 130], [-5300, 600, -5390, 130], [-5300, 600, -5200, 196]]) line(rg, x, Y(y0), X, Y(y1));
  for (const h of [70, 14, -40, -90]) { wl.moveTo(-5858, Y(h + 8)); wl.quadraticCurveTo(-5450, Y(h - 16), -5050, Y(h + 20)); }
  ctx.save(); ctx.globalAlpha = 0.5 * a; ctx.fillStyle = '#1d4a78'; ctx.fill(hull); ctx.globalAlpha = 0.34 * a; ctx.fillStyle = '#bfeaff'; ctx.fill(sl); ctx.globalAlpha = 1;
  add(ctx, () => { lamp(ctx, -5450, Y(280), 720, '110,220,255', 0.2 * a); });
  glow(ctx, sl, '#8fe4ff', '#ffffff', 1.1, 0.7 * a); glow(ctx, hull, CYAN, '#fff', 1.5, 0.95 * a); glow(ctx, sp, '#bfeaff', '#fff', 2.4, 0.9 * a); ctx.strokeStyle = `rgba(190,238,255,${0.42 * a})`; ctx.lineWidth = 1.1; ctx.stroke(rg); ctx.strokeStyle = `rgba(150,220,255,${0.4 * a})`; ctx.stroke(wl);
  // her stern windows lit; ports; a flag; and those aboard, at work
  ctx.fillStyle = `rgba(255,214,130,${0.9 * a})`; for (let i = 0; i < 4; i++) ctx.fillRect(-5842 + i * 40, Y(172), 22, 26); for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-5600 + i * 78, Y(66), 8, 0, PI * 2); ctx.fill(); }
  const fg = new Path2D(), s = 8 * sin(t * 4); fg.moveTo(-5560, Y(840)); fg.quadraticCurveTo(-5520, Y(846 + s), -5470, Y(828 - s)); fg.lineTo(-5560, Y(806)); ctx.fillStyle = `rgba(255,120,190,${0.7 * a})`; ctx.fill(fg);
  const cr = new Path2D(); for (const [x, h, i] of [[-5800, 214, 0], [-5600 + 60 * sin(t * 0.5), 128, 1], [-5400, 128, 2], [-5260 + 30 * sin(t * 0.7), 128, 3], [-5100, 196, 4]]) { const w = 4 * sin(t * 4 + i); cr.moveTo(x - 6 - w, Y(h)); cr.lineTo(x - 5, Y(h + 20)); cr.lineTo(x - 10, Y(h + 20)); cr.lineTo(x - 5, Y(h + 48)); cr.lineTo(x + 5, Y(h + 48)); cr.lineTo(x + 16, Y(h + 34 + w * 2)); cr.lineTo(x + 13, Y(h + 30 + w * 2)); cr.lineTo(x + 7, Y(h + 36)); cr.lineTo(x + 10, Y(h + 20)); cr.lineTo(x + 5, Y(h + 20)); cr.lineTo(x + 6 + w, Y(h)); cr.lineTo(x + 1, Y(h)); cr.lineTo(x, Y(h + 16)); cr.lineTo(x - 1, Y(h)); cr.closePath(); cr.moveTo(x + 6, Y(h + 55)); cr.arc(x, Y(h + 55), 6, 0, PI * 2); cr.moveTo(x - 12, Y(h + 59)); cr.lineTo(x, Y(h + 69)); cr.lineTo(x + 12, Y(h + 59)); cr.closePath(); } ctx.fillStyle = `rgba(70,150,200,${0.75 * a})`; ctx.fill(cr); glow(ctx, cr, '#d8f6ff', '#fff', 1, 0.85 * a);
  const dk = new Path2D(); for (const [x0, x1, h] of GHOST) line(dk, x0, Y(h), x1, Y(h)); glow(ctx, dk, '#dffcff', '#fff', 2.4, a); ctx.restore();
}
function hermit(ctx, c, t, k) {
  const { x, y, i } = c, w = c.step * 1.7, l = new Path2D(), sh = new Path2D(), sp = new Path2D(), cl = new Path2D(); if (c.sink > 0.98) return;
  ctx.save(); const cp = new Path2D(); cp.rect(x - 200, y - 400, 400, 400 - 96 * c.sink + 6); if (c.sink > 0) ctx.clip(cp);
  for (let n = 0; n < 4; n++) for (const s of [-1, 1]) { const a = sin(w + n * 1.6 + (s > 0 ? PI : 0)), fx = x + s * (24 + n * 11) + a * 9, fy = coastY(x + s * (24 + n * 11)) + 96 * c.sink - max(0, cos(w + n * 1.6)) * 7; l.moveTo(x + s * 14, y - 24); l.lineTo(x + s * (26 + n * 9), y - 40 + n * 3); l.lineTo(fx, fy); }
  glow(ctx, l, '#ff9a8a', '#fff', 2.2, 0.85);
  // its house, handed down: a whorl, with the sea's light in it
  sh.moveTo(x - 46, y - 20); sh.quadraticCurveTo(x - 58, y - 70, x - 26, y - 82); sh.lineTo(x + 34, y - 82); sh.quadraticCurveTo(x + 56, y - 62, x + 44, y - 22); sh.quadraticCurveTo(x, y - 8, x - 46, y - 20); add(ctx, () => lamp(ctx, x, y - 50, 130, ['95,242,255', '180,140,255', '255,140,210'][i % 3], 0.34));
  const g = ctx.createLinearGradient(x - 40, y - 80, x + 40, y - 10); g.addColorStop(0, ['#1f7f96', '#5a3fae', '#9a3a80'][i % 3]); g.addColorStop(1, '#141c44'); ctx.fillStyle = g; ctx.fill(sh);
  for (let q = 0; q <= 44; q++) { const a = q * 0.36 - 0.6, r = 34 - q * 0.72; sp[q ? 'lineTo' : 'moveTo'](x - 2 + cos(a) * r * 1.2, y - 47 + sin(a) * r * 0.88); } const C2 = [CYAN, VIO, PINK][i % 3]; ctx.strokeStyle = 'rgba(234,255,255,0.6)'; ctx.lineWidth = 1.5; ctx.stroke(sp); glow(ctx, sh, C2, '#fff', 1.5, 1); const tp = new Path2D(); line(tp, x - 36, y - 82, x + 38, y - 82); glow(ctx, tp, C2, '#fff', 2.6, 1);
  const e = 3 * sin(t * 2 + i); cl.moveTo(x + 40, y - 26); cl.lineTo(x + 62, y - 40 + e); cl.lineTo(x + 78, y - 34 + e); cl.moveTo(x + 62, y - 40 + e); cl.lineTo(x + 76, y - 50 + e); line(cl, x + 42, y - 34, x + 50, y - 58); line(cl, x + 38, y - 36, x + 40, y - 60); glow(ctx, cl, '#ff9a8a', '#fff', 2, 0.9); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 50, y - 60, 3, 0, PI * 2); ctx.arc(x + 40, y - 62, 3, 0, PI * 2); ctx.fill(); ctx.restore();
}
function seal(ctx, x, y, s, f, t, up, i) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s * f, s); const b = 2 * sin(t * 1.1 + i), h = 16 * up, p = new Path2D(); p.moveTo(-74, 0); p.quadraticCurveTo(-46, -34 - b, 0, -38 - b); p.quadraticCurveTo(28, -40 - h * 0.6, 42, -58 - h); p.quadraticCurveTo(56, -72 - h, 70, -58 - h); p.lineTo(80, -48 - h); p.quadraticCurveTo(66, -38 - h, 60, -28 - h * 0.5); p.quadraticCurveTo(56, -4, 40, 0); p.closePath(); const fl = new Path2D(); fl.moveTo(-70, -2); fl.quadraticCurveTo(-92, -18 - 5 * sin(t * 1.7 + i), -104, -12); fl.quadraticCurveTo(-94, -2, -70, 2); fl.moveTo(26, -8); fl.quadraticCurveTo(40, 2, 24, 9); fl.quadraticCurveTo(12, 4, 14, -8);
  const g = ctx.createLinearGradient(0, -70, 0, 4); g.addColorStop(0, '#6a82bc'); g.addColorStop(1, '#141c3e'); ctx.fillStyle = g; ctx.fill(p); ctx.fill(fl); ctx.fillStyle = 'rgba(10,16,40,0.35)'; for (let k = 0; k < 8; k++) { ctx.beginPath(); ctx.ellipse(-40 + 11 * k, -16 - 9 * hash(k + i), 4, 2.4, 0.3, 0, PI * 2); ctx.fill(); }
  glow(ctx, p, '#a8c4ff', '#fff', 1.1, 0.8); glow(ctx, fl, '#a8c4ff', '#fff', 0.9, 0.6); const w = new Path2D(); line(w, 72, -50 - h, 86, -46 - h); line(w, 72, -48 - h, 84, -40 - h); ctx.strokeStyle = 'rgba(234,255,255,0.6)'; ctx.lineWidth = 0.9; ctx.stroke(w); if (up > 0.3 || (t + i * 2) % 5 < 2.4) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(63, -57 - h, 2.4, 0, PI * 2); ctx.fill(); } ctx.restore();
}
function whaleBones(ctx, C, v) {
  const far = new Path2D(), nr = new Path2D();
  for (let i = 0; i < 15; i++) { const x = -1960 + i * 62; if (abs(x + 1445) < 44) continue; const s = x < -1445 ? SPINE[0] : SPINE[1], top = Y(at(s, x)) + 22, L = 230 * sin(min(1, 0.25 + i / 17) * PI) ** 0.5 + 60, b = min(top + L * 1.15, coastY(x) + 8); far.moveTo(x + 12, top); far.bezierCurveTo(x + 66, top + L * 0.25, x + 74, top + L * 0.7, x + 22, b); nr.moveTo(x, top); nr.bezierCurveTo(x - 62, top + L * 0.2, x - 70, top + L * 0.72, x - 8, b); }
  ctx.strokeStyle = '#1a2550'; ctx.lineWidth = 8; ctx.stroke(far); ctx.strokeStyle = 'rgba(170,195,250,0.34)'; ctx.lineWidth = 1.2; ctx.stroke(far); ctx.strokeStyle = '#51639c'; ctx.lineWidth = 9; ctx.stroke(nr); glow(ctx, nr, BONE, '#fff', 1.3, 0.75);
  // the spine: each bone with its two wings; lit where you have been
  const vb = new Path2D(), q = new Path2D(); for (const b of C.bones) { if (!inV(v, b.x - 30, b.x + 30) || b.x > -1090) continue; const s = 0.7 + 0.3 * sin(max(0, min(1, (b.x + 2340) / 1200)) * PI); vb.rect(b.x - 17, b.y, 34, 24 * s); q.moveTo(b.x - 5, b.y + 22 * s); q.lineTo(b.x - 14, b.y + 44 * s); q.lineTo(b.x + 6, b.y + 24 * s); }
  ctx.fillStyle = '#4a5c96'; ctx.fill(vb); ctx.fill(q); glow(ctx, vb, BONE, '#fff', 0.9, 0.7); glow(ctx, q, BONE, '#fff', 0.9, 0.5);
  // the head: a long beak of bone, its jaw along the ground; the hollow an eye was in
  const sk = poly([[-1118, Y(150)], [-1050, Y(158)], [-970, Y(196)], [-860, Y(176)], [-770, Y(96)], [-716, Y(30)], [-742, Y(16)], [-850, Y(70)], [-960, Y(72)], [-1050, Y(64)], [-1112, Y(92)]]), jw = new Path2D(), d = new Path2D(); jw.moveTo(-1090, Y(70)); jw.quadraticCurveTo(-1030, Y(-110), -880, Y(-134)); jw.quadraticCurveTo(-790, Y(-100), -724, Y(4)); jw.quadraticCurveTo(-800, Y(-76), -880, Y(-104)); jw.quadraticCurveTo(-1000, Y(-84), -1062, Y(66)); jw.closePath();
  const g = ctx.createLinearGradient(0, Y(196), 0, Y(20)); g.addColorStop(0, '#7d92cc'); g.addColorStop(1, '#2a3668'); ctx.fillStyle = g; ctx.fill(sk); ctx.fillStyle = '#36447c'; ctx.fill(jw); d.moveTo(-1040, Y(150)); d.quadraticCurveTo(-900, Y(140), -748, Y(40)); d.moveTo(-968, Y(190)); d.lineTo(-950, Y(150)); d.moveTo(-1060, Y(100)); d.quadraticCurveTo(-940, Y(96), -800, Y(62)); ctx.strokeStyle = 'rgba(20,28,64,0.7)'; ctx.lineWidth = 2; ctx.stroke(d); ctx.fillStyle = '#070c22'; ctx.beginPath(); ctx.ellipse(-1012, Y(116), 25, 18, -0.2, 0, PI * 2); ctx.fill(); add(ctx, () => lamp(ctx, -1012, Y(116), 40, '95,242,255', 0.4)); glow(ctx, sk, BONE, '#fff', 1.3, 0.9); glow(ctx, jw, BONE, '#fff', 1.1, 0.7);
  for (const b of C.bones) if (b.lit > 0.02 && inV(v, b.x - 60, b.x + 60)) add(ctx, () => { lamp(ctx, b.x, b.y + 8, 66, '95,242,255', 0.55 * b.lit); ctx.fillStyle = `rgba(200,252,255,${0.7 * b.lit})`; if (b.x < -1090) ctx.fillRect(b.x - 16, b.y + 1, 32, 20); });
}

export function drawCoastBack(R, v, C) {
  if (v.x0 > -200) return; const { ctx } = R, t = R.t, L = C.light;
  // ---- the sea-pinks and the grass, on the headland; sheep, asleep on their feet
  if (inV(v, -9300, -5980)) {
    const st = new Path2D(), hd = [new Path2D(), new Path2D()]; for (let i = max(0, floor((v.x0 + 9300) / 27)); i < 124 && i * 27 - 9300 < v.x1; i++) { const x = -9300 + i * 27 + 16 * hash(i); if (x > -5990 || hash(i + 50) < 0.25) continue; const y = coastY(x) + 2, h = 12 + 22 * hash(i + 2), s = 3 * sin(t * 1.5 + x * 0.02); st.moveTo(x, y); st.quadraticCurveTo(x, y - h * 0.6, x + s, y - h); const p = hd[i & 1]; p.moveTo(x + s + 4, y - h); p.arc(x + s, y - h, 2.4 + 2 * hash(i + 9), 0, PI * 2); }
    ctx.strokeStyle = 'rgba(120,220,220,0.45)'; ctx.lineWidth = 1.2; ctx.stroke(st); ctx.fillStyle = '#ff9ad8'; ctx.fill(hd[0]); ctx.fillStyle = '#c8a8ff'; ctx.fill(hd[1]);
  }
  if (inV(v, LAMP.x - 3400, LAMP.x + 3400)) beam(ctx, L, false);
  if (inV(v, COT.x0 - 60, COT.x1 + 60)) cottage(ctx, t);
  if (inV(v, -7640, -7360)) tower(ctx, C, t);
  // the hoist: its arm, its rope, its basket
  if (inV(v, -7700, -7500)) { const y = mix(HOIST.y0, HOIST.y1, C.hoist.u), x = HOIST.x, p = new Path2D(), b = poly([[x - 36, y], [x + 36, y], [x + 28, y + 30], [x - 28, y + 30]]), w = new Path2D(); line(p, -7520, Y(1150), x, Y(1150)); line(p, -7520, Y(1110), x + 20, Y(1150)); line(p, x, Y(1150), x, y - 44); line(p, x, y - 44, x - 34, y); line(p, x, y - 44, x + 34, y); for (let k = -2; k <= 2; k++) line(w, x + k * 13, y + 2, x + k * 10, y + 29); line(w, x - 32, y + 15, x + 32, y + 15); glow(ctx, p, GOLD, GOLDC, 1.2, 0.75); ctx.fillStyle = '#4a3016'; ctx.fill(b); ctx.strokeStyle = 'rgba(255,220,150,0.5)'; ctx.lineWidth = 1.2; ctx.stroke(w); glow(ctx, b, GOLD, GOLDC, 1.4, 0.9); }
  for (const [x, f, i] of [[-8290, 1, 0], [-8120, -1, 1], [-7300, 1, 2], [-7236, 1, 3], [-7080, -1, 4]]) if (inV(v, x - 40, x + 40)) sheep(ctx, x + 14 * sin(t * 0.05 + i * 2), coastY(x) + 1, f, t, i);
  // a fence along the edge; nets, hung to dry
  if (inV(v, -7180, -6300)) { const p = new Path2D(), r = new Path2D(); let last = null; for (let x = -7170; x < -6340; x += 62) { const y = coastY(x); line(p, x, y + 4, x + 3 * sin(x), y - 34); if (last) { r.moveTo(last[0], last[1]); r.quadraticCurveTo((last[0] + x) / 2, (last[1] + y - 30) / 2 + 9, x, y - 30); } last = [x, y - 30]; } glow(ctx, p, '#7f92cc', '#fff', 1.6, 0.5); ctx.strokeStyle = 'rgba(170,190,240,0.4)'; ctx.lineWidth = 1.1; ctx.stroke(r); }
  if (inV(v, -6820, -6660)) { const b = new Path2D(), d = new Path2D(); b.moveTo(-6812, Y(416)); b.quadraticCurveTo(-6800, Y(476), -6742, Y(476)); b.quadraticCurveTo(-6684, Y(476), -6672, Y(412)); b.closePath(); for (const h of [430, 446, 460]) { d.moveTo(-6808, Y(h)); d.quadraticCurveTo(-6742, Y(h + 12), -6676, Y(h - 3)); } ctx.fillStyle = '#12586a'; ctx.fill(b); ctx.strokeStyle = 'rgba(190,250,255,0.35)'; ctx.lineWidth = 1.2; ctx.stroke(d); glow(ctx, b, CYAN, '#fff', 1.2, 0.8); }
  // ---- the beach: the run of the surf up it, alight; her
  if (inV(v, -6060, -4400)) for (let k = 0; k < 2; k++) { const u = (t * 0.16 + k * 0.5) % 1, r = sin(u * PI) ** 0.7, p = new Path2D(); for (let x = max(-6050, floor(v.x0 / 26) * 26); x < min(-4440, v.x1 + 26); x += 26) { const y = coastY(x) - 3 - (14 + 7 * sin(x * 0.011 + k * 3) + 4 * sin(x * 0.034 + t * 0.5)) * (1.6 - r); x < -6020 || x <= v.x0 - 1 ? p.moveTo(x, y) : p.lineTo(x, y); } glow(ctx, p, CYAN, '#fff', 1.7, 0.75 * r * (1 - u * 0.4)); }
  if (inV(v, -6000, -4800)) { shipReal(ctx, L, t); shipGhost(ctx, L, t); }
  if (inV(v, SHIP.nest[0] - 130, SHIP.nest[0] + 130)) { const x = SHIP.nest[0] + 24, y = Y(SHIP.nest[1] + 40) + 2 * sin(t * 1.3), q = poly([[x - 6, y - 9], [x + 6, y - 9], [x + 8, y + 9], [x - 8, y + 9]]); add(ctx, () => lamp(ctx, x, y, 110, '255,206,120', 0.5 + 0.08 * sin(t * 5))); ctx.fillStyle = '#fff0c0'; ctx.fill(q); glow(ctx, q, GOLD, '#fff', 1.1, 1); if (L.k > 0.05) { const n = new Path2D(); n.moveTo(-5600, Y(778)); n.lineTo(-5592, Y(748)); n.lineTo(-5528, Y(748)); n.lineTo(-5520, Y(778)); line(n, -5600, Y(778), -5520, Y(778)); glow(ctx, n, '#bfeaff', '#fff', 1.3, L.k); } }   // (her masthead light: it is there whether she is or not)
  if (inV(v, -4900, -4500)) for (const [x, f, s, i] of [[-4870, -1, 0.8, 1]]) seal(ctx, x, coastY(x) + 2, s, f, t, 0, i);
  // ---- the cave: its far wall, wet, and the pools' light moving on it
  if (inV(v, -4560, -2700)) {
    const w = new Path2D(); w.moveTo(-4530, coastY(-4530) + 4); w.lineTo(-4500, Y(150)); for (const r of ROCK) { for (const [x, y] of r.low) w.lineTo(x, y - 6); } w.lineTo(-2716, Y(120)); w.lineTo(-2696, coastY(-2696) + 4); for (let i = COAST.length - 1; i >= 0; i--) if (COAST[i][0] < -2700 && COAST[i][0] > -4530) w.lineTo(COAST[i][0], COAST[i][1] + 4); w.closePath();
    const g = ctx.createLinearGradient(0, Y(300), 0, Y(-300)); g.addColorStop(0, '#0c1236'); g.addColorStop(0.6, '#10305c'); g.addColorStop(1, '#0e5a7a'); ctx.fillStyle = g; ctx.fill(w); ctx.save(); ctx.clip(w);
    const f = new Path2D(); for (let i = 0; i < 20; i++) { const x = -4500 + i * 92 + 30 * hash(i); f.moveTo(x, Y(300)); f.lineTo(x + 40 * (hash(i + 3) - 0.5), Y(120 + 60 * hash(i))); f.lineTo(x + 70, Y(-20 - 60 * hash(i + 5))); f.lineTo(x + 40, Y(-320)); if (hash(i + 8) > 0.4) { f.moveTo(x, Y(120 + 60 * hash(i))); f.lineTo(x + 90, Y(170)); } } ctx.strokeStyle = 'rgba(150,170,255,0.16)'; ctx.lineWidth = 1.5; ctx.stroke(f);
    add(ctx, () => {
      for (let i = 0; i < 2; i++) { const P = POOLS[i], cx = (P.x0 + P.x1) / 2, br = i ? 0.75 + 0.5 * C.blow.draw : 1; lamp(ctx, cx, Y(-130), 520, i ? '150,120,255' : '70,230,255', 0.5 * br); }
      // caustics: the water's own light, thrown up on the stone
      ctx.lineWidth = 2.2; for (let i = 0; i < 2; i++) { const P = POOLS[i], cx = (P.x0 + P.x1) / 2, p = new Path2D(); for (let k = 0; k < 15; k++) { const h = 20 + 236 * hash(k + i * 9), x = cx + (hash(k * 3 + i) - 0.5) * 760 + 14 * sin(t * 0.7 + k), w2 = 34 + 50 * hash(k + 4), b = 9 * sin(t * 1.5 + k * 2); p.moveTo(x - w2, Y(h)); p.bezierCurveTo(x - w2 * 0.4, Y(h + 14 + b), x + w2 * 0.2, Y(h - 12 + b), x + w2, Y(h + 5)); p.moveTo(x - w2 * 0.6, Y(h - 16)); p.bezierCurveTo(x, Y(h - 4 - b), x + w2 * 0.5, Y(h - 22), x + w2 * 0.9, Y(h - 9 + b)); } ctx.strokeStyle = i ? 'rgba(170,150,255,0.24)' : 'rgba(110,240,255,0.26)'; ctx.stroke(p); }
      // moonlight, down the shaft, and in at the two mouths
      const s = ctx.createLinearGradient(0, Y(640), 0, Y(-300)); s.addColorStop(0, 'rgba(190,225,255,0.4)'); s.addColorStop(1, 'rgba(150,200,255,0.05)'); ctx.fillStyle = s; ctx.fill(poly([[-3420, Y(640)], [-3270, Y(640)], [-3225, Y(-300)], [-3480, Y(-300)]])); lamp(ctx, -4560, Y(60), 420, '90,190,230', 0.35); lamp(ctx, -2690, Y(60), 380, '90,190,230', 0.35);
    }); ctx.restore();
    add(ctx, () => { const s = ctx.createLinearGradient(0, Y(760), 0, Y(300)); s.addColorStop(0, 'rgba(190,225,255,0)'); s.addColorStop(1, 'rgba(176,215,255,0.27)'); ctx.fillStyle = s; ctx.fill(poly([[-3420, Y(300)], [-3420, Y(760)], [-3270, Y(760)], [-3270, Y(300)]])); });
    // what lives on its wall: anemones, open to the wet
    for (let i = 0; i < 16; i++) { const x = -4420 + i * 108 + 30 * hash(i + 2), y = coastY(x) + 2; if (!inV(v, x - 40, x + 40) || abs(x - BLOW.x) < 80) continue; const c = [PINK, CYAN, VIO][i % 3], p = new Path2D(), q = 7 + 6 * hash(i), n = 7; for (let k = 0; k < n; k++) { const a = -PI * (0.12 + 0.76 * k / (n - 1)), s = 3 * sin(t * 1.6 + k + i); p.moveTo(x + cos(a) * 5, y - 11); p.quadraticCurveTo(x + cos(a) * q * 1.6, y - 13 + sin(a) * q, x + cos(a) * q * 2 + s, y - 14 + sin(a) * q * 2.2); } add(ctx, () => lamp(ctx, x, y - 18, 56, ['255,140,210', '95,242,255', '180,140,255'][i % 3], 0.26)); ctx.fillStyle = '#1c1c46'; ctx.fillRect(x - 6, y - 13, 12, 13); glow(ctx, p, c, '#fff', 1.4, 0.8); }
    for (const [x, f, i] of [[-3700, 1, 2], [-3010, -1, 3]]) if (inV(v, x - 100, x + 100)) seal(ctx, x, coastY(x) + 2, 0.72, f, t, 0, i);
  }
  // ---- the bay: posts along the road, a lamp on every other; the bones
  if (inV(v, -2600, -640)) {
    const p = new Path2D(), W = []; for (let i = 0; i < 9; i++) { const x = -2460 + i * 212; if (x > -1660 && x < -1180) continue; const y = coastY(x) + 6, h = 128 + 8 * sin(i * 3), l = 5 * sin(i * 7); p.moveTo(x - 5, y); p.lineTo(x - 4 + l, y - h); p.lineTo(x + 4 + l, y - h); p.lineTo(x + 5, y); if (i & 1) W.push([x + l, y - h - 12]); } ctx.fillStyle = '#1c2752'; ctx.fill(p); glow(ctx, p, WOOD, '#fff', 1, 0.6);
    for (const [x, y] of W) { add(ctx, () => lamp(ctx, x, y, 120, '255,206,120', 0.42 + 0.05 * sin(t * 6 + x))); ctx.fillStyle = '#fff0c0'; ctx.fillRect(x - 5, y - 8, 10, 16); const q = new Path2D(); q.rect(x - 7, y - 10, 14, 20); glow(ctx, q, GOLD, GOLDC, 0.9, 0.9); }
    if (inV(v, -2360, -680)) whaleBones(ctx, C, v);
  }
}

export function drawCoastMid(R, v, C) {
  if (v.x0 > -200) return; const { ctx } = R, t = R.t;
  // ---- the rock over the cave: its mass, its broken faces, its wet underside
  for (const r of ROCK) if (inV(v, r.x0 - 30, r.x1 + 30)) {
    const p = new Path2D(); r.top.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); for (let i = r.low.length - 1; i >= 0; i--) p.lineTo(...r.low[i]); p.closePath(); const g = ctx.createLinearGradient(0, Y(640), 0, Y(200)); g.addColorStop(0, '#1b2350'); g.addColorStop(1, '#0a0e28'); ctx.fillStyle = g; ctx.fill(p); ctx.save(); ctx.clip(p); strataUnder(R, r.top, v); ctx.restore();
    const lo = new Path2D(), dr = new Path2D(), tp = new Path2D(); r.low.forEach(([x, y], i) => i ? lo.lineTo(x, y) : lo.moveTo(x, y)); lo.moveTo(r.x0, r.top[0][1]); lo.lineTo(...r.low[0]); lo.moveTo(r.x1, r.top[r.top.length - 1][1]); lo.lineTo(...r.low[r.low.length - 1]); glow(ctx, lo, '#6fb8e8', PALE, 1.3, 0.7);
    // stone hung in teeth, a drop at the end of each
    for (let x = r.x0 + 26; x < r.x1 - 14; x += 38) { const y = at(r.low, x), h = 14 + 46 * hash(x) ** 2; dr.moveTo(x - 8, y - 2); dr.lineTo(x + 2, y + h); dr.lineTo(x + 9, y - 2); } ctx.fillStyle = '#0d1332'; ctx.fill(dr); glow(ctx, dr, '#6fb8e8', PALE, 0.9, 0.5); ctx.fillStyle = PALE; for (let x = r.x0 + 26; x < r.x1 - 14; x += 38) { if (!inV(v, x, x)) continue; const y = at(r.low, x) + 14 + 46 * hash(x) ** 2, u = (t * 0.5 + hash(x + 1) * 3) % 3, fy = coastY(x); ctx.globalAlpha = 0.9; if (u < 0.6) ctx.fillRect(x + 1, y + (fy - y) * u * u * 2.77, 2, 6); else ctx.fillRect(x + 1, y, 2, 2 + min(3, u)); } ctx.globalAlpha = 1;
    r.top.forEach(([x, y], i) => i ? tp.lineTo(x, y) : tp.moveTo(x, y)); glow(ctx, tp, VIO, '#fff', 2.2, 1); if (R.lit) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = R.lit.style; ctx.lineWidth = 3; ctx.stroke(tp); ctx.globalCompositeOperation = 'source-over'; }
    const tf = new Path2D(); for (let x = r.x0 + 8; x < r.x1 - 6; x += 15) { const y = at(r.top, x), s = 2 * sin(t * 1.5 + x * 0.02); tf.moveTo(x, y); tf.lineTo(x - 3 + s, y - 9 - 8 * hash(x)); tf.moveTo(x + 2, y); tf.lineTo(x + 5 + s, y - 6 - 6 * hash(x + 1)); } ctx.strokeStyle = 'rgba(150,220,235,0.5)'; ctx.lineWidth = 1.1; ctx.stroke(tf);
  }
  // the stair of ledges up its near end: each a shelf of the same rock
  if (inV(v, -4940, -4440)) { const b = new Path2D(), e = new Path2D(), cr = new Path2D(); for (const [a, c, h] of STAIR) { b.moveTo(a, Y(h - 5)); b.lineTo(a + 14, Y(h)); b.lineTo(c - 14, Y(h)); b.lineTo(c, Y(h - 5)); const f = coastY((a + c) / 2) + 8, y = Y(h); b.lineTo(c - 13, y + 46); b.lineTo(c - 22, mix(y, f, 0.55)); b.lineTo(c - 2, f); b.lineTo(a - 4, f); b.lineTo(a + 20, mix(y, f, 0.6)); b.lineTo(a + 9, y + 52); b.closePath(); cr.moveTo(a + 9, y + 52); cr.lineTo((a + c) / 2, y + 74); cr.lineTo(c - 13, y + 46); cr.moveTo((a + c) / 2, y + 74); cr.lineTo((a + c) / 2 - 8, mix(y, f, 0.6)); cr.lineTo((a + c) / 2 + 10, f); cr.moveTo((a + c) / 2 - 8, mix(y, f, 0.6)); cr.lineTo(a + 20, mix(y, f, 0.6)); } ctx.fillStyle = '#141b42'; ctx.fill(b); ctx.strokeStyle = 'rgba(150,170,255,0.22)'; ctx.lineWidth = 1.4; ctx.stroke(cr); glow(ctx, b, '#6f8fe0', '#fff', 1, 0.55); for (const [a, c, h] of STAIR) { e.moveTo(a, Y(h - 5)); e.lineTo(a + 14, Y(h)); e.lineTo(c - 14, Y(h)); e.lineTo(c, Y(h - 5)); } glow(ctx, e, VIO, '#fff', 2.2, 1); }
  for (const b of C.petrels) if (inV(v, b.x - 700, b.x + 700)) petrel(ctx, b, t);
  // ---- what else is stood on: the brightest lines
  const dk = new Path2D(), D = pts => pts.forEach(([x, h], i) => i ? dk.lineTo(x, Y(h)) : dk.moveTo(x, Y(h))); D([[COT.x0 - 18, COT.eave - 6], [(COT.x0 + COT.x1) / 2, COT.ridge], [COT.x1 + 18, COT.eave - 6]]); D([[-7576, 1058], [-7384, 1058]]); D([[-6800, 452], [-6770, 474], [-6715, 474], [-6684, 450]]); for (const [a, b, h] of REAL) D([[a, h - 5], [a + 14, h], [b - 14, h], [b, h - 5]]); for (const s of SPINE) D(s); glow(ctx, dk, '#c8d4ff', '#ffffff', 2.2, 1);
  // ---- the skerry, and whose it is
  if (inV(v, SEAL.x - 160, SEAL.x + 160)) { const x = SEAL.x, r = poly([[x - 58, Y(SEAL.h + 2)], [x + 60, Y(SEAL.h + 2)], [x + 74, Y(-260)], [x + 96, Y(-410)], [x - 92, Y(-410)], [x - 70, Y(-240)]]), u = min(1, C.sealT / 0.9), up = C.sealT < 0.9 ? sin(u * PI) : 0; ctx.fillStyle = '#121a40'; ctx.fill(r); glow(ctx, r, '#6f8fe0', '#fff', 1.1, 0.6); seal(ctx, x - 4, Y(SEAL.h) + 2 - 16 * up, 1.02, 1, t, 0.35 + up, 5); }
  for (const c of C.crabs) if (inV(v, c.x - 120, c.x + 120)) hermit(ctx, c, t);
}

export function drawCoastFront(R, v, C) {
  if (v.x0 > -200) return; const { ctx } = R, t = R.t;
  // ---- the ground's own dress: sand, rippled, wet; the road's setts
  const skin = (a, b, d, c0, c1) => { const x0 = max(a, v.x0), x1 = min(b, v.x1); if (x1 <= x0) return; const p = new Path2D(), X = []; for (let x = floor(x0 / 60) * 60; x < x1 + 60; x += 60) X.push(max(x0, min(x1, x))); X.forEach((x, i) => i ? p.lineTo(x, coastY(x)) : p.moveTo(x, coastY(x))); for (const x of X.reverse()) p.lineTo(x, coastY(x) + d * ss((x - a) / 260) * ss((b - x) / 260)); p.closePath(); const y0 = coastY((a + b) / 2), g = ctx.createLinearGradient(0, y0 - 20, 0, y0 + d); g.addColorStop(0, c0); g.addColorStop(1, c1); ctx.fillStyle = g; ctx.fill(p); };
  skin(-6040, -4560, 130, 'rgba(96,140,200,0.42)', 'rgba(60,90,170,0)');
  if (inV(v, -6040, -4560)) { const p = new Path2D(), s = new Path2D(); for (let i = max(0, floor((v.x0 + 6040) / 46)); i < 32 && i * 46 - 6040 < v.x1; i++) for (let k = 0; k < 3; k++) { const x = -6030 + i * 46 + 20 * hash(i + k * 7), y = coastY(x) + 12 + k * 21 + 6 * hash(i * 3 + k); p.moveTo(x, y); p.quadraticCurveTo(x + 13, y - 4, x + 28, y); if (hash(i * 5 + k) > 0.86) for (let q = 0; q < 5; q++) { const a = q / 5 * PI * 2 + i; line(s, x + 10, y + 8, x + 10 + cos(a) * 7, y + 8 + sin(a) * 6); } } ctx.strokeStyle = 'rgba(180,220,255,0.3)'; ctx.lineWidth = 1.2; ctx.stroke(p); glow(ctx, s, PINK, '#fff', 1.6, 0.7); }
  skin(-2560, -1650, 60, 'rgba(110,130,210,0.35)', 'rgba(60,80,170,0)'); skin(-1190, -700, 60, 'rgba(110,130,210,0.35)', 'rgba(60,80,170,0)');
  if (inV(v, -2440, -700)) { const p = new Path2D(); for (let x = -2430; x < -720; x += 34) { if (x > -1664 && x < -1186 || !inV(v, x, x + 34)) continue; const y = coastY(x), y1 = coastY(x + 30); p.moveTo(x, y + 2); p.lineTo(x + 30, y1 + 2); p.lineTo(x + 28, y1 + 15); p.lineTo(x + 3, y + 15); p.closePath(); } ctx.fillStyle = 'rgba(150,170,240,0.13)'; ctx.fill(p); ctx.strokeStyle = 'rgba(190,210,255,0.42)'; ctx.lineWidth = 1.2; ctx.stroke(p); }
  // ---- water: lit from inside, over the bed it lies on
  const sheet = (a, b, y, c, k) => {
    const x0 = max(a, v.x0), x1 = min(b, v.x1); if (x1 <= x0) return; ctx.save(); const bed = new Path2D(); bed.moveTo(x0, y - 60); for (let x = x0; ; x = min(x1, x + 20)) { bed.lineTo(x, coastY(x)); if (x >= x1) break; } bed.lineTo(x1, y - 60); bed.closePath(); ctx.clip(bed);
    const s = new Path2D(); for (let x = x0; ; x = min(x1, x + 18)) { const yy = y + 2.2 * sin(x * 0.024 + t * 1.6) + 1.4 * sin(x * 0.061 - t * 1.1); x === x0 ? s.moveTo(x, yy) : s.lineTo(x, yy); if (x >= x1) break; } const f = new Path2D(s); f.lineTo(x1, y + 420); f.lineTo(x0, y + 420); f.closePath(); const g = ctx.createLinearGradient(0, y, 0, y + 260); g.addColorStop(0, `rgba(${c},${0.42 * k})`); g.addColorStop(0.3, `rgba(${c},${0.26 * k})`); g.addColorStop(1, `rgba(40,60,170,${0.34 * k})`); ctx.fillStyle = g; ctx.fill(f);
    add(ctx, () => { ctx.fillStyle = PALE; for (let i = floor(x0 / 37); i * 37 < x1; i++) { const q = (t * 0.09 + hash(i)) % 1, X = i * 37 + 12 * sin(t * 0.8 + i), YY = y + 14 + (1 - q) * 200 * hash(i + 3); ctx.globalAlpha = 0.75 * sin(q * PI); ctx.fillRect(X, YY, 2.6, 2.6); } ctx.globalAlpha = 1; });
    glow(ctx, s, CYAN, '#fff', 2, 0.95); ctx.restore();
  };
  sheet(POOLS[0].x0 - 10, POOLS[0].x1 + 10, Y(C.pool[0]), '60,220,255', 1); sheet(POOLS[1].x0 - 10, POOLS[1].x1 + 10, Y(C.pool[1]), '130,120,255', 1);
  if (inV(v, BAY.x0, BAY.x1)) sheet(BAY.x0, BAY.x1, Y(C.tide), '60,190,240', 0.9);
  // ---- the blowhole: the draw, and then all of it at once
  if (inV(v, BLOW.x - 260, BLOW.x + 260)) {
    const B = C.blow, x = BLOW.x, y0 = Y(C.pool[1]); if (B.draw > 0.05) { const p = new Path2D(); for (let i = 0; i < 12; i++) { const u = (t * 1.1 + i / 12) % 1, a = i * 1.7 + t * 5, r = 80 * (1 - u); p.moveTo(x + cos(a) * r + 9, y0 + 4 + 40 * u); p.ellipse(x, y0 + 4 + 40 * u, r + 9, 7 * (1 - u) + 1, 0, 0, PI); } ctx.strokeStyle = `rgba(200,230,255,${0.4 * B.draw})`; ctx.lineWidth = 1.3; ctx.stroke(p); }
    // breath out of the hole, always a little; and when it goes, a pillar
    add(ctx, () => { ctx.fillStyle = 'rgba(200,235,255,0.05)'; for (let i = 0; i < 7; i++) { const u = (t * 0.3 + i / 7) % 1; ctx.beginPath(); ctx.arc(x + 14 * sin(t + i), Y(560 + 190 * u), 22 + 34 * u, 0, PI * 2); ctx.fill(); }
      if (B.k > 0.02) { const top = Y(-100 + 980 * min(1, B.k)), g = ctx.createLinearGradient(x - 74, 0, x + 74, 0); g.addColorStop(0, 'rgba(120,220,255,0)'); g.addColorStop(0.3, `rgba(130,225,255,${0.3 * B.k})`); g.addColorStop(0.5, `rgba(235,252,255,${0.55 * B.k})`); g.addColorStop(0.7, `rgba(130,225,255,${0.3 * B.k})`); g.addColorStop(1, 'rgba(120,220,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - 74, top + 40, 148, Y(-250) - top - 40); const p = new Path2D(); for (let i = 0; i < 46; i++) { const u = (t * (1.7 + hash(i)) + hash(i + 9)) % 1, X = x + (hash(i * 3) - 0.5) * 118, yy = mix(Y(-200), top, u); p.moveTo(X, yy); p.lineTo(X + 2, yy + 46); } for (let i = 0; i < 30; i++) { const u = (t * 1.1 + hash(i + 60)) % 1, a = -PI / 2 + (hash(i * 5) - 0.5) * 2.6, r = 230 * u, X = x + cos(a) * r, yy = top + 40 + sin(a) * r * 0.8 + 300 * u * u; p.moveTo(X, yy); p.lineTo(X + cos(a) * 14, yy + sin(a) * 8 + 16 * u); } ctx.strokeStyle = `rgba(225,250,255,${0.8 * B.k})`; ctx.lineWidth = 2.1; ctx.stroke(p); } });
  }
  if (inV(v, LAMP.x - 2800, LAMP.x + 2800)) beam(ctx, C.light, true);
}
