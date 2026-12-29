/*
 * The Nile. World 8: Egypt, the flood. Gold dusk over the river, sandstone, palms, reed
 * boats, an unfinished obelisk. Built on the map by height: the river is cut 440 below its
 * banks, the quarry steps 660 up from the far one, the obelisk stands 800 over that.
 *
 * THE RULE: THE FLOOD. The water rises 420 and falls again on a 20-second beat (floodAt).
 * A stela on each bank shows it. What floats goes with it: lily pads, reed boats, a stone
 * barge, a crocodile's back. Where the bed comes up to meet them they ground (a boat lies
 * on a sandbar at low water and floats off it as the river comes back). Low water opens
 * the sandbars and a door; high water lifts you to the bank, the landing stage, the ledge.
 *
 *   0  the road          x -8,650 to 0, out of the desert: dunes, sphinxes, a drowned court (nile-road.js)
 *   1  the bank          the stela, a quay, a reed boat beside it going up and down
 *   2  the crossing      the far quay is sheer: what floats brings you up to its top only at
 *                        high water. LOW the sandbars, when the river is down; MIDDLE boats and pads
 *                        at any water; HIGH the ibises, in two flights with the stage between.
 *                        A landing stage on piles stands in the middle (dry at any water):
 *                        its kiosk's roof is the first secret. One of the logs is not a log
 *   3  the quarry        a basin cut into the bank and the benches of the quarry behind it.
 *                        Wait for the flood (on the barge, from low water, is the slow way)
 *                        and cross on it to the first bench; or the ibises over the basin
 *                        with the flood; or the shaduf: stand on its weight and it
 *                        throws you up to the beam when its bucket drops (only with the river
 *                        up: a dry bucket does not drop). At the basin's
 *                        foot, under the flood line: a tomb's door
 *   4  the obelisk       it lies on its sledge, 1,100 long, a ramp of earth up to its foot, its tip out
 *                        over the canal. Knock out the wedge (or walk on up onto it and the
 *                        overseer does) and the gangs haul: over 9.5 seconds it pivots about its
 *                        foot into the pit, from lying to standing. Run its length as it steepens
 *                        (its far end will not let you off); from its gilded top the north wind
 *                        throws you to the pylon. A fall into the canal or the pit: it is lowered
 *                        again and you go again
 *   5  the roof garden   from its tip, 1,900 up from the river bed, on the wind past the flag
 *                        masts to the pylon's two towers and the temple's roof: the flower,
 *                        between two seated statues with a mantis's head
 *
 * What it says: on the pylon's flank the gods stand in a row, and one has a mantis's head.
 * In the tomb the sarcophagus is empty and its lid lies on the floor, pushed off from
 * within. Far off, at the start, another mantis leaves through a flower.
 */
import { makeStem, makePalm, makeBlade, makeBough, hangVine, makeGround, makePad } from '../plants.js';
import { makeBug } from '../bugs.js';
import { makeMover } from '../traps.js';
import { glow, poly, ell, drawKeyLine } from '../draw.js';   // used only inside functions (a cycle: never at load)
import { drawOther as leaver } from '../figure.js';
import { buildRoad, drawRoadBack, drawRoadMid, drawRoadFront, ROAD, ROAD0 } from './nile-road.js';

const { sin, cos, PI, min, max, abs, hypot, floor, ceil, round } = Math;
const ss = u => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };

// the river: high water just under the banks, low water 420 below; one beat is 20 seconds:
// 3.6 s low, 6.4 s rising, 3.6 s high, 6.4 s falling (it was 24: the barge and the tomb kept
// you standing). It opens a third of the way up. Its phase (T0): the river is high as you set out and
// falling by the time anyone walking reaches the far quay; whoever runs the ibises gets over on it,
// whoever does not rides the next one up, or swims
// Everything below is written with the BANK at height 0 (y down: the river's bed is at +440,
// the quarry's top at -660) and set down in the world OFF higher, so that low water is at
// the engine's own zero (its mist lies on it, the map shows down to it)
const OFF = -420;
export const NILE = { HI: 24 + OFF, LOW: 444 + OFF, PERIOD: 20, T0: 11, OFF };
const HI = NILE.HI, LOW = NILE.LOW, RISE = LOW - HI;
export function floodAt(t) {
  const p = (((t + NILE.T0) / NILE.PERIOD) % 1 + 1) % 1;
  return p < 0.18 ? 0 : p < 0.5 ? ss((p - 0.18) / 0.32) : p < 0.68 ? 1 : 1 - ss((p - 0.68) / 0.32);
}

const GOLD = '#ffc45a', GOLDC = '#fff4d6', STONE = '#2a1a0c', WOOD = '#33230f', DIM = 'rgba(255,200,120,0.45)';
const line = (p, x0, y0, x1, y1) => { p.moveTo(x0, y0); p.lineTo(x1, y1); };

function build() {
  const plants = [], bugs = [];
  const add = p => (plants.push(p), p);
  let T = 0, F = floodAt(0), L = LOW - RISE * F, dir = 1;

  // ------------------------------------------------------------- stone, sand and water
  const paved = p => Object.assign(p, { paved: true });
  const ledge = (x0, x1, y, d = 40) => Object.assign([[x0, y + 4], [x0 + 8, y], [x1 - 8, y], [x1, y + 4]], { under: d, block: true, paved: true, low: true });
  const wallL = (x, yb, yt) => Object.assign([[x, yb], [x, yt]], { slick: true });   // a face that looks left
  const wallR = (x, yt, yb) => Object.assign([[x, yt], [x, yb]], { slick: true });   // and one that looks right
  // a sandbar: its top a little over low water, its ends going down under it
  const sand = (x0, x1, k) => Object.assign([[x0 - 44, 500], [x0 - 14, 450], [x0 + 30, 432], [(x0 * 2 + x1) / 3, 429 + k], [(x0 + x1 * 2) / 3, 432 - k], [x1 - 30, 432], [x1 + 14, 450], [x1 + 44, 500]], { low: true, paved: true });
  const flight = (pts, x0, y0, steps, tread, rise) => { for (let i = 0; i < steps; i++) pts.push([x0 + tread * i, y0 - rise * i], [x0 + tread * i, y0 - rise * (i + 1)]); return pts; };

  const QUAY = 1400, FQ = 3812, FARB = FQ + 6, BASIN0 = 4400, BASIN1 = 5100, TOMB1 = 5470, TOP = -660;
  const bars = [sand(1600, 2010, 2), sand(2260, 2640, -2), sand(3010, 3400, 3)];
  // the far bank: a quay as sheer as the near one, with the river deep at its foot. Nothing climbs
  // it: what floats comes up level with its top only when the river does (the ghat's steps that were
  // here let you walk up out of the river at any water, and the flood never mattered)
  const ghat = paved([[FQ, 8], [FQ + 8, 0], [BASIN0 - 8, 0], [BASIN0, 8]]);
  // the quarry: six benches of 98 from the first (which the flood reaches) to the top, the
  // plain, and the pit the obelisk's foot goes down into
  const PIT0 = 7000, PIVOT = 7300, PYLON = 8200, ROOF = 9000, GARDEN = -1060, PTOP = -1200, CAN0 = 7560;
  const quarry = paved(flight([], TOMB1, -70, 6, 190, 98));
  // (an earth ramp up to the obelisk's foot, as high as its top face: you walk onto it)
  quarry.push([6700, TOP], [PIT0 - 16, TOP - 116], [PIT0, TOP - 116], [PIT0, TOP + 10], [PIVOT - 90, -372], [PIVOT, -372]);
  // the pylon: two towers and the gateway's top between them, lower (a hop down and up: the gods on the flank under it)
  const GATE0 = 8556, GATE1 = 8644, GATEY = PTOP + 110;
  const temple = [[PYLON, PTOP], [GATE0 - 24, PTOP], [GATE0 + 8, GATEY], [GATE1 - 8, GATEY], [GATE1 + 24, PTOP], [ROOF, PTOP], [ROOF, GARDEN], [9600, GARDEN - 4], [9940, GARDEN], [10000, GARDEN - 80], [10000, GARDEN - 700]];
  // (the way here, out of the desert: nile-road.js. It runs on into the bank, one line of ground)
  const road = buildRoad(), BANK = [...ROAD.map(q => q.slice()), [300, 5], [760, -6], [1150, 0], [QUAY - 8, 0], [QUAY, 8]];
  const solids = [BANK, ghat, quarry];
  const stage = ledge(2250, 2430, 14, 26), roof = ledge(2272, 2408, -116, 16);
  const tombFloor = ledge(BASIN1, TOMB1, 436, 464);
  const polys = [
    BANK, ...road.polys,
    wallR(QUAY, 40, 500),
    ...bars, stage, roof,
    wallL(FQ, 500, 40), ghat, wallR(BASIN0, 40, 500),
    // the basin's far wall, the door at its foot, the tomb's floor and its end; the first bench over it
    wallL(BASIN1, 306, 30), tombFloor, wallL(TOMB1, 440, 300),
    ledge(BASIN1, TOMB1, -70, 380),
    quarry, wallL(PIVOT, -372, TOP + 6),
    // the plain, to the canal the obelisk is to go away on; the pylon stands over the canal's far side
    paved([[PIVOT, TOP], [CAN0, TOP], [CAN0 + 14, TOP + 150]]), wallL(PYLON, TOP + 150, PTOP + 6),
    temple,
  ];
  for (const p of polys) for (const q of p) q[1] += OFF;   // set down in the world
  const ground = add(makeGround(polys));

  // the river's bed, sampled: the highest solid thing at each x (1e9: none, deep water).
  // Where it stands over the water there is no water (waterAt), and what floats grounds on it
  const X0 = QUAY, X1 = TOMB1 + 2, DX = 8, NB = ceil((X1 - X0) / DX) + 1, bed = new Float32Array(NB).fill(1e9);
  for (const p of [...bars, [[FQ, OFF], [BASIN0, OFF]], [[BASIN1, 436 + OFF], [TOMB1, 436 + OFF]]]) for (let i = 0; i < p.length - 1; i++) {
    const [ax, ay] = p[i], [bx, by] = p[i + 1]; if (bx <= ax) continue;
    for (let k = max(0, ceil((ax - X0) / DX)); k <= min(NB - 1, floor((bx - X0) / DX)); k++) { const x = X0 + k * DX, y = ay + (by - ay) * (x - ax) / (bx - ax); if (y < bed[k]) bed[k] = y; }
  }
  const restAt = (x0, x1) => { let r = 1e9; for (let k = max(0, floor((x0 - X0) / DX)); k <= min(NB - 1, ceil((x1 - X0) / DX)); k++) r = min(r, bed[k]); return r; };
  // the water you see: the stretches of the river where the bed is under it, redone as it moves
  const water = []; let waterL = 1e9;
  // the canal under the obelisk's tip, to the pylon's foot: it does not go with the river
  const CANAL = { x0: CAN0 + 4, x1: PYLON, y: TOP + 50 + OFF };
  const pour = () => {
    if (abs(L - waterL) < 0.4) { for (const w of water) if (w !== CANAL) w.y = L; return; }
    waterL = L; let n = 0, open = -1;
    for (let k = 0; k <= NB; k++) {
      const wet = k < NB && bed[k] > L;
      if (wet && open < 0) open = k;
      if (!wet && open >= 0) { const w = water[n] && water[n] !== CANAL ? water[n] : (water[n] = {}); w.x0 = X0 + open * DX - (open ? DX / 2 : 0); w.x1 = X0 + (k - 1) * DX + DX / 2; w.y = L; n++; open = -1; }
    }
    water.length = n; water.push(CANAL); const c = road.pool(L - OFF); if (c) water.push({ x0: c[0], x1: c[1], y: L, bed: road.bed });
  };
  const COURT = road.court;
  const waterAt = x => { if (x >= CANAL.x0 && x <= CANAL.x1) return CANAL.y; if (x < COURT.x1) { if (x < COURT.x0) return null; const c = road.pool(L - OFF); return c && x > c[0] && x < c[1] ? L : null; } if (x < X0 || x > X1) return null; return bed[round((x - X0) / DX)] > L ? L : null; };

  // ------------------------------------------------------------- what floats
  // a boat: a deck that rides the water, or lies on the bed where the water has left it
  const boats = [];
  const boat = (cx, half, look, free = 14) => {
    const b = { cx, half, look, free, rest: restAt(cx - half, cx + half), ph: cx * 0.013 };
    b.afloat = () => L < b.rest - 2;
    b.pl = add(makeMover(half, () => { const fl = b.afloat() ? 1 : 0; return { x: cx, y: min(L, b.rest) - free + fl * sin(T * 1.3 + b.ph) * 2, a: fl * sin(T * 0.8 + b.ph) * 0.012 }; }, { r: 3, n: max(3, round(half / 30) + 1) }));
    boats.push(b); return b;
  };
  const pads = [];
  const pad = (cx, len, flower = 0, rest = restAt(cx - len / 2, cx + len / 2) - 4) => { const pl = add(makePad(cx, min(L, rest), { len, flower })); pads.push({ pl, rest }); return pl; };

  // ------------------------------------------------------------- 1: the bank
  add(makePalm(250, 4 + OFF, { height: 400, lean: -0.1, seed: 3 }));
  add(makeBlade(560, OFF, { height: 240, lean: 0.06, seed: 4, cattail: false, r: 4.6 }));
  add(makeBlade(640, -3 + OFF, { height: 300, lean: -0.05, seed: 5, cattail: false, r: 4.6 }));
  add(makePalm(1010, OFF, { height: 470, lean: 0.14, seed: 6 }));
  add(makeBlade(1190, OFF, { height: 220, lean: 0.04, seed: 7, cattail: false, r: 4.6 }));

  // ------------------------------------------------------------- 2: the crossing
  boat(1487, 75, 'reed');                                               // at the quay: the one to learn on
  pad(1700, 170, 205); pad(1900, 170, 48);
  boat(2105, 75, 'reed');
  pad(2550, 170, 330);
  // the crocodile: a log in the channel that opens. Its back is a deck like a boat's; land
  // on it and it wakes (its eyes, then its jaws, at the end you landed on), snaps, and goes
  // under for a while. Keep moving, as on anything that floats
  const croc = { cx: 2815, half: 120, st: 'log', t: 0, sink: 0, jaw: 0 };
  croc.pl = add(makeMover(croc.half, () => ({ x: croc.cx, y: L - 11 + croc.sink + sin(T * 1.1) * 1.5, a: 0 }), { r: 4, n: 7 }));
  // the far channel: boats, not pads (a pad sunk under you throws a jump half again as far: from the last
  // of them it reached the far quay's top at any water but the lowest)
  boat(3105, 72, 'reed'); boat(3310, 72, 'reed');
  boat(3525, 85, 'reed');
  boat(3725, 75, 'reed');                                               // drawn up on the ghat's steps when the river is down
  // the ibises: a line over all of it, from the quay to the far bank. Not the engine's prey
  // (its type is this world's own, so the engine neither moves nor draws it): placed and
  // drawn here. Struck, it throws you on like any other, and is back in a few seconds
  const ibises = [];
  const ibis = (x, y, o) => { const b = makeBug('moth', x, y + OFF); Object.assign(b, { type: 'ibis', r: 16, bounce: 250, respawn: 5, ph: x * 0.011 }, o); bugs.push(b); ibises.push(b); return b; };
  // two flights, not one: from the quay up and out over the first channel, coming down to the landing
  // stage, where the last of them stands at its near end: struck, it goes up and you come down, on the stage
  // (it does not throw you on). The second, over the far channel, comes with the flood (as the ibis did):
  // it is there only while the river is up, and goes as it falls. A line from bank to bank crossed the whole
  // river in three seconds, flood or no flood
  for (const [x, y] of [[1545, -165], [1690, -200], [1840, -205], [1990, -175], [2135, -120]]) ibis(x, y);
  ibis(2262, -18, { perch: true });
  for (let i = 0; i < 6; i++) ibis(2960 + i * 172, -170 - 120 * sin(PI * (i + 1) / 7), { flood: true, come: 1, i });
  road.OFF = OFF; road.bed = [[COURT.x0, -10], [COURT.a, COURT.floor], [COURT.b, COURT.floor], [COURT.x1, -6]].map(([x, y]) => [x, y + OFF]); road.hang({ add, boat, ibis, bugs, OFF, pad: (x, len, rest, hue) => pad(x, len, hue, rest) });
  const IBISF = 0.6;   // the second flight is there while the river is over this

  // ------------------------------------------------------------- 3: the quarry
  { const p = add(makePalm(4090, OFF, { height: 420, lean: 0.1, seed: 9 })); p.decor = true; p.static = true; }   // behind the landing: not in the way of it
  // the shaduf: a pole on a forked post, a clay weight on its short end and a bucket on its
  // long one, out over the basin. Every three seconds or so the bucket drops, the short end comes
  // up, and what stands on it is thrown: up and over, to the scaffold's beam
  // (it lifts water: its bucket fills only where the river comes up to it, a third of the way
  // up. With the river low the bucket hangs dry and nothing drops: the flood is what throws you)
  const SH = { px: 4250, py: -125, long: 230, short: 150, rest: -0.55, up: 0.12, every: 3.2, u: 0, wetF: 0.22 };
  // (its motions are written for a five-second turn: u is where it is in that, whatever its own turn is)
  const shU = (tt = T) => (tt % SH.every) * 5 / SH.every;
  SH.full = (tt = T) => floodAt(floor(tt / SH.every) * SH.every + 3.9 * SH.every / 5) >= SH.wetF;
  const shA = () => {
    const u = shU();
    if (u < 1) return SH.full(T - SH.every) ? SH.up + (SH.rest - SH.up) * ss(u) : SH.rest;
    if (u < 3.9) return SH.rest;
    if (!SH.full()) return SH.rest + (u < 4.5 ? sin((u - 3.9) * 42) * 0.006 : 0);   // a creak, and no more: the bucket is dry
    return u < 4.5 ? SH.rest + sin((u - 3.9) * 42) * 0.014 * (u - 3.9) / 0.6 : u < 4.7 ? SH.rest + (SH.up - SH.rest) * ss((u - 4.5) / 0.2) : SH.up;
  };
  // (only its short arm is a deck, from the weight to the post: the long arm, out over the basin, was a ramp
  // up to 260 over the bank, and a glide off its end crossed the basin to the ledge at any water. The long
  // arm is drawn, not stood on)
  SH.pl = add(makeMover(SH.short / 2, () => { const a = shA(), o = SH.short / 2; return { x: SH.px - cos(a) * o, y: SH.py - sin(a) * o + OFF, a }; }, { r: 5, n: 4 }));
  // the basin: a stone barge and a reed boat, level with the quay and the first bench when the river is up
  boat(4640, 150, 'barge', 16); boat(4975, 85, 'reed');
  // the scaffold: a pole on the first bench, a beam out over the basin with a rope from its end (short: over the heads of those crossing by the barge, within a jump and a reach of the quay), another on up the benches
  const pole = add(makeStem(5290, -70 + OFF, { height: 392, r: 9, seed: 11, leaves: false, stiff: 8, branches: [] }));
  pole.decor = true; pole.static = true;   // behind the bench: in the play it caught everyone who jumped onto the bench
  // (the beam reaches out only so far over the basin: its end, 700 out, was within a hop of the shaduf's high
  // end, and a hold-right player caught it and went up the quarry at any water. Its rope went for the same
  // reason, and because it hung across the hop from the barge to the ledge; the slow way up is the barge,
  // waited on: the river always comes back)
  const beam = add(makeBough(5282, -444 + OFF, { len: 350, dir: -1, ang: 0.02, curve: -0.004, r: 12, stiff: 30 }));
  add(makeBough(5298, -444 + OFF, { len: 480, dir: 1, ang: 0.02, curve: -0.004, r: 12, stiff: 30 }));
  for (let i = 0; i < 4; i++) ibis(4800 + i * 150, -230 - i * 60, { flood: true, come: 1, i });   // over the basin, from the barge up to the beam (clear of the rope): with the flood, as over the river
  for (let i = 0; i < 2; i++) bugs.push(makeBug(i === 1 ? 'moth' : 'fly', 5760 + i * 150, -480 - 74 * i + OFF, { calm: true }));   // over the middle benches: two, from the third to the fourth (a third threw a chain clean over the rest of the quarry)

  // ------------------------------------------------------------- 4: the obelisk
  /* It lies on its sledge with its foot out over the pit and its tip to the right. Its top
     face is the deck (a mover); it turns about a point on its underside, at the pit's edge,
     so the 300 behind that goes down into the pit as the 800 ahead of it comes up. Its end
     face is a second small deck: standing, that is the flat top of an obelisk nobody has
     finished. a: 0 lying, -PI/2 standing. */
  const OB = { ox: PIVOT, oy: TOP - 20, th: 96, len: 1100, foot: 300, st: 'lying', t: 0, a: 0, secs: 9.5, beat: 0, near: false };
  const obTop = (s, a = OB.a) => [OB.ox + OB.th * sin(a) + s * cos(a), OB.oy - OB.th * cos(a) + s * sin(a)];
  OB.pl = add(makeMover(OB.len / 2, () => { const [x, y] = obTop(OB.len / 2 - OB.foot); return { x, y: y + OFF, a: OB.a }; }, { r: 5, n: 23 }));
  // its end: a gilded pyramidion, and its small flat top is where you stand when it stands
  OB.cap = add(makeMover(38, () => { const [x, y] = obTop(OB.len - OB.foot + 8), a = OB.a; return { x: x - sin(a) * 38, y: y + cos(a) * 38 + OFF, a: a + PI / 2 }; }, { r: 4, n: 3 }));
  const WEDGE = { x: 6972, y: TOP - 144 };
  // ------------------------------------------------------------- 5: the roof garden
  // the pylon's flag masts, in their niches over the canal
  const masts = [add(makeStem(8138, TOP + OFF, { height: 640, r: 10, seed: 21, leaves: false, stiff: 7, branches: [], flower: 44 })),
    add(makeStem(8182, TOP + OFF, { height: 672, r: 10, seed: 22, leaves: false, stiff: 7, branches: [], flower: 44 }))];
  for (const ms of masts) { ms.decor = true; ms.static = true; }   // standing in the canal: to look at, not a way up (the way up is the obelisk)
  // from the tip, on the wind, to over the pylon. Up high and out of reach while it lies and rises (the
  // hauling has them wheeling): they come down to their places once it stands, a way on from its top, not
  // a way off it before then
  for (let i = 0; i < 5; i++) ibis(7460 + i * 172, TOP - 870 + i * 34, { wind: true, i });
  ibis(GATE0 + 60, PTOP - 150); ibis(8880, PTOP - 110);                      // over the gateway, and on along the roof
  // the north wind (it took the boats up the river): over the plain, high up, blowing toward
  // the temple. A glide from the obelisk's top goes with it to the pylon. Only up there, and
  // only there: the world has moving air (windAir) while the mantis is in it, and none otherwise
  const WIND = { x0: 7180, x1: 8420, v: 600, k: 0 };
  const wind = x => WIND.v * WIND.k * max(0, min(1, (x - WIND.x0) / 160));
  const behind = p => { p.decor = true; p.static = true; return p; };   // a palm standing behind the way, not on it
  behind(add(makePalm(9180, GARDEN + OFF, { height: 360, lean: -0.08, seed: 31 })));
  add(makeBlade(9330, GARDEN - 2 + OFF, { height: 230, lean: 0.05, seed: 32, cattail: false, r: 4.6 }));
  add(makeBlade(9400, GARDEN - 3 + OFF, { height: 280, lean: -0.04, seed: 33, cattail: false, r: 4.6 }));
  behind(add(makePalm(9470, GARDEN + OFF, { height: 400, lean: 0.1, seed: 34 })));   // (clear of the statue at 9585)
  // (by the garden's end wall: whoever walks on past it is stopped right under it)
  const door = add(makeStem(9870, GARDEN - 2 + OFF, { height: 440, seed: 41, flower: 205, goal: true, branches: [
    { at: 0.35, ang: -1.0, len: 130 }, { at: 0.6, ang: 1.0, len: 140 }, { at: 0.82, ang: -1.0, len: 110 }] }));

  // (the first bench's and the quarry's top are passed only standing on them: a body thrown past under them, or
  // drowning in the basin under the bench, is not on them)
  const checkpoints = [...road.checkpoints, [80, 0], [1300, 0], [2340, 14], [4120, 0], [5200, -70, 60], [6500, TOP, 80], [9100, GARDEN]].map(([x, y, below]) => below ? { x, y: y + OFF, below } : { x, y: y + OFF });
  const hints = [
    ...road.hints,
    { x: 330, y: -240, title: 'THE NILE', line: 'the river rises and falls · what floats goes with it' },
    { x: 1240, y: -250, title: 'THE FLOOD', line: 'the far quay is climbed only at high water · watch the stela' },
    { x: 4170, y: -270, title: 'THE QUARRY', line: 'high water lifts the barge to the ledge · and fills the shaduf: stand on its weight' },
    { x: 6720, y: TOP - 320, title: 'THE OBELISK', line: '{act} the wedge, or walk on up onto it · then run its length as it rises' },
    { x: 7330, y: TOP - 1000, title: 'THE NORTH WIND', line: '{jump} from the top · the wind takes you to the temple' },
    { x: 9420, y: GARDEN - 330, title: 'THE ROOF GARDEN', line: 'a flower is a door · {up} the stem' },
  ];
  for (const h of hints) h.y += OFF;
  const secrets = [
    { id: 'kiosk', x: 2340, y: -172, r: 58, title: 'THE KIOSK', line: 'built for a visitor who came with the flood' },
    { id: 'petal', x: 5320, y: 398, r: 78, title: 'A PETAL', line: 'the lid lies on the floor · pushed off from within' },
    ...road.secrets,
  ];
  for (const s of secrets) s.y += OFF;
  // the stelae that show the river: on each bank, the stage, the first bench
  const gauges = [[-3600, -10], [1310, 0], [2421, 14], [4050, 0], [4350, 0], [5160, -70]].map(([x, y]) => ({ x, y }));
  const OM = { t: -1 };   // the other mantis, far off by the start: once a visit
  let stWas = 'air', plWas = null;

  const stoneTop = x => {
    for (const p of solids) {
      if (x < p[0][0] || x > p[p.length - 1][0]) continue;
      let top = null;
      for (let i = 0; i < p.length - 1; i++) { const [ax, ay] = p[i], [bx, by] = p[i + 1]; if (x < ax || x > bx) continue; const y = bx === ax ? min(ay, by) : ay + (by - ay) * (x - ax) / (bx - ax); top = top === null ? y : min(top, y); }
      return top;
    }
    return null;
  };
  pour();

  const world = {
    plants, bugs, water, checkpoints, hints, ground, goal: door.flowers[0], secrets,
    theme: 'nile', name: 'THE NILE', goalName: 'THE DOOR', subtitle: 'the year the river came up to meet them',
    spawn: { x: ROAD0 + 230, y: -130 + OFF }, killY: 640, bounds: { x0: ROAD0, x1: 10000 },
    glyphs: [{ kind: 'offer', x: 6130, y: -250 + OFF, s: 1.4 }, { kind: 'eye', x: 4200, y: 120 + OFF, s: 1 }, { kind: 'door', x: 9420, y: GARDEN + 210 + OFF, s: 1.2 }, { kind: 'saucer', x: 9760, y: GARDEN + 190 + OFF, s: 1.2 }],
    waterAt,
    // (the first bench is a block of the quarry too, over the tomb: jumped at from the boat, its face puts you on it)
    solidAt: (x, y) => x >= BASIN1 && x <= TOMB1 ? (y - OFF < 290 ? -70 + OFF : null) : stoneTop(x),
    // the tomb has a ceiling: a jump inside it stops there (without it, a body that jumped in the tomb was
    // found inside the bench's stone and put on top of it: up the quarry at low water, through the tomb)
    inCave: (x, y, pad = 0) => x > BASIN1 - pad && x < TOMB1 + pad && y - OFF > 310 - pad && y - OFF < 440 + pad,   // the tomb
    confine(m, px, py) {
      if (py !== undefined && m.pos.x > BASIN1 + 2 && m.pos.x < TOMB1 && py - OFF > 300 && m.pos.y - OFF < 334) { m.pos.y = 334 + OFF; if (m.vel.y < 0) m.vel.y = 0; }
    },
    // the river's bed is no place to be put back on: the water may have come over it
    noFoot: x => (x > COURT.x0 + 40 && x < COURT.x1 - 40) || (x > QUAY && x < FARB) || (x > BASIN1 - 10 && x < TOMB1 + 10),
    // for the tests and the drawing: the river, the obelisk, the crocodile, the shaduf
    nile: { OFF, wedge: { x: WEDGE.x, y: WEDGE.y + OFF }, tip: () => { const [x, y] = obTop(OB.len - OB.foot); return [x, y + OFF]; }, road, get level() { return L; }, get flood() { return F; }, get dir() { return dir; }, get clock() { return T; }, period: NILE.PERIOD, T0: NILE.T0, floodAt, OB, croc, SH, boats, pads, WEDGE, obTop, ibises, OM },
    update(dt, t, m, fx) {
      T += dt;
      const f0 = F; F = floodAt(T); if (F !== f0) dir = F > f0 ? 1 : -1;
      const L0 = L; L = LOW - RISE * F;
      pour();
      // the pads go with the water, down to where the bed holds them (awake or not: a pad out of sight is not stepped)
      for (const p of pads) {
        const y = min(L, p.rest), d = y - p.pl.waterY;
        if (d) { for (const n of p.pl.nodes) { n.y += d; n.py += d; } p.pl.box.y0 += d; p.pl.box.y1 += d; p.pl.waterY = y; }
      }
      // the gnats the engine set over the pads when the world was built go with them; any it set down in the bed, go
      if (!world.wayDone) {
        world.wayDone = true;
        for (const b of bugs) if (b.way) { const p = pads.find(q => abs(q.pl.x - b.hx) < 70); if (p) b.pad = p; else if (b.hy > 40) { b.alive = false; b.respawnT = 1e9; } }
      }
      for (const b of bugs) if (b.pad) b.hy = b.pad.pl.waterY - 34;
      for (const b of ibises) {
        // the flood's flight: away while the river is down (they go up and off downstream, one after another),
        // back as it comes up (from upstream, high, gliding down to their places)
        if (b.flood) {
          const up = F > IBISF;
          if (!up && !b.away) { b.away = true; b.go = -b.i * 0.12; if (b.alive) { b.alive = false; b.gx = b.x; b.gy = b.y; } else b.go = 9; b.respawnT = 1e9; }
          else if (up && b.away) { b.away = false; b.come = -b.i * 0.15; b.alive = true; b.respawnT = 0; b.flash = 0.3; }
          b.go = (b.go ?? 9) + dt; b.come = min(1, b.come + dt / 1.4);
          b.noTarget = b.come < 0.75;
        }
        if (b.wind) { b.up = max(0, min(1, (b.up ?? 1) + dt * (OB.st === 'standing' || (OB.st === 'rising' && OB.t > OB.secs - 1.4) ? -1.6 : 0.8))); b.noTarget = b.up > 0.25; }
        const k = b.flood ? 1 - ss(max(0, b.come)) : b.wind ? ss(b.up) * 0.75 : 0;
        if (b.alive && b.perch) { b.x = b.hx; b.y = b.hy; b.vx = b.vy = 0; }
        else if (b.alive) { b.x = b.hx + sin(T * 0.7 + b.ph) * 26 - (b.flood ? k * 520 : b.wind ? k * 80 * sin(T * 0.9 + b.i) : 0); b.y = b.hy + sin(T * 1.15 + b.ph * 2) * 9 - k * 380; b.vx = b.vy = 0; }
        // the one on the stage's post: struck, it goes up, and you come down where it stood
        if (b.perch && b.was && !b.alive && m.state === 'air') { m.vel.y = min(m.vel.y, -260); b.hold = 0.5; }
        if (b.hold > 0) { b.hold -= dt; if (m.state === 'air') m.vel.x = max(-60, min(60, m.vel.x)); else b.hold = 0; }
        b.was = b.alive;
      }
      if (m.pos.x < 0) road.update(dt, m, fx, OFF, L);
      const alive = m.state !== 'dead', on = pl => alive && m.state === 'ground' && m.surf && m.surf.ch.plant === pl;

      // the crocodile
      const C = croc, onC = on(C.pl); C.t += dt;
      if (C.st === 'log') { C.jaw = max(0, C.jaw - dt * 3); C.sink = max(0, C.sink - 40 * dt); if (onC && C.sink < 1) { C.st = 'wake'; C.t = 0; if (fx) fx.sfx('snarl'); } }
      else if (C.st === 'wake') {
        C.jaw = min(1, C.t / 0.85);
        if (C.t > 0.95) {
          C.st = 'snap'; C.t = 0;
          if (onC && m.pos.x < C.cx - C.half + 112) m.hurt(C.cx - C.half - 10, L + 40, 'crocodile');
          if (fx) { fx.sfx('chomp'); fx.splash(C.cx - C.half + 20, L); fx.shake(4); }
        }
      } else if (C.st === 'snap') { C.jaw = max(0, 1 - C.t / 0.08); if (C.t > 0.7) { C.st = 'dive'; C.t = 0; } }
      else { C.sink = min(66, C.sink + 55 * dt); if (C.t > 3.2) C.st = 'log'; }

      // the shaduf: creaks, then drops its bucket and throws what stands on its weight
      const u = shU();
      if (fx && SH.u < 3.9 && u >= 3.9 && abs(m.pos.x - SH.px) < 700) fx.sfx('knock');
      if (SH.u < 4.58 && u >= 4.58 && SH.full()) {
        if (on(SH.pl) && m.pos.x < SH.px - 6) { m.leaveSurface(); m.vel.x = 780; m.vel.y = -1400; if (fx) { fx.sfx('rebound', 900); fx.burst(m.pos.x, m.pos.y, 14, ['#ffe6a8', '#ffffff'], 300); } }
        if (fx && abs(m.pos.x - SH.px) < 700) { fx.sfx('impact'); if (L - OFF < 260) fx.splash(SH.px + SH.long * cos(SH.up), L); }
      }
      SH.u = u;

      // the obelisk
      if (OB.st === 'lying') {
        const d = hypot(m.pos.x - WEDGE.x, m.pos.y - OFF - WEDGE.y);
        OB.near = alive && d < 200;
        // struck out; or, if you walk on up onto it, the overseer's mallet does it for you (the gangs
        // have been waiting for someone to stand there): the way on is up it, not along it
        const walkedOn = on(OB.pl) && m.pos.x > PIT0 + 90;
        if (alive && ((m.strikeT > 0 && (d < 120 || (m.strikeAt && hypot(m.strikeAt.x - WEDGE.x, m.strikeAt.y - OFF - WEDGE.y) < 120))) || walkedOn)) {
          OB.st = 'rising'; OB.t = 0; OB.beat = 0;
          if (fx) { fx.sfx('knock'); fx.sfx('boom', 0.5); fx.shake(8); fx.burst(WEDGE.x, WEDGE.y + OFF, 18, ['#ffd27a', '#fff2cc'], 260); fx.text(WEDGE.x + 60, WEDGE.y - 120 + OFF, 'HEAVE!', '#ffd27a', 28); }
        }
      } else if (OB.st === 'rising') {
        OB.t += dt; OB.a = -PI / 2 * ss(OB.t / OB.secs);
        // the gangs' ropes are over its far end: you cannot go off that end while it rises (you are
        // turned back onto it); only up it
        const [tx, ty] = obTop(OB.len - OB.foot), tyw = ty + OFF;
        if (alive && OB.t < OB.secs - 1.4 && m.state === 'air' && m.pos.x > tx - 40 && m.pos.y > tyw - 260 && m.pos.x < PYLON) m.vel.x = min(m.vel.x, -max(110, (m.pos.x - tx + 50) / 0.35));
        // the gangs' pull, on a beat
        if (OB.t > OB.beat) { OB.beat += 1.5; if (fx && OB.t < OB.secs - 0.5) { fx.sfx('stomp'); fx.shake(3); } }
        if (OB.t >= OB.secs) {
          OB.st = 'standing'; OB.a = -PI / 2; OB.t = 0;
          if (fx) { fx.sfx('impact'); fx.sfx('boom', 0.7); fx.shake(13); fx.burst(PIVOT - 50, -380 + OFF, 40, ['#ffd27a', '#c89a5a', '#fff2cc'], 420); fx.ring(PIVOT - 50, TOP + OFF, '#ffd27a', 260); }
        }
      } else OB.t += dt;
      // down in its pit, under the foot, once it has gone up: there is no way out of there but back
      // to the quarry's top (and it is lowered again for you)
      if (alive && OB.st !== 'lying' && m.pos.x > PIT0 + 20 && m.pos.x < PIVOT + 4 && m.pos.y - OFF > TOP + 80) m.die('fall');   // (to its wall: a body by the foot was out of it, and stayed there)
      // a fall from it into the canal: back at the quarry's top, and the gangs lower it again
      if (!alive) OB.died = m.pos.x > PIT0 + 60;
      else if (OB.died) { OB.died = false; if (OB.st !== 'lying') { OB.st = 'lying'; OB.t = 0; OB.a = 0; } }

      // stood: a jump from its top goes out on the north wind toward the pylon (the wind takes you
      // even with your wings shut; hold them out and it takes you further)
      if (OB.st === 'standing' || (OB.st === 'rising' && OB.t > OB.secs - 1.3)) {
        if (stWas === 'ground' && plWas === OB.cap && m.state === 'air' && m.vel.y < -150) {
          m.vel.x = max(m.vel.x, 1000); m.vel.y = min(m.vel.y, -820);
          if (fx) { fx.sfx('release', 700); fx.burst(m.pos.x, m.pos.y + 20, 14, ['#ffd27a', '#fff2cc'], 280); }
        }
      }
      stWas = m.state; plWas = m.state === 'ground' && m.surf ? m.surf.ch.plant : null;

      // the wind, high over the plain
      WIND.k = ss((TOP - 280 - (m.pos.y - OFF)) / 160);
      world.windAir = WIND.k > 0.01 && m.pos.x > WIND.x0 && m.pos.x < WIND.x1 ? wind : null;
      if (OM.t < 0) { if (alive && m.pos.x > 430) OM.t = 0; } else OM.t += dt;
    },
    music(m) {
      if (OB.st === 'rising' || (OB.st === 'standing' && OB.t < 5)) return 'obelisk';
      return m.pos.x > 1200 && m.pos.x < 5500 && F > 0.72 ? 'flood' : null;
    },
    frame(m) {
      const x = m.pos.x, y = m.pos.y - OFF, Lb = L - OFF;
      // rising: the whole of it, the camera going up with its tip; stood: the tip and the pylon you go for
      if (OB.st === 'rising') { const ty = obTop(OB.len - OB.foot)[1]; return { zoom: 0.5, ax: 7480, ay: min(TOP - 370, max(ty + 330, y + 140)) + OFF, k: 0.62 }; }
      if (OB.st === 'standing' && x > 6900 && x < 8500 && y < TOP - 400) return { zoom: 0.5, ax: max(x + 280, 7700), ay: y + 220 + OFF, k: 0.7 };
      // by the river with the water far below: the whole drop in view
      if (((x > 1150 && x < 5150) || (x > COURT.x0 + 60 && x < COURT.x1 - 60)) && y > -160) { const d = Lb - 40 - y; if (d > 180) return { zoom: max(0.56, min(1, 410 / (d + 230))), ax: x + 60, ay: (y + Lb) / 2 - 15 + OFF, k: 0.9 }; }
      return null;
    },

    /* ============================================================ drawn here */
    drawBack(R, G, view) {
      const ctx = R.ctx, vis = (a, b) => b > view.x0 && a < view.x1, Lb0 = () => L - OFF;
      ctx.save(); ctx.translate(0, OFF);
      drawRoadBack(ctx, R, { ...view, y0: view.y0 - OFF, y1: view.y1 - OFF }, road, Lb0());
      if (vis(480, 1220)) drawOther(ctx, OM.t);
      if (vis(2200, 2480)) drawStage(ctx, R, secrets[0].found);
      if (vis(BASIN1 - 60, TOMB1 + 40) && view.y1 - OFF > 280) drawTomb(ctx, R, secrets[1].found);
      for (const g of gauges) if (vis(g.x - 40, g.x + 40)) drawGauge(ctx, g.x, g.y, F, dir);
      if (vis(4180, 4320)) {   // the shaduf's forked post
        const p = new Path2D(); line(p, SH.px - 22, 0, SH.px - 4, SH.py - 26); line(p, SH.px + 22, 0, SH.px + 4, SH.py - 26); line(p, SH.px - 14, SH.py + 40, SH.px + 14, SH.py + 40);
        ctx.strokeStyle = WOOD; ctx.lineWidth = 9; ctx.stroke(p); glow(ctx, p, 'rgba(224,168,88,0.8)', GOLDC, 0.8, 0.6);
      }
      if (vis(4880, 5900) && view.y0 - OFF < -60) drawScaffold(ctx, R.t);
      if (vis(5450, 6500)) drawBlocks(ctx);
      if (vis(6350, 8250)) drawHaul(ctx, R, OB, obTop, WEDGE, T);
      if (vis(9500, 10050)) { drawStatue(ctx, 9585, GARDEN, 1); drawStatue(ctx, 9962, GARDEN, -1, 0.5); }
      if (vis(9990, 10400)) drawEndPylon(ctx, GARDEN);
      if (vis(FQ - 20, FQ + 80)) drawQuayMarks(ctx, FQ, Lb0());
      ctx.restore();
    },
    drawMid(R, G, view) {
      const ctx = R.ctx, vis = (a, b) => b > view.x0 && a < view.x1;
      for (const b of boats) if (vis(b.cx - b.half - 60, b.cx + b.half + 60)) drawBoat(ctx, b);
      if (vis(croc.cx - 200, croc.cx + 240)) drawCroc(ctx, croc, R.t);
      ctx.save(); ctx.translate(0, OFF);
      drawRoadMid(ctx, R, view, road);
      if (vis(SH.px - 200, SH.px + 300)) drawShaduf(ctx, SH, shA(), L, T, SH.full());
      if (vis(6850, 8250)) drawObelisk(ctx, OB, obTop);
      if (OB.st === 'lying' && OB.near && G.started) drawKeyLine(ctx, '{act} knock out the wedge', G.glyphs, WEDGE.x + 10, WEDGE.y - 96, 15, 1, '#ffe6b0');
      ctx.restore();
      for (const b of ibises) {
        if (b.x < view.x0 - 60 || b.x > view.x1 + 60) continue;
        if (b.alive) drawIbis(ctx, b.x, b.y, R.t + b.ph * 9, (1 - max(0, b.flash) * 1.5) * (b.flood ? min(1, 0.2 + b.come * 2) : 1), b.perch);
        else if (b.flood && b.away && b.go > 0 && b.go < 2.4) { const k = b.go / 2.4; drawIbis(ctx, b.gx + k * k * 900, b.gy - k * 420, R.t * 1.4 + b.ph, 1 - k); }   // off, downstream
        else if (b.dieT > 0) { const k = 1 - b.dieT / 0.35; drawIbis(ctx, b.dx + k * 90, b.dy - k * 150, R.t * 2.4 + b.ph, 1 - k); }   // startled: up and away
      }
      for (const [i, ms] of masts.entries()) {   // the pennants
        const N = ms.chains[0].nodes, n = ms.nodes[N[N.length - 1]]; if (!vis(n.x - 20, n.x + 120)) continue;
        const w = sin(R.t * 3 + i) * 5, f = poly([[n.x, n.y], [n.x + 74, n.y + 9 + w], [n.x + 30, n.y + 14 - w * 0.5], [n.x, n.y + 26]]);
        ctx.fillStyle = i ? 'rgba(255,214,120,0.75)' : 'rgba(255,96,70,0.75)'; ctx.fill(f); glow(ctx, f, i ? '#ffd88a' : '#ff8a6a', '#fff', 0.7, 0.7);
      }
    },
    drawFront(R, G, view) {
      const ctx = R.ctx, vis = (a, b) => b > view.x0 && a < view.x1;
      if (vis(PYLON, ROOF)) drawGods(ctx, R, PYLON, ROOF, PTOP + OFF, TOP + OFF, GATE0, GATE1);
      ctx.save(); ctx.translate(0, OFF); const Lb = L - OFF;
      drawRoadFront(ctx, R, view);
      if (vis(QUAY - 60, QUAY + 20) || vis(FQ - 20, FQ + 60) || vis(BASIN0 - 60, BASIN0 + 20)) {   // the quays' courses, down to the water
        const p = new Path2D();
        for (const [qx, s] of [[QUAY, -1], [FQ, 1], [BASIN0, -1]]) for (let y = 30; y < Lb - 6; y += 34) line(p, qx, y, qx + s * (40 + (y * 7) % 30), y);
        ctx.strokeStyle = 'rgba(255,196,90,0.22)'; ctx.lineWidth = 1.2; ctx.stroke(p);
      }
      // the tomb's lamp, seen through the door (and dimly through the water over it)
      if (vis(BASIN1 - 240, BASIN1 + 80) && view.y1 - OFF > 240 && !secrets[1].found) {
        const dry = Lb > 400 ? 1 : 0.35, g = ctx.createRadialGradient(BASIN1 + 10, 384, 0, BASIN1 + 10, 384, 170);
        g.addColorStop(0, `rgba(255,200,110,${0.34 * dry * (0.85 + 0.15 * sin(R.t * 5))})`); g.addColorStop(1, 'rgba(255,200,110,0)');
        ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(BASIN1 - 170, 214, 340, 340); ctx.globalCompositeOperation = 'source-over';
      }
      ctx.restore();
    },
  };
  return world;
}

/* ================================================================ its drawings */
// a small upright mantis, feet at (x, y): look -1 toward the left, 1 to the right
function figure(ctx, x, y, s, look, a, col = '#8affc0') {
  if (a <= 0.01) return;
  const p = new Path2D(), X = v => x + v * s, Y = v => y + v * s;
  line(p, X(-18), Y(-28), X(0), Y(-50)); line(p, X(0), Y(-50), X(5), Y(-90));
  line(p, X(0), Y(-52), X(-10), Y(-24)); line(p, X(-10), Y(-24), X(-13), Y(0));
  line(p, X(2), Y(-56), X(11), Y(-26)); line(p, X(11), Y(-26), X(15), Y(0));
  line(p, X(5), Y(-84), X(5 + look * 16), Y(-72)); line(p, X(5 + look * 16), Y(-72), X(5 + look * 9), Y(-92));
  const hx = 5 + look * 5, hy = -102;
  p.moveTo(X(hx - 8), Y(hy - 4)); p.lineTo(X(hx + 8), Y(hy - 4)); p.lineTo(X(hx + look * 3), Y(hy + 8)); p.closePath();
  line(p, X(hx - 4), Y(hy - 5), X(hx - 10 - look * 4), Y(hy - 22)); line(p, X(hx + 4), Y(hy - 5), X(hx + 10 - look * 4), Y(hy - 22));
  glow(ctx, p, col, '#eafff4', 1.1, 0.9 * a);
}
// the other mantis: on a far dune, by a flower that is open. It looks round at you, steps
// into the flower, and the flower shuts
function drawOther(ctx, t) {
  const d = new Path2D(); d.moveTo(500, -40); d.quadraticCurveTo(700, -190, 880, -150); d.quadraticCurveTo(1020, -120, 1210, -30); d.lineTo(1210, 20); d.lineTo(500, 20); d.closePath();
  ctx.fillStyle = '#2c1522'; ctx.fill(d); ctx.strokeStyle = 'rgba(255,190,120,0.28)'; ctx.lineWidth = 1.4; ctx.stroke(d);
  const fx = 905, fy = -150, open = t < 3.1 ? 1 : max(0, 1 - (t - 3.1) / 1.1), lit = t < 0 ? 1 : t < 4.2 ? 1 : max(0.25, 1 - (t - 4.2) / 2);
  const st = new Path2D(); st.moveTo(fx, fy); st.quadraticCurveTo(fx + 8, fy - 40, fx, fy - 78);
  glow(ctx, st, '#58d68a', '#e0ffe8', 0.9, 0.7 * lit);
  const pet = new Path2D();
  for (let k = -2; k <= 2; k++) { const a = -PI / 2 + k * 0.5 * open, r = 26; pet.moveTo(fx, fy - 78); pet.quadraticCurveTo(fx + cos(a - 0.3) * r * 0.7, fy - 78 + sin(a - 0.3) * r * 0.7, fx + cos(a) * r, fy - 78 + sin(a) * r); pet.quadraticCurveTo(fx + cos(a + 0.3) * r * 0.7, fy - 78 + sin(a + 0.3) * r * 0.7, fx, fy - 78); }
  ctx.fillStyle = `rgba(90,170,255,${0.35 * lit})`; ctx.fill(pet); glow(ctx, pet, '#6ab8ff', '#e8f4ff', 0.9, lit);
  if (open > 0.05 && lit > 0.3) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(120,190,255,${0.10 * open})`; ctx.beginPath(); ctx.arc(fx, fy - 84, 46, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
  // it: waiting; looking round; going in
  const go = t < 1.5 ? 0 : ss((t - 1.5) / 1.6), look = 1 - 2 * ss((t - 0.1) / 0.5) + 2 * ss((t - 1.2) / 0.4);
  leaver(ctx, 826 + go * 76, -152 - go * 30, 0.8 * (1 - 0.6 * go), look, ss((go - 0.55) / 0.45));
}
// a stela with the river cut into it: the water's height as a bar, a disc riding it, an arrow for which way it is going
function drawGauge(ctx, x, y, f, dir) {
  const st = poly([[x - 15, y], [x - 15, y - 112], [x - 9, y - 126], [x + 9, y - 126], [x + 15, y - 112], [x + 15, y]]);
  ctx.fillStyle = STONE; ctx.fill(st); glow(ctx, st, 'rgba(255,196,90,0.7)', GOLDC, 0.8, 0.55);
  const tk = new Path2D(); for (let k = 0; k <= 6; k++) line(tk, x - 9, y - 14 - k * 15.4, x + (k % 3 ? -3 : 3), y - 14 - k * 15.4);
  ctx.strokeStyle = 'rgba(255,220,150,0.5)'; ctx.lineWidth = 1.2; ctx.stroke(tk);
  const my = y - 14 - 92.4 * f;
  ctx.fillStyle = 'rgba(79,230,224,0.3)'; ctx.fillRect(x + 4, my, 6, y - 10 - my);
  const d = ell(x + 7, my, 5.5, 5.5, 8); ctx.fillStyle = '#d8fffb'; ctx.fill(d); glow(ctx, d, '#4fe6e0', '#ffffff', 0.9, 1);
  const ar = dir > 0 ? poly([[x - 7, y - 134], [x + 7, y - 134], [x, y - 145]]) : poly([[x - 7, y - 145], [x + 7, y - 145], [x, y - 134]]);
  if (f > 0.001 && f < 0.999) glow(ctx, ar, '#4fe6e0', '#ffffff', 0.8, 0.9);
}
// the landing stage's piles, the kiosk's columns on it, and what is on its roof
function drawStage(ctx, R, found) {
  const p = new Path2D();
  for (const x of [2264, 2318, 2362, 2416]) { p.rect(x - 5, 40, 10, 400); }
  ctx.fillStyle = '#1c1208'; ctx.fill(p); ctx.strokeStyle = 'rgba(255,196,90,0.3)'; ctx.lineWidth = 1.2; ctx.stroke(p);
  const br = new Path2D(); for (let y = 60; y < 400; y += 120) { line(br, 2264, y, 2318, y + 110); line(br, 2416, y, 2362, y + 110); }
  ctx.strokeStyle = 'rgba(255,196,90,0.16)'; ctx.stroke(br);
  const c = new Path2D();
  for (const x of [2286, 2322, 2358, 2394]) { c.moveTo(x - 5, 14); c.lineTo(x - 5, -84); c.lineTo(x - 12, -98); c.lineTo(x + 12, -98); c.lineTo(x + 5, -84); c.lineTo(x + 5, 14); c.closePath(); }
  ctx.fillStyle = STONE; ctx.fill(c); glow(ctx, c, 'rgba(255,196,90,0.7)', GOLDC, 0.7, 0.55);
  // a lotus of gold on the roof: the lure
  const a = found ? 0.3 : 0.75 + 0.25 * sin(R.t * 3), l = new Path2D();
  for (let k = -2; k <= 2; k++) { const an = -PI / 2 + k * 0.42; l.moveTo(2340, -120); l.quadraticCurveTo(2340 + cos(an - 0.35) * 16, -120 + sin(an - 0.35) * 16, 2340 + cos(an) * 24, -120 + sin(an) * 24); l.quadraticCurveTo(2340 + cos(an + 0.35) * 16, -120 + sin(an + 0.35) * 16, 2340, -120); }
  glow(ctx, l, '#ffd86a', '#ffffff', 1, a);
}
// the tomb: its room cut open to see, the sarcophagus, the lid on the floor, the petal
function drawTomb(ctx, R, found) {
  const x0 = 5100, x1 = 5470, y0 = 310, y1 = 436;
  ctx.fillStyle = '#0c0705'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  const fr = new Path2D(); line(fr, x0 + 30, y0 + 22, x1 - 16, y0 + 22); line(fr, x0 + 30, y0 + 56, x1 - 16, y0 + 56);
  ctx.strokeStyle = 'rgba(255,196,90,0.3)'; ctx.lineWidth = 1.2; ctx.stroke(fr);
  // a frieze: small figures walking toward a tall thin one
  for (let k = 0; k < 6; k++) { const x = x0 + 52 + k * 34, f = new Path2D(); line(f, x, y0 + 54, x, y0 + 38); line(f, x - 4, y0 + 54, x, y0 + 46); line(f, x + 4, y0 + 54, x, y0 + 46); line(f, x, y0 + 42, x + 7, y0 + 38); f.moveTo(x + 3, y0 + 34); f.arc(x, y0 + 34, 3, 0, PI * 2); ctx.strokeStyle = 'rgba(255,170,110,0.5)'; ctx.stroke(f); }
  figure(ctx, x0 + 276, y0 + 55, 0.3, -1, 0.7, '#9affc8');
  // stars on the ceiling
  ctx.fillStyle = 'rgba(255,230,160,0.55)'; for (let k = 0; k < 22; k++) ctx.fillRect(x0 + 24 + (k * 53) % 330, y0 + 5 + (k * 29) % 12, 1.6, 1.6);
  // the sarcophagus, open and empty; its lid beside it, leaning where it fell
  const box = poly([[5253, y1], [5253, 388], [5381, 388], [5381, y1]]), ins = poly([[5263, 396], [5371, 396], [5371, 420], [5263, 420]]);
  ctx.fillStyle = STONE; ctx.fill(box); ctx.fillStyle = '#050302'; ctx.fill(ins); glow(ctx, box, 'rgba(255,196,90,0.75)', GOLDC, 0.8, 0.6);
  const lid = poly([[5131, y1], [5141, 422], [5241, 398], [5249, 410], [5157, y1]]);
  ctx.fillStyle = STONE; ctx.fill(lid); glow(ctx, lid, 'rgba(255,196,90,0.75)', GOLDC, 0.8, 0.6);
  // the petal over it
  const a = found ? 0.25 : 0.8 + 0.2 * sin(R.t * 4), px = 5320, py = 372 + sin(R.t * 1.7) * 4;
  const pt = new Path2D(); pt.moveTo(px, py + 14); pt.quadraticCurveTo(px - 14, py, px, py - 16); pt.quadraticCurveTo(px + 14, py, px, py + 14);
  ctx.fillStyle = `rgba(90,170,255,${0.4 * a})`; ctx.fill(pt); glow(ctx, pt, '#6ab8ff', '#ffffff', 1, a);
}
// cut blocks left on the benches, and the marks of the wedges along the faces
function drawBlocks(ctx) {
  const p = new Path2D();
  for (const [x, y, w, h] of [[5540, -168, 78, 46], [5720, -266, 60, 40], [5935, -364, 84, 52], [6110, -462, 56, 40], [6290, -560, 90, 50], [6600, -660, 110, 60]]) p.rect(x, y - h, w, h);
  ctx.fillStyle = '#221509'; ctx.fill(p); ctx.strokeStyle = 'rgba(255,196,90,0.4)'; ctx.lineWidth = 1.3; ctx.stroke(p);
}
// the hauling: the shear legs, the ropes over them from the obelisk to the gangs, the sledge, the wedge and its mallet
function drawHaul(ctx, R, OB, obTop, W, T) {
  const ax = 6770, ay = -1190, by = -660;
  const legs = new Path2D(); line(legs, ax - 86, by, ax + 6, ay - 26); line(legs, ax + 86, by, ax - 6, ay - 26); line(legs, ax - 50, by - 300, ax + 50, by - 300);
  ctx.strokeStyle = WOOD; ctx.lineWidth = 10; ctx.stroke(legs); glow(ctx, legs, 'rgba(224,168,88,0.75)', GOLDC, 0.8, 0.55);
  // the gangs: six on each rope, leaning into it; harder when it is going up
  const pull = OB.st === 'rising' ? 0.5 + 0.16 * sin(T * 2 * PI / 1.5) : OB.st === 'standing' ? 0.05 : 0.2;
  const hand = [6420, by - 34], [tx, ty] = obTop(700);
  const rope = new Path2D(); line(rope, tx, ty, ax, ay); line(rope, ax, ay, hand[0], hand[1]); line(rope, ax, ay, hand[0] + 150, hand[1] - 4);
  ctx.strokeStyle = 'rgba(232,200,144,0.7)'; ctx.lineWidth = 1.6; ctx.stroke(rope);
  const men = new Path2D();
  for (let k = 0; k < 7; k++) {
    const x = 6400 + k * 44, lean = -pull * 22, hx = x + lean, hy = by - 44;
    line(men, x - 7, by, x + lean * 0.5, by - 22); line(men, x + 9, by, x + lean * 0.5, by - 22); line(men, x + lean * 0.5, by - 22, hx, hy);
    line(men, hx, hy + 4, x + 16, by - 34); men.moveTo(hx + 4.5, hy - 6); men.arc(hx, hy - 6, 4.5, 0, PI * 2);
  }
  ctx.strokeStyle = 'rgba(255,190,130,0.75)'; ctx.lineWidth = 2; ctx.stroke(men);
  // the sledge the obelisk lay on
  const sl = new Path2D(); sl.rect(7300, by - 20, 260, 20); for (let x = 7340; x < 7560; x += 95) { sl.moveTo(x + 9, by - 4); sl.arc(x, by - 4, 9, 0, PI * 2); }
  ctx.fillStyle = WOOD; ctx.fill(sl); ctx.strokeStyle = 'rgba(224,168,88,0.5)'; ctx.lineWidth = 1.2; ctx.stroke(sl);
  // the wedge under the foot, and the mallet: in place, or knocked out
  const out = OB.st !== 'lying', wg = out ? poly([[6858, -724], [6900, -741], [6900, -757]]) : poly([[W.x - 16, W.y + 32], [W.x + 26, W.y + 32], [W.x + 26, W.y + 6]]);
  ctx.fillStyle = '#4a3214'; ctx.fill(wg); glow(ctx, wg, GOLD, GOLDC, 0.9, out ? 0.5 : 0.8 + 0.2 * sin(R.t * 4));
  const ml = new Path2D(); if (out) { line(ml, 6790, -700, 6842, -720); ml.rect(6838, -734, 16, 20); } else { line(ml, W.x - 14, W.y + 30, W.x - 30, W.y - 22); ml.rect(W.x - 42, W.y - 34, 26, 15); }
  ctx.strokeStyle = 'rgba(224,168,88,0.8)'; ctx.lineWidth = 2.4; ctx.stroke(ml);
}
// the obelisk itself: under its top face (the deck), thinner toward the tip, a column of signs down it
function drawObelisk(ctx, OB, obTop) {
  const a = OB.a, nx = sin(a), ny = -cos(a), s0 = -OB.foot, s1 = OB.len - OB.foot;
  const A = obTop(s0), B = obTop(s1), th0 = OB.th, th1 = 70;
  const body = poly([A, B, [B[0] - nx * th1, B[1] - ny * th1], [A[0] - nx * th0, A[1] - ny * th0]]);
  ctx.fillStyle = '#2e1d0d'; ctx.fill(body); glow(ctx, body, GOLD, GOLDC, 1.2, 0.8);
  // the signs, cut along its middle; near the tip it is still rough
  const g = new Path2D(), tx = cos(a), ty = sin(a);
  for (let s = s0 + 60; s < s1 - 150; s += 52) {
    const u = (s - s0) / (s1 - s0), th = th0 + (th1 - th0) * u, [x, y] = obTop(s), cx = x - nx * th * 0.5, cy = y - ny * th * 0.5, k = (s * 7 + 300) % 5 | 0;
    if (k === 0) { g.moveTo(cx + 8, cy); g.arc(cx, cy, 8, 0, PI * 2); }
    else if (k === 1) { line(g, cx - tx * 10, cy - ty * 10, cx + tx * 10, cy + ty * 10); line(g, cx - nx * 9, cy - ny * 9, cx + nx * 9, cy + ny * 9); }
    else if (k === 2) { g.moveTo(cx - tx * 9 - nx * 8, cy - ty * 9 - ny * 8); g.lineTo(cx + tx * 9, cy + ty * 9); g.lineTo(cx - tx * 9 + nx * 8, cy - ty * 9 + ny * 8); }
    else if (k === 3) { line(g, cx - nx * 10, cy - ny * 10, cx + nx * 10, cy + ny * 10); line(g, cx - nx * 10 + tx * 8, cy - ny * 10 + ty * 8, cx + nx * 10 + tx * 8, cy + ny * 10 + ty * 8); }
    else { g.moveTo(cx - tx * 8, cy - ty * 8); g.lineTo(cx + nx * 9, cy + ny * 9); g.lineTo(cx + tx * 8, cy + ty * 8); g.lineTo(cx - nx * 9, cy - ny * 9); g.closePath(); }
  }
  ctx.strokeStyle = 'rgba(255,214,140,0.42)'; ctx.lineWidth = 1.6; ctx.stroke(g);
  const band = new Path2D(), [bx, by] = obTop(s1 - 70); line(band, bx, by, bx - nx * 73, by - ny * 73);
  glow(ctx, band, '#ffe08a', '#ffffff', 1.3, 0.9);
  // the pyramidion: sheathed in gold, its small flat top the last place to stand
  const [qx, qy] = obTop(s1 + 14), pyr = poly([B, [qx - nx * 12, qy - ny * 12], [qx - nx * 58, qy - ny * 58], [B[0] - nx * th1, B[1] - ny * th1]]);
  ctx.fillStyle = '#6a4a14'; ctx.fill(pyr); glow(ctx, pyr, '#ffd86a', '#ffffff', 1.5, 1);
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,214,120,0.18)'; ctx.fill(pyr); ctx.globalCompositeOperation = 'source-over';
}
// a boat, under its deck: a reed boat (a bound crescent, prow low and stern high), or the quarry's barge with a block on it
function drawBoat(ctx, b) {
  const N = b.pl.chains[0].nodes, P = b.pl.nodes, A = P[N[0]], B = P[N[N.length - 1]], h = b.half;
  ctx.save(); ctx.translate((A.x + B.x) / 2, (A.y + B.y) / 2); ctx.rotate(Math.atan2(B.y - A.y, B.x - A.x));
  if (b.look === 'barge') {
    const blk = poly([[-h + 26, -2], [-h + 26, -58], [-h + 124, -58], [-h + 124, -2]]);
    ctx.fillStyle = '#261809'; ctx.fill(blk); ctx.strokeStyle = 'rgba(255,196,90,0.45)'; ctx.lineWidth = 1.3; ctx.stroke(blk);
    const rp = new Path2D(); line(rp, -h + 50, -58, -h + 44, 0); line(rp, -h + 100, -58, -h + 106, 0); ctx.strokeStyle = 'rgba(232,200,144,0.5)'; ctx.stroke(rp);
    const hull = poly([[-h - 14, -3], [h + 14, -3], [h - 6, 26], [-h + 10, 26]]);
    ctx.fillStyle = WOOD; ctx.fill(hull); glow(ctx, hull, '#e0a858', GOLDC, 1, 0.75);
    const pl = new Path2D(); line(pl, -h, 9, h + 4, 9); line(pl, h + 10, -3, h + 40, -50); ctx.strokeStyle = 'rgba(224,168,88,0.45)'; ctx.lineWidth = 1.4; ctx.stroke(pl);
  } else {
    const hull = new Path2D(); hull.moveTo(-h - 36, -26); hull.quadraticCurveTo(-h - 14, -2, -h + 8, 1); hull.lineTo(h - 8, 1); hull.quadraticCurveTo(h + 18, -4, h + 40, -46);
    hull.quadraticCurveTo(h + 26, 12, h - 18, 15); hull.lineTo(-h + 18, 15); hull.quadraticCurveTo(-h - 12, 12, -h - 36, -26); hull.closePath();
    ctx.fillStyle = '#3a2a10'; ctx.fill(hull); glow(ctx, hull, '#ffcf6a', GOLDC, 1, 0.75);
    const tie = new Path2D(); for (let x = -h + 14; x < h; x += 27) line(tie, x, 2, x - 3, 14); line(tie, h + 30, -26, h + 22, -18); line(tie, -h - 26, -15, -h - 20, -8);
    ctx.strokeStyle = 'rgba(255,214,140,0.5)'; ctx.lineWidth = 1.3; ctx.stroke(tie);
  }
  ctx.restore();
}
// the crocodile: a log, until its eyes open. Its head is at the left, where you land coming over
function drawCroc(ctx, C, t) {
  const N = C.pl.chains[0].nodes, n = C.pl.nodes[N[0]], x = n.x, y = n.y, len = C.half * 2, awake = C.st === 'wake' || C.st === 'snap';
  const body = poly([[x - 6, y + 2], [x + 30, y - 3], [x + len * 0.5, y - 5], [x + len, y - 1], [x + len + 70, y + 12], [x + len, y + 20], [x + 40, y + 22], [x - 6, y + 16]]);
  ctx.fillStyle = awake ? '#14200e' : '#2a1c0e'; ctx.fill(body); glow(ctx, body, awake ? '#9ad65a' : '#b08a50', awake ? '#f0ffd0' : '#ffe6c0', 1, 0.75);
  const sc = new Path2D(); for (let k = 0; k < 9; k++) { const sx = x + 44 + k * 24; sc.moveTo(sx - 7, y - 4); sc.lineTo(sx, y - (awake ? 12 : 7)); sc.lineTo(sx + 7, y - 4); }
  ctx.strokeStyle = awake ? 'rgba(154,214,90,0.7)' : 'rgba(176,138,80,0.55)'; ctx.lineWidth = 1.4; ctx.stroke(sc);
  // the jaws: the upper one lifts about its hinge, teeth along it
  const j = C.jaw, a = j * 0.62, hx = x + 46, hy = y + 4, R = (px, py) => [hx + (px - hx) * cos(a) - (py - hy) * sin(a), hy + (px - hx) * sin(a) + (py - hy) * cos(a)];
  const up = poly([R(hx, hy), R(x - 64, y + 9), R(x - 70, y + 3), R(x - 30, y - 5), R(x + 20, y - 6)]), lo = poly([[hx, hy + 2], [x - 62, y + 12], [x - 56, y + 20], [x + 30, y + 20]]);
  ctx.fillStyle = awake ? '#14200e' : '#2a1c0e'; ctx.fill(lo); ctx.fill(up); glow(ctx, up, awake ? '#9ad65a' : '#b08a50', '#f0ffd0', 1, 0.8);
  if (j > 0.05) { const th = new Path2D(); for (let k = 0; k < 6; k++) { const [ax, ay] = R(x - 56 + k * 17, y + 7), [bx, by] = R(x - 52 + k * 17, y + 15); line(th, ax, ay, bx, by); const lx = x - 54 + k * 16; line(th, lx, y + 12, lx + 3, y + 5); } ctx.strokeStyle = 'rgba(255,255,230,0.9)'; ctx.lineWidth = 1.6; ctx.stroke(th); }
  if (awake || C.st === 'dive') { const [ex, ey] = R(x + 8, y - 7), e = ell(ex, ey, 4.5, 3.5, 8); ctx.fillStyle = '#ffd040'; ctx.fill(e); glow(ctx, e, '#ffb020', '#ffffff', 1, 0.7 + 0.3 * sin(t * 20)); }
}
// the shaduf's weight, its rope and its bucket (the pole is its deck, drawn as a pole)
function drawShaduf(ctx, SH, a, L, T, full) {
  const lx = SH.px - cos(a) * SH.short, ly = SH.py - sin(a) * SH.short, rx = SH.px + cos(a) * SH.long, ry = SH.py + sin(a) * SH.long;
  // the long arm (not a deck: only the short arm is stood on), tapering to the bucket's end
  const nx = -sin(a), ny = cos(a), arm = poly([[SH.px + nx * 5, SH.py + ny * 5], [rx + nx * 3, ry + ny * 3], [rx - nx * 3, ry - ny * 3], [SH.px - nx * 5, SH.py - ny * 5]]);
  ctx.fillStyle = '#1c1308'; ctx.fill(arm); glow(ctx, arm, '#e0a858', GOLDC, 1, 0.8);
  const wt = ell(lx - 4, ly + 30, 34, 28, 9, 0.3); ctx.fillStyle = '#3a2412'; ctx.fill(wt); glow(ctx, wt, '#e0a858', GOLDC, 1, 0.7);
  const sway = sin(T * 1.6) * 6, by = ry + 200, rope = new Path2D(); rope.moveTo(rx, ry); rope.quadraticCurveTo(rx + sway * 0.4, (ry + by) / 2, rx + sway, by);
  ctx.strokeStyle = 'rgba(232,200,144,0.75)'; ctx.lineWidth = 1.5; ctx.stroke(rope);
  const bk = poly([[rx + sway - 17, by], [rx + sway + 17, by], [rx + sway + 11, by + 30], [rx + sway - 11, by + 30]]);
  ctx.fillStyle = '#3a2412'; ctx.fill(bk); glow(ctx, bk, '#e0a858', GOLDC, 0.9, 0.75);
  // full: water brimming and dripping from it; dry: an empty pot
  if (full) {
    const w = new Path2D(); line(w, rx + sway - 13, by + 5, rx + sway + 13, by + 5); glow(ctx, w, '#4fe6e0', '#ffffff', 1.1, 1);
    ctx.fillStyle = 'rgba(120,240,235,0.8)'; for (let k = 0; k < 3; k++) { const ph = (T * 1.7 + k / 3) % 1; ctx.fillRect(rx + sway - 6 + k * 6, by + 30 + ph * 40, 1.6, 4); }
  }
}
// an ibis: white, black at the wingtips, the long bill curved down
function drawIbis(ctx, x, y, t, a, stand = false) {
  if (a <= 0.02) return;
  ctx.save(); ctx.translate(x, y);
  // standing (on a post): wings folded, legs down to it
  if (stand) { const lg = new Path2D(); line(lg, -2, 5, -4, 26); line(lg, 3, 5, 5, 26); ctx.strokeStyle = '#1a1016'; ctx.lineWidth = 2; ctx.globalAlpha = a; ctx.stroke(lg); ctx.globalAlpha = 1; }
  const fl = stand ? -0.1 + 0.04 * sin(t * 2) : sin(t * 8), body = poly([[-17, 2], [-5, -5], [9, -5], [16, -1], [9, 5], [-6, 6]]);
  const wing = poly([[-7, -3], [7, -3], [-2, -12 - 22 * fl], [-15, -8 - 15 * fl]]), tip = poly([[-2, -12 - 22 * fl], [-15, -8 - 15 * fl], [-11, -14 - 22 * fl]]);
  ctx.globalAlpha = a; ctx.fillStyle = '#f2e6d0'; ctx.fill(body); ctx.fillStyle = 'rgba(255,244,220,0.8)'; ctx.fill(wing); ctx.fillStyle = '#1a1016'; ctx.fill(tip); ctx.globalAlpha = 1;
  const ln = new Path2D(); ln.moveTo(14, -2); ln.lineTo(24, -9); ln.lineTo(29, -8); ln.quadraticCurveTo(38, -6, 42, 4); line(ln, -15, 3, -32, 8); line(ln, -15, 4, -31, 11);
  ctx.strokeStyle = '#1a1016'; ctx.lineWidth = 2.2; ctx.globalAlpha = a; ctx.stroke(ln); ctx.globalAlpha = 1;
  glow(ctx, body, '#fff0cc', '#ffffff', 0.9, 0.85 * a); glow(ctx, wing, '#fff0cc', '#ffffff', 0.7, 0.7 * a);
  ctx.restore();
}
// the scaffold the beam is part of: a second upright on the ledge, the pole run on up as a mast with stays to
// the beam's ends, knee braces under it, legs down to the benches under the far arm, lashings at the joints, and
// a hoist's pulley and hook at the near end (the beam was a bare plank across the sky). Behind: not stood on
function drawScaffold(ctx, t) {
  const wood = new Path2D(), thin = new Path2D(), rope = new Path2D(), lash = new Path2D();
  line(wood, 5290, -462, 5290, -720);                                   // the mast, over the pole
  line(wood, 5140, -70, 5140, -452);                                    // a second upright, at the ledge's edge
  line(wood, 5560, -168, 5560, -452); line(wood, 5760, -266, 5760, -452);   // legs to the second and third benches
  line(thin, 5290, -240, 5040, -440); line(thin, 5140, -250, 5000, -440);    // knee braces under the near arm
  line(thin, 5290, -240, 5520, -440); line(thin, 5560, -300, 5700, -440);    // and under the far arm
  line(thin, 5140, -110, 5290, -300); line(thin, 5290, -110, 5140, -300);    // crossed between the uprights
  line(thin, 5560, -200, 5760, -420); line(thin, 5760, -300, 5560, -420);
  line(rope, 5290, -706, 4940, -452); line(rope, 5290, -706, 5774, -452);   // the stays
  for (const [x, y] of [[5140, -444], [5290, -444], [5560, -444], [5760, -444], [5290, -700]]) { line(lash, x - 9, y - 9, x + 9, y + 9); line(lash, x + 9, y - 9, x - 9, y + 9); }
  ctx.lineCap = 'round';
  ctx.strokeStyle = WOOD; ctx.lineWidth = 9; ctx.stroke(wood); glow(ctx, wood, 'rgba(224,168,88,0.7)', GOLDC, 0.75, 0.5);
  ctx.strokeStyle = WOOD; ctx.lineWidth = 5; ctx.stroke(thin); ctx.strokeStyle = 'rgba(224,168,88,0.3)'; ctx.lineWidth = 1.2; ctx.stroke(thin);
  ctx.strokeStyle = 'rgba(232,200,144,0.55)'; ctx.lineWidth = 1.4; ctx.stroke(rope);
  ctx.strokeStyle = 'rgba(255,220,150,0.7)'; ctx.lineWidth = 1.6; ctx.stroke(lash);
  // the hoist at the near end: a pulley, its rope down and a hook swinging a little
  const sw = sin(t * 1.3) * 5, hk = new Path2D();
  hk.moveTo(4952, -432); hk.arc(4944, -432, 8, 0, PI * 2);
  line(hk, 4936, -432, 4936 + sw * 0.5, -330); line(hk, 4952, -432, 4952 + sw * 0.5, -360);
  hk.moveTo(4936 + sw, -322); hk.arc(4944 + sw, -322, 8, PI, PI * 0.15, true);
  ctx.strokeStyle = 'rgba(232,200,144,0.8)'; ctx.lineWidth = 1.8; ctx.stroke(hk);
  ctx.lineCap = 'butt';
}
// the far quay's face: the flood's marks cut in it, a line for each cubit, and a mooring post on its top
function drawQuayMarks(ctx, x, Lb) {
  const p = new Path2D();
  for (let k = 0; k < 8; k++) { const y = 28 + k * 52, w = k % 2 ? 10 : 20; line(p, x + 4, y, x + 4 + w, y); }
  ctx.strokeStyle = 'rgba(79,230,224,0.45)'; ctx.lineWidth = 1.6; ctx.stroke(p);
  const post = poly([[x + 30, 0], [x + 30, -34], [x + 34, -40], [x + 42, -40], [x + 46, -34], [x + 46, 0]]);
  ctx.fillStyle = STONE; ctx.fill(post); glow(ctx, post, 'rgba(255,196,90,0.7)', GOLDC, 0.7, 0.55);
}
// the end of the roof: the temple's back pylon, so its wall is a tower's face, not a line on its own
function drawEndPylon(ctx, g) {
  const top = g - 700, body = poly([[10000, g + 420], [10000, top + 40], [10012, top + 26], [10016, top], [10330, top], [10334, top + 26], [10346, top + 40], [10346, g + 420]]);
  ctx.fillStyle = '#1e1208'; ctx.fill(body); glow(ctx, body, 'rgba(255,196,90,0.55)', GOLDC, 0.8, 0.45);
  const c = new Path2D(); line(c, 10010, top + 40, 10336, top + 40);
  for (let y = top + 100; y < g; y += 64) line(c, 10024, y, 10024 + 80 + (y * 7) % 120, y);
  // a sun disc with wings over its cornice
  c.moveTo(10189, top + 70); c.arc(10173, top + 70, 16, 0, PI * 2);
  c.moveTo(10155, top + 70); c.quadraticCurveTo(10100, top + 58, 10064, top + 74); c.moveTo(10191, top + 70); c.quadraticCurveTo(10246, top + 58, 10282, top + 74);
  ctx.strokeStyle = 'rgba(255,196,90,0.4)'; ctx.lineWidth = 1.6; ctx.stroke(c);
}
// a seated statue with a mantis's head, hands on its knees; dir 1 faces right
function drawStatue(ctx, x, y0, dir, k = 0.64) {
  ctx.save(); ctx.translate(x, y0); ctx.scale(k, k); x = 0; const y = 0;
  const X = v => x + v * dir, P = pts => poly(pts.map(([a, b]) => [X(a), y + b]));
  const throne = P([[-70, 0], [-70, -150], [-44, -150], [-44, -96], [56, -96], [56, 0]]);
  const fig = P([[-40, -96], [-40, -236], [-22, -262], [4, -262], [16, -236], [14, -150], [58, -150], [64, -128], [64, -20], [78, -20], [78, 0], [40, 0], [40, -96]]);
  // the head sits on its neck, the neck in a broad collar on the shoulders (it was a triangle over them by its point)
  const head = P([[-36, -316], [28, -316], [-6, -248]]);
  const collar = P([[-40, -250], [-24, -266], [6, -266], [22, -250], [10, -236], [-28, -236]]);
  ctx.fillStyle = STONE; ctx.fill(throne); ctx.fill(fig); ctx.fill(head); ctx.fill(collar);
  glow(ctx, throne, 'rgba(255,196,90,0.6)', GOLDC, 0.9, 0.5); glow(ctx, fig, GOLD, GOLDC, 1, 0.65); glow(ctx, head, GOLD, GOLDC, 1.1, 0.8); glow(ctx, collar, GOLD, GOLDC, 1, 0.75);
  const d = new Path2D(); line(d, X(-18), y - 318, X(-40), y - 370); line(d, X(8), y - 318, X(-8), y - 374); line(d, X(-10), y - 222, X(40), y - 150);
  line(d, X(-30), y - 244, X(14), y - 244);   // the collar's rows
  ctx.strokeStyle = 'rgba(255,196,90,0.6)'; ctx.lineWidth = 2; ctx.stroke(d);
  for (const ex of [-22, 14]) { const e = ell(X(ex), y - 304, 6, 5, 8); ctx.fillStyle = '#bfffe0'; ctx.fill(e); glow(ctx, e, '#6affb0', '#ffffff', 0.8, 0.9); }
  ctx.restore();
}
// the pylon's flank: the gods in a row, each with its own head, and one of them a mantis's
function drawGods(ctx, R, x0, x1, top, base, g0, g1) {
  const p = new Path2D(), m = new Path2D(), n = 6, w = (x1 - x0 - 80) / n, y0 = base - 70, H = 330;
  line(p, x0 + 26, y0 + 22, x1 - 26, y0 + 22); line(p, x0 + 26, y0 - H - 60, x1 - 26, y0 - H - 60);
  // the cornice band along each tower's top (not across the gateway's dip between them)
  line(p, x0 + 26, top + 34, g0 - 40, top + 34); line(p, g1 + 40, top + 34, x1 - 26, top + 34);
  for (let x = x0 + 40; x < x1 - 30; x += 22) if (x < g0 - 40 || x > g1 + 40) line(p, x, top + 34, x, top + 50);
  for (let k = 0; k < n; k++) {
    const q = k === 3 ? m : p, x = x0 + 40 + w * (k + 0.5), s = H / 330;
    // the body, striding left to right: legs, kilt, torso, one arm forward with a staff, one back
    line(q, x - 14, y0, x - 6, y0 - 120 * s); line(q, x + 20, y0, x + 6, y0 - 120 * s); line(q, x - 14, y0, x - 2, y0); line(q, x + 20, y0, x + 32, y0);
    q.moveTo(x - 12, y0 - 110 * s); q.lineTo(x + 14, y0 - 110 * s); q.lineTo(x + 8, y0 - 160 * s); q.lineTo(x - 8, y0 - 160 * s); q.closePath();
    q.moveTo(x - 8, y0 - 160 * s); q.lineTo(x - 18, y0 - 232 * s); q.lineTo(x + 18, y0 - 232 * s); q.lineTo(x + 8, y0 - 160 * s);
    line(q, x + 18, y0 - 228 * s, x + 40, y0 - 186 * s); line(q, x - 18, y0 - 228 * s, x - 24, y0 - 150 * s);
    line(q, x, y0 - 232 * s, x, y0 - 250 * s);
    const hy = y0 - 268 * s;
    if (k === 3) {
      // the mantis: a wide triangle of a head, eyes at its corners, antennae, and a flower in its hand
      q.moveTo(x - 24, hy - 16); q.lineTo(x + 24, hy - 16); q.lineTo(x + 3, hy + 20); q.closePath();
      q.moveTo(x - 12, hy - 9); q.arc(x - 17, hy - 9, 5, 0, PI * 2); q.moveTo(x + 22, hy - 9); q.arc(x + 17, hy - 9, 5, 0, PI * 2);
      line(q, x - 8, hy - 16, x - 22, hy - 54); line(q, x + 8, hy - 16, x + 26, hy - 52);
      line(q, x + 40, y0 - 186 * s, x + 40, y0 - 236 * s); for (const a of [-2.2, -1.57, -0.94]) line(q, x + 40, y0 - 236 * s, x + 40 + cos(a) * 20, y0 - 236 * s + sin(a) * 20);
    } else {
      line(q, x + 40, y0 - 120 * s, x + 40, y0 - 262 * s);   // the staff
      if (k === 0) { q.moveTo(x - 14, hy + 12); q.lineTo(x - 12, hy - 14); q.lineTo(x + 8, hy - 16); q.lineTo(x + 28, hy - 2); q.lineTo(x + 10, hy); q.lineTo(x + 8, hy + 12); q.closePath(); }             // the falcon
      else if (k === 1) { q.moveTo(x - 12, hy + 12); q.lineTo(x - 12, hy - 12); q.lineTo(x + 6, hy - 14); q.quadraticCurveTo(x + 34, hy - 12, x + 40, hy + 18); q.quadraticCurveTo(x + 26, hy - 2, x + 8, hy + 2); q.lineTo(x + 8, hy + 12); q.closePath(); }   // the ibis
      else if (k === 2) { q.moveTo(x - 12, hy + 12); q.lineTo(x - 12, hy - 12); q.lineTo(x - 8, hy - 44); q.lineTo(x, hy - 16); q.lineTo(x + 34, hy - 4); q.lineTo(x + 32, hy + 4); q.lineTo(x + 8, hy + 6); q.lineTo(x + 8, hy + 12); q.closePath(); }      // the jackal
      else if (k === 4) { q.moveTo(x + 14, hy - 2); q.arc(x, hy - 2, 15, 0, PI * 2); q.moveTo(x + 15, hy - 34); q.arc(x, hy - 34, 15, 0, PI * 2); }                                                              // the lioness, the sun on her head
      else { q.moveTo(x - 12, hy + 12); q.lineTo(x - 12, hy - 12); q.lineTo(x + 12, hy - 14); q.lineTo(x + 24, hy + 2); q.lineTo(x + 8, hy + 12); q.closePath(); q.moveTo(x - 2, hy - 12); q.quadraticCurveTo(x - 30, hy - 22, x - 24, hy + 4); q.quadraticCurveTo(x - 14, hy + 8, x - 16, hy - 4); }   // the ram
    }
  }
  ctx.strokeStyle = 'rgba(255,196,90,0.42)'; ctx.lineWidth = 2; ctx.stroke(p);
  ctx.strokeStyle = 'rgba(255,214,130,0.62)'; ctx.lineWidth = 2.2; ctx.stroke(m);
  // what the mantis lights as it passes: all of it, and that one brightest
  if (R.lit) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = R.lit.style; ctx.lineWidth = 2.4; ctx.stroke(p); ctx.lineWidth = 3.4; ctx.stroke(m); ctx.globalCompositeOperation = 'source-over'; }
}

export default {
  id: 'nile', name: 'THE NILE',
  par: 74,                       // the scripted run from the bank (tools/worlds/nile.mjs, nilefull): 46.3 s, and about 27 for the road there, riding the flood up to the far quay
  calm: 'nile',
  ambience: 'marsh',
  // gold dusk: violet overhead going through rose to gold on the water; sandstone the colour
  // of honey with bright edges; the river dark blue-green, its line turquoise
  theme: {
    sky: [[0, '#120826'], [0.38, '#35143e'], [0.64, '#7c2c46'], [0.83, '#dc783a'], [1, '#ffd47c']],
    body: 'sun', stars: false, clouds: true, particles: 'fireflies', layerVPar: 0.3, streaks: true,
    layerCol: ['#3c1c30', '#2c1424', '#1e0d18'], layerEdge: ['rgba(255,190,120,0.12)', 'rgba(255,200,130,0.17)', 'rgba(255,210,140,0.22)'], haze: '130,52,44',
    layerGlow: 'rgba(255,224,150,',
    greenCol: ['#6c3a38', '#54292e', '#3c1c24'], roofCol: ['rgba(255,214,140,0.45)', 'rgba(255,224,160,0.7)', 'rgba(255,232,176,0.9)'], bloomCol: ['rgba(120,230,140,0.4)', 'rgba(120,230,140,0.6)', 'rgba(130,240,150,0.8)'],
    stemFill: '#1c1308', stemEdge: '#e0a858', stemCore: '#fff0d0',
    leafFill: '#0c2416', leafEdge: '#5ee08a', leafCore: '#e0ffe8', vein: 'rgba(94,224,138,0.35)',
    bladeEdge: '#9ee05a', bladeCore: '#f2ffd0', vineEdge: '#e8c890',
    padFill: '#0e3020', padEdge: '#6affb0', padCore: '#e0fff0',
    ground: 'rock', paving: 'stone', groundFill: '#241608', groundEdge: '#ffc45a', groundCore: '#fff4d6', tuft: 'rgba(150,220,110,0.35)',
    water: 'rgba(8,26,54,0.9)', waterEdge: '#4fe6e0', waterCore: '#e0fffb', glint: '255,200,120',
    facet: 'rgba(224,168,88,0.22)', cattail: '#5a3a16', cattailEdge: '#ffc870',
    banner: '#ffd27a', island: '#241608', islandEdge: 'rgba(255,196,90,0.5)',
    palmEdge: '#b8964a', palmCore: '#f4e0b0',   // dusk on the fronds: gold-olive, so the mantis's green is its own
  },
  air: { mist: '255,190,120', mistA: 0.05, rays: '255,214,140', raysA: 0.05, lantern: '255,240,200' },
  bloom: ['#ffe08a', '#6ab8ff', '#fff6d8'],
  // far off: pyramids and dunes; nearer, palms, a sail on the river, a pair of obelisks; nearest, palms and papyrus
  layerItem(L, rnd, x) {
    const r = rnd();
    if (L === 0) return r < 0.2 ? { kind: 'pyr', x, h: 260 + rnd() * 380, ph: rnd() * 6 } : { kind: 'hills', x, w: 700 + rnd() * 700, h: 60 + rnd() * 110, ph: rnd() * 6 };
    if (L === 1) return r < 0.4 ? { kind: 'farpalm', x, h: 150 + rnd() * 140, lean: (rnd() - 0.5) * 0.5, ph: rnd() * 6 } : r < 0.55 ? { kind: 'sail', x, s: 0.8 + rnd() * 0.6, ph: rnd() * 6 } : r < 0.66 ? { kind: 'obel', x, h: 200 + rnd() * 120, ph: rnd() * 6 } : { kind: 'hills', x, w: 400 + rnd() * 500, h: 40 + rnd() * 60, ph: rnd() * 6 };
    return r < 0.5 ? { kind: 'farpalm', x, h: 120 + rnd() * 140, lean: (rnd() - 0.5) * 0.6, ph: rnd() * 6 } : r < 0.85 ? { kind: 'papy', x, h: 70 + rnd() * 80, ph: rnd() * 6 } : { kind: 'hills', x, w: 300 + rnd() * 300, h: 24 + rnd() * 30, ph: rnd() * 6 };
  },
  layerPath(fill, edge, glowP, it, x, t, xp) {
    if (it.kind === 'pyr') {
      const h = it.h, w = h * 0.78;
      fill.moveTo(x - w, 0); fill.lineTo(x, -h); fill.lineTo(x + w, 0); fill.closePath();
      edge.moveTo(x - w, 0); edge.lineTo(x, -h); edge.lineTo(x + w * 0.22, 0); edge.moveTo(x, -h); edge.lineTo(x + w, 0);
      xp.roof.moveTo(x - w * 0.09, -h * 0.91); xp.roof.lineTo(x, -h); xp.roof.lineTo(x + w * 0.09, -h * 0.91); xp.roof.closePath();   // the gilded cap
      return true;
    }
    if (it.kind === 'sail') {
      const s = it.s, y = sin(t * 0.8 + it.ph) * 2;
      fill.moveTo(x - 46 * s, y - 4); fill.quadraticCurveTo(x, y + 10 * s, x + 50 * s, y - 12 * s); fill.lineTo(x + 30 * s, y + 6 * s); fill.lineTo(x - 30 * s, y + 6 * s); fill.closePath();
      edge.moveTo(x, y); edge.lineTo(x + 4 * s, y - 110 * s);
      xp.roof.moveTo(x - 30 * s, y - 14 * s); xp.roof.lineTo(x + 26 * s, y - 118 * s); xp.roof.quadraticCurveTo(x + 24 * s, y - 60 * s, x + 34 * s, y - 16 * s); xp.roof.closePath();   // a lateen sail, catching the last light
      return true;
    }
    if (it.kind === 'obel') {
      for (const [dx, k] of [[0, 1], [70, 0.9]]) { const h = it.h * k, w = 9; fill.moveTo(x + dx - w, 0); fill.lineTo(x + dx - w * 0.6, -h); fill.lineTo(x + dx, -h - 16); fill.lineTo(x + dx + w * 0.6, -h); fill.lineTo(x + dx + w, 0); fill.closePath(); glowP.moveTo(x + dx + 3, -h - 12); glowP.arc(x + dx, -h - 12, 3, 0, PI * 2); }
      fill.moveTo(x + 110, 0); fill.lineTo(x + 122, -it.h * 0.62); fill.lineTo(x + 250, -it.h * 0.62); fill.lineTo(x + 262, 0); fill.closePath();   // the pylon behind them
      edge.moveTo(x + 122, -it.h * 0.62); edge.lineTo(x + 250, -it.h * 0.62);
      return true;
    }
    if (it.kind === 'papy') {
      for (let k = -2; k <= 2; k++) {
        const a = -PI / 2 + k * 0.16 + sin(t * 0.6 + it.ph + k) * 0.03, h = it.h * (1 - abs(k) * 0.12), tx = x + k * 5 + cos(a) * h, ty = sin(a) * h;
        edge.moveTo(x + k * 5, 0); edge.lineTo(tx, ty);
        for (let q = -2; q <= 2; q++) { edge.moveTo(tx, ty); edge.lineTo(tx + cos(a + q * 0.5) * 13, ty + sin(a + q * 0.5) * 13); }
      }
      return true;
    }
    return false;
  },
  /* In D, the harmonic minor's fifth mode in flavour (the raised seventh over a D drone):
       nile      plucked, a reed over it, hand drums: the river going by
       flood     the same, fuller, as the water tops out: a choir under it, kettledrums
       obelisk   the gangs' work song: drums on the pull, brass, in on a crash */
  moods: {
    nile: { bpm: 92, steps: 16, root: 62, mode: 'harmonic', prog: [0, 0, 3, 4, 0, 5, 4, 0],
      lead: { inst: 'pulse12', oct: 1, rhythm: 'x..x..x...x.x...', vol: 0.3 },
      bass: { inst: 'tri', pat: 'R.....5.R.......', vol: 0.52 },
      comp: { inst: 'pluck', kind: 'arp', pat: 'x.xx.xx.x.xx.xx.', vol: 0.2 },
      drums: { conga: 'x..x..x...x..x..', shaker: '..x...x...x...x.' }, echo: 0.3 },
    flood: { bpm: 92, steps: 16, root: 62, mode: 'harmonic', prog: [0, 0, 3, 4, 0, 5, 4, 0],
      lead: { inst: 'pulse12', oct: 1, rhythm: 'x..x..x.x.x.x.x.', vol: 0.32 },
      bass: { inst: 'tri', pat: 'R..R..5.R..R..5.', vol: 0.56 },
      comp: { inst: 'pluck', kind: 'arp', pat: 'xxxxxxxxxxxxxxxx', vol: 0.2 },
      pad: { inst: 'choir', vol: 0.2 },
      drums: { conga: 'x..x..x...x..x..', shaker: 'x.x.x.x.x.x.x.x.', timp: 'x.......x.......' }, echo: 0.34 },
    obelisk: { bpm: 108, steps: 16, root: 62, mode: 'harmonic', prog: [0, 0, 5, 4, 0, 3, 5, 4], enter: 'crash',
      lead: { inst: 'brass', oct: 1, rhythm: 'x...x.x.x...x.xx', vol: 0.32 },
      bass: { inst: 'bass', pat: 'R..R..R.R..R..5.', vol: 0.5 },
      comp: { inst: 'brass', kind: 'chord', pat: 'x.......x.......', vol: 0.18 },
      pad: { inst: 'choir', vol: 0.14 },
      drums: { kick: 'x..x..x.x..x..x.', tom: 'x...x...x...x.xx', shaker: '..x...x...x...x.' }, echo: 0.22 },
  },
  sections: [['the dunes', -8380, -5600], ['the avenue', -5640, -3700, [-5630, -460]], ['the court', -3760, -1900, [-3750, -460]], ['the village', -1900, 80, [-1890, -460]], ['the bank', 80, 1300, [90, -460]], ['the crossing', 1300, 4120, [1310, -460]], ['the quarry', 4120, 6500, [4130, -460]], ['the obelisk', 6500, 9100, [6510, -1120]], ['to the door', 9100, 9700, [9110, -1520]]],
  build,
};
