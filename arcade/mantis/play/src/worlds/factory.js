/*
 * THE FACTORY. World 18: soon. White light, safety orange, steel blue, and nobody in it
 * at all. Built by height: 2,700 up from the loading dock to the design office.
 *
 * THE RULE: THE FLOOR MOVES. The line runs whether or not anything is on it.
 *   a belt      runs, and you with it. Walk against it to hold still
 *   an arm      picks up whatever stands on its plate and sets it down at the next station
 *               (and the plate's rollers pass you on: stand still and the line carries you
 *               from the dock to the scanner)
 *   a press     comes down in time: a shadow first
 *   the crane   a magnet, a steel plate under it, and whatever stands on the plate
 *   drones      prey, in formation: after each kill they close up and change places
 *
 *   0  the port           -7600 to -420, before all this, and out of doors: a ship nobody
 *                         sails, a yard of carriers that carry you, a field of panels, a
 *                         store whose lights come on for you, a gate (factory-port.js)
 *   1  the loading dock   0 to 1500, level. A belt that runs back to the reject bin (the
 *                         way nobody goes), a belt that runs on, the first arm
 *   2  the line           1500 to 4000, 0 up to 700 (the line itself to 940). LOW the back
 *                         wall's catwalk stair; MIDDLE three belts, each under a press, an
 *                         arm between each; HIGH the drones over them
 *   3  the paint shop     4000 to 6200, 700 up to 1500. LOW its stair; MIDDLE the crane to
 *      and the oven       the paint line: car doors on a hanging conveyor, ridden up
 *                         through the spray (it pushes whatever is in the air); HIGH the
 *                         oven's heat, which lifts open wings to the room over it
 *   4  the scanner        6200 to 6800: a ring of light goes over you. Beyond it the arms
 *                         build a mantis out of what is on the belt. It is nearly right
 *   5  IT COPIED YOU      6800 to 11400, 1500 up to 2450. The copy does exactly what you
 *                         did, three seconds later. It cannot be outrun. Three places on
 *                         the line are fatal to be late at:
 *                           the press    strike its lever: it comes down in three seconds,
 *                                        where you stood, and by then you are not there
 *                           the reverse  a belt over the scrap chute. Strike the lever at
 *                                        its far end while the copy is on it
 *                           the crane    it carries what stands on its plate, and the
 *                                        plate is not there for whoever jumps second
 *                         The first two each take a piece off it and it falls further
 *                         behind (it limps, then crawls); the third stops it, whatever
 *                         it has left. Caught: back to the last station
 *   6  the design office  11400 to 12300, 2450 up, the flower at 2700: dark, one screen
 *                         on, a flower grown from a crack in the floor. The stopped copy,
 *                         below, turns its head to look at it
 *
 * What it says: every machine here is built in the mantis's shape, and wrongly: the
 * arms fold the wrong way (the pattern sheet is on the line's back wall). Secrets: the
 * reject bin, left of the start, where the belt takes what failed: among the scrapped
 * copies one is finished, and holding the petal; and the first room, over the oven: a
 * real mantis, long dead, pinned under glass. The pattern.
 */
import { makeStem, makeGround } from '../plants.js';
import { makeBug } from '../bugs.js';
import { makeMover } from '../traps.js';
import { glow, poly, ell } from '../draw.js';   // used only inside functions (a cycle: never at load)
import { drawOther } from '../figure.js';
import { buildPort, drawPortSky, drawPortBack, drawPortMid, drawPortFront, portY, PORT0, WALLX, TOPY } from './factory-port.js';

const { sin, cos, PI, min, max, abs, hypot, floor } = Math;
const TAU = PI * 2;
const clamp = (v, a, b) => max(a, min(b, v)), lerp = (a, b, u) => a + (b - a) * u;
const ss = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const hash = n => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };

/* ------------------------------------------------------------------ the layout */
const SPAWN = 240, BIN = 170;                               // the reject bin's floor, under the dock's
// the stairs: [first riser, tread, steps, the floor before them]
const ST1 = [2200, 300, 7, 0], ST2 = [4300, 250, 5, -700], ST3 = [5500, 200, 3, -1200], ST4 = [8300, 200, 4, -1500], ST5 = [9990, 140, 3, -1900];
const SCAN = -1500, S2 = -1900, S3 = -2200, OFFICE = -2450, PIT = -1960;
const CRATES = [[7050, 7140], [7300, 7390]];
const CH0 = 9060, CH1 = 9160, GAP0 = 10600, GAP1 = 11400, END = 12300, OX = GAP1 - 11200;
const GO = 6850;                                              // past here it is after you
// the scanner stands in a bulkhead across the hall: the ring is the only way through (a chain off the
// paint line's drones met the bulkhead and came down at its door, not over it and on into the copy's hall)
const SCANX = 6400, BULK = 18, BULKY = SCAN - 205;
// the belts: [x0, x1, y, speed]. The first carries what failed back to the bin
const REJECT = [-60, 130, 0, -150], DOCKB = [520, 980, 0, 150];
const LINE = [[1650, 2250, -340], [2500, 3090, -640], [3360, 3760, -940]], LINEV = 200;
const MEZZ = [4250, 4470, -1100], ROOM = [5900, 6180, -2020];
const BELT2 = [CH1, 9860, S2], FWD = 160, REV = -270, REVT = 5.5;
// the presses on the line: where, the belt under it, when in the beat
const PRESSES = [{ x: 1950, y: -340, off: 0 }, { x: 2800, y: -640, off: 0.2 }, { x: 3560, y: -940, off: 1.6 }], PW = 75, PP = 2.4, PH = 230;
const pressAt = (p, t) => { const u = ((t + p.off) % PP) * 2.4 / PP; return { warn: u > 1.2 && u < 1.9 ? (u - 1.2) / 0.7 : u >= 1.9 && u < 2.3 ? 1 : 0, h: u < 1.9 ? 0 : u < 2 ? ss((u - 1.9) / 0.1) : u < 2.3 ? 1 : 1 - ss((u - 2.3) / 0.1) }; };
// the great press, the copy's: its bed, its lever
const BED = [7620, 8080], LEVER1 = [7530, SCAN - 74], LEVER2 = [10350, S3 - 74], COUNT = 3;
/* The great press stands shut across the floor: a block of steel HH tall. On its own beat it opens
   for a moment (OPENN s) and slams; struck, its lever opens it now, for OPENL s. Waiting at it, the
   copy comes up behind you; going under it on the lever, it comes down three seconds late, on the copy. */
const HH = 260, SHUTT = 4.0, OPENN = 2.2, OPENL = 3.6;
const pressY = h => SCAN - 420 + h * 406;   // the head's underside, open (h 0) to shut (h 1)
// the paint line: doors on a hanging conveyor, from the mezzanine up to the oven's far end
const DOOR = { ax: 4520, ay: -1110, bx: 5960, by: -1680, n: 10, v: 240, half: 56 };
DOOR.L = hypot(DOOR.bx - DOOR.ax, DOOR.by - DOOR.ay); DOOR.loop = DOOR.n * 386;
const doorAt = (k, t) => { const s = (t * DOOR.v + k * DOOR.loop / DOOR.n) % DOOR.loop, u = s / DOOR.L; return { s, u, x: lerp(DOOR.ax, DOOR.bx, min(1, u)), y: u <= 1 ? lerp(DOOR.ay, DOOR.by, u) : 6000 }; };
const JETS = [{ x: 4830, off: 0 }, { x: 5190, off: 1.1 }], JETP = 2.2, JETON = 0.8, JETWARN = 0.6, JETW = 120, JETV = -380;
const jetOn = (j, t) => (t + j.off) % JETP < JETON;
const jetWarn = (j, t) => (t + j.off) % JETP > JETP - JETWARN;
// (the spray is a band at a door's height: a rider standing in it is knocked off; one in the air over it is clear)
const jetBand = (j, y) => y < railY(j.x) + 40 && y > railY(j.x) - 112;
const railY = x => lerp(DOOR.ay, DOOR.by, (x - DOOR.ax) / (DOOR.bx - DOOR.ax));
// the oven's heat
const OVEN = { x0: 5330, x1: 5770, top: -2330, heat: 1400 };
// drones: the places of the formation along the line, K of them; N fly
const SLOTS = 12, DRONES = 5, slot = k => [1760 + k * 190, -610 - k * 60];
const BEHIND = 3;                                             // seconds
/* Whole, past the great press, it gains on you: it reads your run faster than you ran it (GAIN s of
   lag a second): it cannot be outrun. Lamed, it does not. Each time it catches you it wears (WEAR
   catches take a leg off it), so whoever never throws a lever still gets through, the slow way. */
const GAIN = 0.7, CATCHUP = 0.5, WEAR = 2, POUNCE = 0.55;   // (and faster the further behind it has fallen)
const floorPts = () => {
  const A = [[WALLX, TOPY + 14], [WALLX, BIN - 60], [-400, BIN], [-60, BIN], [-60, 0]];
  const steps = (P, [x0, tread, n, y0]) => { for (let i = 0; i < n; i++) P.push([x0 + tread * i, y0 - 100 * i], [x0 + tread * i, y0 - 100 * (i + 1)]); };
  steps(A, ST1); steps(A, ST2); steps(A, ST3);
  for (const [a, b] of CRATES) A.push([a, SCAN], [a, SCAN - 50], [b, SCAN - 50], [b, SCAN]);
  steps(A, ST4); A.push([CH0, S2]);
  const B = [[CH1, S2]]; steps(B, ST5); B.push([GAP0, S3]);
  const O = [[GAP1, PIT + 40], [GAP1, OFFICE], [END, OFFICE], [END, OFFICE - 900]];
  return { A, B, O };
};
const FLOOR = floorPts();
const topOf = (pts, x) => {
  if (x < pts[0][0] || x > pts[pts.length - 1][0]) return null;
  let top = null;
  for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1]; if (x < ax || x > bx) continue; const y = bx === ax ? min(ay, by) : ay + (by - ay) * (x - ax) / (bx - ax); top = top === null ? y : min(top, y); }
  return top;
};
const floorY = x => topOf(FLOOR.A, x) ?? topOf(FLOOR.B, x) ?? topOf(FLOOR.O, x) ?? PIT;

/* ------------------------------------------------------------------ the far works */
function layerItem(L, rnd, x) {
  const r = rnd();
  if (L === 0) return r < 0.5 ? { kind: 'hall', x, n: 3 + floor(rnd() * 4), h: 90 + rnd() * 70, ph: rnd() * 6 } : r < 0.8 ? { kind: 'stack', x, h: 260 + rnd() * 200, ph: rnd() * 6 } : { kind: 'tank', x, r: 46 + rnd() * 30, ph: rnd() * 6 };
  if (L === 1) return r < 0.45 ? { kind: 'hall', x, n: 2 + floor(rnd() * 4), h: 70 + rnd() * 60, ph: rnd() * 6 } : r < 0.75 ? { kind: 'gantry', x, h: 190 + rnd() * 130, w: 150 + rnd() * 120, ph: rnd() * 6 } : { kind: 'tank', x, r: 36 + rnd() * 26, ph: rnd() * 6 };
  return r < 0.5 ? { kind: 'hall', x, n: 2 + floor(rnd() * 3), h: 50 + rnd() * 40, ph: rnd() * 6 } : r < 0.8 ? { kind: 'gantry', x, h: 120 + rnd() * 90, w: 110 + rnd() * 80, ph: rnd() * 6 } : { kind: 'stack', x, h: 150 + rnd() * 110, ph: rnd() * 6 };
}
function layerPath(fill, edge, glowP, it, x, t, xp) {
  if (it.kind === 'hall') {
    // a shed with a sawtooth roof, a strip of light under each tooth
    const w = 74, h = it.h;
    for (let k = 0; k < it.n; k++) {
      const a = x + k * w;
      fill.moveTo(a, 0); fill.lineTo(a, -h); fill.lineTo(a + w * 0.3, -h - 34); fill.lineTo(a + w, -h); fill.lineTo(a + w, 0); fill.closePath();
      edge.moveTo(a, -h); edge.lineTo(a + w * 0.3, -h - 34); edge.lineTo(a + w, -h);
      glowP.moveTo(a + 4, -h - 4); glowP.lineTo(a + w * 0.3 - 2, -h - 28);
    }
    return true;
  }
  if (it.kind === 'stack') {
    const h = it.h, w = 9 + h * 0.02;
    fill.moveTo(x - w * 1.5, 0); fill.lineTo(x - w, -h); fill.lineTo(x + w, -h); fill.lineTo(x + w * 1.5, 0); fill.closePath();
    for (const q of [0.8, 0.9]) { xp.roof.moveTo(x - w * 1.12, -h * q); xp.roof.lineTo(x + w * 1.12, -h * q); xp.roof.lineTo(x + w * 1.1, -h * q - 9); xp.roof.lineTo(x - w * 1.1, -h * q - 9); xp.roof.closePath(); }
    if (sin(t * 2.2 + it.ph) > 0.2) { glowP.moveTo(x + 3, -h - 5); glowP.arc(x, -h - 5, 3, 0, TAU); }
    return true;
  }
  if (it.kind === 'tank') {
    const r = it.r;
    fill.moveTo(x + r, -r * 1.2); fill.arc(x, -r * 1.2, r, 0, TAU);
    for (const s of [-0.6, 0.6]) { fill.moveTo(x + r * s - 4, 0); fill.lineTo(x + r * s - 4, -r * 0.5); fill.lineTo(x + r * s + 4, -r * 0.5); fill.lineTo(x + r * s + 4, 0); fill.closePath(); }
    edge.moveTo(x - r, -r * 1.2); edge.quadraticCurveTo(x, -r * 0.9, x + r, -r * 1.2);
    xp.roof.moveTo(x - r * 0.98, -r * 1.36); xp.roof.quadraticCurveTo(x, -r * 1.06, x + r * 0.98, -r * 1.36); xp.roof.lineTo(x + r, -r * 1.2); xp.roof.quadraticCurveTo(x, -r * 0.9, x - r, -r * 1.2); xp.roof.closePath();
    return true;
  }
  if (it.kind === 'gantry') {
    // a travelling crane: two lattice legs, the beam, the trolley creeping along it
    const h = it.h, w = it.w, tx = x + w * (0.5 + 0.4 * sin(t * 0.2 + it.ph));
    for (const a of [x, x + w]) { fill.moveTo(a - 7, 0); fill.lineTo(a - 3, -h); fill.lineTo(a + 3, -h); fill.lineTo(a + 7, 0); fill.closePath(); for (let q = 0; q < 5; q++) { edge.moveTo(a - 6, -h * q / 5); edge.lineTo(a + 5, -h * (q + 1) / 5); } }
    fill.moveTo(x - 20, -h); fill.lineTo(x - 20, -h - 12); fill.lineTo(x + w + 20, -h - 12); fill.lineTo(x + w + 20, -h); fill.closePath();
    xp.roof.moveTo(tx - 12, -h); xp.roof.lineTo(tx - 12, -h + 12); xp.roof.lineTo(tx + 12, -h + 12); xp.roof.lineTo(tx + 12, -h); xp.roof.closePath();
    edge.moveTo(tx, -h + 12); edge.lineTo(tx, -h * 0.55);
    glowP.moveTo(tx + 2.5, -h * 0.55); glowP.arc(tx, -h * 0.55, 2.5, 0, TAU);
    return true;
  }
  return false;
}

/* ------------------------------------------------------------------ small drawings */
const P2 = () => new Path2D();
const line = (p, ...q) => { p.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) p.lineTo(q[i], q[i + 1]); };
const seen = (v, x0, x1) => x1 > v.x0 && x0 < v.x1;
const soft = (ctx, p, col, w, a) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.globalAlpha = a; ctx.stroke(p); ctx.globalAlpha = 1; };
const ORANGE = '#ff8a1e', ORANGEC = '#ffe2bc', STEEL = '#9cc8ff', STEELC = '#f2f8ff', WHITE = '#eaf4ff', RED = '#ff4636', GREEN = '#6dffb0', PINK = '#ff7ae0';
// a mantis, standing upright, as a few strokes (feet at x, y; f the way it faces; look -1..1)
function mantisFig(p, x, y, s, f, look = 1, wrong = false) {
  const X = a => x + a * s * f, Y = b => y + b * s;
  line(p, X(-26), Y(-10), X(-6), Y(-22), X(4), Y(-52));
  line(p, X(-12), Y(0), X(-8), Y(-19)); line(p, X(8), Y(0), X(-2), Y(-24)); line(p, X(-22), Y(0), X(-14), Y(-16));
  if (wrong) line(p, X(3), Y(-44), X(18), Y(-58), X(8), Y(-40)); else line(p, X(3), Y(-44), X(18), Y(-36), X(10), Y(-52));
  const hx = X(5), hy = Y(-60), d = f * look * s;
  line(p, hx - 7 * d, hy - 4 * s, hx + 9 * d, hy - 6 * s, hx + 2 * d, hy + 6 * s, hx - 7 * d, hy - 4 * s);
  line(p, hx + 2 * d, hy - 6 * s, hx + 12 * d, hy - 20 * s); line(p, hx - 2 * d, hy - 5 * s, hx + 3 * d, hy - 21 * s);
}
function flowerFig(ctx, x, y, r, open, col, t) {
  const p = P2();
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + t * 0.3, rr = r * (0.25 + 0.75 * open); p.moveTo(x, y); p.quadraticCurveTo(x + cos(a - 0.5) * rr, y + sin(a - 0.5) * rr, x + cos(a) * rr * 1.25, y + sin(a) * rr * 1.25); p.quadraticCurveTo(x + cos(a + 0.5) * rr, y + sin(a + 0.5) * rr, x, y); }
  ctx.fillStyle = col; ctx.globalAlpha = 0.18 + 0.2 * open; ctx.fill(p); ctx.globalAlpha = 1;
  glow(ctx, p, col, '#ffffff', 1.1, 0.5 + 0.5 * open);
}
/* THE COPY: the mantis's own outline (rig.js's proportions, as ghost.js draws a run), in
   plain steel, an orange lamp for an eye. Nearly right: its forelegs fold the wrong way.
   pieces: how many it has lost (1: a foreleg; 2: its hind legs, and it drags itself). */
function steelMantis(ctx, x, y, upA, f, pieces, t, o = {}) {
  const ux = cos(upA), uy = sin(upA), fx = -uy * f, fy = ux * f, sq = o.squash ?? 1, low = pieces >= 2 ? -9 : 0;
  const W = (lx, ly) => [x + fx * lx + ux * (ly + low) * sq, y + fy * lx + uy * (ly + low) * sq];
  const path = (pts, close) => { const p = P2(); pts.forEach(([lx, ly], i) => { const [a, b] = W(lx, ly); if (i) p.lineTo(a, b); else p.moveTo(a, b); }); if (close) p.closePath(); return p; };
  const step = sin(t * 14) * (o.still ? 0 : 3), a = o.alpha ?? 1;
  const abdomen = path([[-8, 7], [-24, 12], [-40, 14], [-56, 13], [-70, 9], [-70, 6], [-56, 3], [-40, 1], [-24, 0], [-8, -1]], true);
  const hd = o.head || 0, head = path([[27 - hd * 5, 29], [38 - hd * 11, 37], [31 - hd * 7, 42 + hd * 2], [25 - hd * 2, 35]], true);
  const body = P2(), limbs = P2();
  body.addPath(abdomen); body.addPath(head); body.addPath(path([[-8, 3], [7, 6], [28, 31]]));
  // the foreleg: folded up and back, where a mantis folds it down and in
  if (pieces < 1) limbs.addPath(path([[24, 26], [34, 41], [48, 25], [39, 34]]));
  limbs.addPath(path([[3, 1], [20, 12], [36 + step, -25]])); limbs.addPath(path([[2, 0], [24, 9], [44 - step, -25]]));
  if (pieces < 2) { limbs.addPath(path([[-6, 1], [-30, 13], [-62 - step, -25]])); limbs.addPath(path([[-7, 0], [-28, 10], [-55 + step, -25]])); }
  else limbs.addPath(path([[-6, 1], [-22, 8], [-30, -4]]));
  ctx.fillStyle = `rgba(56,84,120,${0.95 * a})`; ctx.fill(abdomen); ctx.fill(head);
  glow(ctx, body, STEEL, STEELC, 2.1, a); glow(ctx, limbs, '#8ab6ec', STEELC, 1.7, a);
  const [ex, ey] = W(32 - hd * 8, 37); const eye = P2(); eye.arc(ex, ey, 3.2, 0, TAU);
  ctx.fillStyle = o.dead ? `rgba(255,138,30,${0.35 * a})` : `rgba(255,138,30,${a})`; ctx.fill(eye); if (!o.dead) glow(ctx, eye, ORANGE, ORANGEC, 1, a);
  // where a piece came off: a stump that sparks
  if (pieces >= 1 && !o.dead && hash(floor(t * 20)) > 0.45) { const [sx, sy] = W(24, 26), sp = P2(); for (let k = 0; k < 3; k++) { const an = hash(floor(t * 20) + k) * TAU; line(sp, sx, sy, sx + cos(an) * 12, sy + sin(an) * 12); } glow(ctx, sp, '#ffd27a', '#ffffff', 0.9, a); }
}
// a drone: a body, a lamp, four rotors
function droneFig(ctx, b, t) {
  const tilt = clamp((b.vx || 0) / 300, -0.3, 0.3), p = P2(), r = P2(), bl = sin(t * 60 + b.hx) * 12;
  ctx.rotate(tilt);
  line(p, -15, -3, -6, -9, 6, -9, 15, -3, 9, 5, -9, 5, -15, -3); line(p, -15, -3, -26, -9); line(p, 15, -3, 26, -9);
  line(r, -26 - bl, -11, -26 + bl, -11); line(r, 26 - bl, -11, 26 + bl, -11);
  ctx.fillStyle = 'rgba(16,28,44,0.92)'; ctx.fill(p);
  glow(ctx, p, WHITE, '#ffffff', 1.1, 1); glow(ctx, r, STEEL, '#ffffff', 0.9, 0.7);
  const e = P2(); e.arc(0, 0, 3.4, 0, TAU); ctx.fillStyle = ORANGE; ctx.fill(e); glow(ctx, e, ORANGE, ORANGEC, 1, 0.9);
  // the paint line's: a tether up to the line's rail, swaying
  if (b.tether) { const c = P2(); line(c, 0, -9, sin(t * 1.3 + b.hx) * -10, -150); ctx.strokeStyle = 'rgba(150,180,215,0.55)'; ctx.lineWidth = 1.2; ctx.stroke(c); }
}
// a slab that moves: orange lip, dark body, hazard stripes
function plate(ctx, x, y, half, col = ORANGE) {
  const b = P2(); b.rect(x - half, y, half * 2, 13);
  ctx.fillStyle = 'rgba(20,30,46,0.95)'; ctx.fill(b);
  const st = P2(); for (let q = -half + 8; q < half - 10; q += 22) line(st, x + q, y + 12, x + q + 9, y + 2);
  soft(ctx, st, col, 2, 0.5); soft(ctx, b, STEEL, 1, 0.5);
  const top = P2(); line(top, x - half, y, x + half, y); glow(ctx, top, col, ORANGEC, 2, 1);
}
/* A robot arm: a pedestal, an upper arm, a forearm, the plate it holds. Built in the
   mantis's shape, and wrongly: the elbow breaks upward and back, and it wears a
   three-cornered head it has no use for. */
function armFig(ctx, bx, by, px, py, half, t, live) {
  const L1 = 190, L2 = 190, dx = px - bx, dy = (py + 13) - by, d = min(L1 + L2 - 4, hypot(dx, dy) || 1), a = Math.atan2(dy, dx), k = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  const sg = dx >= 0 ? -1 : 1, ex = bx + cos(a + sg * k) * L1, ey = by + sin(a + sg * k) * L1;
  const ped = poly([[bx - 30, by + 60], [bx - 18, by - 8], [bx + 18, by - 8], [bx + 30, by + 60]]);
  ctx.fillStyle = 'rgba(18,28,44,0.95)'; ctx.fill(ped); soft(ctx, ped, STEEL, 1.3, 0.6);
  const arm = P2(); line(arm, bx, by, ex, ey, px, py + 13);
  soft(ctx, arm, '#16263c', 15, 1); soft(ctx, arm, ORANGE, 11, 0.16); glow(ctx, arm, ORANGE, ORANGEC, 1.7, 0.95);
  const j = P2(); for (const [x, y] of [[bx, by], [ex, ey], [px, py + 13]]) { j.moveTo(x + 8, y); j.arc(x, y, 8, 0, TAU); }
  ctx.fillStyle = '#0c1626'; ctx.fill(j); soft(ctx, j, WHITE, 1.5, 0.9);
  // its head, on the elbow, looking at what it carries
  const hd = P2(), la = Math.atan2(py - ey, px - ex), hx = ex + cos(la - 1.2 * sg) * 22, hy = ey + sin(la - 1.2 * sg) * 22;
  line(hd, hx + cos(la) * 14, hy + sin(la) * 14, hx + cos(la + 2.3) * 10, hy + sin(la + 2.3) * 10, hx + cos(la - 2.3) * 10, hy + sin(la - 2.3) * 10, hx + cos(la) * 14, hy + sin(la) * 14);
  ctx.fillStyle = '#0c1626'; ctx.fill(hd); soft(ctx, hd, live ? ORANGE : STEEL, 1.4, 0.9);
  plate(ctx, px, py, half);
}
// a lever on a post: thrown, it lies over
function leverFig(ctx, x, y, on, t, lit) {
  const p = P2(), a = on ? 0.9 : -0.5 + sin(t * 3) * 0.03;
  p.rect(x - 14, y + 30, 28, 44); line(p, x, y + 36, x + sin(a) * 52, y + 36 - cos(a) * 52);
  ctx.fillStyle = 'rgba(18,28,44,0.95)'; ctx.fill(p); soft(ctx, p, STEEL, 1.4, 0.7);
  const k = P2(); k.arc(x + sin(a) * 52, y + 36 - cos(a) * 52, 9, 0, TAU);
  ctx.fillStyle = on ? RED : ORANGE; ctx.fill(k); glow(ctx, k, on ? RED : ORANGE, '#ffffff', 1.3, 0.75 + 0.25 * sin(t * 6) * (lit ? 1 : 0));
}

/* ------------------------------------------------------------------ the world */
function build() {
  const plants = [], bugs = [];
  const add = p => (plants.push(p), p);
  const ledge = (x0, x1, y, d = 30, o = {}) => Object.assign([[x0, y + 4], [x0 + 8, y], [x1 - 8, y], [x1, y + 4]], { under: d, block: true, paved: true, low: true, ...o });
  const paved = p => Object.assign(p, { paved: true });
  const port = buildPort();
  const pA = paved(FLOOR.A), pB = paved(FLOOR.B), pO = paved(FLOOR.O);
  const lineP = LINE.map(b => ledge(b[0], b[1], b[2])), mezzP = ledge(...MEZZ), roomP = ledge(...ROOM, 26);
  const ground = add(makeGround([
    pA, pB, pO,   // (no sheer faces at the chute or the pit: a face at an end is a cliff to stop short of, and these are edges to go off)
    ...lineP, mezzP, roomP,
    port.way, ...port.decks,   // (the port: its one line goes on over the bin, a gangway, and stops above the dock)
  ]));
  const chOf = p => ground.chains.find(c => c.poly === p);
  const solids = [FLOOR.A, FLOOR.B, FLOOR.O];

  // ---- what carries: an arm's plate, a crane's. It waits at its station; stood on, it
  // goes to the next and its rollers pass you on; left, it comes back
  const carriers = [];
  const carrier = o => {
    const c = { half: 80, T: 0.8, arc: 0, roll: 130, ...o, u: 0, st: 'home', onT: 0, offT: 9 };
    c.at = () => { const e = ss(c.u); return { x: lerp(c.ax, c.bx, e), y: lerp(c.ay, c.by, e) - sin(e * PI) * c.arc, a: 0 }; };
    c.pl = add(makeMover(c.half, c.at, { r: 6, n: 5 })); c.pl.noDraw = true; c.ch = c.pl.chains[0];
    carriers.push(c); return c;
  };
  const binArm = carrier({ kind: 'arm', ax: -200, ay: BIN - 90, bx: -150, by: -60, px: -330, py: BIN - 120, half: 62, roll: 0 });
  const arms = [
    carrier({ kind: 'arm', ax: 1330, ay: -100, bx: 1564, by: -340, px: 1470, py: -40, arc: 60 }),
    carrier({ kind: 'arm', ax: 2336, ay: -340, bx: 2414, by: -640, px: 2380, py: -330, arc: 20 }),
    carrier({ kind: 'arm', ax: 3176, ay: -640, bx: 3274, by: -940, px: 3230, py: -640, arc: 20 }),
  ];
  const crane0 = carrier({ kind: 'crane', ax: 3846, ay: -940, bx: 4164, by: -1100, T: 1.5, rail: -1430 });
  // (and an arm from the paint shop's floor to the same place: the low way's way up to the doors)
  const arm3 = carrier({ kind: 'arm', ax: 4110, ay: -800, bx: 4164, by: -1100, px: 4010, py: -770 });
  const crane = carrier({ kind: 'crane', ax: GAP0 + 86, ay: S3, bx: GAP1 - 86, by: OFFICE, T: 3.2, rail: OFFICE - 330, roll: 100 });
  // where the line hands you on: from the end of one thing to the start of the next
  const seams = [
    [arms[0].ch, chOf(lineP[0]), 0], [chOf(lineP[0]), arms[1].ch, 0], [arms[1].ch, chOf(lineP[1]), 0], [chOf(lineP[1]), arms[2].ch, 0], [arms[2].ch, chOf(lineP[2]), 0],
    [chOf(lineP[2]), crane0.ch, 0], [crane0.ch, chOf(mezzP), 0], [arm3.ch, chOf(mezzP), 0], [chOf(pB), crane.ch, 0], [crane.ch, chOf(pO), 1],
  ];
  // the paint line's doors
  const doors = [];
  for (let k = 0; k < DOOR.n; k++) { const pl = add(makeMover(DOOR.half, t => { const d = doorAt(k, t); return { x: d.x, y: d.y, a: 0 }; }, { r: 6, n: 3 })); pl.noDraw = true; doors.push(pl); seams.push([chOf(mezzP), pl.chains[0], 0]); }

  // ---- what grows here: one weed in a crack by the dock door, and the flower
  add(makeStem(420, 0, { height: 150, seed: 2, branches: [{ at: 0.55, ang: -1.0, len: 60 }] }));
  const door = add(makeStem(11790 + OX, OFFICE, { height: 200, seed: 41, flower: 320, goal: true, stiff: 3, branches: [{ at: 0.5, ang: -1.0, len: 70 }] }));

  // ---- drones: prey, in formation over the line
  const F = { kills: 0, base: 0, ord: [] };
  const place = () => F.ord.forEach((b, i) => { const [x, y] = slot(F.base + i); b.hx = x; b.hy = y + (i % 2 ? -44 : 44); });
  for (let i = 0; i < DRONES; i++) { const [x, y] = slot(i), b = makeBug('moth', x, y, { calm: true }); b.draw = (ctx, bb, t) => droneFig(ctx, bb, t); b.drone = true; b.respawn = 1.4; bugs.push(b); F.ord.push(b); }
  place(); F.ord.forEach(b => { b.x = b.hx; b.y = b.hy; });
  const reform = () => { F.kills = 0; F.base = 0; F.ord.forEach(b => { b.out = false; b.alive = true; b.respawnT = 0; b.flash = 0.4; }); place(); F.ord.forEach(b => { b.x = b.hx; b.y = b.hy; }); };
  // and drones on patrol over every crossing: the high way, a chain from one to the next
  const drone = (x, y) => { const b = makeBug('moth', x, y, { calm: true }); b.draw = (ctx, bb, t) => droneFig(ctx, bb, t); b.respawn = 5; bugs.push(b); return b; };
  for (const [x, y] of [[700, -190], [930, -230]]) drone(x, y);                                                   // over the dock's belt
  for (const [x, y] of [[5480, -1800], [5640, -2010]]) drone(x, y);                                               // in the oven's heat
  // over the paint line's doors: something to strike from a door you ride, not a way past them. These are
  // the line's own, on tethers to the rail: struck, one drops you back toward the doors; it does not throw you on
  const tethered = [];
  for (let x = 4660; x < 5900; x += 240) { const b = drone(x, railY(x) - 190); b.docked = true; b.tether = true; tethered.push(b); }
  for (const [x, y] of [[6950, SCAN - 230], [7200, SCAN - 270], [7450, SCAN - 230]]) drone(x, y);                 // over the crates, past the scanner
  for (const [x, y] of [[8360, SCAN - 300], [8600, SCAN - 400], [8840, SCAN - 500]]) drone(x, y);                 // up the stair
  // and the last, docked at its charger on the stair's head: struck, it does not throw you on; you come down
  // there, by the chute, at the reverse belt (drones over the belt carried a chain over all of it, and the copy with you)
  const dock = drone(8985, S2 - 58); dock.docked = true; tethered.push(dock);
  for (const [x, y] of [[11380 + OX, OFFICE - 150], [11560 + OX, OFFICE - 120]]) drone(x, y);                     // in the office
  port.hang({ add, drone });

  const NP = port.checkpoints.length, checkpoints = [...port.checkpoints, [SPAWN - 40, 0], [1560, 0], [4060, -700], [5360, -1200], [6250, SCAN], [8180, SCAN], [8960, S2], [10300, S3], [GAP1 + 90, OFFICE]].map(([x, y]) => ({ x, y }));
  const hints = [
    ...port.hints,
    { x: 330, y: -215, title: 'THE FACTORY', line: 'soon · nobody is here · the floor moves' },
    { x: 760, y: -215, title: 'THE BELT', line: 'it runs, and you with it · walk against it to hold still' },
    { x: 1160, y: -620, title: 'THE ARM', line: 'stand on its plate · it sets you down at the next station' },
    { x: 1700, y: -820, title: 'THE PRESS', line: 'a shadow first · then it comes down · time it, and go' },
    { x: 4330, y: -1380, title: 'THE PAINT LINE', line: 'ride the doors up · when a nozzle flickers red, jump its spray' },
    { x: 5560, y: -1990, title: 'THE OVEN', line: 'hold {jump} in the heat · it lifts open wings' },
    { x: 6420, y: SCAN - 215, title: 'THE SCANNER', line: 'it is only looking' },
    { x: 7150, y: SCAN - 440, title: 'IT COPIED YOU', line: 'it does what you did, three seconds late · it cannot be outrun, only out-thought' },
    { x: 7850, y: SCAN - 860, title: 'THE PRESS', line: 'on its own beat it will not come down on anything · {act} its lever: three seconds, and it does' },
    { x: 9760, y: S2 - 420, title: 'THE REVERSE', line: 'cross the belt · {act} the lever at the top of the stair · while the copy is on the belt' },
    { x: 10520, y: S3 - 430, title: 'THE CRANE', line: 'the plate will not be there twice · whole, it jumps after you · lamed, it falls' },
    { x: 11400 + OX, y: OFFICE - 300, title: 'THE DESIGN OFFICE', line: 'a flower is a door · {up} the stem' },
  ];
  const secrets = [
    { id: 'petal', x: -300, y: BIN - 30, r: 100, title: 'THE REJECT BIN', line: 'among the scrapped copies, one that is finished · and holding it' },
    { id: 'pattern', x: 6040, y: ROOM[2] - 30, r: 120, title: 'THE FIRST ROOM', line: 'a real one, long dead, pinned under glass · the pattern' },
    ...port.secrets,
  ];
  const other = { x: 800, y: -66, t: -1 };

  /* ---- THE COPY. Every tick the mantis is written down: where, which way up, which way
     round, what it stands on. The copy is that, read back BEHIND seconds late. */
  const NREC = 4096, rec = { x: new Float32Array(NREC), y: new Float32Array(NREC), a: new Float32Array(NREC), f: new Int8Array(NREC), tag: new Uint8Array(NREC), air: new Uint8Array(NREC), n: 0 };
  const TAG = { none: 0, belt: 1, plate: 2 };
  const C = { mode: 'off', armed: false, pieces: 0, D: BEHIND, x: 0, y: 0, a: -PI / 2, f: 1, air: 0, ox: 0, oy: 0, t: 0, stun: 0, vy: 0, join: 0, jx: 0, jy: 0, wasDead: false, rx: null, ry: 0, caught: 0, head: 0, said: 0, near: 9 };
  const scan = { t: -1, built: 0 };
  const press = { st: 'shut', t: 0, h: 1, done: false, lever: false }, rev = { t: 0, done: false, ph: 0 };
  // the great press's head: its top is a floor too (it rises with the head)
  press.deck = { x: (BED[0] + BED[1]) / 2, y: pressY(1) - HH };
  { const pl = add(makeMover((BED[1] - BED[0]) / 2 - 4, () => ({ x: press.deck.x, y: press.deck.y, a: 0 }), { r: 6, n: 5 })); pl.noDraw = true; }
  const beltPh = { line: 0 };
  let actWas = false;

  const world = {
    plants, bugs, water: [], checkpoints, hints, ground, goal: door.flowers[0], secrets,
    theme: 'factory', name: 'THE FACTORY', goalName: 'THE DESIGN OFFICE', subtitle: 'it is nearly right',
    spawn: { x: PORT0 + 170, y: -300 }, killY: 900, bounds: { x0: PORT0, x1: END },
    waterAt: () => null,
    inCave: () => false,   // (no hollows here: confine is for the shelf / the press and the gate)
    // the great press, shut (or coming down), is steel across the floor: you go under it only while it is up
    confine(m, px, py) {
      if (m.state === 'dead') return;
      // the gate at the pit's lip: shut while the crane's plate is away (a hop off the lip went into the pit)
      if (crane.gate > 0.5 && m.pos.x > GAP0 - 16 && px <= GAP0 - 16 && m.pos.y > S3 - 320) { m.pos.x = px; m.vel.x = min(0, m.vel.x); }
      // the scanner's bulkhead: through its ring, or not at all
      { const a = px - SCANX, b = m.pos.x - SCANX;
        if (((a <= -BULK && b > -BULK) || (a >= BULK && b < BULK)) && m.pos.y < BULKY && m.pos.y > SCAN - 1700) { m.pos.x = a < 0 ? SCANX - BULK - 0.5 : SCANX + BULK + 0.5; m.vel.x = a < 0 ? min(0, m.vel.x) : max(0, m.vel.x); } }
      const inX = x => x > BED[0] - 26 && x < BED[1] + 26;
      // the great press's frame over its head is steel to the crown: in under the head, or not at all
      if (inX(m.pos.x) && !inX(px) && m.pos.y < pressY(press.h) - HH - 4 && m.pos.y > SCAN - 790) { m.pos.x = px; m.vel.x = px < BED[0] ? min(0, m.vel.x) : max(0, m.vel.x); }
      if (press.h < 0.4) return;
      const top = pressY(press.h) - HH;
      if (inX(m.pos.x) && !inX(px) && m.pos.y > top - 4) { m.pos.x = px; m.vel.x = 0; }
    },
    solidAt(x, y) { if (x < WALLX) return portY(x); if (x > CH0 && x < CH1) return null; if (x > GAP0 && x < GAP1) return null; for (const p of solids) { const t = topOf(p, x); if (t !== null) return t; } return null; },
    // for the tests, and for whoever reads the state
    port, copy: C, rec, scan, press, rev, crane, crane0, arms, binArm, carriers, doors, formation: F, other,
    K: { BEHIND, GO, BED, LEVER1, LEVER2, BELT2, GAP0, GAP1, S2, S3, SCAN, OFFICE, PIT, LINE, PRESSES, PW, PP, MEZZ, ROOM, DOOR, OVEN, COUNT, REVT, CH0, CH1 },
    pressAt, doorAt, jetOn, jetWarn, JETS, JETW, slot, floorY,
    // the oven: rising air over its vents
    liftAt(x, y) {
      if (x < OVEN.x0 || x > OVEN.x1 || y < OVEN.top || y > floorY(x) + 20) return 0;
      return OVEN.heat * min(1, (x - OVEN.x0) / 50, (OVEN.x1 - x) / 50) * min(1, (y - OVEN.top) / 160);
    },
    // the spray: it blows across the paint line, and only what is in the air feels it
    windAir(x, t, y, m) {
      const still = m ? m.vel.x : 0;
      if (y === undefined || x < 4600 || x > 5400) return still;
      for (const j of JETS) if (abs(x - j.x) < JETW && jetOn(j, t) && jetBand(j, y)) return JETV;
      return still;
    },

    update(dt, t, m, fx, inp) {
      const alive = m.state !== 'dead';
      const sch = alive && m.state === 'ground' && m.surf ? m.surf.ch : null;
      const on = pl => !!sch && sch.plant === pl;
      const press1 = !!inp && !!inp.act && !actWas; actWas = !!inp && !!inp.act;
      const struck = ([x, y]) => alive && ((press1 && abs(m.pos.x - x) < 130 && abs(m.pos.y - y) < 120) || (m.strikeT > 0 && m.strikeAt && hypot(m.strikeAt.x - x, m.strikeAt.y - y) < 100));

      if (m.pos.x < SPAWN) port.update(dt, t, m, fx); else port.t = t;

      // ---- belts. What is underfoot runs, and you with it
      rev.t = max(0, rev.t - dt);
      const v2 = rev.t > 0 ? REV * min(1, (REVT - rev.t) / 0.25, rev.t / 0.25) : FWD;
      rev.ph += v2 * dt; beltPh.line += LINEV * dt;
      let tag = TAG.none;
      if (sch && sch.kind === 'ground' && sch.poly !== port.way) {   // (the port sees to its own)
        const x = m.pos.x, fy = m.pos.y + 22; let v = 0;
        if (sch.poly === pA) { for (const b of [REJECT, DOCKB]) if (x > b[0] && x < b[1] && abs(fy - b[2]) < 40) v = b[3]; if (x <= REJECT[0] + 12 && x > REJECT[0] - 110) v = REJECT[3]; }   // (and over its end, down the bin's wall and out onto its floor)
        else if (lineP.includes(sch.poly)) v = LINEV;
        else if (sch.poly === pB && x > BELT2[0] && x < BELT2[1] && abs(fy - S2) < 30) { v = v2; tag = TAG.belt; }
        sch.belt = v;
      }
      // ---- arms and cranes. (The crane's magnet holds whatever comes down on its plate, between
      // its two arms, till it is over the office: a hop on it is still a ride, never a fall into the pit)
      if (on(crane.pl) && crane.st !== 'back') crane.held = true;
      if (crane.st === 'far' || crane.st === 'back' || !alive) crane.held = false;
      // (waiting at the lip, its magnet takes whatever comes over the pit in the air: a hop past the plate is a ride, not a fall)
      if (crane.st === 'home' && alive && m.state === 'air' && m.pos.x > GAP0 + 6 && m.pos.x < GAP0 + 520 && m.pos.y < S3 + 30 && m.pos.y > S3 - 420) crane.held = true;
      for (const c of carriers) {
        const riding = on(c.pl) || (c === crane && c.held && m.state === 'air'); c.onT = riding ? c.onT + dt : 0; c.offT = riding ? 0 : c.offT + dt;
        if (c.st === 'home') { if (c.onT > 0.18) { c.st = 'go'; if (fx) { fx.sfx('grab'); fx.shake(2); } } }
        else if (c.st === 'go') { c.u = min(1, c.u + dt / c.T); if (c.u >= 1) { c.st = 'far'; if (fx && riding) fx.sfx('impact'); } }
        else if (c.st === 'far') { if (c.offT > 0.9) c.st = 'back'; }
        else { c.u = max(0, c.u - dt / (c.T * 0.8)); if (c.u <= 0) c.st = 'home'; }
        c.ch.belt = c.st === 'far' ? c.roll : 0;
      }
      if (on(crane.pl)) tag = TAG.plate;
      crane.gate = clamp((crane.gate ?? 0) + (crane.st === 'home' ? -dt : dt) * 4, 0, 1);
      if (crane.held && alive && m.state === 'air') { const p = crane.at(), h = crane.half - 16; if (abs(m.pos.x - p.x) < 260 && m.pos.y < p.y + 20) { const was = m.pos.x; m.pos.x = clamp(m.pos.x, p.x - h, p.x + h); if (m.pos.x !== was) m.vel.x = crane.st === 'go' ? (crane.bx - crane.ax) / crane.T : 0; if (m.pos.y < p.y - 170) m.vel.y = max(m.vel.y, 60); } }
      // handed on: at the end of a belt or a plate, with the next thing's start beside it
      if (sch && m.blockDir > 0 && m.transferCD <= 0) for (const [from, to, k] of seams) {
        if (sch !== from) continue;
        const n = to.plant.nodes[to.nodes[k]];
        if (abs(n.x - m.pos.x) < 100 && abs(n.y - (m.pos.y + 22)) < 24) { m.setSurface({ ch: to, k, t: 0.08, side: to.oneSided || -1 }, 1, inp ? inp.stick : { x: 0, y: 0 }); break; }
      }
      // (at the mezzanine's end a door is always coming, and at the pit's lip the plate comes
      // back: pushing on there waits for it rather than stepping off into the air)
      if (sch && m.blockDir > 0 && (sch.poly === mezzP || (sch.poly === pB && m.pos.x > GAP0 - 60))) m.edgeT = 0;
      // ---- the paint line: the spray knocks off whoever stands in it (jump it); a door that has reached the end lets go of you
      if (alive && sch && doors.includes(sch.plant)) for (const j of JETS) if (abs(m.pos.x - j.x) < JETW && jetOn(j, t) && jetBand(j, m.pos.y)) {
        m.leaveSurface(); m.vel.x = -240; m.vel.y = -60;
        if (fx) { fx.sfx('release', 300); fx.burst(m.pos.x, m.pos.y, 18, [ORANGE, ORANGEC], 300); fx.text(m.pos.x, m.pos.y - 100, 'SPRAYED OFF', ORANGE, 18); }
        break;
      }
      for (let k = 0; k < doors.length; k++) if (on(doors[k]) && doorAt(k, t).s > DOOR.L - 16) { m.leaveSurface(); m.vel.x = 120; m.vel.y = 0; }
      // ---- the presses on the line
      if (alive) for (const p of PRESSES) if (abs(m.pos.x - p.x) < PW + 10 && m.pos.y < p.y + 6 && m.pos.y > p.y - 150 && pressAt(p, t).h > 0.7) { m.die('press'); if (fx) { fx.shake(10); fx.sfx('impact'); } }
      if (fx) for (const p of PRESSES) { const u = ((t + p.off) % PP) * 2.4 / PP; if (u >= 2 && u - dt * 2.4 / PP < 2 && abs(m.pos.x - p.x) < 900) { fx.sfx('impact'); if (abs(m.pos.x - p.x) < 350) fx.shake(3); } }

      // ---- drones: after each kill the formation closes up, moves on a place, changes over
      for (const b of F.ord) if (!b.alive && !b.out) {
        b.out = true; F.kills++; F.ord.splice(F.ord.indexOf(b), 1); F.ord.push(b);
        if (F.base + DRONES < SLOTS) { F.base++; b.out = false; b.respawnT = 1.2; } else b.respawnT = 1e9;
        place(); if (b.respawnT < 100) { b.out = false; } break;
      }
      for (const b of F.ord) if (b.out && b.alive) b.out = false;
      // the docked drone: held on its charger; struck, it drops you there, it does not throw you on
      // (and those on the paint line's tethers)
      for (const b of tethered) {
        if (b.alive) { b.x = b.hx + (b === dock ? 0 : sin(t * 1.3 + b.hx) * 14); b.y = b.hy + sin(t * 3 + b.hx) * 3; b.vx = b.vy = 0; }
        else if (b.was && m.state === 'air') { m.vel.y = min(m.vel.y, -240); tethered.hold = 0.5; }
        b.was = b.alive;
      }
      if (tethered.hold > 0) { tethered.hold -= dt; if (m.state === 'air') m.vel.x = clamp(m.vel.x, -60, 60); else tethered.hold = 0; }
      if (F.kills && alive && m.state === 'ground' && (m.pos.x < 1400 || m.pos.x > 4600)) reform();

      // ---- the other mantis: seen once, from the dock, leaving
      if (other.t < 0 && alive && fx && m.pos.x > 420) other.t = 0;
      if (other.t >= 0 && other.t < 20) other.t += dt;

      // ---- the scanner
      if (scan.t < 0 && alive && m.pos.x > 6240 && m.pos.x < GO && m.pos.y > SCAN - 300) { scan.t = 0; if (fx) fx.sfx('checkpoint'); }
      if (scan.t >= 0) { scan.t += dt; scan.built = min(1, scan.t / 2.2); }

      /* ---- THE COPY */
      // a death: it is taken up, and set down again behind whoever comes back
      if (!alive && !C.wasDead) { if (C.mode !== 'stopped') { C.mode = 'off'; C.armed = false; } press.st = 'shut'; press.t = 0; press.lever = false; press.lastLever = false; rev.t = 0; }
      if (alive && C.wasDead) { C.rx = m.pos.x; C.ry = m.pos.y; }
      C.wasDead = !alive;
      if (alive && !C.armed && C.mode !== 'stopped' && m.pos.x > GO && m.pos.y < SCAN + 200 && (C.rx === null || hypot(m.pos.x - C.rx, m.pos.y - C.ry) > 70)) {
        C.armed = true; C.mode = 'set'; rec.n = 0; C.D = BEHIND + 1.3 * min(2, C.pieces); C.ox = m.pos.x; C.oy = m.pos.y; C.rx = null; C.t = 0; C.join = 0; C.ran = 0;
        if (fx && !C.said) { C.said = 1; fx.sfx('boom', 0.5); fx.shake(5); fx.text(m.pos.x, m.pos.y - 130, 'IT COPIED YOU', ORANGE, 28); }
      }
      if (C.armed && alive) {
        const i = rec.n % NREC; rec.x[i] = m.pos.x; rec.y[i] = m.pos.y; rec.a[i] = m.upA; rec.f[i] = m.fx > 0 ? 1 : -1; rec.tag[i] = tag; rec.air[i] = m.state === 'ground' ? 0 : 1; rec.n++;
        C.t += dt;
        const lag = () => rec.n - 1 - Math.round(C.D * 120);
        const read = () => { const j = lag() % NREC; C.x = rec.x[j]; C.y = rec.y[j]; C.a = rec.a[j]; C.f = rec.f[j]; C.air = rec.air[j]; return rec.tag[j]; };
        // caught: back to the scanner (and the stations past it save again); every WEAR catches it loses a leg on you
        const caught = () => {
          C.caught++; C.wear = (C.wear || 0) + 1; const worn = C.pieces === 0 && C.wear >= WEAR; if (worn) C.pieces = 1;
          m.die('copy'); world.checkpoint = checkpoints[NP + 4]; for (let k = NP + 5; k < checkpoints.length; k++) checkpoints[k].reached = false;
          if (fx) { fx.shake(8); fx.text(m.pos.x, m.pos.y - 110, 'IT CAUGHT YOU', RED, 22); if (worn) fx.text(m.pos.x, m.pos.y - 84, 'and it broke a leg on you', ORANGEC, 15); }
        };
        const hit = (why) => {
          C.pieces = min(2, C.pieces + 1); C.mode = 'stun'; C.stun = 1.3; C.why = why;
          if (fx) { fx.sfx('boom', 0.7); fx.sfx('impact'); fx.shake(9); fx.burst(C.x, C.y, 26, [ORANGE, '#ffffff', STEEL], 420); fx.ring(C.x, C.y, ORANGE, 150); const tx = why === 'press' ? (BED[0] + BED[1]) / 2 : C.x + (m.pos.x > C.x ? 150 : -150), ty = why === 'press' ? SCAN - 320 : C.y - 110; fx.text(tx, ty, C.pieces === 1 ? 'IT LIMPS' : 'IT CRAWLS', ORANGE, 22); }
        };
        if (C.mode === 'set') { if (lag() >= 0) { C.mode = 'run'; read(); } }
        else if (C.mode === 'run') {
          let tg = read();
          // the press shut on its own beat is steel across the way: it waits at its face, as you did (its tape stops)
          if (press.h > 0.6 && !press.lastLever && C.x > BED[0] - 10 && C.x < BED[1] + 10 && C.y > pressY(press.h) - HH - 10 && C.y < SCAN + 10) { C.D += dt; tg = read(); }
          if (C.join > 0) { C.join = max(0, C.join - dt); const u = ss(C.join / 0.5); C.x = lerp(C.x, C.jx, u); C.y = lerp(C.y, C.jy, u); }
          // whole, and through the press: it reads you faster than you ran, and closes
          else if (C.pieces === 0 && C.x > BED[1] + 30) { C.D = max(0.05, C.D - (GAIN + CATCHUP * max(0, C.D - BEHIND)) * dt); if (!C.ran) { C.ran = 1; if (fx) { fx.sfx('roar'); fx.text(C.x + 150, C.y - 110, 'IT RUNS', RED, 22); } } }
          // 1: under the great press as it comes down
          if (press.h > 0.6 && press.lastLever && !press.done && C.x > BED[0] - 10 && C.x < BED[1] + 10 && C.y > pressY(press.h) - HH - 10) { press.done = true; hit('press'); }
          // 2: on the belt while it runs back: it walks as you walked, and the belt takes it
          else if (tg === TAG.belt && rev.t > 0.3 && !rev.done) { C.mode = 'slip'; C.y = S2 - 30; C.a = -PI / 2; if (fx) fx.sfx('release', 200); }
          // 3: stepping onto a plate that has gone
          // (lame, it falls; whole, it makes the jump: at you)
          else if (tg === TAG.plate) { const p = crane.at(); if (abs(p.x - C.x) > 110 || abs(p.y - 22 - C.y) > 60) { if (C.pieces >= 1) { C.mode = 'drop'; C.vy = 0; if (fx) fx.sfx('whiff'); } else { C.mode = 'pounce'; C.px0 = C.x; C.py0 = C.y; C.pt = 0; if (fx) { fx.sfx('roar'); fx.text(C.x + 120, C.y - 120, 'IT JUMPS', RED, 24); } } } }
          // and it hurts to touch
          if (C.mode === 'run' && C.join <= 0 && hypot(C.x - m.pos.x, C.y - m.pos.y) < 36) caught();
        }
        else if (C.mode === 'pounce') {
          C.pt += dt; const u = min(1, C.pt / POUNCE);
          C.x = lerp(C.px0, m.pos.x, u); C.y = lerp(C.py0, m.pos.y, u) - sin(u * PI) * 170; C.f = m.pos.x > C.px0 ? 1 : -1; C.a = -PI / 2 + C.f * 0.6 * sin(u * PI); C.air = 1;
          if (u >= 1) caught();
        }
        else if (C.mode === 'slip') {
          C.D += dt; C.x += REV * 1.15 * dt; C.f = 1;
          if (C.x < CH1 - 6) { C.mode = 'chute'; C.vy = 0; }
        }
        else if (C.mode === 'chute') {
          C.D += dt; C.vy += 2200 * dt; C.y += C.vy * dt; C.x -= 60 * dt; C.a -= 5 * dt;
          if (C.y > S2 + 120) { rev.done = true; hit('belt'); }
        }
        else if (C.mode === 'stun') {
          C.D += dt; C.stun -= dt;
          if (C.stun <= 0) { C.D = min(C.D, BEHIND + 1.3 * C.pieces); C.jx = C.x; C.jy = C.y; C.join = 0.5; C.mode = 'run'; }
        }
        else if (C.mode === 'drop') {
          // nothing under it: down into the pit, and that is the end of it
          C.vy += 2200 * dt; C.y += C.vy * dt; C.a += (C.x > GAP0 + 150 ? 1 : -1) * 2.2 * dt;
          if (C.y >= PIT - 18) {
            C.y = PIT - 18; C.a = -PI / 2; C.mode = 'stopped'; C.armed = false; C.pieces = 3; C.x = clamp(C.x, GAP0 + 240, GAP1 - 130);
            if (fx) { fx.sfx('boom', 1); fx.shake(14); fx.burst(C.x, C.y, 40, [ORANGE, '#ffffff', STEEL], 520); fx.ring(C.x, C.y, WHITE, 240); fx.text(C.x, C.y - 130, 'IT STOPPED', WHITE, 28); }
          }
        }
        C.near = C.mode === 'run' ? hypot(C.x - m.pos.x, C.y - m.pos.y) : 999;
      }
      // stopped, it looks up at the flower when you come to it
      C.head += ((C.mode === 'stopped' && m.pos.x > GAP1 + 250 ? 1 : 0) - C.head) * min(1, dt * 1.6);

      // ---- the great press: its lever, three seconds, down
      press.t += dt;
      if (struck(LEVER1) && !(press.st === 'open' && press.lever)) {
        press.t = press.st === 'open' ? min(press.t, 0.35) : press.st === 'slam' ? 0.35 * (1 - press.h) : 0; press.st = 'open'; press.lever = true;
        if (fx) { fx.sfx('grab'); fx.sfx('release', 260); fx.ring(LEVER1[0], LEVER1[1], ORANGE, 90); }
      }
      if (press.st === 'shut') { if (press.t > SHUTT) { press.st = 'open'; press.t = 0; press.lever = false; press.lastLever = false; if (fx && abs(m.pos.x - BED[0]) < 1400) fx.sfx('release', 200); } }
      else if (press.st === 'open') {
        const dur = press.lever ? OPENL : OPENN;
        if (fx && press.lever && floor(press.t * COUNT / dur) !== floor((press.t - dt) * COUNT / dur)) fx.sfx('rebound', 500 + 200 * floor(press.t * COUNT / dur));
        // (on its own beat its light curtain holds it while anything is under it: only the lever overrides that)
        const under = (x, y) => x > BED[0] - 30 && x < BED[1] + 30 && y > pressY(press.h) - 40 && y < SCAN + 10;
        press.guard = !press.lever && press.t >= dur && ((alive && under(m.pos.x, m.pos.y)) || (C.armed && C.mode !== 'set' && C.mode !== 'stopped' && under(C.x, C.y)));
        if (press.t >= dur && !press.guard) { press.st = 'slam'; press.t = 0; press.lastLever = press.lever; if (fx && abs(m.pos.x - BED[0]) < 1400) { fx.sfx('boom', 0.9); fx.shake(12); } }
      } else if (press.t > 0.35) { press.st = 'shut'; press.t = 0; press.lever = false; }
      press.h = press.st === 'shut' ? 1 : press.st === 'open' ? 1 - ss(press.t / 0.35) : ss(press.t / 0.1);
      press.deck.y = pressY(press.h) - HH;
      if (alive && press.h > 0.6 && m.pos.x > BED[0] - 6 && m.pos.x < BED[1] + 6 && m.pos.y > pressY(press.h) - HH + 30 && m.pos.y < SCAN + 10) m.die('press');
      // ---- the reverse
      if (rev.t <= 0 && struck(LEVER2)) { rev.t = REVT; if (fx) { fx.sfx('grab'); fx.sfx('release', 160); fx.ring(LEVER2[0], LEVER2[1], ORANGE, 90); } }
      // ---- the scrap chute, and the pit under the crane
      if (alive && ((m.pos.x > CH0 + 4 && m.pos.x < CH1 - 4 && m.pos.y > S2 + 60) || (m.pos.x > GAP0 + 4 && m.pos.x < GAP1 - 4 && m.pos.y > PIT - 40))) m.die('fall');
    },
    music(m) {
      if (m.pos.x < WALLX) return 'factoryport';
      if (C.mode === 'stopped') return 'stopped';
      if (C.armed || (scan.t >= 0 && m.pos.x > 6300)) return 'copy';
      return null;
    },
    // the copy and you both in the picture, as far apart as you have got
    frame(m) {
      if (m.pos.x < WALLX) return port.frame(m);
      if (C.armed && C.mode !== 'off') {
        const cx = C.mode === 'set' ? C.ox : C.x, cy = C.mode === 'set' ? C.oy : C.y;
        const span = clamp(abs(m.pos.x - cx), 0, 1300), dy = clamp(cy - m.pos.y, -400, 400), sg = m.pos.x > cx ? 1 : -1;
        return { zoom: clamp(720 / (span + 430), 0.48, 0.82), ax: m.pos.x - sg * span * 0.5, ay: m.pos.y + dy * 0.5 - 40, k: 0.85 };
      }
      if (C.mode === 'stopped' && m.pos.x > GAP0 + 300 && m.pos.y < OFFICE + 80) {
        // the end: the office, its flower, and below, in the pit, what stopped, looking up at it
        const fx0 = 11790 + OX, x0 = min(C.x, m.pos.x) - 120, x1 = max(fx0, m.pos.x) + 160, y0 = OFFICE - 330, y1 = C.y + 90;
        return { zoom: clamp(min(1100 / (x1 - x0), 620 / (y1 - y0)) * 0.42, 0.3, 0.7), ax: (x0 + x1) / 2, ay: (y0 + y1) / 2, k: 0.9, ease: 1.6 };
      }
      if (m.pos.x > 6250 && m.pos.x < GAP1 && m.pos.y < SCAN + 100) return { zoom: 0.82 };
      if (m.pos.x < -40 && m.pos.y > 40) return { zoom: 0.95, ax: -200, ay: BIN - 130, k: 0.9 };   // in the bin: all of it
      if (m.pos.x > 1500 && m.pos.x < 6200) return { zoom: 0.86 };
      return null;
    },

    /* ------------------------------------------------------------ what it draws */
    // the roof's lights, far overhead: long strips, going away
    drawSky(R, G, Wd, Ht) {
      const ctx = R.ctx, cx = R.cam ? R.cam.x : 0;
      drawPortSky(R, Wd, Ht); if (cx < -1300) return;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let r = 0; r < 5; r++) {
        const y = Ht * (0.06 + r * 0.075), w = Wd * (0.05 + r * 0.02), gap = w * 2.4, off = -((cx * (0.02 + r * 0.012)) % gap);
        ctx.fillStyle = `rgba(214,236,255,${0.05 + r * 0.03})`;
        for (let x = off - gap; x < Wd + gap; x += gap) ctx.fillRect(x, y, w, 2 + r * 0.8);
      }
      ctx.restore();
    },
    drawBack(R, G, v) {
      const ctx = R.ctx, t = R.t;
      drawPortBack(R, v, port); if (v.x1 < -900) return;
      // -- the hall's bones: columns, and a beam over each bay, all the way along
      {
        const col = P2(), x0 = max(-400, floor(v.x0 / 620) * 620), x1 = min(END, v.x1);
        for (let x = x0; x < x1; x += 620) { const fy = floorY(x); if (fy - 900 > v.y1 || fy < v.y0) continue; col.rect(x - 9, fy - 900, 18, 900); line(col, x - 9, fy - 620, x + 60, fy - 700); line(col, x + 9, fy - 620, x - 60, fy - 700); line(col, x - 300, fy - 700, x + 320, fy - 700); }
        ctx.fillStyle = 'rgba(10,18,30,0.5)'; ctx.fill(col); soft(ctx, col, STEEL, 1.1, 0.16);
        // a strip light in every bay, and the white it throws down
        const lamp = P2(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(214,236,255,0.03)';
        for (let x = x0 - 310; x < x1 + 310; x += 620) { const fy = floorY(x); if (fy - 700 > v.y1 || fy < v.y0) continue; line(lamp, x - 90, fy - 690, x + 90, fy - 690); ctx.fill(poly([[x - 90, fy - 690], [x + 90, fy - 690], [x + 330, fy], [x - 330, fy]])); }
        ctx.globalCompositeOperation = 'source-over'; glow(ctx, lamp, WHITE, '#ffffff', 2.4, 0.9);
      }
      // -- the dock: its doors, the bin, the other mantis up on the gantry
      if (seen(v, -450, 1500)) {
        const w = P2(); for (const x of [150, 640, 1130]) { const up = x === 640 ? 3 : 6; w.rect(x, -310, 330, 310 * up / 6); for (let q = 1; q < up; q++) line(w, x, -310 * q / 6, x + 330, -310 * q / 6); }
        ctx.fillStyle = 'rgba(8,14,24,0.6)'; ctx.fill(w); soft(ctx, w, STEEL, 1.2, 0.22);
        const nums = P2(); [150, 640, 1130].forEach((x, i) => { nums.rect(x + 140, -372, 50, 40); for (let q = 0; q <= i; q++) line(nums, x + 152 + q * 12, -362, x + 152 + q * 12, -342); });
        soft(ctx, nums, ORANGE, 1.6, 0.6);
        // a catwalk in the open dock door, and on it the other mantis by its flower (grown through a seam in the steel)
        const o = other, u = o.t < 0 ? 0 : o.t, gone = ss((u - 2.2) / 1.1), shut = ss((u - 3.3) / 1.2);
        const gw = P2(); line(gw, 716, o.y, 944, o.y); line(gw, 716, o.y + 8, 944, o.y + 8); for (let x = 716; x < 944; x += 38) line(gw, x, o.y + 8, x + 19, o.y, x + 38, o.y + 8); for (const x of [730, 930]) line(gw, x, o.y + 8, x, 0);
        soft(ctx, gw, STEEL, 1.2, 0.32);
        const fx0 = o.x + 46, fy0 = o.y - 60, st = P2(); line(st, fx0, o.y, fx0 - 3, o.y - 30, fx0, fy0); soft(ctx, st, '#8dffb0', 1.4, 0.6 * (1 - 0.5 * shut));
        flowerFig(ctx, fx0, fy0, 22, 1 - shut, PINK, t);
        if (gone < 1) { const step = ss((u - 1.9) / 1.2); drawOther(ctx, o.x - 22 + step * 58, o.y - step * 32, 0.8 * (1 - 0.6 * gone), 1 - 2 * ss((u - 0.2) / 0.5) + 2 * ss((u - 1.5) / 0.5), gone); }
        // the bin: REJECT, and what is in it
        const bn = P2(); bn.rect(-420, 20, 360, BIN - 20); ctx.fillStyle = 'rgba(4,8,14,0.55)'; ctx.fill(bn);
        const lb = P2(); lb.rect(-330, -150, 190, 54); for (let q = 0; q < 6; q++) line(lb, -316 + q * 30, -108, -300 + q * 30, -138); soft(ctx, lb, RED, 1.6, 0.55);
        const ar = P2(); line(ar, -100, -200, -230, -200, -230, -110); line(ar, -244, -128, -230, -108, -216, -128); soft(ctx, ar, RED, 2, 0.5);
        // scrapped copies, heaped; and one whole, sitting up, with the petal in its arms
        ctx.save(); const bc = P2(); bc.rect(-416, BIN - 220, 354, 222); ctx.clip(bc);   // (inside the bin's walls: nothing pokes through them)
        for (let k = 0; k < 5; k++) { const x = [-400, -370, -236, -196, -160][k]; ctx.save(); steelMantis(ctx, x + 40, BIN - 16 - hash(k + 7) * 14, -PI / 2 + (hash(k + 3) - 0.5) * 2.4, k % 2 ? 1 : -1, 1 + (k % 2), 0, { still: true, dead: true, alpha: 0.5 }); ctx.restore(); }
        ctx.restore();
        steelMantis(ctx, -300, BIN - 28, -PI / 2 - 0.5, 1, 0, 0, { still: true, alpha: 0.95, head: secrets[0].found ? 1 : 0 });
        if (!secrets[0].found) { const pt = ell(-262, BIN - 64 + sin(t * 2) * 2, 7, 12, 6, 0.5); ctx.fillStyle = 'rgba(255,122,224,0.55)'; ctx.fill(pt); glow(ctx, pt, PINK, '#fff0fb', 1, 0.9 + 0.1 * sin(t * 4)); }
      }
      // -- the line's back wall: the pattern sheet. A mantis, and its arm drawn folding the wrong way
      if (seen(v, 2100, 2700)) {
        ctx.save(); ctx.translate(2340, -850);
        const sh = P2(); sh.rect(-170, -120, 340, 240); ctx.fillStyle = 'rgba(120,180,255,0.07)'; ctx.fill(sh); soft(ctx, sh, STEEL, 1.4, 0.5);
        const gr = P2(); for (let q = -150; q <= 150; q += 30) { line(gr, q, -120, q, 120); if (abs(q) <= 120) line(gr, -170, q, 170, q); } soft(ctx, gr, STEEL, 0.7, 0.12);
        const a = P2(); mantisFig(a, -90, 86, 2.1, 1, 1, false); soft(ctx, a, '#b8ffd0', 1.5, 0.55);
        const b = P2(); mantisFig(b, 70, 86, 2.1, 1, 1, true); soft(ctx, b, ORANGE, 1.7, 0.9);
        const ok = P2(); line(ok, -20, -6, 8, -6); line(ok, -2, -16, 10, -6, -2, 4); ok.moveTo(130, -34); ok.arc(104, -34, 26, 0, TAU); soft(ctx, ok, ORANGE, 1.5, 0.7);
        const lbl = P2(); line(lbl, -150, 100, -40, 100); line(lbl, 20, 100, 150, 100); line(lbl, 20, 108, 96, 108); soft(ctx, lbl, STEEL, 1.2, 0.5);
        ctx.restore();
      }
      // -- the presses' frames on the line
      for (const p of PRESSES) if (seen(v, p.x - 140, p.x + 140)) { const fr = P2(); for (const s of [-1, 1]) fr.rect(p.x + s * (PW + 22) - 9, p.y - PH - 150, 18, PH + 150); fr.rect(p.x - PW - 40, p.y - PH - 170, PW * 2 + 80, 40); ctx.fillStyle = 'rgba(12,22,36,0.9)'; ctx.fill(fr); soft(ctx, fr, STEEL, 1.2, 0.4); }
      // -- the paint shop: booths, the spray's nozzles; the oven: its mouth and its glow
      if (seen(v, 4000, 6250)) {
        const bo = P2(); for (const j of JETS) { const y = railY(j.x); bo.rect(j.x + JETW + 60, y - 280, 70, 430); line(bo, j.x + JETW + 60, y - 60, j.x + JETW + 20, y - 46, j.x + JETW + 20, y - 4, j.x + JETW + 60, y + 10); }
        ctx.fillStyle = 'rgba(12,22,36,0.85)'; ctx.fill(bo); soft(ctx, bo, STEEL, 1.2, 0.4);
        const ov = P2(); ov.rect(OVEN.x0 - 40, -2360, OVEN.x1 - OVEN.x0 + 80, 1160);
        const g = ctx.createLinearGradient(0, -1200, 0, -2360); g.addColorStop(0, 'rgba(255,110,30,0.2)'); g.addColorStop(1, 'rgba(255,110,30,0.02)');
        ctx.fillStyle = g; ctx.fill(ov); soft(ctx, ov, ORANGE, 1.4, 0.3);
        // its elements: glowing tubes lying along each tread, on short brackets (not teeth)
        const coil = P2(), brk = P2();
        for (const [a, b] of [[OVEN.x0, ST3[0]], [ST3[0], ST3[0] + ST3[1]], [ST3[0] + ST3[1], OVEN.x1]]) {
          const fy = floorY((a + b) / 2), x0 = a + 22, x1 = b - 22; if (x1 - x0 < 40) continue;
          for (const dy of [14, 24]) { coil.moveTo(x0, fy - dy - 3); coil.lineTo(x1, fy - dy - 3); coil.arc(x1, fy - dy, 3, -PI / 2, PI / 2); coil.lineTo(x0, fy - dy + 3); coil.arc(x0, fy - dy, 3, PI / 2, PI * 1.5); }
          for (let x = x0 + 10; x < x1; x += 60) line(brk, x, fy, x, fy - 27);
        }
        soft(ctx, brk, STEEL, 1.2, 0.45);
        glow(ctx, coil, '#ff5a1e', '#ffd0a0', 1.3, 0.7 + 0.2 * sin(t * 3));
        // the heat itself, going up
        const hz = P2(); for (let k = 0; k < 14; k++) { const x = OVEN.x0 + 20 + hash(k) * (OVEN.x1 - OVEN.x0 - 40), y = -1240 - ((t * (90 + hash(k + 5) * 80) + hash(k + 9) * 1000) % 1060); line(hz, x + sin(t * 2 + k) * 8, y, x + sin(t * 2 + k + 1) * 8, y - 40); }
        soft(ctx, hz, '#ffb070', 1.5, 0.3);
        // the first room, over it: a lit window to steer for
        const [x0, x1, y] = ROOM, rm = P2(); rm.rect(x0 - 10, y - 230, x1 - x0 + 20, 230); ctx.fillStyle = 'rgba(40,26,10,0.7)'; ctx.fill(rm); soft(ctx, rm, '#ffd27a', 1.4, 0.5);
        // under glass: a real one, pinned
        const cs = P2(); cs.rect(x0 + 80, y - 150, 130, 96); ctx.fillStyle = 'rgba(255,230,170,0.1)'; ctx.fill(cs); soft(ctx, cs, '#ffe6b0', 1.3, 0.7);
        const rl = P2(); mantisFig(rl, x0 + 140, y - 66, 1.1, 1, 1); soft(ctx, rl, '#c8e08a', 1.4, 0.8);
        const pin = P2(); for (const [px, py] of [[x0 + 134, y - 92], [x0 + 118, y - 78], [x0 + 150, y - 128]]) { pin.moveTo(px + 2, py); pin.arc(px, py, 2, 0, TAU); } ctx.fillStyle = '#fff'; ctx.fill(pin);
        const tg = P2(); line(tg, x0 + 92, y - 40, x0 + 198, y - 40); line(tg, x0 + 92, y - 30, x0 + 150, y - 30); soft(ctx, tg, '#ffe6b0', 1, 0.5);
      }
      // -- the scanner's far side: the cradle where they build it
      if (seen(v, 6150, 7000)) {
        const cx = 6700, cy = SCAN - 250, u = scan.built, cr = P2();
        cr.rect(cx - 110, cy, 220, 14); line(cr, cx - 90, cy + 14, cx - 90, SCAN); line(cr, cx + 90, cy + 14, cx + 90, SCAN);
        ctx.fillStyle = 'rgba(12,22,36,0.9)'; ctx.fill(cr); soft(ctx, cr, STEEL, 1.3, 0.5);
        if (scan.t >= 0 && !C.said) {
          // it comes together piece by piece: abdomen, thorax, head, legs, arms
          ctx.save(); const cl = P2(); cl.rect(cx - 110, cy - 110, 220 * min(1, u * 1.1), 112); ctx.clip(cl);
          steelMantis(ctx, cx + 20, cy - 26, -PI / 2, 1, 0, 0, { still: true, alpha: 0.5 + 0.5 * u }); ctx.restore();
          const wl = P2(), wx = cx - 110 + 220 * min(1, u * 1.1); if (u < 0.92) for (let k = 0; k < 4; k++) { const an = hash(floor(t * 24) + k) * TAU; line(wl, wx, cy - 40, wx + cos(an) * 18, cy - 40 + sin(an) * 18); } glow(ctx, wl, '#ffd27a', '#ffffff', 1, 0.9);
          for (const s of [-1, 1]) { const ar = P2(); line(ar, cx + s * 190, cy - 300, cx + s * 150, cy - 170 + sin(t * 5 + s) * 14, wx + s * 8, cy - 46); glow(ctx, ar, ORANGE, ORANGEC, 1.4, 0.8); }
        }
      }
      // -- the great press: its frame
      if (seen(v, BED[0] - 100, BED[1] + 100)) { const fr = P2(); for (const x of [BED[0] - 40, BED[1] + 14]) fr.rect(x, SCAN - 740, 26, 740); fr.rect(BED[0] - 60, SCAN - 780, BED[1] - BED[0] + 120, 54); ctx.fillStyle = 'rgba(12,22,36,0.92)'; ctx.fill(fr); soft(ctx, fr, STEEL, 1.4, 0.5); }
      // -- the scrap chute and what turns in it
      if (seen(v, CH0 - 60, CH1 + 60)) {
        const ch = P2(); ch.rect(CH0, S2, CH1 - CH0, 400); ctx.fillStyle = 'rgba(2,4,8,0.85)'; ctx.fill(ch);
        const tee = P2(); for (const [x, d] of [[CH0 + 26, 1], [CH1 - 26, -1]]) for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + t * 3 * d; line(tee, x + cos(a) * 14, S2 + 150 + sin(a) * 14, x + cos(a + 0.2) * 30, S2 + 150 + sin(a + 0.2) * 30); tee.moveTo(x + 14, S2 + 150); tee.arc(x, S2 + 150, 14, 0, TAU); }
        glow(ctx, tee, RED, '#ffd0c0', 1.3, 0.8);
      }
      // -- the pit under the crane: its floor, the scrap on it
      if (seen(v, GAP0 - 40, GAP1 + 40)) {
        // a shaft with steel walls and a floor, and solid under the floor (it was a see-through box over the far works)
        const pt = P2(); pt.rect(GAP0, S3, GAP1 - GAP0, PIT - S3); ctx.fillStyle = '#03070e'; ctx.fill(pt);
        const gd = P2(); gd.rect(GAP0 - 2, PIT, GAP1 - GAP0 + 4, 3000); ctx.fillStyle = '#0a1422'; ctx.fill(gd);
        const wl = P2(); for (let y = S3 + 60; y < PIT; y += 120) { line(wl, GAP0, y, GAP0 + 18, y); line(wl, GAP1 - 18, y + 60, GAP1, y + 60); } line(wl, GAP0, S3, GAP0, PIT); soft(ctx, wl, STEEL, 1.2, 0.3);
        // the floor, and the scrap on it: broken plates, lying about
        const fl = P2(); line(fl, GAP0, PIT, GAP1, PIT); soft(ctx, fl, '#a8d4ff', 1.6, 0.6);
        const sc = P2(); for (let x = GAP0 + 40; x < GAP1 - 60; x += 110) { const w = 40 + hash(x) * 40, a = (hash(x + 3) - 0.5) * 0.5, h = 9; const c = cos(a), sn = sin(a), cx = x + hash(x + 7) * 40, cy = PIT - 6 - abs(sn) * w * 0.5; const q = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([u, v2]) => [cx + u * c - v2 * sn, cy + u * sn + v2 * c]); line(sc, ...q.flat(), q[0][0], q[0][1]); }
        ctx.fillStyle = 'rgba(20,32,50,0.95)'; ctx.fill(sc); soft(ctx, sc, STEEL, 1.1, 0.4);
      }
      // -- the gate at the pit's lip: a striped panel that rises while the plate is away
      if (seen(v, GAP0 - 60, GAP0 + 40)) {
        const g = crane.gate ?? 0, h = 300 * g, gx = GAP0 - 26, gp = P2(); gp.rect(gx - 4, S3 - 330, 8, 330); gp.rect(gx + 22, S3 - 330, 8, 330);
        ctx.fillStyle = '#0c1626'; ctx.fill(gp); soft(ctx, gp, STEEL, 1.2, 0.6);
        if (h > 2) { const pn = P2(); pn.rect(gx + 2, S3 - h, 22, h); ctx.fillStyle = 'rgba(40,14,10,0.9)'; ctx.fill(pn); const st = P2(); for (let y = S3 - 8; y > S3 - h; y -= 28) line(st, gx + 2, y, gx + 24, y - 14); soft(ctx, st, RED, 3, 0.8); soft(ctx, pn, '#ffd0c0', 1.2, 0.7); }
        const lamp = P2(); lamp.arc(gx + 13, S3 - 344, 7, 0, TAU); ctx.fillStyle = g > 0.5 ? RED : GREEN; ctx.fill(lamp);
      }
      // -- the design office: desks, drawings, the one screen
      if (seen(v, GAP1 - 40, END + 40)) {
        const rm = P2(); rm.rect(GAP1, OFFICE - 560, END - GAP1, 560); ctx.fillStyle = 'rgba(2,4,9,0.72)'; ctx.fill(rm);
        const ds = P2(); for (const x of [11330 + OX, 11560 + OX, 11930 + OX]) { line(ds, x - 70, OFFICE - 62, x + 70, OFFICE - 62); line(ds, x - 60, OFFICE - 62, x - 60, OFFICE); line(ds, x + 60, OFFICE - 62, x + 60, OFFICE); line(ds, x - 30, OFFICE - 62, x - 16, OFFICE - 120, x + 40, OFFICE - 120); }
        soft(ctx, ds, STEEL, 1.3, 0.3);
        for (let k = 0; k < 4; k++) { const x = 11300 + OX + k * 200, y = OFFICE - 330 - (k % 2) * 40, dr = P2(); dr.rect(x - 50, y - 60, 100, 120); soft(ctx, dr, STEEL, 1, 0.22); const q = P2(); mantisFig(q, x - 6, y + 40, 1.0, 1, 1, k !== 3); soft(ctx, q, k === 3 ? '#b8ffd0' : STEEL, 1.1, k === 3 ? 0.6 : 0.3); }
        // the screen: what it has been trying to draw all along
        const sx = 11560 + OX, sy = OFFICE - 150, sc = P2(); sc.rect(sx - 64, sy - 46, 128, 86);
        ctx.fillStyle = 'rgba(120,220,255,0.14)'; ctx.fill(sc); glow(ctx, sc, '#8ad8ff', '#ffffff', 1.2, 0.8 + 0.1 * sin(t * 7));
        flowerFig(ctx, sx, sy - 4, 22, 0.6 + 0.4 * sin(t * 0.8), '#8ad8ff', t * 0.4);
        ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(120,220,255,0.035)'; ctx.fill(poly([[sx - 64, sy + 40], [sx + 64, sy + 40], [sx + 330, OFFICE], [sx - 330, OFFICE]])); ctx.globalCompositeOperation = 'source-over';
        // the crack it grew from
        const ck = P2(); line(ck, 11740 + OX, OFFICE + 2, 11766 + OX, OFFICE + 9, 11790 + OX, OFFICE + 1, 11812 + OX, OFFICE + 10, 11846 + OX, OFFICE + 3); soft(ctx, ck, '#8dffb0', 1.5, 0.6);
      }
    },

    drawMid(R, G, v) {
      const ctx = R.ctx, t = R.t;
      drawPortMid(R, v, port); if (v.x1 < -900) return;
      // what failed, going back to the bin
      if (seen(v, -80, 160)) for (let k = 0; k < 2; k++) { const x = 130 - ((t * 150 + k * 110) % 190), sc = P2(); line(sc, x - 12, -3, x - 4, -16, x + 10, -12, x + 14, -3, x - 12, -3); ctx.fillStyle = 'rgba(20,32,50,0.9)'; ctx.fill(sc); soft(ctx, sc, STEEL, 1.2, 0.7); }
      // -- a crate comes down the dock's belt and an arm sets it on the stack: over and over
      if (seen(v, 900, 1320)) {
        const u = (t / 4) % 1, bx = 1130, by = -70, up = u < 0.25 ? 0 : u < 0.55 ? ss((u - 0.25) / 0.3) : u < 0.7 ? 1 : 1 - ss((u - 0.7) / 0.3);
        const px = lerp(1010, 1235, up), py = lerp(-46, -150, up) - sin(up * PI) * 70;
        const stack = P2(); for (const [x, y] of [[1200, -44], [1250, -44], [1225, -88]]) stack.rect(x, y, 44, 44);
        ctx.fillStyle = 'rgba(30,22,10,0.9)'; ctx.fill(stack); soft(ctx, stack, ORANGE, 1.2, 0.5);
        if (u > 0.2 && u < 0.62) { const cr = P2(); cr.rect(px - 22, py - 44, 44, 44); ctx.fillStyle = 'rgba(30,22,10,0.9)'; ctx.fill(cr); soft(ctx, cr, ORANGE, 1.2, 0.7); }
        else if (u <= 0.2) { const cx = lerp(900, 1010, u / 0.2), cr = P2(); cr.rect(cx - 22, -44, 44, 44); ctx.fillStyle = 'rgba(30,22,10,0.9)'; ctx.fill(cr); soft(ctx, cr, ORANGE, 1.2, 0.7); }
        armFig(ctx, bx, by, px, py - 58, 26, t, u > 0.2 && u < 0.62);
      }
      // -- arms and cranes, and what they hold
      for (const c of carriers) {
        const p = c.at(); if (!seen(v, min(c.ax, c.bx) - 320, max(c.ax, c.bx) + 320)) continue;
        if (c.kind === 'arm') armFig(ctx, c.px, c.py, p.x, p.y, c.half, t, c.st !== 'home');
        else {
          // the crane: a rail, a trolley on it, a cable, the magnet, the plate
          const rl = P2(); line(rl, c.ax - 160, c.rail, c.bx + 160, c.rail); line(rl, c.ax - 160, c.rail - 12, c.bx + 160, c.rail - 12); for (let x = c.ax - 160; x < c.bx + 160; x += 60) line(rl, x, c.rail, x + 30, c.rail - 12, x + 60, c.rail);
          soft(ctx, rl, STEEL, 1.3, 0.45);
          const tr = P2(); tr.rect(p.x - 34, c.rail, 68, 22); ctx.fillStyle = '#0c1626'; ctx.fill(tr); soft(ctx, tr, ORANGE, 1.5, 0.9);
          const cb = P2(); line(cb, p.x - 14, c.rail + 22, p.x - 14, p.y - 26); line(cb, p.x + 14, c.rail + 22, p.x + 14, p.y - 26); soft(ctx, cb, WHITE, 1.2, 0.6);
          // (the magnet holds the plate from its two ends: there is room to stand between)
          const mg = P2(); for (const s of [-1, 1]) { line(mg, p.x + s * 14, p.y - 150, p.x + s * (c.half - 8), p.y - 96, p.x + s * (c.half - 8), p.y); } line(mg, p.x - 14, p.y - 150, p.x + 14, p.y - 150);
          glow(ctx, mg, c.st === 'home' ? STEEL : ORANGE, '#ffffff', 1.5, 0.85);
          plate(ctx, p.x, p.y, c.half, c.st === 'home' ? WHITE : ORANGE);
        }
      }
      // -- the presses: the head, and its shadow on the belt before it comes
      for (const p of PRESSES) {
        if (!seen(v, p.x - 140, p.x + 140)) continue;
        const s = pressAt(p, t), hy = p.y - PH + s.h * (PH - 8) + (s.warn > 0 && s.h === 0 ? sin(t * 50) * 1.5 : 0);
        const hd = P2(); hd.rect(p.x - PW, hy - 70, PW * 2, 70); const rod = P2(); rod.rect(p.x - 16, p.y - PH - 130, 32, hy - 70 - (p.y - PH - 130));
        ctx.fillStyle = '#101c2e'; ctx.fill(rod); soft(ctx, rod, STEEL, 1.2, 0.5);
        ctx.fillStyle = '#0c1626'; ctx.fill(hd); soft(ctx, hd, WHITE, 1.3, 0.7);
        const lip = P2(); line(lip, p.x - PW, hy, p.x + PW, hy); glow(ctx, lip, s.warn > 0 ? RED : ORANGE, '#ffffff', 2, 1);
        const lamp = P2(); lamp.arc(p.x, hy - 46, 7, 0, TAU); ctx.fillStyle = s.warn > 0 ? RED : GREEN; ctx.fill(lamp);
      }
      // -- the paint line: the rail, the doors hanging from it, the spray
      if (seen(v, DOOR.ax - 100, DOOR.bx + 100)) {
        const rl = P2(); line(rl, DOOR.ax - 60, DOOR.ay - 150, DOOR.bx + 60, DOOR.by - 150); line(rl, DOOR.ax - 60, DOOR.ay - 162, DOOR.bx + 60, DOOR.by - 162);
        soft(ctx, rl, STEEL, 2, 0.5);
        const hut = P2(); hut.rect(DOOR.ax - 50, DOOR.ay - 180, 60, 260); hut.rect(DOOR.bx + 40, DOOR.by - 180, 120, 200); ctx.fillStyle = 'rgba(8,14,24,0.92)'; ctx.fill(hut); soft(ctx, hut, STEEL, 1.2, 0.4);
        for (let k = 0; k < DOOR.n; k++) {
          const d = doorAt(k, t); if (d.u > 1 || !seen(v, d.x - 80, d.x + 80)) continue;
          const h = P2(); line(h, d.x - 30, d.y, d.x, d.y - 150, d.x + 30, d.y); soft(ctx, h, WHITE, 1.2, 0.6);
          // a car door, hung by its window frame: the frame's top is the tread
          const H = DOOR.half, dr = P2();
          dr.moveTo(d.x - H + 20, d.y); dr.lineTo(d.x + H, d.y); dr.lineTo(d.x + H, d.y + 80); dr.lineTo(d.x - H + 30, d.y + 80); dr.quadraticCurveTo(d.x - H + 26, d.y + 54, d.x - H, d.y + 50); dr.lineTo(d.x - H, d.y + 32); dr.closePath();
          const wn = P2(); line(wn, d.x - H + 23, d.y + 5, d.x + H - 6, d.y + 5, d.x + H - 6, d.y + 30, d.x - H + 7, d.y + 30, d.x - H + 23, d.y + 5);
          const hd = P2(); line(hd, d.x + H - 34, d.y + 44, d.x + H - 14, d.y + 44); line(hd, d.x - H + 2, d.y + 36, d.x + H - 2, d.y + 36);
          const wet = d.x > JETS[0].x - JETW ? (d.x > JETS[1].x - JETW ? 2 : 1) : 0;
          ctx.fillStyle = wet === 2 ? 'rgba(255,138,30,0.55)' : wet === 1 ? 'rgba(255,138,30,0.25)' : 'rgba(40,60,86,0.7)'; ctx.fill(dr); ctx.fillStyle = 'rgba(4,8,14,0.9)'; ctx.fill(wn);
          soft(ctx, dr, wet ? ORANGEC : STEEL, 1.3, 0.7); soft(ctx, wn, wet ? ORANGEC : STEEL, 1, 0.5); soft(ctx, hd, wet ? '#fff' : STEEL, 1.4, 0.6);
          const top = P2(); line(top, d.x - DOOR.half, d.y, d.x + DOOR.half, d.y); glow(ctx, top, ORANGE, ORANGEC, 1.8, 1);
        }
        for (const j of JETS) {
          // the nozzle: it flickers red before it fires
          const y = railY(j.x) - 36, nz = P2(), on = jetOn(j, t), warn = jetWarn(j, t);
          nz.rect(j.x + JETW + 18, y - 14, 30, 28); ctx.fillStyle = '#0c1626'; ctx.fill(nz);
          glow(ctx, nz, on ? ORANGE : warn ? RED : STEEL, '#ffffff', 1.4, on ? 1 : warn ? 0.5 + 0.5 * (sin(t * 40) > 0) : 0.5);
          if (warn) { const g = P2(); for (let x = j.x + JETW; x > j.x - JETW; x -= 26) line(g, x, y, x - 12, y); soft(ctx, g, RED, 1.6, 0.5); }
          if (!on) continue;
          const sp = P2();
          for (let k = 0; k < 12; k++) { const u = ((t * 2.4 + hash(k + j.x)) % 1), yy = y + (hash(k * 3 + j.x) - 0.5) * 70 * (0.4 + 0.6 * u); line(sp, j.x + JETW + 18 - u * 300, yy, j.x + JETW + 18 - u * 300 - 46, yy + (hash(k) - 0.5) * 16); }
          soft(ctx, sp, ORANGE, 3, 0.6); soft(ctx, sp, ORANGEC, 1, 0.6);
          ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,138,30,0.08)'; ctx.fillRect(j.x - JETW - 60, y - 40, JETW * 2 + 80, 80); ctx.globalCompositeOperation = 'source-over';
        }
      }
      // -- the scanner's bulkhead, from the roof down to its ring; and the drone's charger on the stair's head
      if (seen(v, SCANX - 80, SCANX + 80)) {
        const bh = P2(); bh.rect(SCANX - BULK, SCAN - 1800, BULK * 2, 1800 + BULKY - SCAN); bh.rect(SCANX - BULK - 14, BULKY - 30, BULK * 2 + 28, 30);
        ctx.fillStyle = '#0d1828'; ctx.fill(bh); soft(ctx, bh, STEEL, 1.4, 0.7);
        const rv = P2(); for (let y = BULKY - 90; y > SCAN - 1760; y -= 120) { rv.moveTo(SCANX - 6 + 3, y); rv.arc(SCANX - 6, y, 3, 0, TAU); rv.moveTo(SCANX + 6 + 3, y); rv.arc(SCANX + 6, y, 3, 0, TAU); }
        ctx.fillStyle = 'rgba(150,180,215,0.5)'; ctx.fill(rv);
        const hz = P2(); for (let x = SCANX - BULK - 10; x < SCANX + BULK + 8; x += 14) line(hz, x, BULKY - 4, x + 10, BULKY - 26); soft(ctx, hz, ORANGE, 2, 0.55);
      }
      if (seen(v, 8940, 9030)) { const c = P2(); c.rect(8975, S2 - 30, 20, 30); line(c, 8960, S2 - 30, 9010, S2 - 30); ctx.fillStyle = '#122036'; ctx.fill(c); soft(ctx, c, dock.alive ? ORANGE : STEEL, 1.3, 0.8); }
      // -- the scanner: the ring, and its light going over you
      if (seen(v, 6200, 6800)) {
        const rx = 6400, ring = P2(); ring.ellipse(rx, SCAN - 112, 44, 128, 0, 0, TAU); ring.moveTo(rx + 56, SCAN - 112); ring.ellipse(rx, SCAN - 112, 56, 142, 0, 0, TAU);
        glow(ctx, ring, scan.t >= 0 && scan.t < 2 ? WHITE : STEEL, '#ffffff', 1.6, scan.t >= 0 && scan.t < 2 ? 1 : 0.5);
        if (scan.t >= 0 && scan.t < 2) {
          const m = G.mantis, u = scan.t / 2, bx = m.pos.x - 80 + 160 * (u * 2 % 1), bm = P2(); line(bm, bx, m.pos.y - 70, bx, m.pos.y + 30);
          glow(ctx, bm, WHITE, '#ffffff', 2.2, 1); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(200,230,255,0.08)'; ctx.fill(poly([[rx, SCAN - 240], [bx - 6, m.pos.y - 70], [bx + 6, m.pos.y + 30]])); ctx.globalCompositeOperation = 'source-over';
        }
      }
      // -- the great press: the lamps count, the shadow spreads, the head comes down
      if (seen(v, BED[0] - 100, BED[1] + 100)) {
        const hy = pressY(press.h), dur = press.lever ? OPENL : OPENN, open = press.st === 'open', n = open ? floor(press.t * COUNT / dur) : -1, w = open ? press.t / dur : press.st === 'slam' ? 1 : 0;
        const rod = P2(); rod.rect((BED[0] + BED[1]) / 2 - 30, SCAN - 726, 60, hy - HH - (SCAN - 726)); ctx.fillStyle = '#101c2e'; ctx.fill(rod); soft(ctx, rod, STEEL, 1.3, 0.5);
        const hd = P2(); hd.rect(BED[0], hy - HH, BED[1] - BED[0], HH); ctx.fillStyle = '#0c1626'; ctx.fill(hd); soft(ctx, hd, WHITE, 1.4, 0.7);
        const rib = P2(); for (let x = BED[0] + 40; x < BED[1]; x += 70) line(rib, x, hy - HH + 14, x, hy - 14); soft(ctx, rib, STEEL, 1, 0.25);
        const tp = P2(); line(tp, BED[0], hy - HH, BED[1], hy - HH); glow(ctx, tp, STEEL, '#ffffff', 1.6, 0.8);
        const lip = P2(); line(lip, BED[0], hy, BED[1], hy); glow(ctx, lip, w > 0.6 ? RED : ORANGE, '#ffffff', 2.4, 1);
        // three lamps on its face: they go out one a second
        // three lamps on its face: open, they go out one by one till it comes down
        for (let k = 0; k < COUNT; k++) { const l = P2(); l.arc((BED[0] + BED[1]) / 2 + (k - 1) * 46, hy - 52, 12, 0, TAU); const lit = open ? k >= n + 1 || (k === n && (press.t * 6 % 1) < 0.5) : false; ctx.fillStyle = lit ? GREEN : press.st === 'shut' ? 'rgba(255,70,54,0.45)' : '#1a2638'; ctx.fill(l); soft(ctx, l, WHITE, 1.2, 0.6); }
        // its light curtain, at both ends of the bed: green while it guards (its own beat); thrown, the lever cuts it
        if (open || press.st === 'slam') {
          const cut = press.lever, cu = P2(), top = hy + 6; for (const x of [BED[0] - 18, BED[1] + 18]) for (let y = SCAN - 8; y > top; y -= 26) line(cu, x - 4, y, x + 4, y - 12);
          soft(ctx, cu, cut ? RED : GREEN, press.guard ? 2.4 : 1.6, cut ? 0.25 : press.guard ? 0.7 + 0.3 * sin(t * 14) : 0.45);
        }
        leverFig(ctx, LEVER1[0], LEVER1[1], open && press.lever, t, !(open && press.lever));
      }
      if (seen(v, LEVER2[0] - 80, LEVER2[0] + 80)) {
        leverFig(ctx, LEVER2[0], LEVER2[1], rev.t > 0, t, rev.t <= 0);
        // a dial over it: how long the belt will run back
        // (how long the belt runs back: a bar along the belt itself, said in words; not a dial over your head)
        if (rev.t > 0) {
          const [b0, b1, by] = BELT2, w = (b1 - b0 - 40) * rev.t / REVT, bar = P2(); bar.rect(b0 + 20, by + 30, w, 8);
          ctx.fillStyle = 'rgba(255,70,54,0.7)'; ctx.fill(bar); soft(ctx, bar, RED, 1.2, 0.9);
          ctx.font = '600 15px monospace'; ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,120,100,0.95)'; ctx.fillText('BELT REVERSED', b0 + 20, by + 62); ctx.textAlign = 'start';
        }
      }
      // -- THE COPY, and the tape it reads you from: the last seconds of your own run
      if (C.armed || C.mode === 'stopped') {
        if (C.armed && C.mode !== 'set' && seen(v, min(C.x, G.mantis.pos.x) - 50, max(C.x, G.mantis.pos.x) + 50)) {
          const tp = P2(), n1 = rec.n - 1, n0 = max(0, n1 - Math.round(C.D * 120));
          for (let i = n0; i <= n1; i += 8) { const j = i % NREC; if ((i >> 3) % 2 === 0) { tp.moveTo(rec.x[j], rec.y[j] + 14); const j2 = min(n1, i + 8) % NREC; tp.lineTo(rec.x[j2], rec.y[j2] + 14); } }
          soft(ctx, tp, ORANGE, 2, 0.4);
          // a tick on it at each second between you
          const tk = P2(); for (let s = 1; s * 120 <= n1 - n0; s++) { const j = (n1 - s * 120) % NREC; tk.moveTo(rec.x[j] + 5, rec.y[j] + 14); tk.arc(rec.x[j], rec.y[j] + 14, 5, 0, TAU); } soft(ctx, tk, ORANGEC, 1.6, 0.7);
        }
        if (C.mode === 'set') {
          // an arm sets it down where you crossed the line; it wakes when the tape reaches it
          const u = clamp(C.t / C.D, 0, 1), dn = ss(u / 0.6), y = C.oy - 420 * (1 - dn);
          const ar = P2(); line(ar, C.ox - 60, C.oy - 700, C.ox - 20, y - 150, C.ox, y - 60); glow(ctx, ar, ORANGE, ORANGEC, 2, 0.9 * (1 - ss((u - 0.75) / 0.2)));
          steelMantis(ctx, C.ox, y, -PI / 2, 1, C.pieces, t, { still: true, alpha: 0.55 + 0.45 * u });
          // the seconds until it wakes, counted down over it
          ctx.font = '700 30px monospace'; ctx.textAlign = 'center'; ctx.fillStyle = ORANGE; ctx.globalAlpha = 0.6 + 0.4 * sin(t * 12) ** 2;
          ctx.fillText(String(Math.max(1, Math.ceil(C.D - C.t))), C.ox, C.oy - 120); ctx.globalAlpha = 1; ctx.textAlign = 'start';
        } else if (C.mode !== 'off' && seen(v, C.x - 120, C.x + 120)) {
          const flat = C.mode === 'stun' && C.why === 'press' ? 0.25 + 0.75 * ss(1 - C.stun / 0.5) : 1;
          const scrab = C.mode === 'slip' ? t * 3 : t;
          steelMantis(ctx, C.x, C.y + (flat < 1 ? 14 * (1 - flat) : 0), C.a, C.f, C.pieces, scrab, { squash: flat, still: C.mode === 'stopped' || C.mode === 'stun' || (C.mode === 'run' && C.air), dead: C.mode === 'stopped', head: C.head, alpha: 1 });
          if (C.mode === 'run' && C.near < 190) { const wr = P2(); wr.arc(C.x, C.y - 10, 44 + 6 * sin(t * 18), 0, TAU); soft(ctx, wr, RED, 2, 0.75 * (1 - C.near / 190)); }
        }
      }
    },

    drawFront(R, G, v) {
      const ctx = R.ctx, t = R.t;
      drawPortFront(R, v); if (v.x1 < -900) return;
      // -- the hall's end wall: steel, past the office (not the sky behind the works)
      for (const [x0, x1] of [[END, v.x1 + 10]]) {
        if (x1 <= x0) continue;
        const wl = P2(); wl.rect(x0, v.y0 - 10, x1 - x0, v.y1 - v.y0 + 20); ctx.fillStyle = '#0b1626'; ctx.fill(wl);
        const pn = P2(), e = x0 < 0 ? x1 : x0, s2 = x0 < 0 ? -1 : 1; for (let y = floor(v.y0 / 160) * 160; y < v.y1; y += 160) line(pn, e, y, e + s2 * 400, y); line(pn, e + s2 * 26, v.y0, e + s2 * 26, v.y1);
        soft(ctx, pn, STEEL, 1.1, 0.2);
      }
      // -- belts: rollers at each end, and chevrons that run the way it runs
      const belt = (x0, x1, y, ph, dirn, col = ORANGE) => {
        if (!seen(v, x0 - 20, x1 + 20)) return;
        const ch = P2(), a0 = max(x0 + 14, v.x0 - 60), a1 = min(x1 - 14, v.x1 + 60), s = dirn >= 0 ? 1 : -1;
        for (let x = a0 - ((a0 - x0 - ((ph % 46) + 46) % 46) % 46); x < a1; x += 46) if (x > x0 + 12 && x < x1 - 12) line(ch, x - 7 * s, y + 5, x + 3 * s, y + 12, x - 7 * s, y + 19);
        soft(ctx, ch, col, 2.2, 0.8);
        const ro = P2(); for (const x of [x0 + 12, x1 - 12]) { ro.moveTo(x + 11, y + 12); ro.arc(x, y + 12, 11, 0, TAU); line(ro, x + cos(ph / 11) * 11, y + 12 + sin(ph / 11) * 11, x - cos(ph / 11) * 11, y + 12 - sin(ph / 11) * 11); }
        ctx.fillStyle = '#0c1626'; ctx.fill(ro); soft(ctx, ro, WHITE, 1.3, 0.8);
        const top = P2(); line(top, x0 + 6, y, x1 - 6, y); glow(ctx, top, col, ORANGEC, 1.6, 0.9);
      };
      belt(REJECT[0], REJECT[1], 0, -t * 150, -1, RED); belt(DOCKB[0], DOCKB[1], 0, t * 150, 1);
      for (const b of LINE) belt(b[0], b[1], b[2], beltPh.line, 1);
      belt(BELT2[0], BELT2[1], S2, rev.ph, rev.t > 0 ? -1 : 1, rev.t > 0 ? RED : ORANGE);
      // -- a press's shadow, on what it is about to come down on
      const shadow = (x0, x1, y, k) => { const sh = P2(); sh.rect(x0, y - 2, x1 - x0, 26); ctx.fillStyle = `rgba(255,70,54,${0.18 + 0.4 * k})`; ctx.fill(sh); const hz = P2(); for (let x = x0 + 6; x < x1 - 16; x += 22) line(hz, x, y + 20, x + 14, y + 4); soft(ctx, hz, RED, 2.4, 0.4 + 0.6 * k); const e = P2(); line(e, x0, y, x1, y); glow(ctx, e, RED, '#ffffff', 2, 0.5 + 0.5 * k); };
      for (const p of PRESSES) if (seen(v, p.x - 140, p.x + 140)) { const s = pressAt(p, t); if (s.warn > 0) shadow(p.x - PW, p.x + PW, p.y, s.warn); }
      if (seen(v, BED[0] - 100, BED[1] + 100)) { const dur = press.lever ? OPENL : OPENN, w = press.st === 'open' ? press.t / dur : 0, cx = (BED[0] + BED[1]) / 2, hw = (BED[1] - BED[0]) / 2 * (0.25 + 0.75 * w); if (w > 0.3) shadow(cx - hw, cx + hw, SCAN, w); }
      // -- hazard stripes on every lip the line has: stair nosings, the chute, the pit
      const hz = P2();
      for (const [x0, tread, n, y0] of [ST1, ST2, ST3, ST4, ST5]) for (let i = 0; i < n; i++) { const x = x0 + tread * i, y = y0 - 100 * (i + 1); if (x > v.x0 - 50 && x < v.x1) for (let q = 0; q < 4; q++) line(hz, x + 6 + q * 12, y + 9, x + 12 + q * 12, y + 2); }
      for (const x of [CH0 - 54, CH1 + 6, GAP0 - 54, GAP1 + 6]) if (x > v.x0 - 60 && x < v.x1) { const y = floorY(x + 20); for (let q = 0; q < 4; q++) line(hz, x + q * 12, y + 9, x + 6 + q * 12, y + 2); }
      soft(ctx, hz, ORANGE, 2.2, 0.7);
      // -- the catwalk's rail along the back wall stair, and bay numbers on the floor
      if (seen(v, 1500, 6200)) {
        const rl = P2(); for (let x = max(1600, floor(v.x0 / 125) * 125); x < min(6150, v.x1); x += 125) { const y = floorY(x); line(rl, x, y + 16, x, y + 60); }
        soft(ctx, rl, STEEL, 1, 0.14);
      }
    },
  };
  return world;
}

export default {
  id: 'factory', name: 'THE FACTORY',
  par: 72,                       // the port, about 19 at a run; then tools/worlds/factory.mjs factoryrun, from the dock: 52.3 s (a player who throws no lever: 72 s)
  calm: 'factory',
  ambience: 'volcano',           // (a low rumble: nothing alive in here to sing)
  // inside, under strip lights: black-blue steel going up to a white haze; everything
  // that moves is safety orange
  theme: {
    sky: [[0, '#04070d'], [0.4, '#0a1626'], [0.72, '#1c3854'], [0.9, '#5d8db4'], [1, '#d6ecff']],
    body: 'none', stars: false, clouds: false, particles: 'none', layerVPar: 0.12,
    layerCol: ['#12243a', '#0e1c30', '#0a1524'], layerEdge: ['rgba(190,225,255,0.10)', 'rgba(190,225,255,0.16)', 'rgba(200,230,255,0.24)'], haze: '40,80,120',
    layerGlow: 'rgba(230,244,255,',
    greenCol: ['#12243a', '#0e1c30', '#0a1524'], roofCol: ['rgba(255,138,30,0.3)', 'rgba(255,138,30,0.5)', 'rgba(255,138,30,0.75)'],
    stemFill: '#06140c', stemEdge: '#5dff9a', stemCore: '#e8fff0',
    leafFill: '#06200f', leafEdge: '#5dff9a', leafCore: '#e8fff0', vein: 'rgba(93,255,154,0.36)',
    bladeEdge: '#a8e05a', bladeCore: '#f2ffd0', vineEdge: '#9cc8ff',
    padFill: '#0c2a1c', padEdge: '#4fe0a0', padCore: '#d0ffe8',
    capFill: '#101c2e', capEdge: '#ff8a1e', capCore: '#ffe2bc', capSpot: 'rgba(255,214,140,0.55)',
    ground: 'plate', groundFill: '#0a1422', groundEdge: '#a8d4ff', groundCore: '#ffffff', tuft: 'rgba(93,255,154,0.0)',
    water: 'rgba(8,20,34,0.94)', waterEdge: '#9cc8ff', waterCore: '#f0ffff', glint: '200,230,255',
    facet: 'rgba(156,200,255,0.2)', cattail: '#22364e', cattailEdge: '#9cc8ff',
    banner: '#ffb060', island: '#0a1422', islandEdge: 'rgba(168,212,255,0.55)',
  },
  air: { mist: '190,225,255', mistA: 0.05, rays: '230,244,255', raysA: 0.05, lantern: '235,245,255' },
  bloom: ['#8dffb0', '#ff7ae0', '#ffffff'],
  layerItem, layerPath,
  /* In E minor, all but the port.
       factory   strict time, sixteenths, a square lead over a machine's bass
       copy      the same tune, and a second voice a beat behind it playing what the first
                 just played (the composer has no canon: the answering voice is the comp,
                 the lead's rhythm set one beat late, in the lead's own sound); in on a crash
       stopped   the tune alone, slow, in the major: one voice and nothing after it */
  moods: {
    // the port: the same bass, slower, in the major, and plucked: the morning before the shift nobody works
    factoryport: { bpm: 100, steps: 16, root: 52, mode: 'major', prog: [0, 4, 5, 3, 0, 4, 3, 3],
      lead: { inst: 'tri', oct: 1, rhythm: 'x..x..x...x.x...', vol: 0.3 },
      bass: { inst: 'bass', pat: 'R...R..5..R...O.', vol: 0.42 },
      comp: { inst: 'pluck', kind: 'arp', pat: 'x.xxx.x.x.xxx.x.', vol: 0.17, oct: 1 },
      pad: { inst: 'pad', vol: 0.07 },
      drums: { kick: 'x.......x.......', hat: '..x...x...x...x.' }, echo: 0.3 },
    factory: { bpm: 112, steps: 16, root: 52, mode: 'minor', prog: [0, 0, 5, 3, 0, 0, 6, 4],
      lead: { inst: 'pulse', oct: 1, rhythm: 'x.xxx.x.x.xxx.x.', vol: 0.28 },
      bass: { inst: 'bass', pat: 'R.R.R.5.R.R.O.5.', vol: 0.5 },
      comp: { inst: 'pluck', kind: 'arp', pat: 'xxxxxxxxxxxxxxxx', vol: 0.13 },
      drums: { kick: 'x...x...x...x...', hat: 'xxxxxxxxxxxxxxxx', snare: '....x.......x...' }, echo: 0.12 },
    copy: { bpm: 132, steps: 16, root: 52, mode: 'minor', prog: [0, 0, 5, 3, 0, 0, 6, 4], enter: 'crash',
      lead: { inst: 'pulse', oct: 1, rhythm: 'x.xxx.x.x.xxx.x.', vol: 0.3 },
      bass: { inst: 'bass', pat: 'R.R.R.5.R.R.O.5.', vol: 0.52 },
      comp: { inst: 'pulse12', kind: 'arp', pat: 'x.x.x.xxx.x.x.xx', vol: 0.2, oct: 1 },
      pad: { inst: 'padDark', vol: 0.12 },
      drums: { kick: 'x..x..x.x..x..x.', hat: 'xxxxxxxxxxxxxxxx', snare: '....x.......x..x', tom: '..........x...x.' }, echo: 0.42 },
    stopped: { bpm: 66, steps: 16, root: 52, mode: 'major', prog: [0, 3, 4, 0, 0, 5, 4, 0],
      lead: { inst: 'pulse12', oct: 1, rhythm: 'x...x...x.....x.', vol: 0.34 },
      pad: { inst: 'pad', vol: 0.08 }, echo: 0.5 },
  },
  // for `beatable`: the low ways, and the copy's run as far as a player who only runs can
  // take it (the levers and the crane are played by tools/worlds/factory.mjs: factorycopy, factorymiss)
  sections: [
    ['the ship, and the quay', -7430, -5540, [-7430, -300]],
    ['the yard', -5540, -3800, [-5540, -40]],
    ['the panels', -3800, -2440, [-3800, -40]],
    ['the store, the gate, the gangway', -2440, SPAWN - 40, [-2440, -290]],
    ['the loading dock', SPAWN - 40, 1560, [SPAWN, -40]],
    ['the line (the catwalk stair)', 1560, 4060],
    ['the paint shop (its stair)', 4060, 5360, [4070, -740]],
    ['the oven', 5360, 6250, [5370, -1240]],
    ['the scanner, and the copy behind you', 6250, 8180, [6260, SCAN - 40]],
    ['up to the reverse', 8180, 8960, [8190, SCAN - 40]],
    ['over the chute and the belt', 8960, 10300, [8970, S2 - 40]],
    // (the crane is the copy's: whole, it jumps after a player who only runs, so tools/worlds/factory.mjs plays it)
    ['the design office', GAP1 + 90, 11900, [GAP1 + 100, OFFICE - 40]],
  ],
  build,
};
