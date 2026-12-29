/*
 * The rim of THE RING (ring.js): the way round it to the garden, from the dock. World x -8,300
 * to -440; the garden goes on from there, through a hatch in what was its end wall. People live
 * here: their lamps are on, their washing is out. (The world after the factory: nothing in it is
 * new, and nothing in it is in step.)
 *
 *   1  the dock        -8,300 to -7,230. A shuttle just in. The airlock: in, the door shuts
 *                      behind you, and the other opens and throws you over the hold's well
 *   2  the carousel    -7,060 to -6,100. The hold is a wheel: what people brought up with them,
 *                      going round. LOW the floor and the ramp; or ride it up, and off to HIGH
 *   3  the gallery     -6,060 to -4,560. All of the Earth, turning. Every so often the sun
 *                      comes round it, and the blinds over the glass lie flat for it: HIGH is
 *                      along them while they do. At the end of them, somebody's seat
 *   4  the quarters    -4,560 to -3,420. Cabins four high; someone asleep; someone running,
 *                      and the track going round under him. The balconies are a way
 *   5  the workshop    -3,420 to -2,760. Three old arms that pass things along. On a tray, you
 *                      are a thing: tossed hand to hand up to the farm's top deck
 *   6  the farm        -2,760 to -1,720. Wheat, tomatoes, tanks of fish, under pink lamps
 *   7  the shaft       -1,720 to -1,200. Up toward the axis, on ledges, or on the fan's breath:
 *                      the first place you feel the world's rule. Each jump goes further than
 *                      the last. The cat has gone all the way up, to sleep where it is softest.
 *                      Then a long way down, slowly, over the orchard to the hatch
 *
 * Its weight is the world's own (gravAt, by height). Its sky is its own (drawRimSky), as far as
 * the garden's bulkhead. The still things are paths made once (scene).
 */
import { glow } from '../draw.js';
import { makeStem } from '../plants.js';
const { sin, cos, abs, max, min, floor, PI, hypot, sign, sqrt } = Math;
const hash = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };
const ss = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const line = (p, x0, y0, x1, y1) => { p.moveTo(x0, y0); p.lineTo(x1, y1); };
const shape = (p, pts) => { p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); p.closePath(); };
const disc = (p, x, y, r) => { p.moveTo(x + r, y); p.arc(x, y, r, 0, PI * 2); };
const inV = (v, a, b) => b > v.x0 && a < v.x1;

export const RIM0 = -8300, BULK = -432, TOP = -1420;
const DOOR0 = -7560, DOOR1 = -7230, LINT = -240;                      // the airlock's two doors, its lintel
const WELL = [-7060, -6840, 170];                                     // the hold's well: open to the dark
const WH = { x: -6480, y: -400, r: 330, n: 7, P: 17, half: 60 };      // the carousel
const FLOORA = [[RIM0 - 900, 0],   // (it goes on behind the shuttle, past where you can)
  [WELL[0], 0]];
export const FLOORB = [[WELL[1], 0], [-6080, 0], [-5700, -240], [-4640, -240], [-4400, -100], [-2700, -100], [-2560, -180], [-2280, -180], [-2140, -260], [-1220, -260], [-740, 0]];
const DAY = 24, BLINDS = [-5610, -5390, -5170, -4950, -4730].map((x, i) => ({ x, y: -600 - (i % 2) * 34, i })), BW = 84;
const SEAT = [-4600, -4440, -790];
const BALC = [[-4440, -4060, -300], [-4120, -3880, -470], [-4470, -4260, -640]];
const ARMS = [[-3360, -150, -3200, -330], [-3090, -360, -2960, -550], [-2850, -580, -2715, -750]].map(([px, py, qx, qy], i) => ({ px, py, qx, qy, i, sx: (px + qx) / 2, sy: qy - 170 }));
const AT = 5.2, TRAY = 56, HIGHDECK = [-2600, -2270, -740];
const RACKS = [[-2660, -2270, [-350, -545, -740, -935, -1130]], [-2210, -1810, [-440, -650, -860, -1070]]];   // the farm's shelves: every one will hold you
const FAN = { x: -1480, w: 100, y0: -250, y1: -1190 };
const STEPS = [[-1710, -1590, -470], [-1370, -1250, -680], [-1710, -1590, -900], [-1400, -1190, -1130]];

const top = x => { const P = x <= WELL[0] ? FLOORA : x >= WELL[1] ? FLOORB : null; if (!P) return null; for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const [ax, ay] = P[i - 1], [bx, by] = P[i]; return ay + (by - ay) * max(0, x - ax) / (bx - ax); } return 0; };

/* ================================================================ what it adds to the build */
export function buildRim({ ledge, wall, roof }) {
  const L = {
    clk: 14, lock: { st: 'open', t: 9, a: 1, b: 0, hiss: 0 }, hatch: 0, pods: [], blinds: BLINDS.map(b => ({ ...b, a: PI / 2 })), arms: ARMS.map(a => ({ ...a, x: a.px, y: a.py, tip: 0 })),
    toss: null, sun: 0, cat: { look: 0 }, scene: null, came: 0, tossed: 0,
    polys: [
      Object.assign(FLOORA.map(q => q.slice()), { paved: true }),
      wall(DOOR0, LINT, TOP), wall(DOOR1, TOP, LINT), roof([[DOOR0, LINT], [DOOR1, LINT]]),
      roof([[RIM0, TOP], [BULK - 12, TOP]]), wall(BULK - 12, LINT, TOP), wall(-420, -640, LINT), roof([[BULK - 12, LINT], [-420, LINT]]),
      ledge(-6050, -5790, -560), ledge(...SEAT),
      ...BALC.map(b => ledge(...b)), ...RACKS.flatMap(([x0, x1, ys]) => ys.map(y => ledge(x0 + 14, x1 - 14, y, 14))), ...STEPS.map(b => ledge(...b)),
    ],
    water: { x0: WELL[0], x1: WELL[1], y: WELL[2] },
    checkpoints: [[-8120, 0], [-6780, 0], [-5640, -240], [-4360, -100], [-2680, -106], [-1780, -260]].map(([x, y]) => ({ x, y })),
    hints: [
      { x: -7860, y: -250, title: 'THE AIRLOCK', line: 'step in · that door shuts, the other one opens, hard' },
      { x: -6900, y: -330, title: 'THE CAROUSEL', line: 'the hold goes round · step on, ride up, step off' },
      { x: -5560, y: -480, title: 'THE GALLERY', line: 'when the sun comes round the Earth, the blinds lie flat for it' },
      { x: -3400, y: -390, title: 'THE WORKSHOP', line: 'the arms pass things along · on a tray, you are a thing' },
      { x: -1640, y: -400, title: 'THE SHAFT', line: 'the higher you are, the less you weigh · hold {jump} over the fan' },
    ],
    secrets: [{ id: 'seat', x: -4520, y: -826, r: 70, title: 'THE BEST SEAT', line: 'sixteen sunrises a day · someone has chalked up every one' }],
    top,
    dayAt() { return (this.clk / DAY % 1) * PI * 2; },
    // how strongly the new sun comes through the glass: 0 .. 1
    dawn() { const f = this.dayAt(); return ss(1.86, 2.15, f) * (1 - ss(3.2, 3.75, f)); },
    // the arms' round: each waits at its low place, goes up, waits, and comes back; the next is down when it is up
    armU(a) { const u = ((this.clk / AT + a.i * 0.5) % 1 + 1) % 1; return u < 0.27 ? 0 : u < 0.5 ? ss(0.27, 0.5, u) : u < 0.77 ? 1 : 1 - ss(0.77, 1, u); },
    armUp(a) { const u = ((this.clk / AT + a.i * 0.5) % 1 + 1) % 1; return u >= 0.5 && u < 0.77 ? (u - 0.5) * AT : -1; },
    hang({ add, prey, calm, mover }) {
      for (let i = 0; i < WH.n; i++) { const q = { i, x: 0, y: 0 }; const at = () => { const a = this.clk / WH.P * PI * 2 + i / WH.n * PI * 2 + PI / 2; q.x = WH.x + WH.r * cos(a); q.y = WH.y + WH.r * sin(a); return { x: q.x, y: q.y, a: 0.03 * sin(this.clk * 1.3 + i) }; }; q.pl = mover(WH.half, at, -1, 4); this.pods.push(q); }
      for (const b of this.blinds) b.pl = mover(BW, () => ({ x: b.x, y: b.y, a: b.a }), -1, 4);
      for (const a of this.arms) a.pl = mover(TRAY, () => ({ x: a.x, y: a.y, a: a.tip }), -1, 4);
      // small drones about their business, over the high way
      for (const [x, y] of [[-6990, -560], [-6090, -800], [-5900, -770], [-5500, -760], [-5270, -800], [-5060, -770], [-3700, -640], [-3520, -700], [-2060, -860], [-1940, -920]]) prey(x, y);
      for (const [x, y] of [[-1070, -1080], [-930, -960], [-790, -800], [-650, -610]]) prey(x, y);
      calm('moth', -2440, -300); calm('moth', -2010, -380); calm('fly', -980, -330); calm('moth', -640, -230); calm('moth', -4900, -420);
      // the orchard, in tubs: looked at, not climbed
      for (const [x, h, sd, hu] of [[-1080, 300, 41, 20], [-860, 340, 42, 340], [-600, 280, 43, 45]]) { const y = top(x) - 24, p = add(makeStem(x, y, { height: h, r: 7, seed: sd, flower: hu, branches: [{ at: 0.45, ang: -1.0, len: 100, flower: hu }, { at: 0.62, ang: 1.0, len: 110 }, { at: 0.8, ang: -0.9, len: 70 }] })); p.decor = true; p.static = true; }
    },
    lift(x, y) { const d = abs(x - FAN.x); return d < FAN.w && y < FAN.y0 + 20 && y > FAN.y1 ? 2300 * (1 - (d / FAN.w) ** 2 * 0.5) * min(1, (y - FAN.y1) / 180) : 0; },
    frame(m) {
      const { x, y } = m.pos;
      if (x < -7100) return { zoom: 0.92 };
      if (x < -6000) return { zoom: 0.78, ax: x + 60, ay: y * 0.55 - 170, k: 0.7 };
      if (x < -4560) return { zoom: 0.8 };
      if (x > -1760 && x < -1100) return { zoom: 0.8 };
      return y < -500 ? { zoom: 0.84 } : null;
    },
    update(dt, t, m, fx, grav) {
      this.clk += dt; this.came += dt;
      const alive = m.state !== 'dead', x = m.pos.x, y = m.pos.y, g = m.state === 'ground' && m.surf ? m.surf : null;
      // ---- the airlock
      const K = this.lock, inside = alive && x > DOOR0 + 34 && x < DOOR1 + 6 && y > LINT - 10; K.t += dt;
      if (K.st === 'open') { if (inside) { K.st = 'shut'; K.t = 0; if (fx) { fx.sfx('knock'); fx.sfx('puff'); } } }
      else if (K.st === 'shut') {
        if (!inside && x < DOOR0) { K.st = 'open'; K.t = 0; } else if (K.t > 1.05) {
          K.st = 'blow'; K.t = 0;
          if (inside) { if (m.state === 'swing') m.release(false); m.leaveSurface(); m.leftT = 0.2; m.vel.x = 860; m.vel.y = -760; if (fx) { fx.sfx('release', 700); fx.sfx('whistle'); fx.shake(7); fx.burst(DOOR1, -70, 26, ['#ffffff', '#ffe0b0', '#cfe0ff'], 520); } }
        }
      } else if (inside) { if (K.t > 1.2) { K.st = 'shut'; K.t = 0; } } else if (K.t > 2.2 || x < DOOR0) { K.st = 'open'; K.t = 0; }
      K.a += ((K.st === 'open' ? 1 : 0) - K.a) * min(1, dt * 11); K.b += ((K.st === 'blow' ? 1 : 0) - K.b) * min(1, dt * 16);
      if (alive && y > LINT - 40) {
        const stop = (xw, d) => { if (m.state === 'swing') m.release(false); const P = g && g.ch.poly; if (P && P[g.k + 1]) { g.t = max(0, min(1, (xw - P[g.k][0]) / (P[g.k + 1][0] - P[g.k][0]))); m.gs *= 0; } else { m.pos.x = xw; if (m.vel.x * d > 0) m.vel.x = 0; } };
        if (K.a < 0.5) { if (x > DOOR0 - 26 && x < DOOR0 + 6) stop(DOOR0 - 26, 1); else if (x > DOOR0 && x < DOOR0 + 26) stop(DOOR0 + 26, -1); }
        if (K.b < 0.4) { if (x > DOOR1 - 26 && x <= DOOR1 + 6) stop(DOOR1 - 26, 1); else if (x > DOOR1 && x < DOOR1 + 26) stop(DOOR1 + 26, -1); }
      }
      // ---- the blinds: flat while the new sun is up
      const d0 = this.sun; this.sun = this.dawn(); if (fx && d0 < 0.1 && this.sun >= 0.1 && x > -6100 && x < -4400) fx.sfx('release', 260);
      for (const b of this.blinds) { const w = PI / 2 * (1 - ss(0.1 + b.i * 0.1, 0.5 + b.i * 0.1, this.sun)); b.a += max(-1.6 * dt, min(1.6 * dt, w - b.a)); }
      // ---- the arms; and what is on a tray when it comes up is passed to the next
      for (const a of this.arms) {
        const u = this.armU(a), up = this.armUp(a), ox = a.x; a.x = a.px + (a.qx - a.px) * u; a.y = a.py + (a.qy - a.py) * u - 26 * sin(u * PI);
        a.tip = up > 0.35 && up < 0.8 ? 0.3 * sin((up - 0.35) / 0.45 * PI) * (up < 0.5 ? -0.4 : 1) : 0; a.v = (a.x - ox) / dt;
        if (g && g.ch.plant === a.pl && up > 0.45 && up < 1.1) {
          const n = this.arms[a.i + 1], tx = n ? n.px : HIGHDECK[0] + 70, ty = (n ? n.py : HIGHDECK[2]) - 22, T = 0.5; this.toss = { tx, ty, T }; this.tossed++;
          m.leaveSurface(); m.leftT = 0.12; m.vel.y = (ty - y) / T - 0.5 * 1900 * grav * T; m.vel.x = (tx - x) / T; if (fx) { fx.sfx('jump'); fx.sfx('grab'); fx.burst(x, y + 16, 6, ['#ffc27a', '#ffffff'], 140); }
        }
      }
      if (this.toss) { const q = this.toss; q.T -= dt; if (m.state !== 'air' || q.T <= 0.02) { if (m.state === 'air') { m.vel.x *= 0.2; } this.toss = null; } else m.vel.x = (q.tx - x) / max(0.05, q.T); }
      // ---- the garden's hatch
      const near = alive && abs(x - BULK) < 460 && y > -700, h0 = this.hatch; this.hatch = max(0, min(1, this.hatch + (near ? dt * 2.6 : -dt * 1.4))); if (fx && h0 === 0 && this.hatch > 0) fx.sfx('puff');
      this.cat.look += ((abs(x + 1300) < 260 && y < -800 ? 1 : 0) - this.cat.look) * min(1, dt * 3);
    },
  };
  return L;
}

/* ================================================================ its sky: the whole Earth, and a sun that goes round it.
   Screen space. The sun goes round behind the Earth and in front (out of sight) once a DAY;
   what is lit of the disc follows from where it is. */
const LAND = []; for (let k = 0; k < 13; k++) { const pts = []; for (let i = 0; i < 9; i++) pts.push([cos(i / 9 * PI * 2) * (0.55 + 0.6 * hash(k * 9 + i)), sin(i / 9 * PI * 2) * (0.5 + 0.6 * hash(k * 5 + i + 40))]); LAND.push({ lon: k * 0.483 + 0.3 * hash(k), lat: (hash(k + 20) - 0.5) * 1.9, r: 0.13 + 0.17 * hash(k + 7), pts }); }
export function drawRimSky(R, Wd, Ht, L) {
  const { ctx } = R, d = R.dpr, bx = (BULK - R.cam.x) * R.z + Wd / 2; if (bx <= 0) return false;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, min(Wd, bx), Ht); ctx.clip();
  const Re = Ht * 0.36, cx = Wd * 0.52 - (R.cam.x + 5200) * R.z * 0.045, cy = Ht * 0.47 - (R.cam.y + 420) * R.z * 0.06, f = L.dayAt(), c = cos(f), s = sin(f), tilt = 0.5;
  // (dir: the line the sun goes along, right to left and upward)
  const X = u => cx + cos(tilt) * u, Y = u => cy + sin(tilt) * u, su = c * Re * 2.5, sx = X(su), sy = Y(su) - (s > 0 ? Re * 0.2 * abs(c) : 0);
  // a dust of far stars, thicker in a band
  ctx.fillStyle = 'rgba(200,215,255,0.5)'; for (let i = 0; i < 130; i++) { const u = hash(i + 300), q = 1.1 * d * (0.6 + hash(i)); ctx.fillRect(Wd * u, Ht * (0.78 * u * 0.4 + 0.06 + 0.5 * hash(i + 90) * hash(i + 91)), q, q); }
  const seen = s > -0.05 ? ss(0.94, 1.12, abs(su) / Re) * (1 - ss(1.9, 2.6, abs(su) / Re)) : 0;
  if (seen > 0.01) { ctx.globalCompositeOperation = 'lighter'; const r = Ht * 0.75, g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r); g.addColorStop(0, `rgba(255,252,240,${seen})`); g.addColorStop(0.035, `rgba(255,232,180,${0.75 * seen})`); g.addColorStop(0.14, `rgba(255,190,110,${0.2 * seen})`); g.addColorStop(1, 'rgba(255,170,90,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, Wd, Ht); ctx.globalCompositeOperation = 'source-over'; }
  // the air round it, and it
  const at = ctx.createRadialGradient(cx, cy, Re * 0.96, cx, cy, Re * 1.13); at.addColorStop(0, 'rgba(110,190,255,0.5)'); at.addColorStop(0.35, 'rgba(90,170,255,0.16)'); at.addColorStop(1, 'rgba(80,160,255,0)'); ctx.fillStyle = at; ctx.beginPath(); ctx.arc(cx, cy, Re * 1.13, 0, PI * 2); ctx.fill();
  const E = new Path2D(); E.arc(cx, cy, Re, 0, PI * 2); const eg = ctx.createRadialGradient(cx - Re * 0.2, cy - Re * 0.25, Re * 0.1, cx, cy, Re); eg.addColorStop(0, '#1f6fd0'); eg.addColorStop(0.75, '#0f4a9c'); eg.addColorStop(1, '#3f9cf0'); ctx.fillStyle = eg; ctx.fill(E);
  ctx.save(); ctx.clip(E);
  const turn = L.clk * 0.035, lit = new Path2D(), ld = new Path2D(), cl = new Path2D();
  for (let k = 0; k < LAND.length; k++) {
    const q = LAND[k], lo = q.lon + turn, z = cos(lo) * cos(q.lat); if (z < 0.04) continue; const ex = cx + Re * sin(lo) * cos(q.lat), ey = cy + Re * sin(q.lat), wx = Re * q.r * max(0.12, cos(lo)), wy = Re * q.r * cos(q.lat);
    q.pts.forEach(([a, b], i) => ld[i ? 'lineTo' : 'moveTo'](ex + a * wx, ey + b * wy)); ld.closePath(); for (let i = 0; i < 7; i++) { const a = (hash(k * 7 + i) - 0.5) * 1.5, b = (hash(k * 3 + i + 60) - 0.5) * 1.3; lit.rect(ex + a * wx, ey + b * wy, 1.7 * d, 1.7 * d); }
  }
  ctx.fillStyle = 'rgba(72,170,104,0.62)'; ctx.fill(ld); ctx.strokeStyle = 'rgba(200,240,170,0.35)'; ctx.lineWidth = d; ctx.stroke(ld);
  for (let k = 0; k < 20; k++) { const lo = hash(k + 70) * 6.28 + turn * 1.25, la = (k / 20 - 0.5) * 2.4, z = cos(lo) * cos(la); if (z < 0.05) continue; const w = Re * (0.1 + 0.18 * hash(k + 5)) * max(0.15, cos(lo)); cl.moveTo(cx + Re * sin(lo) * cos(la) + w, cy + Re * sin(la)); cl.ellipse(cx + Re * sin(lo) * cos(la), cy + Re * sin(la), w, Re * 0.018 * (1 + hash(k)), 0.16, 0, PI * 2); }
  ctx.fillStyle = 'rgba(240,248,255,0.42)'; ctx.fill(cl);
  // its night: half the disc, and the terminator's ellipse
  const side = c >= 0 ? -1 : 1, night = (k, a) => { const p = new Path2D(), rx = max(0, min(1, abs(s) + (s > 0 ? k : -k))) * Re, bulge = s > 0 ? -side : side; ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt); p.arc(0, 0, Re * 1.01, -PI / 2, PI / 2, side < 0); p.ellipse(0, 0, rx, Re * 1.01, 0, PI / 2, -PI / 2, bulge > 0); ctx.fillStyle = `rgba(1,4,16,${a})`; ctx.fill(p); ctx.restore(); return p; };
  night(0.08, 0.45); night(0, 0.55); const N = night(-0.09, 0.6);
  { ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt); ctx.clip(N); ctx.rotate(-tilt); ctx.translate(-cx, -cy); ctx.fillStyle = 'rgba(255,196,110,0.9)'; ctx.fill(lit); ctx.restore(); }
  ctx.restore();
  // the limb, bright on the sun's side
  const la = tilt + (c >= 0 ? 0 : PI), wd = 0.55 + 0.7 * (1 - abs(s)); ctx.globalCompositeOperation = 'lighter'; for (const [w, a] of [[8, 0.1], [3.4, 0.3], [1.3, 0.8]]) { ctx.strokeStyle = `rgba(150,215,255,${a})`; ctx.lineWidth = w * d; ctx.beginPath(); ctx.arc(cx, cy, Re, la - wd, la + wd); ctx.stroke(); }
  if (seen > 0.01) { const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, Ht * 0.12); g.addColorStop(0, `rgba(255,255,250,${seen})`); g.addColorStop(0.25, `rgba(255,236,190,${0.5 * seen})`); g.addColorStop(1, 'rgba(255,220,160,0)'); ctx.fillStyle = g; ctx.fillRect(sx - Ht * 0.12, sy - Ht * 0.12, Ht * 0.24, Ht * 0.24); ctx.fillStyle = `rgba(255,240,210,${0.35 * seen})`; ctx.fillRect(sx - Ht * 0.42, sy - d, Ht * 0.84, 2 * d); }
  ctx.globalCompositeOperation = 'source-over'; ctx.restore(); L.sunAt = [sx, sy];
  return bx >= Wd;
}

/* ================================================================ drawing: small tools */
const AMB = ['#ffb765', '#fff0d2'], PALE = ['#c6cfe6', '#ffffff'], DIM = ['#6f7fa8', '#c0ccec'], PINK = ['#ff6ec7', '#ffe2f4'], LEAF = ['#6ee08a', '#ecffe8'], TEAL = ['#4fd0d8', '#dcffff'], RED = ['#ff6a50', '#ffe0d4'], WOODC = ['#c98f5c', '#ffe6c4'];
// lights are one soft picture of each colour, laid down as needed (a gradient each was the cost of the frame)
const halo = {};
const lamp = (ctx, x, y, r, c, a, ry = r) => { let s = halo[c]; if (!s) { s = halo[c] = document.createElement('canvas'); s.width = s.height = 96; const k = s.getContext('2d'), g = k.createRadialGradient(48, 48, 0, 48, 48, 48); g.addColorStop(0, c); g.addColorStop(0.3, c + '66'); g.addColorStop(1, c + '00'); k.fillStyle = g; k.fillRect(0, 0, 96, 96); } ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.drawImage(s, x - r, y - ry, r * 2, ry * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; };
const HOT = '#ffb050', ROSE = '#ff50b8', SEA = '#40d0e0', COLD = '#a0c8ff', GRN = '#60ff90', EMB = '#ff5038';
/* One of the crew: limbs in one path, drawn wide in the suit's light and again a little narrower
   in its dark: an outline all round, whatever they are doing. o: { s, f, suit, hair, pose, ph } */
const SUIT = [['#ff9a4a', '#3a1c0c'], ['#6fb4ff', '#0f2038'], ['#ffd76a', '#37280a'], ['#ff86a8', '#3a1020'], ['#8ee6a0', '#10301a'], ['#d0b4ff', '#241638']];
function crew(ctx, x, y, o, t) {
  const s = o.s || 1, [c, dk] = SUIT[(o.suit || 0) % 6], ph = o.ph || 0, p = new Path2D(), a = new Path2D(), pose = o.pose || 'stand';
  let hy = -46, sx = 1, sy = -78, hx = 4, hh = -95, legs, arms;
  const br = 0.8 * sin(t * 1.7 + ph);
  if (pose === 'walk' || pose === 'run') { const k = pose === 'run' ? 1 : 0.55, w = t * (pose === 'run' ? 9 : 5) + ph; legs = [w, w + PI].map(q => [[6 * k + 13 * k * sin(q), -24 - 5 * k * max(0, cos(q))], [24 * k * sin(q) - (pose === 'run' ? 8 * max(0, cos(q)) : 0), -16 * k * max(0, cos(q))]]); sx = 7 * k; hx = 11 * k + 2; hy += 2 * abs(sin(w)); arms = [w + PI, w].map(q => [[sx - 3 + 13 * k * sin(q), -61], [sx + 10 * k + 15 * k * sin(q), -54 - 8 * k]]); }
  else if (pose === 'sit') { hy = -30; sy = -62; hh = -79; sx = 3; legs = [[[20, -33], [21, 0]], [[17, -30], [25, -1]]]; arms = [[[8, -44], [22, -44 + br]], [[3, -45], [16, -38]]]; }
  else if (pose === 'work') { legs = [[[-5, -24], [-12, 0]], [[8, -24], [9, 0]]]; sx = 7; hx = 13; arms = [[[14, -62], [30, -58 + 3 * sin(t * 7 + ph)]], [[12, -60], [27, -52]]]; }
  else if (pose === 'look') { legs = [[[-5, -24], [-9, 0]], [[6, -24], [9, 0]]]; hx = 5; arms = [[[9, -64], [18, -76 + br]], [[-6, -62], [-2, -48]]]; }   // (a mug, or a hand up to the glass)
  else { legs = [[[-5, -24], [-9, 0]], [[6, -24], [9, 0]]]; arms = [[[8, -62], [9, -46]], [[-6, -62], [-5, -46]]]; }
  p.moveTo(0, hy); p.lineTo(sx, sy + 3 + br); for (const [k, f] of legs) { p.moveTo(0, hy); p.lineTo(k[0], k[1]); p.lineTo(f[0], f[1]); p.lineTo(f[0] + 5, f[1]); } for (const [e, h] of arms) { a.moveTo(sx, sy + 4 + br); a.lineTo(e[0], e[1]); a.lineTo(h[0], h[1]); }
  ctx.save(); ctx.translate(x, y - 5 * s); if (o.rot) ctx.rotate(o.rot); ctx.scale((o.f || 1) * s, s);
  ctx.strokeStyle = c; ctx.lineWidth = 12.6; ctx.stroke(p); ctx.lineWidth = 8.4; ctx.stroke(a); ctx.strokeStyle = dk; ctx.lineWidth = 9.8; ctx.stroke(p); ctx.lineWidth = 5.8; ctx.stroke(a);
  const h = new Path2D(); disc(h, hx, hh + br, 9.5); ctx.fillStyle = ['#e8b48c', '#9a6240', '#f2cba8', '#6e4630'][(o.skin ?? o.suit ?? 0) % 4]; ctx.fill(h);
  const hr = new Path2D(), hb = hh + br; hr.moveTo(hx + 7, hb - 6); hr.quadraticCurveTo(hx + 3, hb - 15, hx - 7, hb - 10); hr.quadraticCurveTo(hx - 15, hb - 1, hx - 8, hb + 8); hr.quadraticCurveTo(hx - 5, hb - 3, hx + 7, hb - 6); if (o.bun) disc(hr, hx - 10, hb - 10, 5); ctx.fillStyle = ['#2a1a14', '#e8dcd0', '#7a3a1c', '#14141c'][(o.hair || 0) % 4]; ctx.fill(hr); ctx.strokeStyle = c; ctx.lineWidth = 1.1; ctx.stroke(h);
  if (o.mug) { const [e] = [arms[0][1]]; ctx.fillStyle = '#ffe6c0'; ctx.fillRect(e[0] - 1, e[1] - 9, 9, 10); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(e[0] + 3, e[1] - 12); ctx.quadraticCurveTo(e[0] + 7 + 3 * sin(t * 2), e[1] - 20, e[0] + 3, e[1] - 28); ctx.stroke(); }
  ctx.restore();
}
function cat(ctx, x, y, a, look, t) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); const b = new Path2D(), tl = new Path2D(); b.moveTo(-28, 2); b.quadraticCurveTo(-30, -20, -4, -19); b.quadraticCurveTo(10, -19, 14, -15); b.lineTo(16, -26); b.lineTo(23, -18); b.lineTo(30, -18); b.lineTo(36, -26); b.lineTo(38, -10); b.quadraticCurveTo(38, 2, 26, 3); b.quadraticCurveTo(10, 13, -10, 12); b.quadraticCurveTo(-26, 12, -28, 2); b.closePath(); tl.moveTo(-26, 4); tl.quadraticCurveTo(-42, 16 + 6 * sin(t * 0.8), -20, 22); tl.quadraticCurveTo(-2, 24, 8, 16);
  ctx.fillStyle = '#c8743a'; ctx.fill(b); ctx.strokeStyle = 'rgba(90,40,16,0.8)'; ctx.lineWidth = 3; ctx.beginPath(); for (const k of [-18, -8, 2]) { ctx.moveTo(k, -18); ctx.quadraticCurveTo(k + 4, -10, k + 1, -4); } ctx.stroke(); glow(ctx, b, '#ffb060', '#fff0d8', 1, 0.8); glow(ctx, tl, '#ffa050', '#ffe8c8', 3, 0.8);
  ctx.strokeStyle = '#2a1208'; ctx.lineWidth = 1.5; if (look > 0.5) { ctx.fillStyle = '#c8ff8a'; ctx.beginPath(); ctx.arc(24, -10, 2.4, 0, PI * 2); ctx.arc(32, -10, 2.4, 0, PI * 2); ctx.fill(); } else { ctx.beginPath(); ctx.arc(24, -11, 2.8, 0.2, PI - 0.2); ctx.moveTo(34.5, -10.4); ctx.arc(32, -11, 2.8, 0.2, PI - 0.2); ctx.stroke(); } ctx.restore();
}

/* ---------------------------------------------------------------- the still things, by place.
   Each: fills in order, then lines by colour; made once. */
const place = (x0, x1) => { const S = { x0, x1, f: [], l: new Map(), fill(c) { const p = new Path2D(); this.f.push([c, p]); return p; }, on(C, w = 1, k = 0.7) { const key = C[0] + w + k; if (!this.l.has(key)) this.l.set(key, { C, w, k, p: new Path2D() }); return this.l.get(key).p; } }; return S; };
// (the engine's glow is four strokes; what is dim, or only furniture, does with one or two)
const line1 = (ctx, p, C, w, k) => { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = C[0]; if (k > 0.5) { ctx.globalAlpha = 0.2 * k; ctx.lineWidth = w * 3.4; ctx.stroke(p); } ctx.globalAlpha = 0.95 * k; ctx.lineWidth = w * 1.25; ctx.stroke(p); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; };
const drawPlace = (ctx, S, v) => { if (!inV(v, S.x0, S.x1)) return; for (const [c, p] of S.f) { ctx.fillStyle = c; ctx.fill(p, 'evenodd'); } for (const { C, w, k, p } of S.l.values()) line1(ctx, p, C, w, k); };
const oct = (x0, y0, x1, y1, c = 26) => [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];
const boxP = (p, x0, y0, x1, y1) => shape(p, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);

function walls() {
  const out = [], P = (x0, x1, col, holes, o = {}) => {
    const S = place(x0, x1), w = S.fill(col), dm = S.on(DIM, 1, 0.34), fr = S.on(PALE, 1.1, 0.5); shape(w, [[x0, TOP - 700], [x1, TOP - 700], [x1, 40], [x0, 40]]);
    for (const h of holes) { shape(w, h); shape(fr, h); }
    // ribs, and the seams of the panels between them
    const rib = S.fill('rgba(255,255,255,0.03)'), seam = S.on(DIM, 0.8, 0.16);
    for (let x = x0 + (o.rib || 220) / 2; x < x1; x += o.rib || 220) { if (holes.some(h => { const a = min(...h.map(q => q[0])), b = max(...h.map(q => q[0])); return x > a - 14 && x < b + 14; })) continue; shape(rib, [[x - 11, TOP - 700], [x + 11, TOP - 700], [x + 11, 40], [x - 11, 40]]); line(dm, x - 11, TOP - 700, x - 11, 30); line(dm, x + 11, TOP - 700, x + 11, 30); }
    for (let y = -170; y > TOP; y -= 210) { let x = x0; const cut = holes.filter(h => { const ys = h.map(q => q[1]); return y > min(...ys) - 6 && y < max(...ys) + 6; }).map(h => [min(...h.map(q => q[0])), max(...h.map(q => q[0]))]).sort((a, b) => a[0] - b[0]); for (const [a, b] of [...cut, [x1, x1]]) { if (a > x) line(seam, x, y, a, y); x = b; } }
    out.push(S); return S;
  };
  // the dock: glass from the floor to the roof, in a frame of trusses
  { const h = []; for (let x = RIM0 - 700, i = 0; x < DOOR0 - 60; x += 240, i++) h.push(oct(x + 14, -760, min(x + 226, DOOR0 - 40), -50, 34)); P(RIM0 - 800, DOOR0, '#10131f', h, { rib: 240 }); }
  P(DOOR0, DOOR1, '#1a1512', [], { rib: 165 });
  P(DOOR1, -6060, '#12131c', [oct(-7170, -800, -6900, -330, 50), oct(-6100, -1180, -6078, -1170, 4)], { rib: 190 });
  P(-6060, -4600, '#0e101b', [...[-5960, -5690, -5420, -5150, -4880].map((x, i) => oct(x, -1080, x + 256, i ? -300 : -620, 44))], { rib: 270 });
  P(-4600, -3420, '#1b1418', [oct(-3790, -900, -3530, -640, 70)], { rib: 236 });
  P(-3420, -2760, '#15161a', [oct(-3160, -1130, -2920, -860, 60)], { rib: 165 });
  P(-2760, -1740, '#170f1e', [], { rib: 510 });
  P(-1740, -1200, '#11131d', [oct(-1330, -1080, -1230, -760, 30), oct(-1340, -560, -1230, -330, 30)], { rib: 700 });
  P(-1200, BULK, '#121520', [oct(-1140, -900, -900, -330, 70), oct(-850, -760, -610, -240, 70)], { rib: 246 });
  return out;
}
function scene() {
  const back = [], S = {};
  // ---- 1: the shuttle; its gantry
  { const s = place(RIM0 - 600, DOOR0), b = s.fill('#1c2436'), b2 = s.fill('#2a3550'), o = s.fill('#7a3416'), gl = s.fill('#ffcf7a'), e = s.on(PALE, 1.3, 0.85), d = s.on(DIM, 1, 0.5), am = s.on(AMB, 1.1, 0.8);
    const hull = [[-8830, -170], [-8760, -236], [-8600, -292], [-8120, -300], [-7900, -286], [-7850, -240], [-7850, -96], [-7900, -62], [-8560, -56], [-8760, -96]]; shape(b, hull); shape(e, hull); const bel = [[-8820, -160], [-7850, -150], [-7850, -96], [-7900, -62], [-8560, -56], [-8760, -96]]; shape(b2, bel); line(d, -8820, -160, -7850, -150);
    const fin = [[-8110, -298], [-7980, -470], [-7900, -478], [-7900, -286]]; shape(o, fin); shape(e, fin); const wing = [[-8420, -110], [-8000, -112], [-7880, -20], [-8080, -20]]; shape(b, wing); shape(e, wing);
    shape(gl, [[-8716, -238], [-8640, -266], [-8630, -216], [-8720, -206]]); shape(am, [[-8716, -238], [-8640, -266], [-8630, -216], [-8720, -206]]); for (let i = 0; i < 6; i++) disc(gl, -8500 + i * 62, -226, 11); for (let i = 0; i < 6; i++) disc(am, -8500 + i * 62, -226, 11);
    for (const x of [-8580, -8180, -7960]) line(d, x, -290, x, -60); for (let k = 0; k < 9; k++) line(d, -8540 + k * 26, -130, -8528 + k * 26, -76);
    // the berth: clamps down on it from the gantry, the way out of it
    const g = s.fill('#141a28'); boxP(g, -8700, -640, -7680, -612); boxP(e, -8700, -640, -7680, -612); for (let x = -8700; x < -7700; x += 68) { line(d, x, -612, x + 34, -640); line(d, x + 34, -640, x + 68, -612); } for (const x of [-8450, -8060]) { boxP(g, x - 13, -612, x + 13, -330); boxP(d, x - 13, -612, x + 13, -330); shape(g, [[x - 44, -330], [x + 44, -330], [x + 34, -300], [x - 34, -300]]); shape(am, [[x - 44, -330], [x + 44, -330], [x + 34, -300], [x - 34, -300]]); }
    boxP(g, -7862, -196, -7760, 0); boxP(e, -7862, -196, -7760, -40); const st = s.fill('#ffb75a55'); boxP(st, -7848, -182, -7774, 0); for (let i = 0; i < 4; i++) line(d, -7862 + i * 34, -196, -7862 + i * 34, -40);
    // luggage, a trolley of it
    const lg = s.fill('#3a2418'), lb = s.fill('#1c3450'); boxP(lg, -7716, -46, -7672, -8); boxP(lb, -7708, -76, -7678, -46); boxP(lg, -7668, -34, -7640, -8); const w2 = s.on(WOODC, 1, 0.8); boxP(w2, -7716, -46, -7672, -8); boxP(w2, -7708, -76, -7678, -46); boxP(w2, -7668, -34, -7640, -8); line(d, -7724, -6, -7630, -6); disc(d, -7710, -3, 4); disc(d, -7646, -3, 4); back.push(s); }
  // ---- the airlock's frame
  { const s = place(DOOR0 - 60, DOOR1 + 80), g = s.fill('#241c18'), e = s.on(PALE, 1.3, 0.8), am = s.on(AMB, 1.2, 0.85), d = s.on(DIM, 1, 0.45); for (const x of [DOOR0, DOOR1]) { shape(g, [[x - 26, LINT - 90], [x + 26, LINT - 90], [x + 26, LINT], [x - 26, LINT]]); shape(e, [[x - 26, LINT - 90], [x + 26, LINT - 90], [x + 26, LINT], [x - 26, LINT]]); }
    const r = s.fill('#120d0b'); boxP(r, DOOR0 + 26, LINT, DOOR1 - 26, 0); for (let k = 0; k < 4; k++) line(d, DOOR0 + 60 + k * 70, LINT, DOOR0 + 60 + k * 70, 0); for (const y of [-60, -178]) line(d, DOOR0 + 26, y, DOOR1 - 26, y);
    for (let x = DOOR0 + 30; x < DOOR1 - 40; x += 28) line(am, x, -4, x + 14, -4); for (const yy of [-420, -700, -980]) { boxP(d, DOOR0 + 60, yy, DOOR1 - 60, yy + 130); disc(am, -7395, yy + 65, 26); } back.push(s); }
  // ---- 2: the hold: stacked boxes, nets, the wheel's stand
  { const s = place(DOOR1, -6050), g = s.fill('#1c1a22'), g2 = s.fill('#27202a'), w = s.on(WOODC, 1, 0.55), d = s.on(DIM, 1, 0.4), e = s.on(PALE, 1.2, 0.6);
    for (const [x, y, a, b] of [[-7210, 0, 92, 78], [-7110, 0, 44, 50], [-7206, -78, 62, 54], [-6170, 0, 80, 70], [-6250, 0, 66, 46], [-6160, -70, 54, 44]]) { boxP((x + y) % 3 ? g : g2, x, y - b, x + a, y); boxP(w, x, y - b, x + a, y); line(w, x, y - b, x + a, y); if (a > 60) line(w, x + a, y - b, x, y); }
    shape(g, [[WH.x - 16, WH.y], [WH.x + 16, WH.y], [WH.x + 120, 0], [WH.x + 84, 0], [WH.x, WH.y + 90], [WH.x - 84, 0], [WH.x - 120, 0]]); shape(e, [[WH.x - 16, WH.y], [WH.x + 16, WH.y], [WH.x + 120, 0], [WH.x + 84, 0], [WH.x, WH.y + 90], [WH.x - 84, 0], [WH.x - 120, 0]]); line(d, WH.x - 62, -190, WH.x + 62, -190);
    boxP(d, -7170, -330, -6900, -324); back.push(s); }
  // ---- 3: the gallery: benches, the rail, a telescope up on its deck, palms in tubs
  { const s = place(-6060, -4440), g = s.fill('#241a18'), w = s.on(WOODC, 1.1, 0.75), e = s.on(PALE, 1.1, 0.7), am = s.on(AMB, 1, 0.8), d = s.on(DIM, 1, 0.45), gr = s.on(LEAF, 1.1, 0.75);
    line(e, -5700, -296, -4640, -296); for (let x = -5690; x < -4640; x += 60) line(d, x, -296, x, -240); for (const x of [-5460, -5000]) { boxP(g, x - 62, -276, x + 62, -266); boxP(w, x - 62, -276, x + 62, -266); line(w, x - 50, -266, x - 54, -242); line(w, x + 50, -266, x + 54, -242); }
    for (const x of [-5290, -4720]) { shape(g, [[x - 20, -274], [x + 20, -274], [x + 14, -240], [x - 14, -240]]); shape(w, [[x - 20, -274], [x + 20, -274], [x + 14, -240], [x - 14, -240]]); for (let k = 0; k < 7; k++) { const a = -PI / 2 + (k - 3) * 0.42; gr.moveTo(x, -274); gr.quadraticCurveTo(x + cos(a) * 34, -274 + sin(a) * 56, x + cos(a) * 74, -274 + sin(a) * 58 + 12); } }
    // the telescope, on its three legs, on the deck the carousel gives onto
    line(w, -5900, -606, -5924, -562); line(w, -5900, -606, -5876, -562); line(w, -5900, -606, -5900, -562); shape(g, [[-5940, -598], [-5936, -616], [-5852, -662], [-5842, -642]]); shape(am, [[-5940, -598], [-5936, -616], [-5852, -662], [-5842, -642]]); line(e, -6046, -602, -6046, -560);
    // the seat: a cushion, a lamp, and the tally
    boxP(g, -4594, -802, -4530, -790); boxP(am, -4594, -802, -4530, -790); shape(g, [[-4594, -802], [-4584, -846], [-4574, -846], [-4570, -802]]); shape(am, [[-4594, -802], [-4584, -846], [-4574, -846], [-4570, -802]]); const ch = s.on(PALE, 0.9, 0.8); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const x = -4554 + c * 28, y = -946 + r * 27; for (let i = 0; i < 4; i++) line(ch, x + i * 5, y, x + i * 5 + 1, y + 16); if (r * 4 + c < 15) line(ch, x - 3, y + 14, x + 19, y + 2); }
    back.push(s); }
  // ---- 4: the quarters: cabins, four high, each somebody's
  { const s = place(-4600, -3420), dk = s.fill('#0c0a10'), room = s.fill('#4a2a14'), room2 = s.fill('#33203a'), room3 = s.fill('#173038'), cu = s.fill('#7a2c34'), cu2 = s.fill('#2c4a7a'), g = s.fill('#241a18'), e = s.on(AMB, 1.1, 0.7), d = s.on(DIM, 1, 0.4), w = s.on(WOODC, 1, 0.7), ln = s.on(LEAF, 1, 0.8), pk = s.on(PINK, 1, 0.7);
    S.cabins = []; for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) {
      const x = -4560 + c * 164, y = -118 - r * 168, k = hash(r * 5 + c + 3), q = oct(x, y - 128, x + 146, y, 24); if (c === 0 && r !== 1 && r !== 2) continue; const lit = (r + c * 2) % 4 !== 3; shape(lit ? [room, room2, room, room3][(r * 3 + c) % 4] : dk, q); shape(lit ? e : d, q); S.cabins.push({ x, y, lit, k });
      if (!lit) { continue; }
      if (k < 0.3) { const C = k < 0.15 ? cu : cu2; shape(C, [[x + 8, y - 122], [x + 58, y - 122], [x + 50, y - 60], [x + 34, y - 6], [x + 8, y - 6]]); shape(w, [[x + 8, y - 122], [x + 58, y - 122], [x + 50, y - 60], [x + 34, y - 6], [x + 8, y - 6]]); }
      if (k > 0.35 && k < 0.7) { boxP(w, x + 84, y - 104, x + 124, y - 62); if (k > 0.5) { line(pk, x + 104, y - 72, x + 104, y - 88); for (let i = 0; i < 5; i++) line(pk, x + 104, y - 88, x + 104 + 9 * cos(-PI / 2 + (i - 2) * 0.6), y - 88 + 9 * sin(-PI / 2 + (i - 2) * 0.6)); } else { line(d, x + 90, y - 70, x + 104, y - 92); line(d, x + 104, y - 92, x + 118, y - 70); } }   // (a print on the wall: a hill; a flower)
      if (k > 0.62) { boxP(w, x + 14, y - 58, x + 62, y - 54); for (let i = 0; i < 6; i++) boxP(w, x + 17 + i * 7, y - 58 - 12 - 7 * hash(i + c), x + 22 + i * 7, y - 58); shape(g, [[x + 20, y - 124], [x + 40, y - 124], [x + 36, y - 108], [x + 24, y - 108]]); for (let i = 0; i < 4; i++) { ln.moveTo(x + 24 + i * 4, y - 110); ln.quadraticCurveTo(x + 14 + i * 12, y - 100, x + 16 + i * 10, y - 80 + 9 * hash(i)); } }
    }
    // washing, a table, the track's stand
    boxP(g, -4330, -330, -4230, -323); boxP(w, -4330, -333, -4230, -326); line(w, -4320, -326, -4324, -302); line(w, -4240, -326, -4236, -302); for (const x of [-4316, -4270, -4250]) boxP(w, x, -343, x + 8, -333);
    for (const [x0, x1, y] of BALC) { line(d, x0 + 4, y - 38, x1 - 4, y - 38); for (let x = x0 + 8; x < x1; x += 42) line(d, x, y - 38, x, y); }
    shape(g, [[-3760, -100], [-3700, -124], [-3620, -124], [-3560, -100]]); shape(e, [[-3760, -100], [-3700, -124], [-3620, -124], [-3560, -100]]); back.push(s); }
  // ---- 5: the workshop: benches, tools on the wall, and something half made
  { const s = place(-3420, -2760), g = s.fill('#1f1d20'), gg = s.fill('#26343a'), w = s.on(WOODC, 1.1, 0.75), d = s.on(DIM, 1, 0.5), e = s.on(PALE, 1.1, 0.7), am = s.on(AMB, 1, 0.8), tl = s.on(TEAL, 1, 0.75);
    boxP(g, -3400, -640, -2800, -400); boxP(d, -3400, -640, -2800, -400); for (let i = 0; i < 17; i++) { const x = -3380 + i * 34, y = -618 + 70 * (i % 3), k = hash(i); if (k < 0.25) { line(e, x, y, x, y + 44); disc(e, x, y - 5, 6); } else if (k < 0.5) { line(w, x, y + 12, x, y + 48); boxP(e, x - 10, y, x + 10, y + 12); } else if (k < 0.75) { shape(e, [[x - 3, y], [x + 3, y], [x + 5, y + 30], [x - 5, y + 30]]); line(w, x, y + 30, x, y + 50); } else { disc(am, x, y + 16, 13); disc(am, x, y + 16, 5); } }
    boxP(g, -3140, -160, -2890, -150); boxP(w, -3140, -160, -2890, -150); for (const x of [-3130, -2902]) boxP(w, x, -150, x + 8, -100); boxP(g, -3090, -148, -3010, -104); boxP(d, -3090, -148, -3010, -104); line(d, -3090, -126, -3010, -126);
    // (a machine on the bench, its folded arms and its three-cornered head: whoever is making it had something in mind)
    shape(gg, [[-2950, -160], [-2940, -196], [-2926, -198], [-2918, -160]]); shape(tl, [[-2950, -160], [-2940, -196], [-2926, -198], [-2918, -160]]); shape(tl, [[-2946, -216], [-2916, -218], [-2928, -199]]); line(tl, -2924, -186, -2904, -178); line(tl, -2904, -178, -2908, -198); disc(am, -2941, -213, 3); disc(am, -2921, -215, 3); back.push(s); }
  // ---- 6: the farm: racks, their trays, lamps under every shelf
  { const s = place(-2760, -1740), g = s.fill('#1a1424'), soil = s.fill('#2a1a1c'), tank = s.fill('#0c3a48'), pl = s.fill('#ff8ad455'), e = s.on(PALE, 1.1, 0.6), d = s.on(DIM, 1, 0.45), pk = s.on(PINK, 1.6, 0.95), tl = s.on(TEAL, 1.2, 0.8), gr = s.on(LEAF, 1.2, 0.85);
    S.shelves = [];
    for (const [x0, x1, ys] of RACKS) {
      const f = top((x0 + x1) / 2); for (const x of [x0, x1 - 12]) { boxP(g, x, -1230, x + 12, f); boxP(e, x, -1230, x + 12, f); }
      ys.forEach((y, r) => { boxP(soil, x0 + 12, y, x1 - 12, y + 14); boxP(d, x0 + 12, y, x1 - 12, y + 14); boxP(pl, x0 + 26, y + 16, x1 - 26, y + 21); line(pk, x0 + 28, y + 19, x1 - 28, y + 19); S.shelves.push({ x0: x0 + 20, x1: x1 - 20, y, kind: (r + (x0 < -2400 ? 0 : 1)) % 3, r }); });
      const ty = f - 128; boxP(tank, x0 + 20, ty, x1 - 20, f - 10); boxP(tl, x0 + 20, ty, x1 - 20, f - 10); line(tl, (x0 + x1) / 2, ty, (x0 + x1) / 2, f - 10); S.tanks = [...(S.tanks || []), { x0: x0 + 20, x1: x1 - 20, y0: ty, y1: f - 10 }]; for (let i = 0; i < 9; i++) { const x = x0 + 34 + i * 40; gr.moveTo(x, f - 12); gr.quadraticCurveTo(x + 8, f - 40, x - 4, f - 56 - 20 * hash(i)); }
    } back.push(s); }
  // ---- 7: the shaft: the duct, its hoops, its ladder; and the orchard's tubs
  { const s = place(-1740, BULK), g = s.fill('#171b28'), hz = s.fill('#ffb76533'), e = s.on(PALE, 1.2, 0.55), d = s.on(DIM, 1, 0.45), am = s.on(AMB, 1.1, 0.8), w = s.on(WOODC, 1.1, 0.7), x0 = FAN.x - 104, x1 = FAN.x + 104;
    for (const x of [x0, x1]) { line(e, x, -1240, x, -262); } for (let y = -360; y > -1250; y -= 110) { d.moveTo(x0, y); d.quadraticCurveTo(FAN.x, y + 26, x1, y); } boxP(g, x0 - 20, -300, x1 + 20, -260); boxP(e, x0 - 20, -300, x1 + 20, -260); for (let x = x0 - 14; x < x1 + 10; x += 24) shape(hz, [[x, -266], [x + 12, -266], [x + 20, -276], [x + 8, -276]]);
    for (const [a, b, y] of STEPS) { line(d, a, y + 14, a, y + 60); line(d, b, y + 14, b, y + 60); line(d, a, y + 60, b, y + 14); boxP(am, a + 8, y - 5, a + 34, y - 1); }
    for (const x of [-1080, -860, -600]) { const y = top(x); shape(g, [[x - 38, y - 28], [x + 38, y - 28], [x + 28, y + 6], [x - 28, y + 6]]); shape(w, [[x - 38, y - 28], [x + 38, y - 28], [x + 28, y + 6], [x - 28, y + 6]]); line(w, x - 34, y - 14, x + 34, y - 14); }
    back.push(s); }
  return { walls: walls(), back, ...S };
}

const wheat = (p, q, x, y, h, sw) => { p.moveTo(x, y); p.quadraticCurveTo(x + sw * 0.3, y - h * 0.6, x + sw, y - h); for (let k = 0; k < 4; k++) { const yy = y - h + 3 + k * 5, xx = x + sw * (1 - k * 0.1); q.moveTo(xx, yy); q.lineTo(xx - 4, yy - 6); q.moveTo(xx, yy); q.lineTo(xx + 4, yy - 6); } };

export function drawRimBack(R, v, L, weigh) {
  if (v.x0 > BULK) return;
  const { ctx } = R, t = R.t, S = L.scene || (L.scene = scene()), sun = L.sun, see = (a, b) => inV(v, a, b);
  ctx.lineJoin = 'round';
  // the light of the new sun is behind the glass: the walls are drawn dark against it
  for (const w of S.walls) drawPlace(ctx, w, v);
  if (sun > 0.02 && see(-6100, -4000)) {   // and rakes through it, turning as it climbs
    const k = (L.dayAt() - 1.9) / 1.8, sl = 620 - 380 * k; ctx.globalCompositeOperation = 'lighter';
    for (const x of [-5960, -5690, -5420, -5150, -4880]) { const g = ctx.createLinearGradient(0, -1080, 0, -240); g.addColorStop(0, `rgba(255,214,150,${0.24 * sun})`); g.addColorStop(1, `rgba(255,170,90,${0.05 * sun})`); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x + 14, -1070); ctx.lineTo(x + 240, -1070); ctx.lineTo(x + 240 + sl, -240); ctx.lineTo(x + 14 + sl, -240); ctx.fill(); } ctx.globalCompositeOperation = 'source-over';
  }
  for (const b of S.back) drawPlace(ctx, b, v);
  const warm = new Path2D(), dim = new Path2D(), pale = new Path2D(), leaf = new Path2D(), gold = new Path2D(), pink = new Path2D(), red = new Path2D(), sea = new Path2D();
  // ---- strings of lamps, all the way round: somebody has put them up
  for (const [x0, x1, y, n] of [[-8250, -7600, -560, 9], [-7190, -6880, -270, 5], [-5760, -4660, -452, 14], [-4560, -3900, -290, 9], [-3400, -2790, -372, 8], [-1190, -470, -420, 9]]) if (see(x0, x1)) { dim.moveTo(x0, y - 20); for (let i = 1; i <= n; i++) dim.quadraticCurveTo(x0 + (x1 - x0) * (i - 0.5) / n, y + 16, x0 + (x1 - x0) * i / n, y - 20); for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / n, f = 0.8 + 0.2 * sin(t * 1.3 + i * 2); lamp(ctx, x, y + 6, 46, HOT, 0.4 * f); ctx.fillStyle = ['#ffe0a0', '#ffc890', '#fff0c8'][i % 3]; ctx.beginPath(); ctx.arc(x, y + 5, 4, 0, PI * 2); ctx.fill(); } }
  // ---- 1
  if (see(RIM0 - 600, DOOR0)) {
    for (let i = 0; i < 6; i++) lamp(ctx, -8500 + i * 62, -226, 46, HOT, 0.35); lamp(ctx, -8670, -236, 90, HOT, 0.45); lamp(ctx, -7810, -90, 150, HOT, 0.42);
    for (const [x, ph] of [[-7900, 0], [-8300, 2.1], [-8560, 4]]) for (let i = 0; i < 5; i++) { const u = ((t + ph) * 0.33 + i / 5) % 1; ctx.fillStyle = `rgba(225,235,255,${0.1 * (1 - u)})`; ctx.beginPath(); ctx.arc(x + 60 * u * (i % 2 ? 1 : -0.4), -50 - 20 * u + 36 * u * u, 8 + 30 * u, 0, PI * 2); ctx.fill(); }   // still venting
    ctx.fillStyle = 'rgba(230,238,255,0.75)'; ctx.font = '700 22px ui-monospace, Menlo, monospace'; ctx.fillText('SWALLOW', -8390, -176); crew(ctx, -7730, 0, { suit: 0, hair: 1, pose: 'work', f: 1 }, t);
    { const u = (t * 0.05) % 2, x = -8230 + 330 * (u < 1 ? u : 2 - u); boxP(dim, x - 24, -26, x + 24, -8); disc(dim, x - 14, -5, 5); disc(dim, x + 14, -5, 5); boxP(warm, x - 17, -58, x + 17, -28); line(pale, x + (u < 1 ? 24 : -24), -22, x + (u < 1 ? 30 : -30), -30); lamp(ctx, x + (u < 1 ? 30 : -30), -32, 24, GRN, 0.6); }
    // the flower you came by, in somebody's crate; it shuts
    const o = 1 - ss(1.2, 3.2, L.came), fx = -8210; boxP(warm, fx - 20, -24, fx + 20, 0); line(leaf, fx, -24, fx + 3, -74); for (let k = 0; k < 5; k++) { const a = -PI / 2 + (k - 2) * (0.12 + 0.5 * o), r = 24; pink.moveTo(fx + 3, -74); pink.quadraticCurveTo(fx + 3 + cos(a - 0.3) * r * 0.7, -74 + sin(a - 0.3) * r * 0.7, fx + 3 + cos(a) * r, -74 + sin(a) * r); pink.quadraticCurveTo(fx + 3 + cos(a + 0.3) * r * 0.7, -74 + sin(a + 0.3) * r * 0.7, fx + 3, -74); } lamp(ctx, fx + 3, -84, 70, ROSE, 0.12 + 0.4 * o);
  }
  // ---- the airlock: its lamp, its light
  if (see(DOOR0 - 80, DOOR1 + 80)) { const K = L.lock, c = K.st === 'shut' ? EMB : K.st === 'blow' ? GRN : HOT; lamp(ctx, -7395, -190, 210, c, K.st === 'shut' ? 0.36 + 0.16 * sin(t * 16) : 0.42); for (const x of [DOOR0 - 40, DOOR1 + 40]) lamp(ctx, x, LINT - 44, 60, c, 0.7); if (K.st === 'shut') { ctx.fillStyle = 'rgba(230,240,255,0.10)'; for (let i = 0; i < 8; i++) { const u = (t * 1.3 + i / 8) % 1; ctx.beginPath(); ctx.arc(DOOR0 + 60 + i * 30, LINT + 20 + 190 * u, 14 + 26 * u, 0, PI * 2); ctx.fill(); } } }
  // ---- 2: the wheel, behind what hangs from it
  if (see(WH.x - 460, WH.x + 460)) {
    const a0 = L.clk / WH.P * PI * 2 + PI / 2, q = new Path2D(); for (const r of [WH.r, WH.r - 22, 60]) disc(q, WH.x, WH.y, r); for (let i = 0; i < 14; i++) { const a = a0 + i / 14 * PI * 2, b = a0 + (i + 1) / 14 * PI * 2, r1 = WH.r - 22; line(q, WH.x + cos(a) * 60, WH.y + sin(a) * 60, WH.x + cos(a) * r1, WH.y + sin(a) * r1); line(dim, WH.x + cos(a) * r1, WH.y + sin(a) * r1, WH.x + cos(b) * WH.r, WH.y + sin(b) * WH.r); } glow(ctx, q, PALE[0], PALE[1], 1.3, 0.7);
    for (let i = 0; i < 14; i++) { const a = a0 + (i + 0.5) / 14 * PI * 2; lamp(ctx, WH.x + cos(a) * (WH.r - 11), WH.y + sin(a) * (WH.r - 11), 26, HOT, 0.6); } lamp(ctx, WH.x, WH.y, 110, HOT, 0.55); crew(ctx, -6300, 0, { suit: 2, hair: 3, pose: 'look', f: -1, bun: 1, mug: 1 }, t);
  }
  // ---- 3: who is looking
  if (see(-6060, -4400)) {
    crew(ctx, -5560, -240, { suit: 1, hair: 0, pose: 'look', f: 1, mug: 1 }, t); crew(ctx, -5010, -240 + 8, { suit: 5, hair: 1, pose: 'sit', f: 1 }, t); for (const [x, sd] of [[-5180, 3], [-5140, 4]]) crew(ctx, x, -240 - 7 * max(0, sin(t * 3 + sd)) * L.sun, { s: 0.66, suit: sd, hair: sd, skin: 1, pose: 'look', f: 1, bun: sd === 3 }, t); crew(ctx, -5945, -560, { suit: 4, hair: 2, pose: 'work', f: 1, s: 0.95 }, t);
    lamp(ctx, -4510, -880, 170, HOT, 0.4 + 0.08 * sin(t * 2)); ctx.fillStyle = '#ffe2a8'; ctx.beginPath(); ctx.arc(-4468, -962, 6, 0, PI * 2); ctx.fill(); line(dim, -4468, -962, -4468, -1010);
  }
  // ---- 4: at home
  if (see(-4600, -3380)) {
    for (const c of S.cabins) if (c.lit && see(c.x, c.x + 150)) lamp(ctx, c.x + 73, c.y - 80, 120, HOT, 0.22 + 0.03 * sin(t * 1.1 + c.k * 9));
    // asleep: a bag slung in a corner, a mask over the eyes, and what comes of it
    { const x = -4490, y = -196, sw = 3 * sin(t * 0.7), b = new Path2D(); line(dim, x - 62, y - 66, x - 46 + sw, y); line(dim, x + 66, y - 66, x + 50 + sw, y - 14); b.moveTo(x - 50 + sw, y + 2); b.quadraticCurveTo(x + sw, y + 34 + 2 * sin(t * 1.4), x + 44 + sw, y); b.quadraticCurveTo(x + 40 + sw, y - 18, x + 20 + sw, y - 14); b.quadraticCurveTo(x - 10 + sw, y - 6, x - 46 + sw, y - 12); b.closePath(); ctx.fillStyle = '#20406a'; ctx.fill(b); const hd = new Path2D(); disc(hd, x + 44 + sw, y - 14, 10); ctx.fillStyle = '#d8a078'; ctx.fill(hd); ctx.fillStyle = '#101828'; ctx.fillRect(x + 37 + sw, y - 20, 16, 5); glow(ctx, b, '#7ab8ff', '#fff', 1.1, 0.85); for (let i = 0; i < 4; i++) line(dim, x - 30 + i * 18 + sw, y + 6 + 5 * sin(i), x - 26 + i * 18 + sw, y - 8); lamp(ctx, x + 10, y - 40, 110, HOT, 0.2); ctx.fillStyle = 'rgba(200,220,255,0.8)'; for (let i = 0; i < 3; i++) { const u = (t * 0.25 + i / 3) % 1; ctx.globalAlpha = sin(u * PI); ctx.font = `700 ${9 + 9 * u}px ui-monospace, Menlo, monospace`; ctx.fillText('z', x + 58 + 20 * u + 5 * sin(t + i), y - 26 - 56 * u); } ctx.globalAlpha = 1; }
    crew(ctx, -4338, -300, { suit: 3, hair: 2, pose: 'sit', f: 1, bun: 1 }, t); crew(ctx, -4222, -300, { suit: 0, hair: 3, pose: 'sit', f: -1 }, t + 1); crew(ctx, -4000 + 60 * sin(t * 0.2), -470, { suit: 4, hair: 0, pose: 'walk', f: sign(cos(t * 0.2)) }, t);
    // washing, along the second balcony
    { dim.moveTo(-4060, -262); dim.quadraticCurveTo(-3960, -238, -3860, -262); for (let i = 0; i < 5; i++) { const x = -4040 + i * 38, y = -256 + 10 * sin((i + 0.5) / 5 * PI), sw = 3 * sin(t * 1.1 + i), p = new Path2D(); if (i % 2) shape(p, [[x, y], [x + 26, y], [x + 25 + sw, y + 34], [x + 15 + sw, y + 34], [x + 13, y + 12], [x + 10 + sw, y + 34], [x + sw, y + 34]]); else shape(p, [[x - 5, y + 4], [x + 5, y], [x + 21, y], [x + 31, y + 4], [x + 27, y + 14], [x + 22, y + 11], [x + 22 + sw, y + 32], [x + 4 + sw, y + 32], [x + 4, y + 11], [x - 1, y + 14]]); ctx.fillStyle = ['#5a2a1a', '#1c3a5a', '#4a3a14', '#1c4030', '#4a1c34'][i]; ctx.fill(p); glow(ctx, p, SUIT[(i * 2 + 1) % 6][0], '#fff', 0.8, 0.5); } }
    // the running track, going round under him
    { const cx = -3660, cy = -326, r = 200, q = new Path2D(), a0 = -t * 1.35; disc(q, cx, cy, r); disc(q, cx, cy, r + 16); for (let i = 0; i < 28; i++) { const a = a0 + i / 28 * PI * 2; line(dim, cx + cos(a) * r, cy + sin(a) * r, cx + cos(a) * (r + 16), cy + sin(a) * (r + 16)); } glow(ctx, q, AMB[0], AMB[1], 1.3, 0.75); for (let i = 0; i < 7; i++) { const a = a0 + i / 7 * PI * 2; lamp(ctx, cx + cos(a) * (r + 8), cy + sin(a) * (r + 8), 30, HOT, 0.6); } crew(ctx, cx, cy + r, { suit: 1, hair: 1, skin: 3, pose: 'run', f: 1 }, t); }
  }
  // ---- 5: sparks off the bench
  if (see(-3420, -2760)) { crew(ctx, -2990, -100, { suit: 2, hair: 2, pose: 'work', f: 1 }, t); lamp(ctx, -3120, -470, 330, HOT, 0.16); const on = sin(t * 1.3) > -0.2; if (on) { lamp(ctx, -2934, -176, 90, COLD, 0.6 + 0.35 * sin(t * 40)); ctx.fillStyle = '#ffe9b0'; for (let i = 0; i < 12; i++) { const u = (t * 2.2 + hash(i)) % 1; ctx.fillRect(-2934 + (hash(i + 5) - 0.6) * 130 * u, -176 - 40 * u * hash(i + 9) + 120 * u * u, 2.2, 2.2); } } }
  // ---- 6: what grows; what swims
  if (see(-2760, -1740)) {
    for (const s of S.shelves) { if (!see(s.x0, s.x1) || s.y < v.y0 - 60 || s.y > v.y1 + 60) continue; const w = s.x1 - s.x0; lamp(ctx, (s.x0 + s.x1) / 2, s.y + 60, w * 0.56, ROSE, 0.33, 105);
      if (s.kind === 0) for (let x = s.x0 + 4, i = 0; x < s.x1; x += 9, i++) wheat(gold, gold, x, s.y, 40 + 12 * hash(i + s.r), 5 + 5 * sin(t * 1.1 + x * 0.02));
      else if (s.kind === 1) for (let x = s.x0 + 16, i = 0; x < s.x1; x += 34, i++) { leaf.moveTo(x, s.y); leaf.quadraticCurveTo(x + 8 * sin(i), s.y - 34, x + 4, s.y - 62); for (let k = 0; k < 3; k++) { const y = s.y - 18 - k * 17, d = (i + k) % 2 ? 1 : -1; leaf.moveTo(x + 2, y); leaf.quadraticCurveTo(x + d * 12, y - 12, x + d * 18, y - 2); } for (let k = 0; k < 2; k++) disc(red, x + (k ? 11 : -9), s.y - 22 - k * 20 + sin(t + i), 5); }
      else for (let x = s.x0 + 16, i = 0; x < s.x1; x += 30, i++) for (let k = 0; k < 5; k++) { const a = -PI / 2 + (k - 2) * 0.5; leaf.moveTo(x, s.y); leaf.quadraticCurveTo(x + cos(a) * 10, s.y + sin(a) * 26, x + cos(a) * 19, s.y + sin(a) * 25); } }
    for (const q of S.tanks) if (see(q.x0, q.x1)) { const g = ctx.createLinearGradient(0, q.y0, 0, q.y1); g.addColorStop(0, 'rgba(120,240,240,0.28)'); g.addColorStop(1, 'rgba(30,110,140,0.08)'); ctx.fillStyle = g; ctx.fillRect(q.x0, q.y0, q.x1 - q.x0, q.y1 - q.y0); const p = new Path2D(); for (let i = 0; i < 9; i++) { const W = q.x1 - q.x0 - 60, u = ((t * (14 + 10 * hash(i)) + hash(i + 3) * 700) % (2 * W)), d = u < W ? 1 : -1, x = q.x0 + 30 + (u < W ? u : 2 * W - u), y = q.y0 + 22 + (q.y1 - q.y0 - 44) * hash(i + 11) + 4 * sin(t + i), l = 9 + 5 * hash(i); p.moveTo(x + d * l, y); p.quadraticCurveTo(x, y - l * 0.7, x - d * l, y); p.lineTo(x - d * l * 1.6, y - l * 0.5); p.lineTo(x - d * l * 1.6, y + l * 0.5); p.lineTo(x - d * l, y); p.quadraticCurveTo(x, y + l * 0.7, x + d * l, y); } ctx.fillStyle = '#ff9a5a'; ctx.fill(p); glow(ctx, p, '#ffb070', '#fff', 0.8, 0.7); for (let i = 0; i < 8; i++) { const u = (t * 0.4 + hash(i)) % 1; disc(sea, q.x0 + 40 + i * 41, q.y1 - 8 - (q.y1 - q.y0 - 14) * u, 2.4); } }
    crew(ctx, -2420 + 90 * sin(t * 0.13), -180, { suit: 4, hair: 3, skin: 1, pose: 'walk', f: sign(cos(t * 0.13)), bun: 1 }, t * 0.8);
  }
  // ---- 7: the fan; what each ledge has you weigh; the cat
  if (see(-1760, -1160)) {
    const a = t * 7, q = new Path2D(); for (let k = 0; k < 5; k++) { const w = cos(a + k / 5 * PI * 2) * 92; q.moveTo(FAN.x, -282); q.quadraticCurveTo(FAN.x + w * 0.6, -290 - 6 * sin(a + k), FAN.x + w, -280); q.quadraticCurveTo(FAN.x + w * 0.6, -274, FAN.x, -278); } ctx.fillStyle = '#5a6a8a'; ctx.fill(q); glow(ctx, q, PALE[0], PALE[1], 1, 0.7); lamp(ctx, FAN.x, -300, 190, COLD, 0.26);
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(190,220,255,0.35)'; ctx.lineWidth = 1.6; ctx.beginPath(); for (let i = 0; i < 24; i++) { const u = (t * 0.55 + hash(i)) % 1, x = FAN.x + (hash(i + 7) - 0.5) * 176, y = -300 - 890 * u; ctx.moveTo(x, y); ctx.lineTo(x + 2 * sin(i), y - 26 - 36 * hash(i + 2)); } ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
    ctx.font = '600 13px ui-monospace, Menlo, monospace'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,220,170,0.85)'; for (const [x0, x1, y] of STEPS) ctx.fillText(weigh((x0 + x1) / 2, y - 30).toFixed(2) + ' g', (x0 + x1) / 2, y + 36); ctx.textAlign = 'left';
    lamp(ctx, -1290, -1230, 130, HOT, 0.4); cat(ctx, -1262 + 8 * sin(t * 0.3), -1230 + 12 * sin(t * 0.5), 0.35 * sin(t * 0.21) - 0.15, L.cat.look, t);
  }
  if (see(-1240, BULK)) {   // a gardener on wheels, with a can; the light under the trees
    const x = -960 + 170 * sin(t * 0.12), y = top(x), f = cos(t * 0.12) > 0 ? 1 : -1; disc(dim, x - 13, y - 7, 7); disc(dim, x + 13, y - 7, 7); shape(leaf, [[x - 18, y - 15], [x + 18, y - 15], [x + 13, y - 50], [x - 13, y - 50]]); line(dim, x, y - 50, x + f * 4, y - 66); disc(pale, x + f * 6, y - 74, 9); line(warm, x + f * 14, y - 40, x + f * 30, y - 44); shape(warm, [[x + f * 26, y - 52], [x + f * 44, y - 52], [x + f * 44, y - 34], [x + f * 26, y - 34]]); lamp(ctx, x + f * 9, y - 74, 26, SEA, 0.8); for (let i = 0; i < 6; i++) { const u = (t * 1.6 + i / 6) % 1; ctx.fillStyle = `rgba(150,220,255,${0.8 * (1 - u)})`; ctx.fillRect(x + f * (46 + 20 * u), y - 48 + 46 * u * u, 2, 5); }
    for (const q of [-1080, -860, -600]) lamp(ctx, q, top(q) - 160, 210, HOT, 0.17);
  }
  line1(ctx, dim, DIM, 1, 0.5); glow(ctx, warm, AMB[0], AMB[1], 1.1, 0.8); glow(ctx, pale, PALE[0], PALE[1], 1.1, 0.8); line1(ctx, gold, ['#f0c468'], 1, 0.9); line1(ctx, leaf, LEAF, 1.1, 0.9); glow(ctx, pink, PINK[0], PINK[1], 1.2, 0.9); line1(ctx, sea, TEAL, 0.9, 0.8); if (see(-2760, -1740)) { ctx.fillStyle = '#d8402c'; ctx.fill(red); line1(ctx, red, RED, 0.8, 0.8); }
  // the bulkhead between the farm and the garden
  if (see(BULK - 100, -300)) { ctx.fillStyle = '#1a1f2e'; ctx.fillRect(BULK - 12, TOP - 700, 24, -TOP + 700 + LINT); const e = new Path2D(); line(e, BULK - 12, TOP - 700, BULK - 12, LINT); boxP(e, BULK - 40, LINT - 60, BULK + 40, LINT); ctx.fillStyle = '#241c18'; ctx.fillRect(BULK - 40, LINT - 60, 80, 60); glow(ctx, e, PALE[0], PALE[1], 1.2, 0.75); lamp(ctx, BULK, LINT - 30, 70, L.hatch > 0.5 ? GRN : HOT, 0.8); ctx.fillStyle = '#c8ffd4'; ctx.font = '700 15px ui-monospace, Menlo, monospace'; ctx.textAlign = 'center'; ctx.fillText('GARDEN', BULK, LINT - 25); ctx.textAlign = 'left'; }
}

// what hangs from the wheel: things people could not leave behind
function cargo(p, k, x, y, i) {
  if (i === 0) { shape(p, [[x - 44, y], [x - 44, y - 34], [x - 32, y - 34], [x - 32, y - 18], [x + 32, y - 18], [x + 32, y - 34], [x + 44, y - 34], [x + 44, y]]); shape(k, [[x - 32, y - 18], [x - 30, y - 48], [x + 30, y - 48], [x + 32, y - 18]]); }                                          // a sofa
  else if (i === 1) { disc(k, x - 24, y - 18, 17); disc(k, x + 24, y - 18, 17); line(p, x - 24, y - 18, x - 6, y - 44); line(p, x - 6, y - 44, x + 16, y - 42); line(p, x + 16, y - 42, x, y - 18); line(p, x, y - 18, x - 24, y - 18); line(p, x, y - 18, x - 9, y - 50); line(p, x + 24, y - 18, x + 13, y - 54); line(p, x + 13, y - 54, x + 24, y - 56); }   // a bicycle
  else if (i === 2) { boxP(p, x - 36, y - 58, x + 34, y); boxP(p, x - 36, y - 30, x - 48, y - 24); line(k, x - 36, y - 30, x + 34, y - 30); for (let q = -30; q < 32; q += 7) line(k, x + q, y - 30, x + q, y - 24); }                     // a piano
  else if (i === 3) { shape(p, [[x - 18, y - 24], [x + 18, y - 24], [x + 12, y], [x - 12, y]]); for (let q = 0; q < 6; q++) { const a = -PI / 2 + (q - 2.5) * 0.42; k.moveTo(x, y - 24); k.quadraticCurveTo(x + cos(a) * 22, y - 24 + sin(a) * 34, x + cos(a) * 42, y - 24 + sin(a) * 36); } }                // a palm
  else if (i === 4) { boxP(p, x - 46, y - 32, x - 4, y); boxP(p, x + 2, y - 44, x + 40, y); boxP(p, x - 36, y - 56, x - 8, y - 32); line(k, x - 46, y - 16, x - 4, y - 16); line(k, x + 21, y - 44, x + 21, y); }                                    // boxes
  else if (i === 5) { p.moveTo(x - 6, y - 4); p.quadraticCurveTo(x - 30, y - 6, x - 24, y - 26); p.quadraticCurveTo(x - 14, y - 34, x - 18, y - 46); p.quadraticCurveTo(x, y - 60, x + 6, y - 40); p.quadraticCurveTo(x + 24, y - 30, x + 14, y - 12); p.quadraticCurveTo(x + 6, y, x - 6, y - 4); line(k, x - 4, y - 48, x + 26, y - 92); disc(k, x - 4, y - 24, 6); }    // a cello, more or less
  else { for (const [a, b] of [[-30, 0], [0, 0], [30, 0], [-15, -30], [15, -30]]) { boxP(p, x + a - 13, y + b - 28, x + a + 13, y + b); line(k, x + a - 13, y + b - 20, x + a + 13, y + b - 20); line(k, x + a - 13, y + b - 8, x + a + 13, y + b - 8); } }   // barrels
}
export function drawRimMid(R, v, L) {
  if (v.x0 > BULK + 60) return;
  const { ctx } = R, t = R.t, see = (a, b) => inV(v, a, b), dk = new Path2D(), bright = new Path2D(), warm = new Path2D(), dim = new Path2D();
  const ends = pl => { const N = pl.chains[0].nodes, a = pl.nodes[N[0]], b = pl.nodes[N[N.length - 1]]; return [a.x, a.y, b.x, b.y]; };
  // ---- the pods
  for (const q of L.pods) { if (!see(q.x - 90, q.x + 90)) continue; const [ax, ay, bx, by] = ends(q.pl), x = (ax + bx) / 2, y = (ay + by) / 2; shape(dk, [[ax, ay], [bx, by], [bx - 5, by + 15], [ax + 5, ay + 15]]); line(bright, ax, ay, bx, by); shape(dim, [[ax, ay], [bx, by], [bx - 5, by + 15], [ax + 5, ay + 15]]); line(dim, ax + 5, ay, x, y - 104); line(dim, bx - 5, by, x, y - 104); disc(warm, x, y - 104, 6); const f = new Path2D(), k = new Path2D(); cargo(f, k, x, y - 2, q.i); ctx.fillStyle = ['#4a1f2a', '#141a26', '#2a1810', '#123020', '#3a2814', '#4a2812', '#1a2c40'][q.i]; ctx.fill(f); const C = [['#ff8a9a', '#fff'], TEAL, WOODC, LEAF, AMB, ['#ffa860', '#fff'], ['#8ab8ff', '#fff']][q.i]; glow(ctx, f, C[0], C[1], 1, 0.75); glow(ctx, k, C[0], C[1], 1, 0.6); }
  // ---- the blinds: gold when the sun is on them
  if (see(-5800, -4600)) { const p = new Path2D(), e = new Path2D(); for (const b of L.blinds) { const [ax, ay, bx, by] = ends(b.pl), nx = -(by - ay) / BW * 3.5, ny = (bx - ax) / BW * 3.5; shape(p, [[ax, ay], [bx, by], [bx + nx, by + ny], [ax + nx, ay + ny]]); line(e, ax, ay, bx, by); line(dim, b.x, b.y, b.x, -1080); disc(warm, b.x, b.y, 5); if (L.sun > 0.05) lamp(ctx, b.x, b.y - 10, 130, HOT, 0.35 * L.sun, 50); } ctx.fillStyle = '#2a2430'; ctx.fill(p); const k = L.sun; glow(ctx, p, '#7a88b0', '#dfe8ff', 1, 0.6); glow(ctx, e, k > 0.2 ? '#ffd080' : '#9fb0d8', '#ffffff', 1.4 + 1.2 * k, 0.6 + 0.4 * k); }
  // ---- the arms: hung from the roof, and old
  for (const a of L.arms) { if (!see(a.sx - 260, a.sx + 260)) continue; const [ax, ay, bx, by] = ends(a.pl), x = (ax + bx) / 2, y = (ay + by) / 2 + 14, dx = x - a.sx, dy = y + 24 - a.sy, d = min(238, hypot(dx, dy)), h = sqrt(max(100, 122 * 122 - d * d / 4)), ex = a.sx + dx / 2 - dy / (d || 1) * h * -1, ey = a.sy + dy / 2 + dx / (d || 1) * h * -1;
    line(dim, a.sx - 12, a.sy, a.sx - 12, TOP); line(dim, a.sx + 12, a.sy, a.sx + 12, TOP); const seg = (x0, y0, x1, y1, w) => { const l = hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l * w, ny = (x1 - x0) / l * w; const q = [[x0 + nx, y0 + ny], [x1 + nx * 0.7, y1 + ny * 0.7], [x1 - nx * 0.7, y1 - ny * 0.7], [x0 - nx, y0 - ny]]; shape(dk, q); shape(warm, q); }; seg(a.sx, a.sy, ex, ey, 13); seg(ex, ey, x, y + 12, 10); disc(dk, a.sx, a.sy, 19); disc(warm, a.sx, a.sy, 19); disc(dk, ex, ey, 14); disc(warm, ex, ey, 14); disc(warm, ex, ey, 5);
    shape(dk, [[ax, ay], [bx, by], [bx - 9, by + 13], [ax + 9, ay + 13]]); shape(dim, [[ax, ay], [bx, by], [bx - 9, by + 13], [ax + 9, ay + 13]]); line(bright, ax, ay, bx, by); if (L.armU(a) < 0.02) lamp(ctx, x, y - 8, 80, GRN, 0.4, 34); }
  ctx.fillStyle = '#211a1a'; ctx.fill(dk); line1(ctx, dim, DIM, 1, 0.6); glow(ctx, warm, AMB[0], AMB[1], 1.2, 0.85); glow(ctx, bright, '#fff0d0', '#ffffff', 2.2, 1);
}
// over the animal and the ground: the airlock's doors, the hatch, and the way itself, bright
export function drawRimFront(R, v, L) {
  if (v.x0 > BULK + 100) return;
  const { ctx } = R, t = R.t, see = (a, b) => inV(v, a, b), p = new Path2D(), am = new Path2D(), K = L.lock;
  const door = (x, u, w) => { const y1 = -2 - (-LINT - 14) * u, y0 = LINT + 4 - 8 * u; if (y1 - y0 < 8) return; ctx.fillStyle = '#2c2420'; ctx.fillRect(x - w, y0, w * 2, y1 - y0); boxP(p, x - w, y0, x + w, y1); for (let y = y1 - 14; y > y0 + 10; y -= 26) line(am, x - w + 3, y, x + w - 3, y - 12); };
  if (see(DOOR0 - 60, DOOR1 + 60)) { door(DOOR0, K.a, 11); door(DOOR1, K.b, 11); if (K.st === 'blow' && K.t < 0.7) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,240,215,${0.6 * (1 - K.t / 0.7)})`; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i < 22; i++) { const u = (K.t * 2.4 + hash(i) * 0.4), x = DOOR1 + 420 * u, y = -20 - 200 * hash(i + 4) - 90 * u; ctx.moveTo(x, y); ctx.lineTo(x - 60, y + 14); } ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; } }
  if (see(BULK - 60, BULK + 60)) door(BULK, ss(0, 1, L.hatch), 9);
  glow(ctx, p, PALE[0], PALE[1], 1.3, 0.85); glow(ctx, am, AMB[0], AMB[1], 1.4, 0.7);
  // the floor's edge, warm where people live on it
  const w = new Path2D(); for (const P of [FLOORA, FLOORB]) P.forEach(([x, y], i) => i ? w.lineTo(x, y) : w.moveTo(x, y)); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,190,110,0.4)'; ctx.lineWidth = 7; ctx.globalAlpha = 0.4; ctx.stroke(w); ctx.restore();
}
