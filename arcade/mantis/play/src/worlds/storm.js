/*
 * THE STORM. World 13: Kansas, 1935. Ochre dust, a black wall of cloud coming, a white
 * farmhouse, a windmill. Built by height: 3,200 up from the yard to the still air.
 *
 *   0  the county fair x -8,950 to -640, the evening before: the high striker, the great
 *                      wheel, main street, the elevator, the wind wagon (storm-fair.js)
 *   1  the yard        the wind turns: six seconds one way, two of calm, six the other.
 *                      The washing shows it, and the vane. A tumbleweed to bounce on
 *   2  the fields      two gullies, each rim higher than the last. LOW the ditch, in the
 *                      lee; MIDDLE three tumbleweeds bounding over with the wind, a throw
 *                      apart; HIGH the locusts, blown past in a band
 *   3  the windmill    the wall of dust stops the land: the mill is the way over it. LOW
 *                      the tower's stages; MIDDLE its sails, which turn with the wind and
 *                      back with it; HIGH the prey round it. From its cap, the kite's
 *                      string, and from the kite a sheet off the line, going over with the
 *                      wind (or a glide, with it and never against it)
 *   4  the twister     wreckage circles it, each piece higher than the one ahead of it:
 *                      what is in front will hold you, what has gone behind will not. A
 *                      fall is caught by the wall of it, once. From the top, the air goes
 *                      up and out
 *   5  still air       stars. The farmhouse, lifted whole, turning slowly. The flower is
 *                      in its window box
 *
 * The clue: the scarecrow, which has long folded arms and a three-cornered head and was
 * here before the farm (stand on its arm). The secrets: the storm cellar, left of where you
 * begin the yard; the scarecrow; and the petal, in the twister's eye: let go on the inside.
 */
import { makeStem, makeBlade, makeGround, makeDriven } from '../plants.js';
import { makeBug } from '../bugs.js';
import { makeMover } from '../traps.js';
import { glow } from '../draw.js';   // (used only inside functions: a cycle)
import { drawOther } from '../figure.js';
import { buildFair, drawFairBack, drawFairMid, drawFairSky, fairFrame, FAIRG, FAIR0 } from './storm-fair.js';

const { sin, cos, abs, min, max, PI, floor, asin } = Math;
const hash = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };
const ss = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

/* The wind's clock: 16 seconds. It blows right for six (easing in and out), drops for two,
   blows left for six, drops for two. gale: -1..1, which way and how hard. drift: 0..1, how
   far a loose thing has been carried (out on the first blow, back on the second). */
export const STORM = { period: 16, ramp: 0.6, wind: 900, folded: 0.4 };
const RAMP = STORM.ramp, BLOW = 6 - RAMP;
const wrap = c => ((c % 16) + 16) % 16;
const gale = c => { const u = wrap(c); return u < 6 ? min(1, u / RAMP, (6 - u) / RAMP) : u < 8 ? 0 : u < 14 ? -min(1, (u - 8) / RAMP, (14 - u) / RAMP) : 0; };
const blown = u => u < RAMP ? u * u / (2 * RAMP) : u < 6 - RAMP ? RAMP / 2 + (u - RAMP) : BLOW - (6 - u) * (6 - u) / (2 * RAMP);
const drift = c => { const u = wrap(c); return u < 6 ? blown(u) / BLOW : u < 8 ? 1 : u < 14 ? 1 - blown(u - 8) / BLOW : 0; };

// where things are
const LAD = 4300, HILL = -500, MX = 5000, HUB = -1240, CAP = -1300, WALL = 5380, DUST = -1100;
const AY = -1560, A0 = 6700, A1 = 7770, MY = -2330, CX = 8400, EY = -1330, FY = -3200, F0 = 9700, GX = 10760;
const PLUME = -3340, RIM = -2930;
const NR = 11, OMEGA = 2 * PI / 11;
const ringY = k => -1610 - 130 * k, ringR = k => 380 + 22 * k;
const HALF = { plank: 58, door: 72, fence: 76, wagon: 96, roof: 122, sail: 100, tub: 62, crow: 88 };
const KA = ['wagon', 'plank', 'door', 'fence', 'roof', 'plank', 'sail', 'tub', 'crow', 'door', 'roof'];
const KB = ['door', 'fence', 'plank', 'tub', 'sail', 'crow', 'plank', 'wagon', 'door', 'fence', 'roof'];

/* ------------------------------------------------------------------ drawing, small tools */
const mk = () => ({ fill: new Path2D(), wood: new Path2D(), white: new Path2D(), iron: new Path2D(), red: new Path2D(), deck: new Path2D() });
const line = (p, pts, close) => { p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); if (close) p.closePath(); };
const solid = (B, key, pts) => { line(B.fill, pts, true); line(B[key], pts, true); };
const ink = (ctx, B, k = 1, fill = '#130c05', w = 1.1) => {
  ctx.fillStyle = fill; ctx.globalAlpha = min(1, k * 1.2); ctx.fill(B.fill); ctx.globalAlpha = 1;
  glow(ctx, B.wood, '#e8b060', '#fff2d0', w, 0.8 * k); glow(ctx, B.white, '#ffe9c4', '#ffffff', w, 0.85 * k);
  glow(ctx, B.iron, '#8fc8dc', '#eaffff', w * 0.9, 0.7 * k); glow(ctx, B.red, '#ff7a4a', '#ffe0c8', w, 0.85 * k);
  glow(ctx, B.deck, '#fff0c0', '#ffffff', w * 1.5, k);   // the line you stand on: the brightest thing there is
};
// what has gone behind: cold and faint, so it does not look like footing
const inkGone = (ctx, B, k) => {
  ctx.fillStyle = '#0a0a10'; ctx.globalAlpha = 0.5 * k; ctx.fill(B.fill); ctx.globalAlpha = 1;
  ctx.strokeStyle = `rgba(120,140,170,${0.55 * k})`; ctx.lineWidth = 1.4;
  for (const key of ['wood', 'white', 'iron', 'red', 'deck']) ctx.stroke(B[key]);
};
const tf = (cx, cy, a = 0, s = 1) => { const c = cos(a) * s, n = sin(a) * s; return (x, y) => [cx + x * c - y * n, cy + x * n + y * c]; };
const gon = (T, cx, cy, r, n, rot = 0) => { const pts = []; for (let i = 0; i < n; i++) { const a = rot + i / n * PI * 2; pts.push(T(cx + cos(a) * r, cy + sin(a) * r)); } return pts; };

// a piece of wreckage (and the scarecrow): x along its deck, the deck at y 0, y down
function pieceArt(B, kind, T, h, t, look = 0) {
  const S = (key, pts) => solid(B, key, pts.map(([x, y]) => T(x, y))), L = (key, pts) => line(B[key], pts.map(([x, y]) => T(x, y)));
  line(B.deck, [T(-h, 0), T(h, 0)]);
  switch (kind) {
    case 'plank': S('wood', [[-h, 0], [h, 0], [h, 9], [-h + 9, 12], [-h, 6]]); L('wood', [[-h * 0.3, 0], [-h * 0.3, 9]]); break;
    case 'door':
      S('wood', [[-h, 0], [h, 0], [h, 14], [-h, 14]]);
      L('wood', [[-h, 14], [-h * 0.34, 0]]); L('wood', [[-h * 0.34, 14], [h * 0.34, 0]]); L('wood', [[h * 0.34, 14], [h, 0]]);
      L('iron', [[h - 14, 14], [h - 14, 26], [h - 5, 26]]); break;
    case 'fence':
      S('white', [[-h, 0], [h, 0], [h, 6], [-h, 6]]);
      for (let x = -h + 8; x < h - 8; x += 24) S('white', [[x, 6], [x + 10, 6], [x + 10, 42], [x + 5, 52], [x, 42]]);
      L('white', [[-h, 30], [h, 30]]); break;
    case 'wagon':
      S('wood', [[-h, 0], [h, 0], [h - 8, 30], [-h + 8, 30]]); L('wood', [[-h + 4, 15], [h - 4, 15]]);
      for (const wx of [-h * 0.56, h * 0.56]) { solid(B, 'iron', gon(T, wx, 40, 25, 10, t * 2)); for (let s = 0; s < 3; s++) { const a = t * 2 + s * PI / 3; L('iron', [[wx - cos(a) * 25, 40 - sin(a) * 25], [wx + cos(a) * 25, 40 + sin(a) * 25]]); } }
      L('wood', [[h - 4, 22], [h + 52, 36]]); break;
    case 'roof':
      S('wood', [[-h, 0], [h, 0], [h - 16, 17], [-h + 16, 17]]);
      for (let x = -h + 22; x < h - 6; x += 22) L('wood', [[x, 0], [x - 7, 17]]);
      L('wood', [[-h + 34, 17], [-h + 52, 62]]); L('wood', [[h - 30, 17], [h - 58, 52]]); L('wood', [[-8, 17], [4, 40]]); break;
    case 'sail':
      S('wood', [[-h, 0], [h, 0], [h, 6], [-h, 6]]); L('wood', [[-h + 10, 36], [h, 36]]);
      for (let x = -h + 10; x <= h; x += 27) { L('wood', [[x, 6], [x, 36]]); if ((x | 0) % 2) L('white', [[x, 36], [x + 9 + 5 * sin(t * 7 + x), 54]]); }
      break;
    case 'tub': S('iron', [[-h, 0], [h, 0], [h + 12, 34], [-h - 12, 34]]); L('iron', [[-h - 18, 34], [h + 18, 34]]); L('iron', [[-h * 0.5, 8], [h * 0.5, 8]]); break;
    case 'crow': {
      // its arm is the deck: the pole, the coat in tatters, long forelegs folded back up
      // under the bar, and over it a three-cornered head that looks at you
      S('wood', [[-h, 0], [h, 0], [h, 7], [-h, 7]]); L('wood', [[0, 7], [0, 128]]);
      const f = 6 * sin(t * 5), g = 5 * sin(t * 6.3 + 1);
      S('red', [[-h * 0.55, 7], [h * 0.55, 7], [h * 0.44 + f, 70], [h * 0.2 + g, 54], [0 + f, 86], [-h * 0.24 + g, 58], [-h * 0.46 + f, 76]]);
      for (const s of [-1, 1]) { L('wood', [[s * h, 7], [s * (h - 16), 58], [s * (h - 5), 16]]); L('wood', [[s * (h - 12), 44], [s * (h - 20), 40]]); L('wood', [[s * (h - 10), 32], [s * (h - 18), 28]]); }
      L('wood', [[0, 0], [0, -14]]);
      S('wood', [[-17 + look * 3, -46], [17 + look * 3, -46], [look * 6, -13]]);
      L('wood', [[-27, -47], [27, -47]]); L('wood', [[-13, -47], [-9, -62], [9, -62], [13, -47]]);
      L('white', [[-9 + look * 5, -39], [-6 + look * 5, -39]]); L('white', [[6 + look * 5, -39], [9 + look * 5, -39]]);
      break;
    }
  }
}

/* ------------------------------------------------------------------ the world */
function build() {
  const plants = [], bugs = [];
  const add = p => (plants.push(p), p);
  let clk = 0, my = 0, vane = 1, wings = false;
  const calm = (type, x, y) => { const b = makeBug(type, x, y, { calm: true }); bugs.push(b); return b; };
  const isle = (x0, x1, y, d = 150) => Object.assign([[x0, y + 16], [x0 + 34, y], [x1 - 34, y], [x1, y + 16]], { under: d });
  const ledge = (x0, x1, y, d = 14) => Object.assign([[x0, y + 3], [x0 + 6, y], [x1 - 6, y], [x1, y + 3]], { under: d, block: true, paved: true, low: true });

  // ------------------------------------------------------------- the land, and what is left of it
  // the two gullies: [near rim x, y, far rim x, y]: the line the tumbleweeds bound along
  const GULLY = [[1560, 0, 2700, -250], [3100, -250, 4200, HILL]];
  const rimY = (g, x) => g[1] + (g[3] - g[1]) * max(0, min(1, (x - g[0]) / (g[2] - g[0])));
  // the mill's stages, inside the tower, a jump apart (the sails come down past them)
  const FLOORS = [-633, -767, -900];
  // the cap, and its ladder: up the tower's near side from the hill, the low way, walked
  const capPoly = ledge(MX - 80, MX + 80, CAP, 30), ladPoly = Object.assign([[LAD, HILL - 2], [MX - 86, CAP + 2]], { under: 10, paved: true, low: true }), armPoly = ledge(2835, 2965, -410, 7);
  // the low way over the gap past the kite: what the dust has not yet taken, a barn's roof, a wagon, a
  // tank's top, each a hop over the last, up to the island (slow: down and up again, and in the open wind)
  const LOW = [[6060, 6360, -1300, 'roof'], [6440, 6570, -1400, 'wagon'], [6610, 6690, -1478, 'tank']];
  const lowPolys = LOW.map(([x0, x1, y]) => ledge(x0, x1, y, 12));
  const isleA = isle(A0, A1, AY, 170), isleM = isle(7450, 7700, MY, 110), isleE = isle(CX - 140, CX + 140, EY, 90), isleF = isle(F0, 11440, FY, 260);
  // the fair and the road from it, before all this (storm-fair.js): one line of ground with the yard
  const wind = { clk: () => clk, gale: () => gale(clk), drift: () => drift(clk) }, fair = buildFair(wind);
  const ground = add(makeGround([
    // the cellar (a pit, its steps up to the yard), the yard, the first gully, the terrace,
    // the second gully, the mill's hill, and the wall of dust the hill ends at
    [...FAIRG.map(q => q.slice()), [-640, 125], [-420, 125], [-290, 0], [300, 3], [900, 0], [1560, 0],
      [1700, 110], [2180, 110], [2700, -250], [3100, -250], [3280, -80], [3700, -80], [4200, HILL], [5100, HILL - 4], [WALL, HILL]],
    armPoly,                                                             // the scarecrow's arm
    ...FLOORS.map(y => ledge(MX - 65, MX + 65, y)), capPoly, ladPoly,    // the mill's stages, its cap, and its ladder
    isleA, isleM, isleE, isleF, ...lowPolys, ...fair.decks,
  ]));
  // the dust: it has taken everything past the hill, to this height. Fall into it and you are lost
  const water = [{ x0: WALL + 6, x1: 11500, y: DUST }];
  const landCh = ground.chains[0], capCh = ground.chains.find(c => c.poly === capPoly), ladCh = ground.chains.find(c => c.poly === ladPoly);

  // ------------------------------------------------------------- 1: the yard
  const post = (x, y, h) => { const p = add(makeStem(x, y, { height: h, r: 6, seed: 3, leaves: false, stiff: 40, branches: [] })); p.static = true; return p; };
  post(560, 0, 215); post(940, 0, 215);                                   // the washing line's
  add(makeStem(-770, 0, { height: 520, seed: 4, leaves: false, branches: [{ at: 0.45, ang: -1.0, len: 140, leaves: false }, { at: 0.7, ang: 1.0, len: 150, leaves: false }, { at: 0.88, ang: -0.9, len: 100, leaves: false }] }));
  add(makeStem(405, 2, { height: 250, seed: 6, flower: 48, branches: [{ at: 0.55, ang: 1.0, len: 70 }] }));     // sunflowers
  add(makeStem(232, 2, { height: 300, seed: 7, flower: 44, branches: [{ at: 0.5, ang: -1.0, len: 70 }] }));
  calm('fly', 740, -270); calm('fly', 880, -320); calm('moth', -520, 40); calm('moth', -460, 80); calm('moth', -250, -90);
  // loose things: tumbleweeds. A ball that rolls where the wind takes it; its top throws you
  const weeds = [];
  const weed = (xf, yf, r = 36) => {
    const pl = add(makeMover(r - 6, () => { const x = xf(); return { x, y: yf(x) - 2 * r, a: 0 }; }, { r: 2.5, n: 3 }));
    pl.chains[0].bounce = 600; weeds.push({ pl, r, yf });
  };
  weed(() => 1050 + 330 * drift(clk), () => 0, 40);

  // ------------------------------------------------------------- 2: the fields
  GULLY.forEach((g, i) => {
    const span = g[2] - g[0] - 160 - 420;
    for (const k of [0, 1, 2]) weed(() => g[0] + 80 + k * 210 + span * drift(clk), x => rimY(g, x) - 10 - 30 * abs(sin((x - g[0]) / 95)), 42);
  });
  // the locusts: a band blown over each gully with the wind, and back with it
  const swarm = [];
  const band = (x0, y0, n, dx, dy, amp, type = 'fly') => { for (let i = 0; i < n; i++) swarm.push({ b: calm(i === n - 2 ? 'moth' : type, x0 + i * dx, y0 + i * dy), x0: x0 + i * dx, amp }); };
  fair.hang({ add, calm, band });
  band(1240, -200, 7, 140, -46, 1000); band(2800, -440, 7, 140, -44, 1000);
  for (const [x, y, h, s] of [[2760, -250, 300, 11], [3040, -250, 340, 12], [4200, HILL, 300, 13]]) add(makeBlade(x, y, { height: h, lean: 0.06, seed: s, r: 4.4 }));
  for (const [x, s] of [[1880, 21], [1990, 22], [2090, 23], [3430, 24], [3540, 25]]) { const b = add(makeBlade(x, x < 3000 ? 110 : -80, { height: 190 + s * 3, lean: 0.04, seed: s, r: 4 })); b.decor = true; }

  // ------------------------------------------------------------- 3: the windmill
  // four sails on a hub: they turn with the wind, stop when it drops, and turn back with it
  const SPIN = 3.4, sailA = i => 0.4 + SPIN * drift(clk) + i * PI / 2;
  const sails = [0, 1, 2, 3].map(i => {
    const pl = add(makeMover(80, () => { const a = sailA(i); return { x: MX + cos(a) * 270, y: HUB + sin(a) * 270, a }; }, { r: 5, n: 5 }));
    pl.chains[0].oneSided = 0; pl.sail = i; return pl;
  });
  // the tower's ladder, up its near leg to the cap: the low way, always there (walk into it)
  [[4520, -720], [4630, -850], [4720, -990], [4790, -1130], [4850, -1270], [4930, -1420]].forEach(([x, y]) => calm('fly', x, y)); calm('moth', MX + 30, CAP - 150);
  // the kite: its string from the mill's cap (a line to walk), and its spar to stand on
  const KS = [MX + 66, CAP + 10], KK = [5880, -1716], NS = 11, SPAR = 140;
  const kitePt = (i, out) => {
    const sx = 16 * gale(clk) + 5 * sin(clk * 1.3), sy = 7 * sin(clk * 0.9 + 1);
    if (i < NS) { const u = i / (NS - 1); out[0] = KS[0] + (KK[0] - KS[0]) * u + sx * u; out[1] = KS[1] + (KK[1] - KS[1]) * u + sy * u + 88 * u * (1 - u); }
    else { const j = i - NS + 1; out[0] = KK[0] + sx + j * SPAR / 3; out[1] = KK[1] + sy - j * 1.5; }
    return out;
  };
  const kpts = []; for (let i = 0; i < NS + 3; i++) kpts.push(kitePt(i, [0, 0]));
  const kq = [0, 0];
  const kite = add(makeDriven('vine', kpts, kpts.map((_, i) => i < NS ? 3 : 5), pl => { const C = pl.chains[0].nodes; for (let i = 0; i < C.length; i++) { kitePt(i, kq); const n = pl.nodes[C[i]]; n.x = kq[0]; n.y = kq[1]; } }));
  for (let i = 0; i < 4; i++) calm('gnat', 5240 + i * 170, -1500 - i * 84);
  // a sheet off the line: it goes over to the far side with the wind, and comes back with it
  const sheet = add(makeMover(62, () => { const d = drift(clk); return { x: 6132 + 470 * d, y: -1700 + 112 * d + 7 * sin(clk * 2.1), a: 0.06 * sin(clk * 1.6) }; }, { r: 4, n: 5 }));
  // and over the gap past the kite, a band the wind brings to you when it is against you: a chain upwind
  const kiteBand = (band(6080, -1800, 6, 112, 16, 220), swarm.slice(-6).map(s => s.b));
  add(makeBlade(6900, AY, { height: 260, lean: 0.08, seed: 31, r: 4.2 })); add(makeBlade(7280, AY, { height: 300, lean: 0.05, seed: 32, r: 4.2 }));

  // ------------------------------------------------------------- 4: the twister
  /* Two pieces to a ring, opposite each other, every ring turning at one pace. Each ring's
     piece trails the one below it by a jump (250 along the arc) and is 130 higher: a stair
     that comes round the front from the left, climbs toward the left, and is carried off
     to the right and behind. In front a piece is a deck; behind, it is scenery. */
  const pieces = []; let off = 2.2;
  for (let k = 0; k < NR; k++) {
    if (k) off -= 2 * asin(125 / ((ringR(k - 1) + ringR(k)) / 2));
    for (const j of [0, 1]) {
      const kind = (j ? KB : KA)[k], half = HALF[kind], q = { k, j, kind, half, R: ringR(k), y: ringY(k), off: off + j * PI, phi: 0, front: true };
      q.at = () => { q.phi = OMEGA * clk + q.off; return { x: CX + q.R * sin(q.phi), y: q.y + 5 * sin(clk * 1.7 + k * 2 + j), a: 0.04 * sin(clk * 1.3 + k * 1.7 + j * 2) }; };
      q.pl = add(makeMover(half, q.at, { r: 5, n: max(3, Math.round(half / 30) + 1) })); q.pl.piece = q; pieces.push(q);
    }
  }
  // locusts drawn up into it, circling faster than the wreckage: out of sight behind, like it
  const swirl = [];
  for (let i = 0; i < 6; i++) swirl.push({ b: calm('fly', CX, -1780 - i * 210), R: 250 + 26 * i, y: -1780 - i * 210, off: i * 2.1 });
  calm('moth', CX + 50, EY - 110);

  // ------------------------------------------------------------- 5: still air
  add(makeStem(10120, FY, { height: 280, seed: 41, flower: 48, branches: [{ at: 0.5, ang: -1.0, len: 80 }] }));
  add(makeStem(11230, FY, { height: 330, seed: 42, flower: 44, branches: [{ at: 0.55, ang: 1.0, len: 90 }] }));
  calm('moth', 10300, FY - 260); calm('fly', 11050, FY - 200);
  const door = add(makeStem(GX, FY, { height: 150, r: 4, seed: 43, leaves: false, flower: 320, goal: true, branches: [] }));

  // checkpoints. Two are up on things (the mill's cap, the island half way up the twister):
  // they are reached by standing on them, not by passing under them (update)
  // (the island before the twister and the still air are the tops of climbs: passed only from on
  // them or just under, not from the dust, nor from a fall past the twister's far side)
  const checkpoints = [...fair.checkpoints, [80, 0], [1500, 0], [2800, -250], [4230, HILL], [1e7, CAP], [6800, AY, 140], [1e7, MY], [9800, FY, 160]].map(([x, y, below]) => below ? { x, y, below } : { x, y });
  const perches = [{ cp: checkpoints[4 + fair.checkpoints.length], poly: capPoly, x: MX }, { cp: checkpoints[6 + fair.checkpoints.length], poly: isleM, x: 7575 }];
  const hints = [
    ...fair.hints,
    { x: 260, y: -430, title: 'THE STORM', line: 'the wind blows six seconds one way, then turns · the washing shows which' },
    { x: 1270, y: -250, title: 'LOOSE THINGS', line: 'what the wind carries will carry you · {jump} on a tumbleweed and it throws you' },
    { x: 1720, y: -330, title: 'THE FIELDS', line: 'over on the tumbleweeds, with the wind · or through the ditch, out of it' },
    { x: 3880, y: HILL - 330, title: 'THE WINDMILL', line: 'walk up its ladder · or jump its stages to a sail: they turn with the wind, and back' },
    { x: MX, y: CAP - 330, title: 'THE KITE', line: 'up its string · glide with the wind, or ride the sheet over' },
    { x: 7330, y: AY - 320, title: 'THE TWISTER', line: 'what is in front will hold you · what has gone behind will not' },
    { x: 10040, y: FY - 330, title: 'STILL AIR', line: 'a flower is a door · it is in the window box' },
  ];
  const secrets = [
    { id: 'cellar', x: -530, y: 100, r: 100, title: 'THE STORM CELLAR', line: 'preserves, a lamp, and one flower kept alive in a jar' },
    { id: 'scarecrow', x: 2900, y: -432, r: 62, title: 'THE SCARECROW', line: 'it was standing here before there was a farm' },
    { id: 'petal', x: CX, y: EY - 30, r: 120, title: 'THE EYE', line: 'a petal, in the one place the wind is not' },
    ...fair.secrets,
  ];
  // the other mantis: once a visit, when you set out
  const other = { t: -1, x: 1040, y: -176 };
  // the twister's forgiveness: one gust, from the wall of it, to a fall
  let token = true, gust = null, standY = 0, onE = false;
  const inEye = (x, y) => abs(x - CX) < 150 && y > -1640 && y < DUST;

  const world = {
    plants, bugs, water, checkpoints, hints, ground, goal: door.flowers[0], secrets,
    theme: 'storm', name: 'THE STORM', goalName: 'THE WINDOW BOX', subtitle: 'it was lifted whole',
    checkpoint: checkpoints[0], spawn: { x: FAIR0 + 170, y: -90 }, killY: 600, bounds: { x0: FAIR0, x1: 11500 },
    liftCarries: true, liftRise: 520,
    fair, storm: { gale: () => gale(clk), drift: () => drift(clk), clock: () => clk, setClock: c => { clk = c; }, pieces, sails, sheet, kite, kiteBand, weeds, swarm, gust: () => gust, token: () => token, CX, isleM, isleE, capPoly, ladPoly },
    waterAt(x) { return x >= water[0].x0 && x <= water[0].x1 ? DUST : null; },
    // the air: the gale, where it reaches. Not down in a gully (the lee), not in the
    // twister, which has its own; and over the top of that, the outflow, steady, away
    airAt(x) {
      if (my < -3170 && x > CX - 700) return x < 9900 ? 420 : 0;
      if (x > 7750) return 0;
      if (x < -900) return STORM.wind * gale(clk) * fair.air(x, my);
      let z = x < 7550 ? 1 : (7750 - x) / 200;
      for (const g of GULLY) if (x > g[0] && x < g[2] && my > rimY(g, x) + 30) z *= 0.12;
      return STORM.wind * gale(clk) * z;
    },
    // what the animal feels of it: all of it on spread wings, and folded, much less: a
    // jump in a gale is still a jump, a glide is the wind's
    windAir(x) { const a = this.airAt(x); return wings || my < -3170 ? a : a * STORM.folded; },
    // past the wall of dust there is no land to see
    landAt(x) { return 1 - ss(WALL - 500, WALL + 300, x); },
    windAt(x) { return x > 7700 ? 30 * sin(clk * 2 + x * 0.01) : 170 * gale(clk) + 22 * sin(clk * 2.3 + x * 0.004); },
    // rising air: the gust that catches a fall, and the plume over the twister's top, which
    // goes up and then out over the still air
    liftAt(x, y) {
      let L = gust && (gust.up || gust.hold) ? 1500 : 0;
      if (y < RIM && y > PLUME && ((x > CX - 680 && x < CX + 780) || (x >= CX && x < F0 + 60 && y < -3120))) L += 1500 * min(1, (y - PLUME) / 160);
      return L;
    },
    frame(m) {
      const { x, y } = m.pos;
      if (x < -700) return fairFrame(m);
      if (x > 7350 && x < 9700 && y < AY + 200) return { zoom: 0.62, ax: max(CX - 460, min(CX + 260, x - 70)), ay: y - 120, k: 0.5 };
      // up the string, on the kite and over the gap: where you come down is on the screen (the island, the low way)
      if (x > 5300 && x < A0 + 120 && y < CAP + 200) return { zoom: 0.62, ax: max(x, (x + 6720) / 2), ay: (min(y, AY) - 1330) / 2, k: ss(5300, 5800, x) * 0.85 };
      if (x > 4450 && x < 5450 && y > CAP - 300) return { zoom: 0.7, ax: MX, ay: min(HILL - 160, y - 80), k: 0.4 };
      return null;
    },
    music(m) {
      const { x, y } = m.pos;
      if (x < -5700) return 'fair';
      if ((x > F0 - 400 && y < -3080) || inEye(x, y)) return 'eye';
      return x > 7300 && y < DUST ? 'twister' : null;
    },
    update(dt, t, m, fx, inp) {
      clk += dt; if (m.pos.x < -500) fair.update(dt, m, fx);
      // the ladder: walked into from the hill, it is walked up (one chain does not pass you to the next by itself)
      if (m.state === 'ground' && m.surf && inp && inp.stick.x > 0.3) {
        if (m.surf.ch === landCh && abs(m.pos.x - LAD) < 22) m.setSurface({ ch: ladCh, k: 0, t: 0.03, side: ladCh.oneSided }, 1, inp.stick);
        else if (m.surf.ch === ladCh && m.pos.x > MX - 110) m.setSurface({ ch: capCh, k: 0, t: 0.1, side: capCh.oneSided }, 1, inp.stick);
      } my = m.pos.y; wings = !!m.flutter && m.state === 'air';
      const alive = m.state !== 'dead', d = drift(clk), g = gale(clk);
      vane += (g - vane) * min(1, dt * 2.5);
      for (const s of swarm) s.b.hx = s.x0 + s.amp * d;
      // the wreckage: in front it holds you, behind it does not
      for (const q of pieces) {
        const front = cos(q.phi) > 0.03;
        if (front === q.front) continue;
        q.front = front; q.pl.decor = !front;
        if (!front && m.surf && m.surf.ch.plant === q.pl) { m.leaveSurface(); if (fx) fx.sfx('release', 200); }
      }
      for (const s of swirl) { const f = OMEGA * 1.6 * clk + s.off; s.b.hx = CX + s.R * sin(f); s.b.hy = s.y + 24 * sin(clk + s.off); s.b.hidden = !s.b.alive || cos(f) < 0; if (s.b.hidden && s.b.alive) { s.b.x = s.b.hx; s.b.y = s.b.hy; } }
      // the two checkpoints that are stood on
      const ch = m.state === 'ground' && m.surf ? m.surf.ch : null;
      for (const p of perches) {
        // (the island half way up is also had from the wreckage beside it: a piece of the sixth ring or higher, stood on)
        const half = p.poly === isleM && ch && ch.plant.piece && ch.plant.piece.k >= 5 && m.landedT > 0.15;
        if (p.cp.reached || !ch || (ch.poly !== p.poly && !(p.poly === capPoly && ch.plant === kite) && !half) || (m.pos.y > p.cp.y + 40 && !half)) continue;
        p.cp.reached = true; p.cp.x = p.x;
        if (checkpoints.indexOf(p.cp) >= checkpoints.indexOf(this.checkpoint)) this.checkpoint = p.cp;
        if (fx) { fx.sfx('checkpoint'); fx.text(p.x, p.cp.y - 40, 'SAVED', '#7dffb8', 14); }
      }
      // the kite's spar is footing: a fall from the sheet, or a glide the wind turned back, costs the crossing and not the string
      if (ch && ch.plant === kite && m.landedT > 0.3) { const kn = kite.nodes[kite.chains[0].nodes[NS]]; if (m.pos.x > kn.x - 10) m.foot = { x: kn.x + 24, y: kn.y - 34, cp: this.checkpoint }; }
      /* One gust. Fall from the wreckage and the wall of the twister throws you back up to
         where you fell from, once: land on something and it will do it again. Not in the
         eye, where there is no wind at all (so you can let go there, and fall into it). */
      if (!alive) { gust = null; token = true; onE = false; }
      else if (m.state === 'ground' || m.state === 'swing') { if (m.landedT > 0.008 || m.state === 'swing') token = true; standY = m.pos.y; onE = !!ch && ch.poly === isleE; if (gust) gust = null; }
      else if (gust) {
        /* The wall has you: up to the ring over the one you fell from, held at its edge until a piece of
           that ring comes round in front, and set down on it. Slow (a leap is quicker), and it does it
           once until you land. Over the top ring there is none: it throws you up into the plume */
        gust.t += dt;
        let q = null, tx = CX - 0.84 * ringR(gust.k);
        if (gust.k < NR) {
          // (it waits at the wall's edge for the next piece to come round in front there: it does not chase one)
          for (const c of pieces) if (c.k === gust.k && c.front && sin(c.phi) < -0.62 && (!q || sin(c.phi) < sin(q.phi))) q = c;
          if (q) tx = q.at().x + q.R * OMEGA * cos(q.phi) * 0.15;
        }
        const dx = gust.k < NR ? tx - m.pos.x : 0, vx = q ? q.R * OMEGA * cos(q.phi) : 0;
        if (gust.k < NR) m.vel.x = max(-480, min(480, dx * 4 + vx));   // (it has you: what the stick does is nothing to it)
        if (gust.up) {
          m.vel.y += (-520 - m.vel.y) * min(1, dt * 8);
          if (m.pos.y < gust.toY || gust.t > 3) { gust.up = false; gust.hold = gust.k < NR; }
        } else if (gust.hold) {
          m.vel.y += (6 * (gust.toY - m.pos.y) - m.vel.y) * min(1, dt * 8);
          if ((q && abs(dx) < 30) || gust.t > 9) gust.hold = false;
        } else if (m.pos.y > gust.toY + 240 || gust.t > 10) gust = null;
      }
      else if (token && m.state === 'air' && abs(m.pos.x - CX) < 800 && m.pos.y < DUST - 40 && m.pos.y > RIM) {
        const fell = m.vel.y > 240 && m.pos.y > standY + 110 && !inEye(m.pos.x, m.pos.y);
        const left = onE && abs(m.pos.x - CX) > 150 && m.pos.y > EY - 60;   // off the eye's island: the wall is right there
        if (fell || left) {
          let k = 0; while (k < NR && ringY(k) > standY - 40) k++; k = max(0, k - 1);
          gust = { t: 0, up: true, hold: false, k, toY: k < NR ? ringY(k) - 90 : RIM - 160 }; token = false; onE = false;
          if (fx) { fx.sfx('rebound', 500); fx.ring(m.pos.x, m.pos.y, '#ffd27a', 120); fx.text(m.pos.x, m.pos.y - 70, 'A GUST', '#ffd27a', 16); }
        }
      }
      // the other mantis, far off, as you set out
      if (other.t < 0) { if (alive && m.pos.x > 700 && fx) other.t = 0; } else if (other.t < 9) other.t += dt;
    },

    /* ---------------------------------------------------------------- what it draws */
    drawSky(R, G, Wd, Ht) {
      const { ctx } = R, t = R.t;
      if (R.fireflies.length) R.fireflies.length = 0;   // no fireflies in a dust storm (this renderer's, rebuilt with the next theme)
      drawFairSky(R, Wd, Ht);
      // the black wall of cloud, coming (from the road; at the fair it is not yet over the edge of things): it stands further over the sky the further you go
      const p = max(0, min(1, (R.cam.x + 400) / (WALL + 400))), up = ss(-900, -2900, R.cam.y);
      // the sun goes into the dust as the storm comes, and is not in the night over it: what the engine
      // drew of its disc is painted out again with the sky (else it shows through the cloud as a grey ghost)
      const sunGone = 1 - (1 - ss(0.1, 0.32, p)) * (1 - ss(-1500, -2300, R.cam.y));
      if (sunGone > 0.01 && R.bodyX !== undefined) {
        const sky = ctx.createLinearGradient(0, 0, 0, Ht); for (const [o, c] of R.T.sky) sky.addColorStop(o, c);
        // (the sky, and the glow round the sun as the engine drew it, so only the disc goes)
        const sg = ctx.createRadialGradient(R.bodyX, R.bodyY, 0, R.bodyX, R.bodyY, Ht * 0.9);
        sg.addColorStop(0, 'rgba(255,190,110,0.5)'); sg.addColorStop(0.15, 'rgba(255,120,80,0.22)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save(); ctx.beginPath(); ctx.arc(R.bodyX, R.bodyY, Ht * 0.104, 0, PI * 2); ctx.clip(); ctx.globalAlpha = sunGone;
        ctx.fillStyle = sky; ctx.fillRect(R.bodyX - Ht * 0.11, R.bodyY - Ht * 0.11, Ht * 0.22, Ht * 0.22); ctx.fillStyle = sg; ctx.fillRect(R.bodyX - Ht * 0.11, R.bodyY - Ht * 0.11, Ht * 0.22, Ht * 0.22);
        ctx.restore();
      }
      const wx = Wd * (1.02 - 0.62 * p + 0.3 * (1 - ss(-6500, -900, R.cam.x))), top = Ht * (0.18 + 0.5 * up);
      const body = new Path2D(); body.moveTo(Wd + 40, Ht); body.lineTo(wx - Wd * 0.2, Ht);
      for (let k = 0; k <= 12; k++) { const u = k / 12, x = wx - Wd * 0.2 + (Wd * 1.25 - wx) * u; body.lineTo(x, top + Ht * 0.5 * (1 - u) ** 2.2 - Ht * 0.03 * abs(sin(k * 2.1 + t * 0.12)) - Ht * 0.1 * u); }
      body.lineTo(Wd + 40, 0); body.closePath();
      ctx.fillStyle = 'rgba(6,4,3,0.86)'; ctx.fill(body);
      ctx.strokeStyle = 'rgba(255,170,80,0.16)'; ctx.lineWidth = 2 * R.dpr; ctx.stroke(body);
      // lightning inside it, now and then
      const n = floor(t / 3.7), u = t / 3.7 - n;
      if (hash(n + 3) < 0.5 && u < 0.09) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,220,170,${0.13 * (1 - u / 0.09)})`; ctx.fill(body); ctx.globalCompositeOperation = 'source-over'; }
      // dust on the low sky; and above it all, night
      const veil = 1 - ss(-1500, -2900, R.cam.y);
      if (veil > 0.02) { const g = ctx.createLinearGradient(0, Ht * 0.35, 0, Ht); g.addColorStop(0, 'rgba(190,120,40,0)'); g.addColorStop(1, `rgba(200,130,50,${0.3 * veil})`); ctx.fillStyle = g; ctx.fillRect(0, Ht * 0.35, Wd, Ht * 0.65); }
      const night = ss(-2350, -3100, R.cam.y);
      if (night > 0.01) {
        const g = ctx.createLinearGradient(0, 0, 0, Ht); g.addColorStop(0, `rgba(4,8,30,${0.96 * night})`); g.addColorStop(0.7, `rgba(14,18,52,${0.9 * night})`); g.addColorStop(1, `rgba(60,40,50,${0.5 * night})`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, Wd, Ht);
        for (const s of R.stars) {
          const x = ((s.x - R.cam.x * 0.03) % 4000 + 4000) % 4000 / 4000 * Wd, y = s.y / 900 * Ht;
          ctx.fillStyle = `rgba(230,240,255,${night * (0.35 + 0.4 * sin(t * 1.3 + s.p) ** 2)})`; ctx.fillRect(x, y, s.s * R.dpr * 1.2, s.s * R.dpr * 1.2);
        }
      }
    },

    drawBack(R, G, v) {
      const { ctx } = R, see = (x0, x1) => x1 > v.x0 && x0 < v.x1;
      drawFairBack(R, v, fair, wind);
      const B = mk(), dim = mk();
      // ---- the other mantis, on the rise behind the yard, by a flower that is a door
      if (see(740, 1440) && v.y0 < -120) {
        const o = other, t = o.t, rise = new Path2D();
        line(rise, [[740, -90], [870, -146], [990, -176], [1140, -174], [1270, -138], [1390, -90]], false);
        ctx.strokeStyle = 'rgba(255,190,110,0.2)'; ctx.lineWidth = 1.5; ctx.stroke(rise);
        const open = t < 0 ? 1 : 1 - ss(5.2, 7, t), fx0 = o.x + 62, fy0 = o.y;
        if (open > 0.01) {
          const fl = new Path2D(); line(fl, [[fx0, fy0], [fx0 + 2, fy0 - 70]], false);
          for (let k = 0; k < 5; k++) { const a = -PI / 2 + (k - 2) * 0.62 * open; line(fl, [[fx0 + 2, fy0 - 70], [fx0 + 2 + cos(a - 0.2) * 20, fy0 - 70 + sin(a - 0.2) * 20], [fx0 + 2 + cos(a) * 34, fy0 - 70 + sin(a) * 34], [fx0 + 2 + cos(a + 0.2) * 20, fy0 - 70 + sin(a + 0.2) * 20]], true); }
          glow(ctx, fl, '#ff7ae0', '#ffe0f8', 1, 0.75 * open);
          ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,120,220,${0.1 * open})`; ctx.beginPath(); ctx.arc(fx0 + 2, fy0 - 76, 46, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
        }
        // it stands; turns its head to you; steps into the flower; and is gone
        const gone = t < 0 ? 0 : ss(3.2, 5.2, t);
        if (gone < 0.99) drawOther(ctx, o.x - 14 + 64 * gone, o.y - 30 * gone, 0.8 * (1 - 0.6 * gone), t < 0 ? 1 : 1 - 2 * ss(0.4, 1, t) + 2 * ss(2.6, 3.2, t), gone);
      }
      // ---- the farm: the house, its porch, the pump and its vane; the cellar's inside
      if (see(-900, 700)) {
        const H = pts => pts.map(([x, y]) => [x + 150, y]);
        solid(B, 'white', H([[-380, 0], [-380, -210], [-170, -330], [40, -210], [40, 0]]));
        for (let y = -30; y > -210; y -= 30) line(B.white, H([[-380, y], [40, y]]), false);
        solid(B, 'white', H([[40, -150], [200, -128], [200, -120], [40, -138]])); line(B.white, H([[190, -122], [190, 0]]), false); line(B.white, H([[120, -130], [120, 0]]), false);
        solid(B, 'wood', H([[-70, 0], [-70, -130], [-10, -130], [-10, 0]])); solid(B, 'wood', H([[-300, -150], [-300, -70], [-220, -70], [-220, -150]])); line(B.wood, H([[-260, -150], [-260, -70]]), false);
        solid(B, 'wood', H([[-250, -284], [-250, -350], [-215, -350], [-215, -304]]));
        ctx.fillStyle = 'rgba(255,200,110,0.16)'; ctx.fillRect(-150, -150, 80, 80);
        // the pump: a lattice tower, a wheel that spins with the wind, a vane that swings round with it
        const px = 480, ph = -300;
        line(B.iron, [[px - 34, 0], [px - 8, ph], [px + 8, ph], [px + 34, 0]], false);
        for (let k = 0; k < 4; k++) { const u0 = k / 4, u1 = (k + 1) / 4, w0 = 34 - 26 * u0, w1 = 34 - 26 * u1; line(B.iron, [[px - w0, ph * u0], [px + w1, ph * u1]], false); line(B.iron, [[px + w0, ph * u0], [px - w1, ph * u1]], false); }
        const wa = 5 * BLOW * drift(clk);
        line(B.iron, gon(tf(px, ph - 8), 0, 0, 46, 12, wa), true); for (let k = 0; k < 6; k++) line(B.iron, [[px - cos(wa + k * PI / 6) * 46, ph - 8 - sin(wa + k * PI / 6) * 46], [px + cos(wa + k * PI / 6) * 46, ph - 8 + sin(wa + k * PI / 6) * 46]], false);
        solid(B, 'red', [[px + vane * 10, ph - 8], [px + vane * 88, ph - 34], [px + vane * 108, ph - 8], [px + vane * 88, ph + 18]]);
        // the cellar: its doors thrown back, and inside the shelves, the lamp, the jar
        ctx.fillStyle = '#0a0603'; ctx.fillRect(-642, 0, 354, 127);
        const lamp = ctx.createRadialGradient(-520, 44, 0, -520, 44, 250); lamp.addColorStop(0, 'rgba(255,190,90,0.4)'); lamp.addColorStop(1, 'rgba(255,190,90,0)');
        ctx.fillStyle = lamp; ctx.fillRect(-780, -210, 520, 360);
        for (const sy of [50, 96]) { line(B.wood, [[-630, sy], [-545, sy]], false); for (let k = 0; k < 3; k++) { const jx = -622 + k * 25; solid(B, k % 3 === 1 ? 'red' : 'iron', [[jx, sy], [jx, sy - 22], [jx + 4, sy - 27], [jx + 12, sy - 27], [jx + 16, sy - 22], [jx + 16, sy]]); } }
        line(B.wood, [[-520, 0], [-520, 30]], false); solid(B, 'white', [[-530, 30], [-510, 30], [-506, 54], [-534, 54]]);
        solid(B, 'iron', [[-476, 125], [-476, 92], [-470, 86], [-450, 86], [-444, 92], [-444, 125]]);
        const jar = new Path2D(); line(jar, [[-460, 112], [-460, 66]], false); for (let k = 0; k < 5; k++) { const a = -PI / 2 + (k - 2) * 0.6; line(jar, [[-460, 66], [-460 + cos(a) * 16, 66 + sin(a) * 16]], false); }
        glow(ctx, jar, '#ff7ae0', '#ffe0f8', 1.2, 0.9);
        solid(B, 'wood', [[-642, 0], [-720, -70], [-712, -78], [-634, -6]]); solid(B, 'wood', [[-290, 0], [-222, -76], [-230, -84], [-298, -6]]);
      }
      // ---- fences
      const fence = (x0, x1, y, lean = 0) => { if (!see(x0, x1)) return; for (let x = x0; x <= x1; x += 88) line(B.wood, [[x, y], [x + lean * 14 + 8 * (hash(x) - 0.5), y - 62]], false); line(B.wood, [[x0, y - 44], [x1, y - 46 + 8 * hash(x0)]], false); line(B.wood, [[x0, y - 22], [x1, y - 20]], false); };
      fence(1020, 1460, 0, 0.6); fence(2716, 3068, -250, 0.9); fence(4330, 4680, HILL, 0.5); fence(5130, 5340, HILL, 1.2); fence(A0 + 60, A0 + 500, AY, 1.4); fence(F0 + 60, F0 + 500, FY, 0); fence(10980, 11420, FY, 0);
      // ---- the windmill: its tower and cap (the stages and the sails are what you stand on)
      if (see(MX - 400, MX + 400)) {
        line(B.wood, [[MX - 120, HILL], [MX - 66, CAP + 40]], false); line(B.wood, [[MX + 120, HILL], [MX + 66, CAP + 40]], false);
        const ys = [HILL, ...FLOORS, -1033, -1167, CAP + 40];
        for (let k = 0; k < ys.length - 1; k++) { const w = y => 120 - 54 * (y - HILL) / (CAP + 40 - HILL); line(B.wood, [[MX - w(ys[k]), ys[k]], [MX + w(ys[k + 1]), ys[k + 1]]], false); line(B.wood, [[MX + w(ys[k]), ys[k]], [MX - w(ys[k + 1]), ys[k + 1]]], false); }
        solid(B, 'wood', [[MX - 84, CAP + 40], [MX - 84, CAP + 8], [MX + 84, CAP + 8], [MX + 84, CAP + 40]]);
        solid(B, 'iron', gon(tf(MX, HUB), 0, 0, 22, 8, sailA(0)));
      }
      // ---- the kite, red, on its string: you stand on its spar
      const KN = kite.chains[0].nodes, k0 = kite.nodes[KN[NS - 1]], k1 = kite.nodes[KN[NS + 2]];
      if (see(k0.x - 200, k1.x + 200)) {
        const cxk = (k0.x + k1.x) / 2, cyk = (k0.y + k1.y) / 2;
        solid(B, 'red', [[k0.x - 12, k0.y], [cxk - 6, cyk - 84], [k1.x + 12, k1.y], [cxk + 6, cyk + 66]]); line(B.red, [[cxk - 6, cyk - 84], [cxk + 6, cyk + 66]], false);
        const tail = new Path2D(); tail.moveTo(cxk + 6, cyk + 66);
        for (let k = 1; k <= 9; k++) { const tx = cxk + 6 - vane * k * 13 + 7 * sin(clk * 5 + k), ty = cyk + 66 + k * 17; tail.lineTo(tx, ty); if (k % 3 === 0) { tail.lineTo(tx - 9, ty - 6); tail.lineTo(tx + 9, ty + 6); tail.lineTo(tx, ty); } }
        glow(ctx, tail, '#ffe9c4', '#ffffff', 0.8, 0.6);
      }
      // ---- the low way: a barn's roof, a wagon, a tank, sticking up out of the dust
      if (see(5960, 6760)) {
        const [r, wg, tk] = LOW;
        solid(B, 'wood', [[r[0], r[2]], [r[1], r[2]], [r[1] + 120, DUST + 10], [r[0] - 120, DUST + 10]]);
        for (let k = 1; k < 6; k++) { const u = k / 6, y = r[2] + (DUST + 10 - r[2]) * u; line(B.wood, [[r[0] - 120 * u, y], [r[1] + 120 * u, y]], false); }
        solid(B, 'white', [[r[0] + 40, r[2]], [r[0] + 40, r[2] - 44], [r[0] + 66, r[2] - 44], [r[0] + 66, r[2]]]);   // its cupola's stump
        solid(B, 'wood', [[wg[0], wg[2]], [wg[1], wg[2]], [wg[1] - 10, wg[2] + 40], [wg[0] + 10, wg[2] + 40]]); line(B.wood, [[wg[0] + 4, wg[2] + 18], [wg[1] - 4, wg[2] + 18]], false);
        solid(B, 'iron', gon(tf(wg[1] - 30, wg[2] + 52), 0, 0, 30, 10, clk * 0.3)); line(B.wood, [[wg[1] - 10, wg[2] + 40], [wg[1] - 10, DUST + 10]], false); line(B.wood, [[wg[0] + 20, wg[2] + 40], [wg[0] + 30, DUST + 10]], false);
        solid(B, 'iron', [[tk[0], tk[2]], [tk[1], tk[2]], [tk[1], tk[2] + 70], [tk[0], tk[2] + 70]]); line(B.iron, [[tk[0], tk[2] + 30], [tk[1], tk[2] + 30]], false);
        line(B.iron, [[tk[0] + 10, tk[2] + 70], [tk[0] - 6, DUST + 10]], false); line(B.iron, [[tk[1] - 10, tk[2] + 70], [tk[1] + 6, DUST + 10]], false);
      }
      // ---- the twister: the far side of it, and the wreckage that has gone behind
      twister(R, v, false);
      for (const q of pieces) { if (q.front) continue; const p = q.at(); if (see(p.x - 200, p.x + 200) && p.y > v.y0 - 150 && p.y < v.y1 + 150) pieceArt(dim, q.kind, tf(p.x, p.y, p.a, 0.86), q.half, clk, 0); }
      // ---- the eye: a shaft of still light, and the petal in it
      if (see(CX - 300, CX + 300)) {
        const pet = secrets[2];
        ctx.globalCompositeOperation = 'lighter';
        const sh = ctx.createLinearGradient(CX - 150, 0, CX + 150, 0); sh.addColorStop(0, 'rgba(255,230,190,0)'); sh.addColorStop(0.5, 'rgba(255,230,190,0.09)'); sh.addColorStop(1, 'rgba(255,230,190,0)'); ctx.fillStyle = sh; ctx.fillRect(CX - 150, max(v.y0, -3000), 300, EY - max(v.y0, -3000));
        if (!pet.found) { const py = EY - 62 + 7 * sin(clk * 1.4), gr = ctx.createRadialGradient(CX, py, 0, CX, py, 90); gr.addColorStop(0, 'rgba(255,120,220,0.4)'); gr.addColorStop(1, 'rgba(255,120,220,0)'); ctx.fillStyle = gr; ctx.fillRect(CX - 90, py - 90, 180, 180); }
        ctx.globalCompositeOperation = 'source-over';
        if (!pet.found) { const py = EY - 62 + 7 * sin(clk * 1.4), pp = new Path2D(); line(pp, [[CX, py + 22], [CX - 15, py + 2], [CX - 8, py - 20], [CX + 4, py - 24], [CX + 15, py - 2]], true); line(pp, [[CX, py + 22], [CX + 2, py - 20]], false); ctx.fillStyle = '#3a0a30'; ctx.fill(pp); glow(ctx, pp, '#ff7ae0', '#ffe0f8', 1.2, 1); }
      }
      // ---- the farmhouse, lifted whole, turning slowly
      if (see(10200, 11000) && v.y0 < FY + 100) {
        const T = tf(10600, FY + 6, 0.022 * sin(clk * 0.5)), S = (key, pts) => solid(B, key, pts.map(([x, y]) => T(x, y))), L = (key, pts) => line(B[key], pts.map(([x, y]) => T(x, y)), false);
        S('white', [[-230, 0], [-230, -260], [0, -400], [230, -260], [230, 0]]);
        for (let y = -32; y > -260; y -= 32) L('white', [[-230, y], [230, y]]);
        S('white', [[-230, -190], [-390, -160], [-390, -150], [-230, -176]]); L('white', [[-378, -152], [-378, 0]]); L('white', [[-300, -164], [-300, 0]]); L('wood', [[-392, 0], [-232, 0]]); L('wood', [[-392, -8], [-232, -8]]);
        S('wood', [[-170, 0], [-170, -160], [-90, -160], [-90, 0]]); L('iron', [[-104, -80], [-100, -80]]);
        S('wood', [[112, -222], [112, -124], [208, -124], [208, -222]]); L('wood', [[160, -222], [160, -124]]); L('wood', [[112, -173], [208, -173]]);
        S('wood', [[-30, -222], [-30, -124], [50, -124], [50, -222]]); L('wood', [[10, -222], [10, -124]]);
        S('wood', [[90, -344], [90, -440], [130, -440], [130, -320]]); S('wood', [[-40, -330], [-40, -290], [40, -290], [40, -330]]);
        const w0 = T(112, -222); ctx.fillStyle = 'rgba(255,205,120,0.22)'; ctx.fillRect(w0[0], w0[1], 96, 98);
        // what it brought up with it: roots, a pipe, the cellar steps
        L('wood', [[-200, 0], [-214, 54], [-196, 96]]); L('wood', [[150, 0], [166, 62]]); L('iron', [[20, 0], [20, 80], [44, 80]]);
      }
      inkGone(ctx, dim, 0.6); ink(ctx, B, 0.75);
    },

    drawMid(R, G, v) {
      const { ctx } = R, see = (x0, x1) => x1 > v.x0 && x0 < v.x1, B = mk(), fade = mk();
      drawFairMid(R, v, fair, wind);
      // ---- the washing: it flies the way the wind goes. One peg where a sheet was
      if (see(520, 980)) {
        const at = u => [560 + 380 * u, -208 + 44 * u * (1 - u) * 4 * 0.5];
        const ln = new Path2D(); for (let k = 0; k <= 10; k++) { const [x, y] = at(k / 10); k ? ln.lineTo(x, y) : ln.moveTo(x, y); }
        glow(ctx, ln, '#ffe9c4', '#ffffff', 0.7, 0.7);
        for (const [u, w, h, key] of [[0.1, 44, 70, 'white'], [0.27, 30, 96, 'red'], [0.74, 52, 60, 'white'], [0.9, 28, 84, 'iron']]) {
          const [x, y] = at(u), f = vane * (0.5 + 0.2 * sin(clk * 6 + u * 9)) + 0.05 * sin(clk * 3 + u * 5), dx = h * f, dy = h * (1 - 0.35 * abs(f));
          solid(B, key, [[x - w / 2, y], [x + w / 2, y + 2], [x + w / 2 + dx, y + dy], [x + dx * 0.9, y + dy + 8], [x - w / 2 + dx * 1.1, y + dy - 4]]);
        }
        const [px, py] = at(0.5); line(B.wood, [[px - 16, py], [px - 16, py + 9]], false); line(B.wood, [[px + 16, py], [px + 16, py + 9]], false);
      }
      // ---- tumbleweeds: a ball of dry stems, rolling
      for (const w of weeds) {
        const N = w.pl.chains[0].nodes, c = w.pl.nodes[N[1]]; if (!see(c.x - 60, c.x + 60)) continue;
        const cy = c.y + w.r, rot = c.x / w.r, T = tf(c.x, cy, rot);
        line(B.wood, gon(T, 0, 0, w.r, 9), true);
        for (let k = 0; k < 7; k++) { const a = k * 0.9, b = a + 2.1 + 0.3 * (k % 3); line(B.wood, [T(cos(a) * w.r, sin(a) * w.r), T(cos(a + 1) * w.r * 0.3, sin(a + 1) * w.r * 0.3), T(cos(b) * w.r, sin(b) * w.r)], false); }
      }
      // ---- the scarecrow, on its pole in the field: older than the field
      if (see(2780, 3020)) {
        const m = R.mant, look = m ? max(-1, min(1, (m.pos.x - 2900) / 260)) : 0;
        pieceArt(B, 'crow', tf(2900, -410), 65, clk * (0.3 + 0.7 * abs(vane)), look); line(B.wood, [[2900, -290], [2900, -250]], false);
        if (secrets[1].found) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(150,255,170,0.5)'; ctx.fillRect(2889 + look * 5, -451, 5, 3); ctx.fillRect(2906 + look * 5, -451, 5, 3); ctx.globalCompositeOperation = 'source-over'; }
      }
      // ---- the ladder up the tower: the rail you walk, a second over it, and rungs between
      if (see(LAD - 20, MX - 60)) {
        const dx = MX - 80 - LAD, dy = CAP - HILL, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
        line(B.wood, [[LAD - nx * 16, HILL - ny * 16], [MX - 80 - nx * 16, CAP - ny * 16]], false);
        for (let d = 16; d < L - 10; d += 30) { const x = LAD + ux * d, y = HILL + uy * d; line(B.wood, [[x - nx * 2, y - ny * 2], [x - nx * 16, y - ny * 16]], false); }
      }
      // ---- the mill's sails: the stock you stand on, and the frame behind it
      if (see(MX - 400, MX + 400)) for (const pl of sails) {
        const a = sailA(pl.sail), T = tf(MX, HUB, a);
        line(B.wood, [T(0, 0), T(350, 0)], false); line(B.wood, [T(120, 62), T(350, 62)], false);
        for (let r = 120; r <= 350; r += 46) line(B.wood, [T(r, 0), T(r, 62)], false);
        line(B.white, [T(120, 31), T(350, 31)], false);
      }
      // ---- the line the sheet runs along, from the kite's tail post over to the island's fence: the way it goes
      if (see(6000, 6780)) { const ln = new Path2D(); line(ln, [[6044, -1716], [6390, -1650], [6738, -1594]], false); glow(ctx, ln, '#ffe9c4', '#ffffff', 0.9, 0.55); line(B.wood, [[6738, -1594], [6738, AY]], false); }
      // ---- the sheet off the line
      { const N = sheet.chains[0].nodes, a = sheet.nodes[N[0]], b = sheet.nodes[N[N.length - 1]];
        if (see(a.x - 40, b.x + 40)) { const pts = [[a.x, a.y], [b.x, b.y]]; for (let k = 0; k <= 6; k++) { const u = 1 - k / 6; pts.push([a.x + (b.x - a.x) * u - vane * 26 + 5 * sin(clk * 6 + k), a.y + (b.y - a.y) * u + 64 + 9 * sin(clk * 5 + k * 1.3)]); } solid(B, 'white', pts); line(B.white, [[a.x + 30, a.y + 4], [a.x + 24 - vane * 12, a.y + 56]], false); line(B.white, [[b.x - 34, b.y + 4], [b.x - 40 - vane * 12, b.y + 58]], false); } }
      // ---- the wreckage in front: bright; dimming as it turns away
      const m = R.mant;
      for (const q of pieces) {
        if (!q.front) continue; const p = q.at(); if (!see(p.x - 200, p.x + 200) || p.y < v.y0 - 150 || p.y > v.y1 + 150) continue;
        pieceArt(cos(q.phi) < 0.3 && sin(q.phi) > 0 ? fade : B, q.kind, tf(p.x, p.y, p.a), q.half, clk, m ? max(-1, min(1, (m.pos.x - p.x) / 200)) : 0);
      }
      // ---- the window box, under the window, and the flower in it
      if (see(GX - 200, GX + 200)) solid(B, 'wood', [[GX - 56, FY - 124], [GX + 56, FY - 124], [GX + 48, FY - 98], [GX - 48, FY - 98]]);
      const lw = max(1.1, 1.8 / R.z);
      ink(ctx, fade, 0.45 + 0.25 * sin(clk * 16), '#130c05', lw); ink(ctx, B, 1, '#0c0703', lw);
    },

    drawFront(R, G, v) {
      const { ctx } = R, t = clk;
      twister(R, v, true);
      // ---- the wall of dust, and the top of it: it boils
      if (v.x1 > WALL - 200 && v.y1 > DUST - 200) {
        const lump = new Path2D(), lit = new Path2D();
        for (let y = max(DUST, floor(v.y0 / 110) * 110); y < min(v.y1, HILL + 200); y += 110) { const r = 70 + 40 * hash(y), x = WALL + 14 + 16 * sin(t * 0.7 + y * 0.02); lump.moveTo(x + r, y); lump.arc(x, y, r, 0, PI * 2); lit.moveTo(x + r * cos(2), y + r * sin(2)); lit.arc(x, y, r, 2, 4.3); }
        const s0 = max(WALL, floor(v.x0 / 130) * 130);
        for (let x = s0; x < v.x1 + 130; x += 130) { if (abs(x - CX) < 520) continue; const r = 60 + 50 * hash(x * 0.37), xx = x + ((t * 26) % 130), y = DUST + 30 + 12 * sin(t * 0.9 + x * 0.013); lump.moveTo(xx + r, y); lump.arc(xx, y, r, 0, PI * 2); lit.moveTo(xx + r * cos(3.6), y + r * sin(3.6)); lit.arc(xx, y, r, 3.6, 5.8); }
        ctx.fillStyle = 'rgba(40,23,9,0.97)'; ctx.fill(lump);
        ctx.strokeStyle = 'rgba(255,170,80,0.3)'; ctx.lineWidth = 2; ctx.stroke(lit);
      }
      // ---- the plume over the twister: the air going up, then out
      ctx.globalCompositeOperation = 'lighter';
      if (v.y0 < RIM + 100 && v.x1 > CX - 700 && v.x0 < F0 + 100) {
        ctx.strokeStyle = 'rgba(255,220,170,0.2)'; ctx.lineWidth = 1.6; ctx.beginPath();
        for (let k = 0; k < 44; k++) {
          const u = (t * (0.35 + 0.2 * hash(k)) + hash(k + 9)) % 1, x0 = CX - 640 + 1280 * hash(k + 40);
          const rise = min(1, u / 0.45), over = max(0, (u - 0.45) / 0.55), x = x0 + over * (F0 - CX + 300), y = RIM - 20 + (PLUME + 70 - RIM) * rise - 18 * sin(over * PI);
          ctx.moveTo(x, y); ctx.lineTo(x - (over > 0 ? 40 : 0), y + (over > 0 ? 3 : 34));
        }
        ctx.stroke();
      }
      // ---- the gust that has you
      if (gust && R.mant) {
        const m = R.mant; ctx.strokeStyle = 'rgba(255,225,160,0.55)'; ctx.lineWidth = 2; ctx.beginPath();
        for (let k = 0; k < 14; k++) { const x = m.pos.x - 90 + 180 * hash(k + 3), y = m.pos.y + 120 - ((t * 700 + k * 61) % 260); ctx.moveTo(x, y); ctx.lineTo(x + 6 * sin(k), y + 46); }
        ctx.stroke();
      }
      // ---- dust, going where the wind goes: the nearest thing to the eye
      const w = this.airAt(R.cam.x), a = min(0.5, abs(w) / 900);
      if (a > 0.03) {
        const span = v.x1 - v.x0, hgt = v.y1 - v.y0; ctx.fillStyle = `rgba(255,205,130,${a * 0.6})`;
        for (let k = 0; k < 46; k++) {
          const sp = 0.9 + 0.8 * hash(k), run = (((clkDust * sp + hash(k + 20) * span) % span) + span) % span;
          ctx.fillRect(v.x0 + run, v.y0 + hash(k + 60) * hgt + 10 * sin(t * 3 + k), 3 + abs(w) * 0.03 * sp, 1.6);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      // ---- the wind, at the foot of the screen while it matters: which way, how hard, and how long it has left
      const m = R.mant;
      if (m && m.pos.x < 7700 && m.pos.y > -3000) {
        const Wd = R.canvas.width, Ht = R.canvas.height, d = R.dpr || 1, g = gale(clk), u = wrap(clk), left = u < 6 ? 6 - u : u < 8 ? 8 - u : u < 14 ? 14 - u : 16 - u;
        const cx = Wd / 2, cy = Ht - 26 * d, sz = 9 * d, dir = g > 0.05 ? 1 : g < -0.05 ? -1 : 0;
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.fillStyle = 'rgba(10,6,3,0.55)'; ctx.beginPath(); ctx.roundRect(cx - 74 * d, cy - 15 * d, 148 * d, 30 * d, 15 * d); ctx.fill();
        const ch = new Path2D();
        if (dir) for (let k = 0; k < 3; k++) { const x = cx + dir * (k - 1) * 22 * d + dir * ((clk * 30 * d) % (22 * d)) * abs(g); ch.moveTo(x - dir * sz * 0.6, cy - sz); ch.lineTo(x + dir * sz * 0.6, cy); ch.lineTo(x - dir * sz * 0.6, cy + sz); }
        else { ch.moveTo(cx - 30 * d, cy); ch.lineTo(cx + 30 * d, cy); }
        ctx.strokeStyle = dir ? `rgba(255,214,140,${0.45 + 0.5 * abs(g)})` : 'rgba(255,214,140,0.45)'; ctx.lineWidth = 3 * d; ctx.stroke(ch);
        // the time left in this blow (or this calm), running down
        ctx.strokeStyle = 'rgba(255,214,140,0.5)'; ctx.lineWidth = 2 * d; ctx.beginPath(); const w = 120 * d * left / (u < 6 || (u >= 8 && u < 14) ? 6 : 2); ctx.moveTo(cx - w / 2, cy + 12 * d); ctx.lineTo(cx + w / 2, cy + 12 * d); ctx.stroke();
        ctx.fillStyle = 'rgba(255,230,190,0.75)'; ctx.font = `700 ${10 * d}px ui-monospace, Menlo, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('WIND', cx + (dir ? -dir * 54 : 0) * d, dir ? cy : cy - 1 * d - 0 * d); ctx.restore();
      }
    },
  };
  // how far the dust in the air has been carried (so it turns round with the wind, and does not jump)
  let clkDust = 0;
  const upd0 = world.update;
  world.update = function (dt, t, m, fx, inp) { upd0.call(this, dt, t, m, fx, inp); clkDust += dt * this.airAt(m.pos.x) * 1.3; };

  /* The twister, seen side on: a column of dust, wider as it goes up, turning. Its far
     half is drawn behind everything (front: false) and its near half over everything, so
     what circles it passes behind and in front. */
  const colR = y => y < PLUME ? 850 + (PLUME - y) * 4.2 : 430 + 250 * ss(DUST, RIM - 100, y) + 170 * ss(RIM - 60, PLUME, y) + 26 * sin(y * 0.011 + clk * 1.8);
  function twister(R, v, front) {
    if (v.x1 < CX - 1500 || v.x0 > CX + 1500 || v.y1 < PLUME - 200) return;
    const { ctx } = R, y0 = max(PLUME - 120, floor(v.y0 / 60) * 60), y1 = min(DUST + 60, v.y1 + 60);
    if (!front) {
      // the body of it, and over its top the cloud it spreads into
      // (its top is not a line: it billows, and thins into the night over it)
      const body = new Path2D(), side = new Path2D(); let first = true;
      for (let y = y1; y >= y0; y -= 60) { const x = CX - colR(y); first ? (body.moveTo(x, y), side.moveTo(x, y)) : (body.lineTo(x, y), y > PLUME + 40 && side.lineTo(x, y)); first = false; }
      const rt = colR(y0), nb = 9;
      for (let k = 0; k < nb; k++) { const xa = CX - rt + 2 * rt * k / nb, xb = CX - rt + 2 * rt * (k + 1) / nb; body.quadraticCurveTo((xa + xb) / 2, y0 - 90 - 60 * hash(k + 7) - 14 * sin(clk * 0.6 + k), xb, y0 + 10 * sin(k * 1.7)); }
      let sm = false;
      for (let y = y0; y <= y1; y += 60) { body.lineTo(CX + colR(y), y); if (y > PLUME + 40) { sm ? side.lineTo(CX + colR(y), y) : side.moveTo(CX + colR(y), y); sm = true; } }
      body.closePath();
      const fade = ctx.createLinearGradient(0, y0 - 150, 0, PLUME + 260);
      // (a column of lifted dust, lighter than the night and the dark wreckage on it: it reads as a thing)
      fade.addColorStop(0, 'rgba(66,42,22,0)'); fade.addColorStop(1, 'rgba(66,42,22,0.86)');
      ctx.fillStyle = y0 < PLUME + 200 ? fade : 'rgba(66,42,22,0.86)'; ctx.fill(body);
      ctx.strokeStyle = 'rgba(255,190,110,0.5)'; ctx.lineWidth = 3; ctx.stroke(side);
    }
    // it turns: hoops of dust round it (the near half of each over everything, the far
    // half behind), and streaks going round, left to right across the front
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = front ? 'rgba(255,190,110,0.13)' : 'rgba(255,170,90,0.09)'; ctx.lineWidth = 3; ctx.beginPath();
    for (let y = floor(y0 / 150) * 150; y <= y1; y += 150) {
      const yy = y - ((clk * 46) % 150), r = colR(yy), sag = (front ? 1 : -1) * r * 0.09;
      if (yy < PLUME || yy > DUST) continue;
      ctx.moveTo(CX - r, yy); ctx.quadraticCurveTo(CX, yy + sag * 2, CX + r, yy);
    }
    ctx.stroke();
    ctx.strokeStyle = front ? 'rgba(235,195,150,0.22)' : 'rgba(210,160,110,0.12)'; ctx.lineWidth = front ? 1.8 : 1.4; ctx.beginPath();
    for (let y = y0; y <= y1; y += 60) {
      if (y < PLUME) continue;
      const r = colR(y), row = floor(y / 60);
      for (let k = 0; k < 6; k++) {
        const f = clk * (1.5 + 0.5 * hash(row * 7 + k)) + hash(row * 3 + k * 11) * 6.283, c = cos(f);
        if ((c > 0) !== front) continue;
        const x = CX + r * sin(f), yy = y + 60 * hash(row + k * 5), len = (26 + 80 * abs(c)) * (front ? 1 : -1);
        ctx.moveTo(x - len, yy + 5); ctx.lineTo(x + len, yy);
        if (k < 2) ctx.rect(x + len * 1.4, yy - 14 + 30 * hash(k + row), 4, 3);   // and bits of everything
      }
    }
    ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
  }
  return world;
}

export default {
  id: 'storm', name: 'THE STORM',
  par: 75,                      // (the farm on, 49: tools/worlds/storm.mjs storm; the fair and the road, about 26)
  calm: 'storm',
  ambience: 'marsh',
  theme: {
    sky: [[0, '#070403'], [0.3, '#1a0e07'], [0.62, '#4a2a10'], [0.85, '#8e5a22'], [1, '#c2924e']],
    body: 'sun', stars: false, clouds: true, particles: 'dust', layerVPar: 0.8,
    layerCol: ['#2e1d0e', '#22150a', '#170e06'], layerEdge: ['rgba(255,210,140,0.07)', 'rgba(255,200,130,0.1)', 'rgba(255,190,120,0.15)'], haze: '120,70,24',
    stemFill: '#120c06', stemEdge: '#e0b060', stemCore: '#fff0d0',
    leafFill: '#1a1206', leafEdge: '#c8b050', leafCore: '#fff4d0', vein: 'rgba(200,176,80,0.35)',
    bladeEdge: '#f0cc5a', bladeCore: '#fffbe0', vineEdge: '#fff2d8',
    padFill: '#2a1c0a', padEdge: '#e8c070', padCore: '#fff0d0',
    capFill: '#24120a', capEdge: '#ffb050', capCore: '#ffecc0',
    ground: 'rock', groundFill: '#0f0904', groundEdge: '#ffc760', groundCore: '#fff8e4', tuft: 'rgba(230,190,90,0.4)',
    water: 'rgba(40,23,9,0.97)', waterEdge: '#d08a3a', waterCore: '#ffe0a8', glint: '255,190,110',
    facet: 'rgba(224,176,96,0.2)', cattail: '#5a3a16', cattailEdge: '#ffc870',
    banner: '#ffcf7a', island: '#140c05', islandEdge: 'rgba(255,200,110,0.85)',
  },
  air: { mist: '230,170,90', mistA: 0.07, rays: '255,200,120', raysA: 0.03, lantern: '255,236,190' },
  bloom: ['#ffd27a', '#e8a04a', '#fff0c0'],
  // far off: low dunes; a grain elevator; telegraph poles, a windpump, a barn; dead trees and drifted fences
  layerItem(L, rnd, x) {
    const r = rnd();
    if (L === 0) return r < 0.86 ? { kind: 'hills', x, w: 600 + rnd() * 700, h: 50 + rnd() * 90, ph: rnd() * 6 } : { kind: 'elevator', x, h: 190 + rnd() * 90, w: 46 + rnd() * 20, ph: rnd() * 6 };
    if (L === 1) return r < 0.5 ? { kind: 'pole', x, h: 150 + rnd() * 30, lean: (rnd() - 0.5) * 0.16, ph: rnd() * 6 } : r < 0.7 ? { kind: 'pump', x, h: 150 + rnd() * 70, ph: rnd() * 6 } : r < 0.82 ? { kind: 'barn', x, w: 110 + rnd() * 60, h: 70 + rnd() * 30, ph: rnd() * 6 } : { kind: 'hills', x, w: 400 + rnd() * 400, h: 30 + rnd() * 50, ph: rnd() * 6 };
    return r < 0.3 ? { kind: 'deadtree', x, h: 120 + rnd() * 120, lean: (rnd() - 0.5) * 0.3, ph: rnd() * 6 } : r < 0.75 ? { kind: 'drift', x, w: 160 + rnd() * 200, h: 22 + rnd() * 30, ph: rnd() * 6 } : { kind: 'pole', x, h: 200 + rnd() * 40, lean: (rnd() - 0.5) * 0.2, ph: rnd() * 6 };
  },
  layerPath(fill, edge, glowP, it, x, t) {
    const R = (x0, y0, x1, y1) => { fill.moveTo(x0, y0); fill.lineTo(x1, y0); fill.lineTo(x1, y1); fill.lineTo(x0, y1); fill.closePath(); };
    switch (it.kind) {
      case 'elevator':
        R(x - it.w / 2, 0, x + it.w / 2, -it.h); R(x - it.w * 0.28, -it.h, x + it.w * 0.28, -it.h - 34); R(x + it.w / 2, 0, x + it.w * 1.6, -it.h * 0.45);
        edge.moveTo(x - it.w / 2, -it.h); edge.lineTo(x + it.w / 2, -it.h); edge.moveTo(x - it.w * 0.28, -it.h - 34); edge.lineTo(x + it.w * 0.28, -it.h - 34); return true;
      case 'pole': {
        const tx = x + it.lean * it.h;
        fill.moveTo(x - 3, 0); fill.lineTo(tx - 2, -it.h); fill.lineTo(tx + 2, -it.h); fill.lineTo(x + 3, 0); fill.closePath();
        edge.moveTo(tx - 26, -it.h + 16); edge.lineTo(tx + 26, -it.h + 12); edge.moveTo(tx - 20, -it.h + 34); edge.lineTo(tx + 20, -it.h + 31);
        edge.moveTo(tx + 26, -it.h + 12); edge.quadraticCurveTo(tx + 150, -it.h + 60, tx + 280, -it.h + 20); return true;
      }
      case 'pump': {
        fill.moveTo(x - 22, 0); fill.lineTo(x - 3, -it.h); fill.lineTo(x + 3, -it.h); fill.lineTo(x + 22, 0); fill.lineTo(x + 16, 0); fill.lineTo(x, -it.h + 20); fill.lineTo(x - 16, 0); fill.closePath();
        const a = t * 1.4 + it.ph;
        for (let k = 0; k < 6; k++) { const c = Math.cos(a + k * 1.047), s = Math.sin(a + k * 1.047); edge.moveTo(x, -it.h); edge.lineTo(x + c * 30, -it.h + s * 30); }
        edge.moveTo(x + 30, -it.h); edge.arc(x, -it.h, 30, 0, 6.283);
        fill.moveTo(x, -it.h); fill.lineTo(x - 48, -it.h - 12); fill.lineTo(x - 48, -it.h + 12); fill.closePath(); return true;
      }
      case 'barn':
        fill.moveTo(x - it.w / 2, 0); fill.lineTo(x - it.w / 2, -it.h * 0.6); fill.lineTo(x - it.w * 0.3, -it.h * 0.92); fill.lineTo(x, -it.h * 1.1); fill.lineTo(x + it.w * 0.3, -it.h * 0.92); fill.lineTo(x + it.w / 2, -it.h * 0.6); fill.lineTo(x + it.w / 2, 0); fill.closePath();
        edge.moveTo(x - it.w / 2, -it.h * 0.6); edge.lineTo(x - it.w * 0.3, -it.h * 0.92); edge.lineTo(x, -it.h * 1.1); edge.lineTo(x + it.w * 0.3, -it.h * 0.92); edge.lineTo(x + it.w / 2, -it.h * 0.6); return true;
      case 'deadtree': {
        const tx = x + it.lean * it.h;
        fill.moveTo(x - 6, 0); fill.lineTo(tx - 1, -it.h); fill.lineTo(tx + 1, -it.h); fill.lineTo(x + 6, 0); fill.closePath();
        for (let k = 0; k < 4; k++) { const u = 0.4 + k * 0.15, bx = x + it.lean * it.h * u, by = -it.h * u, s = k % 2 ? 1 : -1, l = it.h * (0.34 - k * 0.05); edge.moveTo(bx, by); edge.lineTo(bx + s * l * 0.7, by - l * 0.5); edge.lineTo(bx + s * l, by - l * 0.4); edge.moveTo(bx + s * l * 0.7, by - l * 0.5); edge.lineTo(bx + s * l * 0.8, by - l * 0.9); }
        return true;
      }
      case 'drift':
        // dust, drifted up over a fence: only the tops of the posts show
        fill.moveTo(x - it.w / 2, 0); fill.quadraticCurveTo(x - it.w * 0.1, -it.h * 1.6, x + it.w / 2, 0); fill.closePath();
        for (let k = 0; k < 4; k++) { const px = x - it.w * 0.3 + k * it.w * 0.2; edge.moveTo(px, -it.h * 0.5); edge.lineTo(px + 3, -it.h * 0.5 - 22); }
        edge.moveTo(x - it.w * 0.3, -it.h * 0.5 - 14); edge.lineTo(x + it.w * 0.3, -it.h * 0.5 - 16); return true;
    }
    return false;
  },
  /* E minor, all three: the storm (a harmonica over a plucked figure, the wind in the
     shaker), the twister (twice the pace, arpeggios going round, in on a crash), and the
     eye (still: a choir, one bell). */
  moods: {
    // the fair: a waltz on the carousel's organ, in the storm's own key, major
    fair: { bpm: 126, steps: 12, root: 64, mode: 'major', prog: [0, 0, 4, 4, 1, 4, 0, 4],
      lead: { inst: 'flute', oct: 1, rhythm: 'x..x.xx..x..', vol: 0.4 },
      bass: { inst: 'tri', pat: 'R.....5.....', vol: 0.55 },
      comp: { inst: 'pluck', kind: 'chord', pat: '..x.x...x.x.', vol: 0.24 },
      drums: { shaker: '..x.x...x.x.' }, echo: 0.22 },
    storm: { bpm: 92, steps: 16, root: 64, mode: 'minor', prog: [0, 0, 3, 0, 5, 3, 4, 0],
      lead: { inst: 'pulse12', oct: 1, rhythm: 'x..x..x.....x.x.', vol: 0.3 },
      bass: { inst: 'tri', pat: 'R.....5.R...5...', vol: 0.55 },
      comp: { inst: 'pluck', kind: 'arp', pat: 'x.xx..x.x.xx..x.', vol: 0.18 },
      pad: { inst: 'pad', vol: 0.1, dark: true },
      drums: { shaker: 'x.xxx.xxx.xxx.xx', tom: '........x.......', hat: '....x.......x...' }, echo: 0.3 },
    twister: { bpm: 168, steps: 16, root: 64, mode: 'harmonic', prog: [0, 5, 3, 4, 0, 5, 6, 4], enter: 'crash',
      lead: { inst: 'pulse', oct: 1, rhythm: 'x.x.xx.xx.x.xx.x', vol: 0.32 },
      bass: { inst: 'bass', pat: 'R.R.O.R.R.R.O.R.', vol: 0.5 },
      comp: { inst: 'pluck', kind: 'arp', pat: 'xxxxxxxxxxxxxxxx', vol: 0.2 },
      drums: { kick: 'x...x...x...x...', snare: '....X.......X...', hat: 'xxxxxxxxxxxxxxxx', tom: '..........x..x.x' }, echo: 0.15 },
    eye: { bpm: 54, steps: 16, root: 64, mode: 'minor', prog: [0, 5, 3, 0, 0, 5, 6, 0],
      lead: { inst: 'bell', oct: 1, rhythm: 'x.......x.......', vol: 0.26 },
      bass: { inst: 'tri', pat: 'R...............', vol: 0.45 },
      pad: { inst: 'choir', vol: 0.26 },
      drums: { timp: 'x...............' }, echo: 0.55 },
  },
  sections: [['the fair', -8800, -6600, [-8790, -110]], ['the great wheel', -6600, -5440, [-6590, -40]], ['main street', -5440, -4300, [-5430, -250]], ['the depot', -4300, -2850, [-4290, -250]], ['the section road', -2850, 80, [-2840, -190]], ['the yard', 80, 1500], ['the fields', 1500, 4300, [1510, -40]], ['still air', 9800, 10600, [9810, FY - 40]]],
  build,
};
