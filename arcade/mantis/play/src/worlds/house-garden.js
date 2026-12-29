/*
 * The garden behind THE HOUSE (house.js): a family's, late in the afternoon, from an insect's
 * height. World x -7,900 to -440, and 560 below the kitchen's sill; you go in at the window.
 * The rule is the house's: everything is enormous, and moves on its own time.
 *
 *   1  the lawn          -7,900 to -5,850: LOW the grass; MIDDLE a truck left out, the daisies,
 *                        the mower, which goes up and down and takes you; HIGH the sprinkler: be
 *                        on it as it points up, and its water has you over to the birdbath
 *   2  the dog           -5,850 to -4,000: asleep. LOW past him; MIDDLE up his tail (it is not
 *                        asleep) onto his back, which goes up and down; and his breath
 *   3  where they play   -4,000 to -2,300: MIDDLE the swing, off its front end; HIGH the
 *                        trampoline, up to the washing line
 *   4  the back step     -2,300 to -440: the potting table, the steps, the porch; the window open
 *
 * Heights are written up from the lawn; y is down.
 */
import { makeMover } from '../traps.js';
import { makeDriven } from '../plants.js';
import { glow } from '../draw.js';
import { hash, ss, mod, P, pg, pl, seg, inV, sheet, lay, strips, lamp, stepOff } from './drawn.js';
const { sin, cos, abs, max, min, floor, round, PI, atan2, hypot } = Math, TAU = PI * 2;
const SUN = '#ffd27a', CREAM = '#fff4d8', GRASS = '#a8e86a', GRC = '#f4ffd8', RED = '#ff6a5a', BLUE = '#6ab8ff', YEL = '#ffe066', PINK = '#ff8ad0', WOOD = '#e0a060', DOG = '#ffb868';
const LAWN = 560, y = h => LAWN - h, up = pts => pts.map(([x, h]) => [x, y(h)]);

export const GARDEN0 = -7900, WALL = -440, KILL = 1300;
export const TURF = Object.assign(up([[-9100, 90], [-7900, 70], [-7300, 20], [-6700, 0], [-6200, 30], [-5750, 84], [-5300, 60], [-4400, 50], [-3900, 20], [-3000, 0], [-2300, 26], [-1700, 40], [-1560, 40]]), { body: 'rock' });
const STEP = [[-1500, 156], [-1340, 260], [-1180, 362], [-1020, 464], [-860, LAWN]];
export const STEPS = Object.assign([[-1560, y(40)], ...STEP.flatMap(([x, h], i) => [[x, y(i ? STEP[i - 1][1] : 40)], [x, y(h)]]), [WALL, 0]], { body: 'stone', paved: true });
const at = (Q, x) => { if (x <= Q[0][0]) return Q[0][1]; for (let i = 1; i < Q.length; i++) if (x < Q[i][0]) { const [ax, ay] = Q[i - 1], [bx, by] = Q[i]; return bx === ax ? by : ay + (by - ay) * (x - ax) / (bx - ax); } return Q[Q.length - 1][1]; };
export const turfY = x => x < -1560 ? at(TURF, x) : at(STEPS, x);
const gh = x => LAWN - turfY(x);
const SPR = { x: -6830, h: 116, T: 6.4, A: 0.95 }, MOW = { x0: -6500, x1: -5420, v: 165, rest: 1.1, h: 116 }, BATH = [-5730, -5520, 470];
const DAISY = [[-7130, 236], [-6990, 330], [-6300, 260]], TRUCK = { x: -7430 };
const BACK = [[-5140, 104], [-5075, 232], [-4960, 306], [-4790, 334], [-4600, 340], [-4430, 312], [-4330, 276], [-4240, 288], [-4140, 262], [-4060, 196], [-4010, 122]], TAILX = -5290;
const SWING = { x: -3560, h: 1010, L: 850, A: 0.6, T: 4.4 }, TRAMP = { x0: -2990, x1: -2430, h: 212 }, WASH = [-2900, -2060, 720];
const BENCH = [-2010, -1650, 400], SHELF = [-2000, -1730, 600], POT = { x: -1880, h: 600 }, PORCH = [-930, -560, 930], ROSE = [[-1130, -960, 740]];

export function buildGarden(ledge) {
  const L = (a, b, h, d = 13) => ledge(a, b, y(h), d);
  const W = {
    polys: [L(...BATH), L(TRUCK.x - 128, TRUCK.x - 6, gh(TRUCK.x) + 128), L(TRUCK.x + 4, TRUCK.x + 92, gh(TRUCK.x) + 176), L(...BENCH), L(...SHELF), L(...PORCH), ...ROSE.map(r => L(...r)), L(-2330, -2215, 232)],
    wall: Object.assign([[WALL - 22, -640], [WALL - 22, -3400]], { slick: true }),
    th: 0, thv: 0, daisy: DAISY.map(() => ({ d: 0, v: 0, was: false })), mow: { x: MOW.x0, f: 1 }, tail: { t: 0, st: 'rest', a: 0 }, br: 0, swing: { a: 0, w: 0, was: false }, tr: { d: 0, v: 0, x: (TRAMP.x0 + TRAMP.x1) / 2 }, robin: 0, sc: null,
    checkpoints: [-7700, -5920, -5380, -3930, -2370, -700].map(x => ({ x, y: turfY(x) })),
    hints: [
      { x: -7640, y: y(330), title: 'THE GARDEN', line: 'someone left the kitchen window open · it is a long way, at your size' },
      { x: -6900, y: y(560), title: 'THE SPRINKLER', line: 'it goes over, and back · be on it as it points up' },
      { x: -5250, y: y(560), title: 'THE DOG', line: 'asleep, all but his tail · walk softly, or do not' },
      { x: -3900, y: y(470), title: 'THE SWING', line: 'jump off the front of it · it lends you all it has' },
      { x: -2700, y: y(470), title: 'THE TRAMPOLINE', line: 'land on it with {jump} held · the washing is up there' },
      { x: -1420, y: y(620), title: 'THE BACK STEP', line: 'up, and in at the window' },
    ],
    secret: { id: 'pot', x: POT.x, y: y(POT.h) - 34, r: 58, title: 'IN THE FLOWERPOT', line: 'a matchbox, a leaf for a blanket · in crayon on the lid: IN CASE' },
    hang({ add, calm }) {
      const mv = (half, f, o) => { const p = add(makeMover(half, f, { r: 4, n: 3, ...o })); p.noDraw = true; return p; };
      this.spr = mv(46, () => ({ x: SPR.x, y: y(gh(SPR.x) + SPR.h), a: 0 }));
      this.daisy.forEach((s, i) => { s.pl = mv(58, t => ({ x: DAISY[i][0] + 7 * sin(t * 0.9 + i * 2), y: y(DAISY[i][1]) + s.d, a: 0.05 * sin(t * 0.9 + i * 2) })); });
      const D = (MOW.x1 - MOW.x0) / MOW.v, M = this.mow; M.pl = mv(92, t => { const u = mod(t, 2 * (D + MOW.rest)), g = u < D + MOW.rest, k = g ? min(1, u / D) : 1 - min(1, (u - D - MOW.rest) / D); M.f = g ? 1 : -1; M.go = g ? u < D : u - D - MOW.rest < D; const x = MOW.x0 + (MOW.x1 - MOW.x0) * k; M.x = x; return { x, y: turfY(x) - MOW.h - (M.go ? 1.5 * sin(t * 40) : 0), a: 0 }; });
      // his back: a line of it, up and down as he breathes
      const N = BACK.length, p = BACK.map(([x, h]) => [x, y(h + 55)]); this.dog = add(makeDriven('dog', p, p.map(() => 5), (pl0, t) => { const b = this.breath(t), C = pl0.chains[0].nodes; for (let i = 0; i < N; i++) { const n = pl0.nodes[C[i]], w = sin(PI * min(1, i / 7)) * (i < 7 ? 1 : 0); n.x = p[i][0]; n.y = p[i][1] - 34 * b * w - (i > 6 ? 5 * b : 0); } })); this.dog.noDraw = true;
      this.tl = mv(62, () => ({ x: TAILX, y: turfY(TAILX) - 44 - 74 * this.tail.a, a: -0.5 * this.tail.a }));
      const S = this.swing; S.pl = mv(66, t => { const a = SWING.A * sin(TAU * t / SWING.T); S.w = cos(TAU * t / SWING.T); S.a = a; return { x: SWING.x + SWING.L * sin(a), y: y(SWING.h) + SWING.L * cos(a), a: -a }; });
      const T = this.tr, n2 = 11, q = Array.from({ length: n2 }, (_, k) => [TRAMP.x0 + (TRAMP.x1 - TRAMP.x0) * k / (n2 - 1), y(TRAMP.h)]); T.pl = add(makeDriven('tramp', q, q.map(() => 5), pl0 => { const C = pl0.chains[0].nodes, c = (T.x - TRAMP.x0) / (TRAMP.x1 - TRAMP.x0); for (let k = 0; k < n2; k++) { const u = k / (n2 - 1), w = u < c ? u / c : (1 - u) / (1 - c), n = pl0.nodes[C[k]]; n.x = q[k][0]; n.y = q[k][1] + T.d * w * (1.7 - 0.7 * w); } })); T.pl.noDraw = true;
      const [a, b, h] = WASH, n3 = 13, w = Array.from({ length: n3 }, (_, k) => [a + (b - a) * k / (n3 - 1), y(h)]); this.wash = add(makeDriven('line', w, w.map(() => 4), (pl0, t) => { const C = pl0.chains[0].nodes; for (let k = 0; k < n3; k++) { const u = k / (n3 - 1), n = pl0.nodes[C[k]]; n.x = w[k][0]; n.y = w[k][1] + 46 * sin(PI * u) + 3 * sin(t * 1.4 + k * 0.6) * sin(PI * u); } })); this.wash.noDraw = true;
      for (const [k, x, h2] of [['fly', -7300, 330], ['gnat', -7060, 520], ['fly', -6640, 620], ['gnat', -6480, 720], ['fly', -6300, 760], ['gnat', -6100, 740], ['fly', -5900, 670], ['fly', -5420, 640], ['gnat', -5220, 560], ['fly', -4700, 600], ['gnat', -4480, 560], ['fly', -4090, 470], ['gnat', -3960, 520], ['fly', -3300, 640], ['gnat', -3130, 720], ['fly', -2960, 860], ['fly', -2700, 620], ['gnat', -2500, 880], ['fly', -2260, 900], ['gnat', -1900, 860], ['fly', -1560, 760], ['moth', -1240, 700], ['fly', -1020, 980], ['moth', -700, 1060], ['fly', -640, 760]]) calm(k, x, y(h2));
    },
    breath: t => { const u = mod(t, 4.2) / 4.2; return u < 0.42 ? ss(u / 0.42) : u < 0.5 ? 1 : 1 - ss((u - 0.5) / 0.42); },
    // where the sprinkler's middle stream is at x: up, and over, and down
    jet(x) { const a = this.th, dx = (x - SPR.x) * Math.sign(a || 1), vx = 940 * abs(sin(a)), vy = 940 * cos(a); if (dx < 20 || vx < 60) return null; const T = dx / vx, h = vy * T - 0.5 * 980 * T * T; return h < -SPR.h ? null : turfY(SPR.x) - SPR.h - h; },
    join(m) { const G = this.ground, s = m.surf, x = m.pos.x, sx = m.inputStick ? m.inputStick.x : 0; if (!s || !G || abs(sx) < 0.2) return; const [A, B, C] = [G.turf, G.steps, G.main]; const go = (ch, k, X, d) => { const p = ch.poly; m.setSurface({ ch, k, t: (X - p[k][0]) / (p[k + 1][0] - p[k][0]), side: ch.oneSided }, d, m.inputStick); };
      if (s.ch === A && sx > 0 && x > -1570) go(B, 0, -1552, 1); else if (s.ch === B && sx < 0 && x < -1550 && m.pos.y > y(80)) go(A, A.poly.length - 2, -1568, -1); else if (s.ch === B && sx > 0 && x > WALL - 10) go(C, 0, WALL + 8, 1); else if (s.ch === C && sx < 0 && x < WALL + 10) go(B, B.poly.length - 2, WALL - 8, -1); },
    update(dt, t, m, fx, inp) {
      const alive = m.state !== 'dead', on = p => alive && m.state === 'ground' && !!m.surf && m.surf.ch.plant === p, near = (x, d = 900) => fx && abs(m.pos.x - x) < d, air = alive && m.state === 'air';
      const cast = (vx, vy, p, cols) => { m.leaveSurface(); m.leftT = 0.16; m.vel.x = vx; m.vel.y = vy; if (fx) { fx.sfx('rebound', p); fx.ring(m.pos.x, m.pos.y + 14, cols[0], 90); fx.burst(m.pos.x, m.pos.y + 14, 12, cols, 270); } };
      if (alive && m.state === 'ground') this.join(m);
      const S = this.swing; stepOff(m, dt, on(this.tl) || on(this.dog) || on(this.wash) || on(this.mow.pl) || this.daisy.some(s => on(s.pl)) || on(this.spr));
      // ---- the sprinkler: over, and back. Up is when it has you; and its water carries what is in the air
      const th0 = this.th; this.th = SPR.A * sin(TAU * t / SPR.T); this.thv = this.th - th0;
      if (th0 * this.th <= 0 && th0 !== this.th && on(this.spr)) { const r = this.thv > 0; cast(r ? 440 : 160, r ? -1470 : -1050, 520, ['#a8dcff', '#ffffff']); if (fx) fx.sfx('splash'); }
      if (air) { const j = this.jet(m.pos.x); if (j !== null && abs(m.pos.y - j) < 54) { m.vel.x += Math.sign(this.th) * 760 * dt; m.vel.y -= 2300 * dt; this.wet = (this.wet || 0) + dt; if (this.wet > 0.25) { this.wet = 0; if (fx) fx.burst(m.pos.x, m.pos.y, 5, ['#a8dcff', '#ffffff'], 160); } } }
      if (near(SPR.x, 700) && floor(t * 6) !== floor((t - dt) * 6) && floor(t * 6) % 2 === 0) fx.sfx('whiff');
      // ---- daisies: they nod under you
      for (const s of this.daisy) { const c = on(s.pl); if (c && !s.was) s.v += 130; s.was = c; s.v += ((c ? 15 : 0) - s.d) * 120 * dt - s.v * 3.4 * dt; s.d += s.v * dt; }
      // ---- his tail
      const Q = this.tail; Q.t += dt; if (Q.st === 'rest') { Q.a = max(0, Q.a - dt * 2); if (!on(this.tl)) Q.t = 0; else if (Q.t > 0.55) { Q.st = 'wag'; Q.t = 0; } } else { const u = Q.t / 0.14; Q.a = Q.t < 0.14 ? u * u : max(0, 1 - (Q.t - 0.14) * 1.4) * abs(cos((Q.t - 0.14) * 9)); if (Q.t >= 0.1 && on(this.tl)) { cast(300, -1130, 560, [DOG, '#ffffff']); } if (Q.t > 1.2) { Q.st = 'rest'; Q.t = 0; } }
      // his breath, out: whoever is before his nose goes on a way with it
      const b = this.breath(t); this.out = b < this.br; this.br = b; if (air && this.out && m.pos.x > -4040 && m.pos.x < -3720 && m.pos.y > y(400)) { m.vel.x += 620 * dt; m.vel.y -= 900 * dt; }
      if (near(-4100, 700) && mod(t, 4.2) < dt) fx.sfx('puff');
      // ---- the swing: what it is doing, you are doing; and off the front of it, up
      const s2 = on(S.pl); if (!s2 && S.was && air && m.vel.y < -250) { const k = max(0, S.a / SWING.A); m.vel.x = max(m.vel.x, 250 + 330 * k); m.vel.y -= 520 * k * k; if (k > 0.4 && fx) { fx.sfx('rebound', 640); fx.ring(m.pos.x, m.pos.y + 14, YEL, 90); } } S.was = s2;
      // ---- the trampoline
      const T = this.tr; if (on(T.pl)) { T.x = max(TRAMP.x0 + 50, min(TRAMP.x1 - 50, m.pos.x)); T.v = 520; const h = inp && inp.jump; cast(max(m.vel.x, 0) * 0.75 + 70, h ? -1370 : -1010, h ? 420 : 520, [BLUE, '#ffffff']); }
      T.v += -T.d * 380 * dt - T.v * 5 * dt; T.d = max(-24, min(70, T.d + T.v * dt));
      // the robin goes up as you come to the bath, and comes back when you have gone
      const rb = alive && abs(m.pos.x - (BATH[0] + BATH[1]) / 2) < 240 && m.pos.y < y(330); this.robin = max(0, min(1, this.robin + (rb ? dt * 1.2 : -dt * 0.3)));
    },
  };
  return W;
}

/* ================================================================ drawn */
const blade = (p, x, h, H, w, lean) => { p.moveTo(x - w, y(h)); p.quadraticCurveTo(x - w * 0.4 + lean * 0.35, y(h + H * 0.6), x + lean, y(h + H)); p.quadraticCurveTo(x + w * 0.9 + lean * 0.35, y(h + H * 0.55), x + w, y(h)); p.closePath(); };
const star = (p, x, Y, r, r0, n, a = 0) => { for (let k = 0; k < n; k++) { const c = a + k * TAU / n, d = PI / n * 0.8; p.moveTo(x + r0 * cos(c - d), Y + r0 * sin(c - d)); p.quadraticCurveTo(x + r * 1.05 * cos(c - d), Y + r * 1.05 * sin(c - d), x + r * cos(c), Y + r * sin(c)); p.quadraticCurveTo(x + r * 1.05 * cos(c + d), Y + r * 1.05 * sin(c + d), x + r0 * cos(c + d), Y + r0 * sin(c + d)); p.closePath(); } };
const rr = (p, x, Y, w, h, r) => { p.moveTo(x + r, Y); p.lineTo(x + w - r, Y); p.quadraticCurveTo(x + w, Y, x + w, Y + r); p.lineTo(x + w, Y + h - r); p.quadraticCurveTo(x + w, Y + h, x + w - r, Y + h); p.lineTo(x + r, Y + h); p.quadraticCurveTo(x, Y + h, x, Y + h - r); p.lineTo(x, Y + r); p.quadraticCurveTo(x, Y, x + r, Y); p.closePath(); };

function scene() {
  const B = sheet(), M = sheet(), F = sheet(), FAR = sheet(), MID = sheet();
  // ---- far: trees, the houses over the fence (moved a quarter as fast as you)
  for (let X0 = -3600, i = 0; X0 < 1400; X0 += 420, i++) { const q = FAR.at(X0 - 120, X0 + 540); q.pic = [-560, 620]; const t1 = q.F('#4a5a6a'), t2 = q.F('#5a6858'), l = q.S('rgba(255,226,170,0.45)', 1.6); if (i % 3 !== 1) for (let k = 0; k < 6; k++) { const x = X0 + 40 + k * 66, h = 330 + 190 * sin(PI * (k + 0.5) / 6) * (0.6 + 0.4 * hash(i)), r = 72 + 26 * hash(i * 7 + k); (k & 1 ? t1 : t2).moveTo(x + r, y(h)); (k & 1 ? t1 : t2).arc(x, y(h), r, 0, TAU); (k & 1 ? t1 : t2).rect(x - r * 0.9, y(h), r * 1.8, h); l.moveTo(x + r * cos(-0.2), y(h) + r * sin(-0.2)); l.arc(x, y(h), r, -0.2, -1.5, true); }
    else { const w = q.F('#8a6470'), r = q.F('#7a4850'), g = q.F('#ffe0a0'); w.rect(X0 + 40, y(470), 300, 470); pg(r, [[X0 + 10, y(464)], [X0 + 90, y(620)], [X0 + 290, y(620)], [X0 + 370, y(464)]]); r.rect(X0 + 240, y(690), 34, 80); pl(l, [[X0 + 10, y(464)], [X0 + 90, y(620)], [X0 + 290, y(620)], [X0 + 370, y(464)]]); for (const [a, b] of [[70, 400], [200, 400], [280, 400]]) { g.rect(X0 + a, y(b), 44, 56); } } }
  // ---- the fence, and what is grown against it (half as fast)
  for (let X0 = -5200, i = 0; X0 < 1000; X0 += 560, i++) { const q = MID.at(X0 - 90, X0 + 650); q.pic = [-320, 640]; const f = q.F('#7a5240'), f2 = q.F('#6a4638'), s = q.S('rgba(255,214,150,0.4)', 1.6), k0 = q.S('rgba(60,30,30,0.5)', 1.3); for (let k = 0; k < 8; k++) { const x = X0 + k * 70, h = 560 + 10 * hash(i * 9 + k); (k & 1 ? f : f2).rect(x, y(h), 67, h + 60); seg(s, x, y(h), x + 67, y(h)); seg(s, x + 66, y(h), x + 66, y(0)); k0.moveTo(x + 40, y(300 + 90 * hash(k + i))); k0.ellipse(x + 34, y(300 + 90 * hash(k + i)), 6, 11, 0, 0, TAU); } seg(q.S('#8a6048', 12), X0, y(470), X0 + 560, y(470));
    const g = q.F('#3c6440'), g2 = q.F('#4c7a48'), l = q.S('rgba(230,240,160,0.5)', 1.6); for (let k = 0; k < 9; k++) { const x = X0 + 10 + k * 64, h = 110 + 150 * hash(i * 5 + k), r = 60 + 24 * hash(k * 3 + i); const c = k & 1 ? g : g2; c.moveTo(x + r, y(h)); c.arc(x, y(h), r, 0, TAU); c.rect(x - r, y(h), r * 2, h + 40); l.moveTo(x + r * cos(-0.3), y(h) + r * sin(-0.3)); l.arc(x, y(h), r, -0.3, -1.4, true); } const cs = [q.F('#ff9ac8'), q.F('#ffd870'), q.F('#d8a8ff'), q.F('#ff8a70')]; for (let k = 0; k < 26; k++) { const x = X0 + 560 * hash(k + i * 31), h = 60 + 220 * hash(k * 3 + i * 7); star(cs[(k + i) % 4], x, y(h), 13 + 7 * hash(k), 3, 6, k); }
    if (i === 3) { const w = q.F('#5a7a88'), r = q.F('#6a4040'); w.rect(X0 + 90, y(700), 330, 720); pg(r, [[X0 + 60, y(690)], [X0 + 255, y(830)], [X0 + 450, y(690)]]); for (let k = 0; k < 7; k++) seg(s, X0 + 90 + k * 55, y(690), X0 + 90 + k * 55, y(0)); q.F('#ffe0a0').rect(X0 + 210, y(610), 90, 80); seg(s, X0 + 255, y(610), X0 + 255, y(530)); seg(s, X0 + 210, y(570), X0 + 300, y(570)); pl(q.S(SUN, 2), [[X0 + 60, y(690)], [X0 + 255, y(830)], [X0 + 450, y(690)]]); } }
  // ---- the grass behind you, a wood of it
  for (let X0 = -8900; X0 < -1560; X0 += 400) { const q = B.at(X0 - 60, X0 + 460); q.pic = [40, 640]; const a = q.F('#173a2c'), b = q.F('#1f4a32'), c = q.F('#2c5e38'), l = q.S('rgba(210,250,140,0.42)', 1.3); const cut = x => x > MOW.x0 - 90 && x < MOW.x1 + 90 ? 0.42 : x > -4050 ? 0.62 : 1; for (let k = 0; k < 70; k++) { const x = X0 + 400 * hash(k + X0), g = gh(min(-1565, x)); if (x > -1590) continue; const H = (110 + 150 * hash(k * 3 + X0)) * cut(x), w = 5 + 4 * hash(k), n = (hash(k * 7 + X0) - 0.4) * 60 * cut(x); blade(k % 3 === 0 ? a : k % 3 === 1 ? b : c, x, g - 6, k % 3 === 2 ? H * 0.7 : H, w, n); if (k % 4 === 0) { l.moveTo(x + w, y(g)); l.quadraticCurveTo(x + w * 0.9 + n * 0.35, y(g + H * 0.55), x + n, y(g + H * (k % 3 === 2 ? 0.7 : 1))); } }
    // clover, dandelions gone to clocks and not
    for (let k = 0; k < 3; k++) { const x = X0 + 60 + 130 * k + 40 * hash(k + X0), g = gh(min(-1565, x)); if (x > -1600 || cut(x) < 0.5) continue; const H = 150 + 90 * hash(k * 5 + X0), s = q.S('#8ac86a', 3); s.moveTo(x, y(g)); s.quadraticCurveTo(x + 10, y(g + H * 0.5), x + 4, y(g + H)); if (hash(k + X0 * 2) < 0.5) { const w = q.S('rgba(255,255,255,0.75)', 1.1); for (let j = 0; j < 22; j++) { const c2 = j * TAU / 22; seg(w, x + 4, y(g + H), x + 4 + 24 * cos(c2), y(g + H) + 24 * sin(c2)); } } else { star(q.F('#ffd23a'), x + 4, y(g + H), 21, 4, 13); star(q.F('#ffea80'), x + 4, y(g + H), 12, 2, 9, 0.2); } } }
  // the daisies' stalks; a truck left out; a ball
  DAISY.forEach(([x, h], i) => { const q = B.at(x - 90, x + 90), g = gh(x), s = q.G('#8ac86a', GRC, 2.4, 0.8), l = q.F('#4c8a44'); s.moveTo(x - 14, y(g)); s.quadraticCurveTo(x - 20, y(g + (h - g) * 0.6), x, y(h - 26)); for (const d of [-1, 1]) pg(l, [[x - 14, y(g + 8)], [x - 14 + d * 40, y(g + 46)], [x - 14 + d * 74, y(g + 34)], [x - 14 + d * 38, y(g + 16)]]); });
  { const x = TRUCK.x, g = gh(x), q = B.at(x - 170, x + 140), r = q.F('#c83a30'), re = q.G(RED, CREAM, 1.4, 0.85), ye = q.F('#e8b030'), yl = q.G(YEL, CREAM, 1.4, 0.85), bk = q.F('#241a20'), be = q.S('#ffd8a0', 2), wn = q.F('#a8d8f0'); for (const p of [ye, yl]) pg(p, [[x - 140, y(g + 128)], [x - 4, y(g + 128)], [x - 16, y(g + 56)], [x - 118, y(g + 56)]]); for (const p of [r, re]) { p.rect(x + 4, y(g + 176), 88, 122); p.rect(x - 124, y(g + 56), 250, 18); rr(p, x + 84, y(g + 108), 44, 56, 10); } rr(wn, x + 24, y(g + 160), 54, 46, 6); for (const X of [x - 84, x + 62]) { bk.moveTo(X + 38, y(g + 36)); bk.arc(X, y(g + 36), 38, 0, TAU); be.moveTo(X + 38, y(g + 36)); be.arc(X, y(g + 36), 38, 0, TAU); be.moveTo(X + 15, y(g + 36)); be.arc(X, y(g + 36), 15, 0, TAU); } q.F('#fff0b0').rect(x + 118, y(g + 92), 10, 14); const s = q.F('#b88a58'); pg(s, [[x - 132, y(g + 128)], [x - 90, y(g + 150)], [x - 46, y(g + 144)], [x - 12, y(g + 128)]]); }
  { const x = -3200, r = 92, g = gh(x), q = B.at(x - 100, x + 100), w = q.F('#e8e4ec'), e = q.G('#ffffff', '#fff', 1.4, 0.7), k = q.F('#3a3044'), s = q.S('rgba(60,50,70,0.7)', 2), sh = q.F('rgba(80,50,80,0.3)'); for (const p of [w, e]) { p.moveTo(x + r, y(g + r)); p.arc(x, y(g + r), r, 0, TAU); } const pent = (cx, cy, R, a) => pg(k, Array.from({ length: 5 }, (_, j) => [cx + R * cos(a + j * TAU / 5), cy + R * sin(a + j * TAU / 5)])); pent(x, y(g + r), 28, -PI / 2); for (let j = 0; j < 5; j++) { const c = -PI / 2 + j * TAU / 5; seg(s, x + 28 * cos(c), y(g + r) + 28 * sin(c), x + 62 * cos(c), y(g + r) + 62 * sin(c)); pent(x + 80 * cos(c), y(g + r) + 80 * sin(c), 17, c + PI); } sh.moveTo(x + r, y(g + r)); sh.arc(x, y(g + r), r, 0, PI); sh.closePath(); }
  // ---- the hose, all along the bottom of it, to the sprinkler
  { let prev = null; for (let X0 = SPR.x; X0 < -2350; X0 += 400) { const q = B.at(X0 - 10, X0 + 420), p = q.S('#2f8a58', 13), l = q.S('rgba(190,255,190,0.75)', 2); for (let x = X0; x <= X0 + 400; x += 20) { const Y = turfY(x) - 9 - 13 * max(0, sin(x / 95)) - 6 * max(0, sin(x / 41)); if (x === X0) { p.moveTo(x, Y); l.moveTo(x, Y - 4); } else { p.lineTo(x, Y); l.lineTo(x, Y - 4); } } } }
  { const x = SPR.x, g = gh(x), q = B.at(x - 100, x + 100), f = q.F('#2a6ab0'), e = q.G(BLUE, '#fff', 1.4, 0.9); for (const p of [f, e]) { rr(p, x - 84, y(g + 22), 168, 22, 9); pg(p, [[x - 26, y(g + 20)], [x - 16, y(g + 84)], [x + 16, y(g + 84)], [x + 26, y(g + 20)]]); } }
  // ---- the birdbath
  { const [a, b, h] = BATH, x = (a + b) / 2, g = gh(x), q = B.at(a - 30, b + 30), f = q.F('#6a6478'), e = q.G('#c8c0e0', '#fff', 1.2, 0.75); for (const p of [f, e]) { pg(p, [[a - 6, y(h)], [b + 6, y(h)], [b - 34, y(h - 54)], [a + 34, y(h - 54)]]); pg(p, [[x - 22, y(h - 54)], [x + 22, y(h - 54)], [x + 15, y(h - 170)], [x + 28, y(g + 60)], [x - 28, y(g + 60)], [x - 15, y(h - 170)]]); pg(p, [[x - 62, y(g - 4)], [x - 48, y(g + 60)], [x + 48, y(g + 60)], [x + 62, y(g - 4)]]); } const s = q.S('rgba(220,210,255,0.35)', 1.3); for (let k = 0; k < 6; k++) seg(s, x - 14, y(h - 90 - k * 40), x + 12, y(h - 96 - k * 40)); }
  // ---- the swing's frame
  { const { x, h } = SWING; for (const s of [-1, 1]) { const q = B.at(x + s * 540 - 130, x + s * 540 + 130), e = q.G('#5ab0a0', '#e8fff8', 4, 0.75), X = x + s * 520; seg(e, X, y(h + 14), X - 78, y(gh(X - 78))); seg(e, X, y(h + 14), X + 78, y(gh(X + 78))); seg(e, X - 38, y(h * 0.5), X + 38, y(h * 0.5)); } const q = B.at(x - 530, x + 530); seg(q.G('#5ab0a0', '#e8fff8', 5, 0.85), x - 526, y(h + 14), x + 526, y(h + 14)); }
  // ---- the trampoline's legs, its rim
  { const { x0, x1, h } = TRAMP, q = B.at(x0 - 50, x1 + 50), e = q.G('#a8b0c8', '#fff', 3, 0.75), p = q.F('#2a62b8'), pe = q.G(BLUE, '#fff', 1.4, 0.8), s = q.S('rgba(230,240,255,0.6)', 1.6), dk = q.F('rgba(20,16,40,0.45)'); dk.rect(x0, y(h - 14), x1 - x0, h - 14 - gh(-2700)); for (const X of [x0 + 20, (x0 * 2 + x1) / 3, (x0 + 2 * x1) / 3, x1 - 20]) { seg(e, X - 26, y(h - 12), X - 26, y(gh(X))); seg(e, X + 26, y(h - 12), X + 26, y(gh(X))); seg(e, X - 26, y(gh(X) + 3), X + 26, y(gh(X) + 3)); } for (const g of [p, pe]) { rr(g, x0 - 34, y(h + 3), 40, 19, 6); rr(g, x1 - 6, y(h + 3), 40, 19, 6); } }
  // ---- the washing line's posts
  { for (const X of [WASH[0], WASH[1]]) { const q = B.at(X - 60, X + 60), e = q.G('#c8a078', CREAM, 3.4, 0.75); seg(e, X, y(WASH[2] + 26), X, y(gh(X))); seg(e, X - 44, y(WASH[2] + 8), X + 44, y(WASH[2] + 8)); } }
  // ---- the watering can; the potting table and what is on it
  { const x = -2270, g = gh(x), q = B.at(x - 190, x + 120), f = q.F('#3a7a5a'), e = q.G('#8af0b8', '#fff', 1.4, 0.85), s = q.S('rgba(220,255,230,0.5)', 1.4), hd = q.G('#8af0b8', '#fff', 3.4, 0.8); for (const p of [f, e]) { pg(p, [[x - 60, y(232)], [x + 55, y(232)], [x + 66, y(g)], [x - 70, y(g)]]); pg(p, [[x - 64, y(g + 44)], [x - 150, y(g + 190)], [x - 138, y(g + 198)], [x - 62, y(g + 84)]]); pg(p, [[x - 164, y(g + 184)], [x - 134, y(g + 208)], [x - 146, y(g + 222)], [x - 178, y(g + 194)]]); } hd.moveTo(x + 58, y(g + 60)); hd.bezierCurveTo(x + 130, y(g + 90), x + 110, y(g + 290), x + 10, y(236)); for (const h of [70, 150]) seg(s, x - 62, y(g + h), x + 58, y(g + h)); }
  { const [a, b, h] = BENCH, q = B.at(a - 40, b + 40), e = q.G(WOOD, CREAM, 1.6, 0.6), f = q.F('#6a4430'), s = q.S('rgba(255,214,150,0.4)', 1.4); for (const X of [a + 22, b - 22]) { f.rect(X - 12, y(h), 24, h - gh(X)); seg(e, X - 12, y(h), X - 12, y(gh(X))); seg(e, X + 12, y(h), X + 12, y(gh(X))); } f.rect(a, y(h - 12), b - a, 30); f.rect(a + 10, y(150), b - a - 20, 16); seg(e, a + 10, y(150), b - 10, y(150)); f.rect(a + 12, y(830), 14, 830 - h); f.rect(SHELF[1] - 16, y(830), 14, 830 - h); seg(e, a + 12, y(830), a + 12, y(h)); seg(e, SHELF[1] - 2, y(830), SHELF[1] - 2, y(h));
    const pot = (x, h0, s2, tint = '#b85a34') => { const p = q.F(tint), pe = q.G('#ffa878', CREAM, 1.2, 0.8); for (const g of [p, pe]) { pg(g, [[x - 38 * s2, y(h0 + 66 * s2)], [x + 38 * s2, y(h0 + 66 * s2)], [x + 27 * s2, y(h0)], [x - 27 * s2, y(h0)]]); g.rect(x - 43 * s2, y(h0 + 84 * s2), 86 * s2, 19 * s2); } }; const grow = (x, h0, c, n) => { const st = q.S('#8ac86a', 2.4), fl = q.F(c), le = q.F('#4c8a44'); for (let k = 0; k < n; k++) { const X = x + (k - (n - 1) / 2) * 20, H = 60 + 34 * hash(x + k); st.moveTo(x, y(h0)); st.quadraticCurveTo(x, y(h0 + H * 0.6), X, y(h0 + H)); star(fl, X, y(h0 + H), 15, 3, 6, k); star(le, X * 0.6 + x * 0.4, y(h0 + H * 0.45), 13, 2, 3, k); } };
    pot(-1700, h, 1); grow(-1700, h + 84, '#ff7a6a', 4); pot(-1800, 166, 1.05, '#a04e30'); pot(-1920, 166, 0.85); pot(-1788, SHELF[2], 0.62); grow(-1788, SHELF[2] + 50, '#ffd870', 3); const tr = q.G('#d8e0f0', '#fff', 2, 0.8); seg(tr, -1960, y(h + 8), -1900, y(h + 14)); seg(q.S('#c85a3a', 7), -1986, y(h + 6), -1960, y(h + 8)); }
  // ---- the back wall by the steps: brick, a trellis of roses, the porch, a boot or two
  { const q = B.at(-1240, WALL + 10), br = q.F('#6e3c34'), s = q.S('rgba(255,200,160,0.25)', 1.4), e = q.G('#ffb48a', CREAM, 1.2, 0.6); br.rect(-1150, y(1240), 1150 + WALL, 1300); for (let r = 0; r < 26; r++) { const Y = y(1230 - r * 36); seg(s, -1150, Y, WALL, Y); for (let X = -1150 + (r & 1) * 48; X < WALL; X += 96) seg(s, X, Y, X, Y + 36); } seg(e, -1150, y(1240), -1150, y(200)); const gt = q.F('#4a3a48'); gt.rect(-1180, y(1262), 1180 + WALL, 24); seg(q.G('#c8b0d0', '#fff', 1.4, 0.7), -1180, y(1262), WALL, y(1262));
    const t = q.G('#e8d0a8', CREAM, 1.3, 0.55); for (let k = 0; k < 5; k++) seg(t, -1124 + k * 40, y(1120), -1124 + k * 40, y(380)); for (let h = 440; h < 1120; h += 66) seg(t, -1134, y(h), -954, y(h)); const le = q.F('#4c8a44'), l2 = q.S('rgba(220,255,160,0.5)', 1.3), ro = [q.F('#ff7a9a'), q.F('#ffc0d0')]; for (let k = 0; k < 60; k++) { const X = -1140 + 200 * hash(k), H = 390 + 740 * hash(k * 3), r = 12 + 8 * hash(k + 7), a = TAU * hash(k + 4), L = [[X, y(H)], [X + r * cos(a - 0.6), y(H) + r * sin(a - 0.6)], [X + 1.7 * r * cos(a), y(H) + 1.7 * r * sin(a)], [X + r * cos(a + 0.6), y(H) + r * sin(a + 0.6)]]; pg(le, L); pg(l2, L); } for (let k = 0; k < 17; k++) { const X = -1130 + 180 * hash(k + 60), H = 400 + 710 * hash(k * 5 + 9); star(ro[0], X, y(H), 19, 4, 7, k); star(ro[1], X, y(H), 10, 2, 5, k); }
    const d = q.F('#2f5a78'), de = q.G(BLUE, CREAM, 1.2, 0.7), gl = q.F('#ffdf9a', 0.9); d.rect(-890, y(LAWN + 330), 190, 330); de.rect(-890, y(LAWN + 330), 190, 330); gl.rect(-866, y(LAWN + 306), 142, 130); seg(de, -795, y(LAWN + 306), -795, y(LAWN + 176)); seg(de, -866, y(LAWN + 240), -724, y(LAWN + 240)); q.lamp(-795, y(LAWN + 240), 190, 0.4); q.F(SUN).rect(-722, y(LAWN + 150), 10, 22); d.rect(-850, y(LAWN + 90), 110, 60); de.rect(-850, y(LAWN + 90), 110, 60);
    const po = q.F('#5a4048'), pe = q.G('#ffc89a', CREAM, 1.3, 0.7); for (const X of [PORCH[0] + 16, PORCH[1] - 16]) { po.rect(X - 8, y(PORCH[2]), 16, PORCH[2] - LAWN); seg(pe, X - 8, y(PORCH[2]), X - 8, y(LAWN)); seg(pe, X + 8, y(PORCH[2]), X + 8, y(LAWN)); } po.rect(PORCH[0] - 10, y(PORCH[2] - 12), PORCH[1] - PORCH[0] + 20, 24); const lh = q.F('#ffe6a0'); lh.moveTo(-752, y(PORCH[2] - 62)); lh.arc(-765, y(PORCH[2] - 62), 13, 0, TAU); seg(pe, -765, y(PORCH[2] - 36), -765, y(PORCH[2] - 50)); q.lamp(-765, y(PORCH[2] - 62), 170, 0.5);
    for (const [X, c, l] of [[-660, '#c83a30', RED], [-618, '#c83a30', RED]]) { const b = q.F(c), be = q.G(l, CREAM, 1.2, 0.8); for (const g of [b, be]) pg(g, [[X - 16, y(LAWN + 96)], [X + 14, y(LAWN + 96)], [X + 14, y(LAWN + 34)], [X + 38, y(LAWN + 22)], [X + 40, y(LAWN)], [X - 16, y(LAWN)]]); } }
  // the window's edge: the wall cut through, its frame thrown open, the curtain blown out of it
  { const q = B.at(WALL - 200, 1420), w = q.F('#8a4a3c'), s = q.S('rgba(255,200,160,0.5)', 1.4), e = q.G(CREAM, '#fff', 1.7, 0.85), dk = q.F('#241820'); dk.rect(WALL + 20, -1900, 1840, 1000); w.rect(WALL - 22, -1900, 44, 1260); for (let k = 0; k < 35; k++) seg(s, WALL - 22, -1900 + k * 36, WALL + 22, -1900 + k * 36); seg(e, WALL - 22, -640, WALL - 22, -1900); seg(e, WALL - 28, -640, WALL + 28, -640); const f = q.F('rgba(200,230,255,0.16)'), G = [[WALL - 20, -636], [WALL - 150, -606], [WALL - 150, -24], [WALL - 20, -8]]; pg(f, G); pg(e, G); seg(e, WALL - 20, -322, WALL - 150, -315); seg(e, WALL - 85, -621, WALL - 85, -16); }
  // ---- the ways that are walked, brightest
  const way = (pts, c = SUN, cc = CREAM) => { const q = M.at(pts[0][0] - 20, pts[pts.length - 1][0] + 20); pl(q.G(c, cc, 1.8, 1), pts); };
  for (let i = 1; i < TURF.length; i++) { const a = TURF[i - 1], b = TURF[i]; way([a, b], GRASS, GRC); }
  for (const [a, b, h] of [BATH, [TRUCK.x - 140, TRUCK.x - 4, gh(TRUCK.x) + 128], [TRUCK.x + 4, TRUCK.x + 92, gh(TRUCK.x) + 176], BENCH, SHELF, PORCH, ...ROSE, [-2330, -2215, 232]]) { const q = M.at(a - 10, b + 10); if (h !== 232) q.F('#6a4430').rect(a, y(h), b - a, 11); way(up([[a, h], [b, h]])); }
  // in the flowerpot: it lies on its side, and somebody has made a bed in it
  { const { x, h } = POT, q = M.at(x - 90, x + 90), p = q.F('#b85a34'), pe = q.G('#ffa878', CREAM, 1.4, 0.95), i = q.F('#3a1a14'), Y = y(h); for (const g of [p, pe]) { pg(g, [[x - 34, Y - 84], [x + 58, Y - 68], [x + 58, Y - 6], [x - 34, Y]]); g.moveTo(x - 24, Y - 42); g.ellipse(x - 42, Y - 42, 18, 45, 0, 0, TAU); } i.ellipse(x - 42, Y - 42, 13, 37, 0, 0, TAU); q.lamp(x - 44, Y - 30, 110, 0.85); q.F('#f0d8a0').rect(x - 74, Y - 15, 48, 14); q.G(YEL, '#fff', 1, 0.9).rect(x - 74, Y - 15, 48, 14); const l = q.F('#7ac85a'); l.moveTo(x - 72, Y - 15); l.quadraticCurveTo(x - 52, Y - 30, x - 34, Y - 15); q.F('#fff8ec').rect(x - 74, Y - 21, 10, 6); }
  // ---- grass in front of you, thin, and short where they play
  for (let X0 = -8900; X0 < -1600; X0 += 300) { const q = F.at(X0 - 40, X0 + 340), f = q.F('#1e4428', 0.94), l = q.S('rgba(200,255,140,0.55)', 1.3); for (let k = 0; k < 24; k++) { const x = X0 + 300 * hash(k * 5 + X0), g = gh(min(-1565, x)); if (x > -1590) continue; const H = 20 + 30 * hash(k + X0 * 3), w = 4, n = (hash(k * 9 + X0) - 0.5) * 24; blade(f, x, g - 12, H, w, n); if (k & 1) { l.moveTo(x + w, y(g - 12)); l.quadraticCurveTo(x + w * 0.9 + n * 0.35, y(g - 12 + H * 0.55), x + n, y(g - 12 + H)); } } }
  return { B: B.list, M: M.list, F: F.list, FAR: FAR.list, MID: MID.list };
}

/* Over the fence: next door goes by with a ladder, and comes back for something; and a kite */
function neighbours(ctx, v, cx, cy, t) {
  const k = 0.42, ox = cx * (1 - k), oy = (cy - 330) * (1 - k) * 0.6, D = P(), H = P(), W = P(), L = P(); ctx.save(); ctx.translate(ox, oy);
  for (let i = 0; i < 4; i++) { const c = -2900 + i * 860, u = mod(t * 0.035 + i * 0.37, 2), f = u < 1 ? 1 : -1, x = c + 620 * (u < 1 ? u : 2 - u) - 310; if (x + ox < v.x0 - 260 || x + ox > v.x1 + 260) continue; const Y = y(566) + 7 * abs(sin(t * 3 + i));
    D.moveTo(x - 46, Y + 80); D.quadraticCurveTo(x - 46, Y, x - 12, Y - 6); D.lineTo(x + 12, Y - 6); D.quadraticCurveTo(x + 46, Y, x + 46, Y + 80); D.closePath(); H.moveTo(x + 25, Y - 34); H.arc(x, Y - 34, 25, 0, TAU); H.moveTo(x + f * 34, Y - 30); H.arc(x + f * 26, Y - 30, 6, 0, TAU);
    if (i & 1) { W.ellipse(x, Y - 46, 46, 9, 0, 0, TAU); W.moveTo(x + 24, Y - 48); W.arc(x, Y - 48, 24, 0, PI, true); } else { W.moveTo(x + 27, Y - 42); W.arc(x, Y - 42, 27, 0, PI, true); W.closePath(); }
    if (i % 4 === 0) { seg(L, x - 170, Y - 2, x + 170, Y - 16); seg(L, x - 170, Y + 24, x + 170, Y + 10); for (let j = -4; j < 5; j++) seg(L, x + j * 38, Y - 9 - j * 1.6, x + j * 38, Y + 17 - j * 1.6); }
    if (i === 2) { const X = x + 190 + 50 * sin(t * 0.5), Z = Y - 330 + 30 * sin(t * 0.9), q = P(); pg(q, [[X, Z - 52], [X + 34, Z], [X, Z + 62], [X - 34, Z]]); ctx.fillStyle = '#ff6a5a'; ctx.fill(q); const s = P(); s.moveTo(x + 30, Y + 20); s.quadraticCurveTo(X - 30, Y - 100, X, Z); s.moveTo(X, Z + 62); s.quadraticCurveTo(X + 26 * sin(t * 2), Z + 100, X + 8, Z + 150); pl(s, [[X, Z - 52], [X, Z + 62]]); pl(s, [[X - 34, Z], [X + 34, Z]]); ctx.strokeStyle = 'rgba(255,244,216,0.8)'; ctx.lineWidth = 1.8; ctx.stroke(s); } }
  ctx.fillStyle = '#5a5a90'; ctx.fill(D); ctx.fillStyle = '#c88a70'; ctx.fill(H); ctx.fillStyle = '#e8c078'; ctx.fill(W); ctx.strokeStyle = '#ffdca0'; ctx.lineWidth = 3.4; ctx.stroke(L); ctx.restore();
}

/* The sky and what is beyond the fence, over the engine's own backdrop, which is a room: only
   outside the wall, and through the kitchen's panes (x0 to x1, below top) */
function beyond(R, v, S, x0, x1, top) {
  const { ctx } = R, a = max(v.x0, x0), b = min(v.x1, x1), y0 = max(v.y0, top); if (b <= a || v.y1 <= y0) return; ctx.save(); ctx.beginPath(); ctx.rect(a, y0, b - a, v.y1 - y0); ctx.clip();
  const H = v.y1 - v.y0, g = ctx.createLinearGradient(0, v.y0, 0, v.y1); for (const [k, c] of [[0, '#2458b0'], [0.3, '#5a8ad8'], [0.55, '#f0a890'], [0.75, '#ffcf80'], [1, '#ffe0a0']]) g.addColorStop(k, c); ctx.fillStyle = g; ctx.fillRect(a, y0, b - a, v.y1 - y0);
  const cx = R.cam.x, cy = R.cam.y, sx = cx + 330 - (cx + 4000) * 0.02, sy = v.y0 + H * 0.4; ctx.globalCompositeOperation = 'lighter'; lamp(ctx, sx, sy, 620, 0.55); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.arc(sx, sy, 62, 0, TAU); ctx.fill();
  const c = P(); for (let i = 0; i < 6; i++) { const x = cx - 1500 + mod(i * 610 + R.t * 7 - cx * 0.05, 3400), Y = v.y0 + H * (0.08 + 0.05 * (i % 4)); for (const [dx, r] of [[0, 34], [44, 46], [96, 38], [140, 24]]) { c.moveTo(x + dx + r, Y); c.ellipse(x + dx, Y, r * 1.5, r * 0.62, 0, 0, TAU); } } ctx.fillStyle = 'rgba(255,240,226,0.5)'; ctx.fill(c);
  for (const [list, k] of [[S.FAR, 0.25], [S.MID, 0.5]]) { if (list === S.MID) neighbours(ctx, v, cx, cy, R.t); const ox = cx * (1 - k), oy = (cy - 330) * (1 - k) * 0.55; ctx.save(); ctx.translate(ox, oy); strips(ctx, list, { x0: a - ox, x1: b - ox }); ctx.restore(); if (k < 0.4) { ctx.fillStyle = 'rgba(255,214,160,0.32)'; ctx.fillRect(a, y0, b - a, max(0, min(v.y1, LAWN) - y0)); } }
  { const s = ctx.createLinearGradient(0, 40, 0, LAWN); s.addColorStop(0, 'rgba(120,84,80,0.16)'); s.addColorStop(1, 'rgba(16,26,48,0.62)'); ctx.fillStyle = s; ctx.fillRect(a, y0, b - a, v.y1 - y0); }   // (the shade at the foot of it: what is lit in front is seen)
  ctx.restore();
}

export function drawGardenBack(R, v, W) {
  if (v.x0 > 1420) return;
  const { ctx } = R, t = R.t, S = W.sc || (W.sc = scene());
  beyond(R, v, S, -1e9, 1400, v.x0 < WALL ? -1e9 : -900);   // (over the panes' wall it is covered again, by the wall's upper storey)
  if (v.x0 > WALL + 1880) return; lay(ctx, S.B, v, t); if (v.x0 > WALL + 30) return;
  // ---- the curtain, out at the window; a white butterfly or two; bees
  { const c = P(), l = P(); for (let k = 0; k < 6; k++) { const w = 26 * sin(t * 1.3 + k * 0.7) - 14; l.moveTo(WALL - 4 - k * 4, -628); l.bezierCurveTo(WALL - 20 - k * 12, -480, WALL - 40 - k * 16 + w, -360, WALL - 60 - k * 17 + w * 1.6, -210); } c.moveTo(WALL - 2, -630); c.bezierCurveTo(WALL - 10, -480, WALL - 20 + 10 * sin(t * 1.3), -330, WALL - 50 + 30 * sin(t * 1.3), -200); c.lineTo(WALL - 150 + 34 * sin(t * 1.3 + 3.5), -206); c.bezierCurveTo(WALL - 110, -360, WALL - 60, -480, WALL - 26, -630); ctx.fillStyle = 'rgba(255,190,214,0.4)'; ctx.fill(c); ctx.strokeStyle = 'rgba(255,224,236,0.65)'; ctx.lineWidth = 1.5; ctx.stroke(l); }
  { const f = P(), e = P(); for (let i = 0; i < 7; i++) { const x = -7500 + i * 940 + 170 * sin(t * 0.23 + i * 2), Y = y(300 + 90 * (i % 3) + 60 * sin(t * 0.7 + i)); if (!inV(v, x - 30, x + 30)) continue; const w = 6 + 15 * abs(sin(t * 7 + i)); for (const s of [-1, 1]) { f.moveTo(x, Y); f.quadraticCurveTo(x + s * w, Y - 26, x + s * w * 1.2, Y - 5); f.quadraticCurveTo(x + s * w, Y + 6, x, Y); f.moveTo(x, Y); f.quadraticCurveTo(x + s * w * 0.9, Y + 6, x + s * w * 0.7, Y + 15); f.quadraticCurveTo(x + s * 3, Y + 12, x, Y); } seg(e, x, Y - 7, x, Y + 11); } ctx.fillStyle = '#fffdf0'; ctx.fill(f); ctx.strokeStyle = '#5a4a5a'; ctx.lineWidth = 2; ctx.stroke(e); }
  // ---- the swing's ropes
  if (inV(v, SWING.x - 620, SWING.x + 620)) { const a = W.swing.a, r = P(), X = SWING.x + SWING.L * sin(a), Y = y(SWING.h) + SWING.L * cos(a); for (const s of [-54, 54]) seg(r, SWING.x + s, y(SWING.h), X + s * cos(a), Y - s * sin(a)); glow(ctx, r, '#e8c890', CREAM, 1.7, 0.8); }
  // ---- the washing: enormous, on its line
  if (inV(v, WASH[0] - 60, WASH[1] + 60)) washing(ctx, W, t);
}

function washing(ctx, W, t) {
  const n = W.wash.chains[0].nodes.map(k => W.wash.nodes[k]), [a, b] = WASH, Yat = x => { const u = max(0, min(n.length - 1.001, (x - a) / (b - a) * (n.length - 1))), k = floor(u); return n[k].y + (n[k + 1].y - n[k].y) * (u - k); };
  const pcs = [['shirt', -2850, 190, '#4a86d8', '#a8d0ff'], ['sock', -2630, 50, '#e8a030', '#ffe0a0'], ['sock', -2560, 50, '#e8a030', '#ffe0a0'], ['sheet', -2490, 230, '#f0e4ec', '#ffffff'], ['dress', -2230, 120, '#d85a8a', '#ffb8d8']], peg = P();
  for (const [k, x, w, c, l] of pcs) { const Y = Yat(x), Y2 = Yat(x + w), s = 14 * sin(t * 1.2 + x * 0.01), p = P(), d = P();
    if (k === 'sheet') { p.moveTo(x, Y); p.lineTo(x + w, Y2); p.quadraticCurveTo(x + w + s * 0.5, Y2 + 120, x + w + s, Y2 + 236); p.quadraticCurveTo(x + w * 0.5 + s * 1.6, Y2 + 252, x + s, Y + 236); p.quadraticCurveTo(x + s * 0.5, Y + 120, x, Y); for (let j = 1; j < 5; j++) { d.moveTo(x + w * j / 5, Yat(x + w * j / 5) + 6); d.quadraticCurveTo(x + w * j / 5 + s * 0.6, Y + 120, x + w * j / 5 + s * 1.2, Y + 232); } }
    else if (k === 'shirt') { pg(p, [[x + 30, Y], [x + w - 30, Y2], [x + w + 14, Y2 + 96], [x + w - 26, Y2 + 112], [x + w - 40, Y2 + 70], [x + w - 36 + s, Y2 + 226], [x + 36 + s, Y + 226], [x + 40, Y + 70], [x + 26, Y + 112], [x - 14, Y + 96]]); for (let j = 0; j < 5; j++) { d.moveTo(x + w / 2 + s * j * 0.2 + 4, Y + 40 + j * 38); d.arc(x + w / 2 + s * j * 0.2, Y + 40 + j * 38, 4, 0, TAU); } seg(d, x + w / 2 - 12, Y + 8, x + w / 2 - 12 + s, Y + 224); }
    else if (k === 'sock') { pg(p, [[x, Y], [x + 44, Y2], [x + 44 + s * 0.6, Y + 96], [x + 82 + s, Y + 122], [x + 74 + s, Y + 146], [x + 18 + s, Y + 140], [x + 2 + s * 0.6, Y + 100]]); for (const h of [14, 28, 62, 78]) seg(d, x + 1, Y + h, x + 43 + s * 0.3, Y + h); }
    else { pg(p, [[x + 26, Y], [x + w - 26, Y2], [x + w - 34, Y2 + 74], [x + w + 24 + s, Y2 + 210], [x - 24 + s, Y + 210], [x + 34, Y + 74]]); star(d, x + 30 + s * 0.6, Y + 150, 13, 3, 5); star(d, x + 84 + s * 0.6, Y + 170, 13, 3, 5); star(d, x + 62 + s * 0.4, Y + 112, 13, 3, 5); }
    ctx.fillStyle = c; ctx.fill(p); ctx.strokeStyle = 'rgba(70,40,80,0.35)'; ctx.lineWidth = 2; ctx.stroke(d); glow(ctx, p, l, '#fff', 1.2, 0.7); for (const X of [x + (k === 'sock' ? 10 : 34), x + w - (k === 'sock' ? 12 : 34)]) peg.rect(X - 4, Yat(X) - 11, 8, 28); }
  ctx.fillStyle = '#ffd890'; ctx.fill(peg);
}

export function drawGardenMid(R, v, W) {
  if (v.x0 > WALL + 60) return;
  const { ctx } = R, t = R.t, S = W.sc || (W.sc = scene());
  const Y0 = turfY;
  // ---- the dog: all of him, up and down
  if (inV(v, -5480, -3700)) {
    const n = W.dog.chains[0].nodes.map(k => W.dog.nodes[k]), g = Y0(-4600), b = P(), sh = P(), hd = P(), fr = P(), br = W.br, top = P(), lg = P(), wh = P();
    // tail
    const T = W.tail.a, tl = P(), tx = TAILX, ty = Y0(TAILX) - 44 - 74 * T; tl.moveTo(-5080, g - 96); tl.quadraticCurveTo(-5160, g - 60 - 30 * T, tx + 60, ty + 4); tl.quadraticCurveTo(tx, ty - 6 - 8 * T, tx - 74, ty + 8 - 60 * T); tl.quadraticCurveTo(tx - 20, ty + 44, tx + 60, ty + 46); tl.quadraticCurveTo(-5150, g - 6, -5070, g - 26); tl.closePath(); ctx.fillStyle = '#b0703a'; ctx.fill(tl); glow(ctx, tl, DOG, CREAM, 1.2, 0.8); pl(wh, [[tx + 60, ty + 16], [tx - 50, ty + 14 - 40 * T]]);
    b.moveTo(n[0].x, g + 8); b.lineTo(n[0].x, n[0].y); for (let i = 1; i < 7; i++) { const mx = (n[i].x + n[i - 1].x) / 2, my = (n[i].y + n[i - 1].y) / 2; b.quadraticCurveTo(n[i - 1].x, n[i - 1].y, mx, my); } b.lineTo(n[6].x + 40, n[6].y + 10); b.lineTo(-4210, g + 8); b.closePath(); ctx.fillStyle = '#a8662f'; ctx.fill(b);
    // a haunch, a foreleg stretched out, the pale of his belly
    sh.moveTo(-5120, g + 4); sh.bezierCurveTo(-5130, g - 170, -4960, g - 236 - 14 * br, -4870, g - 90); sh.quadraticCurveTo(-4850, g - 30, -4900, g + 4); sh.closePath(); lg.moveTo(-4960, g - 34); lg.quadraticCurveTo(-4800, g - 58, -4730, g - 34); lg.quadraticCurveTo(-4700, g - 8, -4740, g + 5); lg.lineTo(-4970, g + 5); lg.closePath(); lg.moveTo(-4420, g - 60); lg.quadraticCurveTo(-4300, g - 66, -4030, g - 44); lg.quadraticCurveTo(-3978, g - 30, -3990, g + 5); lg.lineTo(-4430, g + 5); lg.closePath();
    const be = P(); be.moveTo(-4860, g + 4); be.quadraticCurveTo(-4640, g - 90 - 26 * br, -4440, g + 4); be.closePath(); ctx.fillStyle = '#f0d0a0'; ctx.fill(be); ctx.fillStyle = '#b87236'; ctx.fill(sh); ctx.fillStyle = '#e8c08a'; ctx.fill(lg);
    // head on his paws
    const h6 = n[6], N = n[n.length - 1], hx = -4180, hy = g - 190 - 5 * br; hd.moveTo(h6.x - 10, h6.y + 4); hd.quadraticCurveTo(-4240, n[7].y - 12, n[8].x, n[8].y); hd.quadraticCurveTo(-4100, n[8].y + 22, n[9].x, n[9].y); hd.lineTo(N.x - 6, N.y - 14); hd.quadraticCurveTo(N.x + 26, N.y - 4, N.x + 14, N.y + 30); hd.quadraticCurveTo(N.x - 30, g - 40, -4130, g - 40); hd.quadraticCurveTo(-4330, g - 40, h6.x - 20, h6.y + 90); hd.closePath(); ctx.fillStyle = '#b87236'; ctx.fill(hd); const mz = P(); mz.moveTo(n[9].x - 34, n[9].y + 14); mz.quadraticCurveTo(N.x + 10, N.y - 12, N.x + 12, N.y + 28); mz.quadraticCurveTo(N.x - 40, g - 42, -4140, g - 44); mz.quadraticCurveTo(-4130, g - 80, n[9].x - 34, n[9].y + 14); ctx.fillStyle = '#f0d0a0'; ctx.fill(mz);
    // fur
    for (let i = 0; i < 64; i++) { const u = hash(i), X = -5060 + 760 * u, k = min(5, floor(u * 6)), top0 = n[k + 1].y, Y = top0 + 26 + (g - 40 - top0) * hash(i + 9) * 0.8; fr.moveTo(X, Y); fr.quadraticCurveTo(X + 13, Y + 3, X + 22, Y + 13); } ctx.strokeStyle = 'rgba(255,214,150,0.42)'; ctx.lineWidth = 1.8; ctx.stroke(fr); ctx.lineWidth = 2.2; ctx.stroke(wh);
    glow(ctx, sh, DOG, CREAM, 1, 0.55); glow(ctx, lg, DOG, CREAM, 1, 0.65); glow(ctx, hd, DOG, CREAM, 1, 0.6);
    // ear, shut eye, nose, his collar and its tag
    const tw = sin(t * 0.8) > 0.96 ? 10 * sin(t * 40) : 0, ea = P(); ea.moveTo(-4290, n[7].y + 26); ea.quadraticCurveTo(-4216, n[7].y + 8, -4206, n[7].y + 50); ea.quadraticCurveTo(-4214 + tw, g - 60, -4262 + tw, g - 66); ea.quadraticCurveTo(-4310, g - 120, -4290, n[7].y + 26); ctx.fillStyle = '#7a4420'; ctx.fill(ea); glow(ctx, ea, DOG, CREAM, 1.1, 0.7); const ey = P(); ey.moveTo(-4164, hy + 34); ey.quadraticCurveTo(-4146, hy + 46, -4126, hy + 38); ey.moveTo(-4070, g - 62); ey.quadraticCurveTo(-4030, g - 56, -4010, g - 76); ctx.strokeStyle = '#3a1c10'; ctx.lineWidth = 4; ctx.stroke(ey); ctx.fillStyle = '#2a1418'; ctx.beginPath(); ctx.ellipse(N.x + 6, N.y, 20, 15, 0.3, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(N.x + 4, N.y - 9, 9, 4);
    const co = P(); co.moveTo(h6.x + 14, h6.y - 2); co.quadraticCurveTo(h6.x + 44, h6.y + 80, h6.x + 20, g - 52); ctx.strokeStyle = '#d83a34'; ctx.lineWidth = 15; ctx.stroke(co); ctx.strokeStyle = '#ffb0a0'; ctx.lineWidth = 1.6; ctx.stroke(co); const tg = P(); tg.arc(h6.x + 42, h6.y + 112, 17, 0, TAU); ctx.fillStyle = '#ffd040'; ctx.fill(tg); glow(ctx, tg, YEL, '#fff', 1.2, 0.9);
    n.forEach((p, i) => { if (!i) top.moveTo(p.x, p.y); else top.lineTo(p.x, p.y); }); glow(ctx, top, SUN, CREAM, 1.9, 1);
    // breath, and what he dreams of
    if (W.out) { const p = P(); for (let k = 0; k < 7; k++) { const u = mod(t * 1.1 + k / 7, 1), X = N.x + 34 + 250 * u, r = 5 + 15 * u; p.moveTo(X + r, N.y + 6 - 40 * u * hash(k)); p.arc(X, N.y + 6 - 40 * u * hash(k), r, 0, TAU); } ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill(p); }
    { const z = P(); for (let k = 0; k < 3; k++) { const u = mod(t / 4.2 + k / 3, 1), X = -4060 + 90 * u + 10 * sin(u * 7), Y = y(330 + 220 * u), s = 8 + 12 * u; pl(z, [[X, Y], [X + s, Y], [X, Y + s], [X + s, Y + s]]); } ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2.6; ctx.stroke(z); }
  }
  lay(ctx, S.M, v, t);
  const ends = p0 => { const C = p0.chains[0].nodes; return [p0.nodes[C[0]], p0.nodes[C[C.length - 1]]]; }, deck = P(); let any = false; const way = p0 => { const [a, b] = ends(p0); if (inV(v, a.x, b.x)) { seg(deck, a.x, a.y, b.x, b.y); any = true; } };
  // ---- the sprinkler: its bar, turned; and all that water
  if (inV(v, SPR.x - 1100, SPR.x + 1100)) {
    const a = W.th, X = SPR.x, Y = Y0(X) - SPR.h, b = P(); b.arc(X, Y + 18, 23, 0, TAU); ctx.fillStyle = '#e8a030'; ctx.fill(b); glow(ctx, b, YEL, '#fff', 1.4, 0.9); const nz = P(); seg(nz, X, Y + 16, X + 30 * sin(a), Y + 16 - 30 * cos(a)); ctx.strokeStyle = '#fff4c0'; ctx.lineWidth = 7; ctx.stroke(nz);
    const w1 = P(), w2 = P(), dr = P(); for (let k = -3; k <= 3; k++) { const c = a + k * 0.035, vx = 940 * sin(c), vy = 940 * cos(c) * (1 - abs(k) * 0.02), T = (vy + Math.sqrt(vy * vy + 2 * 980 * SPR.h)) / 980, p = k ? w2 : w1; p.moveTo(X, Y); p.quadraticCurveTo(X + vx * T / 2, Y - vy * T / 2, X + vx * T, Y + SPR.h); for (let j = 0; j < 6; j++) { const s = mod(t * 0.9 + j / 6 + k * 0.13, 1) * T, dx = X + vx * s + 8 * sin(j * 9 + k), dy = Y - vy * s + 490 * s * s; dr.moveTo(dx + 3.4, dy); dr.arc(dx, dy, 3.4, 0, TAU); } for (let j = 0; j < 2; j++) { const s = mod(t * 2.3 + j * 0.5 + k * 0.3, 1), dx = X + vx * T + (j ? 1 : -1) * 30 * s, dy = Y + SPR.h - 50 * s * (1 - s) * 2; dr.moveTo(dx + 3, dy); dr.arc(dx, dy, 3, 0, TAU); } }
    ctx.strokeStyle = 'rgba(190,226,255,0.38)'; ctx.lineWidth = 3; ctx.stroke(w2); ctx.strokeStyle = 'rgba(214,240,255,0.32)'; ctx.lineWidth = 17; ctx.stroke(w1); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.6; ctx.stroke(w1); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill(dr);
    if (abs(a) < 0.95) { ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = 9; for (const [k, c] of ['255,90,80', '255,200,80', '110,230,120', '90,170,255'].entries()) { ctx.strokeStyle = `rgba(${c},0.13)`; ctx.beginPath(); ctx.arc(X + 420 * sin(a), Y + 90, 330 - k * 9, PI * 1.12, PI * 1.88); ctx.stroke(); } ctx.globalCompositeOperation = 'source-over'; }
    way(W.spr);
  }
  // ---- the daisies' faces
  W.daisy.forEach((s, i) => { const [a, b] = ends(s.pl), x = (a.x + b.x) / 2, Y = (a.y + b.y) / 2; if (!inV(v, x - 90, x + 90)) return; ctx.save(); ctx.translate(x, Y + 12); ctx.rotate(0.05 * sin(t * 0.9 + i * 2)); ctx.scale(1, 0.34); const p = P(), c = P(); star(p, 0, 0, 82, 20, 15, 0.1); c.arc(0, -14, 27, 0, TAU); ctx.fillStyle = '#fff8f4'; ctx.fill(p); ctx.strokeStyle = 'rgba(255,170,190,0.8)'; ctx.lineWidth = 1.6; ctx.stroke(p); ctx.fillStyle = '#ffcc30'; ctx.fill(c); ctx.restore(); way(s.pl); });
  // ---- the mower, on its rounds
  { const M = W.mow, x = M.x; if (inV(v, x - 160, x + 160)) { const g = Y0(x), f = M.f, b = P(), w = P(), e = P(), c = P(), X = a => x + a * f; b.moveTo(X(-118), g - 26); b.quadraticCurveTo(X(-116), g - 108, X(-84), g - MOW.h); b.lineTo(X(84), g - MOW.h); b.quadraticCurveTo(X(126), g - 90, X(128), g - 26); b.closePath(); ctx.fillStyle = '#3a4456'; ctx.fill(b); glow(ctx, b, '#a8c0e8', '#fff', 1.4, 0.8); for (const [a, r] of [[-70, 36], [84, 24]]) { w.moveTo(X(a) + r, g - r); w.arc(X(a), g - r, r, 0, TAU); for (let k = 0; k < 6; k++) { const q = f * t * (M.go ? 4 : 0) + k * PI / 3; seg(e, X(a) + 7 * cos(q), g - r + 7 * sin(q), X(a) + (r - 5) * cos(q), g - r + (r - 5) * sin(q)); } } ctx.fillStyle = '#1a1c26'; ctx.fill(w); glow(ctx, w, '#ff9a4a', CREAM, 1.2, 0.8); ctx.strokeStyle = '#8a94ac'; ctx.lineWidth = 2.4; ctx.stroke(e); ctx.fillStyle = M.go ? '#8affb0' : '#ffb040'; ctx.fillRect(X(100) - 9, g - 76, 18, 8); ctx.globalCompositeOperation = 'lighter'; lamp(ctx, X(104), g - 72, 70, 0.5); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; if (M.go) { for (let k = 0; k < 12; k++) { const u = mod(t * 2 + k / 12, 1), Z = X(-120 - 120 * u); c.rect(Z, g - 24 - 110 * u * (1 - u) * (0.6 + hash(k)), 9, 3); } ctx.fillStyle = '#b8f07a'; ctx.fill(c); } way(M.pl); } }
  // ---- the robin at the bath; a snail on the rim; the water
  if (inV(v, BATH[0] - 80, BATH[1] + 80)) { const q = W.robin, x = -5590 + 190 * q, Y = y(BATH[2]) - 5 - 170 * ss(q), b = P(), r = P(), l = P(), dip = q > 0 ? 0 : max(0, sin(t * 2.2)) * 7, wg = q > 0 && q < 1 ? sin(t * 26) * 22 : 0; if (q < 1) { b.moveTo(x - 34, Y - 16); b.quadraticCurveTo(x - 14, Y - 40, x + 8, Y - 44 + dip); b.quadraticCurveTo(x + 26, Y - 48 + dip, x + 26, Y - 32 + dip); b.quadraticCurveTo(x + 22, Y - 6, x - 4, Y - 6); b.quadraticCurveTo(x - 20, Y - 6, x - 34, Y - 16); r.moveTo(x + 12, Y - 34 + dip); r.quadraticCurveTo(x + 27, Y - 34 + dip, x + 22, Y - 18); r.quadraticCurveTo(x + 12, Y - 6, x + 2, Y - 10); r.closePath(); seg(l, x - 2, Y - 6, x - 2, Y + 4); seg(l, x + 6, Y - 6, x + 6, Y + 4); pg(l, [[x + 26, Y - 36 + dip], [x + 36, Y - 32 + dip], [x + 26, Y - 30 + dip]]); pg(b, [[x - 6, Y - 28], [x - 30, Y - 14 - wg], [x + 4, Y - 14]]); ctx.fillStyle = '#7a5a48'; ctx.fill(b); ctx.fillStyle = '#ff7040'; ctx.fill(r); ctx.strokeStyle = '#ffd8a0'; ctx.lineWidth = 1.6; ctx.stroke(b); ctx.stroke(l); ctx.fillStyle = '#120a10'; ctx.fillRect(x + 16, Y - 40 + dip, 5, 5); } ctx.fillStyle = 'rgba(170,214,255,0.75)'; ctx.fillRect(BATH[0] + 6, y(BATH[2]) - 5, BATH[1] - BATH[0] - 12, 6); }
  { const x = -6120 + mod(t * 5, 560), g = Y0(x); if (inV(v, x - 50, x + 50)) { const s = P(), b = P(); s.arc(x - 6, g - 26, 21, 0, TAU); s.moveTo(x + 6, g - 26); s.arc(x - 6, g - 26, 12, 0, PI * 1.5); b.moveTo(x - 38, g); b.quadraticCurveTo(x - 6, g - 16, x + 22, g - 14); b.quadraticCurveTo(x + 30, g - 30, x + 38, g - 26); b.quadraticCurveTo(x + 42, g - 6, x + 28, g); b.closePath(); seg(b, x + 32, g - 27, x + 30, g - 44); seg(b, x + 37, g - 26, x + 42, g - 42); ctx.fillStyle = '#c8a878'; ctx.fill(b); ctx.strokeStyle = CREAM; ctx.lineWidth = 1.5; ctx.stroke(b); ctx.fillStyle = '#a85a3a'; ctx.fill(s, 'evenodd'); ctx.strokeStyle = '#ffc89a'; ctx.stroke(s); } }
  // ---- ants, with a biscuit
  if (inV(v, -7300, -6950)) { const a = P(), l = P(); for (let i = 0; i < 9; i++) { const x = -7290 + mod(t * 22 + i * 36, 330), g = Y0(x) - 6; for (const [d, r] of [[-7, 4.5], [0, 3], [6, 3.6]]) { a.moveTo(x + d + r, g); a.arc(x + d, g, r, 0, TAU); } for (const d of [-4, 0, 4]) seg(l, x + d, g, x + d + 4 * sin(t * 18 + d + i), g + 7); if (i % 3 === 0) a.rect(x - 8, g - 16, 16, 9); } ctx.fillStyle = '#2a1418'; ctx.fill(a); ctx.strokeStyle = '#ffcf9a'; ctx.lineWidth = 1.2; ctx.stroke(l); ctx.stroke(a); }
  // ---- the swing's seat; the trampoline's bed and its springs
  { const [a, b] = ends(W.swing.pl); if (inV(v, a.x - 20, b.x + 20)) { const s = P(); seg(s, a.x, a.y + 5, b.x, b.y + 5); ctx.strokeStyle = '#b83a34'; ctx.lineWidth = 13; ctx.stroke(s); way(W.swing.pl); } }
  if (inV(v, TRAMP.x0 - 40, TRAMP.x1 + 40)) { const n = W.tr.pl.chains[0].nodes.map(k => W.tr.pl.nodes[k]), p = pl(P(), n.map(q => [q.x, q.y])), s = P(); for (const [X, d] of [[TRAMP.x0, 1], [TRAMP.x1, -1]]) for (let k = 0; k < 5; k++) seg(s, X - 6 * d + k * 7 * d, y(TRAMP.h) - 3, X + k * 7 * d, y(TRAMP.h) + 7); ctx.strokeStyle = '#1a1630'; ctx.lineWidth = 8; ctx.stroke(p); ctx.strokeStyle = '#e0e8ff'; ctx.lineWidth = 1.8; ctx.stroke(s); glow(ctx, p, BLUE, '#fff', 2, 1); }
  if (inV(v, WASH[0], WASH[1])) glow(ctx, pl(P(), W.wash.chains[0].nodes.map(k => [W.wash.nodes[k].x, W.wash.nodes[k].y])), SUN, CREAM, 1.8, 1);
  way(W.tl); if (any) glow(ctx, deck, SUN, CREAM, 1.9, 1);
}

export function drawGardenFront(R, v, W) {
  if (v.x0 > -1500) return;
  const S = W.sc || (W.sc = scene()); lay(R.ctx, S.F, v, R.t);
}
