/*
 * The spore moon. Level 3. A ringed planet in the sky, gravity at a little over half, and
 * pools of acid where the meadow had water. Its rules, each introduced where it is safe
 * and then tested, with a checkpoint before the test:
 *
 *   1  light gravity            you jump higher and fall slower: an island you could not
 *                               reach at home
 *   2  puffballs                land on one and it throws you up; hold jump for higher
 *   3  spore geysers            they blow on a beat: glide into one and ride it up
 *   4  tendrils                 floating islands trail them over the acid: swing on
 *   5  air jellies              drifting prey over the void: a kill pops you upward
 *   6  everything at once
 *   7  the high tendrils        tendrils too high for a glide: a puffball in the acid
 *                               throws you up to them
 *   8  the spore drift          a geyser over a sea four glides wide: the low way is two
 *                               clusters of big puffballs; the high way, from the top of
 *                               the geyser, is the longest line of drifters on the moon
 *   9  the star bloom           the goal
 *
 * Prey is never the only way across. Every gap has its platforming (a puffball, a geyser,
 * a tendril) and the bot crosses the whole moon with every bug taken away. Lines run above
 * the route, or start where a move has already put you in the air. A chain is fast (each
 * kill adds to the throw) and the throw is long in this gravity, so where a line ends
 * there is a shelf, a ledge or a puffball cluster to come down on.
 *
 * In this gravity a running jump and glide carries about 1,050 units (850 at home), so a
 * test that wants another move is wider than that.
 */
import { makeStem, makeBlade, makeVine, makeGround, makeCap } from './plants.js';
import { makeBug } from './bugs.js';

const GRAVITY = 0.55;
const LIFT = 2600;   // up, at the heart of a geyser that is blowing

export function buildAlien() {
  const plants = [];
  const bugs = [];
  const add = p => (plants.push(p), p);
  const A0 = 40;   // acid surface
  const cap = (x, y, o = {}) => add(makeCap(x, y, Object.assign({ stalk: 90, w: 120, bounce: 900 }, o)));
  const tendril = (x, y, len, seed) => add(makeVine(x, y, { len, seed, leaves: true }));
  const jelly = (x, y) => bugs.push(makeBug('jelly', x, y));
  const stalk = (x, y, h, seed, br, flower = 0) => add(makeStem(x, y, { height: h, seed, flower, branches: br || [] }));
  // a floating island: walkable on top (and passed through from below), rock beneath
  const island = (x0, x1, y, depth = 90) => { const p = [[x0, y + 8], [x0 + 24, y], [x1 - 24, y - 2], [x1, y + 8]]; p.under = depth; return p; };

  // ------------------------------------------------------------- ground, islands, acid
  const ground = add(makeGround([
    [[-420, -520], [-420, -60], [-380, 0], [500, 2], [1080, -4], [1100, 30]],
    island(560, 880, -330, 80),                                     // 1: the first island
    [[1660, 30], [1690, 0], [2280, -2], [2300, 30]],                 // 2: the cap meadow
    island(1840, 2160, -640, 90),                                   // 2: only a held bounce reaches it
    [[3560, 30], [3590, 0], [4560, -4], [4580, 30]],                 // 3: the first geyser's ground
    island(4040, 4380, -700, 110),                                  // 3: where it takes you
    [[4760, 30], [4790, 0], [5940, -2], [5960, 30]],                 // 3: the vent's outcrop in the acid
    island(5920, 6200, -850, 110),                                  // 3: only from the top of the geyser
    [[6260, 30], [6290, 0], [6900, -4], [6920, 30]],                 // 4: the tendrils' bank
    island(6420, 6700, -720, 100),                                  // 4: a practice tendril over ground
    island(7340, 7520, -760, 90), island(7880, 8060, -780, 90), island(8420, 8600, -760, 90),
    [[8960, 30], [8990, 0], [9600, -4], [9620, 30]],                 // 5: the jellies' bank
    [[11320, 30], [11350, 0], [12200, -2], [12220, 30]],             // 6: the gauntlet's middle
    island(11300, 11940, -330, 70),                                 // 6: a shelf over the bank, where a chain off the jellies comes down
    island(12420, 12660, -560, 90),
    [[13300, 30], [13330, 0], [14380, -2], [14400, 30]],             // 7: the high tendrils' bank
    island(12980, 14060, -620, 80),                                 // 7: a long ledge over it, where a chain from the gauntlet comes down
    island(15660, 15840, -1000, 90), island(16200, 16380, -1020, 90), island(16740, 16920, -1000, 90),   // 7: the high tendrils hang from these
    [[17240, 30], [17270, 0], [19100, -4], [19120, 30]],             // 8: the drift's bank and its geyser
    island(17100, 17980, -720, 80),                                 // 7: where a hard swing off the last tendril comes down
    [[22550, 30], [22580, 0], [23220, -4], [23280, -80], [23280, -900]],   // 9: the bloom's shore
  ]));
  const acid = [
    { x0: 1090, x1: 1670, y: A0 }, { x0: 2290, x1: 3570, y: A0 }, { x0: 4570, x1: 6270, y: A0 },
    { x0: 6910, x1: 8970, y: A0 }, { x0: 9610, x1: 11330, y: A0 }, { x0: 12210, x1: 13310, y: A0 }, { x0: 14390, x1: 17250, y: A0 },
    { x0: 19110, x1: 22560, y: A0 },
  ];

  // ------------------------------------------------------------- the geysers
  // Each blows on its own beat: a tell (the vent glows and puffs), then a column of spores
  // rising to `top`, for `on` seconds of every `period`.
  const geysers = [
    { x: 3800, y: 0, w: 110, top: -900, period: 4.2, phase: 0, tell: 1.0, on: 2.2 },
    { x: 5720, y: -2, w: 150, top: -1000, period: 4.6, phase: 1.3, tell: 1.0, on: 2.4 },
    { x: 12000, y: -2, w: 110, top: -980, period: 4.4, phase: 2.0, tell: 1.0, on: 2.4 },
    { x: 18900, y: -3, w: 110, top: -1120, period: 4.4, phase: 0.6, tell: 1.0, on: 2.6 },     // 7: into the drift
  ];
  const geyserState = (g, t) => {
    const s = ((t + g.phase) % g.period + g.period) % g.period;
    // the tell runs up to the blow; the blow eases in and out
    const tell = s > g.period - g.tell ? (s - (g.period - g.tell)) / g.tell : 0;
    const on = s < g.on ? Math.min(1, s / 0.25, (g.on - s) / 0.35) : 0;
    return { tell, on, s };
  };
  const liftAt = (x, y, t) => {
    let L = 0;
    for (const g of geysers) {
      const dx = Math.abs(x - g.x);
      if (dx > g.w * 0.6 || y > g.y + 10 || y < g.top) continue;
      const st = geyserState(g, t);
      if (st.on <= 0) continue;
      const across = Math.max(0, 1 - (dx / (g.w * 0.6)) ** 2);
      const up = Math.min(1, (y - g.top) / 220);   // it thins out toward its top
      L += LIFT * st.on * across * up;
    }
    return L;
  };

  // ------------------------------------------------------------- 1: light gravity
  stalk(-140, 2, 260, 1, [{ at: 0.6, ang: 1.0, len: 110 }], 190);
  add(makeBlade(980, -2, { height: 200, seed: 2, lean: 0.1 }));
  jelly(720, -520);
  // drifters out of the plain route's reach, over the tops of the moves: rewards for a
  // held bounce or a strike off the top of a geyser
  for (const [x, y] of [[2000, -900], [2980, -1100], [3340, -1100], [3800, -1160], [5720, -1270], [12000, -1250]]) jelly(x, y);

  // ------------------------------------------------------------- 2: puffballs
  cap(1820, 0, { stalk: 70, w: 130, hue: 1 });          // over ground: bounce, and hold jump for the island
  stalk(2050, -2, 300, 3, [{ at: 0.55, ang: 1.0, len: 120 }], 300);
  // across the acid: four, broad and close (new players fell between three narrow ones)
  cap(2520, A0, { stalk: 120, w: 170 });
  cap(2810, A0, { stalk: 150, w: 165 });
  cap(3100, A0, { stalk: 140, w: 165 });
  cap(3380, A0, { stalk: 125, w: 160 });

  // ------------------------------------------------------------- 3: spore geysers
  stalk(4000, -2, 220, 5, [{ at: 0.6, ang: 1.0, len: 100 }]);   // clear of the vent: nothing hangs over a geyser
  stalk(4470, -2, 280, 6, [{ at: 0.5, ang: 1.0, len: 110 }], 190);
  cap(4640, A0, { stalk: 70, w: 150 });                  // a short jump off the island comes down on this, and goes on
  // (the vent stands well in on a wide outcrop, and blows wide: a jump off the island
  // lands short of it or on it, and walks back to it)
  jelly(4300, -820);

  // ------------------------------------------------------------- 4: tendrils
  tendril(6560, -716, 380, 11);                          // practice, over ground
  tendril(7430, -755, 420, 12);
  tendril(7970, -775, 440, 13);
  tendril(8510, -755, 420, 14);
  stalk(9180, -2, 320, 15, [{ at: 0.6, ang: 1.0, len: 120 }], 300);

  // ------------------------------------------------------------- 5: air jellies
  cap(10170, A0, { stalk: 70, w: 220, bounce: 950, hue: 1 });   // under the end of the jellies' line: where a chain that ends there comes down
  cap(10660, A0, { stalk: 50, w: 300, bounce: 1050 });                 // the way across without them: a puffball where a glide comes down
  // the first over ground, for practice; the line ends a third of the way over, and its
  // throw comes down on the gauntlet's bank: the rest is the puffball's
  for (const [x, y] of [[9420, -260], [9640, -300], [9860, -340], [10080, -320], [10300, -300]]) jelly(x, y);

  // ------------------------------------------------------------- 6: everything at once
  cap(11500, -2, { stalk: 60, w: 120 });
  for (const [x, y] of [[12120, -560], [12340, -600], [12560, -660], [12780, -620], [13000, -560]]) jelly(x, y);   // above the route, to the ledge
  tendril(12540, -556, 380, 21);
  cap(12900, A0, { stalk: 150, w: 120 });

  // ------------------------------------------------------------- 7: the high tendrils
  // Three tendrils hang from islands too high for any glide to reach: only the puffball in
  // the acid throws you up to them. Catch the first on the way up, swing on along them,
  // and let go over the acid toward the far bank.
  stalk(13620, -2, 300, 31, [{ at: 0.55, ang: 1.0, len: 120 }]);
  // (a third of all the moon's deaths were here: one puffball 950 out, 200 wide, and a
  // glide that came down a body short of it. Now a hop to a first one that throws you on
  // to the big one, and the big one broader)
  cap(14770, A0, { stalk: 80, w: 190, bounce: 1000, hue: 1 });
  cap(15310, A0, { stalk: 50, w: 290, bounce: 1300 });   // where a glide off the bank comes down: a big one
  tendril(15750, -995, 400, 45);
  tendril(16290, -1015, 420, 46);
  tendril(16830, -995, 400, 47);

  // ------------------------------------------------------------- 8: the spore drift
  // The geyser carries you up over a sea of acid four glides wide. The low way across is
  // two clusters of big puffballs, each where a glide comes down. The high way is the
  // drifters, in one long line from the top of the geyser, falling gently: every kill sends
  // you on to the next, the jellies pop you back up. Its throw comes down on the far
  // cluster or the shore.
  stalk(17860, -2, 220, 33, [{ at: 0.6, ang: -1.0, len: 100 }], 190);
  const drift = [
    ['jelly', 19060, -960], ['gnat', 19260, -1000], ['gnat', 19460, -990], ['jelly', 19660, -960],
    ['moth', 19860, -960], ['gnat', 20060, -950], ['jelly', 20260, -920], ['gnat', 20460, -920],
    ['moth', 20660, -900], ['gnat', 20860, -880], ['jelly', 21060, -850], ['gnat', 21260, -840],
    ['moth', 21460, -800], ['jelly', 21660, -760], ['gnat', 21860, -740],
  ];
  // and over the geyser's top, out of reach of a plain ride: a strike up off the top of it
  // starts a higher strand that comes down into the line
  for (const [type, x, y] of [['jelly', 18900, -1390], ['gnat', 19100, -1420], ['moth', 19300, -1440],
    ['gnat', 19500, -1420], ['jelly', 19700, -1390]]) bugs.push(makeBug(type, x, y, { calm: true }));
  for (const [type, x, y] of drift) bugs.push(makeBug(type, x, y, { calm: true }));
  // past a gap and higher, a few more over the far puffballs: for a bounce off them
  for (const [type, x, y] of [['gnat', 21960, -1100], ['moth', 22180, -1090], ['gnat', 22400, -1060],
    ['jelly', 22620, -1040], ['gnat', 22840, -1000]]) bugs.push(makeBug(type, x, y, { calm: true }));
  // the low way: two clusters of big puffballs in the acid, each where a glide comes down
  // (the first runs on far enough to catch a hard swing off the last tendril, too)
  cap(19520, A0, { stalk: 40, w: 260, bounce: 1300, hue: 1 }); cap(19820, A0, { stalk: 60, w: 300, bounce: 1300 }); cap(20140, A0, { stalk: 80, w: 300, bounce: 1300, hue: 1 }); cap(20470, A0, { stalk: 50, w: 280, bounce: 1300 });
  cap(21330, A0, { stalk: 50, w: 280, bounce: 1300 }); cap(21620, A0, { stalk: 70, w: 300, bounce: 1300, hue: 1 }); cap(21930, A0, { stalk: 60, w: 300, bounce: 1300 });

  // ------------------------------------------------------------- 9: the star bloom
  stalk(22780, -2, 300, 43, [{ at: 0.55, ang: 1.0, len: 120 }]);
  const bloom = add(makeStem(23040, -3, { height: 680, seed: 32, flower: 185, goal: true, branches: [
    { at: 0.35, ang: -1.0, len: 140 }, { at: 0.55, ang: 1.0, len: 150 }, { at: 0.75, ang: -1.0, len: 120 }] }));
  jelly(22900, -520);
  jelly(23150, -820);   // high over the shore: for a chain that comes in high

  const checkpoints = [80, 1700, 3600, 6300, 9000, 11360, 13340, 17300, 22920].map(x => ({ x, y: 0 }));
  const hints = [
    { x: 240, y: -250, title: 'LIGHT GRAVITY', line: 'you jump higher and fall slower · {jump} up to the island' },
    { x: 1760, y: -260, title: 'PUFFBALLS', line: 'land on one and it throws you up · hold {jump} to go higher' },
    { x: 3640, y: -300, title: 'SPORE GEYSERS', line: 'it glows, then blows · stand in it and it throws you up · {jump} to glide off the top' },
    { x: 6330, y: -280, title: 'TENDRILS', line: 'jump into one to catch it · {jump} off on the upswing' },
    { x: 9060, y: -240, title: 'AIR JELLIES', line: 'they drift over the void · {act} one and it pops you up · or glide to the puffball' },
    { x: 11400, y: -280, title: 'ALL OF IT', line: 'bounce · ride · catch · strike' },
    { x: 13420, y: -300, title: 'THE HIGH TENDRILS', line: 'too high to glide to · let the puffball throw you up to them' },
    { x: 17360, y: -300, title: 'THE SPORE DRIFT', line: 'ride the geyser · bounce from puffball to puffball · or {act} from drifter to drifter' },
    { x: 22960, y: -300, title: 'THE STAR BLOOM', line: '{up} at its stalk and climb to it' },
  ];

  return {
    plants, bugs, water: acid, checkpoints, hints, ground, goal: bloom.flowers[0],
    theme: 'alien', name: 'THE SPORE MOON', goalName: 'THE STAR BLOOM', liquid: 'acid',
    gravity: GRAVITY, liftAt, geysers, geyserState, liftCarries: true, liftLaunch: 900, liftRise: 760,
    capSpark: '#ffb070',
    checkpoint: checkpoints[0],
    spawn: { x: 120, y: -40 },
    killY: 600,
    bounds: { x0: -420, x1: 23280 },
    // the camera: wider in a geyser's column, so its top and what it reaches are in sight
    frame(m) {
      for (const g of geysers) if (Math.abs(m.pos.x - g.x) < 320 && m.pos.y < g.y - 60) return { zoom: 0.72 };
      return null;
    },
    update(dt, t, m, fx) {
      // the geysers' tell and blow are heard as they happen
      for (const g of geysers) {
        const s = geyserState(g, t);
        const near = Math.abs(m.pos.x - g.x) < 900;
        if (fx && near && s.on > 0 && !g.blowing) fx.sfx('geyser');
        g.blowing = s.on > 0;
      }
    },
    waterAt(x) {
      for (const w of acid) if (x >= w.x0 && x <= w.x1) return w.y;
      return null;
    },
  };
}
