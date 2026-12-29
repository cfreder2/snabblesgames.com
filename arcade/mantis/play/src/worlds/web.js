/*
 * THE WEB. World 9: a forest at dawn, any age, and everything in it is huge. Grey-blue
 * mist, dew as lights, silk in silver. Built on the map by height: 1,600 up to the great
 * bough, 500 down across the ravine, 300 up again to the flower.
 *
 *   0  the forest floor   x -8,000 to 0, before dawn: toadstools, a hollow log, lids, gossamer (web-floor.js)
 *   1  the log            a fallen log, and at its end the first two threads over safe
 *                         ground: a bright dry one above, a beaded sticky one sagging under it
 *   2  the first web      strung over a hillside of leaf litter between two saplings. LOW
 *                         the litter (stag beetles); MIDDLE its dry threads, through the
 *                         hub; HIGH the sheet web that throws you up a line of gnats
 *   3  the great web      a wheel 2,000 across between two trunks, and she lives at its
 *                         hub. LOW the dell under it and a leaning dead branch; MIDDLE the
 *                         rim's dry frame, long; HIGH straight through, hub and all, while
 *                         she is away answering a dewdrop you knocked loose
 *   4  cut it loose       the ravine is too wide. A sail of web hangs from a bough far out
 *                         over it, drawn back and tied by one marked knot. Walk out on it
 *                         (she comes), strike the knot, and it swings out over the ravine
 *                         with you on it and her coming down it. At the top of the swing, jump
 *   5  first sun          a mossy bank, the flower in a shaft of light. Stand on the stone
 *                         and look back: the dew on the great web is a map of stars
 *
 * THE RULE: SILK. Dry threads (bright, taut) are walked like branches. Sticky ones (dim,
 * beaded) are walked at a third of your pace. Sheet web throws you. And whatever built it
 * feels you move: each web keeps a tremor, raised by hard landings, sticky steps and
 * strikes, falling when you are still. Past the mark she comes to where the tremor was
 * (not to you) and searches. Stand still on a dry thread and she passes over you.
 *
 * Silk is static ground the engine does not draw (`cloud`): this file draws it. A thread
 * is one line of ground, and ground does not hand you on to other ground, so this world
 * does it (link, below): where a thread is tied to the earth you walk onto it, at a
 * thread's end you walk off it, and where two threads cross the stick chooses.
 */
import { makeStem, makeBroadleaf, makeBlade, makeGround, frame, distToEnd, closest, advance } from '../plants.js';
import { makeBug } from '../bugs.js';
import { makeMover } from '../traps.js';
import { glow, poly, ell } from '../draw.js';   // used only inside functions (a cycle: never at load)
import { drawOther as leaver } from '../figure.js';
import { buildFloor, drawFloorBack, drawFloorMid, drawFloorFront, FLOORA, FLOORB, FLOOR0, POOL } from './web-floor.js';

const { sin, cos, hypot, atan2, max, min, abs, PI, floor, exp, sign } = Math;
const clamp = (v, a, b) => max(a, min(b, v));
const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const hash = n => { const s = sin(n * 127.1 + 3.7) * 43758.5453; return s - floor(s); };

// the great web: its hub, and the ellipse its wheel fills (seen a little from the side)
const HUB = { x: 5450, y: -1300 }, RX = 1000, RY = 560, SPOKES = 28;
const HUB1 = { x: 2800, y: -900 };
const KNOLL = 4420, LEDGE0 = 6540, LEDGE1 = 6964, LEDGEY = -1600;
const BHIGH = { x: 6400, y: -1790 };
// the sail: its pivot far out on the bough, the length of its swing, where it is tied back
const PIV = { x: 7760, y: -2620 }, SL = 1290, TH0 = -0.527, DECK = 170, OMEGA = PI / 3.3, DAMP = 0.045, TILT = 0.75;
const RAV0 = 6800, RAV1 = 9200, RAVY = -186;
const STREAMS = [[7880, 7990], [8380, 8490]];      // the runnels in the ravine's floor
const TREMOR = { dry: 0.045, sticky: 0.42, fall: 0.25, grace: 0.35, loud: 0.002 };
const SAG0 = 5330, SAG1 = 5570;                    // the rim's beaded sag, under the hub
// what the wind has put in the great web (x, y, kind, angle)
const DEBRIS = [[4620, -1260, 'gold', 0.4], [4990, -1420, 'leaf', -0.6], [5230, -1580, 'petal', 0.2], [5380, -1040, 'fluff', 0], [5760, -1460, 'gold', 1.1], [5990, -980, 'petal', -0.4], [6120, -1420, 'leaf', 0.9], [4870, -860, 'petal', 0.7], [5560, -830, 'leaf', -0.3], [6330, -1260, 'fluff', 0]];

function build() {
  const plants = [], bugs = [];
  const add = p => (plants.push(p), p);
  const polys = [];
  const earth = (pts, flags) => { polys.push(Object.assign(pts, flags || {})); return pts; };
  // a thread: ground the engine neither draws nor plants flowers on (`inside`: the map tool draws it as a line)
  const silk = (pts, o = {}) => { polys.push(Object.assign(pts, { cloud: true, paved: true, under: 3, low: true, inside: true, silk: { sticky: !!o.sticky, web: o.web || null, a0: o.a0 || null, a1: o.a1 || null, wood: !!o.wood, sheet: !!o.sheet } }, o.sticky ? { sticky: 0.35 } : o.moss ? { sticky: 0.5 } : {}, o.bounce ? { bounce: o.bounce } : {})); return pts; };
  const WEB1 = { id: 1, tremor: 0, quiet: 9, at: { x: HUB1.x, y: HUB1.y }, hub: HUB1, box: [1760, -1420, 4010, -380], dew: false };
  const WEB2 = { id: 2, tremor: 0, quiet: 9, at: { x: HUB.x, y: HUB.y }, hub: HUB, box: [4400, -1900, 6560, -730], dew: false };

  // ------------------------------------------------------------- the earth
  // (the forest floor, the way in: web-floor.js. It runs on to the first log, one line of ground)
  earth(FLOORA.map(q => q.slice()));
  earth([...FLOORB.map(q => q.slice()), [440, 0], [985, -172]], { log: { from: FLOORB.length, bank: [[700, 0], [704, 30]] } });
  const wood = buildFloor(earth);
  const E2 = earth([[690, 30], [704, 0], [1000, -16], [1230, -50], [1330, -296], [1400, -300], [1720, -300], [2000, -345], [2600, -520], [3200, -705], [3700, -845], [3900, -900], [4380, -900], [KNOLL, -900],
    [4470, -730], [4750, -700], [5700, -700], [6100, -735], [6440, -812]]);
  // the dell ends at the second trunk's foot: the way up out of it is its moss, slow, to the great bough
  earth([[6440, -812], [6496, -880], [6528, -1100], [6544, -1380], [6553, -1599]], { roots: true });
  earth([[RAV0, -814], [RAV0, -200]], { slick: true });
  // the ravine's floor: the low way across, for whoever falls (or drops) into it. A gravel bed,
  // two runnels to jump, and the far side a long slope of roots up to the bank: slow and plain
  earth([[RAV0, -200], [7600, -206], [STREAMS[0][0] - 8, -204], [STREAMS[0][0], -186]]);
  earth([[STREAMS[0][1], -186], [STREAMS[0][1] + 8, -204], [STREAMS[1][0] - 8, -208], [STREAMS[1][0], -186]]);
  // the far bank: up the roots from the ravine's floor, a mossy shoulder, the stone you look back
  // from, and the rise to the flower's ledge
  earth([[STREAMS[1][1], -186], [STREAMS[1][1] + 8, -208], [8760, -214], [8900, -420], [9010, -640], [9120, -880], [RAV1 + 4, -1096]], { sticky: 0.45 });   // (wet moss on the roots: slow)
  earth([[RAV1, -1100], [9250, -1112], [9330, -1146], [9400, -1204], [9440, -1238], [9462, -1248], [9612, -1248], [9650, -1268], [9720, -1330], [9790, -1380], [9846, -1400], [10050, -1400], [10090, -1450], [10090, -2300], [10360, -2300]]);
  // (the bank ends at the second trunk's foot, just past the flower: whoever walks on past it is stopped under
  // it. It went on 340 past the flower to a far wall, and a player who only held right was held there for good)
  // the great bough of the second trunk, out over the ravine
  earth([[LEDGE0, LEDGEY + 6], [LEDGE0 + 16, LEDGEY], [LEDGE1 - 14, LEDGEY], [LEDGE1, LEDGEY + 8]], { cloud: true, paved: true, under: 44, bough: true });
  const gy = x => { for (let i = 0; i < E2.length - 1; i++) { const [ax, ay] = E2[i], [bx, by] = E2[i + 1]; if (x >= ax && x <= bx) return ay + (by - ay) * (x - ax) / ((bx - ax) || 1); } return 0; };

  // ------------------------------------------------------------- 1: the first threads
  silk([[982, -176], [1190, -252], [1392, -306]]);
  silk([[984, -168], [1080, -120], [1180, -120], [1260, -200], [1326, -302]], { sticky: true });

  // ------------------------------------------------------------- 2: the first web
  silk([[1780, -400], [1840, -386], [2000, -386], [2060, -400]], { web: WEB1, sheet: true, bounce: 1250 });
  // (tied to the earth: taken by aiming up it, so a walker who only holds right keeps to the litter)
  silk([[2140, -392], [2440, -640], [HUB1.x, HUB1.y], [3250, -950], [3700, -1015], [3992, -906]], { web: WEB1, a0: 'aim' });
  silk([[2680, -760], [2860, -830], [3050, -860]], { web: WEB1, sticky: true });   // (high enough over the litter that a plain jump from it does not catch)
  silk([[HUB1.x + 6, HUB1.y - 6], [3200, -1120], [3600, -1320]], { web: WEB1 });
  silk([[2360, -1100], [2700, -1120], [3120, -1075]], { web: WEB1, sticky: true });   // (the little one keeps to its left end)

  // ------------------------------------------------------------- 3: the great web
  const ring = (f, a) => [HUB.x + f * RX * cos(a), HUB.y + f * RY * sin(a)];
  // the rim: dry, but where it sags lowest, under the hub, the dew has run down it and it is
  // beaded: a walker who crosses that shakes her web, and she comes. Stop on the dry beyond it
  // and she passes; walk on and she knocks you down into the dell
  silk([[4410, -904], [4700, -826], [5050, -768], [SAG0, -754]], { web: WEB2, a0: 'auto' });
  silk([[SAG0, -754], [5450, -750], [SAG1, -756]], { web: WEB2, sticky: true });
  silk([[SAG1, -756], [5850, -775], [6200, -850], [6390, -1010], [6440, -1080], [6440, -1632], [6452, -1646], [6546, -1604]], { web: WEB2 });
  silk([[4372, -906], [4930, -1100], [HUB.x, HUB.y], [5980, -1475], [6480, -1640], [6548, -1607]], { web: WEB2, a0: 'aim' });
  silk([[4500, -1680], [4600, -1690], [5020, -1500], [HUB.x - 6, HUB.y - 6]], { web: WEB2 });           // to her larder
  silk([[4704, -830], [5080, -1066], [HUB.x - 6, HUB.y + 6]], { web: WEB2 });
  silk([[HUB.x + 6, HUB.y + 4], [5830, -1070], [6196, -856]], { web: WEB2 });
  silk([[HUB.x + 6, HUB.y - 6], [5900, -1560], [BHIGH.x, BHIGH.y]], { web: WEB2 });
  // the sticky spiral: two turns of it you can stand on, below the hub and above
  for (const f of [0.34, 0.64]) {
    const lo = [], hi = [];
    for (let k = 13; k >= 1; k--) lo.push(ring(f, k * 2 * PI / SPOKES));
    for (let k = 15; k <= 27; k++) hi.push(ring(f, k * 2 * PI / SPOKES));
    silk(lo, { web: WEB2, sticky: true }); silk(hi, { web: WEB2, sticky: true });
  }
  // the low way up: a dead branch leaning from the dell to the great bough
  // (dead and wet, moss all along it: slow underfoot, and a jump from it is a short one)
  silk([[5700, -702], [6545, -1596]], { wood: true, a0: 'auto', moss: true });

  const ground = add(makeGround(polys));
  const silks = [], anchors = [];
  for (const ch of ground.chains) {
    const p = ch.poly;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y] of p) { x0 = min(x0, x); y0 = min(y0, y); x1 = max(x1, x); y1 = max(y1, y); }
    ch.bb = [x0, y0, x1, y1];
    if (p.bounce) ch.bounce = p.bounce;
    if (!p.silk) continue;
    ch.silk = p.silk; silks.push(ch);
    const n = p.length;
    for (const [end, mode] of [[0, p.silk.a0], [1, p.silk.a1]]) {
      if (!mode) continue;
      const a = end ? p[n - 1] : p[0], b = end ? p[n - 2] : p[1], l = hypot(b[0] - a[0], b[1] - a[1]) || 1;
      anchors.push({ ch, end, mode, x: a[0], y: a[1], vx: (b[0] - a[0]) / l, vy: (b[1] - a[1]) / l });
    }
  }
  const water = [...STREAMS.map(([x0, x1]) => ({ x0, x1, y: RAVY })), { x0: POOL[0], x1: POOL[1], y: POOL[2] }];

  // ------------------------------------------------------------- the sail
  const sail = {
    state: 'tied', cutT: 0, th: TH0, fromTh: TH0, t: 0, called: false, now: false, strain: 0, om: 0, held: 0,
    reset() { this.state = 'tied'; this.th = TH0; this.t = 0; this.called = false; this.now = false; this.strain = 0; knot.alive = true; knot.flash = 0.4; },
  };
  const sailAt = th => ({ x: PIV.x + SL * sin(th), y: PIV.y + SL * cos(th), a: -th * TILT });
  const deck = add(makeMover(DECK, () => sailAt(sail.th), { kind: 'bough', r: 3, n: 7 }));
  const deckCh = deck.chains[0];
  deck.pinned = true;
  const deckEnd = (th, u, up = 0) => { const p = sailAt(th); return { x: p.x + cos(p.a) * u + sin(p.a) * up, y: p.y + sin(p.a) * u - cos(p.a) * up }; };

  // things you strike that are not prey: a dewdrop, the knot. Each shows as a target only
  // from where a strike reaches it without a lunge (a lunge would throw you off the thread)
  const special = (type, x, y, r) => { const b = makeBug('gnat', x, y, { calm: true }); Object.assign(b, { type, r, respawn: 1e9, noTarget: true, vx: 0, vy: 0 }); bugs.push(b); return b; };
  const k0 = deckEnd(TH0, DECK - 6, 46);
  const knot = special('knot', k0.x, k0.y, 12);
  // her, coming down the sail: struck, she is knocked back up it (a thing to strike, not prey)
  const fang = special('fang', PIV.x, PIV.y, 26);
  const dews = [
    { web: WEB1, path: [[2318, -596], [2318, -549], [2140, -392]], hunt: 5 },
    { web: WEB2, path: [[4440, -952], [4440, -896], [4700, -826], [5050, -768], [5450, -750]], hunt: 8 },
    { web: WEB2, path: [[6540, -1668], [6500, -1626], [6440, -1632], [6440, -1080], [6390, -1010], [6200, -850], [5850, -775], [5450, -750]], hunt: 8 },
  ].map(d => {
    d.b = special('dew', d.path[0][0], d.path[0][1], 11); d.state = 'hang'; d.s = 0; d.t = 0; d.x = d.b.x; d.y = d.b.y;
    d.len = 0; for (let i = 1; i < d.path.length; i++) d.len += hypot(d.path[i][0] - d.path[i - 1][0], d.path[i][1] - d.path[i - 1][1]);
    return d;
  });

  // ------------------------------------------------------------- who built them
  const spider = (web, home, size, speed) => ({ web, home, x: home.x, y: home.y, size, r: size * 1.45, speed, state: 'home', t: 0, target: { x: home.x, y: home.y }, searchT: 3.2, heading: PI / 2, walk: 0, mode: 'web', s: 0, way: 0, warn: 0, away: 0 });
  // (speed: how fast each runs to a tremor. She is quicker than you on her own silk)
  const little = spider(WEB1, { x: HUB1.x, y: HUB1.y }, 17, 460);
  const she = spider(WEB2, HUB, 44, 540);
  const spiders = [little, she];
  const beetles = [[2500, 2800], [3150, 3450], [7100, 7700, -204], [8100, 8330, -206]].map(([x0, x1, fy], i) => ({ x0, x1, x: x0 + 60 + i * 40, dir: 1, v: 52, y: 0, fy }));

  // ------------------------------------------------------------- what grows here
  const calm = (type, x, y) => bugs.push(makeBug(type, x, y, { calm: true }));
  const scenery = p => { p.decor = true; p.static = true; return add(p); };
  wood.hang({ add, scenery, calm });
  add(makeBlade(250, 0, { height: 340, seed: 2, lean: 0.12 }));
  scenery(makeBlade(-150, -2, { height: 420, seed: 3, lean: -0.1 }));
  scenery(makeBroadleaf(60, 0, { stalk: 110, len: 210, dir: -1, seed: 4 }));
  add(makeStem(1660, -300, { height: 640, seed: 11, branches: [{ at: 0.4, ang: -1.0, len: 120 }, { at: 0.62, ang: 1.0, len: 140 }, { at: 0.85, ang: -0.9, len: 100 }] }));
  add(makeStem(3640, gy(3640), { height: 560, seed: 12, branches: [{ at: 0.45, ang: -1.0, len: 130 }, { at: 0.8, ang: 1.0, len: 110 }] }));
  scenery(makeBlade(2900, gy(2900), { height: 300, seed: 13, lean: 0.14 }));
  scenery(makeBlade(1450, -300, { height: 260, seed: 14, lean: -0.1 }));
  scenery(makeBroadleaf(4860, gy(4860), { stalk: 90, len: 200, dir: 1, seed: 15 }));
  scenery(makeBlade(5500, -700, { height: 360, seed: 16, lean: 0.1 }));
  scenery(makeBlade(6300, gy(6300), { height: 300, seed: 17, lean: -0.12 }));
  scenery(makeBroadleaf(9330, -1108, { stalk: 90, len: 190, dir: -1, seed: 18 }));
  scenery(makeBlade(9770, -1372, { height: 300, seed: 19, lean: 0.06 }));
  scenery(makeBlade(9850, -1400, { height: 380, seed: 20, lean: 0.08 }));
  const door = add(makeStem(9960, -1400, { height: 470, seed: 9, flower: 48, goal: true, branches: [{ at: 0.38, ang: -1.0, len: 130 }, { at: 0.62, ang: 1.0, len: 105 }, { at: 0.82, ang: -1.0, len: 100 }] }));
  // 2, HIGH: the line the sheet web throws you into, over the top of the first web
  for (let i = 0; i < 9; i++) calm(i === 8 ? 'moth' : 'gnat', 2080 + i * 165, -800 - i * 55);
  for (const [x, y] of [[640, -230], [1240, -420], [5440, -960], [6740, -1760], [9560, -1420]]) calm('fly', x, y);
  // the fly on the knoll, at the great web's edge, where the first web's high line comes down: struck, it
  // leaves you there, at the web's door (rim, dew or dell), not thrown on into the middle of her wheel
  const knollFly = makeBug('fly', 4200, -985, { calm: true }); knollFly.drop = true; bugs.push(knollFly);
  calm('moth', 4640, -1800);
  // 3: what the great web has caught and not yet wrapped: moths and a dragonfly, stuck and
  // struggling on its threads. Prey for the taking, but a strike on her silk shakes it
  const stuck = [[4790, -1590, 'moth', 0], [5160, -1520, 'dragonfly', 1], [5700, -1540, 'moth', 2], [6080, -1650, 'moth', 3], [6330, -1730, 'dragonfly', 4]].map(([x, y, type, k]) => {
    const b = makeBug(type, x, y, { calm: true }); b.stuck = { x, y, k }; b.draw = drawStuck; bugs.push(b); return b;
  });
  // 4, HIGH: from the top of the swing, a line to the far bank for whoever strikes instead of gliding
  for (const [ty, x, y] of [['gnat', 8600, -1640], ['gnat', 8760, -1580], ['moth', 8920, -1500], ['gnat', 9080, -1400]]) calm(ty, x, y);

  const checkpoints = [...wood.checkpoints, [80, 0], [1480, -300], [4040, -900], [6600, LEDGEY], [9300, -1108]].map(([x, y]) => ({ x, y }));
  const hints = [
    ...wood.hints,
    { x: 300, y: -270, title: 'THE WEB', line: 'a forest at first light · everything in it is larger than you' },
    { x: 1020, y: -470, title: 'SILK', line: 'a bright thread is dry: walk it · a beaded one is sticky, and slow' },
    { x: 1900, y: -640, title: 'SHE FEELS YOU', line: 'a landing or a sticky step shakes it, and she comes · hold still on a dry thread and she passes' },
    { x: 2330, y: -820, title: 'DEW', line: '{act} a dewdrop: she goes to where it falls · hold still as she passes' },
    { x: 4230, y: -1200, title: 'THE GREAT WEB', line: 'the rim is long, and beaded where it sags · or {act} the dewdrop: while she answers it, run the hub' },
    { x: 6800, y: -1860, title: 'CUT IT LOOSE', line: 'she comes down it: {act} the knot first · {jump} at the top of the swing' },
    { x: 9420, y: -1460, title: 'LOOK BACK', line: 'stand still on the stone' },
    { x: 9640, y: -1600, title: 'FIRST SUN', line: 'a flower is a door · {up} the stem' },
  ];
  const petal = { id: 'petal', x: HUB.x, y: 9e5, r: 62, title: 'A PETAL', line: 'she kept it at the heart of the web' };
  const secrets = [
    { id: 'larder', x: 4545, y: -1700, r: 95, title: 'HER LARDER', line: 'wrapped and kept · one of them was never prey' },
    petal,
    ...wood.secrets,
  ];
  const other = { x: 700, y: -240, t0: -1 };

  /* ---------------------------------------------------------------- the rule */
  const st0 = { x: 0, y: 0 };
  let stillT = 0, wasDead = false, strikeWas = false, vista = 0, lookT = 0, hudA = 0, fallT = 0, knocks = 0, stuckHop = false, lastWeb = null, steepG = null;
  // a shake: the web's tremor rises, and remembers where. A loud one (a landing, a sticky
  // step, a strike: not a step on a dry thread) is one she turns to while she hunts
  const shake = (W, k, x, y) => { if (!W) return; W.tremor = min(1.6, W.tremor + k); W.at.x = x; W.at.y = y; W.quiet = 0; if (k > TREMOR.loud) { W.loud = true; W.lx = x; W.ly = y; } };
  // what she does to a walker she finds: knocks it off her web, through it, down to the earth
  // under it (the slow way), back the way it came. No harm done but the way lost; and for a
  // moment after, what she has felt she has had enough of
  const setSilk = off => { for (const c of silks) c.decor = off; };
  const knock = (m, sp, fx) => {
    const back = -(sign(m.vel.x) || sign(m.pos.x - sp.x) || 1);
    if (m.state === 'swing') m.release(false);
    if (m.state === 'ground') m.leaveSurface();
    m.state = 'air'; m.airT = 0; m.held = null; m.glideT = 0;
    m.vel.x = back * 260; m.vel.y = 240; m.invuln = max(m.invuln, 0.8);
    m.emit('hurt');
    fallT = 3.5; setSilk(true); knocks++;
    sp.web.tremor = 0; sp.web.loud = false; sp.web.calm = 7;
    if (fx) { fx.sfx('screech'); fx.text(m.pos.x, m.pos.y - 80, 'KNOCKED OFF', '#ff8a96', 20); fx.shake(6); }
  };
  const nearestOn = (ch, x, y) => {
    const P = ch.plant.nodes, N = ch.nodes; let best = null, bd = 1e9;
    for (let k = 0; k < N.length - 1; k++) {
      const a = P[N[k]], b = P[N[k + 1]], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1e-6;
      let t = ((x - a.x) * dx + (y - a.y) * dy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = hypot(x - a.x - dx * t, y - a.y - dy * t);
      if (d < bd) { bd = d; best = { ch, k, t, d, side: ch.oneSided || -1 }; }
    }
    return best;
  };
  const inBB = (ch, x, y, pad) => ch === deckCh || (x > ch.bb[0] - pad && x < ch.bb[2] + pad && y > ch.bb[1] - pad && y < ch.bb[3] + pad);
  const arm = (g, d) => { if (distToEnd(g, d) < 14) return null; const f = frame(g); return { x: f.tx * d, y: f.ty * d }; };
  /* Ground hands you on to ground, here. (A) at the end of a thread, a branch or the log:
     onto whatever goes on from there, the way the stick points. (B) where two threads
     cross, the stick chooses, as at a branch on a stem. (C) where a thread is tied to the
     earth you walk onto it: unless you hold down ('auto'), or only if you aim along it ('aim') */
  const link = (m, st) => {
    if (m.state !== 'ground' || !m.surf || m.transferCD > 0 || m.orbit) return;
    const cur = m.surf.ch;
    if ((cur.plant !== ground && cur !== deckCh) || cur.slick) return;
    const f = frame(m.surf), mag = hypot(st.x, st.y), ax = mag > 0.3 ? st.x / mag : 0, ay = mag > 0.3 ? st.y / mag : 0;
    let best = null, bs = -9, bd = 1;
    if (m.blockDir && cur !== deckCh) {
      const wx = f.tx * m.blockDir, wy = f.ty * m.blockDir, qx = mag > 0.3 ? ax : wx, qy = mag > 0.3 ? ay : wy;
      const each = c => {
        if (c === cur || c.slick || !inBB(c, f.x, f.y, 14)) return;
        const n = nearestOn(c, f.x, f.y); if (!n || n.d > 13) return;
        for (const d of [1, -1]) {
          const v = arm(n, d); if (!v || v.x * wx + v.y * wy < -0.5) continue;
          const sc = v.x * qx + v.y * qy + (c.silk && !c.silk.sticky ? 0.06 : 0);
          if (sc > bs) { bs = sc; best = n; bd = d; }
        }
      };
      for (const c of ground.chains) each(c);
      if (sail.state === 'tied') each(deckCh);
      if (best && bs > 0.15) m.setSurface(best, bd, st);
      return;
    }
    if (!cur.silk && cur !== deckCh) {
      if (abs(m.gs) < 8) return;
      const wx = f.tx * sign(m.gs), wy = f.ty * sign(m.gs);
      for (const a of anchors) {
        if (abs(a.x - f.x) > 12 || hypot(a.x - f.x, a.y - f.y) > 12 || a.vx * wx + a.vy * wy < 0.2) continue;
        let sc;
        if (a.mode === 'aim') { const al = ax * a.vx + ay * a.vy; if (mag < 0.5 || al < 0.8 || al < ax * wx + ay * wy + 0.1) continue; sc = al + 0.5; }
        else { if (st.y > 0.5) continue; sc = mag > 0.3 ? ax * a.vx + ay * a.vy : 0.5; }
        if (sc > bs) { bs = sc; best = a; }
      }
      if (best) { const n = best.ch.nodes.length; m.setSurface({ ch: best.ch, k: best.end ? n - 2 : 0, t: best.end ? 0.96 : 0.04, side: best.ch.oneSided || -1 }, best.end ? -1 : 1, st); }
      return;
    }
    if (mag <= 0.5 || cur === deckCh || cur.silk.wood) return;
    // (the thread whose line is clearly nearer the stick's than the one underfoot: threads
    // meet at narrow angles at a hub, and the engine's rule for a branch asked for more)
    const dir = sign(m.gs) || 1;
    bs = abs(ax * f.tx + ay * f.ty) + 0.08;
    for (const c of silks) {
      if (c === cur || c.silk.wood || !inBB(c, f.x, f.y, 20)) continue;
      let n = nearestOn(c, f.x, f.y);
      if (!n || n.d > 9) n = nearestOn(c, f.x + f.tx * dir * 10, f.y + f.ty * dir * 10);
      if (!n || n.d > 9) continue;
      for (const d of [1, -1]) { const v = arm(n, d); if (!v) continue; const sc = ax * v.x + ay * v.y; if (sc > bs) { bs = sc; best = n; bd = d; } }
    }
    if (best) m.setSurface(best, bd, st);
  };

  const step = (sp, gx, gy2, v, dt) => {
    const dx = gx - sp.x, dy = gy2 - sp.y, d = hypot(dx, dy);
    if (d < 1e-3) return 0;
    const s = min(d, v * dt);
    sp.x += dx / d * s; sp.y += dy / d * s; sp.walk += s;
    let da = atan2(dy, dx) - sp.heading; while (da > PI) da -= 2 * PI; while (da < -PI) da += 2 * PI;
    sp.heading += da * min(1, dt * 9);
    return d - s;
  };
  const goHome = sp => { sp.x = sp.home.x; sp.y = sp.home.y; sp.state = 'home'; sp.mode = 'web'; sp.t = 0; sp.s = 0; sp.way = 0; sp.warn = 0; sp.away = 0; sp.web.tremor = 0; };

  const world = {
    plants, bugs, water, checkpoints, hints, ground, goal: door.flowers[0], secrets,
    theme: 'web', name: 'THE WEB', goalName: 'FIRST SUN', subtitle: 'whatever built it feels you move',
    checkpoint: checkpoints[0], spawn: { x: FLOOR0 + 170, y: -60 }, killY: 600, bounds: { x0: FLOOR0, x1: 10360 },
    capSpark: '#dcecff',
    // for the tests, and for whoever reads the level: its moving parts
    wood, sail, deck, knot, dews, spiders, she, little, beetles, webs: [WEB1, WEB2], petal, other, silks,
    waterAt(x) { for (const W of water) if (x >= W.x0 && x <= W.x1) return W.y; return null; },
    get vista() { return vista; },
    get knocks() { return knocks; },
    music(m) {
      if (sail.state === 'cut' && sail.t < 11 && m.pos.x < RAV1 + 200) return 'swing';
      if (spiders.some(s => s.state === 'alert' || s.state === 'go' || s.state === 'search') || she.mode !== 'web') return 'hunt';
      return null;
    },
    frame(m) {
      const { x, y } = m.pos;
      if (lookT > 0.6) return { zoom: 0.13, ax: 7000, ay: -1450, k: 0.95, ease: 1.1 };
      if (m.state !== 'dead' && ((m.surf && m.surf.ch === deckCh) || (sail.state === 'cut' && sail.t < 9 && x > LEDGE1 - 60 && x < RAV1))) return { zoom: 0.52, ax: x + 330, ay: y - 150, k: 0.55, ease: 1.6 };
      if (x > 4380 && x < 6560 && y < -720) return { zoom: 0.62 };
      if (x > 2100 && x < 3950 && y < gy(x) - 60) return { zoom: 0.8 };
      return null;
    },

    update(dt, t, m, fx, inp) {
      if (m.pos.x < 0) wood.update(dt, t, m, fx);
      if (knollFly.alive) { knollFly.x = knollFly.hx + sin(t * 1.7) * 10; knollFly.y = knollFly.hy + sin(t * 2.3) * 6; knollFly.vx = knollFly.vy = 0; }
      else if (knollFly.was && m.state === 'air') knollFly.hold = 0.6;
      knollFly.was = knollFly.alive;
      if (knollFly.hold > 0) { knollFly.hold -= dt; if (m.state === 'air') m.vel.x = clamp(m.vel.x, -60, 60); else knollFly.hold = 0; }
      const st = inp && inp.stick ? inp.stick : st0, alive = m.state !== 'dead';
      const on = alive && m.state === 'ground' && m.surf ? m.surf.ch : null, sk = on && on.silk, onDeck = on === deckCh;
      stillT = alive && m.state === 'ground' && hypot(m.vel.x, m.vel.y) < 30 ? stillT + dt : 0;
      // back from a death: everything as it was
      if (alive && wasDead) { sail.reset(); for (const sp of spiders) goHome(sp); }
      wasDead = !alive;
      // knocked off: falling through the silk until something that is not silk is under you
      if (fallT > 0) { fallT -= dt; if (fallT <= 0 || !alive || (m.state === 'ground' && !(m.surf && m.surf.ch.silk))) { fallT = 0; setSilk(false); } }
      for (const W of world.webs) { if (W.calm > 0) W.calm -= dt; if (W.dewT > 0) W.dewT -= dt; }
      if (alive) link(m, st);
      if (sk) lastWeb = sk.web; else if (on || !alive) lastWeb = null;
      // sticky silk (wet moss, the sail's sheet while it is tied) holds your feet: a jump from it is a short one
      // (only a little hop: it does not carry you along any faster than walking would)
      for (const e of m.events) if ((e.type === 'jump' || e.type === 'rebound') && m.leftCh && (m.leftCh.sticky || (m.leftCh.poly && m.leftCh.poly.sticky) || (m.leftCh === deckCh && sail.state === 'tied'))) { m.vel.x *= 0.3; m.vel.y *= 0.42; stuckHop = true; }
      if (stuckHop) { if (m.state === 'air') m.vel.x = clamp(m.vel.x, -110, 110); else stuckHop = false; }
      // up a thread that hangs straight, a jump is a scramble up it, not a leap off it (push away from it to leap)
      if (steepG && alive && m.state === 'air' && m.events.some(e => e.type === 'jump' || e.type === 'rebound') && st.x * steepG.nx + st.y * steepG.ny < 0.6) {
        m.state = 'ground'; m.surf = { ...steepG.g }; m.leftCh = null; m.leftT = 0; m.passT = 0; m.airT = 0; m.held = null; m.jumpHold = false; m.pushOff = 0; m.vel.x = m.vel.y = 0;
        const f0 = frame(m.surf), up = f0.ty < 0 ? 1 : -1; advance(m.surf, 40 * up); m.sf = frame(m.surf); m.gs = 200 * up; stuckHop = false;
      }
      steepG = null;
      if (alive && m.state === 'ground' && m.surf && m.surf.ch.silk && !m.surf.ch.silk.sticky) { const f = frame(m.surf); if (abs(f.ty) > 0.88) steepG = { g: { ...m.surf }, nx: f.nx, ny: f.ny }; }

      // ---- the tremor: what shakes a web, and where
      if (sk && sk.web && abs(m.gs) > 12) { shake(sk.web, (sk.sticky ? TREMOR.sticky : TREMOR.dry) * abs(m.gs) / (sk.sticky ? 60 : 172) * dt, m.pos.x, m.pos.y); }
      let hitSpecial = false;
      for (const e of m.events) {
        if (e.type === 'land' && sk && sk.web) { shake(sk.web, clamp((e.power - 240) / 900, 0.08, 0.6), m.pos.x, m.pos.y); }
        else if (e.type === 'bounce') shake(WEB1, 1.0, e.x, e.y);
        else if (e.type === 'kill' && (e.bug === 'dew' || e.bug === 'knot' || e.bug === 'fang')) hitSpecial = true;
        // prey taken off her web: a smaller shake there (it was struggling anyway)
        else if (e.type === 'kill' && stuck.some(b => !b.alive && hypot(b.stuck.x - e.x, b.stuck.y - e.y) < 260)) { hitSpecial = true; shake(WEB2, 0.22, e.x, e.y); }
      }
      const striking = m.strikeT > 0;
      if (striking && !strikeWas && !hitSpecial && sk && sk.web) { shake(sk.web, 0.45, m.pos.x, m.pos.y); }
      strikeWas = striking;
      for (const W of world.webs) { W.quiet += dt; if (W.quiet > TREMOR.grace) W.tremor = max(0, W.tremor - TREMOR.fall * dt); }

      // ---- the dewdrops: struck, one falls (or runs down a thread) and shakes where it stops
      const head = alive ? m.headPos() : null;
      for (const d of dews) {
        const b = d.b;
        if (d.state === 'hang') {
          b.noTarget = !(head && m.state === 'ground' && hypot(b.x - head.x, b.y - head.y) < 54);
          if (!b.alive) { d.state = 'fall'; d.s = 0; if (fx) fx.sfx('release', 300); }
        } else if (d.state === 'fall') {
          d.s = min(d.len, d.s + (260 + d.s * 2.2) * dt);
          let s = d.s, i = 1; for (; i < d.path.length - 1; i++) { const l = hypot(d.path[i][0] - d.path[i - 1][0], d.path[i][1] - d.path[i - 1][1]); if (s <= l) break; s -= l; }
          const a = d.path[i - 1], c = d.path[i], l = hypot(c[0] - a[0], c[1] - a[1]) || 1; d.x = a[0] + (c[0] - a[0]) * min(1, s / l); d.y = a[1] + (c[1] - a[1]) * min(1, s / l);
          if (d.s >= d.len) {
            d.state = 'gone'; d.t = 0; d.web.dew = d.hunt; d.web.dewT = d.hunt + 3; d.web.tremor = 1.3; d.web.at.x = d.x; d.web.at.y = d.y; d.web.quiet = 0;
            if (fx) { fx.ring(d.x, d.y, '#dcecff', 120); fx.burst(d.x, d.y, 16, ['#dcecff', '#ffffff', '#9fd0ff'], 260); fx.sfx('splash'); }
          }
        } else { d.t += dt; if (d.t > 15) { d.state = 'hang'; d.x = b.x; d.y = b.y; b.alive = true; b.flash = 0.4; b.dieT = 0; } }
      }

      // ---- the sail
      const sth = () => { const u = sail.t; return TH0 * exp(-DAMP * u) * (cos(OMEGA * u) + DAMP / OMEGA * sin(OMEGA * u)); };
      // on it as it swings: a jump does nothing (you hold on) until the swing is near its top
      if (sail.wasDeck && alive && m.state === 'air' && (sail.state === 'fray' || (sail.state === 'cut' && sail.t < 2.55)) && m.events.some(e => e.type === 'jump' || e.type === 'rebound')) {
        m.state = 'ground'; m.surf = { ...sail.wasDeck }; m.leftCh = null; m.leftT = 0; m.passT = 0; m.airT = 0; m.held = null; m.jumpHold = false; m.pushOff = 0; m.vel.x = m.vel.y = 0; m.sf = frame(m.surf); m.gs = 0;
        if (fx && sail.held <= 0) { fx.text(m.pos.x, m.pos.y - 100, 'HOLD ON', '#dcecff', 18); sail.held = 1.2; }
      }
      if (sail.held > 0) sail.held -= dt;
      // the sail is web: tied back, it catches what flies into it, and you are on it
      if (sail.state === 'tied' && alive && m.state === 'air' && fallT <= 0 && !(m.leftCh === deckCh && m.leftT > 0)) {
        const N = deckCh.nodes, P = deck.nodes, a = P[N[0]], b = P[N[N.length - 1]];
        const side = (p, q, x, y) => (q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x), x = m.pos.x, y = m.pos.y;
        const s1 = side(PIV, a, x, y), s2 = side(a, b, x, y), s3 = side(b, PIV, x, y), inside = (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
        const L = hypot(b.x - a.x, b.y - a.y) || 1, above = abs((b.x - a.x) * (a.y - y) - (a.x - x) * (b.y - a.y)) / L;
        if (inside && above < 300) {
          const g = closest([deck], x, y + 60, 400);
          if (g) { m.state = 'ground'; m.surf = { ch: g.ch, k: g.k, t: g.t, side: g.side }; m.sf = frame(m.surf); m.gs = 0; m.vel.x *= 0.2; m.vel.y = 0; m.airT = 0; m.emit('land', { power: 400 }); sail.strain += 0.55;
            if (fx) { fx.sfx('release', 320); fx.text(x, y - 70, 'CAUGHT', '#dcecff', 16); } }
        }
      }
      sail.wasDeck = m.state === 'ground' && m.surf && m.surf.ch === deckCh ? { ...m.surf } : null;
      if (sail.state === 'tied') {
        knot.noTarget = !(head && onDeck && hypot(knot.x - head.x, knot.y - head.y) < 56);
        // what holds it back is one thread, and only a strike cuts it: coming down hard on the
        // sail strains it (you see the thread pull) but it holds
        for (const e of m.events) if (e.type === 'land' && onDeck) { sail.strain = min(1, sail.strain + 0.3); if (fx) fx.sfx('release', 260 + 200 * sail.strain); }
        sail.strain = max(0, sail.strain - 0.4 * dt);
        if (!knot.alive) { sail.state = 'fray'; sail.t = 0; if (fx) { fx.sfx('strike'); fx.shake(5); fx.burst(knot.x, knot.y, 18, ['#ffd27a', '#ff6a5a', '#ffffff'], 300); } }
      } else if (sail.state === 'fray') {
        sail.t += dt;
        if (sail.t > 0.55) { sail.state = 'cut'; sail.t = 0; if (fx) { fx.sfx('boom', 0.5); fx.sfx('whistle'); fx.shake(9); if (onDeck) fx.text(m.pos.x, m.pos.y - 110, 'HOLD ON', '#dcecff', 26); } }
      } else if (sail.state === 'cut') {
        sail.t += dt; const th0 = sail.th; sail.th = sth(); sail.om = (sail.th - th0) / dt;
        // the top of the first swing: now
        if (!sail.now && sail.t > 2.75 && sail.t < 3.6 && onDeck) { sail.now = true; if (fx) { fx.text(m.pos.x, m.pos.y - 110, 'JUMP!', '#ffe680', 30); fx.sfx('checkpoint'); } }
        // left behind on the bough: she hauls it back and ties it
        if (alive && sail.t > 5 && m.state === 'ground' && !onDeck && m.pos.x < LEDGE1 && m.pos.x > 6300) { sail.state = 'reel'; sail.t = 0; sail.fromTh = sail.th; }
      } else if (sail.state === 'reel') {
        sail.t += dt; const u = ss(0, 1.8, sail.t); sail.th = sail.fromTh + (TH0 - sail.fromTh) * u;
        if (sail.t >= 1.8) sail.reset();
      }
      const kp = deckEnd(sail.th, DECK - 6, 46); knot.x = knot.hx = kp.x; knot.y = knot.hy = kp.y;

      // ---- the two of them
      for (const sp of spiders) {
        const W = sp.web;
        if (sp === she) {
          // out onto the sail after you: over the top thread to the bough, then down it
          if (sp.mode === 'web' && alive && onDeck) { sp.mode = 'toSail'; sp.way = 0; sp.state = 'home'; if (fx) { fx.sfx('screech'); fx.text(m.pos.x, m.pos.y - 120, 'SHE IS COMING', '#ff8a96', 18); } }
          if (sp.mode !== 'web') {
            sp.away = alive && m.pos.x > 6300 && m.pos.x < RAV1 - 40 ? 0 : sp.away + dt;
            if (sp.away > 2.5) { goHome(sp); continue; }
            if (sp.mode === 'toSail') {
              const wp = sp.way === 0 ? BHIGH : PIV;
              if (step(sp, wp.x, wp.y, 900, dt) < 4) { if (sp.way === 0) sp.way = 1; else { sp.mode = 'sail'; sp.s = 0.02; } }
            } else {
              // cut loose, she is already well down it, and comes on down it at you
              if (sail.state === 'cut' && sp.s < 0.36) sp.s = 0.36;
              // (tied, she comes down it at a walk: strike the knot before she is at its foot)
              sp.s = min(0.9, sp.s + (sail.state === 'cut' ? 0.19 : sail.state === 'reel' ? 0 : 0.13) * dt);
              // struck as she comes: knocked back up her thread
              if (!fang.alive) { sp.s = max(0.3, sp.s - 0.3); sp.warn = 0; fang.alive = true; fang.flash = 0.3; fang.dieT = 0; if (fx) { fx.burst(sp.x, sp.y, 14, ['#ff8a96', '#ffffff'], 260); fx.text(sp.x, sp.y - 60, 'BACK!', '#ffd0d6', 18); } }
              const c = sailAt(sail.th), ox = sp.x, oy = sp.y;
              sp.x = PIV.x + (c.x - PIV.x) * sp.s; sp.y = PIV.y + (c.y - PIV.y) * sp.s - sp.size * 0.4;
              sp.walk += hypot(sp.x - ox, sp.y - oy) * 0.6; sp.heading = atan2(c.y - PIV.y, c.x - PIV.x);
              // at the foot of it: a moment's warning, then she has you
              if (sp.s >= 0.9 && onDeck) { sp.warn += dt; if (sp.warn > 0.7) { sp.warn = 0; knock(m, sp, fx); m.vel.x = 160; sp.s = 0.5; } } else sp.warn = 0;
            }
            continue;
          }
        }
        // hunting, she turns to each new loud shake: whoever keeps shaking her web is found
        // (but answering a dewdrop she goes to it and searches there, whatever else she feels: the dew is louder)
        const answering = W.dewT > 0 && sp.state !== 'home' && sp.state !== 'return';
        if (W.loud && !answering && (sp.state === 'alert' || sp.state === 'go' || sp.state === 'search')) {
          sp.target.x = clamp(W.lx, W.box[0], W.box[2]); sp.target.y = clamp(W.ly, W.box[1], W.box[3]);
          if (sp.state === 'search') { sp.state = 'go'; sp.t = 0; }
        }
        if (W.calm > 0 || answering) W.tremor = min(W.tremor, 0.6);
        if (W.tremor >= 1) {
          W.tremor = 0.3;
          sp.target.x = clamp(W.at.x, W.box[0], W.box[2]); sp.target.y = clamp(W.at.y, W.box[1], W.box[3]);
          sp.searchT = W.dew || 3.2; W.dew = false;
          if (sp.state === 'home' || sp.state === 'return') { sp.state = 'alert'; sp.t = 0; if (fx && abs(m.pos.x - sp.x) < 1600) fx.sfx('buzz'); }
          else if (sp.state === 'search') { sp.state = 'go'; sp.t = 0; }
        }
        const dm = hypot(m.pos.x - sp.x, m.pos.y - sp.y), moving = alive && stillT < 0.25;
        // close by, out hunting, she goes for whatever moves on her silk or through it
        const inWeb = (sk ? sk.web === W : m.state === 'air' && fallT <= 0 && lastWeb === W) && m.pos.x > W.box[0] && m.pos.x < W.box[2] && m.pos.y > W.box[1] && m.pos.y < W.box[3];
        const sees = moving && inWeb && dm < (sp === she ? 320 : 220);
        if (sp.state === 'alert') { sp.t += dt; if (sp.t > 0.9) { sp.state = 'go'; sp.t = 0; } }
        else if (sp.state === 'go') {
          // what moves close by her on her own silk, she finds
          if (sees) { sp.target.x = m.pos.x; sp.target.y = m.pos.y; }
          if (step(sp, sp.target.x, sp.target.y, sp.speed, dt) < 6) { sp.state = 'search'; sp.t = 0; }
        } else if (sp.state === 'search') {
          sp.t += dt;
          if (sees) { sp.target.x = m.pos.x; sp.target.y = m.pos.y; sp.state = 'go'; sp.t = 0; }
          step(sp, sp.target.x + cos(sp.t * 2.3) * sp.size * 1.1, sp.target.y + sin(sp.t * 3.1) * sp.size * 0.7, sp.speed * 0.45, dt);
          if (sp.t > sp.searchT) { sp.state = 'return'; sp.t = 0; }
        } else if (sp.state === 'return') { if (step(sp, sp.home.x, sp.home.y, sp.speed * 0.6, dt) < 3) { sp.state = 'home'; sp.t = 0; } }
        else { sp.t += dt; let da = PI / 2 - sp.heading; while (da > PI) da -= 2 * PI; while (da < -PI) da += 2 * PI; sp.heading += da * min(1, dt * 2); }
        // her touch: unless you are still, on a dry thread, and she is only passing. At home
        // she is not to be walked through, hit or no: she throws you back the way you came
        // hunting, she knocks whoever she finds moving on her silk (or flying through it) off it
        const onEarth = m.state === 'ground' && !sk;
        if (alive && dm < sp.r + 14 && !onEarth && fallT <= 0) {
          const passes = stillT > 0.3 && sk && !sk.sticky && sp.state !== 'home';
          // (at home on her hub too: she is not to be walked through)
          if (!passes) { knock(m, sp, fx); if (sp.state !== 'home') { sp.state = 'return'; sp.t = 0; } }
        }
      }
      for (const W of world.webs) W.loud = false;
      fang.x = fang.hx = she.x; fang.y = fang.hy = she.y;
      for (const b of stuck) if (b.alive) { b.x = b.hx = b.stuck.x + sin(t * 23 + b.stuck.k) * 1.5; b.y = b.hy = b.stuck.y; b.vx = b.vy = 0; }
      fang.noTarget = !(alive && she.mode === 'sail' && onDeck && hypot(she.x - m.pos.x, she.y - m.pos.y) < 200);
      // the petal lies at the hub, under her: it can be taken only while she is away
      petal.y = she.mode !== 'web' || hypot(she.x - HUB.x, she.y - HUB.y) > 240 ? HUB.y - 20 : 9e5;

      // ---- stag beetles in the litter
      for (const b of beetles) {
        b.x += b.dir * b.v * dt; if (b.x > b.x1) { b.x = b.x1; b.dir = -1; } else if (b.x < b.x0) { b.x = b.x0; b.dir = 1; }
        b.y = b.fy ?? gy(b.x);
        // (it butts you back, a shove and a moment's daze, not a wound: the litter is the slow way, not a trap)
        if (alive && m.invuln <= 0 && hypot(m.pos.x - b.x, m.pos.y - (b.y - 16)) < 36) {
          const d = sign(m.pos.x - b.x) || -b.dir;
          if (m.state === 'ground') m.leaveSurface(); m.state = 'air'; m.airT = 0;
          m.vel.x = d * 380; m.vel.y = -300; m.invuln = 1; m.emit('hurt');
        }
      }

      // ---- the other one, and the look back
      if (fx && other.t0 < 0 && alive && m.pos.x > 340) other.t0 = t;
      const looking = alive && m.state === 'ground' && m.pos.x > 9440 && m.pos.x < 9625 && abs(m.pos.y + 1272) < 40 && stillT > 0.2;
      lookT = looking ? lookT + dt : 0;
      vista += ((lookT > 0.6 ? 1 : 0) - vista) * min(1, dt * 1.2);
      const near = alive && world.webs.some(W => m.pos.x > W.box[0] - 120 && m.pos.x < W.box[2] + 60 && m.pos.y < W.box[3] + 140);
      hudA += ((near ? 1 : 0) - hudA) * min(1, dt * 3);
    },

    /* ---------------------------------------------------------------- what it draws */
    drawSky(R, G, Wd, Ht) {
      const { ctx } = R, px = R.cam.x * R.z;
      // the canopy overhead: two ragged dark bands, the nearer moving faster
      for (let k = 0; k < 2; k++) {
        const stepX = Wd / (7 - k * 2), off = ((px * (0.03 + k * 0.05)) % stepX + stepX) % stepX, i0 = floor(px * (0.03 + k * 0.05) / stepX);
        ctx.beginPath(); ctx.moveTo(-stepX, 0);
        for (let i = -1; i <= 9; i++) { const h = hash(i + i0 + k * 91), x = i * stepX - off; ctx.lineTo(x, Ht * (0.05 + 0.1 * h + 0.05 * k)); ctx.lineTo(x + stepX * 0.5, Ht * (0.02 + 0.07 * hash(i + i0 + k * 91 + 0.5) + 0.04 * k)); }
        ctx.lineTo(Wd + stepX, 0); ctx.closePath();
        ctx.fillStyle = k ? 'rgba(4,10,16,0.82)' : 'rgba(10,22,34,0.7)'; ctx.fill();
        ctx.strokeStyle = k ? 'rgba(120,200,180,0.16)' : 'rgba(150,190,230,0.1)'; ctx.lineWidth = 1.2 * R.dpr; ctx.stroke();
      }
    },

    drawBack(R, G, view) {
      const { ctx } = R, t = R.t;
      drawFloorBack(R, view, wood);
      // the two trunks the great web hangs between, one behind the start, one behind the flower
      for (const [cx, w, base] of [[-200, 300, 0], [4290, 230, -900], [6660, 250, -820], [10140, 210, -1400]]) {
        if (cx + w < view.x0 || cx - w > view.x1) continue;
        const top = view.y0 - 20, x0 = cx - w / 2, x1 = cx + w / 2, bot = min(view.y1 + 20, base + 20);
        if (bot < top) continue;
        const body = poly([[x0, top], [x0, base - 220], [x0 - 26, base - 70], [x0 - 80, base + 20], [x1 + 80, base + 20], [x1 + 26, base - 70], [x1, base - 220], [x1, top]]);
        ctx.fillStyle = '#060c10'; ctx.fill(body);
        const bark = new Path2D();
        for (let k = 1; k < 6; k++) { const x = x0 + w * k / 6 + sin(k * 7.3 + cx) * 8; for (let y = floor(top / 260) * 260; y < bot; y += 260) { const o = hash(k * 13 + y * 0.01 + cx) * 200; bark.moveTo(x, y + o); bark.lineTo(x + sin(y * 0.01 + k) * 6, y + o + 120); } }
        ctx.strokeStyle = 'rgba(110,160,185,0.16)'; ctx.lineWidth = 1.4; ctx.stroke(bark);
        const edge = new Path2D(); edge.moveTo(x0, top); edge.lineTo(x0, base - 220); edge.lineTo(x0 - 26, base - 70); edge.lineTo(x0 - 80, base + 20); edge.moveTo(x1, top); edge.lineTo(x1, base - 220); edge.lineTo(x1 + 26, base - 70); edge.lineTo(x1 + 80, base + 20);
        glow(ctx, edge, '#4f7f96', '#cfe8f4', 1.3, 0.6);
      }
      // under the second trunk's foot, out to the ravine's lip: earth (nothing stands there; it is behind the roots)
      if (view.x1 > 6540 && view.x0 < 6810 && view.y1 > -820) { ctx.fillStyle = '#070d10'; ctx.fillRect(6536, -818, 6802 - 6536, max(0, view.y1 + 818)); }
      // the bough the sail hangs from, far out over the ravine
      if (view.x1 > 6600 && view.x0 < 8200 && view.y0 < -2300) {
        const b = poly([[6700, -2400], [7100, -2590], [7500, -2640], [PIV.x, PIV.y - 6], [8060, -2640], [PIV.x, PIV.y + 16], [7500, -2596], [7100, -2530], [6700, -2300]]);
        ctx.fillStyle = '#060c10'; ctx.fill(b); glow(ctx, b, '#4f7f96', '#cfe8f4', 1.2, 0.6);
        const lv = new Path2D();
        for (let k = 0; k < 9; k++) { const x = 6950 + k * 130, y = -2560 - 60 * sin(k * 0.5) + 10; lv.moveTo(x, y); lv.quadraticCurveTo(x + 30, y + 50 + sin(t * 0.9 + k) * 4, x + 8 + sin(t * 0.7 + k) * 5, y + 96); lv.quadraticCurveTo(x - 22, y + 50, x, y); }
        ctx.fillStyle = '#06201c'; ctx.fill(lv); glow(ctx, lv, '#3fe0a8', '#d8fff0', 0.9, 0.5);
      }
      // the great bough, and the dead branch leaning up to it
      if (view.x1 > 5650 && view.x0 < 7000) {
        const br = poly([[5700, -702], [6545, -1596], [6563, -1578], [5722, -684]]);
        ctx.fillStyle = '#10161a'; ctx.fill(br); glow(ctx, br, '#8aa6a0', '#eef6f0', 1.1, 0.75);
        const stubs = new Path2D(); for (const u of [0.22, 0.47, 0.7]) { const x = 5700 + 845 * u, y = -702 - 894 * u; stubs.moveTo(x, y); stubs.lineTo(x - 46, y - 58); stubs.moveTo(x + 10, y + 14); stubs.lineTo(x + 70, y + 2); }
        glow(ctx, stubs, '#8aa6a0', '#eef6f0', 1, 0.6);
        const bough = poly([[LEDGE0 - 10, LEDGEY + 4], [LEDGE0 + 16, LEDGEY], [LEDGE1 - 14, LEDGEY], [LEDGE1, LEDGEY + 8], [LEDGE1 - 30, LEDGEY + 26], [6790, LEDGEY + 50], [LEDGE0 - 10, LEDGEY + 60]]);
        ctx.fillStyle = '#0a1418'; ctx.fill(bough);
        const top = new Path2D(); top.moveTo(LEDGE0, LEDGEY + 6); top.lineTo(LEDGE0 + 16, LEDGEY); top.lineTo(LEDGE1 - 14, LEDGEY); top.lineTo(LEDGE1, LEDGEY + 8); top.lineTo(LEDGE1 - 30, LEDGEY + 26); top.lineTo(6790, LEDGEY + 50);
        glow(ctx, top, R.T.groundEdge, R.T.groundCore, 1.5, 0.9);
        const moss = new Path2D(); for (let x = LEDGE0 + 30; x < LEDGE1 - 20; x += 26) { moss.moveTo(x, LEDGEY); moss.lineTo(x + 3 + sin(t * 1.3 + x) * 1.5, LEDGEY - 7 - (x * 7 % 6)); }
        ctx.strokeStyle = R.T.tuft; ctx.lineWidth = 1; ctx.stroke(moss);
      }
      // the far bank: the roots you climb out of the ravine by, and the mossy stone you look back from
      if (view.x1 > 8700 && view.x0 < 9700) {
        const rt = new Path2D();
        for (const [x0, y0, x1, y1, c] of [[8790, -230, 9180, -1080, 30], [8840, -300, 9150, -940, -40], [8760, -214, 8980, -560, 24], [8930, -520, 9190, -1010, -26]]) { rt.moveTo(x0, y0); rt.quadraticCurveTo((x0 + x1) / 2 + c, (y0 + y1) / 2, x1, y1); }
        ctx.strokeStyle = 'rgba(30,44,40,0.9)'; ctx.lineWidth = 9; ctx.stroke(rt); glow(ctx, rt, '#5a8a70', '#d8f0e0', 1, 0.45);
        const st = poly([[9446, -1236], [9470, -1252], [9530, -1258], [9600, -1254], [9628, -1240], [9660, -1180], [9620, -1150], [9470, -1150], [9420, -1190]]);
        ctx.fillStyle = '#0c1612'; ctx.fill(st); glow(ctx, st, '#6fb39a', '#e0fff2', 1.2, 0.7);
        const ms = new Path2D(); for (let x = 9470; x < 9610; x += 14) { ms.moveTo(x, -1250); ms.lineTo(x + 3 + sin(t * 1.3 + x) * 1.5, -1260 - (x * 7 % 6)); }
        ctx.strokeStyle = 'rgba(120,230,170,0.6)'; ctx.lineWidth = 1.2; ctx.stroke(ms);
      }
      // first sun, down through the canopy onto the flower
      if (view.x1 > 9300) {
        ctx.globalCompositeOperation = 'lighter';
        for (const [dx, w, a] of [[0, 150, 0.085], [-90, 60, 0.05], [130, 80, 0.04]]) {
          ctx.fillStyle = `rgba(255,226,160,${a * (0.85 + 0.15 * sin(t * 0.7 + dx))})`;
          ctx.fill(poly([[9960 + dx - w * 0.5 + 900, -3200], [9960 + dx + w * 0.5 + 900, -3200], [9960 + dx + w, -1395], [9960 + dx - w, -1395]]));
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      // the other one: far off, on a bracket of the first trunk's neighbour, by a flower
      if (view.x0 < other.x + 200 && view.x1 > other.x - 200) drawOther(ctx, other, t, G);
      // the first light, low through the great web: a warm glow behind its hub, and long shafts
      if (view.x1 > 4300 && view.x0 < 6700 && view.y0 < -600) {
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(5520, -1050, 40, 5520, -1050, 1100);
        g.addColorStop(0, 'rgba(255,190,120,0.2)'); g.addColorStop(0.45, 'rgba(255,140,110,0.08)'); g.addColorStop(1, 'rgba(255,140,110,0)');
        ctx.fillStyle = g; ctx.fillRect(4420, -2150, 2200, 1500);
        for (const [x0, w, a] of [[4700, 120, 0.05], [5150, 70, 0.04], [5600, 160, 0.055], [6050, 90, 0.04]]) {
          const f = a * (0.8 + 0.2 * sin(t * 0.5 + x0));
          ctx.fillStyle = `rgba(255,214,150,${f})`; ctx.fill(poly([[x0 + 520, -2100], [x0 + 520 + w, -2100], [x0 + w * 1.6, -700], [x0, -700]]));
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      // her larder, and the thing in it that was never prey
      if (view.x0 < 4750 && view.x1 > 4380 && view.y0 < -1500) drawLarder(ctx, t);
    },

    drawMid(R, G, view) {
      const { ctx } = R, t = R.t, m = G.mantis;
      drawFloorMid(R, view, wood);
      const cache = world.cache || (world.cache = buildPaths(silks, world.webs));
      // each web: its fine threads, its sticky beads, its dry threads bright
      for (const g of cache) {
        if (g.bb[2] < view.x0 || g.bb[0] > view.x1 || g.bb[3] < view.y0 || g.bb[1] > view.y1) continue;
        const W = g.web, tr = W ? min(1, W.tremor) : 0, hunted = W && spiders.some(s => s.web === W && (s.state === 'alert' || s.state === 'go'));
        ctx.save();
        const amp = tr * 2.2 + (hunted ? 1.6 : 0); if (amp > 0.05) ctx.translate(sin(t * 47) * amp, cos(t * 61) * amp * 0.7);
        if (g.decor) { ctx.strokeStyle = `rgba(190,215,240,${0.2 + 0.25 * vista})`; ctx.lineWidth = max(0.8, 0.6 / R.z); ctx.stroke(g.decor); }
        ctx.strokeStyle = 'rgba(150,185,220,0.5)'; ctx.lineWidth = 1.6; ctx.stroke(g.sticky);
        ctx.fillStyle = 'rgba(200,228,255,0.6)'; ctx.fill(g.beads);
        glow(ctx, g.dry, '#cfe4ff', '#ffffff', 1.5, 1);
        if (g.sheet) { ctx.fillStyle = 'rgba(190,220,255,0.16)'; ctx.fill(g.sheetFill); ctx.strokeStyle = 'rgba(200,225,250,0.45)'; ctx.lineWidth = 1; ctx.stroke(g.guys); glow(ctx, g.sheet, '#e6f2ff', '#ffffff', 2.2, 1); }
        // dew, catching the light: a few of the beads flare in turn
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(215,235,255,0.55)'; ctx.fill(g.dew);
        const n = g.pts.length;
        if (n) for (let k = 0; k < 14; k++) { const i = floor(hash(k * 3.1 + floor(t * 1.4 + k * 0.37)) * n), p = g.pts[i]; if (p[0] < view.x0 || p[0] > view.x1) continue; const a = 0.5 + 0.5 * sin(t * 5 + k); ctx.fillStyle = `rgba(255,255,255,${0.75 * a})`; ctx.beginPath(); ctx.arc(p[0], p[1], 2.6 + 1.6 * a, 0, PI * 2); ctx.fill(); }
        ctx.globalCompositeOperation = 'source-over';
        ctx.restore();
      }
      // the clue: from far enough off, the dew on the great web is a map of stars, one ringed
      if (vista > 0.02 || (view.x1 > 4400 && view.x0 < 6500)) drawStars(ctx, t, vista, R.z);
      // what the morning has blown into the great web: leaves, petals, a seed's fluff
      if (view.x1 > 4400 && view.x0 < 6560 && view.y0 < -700) {
        const tr = min(1, WEB2.tremor), sx = sin(t * 47) * tr * 2;
        for (const [x, y, kind, a0] of DEBRIS) {
          if (x < view.x0 - 40 || x > view.x1 + 40) continue;
          const a = a0 + 0.08 * sin(t * 1.1 + x), cx = x + sx, cy = y;
          ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
          if (kind === 'leaf') { const l = poly([[-22, 0], [-8, -9], [14, -7], [24, 0], [14, 7], [-8, 9]]); ctx.fillStyle = 'rgba(60,110,40,0.75)'; ctx.fill(l); glow(ctx, l, '#b8e070', '#f4ffd8', 1, 0.8); }
          else if (kind === 'gold') { const l = poly([[-18, 0], [-6, -10], [12, -6], [20, 0], [12, 6], [-6, 10]]); ctx.fillStyle = 'rgba(140,80,20,0.75)'; ctx.fill(l); glow(ctx, l, '#ffb44a', '#fff0c8', 1, 0.85); }
          else if (kind === 'petal') { const l = new Path2D(); l.moveTo(0, -12); l.quadraticCurveTo(12, -2, 0, 12); l.quadraticCurveTo(-12, -2, 0, -12); ctx.fillStyle = 'rgba(255,140,190,0.55)'; ctx.fill(l); glow(ctx, l, '#ff8ac8', '#fff0f8', 1, 0.8); }
          else { const l = new Path2D(); for (let k = 0; k < 8; k++) { const q = k * PI / 4; l.moveTo(0, 0); l.lineTo(cos(q) * 14, sin(q) * 14); } ctx.strokeStyle = 'rgba(240,248,255,0.7)'; ctx.lineWidth = 1; ctx.stroke(l); }
          ctx.restore();
        }
      }
      // the petal, at the hub, under her
      if (view.x1 > HUB.x - 200 && view.x0 < HUB.x + 200 && !petal.found) {
        const p = new Path2D(); p.moveTo(HUB.x, HUB.y - 30); p.quadraticCurveTo(HUB.x + 18, HUB.y - 12, HUB.x, HUB.y + 6); p.quadraticCurveTo(HUB.x - 18, HUB.y - 12, HUB.x, HUB.y - 30);
        ctx.fillStyle = 'rgba(255,150,220,0.35)'; ctx.fill(p); glow(ctx, p, '#ff7ae0', '#fff0fa', 1.2, 0.8 + 0.2 * sin(t * 3));
      }
      // the dewdrops you can knock loose
      for (const d of dews) {
        if (d.state === 'gone' || d.x < view.x0 - 40 || d.x > view.x1 + 40) continue;
        const r = d.b.r + (d.state === 'hang' ? sin(t * 2.2 + d.x) * 1.2 : 0);
        if (d.state === 'hang') { ctx.strokeStyle = 'rgba(210,230,255,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(d.x, d.y - r); ctx.lineTo(d.x, d.y - r - 26); ctx.stroke(); }
        const drop = new Path2D(); drop.moveTo(d.x, d.y - r * 1.5); drop.quadraticCurveTo(d.x + r * 1.15, d.y + r * 0.1, d.x, d.y + r); drop.quadraticCurveTo(d.x - r * 1.15, d.y + r * 0.1, d.x, d.y - r * 1.5);
        ctx.fillStyle = 'rgba(160,210,255,0.3)'; ctx.fill(drop); glow(ctx, drop, '#bfe2ff', '#ffffff', 1.3, 1);
        ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(d.x - r * 0.3, d.y - r * 0.2, r * 0.22, 0, PI * 2); ctx.fill();
        if (d.state === 'hang') { const k = (t * 0.7 + d.x * 0.01) % 1; ctx.strokeStyle = `rgba(200,230,255,${0.5 * (1 - k)})`; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(d.x, d.y, r + 6 + 22 * k, 0, PI * 2); ctx.stroke(); }
      }
      // the sail: the lower half of an orb web, hung from the bough by three long threads. Its
      // hub is a little above your head; its spokes run down to the foot you stand on, its
      // spiral laid round the hub between them, sagging; all of it lags the swing and breathes
      if (view.x1 > 6800 && view.x0 < 8800) {
        const N = deckCh.nodes.map(i => deck.nodes[i]), a = N[0], b = N[N.length - 1], om = sail.state === 'cut' ? sail.om : 0;
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dl = hypot(mx - PIV.x, my - PIV.y) || 1, ux = (mx - PIV.x) / dl, uy = (my - PIV.y) / dl;
        const lag = -om * 70 + 6 * sin(t * 1.3);
        const hub = { x: mx - ux * 330 - uy * lag, y: my - uy * 330 + ux * lag };
        // the anchor threads: from the bough to the hub and to the foot's two ends
        const anchor = new Path2D();
        for (const p of [hub, a, b]) { anchor.moveTo(PIV.x, PIV.y); anchor.quadraticCurveTo((PIV.x + p.x) / 2 - uy * lag * 0.6, (PIV.y + p.y) / 2 + ux * lag * 0.6, p.x, p.y); }
        // the spokes: from the hub down to the foot, and a few up and out to the frame threads
        const K = 10, spokes = [];
        for (let k = 0; k <= K; k++) { const u = k / K, fx = a.x + (b.x - a.x) * u, fy = a.y + (b.y - a.y) * u; spokes.push([fx, fy]); }
        for (const q of [0.28, 0.52]) for (const p of [a, b]) spokes.push([PIV.x + (p.x - PIV.x) * (1 - q * 0.45), PIV.y + (p.y - PIV.y) * (1 - q * 0.45)]);
        const ang = spokes.map(([x, y]) => atan2(y - hub.y, x - hub.x)), order = spokes.map((_, i) => i).sort((i, j) => ang[i] - ang[j]);
        const sp = new Path2D(), cross = new Path2D(), beads = new Path2D(), sheet = new Path2D();
        for (const [x, y] of spokes) { sp.moveTo(hub.x, hub.y); sp.lineTo(x, y); }
        const along = (i, f) => [hub.x + (spokes[i][0] - hub.x) * f, hub.y + (spokes[i][1] - hub.y) * f];
        // the spiral: round the hub, cell by cell between neighbouring spokes, uneven, sagging, a gap here and there
        for (let r = 1; r <= 9; r++) {
          const f = 0.12 + r * 0.095;
          for (let j = 0; j + 1 < order.length; j++) {
            const i1 = order[j], i2 = order[j + 1];
            if (ang[i2] - ang[i1] > 1.2 || hash(r * 13 + j * 5) < 0.06) continue;
            const f1 = f + 0.015 * sin(r * 2.3 + j), f2 = f + 0.015 * sin(r * 2.3 + j + 1), [x1, y1] = along(i1, f1), [x2, y2] = along(i2, f2);
            const sag = 3 + 6 * f + 2 * sin(t * 2.1 + r + j);
            cross.moveTo(x1, y1); cross.quadraticCurveTo((x1 + x2) / 2 + (hub.x - (x1 + x2) / 2) * -0.04, (y1 + y2) / 2 + sag, x2, y2);
            if ((r + j) % 2) { const bx = (x1 + x2) / 2, by = (y1 + y2) / 2 + sag * 0.5; beads.moveTo(bx + 2, by); beads.arc(bx, by, 2, 0, PI * 2); }
          }
        }
        // the foot thickens into a sheet where you stand
        sheet.moveTo(a.x, a.y); for (let k = 0; k <= K; k++) { const [x, y] = along(k, 0.86); sheet.lineTo(x, y); } sheet.lineTo(b.x, b.y); for (let k = N.length - 1; k >= 0; k--) sheet.lineTo(N[k].x, N[k].y); sheet.closePath();
        const shiv = sail.state === 'fray' ? 3 : she.mode !== 'web' ? 1 : 0;
        ctx.save(); if (shiv) ctx.translate(sin(t * 53) * shiv, cos(t * 67) * shiv);
        ctx.fillStyle = 'rgba(200,225,250,0.09)'; ctx.fill(sheet);
        ctx.strokeStyle = 'rgba(200,222,248,0.5)'; ctx.lineWidth = 1.1; ctx.stroke(anchor);
        ctx.strokeStyle = 'rgba(160,195,232,0.5)'; ctx.lineWidth = 1.1; ctx.stroke(cross);
        ctx.fillStyle = 'rgba(220,238,255,0.65)'; ctx.fill(beads);
        glow(ctx, sp, '#cfe4ff', '#ffffff', 0.9, 0.6);
        const hb = new Path2D(); hb.moveTo(hub.x + 7, hub.y); hb.arc(hub.x, hub.y, 7, 0, PI * 2); glow(ctx, hb, '#cfe4ff', '#ffffff', 1, 0.7);
        const dk = new Path2D(); dk.moveTo(a.x, a.y); for (const n of N) dk.lineTo(n.x, n.y);
        glow(ctx, dk, '#e6f2ff', '#ffffff', 2.2, 1);
        // dew on it, catching the first light as it swings
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 9; k++) { const [x, y] = along(k % (K + 1), 0.3 + 0.07 * k), f = 0.5 + 0.5 * sin(t * 4 + k * 1.7); ctx.fillStyle = `rgba(255,236,200,${0.55 * f})`; ctx.beginPath(); ctx.arc(x, y, 2 + 2 * f, 0, PI * 2); ctx.fill(); }
        ctx.globalCompositeOperation = 'source-over';
        ctx.restore();
        // the thread that holds it back, to a snag on the trunk; and the knot, marked
        const tie = new Path2D();
        if (sail.state === 'tied' || sail.state === 'fray') { const q = sail.state === 'fray' ? 1 : min(1, sail.strain), w = sin(t * 47) * 7 * q; tie.moveTo(knot.x, knot.y); tie.quadraticCurveTo((knot.x + 7000) / 2 + w, (knot.y - 1850) / 2 - w, 7000, -1850); glow(ctx, tie, q > 0.4 ? '#ff8a6a' : '#ffd27a', '#ffffff', 1.3, 0.9); }
        else { tie.moveTo(7000, -1850); tie.quadraticCurveTo(7010 + sin(t * 2) * 12, -1760, 7004 + sin(t * 1.3) * 20, -1680); glow(ctx, tie, '#ffd27a', '#ffffff', 1, 0.5); }
        if (knot.alive) {
          const kn = ell(knot.x, knot.y, 9, 9, 6, t * 0.8); ctx.fillStyle = 'rgba(255,190,90,0.4)'; ctx.fill(kn); glow(ctx, kn, '#ffd27a', '#fff6d8', 1.4, 1);
          const k = (t * 0.9) % 1; ctx.strokeStyle = `rgba(255,210,122,${0.7 * (1 - k)})`; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(knot.x, knot.y, 12 + 30 * k, 0, PI * 2); ctx.stroke();
        }
        // the thread she takes to it
        const br = new Path2D(); br.moveTo(BHIGH.x, BHIGH.y); br.quadraticCurveTo((BHIGH.x + PIV.x) / 2, (BHIGH.y + PIV.y) / 2 + 60, PIV.x, PIV.y);
        ctx.strokeStyle = 'rgba(200,222,245,0.4)'; ctx.lineWidth = 1.2; ctx.stroke(br);
      }
      // the beetles
      for (const b of beetles) if (b.x > view.x0 - 60 && b.x < view.x1 + 60) drawBeetle(ctx, b, t);
      // the two of them, and the red thread from her to what she felt
      for (const sp of spiders) {
        if (sp.x < view.x0 - 300 || sp.x > view.x1 + 300 || sp.y < view.y0 - 300 || sp.y > view.y1 + 300) continue;
        const hot = sp.state === 'alert' || sp.state === 'go' || sp.state === 'search' || sp.mode !== 'web';
        if (sp.mode === 'web' && (sp.state === 'alert' || sp.state === 'go')) {
          const th = new Path2D(); th.moveTo(sp.x, sp.y); th.lineTo(sp.target.x, sp.target.y);
          glow(ctx, th, '#ff4a5e', '#ffd0d6', 1, 0.55 + 0.35 * sin(t * 14));
          const k = (t * 1.6) % 1; ctx.strokeStyle = `rgba(255,74,94,${0.8 * (1 - k)})`; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(sp.target.x, sp.target.y, 10 + 44 * k, 0, PI * 2); ctx.stroke();
        }
        if (sp.mode === 'sail' && m && m.state !== 'dead' && m.surf && m.surf.ch === deckCh) { const th = new Path2D(); th.moveTo(sp.x, sp.y); th.lineTo(m.pos.x, m.pos.y); glow(ctx, th, '#ff4a5e', '#ffd0d6', 0.9, 0.3 + 0.5 * sp.s + (sp.warn > 0 ? 0.3 * sin(t * 30) : 0)); }
        drawSpider(ctx, sp, t, hot);
      }
    },

    drawFront(R, G, view) {
      const { ctx } = R, t = R.t;
      drawFloorFront(R, view);
      // mist lying in the ravine
      if (view.x1 > RAV0 && view.x0 < RAV1 && view.y1 > -700) {
        const g = ctx.createLinearGradient(0, -700, 0, RAVY + 10);
        g.addColorStop(0, 'rgba(170,200,225,0)'); g.addColorStop(1, 'rgba(170,200,225,0.34)');
        ctx.fillStyle = g; ctx.fillRect(max(view.x0, RAV0), -700, min(view.x1, RAV1) - max(view.x0, RAV0), 710 + RAVY);
      }
      // the second trunk behind the flower: bark, moss, lichen and a bracket of fungus on the solid
      // stone of the world's end (it was a flat dark slab filling the right of the screen at the goal)
      if (view.x1 > 10090 && view.y0 < -1440 && view.y1 > -2320) {
        const X0 = 10092, X1 = min(view.x1, 10400), Y0 = max(view.y0, -2300), Y1 = min(view.y1, -1448);
        const bark = new Path2D();
        for (let x = X0 + 16, k = 0; x < X1; x += 30, k++) for (let y = floor(Y0 / 170) * 170; y < Y1; y += 170) {
          const o = hash(k * 7.1 + y * 0.013) * 120, ya = max(Y0, y + o - 60), yb = min(Y1, y + o + 70);
          if (yb <= ya) continue;
          bark.moveTo(x + sin(ya * 0.02 + k) * 5, ya); bark.quadraticCurveTo(x + 7 * sin(k * 2.3), (ya + yb) / 2, x + sin(yb * 0.02 + k) * 5, yb);
        }
        ctx.strokeStyle = 'rgba(120,175,200,0.2)'; ctx.lineWidth = 2.2; ctx.stroke(bark);
        const edge = new Path2D(); edge.moveTo(X0, Y1); edge.lineTo(X0, Y0);
        glow(ctx, edge, '#4f7f96', '#cfe8f4', 1.3, 0.5);
        // moss in tufts up its edge, lichen in pale rosettes, two shelves of fungus
        const moss = new Path2D();
        for (let y = -1470; y > -2290; y -= 23) { if (y < Y0 - 20 || y > Y1 + 20 || hash(y * 0.7) < 0.35) continue; const l = 8 + 10 * hash(y); moss.moveTo(X0, y); moss.lineTo(X0 + l * 0.6 + sin(t * 1.2 + y) * 1.5, y - l); moss.moveTo(X0 + 2, y + 6); moss.lineTo(X0 + l, y - 2); }
        ctx.strokeStyle = 'rgba(90,220,160,0.55)'; ctx.lineWidth = 1.3; ctx.stroke(moss);
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 16; i++) { const x = X0 + 24 + hash(i * 3.7) * 260, y = -1500 - hash(i * 5.3) * 760; if (x > X1 + 10 || y < Y0 - 10 || y > Y1 + 10) continue; const r = 3 + 4 * hash(i); ctx.fillStyle = `rgba(150,240,210,${0.18 + 0.1 * sin(t * 1.3 + i)})`; ctx.beginPath(); ctx.arc(x, y, r, 0, PI * 2); ctx.fill(); }
        ctx.globalCompositeOperation = 'source-over';
        for (const [fy, fw] of [[-1720, 46], [-1990, 34]]) {
          if (fy < Y0 - 30 || fy > Y1 + 30) continue;
          const sh = new Path2D(); sh.moveTo(X0, fy); sh.quadraticCurveTo(X0 - fw * 1.1, fy - fw * 0.5, X0 - fw, fy + 6); sh.lineTo(X0, fy + 12); sh.closePath();
          ctx.fillStyle = '#16120c'; ctx.fill(sh); glow(ctx, sh, '#e0b070', '#fff0d0', 1.1, 0.8);
        }
      }
      // the tremor: a thread across the top of the screen, shaking as the web does, and the mark
      if (hudA > 0.02 && !G.ending) {
        const m = G.mantis, W = world.webs.find(w => m.pos.x > w.box[0] - 120 && m.pos.x < w.box[2] + 60) || WEB2;
        const sp = W === WEB1 ? little : she, tr = min(1, W.tremor), hot = sp.state === 'alert' || sp.state === 'go' || sp.state === 'search';
        // (in the HUD's own corner, under the prey count: the top centre is the race's clock)
        const d = R.dpr, w = 84 * d, x0 = 104 * d, y = 46 * d;
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = hudA;
        const th = new Path2D(); th.moveTo(x0, y);
        for (let i = 1; i <= 24; i++) { const u = i / 24; th.lineTo(x0 + w * u, y + sin(u * 18 + t * 38) * (hot ? 3.5 : tr * 4) * d * sin(PI * u)); }
        const col = hot ? '#ff4a5e' : tr > 0.7 ? '#ffb070' : '#cfe4ff';
        glow(ctx, th, col, '#ffffff', 1.1 * d, 0.9);
        ctx.fillStyle = col; ctx.fillRect(x0, y + 6 * d, w * (hot ? 1 : tr), 2.5 * d);
        ctx.strokeStyle = 'rgba(210,228,250,0.6)'; ctx.lineWidth = 1 * d; ctx.strokeRect(x0, y + 5 * d, w, 4.5 * d);
        // the mark, and who answers it
        const gx = x0 + w + 12 * d, gyy = y + 3 * d; ctx.strokeStyle = col; ctx.lineWidth = 1.3 * d; ctx.beginPath();
        for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { ctx.moveTo(gx, gyy); ctx.lineTo(gx + s * 7 * d, gyy + (i - 1.5) * 3.4 * d - 2 * d); ctx.lineTo(gx + s * 10 * d, gyy + (i - 1.5) * 5 * d + 2 * d); }
        ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(gx, gyy, 3.4 * d, 0, PI * 2); ctx.fill();
        ctx.restore();
      }
    },
  };
  return world;
}

/* ---------------------------------------------------------------- drawing, apart from the world */
// The static silk as paths, made once: per web, its decoration (the fine wheel and spiral
// nobody stands on), the sticky threads and their beads, the dry threads, the dew.
function buildPaths(silks, webs) {
  const groups = [null, ...webs].map(web => ({ web, decor: null, dry: new Path2D(), sticky: new Path2D(), beads: new Path2D(), dew: new Path2D(), sheet: null, sheetFill: null, pts: [], bb: [1e9, 1e9, -1e9, -1e9] }));
  const grow = (g, x, y) => { g.bb[0] = min(g.bb[0], x - 30); g.bb[1] = min(g.bb[1], y - 30); g.bb[2] = max(g.bb[2], x + 30); g.bb[3] = max(g.bb[3], y + 30); };
  for (const ch of silks) {
    const s = ch.silk, g = groups.find(q => q.web === s.web), p = ch.poly;
    if (s.wood) continue;
    for (const [x, y] of p) grow(g, x, y);
    if (s.sheet) {
      g.sheet = new Path2D(); g.sheetFill = new Path2D(); g.guys = new Path2D();
      const a = p[0], b = p[p.length - 1];
      g.sheet.moveTo(a[0], a[1]); for (const [x, y] of p) g.sheet.lineTo(x, y);
      // a hammock of it: the sheet you land on, a funnel of fine web under it, guy threads to the litter and up
      g.sheetFill.moveTo(a[0], a[1]); for (const [x, y] of p) g.sheetFill.lineTo(x, y); g.sheetFill.lineTo((a[0] + b[0]) / 2 + 30, b[1] + 46); g.sheetFill.lineTo((a[0] + b[0]) / 2 - 30, a[1] + 46); g.sheetFill.closePath();
      for (let k = 1; k < 9; k++) { const x = a[0] + (b[0] - a[0]) * k / 9; g.guys.moveTo(x, a[1] + 12); g.guys.lineTo((a[0] + b[0]) / 2 + (k - 4.5) * 8, a[1] + 46); }
      for (const [x, y, tx, ty] of [[a[0], a[1], a[0] - 70, a[1] + 84], [b[0], b[1], b[0] + 60, b[1] + 44], [a[0], a[1], a[0] - 110, a[1] - 150], [b[0], b[1], b[0] + 90, b[1] - 170], [(a[0] + b[0]) / 2, a[1] + 46, (a[0] + b[0]) / 2, a[1] + 100]]) { g.guys.moveTo(x, y); g.guys.lineTo(tx, ty); }
      continue;
    }
    const path = s.sticky ? g.sticky : g.dry;
    path.moveTo(p[0][0], p[0][1]); for (const [x, y] of p) path.lineTo(x, y);
    // beads along a sticky thread; a dewdrop here and there on a dry one
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1], L = hypot(bx - ax, by - ay), stepL = s.sticky ? 17 : 120;
      for (let d = stepL * 0.5; d < L; d += stepL) {
        const x = ax + (bx - ax) * d / L, y = ay + (by - ay) * d / L;
        if (s.sticky) { g.beads.moveTo(x + 2.6, y + 2); g.beads.arc(x, y + 2, 2.6, 0, PI * 2); }
        else if (hash(x * 0.37 + y) < 0.6) { g.dew.moveTo(x + 2.4, y + 4); g.dew.arc(x, y + 4, 2.4, 0, PI * 2); g.pts.push([x, y + 4]); }
      }
    }
  }
  // the first web: a half wheel round its hub
  const fine = (g, hub, rx, ry, n, a0, a1, rings) => {
    g.decor = g.decor || new Path2D();
    const at = (f, k) => { const a = a0 + (a1 - a0) * k / n; return [hub.x + f * rx * cos(a), hub.y + f * ry * sin(a)]; };
    for (let k = 0; k <= n; k++) { const [x, y] = at(1, k); g.decor.moveTo(hub.x, hub.y); g.decor.lineTo(x, y); grow(g, x, y); }
    for (const f of rings) for (let k = 0; k <= n; k++) {
      const [x, y] = at(f + 0.012 * sin(k * 2.1 + f * 30), k);
      k ? g.decor.lineTo(x, y) : g.decor.moveTo(x, y);
      if (hash(k * 5.3 + f * 91) < 0.34) { g.dew.moveTo(x + 2, y); g.dew.arc(x, y, 2, 0, PI * 2); g.pts.push([x, y]); }
    }
  };
  fine(groups[1], HUB1, 700, 420, 18, PI * 0.96, PI * 2.06, [0.18, 0.3, 0.42, 0.54, 0.66, 0.78, 0.9]);
  fine(groups[2], HUB, RX, RY, SPOKES, 0, PI * 2, [0.1, 0.16, 0.22, 0.28, 0.34, 0.4, 0.46, 0.52, 0.58, 0.64, 0.7, 0.76, 0.82, 0.88, 0.94, 1]);
  return groups;
}

// the stars the dew makes: where each is on the great web, how bright; the fifth is ringed
const STARS = [[0.82, 3.6, 1], [0.64, 3.95, 0.7], [0.52, 4.3, 0.8], [0.7, 4.75, 1], [0.46, 5.2, 1.2], [0.76, 5.55, 0.8], [0.9, 5.95, 0.9], [0.58, 0.35, 0.7], [0.4, 0.9, 0.9], [0.72, 1.25, 1], [0.88, 1.9, 0.6], [0.5, 2.4, 0.9], [0.7, 2.9, 0.8], [0.28, 3.3, 0.7], [0.3, 5.9, 0.6]];
const LINES = [[0, 1], [1, 2], [2, 3], [2, 4], [4, 5], [5, 6], [4, 14], [14, 7], [7, 8], [8, 9], [9, 10], [8, 11], [11, 12], [11, 13], [13, 1]];
function drawStars(ctx, t, vista, z) {
  const P = STARS.map(([f, a]) => [HUB.x + f * RX * cos(a), HUB.y + f * RY * sin(a)]);
  ctx.globalCompositeOperation = 'lighter';
  if (vista > 0.02) {
    const ln = new Path2D(); for (const [a, b] of LINES) { ln.moveTo(P[a][0], P[a][1]); ln.lineTo(P[b][0], P[b][1]); }
    ctx.strokeStyle = `rgba(255,236,190,${0.5 * vista})`; ctx.lineWidth = 1.2 / z; ctx.stroke(ln);
  }
  for (let i = 0; i < P.length; i++) {
    const [x, y] = P[i], b = STARS[i][2], tw = 0.75 + 0.25 * sin(t * 2.3 + i * 1.7), r = (3.2 + 1.6 * b) * (1 + vista * (0.7 / z - 1) * 0.9);
    ctx.fillStyle = `rgba(255,244,214,${0.8 * tw})`; ctx.beginPath(); ctx.arc(x, y, r * (0.8 + 0.3 * b), 0, PI * 2); ctx.fill();
    const s = new Path2D(); s.moveTo(x - r * 2.6, y); s.lineTo(x + r * 2.6, y); s.moveTo(x, y - r * 2.6); s.lineTo(x, y + r * 2.6);
    ctx.strokeStyle = `rgba(255,244,214,${0.5 * tw})`; ctx.lineWidth = max(1, 0.9 / z * vista + 1 - vista); ctx.stroke(s);
  }
  // the one that is ringed
  const [rx, ry] = P[4], rr = (15 + 2 * sin(t * 1.5)) * (1 + vista * (0.7 / z - 1) * 0.9);
  ctx.strokeStyle = `rgba(255,122,224,${0.55 + 0.4 * vista})`; ctx.lineWidth = max(1.4, 1.6 / z * vista); ctx.beginPath(); ctx.arc(rx, ry, rr, 0, PI * 2); ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
}

function drawSpider(ctx, sp, t, hot) {
  const s = sp.size, hd = sp.heading, cx = cos(hd), cy = sin(hd);
  const legs = new Path2D();
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? -1 : 1, j = i % 4;
    const base = hd + side * (0.5 + j * 0.66), ph = sp.walk * 0.07 + (j % 2 ? PI : 0) + (side > 0 ? PI / 2 : 0);
    const a = base + sin(ph) * 0.17 + sin(t * 1.1 + i) * 0.02, len = s * (2.5 + (j === 0 || j === 3 ? 0.5 : 0));
    const hx = sp.x + cos(base) * s * 0.42, hy = sp.y + sin(base) * s * 0.42;
    const ka = a - side * 0.55 * (j < 2 ? 1 : -1);
    legs.moveTo(hx, hy); legs.lineTo(hx + cos(ka) * len * 0.5, hy + sin(ka) * len * 0.5 - s * 0.22); legs.lineTo(sp.x + cos(a) * len, sp.y + sin(a) * len);
  }
  const edge = hot ? '#ff5a6e' : '#b7a6ff', core = hot ? '#ffe0e4' : '#f0eaff';
  glow(ctx, legs, edge, core, max(1, s * 0.045), 0.9);
  const ab = ell(sp.x - cx * s * 0.78, sp.y - cy * s * 0.78, s * 0.86, s * 0.66, 8, hd), th = ell(sp.x + cx * s * 0.22, sp.y + cy * s * 0.22, s * 0.46, s * 0.4, 6, hd);
  ctx.fillStyle = '#0c0812'; ctx.fill(ab); ctx.fill(th);
  // the mark on her back
  const mk = new Path2D(); const mx = sp.x - cx * s * 0.78, my = sp.y - cy * s * 0.78, nx = -cy, ny = cx;
  mk.moveTo(mx + cx * s * 0.5, my + cy * s * 0.5); mk.lineTo(mx + nx * s * 0.22, my + ny * s * 0.22); mk.lineTo(mx - cx * s * 0.5, my - cy * s * 0.5); mk.lineTo(mx - nx * s * 0.22, my - ny * s * 0.22); mk.closePath();
  ctx.fillStyle = hot ? 'rgba(255,74,94,0.5)' : 'rgba(160,130,255,0.3)'; ctx.fill(mk);
  glow(ctx, ab, edge, core, max(1, s * 0.04), 1); glow(ctx, th, edge, core, max(1, s * 0.035), 1);
  ctx.fillStyle = hot ? '#ff3a4e' : '#e6ff4a';
  for (const o of [-0.16, 0.16]) { ctx.beginPath(); ctx.arc(sp.x + cx * s * 0.5 - cy * s * o, sp.y + cy * s * 0.5 + cx * s * o, max(1.6, s * 0.07), 0, PI * 2); ctx.fill(); }
}

// prey stuck in her web, struggling: a moth or a dragonfly, threads round it
function drawStuck(ctx, b, t) {
  const k = b.stuck.k, f = sin(t * 26 + k * 2) * 0.5 + 0.5, warm = b.type === 'dragonfly';
  const th = new Path2D(); th.moveTo(-26, -10); th.lineTo(26, 8); th.moveTo(-20, 14); th.lineTo(22, -12);
  ctx.strokeStyle = 'rgba(220,235,255,0.5)'; ctx.lineWidth = 1; ctx.stroke(th);
  const w = new Path2D();
  if (warm) { for (const s of [-1, 1]) { w.moveTo(0, 0); w.lineTo(s * 30, -6 - 6 * f); w.lineTo(s * 34, 2); w.closePath(); } }
  else for (const s of [-1, 1]) { w.moveTo(0, -2); w.quadraticCurveTo(s * 20, -16 - 6 * f, s * 22, 4); w.quadraticCurveTo(s * 10, 8, 0, 2); }
  ctx.fillStyle = warm ? 'rgba(120,220,255,0.3)' : 'rgba(255,200,120,0.35)'; ctx.fill(w);
  glow(ctx, w, warm ? '#7ae0ff' : '#ffc070', '#ffffff', 1, 0.9);
  const body = ell(0, 0, warm ? 4 : 5, warm ? 14 : 9, 6, 0); ctx.fillStyle = '#20140a'; ctx.fill(body); glow(ctx, body, warm ? '#7ae0ff' : '#ffc070', '#fff', 0.9, 0.9);
}

function drawBeetle(ctx, b, t) {
  const x = b.x, y = b.y, d = b.dir;
  const shell = poly([[x - 26, y - 4], [x - 20, y - 24], [x - 2, y - 32], [x + 16, y - 24], [x + 24, y - 6]].map(([px, py]) => [x + (px - x) * d, py]));
  ctx.fillStyle = '#140c06'; ctx.fill(shell); glow(ctx, shell, '#ffb45a', '#fff0d0', 1.1, 0.9);
  const jaw = new Path2D(), k = 0.5 + 0.5 * sin(t * 6 + x * 0.05);
  jaw.moveTo(x + d * 22, y - 12); jaw.lineTo(x + d * 40, y - 22 - 5 * k); jaw.lineTo(x + d * 48, y - 14); jaw.moveTo(x + d * 22, y - 8); jaw.lineTo(x + d * 40, y - 2 + 5 * k); jaw.lineTo(x + d * 48, y - 10);
  glow(ctx, jaw, '#ff5a4a', '#ffe0d0', 1.2, 0.7 + 0.3 * k);
  const legs = new Path2D(); for (let i = 0; i < 3; i++) { const lx = x - 14 + i * 14, sw = sin(t * 9 + i * 2 + x * 0.1) * 4; legs.moveTo(lx, y - 6); legs.lineTo(lx + sw, y + 1); }
  ctx.strokeStyle = '#ffb45a'; ctx.lineWidth = 1.3; ctx.stroke(legs);
}

// The other mantis: small, far, standing by a flower on a branch behind everything. When
// you come near it turns its head toward you, steps into the flower, and the flower closes.
function drawOther(ctx, o, t) {
  const u = o.t0 < 0 ? 0 : t - o.t0, x = o.x, y = o.y;
  // the far branch it stands on
  const br = poly([[x - 330, y + 40], [x + 150, y + 4], [x + 170, y + 12], [x - 330, y + 64]]);
  ctx.fillStyle = '#0b1820'; ctx.fill(br); ctx.strokeStyle = 'rgba(120,170,195,0.3)'; ctx.lineWidth = 1.2; ctx.stroke(br);
  // the flower: open, then closing behind it
  const open = 1 - ss(2.7, 3.9, u), fx = x + 86, fy = y - 46;
  const st = new Path2D(); st.moveTo(fx, y + 8); st.quadraticCurveTo(fx - 8, y - 20, fx, fy);
  ctx.strokeStyle = 'rgba(110,200,170,0.5)'; ctx.lineWidth = 1.6; ctx.stroke(st);
  ctx.globalCompositeOperation = 'lighter';
  if (open > 0.02) { ctx.fillStyle = `rgba(255,150,225,${0.16 * open})`; ctx.beginPath(); ctx.arc(fx, fy, 44, 0, PI * 2); ctx.fill(); }
  const pet = new Path2D();
  for (let k = 0; k < 6; k++) { const a = -PI / 2 + (k - 2.5) * 0.5 * (0.25 + 0.75 * open), r = 26 + 10 * open; pet.moveTo(fx, fy); pet.quadraticCurveTo(fx + cos(a - 0.3) * r * 0.7, fy + sin(a - 0.3) * r * 0.7, fx + cos(a) * r, fy + sin(a) * r); pet.quadraticCurveTo(fx + cos(a + 0.3) * r * 0.7, fy + sin(a + 0.3) * r * 0.7, fx, fy); }
  ctx.strokeStyle = `rgba(255,140,220,${0.45 + 0.4 * open})`; ctx.lineWidth = 1.3; ctx.stroke(pet);
  ctx.globalCompositeOperation = 'source-over';
  // the mantis: upright, arms folded; it looks, then goes
  const go = ss(1.3, 2.7, u);
  leaver(ctx, x - 8 + go * 90, y + 6 - go * 30, 0.8 * (1 - 0.6 * go), 1 - 2 * ss(0.1, 0.6, u) + 2 * ss(1.1, 1.5, u), go * go);
}

// her larder: what she has wrapped and hung, and among them a small saucer
function drawLarder(ctx, t) {
  const hang = new Path2D();
  for (const [x, y, w, h, sw] of [[4470, -1640, 15, 34, 0.5], [4515, -1612, 20, 46, 1.4], [4610, -1630, 13, 30, 2.2], [4660, -1600, 17, 40, 3.1]]) {
    const dx = sin(t * 0.8 + sw) * 3;
    hang.moveTo(x, y - h - 40); hang.lineTo(x + dx, y - h);
    const c = ell(x + dx, y, w, h, 7, 0.2);
    ctx.fillStyle = 'rgba(190,210,235,0.2)'; ctx.fill(c); glow(ctx, c, '#aecbe8', '#ffffff', 0.9, 0.6);
    const wrap = new Path2D(); for (let k = -2; k <= 2; k++) { wrap.moveTo(x + dx - w, y + k * h * 0.3 - 4); wrap.lineTo(x + dx + w, y + k * h * 0.3 + 4); }
    ctx.strokeStyle = 'rgba(210,228,250,0.35)'; ctx.lineWidth = 1; ctx.stroke(wrap);
  }
  // the saucer: wrapped like the rest, but its rim shows, and it is lit from inside
  const sx = 4565 + sin(t * 0.8 + 4) * 3, sy = -1595, k = 0.6 + 0.4 * sin(t * 2.4);
  hang.moveTo(4565, sy - 70); hang.lineTo(sx, sy - 16);
  ctx.strokeStyle = 'rgba(210,228,250,0.5)'; ctx.lineWidth = 1.1; ctx.stroke(hang);
  const disc = ell(sx, sy, 34, 9, 10, 0), dome = new Path2D(); dome.moveTo(sx - 15, sy - 6); dome.quadraticCurveTo(sx, sy - 26, sx + 15, sy - 6);
  ctx.fillStyle = 'rgba(120,255,235,0.14)'; ctx.fill(disc);
  glow(ctx, disc, '#6affea', '#eafffb', 1.2, 0.5 + 0.5 * k); glow(ctx, dome, '#6affea', '#eafffb', 1, 0.4 + 0.4 * k);
  const wrap = new Path2D(); for (let q = -2; q <= 2; q++) { wrap.moveTo(sx + q * 13 - 5, sy - 20); wrap.lineTo(sx + q * 13 + 5, sy + 12); }
  ctx.strokeStyle = 'rgba(210,228,250,0.4)'; ctx.lineWidth = 1; ctx.stroke(wrap);
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(110,255,235,${0.1 * k})`; ctx.beginPath(); ctx.arc(sx, sy, 60, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
}

export default {
  id: 'web', name: 'THE WEB',
  par: 67,                       // tools/worlds/web.mjs webrun: 42.6 s from the first log, about 24 for the floor before it (the naive player: ~50 s, knocked off twice)
  calm: 'web',
  ambience: 'meadow',
  // dawn in a forest: slate and blue-grey mist, silver silk, cool green, one warm light low down
  theme: {
    sky: [[0, '#050a14'], [0.38, '#0f1e36'], [0.68, '#27425c'], [0.88, '#6c8592'], [1, '#c4c2b0']],
    body: null, stars: false, clouds: false, particles: 'fluff', layerVPar: 0.2,
    layerCol: ['#1a2c40', '#122232', '#0a1722'], layerEdge: ['rgba(190,220,255,0.08)', 'rgba(190,220,255,0.13)', 'rgba(170,235,215,0.2)'], haze: '70,96,120',
    layerGlow: 'rgba(215,235,255,',
    stemFill: '#0a1418', stemEdge: '#6fb39a', stemCore: '#e0fff2',
    leafFill: '#06201c', leafEdge: '#3fe0a8', leafCore: '#d8fff0', vein: 'rgba(63,224,168,0.35)',
    bladeEdge: '#7fe08a', bladeCore: '#e8ffe0', vineEdge: '#d4e6ff',
    padFill: '#0c3a2a', padEdge: '#6affc0', padCore: '#e0fff0',
    capFill: '#101c2a', capEdge: '#d4e6ff', capCore: '#ffffff', capSpot: 'rgba(220,240,255,0.5)',
    ground: 'rock', groundFill: '#070d10', groundEdge: '#58b890', groundCore: '#dcfff0', tuft: 'rgba(90,220,160,0.4)',
    water: 'rgba(8,20,34,0.92)', waterEdge: '#7fb8e0', waterCore: '#e0f2ff', glint: '190,225,255',
    facet: 'rgba(111,179,154,0.2)', cattail: '#3a2a1e', cattailEdge: '#d8b890',
    banner: '#d4e6ff', island: '#0a1418', islandEdge: 'rgba(120,190,170,0.4)',
  },
  air: { mist: '170,200,228', mistA: 0.085, rays: '255,236,200', raysA: 0.05, lantern: '232,244,255' },
  bloom: ['#eaf4ff', '#9fe8d0', '#ffd9a0'],
  // far off: the trunks of a forest too big to see the top of, webs strung between them
  // with the dew on them, toadstools and ferns at their feet, and grass as tall as trees
  layerItem(L, rnd, x) {
    const r = rnd();
    if (L === 0) {
      if (r < 0.13) return { kind: 'gtrunk', x, w: 110 + rnd() * 130, b: 500 + rnd() * 900, ph: rnd() * 6 };
      if (r < 0.2) return { kind: 'fweb', x, y: -500 - rnd() * 1500, r: 130 + rnd() * 150, ph: rnd() * 6 };
      return { kind: 'gap', x };
    }
    if (L === 1) {
      if (r < 0.1) return { kind: 'gtrunk', x, w: 60 + rnd() * 70, b: 300 + rnd() * 800, ph: rnd() * 6 };
      if (r < 0.19) return { kind: 'fweb', x, y: -300 - rnd() * 1300, r: 80 + rnd() * 100, ph: rnd() * 6 };
      if (r < 0.27) return { kind: 'mush', x, h: 70 + rnd() * 110, w: 5 + rnd() * 4, cw: 30 + rnd() * 40, lean: (rnd() - 0.5) * 0.3, ph: rnd() * 6 };
      if (r < 0.45) return { kind: 'treefern', x, h: 170 + rnd() * 200, w: 5 + rnd() * 3, lean: (rnd() - 0.5) * 0.35, n: 7, fl: 60 + rnd() * 40, ph: rnd() * 6 };
      return { kind: 'gap', x };
    }
    // (no toadstools on the nearest band: their dark caps came up over the threads you walk, and the mantis)
    if (r < 0.2) return { kind: 'fweb', x, y: -200 - rnd() * 900, r: 50 + rnd() * 60, ph: rnd() * 6 };
    if (r < 0.6) return null;   // grass, by the engine: here it is as tall as a tree
    return { kind: 'gap', x };
  },
  layerPath(fill, edge, glowP, it, x) {
    if (it.kind === 'gap') return true;
    if (it.kind === 'gtrunk') {
      const w = it.w / 2;
      fill.moveTo(x - w * 1.7, 40); fill.lineTo(x - w * 1.1, -90); fill.lineTo(x - w, -260); fill.lineTo(x - w, -5200); fill.lineTo(x + w, -5200); fill.lineTo(x + w, -260); fill.lineTo(x + w * 1.1, -90); fill.lineTo(x + w * 1.7, 40); fill.closePath();
      edge.moveTo(x - w * 1.7, 40); edge.lineTo(x - w * 1.1, -90); edge.lineTo(x - w, -260); edge.lineTo(x - w, -3600);
      // a broken branch stub, and a bracket of fungus
      const s = it.ph > 3 ? 1 : -1, by = -it.b;
      fill.moveTo(x + s * w, by); fill.lineTo(x + s * (w + 150), by - 60); fill.lineTo(x + s * (w + 160), by - 44); fill.lineTo(x + s * w, by + 40); fill.closePath();
      edge.moveTo(x + s * w, by); edge.lineTo(x + s * (w + 150), by - 60);
      fill.moveTo(x - s * w, by - 420); fill.lineTo(x - s * (w + 70), by - 412); fill.lineTo(x - s * w, by - 384); fill.closePath();
      return true;
    }
    if (it.kind === 'fweb') {
      const n = 9, r = it.r, y = it.y;
      for (let k = 0; k < n; k++) { const a = it.ph + k * 2 * PI / n; edge.moveTo(x, y); edge.lineTo(x + cos(a) * r, y + sin(a) * r * 0.8); }
      for (const f of [0.35, 0.62, 0.9]) for (let k = 0; k <= n; k++) { const a = it.ph + k * 2 * PI / n, px = x + cos(a) * r * f, py = y + sin(a) * r * f * 0.8; k ? edge.lineTo(px, py) : edge.moveTo(px, py); if ((k + floor(f * 10)) % 3 === 0) { glowP.moveTo(px + 2.2, py); glowP.arc(px, py, 2.2, 0, PI * 2); } }
      // its anchor threads, off to trunks out of sight
      edge.moveTo(x - r, y); edge.lineTo(x - r * 2.6, y - r * 0.9); edge.moveTo(x + r, y); edge.lineTo(x + r * 2.4, y - r * 1.1);
      return true;
    }
    return false;
  },
  /* E minor, all three: a change of light, not of piece.
       web     the calm: sparse, plucked, a bell far off, long silences in a long echo
       hunt    she is coming: a low pulse and a tick, nothing else moving
       swing   the sail is loose: E lydian, a rush upward, in on a crash */
  moods: {
    web: { bpm: 62, steps: 16, root: 64, mode: 'minor', prog: [0, 0, 5, 0, 3, 0, 6, 0],
      lead: { inst: 'pluck', oct: 1, rhythm: 'x.........x.....', vol: 0.44 },
      bass: { inst: 'tri', pat: 'R...............', vol: 0.42 },
      comp: { inst: 'bell', kind: 'arp', pat: '......x.......x.', vol: 0.09, oct: 2 },
      pad: { inst: 'pad', vol: 0.07, dark: true },
      drums: {}, echo: 0.6 },
    hunt: { bpm: 96, steps: 16, root: 64, mode: 'minor', prog: [0, 0, 1, 0, 0, 0, 5, 4],
      lead: { inst: 'pulse12', oct: 1, rhythm: 'x...............', vol: 0.16 },
      bass: { inst: 'bass', pat: 'R..R....R..R..5.', vol: 0.6 },
      pad: { inst: 'pad', vol: 0.1, dark: true },
      drums: { hat: 'x...x...x...x...', tom: '..............x.' }, echo: 0.3 },
    swing: { bpm: 138, steps: 16, root: 64, mode: 'lydian', prog: [0, 1, 4, 5, 0, 1, 4, 6], enter: 'crash',
      lead: { inst: 'flute', oct: 1, rhythm: 'x.x.x.xxx.x.x.x.', vol: 0.44 },
      bass: { inst: 'bass', pat: 'R.R.5.R.R.R.5.O.', vol: 0.5 },
      comp: { inst: 'pluck', kind: 'arp', pat: 'xxxxxxxxxxxxxxxx', vol: 0.16 },
      pad: { inst: 'choir', vol: 0.14 },
      drums: { kick: 'x...x...x...x...', shaker: 'x.x.x.x.x.x.x.x.', tom: '............x.xx' }, echo: 0.3 },
  },
  sections: [['the ring', -7800, -6240], ['the hollow log', -6240, -4300, [-6230, -40]], ['the trapdoors', -4300, -2600, [-4290, -40]], ['the gossamer', -2600, 80, [-2590, -90]], ['the log and the first threads', 80, 1480], ['the first web', 1480, 4040, [1490, -340]], ['the great web', 4040, 6600, [4050, -940]], ['first sun', 9300, 9900, [9310, -1150]]],
  build,
};
