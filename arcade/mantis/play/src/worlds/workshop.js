/*
 * THE WORKSHOP. World 11: Florence, an afternoon, about 1490. Terracotta, warm plaster,
 * brass, paper. Inside and out, and built by height: 2,400 up from the courtyard to the
 * ball on top of the dome.
 *
 * THE RULE: BALANCE. Everything here is weighed, and answers where you stand.
 *   a scale     two pans on a beam. The heavier pan goes down and sends the other up, and
 *               you are a weight like any other
 *   a lift      two pans on a rope over two sheaves. Stand in the near pan: it sinks, and
 *               trips the hopper; a bronze ball rolls down the rail into the far pan, and
 *               that is heavier than you are. Up you go. Step off and the ball rolls out
 *   a gear      a wheel of pegs on the clock's wall, turning; wheels that mesh turn
 *               opposite ways. A peg is a step that goes away
 *   the machine kept in the air by weight too: yours, landing on its deck as the wings
 *               come down
 *
 *   0  the way in       -7,900 to -420, from 700 up down to 0: a hill, a bridge of shops, a
 *                       giant half carved, the dyers' lanes (workshop-road.js)
 *   1  the courtyard    0 to 1500, level. The great scale, sacks in its far pan
 *   2  the scale room   1500 to 3800, 0 up to 880, in three floors, each behind a smooth
 *                       wall nobody climbs: its lift is the way up (the rule, needed). LOW
 *                       ride each one up; MIDDLE stand on the next one's ball pan as it sinks
 *                       under you; HIGH the doves in the rafters, kill to kill, to the loft
 *   3  the clock        3800 to 6440, 700 up to 1700. LOW four steps and the hoist (a lift
 *                       again, the long way round under the wheels); MIDDLE the gear train:
 *                       the great wheel up and over, across the small one against its turn,
 *                       up the third, and the escapement's pallet, which ticks from side
 *                       to side as a ledge; HIGH the moths round its lamps, over the great
 *                       wheel to the dark room, and at the escapement
 *   4  the roof         6440 to 7200, up to 2100: the loggia, the machine on its ramp
 *   5  THE FLYING MACHINE   7200 to 12400. Step aboard and it rolls off the roof. It flies
 *                       right on its own and sinks. A jump that lands as the wings come
 *                       down lifts it. Over the roofs, down over the Arno and under the
 *                       corridor's bridge, then the climb: over the cathedral's front and up
 *                       the dome to its lantern. Too low for the dome, it wheels away and
 *                       comes back to the tower by the loggia for you, and each time it
 *                       comes round it holds the air a little better: nobody is stranded.
 *                       A fall is a fall into the river, and back to the tower, where it
 *                       comes for you. LOW ride it round until it holds the air (two laps,
 *                       slow); MIDDLE the beat; HIGH the beat, high enough to strike the
 *                       doves over the climb
 *   6  the dome's top   12400 to 13200, 2400 up: the flower, in the gilded ball
 *
 * What it says: the inventor's notebook is pinned page by page up the scale room's wall.
 * A mantis drawn from life, and beside it the wing. Secrets: the model he drew from, on
 * his desk (the petal); and the camera obscura in the clock tower, the city upside down
 * on its wall and something in its sky.
 */
import { makeStem, makeBroadleaf, makeGround } from '../plants.js';
import { makeBug } from '../bugs.js';
import { makeMover } from '../traps.js';
import { glow, poly, ell } from '../draw.js';   // used only inside functions (a cycle: never at load)
import { drawOther } from '../figure.js';
import { buildCity, HILLS, STREETS, CITY0, drawCityBack, drawCityMid, drawCityFront } from './workshop-road.js';

const { sin, cos, PI, min, max, abs, hypot, floor, round } = Math;
const TAU = PI * 2;
const clamp = (v, a, b) => max(a, min(b, v)), lerp = (a, b, u) => a + (b - a) * u;
const ss = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const hash = n => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };
// a line through points, read at x
const along = (pts, x) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [a, b] = pts[i - 1], [c, d] = pts[i]; return b + (d - b) * (x - a) / ((c - a) || 1); }
  return pts[pts.length - 1][1];
};

/* ------------------------------------------------------------------ the layout */
const ROOM0 = 1500, ROOM1 = 3800, CLOCK1 = 6440, EDGE = 7200;
/* The scale room goes up in three floors, each behind a panelled wall too smooth to climb
   (slick): the only way up each is its lift, its pan against the wall. [where it starts, its top] */
const TIERS = [[ROOM0, 0], [2240, -380], [2760, -630], [3280, -880]], LOFT1 = 3900;
const tierY = x => { let y = 0; for (const [x0, ty] of TIERS) if (x >= x0) y = ty; return x >= LOFT1 ? -700 : y; };
const TREAD = 230;
const CS0 = 4600, CRISE = 1000 / 9, CSTEPS = 4;              // the clock's stair: four steps, then the hoist
const CSTOP = -700 - Math.round(CRISE * CSTEPS), HOISTW = 5828;   // its top; the wall the hoist goes up
const clockY = x => x < CS0 ? -700 : x < HOISTW ? -700 - Math.round(CRISE * Math.min(CSTEPS, Math.floor((x - CS0) / TREAD) + 1)) : -1700;
const ROOF = -2100;                                         // the loggia
/* The lifts: a pan you ride, against the wall, and a pan the ball falls into, behind it.
   Each from the floor it stands on to the top of the wall: sunk just over the floor, up level
   with the top; at rest a hop up from the floor (the sack in it is that much lighter than you).
   The fourth is the clock's hoist, the plain way up beside the gear train. */
const PIT = 70;
const lift = (wall, floor, top, o = {}) => {
  // (the pan at rest is flush with the floor, over a pit of its own: walk off the floor's end
  // and you are in it. Under it, nobody: a pan you could walk under was a pan you stood under)
  const ride = wall - 68, sunk = floor + 40, up = top - 2, L = (sunk + up) / 2, D = (sunk - up) / 2, rest = floor - 2;
  return { ride, ball: ride - 260, L, D, sack: (rest - L) / D, floor, top, wall, pit0: ride - 62, roof: -1180, ...o };
};
const LIFTS = [lift(TIERS[1][0], 0, -380), lift(TIERS[2][0], -380, -630), lift(TIERS[3][0], -630, -880), lift(HOISTW, CSTOP, -1700, { roof: -2260, vmax: 55, lip: 40 })];
const DESK = [1850, 1983, -560];
// the lamps on the walls inside, each over a floor: where you go is where the light is
const SCONCES = [[1640, -190], [2480, -570], [2980, -830], [3560, -1080], [3990, -900], [4560, -880], [5020, -1230], [5560, -1350], [6120, -1880]];
const PAN = 60, BALL = 3, SACK = 0.5;   // (SACK: the great scale's sacks)
const ROLL = 0.3;                       // how long the ball takes down its rail (it was 0.75: the scale room was a room of waiting)
// the great scale in the courtyard
const SCALE = { px: 1000, L: -105, D: 70, arm: 190, top: -330 };
// the gear train: centre, pegs, the radius they stand on; one pitch for all (they mesh)
const PITCH = 176, RIM = 250, PEG = 40;   // (RIM: how fast a peg goes, units a second. The clever way must be the quick one)
const gearAt = (g, a, d) => [g.cx + cos(a) * d, g.cy + sin(a) * d];
const GEARS = (() => {
  const g1 = { cx: 4300, cy: -1040, N: 10, w: RIM / 280, th0: 0.4 }; g1.R = PITCH * g1.N / TAU;
  const mesh = (A, N, a, dirn) => {
    const R = PITCH * N / TAU, [cx, cy] = gearAt(A, a, A.R + R), w = -dirn * RIM / R;
    // A has a peg at the mesh at t*, and then B has a gap there: half a pitch on
    const tS = (a - A.th0) / A.w;
    return { cx, cy, N, R, w, th0: a + PI + PI / N - w * tS };
  };
  const g2 = mesh(g1, 5, -PI / 6, 1), g3 = mesh(g2, 9, -35 * PI / 180, -1);
  return [g1, g2, g3];
})();
const PALLET = { x0: 5330, x1: 5600, y: -1740, half: 75, P: 2.4, px: 5465, py: -2060 };
const palletS = t => { const u = (t / PALLET.P) % 1, k = 0.16; return u < k ? ss(u / k) : u < 0.5 ? 1 : u < 0.5 + k ? 1 - ss((u - 0.5) / k) : 0; };
const ESCAPE = { cx: 5465, cy: -1500, R: 150 };
const GALLERY = [5760, 6330, -1700], OBSCURA = [4300, 4600, -1640], BRACKET = [5165, 5250, -1700];   // (the bracket: off the third wheel's shoulder, somewhere to stand and watch the pallet)
// the city under the flight: the roofs, the tower it comes back to, the street, the
// cathedral and its dome
const TOWER = [7700, 7900, -1650], STREET = -1200, NAVE = -1500, TOP = -2400;
const CITY = [[EDGE, -1500], [TOWER[0], -1500], [TOWER[0], TOWER[2]], [TOWER[1], TOWER[2]], [TOWER[1], -1540], [8400, -1540], [8400, STREET],
  [10400, STREET], [10400, NAVE], [11450, NAVE], [11450, -1640], [11500, -1640], [11520, -1800], [11580, -1950], [11680, -2060], [11820, -2130],
  [11980, -2200], [12160, -2290], [12330, -2380], [12400, TOP], [12950, TOP], [13030, -2380], [13110, -2330], [13200, -2250]];
const CORRIDOR = [8990, 9510, -1466];
// the river under it, the Arno, from the roofs' end to the cathedral's flank: a fall from
// the machine is a fall into it. Two of the corridor's piers stand in it
const RIVER = [8400, 10400, STREET + 46], PIERS = [[9100, 9220], [9300, 9420]];
// the top of the stone at x (a wall counts as its top)
const topOf = (pts, x) => {
  if (x < pts[0][0] || x > pts[pts.length - 1][0]) return null;
  let top = null;
  for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1]; if (x < ax || x > bx) continue; const y = bx === ax ? min(ay, by) : ay + (by - ay) * (x - ax) / (bx - ax); top = top === null ? y : min(top, y); }
  return top;
};
const cityY = x => topOf(CITY, clamp(x, EDGE, 13200));

/* The flying machine's air. It flies at V and sinks; between a floor it will not go under
   (it skims) and a ceiling it cannot go over (the corridor it must pass beneath). NEED is
   the line from under the corridor to the lantern: on it, it clears the cathedral and the
   dome and comes in at the gallery. Under it, it meets stone and wheels away. */
const FLY = { V: 300, P: 1.2, sink: 160, sinkMax: 70, pulse: 0.6, back: 520, x0: 7300, y0: ROOF + 28, launch: 7450, perch: [7800, TOWER[2] - 30], dock: [12270, TOP - 28] };
const CEIL = [[7450, -2300], [7950, -2150], [8530, -1640], [8900, -1250], [9500, -1250], [9750, -1650], [10400, -2000], [12250, -2760]];
const FLOOR = [[7450, -1760], [8000, -1760], [8530, -1610], [8900, -1245], [9500, -1245], [9600, -1260]];
const NEED = [[9500, -1250], [12250, -2440]];
const need = x => along(NEED, x);

/* ------------------------------------------------------------------ the far city */
function layerItem(L, rnd, x) {
  const r = rnd();
  if (L === 0) return r < 0.6 ? { kind: 'hills', x, w: 600 + rnd() * 600, h: 150 + rnd() * 170, ph: rnd() * 6 } : { kind: 'cypressrow', x, n: 3 + floor(rnd() * 5), h: 120 + rnd() * 80, ph: rnd() * 6 };
  if (L === 1) {
    if (r < 0.07) return { kind: 'duomo', x, h: 250 + rnd() * 90, ph: rnd() * 6 };
    if (r < 0.3) return { kind: 'campanile', x, h: 230 + rnd() * 220, w: 20 + rnd() * 14, ph: rnd() * 6 };
    return { kind: 'town', x, n: 4 + floor(rnd() * 5), h: 60 + rnd() * 70, ph: rnd() * 6 };
  }
  if (r < 0.55) return { kind: 'town', x, n: 3 + floor(rnd() * 4), h: 46 + rnd() * 54, ph: rnd() * 6 };
  if (r < 0.85) return { kind: 'cypressrow', x, n: 2 + floor(rnd() * 3), h: 90 + rnd() * 70, ph: rnd() * 6 };
  return { kind: 'campanile', x, h: 150 + rnd() * 120, w: 16 + rnd() * 8, ph: rnd() * 6 };
}
function layerPath(fill, edge, glowP, it, x, t, xp) {
  if (it.kind === 'cypressrow') {
    // cypresses along a ridge: dark flames
    for (let k = 0; k < it.n; k++) {
      const cx = x + k * 30 + (k * 13 % 9), h = it.h * (0.7 + ((k * 37 + floor(it.ph * 9)) % 30) / 100), w = 8 + h * 0.035, sway = sin(t * 0.5 + it.ph + k) * 2;
      xp.green.moveTo(cx - w, 0); xp.green.quadraticCurveTo(cx - w * 1.2, -h * 0.55, cx + sway, -h); xp.green.quadraticCurveTo(cx + w * 1.2, -h * 0.55, cx + w, 0); xp.green.closePath();
    }
    return true;
  }
  if (it.kind === 'campanile') {
    // a bell tower: a shaft, a belfry with its openings, a low pyramid of tiles
    const w = it.w, h = it.h;
    fill.moveTo(x - w, 0); fill.lineTo(x - w, -h); fill.lineTo(x + w, -h); fill.lineTo(x + w, 0); fill.closePath();
    fill.moveTo(x - w - 4, -h); fill.lineTo(x - w - 4, -h - 8); fill.lineTo(x + w + 4, -h - 8); fill.lineTo(x + w + 4, -h); fill.closePath();
    xp.roof.moveTo(x - w - 5, -h - 8); xp.roof.lineTo(x, -h - 8 - w * 1.1); xp.roof.lineTo(x + w + 5, -h - 8); xp.roof.closePath();
    for (let q = 1; q < 4; q++) { edge.moveTo(x - w, -h * q / 4); edge.lineTo(x + w, -h * q / 4); }
    for (const s of [-0.45, 0.45]) { glowP.moveTo(x + w * s + 3, -h + 22); glowP.arc(x + w * s, -h + 22, 3, 0, TAU); }
    return true;
  }
  if (it.kind === 'duomo') {
    // the cathedral, far off: its nave, its drum, the dome and the lantern on it
    const h = it.h, r = h * 0.62;
    fill.moveTo(x - r * 2.6, 0); fill.lineTo(x - r * 2.6, -h * 0.42); fill.lineTo(x - r * 1.05, -h * 0.42); fill.lineTo(x - r * 1.05, -h * 0.55); fill.lineTo(x + r * 1.05, -h * 0.55); fill.lineTo(x + r * 1.05, 0); fill.closePath();
    xp.roof.moveTo(x - r, -h * 0.55); xp.roof.bezierCurveTo(x - r * 1.02, -h * 1.05, x - r * 0.25, -h * 1.28, x, -h * 1.32);
    xp.roof.bezierCurveTo(x + r * 0.25, -h * 1.28, x + r * 1.02, -h * 1.05, x + r, -h * 0.55); xp.roof.closePath();
    fill.moveTo(x - 9, -h * 1.3); fill.lineTo(x - 9, -h * 1.46); fill.lineTo(x, -h * 1.56); fill.lineTo(x + 9, -h * 1.46); fill.lineTo(x + 9, -h * 1.3); fill.closePath();
    for (const s of [-0.6, -0.2, 0.2, 0.6]) { edge.moveTo(x + r * s, -h * 0.55); edge.quadraticCurveTo(x + r * s * 0.9, -h * 1.05, x + r * s * 0.12, -h * 1.3); }
    glowP.moveTo(x + 4, -h * 1.6); glowP.arc(x, -h * 1.6, 4, 0, TAU);
    for (let q = 0; q < 5; q++) { const wx = x - r * 2.4 + q * r * 0.3; glowP.moveTo(wx + 2.5, -h * 0.26); glowP.arc(wx, -h * 0.26, 2.5, 0, TAU); }
    return true;
  }
  return false;
}

/* ------------------------------------------------------------------ small drawings */
const P2 = () => new Path2D();
const line = (p, ...q) => { p.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) p.lineTo(q[i], q[i + 1]); };
const arch = (p, x, yb, w, h) => { const r = w / 2; p.moveTo(x - r, yb); p.lineTo(x - r, yb - h + r); p.arc(x, yb - h + r, r, PI, TAU); p.lineTo(x + r, yb); p.closePath(); };
const seen = (v, x0, x1) => x1 > v.x0 && x0 < v.x1;
const BRASS = '#ffc44a', BRASSC = '#fff6d0', TERRA = '#ff8a4a', PAPER = '#f6e2b4', INK = '#d8a060', WOOD = '#d89a5a', GILT = '#ffe08a';
const soft = (ctx, p, col, w, a) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.globalAlpha = a; ctx.stroke(p); ctx.globalAlpha = 1; };
// a mantis, standing upright, as a few strokes: feet at (x, y), s its size, f the way it
// faces, look the way its head is turned (-1..1 of f)
function mantisFig(p, x, y, s, f, look = 1) {
  const X = (a) => x + a * s * f, Y = (b) => y + b * s;
  line(p, X(-26), Y(-10), X(-6), Y(-22), X(4), Y(-52));                 // abdomen, thorax
  line(p, X(-12), Y(0), X(-8), Y(-19)); line(p, X(8), Y(0), X(-2), Y(-24)); line(p, X(-22), Y(0), X(-14), Y(-16));   // legs
  line(p, X(3), Y(-44), X(18), Y(-36), X(10), Y(-52));                  // the folded arm
  const hx = X(5), hy = Y(-60), d = f * look * s;
  line(p, hx - 7 * d, hy - 4 * s, hx + 9 * d, hy - 6 * s, hx + 2 * d, hy + 6 * s, hx - 7 * d, hy - 4 * s);   // the head, three-cornered
  line(p, hx + 2 * d, hy - 6 * s, hx + 12 * d, hy - 20 * s); line(p, hx - 2 * d, hy - 5 * s, hx + 3 * d, hy - 21 * s);   // antennae
}
function flowerFig(ctx, x, y, r, open, col, t) {
  const p = P2();
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + t * 0.3, rr = r * (0.25 + 0.75 * open); p.moveTo(x, y); p.quadraticCurveTo(x + cos(a - 0.5) * rr, y + sin(a - 0.5) * rr, x + cos(a) * rr * 1.25, y + sin(a) * rr * 1.25); p.quadraticCurveTo(x + cos(a + 0.5) * rr, y + sin(a + 0.5) * rr, x, y); }
  ctx.fillStyle = col; ctx.globalAlpha = 0.18 + 0.2 * open; ctx.fill(p); ctx.globalAlpha = 1;
  glow(ctx, p, col, '#ffffff', 1.1, 0.5 + 0.5 * open);
}
// a dove: a body, a head, two wings beating
function doveFig(ctx, x, y, f, t, a = 1) {
  const fl = sin(t * 16), p = poly([[-11, 2], [-4, -5], [6, -5], [12, -1], [7, 4], [-5, 5]]), w = P2();
  ctx.save(); ctx.translate(x, y); ctx.scale(f, 1);
  line(w, 0, -3, -6, -14 - fl * 9, -16, -8 - fl * 13, -4, -2); line(w, 2, -3, 6, -12 - fl * 8, -6, -5 - fl * 10);
  line(w, -11, 2, -21, -1, -19, 5, -11, 3);
  ctx.fillStyle = `rgba(255,248,234,${0.5 * a})`; ctx.fill(p);
  glow(ctx, p, '#fff4dc', '#ffffff', 0.9, a); glow(ctx, w, '#ffe9c0', '#ffffff', 0.8, 0.85 * a);
  ctx.fillStyle = '#ff9a4a'; ctx.fillRect(11, -2, 5, 2);
  ctx.restore();
}

/* ------------------------------------------------------------------ the world */
function build() {
  const plants = [], bugs = [];
  const add = p => (plants.push(p), p);
  const ledge = (x0, x1, y, d = 34) => Object.assign([[x0, y + 4], [x0 + 8, y], [x1 - 8, y], [x1, y + 4]], { under: d, block: true, paved: true, low: true });
  const wall = (x, y0, y1) => Object.assign([[x, y0], [x, y1]], { slick: true });
  const paved = p => Object.assign(p, { paved: true });

  // ---- stone: the workshop, from the courtyard up to the loggia, in one line: the scale
  // room's three floors and its loft, the clock's floor and four steps, the hoist's wall,
  // the clock's top, the steps up to the roof
  // (each floor ends in its lift's pit; the next starts at the top of the wall over it)
  const pit = (pts, L) => pts.push([L.pit0, L.floor], [L.pit0, L.floor + PIT], [L.wall, L.floor + PIT]);
  // (its first runs on from the street: the way in, workshop-road.js)
  const floors = [[...STREETS.map(q => q.slice()), [-380, 0]]], hills = Object.assign(HILLS.map(q => q.slice()), { body: HILLS.body }), way = buildCity(ledge);
  for (let i = 1; i < TIERS.length; i++) { pit(floors[i - 1], LIFTS[i - 1]); floors.push([[TIERS[i][0], TIERS[i][1]]]); }
  const house = floors[3];
  house.push([LOFT1, TIERS[3][1]], [LOFT1, -700]);
  for (let i = 0; i < CSTEPS; i++) house.push([CS0 + TREAD * i, -700 - round(CRISE * i)], [CS0 + TREAD * i, -700 - round(CRISE * (i + 1))]);
  pit(house, LIFTS[3]);
  const top = [[HOISTW, -1700]];
  for (let i = 0; i < 4; i++) top.push([6520 + 160 * i, -1700 - 100 * i], [6520 + 160 * i, -1800 - 100 * i]);
  top.push([EDGE, ROOF]);
  // (the city is cut by the river, the Arno, which runs under the whole flight: its banks go
  // down into the water)
  const cut = CITY.findIndex(p => p[0] > RIVER[0]);
  const west = [...CITY.slice(0, cut).map(p => p.slice()), [RIVER[0] + 14, STREET + 76]], east = [[RIVER[1] - 14, STREET + 76], ...CITY.slice(cut).map(p => p.slice())];
  const pier = (x0, x1) => Object.assign([[x0 - 8, STREET + 76], [x0, STREET - 6], [x1, STREET - 6], [x1 + 8, STREET + 76]], { paved: true });
  // the walls you cannot climb: the scale room's panelling, the hoist's, the loggia's face,
  // the cathedral's flank over the river, the end of the world
  const ground = add(makeGround([
    ...floors.map(paved), paved(top), ...LIFTS.map(L => wall(L.wall, L.floor + PIT, L.top + (L.lip || 100))),   // (the top of each is a lip you can get a foot on, from a pan nearly up)
    wall(EDGE, ROOF + 30, -1506), paved(west), ...PIERS.map(p => pier(...p)), paved(east), wall(RIVER[1], STREET + 40, NAVE + 6), wall(13200, -2256, -3400),
    ledge(...DESK, 26), ledge(...OBSCURA, 26), ledge(...BRACKET, 22),
    // (the corridor over the river is drawn, not stood on: with the river under it, it was an
    // island somebody thrown high off the machine came down on, and walked off into the water)
    hills, ...way.polys,
  ]));
  { const of = p => ground.chains.find(c => c.poly === p); way.ground = { A: of(hills), bridge: of(way.polys[0]), B: ground.chains[0] }; }
  const solids = [hills, ...floors, top, west, east];
  const water = [{ x0: RIVER[0] - 4, x1: RIVER[1] + 4, y: RIVER[2] }, { x0: -5110, x1: -3990, y: 40 }];

  // ---- what moves: pans, pegs, the pallet, the machine. Each is a deck that goes where
  // its script says (traps.js makeMover), read from the state below, which update() keeps
  const deck = (half, at, n) => add(makeMover(half, at, { r: 5, n }));
  const scale = { ...SCALE, tau: SACK, v: 0, wL: 0, wR: SACK };
  scale.left = deck(PAN + 2, () => ({ x: scale.px - scale.arm, y: scale.L - scale.tau * scale.D, a: 0 }), 3);
  scale.right = deck(PAN + 2, () => ({ x: scale.px + scale.arm, y: scale.L + scale.tau * scale.D, a: 0 }), 3);
  const lifts = LIFTS.map(o => {
    const s = { ...o, tau: -o.sack, v: 0, st: 'idle', bt: 0, away: 0 };
    s.left = deck(PAN, () => ({ x: s.ride, y: s.L - s.tau * s.D, a: 0 }), 3);
    s.right = deck(PAN, () => ({ x: s.ball, y: min(s.L + s.tau * s.D, s.floor - 4), a: 0 }), 3);   // (down, it rests on the floor)
    // the wall end of the pan is a wall: you stop with your nose short of it (walked to the
    // pan's end, your head went into the stone of the floor above)
    s.left.chains[0].wallAt = [false, true];
    return s;
  });
  for (const g of GEARS) for (let k = 0; k < g.N; k++) deck(PEG, t => { const a = g.th0 + g.w * t + k * TAU / g.N; return { x: g.cx + cos(a) * g.R, y: g.cy + sin(a) * g.R, a: 0 }; }, 3);
  deck(PALLET.half, t => ({ x: lerp(PALLET.x0, PALLET.x1, palletS(t)), y: PALLET.y, a: 0 }), 3);
  const M = { state: 'wait', x: FLY.x0, y: FLY.y0, vx: 0, vy: 0, sinkV: 0, pulse: null, beats: 0, dir: 1, ph: 0, cycle: 0, kicked: -1, laps: 0, t: 0, aboardT: 0, offT: 9, was: false, lift: 0, tilt: 0, said: false, fold: 1 };
  M.pl = deck(130, () => ({ x: M.x, y: M.y, a: 0 }), 7);

  // ---- what grows: a courtyard's pots, the square's cypresses, and the flower in the ball
  add(makeBroadleaf(250, 2, { stalk: 80, len: 170, dir: 1, seed: 1 }));
  add(makeStem(470, 0, { height: 330, seed: 2, branches: [{ at: 0.45, ang: -1.0, len: 110 }, { at: 0.7, ang: 1.0, len: 120 }] }));
  add(makeStem(1330, 0, { height: 230, seed: 4, branches: [{ at: 0.6, ang: -1.0, len: 60 }] }));   // (its leaves to the left: to the right they were over the lift's hint)
  const door = add(makeStem(12680, TOP, { height: 236, seed: 41, flower: 48, goal: true, stiff: 3, leaves: false, branches: [{ at: 0.45, ang: -1.0, len: 70 }] }));

  // ---- prey. Doves are the workshop's own: a moth's body to the game (a kill pops you
  // up), a dove to the eye (drawMid), and flown here
  const calm = (type, x, y) => bugs.push(makeBug(type, x, y, { calm: true }));
  const doves = [];
  const dove = (x, y, o = {}) => { const b = makeBug('moth', x, y, { calm: true, ...o }); b.type = 'dove'; b.ph = hash(x + y) * 6; bugs.push(b); doves.push(b); return b; };
  calm('fly', 620, -160); calm('fly', 1000, -420); calm('fly', 1290, -200);
  calm('moth', DESK[0] + 60, -680);                                    // over the desk
  // on each floor of the scale room, something to take while the pan comes down for you
  for (const [x, y] of [[1700, -150], [2420, -560], [2960, -800], [3560, -1040], [3760, -1060]]) calm('fly', x, y);
  for (const [x, y] of [[2330, -560], [2520, -690], [2710, -820], [2900, -940], [3090, -1030], [3280, -1070]]) dove(x, y);   // the rafters
  // the clock's lamps: over the great wheel and up to the dark room; and by the escapement.
  // (Not a line from one to the other: the third wheel is the way between)
  for (const [x, y] of [[4300, -1460], [4450, -1570], [4560, -1760], [5330, -1900], [5560, -1890]]) calm('moth', x, y);
  // the low way's: over the clock's steps and by the hoist; and over the clock's top floor
  for (const [x, y] of [[4800, -1000], [5300, -1330], [5640, -1360], [6060, -1880], [6300, -1860]]) calm('fly', x, y);
  // and in the hoist's shaft, something to take while it winds you up (it is slow: the gear train is the quick way)
  for (const [x, y] of [[5700, -1330], [5690, -1520]]) calm('fly', x, y);
  /* Over the climb to the dome, a line of doves only the flown machine comes up to: each
     a strike's reach over the line it needs, a good beat's height (a kill throws you up off
     the deck, and it is still under you). None between the roofs and the cathedral: from the roofs, a
     line of them was a way over the river without it */
  for (const x of [10100, 10500, 10900, 11300, 11700]) dove(x, need(x) - 300);
  // and three that fly with the machine
  // (until it flies they sit up on the clock tower's roof, out of anyone's reach)
  const ROOST = [6150, -2330];
  [0, 1, 2].forEach(k => dove(ROOST[0] + k * 46, ROOST[1], { k }));

  way.hang({ add, calm, dove });
  const checkpoints = [...way.checkpoints.map(c => [c.x, c.y]), [80, 0], [1560, 0], [2400, -380], [2920, -630], [3600, -880], [6480, -1700], [7080, ROOF], [TOWER[0] + 100, TOWER[2]], [12480, TOP]].map(([x, y]) => ({ x, y }));
  // (none over the flight: one on the nave, flown past, was where a fall in the river came back to)
  // (each about 215 over where you stand to read it: the view is 270 high above the ground)
  const hints = [
    ...way.hints,
    { x: 200, y: -215, title: 'THE WORKSHOP', line: 'Florence, an afternoon · everything in it is weighed' },
    { x: 960, y: -250, title: 'THE SCALE', line: 'you are a weight · the pan that goes down · sends the other up' },
    { x: 1690, y: -215, title: 'THE LIFT', line: 'stand in the pan by the wall · a ball rolls into the other · up you go' },
    { x: 3990, y: -915, title: 'THE CLOCK', line: 'ride the pegs up and over · a peg is a step that goes away' },
    { x: 5465, y: -1950, title: 'THE ESCAPEMENT', line: 'it ticks from side to side · on at one tick, off at the next' },
    { x: 7040, y: ROOF - 218, title: 'THE FLYING MACHINE', line: 'step aboard · it sinks · {jump} as its wings come down: that lifts it' },
    { x: TOWER[0] + 100, y: TOWER[2] - 215, title: 'IT CIRCLES', line: 'too low for the dome, or fallen in the river · it comes back here for you' },
    { x: 12320, y: TOP - 215, title: 'THE GILDED BALL', line: 'a flower is a door · {up} the stem' },
  ];
  const secrets = [
    { id: 'petal', x: DESK[0] + 66, y: DESK[2] - 32, r: 95, title: 'THE MODEL', line: 'a mantis in wood, the one he drew from · it turned its head' },
    { id: 'obscura', x: 4440, y: -1672, r: 120, title: 'THE CAMERA OBSCURA', line: 'the city upside down on the wall · and something in its sky' },
    way.secret,
  ];
  // the other mantis, small and far, on a garden wall seen through the arcade's third arch;
  // the model on the desk
  const other = { x: 700, y: -118, t: -1 }, model = { turn: 0 };
  // what stands in the city's stone, for the eye: windows, fixed
  const windows = [];
  for (const [x0, x1, y] of [[EDGE + 30, TOWER[0] - 20, -1500], [TOWER[1] + 30, 8380, -1540], [6470, EDGE - 20, -1700]]) {
    for (let x = x0 + 30; x < x1 - 20; x += 86) for (let r = 0; r < 4; r++) { const yy = (x < EDGE ? clockRoofY(x) : y) + 80 + r * 130; windows.push([x, yy, hash(x * 3.1 + r * 7.7) < 0.4]); }
  }
  function clockRoofY(x) { return x < 6520 ? -1700 : x >= 7000 ? ROOF : -1800 - 100 * floor((x - 6520) / 160); }

  const world = {
    plants, bugs, water, checkpoints, hints, ground, goal: door.flowers[0], secrets,
    theme: 'workshop', name: 'THE WORKSHOP', goalName: 'THE GILDED BALL', subtitle: 'he drew it from life',
    spawn: { x: CITY0 + 170, y: HILLS[1][1] - 34 }, killY: 600, bounds: { x0: CITY0, x1: 13200 },
    waterAt(x) { for (const q of water) if (x >= q.x0 && x <= q.x1) return q.y; return null; },
    // a fall in the river puts you back on the tower (or the loggia), where the machine comes
    // for you: never on the roofs past the tower, nor a pier
    noFoot: x => x > TOWER[1] + 40 && x < RIVER[1],
    // for the tests, and for whoever reads the state
    way, scale, lifts, machine: M, gears: GEARS, pallet: PALLET, other, doves, FLY, need, desk: DESK,
    palletX: t => lerp(PALLET.x0, PALLET.x1, palletS(t)),
    pegAt: (gi, k, t) => { const g = GEARS[gi], a = g.th0 + g.w * t + k * TAU / g.N; return { x: g.cx + cos(a) * g.R, y: g.cy + sin(a) * g.R }; },
    solidAt(x, y) { for (const p of solids) { const t = topOf(p, x); if (t !== null) return t; } return null; },

    update(dt, t, m, fx, inp) {
      const alive = m.state !== 'dead';
      if (m.pos.x < 0) way.update(dt, t, m, fx);
      const on = pl => alive && m.state === 'ground' && !!m.surf && m.surf.ch.plant === pl;
      // ---- the scales. tau: how far it has tipped, right pan down (-1..1). It goes to
      // where the weights say, as a heavy thing does: late, and a little past
      const tip = (s, target, k, c) => { s.v += (k * (target - s.tau) - c * s.v) * dt; s.tau = clamp(s.tau + s.v * dt, -1.06, 1.06); };
      tip(scale, clamp(scale.wR + (on(scale.right) ? 1 : 0) - scale.wL - (on(scale.left) ? 1 : 0), -1, 1), 16, 5.6);
      for (const s of lifts) {
        // (a hop in the pan is still a weight in it: you come down again)
        s.off = on(s.left) ? 0 : (s.off ?? 9) + dt;
        const riding = alive && s.off < 0.45, hop = alive && s.off > 0 && s.off < 2.5 && m.state === 'air' && abs(m.pos.x - s.ride) < PAN + 24 && m.pos.y < s.left.nodes[1].y;
        // the near pan, sunk to its stop, trips the hopper
        if (s.st === 'idle' && riding && s.tau < -min(0.95, s.sack + 0.1)) { s.st = 'roll'; s.bt = 0; if (fx) { fx.sfx('grab'); fx.shake(2); } }
        else if (s.st === 'roll') { s.bt += dt; if (s.bt >= ROLL) { s.st = 'in'; s.away = 0; if (fx) { fx.sfx('impact'); fx.shake(5); fx.burst(s.ball, s.L - s.D - 10, 8, [BRASS, '#fff6d0'], 160); } } }
        else if (s.st === 'in') { s.away = riding ? 0 : s.away + dt; if (s.away > 1.6) { s.st = 'out'; s.bt = 0; if (fx) fx.sfx('release', 200); } }
        else if (s.st === 'out') { s.bt += dt; if (s.bt >= 0.6) s.st = 'idle'; }
        // down in the pit under it (fallen in while it was up): when it is back, you climb out onto it
        if (alive && s.st === 'idle' && m.state === 'ground' && m.surf.ch.kind === 'ground' && abs(m.pos.x - s.ride) < PAN + 4 && m.pos.y > s.floor + 12 && abs(s.tau + s.sack) < 0.05) {
          m.leaveSurface(); m.pos.x = clamp(m.pos.x, s.ride - PAN + 16, s.ride + PAN - 16); m.pos.y = s.left.nodes[1].y - 30; m.vel.x = 0; m.vel.y = 0;
        }
        const wR = on(s.right) ? 1 : 0, heavy = s.st === 'in' ? BALL : 0;
        // (and while you are in the air over it, it waits for you: going up, it went up through you)
        // the lift is a cage: hopping in it, you are not carried into its wall (the smooth part
        // of it would glance you off, down past the pan); near the top, the lip is yours
        if (alive && m.state === 'air' && s.off < 2.5 && abs(m.pos.x - s.ride) < PAN + 20 && m.pos.y > s.top + (s.lip || 100) - 10) m.vel.x = min(m.vel.x, max(0, (s.wall - 40 - m.pos.x) * 6));
        const y0 = s.L - s.tau * s.D;
        if (!hop || s.st !== 'in' || s.vmax) {   // (the hoist is slow enough to carry a hopper up as it goes)
          tip(s, clamp(heavy + wR - s.sack - (riding ? 1 : 0), -1, 1), s.st === 'in' ? 26 : 30, s.st === 'in' ? 9 : 10);
          // (the hoist is heavy: it winds up at a walking pace, whatever is in its pan. The slow way)
          if (s.vmax && s.st === 'in') { const cap = s.vmax / s.D; if (s.v > cap) { s.tau -= (s.v - cap) * dt; s.v = cap; } }
        }
        // (nor does it go up through whoever hopped in it: it lifts them)
        const y1 = s.L - s.tau * s.D;
        if (alive && m.state === 'air' && s.off < 2.5 && abs(m.pos.x - s.ride) < PAN + 6 && m.pos.y > y1 - 10 && m.pos.y < y1 + 50 && (m.vel.y > -60 || y1 < y0)) { m.pos.y = y1 - 13; m.vel.y = (y1 - y0) / dt + 40; }
      }

      // ---- the flying machine
      const aboard = on(M.pl), F = FLY;
      // (a hop on its deck is still aboard: whoever lands on it and hops about on it is taken)
      const over = alive && m.state === 'air' && M.offT < 0.6 && abs(m.pos.x - M.x) < 150 && m.pos.y < M.y;
      M.aboardT = aboard || (over && M.aboardT > 0) ? M.aboardT + dt : 0; M.offT = aboard ? 0 : M.offT + dt;
      // off its deck by a jump, this tick
      const jumped = !aboard && M.was && alive && m.state === 'air' && m.vel.y < M.vy - 200; M.was = aboard;
      const flap = M.state === 'wait' ? 0 : M.state === 'perch' || M.state === 'docked' ? 0.35 : M.state === 'back' || M.state === 'home' ? 1.5 : 1;
      const ph0 = M.ph; M.ph += dt / F.P * flap; if (M.ph >= 1) { M.ph -= 1; M.cycle++; }
      if (fx && flap >= 1 && ph0 < 0.5 && M.ph >= 0.5 && abs(m.pos.x - M.x) < 900) fx.sfx('whiff');   // the wings come over the top
      M.lift = max(0, M.lift - dt * 2.2);
      const mercy = min(1, M.laps * 0.5);   // the floor it will not sink under comes up to the line it needs: half way the second time, all the way the third
      if (M.state === 'wait') {
        // step on, and it goes; leave without it, and it goes on its own to the tower
        if (M.aboardT > 0.25 || (alive && m.pos.x > 7560)) { M.state = 'roll'; M.t = 0; if (fx && aboard) { fx.sfx('boom', 0.3); fx.shake(4); } }
      } else if (M.state === 'roll') {
        M.vx = min(F.V, M.vx + 360 * dt); M.x += M.vx * dt; M.y = F.y0 + (M.x - F.x0) * 0.12;
        if (M.x >= F.launch) { M.state = 'fly'; M.vx = max(M.vx, 240); M.sinkV = 50; M.dir = 1; }
      } else if (M.state === 'fly') {
        // whoever jumps off ahead of it, it goes after: it comes on under them (forgiving: the
        // beat is what keeps it up, not keeping your feet on it)
        const ahead = alive && m.state === 'air' && M.offT < 1.2 && m.pos.x > M.x + 20 && m.pos.x < M.x + 460 && m.pos.y < M.y + 30;
        M.vx += clamp(F.V + (ahead ? clamp((m.pos.x - M.x) * 2.5, 0, 280) : 0) - M.vx, -500 * dt, (ahead ? 1000 : 400) * dt); M.x += M.vx * dt;
/* THE BEAT. A jump off the deck while the wings are coming down (the second half
           of their beat) is a stroke with your legs behind it: the machine is thrown up
           under you, the more the nearer the middle of the stroke, and comes up to meet you.
           One to a beat. Between strokes it sinks. */
        M.sinkV = min(F.sinkMax, M.sinkV + F.sink * dt); M.vy = M.sinkV;
        if (M.pulse) { const p = M.pulse; p.t += dt; if (p.t >= p.T) M.pulse = null; else { M.vy = -(p.d / p.T) * (1 - cos(TAU * p.t / p.T)); M.sinkV = 0; } }
        if (jumped && M.kicked !== M.cycle && M.ph >= 0.44) {
          const q = 1 - min(1, abs(M.ph - 0.75) / 0.3);
          M.pulse = { t: 0, T: F.pulse, d: (165 + 80 * q) * (1 + 0.4 * min(2, M.laps)) };   // (and each time round, a little more)
          M.kicked = M.cycle; M.lift = 1; M.beats++;
          if (fx) { fx.sfx('rebound', 500 + 400 * q); fx.ring(M.x, M.y + 10, GILT, 90 + 60 * q); fx.burst(M.x, M.y + 14, 6, [GILT, '#ffffff'], 140); }
        }
        M.y += M.vy * dt;
        const lo = M.x < 9500 ? along(FLOOR, M.x) : lerp(-1260, need(M.x), mercy), hi = along(CEIL, M.x);
        if (M.y > lo) { M.y = lo; M.vy = min(M.vy, 0); }
        if (M.y < hi) { M.y = hi; M.vy = max(M.vy, 0); }
        // in at the lantern: high enough by the dome's shoulder, it comes in to the gallery
        if (M.x >= 11900 && M.y <= need(M.x) + 60) { M.state = 'dock'; if (fx && aboard) fx.sfx('checkpoint'); }
        // stone ahead and not the height for it, or nobody aboard (fallen in the river): it
        // wheels away, back to the tower
        else if ((M.x > 9600 && M.y > cityY(M.x + 100) - 40) || (M.offT > 1.4 && !(alive && m.state === 'air' && abs(m.pos.x - M.x) < 320))) {
          M.state = 'back'; if (M.offT < 3) M.laps++; M.vy = 0; M.pulse = null;   // (a lap is one somebody flew: empty, it learns nothing)
          if (fx && abs(m.pos.x - M.x) < 1200) { fx.sfx('release', 200); fx.text(M.x, M.y - 150, 'IT COMES ROUND AGAIN', GILT, 18); }
        }
      } else if (M.state === 'back') {
        // away over everything, and down to the tower by the loggia
        const [px, py] = F.perch, d = M.x - px;
        // (it turns, it does not snap round: whoever is in the air over it comes down on it still)
        M.vx += clamp(-clamp(d * 1.5, 70, F.back) - M.vx, -900 * dt, 900 * dt); M.x += M.vx * dt;
        if (M.vx < 0) M.dir = -1;
        const want = d > 700 ? min(-1950, cityY(M.x - 60) - 260) : lerp(py, -1950, ss((d - 60) / 640));
        M.y += clamp(want - M.y, -330 * dt, 300 * dt);
        if (d < 2 && M.vx <= 0) { M.state = 'perch'; M.x = px; M.y = py; M.vx = 0; M.dir = 1; M.kicked = -1; }
      } else if (M.state === 'perch') {
        M.y += (F.perch[1] - M.y) * min(1, dt * 4);
        if (M.aboardT > 0.3) { M.state = 'fly'; M.vx = 0; M.sinkV = -60; M.pulse = null; if (fx) fx.sfx('boom', 0.25); }
        // whoever is back up on the loggia without it (a retry): it comes to its ramp for them
        M.homeT = alive && m.state === 'ground' && m.pos.x > 6990 && m.pos.x < EDGE && m.pos.y < ROOF ? (M.homeT || 0) + dt : 0;
        if (M.homeT > 0.8) { M.state = 'home'; M.t = 0; M.dir = -1; }
      } else if (M.state === 'home') {
        M.t = min(1, M.t + dt / 2.4); const u = ss(M.t);
        M.x = lerp(F.perch[0], F.x0, u); M.y = lerp(F.perch[1], F.y0, u) - sin(u * PI) * 120;
        if (M.t >= 1) { M.state = 'wait'; M.dir = 1; M.vx = 0; M.x = F.x0; M.y = F.y0; M.aboardT = 0; }
      } else if (M.state === 'dock') {
        const [dx, dy] = F.dock;
        M.vx = clamp((dx - M.x) * 2.2, 40, F.V); M.x = min(dx, M.x + M.vx * dt);
        M.y += clamp((dy - M.y) * 3 * dt, -260 * dt, 200 * dt);
        if (dx - M.x < 1 && abs(dy - M.y) < 2) { M.state = 'docked'; M.x = dx; M.y = dy; M.vx = 0; if (fx && aboard) { fx.sfx('impact'); fx.ring(M.x + 130, M.y, GILT, 160); } }
      }
      // the air over its deck goes with it: a hop on it comes down on it, holding right or not
      // (holding right, every hop took you off its front and into the river)
      if (alive && m.state === 'air' && M.offT < 2.5 && (M.state === 'fly' || M.state === 'roll' || M.state === 'back') && abs(m.pos.x - M.x) < 150 && m.pos.y < M.y + 10)
        m.vel.x = clamp(m.vel.x, M.vx - 140, M.vx + max(0, (M.x + 90 - m.pos.x) * 4));
      M.tilt += (clamp((M.state === 'fly' || M.state === 'dock' ? M.vy : 0) / 700, -0.3, 0.3) - M.tilt) * min(1, dt * 5);
      M.flying = M.state === 'roll' || M.state === 'fly' || M.state === 'back' || M.state === 'dock';
      // standing, its wings are folded up and back over it (open, on its ramp, the near one
      // reached back behind the loggia and out the far side of it)
      M.fold += ((M.flying && M.state !== 'roll' ? 0 : 1) - M.fold) * min(1, dt * 3);

      // ---- doves. Each flies about its home; three keep the machine company while it flies
      for (const b of doves) {
        if (b.k !== undefined) {
          const out = M.state === 'fly' || M.state === 'dock' || M.state === 'roll';
          b.hx = out ? M.x + 150 + b.k * 105 : ROOST[0] + b.k * 46; b.hy = out ? M.y - 290 - (b.k % 2) * 40 : ROOST[1];   // (out of a hop's reach: a strike's)
        }
        if (!b.alive) continue;
        const tx = b.hx + sin(b.t * 1.1 + b.ph) * 26, ty = b.hy + sin(b.t * 2.3 + b.ph) * 14, k = b.k !== undefined ? 6 : 3;
        const nx = b.x + (tx - b.x) * min(1, dt * k); b.face = nx > b.x + 0.05 ? 1 : nx < b.x - 0.05 ? -1 : (b.face || 1);
        b.x = nx; b.y += (ty - b.y) * min(1, dt * k);
      }

      // ---- the other mantis: seen once, as you come into the courtyard, leaving
      if (other.t < 0 && alive && fx && m.pos.x > 400) other.t = 0;
      if (other.t >= 0 && other.t < 20) other.t += dt;
      // the model turns its head as the petal is taken
      model.turn = min(1, model.turn + (secrets[0].found ? dt * 1.4 : 0));
    },
    music(m) {
      if (M.flying && (M.offT < 3 || (m.pos.x > EDGE && m.pos.y < cityY(m.pos.x) - 200))) return 'ornithopter';
      if (m.pos.x > ROOM1 + 60 && m.pos.x < CLOCK1) return 'gears';
      return null;
    },
    frame(m) {
      if (m.pos.x < -460) return { zoom: m.pos.x < -5700 ? 0.74 : m.pos.x < -2100 ? 0.7 : 0.78 };
      if (M.flying && M.offT < 1.5) return { zoom: 0.7 };
      if (m.pos.x > ROOM1 + 100 && m.pos.x < CLOCK1 - 200) return { zoom: 0.84 };
      return null;
    },

    /* ------------------------------------------------------------ what it draws */
    drawBack(R, G, v) {
      drawCityBack(R, v, way);
      const ctx = R.ctx, t = R.t;
      // -- the courtyard: an arcade, a storey over it, the eave
      if (seen(v, -450, ROOM0)) {
        const w = P2(); w.rect(-420, -860, ROOM0 + 420, 860);
        for (let x = -290; x < ROOM0 - 100; x += 260) arch(w, x, 0, 190, 330);
        for (let x = -290; x < ROOM0 - 100; x += 260) arch(w, x, -500, 84, 190);
        ctx.fillStyle = '#2c1912'; ctx.globalAlpha = 0.93; ctx.fill(w, 'evenodd'); ctx.globalAlpha = 1;
        const e = P2(), tl = P2();
        for (let x = -290; x < ROOM0 - 100; x += 260) { arch(e, x, 0, 190, 330); arch(e, x, -500, 84, 190); line(e, x - 130, -235, x - 130, 0); }
        line(e, -420, -402, ROOM0, -402); line(e, -420, -430, ROOM0, -430);
        soft(ctx, e, '#ffb47a', 1.6, 0.32);
        for (let x = -420; x < ROOM0; x += 34) line(tl, x, -860, x + 17, -874, x + 34, -860);
        line(tl, -420, -860, ROOM0, -860); soft(ctx, tl, TERRA, 1.5, 0.5);
        // the other mantis, by its flower, far off on a garden wall beyond the arch
        const o = other, u = o.t < 0 ? 0 : o.t, gone = ss((u - 2.2) / 1.1), shut = ss((u - 3.3) / 1.2);
        const gw = P2(); line(gw, 655, o.y, 845, o.y); line(gw, 655, o.y + 8, 845, o.y + 8); for (let x = 670; x < 845; x += 24) line(gw, x, o.y + 8, x, o.y + 40); line(gw, 655, o.y + 40, 845, o.y + 40);
        soft(ctx, gw, '#ffc890', 1.2, 0.3);
        const fx0 = o.x + 44, fy0 = o.y - 62;
        const st = P2(); line(st, fx0, o.y, fx0 - 3, o.y - 30, fx0, fy0); soft(ctx, st, '#9adf6a', 1.4, 0.6 * (1 - 0.5 * shut));
        flowerFig(ctx, fx0, fy0, 22, 1 - shut, '#ff7ae0', t);
        if (gone < 1) {
          const step = ss((u - 1.9) / 1.2);
          // it looks at the flower; then round at you; then steps in
          drawOther(ctx, o.x - 22 + step * 56, o.y - step * 34, 0.8 * (1 - 0.6 * gone), 1 - 2 * ss((u - 0.2) / 0.5) + 2 * ss((u - 1.5) / 0.5), gone);
        }
      }
      // -- the scale room: its wall, tall windows, the rafters, the notebook, the lifts
      if (seen(v, ROOM0, ROOM1)) {
        const w = P2(); w.rect(ROOM0, -1360, ROOM1 - ROOM0, 1360 + PIT + 30);   // (down past the first lift's pit: short of it, the pit was a hole to the sky)
        const wins = [1790, 2290, 2790, 3290];
        for (const x of wins) arch(w, x + 250, -940 - (x - 1790) * 0.08, 150, 300);
        arch(w, ROOM0 + 4, 0, 150, 250);
        ctx.fillStyle = '#5a3424'; ctx.fill(w, 'evenodd');   // (warm plaster: it was a dim brown room)
        const e = P2();
        for (const x of wins) { const yb = -940 - (x - 1790) * 0.08; arch(e, x + 250, yb, 150, 300); line(e, x + 250, yb, x + 250, yb - 300); line(e, x + 175, yb - 150, x + 325, yb - 150); }
        soft(ctx, e, '#ffc890', 1.5, 0.4);
        // the sun through them, on the dust
        ctx.globalCompositeOperation = 'lighter';
        for (const x of wins) { const yb = -940 - (x - 1790) * 0.08, s = poly([[x + 175, yb - 290], [x + 325, yb - 290], [x - 150, yb + 560], [x - 420, yb + 560]]); ctx.fillStyle = 'rgba(255,214,150,0.09)'; ctx.fill(s); }
        ctx.globalCompositeOperation = 'source-over';
        // the rafters
        const rf = P2(); line(rf, ROOM0, -1180, ROOM1, -1180); line(rf, ROOM0, -1360, ROOM1, -1360);
        for (let x = ROOM0 + 115; x < ROOM1; x += 460) { line(rf, x, -1180, x + 115, -1360, x + 230, -1180); line(rf, x + 115, -1360, x + 115, -1180); }
        soft(ctx, rf, WOOD, 5, 0.22); soft(ctx, rf, '#ffd0a0', 1.2, 0.3);
        // THE NOTEBOOK, pinned page by page up the wall, a page or two to each floor
        const pages = ['gear', 'mantis', 'wing', 'machine', 'flower'], at = [2562, 3082, 3420, 3610, 3790];
        for (let i = 0; i < 5; i++) {
          const px = at[i], py = tierY(px) - 215;
          if (!seen(v, px - 80, px + 80)) continue;
          const big = i === 1 || i === 2, pw = big ? 66 : 50, ph = big ? 84 : 64, rot = (hash(i * 9.1) - 0.5) * 0.12;
          ctx.save(); ctx.translate(px, py); ctx.rotate(rot);
          const pg = P2(); pg.rect(-pw, -ph, pw * 2, ph * 2);
          ctx.fillStyle = 'rgba(246,226,180,0.13)'; ctx.fill(pg); soft(ctx, pg, PAPER, 1.4, 0.55);
          const k = P2();
          if (pages[i] === 'gear') { k.arc(0, 0, 26, 0, TAU); k.moveTo(8, 0); k.arc(0, 0, 8, 0, TAU); for (let q = 0; q < 10; q++) { const a = q / 10 * TAU; line(k, cos(a) * 26, sin(a) * 26, cos(a) * 36, sin(a) * 36); } line(k, -36, 44, 30, 44); line(k, -36, 52, 10, 52); }
          else if (pages[i] === 'mantis') { mantisFig(k, -8, 58, 1.35, 1, 1); line(k, -52, 70, 40, 70); }
          else if (pages[i] === 'wing') {
            // the folded arm, and the wing's rib drawn from it, joint for joint
            line(k, -48, 40, -20, -30, 34, -52); line(k, -20, -30, 20, 22); line(k, -48, 40, -30, 46, 20, 22, 46, 2, 34, -52);
            for (const [x, y] of [[-48, 40], [-20, -30], [34, -52]]) { k.moveTo(x + 4, y); k.arc(x, y, 4, 0, TAU); }
            line(k, -50, 62, 44, 62); line(k, -50, 70, 16, 70);
          }
          else if (pages[i] === 'machine') { line(k, -34, 22, 34, 22); line(k, 0, 22, 0, -8); line(k, 0, -8, -38, -34, -28, -6, 0, -8); line(k, 0, -8, 34, -38, 28, -10, 0, -8); line(k, -34, 22, -44, 12); line(k, -30, 44, 26, 44); }
          else { for (let q = 0; q < 6; q++) { const a = q / 6 * TAU; k.moveTo(0, -8); k.quadraticCurveTo(cos(a - 0.5) * 20, -8 + sin(a - 0.5) * 20, cos(a) * 28, -8 + sin(a) * 28); k.quadraticCurveTo(cos(a + 0.5) * 20, -8 + sin(a + 0.5) * 20, 0, -8); } line(k, 0, 20, 0, 46); line(k, -30, 54, 30, 54); }
          soft(ctx, k, pages[i] === 'mantis' ? '#b8ffb0' : INK, 1.5, 0.8);
          ctx.fillStyle = '#ff6a4a'; ctx.fillRect(-2, -ph - 2, 4, 4);
          ctx.restore();
        }
        // the desk, up in its corner
        if (seen(v, DESK[0] - 20, DESK[1] + 20)) {
          const d = P2(), y = DESK[2], X = DESK[0] - 1505;
          line(d, X + 1512, y - 30, X + 1606, y - 30); line(d, X + 1520, y - 30, X + 1520, y); line(d, X + 1598, y - 30, X + 1598, y);
          line(d, X + 1612, y, X + 1612, y - 44, X + 1632, y - 44); line(d, X + 1622, y - 44, X + 1622, y - 58);       // a candle on a stand
          soft(ctx, d, WOOD, 3, 0.5);
          const fl = ell(X + 1622, y - 66 - sin(t * 9) * 1.5, 3.4, 7, 6); ctx.fillStyle = 'rgba(255,214,120,0.9)'; ctx.fill(fl); glow(ctx, fl, '#ffc060', '#fff6d0', 0.8, 0.9);
        }
      }
      // -- the lifts' frames: the sheaves over each pan, the hopper behind the ball's pan and its
      // rail, the balls waiting
      for (const s of lifts) {
        if (!seen(v, s.ball - 280, s.ride + 120)) continue;
        const sy = s.L - s.D - 210, fr = P2(), hx = s.ball - 200;
        line(fr, s.ball - 230, sy - 34, s.ride + 90, sy - 34); line(fr, s.ride + 90, sy - 34, s.ride + 90, s.roof); line(fr, s.ball - 230, sy - 34, s.ball - 230, s.roof);
        line(fr, hx, sy - 14, s.ball - 34, sy + 26); line(fr, hx, sy - 6, s.ball - 34, sy + 34);     // the rail
        soft(ctx, fr, WOOD, 4, 0.3); soft(ctx, fr, '#ffd0a0', 1.1, 0.35);
        const wh = P2(); for (const x of [s.ride, s.ball]) { wh.moveTo(x + 22, sy); wh.arc(x, sy, 22, 0, TAU); wh.moveTo(x + 5, sy); wh.arc(x, sy, 5, 0, TAU); line(wh, x, sy - 34, x, sy); }
        soft(ctx, wh, BRASS, 2, 0.6);
        const hp = poly([[hx - 50, sy - 70], [hx + 50, sy - 70], [hx + 32, sy - 16], [hx - 10, sy - 16]]);
        ctx.fillStyle = 'rgba(60,36,14,0.7)'; ctx.fill(hp); soft(ctx, hp, WOOD, 1.6, 0.6);
        const bl = P2(); for (let q = 0; q < (s.st === 'idle' || s.st === 'out' ? 3 : 2); q++) { const bx = hx - 20 + q * 22, by = sy - 36 - (q % 2) * 16; bl.moveTo(bx + 10, by); bl.arc(bx, by, 10, 0, TAU); }
        ctx.fillStyle = 'rgba(120,80,20,0.8)'; ctx.fill(bl); soft(ctx, bl, BRASS, 1.5, 0.7);
      }
      // -- the lamps on the walls, inside: a bracket, a flame, its pool of light on the plaster
      for (const [x, y] of SCONCES) {
        if (!seen(v, x - 160, x + 160)) continue;
        const b = P2(); line(b, x - 10, y + 26, x, y + 14, x, y); b.rect(x - 7, y - 4, 14, 6);
        soft(ctx, b, BRASS, 1.6, 0.8);
        ctx.globalCompositeOperation = 'lighter';
        const pool = ctx.createRadialGradient(x, y - 14, 4, x, y - 14, 190); pool.addColorStop(0, 'rgba(255,200,120,0.3)'); pool.addColorStop(0.35, 'rgba(255,170,100,0.09)'); pool.addColorStop(1, 'rgba(255,150,90,0)');
        ctx.fillStyle = pool; ctx.fillRect(x - 190, y - 204, 380, 380);
        ctx.globalCompositeOperation = 'source-over';
        const fl = ell(x, y - 14 - sin(t * 8 + x) * 1.5, 4, 9, 6); ctx.fillStyle = 'rgba(255,220,130,0.95)'; ctx.fill(fl); glow(ctx, fl, '#ffc060', '#fff6d0', 0.8, 0.9);
      }
      // -- the clock tower: its wall, the wheels, the escapement, the weights, the dark room
      if (seen(v, ROOM1, CLOCK1)) {
        const w = P2(); w.rect(ROOM1, -2260, CLOCK1 - ROOM1, 1560);
        w.moveTo(5990, -2060); w.arc(5900, -2060, 90, 0, TAU);
        arch(w, CLOCK1 - 4, -1700, 130, 230);
        ctx.fillStyle = '#4c2c1e'; ctx.fill(w, 'evenodd');
        const e = P2(); e.arc(5900, -2060, 90, 0, TAU); for (let q = 0; q < 8; q++) { const a = q / 8 * TAU; line(e, 5900, -2060, 5900 + cos(a) * 90, -2060 + sin(a) * 90); }
        line(e, ROOM1, -2260, CLOCK1, -2260); soft(ctx, e, '#ffc890', 1.5, 0.4);
        ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,214,150,0.08)'; ctx.fill(poly([[5830, -2110], [5980, -2030], [5560, -1300], [5180, -1300]])); ctx.globalCompositeOperation = 'source-over';
        // the wheels: rim, spokes, hub, and the cogs between the pegs
        for (const g of GEARS) {
          if (!seen(v, g.cx - g.R - 60, g.cx + g.R + 60)) continue;
          const a0 = g.th0 + g.w * t, rim = P2(), sp = P2();
          rim.arc(g.cx, g.cy, g.R + 16, 0, TAU); rim.moveTo(g.cx + g.R - 22, g.cy); rim.arc(g.cx, g.cy, g.R - 22, 0, TAU);
          const disc = P2(); disc.arc(g.cx, g.cy, g.R + 16, 0, TAU); ctx.fillStyle = 'rgba(44,26,8,0.5)'; ctx.fill(disc);
          for (let k = 0; k < g.N; k++) {
            const a = a0 + (k + 0.5) * TAU / g.N, da = 0.42 * PEG / g.R;
            line(sp, ...gearAt(g, a - da, g.R + 16), ...gearAt(g, a - da * 0.6, g.R + 40), ...gearAt(g, a + da * 0.6, g.R + 40), ...gearAt(g, a + da, g.R + 16));
            if (k % 2 === 0 || g.N < 8) line(sp, ...gearAt(g, a, 26), ...gearAt(g, a, g.R - 22));
          }
          sp.moveTo(g.cx + 26, g.cy); sp.arc(g.cx, g.cy, 26, 0, TAU);
          soft(ctx, rim, BRASS, 7, 0.1); soft(ctx, rim, BRASS, 2, 0.42); soft(ctx, sp, BRASS, 2, 0.36);
          // each peg, end on, under its tread
          const pg = P2(); for (let k = 0; k < g.N; k++) { const [x, y] = gearAt(g, a0 + k * TAU / g.N, g.R); pg.moveTo(x + 13, y + 15); pg.arc(x, y + 15, 13, 0, TAU); }
          ctx.fillStyle = 'rgba(90,58,14,0.8)'; ctx.fill(pg); soft(ctx, pg, BRASS, 1.4, 0.55);
        }
        // the escapement: the scape wheel goes on a tooth at each tick; the anchor over it
        if (seen(v, 5200, 5760)) {
          const s = palletS(t), ticks = floor(t / PALLET.P * 2), u = (t / PALLET.P * 2) % 1, a0 = (ticks + ss(u / 0.32)) * TAU / 15;
          const wp = P2(); for (let k = 0; k < 15; k++) { const a = a0 + k * TAU / 15; const [x0, y0] = [ESCAPE.cx + cos(a) * (ESCAPE.R - 34), ESCAPE.cy + sin(a) * (ESCAPE.R - 34)]; if (k === 0) wp.moveTo(x0, y0); else wp.lineTo(x0, y0); wp.lineTo(ESCAPE.cx + cos(a + 0.3) * ESCAPE.R, ESCAPE.cy + sin(a + 0.3) * ESCAPE.R); }
          wp.closePath(); wp.moveTo(ESCAPE.cx + 20, ESCAPE.cy); wp.arc(ESCAPE.cx, ESCAPE.cy, 20, 0, TAU);
          ctx.fillStyle = 'rgba(44,26,8,0.5)'; ctx.fill(wp); soft(ctx, wp, BRASS, 1.8, 0.45);
          const px = lerp(PALLET.x0, PALLET.x1, s), an = P2();
          line(an, PALLET.px, PALLET.py, px - PALLET.half + 8, PALLET.y); line(an, PALLET.px, PALLET.py, px + PALLET.half - 8, PALLET.y);
          line(an, px - PALLET.half + 8, PALLET.y, px - PALLET.half + 8, PALLET.y + 46, px - PALLET.half + 30, PALLET.y + 30); line(an, px + PALLET.half - 8, PALLET.y, px + PALLET.half - 8, PALLET.y + 46, px + PALLET.half - 30, PALLET.y + 30);
          an.moveTo(PALLET.px + 12, PALLET.py); an.arc(PALLET.px, PALLET.py, 12, 0, TAU);
          soft(ctx, an, BRASS, 5, 0.12); soft(ctx, an, BRASS, 1.8, 0.6);
        }
        // the going weights on their chains, creeping down
        if (seen(v, 6080, 6260)) {
          const wt = P2(), dn = (t * 4) % 220;
          for (const [x, o] of [[6120, 0], [6210, 110]]) { const y = -2000 + ((dn + o) % 220); line(wt, x, -2260, x, y); wt.rect(x - 16, y, 32, 74); }
          soft(ctx, wt, BRASS, 1.6, 0.5);
        }
        // the camera obscura: a dark room, a pinhole, the city on its wall the wrong way up
        if (seen(v, OBSCURA[0] - 40, OBSCURA[1] + 40)) {
          const [x0, x1, y] = OBSCURA, bx = P2(); bx.rect(x0 - 14, y - 250, x1 - x0 + 28, 250);
          ctx.fillStyle = 'rgba(26,15,10,0.94)'; ctx.fill(bx); soft(ctx, bx, '#ffc890', 1.4, 0.55);   // (a dark room, framed: pitch black against the lit plaster, it was a hole)
          ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,236,190,0.07)'; ctx.fill(poly([[x1 + 14, y - 132], [x0 + 20, y - 232], [x0 + 20, y - 26]])); ctx.globalCompositeOperation = 'source-over';
          // sky below, roofs hanging from above: the dome, a tower, houses
          const c = P2(), top = y - 226, X = x0 + 30;
          line(c, X, top, X, top + 36, X + 26, top + 50, X + 52, top + 36, X + 52, top + 60, X + 70, top + 60, X + 70, top + 30);
          c.moveTo(X + 70, top + 30); c.lineTo(X + 70, top + 52); c.bezierCurveTo(X + 72, top + 110, X + 100, top + 128, X + 112, top + 132); c.bezierCurveTo(X + 124, top + 128, X + 152, top + 110, X + 154, top + 52); c.lineTo(X + 154, top + 30);
          line(c, X + 108, top + 132, X + 108, top + 148, X + 116, top + 148, X + 116, top + 132);
          line(c, X + 154, top + 30, X + 154, top + 44, X + 176, top + 56, X + 198, top + 44, X + 198, top + 100, X + 212, top + 100, X + 212, top);
          soft(ctx, c, '#ffe6b8', 1.3, 0.55);
          // and in the sky under them, something that is not a bird
          const sx = x0 + 96 + sin(t * 0.4) * 22, sy = y - 52 + sin(t * 0.9) * 4, sc = P2();
          sc.ellipse(sx, sy, 24, 6, 0, 0, TAU); sc.moveTo(sx - 10, sy + 4); sc.quadraticCurveTo(sx, sy + 17, sx + 10, sy + 4);
          ctx.fillStyle = 'rgba(160,255,230,0.2)'; ctx.fill(sc); glow(ctx, sc, '#8affe0', '#f0fffa', 0.9, 0.7 + 0.2 * sin(t * 3));
        }
      }
      // -- the loggia on the roof, and the ramp
      if (seen(v, 6900, 7500)) {
        const lg = P2();
        for (const x of [7010, 7100, 7190]) line(lg, x, ROOF, x, ROOF - 230);
        line(lg, 6985, ROOF - 230, 7215, ROOF - 230); line(lg, 6970, ROOF - 250, 7100, ROOF - 310, 7230, ROOF - 250, 6970, ROOF - 250);
        soft(ctx, lg, '#ffb47a', 5, 0.1); soft(ctx, lg, '#ffc890', 1.6, 0.45);
        const rp = P2(); line(rp, EDGE - 30, ROOF + 36, 7470, ROOF + 68); for (let x = EDGE + 40; x < 7460; x += 70) line(rp, x, ROOF + 36 + (x - EDGE + 30) * 0.118, x - 26, ROOF + 150);
        soft(ctx, rp, WOOD, 2.4, 0.4);
      }
      // -- the corridor's piers, the square's fountain and awnings
      if (seen(v, 8400, 10400)) {
        // the corridor's bridge: four piers in the river, arches between them, its houses on top
        const pr = P2(), [c0, c1, cy] = CORRIDOR, px = [c0 + 30, (PIERS[0][0] + PIERS[0][1]) / 2, (PIERS[1][0] + PIERS[1][1]) / 2, c1 - 30], wy = RIVER[2];
        pr.rect(c0, cy, c1 - c0, 70);
        for (const x of px) pr.rect(x - 24, cy + 70, 48, wy - cy - 70);
        for (let k = 0; k < 3; k++) { const a = px[k] + 24, b = px[k + 1] - 24, r = (b - a) / 2; pr.moveTo(a, cy + 70); pr.lineTo(a, cy + 70 + r); pr.arc(a + r, cy + 70 + r, r, PI, TAU); pr.lineTo(b, cy + 70); pr.closePath(); }
        ctx.fillStyle = '#2a1712'; ctx.fill(pr);   // (solid: at 0.8 the city showed through the bridge) soft(ctx, pr, '#ffb47a', 1.4, 0.3);
        const sh = P2(); for (let x = c0 + 20; x < c1 - 60; x += 96) { const h = 60 + (hash(x) * 30 | 0); sh.rect(x, cy - h, 78, h); line(sh, x - 6, cy - h, x + 39, cy - h - 24, x + 84, cy - h); }
        ctx.fillStyle = '#2a1712'; ctx.fill(sh); soft(ctx, sh, TERRA, 1.3, 0.35);
        // boats on the Arno, each with its lamp, rocking
        for (const [x, d] of [[8720, 1], [9800, -1], [10150, 1]]) {
          const bt = P2(), lp = P2(), y = wy - 4 + sin(t * 1.7 + x) * 2.5;
          ctx.save(); ctx.translate(x, y); ctx.rotate(sin(t * 1.3 + x) * 0.05);
          line(bt, -70, -14, -56, 6, 56, 6, 70, -14); line(bt, -70, -14, 70, -14); line(bt, 20 * d, -14, 20 * d, -70, 44 * d, -60);
          lp.moveTo(44 * d + 6, -52); lp.arc(44 * d, -52, 6, 0, TAU);
          ctx.fillStyle = 'rgba(40,22,16,0.85)'; ctx.fill(bt); soft(ctx, bt, '#ffc890', 1.4, 0.55);
          ctx.fillStyle = 'rgba(255,214,120,0.9)'; ctx.fill(lp); glow(ctx, lp, '#ffc060', '#fff6d0', 0.8, 0.8);
          ctx.restore();
        }
        // the lamps' light on the water
        ctx.globalCompositeOperation = 'lighter';
        for (const x of [8720, 9800, 10150]) { const g = P2(); for (let k = 0; k < 4; k++) g.rect(x - 30 + k * 6 + sin(t * 2 + k + x) * 6, wy + 8 + k * 9, 60 - k * 12, 2.5); ctx.fillStyle = 'rgba(255,200,110,0.22)'; ctx.fill(g); }
        ctx.globalCompositeOperation = 'source-over';
      }
      // -- the lantern on the dome, and the back of the gilded ball
      if (seen(v, 12350, 13050)) {
        const N = door.flowers[0].chain.nodes, tip = door.nodes[N[N.length - 1]], bx = tip.x, by = tip.y, ln = P2();
        for (const x of [12580, 12640, 12720, 12780]) line(ln, x, TOP, x, TOP - 128);
        line(ln, 12562, TOP - 128, 12798, TOP - 128); line(ln, 12562, TOP - 140, 12798, TOP - 140);
        line(ln, 12568, TOP - 140, bx - 30, by + 66); line(ln, 12792, TOP - 140, bx + 30, by + 66);
        for (const x of [12580, 12640, 12720]) { ln.moveTo(x, TOP - 98); ln.arc(x + 30, TOP - 98, 30, PI, TAU); }
        soft(ctx, ln, '#ffc890', 5, 0.1); soft(ctx, ln, '#ffd8a8', 1.6, 0.5);
        const ball = P2(); ball.arc(bx, by, 72, 0, TAU);
        const gg = ctx.createRadialGradient(bx - 18, by - 22, 4, bx, by, 72); gg.addColorStop(0, 'rgba(255,236,170,0.3)'); gg.addColorStop(1, 'rgba(120,70,10,0.12)');
        ctx.fillStyle = gg; ctx.fill(ball); glow(ctx, ball, GILT, '#fffbe0', 1.5, 0.8);
      }
    },

    drawMid(R, G, v) {
      drawCityMid(R, v, way);
      const ctx = R.ctx, t = R.t;
      // -- the great scale: its post, its beam, the chains, the sacks
      if (seen(v, 700, 1300)) {
        const s = scale, a = Math.asin(clamp(s.tau * s.D / s.arm, -0.9, 0.9)), bx = cos(a) * s.arm, by = sin(a) * s.arm;
        const post = P2(); line(post, s.px, 0, s.px, s.top); line(post, s.px - 46, 0, s.px, -60, s.px + 46, 0); soft(ctx, post, WOOD, 6, 0.35); soft(ctx, post, '#ffd0a0', 1.4, 0.5);
        const bm = P2(); line(bm, s.px - bx, s.top - by, s.px + bx, s.top + by); bm.moveTo(s.px + 9, s.top); bm.arc(s.px, s.top, 9, 0, TAU);
        line(bm, s.px, s.top - 9, s.px - sin(a) * 60, s.top - 9 - cos(a) * 60);      // the needle
        glow(ctx, bm, BRASS, BRASSC, 1.5, 0.9);
        const ch = P2();
        for (const [sg, pl] of [[-1, s.left], [1, s.right]]) { const n = pl.nodes, x0 = n[0].x, x1 = n[n.length - 1].x, y = n[0].y, hx = s.px + sg * bx, hy = s.top + sg * by; line(ch, x0 + 4, y, hx, hy, x1 - 4, y); line(ch, x0, y + 6, (x0 + x1) / 2, y + 22, x1, y + 6); }
        soft(ctx, ch, BRASS, 1.3, 0.6);
        sacks(ctx, s.right.nodes[1].x, s.right.nodes[1].y - 6, 1);
      }
      // -- the lifts: the rope over the sheaves, the pans' chains, the sack, the ball
      for (const s of lifts) {
        if (!seen(v, s.ball - 280, s.ride + 120)) continue;
        const sy = s.L - s.D - 210, yl = s.left.nodes[1].y, yr = s.right.nodes[1].y, rp = P2();
        for (const [x, y] of [[s.ride, yl], [s.ball, yr]]) { line(rp, x, sy + 22, x, y - 74); line(rp, x - PAN + 4, y, x, y - 74, x + PAN - 4, y); line(rp, x - PAN, y + 6, x, y + 20, x + PAN, y + 6); }
        line(rp, s.ride, sy - 22, s.ball, sy - 22);
        soft(ctx, rp, '#e8c890', 1.4, 0.65);
        sacks(ctx, s.ride + 30, yl - 6, 0);
        // the ball: down the rail, off its end and into the pan; in the pan; out again
        let bx = null, by = 0, ba = 1;
        if (s.st === 'roll') { const u = s.bt / ROLL; if (u < 0.7) { const q = ss(u / 0.7); bx = lerp(s.ball - 196, s.ball - 30, q); by = lerp(sy - 26, sy + 14, q); } else { const q = (u - 0.7) / 0.3; bx = lerp(s.ball - 30, s.ball, q); by = lerp(sy + 14, yr - 16, q * q); } }
        else if (s.st === 'in') { bx = s.ball; by = yr - 16; }
        else if (s.st === 'out') { const q = s.bt / 0.6; bx = s.ball - q * 110; by = yr - 16 + q * q * 120; ba = 1 - q; }
        if (bx !== null) { const b = P2(); b.arc(bx, by, 15, 0, TAU); ctx.fillStyle = `rgba(150,100,24,${0.9 * ba})`; ctx.fill(b); glow(ctx, b, BRASS, BRASSC, 1.2, ba); }
      }
      // -- the model on the desk: a mantis in wood. It turns its head
      if (seen(v, DESK[0] - 20, DESK[1] + 20)) {
        const mp = P2(); mantisFig(mp, DESK[0] + 55, DESK[2] - 31, 0.62, 1, 1 - 2 * ss(model.turn));
        glow(ctx, mp, '#e8a85a', '#fff0d0', 1.1, 0.9);
        if (!secrets[0].found) { const pt = ell(DESK[0] + 81, DESK[2] - 40 + sin(t * 2) * 2, 6, 10, 6, 0.5); ctx.fillStyle = 'rgba(255,122,224,0.5)'; ctx.fill(pt); glow(ctx, pt, '#ff7ae0', '#fff0fb', 0.9, 0.9); }
      }
      // -- the flying machine
      if (seen(v, M.x - 420, M.x + 420)) {
        ctx.save(); ctx.translate(M.x, M.y); ctx.scale(M.dir, 1); ctx.rotate(M.tilt * 0.5);
        const fo = M.fold, h = lerp(cos(TAU * (M.ph - 0.5)), 0.25, fo), wood = P2(), cloth = P2(), ribs = P2();   // h: 1 the wings up, -1 down
        line(wood, -128, 8, -92, 34, 84, 34, 130, 8); line(wood, -60, 34, -60, 8); line(wood, 40, 34, 40, 8);
        wood.moveTo(-56, 48); wood.arc(-70, 48, 14, 0, TAU); wood.moveTo(84, 48); wood.arc(70, 48, 14, 0, TAU);
        line(wood, -108, 4, -108, -92, -84, -92); line(wood, -108, -60, -60, 6);
        // the tail, a fan
        for (const q of [-1, 0, 1]) line(wood, -128, 6, -214, -6 + q * 26 - h * 8);
        line(wood, -214, -32 - h * 8, -214, 20 - h * 8);
        // two wings from the mast's head: ribs, and paper between them
        for (const [far, sc, a] of [[1, 0.78, 0.55], [0, 1, 1]]) {
          const rx = -96, ry = -92, tx = rx - (far ? 90 : 230) * sc * (1 - 0.62 * fo), ty = ry - h * (far ? 150 : 120) * sc - (far ? 40 : -6), qx = rx + (far ? 120 : 40) * sc, qy = ry + (far ? -60 : 54) * sc - h * 34 * sc;
          const w = P2(); w.moveTo(rx, ry); w.lineTo(tx, ty);
          for (let k = 1; k <= 4; k++) { const u = k / 4, ex = lerp(tx, qx, u), ey = lerp(ty, qy, u) + sin(u * PI) * 26 * sc; w.quadraticCurveTo(lerp(tx, qx, u - 0.125), lerp(ty, qy, u - 0.125) + 34 * sc, ex, ey); line(ribs, rx, ry, ex, ey); w.moveTo(ex, ey); }
          const mem = poly([[rx, ry], [tx, ty], [lerp(tx, qx, 0.5), lerp(ty, qy, 0.5) + 30 * sc], [qx, qy]]);
          ctx.fillStyle = `rgba(246,226,180,${0.16 * a + 0.1 * M.lift})`; ctx.fill(mem);
          line(ribs, rx, ry, tx, ty); cloth.addPath(w);
        }
        soft(ctx, wood, WOOD, 4, 0.3); soft(ctx, wood, '#ffd8a8', 1.5, 0.75);
        soft(ctx, cloth, PAPER, 1.5, 0.7); glow(ctx, ribs, BRASS, BRASSC, 1 + 0.5 * M.lift, 0.7 + 0.3 * M.lift);
        ctx.restore();
      }
      // -- doves
      for (const b of doves) if (b.alive && b.x > v.x0 && b.x < v.x1 && b.y > v.y0 && b.y < v.y1) doveFig(ctx, b.x, b.y, b.face || 1, b.t + b.ph, b.flash > 0 ? 1 - b.flash * 1.5 : 1);
    },

    drawFront(R, G, v) {
      drawCityFront(R, v, way);
      const ctx = R.ctx, t = R.t;
      // -- windows in the city's walls
      const lit = P2(), dark = P2();
      for (const [x, y, on] of windows) if (x > v.x0 && x < v.x1 && y > v.y0 && y < v.y1) arch(on ? lit : dark, x, y + 34, 20, 34);
      ctx.fillStyle = 'rgba(255,196,110,0.5)'; ctx.fill(lit); soft(ctx, lit, '#ffd8a0', 1, 0.6); soft(ctx, dark, '#ff9a6a', 1, 0.22);
      // -- roof tiles along the eaves
      if (seen(v, 6440, 8420)) {
        const tl = P2(); for (const [x0, x1, y] of [[EDGE, TOWER[0], -1500], [TOWER[1], 8400, -1540]]) for (let x = max(x0, v.x0 - (v.x0 - x0) % 30); x < min(x1, v.x1); x += 30) line(tl, x, y + 8, x + 15, y + 20, x + 30, y + 8);
        for (let x = TOWER[0]; x < TOWER[1]; x += 50) tl.rect(x + 8, TOWER[2] + 8, 30, 18);      // the tower's battlements, as a band
        soft(ctx, tl, TERRA, 1.3, 0.4);
      }
      // -- the cathedral: bands of marble, lancets, the drum's eyes, the dome's ribs and tiles
      if (seen(v, 10400, 13200)) {
        const mb = P2(), wn = P2(), rib = P2(), tile = P2();
        for (let y = NAVE + 44; y < STREET - 10; y += 44) line(mb, 10400, y, 11450, y);
        for (let x = 10500; x < 11420; x += 130) arch(wn, x, NAVE + 250, 34, 150);
        wn.moveTo(10470, NAVE + 120);
        for (const x of [11520, 11640, 11760]) { wn.moveTo(x + 62, -1560); wn.arc(x + 40, -1560, 22, 0, TAU); }
        soft(ctx, mb, '#bfffd8', 1.1, 0.13); ctx.fillStyle = 'rgba(255,196,110,0.3)'; ctx.fill(wn); soft(ctx, wn, '#ffd8a0', 1.1, 0.5);
        const prof = CITY.slice(11, 20);    // the drum's top to the lantern's foot
        for (const f of [0.74, 0.5, 0.27]) { rib.moveTo(12400 - (12400 - prof[0][0]) * f, prof[0][1]); for (const [x, y] of prof) rib.lineTo(12400 - (12400 - x) * f, y + 6); }
        for (let y = -1700; y > TOP; y -= 56) { const x = xAtDome(y); line(tile, x + 10, y, 12400, y); }
        soft(ctx, tile, TERRA, 1, 0.16); soft(ctx, rib, '#ffe0c0', 2.2, 0.4);
        const rt = P2(); for (const [x, y] of [[12950, TOP], [13030, -2380], [13110, -2330]]) line(rt, x, y + 10, x + 60, y + 60);
        soft(ctx, rt, '#ffe0c0', 1.6, 0.25);
      }
      // -- the front of the gilded ball: its bands, over the flower
      if (seen(v, 12350, 13050)) {
        const N = door.flowers[0].chain.nodes, tip = door.nodes[N[N.length - 1]], b = P2();
        b.ellipse(tip.x, tip.y, 72, 22, 0, 0, PI); b.moveTo(tip.x, tip.y - 72); b.ellipse(tip.x, tip.y, 26, 72, 0, -PI / 2, PI / 2);
        line(b, tip.x, tip.y - 72, tip.x, tip.y - 104); line(b, tip.x - 13, tip.y - 92, tip.x + 13, tip.y - 92);
        glow(ctx, b, GILT, '#fffbe0', 1, 0.5 + 0.15 * sin(t * 2));
      }
    },
  };
  return world;
}
// where the dome's flank is at height y
function xAtDome(y) {
  const p = CITY.slice(11, 20);
  for (let i = 1; i < p.length; i++) if (y >= p[i][1]) { const [ax, ay] = p[i - 1], [bx, by] = p[i]; return ax + (bx - ax) * (y - ay) / ((by - ay) || 1); }
  return 12400;
}
// sacks in a pan: n small ones, or the one big one
function sacks(ctx, x, y, kind) {
  const p = P2();
  for (const [dx, s] of kind ? [[-18, 1], [16, 0.9], [-2, 0.8]] : [[0, 0.8]]) {
    const w = 20 * s, h = (kind && dx === -2 ? 46 : 26) * s, yy = kind && dx === -2 ? y - 20 : y;
    p.moveTo(x + dx - w, yy); p.quadraticCurveTo(x + dx - w * 1.2, yy - h * 0.6, x + dx - w * 0.3, yy - h); p.lineTo(x + dx + w * 0.3, yy - h); p.quadraticCurveTo(x + dx + w * 1.2, yy - h * 0.6, x + dx + w, yy); p.closePath();
    p.moveTo(x + dx - w * 0.5, yy - h - 7); p.lineTo(x + dx, yy - h); p.lineTo(x + dx + w * 0.5, yy - h - 7);
  }
  ctx.fillStyle = 'rgba(70,48,22,0.85)'; ctx.fill(p); soft(ctx, p, '#e8c890', 1.3, 0.7);
}

export default {
  id: 'workshop', name: 'THE WORKSHOP',
  par: 71,                       // tools/worlds/workshop.mjs workshoprun: 52.5 to 55.8 s from the courtyard, and 16 to 20 for the way in to it (the lifts, the gear train, the beat); the hoist instead: ~59 s; naive ~76 s
  calm: 'workshop',
  ambience: 'meadow',
  // late afternoon over Florence: a dusty blue going to apricot and gold; plaster and
  // terracotta, brass for whatever is made, olive and cypress for whatever grows
  theme: {
    sky: [[0, '#16203c'], [0.4, '#3d4f78'], [0.68, '#b9806a'], [0.86, '#f0b070'], [1, '#ffe2a0']],
    body: 'sun', stars: false, clouds: true, particles: 'fluff', layerVPar: 0.1,
    layerCol: ['#3a3050', '#3c2630', '#2c1a18'], layerEdge: ['rgba(255,210,170,0.10)', 'rgba(255,200,150,0.16)', 'rgba(255,190,140,0.22)'], haze: '110,60,50',
    layerGlow: 'rgba(255,214,140,',
    greenCol: ['#2c3a44', '#22302a', '#18261c'], roofCol: ['rgba(214,110,70,0.4)', 'rgba(226,112,66,0.7)', 'rgba(240,118,64,0.92)'],
    stemFill: '#1c1206', stemEdge: '#ffc44a', stemCore: '#fff6d0',
    leafFill: '#10200e', leafEdge: '#9adf6a', leafCore: '#ecffd8', vein: 'rgba(154,223,106,0.36)',
    bladeEdge: '#c8dc6a', bladeCore: '#f6ffd4', vineEdge: '#e8c890',
    padFill: '#0c2a1c', padEdge: '#4fe0a0', padCore: '#d0ffe8',
    capFill: '#2a120a', capEdge: '#ff9a4a', capCore: '#ffe8c8', capSpot: 'rgba(255,214,140,0.55)',
    ground: 'stone', groundFill: '#2e1a12', groundEdge: '#ff9a5e', groundCore: '#fff0dc', tuft: 'rgba(154,223,106,0.35)',
    water: 'rgba(20,50,60,0.94)', waterEdge: '#8fe0e8', waterCore: '#f0ffff', glint: '200,240,255',
    facet: 'rgba(255,196,74,0.22)', cattail: '#5a3a16', cattailEdge: '#ffc870',
    banner: '#ffd27a', island: '#24130e', islandEdge: 'rgba(255,154,94,0.5)',
  },
  air: { mist: '255,206,150', mistA: 0.05, rays: '255,226,170', raysA: 0.05, lantern: '255,240,210' },
  bloom: ['#ffe08a', '#ff9a6a', '#fff6e0'],
  layerItem, layerPath,
  /* In G mixolydian, all three: the flat seventh is the workshop's colour.
       workshop     plucked strings going round the chords, a flute over them, and a tick
                    on the beat that is the clock
       gears        inside the clock: the tick doubled, a pulse lead in strict time
       ornithopter  the machine: 6/8, soaring, in on a crash */
  moods: {
    workshop: { bpm: 92, steps: 16, root: 55, mode: 'mixo', prog: [0, 4, 6, 3, 0, 3, 6, 0],
      lead: { inst: 'flute', oct: 1, rhythm: 'x...x.x...x.x...', vol: 0.44 },
      bass: { inst: 'tri', pat: 'R.......5...R...', vol: 0.52 },
      comp: { inst: 'pluck', kind: 'arp', pat: 'x.x.x.x.x.x.x.x.', vol: 0.22 },
      pad: { inst: 'pad', vol: 0.1 },
      drums: { hat: 'x...x...x...x...' }, echo: 0.3 },
    gears: { bpm: 92, steps: 16, root: 55, mode: 'mixo', prog: [0, 6, 0, 3, 0, 6, 4, 0],
      lead: { inst: 'pulse12', oct: 1, rhythm: 'x.x.x...x.x.x.x.', vol: 0.3 },
      bass: { inst: 'bass', pat: 'R.R.5.5.R.R.O.5.', vol: 0.46 },
      comp: { inst: 'pluck', kind: 'arp', pat: 'xxxxxxxxxxxxxxxx', vol: 0.17 },
      drums: { hat: 'x.x.x.x.x.x.x.x.', conga: '....x.......x.x.', kick: 'x.......x.......' }, echo: 0.2 },
    ornithopter: { bpm: 126, steps: 12, root: 55, mode: 'mixo', prog: [0, 3, 6, 4, 0, 3, 6, 0], enter: 'crash',
      lead: { inst: 'flute', oct: 1, rhythm: 'x..x.xx..x.x', vol: 0.46 },
      bass: { inst: 'tri', pat: 'R..5..R..5..', vol: 0.52 },
      comp: { inst: 'pluck', kind: 'arp', pat: 'x.xx.xx.xx.x', vol: 0.18 },
      pad: { inst: 'choir', vol: 0.18 },
      drums: { kick: 'x.....x.....', shaker: 'x.xx.xx.xx.x', tom: '.........x.x' }, echo: 0.34 },
  },
  // for `beatable` (the low ways; the machine is flown by the tests in tools/worlds/workshop.mjs)
  sections: [
    ['the hills', -7700, -5400],
    ['the bridge of shops', -5400, -3560, [-5390, -150]],
    ['the building site and the lanes', -3560, 80, [-3550, -160]],
    ['the courtyard', 80, 1560],
    ['the scale room: the first lift', 1560, 2400],
    ['the scale room: the second', 2400, 2920, [2410, -420]],
    ['the scale room: the third', 2920, 3600, [2930, -670]],
    ['the clock (its steps and the hoist)', 3600, 6480, [3610, -920]],
    ['the roof', 6480, 7080, [6490, -1740]],
    ['up the dome (from a late fall)', 10500, 12480, [10510, -1540]],
  ],
  build,
};
