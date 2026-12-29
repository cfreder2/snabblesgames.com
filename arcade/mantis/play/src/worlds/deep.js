/*
 * THE DEEP. World 17: no age: the sea floor at night. Black-blue water, light that living
 * things make in cyan and violet, a moon far above. Built by height: down 2,600 from the
 * tide pool to the wreck, and up 3,400 on a whale's back to a sea stack.
 * World x -8,400 to 11,900.
 * (Heights here: the lowest floor is y 0, the sea's surface is y -2600, the stack -3400.)
 *
 *   0  the coast        x -8,400 to -380 (deep-coast.js): the lighthouse on its headland; the
 *                       wreck on the sand, whole while the light is on her; the sea cave and
 *                       its blowhole; the whale's bones over the tide road. All of it by
 *                       moonlight, and wet only as far as it is safe
 *   1  the tide pool    a basin in the shore rock: the rule, met where it is safe. Then
 *                       the shelf ends, and the sea goes down
 *   2  the kelp forest  1,400 down. LOW the terraces of the sea floor; MIDDLE the current
 *                       that runs down through the kelp (spread your wings in it) and the
 *                       fronds hanging in it; HIGH the shoal, turning, over it all
 *   3  the trench       1,200 more, in the dark: lit only by what you strike. LOW its
 *                       ledges; MIDDLE straight down the middle of it, past a flower that
 *                       is not one; HIGH the jellies, over the slab that roofs its cave
 *   4  the wreck        not a ship. LOW along its keel, through doors that its light opens
 *                       and shuts on a beat; MIDDLE its ribs, over the bulkheads; HIGH the
 *                       jellies over its dome. At its far end, its rim: and below that, nothing
 *   5  the whale        a shape passes over, then comes up under the rim. Step on. It
 *                       turns upward, faster, through the shoals, and breaches: you are
 *                       thrown clear, and its spout sets you down on the rock
 *   6  the stack        the flower, and the whale's eye, looking; then gone
 *
 * THE RULE: A BREATH OF AIR. Under water you are in a bubble. Falls are slow, a jump is
 * long, spread wings hold you where you are, and down takes effort: hold down. The bubble
 * shrinks (the ring round you: thirty seconds); a vent's stream of bubbles fills it.
 * Empty, the current takes you back to the last vent. Struck plankton flash and light
 * what is near.
 *
 * What it says: the wreck is a saucer, older than the coral on it, still humming; in its
 * cabin are five seats far too narrow for people. The secrets: the cabin; and the petal,
 * in the cave behind the anglerfish, reached while its lure is dark.
 */
import { makeStem, makeVine, makeGround, makeDriven } from '../plants.js';
import { makeBug } from '../bugs.js';
import { glow, poly } from '../draw.js';   // (used only inside functions: a cycle)
import { drawOther } from '../figure.js';
import { buildCoast, COAST, COAST0, COAST_SECTIONS, coastY, drawCoastSky, drawCoastBack, drawCoastMid, drawCoastFront } from './deep-coast.js';

const { sin, cos, min, max, abs, atan2, hypot, PI, floor, sign, exp, pow, sqrt } = Math;
const clamp = (v, a, b) => max(a, min(b, v));
const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const ss = (a, b, x) => smooth((x - a) / (b - a));
const hash = n => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };
const lerp = (a, b, u) => a + (b - a) * u;

// ------------------------------------------------------------------ the lie of the sea
const SEA = -2600, SHORE = -2640;
/* The rule's numbers. In water: a tenth-and-a-bit of the weight; an idle body sinks at
   SINK, wings spread hold it (HOVER), down dives at DIVE; a rising body is slowed (DRAG:
   a jump is some 280 high); sideways speed over SWIM is shed. */
export const DEEP = { breath: 18, trench: 1.8, gravity: 0.28, liftIdle: 370, liftWings: 180, dive: 430, diveAcc: 900, drag: 1.3, swim: 420 };
// the sea floor, shore to wreck, one line: the pool, the drop, the forest's terraces, the trench's
const FLOOR = [
  [-420, -3400], [-420, SHORE - 60], [-380, SHORE], [380, SHORE], [440, -2440], [520, -2420], [780, -2420], [1000, SHORE], [1180, SHORE],
  [1262, -2520], [1500, -2500], [1585, -2380], [1840, -2360], [1930, -2200], [2150, -2180], [2215, -2236], [2290, -2180],
  [2385, -2010], [2700, -1990], [2800, -1820], [3050, -1800], [3140, -1640], [3330, -1620], [3420, -1470], [3560, -1440],
  [3650, -1290], [3760, -1200], [3990, -1190],
  [4075, -1010], [4290, -990], [4372, -830], [4560, -810], [4642, -640], [4800, -620], [4885, -460], [5040, -440],
  [5130, -270], [5330, -250], [5420, -90], [5600, -50], [5800, -10], [6000, 0], [8400, 0], [8470, 50], [8540, 420], [8560, 1000],
];
const floorY = x => {
  if (x <= FLOOR[2][0]) return coastY(x); if (x >= 8560) return 1000;
  for (let i = 2; i < FLOOR.length - 1; i++) { const a = FLOOR[i], b = FLOOR[i + 1]; if (x >= a[0] && x <= b[0]) return b[0] === a[0] ? a[1] : lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])); }
  return 0;
};
/* THE SHELF. Past the kelp the shore's rock goes out over the sea as a roof: its underside
   comes down to the trench, lies over it, and steps down again over the wreck, to its mouth
   at the rim. Under it there is no moon; over it there is no way. (It is what sends the
   way down into the dark: before it, a body that held right floated over everything.) */
const ROOF = [[3300, -2780], [3420, -2540], [3560, -2280], [3720, -2010], [3880, -1810], [4100, -1650], [4500, -1590], [5000, -1580], [5500, -1555], [5960, -1530], [6030, -1500],
  [6110, -1090], [6230, -830], [6500, -770], [7000, -800], [7600, -810], [8100, -800], [8420, -805], [8452, -850]];
const RX0 = ROOF[0][0], RX1 = ROOF[ROOF.length - 1][0], HEAD = 30;
const roofY = x => {
  if (x < RX0 || x > RX1) return null;
  for (let i = 0; i < ROOF.length - 1; i++) { const a = ROOF[i], b = ROOF[i + 1]; if (x <= b[0]) return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])); }
  return null;
};
// over the sea, its top: an island nobody stands on
const ISLE = [[8452, -2800], [8300, -2905], [7900, -2860], [7500, -2930], [6900, -2880], [6300, -2960], [5700, -2890], [5100, -2950], [4500, -2870], [3900, -2930], [3560, -2850], [3330, -2800]];
// how far under it the camera is (0 out in the open, 1 well in)
const under = cx => ss(3500, 3900, cx) * (1 - ss(8300, 8600, cx));
// the current through the kelp: its core, point to point; and how wide it is
const CUR = [[1220, -2560], [1700, -2545], [2300, -2420], [2900, -2150], [3400, -1800], [3780, -1400]], CURW = 80, CURV = 340;
const curAt = x => {
  if (x < CUR[0][0] || x > CUR[CUR.length - 1][0]) return null;
  for (let i = 0; i < CUR.length - 1; i++) { const a = CUR[i], b = CUR[i + 1]; if (x <= b[0]) { const u = (x - a[0]) / (b[0] - a[0]); return { y: lerp(a[1], b[1], u), s: (b[1] - a[1]) / (b[0] - a[0]) }; } }
  return null;
};
// the shoal over the forest: an oval, leaning the way the sea floor falls
const SH = { x: 3000, y: -2250, a: 480, b: 120, th: 0.5, n: 12, period: 18 };
// the anglerfish: its cave in the trench's far wall, its lure hung out over the trench
const CAVE = { x0: 5150, x1: 5960, y: -560, top: -920, hole: [5700, 5790] }, LURE = { x: 5075, y: -715 }, FISH = { x: 5350, y: -752 };
const ANG = { lit: 9, dark: 7, warn: 0.7, near: 215, bite: 195 };
/* The other false flower: hung from a crack in the shelf's underside, over the top of the trench,
   where a body that only floats goes. It stays lit until something comes near (make it bite, then
   go by while it is dark), and its jaws come down out of the rock. */
const HANG = { x: 4330, lx: 4235, ly: -1478 };
// the wreck's air: what its vents gave off, caught under its ribs and its hull (x, the ceiling's y)
const HOP = 0.55;   // a hop off the whale's back: how long it is up
const POCKETS = [[6425, -85], [6945, -285], [7525, -290], [7760, -185]];
// the cave, drawn: its hollow; the rock round it (over the slab's box: its top is the slab's,
// its mouth's roof hangs in teeth of stone); the floor's two pieces either side of the hole
const HOLLOW = [[5128, -905], [5200, -930], [5330, -948], [5520, -946], [5700, -938], [5860, -926], [5968, -900], [5990, -760], [5975, -600], [5950, -548], [5140, -548], [5118, -640], [5110, -780]];
const ROCKC = [[5112, -1250], [6012, -1250], [6034, -1160], [6044, -980], [6030, -780], [6040, -620], [6012, -520], [5930, -484], [5786, -484], [5786, -560], [5964, -560], [5968, -700], [5966, -916],
  [5900, -918], [5870, -880], [5840, -914], [5760, -922], [5730, -886], [5700, -920], [5600, -924], [5570, -884], [5540, -922], [5420, -926], [5385, -890], [5350, -924], [5240, -920], [5200, -884], [5170, -916], [5124, -918], [5100, -1000], [5104, -1150]];
const FLOORL = [[5150, -560], [5700, -560], [5704, -484], [5640, -476], [5520, -484], [5400, -472], [5280, -484], [5180, -478], [5144, -484]];
// the wreck: its ribs (ledges), its doors on the keel, its beat
const RIBS = [[6290, 6560, -105], [6500, 6780, -210], [6800, 7090, -305], [7060, 7340, -410], [7040, 7360, -215], [7400, 7650, -310], [7680, 7840, -205], [7700, 7950, -400],
  [7880, 8020, -105], [8050, 8190, -210], [8230, 8370, -320]];
const DOCK = [8000, 8440, -430];
const DOORS = [6640, 7200, 7760], DOORH = 190, BEAT = 4.8, OPEN = 2.6;
const beatOpen = c => ((c % BEAT) + BEAT) % BEAT < OPEN;
// the whale: where it waits, the way it goes up, how long that takes; and its spout
const WX0 = 8920, WY0 = -390, WDX = 1480, WDY = 2360, TA = 12, WHALF = 450;
const wU = (T, ta = TA) => pow(clamp(T / ta, 0, 1), 1.6);
const BX = WX0 + WDX, BY = WY0 - WDY;            // where it breaks the surface, from wherever it set out
const WXMAX = 9720;                              // (it comes out under you as far as this, which is as far as anyone drifts: the stack's backwash holds them there)
const wBack = lx => -22 + 42 * (lx / WHALF) * (lx / WHALF);
const SPX = 11040, SPW = 100, SPTOP = -3585, STACK = -3400, STX = 11150;
const WLX = []; for (let lx = -WHALF; lx <= WHALF; lx += 75) WLX.push(lx);

const THEME = {
  sky: [[0, '#01020a'], [0.45, '#030a1e'], [0.8, '#071a34'], [1, '#0d3050']],
  body: 'moon', stars: true, clouds: false, particles: 'none', layerVPar: 0.3, starCol: '190,220,255',
  layerCol: ['#04101f', '#051426', '#06182c'], layerEdge: ['rgba(120,190,255,0.10)', 'rgba(130,200,255,0.14)', 'rgba(150,215,255,0.18)'], haze: '4,16,34',
  layerGlow: 'rgba(40,70,110,',
  stemFill: '#04201c', stemEdge: '#4dffc0', stemCore: '#eafff6',
  leafFill: '#05241e', leafEdge: '#38e8b0', leafCore: '#dcfff2', vein: 'rgba(77,255,192,0.3)',
  bladeEdge: '#7dffd0', bladeCore: '#f0fff8', vineEdge: '#8dffd8',
  padFill: '#06242a', padEdge: '#4dffc0', padCore: '#e0fff4',
  ground: 'rock', groundFill: '#050816', groundEdge: '#b49cff', groundCore: '#f4eeff', tuft: 'rgba(200,170,255,0.35)',
  water: 'rgba(2,6,16,0.9)', waterEdge: '#3fa8e0', waterCore: '#cfeeff', glint: '140,210,255',
  facet: 'rgba(150,120,255,0.16)', cattail: '#0e2a3a', cattailEdge: '#7fd8ff',
  banner: '#bfe8ff', island: '#070a1c', islandEdge: 'rgba(180,156,255,0.55)',
};
const CYAN = '#5ff2ff', VIO = '#b49cff', PINK = '#ff7ae0', PALE = '#eaffff', SILVER = '#cfe9ff';

const seaCol = y => {
  const d = clamp((y - SEA) / 2600, 0, 1), S = [[0, 9, 58, 92], [0.3, 5, 32, 62], [0.62, 3, 14, 36], [1, 5, 6, 22]];
  for (let i = 0; i < S.length - 1; i++) if (d <= S[i + 1][0]) { const u = (d - S[i][0]) / (S[i + 1][0] - S[i][0]); return `rgb(${lerp(S[i][1], S[i + 1][1], u) | 0},${lerp(S[i][2], S[i + 1][2], u) | 0},${lerp(S[i][3], S[i + 1][3], u) | 0})`; }
  return 'rgb(5,6,22)';
};
function line(p, pts) { p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); }

// ------------------------------------------------------------------ small creatures
function drawFish(ctx, b, t) {
  if (abs(b.vx) > 6) b.dir = b.vx > 0 ? 1 : -1;
  const d = b.dir || 1, w = sin(t * 9 + b.hx) * 3, p = new Path2D();
  p.moveTo(15 * d, 0); p.lineTo(3 * d, -6); p.lineTo(-9 * d, -1.5); p.lineTo(-17 * d, -7 + w); p.lineTo(-14 * d, 0); p.lineTo(-17 * d, 7 + w); p.lineTo(-9 * d, 1.5); p.lineTo(3 * d, 5); p.closePath();
  ctx.fillStyle = '#0b2233'; ctx.fill(p); glow(ctx, p, SILVER, '#ffffff', 1, 0.95);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(8 * d - 1, -2.5, 2, 2);
}
function drawPlank(ctx, b, t) {
  const k = 0.6 + 0.4 * sin(t * 2.3 + b.hx), p = new Path2D();
  for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2 + t * 0.5; p.moveTo(cos(a) * 3, sin(a) * 3); p.lineTo(cos(a) * (9 + 2 * k), sin(a) * (9 + 2 * k)); }
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(95,242,255,${0.12 + 0.08 * k})`; ctx.beginPath(); ctx.arc(0, 0, 22, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
  glow(ctx, p, CYAN, PALE, 1.2, 0.7 + 0.3 * k);
  ctx.fillStyle = PALE; ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, PI * 2); ctx.fill();
}
/* A stinger: a bell, pale and pink, and its tentacles hung down from it to whatever they
   are dragged across (b.tent: world points, set by the world each tick). */
function drawStinger(ctx, b, t) {
  const k = b.warm ?? 1, p = new Path2D(), S = 1.9;
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,110,210,${0.10 + 0.08 * k})`; ctx.beginPath(); ctx.arc(0, -6, 62, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
  p.moveTo(-17 * S, 4 * S); p.quadraticCurveTo(-18 * S, -18 * S, 0, -20 * S); p.quadraticCurveTo(18 * S, -18 * S, 17 * S, 4 * S); p.quadraticCurveTo(0, 0, -17 * S, 4 * S);
  ctx.fillStyle = `rgba(255,110,210,${0.3 + 0.25 * k})`; ctx.fill(p); glow(ctx, p, PINK, '#fff0fb', 1.6, 0.7 + 0.3 * k);
  if (!b.tent) return;
  const q = new Path2D();
  for (let s = 0; s < 5; s++) { const ox = (-14 + s * 7) * S; q.moveTo(ox, 6); for (let i = 0; i < b.tent.length; i++) { const [x, y] = b.tent[i]; q.lineTo(x - b.x + ox * (1 - i / b.tent.length) + 6 * sin(t * 7 + i + s), y - b.y); } }
  glow(ctx, q, '#ff8ae6', '#ffffff', 1.5, 0.6 + 0.4 * k);
}
function drawFlower(ctx, x, y, r, open, t, alpha, stem = 3.2) {
  if (alpha <= 0.01) return;
  ctx.save(); ctx.globalAlpha = alpha;
  if (stem) { const st = new Path2D(); st.moveTo(x, y + r * stem); st.quadraticCurveTo(x - r * 0.4, y + r * stem * 0.5, x, y); glow(ctx, st, '#7dffb8', '#eafff2', 0.9, 0.7); }
  const p = new Path2D();
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * PI * 2 + t * 0.3, rr = r * (0.25 + 0.75 * open);
    p.moveTo(x, y); p.quadraticCurveTo(x + cos(a - 0.5) * rr, y + sin(a - 0.5) * rr, x + cos(a) * rr * 1.25, y + sin(a) * rr * 1.25);
    p.quadraticCurveTo(x + cos(a + 0.5) * rr, y + sin(a + 0.5) * rr, x, y);
  }
  ctx.fillStyle = `rgba(255,90,220,${0.25 + 0.3 * open})`; ctx.fill(p);
  glow(ctx, p, PINK, '#fff0fb', 1, 0.5 + 0.5 * open);
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,150,235,${0.10 * open})`;
  ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, PI * 2); ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------------ the whale, drawn
// T(lx, ly): its own space (head to +x, the back's middle at 0, y down) to the world's
function whaleArt(ctx, T, t, k, look, calm) {
  const P = pts => pts.map(([x, y]) => T(x, y));
  const out = WLX.map(lx => [lx, wBack(lx)]);
  out.push([505, 58], [520, 112], [478, 172], [330, 236], [120, 264], [-120, 234], [-320, 152], [-450, 64]);
  const fl = 14 * sin(t * (calm ? 1.1 : 4.4));
  out.push([-528, 44], [-612, 122 + fl], [-644, 62 + fl], [-590, 30 + fl * 0.4], [-646, -8 + fl], [-618, -72 + fl], [-524, 10]);
  const body = poly(P(out));
  ctx.globalAlpha = min(1, k * 1.15); ctx.fillStyle = '#06131f'; ctx.fill(body); ctx.globalAlpha = 1;
  // the pale throat, in grooves
  const gr = new Path2D();
  for (let i = 0; i < 6; i++) line(gr, P([[470 - i * 14, 150 + i * 10], [330 - i * 22, 186 + i * 9], [150 - i * 26, 204 + i * 8]]));
  glow(ctx, gr, '#3f86b8', '#bfe6ff', 0.9, 0.42 * k);
  // the long flipper, sculling
  const fa = 0.12 * sin(t * (calm ? 0.9 : 3.2)), F = (x, y) => { const dx = x - 250, dy = y - 214; return T(250 + dx * cos(fa) - dy * sin(fa), 214 + dx * sin(fa) + dy * cos(fa)); };
  const fin = poly([F(250, 214), F(176, 330), F(44, 424), F(12, 402), F(122, 300), F(190, 222)]);
  ctx.globalAlpha = min(1, k * 1.15); ctx.fillStyle = '#081a2a'; ctx.fill(fin); ctx.globalAlpha = 1;
  glow(ctx, fin, '#4f9fd0', PALE, 1.1, 0.6 * k);
  // the rest of it: belly, flukes, mouth; then the back, which is the way: brightest
  const edge = new Path2D(); line(edge, P(out.slice(WLX.length - 1)));
  glow(ctx, edge, '#4f9fd0', '#dff4ff', 1.2, 0.7 * k);
  const mouth = new Path2D(); line(mouth, P([[512, 96], [420, 132], [300, 130], [246, 162]])); glow(ctx, mouth, '#4f9fd0', PALE, 1, 0.6 * k);
  const back = new Path2D(); line(back, P(WLX.map(lx => [lx, wBack(lx)])));
  glow(ctx, back, CYAN, '#ffffff', 2, k);
  // knobs on its head, barnacles, the blowhole
  ctx.fillStyle = `rgba(190,235,255,${0.75 * k})`;
  for (let i = 0; i < 9; i++) { const [x, y] = T(360 + i * 16, 22 + 30 * hash(i * 3.1) + (i > 5 ? 20 : 0)); ctx.fillRect(x - 2, y - 2, 4, 4); }
  for (let i = 0; i < 7; i++) { const [x, y] = T(-380 + 120 * i + 40 * hash(i), 90 + 110 * hash(i + 5)); ctx.fillRect(x - 1.5, y - 1.5, 3, 3); }
  // the eye: it looks
  const [ex, ey] = T(322, 150);
  const lid = new Path2D(); const e0 = T(304, 150), e1 = T(322, 139), e2 = T(342, 150), e3 = T(322, 160); lid.moveTo(e0[0], e0[1]); lid.quadraticCurveTo(e1[0], e1[1], e2[0], e2[1]); lid.quadraticCurveTo(e3[0], e3[1], e0[0], e0[1]);
  ctx.fillStyle = `rgba(20,40,60,${k})`; ctx.fill(lid); glow(ctx, lid, '#9fdcff', '#ffffff', 1, 0.9 * k);
  ctx.fillStyle = `rgba(255,236,190,${k})`; ctx.beginPath(); ctx.arc(ex + look * 5, ey, 4.6, 0, PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(4,8,14,${k})`; ctx.beginPath(); ctx.arc(ex + look * 6.5, ey, 2.2, 0, PI * 2); ctx.fill();
}

export default {
  id: 'deep', name: 'THE DEEP',
  par: 60,                       // the coast 21 s (tools/worlds/deep.mjs deepcoast: right held, jump tapped), and from the tide pool 38.5 s (deeprun)
  calm: 'deep', ambience: 'harbour',
  theme: THEME,
  air: { mist: '120,190,255', mistA: 0.05, lantern: '190,240,255' },
  bloom: ['#5ff2ff', '#b49cff', '#eaffff'],
  // far off, on the night sea: stacks and skerries, a light on one of them; nearer, swell
  layerItem(L, rnd, x) {
    const r = rnd();
    if (L === 0) return r < 0.42 ? { kind: 'seastack', x, h: 110 + rnd() * 230, w: 80 + rnd() * 130, ph: rnd() * 6, lit: rnd() < 0.18 } : { kind: 'swell', x, w: 500 + rnd() * 600, h: 8 + rnd() * 10, ph: rnd() * 6 };
    if (L === 1) return r < 0.3 ? { kind: 'seastack', x, h: 60 + rnd() * 150, w: 50 + rnd() * 90, ph: rnd() * 6 } : r < 0.42 ? { kind: 'fluke', x, s: 0.5 + rnd() * 0.4, ph: rnd() * 6 } : { kind: 'swell', x, w: 300 + rnd() * 400, h: 8 + rnd() * 12, ph: rnd() * 6 };
    return r < 0.24 ? { kind: 'skerry', x, w: 120 + rnd() * 200, h: 20 + rnd() * 40, ph: rnd() * 6 } : { kind: 'swell', x, w: 240 + rnd() * 300, h: 9 + rnd() * 12, ph: rnd() * 6 };
  },
  layerPath(fill, edge, glowP, it, x, t) {
    switch (it.kind) {
      case 'seastack': {
        const w = it.w, h = it.h, j = k => 0.5 + 0.5 * sin(it.ph * 7 + k * 2.3);
        const pts = [[x - w * 0.62, 0], [x - w * 0.5, -h * 0.3], [x - w * (0.34 + 0.1 * j(1)), -h * 0.72], [x - w * 0.22, -h * (0.9 + 0.1 * j(2))], [x + w * 0.1, -h], [x + w * 0.3, -h * (0.8 + 0.1 * j(3))], [x + w * 0.42, -h * 0.4], [x + w * 0.66, -h * 0.12], [x + w * 0.8, 0]];
        fill.moveTo(pts[0][0], 0); for (const [px, py] of pts) fill.lineTo(px, py); fill.closePath();
        line(edge, pts); edge.moveTo(pts[3][0], pts[3][1]); edge.lineTo(x - w * 0.16, -h * 0.4); edge.moveTo(pts[5][0], pts[5][1]); edge.lineTo(x + w * 0.2, -h * 0.25);
        // the moon on its seaward shoulder
        glowP.moveTo(pts[4][0], pts[4][1]); glowP.lineTo(pts[5][0], pts[5][1]); glowP.lineTo(pts[6][0], pts[6][1]); glowP.lineTo(x + w * 0.2, -h * 0.25); glowP.closePath();
        // one of them carries a light, which turns
        if (it.lit && sin(t * 0.9 + it.ph) > 0.2) { glowP.moveTo(x + w * 0.1 - 5, -h - 16); glowP.lineTo(x + w * 0.1 + 5, -h - 16); glowP.lineTo(x + w * 0.1 + 5, -h); glowP.lineTo(x + w * 0.1 - 5, -h); glowP.closePath(); edge.moveTo(x + w * 0.1, -h); edge.lineTo(x + w * 0.1, -h - 18); }
        return true;
      }
      case 'skerry':
        fill.moveTo(x - it.w / 2, 0); fill.lineTo(x - it.w * 0.2, -it.h); fill.lineTo(x + it.w * 0.15, -it.h * 0.7); fill.lineTo(x + it.w / 2, 0); fill.closePath();
        edge.moveTo(x - it.w / 2, 0); edge.lineTo(x - it.w * 0.2, -it.h); edge.lineTo(x + it.w * 0.15, -it.h * 0.7); edge.lineTo(x + it.w / 2, 0); return true;
      case 'swell': {
        const yy = -it.h * (0.5 + 0.5 * sin(t * 0.6 + it.ph));
        fill.moveTo(x - it.w / 2, 0); fill.quadraticCurveTo(x, yy * 2, x + it.w / 2, 0); fill.closePath();
        edge.moveTo(x - it.w * 0.3, yy * 0.6); edge.quadraticCurveTo(x, yy * 1.3, x + it.w * 0.3, yy * 0.6); return true;
      }
      case 'fluke': {
        // far off, a tail goes down
        const u = (t * 0.08 + it.ph) % 1, s = it.s, up = sin(min(1, u * 5) * PI) * 70 * s; if (u > 0.2) return true;
        const pts = [[x - 8 * s, 0], [x - 6 * s, -up], [x - 60 * s, -up - 36 * s], [x - 8 * s, -up - 16 * s], [x, -up - 6 * s], [x + 8 * s, -up - 16 * s], [x + 60 * s, -up - 36 * s], [x + 6 * s, -up], [x + 8 * s, 0]];
        fill.moveTo(pts[0][0], 0); for (const [px, py] of pts) fill.lineTo(px, py); fill.closePath(); line(edge, pts); return true;
      }
    }
    return false;
  },
  /* F sharp minor, all three: the deep (very slow: a bell and a flute in an enormous echo);
     the trench (almost nothing: a pulse in the bass, one bell a bar); the whale (the same
     key's fourth made bright: lydian, a choir rising, then everything). */
  moods: {
    deep: { bpm: 50, steps: 16, root: 54, mode: 'minor', prog: [0, 5, 3, 0, 0, 5, 6, 4],
      lead: { inst: 'flute', oct: 1, rhythm: 'x.........x.....', vol: 0.24 },
      bass: { inst: 'tri', pat: 'R...............', vol: 0.5 },
      comp: { inst: 'bell', kind: 'arp', pat: '....x.......x...', vol: 0.13, oct: 2 },
      pad: { inst: 'choir', vol: 0.2 },
      drums: {}, echo: 0.7 },
    trench: { bpm: 44, steps: 16, root: 54, mode: 'minor', prog: [0, 0, 5, 0, 0, 0, 1, 0],
      lead: { inst: 'bell', oct: 2, rhythm: '........x.......', vol: 0.16 },
      bass: { inst: 'tri', pat: 'R.......R.......', vol: 0.6 },
      pad: { inst: 'padDark', vol: 0.1 },
      drums: { timp: 'x...............' }, echo: 0.75 },
    whale: { bpm: 96, steps: 16, root: 57, mode: 'lydian', prog: [0, 0, 1, 0, 4, 1, 0, 0], enter: 'crash',
      lead: { inst: 'brass', oct: 1, rhythm: 'x.....x...x.x...', vol: 0.3 },
      bass: { inst: 'bass', pat: 'R...R...R..5R...', vol: 0.55 },
      comp: { inst: 'bell', kind: 'arp', pat: 'x.x.x.x.x.x.x.x.', vol: 0.14, oct: 2 },
      pad: { inst: 'choir', vol: 0.3 },
      drums: { kick: 'x.......x.......', timp: 'x.........x.....', tom: '............x.xx', shaker: '..x...x...x...x.' }, echo: 0.4 },
  },
  // for `beatable` (the generic player): the whale is its own scenario (tools/worlds/deep.mjs)
  sections: [
    ...COAST_SECTIONS,
    ['the tide pool', 80, 1100, [90, SHORE - 40]],
    ['the kelp forest', 1100, 3880, [1110, SHORE - 40]],
    ['the trench', 3880, 6100, [3890, -1230]],
    ['the wreck', 6100, 8200, [6110, -40]],
    ['the stack', 11260, 11480, [11270, STACK - 40]],
  ],

  build() {
    const plants = [], bugs = [], coast = buildCoast();
    const wet = (x, y) => x < 0 ? coast.wet(x, y) : y > SEA + 6 && x > 384;
    const add = p => (plants.push(p), p);
    const calm = (type, x, y, o) => { const b = makeBug(type, x, y, { calm: true, ...o }); bugs.push(b); return b; };
    const ledge = (x0, x1, y, d = 24, o) => Object.assign([[x0, y + 4], [x0 + 8, y], [x1 - 8, y], [x1, y + 4]], { under: d, block: true, paved: true, low: true }, o);
    const wall = (x, y0, y1) => Object.assign([[x, y0], [x, y1]], { slick: true });

    // -------------------------------------------------------------- the sea floor, the wreck, the stack
    const dockPoly = ledge(DOCK[0], DOCK[1], DOCK[2], 30);
    const ground = add(makeGround([
      [...COAST.map(p => p.slice()), ...FLOOR.slice(3).map(p => p.slice())], ...coast.polys,
      // the trench's far wall: the slab that roofs the cave, the cave's floor (a hole at its back), its back wall
      ledge(5120, 6010, -1250, 330, { low: false }), wall(5120, -916, -1244), ledge(CAVE.x0, CAVE.hole[0], CAVE.y, 70), ledge(CAVE.hole[1], CAVE.x1 + 10, CAVE.y, 70), wall(CAVE.x1 + 4, CAVE.y, CAVE.top),
      // the wreck: its ribs, and its rim
      ...RIBS.map(([x0, x1, y]) => ledge(x0, x1, y, 20)), dockPoly,
      // the sea stack: from the sea floor to 800 over the sea
      wall(STX, 900, STACK + 6),
      [[STX, STACK], [STX + 40, STACK - 6], [11840, STACK], [11900, STACK - 80]],
    ]));
    const water = [];
    coast.ground = ground; coast.hang({ add, bugs });

    // -------------------------------------------------------------- vents: a stream of bubbles, and breath
    // (none in the trench past its lip, none in the wreck: its air is caught in pockets, below)
    const vents = [640, 1400, 2560, 3880].map(x => ({ x, y: floorY(x) }));
    for (const [x, y] of POCKETS) vents.push({ x, y, pocket: true, ty: y + 46 });
    vents.push({ x: 8300, y: DOCK[2], col: 420 });
    const dockVent = vents[vents.length - 1];
    vents.push(...coast.vents);

    // -------------------------------------------------------------- 1: the pool, and what lives by it
    const plank = (x, y) => calm('gnat', x, y, { respawn: 10, plank: true, draw: drawPlank });
    plank(720, -2500);
    add(makeStem(300, SHORE, { height: 130, seed: 3, branches: [{ at: 0.55, ang: 1.0, len: 50 }] }));
    add(makeStem(-340, SHORE, { height: 160, seed: 4, flower: 190, branches: [{ at: 0.5, ang: -1.0, len: 70 }, { at: 0.8, ang: 1.0, len: 50 }] }));

    // -------------------------------------------------------------- 2: the kelp forest
    // kelp that stands on the terraces: climbed, and from its top the current is a jump away
    for (const [x, h, s] of [[2050, 200, 11], [2620, 200, 12], [2960, 220, 13]]) add(makeStem(x, floorY(x), { height: h, seed: s, stiff: 2, branches: [{ at: 0.5, ang: s % 2 ? 1.0 : -1.0, len: 80 }, { at: 0.8, ang: s % 2 ? -1.0 : 1.0, len: 70 }] }));
    // and behind: the forest itself, tall, never touched
    for (let i = 0; i < 11; i++) {
      const x = 1340 + i * 228 + 110 * hash(i * 3.7), h = 300 + 520 * hash(i * 1.9), fy = floorY(x);
      const p = add(makeStem(x, fy + 14, { height: min(h, fy - (roofY(x) ?? SEA) - 60), seed: 30 + i, stiff: 1.6, r: 7, branches: [{ at: 0.4, ang: i % 2 ? 1.1 : -1.1, len: 70 }, { at: 0.68, ang: i % 2 ? -1.1 : 1.1, len: 80 }] })); p.decor = true;
    }
    // fronds hanging from the canopy, their ends just over the current
    const fronds = [[2700, 250], [3000, 250], [3250, 250], [3450, 250]].map(([x, len], i) => { const c = curAt(x); const pl = add(makeVine(x, c.y - 140 - len, { len, r: 3.2, seed: 50 + i, leaves: true })); return { x, y: c.y - 140 - len, pl }; });
    plank(1640, -2500); plank(2110, -2330); plank(2480, -2140);
    // the shoal: silver fish in a turning oval over the current. Each is prey; the oval turns
    // with the way down, so a kill throws you on toward the next
    const shoal = [];
    const shoalAt = (i, c) => { const f = (i / SH.n + c / SH.period) * PI * 2, a = SH.a * cos(f), b = SH.b * sin(f); return [SH.x + a * cos(SH.th) - b * sin(SH.th), SH.y + a * sin(SH.th) + b * cos(SH.th)]; };
    for (let i = 0; i < SH.n; i++) { const [x, y] = shoalAt(i, 0); shoal.push(calm('gnat', x, y, { draw: drawFish, fish: true, respawn: 4 })); }

    // -------------------------------------------------------------- 3: the trench
    for (const [x, y] of [[4010, -1300], [4600, -880], [4900, -520], [5480, -200], [5960, -130], [5820, -660]]) plank(x, y);
    // jellies: down the middle of it; and from the lip, up over the slab
    for (const [x, y] of [[4480, -1050], [4700, -880], [5200, -420], [4300, -1340], [4620, -1400], [4940, -1450], [5560, -1420]]) calm('jelly', x, y);
    const ang = { st: 'lit', T: 2, bites: 0, jaw: 0, out: 0 };
    const hang = { st: 'lit', T: 0, bites: 0, jaw: 0, out: 0 }, HF = { x: HANG.x, y: roofY(HANG.x) - 24 };

    // -------------------------------------------------------------- 4: the wreck
    for (const [x, y] of [[6900, -470], [7200, -560], [7520, -480], [7830, -560]]) calm('jelly', x, y);
    plank(6400, -60); plank(7000, -80);
    // and one at the rim's end, on its lip: struck, it lights the way down and leaves you there, on the rim
    // (one out over the wreck's end carried a chain off the rim and past the whale)
    const rimPlank = plank(8330, DOCK[2] - 46); rimPlank.drop = true;
    let clk = 0;

    // -------------------------------------------------------------- 5: the whale
    /* W: where its back's middle is, and its tilt (a < 0: nose up). st: far (not come yet),
       pass (it goes over), come (it comes up under the rim), wait, rise, breach, spout
       (lying by the stack, blowing), look (stood up out of the sea, its eye on you), gone. */
    const W = { st: 'far', T: 0, x: WX0, y: 6000, a: 0, sx: WX0, sy: WY0, ta: TA, cx: WX0, cy: 560, call: 0, vx: 0, vy: 0, on: 0, off: 0, k: 0, look: 0, landed: 0, bx: 0, by: 0, ba: 0, bvx: 0, bvy: 0 };
    const wpts = WLX.map(lx => [W.x + lx, W.y + wBack(lx)]);
    const whalePl = add(makeDriven('whale', wpts, wpts.map(() => 8), pl => {
      const N = pl.chains[0].nodes, c = cos(W.a), s = sin(W.a);
      for (let i = 0; i < N.length; i++) { const lx = WLX[i], ly = wBack(lx), n = pl.nodes[N[i]]; n.x = W.x + lx * c - ly * s; n.y = W.y + lx * s + ly * c; }
    }));
    whalePl.noDraw = true;
    const WT = (lx, ly) => [W.x + lx * cos(W.a) - ly * sin(W.a), W.y + lx * sin(W.a) + ly * cos(W.a)];
    const wLocal = (x, y) => { const dx = x - W.x, dy = y - W.y, c = cos(W.a), s = sin(W.a); return [dx * c + dy * s, -dx * s + dy * c]; };
    // the shoals it goes up through: over its way, a strike above its back
    const riseFish = [];
    const layFish = (sx, sy, set) => { for (let i = 0; i < 6; i++) { const u = [0.3, 0.42, 0.54, 0.65, 0.76, 0.86][i], dx = BX - sx, dy = sy - BY, x = sx + dx * u, y = sy - dy * pow(u, 1.5), a = atan2(-dy * 1.5 * sqrt(u), dx), hx = x + sin(a) * 190 + 60, hy = y - cos(a) * 190; if (set) { riseFish[i].hx = hx; riseFish[i].hy = hy; } else riseFish.push(calm('gnat', hx, hy, { draw: drawFish, fish: true, respawn: 4 })); } };
    layFish(WX0, WY0, false);
    /* On the way up it passes through drifting stingers: each comes in high over its head,
       then its tentacles drag down the length of its back. Jump clear (or strike the bell,
       which is prey) as they pass; stood on its back in their way, you are stung off it. */
    // (the first is a long one: its tentacles hang too far down its back to hop: strike its bell)
    const STING = [0.22, 0.42, 0.62, 0.82].map((f, i) => { const b = calm('jelly', 0, 6000, { draw: drawStinger, stinger: true, respawn: 1e9 }); b.alive = false; b.respawnT = 1e9; return { f, b, armed: false, on: false, tall: i === 0, said: false }; });
    let stungT = 0, hop = 0, jumpWas = false;

    // -------------------------------------------------------------- 6: the stack
    // (at the stack's far end, against its last rock: whoever comes this far comes to it)
    const door = add(makeStem(11790, STACK, { height: 250, seed: 71, flower: 300, goal: true, stiff: 2, branches: [
      { at: 0.4, ang: -1.0, len: 90 }, { at: 0.7, ang: 1.0, len: 70 }] }));
    add(makeStem(11560, STACK, { height: 190, seed: 72, branches: [{ at: 0.6, ang: -1.0, len: 60 }] }));
    add(makeStem(11330, STACK, { height: 120, seed: 73, flower: 190, branches: [{ at: 0.6, ang: 1.0, len: 50 }] }));

    const checkpoints = [...coast.checkpoints, ...[[80, SHORE], [1100, SHORE], [2560, floorY(2560)], [3880, floorY(3880)], [4460, floorY(4460)], [5240, floorY(5240)], [6100, 0], [8300, DOCK[2]], [11260, STACK]].map(([x, y]) => ({ x, y }))];
    const hints = [
      ...coast.hints,
      { x: 210, y: SHORE - 250, title: 'THE DEEP', line: 'under water you carry a breath of air · the ring round you is how much' },
      { x: 900, y: -2900, title: 'A BREATH OF AIR', line: 'it holds you up: {jump} to float, {down} to dive · bubbles from a vent fill it' },
      { x: 1330, y: SHORE - 210, title: 'THE KELP FOREST', line: 'down the rocks · or spread your wings in the current · {act} what glows, and it lights the way' },
      { x: 3880, y: -1480, title: 'THE TRENCH', line: 'it takes your air twice as fast · and not every flower is a flower' },
      { x: 6200, y: -330, title: 'THE WRECK', line: 'air is caught under its ribs · its doors open on its beat' },
      { x: 8200, y: DOCK[2] - 200, title: 'THE RIM', line: 'something is coming up under it · step on' },
      { x: 11480, y: STACK - 420, title: 'THE STACK', line: 'a flower is a door · {up} the stem' },
    ];
    const secrets = [
      { id: 'cabin', x: 7200, y: -250, r: 100, title: 'THE CABIN', line: 'five seats, far too narrow for people' },
      { id: 'petal', x: 5850, y: CAVE.y - 40, r: 90, title: 'A PETAL', line: 'behind the teeth: the real one. It had been keeping it' },
      ...coast.secrets,
    ];
    const other = { t: -1 };
    const lights = [];         // what a struck plankton lights: { x, y, t }
    const D = DEEP;
    let breath = D.breath, drift = null, lastVent = coast.vents[0], now = 0, diving = false, wings = false, rising = false, wasWet = false, thrown = false, spoutOn = false, spoutT = 0;
    let breachFx = 0, lowT = 0, prevX = COAST0 + 170, wasDead = false, ventFx = 0, veil = 0, seaSeen = true, trenchSaid = false;

    const backwash = x => (W.st === 'far' || W.st === 'pass' || W.st === 'come' || W.st === 'wait') ? ss(9450, 9950, x) : 0;
    const startDrift = (m, fx, why) => {
      drift = { v: lastVent, t: 0 };
      // (taken back to the rim, the whale is wherever it went: it comes again)
      if (lastVent === dockVent && W.st !== 'far' && W.st !== 'pass' && W.st !== 'wait') { W.st = 'come'; W.T = 0; spoutOn = false; }
      if (fx) { fx.sfx('release', 600); fx.text(m.pos.x, m.pos.y - 90, why, '#bfe8ff', 18); fx.ring(m.pos.x, m.pos.y, CYAN, 90); }
    };
    const free = m => { if (m.state === 'ground') m.leaveSurface(); else if (m.state !== 'air') { m.grab = null; m.lungeBug = null; m.state = 'air'; } };
    const onWhale = m => m.state === 'ground' && m.surf && m.surf.ch.plant === whalePl;

    const world = {
      plants, bugs, water, checkpoints, hints, ground, goal: door.flowers[0], secrets,
      theme: 'deep', name: 'THE DEEP', goalName: 'THE STACK', subtitle: 'it has always been down here',
      checkpoint: checkpoints[0], spawn: { x: COAST0 + 170, y: coastY(COAST0 + 170) - 40 }, killY: 1400, bounds: { x0: COAST0, x1: 11900 },
      seaLevel: SEA, gravity: 1, liftCarries: true, liftRise: 520,
      waterAt() { return null; },
      // rock is rock: the sea floor, the slab over the cave, the stack (a body found inside is set on top)
      solidAt(x, y) {
        if (drift) return null;
        if (x > 5124 && x < 6006 && y > -1250 && y < -930) return -1250;
        if (x > STX + 4) return STACK;
        return x < 8440 ? floorY(x) : null;
      },
      inCave: () => false,   // (no hollows here: confine is for the shelf / the press and the gate)
      /* The shelf's underside holds you down: a body that would go up into it slides along
         under it (down, where it slopes); one that would come at its face from the side is
         stopped. Nothing gets on top of it. */
      confine(m, px, py) {
        if (drift || m.state === 'dead') return;
        if (m.pos.x < 0) return coast.confine(m, px, py);
        const c = roofY(m.pos.x); if (c === null || m.pos.y >= c + HEAD) return;
        const cp = roofY(px);
        if (cp === null || py < cp + HEAD - 2) { m.pos.x = px; if ((m.vel.x > 0) === (px < RX0 + 200)) m.vel.x = 0; const c2 = roofY(px); if (c2 === null || m.pos.y >= c2 + HEAD) return; }
        m.pos.y = roofY(m.pos.x) + HEAD; if (m.vel.y < 0) m.vel.y = 0;
        if (m.state === 'lunge') { m.state = 'air'; m.lungeBug = null; }
        if (m.grab) m.grab = null;
      },
      // for the tests, and for whoever draws it
      coast,
      deep: { roofY, ROOF, SEA, vents, whale: W, whalePl, ang, hang, HANG, shoal, fronds, floorY, curAt, wet, DOORS, RIBS, DOCK, LURE, CAVE, SPX, STACK, STX, beatOpen: () => beatOpen(clk), clock: () => clk,
        stingers: STING, stung: () => stungT, wLocal,
        breath: () => breath, setBreath: v => { breath = v; }, drift: () => drift, thrown: () => thrown, spout: () => spoutOn, lights, other },

      /* The water holds you. Rising air is how the engine holds anything up, so the sea is
         that: a little of it everywhere under the surface, less when you dive (none), more
         in the whale's spout (which is in the air, and is the real thing). */
      liftAt(x, y, t) {
        if (spoutOn && abs(x - SPX) < SPW && y < SEA + 620 && y > SPTOP) return 1500 * min(1, (y - SPTOP) / 160);
        if (drift || !wet(x, y)) return 0;
        if (t > now + 0.03) return diving ? 0 : D.liftIdle;   // (asked about the flight ahead: the camera's)
        return diving || rising ? 0 : wings ? D.liftWings : D.liftIdle;
      },
      // moving water: the current through the kelp, the draw of the spout; and still water drags
      windAir(x, t, y, m) {
        const still = m ? m.vel.x : 0;
        if (!wet(x, y)) {
          if (spoutOn && abs(x - SPX) < SPW + 30 && y < STACK - 30 && y > SPTOP - 200) return 440;
          return still;   // (the air over the sea is still: nothing to drag a thrown body)
        }
        const c = curAt(x);
        if (c && abs(y - c.y) < CURW * 1.6) return CURV * (1 - ss(CURW, CURW * 1.6, abs(y - c.y)));
        if (spoutOn && x > 9500 && y < SEA + 950) return clamp((SPX - x) * 2, -340, 340);
        return 0;
      },
      windAt(x) { return 60 * sin(clk * 0.7 + x * 0.004); },   // the kelp sways
      landAt() { return seaSeen ? 1 : 0; },                    // the far stacks stand on the sea: under it, with the surface out of sight, there are none to draw
      frame(m) {
        const { x, y } = m.pos;
        if (x < 0) return coast.frame(m);
        if (thrown || (W.st === 'breach' && W.T < 1.2)) return { zoom: 0.31, ax: 10820, ay: -3110, k: 0.92, ease: 2.6 };
        if (W.st === 'rise') return { zoom: 0.56, ax: x + 120, ay: y - 130, k: 0.4, ease: 1.4 };
        if ((W.st === 'look' || (W.st === 'gone' && W.T < 2.6)) && y < SEA) {
          // (you and its eye, both, wherever on the stack you have got to)
          const [ex, ey] = WT(322, 150), x0 = min(ex, x) - 220, x1 = max(ex, x) + 220, y0 = min(ey, y) - 260, y1 = max(ey, y) + 200;
          return { zoom: clamp(min(650 / (x1 - x0), 370 / (y1 - y0)), 0.28, 0.62), ax: (x0 + x1) / 2, ay: (y0 + y1) / 2, k: 0.9, ease: 1.8 };   // (a zoom of 1 shows some 730 by 410)
        }
        if (x > 10300 && x < STX + 60 && y < SEA + 300) return { zoom: 0.62, ax: 11150, ay: -3140, k: 0.6 };
        // on the stack: the flower at its far end, all of it in the picture
        if (x >= STX + 60 && y < STACK + 60) return { zoom: 0.62, ax: max(x, 11520), ay: STACK - 350, k: 0.7 };
        if (x > 7900 && x < 9500 && y < 200) return { zoom: 0.66, ax: 8700, ay: -330, k: 0.5 };
        if (x > 6050 && x <= 7900) return { zoom: 0.74 };
        if (x > 4500 && x < 5950 && y > -1000 && y < -380) return { zoom: 0.8, ax: 5200, ay: -690, k: 0.35 };
        if (wet(x, y) && x > 1180) return { zoom: 0.84 };
        return null;
      },
      music(m) {
        if (W.st === 'rise' || W.st === 'breach' || thrown || ((W.st === 'spout' || W.st === 'look') && m.pos.y < SEA + 200)) return 'whale';
        if (m.pos.x > 3700 && m.pos.x < 6050 && m.pos.y > -1300) return 'trench';
        return null;
      },

      update(dt, t, m, fx, inp) {
        now = t; clk += dt;
        const alive = m.state !== 'dead', x = m.pos.x, y = m.pos.y, inW = wet(x, y), air = m.state === 'air';
        const riding = onWhale(m);
        coast.update(dt, t, m, fx, inp, ground);
        // ---- the other mantis, on a skerry out past the pool: once, as you set out
        if (other.t < 0) { if (alive && inp && x > 300) other.t = 0; } else if (other.t < 12) other.t += dt;

        // ---- weight: a little, under water; all of it, over it; and thrown by the whale, half, for as long as that lasts
        if (thrown && (!air || inW)) thrown = false;
        this.gravity = inW ? D.gravity : thrown ? 0.5 : 1;
        if (inW !== wasWet && alive && fx && !drift) { fx.splash(x, x < 0 ? coast.level(x) ?? y : SEA); if (abs(m.vel.y) > 200) fx.sfx('splash'); }
        wasWet = inW;
        diving = !!inp && inp.stick.y > 0.5 && air; wings = !!m.flutter && air; rising = air && m.vel.y < -30;
        if (inW && air && !drift) {
          if (m.vel.y < 0) m.vel.y *= exp(-D.drag * dt);
          if (diving) m.vel.y = m.vel.y < D.dive ? min(D.dive, m.vel.y + D.diveAcc * dt) : max(D.dive, m.vel.y - 3200 * dt);
          else if (m.vel.y > 220) m.vel.y += (220 - m.vel.y) * min(1, 5 * dt);
          const ex = abs(m.vel.x) - D.swim; if (ex > 0) m.vel.x -= sign(m.vel.x) * ex * min(1, 1.5 * dt);
          // the swell off the stack's foot: until the whale has gone up, it sends you back to it
          const bw = backwash(x);
          if (bw > 0) m.vel.x += (-280 - m.vel.x) * min(1, 5 * bw * dt);
          // the current's core takes spread wings down with it
          const c = curAt(x);
          if (c && wings && abs(y - c.y) < CURW * 1.4) m.vel.y += (c.s * max(120, m.vel.x) + (c.y - y) * 1.6 - m.vel.y) * min(1, 7 * dt);
        }

        // ---- breath
        if (x > -380 && lastVent.x < 0) lastVent = vents[0];
        if (alive && !drift) for (const v of vents) if (v.x <= x + 60 && v.x > lastVent.x) lastVent = v;
        if (!alive) { breath = D.breath; drift = null; }
        else if (drift) {
          drift.t += dt; free(m);
          const tx = drift.v.x, ty = drift.v.ty ?? drift.v.y - 56, dx = tx - m.pos.x, dy = ty - m.pos.y, d = hypot(dx, dy), sp = min(1300, 320 + 800 * drift.t) * dt;
          m.vel.x = 0; m.vel.y = 0;
          if (d <= sp + 2) { m.pos.x = tx; m.pos.y = ty; drift = null; breath = D.breath; if (fx) { fx.sfx('checkpoint'); fx.ring(tx, ty, CYAN, 120); fx.burst(tx, ty, 20, [CYAN, PALE], 240); } }
          else { m.pos.x += dx / d * sp; m.pos.y += dy / d * sp; }
        } else if (inW) {
          // (the trench, under the shelf past its lip, takes it faster; and so does the cold under the shelf over the wreck, up out of its glow)
          const deepT = (x > 3760 && x < 6080) || (x >= 6080 && x < 8440 && y < -600);
          if (!riding && !(W.st === 'rise' && W.off < 1)) breath -= dt * (deepT ? D.trench : 1);
          if (deepT && !trenchSaid && fx) { trenchSaid = true; fx.text(x, y - 100, 'THE TRENCH TAKES YOUR AIR', PINK, 18); }
          let fed = false;
          for (const v of vents) if (v.pocket ? abs(x - v.x) < 80 && y > v.y - 10 && y < v.y + 90 : abs(x - v.x) < 105 && y < v.y + 34 && y > v.y - (v.col || 330)) { fed = true; lastVent = v.x >= lastVent.x ? v : lastVent; }
          if (fed) { if (breath < D.breath - 0.5 && fx && (ventFx -= dt) <= 0) { ventFx = 0.25; fx.sfx('puff'); } breath = min(D.breath, breath + dt * 36); }
          if (breath < 7 && fx && (lowT -= dt) <= 0) { lowT = 0.25 + breath * 0.09; fx.sfx('knock'); }
          if (breath <= 0) startDrift(m, fx, 'OUT OF AIR');
          // the abyss past the wreck's rim: nothing to stand on down there
          else if (y > 300 && x > 8380) { lastVent = dockVent; startDrift(m, fx, 'THE CURRENT TAKES YOU BACK'); if (W.st !== 'far' && W.st !== 'pass') { W.st = 'come'; W.T = 0; spoutOn = false; } }
        } else breath = D.breath;

        // ---- plankton: struck, it flashes, and lights what is near for a while
        for (const b of bugs) {
          if (!b.plank) continue;
          if (b.was !== false && !b.alive) { lights.push({ x: b.dx ?? b.x, y: b.dy ?? b.y, t: 0 }); if (fx) { fx.ring(b.x, b.y, CYAN, 260); fx.burst(b.x, b.y, 22, [CYAN, PALE, VIO], 300); fx.sfx('rebound', 900); } if (b.drop && m.state === 'air') b.hold = 0.6; }
          if (b.hold > 0) { b.hold -= dt; if (m.state === 'air') { m.vel.x = clamp(m.vel.x, -40, 40); m.vel.y = max(m.vel.y, 120); } else b.hold = 0; }
          if (b.drop && b.alive) { b.x = b.hx; b.y = b.hy; b.vx = b.vy = 0; }
          b.was = b.alive;
        }
        for (let i = lights.length - 1; i >= 0; i--) if ((lights[i].t += dt) > 9) lights.splice(i, 1);
        // ---- the shoal turns
        for (let i = 0; i < shoal.length; i++) { const p = shoalAt(i, clk); shoal[i].hx = p[0]; shoal[i].hy = p[1]; }

        // ---- the anglerfish
        {
          const A = ang, dl = hypot(x - LURE.x, y - LURE.y), front = x > CAVE.x0 - 10 && x < 5565 && y > CAVE.top - 10 && y < CAVE.y + 14;
          A.T += dt;
          if (A.st === 'lit') { if (alive && !drift && (dl < ANG.near || front)) { A.st = 'warn'; A.T = 0; if (fx) { fx.sfx('snarl'); fx.shake(4); } } else if (A.T > ANG.lit) { A.st = 'dark'; A.T = 0; } }
          else if (A.st === 'warn') {
            if (A.T > ANG.warn) {
              A.st = 'snap'; A.T = 0;
              if (fx) { fx.sfx('chomp'); fx.shake(9); }
              if (alive && !drift && (dl < ANG.bite || front)) { A.bites++; m.die('angler'); }
            }
          } else if (A.st === 'snap') { if (A.T > 0.5) { A.st = 'dark'; A.T = 0; } }
          else if (A.T > ANG.dark) { A.st = 'lit'; A.T = 0; }
          const wantJaw = A.st === 'warn' ? 1 : A.st === 'snap' ? max(0, 1 - A.T * 5) : 0, wantOut = A.st === 'snap' ? sin(min(1, A.T / 0.35) * PI) : A.st === 'warn' ? -0.12 : 0;
          A.jaw += (wantJaw - A.jaw) * min(1, dt * 14); A.out += (wantOut - A.out) * min(1, dt * 22);
        }
        // ---- the one in the shelf's crack: lit until something comes near
        {
          const A = hang, dl = hypot(x - HANG.lx, y - HANG.ly), jaws = abs(x - HF.x) < 120 && y < roofY(clamp(x, RX0, RX1)) + 190 && y > HF.y - 40;
          A.T += dt;
          if (A.st === 'lit') { if (alive && !drift && (dl < ANG.near || jaws)) { A.st = 'warn'; A.T = 0; if (fx) { fx.sfx('snarl'); fx.shake(4); } } }
          else if (A.st === 'warn') { if (A.T > ANG.warn) { A.st = 'snap'; A.T = 0; if (fx) { fx.sfx('chomp'); fx.shake(9); } if (alive && !drift && (dl < ANG.bite || jaws)) { A.bites++; m.die('angler'); } } }
          else if (A.st === 'snap') { if (A.T > 0.5) { A.st = 'dark'; A.T = 0; } }
          else if (A.T > ANG.dark) { A.st = 'lit'; A.T = 0; }
          const wantJaw = A.st === 'warn' ? 1 : A.st === 'snap' ? max(0, 1 - A.T * 5) : 0, wantOut = A.st === 'snap' ? sin(min(1, A.T / 0.35) * PI) : A.st === 'warn' ? -0.12 : 0;
          A.jaw += (wantJaw - A.jaw) * min(1, dt * 14); A.out += (wantOut - A.out) * min(1, dt * 22);
        }

        // ---- a seep: warm water runs up the slab's face, and takes a body that is not diving up it, over the top
        // (pressed against the face, a floating body hung there till its air ran out)
        if (alive && !drift && air && x > 5040 && x < 5124 && y > -1300 && y < -870 && !diving) { if (y > -980) m.vel.x = min(m.vel.x, -30); m.vel.y = min(m.vel.y, -230); }
        // ---- the wreck's doors: shut, their light will not let you through
        if (alive && !drift && y > -DOORH - 12 && y < 16 && !beatOpen(clk)) for (const dx of DOORS) {
          if (abs(x - dx) > 16) continue;
          const side = prevX < dx ? -1 : 1;
          free(m); m.pos.x = dx + side * 30; m.vel.x = side * 170; m.vel.y = min(m.vel.y, -40);
          if (fx) { fx.sfx('knock'); fx.ring(dx, y, PINK, 60); }
        }
        prevX = m.pos.x;

        // ---- the whale
        const px = W.x, py = W.y;
        W.T += dt;
        if (wasDead && alive && (W.st === 'rise' || W.st === 'breach')) { W.st = 'come'; W.T = 0; }
        wasDead = !alive;
        /* Where it wants to be: under the rim's end; or, with you out in the open water past
           the rim and not on it, coming up under you (it does not leave anyone out there) */
        const loose = alive && !drift && inW && x > 8470 && y < 300 && !riding;
        const tx = loose ? clamp(x + 70, WX0, WXMAX) : WX0, ty = loose ? clamp(y + 150, BY + 900, WY0) : WY0;
        W.cx += (tx - W.cx) * min(1, dt * 1.6); W.cy += (ty - W.cy) * min(1, dt * 1.6);
        if (W.st === 'far') { W.x = WX0; W.y = 6000; W.a = 0; W.cx = WX0; W.cy = WY0; if (alive && x > 7000) { W.st = 'pass'; W.T = 0; if (fx) fx.sfx('whistle'); } }   // (from the wreck's middle: it is under the rim by the time anyone gets there)
        else if (W.st === 'pass') { if (W.T > 2.2) { W.st = 'come'; W.T = 0; } }
        else if (W.st === 'come' || W.st === 'wait') {
          if (W.st === 'come') { const k = smooth(W.T / 2); W.x = lerp(WX0, W.cx, k); W.y = lerp(560, W.cy, k); W.a = -0.1 * sin(k * PI); W.off = 0; spoutOn = false; if (W.T > 2) { W.st = 'wait'; W.T = 0; W.call = 0; if (fx && x > 7600) fx.sfx('whistle'); } }
          else { W.x = W.cx; W.y = W.cy + 5 * sin(clk * 0.8); W.a = 0.012 * sin(clk * 0.6); }
          // stood on (or just over its back, between hops), it goes
          const [lx, ly] = wLocal(x, y), over = alive && !drift && lx > -WHALF && lx < WHALF && ly > -170 && ly < 0 && (W.st === 'wait' || W.T > 1.4);
          W.on = riding || over ? W.on + dt : max(0, W.on - dt);
          // and it calls, while it waits for you
          if (W.st === 'wait' && fx && (W.call -= dt) <= 0 && x > 7600) { W.call = 4.5; fx.sfx('whistle'); fx.ring(W.x - 100, W.y - 40, CYAN, 220); }
          if (W.on > 0.45) { W.st = 'rise'; W.T = 0; W.off = 0; W.sx = W.x; W.sy = W.y; W.ta = max(7, TA * hypot(BX - W.x, W.y - BY) / hypot(WDX, WDY)); layFish(W.sx, W.sy, true); for (const S of STING) { S.armed = !S.spent; S.said = false; } if (fx) { fx.sfx('roar'); fx.shake(6); fx.text(x, y - 110, 'HOLD ON', '#bfe8ff', 26); } }
        } else if (W.st === 'rise') {
          const u = wU(W.T, W.ta), dx = BX - W.sx, dy = W.sy - BY, a1 = atan2(-dy * 1.5 * sqrt(u), dx);
          W.x = W.sx + dx * u; W.y = W.sy - dy * pow(u, 1.5) + 5 * sin(clk * 0.8) * (1 - smooth(W.T)); W.a = a1;
          if (fx && Math.random() < dt * (1 + 4 * u)) fx.shake(1 + 3 * u);
          if (W.T >= W.ta) { W.st = 'breach'; W.T = 0; W.bx = W.x; W.by = W.y; W.ba = W.a; W.bvx = W.vx; W.bvy = W.vy; breachFx = 0.001; if (fx) { fx.sfx('boom', 0.9); fx.sfx('splash'); fx.shake(16); for (let k = -4; k <= 4; k++) fx.splash(W.x + k * 50, SEA); } }
        } else if (W.st === 'breach') {
          const T = W.T, bx = W.bx + W.bvx * T, by = W.by + W.bvy * T + 700 * T * T, ba = W.ba * (1 - 0.92 * smooth(T / 1.3)), k = smooth((T - 1.0) / 1.1);
          W.x = lerp(bx, SPX - 350, k); W.y = lerp(by, SEA + 16, k); W.a = lerp(ba, -0.06, k);
          if (T > 1.05 && T - dt <= 1.05 && fx) { fx.sfx('boom', 0.7); fx.sfx('splash'); fx.shake(12); for (let k2 = -5; k2 <= 5; k2++) fx.splash(W.x + k2 * 70, SEA); }
          if (T > 1.6 && !spoutOn) { spoutOn = true; spoutT = 0; if (fx) fx.sfx('geyser'); }
          if (T > 2.1) { W.st = 'spout'; W.T = 0; W.landed = 0; }
        } else if (W.st === 'spout') {
          W.x = SPX - 350; W.y = SEA + 16 + 4 * sin(clk * 0.9); W.a = -0.06 + 0.01 * sin(clk * 0.7); spoutOn = true;
          W.landed = alive && m.state === 'ground' && y < STACK + 10 && x > STX ? W.landed + dt : W.landed;
          if (W.landed > 0.4) { W.st = 'look'; W.T = 0; }
        } else if (W.st === 'look') {
          // it stands up out of the sea by the rock, to see what it carried
          const k = smooth(W.T / 1.7);
          W.x = lerp(SPX - 350, 10850, k); W.y = lerp(SEA + 16, SEA + 215, k) + 7 * sin(clk * 1.1) * k; W.a = lerp(-0.06, -1.4, k) + 0.02 * sin(clk * 0.8) * k;
          if (W.T > 0.5) spoutOn = false;
          if (W.T > 5.6) { W.st = 'gone'; W.T = 0; if (fx) fx.sfx('whistle'); }
          else if (alive && inW && x > 10300 && y < SEA + 700 && W.T > 1) { W.st = 'spout'; W.T = 0; W.landed = 0; }
        } else if (W.st === 'gone') {
          W.x = 10850; W.y = SEA + 215 + 1000 * smooth(W.T / 3.6) + (W.T > 3.6 ? (W.T - 3.6) * 400 : 0); W.a = -1.4 - 0.12 * smooth(W.T / 3); spoutOn = false;
          // (it does not leave anyone in the sea under the stack)
          if (alive && inW && x > 10300 && y < SEA + 700 && W.T > 1.5) { W.st = 'spout'; W.T = 0; W.landed = 0; }
        }
        W.vx = (W.x - px) / dt; W.vy = (W.y - py) / dt;
        if (abs(W.vx) > 3000 || abs(W.vy) > 3000) { W.vx = 0; W.vy = 0; }
        if (spoutOn) spoutT += dt;
        if (breachFx > 0) breachFx += dt; if (breachFx > 3) breachFx = 0;
        // on its way up: the water over its back goes with it (a jump comes down on it again);
        // lose it, and the current takes you back to the rim
        const jp = !!inp && !!inp.jump && !jumpWas; jumpWas = !!inp && !!inp.jump; hop = max(0, hop - dt);
        if (W.st === 'rise' && alive && !drift) {
          const [lx, ly] = wLocal(x, y), near = lx > -WHALF - 90 && lx < WHALF + 300 && ly > -440 && ly < 170;
          // stung off it, only swimming straight back to it takes you back on
          const toward = !!inp && stungT > 0 ? (inp.stick.x * (W.x - x) + inp.stick.y * (W.y - y)) / (hypot(W.x - x, W.y - y) || 1) > 0.65 : true;
          // a jump off its back is a hop: up off it in the water it carries, and down on it again (over what drags down its back)
          if (jp && hop <= 0 && near && stungT <= 0) hop = HOP;
          if (riding && hop <= 0) W.off = 0;
          else if (near && (air || riding) && toward) {
            // (the water over its back goes with it: you are held to it, where along it you are)
            if (riding) free(m);
            const tx = clamp(lx, -380, 380), up = hop > 0 ? 220 * sin(PI * (1 - hop / HOP)) : 0, g = WT(tx, wBack(tx) - 30 - up), k = min(1, 9 * dt); W.off = 0;
            m.pos.x += (g[0] - x) * k; m.pos.y += (g[1] - y) * k; m.vel.x = W.vx; m.vel.y = W.vy;
          }
          else if ((W.off += dt) > 1.6) { lastVent = dockVent; startDrift(m, fx, 'THE CURRENT TAKES YOU BACK'); W.st = 'come'; W.T = 0; }
        }
        // the stingers: in high over its head, then dragged down its back
        stungT = max(0, stungT - dt);
        for (const S of STING) {
          const b = S.b, tt = W.st === 'rise' ? W.T - S.f * W.ta : -9;
          if (S.on && !b.alive) { S.on = false; S.armed = false; }   // struck: it is gone
          if (!S.armed || tt < -1.1 || tt > 1.0) { if (S.on) { b.alive = false; b.respawnT = 1e9; S.on = false; } if (tt > 1.0) S.armed = false; b.tent = null; continue; }
          if (!S.on) { b.alive = true; b.respawnT = 0; S.on = true; }
          const sw = clamp(tt / 0.9, 0, 1), lx = S.lx = tt < 0 ? lerp(1000, 600, (tt + 1.1) / 1.1) : lerp(600, -620, sw), ly = S.ly = (S.tall ? -150 : 0) + (tt < 0 ? lerp(-360, -175, (tt + 1.1) / 1.1) : -175);
          if (S.tall && !S.said && tt > -0.9 && fx) { S.said = true; const [qx, qy] = WT(lx, ly); fx.text(qx, qy - 70, 'TOO LONG TO HOP · STRIKE IT', PINK, 18); }
          const [bx, by] = WT(lx, ly); b.x = b.hx = bx; b.y = b.hy = by; b.vx = W.vx; b.vy = W.vy; b.warm = tt < 0 ? 0.5 + 0.5 * sin(tt * 20) ** 2 : 1;
          // its tentacles: from the bell down to the back, dragged behind it
          const tent = b.tent || (b.tent = []); tent.length = 0;
          for (let i = 1; i <= 6; i++) { const u = i / 6, tlx = lx + 26 * u * (tt < 0 ? 0.3 : 1), tly = lerp(ly + 10, wBack(clamp(tlx, -WHALF, WHALF)) - 2, u); tent.push(WT(tlx, tly)); }
          if (tt >= 0 && alive && !drift && stungT <= 0) {
            const [rx, ry] = wLocal(x, y);
            if (abs(rx - lx) < 46 && ry > ly + (S.tall ? 60 : 40) && ry < 60 && (riding || air)) {
              stungT = 1.4; free(m); hop = 0; S.spent = true; S.armed = false;
              const c = cos(W.a), s2 = sin(W.a); m.vel.x = W.vx * 0.6 - 300 * c - 140 * s2; m.vel.y = W.vy * 0.6 - 300 * s2 + 140 * c;
              if (fx) { fx.sfx('snarl'); fx.shake(6); fx.ring(x, y, PINK, 120); fx.burst(x, y, 24, [PINK, '#ffffff'], 320); fx.text(x, y - 100, 'STUNG', PINK, 22); }
            }
          }
        }
        // the breach: thrown clear
        if (W.st === 'breach' && W.T > 0.12 && W.T < 0.5 && alive && !thrown && !drift) {
          const [lx, ly] = wLocal(x, y);
          if (riding || (air && lx > -WHALF - 90 && lx < WHALF + 300 && ly > -440 && ly < 170)) {
            free(m); thrown = true; this.gravity = 0.5;
            m.pos.y -= 6; m.vel.x = clamp((SPX - 10 - m.pos.x) / 1.8, 120, 520); m.vel.y = -1150;
            if (fx) { fx.sfx('rebound', 1200); fx.ring(m.pos.x, m.pos.y, PALE, 200); fx.burst(m.pos.x, m.pos.y, 40, [PALE, CYAN, SILVER], 520); }
          }
        }
        // in the spout, pressed against the stack's face under its lip: it lifts you clear of the lip
        if (spoutOn && alive && !drift && air && x > STX - 70 && y > STACK - 40 && y < STACK + 160) { m.pos.x = min(m.pos.x, STX - 46); m.vel.y = min(m.vel.y, -460); }
        // missed it altogether: it went up without you
        if (W.st === 'spout' && alive && !drift && inW && x < 10200 && x > 8460 && y > SEA + 1000) { lastVent = dockVent; startDrift(m, fx, 'THE CURRENT TAKES YOU BACK'); W.st = 'come'; W.T = 0; spoutOn = false; }
        W.k += ((W.st === 'far' || W.st === 'pass' ? 0 : 1) - W.k) * min(1, dt * 2);
        W.look += (clamp((x - (W.x + 320)) / 300, -1, 1) - W.look) * min(1, dt * 3);
      },

      // ---------------------------------------------------------------- its own drawing
      drawSky(R, G, Wd, Ht) { this.drawSea(R, G, Wd, Ht); drawCoastSky(R, Wd, Ht); },
      drawSea(R, G, Wd, Ht) {
        const { ctx } = R, z = R.z, t = R.t, ys = Ht / 2 + (SEA - R.cam.y) * z;
        R.dawn = 0.35; seaSeen = ys > -20;
        if (ys >= Ht) return;
        const y0 = max(0, ys), wy = sy => R.cam.y + (sy - Ht / 2) / z;
        const g = ctx.createLinearGradient(0, y0, 0, Ht);
        for (const u of [0, 0.33, 0.66, 1]) g.addColorStop(u, seaCol(wy(y0 + (Ht - y0) * u)));
        ctx.fillStyle = g; ctx.fillRect(0, y0, Wd, Ht - y0);
        // moonlight, coming down through it in shafts
        const depth = wy(Ht / 2) - SEA, sh = (1 - ss(500, 1900, depth)) * (1 - under(R.cam.x));
        if (sh > 0.02) {
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 7; i++) {
            const x = ((hash(i) * 1.5 * Wd - R.cam.x * z * 0.12 + 30 * sin(t * 0.3 + i)) % (Wd * 1.5) + Wd * 1.5) % (Wd * 1.5) - Wd * 0.25, w = Wd * (0.03 + 0.05 * hash(i + 9)), len = (900 + 700 * hash(i + 4)) * z;
            ctx.fillStyle = `rgba(120,200,255,${0.035 * sh * (0.6 + 0.4 * sin(t * 0.5 + i * 1.7))})`;
            ctx.beginPath(); ctx.moveTo(x, ys); ctx.lineTo(x + w, ys); ctx.lineTo(x + w * 2.4 - Wd * 0.1, ys + len); ctx.lineTo(x - w * 0.6 - Wd * 0.1, ys + len); ctx.closePath(); ctx.fill();
          }
          ctx.globalCompositeOperation = 'source-over';
        }
        // far kelp and spires, standing on the sea floor behind it all
        for (let L = 0; L < 2; L++) {
          const par = [0.3, 0.55][L], sp = [230, 310][L], p = new Path2D(), half = Wd / 2 / z / par, c0 = R.cam.x * par;
          for (let i = floor((c0 - half * par) / sp) - 1; i <= (c0 + half * par) / sp + 1; i++) {
            const X = i * sp + sp * hash(i * 3.3 + L * 17), sx = Wd / 2 + (X - c0) * z, wx = R.cam.x + (sx - Wd / 2) / z;
            if (wx < 1250 || wx > 8500) continue;
            const fy = floorY(wx), h = (220 + 560 * hash(i * 1.7 + L * 5)) * (0.6 + 0.4 * L), by = Ht / 2 + (fy - R.cam.y) * z + 20;
            if (by < y0 - 10 || by - h * z > Ht) continue;
            const top = max(SEA + 30, fy - h), ty = Ht / 2 + (top - R.cam.y) * z;
            p.moveTo(sx, by);
            if (hash(i * 9.1 + L) < 0.72) { const sw = 22 * z * sin(t * 0.5 + i); p.bezierCurveTo(sx + sw, by - (by - ty) * 0.35, sx - sw, by - (by - ty) * 0.7, sx + sw * 0.6, ty); }
            else { p.lineTo(sx - 26 * z, ty + (by - ty) * 0.45); p.lineTo(sx + 8 * z, ty + (by - ty) * 0.5); p.lineTo(sx + 30 * z, by); }
          }
          ctx.strokeStyle = L ? 'rgba(40,150,150,0.2)' : 'rgba(30,110,130,0.14)'; ctx.lineWidth = (L ? 7 : 5) * z; ctx.stroke(p);
        }
      },

      drawBack(R, G, v) {
        drawCoastBack(R, v, coast);
        const { ctx } = R, t = R.t, see = (x0, x1) => x1 > v.x0 && x0 < v.x1;
        // ---- the other mantis, on a skerry out in the sea, by a flower
        if (see(700, 1250) && v.y0 < SHORE) {
          const sx = 960, sy = -2772;
          const rock = poly([[790, SEA + 4], [826, -2690], [880, -2752], [940, -2772], [1010, -2768], [1058, -2726], [1100, -2660], [1130, SEA + 4]]);
          ctx.fillStyle = '#060d1e'; ctx.fill(rock);
          const rim = new Path2D(); line(rim, [[826, -2690], [880, -2752], [940, -2772], [1010, -2768], [1058, -2726], [1100, -2660]]); rim.moveTo(940, -2772); rim.lineTo(962, -2660); rim.moveTo(1058, -2726); rim.lineTo(1030, -2640);
          glow(ctx, rim, '#6f8fe0', '#dfe6ff', 1, 0.42);
          const T = other.t, seen = T >= 0, open = !seen ? 1 : 1 - smooth((T - 4.2) / 1.2), go = seen ? smooth((T - 2.2) / 1.8) : 0;
          drawFlower(ctx, sx + 34, sy - 40, 13, open, t, open > 0.02 ? 1 : 0);
          const look = !seen ? 1 : T < 0.6 ? 1 - 2 * smooth(T / 0.6) : -1 + 2 * smooth((T - 1.6) / 0.6);
          drawOther(ctx, sx - 34 + 60 * go, sy - 26 * go, 0.8 * (1 - 0.75 * go), look, smooth((T - 3.1) / 0.9));
        }
        // ---- kelp from the canopy down to each hanging frond
        if (see(2600, 3550)) {
          const p = new Path2D();
          for (const f of fronds) { p.moveTo(f.x + 10, SEA); p.bezierCurveTo(f.x - 16 + 10 * sin(t * 0.6 + f.x), lerp(SEA, f.y, 0.4), f.x + 14, lerp(SEA, f.y, 0.75), f.x, f.y); for (let k = 1; k < 5; k++) { const yy = lerp(SEA, f.y, k / 5), xx = f.x + 6 * sin(k * 2.1 + f.x); p.moveTo(xx, yy); p.lineTo(xx + (k % 2 ? 26 : -26), yy - 16); } }
          glow(ctx, p, '#2fbf90', '#c8ffe8', 1.3, 0.5);
          ctx.fillStyle = '#0d3a30'; for (const f of fronds) { ctx.beginPath(); ctx.arc(f.x, f.y, 8, 0, PI * 2); ctx.fill(); }
        }
        // ---- the trench's far wall: the rock the cave is in; the cave's dark; the petal behind the fish
        if (see(5080, 6060) && v.y1 > -1300 && v.y0 < -400) {
          ctx.fillStyle = '#020309'; ctx.fill(poly(HOLLOW));
          const s = secrets[1];
          if (!s.found) drawFlower(ctx, s.x, s.y - 26 + 4 * sin(t * 1.8), 12, 1, t, 1, 0);
          // bones of what came for the other flower
          const b = new Path2D(); for (let i = 0; i < 5; i++) { const bx = 5600 + i * 22; b.moveTo(bx, CAVE.y - 4); b.quadraticCurveTo(bx + 8, CAVE.y - 30 - 6 * (i % 2), bx + 20, CAVE.y - 6); } glow(ctx, b, '#8f86b8', '#e8e4ff', 1, 0.4);
        }
        // ---- the wreck
        if (see(6100, 8560) && v.y0 < 120) wreck(R, v, t);
        // ---- the whale going over, before it comes
        if (W.st === 'pass') {
          const u = W.T / 2.8, cx = lerp(10700, 8500, u), cy = -720 + 40 * sin(u * 5);
          ctx.save(); ctx.globalAlpha = 0.5 * sin(u * PI) ** 0.6;
          const out = WLX.map(lx => [lx, wBack(lx)]); out.push([505, 58], [520, 112], [478, 172], [330, 236], [120, 264], [-120, 234], [-320, 152], [-450, 64], [-528, 44], [-612, 122], [-644, 62], [-590, 30], [-646, -8], [-618, -72], [-524, 10]);
          const sh = poly(out.map(([lx, ly]) => [cx - lx * 1.25, cy + ly * 1.25]));
          ctx.fillStyle = '#01040a'; ctx.fill(sh); ctx.strokeStyle = 'rgba(95,180,255,0.6)'; ctx.lineWidth = 2.5; ctx.stroke(sh);
          ctx.restore();
        }
        // ---- the whale
        if (W.k > 0.02 && W.y < 3000 && see(W.x - 700, W.x + 600) && W.y - 700 < v.y1 && W.y + 700 > v.y0) whaleArt(ctx, WT, t, W.k, W.st === 'look' ? -0.6 : W.look, W.st !== 'rise' && W.st !== 'breach');
        // ---- the stack's own rock, behind its top: stone going down into the sea
        if (see(STX - 40, 11900)) {
          const f = new Path2D();
          for (let i = 0; i < 9; i++) { const yy = STACK + 70 + i * 120; f.moveTo(STX, yy); f.lineTo(STX + 60 + 60 * hash(i), yy + 40 + 50 * hash(i + 3)); f.lineTo(STX + 200 + 120 * hash(i + 7), yy + 30); }
          glow(ctx, f, '#6f6fb8', '#dcd8ff', 1, 0.3);
        }
      },

      drawMid(R, G, v) {
        drawCoastMid(R, v, coast);
        const { ctx } = R, t = R.t, see = (x0, x1) => x1 > v.x0 && x0 < v.x1;
        // ---- vents: a mound, a lit throat, bubbles going up
        ctx.lineWidth = 1.3;
        for (const q of vents) {
          if (q.pocket || !see(q.x - 120, q.x + 120) || q.y < v.y0 - 60 || q.y - 400 > v.y1) continue;
          const mound = poly([[q.x - 40, q.y + 3], [q.x - 22, q.y - 14], [q.x - 8, q.y - 20], [q.x + 8, q.y - 20], [q.x + 22, q.y - 14], [q.x + 40, q.y + 3]]);
          ctx.fillStyle = '#0a0c20'; ctx.fill(mound); glow(ctx, mound, CYAN, PALE, 1.1, 0.8);
          ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(95,242,255,0.10)'; ctx.beginPath(); ctx.ellipse(q.x, q.y - 150, 60, 190, 0, 0, PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(200,250,255,0.75)'; ctx.beginPath();
          for (let i = 0; i < 16; i++) { const u = (t * (0.35 + 0.25 * hash(i + q.x)) + hash(i * 3 + q.x)) % 1, bx = q.x + (hash(i * 7 + q.x) - 0.5) * (30 + 90 * u) + 8 * sin(t * 3 + i), by = q.y - 20 - 310 * u, r = 2 + 5 * hash(i * 5) * (0.5 + u); ctx.moveTo(bx + r, by); ctx.arc(bx, by, r, 0, PI * 2); }
          ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
        }
        // ---- the wreck's air pockets: a silver lens caught under the rib, its underside a surface that trembles
        for (const q of vents) {
          if (!q.pocket || !see(q.x - 100, q.x + 100) || q.y < v.y0 - 100 || q.y > v.y1 + 20) continue;
          const lens = new Path2D(), surf = new Path2D(), d = 34 + 3 * sin(t * 2 + q.x);
          lens.moveTo(q.x - 64, q.y + 2); for (let i = 0; i <= 16; i++) { const u = i / 16, xx = q.x - 64 + 128 * u, yy = q.y + 2 + d * sin(u * PI) ** 0.7 + 2 * sin(t * 5 + u * 9); (i ? surf.lineTo(xx, yy) : surf.moveTo(xx, yy)); lens.lineTo(xx, yy); } lens.closePath();
          ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(190,240,255,0.16)'; ctx.fill(lens); ctx.globalCompositeOperation = 'source-over';
          glow(ctx, surf, '#bff4ff', '#ffffff', 1.4, 0.85);
          // a few bubbles going up into it
          ctx.strokeStyle = 'rgba(210,248,255,0.7)'; ctx.lineWidth = 1.1; ctx.beginPath();
          for (let i = 0; i < 5; i++) { const u = (t * (0.5 + 0.3 * hash(i + q.x)) + hash(i * 3 + q.x)) % 1, bx = q.x + (hash(i * 7 + q.x) - 0.5) * 70, by = q.y + d + 110 - 110 * u, r = 1.6 + 2 * hash(i * 5); ctx.moveTo(bx + r, by); ctx.arc(bx, by, r, 0, PI * 2); }
          ctx.stroke();
        }
        // ---- the seep up the slab's face
        if (see(5000, 5160) && v.y1 > -1300 && v.y0 < -880) {
          ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(200,250,255,0.6)'; ctx.lineWidth = 1.1; ctx.beginPath();
          for (let i = 0; i < 14; i++) { const u = (t * (0.4 + 0.3 * hash(i + 51)) + hash(i * 3 + 51)) % 1, bx = 5100 + (hash(i * 7) - 0.5) * 30 + 5 * sin(t * 3 + i), by = -890 - 380 * u, r = 1.5 + 2.5 * hash(i * 5); ctx.moveTo(bx + r, by); ctx.arc(bx, by, r, 0, PI * 2); }
          ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
        }
        // ---- the current: streaks running down its core
        if (see(CUR[0][0], CUR[CUR.length - 1][0])) {
          ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(150,240,255,0.5)'; ctx.lineWidth = 1.6; ctx.beginPath();
          const L = CUR[CUR.length - 1][0] - CUR[0][0];
          for (let i = 0; i < 46; i++) {
            const x = CUR[0][0] + ((hash(i) * L + t * (300 + 120 * hash(i + 5))) % L); if (x < v.x0 - 60 || x > v.x1 + 60) continue;
            const c = curAt(x), y = c.y + (hash(i + 20) - 0.5) * 2 * CURW * 0.9, len = 30 + 40 * hash(i + 3);
            ctx.moveTo(x, y); ctx.lineTo(x + len, y + len * c.s);
          }
          ctx.stroke();
          ctx.strokeStyle = 'rgba(95,242,255,0.05)'; ctx.lineWidth = CURW * 2; ctx.lineCap = 'butt'; ctx.beginPath(); line(ctx, CUR); ctx.stroke(); ctx.lineCap = 'round';
          ctx.globalCompositeOperation = 'source-over';
        }
        // ---- the wreck's doors: light across the keel; bright is shut
        if (see(DOORS[0] - 60, DOORS[2] + 60) && v.y1 > -DOORH - 80) {
          const c = ((clk % BEAT) + BEAT) % BEAT, open = c < OPEN, k = open ? 0.1 + 0.25 * ss(OPEN - 0.6, OPEN, c) * (0.5 + 0.5 * sin(t * 30)) : 1;
          for (const dx of DOORS) {
            const fr = new Path2D(); line(fr, [[dx - 26, 0], [dx - 30, -DOORH + 30], [dx - 12, -DOORH], [dx + 12, -DOORH], [dx + 30, -DOORH + 30], [dx + 26, 0]]);
            glow(ctx, fr, VIO, '#ffffff', 1.4, 0.8);
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = `rgba(255,110,225,${0.2 * k})`; ctx.fillRect(dx - 24, -DOORH + 6, 48, DOORH - 6);
            ctx.strokeStyle = `rgba(255,150,235,${0.85 * k})`; ctx.lineWidth = 2; ctx.beginPath();
            for (let i = 0; i < 5; i++) { const xx = dx - 16 + i * 8; ctx.moveTo(xx, -4); for (let yy = -4; yy > -DOORH + 8; yy -= 22) ctx.lineTo(xx + 4 * sin(yy * 0.2 + t * 9 + i), yy); }
            ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
          }
        }
        // ---- the anglerfish, and its lure
        if (see(4950, 5700) && v.y1 > -980 && v.y0 < -480) angler(R, t);
      },

      drawFront(R, G, v) {
        drawCoastFront(R, v, coast);
        const { ctx } = R, t = R.t, m = G.mantis, see = (x0, x1) => x1 > v.x0 && x0 < v.x1;
        // ---- the spout
        if (spoutOn && see(SPX - 200, SPX + 200)) {
          const up = smooth(spoutT / 0.5), top = lerp(SEA, SPTOP + 40, up);
          ctx.globalCompositeOperation = 'lighter';
          // (a column of spray with soft sides and a head that thins out: not a box)
          const sg = ctx.createLinearGradient(SPX - SPW, 0, SPX + SPW, 0); sg.addColorStop(0, 'rgba(190,235,255,0)'); sg.addColorStop(0.3, 'rgba(190,235,255,0.07)'); sg.addColorStop(0.5, 'rgba(210,242,255,0.13)'); sg.addColorStop(0.7, 'rgba(190,235,255,0.07)'); sg.addColorStop(1, 'rgba(190,235,255,0)');
          ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(SPX - SPW * 0.7, SEA); ctx.quadraticCurveTo(SPX - SPW * 0.9, (SEA + top) / 2, SPX - SPW * 0.5, top + 60); ctx.quadraticCurveTo(SPX, top - 30, SPX + SPW * 0.5, top + 60); ctx.quadraticCurveTo(SPX + SPW * 0.9, (SEA + top) / 2, SPX + SPW * 0.7, SEA); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(220,245,255,0.6)'; ctx.lineWidth = 2; ctx.beginPath();
          for (let i = 0; i < 40; i++) { const u = (t * (1.1 + 0.8 * hash(i)) + hash(i + 7)) % 1, xx = SPX + (hash(i * 3) - 0.5) * SPW * 1.5 * (0.5 + 0.7 * u), yy = lerp(SEA, top, u); ctx.moveTo(xx, yy); ctx.lineTo(xx + 3 * sin(i), yy + 40 + 30 * hash(i + 2)); }
          // its head: it falls outward, toward the rock
          for (let i = 0; i < 18; i++) { const u = (t * 0.9 + hash(i + 30)) % 1, a = -PI / 2 + (hash(i * 5) - 0.35) * 2.2, r = 130 * u; const xx = SPX + cos(a) * r * 1.3, yy = top + sin(a) * r + 120 * u * u; ctx.moveTo(xx, yy); ctx.lineTo(xx + cos(a) * 14, yy + sin(a) * 14 + 10 * u); }
          ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
        }
        // ---- the breach: the sea it brings up with it
        if (breachFx > 0 && see(W.bx - 700, W.bx + 900)) {
          const k = 1 - breachFx / 3;
          ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(220,245,255,${0.7 * k})`; ctx.lineWidth = 2.4; ctx.beginPath();
          for (let i = 0; i < 60; i++) { const a = -PI / 2 + (hash(i) - 0.5) * 2.4, sp = 500 + 900 * hash(i + 3), T = breachFx - (i % 2 ? 1.05 : 0); if (T < 0) continue; const ox = (i % 2 ? W.bx + 300 : W.bx) + (hash(i + 8) - 0.5) * 420, xx = ox + cos(a) * sp * T, yy = SEA + sin(a) * sp * T + 900 * T * T; if (yy > SEA) continue; ctx.moveTo(xx, yy); ctx.lineTo(xx - cos(a) * 26, yy - sin(a) * 26 - 30 * T); }
          ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
        }
        // ---- the surface, from above and from below
        if (v.y0 < SEA + 60 && v.y1 > SEA - 60) {
          const p = new Path2D();
          for (const [a, b] of [[393, 963], [1183, 3392], [8452, STX]]) {
            const x0 = max(a, v.x0), x1 = min(b, v.x1); if (x1 <= x0) continue;
            p.moveTo(x0, SEA + 2 * sin(x0 * 0.021 + t * 1.3));
            for (let x = x0 + 30; x < x1 + 30; x += 30) { const xx = min(x, x1); p.lineTo(xx, SEA + 2.6 * sin(xx * 0.021 + t * 1.3) + 1.8 * sin(xx * 0.05 - t * 0.9)); }
          }
          glow(ctx, p, '#6fc8ff', '#ffffff', 1.3, 0.75);
          // the moon on it
          ctx.fillStyle = 'rgba(220,240,255,0.5)';
          for (let i = 0; i < 26; i++) { const x = v.x0 + ((hash(i) * 1400 + i * 53 - v.x0 * 0.4) % (v.x1 - v.x0) + (v.x1 - v.x0)) % (v.x1 - v.x0); if ((x > 963 && x < 1183) || x < 393 || x > STX || (x > 3300 && x < 8452)) continue; if (sin(t * 2 + i * 1.9) > 0.2) ctx.fillRect(x, SEA - 2, 10 + 16 * hash(i + 4), 1.6); }
        }
        // ---- the rock the cave is in: over the slab's box (the ground is drawn over the world's
        // middle layer, so this is in front), a mass with a mouth
        if (see(5080, 6060) && v.y1 > -1300 && v.y0 < -440) caveRock(R, t);
        // ---- the stack's summit, past where anyone goes: rock rising off the screen (not a line up the world's end)
        if (see(11860, 12400) && v.y0 < STACK + 100) {
          const sm = [[11880, STACK + 40], [11900, STACK - 80], [11960, STACK - 260], [11935, STACK - 420], [12010, STACK - 640], [11990, STACK - 900], [12060, STACK - 1400], [max(12400, v.x1 + 40), STACK - 1400], [max(12400, v.x1 + 40), max(STACK + 40, v.y1 + 40)], [11880, max(STACK + 40, v.y1 + 40)]];
          const body = poly(sm); ctx.fillStyle = '#060818'; ctx.fill(body);
          const ed = new Path2D(); line(ed, sm.slice(1, 7)); glow(ctx, ed, '#6f6fb8', '#dcd8ff', 1, 0.4);
          const st = new Path2D(); for (let i = 0; i < 7; i++) { const yy = STACK - 120 - i * 160; st.moveTo(11990 + 20 * hash(i), yy); st.lineTo(12200, yy - 30 - 30 * hash(i + 2)); } ctx.strokeStyle = 'rgba(170,140,255,0.12)'; ctx.lineWidth = 2; ctx.stroke(st);
        }
        // ---- the shelf: its underside, its face at the mouth, its top over the sea
        if (see(RX0 - 40, RX1 + 40)) shelf(R, v, t, false);
        // ---- the dark under it, and what lights it
        const cx = R.cam.x, cy = R.cam.y;
        const want = 0.96 * ss(3500, 3820, cx) * ss(-2350, -1900, cy) * (1 - 0.45 * ss(5900, 6400, cx)) * (1 - ss(8250, 8650, cx));
        veil += (want - veil) * 0.2;
        if (veil > 0.01) {
          const K = world.mask || (world.mask = (() => {
            const c = document.createElement('canvas'); c.width = 176; c.height = 100;
            const s = document.createElement('canvas'); s.width = s.height = 64; const g = s.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
            gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
            return { c, s, g: c.getContext('2d') };
          })());
          const g = K.g, kx = K.c.width / (v.x1 - v.x0), ky = K.c.height / (v.y1 - v.y0);
          g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, K.c.width, K.c.height); g.fillStyle = `rgba(1,2,8,${veil})`; g.fillRect(0, 0, K.c.width, K.c.height);
          g.globalCompositeOperation = 'destination-out';
          const lit = (x, y, r, a) => { if (x + r < v.x0 || x - r > v.x1 || y + r < v.y0 || y - r > v.y1) return; g.globalAlpha = min(1, a); g.drawImage(K.s, (x - r - v.x0) * kx, (y - r - v.y0) * ky, 2 * r * kx, 2 * r * ky); };
          if (m.state !== 'dead') lit(m.pos.x, m.pos.y, cx < 6000 ? 150 : 200, cx < 6000 ? 0.85 : 0.95);
          for (const l of lights) { const a = l.t < 0.25 ? 1 : 1 - smooth((l.t - 4) / 5); lit(l.x, l.y, 620 * (0.7 + 0.3 * min(1, l.t * 6)), a); lit(l.x, l.y, 330, a); }
          for (const b of bugs) { if (!b.alive) continue; if (b.type === 'jelly') lit(b.x, b.y, 150, 0.75); else if (b.plank) lit(b.x, b.y, 80, 0.8); }
          for (const q of vents) if (q.pocket) lit(q.x, q.y + 20, 150, 0.75); else lit(q.x, q.y - 120, 240, 0.7);
          if (hang.st !== 'dark') { lit(HANG.lx, HANG.ly, 170, 0.9); lit(HF.x, HF.y + 110, 120 + 140 * hang.jaw, 0.2 + 0.6 * hang.jaw); }
          if (ang.st !== 'dark') { lit(LURE.x, LURE.y, 170, 0.9); lit(FISH.x - 110, FISH.y + 20, 150 + 160 * ang.jaw, 0.25 + 0.6 * ang.jaw); }
          if (!secrets[1].found) lit(secrets[1].x, secrets[1].y - 26, 110, 0.7);
          const pulse = 0.55 + 0.45 * (beatOpen(clk) ? 1 : 0.2);
          lit(7200, -260, 1100, 0.8 * pulse); lit(6500, -100, 520, 0.5 * pulse); lit(8200, -330, 620, 0.6);
          if (W.k > 0.05) lit(W.x, W.y + 60, 760, 0.7 * W.k);
          ctx.imageSmoothingEnabled = true; ctx.drawImage(K.c, v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0);
        }
        // (the shelf's underside, and what grows on it, glow faintly through the dark: a ceiling you can see)
        if (see(RX0 - 40, RX1 + 40)) shelf(R, v, t, true);
        // ---- the false flower in the shelf (over the dark: its lure is a light)
        if (see(HF.x - 450, HF.x + 400) && v.y0 < HF.y + 400 && v.y1 > HF.y - 100) hanger(R, t);
        // ---- the breath: the bubble round you, and the ring that is how much is left
        if (m.state !== 'dead' && (wet(m.pos.x, m.pos.y) || drift)) {
          const f = clamp(breath / D.breath, 0, 1), low = breath < 7, r = 30 + 36 * f + (low ? 2.5 * sin(t * 16) : 1.2 * sin(t * 3)), mx = m.pos.x, my = m.pos.y;
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = low ? 'rgba(255,120,220,0.07)' : 'rgba(150,225,255,0.06)'; ctx.beginPath(); ctx.arc(mx, my, r, 0, PI * 2); ctx.fill();
          ctx.strokeStyle = low ? 'rgba(255,150,230,0.4)' : 'rgba(190,235,255,0.3)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(mx, my, r, 0, PI * 2); ctx.stroke();
          ctx.strokeStyle = low ? `rgba(255,110,220,${0.75 + 0.25 * sin(t * 16)})` : 'rgba(120,240,255,0.95)'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.arc(mx, my, r, -PI / 2, -PI / 2 + PI * 2 * f); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mx, my, r - 5, -2.4, -1.8); ctx.stroke();
          // what it loses: small ones, going up
          ctx.strokeStyle = 'rgba(210,245,255,0.6)'; ctx.lineWidth = 1.1; ctx.beginPath();
          const n = drift || W.st === 'rise' ? 12 : (mx > 3760 && mx < 6080) || (mx >= 6080 && mx < 8440 && my < -600) ? 9 : 4;   // (the trench takes it faster: more of it going)
          for (let i = 0; i < n; i++) { const u = (t * (0.7 + 0.5 * hash(i)) + hash(i + 3)) % 1, bx = mx + (hash(i * 5) - 0.5) * 50 + 6 * sin(t * 4 + i) - m.vel.x * 0.12 * u, by = my - r - 150 * u - m.vel.y * 0.1 * u, br = 1.5 + 3 * hash(i + 8); ctx.moveTo(bx + br, by); ctx.arc(bx, by, br, 0, PI * 2); }
          ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
        }
        // ---- what drifts in the sea: motes, slowly
        if (v.y1 > SEA && v.x1 > 0) {
          ctx.fillStyle = 'rgba(170,220,255,0.4)';
          const TW = 1500, TH = 1100;
          for (let i = 0; i < 70; i++) {
            let x = hash(i) * TW + 20 * sin(t * 0.4 + i), y = hash(i + 50) * TH + t * (8 + 14 * hash(i + 9));
            x = ((x - v.x0) % TW + TW) % TW + v.x0; y = ((y - v.y0) % TH + TH) % TH + v.y0;
            if (x > v.x1 || y > v.y1 || y < SEA + 10) continue;
            const s = 1 + 1.6 * hash(i * 3); ctx.fillRect(x, y, s, s);
          }
        }
      },
    };

    /* The wreck. A disc, canted, half in the sand, its skin gone from its ribs in places:
       the ribs are what you stand on. Its light still goes round its rim, and beats. */
    function wreck(R, v, t) {
      const { ctx } = R, c = ((clk % BEAT) + BEAT) % BEAT, open = c < OPEN, pulse = open ? 0.65 + 0.35 * sin(c / OPEN * PI) : 0.22;
      // its glow, in the water round it
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) { ctx.fillStyle = `rgba(150,110,255,${0.03 * pulse})`; ctx.beginPath(); ctx.ellipse(7250, -210, 1150 - i * 230, 430 - i * 80, 0, 0, PI * 2); ctx.fill(); }
      ctx.globalCompositeOperation = 'source-over';
      // the hull: the dome over the cabin, the canted rim going up to the right, the keel
      const dome = new Path2D(); dome.moveTo(6150, 6); dome.bezierCurveTo(6300, -140, 6700, -470, 7200, -476); dome.bezierCurveTo(7420, -474, 7560, -380, 7640, -250);
      const rim = new Path2D(); rim.moveTo(7350, 6); rim.bezierCurveTo(7700, -120, 8150, -330, 8452, -448); rim.lineTo(8462, -420); rim.bezierCurveTo(8200, -280, 7900, -100, 7700, 6);
      const skin = new Path2D(); skin.moveTo(6150, 6); skin.bezierCurveTo(6300, -140, 6700, -470, 7200, -476); skin.bezierCurveTo(7420, -474, 7560, -380, 7640, -250); skin.lineTo(7640, 6); skin.closePath();
      ctx.fillStyle = 'rgba(8,9,30,0.72)'; ctx.fill(skin); ctx.fillStyle = 'rgba(10,10,34,0.8)'; ctx.fill(rim);
      glow(ctx, dome, VIO, '#ffffff', 1.3, 0.55); glow(ctx, rim, VIO, '#ffffff', 1.3, 0.6);
      // ribs: from each ledge down to the keel
      const ribs = new Path2D();
      for (const [x0, x1, y] of [...RIBS, DOCK]) { for (const x of [x0 + 6, x1 - 6]) { ribs.moveTo(x, y + 4); ribs.quadraticCurveTo(x + (x < 7200 ? -50 : 50), y * 0.4, x + (x < 7200 ? -24 : 24), 4); } }
      glow(ctx, ribs, '#6a5cc8', '#d8d0ff', 1.1, 0.4);
      // the cabin: its back wall, five seats, far too narrow; one lamp still on
      ctx.fillStyle = 'rgba(16,12,44,0.92)'; ctx.fillRect(7046, -404, 308, 190);
      const seats = new Path2D();
      for (let i = 0; i < 5; i++) { const sx = 7090 + i * 56; line(seats, [[sx - 9, -219], [sx - 9, -268], [sx - 7, -356], [sx, -372], [sx + 7, -356], [sx + 9, -268], [sx + 9, -219]]); seats.moveTo(sx - 9, -268); seats.lineTo(sx + 9, -268); seats.moveTo(sx - 14, -282); seats.lineTo(sx - 14, -252); seats.moveTo(sx + 14, -282); seats.lineTo(sx + 14, -252); }
      glow(ctx, seats, '#ffcf7a', '#fff6d8', 1.2, 0.8);
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,200,120,${0.06 + 0.05 * pulse})`; ctx.beginPath(); ctx.ellipse(7200, -300, 170, 90, 0, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
      const port = new Path2D(); for (const px of [6860, 6960, 7440, 7530]) { port.moveTo(px + 15, -360 + (px > 7300 ? 40 : 0) + abs(px - 7200) * 0.16); port.arc(px, -360 + (px > 7300 ? 40 : 0) + abs(px - 7200) * 0.16, 15, 0, PI * 2); }
      glow(ctx, port, CYAN, '#ffffff', 1, 0.35 + 0.4 * pulse);
      // the lights on its rim: they go round, on its beat
      for (let i = 0; i < 16; i++) {
        const u = i / 15, x = lerp(7500, 8440, u), y = lerp(-70, -440, u ** 1.15) + 14, on = 0.25 + 0.75 * max(0, sin(clk * (2 * PI / BEAT) * 2 - i * 0.55)) * (open ? 1 : 0.4);
        ctx.fillStyle = `rgba(255,140,235,${on})`; ctx.beginPath(); ctx.arc(x, y, 4.2, 0, PI * 2); ctx.fill();
      }
      for (let i = 0; i < 12; i++) { const u = i / 11, x = lerp(6260, 7130, u), y = -20 - 440 * sin(u * PI / 2) ** 1.2 + 18, on = 0.2 + 0.8 * max(0, sin(clk * (2 * PI / BEAT) * 2 + i * 0.55)) * (open ? 1 : 0.4); ctx.fillStyle = `rgba(120,240,255,${on})`; ctx.beginPath(); ctx.arc(x, y, 3.6, 0, PI * 2); ctx.fill(); }
      // coral, grown over all of it: it has been here a long time
      const coral = new Path2D();
      for (let i = 0; i < 26; i++) {
        const x = 6180 + i * 88 + 40 * hash(i * 2.3), top = i < 12 ? -20 - 440 * sin(clamp((x - 6260) / 870, 0, 1) * PI / 2) ** 1.2 : x > 7500 ? lerp(-70, -440, clamp((x - 7500) / 940, 0, 1) ** 1.15) : 0, h = 22 + 34 * hash(i + 6);
        if (i % 3 === 1) continue;
        coral.moveTo(x, top); coral.lineTo(x - 5, top - h * 0.6); coral.lineTo(x - 14, top - h); coral.moveTo(x - 5, top - h * 0.6); coral.lineTo(x + 8, top - h * 1.1); coral.moveTo(x, top); coral.lineTo(x + 12, top - h * 0.5);
      }
      glow(ctx, coral, '#ff8ab0', '#ffe0ea', 1, 0.5);
    }

    /* The shelf. Black rock with the sea's light on its underside: barnacles and hanging
       weed along it, so its edge reads as a ceiling; over the sea, its top in moonlight. */
    function shelf(R, v, t, over) {
      const { ctx } = R, pts = ROOF;
      if (!over) {
        const body = new Path2D();
        body.moveTo(pts[0][0], pts[0][1]); for (const p of pts) body.lineTo(p[0], p[1]); for (const p of ISLE) body.lineTo(p[0], p[1]); body.closePath();
        ctx.fillStyle = '#010106'; ctx.fill(body);
        // strata in it, and cracks: rock, not water
        const st = new Path2D();
        for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; for (let k = 1; k <= 4; k++) { st.moveTo(x0 + 10, y0 - 52 * k - 16 * hash(i + k)); st.lineTo(x1 - 10, y1 - 52 * k - 16 * hash(i + k + 7)); } }
        for (let x = RX0 + 300; x < RX1 - 60; x += 260) { const y = roofY(x); st.moveTo(x, y - 30); st.lineTo(x + 40 * (hash(x) - 0.5), y - 150 - 90 * hash(x + 1)); }
        st.moveTo(RX1 - 20, -900); for (let y = -900; y > -2700; y -= 160) st.lineTo(RX1 - 30 - 50 * hash(y), y - 80);
        ctx.strokeStyle = 'rgba(170,140,255,0.15)'; ctx.lineWidth = 2; ctx.stroke(st);
        // over the sea: its top, in the moon
        if (v.y0 < SEA + 40) { const tp = new Path2D(); line(tp, ISLE); tp.moveTo(RX0, ISLE[ISLE.length - 1][1]); tp.lineTo(RX0 + 30, SEA); glow(ctx, tp, '#6f8fe0', '#dfe6ff', 1.1, 0.5); }
        return;
      }
      // the underside, and its face at the mouth: the edge you meet
      const ed = new Path2D(); line(ed, pts); ed.lineTo(RX1, -2800); glow(ctx, ed, VIO, '#efe8ff', 1.5, 0.6);
      // what grows on it: barnacles, and weed hanging down, swaying
      const gr = new Path2D(), x0 = max(RX0 + 120, floor(v.x0 / 70) * 70), x1 = min(RX1 - 30, v.x1);
      for (let x = x0; x < x1; x += 70) {
        const y = roofY(x), h = hash(x * 0.013);
        if (h < 0.45) { gr.moveTo(x - 7, y + 1); gr.lineTo(x - 3, y + 7); gr.lineTo(x + 3, y + 7); gr.lineTo(x + 7, y + 1); }
        else { const L = 24 + 46 * hash(x * 0.07), sw = 7 * sin(t * 0.8 + x * 0.01); gr.moveTo(x, y); gr.quadraticCurveTo(x + sw, y + L * 0.5, x + sw * 1.6, y + L); }
      }
      glow(ctx, gr, '#2fbf90', '#c8ffe8', 1, 0.4);
    }

    /* The rock the cave is in. Its walked edges (the slab's top, the cave's floor) are the
       brightest of it; the mouth's roof hangs in stone teeth, as the fish's own do. */
    function caveRock(R, t) {
      const { ctx } = R, rk = poly(ROCKC), fl = poly(FLOORL);
      ctx.fillStyle = '#05060f'; ctx.fill(rk); ctx.fill(fl);
      const fc = new Path2D(); for (const [a, b] of [[5300, 5520], [5640, 5900]]) { fc.moveTo(a, -1238); fc.lineTo(a + 60, -1050); fc.lineTo(b - 40, -1180); }
      fc.moveTo(6010, -1200); fc.lineTo(5990, -1000); fc.lineTo(6020, -780); ctx.strokeStyle = 'rgba(150,120,255,0.12)'; ctx.lineWidth = 1.5; ctx.stroke(fc);
      const rim = new Path2D(); line(rim, ROCKC.slice(1, 9)); line(rim, ROCKC.slice(12)); line(rim, FLOORL.slice(1).concat([FLOORL[0]]));
      glow(ctx, rim, '#6a5cc8', '#d8d0ff', 1.1, 0.42);
      const walk = new Path2D(); line(walk, [[5116, -1250], [6010, -1250]]); line(walk, [[5152, -560], [5698, -560]]); line(walk, [[5792, -560], [5962, -560]]);
      glow(ctx, walk, VIO, '#f4eeff', 1.5, 0.9);
    }

    /* The anglerfish. Its lure is a flower, to anything that has come down here looking for
       one. Lit, the teeth behind it show, faintly; come near and they open. */
    function angler(R, t) { anglerArt(R.ctx, t, ang, FISH, LURE, 0, true); }
    // the one in the shelf: its head out of a crack, upside down, jaws to the trench
    function hanger(R, t) {
      const { ctx } = R, c0 = roofY(HF.x - 160), c1 = roofY(HF.x + 160);
      ctx.save(); const cl = new Path2D(); cl.moveTo(HF.x - 400, c0 - 40); cl.lineTo(HF.x + 400, c1 - 40); cl.lineTo(HF.x + 400, HF.y + 900); cl.lineTo(HF.x - 400, HF.y + 900); cl.closePath(); ctx.clip(cl);
      anglerArt(ctx, t, hang, HF, { x: HANG.lx, y: HANG.ly }, -PI / 2, false);
      ctx.restore();
      // the crack it lives in
      const ck = new Path2D(); line(ck, [[HF.x - 150, roofY(HF.x - 150) + 2], [HF.x - 90, roofY(HF.x - 90) - 26], [HF.x - 20, roofY(HF.x - 20) - 10], [HF.x + 60, roofY(HF.x + 60) - 34], [HF.x + 150, roofY(HF.x + 150) + 2]]);
      glow(ctx, ck, '#5a4fa8', '#d8d0ff', 1, 0.35);
    }
    /* An anglerfish. Its lure is a flower, to anything that has come down here looking for
       one. Lit, the teeth behind it show, faintly; come near and they open. F: where it is;
       L: its lure (both the world's); rot: turned (its jaws face its own -x); cyc: lit and dark
       on a clock (it flickers before it goes out) */
    function anglerArt(ctx, t, A, F, L, rot, cyc) {
      const lit = A.st !== 'dark', flick = cyc && A.st === 'lit' && A.T > ANG.lit - 0.9 ? 0.4 + 0.6 * (sin(t * 40) > 0) : A.st === 'dark' && A.T > ANG.dark - 0.7 ? 0.5 * (sin(t * 34) > 0) : lit ? 1 : 0;
      const ox = -150 * A.out, jaw = A.jaw, T = (x, y) => [x + ox, y];
      const P = pts => pts.map(([x, y]) => T(x, y));
      const k = 0.16 + 0.3 * flick + 0.54 * max(jaw, A.st === 'snap' ? 1 : 0);
      ctx.save(); ctx.translate(F.x, F.y); if (rot) ctx.rotate(rot);
      // the body: a great dark bag of a fish, in its hole
      const body = poly(P([[-150, -70 - 40 * jaw], [-60, -128], [70, -140], [190, -100], [262, -30], [300, -70], [322, -10], [300, 50], [262, 20], [190, 86], [60, 112 + 20 * jaw], [-80, 96 + 50 * jaw], [-160, 40 + 70 * jaw], [-96, 0]]));
      ctx.fillStyle = '#05050d'; ctx.fill(body);
      glow(ctx, body, '#5a4fa8', '#d8d0ff', 1.1, k * 0.8);
      // the teeth: needles, upper and lower
      const teeth = new Path2D();
      for (let i = 0; i < 8; i++) { const u = i / 7, ux = lerp(-150, -40, u) + ox, uy = lerp(-70 - 40 * jaw, -6 - 6 * jaw, u); teeth.moveTo(ux - 6, uy); teeth.lineTo(ux + 2, uy + 34 + 10 * (i % 2)); teeth.lineTo(ux + 8, uy + 2); const lx = lerp(-160, -50, u) + ox, ly = lerp(40 + 70 * jaw, 12 + 14 * jaw, u); teeth.moveTo(lx - 6, ly); teeth.lineTo(lx + 2, ly - 30 - 10 * ((i + 1) % 2)); teeth.lineTo(lx + 8, ly - 2); }
      glow(ctx, teeth, lit ? '#e8f4ff' : '#6a6a90', '#ffffff', 1.1, 0.1 + 0.9 * max(jaw, 0.22 * flick));
      // its eye: shut, when the lure is dark
      const [ex, ey] = T(-20, -66);
      if (lit) { ctx.fillStyle = `rgba(255,240,190,${0.25 + 0.75 * max(jaw, 0.3 * flick)})`; ctx.beginPath(); ctx.arc(ex, ey, 9, 0, PI * 2); ctx.fill(); ctx.fillStyle = '#04040a'; ctx.beginPath(); ctx.arc(ex - 3, ey, 4, 0, PI * 2); ctx.fill(); }
      else { ctx.strokeStyle = 'rgba(140,130,200,0.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ex - 9, ey); ctx.quadraticCurveTo(ex, ey + 5, ex + 9, ey); ctx.stroke(); }
      // the rod, and the lure on it: a flower (the lure in the fish's own frame)
      const c = cos(-rot), s2 = sin(-rot), wx = L.x + 5 * sin(t * 1.1) - F.x, wy = L.y + 4 * sin(t * 1.7) - F.y, lx = wx * c - wy * s2 + ox * 0.5, ly = wx * s2 + wy * c;
      const [rx, ry] = T(20, -134), rod = new Path2D(); rod.moveTo(rx, ry); rod.bezierCurveTo(rx - 90, ry - 12, lx + 70, ly - 130, lx, ly - 4);
      glow(ctx, rod, '#5a4fa8', '#d8d0ff', 1, 0.2 + 0.3 * flick);
      if (flick > 0.02) drawFlower(ctx, lx, ly, 15, 1, t, flick, 0);
      else { ctx.strokeStyle = 'rgba(120,110,170,0.5)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(lx, ly, 6, 0, PI * 2); ctx.stroke(); }
      ctx.restore();
    }
    return world;
  },
};
