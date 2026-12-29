/*
 * The meadow. Sixteen beats. Each move is met three times: INTRODUCED somewhere it is
 * safe to try, with ground underneath, then TESTED over water with a checkpoint just
 * before, so a failure costs seconds. A test is sized so the moves taught before it are
 * not enough: a running jump and glide carries about 860 units, so every gap that wants a
 * vine, a blade or a kill is wider than that (tools: beatable, glideonly).
 *
 *   1  walk, jump              a puddle to jump
 *   2  climb, go round         two stems over ground
 *   3  strike                  a fly at ground level
 *   4  lunge                   a fly out of reach overhead, then one over a ditch
 *   5  charge, rebound         a leaf and a ledge over ground, then a pond of rising leaves
 *   6  glide                   a gap no jump clears (520: short, a wide landing)
 *   7  grab, swing             one vine over ground, then a vine across a chasm, and a
 *                              second just past it to catch a swing that falls short
 *   8  vault                   blades on the ground, then blades over water
 *   9  vine run                eight vines across a pond
 *  10  air chain               a short gap and two gnats, then the long chasm
 *  11  hornet                  learn its shiver, strike first
 *  12  the relay               vine, two blades, vine: everything swung on, in turns
 *  13  the long flight         two willows, vine after vine, an islet between them; the longest
 *                              line high under the boughs
 * At the relay and the long flight a log lies fallen at the bank, its end up toward
 * the first vine: walk up it and an ordinary jump reaches the vine (no charged jump needed).
 *  16  the flower              the climb
 *
 * THREE LANES. Every water has three ways over it, by height, and you change between them
 * as you like:
 *   low     stepping stones (lily pads under the runs of vines): a plain jump from each to the
 *           next. Slow, safe, and always there: nobody is ever stuck at a crossing.
 *   middle  the move the crossing teaches (the leaves, the glide, the vine, the blades).
 *           Faster, and it is the fun of the thing.
 *   high    the canopy: boughs to walk and lines of prey between them, kill to kill,
 *           from the ledge over the leaf pond to the end of the vine pond without
 *           touching the ground. Reached from a tall stem, a loaded jump, or up a vine.
 * Easy to cross, hard to cross beautifully. The stones are marked `low`, so tools that test
 * a crossing's own move do not count them (tools: beatable, lowlane).
 *
 * Prey lines reward the platforming and never replace it: each runs high, above the route
 * (from a stem top, a big swing, a jump), and the level is passable with no prey at all.
 */
import { makeStem, makeBroadleaf, makeBlade, makeBough, hangVine, makeVine, makeGround, makePad } from './plants.js';
import { makeBug, makeAphid } from './bugs.js';

export function buildMeadow() {
  const plants = [];
  const bugs = [];
  const add = p => (plants.push(p), p);
  const W0 = 40;   // water surface
  // where the later set pieces start (each near bank's edge): the relay, the long flight, the
  // flower
  const RL = 15300, FL = RL + 2600, FW = FL + 3300;
  // the secret way up (see section 7): its two rocks, the cord, the saucer and its button
  const SKY = {
    x0: 8650,
    wreck: { x: 9470, y: -2586, w: 460, tilt: -0.14 }, cord: { x: 9690, y: -2632, len: 360 },
    ship: { x: 10200, y: -2780, w: 400, door: 10040 }, button: { x: 10230, y: -2814 }, pressed: 0,
  };
  const fly = (x, y) => bugs.push(makeBug('fly', x, y));
  const gnat = (x, y) => bugs.push(makeBug('gnat', x, y));
  const calm = (type, x, y) => bugs.push(makeBug(type, x, y, { calm: true }));   // holds its place: a step in a line
  // a tree standing behind the action, so its trunk is never a wall in the way
  const tree = (x, h, seed) => { const t = add(makeStem(x, 0, { height: h, r: 16, seed, leaves: false, stiff: 3, branches: [] })); t.decor = true; t.static = true; return t; };

  // ------------------------------------------------------------- ground and water
  // A bank whose last stretch is a log fallen at its edge, end up toward a vine: walked up as
  // ground, drawn as a log (draw.js), the bank's own edge (at x) under it. You walk up it
  // without thinking, and from its end an ordinary jump reaches the vine.
  // a stepping stone of the low lane, its top just clear of the water
  const stone = (x0, x1) => Object.assign([[x0 - 38, 30], [x0 - 24, 6], [x0, -5], [x1, -8], [x1 + 24, 4], [x1 + 38, 30]], { low: true });   // (x0 to x1 is its level top)
  const logged = (pts, x) => Object.assign(pts, { log: { from: pts.length - 2, bank: [[x - 10, 2], [x, 30]] } });
  const ground = add(makeGround([
    [[-420, -520], [-420, -60], [-380, 0], [300, 4], [700, -6], [990, 2], [1000, 30]],
    [[1130, 30], [1140, 2], [1500, -4], [1900, 0], [2400, -6], [2800, 2], [3300, -4], [3800, 0], [4190, 4], [4200, 30]],
    [[4400, 30], [4440, 0], [4800, -4], [5200, 2], [5380, 4], [5400, 30]],
    [[6300, 30], [6340, 0], [6650, -4], [6690, 30]],
    [[7190, 30], [7230, 0], [7800, -4], [8080, 2], [8100, 30]],
    [[9050, 30], [9090, 0], [9350, -4], [9450, 30]],
    [[10350, 30], [10390, 0], [10580, 4], [10610, 30]],
    [[11800, 30], [11840, 0], [12230, -4], [12250, 30]],
    [[12630, 30], [12670, 0], [12830, -6], [12850, 30]],
    // at the relay, the lift and the long flight the bank goes on up a fallen log (logged)
    logged([[13730, 30], [13770, 2], [14350, -6], [14950, 0], [RL - 226, -4], [RL + 200, -140]], RL),
    logged([[RL + 1190, 30], [RL + 1230, 2], [RL + 1900, -4], [FL - 431, -4], [FL + 90, -170]], FL),
    [[FL + 1120, 30], [FL + 1160, 0], [FL + 1250, -6], [FL + 1340, -2], [FL + 1380, 30]],   // the islet between the willows
    [[FL + 2500, 30], [FL + 2540, 0], [FW - 300, -4], [FW + 300, 2], [FW + 800, -4], [FW + 860, -80], [FW + 860, -600]],
    // the low lane: stepping stones over every water (the vine pond has lily pads)
    stone(5590, 5750), stone(5940, 6100),                       // 5: the leaf pond
    stone(6860, 7020),                                          // 6: the glide gap
    stone(8290, 8640), stone(8830, 9000),                       // 7: the one-vine chasm (a long slab under the vine: you walk beneath it, and no jump of the low lane rises into it)
    stone(9640, 9790), stone(9990, 10140),                      // 8: the vault
    stone(12390, 12500),                                        // 10: the short gap
    stone(13040, 13190), stone(13390, 13540),                   // 10: the long chasm
    stone(RL + 420, RL + 570), stone(RL + 780, RL + 930),       // 12: the relay
    // the secret's two rocks, floating far above the chasm: the wreck's, then the saucer's
    Object.assign([[9130, -2540], [9170, -2574], [9400, -2582], [9620, -2572], [9660, -2536]], { under: 260, moon: true }),
    Object.assign([[9830, -2746], [9870, -2776], [10180, -2782], [10440, -2774], [10480, -2740]], { under: 300, moon: true }),
  ]));
  const water = [
    { x0: 990, x1: 1140, y: W0 },      // 1: a puddle to jump
    { x0: 4190, x1: 4410, y: W0 },     // 4: a ditch to lunge across
    { x0: 5380, x1: 6320, y: W0 },     // 5: the leaf pond (940: too wide to glide)
    { x0: 6680, x1: 7200, y: W0 },     // 6: the glide gap (520: too wide to jump, easy to glide)
    { x0: 8090, x1: 9060, y: W0 },     // 7: the one-vine chasm (970)
    { x0: 9440, x1: 10360, y: W0 },    // 8: the vault (920)
    { x0: 10600, x1: 11810, y: W0 },   // 9: the vine pond
    { x0: 12240, x1: 12640, y: W0 },   // 10: a short gap, two gnats
    { x0: 12840, x1: 13740, y: W0 },   // 10: the long chasm (900)
    { x0: RL - 10, x1: RL + 1200, y: W0 },   // 12: the relay (1210)
    { x0: FL - 10, x1: FL + 2510, y: W0 },   // 13: the long flight (2520, an islet in the middle)
  ];

  // ------------------------------------------------------------- 1: walk, jump
  add(makeBroadleaf(640, 2, { stalk: 70, len: 160, dir: 1, seed: 1 }));

  // ------------------------------------------------------------- 2: climb, go round
  // high over the grass, out of reach of a walk or a jump: from the top of the tall stem a
  // lunge reaches the first, and kill to kill is a run of five over open ground
  for (let i = 0; i < 5; i++) gnat(2420 + 100 * i, -500 - 12 * (i % 2));
  add(makeStem(1750, 2, { height: 300, seed: 11, branches: [{ at: 0.62, ang: 1.0, len: 130 }] }));
  const goRound = add(makeStem(2250, -4, { height: 440, seed: 12, curve: -0.04, branches: [
    { at: 0.42, ang: -1.05, len: 150 }, { at: 0.66, ang: 1.0, len: 160 }, { at: 0.86, ang: -0.9, len: 110 }] }));
  // aphids out on the high branches, out of reach from the ground: a reason to climb
  bugs.push(makeAphid(goRound.chains[3], 3, 0.5, -1), makeAphid(goRound.chains[5], 2, 0.5, -1));
  add(makeBlade(2580, -2, { height: 180, seed: 13, lean: -0.15 }));

  // ------------------------------------------------------------- 3: strike
  fly(3000, -80);
  add(makeStem(3480, -2, { height: 320, seed: 14, branches: [{ at: 0.55, ang: -1.0, len: 140 }, { at: 0.7, ang: 1.0, len: 130 }] }));

  // ------------------------------------------------------------- 4: lunge
  fly(3900, -280);
  add(makeStem(3910, 0, { height: 240, seed: 15, branches: [{ at: 0.6, ang: 1.1, len: 110 }] }));
  fly(4300, -170);                    // over the ditch: lunge to it and the kill carries you on

  // ------------------------------------------------------------- 5: charge, rebound
  add(makeBroadleaf(4800, -2, { stalk: 120, len: 230, dir: 1, seed: 21 }));
  tree(5090, 640, 22);
  add(makeBough(5100, -500, { len: 220, dir: 1, ang: 0.02, curve: -0.004, r: 12, stiff: 20 }));   // a ledge only a loaded jump reaches
  fly(5200, -580);
  add(makeBroadleaf(5520, W0, { stalk: 180, len: 230, dir: 1, seed: 23 }));   // (clear of the stone under it)
  add(makeBroadleaf(5830, W0, { stalk: 230, len: 230, dir: 1, seed: 24 }));
  add(makeBroadleaf(6120, W0, { stalk: 330, len: 220, dir: 1, seed: 25 }));
  gnat(6180, -580);                   // above the top leaf: a rebound's reward

  // the canopy, 1: from the ledge, a line over the whole pond to the tall stem's top
  for (let i = 0; i < 9; i++) calm(i === 4 ? 'moth' : 'fly', 5420 + i * 125, -590 - 40 * Math.sin(i / 8 * Math.PI));

  // ------------------------------------------------------------- 6: glide
  add(makeStem(6560, -4, { height: 620, seed: 31, branches: [{ at: 0.4, ang: -1.0, len: 130 }, { at: 0.7, ang: 1.0, len: 140 }] }));

  // along the glide itself, three gnats: each kill gives the wings back (the way a glide
  // is meant to go, drawn in the air)
  gnat(6800, -170); gnat(6940, -140); gnat(7080, -110);
  // the canopy, 2: from the stem's top, over the gap to the first bough
  for (let i = 0; i < 7; i++) calm(i === 3 ? 'moth' : 'fly', 6700 + i * 125, -680 + 6 * i);

  // ------------------------------------------------------------- 7: grab, swing
  tree(7600, 650, 41);
  const practice = add(makeBough(7610, -560, { len: 360, dir: 1, ang: 0.02, curve: -0.004, r: 14, stiff: 20 }));
  hangVine(practice, 4, 300, 42);     // over ground: swing, let go, try again
  tree(8060, 760, 43);
  const span = add(makeBough(8070, -680, { len: 700, dir: 1, ang: 0.02, curve: -0.004, r: 14, stiff: 20 }));
  hangVine(span, 8, 420, 44);         // the vine, in the middle of a chasm too wide to glide

  /* A secret, nothing says it is there: swing the practice vine for all you are worth and
     let go on the upswing, and high over the chasm a line of calm prey runs up into the
     night. Kill to kill up it, to a rock floating far above the meadow where a flying saucer
     lies crashed, a cord hanging from its rim. Swing on the cord, up again to a moon rock
     with a saucer standing on it, its door open. Walk in; strike the button. (main.js takes
     you through hyperspace to world -1.) */
  for (let k = 0; k < 12; k++) calm(k % 4 === 3 ? 'moth' : 'fly', SKY.x0 + k * 48 + (k % 2) * 70, -1080 - k * 125);
  add(makeVine(SKY.cord.x, SKY.cord.y, { len: SKY.cord.len, seed: 77, leaves: false }));

  // the canopy, 3: off the end of the chasm's bough, down over the far bank and the vault
  // to the vine pond's bough
  for (let i = 0; i < 14; i++) calm(i % 5 === 2 ? 'moth' : 'fly', 8880 + i * 125, -660 + 70 * Math.sin(i / 13 * Math.PI) + 4 * i);

  // ------------------------------------------------------------- 8: vault
  add(makeBlade(9180, 0, { height: 380, lean: 0.1, seed: 51 }));
  add(makeBlade(9330, -2, { height: 400, lean: 0.12, seed: 52 }));
  add(makeBlade(9600, W0, { height: 400, lean: 0.12, seed: 53 }));
  add(makeBlade(9800, W0, { height: 440, lean: 0.1, seed: 54 }));
  add(makeBlade(10000, W0, { height: 420, lean: 0.14, seed: 55 }));
  add(makeBlade(10200, W0, { height: 380, lean: 0.08, seed: 56 }));
  add(makeBlade(9680, W0, { height: 260, lean: -0.1, seed: 57 }));
  add(makeBlade(10120, W0, { height: 250, lean: -0.05, seed: 58 }));

  // ------------------------------------------------------------- 9: vine run
  tree(10530, 760, 61);
  const bough = add(makeBough(10540, -560, { len: 1200, dir: 1, ang: 0.02, curve: -0.004, r: 16, stiff: 20 }));
  [1, 3, 6, 9, 12, 15, 18, 20].forEach((k, i) => hangVine(bough, k, [380, 330, 300, 260, 320, 280, 300, 260][i], 60 + i));   // the first by the bank, the last at the tip: catches

  // the low lane over the vine pond: lily pads, close, as they grow
  [10700, 10890, 11080, 11270, 11460, 11650].forEach((x, i) => add(makePad(x, W0, { len: 168, flower: [330, 48, 312, 20, 336, 290][i] })));
  // the canopy, 4: off the end of the pond's bough, down to the next bank
  for (let i = 0; i < 6; i++) calm(i === 2 ? 'moth' : 'fly', 11840 + i * 120, -560 + 46 * i);

  // ------------------------------------------------------------- 10: air chain
  gnat(12380, -200); gnat(12520, -230);
  add(makeStem(12760, -4, { height: 280, seed: 71, branches: [{ at: 0.7, ang: 1.0, len: 120 }] }));
  for (const [x, y] of [[12970, -250], [13090, -300], [13210, -320], [13330, -300], [13450, -260], [13570, -220]]) gnat(x, y);
  bugs.push(makeBug('moth', 13200, -470));   // (a hornet hung here, a beat before the hornet is taught: it took people out of the chain over open water)
  add(makeBlade(13220, W0, { height: 230, lean: 0.05, seed: 72 }));

  // ------------------------------------------------------------- 11: hornet
  add(makeStem(14150, 0, { height: 300, seed: 81, branches: [{ at: 0.6, ang: 1.0, len: 130 }] }));
  add(makeStem(14550, -4, { height: 350, seed: 82, branches: [{ at: 0.5, ang: -1.0, len: 130 }] }));
  bugs.push(makeBug('hornet', 14100, -200), makeBug('hornet', 14500, -260));

  // ------------------------------------------------------------- 12: the relay
  // Everything swung on so far, in turns over one pond: a vine, two blades, a vine from
  // the far side's tree. Each throws you to the next; none of them alone reaches the bank.
  tree(RL - 40, 700, 101);
  const relayA = add(makeBough(RL - 30, -640, { len: 480, dir: 1, ang: 0.02, curve: -0.004, r: 14, stiff: 20 }));
  hangVine(relayA, 5, 440, 102);   // low over the log's end
  add(makeBlade(RL + 630, W0, { height: 300, lean: 0.12, seed: 103 }));   // short: a vine's fling meets them near the tip
  add(makeBlade(RL + 860, W0, { height: 320, lean: 0.1, seed: 104 }));
  add(makeBlade(RL + 750, W0, { height: 240, lean: -0.08, seed: 106 }));
  tree(RL + 1450, 760, 107);
  const relayB = add(makeBough(RL + 1440, -680, { len: 720, dir: -1, ang: 0.02, curve: -0.004, r: 14, stiff: 20 }));
  hangVine(relayB, 8, 560, 108);   // long and low: it catches whatever the blades fling

  // ------------------------------------------------------------- 13: the long flight
  // The widest water in the meadow, crossed the way it taught: two willows reaching out
  // from either bank, vine after vine, the vine run twice over. High under the boughs, the
  // longest line of prey, for a swing pumped high and let go at the top: kill to kill over
  // the crest of a moth to a dragonfly, which throws you far, but short of the bank: the
  // far willow still has to carry you in.
  tree(FL - 40, 780, 120);
  const willowA = add(makeBough(FL - 30, -640, { len: 1200, dir: 1, ang: 0.02, curve: -0.004, r: 16, stiff: 20 }));
  // the first hangs lowest, over the log's end
  [3, 6, 9, 12, 15, 18, 20].forEach((k, i) => hangVine(willowA, k, i ? 330 + (i * 37) % 60 : 480, 124 + i));
  tree(FL + 2550, 780, 136);
  const willowB = add(makeBough(FL + 2540, -660, { len: 1200, dir: -1, ang: 0.02, curve: -0.004, r: 16, stiff: 20 }));
  [3, 6, 9, 12, 15, 18, 20].forEach((k, i) => hangVine(willowB, k, 340 + (i * 23) % 60, 140 + i));
  // the low lane under the willows: lily pads, close, as on the vine pond. Under a run of
  // vines the low lane is also the net: a leap off a vine with nothing in it comes down on
  // a pad (stepping stones, a jump apart, left water to fall into between them)
  [250, 440, 630, 820, 1010, 1480, 1670, 1860, 2050, 2240, 2420].forEach((dx, i) => add(makePad(FL + dx, W0, { len: 170, flower: [312, 20, 336, 48, 290, 330][i % 6] })));
  [['gnat', -470], ['fly', -485], ['gnat', -500], ['fly', -510], ['gnat', -520], ['moth', -530], ['gnat', -540],
    ['fly', -530], ['gnat', -520], ['fly', -510], ['gnat', -500], ['fly', -485], ['dragonfly', -470]]
    .forEach(([type, y], i) => calm(type, FL + 250 + 110 * i, y));

  // ------------------------------------------------------------- 16: the flower
  // over the last of the meadow, a line rising toward the flower: a jump and a lunge, and
  // kill to kill to the foot of the stem. The climb is still yours.
  [[-650, -340], [-525, -360], [-400, -380], [-275, -400], [-150, -420]].forEach(([dx, y]) => calm(dx === -400 ? 'moth' : 'fly', FW + dx, y));
  add(makeStem(FW, 0, { height: 300, seed: 91, branches: [{ at: 0.6, ang: 1.0, len: 140 }] }));
  const goalStem = add(makeStem(FW + 250, -2, { height: 640, seed: 92, flower: 320, goal: true, branches: [
    { at: 0.35, ang: -1.0, len: 150 }, { at: 0.55, ang: 1.05, len: 160 }, { at: 0.75, ang: -1.0, len: 130 }] }));

  // a checkpoint just before every test
  const checkpoints = [80, 1650, 2900, 3700, 4550, 5250, 6450, 7550, 8000, 9150, 10450, 11900, 12720, 13850, RL - 600, FL - 500, FL + 2700].map(x => ({ x, y: 0 }));

  // The help, at each introduction, low enough to be on screen from where you stand.
  // {tokens} are drawn as the key, button or pad control for the device in use.
  const hints = [
    { x: 220, y: -220, title: 'WALK · JUMP', line: '{move} walk   {jump} jump · hold it to go higher' },
    { x: 1690, y: -250, title: 'CLIMB', line: '{up} at a stem climbs it · walking, you pass in front' },
    { x: 2210, y: -540, title: 'GO ROUND', line: 'hold {down} at a branch end · to go round underneath' },
    { x: 3060, y: -240, title: 'STRIKE', line: '{act} strikes prey in reach · the head locks on first' },
    { x: 3820, y: -420, title: 'LUNGE', line: '{act} at prey further off · in the way you aim' },
    { x: 4760, y: -270, title: 'CHARGE', line: 'hold {down} then {jump} · a loaded leaf throws you highest' },
    { x: 5500, y: -300, title: 'REBOUND', line: '{jump} just as you land on a leaf · before or just after' },
    { x: 5560, y: -440, title: 'THREE WAYS OVER', line: 'the stones below · the leaves · the prey high overhead' },
    { x: 6600, y: -260, title: 'GLIDE', line: 'hold {jump} while falling · landing, grabbing or a kill refills it' },
    { x: 7560, y: -300, title: 'CATCH · SWING', line: 'jump into a vine to catch it · {move} swings you · {up} climbs · {jump} leaps off' },
    { x: 8170, y: -330, title: 'SWING', line: '{move} pumps · {up} {down} reel in and out · {jump} leaps off' },
    { x: 9170, y: -480, title: 'VAULT', line: 'hold {act} on a blade at speed · it bends and springs back · let go as it throws you' },
    { x: 12080, y: -280, title: 'AIR CHAIN', line: 'a kill in the air refills your lunge and glide · aim the next with {move}' },
    { x: 13960, y: -280, title: 'HORNET', line: 'it shivers before it charges · {act} it first, or be elsewhere' },
    { x: RL - 200, y: -300, title: 'RELAY', line: 'vine, blades, vine · let go as each one throws you to the next' },
    { x: FW + 60, y: -300, title: 'THE FLOWER', line: '{up} at the tall stem and climb to it' },
  ];
  const goal = goalStem.flowers[0];

  return {
    plants, bugs, water, checkpoints, hints, goal, ground,
    theme: 'meadow', name: 'THE MEADOW',
    checkpoint: checkpoints[0],
    spawn: { x: 120, y: -40 },
    killY: 600,
    bounds: { x0: -420, x1: FW + 860 },
    saucers: SKY,
    // the saucer's button: struck, it starts the drive (main.js sees warp and does the rest)
    update(dt, t, m) {
      if (SKY.pressed > 0 || m.state === 'dead') return;
      const B = SKY.button;
      if (m.strikeT > 0 && m.strikeAt && Math.hypot(m.strikeAt.x - B.x, m.strikeAt.y - B.y) < 60) { SKY.pressed = 1; this.warp = 'minus'; }
    },
    waterAt(x) {
      for (const w of water) if (x >= w.x0 && x <= w.x1) return w.y;
      return null;
    },
  };
}
