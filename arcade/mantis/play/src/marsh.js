/*
 * The marsh, at sunset. Level 2. Open water, wind, and things that live in the water.
 * Its new rules, each introduced and then tested, with a checkpoint before the test:
 *
 *   1  the bank                 reeds on mud, a first gust
 *   2  lily pads                they float, and their rims dip under you: keep moving
 *   3  reeds in the gusts       gusts sweep through and the reeds lean with them
 *   4  fish                     ripples, then a leap at you: stay high, or strike it
 *   5  the tailwind             climb, and glide with the wind much further than in still air
 *   6  dragonflies              fast prey that darts: a catch throws you far
 *   7  the willow               fronds over deep water, fish beneath
 *   8  the mere's edge          pads to a mud spit
 *   9  midges                   pads across a mere, a line of midges over them: chain it
 *  10  the headwind             the air against you, gusts from ahead: hop pad to pad between them
 *  11  lotus leaves             leaves on stalks, each higher: rebound up them
 *  12  the hatch                the tailwind from the top leaf to far pads; a ribbon of mayflies over it
 *  13  cattails                 tall reeds out in the water: grab one, it bows and throws you
 *  14  the lotus                on the cattails' far bank: the goal
 */
import { makeStem, makeBlade, makeBough, hangVine, makeGround, makePad, makeBroadleaf } from './plants.js';
import { makeBug, makeFish } from './bugs.js';

// The wind is moving air: a breeze, gusts that sweep through from the left every few
// seconds (you see them coming in the reeds), in one stretch a strong steady tailwind, and
// in two a headwind. In the first headwind the gusts come the other way, from the right,
// against you: a jump with the wings out in one is blown back. The mantis is dragged toward
// the air's speed, hard with the wings spread, a little folded (mantis.js, windDrag).
const GUST_EVERY = 5.5, GUST_SPEED = 650, GUST_LEN = 1.6, GUST = 380;
const TAILS = [[6300, 8000], [18100, 19300]], TAIL = 600;
const HEADS = [[14300, 16500, -1]], HEAD = -260;
const ramp = (x, a, b) => x > a && x < b ? Math.min(1, (x - a) / 200, (b - x) / 200) : 0;
function gustAt(x, t, dir) {
  const s = ((t - dir * x / GUST_SPEED) % GUST_EVERY + GUST_EVERY) % GUST_EVERY;
  return s < GUST_LEN ? dir * GUST * Math.sin(Math.PI * s / GUST_LEN) ** 2 : 0;
}
function parts(x, t) {
  let tail = 0, back = 0;
  for (const [a, b] of TAILS) tail += TAIL * ramp(x, a, b);
  for (const [a, b, g] of HEADS) { const r = ramp(x, a, b); tail += HEAD * r; if (g < 0) back = Math.max(back, r); }
  // where the gusts turn round, one blends into the other
  const gust = (1 - back) * gustAt(x, t, 1) + back * 0.75 * gustAt(x, t, -1);
  return { breeze: 40 + 25 * Math.sin(t * 0.7 + x * 0.002), gust, tail };
}
// the air's speed, which drags the mantis in the air
export function marshWind(x, t) {
  const p = parts(x, t);
  return p.breeze + p.gust + p.tail;
}
// what bends the plants: a gust makes the reeds lean and sway, not fold into hoops, and the
// tailwind (a stream of air above the water) barely touches what grows from the bank
export function marshPlantWind(x, t) {
  const p = parts(x, t);
  return 0.45 * p.breeze + 0.38 * p.gust + 0.1 * p.tail;
}

export function buildMarsh() {
  const plants = [];
  const bugs = [];
  const add = p => (plants.push(p), p);
  const W0 = 40;
  const reed = (x, y, h, lean, seed, cat = true) => add(makeBlade(x, y, { height: h, lean, seed, cattail: cat, r: 4.6 }));
  /* A lily pad, as they grow: each a little wider or narrower and a little off its place
     (fixed per pad, so the marsh is the same every time), and every one in flower, in
     its own shade, so a pad reads at a glance against the water. */
  const LILY = [330, 345, 312, 8, 48, 290, 336, 20];
  const pad = (x, len, flower = 0) => {
    const h = Math.sin(x * 12.9898) * 43758.5453, r = h - Math.floor(h), r2 = (h * 7.31) - Math.floor(h * 7.31);
    return add(makePad(x + (r2 - 0.5) * 60, W0, { len: len * (0.85 + 0.35 * r), flower: flower || LILY[Math.floor(r2 * LILY.length)] }));
  };
  const dragon = (x, y) => bugs.push(makeBug('dragonfly', x, y));
  // the small prey of the later lines hold their places (calm): a line is a way across
  const gnat = (x, y) => bugs.push(makeBug('gnat', x, y));
  const fly = (x, y) => bugs.push(makeBug('fly', x, y, { calm: true }));
  const GX = 23300;   // the lotus
  const tree = (x, h, seed) => { const t = add(makeStem(x, 0, { height: h, r: 18, seed, leaves: false, stiff: 3, branches: [] })); t.decor = true; t.static = true; return t; };

  // ------------------------------------------------------------- mud banks and water
  const ground = add(makeGround([
    [[-420, -520], [-420, -60], [-380, 0], [400, 4], [880, -2], [900, 30]],
    [[2710, 30], [2740, 0], [2900, -2], [2930, 30]],
    [[4410, 30], [4440, 0], [4620, -2], [4650, 30]],
    [[6220, 30], [6250, 0], [6420, -4], [6450, 30]],
    [[7950, 30], [7980, 0], [8170, -2], [8200, 30]],
    [[9590, 30], [9620, 0], [9770, -2], [9800, 30]],
    [[11050, 30], [11080, 0], [11380, -2], [11400, 30]],   // nearer: falls from the willow came up just short
    [[12190, 30], [12220, 0], [12460, -4], [12490, 30]],
    [[13770, 30], [13800, 0], [14230, -4], [14260, 30]],
    [[15190, 30], [15220, -2], [15400, 0], [15430, 30]],
    [[16370, 30], [16400, 0], [16880, -4], [16910, 30]],
    [[18930, 30], [18960, 0], [19160, -2], [19190, 30]],   // 12: a hummock among the far pads: the longest water in the marsh, halved
    [[20740, 30], [20770, 0], [21260, -4], [21290, 30]],
    [[22740, 30], [22770, 0], [GX + 500, -4], [GX + 560, -80], [GX + 560, -600]],
  ]));
  const water = [
    { x0: 890, x1: 2720, y: W0 }, { x0: 2920, x1: 4420, y: W0 }, { x0: 4640, x1: 6230, y: W0 },
    { x0: 6440, x1: 7960, y: W0 }, { x0: 8190, x1: 9600, y: W0 }, { x0: 9790, x1: 11060, y: W0 },
    { x0: 11390, x1: 12200, y: W0 }, { x0: 12480, x1: 13780, y: W0 }, { x0: 14250, x1: 15200, y: W0 },
    { x0: 15420, x1: 16380, y: W0 }, { x0: 16900, x1: 18940, y: W0 }, { x0: 19180, x1: 20750, y: W0 }, { x0: 21280, x1: 22750, y: W0 },
  ];

  // ------------------------------------------------------------- 1: the bank
  reed(300, 2, 220, -0.05, 1); reed(520, 2, 260, 0.08, 2, false); reed(720, 0, 200, 0.02, 3);

  // ------------------------------------------------------------- 2: lily pads
  // close together, as lily pads grow: the gaps are a hop, the danger is standing still
  [[1030, 330], [1260, 0], [1490, 0], [1720, 320], [1950, 0], [2180, 0], [2410, 340], [2620, 0]].forEach(([x, fl]) => pad(x, 190, fl));
  // two dragonflies over the pads: a catch at speed throws you far
  dragon(1420, -300); dragon(2080, -320);

  // ------------------------------------------------------------- 3: reeds in the gusts
  [[3060, 400], [3230, 440], [3400, 420], [3570, 460], [3740, 420], [3910, 440], [4080, 400], [4250, 380]]
    .forEach(([x, h], i) => reed(x, W0, h, 0.05 + (i % 3) * 0.03, 10 + i, i % 2 === 0));
  dragon(3650, -520);

  // ------------------------------------------------------------- 4: fish
  // pads broad and close (players drowned here: the fish meet you between hops), two fish
  [4740, 4950, 5160, 5370, 5580, 5790, 6000, 6170].forEach((x, i) => pad(x, 195, i === 3 ? 320 : 0));
  bugs.push(makeFish(4950, W0), makeFish(5800, W0));
  // a chain of flies across, high over the fish: kill to kill and you never touch a pad
  for (let i = 0; i < 10; i++) fly(4620 + i * 165, -320 - 30 * Math.sin(i / 9 * Math.PI));

  // ------------------------------------------------------------- 5: the tailwind
  add(makeStem(6380, -4, { height: 620, seed: 21, branches: [{ at: 0.45, ang: -1.0, len: 130 }, { at: 0.72, ang: 1.0, len: 120 }] }));
  dragon(7150, -360);
  // midges ride the stream too, high: a glide from the stem top runs along them
  [[6600, -700], [6740, -690], [6880, -670], [7020, -650], [7160, -630]].forEach(([x, y]) => gnat(x, y));
  // reeds on the far island catch a mantis coming in fast on the wind
  reed(8020, 0, 300, -0.05, 26); reed(8130, 0, 440, -0.08, 27);
  // two pads drift out in the stream: a glide from the bank that falls short of the island
  // can come down on one and go on
  pad(7330, 170, 334); pad(7650, 170); pad(7860, 170);

  // ------------------------------------------------------------- 6: dragonflies
  dragon(8420, -260); dragon(8700, -300); dragon(8980, -280); dragon(9260, -250);
  [8460, 8680, 8900, 9120, 9340, 9540].forEach((x, i) => pad(x, 175, i === 3 ? 332 : 0));   // pads to hop, between the catches

  // ------------------------------------------------------------- 7: the willow
  tree(9740, 780, 41);
  const willow = add(makeBough(9750, -600, { len: 1320, dir: 1, ang: 0.02, curve: -0.004, r: 16, stiff: 20 }));
  [3, 6, 9, 12, 15, 18, 21].forEach((k, i) => hangVine(willow, k, [320, 350, 300, 360, 320, 340, 300][i], 70 + i));
  bugs.push(makeFish(10700, W0));   // (one under the first fronds took too many)
  // pads under the fronds, between the fish: somewhere to fall that is not the water
  [9990, 10330, 10640, 10980].forEach(x => pad(x, 150));
  dragon(10450, -380);

  // ------------------------------------------------------------- 8: the mere's edge
  pad(11520, 175, 330); pad(11760, 175); pad(12000, 175);
  dragon(11650, -320);

  // ------------------------------------------------------------- 9: midges
  // pads across the mere, and over the last of them and the far bank a line of midges: a
  // kill in the air refills the lunge and throws you on. A quicker way, once the pads
  // have brought you within reach
  reed(12380, 0, 260, -0.04, 61); reed(13900, 0, 300, 0.06, 62); reed(14120, 0, 360, 0.02, 63, false);
  [12620, 12840, 13060, 13280, 13500].forEach((x, i) => pad(x, 180, i === 2 ? 336 : 0));
  [[13560, -200], [13700, -230], [13840, -255], [13980, -275], [14120, -290]].forEach(([x, y]) => gnat(x, y));

  // ------------------------------------------------------------- 10: the headwind
  // the stream of air turned against you, and the gusts come from the right: a glide goes
  // nowhere, so it is hop by hop, pad to pad, to a hummock of reeds and on. Jump between gusts
  [14400, 14600, 14800, 15000, 15125].forEach(x => pad(x, 165));
  reed(15260, -2, 280, -0.12, 64); reed(15360, 0, 340, -0.1, 65, false);
  [15560, 15760, 15960, 16160, 16320].forEach((x, i) => pad(x, 165, i === 1 ? 328 : 0));

  // ------------------------------------------------------------- 11: lotus leaves
  // the lotus holds its leaves up out of the water on stalks, each higher than the last:
  // land, load and rebound up them
  reed(16600, 0, 240, 0.04, 66); reed(16820, 0, 300, 0.08, 67);
  [[17060, 130], [17360, 230], [17660, 330], [17960, 430]].forEach(([x, h], i) =>
    add(makeBroadleaf(x, W0, { stalk: h, len: 220, dir: 1, seed: 70 + i, w: 15 })));

  // ------------------------------------------------------------- 12: the hatch
  // from the top leaf, open water and the tailwind again: glide with it to a drift of pads
  // far out. At dusk the mayflies rise off the mere in a long ribbon over it: go kill to
  // kill along it instead. Two moths in it pop you up. It ends over the pads
  [18800, 19320, 19500, 19720, 19940, 20160, 20380, 20600].forEach((x, i) => pad(x, 180, i % 4 === 1 ? 324 + i : 0));
  reed(19020, 0, 260, 0.05, 78); reed(19110, -1, 320, -0.04, 79, false);
  [[18330, -470], [18440, -490], [18550, -500], [18660, -495], [18770, -480], [18880, -460],
   [18990, -450], [19100, -470], [19210, -440], [19320, -415], [19430, -390], [19540, -370],
   [19650, -350], [19760, -335]]
    .forEach(([x, y], i) => i === 5 || i === 10 ? bugs.push(makeBug('moth', x, y)) : fly(x, y));

  // ------------------------------------------------------------- 13: cattails
  // tall cattails standing out in the water, too far apart to jump: grab one at speed,
  // it bows and throws you on to the next. The gusts lean them as you go
  reed(21000, 0, 240, 0.02, 80);
  [[21430, 420], [21640, 440], [21850, 400], [22060, 440], [22270, 420], [22480, 400]]
    .forEach(([x, h], i) => reed(x, W0, h, 0.1 + (i % 2) * 0.03, 81 + i, i % 2 === 0));
  reed(21540, W0, 240, -0.08, 88, false); reed(22170, W0, 260, -0.05, 89, false);
  // gnats over the last cattails and the bank: a vault that throws you high runs along them
  [[22380, -330], [22520, -350], [22660, -360], [22800, -350], [22940, -330]].forEach(([x, y]) => gnat(x, y));
  pad(22650, 150);   // a pad to come down on short of the bank

  reed(22980, 0, 300, -0.06, 110); reed(23160, 0, 360, -0.04, 111, false);

  // ------------------------------------------------------------- 14: the lotus
  // on the far bank, its own leaves held out from the stalk: a ladder to the flower
  const lotus = add(makeStem(GX, 0, { height: 440, seed: 51, leaves: false, flower: 330, goal: true, branches: [
    { at: 0.35, ang: -1.0, len: 130 }, { at: 0.6, ang: 1.0, len: 140 }] }));

  const checkpoints = [80, 700, 2800, 4520, 6300, 8050, 9650, 11250, 12250, 13850, 16450, 19000, 20800, 22800].map(x => ({ x, y: 0 }));
  const hints = [
    { x: 220, y: -230, title: 'OPEN WATER', line: 'the wind comes in gusts · and the water is deep' },
    { x: 1000, y: -240, title: 'LILY PADS', line: 'they float, and dip at the rim · keep moving' },
    { x: 2820, y: -260, title: 'GUSTS', line: 'the reeds lean with the wind · jump when one swings your way' },
    { x: 4530, y: -260, title: 'FISH', line: 'ripples, then a leap · stay high, or {act} it' },
    { x: 6300, y: -300, title: 'TAILWIND', line: 'climb · then hold {jump} and glide with it' },
    { x: 8080, y: -280, title: 'DRAGONFLIES', line: 'fast, and they dart · a catch throws you far' },
    { x: 9680, y: -300, title: 'THE WILLOW', line: 'the fronds swing in the gusts · jump into one to catch it' },
    { x: 12260, y: -280, title: 'MIDGES', line: 'a kill in the air refills your lunge · {act} from one to the next' },
    { x: 13880, y: -300, title: 'HEADWIND', line: 'gusts from ahead now · hop between them' },
    { x: 16480, y: -300, title: 'LOTUS LEAVES', line: 'each higher than the last · {jump} as you land to rebound' },
    { x: 18000, y: -620, title: 'THE HATCH', line: 'the tailwind again · glide it from the top leaf, or ride the mayflies' },
    { x: 20860, y: -300, title: 'CATTAILS', line: '{act} one at speed · it bows and throws you on' },
    { x: GX - 250, y: -300, title: 'THE LOTUS', line: '{up} at its stalk and climb to it' },
  ];

  return {
    plants, bugs, water, checkpoints, hints, ground, goal: lotus.flowers[0],
    theme: 'marsh', name: 'THE MARSH',
    windAt: marshPlantWind, windAir: marshWind,
    checkpoint: checkpoints[0],
    spawn: { x: 120, y: -40 },
    killY: 600,
    bounds: { x0: -420, x1: GX + 560 },
    waterAt(x) {
      for (const w of water) if (x >= w.x0 && x <= w.x1) return w.y;
      return null;
    },
  };
}
