/*
 * The temple. Level 6: the first world past the alien's ending that was. A stepped pyramid
 * in a jungle, older than the jungle, and a drowned cenote behind it. Built on the map
 * (tools: map) by height first: nothing here is a flat strip with things added.
 *
 *   1  the causeway      a moat. LOW the broken causeway's stones; MIDDLE three lianas
 *                        from a bough; HIGH along the bough itself and the prey over it
 *   2  the stair         880 up in eight steps. LOW the steps; MIDDLE two great leaves
 *                        that throw you up two steps at a time; HIGH the prey, kill to
 *                        kill, from over the moat to over the summit
 *   3  the summit        the gate, and its guardian
 *   4  the cenote        behind the temple the ground is gone. HIGH the roots that grow
 *                        out over it, a thousand up; MIDDLE the lianas hanging from them;
 *                        LOW down the ledges that step out from the back wall to the
 *                        water, across the pads, and up the great tree on the far side
 *   5  the bridge        a gorge, and what is left of the bridge: piers, a jump apart,
 *                        and in the middle a gap too wide to glide. THE PENDULUM swings
 *                        across it (traps.js): a slab on two ropes, ride it over. Or the
 *                        lianas from the trees on the piers either side; or the prey over
 *   6  the stone         at the head of the long stair down, a great stone ball. Pass it
 *                        and it rolls (traps.js): down the stair after you and through
 *                        the grove, to the pit at the foot of the great pyramid. Flies
 *                        along the run: each one eaten throws you on ahead of it. Do not
 *                        miss one
 *   8  the great stair   the second pyramid, half as high again: 1,320 up in twelve
 *                        steps, great leaves to throw you, guardians, an express of prey
 *   9  the door          on its summit: the flower, which is a door
 *
 * INSIDE. Both pyramids are hollow. In the stair of each stands a gate, shut by a slab.
 * Before it, press up: the torch beside it is a lever, and the slab goes up. Up again,
 * and you go in.
 *   the first    in at the fourth step: a passage to a hall with a shaft of ledges up to
 *                the summit (you come up through its floor), and a stair down through the
 *                rock to a door in the back wall, at the foot of it: the secret chamber
 *   the great    in at the sixth step: a passage to the sanctum, and five ledges up its
 *                shaft to the summit, by the door. What is carved in there is the truth
 *
 * What it says, for whoever looks: on the pyramid's flank a mantis hands a flower to people
 * kneeling; on the far cliff a mantis steps out of one. And the secret: at the foot of the
 * back wall, the way nobody goes (left, at the water), a chamber with a saucer carved over it.
 */
import { makeStem, makeBroadleaf, makeBough, hangVine, makeGround, makePad } from './plants.js';
import { makeBug, makeFish } from './bugs.js';
import { makePendulum, makeBoulder, updateBoulder } from './traps.js';

export function buildTemple() {
  const plants = [], bugs = [];
  const add = p => (plants.push(p), p);
  const W0 = 40;
  const calm = (type, x, y) => bugs.push(makeBug(type, x, y, { calm: true }));
  // a trunk standing behind the action, from `base` up
  const tree = (x, base, h, seed) => { const t = add(makeStem(x, base, { height: h, r: 18, seed, leaves: false, stiff: 3, branches: [] })); t.decor = true; t.static = true; return t; };
  // worked stone: a block standing in the water (the low lane), and a ledge out of a wall
  const stone = (x0, x1) => Object.assign([[x0 - 10, 30], [x0, -6], [x1, -6], [x1 + 10, 30]], { low: true, paved: true });
  const ledge = (x0, x1, y, d = 46) => Object.assign([[x0, y + 4], [x0 + 8, y], [x1 - 8, y], [x1, y + 4]], { under: d, block: true, paved: true, low: true });
  const wall = (x, y0, y1) => Object.assign([[x, y0], [x, y1]], { slick: true });

  // ------------------------------------------------------------- stone and water
  const S0 = 2300, TREAD = 230, RISE = 110, STEPS = 8, TOP = -RISE * STEPS;   // the stair: 880 up
  // A flight of steps is one line of ground, treads and risers (a riser of slick rock cannot
  // be jumped beside: a cliff face turns any leap toward it aside). But a line is a surface,
  // not a solid, and a lunge at speed went through a riser and fell for ever inside the
  // pyramid: so the world says where its stone is solid (solidAt, below) and a body found
  // inside it is put back on top (mantis.js).
  const paved = p => Object.assign(p, { paved: true });
  const solids = [];
  const flight = (pts, x0, y0, steps, tread, rise, dir) => { for (let i = 0; i < steps; i++) pts.push([x0 + tread * i, y0 - dir * rise * i], [x0 + tread * i, y0 - dir * rise * (i + 1)]); return pts; };
  const stair = flight([[1870, 30], [1890, 0]], S0, 0, STEPS, TREAD, RISE, 1);
  const SUMMIT = S0 + TREAD * (STEPS - 1), BACK = 4700, FAR = 6610, CLIFF = -600;
  stair.push([BACK, TOP]); solids.push(stair);
  // 5: the bridge: the cliff ends at BR, five piers stand in the gorge, each 200 wide and 300 from the last
  const BR = 7400, PIERS = [7680, 8180, 9300, 9800];   // (between the second and the third, 900 of nothing: the pendulum's)
  // 6: the far abutment and the long stair down (600 in five steps), then the grove's floor
  const down = flight([[10200, CLIFF]], 10500, CLIFF, 5, 230, 120, -1); const PIT = 13800; down.push([PIT, 0], [PIT + 20, 30]); solids.push(down);
  // 8: the great stair: twelve steps, 1,320 up, and the summit
  const G0 = 14800, GT = 240, GSTEPS = 12, GTOP = -RISE * GSTEPS, GSUM = G0 + GT * (GSTEPS - 1);
  const great = flight([[14400, 30], [14420, 0]], G0, 0, GSTEPS, GT, RISE, 1); great.push([18400, GTOP]); solids.push(great);
  // the doorways: which step's riser is left out, where that is, and the floor inside
  const IN1 = 3, D1 = S0 + TREAD * IN1, F1 = -RISE * IN1, IN2 = 5, D2 = G0 + GT * IN2, F2 = -RISE * IN2;
  // the gates (scenery.js draws them): where, the floor, the riser's height, the tread above;
  // pulled (the torch), open 0..1 (the slab)
  const doors = [{ x: D1, y: F1, h: RISE, tread: TREAD, pulled: false, open: 0 }, { x: D2, y: F2, h: RISE, tread: GT, pulled: false, open: 0 }];
  const HX = GSUM + 20;   // the sanctum is under the great summit, not under the stair
  const inside = p => Object.assign(p, { inside: true });
  // the hollows, for the eye (scenery.js drawCaves) and for solidAt: [x0, y0, x1, y1]
  const rects = [
    // (every room is under the stone over it: a passage is lower than the riser it opens in,
    // and a hall is tall only where the summit is above it. They broke out through the stair)
    [D1, F1 - 96, 3750, F1], [3750, F1 - 300, 3920, F1], [3920, TOP + 24, 4250, F1], [4250, F1 - 150, 4400, F1 + 98], [4400, F1 - 52, 4550, F1 + 196], [4550, F1 + 46, BACK, -36],
    [D2, F2 - 96, HX, F2], [HX, GTOP + 24, HX + 500, F2],
    [3940, TOP, 4080, TOP + 24], [HX + 50, GTOP, HX + 210, GTOP + 24],     // the hatches: over each shaft's top ledge, up through the summit
  ];
  // the ways in and out, just outside the hollows: the two doorways in the stairs, the two
  // hatches, the back door. Anywhere else the stone holds
  const openings = [[3940, TOP - 220, 4080, TOP], [BACK, -150, BACK + 90, -36], [HX + 50, GTOP - 220, HX + 210, GTOP]];
  const free = (x, y) => rects.some(r => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]) || openings.some(r => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]);
  // the body and the head over it
  const fits = (x, y) => free(x, y) && free(x, y - 30);
  const inCave = (x, y, pad = 0) => rects.some(r => x > r[0] - pad && x < r[2] + pad && y > r[1] - pad && y < r[3] + pad);
  const ground = add(makeGround([
    [[-420, -520], [-420, -60], [-380, 0], [400, 4], [900, 0], [920, 30]],
    stone(1040, 1190), stone(1340, 1490), stone(1640, 1790),            // 1: the causeway
    // 2, 3: the stair and the summit (whole: the gate in its fourth step is a door you open
    // and go in by, not a gap in the stone)
    paved(stair),
    wall(BACK, TOP + 6, -150), wall(BACK, -12, 40),                     // the back wall, sheer, and the door at its foot
    // inside the first pyramid: the passage, the stair down to the back door, the hall's ledges
    inside(paved([[D1, F1], [4250, F1], [4250, F1 + 98], [4400, F1 + 98], [4400, F1 + 196], [4550, F1 + 196], [4550, -36], [BACK + 12, -36]])),
    inside(ledge(3780, 3940, F1 - 140, 26)), inside(ledge(4050, 4210, F1 - 280, 26)), inside(ledge(3940, 4080, F1 - 420, 26)),

    // 4: the ledges down it, to the water
    // (long, and stepping on down the way you are going: you leave an edge at a run, and a
    // short ledge, or one back under the last, was overshot)
    ledge(BACK, 4940, -700), ledge(5040, 5290, -520), ledge(5380, 5620, -340), ledge(5700, 5930, -170),
    ledge(BACK, 4870, -36, 40),                                         // the secret's floor, at the foot of the wall
    wall(FAR, 40, CLIFF + 6),                                           // the far cliff
    paved([[FAR, CLIFF], [FAR + 30, CLIFF - 6], [BR, CLIFF]]), wall(BR, CLIFF + 6, 40),
    // (240 wide: at 200, a jump that came down a body short met a sheer face and the gorge)
    ...PIERS.flatMap(x => [wall(x, 40, CLIFF + 6), paved([[x, CLIFF], [x + 240, CLIFF]]), wall(x + 240, CLIFF + 6, 40)]),   // 5: the bridge's piers
    wall(10200, 40, CLIFF + 6), paved(down),                               // 6, 7: the far abutment, the long stair down, the grove's floor
    ...[13940, 14180].map(x => stone(x, x + 140)),                    // the pit at the end of the stone's run, and the stones over it
    // 8, 9: the great stair and its summit, and the doorway at its sixth step
    paved(great), paved([[18400, GTOP], [18460, GTOP - 80], [18460, GTOP - 800]]),
    // inside the great pyramid: the passage and the sanctum's shaft
    inside(paved([[D2, F2], [HX + 500, F2]])),
    ...[0, 1, 2, 3, 4].map(i => inside(ledge(HX + (i % 2 ? 290 : 50), HX + (i % 2 ? 450 : 210), F2 - 140 * (i + 1), 26))),
  ]));
  const water = [{ x0: 890, x1: 1880, y: W0 }, { x0: BACK - 10, x1: FAR, y: W0 }, { x0: BR - 10, x1: 10210, y: W0 }, { x0: PIT - 10, x1: 14410, y: W0 }];

  // ------------------------------------------------------------- 1: the causeway
  add(makeBroadleaf(420, 2, { stalk: 80, len: 180, dir: 1, seed: 1 }));
  add(makeStem(700, 0, { height: 680, seed: 2, branches: [{ at: 0.35, ang: -1.0, len: 130 }, { at: 0.6, ang: 1.0, len: 140 }, { at: 0.85, ang: -0.9, len: 110 }] }));
  tree(880, 0, 820, 3);
  const over = add(makeBough(890, -640, { len: 1000, dir: 1, ang: 0.02, curve: -0.004, r: 16, stiff: 30 }));
  [4, 8, 12].forEach((k, i) => hangVine(over, k, [380, 400, 380][i], 4 + i));
  for (let i = 0; i < 5; i++) calm(i === 2 ? 'moth' : 'fly', 1100 + i * 150, -770);

  // ------------------------------------------------------------- 2: the stair
  // two great leaves on the steps: load one and it throws you up two steps
  add(makeBroadleaf(S0 + TREAD * 1 + 110, -RISE * 2, { stalk: 110, len: 230, dir: 1, seed: 8 }));
  add(makeBroadleaf(S0 + TREAD * 4 + 110, -RISE * 5, { stalk: 110, len: 230, dir: 1, seed: 9 }));
  add(makeStem(S0 + TREAD * 5 + 60, -RISE * 6, { height: 300, seed: 10, branches: [{ at: 0.55, ang: 1.0, len: 120 }] }));   // (clear of the portal: nothing grows in front of the way in)
  // the express: up the upper stair, kill to kill. It starts over the second step, as high
  // as the first great leaf throws you, and ends short of the summit: the lines here join
  // nothing to nothing (run end to end, moat to cliff, they crossed the whole world in ten
  // seconds and the temple was scenery)
  for (let i = 0; i < 7; i++) calm(i === 3 ? 'moth' : 'fly', 2800 + i * 155, -590 - 62 * i);

  // inside: moths round the torches
  calm('moth', 3900, F1 - 150); calm('moth', 4120, F1 - 330); calm('moth', 4010, F1 - 470);
  calm('moth', HX + 130, F2 - 200); calm('moth', HX + 370, F2 - 340); calm('moth', HX + 130, F2 - 480); calm('moth', HX + 370, F2 - 620);

  // ------------------------------------------------------------- 3: the summit
  bugs.push(makeBug('hornet', SUMMIT + 420, TOP - 190));
  calm('fly', SUMMIT + 200, TOP - 120);

  // ------------------------------------------------------------- 4: the cenote
  // the roots, out over the drop: three, each within a jump of the next
  const rootA = add(makeBough(BACK + 10, TOP - 120, { len: 640, dir: 1, ang: 0.02, curve: -0.004, r: 16, stiff: 30 }));
  tree(5390, W0, 1040, 11);
  const rootB = add(makeBough(5400, TOP - 80, { len: 520, dir: 1, ang: 0.02, curve: -0.004, r: 15, stiff: 30 }));
  tree(FAR + 40, CLIFF, 300, 12);
  const rootC = add(makeBough(FAR + 30, CLIFF - 240, { len: 640, dir: -1, ang: 0.02, curve: -0.004, r: 15, stiff: 30 }));
  // (the lianas hang short, and none within reach of the back wall: the ledges under them
  // are the low way, and walking off the summit must come down on a ledge, not be caught)
  [6, 9].forEach((k, i) => hangVine(rootA, k, 250 + (i * 31) % 40, 20 + i));
  [2, 5, 8].forEach((k, i) => hangVine(rootB, k, 290 + (i * 37) % 40, 24 + i));
  [2, 5, 8, 10].forEach((k, i) => hangVine(rootC, k, 250 + (i * 29) % 40, 28 + i));
  // prey where one root ends and the next begins, and a few over the middle one
  for (const [x, y] of [[5360, TOP - 250], [5470, TOP - 230], [5640, TOP - 210], [5780, TOP - 210], [5930, TOP - 190], [6020, TOP - 150]]) calm('fly', x, y);
  // the water, and the way up out of it
  [6040, 6220, 6400].forEach((x, i) => add(makePad(x, W0, { len: 172, flower: [330, 48, 312, 20, 336, 290, 8][i] })));
  bugs.push(makeFish(6130, W0));
  // one pad out of the way, back under the ledges: from it a jump and a glide, left, to the secret
  add(makePad(5330, W0, { len: 172, flower: 290 }));
  add(makeStem(6500, W0, { height: 780, seed: 32, branches: [{ at: 0.25, ang: -1.0, len: 130 }, { at: 0.45, ang: 1.0, len: 110 }, { at: 0.65, ang: -1.0, len: 130 }, { at: 0.88, ang: 1.0, len: 150 }] }));
  // the secret, at the foot of the back wall
  calm('moth', 4770, -150); calm('moth', 4830, -200);

  // ------------------------------------------------------------- 5: the bridge
  add(makeStem(6900, CLIFF, { height: 260, seed: 40, branches: [{ at: 0.6, ang: 1.0, len: 120 }] }));
  // trees have taken the second and the fourth pier: a bough each way from each, lianas from them
  for (const [k, x] of [[0, PIERS[1] + 100], [1, PIERS[2] + 100]]) {
    tree(x, CLIFF, 560, 50 + k);
    const a = add(makeBough(x - 10, CLIFF - 470, { len: 430, dir: -1, ang: 0.02, curve: -0.004, r: 14, stiff: 30 }));
    const b = add(makeBough(x + 10, CLIFF - 470, { len: 430, dir: 1, ang: 0.02, curve: -0.004, r: 14, stiff: 30 }));
    hangVine(a, 5, 300, 52 + k * 4); hangVine(b, 5, 300, 53 + k * 4);
  }
  for (const x of [7560, 8060, 9660, 10100]) calm('fly', x, CLIFF - 150);        // over the gaps the trees do not cover
  for (let i = 0; i < 6; i++) calm(i === 3 ? 'moth' : 'fly', 8560 + i * 116, CLIFF - 600);   // from one tree's bough to the other's
  // the pendulum, over the middle of the gorge: at each end of its swing its slab comes to a pier
  add(makePendulum(8850, CLIFF - 880, { len: 900, swing: 0.42, period: 5.2, half: 90 }));   // (at the ends of its swing the slab is a short hop above the piers)
  bugs.push(makeFish(8050, W0));

  // ------------------------------------------------------------- 6: the stone
  // where the run's ground is, for the stone to roll on: the abutment, the five steps, the floor
  const runY = x => x < 10500 ? CLIFF : x < 11650 ? CLIFF + 120 * (Math.floor((x - 10500) / 230) + 1) : 0;
  const boulder = makeBoulder({ x: 10270, r: 96, trigX: 10540, endX: PIT + 40, groundY: runY, waterY: W0 });
  // the flies of the run: each within a running lunge, the next a little further than the
  // last throw carries. The stone gains on anyone who only runs
  // (occasional: too far apart to go fly to fly without touching the ground, so it is a
  // run with a boost every couple of seconds, not a flight. Spaced closer, a chain left the
  // stone out of sight in four seconds)
  for (let x = 10900; x < PIT - 200; x += 440) calm('fly', x, runY(x) - 120);
  // the grove it runs through: trees standing behind, nothing in the way
  tree(12270, 0, 780, 62); tree(13100, 0, 860, 63); tree(14440, 0, 800, 70);

  // ------------------------------------------------------------- 8: the great stair
  for (const s of [1, 3, 8]) add(makeBroadleaf(G0 + GT * s + 115,   // (none on the fifth step: that is the gate's)
 -RISE * (s + 1), { stalk: 110, len: 230, dir: 1, seed: 80 + s }));
  add(makeStem(G0 + GT * 2 + 60, -RISE * 3, { height: 300, seed: 90, branches: [{ at: 0.55, ang: 1.0, len: 120 }] }));
  add(makeStem(G0 + GT * 9 + 60, -RISE * 10, { height: 300, seed: 91, branches: [{ at: 0.55, ang: 1.0, len: 120 }] }));
  bugs.push(makeBug('hornet', G0 + GT * 6 + 100, -RISE * 7 - 200), makeBug('hornet', G0 + GT * 10 + 100, -RISE * 11 - 220));
  for (let i = 0; i < 8; i++) calm(i === 4 ? 'moth' : 'fly', G0 + GT * 3 + i * 150, -RISE * 4 - 300 - 68 * i);   // the express, over the middle of it

  // ------------------------------------------------------------- 9: the door
  const door = add(makeStem(18080, GTOP, { height: 560, seed: 41, flower: 300, goal: true, branches: [
    { at: 0.35, ang: -1.0, len: 140 }, { at: 0.58, ang: 1.0, len: 150 }, { at: 0.8, ang: -1.0, len: 120 }] }));

  const checkpoints = [[80, 0], [1950, 0], [S0 + TREAD * 4 + 40, -RISE * 5], [SUMMIT + 120, TOP], [FAR + 120, CLIFF], [10300, CLIFF], [14500, 0], [G0 + GT * 6 + 40, -RISE * 7], [GSUM + 120, GTOP]].map(([x, y]) => ({ x, y }));
  const hints = [
    { x: 300, y: -260, title: 'THE TEMPLE', line: 'older than the jungle round it · three ways over, three ways up' },
    { x: SUMMIT + 380, y: TOP - 330, title: 'THE CENOTE', line: 'the roots across · the lianas under them · or down the wall to the water' },
    { x: 7150, y: CLIFF - 330, title: 'THE BRIDGE', line: 'what is left of it · pier to pier' },
    { x: 10330, y: CLIFF - 330, title: 'THE STONE', line: 'pass it and it rolls · eat every fly on the way down: each one throws you on' },
    { x: 14650, y: -300, title: 'THE GREAT STAIR', line: 'the great leaves throw you up two steps · mind the guardians' },
    { x: 17850, y: GTOP - 330, title: 'THE DOOR', line: 'a flower is a door · {up} the stem' },
  ];
  return {
    plants, bugs, water, checkpoints, hints, ground, goal: door.flowers[0],
    theme: 'temple', name: 'THE TEMPLE', goalName: 'THE DOOR', subtitle: 'they were here before us',
    checkpoint: checkpoints[0], spawn: { x: 120, y: -40 }, killY: 600,
    bounds: { x0: -420, x1: 18460 },
    // what is carved here (scenery.js drawGlyphs): on the pyramid's flank, the back wall, the far cliff
    glyphs: [
      { kind: 'offer', x: 3020, y: -150, s: 1.7 }, { kind: 'eye', x: SUMMIT + 380, y: TOP + 118, s: 1 },
      { kind: 'saucer', x: 4560, y: -150, s: 1.3 }, { kind: 'eye', x: 7000, y: CLIFF + 118, s: 1 },
      { kind: 'saucer', x: 4085, y: F1 - 400, s: 1.4, inside: true }, { kind: 'offer', x: 3830, y: F1 - 200, s: 0.62, inside: true },
      { kind: 'saucer', x: HX + 250, y: F2 - 300, s: 2, inside: true }, { kind: 'door', x: HX + 250, y: GTOP + 250, s: 1.3, inside: true },
      { kind: 'offer', x: 16320, y: -500, s: 1.5 },   // (deep in the flank, under the seventh step: all of it in stone) { kind: 'door', x: 17780, y: GTOP + 122, s: 1.05 },
    ],
    secrets: [
      { id: 'chamber', x: 4790, y: -70, r: 110, title: 'THE CHAMBER', line: 'nobody sealed it from outside' },
      { id: 'hall', x: 4000, y: F1 - 60, r: 150, title: 'THE HALL', line: 'they came down, and were given a flower' },
      { id: 'sanctum', x: HX + 250, y: F2 - 60, r: 150, title: 'THE SANCTUM', line: 'the ones who came were mantises' },
    ],
    waterAt(x) { for (const w of water) if (x >= w.x0 && x <= w.x1) return w.y; return null; },
    // the top of the solid stone at x (the stairs and what is under them), or null
    boulder,
    // on the stone's run it decides where you come back: at the top, with it
    noFoot: x => x > 10480 && x < PIT + 40 && boulder.state !== 'gone',
    update(dt, t, m, fx, inp) {
      updateBoulder(boulder, dt, m, fx);
      /* The gates. Stand before one and press up: the first time, the torch beside it is
         pulled down (it is a lever) and the slab in the doorway grinds up into the lintel;
         with the way open, up again and you go in. Inside, at the passage's end, up takes
         you out. One verb, pressed afresh each time, never held through. */
      const up = !!inp && inp.stick.y < -0.6 && Math.abs(inp.stick.x) < 0.5, press = up && !this.upWas; this.upWas = up;
      const alive = m.state !== 'dead';
      for (const d of doors) {
        if (d.pulled && d.open < 1) { d.open = Math.min(1, d.open + dt / 0.9); if (fx && d.open < 1 && Math.random() < dt * 9) fx.shake(2); if (d.open >= 1 && fx) fx.sfx('impact'); }
        d.near = alive && m.state === 'ground' && Math.abs(m.pos.y - (d.y - 22)) < 30 && m.pos.x > d.x - 150 && m.pos.x < d.x - 6 ? 1 : 0;
        d.nearIn = alive && m.state === 'ground' && inCave(m.pos.x, m.pos.y) && Math.abs(m.pos.y - (d.y - 22)) < 30 && m.pos.x < d.x + 150 ? 1 : 0;
        if (!press) continue;
        if (d.near && !d.pulled) { d.pulled = true; if (fx) { fx.sfx('grab'); fx.sfx('boom', 0.35); fx.shake(5); fx.burst(d.x - 75, d.y - 120, 14, ['#ffd27a', '#ff9a4a'], 220); } }
        else if (d.near && d.open >= 1) { m.leaveSurface(); m.pos.x = d.x + 80; m.pos.y = d.y - 24; m.vel.x = m.vel.y = 0; if (fx) fx.sfx('checkpoint'); }
        else if (d.nearIn) { m.leaveSurface(); m.pos.x = d.x - 70; m.pos.y = d.y - 24; m.vel.x = m.vel.y = 0; if (fx) fx.sfx('release', 200); }
      }
    },
    // its music (music.js): the stone's while it rolls, the sanctum's inside, the procession
    // in full on the great stair; elsewhere the level's own, softer
    music(m) {
      if (boulder.state === 'roll' || boulder.state === 'fall') return 'boulder';
      if (inCave(m.pos.x, m.pos.y, 10)) return 'sanctum';
      return m.pos.x > 14400 ? 'temple' : null;
    },
    caves: { rects, doors, hatches: [{ x0: 3940, x1: 4080, y: TOP }, { x0: HX + 50, x1: HX + 210, y: GTOP }], torches: [[3300, F1 - 62], [3850, F1 - 60], [4150, F1 - 60], [4000, TOP + 300], [4480, F1 + 60], [16400, F2 - 62], [16900, F2 - 62], [HX + 100, F2 - 60], [HX + 400, F2 - 60], [HX + 250, GTOP + 420]] },
    inCave,
    /* Inside, the stone is solid all round: a room's walls and its ceiling stop you, and the
       only ways out are the ways in. (Before, a jump went up through a ceiling, the world
       found you inside its stone and set you on top of the pyramid.) A body that was in a
       hollow and would leave it anywhere but an opening slides along the stone instead. */
    confine(m, px, py) {
      const was = rects.some(r => px >= r[0] && px <= r[2] && py >= r[1] && py <= r[3]);
      // And nothing comes in through the stone either: only by an opening. (A lunge at a moth
      // in the sanctum went down through the summit's floor.) sealed: a test's switch, the
      // doorways shut too, as if their risers stood (tools, beatable)
      if (!was) {
        if (!inCave(m.pos.x, m.pos.y)) return;
        const byDoor = openings.some(r => px >= r[0] - 30 && px <= r[2] + 30 && py >= r[1] - 30 && py <= r[3] + 30);
        if (byDoor) { if (this.sealed) { m.pos.x = px; m.vel.x = Math.min(0, m.vel.x); } return; }
        // through the stone: back on top of it (held where it was, it hung there for ever)
        const sy = this.stoneTop(m.pos.x);
        if (sy !== null) { m.pos.y = sy - 22; if (m.vel.y > 0) m.vel.y = 0; } else { m.pos.x = px; m.pos.y = py; }
        if (m.state === 'lunge') { m.state = 'air'; m.lungeBug = null; }
        return;
      }
      const x = m.pos.x, y = m.pos.y;
      if (fits(x, y)) return;
      // in at a doorway's top, the body under the lintel and the head not: it comes down under it
      if (!fits(px, py)) { m.pos.x = Math.max(px, Math.min(x, px + 2)); m.pos.y = Math.max(y, py) + 1.5; if (m.vel.y < 80) m.vel.y = 80; return; }
      if (fits(x, py)) { m.pos.y = py; if (m.vel.y < 0) m.vel.y = 0; }
      else if (fits(px, y)) { m.pos.x = px; m.vel.x = 0; }
      else { m.pos.x = px; m.pos.y = py; m.vel.x = 0; if (m.vel.y < 0) m.vel.y = 0; }
      // fast enough, one step took it up through the ceiling and onto the stair above, and
      // it stood there: put back in the room, it must let go of what it landed on outside
      if (m.state === 'ground' && m.surf && !(m.surf.ch.poly && m.surf.ch.poly.inside)) m.leaveSurface();
      if (m.grab) m.grab = null;
    },
    solidAt(x, y) { return inCave(x, y, 44) ? null : this.stoneTop(x); },
    stoneTop(x) {
      for (const p of solids) {
        if (x < p[0][0] || x > p[p.length - 1][0]) continue;
        let top = null;
        for (let i = 0; i < p.length - 1; i++) { const [ax, ay] = p[i], [bx, by] = p[i + 1]; if (x < ax || x > bx) continue; const y = bx === ax ? Math.min(ay, by) : ay + (by - ay) * (x - ax) / (bx - ax); top = top === null ? y : Math.min(top, y); }
        return top;
      }
      return null;
    },
  };
}
