/*
 * The harbour. Level 5: the Caribbean in the age of sail, at the golden hour. Green
 * volcanic peaks across the bay, a town of red roofs, turquoise water, sand, palms and
 * bougainvillea, and a pirate ship at anchor. Ships ride the swell: their decks roll under
 * you and carry you, their masts sway and bend, their rigging swings and their sails hang
 * from the yards. Palms drop coconuts that clatter about.
 *
 *   1  the beach                palms, their fronds springy, their coconuts loose
 *   2  the rowing boat          it rocks: a deck that moves, carrying you with it
 *   3  the galleon              climb its hull, walk the rolling decks, climb the masts,
 *                               swing from the ropes of the yards
 *   4  the pirate ship          the only way on: past her is open sea. Board her and she
 *                               weighs anchor and sails out of the harbour, the camera
 *                               pulling back to hold her. A navy ship gives chase: its shots
 *                               come flat and fast across the deck at the height you are
 *                               (a warning glows at the edge of the screen first), and you
 *                               dodge them up and down the masts. Sharks keep pace and leap
 *                               at the deck
 *   5  lost at sea              out of sight of land she is hit and goes down, bow first;
 *                               climb her mainmast as the sea comes up it, sharks below
 *   6  the long way to shore    at the last a way of flies, a long one, and a shaped one: up
 *                               from her masthead into the clouds, a weave among them, a gap
 *                               to glide, a dragonfly to throw you on, and down to an island
 *                               under a rainbow, the treasure on its beach. Flocks of seabirds
 *                               cross your path: they are only birds
 */
import { makePalm, makeStem, makeGround } from './plants.js';
import { makeBug, makeShark } from './bugs.js';
import { makeShip } from './ship.js';
import { hangCoconuts, updateCoconuts } from './coconuts.js';

const W0 = 40;   // the water

// the voyage: where the pirate ship lies at anchor, how far she sails and how fast, and
// how far beyond where she goes down the island is (out of sight at sea)
const PX = 3852, VOYAGE = 5000, SPEED = 230, SHORE_GAP = 3700;
const SINK_T = 17, DEPTH = 1320, LIST = 0.22;
// when, going down, the way to shore is called (it used to appear, whole, at 0.7)
const WAY_CALL = 0.4;
const CHASE = 3500;          // the navy ship, astern: centre to centre, a ship and a half clear of her
const SHOT_EVERY = [1.05, 0.5], SHOT_WARN = 0.8, SHOT_SPEED = 1750;   // between shots, early and late in the chase
// how far a ball carries before it drops: the whole of her rig from a ship and a half astern,
// and no further. While the navy is still coming up, her shots fall short into the sea
const RANGE = 4300;

export function buildHarbour() {
  const plants = [];
  const bugs = [];
  const coconuts = [];
  const add = p => (plants.push(p), p);
  const fly = (x, y) => bugs.push(makeBug('fly', x, y));
  // a ship and its rig: the hull before the rig, so it moves first
  const ship = (cx, o) => { const h = add(makeShip(cx, W0, o)); for (const r of h.ship.rig) add(r); return h; };
  // bougainvillea: a low bush, its branches tipped with pink
  const bougainvillea = (x, y, seed) => {
    // woody: thick and stiff for its size. As thin as its height alone made it (r 1.9),
    // a mantis walking on it was thrown about at 400 a second, like riding a bull
    const b = add(makeStem(x, y, { height: 130 + seed * 7 % 40, seed, r: 5, stiff: 3, lean: (seed % 3 - 1) * 0.2, branches: [
      { at: 0.45, ang: -1.1, len: 70, flower: 318 }, { at: 0.6, ang: 1.0, len: 80, flower: 325 }, { at: 0.8, ang: -0.7, len: 60, flower: 312 }, { at: 0.9, ang: 0.8, len: 50, flower: 330 }] }));
    for (const f of b.flowers) f.small = true;
    return b;
  };
  const palm = (x, y, h, seed, lean, nuts = 3) => { const p = add(makePalm(x, y, { height: h, lean, seed, curve: lean > 0 ? -0.05 : 0.05 })); hangCoconuts(p, nuts, coconuts); return p; };
  // a galleon's rig: mizzen, main (with the black flag), fore, and the bowsprit
  const rig = (s, flag = true) => [
    { x: -540, h: 640, seed: s, yards: [{ at: 0.55, len: 170, ropes: [0, 260] }, { at: 0.82, len: 120 }] },
    // the mainmast, a crow's nest at its top: a stiff, flat platform to stand on
    { x: -40, h: 1100, seed: s + 1, flag, yards: [{ at: 0.4, len: 300, ropes: [360, 360] }, { at: 0.64, len: 240, ropes: [0, 300] }, { at: 0.83, len: 160 }, { at: 1, len: 110, nest: true }] },
    { x: 470, h: 880, seed: s + 2, yards: [{ at: 0.45, len: 260, ropes: [0, 420] }, { at: 0.75, len: 190 }] },
    { x: 690, h: 420, seed: s + 3, lean: 1.15, r: 10, yards: [] },
  ];

  /* The secret: from the galleon's flag, a stair of calm bugs up into the sky and over the
     pirate ship's, to a cloud with a castle on it and a giant, who gives you a bubble: it
     takes one cannonball or one shark's bite for you, and pops. Nothing says it is there. */
  const CLOUD = { x0: 3180, x1: 3880, y: -2420, giant: 3400, castle: 3700 };
  const SKY_STAIR = Array.from({ length: 9 }, (_, k) => [2080 + k * 137, -1420 - k * 114]);

  // where she goes down, and the island beyond
  const WRECK = PX + VOYAGE, SHORE = WRECK + 712 + SHORE_GAP;

  // ------------------------------------------------------------- ground: the beach, the island
  // the lagoon's islets: little humps of sand, each a step across the water
  const ISLETS = [[-3060, 150], [-2720, 190], [-2390, 130], [-2110, 160]];
  const islet = ([c, w]) => [[c - w / 2 - 30, 70], [c - w / 2, 12], [c - w / 4, -6], [c + w / 4, -6], [c + w / 2, 12], [c + w / 2 + 30, 70]];
  // crates on the quay: [centre x, width, height], stacked by being taller; each is ground
  const CRATES = [[-1480, 90, 80], [-1390, 80, 150], [-1060, 100, 90], [-760, 80, 70]];
  const QUAY = -40;
  const crate = ([x, w, h]) => Object.assign([[x - w / 2, QUAY], [x - w / 2, QUAY - h], [x + w / 2, QUAY - h], [x + w / 2, QUAY]], { paved: true });
  const polys = [
    // 0: the shore where you begin: jungle down to the sand, the sand down to the lagoon
    // (behind you at the start, the jungle hillside rising away: no edge of the world)
    [[-6600, -1400], [-6600, -760], [-6200, -640], [-5800, -470], [-5450, -270], [-5150, -110], [-4900, -20], [-4760, 0], [-3420, 0], [-3370, 22], [-3330, 70]],
    ...ISLETS.map(islet),
    // 1: the quay (paved, at QUAY) down to the beach, sloping into the sea
    Object.assign([[-1990, 70], [-1960, QUAY], [-470, QUAY], [-430, 0], [480, 0], [560, 14], [640, 40], [700, 70]], { paved: true }),
    ...CRATES.map(crate),
    [[SHORE - 80, 70], [SHORE, 30], [SHORE + 120, 0], [SHORE + 1000, -10], [SHORE + 1100, -400]],   // 6: the island's beach
    // a secret: a cloud high over the pirate ship, a castle on it and a giant (see SKY)
    Object.assign([[CLOUD.x0, CLOUD.y + 50], [CLOUD.x0 + 50, CLOUD.y + 15], [CLOUD.x0 + 150, CLOUD.y], [CLOUD.x1 - 280, CLOUD.y - 5], [CLOUD.x1 - 80, CLOUD.y + 5], [CLOUD.x1, CLOUD.y + 40]], { cloud: true }),
  ];
  const ground = makeGround(polys);
  add(ground);
  const water = [{ x0: -3360, x1: -1975, y: W0 }, { x0: 630, x1: SHORE + 60, y: W0 }];

  for (const [x, y] of SKY_STAIR) bugs.push(makeBug(bugs.length % 3 ? 'gnat' : 'fly', x, y, { calm: true }));

  // ------------------------------------------------------------- 0: the shore and the lagoon
  // crabs on the sand (prey: they scuttle from you), gulls perched (they fly up as you come),
  // butterflies over the flowers, palms on some islets
  const crab = (x, gy, range) => bugs.push(makeBug('crab', x, gy - 9, { gy, range }));
  const gulls = [];
  const gull = (x, y, face = 1) => gulls.push({ x, y, hx: x, hy: y, face, state: 'perch', t: 0, ph: x * 0.13, vx: 0, vy: 0 });
  // the hillside behind the start
  bougainvillea(-5600, -365, 18); bougainvillea(-5000, -64, 19); bougainvillea(-6000, -555, 20);
  palm(-4560, 0, 480, 21, 0.1); palm(-3760, 0, 460, 23, 0.18);
  bougainvillea(-4380, 0, 15); bougainvillea(-3960, 0, 16); bougainvillea(-3620, 0, 17);
  crab(-4280, 0, 110); crab(-3880, 0, 150); crab(-3560, 0, 70);
  bugs.push(makeBug('moth', -4380, -190), makeBug('moth', -3960, -210));
  fly(-4050, -300); fly(-3700, -380);
  gull(-4020, 0, -1); gull(-3460, 0, 1);
  ISLETS.forEach(([c, w], i) => {
    // a palm on every other islet (the crabs' ones: they climb them); the rest bare sand and gulls
    if (i === 1) palm(c + 20, -6, 250 + (i * 37) % 70, 30 + i, -0.18, 2);
    if (i % 2) crab(c, -6, w / 2 - 25); else gull(c + w / 3, -6, i ? 1 : -1);
  });
  fly(-3260, -190); fly(-2890, -230); fly(-2550, -200); fly(-2250, -240);
  bugs.push(makeBug('dragonfly', -2000, -300));

  // ------------------------------------------------------------- 0b: the quay
  const props = [
    { kind: 'quay', x0: -1975, x1: -470, y: QUAY, bottom: W0 + 70 },
    ...CRATES.map(([x, w, h]) => ({ kind: 'crate', x, y: QUAY, w, h })),
    { kind: 'barrel', x: -1690, y: QUAY }, { kind: 'barrel', x: -1650, y: QUAY }, { kind: 'barrel', x: -1230, y: QUAY }, { kind: 'barrel', x: -560, y: QUAY },
    { kind: 'bollard', x: -1900, y: QUAY }, { kind: 'bollard', x: -1150, y: QUAY },
    { kind: 'lantern', x: -1800, y: QUAY }, { kind: 'lantern', x: -900, y: QUAY },
  ];
  crab(-1600, QUAY, 60); crab(-900, QUAY, 90); crab(150, 0, 140);
  gull(-1390, QUAY - 150, 1); gull(-1060, QUAY - 90, -1); gull(-620, QUAY, 1);
  fly(-1250, -280); fly(-700, -320);
  bugs.push(makeBug('moth', -300, -200));

  // ------------------------------------------------------------- 1: the beach
  palm(330, 0, 380, 2, -0.16);
  // the bushes away from where you start: begun at the palm's foot, you started on a plant
  bougainvillea(-230, 0, 11); bougainvillea(-90, 0, 12);
  fly(250, -300);

  // ------------------------------------------------------------- 2: the rowing boat
  ship(860, { kind: 'boat', roll: 0.08, heave: 5, period: 3.2, phase: 0.6 });

  // ------------------------------------------------------------- 3: the galleon
  ship(1900, { roll: 0.035, heave: 9, period: 7, phase: 0, masts: rig(4, 'union') });   // a British merchantman
  fly(1760, -760); fly(2150, -620); fly(2420, -900);

  // ------------------------------------------------------------- 4: the pirate ship, and her pursuer
  const pirate = ship(PX, { roll: 0.04, heave: 10, period: 7.8, phase: Math.PI, dark: true, masts: rig(9) });
  // the navy ship: built far astern, out of the way (beyond the start of the level), brought
  // up when the chase begins
  const navy = ship(PX - CHASE - 9000, { roll: 0.03, heave: 8, period: 6.6, phase: 1.3, masts: rig(14, 'union') });
  fly(2880, -420); fly(3700, -800);
  // sharks keep pace with her, their circles centred on her as she sails
  const sharks = [[-500, 260, 0], [250, 300, 2.1], [900, 240, 4]].map(([dx, R, ph]) => { const s = makeShark(PX + dx, W0, R, ph); s.off = dx; bugs.push(s); return s; });

  // ------------------------------------------------------------- 6: the island
  palm(SHORE + 260, 2, 440, 6, -0.14); palm(SHORE + 700, -6, 400, 7, 0.16);
  bougainvillea(SHORE + 380, 0, 13); bougainvillea(SHORE + 860, -8, 14);
  // the treasure: the goal. A goal is a point at the end of a chain (a flower's stalk);
  // the chest's is one point, above its lid
  const chest = { x: SHORE + 560, y: -4 };
  const goalAt = { x: chest.x, y: chest.y - 40 };
  const goal = { chain: { nodes: [0], plant: { nodes: [goalAt] } } };

  const checkpoints = [[-4600, 0], [-1800, QUAY], [220, 0], [1300, -320], [2480, -240], [SHORE + 140, 0]].map(([x, y]) => ({ x, y }));
  const home = checkpoints[checkpoints.length - 1];
  const hints = [
    { x: -4500, y: -320, title: 'THE CARIBBEAN', line: 'crabs on the sand · {act} to strike' },
    { x: -3200, y: -340, title: 'THE LAGOON', line: 'island to island · {jump} across the water' },
    { x: -1700, y: -360, title: 'PORT ROYAL', line: 'the harbour · up the crates · the boats beyond' },
    { x: 260, y: -300, title: 'THE BOATS', line: 'the boats roll on the swell · {jump} aboard and ride it' },
    { x: 1000, y: -420, title: 'THE GALLEON', line: '{jump} at its hull and climb · {up} the masts · jump into a rope to swing' },
    { x: 2560, y: -760, title: 'SAIL TO THE TREASURE', line: 'shark-infested waters · swim at your own risk' },
  ];

  /* ------------------------------------------------------------- the voyage
     calm      the pirate ship at anchor. Board her and she sails.
     voyage    under way: she gathers speed out of the harbour; the navy ship comes up astern
               and fires, a warning glowing at the screen's edge at a shot's height before
               it comes; sharks keep pace.
     hit       at the end of it, out of sight of land: three shots into her hull.
     sinking   she goes down bow first; near the end, the line of flies to the island.
     A death on board takes you back aboard: to her at anchor, casting off again, if she
     was under way; to her where she was hit, if she was going down. */
  const P = pirate.ship, N = navy.ship, aboard = p => p === pirate || P.rig.includes(p);
  const shots = [], smoke = [], warnings = [];
  // her coming apart: timber flying (planks and splinters: thrown, splashing, afloat), holes
  // torn in her hull (in her own frame, so they ride her down), masts snapping
  const debris = [], holes = [];
  // the way to shore's sky: clouds along it, flocks of birds crossing it, a rainbow over the
  // island; all only to look at (sky.on from when the way appears)
  const sky = { on: 0, clouds: [], flocks: [], rainbow: { x: SHORE + 300, y: 300, r: 1500 } };
  const sea = { state: 'calm', t: 0, line: null, shotT: 4, hits: 0 };
  // where you come back aboard: the open waist of her main deck
  const aboardAt = { x: 0, y: 0, ship: true };
  // (well clear of every mast: on the quarterdeck, 60 from the mizzen, you dropped in
  // and caught the mast)
  // Once she is hit, back aboard means up in her crow's nest: the place to be as she goes
  // down (a new player came back on her flooding deck six times and drowned each time
  // before the way to shore had even come)
  const placeAboard = (t) => {
    if (sea.state !== 'calm' && sea.state !== 'voyage') {
      const M = P.rig[1].chains[0].nodes, top = P.rig[1].nodes[M[M.length - 1]];
      aboardAt.x = top.x - 40; aboardAt.y = top.y - 30; return;
    }
    const q = P.at(P.pose(t), -250, -210); aboardAt.x = q[0]; aboardAt.y = q[1] - 10;
  };
  let wasDead = false, headStart = 0;

  // the navy ship comes up from far astern over the first 3000 she sails, then holds station
  const setVoyage = x => { P.move.x = x; N.move.x = x + 9000 - 8000 * (1 - Math.min(1, x / 3000)); for (const s of sharks) s.hx = PX + x + s.off; };
  const clearLine = () => { if (sea.line) { for (const b of sea.line) bugs.splice(bugs.indexOf(b), 1); sea.line = null; } sky.on = 0; sky.clouds.length = 0; sky.flocks.length = 0; };
  /* The way to shore, from her masthead: not a straight line but a flight with a shape.
       the climb      up and away from the wreck, steeply, each fly a reach further than the
                      last kill throws you
       the clouds     a weave among the clouds, high over the sea
       the gap        nothing to eat for a stretch: glide it, to a dragonfly, whose catch
                      throws you on further than a fly's
       the descent    stepping down toward the island, and a last glide onto its beach */
  const makeWay = (x0, y0) => {
    const pts = [];
    let x = x0, y = y0;
    for (let k = 0; k < 7; k++) { x += 152; y -= 99; pts.push([x, y, 'fly']); }   // (six, each a longer reach, lost most who tried)                    // the climb
    const cy = y;
    for (let k = 0; k < 5; k++) { x += 205; y = cy - 40 + 70 * Math.sin(k * 1.3); pts.push([x, y, 'fly']); }   // the clouds
    x += 520; y = cy - 90; pts.push([x, y, 'dragonfly']);                                             // the gap (a glide holds its height), and the dragonfly
    // the descent: each kill throws you up and on, so a way down steps down gently, and the
    // last of it is a glide, onto the beach under the rainbow
    const xs = x + 260, ys = y + 40, xe = SHORE - 420, ye = -560;
    const n = Math.max(3, Math.round((xe - xs) / 240));
    for (let k = 0; k <= n; k++) { const u = k / n; pts.push([xs + (xe - xs) * u, ys + (ye - ys) * u + 60 * Math.sin(Math.PI * u * 2), 'fly']); }
    // they fly in from the island, the nearest first, each to its place: the way is seen
    // forming, and is there in good time for the leap
    sea.line = pts.map(([px, py, type], k) => {
      const sx = px + 1300 + k * 25, sy = py - 650;
      const b = makeBug(type, sx, sy, { calm: true, respawn: 1e9, hx: sx, hy: sy });
      b.arrive = { sx, sy, tx: px, ty: py, d: k * (sea.again ? 0.02 : 0.09), T: sea.again ? 0.7 : 2.2, t: 0 };
      bugs.push(b); return b;
    });
    // clouds along the climb's top and the weave, a few above and below it
    sky.clouds.length = 0;
    for (let k = 0; k < 9; k++) sky.clouds.push({ x: x0 + 900 + k * 260 + (k % 3) * 40, y: cy + [-140, 90, -60, 140, -170, 60, -90, 120, -30][k], w: 180 + (k * 53) % 140, h: 60 + (k * 31) % 40 });
    // flocks of seabirds, crossing the way from the right at different heights
    sky.flocks.length = 0;
    for (const [fx0, fy, n2, sp] of [[x0 + 1600, cy + 260, 7, 120], [x0 + 2700, cy - 220, 9, 150], [x0 + 3400, cy + 420, 6, 110]]) {
      const birds = [];
      for (let k = 0; k < n2; k++) birds.push({ dx: (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 22, dy: Math.ceil(k / 2) * 16, ph: k * 0.7 });
      sky.flocks.push({ x: fx0, y: fy, vx: -sp, birds });
    }
    sky.on = 0.001; sea.wayed = true;
  };
  const resetTo = (state, t) => {
    clearLine(); shots.length = 0; warnings.length = 0; debris.length = 0; holes.length = 0; mendMasts(t);
    P.sink.y = 0; P.sink.a = 0; sea.hits = 0; sea.t = 0; sea.shotT = 4;
    if (state === 'calm' || state === 'voyage') { sea.wayed = false; setVoyage(0); sea.state = state === 'voyage' ? 'voyage' : 'calm'; headStart = 0; }
    else { setVoyage(VOYAGE); sea.state = 'hit'; sea.shotT = 1.2; }
    // A fall from the way to shore: not the three shots and the long going-down again
    // (a dozen seconds a try, on the hardest thing in the game), but back in her crow's
    // nest with her as she was when the way was called, and the way coming in at once
    sea.again = false;
    if (state === 'way') { sea.again = true; sea.hits = 3; sea.state = 'sinking'; sea.t = SINK_T * Math.pow(WAY_CALL, 1 / 1.35) - 0.3; const s = Math.pow(sea.t / SINK_T, 1.35); P.sink.y = s * DEPTH; P.sink.a = s * LIST; }
    placeAboard(t);
  };

  /* ---------------------------------------------------------- her coming apart */
  // timber: n pieces from (x, y), thrown along (dx, dy) and spread about it; planks and
  // splinters, spinning, falling, splashing into the sea and floating there a while
  const timber = (x, y, n, dx, dy, sp, fx) => {
    for (let k = 0; k < n; k++) {
      const plank = Math.random() < 0.4, a = Math.atan2(dy, dx) + (Math.random() - 0.5) * 2.2, v = sp * (0.35 + Math.random() * 0.8);
      debris.push({ x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 30, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 200 * Math.random(),
        a: Math.random() * 6, va: (Math.random() - 0.5) * 18, w: plank ? 40 + Math.random() * 50 : 10 + Math.random() * 16, h: plank ? 7 + Math.random() * 4 : 3 + Math.random() * 2,
        life: 7 + Math.random() * 3, wet: false });
    }
    if (fx) fx.burst(x, y, Math.ceil(n * 0.8), ['#d89a5a', '#ffe6c8', '#5a3a20'], sp * 0.8);
  };
  // a hole torn in her side: a jagged outline, in her frame
  const tear = (lx, ly, r) => {
    const pts = [], n = 11;
    for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, rr = r * (k % 2 ? 0.55 + Math.random() * 0.25 : 0.9 + Math.random() * 0.35); pts.push([lx + Math.cos(a) * rr * 1.25, ly + Math.sin(a) * rr]); }
    holes.push({ lx, ly, r, pts, t: 0 });
  };
  const hullPt = (lx, ly, t) => P.at(P.pose(t), lx, ly);
  // a column of white water thrown up where something big hits the sea
  const plume = (x, k = 1) => { for (let j = 0; j < 14 * k; j++) smoke.push({ x: x + (Math.random() - 0.5) * 80, y: W0, vx: (Math.random() - 0.5) * 260, vy: -(500 + Math.random() * 700) * k, g: 1500, r: 18 + Math.random() * 22, life: 1.2, max: 1.2, water: true }); };
  // the masts that go: the foremast toward her bow, the mizzen toward her stern. A mast
  // snaps at its foot and falls as a rod does about its end (whatever is on it rides it
  // down: it is driven, as the hull is); it crashes into the sea and lies there, going
  // down with her. Before it goes, it creaks.
  const falls = [{ mast: P.rig[2], dir: 1, at: 2.6 }, { mast: P.rig[0], dir: -1, at: 7.5 }];
  const snap = (f, t) => {
    const pl = f.mast, N = pl.chains[0].nodes, base = pl.nodes[N[0]], Pp = P.pose(t);
    // the foot, in her frame, and every node's offset from it, unrolled
    const c = Math.cos(-Pp.a), sn = Math.sin(-Pp.a);
    f.foot = pl.carry[N[0]].slice();
    f.off = pl.nodes.map(n => { const dx = n.x - base.x, dy = n.y - base.y; return [dx * c - dy * sn, dx * sn + dy * c]; });
    f.len = Math.max(...f.off.map(([x, y]) => Math.hypot(x, y)));
    f.th = 0.06; f.w = 0.35; f.down = false;   // snapped: it is already going
    pl.drive = (pl2, time) => {
      const PP = P.pose(time), foot = P.at(PP, f.foot[0], f.foot[1]), a = PP.a + f.dir * f.th, ca = Math.cos(a), sa = Math.sin(a);
      for (let i = 0; i < pl2.nodes.length; i++) { const [ox, oy] = f.off[i]; pl2.nodes[i].x = foot[0] + ox * ca - oy * sa; pl2.nodes[i].y = foot[1] + ox * sa + oy * ca; }
    };
    f.snapped = true;
  };
  const mendMasts = t => {
    for (const f of falls) {
      f.snapped = false; f.creak = false;
      const pl = f.mast;
      if (!pl.drive) continue;
      delete pl.drive;
      const Pp = P.pose(t);
      pl.nodes.forEach((n, i) => { const q = P.at(Pp, pl.carry[i][0], pl.carry[i][1]); n.x = n.px = q[0]; n.y = n.py = q[1]; });
    }
  };

  const fire = (fromX, fromY, toX, toY, opts, fx) => {
    const d = Math.hypot(toX - fromX, toY - fromY), T = d / SHOT_SPEED;
    shots.push({ x: fromX, y: fromY, vx: (toX - fromX) / T, vy: (toY - fromY) / T, t: 0, T, ...opts });
    for (let k = 0; k < 6; k++) smoke.push({ x: fromX + Math.random() * 20, y: fromY + Math.random() * 10 - 5, vx: 20 + Math.random() * 40, vy: -30 - Math.random() * 30, r: 14 + Math.random() * 10, life: 1.4, max: 1.4 });
    if (fx) { fx.sfx('boom', opts.loud ?? 0.6); fx.shake(opts.shake ?? 5); }
  };

  return {
    plants, bugs, water, checkpoints, hints, props, gulls, ground, goal, chest, coconuts, shots, smoke, warnings, debris, holes, sea, sky, pirate, navy,
    beanstalk: Object.assign(CLOUD, { gave: 0 }),
    theme: 'harbour', name: 'THE HARBOUR', goalName: 'THE TREASURE', seaLevel: W0,
    checkpoint: checkpoints[0],
    spawn: { x: -4600, y: -40 },
    killY: 600,
    // at sea the camera is far out: show the sea under her, her waterline well up the screen
    viewFloor: 460,
    bounds: { x0: -6300, x1: SHORE + 1100 },   // (the hillside runs on past where the camera stops)
    // the music, at the key moments only: a shanty once she sails, a lament as she goes
    // down, the flight to shore. Ashore, and home again, the sea and the gulls
    // a word on screen at the moments a player has to know what to do
    callout(m) {
      if (this.checkpoint === home || m.state === 'dead') return null;
      if (sea.state === 'hit' || (sea.state === 'sinking' && !sea.line)) return { title: "SHE'S GOING DOWN", line: "climb to the crow's nest · a way to shore is coming" };
      if (sea.line && m.pos.x < WRECK + 400) return { title: 'THE WAY TO SHORE', line: 'leap from the crow\'s nest · {act} fly to fly' };
      return null;
    },
    music(m) {
      if (this.checkpoint === home) return 'island';
      if (sea.line) return 'flight-mantis';
      if (sea.state === 'voyage') return 'pirates-mantis';
      if (sea.state !== 'calm') return 'sinking-mantis';
      return null;
    },
    // the camera: wide over the ships in the harbour; at sea, pulled right back to hold the
    // whole ship and what is coming at her, ahead of her as she sails
    frame(m) {
      const { x } = m.pos;
      if (sea.state !== 'calm' && x < SHORE - 200) {
        const cx = PX + P.move.x;
        // on the way to shore: ahead of you, and up with you into the clouds
        if (sea.line) return { zoom: 0.42, ax: Math.max(cx + 300, x + 330), ay: m.pos.y - 60, k: 0.75, ease: 1.2 };
        // going down: all of her, mast to waterline, as the sea comes up her
        if (sea.state === 'sinking' || sea.state === 'sunk') return { zoom: 0.3, ax: cx + 100, ay: -620 + P.sink.y * 0.6, k: 0.95, ease: 1 };
        // under way and hit: her whole, the water under her, and the navy ship's bow half
        // astern, a ship and a half clear, its guns in view
        return { zoom: 0.17, ax: cx - 1350, ay: -720, k: 0.95, ease: 1.2 };
      }
      if (x > 1100 && x < 4800) return { zoom: 0.55 };
      return null;
    },
    update(dt, t, m, fx) {
      updateCoconuts(coconuts, dt, m, this, fx);
      const alive = m.state !== 'dead';
      // back from a death: aboard again (see above), or, from before you boarded, as it was
      // A death once she is hit puts her back at the hit at once, while you are gone, so
      // you come back to her crow's nest where it is (followed every frame till then)
      const going = sea.state !== 'calm' && sea.state !== 'voyage';
      if (!alive && !wasDead && going && this.checkpoint === aboardAt) { resetTo(sea.wayed ? 'way' : 'hit', t); sea.reset = true; }
      if (!alive && sea.reset) placeAboard(t);
      if (alive && wasDead) {
        if (sea.reset) sea.reset = false;
        else if (this.checkpoint === aboardAt) resetTo(sea.state === 'voyage' ? 'voyage' : 'hit', t);
        else if (this.checkpoint.x < SHORE) resetTo('calm', t);
      }
      wasDead = !alive;
      sea.t += dt;
      const onPirate = alive && m.surf && aboard(m.surf.ch.plant);
      for (const s of sharks) s.hx = PX + P.move.x + s.off;
      if (sea.state === 'calm') {
        if (onPirate) { sea.state = 'voyage'; sea.t = 0; headStart = 0; this.checkpoint = aboardAt; placeAboard(t); if (fx) { fx.sfx('boom', 0.3); } }
      } else if (sea.state === 'voyage') {
        // under way: gathering speed over the first seconds, out of the harbour to open sea
        if (this.checkpoint === aboardAt && sea.t < 0.1) placeAboard(t);
        headStart = Math.min(1, headStart + dt / 4);
        setVoyage(Math.min(VOYAGE, P.move.x + SPEED * headStart * dt));
        // the chase: shots from her guns, each warned of first, a line from the muzzle to
        // where it is laid: some at where you are as she lays it (move!), some anywhere in
        // the rig. They come faster as the chase goes on.
        sea.shotT -= dt;
        if (sea.shotT <= 0 && alive) {
          const u = Math.min(1, P.move.x / VOYAGE);
          sea.shotT = (SHOT_EVERY[0] + (SHOT_EVERY[1] - SHOT_EVERY[0]) * u) * (0.6 + Math.random() * 0.8);
          const NP = N.pose(t), gun = N.at(NP, [420, 560, 690][Math.floor(Math.random() * 3)], -170 - Math.random() * 90);
          const cx = PX + P.move.x;
          // laid at you, at where you are heading, or anywhere in her rig; later in the chase
          // a broadside: two or three at once, bracketing you
          const lead = Math.random() < 0.35 ? 0.6 : 0, n = Math.random() < 0.15 + 0.45 * u ? 2 + (Math.random() < 0.5 ? 1 : 0) : 1;
          for (let j = 0; j < n; j++) {
            const g = j ? N.at(NP, [420, 560, 690][(j + 1) % 3], -170 - Math.random() * 90) : gun;
            const at = j ? [m.pos.x + (Math.random() - 0.5) * 300, m.pos.y + (j % 2 ? -1 : 1) * (110 + Math.random() * 120)]
              : Math.random() < 0.75 ? [m.pos.x + m.vel.x * lead, m.pos.y + m.vel.y * lead * 0.5] : [cx - 650 + Math.random() * 1350, -1300 + Math.random() * 1150];
            const dx = at[0] - g[0], dy = at[1] - g[1], d = Math.hypot(dx, dy);
            // out of range: a gun fired anyway, the ball falling short; no warning, it cannot reach
            if (d > RANGE) fire(g[0], g[1], g[0] + dx / d * RANGE, g[1] + dy / d * RANGE, { flat: true, loud: 0.35, shake: 2 }, fx);
            else warnings.push({ x: g[0], y: g[1], dx: dx / d, dy: dy / d, t: SHOT_WARN + j * 0.12 });
          }
        }
        for (let i = warnings.length - 1; i >= 0; i--) {
          const w = warnings[i];
          w.t -= dt;
          // the muzzle rides her roll
          w.x += (N.move.x - (w.nx ?? N.move.x)); w.nx = N.move.x;
          if (w.t <= 0) {
            warnings.splice(i, 1);
            fire(w.x, w.y, w.x + w.dx * RANGE, w.y + w.dy * RANGE, { flat: true, loud: 0.7, shake: 6 }, fx);
          }
        }
        if (P.move.x >= VOYAGE) { sea.state = 'hit'; sea.t = 0; sea.shotT = 1.2; this.checkpoint = aboardAt; placeAboard(t); warnings.length = 0; }
      } else if (sea.state === 'hit') {
        // three into her hull, then she goes
        sea.shotT -= dt;
        if (sea.shotT <= 0 && sea.hits < 3) {
          sea.hits++; sea.shotT = 1.1;
          const lx = [520, -150, 300][sea.hits - 1], q = P.at(P.pose(t), lx, -140), from = N.at(N.pose(t), 712, -180);
          fire(from[0], from[1], q[0], q[1], { hit: true, loud: 1, shake: 9, hole: [lx, -140] }, fx);
        }
        if (sea.hits >= 3 && sea.shotT <= 0) { sea.state = 'sinking'; sea.t = 0; if (fx) fx.sfx('boom', 1); }
      } else if (sea.state === 'sinking') {
        const u = Math.min(1, sea.t / SINK_T), s = Math.pow(u, 1.35);
        P.sink.y = s * DEPTH; P.sink.a = s * LIST;
        if (fx && Math.random() < dt * 1.5) fx.shake(2);
        // she breaks up as she goes: her side bursting open, plank by plank, above the sea
        if (sea.t < SINK_T * 0.75 && Math.random() < dt * 0.9 && holes.length < 12) {
          const lx = -600 + Math.random() * 1250, ly = -60 - Math.random() * 130, q = hullPt(lx, ly, t);
          if (q[1] < W0 - 20) { tear(lx, ly, 26 + Math.random() * 26); timber(q[0], q[1], 9, (Math.random() - 0.5) * 2, -1, 520, fx); if (fx) { fx.sfx('knock', 0.8); fx.shake(3); } }
        }
        for (const f of falls) {
          // the creak: a shudder, splinters at its foot
          if (!f.creak && sea.t > f.at - 1.1) { f.creak = true; const N = f.mast.chains[0].nodes, b = f.mast.nodes[N[0]]; timber(b.x, b.y - 20, 8, f.dir, -1, 300, fx); if (fx) { fx.sfx('knock', 1); fx.shake(5); } }
          if (!f.snapped && sea.t > f.at) {
            snap(f, t);
            const N = f.mast.chains[0].nodes, b = f.mast.nodes[N[0]];
            timber(b.x, b.y - 30, 16, f.dir, -0.6, 700, fx); if (fx) { fx.sfx('boom', 0.6); fx.shake(10); }
          }
          if (f.snapped && !f.down) {
            // a rod falling about its end: th'' = 3g sin(th) / 2L
            f.w += 1.5 * 1900 * Math.sin(f.th + 0.05) / f.len * dt; f.th += f.w * dt;
            const N = f.mast.chains[0].nodes, tip = f.mast.nodes[N[N.length - 1]];
            if (tip.y > W0 - 10 || f.th > 1.55) {
              // the crash: along its length into the sea
              f.down = true; f.w = 0;
              const b = f.mast.nodes[N[0]];
              for (let k = 2; k <= 6; k++) { const u = k / 6, x = b.x + (tip.x - b.x) * u; plume(x, 0.6 + u * 0.6); if (fx) fx.splash(x, W0); }
              timber(tip.x, W0 - 30, 18, f.dir, -1.6, 800, fx);
              if (fx) { fx.sfx('impact'); fx.sfx('splash'); fx.shake(16); }
            }
          }
        }
        // the way out, from her masthead up into the clouds and on to the island: called well
        // before she is under (the flies come in from the island to their places), and laid
        // from where her masthead WILL be when she is 0.7 of the way down, as it always was
        if (!sea.line && s > WAY_CALL) {
          const M = P.rig[1].chains[0].nodes, top = P.rig[1].nodes[M[M.length - 1]];
          const pose = P.pose(t), o = P.at(pose, 0, 0), c = Math.cos(pose.a), sn = Math.sin(pose.a);
          const dx = top.x - o[0], dy = top.y - o[1], lx = dx * c + dy * sn, ly = -dx * sn + dy * c;
          const then = P.at({ a: pose.a - P.sink.a + 0.7 * LIST, h: pose.h - P.sink.y + 0.7 * DEPTH }, lx, ly);
          makeWay(then[0], Math.min(then[1] - 20, -240));
          if (fx) fx.sfx('checkpoint');
        }
        if (u >= 1) sea.state = 'sunk';
      }
      // the way's flies on their way in: each one's home flies a curve to its place, and
      // the fly follows it as it follows its home anywhere
      if (sea.line) for (const b of sea.line) {
        const A = b.arrive;
        if (!A) continue;
        A.t += dt;
        const u = Math.max(0, Math.min(1, (A.t - A.d) / A.T)), e = u * u * (3 - 2 * u), bow = Math.sin(Math.PI * e) * 220;
        b.hx = A.sx + (A.tx - A.sx) * e; b.hy = A.sy + (A.ty - A.sy) * e + bow;
        if (u >= 1) { b.arrive = null; b.hx = A.tx; b.hy = A.ty; b.flash = 0.5; if (fx) fx.burst(b.x, b.y, 5, ['#7dff8a', '#ffffff'], 90); }
      }
      // the giant on the cloud: come to him without a bubble and he gives you one
      if (CLOUD.gave > 0) CLOUD.gave -= dt;
      if (alive && !m.bubble && m.state === 'ground' && m.pos.y < CLOUD.y + 60 && Math.abs(m.pos.x - CLOUD.giant) < 230) {
        m.bubble = true; CLOUD.gave = 2.5;
        if (fx) { fx.sfx('checkpoint'); fx.ring(m.pos.x, m.pos.y, '#bfe8ff', 120); fx.text(CLOUD.giant, CLOUD.y - 420, 'A GIFT FROM THE GIANT', '#ff7ae0', 20); }
      }
      // landed on the island: home and dry
      if (alive && m.state === 'ground' && m.surf && m.surf.ch.plant.static && m.pos.x > SHORE - 100) this.checkpoint = home;
      // shots in flight, and where they land
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt;
        // spent: a ball at the end of its range drops into the sea
        if (s.flat && s.t >= s.T && !s.spent) { s.spent = true; s.T = Infinity; s.vx *= 0.5; s.vy = Math.max(0, s.vy * 0.3); }
        if (s.spent) {
          s.vy += 1900 * dt;
          if (s.y > W0) { shots.splice(i, 1); plume(s.x, 0.5); if (fx) fx.splash(s.x, W0); continue; }
        }
        if (alive && Math.hypot(m.pos.x - s.x, m.pos.y - s.y) < 40) m.hurt(s.x, s.y, 'cannon');
        if (s.t >= s.T || s.x > PX + P.move.x + 2500 || s.y < -2600 || s.y > W0 + 40) {
          shots.splice(i, 1);
          if (!fx || !s.hit) continue;
          const near = Math.max(0, 1 - Math.abs(s.x - m.pos.x) / 1600);
          fx.sfx('impact'); fx.shake(4 + 8 * near);
          fx.burst(s.x, s.y, 26, ['#9aa8c8', '#e0e8ff', '#3a3a44'], 520);
          // into her side: a hole torn, timber thrown on out of it
          if (s.hole) { tear(s.hole[0], s.hole[1], 46 + Math.random() * 16); timber(s.x, s.y, 22, s.vx, s.vy - 400, 900, fx); fx.sfx('knock', 1); }
          if (alive && Math.hypot(m.pos.x - s.x, m.pos.y - s.y) < 90) m.hurt(s.x, s.y, 'cannon');
        }
      }
      for (let i = debris.length - 1; i >= 0; i--) {
        const d = debris[i];
        d.life -= dt;
        if (d.life <= 0) { debris.splice(i, 1); continue; }
        if (!d.wet) {
          d.vy += 1600 * dt; d.vx *= 1 - 0.3 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.a += d.va * dt;
          if (d.y > W0 - 2 && d.vy > 0) { d.wet = true; if (d.w > 30) plume(d.x, 0.25); }
        } else {
          // afloat: bobbing on the swell, drifting, turning flat
          d.vx *= 1 - 1.5 * dt; d.x += d.vx * dt; d.y += (W0 - 3 + Math.sin(sea.t * 2 + d.x * 0.01) * 3 - d.y) * Math.min(1, dt * 6);
          d.a += (Math.round(d.a / Math.PI) * Math.PI - d.a) * Math.min(1, dt * 2);
        }
      }
      for (let i = smoke.length - 1; i >= 0; i--) { const p = smoke[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) p.vy += p.g * dt; if (p.life <= 0) smoke.splice(i, 1); }
      // gulls: up and away from you, back to their perch when you have gone
      for (const g of gulls) {
        g.t += dt;
        const d = Math.hypot(m.pos.x - g.x, m.pos.y - g.y);
        if (g.state === 'perch' && d < 230 && alive) { g.state = 'fly'; g.face = m.pos.x > g.x ? -1 : 1; g.vx = g.face * (180 + Math.random() * 90); g.vy = -320; g.t = 0; }
        else if (g.state === 'fly') {
          g.vy += (-60 - g.vy) * Math.min(1, dt * 1.5); g.x += g.vx * dt; g.y += g.vy * dt;
          if (g.t > 9 && Math.hypot(m.pos.x - g.hx, m.pos.y - g.hy) > 900) { g.state = 'perch'; g.x = g.hx; g.y = g.hy; }
        }
      }
      // the sky of the way to shore: coming in, the birds flying on
      if (sky.on > 0) { sky.on = Math.min(1, sky.on + dt / 2.5); for (const f of sky.flocks) f.x += f.vx * dt; }
      // her wake, while she sails
      if (fx && sea.state === 'voyage' && headStart > 0.3 && Math.random() < dt * 8) { const b = P.at(P.pose(t), 712, 0); fx.burst(b[0], W0 - 4, 3, ['#e8fffb', '#5ff6e6'], 200); }
    },
    waterAt(x) {
      for (const w of water) if (x >= w.x0 && x <= w.x1) return w.y;
      return null;
    },
    // how much land is on the horizon with the camera here: the harbour's shore behind you
    // as she sails out, gone at sea, the island's coming up at the end
    landAt(x) {
      const out = Math.min(1, Math.max(0, (x - (PX + 1300)) / 1200));
      const back = Math.min(1, Math.max(0, (x - (SHORE - 1900)) / 900));
      return Math.max(1 - out, back);
    },
  };
}
