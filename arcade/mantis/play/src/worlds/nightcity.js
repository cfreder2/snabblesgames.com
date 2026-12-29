/*
 * THE NIGHT CITY. World 14: 1955. Wet streets, neon pink and cyan on black, sodium lamps, an
 * elevated railway, rooftops, and at the end of the line a drive-in showing a monster movie.
 * Built on the map by height: 1,700 up from the alley to the terminal's roof, 550 down to the
 * street under the El, and up again to the top of the screen. World x -8,400 to 14,400.
 *
 *   0  into town        x -8,400 to -480 (nightcity-downtown.js): the ferry slip and its crane;
 *                       the hill, a saucer going round over the diner, a taxi down; the picture
 *                       house over the subway, and its grating; the jazz
 *   1  the alley        one lamp, one switch box on its post. Strike it: the lamp lights, and
 *                       the moths come to it out of the dark. They lead up to a fire escape
 *   2  the street       900 up. LOW the stoops and fire escapes, roof to roof (always there);
 *                       MIDDLE the awnings throw you up to the power lines, which sag under
 *                       you, pole to pole; HIGH three lamps: light one, chain what gathers, and
 *                       the last moth is in reach of the next lamp: strike THAT, and go on
 *   3  the rooftops     a gap between two buildings. LOW down to the footbridge and up again;
 *                       MIDDLE the HOTEL sign: a lit letter holds you, a dark one is not
 *                       there, and they go dark in turn; HIGH the searchlight, whose beam
 *                       sweeps over the gap with a line of moths in it
 *   4  the El           the terminal's roof. A chime, a headlamp in the portal, and the train
 *                       comes out under you: drop to its roof. Four cars, hop the gaps; duck
 *                       (or jump) the signal bars; moths stream along it to its headlamp.
 *                       (LOW: the street under the trestle, and its two lamps.) It stops at
 *                       the lot, waits, and goes back for whoever missed it
 *   5  the drive-in     cars in rows, a monster movie: a giant mantis over a city. From the
 *                       projection booth, cross the projector's beam: your shadow, forty feet
 *                       tall, goes across the screen behind you; the horns sound, the
 *                       headlights come on, and every moth in the lot rises: the last chain, to
 *                       the top of the screen. (LOW: the scaffold stair at its far end.) The
 *                       flower grows at the head of it
 *
 * THE RULE. Light draws prey. A dark lamp has no moths; struck (its switch box, or the lamp
 * itself) it lights, and they come; forty seconds on it goes dark and they drift off. So the
 * high way is one you make. The same rule runs the searchlight, the train's headlamp and the
 * headlights in the lot.
 *
 * The clue is the film. Secrets: the poster painter's window (the alley's fire escape: he
 * drew it from life); the projection booth (the reel's label); and the petal, on the one
 * letter of HOTEL that never lights: it hangs by one bolt, lower than the rest, and it is
 * the only dark letter that is really there.
 *
 * Nothing here needed the engine changed. In update: the lamps and their moths, the wires'
 * sag and the step from one wire to the next, the letters, the searchlight, the train (its
 * timetable, its signal bars, the stop at its cab), and the lot.
 */
import { makeStem, makeGround, makeDriven, advance, distToEnd } from '../plants.js';
import { makeBug } from '../bugs.js';
import { makeMover } from '../traps.js';
import { glow } from '../draw.js';   // used only inside functions (a cycle: never at load)
import { drawOther } from '../figure.js';
import { buildDowntown, TOWN, TOWN0, TOWN_SECTIONS, drawTownBack, drawTownMid, drawTownFront } from './nightcity-downtown.js';

const { sin, cos, min, max, abs, hypot, PI, floor, sqrt } = Math;
const smooth = u => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
const hash = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };
const P = () => new Path2D();

// where things are (y is down: up is negative)
const R1 = -270, R2 = -540, R3 = -810, R4 = -900, RB = -1080, BRG = -900, RC = -1260, TERM = -1700;
// the billboard's well: the roof's edge, the courtyard's floor, the fire escape up the terminal's wall
const GB0 = 6220, WELL = -980, BILL = { x0: 5990, x1: 6190, y0: RC - 340, y1: RC - 120 };
const PORTAL = 7400, TR = -1600, RAIL = -1450, F0 = 7260, FA = 8120, FB = 12160, CAR = 320, GAP = 50, PITCH = CAR + GAP, NCAR = 4, VMAX = 460;
const PITS = [[8600, 480], [9720, 480], [10500, 480], [11280, 480]], PIT_D = 330;   // the roadworks in the street under the El
const LOT = -1400, TOP = -2320;   // the lot, and the top of the screen: a tall one, and a long last chain up it
const streetY = x => -1150 - 250 * max(0, min(1, (x - PORTAL) / 4600));
const LENS = { x: 12685, y: -1640 }, SCR = { x0: 12850, x1: 13650, y0: -2290, y1: -1404, open: 0.3 };
const BOOTH = { x0: 12440, x1: 12680, floor: -1540, roof: -1690 };
const SLT = { x: 4830, y: -1150, n: 6 };                          // the searchlight
const LETTERS = [['H', 5040, -1130], ['O', 5210, -1160], ['T', 5380, -1060], ['E', 5550, -1220], ['L', 5720, -1250]];
// the bars over the roofs: duck; the low ones at your feet: jump. One every second or so, high and low in turn
// (high, ducked; low, jumped: a jump is in the air most of a second, so a low bar has room after it. The first four are called out)
const GANTRY = [8750, 9110, 9670, 10030, 10390, 10950, 11310], LOWBAR = new Set([9110, 10390, 11310]);
const MOUTH = PORTAL - 84;   // the portal's left jamb: nothing of the train is drawn left of it
const NLOT = 8, carX = i => 12890 + i * 95;                        // the cars in the lot
const WIRES = [[1780, -300, 2440, -440], [2440, -440, 3100, -710], [3100, -710, 3760, -980], [3760, -980, 4300, -1172], [6196, -1572, 6850, -1712]];   // (the last: a washing line, from the billboard's top over the well)
const AWN = [[1670, -125], [2190, -130]];
const FLIGHTS = [[2300, 0, 3, 90, 90], [2950, R1, 3, 90, 90], [3600, R2, 3, 90, 90], [4050, R3, 1, 90, 90], [4520, R4, 2, 90, 90], [5620, BRG, 4, 90, 90], [6346, WELL, 8, 68, 90]];
const STAIR = [13680, LOT, 9, 40, 920 / 9], END = 14400;
const PINK = '#ff3fa4', PINKC = '#ffd0ea', CYAN = '#3fe8ff', CYANC = '#e0fbff', SOD = '#ffb347', SODC = '#fff0d8', IRON = 'rgba(140,160,230,0.5)', DARK = '#0a0914';

// the projector's beam: it opens from the lens to the screen's full height a third of the way along the
// screen, and lies on the rest of it. How far along it a point is (0 at the lens, 1 at the screen's far
// edge), or 0 outside it
const beamAt = (x, y) => {
  const u = (x - LENS.x) / (SCR.x1 - LENS.x);
  if (u < 0.02 || u > 1) return 0;
  const k = min(1, (x - LENS.x) / (SCR.x0 + (SCR.x1 - SCR.x0) * SCR.open - LENS.x));
  const cy = LENS.y + ((SCR.y0 + SCR.y1) / 2 - LENS.y) * k, h = 14 + ((SCR.y1 - SCR.y0) / 2 - 14) * k;
  return abs(y - cy) < h ? u : 0;
};
// the neon's pattern: each lit letter goes dark in its turn, after a half second of flicker
const NEON = { period: 5.6, gap: 1.4, dark: 1.0, warn: 0.5 };
const letterState = (k, clk) => { const u = (((clk - k * NEON.gap) % NEON.period) + NEON.period) % NEON.period; return u < NEON.dark ? 'off' : u > NEON.period - NEON.warn ? 'warn' : 'on'; };

/* ---------------------------------------------------------------- figures */
// an upright mantis, feet at (x, y): s scale (1: about 110 tall), f the way it faces, look -1..1
function mantisPath(p, x, y, s, f = 1, look = 0) {
  const X = a => x + a * s * f, Y = b => y - b * s;
  p.moveTo(X(-50), Y(20)); p.lineTo(X(-10), Y(44)); p.lineTo(X(-2), Y(32)); p.closePath();
  p.moveTo(X(-6), Y(36)); p.lineTo(X(8), Y(88));
  const hx = 9 - 4 * look, hy = 98;
  p.moveTo(X(hx - 10), Y(hy + 7)); p.lineTo(X(hx + 10), Y(hy + 7)); p.lineTo(X(hx - 3 * look), Y(hy - 9)); p.closePath();
  p.moveTo(X(hx - 6), Y(hy + 7)); p.lineTo(X(hx - 14), Y(hy + 28)); p.moveTo(X(hx + 6), Y(hy + 7)); p.lineTo(X(hx + 15), Y(hy + 26));
  p.moveTo(X(6), Y(80)); p.lineTo(X(27), Y(64)); p.lineTo(X(19), Y(90)); p.lineTo(X(31), Y(82));
  p.moveTo(X(-4), Y(42)); p.lineTo(X(9), Y(21)); p.lineTo(X(5), Y(0));
  p.moveTo(X(-10), Y(38)); p.lineTo(X(-23), Y(19)); p.lineTo(X(-27), Y(0));
}
// the animal as a shadow: side on, its feet at (x, y). ph: where in its step; air: off the ground; wings: spread
function shadowPath(p, x, y, s, f, ph, air, wings) {
  const X = a => x + a * s * f, Y = b => y - b * s;
  p.moveTo(X(-40), Y(14)); p.lineTo(X(-6), Y(26)); p.lineTo(X(0), Y(15)); p.lineTo(X(-30), Y(8)); p.closePath();      // the abdomen
  p.moveTo(X(-6), Y(14)); p.lineTo(X(-2), Y(26)); p.lineTo(X(24), Y(44)); p.lineTo(X(27), Y(38)); p.closePath();       // the thorax, raised
  p.moveTo(X(20), Y(52)); p.lineTo(X(38), Y(54)); p.lineTo(X(30), Y(40)); p.closePath();                               // the head
  p.moveTo(X(24), Y(53)); p.lineTo(X(16), Y(70)); p.lineTo(X(17), Y(70)); p.closePath();
  p.moveTo(X(32), Y(54)); p.lineTo(X(40), Y(70)); p.lineTo(X(41), Y(69)); p.closePath();
  const r = air ? 10 : 4 * sin(ph * 2);
  p.moveTo(X(22), Y(40)); p.lineTo(X(42), Y(30 + r)); p.lineTo(X(34), Y(46 + r)); p.lineTo(X(50), Y(40 + r)); p.lineTo(X(36), Y(50 + r)); p.lineTo(X(38), Y(32 + r)); p.closePath();   // the forelegs
  for (let k = 0; k < 4; k++) {
    const bx = -4 + (k % 2) * 8, sw = air ? -8 : 9 * sin(ph + k * PI / 2), fx = [-26, 20, -12, 30][k] + sw, kx = (bx + fx) / 2 - 4, ky = air ? 16 : 24;
    p.moveTo(X(bx), Y(18)); p.lineTo(X(kx), Y(ky)); p.lineTo(X(fx), Y(air ? 2 : 0)); p.lineTo(X(fx + 2), Y(air ? 2 : 0)); p.lineTo(X(kx + 3), Y(ky)); p.lineTo(X(bx + 4), Y(18)); p.closePath();
  }
  if (wings) for (const k of [0, 1]) { p.moveTo(X(-2), Y(26)); p.lineTo(X(-58 + k * 20), Y(64 + k * 20 + 8 * sin(ph * 5))); p.lineTo(X(-30 + k * 16), Y(24 + k * 8)); p.closePath(); }
}

/* ---------------------------------------------------------------- the far silhouettes */
function layerItem(L, rnd, x) {
  const r = rnd();
  if (L === 0) return { kind: 'tower', x, w: 90 + rnd() * 130, h: 300 + rnd() * 420, top: floor(rnd() * 3), ph: rnd() * 6 };
  if (L === 1) return r < 0.1 ? { kind: 'span', x, w: 520 + rnd() * 300, h: 200 + rnd() * 90, ph: rnd() * 6 } : { kind: 'block', x, w: 120 + rnd() * 150, h: 150 + rnd() * 250, tank: rnd() < 0.45, ph: rnd() * 6 };
  return { kind: 'tenement', x, w: 110 + rnd() * 130, h: 80 + rnd() * 130, sign: r < 0.3 ? 1 : r < 0.5 ? 2 : 0, ph: rnd() * 6 };
}
function layerPath(fill, edge, glowP, it, x, t, xp) {
  const w = it.w, h = it.h, seed = floor(it.ph * 1000);
  switch (it.kind) {
    case 'tower': {
      // a tall one, set back as it rises; a mast and a red light on it
      fill.rect(x, -h * 0.72, w, h * 0.72); fill.rect(x + w * 0.16, -h * 0.9, w * 0.68, h * 0.2); fill.rect(x + w * 0.34, -h, w * 0.32, h * 0.12);
      edge.moveTo(x, -h * 0.72); edge.lineTo(x + w * 0.16, -h * 0.72); edge.lineTo(x + w * 0.16, -h * 0.9); edge.lineTo(x + w * 0.34, -h * 0.9); edge.lineTo(x + w * 0.34, -h); edge.lineTo(x + w * 0.66, -h);
      if (it.top) { edge.moveTo(x + w / 2, -h); edge.lineTo(x + w / 2, -h - 60); if (sin(t * 2 + it.ph) > 0) { xp.roof.moveTo(x + w / 2 + 4, -h - 60); xp.roof.arc(x + w / 2, -h - 60, 4, 0, PI * 2); } }
      for (let c = 0; c < floor(w / 26); c++) for (let r = 0; r < floor(h * 0.7 / 34); r++) if (hash(seed + c * 7.1 + r * 3.3) < 0.2) glowP.rect(x + 9 + c * 26, -h * 0.7 + 8 + r * 34, 9, 14);
      return true;
    }
    case 'block': {
      fill.rect(x, -h, w, h); edge.moveTo(x, -h); edge.lineTo(x + w, -h);
      if (it.tank) { const tx = x + w * 0.3; fill.rect(tx, -h - 46, 34, 30); fill.moveTo(tx - 4, -h - 46); fill.lineTo(tx + 17, -h - 62); fill.lineTo(tx + 38, -h - 46); fill.closePath(); edge.moveTo(tx + 4, -h); edge.lineTo(tx + 6, -h - 16); edge.moveTo(tx + 30, -h); edge.lineTo(tx + 28, -h - 16); }
      for (let c = 0; c < floor(w / 30); c++) for (let r = 0; r < floor(h / 40); r++) { const q = hash(seed + c * 5.3 + r * 9.1); if (q < 0.24) xp.bloom.rect(x + 10 + c * 30, -h + 14 + r * 40, 12, 18); else if (q < 0.28) xp.green.rect(x + 10 + c * 30, -h + 14 + r * 40, 12, 18); }
      return true;
    }
    case 'span': {
      // a bridge a long way off: two towers, the cables, a string of lights along the deck
      for (const s of [0.25, 0.75]) fill.rect(x + w * s - 7, -h, 14, h);
      edge.moveTo(x, -h * 0.34); edge.quadraticCurveTo(x + w * 0.12, -h * 0.4, x + w * 0.25, -h); edge.quadraticCurveTo(x + w * 0.5, -h * 0.1, x + w * 0.75, -h); edge.quadraticCurveTo(x + w * 0.88, -h * 0.4, x + w, -h * 0.34);
      edge.moveTo(x, -h * 0.3); edge.lineTo(x + w, -h * 0.3);
      for (let k = 0; k < 14; k++) glowP.rect(x + w * (k + 0.5) / 14, -h * 0.3 - 5, 3, 3);
      return true;
    }
    case 'tenement': {
      fill.rect(x, -h, w, h); edge.moveTo(x, -h); edge.lineTo(x + w, -h);
      fill.rect(x + w * 0.7, -h - 26, 16, 26); edge.moveTo(x + w * 0.2, -h); edge.lineTo(x + w * 0.2, -h - 44); edge.moveTo(x + w * 0.2 - 14, -h - 36); edge.lineTo(x + w * 0.2 + 14, -h - 36); edge.moveTo(x + w * 0.2 - 9, -h - 26); edge.lineTo(x + w * 0.2 + 9, -h - 26);
      for (let c = 0; c < floor(w / 34); c++) for (let r = 0; r < floor(h / 44); r++) if (hash(seed + c * 3.7 + r * 8.9) < 0.3) xp.bloom.rect(x + 11 + c * 34, -h + 16 + r * 44, 13, 20);
      if (it.sign && sin(t * 1.7 + it.ph) > -0.7) (it.sign === 1 ? xp.roof : xp.green).rect(x + w * 0.36, -h - 20, w * 0.3, 12);
      return true;
    }
  }
  return false;
}

/* ---------------------------------------------------------------- the level */
function build() {
  const plants = [], bugs = [], town = buildDowntown();
  const add = p => (plants.push(p), p);
  const ledge = (x0, x1, y, o) => Object.assign([[x0, y + 4], [x0 + 8, y], [x1 - 8, y], [x1, y + 4]], { under: 14, block: true, paved: true, cloud: true, low: true }, o);
  const wall = (x, y0, y1) => Object.assign([[x, y0], [x, y1]], { slick: true });
  const flight = (pts, x0, y0, steps, tread, rise) => { for (let i = 0; i < steps; i++) pts.push([x0 + tread * i, y0 - rise * i], [x0 + tread * i, y0 - rise * (i + 1)]); return pts; };

  // ------------------------------------------------------------- the ground
  // the city, as one line from the alley to the terminal's roof: stoop, roof, fire escape,
  // roof (the low way is this, walked); then, under the El, the street to the lot, the
  // scaffold stair behind the screen, and the screen's top
  const city = TOWN.map(q => q.slice());
  for (const f of FLIGHTS.slice(0, 5)) flight(city, ...f);
  city.push([4900, RB], [4900, RB + 90], [4990, RB + 90], [4990, BRG]);
  flight(city, ...FLIGHTS[5]);
  city.push([GB0, RC], [GB0, WELL]);    // the billboard's well: down into it, and the fire escape up the far wall
  flight(city, ...FLIGHTS[6]);
  city.push([PORTAL, TERM]);
  // the street under the El is up for repair: two pits across it, dropped into and climbed out of (the
  // low way is the slow way to the lot: the train is quicker)
  const street = [[PORTAL, streetY(PORTAL)]];
  for (const [px, pw] of PITS) {
    const sy = streetY(px), fy = sy + PIT_D, ey = streetY(px + pw);
    street.push([px, sy], [px, fy], [px + pw - 180, fy]);
    for (let i = 0; i < 3; i++) street.push([px + pw - 180 + 60 * i, fy - (fy - ey) * i / 3], [px + pw - 180 + 60 * i, fy - (fy - ey) * (i + 1) / 3]);
    street.push([px + pw, ey]);
  }
  street.push([12000, LOT]);
  flight(street, ...STAIR);
  street.push([END - 10, TOP], [END, TOP - 80], [END, TOP - 760]);
  const ground = add(makeGround([
    Object.assign(city, { paved: true }),
    wall(PORTAL, TERM + 20, streetY(PORTAL)),
    Object.assign(street, { paved: true }),
    ...town.polys,
    ledge(900, 1100, -330),                                              // 1: the fire escape's landing
    ledge(4290, 4410, -1170),                                            // 3: the water tower's top
    ledge(5872, 5930, RC - 160), ledge(BILL.x0, BILL.x1, BILL.y0),      // 3: a tank, and the billboard's top: the washing line's end
    wall(BILL.x0, BILL.y1, BILL.y0 + 6),                                 //   and its face: what comes over the gap high comes down on the roof, or on top
    ledge(12180, 12350, TR),                                             // 5: the drive-in's sign
    ledge(BOOTH.x0 + 30, BOOTH.x1 - 30, BOOTH.floor), ledge(BOOTH.x0, BOOTH.x1, BOOTH.roof),   // the booth: its room, its roof
    ledge(SCR.x0 - 10, 13760, TOP),                                      // the top of the screen
  ]));
  // the way, as one path: a wide soft sodium glow is laid under its edge (drawMid), so at night the
  // line you walk is the brightest thing on the screen, over the windows behind it
  const route = new Path2D();
  for (const poly of [city, street]) { route.moveTo(poly[0][0], poly[0][1]); for (const [x, y] of poly) route.lineTo(x, y); }
  for (const [x0, x1, y] of [[900, 1100, -330], [4290, 4410, -1170], [5872, 5930, RC - 160], [BILL.x0, BILL.x1, BILL.y0], [12180, 12350, TR], [BOOTH.x0, BOOTH.x1, BOOTH.roof], [SCR.x0 - 10, 13760, TOP]]) { route.moveTo(x0, y); route.lineTo(x1, y); }
  const topOf = (poly, x) => {
    if (x < poly[0][0] || x > poly[poly.length - 1][0]) return null;
    let top = null;
    for (let i = 0; i < poly.length - 1; i++) { const [ax, ay] = poly[i], [bx, by] = poly[i + 1]; if (x < ax || x > bx) continue; const y = bx === ax ? min(ay, by) : ay + (by - ay) * (x - ax) / (bx - ax); top = top === null ? y : min(top, y); }
    return top;
  };
  const stoneTop = x => x < PORTAL ? topOf(city, x) : topOf(street, x);

  // ------------------------------------------------------------- the lamps
  /* A lamp: where its light is, what there is to strike (its switch box, the lamp itself: each
     a thing that can be struck, and is gone while the lamp is lit), and the moths' places
     round it. Dark, its moths are nowhere. Lit, they come in from the dark to their places;
     when it goes out they drift off again. */
  const lamps = [];
  const swDraw = r => (ctx, b, t) => {
    const k = 0.5 + 0.5 * sin(t * 6);
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,96,96,${0.3 + 0.45 * k})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, r + 3 * k, 0, PI * 2); ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
  };
  const lamp = (x, y, o) => {
    const L = { x, y, foot: null, box: null, wallX: null, head: true, dur: 40, moths: [], sw: [], on: false, lit: 0, t: 0, ...o };
    const sw = (sx, sy, bounce, r) => { const b = makeBug('moth', sx, sy, { calm: true, respawn: 1e9, bounce, r: 15, draw: swDraw(r), lampSw: L }); bugs.push(b); L.sw.push(b); };
    if (L.head !== false) sw(x, y + 8, 440, 20);
    if (L.box) sw(L.box[0], L.box[1], 0, 15);
    (o.at || []).forEach(([hx, hy], i) => {
      const a = hash(x + i * 7.7) * PI * 2, d = 260 + 200 * hash(x * 0.3 + i);
      const b = makeBug('moth', hx, hy, { calm: true, alive: false, respawnT: 1e9, respawn: 5, home: null, hm: [hx, hy], aw: [hx + cos(a) * d, hy - abs(sin(a)) * d - 60], leave: 0 });
      bugs.push(b); L.moths.push(b);
    });
    lamps.push(L); return L;
  };
  const line = (x, y, n, dx, dy) => Array.from({ length: n }, (_, i) => [x + i * dx, y + i * dy]);
  // 1: the alley's, to learn on: its moths go up to the fire escape
  lamp(760, -300, { foot: [700, 0], box: [700, -70], at: [[800, -235], [860, -330], [935, -410], [1020, -455]] });
  // 2: the street's three. The last moth of each is in reach of the next lamp
  // (the first is lit from the ground only, at its box: a chain out of the alley does not run on into the street's)
  lamp(1950, -420, { foot: [1890, 0], box: [1890, -70], head: false, at: line(2040, -390, 5, 140, -62) });
  lamp(2720, -760, { wallX: 2790, box: [2640, R1 - 60], at: line(2810, -800, 5, 130, -55) });
  lamp(3420, -1050, { bill: true, box: [3340, R2 - 60], at: line(3500, -1080, 5, 125, -40) });
  // 4: under the El, for whoever walks it: two, far apart, a few moths each, lit at the box only. (Three, with
  // their lamps to strike as well, were one chain the length of the street, and faster than the train over it)
  const elLamps = [8400, 9300, 10200, 11100];
  // (two moths each, stacked over the lamp: a line of them along the street was a chain to the lot faster than the train)
  for (const x of elLamps) lamp(x + 50, streetY(x) - 150, { foot: [x, streetY(x)], box: [x, streetY(x) - 62], head: false, at: [[x + 90, streetY(x) - 210], [x + 40, streetY(x) - 300]] });

  // 3: the billboard's floodlight, over the well. Its moths are the middle way over: up to the terminal's roof, too high to
  // jump to (lit at the box on its leg, as you walk by; the washing line from its top, or the fire escape, if not)
  lamp(6214, BILL.y0 + 26, { wallX: BILL.x1, box: [6206, RC - 56], head: false, bill2: true, at: [[6330, -1342], [6458, -1418], [6586, -1494], [6712, -1570], [6824, -1652]] });
  for (const [x, y] of [[6440, -1712], [6660, -1772]]) bugs.push(makeBug('moth', x, y, { calm: true }));   // over the line: the high way's own

  town.hang({ add, bugs, lamp });

  // ------------------------------------------------------------- 2: the street
  // awnings: canvas, and it throws you
  const awnings = AWN.map(([x, y]) => { const pl = add(makeMover(72, () => ({ x, y, a: 0.1 }), { n: 3, r: 4 })); pl.chains[0].bounce = 1050; pl.noDraw = true; return pl; });
  /* The power lines: each a line from pole to pole, hanging a little, and where you stand on
     it it hangs a lot more (a taut string under a weight: two straight runs to you). */
  const wires = WIRES.map(([x0, y0, x1, y1], k) => {
    const W = { k, x0, y0, x1, y1, um: 0.5, w: 0, N: 9 };
    const pt = i => { const u = i / (W.N - 1), um = max(0.08, min(0.92, W.um)); return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + 30 * 4 * u * (1 - u) + W.w * 44 * (0.35 + 0.65 * 4 * um * (1 - um)) * min(u / um, (1 - u) / (1 - um))]; };
    const pts = []; for (let i = 0; i < W.N; i++) pts.push(pt(i));
    W.pl = add(makeDriven('wire', pts, pts.map(() => 2.5), pl => { const C = pl.chains[0].nodes; for (let i = 0; i < W.N; i++) { const q = pt(i), n = pl.nodes[C[i]]; n.x = q[0]; n.y = q[1]; } }));
    W.pl.noDraw = true; W.pl.wire = W; return W;
  });

  // ------------------------------------------------------------- 3: the rooftops
  // the letters: each a box of neon, its top a ledge while it is lit. The T is dead, and hangs
  const letters = LETTERS.map(([ch, x, y], i) => {
    const dead = ch === 'T', q = { ch, x, y, dead, k: i < 2 ? i : i - 1, a: dead ? 0.13 : 0, state: 'on' };
    q.pl = add(makeMover(55, () => ({ x, y, a: q.a }), { n: 3, r: 4 })); q.pl.noDraw = true; q.pl.letter = q; return q;
  });
  // the searchlight's moths, strung along its beam
  const beamMoths = Array.from({ length: SLT.n }, (_, i) => { const b = makeBug('moth', SLT.x, SLT.y - 190 - i * 135, { calm: true, respawn: 4, r: 190 + i * 135 }); b.rad = 190 + i * 135; b.r = 13; bugs.push(b); return b; });
  const SL = { th: 0.35 };
  // pigeons: not prey. They sit, and go up when you come
  const flocks = [[2560, R1], [4190, R4], [4700, RB], [6090, RC], [12260, TR]].map(([x, y], k) => ({ x, y, k, up: 0, t: 0 }));

  // ------------------------------------------------------------- 4: the El
  const TRN = { state: 'away', F: F0, v: 0, t: 5, aboard: 0, knockT: 0, runs: 0 };
  const cars = Array.from({ length: NCAR }, (_, i) => { const pl = add(makeMover(CAR / 2, () => ({ x: TRN.F - CAR / 2 - i * PITCH, y: TR, a: 0 }), { n: 5, r: 5 })); pl.noDraw = true; pl.decor = true; pl.car = i; return pl; });
  // (between the cars, the bellows: lower, so a short jump is not a fall to the street)
  const links = Array.from({ length: NCAR - 1 }, (_, i) => { const pl = add(makeMover(GAP / 2 + 4, () => ({ x: TRN.F - CAR - i * PITCH - GAP / 2, y: TR + 34, a: 0 }), { n: 3, r: 4 })); pl.noDraw = true; pl.decor = true; pl.link = i; return pl; });
  // the moths that fly with it, to its headlamp
  const stream = Array.from({ length: 7 }, (_, j) => { const b = makeBug('moth', F0, TR - 175, { calm: true, alive: false, respawnT: 1e9, respawn: 3.5 }); b.rel = -1290 + j * 185; b.out = false; bugs.push(b); return b; });

  // ------------------------------------------------------------- 5: the drive-in
  const LC = { on: false, t: 0, u: 0, horn: 0 };
  const lotMoths = Array.from({ length: 15 }, (_, i) => { const b = makeBug('moth', 12800 + i * 58, -1560 - i * 54, { calm: true, alive: false, respawnT: 1e9, respawn: 4 }); b.hm = [b.x, b.y]; b.from = carX(min(NLOT - 1, floor(i * NLOT / 10))); bugs.push(b); return b; });
  const door = add(makeStem(END - 46, TOP, { height: 230, seed: 62, flower: 320, goal: true, leaves: false, branches: [{ at: 0.55, ang: -1.0, len: 90 }] }));

  const checkpoints = [...town.checkpoints, ...[[80, 0], [1500, 0], [2520, R1], [3200, R2], [4100, R4], [4640, RB], [5950, RC], [7330, TERM], [9600, streetY(9600)], [12120, LOT], [13640, LOT], [13930, TOP, 260]].map(([x, y, below]) => below ? { x, y, below } : { x, y })];   // (the screen's top: from the scaffold stair beside it or the chain up it, not from the lot under it)
  const hints = [
    ...town.hints,
    { x: 420, y: -330, title: 'THE NIGHT CITY', line: 'light draws prey · {act} strike the box on the lamp post' },
    { x: 1640, y: -420, title: 'THE STREET', line: 'the stoops and fire escapes · an awning throws you up to the wires · or light the lamps, and chain what gathers' },
    { x: 4700, y: RB - 330, title: 'HOTEL', line: 'a lit letter holds you · a dark one is not there · or the moths in the searchlight' },
    { x: 5780, y: RC - 560, title: 'THE BILLBOARD', line: '{act} the box on its leg: its light draws moths over the well' },
    { x: 7150, y: TERM - 300, title: 'THE EL', line: 'it comes out under you: drop to its roof · {down} duck the signal bars · the moths fly to its headlamp' },
    { x: 12270, y: TR - 330, title: 'THE DRIVE-IN', line: 'from the booth\'s roof, cross the projector\'s beam' },
    { x: 14000, y: TOP - 330, title: 'THE LAST REEL', line: 'a flower is a door · {up} the stem' },
  ];
  const secrets = [
    { id: 'petal', x: LETTERS[2][1], y: LETTERS[2][2] - 34, r: 72, title: 'THE PETAL', line: 'on the one letter that never lights' },
    { id: 'booth', x: 12560, y: BOOTH.floor - 50, r: 80, title: 'THE PROJECTION BOOTH', line: 'the reel\'s label, in pencil: "Them? No. Us."' },
    { id: 'painter', x: 1000, y: -366, r: 78, title: 'THE POSTER PAINTER', line: 'tonight\'s monster, on his easel · he drew it from life' },
    ...town.secrets,
  ];
  const OM = { x: 560, y: -390, t: -1 };   // the other mantis, on a roof behind the alley

  const riding = (m, pl) => m.state === 'ground' && m.surf && m.surf.ch.plant === pl;
  let clk = 0, prevX = TOWN0, film0 = null;   // (the picture starts as you come to the lot: on its first shot, the monster over the city)

  const world = {
    plants, bugs, water: [], ground, goal: door.flowers[0], checkpoints, checkpoint: checkpoints[0], hints, secrets,
    theme: 'nightcity', name: 'THE NIGHT CITY', goalName: 'THE LAST REEL', subtitle: 'they made a film of us',
    spawn: { x: TOWN0 + 170, y: -66 }, killY: 900, viewFloor: 60, bounds: { x0: TOWN0, x1: END },
    waterAt() { return null; },
    solidAt(x) { return stoneTop(x); },
    confine(m, px, py) { if (m.pos.x < 0) town.confine(m, px, py); },
    inCave: () => false,   // (goes with confine: the test player asks)
    town,
    city: { filmT: () => film0 === null ? 0 : clk - film0, route, lamps, wires, awnings, letters, beamMoths, SL, flocks, train: TRN, cars, links, stream, lot: LC, lotMoths, other: OM, clock: () => clk, streetY, letterState, beamAt, GANTRY, LOWBAR, TR, RAIL, FA, FB, BOOTH, LENS, SCR, knocks: 0 },

    update(dt, t, m, fx, inp) {
      clk += dt; town.update(dt, t, m, fx, inp);
      this.viewFloor += ((m.pos.x < -7560 ? 170 : m.pos.x > -3960 && m.pos.x < -2210 && m.pos.y > -120 ? 330 : 60) - this.viewFloor) * min(1, dt * 4);   // (the river; the station)
      if (film0 === null && m.pos.x > 11000) film0 = clk;
      const alive = m.state !== 'dead', near = (x, d = 1400) => abs(m.pos.x - x) < d;

      // ---- the lamps, and what comes to them
      for (const L of lamps) {
        let hit = false;
        for (const s of L.sw) { s.x = s.hx; s.y = s.hy; s.vx = s.vy = 0; if (!L.on && !s.alive) hit = true; }
        if (hit) {
          L.on = true; L.t = 0;
          for (const s of L.sw) { s.alive = false; s.respawnT = 1e9; }
          for (const b of L.moths) { b.alive = true; b.respawnT = 0; b.x = b.aw[0]; b.y = b.aw[1]; b.vx = b.vy = 0; b.hx = b.hm[0]; b.hy = b.hm[1]; b.flash = 0.5; b.noTarget = false; b.leave = 0; b.state = 'idle'; }
          if (fx) { fx.sfx('grab'); fx.sfx('rebound', 900); fx.ring(L.x, L.y, SOD, 150); fx.burst(L.x, L.y + 10, 12, [SOD, SODC, '#ffffff'], 200); }
        }
        if (L.on) {
          L.t += dt;
          const left = L.dur - L.t;
          L.lit = min(1, L.lit + dt * 5) * (left < 3 && sin(L.t * 31) + sin(L.t * 47) > 0.9 ? 0.45 : 1);
          // they hurry in at first: a moth alone drifts to a new place too slowly to be a way anywhere
          if (L.t < 1.6) for (const b of L.moths) if (b.alive) { const k = min(1, dt * 4.5); b.x += (b.hx - b.x) * k; b.y += (b.hy - b.y) * k; }
          if (left <= 0) {
            L.on = false;
            for (const s of L.sw) { s.alive = true; s.respawnT = 0; s.flash = 0.5; }
            for (const b of L.moths) { if (b.alive) { b.leave = 2.5; b.noTarget = true; b.hx = b.aw[0]; b.hy = b.aw[1]; } else b.respawnT = 1e9; }
            if (fx && near(L.x, 900)) fx.sfx('puff');
          }
        } else {
          L.lit = max(0, L.lit - dt * 4);
          for (const b of L.moths) if (b.leave > 0) { b.leave -= dt; b.flash = 0.66 * (1 - max(0, b.leave) / 2.5); if (b.leave <= 0 || !b.alive) { b.alive = false; b.respawnT = 1e9; b.noTarget = false; b.leave = 0; } }
        }
      }

      // ---- the wires: they hang under you; and at a pole you step from one to the next
      for (const W of wires) {
        const on = alive && riding(m, W.pl);
        W.w += ((on ? 1 : 0) - W.w) * min(1, dt * 6);
        if (!on) continue;
        W.um += ((m.pos.x - W.x0) / (W.x1 - W.x0) - W.um) * min(1, dt * 12);
        if (m.blockDir === 1 && inp && inp.stick.x > 0.3) {
          const nx = wires[W.k + 1];
          if (nx && nx.x0 === W.x1) m.setSurface({ ch: nx.pl.chains[0], k: 0, t: 0.04, side: -1 }, 1, inp.stick);
          else { m.leaveSurface(); m.vel.x = 190; m.vel.y = -150; }   // the last one ends at the water tower: on, onto it
        }
      }

      // ---- the letters
      for (const q of letters) {
        if (q.dead) { q.a = 0.13 + 0.012 * sin(clk * 1.3); continue; }
        const s = letterState(q.k, clk);
        if (s === q.state) continue;
        if (s === 'off') { q.pl.decor = true; if (m.surf && m.surf.ch.plant === q.pl) { m.leaveSurface(); if (fx) fx.sfx('release', 200); } if (fx && near(q.x, 800)) fx.sfx('puff'); }
        else if (q.state === 'off') q.pl.decor = false;
        else if (s === 'warn' && fx && near(q.x, 700)) fx.sfx('buzz');
        q.state = s;
      }

      // ---- the searchlight: its beam goes over, and its moths with it
      SL.th = 0.35 + 0.96 * sin(clk * 2 * PI / 8);
      for (const b of beamMoths) {
        b.hx = SLT.x + sin(SL.th) * b.rad; b.hy = SLT.y - cos(SL.th) * b.rad;
        if (b.alive) { const k = min(1, dt * 10); b.x += (b.hx - b.x) * k; b.y += (b.hy - b.y) * k; b.vx = b.vy = 0; }
      }

      // ---- the pigeons
      for (const f of flocks) {
        const d = hypot(m.pos.x - f.x, m.pos.y - f.y);
        if (!f.up && alive && d < 230) { f.up = 1; f.t = 0; if (fx) fx.sfx('release', 700); }
        else if (f.up) { f.t += dt; if (f.t > 9 && d > 700) f.up = 0; }
      }

      // ---- the El
      const T = TRN, onCar = alive && m.state === 'ground' && m.surf && m.surf.ch.plant.car !== undefined ? m.surf.ch.plant : null;
      const onTrain = !!onCar || (alive && m.state === 'ground' && m.surf && m.surf.ch.plant.link !== undefined);
      T.t += dt; T.knockT -= dt; T.offT = (T.offT || 0) - dt;
      if (T.state === 'away') {
        T.F = F0; T.v = 0;
        if (alive && T.t > 1.4 && m.pos.x > 6760 && m.pos.x < 12400 && m.pos.y < TERM + 300) { T.state = 'arrive'; T.t = 0; if (fx) { fx.sfx('checkpoint'); fx.sfx('boom', 0.25); fx.text(PORTAL + 60, TERM - 60, 'THE EL', CYAN, 20); } }
      } else if (T.state === 'arrive') {
        const D = 1.9, u = min(1, T.t / D), F = F0 + (FA - F0) * (1 - (1 - u) * (1 - u));
        T.v = (F - T.F) / dt; T.F = F;
        if (u >= 1) { T.state = 'dwell'; T.t = 0; T.v = 0; T.aboard = 0; if (fx) fx.sfx('puff'); }
      } else if (T.state === 'dwell') {
        // (a hop on the roof is still aboard)
        T.aboard = onTrain ? T.aboard + dt : alive && m.state === 'air' && m.pos.x > MOUTH && m.pos.x < T.F + 30 && m.pos.y < TR + 10 && T.aboard > 0 ? T.aboard + dt : 0;
        // (it keeps its timetable: eight seconds. But it will hold a while for whoever is standing on the roof over it)
        const waiting = alive && m.pos.x > 5850 && m.pos.x < PORTAL + 60 && m.pos.y < RC + 60;
        if (T.aboard > 0.5 || (!waiting && T.t > 8)) { T.state = 'run'; T.t = 0; T.runs++; if (fx) { fx.sfx('whistle'); fx.sfx('boom', 0.4); fx.shake(4); } }
      } else if (T.state === 'run') {
        T.v = min(VMAX, T.v + 500 * dt, max(30, sqrt(2 * 330 * max(0, FB - T.F))));
        T.F += T.v * dt;
        if (T.F >= FB) { T.F = FB; T.v = 0; T.state = 'stop'; T.t = 0; if (fx) { fx.sfx('puff'); fx.sfx('impact'); fx.shake(3); } }
      } else if (T.state === 'stop') {
        if (T.t > (onTrain ? 7 : 2.5)) { T.state = 'back'; T.t = 0; if (fx && near(T.F, 1600)) fx.sfx('whistle'); }
      } else {
        T.v = max(-VMAX * 1.7, T.v - 520 * dt, -max(30, sqrt(2 * 420 * max(0, T.F - F0))));
        T.F += T.v * dt;
        if (T.F <= F0) { T.F = F0; T.v = 0; T.state = 'away'; T.t = 0; }
      }
      // back on the terminal (a fall from it, or from the train): the train is recalled, out of sight, and comes again
      if ((T.state === 'run' || T.state === 'stop' || T.state === 'back') && alive && !onTrain && m.pos.x > 5850 && m.pos.x < PORTAL + 60 && m.pos.y < RC + 60 && T.F - NCAR * PITCH > m.pos.x + 1400) { T.state = 'away'; T.F = F0; T.v = 0; T.t = 1.4; }
      const out = T.state !== 'away';
      // (a car still in the terminal is not there to be stood on)
      for (const pl of cars) { const d = !out || T.F - pl.car * PITCH < PORTAL + 12 || T.offT > 0; if (d !== !!pl.decor) { pl.decor = d; if (d && m.surf && m.surf.ch.plant === pl) m.leaveSurface(); } }
      for (const pl of links) { const d = !out || T.F - CAR - pl.link * PITCH < PORTAL + 12 || T.offT > 0; if (d !== !!pl.decor) { pl.decor = d; if (d && m.surf && m.surf.ch.plant === pl) m.leaveSurface(); } }
      // the cab's lamp housing stands at the front of the first roof: you do not walk off the front of a train
      if (onCar && onCar.car === 0 && T.state !== 'stop') { const d = distToEnd(m.surf, 1); if (d < 46) { advance(m.surf, d - 46); if (m.gs > 0) m.gs = 0; } }
      // nor hop off it: over the cab's roof the air goes with the train (a hop forward comes down on it again)
      if (alive && m.state === 'air' && out && T.state !== 'back' && T.state !== 'stop' && m.pos.x > T.F - 60 && m.pos.x < T.F + 80 && m.pos.y < TR + 4 && m.pos.y > TR - 300 && m.vel.x > T.v) { m.vel.x = T.v; if (m.pos.x > T.F - 30) m.pos.x = T.F - 30; }
      // the signal bars: hung over the roofs, at the height of whoever stands on one. Duck, or jump
      // (a high bar is a signal plate hung from the gantry's beam: it is ducked under, not jumped)
      if (alive && abs(T.v) > 150 && T.knockT <= 0 && m.pos.y > TR - 230 && m.pos.y < TR + 10) {
        const duck = m.state === 'ground' && !!inp && inp.stick.y > 0.6;
        for (const gx of GANTRY) {
          if ((prevX - gx) * (m.pos.x - gx) > 0 || prevX === m.pos.x) continue;
          if (m.pos.y < (LOWBAR.has(gx) ? TR - 96 : TR - 230) || m.pos.y > TR + 10) continue;
          if (LOWBAR.has(gx) ? m.pos.y < TR - 62 : duck) { if (fx) fx.sfx('whiff'); continue; }
          const s = Math.sign(T.v);
          if (m.state === 'ground') m.leaveSurface();
          if (m.state === 'swing' || m.state === 'lunge') { m.grab = null; m.lungeBug = null; }
          // knocked off: back over the roof and down through it to the street under the trestle (the slow way to the lot)
          m.state = 'air'; m.pos.x = gx - s * 30; m.vel.x = T.v * 0.4 - s * 160; m.vel.y = -240; T.knockT = 0.7; T.offT = 1.1; world.city.knocks++;
          if (fx) { fx.sfx('knock'); fx.sfx('hurt'); fx.shake(7); fx.text(m.pos.x, m.pos.y - 90, 'DUCK!', '#ffd24a', 22); fx.burst(gx, TR - 50, 10, ['#ffd24a', '#ffffff'], 260); }
          break;
        }
      }
      for (const gx of GANTRY.slice(0, 4)) if (onTrain && T.v > 150 && prevX < gx - 380 && m.pos.x >= gx - 380 && fx) { fx.sfx('grab'); fx.text(gx, TR - 150, LOWBAR.has(gx) ? '▲ JUMP' : '▼ DUCK', '#ffd24a', 20); }
      prevX = m.pos.x;
      // the moths in its light: they keep its pace
      for (const b of stream) {
        const x = T.F + b.rel + 9 * sin(clk * 2.3 + b.rel), y = TR - 172 + 16 * sin(clk * 3.1 + b.rel * 0.01), o = out && x > PORTAL + 60;
        b.hx = x; b.hy = y;
        if (o !== b.out) { b.out = o; b.alive = o; b.respawnT = o ? 0 : 1e9; if (o) { b.x = x; b.y = y; b.flash = 0.4; } }
        else if (!o) { b.alive = false; b.respawnT = 1e9; }
        if (b.alive) { b.x = x; b.y = y; b.vx = T.v; b.vy = 0; }
      }
      if (fx && abs(T.v) > 250 && near(T.F - 700, 1500) && Math.random() < dt * 5) fx.burst(T.F - 40 - floor(Math.random() * NCAR) * PITCH, RAIL, 1, ['#bfe8ff', '#ffffff'], 150);

      // ---- the lot: cross the beam, and they all look up
      LC.u = alive ? beamAt(m.pos.x, m.pos.y) : 0;
      if (!LC.on && LC.u > 0.03 && LC.u < 0.95) { LC.on = true; LC.t = 0; LC.horn = 0; if (fx) { fx.shake(5); fx.text(m.pos.x, m.pos.y - 110, 'IT\'S REAL!', '#ffd24a', 24); } }
      if (LC.on) {
        LC.t += dt;
        // the horns, one after another along the rows
        if (LC.horn < NLOT && LC.t > LC.horn * 0.14) { LC.horn++; if (fx) { fx.sfx('buzz'); if (LC.horn % 3 === 1) fx.sfx('whistle'); } }
        lotMoths.forEach((b, i) => {
          if (b.up) { if (b.alive && LC.t < 3 + i * 0.1) { const k = min(1, dt * 3.2); b.x += (b.hx - b.x) * k; b.y += (b.hy - b.y) * k; } return; }
          if (LC.t < 0.25 + i * 0.1) return;
          b.up = true; b.alive = true; b.respawnT = 0; b.x = b.from + 30; b.y = LOT - 46; b.vx = b.vy = 0; b.hx = b.hm[0]; b.hy = b.hm[1]; b.flash = 0.4;
        });
      }

      // ---- the other mantis: once a visit, as you set out
      if (OM.t < 0) { if (alive && inp && m.pos.x > 260) OM.t = 0; } else if (OM.t < 12) OM.t += dt;
    },

    // the city's own tune; the train's, aboard it or beside it while it runs; the film's, in the lot
    music(m) {
      if (m.pos.x > 12080) return 'drivein';
      if (TRN.state === 'run' && abs(m.pos.x - (TRN.F - 600)) < 1500 && m.pos.y < RAIL + 120) return 'el';
      return null;
    },
    frame(m) {
      const x = m.pos.x, y = m.pos.y;
      if (x < -480) return town.frame(m);
      // the lot: the booth, the cars and the screen in one picture, so that the shadow on it is seen by whoever casts it
      if (x > 12200 && x < 13740) return { zoom: 0.46, ax: 13060, ay: min(-1850, y + 160), k: 0.92 };   // (and up the screen with you as you climb it)
      if (x > 12080) return { zoom: 0.7 };
      if (x > 7260 && y < RAIL + 60 && TRN.state !== 'away') return { zoom: 0.62 };
      if (x > 6900 && x <= 7400) return { zoom: 0.74 };
      // the well: its top and its floor, the moths and the far roof, in one picture
      if (x > 5900 && x <= 6900) return { zoom: 0.64, ax: max(6250, min(6600, x + 160)), ay: -1400, k: 0.6 };
      if (x > 4500 && x <= 5900) return { zoom: 0.7 };
      if (x > 1450 && x <= 4500) return { zoom: 0.8 };
      return { zoom: 0.7 };
    },

    drawSky(R, G, Wd, Ht) { drawSky(R, Wd, Ht); },
    drawBack(R, G, view) { drawTownBack(R, view, town, mantisPath); drawBack(R, G, view, world, SC()); },
    drawMid(R, G, view) { drawTownMid(R, view, town); drawMid(R, G, view, world, SC()); },
    drawFront(R, G, view) { drawFront(R, G, view, world, SC()); drawTownFront(R, view, town); },
  };
  let sc = null;
  const SC = () => sc || (sc = scenery(stoneTop));
  return world;
}

/* ================================================================ drawing */
const FONT = s => `700 ${s}px ui-monospace, Menlo, Consolas, monospace`;
// a word in neon tube: k 0..1 how lit
export function neon(ctx, str, x, y, size, col, k = 1, align = 'center') {
  ctx.font = FONT(size); ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  if (k > 0.02) {
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = col;
    ctx.globalAlpha = 0.1 * k; ctx.lineWidth = size * 0.3; ctx.strokeText(str, x, y);
    ctx.globalAlpha = 0.5 * k; ctx.lineWidth = size * 0.09; ctx.strokeText(str, x, y);
    ctx.globalAlpha = 0.85 * k; ctx.fillStyle = '#ffffff'; ctx.fillText(str, x, y);
    ctx.globalCompositeOperation = 'source-over';
  } else { ctx.globalAlpha = 0.35; ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.strokeText(str, x, y); }
  ctx.globalAlpha = 1; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
const SIGNS = [[-250, -250, 'BAR', 54, PINK, 1.1], [1250, -240, 'JAZZ', 50, CYAN, 2.3], [1660, -190, 'DINER', 40, PINK, 0.4], [2180, -196, 'RADIO·TV', 30, CYAN, 3.1], [8600, -1290, 'LOANS', 44, CYAN, 1.7], [9420, -1360, 'EATS', 46, PINK, 0.2], [10850, -1420, 'GAS', 44, CYAN, 2.9]];

/* The scenery that never moves, built once into paths: each piece knows where it is (so
   only what is in view is drawn), what to fill and what to light. */
function scenery(stoneTop) {
  const back = [], mid = [], front = [];
  const piece = (list, x0, x1) => { const q = { x0, x1, fills: [], lines: [] }; list.push(q); return q; };
  const seg = (p, ...pts) => { p.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]); };

  // ---- the buildings behind the way: dark, a window lit here and there, a tank or an aerial on top
  const row = (xa, xb, base, hmin, hmax, seed) => {
    let q = null, f, e, warm, tv, pk;
    // (dark windows are only a little less dark than the wall, not outlined: a grid of outlines behind the way was busier than the way)
    let dk;
    const flush = () => { if (q) { q.fills.push([f, '#0b0a1a'], [dk, '#16142c', 0.9], [warm, '#ffc070', 0.2], [tv, '#7fdcff', 0.2], [pk, '#ff6ab4', 0.2]); q.lines.push([e, 'rgba(120,130,220,0.22)', '#dfe4ff', 0.7, 0.4]); } };
    for (let x = xa, k = seed; x < xb; k++) {
      const wd = 200 + hash(k * 2.3) * 220, b = base(x + wd / 2), h = hmin + hash(k * 5.1) * (hmax - hmin);
      if (!q || x > q.x0 + 900) { flush(); q = piece(back, x - 40, x); f = P(); e = P(); warm = P(); tv = P(); pk = P(); dk = P(); }
      q.x1 = x + wd + 40;
      f.rect(x, b - h, wd, h + 40); seg(e, x, b - h, x + wd, b - h); seg(e, x - 6, b - h + 12, x + wd + 6, b - h + 12);
      for (let c = 0; c < floor((wd - 30) / 52); c++) for (let r = 0; r < floor((h - 50) / 70); r++) {
        const u = hash(k * 7.3 + c * 3.1 + r * 11.7), wx = x + 22 + c * 52, wy = b - h + 34 + r * 70;
        (u < 0.2 ? warm : u < 0.27 ? tv : u < 0.3 ? pk : dk).rect(wx, wy, 26, 38);
      }
      const u = hash(k * 9.7);
      if (u < 0.4) { const tx = x + wd * 0.3; f.rect(tx, b - h - 96, 70, 60); f.moveTo(tx - 8, b - h - 96); f.lineTo(tx + 35, b - h - 126); f.lineTo(tx + 78, b - h - 96); f.closePath(); seg(e, tx - 8, b - h - 96, tx + 35, b - h - 126, tx + 78, b - h - 96); seg(e, tx + 8, b - h, tx + 12, b - h - 36); seg(e, tx + 62, b - h, tx + 58, b - h - 36); }
      else if (u < 0.75) { const ax = x + wd * 0.6; seg(e, ax, b - h, ax, b - h - 90); seg(e, ax - 24, b - h - 78, ax + 24, b - h - 78); seg(e, ax - 16, b - h - 60, ax + 16, b - h - 60); seg(e, ax - 10, b - h - 44, ax + 10, b - h - 44); }
      x += wd - 2;   // (shoulder to shoulder: the far city through a gap was a scatter of broken window bits)
    }
    flush();
  };
  row(-520, 7200, x => min(0, stoneTop(x) ?? 0), 420, 820, 1);
  row(7460, 11950, x => streetY(x), 260, 660, 200);

  // ---- 1: the alley: the fire escape (its landing is the ledge), the painter's window, bins
  {
    const q = piece(back, 820, 1180), e = P(), win = P(), ea = P();
    for (const x of [900, 1100]) seg(e, x, -330, x, -520);
    seg(e, 900, -370, 1100, -370); seg(e, 900, -520, 1100, -520);
    for (let x = 920; x < 1100; x += 22) seg(e, x, -330, x, -370);
    for (let y = -300; y < -20; y += 28) seg(e, 912, y, 944, y); seg(e, 912, -330, 912, -20); seg(e, 944, -330, 944, -20);
    win.rect(960, -470, 110, 130); seg(ea, 960, -470, 1070, -470, 1070, -340, 960, -340, 960, -470);
    q.fills.push([win, '#ffc070', 0.32]); q.lines.push([e, IRON, '#e6ecff', 0.9, 0.7], [ea, SOD, SODC, 0.9, 0.7]);
    // on the easel: tonight's monster
    const sk = P(); seg(sk, 990, -350, 1002, -452, 1046, -452, 1058, -350); seg(sk, 1002, -452, 1046, -452, 1046, -372, 1002, -372, 1002, -452);
    q.lines.push([sk, 'rgba(60,30,10,0.9)', '#3a2010', 1.2, 0.0]);
    const mp = P(); mantisPath(mp, 1020, -376, 0.56, 1, 0.4); q.ink = [mp, sk];
    const m2 = piece(mid, 890, 1110), l = P(); seg(l, 900, -330, 1100, -330); m2.lines.push([l, SOD, SODC, 1.5, 1]);
    const b = piece(back, 60, 640), bf = P(), be = P();
    bf.rect(340, -86, 190, 86); seg(be, 334, -86, 536, -86); seg(be, 340, -86, 340, 0); seg(be, 530, -86, 530, 0); seg(be, 334, -86, 350, -104, 520, -104, 536, -86);
    for (const x of [120, 190]) { bf.rect(x, -64, 44, 64); seg(be, x - 3, -64, x + 47, -64); seg(be, x, -64, x, 0); seg(be, x + 44, -64, x + 44, 0); }
    b.fills.push([bf, '#0d0c1c']); b.lines.push([be, IRON, '#e6ecff', 0.8, 0.5]);
  }
  // ---- 2: shop fronts under the awnings, the poles the wires run to, the billboard
  {
    for (const [x] of AWN) { const q = piece(back, x - 120, x + 120), f = P(), e = P(); f.rect(x - 86, -112, 172, 112); seg(e, x - 86, -112, x - 86, 0); seg(e, x + 86, -112, x + 86, 0); e.rect(x - 60, -92, 76, 60); e.rect(x + 30, -92, 40, 92); q.fills.push([f, '#0d0c1c'], [(() => { const w = P(); w.rect(x - 60, -92, 76, 60); return w; })(), '#ffc070', 0.22]); q.lines.push([e, IRON, '#e6ecff', 0.8, 0.5]); }
    const poles = [[1780, 0, -300], [2440, R1, -440], [3100, R2, -710], [3760, R3, -980]];
    for (const [x, y0, y1] of poles) { const q = piece(back, x - 50, x + 50), e = P(); seg(e, x, y0, x, y1 - 34); seg(e, x - 34, y1 - 4, x + 34, y1 - 4); seg(e, x - 26, y1 - 22, x + 26, y1 - 22); for (const s of [-30, -12, 12, 30]) seg(e, x + s, y1 - 4, x + s, y1 - 12); q.lines.push([e, 'rgba(170,150,130,0.6)', '#fff0e0', 1.1, 0.7]); }
    const q = piece(back, 3240, 3660), f = P(), e = P();
    f.rect(3270, -1030, 360, 176); seg(e, 3270, -1030, 3630, -1030, 3630, -854, 3270, -854, 3270, -1030);
    for (const x of [3310, 3450, 3590]) { seg(e, x, -854, x, R2); } seg(e, 3310, -854, 3450, R2); seg(e, 3450, -854, 3590, R2); seg(e, 3450, -854, 3310, R2); seg(e, 3590, -854, 3450, R2);
    seg(e, 3420, -1030, 3420, -1056, 3404, -1056);
    q.fills.push([f, '#12101f']); q.lines.push([e, IRON, '#e6ecff', 0.9, 0.6]); q.bill = true;
  }
  // ---- the fire escapes on the flights (in front: you go up behind their rails)
  for (const [x0, y0, n, tread, rise] of FLIGHTS) {
    const q = piece(front, x0 - 20, x0 + tread * n + 20), e = P();
    for (let i = 0; i < n; i++) { const x = x0 + tread * i, y = y0 - rise * (i + 1); seg(e, x, y - 34, x + tread, y - 34); seg(e, x, y, x, y - 34); seg(e, x + tread / 2, y, x + tread / 2, y - 34); if (i) seg(e, x, y - 34, x, y + rise - 34); }
    q.lines.push([e, 'rgba(120,140,220,0.4)', '#dfe4ff', 0.8, 0.55]);
  }
  // ---- the buildings you walk on: their windows, below each roof (in front: on the dark of the ground)
  const SPANS = [[2480, 2950, R1], [3130, 3600, R2], [3780, 4050, R3], [4050, 4520, R4], [4610, 4900, RB], [5890, GB0, RC], [6830, 7380, TERM]];
  SPANS.forEach(([x0, x1, y], k) => {
    const q = piece(front, x0, x1), warm = P(), tv = P(), dim = P(), e = P();
    seg(e, x0 + 6, y + 16, x1 - 6, y + 16);
    for (let c = 0; c < floor((x1 - x0 - 30) / 62); c++) for (let r = 0; r < 4; r++) { const u = hash(k * 13.1 + c * 4.7 + r * 9.3); (u < 0.28 ? warm : u < 0.38 ? tv : dim).rect(x0 + 28 + c * 62, y + 44 + r * 84, 30, 46); }
    q.fills.push([warm, '#ffc070', 0.3], [tv, '#7fdcff', 0.26], [dim, '#1a1830', 0.9]); q.lines.push([e, 'rgba(255,179,71,0.35)', SODC, 0.7, 0.5]);
  });
  // ---- 3: the water tower (its top is the ledge), the footbridge's girders, the sign's truss, the searchlight's stand
  {
    const q = piece(back, 4250, 4450), f = P(), e = P();
    f.rect(4296, -1160, 108, 130); seg(e, 4296, -1160, 4296, -1030, 4404, -1030, 4404, -1160); for (const y of [-1128, -1094, -1060]) seg(e, 4296, y, 4404, y);
    for (const x of [4306, 4394]) seg(e, x, -1030, x - (x < 4350 ? 10 : -10), R4); seg(e, 4306, -1030, 4400, R4); seg(e, 4394, -1030, 4300, R4);
    q.fills.push([f, '#12101f']); q.lines.push([e, 'rgba(170,150,130,0.6)', '#fff0e0', 1, 0.7]);
    const m2 = piece(mid, 4280, 4420), l = P(); seg(l, 4290, -1170, 4410, -1170); m2.lines.push([l, SOD, SODC, 1.5, 1]);
    const br = piece(front, 4990, 5620), g = P(); seg(g, 4990, BRG + 22, 5620, BRG + 22); seg(g, 4990, BRG + 70, 5620, BRG + 70); for (let x = 4990; x < 5620; x += 70) seg(g, x, BRG + 22, x + 35, BRG + 70, x + 70, BRG + 22);
    br.lines.push([g, 'rgba(120,140,220,0.4)', '#dfe4ff', 0.8, 0.5]);
    const tr = piece(back, 4900, 5900), t = P();
    seg(t, 4900, RB - 6, 5890, RC - 6); seg(t, 4900, RB + 60, 5890, RC + 60);
    for (let k = 0; k <= 11; k++) { const x = 4900 + 90 * k, y = RB - 6 + (RC - RB) * (x - 4900) / 990; seg(t, x, y, x, y + 66); if (k < 11) seg(t, x, y + 66, x + 90, y + (RC - RB) * 90 / 990); }
    for (const [ch, x, y] of LETTERS) if (ch !== 'T') { const by = RB - 6 + (RC - RB) * (x - 4900) / 990; seg(t, x - 40, y + 150, x - 40, by); seg(t, x + 40, y + 150, x + 40, by); }
    tr.lines.push([t, 'rgba(120,140,220,0.3)', '#dfe4ff', 0.7, 0.45]);
    // the billboard over the well: its frame, its legs, the tank beside it (its top a ledge), the bins at the well's foot
    const bb = piece(back, 5860, GB0 + 20), bf = P(), be = P();
    bf.rect(BILL.x0, BILL.y0, BILL.x1 - BILL.x0, BILL.y1 - BILL.y0);
    seg(be, BILL.x0, BILL.y1, BILL.x1, BILL.y1); seg(be, BILL.x0 - 6, BILL.y1 + 10, BILL.x1 + 6, BILL.y1 + 10);
    for (const x of [BILL.x0 + 24, (BILL.x0 + BILL.x1) / 2, BILL.x1 - 24]) seg(be, x, BILL.y1 + 10, x, RC);
    seg(be, BILL.x0 + 24, BILL.y1 + 10, (BILL.x0 + BILL.x1) / 2, RC); seg(be, BILL.x1 - 24, BILL.y1 + 10, (BILL.x0 + BILL.x1) / 2, RC);
    bf.rect(5876, RC - 152, 50, 110); seg(be, 5876, RC - 42, 5876, RC - 152); seg(be, 5926, RC - 42, 5926, RC - 152); for (const y of [RC - 118, RC - 84]) seg(be, 5876, y, 5926, y);
    for (const x of [5882, 5920]) seg(be, x, RC - 42, x + (x < 5900 ? -6 : 6), RC);
    for (const x of [GB0 + 14, GB0 + 62]) { bf.rect(x, WELL - 46, 40, 46); seg(be, x - 3, WELL - 46, x + 43, WELL - 46); }
    bb.fills.push([bf, '#12101f']); bb.lines.push([be, IRON, '#e6ecff', 0.9, 0.6]);
    const bm = piece(mid, 5880, BILL.x1 + 10), bl = P(); seg(bl, BILL.x0, BILL.y0, BILL.x1, BILL.y0); seg(bl, 5872, RC - 160, 5930, RC - 160); bm.lines.push([bl, SOD, SODC, 1.5, 1]);
    const sl = piece(back, SLT.x - 60, SLT.x + 60), s = P(); seg(s, SLT.x - 26, RB, SLT.x, SLT.y + 14, SLT.x + 26, RB); seg(s, SLT.x - 14, RB - 30, SLT.x + 14, RB - 30);
    sl.lines.push([s, IRON, '#e6ecff', 1, 0.7]);
  }
  // ---- 4: the terminal's mouth (in front, on its wall), the trestle, the buffers
  {
    const q = piece(front, PORTAL - 130, PORTAL + 20), f = P(), e = P();
    f.moveTo(MOUTH, RAIL); f.lineTo(MOUTH, TR - 4); f.quadraticCurveTo(MOUTH + 20, TR - 22, PORTAL, TR - 22); f.lineTo(PORTAL, RAIL); f.closePath();
    seg(e, MOUTH, RAIL, MOUTH, TR - 4); e.moveTo(MOUTH, TR - 4); e.quadraticCurveTo(MOUTH + 20, TR - 22, PORTAL, TR - 22);
    for (let y = RAIL - 30; y > TR; y -= 34) seg(e, MOUTH - 8, y, MOUTH, y);
    q.fills.push([f, '#0a0c18']); q.lines.push([e, 'rgba(255,179,71,0.7)', SODC, 1, 0.75]);
    for (let x = PORTAL; x < FB + 100; x += 900) {
      const t = piece(back, x, x + 900), g = P(), r = P();
      seg(r, x, RAIL, min(x + 900, FB + 100), RAIL);
      seg(g, x, RAIL + 12, min(x + 900, FB + 100), RAIL + 12); seg(g, x, RAIL + 40, min(x + 900, FB + 100), RAIL + 40);
      for (let k = 0; k < 15; k++) { const a = x + k * 60; if (a > FB + 40) break; seg(g, a, RAIL + 12, a + 30, RAIL + 40, a + 60, RAIL + 12); }
      for (let k = 0; k < 3; k++) { const a = x + 150 + k * 300, sy = stoneTop(a) ?? streetY(a); if (a > FB + 60 || sy - RAIL < 70) continue; seg(g, a - 14, RAIL + 40, a - 22, sy); seg(g, a + 14, RAIL + 40, a + 22, sy); for (let y = RAIL + 60; y < sy - 30; y += 50) seg(g, a - 15 - (y - RAIL - 40) * 0.03, y, a + 17 + (y + 50 - RAIL - 40) * 0.03, min(sy, y + 50)); }
      t.lines.push([g, 'rgba(110,130,210,0.38)', '#dfe4ff', 0.9, 0.5], [r, 'rgba(190,220,255,0.75)', '#ffffff', 1, 0.7]);
    }
    const b = piece(back, FB, FB + 140), bf = P(); bf.rect(FB + 26, RAIL - 50, 30, 50); seg(bf, FB + 20, RAIL - 34, FB + 62, RAIL - 34); b.lines.push([bf, 'rgba(255,90,90,0.7)', '#ffe0e0', 1, 0.7]);
    // the signal bars
    for (const gx of GANTRY) {
      const g = piece(mid, gx - 60, gx + 120), e2 = P(), bar = P(), sy = stoneTop(gx + 84) ?? streetY(gx + 84);
      seg(e2, gx + 84, sy, gx + 84, TR - 190, gx - 20, TR - 190); seg(e2, gx + 84, TR - 150, gx + 44, TR - 190);
      seg(e2, gx - 20, TR - 190, gx - 20, TR - 82); seg(e2, gx + 20, TR - 190, gx + 20, TR - 82);
      const by = LOWBAR.has(gx) ? TR - 34 : TR - 82, bh = LOWBAR.has(gx) ? 30 : 30;   // a low bar hangs at your feet: it is jumped, not ducked
      if (LOWBAR.has(gx)) { seg(e2, gx - 20, TR - 82, gx - 20, by); seg(e2, gx + 20, TR - 82, gx + 20, by); }
      bar.rect(gx - 30, by, 60, bh); for (let k = 0; k < 4; k++) seg(bar, gx - 30 + k * 16, by + bh, gx - 14 + k * 16, by);
      // the high one's plate fills the gantry to its beam: there is no jumping it
      if (!LOWBAR.has(gx)) { bar.rect(gx - 22, TR - 190, 44, 108); for (let y = TR - 176; y < TR - 90; y += 22) seg(bar, gx - 22, y + 14, gx + 22, y); }
      g.fills.push([(() => { const f2 = P(); f2.rect(gx - 30, by, 60, bh); if (!LOWBAR.has(gx)) f2.rect(gx - 22, TR - 190, 44, 108); return f2; })(), '#1c1606']);
      g.lines.push([e2, IRON, '#e6ecff', 1, 0.7], [bar, '#ffd24a', '#fff6d0', 1.2, 1]);
    }
  }
  // ---- the roadworks: the pit's own dug sides (not a hole through to the sky), its pipes and shoring;
  // a striped sawhorse each side of each pit, and a lamp on it
  for (const [px, pw] of PITS) {
    const b = piece(back, px - 10, px + pw + 10), f = P(), e = P(), pipe = P(), sy = min(streetY(px), streetY(px + pw)) - 40, fy = streetY(px) + PIT_D;
    f.rect(px - 4, sy, pw + 8, fy - sy + 30);
    for (let x = px + 40; x < px + pw - 20; x += 90) seg(e, x, sy + 40, x, fy);                         // the shoring
    seg(e, px, sy + 90, px + pw, sy + 90); seg(e, px, sy + 200, px + pw, sy + 200);
    pipe.rect(px, fy - 120, pw, 26); seg(pipe, px, fy - 160, px + pw, fy - 160);                        // a main, and a cable
    b.fills.push([f, '#0c0a16']); b.lines.push([e, 'rgba(170,150,130,0.35)', '#fff0e0', 0.9, 0.4], [pipe, 'rgba(120,140,220,0.4)', '#dfe4ff', 0.9, 0.5]);
  }
  for (const [px, pw] of PITS) {
    const q = piece(mid, px - 80, px + pw + 80), e = P(), st = P(), lp = P();
    for (const [x, y] of [[px - 40, streetY(px)], [px + pw + 40, streetY(px + pw)]]) {
      seg(e, x - 34, y, x - 24, y - 52); seg(e, x + 34, y, x + 24, y - 52); seg(e, x - 30, y - 52, x + 30, y - 52); seg(e, x - 30, y - 38, x + 30, y - 38);
      for (let k = 0; k < 4; k++) seg(st, x - 26 + k * 16, y - 38, x - 18 + k * 16, y - 52);
      lp.moveTo(x + 6, y - 60); lp.arc(x, y - 60, 6, 0, PI * 2);
    }
    q.lines.push([e, 'rgba(255,240,220,0.7)', '#ffffff', 1, 0.7], [st, '#ff5050', '#ffe0e0', 1.4, 0.9], [lp, '#ffb347', '#fff0d8', 1.4, 1]);
  }
  // ---- 5: the lot: the sign you step onto, the booth, the cars, the speaker posts, the fence
  {
    const q = piece(back, 12140, 12400), f = P(), e = P();
    f.rect(12180, TR, 170, 120); seg(e, 12180, TR + 120, 12350, TR + 120); seg(e, 12180, TR, 12180, TR + 120); seg(e, 12350, TR, 12350, TR + 120);
    for (const x of [12220, 12310]) seg(e, x, TR + 120, x, LOT);
    f.moveTo(12200, TR + 150); f.lineTo(12320, TR + 150); f.lineTo(12350, TR + 172); f.lineTo(12320, TR + 194); f.lineTo(12200, TR + 194); f.closePath();
    q.fills.push([f, '#12101f']); q.lines.push([e, IRON, '#e6ecff', 0.9, 0.6]);
    const m2 = piece(mid, 12170, 12360), l = P(); seg(l, 12180, TR, 12350, TR); m2.lines.push([l, SOD, SODC, 1.5, 1]);
    const b = piece(back, BOOTH.x0 - 30, BOOTH.x1 + 30), bf = P(), be = P(), bw = P();
    bf.rect(BOOTH.x0 + 16, BOOTH.roof, BOOTH.x1 - BOOTH.x0 - 32, LOT - BOOTH.roof);
    seg(be, BOOTH.x0 + 16, LOT, BOOTH.x0 + 16, BOOTH.roof); seg(be, BOOTH.x1 - 16, LOT, BOOTH.x1 - 16, BOOTH.roof);
    bw.rect(BOOTH.x0 + 40, BOOTH.floor - 118, BOOTH.x1 - BOOTH.x0 - 80, 110);
    // the projector, its two reels; a door below
    const pj = P(); pj.rect(12580, BOOTH.floor - 70, 70, 40); seg(pj, 12650, BOOTH.floor - 60, 12670, BOOTH.floor - 66, 12670, BOOTH.floor - 40, 12650, BOOTH.floor - 44);
    pj.moveTo(12618, BOOTH.floor - 92); pj.arc(12596, BOOTH.floor - 92, 22, 0, PI * 2); pj.moveTo(12656, BOOTH.floor - 96); pj.arc(12638, BOOTH.floor - 96, 18, 0, PI * 2);
    seg(pj, 12600, BOOTH.floor - 30, 12590, BOOTH.floor); seg(pj, 12630, BOOTH.floor - 30, 12640, BOOTH.floor);
    be.rect(BOOTH.x0 + 60, LOT - 104, 56, 104);
    b.fills.push([bf, '#100e1c'], [bw, '#ffc070', 0.2]); b.lines.push([be, IRON, '#e6ecff', 0.9, 0.6], [pj, 'rgba(255,220,170,0.8)', '#ffffff', 0.9, 0.8]);
    const bm = piece(mid, BOOTH.x0 - 10, BOOTH.x1 + 10), bl = P(); seg(bl, BOOTH.x0, BOOTH.roof, BOOTH.x1, BOOTH.roof); seg(bl, BOOTH.x0 + 30, BOOTH.floor, BOOTH.x1 - 30, BOOTH.floor); bm.lines.push([bl, SOD, SODC, 1.5, 1]);
    const c = piece(back, carX(0) - 80, carX(NLOT - 1) + 80), cf = P(), ce = P(), sp = P();
    for (let i = 0; i < NLOT; i++) {
      const x = carX(i), y = LOT;
      // a long low car, a fin at the back
      const pts = [x - 38, y - 10, x - 40, y - 26, x - 34, y - 40, x - 22, y - 30, x - 8, y - 30, x + 2, y - 48, x + 26, y - 48, x + 36, y - 30, x + 48, y - 27, x + 50, y - 10];
      cf.moveTo(pts[0], pts[1]); for (let k = 2; k < pts.length; k += 2) cf.lineTo(pts[k], pts[k + 1]); cf.closePath(); seg(ce, ...pts);
      for (const wx of [x - 22, x + 30]) { ce.moveTo(wx + 9, y - 8); ce.arc(wx, y - 8, 9, 0, PI * 2); }
      seg(sp, x - 52, y, x - 52, y - 54); sp.rect(x - 58, y - 64, 12, 12);
    }
    c.fills.push([cf, '#141226']); c.lines.push([ce, 'rgba(160,180,255,0.6)', '#eef0ff', 0.9, 0.7], [sp, IRON, '#e6ecff', 0.7, 0.5]);
  }
  // ---- the screen's legs and its back frame; its top (the ledge); the scaffold stair beside it (in front: on its dark)
  {
    const q = piece(back, SCR.x0 - 40, 13780), e = P();
    for (let x = SCR.x0 + 40; x < SCR.x1; x += 120) { seg(e, x, SCR.y1, x, LOT); seg(e, x, SCR.y1, x + 60, LOT); seg(e, x, SCR.y1, x - 60, LOT); }
    seg(e, SCR.x0 - 10, TOP + 14, 13760, TOP + 14); seg(e, SCR.x1, TOP + 14, SCR.x1, SCR.y1);
    for (let x = SCR.x1 + 10; x < 13760; x += 36) seg(e, x, TOP, x + 18, TOP + 14, x + 36, TOP);
    q.lines.push([e, 'rgba(120,140,220,0.36)', '#dfe4ff', 0.8, 0.5]);
    const m2 = piece(mid, SCR.x0 - 20, 13770), l = P(); seg(l, SCR.x0 - 10, TOP, 13760, TOP); m2.lines.push([l, SOD, SODC, 1.5, 1]);
    const [x0, y0, n, tread, rise] = STAIR, f = piece(front, x0, END), g = P();
    for (let i = 0; i < n; i++) { const x = x0 + tread * i, y = y0 - rise * (i + 1); seg(g, x, y - 34, x + tread, y - 34); seg(g, x, y, x, y - 34); if (i) seg(g, x, y - 34, x, y + rise - 34); }
    for (let y = TOP + 60; y < LOT; y += 90) { seg(g, 13930, y, END - 20, y); seg(g, 13930, y, 13930 + (END - 13950) / 2, y + 90, END - 20, y); }
    seg(g, 13930, TOP + 20, 13930, LOT + 60); seg(g, END - 20, TOP + 20, END - 20, LOT + 60);
    f.lines.push([g, 'rgba(120,140,220,0.36)', '#dfe4ff', 0.8, 0.5]);
  }
  return { back, mid, front };
}
function drawPieces(ctx, list, view) {
  for (const q of list) {
    if (q.x1 < view.x0 || q.x0 > view.x1) continue;
    for (const [p, style, a] of q.fills) { ctx.globalAlpha = a ?? 1; ctx.fillStyle = style; ctx.fill(p); }
    ctx.globalAlpha = 1;
    for (const [p, edge, core, w, k] of q.lines) if (k > 0) glow(ctx, p, edge, core, w, k);
    if (q.ink) { ctx.strokeStyle = 'rgba(40,20,8,0.9)'; ctx.lineWidth = 2.2; for (const p of q.ink) ctx.stroke(p); }
  }
}

// the glow the city puts on the bottom of its sky, and two far beams turning
function drawSky(R, Wd, Ht) {
  const { ctx } = R, t = R.t;
  const g = ctx.createLinearGradient(0, Ht * 0.5, 0, Ht);
  g.addColorStop(0, 'rgba(255,63,164,0)'); g.addColorStop(0.75, 'rgba(255,63,164,0.1)'); g.addColorStop(1, 'rgba(255,179,71,0.2)');
  ctx.fillStyle = g; ctx.fillRect(0, Ht * 0.5, Wd, Ht * 0.5);
  ctx.globalCompositeOperation = 'lighter';
  for (const [fx, ph, col] of [[0.22, 0, '120,200,255'], [0.74, 2, '255,150,210']]) {
    const x = Wd * fx - R.cam.x * R.z * 0.02, a = sin(t * 0.21 + ph) * 0.5, L = Ht * 0.95;
    ctx.fillStyle = `rgba(${col},0.035)`; ctx.beginPath(); ctx.moveTo(x, Ht * 0.92); ctx.lineTo(x + sin(a - 0.03) * L, Ht * 0.92 - cos(a - 0.03) * L); ctx.lineTo(x + sin(a + 0.03) * L, Ht * 0.92 - cos(a + 0.03) * L); ctx.closePath(); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

function drawBack(R, G, view, w, sc) {
  const { ctx } = R, t = R.t, C = w.city, see = (a, b) => b > view.x0 && a < view.x1;
  if (see(SCR.x0, SCR.x1)) drawFilm(ctx, C.filmT() + 0.5, G.mantis, C.lot);   // the picture, behind the lot
  drawPieces(ctx, sc.back, view);

  // ---- the neon over the shop fronts: each flickers to its own fault
  for (const [x, y, str, size, col, ph] of SIGNS) {
    if (!see(x - 200, x + 200)) continue;
    const f = sin(t * 0.9 + ph * 3) + sin(t * 13 + ph);
    neon(ctx, str, x, y, size, col, f < -1.5 ? 0.25 : 1);
  }
  // ---- the billboard: tonight, at the drive-in
  if (see(3270, 3630)) {
    const k = 0.12 + 0.88 * C.lamps[3].lit;
    ctx.globalAlpha = 0.35 + 0.65 * k; neon(ctx, 'DRIVE-IN TONIGHT', 3450, -1004, 24, SOD, k);
    neon(ctx, 'THE MANTIS', 3414, -946, 40, PINK, k);
    const mp = P(); mantisPath(mp, 3586, -866, 1.1, -1, 0.6); glow(ctx, mp, '#9dffb0', '#f0fff0', 1.1, 0.25 + 0.75 * k);
    neon(ctx, 'IT CAME FROM THE GARDEN', 3414, -890, 15, CYAN, k);
  }
  // ---- the billboard over the well: dark until its floodlight is lit
  if (see(BILL.x0 - 40, BILL.x1 + 40)) {
    const L = C.lamps.find(q => q.bill2), k = 0.12 + 0.88 * L.lit, cx = (BILL.x0 + BILL.x1) / 2;
    ctx.globalAlpha = 0.4 + 0.6 * k;
    neon(ctx, 'NO MORE', cx, BILL.y0 + 46, 26, CYAN, k);
    neon(ctx, 'MOTHS!', cx, BILL.y0 + 110, 48, PINK, k);
    neon(ctx, 'cedar balls · 10\u00a2', cx, BILL.y0 + 186, 16, SOD, k);
    ctx.globalAlpha = 1;
  }
  // ---- the other mantis, on a roof behind the alley, by a flower in a pot: it looks round, steps in, and the flower shuts
  const O = C.other;
  if (see(O.x - 300, O.x + 300)) {
    const tt = O.t, s = 0.6, roof = P(), fx = O.x + 70, fy = O.y - 52;
    roof.moveTo(O.x - 230, O.y + 2); roof.lineTo(O.x + 230, O.y + 2); roof.moveTo(O.x - 180, O.y + 2); roof.lineTo(O.x - 180, O.y - 70); roof.lineTo(O.x - 120, O.y - 70); roof.lineTo(O.x - 120, O.y + 2);
    roof.moveTo(fx - 14, O.y + 2); roof.lineTo(fx - 10, O.y - 16); roof.lineTo(fx + 10, O.y - 16); roof.lineTo(fx + 14, O.y + 2);
    ctx.fillStyle = '#0c0b1c'; ctx.fillRect(O.x - 230, O.y + 2, 460, 200); glow(ctx, roof, 'rgba(140,150,255,0.4)', '#e0e6ff', 0.8, 0.5);
    const open = tt < 0 ? 1 : 1 - smooth((tt - 4.2) / 1.2), go = tt < 0 ? 0 : smooth((tt - 2.8) / 1.3);
    const fl = P(), pr = 7 + 15 * open;
    for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2 + t * 0.2; fl.moveTo(fx, fy); fl.lineTo(fx + cos(a - 0.34) * pr, fy + sin(a - 0.34) * pr); fl.lineTo(fx + cos(a) * pr * 1.25, fy + sin(a) * pr * 1.25); fl.lineTo(fx + cos(a + 0.34) * pr, fy + sin(a + 0.34) * pr); fl.closePath(); }
    fl.moveTo(fx, fy + 8); fl.lineTo(fx, O.y - 16);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,122,224,${0.1 + 0.22 * open})`; ctx.beginPath(); ctx.arc(fx, fy, 12 + 26 * open, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    glow(ctx, fl, '#ff7ae0', '#fff0fa', 0.9, 0.5 + 0.5 * open);
    if (go < 1) { const look = tt < 0 ? 1 : 1 - 2 * smooth((tt - 0.2) / 0.5) + 2 * smooth((tt - 2.2) / 0.5); drawOther(ctx, O.x - 10 + 72 * go, O.y - 20 * go, 0.8 * (1 - 0.72 * go), look, go * go); }
  }
  // ---- the searchlight's beam
  if (see(SLT.x - 1100, SLT.x + 1100)) {
    const th = C.SL.th, L = 1040, wd = 0.075;
    ctx.globalCompositeOperation = 'lighter';
    for (const [k, a] of [[1, 0.05], [0.45, 0.07]]) { ctx.fillStyle = `rgba(190,225,255,${a})`; ctx.beginPath(); ctx.moveTo(SLT.x, SLT.y); ctx.lineTo(SLT.x + sin(th - wd * k) * L, SLT.y - cos(th - wd * k) * L); ctx.lineTo(SLT.x + sin(th + wd * k) * L, SLT.y - cos(th + wd * k) * L); ctx.closePath(); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
    const d = P(); d.moveTo(SLT.x + cos(th) * 26, SLT.y + sin(th) * 26); d.lineTo(SLT.x - cos(th) * 26, SLT.y - sin(th) * 26); d.lineTo(SLT.x - cos(th) * 20 - sin(th) * 30, SLT.y - sin(th) * 20 + cos(th) * 30); d.lineTo(SLT.x + cos(th) * 20 - sin(th) * 30, SLT.y + sin(th) * 20 + cos(th) * 30); d.closePath();
    ctx.fillStyle = '#12101f'; ctx.fill(d); glow(ctx, d, '#bfe2ff', '#ffffff', 1, 0.9);
  }
  // ---- the lot's name, and the headlights when they come on
  if (see(12100, 13600)) {
    neon(ctx, 'DRIVE', 12265, TR + 40, 40, PINK, sin(t * 11) + sin(t * 0.7) < -1.6 ? 0.3 : 1);
    neon(ctx, '-IN-', 12265, TR + 86, 34, CYAN, 1);
    neon(ctx, 'TONIGHT', 12262, TR + 172, 22, SOD, 1);
    const LC = C.lot;
    if (LC.on) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < NLOT; i++) {
        const k = smooth((LC.t - i * 0.14) / 0.2); if (k <= 0) continue;
        const x = carX(i) + 50, y = LOT - 20;
        ctx.fillStyle = `rgba(255,236,190,${0.07 * k})`; ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + 250, y - 150); ctx.lineTo(x + 250, y + 16); ctx.closePath(); ctx.fill();
        ctx.fillStyle = `rgba(255,244,214,${0.9 * k})`; ctx.beginPath(); ctx.arc(x, y, 5, 0, PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(255,236,190,${0.16 * k})`; ctx.beginPath(); ctx.arc(x, y, 22, 0, PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  // ---- the beam the picture comes down
  if (see(LENS.x - 60, SCR.x1 + 60)) {
    const fl = 0.8 + 0.2 * hash(floor(t * 20)), xo = SCR.x0 + (SCR.x1 - SCR.x0) * SCR.open;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(200,220,255,${0.06 * fl})`; ctx.beginPath(); ctx.moveTo(LENS.x, LENS.y - 10); ctx.lineTo(xo, SCR.y0); ctx.lineTo(SCR.x1, SCR.y0); ctx.lineTo(SCR.x1, SCR.y1); ctx.lineTo(xo, SCR.y1); ctx.lineTo(LENS.x, LENS.y + 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(200,220,255,${0.04 * fl})`; ctx.beginPath(); ctx.moveTo(LENS.x, LENS.y - 4); ctx.lineTo(xo, SCR.y0 + 150 + 40 * sin(t * 3)); ctx.lineTo(xo, SCR.y1 - 150 + 40 * sin(t * 2.3)); ctx.lineTo(LENS.x, LENS.y + 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(235,242,255,${0.8 * fl})`; ctx.beginPath(); ctx.arc(LENS.x - 8, LENS.y, 7, 0, PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  // ---- in the booth: the reels turn; the label
  if (see(BOOTH.x0, BOOTH.x1)) {
    const sp = P();
    for (const [x, y, r] of [[12596, BOOTH.floor - 92, 22], [12638, BOOTH.floor - 96, 18]]) for (let k = 0; k < 3; k++) { const a = t * 2.4 + k * PI / 3; sp.moveTo(x - cos(a) * r, y - sin(a) * r); sp.lineTo(x + cos(a) * r, y + sin(a) * r); }
    glow(ctx, sp, 'rgba(255,220,170,0.7)', '#ffffff', 0.7, 0.7);
    ctx.fillStyle = 'rgba(255,240,210,0.85)'; ctx.fillRect(12496, BOOTH.floor - 60, 66, 30);
    ctx.fillStyle = '#20140a'; ctx.font = FONT(9); ctx.textAlign = 'center'; ctx.fillText('THEM? NO.', 12529, BOOTH.floor - 47); ctx.fillText('US.', 12529, BOOTH.floor - 36); ctx.textAlign = 'left';
  }
}

function drawLamp(ctx, L, t) {
  const p = P(), k = L.lit, { x, y } = L;
  if (L.foot) { const [fx, fy] = L.foot; p.moveTo(fx - 7, fy); p.lineTo(fx - 3, fy - 30); p.lineTo(fx, y - 18); p.quadraticCurveTo(fx + 4, y - 42, x - 8, y - 22); p.moveTo(fx + 7, fy); p.lineTo(fx + 3, fy - 30); }
  else if (L.wallX) { p.moveTo(L.wallX, y - 30); p.lineTo(x, y - 22); p.moveTo(L.wallX, y + 10); p.lineTo(x + 20, y - 24); }
  p.moveTo(x - 26, y - 6); p.lineTo(x - 12, y - 22); p.lineTo(x + 12, y - 22); p.lineTo(x + 26, y - 6); p.closePath();
  if (L.box) { const [bx, by] = L.box; p.rect(bx - 12, by - 16, 24, 32); p.moveTo(bx, by - 16); p.lineTo(bx, by - 40); if (!L.foot) { p.lineTo(bx, by + 60); } p.moveTo(bx - 2, by + 2); p.lineTo(bx + (k > 0.5 ? 8 : -8), by - 10); }
  glow(ctx, p, k > 0.5 ? SOD : 'rgba(170,160,190,0.7)', SODC, 1, 0.7 + 0.3 * k);
  if (L.box) { ctx.fillStyle = k > 0.5 ? '#7dffb8' : '#ff5050'; ctx.fillRect(L.box[0] - 3, L.box[1] + 7, 6, 5); }
  if (k > 0.02) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,190,90,${0.055 * k})`; ctx.beginPath(); ctx.moveTo(x - 20, y - 4); ctx.lineTo(x - 150, y + 330); ctx.lineTo(x + 150, y + 330); ctx.lineTo(x + 20, y - 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(255,190,90,${0.07 * k})`; ctx.beginPath(); ctx.arc(x, y, 170, 0, PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(255,200,110,${0.14 * k})`; ctx.beginPath(); ctx.arc(x, y, 70, 0, PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(255,236,190,${0.9 * k})`; ctx.beginPath(); ctx.ellipse(x, y - 2, 16, 7, 0, 0, PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
}
const GLYPH = { H: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 0.5, 1, 0.5]], O: [[0, 0, 1, 0, 1, 1, 0, 1, 0, 0]], T: [[0, 0, 1, 0], [0.5, 0, 0.5, 1]], E: [[1, 0, 0, 0, 0, 1, 1, 1], [0, 0.5, 0.7, 0.5]], L: [[0, 0, 0, 1, 1, 1]] };

function drawTrain(ctx, T, t, view) {
  if (T.state === 'away') return;
  ctx.save(); ctx.beginPath(); ctx.rect(MOUTH, view.y0 - 400, view.x1 - MOUTH + 1400, view.y1 - view.y0 + 800); ctx.clip();
  drawTrainCars(ctx, T, t, view);
  ctx.restore();
}
function drawTrainCars(ctx, T, t, view) {
  const bob = i => abs(T.v) > 40 ? 1.6 * sin(t * 13 + i * 2.1) : 0;
  for (let i = NCAR - 1; i >= 0; i--) {
    const x1 = T.F - i * PITCH, x0 = x1 - CAR, y = TR + bob(i);
    if (x1 < view.x0 - 500 || x0 > view.x1 || x1 < MOUTH) continue;
    const body = P(), win = P(), det = P(), roof = P();
    const nose = i === 0 ? 26 : 0;
    body.moveTo(x0, y + 8); body.lineTo(x1 - nose, y + 8); body.lineTo(x1, y + 46); body.lineTo(x1, RAIL - 22); body.lineTo(x0, RAIL - 22); body.closePath();
    for (let k = 0; k < 6; k++) win.rect(x0 + 22 + k * 46, y + 36, 32, 40);
    det.moveTo(x0, y + 92); det.lineTo(x1, y + 92); det.moveTo(x0, y + 100); det.lineTo(x1, y + 100);
    det.rect(x0 + CAR / 2 - 16, y + 30, 32, RAIL - 22 - y - 34);
    for (const tx of [x0 + 66, x1 - 66]) { det.rect(tx - 40, RAIL - 22, 80, 10); for (const s of [-22, 22]) { det.moveTo(tx + s + 10, RAIL - 9); det.arc(tx + s, RAIL - 9, 10, 0, PI * 2); } }
    roof.moveTo(x0, y); roof.lineTo(x1 - nose, y);
    ctx.fillStyle = '#0c1422'; ctx.fill(body);
    ctx.fillStyle = `rgba(255,216,150,${0.5 + 0.08 * sin(t * 30 + i)})`; ctx.fill(win);
    glow(ctx, det, 'rgba(63,232,255,0.55)', CYANC, 0.9, 0.7);
    glow(ctx, body, 'rgba(150,170,230,0.5)', '#eef0ff', 0.8, 0.6);
    glow(ctx, roof, SOD, SODC, 1.6, 1);
    if (i < NCAR - 1) { const b = P(); b.rect(x0 - GAP, y + 34, GAP, RAIL - 30 - y - 34); for (let k = 1; k < 4; k++) { b.moveTo(x0 - GAP + k * GAP / 4, y + 34); b.lineTo(x0 - GAP + k * GAP / 4, RAIL - 30); } ctx.fillStyle = '#080c16'; ctx.fill(b); glow(ctx, b, 'rgba(150,170,230,0.45)', '#eef0ff', 0.7, 0.6); const l = P(); l.moveTo(x0 - GAP, y + 34); l.lineTo(x0, y + 34); glow(ctx, l, SOD, SODC, 1.2, 0.8); }
    if (i === 0) {
      // the cab: the lamp housing on the roof, and the lamp, and what it lights
      const h = P(); h.moveTo(x1 - 44, y); h.lineTo(x1 - 40, y - 30); h.lineTo(x1 - 12, y - 30); h.lineTo(x1 - 4, y + 10); h.closePath();
      ctx.fillStyle = '#0c1422'; ctx.fill(h); glow(ctx, h, 'rgba(150,170,230,0.7)', '#eef0ff', 1, 0.9);
      const d = T.v < -20 ? 0.35 : 1, lx = x1 - 8, ly = y - 14;
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,240,200,${0.07 * d})`; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 620, ly - 150); ctx.lineTo(lx + 620, ly + 190); ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgba(255,240,200,${0.08 * d})`; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 340, ly - 50); ctx.lineTo(lx + 340, ly + 70); ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgba(255,236,190,${0.18 * d})`; ctx.beginPath(); ctx.arc(lx, ly, 46, 0, PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,250,230,${0.95 * d})`; ctx.beginPath(); ctx.arc(lx, ly, 9, 0, PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
  }
}

function drawMid(R, G, view, w, sc) {
  const { ctx } = R, t = R.t, C = w.city, see = (a, b) => b > view.x0 && a < view.x1;
  drawPieces(ctx, sc.mid, view);
  ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255,179,71,0.1)'; ctx.lineWidth = 16; ctx.stroke(C.route);
  ctx.strokeStyle = 'rgba(255,200,120,0.22)'; ctx.lineWidth = 5; ctx.stroke(C.route);
  ctx.globalCompositeOperation = 'source-over';

  // ---- the lamps
  for (const L of C.lamps) if (see(L.x - 260, L.x + 260) && L.y < view.y1 + 200 && L.y > view.y0 - 400) drawLamp(ctx, L, t);

  // ---- the awnings: striped canvas on two arms
  for (const [x, y] of AWN) {
    if (!see(x - 100, x + 100)) continue;
    const p = P(), st = P(), dy = 0.1 * 72;
    p.moveTo(x - 72, y - dy); p.lineTo(x + 72, y + dy); p.lineTo(x + 72, y + dy + 16); p.lineTo(x - 72, y - dy + 16); p.closePath();
    for (let k = -3; k <= 3; k++) { const sx = x + k * 20, sy = y + 0.1 * k * 20; st.moveTo(sx, sy); st.lineTo(sx, sy + 16); }
    const sc2 = P(); for (let k = -4; k < 4; k++) { const sx = x + k * 18 + 9, sy = y + 0.1 * (k * 18 + 9) + 16; sc2.moveTo(sx - 9, sy); sc2.quadraticCurveTo(sx, sy + 12, sx + 9, sy); }
    ctx.fillStyle = '#3a0a24'; ctx.fill(p); glow(ctx, st, 'rgba(255,63,164,0.6)', PINKC, 0.8, 0.6); glow(ctx, sc2, PINK, PINKC, 0.8, 0.7);
    const top = P(); top.moveTo(x - 72, y - dy); top.lineTo(x + 72, y + dy); glow(ctx, top, PINK, PINKC, 1.6, 1);
  }
  // ---- the wires: the one you walk, and its two fellows behind it
  for (const W of C.wires) {
    if (!see(W.x0, W.x1)) continue;
    const N = W.pl.nodes, Ch = W.pl.chains[0].nodes, p = P(), o = P();
    p.moveTo(N[Ch[0]].x, N[Ch[0]].y); for (let i = 1; i < Ch.length; i++) p.lineTo(N[Ch[i]].x, N[Ch[i]].y);
    for (const dy of [-18, -8]) { o.moveTo(W.x0, W.y0 + dy); o.quadraticCurveTo((W.x0 + W.x1) / 2, (W.y0 + W.y1) / 2 + dy + 62, W.x1, W.y1 + dy); }
    if (W.k === 4) {
      // the washing line: sheets and shirts pegged on it, swinging a little
      glow(ctx, p, 'rgba(235,235,255,0.8)', '#ffffff', 1.1, 0.9);
      const wash = P();
      for (const [i, wd, h] of [[1, 46, 70], [3, 30, 44], [5, 56, 84], [7, 34, 40]]) {
        const a = N[Ch[i]], b = N[Ch[i + 1]], u = 0.3, x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u, sw = 5 * sin(t * 1.7 + i);
        wash.moveTo(x, y); wash.lineTo(x + wd, y + (b.y - a.y) * wd / (b.x - a.x)); wash.lineTo(x + wd + sw, y + h); wash.lineTo(x + sw, y + h); wash.closePath();
      }
      ctx.fillStyle = 'rgba(200,205,235,0.16)'; ctx.fill(wash); ctx.strokeStyle = 'rgba(220,225,255,0.45)'; ctx.lineWidth = 1; ctx.stroke(wash);
      continue;
    }
    ctx.strokeStyle = 'rgba(150,160,220,0.35)'; ctx.lineWidth = 1.2; ctx.stroke(o);
    glow(ctx, p, CYAN, CYANC, 1.3, 0.95);
  }
  // ---- HOTEL
  if (see(4950, 5820)) for (const q of C.letters) {
    const k = q.dead ? 0 : q.state === 'on' ? 1 : q.state === 'warn' ? (sin(t * 43) + sin(t * 29) > 0 ? 1 : 0.2) : 0;
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.a);
    const box = P(); box.rect(-55, 0, 110, 150);
    const g = P(); for (const s of GLYPH[q.ch]) { g.moveTo(-34 + s[0] * 68, 26 + s[1] * 98); for (let i = 2; i < s.length; i += 2) g.lineTo(-34 + s[i] * 68, 26 + s[i + 1] * 98); }
    ctx.fillStyle = k > 0.5 ? 'rgba(48,8,30,0.85)' : 'rgba(10,9,20,0.6)'; ctx.fill(box);
    if (q.dead) {
      // dark, and there: it hangs from the truss by a bolt and a wire
      ctx.strokeStyle = 'rgba(170,170,200,0.5)'; ctx.lineWidth = 1.4; ctx.stroke(box); ctx.strokeStyle = 'rgba(255,63,164,0.3)'; ctx.lineWidth = 3; ctx.stroke(g);
      const top = P(); top.moveTo(-55, 0); top.lineTo(55, 0); ctx.strokeStyle = 'rgba(200,200,230,0.75)'; ctx.lineWidth = 2; ctx.stroke(top);
      const wr = P(); wr.moveTo(40, 0); wr.lineTo(34, -70); wr.moveTo(-50, 0); wr.lineTo(-46, -24); ctx.strokeStyle = 'rgba(150,160,220,0.4)'; ctx.lineWidth = 1; ctx.stroke(wr);
    } else if (k > 0.05) {
      glow(ctx, box, 'rgba(255,63,164,0.5)', PINKC, 0.9, 0.5 * k); glow(ctx, g, PINK, '#ffffff', 2.6, k);
      const top = P(); top.moveTo(-55, 0); top.lineTo(55, 0); glow(ctx, top, PINK, PINKC, 1.8, k);
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,63,164,${0.07 * k})`; ctx.beginPath(); ctx.arc(0, 75, 120, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    } else { ctx.strokeStyle = 'rgba(120,110,150,0.22)'; ctx.lineWidth = 1; ctx.setLineDash([5, 7]); ctx.stroke(box); ctx.setLineDash([]); ctx.strokeStyle = 'rgba(255,63,164,0.13)'; ctx.lineWidth = 2; ctx.stroke(g); }
    ctx.restore();
  }
  // ---- the petal, on the dead letter, until it is taken
  const pet = w.secrets[0];
  if (!pet.found && see(pet.x - 60, pet.x + 60)) {
    const p = P(), x = pet.x + 6, y = pet.y + 4 + sin(t * 1.6) * 4;
    p.moveTo(x, y - 18); p.quadraticCurveTo(x + 15, y - 4, x, y + 18); p.quadraticCurveTo(x - 15, y - 4, x, y - 18);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,122,224,0.14)'; ctx.beginPath(); ctx.arc(x, y, 36, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(255,150,230,0.5)'; ctx.fill(p); glow(ctx, p, '#ff7ae0', '#fff0fa', 1, 1);
  }
  // ---- pigeons
  for (const f of C.flocks) {
    if (!see(f.x - 700, f.x + 700)) continue;
    const p = P();
    for (let i = 0; i < 4; i++) {
      const bx = f.x + (i - 1.5) * 26 + 8 * hash(f.k * 3 + i);
      if (!f.up) { const pk = sin(t * 3 + i * 2 + f.k) > 0.8 ? 4 : 0; p.moveTo(bx - 9, f.y - 8); p.lineTo(bx + 5, f.y - 13); p.lineTo(bx + 10, f.y - 16 + pk); p.lineTo(bx + 6, f.y - 5); p.closePath(); p.moveTo(bx, f.y - 5); p.lineTo(bx, f.y); continue; }
      if (f.t > 3.2) continue;
      const u = f.t, dir = i % 2 ? 1 : -1, x = bx + dir * (60 + 150 * hash(i + f.k)) * u + 20 * sin(u * 5 + i), y = f.y - 14 - (190 + 60 * i) * u + 40 * u * u, fl = sin(u * 26 + i * 2) * 13;
      p.moveTo(x - 14, y - fl); p.lineTo(x, y); p.lineTo(x + 14, y - fl); p.moveTo(x - 4, y + 2); p.lineTo(x + 6 * dir, y - 2);
    }
    ctx.globalAlpha = f.up ? max(0, 1 - f.t / 3.2) : 1; ctx.strokeStyle = 'rgba(190,200,240,0.8)'; ctx.lineWidth = 1.8; ctx.stroke(p); ctx.globalAlpha = 1;
  }
  // ---- the signal bars' lamps, the train
  if (see(PORTAL - 200, FB + 300)) {
    for (const gx of GANTRY) if (see(gx - 60, gx + 60)) { ctx.fillStyle = sin(t * 9) > 0 ? '#ff4040' : '#5a1010'; ctx.beginPath(); ctx.arc(gx, TR - 96, 7, 0, PI * 2); ctx.fill(); }
    // the lamp in the portal before it comes
    const T = C.train;
    if (T.state === 'arrive' && see(PORTAL - 100, PORTAL + 400)) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,240,200,0.1)'; ctx.beginPath(); ctx.moveTo(PORTAL - 60, TR + 20); ctx.lineTo(PORTAL + 520, TR - 60); ctx.lineTo(PORTAL + 520, RAIL + 30); ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
    drawTrain(ctx, T, t, view);
  }
}

// the film: a giant mantis over a city, in black and white, three shots and round again
function drawFilm(ctx, t, m, LC) {
  const { x0, x1, y0, y1 } = SCR, W = x1 - x0, H = y1 - y0, cx = (x0 + x1) / 2;
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, W, H); ctx.clip();
  // the wide shot (eight seconds), the close one (seven), the title card (four), and round again
  const tc = t % 19, shot = tc < 8 ? 0 : tc < 15 ? 1 : 2, u = shot === 0 ? tc / 8 : shot === 1 ? (tc - 8) / 7 : (tc - 15) / 4;
  const fl = 0.84 + 0.16 * hash(floor(t * 20)), ink = '#0b0f18';
  const grey = v => `rgb(${v * fl | 0},${v * 1.06 * fl | 0},${v * 1.14 * fl | 0})`;
  ctx.fillStyle = grey(shot === 2 ? 168 : 150); ctx.fillRect(x0, y0, W, H);
  if (shot === 0) {
    // the wide shot: it comes over the roofs
    ctx.fillStyle = grey(190); ctx.beginPath(); ctx.arc(x0 + W * 0.8, y0 + H * 0.24, 44, 0, PI * 2); ctx.fill();
    ctx.globalAlpha = 0.3; ctx.fillStyle = '#ffffff';
    for (const [bx, ph] of [[0.2, 0], [0.62, 2]]) { const a = sin(t * 0.8 + ph) * 0.5; ctx.beginPath(); ctx.moveTo(x0 + W * bx, y1); ctx.lineTo(x0 + W * bx + sin(a - 0.05) * H * 1.2, y1 - cos(a - 0.05) * H * 1.2); ctx.lineTo(x0 + W * bx + sin(a + 0.05) * H * 1.2, y1 - cos(a + 0.05) * H * 1.2); ctx.closePath(); ctx.fill(); }
    ctx.globalAlpha = 1;
    const mp = P(), mx = x0 + W * (0.16 + 0.42 * u), my = y1 - 66 + 5 * sin(t * 3);
    mantisPath(mp, mx, my, 3, 1, sin(t * 0.9));
    ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineWidth = 12; ctx.lineJoin = 'round'; ctx.stroke(mp); ctx.fill(mp);
    const city = P(); for (let k = 0; k < 16; k++) { const bw = W / 16, bh = 50 + 110 * hash(k * 3.3); city.rect(x0 + k * bw, y1 - bh, bw + 1, bh); }
    ctx.fillStyle = '#05070c'; ctx.fill(city);
    ctx.fillStyle = grey(210); for (let k = 0; k < 16; k++) for (let r = 0; r < 3; r++) if (hash(k * 5 + r * 9) < 0.4) ctx.fillRect(x0 + k * W / 16 + 10 + (r % 2) * 16, y1 - 40 - r * 24 + 60 * (hash(k * 3.3) - 1) * 0 + 4, 7, 10);
    for (let k = 0; k < 3; k++) { const px = x0 + ((u * 1.6 + k * 0.3) % 1) * W, py = y0 + 60 + k * 34; ctx.fillStyle = ink; ctx.fillRect(px, py, 22, 4); ctx.fillRect(px + 6, py - 6, 5, 16); }
  } else if (shot === 1) {
    // the close shot: the head turns, and looks out of the screen
    const hx = cx + 60 * sin(t * 0.7), hy = y0 + H * 0.5, s = 150, look = smooth((u - 0.3) / 0.3);
    ctx.fillStyle = ink; ctx.beginPath(); ctx.moveTo(hx - s * 1.25, hy - s * 0.82); ctx.lineTo(hx + s * 1.25, hy - s * 0.82); ctx.lineTo(hx + s * 0.16, hy + s * 1.0); ctx.lineTo(hx - s * 0.16, hy + s * 1.0); ctx.closePath(); ctx.fill();
    ctx.fillRect(hx - 40, hy + s * 0.9, 80, H);
    ctx.strokeStyle = ink; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(hx - s * 0.4, hy - s * 0.82); ctx.quadraticCurveTo(hx - s * 0.9, hy - s * 1.6, hx - s * 1.5, hy - s * 1.5); ctx.moveTo(hx + s * 0.4, hy - s * 0.82); ctx.quadraticCurveTo(hx + s * 0.9, hy - s * 1.6, hx + s * 1.5, hy - s * 1.5); ctx.stroke();
    for (const sd of [-1, 1]) {
      const ex = hx + sd * s * 0.84, ey = hy - s * 0.5;
      ctx.fillStyle = grey(225); ctx.beginPath(); ctx.ellipse(ex, ey, s * 0.34, s * 0.25, sd * 0.5, 0, PI * 2); ctx.fill();
      ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(ex - sd * s * 0.12 * (1 - look) + (1 - look) * 14, ey + 6 * look, 11 + 5 * look, 0, PI * 2); ctx.fill();
    }
    ctx.strokeStyle = grey(150); ctx.lineWidth = 6; const jw = 10 + 8 * sin(t * 5); ctx.beginPath(); ctx.moveTo(hx - 20, hy + s * 0.8); ctx.lineTo(hx - jw, hy + s * 0.98); ctx.moveTo(hx + 20, hy + s * 0.8); ctx.lineTo(hx + jw, hy + s * 0.98); ctx.stroke();
  } else {
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = FONT(74); ctx.fillText('THE MANTIS', cx + 2 * sin(t * 40), y0 + H * 0.4);
    ctx.font = FONT(30); ctx.fillText('IT CAME FROM THE GARDEN', cx, y0 + H * 0.62);
    ctx.font = FONT(17); ctx.fillText(u > 0.5 ? 'filmed entirely from life' : 'a picture in MANTISCOPE', cx, y0 + H * 0.78);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }
  // ---- and across it, forty feet tall, whoever is in the beam
  // (a picture at night is dimmer than the street lit round it: the way you go stays the brightest thing)
  ctx.fillStyle = 'rgba(6,8,18,0.58)'; ctx.fillRect(x0, y0, W, H);
  if (LC.u > 0 && m.state !== 'dead') {
    const kb = min(1, (m.pos.x - LENS.x) / (x0 + W * SCR.open - LENS.x)), s = max(1.5, min(4.4, 0.8 / LC.u)), cyb = LENS.y + ((y0 + y1) / 2 - LENS.y) * kb, hb = 14 + (H / 2 - 14) * kb;
    const sx = x0 + W * smooth((LC.u - 0.03) / 0.94), sy = y0 + H * max(0, min(1, (m.pos.y + 22 - (cyb - hb)) / (2 * hb))) + 22 * s * 0.4;
    const sp = P(); shadowPath(sp, sx, sy, s, m.vel.x < -20 ? -1 : 1, m.pos.x * 0.07, m.state !== 'ground', !!m.flutter);
    ctx.fillStyle = 'rgba(4,6,10,0.88)'; ctx.strokeStyle = 'rgba(4,6,10,0.5)'; ctx.lineWidth = 2.5 * s; ctx.lineJoin = 'round'; ctx.stroke(sp); ctx.fill(sp);
  }
  // scratches, the gate's shake
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.2; ctx.beginPath();
  for (let k = 0; k < 3; k++) { const sx = x0 + W * hash(floor(t * 9) + k * 7.7); if (hash(floor(t * 9) * 1.3 + k) < 0.5) { ctx.moveTo(sx, y0); ctx.lineTo(sx + 3, y1); } }
  ctx.stroke();
  ctx.restore();
  const fr = P(); fr.rect(x0, y0, W, H); glow(ctx, fr, 'rgba(210,225,255,0.8)', '#ffffff', 1.4, 0.8);
}

function drawFront(R, G, view, w, sc) {
  const { ctx } = R, t = R.t, C = w.city, see = (a, b) => b > view.x0 && a < view.x1;
  drawPieces(ctx, sc.front, view);

  // ---- the wet street: what is lit lies in it, in streaks
  ctx.globalCompositeOperation = 'lighter';
  for (const L of C.lamps) {
    if (L.lit < 0.05 || !L.foot || !see(L.x - 60, L.x + 60)) continue;
    const gy = L.foot[1];
    for (let k = 0; k < 4; k++) { ctx.fillStyle = `rgba(255,190,90,${(0.16 - 0.03 * k) * L.lit})`; ctx.fillRect(L.x - 26 + k * 3 + 3 * sin(t * 2 + k), gy + 5 + k * 13, 52 - k * 6, 5); }
  }
  for (const [x, y, , , col] of SIGNS) {
    if (!see(x - 80, x + 80)) continue;
    const gy = x < PORTAL ? 0 : streetY(x);
    ctx.fillStyle = col; for (let k = 0; k < 4; k++) { ctx.globalAlpha = 0.1 - 0.02 * k; ctx.fillRect(x - 46 + k * 5 + 3 * sin(t * 1.7 + k + x), gy + 6 + k * 14, 92 - k * 10, 5); }
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

}

export default {
  id: 'nightcity', name: 'THE NIGHT CITY',
  par: 67,                       // into town 22 s (tools/worlds/nightcity.mjs nightcitytown: right held, jump tapped); from the alley 44.6 to 45.8 s over three runs (the test bot: it flies the searchlight and the billboard)
  calm: 'nightcity',
  ambience: 'harbour',
  theme: {
    sky: [[0, '#010106'], [0.45, '#060514'], [0.74, '#150a26'], [0.92, '#34103a'], [1, '#5c1c3c']],
    body: 'none', stars: true, clouds: false, particles: 'none', layerVPar: 0.12, starCol: '200,210,255',
    layerCol: ['#0a0a1e', '#0b0a1c', '#0c0a1a'], layerEdge: ['rgba(63,232,255,0.14)', 'rgba(255,63,164,0.14)', 'rgba(255,179,71,0.2)'], haze: '44,14,54',
    greenCol: ['rgba(63,232,255,0.3)', 'rgba(63,232,255,0.45)', 'rgba(63,232,255,0.7)'], roofCol: ['rgba(255,63,164,0.5)', 'rgba(255,63,164,0.6)', 'rgba(255,63,164,0.8)'], bloomCol: ['rgba(255,190,110,0.25)', 'rgba(255,190,110,0.36)', 'rgba(255,190,110,0.5)'],
    layerGlow: 'rgba(255,214,150,',
    stemFill: '#07120f', stemEdge: '#5fe0b0', stemCore: '#e6fff4',
    leafFill: '#0a241c', leafEdge: '#58e0a0', leafCore: '#dcffee', vein: 'rgba(88,224,160,0.36)',
    bladeEdge: '#9be870', bladeCore: '#f0ffd8', vineEdge: '#3fe8ff',
    padFill: '#0c2e2a', padEdge: '#62f0c0', padCore: '#e0fff4',
    ground: 'stone', groundFill: '#08070f', groundEdge: '#ffb347', groundCore: '#fff0d8', tuft: 'rgba(255,179,71,0.2)',
    water: 'rgba(4,6,22,0.93)', waterEdge: '#3fe8ff', waterCore: '#e0fbff', glint: '255,150,210',
    facet: 'rgba(63,232,255,0.16)', cattail: '#2a1a16', cattailEdge: '#ffc870',
    banner: '#ff3fa4', island: '#08070f', islandEdge: 'rgba(255,179,71,0.45)',
  },
  air: { mist: '255,90,180', mistA: 0.05, rays: '120,220,255', raysA: 0.03, lantern: '255,226,180' },
  bloom: ['#ff6ab4', '#7fe8ff', '#ffd27a'],
  layerItem, layerPath,
  /* In C, all three. The city's own, in the Dorian (the blues' minor) and in triplets, so it
     swings: a walking bass on the beats, a ride on the hat, a muted lead. The El's, the same
     at twice the pace, in on a crash. And the drive-in's, C gone harmonic minor and slow: a
     high wavering lead over a choir, as a monster picture's music was. */
  moods: {
    nightcity: { bpm: 104, steps: 12, root: 60, mode: 'dorian', prog: [0, 0, 3, 0, 4, 3, 0, 4],
      lead: { inst: 'pulse12', oct: 1, rhythm: 'x....x..x...', vol: 0.26 },
      bass: { inst: 'bass', pat: 'R..3..5..O..', vol: 0.5 },
      comp: { inst: 'pluck', kind: 'chord', pat: '.....x.....x', vol: 0.15 },
      pad: { inst: 'pad', vol: 0.07, dark: true },
      drums: { hat: 'x..x.xx..x.x', shaker: '...x.....x..' }, echo: 0.3 },
    el: { bpm: 172, steps: 12, root: 60, mode: 'dorian', prog: [0, 3, 0, 4, 0, 3, 6, 4], enter: 'crash',
      lead: { inst: 'pulse', oct: 1, rhythm: 'x.xx.xx.xx.x', vol: 0.3 },
      bass: { inst: 'bass', pat: 'R.O3.O5.OO.5', vol: 0.5 },
      comp: { inst: 'brass', kind: 'chord', pat: 'x....x..x...', vol: 0.15 },
      drums: { kick: 'x.....x.....', snare: '...X.....X..', hat: 'x.xx.xx.xx.x', tom: '..........xx' }, echo: 0.16 },
    drivein: { bpm: 76, steps: 16, root: 60, mode: 'harmonic', prog: [0, 5, 0, 4, 0, 5, 3, 4],
      lead: { inst: 'flute', oct: 2, rhythm: 'x.......x...x...', vol: 0.36 },
      bass: { inst: 'tri', pat: 'R.......5.......', vol: 0.5 },
      comp: { inst: 'bell', kind: 'arp', pat: 'x...x...x...x...', vol: 0.12 },
      pad: { inst: 'choir', vol: 0.2 },
      drums: { timp: 'x...............', shaker: '....x.......x...' }, echo: 0.46 },
  },
  sections: [
    ...TOWN_SECTIONS,
    ['the alley', 80, 1500],
    ['the street', 1500, 4100],
    ['the rooftops', 4100, 7330, [4110, R4 - 40]],
    ['the El', 7330, 12120, [7340, TERM - 40]],
    ['the drive-in', 12120, 13930, [12130, LOT - 40]],
  ],
  build,
};
