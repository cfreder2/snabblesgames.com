/*
 * The port that feeds THE FACTORY (factory.js), the same white morning. World x -7,600 to -420;
 * the reject bin and the loading dock go on from there. Nobody is here either.
 *
 *   1  the ship         -7,600 to -5,700, its deck at -260. LOW the side deck, past the stacks;
 *                       MIDDLE over them, box by box; HIGH the boom of THE CRANE, by way of the
 *                       box it carries: off the ship, over the quay, onto a cart, along to the
 *                       yard; and then it takes it all the way back. Nobody has told it to stop
 *   2  the yard         -5,700 to -3,700. Straddle carriers, tall as a house, that go to and
 *                       fro over your head: stood on, they carry you, stack to stack. One box
 *                       has its door open. At the end THE LAUNCHER: it throws a drone every
 *                       four seconds, and whatever else is on its shoe
 *   3  the field        -3,700 to -2,400, up to -236. Panels that all turn to the sun, and then
 *                       all turn back; the wind farm behind them
 *   4  the warehouse    -2,400 to -720. Dark, and a light in each bay that comes on for you and
 *                       goes off behind you. LOW a belt, slow, going your way (the floor moves:
 *                       the world's rule, met where it is no trouble); MIDDLE the racks, and the
 *                       stacker that goes between them; HIGH the roof
 *   5  the gate         -720 to -420. It looks at you, and puts you down as a part. Then a
 *                       gangway over the reject bin, to the dock
 *
 * Nothing here can kill you.
 */
import { makeMover } from '../traps.js';
import { strataUnder } from '../strata.js';
import { glow } from '../draw.js';   // used only inside functions (a cycle: never at load)
const { sin, cos, abs, max, min, floor, ceil, PI, atan2 } = Math;
const TAU = PI * 2;
const hash = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };
const mod = (a, n) => ((a % n) + n) % n;
const ss = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const lerp = (a, b, u) => a + (b - a) * u;

export const PORT0 = -7600, WALLX = -420, TOPY = -236;      // the world's edge; the hall's west wall; the gangway
const DECK = -260;
export const PORTG = [[-8560, DECK], [-5960, DECK], [-5640, 0], [-3700, 0], [-3560, -50], [-3000, -140], [-2520, TOPY], [150, TOPY]];
export const portY = x => { for (let i = 1; i < PORTG.length; i++) if (x <= PORTG[i][0]) { const [ax, ay] = PORTG[i - 1], [bx, by] = PORTG[i]; return ay + (by - ay) * max(0, x - ax) / (bx - ax); } return TOPY; };
const BOXW = 244, BOXH = 100;
// the stacks: left edge, how many high, what they stand on
const STACKS = [[-7270, 1, DECK], [-7010, 2, DECK], [-6750, 3, DECK], [-6490, 4, DECK], [-6190, 2, DECK], [-5040, 2, 0], [-4776, 3, 0], [-4512, 3, 0], [-4248, 5, 0], [-3984, 2, 0]];
const HOUSE = [-7960, -7680], CRANE = { x0: -6420, x1: -4960, y: -1010, legs: [-5560, -5230] };
const BOX = { ship: -6068, quay: -5400, yard: -4660, T: 24 };   // the box's three places
const CARR = { y: -362, half: 118, a: [-5120, -4562], b: [-4318, -3850] };
const LAUNCH = { x: -3640, y: -128, T: 4 };
const PANELS = [-3380, -3150, -2920, -2690].map((x, i) => ({ i, x, y: portY(x) - 128 })), PHALF = 96;
const HALL = { x0: -2360, x1: -760, y: -900 }, RACKS = [[-2230, -1960], [-1720, -1400], [-1170, -880]], SHELF = [-368, -500, -632];
const LIFT = [[-2090, -262], [-1560, -650], [-1030, -516]], BAY = 200;
const ROLL = [HALL.x0 + 40, HALL.x1 - 40, 110];
const GATE = -590;

export function buildPort() {
  const decks = [], D = (pts, o) => { const p = Object.assign(pts, { cloud: true, paved: true, low: true, under: 12 }, o); decks.push(p); return p; }, flat = (x0, x1, y) => D([[x0, y], [x1, y]]);
  for (const [x, n, y] of STACKS) flat(x, x + BOXW, y - n * BOXH);
  flat(CRANE.legs[0] - 90, CRANE.legs[0] + 40, -880); flat(CRANE.x0, CRANE.x1, CRANE.y);
  for (const [a, b] of RACKS) for (const y of SHELF) flat(a, b, y);
  flat(HALL.x0 - 14, HALL.x1 + 14, HALL.y); flat(GATE - 70, GATE + 70, TOPY - 260);
  const way = Object.assign(PORTG.map(q => q.slice()), { cloud: true, paved: true });
  const F = {
    decks, way, t: 0, thrown: 9, lights: Array.from({ length: 8 }, () => 0), gate: { t: -1 }, panels: [], carriers: [],
    checkpoints: [[-7430, DECK], [-5540, 0], [-3800, 0], [-2440, portY(-2440)], [-690, TOPY]],
    hints: [
      { x: -7050, y: -760, title: 'THE PORT', line: 'soon · it unloads itself' },
      { x: -6080, y: -860, title: 'THE CRANE', line: 'it takes the box off · stand on the box' },
      { x: -4900, y: -560, title: 'THE YARD', line: 'they do not know you are up there' },
      { x: -3700, y: -470, title: 'THE LAUNCHER', line: 'it throws what is on it · three lamps, then go' },
      { x: -2140, y: -700, title: 'THE STORE', line: 'the lights are for whoever is there · that has not been anyone' },
    ],
    secrets: [{ id: 'box', x: -4262, y: -446, r: 62, title: 'BOX 4471', line: 'declared as machine parts · it has been raining in there for years' }],
    // the box: on the ship; up, across, down onto the cart; along; and back the same way
    box(t) {
      let p = mod(t + 5, BOX.T); if (p > BOX.T / 2) p = BOX.T - p;             // (there, and then the same backwards)
      p -= 1; const y0 = DECK - 300, yq = -150, up = -872;
      const s = p < 0 ? 0 : p, x = s < 1.4 ? BOX.ship : s < 4.2 ? lerp(BOX.ship, BOX.quay, ss(1.4, 4.2, s)) : s < 6.4 ? BOX.quay : lerp(BOX.quay, BOX.yard, ss(6.4, 10, s));
      const y = s < 1.6 ? lerp(y0, up, ss(0, 1.6, s)) : s < 4 ? up : s < 6 ? lerp(up, yq, ss(4, 6, s)) : yq;
      return { x, y, cart: s >= 6 };
    },
    carr(k, t) { const T = 13, p = mod(t + k * 5.5, T), [a, b] = k ? CARR.b : CARR.a, u = p < 1.2 ? 0 : p < 6 ? ss(1.2, 6, p) : p < 7.4 ? 1 : p < 12.2 ? 1 - ss(7.4, 12.2, p) : 0; return { x: lerp(a, b, u), v: u > 0 && u < 1 }; },
    tilt(i, t) { const p = mod(t + i * 0.12, 10); return 0.27 * (p < 1 ? -1 + 2 * ss(0, 1, p) : p < 5 ? 1 : p < 6 ? 1 - 2 * ss(5, 6, p) : -1); },
    lift(t) { const p = mod(t, 17), [a, b, c] = LIFT, go = (q, r, u) => ({ x: lerp(q[0], r[0], u), y: lerp(q[1], r[1], u) }); return p < 2 ? go(a, a, 0) : p < 5.5 ? go(a, b, ss(2, 5.5, p)) : p < 7 ? go(b, b, 0) : p < 10 ? go(b, c, ss(7, 10, p)) : p < 11.5 ? go(c, c, 0) : go(c, a, ss(11.5, 17, p)); },
    hang({ add, drone }) {
      const mv = (half, at, o) => { const p = add(makeMover(half, at, { r: 5, ...o })); p.noDraw = true; return p; };
      F.boxPl = mv(BOXW / 2, t => { const q = F.box(t); return { x: q.x, y: q.y, a: 0 }; }, { n: 5 });
      for (const k of [0, 1]) F.carriers.push(mv(CARR.half, t => ({ x: F.carr(k, t).x, y: CARR.y, a: 0 }), { n: 5 }));
      F.shoe = mv(64, () => ({ x: LAUNCH.x, y: LAUNCH.y, a: -0.16 }), { n: 3 });
      for (const P of PANELS) F.panels.push(mv(PHALF, t => ({ x: P.x, y: P.y, a: F.tilt(P.i, t) }), { n: 5 }));
      F.liftPl = mv(74, t => ({ ...F.lift(t), a: 0 }), { n: 3 });
      for (const [x, y] of [[-6880, -720], [-6620, -800], [-6330, -900], [-5900, -1130], [-5650, -1190], [-4900, -1080], [-4720, -980], [-4530, -880], [-4330, -780], [-4120, -640], [-3900, -520], [-3780, -420],
        [-3440, -450], [-3240, -520], [-3040, -590], [-2850, -680], [-2660, -790], [-2460, -900], [-2100, -1040], [-1820, -1070], [-1540, -1050], [-1260, -1070], [-980, -1040], [-1840, -470], [-1290, -600], [-700, -780], [-600, -640], [-420, -520]]) drone(x, y);
    },
    update(dt, t, m, fx) {
      F.t = t; F.thrown += dt; const alive = m.state !== 'dead', x = m.pos.x, y = m.pos.y, on = alive && m.state === 'ground' && m.surf ? m.surf.ch : null;
      // the warehouse's floor runs, slowly, your way
      if (on && on.poly === way) on.belt = x > ROLL[0] && x < ROLL[1] ? ROLL[2] : 0;
      // its lights: each comes on when something is under it
      for (let i = 0; i < 8; i++) { const c = HALL.x0 + BAY * (i + 0.5), here = alive && abs(x - c) < BAY * 0.8 && y > HALL.y && y < TOPY + 20, was = F.lights[i]; F.lights[i] = here ? min(1, was + dt * 7) : max(0, was - dt * 0.45); if (here && was < 0.1 && fx) fx.sfx('step', 500); }
      // the launcher: three lamps, a second each, and it goes
      const p = mod(t, LAUNCH.T); if (p < F.lp && F.lp !== undefined && abs(x - LAUNCH.x) < 1100) {
        F.shot = t; if (fx) { fx.sfx('release', 500); fx.sfx('knock', 0.5); }
        if (on && on.plant === F.shoe) { m.leaveSurface(); m.leftT = 0.25; m.vel.x = 560; m.vel.y = -1120; F.thrown = 0; if (fx) { fx.sfx('rebound', 900); fx.shake(6); fx.burst(x, y + 16, 16, ['#ff8a1e', '#ffffff', '#9cc8ff'], 380); } }
      }
      F.lp = p;
      // the gate
      if (F.gate.t < 0 && alive && x > GATE - 150 && x < GATE + 200 && y > TOPY - 250) { F.gate.t = 0; if (fx) fx.sfx('checkpoint'); }
      if (F.gate.t >= 0) F.gate.t += dt;
    },
    frame(m) {
      const { x, y } = m.pos;
      if (x < -5700 || (y < -560 && x < -4900)) return { zoom: 0.66, ax: x + 170, ay: min(-400, y + 50), k: 0.65 };
      if (x < -3720) return { zoom: 0.68, ax: x + 160, ay: min(-240, y + 30), k: 0.65 };
      if (x < HALL.x0 - 60) return { zoom: 0.7, ax: x + 190, ay: min(portY(x) - 190, y + 40), k: 0.6 };
      if (x < HALL.x1 + 40) return { zoom: 0.74, ax: x + 110, ay: y < HALL.y + 10 ? y + 100 : max(-560, min(-430, y)), k: 0.65 };
      return { zoom: 0.84, ax: x + 90, ay: min(-330, y - 30), k: 0.6 };
    },
  };
  return F;
}

/* ================================================================ drawn */
const ORANGE = '#ff8a1e', STEEL = '#9cc8ff', WHITE = '#eaf4ff', RED = '#ff4636', GREEN = '#6dffb0', LIP = '#ffd9a8';
const COLS = ['#a8501a', '#24507c', '#5c6c7c', '#8a2f2a', '#1f5f60', '#b8c4cc'];
const inV = (v, a, b) => b > v.x0 && a < v.x1;
// edges of one look are gathered and stroked together: pen() gives the path, spill() lays them down
let bag = new Map();
const pen = (c = STEEL, w = 1, a = 0.7) => { const k = c + w + '|' + a; let e = bag.get(k); if (!e) bag.set(k, e = { c, w, a, p: new Path2D() }); return e.p; };
const spill = ctx => { const b = bag; bag = new Map(); for (const e of b.values()) if (e.w < 0) { ctx.strokeStyle = e.c; ctx.lineWidth = -e.w; ctx.globalAlpha = e.a; ctx.stroke(e.p); ctx.globalAlpha = 1; } else glow(ctx, e.p, e.c, '#ffffff', e.w, e.a); };
const go = (p, pts, close) => { p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); if (close) p.closePath(); };
const ln = (p, a, b, c, d) => { p.moveTo(a, b); p.lineTo(c, d); };
const ring = (p, x, y, r) => { p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); };
const fill = (ctx, col, pts) => { ctx.fillStyle = col; ctx.beginPath(); go(ctx, pts, true); ctx.fill(); };
const face = (ctx, col, p, pts) => { fill(ctx, col, pts); go(p, pts, true); };
const R4 = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const dot = (ctx, x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
const lights = new Map();
const halo = (ctx, x, y, r, c, a) => {
  if (a <= 0.005) return; let im = lights.get(c); if (!im) { im = document.createElement('canvas'); im.width = im.height = 64; const g = im.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, c + 'ff'); q.addColorStop(0.25, c + '70'); q.addColorStop(1, c + '00'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); lights.set(c, im); }
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = min(1, a); ctx.drawImage(im, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
};
const say = (ctx, s, x, y, px, col, w = 700, font = 'ui-monospace, Menlo, Consolas, monospace', al = 'center') => { ctx.font = `${w} ${px}px ${font}`; ctx.textAlign = al; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(s, x, y); };
const cone = (ctx, x, y, w0, y1, w1, a, c = '214,236,255') => { ctx.globalCompositeOperation = 'lighter'; const g = ctx.createLinearGradient(0, y, 0, y1); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.beginPath(); go(ctx, [[x - w0, y], [x + w0, y], [x + w1, y1], [x - w1, y1]], true); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; };

// a shipping box, ribs and corner castings; n: which (its colour, its number)
function crate(ctx, x, y, n, k = 1) {
  const w = BOXW, h = BOXH, c = COLS[floor(hash(n * 3.7) * 6)]; ctx.fillStyle = c; ctx.globalAlpha = k; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1; const r = pen('#ffffff', -1, 0.13), e = pen('#dcecff', 1, 0.6);
  for (let q = x + 18; q < x + w - 8; q += 15) ln(r, q, y + 10, q, y + h - 10); go(e, R4(x + 1, y + 1, w - 2, h - 2), true); ln(e, x + 1, y + 9, x + w - 1, y + 9); ln(e, x + 1, y + h - 9, x + w - 1, y + h - 9);
  if (n % 3 === 0) say(ctx, ['HYDRA', 'NORDLINE', 'OMNI', 'K·SEA'][n % 4], x + w * 0.46, y + h * 0.52, 26, 'rgba(255,255,255,0.72)', 800, 'Futura, "Trebuchet MS", sans-serif'); say(ctx, String(4400 + n * 7), x + w - 12, y + 23, 11, 'rgba(255,255,255,0.7)', 700, undefined, 'right');
}
function turbine(ctx, x, y, h, r, a, p, w = 1) { const T = 3 + h * 0.012; fill(ctx, '#aebfce', [[x - T, y], [x + T, y], [x + T * 0.5, y - h], [x - T * 0.5, y - h]]); ctx.fillStyle = '#d6e4f0'; for (let k = 0; k < 3; k++) { const b = a + k * TAU / 3, c = cos(b), s = sin(b), q = r * 0.05 * w; ctx.beginPath(); ctx.moveTo(x - s * q * 0.4, y - h + c * q * 0.4); ctx.quadraticCurveTo(x + c * r * 0.25 - s * q * 1.6, y - h + s * r * 0.25 + c * q * 1.6, x + c * r, y - h + s * r); ctx.lineTo(x + s * q * 0.4, y - h - c * q * 0.4); ctx.fill(); if (p) ln(p, x, y - h, x + c * r, y - h + s * r); } dot(ctx, x, y - h, r * 0.045 + 2, '#f4faff'); }

export function drawPortSky(R, Wd, Ht) {
  const k = 1 - ss(-1300, -700, R.cam.x); if (k < 0.01) return; const { ctx } = R, g = ctx.createLinearGradient(0, 0, 0, Ht);
  g.addColorStop(0, `rgba(20,48,78,${0.95 * k})`); g.addColorStop(0.42, `rgba(52,104,146,${0.95 * k})`); g.addColorStop(0.68, `rgba(136,178,206,${0.92 * k})`); g.addColorStop(0.8, `rgba(206,222,228,${0.9 * k})`); g.addColorStop(1, `rgba(150,184,206,${0.9 * k})`); ctx.fillStyle = g; ctx.fillRect(0, 0, Wd, Ht);
  // the sun, white, just up; long flat cloud
  const sx = Wd * (0.72 - R.cam.x * 0.00001), sy = Ht * 0.6; ctx.globalCompositeOperation = 'lighter'; { const q = ctx.createRadialGradient(sx, sy, 0, sx, sy, Ht * 0.42); q.addColorStop(0, `rgba(255,240,214,${0.6 * k})`); q.addColorStop(0.25, `rgba(255,236,206,${0.24 * k})`); q.addColorStop(1, 'rgba(255,236,206,0)'); ctx.fillStyle = q; ctx.fillRect(sx - Ht * 0.42, sy - Ht * 0.42, Ht * 0.84, Ht * 0.84); } ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = `rgba(255,252,244,${0.95 * k})`; ctx.beginPath(); ctx.arc(sx, sy, Ht * 0.034, 0, TAU); ctx.fill();
  for (let i = 0; i < 9; i++) { const x = mod(hash(i) * Wd * 1.6 - R.cam.x * 0.02 - R.t * 1.5, Wd * 1.6) - Wd * 0.3, y = Ht * (0.16 + 0.42 * hash(i + 9)), w = Wd * (0.14 + 0.2 * hash(i + 4)); ctx.fillStyle = `rgba(226,240,250,${(0.05 + 0.08 * hash(i + 2)) * k})`; ctx.beginPath(); ctx.ellipse(x, y, w, Ht * 0.008 + 3, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(x + w * 0.3, y - Ht * 0.01, w * 0.5, Ht * 0.007 + 2, 0, 0, TAU); ctx.fill(); }
}

export function drawPortBack(R, v, F) {
  if (v.x0 > 200) return; const { ctx } = R, t = R.t, w = v.x1 > WALLX ? { ...v, x1: WALLX } : v; if (w.x1 > w.x0) {
    ctx.save(); ctx.beginPath(); ctx.rect(v.x0 - 10, v.y0 - 10, w.x1 - v.x0 + 10, v.y1 - v.y0 + 20); ctx.clip();
    far(ctx, w, t);
    // ---- the land from the quay's face on, and what it is made of
    { const a = max(w.x0 - 20, -5700), b = min(w.x1 + 20, 150); if (b > a) { const p = [[a, max(0, portY(a)) || portY(a)], ...PORTG.filter(q => q[0] > a && q[0] < b), [b, portY(b)]]; if (a < -5640) { p[0] = [a, 0]; } fill(ctx, '#0a1422', [...p, [b, v.y1 + 20], [a, v.y1 + 20]]); strataUnder(R, Object.assign(p, { body: 'plate' }), w); } }
    if (inV(w, -8600, -5600)) ship(ctx, w, F, t);
    if (inV(w, -6500, -3600)) yard(ctx, w, F, t);
    if (inV(w, -3750, -2300)) panels(ctx, w, F, t);
    if (inV(w, HALL.x0 - 60, HALL.x1 + 60)) store(ctx, w, F, t);
    spill(ctx); ctx.restore();
  }
  if (inV(v, -760, 200)) gate(ctx, v, F, t); spill(ctx);
}
// the sea and what stands in it; the works along the shore. Further, and slower than you
function far(ctx, v, t) {
  const cx = (v.x0 + v.x1) / 2, at = (x, k) => x + (cx - x) * k, hz = -96 + (v.y0 + v.y1) * 0.09, bot = max(140, v.y1);
  const g = ctx.createLinearGradient(0, hz, 0, hz + 300); g.addColorStop(0, '#a9c6d6'); g.addColorStop(0.2, '#4f7f9c'); g.addColorStop(1, '#12304a'); ctx.fillStyle = g; ctx.fillRect(v.x0 - 5, hz, v.x1 - v.x0 + 10, bot - hz + 20);
  ctx.fillStyle = 'rgba(255,250,236,0.55)'; for (let i = 0; i < 40; i++) { const d = hash(i), y = hz + 4 + 230 * d * d, x = v.x0 + mod(hash(i + 11) * 3000 - cx * (0.2 + 0.5 * d) + 10 * sin(t + i), v.x1 - v.x0); ctx.globalAlpha = 0.25 + 0.5 * abs(sin(t * 1.4 + i * 2)); ctx.fillRect(x, y, 14 + 40 * d, 1.5 + d); } ctx.globalAlpha = 1;
  for (let i = 0; i < 16; i++) { const x = at(-9600 + i * 610 + 160 * hash(i), 0.7); if (inV(v, x - 120, x + 120)) turbine(ctx, x, hz + 6 + 10 * hash(i + 3), 170 + 60 * hash(i + 6), 96, t * (0.7 + 0.2 * hash(i)) + i, null); }
  // another ship, going; its boxes
  { const x = at(-9000 + mod(t * 26, 9000), 0.55), y = hz + 26; if (inV(v, x - 260, x + 260)) { fill(ctx, '#1c3448', [[x - 190, y], [x - 200, y - 26], [x + 176, y - 26], [x + 206, y - 36], [x + 186, y]]); ctx.fillStyle = '#dfeaf2'; ctx.fillRect(x - 176, y - 82, 34, 56); for (let i = 0; i < 11; i++) { const h = 10 * (1 + floor(4 * hash(i + 2))); ctx.fillStyle = COLS[i % 6]; ctx.fillRect(x - 134 + i * 26, y - 26 - h, 24, h); } } }
  // cranes over there, their booms up; and parcels, by air
  const p = pen('#dcebf6', -1.4, 0.4); for (const X of [-7600, -6300, -5000, -3300, -2000, -900]) { const x = at(X, 0.42), y = hz + 30; if (!inV(v, x - 200, x + 200)) continue; ln(p, x, y, x, y - 230); ln(p, x + 60, y, x + 60, y - 230); ln(p, x - 150, y - 178, x + 110, y - 178); ln(p, x + 30, y - 290, x - 150, y - 178); ln(p, x + 30, y - 290, x + 110, y - 178); ln(p, x, y - 230, x + 30, y - 290); ln(p, x + 60, y - 230, x + 30, y - 290); }
  spill(ctx);
  for (let i = 0; i < 9; i++) { const x = at(-9000 + mod(i * 1130 + t * (90 + 20 * (i % 3)), 9600), 0.25), y = -620 - 90 * (i % 4) + 8 * sin(t * 2 + i); if (!inV(v, x - 40, x + 40)) continue; ctx.fillStyle = '#16283c'; ctx.fillRect(x - 12, y - 4, 24, 6); ctx.fillRect(x - 24, y - 8, 48, 2); ctx.fillStyle = '#c87a30'; ctx.fillRect(x - 8, y + 4, 16, 12); if (mod(t * 1.5 + i * 0.3, 1) < 0.3) halo(ctx, x, y, 22, RED, 0.9); }
}
function ship(ctx, v, F, t) {
  // ---- the hull: white over red, its name; the water at it
  const h = [[-8640, DECK - 40], [-8560, DECK], [-5960, DECK], [-5860, DECK - 30], [-5905, 40], [-5960, 150], [-8480, 150]], e = pen(WHITE, 1.4, 0.8); const g = ctx.createLinearGradient(0, DECK, 0, 150); g.addColorStop(0, '#2c4c68'); g.addColorStop(0.62, '#16304a'); g.addColorStop(0.64, '#7a2a20'); g.addColorStop(1, '#3a1410'); ctx.fillStyle = g; ctx.beginPath(); go(ctx, h, true); ctx.fill(); go(e, h, true); const j = pen('#dcecff', -1, 0.14); for (let x = -8500; x < -5960; x += 130) ln(j, x, DECK + 6, x, 40); ln(j, -8600, -120, -5880, -120); ln(j, -8600, -10, -5890, -10);
  ctx.fillStyle = ORANGE; ctx.fillRect(-8560, DECK + 26, 2610, 9); say(ctx, 'PRIDE OF NOBODY', -6540, -70, 62, 'rgba(234,244,255,0.88)', 800, 'Futura, "Trebuchet MS", sans-serif'); say(ctx, 'NO CREW · NO CABINS · MIND THE DOORS', -6540, -22, 17, 'rgba(234,244,255,0.55)'); for (let y = -150; y < 60; y += 34) say(ctx, String(12 - floor((y + 150) / 34)), -5945, y, 12, 'rgba(255,255,255,0.6)');
  // ---- its house: lit, all of it, for no one
  if (inV(v, HOUSE[0] - 60, HOUSE[1] + 100)) { const [a, b] = HOUSE; face(ctx, '#dfe9f0', e, R4(a, -700, b - a, 440)); ctx.fillStyle = 'rgba(20,44,66,0.28)'; ctx.fillRect(b - 60, -700, 60, 440); for (let k = 0; k < 4; k++) for (let i = 0; i < 6; i++) { ctx.fillStyle = '#ffeec8'; ctx.fillRect(a + 22 + i * 42, -590 + k * 80, 24, 26); } fill(ctx, '#12304a', R4(a - 10, -676, b - a + 24, 44)); ctx.fillStyle = 'rgba(180,225,255,0.55)'; for (let i = 0; i < 7; i++) ctx.fillRect(a + 2 + i * 40, -670, 34, 32); ln(e, a + 90, -700, a + 90, -850); const r = t * 2.4; ln(e, a + 90 - 46 * cos(r), -800, a + 90 + 46 * cos(r), -800); face(ctx, ORANGE, e, R4(a + 180, -790, 60, 90)); if (mod(t, 2) < 1) halo(ctx, a + 90, -856, 40, RED, 0.9); }
  STACKS.forEach(([x, n, y], i) => { if (y === DECK && inV(v, x, x + BOXW)) for (let k = 0; k < n; k++) crate(ctx, x, y - (k + 1) * BOXH, i * 7 + k); });
  // lashing posts; the rail you walk by; a gull, which is at home
  const p = pen(STEEL, 1.1, 0.55); for (let x = -7640; x < -5960; x += 66) if (inV(v, x, x + 66)) { ln(p, x, DECK, x, DECK - 34); ln(p, x, DECK - 34, x + 66, DECK - 34); } spill(ctx); gull(ctx, -7300, DECK - 34, t, 1); gull(ctx, -5700, -34, t + 3, -1); gull(ctx, -6700, -560, t + 7, 1);
  { const w = pen('#dff2ff', -2, 0.5); for (let x = floor(v.x0 / 60) * 60; x < min(v.x1, -5700); x += 60) { w.moveTo(x, 118 + 5 * sin(t * 1.5 + x)); w.quadraticCurveTo(x + 30, 106 + 5 * sin(t * 1.2 + x), x + 60, 118 + 5 * sin(t * 1.5 + x + 60)); } ctx.fillStyle = '#12304a'; ctx.fillRect(v.x0 - 5, 120, max(0, min(v.x1, -5700) - v.x0 + 5), max(20, v.y1 - 110)); }
  // ---- the ramp to the quay, the quay's wall, its lamps
  const q = pen(ORANGE, 1.2, 0.8); go(q, [[-5960, DECK + 12], [-5640, 12]]); for (let i = 0; i < 9; i++) { const x = -5950 + i * 36, y = portY(x); ln(q, x, y + 2, x + 18, portY(x + 18) + 12); } face(ctx, '#0e1c2c', pen(STEEL, 1.2, 0.6), R4(-5716, 0, 18, 400));
}
const gull = (ctx, x, y, t, f) => { const l = sin(t * 0.8) > 0.3 ? -f : f; ctx.fillStyle = '#f6fbff'; ctx.beginPath(); ctx.ellipse(x, y - 13, 13, 6.5, -0.2 * f, 0, TAU); ctx.fill(); dot(ctx, x + 9 * f, y - 23, 5, '#f6fbff'); ctx.fillStyle = '#8fa6b8'; ctx.beginPath(); ctx.ellipse(x - 4 * f, y - 14, 11, 4, -0.1 * f, 0, TAU); ctx.fill(); fill(ctx, ORANGE, [[x + 9 * f + 4 * l, y - 25], [x + 9 * f + 12 * l, y - 22], [x + 9 * f + 4 * l, y - 21]]); ctx.fillStyle = ORANGE; ctx.fillRect(x - 3, y - 8, 1.6, 8); ctx.fillRect(x + 3, y - 8, 1.6, 8); };

function yard(ctx, v, F, t) {
  // ---- floodlight masts; the sign
  for (const x of [-5130, -4110, -3790]) if (inV(v, x - 200, x + 200)) { const p = pen(WHITE, 1.4, 0.6); ln(p, x, 0, x, -640); ln(p, x - 46, -640, x + 46, -640); for (let k = -1; k <= 1; k++) { ctx.fillStyle = '#f6fbff'; ctx.fillRect(x + k * 34 - 12, -654, 24, 13); } halo(ctx, x, -646, 150, '#eaf4ff', 0.7); cone(ctx, x, -640, 40, 0, 250, 0.12); }
  STACKS.forEach(([x, n, y], i) => { if (y === 0 && inV(v, x, x + BOXW)) for (let k = 0; k < n; k++) { if (n === 5 && k === 4) opened(ctx, x, -500, t); else crate(ctx, x, -(k + 1) * BOXH, i * 7 + k); } });
  if (inV(v, -5700, -5060)) { const x = -5395, e = pen(WHITE, 1.2, 0.8); for (const d of [-120, 120]) ln(e, x + d, 0, x + d, -260); face(ctx, '#0b1a2a', e, R4(x - 146, -394, 292, 134)); say(ctx, 'DAYS SINCE A PERSON', x, -368, 18, '#cfe4f6'); say(ctx, 'WAS HERE', x, -346, 18, '#cfe4f6'); say(ctx, '4,118', x, -298, 50, ORANGE); halo(ctx, x, -298, 130, ORANGE, 0.3); }
  // ---- the quay crane: legs, boom, the house on it that nobody sits in
  if (inV(v, CRANE.x0 - 60, CRANE.x1 + 60)) {
    const { x0, x1, y, legs: [a, b] } = CRANE, e = pen(ORANGE, 1.8, 0.95), k = pen('#ffb870', -2, 0.6), m = (a + b) / 2; for (const x of [a, b]) { fill(ctx, '#7a3c10', R4(x - 13, y, 26, -y)); go(e, [[x - 13, 0], [x - 13, y]]); go(e, [[x + 13, 0], [x + 13, y]]); dot(ctx, x - 24, -12, 12, '#060a10'); dot(ctx, x + 24, -12, 12, '#060a10'); } for (const h of [-420, -720]) { fill(ctx, '#7a3c10', R4(a, h, b - a, 20)); go(e, R4(a + 13, h, b - a - 26, 20)); } ln(k, a + 13, -700, b - 13, y); ln(k, b - 13, -700, a + 13, y); ln(k, a + 13, -400, b - 13, -700);
    fill(ctx, '#7a3c10', R4(x0, y, x1 - x0, 24)); go(e, R4(x0, y, x1 - x0, 24), true); for (let x = x0; x < x1 - 20; x += 60) { ln(k, x, y + 24, x + 30, y); ln(k, x + 30, y, x + 60, y + 24); } const ty = y - 250; ln(e, a, y, m, ty); ln(e, b, y, m, ty); ln(k, m, ty, x0 + 40, y); ln(k, m, ty, x0 + 420, y); ln(k, m, ty, x1 - 20, y); if (mod(t, 2) < 1) halo(ctx, m, ty - 8, 60, RED, 0.9); dot(ctx, m, ty - 8, 6, RED); face(ctx, '#1b3046', pen(WHITE, 1.1, 0.8), R4(b + 30, y + 30, 130, 76)); say(ctx, 'STS-1', b + 95, y + 68, 24, ORANGE);
    face(ctx, '#5a2c0c', k, R4(a - 90, -880, 130, 12));
  }
  if (inV(v, -3760, -3500)) { // the launcher: a rail up a frame, its shoe, three lamps
    const { x, y } = LAUNCH, e = pen(ORANGE, 1.5, 0.95), k = pen(STEEL, 1.2, 0.7), p = mod(t, LAUNCH.T); go(e, [[x - 70, y + 30], [x + 180, y - 150]]); go(e, [[x - 62, y + 42], [x + 188, y - 138]]); for (let i = 0; i < 8; i++) ln(k, x - 60 + i * 31, y + 24 - i * 22.4, x - 54 + i * 31, y + 34 - i * 22.4); ln(k, x + 150, y - 118, x + 150, -30); ln(k, x + 60, y - 50, x + 60, -20); ln(k, x + 60, -20, x + 150, y - 118); ln(k, x - 50, y + 30, x - 50, 0);
    for (let i = 0; i < 3; i++) { const on = p > i + 0.9; dot(ctx, x + 40 + i * 34, y - 90 - i * 24, 9, on ? (p > 3.6 ? '#ffffff' : ORANGE) : '#33465a'); if (on) halo(ctx, x + 40 + i * 34, y - 90 - i * 24, 40, ORANGE, 0.8); } const s = t - (F.shot ?? -9); if (s < 0.9) { const u = s; const X = x + 560 * u * 1.2, Y = y - 60 - 1000 * u + 700 * u * u; ctx.fillStyle = '#16283c'; ctx.fillRect(X - 14, Y - 5, 28, 8); ctx.fillStyle = WHITE; ctx.fillRect(X - 26, Y - 9, 52, 2.4); halo(ctx, X, Y, 40, WHITE, 0.5 * (1 - u)); }
  }
}
// box 4471: its door is open. Inside it is green, and wet
function opened(ctx, x, y, t) {
  crate(ctx, x, y, 11); fill(ctx, '#0c2a1c', R4(x, y + 6, 118, BOXH - 12)); halo(ctx, x + 40, y + 60, 150, '#6dffb0', 0.6); const e = pen('#8dffb0', 1.3, 0.95); for (let i = 0; i < 15; i++) { const X = x + 4 + i * 7.6, h = 22 + 38 * hash(i), s = 7 * sin(t * 1.3 + i * 0.7); e.moveTo(X, y + BOXH - 6); e.quadraticCurveTo(X, y + BOXH - 6 - h * 0.6, X + s - (i < 5 ? 10 : 0), y + BOXH - 6 - h); }
  const r = pen('#dff2ff', -1.2, 0.65); for (let i = 0; i < 9; i++) { const X = x + 8 + i * 12.5, u = mod(t * 1.6 + hash(i), 1); ln(r, X, y + 10 + 76 * u, X, y + 20 + 76 * u); } for (const [X, h, c] of [[x + 30, 46, '#ff7ae0'], [x + 70, 58, '#ffe27a'], [x + 98, 38, '#ff7ae0']]) { dot(ctx, X + 4 * sin(t * 1.3 + X), y + BOXH - 8 - h, 5, c); halo(ctx, X, y + BOXH - 8 - h, 22, c, 0.7); }
  face(ctx, '#1f5f60', pen(WHITE, 1.1, 0.8), [[x, y + 2], [x - 46, y - 8], [x - 46, y + BOXH + 8], [x, y + BOXH - 2]]); const v = pen('#6dffb0', 1.2, 0.8); for (const d of [0, 14, 30]) { v.moveTo(x + d, y + BOXH - 6); v.quadraticCurveTo(x + d - 14, y + BOXH + 26, x + d - 6 + 5 * sin(t + d), y + BOXH + 44 + d); }
}
function panels(ctx, v, F, t) {
  // ---- the wind farm, near: one of them very near
  for (const [x, h, r, s] of [[-3520, 620, 250, 0.9], [-3060, 900, 400, 0.6], [-2560, 560, 230, 1]]) if (inV(v, x - r, x + r)) { turbine(ctx, x, portY(x), h, r, t * s + x, pen('#ffffff', -1.4, 0.45)); if (mod(t, 2) < 1) halo(ctx, x, portY(x) - h - 14, 34, RED, 0.8); }
  // a field of them going back, all at the one angle
  const a = F.tilt(0, t), c = cos(a), s = sin(a); for (let k = 0; k < 2; k++) for (let i = 0; i < 12; i++) { const x = -3600 + i * 104 + k * 50, y = portY(x) - 26 - (1 - k) * 34, w = 38 + 8 * k; if (!inV(v, x - 50, x + 50) || x > HALL.x0 - 60) continue; ctx.fillStyle = k ? '#1c4468' : '#2a5478'; ctx.beginPath(); go(ctx, [[x - w * c, y - w * s - 5], [x + w * c, y + w * s - 5], [x + w * c, y + w * s + 6], [x - w * c, y - w * s + 6]], true); ctx.fill(); ln(pen('#cfe8ff', -1.2, 0.5), x - w * c, y - w * s - 5, x + w * c, y + w * s - 5); ln(pen('#cfe8ff', -1.2, 0.3), x, y, x, portY(x)); }
  for (const P of PANELS) if (inV(v, P.x - 130, P.x + 130)) { const e = pen(STEEL, 1.4, 0.8), g = portY(P.x); ln(e, P.x, P.y + 12, P.x, g); ln(e, P.x - 22, g, P.x + 22, g); }
}
function store(ctx, v, F, t) {
  const { x0, x1, y } = HALL, e = pen(STEEL, 1.4, 0.7), B = (y + TOPY) / 2; fill(ctx, '#07101c', R4(x0, y, x1 - x0, TOPY - y)); go(e, [[x0, TOPY - 190], [x0, y], [x1, y], [x1, TOPY - 190]]);
  // the back racks, a long way in; what is on them, box after box; then the lights over each bay
  const d = pen('#7aa4cc', -1, 0.2); for (let x = x0 + 30; x < x1; x += 66) if (inV(v, x, x + 66)) { ln(d, x, y + 40, x, TOPY); for (let k = 0; k < 7; k++) { const Y = TOPY - 20 - k * 84; ln(d, x, Y, x + 66, Y); const l = F.lights[max(0, min(7, floor((x + 30 - x0) / BAY)))]; if (hash(x + k * 9) > 0.25) { ctx.fillStyle = `rgba(${90 + 80 * l},${120 + 70 * l},${150 + 60 * l},${0.12 + 0.3 * l})`; ctx.fillRect(x + 6, Y - 50 - 14 * hash(x + k), 48, 50 + 14 * hash(x + k)); } } }
  for (let i = 0; i < 8; i++) { const l = F.lights[i], c = x0 + BAY * (i + 0.5); if (!inV(v, c - 220, c + 220)) continue; ctx.fillStyle = l > 0.05 ? `rgba(240,248,255,${0.3 + 0.7 * l})` : '#22364c'; ctx.fillRect(c - 62, y + 26, 124, 9); if (l > 0.03) { cone(ctx, c, y + 34, 60, TOPY, 200, 0.34 * l); halo(ctx, c, y + 32, 150, '#eaf4ff', 0.7 * l); } }
  // the racks you can stand on, and their loads
  RACKS.forEach(([a, b], r) => { if (!inV(v, a - 20, b + 20)) return; const q = pen(ORANGE, 1.3, 0.75); for (const x of [a + 5, (a + b) / 2, b - 5]) ln(q, x, TOPY, x, SHELF[2] - 60); for (let i = 0; i < 2; i++) { const xa = i ? (a + b) / 2 : a + 5, xb = i ? b - 5 : (a + b) / 2; ln(pen('#ffb870', -1.2, 0.35), xa, TOPY, xb, SHELF[0]); ln(pen('#ffb870', -1.2, 0.35), xb, SHELF[0], xa, SHELF[1]); }
    [TOPY, ...SHELF].forEach((Y, k) => { for (let x = a + 16; x < b - 50; x += 64) { const n = hash(x * 0.37 + k * 5), l = F.lights[max(0, min(7, floor((x - x0) / BAY)))], w = 36 + 16 * n, h = 26 + 44 * hash(x + k); if (n < 0.22) continue; ctx.fillStyle = n > 0.75 ? `rgba(${120 + 90 * l},${70 + 40 * l},${36 + 10 * l},0.95)` : `rgba(${44 + 60 * l},${64 + 70 * l},${88 + 80 * l},0.95)`; ctx.fillRect(x, Y - h, w, h); ctx.fillStyle = `rgba(234,244,255,${0.18 + 0.5 * l})`; ctx.fillRect(x + w - 15, Y - h + 7, 9, 6); } }); });
  // the stacker: its mast, floor to roof, with a lamp on it
  { const q = F.lift(t), m = pen(WHITE, 1.4, 0.85); if (inV(v, q.x - 120, q.x + 120)) { fill(ctx, '#182c44', R4(q.x - 100, y + 60, 14, TOPY - y - 74)); go(m, R4(q.x - 100, y + 60, 14, TOPY - y - 74), true); face(ctx, '#182c44', m, R4(q.x - 116, TOPY - 16, 150, 14)); ln(m, q.x - 93, y + 60, q.x - 93, y + 44); halo(ctx, q.x - 93, q.y - 30, 90, ORANGE, 0.55); dot(ctx, q.x - 93, q.y - 30, 6, ORANGE); } } ln(pen(STEEL, 1.6, 0.5), x0 + 20, y + 44, x1 - 20, y + 44);
  if (inV(v, x0 - 60, x0 + 500)) say(ctx, 'STORE 9', x0 + 150, y - 40, 44, 'rgba(234,244,255,0.9)', 800, 'Futura, "Trebuchet MS", sans-serif');
}
// the gate. It looks at you, and has you down as a part
function gate(ctx, v, F, t) {
  const g = F.gate.t, e = pen(STEEL, 1.4, 0.85), Y = TOPY; for (const x of [GATE - 60, GATE + 44]) face(ctx, '#0d1828', e, R4(x, Y - 260, 16, 260)); face(ctx, '#0d1828', e, R4(GATE - 70, Y - 260, 140, 30)); const s = g >= 0 && g < 1.6, lamp = g < 0 ? WHITE : g < 1.6 ? ORANGE : GREEN; for (const x of [GATE - 44, GATE + 44]) { ln(pen(lamp, 1.8, 0.9), x, Y - 222, x, Y - 8); } halo(ctx, GATE, Y - 120, 170, lamp, 0.3);
  if (s) { const y = Y - 10 - 210 * abs(sin(g * PI / 0.8)); ln(pen('#ffffff', 2.4, 1), GATE - 42, y, GATE + 42, y); }
  face(ctx, '#04101c', pen(lamp, 1.2, 0.9), R4(GATE - 118, Y - 356, 236, 88)); const L = g < 0 ? ['NOTHING DUE', 'STAND CLEAR'] : g < 0.8 ? ['ITEM: 1', 'LOOKING'] : g < 1.6 ? ['ITEM: 1', 'NOT ON THE LIST'] : ['ADMITTED AS:', 'PART']; say(ctx, L[0], GATE, Y - 332, 19, '#dcecff'); say(ctx, L[1], GATE, Y - 298, 25, lamp);
  // the gangway over the bin, where it is seen from under
  if (v.x1 > -760) { const p = pen(STEEL, 1.1, 0.5); fill(ctx, '#12223a', R4(WALLX, Y, 150 - WALLX, 14)); for (let x = -740; x < 150; x += 74) { ln(p, x, Y, x, Y - 40); ln(p, x, Y - 40, min(150, x + 74), Y - 40); } }
}

export function drawPortMid(R, v, F) {
  if (v.x0 > 200) return; const { ctx } = R, t = R.t, top = pen(LIP, 2, 1), or = pen(ORANGE, 1.6, 0.95);
  // ---- the crane's box, by its four corners; and the cart it is put on
  { const q = F.box(t); if (inV(v, q.x - 200, q.x + 200)) { const x = q.x - BOXW / 2, k = pen(WHITE, -1.8, 0.75); if (!q.cart) { const ty = CRANE.y + 24; for (const s of [-1, 1]) { ln(k, q.x + s * 60, ty + 22, q.x + s * 60, q.y - 86); ln(k, q.x + s * 60, q.y - 86, q.x + s * (BOXW / 2 - 4), q.y); } face(ctx, '#1b3046', or, R4(q.x - 80, q.y - 98, 160, 14)); face(ctx, '#1b3046', or, R4(q.x - 74, ty, 148, 24)); } else { const wy = -50; face(ctx, '#1b3046', or, R4(q.x - 134, wy, 268, 26)); for (const s of [-104, -66, 66, 104]) { dot(ctx, q.x + s, -14, 14, '#060a10'); ring(pen(STEEL, 1, 0.7), q.x + s, -14, 14); } halo(ctx, q.x + 136, wy + 10, 40, WHITE, 0.7); halo(ctx, q.x - 136, wy + 10, 30, RED, 0.7); if (q.x <= BOX.quay + 1) { const ty = CRANE.y + 24; face(ctx, '#1b3046', or, R4(q.x - 74, ty, 148, 24)); for (const s of [-1, 1]) ln(k, q.x + s * 60, ty + 22, q.x + s * 60, -890); face(ctx, '#1b3046', or, R4(q.x - 80, -900, 160, 14)); } } crate(ctx, x, q.y, 3); ln(top, x, q.y, x + BOXW, q.y); } }
  // ---- the straddle carriers: four legs on wheels, a box in their arms
  for (const k of [0, 1]) { const { x, v: go_ } = F.carr(k, t), y = CARR.y, h = CARR.half; if (!inV(v, x - 180, x + 180)) continue; const e = pen(k ? WHITE : ORANGE, 1.6, 0.9); fill(ctx, k ? '#33506c' : '#8a4412', R4(x - h, y, h * 2, 24)); go(e, R4(x - h, y, h * 2, 24), true); for (const s of [-1, 1]) { fill(ctx, k ? '#2a435c' : '#743a10', R4(x + s * (h - 10) - 8, y + 24, 16, -y - 60)); go(e, R4(x + s * (h - 10) - 8, y + 24, 16, -y - 60)); face(ctx, '#14263a', e, R4(x + s * (h - 10) - 34, -40, 68, 20)); for (const d of [-20, 20]) { dot(ctx, x + s * (h - 10) + d, -14, 14, '#060a10'); ring(pen(STEEL, 1, 0.7), x + s * (h - 10) + d, -14, 14); const a = x / 14; ln(pen(STEEL, 1, 0.7), x + s * (h - 10) + d, -14, x + s * (h - 10) + d + 12 * cos(a), -14 + 12 * sin(a)); } }
    ctx.globalAlpha = 0.95; ctx.fillStyle = COLS[k ? 0 : 4]; ctx.fillRect(x - 92, y + 40, 184, 76); ctx.globalAlpha = 1; go(pen('#dcecff', 1, 0.6), R4(x - 92, y + 40, 184, 76), true); for (let q = x - 80; q < x + 88; q += 15) ln(pen('#ffffff', -1, 0.13), q, y + 48, q, y + 108); ln(e, x - 60, y + 24, x - 60, y + 40); ln(e, x + 60, y + 24, x + 60, y + 40); say(ctx, 'SC-' + (k + 1), x, y + 78, 22, 'rgba(255,255,255,0.8)'); if (go_ && mod(t * 2, 1) < 0.5) halo(ctx, x + h - 6, y - 8, 46, ORANGE, 1); dot(ctx, x + h - 6, y - 5, 5, ORANGE); ln(top, x - h, y, x + h, y); }
  // ---- the launcher's shoe, the panels, the stacker's plate
  if (inV(v, -3740, -3540)) { const { x, y } = LAUNCH, c = 64 * cos(0.16), s = 64 * sin(0.16); fill(ctx, '#7a3c10', [[x - c, y + s], [x + c, y - s], [x + c, y - s + 14], [x - c, y + s + 14]]); ln(top, x - c, y + s, x + c, y - s); }
  for (const P of PANELS) if (inV(v, P.x - 120, P.x + 120)) { const a = F.tilt(P.i, t), c = cos(a), s = sin(a), Q = (u, w) => [P.x + u * c - w * s, P.y + u * s + w * c]; face(ctx, '#123c66', pen('#9fd4ff', 1.2, 0.85), [Q(-PHALF, 0), Q(PHALF, 0), Q(PHALF, 13), Q(-PHALF, 13)]); const k = pen('#9fd4ff', -1, 0.5); for (let u = -PHALF + 16; u < PHALF; u += 16) { const p = Q(u, 1), q = Q(u, 12); ln(k, p[0], p[1], q[0], q[1]); } const p = Q(-PHALF, 0), q = Q(PHALF, 0); ln(top, p[0], p[1], q[0], q[1]); const g = mod(t + P.i * 0.12, 5); if (g < 1.2) { const u = Q(lerp(-PHALF, PHALF, g / 1.2), 0); halo(ctx, u[0], u[1], 90, '#ffffff', 0.9 * sin(g / 1.2 * PI)); } }
  { const q = F.lift(t); if (inV(v, q.x - 100, q.x + 100)) { face(ctx, '#7a3c10', or, R4(q.x - 88, q.y, 162, 12)); ln(top, q.x - 74, q.y, q.x + 74, q.y); } }
  for (const p of F.decks) if (inV(v, p[0][0], p[1][0])) ln(top, p[0][0], p[0][1], p[1][0], p[1][1]);
  // ---- the way itself, and the warehouse's rollers, going round
  { const a = max(v.x0 - 10, PORTG[0][0]), b = min(v.x1 + 10, 150), q = pen('#d6ecff', 1.8, 1); if (b > a) go(q, [[a, portY(a)], ...PORTG.filter(p => p[0] > a && p[0] < b), [b, portY(b)]]);
    const h = pen(ORANGE, -2.4, 0.75); for (let x = floor(v.x0 / 26) * 26; x < v.x1; x += 26) if ((x > -5690 && x < -5560) || (x > -440 && x < 140)) ln(h, x, portY(x) + 10, x + 10, portY(x) + 3); if (inV(v, ROLL[0], ROLL[1])) { const c = pen(ORANGE, -2.2, 0.85), o = mod(t * ROLL[2], 46); for (let x = max(ROLL[0], floor((v.x0 - ROLL[0]) / 46) * 46 + ROLL[0]) + o; x < min(v.x1, ROLL[1]); x += 46) go(c, [[x - 6, TOPY + 5], [x + 4, TOPY + 12], [x - 6, TOPY + 19]]); ln(pen(ORANGE, 1.6, 0.9), ROLL[0], TOPY, ROLL[1], TOPY); } }
  spill(ctx);
}
// the hall's west wall, seen on its edge: over the gangway a door, and steel above it, out of sight
export function drawPortFront(R, v) {
  if (!inV(v, WALLX - 60, WALLX + 10)) return; const { ctx } = R, x = WALLX - 46, y = TOPY - 250, e = pen(STEEL, 1.4, 0.7); if (v.y0 < y) { fill(ctx, '#0b1626', R4(x, v.y0 - 10, 46, y - v.y0 + 10)); ln(e, x, v.y0 - 10, x, y); ln(e, x + 46, v.y0 - 10, x + 46, y); ln(e, x, y, x + 46, y); const h = pen(ORANGE, -3, 0.8); for (let q = 0; q < 3; q++) ln(h, x + 4 + q * 14, y - 4, x + 14 + q * 14, y - 20); for (let q = y - 90; q > v.y0; q -= 160) ln(pen(STEEL, 1, 0.25), x, q, x + 46, q); } spill(ctx);
}
