/*
 * THE BELL TOWER. World 10: a cathedral town in the middle ages, at night, in rain.
 * A vertical world: 4,200 up, and 15,000 across with the town below it. It climbs the west tower, crosses the
 * nave's roof, and climbs the great tower to the spire. Built on the map, by height.
 *
 *   THE RULE   weight rings things. Catch a bell rope (fly into it: it is caught) and
 *              swing: the bell it is tied to swings, further with every pump. Stand on a
 *              bell's lip and it rocks under you; lean with it and it swings further.
 *              A swinging lip throws you (a jump takes the lip's speed with it). The
 *              clapper inside is a small ledge that swings wider. A bell that tolls
 *              stuns the bats near it: they hang still in a line, an easy chain.
 *
 *   0  the town          -8,450 to 0: the bridge, the gate, the market, the chapel hill (town.js)
 *   1  the square        0 to 1,200, at 0: a hand bell on a post to learn on, the porch
 *   2  the ringing       1,200 to 2,600, 0 up to 1,300. LOW the ladders and the beams;
 *      chamber           MIDDLE a bell over every landing: its rope hangs on the landing
 *                        below, so it is already swinging when you get to it; its lip
 *                        throws you up a storey. HIGH the bats, bell-struck, to the roof
 *   3  the nave roof     2,600 to 4,600, 1,300 down to 1,040 and up to 1,700. LOW the
 *                        aisle's leads and the turret stair; MIDDLE the flying
 *                        buttresses, between the gargoyles' spouts (falling water washes
 *                        you off them, and beats a glide down); HIGH the gargoyles
 *                        themselves, dark until the lightning shows them, bats between
 *   4  the great tower   4,600 to 6,000, 1,700 up to 3,600. THE HOUR STRIKES as you come
 *                        in: three bells swing together (jump as one goes by under its
 *                        hanging, and land on its lip at the top of its swing): the first
 *                        throws you to a gallery, where a procession of painted figures
 *                        comes out of its door and climbs round the clock to a second;
 *                        there the great bell hangs a moment, then goes right over, full
 *                        circle, and from its top it throws you to the spire. LOW the
 *                        long ladder up the east wall (the other two bells throw you on to it)
 *   5  the spire         6,000 to 6,500, 3,600 up to 4,200: the weathercock is a mantis,
 *                        and the flower grows from the lead at its foot
 *
 * The clue: the great window of the nave. A saint with a three-cornered head, its arms
 * folded, a flower in its hands. The secrets: the scriptorium (a loft in the west tower,
 * back the way you came: a bell thrown the other way reaches it) and a petal in the
 * crown of the great bell.
 *
 * How it is made. The way up (the low way) is one line of ground from the square to the
 * spire, so walking on is always enough; it is marked `cloud`, so the engine draws none
 * of it and this file draws it as what it is (timber, stone, lead). Where it lies on
 * masonry, the masonry is a second piece of ground a hair under it, drawn by the engine.
 */
import { makeStem, makeVine, makeGround, frame, closest, advance } from '../plants.js';
import { makeBug } from '../bugs.js';
import { makeMover } from '../traps.js';
import { glow, poly, ell } from '../draw.js';   // used only inside functions (a cycle: never at load)
import { drawOther } from '../figure.js';
import { strataUnder } from '../strata.js';
import { buildTown, drawTownBack, drawTownMid, STREET, TOWN0, RIVER } from './town.js';
const { sin, cos, PI, abs, min, max, hypot, floor, sign, atan2 } = Math;
const hash = n => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };
const clamp = (v, a, b) => max(a, min(b, v));

// the colours of the place
const GOLD = '#e8b35a', GOLDC = '#fff3d0', SLATE = '#8fb0ff', SLATEC = '#e4ecff', WOOD = '#d9a05a';
const WALL = 'rgba(17,22,42,0.94)', COURSE = 'rgba(130,160,240,0.06)';
// the painted figures' colours: no green (green is the mantis)
const PAINT = ['#ff3b5c', '#3b7bff', '#ffb52e', '#b45cff', '#31d6e8', '#ff8a3b'];
const JEWEL = ['#ff3b5c', '#3b7bff', '#2fd27a', '#ffb52e', '#b45cff', '#31d6e8'];

function build() {
  const plants = [], bugs = [];
  const add = p => (plants.push(p), p);

  // ------------------------------------------------------------- the way up
  // (heights are written up from the square; y is down in the engine)
  const way = [], tags = [];
  const to = (x, h, tag) => { way.push([x, -h]); tags.push(tag); return way.length - 1; };
  // the ladders: each is hauled up until its bell is rung (or, in the great tower, its
  // hoist rope is pulled): the low way, but one the rule lets down. (seg: its piece of the way)
  const LADS = [];
  const ladder = (x, h, o) => { const seg = to(x, h, 'l'); LADS.push({ seg, u: 0, open: false, ...o }); };
  // (the town below it first: town.js. Its street is the first of the way)
  for (const [x, h] of STREET) to(x, h, 's');
  to(-378, 0, 's');
  // 2: the ringing chamber: three landings, 325 apart, a ladder to each and on to the parapet
  const LAND = [[1520, 325], [1870, 650], [2220, 975]];
  ladder(1450, 0, { bell: 1 }); to(1520, 325, 'b'); ladder(1800, 325, { bell: 2 }); to(1870, 650, 'b'); ladder(2150, 650, { bell: 3 }); to(2220, 975, 'b'); ladder(2500, 975, { bell: 4 });
  // the parapet, and from its end the flying buttresses: one line to the turret's head, over
  // three pinnacles (the way on: the aisle's leads are under them, for whoever is washed off)
  const PARA = to(2600, 1300, 'p');
  const PIN = [[3150, 1420], [3600, 1510], [4050, 1600]];
  const FLY = [[2750, 1300], [3150, 1420], [3210, 1420], [3600, 1510], [3660, 1510], [4050, 1600], [4110, 1600], [4500, 1690], [4548, 1700]];
  for (const [x, h] of FLY) to(x, h, 'fly');
  const ROOF = [[2830, 1040], [3000, 1055], [3300, 1050], [3600, 1065], [3900, 1060], [4150, 1080], [4560, 1700]];
  // 4: the great tower's floor, and the ladder up its east wall to the high gallery, by the great bell
  const TF = 1700, LAD = 5500, TOP = 2910, EW = 5940;    // (EW: the bell chamber's east wall)
  const GE = 5872;                                         // the high gallery's east end: the great bell's frame post, short of the wall
  to(4560, TF, 'f'); ladder(LAD, TF, { hoist: true }); to(LAD + 60, TOP, 'b'); to(LAD + 110, TOP, 'b');
  const WAY = Object.assign(way, { cloud: true, paved: true, under: 6 });
  // the side ways: ledges this file draws (each: its points, and what it is)
  const ledges = [];
  const ledge = (pts, kind, o = {}) => { const p = Object.assign(pts.map(([x, h]) => [x, -h]), { cloud: true, paved: true, under: 8, low: true, kind }, o); ledges.push(p); return p; };
  const PORCH = ledge([[760, 230], [1000, 230]], 'porch');
  const LOFT = ledge([[1216, 930], [1500, 930]], 'beam');
  // the gargoyles: a head to stand on, and under its mouth the spout
  const GARG = [[2940, 1640, 3030], [3470, 1730, 3560], [3770, 1800, 3860], [4200, 1890, 0]];
  for (const g of GARG) g.push(ledge([[g[0], g[1]], [g[0] + 78, g[1]]], 'garg'));
  // the great tower's galleries: where the first bells put you down (and the procession sets
  // out), and the high one, where it comes in and the ladder comes up, by the great bell
  const G1 = ledge([[4990, 2150], [5390, 2150]], 'beam'), G2 = ledge([[5380, TOP], [GE, TOP]], 'beam');
  // 5: the spire, apart from the tower: only the great bell throws you to it. Its foot, up its
  // face, the cap, and down the far face to a pinnacle
  const SPIRE = ledge([[5930, 3600], [6170, 3600], [6370, 4150], [6430, 4150], [6570, 3625], [6596, 3625]], 'spire', { low: false, under: 6 });
  // masonry: the square and the chamber's floor; the nave and the crossing (a hair under the way)
  const paved = p => Object.assign(p, { paved: true });
  // the chamber's floor runs on under the landings to its far wall, and up that wall a long
  // ladder to the parapet: the low way, slow and plain, let down by the parapet's bell
  const S1 = Object.assign([[-380, 3], [2530, 3], [2596, -1297]], { cloud: true, paved: true, under: 6 });
  // (always down: it is the slow way, and nobody is stuck at its foot. Its rope still rings the parapet's bell)
  LADS.push({ poly: S1, seg: 1, u: 1, open: true, bell: 4, long: true });
  const S2 = paved([[2600, -1037], ...ROOF.map(([x, h]) => [x, 3 - h])]);
  // the tower's walls: the east wall of its lower half, beside the ladder, up to the great
  // bell's floor; the foot of the bell chamber's east wall (the rest of it holds in update,
  // so a jump beside it is not glanced off); the spire's far pinnacle
  const WALLS = [[[LAD + 10, -TF], [LAD + 68, -TOP + 4]], [[GE + 2, -TOP + 2], [GE + 2, -TOP - 70]], [[6596, -3625], [6596, -3330]]].map(p => Object.assign(p, { slick: true, cloud: true }));
  const town = buildTown(ledge);
  const ground = add(makeGround([WAY, town.bridge, S1, S2, Object.assign([[2600, 3], [2600, -1037]], { slick: true }), ...WALLS, ...ledges]));
  const wayCh = ground.chains[0], s1Ch = ground.chains.find(c => c.poly === S1), g2Ch = ground.chains.find(c => c.poly === G2);
  for (const L of LADS) { L.poly = L.poly || WAY; L.ch = ground.chains.find(c => c.poly === L.poly); }
  const onFly = m => m.state === 'ground' && m.surf && m.surf.ch === wayCh && m.pos.x > FLY[0][0] && m.pos.x < FLY[FLY.length - 1][0];

  // ------------------------------------------------------------- bells
  /* A bell: a pivot, and on it two decks that carry you (movers): the LIP, across the
     mouth, its standing side toward the pivot (you stand in the bell's mouth), and the
     CLAPPER, a short ledge that hangs just out of the mouth, under the lip (the easy
     step up onto a bell), and swings wider and later. The great bell's is inside it, half
     way up to the crown. th is the bell's angle
     from hanging (positive to the right); amp, 0 to 1, how far it is swinging of its
     most (A); want, what your weight has asked of it. */
  const bells = [];
  const bell = (id, x, h, o = {}) => {
    const B = { id, px: x, py: -h, L: 180, hw: 55, A: 1.15, T: 2.2, sgn: 1, note: 1, ...o, amp: 0, want: 0, ph: 0, th: 0, om: 0, thc: 0, hold: 0, rung: 0, on: false, tolls: 0 };
    B.lip = add(makeMover(B.hw, () => ({ x: B.px + B.L * sin(B.th), y: B.py + B.L * cos(B.th), a: -B.th }), { r: 7, kind: 'bell' }));
    B.lipCh = B.lip.chains[0];
    B.Lc = B.great ? B.L * 0.55 : B.L + 34;
    B.clap = add(makeMover(B.great ? 34 : 18, () => ({ x: B.px + B.Lc * sin(B.thc), y: B.py + B.Lc * cos(B.thc), a: -B.thc }), { r: 5, kind: 'bell', n: 3 }));
    B.clapCh = B.clap.chains[0];
    // (stood on, but drawn here as the bell's own rim and its clapper: the engine drew each as a plank)
    B.lip.noDraw = true; B.clap.noDraw = true;
    bells.push(B); return B;
  };
  const ropes = [];
  const rope = (x, h, len, B, seed, o = {}) => { const v = add(makeVine(x, -h, { len, leaves: false, seed, r: 3.2 })); const r = { v, ch: v.chains[0], x, y: -h, len, bell: B, dir: 0, was: false, ...o }; ropes.push(r); return r; };
  // 1: the hand bell on its post, low, to learn on
  const HAND = bell('hand', 600, 170, { L: 110, hw: 42, A: 1.0, T: 1.7, note: 5 });
  rope(470, 205, 132, HAND, 3);
  // 2: the doorway bell, and one over each landing and the parapet. A bell's rope hangs
  // on the landing below it: ring it from there and it is swinging when you come up
  const B0 = bell('door', 1200, 236, { note: 1 });
  rope(985, 226, 150, B0, 4);
  const CH = [B0];
  [[1550, 561, 2], [1900, 886, 3], [2250, 1211, 4], [2630, 1536, 5]].forEach(([x, h, note], i) => {
    const B = bell('chamber' + (i + 1), x, h, { note });
    rope([1420, 1770, 2120, 2470][i], [300, 625, 950, 1275][i], 215, B, 5 + i);
    CH.push(B);
  });
  // and at the floor's far end, a rope to the parapet's bell: it lets down the long ladder
  rope(2500, 300, 215, CH[4], 14);
  // 3: the sanctus bell, in its cote on the middle pinnacle; its rope hangs at the first, and
  // a long one from the cote down to the leads: washed off, you can ring your way back up
  const SANCTUS = bell('sanctus', 3630, 1746, { note: 6 });
  rope(3180, 1640, 150, SANCTUS, 11);
  rope(3572, 1700, 560, SANCTUS, 12, { long: true });
  // 4: the hour's three, swinging together (the middle one against the others): two over
  // the tower's floor, one over the first gallery; and the great bell, by the high gallery
  const Q = [[4820, 1936, 1, 3], [5220, 1936, -1, 2], [5330, 2386, 1, 1]].map(([x, h, sgn, note], i) => bell('quarter' + (i + 1), x, h, { sgn, note, quarter: true }));
  // (its lip's east end stops short of the wall by more than a mantis: one stood there was half into the stone)
  const GREAT = bell('great', 5800, TOP + 64 + 340, { L: 340, hw: 74, great: true, note: 0 });   // (its lip a hop over the gallery)
  // the hoist of the east ladder: hung by its foot, and your weight on it lets the ladder down
  const HOIST = rope(LAD - 30, TF + 300, 215, null, 13, { hoist: true });

  // the procession: six painted figures on plinths, out of the door at the first gallery's
  // west end, up past the clock, in at the door of the high gallery (plants.js movers; hidden, they wait below)
  const PR = { x0: 5030, y0: -2206, x1: 5400, y1: -TOP - 56, v: 210, gap: 213, n: 6 };
  PR.len = hypot(PR.x1 - PR.x0, PR.y1 - PR.y0); PR.loop = PR.gap * PR.n;
  const plinths = [];
  for (let k = 0; k < PR.n; k++) {
    const P = { k, u: -1, vis: false };
    P.pl = add(makeMover(50, () => P.vis ? { x: PR.x0 + (PR.x1 - PR.x0) * P.u / PR.len, y: PR.y0 + (PR.y1 - PR.y0) * P.u / PR.len, a: 0 } : { x: 4700 + k * 120, y: 2400, a: 0 }, { r: 7, kind: 'bell', n: 3 }));
    P.ch = P.pl.chains[0];
    plinths.push(P);
  }

  // ------------------------------------------------------------- bats
  // Prey (moths to the engine; this file draws the bat, and keeps the engine from drawing
  // its moth: see drawMid). Each
  // hangs asleep at its roost, high and out of reach, and is no prey there; when a bell
  // near it tolls it falls, struck still, to its place in a line, hangs there a moment (an
  // easy chain, kill to kill), and flaps back up. So the high way is one you ring into being.
  const bats = [];
  const bat = (x, h) => { const b = makeBug('moth', x, -h, { calm: true, noTarget: true }); bugs.push(b); bats.push({ b, ax: x, ay: -h, rx: x + (hash(bats.length * 3.3) - 0.5) * 56, ry: -h - 190, ph: bats.length * 1.71, stun: 0, k: 1 }); };
  bat(830, 330); bat(960, 400);                                                   // the square: over the porch
  for (const [x, h] of [[1960, 900], [2100, 1080], [2240, 1260], [2380, 1420], [2540, 1560]]) bat(x, h);   // up the chamber, to over the parapet
  for (const [x, h] of [[3120, 1760], [3230, 1800], [3530, 1840], [3650, 1880], [3980, 1920], [4090, 1950], [4400, 1960]]) bat(x, h);   // gargoyle to gargoyle
  for (const [x, h] of [[3330, 1240], [3700, 1270]]) bat(x, h);                 // over the leads, for whoever rings the sanctus from them
  for (const [x, h] of [[5150, 2400], [5240, 2590], [5330, 2780], [5420, 2960]]) bat(x, h);   // beside the procession, all the way up: struck still by the quarters

  town.hang({ add, bell, rope, bat });

  // ------------------------------------------------------------- the spouts, the lightning
  const SPOUT = { period: 4.4, gush: 2.0 };
  const spouts = GARG.filter(g => g[2]).map((g, i) => ({ x: g[2], y: -g[1] + 14, ph: i * 1.5, on: 0 }));
  const spoutOn = (s, t) => { const u = ((t + s.ph) % SPOUT.period + SPOUT.period) % SPOUT.period; return u < SPOUT.gush ? 1 : u > SPOUT.period - 0.6 ? (u - SPOUT.period + 0.6) / 0.6 * 0.4 : 0; };
  const BOLT = 6.5;
  const flashAt = t => { const u = ((t % BOLT) + BOLT) % BOLT; return u < 0.09 ? 1 : u > 0.2 && u < 0.3 ? 0.8 : 0; };
  const revealAt = t => { const u = ((t % BOLT) + BOLT) % BOLT; return max(0, 1 - u / 2.2); };
  // the top of the masonry at x (the square, the nave, the crossing), for solidAt and the spouts
  const stoneTop = x => {
    if (x < -378) return town.top(x);
    if (x < 2590) return 3;
    if (x < 2640) return null;
    for (let i = 1; i < S2.length; i++) { const [ax, ay] = S2[i - 1], [bx, by] = S2[i]; if (x >= ax && x <= bx) return ay + (by - ay) * (x - ax) / ((bx - ax) || 1); }
    return x <= LAD ? 3 - TF : null;      // the great tower's floor (its masonry, all the way down)
  };
  const yOn = (pts, x) => { for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i]; if (x >= ax && x <= bx) return ay + (by - ay) * (x - ax) / ((bx - ax) || 1); } return null; };

  // ------------------------------------------------------------- 5: the flower
  const door = add(makeStem(6378, -4150, { height: 92, seed: 5, flower: 46, goal: true, branches: [{ at: 0.5, ang: -1.0, len: 40 }] }));

  const checkpoints = [...town.checkpoints, [80, 0], [1440, 0], [2640, 1300], [4620, TF], [6330, 4065]].map(([x, h]) => ({ x, y: -h }));
  const hints = [
    ...town.hints,
    { x: 290, y: -235, title: 'THE SQUARE', line: 'stand on a bell, lean with it, and it throws you' },
    { x: 1330, y: -250, title: 'THE RINGING CHAMBER', line: 'ring a bell and its ladder comes down · or ride its lip up a storey' },
    { x: 2700, y: -1545, title: 'THE NAVE ROOF', line: 'along the buttresses, between the spouts · washed off, a rope rings you back up' },
    { x: 4760, y: -1945, title: 'THE HOUR', line: 'ride a swinging bell up · the great bell goes right over: {jump} at the top' },
    { x: 6110, y: -3860, title: 'THE WEATHERCOCK', line: 'a flower is a door · {up} the stem' },
  ];
  const other = { x: 905, y: -628, t: -1 };          // the other mantis, on a roof behind the square
  const hour = { on: false, t0: 0, n: 0 };
  const tolls = [];                                   // sounds waiting their turn (a peal is struck in order)
  let flung = 0, pvx = 0, thunder = -1, ladG = null, greatG = null, offGreat = 0;
  const lipOf = (B, m) => m.state === 'ground' && m.surf && (m.surf.ch === B.lipCh || m.surf.ch === B.clapCh);

  const world = {
    plants, bugs, water: [{ x0: RIVER[0], x1: RIVER[1], y: -RIVER[2] }], checkpoints, hints, ground, goal: door.flowers[0],
    theme: 'belltower', name: 'THE BELL TOWER', goalName: 'THE WEATHERCOCK', subtitle: 'they rang for us, and did not know it',
    checkpoint: checkpoints[0], spawn: { x: TOWN0 + 200, y: 150 }, killY: 700, viewFloor: 480,
    bounds: { x0: TOWN0, x1: 6600 },
    waterAt: x => x > RIVER[0] && x < RIVER[1] ? -RIVER[2] : null,
    secrets: [
      { id: 'scriptorium', x: 1368, y: -975, r: 105, title: 'THE SCRIPTORIUM', line: 'in the margins, small green saints, drawn from life' },
      { id: 'petal', x: GREAT.px, y: GREAT.py + 14, r: 36, title: 'A PETAL', line: 'kept in the crown of the great bell' },
      town.secret,
    ],
    bells, ropes, bats, plinths, hour, spouts, other, ladders: LADS, town, PR, TOP,   // (for the tests, and the drawing)
    solidAt: (x, y) => stoneTop(x),

    update(dt, t, m, fx, inp) {
      this.viewFloor += ((m.pos.x < -6300 ? 480 : 240) - this.viewFloor) * min(1, dt * 3);   // (the town's river is lower than the square: the barges, and the water, in view)
      const alive = m.state !== 'dead';
      // ---- the other mantis: seen once, as you come near
      if (other.t < 0) { if (alive && abs(m.pos.x - other.x) < 760 && fx) other.t = 0; } else if (other.t < 9) other.t += dt;

      town.update(dt, t, m, fx, alive);
      // ---- the hour: it strikes as you come into the great tower, and goes on striking
      if (!hour.on && alive && m.pos.x > 4610 && m.pos.x < 6000 && m.pos.y < -(TF - 60)) {
        hour.on = true; hour.t0 = t;
        if (fx) { fx.sfx('boom', 0.9); fx.shake(9); }
      }
      const ht = hour.on ? t - hour.t0 : -1;

      // ---- the ropes: held, your swing is the bell's. A catch is a pull; every change of
      // your swing's direction another, each a third of all it can swing
      for (const r of ropes) {
        const held = m.state === 'swing' && m.grab && m.grab.ch === r.ch, B = r.bell;
        if (held && r.hoist) { const L = LADS.find(L => L.hoist); if (!L.open) openLadder(L, fx); }
        else if (held) {
          if (!r.was) { start(B, sign(m.vel.x) || 1, 1 / 3); r.dir = 0; }
          const d = abs(m.vel.x) > 70 ? sign(m.vel.x) : 0;
          if (d && d !== r.dir) { if (r.dir) { B.want = min(1, B.want + 1 / 3); if (fx) fx.ring(m.pos.x, m.pos.y, GOLD, 50); } r.dir = d; }
          B.hold = 12;
        }
        r.was = held;
        r.ch.noGrab = flung > 0;      // thrown by a bell, you go by its rope, not into it
      }

      // ---- the bells
      for (const B of bells) {
        if (B.rung > 0) B.rung -= dt;
        const th0 = B.th;
        if (B.great) {
          // dwell hanging (the clapper swinging on, to the right: the lip's near end is clear), then
          // once right over: down to the left, up, over the top going right
          const DW = 1.8, RV = 3.4, c = ht - 3;
          if (c < 0) { B.th = 0; B.thc = 0; }
          else {
            const n = floor(c / (DW + RV)), u = c - n * (DW + RV);
            if (n !== B.tolls) { B.tolls = n; hour.n = n; toll(B, m, fx, t); }
            B.turn = u >= DW;
            if (u < DW) { B.th = 0; B.thc = 0.3 * abs(sin(u * 5)) * (1 - u / DW); }
            else { const v = (u - DW) / RV; B.th = -2 * PI * (v - sin(2 * PI * v) / (2 * PI)); B.thc = B.th; }
          }
          B.amp = c < 0 ? 0 : 1;
        } else {
          const on = lipOf(B, m);
          if (B.quarter) { if (hour.on) { B.want = 1; B.hold = 2; } }
          else if (on) {
            // your weight: it rocks as you come onto it, and further as you lean with it
            if (!B.on) start(B, sign(pvx) || 1, 1 / 3);
            if (inp && abs(inp.stick.x) > 0.5 && sign(inp.stick.x) === sign(B.om || inp.stick.x)) B.want = min(1, B.want + 0.6 * dt);
            B.hold = max(B.hold, 6);
          }
          B.on = on;
          if (B.hold > 0) B.hold -= dt; else B.want = max(0, B.want - 0.12 * dt);
          B.amp += clamp(B.want - B.amp, -0.25 * dt, 0.95 * dt);
          if (B.amp > 0.002) {
            const s0 = sin(B.ph);
            if (B.quarter) B.ph = 2 * PI * ht / B.T; else B.ph += 2 * PI / B.T * dt;
            // through the bottom of its swing the clapper strikes
            if (s0 * sin(B.ph) < 0 && B.amp > 0.2) toll(B, m, fx, t);
          } else B.ph = 0;
          const a = B.sgn * B.A * B.amp;
          // (the clapper lags its bell, but hangs inside it: it strikes the wall, it does not pass through it)
          B.th = a * sin(B.ph); B.thc = B.th + clamp(a * 1.22 * sin(B.ph - 0.4) - B.th, -0.28, 0.28);
        }
        B.om = (B.th - th0) / dt;
      }
      // ---- the great bell going over: it holds you to it (a jump does nothing) until it
      // comes to the top, and there it throws you. Miss it, and you go round again
      if (greatG && alive && m.state === 'air' && GREAT.turn && GREAT.th > -2.62 && m.events.some(e => e.type === 'jump' || e.type === 'rebound')) {
        m.state = 'ground'; m.surf = { ...greatG }; m.leftCh = null; m.leftT = 0; m.passT = 0; m.airT = 0; m.held = null; m.jumpHold = false; m.pushOff = 0; m.sf = frame(m.surf); m.gs = 0; m.vel.x = m.vel.y = 0;
        if (fx && !this.heldT) { fx.text(m.pos.x, m.pos.y - 90, 'HOLD ON', GOLDC, 18); this.heldT = 1.5; }
      }
      // the throw at the top: lip or clapper, it carries you over the wall to the spire
      if (greatG && alive && m.state === 'air' && GREAT.turn && GREAT.th <= -2.62 && GREAT.th > -3.9 && m.events.some(e => e.type === 'jump' || e.type === 'rebound')) {
        m.vel.x = max(m.vel.x, 900); m.vel.y = min(m.vel.y, -820);
        if (fx) { fx.sfx('whistle'); fx.burst(m.pos.x, m.pos.y, 14, [GOLD, GOLDC, '#ffffff'], 300); }
      }
      if (this.heldT > 0) this.heldT -= dt;
      greatG = alive && m.state === 'ground' && m.surf && (m.surf.ch === GREAT.lipCh || m.surf.ch === GREAT.clapCh) ? { ...m.surf } : null;
      // fallen off the great bell as it goes over (not thrown at its top): the gallery's rail has you, not the
      // shaft below it (a fall to the tower's floor and the long ladder again was a cheap way to lose a minute)
      if (greatG) offGreat = 1.6; else if (offGreat > 0) offGreat -= dt;
      if (offGreat > 0 && alive && m.state === 'air' && m.vel.y > 0 && -m.pos.y < TOP - 30 && -m.pos.y > TOP - 400 && m.pos.x > 5200 && m.pos.x < EW) {
        const x = clamp(m.pos.x, 5420, GE - 30); offGreat = 0;
        m.pos.x = x; m.pos.y = -TOP - 30; m.vel.x = 0; m.vel.y = 0;
        m.setSurface({ ch: g2Ch, k: 0, t: (x - 5380) / (GE - 5380), side: g2Ch.oneSided || -1 }, 1, { x: 0, y: 0 });
        if (fx) fx.text(x, -TOP - 90, 'CAUGHT ON THE RAIL', GOLDC, 15);
      }
      if (greatG && GREAT.turn && GREAT.th < -2.62 && GREAT.th > -3.7 && !this.cued) { this.cued = true; if (fx) { fx.text(m.pos.x, m.pos.y - 110, 'JUMP!', '#ffe680', 30); fx.sfx('checkpoint'); } }
      if (!GREAT.turn) this.cued = false;
      // ---- on a ladder, a jump is a scramble up it, not a leap off it (push away from it to
      // leap): you climb with your hands
      if (ladG && alive && m.state === 'air' && m.events.some(e => e.type === 'jump' || e.type === 'rebound')) {
        const st = inp && inp.stick ? inp.stick : { x: 0, y: 0 };
        if (st.x * ladG.nx + st.y * ladG.ny < 0.6) {
          m.state = 'ground'; m.surf = { ...ladG.g }; m.leftCh = null; m.leftT = 0; m.passT = 0; m.airT = 0; m.held = null; m.jumpHold = false; m.pushOff = 0; m.vel.x = m.vel.y = 0;
          const longL = m.surf.ch === s1Ch || (m.surf.ch === wayCh && m.surf.k === LADS.find(L => L.hoist).seg); advance(m.surf, longL ? 22 : 46); m.sf = frame(m.surf); m.gs = longL ? 120 : 230;
          if (fx) fx.sfx('step', 0.6);
        }
      }
      ladG = null;
      // the long ladder up the far wall is old and steep: slow going, a rung at a time
      const onLong = alive && m.state === 'ground' && m.surf && m.surf.ch === s1Ch && m.surf.k === 1;
      s1Ch.sticky = onLong ? 0.55 : undefined;
      // and so is the long one up the great tower's east wall, beside the hour: the slow way round it
      const HL = LADS.find(L => L.hoist), onHoist = alive && m.state === 'ground' && m.surf && m.surf.ch === wayCh && m.surf.k === HL.seg;
      wayCh.sticky = onHoist ? 0.55 : undefined;
      // and at its head, on along the parapet (ground does not hand you on to other ground by itself)
      if (onLong && m.surf.t > 0.96 && inp && inp.stick.x > -0.3) m.setSurface({ ch: wayCh, k: PARA, t: 0.03, side: wayCh.oneSided || -1 }, 1, inp.stick);
      // the chamber's floor runs on under the first ladder: from it, {up} at the ladder's foot takes it
      const L1 = LADS[0];
      if (L1.open && alive && m.state === 'ground' && m.surf && m.surf.ch === s1Ch && inp && inp.stick.y < -0.5 && abs(m.pos.x - WAY[L1.seg][0] - 20) < 40) {
        m.setSurface({ ch: wayCh, k: L1.seg, t: 0.06, side: wayCh.oneSided || -1 }, 1, inp.stick);
      }
      // ---- the ladders: one comes down when its bell swings (or its hoist is pulled), and
      // until then there is nothing there to climb: you stop at its foot (or its head)
      for (const L of LADS) {
        // (a chamber ladder wants its bell really rung: a catch and a pump, not a brush past its rope.
        // The long ladder to the parapet, the slow way, comes down for any touch of its rope)
        if (!L.open && L.bell && CH[L.bell].amp > (L.long ? 0.2 : 0.55)) openLadder(L, fx);
        L.u = min(1, L.u + (L.open ? dt * 2.2 : 0));
        const onIt = alive && m.state === 'ground' && m.surf && m.surf.ch === L.ch && m.surf.k === L.seg;
        if (!L.open && onIt) {
          const Pp = L.poly, len = hypot(Pp[L.seg + 1][0] - Pp[L.seg][0], Pp[L.seg + 1][1] - Pp[L.seg][1]), t0 = 16 / len, t1 = 1 - 16 / len, t = m.surf.t;
          if (t > t0 && t < t1) {
            if (L.was !== undefined && L.was <= t0 + 0.02) { m.surf.t = t0; m.gs = min(0, m.gs); }
            else if (L.was !== undefined && L.was >= t1 - 0.02) { m.surf.t = t1; m.gs = max(0, m.gs); }
            else { const f = frame(m.surf); m.leaveSurface(); m.leftT = 0.05; m.vel.x = f.nx * 90; m.vel.y = max(60, m.vel.y); }
          }
        }
        L.was = onIt && m.state === 'ground' ? m.surf.t : undefined;
        if (onIt && L.open && m.state === 'ground') {
          const a = L.poly[L.seg], b = L.poly[L.seg + 1], l = hypot(b[0] - a[0], b[1] - a[1]), sd = m.surf.side;
          ladG = { g: { ...m.surf }, nx: -(b[1] - a[1]) / l * sd, ny: (b[0] - a[0]) / l * sd };
        }
      }
      // the great tower's east walls hold, whatever you are swinging on: nothing gets in
      // beside the ladder, or out through the wall under the spire
      if (alive) {
        // (by the high gallery and the great bell's lip, the bell's frame post holds, short of the wall)
        const h = -m.pos.y, wx = h < TOP - 8 && h > TF - 40 ? LAD + 10 + 58 * (h - TF) / (TOP - TF) : h <= TOP + 230 && h > TOP - 20 ? GE + 28 : h < 3590 && h > TOP - 20 ? EW : null;
        if (wx !== null && m.pos.x > wx - 22 && m.pos.x < wx + 400) {
          if (m.state === 'swing') m.release(false);
          if (m.state !== 'ground') { m.pos.x = wx - 24; m.vel.x = min(m.vel.x, 0) - 60; }
        }
      }
      // the petal is in the great bell's crown, and goes round with it
      const pet = this.secrets.find(s => s.id === 'petal'); pet.x = GREAT.px + 14 * sin(GREAT.th); pet.y = GREAT.py + 14 * cos(GREAT.th);
      // a peal is struck in order, not all in one tick
      for (let i = tolls.length - 1; i >= 0; i--) if (t >= tolls[i].t) { if (fx) { if (tolls[i].note < 0) fx.sfx('boom', 0.25); else fx.sfx('kill', tolls[i].note); } tolls.splice(i, 1); }

      // ---- the procession
      for (const P of plinths) {
        const s = hour.on ? ht * PR.v - P.k * PR.gap : -1, u = s < 0 ? -1 : s % PR.loop;
        P.vis = u >= 0 && u < PR.len; P.u = u;
        // at its door a figure goes in, and you do not
        if (m.state === 'ground' && m.surf && m.surf.ch === P.ch && (!P.vis || u > PR.len - 7)) m.leaveSurface();
      }

      // ---- the bats
      for (const q of bats) {
        const b = q.b; if (b.x > 1e6) b.x = q.sx;        // (a frame that never finished: see drawMid)
        if (q.stun > 0) q.stun -= dt;
        q.k += ((q.stun > 0 ? 0 : 1) - q.k) * min(1, dt * (q.stun > 0 ? 9 : 1.6));
        const e = q.k * q.k * (3 - 2 * q.k), fl = sin(PI * q.k);          // (in between, it flutters)
        const tx = q.ax + (q.rx - q.ax) * e + fl * sin(t * 6 + q.ph) * 26, ty = q.ay + (q.ry - q.ay) * e + fl * cos(t * 7.3 + q.ph) * 14;
        b.hx = tx; b.hy = ty; b.noTarget = q.k > 0.35;
        if (b.alive) { const k = min(1, dt * 14); b.x += (tx - b.x) * k; b.y += (ty - b.y) * k; b.vx = b.vy = 0; }
      }

      // ---- the spouts: falling water. It washes you off a buttress, and beats down anything in the air
      for (const s of spouts) {
        s.on = spoutOn(s, t);
        if (s.on < 1 || !alive || abs(m.pos.x - s.x) > 30 || m.pos.y < s.y) continue;
        if (onFly(m)) { m.leaveSurface(); m.vel.y = 260; m.vel.x *= 0.3; if (fx) { fx.sfx('splash'); fx.text(m.pos.x, m.pos.y - 60, 'WASHED OFF', '#bcd4ff', 15); } }
        else if ((m.state === 'air' || m.state === 'lunge') && m.pos.y < (stoneTop(s.x) ?? 0) - 40) {
          // jumped through it over a buttress, it beats you down past the buttress to the leads (the slow way on)
          const fy = yOn(FLY.map(([x, h]) => [x, -h]), m.pos.x);
          if (fy !== null && m.pos.y < fy && m.pos.y > fy - 160 && abs(m.pos.x - s.x) < 26) { m.pos.y = fy + 26; m.vel.y = max(m.vel.y, 420); m.vel.x *= 0.3; if (fx) { fx.sfx('splash'); fx.text(m.pos.x, m.pos.y - 60, 'WASHED OFF', '#bcd4ff', 15); } }
          else { m.vel.y = min(900, m.vel.y + 3600 * dt); m.vel.x *= 1 - min(1, 4 * dt); m.glideT = 0; }
        }
      }
      // ---- thunder after the lightning
      const bn = floor(t / BOLT);
      if (bn !== thunder) { thunder = bn; if (fx && t % BOLT < 0.2) tolls.push({ t: t + 0.7, note: -1 }); }

      // ---- thrown: for a moment after leaving a lip at speed
      if (flung > 0) flung -= dt;
      if (m.state === 'air' && this.wasLip && hypot(m.vel.x, m.vel.y) > 700) flung = 1.1;
      if (m.state === 'ground' || m.state === 'swing') flung = 0;
      this.wasLip = m.state === 'ground' && m.surf && m.surf.ch.plant.kind === 'bell';
      pvx = m.vel.x;
      this.t = t; this.flash = flashAt(t); this.reveal = revealAt(t);
    },

    // the hour's music while it strikes and you are in the tower; a peal's while a bell near you swings
    music(m) {
      if (hour.on && m.pos.x > 4560 && m.pos.x < 6010 && m.pos.y < -(TF - 80)) return 'hour';
      for (const B of bells) if (!B.great && !B.quarter && B.amp > 0.3 && abs(B.px - m.pos.x) < 900 && abs(B.py - m.pos.y) < 700) return 'peal';
      return null;
    },
    // the great bell is big: when you are up at it, all of it is in view
    frame(m) {
      const { x, y } = m.pos;
      // on the spire: the flower and the weathercock over it in view, whatever the screen
      if (x > EW && y < -3560) return { zoom: 0.6, ax: (x + 6400) / 2, ay: (y - 4600) / 2, k: 0.75, ease: 1.6 };
      if (!hour.on || y > -2790 || x < 4640 || x > 6200 || y < -3800) return null;
      return { zoom: 0.72, ax: (x + GREAT.px) / 2, ay: (y + GREAT.py) / 2, k: 0.55 };
    },

    drawSky(R, G, Wd, Ht) { drawSky(R, this, Wd, Ht); },
    drawBack(R, G, view) { drawTownBack(R, this, view, town); drawBack(R, this, view, D); },
    drawMid(R, G, view) { drawTownMid(R, this, view, town); drawMid(R, this, view, D); },
    drawFront(R, G, view) { drawFront(R, this, view, D); },
  };
  // what the drawing needs to know of the build
  const D = { EW, GE, WAY, S1, tags, ledges, LADS, ropes, TOP, SPIRE, LAND, ROOF, PIN, GARG, FLY, TF, LAD, PR, HAND, B0, CH, SANCTUS, Q, GREAT, G1, G2, LOFT, PORCH, stoneTop, yOn };

  function openLadder(L, fx) {
    L.open = true;
    if (fx) { const a = L.poly[L.seg], b = L.poly[L.seg + 1]; fx.sfx('release', 200); fx.shake(3); fx.burst((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 10, [GOLD, GOLDC], 160); }
  }
  function start(B, dir, amt) {
    if (B.amp < 0.05) B.ph = dir * B.sgn > 0 ? 0 : PI;
    B.want = max(B.want, amt); B.hold = 12;
  }
  function toll(B, m, fx, t) {
    B.rung = 0.6;
    for (const q of bats) if (hypot(q.ax - B.px, q.ay - B.py) < 1250) q.stun = 3.2;
    if (!fx || abs(m.pos.x - B.px) > 1300 || abs(m.pos.y - B.py) > 900) return;
    if (B.great) { fx.sfx('boom', 0.6); fx.sfx('kill', 1); fx.shake(7); fx.ring(B.px, B.py + B.L, GOLD, 300); const n = (hour.n % 12) + 1; fx.text(B.px, B.py - 60, ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][n - 1], GOLDC, 30); return; }
    tolls.push({ t: t + (B.quarter ? 0.09 * B.note : 0), note: B.note });
    fx.ring(B.px + B.L * sin(B.th), B.py + B.L * cos(B.th), GOLD, 90);
  }
  return world;
}

/* ================================================================ drawing */
const inX = (v, x0, x1) => x1 > v.x0 && x0 < v.x1;
const inBox = (v, x0, y0, x1, y1) => x1 > v.x0 && x0 < v.x1 && y1 > v.y0 && y0 < v.y1;
function line(p, x0, y0, x1, y1) { p.moveTo(x0, y0); p.lineTo(x1, y1); }
// a pointed (gothic) arch, standing on y, w wide, h to its point
function lancet(x, y, w, h) {
  const p = new Path2D(), s = h - w * 0.75;
  p.moveTo(x - w / 2, y); p.lineTo(x - w / 2, y - s);
  p.quadraticCurveTo(x - w / 2, y - h * 0.86, x, y - h); p.quadraticCurveTo(x + w / 2, y - h * 0.86, x + w / 2, y - s);
  p.lineTo(x + w / 2, y); p.closePath();
  return p;
}
// a wall: its fill, and the courses of its stone
function wall(ctx, v, x0, y0, x1, y1, fill = WALL) {
  if (!inBox(v, x0, y0, x1, y1)) return false;
  ctx.fillStyle = fill; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  const c = new Path2D(), ya = max(y0, floor(v.y0 / 60) * 60), yb = min(y1, v.y1), xa = max(x0, v.x0), xb = min(x1, v.x1);
  for (let y = ya; y < yb; y += 60) {
    if (y <= y0) continue;
    line(c, xa, y, xb, y);
    const off = (y / 60) % 2 ? 0 : 70;
    for (let x = floor(xa / 140) * 140 + off; x < xb; x += 140) if (x > x0 && x < x1) line(c, x, y, x, min(y1, y + 60));
  }
  ctx.strokeStyle = COURSE; ctx.lineWidth = 1.2; ctx.stroke(c);
  return true;
}
// a candle: a flame and what it lights
function candle(ctx, x, y, t, k = 1) {
  const f = 0.8 + 0.2 * sin(t * 9 + x) * sin(t * 5.3 + x * 0.3);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = `rgba(255,190,90,${0.05 * f * k})`; ctx.beginPath(); ctx.arc(x, y - 6, 90, 0, PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(255,200,110,${0.12 * f * k})`; ctx.beginPath(); ctx.arc(x, y - 6, 34, 0, PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(255,236,170,${0.95 * k})`; ctx.beginPath(); ctx.ellipse(x, y - 8, 2.6, 6 * f, 0, 0, PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = 'rgba(230,220,200,0.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 14); ctx.stroke();
}
// a small mantis figure, upright, facing f (the other one; the weathercock; the saint's kin)
function mantisFigure(ctx, x, y, s, f, col, core, head = 0, a = 1) {
  const p = new Path2D(), X = (u, w) => [x + u * s * f, y + w * s];
  const M = (q, ...pts) => { q.moveTo(...pts[0]); for (const pt of pts.slice(1)) q.lineTo(...pt); };
  M(p, X(-16, 0), X(-6, -22), X(2, -52));                               // abdomen up to the thorax
  M(p, X(-6, -22), X(-13, 0)); M(p, X(-3, -26), X(4, 0));               // legs
  M(p, X(2, -52), X(14, -40), X(8, -30), X(16, -24));                   // a foreleg, folded
  const hx = 2 + 7 * cos(head), hd = poly([X(hx - 7, -62), X(hx + 7, -62), X(hx + 1.5 * cos(head), -50)]);
  M(p, X(hx - 4, -62), X(hx - 11, -76)); M(p, X(hx + 4, -62), X(hx + 9, -78));   // antennae
  glow(ctx, p, col, core, 1.1 * s, a); ctx.fillStyle = `rgba(10,24,16,${a})`; ctx.fill(hd); glow(ctx, hd, col, core, 1 * s, a);
}

function drawSky(R, w, Wd, Ht) {
  const { ctx } = R, t = R.t;
  if (R.fireflies.length) R.fireflies.length = 0;      // no fireflies in the rain (they are rebuilt with the next theme)
  // rain cloud, torn, going over the moon
  for (let k = 0; k < 6; k++) {
    const span = Wd * 1.8, x = (((hash(k) * span + t * (9 + 6 * hash(k + 3)) - R.cam.x * R.z * 0.02) % span) + span) % span - Wd * 0.4;
    const y = Ht * (0.08 + 0.42 * hash(k + 7)), rx = Wd * (0.22 + 0.2 * hash(k + 11)), ry = Ht * (0.035 + 0.04 * hash(k + 13));
    ctx.fillStyle = `rgba(6,9,20,${0.55 + 0.25 * hash(k + 17)})`;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, PI * 2); ctx.ellipse(x + rx * 0.5, y + ry * 0.5, rx * 0.7, ry * 0.8, 0, 0, PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(150,175,255,0.07)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, PI * 1.05, PI * 1.95); ctx.stroke();
  }
  const fl = w.flash || 0;
  if (fl > 0) {
    ctx.fillStyle = `rgba(190,205,255,${0.3 * fl})`; ctx.fillRect(0, 0, Wd, Ht);
    // the bolt: where this one fell
    const n = floor(t / 6.5), bx = Wd * (0.15 + 0.7 * hash(n * 3.1));
    const p = new Path2D(); let x = bx, y = 0; p.moveTo(x, y);
    for (let i = 1; i <= 9; i++) { x += (hash(n + i * 1.7) - 0.5) * Wd * 0.07; y = Ht * 0.6 * i / 9; p.lineTo(x, y); if (i === 5) { p.moveTo(x, y); p.lineTo(x + Wd * 0.05, y + Ht * 0.12); p.moveTo(x, y); } }
    glow(ctx, p, '#b8c8ff', '#ffffff', 2.2 * R.dpr, fl);
  }
}

// a bell: its headstock, its body behind the lip, the clapper's rod. Drawn behind the plants.
function drawBell(R, B, t) {
  const { ctx } = R, L = B.L, hw = B.hw, th = B.th;
  // the headstock and what it hangs from
  const hs = new Path2D(), w = B.great ? 150 : hw * 1.5;
  hs.rect(B.px - w, B.py - 12, w * 2, 16);
  if (!B.great) { line(hs, B.px - w + 8, B.py - 12, B.px - w + 8, B.py - 90); line(hs, B.px + w - 8, B.py - 12, B.px + w - 8, B.py - 90); line(hs, B.px - w + 8, B.py - 90, B.px + w - 8, B.py - 90); }
  ctx.fillStyle = '#1a120a'; ctx.fill(hs); glow(ctx, hs, WOOD, '#ffe6c0', 0.8, 0.5);
  ctx.save(); ctx.translate(B.px, B.py); ctx.rotate(-th);
  if (B.great) {
    // the wheel it is rung by
    const wh = new Path2D(); wh.arc(0, 0, 215, 0, PI * 2);
    for (let k = 0; k < 8; k++) { const a = k * PI / 4; line(wh, 0, 0, cos(a) * 215, sin(a) * 215); }
    glow(ctx, wh, WOOD, '#ffe6c0', 0.9, 0.14);
  }
  const body = poly([[-0.2 * L, 0.06 * L], [-0.27 * L, 0.3 * L], [-0.33 * L, 0.62 * L], [-hw * 0.94, 0.9 * L], [-hw * 1.14, L + 5], [hw * 1.14, L + 5], [hw * 0.94, 0.9 * L], [0.33 * L, 0.62 * L], [0.27 * L, 0.3 * L], [0.2 * L, 0.06 * L]]);
  const lit = max(0, B.rung) / 0.6;
  ctx.fillStyle = `rgba(${34 + 60 * lit | 0},${22 + 40 * lit | 0},8,0.93)`; ctx.fill(body);
  const bands = new Path2D(); line(bands, -0.29 * L, 0.4 * L, 0.29 * L, 0.4 * L); line(bands, -hw * 0.9, 0.86 * L, hw * 0.9, 0.86 * L); line(bands, -0.24 * L, 0.18 * L, 0.24 * L, 0.18 * L);
  ctx.strokeStyle = 'rgba(232,179,90,0.3)'; ctx.lineWidth = 1.3; ctx.stroke(bands);
  glow(ctx, body, GOLD, GOLDC, B.great ? 1.2 : 0.9, 0.35 + 0.55 * lit);
  // its rim, the sound bow, where you stand: the brightest part of it
  const rim = new Path2D(); rim.moveTo(-hw - 4, L - 1); rim.lineTo(hw + 4, L - 1);
  ctx.strokeStyle = 'rgba(60,38,10,0.95)'; ctx.lineWidth = 9; ctx.stroke(rim);
  glow(ctx, rim, '#ffd27a', '#fff8e0', 2.4, 1);
  ctx.restore();
  // the clapper: its rod from the crown, and its heavy flat-topped head (a step you can stand on)
  const cx = B.px + B.Lc * sin(B.thc), cy = B.py + B.Lc * cos(B.thc), ch = B.great ? 34 : 18;
  const rod = new Path2D(); line(rod, B.px + 0.08 * L * sin(th), B.py + 0.08 * L * cos(th), cx, cy);
  glow(ctx, rod, '#9a8660', '#fff0d0', 1, 0.7);
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-B.thc);
  const head = poly([[-ch, -2], [ch, -2], [ch * 0.7, 14], [-ch * 0.7, 14]]);
  ctx.fillStyle = 'rgba(52,34,12,0.97)'; ctx.fill(head); glow(ctx, head, '#ffd27a', '#fff8e0', 1.6, 0.95);
  ctx.restore();
  // it has just struck: the sound, going out
  if (lit > 0) { const r = (1 - lit) * (B.great ? 520 : 240) + 30, c = new Path2D(); c.arc(B.px, B.py + L * 0.6, r, 0, PI * 2); glow(ctx, c, GOLD, GOLDC, 1, 0.5 * lit); }
}

// a painted figure of the procession, standing at the back of its plinth: painted wood,
// muted, so the mantis on the plinth beside it is the one that reads
function drawJack(R, x, y, k, t, striking) {
  const { ctx } = R, col = PAINT[k % PAINT.length], A = 0.42;
  ctx.save(); ctx.translate(x, y); ctx.scale(0.82, 0.82); ctx.translate(-x, -y);
  const robe = poly([[x - 26, y - 6], [x - 15, y - 84], [x + 15, y - 84], [x + 26, y - 6]]);
  ctx.fillStyle = 'rgba(16,14,26,0.95)'; ctx.fill(robe); glow(ctx, robe, col, '#ffffff', 1, A);
  const head = ell(x, y - 100, 12, 14, 8); ctx.fillStyle = '#1a1420'; ctx.fill(head); glow(ctx, head, '#ffd9b0', '#fff', 0.9, A);
  const hat = new Path2D();
  switch (k % 6) {
    case 0: hat.moveTo(x - 13, y - 112); hat.lineTo(x - 13, y - 126); hat.lineTo(x - 6, y - 118); hat.lineTo(x, y - 128); hat.lineTo(x + 6, y - 118); hat.lineTo(x + 13, y - 126); hat.lineTo(x + 13, y - 112); break;   // a king
    case 1: hat.moveTo(x - 11, y - 112); hat.lineTo(x, y - 140); hat.lineTo(x + 11, y - 112); break;                    // a bishop
    case 2: hat.moveTo(x - 14, y - 108); hat.lineTo(x - 12, y - 122); hat.lineTo(x + 12, y - 122); hat.lineTo(x + 14, y - 108); hat.moveTo(x, y - 122); hat.lineTo(x + 4, y - 138); break;   // a knight
    case 3: hat.moveTo(x - 12, y - 112); hat.lineTo(x - 22, y - 130); hat.moveTo(x, y - 114); hat.lineTo(x, y - 134); hat.moveTo(x + 12, y - 112); hat.lineTo(x + 22, y - 130); break;   // a fool
    case 4: hat.moveTo(x - 14, y - 106); hat.lineTo(x, y - 128); hat.lineTo(x + 14, y - 106); hat.moveTo(x - 30, y - 150); hat.lineTo(x - 30, y - 10); hat.moveTo(x - 30, y - 150); hat.quadraticCurveTo(x - 4, y - 160, x + 6, y - 138); break;   // death, and its scythe
    default: hat.moveTo(x - 16, y - 84); hat.lineTo(x - 44, y - 120); hat.lineTo(x - 22, y - 62); hat.moveTo(x + 16, y - 84); hat.lineTo(x + 44, y - 120); hat.lineTo(x + 22, y - 62);   // an angel
  }
  glow(ctx, hat, k % 6 === 4 ? '#e8ecff' : GOLD, '#fff', 1, A + 0.1);
  // its hammer, up and down
  const a = -1.9 + 0.7 * sin(t * 5 + k) * striking, hx = x - 14 - cos(a) * 44, hy = y - 70 + sin(a) * 44, arm = new Path2D();
  line(arm, x - 14, y - 70, hx, hy); arm.rect(hx - 6, hy - 9, 12, 12);
  glow(ctx, arm, WOOD, '#fff', 1, A);
  ctx.restore();
}

function drawBack(R, w, v, D) {
  const { ctx } = R, t = R.t, rv = w.reveal || 0;
  const H = h => -h;
  // ---------------------------------------------------------- 1: the square
  if (inX(v, -420, 1250)) {
    // two houses behind it, tall and gabled, and on the far roof the other one
    for (const [x, wd, h, seed] of [[-250, 300, 380, 1], [740, 330, 520, 2], [170, 260, 300, 3]]) {
      const hp = poly([[x, 0], [x, H(h)], [x + wd / 2, H(h + wd * 0.6)], [x + wd, H(h)], [x + wd, 0]]);
      ctx.fillStyle = 'rgba(9,13,26,0.9)'; ctx.fill(hp);
      ctx.strokeStyle = 'rgba(143,176,255,0.16)'; ctx.lineWidth = 1.4; ctx.stroke(hp);
      const tim = new Path2D(); line(tim, x, H(h), x + wd, H(h)); line(tim, x + wd * 0.3, 0, x + wd * 0.3, H(h)); line(tim, x + wd * 0.7, 0, x + wd * 0.7, H(h)); line(tim, x + wd * 0.3, H(h * 0.5), x + wd * 0.7, H(h * 0.5));
      ctx.strokeStyle = 'rgba(143,176,255,0.07)'; ctx.stroke(tim);
      for (let k = 0; k < 3; k++) if (hash(seed * 7 + k) < 0.7) { const wx = x + wd * (0.14 + 0.3 * k), wy = H(h * (0.3 + 0.4 * hash(seed + k))); ctx.fillStyle = `rgba(255,196,110,${0.22 + 0.08 * sin(t * 2 + k + seed)})`; ctx.fillRect(wx, wy, 26, 34); ctx.strokeStyle = 'rgba(255,210,140,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(wx, wy, 26, 34); ctx.beginPath(); ctx.moveTo(wx + 13, wy); ctx.lineTo(wx + 13, wy + 34); ctx.stroke(); }
    }
    // the other mantis: it turns its head to you, steps into the flower, and the flower closes
    const o = w.other, ot = o.t < 0 ? 0 : o.t;
    if (ot < 8.6) {
      const open = ot < 5.2 ? 1 : max(0, 1 - (ot - 5.2) / 1.6), gone = ot < 3.4 ? 0 : min(1, (ot - 3.4) / 1.5);
      const fx = o.x + 46, fy = o.y - 30;
      ctx.globalCompositeOperation = 'lighter';
      const gr = ctx.createRadialGradient(fx, fy, 0, fx, fy, 90); gr.addColorStop(0, `rgba(255,214,120,${0.4 * open})`); gr.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(fx, fy, 90, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
      const pet = new Path2D(); line(pet, fx, o.y, fx, fy);
      for (let i = 0; i < 6; i++) { const a = -PI / 2 + (i - 2.5) * 0.5 * open, l = 26 * (0.35 + 0.65 * open); pet.moveTo(fx, fy); pet.lineTo(fx + cos(a - 0.14) * l * 0.6, fy + sin(a - 0.14) * l * 0.6); pet.lineTo(fx + cos(a) * l, fy + sin(a) * l); pet.lineTo(fx + cos(a + 0.14) * l * 0.6, fy + sin(a + 0.14) * l * 0.6); pet.closePath(); }
      glow(ctx, pet, '#ffd27a', '#fff6d8', 1.1, 0.4 + 0.6 * open);
      drawOther(ctx, o.x - 22 + 50 * gone, o.y - 8 * gone, 0.8 * (1 - 0.6 * gone), ot < 1.6 ? cos(PI * min(1, ot / 1.2)) : ot < 2.4 ? -1 : -cos(PI * min(1, (ot - 2.4) / 0.8)), gone);
    }
    // the hand bell's post and its arms
    const post = new Path2D(); post.rect(532, H(236), 14, 236); line(post, 468, H(206), 606, H(206)); line(post, 539, H(150), 600, H(206)); line(post, 539, H(160), 480, H(206));
    ctx.fillStyle = '#1a120a'; ctx.fill(post); glow(ctx, post, WOOD, '#ffe6c0', 0.9, 0.55);
    // the porch: posts, a pitched roof over its beam
    const porch = new Path2D(); porch.rect(772, H(230), 12, 230); porch.rect(976, H(230), 12, 230); line(porch, 750, H(230), 880, H(330)); line(porch, 880, H(330), 1010, H(230)); line(porch, 880, H(330), 880, H(230));
    ctx.fillStyle = '#1a120a'; ctx.fill(porch); glow(ctx, porch, WOOD, '#ffe6c0', 0.9, 0.5);
    candle(ctx, 880, H(214), t, 0.8);
  }
  // ---------------------------------------------------------- 2: the west tower, cut open
  if (inX(v, 1180, 2620)) {
    wall(ctx, v, 1200, H(1640), 2600, 3);
    // its west wall, and the doorway in it
    ctx.fillStyle = '#070a14'; ctx.fillRect(1176, H(1640), 48, 1640 - 262); ctx.fillStyle = WALL;
    const arch = lancet(1200, 3, 170, 300); ctx.strokeStyle = 'rgba(143,176,255,0.35)'; ctx.lineWidth = 2; ctx.stroke(arch);
    const edge = new Path2D(); line(edge, 1200, H(300), 1200, H(1640)); line(edge, 1180, H(1640), 2620, H(1640));
    for (let x = 1200; x < 2600; x += 100) { edge.rect(x, H(1680), 50, 40); }
    glow(ctx, edge, SLATE, SLATEC, 1.1, 0.35);
    // louvres: tall openings with the night and the rain in them
    for (const [x, h] of [[1720, 1180], [2060, 1340], [1380, 1250], [2400, 1500]]) {
      const lv = lancet(x, H(h - 190), 90, 250);
      ctx.fillStyle = `rgba(40,60,120,${0.3 + 0.5 * (w.flash || 0)})`; ctx.fill(lv);
      ctx.save(); ctx.clip(lv); const sl = new Path2D(); for (let y = H(h - 190); y > H(h + 70); y -= 22) line(sl, x - 50, y, x + 50, y - 10); ctx.strokeStyle = 'rgba(8,10,20,0.9)'; ctx.lineWidth = 9; ctx.stroke(sl); ctx.restore();
      ctx.strokeStyle = 'rgba(143,176,255,0.3)'; ctx.lineWidth = 1.5; ctx.stroke(lv);
    }
    // the frame the bells hang in: posts up the tower, braces between
    const fr = new Path2D();
    for (const [x, h] of D.LAND) { line(fr, x + 140, H(h), x + 140, H(h + 325)); line(fr, x - 80, H(h + 150), x + 140, H(h + 150)); line(fr, x + 140, H(h + 80), x + 60, H(h + 150)); }
    line(fr, 1420, H(300), 1500, H(300)); line(fr, 1770, H(625), 1850, H(625)); line(fr, 2120, H(950), 2200, H(950)); line(fr, 2470, H(1275), 2580, H(1275));
    ctx.strokeStyle = 'rgba(217,160,90,0.09)'; ctx.lineWidth = 7; ctx.stroke(fr);
    ctx.strokeStyle = 'rgba(217,160,90,0.14)'; ctx.lineWidth = 1.2; ctx.stroke(fr);
    for (const [x, h] of D.LAND) candle(ctx, x + 216, H(h + 96), t, 0.9);
    candle(ctx, 1345, H(96), t, 0.9);
    // the scriptorium: a loft on the west wall. A desk, a book open on it, shelves, a candle
    if (inBox(v, 1200, H(1200), 1520, H(900))) {
      ctx.fillStyle = 'rgba(40,26,12,0.55)'; ctx.fillRect(1216, H(1130), 284, 200);
      const sh = new Path2D(); for (const h of [1000, 1050, 1100]) line(sh, 1226, H(h), 1320, H(h));
      for (let k = 0; k < 13; k++) { const bx = 1230 + k * 7, hh = [1000, 1050, 1100][k % 3]; sh.rect(bx, H(hh + 26 + (k * 7) % 12), 5, 26 + (k * 7) % 12); }
      ctx.strokeStyle = 'rgba(217,160,90,0.45)'; ctx.lineWidth = 1.2; ctx.stroke(sh);
      const desk = new Path2D(); line(desk, 1340, H(976), 1470, H(1000)); line(desk, 1352, H(930), 1352, H(978)); line(desk, 1458, H(930), 1458, H(998));
      glow(ctx, desk, WOOD, '#ffe6c0', 1, 0.7);
      // the book: two pages, lines of text, and in the margins small green figures
      const pg = poly([[1362, H(984)], [1404, H(1000)], [1446, H(999)], [1446, H(1050)], [1404, H(1052)], [1362, H(1036)]]);
      ctx.fillStyle = 'rgba(240,226,190,0.85)'; ctx.fill(pg); ctx.strokeStyle = 'rgba(120,90,50,0.8)'; ctx.lineWidth = 1; ctx.stroke(pg);
      const tx = new Path2D(); for (let k = 0; k < 5; k++) { line(tx, 1374, H(1030 - k * 8) + 3, 1398, H(1040 - k * 8) + 3); line(tx, 1410, H(1044 - k * 8), 1434, H(1043 - k * 8)); }
      line(tx, 1404, H(1000), 1404, H(1052)); ctx.strokeStyle = 'rgba(60,40,30,0.7)'; ctx.stroke(tx);
      ctx.fillStyle = '#c0281e'; ctx.fillRect(1373, H(1038), 7, 8);
      mantisFigure(ctx, 1367, H(992), 0.16, 1, '#1f8a4a', '#2fd27a', 0.6); mantisFigure(ctx, 1441, H(1006), 0.16, -1, '#1f8a4a', '#2fd27a', 0.6); mantisFigure(ctx, 1440, H(1032), 0.14, -1, '#1f8a4a', '#2fd27a', 2);
      candle(ctx, 1476, H(1016), t, 1.2);
    }
  }
  // ---------------------------------------------------------- 3: the nave: its clerestory, behind the aisle roof
  if (inX(v, 2600, 4620)) {
    wall(ctx, v, 2600, H(1300), 2830, H(1030));           // under the parapet
    wall(ctx, v, 2830, H(2020), 4600, H(1030));
    // the high roof over it: slates to the ridge
    if (v.y0 < H(2000)) {
      const rf = poly([[2800, H(2020)], [2960, H(2330)], [4600, H(2330)], [4600, H(2020)]]);
      ctx.fillStyle = 'rgba(8,11,22,0.96)'; ctx.fill(rf);
      const sl = new Path2D(); for (let h = 2070; h < 2330; h += 46) line(sl, 2826 + (h - 2020) * 0.52, H(h), 4600, H(h)); line(sl, 2960, H(2330), 4600, H(2330));
      ctx.strokeStyle = 'rgba(143,176,255,0.1)'; ctx.lineWidth = 1.2; ctx.stroke(sl);
    }
    const cor = new Path2D(); line(cor, 2800, H(2020), 4600, H(2020)); line(cor, 2830, H(2020), 2830, H(1300)); glow(ctx, cor, SLATE, SLATEC, 1.1, 0.3);
    // the windows of its bays, lit from inside: plain lancets in pairs
    for (const [x, k] of [[2925, 0], [3015, 1], [3790, 2], [3880, 3], [4290, 4], [4380, 5]]) {
      if (!inX(v, x - 50, x + 50)) continue;
      const lw = lancet(x, H(1180), 62, 360); ctx.save(); ctx.clip(lw);
      for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = JEWEL[(i * 2 + j + k) % 6]; ctx.globalAlpha = 0.26 + 0.1 * hash(i * 9 + j + k); ctx.fillRect(x - 31 + j * 31, H(1180) - 40 * (i + 1), 31, 40); }
      ctx.globalAlpha = 1; ctx.restore();
      const ld = new Path2D(); line(ld, x, H(1180), x, H(1530)); for (let i = 1; i < 9; i++) line(ld, x - 31, H(1180) - 40 * i, x + 31, H(1180) - 40 * i);
      ctx.strokeStyle = 'rgba(6,8,16,0.85)'; ctx.lineWidth = 2; ctx.stroke(ld); ctx.stroke(lw);
      glow(ctx, lw, SLATE, SLATEC, 0.9, 0.3);
    }
    // THE GREAT WINDOW: a saint with a three-cornered head, its arms folded, a flower in its hands
    if (inX(v, 3200, 3540)) drawGreatWindow(R, 3360, H(1300), t);
    // the pinnacles the buttresses spring over, and the fliers themselves
    for (let i = 0; i < D.PIN.length; i++) {
      const [x, h] = D.PIN[i];
      if (!inX(v, x - 420, x + 480)) continue;
      const base = D.stoneTop(x + 30), pier = new Path2D();
      pier.rect(x + 4, H(h) + 2, 52, base - H(h));
      if (i !== 1) { pier.moveTo(x + 12, H(h)); pier.lineTo(x + 30, H(h + 120)); pier.lineTo(x + 48, H(h)); for (const u of [0.3, 0.55, 0.8]) { line(pier, x + 12 + 18 * u, H(h + 120 * u), x + 4 + 18 * u, H(h + 120 * u + 12)); line(pier, x + 48 - 18 * u, H(h + 120 * u), x + 56 - 18 * u, H(h + 120 * u + 12)); } }
      ctx.fillStyle = 'rgba(9,12,24,0.97)'; ctx.fill(pier); glow(ctx, pier, SLATE, SLATEC, 0.9, 0.3);
    }
    // the fliers: each a raking bar of stone with an arch under it
    const F = D.FLY, bar = new Path2D();
    for (let i = 0; i + 1 < F.length; i++) {
      const [ax, ay] = F[i], [bx, by] = F[i + 1];
      if (bx - ax < 100 || !inX(v, ax, bx)) continue;
      bar.moveTo(ax, ay); bar.lineTo(bx, by); bar.lineTo(bx, by + 34); bar.quadraticCurveTo((ax + bx) / 2 + 70, (ay + by) / 2 + 44, ax, ay + 96); bar.closePath();
    }
    ctx.fillStyle = 'rgba(9,12,24,0.72)'; ctx.fill(bar); ctx.strokeStyle = 'rgba(143,176,255,0.22)'; ctx.lineWidth = 1.2; ctx.stroke(bar);
    // the sanctus bell's cote, on the middle pinnacle
    const cote = new Path2D(); line(cote, 3540, H(1510), 3540, H(1760)); line(cote, 3720, H(1510), 3720, H(1760)); line(cote, 3520, H(1760), 3630, H(1850)); line(cote, 3630, H(1850), 3740, H(1760)); line(cote, 3180, H(1640), 3180, H(1420)); line(cote, 3160, H(1640), 3200, H(1640));
    ctx.strokeStyle = 'rgba(143,176,255,0.14)'; ctx.lineWidth = 9; ctx.stroke(cote); glow(ctx, cote, SLATE, SLATEC, 0.8, 0.3);
    // the gargoyles: dark, until the lightning (or you) shows them
    const m = R.mant;
    for (const g of D.GARG) {
      const [x, h, sx] = g;
      if (!inX(v, x - 60, x + 160)) continue;
      const near = m ? max(0, 1 - hypot(m.pos.x - x - 40, m.pos.y - H(h)) / 260) : 0, a = max(0.1, rv, near);
      const hd = poly([[x - 10, H(h - 4)], [x - 10, H(h - 44)], [x + 40, H(h - 40)], [x + 96, H(h - 14)], [x + 104, H(h - 30)], [x + 78, H(h - 2)]]);
      ctx.fillStyle = 'rgba(8,10,20,0.96)'; ctx.fill(hd);
      const fe = new Path2D(); line(fe, x + 20, H(h), x + 6, H(h + 30)); line(fe, x + 6, H(h + 30), x + 34, H(h)); fe.moveTo(x + 62, H(h - 20)); fe.arc(x + 58, H(h - 20), 4, 0, PI * 2);
      for (const p of [hd, fe]) glow(ctx, p, '#9ab4ff', '#ffffff', 1, a);
      void sx;
    }
  }
  // ---------------------------------------------------------- 4: the great tower, cut open: the clock from behind
  if (inX(v, 4540, 6640)) {
    wall(ctx, v, 4600, H(3760), D.EW, H(D.TF - 3));
    // its base, solid, down to the street
    if (v.y1 > H(D.TF)) { ctx.fillStyle = 'rgba(10,13,26,0.98)'; ctx.fillRect(4560, H(D.TF), 2040, D.TF + 40); }
    // the lower east wall, that the ladder leans against
    if (inX(v, D.LAD, 5980)) { const ew = poly([[D.LAD + 10, H(D.TF)], [D.LAD + 68, H(D.TOP)], [D.EW, H(D.TOP)], [D.EW, H(D.TF)]]); ctx.fillStyle = 'rgba(9,12,24,0.97)'; ctx.fill(ew); const e = new Path2D(); line(e, D.LAD + 14, H(D.TF), D.LAD + 72, H(D.TOP)); glow(ctx, e, SLATE, SLATEC, 1, 0.3); }
    const edge = new Path2D(); line(edge, 4600, H(2000), 4600, H(3760)); line(edge, 4580, H(3760), D.EW, H(3760)); line(edge, D.EW, H(3760), D.EW, H(3600)); glow(ctx, edge, SLATE, SLATEC, 1.1, 0.35);
    const arch = lancet(4600, H(D.TF), 190, 290); ctx.strokeStyle = 'rgba(143,176,255,0.35)'; ctx.lineWidth = 2; ctx.stroke(arch);
    // the east wall: thick, the turret in it
    if (inX(v, 5950, 6640)) { ctx.fillStyle = 'rgba(9,12,24,0.97)'; ctx.fillRect(D.EW, H(3590), 6600 - D.EW, 3590); const e = new Path2D(); line(e, D.EW, H(3590), D.EW, H(D.TOP)); glow(ctx, e, SLATE, SLATEC, 1.4, 0.6); }
    const on = w.hour.on, ht = on ? t - w.hour.t0 : 0, spin = on ? 1 : 0.12;
    // the dial: a ring of glass with the night behind it, its numerals the wrong way round
    const cx = 4830, cy = H(2640), r = 220;
    if (inBox(v, cx - 380, cy - 380, cx + 380, cy + 380)) {
      ctx.fillStyle = `rgba(60,80,150,${0.08 + 0.2 * (w.flash || 0)})`; ctx.beginPath(); ctx.arc(cx, cy, r, 0, PI * 2); ctx.fill();
      const dial = new Path2D(); dial.arc(cx, cy, r, 0, PI * 2); dial.moveTo(cx + r - 46, cy); dial.arc(cx, cy, r - 46, 0, PI * 2);
      for (let k = 0; k < 12; k++) { const a = k * PI / 6; line(dial, cx + cos(a) * (r - 40), cy + sin(a) * (r - 40), cx + cos(a) * (r - 8), cy + sin(a) * (r - 8)); }
      glow(ctx, dial, GOLD, GOLDC, 1.2, 0.2);
      // the hands: they run to twelve as the hour strikes, and stand there
      const k = on ? min(1, ht / 2.5) : 0, e = k * k * (3 - 2 * k), am = -PI / 2 + (1 - e) * 0.42, ah = -PI / 2 + (1 - e) * 0.035 + PI / 6 * 0;
      const hands = new Path2D(); line(hands, cx, cy, cx + cos(am) * (r - 70), cy + sin(am) * (r - 70)); line(hands, cx, cy, cx + cos(ah) * (r - 150), cy + sin(ah) * (r - 150)); hands.moveTo(cx + 12, cy); hands.arc(cx, cy, 12, 0, PI * 2);
      glow(ctx, hands, GOLD, GOLDC, 2, 0.3);
    }
    // the train: wheels that turn, faster while it strikes
    for (const [gx, gh, gr, n, sp] of [[4700, 2330, 90, 12, 0.5], [4780, 3120, 110, 14, -0.6], [4990, 3480, 70, 10, 0.86], [5250, 3530, 90, 12, -0.5]]) {
      if (!inBox(v, gx - gr - 20, H(gh) - gr - 20, gx + gr + 20, H(gh) + gr + 20)) continue;
      const g = new Path2D(), a0 = t * sp * spin; g.arc(gx, H(gh), gr * 0.82, 0, PI * 2); g.moveTo(gx + gr * 0.2, H(gh)); g.arc(gx, H(gh), gr * 0.2, 0, PI * 2);
      for (let k = 0; k < n; k++) { const a = a0 + k * 2 * PI / n; line(g, gx + cos(a) * gr * 0.82, H(gh) + sin(a) * gr * 0.82, gx + cos(a) * gr, H(gh) + sin(a) * gr); if (k % 4 === 0) line(g, gx + cos(a) * gr * 0.2, H(gh) + sin(a) * gr * 0.2, gx + cos(a) * gr * 0.82, H(gh) + sin(a) * gr * 0.82); }
      ctx.strokeStyle = 'rgba(232,179,90,0.09)'; ctx.lineWidth = 1.6; ctx.stroke(g);
    }
    // the procession's two doors, and its way between them
    for (const [dx, dh] of [[D.PR.x0 - 6, 2150], [D.PR.x1 - 6, D.TOP]]) { const d = lancet(dx, H(dh), 96, 190); ctx.fillStyle = 'rgba(3,4,8,0.95)'; ctx.fill(d); glow(ctx, d, GOLD, GOLDC, 1, on ? 0.6 : 0.25); }
    const rail = new Path2D(); line(rail, D.PR.x0, D.PR.y0 + 12, D.PR.x1, D.PR.y1 + 12);
    ctx.strokeStyle = 'rgba(232,179,90,0.16)'; ctx.lineWidth = 3; ctx.setLineDash([14, 12]); ctx.stroke(rail); ctx.setLineDash([]);
    for (const P of w.plinths) if (P.vis) { const px = D.PR.x0 + (D.PR.x1 - D.PR.x0) * P.u / D.PR.len, py = D.PR.y0 + (D.PR.y1 - D.PR.y0) * P.u / D.PR.len; if (inBox(v, px - 80, py - 180, px + 80, py + 40)) drawJack(R, px - 32, py - 4, P.k, t, 1); }
    candle(ctx, 4700, H(D.TF + 110), t, 0.9); candle(ctx, 5420, H(D.TF + 110), t, 0.9); candle(ctx, 5190, H(2250), t, 0.8); candle(ctx, 5560, H(D.TOP + 100), t, 0.8);
  }
  // ---------------------------------------------------------- 5: the spire, and the weathercock on it
  if (inX(v, 5900, 6640) && v.y0 < H(3500)) {
    const sp = poly([[5940, H(3590)], [5940, H(3600)], [6170, H(3600)], [6370, H(4150)], [6430, H(4150)], [6570, H(3625)], [6600, H(3625)], [6600, H(3590)]]);
    ctx.fillStyle = 'rgba(9,13,26,0.97)'; ctx.fill(sp);
    const rolls = new Path2D(); for (let k = 1; k < 6; k++) { const u = k / 6; line(rolls, 6170 + (6570 - 6170) * u, H(3600), 6370 + 60 * u, H(4150)); }
    for (const h of [3740, 3880, 4020]) { const u = (h - 3600) / 550; line(rolls, 6170 + 200 * u, H(h), 6570 - 140 * (h - 3625) / 525, H(h)); }
    ctx.strokeStyle = 'rgba(143,176,255,0.12)'; ctx.lineWidth = 1.2; ctx.stroke(rolls);
    for (const [lx, lh] of [[6336, 3690], [6430, 3860]]) { const lu = lancet(lx, H(lh), 44, 96); ctx.fillStyle = 'rgba(255,196,110,0.3)'; ctx.fill(lu); glow(ctx, lu, GOLD, GOLDC, 0.9, 0.5); }
    // the weathercock: a mantis of gilt on an arrow, on its rod over the points of the compass,
    // high over the flower. It turns in the wind
    const wx = 6428, top = H(4410), sw = cos(t * 0.5) * 0.8 + 0.2 * sin(t * 1.9), f = sw >= 0 ? 1 : -1, k = max(0.3, abs(sw));
    const rod = new Path2D(); line(rod, wx, H(4150), wx, top); line(rod, wx - 40, H(4350), wx + 40, H(4350)); line(rod, wx - 40, H(4340), wx - 40, H(4360)); line(rod, wx + 40, H(4340), wx + 40, H(4360)); rod.moveTo(wx + 7, H(4318)); rod.arc(wx, H(4318), 7, 0, PI * 2);
    glow(ctx, rod, GOLD, GOLDC, 1.2, 0.85);
    drawCock(ctx, wx, top, 1.35 * k, f, t);
  }
  // the great bell's frame: a post at the high gallery's east end, a beam over to its headstock
  if (inBox(v, D.GE - 200, H(D.TOP + 460), D.GE + 40, H(D.TOP))) {
    const G = D.GREAT, fp = new Path2D(); fp.rect(D.GE, G.py - 20, 14, -G.py - D.TOP); fp.rect(G.px + 140, G.py - 24, D.GE + 14 - G.px - 140, 14);
    ctx.fillStyle = '#1a120a'; ctx.fill(fp); glow(ctx, fp, WOOD, '#ffe6c0', 1, 0.55);
  }
  // the bells themselves, behind their lips
  for (const B of w.bells) if (inBox(v, B.px - B.L - 240, B.py - B.L - 240, B.px + B.L + 240, B.py + B.L + 240)) drawBell(R, B, t);
}

// the weathercock: a praying mantis in gilt, side on, standing on the vane's arrow
function drawCock(ctx, x, y, sx, f, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(sx * f, 1.35);
  // the arrow it stands on
  const ar = new Path2D(); ar.moveTo(-96, 0); ar.lineTo(92, 0); ar.moveTo(92, 0); ar.lineTo(76, -10); ar.moveTo(92, 0); ar.lineTo(76, 10);
  for (const d of [0, 10]) { ar.moveTo(-96 + d, 0); ar.lineTo(-110 + d, -12); ar.moveTo(-96 + d, 0); ar.lineTo(-110 + d, 12); }
  glow(ctx, ar, GOLD, GOLDC, 2, 1);
  // the body, filled: the long abdomen under its folded wings, the thorax raised, the head
  const ab = new Path2D(); ab.moveTo(-74, -16); ab.quadraticCurveTo(-60, -34, -10, -30); ab.lineTo(-2, -22); ab.quadraticCurveTo(-40, -6, -74, -16); ab.closePath();
  const wing = new Path2D(); wing.moveTo(-6, -30); wing.quadraticCurveTo(-46, -44, -80, -24); wing.quadraticCurveTo(-44, -30, -6, -24); wing.closePath();
  const th = poly([[-8, -28], [14, -68], [21, -65], [2, -22]]);
  const hd = poly([[4, -82], [44, -96], [34, -64], [22, -64]]);              // the head: three-cornered, wide, turned to look
  ctx.fillStyle = 'rgba(232,179,90,0.95)'; ctx.fill(ab); ctx.fill(th); ctx.fill(hd);
  ctx.fillStyle = 'rgba(255,222,150,0.9)'; ctx.fill(wing);
  glow(ctx, ab, GOLD, GOLDC, 1.2, 1); glow(ctx, wing, GOLD, GOLDC, 1, 0.9); glow(ctx, th, GOLD, GOLDC, 1.2, 1); glow(ctx, hd, GOLD, GOLDC, 1.2, 1);
  // its eye, its feelers, and the forelegs folded up under its chin, spined
  ctx.fillStyle = '#3a2408'; ctx.beginPath(); ctx.ellipse(9, -82, 5, 4, -0.3, 0, PI * 2); ctx.ellipse(39, -92, 5, 4, -0.3, 0, PI * 2); ctx.fill();     // its two great eyes
  // the forelegs: each a spined thigh reaching forward and the shin folded back up against it, the claw hooked: praying
  const fl = poly([[12, -58], [54, -44], [58, -50], [18, -66]]), sh = poly([[54, -44], [30, -70], [36, -72], [60, -50]]);
  ctx.fillStyle = 'rgba(232,179,90,0.95)'; ctx.fill(fl); ctx.fill(sh); glow(ctx, fl, GOLD, GOLDC, 1, 1); glow(ctx, sh, GOLD, GOLDC, 1, 1);
  const lg = new Path2D();
  lg.moveTo(16, -84); lg.quadraticCurveTo(30, -118, 64, -124); lg.moveTo(30, -92); lg.quadraticCurveTo(46, -122, 84, -118);
  for (const u of [0.3, 0.55, 0.8]) { const x = 12 + 42 * u, y = -58 + 14 * u; lg.moveTo(x, y); lg.lineTo(x - 2, y + 9); }   // the spines
  lg.moveTo(30, -70); lg.quadraticCurveTo(24, -78, 28, -84);                                                                    // the claw
  lg.moveTo(-2, -26); lg.lineTo(-14, -12); lg.lineTo(-10, 0); lg.moveTo(2, -24); lg.lineTo(14, -10); lg.lineTo(20, 0);   // the middle legs
  lg.moveTo(-14, -24); lg.lineTo(-34, -10); lg.lineTo(-40, 0); lg.moveTo(-10, -24); lg.lineTo(-22, -8); lg.lineTo(-24, 0);   // the hind legs
  glow(ctx, lg, GOLD, GOLDC, 1.4, 1);
  ctx.restore();
}

function drawGreatWindow(R, x, y, t) {
  const { ctx } = R, W = 300, Hh = 520, win = lancet(x, y, W, Hh);
  ctx.save(); ctx.translate(x, y); ctx.scale(0.9, 0.9); ctx.translate(-x, -y);
  // its light, on the leads below it
  ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 5; k++) { ctx.fillStyle = JEWEL[k] + '14'; ctx.beginPath(); ctx.moveTo(x - 110 + k * 55, y + 20); ctx.lineTo(x - 60 + k * 55, y + 20); ctx.lineTo(x - 30 + k * 70, y + 96); ctx.lineTo(x - 140 + k * 70, y + 96); ctx.closePath(); ctx.fill(); }
  ctx.globalCompositeOperation = 'source-over';
  ctx.save(); ctx.clip(win);
  // the ground of the glass: panes, in jewel colours, flickering as the candles inside do
  for (let i = 0; i < 13; i++) for (let j = 0; j < 6; j++) {
    const c = JEWEL[(i * 5 + j * 3 + (i * j) % 4) % 6];
    ctx.fillStyle = c; ctx.globalAlpha = 0.2 + 0.1 * hash(i * 13 + j) + 0.03 * sin(t * 3 + i + j);
    ctx.fillRect(x - W / 2 + j * 50, y - 40 * (i + 1), 50, 40);
  }
  ctx.globalAlpha = 1;
  // the figure: lit glass, but a step back from the leads in front of it (the way is brighter)
  ctx.globalAlpha = 0.66;
  // a mandorla of gold round the figure, a halo behind its head
  ctx.fillStyle = 'rgba(255,196,80,0.16)'; ctx.beginPath(); ctx.ellipse(x, y - 250, 110, 210, 0, 0, PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,214,120,0.55)'; ctx.beginPath(); ctx.arc(x, y - 398, 66, 0, PI * 2); ctx.fill();
  // its wings, folded down its back like a cloak, either side of the robe
  const wings = new Path2D();
  for (const s of [-1, 1]) { wings.moveTo(x + s * 22, y - 300); wings.quadraticCurveTo(x + s * 96, y - 210, x + s * 76, y - 44); wings.lineTo(x + s * 50, y - 44); wings.quadraticCurveTo(x + s * 62, y - 200, x + s * 16, y - 280); wings.closePath(); }
  ctx.fillStyle = 'rgba(30,120,110,0.8)'; ctx.fill(wings);
  // the robe: deep blue, gold at its hem and down its front
  const robe = poly([[x - 52, y - 40], [x - 26, y - 286], [x + 26, y - 286], [x + 52, y - 40]]);
  ctx.fillStyle = 'rgba(40,70,200,0.85)'; ctx.fill(robe);
  ctx.fillStyle = 'rgba(255,190,70,0.8)'; ctx.fillRect(x - 52, y - 62, 104, 16); ctx.fillRect(x - 5, y - 280, 10, 220);
  // the long neck of it (the thorax), up from the robe to the head
  const neck = poly([[x - 9, y - 280], [x - 7, y - 352], [x + 7, y - 352], [x + 9, y - 280]]);
  ctx.fillStyle = 'rgba(90,230,140,0.95)'; ctx.fill(neck);
  // the head: three-cornered, wide, its two great eyes at its upper corners, feelers over the halo
  const head = poly([[x - 48, y - 432], [x + 48, y - 432], [x, y - 350]]);
  ctx.fillStyle = 'rgba(110,240,150,0.98)'; ctx.fill(head);
  ctx.fillStyle = 'rgba(230,255,120,0.98)'; ctx.beginPath(); ctx.ellipse(x - 31, y - 420, 15, 11, 0.35, 0, PI * 2); ctx.ellipse(x + 31, y - 420, 15, 11, -0.35, 0, PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(6,10,14,0.95)'; ctx.beginPath(); ctx.arc(x - 29, y - 419, 5, 0, PI * 2); ctx.arc(x + 29, y - 419, 5, 0, PI * 2); ctx.fill();
  const ant = new Path2D(); ant.moveTo(x - 10, y - 430); ant.quadraticCurveTo(x - 30, y - 480, x - 74, y - 488); ant.moveTo(x + 10, y - 430); ant.quadraticCurveTo(x + 30, y - 480, x + 74, y - 488);
  ctx.strokeStyle = 'rgba(110,240,150,0.95)'; ctx.lineWidth = 5; ctx.stroke(ant);
  // the forelegs, folded as in prayer: up from the shoulders, the spiked shins folded back
  // down, the claws together under the chin, and in them a flower
  const arms = new Path2D();
  for (const s of [-1, 1]) {
    arms.moveTo(x + s * 12, y - 332); arms.lineTo(x + s * 66, y - 300); arms.lineTo(x + s * 58, y - 284); arms.lineTo(x + s * 10, y - 306); arms.closePath();          // the thigh
    arms.moveTo(x + s * 66, y - 300); arms.lineTo(x + s * 16, y - 352); arms.lineTo(x + s * 6, y - 344); arms.lineTo(x + s * 56, y - 290); arms.closePath();           // the shin, folded back
    for (const u of [0.25, 0.5, 0.75]) { const px = x + s * (66 - 50 * u), py = y - 300 - 52 * u; arms.moveTo(px, py); arms.lineTo(px - s * 4, py + 12); arms.lineTo(px - s * 10, py + 2); }   // its spines
  }
  ctx.fillStyle = 'rgba(150,255,170,0.98)'; ctx.fill(arms);
  ctx.strokeStyle = 'rgba(60,200,110,0.95)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y - 214); ctx.lineTo(x, y - 330); ctx.stroke();
  for (let i = 0; i < 6; i++) { const a = -PI / 2 + (i - 2.5) * 0.46; ctx.fillStyle = i % 2 ? 'rgba(255,214,120,0.95)' : 'rgba(255,120,90,0.95)'; ctx.beginPath(); ctx.moveTo(x, y - 330); ctx.lineTo(x + cos(a - 0.2) * 18, y - 330 + sin(a - 0.2) * 18); ctx.lineTo(x + cos(a) * 32, y - 330 + sin(a) * 32); ctx.lineTo(x + cos(a + 0.2) * 18, y - 330 + sin(a + 0.2) * 18); ctx.closePath(); ctx.fill(); }
  ctx.globalAlpha = 1;
  // the leads: every piece of glass is held in a black line
  const ld = new Path2D();
  for (let j = 1; j < 6; j++) line(ld, x - W / 2 + j * 50, y, x - W / 2 + j * 50, y - Hh);
  for (let i = 1; i < 13; i++) line(ld, x - W / 2, y - 40 * i, x + W / 2, y - 40 * i);
  ctx.strokeStyle = 'rgba(5,7,14,0.35)'; ctx.lineWidth = 2; ctx.stroke(ld);
  ctx.strokeStyle = 'rgba(5,7,14,0.9)'; ctx.lineWidth = 3; ctx.stroke(robe); ctx.stroke(head); ctx.stroke(wings); ctx.stroke(neck); ctx.lineWidth = 2; ctx.stroke(arms);
  ctx.restore();
  ctx.strokeStyle = 'rgba(5,7,14,0.95)'; ctx.lineWidth = 9; ctx.stroke(win);
  glow(ctx, win, GOLD, GOLDC, 1.3, 0.55);
  ctx.restore();
}

// a bat, drawn where the engine's (unseen) moth is: hanging still when bell-struck
function drawBat(ctx, b, q, t) {
  const x = b.x, y = b.y;
  if (q.k > 0.93) {
    // asleep: hung by its feet from a peg, wings folded round it
    const p = new Path2D(); p.moveTo(x - 9, y - 16); p.lineTo(x + 9, y - 16); p.moveTo(x, y - 16); p.lineTo(x, y - 8);
    const body = poly([[x - 7, y - 8], [x + 7, y - 8], [x + 9, y + 6], [x + 3, y + 18], [x + 6, y + 24], [x, y + 20], [x - 6, y + 24], [x - 3, y + 18], [x - 9, y + 6]]);
    ctx.fillStyle = 'rgba(14,10,26,0.95)'; ctx.fill(body);
    glow(ctx, p, '#8a7a9a', '#ffffff', 0.8, 0.5); glow(ctx, body, '#9a78d8', '#ffffff', 0.8, 0.5);
    return;
  }
  const st = 1 - q.k, flap = sin(t * 17 + q.ph) * q.k * 2;
  const wing = new Path2D();
  for (const s of [-1, 1]) {
    const tipx = x + s * (30 - 14 * st), tipy = y - 12 * flap + 16 * st;
    wing.moveTo(x, y - 4); wing.lineTo(x + s * 14, y - 12 - 8 * flap); wing.lineTo(tipx, tipy);
    wing.lineTo(x + s * 20, y + 4 + 4 * st); wing.lineTo(x + s * 12, y - 1 + 6 * st); wing.lineTo(x + s * 6, y + 7 + 4 * st); wing.lineTo(x, y + 4);
  }
  const body = poly([[x - 5, y - 8], [x - 8, y - 15], [x - 2, y - 10], [x + 2, y - 10], [x + 8, y - 15], [x + 5, y - 8], [x + 4, y + 8], [x - 4, y + 8]]);
  ctx.fillStyle = 'rgba(14,10,26,0.95)'; ctx.fill(wing); ctx.fill(body);
  glow(ctx, wing, st > 0.5 ? '#ffe08a' : '#c08cff', '#ffffff', 0.9, 0.85); glow(ctx, body, st > 0.5 ? '#ffe08a' : '#c08cff', '#ffffff', 0.8, 0.8);
  ctx.fillStyle = '#ff4060'; ctx.fillRect(x - 3.5, y - 7, 2, 2); ctx.fillRect(x + 1.5, y - 7, 2, 2);
  // struck still: a ring of the bell's sound round it
  if (st > 0.5) { ctx.strokeStyle = `rgba(255,224,138,${0.35 * st})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 20 + 3 * sin(t * 12), 0, PI * 2); ctx.stroke(); }
}

function drawMid(R, w, v, D) {
  const { ctx } = R, t = R.t, rv = w.reveal || 0;
  // ---- the way up, as what it is: ladders, beams, stone, lead
  const P = D.WAY, T = D.tags, wood = new Path2D(), woodFill = new Path2D(), rungs = new Path2D(), stone = new Path2D(), stoneFill = new Path2D(), lead = new Path2D();
  const hauled = new Path2D(), hauledR = new Path2D(), hoist = new Path2D();
  const piece = (ax, ay, bx, by, tag, i) => {
    const Ld = tag === 'l' && D.LADS.find(L => L.seg === i && L.poly === (i < 0 ? null : D.WAY)) || (tag === 'long' && D.LADS.find(L => L.long));
    if (tag === 'long') tag = 'l';
    // a ladder still hauled up: drawn up out of reach, along its own line
    let lift = 0;
    if (Ld) { const u = Ld.u, e = Ld.open ? (u < 0.7 ? (u / 0.7) ** 2 : 1 - 0.06 * sin((u - 0.7) / 0.3 * PI)) : 0; lift = (1 - e) * min(260, hypot(bx - ax, by - ay) * 0.72); }
    if (!inBox(v, min(ax, bx) - 30, min(ay, by) - 30 - lift, max(ax, bx) + 30, max(ay, by) + 30)) return;
    if (tag === 'l') {
      // a ladder: the rail you climb, a second, the rungs between
      const L = hypot(bx - ax, by - ay), tx = (bx - ax) / L, ty = (by - ay) / L, nx = -ty * 18, ny = tx * 18;
      if (lift > 0.5) { ax += tx * lift; ay += ty * lift; bx += tx * lift; by += ty * lift; }
      const wp = lift > 0.5 ? hauled : wood;
      line(wp, ax, ay, bx, by); line(wp, ax + nx, ay + ny, bx + nx, by + ny);
      for (let s = 16; s < L - 6; s += 30) line(lift > 0.5 ? hauledR : rungs, ax + tx * s, ay + ty * s, ax + tx * s + nx, ay + ty * s + ny);
      // what holds it up: a line from its foot to the bell that lets it down, or to the hoist's pulley
      if (Ld && !Ld.open) {
        const B = Ld.bell ? D.CH[Ld.bell] : null, hx = B ? B.px - B.hw * 1.5 + 8 : D.LAD - 30, hy = B ? B.py - 12 : -(D.TF + 300);
        line(hoist, ax + nx / 2, ay + ny / 2, hx, hy);
      }
    } else if (tag === 'b' || tag === 'beam' || tag === 'porch') {
      line(wood, ax, ay, bx, by); woodFill.rect(ax, ay, bx - ax, 13);
      for (let x = ax + 20; x < bx - 8; x += 46) line(rungs, x, ay + 2, x, ay + 13);
    } else if (tag === 'p') { line(stone, ax, ay, bx, by); stoneFill.rect(ax - 6, ay, bx - ax + 12, 26); }
    else if (tag === 'f') { line(stone, ax, ay, bx, by); stoneFill.rect(ax, ay, bx - ax + 12, 60); }
    else if (tag === 'fly') line(stone, ax, ay, bx, by);
    else if (tag === 'd' || tag === 'spire') line(lead, ax, ay, bx, by);
  };
  // the square's paving and the chamber's floor, and the chamber's far wall the long ladder leans on
  if (inBox(v, -380, -40, 2620, 700)) {
    ctx.fillStyle = 'rgba(10,14,28,0.98)'; ctx.fillRect(max(v.x0, -380), 3, min(v.x1, 2600) - max(v.x0, -380), 700);
    strataUnder(R, [[-380, 3], [2600, 3]], v);
    const fl = new Path2D(); line(fl, -380, 3, 2530, 3); glow(ctx, fl, SLATE, SLATEC, 1.6, 0.8);
  }
  if (inBox(v, 2520, -1320, 2620, 10)) { ctx.fillStyle = 'rgba(10,14,28,0.96)'; ctx.fill(poly([[2536, 3], [2602, -1297], [2604, -1037], [2604, 3]])); }
  for (let i = 0; i + 1 < P.length; i++) piece(P[i][0], P[i][1], P[i + 1][0], P[i + 1][1], T[i], i);
  { const S = D.S1; piece(S[1][0], S[1][1], S[2][0], S[2][1], 'long', -1); }
  for (const L of D.ledges) if (L.kind !== 'garg' && L.kind !== 'town' && L.kind !== 'roof' && L.kind !== 'crate') for (let i = 0; i + 1 < L.length; i++) piece(L[i][0], L[i][1], L[i + 1][0], L[i + 1][1], L.kind, -1);
  // the way is the brightest thing here: thick, warm, lit (a phone's small screen too)
  ctx.fillStyle = 'rgba(52,34,14,0.95)'; ctx.fill(woodFill);
  ctx.fillStyle = 'rgba(22,30,58,0.97)'; ctx.fill(stoneFill);
  ctx.strokeStyle = 'rgba(80,90,120,0.5)'; ctx.lineWidth = 1.2; ctx.setLineDash([6, 8]); ctx.stroke(hoist); ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(232,179,90,0.85)'; ctx.lineWidth = 2.6; ctx.stroke(rungs);
  ctx.strokeStyle = 'rgba(150,130,100,0.4)'; ctx.lineWidth = 1.6; ctx.stroke(hauledR);
  glow(ctx, hauled, '#7a6a52', '#c8b89a', 1.4, 0.5);
  glow(ctx, wood, GOLD, GOLDC, 2.6, 1);
  glow(ctx, stone, SLATE, SLATEC, 2.6, 1);
  glow(ctx, lead, SLATE, SLATEC, 2.6, 1);
  if (R.lit) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = R.lit.style; ctx.lineWidth = 3; ctx.stroke(wood); ctx.stroke(stone); ctx.stroke(lead); ctx.globalCompositeOperation = 'source-over'; }
  // ---- the gargoyles' backs: there to stand on, and seen when the lightning shows them
  const m = R.mant;
  for (const g of D.GARG) {
    const L = g[3]; if (!inX(v, L[0][0] - 20, L[1][0] + 20)) continue;
    const near = m ? max(0, 1 - hypot(m.pos.x - g[0] - 40, m.pos.y - L[0][1]) / 260) : 0, a = max(0.12, rv, near);
    const p = new Path2D(); line(p, L[0][0], L[0][1], L[1][0], L[1][1]); glow(ctx, p, '#b8ccff', '#ffffff', 1.5, a);
  }
  // ---- the ropes' sallies: the striped grip, so a bell rope is seen as one
  for (const r of w.ropes) {
    if (!inBox(v, r.x - 260, r.y - 20, r.x + 260, r.y + r.len + 60)) continue;
    const N = r.ch.nodes, Pn = r.v.nodes, n = N.length, a = floor(n * 0.52), b = min(n - 1, floor(n * 0.86));
    for (let i = a; i < b; i++) { const p = Pn[N[i]], q = Pn[N[i + 1]]; ctx.strokeStyle = ['#ff4a5a', '#f4f0e0', '#4a8aff'][i % 3]; ctx.lineWidth = 7; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
    ctx.lineCap = 'round';
    const tail = Pn[N[n - 1]]; ctx.fillStyle = GOLDC; ctx.beginPath(); ctx.arc(tail.x, tail.y, 3.5, 0, PI * 2); ctx.fill();
  }
  // ---- the bats. The engine would draw each as the moth it takes it for: for as long as
  // it draws its prey they are out of its sight, and put back after (drawFront)
  for (const q of w.bats) { const b = q.b; if (b.alive && inBox(v, b.x - 40, b.y - 40, b.x + 40, b.y + 40)) drawBat(ctx, b, q, t); q.sx = b.x; b.x = 1e7; }
}

function drawFront(R, w, v, D) {
  const { ctx } = R, t = R.t;
  for (const q of w.bats) if (q.b.x > 1e6) q.b.x = q.sx;
  // ---- the spouts: a thread of water always, a column of it when the gutter fills
  for (const s of w.spouts) {
    if (!inX(v, s.x - 60, s.x + 60)) continue;
    const y1 = D.stoneTop(s.x) ?? 0, fy = D.yOn(D.FLY, s.x), on = s.on, wd = 3 + 21 * (on >= 1 ? 1 : 0) + 10 * (on < 1 ? on : 0);
    const g = ctx.createLinearGradient(0, s.y, 0, y1); g.addColorStop(0, `rgba(170,200,255,${0.22 + 0.24 * min(1, on)})`); g.addColorStop(1, `rgba(170,200,255,${0.08 + 0.14 * min(1, on)})`);
    ctx.fillStyle = g; ctx.fillRect(s.x - wd / 2, s.y, wd, y1 - s.y);
    const st = new Path2D(); for (let k = 0; k < (on >= 1 ? 7 : 2); k++) { const x = s.x + (hash(k + 3) - 0.5) * wd, y = s.y + ((t * (700 + 200 * hash(k)) + k * 173) % (y1 - s.y)); line(st, x, y, x, min(y1, y + 46)); }
    ctx.strokeStyle = 'rgba(225,238,255,0.6)'; ctx.lineWidth = 1.3; ctx.stroke(st);
    // where it lands: on the buttress under it, and on the leads
    const sp = new Path2D();
    for (const y of [fy, y1]) if (y !== null) for (let k = 0; k < (on >= 1 ? 6 : 2); k++) { const a = -PI / 2 + (hash(k * 5 + floor(t * 9)) - 0.5) * 2.2, l = (on >= 1 ? 34 : 12) * (0.4 + hash(k + floor(t * 9))); line(sp, s.x, y, s.x + cos(a) * l, y + sin(a) * l); }
    ctx.strokeStyle = 'rgba(200,222,255,0.55)'; ctx.lineWidth = 1.4; ctx.stroke(sp);
  }
  // ---- the rain: outside only (the towers are roofed)
  const Wv = v.x1 - v.x0, Hv = v.y1 - v.y0, rain = new Path2D();
  for (let i = 0; i < 110; i++) {
    const sp = 900 + 500 * hash(i), x = v.x0 + (((i * 173.3 + t * 130 + hash(i + 50) * Wv) % Wv) + Wv) % Wv, y = v.y0 + ((i * 97.7 + t * sp) % Hv);
    const wx = x;
    if ((wx > 1200 && wx < 2600 && y > -1640) || (wx > 4600 && y > -3760 && y < -1700) ) continue;
    const top = D.stoneTop(wx); if (top !== null && y > top - 4) continue;
    line(rain, wx, y, wx - 9, y + 38 + 22 * hash(i + 9));
  }
  ctx.strokeStyle = 'rgba(160,190,255,0.3)'; ctx.lineWidth = 1.1 / max(0.5, R.z) + 0.4; ctx.stroke(rain);
  // ---- the lightning on everything
  const fl = w.flash || 0;
  if (fl > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(170,190,255,${0.13 * fl})`; ctx.fillRect(v.x0, v.y0, Wv, Hv); ctx.globalCompositeOperation = 'source-over'; }
}

/* ================================================================ the world */
export default {
  id: 'belltower', name: 'THE BELL TOWER',
  par: 80,                       // the tower by itself: 56.3 s (tools/worlds/belltower.mjs belltowerrun); the town before it, about 25
  calm: 'belltower',
  ambience: 'spore',            // (a low wind and far chimes: audio.js has no rain)
  // slate blue and candle gold: a wet night. Bronze where you stand on a bell, hemp for its rope
  theme: {
    sky: [[0, '#03050c'], [0.45, '#090f22'], [0.78, '#131b36'], [1, '#222a46']],
    body: 'moon', stars: false, clouds: false, particles: 'rain', layerVPar: 0.3,
    layerCol: ['#0a1020', '#0b1326', '#0d172e'], layerEdge: ['rgba(140,170,255,0.09)', 'rgba(150,180,255,0.13)', 'rgba(170,190,255,0.17)'], haze: '14,22,46',
    layerGlow: 'rgba(255,196,104,',
    greenCol: ['#080d1a', '#0a1020', '#0b1326'], roofCol: ['rgba(20,30,58,0.9)', 'rgba(24,36,68,0.92)', 'rgba(28,42,78,0.95)'],
    stemFill: '#1a1208', stemEdge: GOLD, stemCore: GOLDC,
    leafFill: '#0c1c18', leafEdge: '#5fd8a8', leafCore: '#e0fff2', vein: 'rgba(95,216,168,0.35)',
    bladeEdge: '#9ad8c0', bladeCore: '#f0fff8', vineEdge: '#d8c08a',
    padFill: '#0c2a1c', padEdge: '#4fe0a0', padCore: '#d0ffe8',
    ground: 'stone', groundFill: '#0a0e1c', groundEdge: SLATE, groundCore: SLATEC, tuft: 'rgba(143,176,255,0)',
    water: 'rgba(6,12,30,0.93)', waterEdge: '#7fa8ff', waterCore: '#e0ecff', glint: '170,200,255',
    facet: 'rgba(232,179,90,0.2)', cattail: '#2a2014', cattailEdge: GOLD,
    banner: '#ffd88a', island: '#0a0e1c', islandEdge: 'rgba(143,176,255,0.4)',
  },
  air: { mist: '120,150,255', mistA: 0.05, lantern: '255,236,190' },
  bloom: ['#ffe08a', '#8fb0ff', '#fff6d8'],
  // the town, far off: steeples and a hill on the farthest band; steep roofs nearer, a window lit here and there
  layerItem(L, rnd, x) {
    const r = rnd();
    if (L === 0) return r < 0.3 ? { kind: 'steeple', x, h: 260 + rnd() * 300, w: 26 + rnd() * 20, ph: rnd() * 6 } : { kind: 'hills', x, w: 500 + rnd() * 500, h: 90 + rnd() * 140, ph: rnd() * 6 };
    return r < 0.12 && L === 1 ? { kind: 'steeple', x, h: 180 + rnd() * 160, w: 20 + rnd() * 12, ph: rnd() * 6 } : { kind: 'gables', x, n: 2 + floor(rnd() * 4), h: (L === 1 ? 70 : 50) + rnd() * 70, ph: rnd() * 6 };
  },
  layerPath(fill, edge, glowP, it, x, t, xp) {
    if (it.kind === 'steeple') {
      // a church tower and its spire, a light in the belfry
      const w = it.w, h = it.h;
      fill.moveTo(x - w, 0); fill.lineTo(x - w, -h * 0.55); fill.lineTo(x + w, -h * 0.55); fill.lineTo(x + w, 0); fill.closePath();
      xp.roof.moveTo(x - w - 3, -h * 0.55); xp.roof.lineTo(x, -h); xp.roof.lineTo(x + w + 3, -h * 0.55); xp.roof.closePath();
      edge.moveTo(x - w - 3, -h * 0.55); edge.lineTo(x, -h); edge.lineTo(x + w + 3, -h * 0.55);
      glowP.moveTo(x + 3, -h * 0.47); glowP.arc(x, -h * 0.47, 3, 0, PI * 2);
      return true;
    }
    if (it.kind === 'gables') {
      // a row of houses, steep-roofed, chimneys, a window lit in some
      let hx = x;
      for (let k = 0; k < it.n; k++) {
        const w = 40 + ((k * 37 + it.ph * 10) % 30), h = it.h * (0.6 + ((k * 53) % 50) / 100);
        fill.moveTo(hx, 0); fill.lineTo(hx, -h); fill.lineTo(hx + w, -h); fill.lineTo(hx + w, 0); fill.closePath();
        xp.roof.moveTo(hx - 3, -h); xp.roof.lineTo(hx + w / 2, -h - w * 0.75); xp.roof.lineTo(hx + w + 3, -h); xp.roof.closePath();
        edge.moveTo(hx - 3, -h); edge.lineTo(hx + w / 2, -h - w * 0.75); edge.lineTo(hx + w + 3, -h);
        fill.rect(hx + w * 0.7, -h - w * 0.62, 6, w * 0.4);
        if ((k * 7 + floor(it.ph * 3)) % 3 === 0) glowP.rect(hx + w * 0.4, -h * 0.6, 5, 7);
        hx += w + 2;
      }
      return true;
    }
    return false;
  },
  /* In D dorian, all three, so a bell rung or the hour striking is a change of light, not
     of piece.
       belltower  the calm: an organ's pad, a plucked ground, a bell with the tune, slow
       peal       a bell near you is swinging: change-ringing, the bells running down the
                  scale and over one another, twice as fast
       hour       the hour strikes in the great tower: full, brass over the choir, kettledrums, in on a crash */
  moods: {
    belltower: { bpm: 66, steps: 16, root: 62, mode: 'dorian', prog: [0, 3, 0, 6, 0, 3, 4, 0],
      lead: { inst: 'bell', oct: 1, rhythm: 'x.....x...x.....', vol: 0.3 },
      bass: { inst: 'tri', pat: 'R.......5.......', vol: 0.5 },
      comp: { inst: 'pluck', kind: 'arp', pat: 'x...x...x...x.x.', vol: 0.16 },
      pad: { inst: 'pad', vol: 0.2, dark: true },
      drums: { timp: 'x...............' }, echo: 0.5 },
    peal: { bpm: 132, steps: 16, root: 62, mode: 'dorian', prog: [0, 3, 0, 4, 0, 3, 6, 4],
      lead: { inst: 'bell', oct: 1, rhythm: 'x.x.x.x.x.x.x.x.', vol: 0.3 },
      bass: { inst: 'tri', pat: 'R...5...R...5...', vol: 0.5 },
      comp: { inst: 'bell', kind: 'arp', pat: '.x.x.x.x.x.x.x.x', vol: 0.12, oct: 2 },
      pad: { inst: 'pad', vol: 0.14 },
      drums: { shaker: '..x...x...x...x.', tom: '............x.x.' }, echo: 0.4 },
    hour: { bpm: 104, steps: 16, root: 62, mode: 'dorian', prog: [0, 6, 3, 4, 0, 6, 5, 4], enter: 'crash',
      lead: { inst: 'brass', oct: 1, rhythm: 'x...x.x.x...x.x.', vol: 0.32 },
      bass: { inst: 'bass', pat: 'R.R.5.R.R.R.5.O.', vol: 0.5 },
      comp: { inst: 'bell', kind: 'arp', pat: 'x.x.x.x.x.x.x.x.', vol: 0.14, oct: 2 },
      pad: { inst: 'choir', vol: 0.22 },
      drums: { kick: 'x.......x.......', timp: 'x.....x.........', tom: '..........x.x.xx', hat: '..x...x...x...x.' }, echo: 0.3 },
  },
  sections: [
    ['the bridge', -8260, -6420],
    ['the gate', -6420, -5000],
    ['the market', -5000, -3440],
    ['the chapel hill', -3440, 80],
    ['the square', 80, 1440],
    ['the ringing chamber', 1440, 2640, [1444, -40]],
    ['the nave roof', 2640, 4620, [2725, -1340]],
    ['the great tower', 4620, 6330, [4630, -1740]],
    ['the spire', 6330, 6340, [6000, -3640]],
  ],
  build,
};
