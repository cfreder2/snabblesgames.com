/*
 * World -1: the meadow's secret (level.js), reached only through hyperspace from the
 * saucer on the moon rock high above the one-vine chasm. A jungle on the sides of
 * mountains, under a sky that will not keep still, a far city of domes and spires on the
 * hills. Everything the meadow taught, once over, somewhere else entirely.
 *
 *   1  the landing                 jungle floor, giant fronds to rebound off
 *   2  the river                   a jump, or a frond in the water
 *   3  the foothill                up the slope, prey in the trees
 *   4  the gorge                   one vine from a mountain tree, over the gorge
 *   5  the mountainside            a stalk to climb, ledges up the face
 *   6  the long glide              from the top ledge down the valley, prey to chain
 *   7  the canopy                  vine after vine over the jungle pool
 *   8  the hilltop                 the flower
 */
import { makeStem, makeBroadleaf, makeBlade, makeBough, hangVine, makeGround } from './plants.js';
import { makeBug } from './bugs.js';

export function buildMinus() {
  const plants = [];
  const bugs = [];
  const add = p => (plants.push(p), p);
  const W0 = 40;
  const bug = (type, x, y) => bugs.push(makeBug(type, x, y));
  const calm = (type, x, y) => bugs.push(makeBug(type, x, y, { calm: true }));
  const tree = (x, h, seed) => { const t = add(makeStem(x, 0, { height: h, r: 18, seed, leaves: false, stiff: 3, branches: [] })); t.decor = true; t.static = true; return t; };
  const island = (x0, x1, y, depth = 120) => { const p = [[x0, y + 8], [x0 + 24, y], [x1 - 24, y - 2], [x1, y + 8]]; p.under = depth; return p; };

  // ------------------------------------------------------------- ground, ledges, water
  const ground = add(makeGround([
    [[-420, -520], [-420, -60], [-380, 0], [600, 2], [1100, -4], [1300, 2], [1320, 30]],                 // 1
    [[1700, 30], [1730, 2], [2000, -40], [2300, -170], [2560, -240], [2620, -236], [2640, 30]],          // 3: the foothill
    // 5: the mountainside, up from the gorge to a cliff over the valley
    [[3560, 30], [3590, 0], [4300, -4], [4560, -120], [4800, -260], [5050, -400], [5320, -560], [5560, -690], [5620, -696], [5650, -640], [5660, 30]],
    island(4700, 4960, -520, 100),   // 5: a shelf off the path, prey above it                  // 5: the ledges
    [[6420, 30], [6450, 0], [7000, -4], [7020, 30]],                                                     // 6: where the glide comes down
    [[8100, 30], [8130, 0], [8500, -60], [8800, -150], [9100, -150], [9160, -80], [9160, -700]],          // 8: the hilltop
  ]));
  const water = [
    { x0: 1310, x1: 1710, y: W0 },     // 2
    { x0: 2630, x1: 3570, y: W0 },     // 4: the gorge (940)
    { x0: 5650, x1: 6430, y: W0 },     // 6: the valley under the glide
    { x0: 7010, x1: 8110, y: W0 },     // 7: the jungle pool
  ];

  // ------------------------------------------------------------- 1: the landing
  tree(-200, 700, 1); tree(900, 820, 2);
  add(makeBroadleaf(500, 2, { stalk: 90, len: 200, dir: 1, seed: 3 }));
  add(makeStem(900, 0, { height: 360, seed: 4, branches: [{ at: 0.5, ang: -1.0, len: 140 }, { at: 0.75, ang: 1.0, len: 150 }] }));
  bug('fly', 760, -420); bug('moth', 1060, -360);

  // ------------------------------------------------------------- 2: the river
  add(makeBroadleaf(1500, W0, { stalk: 120, len: 220, dir: 1, seed: 5 }));
  bug('dragonfly', 1520, -300);

  // ------------------------------------------------------------- 3: the foothill
  add(makeStem(2050, -40, { height: 300, seed: 6, branches: [{ at: 0.6, ang: 1.0, len: 120 }] }));
  add(makeBlade(2380, -180, { height: 220, seed: 7, lean: -0.1 }));
  for (let i = 0; i < 4; i++) calm('fly', 2150 + i * 110, -520 - i * 30);

  // ------------------------------------------------------------- 4: the gorge
  tree(2700, 900, 8);
  const span = add(makeBough(2710, -760, { len: 640, dir: 1, ang: 0.03, curve: -0.004, r: 16, stiff: 30 }));
  hangVine(span, 7, 440, 9);
  bug('moth', 3150, -520); bug('fly', 3400, -380);

  // ------------------------------------------------------------- 5: the mountainside
  add(makeStem(4220, -4, { height: 520, seed: 10, branches: [{ at: 0.45, ang: -1.0, len: 140 }, { at: 0.7, ang: 1.0, len: 160 }, { at: 0.88, ang: -0.9, len: 120 }] }));
  bug('fly', 4820, -720); bug('fly', 5200, -760); bug('moth', 5480, -900);

  // ------------------------------------------------------------- 6: the long glide
  // off the top ledge, down the valley: prey to chain on the way, a dragonfly to throw you on
  [[5760, -910], [5920, -860], [6080, -800], [6240, -730]].forEach(([x, y], i) => calm(i === 3 ? 'dragonfly' : 'fly', x, y));
  add(makeBlade(6900, -4, { height: 300, seed: 12, lean: 0.12 }));

  // ------------------------------------------------------------- 7: the canopy
  tree(6980, 900, 13);
  const canopy = add(makeBough(6990, -780, { len: 1140, dir: 1, ang: 0.02, curve: -0.003, r: 18, stiff: 40 }));
  [4, 9, 14].forEach((k, i) => hangVine(canopy, k, [380, 420, 380][i], 14 + i));
  bug('fly', 7500, -380); bug('moth', 7800, -420);

  // ------------------------------------------------------------- 8: the hilltop
  tree(8300, 760, 17);
  add(makeStem(8450, -50, { height: 260, seed: 18, branches: [{ at: 0.6, ang: 1.0, len: 120 }] }));
  const goalStem = add(makeStem(8900, -150, { height: 560, seed: 19, flower: 290, goal: true, branches: [
    { at: 0.4, ang: -1.0, len: 140 }, { at: 0.6, ang: 1.05, len: 150 }, { at: 0.8, ang: -1.0, len: 120 }] }));

  const checkpoints = [80, 1760, 2480, 3640, 6500, 8180].map(x => ({ x, y: 0 }));
  const hints = [
    { x: 240, y: -260, title: 'WORLD −1', line: 'you are not on any map · find the flower' },
    { x: 2560, y: -560, title: 'THE GORGE', line: 'the vine from the mountain tree' },
    { x: 5420, y: -970, title: 'THE VALLEY', line: 'hold {jump} and glide · strike the prey on the way down' },
  ];

  return {
    plants, bugs, water, checkpoints, hints, ground, goal: goalStem.flowers[0],
    theme: 'sakaar', name: 'WORLD −1', goalName: 'THE FLOWER OF −1', subtitle: 'somewhere else',
    checkpoint: checkpoints[0],
    spawn: { x: 120, y: -40 },
    killY: 600,
    bounds: { x0: -420, x1: 9160 },
    waterAt(x) {
      for (const w of water) if (x >= w.x0 && x <= w.x1) return w.y;
      return null;
    },
  };
}
