/*
 * THE HOUSE. World 16: a kitchen and a child's room, today, late afternoon sun. Everything
 * enormous, warm, soft. Built by height: 900 up the counter, down to the floor, 1,800 up
 * the stairs, and on to the desk under the window, 1,930 up.
 *
 * THE RULE: SCALE. The world is furniture, and things in a house move on their own time.
 *   the tap       it drips: each drop a push
 *   the toaster   it glows, then it pops, and throws whoever is on it
 *   the kettle    its steam lifts spread wings
 *   the fan       its blades come round as ledges, and it blows down under itself
 *   the vacuum    crosses the floor and back: a ride
 *   the record    turns: it carries you on
 *   THE CAT       watches. Move in the open on the floor and it pounces where you were
 *                 (a glow first, and a line from its eye). Up high, or still, or on the
 *                 vacuum (it hates the vacuum), it only watches
 *
 *   0  the garden       -7900 to -440, 560 below the sill: the lawn, the dog, the trampoline,
 *                       the back step, and in at the window (house-garden.js)
 *   1  the windowsill   0 to 1400: house plants, the sink and its tap, up to the counter
 *   2  the counter      1400 to 4200, 300 up to 900. LOW its back, canister by canister;
 *                       MIDDLE the appliances: toaster, shelf, knife block, kettle; HIGH the
 *                       kettle's steam to the pan rack, and the fruit flies off its end
 *   3  the floor        4200 to 6450, the cat's. LOW the floor (the vacuum is the safe ride)
 *                       and the stairs' first flight; MIDDLE a glide to the table top (or the
 *                       chair, rung by rung); HIGH the ceiling fan's blades
 *   4  the stairs       5400 to 8300: a ball bounces down the first flight on its own time
 *                       (jump it); a stair of books, 1,800 up; then the bannister, a long
 *                       slide, down onto the record on the landing
 *   5  THE TOY TRAIN    8300 to 12900, the child's room. The station is on the toy chest; the
 *                       rug is 500 below. Step on and it goes: three wagons and a little
 *                       engine, up a bridge of blocks, along over the bed, under the cat's
 *                       tail hung from the tunnel of books (jump it, or be swept off), down a
 *                       dip and up the long climb onto the desk. The cat comes down after it
 *                       and swats the wagons one by one from the back, each warned: move up.
 *                       LOW the rug underneath: down off the chest, a deep rug (short hops),
 *                       the cat stalking you (it bats you back), up the desk's drawers. Slower
 *   6  the desk         12850 to 14000: the line ends at the child's face. A jam jar, a
 *                       telescope. The child opens the window; the flower is in the window
 *                       box, against the glass, where a run to the right meets it
 *
 * What it says: on the fridge, a crayon drawing of a green mantis and a flower: MY FREND.
 * Secrets: under the bed, a shoebox (every drawing is of you); the petal in the jam jar,
 * which was never shut.
 */
import { makeStem, makeBroadleaf, makeGround } from '../plants.js';
import { makeBug } from '../bugs.js';
import { makeMover } from '../traps.js';
import { glow, poly } from '../draw.js';   // used only inside functions (a cycle: never at load)
import { drawOther } from '../figure.js';
import { buildGarden, TURF, STEPS, GARDEN0, WALL, KILL, turfY, drawGardenBack, drawGardenMid, drawGardenFront } from './house-garden.js';

const { sin, cos, PI, min, max, abs, hypot, floor, atan } = Math;
const TAU = PI * 2;
const clamp = (v, a, b) => max(a, min(b, v)), lerp = (a, b, u) => a + (b - a) * u;
const ss = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const hash = n => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };

/* ------------------------------------------------------------------ the layout */
const SINK = { x0: 560, x1: 1100, y: 60 }, TAP = { x: 935, y: -186, P: 1.7 };
const TOASTER = { x: 1720, y: -440, half: 80, P: 4.2, warn: 1.3, pop: 1300, vx: 250 };
const SHELF = [1900, 2300, -760], BLOCK = [2560, 2680, -790], KETTLE = [2880, 3020, -830], RACK = [3250, 3650, -1260];
const STEAM = { x0: 3035, x1: 3165, y: -850, top: -1360 };
const DROP = 4200;                                            // the counter's end: down to the floor
const CAT = { x0: 4270, x1: 5260, y: -110, fy: 0, hx: 5080, hy: -390, warn: 0.85, r: 85, heat: 0.55, lead: 0.9, rest: 0.8 };
const VAC = { x: 4800, amp: 430, y: -70, half: 85, P: 16 };
const CHAIR = [[4540, 4660, -150], [4500, 4690, -300], [4480, 4532, -460], [4476, 4536, -620]];
const TABLE = [4750, 5350, -700];
const FAN = { x: 5050, y: -1330, R: 520, P: 9, half: 70 };
const ST1 = 5400, TR1 = 150, ST2 = 6450, TR2 = 100, N2 = 11;   // the stairs; then the stair of books
const BALL = { P: 3.4, hop: 0.4, r: 38, h: 130 };              // a rubber ball that bounces down the first flight, on its own time
const TOPY = -1800, SL0 = ST2 + TR2 * (N2 - 1) + 90, SL1 = 7980, REC1 = 8300, RECY = -1560;   // the bannister, the record
const ROOM = -1500;                                           // the toy chest's top: the station, where the train waits
const FLOOR = -1000, PE = 9300;                               // the child's room's floor, the rug, 500 under it; the chest's end
// the track: the station, up the bridge of blocks, along over the bed (its tail, its tunnel of
// books), down a dip, and the long climb onto the desk. Smooth between its knots
const KN = [[8300, ROOM], [9330, ROOM], [10110, -1700], [11150, -1700], [11650, -1540], [11850, -1540], [12850, -1900], [13500, -1900]];
const trackY = x => { if (x <= KN[0][0]) return KN[0][1]; for (let i = 1; i < KN.length; i++) if (x <= KN[i][0]) { const [a, ya] = KN[i - 1], [b, yb] = KN[i]; return lerp(ya, yb, ss((x - a) / (b - a))); } return KN[KN.length - 1][1]; };
const trackA = x => atan((trackY(x + 8) - trackY(x - 8)) / 16);
const TR = { s0: 9120, gap: 190, V: 360, end: 12880, wh: 60, eh: 104, whalf: 68, ehalf: 80, warn: 1.0, at: [11350, 12000, 12480] };
const TAIL = { x: 10770, warn: 900 };                         // the cat's tail, hung over the tunnel's mouth to the line: jump it
// what else hangs down to the line, swinging at a rider's feet as the train comes: a yo-yo let down
// from the bed's rail on the climb to the bridge, a sock off the radiator in the dip. Jump each
const HANG = [{ x: 9760, kind: 'yoyo', top: -2000 }, { x: 11760, kind: 'sock', top: -1860 }];
const PLAT = TR.s0 - 3 * TR.gap - TR.whalf;                    // the station's platform ends at the last wagon, level with its deck
const TUNNEL = [10800, 11100], BED = [10150, 11250], BEDTOP = FLOOR - 330;
const PIERS = [[10500, 10580], [10860, 10940], [11480, 11640, 270]], BOX = { x: 10720, y: FLOOR - 30 };   // toy blocks on the rug; the shoebox between
const DX = 1300;                                              // the desk and all on it: this far on from where it was
const DESK = -1900, DK0 = 12850, DESK1 = 12440 + DX, SILL = -1930, END = 12700 + DX;
const DRAWERS = [[DK0 - 420, -1190], [DK0 - 280, -1380], [DK0 - 140, -1570]];   // pulled out: the low way up
const JAR = [12000 + DX, 12140 + DX, -2130], BOOKS = [12180 + DX, 12300 + DX, -2010];
const DR0 = DK0;
const ROOMCAT = { x0: PE + 20, x1: DK0 - 20, fy: FLOOR, r: 60, warn: 0.85, heat: 0.5, lead: 1.0, rest: 0.8, bat: true };   // (it marks where you will be: who stops at its glow is clear; who walks on into it is caught)
const CATBED = { x: 11040, y: -2010 }, CHASEY = -2000;   // (running after the train: up on its hind legs behind the line)                        // where its head is, lying on top of the tunnel of books

/* ------------------------------------------------------------------ the far rooms */
function layerItem(L, rnd, x) {
  const r = rnd();
  if (L === 0) return r < 0.5 ? { kind: 'frames', x, n: 2 + floor(rnd() * 3), h: 260 + rnd() * 160, ph: rnd() * 6 } : r < 0.75 ? { kind: 'doorway', x, h: 380 + rnd() * 80, w: 90 + rnd() * 30, ph: rnd() * 6 } : { kind: 'winfar', x, h: 330 + rnd() * 60, w: 110 + rnd() * 50, ph: rnd() * 6 };
  if (L === 1) return r < 0.22 ? { kind: 'shelves', x, h: 240 + rnd() * 160, w: 120 + rnd() * 90, ph: rnd() * 6 } : r < 0.5 ? { kind: 'lampf', x, h: 250 + rnd() * 110, ph: rnd() * 6 } : { kind: 'armchair', x, s: 1.1 + rnd() * 0.5, ph: rnd() * 6 };
  return r < 0.45 ? { kind: 'armchair', x, s: 0.8 + rnd() * 0.4, ph: rnd() * 6 } : r < 0.8 ? { kind: 'potplant', x, h: 110 + rnd() * 110, ph: rnd() * 6 } : { kind: 'lampf', x, h: 170 + rnd() * 70, ph: rnd() * 6 };
}
function layerPath(fill, edge, glowP, it, x, t, xp) {
  const box = (p, a, b, w, h) => { p.moveTo(a, b); p.lineTo(a, b - h); p.lineTo(a + w, b - h); p.lineTo(a + w, b); p.closePath(); };
  if (it.kind === 'frames') {
    // pictures on the far wall, a row of them at different heights
    for (let k = 0; k < it.n; k++) { const w = 40 + ((k * 31 + floor(it.ph * 9)) % 40), h = 34 + ((k * 17 + floor(it.ph * 7)) % 44), a = x + k * 96, b = -it.h + ((k * 53) % 70); box(edge, a, b, w, h); box(edge, a + 6, b - 6, w - 12, h - 12); }
    return true;
  }
  if (it.kind === 'doorway') {
    box(fill, x - it.w / 2 - 10, 0, it.w + 20, it.h + 10); box(edge, x - it.w / 2, 0, it.w, it.h);
    glowP.moveTo(x + it.w / 2 - 12, -it.h * 0.45); glowP.arc(x + it.w / 2 - 16, -it.h * 0.45, 4, 0, TAU);
    return true;
  }
  if (it.kind === 'winfar') {
    // a far window, the afternoon in it
    const w = it.w, h = it.h * 0.5, b = -it.h * 0.42;
    box(xp.roof, x - w / 2, b, w, h); box(edge, x - w / 2, b, w, h);
    edge.moveTo(x, b); edge.lineTo(x, b - h); edge.moveTo(x - w / 2, b - h / 2); edge.lineTo(x + w / 2, b - h / 2);
    return true;
  }
  if (it.kind === 'shelves') {
    box(fill, x - it.w / 2, 0, it.w, it.h);
    for (let q = 1; q < 5; q++) { const y = -it.h * q / 5; edge.moveTo(x - it.w / 2, y); edge.lineTo(x + it.w / 2, y); for (let b = 0; b < 6; b++) { const bx = x - it.w / 2 + 8 + b * (it.w - 16) / 6, bh = 16 + ((b * 13 + q * 7 + floor(it.ph * 5)) % 16); if ((b + q) % 4 !== 3) { edge.moveTo(bx, y); edge.lineTo(bx, y - bh); edge.lineTo(bx + 9, y - bh); edge.lineTo(bx + 9, y); } } }
    return true;
  }
  if (it.kind === 'lampf') {
    // a floor lamp: a stand, a shade, its light
    const h = it.h;
    fill.moveTo(x - 3, 0); fill.lineTo(x - 3, -h); fill.lineTo(x + 3, -h); fill.lineTo(x + 3, 0); fill.closePath();
    fill.moveTo(x - 22, 0); fill.lineTo(x - 18, -8); fill.lineTo(x + 18, -8); fill.lineTo(x + 22, 0); fill.closePath();
    xp.roof.moveTo(x - 34, -h); xp.roof.lineTo(x - 20, -h - 46); xp.roof.lineTo(x + 20, -h - 46); xp.roof.lineTo(x + 34, -h); xp.roof.closePath();
    glowP.moveTo(x + 7, -h + 8); glowP.arc(x, -h + 8, 7, 0, TAU);
    return true;
  }
  if (it.kind === 'armchair') {
    const s = it.s * 60;
    fill.moveTo(x - s * 1.5, 0); fill.lineTo(x - s * 1.5, -s * 1.5); fill.quadraticCurveTo(x - s * 1.5, -s * 2, x - s, -s * 2); fill.lineTo(x - s * 0.9, -s * 3.1);
    fill.quadraticCurveTo(x, -s * 3.6, x + s * 0.9, -s * 3.1); fill.lineTo(x + s, -s * 2); fill.quadraticCurveTo(x + s * 1.5, -s * 2, x + s * 1.5, -s * 1.5); fill.lineTo(x + s * 1.5, 0); fill.closePath();
    edge.moveTo(x - s, -s * 2); edge.lineTo(x - s, -s * 1.1); edge.lineTo(x + s, -s * 1.1); edge.lineTo(x + s, -s * 2);
    return true;
  }
  if (it.kind === 'potplant') {
    const h = it.h;
    fill.moveTo(x - 22, 0); fill.lineTo(x - 28, -40); fill.lineTo(x + 28, -40); fill.lineTo(x + 22, 0); fill.closePath();
    for (let k = 0; k < 6; k++) { const a = -PI / 2 + (k - 2.5) * 0.36 + sin(t * 0.4 + it.ph + k) * 0.03, ex = x + cos(a) * h, ey = -40 + sin(a) * h, nx = cos(a + PI / 2) * h * 0.11, ny = sin(a + PI / 2) * h * 0.11; xp.green.moveTo(x, -40); xp.green.quadraticCurveTo(x + (ex - x) * 0.5 + nx, -40 + (ey + 40) * 0.5 + ny, ex, ey); xp.green.quadraticCurveTo(x + (ex - x) * 0.5 - nx, -40 + (ey + 40) * 0.5 - ny, x, -40); }
    return true;
  }
  return false;
}

/* ------------------------------------------------------------------ small drawings */
const P2 = () => new Path2D();
const line = (p, ...q) => { p.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) p.lineTo(q[i], q[i + 1]); };
const rect = (p, x, y, w, h) => { p.rect(x, y, w, h); };
const round = (p, x, y, w, h, r) => { p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.quadraticCurveTo(x + w, y, x + w, y + r); p.lineTo(x + w, y + h - r); p.quadraticCurveTo(x + w, y + h, x + w - r, y + h); p.lineTo(x + r, y + h); p.quadraticCurveTo(x, y + h, x, y + h - r); p.lineTo(x, y + r); p.quadraticCurveTo(x, y, x + r, y); p.closePath(); };
const circ = (p, x, y, r) => { p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); };
const seen = (v, x0, x1) => x1 > v.x0 && x0 < v.x1;
const CREAM = '#ffe9c0', MINT = '#7af0d0', RED = '#ff6a5a', SUN = '#ffd27a', PINK = '#ff8ad0', BLUE = '#6ab8ff', YEL = '#ffe066', GRN = '#8dff9a', WOOD = '#e0a060', STEEL = '#cfe8f0', DARK = '#1a100c';
const TOY = [RED, BLUE, YEL, GRN, PINK, MINT];
const soft = (ctx, p, col, w, a) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.globalAlpha = a; ctx.stroke(p); ctx.globalAlpha = 1; };
const fillA = (ctx, p, col, a, rule) => { ctx.fillStyle = col; ctx.globalAlpha = a; rule ? ctx.fill(p, rule) : ctx.fill(p); ctx.globalAlpha = 1; };
// a solid thing: a dark body, a bright edge
const thing = (ctx, p, col, w = 1.6, a = 0.75, body = DARK, ba = 1) => { fillA(ctx, p, body, ba); soft(ctx, p, col, w, a); };
// a mantis, standing upright, as a few strokes (feet at x, y; s its size; f the way it faces; look: its head's turn)
function mantisFig(p, x, y, s, f, look = 1) {
  const X = a => x + a * s * f, Y = b => y + b * s;
  line(p, X(-26), Y(-10), X(-6), Y(-22), X(4), Y(-52));
  line(p, X(-12), Y(0), X(-8), Y(-19)); line(p, X(8), Y(0), X(-2), Y(-24)); line(p, X(-22), Y(0), X(-14), Y(-16));
  line(p, X(3), Y(-44), X(18), Y(-36), X(10), Y(-52));
  const hx = X(5), hy = Y(-60), d = f * look * s;
  line(p, hx - 7 * d, hy - 4 * s, hx + 9 * d, hy - 6 * s, hx + 2 * d, hy + 6 * s, hx - 7 * d, hy - 4 * s);
  line(p, hx + 2 * d, hy - 6 * s, hx + 12 * d, hy - 20 * s); line(p, hx - 2 * d, hy - 5 * s, hx + 3 * d, hy - 21 * s);
}
function flowerPath(p, x, y, r, open, rot = 0, n = 6) {
  for (let k = 0; k < n; k++) { const a = k / n * TAU + rot, rr = r * (0.25 + 0.75 * open); p.moveTo(x, y); p.quadraticCurveTo(x + cos(a - 0.5) * rr, y + sin(a - 0.5) * rr, x + cos(a) * rr * 1.25, y + sin(a) * rr * 1.25); p.quadraticCurveTo(x + cos(a + 0.5) * rr, y + sin(a + 0.5) * rr, x, y); }
}
function flowerFig(ctx, x, y, r, open, col, t) {
  const p = P2(); flowerPath(p, x, y, r, open, t * 0.3);
  fillA(ctx, p, col, 0.18 + 0.2 * open); glow(ctx, p, col, '#ffffff', 1.1, 0.5 + 0.5 * open);
}
// a crayon drawing of the mantis and a flower, on a sheet w by h about (0, 0): wobbly on purpose
function crayon(ctx, w, h, k, words) {
  const pg = P2(); rect(pg, -w / 2, -h / 2, w, h);
  fillA(ctx, pg, '#fff4dc', 0.2); soft(ctx, pg, CREAM, 1.4, 0.7);
  const s = w / 150, mn = P2(), fl = P2(), st = P2(), sn = P2();
  // (twice over, a little off: a crayon gone over its own line)
  for (const o of [0, 1.6]) mantisFig(mn, -w * 0.2 + o, h * 0.3 + o * 0.6, 1.05 * s, 1, 1);
  line(st, w * 0.24, h * 0.3, w * 0.22, h * 0.02, w * 0.25, -h * 0.12); flowerPath(fl, w * 0.25, -h * 0.14, 17 * s, 1, 0.3 + k, 5);
  circ(sn, -w * 0.33, -h * 0.34, 9 * s); for (let q = 0; q < 7; q++) { const a = q / 7 * TAU; line(sn, -w * 0.33 + cos(a) * 13 * s, -h * 0.34 + sin(a) * 13 * s, -w * 0.33 + cos(a) * 19 * s, -h * 0.34 + sin(a) * 19 * s); }
  const gr = P2(); line(gr, -w * 0.44, h * 0.31, -w * 0.2, h * 0.33, w * 0.1, h * 0.3, w * 0.44, h * 0.32);
  soft(ctx, gr, '#7adf6a', 2.2 * s, 0.6); soft(ctx, sn, YEL, 2.4 * s, 0.85); soft(ctx, st, '#7adf6a', 2.4 * s, 0.85);
  fillA(ctx, fl, PINK, 0.45); soft(ctx, fl, PINK, 2 * s, 0.9); soft(ctx, mn, '#6aff8a', 2.8 * s, 0.95);
  if (words) { ctx.fillStyle = '#ff9a6a'; ctx.globalAlpha = 0.95; ctx.font = `700 ${19 * s}px "Chalkboard SE", "Comic Sans MS", "Marker Felt", cursive`; ctx.textAlign = 'center'; ctx.fillText(words, 0, h * 0.5 - 7 * s); ctx.globalAlpha = 1; ctx.textAlign = 'left'; }
}
// the cat's face: head, ears, eyes that look (lx, ly in -1..1), w how wide its pupils are
function catFace(ctx, x, y, R, lx, ly, w, blink, col = '#ffb060') {
  const h = P2();
  h.moveTo(x - R, y + R * 0.1); h.quadraticCurveTo(x - R * 1.02, y - R * 0.5, x - R * 0.82, y - R * 0.62); h.lineTo(x - R * 0.86, y - R * 1.3); h.lineTo(x - R * 0.3, y - R * 0.86);
  h.quadraticCurveTo(x, y - R * 0.94, x + R * 0.3, y - R * 0.86); h.lineTo(x + R * 0.86, y - R * 1.3); h.lineTo(x + R * 0.82, y - R * 0.62); h.quadraticCurveTo(x + R * 1.02, y - R * 0.5, x + R, y + R * 0.1);
  h.quadraticCurveTo(x + R * 0.8, y + R * 0.72, x, y + R * 0.78); h.quadraticCurveTo(x - R * 0.8, y + R * 0.72, x - R, y + R * 0.1); h.closePath();
  fillA(ctx, h, '#140c0a', 1); soft(ctx, h, col, 2, 0.55);
  const e = P2(), pu = P2(), n = P2(), wh = P2();
  for (const sd of [-1, 1]) {
    const ex = x + sd * R * 0.42, ey = y - R * 0.12, rx = R * 0.25, ry = R * 0.2 * (1 - 0.92 * blink);
    e.moveTo(ex + rx, ey); e.ellipse(ex, ey, rx, max(1, ry), sd * -0.12, 0, TAU);
    const px = ex + lx * rx * 0.45, py = ey + ly * ry * 0.4; pu.moveTo(px + R * 0.03 + w * R * 0.09, py); pu.ellipse(px, py, R * 0.03 + w * R * 0.09, max(1, ry * 0.9), 0, 0, TAU);
    for (let q = -1; q <= 1; q++) line(wh, x + sd * R * 0.3, y + R * 0.34 + q * 4, x + sd * R * 1.25, y + R * 0.3 + q * R * 0.13);
  }
  line(n, x - R * 0.07, y + R * 0.2, x + R * 0.07, y + R * 0.2, x, y + R * 0.28, x - R * 0.07, y + R * 0.2); line(n, x, y + R * 0.28, x, y + R * 0.38); line(n, x - R * 0.14, y + R * 0.44, x, y + R * 0.38, x + R * 0.14, y + R * 0.44);
  fillA(ctx, e, '#b8ff6a', 0.35); glow(ctx, e, '#c8ff7a', '#ffffff', 1.3, 0.9); fillA(ctx, pu, '#050805', 1);
  soft(ctx, n, PINK, 1.6, 0.8); soft(ctx, wh, CREAM, 0.9, 0.35);
}
// its paw, come down at (x, y) from a shoulder at (ax, ay): k 0 lifted .. 1 down
function pawFig(ctx, x, y, ax, ay, s, k) {
  const py = y - (1 - k) * 260 * s, arm = P2(), w = 62 * s;
  arm.moveTo(ax - w * 1.3, ay); arm.quadraticCurveTo((ax + x) / 2 - w * 1.6, (ay + py) / 2 - 60 * s, x - w, py - 40 * s);
  arm.quadraticCurveTo(x - w * 1.25, py, x - w * 0.8, py + 2); arm.lineTo(x + w * 0.9, py + 2); arm.quadraticCurveTo(x + w * 1.3, py - 6, x + w, py - 46 * s);
  arm.quadraticCurveTo((ax + x) / 2 + w * 1.2, (ay + py) / 2 - 40 * s, ax + w * 1.3, ay); arm.closePath();
  fillA(ctx, arm, '#140c0a', 1); soft(ctx, arm, '#ffb060', 2.2, 0.7);
  const toes = P2(), beans = P2();
  for (let q = -1; q <= 1; q++) { line(toes, x + q * w * 0.5 - w * 0.2, py - 2, x + q * w * 0.5 - w * 0.2, py - 22 * s); circ(beans, x + q * w * 0.55, py - 14 * s, 6 * s); }
  soft(ctx, toes, '#ffb060', 1.4, 0.5); fillA(ctx, beans, PINK, 0.5 * k);
}

/* ------------------------------------------------------------------ the world */
function build() {
  const plants = [], bugs = [];
  const add = p => (plants.push(p), p);
  const ledge = (x0, x1, y, d = 30) => Object.assign([[x0, y + 4], [x0 + 8, y], [x1 - 8, y], [x1, y + 4]], { under: d, block: true, paved: true, low: true });

  // ---- the house, from the windowsill to the window box, in one line
  // (it begins at the window, open: outside is the garden, house-garden.js)
let viewLow = 760;
  const turf = Object.assign(TURF.map(q => q.slice()), { body: TURF.body }), steps = Object.assign(STEPS.map(q => q.slice()), { body: STEPS.body, paved: true }), out = buildGarden(ledge);
  const main = [[WALL, 0], [-380, 0], [SINK.x1, 0]];   // (over the sink, a chopping board laid across it: the opening drowned newcomers)
  const step = (x, y) => main.push([x, main[main.length - 1][1]], [x, y]);
  step(1160, -100); step(1280, -200); step(1400, -300);                // board, book, the counter
  step(2100, -400); step(2300, -500); step(2500, -600);                // canisters
  step(3300, -700); step(3480, -800); step(3660, -900);                // the bread bin, tins
  step(DROP, 0);                                                        // down its end to the floor
  for (let i = 0; i < 7; i++) step(ST1 + TR1 * i, -100 * (i + 1));      // the stairs, first flight
  for (let i = 0; i < N2; i++) step(ST2 + TR2 * i, -700 - 100 * (i + 1));   // the stair of books
  main.push([SL0, TOPY], [SL1, RECY], [PLAT, RECY], [PLAT, ROOM], [PE, ROOM], [PE, FLOOR]);   // the bannister, the record, the station's platform (walked straight on onto the train), the toy chest
  for (const [a, b, h = 110] of PIERS) main.push([a, FLOOR], [a, FLOOR - h], [b, FLOOR - h], [b, FLOOR]);   // toy blocks on the rug
  main.push([DK0, FLOOR], [DK0, DESK], [DESK1, DESK], [DESK1, SILL], [END, SILL]);   // the desk's side, its top, the window sill
  Object.assign(main, { paved: true });
  const stone = (x0, x1, y) => Object.assign([[x0 - 8, 150], [x0, y], [x1, y], [x1 + 8, 150]], { paved: true });
  const ground = add(makeGround([
    main, Object.assign([[END, SILL - 6], [END, -3400]], { slick: true }),
    ledge(...SHELF), ledge(...BLOCK, 24), ledge(...KETTLE, 24), ledge(...RACK, 22),
    ...CHAIR.map(c => ledge(...c, 20)), ledge(...TABLE, 36),
    ledge(...JAR, 16), ledge(...BOOKS, 26),
    ...DRAWERS.map(([x0, y]) => ledge(x0, DK0, y, 34)),
    turf, steps, out.wall, ...out.polys,
  ]));
  const mainCh = ground.chains.find(c => c.poly === main);
  out.ground = { turf: ground.chains.find(c => c.poly === turf), steps: ground.chains.find(c => c.poly === steps), main: mainCh };
  const water = [];   // (the sink's water is drawn under the board: nothing to drown in)

  // ---- what moves on its own time
  const deck = (half, at, n = 3) => { const pl = add(makeMover(half, at, { r: 5, n })); pl.noDraw = true; return pl; };
  const toaster = { pl: deck(TOASTER.half, () => ({ x: TOASTER.x, y: TOASTER.y, a: 0 })), u: 0, since: 9, pops: 0 };
  const vacX = t => VAC.x - VAC.amp * cos(TAU * t / VAC.P);
  const vac = deck(VAC.half, t => ({ x: vacX(t), y: VAC.y, a: 0 }));
  const bladeX = (k, t) => FAN.x + FAN.R * cos(TAU * t / FAN.P + k * PI);
  const blades = [0, 1].map(k => deck(FAN.half, t => ({ x: bladeX(k, t), y: FAN.y, a: 0 })));
  // the train: the engine's place along the track is s; wagon k (0 the one behind the engine) follows
  const T = { state: 'wait', s: TR.s0, v: 0, aboardT: 0, offT: 9, gone: [null, null, null], warn: -1, warnT: 0, next: 2, swats: 0, thump: 0, puff: 0, runs: 0, tailed: 0, tailT: 0 };
  // a car stands on its wheels: its deck (the top) is up the track's normal from where it rolls,
  // so on a slope the bodies do not swing back into each other
  const onTrack = (x, h) => { const a = trackA(x); return { x: x + sin(a) * h, y: trackY(x) - cos(a) * h, a }; };
  const carAt = k => {
    const g = T.gone[k];
    if (g) return g.t > 1.5 ? { x: g.x, y: 9000, a: 0 } : { x: g.x - 210 * g.t, y: g.y - 520 * g.t + 1500 * g.t * g.t, a: -5 * g.t };
    return onTrack(T.s - TR.gap * (k + 1), TR.wh);
  };
  T.cars = [0, 1, 2].map(k => deck(TR.whalf, () => carAt(k)));
  T.engine = deck(TR.ehalf, () => onTrack(T.s, TR.eh));
  const trainPl = [...T.cars, T.engine];

  // ---- what grows: the windowsill's pots (the old moves), and the flower in the window box
  add(makeBroadleaf(210, 2, { stalk: 90, len: 180, dir: 1, seed: 1 }));
  // (short enough at the spawn to keep their leaves out of the corner where the leaves and prey are counted)
  add(makeStem(420, 0, { height: 185, seed: 2, branches: [{ at: 0.45, ang: -1.0, len: 100 }, { at: 0.8, ang: -0.9, len: 90 }] }));   // (both leaves back over the sill: one out over the board held the run on it)
  add(makeStem(-260, 0, { height: 150, seed: 5, branches: [{ at: 0.6, ang: 1.0, len: 80 }] }));
  add(makeStem(1500, -300, { height: 250, seed: 7, branches: [{ at: 0.55, ang: -1.0, len: 80 }, { at: 0.8, ang: 1.0, len: 70 }] }));   // basil, by the toaster
  const door = add(makeStem(END - 96, SILL, { height: 150, seed: 41, flower: 320, goal: true, stiff: 3, leaves: false, branches: [{ at: 0.45, ang: -1.0, len: 60 }] }));

  // ---- prey
  const calm = (type, x, y) => { const b = makeBug(type, x, y, { calm: true }); bugs.push(b); return b; };
  calm('fly', 300, -200); calm('fly', 640, -250); calm('gnat', 1010, -190);
  calm('fly', 2120, -900); calm('fly', 2760, -950);                       // over the shelf, by the knife block
  // the fruit flies: over the bowl, and from the pan rack's end out over the floor to the fan
  for (const [x, y] of [[3800, -1090], [3940, -1180], [3770, -1340], [3930, -1390], [4100, -1410], [4290, -1400]]) calm('fly', x, y);
  calm('moth', FAN.x - 60, FAN.y + 190); calm('moth', FAN.x + 120, FAN.y + 210);   // round the fan's lamp
  calm('moth', 7500, -1960); calm('moth', 7720, -1900);                   // the lamp at the stairs' head
  // over the line: by the tail, and a stream down the dip and up the climb (a chain from the engine)
  for (const [x, y] of [[10300, -1900], [11380, -1830], [11640, -1760], [11900, -1800], [12160, -1900], [12420, -2010]]) calm('fly', x, y);
  calm('fly', 9900, FLOOR - 160); calm('fly', 11900, FLOOR - 150);       // and down on the rug, a few
  calm('moth', 12240 + DX, -2250);                                       // the desk lamp

  out.hang({ add, calm });
  const checkpoints = [...out.checkpoints.map(c => [c.x, c.y]), [80, 0], [1450, -300], [4100, -900], [6400, -700], [8360, RECY], [DK0 + 60, DESK]].map(([x, y]) => ({ x, y }));
  const hints = [
    ...out.hints,
    { x: 210, y: -215, title: 'THE HOUSE', line: 'today, late in the afternoon · you are very small here' },
    { x: 830, y: -330, title: 'THE TAP', line: 'it drips · each drop is a push' },
    { x: 1560, y: -560, title: 'THE TOASTER', line: 'it glows · then it pops · be on it' },
    { x: 2960, y: -1060, title: 'THE KETTLE', line: 'steam lifts · hold {jump} in it: wings out' },
    { x: 4040, y: -1115, title: 'THE CAT', line: 'it pounces where you were · keep moving, or keep still · it hates the vacuum' },
    { x: 5640, y: -520, title: 'THE BALL', line: 'it comes down the stairs on its own time · jump it' },
    { x: 7560, y: TOPY - 215, title: 'THE BANNISTER', line: 'a long slide · and the record turns' },
    { x: 8420, y: ROOM - 235, title: 'THE TOY TRAIN', line: 'step on and it goes · the paw takes the last wagon first: move up · jump what hangs to the line' },
    { x: TAIL.x - 420, y: -2080, title: 'THE TAIL', line: 'it hangs over the tunnel to the line · jump it' },
    { x: 12420 + DX, y: DESK - 740, title: 'THE WINDOW', line: 'a flower is a door · {up} the stem' },
  ];
  const secrets = [
    { id: 'petal', x: 12070 + DX, y: JAR[2] - 30, r: 72, title: 'THE JAM JAR', line: 'air holes in the lid · and it was never shut' },
    { id: 'shoebox', x: BOX.x, y: BOX.y, r: 66, title: 'THE SHOEBOX', line: 'every drawing is of you · some are dated before today' },
    out.secret,
  ];
  // the other mantis: out in the garden, beyond the window's glass
  const other = { x: 640, y: -150, t: -1 };
  const cat = { state: 'watch', heat: 0, t: 0, tx: 0, vx: 0, hits: 0, pounces: 0, lx: 0, ly: 0, blink: 0, tail: 0 };
  const rcat = { state: 'watch', heat: 0, t: 0, tx: 0, vx: 0, hits: 0, pounces: 0, lx: 0, ly: 0, blink: 0, x: CATBED.x, y: CATBED.y, pose: 'bed' };
  const drops = { t: 0, y: null, vy: 0, n: 0, pushes: 0 };
  const child = { win: 0, seenT: 0, blink: 0, lx: 0, ly: 0 };
  const puffs = [];   // the engine's smoke: x, y, age (a few)
  // stars on the child's wall, fixed
  const stars = []; for (let i = 0; i < 96; i++) stars.push([8350 + hash(i * 3.3) * 4700, ROOM - 420 - hash(i * 7.1) * 900, 4 + hash(i * 1.7) * 6, floor(hash(i * 9.9) * 6)]);

  let rugT = 0, rugHop = 0;
  // the ball: from the landing, step by step down the first flight, then off across the floor
  const ballAt = t => {
    const u = ((t + 1.1) % BALL.P) / BALL.hop, j = floor(u), f = u - j, top = 6;
    const stepX = i => ST1 + TR1 * i + 75, stepY = i => i < 0 ? 0 : -100 * (i + 1);
    const a = top - j, b = a - 1;
    if (a < -1) return null;
    const x0 = a >= 0 ? stepX(a) : stepX(-1) - 150 * (-1 - a), x1 = b >= 0 ? stepX(b) : x0 - 150;
    return { x: lerp(x0, x1, f), y: lerp(stepY(a), stepY(b), f) - BALL.h * 4 * f * (1 - f) - BALL.r, f, spin: -u * 2.4 };
  };
  const ball = { knocks: 0, cool: 0 };
  const on = (m, pl) => m.state === 'ground' && !!m.surf && m.surf.ch.plant === pl;
  // the room's cat's tail, from where it lies on the books, down over the tunnel's mouth to the line
  const tailPath = sw => { const p = P2(), rx = TUNNEL[0] + 60, ry = -1945; p.moveTo(rx, ry); p.bezierCurveTo(rx - 50, ry - 10, TAIL.x - 6 + sw, -1910, TAIL.x - 4 + sw, -1840); p.quadraticCurveTo(TAIL.x + sw, -1796, TAIL.x + 34 + sw * 1.5, -1786); return p; };
  // the room's cat: lying on the books, or down on the rug, crouched to spring
  function drawRoomCat(ctx, t) {
    const R2 = rcat, alert = R2.state === 'warn' ? 1 : R2.state === 'down' ? 0.6 : T.warn >= 0 ? 1 : R2.pose === 'chase' ? 0.6 : min(1, R2.heat / ROOMCAT.heat) * 0.5;
    const hx = R2.x, hy = R2.y - alert * 12, perched = R2.pose === 'bed' && abs(R2.x - CATBED.x) < 40;
    if (perched) {
      const bd = P2(); bd.moveTo(hx + 60, -1936); bd.quadraticCurveTo(hx + 40, -2010, hx - 40, -2030); bd.quadraticCurveTo(hx - 230, -2050, TUNNEL[0] + 50, -1990); bd.quadraticCurveTo(TUNNEL[0] + 30, -1950, TUNNEL[0] + 60, -1936); bd.closePath();
      fillA(ctx, bd, '#140c0a', 1); soft(ctx, bd, '#ffb060', 1.6, 0.4);
      const pw = P2(); round(pw, hx - 70, -1950, 60, 18, 8); round(pw, hx + 10, -1950, 60, 18, 8); fillA(ctx, pw, '#140c0a', 1); soft(ctx, pw, '#ffb060', 1.3, 0.4);
    } else if (R2.y < FLOOR - 700) {
      // up on its hind legs behind the line, running after the train: a great dark chest, the forelegs
      const bd = P2(); bd.moveTo(hx - 150, hy + 60); bd.quadraticCurveTo(hx - 260, hy + 400, hx - 230, FLOOR); bd.lineTo(hx + 230, FLOOR); bd.quadraticCurveTo(hx + 250, hy + 380, hx + 150, hy + 60); bd.closePath();
      fillA(ctx, bd, '#140c0a', 1); soft(ctx, bd, '#ffb060', 1.6, 0.35);
      const ch = P2(); ch.moveTo(hx - 60, hy + 140); ch.quadraticCurveTo(hx, hy + 200, hx + 60, hy + 140); soft(ctx, ch, CREAM, 1.2, 0.25);
    } else {
      // crouched on the rug, facing on: haunches behind, a tail up
      const fy = R2.y + 390, bd = P2(); bd.moveTo(hx + 150, fy); bd.quadraticCurveTo(hx + 190, fy - 260, hx, fy - 300); bd.quadraticCurveTo(hx - 330, fy - 330, hx - 380, fy - 120); bd.quadraticCurveTo(hx - 400, fy - 30, hx - 330, fy); bd.closePath();
      fillA(ctx, bd, '#140c0a', 1); soft(ctx, bd, '#ffb060', 1.6, 0.4);
      const tw = sin(t * (1.4 + alert * 5)) * (30 + alert * 50), tl = P2(); tl.moveTo(hx - 360, fy - 60); tl.bezierCurveTo(hx - 520, fy - 60, hx - 500 - tw, fy - 260, hx - 570 - tw, fy - 330); soft(ctx, tl, '#140c0a', 34, 1); soft(ctx, tl, '#ffb060', 1.6, 0.4);
    }
    catFace(ctx, hx, hy, perched ? 100 : 120, R2.lx, R2.ly, 1 - alert * 0.75, R2.blink);
  }
  const resetTrain = () => { T.state = 'wait'; T.s = TR.s0; T.v = 0; T.gone = [null, null, null]; T.warn = -1; T.warnT = 0; T.next = 2; T.aboardT = 0; T.thump = 0; };

  const world = {
    plants, bugs, water, checkpoints, hints, ground, goal: door.flowers[0], secrets,
    theme: 'house', name: 'THE HOUSE', goalName: 'THE WINDOW BOX', subtitle: 'someone here knows',
    spawn: { x: GARDEN0 + 170, y: turfY(GARDEN0 + 170) - 40 }, killY: KILL, bounds: { x0: GARDEN0, x1: END },
    get viewFloor() { return viewLow; },   // (the garden lies 560 under the sill: the view may go down with it)
    waterAt() { return null; },
    // for the tests, and for whoever reads the state
    out, toaster, vac, vacX, blades, bladeX, train: T, cat, rcat, ball, ballAt, BALL, drops, child, other, TR, TOASTER, FAN, CAT, STEAM, TAIL, HANG, PLAT, PE, FLOOR, DK0, DESK, END, trackY, carAt, onTrack, mainCh,
    liftAt(x, y, t) {
      if (x < STEAM.x0 || x > STEAM.x1 || y > STEAM.y + 20 || y < STEAM.top) return 0;
      return 1500 * min(1, (x - STEAM.x0) / 30, (STEAM.x1 - x) / 30) * min(1, (y - STEAM.top) / 140) * (0.92 + 0.08 * sin(t * 3));
    },

    update(dt, t, m, fx, inp) {
      const alive = m.state !== 'dead', x = m.pos.x, y = m.pos.y;
      if (x < 0) out.update(dt, t, m, fx, inp);
      const onMain = alive && m.state === 'ground' && !!m.surf && m.surf.ch === mainCh;
      // ---- what is underfoot: the bannister is a slide, the record turns, the rug is deep
      if (mainCh) {
        const slide = onMain && x > SL0 + 6 && x < SL1, rec = onMain && x >= SL1 && x < REC1 - 4, rug = onMain && x > PE && x < DK0 && y > FLOOR - 120;
        mainCh.belt = slide ? 470 : rec ? 300 : 0; mainCh.ice = slide ? 0.3 : false; mainCh.sticky = rug ? 0.45 : 1;
        // (and a jump from the rug's deep pile goes up, but not far: your feet were in it)
        if (rugT > 0 && m.state === 'air' && m.airT <= dt * 1.5 && m.vel.y < 0) { rugHop = 0.6; rugT = 0; if (fx) fx.burst(x, y, 4, [PINK, CREAM], 60); }
        rugT = rug ? 0.1 : max(0, rugT - dt);
        if (rugHop > 0) { rugHop = m.state === 'air' ? rugHop - dt : 0; m.vel.x = clamp(m.vel.x, -150, 150); }
      }
      // ---- the tap: a drop gathers, falls, and pushes what it lands on
      const D = drops; D.t += dt;
      if (D.y === null && D.t >= TAP.P) { D.t = 0; D.y = TAP.y; D.vy = 0; D.n++; }
      if (D.y !== null) {
        D.vy += 1500 * dt; D.y += D.vy * dt;
        if (alive && abs(x - TAP.x) < 30 && D.y > y - 62 && D.y < y + 6) {
          if (m.state === 'air') m.vel.y = max(m.vel.y, 0) + 430; else if (m.state === 'ground') m.gs *= 0.25;
          D.pushes++; D.y = null; if (fx) { fx.splash(TAP.x, y - 30); fx.sfx('puff'); }
        } else if (D.y >= 8) { D.y = null; if (fx && abs(x - TAP.x) < 900) { fx.burst(TAP.x, 6, 5, ['#bfeaff', '#ffffff'], 120); fx.sfx('step'); } }
      }
      // ---- the toaster: it counts, glows, and pops
      const O = TOASTER, to = toaster; to.u += dt / O.P; to.since += dt;
      if (to.u >= 1) {
        to.u -= 1; to.since = 0; to.pops++;
        if (alive && on(m, to.pl)) { m.leaveSurface(); m.vel.x = O.vx; m.vel.y = -O.pop; m.glideT = 1; to.threw = (to.threw || 0) + 1; if (fx) { fx.ring(O.x, O.y, SUN, 120); fx.burst(O.x, O.y, 10, [SUN, '#ffffff'], 220); } }
        if (fx && abs(x - O.x) < 1100) { fx.sfx('rebound', 700); if (abs(x - O.x) < 400) fx.shake(3); }
      }
      // ---- the ball: whoever stands in its way is knocked back down a step or two (no harm)
      ball.cool = max(0, ball.cool - dt);
      const bp = ballAt(t);
      if (bp && alive && ball.cool <= 0 && abs(x - bp.x) < BALL.r + 18 && y - 30 > bp.y - BALL.r - 10 && y - 30 < bp.y + BALL.r + 34) {
        if (m.state === 'ground') m.leaveSurface(); m.vel.x = -300; m.vel.y = -300; ball.knocks++; ball.cool = 0.8;
        if (fx) { fx.sfx('rebound', 500); fx.ring(bp.x, bp.y, RED, 70); }
      }
      // ---- the fan blows down under itself: anything in the air there is pressed toward the table
      if (alive && m.state === 'air' && abs(x - FAN.x) < 400 && y > FAN.y + 40 && y < TABLE[2] - 30) m.vel.y += 520 * dt * (1 - abs(x - FAN.x) / 400);

      // ---- THE CAT. On the open floor, moving, it marks where you are GOING (it leads, as a
      // cat does): a glow there, a line from its eye; then the paw comes down. Stop short, turn,
      // or leap past it. Still, or up off the floor, or on the vacuum, it only watches.
      // Two of it: the kitchen's, under the table; and the child's room's, on the bed
      const onVac = on(m, vac), riding = alive && trainPl.some(pl => on(m, pl));
      const stepCat = (C, Z, open, safe) => {
        const dx = x - (C.px ?? x); C.px = x; C.t += dt;
        C.vx = open && abs(dx) < 30 ? clamp(C.vx + (dx / max(dt, 1e-3) - C.vx) * min(1, dt * 6), -420, 420) : 0;
        const moving = open && abs(dx) > 45 * dt;
        if (C.state === 'watch') {
          C.heat = moving ? C.heat + dt : max(0, C.heat - dt * 1.5);
          if (C.heat > Z.heat) { C.state = 'warn'; C.t = 0; C.tx = clamp(x + C.vx * Z.warn * Z.lead, Z.x0 + 30, Z.x1 - 30); if (fx) fx.sfx('snarl'); }
        } else if (C.state === 'warn') {
          if (C.t >= Z.warn) {
            C.state = 'down'; C.t = 0; C.pounces++;
            if (fx) { fx.sfx('impact'); fx.shake(7); fx.burst(C.tx, Z.fy, 10, [CREAM, '#ffb060'], 200); }
            if (alive && !safe && abs(x - C.tx) < Z.r && y > Z.fy - 150) {
              C.hits++;
              // the kitchen's cat hurts; the room's only bats you back the way you came (the low way is slow, not deadly)
              // (the room's has you: the first time, it carries you back up to the station, where the train is;
              // after that it only bats you back the way you came. The rug is the slow way, and never stuck)
              if (Z.bat && !C.caught) { C.caught = 1; if (fx) { fx.text(x, y - 120, 'CAUGHT · BACK TO THE TRAIN', '#ffb060', 20); fx.sfx('snarl'); } m.die('cat'); }
              else if (Z.bat) { if (m.state === 'ground') m.leaveSurface(); m.vel.x = (x < C.tx ? -1 : 1) * 460; m.vel.y = -330; m.invuln = max(m.invuln || 0, 0.4); }
              else m.hurt(C.tx + (x < C.tx ? 40 : -40), Z.fy + 40, 'cat');
            }
          }
        } else if (C.state === 'down') { if (C.t > 0.45) { C.state = 'rest'; C.t = 0; } }
        else if (C.t > Z.rest) { C.state = 'watch'; C.heat = 0; }
      };
      const C = cat;
      stepCat(C, CAT, alive && !onVac && x > CAT.x0 && x < CAT.x1 && y > -230 && (m.state === 'ground' || m.state === 'air'), onVac);
      // (its eyes: on you; when you are on the vacuum, on anything else)
      const ex = clamp((x - CAT.hx) / 600, -1, 1), ey = clamp((y - CAT.hy) / 400, -1, 1);
      C.lx += ((onVac ? -ex : ex) - C.lx) * min(1, dt * 5); C.ly += (ey - C.ly) * min(1, dt * 5);
      C.blink = (t % 5.3) < 0.14 ? 1 : 0;

      // ---- THE TOY TRAIN
      const aboard = riding;
      T.aboardT = aboard ? T.aboardT + dt : T.offT > 1 ? 0 : T.aboardT; T.offT = aboard ? 0 : T.offT + dt;
      T.thump = max(0, T.thump - dt);
      for (const g of T.gone) if (g) g.t += dt;
      // the platform's end: walked straight on onto the last wagon (walking does not pass from one deck to another by itself)
      if (T.state === 'wait' && onMain && inp && inp.stick.x > 0.3 && x > PLAT - 14 && x < PLAT + 4 && y < ROOM - 30) { m.leaveSurface(); m.pos.x = PLAT + 16; m.pos.y = y - 4; m.vel.x = max(m.vel.x, 120); m.vel.y = 0; }
      if (T.state === 'wait') {
        if (T.aboardT > 0.15) { T.state = 'go'; T.runs++; T.tailT = 0; if (fx) { fx.sfx('whistle'); fx.shake(3); } }
      } else if (T.state === 'go') {
        // downhill it runs, uphill it labours; it brakes into the desk
        const brake = T.s > TR.end - 200, want = TR.V * (1 + 0.6 * sin(trackA(T.s)));
        T.v = brake ? max(40, min(T.v, (TR.end - T.s) * 2.6)) : T.v + clamp(want - T.v, -380 * dt, 520 * dt);
        T.s = min(TR.end, T.s + T.v * dt);
        // the tail across the line, and the toys hung down to it: on your feet as one goes by, and it sweeps you off
        for (const h of [TAIL, ...HANG]) if (riding && m.state === 'ground' && abs(m.pos.x - h.x) < 40 && (h !== TAIL || (rcat.pose === 'bed' && abs(rcat.x - CATBED.x) < 40))) {
          m.leaveSurface(); m.vel.x = -140; m.vel.y = -240; T.tailed++; T.tailT = 0.6;
          if (fx) { fx.sfx('impact'); fx.shake(5); fx.ring(h.x, m.pos.y - 30, '#ffb060', 110); }
        }
        T.tailT = max(0, T.tailT - dt);
        // the paw: the last wagon left, warned (a glow on it, the paw over it), then swatted
        if (T.warn < 0 && T.next >= 0 && T.s >= TR.at[2 - T.next]) { T.warn = T.next; T.warnT = 0; if (fx && abs(x - T.s) < 1400) fx.sfx('snarl'); }
        if (T.warn >= 0) {
          T.warnT += dt;
          if (T.warnT >= TR.warn) {
            const k = T.warn, c = carAt(k), pl = T.cars[k];
            if (alive && on(m, pl)) { m.hurt(c.x + 50, c.y + 60, 'cat'); if (on(m, pl)) { m.leaveSurface(); m.vel.x = -260; m.vel.y = -420; } T.knocked = (T.knocked || 0) + 1; }
            T.gone[k] = { t: 0, x: c.x, y: c.y }; T.swats++; T.warn = -1; T.next = k - 1; T.thump = 0.5;
            if (fx) { fx.sfx('impact'); fx.shake(8); fx.burst(c.x, c.y, 14, TOY, 300); fx.ring(c.x, c.y, '#ffb060', 150); }
          }
        }
        // its smoke
        T.puff -= dt; if (T.puff <= 0 && fx) { T.puff = 0.1; const e = onTrack(T.s + 44, TR.eh + 20); puffs.push([e.x, e.y, 0]); if (puffs.length > 12) puffs.shift(); }
        if (T.s >= TR.end) { T.state = 'end'; T.v = 0; if (fx && aboard) { fx.sfx('checkpoint'); fx.text(T.s, DESK - 330, 'ALL CHANGE', SUN, 18); } }
      }
      for (const p of puffs) p[2] += dt;
      // left behind (a fall, a swat, a retry): back at its station, whole, for whoever comes back up to it
      if (T.state !== 'wait' && T.offT > 2.5 && (!alive || (x < PE && y < ROOM + 60)) && abs(x - T.s) > 500) resetTrain();

      // ---- the child's room's cat: on the bed with its tail up across the line; when the train
      // has gone by, it comes down and runs after it, swatting the wagons; and anyone on the rug
      // it stalks, and pounces where they are going
      const R2 = rcat, onRug = alive && x > PE && x < DK0 && y > FLOOR - 400 && !(x > PIERS[0][1] && x < PIERS[1][0] && y > FLOOR - 60);   // (under the bed, between the blocks, by the shoebox: out of its sight)
      R2.pose = T.state === 'go' && T.s > TAIL.x + TR.gap * 3 + 100 ? 'chase' : onRug ? 'stalk' : 'bed';
      stepCat(R2, ROOMCAT, onRug && (m.state === 'ground' || m.state === 'air'), false);
      const want = R2.pose === 'bed' ? [CATBED.x, CATBED.y]
        : R2.pose === 'chase' ? [(T.warn >= 0 ? carAt(T.warn).x : T.s - TR.gap * 2) - 300, CHASEY]
        : [R2.state === 'warn' || R2.state === 'down' ? R2.tx - 290 : x - 420, FLOOR - 390];
      want[0] = clamp(want[0], R2.pose === 'chase' ? TUNNEL[1] + 260 : PE + 150, DK0 - 150);
      const sp = R2.pose === 'chase' ? 900 : 420;
      R2.x += clamp(want[0] - R2.x, -sp * dt, sp * dt); R2.y += (want[1] - R2.y) * min(1, dt * 5);
      const tx2 = R2.pose === 'chase' ? T.s - 200 : x, ty2 = R2.pose === 'chase' ? -1760 : y;
      R2.lx += (clamp((tx2 - R2.x) / 500, -1, 1) - R2.lx) * min(1, dt * 5); R2.ly += (clamp((ty2 - R2.y) / 300, -1, 1) - R2.ly) * min(1, dt * 5);
      R2.blink = (t % 4.7) < 0.14 ? 1 : 0;
      // ---- the other mantis: seen once, from the sill, leaving
      if (other.t < 0 && alive && fx && x > 380) other.t = 0;
      if (other.t >= 0 && other.t < 20) other.t += dt;
      // ---- the child: looks at you, and opens the window
      const ch = child;
      if (alive && x > 12120 + DX - 400 && y < DESK + 60) ch.seenT += dt;
      ch.win = clamp(ch.win + (alive && x > 12200 + DX - 300 && y < DESK + 60 ? dt / 1.6 : 0), 0, 1);
      if (fx && ch.win > 0 && !ch.said) { ch.said = true; fx.sfx('release', 300); }
      ch.lx += (clamp((x - 11900 - DX) / 400, -1, 1) - ch.lx) * min(1, dt * 4); ch.ly += (clamp((y + 1990) / 260, -1, 1) - ch.ly) * min(1, dt * 4);
      ch.blink = (t % 4.1) < 0.13 ? 1 : 0;
    },
    music(m) {
      if (T.state === 'go' && (T.offT < 3 || abs(m.pos.x - T.s) < 700)) return 'train';
      if (m.pos.x > DROP - 120 && m.pos.x < ST1 + 100 && m.pos.y > -640) return 'cat';
      if (m.pos.x > PE && m.pos.x < DK0 && m.pos.y > FLOOR - 400) return 'cat';
      return null;
    },
    frame(m) {
      const { x, y } = m.pos;
      viewLow = 240 + 520 * max(0, min(1, (-440 - x) / 1000));
      if (x < WALL - 40) return { zoom: x < -4000 ? 0.76 : 0.72 };
      // on the train: room ahead, to see the tail, the paw and the climb coming
      if (T.state === 'go' && T.offT < 2) return { zoom: 0.62, ax: x + 560, ay: y - 80, k: 0.7 };
      if (x > DROP - 150 && x < ST1 + 200 && y > -1000) return { zoom: 0.74 };
      // down on the rug: the cat and the line above both in view
      if (x > PE && x < DK0 && y > FLOOR - 400) return { zoom: 0.74, ax: x + 120, ay: FLOOR - 260, k: 0.4 };
      if (x > 13300 && y < DESK + 40) return { zoom: 0.8, ax: max(x, 13640) + 60, ay: -2110, k: 0.5 };
      if (x > DK0 - 100) return { zoom: 0.8 };
      return null;
    },

    /* ------------------------------------------------------------ what it draws */
    drawBack(R, G, v) {
      const ctx = R.ctx, t = R.t, m = G.m || { pos: { x: 0, y: 0 } };
      drawGardenBack(R, v, out);
      // -- the kitchen window over the sill and the sink: the garden beyond, the sun in it
      if (seen(v, -450, 1420)) {
        const wall = P2(); rect(wall, -420, -900, 1820, 900);
        const panes = [[-300, 330], [80, 330], [460, 330], [840, 330]];
        for (const [px, pw] of panes) round(wall, px, -700, pw, 610, 16);
        fillA(ctx, wall, '#2a1a22', 0.9, 'evenodd');
        ctx.globalCompositeOperation = 'lighter';
        for (const [px, pw] of panes) { const s = poly([[px + 20, -690], [px + pw - 20, -690], [px + pw + 150, 0], [px + 110, 0]]); ctx.fillStyle = 'rgba(255,214,150,0.04)'; ctx.fill(s); }
        ctx.globalCompositeOperation = 'source-over';
        const fr = P2(); for (const [px, pw] of panes) { round(fr, px, -700, pw, 610, 16); line(fr, px + pw / 2, -700, px + pw / 2, -90); line(fr, px, -400, px + pw, -400); }
        line(fr, -420, -70, 1400, -70);
        soft(ctx, fr, CREAM, 2, 0.4);
        // a curtain, either end
        const cu = P2(); for (const [cx, d] of [[-360, 1], [1250, -1]]) for (let q = 0; q < 5; q++) { const a = cx + d * q * 24; line(cu, a, -800, a + sin(t * 0.6 + q) * 3, -400, a - d * 6, -100); }
        soft(ctx, cu, PINK, 2.4, 0.22);
        // the other mantis, by its flower, in the garden beyond the glass
        const o = other, u = o.t < 0 ? 0 : o.t, gone = ss((u - 2.4) / 1.1), shut = ss((u - 3.5) / 1.2);
        const gw = P2(); line(gw, o.x - 60, o.y, o.x + 90, o.y); line(gw, o.x - 50, o.y, o.x - 40, o.y + 50, o.x + 70, o.y + 50, o.x + 80, o.y); soft(ctx, gw, '#ff9a5e', 1.3, 0.4);
        const fx0 = o.x + 46, fy0 = o.y - 64;
        const st = P2(); line(st, fx0, o.y, fx0 - 3, o.y - 30, fx0, fy0); soft(ctx, st, '#9adf6a', 1.4, 0.6 * (1 - 0.5 * shut));
        flowerFig(ctx, fx0, fy0, 22, 1 - shut, PINK, t);
        if (gone < 1) { const stp = ss((u - 2) / 1.2); drawOther(ctx, o.x - 22 + stp * 58, o.y - stp * 34, 0.8 * (1 - 0.6 * gone), 1 - 2 * ss((u - 0.2) / 0.5) + 2 * ss((u - 1.6) / 0.5), gone); }
        // the tap, over the sink; its drop
        const tp = P2(), ty = TAP.y - 4; tp.moveTo(1142, -2); tp.lineTo(1142, ty - 20); tp.quadraticCurveTo(1142, ty - 96, 1066, ty - 96); tp.lineTo(TAP.x + 40, ty - 96); tp.quadraticCurveTo(TAP.x - 16, ty - 96, TAP.x - 16, ty); tp.lineTo(TAP.x + 16, ty); tp.quadraticCurveTo(TAP.x + 16, ty - 66, TAP.x + 44, ty - 66); tp.lineTo(1066, ty - 66); tp.quadraticCurveTo(1112, ty - 66, 1112, ty - 20); tp.lineTo(1112, -2); tp.closePath();
        round(tp, 1096, -40, 62, 16, 7);
        thing(ctx, tp, STEEL, 1.8, 0.75, '#182428');
        const D = drops, dp = P2(), gather = D.y === null ? min(1, D.t / TAP.P) : 0, dy = D.y === null ? TAP.y + 2 + gather * 8 : D.y, dr = D.y === null ? 2 + 6 * gather : 8;
        dp.moveTo(TAP.x, dy - dr * 1.7); dp.quadraticCurveTo(TAP.x + dr * 1.2, dy, TAP.x, dy + dr); dp.quadraticCurveTo(TAP.x - dr * 1.2, dy, TAP.x, dy - dr * 1.7);
        fillA(ctx, dp, '#9fe4ff', 0.5); glow(ctx, dp, '#9fe4ff', '#ffffff', 1, 0.9);
        // the sink's rim, a sponge, a bowl
        const sk = P2(); line(sk, SINK.x0 - 20, -6, SINK.x0 - 20, -22, SINK.x1 + 20, -22, SINK.x1 + 20, -6); soft(ctx, sk, STEEL, 1.4, 0.3);
      }
      // -- the counter: tiles behind it, and what stands on it
      if (seen(v, 1380, DROP + 20)) {
        const tl = P2(); for (let x = 1400; x < DROP; x += 140) if (seen(v, x - 10, x + 150)) for (let y = -1380; y < -300; y += 140) if ((floor(x / 140) + floor(y / 140)) % 2 === 0) rect(tl, x + 6, y + 6, 128, 128);
        fillA(ctx, tl, '#ffd9a0', 0.035);
        // the toaster: red, two slots, a lever; it glows before it pops, and the toast flies
        if (seen(v, 1560, 1900)) {
          const O = TOASTER, u = toaster.u, hot = ss((u - (1 - O.warn / O.P)) / (O.warn / O.P)), fly = toaster.since < 0.8 ? sin(toaster.since / 0.8 * PI) * 170 : 0;
          const bd = P2(); round(bd, O.x - 96, O.y + 8, 192, 132, 26); const sl = P2(); for (const d of [-44, 16]) round(sl, O.x + d, O.y + 2, 30, 12, 5);
          for (const d of [-44, 16]) { const ts = P2(); round(ts, O.x + d + 2, O.y - 26 - fly + hot * 5 * sin(t * 40), 26, 44, 8); thing(ctx, ts, '#ffc070', 1.4, 0.8, '#5a3410', 1); }
          thing(ctx, bd, RED, 2, 0.85, '#3a0e0c', 1);
          if (hot > 0) { ctx.globalCompositeOperation = 'lighter'; const g = P2(); round(g, O.x - 70, O.y - 8, 140, 30, 12); fillA(ctx, g, '#ffb040', 0.5 * hot * (0.8 + 0.2 * sin(t * 30))); glow(ctx, sl, '#ffd060', '#ffffff', 2, hot); ctx.globalCompositeOperation = 'source-over'; }
          soft(ctx, sl, hot > 0.1 ? '#ffd060' : '#ff9a8a', 1.4, 0.8);
          const lv = P2(); round(lv, O.x + 96, O.y + 40 + (1 - (toaster.since < 0.4 ? 1 : 0)) * 46 * (1 - hot * 0.2), 16, 12, 4); line(lv, O.x - 70, O.y + 118, O.x + 70, O.y + 118); soft(ctx, lv, CREAM, 1.5, 0.7);
          // a dial of dots: how long till it pops
          const dl = P2(); for (let q = 0; q < 6; q++) if (q / 6 <= u) circ(dl, O.x - 60 + q * 14, O.y + 96, 3); fillA(ctx, dl, SUN, 0.9);
        }
        // the shelf's brackets; jars on it
        if (seen(v, SHELF[0] - 20, SHELF[1] + 20)) { const b = P2(); for (const x of [SHELF[0] + 40, SHELF[1] - 40]) line(b, x, SHELF[2] + 30, x, SHELF[2] + 90, x + 40, SHELF[2] + 30); soft(ctx, b, WOOD, 2, 0.4); const j = P2(); for (const [x, w, h] of [[2190, 44, 70], [2246, 36, 52]]) { round(j, x, SHELF[2] - h, w, h, 8); rect(j, x + 4, SHELF[2] - h - 8, w - 8, 8); } thing(ctx, j, MINT, 1.3, 0.5, '#0c2a26', 0.5); }
        // the knife block: a slanted block, handles out of it
        if (seen(v, BLOCK[0] - 60, BLOCK[1] + 60)) {
          const kb = poly([[2548, -600], [2590, -786], [2690, -786], [2700, -600]]); thing(ctx, kb, WOOD, 1.8, 0.7, '#2a1608');
          const hd = P2(); for (let q = 0; q < 3; q++) { const x = 2600 + q * 30; round(hd, x - 9, -790 - 70 - (q % 2) * 16, 18, 70 + (q % 2) * 16, 6); } thing(ctx, hd, CREAM, 1.3, 0.6, '#161012');
        }
        // the kettle: a mint body, a spout, and its steam
        if (seen(v, 2800, 3250)) {
          const kt = P2(); kt.moveTo(2862, -600); kt.quadraticCurveTo(2840, -760, 2884, -826); kt.lineTo(3016, -826); kt.quadraticCurveTo(3060, -760, 3040, -600); kt.closePath();
          const sp = P2(); line(sp, 3036, -700, 3090, -790, 3108, -842, 3076, -846, 3050, -790); const hl = P2(); hl.moveTo(2890, -826); hl.quadraticCurveTo(2950, -930, 3010, -826); circ(hl, 2950, -838, 9);
          thing(ctx, kt, MINT, 2, 0.8, '#0c2a26', 1); soft(ctx, sp, MINT, 5, 0.5); soft(ctx, hl, CREAM, 3, 0.5);
          const lt = P2(); circ(lt, 2890, -640, 5); fillA(ctx, lt, RED, 0.6 + 0.4 * sin(t * 5));
          // the steam: wisps going up the column
          ctx.globalCompositeOperation = 'lighter';
          const sx = (STEAM.x0 + STEAM.x1) / 2, H = STEAM.y - STEAM.top;
          for (let q = 0; q < 7; q++) { const u = (t * 0.32 + q / 7) % 1, yy = STEAM.y - u * H, w = P2(), wd = 20 + u * 46, ox = sin(t * 1.3 + q * 2.1 + u * 5) * (10 + 26 * u); w.moveTo(sx + ox - wd, yy); w.quadraticCurveTo(sx + ox, yy - 30, sx + ox + wd, yy - 6); soft(ctx, w, '#e8fbff', 5 + 9 * u, 0.2 * sin(u * PI)); }
          const col = P2(); line(col, STEAM.x0, STEAM.y, STEAM.x0 - 20, STEAM.top); line(col, STEAM.x1, STEAM.y, STEAM.x1 + 20, STEAM.top); soft(ctx, col, '#e8fbff', 1, 0.1);
          ctx.globalCompositeOperation = 'source-over';
        }
        // the pan rack: a rail on chains, pans hanging
        if (seen(v, RACK[0] - 60, RACK[1] + 60)) {
          const rl = P2(); for (const x of [RACK[0] + 30, RACK[1] - 30]) line(rl, x, RACK[2], x, -1500); soft(ctx, rl, STEEL, 1.4, 0.35);
          for (const [x, r, hue] of [[3320, 46, '#ff9a5e'], [3450, 60, STEEL], [3580, 40, '#ff9a5e']]) { const sw = sin(t * 0.9 + x) * 0.03, pn = P2(); ctx.save(); ctx.translate(x, RACK[2] + 24); ctx.rotate(sw); line(pn, 0, 0, 0, 80); circ(pn, 0, 80 + r, r); circ(pn, 0, 80 + r, r * 0.74); thing(ctx, pn, hue, 1.6, 0.6, '#1a1414', 1); ctx.restore(); }
        }
        // the bread bin and tins under the last steps; the fruit bowl
        if (seen(v, 3680, 4040)) {
          for (const [x, y, r] of [[3870, -1010, 50], [3790, -985, 44], [3950, -982, 42]]) { const fr = P2(); circ(fr, x, y, r); thing(ctx, fr, '#ffb040', 1.5, 0.7, '#3a2408', 1); }   // (one at a time, the back one first: each hides what is behind it)
          const bn = P2(); bn.moveTo(3760, -1010); bn.quadraticCurveTo(3850, -1120, 3990, -1040); bn.quadraticCurveTo(3860, -1076, 3760, -1010); thing(ctx, bn, YEL, 1.5, 0.8, '#3a3008', 1);
          const bw = P2(); bw.moveTo(3716, -996); bw.quadraticCurveTo(3740, -906, 3830, -902); bw.lineTo(3900, -902); bw.quadraticCurveTo(3996, -906, 4020, -996); bw.closePath(); thing(ctx, bw, BLUE, 2, 0.8, '#0c1a2c', 1);
        }
      }
      // -- the fridge at the counter's end, and on it: MY FREND
      if (seen(v, DROP, 4760)) {
        const fg = P2(); round(fg, DROP + 14, -1170, 520, 1170, 30); thing(ctx, fg, CREAM, 2, 0.4, '#241a1c', 1);
        const dv = P2(); line(dv, DROP + 14, -800, DROP + 534, -800); round(dv, DROP + 44, -760, 16, 260, 8); round(dv, DROP + 44, -1060, 16, 220, 8); soft(ctx, dv, CREAM, 1.6, 0.4);
        ctx.save(); ctx.translate(4400, -300); ctx.rotate(-0.05); crayon(ctx, 200, 250, 0, 'MY FREND');
        const mg = P2(); circ(mg, 0, -116, 9); fillA(ctx, mg, RED, 0.9); glow(ctx, mg, RED, '#ffffff', 1, 0.7); ctx.restore();
        // a shopping list, a magnet
        ctx.save(); ctx.translate(4350, -640); ctx.rotate(0.06); const nt = P2(); rect(nt, -40, -55, 80, 110); fillA(ctx, nt, '#fff4dc', 0.1); soft(ctx, nt, CREAM, 1, 0.4); const wr = P2(); for (let q = 0; q < 5; q++) line(wr, -28, -34 + q * 18, 10 + (q * 13 % 20), -34 + q * 18); soft(ctx, wr, CREAM, 1.2, 0.3); ctx.restore();
      }
      // -- the floor: tiles; the table and the chair; the cat under the table; the fan over it
      if (seen(v, DROP, ST2 + 100)) {
        const tl = P2(); for (let x = DROP; x < ST1; x += 150) line(tl, x, 0, x + 60, 60); soft(ctx, tl, CREAM, 1, 0.12);
        // the cat: a great dark shape under the table, its eyes on you
        const C = cat, alert = C.state === 'warn' ? 1 : C.state === 'down' ? 0.6 : min(1, C.heat / CAT.heat) * 0.5;
        const bd = P2(); bd.moveTo(CAT.hx - 150, 0); bd.quadraticCurveTo(CAT.hx - 190, -260, CAT.hx, -300); bd.quadraticCurveTo(CAT.hx + 330, -330, CAT.hx + 380, -120); bd.quadraticCurveTo(CAT.hx + 400, -30, CAT.hx + 330, 0); bd.closePath();
        fillA(ctx, bd, '#140c0a', 1); soft(ctx, bd, '#ffb060', 1.6, 0.35);
        const tw = sin(t * (1.4 + alert * 5)) * (30 + alert * 50), tail = P2(); tail.moveTo(CAT.hx + 360, -60); tail.bezierCurveTo(CAT.hx + 520, -60, CAT.hx + 500 + tw, -260, CAT.hx + 570 + tw, -330); soft(ctx, tail, '#140c0a', 34, 1); soft(ctx, tail, '#ffb060', 1.6, 0.35);
        catFace(ctx, CAT.hx, CAT.hy - alert * 14, 150, C.lx, C.ly, 1 - alert * 0.75, C.blink);
        // the table: a top (the ledge), an apron, two legs; a cloth's edge
        const tb = P2(); rect(tb, TABLE[0] + 20, TABLE[2] + 30, TABLE[1] - TABLE[0] - 40, 44); for (const x of [TABLE[0] + 40, TABLE[1] - 74]) rect(tb, x, TABLE[2] + 74, 34, -TABLE[2] - 74); thing(ctx, tb, WOOD, 1.8, 0.6, '#2a1608', 1);
        const cl = P2(); for (let x = TABLE[0]; x < TABLE[1]; x += 50) { cl.moveTo(x, TABLE[2] + 6); cl.quadraticCurveTo(x + 25, TABLE[2] + 38, x + 50, TABLE[2] + 6); } soft(ctx, cl, PINK, 1.6, 0.4);
        // on it: a mug, a plate of biscuits
        const mgp = P2(); round(mgp, 5180, TABLE[2] - 92, 70, 92, 10); mgp.moveTo(5250, TABLE[2] - 74); mgp.quadraticCurveTo(5290, TABLE[2] - 50, 5250, TABLE[2] - 26); thing(ctx, mgp, BLUE, 1.6, 0.6, '#0c1a2c', 1);
        // the chair: its legs, the rung, the seat, the back
        const chp = P2(); for (const x of [4506, 4680]) rect(chp, x, -296, 12, 296); rect(chp, 4480, -640, 14, 344); for (const y of [-620, -460]) round(chp, 4476, y - 2, 60, 26, 8); rect(chp, 4500, -300, 190, 16); rect(chp, 4518, -150, 162, 8);
        thing(ctx, chp, WOOD, 1.6, 0.6, '#2a1608', 1);
        // the fan: a rod from the ceiling, a hub, a lamp under it; blades behind the hub when they go away
        const fn = P2(); line(fn, FAN.x, -1700, FAN.x, FAN.y - 20); round(fn, FAN.x - 46, FAN.y - 24, 92, 44, 16); thing(ctx, fn, CREAM, 1.8, 0.6, '#241a1c');
        const lp = P2(); lp.moveTo(FAN.x - 40, FAN.y + 22); lp.quadraticCurveTo(FAN.x, FAN.y + 96, FAN.x + 40, FAN.y + 22); lp.closePath();
        ctx.globalCompositeOperation = 'lighter'; fillA(ctx, lp, '#ffe0a0', 0.5); glow(ctx, lp, SUN, '#ffffff', 1.4, 0.8);
        const cone = poly([[FAN.x - 40, FAN.y + 40], [FAN.x + 40, FAN.y + 40], [FAN.x + 420, TABLE[2]], [FAN.x - 420, TABLE[2]]]); fillA(ctx, cone, '#ffe0a0', 0.035);
        // the air it pushes down: short strokes falling
        const ar = P2(); for (let q = 0; q < 12; q++) { const ax = FAN.x - 330 + q * 60 + sin(q * 7.7) * 20, u = (t * 0.9 + hash(q * 3.1)) % 1, ay = FAN.y + 90 + u * 480; line(ar, ax, ay, ax, ay + 46); } soft(ctx, ar, '#e8fbff', 1.2, 0.12);
        ctx.globalCompositeOperation = 'source-over';
      }
      // -- the stairs: a runner of carpet, coats on their hooks; then the stair of books; the bannister
      if (seen(v, ST1 - 100, REC1 + 100)) {
        // coats along the first flight
        for (let i = 0; i < 4; i++) {
          const cx = ST1 + 190 + i * 250, cy = -100 * floor((cx - ST1) / TR1 + 1) - 560, col = [RED, BLUE, YEL, MINT][i], sw = sin(t * 0.7 + i * 1.9) * 0.025;
          if (!seen(v, cx - 120, cx + 120)) continue;
          ctx.save(); ctx.translate(cx, cy); ctx.rotate(sw);
          const ct = P2(); ct.moveTo(-14, 0); ct.lineTo(-74, 40); ct.lineTo(-96, 250); ct.lineTo(-60, 256); ct.lineTo(-56, 330); ct.lineTo(56, 330); ct.lineTo(60, 256); ct.lineTo(96, 250); ct.lineTo(74, 40); ct.lineTo(14, 0); ct.closePath();
          thing(ctx, ct, col, 1.6, 0.5, '#1c1216', 1); const bt = P2(); line(bt, 0, 20, 0, 330); for (let q = 0; q < 3; q++) circ(bt, 12, 90 + q * 70, 5); soft(ctx, bt, col, 1.2, 0.4);
          const hk = P2(); hk.moveTo(0, 0); hk.quadraticCurveTo(0, -26, 16, -22); circ(hk, 0, -30, 5); soft(ctx, hk, CREAM, 2, 0.5); ctx.restore();
        }
        // the lamp at the stairs' head
        const lx = 7610, ly = -2010; const lm = P2(); line(lm, lx, -2300, lx, ly - 40); lm.moveTo(lx - 50, ly); lm.quadraticCurveTo(lx, ly - 90, lx + 50, ly); lm.closePath();
        ctx.globalCompositeOperation = 'lighter'; fillA(ctx, lm, '#ffe0a0', 0.3); glow(ctx, lm, SUN, '#ffffff', 1.3, 0.7); ctx.globalCompositeOperation = 'source-over';
        const am = P2(); line(am, REC1 + 8, RECY - 60, REC1 - 60, RECY - 20, REC1 - 84, RECY - 2); circ(am, REC1 + 8, RECY - 60, 8); soft(ctx, am, STEEL, 2.4, 0.6);
        // notes off it
        ctx.fillStyle = PINK; ctx.font = '26px serif'; for (let q = 0; q < 3; q++) { const u = (t * 0.35 + q / 3) % 1; ctx.globalAlpha = 0.5 * sin(u * PI); ctx.fillText(q % 2 ? '♪' : '♫', REC1 - 150 + q * 60 + sin(t + q) * 14, RECY - 70 - u * 150); } ctx.globalAlpha = 1;
      }
      // -- the child's room: stars on the wall, the bed, the cat, the line on its blocks, the station
      if (seen(v, REC1, DK0 + 60)) {
        const sp = P2(), sq = P2(); for (const [x, y, r, c] of stars) if (x > v.x0 && x < v.x1) { const p = c < 3 ? sp : sq; for (let k = 0; k < 5; k++) { const a = -PI / 2 + k * TAU / 5, b = a + TAU / 10; p[k ? 'lineTo' : 'moveTo'](x + cos(a) * r, y + sin(a) * r); p.lineTo(x + cos(b) * r * 0.45, y + sin(b) * r * 0.45); } p.closePath(); }
        fillA(ctx, sp, YEL, 0.3 + 0.1 * sin(t * 2)); fillA(ctx, sq, MINT, 0.25 + 0.1 * sin(t * 2 + 2));
        // a skirting board, and the rug's fringe
        const sk = P2(); line(sk, PE, FLOOR - 150, DK0, FLOOR - 150); soft(ctx, sk, CREAM, 1.2, 0.14);
        const rg = P2(); for (let x = max(PE + 40, v.x0 - (v.x0 % 26)); x < min(DK0 - 40, v.x1); x += 26) line(rg, x, FLOOR + 2, x + 6, FLOOR + 16); soft(ctx, rg, PINK, 1.6, 0.4);
        // the bed: legs, a frame, a quilt of squares, a pillow; the dark under it
        if (seen(v, BED[0] - 60, BED[1] + 60)) {
          const [b0, b1] = BED, top = BEDTOP;
          const dk = P2(); rect(dk, b0 + 30, top, b1 - b0 - 60, 330); fillA(ctx, dk, '#0a0608', 0.6);
          const fr = P2(); rect(fr, b0, top - 10, b1 - b0, 44); for (const x of [b0 + 10, b1 - 50]) rect(fr, x, top + 34, 40, 296); rect(fr, b1 - 30, top - 330, 34, 364); rect(fr, b0 - 4, top - 150, 30, 184); thing(ctx, fr, WOOD, 1.8, 0.6, '#2a1608', 1);
          const mt = P2(); round(mt, b0 + 20, top - 130, b1 - b0 - 44, 124, 30); thing(ctx, mt, CREAM, 1.6, 0.45, '#2a1c22', 1);
          ctx.save(); ctx.clip(mt); for (let q = 0; q < 10; q++) { const qx = b0 + 30 + q * 105, qp = P2(); rect(qp, qx, top - 130, 100, 130); fillA(ctx, qp, TOY[q % 6], 0.12); soft(ctx, qp, TOY[q % 6], 1.3, 0.4); } ctx.restore();
          const pw = P2(); round(pw, b1 - 260, top - 190, 210, 80, 36); thing(ctx, pw, CREAM, 1.6, 0.5, '#2a1c22', 1);
          // the shoebox under it, between the blocks: its lid off, paper in it, a light on it
          const bx = BOX.x, by = FLOOR, found = secrets[1].found;
          ctx.globalCompositeOperation = 'lighter'; const gl = P2(); gl.ellipse(bx, by - 40, 80, 50, 0, 0, TAU); fillA(ctx, gl, '#ffe680', 0.07 + 0.04 * sin(t * 2.4)); ctx.globalCompositeOperation = 'source-over';
          const sb = P2(); rect(sb, bx - 62, by - 44, 124, 44); thing(ctx, sb, SUN, 1.6, 0.8, '#2a1c0c', 1);
          const ld = P2(); line(ld, bx + 62, by - 44, bx + 78, by - 108, bx + 86, by - 104, bx + 70, by - 40); soft(ctx, ld, SUN, 1.6, 0.6);
          for (let q = 0; q < 4; q++) { ctx.save(); ctx.translate(bx - 42 + q * 28, by - 62 - (q % 2) * 10 - (found ? 16 : 0)); ctx.rotate(-0.3 + q * 0.2); crayon(ctx, 44, 54, q, null); ctx.restore(); }
        }
        // the cat: lying on the books, up behind the line after the train, or down on the rug
        drawRoomCat(ctx, t);
        // the bridge of blocks: towers of toy blocks from the rug (or the bed) up under the line
        const tower = (x, w, y0, y1, k) => {
          const b = P2(), e = P2(); let q = 0;
          for (let y = y0; y > y1 + 10; y -= 56, q++) { const h = min(56, y - y1), bx = x + (q % 2) * 6; rect(b, bx, y - h, w - 6, h); if (q % 3 === 1) circ(e, bx + (w - 6) / 2, y - h / 2, 9); }
          const col = TOY[k % 6]; fillA(ctx, b, '#1a1418', 1); fillA(ctx, b, col, 0.12); soft(ctx, b, col, 1.5, 0.6); soft(ctx, e, col, 1.2, 0.4);
        };
        let k = 0; for (let x = PE + 70; x < DK0 - 120; x += 230) {
          k++; if (x > TUNNEL[0] - 90 && x < TUNNEL[1] + 10) continue;
          const onBed = x > BED[0] + 20 && x < BED[1] - 80;
          if (seen(v, x - 10, x + 90)) tower(x, 76, onBed ? BEDTOP - 130 : FLOOR, trackY(x + 38) + 12, k);
        }
        // the tunnel's back: books standing on the bed, the line through them
        if (seen(v, TUNNEL[0] - 40, TUNNEL[1] + 40)) {
          const [a, b] = TUNNEL, ty = trackY(a);
          for (let x = a, i = 0; x < b; i++) {
            const w = 38 + (i * 17 % 26), h = 470 + (i * 29 % 50), col = TOY[(i * 5 + 1) % 6], bk = P2(); rect(bk, x, BEDTOP - 130 - h, w - 3, h);
            if (seen(v, x, x + w)) { thing(ctx, bk, col, 1.4, 0.55, '#160f12', 1); const sp2 = P2(); line(sp2, x + 8, BEDTOP - 130 - h + 16, x + w - 11, BEDTOP - 130 - h + 16); line(sp2, x + 8, BEDTOP - 130 - h + 28, x + w - 11, BEDTOP - 130 - h + 28); soft(ctx, sp2, col, 1.2, 0.5); }
            x += w;
          }
          // the hole through them: dark, the line running in
          const hole = P2(); hole.moveTo(a, ty + 4); hole.lineTo(a, ty - 170); hole.quadraticCurveTo((a + b) / 2, ty - 220, b, ty - 170); hole.lineTo(b, ty + 4); hole.closePath(); fillA(ctx, hole, '#07040a', 1);
        }
        // the track: two rails and sleepers, on the chest and up over the blocks
        const x0 = max(8440, v.x0), x1 = min(TR.end + 150, v.x1);
        if (x1 > x0) {
          const rail = P2(), slp = P2(), dk = P2(); let first = true;
          for (let x = x0; x <= x1 + 20; x += 20) { const y = trackY(x) - 6; first ? rail.moveTo(x, y) : rail.lineTo(x, y); first = false; }
          for (let x = x0 - (x0 % 40); x <= x1; x += 40) { const y = trackY(x); line(slp, x, y - 1, x + 14, y - 1); }
          first = true; for (let x = max(x0, PE); x <= x1 + 20; x += 20) { const y = trackY(x) + 10; first ? dk.moveTo(x, y) : dk.lineTo(x, y); first = false; }
          soft(ctx, dk, '#1a1418', 14, 1); soft(ctx, dk, BLUE, 2, 0.5);
          soft(ctx, slp, WOOD, 5, 0.6); glow(ctx, rail, STEEL, '#ffffff', 1.5, 0.85);
        }
        // the station: a platform sign, a signal that goes green when it is ready
        if (seen(v, 8380, PE + 60)) {
          const sg = P2(); line(sg, 8470, ROOM, 8470, ROOM - 100); round(sg, 8408, ROOM - 146, 124, 46, 10); thing(ctx, sg, YEL, 1.6, 0.6, '#2a2408', 1);
          ctx.fillStyle = YEL; ctx.globalAlpha = 0.9; ctx.font = '700 19px ui-rounded, "Arial Rounded MT Bold", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('STATION', 8470, ROOM - 116); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
          const sx = PE - 40, sl = P2(); line(sl, sx, ROOM, sx, ROOM - 210); round(sl, sx - 18, ROOM - 280, 36, 70, 8); thing(ctx, sl, CREAM, 1.4, 0.5); const li = P2(); circ(li, sx, T.state === 'wait' ? ROOM - 232 : ROOM - 258, 9); fillA(ctx, li, T.state === 'wait' ? RED : GRN, 0.9); glow(ctx, li, T.state === 'wait' ? RED : GRN, '#ffffff', 1, 0.8);
        }
      }
      // -- the desk: books, the jar, a telescope, a lamp; the window, and the child; the line's end
      if (seen(v, DK0 - 100, END + 100)) {
        const ch = child, open = ss(ch.win);
        // the window: the garden's evening in it, a sash that goes up
        const wx0 = 12330 + DX, wx1 = END - 16, wy0 = -2560, wy1 = SILL - 24, wn = P2(); rect(wn, wx0, wy0, wx1 - wx0, wy1 - wy0);
        const g = ctx.createLinearGradient(0, wy0, 0, wy1); g.addColorStop(0, 'rgba(120,170,255,0.30)'); g.addColorStop(0.6, 'rgba(255,190,140,0.34)'); g.addColorStop(1, 'rgba(255,230,160,0.42)');
        // (outside first, solid: the evening garden, so nothing of the room's far wall shows through the glass)
        const ev = ctx.createLinearGradient(0, wy0, 0, wy1); ev.addColorStop(0, '#3a4c86'); ev.addColorStop(0.55, '#b07890'); ev.addColorStop(1, '#f0b880'); ctx.fillStyle = ev; ctx.fill(wn);
        ctx.save(); ctx.clip(wn);
        const gd = P2(); gd.moveTo(wx0, wy1); for (let x = wx0; x <= wx1 + 40; x += 40) gd.lineTo(x, wy1 - 120 - 26 * sin(x * 0.02) - 14 * sin(x * 0.07)); gd.lineTo(wx1 + 40, wy1); gd.closePath(); fillA(ctx, gd, '#1c2418', 1);
        const tr = P2(); tr.moveTo(wx0 + 90, wy1 - 100); tr.lineTo(wx0 + 96, wy1 - 300); tr.lineTo(wx0 + 104, wy1 - 100); circ(tr, wx0 + 96, wy1 - 330, 70); circ(tr, wx0 + 40, wy1 - 290, 50); circ(tr, wx0 + 150, wy1 - 280, 54); fillA(ctx, tr, '#182016', 1);
        const sn = P2(); circ(sn, wx1 - 90, wy1 - 150, 34); fillA(ctx, sn, '#ffe0a0', 0.85);
        ctx.restore();
        ctx.fillStyle = g; ctx.fill(wn); soft(ctx, wn, CREAM, 3, 0.7);
        ctx.globalCompositeOperation = 'lighter'; const ray = poly([[wx0, wy0], [wx1, wy0], [wx1 - 500, DESK], [wx0 - 700, DESK]]); fillA(ctx, ray, '#ffd9a0', 0.05 + 0.03 * open); ctx.globalCompositeOperation = 'source-over';
        const sashY = lerp(wy1, wy0 + 330, open) - 300, sa = P2(); rect(sa, wx0 + 6, sashY, wx1 - wx0 - 12, 300); line(sa, (wx0 + wx1) / 2, sashY, (wx0 + wx1) / 2, sashY + 300); line(sa, wx0 + 6, sashY + 150, wx1 - 6, sashY + 150);
        fillA(ctx, sa, '#bfe6ff', 0.06); soft(ctx, sa, CREAM, 2.2, 0.6);
        const up = P2(); rect(up, wx0 + 6, wy0 + 8, wx1 - wx0 - 12, 310); line(up, (wx0 + wx1) / 2, wy0 + 8, (wx0 + wx1) / 2, wy0 + 318); soft(ctx, up, CREAM, 1.6, 0.4);
        // the window box
        const wb = P2(); wb.moveTo(DESK1 + 10, SILL + 4); wb.lineTo(DESK1 + 26, SILL + 60); wb.lineTo(END - 30, SILL + 60); wb.lineTo(END - 14, SILL + 4); soft(ctx, wb, '#ff9a5e', 1.6, 0.5);
        // THE CHILD, kneeling by the desk: a striped shirt, a round face, eyes that follow you, an arm to the sash
        const cx = 11900 + DX, cy = -1965, bob = sin(t * 1.3) * 4 - open * 10;
        if (seen(v, cx - 360, wx0 + 100)) {
          const ax = wx0 + 40, ay = sashY + 300, arm = P2(), aa = ss(ch.seenT / 0.8); arm.moveTo(cx + 250, cy + 330); arm.quadraticCurveTo(cx + 430, lerp(cy + 240, ay - 60, open), ax, ay + 10);
          if (aa > 0) { soft(ctx, arm, '#2c1a14', 30, aa); soft(ctx, arm, '#ffb890', 1.6, 0.5 * aa); }
          const bdy = P2(); bdy.moveTo(cx - 330, DESK + 20); bdy.quadraticCurveTo(cx - 330, cy + 250, cx - 120, cy + 215 + bob); bdy.lineTo(cx + 120, cy + 215 + bob); bdy.quadraticCurveTo(cx + 330, cy + 250, cx + 330, DESK + 20); bdy.closePath();
          fillA(ctx, bdy, '#1c2a3a', 1); soft(ctx, bdy, BLUE, 1.8, 0.5);
          ctx.save(); ctx.clip(bdy); const stp = P2(); for (let y = cy + 290; y < DESK + 20; y += 70) line(stp, cx - 340, y, cx + 340, y); soft(ctx, stp, BLUE, 16, 0.14); ctx.restore();
          const hd = P2(); hd.ellipse(cx, cy + bob, 205, 222, 0, 0, TAU); fillA(ctx, hd, '#2c1a14', 1); soft(ctx, hd, '#ffb890', 2, 0.6);
          const hr = P2(); hr.moveTo(cx - 206, cy + 20 + bob); hr.quadraticCurveTo(cx - 245, cy - 250 + bob, cx - 10, cy - 246 + bob); hr.quadraticCurveTo(cx + 245, cy - 250 + bob, cx + 206, cy + 20 + bob);
          hr.quadraticCurveTo(cx + 170, cy - 120 + bob, cx + 40, cy - 138 + bob); hr.quadraticCurveTo(cx - 100, cy - 112 + bob, cx - 206, cy + 20 + bob); hr.closePath(); fillA(ctx, hr, '#120a08', 1); soft(ctx, hr, WOOD, 1.8, 0.6);
          const tf = P2(); line(tf, cx + 30, cy - 244 + bob, cx + 62, cy - 296 + bob, cx + 78, cy - 240 + bob); soft(ctx, tf, WOOD, 2, 0.6);
          const ey = P2(), pu = P2(), sh = P2(), br = P2();
          for (const sd of [-1, 1]) {
            const ex = cx + sd * 84, eyy = cy - 6 + bob, ry = 30 * (1 - 0.9 * ch.blink);
            ey.moveTo(ex + 36, eyy); ey.ellipse(ex, eyy, 36, max(2, ry), 0, 0, TAU);
            const px = ex + ch.lx * 14, py = eyy + ch.ly * 9; circ(pu, px, py, min(17, max(2, ry))); circ(sh, px + 6, py - 6, 4.5);
            br.moveTo(ex - 38, eyy - 50 - open * 8); br.quadraticCurveTo(ex, eyy - 66 - open * 12, ex + 38, eyy - 50 - open * 8);
          }
          fillA(ctx, ey, '#fff6e6', 0.95); soft(ctx, ey, '#ffd9b8', 1.6, 0.8); fillA(ctx, pu, '#3a2010', 1); fillA(ctx, sh, '#ffffff', 0.9 * (1 - ch.blink)); soft(ctx, br, WOOD, 3, 0.6);
          const bl = P2(); for (const sd of [-1, 1]) { bl.moveTo(cx + sd * 138 + 26, cy + 62 + bob); bl.ellipse(cx + sd * 138, cy + 62 + bob, 26, 14, 0, 0, TAU); } fillA(ctx, bl, PINK, 0.18 + 0.14 * open);
          const sm = P2(); sm.moveTo(cx - 8, cy + 44 + bob); sm.quadraticCurveTo(cx, cy + 52 + bob, cx + 8, cy + 44 + bob); sm.moveTo(cx - 50, cy + 98 + bob); sm.quadraticCurveTo(cx, cy + 98 + bob + 16 + 30 * open, cx + 50, cy + 98 + bob); soft(ctx, sm, '#ffb890', 3, 0.8);
        }
        // the buffers at the line's end
        if (seen(v, TR.end, TR.end + 200)) { const bf = P2(); rect(bf, TR.end + 96, DESK - 110, 16, 110); line(bf, TR.end + 80, DESK - 96, TR.end + 96, DESK - 96); line(bf, TR.end + 80, DESK - 110, TR.end + 80, DESK - 82); thing(ctx, bf, RED, 1.6, 0.7); }
        // books under the jar's shelf; the jar: glass, its lid beside it, a petal in it
        const bk = P2(); rect(bk, BOOKS[0] + 4, BOOKS[2] + 6, BOOKS[1] - BOOKS[0] - 8, 50); rect(bk, BOOKS[0] - 6, BOOKS[2] + 56, BOOKS[1] - BOOKS[0] + 10, 50); thing(ctx, bk, BLUE, 1.4, 0.6, '#141a28', 1);
        const shf = P2(); line(shf, JAR[0] - 60, JAR[2] + 8, JAR[1] + 20, JAR[2] + 8); line(shf, JAR[0] - 30, JAR[2] + 8, JAR[0] + 10, JAR[2] + 50, JAR[0] + 10, JAR[2] + 8); line(shf, JAR[1] - 10, JAR[2] + 8, JAR[1] - 10, JAR[2] + 50, JAR[1] + 20, JAR[2] + 8); soft(ctx, shf, WOOD, 3, 0.4);
        const jr = P2(); jr.moveTo(JAR[0] + 22, JAR[2] - 150); jr.lineTo(JAR[0] + 22, JAR[2] - 128); jr.quadraticCurveTo(JAR[0] + 2, JAR[2] - 118, JAR[0] + 4, JAR[2] - 90); jr.lineTo(JAR[0] + 4, JAR[2] - 4); jr.lineTo(JAR[1] - 4, JAR[2] - 4); jr.lineTo(JAR[1] - 4, JAR[2] - 90); jr.quadraticCurveTo(JAR[1] - 2, JAR[2] - 118, JAR[1] - 22, JAR[2] - 128); jr.lineTo(JAR[1] - 22, JAR[2] - 150);
        fillA(ctx, jr, '#bfe6ff', 0.06); glow(ctx, jr, '#bfe6ff', '#ffffff', 1.3, 0.6);
        const lid = P2(); ctx.save(); ctx.translate(JAR[0] - 34, JAR[2] - 20); ctx.rotate(-1.0); round(lid, -50, -8, 100, 16, 5); thing(ctx, lid, RED, 1.5, 0.7, '#3a0e0c'); const hl = P2(); for (let q = 0; q < 4; q++) circ(hl, -30 + q * 20, 0, 2.5); fillA(ctx, hl, '#000000', 0.9); soft(ctx, hl, CREAM, 0.8, 0.6); ctx.restore();
        if (!secrets[0].found) { const px = 12070 + DX, py = JAR[2] - 46 + sin(t * 2) * 5, pt = P2(); pt.moveTo(px, py - 22); pt.quadraticCurveTo(px + 20, py - 4, px, py + 22); pt.quadraticCurveTo(px - 20, py - 4, px, py - 22); ctx.globalCompositeOperation = 'lighter'; fillA(ctx, pt, PINK, 0.5); glow(ctx, pt, PINK, '#ffffff', 1.4, 0.8 + 0.2 * sin(t * 3)); ctx.globalCompositeOperation = 'source-over'; }
        // the telescope on its tripod, looking out; the desk lamp
        const ts = P2(); line(ts, 12370 + DX, DESK, 12400 + DX, DESK - 130, 12436 + DX, DESK); line(ts, 12400 + DX, DESK - 130, 12404 + DX, DESK); soft(ctx, ts, STEEL, 2.4, 0.5);
        ctx.save(); ctx.translate(12400 + DX, DESK - 136); ctx.rotate(-0.6); const tu = P2(); round(tu, -90, -15, 150, 30, 8); round(tu, 56, -21, 60, 42, 8); rect(tu, -112, -9, 24, 18); thing(ctx, tu, SUN, 1.8, 0.75, '#2a2008', 1); ctx.restore();
        const dl = P2(); line(dl, 12320 + DX, DESK, 12320 + DX, DESK - 14, 12276 + DX, DESK - 200, 12236 + DX, DESK - 262); dl.moveTo(12200 + DX, DESK - 232); dl.lineTo(12250 + DX, DESK - 290); dl.lineTo(12276 + DX, DESK - 262); dl.closePath(); soft(ctx, dl, RED, 2.4, 0.6);
      }
    },

    drawMid(R, G, v) {
      const ctx = R.ctx, t = R.t;
      drawGardenMid(R, v, out);
      // -- the sink, under the chopping board laid across it: its basin, the water in it, the board
      if (seen(v, SINK.x0 - 60, SINK.x1 + 60)) {
        const bs = P2(); bs.moveTo(SINK.x0, 12); bs.lineTo(SINK.x0 + 14, 150); bs.lineTo(SINK.x1 - 14, 150); bs.lineTo(SINK.x1, 12); bs.closePath(); thing(ctx, bs, STEEL, 1.6, 0.55, '#121c22', 1);
        const wt = P2(); wt.moveTo(SINK.x0 + 5, SINK.y); wt.lineTo(SINK.x0 + 14, 148); wt.lineTo(SINK.x1 - 14, 148); wt.lineTo(SINK.x1 - 5, SINK.y); wt.closePath(); fillA(ctx, wt, '#1c4a66', 0.75);
        const ws = P2(); line(ws, SINK.x0 + 6, SINK.y, SINK.x1 - 6, SINK.y); for (let q = 0; q < 4; q++) { const gx = SINK.x0 + 60 + ((t * 30 + q * 137) % (SINK.x1 - SINK.x0 - 120)); line(ws, gx, SINK.y + 16, gx + 40, SINK.y + 16); } soft(ctx, ws, '#9fe4ff', 1.4, 0.6);
        const bd = P2(); round(bd, SINK.x0 - 30, 0, SINK.x1 - SINK.x0 + 60, 16, 5); thing(ctx, bd, WOOD, 1.6, 0.8, '#3a2410', 1);
        const cuts = P2(); for (let q = 0; q < 6; q++) { const cx = SINK.x0 + 40 + q * 83; line(cuts, cx, 4, cx + 24, 11); } soft(ctx, cuts, WOOD, 1, 0.35);
        const tp = P2(); line(tp, SINK.x0 - 26, 0, SINK.x1 + 26, 0); glow(ctx, tp, WOOD, '#fff0d8', 1.6, 0.9);
      }
      // -- the vacuum: a low disc, a bumper, a light that looks where it goes
      const vx = vacX(t), vdir = sin(TAU * t / VAC.P) >= 0 ? 1 : -1;
      if (seen(v, vx - 120, vx + 120)) {
        const bd = P2(); bd.moveTo(vx - VAC.half - 8, 0); bd.quadraticCurveTo(vx - VAC.half - 10, VAC.y - 2, vx - VAC.half + 20, VAC.y); bd.lineTo(vx + VAC.half - 20, VAC.y); bd.quadraticCurveTo(vx + VAC.half + 10, VAC.y - 2, vx + VAC.half + 8, 0); bd.closePath();
        thing(ctx, bd, MINT, 2.2, 0.9, '#0c2220', 1);
        const tp = P2(); line(tp, vx - VAC.half + 10, VAC.y, vx + VAC.half - 10, VAC.y); glow(ctx, tp, MINT, '#ffffff', 2, 0.9);
        const bt = P2(); round(bt, vx - 26, VAC.y - 12, 52, 14, 6); thing(ctx, bt, CREAM, 1.3, 0.7); const li = P2(); circ(li, vx + vdir * (VAC.half - 8), VAC.y + 34, 6); fillA(ctx, li, GRN, 0.9); glow(ctx, li, GRN, '#ffffff', 1, 0.8 + 0.2 * sin(t * 8));
        const br = P2(); for (let q = 0; q < 5; q++) { const a = t * 14 * vdir + q * TAU / 5; line(br, vx + vdir * VAC.half, -6, vx + vdir * VAC.half + cos(a) * 20, -6 + sin(a) * 6); } soft(ctx, br, CREAM, 1.2, 0.5);
      }
      // -- the ball, coming down the stairs: squashed as it lands
      const bp = ballAt(t);
      if (bp && seen(v, bp.x - 60, bp.x + 60)) {
        const sq = bp.f < 0.12 ? 1 - (0.12 - bp.f) * 2 : bp.f > 0.9 ? 1 - (bp.f - 0.9) * 2.4 : 1, r = BALL.r;
        ctx.save(); ctx.translate(bp.x, bp.y + r * (1 - sq)); ctx.scale(1 / sq, sq);
        const b = P2(); circ(b, 0, 0, r); thing(ctx, b, RED, 2, 0.9, '#3a0e0c', 1);
        const st = P2(); for (let k = 0; k < 5; k++) { const a = bp.spin + k * TAU / 5, a2 = a + TAU / 10; st[k ? 'lineTo' : 'moveTo'](cos(a) * r * 0.55, sin(a) * r * 0.55); st.lineTo(cos(a2) * r * 0.24, sin(a2) * r * 0.24); } st.closePath();
        fillA(ctx, st, YEL, 0.8); const bd = P2(); bd.ellipse(0, 0, r, r * 0.3, bp.spin, 0, TAU); soft(ctx, bd, YEL, 1.4, 0.5);
        ctx.restore();
      }
      // -- the fan's blades: paddles from the hub to where they stand now (thin when edge on)
      if (seen(v, FAN.x - FAN.R - 100, FAN.x + FAN.R + 100)) for (let k = 0; k < 2; k++) {
        const bx = bladeX(k, t), d = bx - FAN.x, depth = sin(TAU * t / FAN.P + k * PI), th = 5 + 5 * abs(depth);
        const bl = P2(); bl.moveTo(FAN.x + (d > 0 ? 30 : -30), FAN.y - 4); bl.lineTo(bx - (d > 0 ? 1 : -1) * FAN.half, FAN.y - th); bl.lineTo(bx + (d > 0 ? 1 : -1) * (FAN.half + 14), FAN.y - th + 2); bl.lineTo(bx + (d > 0 ? 1 : -1) * (FAN.half + 14), FAN.y + th); bl.lineTo(bx - (d > 0 ? 1 : -1) * FAN.half, FAN.y + th + 4); bl.closePath();
        thing(ctx, bl, WOOD, 1.6, 0.6, '#2a1608', 1);
        const tp = P2(); line(tp, bx - FAN.half, FAN.y, bx + FAN.half, FAN.y); glow(ctx, tp, SUN, '#ffffff', 2.2, 0.95);
      }
      // -- the train: wagons, each its own colour, and the engine; a warned wagon glows
      if (seen(v, T.s - 900, T.s + 300) || T.gone.some(g => g && g.t < 1.5)) {
        for (let k = 2; k >= 0; k--) {
          const c = carAt(k); if (c.y > 5000) continue;
          const col = [BLUE, YEL, GRN][k], warned = T.warn === k, wk = warned ? T.warnT / TR.warn : 0;
          ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
          const bd = P2(); round(bd, -TR.whalf, 2, TR.whalf * 2, 34, 8); const wh = P2(); for (const d of [-40, 40]) { circ(wh, d, TR.wh - 16, 15); circ(wh, d, TR.wh - 16, 4.5); }
          const cp = P2(); line(cp, TR.whalf, 28, TR.whalf + 20, 28);
          thing(ctx, bd, warned ? '#ff7040' : col, 2, 0.9, warned ? '#3a1408' : '#101820', 1); thing(ctx, wh, CREAM, 1.6, 0.8, '#1a1210'); soft(ctx, cp, STEEL, 3, 0.6);
          const tp = P2(); line(tp, -TR.whalf + 6, 0, TR.whalf - 6, 0); glow(ctx, tp, warned ? '#ff9060' : col, '#ffffff', 2.2, 0.95);
          if (warned) { ctx.globalCompositeOperation = 'lighter'; const g = P2(); g.ellipse(0, 20, TR.whalf + 30 - wk * 14, 60 - wk * 10, 0, 0, TAU); fillA(ctx, g, '#ff7040', 0.16 + 0.22 * wk * (0.6 + 0.4 * sin(t * 26))); glow(ctx, g, '#ff7040', '#ffe0c0', 1.5, 0.4 + 0.6 * wk); ctx.globalCompositeOperation = 'source-over'; }
          ctx.restore();
        }
        const e = onTrack(T.s, TR.eh);
        ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.a);
        const cab = P2(); round(cab, -TR.ehalf, 2, 78, 84, 8); const boil = P2(); round(boil, -6, 30, 92, 56, 22); const stack = P2(); stack.moveTo(42, 30); stack.lineTo(38, -6); stack.lineTo(32, -16); stack.lineTo(64, -16); stack.lineTo(58, -6); stack.lineTo(54, 30); stack.closePath();
        const wh = P2(); for (const d of [-46, 8, 58]) { circ(wh, d, 86, d < 0 ? 19 : 16); circ(wh, d, 86, 5); } const rod = P2(); const ra = T.s / 17; line(rod, -46 + cos(ra) * 10, 86 + sin(ra) * 10, 58 + cos(ra) * 10, 86 + sin(ra) * 10);
        const cow = P2(); line(cow, 86, 86, 110, 104, 86, 104);
        thing(ctx, boil, RED, 2, 0.9, '#3a0e0c', 1); thing(ctx, stack, CREAM, 1.6, 0.8, '#241a1c'); thing(ctx, cab, RED, 2, 0.9, '#3a0e0c', 1);
        const wnd = P2(); round(wnd, -66, 16, 44, 30, 6); fillA(ctx, wnd, '#ffe0a0', 0.5); soft(ctx, wnd, SUN, 1.4, 0.8);
        thing(ctx, wh, CREAM, 1.6, 0.8, '#1a1210'); soft(ctx, rod, STEEL, 3, 0.7); soft(ctx, cow, CREAM, 2, 0.6);
        const tp = P2(); line(tp, -TR.ehalf + 6, 0, -6, 0); line(tp, -6, 0, 0, 28, TR.ehalf - 6, 28); glow(ctx, tp, RED, '#ffffff', 2.2, 0.95);
        const lamp = P2(); circ(lamp, 90, 50, 7); fillA(ctx, lamp, SUN, 0.95); glow(ctx, lamp, SUN, '#ffffff', 1.2, 0.9);
        ctx.restore();
        // its steam: little clouds off the stack that swell, drift back and are gone in a second
        for (const [px, py, a] of puffs) if (a < 1) { const pf = P2(), r = 5 + a * 13, cx = px - a * 50, cy = py - a * 70; circ(pf, cx, cy, r); circ(pf, cx + r * 0.8, cy + r * 0.3, r * 0.7); circ(pf, cx - r * 0.7, cy + r * 0.35, r * 0.6); fillA(ctx, pf, '#fff0e0', 0.32 * (1 - a) * (1 - a)); }
      }
      // -- the cat's tail, up from the bed and over the line: it twitches as the train comes
      if (rcat.pose === 'bed' && abs(rcat.x - CATBED.x) < 40 && seen(v, TAIL.x - 200, CATBED.x)) {
        const wk = T.state === 'go' ? clamp(1 - (TAIL.x - T.s - 300) / TAIL.warn, 0, 1) : 0, sw = sin(t * (2 + 8 * wk)) * (6 + 10 * wk);
        const tl = tailPath(sw);
        soft(ctx, tl, '#140c0a', 30, 1); soft(ctx, tl, '#3a2418', 22, 1); glow(ctx, tl, wk > 0.05 ? '#ff9060' : '#ffb060', '#fff0e0', 1.6 + wk, 0.55 + 0.45 * wk);
        if (wk > 0) { ctx.globalCompositeOperation = 'lighter'; const g = P2(); g.ellipse(TAIL.x + 16 + sw, -1800, 54, 30, 0, 0, TAU); fillA(ctx, g, '#ff7040', 0.12 * wk * (0.7 + 0.3 * sin(t * 20))); ctx.globalCompositeOperation = 'source-over'; }
      }
      // -- the toys hung down to the line: the yo-yo off the bed's rail, the sock off the radiator; they glow as the train comes
      for (const h of HANG) {
        if (!seen(v, h.x - 120, h.x + 120)) continue;
        const dy = trackY(h.x) - TR.wh, wk = T.state === 'go' ? clamp(1 - (h.x - T.s - 300) / 900, 0, 1) * (T.s < h.x + 200 ? 1 : 0) : 0, sw = sin(t * (1.6 + 6 * wk) + h.x) * (8 + 8 * wk);
        const st = P2(); line(st, h.x, h.top, h.x + sw, dy - 50); soft(ctx, st, CREAM, 1.4, 0.6);
        const tg = P2();
        if (h.kind === 'yoyo') { circ(tg, h.x + sw, dy - 30, 22); circ(tg, h.x + sw, dy - 30, 7); thing(ctx, tg, RED, 2, 0.9, '#3a0e0c', 1); }
        else { tg.moveTo(h.x + sw - 14, dy - 60); tg.lineTo(h.x + sw + 14, dy - 60); tg.lineTo(h.x + sw + 14, dy - 22); tg.quadraticCurveTo(h.x + sw + 16, dy - 4, h.x + sw + 40, dy - 6); tg.quadraticCurveTo(h.x + sw + 50, dy - 22, h.x + sw + 30, dy - 26); tg.lineTo(h.x + sw - 14, dy - 24); tg.closePath(); thing(ctx, tg, PINK, 2, 0.9, '#3a1028', 1); const sp = P2(); for (let q = 0; q < 3; q++) line(sp, h.x + sw - 14, dy - 52 + q * 10, h.x + sw + 14, dy - 52 + q * 10); soft(ctx, sp, CREAM, 2, 0.5); }
        if (wk > 0) { ctx.globalCompositeOperation = 'lighter'; const g = P2(); g.ellipse(h.x + sw, dy - 30, 50, 40, 0, 0, TAU); fillA(ctx, g, '#ff7040', 0.12 * wk * (0.7 + 0.3 * sin(t * 20))); ctx.globalCompositeOperation = 'source-over'; }
      }
      // -- the cats' warnings on the floor, and their paws (under the mantis: never hide it)
      const floorPaw = (C, Z, sx, sy) => {
        if (!(C.state === 'warn' || C.state === 'down') || !seen(v, C.tx - 400, C.tx + 400)) return;
        const k = C.state === 'warn' ? C.t / Z.warn : 1;
        ctx.globalCompositeOperation = 'lighter';
        const g = P2(); g.ellipse(C.tx, Z.fy - 4, Z.r * (1.5 - 0.5 * k), 22 - 6 * k, 0, 0, TAU); fillA(ctx, g, '#ff7040', 0.14 + 0.3 * k * (0.6 + 0.4 * sin(t * 26))); glow(ctx, g, '#ff7040', '#ffe0c0', 1.6, 0.4 + 0.6 * k);
        if (C.state === 'warn') { const ln = P2(); ctx.setLineDash([14, 12]); line(ln, sx - 20, sy - 20, C.tx, Z.fy - 8); soft(ctx, ln, '#ff9060', 1.6, 0.3 + 0.5 * k); ctx.setLineDash([]); }
        ctx.globalCompositeOperation = 'source-over';
        const down = C.state === 'down' ? 1 - ss((C.t - 0.25) / 0.2) : ss((k - 0.86) / 0.14);
        if (k > 0.45 || C.state === 'down') pawFig(ctx, C.tx, Z.fy, sx, sy + 140, 1.25, C.state === 'down' ? max(0.2, down) : 0.25 * ss((k - 0.45) / 0.3) + 0.75 * down);
      };
      floorPaw(cat, CAT, CAT.hx - 40, CAT.hy);
      if (rcat.pose === 'stalk') floorPaw(rcat, ROOMCAT, rcat.x + 40, rcat.y);
      // -- the paw over the train: from the cat running beside it, over the warned wagon, then down
      if (T.state === 'go' && (T.warn >= 0 || T.thump > 0)) {
        const k = T.warn >= 0 ? T.warn : -1, c = k >= 0 ? carAt(k) : null, last = T.gone.reduce((a, g) => g && (!a || g.t < a.t) ? g : a, null);
        const px = c ? c.x : last.x, py = c ? c.y + 4 : last.y + 4, wk = c ? T.warnT / TR.warn : 1;
        const down = c ? ss((wk - 0.88) / 0.12) : 1 - ss((0.5 - T.thump - 0.2) / 0.3);
        if (c) { ctx.globalCompositeOperation = 'lighter'; ctx.setLineDash([14, 12]); const ln = P2(); line(ln, rcat.x + 50, rcat.y - 20, px, py - 30); soft(ctx, ln, '#ff9060', 1.6, 0.3 + 0.5 * wk); ctx.setLineDash([]); ctx.globalCompositeOperation = 'source-over'; }
        pawFig(ctx, px, py, rcat.x + (px < rcat.x ? -190 : 190), rcat.y + 250, 1.05, c ? 0.15 + 0.12 * sin(t * 9) * (1 - down) + 0.85 * down : max(0, down));
      }
    },

    drawFront(R, G, v) {
      const ctx = R.ctx, t = R.t;
      drawGardenFront(R, v, out);
      // -- the faces of what is stood on (over the ground's own fill): canisters, tins, the carpet,
      // the books the second flight is made of, the bannister's spindles, the record, the drawers
      if (seen(v, 2000, 3700)) {
        // canisters under the steps (their lids are the steps)
        const cn = P2(); for (const [x, w, y] of [[2104, 190, -400], [2304, 190, -500], [2504, 150, -600]]) if (seen(v, x, x + w)) { line(cn, x + 6, y + 14, x + w - 6, y + 14); line(cn, x + 6, y + 60, x + w - 6, y + 60); circ(cn, x + w / 2, y + 100, 16); } soft(ctx, cn, MINT, 1.2, 0.3);
        const tn = P2(); for (const [x, w, y] of [[3306, 168, -700], [3486, 168, -800]]) if (seen(v, x, x + w)) { line(tn, x + 8, y + 16, x + w - 8, y + 16); round(tn, x + 40, y + 40, w - 80, 40, 8); } soft(ctx, tn, SUN, 1.2, 0.3);
      }
      if (seen(v, ST1 - 100, REC1 + 100)) {
        // the whole stair is solid: one opaque mass under its line (the ground's own glow made
        // round light patches in the corners of the steps, and the far rooms showed through)
        const ms = P2(); ms.moveTo(ST1 - 2, 40);
        for (const [x, y] of mainCh.poly) if (x >= ST1 - 2 && x <= SL1) ms.lineTo(x, y + 4);
        ms.lineTo(REC1, RECY + 4); ms.lineTo(REC1, 40); ms.closePath();
        fillA(ctx, ms, '#1a1012', 1);
        // under the first flight: its stringer and a cupboard door; under the landing, a wall panel
        const uc = P2(); line(uc, ST1 + 40, -40, ST1 + TR1 * 6 + 60, -660); round(uc, ST1 + 560, -330, 150, 320, 10); circ(uc, ST1 + 690, -170, 7);
        for (let x = ST2 + 20; x < REC1 - 120; x += 240) round(uc, x, -600, 200, 560, 14);
        soft(ctx, uc, WOOD, 1.6, 0.3);
        const cp = P2(); for (let i = 0; i < 7; i++) { const x = ST1 + TR1 * i, y = -100 * (i + 1); line(cp, x + 4, y + 8, x + TR1 - 4, y + 8); line(cp, x + 3, y + 10, x + 3, y + 96); } soft(ctx, cp, RED, 3, 0.4);
        // the books the second flight is made of: a pile, each book a little shorter than the one
        // under it, so its end is the step
        for (let i = 0; i < N2; i++) {
          const x = ST2 + TR2 * i, y = -700 - 100 * (i + 1), w = SL0 + 40 - x - (N2 - 1 - i) * 6; if (!seen(v, x, x + w)) continue;
          const col = TOY[(i * 5 + 2) % 6], bk = P2(); round(bk, x + 2, y + 5, w - 4, 92, 6); thing(ctx, bk, col, 1.6, 0.7, '#20161c', 1);
          const pg = P2(); rect(pg, x + 2, y + 18, w - 4, 66); fillA(ctx, pg, col, 0.16);
          const sp = P2(); line(sp, x + 14, y + 5, x + 14, y + 97); line(sp, x + 22, y + 5, x + 22, y + 97); line(sp, x + 40, y + 50, x + 40 + ((i * 37) % 30) + 30, y + 50); soft(ctx, sp, col, 1.4, 0.6);
        }
        // the bannister: a rail on its spindles, down to the newel by the record
        const bn = P2(); for (let x = SL0 + 30; x < SL1; x += 44) { const y = lerp(TOPY, RECY, (x - SL0) / (SL1 - SL0)); line(bn, x, y + 6, x, y + 90); } soft(ctx, bn, WOOD, 3, 0.3);
        const moving = mainCh && mainCh.belt > 400; const rl = P2(); line(rl, SL0, TOPY - 2, SL1, RECY - 2); glow(ctx, rl, WOOD, CREAM, 2.2, 0.55 + (moving ? 0.4 : 0));
        const sh = P2(); for (let q = 0; q < 5; q++) { const u = (t * 1.1 + q / 5) % 1, x = lerp(SL0, SL1, u), y = lerp(TOPY, RECY, u) - 5; line(sh, x, y, x + 34, y + 34 * (RECY - TOPY) / (SL1 - SL0)); } soft(ctx, sh, '#ffffff', 1.6, 0.35);
        // the record player: a box, the disc on it, turning; its arm
        const rp = P2(); round(rp, SL1 - 16, RECY + 22, REC1 - SL1 + 32, -ROOM + RECY + 60 > 0 ? 38 : 38, 8); thing(ctx, rp, WOOD, 1.8, 0.6, '#2a1608', 1);
        const ds = P2(); ds.ellipse((SL1 + REC1) / 2, RECY + 8, (REC1 - SL1) / 2 - 6, 13, 0, 0, TAU); fillA(ctx, ds, '#0a0a10', 1); soft(ctx, ds, PINK, 1.6, 0.7);
        const gr = P2(); for (let q = 0; q < 6; q++) { const u = (t * 0.9 + q / 6) % 1, x = lerp(SL1 + 14, REC1 - 14, u); line(gr, x, RECY + 3, x + 16, RECY + 3); } soft(ctx, gr, '#ffffff', 1.4, 0.5);
        const lb = P2(); lb.ellipse((SL1 + REC1) / 2, RECY + 8, 34, 5, 0, 0, TAU); fillA(ctx, lb, YEL, 0.6);
      }
      // -- past the window: the room's end wall, solid (the far rooms showed beyond the house's last wall)
      if (v.x1 > END) { const ew = P2(); rect(ew, END, -3600, 1600, 3700); fillA(ctx, ew, '#22161c', 1); const eg = P2(); line(eg, END + 2, -3600, END + 2, SILL + 60); soft(ctx, eg, CREAM, 2, 0.35); }
      // -- the toy chest the station stands on: solid, its lid, a latch, stars painted on it
      if (seen(v, REC1 - 40, PE + 40)) {
        const cb = P2(); rect(cb, REC1 - 6, ROOM + 4, PE - REC1 + 6, FLOOR - ROOM + 40); fillA(ctx, cb, '#1c1220', 1);
        // the station's platform: a block on the chest, level with the wagons, its edge striped
        const pf = P2(); rect(pf, REC1 - 4, RECY, PLAT - REC1 + 2, ROOM - RECY + 4); thing(ctx, pf, YEL, 1.6, 0.7, '#2a2408', 1);
        const pe = P2(); line(pe, REC1, RECY, PLAT - 2, RECY); glow(ctx, pe, YEL, '#ffffff', 2, 0.95);
        const ps = P2(); for (let x = PLAT - 60; x < PLAT - 4; x += 16) line(ps, x, RECY + 6, x + 8, RECY + 6); soft(ctx, ps, YEL, 4, 0.8);
        const ce = P2(); rect(ce, REC1 + 4, ROOM + 6, PE - REC1 - 10, FLOOR - ROOM - 6); line(ce, REC1 + 4, ROOM + 70, PE - 6, ROOM + 70); round(ce, (REC1 + PE) / 2 - 30, ROOM + 60, 60, 44, 8);
        soft(ctx, ce, PINK, 1.6, 0.5);
        const cs = P2(); for (let q = 0; q < 5; q++) { const x = REC1 + 110 + q * 190, y = ROOM + 220 + (q % 2) * 110, r = 26; for (let j = 0; j < 5; j++) { const a = -PI / 2 + j * TAU / 5, b2 = a + TAU / 10; cs[j ? 'lineTo' : 'moveTo'](x + cos(a) * r, y + sin(a) * r); cs.lineTo(x + cos(b2) * r * 0.45, y + sin(b2) * r * 0.45); } cs.closePath(); }
        fillA(ctx, cs, YEL, 0.25); soft(ctx, cs, YEL, 1.3, 0.5);
      }
      // -- the toy blocks on the rug (what is stood on: solid, a letter on each)
      for (const [a, b, h = 110] of PIERS) if (seen(v, a - 10, b + 10)) {
        const bl = P2(), n = Math.round(h / 55), bh = h / n, col = TOY[(a / 10 | 0) % 6]; for (let q = 0; q < n; q++) rect(bl, a + (q % 2) * 3, FLOOR - bh * (q + 1) + 4, b - a - 3, bh - 2);
        thing(ctx, bl, col, 1.6, 0.75, '#1a1418', 1); const lt = P2(); for (let q = 0; q < n; q++) circ(lt, (a + b) / 2, FLOOR - bh * (q + 0.5), min(14, bh * 0.25)); soft(ctx, lt, col, 1.4, 0.6);
      }
      // -- the desk: its body solid to the floor, and its drawers pulled out (the low way up)
      if (seen(v, DK0 - 600, END)) {
        const db = P2(); rect(db, DK0, DESK + 4, DESK1 - DK0 + 4, FLOOR - DESK + 40); fillA(ctx, db, '#1e140e', 1);
        const dp = P2(); for (let y = DESK + 60; y < FLOOR - 60; y += 180) { round(dp, DK0 + 40, y, DESK1 - DK0 - 80, 150, 10); round(dp, (DK0 + DESK1) / 2 - 40, y + 66, 80, 14, 6); } soft(ctx, dp, WOOD, 1.4, 0.3);
        for (const [x0, y] of DRAWERS) { const d = P2(); rect(d, x0, y + 4, DK0 - x0, 120); thing(ctx, d, WOOD, 1.8, 0.7, '#2a1608', 1); const h = P2(); round(h, x0 + 30, y + 54, 60, 14, 6); line(h, x0 + 6, y + 30, DK0 - 6, y + 30); soft(ctx, h, CREAM, 1.4, 0.6); }
      }
      // -- the tunnel of books: the books laid across over the line (above a rider's head)
      if (seen(v, TUNNEL[0] - 80, TUNNEL[1] + 80)) {
        const [a, b] = TUNNEL, top = trackY(a) - 230;
        for (let q = 0; q < 3; q++) { const bx = a - 30 + q * 120 + (q % 2) * 20, bw = 190, col = TOY[(q * 2 + 3) % 6], bk = P2(); ctx.save(); ctx.translate(bx + bw / 2, top - (q % 2) * 34); ctx.rotate((q - 1) * 0.04); rect(bk, -bw / 2, -17, bw, 34); thing(ctx, bk, col, 1.6, 0.7, '#140e10', 1); ctx.restore(); }
        const mo = P2(); for (const x of [a, b]) { mo.moveTo(x - 20, trackY(x) + 4); mo.lineTo(x - 20, trackY(x) - 170); mo.quadraticCurveTo(x, trackY(x) - 210, x + 20, trackY(x) - 170); mo.lineTo(x + 20, trackY(x) + 4); } soft(ctx, mo, CREAM, 2, 0.5);
      }
    },
  };
  return world;
}

export default {
  id: 'house', name: 'THE HOUSE',
  par: 73,                       // the generic bot's whole run (FULL=1 beatable): 54.3 s (off the train at the yo-yo, the rug, one catch), and 19 s for the garden before it (hopping; walked, 48 s); houserun, at a hop and on the train, 41 s; the hold-right hopper 60 s
  calm: 'house',
  ambience: 'meadow',
  // a house at the end of an afternoon: the walls a dusky blue going down to peach and
  // cream where the sun comes in; wood the colour of honey; and whatever a child owns in
  // crayon colours
  theme: {
    sky: [[0, '#141a2e'], [0.35, '#2b3350'], [0.62, '#7a5568'], [0.84, '#e8a078'], [1, '#ffe4b0']],
    body: 'none', stars: false, clouds: false, particles: 'fluff', layerVPar: 0.08,
    layerCol: ['#2a2a48', '#2c2238', '#221826'], layerEdge: ['rgba(255,220,180,0.10)', 'rgba(255,200,170,0.15)', 'rgba(255,190,150,0.2)'], haze: '120,70,80',
    layerGlow: 'rgba(255,224,160,',
    greenCol: ['#24403c', '#1c3a30', '#143024'], roofCol: ['rgba(255,214,150,0.3)', 'rgba(255,170,190,0.45)', 'rgba(255,214,140,0.7)'],
    stemFill: '#0c1c10', stemEdge: '#7ae08a', stemCore: '#eaffea',
    leafFill: '#0c2414', leafEdge: '#6af09a', leafCore: '#e0ffe8', vein: 'rgba(106,240,154,0.36)',
    bladeEdge: '#b8e06a', bladeCore: '#f6ffd4', vineEdge: '#c8e08a',
    padFill: '#0c2a1c', padEdge: '#4fe0a0', padCore: '#d0ffe8',
    capFill: '#2a120a', capEdge: '#ff9a4a', capCore: '#ffe8c8', capSpot: 'rgba(255,214,140,0.55)',
    ground: 'boards', groundFill: '#231612', groundEdge: '#ffcf8a', groundCore: '#fff6e0', tuft: 'rgba(255,138,208,0.3)',
    water: 'rgba(16,44,60,0.92)', waterEdge: '#9fe4ff', waterCore: '#f0ffff', glint: '200,240,255',
    facet: 'rgba(255,207,138,0.2)', cattail: '#5a3a16', cattailEdge: '#ffc870',
    banner: '#ffd9a0', island: '#231612', islandEdge: 'rgba(255,207,138,0.5)',
  },
  air: { mist: '255,214,170', mistA: 0.045, rays: '255,230,180', raysA: 0.06, lantern: '255,244,220' },
  bloom: ['#ff8ad0', '#ffe066', '#7af0d0'],
  layerItem, layerPath,
  /* In F major, all three.
       house   a music box: a bell on top, plucked chords going round, a soft bass
       cat     the same key gone to its sixth: pizzicato, sparse, stalking
       train   a chugging bass, bright, in on a crash */
  moods: {
    house: { bpm: 84, steps: 16, root: 65, mode: 'major', prog: [0, 3, 4, 0, 5, 3, 4, 0],
      lead: { inst: 'bell', oct: 1, rhythm: 'x...x.x...x.x...', vol: 0.4 },
      bass: { inst: 'tri', pat: 'R.......5.......', vol: 0.46 },
      comp: { inst: 'pluck', kind: 'arp', pat: 'x.x.x.x.x.x.x.x.', vol: 0.2 },
      pad: { inst: 'pad', vol: 0.08 },
      drums: { shaker: '....x.......x...' }, echo: 0.34 },
    cat: { bpm: 84, steps: 16, root: 65, mode: 'major', prog: [5, 5, 1, 4, 5, 5, 1, 2],
      lead: { inst: 'pluck', oct: 1, rhythm: 'x.....x.x.......', vol: 0.42 },
      bass: { inst: 'pluck', pat: 'R.....R...5.....', vol: 0.5 },
      comp: { inst: 'pluck', kind: 'arp', pat: '....x.......x.x.', vol: 0.2 },
      drums: { hat: '....x.......x...', conga: '..........x.....' }, echo: 0.18 },
    train: { bpm: 138, steps: 16, root: 65, mode: 'major', prog: [0, 0, 3, 3, 4, 4, 0, 0], enter: 'crash',
      lead: { inst: 'bell', oct: 1, rhythm: 'x.x.x.xxx.x.x.x.', vol: 0.4 },
      bass: { inst: 'bass', pat: 'R.5.R.5.R.5.R.O.', vol: 0.5 },
      comp: { inst: 'pluck', kind: 'arp', pat: 'xxxxxxxxxxxxxxxx', vol: 0.18 },
      pad: { inst: 'choir', vol: 0.1 },
      drums: { kick: 'x...x...x...x...', shaker: 'x.xxx.xxx.xxx.xx', snare: '....x.......x...' }, echo: 0.22 },
  },
  // for `beatable`: the low ways (the train is ridden by tools/worlds/house.mjs)
  sections: [
    ['the lawn', -7700, -5380],
    ['the dog and the swing', -5380, -2370, [-5370, 440]],
    ['the back step', -2370, 80, [-2360, 480]],
    ['the windowsill and the sink', 80, 1450],
    ['the counter', 1450, 4100, [1460, -340]],
    ["the floor, the cat's", 4100, 6400, [4110, -940]],
    ['the stairs and the bannister', 6400, 8360, [6410, -740]],
    ["the child's room: the train, or the rug", 8360, 12960, [8370, -1600]],
    ['the desk', 12960, 13700, [12960, -1940]],
  ],
  build,
};
