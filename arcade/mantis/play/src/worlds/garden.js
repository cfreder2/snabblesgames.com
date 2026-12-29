/*
 * THE GARDEN. Level 20: the last world, the mantises' own, and the end of the story. A dusk
 * that never ends, violet and gold, two suns low, flowers the size of houses, and mantises
 * everywhere, standing among them, who turn their heads as you pass. Built on the map by
 * height: 3,200 up from the flower you came by to the heart of the first one.
 *
 *   0  the way there     x -8,800 to -1,700 (garden-way.js, where it is told): the flower you came by,
 *                        and beds where every world you crossed has seeded itself; an egg case
 *                        hatches, and they come with you, over the nursery's hollow by a bough
 *   1  the arrival       the flower the other mantis came by closes behind you. They are waiting, in two
 *                        long rows; the nearest is the one you saw leaving every world in
 *                        its first minute, and it holds out the last petal
 *   2  the avenue        seven arches of flowers, each in the colours of the world that
 *                        taught what stands under it, 900 up in seven terraces: a leaf to
 *                        load, a vine, a blade to vault, a great flower whose petals throw
 *                        you, a breath of warm air, a bell-flower that rings, a floating
 *                        seed to ride. LOW the bank beside each, a walk; MIDDLE the move; HIGH
 *                        the pollen over every other arch, which comes to you
 *   3  the pool          six basins of still water, 600 up, nineteen panes: one for every
 *                        world crossed, its sky in it. You walk on it. The petals float
 *                        there. LOW the rims; MIDDLE a petal-flower, a seed; HIGH the pollen
 *   4  the first flower  a bud as tall as a tower. Come to it and it opens: fifteen petals
 *                        fall open one after another, each landing as the next step of a
 *                        stair that winds up round it, 1,700 to its heart
 *   5  its heart         the door home. Beyond it, small and far, the meadow at night; round
 *                        it a wreath of fourteen petals, lit for those you carry
 *   6  the way on        (the true ending: all fourteen petals kept) at the heart they come up
 *                        out of the pool, go round you and lie down one above another, a stair
 *                        of every world; the other mantis, the one you saw leave every world,
 *                        comes out of the door home and goes up it ahead of you to a flower of
 *                        every world's colour, looks back at you, and goes in. You follow. (The
 *                        door home still goes home.)
 *
 * THE RULE. Nothing here can hurt you. There is no water to drown in (the pool is ground,
 * drawn as a mirror), no hornet, nothing that falls. Gravity is 0.8. A fall under the
 * flower's stair is breathed back up onto it. Every move ever learned has a place made for
 * it, and none of them is needed: the low way is always a walk and a hop.
 *
 * Secrets: the last petal (given, not found: the other mantis holds it out, on the way);
 * the nursery (in the hollow under the bough, left of the arrival, the way nobody goes: eggs, and
 * in each a small world's light); the rocket's (garden-way.js).
 *
 * Nothing here needed the engine changed. What it does for itself, in update: the pollen
 * that comes to you (their homes are moved), the bell-flower's ring of prey, the seeds
 * (movers), the petals of the first flower (movers, each put on the end of an arm that
 * swings down from the bud), the breath under the stair (and off the calyx and the column, for
 * whoever presses into them), the ripples on the pool, the way on. The petals found are read
 * from the store src/petals.js keeps; the engine's ending (ending.js) plays after either door.
 */
import { makeStem, makeBroadleaf, makeBlade, makeVine, makeGround, makeCap } from '../plants.js';
import { makeBug } from '../bugs.js';
import { makeMover } from '../traps.js';
import { glow } from '../draw.js';   // used only inside functions (a cycle: never at load)
import { drawFigure } from '../figure.js';
import { buildWay, drawWayBack as drawThereBack, drawWayMid as drawThereMid, drawWayFront as drawThereFront, WAY0 } from './garden-way.js';

const { sin, cos, min, max, abs, hypot, PI, floor, atan2 } = Math;
const smooth = u => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
const clamp = (v, a, b) => max(a, min(b, v));
const hash = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };
const P = () => new Path2D();

/* ---------------------------------------------------------------- the lie of the land (y is down: up is negative) */
const X0 = -1700 /* (where the first act's ground ends, and the hollow begins) */, XEND = 10620, COLR = 10340, DOORX = 10480;   // (the heart runs on past the column on a lip; the door home at its far end, where a walk ends)
const AV0 = 1800, ST = 485, RISES = [130, 130, 130, 130, 130, 125, 125];          // the avenue: seven terraces, 900 up
const LV = i => -RISES.slice(0, i).reduce((a, b) => a + b, 0);                      // the level a station starts on
const POOL0 = 5200, BAS = 380, NBAS = 6, PL = j => -900 - 100 * j;                  // the pool: six basins, 600 up
const PLAT = -1500, WALLX = 7980, COL = 9780, HEART = -3200;                        // the first flower: its ground, its calyx, its column, its heart
const NT = 15, HW = 150, STEP = 106;                                                // its stair: fifteen petals
const TREAD = k => ({ x: 7800 + 1820 * (1 - (1 - k / (NT - 1)) ** 1.35), y: PLAT - STEP * (k + 1) });
const OPEN = { first: 1.2, swing: 1.4, quick: 0.6, auto: 1.8 };                     // the first petal's start; a petal's fall in its own time, and struck; how long one waits to be struck
const GOLD = '#ffe6a0', GOLDC = '#fffbe8', ROSE = '#ff8ad8', LILAC = '#c9a8ff', MINT = '#7dffc8';
const DYES = [MINT, '#ffd98a', '#ff9ad8', '#bfa8ff'];   // the crowd's colours

// the worlds, in the order they were crossed: what each one's sky looked like (top, horizon, its light)
const SKIES = [
  ['#0a2a2c', '#2f8a5a', '#ffe08a'],   //  1 the meadow
  ['#2a1840', '#b85a6a', '#ffb07a'],   //  2 the marsh
  ['#1a0a3c', '#5a2a9a', '#6ef0e0'],   //  3 the spore moon
  ['#1c0606', '#8a1e0a', '#ff7a2a'],   //  4 the volcano
  ['#0a3a6a', '#2aa0c0', '#ffe6b0'],   //  5 the harbour
  ['#031412', '#2f6a3c', '#ffd27a'],   //  6 the temple
  ['#06102c', '#2a6a9a', '#aef4ff'],   //  7 the glacier
  ['#3a1c0a', '#c8742a', '#ffd98a'],   //  8 the nile
  ['#1a2430', '#6a8494', '#e6f2ff'],   //  9 the web
  ['#0a1024', '#2a3a6a', '#ffc45a'],   // 10 the bell tower
  ['#3a1408', '#c0623a', '#ffe0b0'],   // 11 the workshop
  ['#03041a', '#231a5c', '#ff5236'],   // 12 the lantern garden
  ['#1a1208', '#8a6a2a', '#e8c070'],   // 13 the storm
  ['#04040c', '#3a0a3a', '#ff4ac0'],   // 14 the night city
  ['#101214', '#4a4a44', '#ffd21a'],   // 15 the silo
  ['#3a2410', '#e0a05a', '#fff0c8'],   // 16 the house
  ['#01040e', '#0a1a4a', '#7ad0ff'],   // 17 the deep
  ['#1c2630', '#8aa0b4', '#ff8a2a'],   // 18 the factory
  ['#000004', '#0a2a6a', '#7ab8ff'],   // 19 the ring
];
// the fourteen petals, worlds 7 to 20: each the colour of its world's light; the last is this world's own
const PETALS = [190, 42, 210, 44, 24, 8, 40, 320, 52, 34, 200, 26, 215, 300];
// whose each petal is, and what each world was called (the order of worlds/index.js WORLD_IDS)
const PETAL_IDS = ['glacier', 'nile', 'web', 'belltower', 'workshop', 'lanterns', 'storm', 'nightcity', 'silo', 'house', 'deep', 'factory', 'ring', 'garden'];
const PETAL_NAMES = ['THE GLACIER', 'THE NILE', 'THE WEB', 'THE BELL TOWER', 'THE WORKSHOP', 'THE LANTERN GARDEN', 'THE STORM', 'THE NIGHT CITY', 'THE SILO', 'THE HOUSE', 'THE DEEP', 'THE FACTORY', 'THE RING', 'THE GARDEN'];
// the petals kept on this device (src/petals.js keeps them under this key; read here, not
// imported: petals.js imports the world list, which imports this file)
const petalsKept = () => { try { const a = JSON.parse(localStorage.getItem('mantis.petals') || '[]'); return new Set(Array.isArray(a) ? a.filter(id => PETAL_IDS.includes(id)) : []); } catch (e) { return new Set(); } };
/* The way on (the true ending): with all fourteen petals, they come up out of the pool to the
   heart and lie down in the air, one above another, a stair of every world; the other mantis
   goes up it ahead of you, to a flower at the top that is every world's colour. */
const WAYN = 14, WAYH = 74;
// when the way's petals go: each comes up to circle the heart, then goes up to its place and lies down
const WAY = { arrive: i => 0.4 + 0.08 * i, leave: i => 2.2 + 0.2 * i, fly: 0.5 };
const WAYSTEP = k => ({ x: 9560 + 235 * sin(k * 1.15 + 0.4), y: HEART - 120 - 76 * k });   // (left of the door home, clear of its stem)
// the arches of the avenue: the two colours of the world that taught what stands under each
const ARCH = [[MINT, '#ffe08a'], ['#ff8ad0', '#9be870'], ['#ffb07a', '#5ad6c0'], ['#b98aff', '#6ef0e0'], ['#ff7a2a', '#ffd27a'], ['#8aa8ff', '#ffc45a'], ['#ff5236', '#fff0cc']];

/* ---------------------------------------------------------------- a mantis, standing */
// feet at (x, y); s: scale (1: about 110 tall); f: the way it faces; look: -1 (behind it) .. 1
// (ahead), where its head is turned; up: 0..1, risen on its legs. (Drawn as one once read as an
// antelope: antennae in a V over the head like horns. Now: the antennae sweep forward, the head
// is a broad triangle with its eyes at the corners, the forelegs are folded under the face, and
// there are four walking legs with their knees up.)
function mantisFig(p, x, y, s, f = 1, look = 0, up = 0) {
  const k = 1 + 0.2 * up, X = a => x + a * s * f, Y = b => y - b * s * k;
  // the abdomen, long, low behind, the wings folded over it
  p.moveTo(X(-2), Y(44)); p.lineTo(X(-30), Y(46)); p.lineTo(X(-64), Y(33)); p.lineTo(X(-76), Y(24)); p.lineTo(X(-44), Y(27)); p.lineTo(X(-6), Y(33)); p.closePath();
  p.moveTo(X(-8), Y(43)); p.lineTo(X(-58), Y(34));
  // the thorax, long and raised
  const tx = 12 + 3 * look;
  p.moveTo(X(-7), Y(40)); p.lineTo(X(1), Y(46)); p.lineTo(X(tx + 5), Y(92)); p.lineTo(X(tx - 3), Y(92)); p.closePath();
  // the head: broad at the top, the eyes its corners, its point (the mouth) down and where it looks
  const hx = tx + 1 + 5 * look, hy = 99 + 3 * up;
  p.moveTo(X(hx - 12), Y(hy + 5)); p.lineTo(X(hx - 7), Y(hy + 9)); p.lineTo(X(hx + 7), Y(hy + 9)); p.lineTo(X(hx + 12), Y(hy + 5)); p.lineTo(X(hx + 2 + 7 * look), Y(hy - 11)); p.closePath();
  p.moveTo(X(hx - 9) + 3.4 * s, Y(hy + 6)); p.arc(X(hx - 9), Y(hy + 6), 3.4 * s, 0, PI * 2);
  p.moveTo(X(hx + 9) + 3.4 * s, Y(hy + 6)); p.arc(X(hx + 9), Y(hy + 6), 3.4 * s, 0, PI * 2);
  // the antennae: fine, swept forward (not up)
  p.moveTo(X(hx - 2), Y(hy + 9)); p.quadraticCurveTo(X(hx + 14 + 6 * look), Y(hy + 20), X(hx + 40 + 8 * look), Y(hy + 16));
  p.moveTo(X(hx + 2), Y(hy + 9)); p.quadraticCurveTo(X(hx + 18 + 6 * look), Y(hy + 15), X(hx + 44 + 8 * look), Y(hy + 6));
  // the forelegs, folded under the face: out and down, up, and the spined tip folded back
  for (const d of [0, 5]) { p.moveTo(X(tx + 1 - d), Y(84)); p.lineTo(X(tx + 20 - d), Y(66)); p.lineTo(X(tx + 25 - d), Y(88)); p.lineTo(X(tx + 15 - d), Y(80)); }
  // four walking legs, knees up
  p.moveTo(X(0), Y(44)); p.lineTo(X(14), Y(56)); p.lineTo(X(24), y);
  p.moveTo(X(-2), Y(42)); p.lineTo(X(6), Y(30)); p.lineTo(X(12), y);
  p.moveTo(X(-6), Y(41)); p.lineTo(X(-20), Y(54)); p.lineTo(X(-34), y);
  p.moveTo(X(-8), Y(40)); p.lineTo(X(-12), Y(28)); p.lineTo(X(-20), y);
}
// a petal: a pointed oval, standing on its point
function petalPath(p, x, y, h, a = 0) {
  const c = cos(a), s = sin(a), T = (u, v) => [x + u * c - v * s, y + u * s + v * c];
  const [ax, ay] = T(0, -h), [bx, by] = T(h * 1.05, -h * 0.15), [cx, cy] = T(0, h), [dx, dy] = T(-h * 1.05, -h * 0.15);
  p.moveTo(ax, ay); p.quadraticCurveTo(bx, by, cx, cy); p.quadraticCurveTo(dx, dy, ax, ay);
}

/* ---------------------------------------------------------------- the far silhouettes */
function layerItem(L, rnd, x) {
  const r = rnd();
  if (L === 0) return r < 0.45 ? { kind: 'hills', x, w: 700 + rnd() * 700, h: 120 + rnd() * 160, ph: rnd() * 6 } : { kind: 'budtower', x, h: 380 + rnd() * 420, w: 70 + rnd() * 60, ph: rnd() * 6 };
  if (L === 1) {
    if (r < 0.5) return { kind: 'gflower', x, h: 240 + rnd() * 260, r: 60 + rnd() * 50, n: 7 + floor(rnd() * 5), lean: (rnd() - 0.5) * 0.3, ph: rnd() * 6 };
    if (r < 0.72) return { kind: 'budtower', x, h: 220 + rnd() * 220, w: 46 + rnd() * 40, ph: rnd() * 6 };
    return { kind: 'farmantis', x, n: 2 + floor(rnd() * 4), s: 0.5 + rnd() * 0.2, ph: rnd() * 6 };
  }
  if (r < 0.42) return { kind: 'gflower', x, h: 120 + rnd() * 150, r: 36 + rnd() * 34, n: 6 + floor(rnd() * 4), lean: (rnd() - 0.5) * 0.4, ph: rnd() * 6 };
  if (r < 0.74) return { kind: 'farmantis', x, n: 1 + floor(rnd() * 3), s: 0.72 + rnd() * 0.3, ph: rnd() * 6 };
  return { kind: 'bloom', x, w: 120 + rnd() * 120, h: 30 + rnd() * 30, ph: rnd() * 6 };
}
function layerPath(fill, edge, glowP, it, x, t, xp) {
  switch (it.kind) {
    case 'gflower': {
      // a flower as big as a house: a bowed stem, a ring of petals, a lit heart
      const sw = sin(t * 0.35 + it.ph) * 5, tx = x + it.lean * it.h + sw, ty = -it.h;
      xp.green.moveTo(x - 6, 0); xp.green.quadraticCurveTo(x - 4 + it.lean * it.h * 0.2, -it.h * 0.55, tx - 3, ty); xp.green.lineTo(tx + 3, ty); xp.green.quadraticCurveTo(x + 6 + it.lean * it.h * 0.2, -it.h * 0.55, x + 6, 0); xp.green.closePath();
      for (let k = 0; k < it.n; k++) {
        const a = k / it.n * PI * 2 + it.ph, c = cos(a), s = sin(a), r = it.r * (0.9 + 0.1 * sin(k * 2.1 + it.ph));
        xp.bloom.moveTo(tx, ty); xp.bloom.quadraticCurveTo(tx + c * r * 0.6 - s * r * 0.34, ty + s * r * 0.6 + c * r * 0.34, tx + c * r, ty + s * r); xp.bloom.quadraticCurveTo(tx + c * r * 0.6 + s * r * 0.34, ty + s * r * 0.6 - c * r * 0.34, tx, ty);
      }
      glowP.moveTo(tx + it.r * 0.2, ty); glowP.arc(tx, ty, it.r * 0.2, 0, PI * 2);
      // a leaf low on the stem
      const lx = x + it.lean * it.h * 0.1, ly = -it.h * 0.32, d = it.ph > 3 ? 1 : -1;
      xp.green.moveTo(lx, ly); xp.green.quadraticCurveTo(lx + d * it.r * 0.7, ly - it.r * 0.5, lx + d * it.r * 1.3, ly - it.r * 0.1); xp.green.quadraticCurveTo(lx + d * it.r * 0.6, ly + it.r * 0.2, lx, ly);
      return true;
    }
    case 'budtower': {
      // a bud not yet open, as tall as a tower: a stalk, a pointed head, the seams of its petals
      const hh = it.h * 0.42, by = -it.h + hh, w = it.w, sw = sin(t * 0.3 + it.ph) * 3;
      fill.moveTo(x - w * 0.14, 0); fill.lineTo(x - w * 0.1, by); fill.lineTo(x + w * 0.1, by); fill.lineTo(x + w * 0.14, 0); fill.closePath();
      xp.bloom.moveTo(x, by + 6); xp.bloom.bezierCurveTo(x - w * 0.9, by - hh * 0.2, x - w * 0.5, by - hh * 0.8, x + sw, -it.h); xp.bloom.bezierCurveTo(x + w * 0.5, by - hh * 0.8, x + w * 0.9, by - hh * 0.2, x, by + 6);
      edge.moveTo(x, by + 6); edge.bezierCurveTo(x - w * 0.25, by - hh * 0.3, x - w * 0.1, by - hh * 0.8, x + sw, -it.h);
      edge.moveTo(x, by + 6); edge.bezierCurveTo(x + w * 0.3, by - hh * 0.3, x + w * 0.16, by - hh * 0.8, x + sw, -it.h);
      glowP.moveTo(x + sw + 2.5, -it.h); glowP.arc(x + sw, -it.h, 2.5, 0, PI * 2);
      return true;
    }
    case 'farmantis': {
      // they are everywhere: a few, standing, far off
      for (let k = 0; k < it.n; k++) mantisFig(edge, x + k * 58 * it.s + hash(k + it.ph) * 20, 0, it.s * (0.9 + 0.2 * hash(k * 3 + it.ph)), hash(k * 7 + it.ph) < 0.5 ? 1 : -1, sin(t * 0.3 + k + it.ph) * 0.6);
      return true;
    }
  }
  return false;
}

/* ---------------------------------------------------------------- the level */
function build() {
  const plants = [], bugs = [];
  const add = p => (plants.push(p), p);

  // ------------------------------------------------------------- the ground: one line, from the nursery to the heart
  const there = buildWay();   // the way there: its ground, and what is on it (garden-way.js)
  const land = [[X0, -326], [X0, -60], [X0 + 40, 0], [-1500, 26], [-1360, 48], [-1040, 48], [-900, 24], [-700, 2], [300, 3], [900, -2], [AV0, 0]];
  const stations = [];
  for (let i = 0; i < 7; i++) {
    const A = AV0 + ST * i, L = LV(i), r = RISES[i];
    stations.push({ i, A, L, up: L - r, cx: A + 190 });
    land.push([A + 185, L], [A + 485, L - r]);   // (a bank to walk up, not steps: with steps the low way was hop after hop, and nobody looked at anything)
  }
  const basins = [];
  for (let j = 0; j < NBAS; j++) { const x0 = POOL0 + BAS * j, x1 = x0 + BAS; basins.push({ j, x0, x1, y: PL(j) }); land.push([x1, PL(j)], [x1, PL(j) - 100]); }
  land.push([COL, PLAT], [COL, HEART], [XEND, HEART]);   // (no wall up from the heart's far edge: the bounds stop you, and it was drawn as a stray line in the sky)
  /* What is walked: the line to the column's foot; the column's face, sheer (it was ground, and a
     player holding right clung to it half way up for ever); the heart, out past the column on a
     lip, so there is room at the door home. */
  const walk = Object.assign(land.slice(0, land.length - 2), { paved: true });
  const ground = add(makeGround([
    walk,
    Object.assign([[COL, PLAT], [COL, HEART + 30]], { slick: true }),
    Object.assign([[COL - 70, HEART + 10], [COL - 58, HEART], [XEND, HEART], [XEND, HEART + 60], [COLR, HEART + 60]], { paved: true }),   // (a lip over the stair's last petal: from there a hop takes it)
    // the calyx: the foot of the bud, sheer, from the ground to the underside of the second petal
    Object.assign([[WALLX, PLAT + 10], [WALLX, TREAD(1).y + 10]], { slick: true }),
    ...there.polys,
  ]));
  const stoneTop = x => {
    if (x < land[0][0]) return there.top(x);
    if (x > XEND) return null;
    let top = null;
    for (let i = 0; i < land.length - 1; i++) { const [ax, ay] = land[i], [bx, by] = land[i + 1]; if (x < ax || x > bx) continue; const y = bx === ax ? min(ay, by) : ay + (by - ay) * (x - ax) / (bx - ax); top = top === null ? y : min(top, y); }
    return top;
  };

  // ------------------------------------------------------------- the pollen: prey that gives itself
  /* Each mote has a place it hangs. Come within sight of it and it drifts out to meet you;
     go, and it drifts back. (Its home is what is moved: the engine's own prey follows it.) */
  const motes = [];
  const moteDraw = (ctx, b, t) => {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,214,120,0.14)'; ctx.beginPath(); ctx.arc(0, 0, 22, 0, PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,226,150,0.3)'; ctx.beginPath(); ctx.arc(0, 0, 11, 0, PI * 2); ctx.fill();
    ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,236,170,0.7)'; ctx.lineWidth = 1.2; ctx.beginPath();
    for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2 + t * 0.8, r = 13 + 3 * sin(t * 3 + k); ctx.moveTo(cos(a) * 7, sin(a) * 7); ctx.lineTo(cos(a) * r, sin(a) * r); }
    ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
  };
  const mote = (x, y, big) => { const b = makeBug(big ? 'moth' : 'gnat', x, y, { calm: true }); b.draw = moteDraw; b.ox = x; b.oy = y; b.mote = true; bugs.push(b); motes.push(b); return b; };

  // ------------------------------------------------------------- 1: the arrival
  for (const [x, y] of [[1180, -210], [1330, -250], [1480, -230]]) mote(x, y);   // the first of it, low over the rows: to learn that it comes
  // and the rows offer it as you pass, low, to be struck from where you walk (it was eleven
  // seconds of walking past them with nothing to do). Low, so it is not a road through the air:
  // a line of it up there carried the bot the length of the garden in a few seconds
  for (const x of [780, 990, 1660]) mote(x, -110, x === 990);

  // ------------------------------------------------------------- 2: the avenue
  const S = stations;
  // a leaf to load (the meadow)
  add(makeBroadleaf(S[0].A + 40, S[0].L, { stalk: 110, len: 230, dir: 1, seed: 21 }));
  // a vine (the meadow), hung from the crown of its arch
  const vine = add(makeVine(S[1].cx + 20, S[1].L - 540, { len: 370, seed: 44, leaves: true }));
  // a blade to vault (the marsh's reeds)
  add(makeBlade(S[2].A + 110, S[2].L, { height: 400, lean: 0.12, seed: 53 }));
  // a great flower whose petals throw you (the spore moon's puffballs)
  const caps = [];
  const capFlower = (x, y, o = {}) => { const c = add(makeCap(x, y, Object.assign({ stalk: 64, w: 170, bounce: 1150 }, o))); c.noDraw = true; c.hue = o.hue ?? 300; caps.push(c); return c; };
  capFlower(S[3].A + 110, S[3].L, { hue: 280 });
  // a breath of warm air (the volcano's thermals): always there, and it only lifts
  const vent = { x: S[4].A + 100, y: S[4].L, w: 150, top: S[4].L - 680 };
  const liftAt = (x, y, t) => {
    const dx = abs(x - vent.x);
    if (dx > vent.w * 0.6 || y > vent.y + 10 || y < vent.top) return 0;
    return 2600 * (0.82 + 0.18 * sin(t * 1.6)) * max(0, 1 - (dx / (vent.w * 0.6)) ** 2) * min(1, (y - vent.top) / 220);
  };
  // a bell-flower that rings (the bell tower): take hold of its clapper, or strike it, and a
  // ring of pollen goes out and up from it
  const bell = { x: S[5].cx + 20, y: S[5].L - 520, len: 350, ringT: 99, bugs: [], held: false };
  bell.vine = add(makeVine(bell.x, bell.y, { len: bell.len, seed: 46, leaves: false }));
  for (let i = 0; i < 7; i++) { const b = makeBug(i % 3 === 1 ? 'moth' : 'gnat', bell.x, bell.y + 200, { calm: true, alive: false, respawnT: 1e9, respawn: 1e9 }); b.draw = moteDraw; bell.bugs.push(b); bugs.push(b); }
  /* A floating seed to ride (the lantern garden's lanterns). Step onto it and it goes: up
     and over, to where it was always going; there it waits a little, lets go, and is back. */
  const seeds = [];
  const seed = (x0, y0, x1, y1, o = {}) => {
    const s = { x0, y0, x1, y1, x: x0, y: y0, a: 0, v: 200, hold: 2.4, arc: 70, ...o, state: 'rest', u: 0, t: 0, gone: 0 };
    s.dist = hypot(x1 - x0, y1 - y0);
    // (its deck's first end is the one you can walk off: turned round, that is on the right)
    s.pl = add(makeMover(50, () => ({ x: s.x, y: s.y, a: s.a + PI }), { n: 3, r: 5, kind: 'seed' }));
    s.pl.chains[0].oneSided = 1; s.pl.noDraw = true;
    seeds.push(s); return s;
  };
  seed(S[6].A + 150, S[6].L - 76, basins[2].x0 + 70, basins[2].y - 10);
  // the pollen over the avenue: three over each station, a line rising with the terraces
  // the pollen over the avenue: a few over every other arch, out of a plain jump's reach until
  // it comes down to you. (A line of it all the way was a road in the air: the bot went the
  // length of the garden in twenty seconds and saw none of it.)
  for (const s of S) if (s.i % 2 === 1) for (const [dx, dy, big] of [[110, -350, 0], [250, -400, 1], [390, -440, 0]]) mote(s.A + dx, s.L + dy, big);

  // ------------------------------------------------------------- 3: the pool of mirrors
  // its panes: nineteen, one for every world crossed, three to a basin (four in the last)
  const panes = [];
  basins.forEach(b => { const n = b.j === NBAS - 1 ? 4 : 3, w = (BAS - 30) / n; for (let k = 0; k < n; k++) panes.push({ x0: b.x0 + 22 + w * k, x1: b.x0 + 10 + w * (k + 1), y: b.y, world: panes.length }); });
  capFlower(basins[0].x0 + 250, basins[0].y, { hue: 330 });
  capFlower(basins[4].x0 + 250, basins[4].y, { hue: 48 });
  seed(basins[3].x0 + 120, basins[3].y - 76, 7600, PLAT - 10);
  for (const j of [1, 4]) for (const [dx, dy, big] of [[60, -340, 0], [200, -400, 1], [330, -450, 0]]) mote(basins[j].x0 + dx, basins[j].y + dy, big);   // over the second basin and the fifth

  // ------------------------------------------------------------- 4: the first flower
  /* Each petal is an arm from the bud's column, and at the arm's end a flat place to stand:
     the step. Shut, every arm stands up along the column (the bud). Opening, each in turn
     swings down about its foot and lands. The step is a mover: it is put where the arm's end
     is for the last of the swing, so a petal comes down under whoever is waiting for it. */
  const F = { state: 'bud', T: 0, landed: 0, watch: 0, breath: 0, doorA: 0 };
  const treads = [];
  for (let k = 0; k < NT; k++) {
    const c = TREAD(k), ax = COL + 30, ay = min(PLAT - 40, c.y + 40 + 0.3 * (COL - c.x));
    const vx = c.x - ax, vy = c.y - ay, rest = atan2(vy, vx), lean = 0.03 + 0.2 * ((k * 4) % NT) / (NT - 1), fold = (-PI / 2 - lean) - rest;   // (shut, it leans out over the way you come, each a little differently: the bud, a tower bowed toward you)
    const tr = { k, ...c, ax, ay, vx, vy, fold, lean, phi: fold, live: false, cx: c.x, cy: 4000 + k * 40, ca: 0, landedAt: -1, openAt: -1, swing: OPEN.swing, armed: false, armT: 0 };
    // its outline, about the arm's foot, lying open: the tip, the step, the arm back to the foot, the underside
    const R0 = [c.x + HW, c.y], q = [];
    q.push([c.x - HW - 50, c.y - 18], [c.x - HW, c.y], R0);
    for (const u of [0.3, 0.6, 0.85]) q.push([R0[0] + (ax - R0[0]) * u, R0[1] + (ay - R0[1]) * u - 26 * sin(PI * u)]);
    q.push([ax, ay]);
    for (const u of [0.8, 0.5, 0.2]) q.push([R0[0] + (ax - R0[0]) * u, R0[1] + (ay - R0[1]) * u + 30 + 34 * sin(PI * u)]);
    q.push([c.x + HW * 0.3, c.y + 44], [c.x - HW * 0.7, c.y + 30]);
    tr.out = q.map(([x, y]) => [x - ax, y - ay]);
    tr.pl = add(makeMover(HW, () => ({ x: tr.cx, y: tr.cy, a: tr.ca }), { n: 5, r: 6, kind: 'petal' }));
    tr.pl.noDraw = true;
    treads.push(tr);
  }
  const placeTreads = () => {
    for (const tr of treads) {
      const c = cos(tr.phi), s = sin(tr.phi);
      tr.live = tr.phi < 0.42;
      if (tr.live) { tr.cx = tr.ax + tr.vx * c - tr.vy * s; tr.cy = tr.ay + tr.vx * s + tr.vy * c; tr.ca = tr.phi; }
      else { tr.cx = tr.x; tr.cy = 4000 + tr.k * 40; tr.ca = 0; }
    }
  };
  placeTreads();
  /* The knot: where the next petal will land, a seed of light. Strike it and the petal comes down
     at once, under you (the kill throws you up to meet it); leave it, and the petal comes in its
     own time. (The stair once built itself on a timer while you watched: nothing to do.) */
  const knot = makeBug('gnat', 0, 0, { calm: true, alive: false, respawnT: 1e9, respawn: 1e9 });
  knot.draw = (ctx, b, t) => {
    const p = 0.5 + 0.5 * sin(t * 5);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,214,150,${0.14 + 0.1 * p})`; ctx.beginPath(); ctx.arc(0, 0, 34 + 6 * p, 0, PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,200,0.5)'; ctx.beginPath(); ctx.arc(0, 0, 12, 0, PI * 2); ctx.fill();
    ctx.fillStyle = '#fffbe8'; ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(255,138,216,${0.6 + 0.4 * p})`; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let k = 0; k < 5; k++) { const a = k / 5 * PI * 2 + t * 0.9; ctx.moveTo(cos(a) * 9, sin(a) * 9); ctx.quadraticCurveTo(cos(a + 0.4) * 20, sin(a + 0.4) * 20, cos(a) * 26, sin(a) * 26); }
    ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
  };
  bugs.push(knot);

  // ------------------------------------------------------------- 5: its heart, and the door
  const door = add(makeStem(DOORX, HEART, { height: 190, seed: 62, flower: 300, goal: true, leaves: false, branches: [{ at: 0.55, ang: 1.0, len: 70 }] }));   // (low in the door: a hop takes it. Higher, a player holding right went under it and to and fro at the edge)

  // ------------------------------------------------------------- the way on: the stair of petals, and its flower
  /* Built always, used only with all fourteen petals. Until a petal has come up and lain in its
     place its step is parked far below (as the first flower's are); the flower at the top is not
     drawn and is not the goal until the stair is whole. */
  const kept = petalsKept();
  const way = { state: 'none', T: 0, all: false, n: 0, cx: 0, cy: 0, steps: [], other: { x: DOORX, y: HEART, a: 0, into: 0, look: 0 }, lit: 0 };
  for (let k = 0; k < WAYN; k++) {
    const c = WAYSTEP(k), top = k === WAYN - 1, st = { k, ...c, half: top ? 210 : 74, live: false, landedAt: -1, visited: false, cx: c.x, cy: 4600 + k * 40 };
    st.pl = add(makeMover(st.half, () => ({ x: st.cx, y: st.cy, a: 0 }), { n: top ? 6 : 4, r: 6, kind: 'petal' }));
    st.pl.noDraw = true;
    way.steps.push(st);
  }
  const wtop = way.steps[WAYN - 1];
  const onward = add(makeStem(wtop.x + 30, wtop.y, { height: 150, seed: 71, flower: 300, goal: true, leaves: false, branches: [{ at: 0.5, ang: -1.0, len: 60 }] }));
  onward.noDraw = true;
  const countPetals = () => { const n = kept.size + (kept.has('garden') ? 0 : secretPetal() ? 1 : 0); return n; };
  let secretPetal = () => false;

  // ------------------------------------------------------------- them
  // where each stands, how big, which way it faces, its colour; front: the near row, drawn over the ground
  const crowd = [];
  const stand = (x, y, s, f, o = {}) => crowd.push({ x, y, s, f, hue: floor(hash(x * 0.37) * 4), ph: hash(x) * 6, ...o });
  const OM = { x: 520, y: -2, give: 0, given: -1 };   // the other mantis: the nearest
  // (a near row once stood in front of the ground, sunk to the waist, its heads over your legs:
  // they are all behind the way now, the two long rows of the arrival a back row and a farther one)
  for (let x = 300; x < 1760; x += 160) if (abs(x - OM.x) > 110) stand(x + hash(x) * 30, -2, 0.92 + hash(x + 1) * 0.12, -1);
  for (let x = 380; x < 1760; x += 160) if (abs(x - OM.x) > 90) stand(x + hash(x) * 30 + 50, -2, 0.7 + hash(x + 2) * 0.1, -1, { far: true });
  for (const s of S) { stand(s.A - 50, s.L - 2, 0.9, s.i % 2 ? 1 : -1); stand(s.A + 330, stoneTop(s.A + 330) - 2, 0.86, s.i % 2 ? -1 : 1); }
  for (const b of basins) stand(b.x0 + 40, b.y - 2, 0.84, 1);
  for (let x = 7540; x < WALLX - 80; x += 120) stand(x, PLAT - 2, 0.9, 1, { watch: true });

  there.hang({ add, mote });
  const checkpoints = [...there.checkpoints.map(c => [c.x, c.y]), [80, 0], [1810, 0], [S[4].A + 20, S[4].L], [POOL0 + 10, PL(0)], [7500, PLAT], [COL + 40, HEART]].map(([x, y]) => ({ x, y }));
  const hints = [
    { x: 150, y: -250, title: 'THE GARDEN', line: 'you are home · nothing here can hurt you' },
    { x: 1230, y: -330, title: 'POLLEN', line: 'it comes to you · {act}' },
    { x: AV0 + 120, y: -330, title: 'THE AVENUE', line: 'everything you learned · in the order you learned it' },
    { x: POOL0 + 150, y: PL(0) - 300, title: 'THE POOL OF MIRRORS', line: 'every world you crossed · every petal you found' },   // (its line says how many: update)
    { x: 7640, y: PLAT - 330, title: 'THE FIRST FLOWER', line: '{act} the light where a petal will land · it comes to you' },
    { x: COL + 110, y: HEART - 330, title: 'THE DOOR HOME', line: '{up} the stem' },
    ...there.hints,   // (last: the pool's and the door's are found by their place in this list)
  ];
  const secrets = [
    { id: 'petal', x: OM.x - 62, y: -70, r: 100, title: 'THE LAST PETAL', line: 'given, not found' },
    { id: 'nursery', x: -1200, y: 10, r: 150, title: 'THE NURSERY', line: 'in every egg, a small world\'s light' },
    ...there.secrets,
  ];

  /* The way on, as it happens:
       gather  you stand on the heart with all fourteen: they come up out of the pool, each from
               its pane, and go round you; the other mantis comes out of the door home
       lay     one by one each goes up and lies in its place, a step; the other mantis goes up
               them ahead of you as they land
       stair   all in place: the flower at the top opens, and is the way out (the door home still
               is, for whoever goes to it); the other mantis waits by it, looks at you as you come,
               and goes in first */
  const updateWay = (dt, m, fx, alive) => {
    const W = way, O = W.other;
    if (W.state === 'none') {
      /* (as you come up the first flower's last petals, not once you stand at the heart: a player who
         walked straight across the heart went in at the door home before the stair could form. Until
         the stair is laid the door home is shut) */
      const tr = treads.find(q => riding(m, q.pl));
      if (W.all && alive && ((tr && tr.k >= NT - 3) || (m.pos.x > COL - 120 && m.pos.y < HEART + 60))) {
        W.state = 'gather'; W.T = 0; W.cx = COL + 230; W.cy = HEART - 90;
        if (fx) { fx.sfx('win'); fx.sfx('geyser'); fx.shake(3); fx.text(W.cx, W.cy - 190, 'FOURTEEN PETALS', '#ffe6a0', 24); fx.text(W.cx, W.cy - 158, 'they were the way', '#fff6d0', 14); }
      }
      return;
    }
    W.T += dt;
    const T = W.T;
    // the steps: each lies down at its time (3.4 s in, a third of a second apart), and bobs a little once it has
    for (const st of W.steps) {
      const at = WAY.leave(st.k) + WAY.fly;
      if (!st.live && T >= at) {
        st.live = true; st.landedAt = T; W.lit = st.k + 1;
        if (fx) { fx.sfx('rebound', 360 + 40 * st.k); fx.ring(st.x, st.y, `hsl(${PETALS[st.k]},100%,74%)`, 120); fx.burst(st.x, st.y, 8, [`hsl(${PETALS[st.k]},100%,74%)`, '#ffffff'], 180); }
      }
      if (st.live) { const top = st.k === WAYN - 1, since = T - st.landedAt; st.cx = st.x; st.cy = st.y + (top ? 0 : 3 * sin(T * 1.3 + st.k)) + 10 * Math.exp(-6 * since) * sin(14 * since); }
      // landed on for the first time: its world's name, and its sky, once
      if (st.live && !st.visited && alive && m.state === 'ground' && m.surf && m.surf.ch.plant === st.pl) {
        st.visited = true; st.seenAt = T;
        if (fx) { fx.sfx('checkpoint'); fx.text(st.x, st.y - 120, PETAL_NAMES[st.k], `hsl(${PETALS[st.k]},100%,78%)`, 15); }
      }
    }
    if (W.state === 'gather') world.goal = null;   // the door home shut while they lay themselves down
    if (W.state === 'gather' && W.lit >= WAYN) {
      W.state = 'stair'; world.goal = onward.flowers[0]; onward.noDraw = false; W.openT = T;
      if (fx) { fx.sfx('win'); fx.shake(4); fx.ring(wtop.x + 30, wtop.y - 150, '#ffffff', 260); }
    }
    // the door home is still a door: go to it, and it is the way out again
    if (W.state === 'stair' && alive) {
      const dN = door.flowers[0].chain.nodes, dt_ = door.nodes[dN[dN.length - 1]], h = m.headPos ? m.headPos() : m.pos;
      world.goal = (hypot(h.x - dt_.x, h.y - dt_.y) < 90 || hypot(m.pos.x - dt_.x, m.pos.y - dt_.y) < 90) ? door.flowers[0] : onward.flowers[0];
    }
    // the other mantis: out of the door home, to the first step, up them as they land, by the flower; in first
    const hop = (a, b, u) => { u = smooth(u); return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u - 70 * sin(PI * u) }; };
    if (T < 2.6) { const u = smooth((T - 0.4) / 2.2); O.x = DOORX + (max(COL + 40, W.steps[0].x) - DOORX) * u; O.y = HEART; O.a = smooth((T - 0.3) / 0.8); O.look = -0.6; O.f = -1; }
    else {
      let k = -1; for (const st of W.steps) if (st.live && T > st.landedAt + 0.25) k = st.k;
      O.k = O.k ?? -1;
      if (k > O.k && !(O.hopT >= 0)) { O.hopT = 0; O.from = { x: O.x, y: O.y }; O.to = O.k + 1; }
      if (O.hopT >= 0) {
        O.hopT += dt; const st = W.steps[O.to], tgt = { x: st.x + (O.to === WAYN - 1 ? -50 : 0), y: st.cy - 2 }, p = hop(O.from, tgt, O.hopT / 0.42);
        O.x = p.x; O.y = p.y; O.f = tgt.x < O.from.x - 4 ? -1 : tgt.x > O.from.x + 4 ? 1 : O.f; if (O.hopT >= 0.42) { O.k = O.to; O.hopT = -1; }
      }
      // up there it turns to you, and looks
      if (O.k === WAYN - 1 && O.hopT < 0) { O.f = m.pos.x < O.x ? -1 : 1; O.look = 0.8; } else O.look = O.k < 0 ? -0.6 : 0.4;
      // waiting at the top: as you come near, it looks at you, and goes in
      if (O.k === WAYN - 1 && W.state === 'stair' && (O.into > 0 || (alive && hypot(m.pos.x - O.x, m.pos.y - O.y) < 420))) {
        O.into = min(1, O.into + dt / 2.4);
        if (O.into > 0.45 && !O.went) { O.went = true; if (fx) { fx.sfx('release', 300); fx.burst(wtop.x + 30, wtop.y - 150, 18, ['#ffffff', '#ff8ad8', '#ffe6a0'], 220); } }
      }
    }
  };
  secretPetal = () => secrets[0].found;
  const poolHint = hints[3], doorHint = hints[5];
  let told = -1;
  // the hints say plainly how many petals you carry, and that the rest are hidden
  const tell = () => {
    const n = countPetals(); if (n === told) return; told = n; way.n = n; way.all = n >= WAYN;
    poolHint.line = `every world you crossed · ${n} of ${WAYN} petals found${n < WAYN ? ' · the rest are hidden, one in every world' : ''}`;
    if (!way.all) { doorHint.title = 'THE DOOR HOME'; doorHint.line = `{up} the stem · you carry ${n} of ${WAYN} petals · find them all and another way opens`; }
    else { doorHint.title = 'THE WAY ON'; doorHint.line = 'follow them up · or {up} the door home'; }
  };
  let actWas = false, t0 = 0, here = false, breathTo = null, heldAt = null;
  const seen = { w: 1700, h: 900 };   // the view as it was last drawn, in world units
  const riding = (m, pl) => m.state === 'ground' && m.surf && m.surf.ch.plant === pl;

  const world = {
    plants, bugs, water: [], ground, goal: door.flowers[0], checkpoints, checkpoint: checkpoints[0], hints, secrets,
    theme: 'garden', name: 'THE GARDEN', goalName: 'THE DOOR HOME', subtitle: 'they were waiting',
    spawn: { x: WAY0 + 90, y: -170 }, killY: 2400, bounds: { x0: WAY0, x1: XEND },
    there,
    gravity: 0.8, liftAt: (x, y, t) => x < X0 ? there.lift(x, y) : liftAt(x, y, t),
    // (the windmill's: only where it blows, or it would be still air dragging at you everywhere)
    get windAir() { return there.windy ? (x, t, y) => there.wind(x, y) : undefined; }, liftCarries: true, liftLaunch: 900, liftRise: 700, capSpark: '#ffd98a',
    waterAt() { return null; },
    // (the column is not stone to be put on top of: only the heart's own floor, from just under it)
    solidAt(x, y) { if (x >= COL - 2) return y < HEART + (x > COLR ? 50 : 130) ? HEART : null; return stoneTop(x); },
    motes, caps, vent, bell, seeds, treads, knot, flower: F, other: OM, crowd, panes, basins, stations, vine, sinceStart: () => t0, topAt: stoneTop,
    way, kept, doorGoal: door.flowers[0], onwardGoal: onward.flowers[0], onward, ripples: [],
    // where each film stands (ending.js): the floor under its feet, by its door. Home: on the heart,
    // right of the door home, on its lip past the column; onward: the way's top step, a broad landing
    endingStage: { home: { x: 10100, y: HEART }, onward: { x: WAYSTEP(WAYN - 1).x - 90, y: WAYSTEP(WAYN - 1).y } },

    update(dt, t, m, fx, inp) {
      const alive = m.state !== 'dead', act = !!(inp && inp.act), press = act && !actWas; actWas = act;
      // (the flower by the rows was open for whoever came by it: it closes once you have come over the bough)
      if (alive && m.pos.x > -760) here = true; if (inp && here) t0 += dt;
      if (m.pos.x < 900) there.update(dt, t, m, fx, inp);

      // ---- the pollen comes to you
      for (const b of motes) {
        const dx = m.pos.x - b.ox, dy = m.pos.y - 30 - b.oy, d = hypot(dx, dy) || 1;
        // within sight: out toward you, as far as two thirds of the way and never more than 260
        const k = alive && d < 460 ? min(260, d * 0.66) / d : 0, tx = b.ox + dx * k, ty = b.oy + dy * k;
        const ex = tx - b.hx, ey = ty - b.hy, e = hypot(ex, ey), step = min(e, 150 * dt);
        if (e > 0.01) { b.hx += ex / e * step; b.hy += ey / e * step; }
      }

      // ---- the bell-flower
      const held = alive && m.state === 'swing' && m.grab && m.grab.ch.plant === bell.vine;
      const hit = alive && m.strikeT > 0 && m.strikeAt && abs(m.strikeAt.x - bell.x) < 80 && m.strikeAt.y > bell.y - 40 && m.strikeAt.y < bell.y + bell.len + 40;
      bell.ringT += dt;
      if (bell.ringT > 1.4 && ((held && !bell.held) || hit)) {
        bell.ringT = 0;
        for (const b of bell.bugs) { b.alive = true; b.x = bell.x; b.y = bell.y + 60; b.vx = b.vy = 0; b.flash = 0.4; b.state = 'idle'; b.respawnT = 1e9; }
        if (fx) { fx.sfx('checkpoint'); fx.sfx('win'); fx.ring(bell.x, bell.y + 40, '#ffe6a0', 240); fx.burst(bell.x, bell.y + 60, 16, ['#ffe6a0', '#8aa8ff', '#ffffff'], 260); }
      }
      bell.held = held;
      {
        // its ring opens out into an arc, up and on over the steps, holds, and is gone
        const open = smooth(bell.ringT / 0.7);
        bell.bugs.forEach((b, i) => {
          b.hx = bell.x + (70 + 86 * i) * open; b.hy = bell.y + 60 + (150 - 62 * i - 26 * sin(i * 1.1)) * open;
          if (b.alive && bell.ringT < 0.75) { b.x = b.hx; b.y = b.hy; b.vx = b.vy = 0; }
          if (b.alive && bell.ringT > 12) { b.alive = false; b.respawnT = 1e9; }
        });
      }

      // ---- the seeds
      for (const s of seeds) {
        const on = riding(m, s.pl);
        if (s.state === 'rest') {
          if (s.gone > 0) { s.gone -= dt; continue; }
          s.y = s.y0 + 5 * sin(t * 1.3 + s.x0); s.a = 0.04 * sin(t * 0.9 + s.x0);
          if (alive && on) { s.state = 'go'; s.t = 0; s.u = 0; if (fx) { fx.sfx('release', 300); fx.burst(s.x, s.y, 10, ['#fff6d8', '#ffd98a'], 140); } }
        } else if (s.state === 'go') {
          s.t += dt;
          // slowly at first (time to settle on it), and easing in to where it is going
          s.u = min(1, s.u + dt * s.v * min(1, 0.25 + s.t / 1.2) * min(1, 0.18 + (1 - s.u) * 6) / s.dist);
          s.x = s.x0 + (s.x1 - s.x0) * s.u; s.y = s.y0 + (s.y1 - s.y0) * s.u - s.arc * sin(PI * s.u) + 5 * sin(t * 1.3 + s.x0) * (1 - s.u);
          s.a = 0.05 * sin(s.t * 1.7) * (1 - s.u);
          if (s.u >= 1) { s.state = 'hold'; s.t = 0; }
        } else if (s.state === 'hold') {
          s.t += dt; s.a *= 0.9;
          if (s.t > (on ? s.hold + 3 : s.hold)) { s.state = 'back'; s.t = 0; if (fx && abs(m.pos.x - s.x) < 900) fx.sfx('puff'); }
        } else {
          s.t += dt;
          if (s.t > 0.3) { if (on) { m.leaveSurface(); m.vel.y = 0; } s.state = 'rest'; s.x = s.x0; s.y = s.y0; s.u = 0; s.gone = 0.8; }
        }
      }

      // ---- the first flower
      if (F.state === 'bud' && alive && inp && m.pos.x > 7540 && m.pos.y < PLAT + 60) {
        F.state = 'open'; F.T = 0;
        if (fx) { fx.sfx('boom', 0.35); fx.shake(4); }
      }
      // come to the heart some other way with the flower not open (a retry, a test): it is open
      if (F.state !== 'stair' && alive && m.pos.x > COL - 120 && m.pos.y < HEART + 60) {
        if (F.state === 'bud') { F.state = 'open'; F.T = 0; }
        for (const tr of treads) if (tr.openAt < 0) { tr.openAt = F.T - 9; tr.armed = true; }
        knot.alive = false;
      }
      if (F.state !== 'bud') {
        F.T += dt; F.watch = smooth(F.T / 2.5);
        // the next to come: armed once the one under it has landed; its knot struck, it comes at once
        // (its knot is out as soon as the one under it is coming down, so a striker can go knot to
        // knot up the flower, the petals landing under the chain; left alone, each waits its time
        // from the landing of the one under it)
        let nx = null; for (const tr of treads) if (tr.openAt < 0) { nx = tr; break; }
        if (nx && (nx.k === 0 || treads[nx.k - 1].openAt >= 0)) {
          if (!nx.armed) {
            nx.armed = true; nx.armT = 0;
            if (nx.k) { Object.assign(knot, { alive: true, x: nx.x + 30, y: nx.y - 64, hx: nx.x + 30, hy: nx.y - 64, vx: 0, vy: 0, respawnT: 1e9, flash: 0.3 }); }
          }
          if (nx.k === 0 || treads[nx.k - 1].landedAt >= 0) nx.armT += dt;
          const struck = nx.k > 0 && !knot.alive;
          if (nx.k === 0 ? F.T >= OPEN.first : struck || nx.armT >= OPEN.auto) {
            nx.openAt = F.T; nx.swing = struck ? OPEN.quick : OPEN.swing; knot.alive = false; knot.respawnT = 1e9;
            if (fx && struck) { fx.sfx('release', 340 + 30 * nx.k); fx.burst(nx.x + 30, nx.y - 64, 12, ['#ffe6a0', '#ff8ad8', '#ffffff'], 220); }
            F.struck = (F.struck || 0) + (struck ? 1 : 0);
          }
        }
        for (const tr of treads) {
          // shut; the one waiting to be struck trembles
          if (tr.openAt < 0) { tr.phi = tr.fold - (tr.armed ? 0.012 * (1 + sin(F.T * 9)) : 0); continue; }
          const tau = F.T - tr.openAt, u = tau / tr.swing;
          if (u < 1) tr.phi = tr.fold * (1 - smooth(u) ** 1.6);
          else {
            // landed: it gives a little, and is still
            const s = tau - tr.swing; tr.phi = (24 / hypot(tr.vx, tr.vy)) * Math.exp(-5 * s) * sin(13 * s);
            if (tr.landedAt < 0) {
              tr.landedAt = F.T; F.landed = max(F.landed, tr.k + 1);
              if (fx && abs(m.pos.x - tr.x) < 1500) { fx.sfx('rebound', 380 + 46 * tr.k); fx.ring(tr.x, tr.y, tr.k === NT - 1 ? '#ffffff' : '#ffd98a', 150); fx.burst(tr.x, tr.y, 8, ['#ffe6a0', '#ff8ad8', '#ffffff'], 200); if (tr.k === NT - 1) { fx.sfx('win'); fx.shake(5); } }
            }
          }
        }
        if (F.state === 'open' && F.landed >= NT) F.state = 'stair';
        const last = treads[NT - 1]; F.doorA = last.landedAt >= 0 ? smooth((F.T - last.landedAt) / 1.2) : 0;
        placeTreads();
      }
      /* Under the stair, behind the calyx, there is nothing to stand on that leads anywhere:
         whoever comes down there (a leap past the last petal to have landed) is breathed back
         up, through the petals, and set down on the stair. */
      F.breath = max(0, F.breath - dt * 2);
      if (alive && m.pos.x > WALLX + 6 && m.pos.x < COL && m.pos.y > PLAT - 60 && F.landed > 0) {
        let over = null;
        for (const tr of treads) if (tr.landedAt >= 0 && abs(m.pos.x - tr.x) < HW - 24 && (!over || tr.k < over.k)) over = tr;
        const to = over || treads[F.landed - 1];
        if (m.state === 'ground') m.leaveSurface();
        if (m.state === 'lunge') { m.state = 'air'; m.lungeBug = null; }
        breathTo = to; F.breath = 1;
        if (fx && !F.breathing) { fx.sfx('geyser'); fx.burst(m.pos.x, m.pos.y, 14, ['#ffe6a0', '#ffffff'], 240); }
      }
      if (breathTo) {
        const to = breathTo;
        // up to over it, and across to it; let go once over it (from far along it is a carry, not a puff)
        const over = abs(m.pos.x - to.x) < HW - 40;
        if (!alive || m.state === 'swing' || (m.state === 'ground' && over) || (m.pos.y < to.y - 70 && over)) breathTo = null;
        else { if (m.state === 'ground') m.leaveSurface(); m.vel.y = m.pos.y < to.y - 90 ? min(0, (to.y - 90 - m.pos.y) * 4) : -820; m.vel.x = clamp((to.x - m.pos.x) * 3, -560, 560); F.breath = 1; }
      }
      // pressed against the calyx at the stair's foot, under the petals: breathed up onto the stair
      // (holding right, a player walked under the first petal to the wall and stayed there)
      if (alive && (m.state === 'ground' || m.state === 'air') && F.landed >= 2 && m.pos.x > WALLX - 46 && m.pos.x < WALLX && m.pos.y > PLAT - 140 && inp && inp.stick.x > 0.3) {
        F.press = (F.press || 0) + dt;
        if (F.press > 0.7 && !breathTo) { F.press = 0; if (m.state === 'ground') m.leaveSurface(); breathTo = treads[1]; F.breath = 1; if (fx) { fx.sfx('geyser'); fx.burst(m.pos.x, m.pos.y, 14, ['#ffe6a0', '#ffffff'], 240); } }
      } else F.press = 0;
      // clinging to the column's face (pushed into it, or fallen onto it): breathed off it onto the
      // petal level with you (a player holding right stayed on it for ever)
      if (alive && m.state !== 'swing' && m.pos.x > COL - 40 && m.pos.y > HEART + 40 && m.pos.y < PLAT - 120 && F.landed >= NT && abs(m.vel.x) < 120) {
        F.cling = (F.cling || 0) + dt;
        if (F.cling > 1 && !breathTo) {
          F.cling = 0; let to = treads[NT - 1]; for (const tr of treads) if (tr.y < m.pos.y - 20 && tr.y > to.y) to = tr;
          if (m.state === 'ground') m.leaveSurface(); m.vel.x = -200; breathTo = to; F.breath = 1; if (fx) { fx.sfx('geyser'); fx.burst(m.pos.x, m.pos.y, 14, ['#ffe6a0', '#ffffff'], 240); }
        }
      } else F.cling = 0;
      F.breathing = !!breathTo;
      // (the column is solid: nobody is inside it)
      if (alive && m.state !== 'ground' && m.pos.x > COL - 14 && m.pos.x < COLR && m.pos.y > HEART + 30) { m.pos.x = COL - 14; m.vel.x = min(0, m.vel.x); }

      // walked on to the heart's far end, pressing on: a breath of warm air lifts you into the door
      // (a player holding right went under the door's flower and stood at the end for ever)
      if (alive && (world.goal === door.flowers[0] || way.state === 'stair') && m.pos.x > XEND - 80 && m.pos.y > HEART - 260 && inp && inp.stick.x > 0.3) {
        F.endT = (F.endT || 0) + dt;
        if (F.endT > 0.6 && !(F.carry > 0)) { F.carry = 2; if (fx) { fx.sfx('geyser'); fx.burst(m.pos.x, m.pos.y + 20, 14, ['#ffe6a0', '#ffffff'], 240); } }
      } else F.endT = 0;
      if (F.carry > 0) {
        // carried, whatever the stick says, until it is at the door's flower
        F.carry -= dt; const N = door.flowers[0].chain.nodes, tp = door.nodes[N[N.length - 1]], dx = tp.x - m.pos.x, dy = tp.y + 20 - m.pos.y, d = hypot(dx, dy) || 1;
        if (!alive || d < 50) F.carry = 0; else { if (m.state === 'ground') m.leaveSurface(); m.vel.x = dx / d * 300; m.vel.y = dy / d * 300; F.breath = 1; }
      }
      // ---- the way on
      tell();
      updateWay(dt, m, fx, alive);
      // (a big jump off a petal step was shouted as REBOUND at the flower: on them it is a jump)
      if (way.state !== 'none' && m.pos.y < HEART - 60) for (const e of m.events) if (e.type === 'rebound') e.type = 'jump';
      /* come to a door's flower: held there, in its light (won in the air, the mantis fell 800 past
         the onward flower while the screen went dark) */
      const gl = world.goal;
      if (gl && alive && !heldAt) { const N = gl.chain.nodes, tip = gl.chain.plant.nodes[N[N.length - 1]], h = m.headPos(); if (hypot(h.x - tip.x, h.y - tip.y) < 78 || hypot(m.pos.x - tip.x, m.pos.y - tip.y) < 78) heldAt = { x: m.pos.x, y: m.pos.y }; }
      if (heldAt && alive && !world.film) { m.vel.x *= 0.8; m.vel.y *= 0.8; if (m.state === 'air') { m.pos.x += (heldAt.x - m.pos.x) * 0.2; m.pos.y += (heldAt.y - m.pos.y) * 0.2; } }

      // ---- the pool: rings where you walk on it
      const rp = world.ripples;
      for (let i = rp.length - 1; i >= 0; i--) { rp[i].t += dt; if (rp[i].t > 1.6) rp.splice(i, 1); }
      if (alive && m.state === 'ground' && m.pos.x > POOL0 && m.pos.x < POOL0 + BAS * NBAS && (world.rippleT = (world.rippleT || 0) - dt * (0.4 + abs(m.vel.x) / 160)) <= 0) {
        const pn = panes.find(p => m.pos.x > p.x0 - 8 && m.pos.x < p.x1 + 8);
        if (pn) { world.rippleT = 0.32; if (rp.length < 24) rp.push({ x: m.pos.x, y: pn.y, t: 0 }); }
      }

      // ---- the other mantis: it holds the petal out as you come; given, it bows
      const pet = secrets[0];
      OM.give += ((alive && abs(m.pos.x - OM.x) < 520 ? 1 : 0) - OM.give) * min(1, dt * 2.5);
      if (pet.found && OM.given < 0) OM.given = 0;
      if (OM.given >= 0) OM.given += dt;
    },

    // the garden's own tune; the rising one while the first flower opens and on its stair; nothing at the door
    music(m) {
      if (way.state !== 'none' && m.pos.y < HEART - 120) return 'first';
      if (m.pos.x > COL - 10 && m.pos.y < HEART + 40) return 'hush';
      if (F.state !== 'bud' && m.pos.x > 7300) return 'first';
      return null;
    },
    /* The camera. At the first flower it looks up the stair at the petal coming down next, but
       never so far that you leave the screen: where it looks is held inside the view about
       you, worked out from the view as it was last drawn (a phone is short: it looks less far
       up). (It once framed the whole bud from far off, and on a phone you were not on it.) */
    frame(m) {
      const x = m.pos.x, y = m.pos.y;
      if (x < X0) return there.frame(m);
      const keep = (ax, ay, kx = 0.6, ky = 0.5) => {
        const hw = seen.w / 2, hh = seen.h / 2;
        // on a phone the buttons are low on the right: look a little that way, so what you are
        // climbing to sits up and left of them
        if (seen.touch) { ax += hw * 0.16; ay += hh * 0.12; }
        return { ax: clamp(ax, x - hw * kx, x + hw * kx), ay: clamp(ay, y - 50 - hh * ky, y - 50 + hh * ky) };
      };
      // the way on: the petals coming up round you; then the step above the one you stand on
      if (way.state !== 'none' && y < HEART + 120 && x > 9300) {
        let k = 0; for (const st of way.steps) if (st.live && m.pos.y < st.y + 40) k = min(WAYN - 1, st.k + 1);
        const tg = way.state === 'gather' && way.T < WAY.leave(0) ? { x: way.cx, y: way.cy - 260 } : way.steps[k];
        return { zoom: 0.64, ...keep(tg.x, tg.y - 80, 0.5, 0.55), k: 0.8, ease: 1.2 };
      }
      // the heart: the door home whole on the screen (its top was cut off), the lip beyond it
      if (x > COL - 10 && y < HEART + 60) return { zoom: 0.72, ...keep(DOORX - 120, HEART - 250, 0.6, 0.6), k: 0.6 };
      if (x > 6900 && y < PLAT + 80) {
        /* As you come to it: the bud, a tower going up out of the top of the screen. As it opens:
           wide, while the first petals (the longest: two thousand long) come down out of the sky;
           then the petal coming next, and the next one up from where you stand on the stair */
        const near = smooth((x - 6900) / 500), climbing = y < PLAT - 70;
        if (F.state === 'bud' || (F.landed < 2 && !climbing)) {
          const tight = seen.touch ? 0.3 : 0.2;
          return { zoom: 0.68 - (0.68 - tight) * near, ...keep(9500, -2450, 0.92, 0.82), k: 0.95 * near, ease: 1.1 };
        }
        let k = min(NT - 1, F.landed);
        const tr = treads.find(tr => riding(m, tr.pl));
        if (tr) k = min(NT - 1, max(k > tr.k + 3 ? tr.k + 3 : k, tr.k + 1));
        const tx = treads[k].x, ty = treads[k].y - 60;
        return { zoom: climbing ? 0.5 : 0.42, ...keep(tx, ty), k: 0.85 * near, ease: 1.2 };
      }
      if (x > 6800) return { zoom: 0.68 };
      if (x > POOL0 - 250) return { zoom: 0.8 };
      if (x > AV0 - 200) return { zoom: 0.86 };
      return null;
    },

    drawSky(R, G, Wd, Ht) { drawSky(R, Wd, Ht); },
    drawBack(R, G, view) { seen.w = view.x1 - view.x0 - 200; seen.h = view.y1 - view.y0 - 200; seen.touch = !!G.touchUI; drawThereBack(R, view, there, G.mantis); drawBack(R, G, view, world, SC()); },
    drawMid(R, G, view) { drawThereMid(R, view, there); drawMid(R, G, view, world, SC()); },
    drawFront(R, G, view) { drawThereFront(R, view, there, G.mantis); drawFront(R, G, view, world, SC()); },
  };
  let sc = null;
  const SC = () => sc || (sc = scenery(world));
  return world;
}

/* ================================================================ drawing */
/* What never moves, built once into paths: each piece knows where it is (so only what is in
   view is drawn), what to fill and what to light. */
function scenery(w) {
  const back = [], front = [];
  const piece = (list, x0, x1) => { const q = { x0, x1, fills: [], lines: [] }; list.push(q); return q; };
  // a small flower: five petals round a point
  const blossom = (p, x, y, r, a0 = 0) => { for (let k = 0; k < 5; k++) { const a = a0 + k / 5 * PI * 2; p.moveTo(x, y); p.lineTo(x + cos(a - 0.34) * r, y + sin(a - 0.34) * r); p.lineTo(x + cos(a) * r * 1.25, y + sin(a) * r * 1.25); p.lineTo(x + cos(a + 0.34) * r, y + sin(a + 0.34) * r); p.closePath(); } };

  // ---- the arches of the avenue: two stems that lean together, and flowers all the way over
  for (const s of w.stations) {
    const q = piece(back, s.cx - 260, s.cx + 260), stems = P(), fa = P(), fb = P(), [ca, cb] = ARCH[s.i];
    const x = s.cx, L = s.L, hw = 200, h = 560;
    const at = u => { const a = PI * u; return [x - hw * cos(a) * (1 + 0.1 * sin(a)), L - h * sin(a) ** 0.72]; };
    for (const d of [0, 14]) { for (let k = 0; k <= 30; k++) { const [px, py] = at(k / 30); const sx = px + (px < x ? d : -d) * (1 - sin(PI * k / 30) * 0.7), sy = py + d * 0.6 * sin(PI * k / 30); if (k) stems.lineTo(sx, sy); else stems.moveTo(sx, sy); } }
    for (let k = 1; k < 26; k++) { const [px, py] = at(k / 26), o = 16 * sin(k * 2.4), r = 9 + 6 * hash(k * 3.1 + s.i); blossom(k % 2 ? fa : fb, px + o * 0.6, py + o * 0.5 - 4, r, k); }
    q.lines.push([stems, 'rgba(160,230,170,0.5)', '#eafff0', 1, 0.6], [fa, ca, '#ffffff', 0.9, 0.9], [fb, cb, '#ffffff', 0.9, 0.85]);
    const f1 = P(), f2 = P(); for (let k = 1; k < 26; k++) { const [px, py] = at(k / 26), o = 16 * sin(k * 2.4); (k % 2 ? f1 : f2).moveTo(px + o * 0.6 + 6, py + o * 0.5 - 4); (k % 2 ? f1 : f2).arc(px + o * 0.6, py + o * 0.5 - 4, 6, 0, PI * 2); }
    q.fills.push([f1, ca, 0.35], [f2, cb, 0.35]);
  }
  // ---- small flowers and grass along the way (the ground is bare stone to the engine: the pool is in it)
  for (let x0 = X0 + 60; x0 < POOL0; x0 += 600) {
    const q = piece(back, x0, x0 + 600), g = P(), f = P(), f2 = P();
    for (let x = x0; x < x0 + 600; x += 22) {
      const hx = x + hash(x) * 16, y = groundY(w, hx); if (y === null) continue;
      const h = 8 + hash(x * 1.7) * 16, l = (hash(x * 2.3) - 0.5) * 12;
      g.moveTo(hx, y); g.quadraticCurveTo(hx + l * 0.3, y - h * 0.6, hx + l, y - h);
      if (hash(x * 3.9) < 0.22) blossom(hash(x * 5.1) < 0.5 ? f : f2, hx + l, y - h - 3, 4.5, x);
    }
    q.lines.push([g, 'rgba(150,235,170,0.4)', '#eafff0', 0.7, 0.5], [f, ROSE, '#ffffff', 0.7, 0.8], [f2, GOLD, '#ffffff', 0.7, 0.8]);
  }
  // ---- the pool: the rim of each basin, and reeds of light at its back
  for (const b of w.basins) {
    const q = piece(back, b.x0 - 10, b.x1 + 10), e = P();
    for (let x = b.x0 + 16; x < b.x1; x += 31) { const h = 26 + 40 * hash(x * 0.71); e.moveTo(x, b.y); e.quadraticCurveTo(x + 5, b.y - h * 0.6, x + 9 * sin(x), b.y - h); }
    q.lines.push([e, 'rgba(201,168,255,0.34)', '#f4f0ff', 0.7, 0.45]);
  }
  // ---- the calyx: sepals round the foot of the bud; the outermost stands sheer at the stair's foot (it is the wall there)
  {
    const q = piece(back, WALLX - 120, COL + 10), f = P(), e = P();
    const sepal = (x0, x1, tx, ty) => {
      f.moveTo(x0, PLAT + 2); f.quadraticCurveTo(x0 - 6, (PLAT + ty) / 2, tx, ty); f.quadraticCurveTo(x1 + 20, (PLAT + ty) / 2 + 40, x1, PLAT + 2); f.closePath();
      e.moveTo(x0, PLAT + 2); e.quadraticCurveTo(x0 - 6, (PLAT + ty) / 2, tx, ty); e.quadraticCurveTo(x1 + 20, (PLAT + ty) / 2 + 40, x1, PLAT + 2);
      e.moveTo((x0 + x1) / 2, PLAT); e.quadraticCurveTo((x0 + x1) / 2 + 10, (PLAT + ty) / 2, tx, ty);
    };
    sepal(WALLX - 8, WALLX + 150, WALLX - 4, TREAD(1).y + 8);
    for (const [dx, hgt, wd] of [[-80, 620, 150], [-260, 470, 170], [-470, 340, 180], [-700, 230, 190]]) sepal(COL + dx - wd, COL + dx + wd * 0.5, COL + dx + wd * 0.35, PLAT - hgt);
    q.fills.push([f, '#1a1038', 0.94]); q.lines.push([e, 'rgba(138,232,176,0.6)', '#eafff0', 1.7, 0.6]);
  }
  // ---- the column the bud stands round: its ribs (drawn over the stone)
  {
    const q = piece(front, COL - 10, COLR + 10), e = P();
    for (let x = COL + 40; x < COLR; x += 74) { e.moveTo(x, HEART + 26); e.quadraticCurveTo(x + 16 * sin(x), (HEART + PLAT) / 2, x - 8, PLAT + 300); }
    q.lines.push([e, 'rgba(138,232,176,0.3)', '#eafff0', 1.8, 0.34]);
  }
  // ---- the heart: its stamens, a ring of them round the door
  {
    const q = piece(back, COL - 20, XEND + 20), e = P(), tips = P();
    for (let k = 0; k < 15; k++) { const x = COL + 46 + k * 44, h = 150 + 120 * sin(PI * (k + 0.5) / 15) + 30 * hash(k), l = (k - 7) * 8; if (abs(x - DOORX) < 70) continue; e.moveTo(x, HEART); e.quadraticCurveTo(x + l * 0.4, HEART - h * 0.6, x + l, HEART - h); tips.moveTo(x + l + 7, HEART - h - 4); tips.ellipse(x + l, HEART - h - 4, 7, 11, l * 0.01, 0, PI * 2); }
    q.lines.push([e, 'rgba(255,230,160,0.55)', '#ffffff', 0.9, 0.6]); q.fills.push([tips, '#ffe6a0', 0.85]);
  }
  return { back, front };
}
// the top of the ground at x (the world's one long line)
function groundY(w, x) { return w.topAt(x); }
function drawPieces(ctx, list, view) {
  for (const q of list) {
    if (q.x1 < view.x0 || q.x0 > view.x1) continue;
    for (const [p, style, a] of q.fills) { ctx.globalAlpha = a ?? 1; ctx.fillStyle = style; ctx.fill(p); }
    ctx.globalAlpha = 1;
    for (const [p, edge, core, wd, k] of q.lines) glow(ctx, p, edge, core, wd, k);
  }
}

// two suns, low: the great gold one, and its small pale companion a little above it
function drawSky(R, Wd, Ht) {
  const { ctx } = R;
  ctx.globalCompositeOperation = 'lighter';
  for (const [fx, fy, r, col] of [[0.66, 0.66, 0.1, '255,214,130'], [0.8, 0.5, 0.042, '255,170,220']]) {
    const x = Wd * fx, y = Ht * fy, rr = Ht * r;
    ctx.fillStyle = `rgba(${col},0.045)`; ctx.beginPath(); ctx.arc(x, y, rr * 3.6, 0, PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(${col},0.08)`; ctx.beginPath(); ctx.arc(x, y, rr * 2, 0, PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(${col},0.5)`; ctx.beginPath(); ctx.arc(x, y, rr * 1.12, 0, PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#fff3d0'; ctx.beginPath(); ctx.arc(Wd * 0.66, Ht * 0.66, Ht * 0.1, 0, PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe8f6'; ctx.beginPath(); ctx.arc(Wd * 0.8, Ht * 0.5, Ht * 0.042, 0, PI * 2); ctx.fill();
}

// them: those of the crowd in view, each in its colour; front: the near row
function drawCrowd(R, G, view, w, front) {
  const { ctx } = R, t = R.t, m = G.mantis, F = w.flower;
  for (const far of [true, false]) for (const c of w.crowd) {
    if (!!c.far !== far || !!c.front !== front || c.x < view.x0 - 160 || c.x > view.x1 + 160 || c.y < view.y0 - 40 || c.y > view.y1 + 260) continue;
    // its head follows you as you pass; at the first flower, once it opens, they look up at it and rise on their legs
    let look = clamp((m.pos.x - c.x) * c.f / 230, -1, 1), up = 0.12 + 0.12 * sin(t * 0.9 + c.ph);
    if (c.watch && F.watch > 0) { look += (c.f * (c.x < 8700 ? 1 : -1) - look) * F.watch * 0.7; up += F.watch * (0.75 + 0.1 * sin(t * 1.4 + c.ph)); }
    drawFigure(ctx, { x: c.x, y: c.y, s: c.s * (front ? 1 : 0.88), f: c.f, dye: DYES[c.hue], look, rise: up, alpha: far ? 0.5 : 1, glow: far ? 0.3 : 0.6 }, R.z);
  }
}

function drawBack(R, G, view, w, sc) {
  const { ctx } = R, t = R.t, see = (a, b) => b > view.x0 && a < view.x1, m = G.mantis;

  // ---- the flower the other mantis came by: behind the rows, open till you have come, and it closes
  if (see(-520, 260)) {
    const x = -90, y0 = 0, top = -185, shut = smooth((w.sinceStart() - 0.8) / 3.4), st = P(), fl = P();
    st.moveTo(x - 30, y0); st.quadraticCurveTo(x - 50, top * 0.5, x, top); st.moveTo(x - 26, y0 - 70); st.quadraticCurveTo(x - 90, y0 - 120, x - 130, y0 - 78);
    for (let k = 0; k < 9; k++) {
      // open: a wide ring; shut: every petal up along the bud
      const a0 = -PI / 2 + (k - 4) / 4 * 1.9, a = a0 + (-PI / 2 - a0) * shut * 0.86, len = 96 - 12 * shut, wd = 0.3 - 0.14 * shut;
      fl.moveTo(x, top); fl.quadraticCurveTo(x + cos(a - wd) * len * 0.62, top + sin(a - wd) * len * 0.62, x + cos(a) * len, top + sin(a) * len); fl.quadraticCurveTo(x + cos(a + wd) * len * 0.62, top + sin(a + wd) * len * 0.62, x, top);
    }
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,138,216,${0.16 * (1 - shut)})`; ctx.beginPath(); ctx.arc(x, top - 30, 130, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(90,24,84,${0.55 + 0.3 * shut})`; ctx.fill(fl);
    glow(ctx, st, 'rgba(150,235,170,0.6)', '#eafff0', 1.4, 0.7); glow(ctx, fl, ROSE, '#fff0fa', 1.3, 1 - 0.35 * shut);
  }

  // ---- the nursery: eggs, and in each a small world's light; one of them sits with them. A few lie along the way to it
  if (see(-1600, -240)) {
    const sh = P();
    ctx.globalCompositeOperation = 'lighter';
    const eggs = [[-330, 0, 0.5], [-560, 2, 0.6], [-760, 6, 0.7]];
    for (let k = 0; k < 11; k++) eggs.push([-1440 + k * 44 + hash(k) * 16, 46 - 30 * (k % 2) - 4, 0.9 + hash(k * 3) * 0.5]);
    eggs.forEach(([x, gy, s], k) => {
      const col = SKIES[(k * 7 + 3) % SKIES.length][2], hgt = 44 * s, wd = 30 * s, y = gy - hgt, pulse = 0.55 + 0.45 * sin(t * 1.2 + k * 1.7);
      ctx.fillStyle = col; ctx.globalAlpha = 0.1 * pulse; ctx.beginPath(); ctx.arc(x, y, wd * 2.6, 0, PI * 2); ctx.fill();
      ctx.globalAlpha = 0.28 + 0.3 * pulse; ctx.beginPath(); ctx.ellipse(x, y + hgt * 0.1, wd * 0.5, hgt * 0.56, 0, 0, PI * 2); ctx.fill();
      ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(x, y + hgt * 0.14, 3.4 * s, 0, PI * 2); ctx.fill();
      sh.moveTo(x, y - hgt); sh.bezierCurveTo(x + wd * 1.3, y - hgt * 0.5, x + wd * 1.1, y + hgt, x, y + hgt); sh.bezierCurveTo(x - wd * 1.1, y + hgt, x - wd * 1.3, y - hgt * 0.5, x, y - hgt);
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    glow(ctx, sh, 'rgba(255,240,220,0.7)', '#ffffff', 1, 0.7);
    drawFigure(ctx, { x: -930, y: 22, s: 0.95, f: -1, dye: LILAC, look: clamp((m.pos.x + 930) * -1 / 230, -1, 1), rise: 0.2 + 0.2 * sin(t * 0.8), glow: 0.7 }, R.z);
  }

  drawPieces(ctx, sc.back, view);

  // ---- the first flower's far petals: behind the stair, shorter, more upright; and its bud's light
  const F = w.flower;
  if (see(7400, XEND + 200)) {
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,170,220,${0.05 + 0.05 * F.watch})`;
    ctx.beginPath(); ctx.arc(COL + 30, (PLAT + HEART) / 2 - 200, 900, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    const far = P();
    for (let k = NT - 1; k >= 0; k -= 2) { const tr = w.treads[k]; petalOutline(far, tr, tr.phi * 0.9 + 0.2, 0.74, 1); }
    ctx.fillStyle = 'rgba(58,18,74,0.8)'; ctx.fill(far); glow(ctx, far, 'rgba(255,138,216,0.5)', '#fff0fa', clamp(0.62 / R.z, 1, 2.2), 0.5);
  }

  // ---- the door home: behind the flower at the heart, and through it, small and far, the meadow at night
  // (it is not there until the last petals have fallen away from it)
  // (shut, with all fourteen, until the way on is laid: the petals are the way)
  const doorA = F.doorA * (w.way.all && w.way.state !== 'stair' ? 0.3 : 1);
  if (doorA > 0.01 && see(COL - 200, XEND + 200) && view.y0 < HEART + 200) {
    const x = DOORX, y = HEART - 190, rx = 120, ry = 180, door = P(); door.ellipse(x, y, rx, ry, 0, 0, PI * 2);
    ctx.globalAlpha = doorA;
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(150,255,225,0.07)'; ctx.beginPath(); ctx.arc(x, y, 330, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.clip(door);
    ctx.fillStyle = '#041a24'; ctx.fillRect(x - rx, y - ry, rx * 2, ry * 2);
    ctx.fillStyle = '#0a3a3c'; ctx.fillRect(x - rx, y + 20, rx * 2, 60); ctx.fillStyle = '#12584a'; ctx.fillRect(x - rx, y + 62, rx * 2, 30);
    ctx.fillStyle = '#eafff4'; ctx.beginPath(); ctx.arc(x + 44, y - 92, 15, 0, PI * 2); ctx.fill();                // its moon
    ctx.fillStyle = 'rgba(234,255,244,0.8)'; for (let k = 0; k < 14; k++) ctx.fillRect(x - rx + hash(k * 3.3) * rx * 2, y - ry + hash(k * 5.7) * ry * 0.9, 1.6, 1.6);
    ctx.fillStyle = '#031014'; ctx.fillRect(x - rx, y + 92, rx * 2, ry);                                              // its ground
    const pl = P();                                                                                                 // its stems, a leaf, the first flower anyone climbed
    for (const [sx, h, l] of [[-70, 62, 6], [-34, 94, -8], [14, 70, 10], [62, 120, -4], [90, 50, 5]]) { pl.moveTo(x + sx, y + 92); pl.quadraticCurveTo(x + sx + l, y + 92 - h * 0.6, x + sx + l * 1.6, y + 92 - h); }
    pl.moveTo(x - 34, y + 50); pl.lineTo(x - 2, y + 40);
    ctx.strokeStyle = '#3df0a0'; ctx.lineWidth = 2; ctx.stroke(pl);
    ctx.fillStyle = '#ff7ae0'; ctx.beginPath(); ctx.arc(x + 62 - 6, y + 92 - 122, 6, 0, PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(200,255,150,0.9)'; for (let k = 0; k < 6; k++) ctx.fillRect(x - 90 + hash(k * 9.1) * 180 + sin(t * 0.9 + k) * 5, y + 4 + hash(k * 4.3) * 70 + cos(t * 0.7 + k * 2) * 4, 2.2, 2.2);
    ctx.restore(); ctx.globalAlpha = 1;
    glow(ctx, door, '#9dffe0', '#ffffff', 1.6, (0.85 + 0.15 * sin(t * 1.3)) * doorA);
  }

  drawWayBack(R, G, view, w);
  drawCrowd(R, G, view, w, false);

  // ---- the other mantis, the nearest: it holds the last petal out; given, it bows its head
  const O = w.other, pet = w.secrets[0];
  if (see(O.x - 200, O.x + 200)) {
    const p = P(), bow = O.given >= 0 ? smooth(O.given / 0.8) * (1 - 0.5 * smooth((O.given - 2) / 1.5)) : 0;
    const look = O.given > 2.4 ? clamp((m.pos.x - O.x) * -1 / 230, -1, 1) : 1 - 0.4 * bow;
    drawFigure(ctx, { x: O.x + 14, y: O.y, s: 1.12, f: -1, dye: MINT, look: look - bow, rise: 0.25 + 0.3 * O.give - 0.25 * bow, glow: 1 }, R.z);
    // its arm, out toward you, and the petal on it
    const hx = O.x - 30 - 34 * O.give, hy = O.y - 84 + 12 * O.give;
    p.moveTo(O.x - 12, O.y - 92); p.lineTo(O.x - 20 - 14 * O.give, O.y - 70); p.lineTo(hx, hy);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(125,255,200,0.07)'; ctx.beginPath(); ctx.arc(O.x, O.y - 60, 110, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    glow(ctx, p, MINT, '#f0fff8', 1.5, 1);
    if (!pet.found) {
      const q = P(), py = hy - 20 + sin(t * 1.6) * 3; petalPath(q, hx - 4, py, 20, 0.2 * sin(t * 0.8));
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,122,224,0.2)'; ctx.beginPath(); ctx.arc(hx - 4, py, 44, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(255,150,230,0.55)'; ctx.fill(q); glow(ctx, q, '#ff7ae0', '#fff0fa', 1.2, 1);
    }
  }
}

/* The column the bud stands round, a great stem: lit bands down it and the rings of its
   nodes, each with a sheath, so it is a thing and not a dark slab filling half the screen. */
function drawColumn(R, view) {
  if (view.x1 < COL || view.y1 < HEART) return;
  const { ctx } = R, t = R.t, y0 = max(HEART + 2, view.y0), y1 = min(PLAT + 400, view.y1); if (y1 <= y0) return;
  ctx.globalCompositeOperation = 'lighter';
  for (const [dx, w, col] of [[40, 70, 'rgba(255,138,216,0.07)'], [150, 40, 'rgba(138,232,176,0.06)'], [250, 90, 'rgba(255,214,150,0.05)'], [400, 50, 'rgba(201,168,255,0.06)']]) { ctx.fillStyle = col; ctx.fillRect(COL + dx, y0, w, y1 - y0); }
  ctx.globalCompositeOperation = 'source-over';
  const nodes = P(), sheath = P(), dots = P();
  for (let y = HEART + 180; y < PLAT; y += 260) {
    if (y < view.y0 - 60 || y > view.y1 + 60) continue;
    nodes.moveTo(COL, y); nodes.quadraticCurveTo((COL + COLR) / 2, y + 26, COLR, y);
    nodes.moveTo(COL, y + 9); nodes.quadraticCurveTo((COL + COLR) / 2, y + 35, COLR, y + 9);
    sheath.moveTo(COL + 2, y + 4); sheath.quadraticCurveTo(COL - 30, y - 50, COL - 6, y - 120); sheath.quadraticCurveTo(COL + 14, y - 60, COL + 2, y + 4);
    for (let k = 0; k < 5; k++) { const x = COL + 60 + k * 100 + 20 * sin(y + k), yy = y - 40 - 80 * hash(y * 0.1 + k); dots.moveTo(x + 3, yy); dots.arc(x, yy, 3, 0, PI * 2); }
  }
  glow(R.ctx, nodes, 'rgba(255,138,216,0.6)', '#fff0fa', 1.4, 0.6);
  ctx.fillStyle = 'rgba(42,12,52,0.9)'; ctx.fill(sheath); glow(ctx, sheath, '#8ae8b0', '#eafff0', 1.1, 0.7);
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,226,150,${0.35 + 0.15 * sin(t * 1.3)})`; ctx.fill(dots); ctx.globalCompositeOperation = 'source-over';
}

/* The way on, behind: the flower at the top of the stair of petals, every world's colour, open
   once the stair is whole (the other mantis goes into it first); and, while there are petals
   still to find, a ring of fourteen over the door home, lit for those you carry. */
function drawWayBack(R, G, view, w) {
  const { ctx } = R, t = R.t, W = w.way;
  if (W.state === 'stair') {
    const top = w.way.steps[WAYN - 1], N = w.onwardGoal.chain.nodes, q = w.onward.nodes[N[N.length - 1]];
    if (q.x > view.x0 - 300 && q.x < view.x1 + 300 && q.y > view.y0 - 300 && q.y < view.y1 + 300) {
      const open = smooth((W.T - W.openT) / 1.6), r = 120 * open;
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,240,250,0.08)'; ctx.beginPath(); ctx.arc(q.x, q.y, 260 * open, 0, PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < WAYN; i++) {
        const a = -PI / 2 + (i - (WAYN - 1) / 2) / WAYN * PI * 2 + 0.05 * sin(t * 0.7 + i), p = P();
        petalPath(p, q.x + cos(a) * r * 0.62, q.y + sin(a) * r * 0.62, r * 0.42, a + PI / 2);
        ctx.fillStyle = `hsla(${PETALS[i]},90%,60%,0.55)`; ctx.fill(p); glow(ctx, p, `hsl(${PETALS[i]},100%,76%)`, '#ffffff', 1.1, 0.9);
      }
    }
    return;
  }
  // (a wreath round the door home: it comes with the door, once the first flower is open)
  const F = w.flower, doorA = F.doorA;
  if (W.state === 'none' && doorA > 0.01 && view.x1 > COL && view.y0 < HEART && view.y1 > HEART - 450) {
    const cx = DOORX, cy = HEART - 190;
    ctx.globalAlpha = doorA;
    for (let i = 0; i < WAYN; i++) {
      const a = -PI / 2 + (i + 0.5) / WAYN * PI * 2, have = w.kept.has(PETAL_IDS[i]) || (i === WAYN - 1 && w.secrets[0].found), p = P();
      petalPath(p, cx + cos(a) * 158, cy + sin(a) * 218, 17, a + PI / 2);
      if (have) { ctx.fillStyle = `hsla(${PETALS[i]},100%,66%,0.7)`; ctx.fill(p); glow(ctx, p, `hsl(${PETALS[i]},100%,76%)`, '#ffffff', 1, 0.9); }
      else { ctx.fillStyle = 'rgba(14,6,28,0.7)'; ctx.fill(p); ctx.setLineDash([3, 4]); ctx.strokeStyle = `hsla(${PETALS[i]},40%,62%,0.55)`; ctx.lineWidth = 1.4; ctx.stroke(p); ctx.setLineDash([]); }
    }
    ctx.globalAlpha = 1;
  }
}

/* The way on, in front of the plants: the petals coming up out of the pool and round you, each
   going up to its place; the steps they make (each a petal lying open, its tread gold); and the
   other mantis going up them ahead of you. */
function drawWay(R, G, view, w) {
  const W = w.way; if (W.state === 'none') return;
  const { ctx } = R, t = R.t, T = W.T, fat = clamp(0.62 / R.z, 1, 2.2);
  for (let i = 0; i < WAYN; i++) {
    const st = W.steps[i], hue = PETALS[i];
    if (st.live) {
      if (st.cx < view.x0 - 200 || st.cx > view.x1 + 200 || st.cy < view.y0 - 100 || st.cy > view.y1 + 100) continue;
      const hw = st.half, body = P(), e = P(), since = T - st.landedAt;
      body.moveTo(st.cx - hw - 34, st.cy - 2); body.quadraticCurveTo(st.cx - hw * 0.2, st.cy + 52, st.cx + hw + 34, st.cy - 2); body.quadraticCurveTo(st.cx, st.cy + 12, st.cx - hw - 34, st.cy - 2);
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `hsla(${hue},100%,70%,${0.1 + (st.visited ? 0.08 : 0)})`; ctx.beginPath(); ctx.ellipse(st.cx, st.cy + 10, hw + 60, 46, 0, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = `hsla(${hue},85%,55%,0.82)`; ctx.fill(body); glow(ctx, body, `hsl(${hue},100%,78%)`, '#ffffff', 1 * fat, 0.9);
      e.moveTo(st.cx - hw, st.cy); e.lineTo(st.cx + hw, st.cy);
      glow(ctx, e, GOLD, GOLDC, (3 + 2 * max(0, 1 - since / 0.6)) * fat, 1);
      // stood on once: its world's sky, a moment, under it
      if (st.visited && T - st.seenAt < 2.5) { const a = 1 - (T - st.seenAt) / 2.5, [s0, s1, s2] = SKIES[5 + i] || SKIES[SKIES.length - 1]; ctx.globalAlpha = 0.55 * a; ctx.fillStyle = s1; ctx.fillRect(st.cx - hw, st.cy + 14, hw * 2, 10); ctx.fillStyle = s2; ctx.fillRect(st.cx - hw * 0.3, st.cy + 16, hw * 0.6, 3); ctx.globalAlpha = 1; }
    } else {
      // in flight: up out of its pane (far below, to the left), round you, then up to its place
      const pn = w.panes[5 + i], sx = pn ? (pn.x0 + pn.x1) / 2 : 7520, sy = (pn ? pn.y : PLAT) - 30;
      const ang = i / WAYN * PI * 2 + T * 1.4, ox = W.cx + cos(ang) * 150, oy = W.cy + sin(ang) * 70;
      const arrive = WAY.arrive(i), leave = WAY.leave(i), land = leave + WAY.fly;
      let x, y;
      if (T < arrive + 1.6) { const u = smooth((T - arrive) / 1.6); if (u <= 0) continue; x = sx + (ox - sx) * u; y = sy + (oy - sy) * u - 900 * sin(PI * u * 0.5) * (1 - u); }
      else if (T < leave) { x = ox; y = oy; }
      else { const u = smooth((T - leave) / (land - leave)); x = ox + (st.x - ox) * u; y = oy + (st.y - oy) * u - 80 * sin(PI * u); }
      if (x < view.x0 - 60 || x > view.x1 + 60 || y < view.y0 - 60 || y > view.y1 + 60) continue;
      const p = P(); petalPath(p, x, y, 18, T * 3 + i);
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `hsla(${hue},100%,70%,0.22)`; ctx.beginPath(); ctx.arc(x, y, 36, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = `hsla(${hue},100%,66%,0.75)`; ctx.fill(p); glow(ctx, p, `hsl(${hue},100%,78%)`, '#ffffff', 1.1, 1);
    }
  }
  // the other mantis, going up ahead of you; at the top it goes into the flower, and is gone
  const O = W.other;
  if (O.a > 0.01 && O.into < 1) {
    const top = W.steps[WAYN - 1], N = w.onwardGoal.chain.nodes, q = w.onward.nodes[N[N.length - 1]];
    const into = smooth(O.into < 0.45 ? 0 : (O.into - 0.45) / 0.55), x = O.x + (q.x - O.x) * into, y = O.y + (q.y + 40 - O.y) * into, sc = 1.05 * (1 - 0.8 * into);
    drawFigure(ctx, { x, y, s: sc, f: O.f || 1, dye: MINT, pose: O.into > 0.45 ? 'fly' : 'stand', phase: R.t * 2.6, look: O.look, rise: O.into > 0 ? 0.6 : 0.2, alpha: O.a * (1 - into), glow: 1 }, R.z);
  }
}

// a petal of the first flower: its outline swung by phi about its foot; k: its size about the foot; dx: pushed aside
function petalOutline(p, tr, phi, k = 1, shift = 0) {
  const c = cos(phi), s = sin(phi), ax = tr.ax + shift * 90, ay = tr.ay - shift * 30;
  tr.out.forEach(([x, y], i) => { const px = ax + (x * c - y * s) * k, py = ay + (x * s + y * c) * k; if (i) p.lineTo(px, py); else p.moveTo(px, py); });
  p.closePath();
}

function drawMid(R, G, view, w, sc) {
  const { ctx } = R, t = R.t, see = (a, b) => b > view.x0 && a < view.x1, m = G.mantis, fat = clamp(0.62 / R.z, 1, 2.2);

  // ---- the great flowers whose petals throw you: two broad petals (what you land on), more behind, a lit heart
  for (const c of w.caps) {
    if (!see(c.x - 200, c.x + 200)) continue;
    const N = c.nodes, top = P(), fill = P(), behind = P(), stalk = P(); let hx = c.x, hy = c.y;
    for (const ch of c.chains) {
      if (ch.kind !== 'cap') { stalk.moveTo(N[ch.nodes[0]].x, N[ch.nodes[0]].y); for (const i of ch.nodes) stalk.lineTo(N[i].x, N[i].y); continue; }
      const C = ch.nodes, n = C.length; hx = N[C[0]].x; hy = N[C[0]].y;
      top.moveTo(hx, hy); for (const i of C) top.lineTo(N[i].x, N[i].y);
      fill.moveTo(hx, hy); for (const i of C) fill.lineTo(N[i].x, N[i].y);
      for (let k = n - 2; k >= 0; k--) { const q = N[C[k]], u = k / (n - 1); fill.lineTo(q.x, q.y + 26 * sin(PI * min(1, u * 1.15))); }
      fill.closePath();
    }
    for (const a of [-2.5, -2.0, -1.57, -1.14, -0.64]) { const l = 96; behind.moveTo(hx, hy); behind.quadraticCurveTo(hx + cos(a - 0.3) * l * 0.6, hy + sin(a - 0.3) * l * 0.6, hx + cos(a) * l, hy + sin(a) * l); behind.quadraticCurveTo(hx + cos(a + 0.3) * l * 0.6, hy + sin(a + 0.3) * l * 0.6, hx, hy); }
    ctx.fillStyle = `hsla(${c.hue},70%,22%,0.7)`; ctx.fill(behind); glow(ctx, behind, `hsla(${c.hue},100%,70%,0.6)`, '#ffffff', 0.9, 0.55);
    glow(ctx, stalk, 'rgba(150,235,170,0.7)', '#eafff0', 2.2, 0.8);
    ctx.fillStyle = `hsla(${c.hue},80%,30%,0.92)`; ctx.fill(fill); glow(ctx, top, `hsl(${c.hue},100%,74%)`, '#ffffff', 1.7, 1);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,230,150,0.5)'; ctx.beginPath(); ctx.arc(hx, hy - 6, 9 + 2 * sin(t * 2), 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
  }

  // ---- the breath of warm air: a low flower it comes out of, and gold going up
  const V = w.vent;
  if (see(V.x - 160, V.x + 160)) {
    const lip = P(), H = V.y - V.top;
    for (let k = 0; k < 7; k++) { const a = -PI + (k + 0.5) / 7 * PI, l = 44; lip.moveTo(V.x, V.y); lip.quadraticCurveTo(V.x + cos(a - 0.26) * l * 0.6, V.y + sin(a - 0.26) * l * 0.5, V.x + cos(a) * l * 1.2, V.y + sin(a) * l * 0.6); lip.quadraticCurveTo(V.x + cos(a + 0.26) * l * 0.6, V.y + sin(a + 0.26) * l * 0.5, V.x, V.y); }
    ctx.fillStyle = 'rgba(90,30,10,0.85)'; ctx.fill(lip); glow(ctx, lip, '#ff9a4a', '#fff0d8', 1.1, 0.9);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,200,110,0.07)'; ctx.fillRect(V.x - V.w * 0.5, V.top + 80, V.w, H - 80); ctx.fillRect(V.x - V.w * 0.3, V.top + 30, V.w * 0.6, H - 30);
    for (let k = 0; k < 34; k++) {
      const u = (t * (0.5 + (k % 5) * 0.07) + k * 0.137) % 1, x = V.x + sin(k * 7.3 + t * 2 + u * 4) * V.w * 0.42 * (0.35 + u * 0.65), y = V.y - 10 - u * H;
      ctx.fillStyle = k % 3 ? `rgba(255,214,130,${0.75 * (1 - u)})` : `rgba(255,150,90,${0.6 * (1 - u)})`; ctx.fillRect(x, y, 3, 9);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---- the bell-flower: an arm out from the arch, the bell hung from it, mouth down; its clapper is the vine
  const B = w.bell;
  if (see(B.x - 200, B.x + 700)) {
    const sw = sin(t * 1.1) * 0.05 + (B.ringT < 2 ? sin(B.ringT * 17) * 0.3 * (1 - B.ringT / 2) : 0), p = P(), lipP = P();
    ctx.save(); ctx.translate(B.x, B.y - 26); ctx.rotate(sw);
    p.moveTo(0, -44); p.lineTo(0, -8);
    p.moveTo(0, -8); p.bezierCurveTo(-46, -6, -42, 62, -70, 104); p.lineTo(-44, 96); p.lineTo(-22, 112); p.lineTo(0, 98); p.lineTo(22, 112); p.lineTo(44, 96); p.lineTo(70, 104); p.bezierCurveTo(42, 62, 46, -6, 0, -8);
    lipP.moveTo(-70, 104); lipP.lineTo(-44, 96); lipP.lineTo(-22, 112); lipP.lineTo(0, 98); lipP.lineTo(22, 112); lipP.lineTo(44, 96); lipP.lineTo(70, 104);
    ctx.fillStyle = 'rgba(30,40,110,0.82)'; ctx.fill(p); glow(ctx, p, '#8aa8ff', '#f0f4ff', 1.3, 0.95); glow(ctx, lipP, '#ffc45a', '#fff6d8', 1.3, B.ringT < 2 ? 1 : 0.7);
    ctx.restore();
  }

  // ---- the seeds: a tuft of down to stand on, a seed hung under it
  for (const s of w.seeds) {
    if (s.gone > 0.4 || !see(s.x - 140, s.x + 140)) continue;
    const a = s.state === 'back' ? max(0, 1 - s.t / 0.3) : s.gone > 0 ? 1 - s.gone / 0.4 : 1, down = P(), deck = P(), pod = P();
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a); ctx.globalAlpha = a;
    deck.moveTo(-56, -3); deck.quadraticCurveTo(0, 12, 56, -3); deck.lineTo(50, 0); deck.quadraticCurveTo(0, 22, -50, 0); deck.closePath();
    for (let k = 0; k < 13; k++) { const u = (k + 0.5) / 13, an = PI * (0.08 + 0.84 * u), l = 54 + 22 * sin(k * 2.2) + 4 * sin(t * 2 + k); if (abs(u - 0.5) < 0.2) continue; down.moveTo(cos(an) * -50, 2); down.quadraticCurveTo(cos(an) * -78, -l * 0.5, cos(an) * -(92 + l * 0.2), -l - 20 * sin(an)); }
    for (let k = 0; k < 9; k++) { const an = PI * (0.15 + 0.7 * k / 8), l = 30 + 10 * sin(k * 1.9); down.moveTo(cos(an) * 30, 12); down.lineTo(cos(an) * (30 + l), 12 + sin(an) * l); }
    pod.moveTo(0, 14); pod.lineTo(0, 60); pod.moveTo(0, 60); pod.bezierCurveTo(-11, 66, -9, 92, 0, 100); pod.bezierCurveTo(9, 92, 11, 66, 0, 60);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,240,204,0.07)'; ctx.beginPath(); ctx.arc(0, -10, 110, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    glow(ctx, down, 'rgba(255,240,210,0.6)', '#ffffff', 0.7, 0.75 * a); glow(ctx, pod, '#ff5236', '#fff0cc', 1, 0.9 * a);
    ctx.fillStyle = '#3a1410'; ctx.fill(deck); glow(ctx, deck, GOLD, GOLDC, 1.5, a);
    ctx.restore(); ctx.globalAlpha = 1;
  }

  // ---- the petals, afloat on the pool, each over the pane of the world it was in: those found
  // lit, those not yet a dark outline (this world's own is lit once it is given). Gone up to the
  // heart once the way on has begun
  if (see(POOL0, 7560) && w.way.state === 'none') {
    for (let i = 0; i < PETALS.length; i++) {
      const pn = w.panes[5 + i], x = pn ? (pn.x0 + pn.x1) / 2 : 7520, yb = pn ? pn.y : PLAT;
      if (x < view.x0 - 60 || x > view.x1 + 60) continue;
      const have = w.kept.has(PETAL_IDS[i]) || (i === WAYN - 1 && w.secrets[0].found);
      const y = yb - 30 - (have ? 5 * sin(t * 1.1 + i * 1.7) : 0), p = P(); petalPath(p, x + (have ? 4 * sin(t * 0.6 + i) : 0), y, 19, have ? 0.5 * sin(t * 0.5 + i * 2.1) : 0.3);
      if (have) {
        ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `hsla(${PETALS[i]},100%,70%,0.16)`; ctx.beginPath(); ctx.arc(x, y, 38, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `hsla(${PETALS[i]},100%,66%,0.6)`; ctx.fill(p); glow(ctx, p, `hsl(${PETALS[i]},100%,74%)`, '#ffffff', 1.1, 1);
      } else {
        ctx.fillStyle = 'rgba(14,6,28,0.7)'; ctx.fill(p); ctx.setLineDash([4, 4]); ctx.strokeStyle = `hsla(${PETALS[i]},40%,60%,0.45)`; ctx.lineWidth = 1.2; ctx.stroke(p); ctx.setLineDash([]);
      }
    }
  }

  drawPetals(R, G, view, w, false);
  drawWay(R, G, view, w);
  const F = w.flower;
  if (F.breath > 0.02 && m.pos.x > WALLX && m.pos.x < COL) {
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 16; k++) { const u = (t * 1.6 + k * 0.19) % 1; ctx.fillStyle = `rgba(255,226,150,${0.7 * F.breath * (1 - u)})`; ctx.fillRect(m.pos.x + sin(k * 5.1 + t * 3) * 46, m.pos.y + 90 - u * 260, 2.6, 9); }
    ctx.globalCompositeOperation = 'source-over';
  }
}

/* The first flower's petals, both halves of it: the stair's, and the same ones turned about
   the column for its far side. One still shut, or only starting to fall, leans in over the
   column and is drawn over it (front: with the ground behind it); once it has swung clear it
   is drawn with everything else you stand on, so that whoever is on the stair is in front of
   the petal above. Each one's flat place is lit when it can be stood on. */
function drawPetals(R, G, view, w, front) {
  if (view.x1 < 7400) return;
  const { ctx } = R, F = w.flower, fat = clamp(0.62 / R.z, 1, 2.2);
  const mine = tr => (tr.phi > tr.fold - tr.lean - 0.05) === front;
  ctx.save(); ctx.translate(2 * (COL + 260), 0); ctx.scale(-1, 1);
  for (let k = NT - 1; k >= 0; k -= 2) {
    const tr = w.treads[k]; if (!mine(tr)) continue;
    const p = P(), u = k / (NT - 1), hue = 318 + 84 * u;
    petalOutline(p, tr, tr.phi);
    const open = smooth(1 - tr.phi / tr.fold);
    ctx.fillStyle = `hsla(${hue},70%,${17 + 9 * u - 8 * open}%,${0.96 - 0.5 * open})`; ctx.fill(p); glow(ctx, p, `hsla(${hue},100%,70%,0.7)`, '#fff6fa', 1.1 * fat, 0.42 - 0.2 * open);
  }
  ctx.restore();
  /* Shut (the bud) a petal is a full, solid thing; open, its long blade back to the column falls
     dark and see-through, and what is lit is what you stand on: a pale pad under a gold tread.
     (Open, the blades were sixteen bright bands across the screen, and the treads thin white
     lines at their ends that nobody could pick out: the bot climbed the column's wall.) */
  for (let k = NT - 1; k >= 0; k--) {
    const tr = w.treads[k]; if (!mine(tr)) continue;
    const p = P(), u = k / (NT - 1), hue = 318 + 84 * u, open = smooth(1 - tr.phi / tr.fold);
    petalOutline(p, tr, tr.phi);
    // (open, the long blade back to the column is a faint veil with its midrib lit, not a band of colour:
    // fifteen of them crossing read as shards, not a flower)
    ctx.fillStyle = `hsla(${hue},70%,${25 + 13 * u - 12 * open}%,${0.95 - 0.8 * open})`; ctx.fill(p);
    glow(ctx, p, `hsla(${hue},100%,${70 + 8 * u}%,0.9)`, '#fff6fa', 1.2 * fat, 0.8 - 0.62 * open);
    if (open > 0.3) { const c = cos(tr.phi), sn = sin(tr.phi), rib = P(), [ox, oy] = tr.out[2]; rib.moveTo(tr.ax, tr.ay); rib.quadraticCurveTo(tr.ax + (ox * 0.5 * c - (oy * 0.5 - 30) * sn), tr.ay + (ox * 0.5 * sn + (oy * 0.5 - 30) * c), tr.ax + ox * c - oy * sn, tr.ay + ox * sn + oy * c); glow(ctx, rib, `hsla(${hue},100%,80%,0.7)`, '#ffffff', 0.9 * fat, 0.45 * open); }
    if (tr.live) {
      const c = cos(tr.ca), s = sin(tr.ca), e = P(), pad = P(), since = tr.landedAt < 0 ? 9 : F.T - tr.landedAt;
      const at = (a, b) => [tr.cx + c * a - s * b, tr.cy + s * a + c * b];
      // the pad: the petal's broad tip, lying open, lit
      // the petal's broad rounded tip, curling up at its lip
      pad.moveTo(...at(-HW - 40, -10)); pad.quadraticCurveTo(...at(-HW - 10, 4), ...at(-HW + 20, 0)); pad.lineTo(...at(HW, 0));
      pad.quadraticCurveTo(...at(HW + 50, 2), ...at(HW + 20, 18)); pad.quadraticCurveTo(...at(0, 46), ...at(-HW * 0.7, 26)); pad.quadraticCurveTo(...at(-HW - 20, 14), ...at(-HW - 40, -10)); pad.closePath();
      for (let v = -2; v <= 2; v++) { pad.moveTo(...at(v * 40, 2)); pad.quadraticCurveTo(...at(v * 46, 16), ...at(v * 30, 32)); }
      ctx.fillStyle = `hsla(${hue},85%,${58 + 10 * u}%,0.78)`; ctx.fill(pad);
      glow(ctx, pad, `hsla(${hue},100%,82%,0.9)`, '#ffffff', 1 * fat, 0.8);
      e.moveTo(...at(-HW, 0)); e.lineTo(...at(HW, 0));
      glow(ctx, e, GOLD, GOLDC, (3.2 + 2 * max(0, 1 - since / 0.6)) * fat, 1);
    }
  }
}

function drawFront(R, G, view, w, sc) {
  const { ctx } = R, t = R.t, m = G.mantis;
  /* ---- the pool: still water, and in it the sky of every world crossed, one into the next
     along each basin (not boxed: it was read as drawers). Deep, its far bottom lost in the dark;
     its surface a bright line with light broken on it; rings where you walk; you, in it. */
  if (view.x1 > POOL0 && view.x0 < POOL0 + BAS * NBAS && view.y1 > PL(NBAS - 1) - 20) {
    const surf = P(), D = 78;
    for (const b of w.basins) {
      if (b.x1 < view.x0 || b.x0 > view.x1) continue;
      const ps = w.panes.filter(pn => pn.y === b.y), x0 = b.x0 + 4, x1 = b.x1 - 4, y = b.y;
      // the skies, side by side, each melting into the next: their horizons, and their tops under
      const hg = ctx.createLinearGradient(x0, 0, x1, 0), tg = ctx.createLinearGradient(x0, 0, x1, 0);
      ps.forEach((pn, i) => { const u = ((pn.x0 + pn.x1) / 2 - x0) / (x1 - x0), [a, bb] = SKIES[pn.world]; hg.addColorStop(clamp(u, 0, 1), bb); tg.addColorStop(clamp(u, 0, 1), a); });
      ctx.fillStyle = hg; ctx.fillRect(x0, y + 1, x1 - x0, 26);
      ctx.fillStyle = tg; ctx.fillRect(x0, y + 27, x1 - x0, D - 27);
      // depth: lighter at the top (the sky's light on it), into the dark below
      const vg = ctx.createLinearGradient(0, y, 0, y + D);
      vg.addColorStop(0, 'rgba(255,240,220,0.16)'); vg.addColorStop(0.35, 'rgba(20,8,40,0)'); vg.addColorStop(1, 'rgba(19,10,38,0.95)');
      ctx.fillStyle = vg; ctx.fillRect(x0, y + 1, x1 - x0, D);
      ctx.globalCompositeOperation = 'lighter';
      for (const pn of ps) {
        const c = SKIES[pn.world][2], wd = pn.x1 - pn.x0, sx = pn.x0 + wd * (0.3 + 0.4 * hash(pn.world * 3.1));
        // its light, far down in it, and a long wavering column of it up to the surface
        ctx.fillStyle = c; ctx.globalAlpha = 0.2; ctx.beginPath(); ctx.ellipse(sx, y + 20, 9 + 2 * sin(t * 1.3 + pn.world), 22, 0, 0, PI * 2); ctx.fill();
        ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.ellipse(sx, y + 14, 4, 6, 0, 0, PI * 2); ctx.fill();
      }
      // long slow ripples across it
      ctx.strokeStyle = 'rgba(235,245,255,0.12)'; ctx.lineWidth = 1; ctx.globalAlpha = 1; ctx.beginPath();
      for (let k = 0; k < 4; k++) { const yy = y + 8 + k * 9, ph = t * (0.6 + 0.2 * k) + k * 1.7 + b.j; ctx.moveTo(x0, yy); for (let xx = x0 + 20; xx <= x1; xx += 20) ctx.lineTo(xx, yy + 1.6 * sin(xx * 0.05 + ph)); }
      ctx.stroke();
      // light broken on the surface, drifting
      ctx.fillStyle = '#fff3d0';
      for (let k = 0; k < 9; k++) { const u = (hash(k + b.j * 13) + t * 0.02 * (k % 2 ? 1 : -1) + 1) % 1, xx = x0 + 10 + (x1 - x0 - 30) * u; ctx.globalAlpha = 0.16 + 0.14 * sin(t * 1.6 + k * 2.1 + b.j); ctx.fillRect(xx, y + 3 + (k % 3) * 3, 12 + 10 * hash(k * 5 + b.j), 1.5); }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      surf.moveTo(x0, y); surf.lineTo(x1, y);
    }
    // rings where you have walked on it
    if (w.ripples.length) {
      const rg = P();
      for (const r of w.ripples) { const u = r.t / 1.6; for (const d of [0, 0.35]) { const v = u - d; if (v <= 0) continue; const rx = 10 + 90 * v; rg.moveTo(r.x + rx, r.y + 2); rg.ellipse(r.x, r.y + 2, rx, rx * 0.12, 0, 0, PI * 2); } }
      ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(230,245,255,0.35)'; ctx.lineWidth = 1.3; ctx.stroke(rg); ctx.globalCompositeOperation = 'source-over';
    }
    // you, in it: a long soft reflection under your feet
    const pn = w.panes.find(p => m.pos.x > p.x0 - 10 && m.pos.x < p.x1 + 10);
    if (pn && m.pos.y < pn.y && m.pos.y > pn.y - 260) {
      const a = 0.42 * (1 - (pn.y - m.pos.y) / 260);
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(150,255,190,${a})`;
      ctx.beginPath(); ctx.ellipse(m.pos.x, pn.y + 14, 30, 6, 0, 0, PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(150,255,190,${a * 0.5})`; ctx.fillRect(m.pos.x - 3, pn.y + 8, 6, 36);
      ctx.globalCompositeOperation = 'source-over';
    }
    glow(ctx, surf, '#d8ecff', '#ffffff', 1.4, 0.95);
  }
  drawPieces(ctx, sc.front, view);
  drawColumn(R, view);
  drawPetals(R, G, view, w, true);
  // ---- the near row of them
  drawCrowd(R, G, view, w, true);
}

/* The garden's own tune is the meadow's: the same chords, the same rhythm, and (the tune
   being made from the mood's name) a name that makes the same tune as `meadow` does. It is
   slower here, in the Lydian, with a choir under it. `garden` is the same mood under its
   plain name (a tune of its own): the day music.js lets a mood name its tune, `calm` is
   `garden` and the other goes. */
const TUNE = { bpm: 66, steps: 16, root: 65, mode: 'lydian', prog: [0, 4, 5, 3, 0, 4, 3, 0],
  lead: { inst: 'flute', oct: 1, rhythm: 'x...x.x.x...x...', vol: 0.5 },
  bass: { inst: 'tri', pat: 'R.......5.......', vol: 0.5 },
  comp: { inst: 'pluck', kind: 'arp', pat: 'x.x.x.x.x.x.x.x.', vol: 0.2 },
  pad: { inst: 'choir', vol: 0.2 },
  drums: { shaker: '......x.......x.' }, echo: 0.42 };

export default {
  id: 'garden', name: 'THE GARDEN',
  par: 89,                       // the test bot, whole level (FULL=1 beatable): 89.4 s (from the arrival, before there was a way there: 54.6 to 61.3). Struck knot to knot, the first flower is climbed in a few seconds; left alone, about three a petal
  calm: 'meadpX',
  ambience: 'meadow',
  theme: {
    sky: [[0, '#0a0424'], [0.36, '#2a1052'], [0.64, '#6a2a7c'], [0.84, '#d87a6a'], [1, '#ffd98a']],
    body: 'none', stars: true, clouds: true, particles: 'fireflies', layerVPar: 0.16, starCol: '255,226,240',
    layerCol: ['#2a1248', '#22103e', '#1a0c34'], layerEdge: ['rgba(255,200,150,0.14)', 'rgba(255,170,220,0.22)', 'rgba(255,214,150,0.34)'], haze: '110,46,110',
    greenCol: ['#34204e', '#2a2a4a', '#1e3440'], roofCol: ['rgba(255,214,130,0.3)', 'rgba(255,214,130,0.45)', 'rgba(255,214,130,0.6)'], bloomCol: ['rgba(255,150,200,0.26)', 'rgba(255,160,214,0.36)', 'rgba(255,190,150,0.5)'],
    layerGlow: 'rgba(255,230,160,',
    stemFill: '#10082a', stemEdge: '#8ae8b0', stemCore: '#eafff0',
    leafFill: '#2a0c34', leafEdge: '#ff8ad8', leafCore: '#fff0fa', vein: 'rgba(255,138,216,0.36)',
    bladeEdge: '#ffe08a', bladeCore: '#fffbe0', vineEdge: '#c9a8ff',
    padFill: '#1a0c34', padEdge: '#c9a8ff', padCore: '#f4f0ff',
    ground: 'rock', groundFill: '#130a26', groundEdge: '#ffe6a0', groundCore: '#fffbe8', tuft: 'rgba(150,235,170,0.4)',
    water: 'rgba(20,8,44,0.93)', waterEdge: '#c9a8ff', waterCore: '#f4f0ff', glint: '255,230,170',
    facet: 'rgba(201,168,255,0.2)', cattail: '#3a1a3a', cattailEdge: '#ffd98a',
    banner: '#ffe6a0', island: '#130a26', islandEdge: 'rgba(255,230,160,0.45)',
  },
  air: { mist: '255,170,210', mistA: 0.06, rays: '255,224,160', raysA: 0.06, lantern: '255,240,214' },
  bloom: ['#ffe08a', '#ff8ad8', '#fff6d8'],
  layerItem, layerPath,
  /* In F, all of it. The garden's own (above). The first flower's: the same Lydian, quicker,
     its chords going up a step at a time, bells over the plucked notes, a drum at each bar
     as a petal lands. And at the door, nothing: a mood with no notes in it. */
  moods: {
    meadpX: TUNE, garden: TUNE,
    first: { bpm: 92, steps: 16, root: 65, mode: 'lydian', prog: [0, 1, 2, 4, 0, 1, 4, 5],
      lead: { inst: 'flute', oct: 1, rhythm: 'x.x.x...x.x.x.x.', vol: 0.5 },
      bass: { inst: 'tri', pat: 'R.......5...R.5.', vol: 0.5 },
      comp: { inst: 'bell', kind: 'arp', pat: 'x.x.x.x.x.x.x.x.', vol: 0.16, oct: 1 },
      pad: { inst: 'choir', vol: 0.24 },
      drums: { timp: 'x...............', shaker: 'x.x.x.x.x.x.x.x.' }, echo: 0.4 },
    hush: { bpm: 60, steps: 16, root: 65, mode: 'lydian', prog: [0, 0, 0, 0, 0, 0, 0, 0],
      lead: { inst: 'flute', oct: 1, rhythm: '................', vol: 0.0005 }, echo: 0.5 },
  },
  sections: [
    ['the first beds', -8620, -7120, [-8610, -170]],
    ['the ice', -7120, -5630, [-7110, -230]],
    ['the two suns', -5630, -3580, [-5620, -180]],
    ['the rocket', -3580, -2560, [-3570, -270]],
    ['the cradle and the bough', -2560, 80, [-2550, -370]],
    ['the arrival', 80, 1810],
    ['the avenue', 1810, POOL0 + 10, [1820, -40]],
    ['the pool of mirrors', POOL0 + 10, 7500, [POOL0 + 20, PL(0) - 40]],
    ['the first flower', 7500, COL + 40, [7510, PLAT - 40]],
  ],
  build,
};
