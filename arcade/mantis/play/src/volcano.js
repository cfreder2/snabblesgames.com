/*
 * The volcano. Level 4. A long time ago: ferns and horsetails, lava where the meadow had
 * water, a mountain erupting on the horizon, and dinosaurs. Its rules, each introduced
 * where it is safe and then tested, with a checkpoint before the test:
 *
 *   1  the fern floor           the lava is death: jump the creek
 *   2  thermals                 heat rises: glide over it and it lifts you. Over fissures in
 *                               the ground first (up onto a mesa), then a lava lake whose
 *                               hot spots hold you up and whose cooler gaps tire your wings
 *   3  lava bombs               the mountain roars, a glow marks where each will land: step
 *                               aside on open ground, then hop stones in a lava river
 *   4  the pterosaur            it circles, screams, folds and dives: strike it as it comes
 *                               and it throws you high. Then a gorge with one over it
 *   5  the sauropod             climb its tail, ride its head up, and jump to the cliff top
 *   6  the tyrannosaur          asleep across the cliff top. Past its nose it wakes and
 *                               runs you down: faster than you walk, slower than you move.
 *                               Chasms in the rock, ferns, horsetails and prey to keep ahead
 *                               on, to a last chasm it cannot cross
 *   7  the eruption             everything at once, down from the cliff to the far side
 *   8  the first flower         a magnolia, one of the earliest flowers there were
 *
 * Ways of prey, kill to kill, each kill throwing you on to the next. None of them carries
 * you over what a set piece is there to test: over the fern floor, high over the first
 * heat (reached only by riding it), down the last hot spot of the lake to its far shore,
 * a long one over the sauropod's valley to its back, and off its head to the cliff top.
 */
import { makeStem, makeBroadleaf, makeBlade, makeGround } from './plants.js';
import { makeBug, makeBomb } from './bugs.js';
import { makeSauropod, neckLift } from './dino.js';
import { makeRex, updateRex, REX } from './trex.js';

const HEAT = 1400;   // the lift at the heart of a thermal, up
const TOP = -806;    // the cliff top, where the tyrannosaur runs
// How far the chase pushed everything after it along: three whole wavelengths of the
// breeze (plants.js), so the plants after it sway exactly as they did before it was here
const D = 5095;

export function buildVolcano() {
  const plants = [];
  const bugs = [];
  const add = p => (plants.push(p), p);
  const L0 = 40;   // lava surface
  const fern = (x, y, len, dir, seed, stalk = 70) => add(makeBroadleaf(x, y, { stalk, len, dir, w: 15, droop: 0.2, seed }));
  // horsetails grow in clumps, behind: scenery, not something to vault on that goes nowhere
  const horsetails = (x, y, seed, n = 4) => { for (let i = 0; i < n; i++) { const b = add(makeBlade(x + (i - n / 2) * 18, y, { height: 150 + ((seed * 37 + i * 53) % 110), lean: (i - n / 2) * 0.05, seed: seed + i, r: 4, curve: 0.01 })); b.decor = true; } };
  const treefern = (x, y, h, seed) => add(makeStem(x, y, { height: h, seed, leaves: false, branches: [
    { at: 0.92, ang: -1.1, len: 120, leafLen: 110 }, { at: 0.95, ang: 1.1, len: 130, leafLen: 110 }, { at: 0.7, ang: 0.9, len: 90, leafLen: 80 }] }));
  const fly = (x, y) => bugs.push(makeBug('fly', x, y));
  const dragon = (x, y) => bugs.push(makeBug('dragonfly', x, y));
  const ptero = (x, y) => bugs.push(makeBug('ptero', x, y));
  const gnat = (x, y) => bugs.push(makeBug('gnat', x, y));
  const moth = (x, y) => bugs.push(makeBug('moth', x, y));
  // a way of prey through the air: kill to kill, each kill throwing you on to the next.
  // Calm flies hold their place, gnats hardly move: a line of them is a path, not a chase
  const way = pts => { for (const [t, x, y] of pts) bugs.push(makeBug(t === 'f' ? 'fly' : t === 'g' ? 'gnat' : t === 'm' ? 'moth' : 'dragonfly', x, y, t === 'f' ? { calm: true } : {})); };
  const bomb = (tx, ty, period, phase) => bugs.push(makeBomb(tx, ty, { period, phase, flight: 1.5, blast: 80 }));
  // a slick rock face, glanced off and never climbed
  const wall = (x, y0, y1) => { const p = [[x, y0], [x, y1]]; p.slick = true; return p; };
  // a block of cliff: rock walls and a flat top
  const mesa = (x0, x1) => [wall(x0, 40, -790), [[x0, -796], [x0 + 30, TOP], [x1 - 30, TOP], [x1, -796]], wall(x1, -790, 40)];

  // ------------------------------------------------------------- ground and lava
  const polys = [
    [[-420, -520], [-420, -60], [-380, 0], [400, 4], [880, -2], [900, 30]],
    [[1150, 30], [1170, 0], [1450, -3], [1470, 30]], [[1550, 30], [1570, -3], [2200, 0]],   // 1-2: fern floor, the fissure, up to the mesa
    wall(2200, 0, -490), [[2200, -496], [2224, -508], [2396, -508], [2420, -496]], wall(2420, -490, 0),   // 2: the mesa: rock, all of it
    [[2420, 0], [2640, -2], [2660, 30]],                                               // 2: past the mesa, to the lake
    [[4340, 30], [4360, 0], [4700, -4], [5000, 2], [5300, 0], [5320, 30]],                       // 3: open ground for the bombs
    [[5610, 30], [5620, -8], [5820, -8], [5830, 30]], [[5970, 30], [5980, -8], [6180, -8], [6190, 30]],   // 3: stones in the river
    [[6380, 30], [6400, 0], [7000, -4], [7290, 2], [7310, 30]],                       // 4: under the pterosaur
    [[7630, 30], [7645, -60], [7775, -60], [7790, 30]], [[7890, 30], [7905, -60], [8075, -60], [8090, 30]],   // 4: spires in the gorge
    [[8340, 30], [8360, 0], [9400, -4], [10380, 2], [10400, 30]],                     // 5: the sauropod's valley                     // 5: the sauropod's valley
    ...mesa(10660, 12050), ...mesa(12230, 12800), ...mesa(13100, 13740), ...mesa(13900, 14700), ...mesa(14950, 15645),   // 6: the chase
    ...mesa(10900 + D, 12400 + D),                                                    // 7: the cliff top, past the last chasm
    [[13990 + D, 30], [14010 + D, 0], [14400 + D, -30], [14900 + D, -50], [15060 + D, -120], [15060 + D, -700]],   // 8
  ];
  const ground = makeGround(polys);
  add(ground);
  const lava = [
    { x0: 890, x1: 1160, y: L0 }, { x0: 1460, x1: 1560, y: L0 }, { x0: 2650, x1: 4350, y: L0 }, { x0: 5310, x1: 6390, y: L0 },
    { x0: 7300, x1: 8350, y: L0 }, { x0: 10390, x1: 10660, y: L0 },
    { x0: 12050, x1: 12230, y: L0 }, { x0: 12800, x1: 13100, y: L0 }, { x0: 13740, x1: 13900, y: L0 }, { x0: 14700, x1: 14950, y: L0 }, { x0: 15645, x1: 10900 + D, y: L0 },
    { x0: 12400 + D, x1: 14000 + D, y: L0 },
  ];

  // ------------------------------------------------------------- the heat
  // Thermals: hot air going up, from `y` to `top`. Over fissures in the ground they are
  // safe to learn on; over the lava lake, hot spots with cooler gaps between. The first
  // rises from a glowing crack you hop, so you go up it as you cross it, and it stops
  // short of the mesa's slick face: the heat carries you up, the rock would not.
  const thermals = [
    { x0: 1450, x1: 1600, y: L0, top: -660 }, { x0: 1550, x1: 2180, y: 0, top: -660, ground: true },
    { x0: 2720, x1: 3170, y: L0, top: -500 }, { x0: 3330, x1: 3780, y: L0, top: -500 }, { x0: 3930, x1: 4320, y: L0, top: -500 },
    { x0: 12640 + D, x1: 13060 + D, y: L0, top: -580 }, { x0: 13340 + D, x1: 13800 + D, y: L0, top: -560 },
  ];
  const liftAt = (x, y, t) => {
    let L = 0;
    for (const th of thermals) {
      if (x < th.x0 || x > th.x1 || y > th.y + 20 || y < th.top) continue;
      const edge = Math.min(1, (x - th.x0) / 50, (th.x1 - x) / 50);
      const up = Math.min(1, (y - th.top) / 160);
      L += HEAT * edge * up * (0.92 + 0.08 * Math.sin(t * 1.3 + x * 0.01));
    }
    return L;
  };

  // ------------------------------------------------------------- 1: the fern floor
  // room between the plants: nothing to tangle in on the way to the creek
  treefern(430, 2, 400, 1);
  // the first prey, over the fern floor where a miss costs nothing: a few behind you as you
  // start, and more round the tree fern's crown, to climb it for
  way([['g', -380, -400], ['f', -310, -440], ['g', -240, -460], ['f', -170, -470], ['g', -100, -460], ['f', -30, -430], ['g', 40, -400]]);
  way([['g', 290, -440], ['g', 380, -500], ['f', 500, -540], ['g', 630, -510], ['f', 760, -430], ['g', 870, -400]]);
  fern(720, 0, 160, -1, 3, 80); horsetails(-200, 0, 2); horsetails(860, -2, 4, 3);
  treefern(1320, -1, 380, 5);

  // ------------------------------------------------------------- 2: thermals
  horsetails(1250, -3, 6); horsetails(2580, -2, 7, 3);
  // Over the top of the heat, out of reach of anything but a ride up it to the top and a
  // lunge from there. Taken going on, the last throws you onto the mesa or just past it,
  // never over the lake
  way([['g', 1500, -770], ['f', 1580, -790], ['g', 1660, -800], ['f', 1740, -800], ['g', 1820, -790]]);
  // the lava lake: in the last hot spot, a way down it for whoever the heat has carried
  // that far, out over the far shore. The cool gaps before it are still yours to glide
  way([['g', 3960, -420], ['f', 4040, -360], ['g', 4120, -300], ['f', 4200, -240], ['g', 4280, -180]]);

  // ------------------------------------------------------------- 3: lava bombs
  treefern(4440, -1, 300, 8);
  bomb(4580, -2, 5.0, 0); bomb(4820, 0, 5.0, 2.2); bomb(5100, 1, 5.0, 3.9);                      // open ground: learn the glow
  // (the stones were 120 wide and the bombs fell on their middles: nowhere to stand. Now
  // each is 200, its bomb on the far half: land on the near half, watch the glow, go)
  bomb(5770, -8, 4.8, 0.0); bomb(6130, -8, 4.8, 1.6);
  horsetails(4380, 0, 9, 3);

  // ------------------------------------------------------------- 4: the pterosaur
  ptero(6860, -250);
  treefern(7060, -3, 340, 10);
  // the gorge: two spires of cooled rock to hop, and the pterosaur over them diving at you
  // as you go: a hop each way, so a hit is not always the lava
  ptero(7920, -300);

  // ------------------------------------------------------------- 5: the sauropod
  // nothing between the checkpoint and its tail: you walk straight to it
  const sauro = add(makeSauropod(9465, 0, { phase: 0 }));
  fern(10250, 1, 160, -1, 13, 60);
  // Over the valley the long way of prey, a highlight: up from the gorge's shore, climbing
  // over the sauropod's tail to a moth above its back, which pops you up to come down on
  // it. It goes nowhere the ground does not: the cliff is still the neck's to reach
  way([['g', 8450, -260], ['f', 8530, -290], ['g', 8610, -320], ['f', 8690, -345], ['g', 8770, -370], ['f', 8850, -390], ['g', 8930, -410],
    ['f', 9010, -430], ['g', 9090, -445], ['f', 9170, -460], ['g', 9250, -475], ['f', 9330, -490], ['m', 9410, -500]]);
  // and off the head as the neck lifts you: a way on to the cliff top, above the leap
  way([['g', 10100, -960], ['f', 10200, -1000], ['g', 10300, -1020], ['f', 10400, -1020], ['g', 10500, -990], ['f', 10600, -950]]);

  // ------------------------------------------------------------- 6: the tyrannosaur
  // It sleeps across the cliff top, its snout at 11560. Past 11760 it wakes. Every chasm
  // is a jump a walker has to stop for; the ferns leaning over them throw you on, the
  // horsetails vault you, and the prey over the gaps carry you if you strike them.
  const rex = makeRex({ sleepX: 11560, wakeX: 11760, y: TOP, stopX: 15675 });
  horsetails(11880, TOP, 20, 3); fern(11990, TOP, 150, 1, 21, 60);
  add(makeBlade(12420, TOP, { height: 300, lean: 0.12, seed: 22 })); horsetails(12600, TOP, 23, 3); fern(12740, TOP, 170, 1, 24, 60);
  fern(13250, TOP, 160, 1, 25, 60); horsetails(13450, TOP, 26, 4); horsetails(13640, TOP, 27, 3);
  horsetails(14060, TOP, 28, 3); horsetails(14300, TOP, 29, 4);
  add(makeBlade(14450, TOP, { height: 320, lean: 0.12, seed: 30 })); fern(14660, TOP, 160, 1, 31, 60);
  // no trunk to land on before the last chasm: a jump off one goes back toward the jaws
  fern(15150, TOP, 160, 1, 32, 60); horsetails(15300, TOP, 33, 4); fern(15605, TOP, 170, 1, 34, 60);
  fly(15690, -880);

  // ------------------------------------------------------------- 7: the eruption
  treefern(11300 + D, -807, 300, 14); fern(11700 + D, -807, 180, 1, 15); treefern(12150 + D, -806, 340, 16);
  bomb(11450 + D, -807, 4.2, 0.5); bomb(11900 + D, -806, 4.2, 2.6); bomb(12260 + D, -806, 4.2, 1.6);
  ptero(13250 + D, -720);
  bomb(14200 + D, -26, 3.8, 0.8); bomb(14450 + D, -32, 3.8, 2.7);

  // ------------------------------------------------------------- 8: the first flower
  horsetails(14300 + D, -26, 17); fern(14520 + D, -40, 170, -1, 18);
  const magnolia = add(makeStem(14700 + D, -45, { height: 520, seed: 19, flower: 330, goal: true, branches: [
    { at: 0.4, ang: -1.0, len: 130 }, { at: 0.62, ang: 1.0, len: 140 }, { at: 0.8, ang: -0.9, len: 110 }] }));

  const checkpoints = [[80, 0], [1200, 0], [2460, 0], [4380, 0], [6430, 0], [8600, 0], [10960, -806], [10960 + D, -806], [14050 + D, -4]].map(([x, y]) => ({ x, y }));
  const hints = [
    { x: 240, y: -250, title: 'THE VOLCANO', line: 'the lava is death · {jump} the creek' },
    { x: 1700, y: -300, title: 'THERMALS', line: 'heat rises from the cracks · {jump} into it and it carries you up' },
    { x: 2480, y: -260, title: 'THE LAVA LAKE', line: 'where it glows, the heat holds you up · over dark crust, glide with {jump}' },
    { x: 4400, y: -260, title: 'LAVA BOMBS', line: 'when the mountain roars, a glow shows where · get out from under it' },
    { x: 6440, y: -270, title: 'PTEROSAUR', line: 'it circles, screams, then dives · {act} it as it comes' },
    { x: 8640, y: -300, title: 'THE SAUROPOD', line: '{up} at its tail to climb on · ride its head up · {jump} to the cliff' },
    { x: 11080, y: -1120, title: 'THE TYRANNOSAUR', line: 'creep past its nose · then run · it is faster than you walk: {jump} and keep jumping' },
    { x: 11000 + D, y: -1080, title: 'THE ERUPTION', line: 'ride the heat down to the far side' },
    { x: 14100 + D, y: -300, title: 'THE FIRST FLOWER', line: '{up} at its stalk and climb to it' },
  ];

  let rumbleT = 3;
  return {
    plants, bugs, water: lava, checkpoints, hints, ground, goal: magnolia.flowers[0],
    theme: 'prehistoric', name: 'THE VOLCANO', goalName: 'THE FIRST FLOWER', liquid: 'lava',
    liftAt, thermals, liftCarries: true, liftRise: 420, sauropod: sauro, neckLift: t => neckLift(t), rex,
    checkpoint: checkpoints[0],
    spawn: { x: 120, y: -40 },
    // on the cliff top the tyrannosaur decides where you come back: never mid-chase
    noFoot: x => x > 11000 && x < 10900 + D,
    killY: 600,
    bounds: { x0: -420, x1: 15060 + D },
    eruptT: 0,
    // the camera: wide for the sauropod (the whole animal, and the cliff it reaches), wider
    // over the lava lakes so the hot spots ahead are in sight
    // the music, at the key moments only: the chase while the tyrannosaur is after you,
    // the eruption at the end; the rest of the volcano is its own rumble
    music(m) {
      if (m.pos.x > 16055) return 'eruption-mantis';
      return ['wake', 'chase', 'wind', 'lunge', 'recover'].includes(rex.state) ? 'rex-chase-mantis' : null;
    },
    frame(m) {
      const { x, y } = m.pos;
      if (x > 8700 && x < 10950 && y > -900) return { zoom: 0.6, ax: 9900, ay: -470, k: 0.45 };
      // the chase: the jaws at the left of the screen, room ahead to see where to go
      if (x > 10900 && x < 10900 + D && y > -1700) {
        if (rex.state === 'sleep') return x < 11900 ? { zoom: 0.72 } : null;
        const sx = rex.x + REX.snout;
        // the head and room ahead of you both in view: wider the further ahead you are
        const span = Math.max(0, x - sx) + 650, zoom = Math.max(0.42, Math.min(0.66, 760 / span));
        return { zoom, ax: sx - 200 + span / 2, ay: TOP - 170, k: 0.85, ease: 2.5, keep: { x: sx - 200 } };
      }
      if (x > 12300 + D && x < 14000 + D) return { zoom: 0.78 };
      if (x > 2600 && x < 4400) return { zoom: 0.82 };
      return null;
    },
    update(dt, t, m, fx) {
      updateRex(rex, dt, t, m, fx, this);
      // the mountain goes up now and then, near or far, and the sky flares with it
      this.eruptT = Math.max(0, this.eruptT - dt * 0.7);
      rumbleT -= dt;
      if (rumbleT <= 0) { rumbleT = 8 + Math.random() * 5; this.eruptT = 1; if (fx) { fx.sfx('boom', 0.25); fx.shake(2); } }
    },
    waterAt(x) {
      for (const w of lava) if (x >= w.x0 && x <= w.x1) return w.y;
      return null;
    },
  };
}
