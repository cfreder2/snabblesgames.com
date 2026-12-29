/*
 * THE RING. World 19: a station over the Earth. White hull, black sky, the planet huge and
 * blue below, sunlight raking; inside, a garden someone planted along the rim. Built by
 * height: 1,800 up a spoke to the hub, down the far one, and out.
 *
 *   0  the rim         x -8,300 to -440: a dock, a hold that goes round, a gallery with the whole Earth
 *                      in it, cabins, a workshop, a farm, a shaft up toward the axis; and in at the
 *                      garden by a hatch (ring-rim.js). LOW, MIDDLE and HIGH are told there
 *   1  the rim garden  full weight: real plants, the old moves. A plumb line hangs straight
 *   2  the spoke       the ring spins, so weight is how far you are from its axis: every
 *                      step up you weigh less, and the steps are cut for it (each riser
 *                      taller than the last; each is stencilled with what you weigh there).
 *                      Two risers breathe: a vent that blows on a beat (its lamp red first)
 *                      carries whoever is in the air back down, further the less they weigh.
 *                      LOW the car; MIDDLE the steps, a jump going further each time; HIGH
 *                      the cargo drones drifting up the middle
 *   3  the hub         no weight. A push goes on until it meets something, and the roof is
 *                      as good a floor as the floor. Folded, nothing in the air changes how
 *                      you are going; wings out (hold jump) it is flight, slow and exact.
 *                      What little weight there is points away from the axis, so nothing
 *                      is ever left hanging: it comes to a wall, in time
 *   4  the far spoke   weight coming back: a drift that ends as a fall, over the open
 *                      shaft (its air drawn down: nobody is left hanging at its top). Catch
 *                      the nets
 *   5  the hull holed  B deck. A flash, an alarm, and the air goes out through the hole
 *                      and you with it. Outside: no air, no weight, nothing to push on, a
 *                      tether on a reel. A kill is the only thrust there is: drone to
 *                      drone across the gap to the solar array, along its boom under the
 *                      turning panels (one coming round knocks you off), the truss, and in
 *                      at the cupola's hatch. Miss, and the reel has you back where you
 *                      last stood (not a death)
 *
 * The Earth is drawn whole, behind nothing: the engine's far bands are off (landAt), and the
 * rest of the ring is drawn in the sky, going down behind the planet.
 *   6  the cupola      glass all round. The flower grows from the sill
 *
 * The clue: the Earth's night side, from the cupola: lights in the shapes of flowers, one
 * for every world you have crossed. The secrets: the greenhouse log, up the shelves by
 * the garden's hatch; whoever keeps the best seat in the gallery; and the petal, at the hub's exact centre, where nothing falls.
 */
import { makeStem, makeBroadleaf, makeBlade, makeBough, hangVine, makeVine, makeGround, makeDriven } from '../plants.js';
import { makeBug } from '../bugs.js';
import { makeMover } from '../traps.js';
import { glow } from '../draw.js';   // (used only inside functions: a cycle)
import { drawOther } from '../figure.js';
import { buildRim, drawRimSky, drawRimBack, drawRimMid, drawRimFront, FLOORB, RIM0, BULK } from './ring-rim.js';

const { sin, cos, abs, min, max, PI, floor, hypot, sign } = Math;
const hash = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };
const ss = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

// where things are (y is down: up is negative)
const AXIS = -1800, HALF = 350, FLOOR = AXIS + HALF, CEIL = AXIS - HALF;   // the hub: its axis, its drum
const S0 = 1950, TREAD = 300, HS = [115, 236, 369, 518, 689, 897, 1177, 1450];   // the spoke's steps: heights
const F0 = S0 + TREAD * 7, F1 = 6400, D0 = 3300, SHAFT = 7150, SW = 7250;   // the drum's floor, its ends; the far shaft
const DECK = -900, BRX = 7950, HOLE = DECK - 68, PIT = -420;
const BOOM = -1440, B0 = 9740, B1 = 10300, HATCH = 10850, CUP = -1500, X1 = 11760, GX = 11420, PX = 5300;   // (the cupola was 300 further on: the boom was a long walk)
const boomY = x => x < B1 ? BOOM : BOOM + (CUP + 20 - BOOM) * (x - B1) / (HATCH - B1);
export const RING = { ghub: 0.03, fly: 330, cruise: 430, drag: 900, reel: 2.3, lost: 8, snub: 150, cup: 0.3, line: 0.34, car: 175, gust: 560, ventT: 4.2 };
/* Two of the spoke's risers breathe: a vent in the face, on a beat, its lamp red the second
   before. In the air in front of it as it blows, you are carried back down the spoke, further
   the less you weigh. (Eight risers with nothing on them were eight of the same jump.) */
const DRAFT = { x0: 6520, x1: 7250, y1: -1250, v: 230 };   // the far spoke's downdraught (update)
const VENTS = [3, 6].map((k, i) => ({ k, x: S0 + TREAD * k, x0: S0 + TREAD * (k - 1) + 20, x1: S0 + TREAD * k + 60, y0: -HS[k] - 320, y1: -HS[k - 1] + 4, ph: i * 2.1 }));
// how much you weigh at a place: 1 on the rim floor, falling to almost nothing at the
// drum's wall, nothing on the axis, and above the axis the other way (away from it)
const gravAt = (x, y) => {
  if (x > BRX && x < HATCH) return 0;
  if (x >= HATCH) return RING.cup;   // the cupola: its sill turns with the ring, and holds you to it a little
  const d = y - AXIS;
  if (d <= HALF) return RING.ghub * max(-1, d / HALF);
  return min(1, RING.ghub + (1 - RING.ghub) * (d - HALF) / (-AXIS - HALF));
};

/* ------------------------------------------------------------------ drawing, small tools */
const COL = { hull: ['#cfe0ff', '#ffffff'], dim: ['#5d7cb0', '#b8d0ff'], amber: ['#ffb347', '#fff0d0'], green: ['#5aeb8c', '#e8fff0'], red: ['#ff5a4a', '#ffd8d0'], blue: ['#4a9bff', '#d8ecff'] };
const mk = () => ({ fill: new Path2D(), hull: new Path2D(), dim: new Path2D(), amber: new Path2D(), green: new Path2D(), red: new Path2D(), blue: new Path2D() });
const line = (p, pts, close) => { p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); if (close) p.closePath(); };
const solid = (B, key, pts) => { line(B.fill, pts, true); line(B[key], pts, true); };
const ink = (ctx, B, k = 1, fill = '#0a0e16') => {
  ctx.fillStyle = fill; ctx.globalAlpha = min(1, k * 1.2); ctx.fill(B.fill); ctx.globalAlpha = 1;
  glow(ctx, B.dim, COL.dim[0], COL.dim[1], 0.9, 0.5 * k); glow(ctx, B.hull, COL.hull[0], COL.hull[1], 1.1, 0.8 * k);
  glow(ctx, B.blue, COL.blue[0], COL.blue[1], 1, 0.7 * k); glow(ctx, B.green, COL.green[0], COL.green[1], 1, 0.8 * k);
  glow(ctx, B.amber, COL.amber[0], COL.amber[1], 1.1, 0.85 * k); glow(ctx, B.red, COL.red[0], COL.red[1], 1.2, 0.9 * k);
};
const tf = (cx, cy, a = 0, s = 1) => { const c = cos(a) * s, n = sin(a) * s; return (x, y) => [cx + x * c - y * n, cy + x * n + y * c]; };
const box = (T, x0, y0, x1, y1) => [T(x0, y0), T(x1, y0), T(x1, y1), T(x0, y1)];
const circ = (p, x, y, r) => { p.moveTo(x + r, y); p.arc(x, y, r, 0, PI * 2); };

// a flower of five petals (the other mantis's door, the petal's lure, the lights on the Earth)
function flowerFig(p, x, y, r, open = 1) {
  for (let k = 0; k < 5; k++) { const a = -PI / 2 + (k - 2) * 0.62 * open; line(p, [[x, y], [x + cos(a - 0.2) * r * 0.6, y + sin(a - 0.2) * r * 0.6], [x + cos(a) * r, y + sin(a) * r], [x + cos(a + 0.2) * r * 0.6, y + sin(a + 0.2) * r * 0.6]], true); }
}

// what is struck out here: cargo drones, and what the breach threw out with you
function preyArt(ctx, b, t) {
  if (b.hidden) return;
  const p = new Path2D(), q = new Path2D(), a = b.spin ? t * b.spin + b.hx : 0.12 * sin(t * 1.7 + b.hx), T = tf(0, 0, a);
  if (b.art === 'shard') {            // a piece of hull plate, tumbling
    line(p, [T(-17, -9), T(13, -13), T(19, 4), T(-5, 12), T(-15, 5)], true); line(q, [T(-9, -5), T(9, -7)], false); line(q, [T(-7, 3), T(11, 0)], false);
  } else if (b.art === 'can') {       // a canister
    line(p, box(T, -15, -8, 15, 8), true); line(q, [T(-6, -8), T(-6, 8)], false); line(q, [T(6, -8), T(6, 8)], false); line(p, [T(15, -3), T(21, -3), T(21, 3), T(15, 3)], false);
  } else {                            // a drone: a body, two pods, a lamp
    line(p, [T(-11, 0), T(-6, -8), T(6, -8), T(11, 0), T(6, 8), T(-6, 8)], true);
    for (const s of [-1, 1]) { line(p, [T(s * 11, 0), T(s * 19, 0)], false); line(q, box(T, s * 19 - 4, -6, s * 19 + 4, 6), true); }
    line(q, [T(0, -8), T(0, -15)], false);
  }
  ctx.fillStyle = '#0a0e16'; ctx.fill(p);
  glow(ctx, p, b.art === 'drone' ? '#ffd27a' : '#cfe0ff', '#ffffff', 1.1, 0.95); glow(ctx, q, '#7ad0ff', '#eaffff', 0.9, 0.8);
  if (b.art === 'drone') { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,120,90,${0.5 + 0.5 * sin(t * 6 + b.hx)})`; ctx.beginPath(); ctx.arc(0, -16, 3, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
}

/* ------------------------------------------------------------------ the world */
function build() {
  const plants = [], bugs = [];
  const add = p => (plants.push(p), p);
  let clk = 0, grav = 1, zero = 0;
  const calm = (type, x, y) => { const b = makeBug(type, x, y, { calm: true }); bugs.push(b); return b; };
  // prey of this world's own: it holds its place (or is moved, in update), and is drawn here
  const prey = (x, y, art = 'drone', spin = 0) => { const b = makeBug('gnat', x, y, { calm: true }); Object.assign(b, { type: 'drone', art, spin, r: 13, respawn: 3, draw: preyArt }); bugs.push(b); return b; };
  const ledge = (x0, x1, y, d = 16) => Object.assign([[x0, y + 3], [x0 + 6, y], [x1 - 6, y], [x1, y + 3]], { under: d, block: true, paved: true, low: true });
  const wall = (x, y0, y1) => Object.assign([[x, y0], [x, y1]], { slick: true });   // (drawn upward it faces left, downward right)
  const roof = pts => Object.assign(pts, { slick: true, roof: true, under: -16, block: true, paved: true });               // a slick face that looks down: you glance off it

  // ------------------------------------------------------------- the hull
  /* The walked way is one line: the rim floor, the spoke's steps, the drum's floor. Its
     risers grow as the weight goes: each is seven tenths of what a plain jump clears there. */
  const rim = buildRim({ ledge, wall, roof });   // (the way round to the garden: ring-rim.js. Its floor is this line's beginning)
  const main = [...FLOORB.map(q => q.slice()), [S0, 0]];
  HS.forEach((h, k) => { const x = S0 + TREAD * k; if (k) main.push([x, -HS[k - 1]]); main.push([x, -h]); });
  main.push([F1, FLOOR]);
  const lip = Object.assign([[BRX + 8, DECK + 3], [BRX + 14, DECK], [BRX + 374, DECK], [BRX + 380, DECK + 3]], { under: 26, block: true, paved: true });
  const cupola = Object.assign([[HATCH + 20, CUP + 3], [HATCH + 26, CUP], [X1, CUP]], { under: 40, block: true, paved: true });
  const plugPoly = wall(BRX, DECK + 4, DECK - 150);
  const polys = [
    Object.assign(main, { paved: true }),
    ledge(-330, -130, -150), ledge(-412, -230, -320),                                   // the shelves up to the log
    roof([[-420, -640], [1700, -640]]), roof([[1700, -640], [D0, -1750]]), wall(D0, CEIL, -1750),   // the garden's ceiling, the spoke's far wall
    wall(F1, FLOOR + 40, PIT + 30), wall(SHAFT, PIT + 30, DECK + 6),                    // the far shaft's sides
    Object.assign([[SHAFT, DECK], [BRX, DECK]], { paved: true }),                       // B deck
    wall(SW, DECK - 280, CEIL), roof([[SW, DECK - 280], [BRX, DECK - 280]]),           // over B deck's door, and its ceiling
    wall(BRX, DECK - 150, DECK - 280), plugPoly,                                        // the hull at its end; and where it will give
    lip, cupola,
    roof([[HATCH, CUP - 470], [X1, CUP - 470]]), wall(HATCH, CUP - 240, CUP - 470),   // the cupola: its glass, the hatch's frame
    ...rim.polys,
  ];
  const ground = add(makeGround(polys));
  for (const ch of ground.chains) if (ch.poly.roof) ch.oneSided = 1;
  const plug = ground.chains[polys.indexOf(plugPoly)], lipGround = ground.chains[polys.indexOf(lip)];
  lipGround.decor = true;   // (drawn: the lip's slab. Stood on: the hand-line's chain, which begins on it)
  const water = [{ x0: F1, x1: SHAFT, y: PIT }, rim.water];   // the far shaft, open all the way down: the dark of it
  // the top of the walked line at x (its stone is solid: a lunge that went into a riser comes out on top)
  const topAt = x => { let best = null; for (let i = 1; i < main.length; i++) { const [ax, ay] = main[i - 1], [bx, by] = main[i]; if (bx <= ax || x < ax || x > bx) continue; const y = ay + (by - ay) * (x - ax) / (bx - ax); if (best === null || y < best) best = y; } return best; };
  // something stood on that is not drawn by the engine: a deck fixed in place, either face a floor
  const fixed = (pts, side) => { const pl = add(makeDriven('mover', pts, pts.map(() => 5), () => {})); pl.noDraw = true; pl.chains[0].kind = 'ground'; pl.chains[0].oneSided = side; return pl; };
  const span = (x0, y0, x1, y1, n) => { const pts = []; for (let i = 0; i <= n; i++) pts.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); return pts; };
  // a deck that moves; either face of it will hold you (a crate, a panel, a net: its top only)
  const mover = (half, at, side = 0, n) => { const pl = add(makeMover(half, at, { r: 5, n })); pl.noDraw = true; pl.chains[0].kind = 'ground'; pl.chains[0].oneSided = side; return pl; };

  rim.hang({ add, prey, calm, mover });
  // ------------------------------------------------------------- 1: the rim garden
  add(makeStem(-250, 0, { height: 250, seed: 2, flower: 60, branches: [{ at: 0.55, ang: -1.0, len: 70 }] }));
  add(makeStem(-40, 0, { height: 330, seed: 3, flower: 130, branches: [{ at: 0.5, ang: 1.0, len: 110 }, { at: 0.75, ang: -1.0, len: 80 }] }));
  add(makeBroadleaf(640, 0, { stalk: 90, len: 190, dir: 1, seed: 4 }));
  const trellis = add(makeBough(900, -470, { len: 520, dir: 1, ang: 0.02, curve: -0.004, r: 9, stiff: 30 }));
  hangVine(trellis, 3, 250, 5); hangVine(trellis, 7, 280, 6);
  add(makeBlade(1090, 0, { height: 250, lean: 0.06, seed: 7, r: 4.4 })); add(makeBlade(1180, 0, { height: 300, lean: 0.04, seed: 8, r: 4.4 }));
  add(makeStem(1500, 0, { height: 420, seed: 9, flower: 300, branches: [{ at: 0.4, ang: -1.0, len: 120 }, { at: 0.65, ang: 1.0, len: 130 }, { at: 0.86, ang: -0.9, len: 90 }] }));
  calm('fly', 700, -260); calm('fly', 1010, -300); calm('fly', 1300, -330); calm('moth', 1560, -470);

  // ------------------------------------------------------------- 2: the spoke
  // the car: it goes up with you on it, waits at the top, and comes down for you when you are below it
  const CARH = 72, CA = { x: 1730, y: -40 }, CB = { x: F0 - CARH + 10, y: FLOOR - 10 }, CARL = hypot(CB.x - CA.x, CB.y - CA.y);
  const cs = { u: 0, wait: 0, off: 9 };
  const carAt = () => ({ x: CA.x + (CB.x - CA.x) * cs.u, y: CA.y + (CB.y - CA.y) * cs.u, a: 0 });
  const car = mover(CARH, carAt, -1, 4);
  // cargo drones, drifting up the middle: a line of them over the steps, going up and coming round
  const DL = { x0: 2080, y0: -330, x1: F0 + 40, y1: FLOOR - 250, n: 8 }, cargo = [];
  for (let i = 0; i < DL.n; i++) cargo.push({ b: prey(0, 0), u: i / DL.n });
  const cargoAt = (c, out) => { const u = (c.u + clk * 0.012) % 1; out.u = u; out.x = DL.x0 + (DL.x1 - DL.x0) * u; out.y = DL.y0 + (DL.y1 - DL.y0) * u + 14 * sin(clk * 1.1 + c.u * 40); return out; };

  // ------------------------------------------------------------- 3: the hub
  const roofPl = fixed(span(D0, CEIL, SW, CEIL, 22), 1);   // the drum's far side: a floor, if you come to it
  // handholds: the garden got up here too. Sprouts, on the floor and loose in the middle, growing every which way: nothing tells them which way is up
  const post = (x, y, h, lean) => { const p = add(makeStem(x, y, { height: h, r: 5, seed: 3 + (x % 7), lean, leaves: false, stiff: 40, branches: [] })); p.static = true; return p; };
  [[4520, 0.35], [5020, -0.5], [5620, 0.2], [6120, -0.3]].forEach(([x, lean]) => post(x, FLOOR, 120, lean));
  for (const [x, y, lean] of [[4760, -1790, 1.9], [5600, -1770, -2.4], [6040, -1830, 3.0]]) post(x, y, 80, lean);
  for (const [x, len, s] of [[4400, 300, 11], [5080, 330, 12], [5780, 300, 13], [6280, 320, 14]]) add(makeVine(x, CEIL + 6, { len, seed: s, leaves: false }));   // tethers: they do not hang
  const crates = [[4700, -1950, 0.3, 0], [5700, -1980, -0.24, 2], [5960, -1600, 0.2, 4]].map(([x, y, w, ph]) => { const c = { x, y, w, ph }; c.pl = mover(64, () => ({ x: x + 16 * sin(clk * 0.2 + ph), y: y + 10 * cos(clk * 0.17 + ph), a: clk * w + ph }), 0, 4); return c; });
  for (let i = 0; i < 6; i++) prey(4480 + i * 340, -1730 - 70 * sin(i * 1.2), i % 3 === 1 ? 'can' : 'drone', i % 3 === 1 ? 0.6 : 0);

  // ------------------------------------------------------------- 4: the far spoke
  const nets = [[6510, -1290, 90], [6770, -1130, 100], [7040, -990, 78]].map(([x, y, half], i) => ({ x, y, half, pl: mover(half, () => ({ x, y: y + 3 * sin(clk * 1.3 + i * 2), a: 0.05 }), -1, 5) }));
  prey(6700, -1440); prey(6960, -1280, 'can', 0.5);

  // ------------------------------------------------------------- 5: outside
  // the line across the gap: each a kill's throw from the last, on the line a kill throws you along
  const space = [];
  for (let i = 0; i < 5; i++) space.push(prey(8500 + 250 * i, -965 - 87.5 * i, ['drone', 'shard', 'drone', 'can', 'drone'][i], i % 2 ? 0.5 + 0.2 * i : 0));
  // the array: a scoop to come in on, the boom, the truss, to the hatch. One line; either face holds you
  /* The hand-line: from the lip, a cable hangs in a long slack loop down under the gap and up to
     the array's scoop. Hand over hand along it is slow (it is the low way, always there); a kill
     from it puts you back on the quick one. The lip, the line, the scoop, the boom and the truss
     are one line, so a walk never stops at a seam. */
  const LN = { x0: BRX + 374, y0: DECK, cx: 8950, cy: -470, x1: B0 - 190, y1: BOOM + 190 };
  const linePts = []; for (let i = 1; i <= 16; i++) { const u = i / 16; linePts.push([(1 - u) * (1 - u) * LN.x0 + 2 * u * (1 - u) * LN.cx + u * u * LN.x1, (1 - u) * (1 - u) * LN.y0 + 2 * u * (1 - u) * LN.cy + u * u * LN.y1]); }
  const boomPts = [...span(BRX + 14, DECK, BRX + 374, DECK, 4), ...linePts, [B0 - 95, BOOM + 95], [B0, BOOM], ...span(B0, BOOM, B1, BOOM, 8).slice(1), ...span(B1, BOOM, HATCH - 6, CUP + 20, 9).slice(1)];
  const boom = fixed(boomPts, 0), boomCh = boom.chains[0], lipCh = boomCh;
  for (let i = 0; i < 5; i++) { const x = 9900 + 200 * i; space.push(prey(x, boomY(x) - 200, i === 2 ? 'shard' : 'drone', i === 2 ? 0.7 : 0)); }
  for (const b of space) b.respawn = 1.5;
  /* The array's panels, turning on their spars over the boom: each sweeps down across it twice a
     turn. Walked into, one knocks you off into the dark, and the tether has you back a little
     way behind it. So the boom is walked in the gaps (or flown over, kill to kill). It was a
     ten-second walk with nothing on it. */
  const PH = 100, PR = 170;   // a panel's half-length; its pivot over the boom (stood up, its end comes to a mantis's head)
  const panels = [9960, 10210, 10450, 10690].map((x, i) => { const q = { x, y: boomY(x) - PR, i, w: (i % 2 ? -1 : 1) * (0.9 + 0.08 * i), ph: [0.3, 2.2, 1.0, 2.9][i] }; q.a = () => clk * q.w + q.ph; return q; });
  // where a panel's two ends are now
  const panelEnds = q => { const a = q.a(), c = cos(a) * PH, n = sin(a) * PH; return [q.x - c, q.y - n, q.x + c, q.y + n]; };
  const LINE0 = BRX + 380, LINE1 = B0 - 200;
  const segD = (px, py, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, u = max(0, min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy))); return hypot(px - ax - vx * u, py - ay - vy * u); };

  // ------------------------------------------------------------- 6: the cupola
  add(makeStem(HATCH + 270, CUP, { height: 170, seed: 21, flower: 130, branches: [{ at: 0.6, ang: -1.0, len: 60 }] }));
  const door = add(makeStem(GX, CUP, { height: 96, r: 4, seed: 23, leaves: false, flower: 320, goal: true, branches: [] }));

  const checkpoints = [...rim.checkpoints.map(c => [c.x, c.y]), [80, 0], [1700, 0], [F0 + 150, FLOOR], [6300, FLOOR], [SHAFT + 60, DECK], [BRX + 60, DECK], [B0 + 80, BOOM], [HATCH + 110, CUP]].map(([x, y]) => ({ x, y }));
  const hints = [
    ...rim.hints,
    { x: 400, y: -200, title: 'THE RING', line: 'it spins · you weigh most here on the rim, and nothing at the hub' },
    { x: 1730, y: -215, title: 'THE SPOKE', line: '{jump} onto the car · or the steps: every one up, you weigh less' },
    { x: F0 + 230, y: FLOOR - 250, title: 'THE HUB', line: 'no weight · a push never ends · hold {jump} in the air: wings: fly where you point' },
    { x: 6250, y: FLOOR - 240, title: 'THE FAR SPOKE', line: 'weight comes back as you fall · catch the nets' },
    { x: BRX + 300, y: DECK - 250, title: 'OUTSIDE', line: 'no air · {act} a drone: a kill is thrust, the way you point · or the hand-line, slow' },
    { x: B0 + 260, y: BOOM - 290, title: 'THE ARRAY', line: 'walk the boom · or kill to kill over it' },
    { x: HATCH + 330, y: CUP - 300, title: 'THE CUPOLA', line: 'a flower is a door · it grows from the sill' },
  ];
  const secrets = [
    { id: 'log', x: -330, y: -345, r: 74, title: 'THE GREENHOUSE LOG', line: '"it was already growing when we arrived"' },
    { id: 'petal', x: PX, y: AXIS, r: 62, title: 'THE EXACT CENTRE', line: 'a petal, where nothing falls' },
    ...rim.secrets,
  ];
  const other = { t: -1, x: 860, y: -150 };
  // the breach: 0 whole, 1 the alarm, 2 open. Outside: the tether, where it is made fast, the reel
  const br = { state: 0, t: 0 };
  const LIP = { x: BRX + 290, y: DECK - 25, nx: 0, ny: -1 };
  const out = { t: 0, was: false, reel: false, anchor: LIP, reels: 0 };
  const pv = { x: 0, y: 0 }; let pState = 'air', pKills = 0, pAirT = 0, wasDead = false, puff = 0;
  const q = { x: 0, y: 0, u: 0 };
  const seen = { touch: false };

  const world = {
    plants, bugs, water, checkpoints, hints, ground, goal: door.flowers[0], secrets,
    theme: 'ring', name: 'THE RING', goalName: 'THE SILL', subtitle: 'weight is where you are',
    checkpoint: checkpoints[0], spawn: { x: RIM0 + 170, y: -40 }, killY: 600, bounds: { x0: RIM0, x1: X1 }, viewFloor: 300,
    gravity: 1,
    rim,
    ring: { holdJump: mm => { const on = mm.state === 'ground' && mm.surf && mm.surf.ch === boomCh && mm.pos.x > BRX && mm.pos.x < HATCH; if (on && out.held !== 1) out.held = 2; return on; }, br, out, car, cs, carAt, cargo, crates, nets, panels, boom, space, roofPl, lipCh, LN, LINE: [BRX + 380, B0 - 190], gravAt, zero: () => zero, clock: () => clk, AXIS, FLOOR, CEIL, PX, BRX, HATCH, DECK, BOOM, F0, F1, S0, HS },
    waterAt(x) { return x > F1 && x < SHAFT ? PIT : x > rim.water.x0 && x < rim.water.x1 ? rim.water.y : null; },
    solidAt(x, y) { return x < -420 ? rim.top(x) : x < F1 ? topAt(x) : null; },
    // the air: still, and it goes with you (no drag), but for the airlock by the spoke's
    // foot, which blows when it cycles; and B deck, once the hull is open
    airlock() { const u = (clk + 3) % 9; return u < 1.1 ? min(1, u / 0.15, (1.1 - u) / 0.4) : 0; },
    windAir(x, t, y, m) {
      if (br.state === 2 && x > SHAFT && x < BRX && y > DECK - 290) return 1500;
      if (x > 1450 && x < 2050 && y > -640) { const k = this.airlock(); if (k > 0) return (m ? m.vel.x : 0) + 520 * k; }
      // the spoke's vents: blowing, they carry whoever is in the air back down the spoke; the
      // less you weigh, the further
      for (const vt of VENTS) { const b = this.vent(vt); if (b > 0 && x > vt.x0 && x < vt.x1 && y > vt.y0 && y < vt.y1) return -RING.gust * b * (1.15 - min(1, grav)); }
      return m ? m.vel.x : 0;
    },
    // a vent: 0 shut .. 1 blowing; and its lamp's warning before it blows
    vent(vt) { const u = (clk + vt.ph) % RING.ventT; return u < 1.4 ? min(1, u / 0.15, (1.4 - u) / 0.3) : 0; },
    ventWarn(vt) { const u = (clk + vt.ph) % RING.ventT; return u > RING.ventT - 1 ? 1 : 0; },
    windAt(x) { return 26 * sin(clk * 0.7 + x * 0.004); },
    // the far bands are not drawn: the rest of the ring is drawn in the sky, behind the Earth (drawSky)
    landAt() { return 0; },
    // weightless, inside: the wings have air to work on (they open on the way up too)
    liftAt(x, y) { if (x < BULK) return rim.lift(x, y); return zero > 0.3 && !(x > BRX && x < HATCH) ? 0.5 : 0; },
    frame(m) {
      const { x, y } = m.pos;
      if (x < BULK) return rim.frame(m);
      if (x > BRX && x < HATCH) return { zoom: 0.66 };
      // the cupola: the flower at the sill's end kept left of the buttons on a phone
      if (x >= HATCH) return seen.touch ? { zoom: 0.84, ax: max(HATCH + 330, min(GX + 40, x + 260)), ay: CUP - 230, k: 0.8 } : { zoom: 0.84, ax: max(HATCH + 330, min(X1 - 300, x)), ay: CUP - 190, k: 0.5 };
      // B deck: its ceiling kept clear of the score and the clock
      if (x > SHAFT && x < BRX && y > DECK - 290) return { zoom: 0.86, ax: x + 120, ay: DECK - 150, k: 0.6 };
      if (y < FLOOR + 220 && x > D0) return { zoom: 0.72 };
      if (x > S0 && y < -300) return { zoom: 0.82 };
      return null;
    },
    music(m) { const x = m.pos.x; return x > BRX && x < HATCH ? 'outside' : zero > 0.6 && x < HATCH ? 'hub' : null; },

    update(dt, t, m, fx, inp) {
      clk += dt;
      const alive = m.state !== 'dead', x = m.pos.x, y = m.pos.y, vac = x > BRX && x < HATCH;
      // ---- weight: from where it is (eased: the body takes a moment to feel it)
      grav += (gravAt(x, y) - grav) * min(1, dt * 8);
      this.gravity = abs(grav) < 1e-4 ? 1e-4 : grav;
      zero = vac ? 0 : max(0, min(1, (0.22 - abs(grav)) / 0.16));
      if (x < 400) rim.update(dt, t, m, fx, abs(grav));
      // ---- the car
      const ch = m.state === 'ground' && m.surf ? m.surf.ch : null, onCar = !!ch && ch.plant === car;
      if (onCar) { cs.off = 0; cs.wait += dt; if (cs.wait > 0.45) cs.u = min(1, cs.u + dt * RING.car / CARL); }
      else { cs.wait = 0; cs.off += dt; if (cs.off > 2 && alive && (y > carAt().y + 150 || cs.u < 0.15)) cs.u = max(0, cs.u - dt * 3 * RING.car / CARL); }
      // at the top, walking off its end is a step onto the drum's floor
      if (onCar && cs.u >= 1 && inp && inp.stick.x > 0.3 && x > CB.x + CARH - 28) { m.leaveSurface(); m.pos.x = CB.x + CARH + 26; m.pos.y = FLOOR - 30; m.vel.x = 110; m.vel.y = 150; }
      // ---- the cargo drones go up the spoke and come round
      for (const c of cargo) { cargoAt(c, q); const b = c.b; b.hx = q.x; b.hy = q.y; b.hidden = q.u < 0.04 || q.u > 0.96; if (b.alive) { b.x = q.x; b.y = q.y; } }
      // ---- the breach
      if (br.state === 0 && alive && x > 7540 && x < BRX && y > DECK - 280) {
        br.state = 1; br.t = 0;
        if (fx) { fx.shake(13); fx.sfx('boom', 1); fx.sfx('impact'); fx.text(x + 60, y - 130, 'THE HULL IS HOLED', '#ff7a5a', 22); fx.burst(BRX - 10, HOLE, 30, ['#ffffff', '#cfe0ff', '#ffb347'], 620); }
      }
      if (br.state === 1) { br.t += dt; if (br.t > 0.9) { br.state = 2; plug.decor = true; if (fx) { fx.sfx('whistle'); fx.shake(8); } } }
      if (br.state === 2 && alive && x > SHAFT + 6 && x < BRX + 8 && y > DECK - 290 && y < DECK + 12) {
        // the air goes out, and you with it: off your feet, down the deck, through the hole
        if (m.state === 'ground') { const gs = m.gs; m.leaveSurface(); m.vel.x = max(gs, 120); m.vel.y = -170; }
        else if (m.state === 'swing') m.release(false);
        if (m.state === 'air') { m.vel.x = min(1000, m.vel.x + 2400 * dt); m.vel.y += ((HOLE - y) * 7 - m.vel.y) * min(1, dt * 6); }
        if (fx && (puff -= dt) <= 0) { puff = 0.5; fx.sfx('puff'); }
      }
      // ---- outside: the tether, and the reel
      /* The tether is short until a kill pays it out: a jump off the hull (no kill) goes only so
         far from where you stood and is drawn back to it, so the hull is walked. Thrown by a kill,
         by the breach or by a panel, you drift; nothing struck for a while, or adrift too long
         whatever you strike (a kill that takes you no further on does not count), the reel has you
         back where you last stood. Near the cupola the hatch's guide draws you in, and a reel
         there takes you in at the hatch. (A jump off the boom drifted for a minute; a striker
         mashing at the drones by the hatch was reeled back from the glass a dozen times.) */
      if (!alive) out.reel = false;
      /* Outside, your feet are made fast to the hull: a jump does not take you off it (there was
         no pushing off and coming back: a jump threw you out to drift). Only a kill throws you.
         (The engine's jump is asked first; a jump held here is told in a moment, below.) */
      if (!m.__ringJ) { const j0 = m.jump; m.jump = function (f, st, b, r) { const W = this.world && this.world.ring; if (W && W.holdJump && W.holdJump(this)) return; return j0.call(this, f, st, b, r); }; m.__ringJ = true; }
      if (out.held > 0) {
        if (fx && out.held === 2) { fx.sfx('grab'); fx.burst(x, y + 16, 6, ['#ffd27a', '#ffffff'], 90); if ((out.heldN = (out.heldN || 0) + 1) === 1 || out.heldN % 6 === 0) fx.text(x, y - 80, 'MADE FAST · ONLY A KILL THROWS YOU', '#ffd27a', 15); }
        out.held = 1;
      }
      if (out.held === 1 && !(inp && inp.jump)) out.held = 0;
      // the hand-line: hand over hand, slow
      boomCh.sticky = x > LINE0 && x < LINE1 ? RING.line : undefined;
      let steered = false;   // (the tether or the guide moved you: the weightless step below leaves that alone)
      if (vac && alive) {
        if (!out.was) { out.t = 0; out.lost = 0; out.kicked = true; out.best = x; if (out.anchor.x < BRX) out.anchor = LIP; }
        const nearHatch = x > HATCH - 360 && y < CUP + 40 && y > CUP - 560;
        if (out.reel) {
          const a = out.anchor, tx = a.x + a.nx * 22, ty = a.y + a.ny * 22, dx = tx - m.pos.x, dy = ty - m.pos.y, d = hypot(dx, dy) || 1, step = 1500 * dt;
          if (m.state !== 'air') { m.grab = null; m.surf = null; m.lungeBug = null; m.state = 'air'; }
          if (d <= step + 4) { m.pos.x = tx; m.pos.y = ty; m.vel.x = -a.nx * 170; m.vel.y = -a.ny * 170; out.reel = false; out.t = 0; out.lost = 0; out.kicked = false; }
          else { m.pos.x += dx / d * step; m.pos.y += dy / d * step; m.vel.x = dx / d * 200; m.vel.y = dy / d * 200; }
        } else if (ch) {
          out.t = 0; out.lost = 0; out.kicked = false; out.best = max(out.best || 0, x);
          if ((ch.plant === boom || ch === lipCh) && m.sf && m.landedT > 0.1) out.anchor = { x, y, nx: m.sf.nx, ny: m.sf.ny };
          // a panel coming round: knocked off, out into the dark; the tether has you back behind it
          if (ch.plant === boom) for (const p of panels) {
            if (abs(p.x - x) > PH + 40) continue;
            const [ax, ay, bx, by] = panelEnds(p);
            if (min(segD(x, y - 12, ax, ay, bx, by), segD(x, y - 44, ax, ay, bx, by)) > 20) continue;
            const back = x < p.x ? x - 110 : p.x - PH - 60;
            m.leaveSurface(); m.vel.x = -170; m.vel.y = -330; out.kicked = true;
            out.anchor = { x: back, y: boomY(back), nx: 0, ny: -1 }; out.t = RING.reel - 0.7; out.knocks = (out.knocks || 0) + 1;
            if (fx) { fx.sfx('impact'); fx.shake(6); fx.burst(x, y - 30, 14, ['#4a9bff', '#d8ecff', '#ffffff'], 300); fx.text(x, y - 90, 'KNOCKED OFF', '#7ab8ff', 15); }
            break;
          }
        } else {
          const kill = m.kills !== pKills;
          if (kill) { out.struck = true; out.kicked = true; if (x > (out.best || 0) + 100) { out.best = x; out.lost = 0; } }
          out.t = kill ? 0 : out.t + dt; out.lost += dt;
          // not thrown: the tether holds you to the hull you left
          if (!out.kicked && m.state === 'air') {
            const a = out.anchor, ux = x - (a.x - a.nx * 40), uy = y - (a.y - a.ny * 40), d = hypot(ux, uy) || 1;
            if (d > RING.snub) {
              const vn = (m.vel.x * ux + m.vel.y * uy) / d;
              if (vn > -220) { steered = true; m.vel.x += (-220 - vn) * ux / d; m.vel.y += (-220 - vn) * uy / d; out.snubs = (out.snubs || 0) + 1; if (fx) { fx.sfx('grab'); if (out.snubs === 1) fx.text(x, y - 70, 'THE TETHER HOLDS YOU · A KILL IS THRUST', '#ffd27a', 15); } }
            }
          }
          // by the cupola: the hatch's guide draws you in
          if (nearHatch && m.state === 'air') { const gx = HATCH + 80 - x, gy = CUP - 90 - y, gd = hypot(gx, gy) || 1, k = min(1, dt * 3); m.vel.x += (gx / gd * 320 - m.vel.x) * k; m.vel.y += (gy / gd * 320 - m.vel.y) * k; out.t = 0; out.guide = 1; steered = true; }
          if (out.t > RING.reel || out.lost > RING.lost || y < -2400 || y > -380) {
            out.reel = true; out.reels++;
            if (nearHatch) out.anchor = { x: HATCH + 90, y: CUP, nx: 0, ny: -1 };
            for (const b of space) if (!b.alive) { b.alive = true; b.respawnT = 0; b.x = b.hx; b.y = b.hy; b.flash = 0.4; }
            if (fx) { fx.sfx('grab'); fx.sfx('wrap'); fx.text(m.pos.x, m.pos.y - 70, out.reels > 1 && !out.struck ? 'STRIKE A DRONE · ITS KILL THROWS YOU' : 'THE TETHER', '#ffd27a', 16); }
          }
        }
      }
      if (out.guide) out.guide = max(0, out.guide - dt * 2);
      // in the cupola, pressed against its far glass: the sill's air turns you back to the flower
      // (a player holding right went past it and bobbed at the glass for ever)
      if (alive && x > X1 - 70 && inp && inp.stick.x > 0.3) { out.endT = (out.endT || 0) + dt; if (out.endT > 0.6 && !(out.carry > 0)) { out.carry = 2; if (fx) fx.sfx('puff'); } }
      else out.endT = 0;
      if (out.carry > 0) {
        // carried, whatever the stick says, until it is at the flower
        out.carry -= dt; const N = door.flowers[0].chain.nodes, tp = door.nodes[N[N.length - 1]], dx = tp.x - x, dy = tp.y + 20 - y, d = hypot(dx, dy) || 1;
        if (!alive || d < 50) out.carry = 0; else { if (m.state === 'ground') m.leaveSurface(); m.vel.x = dx / d * 300; m.vel.y = dy / d * 300; steered = true; }
      }
      out.was = vac;
      // set down weightless (a checkpoint, the ground you left): toward the floor, or it would hang there
      if (wasDead && alive && (vac || zero > 0.5)) m.vel.y = 150;
      wasDead = !alive;
      /* ---- how a body goes where there is no weight. The engine steers a body in the air
         from the stick; here that is undone by as much as it is weightless (folded, nothing
         changes how you are going), and outside altogether. Wings out, inside, where there
         is air: it flies where the stick points, and with the stick let go it stops. What a
         kill, a push, a wall or a bounce does to it is the engine's, and is left alone. */
      if (alive && m.state === 'air' && pState === 'air' && m.kills === pKills && m.airT > pAirT && !out.reel && !steered) {
        const dvx = m.vel.x - pv.x, dvy = m.vel.y - pv.y;
        if (abs(dvx) < 45 && abs(dvy) < 45) {
          if (vac) {
            // (the tether drags: a throw slows to a drift you can read the next one from)
            let vx = pv.x, vy = pv.y; const sp = hypot(vx, vy);
            if (sp > RING.cruise) { const k = max(RING.cruise, sp - RING.drag * dt) / sp; vx *= k; vy *= k; }
            m.vel.x = vx; m.vel.y = vy;
          } else if (zero > 0) {
            if (inp && inp.jump && !m.jumpHold) {
              const sx = inp.stick.x, sy = inp.stick.y, mg = hypot(sx, sy), on = mg > 0.2, k = min(1, dt * (on ? 2.6 : 1.8));
              const fx_ = pv.x + ((on ? sx * RING.fly : 0) - pv.x) * k, fy_ = pv.y + ((on ? sy * RING.fly : 0) - pv.y) * k;
              m.vel.x += (fx_ - m.vel.x) * zero; m.vel.y += (fy_ - m.vel.y) * zero;
            } else m.vel.x += (pv.x - m.vel.x) * zero;
          }
        }
      }
      if (zero > 0.3 && !vac) m.glideT = 1;
      /* The far spoke draws its air down, toward B deck: in the air over its shaft you are
         carried down out of the weightless, to where weight takes you on. (Held right against
         its far wall, weightless, a player went round and round there for ever.) */
      if (alive && m.state === 'air' && !vac && x > DRAFT.x0 && x < DRAFT.x1 && y < DRAFT.y1) { const k = min(1, dt * 1.6) * min(1, (x - DRAFT.x0) / 220); m.vel.y += max(0, DRAFT.v - m.vel.y) * k; }
      pv.x = m.vel.x; pv.y = m.vel.y; pState = m.state; pKills = m.kills; pAirT = m.state === 'air' ? m.airT : -1;
      // the other mantis, up on the gallery, as you set out
      if (other.t < 0) { if (alive && x > 380 && fx) other.t = 0; } else if (other.t < 9) other.t += dt;
    },

    /* ---------------------------------------------------------------- what it draws */
    // the sun, raking; and the Earth below, its day side and its night, and on the night
    // side the lights: flowers, one for every world before this one
    drawSky(R, G, Wd, Ht) {
      if (drawRimSky(R, Wd, Ht, rim)) return;   // (round the rim the sky is its own, up to the garden's bulkhead)
      const bx = (BULK - R.cam.x) * R.z + Wd / 2, cut = bx > 0;
      if (cut) { R.ctx.save(); R.ctx.beginPath(); R.ctx.rect(bx, 0, Wd - bx, Ht); R.ctx.clip(); }
      const { ctx } = R, t = R.t, cup = ss(HATCH - 500, HATCH + 300, R.cam.x), lit = ss(HATCH - 120, HATCH + 380, R.cam.x), up = ss(0, -1800, R.cam.y);
      ctx.globalCompositeOperation = 'lighter';
      const sx = Wd * 0.16, sy = Ht * 0.17, sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, Ht * 0.5);
      sg.addColorStop(0, 'rgba(255,250,235,0.95)'); sg.addColorStop(0.03, 'rgba(255,240,210,0.55)'); sg.addColorStop(0.12, 'rgba(255,220,170,0.1)'); sg.addColorStop(1, 'rgba(255,220,170,0)');
      ctx.fillStyle = sg; ctx.fillRect(0, 0, Wd, Ht);
      ctx.fillStyle = 'rgba(255,236,200,0.045)';
      for (let k = 0; k < 5; k++) { const a = 0.32 + k * 0.17 + 0.01 * sin(t * 0.3 + k), w = 0.03 + 0.012 * (k % 2); ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + cos(a - w) * Wd * 1.6, sy + sin(a - w) * Wd * 1.6); ctx.lineTo(sx + cos(a + w) * Wd * 1.6, sy + sin(a + w) * Wd * 1.6); ctx.fill(); }
      ctx.globalCompositeOperation = 'source-over';
      /* The rest of the ring, coming round: its far side goes up over the sky in one great
         bow and down behind the planet, turning (its windows go by). It is drawn here, behind
         the Earth, and the engine's far bands are not drawn at all (landAt): they stood in
         front of the planet and cut it into wedges and a patchwork of blue and black. */
      {
        const ax = Wd * 0.5, ay = Ht * (1.3 - 0.06 * up), rx = Wd * 0.86, ry = Ht * (1.02 + 0.04 * up), th = Ht * 0.034;
        const band = new Path2D(); band.ellipse(ax, ay, rx, ry, 0, PI, PI * 2); band.ellipse(ax, ay, rx - th * 1.6, ry - th, 0, PI * 2, PI, true); band.closePath();
        ctx.fillStyle = '#0a101c'; ctx.fill(band);
        ctx.strokeStyle = 'rgba(195,220,255,0.28)'; ctx.lineWidth = 1.2 * R.dpr; ctx.beginPath(); ctx.ellipse(ax, ay, rx, ry, 0, PI, PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(195,220,255,0.12)'; ctx.beginPath(); ctx.ellipse(ax, ay, rx - th * 1.6, ry - th, 0, PI, PI * 2); ctx.stroke();
        // its spokes, faint, down to a hub far off below the horizon
        ctx.strokeStyle = 'rgba(160,190,240,0.08)'; ctx.beginPath();
        for (let k = 1; k < 4; k++) { const a = PI + k / 4 * PI; ctx.moveTo(ax + cos(a) * (rx - th * 1.6), ay + sin(a) * (ry - th)); ctx.lineTo(ax + cos(a) * rx * 0.22, ay + sin(a) * ry * 0.22); }
        ctx.stroke();
        // its windows, going by as it turns
        const spin = (t * 0.012 + R.cam.x * 0.00002) % (PI / 40);
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 40; k++) {
          const a = PI + k * PI / 40 + spin, wx = ax + cos(a) * (rx - th * 0.8), wy = ay + sin(a) * (ry - th * 0.5);
          ctx.fillStyle = k % 7 === 3 ? 'rgba(255,190,110,0.55)' : `rgba(200,225,255,${0.16 + 0.2 * hash(k + 3)})`;
          ctx.fillRect(wx - 2 * R.dpr, wy - 1 * R.dpr, 4 * R.dpr, 2 * R.dpr);
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      const Re = Wd * 1.55, cx = Wd * 0.5, top = Ht * (0.47 - 0.05 * up - 0.08 * cup), cy = top + Re;   // (higher than it was: low, only a sliver of it showed over the floor, like a puddle)
      const disc = new Path2D(); disc.arc(cx, cy, Re, 0, PI * 2);
      const eg = ctx.createRadialGradient(cx, cy, Re * 0.82, cx, cy, Re); eg.addColorStop(0, '#061a40'); eg.addColorStop(0.8, '#0b3f86'); eg.addColorStop(1, '#2a8ae0');
      ctx.fillStyle = eg; ctx.fill(disc);
      ctx.save(); ctx.clip(disc);
      const turn = t * 0.004 + R.cam.x * 0.000018, yAt = x => cy - Math.sqrt(max(0, Re * Re - (x - cx) * (x - cx)));
      // land and cloud, going by
      for (let k = 0; k < 16; k++) {
        const u = ((hash(k + 1) + turn) % 1 + 1) % 1, x = Wd * (-0.2 + 1.4 * u), d = Ht * (0.03 + 0.3 * hash(k + 30)), y = yAt(x) + d, land = k % 4 === 0;
        // (flattened the nearer the limb: a sphere seen edge on. Land is three ragged lobes, not a disc)
        const rx = Wd * (0.05 + 0.1 * hash(k + 90)), fl = 0.1 + 0.5 * min(1, d / (Ht * 0.33)), rot = (x - cx) / Re;
        ctx.fillStyle = land ? 'rgba(46,130,96,0.32)' : `rgba(235,245,255,${0.08 + 0.14 * hash(k + 60)})`;
        ctx.beginPath();
        if (land) for (let j = 0; j < 3; j++) { const ox = rx * (j - 1) * 0.55 * (0.6 + hash(k + j * 7)), oy = rx * fl * 0.3 * (hash(k * 3 + j) - 0.5); ctx.moveTo(x + ox + rx * 0.5, y + oy); ctx.ellipse(x + ox, y + oy, rx * (0.35 + 0.3 * hash(k + j * 5)), rx * fl * (0.22 + 0.2 * hash(k + j)), rot, 0, PI * 2); }
        else ctx.ellipse(x, y, rx, rx * fl * 0.16 + Ht * 0.004, rot, 0, PI * 2);
        ctx.fill();
      }
      // night, from the terminator on
      const ng = ctx.createLinearGradient(Wd * 0.5, 0, Wd * 0.78, 0); ng.addColorStop(0, 'rgba(0,2,10,0)'); ng.addColorStop(1, 'rgba(0,2,10,0.93)');
      ctx.fillStyle = ng; ctx.fillRect(Wd * 0.5, top - 4, Wd * 0.5, Ht - top + 4);
      // the lights
      ctx.globalCompositeOperation = 'lighter';
      const HUE = [150, 290, 190, 20, 45, 100, 200, 40, 215, 50, 28, 350, 35, 320, 55, 30, 250, 205];
      // (only from the cupola: seen all the way along, they were spent before you got there)
      for (let k = 0; k < 18 && lit > 0.01; k++) {
        const x = Wd * (0.71 + 0.048 * (k % 6) + 0.014 * hash(k + 5)), y = yAt(x) + Ht * (0.045 + 0.075 * floor(k / 6) + 0.02 * hash(k + 11)) * (1 + 0.5 * cup);
        const r = Wd * 0.0052 * (1 + 0.9 * cup), a = lit * min(1, max(0, lit * 18 - k)) * 0.9 * (0.75 + 0.25 * sin(t * 1.7 + k * 2.3));   // (coming on one by one)
        ctx.fillStyle = `hsla(${HUE[k]},90%,72%,${a})`;
        for (let p = 0; p < 5; p++) { const an = p / 5 * PI * 2 + k; ctx.beginPath(); ctx.arc(x + cos(an) * r, y + sin(an) * r * 0.62, r * 0.42, 0, PI * 2); ctx.fill(); }
        ctx.fillStyle = `rgba(255,250,220,${a})`; ctx.beginPath(); ctx.arc(x, y, r * 0.34, 0, PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.restore();
      // the air at its edge
      ctx.globalCompositeOperation = 'lighter';
      for (const [w, a] of [[9, 0.07], [4, 0.2], [1.5, 0.6]]) { ctx.strokeStyle = `rgba(120,200,255,${a})`; ctx.lineWidth = w * R.dpr; ctx.beginPath(); ctx.arc(cx, cy, Re + w * 0.4, PI * 1.2, PI * 1.8); ctx.stroke(); }
      ctx.globalCompositeOperation = 'source-over';
      if (cut) ctx.restore();
    },

    drawBack(R, G, v) {
      const { ctx } = R, see = (x0, x1) => x1 > v.x0 && x0 < v.x1, B = mk(), t = clk;
      seen.touch = !!G.touchUI;
      drawRimBack(R, v, rim, gravAt);
      ctx.font = '600 13px ui-monospace, Menlo, monospace'; ctx.textAlign = 'center';
      // a plumb line: where there is weight it hangs; where there is none it does not know which way to
      const plumb = (x, y) => {
        if (!see(x - 80, x + 80)) return;
        const g = gravAt(x, y + 40), w = max(0, 1 - abs(g) / 0.14), s = sign(g) || 1;
        const bx = x + (1 - w) * 5 * sin(t * 1.6 + x) * (1 - abs(g)) + w * 24 * sin(t * 0.37 + x), by = y + s * (1 - w) * 46 + w * 18 * cos(t * 0.29 + x * 2);
        line(B.dim, [[x - 12, y], [x + 12, y]], false); B.amber.moveTo(x, y); B.amber.quadraticCurveTo(x + w * 22 * sin(t * 0.5 + x), y + w * 20, bx, by);
        solid(B, 'amber', [[bx - 5, by], [bx, by - 5 * s], [bx + 5, by], [bx, by + 9 * s]]);
      };
      // ---- the rim garden: its windows, its lamps, the beds; the gallery behind
      if (see(-420, 1900)) {
        for (let wx = -260; wx < 1500; wx += 420) { line(B.dim, [[wx, -150], [wx, -520], [wx + 40, -560], [wx + 290, -560], [wx + 330, -520], [wx + 330, -150]], true); line(B.dim, [[wx + 165, -560], [wx + 165, -150]], false); }
        for (let lx = -300; lx < 1650; lx += 260) solid(B, 'amber', [[lx, -638], [lx + 110, -638], [lx + 100, -626], [lx + 10, -626]]);
        for (const [px, w] of [[-250, 70], [330, 90], [640, 110], [1135, 130], [1500, 100]]) solid(B, 'hull', [[px - w / 2, 0], [px - w / 2 + 8, -22], [px + w / 2 - 8, -22], [px + w / 2, 0]]);
        // the gallery behind the beds: a walkway, its rail
        line(B.dim, [[700, -150], [1090, -150]], false); line(B.dim, [[700, -186], [1090, -186]], false);
        for (let gx = 700; gx <= 1090; gx += 65) line(B.dim, [[gx, -150], [gx, -186]], false);
        line(B.dim, [[720, -150], [720, 0]], false); line(B.dim, [[1070, -150], [1070, 0]], false);
        // the log: a screen left on, up on the shelves
        solid(B, 'green', [[-392, -396], [-296, -396], [-296, -338], [-392, -338]]);
        for (let k = 0; k < 4; k++) line(B.green, [[-382, -384 + k * 11], [-382 + 30 + 50 * hash(k + 3), -384 + k * 11]], false);
        ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(90,235,140,${0.1 + 0.04 * sin(t * 3)})`; ctx.beginPath(); ctx.arc(-344, -367, 78, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
        plumb(1620, -330);
        // the airlock by the spoke's foot: its frame, its lamp
        line(B.hull, [[1700, -640], [1700, -330]], false); line(B.dim, [[1730, -640], [1730, -330]], false);
        const al = world.airlock(); solid(B, al > 0 ? 'red' : 'amber', [[1690, -320], [1740, -320], [1740, -300], [1690, -300]]);
      }
      // ---- the other mantis, on the gallery, by a flower that is a door
      if (see(700, 1100)) {
        const o = other, tt = o.t, open = tt < 0 ? 1 : 1 - ss(5.2, 7, tt), fx0 = o.x + 62, fy0 = o.y;
        if (open > 0.01) {
          const fl = new Path2D(); line(fl, [[fx0, fy0], [fx0 + 2, fy0 - 70]], false); flowerFig(fl, fx0 + 2, fy0 - 70, 34, open);
          glow(ctx, fl, '#ff7ae0', '#ffe0f8', 1, 0.75 * open);
          ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,120,220,${0.1 * open})`; ctx.beginPath(); ctx.arc(fx0 + 2, fy0 - 76, 46, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
        }
        const gone = tt < 0 ? 0 : ss(3.2, 5.2, tt);
        if (gone < 0.99) drawOther(ctx, o.x - 14 + 64 * gone, o.y - 30 * gone, 0.8 * (1 - 0.6 * gone), tt < 0 ? 1 : 1 - 2 * ss(0.4, 1, tt) + 2 * ss(2.6, 3.2, tt), gone);
      }
      // ---- the spoke: its ribs, the car's rail, and on each riser what you weigh there
      if (see(1700, F0 + 100)) {
        const wy = x => -640 - (1750 - 640) * (x - 1700) / (D0 - 1700);
        line(B.dim, [[1700, -652], [D0, -1762]], false);
        line(B.dim, [[CA.x, CA.y + 14], [CB.x, CB.y + 14]], false);
        ctx.fillStyle = 'rgba(207,224,255,0.55)';
        HS.forEach((h, k) => {
          const x = S0 + TREAD * k; if (!see(x - 300, x + 300)) return;
          if (x < D0) line(B.dim, [[x + 150, -h], [x + 150, wy(x + 150)]], false);
          const y = -(h + (k ? HS[k - 1] : 0)) / 2, vt = VENTS.find(v => v.k === k);
          if (vt) {
            // the vent: a grille in the riser's face, its lamp over it
            const y0 = -HS[k - 1], y1 = -h, gy0 = y0 - 30, gy1 = max(y1 + 40, gy0 - 150);
            line(B.dim, [[x - 4, gy0], [x - 22, gy0], [x - 22, gy1], [x - 4, gy1]], false);
            for (let g = gy0 - 14; g > gy1 + 6; g -= 16) line(B.dim, [[x - 20, g], [x - 6, g]], false);
            solid(B, world.vent(vt) > 0 || world.ventWarn(vt) && sin(t * 14) > 0 ? 'red' : 'amber', [[x - 26, gy1 - 18], [x - 4, gy1 - 18], [x - 4, gy1 - 8], [x - 26, gy1 - 8]]);
          }
          { const lx = x - 48 - (vt ? 30 : 0), sy = (y - R.cam.y) * R.z + R.canvas.height / 2; if (sy > 96 * R.dpr) ctx.fillText(gravAt(x, -h - 30).toFixed(2) + ' g', lx, y + 4); }
          plumb(x + 150, -h - 150);
          // each landing kept by someone, its own way (eight of the same grey step was a long climb)
          const y0 = -h, R0 = x + 20, R1 = x + TREAD - 30;
          solid(B, 'amber', [[x + 4, y0 - 4], [x + 30, y0 - 4], [x + 30, y0 - 1], [x + 4, y0 - 1]]);   // the lip lamp
          if (k === 0 || k === 5) {          // a trough of sprouts; higher up, they lean every which way
            solid(B, 'hull', [[R0 + 60, y0], [R0 + 66, y0 - 26], [R1 - 26, y0 - 26], [R1 - 20, y0]]);
            for (let i = 0; i < 7; i++) { const sx = R0 + 76 + i * (R1 - R0 - 110) / 6, lean = (k ? 0.9 : 0.15) * sin(i * 2.3 + t * (k ? 0.6 : 1.2)), hh = 40 + 26 * hash(i + k); B.green.moveTo(sx, y0 - 26); B.green.quadraticCurveTo(sx + lean * 18, y0 - 26 - hh * 0.6, sx + lean * hh, y0 - 26 - hh * (1 - 0.3 * abs(lean))); }
          } else if (k === 1 || k === 4) {   // windows in the back wall: the Earth through them
            for (let i = 0; i < 3; i++) { const wx = R0 + 30 + i * 80; solid(B, 'blue', [[wx, y0 - 150], [wx + 56, y0 - 150], [wx + 56, y0 - 70], [wx, y0 - 70]]); line(B.blue, [[wx + 28, y0 - 150], [wx + 28, y0 - 70]], false); }
          } else if (k === 2) {              // lockers, one left open
            for (let i = 0; i < 4; i++) { const lx2 = R0 + 40 + i * 52; line(B.dim, [[lx2, y0], [lx2, y0 - 130], [lx2 + 46, y0 - 130], [lx2 + 46, y0]], false); solid(B, 'amber', [[lx2 + 36, y0 - 70], [lx2 + 40, y0 - 70], [lx2 + 40, y0 - 60], [lx2 + 36, y0 - 60]]); }
            line(B.dim, [[R0 + 196, y0 - 130], [R0 + 226, y0 - 120], [R0 + 226, y0 - 8], [R0 + 196, y0]], false);
          } else if (k === 3 || k === 6) {   // cargo netted to the floor; and a flower someone painted on the wall
            solid(B, 'hull', [[R0 + 40, y0], [R0 + 40, y0 - 50], [R0 + 110, y0 - 50], [R0 + 110, y0]]); solid(B, 'hull', [[R0 + 116, y0], [R0 + 116, y0 - 38], [R0 + 170, y0 - 38], [R0 + 170, y0]]);
            line(B.amber, [[R0 + 34, y0], [R0 + 75, y0 - 62], [R0 + 140, y0 - 50], [R0 + 176, y0]], false);
            const fp = new Path2D(); flowerFig(fp, R1 - 40, y0 - 120, 30, 1); line(fp, [[R1 - 40, y0 - 120], [R1 - 42, y0 - 50]], false); glow(ctx, fp, '#ff7ae0', '#ffe0f8', 1, 0.55);
          }
        });
      }
      // ---- the hub: the drum's hoops, its roof, its axis; the exact centre
      if (see(D0, SW)) {
        line(B.hull, [[D0, CEIL], [SW, CEIL]], false); line(B.dim, [[D0, CEIL - 12], [SW, CEIL - 12]], false);
        for (let hx = D0 + 160; hx < SW; hx += 360) { if (!see(hx - 60, hx + 60)) continue; const top = CEIL, bot = hx < F0 ? -1177 : hx > F1 ? PIT : FLOOR; B.dim.moveTo(hx, top); B.dim.quadraticCurveTo(hx + 46, (top + bot) / 2, hx, bot); B.dim.moveTo(hx, top); B.dim.quadraticCurveTo(hx - 46, (top + bot) / 2, hx, bot); }
        ctx.strokeStyle = 'rgba(120,170,255,0.22)'; ctx.lineWidth = 1.5; ctx.setLineDash([14, 22]); ctx.beginPath(); ctx.moveTo(max(D0, v.x0), AXIS); ctx.lineTo(min(SW, v.x1), AXIS); ctx.stroke(); ctx.setLineDash([]);
        circ(B.dim, PX, AXIS, 62); circ(B.dim, PX, AXIS, 96);
        for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4; line(B.dim, [[PX + cos(a) * 96, AXIS + sin(a) * 96], [PX + cos(a) * 118, AXIS + sin(a) * 118]], false); }
        for (const px of [4300, 5000, 5900, 6700]) { plumb(px, CEIL + 150); plumb(px + 300, FLOOR - 250); }
        /* what floats in the hub: strings of lamps, loose in long waves; globes of water, wobbling;
           seed trays turning over. Nothing here knows which way is up (it was sparse: a drum with
           nothing in it) */
        for (const [x0, x1, yy, ph] of [[D0 + 200, 4900, AXIS - 210, 0], [5500, SW - 120, AXIS + 190, 2], [4700, 6100, AXIS - 300, 4]]) {
          if (!see(x0, x1)) continue;
          const pts = []; for (let xx = x0; xx <= x1; xx += 40) pts.push([xx, yy + 26 * sin(xx * 0.006 + t * 0.35 + ph) + 10 * sin(xx * 0.017 - t * 0.5)]);
          line(B.dim, pts, false);
          for (let i = 1; i < pts.length; i += 2) { const [a, b] = pts[i], col = ['amber', 'green', 'blue', 'red'][(i + ph) % 4]; solid(B, col, [[a - 3, b], [a, b - 4], [a + 3, b], [a, b + 5]]); }
        }
        for (const [gx, gy, r, ph] of [[4560, AXIS + 70, 22, 0], [5050, AXIS - 120, 15, 1.4], [5720, AXIS + 110, 26, 2.6], [6380, AXIS - 60, 18, 3.9]]) {
          if (!see(gx - 60, gx + 60)) continue;
          const cx = gx + 30 * sin(t * 0.13 + ph), cy = gy + 20 * cos(t * 0.11 + ph), w2 = 1 + 0.12 * sin(t * 2.1 + ph);
          B.blue.moveTo(cx + r * w2, cy); B.blue.ellipse(cx, cy, r * w2, r / w2, 0, 0, PI * 2);
          B.dim.moveTo(cx - r * 0.4, cy - r * 0.35); B.dim.quadraticCurveTo(cx, cy - r * 0.6, cx + r * 0.35, cy - r * 0.4);
        }
        for (const [cx0, cy0, ph] of [[4900, AXIS + 160, 0.5], [6250, AXIS - 200, 2.2], [5320, AXIS + 240, 4.1]]) {
          if (!see(cx0 - 60, cx0 + 60)) continue;
          const T = tf(cx0 + 24 * sin(t * 0.1 + ph), cy0 + 16 * cos(t * 0.09 + ph), t * 0.25 + ph);
          solid(B, 'hull', box(T, -26, -8, 26, 8)); for (let i = -2; i <= 2; i++) { const [a, b] = T(i * 10, -8), [c, d] = T(i * 10 + 4 * sin(t + i), -22); B.green.moveTo(a, b); B.green.lineTo(c, d); }
        }
        const pet = secrets[1];
        if (!pet.found && see(PX - 200, PX + 200)) {
          ctx.globalCompositeOperation = 'lighter';
          const gr = ctx.createRadialGradient(PX, AXIS, 0, PX, AXIS, 90); gr.addColorStop(0, 'rgba(255,120,220,0.4)'); gr.addColorStop(1, 'rgba(255,120,220,0)'); ctx.fillStyle = gr; ctx.fillRect(PX - 90, AXIS - 90, 180, 180);
          ctx.fillStyle = 'rgba(255,230,250,0.6)'; for (let k = 0; k < 14; k++) ctx.fillRect(PX + 70 * (hash(k) - 0.5), AXIS + 70 * (hash(k + 20) - 0.5), 2, 2);   // dust, hanging: it does not fall here
          ctx.globalCompositeOperation = 'source-over';
          const pp = new Path2D(), T = tf(PX, AXIS, 0.2 * sin(t * 0.4)); line(pp, [T(0, 22), T(-15, 2), T(-8, -20), T(4, -24), T(15, -2)], true); line(pp, [T(0, 22), T(2, -20)], false);
          ctx.fillStyle = '#3a0a30'; ctx.fill(pp); glow(ctx, pp, '#ff7ae0', '#ffe0f8', 1.2, 1);
        }
      }
      // ---- the far shaft, B deck: its lamps (red, once the hull has gone), its sign
      if (see(SW - 60, SW + 120)) {
        // the drum's end: a bulkhead (a lone line, it read as glass, the Earth seen through it)
        const y0 = CEIL - 30, y1 = DECK - 280;
        ctx.fillStyle = '#0b1019'; ctx.fillRect(SW, y0, 56, y1 - y0);
        line(B.hull, [[SW + 56, y0], [SW + 56, y1]], false);
        for (let yy = y0 + 40; yy < y1 - 20; yy += 120) { line(B.dim, [[SW + 8, yy], [SW + 48, yy]], false); circ(B.dim, SW + 14, yy + 14, 3); circ(B.dim, SW + 42, yy + 14, 3); }
        for (let yy = y0 + 100; yy < y1; yy += 240) solid(B, 'amber', [[SW + 22, yy], [SW + 34, yy], [SW + 34, yy + 26], [SW + 22, yy + 26]]);
      }
      if (see(F1, BRX + 300)) {
        for (let k = 0; k < 5; k++) { const y = -1260 + k * 170; solid(B, 'amber', [[F1 + 4, y], [F1 + 26, y + 16], [F1 + 4, y + 32]]); solid(B, 'amber', [[SHAFT - 4, y + 420], [SHAFT - 26, y + 436], [SHAFT - 4, y + 452]]); }
        const alarm = br.state > 0, on = alarm && sin(t * 9) > 0;
        for (let lx = SW + 90; lx < BRX - 40; lx += 150) solid(B, alarm ? (on ? 'red' : 'dim') : 'amber', [[lx, DECK - 278], [lx + 60, DECK - 278], [lx + 52, DECK - 266], [lx + 8, DECK - 266]]);
        line(B.dim, [[SW + 60, DECK - 200], [SW + 60, DECK - 60], [SW + 300, DECK - 60], [SW + 300, DECK - 200]], true);
        ctx.fillStyle = 'rgba(207,224,255,0.5)'; ctx.fillText('B DECK', SW + 180, DECK - 215);
        plumb(SW + 400, DECK - 250);
        // the hull, from outside: its skin, a rail, an aerial
        line(B.hull, [[BRX + 6, -2500], [BRX + 6, DECK - 152]], false); line(B.hull, [[BRX + 6, DECK + 6], [BRX + 6, -200]], false);
        for (let y = -2400; y < -250; y += 220) line(B.dim, [[BRX + 6, y], [BRX + 34, y], [BRX + 34, y + 120], [BRX + 6, y + 120]], false);
        line(B.dim, [[BRX + 6, DECK - 620], [BRX + 150, DECK - 700]], false); circ(B.dim, BRX + 150, DECK - 700, 26);
      }
      // ---- the array: its wings behind the boom, the truss under it
      if (see(9400, HATCH + 40)) {
        for (const wx of [9800, 10120]) for (const [y0, y1] of [[BOOM + 90, BOOM + 420]]) {
          solid(B, 'blue', [[wx, y0], [wx + 290, y0], [wx + 290, y1], [wx, y1]]);
          for (let k = 1; k < 5; k++) line(B.blue, [[wx + k * 58, y0], [wx + k * 58, y1]], false);
          for (let k = 1; k < 4; k++) line(B.blue, [[wx, y0 + k * 82], [wx + 290, y0 + k * 82]], false);
          line(B.dim, [[wx + 145, BOOM], [wx + 145, y0]], false);
        }
        for (let x = B0; x < HATCH - 60; x += 110) { const y0 = boomY(x), y1 = boomY(x + 110); line(B.dim, [[x, y0], [x + 55, y0 + 52], [x + 110, y1]], false); line(B.dim, [[x + 55, y0 + 52], [x + 165, y1 + 52]], false); }
      }
      // ---- the cupola: glass all round
      if (see(HATCH - 60, X1 + 60)) {
        const cxx = (HATCH + X1) / 2, r = (X1 - HATCH) / 2, n = 9, pts = [], pts2 = [];
        for (let k = 0; k <= n; k++) { const a = PI + k / n * PI; pts.push([cxx + cos(a) * r, CUP + sin(a) * 470]); pts2.push([cxx + cos(a) * r * 0.62, CUP + sin(a) * 300]); }
        line(B.hull, pts, false); line(B.dim, pts2, false);
        for (let k = 1; k < n; k++) line(B.dim, [pts2[k], pts[k]], false);
        line(B.hull, [[HATCH, CUP + 14], [X1, CUP + 14]], false);
        solid(B, 'amber', [[HATCH - 8, CUP - 242], [HATCH + 8, CUP - 242], [HATCH + 8, CUP - 230], [HATCH - 8, CUP - 230]]); line(B.amber, [[HATCH, CUP + 14], [HATCH, CUP + 40]], false);
        plumb(HATCH + 520, CUP - 330);
      }
      ink(ctx, B, 0.8);
      ctx.textAlign = 'left';
    },

    drawMid(R, G, v) {
      const { ctx } = R, see = (x0, x1) => x1 > v.x0 && x0 < v.x1, B = mk(), t = clk;
      drawRimMid(R, v, rim);
      // ---- the car
      { const c = carAt(); if (see(c.x - 120, c.x + 120)) {
        solid(B, 'hull', [[c.x - CARH, c.y], [c.x + CARH, c.y], [c.x + CARH - 8, c.y + 16], [c.x - CARH + 8, c.y + 16]]);
        line(B.dim, [[c.x - CARH + 6, c.y], [c.x - CARH + 6, c.y - 92], [c.x + CARH - 6, c.y - 92], [c.x + CARH - 6, c.y - 40]], false);
        solid(B, cs.wait > 0 ? 'green' : 'amber', [[c.x - 12, c.y + 4], [c.x + 12, c.y + 4], [c.x + 12, c.y + 11], [c.x - 12, c.y + 11]]);
      } }
      // ---- the crates, tumbling
      for (const c of crates) { const N = c.pl.chains[0].nodes, a = c.pl.nodes[N[0]], b = c.pl.nodes[N[N.length - 1]]; if (!see(a.x - 100, b.x + 100)) continue;
        const T = tf((a.x + b.x) / 2, (a.y + b.y) / 2, Math.atan2(b.y - a.y, b.x - a.x)); solid(B, 'hull', box(T, -64, -16, 64, 16)); line(B.dim, [T(-64, -16), T(64, 16)], false); line(B.dim, [T(-64, 16), T(64, -16)], false); line(B.amber, [T(-20, -16), T(20, -16)], false); }
      // ---- the nets
      for (const n of nets) { if (!see(n.x - 120, n.x + 120)) continue; const N = n.pl.chains[0].nodes, P = n.pl.nodes;
        const top = N.map(k => [P[k].x, P[k].y]); line(B.amber, top, false);
        for (let k = 0; k < top.length; k++) { const [x, y] = top[k], s = k / (top.length - 1), sag = 46 * sin(s * PI); line(B.dim, [[x, y], [x - 8, y + sag]], false); if (k) { const [px, py] = top[k - 1], ps = (k - 1) / (top.length - 1); line(B.dim, [[px - 8, py + 46 * sin(ps * PI)], [x - 8, y + sag]], false); line(B.dim, [[px, py], [x - 8, y + sag]], false); } }
        line(B.dim, [top[0], [top[0][0] - 60, top[0][1] - 90]], false); line(B.dim, [top[top.length - 1], [top[top.length - 1][0] + 60, top[top.length - 1][1] - 90]], false); }
      // ---- the lip outside; the boom (bright: it is the way), its scoop; the panels, turning
      if (see(9400, HATCH + 40)) {
        const N = boom.chains[0].nodes, P = boom.nodes; line(B.hull, N.filter(k => P[k].x >= LN.x1 - 4).map(k => [P[k].x, P[k].y]), false);
        line(B.dim, [[B0 - 190, BOOM + 190], [B0 - 190, BOOM + 244], [B0 - 120, BOOM + 120]], false);
        // (each hung from a spar overhead: a mast up from the boom would stand where you walk)
        for (const q of panels) { const T = tf(q.x, q.y, q.a()); solid(B, 'blue', box(T, -PH, -7, PH, 7)); for (let k = -2; k <= 2; k++) line(B.blue, [T(k * 26, -7), T(k * 26, 7)], false); line(B.dim, [[q.x - 40, q.y - 160], [q.x, q.y], [q.x + 40, q.y - 160]], false); circ(B.amber, q.x, q.y, 6); }
        line(B.dim, [[panels[0].x - 120, panels[0].y - 160], [panels[panels.length - 1].x + 120, panels[panels.length - 1].y - 160]], false);
      }
      // ---- the hand-line: a slack cable, two strands, its clips; a lamp where it leaves the lip
      if (see(LN.x0 - 40, LN.x1 + 40)) {
        const N = boom.chains[0].nodes, P = boom.nodes, pts = N.filter(k => P[k].x >= LN.x0 - 1 && P[k].x <= LN.x1 + 1).map(k => [P[k].x, P[k].y]);
        line(B.amber, pts, false); line(B.dim, pts.map(([a, b]) => [a, b + 7]), false);
        for (let i = 1; i < pts.length - 1; i += 2) { const [a, b] = pts[i]; line(B.dim, [[a, b], [a, b + 7]], false); solid(B, 'amber', [[a - 4, b - 3], [a + 4, b - 3], [a + 4, b + 3], [a - 4, b + 3]]); }
        solid(B, 'amber', [[LN.x0 - 10, LN.y0 - 64], [LN.x0 + 10, LN.y0 - 64], [LN.x0 + 10, LN.y0 - 52], [LN.x0 - 10, LN.y0 - 52]]); line(B.dim, [[LN.x0, LN.y0], [LN.x0, LN.y0 - 52]], false);
      }
      ink(ctx, B, 1);
    },

    drawFront(R, G, v) {
      const { ctx } = R, m = R.mant, t = clk, see = (x0, x1) => x1 > v.x0 && x0 < v.x1;
      drawRimFront(R, v, rim);
      // ---- the breach: a crack while the alarm sounds; then the hole, and the air going out through it
      if (br.state > 0 && see(BRX - 900, BRX + 500)) {
        const k = br.state === 1 ? br.t / 0.9 : 1, p = new Path2D();
        for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2 + 0.3, r = (i % 2 ? 34 : 74) * k * (0.8 + 0.4 * hash(i)); i ? p.lineTo(BRX + 3 + cos(a) * r * 0.5, HOLE + sin(a) * r) : p.moveTo(BRX + 3 + cos(a) * r * 0.5, HOLE + sin(a) * r); }
        p.closePath(); ctx.fillStyle = '#000004'; ctx.fill(p); glow(ctx, p, '#ffb347', '#ffffff', 1.2, 0.9);
        if (br.state === 2) {
          ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(220,235,255,0.5)'; ctx.lineWidth = 1.8; ctx.beginPath();
          for (let i = 0; i < 26; i++) {
            const u = (t * (0.9 + 0.7 * hash(i)) + hash(i + 7)) % 1, x = SW + 40 + (BRX + 260 - SW) * u * u, y0 = DECK - 20 - 240 * hash(i + 13), pull = ss(SW, BRX, x);
            const y = x > BRX ? HOLE + (y0 - HOLE) * 0.2 + (x - BRX) * (hash(i + 3) - 0.5) * 0.8 : y0 + (HOLE - y0) * pull * pull;
            ctx.moveTo(x, y); ctx.lineTo(x - 30 - 60 * u, y - (HOLE - y0) * 0.05);
          }
          ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
        }
      }
      // ---- the hatch's guide: a lamp over it, and its light along the way in (bright while it draws you)
      if (see(HATCH - 520, HATCH + 60)) {
        const g = out.guide || 0, bl = 0.5 + 0.5 * sin(t * 3);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(255,210,122,${0.035 + 0.025 * bl + 0.12 * g})`;
        ctx.beginPath(); ctx.moveTo(HATCH - 4, CUP - 236); ctx.lineTo(HATCH - 520, CUP - 470); ctx.lineTo(HATCH - 520, CUP + 40); ctx.lineTo(HATCH - 4, CUP - 4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = `rgba(255,220,150,${0.5 + 0.4 * bl})`; ctx.beginPath(); ctx.arc(HATCH - 2, CUP - 236, 5, 0, PI * 2); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
      // ---- the airlock's breath
      const al = world.airlock();
      if (al > 0 && see(1450, 2100)) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(220,235,255,${0.4 * al})`; ctx.lineWidth = 1.6; ctx.beginPath(); for (let i = 0; i < 12; i++) { const x = 1720 + ((t * 620 + i * 53) % 330), y = -40 - 250 * hash(i + 2); ctx.moveTo(x, y); ctx.lineTo(x + 40, y + 3 * sin(i)); } ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; }
      // ---- the far spoke's downdraught: faint streaks going down
      if (see(DRAFT.x0, DRAFT.x1) && v.y0 < DRAFT.y1) {
        ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(200,225,255,0.22)'; ctx.lineWidth = 1.4; ctx.beginPath();
        for (let i = 0; i < 18; i++) { const u = (t * 0.35 + hash(i + 31)) % 1, xx = DRAFT.x0 + 120 + (DRAFT.x1 - DRAFT.x0 - 160) * hash(i + 17), yy = CEIL + 40 + (DRAFT.y1 - CEIL) * u; ctx.moveTo(xx, yy); ctx.lineTo(xx + 2 * sin(i), yy + 40); }
        ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
      }
      // ---- the spoke's vents, blowing
      for (const vt of VENTS) {
        const b = world.vent(vt); if (b <= 0 || !see(vt.x0 - 40, vt.x1 + 40)) continue;
        ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(220,235,255,${0.45 * b})`; ctx.lineWidth = 1.6; ctx.beginPath();
        for (let i = 0; i < 14; i++) { const u = (t * 2.1 + hash(i + 4)) % 1, xx = vt.x - 20 - u * (vt.x - vt.x0), yy = vt.y1 - 30 - (vt.y1 - vt.y0 - 60) * hash(i + 9); ctx.moveTo(xx, yy); ctx.lineTo(xx - 46, yy + 2 * sin(i)); }
        ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
      }
      // ---- reeled back more than once and nothing struck yet: the next drone is ringed
      if (out.reels > 1 && !out.struck && m && m.pos.x > BRX && m.pos.x < HATCH) {
        let nb = null; for (const b of space) if (b.alive && b.x > m.pos.x - 40 && (!nb || b.x < nb.x)) nb = b;
        if (nb) { const p = 0.5 + 0.5 * sin(t * 6); ctx.strokeStyle = `rgba(255,210,122,${0.4 + 0.5 * p})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(nb.x, nb.y, 30 + 8 * p, 0, PI * 2); ctx.stroke(); }
      }
      // ---- the tether, outside: from where it is made fast to you
      if (m && m.state !== 'dead' && m.pos.x > BRX && m.pos.x < HATCH) {
        const a = out.anchor, dx = m.pos.x - a.x, dy = m.pos.y - a.y, d = hypot(dx, dy) || 1, slack = out.reel ? 0 : min(60, d * 0.12);
        const p = new Path2D(); p.moveTo(a.x, a.y + 20); p.quadraticCurveTo(a.x + dx * 0.5 - dy / d * slack, a.y + dy * 0.5 + dx / d * slack + slack, m.pos.x, m.pos.y);
        glow(ctx, p, out.reel ? '#ffffff' : '#ffd27a', '#ffffff', out.reel ? 1.2 : 0.7, out.reel ? 1 : 0.6);
        // and how much of it is left to run
        if (!out.reel && m.state !== 'ground' && out.t > 1.2) { const k = (out.t - 1.2) / (RING.reel - 1.2); ctx.strokeStyle = `rgba(255,120,90,${0.35 + 0.5 * k})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(m.pos.x, m.pos.y, 34, -PI / 2, -PI / 2 + PI * 2 * (1 - k)); ctx.stroke(); }
      }
      // ---- dust: it falls where there is weight, hangs where there is none (and drifts off the axis). None outside
      const cx = R.cam.x, cy = R.cam.y;
      if (!(cx > BRX + 300 && cx < HATCH - 200)) {
        const g = gravAt(cx, cy), w = v.x1 - v.x0, h = v.y1 - v.y0; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(225,238,255,0.5)';
        for (let k = 0; k < 44; k++) {
          const x = v.x0 + (((hash(k) * w + 9 * sin(t * 0.3 + k)) % w) + w) % w, x_in = !(x > BRX + 8 && x < HATCH);
          const y = v.y0 + (((hash(k + 50) * h + t * 140 * g * (0.6 + 0.8 * hash(k + 80))) % h) + h) % h;
          if (x_in) ctx.fillRect(x, y, 2, 2 + 5 * abs(g));
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      // ---- the alarm: the whole deck goes red, on and off
      if (br.state > 0 && m && m.pos.x > SHAFT - 200 && m.pos.x < BRX + 40) { ctx.fillStyle = `rgba(255,40,30,${0.07 * max(0, sin(t * 9))})`; ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0); }
    },
  };
  return world;
}

export default {
  id: 'ring', name: 'THE RING',
  par: 75,                       // the scripted player (ring) from the garden: 48.1 s; the rim before it about 27
  calm: 'ring',
  ambience: 'spore',
  theme: {
    sky: [[0, '#000003'], [0.6, '#01020a'], [1, '#040816']],
    body: 'none', stars: true, starCol: '225,236,255', clouds: false, particles: 'none', layerVPar: 0.3,
    layerCol: ['#080c16', '#0a101c', '#0d1524'], layerEdge: ['rgba(190,215,255,0.16)', 'rgba(195,220,255,0.22)', 'rgba(205,228,255,0.3)'], haze: '4,8,18',
    stemFill: '#07140e', stemEdge: '#8fe8b0', stemCore: '#f0fff4',
    leafFill: '#08200f', leafEdge: '#5aeb8c', leafCore: '#d8ffe4', vein: 'rgba(90,235,140,0.35)',
    bladeEdge: '#7df09a', bladeCore: '#e8ffe8', vineEdge: '#ffcf7a',
    padFill: '#0a2014', padEdge: '#5aeb8c', padCore: '#d8ffe4',
    capFill: '#101624', capEdge: '#ffb347', capCore: '#fff0d0',
    ground: 'plate', groundFill: '#0a0e16', groundEdge: '#dfeaff', groundCore: '#ffffff', tuft: 'rgba(120,240,160,0.3)',
    water: 'rgba(0,1,5,0.94)', waterEdge: '#2a468a', waterCore: '#6f8fd8', glint: '90,130,255',
    facet: 'rgba(200,225,255,0.16)', cattail: '#30405a', cattailEdge: '#cfe0ff',
    banner: '#dfeaff', island: '#0a0e16', islandEdge: 'rgba(223,234,255,0.55)',
  },
  air: { mist: '120,160,255', mistA: 0.02, rays: '255,236,200', raysA: 0.05, lantern: '235,244,255' },
  bloom: ['#ffffff', '#8fe8b0', '#ffcf7a'],
  // far off: the rest of the ring, coming round: its hull in long arcs, modules, dishes, wings of cells, masts
  layerItem(L, rnd, x) {
    const r = rnd();
    if (L === 0) return r < 0.6 ? { kind: 'arc', x, w: 900 + rnd() * 900, h: 120 + rnd() * 160, ph: rnd() * 6 } : { kind: 'wing', x, w: 200 + rnd() * 160, h: 150 + rnd() * 120, ph: rnd() * 6 };
    if (L === 1) return r < 0.45 ? { kind: 'module', x, w: 170 + rnd() * 160, h: 60 + rnd() * 40, ph: rnd() * 6 } : r < 0.7 ? { kind: 'dish', x, h: 130 + rnd() * 90, ph: rnd() * 6 } : { kind: 'wing', x, w: 150 + rnd() * 100, h: 110 + rnd() * 80, ph: rnd() * 6 };
    return r < 0.4 ? { kind: 'mast', x, h: 170 + rnd() * 160, ph: rnd() * 6 } : r < 0.75 ? { kind: 'module', x, w: 220 + rnd() * 180, h: 70 + rnd() * 50, ph: rnd() * 6 } : { kind: 'dish', x, h: 110 + rnd() * 60, ph: rnd() * 6 };
  },
  layerPath(fill, edge, glowP, it, x, t) {
    switch (it.kind) {
      case 'arc': {   // a length of the ring's hull, bowed: windows along it
        fill.moveTo(x - it.w / 2, 0); fill.quadraticCurveTo(x, -it.h * 2, x + it.w / 2, 0); fill.closePath();
        edge.moveTo(x - it.w / 2, 0); edge.quadraticCurveTo(x, -it.h * 2, x + it.w / 2, 0);
        for (let k = 1; k < 8; k++) { const u = k / 8, wx = x - it.w / 2 + it.w * u, wy = -it.h * 4 * u * (1 - u) + 24; glowP.moveTo(wx, wy); glowP.lineTo(wx + 16, wy); }
        return true;
      }
      case 'module': {
        const w = it.w / 2, h = it.h;
        fill.moveTo(x - w, 0); fill.lineTo(x - w, -h * 0.7); fill.lineTo(x - w + 16, -h); fill.lineTo(x + w - 16, -h); fill.lineTo(x + w, -h * 0.7); fill.lineTo(x + w, 0); fill.closePath();
        edge.moveTo(x - w, -h * 0.7); edge.lineTo(x - w + 16, -h); edge.lineTo(x + w - 16, -h); edge.lineTo(x + w, -h * 0.7);
        for (let k = 0; k < 3; k++) { const wx = x - w * 0.6 + k * w * 0.6; glowP.moveTo(wx - 8, -h * 0.5); glowP.lineTo(wx + 8, -h * 0.5); }
        return true;
      }
      case 'dish': {
        const a = 0.5 * sin(t * 0.1 + it.ph), tx = x + sin(a) * 30, ty = -it.h;
        fill.moveTo(x - 4, 0); fill.lineTo(x - 3, -it.h); fill.lineTo(x + 3, -it.h); fill.lineTo(x + 4, 0); fill.closePath();
        edge.moveTo(tx - 46, ty - 10); edge.quadraticCurveTo(tx, ty + 34, tx + 46, ty - 10); edge.lineTo(tx - 46, ty - 10); edge.moveTo(tx, ty); edge.lineTo(tx + sin(a) * 20, ty - 34);
        return true;
      }
      case 'wing': {   // a wing of cells, edge on to the sun
        const w = it.w / 2, h = it.h;
        fill.moveTo(x - 3, 0); fill.lineTo(x - 3, -h * 0.4); fill.lineTo(x + 3, -h * 0.4); fill.lineTo(x + 3, 0); fill.closePath();
        fill.moveTo(x - w, -h * 0.4); fill.lineTo(x + w, -h * 0.5); fill.lineTo(x + w, -h); fill.lineTo(x - w, -h * 0.9); fill.closePath();
        edge.moveTo(x - w, -h * 0.4); edge.lineTo(x + w, -h * 0.5); edge.lineTo(x + w, -h); edge.lineTo(x - w, -h * 0.9); edge.closePath();
        for (let k = 1; k < 4; k++) { edge.moveTo(x - w + k * w / 2, -h * (0.4 + 0.025 * k)); edge.lineTo(x - w + k * w / 2, -h * (0.9 + 0.025 * k)); }
        return true;
      }
      case 'mast': {
        fill.moveTo(x - 5, 0); fill.lineTo(x - 2, -it.h); fill.lineTo(x + 2, -it.h); fill.lineTo(x + 5, 0); fill.closePath();
        for (let k = 1; k < 4; k++) { const y = -it.h * k / 4; edge.moveTo(x - 22 + k * 4, y); edge.lineTo(x + 22 - k * 4, y); }
        if (sin(t * 2 + it.ph) > 0.4) { glowP.moveTo(x - 2, -it.h - 4); glowP.lineTo(x + 2, -it.h - 4); }
        return true;
      }
    }
    return false;
  },
  /* A lydian, all three: the ring (a slow waltz: a flute over a plucked figure and a soft
     pad), the hub (the same with nothing under it: no bass, no drum), and outside (one held
     note and a slow bell: a breath). At the cupola it is the ring's again, whole. */
  moods: {
    ring: { bpm: 104, steps: 12, root: 57, mode: 'lydian', prog: [0, 1, 0, 4, 0, 1, 3, 0],
      lead: { inst: 'flute', oct: 2, rhythm: 'x.....x..x..', vol: 0.3 },
      bass: { inst: 'tri', pat: 'R.....5.....', vol: 0.5 },
      comp: { inst: 'pluck', kind: 'arp', pat: '..x.x...x.x.', vol: 0.16 },
      pad: { inst: 'pad', vol: 0.12 },
      drums: { kick: 'x.....x.....', shaker: '..x.x...x.x.' }, echo: 0.4 },
    hub: { bpm: 104, steps: 12, root: 57, mode: 'lydian', prog: [0, 1, 0, 4, 0, 1, 3, 0],
      lead: { inst: 'flute', oct: 2, rhythm: 'x.....x..x..', vol: 0.26 },
      comp: { inst: 'bell', kind: 'arp', pat: '..x.....x...', vol: 0.1 },
      pad: { inst: 'choir', vol: 0.14 }, echo: 0.6 },
    outside: { bpm: 52, steps: 12, root: 57, mode: 'lydian', prog: [0, 0, 0, 0, 0, 0, 0, 0],
      lead: { inst: 'bell', oct: 1, rhythm: 'x...........', vol: 0.2 },
      pad: { inst: 'pad', vol: 0.07, dark: true }, echo: 0.65 },
  },
  sections: [['the dock', -8120, -6780], ['the carousel and the gallery', -6780, -4360, [-6770, -40]], ['the quarters', -4360, -2680, [-4350, -140]], ['the farm', -2680, -1780, [-2670, -150]], ['the shaft and the hatch', -1780, 80, [-1770, -300]], ['the rim garden', 80, 1700], ['the cupola', HATCH + 110, GX - 140, [HATCH + 130, CUP - 40]]],
  build,
};
