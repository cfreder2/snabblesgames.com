/*
 * THE SILO. World 15: October 1962, under a prairie. Concrete, hazard yellow, red lamps
 * turning, cold steam. A vertical world, built by height (tools: map): down a shaft 1,800,
 * along the floor, up the missile, and then up with it, 3,400 over the prairie, and down
 * again under a parachute. Its lowest floor is y = 0; the prairie is at y = -1800 (S).
 *
 *   THE RULE   one clock. A countdown is on every wall, T-240 to zero. It holds only where
 *              the story must wait (for the key at T-60; for you aboard at T-10), and its
 *              other marks have teeth, softly: at T-180 the shaft's fans lose power, from
 *              T-120 the blast doors keep a lockdown beat; the arms go at T-45 and T-30
 *              whether you are across or not. Aboard, it runs straight on to the ignition.
 *              Under it everything moves on the beat, a beat a second: the blast doors on eight
 *              (open four, shut four, and each a walk later than the last, so a walker who
 *              leaves on the beat never stops); the shaft's lift and its counterweight on
 *              sixteen; the fans on eight; the mast's lift on twelve; the gantry arms at
 *              T-45, T-30 and T-4. Learn the beat, move on it.
 *
 *      the road        -9,500 to -2,100, before all this, and before the clock: a drive-in with
 *                      an insect in the picture, main street and its drill, the lift bridge, the
 *                      pump jacks, the radar (silo-road.js). Prairie high, like the wire
 *   0  the wire        -2,100 to 0: the outer fence, too high to jump, and the beat met first,
 *                      where it is safe. LOW under it, where the rain washed out a ditch;
 *                      MIDDLE the air intake's updraught, four beats in eight, wings out and
 *                      over; HIGH the moths at the guard tower's lamp, up and over the wire
 *   1  the surface     0 to 1,400: a fence, a guard hut, the headframe, the hatch
 *   2  the shaft       1,400 to 3,600, down 1,800 in six flights. LOW the ladders, tread to
 *                      tread (under the steam); MIDDLE the lift (and its counterweight, going
 *                      the other way: one of them leaves the top every eighth beat), or a glide
 *                      timed between the vents of cold steam; HIGH the moths in the lamps, a
 *                      line of them down the roof, and the fans that lift you to it
 *   3  the tunnel      3,600 to 6,200: three blast doors on the beat and one that is locked.
 *                      LOW wait at each; MIDDLE walk on the beat; HIGH the cable trays, and
 *                      the ducts over the doors. The control room: two consoles, two keys
 *                      that must turn together. Turn one. T-60, and running
 *   4  the silo        6,200 to 7,700: the missile, and the mast that leans on it. LOW the
 *                      mast's ladders; MIDDLE its lift, every twelfth beat; HIGH the moths
 *                      and the fuel hoses between the gantry arms, while the arms are there
 *   5  the launch      it goes with you on it, and climbs until it blooms, through the cloud
 *                      deck, its exhaust left behind. The fire under it is the only death. At
 *                      T+5 the first stage drops (be above it); at T+8 the fairing opens; in
 *                      the nose is a bud, and the key is a strike, three, each on the beat. It
 *                      blooms: quiet, an aurora, and the nose cone comes down under a
 *                      parachute, at dawn, the moths that followed the light in reach of it
 *   6  the prairie     wheat, sunrise, and the flower where the cone came down
 *
 * The clue: in the control room's glass a reflection that is not yours stands at the second
 * console, and turns its key when you turn yours. The secrets: the red phone in the gallery
 * over the consoles (the cable trays go there), and a petal in the crew's bunk room, over
 * the tunnel, where a child's drawing is pinned above a bed.
 *
 * How it is made. All the ground here is marked `cloud` (the engine draws none of it): this
 * file draws the earth, the rooms cut in it and every deck. The way from the spawn to the
 * mast's foot is one line of ground, so a walker who holds right gets there.
 */
import { strataUnder } from '../strata.js';
import { makeStem, makeVine, makeGround, advance } from '../plants.js';
import { makeBug } from '../bugs.js';
import { makeMover } from '../traps.js';
import { glow, poly } from '../draw.js';   // used only inside functions (a cycle: never at load)
import { drawFigure, drawOther } from '../figure.js';
import { buildRoad, drawRoadBack, drawRoadMid, ROAD0 } from './silo-road.js';
const { sin, cos, PI, abs, min, max, hypot, floor, ceil, sign } = Math;
const hash = n => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };
const smooth = u => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
const lerp = (a, b, u) => a + (b - a) * u;
const mod = (a, n) => ((a % n) + n) % n;

// ------------------------------------------------------------------ the lie of the place
const S = -1800;                                   // the prairie
const HATCH0 = 1400, HATCH1 = 1520, HEAD = 1526;   // the hatch, and the headframe's wall flush behind it (a hop over the hatch meets the wall and drops in: no ledge to stand on)
const TW = 440, TD = 300;                          // the shaft's flights: a tread, a drop
const terY = i => S + TD * (i + 1);                // tread i (0..4); 5 is the floor
const bayOf = x => max(0, min(5, floor((x - HATCH0 + 10) / TW)));
const bayCeil = i => max(S + 30, terY(i) - 560);
const FLOOR0 = 3640, CEIL = -380, DUCT = -255, TRAY = -262;
const DOORS = [4000, 4560, 5500, 6150], DSTOP = 74;   // the third is the locked one; how far off a shut one you are held (the head clear of its slab)
const SILO0 = 6250, SILO1 = 7860, MOUTH0 = 6880, MOUTH1 = 7280;
const MX = 7080, HMAX = 3500, LANDX = 9350;        // the missile's foot; how far it climbs; where the cone comes down
// the mast, head to foot (it leans on the missile): landings and ladders
const MAST = [[7290, -960], [7330, -960], [7400, -640], [7420, -640], [7490, -320], [7510, -320], [7580, 0]];
const RAIL = [[1600, -1545], [1850, -1545], [3610, -345], [3800, -40]];   // the shaft lift's way
const LIFT0 = [7670, -30], LIFT1 = [7385, -966];                          // the mast lift's
const FANS = [[2100, 1], [2980, 3]];
// the cold steam: a pipe let down from the right wall of every bay under the first (where the lift
// is boarded) vents across the air over its
// tread, on the beat: on for two beats in every four, each bay a little after the one
// above it (a wave going down the shaft). It catches whoever is in the air over a tread (a hop, a
// glide, a chain of kills) and throws them back up the shaft, a bay, wings frosted: no glide until you land.
// A walker on the treads and ladders is under it. Go down with the wave and it never touches you
const JETS = [1, 2, 3, 4].map(i => ({ i, x0: HATCH0 + TW * i + 50, x1: HATCH0 + TW * (i + 1) - 30, nx: HATCH0 + TW * (i + 1) + 40, y: terY(i) - 160 }));   // (x1: it reaches to the tread's lip; nx: its nozzle)
const WAVE = 1.5, jetPh = (J, t) => mod(t - WAVE * J.i, 4);
const jetOn = (J, t) => jetPh(J, t) < 2, jetSoon = (J, t) => jetPh(J, t) > 3.3;
// the shaft's lamps, one under the roof of each bay below the first, and the moths at them: three a
// bay, stepping down, over the steam's reach. Kill to kill along the roof is the high way, and a
// miss drops you into the steam
const LAMPS = [1, 2, 3, 4].map(i => [HATCH0 + TW * i + 280, terY(i) - 500]);
const ROOFMOTHS = [1, 2, 3, 4].flatMap(i => [[130, 470], [270, 425], [410, 380]].map(([dx, dy]) => [HATCH0 + TW * i + dx, terY(i) - dy]));
// the outer fence: where the road ends (silo-road.js), the wire, the ditch under it, the air intake and the guard tower before it
const XW = -2100, WIRE = -1000, WIREH = 440, DITCH = [-1180, -1080, -920, -820], DD = 130, INTAKE = -1300, GTOWER = -1600;
const KEYX = 4860, KEYB = 5230, PHONE = [5200, -306], PETAL = [5990, -500];

const YEL = '#ffd21f', YELC = '#fff8c8', CON = '#9fb0b8', CONC = '#eef6f8', RED = '#ff3b30', AMBER = '#ffb02e', GRN = '#4dff9a';
const EARTH = '#06080b', WALL = '#0f151b', WALL2 = '#131b22';

const THEME = {
  sky: [[0, '#02030a'], [0.5, '#060a1a'], [0.82, '#0e1830'], [1, '#1a2946']],
  body: 'moon', stars: true, clouds: false, particles: 'none', layerVPar: 0.3, starCol: '215,225,255',
  layerCol: ['#090e1b', '#0a101e', '#0b1322'], layerEdge: ['rgba(150,170,220,0.10)', 'rgba(160,180,225,0.14)', 'rgba(255,214,120,0.16)'], haze: '12,18,36',
  layerGlow: 'rgba(255,90,60,',
  stemFill: '#191503', stemEdge: YEL, stemCore: YELC,
  leafFill: '#0c1c14', leafEdge: '#6fe0a0', leafCore: '#e6fff0', vein: 'rgba(111,224,160,0.35)',
  bladeEdge: '#e8c860', bladeCore: '#fff6d0', vineEdge: '#c9d2dc',
  padFill: '#0c2a1c', padEdge: '#4fe0a0', padCore: '#d0ffe8',
  ground: 'plate', groundFill: EARTH, groundEdge: CON, groundCore: CONC, tuft: 'rgba(232,200,96,0)',
  water: 'rgba(4,8,14,0.93)', waterEdge: '#7fa8c8', waterCore: '#e0ecff', glint: '170,200,255',
  facet: 'rgba(255,210,31,0.2)', cattail: '#2a2408', cattailEdge: YEL,
  banner: '#ffe27a', island: EARTH, islandEdge: 'rgba(159,176,184,0.4)',
};

function build() {
  const plants = [], bugs = [];
  const add = p => (plants.push(p), p);
  const calm = (type, x, y, o) => { const b = makeBug(type, x, y, { calm: true, ...o }); bugs.push(b); return b; };
  const flat = (x0, x1, y, o) => Object.assign([[x0, y], [x1, y]], { cloud: true, paved: true, low: true, under: 14, block: true }, o);
  const wall = (x, y0, y1) => Object.assign([[x, y0], [x, y1]], { slick: true, cloud: true });

  // ------------------------------------------------------------- the way: one line, spawn to the silo's far wall
  const way = [[XW, S], [XW + 20, S], [XW + 40, S], [DITCH[0], S], [DITCH[1], S + DD], [DITCH[2], S + DD], [DITCH[3], S]];
  for (let i = 0; i <= 5; i++) { const lx = HATCH0 + TW * i - (i ? 10 : 0); way.push([lx, terY(i - 1)], [lx + 50, terY(i)]); }
  way.push([SILO1 - 6, 0]);
  const road = buildRoad(S);
  const WAY = Object.assign([...road.land.slice(0, -1), ...way], { cloud: true, paved: true });   // (one line, from the drive-in to the silo; `way` is this file's part of it)
  const ROOF = Object.assign([[HATCH1, S], [MOUTH0, S]], { cloud: true, under: 40, block: true });
  const ROOF2 = Object.assign([[MOUTH1, S], [SILO1 + 40, S]], { cloud: true, under: 40, block: true });   // (over the silo's far side)
  const PRAIRIE = Object.assign([[SILO1 + 40, S], [10300, S], [10360, S - 80], [10360, S - 700]], { cloud: true });
  const MASTP = Object.assign(MAST.map(p => p.slice()), { cloud: true, paved: true, low: true, under: 12 });
  const HUT = flat(780, 1010, S - 170, { kind: 'hut' });
  const TOWER = flat(GTOWER - 66, GTOWER + 66, S - 384, { kind: 'hut' });   // the guard tower's roof
  // the cable trays (over the doors, through their ducts), the crates up to them, the gallery, the bunk room
  const TRAYS = [[3800, 4110], [4220, 4340], [4440, 4790]].map(([a, b]) => flat(a, b, TRAY, { kind: 'tray' }));
  const CRATES = [[3690, 3780], [5570, 5660]].map(([a, b]) => flat(a, b, -125, { kind: 'crate' }));
  const GALLERY = flat(4900, 5330, TRAY, { kind: 'gallery' });   // (level with the trays: under this roof a jump is a short one)
  const BUNK = Object.assign([[5650, TRAY], [5800, TRAY], [5850, -460], [6090, -460]], { cloud: true, paved: true, low: true, under: 14, kind: 'bunk' });
  const ground = add(makeGround([WAY, ROOF, PRAIRIE, MASTP, HUT, ROOF2, TOWER, ...TRAYS, ...CRATES, GALLERY, BUNK,
    // (a wall listed bottom to top faces left: it stops what comes from the left; top to bottom, from the right)
    wall(HEAD, S, S - 520), wall(WIRE, S - 12, S - WIREH), wall(SILO0, S + 8, CEIL), wall(SILO1, 0, S + 8), wall(6100, CEIL, -660), ...road.decks]));
  const wayCh = ground.chains[0], mastCh = ground.chains[3];

  // ------------------------------------------------------------- the clock, the key, the launch
  const C = { on: false, T: 240, hold: true, p1: false, p2: false, down: false, lock: false };
  const KEY = { x: KEYX, y: -120, turned: false, t: 0, near: false };
  const L = { st: 'idle', mx: MX, my: 0, v: 0, rise: 0, tau: 0, staged: false, d1: 0, v1: 0, d2: 0, v2: 0, fair: 0, tb: 0, bx: MX, by: -1400, ba: 0, bx0: 0, by0: 0, bv: 0, D: 8, u: 0, retries: 0, aboard: false, warn: -1 };
  const mv = (half, at, o) => add(makeMover(half, at, { r: 6, ...o }));

  // the blast doors: how far shut, 0 to 1
  const doorShut = (k, t) => {
    if (k === 2) return KEY.turned ? 1 - smooth(KEY.t / 1.4) : 1;
    const p = mod(t - DOORS[k] / 165, 8), op = C.lock ? 2.3 : 4.3;
    return p < 0.4 ? 1 - p / 0.4 : p < op ? 0 : p < op + 0.5 ? (p - op) / 0.5 : 1;
  };
  const DSH = [1, 1, 1, 1];

  road.hang({ add, calm });
  // ------------------------------------------------------------- 0: the wire
  // a lamp on a pole by the road in; and the guard tower's, whose moths go up the tower to its roof: from there a glide
  // clears the wire (a line of them over the wire itself flung whoever took it half the prairie)
  calm('moth', -1712, S - 330); calm('moth', -1660, S - 236);
  for (const [x, y] of [[-1500, S - 200], [-1470, S - 360], [-1560, S - 500]]) calm('moth', x, y);
  calm('moth', -470, S - 280); calm('moth', -380, S - 200);   // (and inside the wire, at the lamp over the jeep)

  // ------------------------------------------------------------- 1: the surface
  calm('moth', 1040, S - 250); calm('moth', 930, S - 330);

  // ------------------------------------------------------------- 2: the shaft
  // the lift and its counterweight: down the rail and back, sixteen beats, half a turn apart
  const railLen = []; { let s = 0; for (let i = 1; i < RAIL.length; i++) { s += hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][1] - RAIL[i - 1][1]); railLen.push(s); } }
  const railAt = u => {
    const s = u * railLen[railLen.length - 1];
    for (let i = 0; i < railLen.length; i++) if (s <= railLen[i] || i === railLen.length - 1) { const s0 = i ? railLen[i - 1] : 0, k = (s - s0) / (railLen[i] - s0); return [lerp(RAIL[i][0], RAIL[i + 1][0], k), lerp(RAIL[i][1], RAIL[i + 1][1], k)]; }
  };
  const carU = p => p < 2 ? 0 : p < 8 ? smooth((p - 2) / 6) : p < 10 ? 1 : 1 - smooth((p - 10) / 6);
  const car = mv(60, t => { const q = railAt(carU(mod(t, 16))); return { x: q[0], y: q[1], a: 0 }; });
  const cw = mv(50, t => { const q = railAt(carU(mod(t + 8, 16))); return { x: q[0], y: q[1] - 70, a: 0 }; });
  const roofMoths = ROOFMOTHS.map(([x, y]) => calm('moth', x, y));
  const fanOn = t => !C.down && mod(t, 8) < 4;

  // ------------------------------------------------------------- 3: the tunnel
  calm('moth', 4165, -322); calm('moth', 4845, -330); calm('moth', 5730, -330);

  // ------------------------------------------------------------- 4: the silo
  // the mast's lift: up on four beats, two at the head, down on four, two at the foot
  const liftU = p => p < 4 ? smooth(p / 4) : p < 6 ? 1 : p < 10 ? 1 - smooth((p - 6) / 4) : 0;
  const lift = mv(40, t => { const u = liftU(mod(t, 12)); return { x: lerp(LIFT0[0], LIFT1[0], u), y: lerp(LIFT0[1], LIFT1[1], u), a: 0 }; });
  // the gantry arms: hinged on the mast, reaching left to the missile. Each drops away at its T
  const ARMS = [{ hx: 7470, hy: -320, len: 235, thr: 45 }, { hx: 7400, hy: -640, len: 165, thr: 30 }, { hx: 7290, hy: -960, len: 60, thr: 4 }];
  for (const A of ARMS) { A.a = 0; A.pl = mv(A.len / 2, () => ({ x: A.hx - cos(A.a) * A.len / 2, y: A.hy + sin(A.a) * A.len / 2, a: -A.a })); A.pl.arm = A; }
  // the fuel hoses: ropes, until they are let go
  const HOSES = [[7200, -600, 250], [7200, -930, 260]].map(([x, y, len], i) => { const v = add(makeVine(x, y, { len, leaves: false, seed: 31 + i, r: 4 })); return { v, x, y, len, gone: 0 }; });
  for (const [x, y] of [[7300, -170], [7330, -490], [7285, -805]]) calm('moth', x, y);

  // ------------------------------------------------------------- 5: the missile
  // what of it is stood on: the first stage's ring and two fins; two ledges on the second;
  // the ring under the nose (which is the cone's floor, and comes down with it)
  const part = (half, rx, ry, stage) => { const p = mv(half, () => ({ x: L.mx + rx, y: L.my + ry + (stage === 1 ? L.d1 : L.d2), a: 0 })); p.mis = stage; return p; };
  const ring1 = part(150, 0, -960, 1), finA = part(30, 120, -320, 1), finB = part(30, 120, -640, 1);
  const led1 = part(55, 125, -1110, 2), led2 = part(55, -125, -1260, 2);
  const ring2 = mv(140, () => L.st === 'bloom' || L.st === 'landed' ? { x: L.bx, y: L.by, a: L.ba } : { x: L.mx, y: L.my - 1400, a: 0 }); ring2.mis = 3;
  // the silo's doors, shut: the prairie goes on over them
  const doorOpen = () => L.st === 'idle' ? 0 : L.st === 'armed' ? smooth((8.5 - C.T) / 2) : L.st === 'fly' ? 1 : L.st === 'bloom' ? 1 - smooth((L.tb - 1.5) / 1.5) : 0;
  const lid = mv((MOUTH1 - MOUTH0) / 2, () => ({ x: (MOUTH0 + MOUTH1) / 2, y: doorOpen() > 0.02 ? 9000 : S, a: 0 }), { n: 5 }); lid.noDraw = true;

  // ------------------------------------------------------------- 6: the prairie
  calm('fly', 9560, S - 150); calm('fly', 9700, S - 200);
  // and high over it, on the way down: leave the cone and come down kill to kill
  const DESC = [0, 1, 2, 3, 4].map(k => calm('moth', 8260 + 200 * k, -3700 + 300 * k));
  const trail = [];   // the exhaust left in the air: x, y, age, seed
  // the calls in the climb, held to the missile (a word left in the air fell through the mantis as it rose)
  const says = [], say = (str, dx, dy, col, size, cone) => { says.push({ str, dx, dy, col, size, cone, t: 0 }); if (says.length > 6) says.shift(); };
  // the frost on the tank shears off in the climb: a shard down one side, warned (a crack, a glint), then falling.
  // On a ledge under it, it knocks you off into the fire; the middle of a ring is out of its way.
  // When (from liftoff) and which side: the ledges are one each side, so each is to be left in its turn
  const ICE = [[1.0, 1], [2.6, -1], [4.0, 1], [5.6, -1], [6.5, 1]].map(([at, side]) => ({ at, side, st: 'wait', y: 0, vy: 0 }));
  const ICEX = 118, ICEY = -1372, ICEW = 0.8;   // (from just under the nose's ring, where the warning is seen)
  const door = add(makeStem(9840, S, { height: 300, seed: 15, flower: 48, goal: true, branches: [{ at: 0.45, ang: -1.0, len: 100 }, { at: 0.7, ang: 1.0, len: 110 }] }));

  // the moths here are big pale ones, come down the vents to the lamps: drawn as moths, wings and all
  for (const b of bugs) if (b.type === 'moth') b.draw = drawSiloMoth;

  const checkpoints = [...road.checkpoints, [XW + 140, S], [1300, S], [3700, 0], [4680, 0], [5560, 0], [6320, 0], [7300, -960], [9000, S]].map(([x, y]) => ({ x, y }));
  const cpP = checkpoints[checkpoints.length - 1];
  const hints = [
    ...road.hints,
    { x: XW + 300, y: S - 250, title: 'THE SILO', line: 'one clock runs it all · everything moves on its beat' },
    { x: -1420, y: S - 560, title: 'THE WIRE', line: 'the air intake blows four beats in eight: wings out, and over · the moths at the tower · or under, where the rain got in' },
    { x: 1900, y: S + 160, title: 'THE SHAFT', line: 'the steam blows over the treads on the beat · walk under it, or go over it on the roof\'s moths · or take the lift' },
    { x: 3730, y: -345, title: 'BLAST DOORS', line: 'open four beats, shut four · walk on the beat and each opens as you come' },
    { x: 4800, y: -345, title: 'TWO KEYS', line: 'they must turn together · {act} turns one' },
    { x: 6560, y: -430, title: 'THE MAST', line: '{up} its ladders, at the far wall · its lift every twelfth beat · the arms go at T-45 and T-30' },
    { x: 7350, y: -1180, title: 'ALL ABOARD', line: 'step onto the ring · then up it as it climbs, clear of the falling frost' },
    { x: 9560, y: S - 420, title: 'MORNING', line: 'a flower is a door · {up} the stem' },
  ];
  const aboardHint = hints.find(h => h.title === 'ALL ABOARD');
  const other = { x: 905, y: S - 452, t: -1 };
  // where two decks meet flush and are walked across as one
  const yes = () => true, rest = () => L.st === 'idle' || L.st === 'armed';
  const seams = [
    { x: 7290, y: -960, l: () => ARMS[2].a < 0.1, r: yes }, { x: 7230, y: -960, l: rest, r: () => ARMS[2].a < 0.1 },
    { x: 7235, y: -320, l: rest, r: () => ARMS[0].a < 0.1 }, { x: 7235, y: -640, l: rest, r: () => ARMS[1].a < 0.1 },
    { x: 7342, y: -962, l: yes, r: () => liftU(mod(world.t, 12)) > 0.97 },
    // the shaft's lift car, at either stop: walk on off its far end (its deck stands over the tread and the floor, and the end of a
    // mover blocks: a walker who rode it down and held right was carried up and down again for ever)
    { x: RAIL[3][0] + 60, y: RAIL[3][1] - 6, l: yes, r: () => carU(mod(world.t, 16)) > 0.995 }, { x: RAIL[0][0] + 60, y: RAIL[0][1] - 6, l: yes, r: () => carU(mod(world.t, 16)) < 0.005 },
    { x: MOUTH0, y: S, l: yes, r: () => doorOpen() < 0.02 }, { x: MOUTH1, y: S, l: () => doorOpen() < 0.02, r: yes }, { x: SILO1 + 40, y: S, l: yes, r: yes },
    { x: LANDX + 142, y: S - 8, l: () => L.st === 'landed', r: yes }, { x: LANDX - 142, y: S - 8, l: yes, r: () => L.st === 'landed' },
    ...road.seams(() => world.t),
  ];
  // the ceilings (the rooms are cut in the earth): the lowest a body may be at x, underground
  const ceilAt = x => x < HATCH1 ? null : x < FLOOR0 ? bayCeil(bayOf(x)) : x < SILO0 ? (x > 5790 && x < 6100 ? -660 : CEIL) : x < SILO1 ? (doorOpen() > 0.5 && x > MOUTH0 && x < MOUTH1 ? null : S + 16) : null;
  let actWas = false, pxWas = 120, gsWas = 0, wasDead = false, upWas = false;

  const liftoff = fx => { L.st = 'fly'; L.tau = 0; L.v = 0; L.warn = -1; if (fx) { fx.sfx('boom', 1); fx.sfx('roar'); fx.shake(18); fx.text(L.mx, L.my - 1180, 'LIFTOFF', YELC, 34); } };
  const resetLaunch = () => { for (const c of ICE) c.st = 'wait'; says.length = 0; Object.assign(L, { st: 'armed', mx: MX, my: 0, v: 0, rise: 0, tau: 0, staged: false, d1: 0, v1: 0, d2: 0, v2: 0, fair: 0, warn: -1, turns: 0, aboard: false, offT: 9 }); L.retries++; C.T = 6; };
  const bloom = (fx, w) => {
    Object.assign(L, { st: 'bloom', tb: 0, bx0: L.mx, by0: L.my - 1400, bv: L.v, v2: 0, u: 0 });
    L.bx = L.bx0; L.by = L.by0; L.D = min(9, max(5, (S - 14 - L.by0) / 300));
    // the moths that came up after the light: along the way down, in reach of a strike from the cone
    for (let k = 0; k < DESC.length; k++) {
      const u = 0.18 + 0.15 * k, e = u * u * (3 - 2 * u), b = DESC[k];
      b.hx = b.x = lerp(L.bx0, LANDX, e) + (k % 2 ? 230 : -200); b.hy = b.y = lerp(L.by0, S - 14, e) - 170 - 40 * (k % 2);
      b.alive = true; b.respawnT = 1e9;
    }
    w.checkpoint = cpP; cpP.reached = true;
    if (fx) { fx.sfx('win'); fx.sfx('rebound', 500); fx.ring(L.mx, L.my - 1545, '#ff9ae8', 420); fx.burst(L.mx, L.my - 1545, 60, ['#ff9ae8', '#fff0fb', '#7dffb8', '#ffe27a'], 520); say('IT BLOOMS', 0, -430, '#ffd8f6', 34, true); }
  };

  const world = {
    plants, bugs, water: [], checkpoints, hints, ground, goal: door.flowers[0],
    theme: 'silo', name: 'THE SILO', goalName: 'MORNING', subtitle: 'october 1962 · two keys, and one of us',
    checkpoint: checkpoints[0], spawn: { x: ROAD0 + 150, y: S - 170 }, killY: 700,
    bounds: { x0: ROAD0, x1: 10360 },
    waterAt: () => null,
    seaLevel: S,                 // the far land stands on the prairie, not on the silo's floor
    secrets: [
      { id: 'phone', x: PHONE[0], y: PHONE[1] + 10, r: 95, title: 'THE RED PHONE', line: 'off the hook · a voice, still asking: "is anyone there?"' },
      { id: 'petal', x: PETAL[0], y: PETAL[1], r: 100, title: 'A PETAL', line: 'pinned over a bunk: a child\'s drawing, green, with a flower. "COME HOME"' },
      ...road.secrets,
    ],
    // for the tests, and the drawing
    road, C, L, KEY, ICE, ICEX, says, ARMS, HOSES, DSH, DOORS, doorShut, doorOpen, car, cw, lift, ring1, ring2, led1, led2, finA, finB, other, liftU, carU, fanOn, ceilAt, DESC, trail, JETS, jetOn, jetPh, roofMoths, S, t: 0, dawn: 0, mastCh, wayCh,
    // under a running fan, rising air (wings out)
    liftAt(x, y, t) {
      // the air intake at the wire, on the shaft fans' beat: wings out over it, and you go up and over
      if (abs(x - INTAKE) < 80 && y < S + 10 && y > S - 700 && mod(t, 8) < 4) return 1300 * min(1, (y - (S - 700)) / 140) * min(1, (80 - abs(x - INTAKE)) / 30);
      if (y < S || !fanOn(t)) return 0;
      for (const [fx, i] of FANS) { const fy = terY(i); if (abs(x - fx) < 75 && y < fy + 10 && y > fy - 470) return 1300 * min(1, (y - (fy - 470)) / 120) * min(1, (75 - abs(x - fx)) / 30); }
      return 0;
    },
    // the launch decides where you come back: the mast's head, and the missile in its silo again
    noFoot: x => L.st === 'fly',

    update(dt, t, m, fx, inp) {
      if (m.pos.x < XW + 60) road.update(dt, t, m, fx, inp, wayCh); else road.t = t;
      const alive = m.state !== 'dead', on = m.state === 'ground' && m.surf ? m.surf.ch : null, pl = on && on.plant;
      const act = !!(inp && inp.act), press = act && !actWas; actWas = act;
      const up = !!inp && inp.stick.y < -0.55, upPress = up && !upWas; upWas = up;
      let x = m.pos.x, y = m.pos.y;
      this.t = t;
      const struck = (px, py, r) => alive && ((press && hypot(x - px, y - py) < r) || (m.strikeT > 0 && (hypot(x - px, y - py) < r * 0.75 || (m.strikeAt && hypot(m.strikeAt.x - px, m.strikeAt.y - py) < 90))));
      // ---- the other mantis, on the lamp tower behind the hut: once, as you come along the fence
      if (other.t < 0) { if (alive && inp && x > 330) other.t = 0; } else if (other.t < 12) other.t += dt;

      // ---- the clock
      if (!C.on && alive && inp && x > HATCH0 - 6 && y > S + 60) {
        C.on = true;
        if (fx) { fx.sfx('knock'); fx.sfx('boom', 0.35); fx.text(x + 90, y - 110, 'T-240 · THE CLOCK IS RUNNING', YELC, 20); }
      }
      if (alive) { if (x > FLOOR0 + 20 && y > -700 && y < 60) C.p1 = true; if (C.p1 && x > 4610) C.p2 = true; }
      const onMis = !!pl && !!pl.mis;
      if (C.on && (L.st === 'idle' || L.st === 'armed')) {
        // aboard: on it, or off it for no more than a hop; and from T-3 there is no getting off
        L.offT = onMis ? 0 : (L.offT || 0) + dt;
        L.aboard = alive && L.st === 'armed' && (onMis || (L.aboard && (L.offT < 1.1 || C.T <= 3)));
        // It holds only where the story must wait: for the key (T-60), and for you aboard (T-10,
        // the last arm waiting). Everywhere else it runs, and its marks have teeth, softly: at
        // T-180 the shaft's fans and lift lose power (the ladders are left); from T-120 the blast
        // doors keep a lockdown beat (open two in eight). Aboard, it does not keep you standing:
        // it runs on to the ignition
        const H = [[60, KEY.turned], [L.retries ? 6 : 10, L.aboard]];
        let F = 0, got = 240; for (const [v, p] of H) { if (!p) { F = v; break; } got = v; }
        const T0 = C.T;
        // (aboard, the last ten go at four a second: the doors, the hoses and the ignition each called in its turn)
        if (C.T < F) C.T = F; else C.T = max(F, C.T - (C.T > got ? 30 : L.aboard ? 4 : 1) * dt);
        C.hold = F > 0 && C.T <= F;
        if (!C.down && C.T <= 180 && !KEY.turned) { C.down = true; if (fx && x < FLOOR0 + 200) { fx.text(x + 60, y - 160, 'T-180 · SHAFT POWER DOWN', AMBER, 18); fx.sfx('knock', 0.6); } }
        if (!C.lock && C.T <= 120 && !KEY.turned) { C.lock = true; if (fx && x > FLOOR0 - 400 && x < SILO0) { fx.text(x + 60, -330, 'T-120 · DOORS ON LOCKDOWN', AMBER, 18); fx.sfx('knock', 0.6); } }
        if (fx && L.st === 'armed') {
          // (called by the mast, over your head: never on the missile, nor on the hint by the ring)
          // the arms over your head as you climb; aboard, each call where its thing is: the doors up at
          // the mouth, the hoses out on their booms, the ignition down at the engine (not one on another)
          for (const [thr, say, px, py] of [[45, 'ARM ONE AWAY'], [30, 'ARM TWO AWAY'], [8.5, 'SILO DOORS', MX - 330, -1560], [5, 'HOSES AWAY', 7470, -800], [3, 'IGNITION', MX - 300, -640]]) if (T0 > thr && C.T <= thr && abs(x - MX) < 1100) {
            let cx = px, cy = py;
            if (px === undefined) { cx = max(7420, min(7700, x + 60)); cy = min(y - 200, -240); if (abs(cy + 1180) < 110) cy = -1180 + (cy > -1180 ? 110 : -110); }
            fx.text(cx, cy, say, thr === 3 ? '#ffb070' : YELC, thr === 3 ? 28 : 18); fx.sfx(thr === 3 ? 'boom' : 'knock', 0.5); if (thr === 3) fx.shake(10);
          }
          if (C.T <= 3 && Math.random() < dt * 14) fx.shake(3);
        }
        if (L.st === 'armed' && C.T <= 0) liftoff(fx);
      }

      // ---- the key: one of two
      if (!KEY.turned) {
        KEY.near = alive && hypot(x - KEY.x, y - KEY.y) < 190;
        if (C.on && struck(KEY.x, KEY.y, 150)) {
          KEY.turned = true; KEY.t = 0; L.st = 'armed';
          if (fx) { fx.sfx('grab'); fx.sfx('boom', 0.6); fx.shake(7); fx.ring(KEY.x, KEY.y, RED, 200); fx.burst(KEY.x, KEY.y, 16, [RED, YEL, '#ffffff'], 240); fx.text(KEY.x + 180, KEY.y - 170, 'BOTH KEYS TURNED', '#ffb0a8', 24); }
        }
      } else KEY.t += dt;
      // (pressed against the locked door without the key: it says where the key is)
      if (!KEY.turned && alive && m.state === 'ground' && x > DOORS[2] - 90 && x < DOORS[2] && y > -60) {
        KEY.lockT = (KEY.lockT || 0) + dt;
        if (KEY.lockT > 1.2 && fx) { KEY.lockT = -3; fx.text(DOORS[2] - 260, -300, 'LOCKED · BACK AT THE CONSOLE, STRIKE THE KEY', AMBER, 16); fx.sfx('knock', 0.4); }
      } else if ((KEY.lockT || 0) > 0) KEY.lockT = 0;

      // ---- the blast doors: shut, nothing passes under the duct
      for (let k = 0; k < DOORS.length; k++) {
        const dx = DOORS[k], sh = DSH[k] = doorShut(k, t);
        if (sh < 0.35 || !alive || (y < DUCT && k !== 2) || y > 60) continue;   // (no duct over the locked one)
        if (abs(pxWas - dx) > 90 || abs(x - pxWas) > 60) continue;      // (not beside it, or just put here)
        // (stopped with its head clear of the slab: the body's centre is held 74 off the door's line)
        const side = pxWas < dx ? -1 : 1, in_ = (x - dx) * side;
        if (in_ >= DSTOP) continue;
        if (on && on.kind === 'ground') { advance(m.surf, side * (DSTOP - in_)); m.gs = 0; }
        else { m.pos.x = x = dx + side * DSTOP; if (m.vel.x * side < 0) m.vel.x = 0; if (m.state === 'lunge') { m.state = 'air'; m.lungeBug = null; } }
      }

      // ---- the cold steam across the shaft
      // (the lift's cage shelters whoever is getting on or off it)
      const caged = [car, cw].some(pl => { const a = nodeXY(pl, 0), b = nodeXY(pl, -1); return x > a.x - 15 && x < b.x + 15 && y < a.y + 12 && y > a.y - 130; });
      if (alive && !caged && (m.state === 'air' || m.state === 'lunge') && y > S && x < FLOOR0) for (const J of JETS) {
        if (x > J.x0 && x < J.x1 && y > J.y - 60 && y < J.y + 110 && jetOn(J, t)) {   // (from a step off the tread up as high as a jump: the roof is over its reach)
          if (m.state === 'lunge') { m.state = 'air'; m.lungeBug = null; }
          m.vel.y = min(m.vel.y, -500); m.vel.x = min(m.vel.x, -400); m.glideT = 0; m.flutter = false;
          if ((this.jetT || 0) < t - 0.4) { this.jetted = (this.jetted || 0) + 1; this.frostT = 1.2; if (fx) { fx.sfx('puff'); fx.burst(x, y - 20, 10, ['#e8f6ff', '#ffffff', '#bfeaff'], 200); fx.text(x - 40, y - 90, 'FROSTED', '#bfeaff', 15); } }
          this.jetT = t;
        }
      }
      this.frostT = max(0, (this.frostT || 0) - dt);
      // the lift and its counterweight going back up do not scoop up whoever is coming down the treads
      // past them (a walker off the last ladder was carried back to the top): rising, they are not landed on
      if (alive && m.state === 'air' && x > HATCH0 && x < FLOOR0 + 300) for (const [pl, p] of [[car, mod(t, 16)], [cw, mod(t + 8, 16)]]) {
        if (p > 10 && p < 15.9 && abs(x - nodeXY(pl, 0).x - 50) < 260) { m.leftCh = pl.chains[0]; m.leftT = max(m.leftT || 0, 0.05); }
      }
      // ---- the rooms' ceilings, and the hatch's own wall
      if (alive && y > S + 10) {
        const c = ceilAt(x);
        if (c !== null && y < c + 26 && m.state !== 'ground') { m.pos.y = c + 26; if (m.vel.y < 0) m.vel.y = 0; }
        if (y < terY(0) && x < HATCH0 + 60 && x > HATCH0 - 300 && m.state !== 'ground') { const wx = HATCH0 + (y - S) / TD * 50 - 4; if (x < wx) { m.pos.x = wx; if (m.vel.x < 0) m.vel.x = 0; } }
      }

      // ---- the gantry arms
      for (const A of ARMS) {
        A.a = L.st === 'idle' ? 0 : L.st === 'armed' ? 1.35 * smooth((A.thr - C.T) / 1.1) : 1.35;
        if (pl === A.pl && A.a > 0.45) { m.leaveSurface(); m.vel.y = max(m.vel.y, 60); if (fx) fx.text(x, y - 70, 'AWAY', YELC, 15); }
      }
      // ---- the hoses: let go at T-5
      for (const h of HOSES) {
        const go = L.st !== 'idle' && (L.st !== 'armed' || C.T <= 5);
        h.gone = go ? h.gone + dt : 0;
        const ch = h.v.chains[0]; ch.noGrab = go; h.v.noDraw = go;
        if (go && m.state === 'swing' && m.grab && m.grab.ch === ch) m.release ? m.release(false) : (m.grab = null, m.state = 'air');
      }

      // ---- the mast's foot: up at it, and you are on its ladder
      if (on === wayCh && upPress && x > 7520 && x < 7600 && y > -60) { m.leaveSurface(); m.pos.x = 7566; m.pos.y = -96; m.vel.x = -40; m.vel.y = 0; }
      // ---- seams: an end of a deck that meets another flush is walked across
      // (a deck's left end does not block as its right end does: there, it is being at the end and pushing on)
      let sd = !on || !alive || !inp ? 0 : m.blockDir > 0 ? 1 : m.blockDir < 0 ? -1 : 0;
      if (on && alive && inp && !sd && on.kind !== 'ground' && inp.stick.x < -0.3 && abs(x - pl.nodes[on.nodes[0]].x) < 7) sd = -1;
      if (sd) {
        const dir = sd, fy = y + 22;
        const s = seams.find(s => abs(s.x - x) < 46 && abs(s.y - fy) < 40);
        if (s && (dir > 0 ? s.r() : s.l()) && inp && (inp.stick.x * dir > 0.3)) {
          m.leaveSurface(); m.blockDir = 0; m.pos.x = s.x + dir * 14; m.vel.x = dir * max(abs(gsWas), 90); m.vel.y = 0;
        }
      }

      // ---- the launch
      if (alive && wasDead && L.st === 'fly') resetLaunch();
      wasDead = !alive;
      if (L.st === 'fly') {
        L.tau += dt;
        // (it climbs until the bloom, and does not slow: a climb that stopped was a climb gone dead)
        L.v += max(-320 * dt, min(110 * dt, 440 - L.v)); L.rise += L.v * dt;
        L.my = -L.rise; L.mx = MX + 720 * smooth(L.rise / HMAX) ** 1.5;
        // its exhaust, left behind in the air: what goes by you as you rise
        L.puffT = (L.puffT || 0) - dt;
        if (L.puffT <= 0 && L.tau > 0.3) { L.puffT = 0.05; const ny = L.my + (L.staged ? -900 : -8); trail.push([L.mx + (Math.random() - 0.5) * 60, ny + 120 + Math.random() * 200, 0, Math.random()]); if (trail.length > 90) trail.shift(); }
        if (fx && Math.random() < dt * (L.tau < 3 ? 12 : 4)) fx.shake(L.tau < 3 ? 4 : 2);
        // the first stage: warned from T+2, gone at T+5
        const sec = floor(L.tau);
        if (!L.staged && sec >= 2 && sec !== L.warn && fx) { L.warn = sec; if (sec < 5) { say(`STAGING IN ${5 - sec}`, -320, -1010, AMBER, 20); fx.sfx('knock'); } }
        if (!L.staged && L.tau >= 5) { L.staged = true; L.v1 = 0; if (fx) { fx.sfx('boom', 0.8); fx.sfx('release', 600); fx.shake(12); fx.burst(L.mx, L.my - 950, 30, ['#ffb070', '#ffffff', YEL], 420); say('STAGE ONE AWAY', -320, -1010, YELC, 22); } }
        if (L.staged) { L.v1 += 700 * dt; L.d1 = min(9000, L.d1 + L.v1 * dt); }
        // the fairing, at T+8
        const f0 = L.fair; L.fair = smooth((L.tau - 6.4) / 0.9);
        if (fx && f0 === 0 && L.fair > 0) { fx.sfx('release', 900); say('FAIRING', 330, -1560, YELC, 20); }
        // the bud in the nose: the keyhole. A strike is the key, and the lock keeps the clock:
        // it takes three, each on a beat (the keyhole lights on the beat); off the beat, it clinks
        const stNow = m.strikeT > 0, stEdge = stNow && !L.stWas; L.stWas = stNow; L.hitT = max(0, (L.hitT || 0) - dt);
        if (L.fair > 0.9 && L.hitT <= 0 && alive && ((press && hypot(x - L.mx, y - (L.my - 1545)) < 185) || (stEdge && (hypot(x - L.mx, y - (L.my - 1545)) < 140 || (m.strikeAt && hypot(m.strikeAt.x - L.mx, m.strikeAt.y - (L.my - 1545)) < 90))))) {
          L.hitT = 0.3;
          if (mod(t, 1) < 0.45) {
            L.turns = (L.turns || 0) + 1; L.turnT = 0;
            if (L.turns >= 3) bloom(fx, this);
            else if (fx) { fx.sfx('grab'); fx.ring(L.mx, L.my - 1545, '#ff9ae8', 90 + 50 * L.turns); say(L.turns === 1 ? 'ONE TURN' : 'TWO', 0, -1830, '#ffd8f6', 20); }
          } else if (fx) { fx.sfx('step'); say('ON THE BEAT', 0, -1830, AMBER, 16); }
        }
        // the fire under it: the only death here (the shards only knock you into it)
        else if (alive && L.tau > 0.4 && (y > L.my + (L.staged ? -915 : -10) || (on && on.kind === 'ground'))) m.die('fire');
      }
      for (const p of trail) p[2] += dt;
      for (const q of says) q.t += dt; while (says.length && says[0].t > 1.1) says.shift();
      // ---- the frost shards
      for (const c of ICE) {
        if (L.st !== 'fly') { if (L.st !== 'bloom' && L.st !== 'landed') c.st = 'wait'; continue; }
        if (c.st === 'wait' && L.tau >= c.at) { c.st = 'warn'; if (fx) { fx.sfx('step', 300); } }
        if (c.st === 'warn' && L.tau >= c.at + ICEW) { c.st = 'fall'; c.y = ICEY; c.vy = 0; if (fx) fx.sfx('release', 1200); }
        if (c.st === 'fall') {
          c.vy += 2200 * dt; c.y += c.vy * dt;
          const cx = L.mx + c.side * ICEX, cy = L.my + c.y;
          if (alive && abs(x - cx) < 44 && y > cy - 14 && y < cy + 80) {
            if (m.state === 'ground') m.leaveSurface();
            m.vel.x = c.side * 280; m.vel.y = 120; m.glideT = 0; c.st = 'gone'; this.iced = (this.iced || 0) + 1;
            if (fx) { fx.sfx('impact'); fx.shake(6); fx.burst(cx, cy, 14, ['#e8f6ff', '#bfeaff', '#ffffff'], 260); }
          }
          if (c.y > 200) c.st = 'gone';
        }
      }
      // (the hint by the ring is for getting aboard: once it goes, it goes)
      aboardHint.x = L.st === 'idle' || L.st === 'armed' ? 7350 : -1e5;
      if (L.st !== 'fly' && trail.length && trail[trail.length - 1][2] > 4) trail.length = 0;
      if (L.st === 'bloom') {
        L.tb += dt; L.v2 += 520 * dt; L.d2 = min(9000, L.d2 + L.v2 * dt); L.d1 = 9000;
        const u = L.u = min(1, L.tb / L.D), e = u * u * (3 - 2 * u);
        L.bx = lerp(L.bx0, LANDX, e) + 46 * sin(L.tb * 0.9) * sin(PI * u);
        L.by = lerp(L.by0, S - 14, e) - L.bv * 0.55 * (1 - Math.exp(-L.tb * 1.8)) * (1 - e);
        L.ba = 0.07 * sin(L.tb * 1.4) * (1 - u);
        this.dawn = smooth(u * 1.15);
        if (u >= 1) { L.st = 'landed'; L.ba = 0; if (fx) { fx.sfx('impact'); fx.shake(6); fx.burst(LANDX, S, 24, ['#ffe27a', '#fff6d8'], 260); } }
      } else if (L.st === 'landed') this.dawn = 1;

      pxWas = m.pos.x; gsWas = m.state === 'ground' ? m.gs : 0;
    },

    music(m) {
      if (L.st === 'bloom' || L.st === 'landed') return 'bloom';
      if (L.st === 'fly' || (L.st === 'armed' && C.T <= 3)) return 'launch';
      if (L.st === 'armed') return 'count';
      if (m.pos.x < -5900) return 'diner';
      return null;
    },
    frame(m) {
      const { x, y } = m.pos;
      if (x < XW) return road.frame(m);
      if (L.st === 'fly') return { zoom: 0.44, ax: L.mx + 30, ay: min(L.my - 1110, y + 10), k: 0.8, ease: 2 };
      if (L.st === 'bloom') return m.state === 'ground' && m.surf && m.surf.ch.plant === ring2 ? { zoom: 0.55, ax: L.bx, ay: L.by - 250, k: 0.75 } : { zoom: 0.7 };
      if (y > S && x > SILO0 + 60 && x < SILO1) return { zoom: 0.6, ax: lerp(x, 7250, 0.6), ay: y - 190, k: 0.6 };
      if (y > S + 40 && x > HATCH0 && x < FLOOR0) return { zoom: 0.72, ax: x + 110, ay: y + 40, k: 0.5 };
      if (y > CEIL - 300 && y < 60 && x >= FLOOR0 && x <= SILO0 + 60) return { zoom: 0.95, ax: x + 70, ay: y < CEIL ? y - 60 : -200, k: 0.7 };
      // the wire: its top, the intake's column of air and the ditch under it, all in the picture
      if (x < -560 && y < S + 200) return { zoom: 0.64, ax: x + 170, ay: S - 230, k: 0.6 };
      if (y < S + 20 && L.st !== 'bloom') return { zoom: 0.92, ax: x + 70, ay: min(y - 60, S - 150), k: 0.6 };
      return null;
    },

    drawSky(R, G, Wd, Ht) { drawSky(R, this, Wd, Ht); },
    // (the road draws what is left of the wire, and this file what is right of it)
    drawBack(R, G, v) { drawRoadBack(R, v, road); if (v.x1 > XW) drawBack(R, this, v.x0 < XW ? { ...v, x0: XW } : v, D); },
    drawMid(R, G, v) { drawRoadMid(R, v, road); drawMid(R, this, v, D); },
    drawFront(R, G, v) { if (v.x1 > XW) drawFront(R, this, v.x0 < XW ? { ...v, x0: XW } : v, D); },
  };
  const D = { WAY: way, ROOF, PRAIRIE, TRAYS, CRATES, GALLERY, BUNK, HUT, railAt, door, trail };
  return world;
}

/* ================================================================ drawing */
// a moth: two pairs of pale wings beating, eye-spots, a furred body, feathered feelers
function drawSiloMoth(ctx, b, t) {
  const f = b.vx < -5 ? -1 : 1, beat = 0.25 + 0.75 * abs(sin(t * 13 + b.hx)), lift = sin(t * 13 + b.hx) * 3;
  ctx.scale(f, 1);
  const wg = new Path2D();
  for (const s of [-1, 1]) {
    // fore wing and hind wing, folded toward the body as they beat (seen edge-on: thin)
    wg.moveTo(0, -2); wg.quadraticCurveTo(-8, -22 * beat + lift, -24, -20 * beat + lift); wg.quadraticCurveTo(-20, -6 * beat, -2, 1);
    wg.moveTo(0, 1); wg.quadraticCurveTo(-6, 14 * beat * 0.6, -16, 12 * beat * 0.6 + 2); wg.quadraticCurveTo(-10, 4, 0, 2);
    ctx.save(); ctx.scale(s, 1); ctx.fillStyle = 'rgba(70,56,36,0.9)'; ctx.fill(wg); glow(ctx, wg, '#ffd9a0', '#fff6e0', 1, 0.9); ctx.restore();
  }
  const sp = new Path2D(); for (const s of [-1, 1]) { sp.moveTo(s * 13 + 3, -12 * beat); sp.arc(s * 13, -12 * beat, 3, 0, PI * 2); }
  ctx.fillStyle = 'rgba(255,170,90,0.8)'; ctx.fill(sp);
  const bd = new Path2D(); bd.ellipse(1, 1, 4, 9, 0.2, 0, PI * 2); ctx.fillStyle = '#3a2a18'; ctx.fill(bd); glow(ctx, bd, '#ffe2b0', '#ffffff', 0.8, 0.8);
  const an = new Path2D(); an.moveTo(2, -8); an.quadraticCurveTo(4, -16, 10, -19); an.moveTo(0, -8); an.quadraticCurveTo(-2, -16, -7, -20);
  ctx.strokeStyle = 'rgba(255,226,176,0.8)'; ctx.lineWidth = 1.2; ctx.stroke(an);
}
const inX = (v, x0, x1) => x1 > v.x0 && x0 < v.x1;
const inBox = (v, x0, y0, x1, y1) => x1 > v.x0 && x0 < v.x1 && y1 > v.y0 && y0 < v.y1;
const seg = (p, x0, y0, x1, y1) => { p.moveTo(x0, y0); p.lineTo(x1, y1); };
const nodeXY = (pl, i) => { const N = pl.chains[0].nodes, n = pl.nodes[N[i < 0 ? N.length + i : i]]; return n; };

// a room cut in the earth: its back wall, and the lines the concrete was poured in
function room(ctx, v, x0, y0, x1, y1, fill = WALL) {
  if (!inBox(v, x0, y0, x1, y1)) return false;
  const xa = max(x0, v.x0), xb = min(x1, v.x1), ya = max(y0, v.y0), yb = min(y1, v.y1);
  ctx.fillStyle = fill; ctx.fillRect(xa, ya, xb - xa, yb - ya);
  const c = new Path2D();
  for (let y = ceil(ya / 150) * 150; y < yb; y += 150) seg(c, xa, y, xb, y);
  for (let x = ceil(xa / 300) * 300; x < xb; x += 300) seg(c, x, ya, x, yb);
  ctx.strokeStyle = 'rgba(150,175,190,0.055)'; ctx.lineWidth = 1.2; ctx.stroke(c);
  return true;
}
// a lamp turning: red, and its beam going round
function beacon(ctx, x, y, t, ph = 0, k = 1) {
  const a = t * 3.1 + ph, f = 0.5 + 0.5 * cos(a);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = `rgba(255,50,40,${(0.035 + 0.075 * f) * k})`; ctx.beginPath(); ctx.arc(x, y, 120, 0, PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(255,70,50,${(0.1 + 0.3 * f) * k})`; ctx.beginPath(); ctx.arc(x, y, 22, 0, PI * 2); ctx.fill();
  const bx = sin(a), w = 30 + 60 * abs(bx);
  ctx.fillStyle = `rgba(255,60,40,${0.05 * k * (1 - 0.6 * f)})`; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + bx * 330, y - w); ctx.lineTo(x + bx * 330, y + w); ctx.closePath(); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = `rgba(255,${90 + 120 * f | 0},${70 + 100 * f | 0},${0.95 * k})`; ctx.fillRect(x - 6, y - 8, 12, 14);
  ctx.fillStyle = '#20262c'; ctx.fillRect(x - 9, y + 6, 18, 5);
}
// a lamp on its cord, and the light under it
function lamp(ctx, x, y, top, t, col = '255,214,140') {
  ctx.strokeStyle = 'rgba(160,175,185,0.35)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, y - 10); ctx.stroke();
  const f = 0.86 + 0.14 * sin(t * 7 + x) * sin(t * 3.1 + x * 0.3);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = `rgba(${col},${0.045 * f})`; ctx.beginPath(); ctx.moveTo(x - 12, y); ctx.lineTo(x - 150, y + 300); ctx.lineTo(x + 150, y + 300); ctx.lineTo(x + 12, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = `rgba(${col},${0.10 * f})`; ctx.beginPath(); ctx.arc(x, y, 46, 0, PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  const sh = new Path2D(); sh.moveTo(x - 20, y); sh.lineTo(x - 8, y - 12); sh.lineTo(x + 8, y - 12); sh.lineTo(x + 20, y); sh.closePath();
  ctx.fillStyle = '#1b2228'; ctx.fill(sh); ctx.strokeStyle = 'rgba(255,214,140,0.8)'; ctx.lineWidth = 1.4; ctx.stroke(sh);
  ctx.fillStyle = `rgba(255,244,210,${0.9 * f})`; ctx.beginPath(); ctx.arc(x, y + 3, 5, 0, PI * 2); ctx.fill();
}
// the countdown, on a wall
function clockPanel(ctx, w, x, y, s, t) {
  const { C, L } = w, W = 170 * s, H = 74 * s;
  ctx.fillStyle = '#04060a'; ctx.fillRect(x - W / 2, y - H / 2, W, H);
  ctx.strokeStyle = 'rgba(255,210,31,0.55)'; ctx.lineWidth = 2 * s; ctx.strokeRect(x - W / 2, y - H / 2, W, H);
  const fly = L.st === 'fly', done = L.st === 'bloom' || L.st === 'landed';
  const txt = done ? '--:--' : fly ? 'T+' + String(floor(L.tau)).padStart(3, '0') : 'T-' + String(ceil(C.T)).padStart(3, '0');
  const hold = !fly && !done && C.hold;
  ctx.font = `700 ${34 * s}px ui-monospace, Menlo, Consolas, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = hold ? AMBER : RED; ctx.globalAlpha = 0.25; ctx.fillText(txt, x, y - 9 * s + 1.5); ctx.globalAlpha = 1; ctx.fillText(txt, x, y - 9 * s);
  // the beat: eight lamps, one lit; the first four are the doors' open beats
  const b = floor(mod(t, 8));
  for (let i = 0; i < 8; i++) { ctx.fillStyle = i === b ? (i < 4 ? GRN : RED) : i < 4 ? 'rgba(77,255,154,0.16)' : 'rgba(255,59,48,0.16)'; ctx.fillRect(x - W / 2 + (12 + i * 14) * s, y + 20 * s, 9 * s, 7 * s); }
  if (hold && sin(t * 6) > -0.3) { ctx.font = `700 ${13 * s}px ui-monospace, Menlo, Consolas, monospace`; ctx.fillStyle = AMBER; ctx.fillText('HOLD', x + W / 2 - 26 * s, y + 24 * s); }
  ctx.textAlign = 'left';
}
function flower(ctx, x, y, r, open, t, a = 1, col = '#ff7ae0', core = '#fff0fb') {
  if (a <= 0.01) return;
  const p = new Path2D();
  for (let i = 0; i < 6; i++) {
    const an = -PI / 2 + (i - 2.5) * (0.16 + 0.89 * open), rr = r * (0.7 + 0.5 * open);
    p.moveTo(x, y); p.quadraticCurveTo(x + cos(an - 0.4) * rr * 0.7, y + sin(an - 0.4) * rr * 0.7, x + cos(an) * rr, y + sin(an) * rr);
    p.quadraticCurveTo(x + cos(an + 0.4) * rr * 0.7, y + sin(an + 0.4) * rr * 0.7, x, y);
  }
  ctx.fillStyle = `rgba(255,90,220,${(0.2 + 0.25 * open) * a})`; ctx.fill(p);
  glow(ctx, p, col, core, 1 + r * 0.02, a * (0.55 + 0.45 * open));
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,150,235,${0.09 * a * (0.4 + open)})`;
  ctx.beginPath(); ctx.arc(x, y, r * 2.8, 0, PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}
// hazard stripes along a line
function stripes(ctx, x0, y0, x1, y1, wd, a = 0.8) {
  ctx.save(); ctx.lineCap = 'butt';
  ctx.strokeStyle = `rgba(20,18,4,${a})`; ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.strokeStyle = `rgba(255,210,31,${a})`; ctx.setLineDash([wd, wd]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.restore();
}

function drawSky(R, w, Wd, Ht) {
  const { ctx } = R, t = R.t, L = w.L, cy = R.cam.y;
  const dawn = w.dawn || 0;
  if (dawn > 0.01) {
    // sunrise: the east goes gold from the ground up
    const g = ctx.createLinearGradient(0, 0, 0, Ht);
    g.addColorStop(0, `rgba(60,70,130,${0.35 * dawn})`); g.addColorStop(0.55, `rgba(230,120,110,${0.4 * dawn})`); g.addColorStop(0.86, `rgba(255,190,100,${0.7 * dawn})`); g.addColorStop(1, `rgba(255,226,150,${0.8 * dawn})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, Wd, Ht);
    const sx = Wd * 0.72, sy = Ht * (0.9 - 0.1 * dawn) - (cy - S) * 0.04 * R.z;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) { ctx.fillStyle = `rgba(255,220,150,${0.10 * dawn})`; ctx.beginPath(); ctx.arc(sx, sy, Ht * (0.06 + 0.09 * i), 0, PI * 2); ctx.fill(); }
    ctx.fillStyle = `rgba(255,246,220,${0.9 * dawn})`; ctx.beginPath(); ctx.arc(sx, sy, Ht * 0.035, 0, PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  if (L.st === 'bloom' || L.st === 'landed') {
    // the aurora: curtains of rays, fading as the day comes
    const A = smooth(L.tb / 1.6) * (1 - 0.85 * dawn);
    if (A > 0.01) {
      // (painted small every other frame and laid over the sky enlarged: soft, and cheap)
      const U = w.aur || (w.aur = { c: document.createElement('canvas'), n: 0 }), aw = 160, ah = 90;
      if (U.c.width !== aw) { U.c.width = aw; U.c.height = ah; }
      if (U.n++ % 2 === 0) {
        const g = U.c.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, aw, ah); g.globalCompositeOperation = 'lighter';
        for (let c = 0; c < 3; c++) {
          const col = ['90,255,170', '110,220,255', '230,130,255'][c];
          for (let i = 0; i < aw; i++) {
            const u = i / aw * 2200 + R.cam.x * 0.03 * (c + 1);
            const y = ah * (0.36 + 0.1 * c + 0.08 * sin(u * 0.011 + t * 0.21 + c * 2.1) + 0.03 * sin(u * 0.037 - t * 0.13));
            const h = ah * (0.24 + 0.09 * sin(u * 0.023 + t * 0.5 + c * 1.3) + 0.04 * sin(u * 0.09 - t * 0.7) + 0.03 * sin(u * 0.31 + t * 1.3));
            const a = 0.07 + 0.11 * sin(u * 0.017 + t * 0.33 + c * 1.7) ** 2;
            g.fillStyle = `rgba(${col},${a * 0.5})`; g.fillRect(i, y - h, 1, h);
            g.fillStyle = `rgba(${col},${a})`; g.fillRect(i, y - h * 0.5, 1, h * 0.5);
            g.fillStyle = `rgba(${col},${a * 1.4})`; g.fillRect(i, y - h * 0.18, 1, h * 0.18);
          }
        }
      }
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = A; ctx.imageSmoothingEnabled = true;
      ctx.drawImage(U.c, 0, 0, Wd, Ht);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  } else if (L.st === 'fly') {
    // its own light on the sky
    ctx.fillStyle = `rgba(255,150,70,${0.07 + 0.03 * sin(t * 31)})`; ctx.fillRect(0, 0, Wd, Ht);
  }
}

function drawBack(R, w, v, D) {
  const { ctx } = R, t = R.t, { C, L, KEY } = w;
  // ---------------------------------------------------------- the earth, and the rooms in it
  if (v.y1 > S) {
    ctx.fillStyle = EARTH; ctx.fillRect(max(v.x0, XW), S, min(v.x1, 10460) - max(v.x0, XW), min(v.y1, 900) - S);
    // strata, faint
    ctx.strokeStyle = 'rgba(150,170,180,0.05)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let y = S + 70; y < min(v.y1, 200); y += 170) { if (y < v.y0) continue; ctx.moveTo(v.x0, y + 10 * sin(v.x0 * 0.003 + y)); for (let x = v.x0; x <= v.x1; x += 160) ctx.lineTo(x, y + 14 * sin(x * 0.003 + y)); }
    ctx.stroke();
    if (v.y0 < S + 200) {
      ctx.strokeStyle = 'rgba(190,170,120,0.10)'; ctx.lineWidth = 34; ctx.beginPath(); ctx.moveTo(v.x0, S + 18); ctx.lineTo(v.x1, S + 18); ctx.stroke();
      ctx.lineWidth = 1.4; ctx.setLineDash([40, 22]); for (const [d, a] of [[44, 0.22], [82, 0.14], [130, 0.08]]) { ctx.strokeStyle = `rgba(200,180,130,${a})`; ctx.lineDashOffset = d * 3; ctx.beginPath(); ctx.moveTo(v.x0 - (v.x0 % 62), S + d); ctx.lineTo(v.x1, S + d); ctx.stroke(); } ctx.setLineDash([]);
    }
    // what it is cut in: broken rock under the prairie, steel sheet under the floors
    strataUnder(R, Object.assign([[XW, S], [10460, S]], { body: 'rock' }), v);
    strataUnder(R, D.WAY.filter(p => p[0] >= HATCH0), v);
    const e = new Path2D();
    // the shaft: six bays, stepping down; the hatch's well
    if (inX(v, HATCH0 - 20, FLOOR0 + 40)) {
      room(ctx, v, HATCH0, S, HATCH1, S + 40, WALL2);
      for (let i = 0; i <= 4; i++) {
        const x0 = HATCH0 + TW * i - (i ? 10 : 0), x1 = HATCH0 + TW * (i + 1) + 50, y0 = bayCeil(i), y1 = terY(i);
        room(ctx, v, x0, y0, x1, y1, i % 2 ? WALL : WALL2);
        seg(e, i ? x0 + 60 : HATCH1, y0, x1, y0); seg(e, x1, y0, x1, bayCeil(i + 1) > y0 ? min(bayCeil(i + 1), y1) : y0);
      }
      seg(e, HATCH0, S, HATCH0, S + 60); seg(e, HATCH1, S, HATCH1, S + 30);
    }
    // the tunnel, the bunk room over it, the silo and its pit
    if (inX(v, FLOOR0 - 60, SILO0 + 10)) {
      room(ctx, v, FLOOR0 - 50, CEIL, SILO0, 0, WALL);
      room(ctx, v, 4600, CEIL, 5460, 0, WALL2);
      room(ctx, v, 5790, -660, 6100, CEIL, WALL2);
      seg(e, FLOOR0 + 50, CEIL, 5790, CEIL); seg(e, 5790, CEIL, 5790, -660); seg(e, 5790, -660, 6100, -660); seg(e, 6100, -660, 6100, CEIL); seg(e, 6100, CEIL, SILO0, CEIL);
    }
    if (inX(v, SILO0 - 10, SILO1 + 10)) {
      room(ctx, v, SILO0, S, SILO1, 0, WALL2);
      room(ctx, v, 6900, 0, 7260, 150, '#0a0d10');
      seg(e, SILO0, CEIL, SILO0, S); seg(e, SILO1, 0, SILO1, S);
      // the silo's rings
      const rg = new Path2D(); for (let y = -200; y > S; y -= 200) if (y > v.y0 && y < v.y1) seg(rg, SILO0, y, SILO1, y);
      ctx.strokeStyle = 'rgba(160,180,195,0.10)'; ctx.lineWidth = 3; ctx.stroke(rg);
    }
    glow(ctx, e, CON, CONC, 1.2, 0.3);
    // the washout under the wire is open to the night
    if (inX(v, DITCH[0], DITCH[3])) { const dt = poly([[DITCH[0], S], [DITCH[1], S + DD], [DITCH[2], S + DD], [DITCH[3], S]]); ctx.fillStyle = '#0b1424'; ctx.fill(dt); }
  }

  // ---------------------------------------------------------- 0: the wire
  if (inX(v, XW - 60, -200) && v.y0 < S + 160) {
    // the road in: a pole and its lamp
    const pl = new Path2D(); seg(pl, -1740, S, -1740, S - 300); seg(pl, -1740, S - 290, -1700, S - 290);
    ctx.strokeStyle = 'rgba(160,175,185,0.5)'; ctx.lineWidth = 3; ctx.stroke(pl); lamp(ctx, -1700, S - 270, S - 290, t);
    // the guard tower: four legs, a cabin, its lamp hung out toward the wire
    const tw = new Path2D(); seg(tw, GTOWER - 70, S, GTOWER - 44, S - 300); seg(tw, GTOWER + 70, S, GTOWER + 44, S - 300);
    for (let k = 0; k < 4; k++) { const y0 = S - k * 75, y1 = y0 - 75, a0 = GTOWER - 70 + 26 * k / 4, b0 = GTOWER + 70 - 26 * k / 4, a1 = GTOWER - 70 + 26 * (k + 1) / 4, b1 = GTOWER + 70 - 26 * (k + 1) / 4; seg(tw, a0, y0, b1, y1); seg(tw, b0, y0, a1, y1); }
    ctx.strokeStyle = 'rgba(150,170,190,0.34)'; ctx.lineWidth = 1.8; ctx.stroke(tw);
    const cab = poly([[GTOWER - 60, S - 300], [GTOWER + 60, S - 300], [GTOWER + 60, S - 380], [GTOWER - 60, S - 380]]); ctx.fillStyle = '#0c1218'; ctx.fill(cab); glow(ctx, cab, CON, CONC, 1, 0.45);
    const rf = new Path2D(); seg(rf, GTOWER - 70, S - 384, GTOWER + 70, S - 384); glow(ctx, rf, YEL, YELC, 1.7, 0.95);
    ctx.fillStyle = `rgba(255,205,120,${0.18 + 0.04 * sin(t * 1.9)})`; ctx.fillRect(GTOWER - 44, S - 366, 88, 40);
    ctx.strokeStyle = 'rgba(160,175,185,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(GTOWER + 60, S - 330); ctx.lineTo(GTOWER + 130, S - 330); ctx.stroke(); lamp(ctx, GTOWER + 130, S - 310, S - 330, t);
    // the air intake: a grille in the ground, a fan under it, turning on the beat, and its updraught
    const on = mod(t, 8) < 4, soon = !on && mod(t, 8) > 7.2, g = new Path2D(); g.rect(INTAKE - 80, S - 16, 160, 16);
    for (let x = INTAKE - 70; x < INTAKE + 80; x += 20) seg(g, x, S - 16, x, S);
    ctx.fillStyle = '#10171d'; ctx.fill(g); glow(ctx, g, on ? '#bfeaff' : soon ? AMBER : CON, '#ffffff', 1.1, on ? 0.95 : 0.55);
    stripes(ctx, INTAKE - 80, S - 22, INTAKE + 80, S - 22, 10, 0.8);
    if (on) { ctx.strokeStyle = 'rgba(200,235,255,0.24)'; ctx.lineWidth = 1.8; ctx.beginPath(); for (let k = 0; k < 12; k++) { const u = mod(t * 1.5 + k / 12, 1), xx = INTAKE + (hash(k + 5) - 0.5) * 140; ctx.moveTo(xx, S - 30 - u * 640); ctx.lineTo(xx, S - 80 - u * 640); } ctx.stroke(); }
    // the wire: seen end on, a post, the mesh going away from you, barbed coils on top, and the sign
    const mesh = new Path2D(), top = S - WIREH;
    seg(mesh, WIRE, S - 12, WIRE, top); seg(mesh, WIRE - 70, S - 38, WIRE - 70, top - 14);
    for (let k = 0; k < 9; k++) { const y = S - 12 - k * (WIREH - 12) / 8; seg(mesh, WIRE, y, WIRE - 70, y - 26 + k * 1.5); }
    for (let k = 0; k < 6; k++) { const a = top + 10 + 60 * k; seg(mesh, WIRE - 70, a - 18, WIRE, a + 40); }
    ctx.strokeStyle = 'rgba(170,185,200,0.45)'; ctx.lineWidth = 1.4; ctx.stroke(mesh);
    const post = new Path2D(); seg(post, WIRE, S - 12, WIRE, top - 20); seg(post, WIRE, top - 20, WIRE - 44, top - 60); glow(ctx, post, CON, CONC, 1.6, 0.8);
    const bw = new Path2D(); for (let k = 0; k < 7; k++) { const cx = WIRE - 6 - k * 6, cy = top - 26 - k * 5; bw.moveTo(cx + 14, cy); bw.arc(cx, cy, 14, 0, PI * 2); }
    ctx.strokeStyle = 'rgba(200,210,225,0.5)'; ctx.lineWidth = 1.1; ctx.stroke(bw);
    const sg = poly([[WIRE - 118, S - 230], [WIRE - 10, S - 230], [WIRE - 10, S - 170], [WIRE - 118, S - 170]]); ctx.fillStyle = '#2a0806'; ctx.fill(sg); glow(ctx, sg, RED, '#ffd0c8', 0.9, 0.7);
    ctx.font = '700 11px ui-monospace, Menlo, monospace'; ctx.fillStyle = '#ffd0c8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('RESTRICTED', WIRE - 64, S - 210); ctx.fillText('DEADLY FORCE', WIRE - 64, S - 190); ctx.textAlign = 'left';
    // inside the wire: a jeep parked under a lamp
    const jp = poly([[-560, S - 8], [-560, S - 44], [-520, S - 48], [-500, S - 76], [-430, S - 76], [-420, S - 48], [-360, S - 44], [-360, S - 8]]);
    ctx.fillStyle = '#10161a'; ctx.fill(jp); glow(ctx, jp, CON, CONC, 1, 0.45);
    for (const wx of [-520, -400]) { ctx.strokeStyle = 'rgba(190,205,215,0.55)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(wx, S - 12, 12, 0, PI * 2); ctx.stroke(); }
    const lp = new Path2D(); seg(lp, -300, S, -300, S - 330); seg(lp, -300, S - 320, -350, S - 320); ctx.strokeStyle = 'rgba(160,175,185,0.5)'; ctx.lineWidth = 3; ctx.stroke(lp); lamp(ctx, -350, S - 300, S - 320, t);
    // the washout under it: rain-cut, a little water standing in it
    ctx.fillStyle = 'rgba(30,50,70,0.5)'; ctx.fillRect(DITCH[1] + 10, S + DD - 8, DITCH[2] - DITCH[1] - 20, 8);
  }

  // ---------------------------------------------------------- 1: the surface
  if (inX(v, -420, 1950) && v.y0 < S + 40) {
    // the fence: posts, wire, a gap under it a mantis's width
    const fn = new Path2D();
    for (let x = 430; x <= 700; x += 54) { seg(fn, x, S, x, S - 150); seg(fn, x, S - 150, x + 14, S - 168); }
    for (const h of [40, 80, 120, 150]) seg(fn, 430, S - h, 700, S - h);
    ctx.strokeStyle = 'rgba(170,185,200,0.4)'; ctx.lineWidth = 1.6; ctx.stroke(fn);
    const sg = poly([[520, S - 132], [606, S - 132], [606, S - 92], [520, S - 92]]); ctx.fillStyle = '#1a1604'; ctx.fill(sg); glow(ctx, sg, YEL, YELC, 0.9, 0.7);
    ctx.font = '700 11px ui-monospace, Menlo, monospace'; ctx.fillStyle = YEL; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('NO ENTRY', 563, S - 118); ctx.fillText('USAF', 563, S - 104); ctx.textAlign = 'left';
    // the guard hut, its window lit, the clock on its wall
    const hut = poly([[790, S], [790, S - 170], [1000, S - 170], [1000, S]]); ctx.fillStyle = '#0c1218'; ctx.fill(hut); glow(ctx, hut, CON, CONC, 1, 0.4);
    ctx.fillStyle = `rgba(255,205,120,${0.22 + 0.04 * sin(t * 2.3)})`; ctx.fillRect(810, S - 140, 46, 56); ctx.strokeStyle = 'rgba(255,214,140,0.6)'; ctx.lineWidth = 1.2; ctx.strokeRect(810, S - 140, 46, 56);
    clockPanel(ctx, w, 925, S - 108, 0.62, t);
    lamp(ctx, 1040, S - 216, S - 240, t); ctx.strokeStyle = 'rgba(160,175,185,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(1000, S - 240); ctx.lineTo(1040, S - 240); ctx.stroke();
    // the lamp tower behind it, and on it the other one, by a flower
    const tw = new Path2D(); seg(tw, 850, S - 170, 878, S - 450); seg(tw, 960, S - 170, 932, S - 450); seg(tw, 860, S - 450, 950, S - 450);
    for (let k = 0; k < 4; k++) { const y0 = S - 170 - k * 70, y1 = y0 - 70, a0 = 850 + 28 * k / 4, b0 = 960 - 28 * k / 4, a1 = 850 + 28 * (k + 1) / 4, b1 = 960 - 28 * (k + 1) / 4; seg(tw, a0, y0, b1, y1); seg(tw, b0, y0, a1, y1); }
    ctx.strokeStyle = 'rgba(150,170,190,0.28)'; ctx.lineWidth = 1.6; ctx.stroke(tw);
    const o = w.other, ot = o.t < 0 ? 0 : o.t;
    if (ot < 8.6) {
      const open = ot < 5.2 ? 1 : max(0, 1 - (ot - 5.2) / 1.6), gone = ot < 3.4 ? 0 : min(1, (ot - 3.4) / 1.5);
      flower(ctx, o.x + 34, o.y - 26, 15, open, t, open > 0.02 ? 1 : 0);
      ctx.strokeStyle = 'rgba(125,255,184,0.6)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(o.x + 34, o.y + 2); ctx.lineTo(o.x + 34, o.y - 24); ctx.stroke();
      drawOther(ctx, o.x - 30 + 60 * gone, o.y + 2 - 10 * gone, 0.8 * (1 - 0.6 * gone), ot < 1.6 ? cos(PI * min(1, ot / 1.2)) : ot < 2.6 ? -1 : -cos(PI * min(1, (ot - 2.6) / 0.8)), gone);
    }
    // the headframe over the shaft: a wall, a wheel that turns on the beat, the cable going down
    const hf = poly([[HEAD, S], [HEAD, S - 520], [HEAD + 300, S - 520], [HEAD + 340, S]]); ctx.fillStyle = '#0b1016'; ctx.fill(hf); glow(ctx, hf, CON, CONC, 1.1, 0.4);
    stripes(ctx, HEAD + 3, S - 6, HEAD + 3, S - 200, 8, 0.7);
    const wx = HEAD + 150, wy = S - 420, wh = new Path2D(); wh.arc(wx, wy, 62, 0, PI * 2);
    const ang = floor(t) * 0.5 + smooth((t % 1) * 3) * 0.5;
    for (let k = 0; k < 6; k++) seg(wh, wx, wy, wx + cos(ang + k * PI / 3) * 62, wy + sin(ang + k * PI / 3) * 62);
    glow(ctx, wh, YEL, YELC, 1, 0.55);
    ctx.strokeStyle = 'rgba(200,210,220,0.4)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(wx - 62, wy); ctx.lineTo(HATCH0 + 70, S + 10); ctx.stroke();
    beacon(ctx, HEAD + 150, S - 536, t, 1);
    // the hatch's collar and its lid, thrown back
    const col = new Path2D(); col.rect(HATCH0 - 26, S - 16, 26, 16); col.rect(HATCH1, S - 16, 26, 16); seg(col, HATCH1 + 20, S - 16, HATCH1 + 34, S - 120); seg(col, HATCH1 + 34, S - 120, HATCH1 + 44, S - 118);
    ctx.fillStyle = '#191503'; ctx.fill(col); glow(ctx, col, YEL, YELC, 1, 0.7);
  }

  // ---------------------------------------------------------- 2: the shaft
  if (inX(v, HATCH0, FLOOR0 + 260) && v.y1 > S) {
    // the rails, the lift's and (over it) the counterweight's
    for (const dy of [14, -56]) {
      const r = new Path2D(); r.moveTo(RAIL[0][0] - 80, RAIL[0][1] + dy); for (const [x, y] of RAIL) r.lineTo(x, y + dy); r.lineTo(RAIL[3][0] + 70, RAIL[3][1] + dy);
      ctx.strokeStyle = dy > 0 ? 'rgba(255,210,31,0.22)' : 'rgba(170,190,205,0.2)'; ctx.lineWidth = 3; ctx.stroke(r);
    }
    // the lamps the moths keep to, the fans, the lamps turning, a clock in every other bay
    for (const [x, y] of LAMPS) if (inBox(v, x - 160, y - 400, x + 160, y + 320)) lamp(ctx, x, y, bayCeil(bayOf(x - 200)), t);
    for (const [fx, i] of FANS) {
      const fy = terY(i); if (!inBox(v, fx - 120, fy - 500, fx + 120, fy + 40)) continue;
      const on = w.fanOn(t), g = new Path2D(); g.rect(fx - 70, fy - 10, 140, 10);
      const sp = on ? t * 22 : floor(t) * 0.7; for (let k = 0; k < 4; k++) { const c = cos(sp + k * PI / 2); seg(g, fx, fy - 5, fx + c * 62, fy - 5 - 3 * sin(sp + k)); }
      glow(ctx, g, on ? '#bfeaff' : CON, '#ffffff', 1, on ? 0.9 : 0.4);
      if (on) { ctx.strokeStyle = 'rgba(200,235,255,0.22)'; ctx.lineWidth = 1.6; ctx.beginPath(); for (let k = 0; k < 9; k++) { const u = mod(t * 1.5 + k / 9, 1), xx = fx + (hash(k) - 0.5) * 120; ctx.moveTo(xx, fy - 20 - u * 440); ctx.lineTo(xx, fy - 60 - u * 440); } ctx.stroke(); }
    }
    for (const J of JETS) {
      if (!inBox(v, J.x0 - 60, J.y - 120, J.nx + 80, J.y + 200)) continue;
      const on = jetOn(J, t), soon = jetSoon(J, t), nz = new Path2D(); nz.rect(J.nx - 6, J.y - 18, 46, 36); if (J.i < 4) { nz.rect(J.nx + 10, bayCeil(J.i + 1), 16, J.y - 18 - bayCeil(J.i + 1)); }   // (on its pipe, let down from the wall over the next bay)
      ctx.fillStyle = '#10171d'; ctx.fill(nz); glow(ctx, nz, on ? '#bfeaff' : soon ? AMBER : CON, '#ffffff', 1.1, on ? 0.95 : 0.55);
      // its reach, marked on the tread under it: frost-white while it blows, amber as it is about to
      const tr = new Path2D(); seg(tr, J.x0, J.y + 154, J.x1, J.y + 154);
      ctx.strokeStyle = on ? 'rgba(200,236,255,0.55)' : soon ? `rgba(255,176,46,${0.35 + 0.3 * (sin(t * 18) > 0)})` : 'rgba(150,175,190,0.12)'; ctx.lineWidth = 4; ctx.setLineDash([18, 12]); ctx.stroke(tr); ctx.setLineDash([]);
      if (on || soon) {
        // the sheet of it: out of the nozzle, spreading down over the tread, as high as a jump
        const k = on ? 1 : 0.22, pf = new Path2D();
        for (let q = 0; q < 22; q++) { const u = mod(t * 2.2 + q / 22, 1), px = lerp(J.nx - 10, J.x0, u), py = J.y + (hash(q) * 2 - 0.8) * 90 * min(1, u * 2.4) + sin(q * 2.3 + t * 6) * 10, r = 10 + 34 * u; pf.moveTo(px + r, py); pf.arc(px, py, r, 0, PI * 2); }
        ctx.fillStyle = `rgba(225,242,255,${0.17 * k})`; ctx.fill(pf);
        const ln = new Path2D(); for (let q = 0; q < 8; q++) { const u = mod(t * 3 + q / 8, 1), yy = J.y - 40 + q * 24 * min(1, u * 2.4); seg(ln, lerp(J.nx, J.x0, u), yy, lerp(J.nx, J.x0, u) - 60, yy); }
        ctx.strokeStyle = `rgba(235,248,255,${0.5 * k})`; ctx.lineWidth = 1.8; ctx.stroke(ln);
      }
    }
    for (let i = 0; i <= 4; i++) {
      const x0 = HATCH0 + TW * i, y = terY(i); if (!inBox(v, x0 - 100, y - 600, x0 + TW + 100, y + 20)) continue;
      beacon(ctx, x0 + 395, y - 215, t, i * 1.3, 0.8);
      if (i % 2 === 0) clockPanel(ctx, w, x0 + 150, y - 200, 0.8, t);
      // a number on the wall: how deep
      ctx.font = '700 46px ui-monospace, Menlo, monospace'; ctx.fillStyle = 'rgba(255,210,31,0.10)'; ctx.textBaseline = 'middle'; ctx.fillText(`-${(i + 1) * 30}`, x0 + 240, y - 90);
      // a pipe leaking cold
      const px = x0 + 300, p = new Path2D(); seg(p, px, bayCeil(i), px, y - 330); seg(p, px, y - 330, px + 60, y - 330);
      ctx.strokeStyle = 'rgba(150,170,185,0.3)'; ctx.lineWidth = 6; ctx.stroke(p);
    }
  }

  // ---------------------------------------------------------- 3: the tunnel and the control room
  if (inX(v, FLOOR0 - 60, SILO0) && v.y1 > -700 && v.y0 < 100) {
    // pipes along the roof, lamps
    const pp = new Path2D(); seg(pp, FLOOR0, CEIL + 22, 4600, CEIL + 22); seg(pp, 5460, CEIL + 22, SILO0, CEIL + 22); seg(pp, FLOOR0, CEIL + 40, SILO0, CEIL + 40);
    ctx.strokeStyle = 'rgba(150,170,185,0.25)'; ctx.lineWidth = 7; ctx.stroke(pp);
    for (const x of [3860, 4165, 4380, 4900, 5380, 5730, 5980]) if (inX(v, x - 160, x + 160)) lamp(ctx, x, CEIL + 76, CEIL, t, x === 4900 || x === 5380 ? '190,255,220' : '255,214,140');
    if (inX(v, 4150, 4420)) clockPanel(ctx, w, 4285, -175, 0.8, t);
    if (inX(v, 5700, 6050)) clockPanel(ctx, w, 5900, -175, 0.8, t);
    // the door frames (the slabs are drawn in front)
    for (let k = 0; k < DOORS.length; k++) {
      const x = DOORS[k]; if (!inX(v, x - 80, x + 80)) continue;
      ctx.fillStyle = '#0a0e12'; ctx.fillRect(x - 34, CEIL, 68, CEIL * -1 + DUCT + 30); if (k !== 2) { ctx.fillStyle = '#02030480'; ctx.fillRect(x - 34, CEIL + 22, 68, 80); }
      const fr = new Path2D(); fr.rect(x - 34, -228, 68, 228); glow(ctx, fr, CON, CONC, 1, 0.35);
    }
    // ---- the control room
    if (inX(v, 4560, 5500)) {
      // the glass: a long window in the back wall, and what is in it
      const gx0 = 4700, gx1 = 5380, gy0 = -270, gy1 = -60;
      ctx.fillStyle = 'rgba(30,60,70,0.35)'; ctx.fillRect(gx0, gy0, gx1 - gx0, gy1 - gy0);
      ctx.save(); ctx.beginPath(); ctx.rect(gx0, gy0, gx1 - gx0, gy1 - gy0); ctx.clip();
      ctx.strokeStyle = 'rgba(180,240,255,0.10)'; ctx.lineWidth = 26; ctx.beginPath(); for (let x = gx0 - 100; x < gx1; x += 170) { ctx.moveTo(x, gy1); ctx.lineTo(x + 130, gy0); } ctx.stroke();
      // you, faintly; and at the second console one who is not you. It turns its key with yours, and looks at you
      const m = R.mant;
      if (m && m.pos.x > gx0 - 40 && m.pos.x < gx1 + 40 && m.pos.y > CEIL) drawFigure(ctx, { x: m.pos.x + 26, y: m.pos.y + 6, s: 0.8, f: m.facing, alpha: 0.2 }, R.z);
      const look = KEY.turned ? PI * smooth(KEY.t / 0.8) : 0.3 * sin(t * 0.7);
      drawFigure(ctx, { x: KEYB - 150, y: -62, s: 1.6, f: cos(look) < 0 ? min(-0.12, cos(look)) : max(0.12, cos(look)), dye: '#7dffc8', look: 0.5, rise: 0.3 + 0.1 * sin(t * 0.9), alpha: 0.75 + 0.08 * sin(t * 1.3), glow: 0.6 }, R.z);
      ctx.restore();
      const gf = new Path2D(); gf.rect(gx0, gy0, gx1 - gx0, gy1 - gy0); for (let x = gx0 + 170; x < gx1; x += 170) seg(gf, x, gy0, x, gy1);
      glow(ctx, gf, '#8fd8e8', '#ffffff', 1, 0.45);
      clockPanel(ctx, w, 5040, -322, 1.0, t);
      // the two consoles, a key in each
      for (const [cx, mine] of [[KEYX, true], [KEYB, false]]) {
        const cs = poly([[cx - 90, 0], [cx - 90, -86], [cx - 60, -118], [cx + 60, -118], [cx + 90, -86], [cx + 90, 0]]); ctx.fillStyle = '#0d141a'; ctx.fill(cs); glow(ctx, cs, CON, CONC, 1.1, 0.5);
        for (let k = 0; k < 10; k++) { const on = hash(k * 3 + cx + floor(t * (1 + k % 3))) > 0.45; ctx.fillStyle = on ? (k % 3 ? 'rgba(77,255,154,0.8)' : 'rgba(255,176,46,0.85)') : 'rgba(120,140,150,0.2)'; ctx.fillRect(cx - 70 + (k % 5) * 14, -80 + floor(k / 5) * 14, 8, 8); }
        const turned = KEY.turned, ka = turned ? PI / 2 * smooth(KEY.t / 0.5) : 0, kx = cx + 40, ky = -92;
        const kp = new Path2D(); kp.arc(kx, ky, 15, 0, PI * 2); seg(kp, kx - sin(ka) * 15, ky - cos(ka) * 15, kx + sin(ka) * 15, ky + cos(ka) * 15); seg(kp, kx, ky, kx + cos(ka) * 26, ky - sin(ka) * 26 * 0 - 0);
        glow(ctx, kp, turned ? RED : YEL, '#ffffff', 1.2, mine && !turned ? 0.7 + 0.3 * sin(t * 6) : 0.85);
        ctx.fillStyle = turned ? 'rgba(255,59,48,0.95)' : 'rgba(255,59,48,0.2)'; ctx.beginPath(); ctx.arc(kx, ky - 30, 5, 0, PI * 2); ctx.fill();
        // a chair, pushed back
        const ch = new Path2D(); seg(ch, cx - 150, 0, cx - 150, -70); seg(ch, cx - 150, -40, cx - 116, -40); seg(ch, cx - 116, -40, cx - 116, 0);
        ctx.strokeStyle = 'rgba(150,170,185,0.35)'; ctx.lineWidth = 3; ctx.stroke(ch);
      }
      if (KEY.turned) beacon(ctx, 5040, -366, t, 0, 1.2);
      // the red phone, in the gallery over the consoles: off the hook, its lamp blinking
      const [px, py] = PHONE, ph = new Path2D(); ph.rect(px - 22, py - 20, 44, 50);
      ctx.fillStyle = '#3a0a08'; ctx.fill(ph); glow(ctx, ph, RED, '#ffd0c8', 1, 0.85);
      const sw = 10 * sin(t * 1.7), hs = new Path2D(); hs.moveTo(px + 10, py + 30); hs.quadraticCurveTo(px + 30 + sw * 0.5, py + 60, px + 34 + sw, py + 96); hs.rect(px + 26 + sw, py + 96, 16, 34);
      glow(ctx, hs, RED, '#ffd0c8', 1, 0.8);
      if (sin(t * 5) > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,60,40,0.35)'; ctx.beginPath(); ctx.arc(px, py - 34, 16, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#ff6a58'; ctx.fillRect(px - 4, py - 38, 8, 8); }
    }
    // ---- the bunk room: two bunks, a lamp left on, and the drawing
    if (inX(v, 5760, 6130) && v.y0 < CEIL) {
      const bk = new Path2D();
      for (const [bx, by] of [[5905, -460], [5905, -548]]) { bk.rect(bx, by - 26, 170, 14); seg(bk, bx + 6, by - 26, bx + 6, by - 44); seg(bk, bx + 6, by - 44, bx + 40, by - 44); }
      seg(bk, 5905, -460, 5905, -610); seg(bk, 6075, -460, 6075, -610);
      ctx.fillStyle = '#12181e'; ctx.fill(bk); glow(ctx, bk, CON, CONC, 1, 0.5);
      lamp(ctx, 5870, -600, -660, t, '255,196,120');
      // the drawing, in crayon: a green mantis, a flower, a sun
      const [dx, dy] = PETAL; ctx.save(); ctx.translate(dx, dy - 62); ctx.rotate(-0.06);
      ctx.fillStyle = 'rgba(238,232,214,0.92)'; ctx.fillRect(-36, -30, 72, 58);
      ctx.strokeStyle = '#2f9a52'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-18, 22); ctx.lineTo(-12, 4); ctx.lineTo(-8, -12); ctx.moveTo(-12, 4); ctx.lineTo(-22, 20); ctx.moveTo(-10, 0); ctx.lineTo(-2, 22); ctx.moveTo(-8, -12); ctx.lineTo(2, -4); ctx.lineTo(-2, 4); ctx.moveTo(-13, -14); ctx.lineTo(-3, -14); ctx.lineTo(-8, -6); ctx.closePath(); ctx.stroke();
      ctx.strokeStyle = '#e0409a'; ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; ctx.moveTo(16, -2); ctx.lineTo(16 + cos(a) * 9, -2 + sin(a) * 9); } ctx.moveTo(16, 6); ctx.lineTo(16, 22); ctx.stroke();
      ctx.strokeStyle = '#e8a020'; ctx.beginPath(); ctx.arc(26, -20, 5, 0, PI * 2); ctx.stroke();
      ctx.fillStyle = '#c03030'; ctx.fillRect(-3, -33, 6, 6);
      ctx.restore();
      const s = w.secrets[1]; if (!s.found) flower(ctx, dx, dy + 6 + 4 * sin(t * 1.8), 12, 1, t, 1);
    }
  }

  // ---------------------------------------------------------- 4, 5: the silo, the mast, the missile
  if (inX(v, SILO0 - 200, SILO1 + 200) && v.y1 > S - 200 && v.y0 < 200) {
    const open = w.doorOpen();
    // the sky coming in as the doors part
    if (open > 0.02) { ctx.globalCompositeOperation = 'lighter'; const mid = (MOUTH0 + MOUTH1) / 2, hw = (MOUTH1 - MOUTH0) / 2 * open; ctx.fillStyle = `rgba(120,150,230,${0.07 * open})`; ctx.beginPath(); ctx.moveTo(mid - hw, S); ctx.lineTo(mid + hw, S); ctx.lineTo(mid + hw + 160, 0); ctx.lineTo(mid - hw - 160, 0); ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
    clockPanel(ctx, w, 6520, -250, 1.1, t); if (inBox(v, 6300, -1300, 6800, -900)) clockPanel(ctx, w, 6560, -1100, 1.4, t);
    for (const [bx, by, ph] of [[6300, -330, 0], [7690, -700, 2], [6300, -1250, 4], [7690, -1500, 1]]) if (inBox(v, bx - 340, by - 130, bx + 340, by + 130)) beacon(ctx, bx, by, t, ph, L.st === 'idle' ? 0.6 : 1.2);
    // the flame pit's grate
    const gr = new Path2D(); for (let x = 6900; x <= 7260; x += 30) seg(gr, x, 0, x, 26); glow(ctx, gr, CON, CONC, 0.8, 0.3);
    // the mast: two rails either side of the ladders, braced; it falls back when the missile goes
    const fall = L.st === 'fly' ? smooth(L.tau / 3) * 0.5 : L.st === 'idle' || L.st === 'armed' ? 0 : 0.5;
    ctx.save(); ctx.translate(MAST[6][0], 0); ctx.rotate(fall); ctx.translate(-MAST[6][0], 0);
    const ms = new Path2D(); ms.moveTo(MAST[0][0], MAST[0][1]); for (const [x, y] of MAST) ms.lineTo(x, y);
    const mb = new Path2D(); mb.moveTo(MAST[1][0] + 62, MAST[1][1]); mb.lineTo(MAST[6][0] + 62, 0);
    for (let k = 0; k <= 12; k++) { const u = k / 12, x = lerp(MAST[1][0], MAST[6][0], u), y = lerp(-960, 0, u); seg(mb, x + 6, y, x + 62, y); if (k < 12) seg(mb, x + 6, y, x + 62 + (MAST[6][0] - MAST[1][0]) / 12, y + 80); }
    ctx.strokeStyle = 'rgba(160,180,195,0.3)'; ctx.lineWidth = 2; ctx.stroke(mb);
    // rungs
    const rn = new Path2D(); for (let k = 0; k < 3; k++) { const [ax, ay] = MAST[1 + k * 2], [bx, by] = MAST[2 + k * 2]; for (let j = 1; j < 12; j++) { const u = j / 12, x = lerp(ax, bx, u), y = lerp(ay, by, u); seg(rn, x - 4, y - 2, x + 22, y + 4); } }
    ctx.strokeStyle = 'rgba(255,210,31,0.35)'; ctx.lineWidth = 1.6; ctx.stroke(rn);
    glow(ctx, ms, YEL, YELC, 1.5, 0.9);
    ctx.restore();
    // the mast lift's rail
    ctx.strokeStyle = 'rgba(255,210,31,0.2)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(LIFT0[0] + 46, LIFT0[1] + 30); ctx.lineTo(LIFT1[0] + 46, LIFT1[1] - 40); ctx.stroke();
    // the arms' trusses, the hoses' booms
    for (const A of w.ARMS) { const a = nodeXY(A.pl, 0), b = nodeXY(A.pl, -1), tr = new Path2D(); const n = max(2, round2(A.len / 50)); for (let k = 0; k < n; k++) { const u0 = k / n, u1 = (k + 1) / n, x0 = lerp(a.x, b.x, u0), y0 = lerp(a.y, b.y, u0), x1 = lerp(a.x, b.x, u1), y1 = lerp(a.y, b.y, u1); seg(tr, x0, y0, (x0 + x1) / 2 + (b.y - a.y) / A.len * 22, (y0 + y1) / 2 + 22 * (b.x - a.x) / A.len); seg(tr, (x0 + x1) / 2 + (b.y - a.y) / A.len * 22, (y0 + y1) / 2 + 22 * (b.x - a.x) / A.len, x1, y1); } ctx.strokeStyle = 'rgba(255,210,31,0.4)'; ctx.lineWidth = 1.6; ctx.stroke(tr); }
    for (const h of w.HOSES) {
      ctx.strokeStyle = 'rgba(160,180,195,0.4)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(h.x + 250 * (h.y > -700 ? 0.82 : 0.5), h.y - 30); ctx.stroke();
      if (h.gone > 0 && h.gone < 2.5) { const d = 900 * h.gone * h.gone, hp = new Path2D(); hp.moveTo(h.x, h.y + d * 0.3); hp.quadraticCurveTo(h.x + 60 * sin(h.gone * 5), h.y + h.len * 0.5 + d, h.x + 30, h.y + h.len + d); glow(ctx, hp, '#c9d2dc', '#ffffff', 1.4, 0.8); }
    }
  }
  drawMissile(R, w, v);

  // ---------------------------------------------------------- 6: the prairie: where it came down
  if (L.st === 'landed' && inX(v, LANDX - 500, LANDX + 500)) { ctx.fillStyle = 'rgba(30,22,8,0.5)'; ctx.beginPath(); ctx.ellipse(LANDX, S + 2, 190, 12, 0, 0, PI * 2); ctx.fill(); }
}
const round2 = x => Math.round(x);

// the first stage: its ring, its fins, its roll pattern
function drawStage1(R, w, v) {
  const { ctx } = R, { L } = w;
  const BODY = '#0d1318', EDGE = '#dfe8ee';
  const part = (dx, dy, rot, f) => { ctx.save(); ctx.translate(L.mx + dx, L.my + dy); if (rot) ctx.rotate(rot); f(); ctx.restore(); };
  const vis = (y0, y1) => inBox(v, L.mx - 700, L.my + y0, L.mx + 700, L.my + y1);
  if (L.d1 < 5000 && vis(-1000 + L.d1, 100 + L.d1)) part(L.d1 * 0.08, L.d1, min(0.7, L.d1 / 2600), () => {
    const b = poly([[-90, -60], [-90, -936], [90, -936], [90, -60]]); ctx.fillStyle = BODY; ctx.fill(b);
    ctx.fillStyle = 'rgba(223,232,238,0.10)'; ctx.fillRect(-90, -936, 60, 876);
    // the roll pattern, a number, the fins, the bells
    ctx.fillStyle = 'rgba(223,232,238,0.75)'; for (let k = 0; k < 4; k++) ctx.fillRect(-90 + k * 45, k % 2 ? -820 : -775, 45, 45);
    ctx.fillStyle = 'rgba(223,232,238,0.5)'; ctx.fillRect(-90, -300, 180, 10); ctx.fillRect(-90, -620, 180, 6);
    ctx.save(); ctx.translate(-36, -430); ctx.rotate(-PI / 2); ctx.font = '700 44px ui-monospace, Menlo, monospace'; ctx.fillStyle = 'rgba(223,232,238,0.55)'; ctx.textBaseline = 'middle'; ctx.fillText('SM-15', -70, 36); ctx.restore();
    glow(ctx, b, EDGE, '#ffffff', 1.3, 0.75);
    const fn = new Path2D(); for (const s of [-1, 1]) { fn.moveTo(s * 90, -260); fn.lineTo(s * 168, -70); fn.lineTo(s * 168, -40); fn.lineTo(s * 90, -80); fn.closePath(); fn.moveTo(s * 48, -60); fn.lineTo(s * 66, -8); fn.lineTo(s * 14, -8); fn.lineTo(s * 30, -60); fn.closePath(); }
    ctx.fillStyle = '#11181e'; ctx.fill(fn); glow(ctx, fn, EDGE, '#ffffff', 1, 0.6);
    const rg = new Path2D(); rg.rect(-150, -960, 300, 22); for (const s of [-1, 1]) { seg(rg, s * 150, -938, s * 90, -880); seg(rg, s * 120, -320, s * 90, -290); seg(rg, s * 120, -640, s * 90, -610); }
    ctx.fillStyle = '#191503'; ctx.fill(rg); ctx.strokeStyle = 'rgba(255,210,31,0.45)'; ctx.lineWidth = 1.6; ctx.stroke(rg);
    // the ring flashes before it goes
    if (L.st === 'fly' && !L.staged && L.tau > 2 && sin(L.tau * 14) > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,120,40,0.5)'; ctx.fillRect(-150, -960, 300, 22); ctx.globalCompositeOperation = 'source-over'; }
  });
}

// the missile: the first stage (its ring, its fins), the second, the nose; and the cone under its parachute
function drawMissile(R, w, v) {
  const { ctx } = R, t = R.t, { L, C } = w;
  const BODY = '#0d1318', EDGE = '#dfe8ee';
  const part = (dx, dy, rot, f) => { ctx.save(); ctx.translate(L.mx + dx, L.my + dy); if (rot) ctx.rotate(rot); f(); ctx.restore(); };
  const vis = (y0, y1) => inBox(v, L.mx - 700, L.my + y0, L.mx + 700, L.my + y1);
  // ---- the first stage (once it has gone, it is drawn over the second stage's fire: drawMid)
  if (!L.staged) drawStage1(R, w, v);
  // ---- the second stage
  if (L.d2 < 5000 && vis(-1420 + L.d2, -900 + L.d2)) part(-L.d2 * 0.06, L.d2, -min(0.6, L.d2 / 3000), () => {
    const b = poly([[-78, -940], [-78, -1392], [78, -1392], [78, -940]]); ctx.fillStyle = BODY; ctx.fill(b);
    ctx.fillStyle = 'rgba(223,232,238,0.10)'; ctx.fillRect(-78, -1392, 52, 452);
    ctx.fillStyle = 'rgba(223,232,238,0.7)'; ctx.fillRect(-78, -1010, 156, 12); ctx.fillStyle = 'rgba(255,59,48,0.7)'; ctx.fillRect(-78, -1330, 156, 8);
    // a star on it
    const st = new Path2D(); for (let k = 0; k < 5; k++) { const a = -PI / 2 + k * PI * 0.8; k ? st.lineTo(cos(a) * 30, -1170 + sin(a) * 30) : st.moveTo(cos(a) * 30, -1170 + sin(a) * 30); } st.closePath();
    ctx.fillStyle = 'rgba(223,232,238,0.5)'; ctx.fill(st);
    glow(ctx, b, EDGE, '#ffffff', 1.3, 0.75);
    const bl = poly([[-40, -940], [-58, -900], [58, -900], [40, -940]]); ctx.fillStyle = '#11181e'; ctx.fill(bl); glow(ctx, bl, EDGE, '#fff', 1, 0.5);
    const br = new Path2D(); seg(br, 78, -1100, 180, -1110); seg(br, 78, -1060, 150, -1104); seg(br, -78, -1250, -180, -1260); seg(br, -78, -1210, -150, -1254);
    ctx.strokeStyle = 'rgba(255,210,31,0.45)'; ctx.lineWidth = 1.6; ctx.stroke(br);
  });
  // ---- the nose: on the ring that is its floor (which the parachute brings down)
  const a = nodeXY(w.ring2, 0), b = nodeXY(w.ring2, -1), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
  if (!inBox(v, cx - 600, cy - 900, cx + 600, cy + 200)) return;
  const down = L.st === 'bloom' || L.st === 'landed';
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
  if (down) {
    // the parachute: orange and white, its lines to the ring
    const k = L.st === 'landed' ? max(0, 1 - (w.t - (L.landT || (L.landT = w.t))) / 1.6) : smooth(L.tb / 1.3);
    if (k > 0.02) {
      const pw = 250 * k, py = -400 * (0.4 + 0.6 * k), ln = new Path2D();
      for (let i = 0; i <= 6; i++) seg(ln, -110 + i * 36.6, 0, -pw + i * pw / 3, py);
      ctx.strokeStyle = 'rgba(230,236,240,0.4)'; ctx.lineWidth = 1.1; ctx.stroke(ln);
      for (let i = 0; i < 6; i++) { const x0 = -pw + i * pw / 3, x1 = x0 + pw / 3, g = new Path2D(); g.moveTo(x0, py); g.quadraticCurveTo((x0 + x1) / 2, py - 60, x1, py); g.lineTo(x1 * 0.5, py - 150 * k - 20); g.lineTo(x0 * 0.5, py - 150 * k - 20); g.closePath(); ctx.fillStyle = i % 2 ? 'rgba(240,244,248,0.85)' : 'rgba(255,120,40,0.85)'; ctx.fill(g); }
      const cp = new Path2D(); cp.moveTo(-pw, py); cp.bezierCurveTo(-pw * 0.9, py - 210 * k - 30, pw * 0.9, py - 210 * k - 30, pw, py); glow(ctx, cp, '#ffd0a0', '#ffffff', 1.4, 0.8);
    }
  }
  // the warhead, and in its tip the bud
  const wh = poly([[-58, 0], [-40, -118], [0, -150], [40, -118], [58, 0]]); ctx.fillStyle = '#10171c'; ctx.fill(wh); glow(ctx, wh, '#dfe8ee', '#ffffff', 1.2, 0.8);
  stripes(ctx, -52, -22, 52, -22, 12, 0.85);
  const kh = new Path2D(); kh.arc(0, -78, 9, 0, PI * 2); kh.moveTo(-4, -72); kh.lineTo(-7, -52); kh.lineTo(7, -52); kh.lineTo(4, -72);
  const beatLit = L.st === 'fly' && L.fair > 0.9 && mod(t, 1) < 0.45;
  if (beatLit) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,226,122,0.35)'; ctx.beginPath(); ctx.arc(0, -78, 34, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
  glow(ctx, kh, down ? '#ff9ae8' : beatLit ? '#fff6c0' : YEL, '#ffffff', beatLit ? 1.6 : 1, beatLit ? 1 : 0.75);
  const bl = down ? smooth(L.tb / 1.4) : L.st === 'fly' ? 0.12 * (L.turns || 0) : 0;
  flower(ctx, 0, -150, 22 + 34 * bl, bl, t, 1);
  // the fairing: two shells, hinged at the ring; they open, and at the bloom they are gone
  const fo = L.st === 'fly' ? L.fair : down ? 1 : 0, fa = down ? max(0, 1 - L.tb / 0.9) : 1;
  if (fa > 0.01) for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s * 80, 0); ctx.rotate(s * (fo * 1.25 + (down ? L.tb * 1.5 : 0))); if (down) ctx.translate(s * L.tb * 240, L.tb * L.tb * 300);
    const sh = poly([[0, 0], [s * -8, -150], [s * -80, -300], [s * -80, 0]]);
    ctx.globalAlpha = fa; ctx.fillStyle = '#0d1318'; ctx.fill(sh); ctx.fillStyle = 'rgba(223,232,238,0.12)'; ctx.fill(sh); ctx.globalAlpha = 1;
    glow(ctx, sh, '#dfe8ee', '#ffffff', 1.3, 0.8 * fa);
    ctx.restore();
  }
  const rg = new Path2D(); rg.rect(-140, 0, 280, 16); ctx.fillStyle = '#191503'; ctx.fill(rg);
  ctx.restore();
}

function drawMid(R, w, v, D) {
  const { ctx } = R, t = R.t, { L, C } = w, dawn = w.dawn || 0;
  // ---- cold steam off the missile while it stands; the hoses' frost
  if ((L.st === 'idle' || L.st === 'armed') && inBox(v, MX - 500, -1500, MX + 500, 100)) {
    ctx.fillStyle = 'rgba(200,235,255,0.05)';
    for (let k = 0; k < 16; k++) { const u = mod(t * 0.22 + k / 16, 1), y = -900 + (k % 4) * 180 + u * 260, x = MX + (k % 2 ? 96 : -96) + (k % 2 ? 1 : -1) * u * 90 + 14 * sin(t + k); ctx.beginPath(); ctx.arc(x, y, 18 + 46 * u, 0, PI * 2); ctx.fill(); }
  }
  // ---- the exhaust left in the air as it climbs: lit from below near the fire, grey above
  if (D.trail.length) {
    for (const [px, py, a, sd] of D.trail) {
      if (a > 3.6 || !inBox(v, px - 200, py - 200, px + 200, py + 200)) continue;
      const r = 26 + a * 70 + sd * 20, f = max(0, 1 - a / 0.6), k = 1 - a / 3.6;
      ctx.fillStyle = `rgba(${150 + 105 * f | 0},${130 + 40 * f | 0},${120 - 50 * f | 0},${0.2 * k * k})`;
      ctx.beginPath(); ctx.arc(px + (sd - 0.5) * a * 120, py + a * 40, r, 0, PI * 2); ctx.fill();
    }
  }
  // ---- the cloud deck, high over the prairie: the climb goes up through it, the cone comes down through it
  // (under the mantis: drawn over her, it hid her as she went through)
  for (const [cy0, n, a0] of [[-3350, 16, 0.22], [-4500, 10, 0.14]]) {
    if (!(v.y1 > cy0 - 260 && v.y0 < cy0 + 200)) continue;
    const rgb = dawn > 0.02 ? `${lerp(150, 255, dawn) | 0},${lerp(160, 190, dawn) | 0},${lerp(190, 170, dawn) | 0}` : '140,155,190';
    for (let i = 0; i < n; i++) {
      const x = 5600 + i * 330 + 90 * sin(i * 3.1) + mod(t * 14 + i * 37, 330) - 165, y = cy0 + 70 * sin(i * 1.7), rx = 260 + 120 * hash(i + 3), ry = 46 + 30 * hash(i + 8);
      if (x + rx < v.x0 || x - rx > v.x1) continue;
      ctx.fillStyle = `rgba(${rgb},${a0})`; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(${rgb},${a0 * 0.7})`; ctx.beginPath(); ctx.ellipse(x + rx * 0.3, y - ry * 0.6, rx * 0.55, ry * 0.8, 0, 0, PI * 2); ctx.fill();
    }
  }
  // ---- the frost shards: a crack and a glint where one is about to go, then the shard down the side
  if (L.st === 'fly') for (const c of w.ICE) {
    if (c.st !== 'warn' && c.st !== 'fall') continue;
    const cx = L.mx + c.side * w.ICEX;
    if (c.st === 'warn') {
      const u = smooth((L.tau - c.at) / 0.8), bx = L.mx + c.side * 62, by = L.my - 1352, cr = new Path2D();
      seg(cr, bx, by - 30, bx + c.side * 14, by - 8); seg(cr, bx + c.side * 14, by - 8, bx + c.side * 4, by + 14); seg(cr, bx + c.side * 14, by - 8, bx + c.side * 30, by + 4);
      glow(ctx, cr, '#bfeaff', '#ffffff', 1.3, 0.5 + 0.5 * u);
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(190,234,255,${(0.12 + 0.2 * u) * (0.6 + 0.4 * sin(R.t * 24))})`; ctx.beginPath(); ctx.arc(bx + c.side * 14, by - 4, 26 + 20 * u, 0, PI * 2); ctx.fill();
      // the way it will come: a faint column of frost down the side
      ctx.fillStyle = `rgba(190,234,255,${0.05 * u})`; ctx.fillRect(cx - 40, L.my - 1360, 80, 500); ctx.globalCompositeOperation = 'source-over';
    } else {
      const cy = L.my + c.y, sh = poly([[cx - 26, cy - 8], [cx - 6, cy - 40], [cx + 22, cy - 30], [cx + 30, cy + 6], [cx + 6, cy + 30], [cx - 22, cy + 18]]);
      ctx.fillStyle = 'rgba(30,48,64,0.95)'; ctx.fill(sh); ctx.fillStyle = 'rgba(190,232,255,0.35)'; ctx.fill(sh); glow(ctx, sh, '#bfeaff', '#ffffff', 1.5, 0.95);
      ctx.strokeStyle = 'rgba(220,244,255,0.25)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(cx, cy - 40); ctx.lineTo(cx, cy - 40 - min(160, c.vy * 0.12)); ctx.stroke();
    }
  }
  // ---- the fire
  const ign = L.st === 'armed' && C.T <= 3 ? 1 - C.T / 3 : 0;
  if (L.st === 'fly' || ign > 0) {
    const nx = L.mx, ny = L.my + (L.staged ? -900 : -8), big = L.st === 'fly' ? 1 : ign * 0.5, fl = 0.85 + 0.15 * sin(t * 47) * sin(t * 31);
    if (inBox(v, nx - 500, ny - 100, nx + 500, ny + 1400)) {
      ctx.globalCompositeOperation = 'lighter';
      for (const [wd, len, col] of [[150, 1150, 'rgba(255,90,30,0.16)'], [100, 800, 'rgba(255,150,50,0.3)'], [62, 520, 'rgba(255,220,120,0.5)'], [30, 300, 'rgba(255,255,240,0.8)']]) {
        const l = len * big * fl * (L.staged ? 0.6 : 1), wd2 = wd * (L.staged ? 0.7 : 1);
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(nx - wd2 * 0.5, ny); ctx.quadraticCurveTo(nx - wd2 * 1.1, ny + l * 0.4, nx + 16 * sin(t * 23 + len), ny + l); ctx.quadraticCurveTo(nx + wd2 * 1.1, ny + l * 0.4, nx + wd2 * 0.5, ny); ctx.fill();
      }
      // its light up the body over it: you can see it burning from the nose
      if (L.st === 'fly') { const g = ctx.createRadialGradient(nx, ny, 10, nx, ny, 340); g.addColorStop(0, `rgba(255,170,80,${0.34 * fl})`); g.addColorStop(1, 'rgba(255,120,40,0)'); ctx.fillStyle = g; ctx.fillRect(nx - 340, ny - 340, 680, 680); }
      ctx.globalCompositeOperation = 'source-over';
    }
    // the first stage, let go: it falls away under the fire, which splashes on its top
    if (L.staged && L.d1 < 5000) {
      drawStage1(R, w, v);
      const gap = L.d1 - 40;
      if (gap < 700) { ctx.globalCompositeOperation = 'lighter'; const sy = L.my - 960 + L.d1, sx = L.mx + L.d1 * 0.08, k = 1 - gap / 700; ctx.fillStyle = `rgba(255,170,80,${0.35 * k * fl})`; ctx.beginPath(); ctx.ellipse(sx, sy, 190 * (0.6 + k), 46, 0, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
    }
    // the silo full of it, and the smoke out over the prairie
    if (inBox(v, SILO0, S - 700, SILO1, 160) && L.rise < 2600) {
      const k = (L.st === 'fly' ? min(1, L.tau / 0.6) : ign * 0.6) * (1 - smooth((L.rise - 1400) / 1200));
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,120,40,${0.22 * k * fl})`; ctx.fillRect(SILO0, max(S, L.my - 60), SILO1 - SILO0, 160 - max(S, L.my - 60));
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 22; i++) { const u = mod(t * 0.5 + hash(i), 1), x = lerp(6500, 7500, hash(i + 5)) + (hash(i + 9) - 0.5) * 900 * u * (L.st === 'fly' ? 1 : 0.2), y = (L.st === 'fly' ? S : -40) - u * 420 * k; ctx.fillStyle = `rgba(${150 + 80 * (1 - u) | 0},${120 + 40 * (1 - u) | 0},110,${0.16 * k * (1 - u)})`; ctx.beginPath(); ctx.arc(x, y, 50 + 130 * u, 0, PI * 2); ctx.fill(); }
    }
  }
}

function drawFront(R, w, v, D) {
  const { ctx } = R, t = R.t, { L, C } = w, dawn = w.dawn || 0;
  // ---- the blast doors: slabs with their stripes, a lamp over each
  for (let k = 0; k < DOORS.length; k++) {
    const x = DOORS[k]; if (!inBox(v, x - 60, CEIL, x + 60, 10)) continue;
    const sh = w.DSH[k], yb = -228 + 228 * sh, sl = poly([[x - 26, -232], [x + 26, -232], [x + 26, yb], [x - 26, yb]]);
    ctx.fillStyle = '#0b1116'; ctx.fill(sl); glow(ctx, sl, CON, CONC, 1.2, 0.6);
    stripes(ctx, x - 26, yb - 9, x + 26, yb - 9, 14, 0.9);
    if (k === 2 && !w.KEY.turned) { ctx.font = '700 12px ui-monospace, Menlo, monospace'; ctx.fillStyle = RED; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('LOCKED', x, -120); ctx.textAlign = 'left'; }
    const warn = k !== 2 && sh === 0 && mod(t - x / 165, 8) > (w.C.lock ? 1.3 : 3.3);
    ctx.fillStyle = sh > 0.35 ? RED : warn ? (sin(t * 16) > 0 ? AMBER : '#3a2a08') : GRN; ctx.beginPath(); ctx.arc(x, -246, 7, 0, PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = sh > 0.35 ? 'rgba(255,59,48,0.12)' : 'rgba(77,255,154,0.10)'; ctx.beginPath(); ctx.arc(x, -246, 40, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
  }
  // ---- the silo's doors: two leaves in the prairie
  if (inBox(v, MOUTH0 - 300, S - 60, MOUTH1 + 300, S + 60)) {
    const open = w.doorOpen(), hw = (MOUTH1 - MOUTH0) / 2, mid = (MOUTH0 + MOUTH1) / 2;
    for (const s of [-1, 1]) { const x0 = mid + s * hw * open, x1 = x0 + s * hw, lf = poly([[x0, S], [x1, S], [x1, S + 22], [x0, S + 22]]); ctx.fillStyle = '#10161c'; ctx.fill(lf); glow(ctx, lf, CON, CONC, 1.2, 0.7); stripes(ctx, x0, S + 11, x0 + s * 60, S + 11, 14, 0.8); }
  }
  // ---- the decks. The prairie's line; the way down and along (ladders, treads, the floor); the trays
  const land = new Path2D(), deck = new Path2D(), lad = new Path2D(), thin = new Path2D();
  const W = D.WAY;
  if (v.y0 < S + 60) {
    // (the way's first points: the world's edge, the prairie, the ditch under the wire, on to the hatch)
    if (v.x0 < DITCH[3] + 20) { land.moveTo(W[0][0], W[0][1]); for (let i = 1; i < 7; i++) land.lineTo(W[i][0], W[i][1]); }
    seg(land, max(v.x0, DITCH[3]), S, min(v.x1, HATCH0), S);
    if (inX(v, HATCH1, MOUTH0)) seg(land, max(v.x0, HATCH1), S, min(v.x1, MOUTH0), S);
    if (inX(v, MOUTH1, 10360)) { seg(land, max(v.x0, MOUTH1), S, min(v.x1, 10300), S); if (v.x1 > 10250) { seg(land, 10300, S, 10360, S - 80); seg(land, 10360, S - 80, 10360, S - 700); } }
    glow(ctx, land, dawn > 0.5 ? '#ffe27a' : '#b8c8a0', '#ffffff', 1.4, 0.85);
  }
  for (let i = 7; i < W.length - 1; i++) {
    const [ax, ay] = W[i], [bx, by] = W[i + 1]; if (!inBox(v, ax - 20, min(ay, by) - 20, bx + 20, max(ay, by) + 20)) continue;
    if (ay === by) seg(deck, max(ax, v.x0), ay, min(bx, v.x1), by);
    else { seg(lad, ax, ay, bx, by); seg(lad, ax + 26, ay + 6, bx + 26, by + 6); for (let j = 1; j < 12; j++) { const u = j / 12; seg(thin, lerp(ax, bx, u), lerp(ay, by, u), lerp(ax, bx, u) + 26, lerp(ay, by, u) + 6); } }
  }
  for (const p of [...D.TRAYS, ...D.CRATES, D.GALLERY, D.BUNK, D.HUT]) {
    const x0 = p[0][0], x1 = p[p.length - 1][0]; if (!inBox(v, x0 - 10, -700 + (p.kind === 'hut' ? S : 0), x1 + 10, 20 + (p.kind === 'hut' ? S : 0))) continue;
    for (let i = 0; i < p.length - 1; i++) { if (p[i][1] === p[i + 1][1]) seg(deck, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]); else { seg(lad, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]); for (let j = 1; j < 8; j++) { const u = j / 8; seg(thin, lerp(p[i][0], p[i + 1][0], u), lerp(p[i][1], p[i + 1][1], u), lerp(p[i][0], p[i + 1][0], u) + 22, lerp(p[i][1], p[i + 1][1], u) + 5); } } }
    if (p.kind === 'crate') { const c = poly([[x0, 0], [x0, -125], [x1, -125], [x1, 0]]); ctx.fillStyle = '#14110a'; ctx.fill(c); const cx = new Path2D(); seg(cx, x0, 0, x1, -125); seg(cx, x0, -125, x1, 0); seg(cx, x0, 0, x0, -125); seg(cx, x1, 0, x1, -125); ctx.strokeStyle = 'rgba(232,190,110,0.4)'; ctx.lineWidth = 1.6; ctx.stroke(cx); }
    if (p.kind === 'tray' || p.kind === 'gallery' || p.kind === 'bunk') { const hg = new Path2D(); for (let x = x0 + 30; x < min(x1, p[1][0]); x += 90) seg(hg, x, p[0][1], x, CEIL); ctx.strokeStyle = 'rgba(160,180,195,0.28)'; ctx.lineWidth = 1.4; ctx.stroke(hg); }
  }
  ctx.strokeStyle = 'rgba(255,210,31,0.3)'; ctx.lineWidth = 1.5; ctx.stroke(thin);
  glow(ctx, lad, YEL, YELC, 1.1, 0.6);
  glow(ctx, deck, YEL, YELC, 1.7, 0.95);
  // the treads' lips, striped
  for (let i = 0; i <= 4; i++) { const x1 = HATCH0 + TW * (i + 1) - 10, y = terY(i); if (inBox(v, x1 - 130, y - 20, x1 + 10, y + 30)) stripes(ctx, x1 - 110, y + 9, x1, y + 9, 10, 0.7); }

  // ---- the wheat: night-grey, then gold
  if (v.y0 < S + 30 && v.y1 > S - 80) {
    const wp = new Path2D();
    for (let x = ceil(max(v.x0, XW + 40) / 13) * 13; x < min(v.x1, 10300); x += 13) {
      if ((x > DITCH[0] - 10 && x < DITCH[3] + 10) || (x > INTAKE - 90 && x < INTAKE + 90) || (x > HATCH0 - 30 && x < HEAD + 350) || (x > MOUTH0 - 60 && x < MOUTH1 + 60) || (x > 770 && x < 1020)) continue;
      const h = 20 + 26 * hash(x), sw = 6 * sin(t * 1.3 + x * 0.013) + 3 * sin(t * 2.9 + x * 0.05);
      wp.moveTo(x, S + 2); wp.quadraticCurveTo(x + sw * 0.4, S - h * 0.6, x + sw, S - h); wp.lineTo(x + sw + 2, S - h - 7);
    }
    ctx.strokeStyle = dawn > 0.02 ? `rgba(${lerp(150, 255, dawn) | 0},${lerp(165, 205, dawn) | 0},${lerp(150, 90, dawn) | 0},${0.5 + 0.3 * dawn})` : 'rgba(150,165,150,0.5)';
    ctx.lineWidth = 1.5; ctx.stroke(wp);
  }
  // ---- going up: the air going by
  if (L.st === 'fly' && L.v > 60) {
    ctx.strokeStyle = `rgba(255,236,200,${0.25 * min(1, L.v / 300)})`; ctx.lineWidth = 2; ctx.beginPath();
    const Hv = v.y1 - v.y0, Wv = v.x1 - v.x0;
    for (let i = 0; i < 34; i++) { const x = v.x0 + hash(i) * Wv, y = v.y0 + mod(hash(i + 40) * Hv + t * (900 + 700 * hash(i + 7)), Hv); if (abs(x - L.mx) < 170) continue; ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 70 + 90 * hash(i + 3)); }
    ctx.stroke();
  }
  // ---- after the bloom: petals, falling with you
  if (L.st === 'bloom') {
    ctx.fillStyle = 'rgba(255,170,235,0.8)';
    const Hv = v.y1 - v.y0, Wv = v.x1 - v.x0;
    for (let i = 0; i < 40; i++) { const x = v.x0 + mod(hash(i) * Wv + 30 * sin(t * 0.8 + i), Wv), y = v.y0 + mod(hash(i + 60) * Hv - t * (40 + 60 * hash(i + 2)), Hv), a = t * 2 + i; ctx.beginPath(); ctx.ellipse(x, y, 5, 2.4, a, 0, PI * 2); ctx.fill(); }
  }
  // ---- the calls in the climb, held to the missile (and to the cone): rising a little, fading, over everything
  if (w.says.length) {
    const d = R.dpr || 1, zc = R.z / d;
    ctx.globalCompositeOperation = 'lighter'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    for (const q of w.says) {
      const ax = q.cone ? L.bx : L.mx, ay = q.cone ? L.by : L.my, k = 1 - q.t / 1.1;
      const px = Math.max(min(q.size, 13), Math.min(q.size * 1.5, q.size * zc));
      ctx.font = `700 ${(px / zc).toFixed(1)}px ui-monospace, Menlo, Consolas, monospace`;
      ctx.globalAlpha = Math.min(1, k * 2); ctx.fillStyle = q.col; ctx.fillText(q.str, ax + q.dx, ay + q.dy - 40 * q.t);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.textAlign = 'left';
  }
}

/* ================================================================ the world */
export default {
  id: 'silo', name: 'THE SILO',
  par: 80,                       // (the road, about 28; then silorun, from the wire, as a race: 51 to 54 s: the doors' and the steam's beats decide the spread)
  calm: 'silo',
  ambience: 'spore',            // (a low wind: the prairie over it, and the vents)
  theme: THEME,
  air: { mist: '170,200,220', mistA: 0.04, lantern: '255,236,180' },
  bloom: ['#ffe27a', '#ff9ae8', '#fff6d8'],
  // the prairie at night: far off, swells of land, a grain elevator, a radio mast with its red lamp;
  // nearer, a windpump, a farm with one window lit, telegraph poles; nearest, fence posts
  layerItem(L, rnd, x) {
    const r = rnd();
    if (L === 0) return r < 0.14 ? { kind: 'elev', x, h: 150 + rnd() * 110, w: 60 + rnd() * 40, ph: rnd() * 6 } : r < 0.24 ? { kind: 'rmast', x, h: 320 + rnd() * 200, ph: rnd() * 6 } : { kind: 'swell', x, w: 700 + rnd() * 800, h: 26 + rnd() * 40, ph: rnd() * 6 };
    if (L === 1) return r < 0.12 ? { kind: 'pump', x, h: 130 + rnd() * 60, ph: rnd() * 6 } : r < 0.22 ? { kind: 'farm', x, w: 70 + rnd() * 40, ph: rnd() * 6 } : r < 0.6 ? { kind: 'poles', x, n: 3, h: 86 + rnd() * 20, ph: rnd() * 6 } : { kind: 'swell', x, w: 400 + rnd() * 500, h: 18 + rnd() * 26, ph: rnd() * 6 };
    return r < 0.5 ? { kind: 'posts', x, n: 4 + floor(rnd() * 4), ph: rnd() * 6 } : { kind: 'swell', x, w: 300 + rnd() * 400, h: 12 + rnd() * 20, ph: rnd() * 6 };
  },
  layerPath(fill, edge, glowP, it, x, t, xp) {
    switch (it.kind) {
      case 'swell':
        fill.moveTo(x - it.w / 2, 0); fill.quadraticCurveTo(x - it.w * 0.1, -it.h * 2, x + it.w / 2, 0); fill.closePath();
        edge.moveTo(x - it.w / 2, 0); edge.quadraticCurveTo(x - it.w * 0.1, -it.h * 2, x + it.w / 2, 0);
        return true;
      case 'elev': {
        const w = it.w, h = it.h;
        fill.rect(x - w / 2, -h, w, h); fill.rect(x - w * 0.2, -h - 40, w * 0.4, 40); fill.rect(x + w / 2, -h * 0.62, w * 0.9, h * 0.62);
        edge.moveTo(x - w / 2, 0); edge.lineTo(x - w / 2, -h); edge.lineTo(x - w * 0.2, -h); edge.lineTo(x - w * 0.2, -h - 40); edge.lineTo(x + w * 0.2, -h - 40); edge.lineTo(x + w * 0.2, -h); edge.lineTo(x + w / 2, -h); edge.lineTo(x + w / 2, -h * 0.62); edge.lineTo(x + w * 1.4, -h * 0.62); edge.lineTo(x + w * 1.4, 0);
        return true;
      }
      case 'rmast': {
        const h = it.h;
        fill.moveTo(x - 5, 0); fill.lineTo(x - 1.5, -h); fill.lineTo(x + 1.5, -h); fill.lineTo(x + 5, 0); fill.closePath();
        edge.moveTo(x, -h); edge.lineTo(x - h * 0.3, 0); edge.moveTo(x, -h); edge.lineTo(x + h * 0.3, 0); edge.moveTo(x, -h * 0.55); edge.lineTo(x - h * 0.17, 0); edge.moveTo(x, -h * 0.55); edge.lineTo(x + h * 0.17, 0);
        if (sin(t * 2.2 + it.ph) > 0) { glowP.moveTo(x + 5, -h); glowP.arc(x, -h, 5, 0, PI * 2); }
        glowP.moveTo(x + 3, -h * 0.55); glowP.arc(x, -h * 0.55, 3, 0, PI * 2);
        return true;
      }
      case 'pump': {
        const h = it.h;
        fill.moveTo(x - 16, 0); fill.lineTo(x - 3, -h); fill.lineTo(x + 3, -h); fill.lineTo(x + 16, 0); fill.closePath();
        edge.moveTo(x - 16, 0); edge.lineTo(x - 3, -h); edge.moveTo(x + 16, 0); edge.lineTo(x + 3, -h); edge.moveTo(x - 10, -h * 0.4); edge.lineTo(x + 6, -h * 0.7); edge.moveTo(x + 10, -h * 0.4); edge.lineTo(x - 6, -h * 0.7);
        for (let k = 0; k < 8; k++) { const a = t * 0.9 + it.ph + k * PI / 4; edge.moveTo(x, -h); edge.lineTo(x + cos(a) * 26, -h + sin(a) * 26); }
        edge.moveTo(x, -h); edge.lineTo(x - 40, -h - 6);
        return true;
      }
      case 'farm': {
        const w = it.w;
        fill.moveTo(x, 0); fill.lineTo(x, -40); fill.lineTo(x + w / 2, -68); fill.lineTo(x + w, -40); fill.lineTo(x + w, 0); fill.closePath();
        fill.rect(x + w + 14, -96, 26, 96); fill.moveTo(x + w + 10, -96); fill.lineTo(x + w + 27, -112); fill.lineTo(x + w + 44, -96); fill.closePath();
        edge.moveTo(x, -40); edge.lineTo(x + w / 2, -68); edge.lineTo(x + w, -40); edge.moveTo(x + w + 10, -96); edge.lineTo(x + w + 27, -112); edge.lineTo(x + w + 44, -96);
        xp.roof.rect(x + w * 0.25, -30, 9, 11);
        return true;
      }
      case 'poles': {
        for (let k = 0; k < it.n; k++) { const px = x + k * 150; fill.rect(px - 2, -it.h, 4, it.h); edge.moveTo(px - 14, -it.h + 8); edge.lineTo(px + 14, -it.h + 8); if (k < it.n - 1) { edge.moveTo(px + 14, -it.h + 8); edge.quadraticCurveTo(px + 75, -it.h + 34, px + 136, -it.h + 8); } }
        return true;
      }
      case 'posts': {
        for (let k = 0; k < it.n; k++) { const px = x + k * 46; fill.rect(px - 2, -34, 4, 34); if (k < it.n - 1) { edge.moveTo(px, -26); edge.lineTo(px + 46, -26); edge.moveTo(px, -12); edge.lineTo(px + 46, -12); } }
        return true;
      }
    }
    return false;
  },
  /* B minor, all four, so a change is a change of light and not of piece.
       silo     the calm: a tick on every beat, a low pulse, one note a bar
       count    the key is turned: the tick doubled, the bass walking up
       launch   ignition: full, brass and kettledrums, in on a crash
       bloom    B major: a choir, a bell, slow */
  moods: {
    // the road: what is on every car's radio, in B major, twelve to the bar
    diner: { bpm: 76, steps: 12, root: 59, mode: 'major', prog: [0, 5, 3, 4, 0, 5, 1, 4],
      lead: { inst: 'tri', oct: 1, rhythm: 'x..x.xx.....', vol: 0.34 },
      bass: { inst: 'bass', pat: 'R.....5..3..', vol: 0.5 },
      comp: { inst: 'pluck', kind: 'chord', pat: 'x.xx.xx.xx.x', vol: 0.14 },
      pad: { inst: 'padDark', vol: 0.12 },
      drums: { hat: 'x.x...x.x...', snare: '...x.....x..' }, echo: 0.4 },
    silo: { bpm: 60, steps: 16, root: 59, mode: 'minor', prog: [0, 0, 5, 0, 0, 3, 4, 0],
      lead: { inst: 'bell', oct: 1, rhythm: 'x...............', vol: 0.26 },
      bass: { inst: 'bass', pat: 'R.......R.......', vol: 0.5 },
      comp: { inst: 'pulse', kind: 'arp', pat: '....x.......x...', vol: 0.08 },
      pad: { inst: 'padDark', vol: 0.16 },
      drums: { hat: 'x...x...x...x...', kick: 'x...............' }, echo: 0.5 },
    count: { bpm: 120, steps: 16, root: 59, mode: 'minor', prog: [0, 1, 2, 3, 4, 5, 6, 4],
      lead: { inst: 'pulse', oct: 1, rhythm: 'x.....x...x.....', vol: 0.26 },
      bass: { inst: 'bass', pat: 'R.R.R.R.R.R.5.O.', vol: 0.55 },
      comp: { inst: 'pluck', kind: 'arp', pat: '..x...x...x...x.', vol: 0.14 },
      pad: { inst: 'padDark', vol: 0.16 },
      drums: { hat: 'x.x.x.x.x.x.x.x.', kick: 'x.......x.......', tom: '..............x.' }, echo: 0.3 },
    launch: { bpm: 150, steps: 16, root: 59, mode: 'harmonic', prog: [0, 5, 3, 4, 0, 5, 6, 4], enter: 'crash',
      lead: { inst: 'brass', oct: 1, rhythm: 'x...x.x.x...x.xx', vol: 0.34 },
      bass: { inst: 'bass', pat: 'RORORORORORORORO', vol: 0.55 },
      comp: { inst: 'pulse', kind: 'arp', pat: 'x.x.x.x.x.x.x.x.', vol: 0.13 },
      pad: { inst: 'choir', vol: 0.16 },
      drums: { kick: 'x.x.x.x.x.x.x.x.', snare: '....X.......X...', hat: 'xxxxxxxxxxxxxxxx', timp: 'x.......x.....x.' }, echo: 0.16 },
    bloom: { bpm: 56, steps: 16, root: 59, mode: 'major', prog: [0, 3, 4, 0, 5, 3, 4, 0],
      lead: { inst: 'bell', oct: 1, rhythm: 'x.......x...x...', vol: 0.3 },
      bass: { inst: 'tri', pat: 'R...............', vol: 0.45 },
      comp: { inst: 'pluck', kind: 'arp', pat: '....x...x...x...', vol: 0.12 },
      pad: { inst: 'choir', vol: 0.28 },
      drums: {}, echo: 0.62 },
  },
  // for `beatable` (the generic player). The key, the mast and the launch are played by this
  // world's own scenarios (tools/worlds/silo.mjs): silokey, silomast, silolaunch, silorun
  sections: [
    ['the drive-in', -9360, -7850, [-9350, S - 170]],
    ['main street', -7850, -5830, [-7840, S - 60]],
    ['the lift bridge', -5830, -4840, [-5820, S - 40]],
    ['the pump jacks', -4840, -3420, [-4830, S - 50]],
    ['the radar', -3420, XW + 140, [-3410, S - 380]],
    ['the surface', XW + 140, 1300, [XW + 150, S - 40]],
    ['the shaft', 1300, 3700, [1310, S - 40]],
    ['the blast doors', 3700, 4680, [3710, -40]],
    ['the prairie', 9000, 9700, [9010, S - 40]],
  ],
  build,
};
