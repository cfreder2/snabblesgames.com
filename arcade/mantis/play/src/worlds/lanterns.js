/*
 * THE LANTERN GARDEN. Level 12: Edo Japan, a summer festival night. Indigo, vermilion
 * gates, paper light, a full moon on a pond. Built on the map by height: 2,000 up from the
 * gate to the shrine.
 *
 *   0  the road up       x -7,900 to -700: rice terraces and a water wheel, a deer scarer that
 *                        throws you, a river with five arches, a post town (lanterns-road.js)
 *   1  the gate          the school with its paper screen, the great gate, one lantern on a
 *                        post to learn on (it lifts you to the gate's lintel), a bamboo grove:
 *                        one cane to learn on, one that bows right over the water
 *   2  the pond          koi. LOW the stepping stones and the drum bridge; MIDDLE bamboo to
 *                        bamboo; HIGH four lanterns on poles, lit in turn, a rising stair
 *                        with fireflies between. Then the garden's rocks up to a second,
 *                        higher pond, and up again
 *   3  the pagoda        first the terrace's wall, too smooth to climb: a lantern at its foot
 *                        is the way up (strike it, or stand on it till it lights: the rule,
 *                        needed). Then five roofs, each eave a ledge (a jump up through each:
 *                        the low way up it). LOW straight past it and up the bank; MIDDLE a lantern at
 *                        an eave lifts you two roofs at a time; HIGH the wind chimes: strike
 *                        one and a ring of prey flies out (one on a post, first, to learn on)
 *   4  the dragon dance  a paper dragon 700 long waits at the head of the street, where the
 *                        street becomes a canal. Step onto its tail and it goes: over the
 *                        water and the floating stalls, weaving, you running its back, under
 *                        two ropes of lanterns hung low (jump them, or be swept off into the
 *                        canal and back to its tail); at the festival tower it rears, its head
 *                        by the tower's top, and looks back at you. It is the only way over
 *   5  the fireworks     three rockets in a rack up there. Strike the fuse, and reach for
 *                        each rocket as it comes by (strike or jump): the first takes you up
 *                        its arc, at the top the second comes by, and the third bursts over
 *                        the shrine and drops you on its roof. Miss one and you come down by
 *                        the stair
 *   6  the shrine        the flower, under the burst. (LOW: the stair through the gates, and
 *                        a lantern up the hill's smooth wall: the long way)
 *
 * THE RULE. A paper lantern, struck, lights and rises slowly, and carries whoever is on it;
 * it stops at what it was hung to reach, waits a little, flickers, goes out, and is back on
 * its hook. One over the pond has nothing above it: twelve seconds, all the way up. And
 * bamboo: so soft and long that it bows right over under you and sets you down a long way
 * off; jump from it while it is bent and it throws you.
 *
 * What it says, for whoever looks: the school by the gate teaches the mantis form, and the
 * teacher's shadow on the paper screen is not a person's. Behind the grove, in the first
 * minute, another mantis leaves by a flower. Secrets: behind the screen (the school's upper
 * floor, from the gate's lintel); the petal (the lantern over the moon in the pond, ridden
 * to its very top: a cloud).
 *
 * Nothing here needed the engine changed. What it does for itself, in update: the lanterns
 * (movers), the chimes' prey, the dragon (a driven chain), the rockets (driven chains nothing
 * lands on, taken hold of with the mantis's own startGrab), the throw from bent bamboo, and
 * the step down from the dragon's head (the end of a driven chain is an end: only a jump
 * leaves it).
 */
import { makeStem, makeBlade, makeGround, makePad, makeDriven } from '../plants.js';
import { makeBug, makeFish } from '../bugs.js';
import { makeMover } from '../traps.js';
import { glow } from '../draw.js';   // used only inside functions (a cycle: never at load)
import { drawOther } from '../figure.js';
import { buildRoad, ROADA, ROADB, ROAD0, drawRoadSky, drawRoadBack, drawRoadMid, drawRoadFront } from './lanterns-road.js';

const { sin, cos, min, max, abs, hypot, PI, floor, exp } = Math;
const smooth = u => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
const hash = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };

// the heights of the garden (y is down: up is negative)
const W0 = 40, UP = -380, UW = -342, TER = -800, STR = -1200, HILL = -2000;
const PC = 6050;                                                 // the pagoda's middle
const ROOF = k => ({ y: TER - 140 * k, hw: 440 - 50 * k });      // its roofs, 1 (lowest) to 5
const DR = { N: 15, SEG: 50, X0: 7020, X1: 8670, T: 8.5, WAVE: 46 };   // (X1: reared, its head is just short of the tower: its neck went up through the striped cloth)
// the ropes of lanterns hung low over the canal: the dragon dances under them, and whoever is
// standing on its back as one comes by is swept off into the water. Jump them
const ROPES = [7960, 8560], CANAL_Y = -1160;   // the dragon: its tail's run, the seconds it takes
const YAG = { x0: 9330, x1: 9690, y: -1700 };                    // the festival tower's top
const RACK = { x: 9620, y: -1800 };                              // the rockets' heads, standing in their rack
const SHRINE = { x0: 11580, x1: 12160, y: HILL - 140 };          // the shrine's roof
const TWALL = 4560, SWALL = 10980, WALLS = [[TWALL, UP, TER], [SWALL, STR - 300, HILL]];                                // the terrace's wall, the hill's: each a lantern's climb
const SCH = 130;                                                  // the school, drawn about x = -340: moved this far right, to be seen from the start
const VER = '#ff5236', VERC = '#ffd9c4', GOLD = '#ffc45a', PAPER = '#fff0cc', WOOD = '#1b0d12', LACQ = '#2c0a0e';

/* ---------------------------------------------------------------- what is drawn of people and mantises */
// an upright mantis, feet at (x, y), s: scale (1: about 110 tall), f: the way it faces, look: -1..1 the head turned
function mantisPath(p, x, y, s, f = 1, look = 0) {
  const X = a => x + a * s * f, Y = b => y - b * s;
  p.moveTo(X(-50), Y(20)); p.lineTo(X(-10), Y(44)); p.lineTo(X(-2), Y(32)); p.closePath();          // the abdomen
  p.moveTo(X(-6), Y(36)); p.lineTo(X(8), Y(88));                                                     // the long thorax
  const hx = 9 - 4 * look, hy = 98;
  p.moveTo(X(hx - 10), Y(hy + 7)); p.lineTo(X(hx + 10), Y(hy + 7)); p.lineTo(X(hx - 3 * look), Y(hy - 9)); p.closePath();   // the head: a triangle
  p.moveTo(X(hx - 6), Y(hy + 7)); p.lineTo(X(hx - 14), Y(hy + 28)); p.moveTo(X(hx + 6), Y(hy + 7)); p.lineTo(X(hx + 15), Y(hy + 26));
  p.moveTo(X(6), Y(80)); p.lineTo(X(27), Y(64)); p.lineTo(X(19), Y(90)); p.lineTo(X(31), Y(82));     // the forelegs, folded
  p.moveTo(X(-4), Y(42)); p.lineTo(X(9), Y(21)); p.lineTo(X(5), Y(0));
  p.moveTo(X(-10), Y(38)); p.lineTo(X(-23), Y(19)); p.lineTo(X(-27), Y(0));
}
// a student in the mantis stance: knees bent, both hands raised and hooked. ph: where in the form
function studentPath(p, x, y, s, ph) {
  const dip = 5 * sin(ph), X = a => x + a * s, Y = b => y - (b - dip * (b > 30 ? 1 : 0)) * s, r = 9 * s;
  p.moveTo(X(-22), Y(0)); p.lineTo(X(-14), Y(30)); p.lineTo(X(-2), Y(52)); p.lineTo(X(16), Y(28)); p.lineTo(X(24), Y(0));   // the legs, wide
  p.moveTo(X(-2), Y(52)); p.lineTo(X(2), Y(92));                                                                            // the back
  const a = 6 * sin(ph + 1);
  p.moveTo(X(2), Y(86)); p.lineTo(X(22), Y(78 + a)); p.lineTo(X(30), Y(100 + a)); p.lineTo(X(40), Y(92 + a));                // the leading arm, the hand a hook
  p.moveTo(X(2), Y(84)); p.lineTo(X(14), Y(64 - a)); p.lineTo(X(26), Y(76 - a)); p.lineTo(X(33), Y(68 - a));
  p.moveTo(X(4) + r, Y(104)); p.arc(X(4), Y(104), r, 0, PI * 2);
}

/* ---------------------------------------------------------------- the far silhouettes */
function layerItem(L, rnd, x) {
  const r = rnd();
  if (L === 0) return r < 0.5 ? { kind: 'hills', x, w: 600 + rnd() * 600, h: 150 + rnd() * 200, ph: rnd() * 6 } : { kind: 'peak', x, h: 300 + rnd() * 380, w: 420 + rnd() * 420, ph: rnd() * 6 };
  if (L === 1) {
    if (r < 0.2) return { kind: 'farpagoda', x, h: 200 + rnd() * 170, n: 3 + floor(rnd() * 3), ph: rnd() * 6 };
    if (r < 0.4) return { kind: 'fartorii', x, h: 70 + rnd() * 60, ph: rnd() * 6 };
    return { kind: 'pine', x, h: 150 + rnd() * 190, lean: (rnd() - 0.5) * 0.5, ph: rnd() * 6 };
  }
  if (r < 0.34) return { kind: 'sakura', x, h: 90 + rnd() * 90, w: 80 + rnd() * 70, ph: rnd() * 6 };
  if (r < 0.62) return { kind: 'lamps', x, w: 150 + rnd() * 130, h: 70 + rnd() * 50, n: 4 + floor(rnd() * 4), ph: rnd() * 6 };
  if (r < 0.74) return { kind: 'fartorii', x, h: 60 + rnd() * 50, ph: rnd() * 6 };
  return { kind: 'pine', x, h: 90 + rnd() * 110, lean: (rnd() - 0.5) * 0.6, ph: rnd() * 6 };
}
function layerPath(fill, edge, glowP, it, x, t, xp) {
  switch (it.kind) {
    case 'farpagoda': {
      // tier on tier, each roof wider than the wall under it, a spire on top
      const th = it.h / (it.n + 1.2); let w = th * 1.5;
      for (let k = 0; k < it.n; k++) {
        const y = -k * th, bw = w * 0.5;
        fill.moveTo(x - bw, y); fill.lineTo(x - bw, y - th); fill.lineTo(x + bw, y - th); fill.lineTo(x + bw, y); fill.closePath();
        const ry = y - th * 0.62;
        xp.roof.moveTo(x - w * 1.08, ry - 5); xp.roof.lineTo(x - w * 0.9, ry + 3); xp.roof.lineTo(x - bw * 0.9, ry - th * 0.36); xp.roof.lineTo(x + bw * 0.9, ry - th * 0.36); xp.roof.lineTo(x + w * 0.9, ry + 3); xp.roof.lineTo(x + w * 1.08, ry - 5); xp.roof.lineTo(x + w, ry + 7); xp.roof.lineTo(x - w, ry + 7); xp.roof.closePath();
        if ((k + floor(it.ph * 3)) % 2 === 0) { glowP.moveTo(x + 2.4, y - th * 0.3); glowP.arc(x, y - th * 0.3, 2.4, 0, PI * 2); }
        w *= 0.84;
      }
      edge.moveTo(x, -it.n * th); edge.lineTo(x, -it.h);
      return true;
    }
    case 'fartorii': {
      const h = it.h, w = h * 0.8, t = h * 0.07;
      for (const s of [-1, 1]) { xp.roof.moveTo(x + s * w / 2 - t, 0); xp.roof.lineTo(x + s * w / 2 - t, -h); xp.roof.lineTo(x + s * w / 2 + t, -h); xp.roof.lineTo(x + s * w / 2 + t, 0); xp.roof.closePath(); }
      xp.roof.moveTo(x - w * 0.62, -h * 0.76); xp.roof.lineTo(x + w * 0.62, -h * 0.76); xp.roof.lineTo(x + w * 0.62, -h * 0.68); xp.roof.lineTo(x - w * 0.62, -h * 0.68); xp.roof.closePath();
      xp.roof.moveTo(x - w * 0.86, -h - t * 2.6); xp.roof.lineTo(x - w * 0.4, -h - t); xp.roof.lineTo(x + w * 0.4, -h - t); xp.roof.lineTo(x + w * 0.86, -h - t * 2.6); xp.roof.lineTo(x + w * 0.8, -h + t); xp.roof.lineTo(x - w * 0.8, -h + t); xp.roof.closePath();
      return true;
    }
    case 'pine': {
      // a leaning trunk and three flat clouds of needles, as they are pruned
      const tx = x + it.lean * it.h, sw = sin(t * 0.4 + it.ph) * 2;
      fill.moveTo(x - 5, 0); fill.lineTo(tx - 2 + sw, -it.h); fill.lineTo(tx + 2 + sw, -it.h); fill.lineTo(x + 5, 0); fill.closePath();
      for (let k = 0; k < 3; k++) {
        const u = 0.5 + k * 0.25, cx = x + it.lean * it.h * u + (k % 2 ? 1 : -1) * it.h * 0.16 + sw * u, cy = -it.h * u, w = it.h * (0.34 - k * 0.07);
        xp.green.moveTo(cx - w, cy + 4); xp.green.quadraticCurveTo(cx - w * 0.5, cy - w * 0.5, cx, cy - w * 0.42); xp.green.quadraticCurveTo(cx + w * 0.5, cy - w * 0.5, cx + w, cy + 4); xp.green.closePath();
        edge.moveTo(cx - w, cy + 4); edge.quadraticCurveTo(cx, cy - w * 0.62, cx + w, cy + 4);
      }
      return true;
    }
    case 'sakura': {
      // a cherry in flower: a forked trunk under a cloud of blossom
      fill.moveTo(x - 5, 0); fill.lineTo(x - 2, -it.h * 0.5); fill.lineTo(x - it.w * 0.3, -it.h * 0.8); fill.lineTo(x, -it.h * 0.58); fill.lineTo(x + it.w * 0.3, -it.h * 0.85); fill.lineTo(x + 4, -it.h * 0.45); fill.lineTo(x + 5, 0); fill.closePath();
      for (let k = 0; k < 16; k++) {
        const a = PI + (k + 0.5) / 16 * PI, rr = 0.45 + 0.55 * hash(k * 3.1 + it.ph), bx = x + cos(a) * it.w * 0.62 * rr, by = -it.h * 0.72 + sin(a) * it.h * 0.42 * rr + sin(t * 0.5 + k + it.ph) * 1.5;
        xp.bloom.moveTo(bx + 7, by); xp.bloom.arc(bx, by, 5 + (k % 3) * 2, 0, PI * 2);
      }
      return true;
    }
    case 'lamps': {
      // a string of festival lanterns between two poles
      edge.moveTo(x, 0); edge.lineTo(x, -it.h); edge.moveTo(x + it.w, 0); edge.lineTo(x + it.w, -it.h);
      edge.moveTo(x, -it.h); edge.quadraticCurveTo(x + it.w / 2, -it.h + 34, x + it.w, -it.h);
      for (let k = 1; k < it.n; k++) { const u = k / it.n, lx = x + it.w * u, ly = -it.h + 34 * 2 * u * (1 - u) * 2 * 0.5 + 6 + sin(t * 1.2 + k + it.ph) * 1.2; glowP.moveTo(lx + 3.2, ly); glowP.arc(lx, ly, 3.2, 0, PI * 2); }
      return true;
    }
  }
  return false;
}

/* ---------------------------------------------------------------- the level */
function build() {
  const plants = [], bugs = [];
  const add = p => (plants.push(p), p);
  const calm = (type, x, y) => { const b = makeBug(type, x, y, { calm: true }); bugs.push(b); return b; };
  // a stepping stone; a ledge of worked wood (a roof, a beam, a deck: drawn here, not as ground)
  const stone = (x0, x1, y = W0) => Object.assign([[x0 - 12, y - 10], [x0, y - 46], [x1, y - 46], [x1 + 12, y - 10]], { paved: true });
  const ledge = (x0, x1, y, o) => Object.assign([[x0, y + 4], [x0 + 8, y], [x1 - 8, y], [x1, y + 4]], { under: 16, block: true, paved: true, cloud: true }, o);
  const flight = (pts, x0, y0, steps, tread, rise) => { for (let i = 0; i < steps; i++) pts.push([x0 + tread * i, y0 - rise * i], [x0 + tread * i, y0 - rise * (i + 1)]); return pts; };

  // ------------------------------------------------------------- ground and water
  // from the pond's far shore to the shrine, one line of ground: the garden's rocks up to the
  // upper pond (its bed is in it), up to the pagoda's terrace, the bank up to the street, the
  // long stair, the hilltop
  // (the street is a canal from a little way along: the dragon dances on the water, and a
  // fall from it is a fall in. The far bank is its own line)
  const CANAL = { x0: 7400, x1: 9200, y: STR + 40, boat: [9040, 9150] };
  const land = [[3260, 30], [3275, 0]], land1 = land;
  flight(land, 3360, 0, 4, 100, 95);
  land.push([3740, UP], [3762, UP + 34], [3784, -300], [4156, -300], [4178, UP + 34], [4200, UP], [TWALL, UP]);
  // the terrace's wall, too smooth to climb: a lantern is the way up it (TWALL)
  const landT = [[TWALL, TER]];
  flight(landT, 6550, TER, 4, 110, 100);
  landT.push([CANAL.x0 - 6, STR], [CANAL.x0 + 10, STR + 30]);
  const land2 = [[CANAL.x1 - 10, STR + 30], [CANAL.x1 + 6, STR]];
  // the stair to the shrine: three steps, and the hill's own wall, which a lantern goes up
  // (SWALL): the long way, and slow (the rockets go over all of it)
  flight(land2, 10000, STR, 3, 140, 100);
  land2.push([SWALL, STR - 300]);
  /* The hilltop, and the shrine on it: a step, its eave, its roof, and behind it the hill's
     shoulder, too smooth to climb. Whoever comes along the hill comes up onto the roof and to
     the flower, which stands at the shoulder's foot: nobody walks on past it (the hall under
     the roof was drawn, not stone, and whoever walked through it pressed the world's end
     wall for ever, the flower behind them) */
  const SHOULDER = 12250;
  const land3 = [[SWALL, HILL], [11420, HILL], [11420, HILL - 70], [SHRINE.x0 - 84, HILL - 70], [SHRINE.x0, SHRINE.y], [SHOULDER, SHRINE.y], [SHOULDER, SHRINE.y - 300], [12520, SHRINE.y - 300], [12520, HILL - 760]];
  const wall = (x, y0, y1) => Object.assign([[x, y0], [x, y1]], { slick: true });
  // the drum bridge: an arch from the islet to the far shore (its deck is the ground; the
  // water under it is drawn, and nobody can get to it)
  const BRIDGE = { x0: 2740, x1: 3290, h: 172 };
  const arch = []; for (let i = 0; i <= 14; i++) { const u = i / 14; arch.push([BRIDGE.x0 + (BRIDGE.x1 - BRIDGE.x0) * u, -BRIDGE.h * sin(PI * u) ** 0.85]); }
  const roofs = [1, 2, 3, 4, 5].map(k => ({ k, ...ROOF(k), x0: PC - ROOF(k).hw, x1: PC + ROOF(k).hw }));
  const STALLS = [[7780, 8000, 18], [8100, 8320, 200], [8440, 8660, 48]];   // from, to, the hue of its cloth
  const TOWER = [[9400, 9660, -1325], [9400, 9660, -1450], [9400, 9660, -1575]];
  const CLOUD = { x0: 2132, x1: 2550, y: -1560 };
  // (the road up to the festival, the way in: lanterns-road.js. Its street runs on to the gate, one line)
  const road = buildRoad(ledge);
  const ground = add(makeGround([
    Object.assign([...ROADB.map(q => q.slice()), [-660, 0], [300, 3], [900, -2], [1870, 0], [1890, 30]], {}),
    stone(2020, 2150), stone(2300, 2455),                                        // 2: the stepping stones
    Object.assign([[2560, 30], [2580, 0], [2770, 0], [2790, 30]], { paved: true }),   // the islet
    Object.assign(arch, { under: 20, block: true, paved: true, cloud: true }),
    Object.assign(land, { paved: true }), Object.assign(landT, { paved: true }), Object.assign(land2, { paved: true }), Object.assign(land3, { paved: true }),
    wall(TWALL, UP + 2, TER + 100), wall(SWALL, STR - 298, HILL + 100), wall(SHOULDER, SHRINE.y + 2, SHRINE.y - 300),         // (the top of each a lip a foot can find, from a lantern nearly up)
    stone(3910, 4030, UW),                                                       // the upper pond's stone
    ledge(410, 710, -470),                                                       // 1: the great gate's lintel
    ledge(-600 + SCH, -80 + SCH, -330),                                                      // the school's upper floor
    ledge(CLOUD.x0, CLOUD.x1, CLOUD.y, { under: 44, block: false }),             // the cloud over the moon in the pond
    ...roofs.map(r => ledge(r.x0, r.x1, r.y)),                                   // 3: the pagoda's roofs
    // (the stalls' awnings are drawn, not stood on: they float on the canal, and were a way over it)
    ...TOWER.map(([a, b, y]) => ledge(a, b, y)), ledge(YAG.x0, YAG.x1, YAG.y),   // the festival tower
    ROADA.map(q => q.slice()), ...road.polys,
  ]));
  { const of = p => ground.chains.find(c => c.poly === p); road.ground = { A: ground.chains.find(c => c.poly[0][0] === ROADA[0][0]), bridge: of(road.polys[0]), B: ground.chains[0] }; }
  const water = [{ x0: 1880, x1: 2570, y: W0 }, { x0: 2780, x1: 3270, y: W0, shut: true }, { x0: 3752, x1: 4188, y: UW }, { x0: CANAL.x0 + 4, x1: CANAL.x1 - 4, y: CANAL.y }, { x0: -4500, x1: -3560, y: W0 }];

  // ------------------------------------------------------------- 1: the gate, the grove
  /* Bamboo: a blade, very long and very soft. Climb it and it bows right over under you,
     down to the ground; take hold of it at a run and it goes down like a vaulting pole and
     throws you as it stands. */
  const culms = [], canes = [];
  const bamboo = (x, y, h, lean, seed) => { const b = add(makeBlade(x, y, { height: h, lean, curve: 0.03, r: 5.2, stiff: 0.1, seed, turnMax: 1.8 })); for (const n of b.nodes) if (n.im > 0) n.drag = 0.9;   // (the air stops it: let go, it was still waving ten seconds on)
    culms.push(b); canes.push(b); return b; };
  // (the grove behind: standing culms, never touched)
  for (let i = 0; i < 16; i++) { const x = 800 + i * 64 + hash(i) * 34, b = add(makeStem(x, 2, { height: 520 + hash(i + 9) * 420, lean: (hash(i + 3) - 0.5) * 0.14, curve: 0.008, r: 6.5, stiff: 3, seed: 300 + i, leaves: false, branches: [] })); b.decor = true; b.static = true; culms.push(b); }
  bamboo(860, -2, 500, 0.2, 21);            // the one to learn on: it sets you down again on the bank
  bamboo(1600, 0, 580, 0.2, 22);            // and the tall one: right over the water, to the first stone
  for (const [x, y] of [[330, -520], [180, -480], [30, -430]]) calm('gnat', x, y);       // from the lintel back to the school's upper floor
  for (const [x, y] of [[860, -600], [1010, -640], [1160, -660], [1330, -640], [1500, -600]]) calm('gnat', x, y);    // and on over the grove

  // ------------------------------------------------------------- 2: the pond
  bugs.push(makeFish(2508, W0), makeFish(4100, UW));   // (none by the first stone: it took whoever was going up on the moon's lantern)   // (none in the canal: one leapt at whoever rode the dragon over it)
  // the middle way: each bows over the water to the next footing (or throws you past it)
  bamboo(2720, 0, 600, 0.2, 32);                                                 // on the islet: over the bridge, to the far shore
  // (none stands where a lantern goes up: one did, and whoever glided from lantern to lantern landed in it)
  // (none at the foot of the rocks: bowing, it went into them, and its rider with it)
  bamboo(5020, TER, 640, 0.2, 36);                                               // on the terrace: to the pagoda's foot
  add(makePad(3830, UW, { len: 130, flower: 335 })); add(makePad(4110, UW, { len: 130, flower: 20 }));
  calm('moth', 3015, -330);   // over the bridge's crown: it pops you up to the lantern there

  // ------------------------------------------------------------- the lanterns
  /* Each is a deck you can stand on (a mover) with its paper under it. Struck, it lights and
     rises along its way, hook to top; there it waits, flickers, goes out, and is on its hook
     again. free: nothing above it, it rises its twelve seconds and goes out. */
  const lanterns = [];
  const lantern = (x0, y0, x1, y1, o = {}) => {
    const L = { x0, y0, x1, y1, x: x0, y: y0, a: 0, v: 175, hold: 3.2, hue: 28, ...o, state: 'hook', u: 0, t: 0, lit: 0, gone: 0 };
    L.dist = hypot(x1 - x0, y1 - y0);
    // (its deck's first end is the one you can walk off: rev puts that on the right, for one
    // whose top is to the left of what it reaches)
    L.pl = add(makeMover(36, () => ({ x: L.x, y: L.y, a: L.a + (L.rev ? PI : 0) }), { n: 3, r: 4, kind: 'lantern' }));
    if (L.rev) L.pl.chains[0].oneSided = 1;
    L.pl.lantern = L; lanterns.push(L); return L;
  };
  const gateLantern = lantern(745, -84, 730, -478);
  const moonLantern = lantern(2085, -92, 2095, CLOUD.y - 8, { v: (CLOUD.y - 8 + 92) / -12, free: true, hold: 1.6, hue: 48, rev: true });
  // the rising stair over the pond: each on its pole, each top a jump and a glide from the next
  const STAIR = [[1840, -85], [2440, -325], [3040, -565], [3640, -805]];
  for (const [x, y] of STAIR) {
    lantern(x, y, x + 20, y - 330, { rev: true, v: 215 });
    for (const [dx, dy] of [[170, -385], [335, -380], [490, -345]]) calm('gnat', x + dx, y + dy);
  }
  for (const [x, y] of [[4330, -1100], [4500, -1080], [4670, -1070]]) calm('gnat', x, y);   // from the last, down toward the pagoda

  // ------------------------------------------------------------- 3: the pagoda
  add(makeStem(5240, TER, { height: 330, seed: 41, branches: [{ at: 0.5, ang: -1.0, len: 120 }, { at: 0.8, ang: 1.0, len: 130 }] }));
  lantern(roofs[0].x0 - 55, TER - 76, roofs[2].x0 - 30, roofs[2].y - 8, { rev: true });          // from the ground to the third roof
  lantern(roofs[2].x1 + 40, roofs[2].y - 76, roofs[4].x1 + 30, roofs[4].y - 8);   // from the third to the top
  /* The two walls nobody climbs: the terrace's, under the pagoda, and the hill's, under the
     shrine. A lantern hangs at the foot of each and is the way up: strike it and it goes;
     or stand on it a while and its candle catches of itself (slower: nobody is stuck) */
  // (its deck reaches to the wall, and its wall end is a wall: whoever walks or hops at the wall
  // comes down on it and stays on it. Short of the wall, a player holding right was ten seconds
  // on the wall over it, on the floor under it, on it and off it, and it read as stuck)
  const wallLantern = (wx, foot, top, selfT, v) => lantern(wx - 58, foot - 66, wx - 40, top - 8, { rev: true, self: true, selfT, v, hold: 4 });
  wallLantern(TWALL, UP, TER, 1.5, 200);
  // the hill's: the long way, and slow (stand on it four seconds; it climbs at a walk): the
  // rockets go over all of it
  wallLantern(SWALL, STR - 300, HILL, 6, 110);
  /* The wind chimes. Struck, each sends a ring of prey out round it, which fades in a while:
     a way up, or a way out over the street, for as long as you can keep the chain. */
  const chimes = [];
  const chime = (x, y, R) => {
    const c = { x, y, R, ringT: 99, bugs: [] };
    for (let i = 0; i < 8; i++) { const b = makeBug(i % 4 === 1 ? 'moth' : 'fly', x, y, { calm: true, alive: false, respawnT: 1e9, respawn: 1e9 }); c.bugs.push(b); bugs.push(b); }
    chimes.push(c); return c;
  };
  chime(4740, TER - 96, 200);                                                   // one on a post on the terrace, to learn on
  chime(roofs[1].x0 + 22, roofs[1].y + 56, 230); chime(roofs[1].x1 - 22, roofs[1].y + 56, 230);
  chime(roofs[3].x1 - 22, roofs[3].y + 56, 240); chime(roofs[4].x1 + 14, roofs[4].y - 70, 270);
  bugs.push(makeBug('hornet', PC - 60, roofs[3].y - 86));

  // ------------------------------------------------------------- 4: the dragon
  /* A driven chain, tail to head: its nodes are put where the dance has them (dragonPose),
     and what stands on it is carried. Waiting, it weaves on the spot at the head of the
     street, its tail low enough to step onto. */
  const D = { state: 'wait', t: 0, xt: DR.X0, rear: 0, w: 0, amp: 0.5, off: 0, look: 0, wasDead: false };
  const dn = Array.from({ length: DR.N }, () => ({ x: 0, y: 0 }));
  const dragonPose = () => {
    let x = D.xt, yr = 0;
    for (let i = 0; i < DR.N; i++) {
      const s = i * DR.SEG, up = smooth((s - 250) / 250);
      if (i) { const r = D.rear * 0.9 * up; x += DR.SEG * cos(r); yr += DR.SEG * sin(r); }
      const h = 120 + 130 * smooth((x - 7550) / 250) - (i < 2 ? (2 - i) * 28 : 0);
      const wave = DR.WAVE * D.amp * sin(0.009 * s - D.w) * (1 - 0.8 * D.rear * up) * min(1, i / 2);
      dn[i].x = x; dn[i].y = STR - h - yr - wave;
    }
  };
  dragonPose();
  const dragon = add(makeDriven('dragon', dn.map(n => [n.x, n.y]), dn.map(() => 6), pl => {
    const C = pl.chains[0].nodes;
    for (let i = 0; i < DR.N; i++) { const n = pl.nodes[C[i]]; n.x = dn[i].x; n.y = dn[i].y; }
  }));
  // over the dance: for whoever rides it, a jump and a strike over its back. (Lower and nearer
  // the bank, a running jump from the bank took the first and chained the rest over the canal,
  // the dragon never ridden)
  for (let i = 0; i < 6; i++) calm(i === 3 ? 'moth' : 'gnat', 8120 + i * 160, STR - 640 - 14 * sin(i * 1.3));
  const ropeState = ROPES.map(x => ({ x, swing: 0 }));

  // ------------------------------------------------------------- 5: the fireworks
  /* Three rockets. Each flies a set arc from the rack, quick at first and slowing to its
     top, where it bursts. The second is sent so that it passes the first one's top just as
     the first bursts, and the third the second's: let go (or be thrown) and the next is
     there. Its stick is what you hold: a chain nothing lands on (decor), taken hold of here. */
  const rise = v => 1 - (1 - v) ** 1.6;
  const mkRocket = (i, T0, Dur, E, via) => {
    const S = { x: RACK.x + (i - 1) * 22, y: RACK.y };
    const r = { i, T0, D: Dur, S, E, C: via, x: S.x, y: S.y, dx: 0.35, dy: -0.94, sp: 0, live: false, hue: [18, 48, 330][i], trail: new Float32Array(24), tn: 0 };
    r.at = tau => {
      const u = rise(max(0, min(1, tau / Dur))), a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
      return [a * S.x + b * r.C.x + c * E.x, a * S.y + b * r.C.y + c * E.y];
    };
    r.pl = add(makeDriven('rocket', [[S.x - 35, S.y + 94], [S.x - 17, S.y + 47], [S.x, S.y]], [3, 3, 3], pl => {
      const C = pl.chains[0].nodes;
      for (let k = 0; k < 3; k++) { const n = pl.nodes[C[k]], q = (2 - k) * 50; n.x = r.x - r.dx * q; n.y = r.y - r.dy * q; }
    }));
    r.pl.decor = true;
    return r;
  };
  // where the hand is on a rocket's stick, and where a body hangs from it
  const gripOf = r => ({ x: r.x - r.dx * 75, y: r.y - r.dy * 75 });
  const rockets = [mkRocket(0, 0, 1.6, { x: 10180, y: -2110 }, { x: 9780, y: -2150 })];
  for (const [i, T0, Dur, E] of [[1, 1.0, 1.9, { x: 10810, y: -2370 }], [2, 2.0, 2.1, { x: 11700, y: -2530 }]]) {
    // through the place the one before lets go of you, at the moment it does
    const p = rockets[i - 1], [ex, ey] = p.at(p.D), [qx, qy] = p.at(p.D - 0.05), dl = hypot(ex - qx, ey - qy) || 1;
    const hang = { x: ex - (ex - qx) / dl * 75, y: ey - (ey - qy) / dl * 75 + 48 };
    const S = { x: RACK.x + (i - 1) * 22, y: RACK.y }, dir = { x: E.x - hang.x, y: E.y - hang.y - 160 }, dd = hypot(dir.x, dir.y);
    const M = { x: hang.x + dir.x / dd * 75, y: hang.y + dir.y / dd * 75 - 30 };
    const u = rise((p.T0 + p.D - T0) / Dur), k = 2 * u * (1 - u);
    rockets.push(mkRocket(i, T0, Dur, E, { x: (M.x - (1 - u) ** 2 * S.x - u * u * E.x) / k, y: (M.y - (1 - u) ** 2 * S.y - u * u * E.y) / k }));
  }
  const RK = { state: 'rack', t: 0, held: null, leftT: 9, bursts: [] };
  const FUSE = { x: RACK.x - 46, y: YAG.y - 34 };
  // up the stair, for whoever walks it: low, under the hill's lip (higher, they were a chain up
  // over the hill's wall, and the lantern never needed)
  for (const [x, y] of [[10180, STR - 230], [10460, STR - 420], [10800, STR - 400]]) calm('moth', x, y);
  bugs.push(makeBug('hornet', 10720, STR - 390));   // and a hornet over the long way's top step: whoever walks it unwatching is stung

  // ------------------------------------------------------------- 6: the shrine
  add(makeStem(11230, HILL, { height: 300, seed: 61, branches: [{ at: 0.55, ang: 1.0, len: 130 }] }));
  const door = add(makeStem(12160, SHRINE.y, { height: 170, seed: 62, flower: 345, goal: true, leaves: false, branches: [{ at: 0.55, ang: -1.0, len: 90 }] }));   // (its leaf away from the shoulder)

  road.hang({ add, calm, lantern });   // (after all that was here: the lanterns before it keep their places)
  const checkpoints = [...road.checkpoints.map(c => [c.x, c.y]), [80, 0], [1780, 0], [2680, 0], [3700, UP], [4930, TER], [6940, STR], [9760, STR], [11150, HILL]].map(([x, y]) => ({ x, y }));
  const hints = [
    ...road.hints,
    { x: 130, y: -250, title: 'THE LANTERN GARDEN', line: 'a festival night · every lantern is waiting to be lit' },
    { x: 500, y: -200, title: 'PAPER LANTERNS', line: '{act} strike one · it lights and rises, and carries you' },
    { x: 1010, y: -300, title: 'BAMBOO', line: '{up} climb it · it bows right over, and sets you down · {jump} off it bent, and it throws you' },
    { x: 1940, y: -280, title: 'THE POND', line: 'the stones and the bridge · bamboo to bamboo · or the lanterns, lit in turn' },
    { x: 4330, y: UP - 250, title: 'THE TERRACE', line: 'too smooth to climb · {act} the lantern, or stand on it a while' },
    { x: 4780, y: TER - 300, title: 'THE PAGODA', line: 'a lantern lifts you two roofs at a time · {act} strike a wind chime' },
    { x: 6950, y: STR - 330, title: 'THE DRAGON DANCE', line: 'step onto its tail · run its back to its head · {jump} the ropes' },
    { x: 9520, y: YAG.y - 300, title: 'FIREWORKS', line: '{act} the fuse · {act} or {jump} as each rocket comes by, to take hold of it' },
    { x: 10600, y: STR - 300 - 260, title: 'THE LONG WAY', line: 'too smooth to climb · {act} the lantern, or stand on it a while' },
    { x: 11300, y: HILL - 330, title: 'THE SHRINE', line: 'a flower is a door · {up} the stem' },
  ];
  const secrets = [
    { id: 'petal', x: 2370, y: CLOUD.y - 40, r: 130, title: 'THE PETAL', line: 'in the moon, on the water, on a cloud' },
    { id: 'screen', x: -340 + SCH, y: -360, r: 130, title: 'BEHIND THE SCREEN', line: 'the students bow to an empty mat · and a flower in a jar' },
    road.secret,
  ];
  const OM = { x: 1040, y: -150, t: -1 };   // the other mantis, far off behind the grove, seen through the bamboo

  // the top of the solid ground at x, for the long line of steps (as the temple's stairs: a
  // lunge at speed went through a riser)
  const stoneTop = x => {
    const land = x < TWALL ? land1 : x < CANAL.x0 + 20 ? landT : x < SWALL ? land2 : land3;
    if (x < land[0][0] || x > land[land.length - 1][0]) return null;
    let top = null;
    for (let i = 0; i < land.length - 1; i++) { const [ax, ay] = land[i], [bx, by] = land[i + 1]; if (x < ax || x > bx) continue; const y = bx === ax ? min(ay, by) : ay + (by - ay) * (x - ax) / (bx - ax); top = top === null ? y : min(top, y); }
    return top;
  };

  let actWas = false, caneOn = null, caneBend = 0, jumpWas = false, grabBuf = 0;
  // struck: the button pressed with the thing in reach, or a strike that landed on it
  const struck = (m, press, x, y, rx, ry) => (press && abs(m.pos.x - x) < rx && abs(m.pos.y - y) < ry) || (m.strikeT > 0 && m.strikeAt && hypot(m.strikeAt.x - x, m.strikeAt.y - y) < 70);
  const riding = (m, pl) => m.state === 'ground' && m.surf && m.surf.ch.plant === pl;

  const world = {
    plants, bugs, water, ground, goal: door.flowers[0], checkpoints, checkpoint: checkpoints[0], hints, secrets,
    theme: 'lanterns', name: 'THE LANTERN GARDEN', goalName: 'THE SHRINE', subtitle: 'they taught us how to stand',
    spawn: { x: ROAD0 + 170, y: -40 }, killY: 700, bounds: { x0: ROAD0, x1: 12520 },
    waterAt(x) { for (const w of water) if (!w.shut && x >= w.x0 && x <= w.x1) return w.y; return null; },
    solidAt(x) { return stoneTop(x); },
    road, liftAt: (x, y) => road.lift(x, y),
    lanterns, chimes, dragon: D, dragonPl: dragon, ropes: ropeState, dragonNodes: dn, rockets: RK, rocketList: rockets, culms, canes, other: OM, gripOf,

    // the camera never goes down under the canal (a death in it left the view under the water,
    // and no mantis in it): over the canal it stops a little below the water
    get viewFloor() { return this._mx > CANAL.x0 - 300 && this._mx < CANAL.x1 + 300 ? CANAL.y + 170 : 240; },
    update(dt, t, m, fx, inp) {
      this._mx = m.pos.x;
      const alive = m.state !== 'dead', act = !!(inp && inp.act), press = act && !actWas; actWas = act;
      // a rocket is caught by a hand put out for it: strike, or jump, as it comes by (a moment's grace either side)
      const jmp = !!(inp && inp.jump), jpress = jmp && !jumpWas; jumpWas = jmp;
      grabBuf = press || jpress ? 0.28 : max(0, grabBuf - dt);

      if (m.pos.x < 0) road.update(dt, t, m, fx, inp, press);
      // ---- the lanterns
      for (const L of lanterns) {
        const on = riding(m, L.pl);
        if (L.self) L.pl.chains[0].wallAt = L.state === 'top' ? null : [true, false];
        if (L.state === 'hook') {
          if (L.gone > 0) { L.gone -= dt; continue; }
          L.a = 0.03 * sin(t * 1.3 + L.x0);
          // (one that lights itself: the time stood on it, hops and all)
          if (L.self) L.lit = 0.6 * min(1, (L.stand || 0) / L.selfT);
          if (L.self) L.stand = on || (alive && m.state === 'air' && abs(m.pos.x - L.x) < 50 && m.pos.y < L.y && L.stand > 0) ? (L.stand || 0) + dt : max(0, (L.stand || 0) - dt);
          // (its candle catching shows: sparks from it, more as it comes)
          if (L.self && L.stand > 0 && fx && Math.random() < dt * (3 + 14 * L.stand / L.selfT)) fx.burst(L.x, L.y + 40, 1, ['#ffd27a', '#fff6d8'], 90);
          const self = L.self && L.stand > L.selfT;
          // walked up to the wall under it, holding on: you climb up onto it (walking, without a
          // hop, you stood under it at the wall's foot, in its paper, for ever)
          if (L.self && alive && m.state === 'ground' && m.surf && m.surf.ch.kind === 'ground' && inp && inp.stick.x > 0.3 && abs(m.pos.x - L.x) < 56 && m.pos.y > L.y && m.pos.y < L.y + 110) {
            m.leaveSurface(); m.pos.x = L.x - 10; m.pos.y = L.y - 34; m.vel.x = 0; m.vel.y = -120;
          }
          if (alive && (self || (on ? press || m.strikeT > 0 : struck(m, press, L.x, L.y + 30, 96, 100)))) {
            L.stand = 0;
            if (self && fx) fx.text(L.x, L.y - 70, 'IT CATCHES', '#ffd27a', 18);
            L.state = 'rise'; L.t = 0; L.u = 0;
            if (fx) { fx.sfx('rebound', 700); fx.ring(L.x, L.y + 38, '#ffd27a', 90); fx.burst(L.x, L.y + 38, 10, ['#ffd27a', '#ff8a4a', '#fff6d8'], 160); }
          }
        } else if (L.state === 'rise') {
          L.t += dt; L.lit = min(1, L.lit + dt * 5);
          // slowly at first (time to get on), and easing in under what stops it
          const k = min(1, 0.22 + L.t / 0.9) * (L.free ? 1 : min(1, 0.2 + (1 - L.u) * 7));
          L.u = min(1, L.u + dt * L.v * k / L.dist);
          L.x = L.x0 + (L.x1 - L.x0) * smooth((L.u - 0.62) / 0.38) + 5 * sin(L.t * 1.1) * min(1, L.u * 4) * (1 - smooth((L.u - 0.8) / 0.2));
          L.y = L.y0 + (L.y1 - L.y0) * L.u; L.a = 0.05 * sin(L.t * 2.1);
          if (L.u >= 1) { L.state = 'top'; L.t = 0; L.x = L.x1; }
        } else if (L.state === 'top') {
          L.t += dt; L.a *= 0.94;
          // it waits while you are on it, a while, then gives a second's warning and goes out
          L.lit = L.t > L.hold ? 0.55 + 0.45 * sin(L.t * 34) : 1;
          if (L.t > L.hold + 1.1) { L.state = 'out'; L.t = 0; if (fx && abs(m.pos.x - L.x) < 900) fx.sfx('puff'); }
        } else {
          // out: the paper is gone from under you, and it is back on its hook, dark
          L.t += dt; L.lit = max(0, L.lit - dt * 6);
          if (L.t > 0.25) { if (on) { m.leaveSurface(); m.vel.y = 0; } L.state = 'hook'; L.x = L.x0; L.y = L.y0; L.u = 0; L.lit = 0; L.gone = 0.9; }
        }
      }

      // ---- at the foot of a smooth wall, a jump goes up, not into it (the wall would glance it
      // off and down: a jump for the lantern there never got off the ground)
      for (const [wx, foot, top] of WALLS) if (alive && m.state === 'air' && m.pos.x > wx - 90 && m.pos.x < wx && m.pos.y > top + 100 && m.pos.y < foot + 10) m.vel.x = min(m.vel.x, max(0, (wx - 44 - m.pos.x) * 6));

      // ---- bamboo throws whoever jumps from it bent: the further over it is, the harder
      const cane = alive && m.state === 'ground' && m.surf && canes.includes(m.surf.ch.plant) ? m.surf.ch.plant : null;
      if (cane) {
        const C = cane.chains[0].nodes, i = C[C.length - 1], tip = cane.nodes[i], r0 = cane.rest[i];
        caneOn = cane; caneBend = min(1, hypot(tip.x - r0.x, tip.y - r0.y) / (0.75 * (cane.y - r0.y)));
      } else if (caneOn) {
        if (alive && m.state === 'air' && caneBend > 0.2 && m.events.some(e => e.type === 'jump' || e.type === 'rebound')) {
          m.vel.y = -(620 + 560 * caneBend); m.vel.x += (inp ? inp.stick.x : 0) * 280 * caneBend;
          if (fx) { fx.sfx('rebound', 500 + 400 * caneBend); fx.burst(m.pos.x, m.pos.y + 10, 8, ['#9be870', '#f0ffd8'], 240); }
        }
        caneOn = null;
      }

      // ---- the wind chimes
      for (const c of chimes) {
        c.ringT += dt;
        if (alive && c.ringT > 1.2 && struck(m, press, c.x, c.y + 20, 110, 150)) {
          c.ringT = 0;
          c.bugs.forEach((b, i) => { b.alive = true; b.x = c.x; b.y = c.y; b.vx = b.vy = 0; b.flash = 0.4; b.state = 'idle'; b.respawnT = 1e9; });
          if (fx) { fx.sfx('checkpoint'); fx.ring(c.x, c.y, '#bfe8ff', c.R); }
        }
        // the ring opens out from it, holds, and is gone
        const open = smooth(c.ringT / 0.55);
        c.bugs.forEach((b, i) => {
          const a = i / 8 * PI * 2 - PI / 2 + 0.2;
          b.hx = c.x + cos(a) * c.R * open; b.hy = c.y + sin(a) * c.R * open * 0.92;
          if (b.alive && c.ringT < 0.6) { b.x = b.hx; b.y = b.hy; b.vx = b.vy = 0; }
          if (b.alive && c.ringT > 10) { b.alive = false; b.respawnT = 1e9; }
        });
      }

      // ---- the dragon
      const onD = alive && riding(m, dragon);
      D.t += dt;
      if (!alive) D.wasDead = true;
      else if (D.wasDead) { D.wasDead = false; if (D.state !== 'wait') { D.state = 'wait'; D.xt = DR.X0; D.rear = 0; D.t = 0; } }
      if (D.state === 'wait') {
        D.w += 1.5 * dt; D.amp += (0.5 - D.amp) * min(1, dt * 2);
        if (onD) { D.state = 'dance'; D.t = 0; D.off = 0; if (fx) { fx.sfx('boom', 0.6); fx.sfx('stomp'); fx.shake(6); fx.text(m.pos.x, m.pos.y - 120, 'THE DRAGON DANCE', '#ffd27a', 26); } }
      } else if (D.state === 'dance') {
        D.w += 3.4 * dt; D.amp += (1 - D.amp) * min(1, dt * 2);
        D.xt = DR.X0 + (DR.X1 - DR.X0) * smooth(D.t / DR.T);
        D.off = onD ? 0 : D.off + dt;
        // the drums: a beat you can feel
        if (fx && (D.beat = (D.beat || 0) - dt) <= 0) { D.beat = 0.4; if (abs(m.pos.x - D.xt - 350) < 1100) { fx.sfx('stomp'); fx.shake(1.5); } }
        if (D.t >= DR.T) { D.state = 'rear'; D.t = 0; if (fx) fx.sfx('roar'); }
        else if (D.off > 3) { D.state = 'back'; D.t = 0; D.from = D.xt; }
      } else if (D.state === 'rear') {
        D.w += 2.2 * dt; D.rear = smooth(D.t / 1.6);
        D.off = onD ? 0 : D.off + dt;
        if (D.t > 2.5 && D.off > 3.5) { D.state = 'back'; D.t = 0; D.from = D.xt; }
      } else {
        D.w += 2.2 * dt; D.rear = min(D.rear, 1 - smooth(D.t / 1.2));
        D.xt = D.from + (DR.X0 - D.from) * smooth((D.t - 0.6) / 3.6);
        if (D.t > 4.2) { D.state = 'wait'; D.xt = DR.X0; D.rear = 0; }
      }
      D.vx = (D.xt - (D.px ?? D.xt)) / dt; D.px = D.xt;
      const hx = dn[DR.N - 1].x;
      if (onD) D.on = 0; else D.on = (D.on ?? 9) + dt;
      // the air over its back goes with it: hopping along it, you come down on it, not off its nose
      if (alive && m.state === 'air' && D.on < 2 && D.state === 'dance' && m.pos.x > dn[0].x - 20 && m.pos.x < hx + 140 && m.pos.y < STR - 120)
        m.vel.x = min(m.vel.x, D.vx + (hx - 50 - m.pos.x) * 4);
      // the ropes: standing on its back as one comes by, you are swept off it, down into the canal
      for (const r of ropeState) {
        r.swing = max(0, r.swing - dt);
        if (onD && D.state === 'dance' && abs(m.pos.x - r.x) < 18) {
          m.leaveSurface(); m.vel.x = 40; m.vel.y = 560; r.swing = 1;
          if (fx) { fx.sfx('whiff'); fx.burst(r.x, m.pos.y - 20, 8, ['#ff8a4a', '#ffd27a'], 160); fx.text(r.x, m.pos.y - 90, 'JUMP THE ROPES', '#ffd27a', 18); }
        }
      }
      // reared, its head is over the tower's top: walk on off its nose and you step down onto it
      // (the end of a back is an end: without this only a jump left it)
      if (onD && D.state === 'rear' && D.rear > 0.95 && inp && inp.stick.x > 0.4 && m.surf.k >= DR.N - 2 && m.surf.t > 0.6) { m.leaveSurface(); m.vel.x = 200; m.vel.y = -140; }
      D.look += ((D.state === 'rear' && D.t > 1.2 ? 1 : 0) - D.look) * min(1, dt * 3);
      dragonPose();

      // ---- the fireworks
      RK.t += dt; RK.leftT += dt;
      if (RK.state === 'rack') {
        if (alive && RK.t > 0.5 && struck(m, press, FUSE.x, FUSE.y, 110, 90)) { RK.state = 'fuse'; RK.t = 0; if (fx) { fx.sfx('sizzle'); fx.burst(FUSE.x, FUSE.y, 12, ['#fff6d8', '#ffd27a'], 200); } }
      } else if (RK.state === 'fuse') {
        if (fx && Math.random() < dt * 30) fx.burst(FUSE.x + 30 * RK.t, FUSE.y - 6, 1, ['#fff6d8', '#ffb060'], 120);
        if (RK.t > 1.1) { RK.state = 'fly'; RK.t = 0; }
      } else if (RK.state === 'fly') {
        for (const r of rockets) {
          const tau = RK.t - r.T0;
          if (tau < 0 || r.done) continue;
          if (!r.live) { r.live = true; r.tn = 0; if (fx) { fx.sfx('geyser'); fx.sfx('whistle'); } }
          const [x, y] = r.at(tau), [px, py] = r.at(tau - 1 / 120), dl = hypot(x - px, y - py);
          if (dl > 0.01) { r.dx = (x - px) / dl; r.dy = (y - py) / dl; }
          r.sp = dl * 120; r.x = x; r.y = y;
          // sparks behind it
          if ((r.tick = (r.tick || 0) + 1) % 3 === 0) { const k = (r.tn++ % 12) * 2; r.trail[k] = x - r.dx * 104; r.trail[k + 1] = y - r.dy * 104; }
          if (tau >= r.D) {
            // its top: it bursts, and lets go of whoever it had
            r.done = true; r.live = false; r.x = r.S.x; r.y = 4300;   // (spent: out of sight until the rack is filled again)
            RK.bursts.push({ x, y, t0: t, hue: r.hue, n: r.i === 2 ? 44 : 28, R: r.i === 2 ? 420 : 250, life: r.i === 2 ? 2.4 : 1.6, ph: r.i });
            if (fx) { fx.sfx('boom', r.i === 2 ? 1 : 0.5); fx.shake(r.i === 2 ? 9 : 4); }
            if (RK.held === r) {
              if (m.state === 'swing') m.release(false);
              m.vel.x = max(140, min(460, r.dx * 380)); m.vel.y = r.i === 2 ? -160 : -240;
              RK.held = null; RK.leftT = 0; RK.left = r;
            }
          }
        }
        // a rocket's stick in reach is caught, when you reach for it (strike or jump as it comes
        // by: none takes you of itself); and for a moment after one has burst under you, the
        // next from further off
        if (alive && RK.held && (m.state !== 'swing' || !m.grab || m.grab.ch.plant !== RK.held.pl)) { RK.left = RK.held; RK.held = null; RK.leftT = 0; }
        if (alive && !RK.held && m.state !== 'swing' && m.state !== 'lunge') {
          for (const r of rockets) {
            if (!r.live || (r === RK.left && RK.leftT < 0.8)) continue;
            const g = gripOf(r), d = hypot(g.x - m.pos.x, g.y - m.pos.y), reach = RK.leftT < 0.9 && RK.left && RK.left.done ? 230 : 170;
            if (d > reach || grabBuf <= 0) continue;
            grabBuf = 0;
            if (m.state === 'ground') m.leaveSurface();
            m.state = 'air';
            m.startGrab({ ch: r.pl.chains[0], k: 0, t: 0.5, side: 1 }); m.grab.free = true;
            RK.held = r;
            break;
          }
        }
        if (rockets.every(r => r.done) && RK.t > 6.6) { RK.state = 'rack'; RK.t = 0; for (const r of rockets) { r.done = false; r.live = false; r.x = r.S.x; r.y = r.S.y; r.dx = 0.35; r.dy = -0.94; r.sp = 0; } RK.held = null; }
        // after the last, the sky over the shrine goes on for a while
        if (rockets[2].done && (RK.more = (RK.more || 0) - dt) <= 0 && RK.t < 6.4) {
          RK.more = 0.38; const n = RK.bursts.length;
          RK.bursts.push({ x: 11100 + hash(n * 3.1 + t) * 1000, y: -2500 - hash(n * 7.7) * 360, t0: t, hue: [18, 48, 330, 190, 280][n % 5], n: 24, R: 150 + hash(n) * 150, life: 1.5, ph: n });
          if (fx && n % 2 === 0) fx.sfx('boom', 0.25);
        }
      }
      while (RK.bursts.length && t - RK.bursts[0].t0 > RK.bursts[0].life) RK.bursts.shift();

      // ---- the other mantis: seen once, a few seconds, when you first come along
      if (OM.t < 0) { if (alive && inp && m.pos.x > OM.x - 300 && m.pos.y > -420) OM.t = 0; } else if (OM.t < 20) OM.t += dt;
    },

    // the calm tune; the drums while the dragon dances; the bright one for the rockets and the shrine
    music(m) {
      if (RK.state === 'fuse' || RK.state === 'fly' || (m.pos.x > 10990 && m.pos.y < HILL + 60)) return 'fireworks';
      if ((D.state === 'dance' || D.state === 'rear') && abs(m.pos.x - D.xt - 350) < 1500) return 'dragon';
      return null;
    },
    frame(m) {
      const x = m.pos.x, y = m.pos.y;
      if (x < -500) return { zoom: x < -6900 ? 0.84 : x < -3300 ? 0.7 : 0.76 };
      if (RK.held || (RK.state === 'fly' && x > 9200 && y < STR - 300)) return { zoom: 0.6 };
      if (x > 6850 && x < 9750 && (D.state === 'dance' || D.state === 'rear') && y < STR + 60) return { zoom: 0.7 };
      if (x > 5500 && x < 6600 && y < TER + 60) return { zoom: 0.64 };   // the pagoda: most of its roofs at once
      if (x > 1750 && x < 4620) return { zoom: 0.82 };                    // the pond: the lanterns over it, the next footing
      if (x > 6600 && x < 11100) return { zoom: 0.86 };                   // the street and the stair
      return null;
    },

    drawSky(R, G, Wd, Ht) { drawSky(R, Wd, Ht); drawRoadSky(R, Wd, Ht); },
    drawBack(R, G, view) { drawRoadBack(R, view, road); drawBack(R, G, view, world, SC()); },
    drawMid(R, G, view) { drawRoadMid(R, view, road); drawMid(R, G, view, world, SC()); },
    drawFront(R, G, view) { drawFront(R, G, view, world, SC()); drawRoadFront(R, view, road, G.mantis); },
  };
  let sc = null;
  const SC = () => sc || (sc = scenery({ arch, BRIDGE, roofs, STALLS, TOWER, CLOUD, STAIR, FUSE, CANAL }));
  return world;
}

/* ================================================================ drawing */
const P = () => new Path2D();

/* The scenery that never moves, built once into paths: each piece knows where it is (so only
   what is in view is drawn), what to fill and what to light. */
function scenery({ arch, BRIDGE, roofs, STALLS, TOWER, CLOUD, STAIR, FUSE, CANAL }) {
  // (front: drawn over the ground)
  const back = [], mid = [], front = [];
  const piece = (list, x0, x1) => { const q = { x0, x1, fills: [], lines: [] }; list.push(q); return q; };
  const box = (p, x, y, w, h) => p.rect(x, y, w, h);
  // a gate: two pillars leaning in, a tie beam, a lintel with its ends turned up
  const torii = (q, x, y, w, h, k = 1) => {
    const f = P(), e = P(), t = h * 0.035 + 5, lx = w / 2 + h * 0.17;
    for (const s of [-1, 1]) {
      const bx = x + s * w / 2, tx = x + s * (w / 2 - h * 0.035);
      f.moveTo(bx - t, y); f.lineTo(tx - t * 0.8, y - h + t); f.lineTo(tx + t * 0.8, y - h + t); f.lineTo(bx + t, y); f.closePath();
      e.moveTo(bx - t, y); e.lineTo(tx - t * 0.8, y - h + t); e.moveTo(bx + t, y); e.lineTo(tx + t * 0.8, y - h + t);
      f.rect(bx - t * 1.5, y - t * 1.6, t * 3, t * 1.6);
    }
    const ny = y - h * 0.78; box(f, x - lx * 0.82, ny, lx * 1.64, t * 1.3); box(e, x - lx * 0.82, ny, lx * 1.64, t * 1.3);
    const L = [[x - lx - 10, y - h - t * 1.3], [x - lx * 0.5, y - h], [x + lx * 0.5, y - h], [x + lx + 10, y - h - t * 1.3], [x + lx + 2, y - h + t * 1.2], [x - lx - 2, y - h + t * 1.2]];
    f.moveTo(L[0][0], L[0][1]); for (const [a, b] of L) f.lineTo(a, b); f.closePath();
    e.moveTo(L[0][0], L[0][1]); for (const [a, b] of L) e.lineTo(a, b); e.closePath();
    q.fills.push([f, LACQ]); q.lines.push([e, VER, VERC, 1.15, k]);
  };
  // a roof over a ledge: the walked line is its top; the eaves turn up past its ends
  const roof = (q, x0, x1, y, d = 20, tip = 30) => {
    const f = P(), e = P();
    f.moveTo(x0 - tip, y - 14); f.lineTo(x0, y); f.lineTo(x1, y); f.lineTo(x1 + tip, y - 14); f.lineTo(x1 - 26, y + d); f.lineTo(x0 + 26, y + d); f.closePath();
    e.moveTo(x0 - tip, y - 14); e.lineTo(x0, y); e.lineTo(x1, y); e.lineTo(x1 + tip, y - 14);
    const u = P(); u.moveTo(x1 + tip, y - 14); u.lineTo(x1 - 26, y + d); u.lineTo(x0 + 26, y + d); u.lineTo(x0 - tip, y - 14);
    for (let x = x0 + 40; x < x1 - 30; x += 46) { u.moveTo(x, y + 3); u.lineTo(x, y + d - 2); }
    q.fills.push([f, '#3a0d10']); q.lines.push([u, 'rgba(255,82,54,0.55)', VERC, 0.7, 0.55]); q.lines.push([e, GOLD, PAPER, 1.5, 1]);
  };
  // lit paper: a window, a screen
  const paper = (q, x, y, w, h, a = 0.2, nx = 3, ny = 2) => {
    const f = P(), g = P(); box(f, x, y, w, h);
    for (let i = 0; i <= nx; i++) { g.moveTo(x + w * i / nx, y); g.lineTo(x + w * i / nx, y + h); }
    for (let i = 0; i <= ny; i++) { g.moveTo(x, y + h * i / ny); g.lineTo(x + w, y + h * i / ny); }
    q.fills.push([f, '#ffd896', a]); q.lines.push([g, 'rgba(255,196,90,0.5)', PAPER, 0.6, 0.5]);
  };

  // ---- 1: the school, left of the gate. Its screen is lit from inside (the shadows on it
  // are drawn each frame); its upper floor is the ledge you can reach from the gate's lintel
  {
    const q = piece(back, -640 + SCH, -40 + SCH), f = P(), e = P(); q.dx = SCH;
    box(f, -590, -330, 500, 330); box(f, -560, -520, 440, 190);
    for (const x of [-590, -90]) { e.moveTo(x, 0); e.lineTo(x, -330); }
    for (const x of [-560, -120]) { e.moveTo(x, -330); e.lineTo(x, -520); }
    e.moveTo(-600, -22); e.lineTo(-80, -22);
    q.fills.push([f, WOOD]); q.lines.push([e, 'rgba(255,150,90,0.5)', VERC, 0.8, 0.5]);
    paper(q, -520, -230, 360, 200, 0.2, 6, 3);
    paper(q, -210, -470, 70, 120, 0.12, 2, 3); paper(q, -540, -470, 70, 120, 0.12, 2, 3);
    roof(q, -600, -80, -330, 18, 34);
    const top = P(), te = P();
    top.moveTo(-640, -520); top.lineTo(-560, -548); top.lineTo(-420, -600); top.lineTo(-260, -600); top.lineTo(-120, -548); top.lineTo(-40, -520); top.lineTo(-80, -506); top.lineTo(-600, -506); top.closePath();
    te.moveTo(-640, -520); te.lineTo(-560, -548); te.lineTo(-420, -600); te.lineTo(-260, -600); te.lineTo(-120, -548); te.lineTo(-40, -520);
    q.fills.push([top, '#3a0d10']); q.lines.push([te, VER, VERC, 1.1, 0.8]);
    // behind the screen, upstairs: the mat, and the flower in its jar
    const jar = P(); jar.moveTo(-352, -334); jar.lineTo(-358, -356); jar.lineTo(-322, -356); jar.lineTo(-328, -334); jar.closePath(); jar.moveTo(-340, -356); jar.lineTo(-340, -392);
    jar.moveTo(-420, -334); jar.lineTo(-260, -334);
    q.lines.push([jar, 'rgba(190,220,255,0.7)', '#ffffff', 0.8, 0.7]);
    const fl = P(); for (let k = 0; k < 5; k++) { const a = k / 5 * PI * 2 - PI / 2; fl.moveTo(-340, -396); fl.lineTo(-340 + cos(a - 0.3) * 13, -396 + sin(a - 0.3) * 13); fl.lineTo(-340 + cos(a + 0.3) * 13, -396 + sin(a + 0.3) * 13); fl.closePath(); }
    q.lines.push([fl, '#ff7ae0', '#fff0fa', 0.9, 0.9]);
  }
  // ---- the great gate
  { const q = piece(back, 360, 760); torii(q, 560, 0, 190, 470); const e = P(); e.moveTo(410, -470); e.lineTo(710, -470); q.lines.push([e, GOLD, PAPER, 1.5, 1]); }
  // a post with a bracket: what a lantern hangs from. x, the foot's y, the hook's (deck's) y, which side the arm is
  const post = (q, x, fy, hy, s = 1) => {
    const e = P(), px = x + s * 58;
    e.moveTo(px, fy); e.lineTo(px, hy - 46); e.moveTo(px, hy - 34); e.lineTo(x, hy - 34); e.lineTo(x, hy - 12); e.moveTo(px, hy - 6); e.lineTo(px - s * 22, hy - 34);
    q.lines.push([e, 'rgba(255,170,110,0.55)', VERC, 0.9, 0.6]);
  };
  { const q = piece(back, 700, 860); post(q, 745, 0, -84); }
  { const q = piece(back, 4700, 4820); const e = P(); e.moveTo(4798, TER); e.lineTo(4798, TER - 176); e.lineTo(4740, TER - 176); e.lineTo(4740, TER - 152); e.moveTo(4798, TER - 150); e.lineTo(4776, TER - 176); q.lines.push([e, 'rgba(255,170,110,0.55)', VERC, 0.9, 0.6]); }
  { const q = piece(back, 2040, 2200); post(q, 2085, -6, -92); }
  // ---- 2: the poles of the rising stair, and the line of small lanterns strung between them
  {
    const q = piece(back, 1780, 3760), e = P(), dots = P(), feet = [0, W0, -BRIDGE.h + 6, UP];
    STAIR.forEach(([x, y], i) => { post(q, x, feet[i], y); });
    for (let i = 0; i < STAIR.length - 1; i++) {
      const [ax, ay] = STAIR[i], [bx, by] = STAIR[i + 1], x0 = ax + 58, y0 = ay - 46, x1 = bx + 58, y1 = by - 46;
      e.moveTo(x0, y0);
      for (let k = 1; k <= 12; k++) { const u = k / 12, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u + 70 * 4 * u * (1 - u) * 0.5; e.lineTo(x, y); if (k < 12) { dots.moveTo(x + 4, y + 9); dots.arc(x, y + 9, 4, 0, PI * 2); } }
    }
    q.lines.push([e, 'rgba(255,170,110,0.4)', VERC, 0.6, 0.5]); q.fills.push([dots, '#ff9a4a', 0.75]);
  }
  // ---- the drum bridge: the deck you walk, its rail, the arch under it
  {
    const q = piece(mid, BRIDGE.x0 - 20, BRIDGE.x1 + 20), f = P(), e = P(), rail = P();
    f.moveTo(arch[0][0], arch[0][1]); for (const [x, y] of arch) f.lineTo(x, y);
    for (let i = arch.length - 1; i >= 0; i--) { const u = i / (arch.length - 1); f.lineTo(arch[i][0], arch[i][1] + 16 + 30 * abs(u - 0.5) * 2 * (1 - abs(u - 0.5) * 2) * 4 * 0.25); }
    f.closePath();
    e.moveTo(arch[0][0], arch[0][1]); for (const [x, y] of arch) e.lineTo(x, y);
    rail.moveTo(arch[0][0], arch[0][1] - 30); for (const [x, y] of arch) rail.lineTo(x, y - 30);
    for (let i = 0; i < arch.length; i += 2) { rail.moveTo(arch[i][0], arch[i][1]); rail.lineTo(arch[i][0], arch[i][1] - 38); }
    q.fills.push([f, LACQ]); q.lines.push([rail, VER, VERC, 0.9, 0.7]); q.lines.push([e, GOLD, PAPER, 1.5, 1]);
    const b = piece(back, BRIDGE.x0, BRIDGE.x1), piers = P();
    for (const u of [0.22, 0.78]) { const x = BRIDGE.x0 + (BRIDGE.x1 - BRIDGE.x0) * u, y = -BRIDGE.h * sin(PI * u) ** 0.85; box(piers, x - 9, y + 14, 18, W0 - y - 10); }
    b.fills.push([piers, WOOD]); b.lines.push([piers, 'rgba(255,82,54,0.5)', VERC, 0.7, 0.5]);
  }
  // ---- the cloud over the pond
  {
    const q = piece(mid, CLOUD.x0 - 80, CLOUD.x1 + 80), f = P(), e = P(), y = CLOUD.y;
    const lobes = [[CLOUD.x0 - 30, 26, 44], [CLOUD.x0 + 60, 34, 60], [CLOUD.x0 + 170, 30, 70], [CLOUD.x0 + 290, 38, 64], [CLOUD.x1 - 40, 28, 56], [CLOUD.x1 + 30, 22, 40]];
    for (const [x, dy, r] of lobes) { f.moveTo(x + r, y + dy); f.ellipse(x, y + dy, r, r * 0.52, 0, 0, PI * 2); }
    e.moveTo(CLOUD.x0, y); e.lineTo(CLOUD.x1, y);
    for (const [x, dy, r] of lobes) { e.moveTo(x - r, y + dy + 4); e.quadraticCurveTo(x, y + dy + r * 0.7, x + r, y + dy + 4); }
    q.fills.push([f, '#b8c4ff', 0.16]); q.lines.push([e, '#c8d4ff', '#ffffff', 1.2, 0.9]);
  }
  // ---- 3: the pagoda: its storeys behind, its roofs (each the ledge it is), its spire
  {
    const q = piece(back, PC - 460, PC + 460), f = P(), e = P();
    for (let k = 0; k <= 5; k++) {
      const y0 = k ? ROOF(k).y : TER, y1 = k < 5 ? ROOF(k + 1).y : y0 - 70, hw = (k < 5 ? ROOF(k + 1).hw : 150) - 96;
      box(f, PC - hw, y1, hw * 2, y0 - y1);
      for (const s of [-1, 1]) { e.moveTo(PC + s * hw, y0); e.lineTo(PC + s * hw, y1); e.moveTo(PC + s * hw * 0.4, y0); e.lineTo(PC + s * hw * 0.4, y1); }
      if (k < 5) for (const s of [-1, 1]) paper(q, PC + s * hw * 0.7 - 22, y1 + 42, 44, y0 - y1 - 70, 0.16, 2, 2);
    }
    q.fills.unshift([f, WOOD]); q.lines.push([e, 'rgba(255,120,80,0.45)', VERC, 0.7, 0.5]);
    const sp = P(), ty = ROOF(5).y - 70; sp.moveTo(PC, ty); sp.lineTo(PC, ty - 190);
    for (let k = 0; k < 6; k++) { sp.moveTo(PC - 16 + k * 2, ty - 40 - k * 20); sp.lineTo(PC + 16 - k * 2, ty - 40 - k * 20); }
    const cap = P(); cap.moveTo(PC - 150, ty + 2); cap.lineTo(PC - 40, ty - 26); cap.lineTo(PC + 40, ty - 26); cap.lineTo(PC + 150, ty + 2); cap.closePath();
    q.fills.push([cap, '#3a0d10']); q.lines.push([cap, VER, VERC, 1, 0.8]); q.lines.push([sp, GOLD, PAPER, 1, 0.9]);
    const m = piece(mid, PC - 470, PC + 470);
    for (const r of roofs) roof(m, r.x0, r.x1, r.y, 22, 34);
  }
  // ---- stone lanterns along the garden's ways: a foot, a post, a lit box, a cap
  for (const [x, y] of [[1720, 0], [3700, UP], [4610, TER], [4900, TER], [5160, TER], [5430, TER], [6500, TER], [7160, STR], [11080, HILL], [11340, HILL]]) {
    const q = piece(back, x - 40, x + 40), f = P(), e = P(), lit = P();
    f.rect(x - 22, y - 10, 44, 10); f.rect(x - 8, y - 78, 16, 68); f.rect(x - 20, y - 86, 40, 8); f.rect(x - 17, y - 122, 34, 36);
    f.moveTo(x - 36, y - 122); f.lineTo(x - 12, y - 146); f.lineTo(x + 12, y - 146); f.lineTo(x + 36, y - 122); f.closePath();
    e.moveTo(x - 36, y - 122); e.lineTo(x - 12, y - 146); e.lineTo(x + 12, y - 146); e.lineTo(x + 36, y - 122); e.closePath(); e.moveTo(x, y - 146); e.lineTo(x, y - 158);
    e.rect(x - 17, y - 122, 34, 36); e.moveTo(x - 8, y - 86); e.lineTo(x - 8, y - 10); e.moveTo(x + 8, y - 86); e.lineTo(x + 8, y - 10);
    lit.rect(x - 10, y - 116, 20, 24);
    q.fills.push([f, '#14122c'], [lit, '#ffd896', 0.55]); q.lines.push([e, 'rgba(170,180,255,0.4)', '#e0e6ff', 0.8, 0.5]);
  }
  // ---- the bank up to the street: a small gate at the top
  { const q = piece(back, 6800, 7020); torii(q, 6930, STR, 110, 230, 0.8); }
  // ---- the town behind the street: dark houses, a lit window here and there; lanterns strung over the street
  {
    const q = piece(back, 7000, 9340), f = P(), e = P(), win = P(), dots = P(), rope = P();
    for (let x = 7040, k = 0; x < 9280; k++) {
      const wd = 150 + hash(k * 2.3) * 130, h = 190 + hash(k * 5.1) * 150;
      f.rect(x, STR - h, wd, h);
      f.moveTo(x - 16, STR - h); f.lineTo(x + wd / 2, STR - h - wd * 0.26); f.lineTo(x + wd + 16, STR - h); f.closePath();
      e.moveTo(x - 16, STR - h); e.lineTo(x + wd / 2, STR - h - wd * 0.26); e.lineTo(x + wd + 16, STR - h);
      for (let j = 0; j < 3; j++) if (hash(k * 7 + j) < 0.55) win.rect(x + 18 + j * (wd - 36) / 3, STR - h + 34 + hash(k + j) * 30, (wd - 60) / 3, 46);
      x += wd + 26 + hash(k) * 40;
    }
    for (let x = 7080; x < 9300; x += 320) {
      const y0 = STR - 430, x1 = x + 320;
      rope.moveTo(x, STR); rope.lineTo(x, y0); rope.moveTo(x, y0);
      for (let j = 1; j <= 10; j++) { const u = j / 10, rx = x + 320 * u, ry = y0 + 46 * 4 * u * (1 - u); rope.lineTo(rx, ry); if (j < 10) { dots.moveTo(rx + 5, ry + 10); dots.ellipse(rx, ry + 10, 5, 7, 0, 0, PI * 2); } }
    }
    q.fills.push([f, '#0c0a22'], [win, '#ffd896', 0.13], [dots, '#ff8a4a', 0.7]);
    q.lines.push([e, 'rgba(150,160,255,0.3)', '#e0e6ff', 0.7, 0.4], [rope, 'rgba(255,170,110,0.3)', VERC, 0.6, 0.4]);
  }
  // ---- 4: the stalls: an awning (the ledge), two posts, a counter, cloth, a row of small lights
  // (afloat now, on the canal, each on its boat: its awning is drawn, not stood on)
  STALLS.forEach(([x0, x1, hue], i) => {
    const B = CANAL.y - 6, q = piece(back, x0 - 50, x1 + 50), f = P(), e = P(), cloth = P(), dots = P(), y = B - 130;
    for (const x of [x0 + 14, x1 - 14]) { e.moveTo(x, B); e.lineTo(x, y); }
    box(f, x0 + 8, B - 52, x1 - x0 - 16, 52); e.moveTo(x0 + 4, B - 52); e.lineTo(x1 - 4, B - 52);
    f.moveTo(x0 - 40, B - 8); f.lineTo(x0 - 10, B + 6); f.lineTo(x1 + 10, B + 6); f.lineTo(x1 + 40, B - 8); f.lineTo(x1 + 8, B + 26); f.lineTo(x0 - 8, B + 26); f.closePath();
    e.moveTo(x0 - 40, B - 8); e.lineTo(x0 - 10, B + 6); e.lineTo(x1 + 10, B + 6); e.lineTo(x1 + 40, B - 8);
    for (let x = x0 + 14; x < x1 - 20; x += 34) { cloth.moveTo(x, y + 14); cloth.lineTo(x + 30, y + 14); cloth.lineTo(x + 30, y + 50 + ((x * 7) % 9)); cloth.lineTo(x, y + 50 + ((x * 3) % 9)); cloth.closePath(); }
    for (let x = x0 + 30; x < x1 - 20; x += 40) { dots.moveTo(x + 5, B - 64); dots.arc(x, B - 64, 5, 0, PI * 2); }
    q.fills.push([f, WOOD], [cloth, `hsl(${hue},80%,24%)`, 0.9], [dots, '#ffb060', 0.85]);
    q.lines.push([e, 'rgba(255,150,90,0.5)', VERC, 0.8, 0.5], [cloth, `hsl(${hue},100%,62%)`, PAPER, 0.7, 0.6]);
    roof(q, x0, x1, y, 14, 16);
  });
  // ---- the boat in the canal: its hull, a pole, a lantern at the stern
  {
    const q = piece(mid, CANAL.boat[0] - 50, CANAL.boat[1] + 50), f = P(), e = P(), [a, b] = CANAL.boat, y = STR - 6;
    f.moveTo(a - 44, y - 16); f.lineTo(a, y); f.lineTo(b, y); f.lineTo(b + 40, y - 20); f.lineTo(b + 6, y + 40); f.lineTo(a - 6, y + 40); f.closePath();
    e.moveTo(a - 44, y - 16); e.lineTo(a, y); e.lineTo(b, y); e.lineTo(b + 40, y - 20);
    const pole = P(); pole.moveTo(b + 22, y + 30); pole.lineTo(b + 30, y - 120); pole.moveTo(b + 30, y - 112); pole.lineTo(b + 8, y - 104); pole.lineTo(b + 8, y - 92);
    const lamp = P(); lamp.ellipse(b + 8, y - 76, 11, 16, 0, 0, PI * 2);
    q.fills.push([f, WOOD], [lamp, '#ffb060', 0.85]); q.lines.push([pole, 'rgba(255,170,110,0.55)', VERC, 0.8, 0.6], [e, GOLD, PAPER, 1.5, 1]);
  }
  // ---- the festival tower: posts and braces, its floors, a striped cloth round the top, the drum
  {
    const q = piece(back, YAG.x0 - 20, YAG.x1 + 20), e = P(), f = P(), cloth = P();
    for (const x of [9400, 9660]) { e.moveTo(x - 14, STR); e.lineTo(x, YAG.y); }
    for (let k = 0; k < 4; k++) { const y0 = STR - 125 * k, y1 = y0 - 125; e.moveTo(9400 - 14 + 14 * k / 4, y0); e.lineTo(9660, y1); e.moveTo(9660 - 14 + 14 * k / 4, y0); e.lineTo(9400, y1); }
    for (let x = YAG.x0, k = 0; x < YAG.x1; x += 30, k++) if (k % 2 === 0) box(cloth, x, YAG.y + 6, 30, 44);
    box(f, YAG.x0, YAG.y + 6, YAG.x1 - YAG.x0, 44);
    q.lines.push([e, 'rgba(255,150,90,0.45)', VERC, 0.9, 0.5]); q.fills.push([f, '#f4ead8', 0.16], [cloth, VER, 0.5]);
    const drum = P(); drum.ellipse(9486, YAG.y - 46, 30, 42, 0, 0, PI * 2); drum.moveTo(9464, YAG.y); drum.lineTo(9476, YAG.y - 10); drum.moveTo(9508, YAG.y); drum.lineTo(9496, YAG.y - 10);
    q.fills.push([drum, '#2a1408']); q.lines.push([drum, GOLD, PAPER, 0.9, 0.7]);
    // the rack the rockets stand in
    const rack = P(); rack.moveTo(RACK.x - 62, YAG.y); rack.lineTo(RACK.x - 50, YAG.y - 52); rack.lineTo(RACK.x + 22, YAG.y - 52); rack.lineTo(RACK.x + 30, YAG.y); rack.moveTo(RACK.x - 56, YAG.y - 26); rack.lineTo(RACK.x + 26, YAG.y - 26);
    q.lines.push([rack, 'rgba(255,196,90,0.7)', PAPER, 0.9, 0.7]);
    const m = piece(mid, YAG.x0 - 10, YAG.x1 + 10), e2 = P();
    for (const [a, b, y] of TOWER) { e2.moveTo(a, y); e2.lineTo(b, y); }
    e2.moveTo(YAG.x0, YAG.y); e2.lineTo(YAG.x1, YAG.y);
    m.lines.push([e2, GOLD, PAPER, 1.5, 1]);
  }
  // ---- 6: the long stair: a gate on every step, one behind another up the hill
  for (let i = 1; i < 3; i++) { const x = 10000 + 140 * i + 70, y = STR - 100 * i - 100; torii(piece(back, x - 100, x + 100), x, y, 96, 205, 0.75); }
  // ---- the two smooth walls (the terrace's, the hill's): dressed stone, each course lit from
  // below by the lantern that goes up it, a rope of paper strips along its top
  for (const [wx, y0, y1, x1] of [[TWALL, UP, TER, TWALL + 260], [SWALL, STR - 300, HILL, SWALL + 220]]) {
    const q = piece(front, wx - 20, x1), st = P(), lip = P(), f = P();
    // (course by course, the joints staggered, between two clean edges: the wall's face and a
    // quoin at its back. Each course ending where its last stone did was a ragged strip
    // floating in the stone)
    const end = x1 - 60;
    for (let y = y1 + 8, r = 0; y < y0 + 30; y += 46, r++) {
      const h = min(46, y0 + 40 - y);
      f.rect(wx, y, end - wx, h); st.moveTo(wx, y + h); st.lineTo(end, y + h);
      for (let x = wx + (r % 2 ? 46 : 92); x < end - 20; x += 92) { st.moveTo(x, y + h); st.lineTo(x + 6, y); }
    }
    st.moveTo(end, y1 + 8); st.lineTo(end, y0 + 40);
    lip.moveTo(wx, y1 + 4); for (let k = 1; k <= 8; k++) { const x = wx + (x1 - wx - 40) * k / 8; lip.lineTo(x - 14, y1 + 18); lip.moveTo(x, y1 + 6); lip.lineTo(x - 4, y1 + 26); lip.moveTo(x, y1 + 4); }
    q.fills.push([f, '#1a1840', 0.55]); q.lines.push([st, 'rgba(170,180,255,0.28)', '#e0e6ff', 0.7, 0.45], [lip, 'rgba(255,240,210,0.6)', '#ffffff', 0.7, 0.6]);
  }
  // ---- the shrine: its hall behind, its roof (the ledge), a rope with paper streamers
  {
    // (in front: the hall is stone now, and the ground's fill would hide it)
    const q = piece(front, SHRINE.x0 - 90, SHRINE.x1 + 90), f = P(), e = P(), y = SHRINE.y;
    box(f, SHRINE.x0 + 50, y, SHRINE.x1 - SHRINE.x0 - 100, HILL - y);
    for (let x = SHRINE.x0 + 50; x <= SHRINE.x1 - 50; x += (SHRINE.x1 - SHRINE.x0 - 100) / 6) { e.moveTo(x, HILL); e.lineTo(x, y); }
    e.moveTo(SHRINE.x0 + 50, y + 44); e.quadraticCurveTo((SHRINE.x0 + SHRINE.x1) / 2, y + 74, SHRINE.x1 - 50, y + 44);
    for (let k = 1; k < 8; k++) { const u = k / 8, x = SHRINE.x0 + 50 + (SHRINE.x1 - SHRINE.x0 - 100) * u, yy = y + 44 + 30 * 4 * u * (1 - u) * 0.5; e.moveTo(x, yy); e.lineTo(x - 5, yy + 12); e.lineTo(x + 5, yy + 22); e.lineTo(x - 4, yy + 34); }
    q.fills.push([f, WOOD]); q.lines.push([e, 'rgba(255,230,190,0.6)', '#ffffff', 0.8, 0.6]);
    paper(q, SHRINE.x0 + 150, y + 50, 90, HILL - y - 60, 0.16, 2, 2); paper(q, SHRINE.x1 - 240, y + 50, 90, HILL - y - 60, 0.16, 2, 2);
    const wing = P(), we = P();
    wing.moveTo(SHRINE.x0 - 84, y + 78); wing.lineTo(SHRINE.x0, y); wing.lineTo(SHRINE.x1, y); wing.lineTo(SHRINE.x1 + 84, y + 78); wing.lineTo(SHRINE.x1 + 40, y + 70); wing.lineTo(SHRINE.x1 - 20, y + 26); wing.lineTo(SHRINE.x0 + 20, y + 26); wing.lineTo(SHRINE.x0 - 40, y + 70); wing.closePath();
    we.moveTo(SHRINE.x0 - 84, y + 78); we.lineTo(SHRINE.x0, y); we.moveTo(SHRINE.x1, y); we.lineTo(SHRINE.x1 + 84, y + 78);
    q.fills.push([wing, '#3a0d10']); q.lines.push([we, VER, VERC, 1.1, 0.85]);
    torii(piece(back, 11120, 11340), 11230, HILL, 130, 260, 0.8);
  }
  return { back, mid, front, fuse: FUSE };
}
function drawPieces(ctx, list, view) {
  for (const q of list) {
    if (q.x1 < view.x0 || q.x0 > view.x1) continue;
    if (q.dx) { ctx.save(); ctx.translate(q.dx, 0); }
    for (const [p, style, a] of q.fills) { ctx.globalAlpha = a ?? 1; ctx.fillStyle = style; ctx.fill(p); }
    ctx.globalAlpha = 1;
    for (const [p, edge, core, w, k] of q.lines) glow(ctx, p, edge, core, w, k);
    if (q.dx) ctx.restore();
  }
}

// the moon, full and near; and far off over the town, somebody else's fireworks
// (the moon is the world's own, not the engine's: lower in the sky than that one, clear of the
// line where the hints are read, which it washed out)
function drawSky(R, Wd, Ht) {
  const { ctx } = R, t = R.t;
  {
    const x = Wd * 0.74 - R.cam.x * R.z * 0.02, y = Ht * 0.38, r = Ht * 0.085;
    R.bodyX = x; R.bodyY = y;
    const g = ctx.createRadialGradient(x, y, 0, x, y, Ht * 0.6);
    g.addColorStop(0, 'rgba(255,236,190,0.16)'); g.addColorStop(0.15, 'rgba(255,220,170,0.06)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, Wd, Ht);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,236,190,0.05)'; ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,236,190,0.08)'; ctx.beginPath(); ctx.arc(x, y, r * 1.8, 0, PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#fff3d2'; ctx.beginPath(); ctx.arc(x, y, r, 0, PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(214,170,130,0.3)';
    for (const [ox, oy, rr] of [[-0.3, -0.2, 0.26], [0.28, 0.1, 0.2], [-0.05, 0.4, 0.16], [0.3, -0.42, 0.1]]) { ctx.beginPath(); ctx.arc(x + r * ox, y + r * oy, r * rr, 0, PI * 2); ctx.fill(); }
  }
  const n = floor(t / 2.7), u = t / 2.7 - n;
  if (hash(n + 3) < 0.7) {
    const x = Wd * (0.08 + 0.84 * hash(n)), y = Ht * (0.1 + 0.32 * hash(n + 1)), r = Ht * (0.03 + 0.05 * hash(n + 2)) * (1 - exp(-5 * u)), a = (1 - u) ** 1.5 * 0.5;
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `hsla(${[18, 48, 330, 190][n % 4]},100%,70%,${a})`; ctx.lineWidth = 1.2 * R.dpr; ctx.beginPath();
    for (let k = 0; k < 14; k++) { const an = k / 14 * PI * 2 + n; ctx.moveTo(x + cos(an) * r * 0.55, y + sin(an) * r * 0.55 + u * u * 8); ctx.lineTo(x + cos(an) * r, y + sin(an) * r + u * u * 14); }
    ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
  }
}

function drawBack(R, G, view, w, sc) {
  const { ctx } = R, t = R.t, see = (a, b) => b > view.x0 && a < view.x1;
  // the water under the drum bridge is the pond's own (drawn by the engine: it is in `water`)
  drawPieces(ctx, sc.back, view);

  // ---- the school's screen: the class in the mantis stance, and who is teaching it
  if (see(-640 + SCH, -40 + SCH)) {
    const sh = P(), m = G.mantis, near = smooth((700 - abs(m.pos.x + 200 - SCH)) / 500);
    for (let i = 0; i < 4; i++) studentPath(sh, -486 + i * 50, -36, 0.88, t * 1.1 + (i % 2) * 0.4);
    ctx.save(); ctx.translate(SCH, 0); ctx.beginPath(); ctx.rect(-520, -230, 360, 200); ctx.clip();
    ctx.strokeStyle = 'rgba(20,8,14,0.82)'; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.stroke(sh);
    const tm = P(); mantisPath(tm, -248, -34, 1.36, -1, near * (0.6 + 0.4 * sin(t * 0.7)));
    ctx.fillStyle = 'rgba(20,8,14,0.82)'; ctx.lineWidth = 7; ctx.stroke(tm); ctx.fill(tm);
    ctx.restore();
  }

  // ---- the other mantis, far off behind the grove: it looks round, steps into its flower, and the flower shuts
  const O = w.other;
  if (see(O.x - 260, O.x + 260)) {
    const tt = O.t, rock = P(), fx = O.x + 74, fy = O.y - 46;
    rock.moveTo(O.x - 150, O.y + 70); rock.lineTo(O.x - 110, O.y + 6); rock.lineTo(O.x - 30, O.y); rock.lineTo(O.x + 96, O.y + 2); rock.lineTo(O.x + 150, O.y + 40); rock.lineTo(O.x + 130, O.y + 110); rock.lineTo(O.x - 100, O.y + 120); rock.closePath();
    ctx.fillStyle = 'rgba(14,14,46,0.9)'; ctx.fill(rock); glow(ctx, rock, 'rgba(150,170,255,0.35)', '#e0e6ff', 0.7, 0.45);
    const open = tt < 0 ? 1 : 1 - smooth((tt - 3.6) / 1.2), go = tt < 0 ? 0 : smooth((tt - 2.3) / 1.2);
    // the flower: petals round a bright heart; shut, a bud
    const fl = P(), pr = 7 + 15 * open;
    for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2 + t * 0.2; fl.moveTo(fx, fy); fl.lineTo(fx + cos(a - 0.34) * pr, fy + sin(a - 0.34) * pr); fl.lineTo(fx + cos(a) * pr * 1.25, fy + sin(a) * pr * 1.25); fl.lineTo(fx + cos(a + 0.34) * pr, fy + sin(a + 0.34) * pr); fl.closePath(); }
    fl.moveTo(fx, fy + 8); fl.lineTo(fx, O.y + 2);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,122,224,${0.1 + 0.22 * open})`; ctx.beginPath(); ctx.arc(fx, fy, 12 + 26 * open, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    glow(ctx, fl, '#ff7ae0', '#fff0fa', 0.9, 0.5 + 0.5 * open);
    if (go < 1) {
      const look = tt < 0 ? 1 : 1 - 2 * smooth((tt - 0.2) / 0.5) + 2 * smooth((tt - 1.8) / 0.5);
      drawOther(ctx, O.x - 8 + 74 * go, O.y - 18 * go, 0.8 * (1 - 0.72 * go), look, go * go);
    }
  }

  // ---- the fireworks' bursts, in the sky behind everything
  const RK = w.rockets;
  if (RK.bursts.length) {
    ctx.globalCompositeOperation = 'lighter';
    for (const b of RK.bursts) {
      if (!see(b.x - b.R - 40, b.x + b.R + 40)) continue;
      const u = t - b.t0, r = b.R * (1 - exp(-3.4 * u)), a = max(0, 1 - u / b.life), sag = 70 * u * u;
      ctx.strokeStyle = `hsla(${b.hue},100%,${62 + 24 * a}%,${a})`; ctx.lineWidth = 2.4; ctx.beginPath();
      for (let k = 0; k < b.n; k++) { const an = k / b.n * PI * 2 + b.ph, c = cos(an), s = sin(an), r1 = r * (0.86 + 0.14 * ((k * 7) % 5) / 4); ctx.moveTo(b.x + c * r1 * 0.62, b.y + s * r1 * 0.62 + sag * 0.6); ctx.lineTo(b.x + c * r1, b.y + s * r1 + sag); }
      ctx.stroke();
      ctx.strokeStyle = `hsla(${(b.hue + 40) % 360},100%,82%,${a * 0.9})`; ctx.lineWidth = 1.4; ctx.beginPath();
      for (let k = 0; k < b.n; k += 2) { const an = (k + 0.5) / b.n * PI * 2 + b.ph, c = cos(an), s = sin(an); ctx.moveTo(b.x + c * r * 0.3, b.y + s * r * 0.3 + sag * 0.3); ctx.lineTo(b.x + c * r * 0.5, b.y + s * r * 0.5 + sag * 0.5); }
      ctx.stroke();
      if (u < 0.3) { const fa = (1 - u / 0.3) * 0.16; for (const fr of [0.5, 0.8, 1.2]) { ctx.fillStyle = `hsla(${b.hue},100%,85%,${fa})`; ctx.beginPath(); ctx.arc(b.x, b.y, (40 + 420 * u) * fr, 0, PI * 2); ctx.fill(); } }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---- the dragon's bearers: a pole down from it to each, and they run under it
  const D = w.dragon, C = w.dragonPl.chains[0].nodes, N = w.dragonPl.nodes;
  if (see(N[C[0]].x - 80, N[C[DR.N - 1]].x + 160)) {
    // (over the canal they stand in a long barge, poled along under it)
    const poles = P(), men = P(), bob = sin(t * 2.2) * 2.5, B = STR + 30 + bob, bx0 = N[C[1]].x - 40, bx1 = N[C[DR.N - 2]].x + 10;
    for (let i = 2; i < DR.N; i += 3) {
      const n = N[C[i]], fxp = n.x - 10 * D.rear * i, step = sin(t * 9 + i) * 7 * (D.state === 'wait' ? 0.3 : 1), wet = fxp > 7400 && fxp < 9200, fy = wet ? B : STR;
      poles.moveTo(n.x, n.y + 40); poles.lineTo(fxp, fy - 62);
      men.moveTo(fxp + 9, fy - 76); men.arc(fxp, fy - 76, 9, 0, PI * 2);
      men.moveTo(fxp, fy - 66); men.lineTo(fxp, fy - 34); men.lineTo(fxp - 9 + step, fy); men.moveTo(fxp, fy - 34); men.lineTo(fxp + 9 - step, fy);
    }
    if (bx1 > 7400) {
      const hull = P(), a = max(bx0, 7380), b = min(bx1, 9230);
      hull.moveTo(a - 30, B - 12); hull.lineTo(a, B); hull.lineTo(b, B); hull.lineTo(b + 40, B - 16); hull.lineTo(b + 10, B + 24); hull.lineTo(a - 6, B + 24); hull.closePath();
      ctx.fillStyle = '#2c0a0e'; ctx.fill(hull); glow(ctx, hull, VER, VERC, 1, 0.7);
    }
    glow(ctx, poles, 'rgba(255,196,90,0.5)', PAPER, 0.8, 0.6);
    ctx.strokeStyle = 'rgba(160,170,255,0.5)'; ctx.lineWidth = 3; ctx.stroke(men);
  }
  // ---- the ropes of lanterns over the canal: two tall poles each, the rope sagging between
  // them, low enough at the middle to brush the dragon's back as it ducks under
  for (const r of w.ropes) {
    if (!see(r.x - 200, r.x + 200)) continue;
    // its low point: just over the dragon's back, when the dragon is under it
    let low = STR - 300;
    for (let i = 0; i < DR.N - 1; i++) { const a = w.dragonNodes[i], b = w.dragonNodes[i + 1]; if (a.x <= r.x && b.x > r.x) { low = min(low, a.y + (b.y - a.y) * (r.x - a.x) / ((b.x - a.x) || 1) - 26); break; } }
    r.low = r.low === undefined ? low : r.low + (low - r.low) * 0.25;
    const rope = P(), pole = P(), lamps = P(), sw = r.swing * sin(t * 18) * 10, top = STR - 560, Bw = CANAL_Y - 6;
    for (const s of [-1, 1]) { pole.moveTo(r.x + s * 170, Bw); pole.lineTo(r.x + s * 170, top); }
    rope.moveTo(r.x - 170, top + 6);
    for (let k = 1; k <= 16; k++) { const u = k / 16, x = r.x - 170 + 340 * u, d = 1 - (2 * u - 1) ** 2, y = top + 6 + (r.low - top - 6) * d + sw * d; rope.lineTo(x, y); if (k % 2 === 1 && k < 16) { lamps.moveTo(x + 6, y + 12); lamps.ellipse(x, y + 12, 6, 9, 0, 0, PI * 2); } }
    glow(ctx, pole, 'rgba(255,150,90,0.5)', VERC, 0.9, 0.6); glow(ctx, rope, GOLD, PAPER, 1, 0.9);
    // (they burn brighter as the dragon brings you to them)
    const near = w.dragon.state === 'dance' ? max(0, 1 - abs(G.mantis.pos.x - r.x) / 600) : 0;
    ctx.fillStyle = `rgba(255,${120 + 80 * near},70,${0.7 + 0.3 * near})`; ctx.fill(lamps); glow(ctx, lamps, '#ffd27a', PAPER, 0.7, 0.6 + 0.4 * near);
  }
}

function drawLantern(ctx, L, t) {
  if (L.gone > 0.45) return;
  const a = L.gone > 0 ? 1 - L.gone / 0.45 : 1, x = L.x, y = L.y + 6, h = 70, wd = 30, lit = L.lit;
  const body = P(), ribs = P(), caps = P();
  body.moveTo(x - 16, y); body.bezierCurveTo(x - wd - 8, y + h * 0.2, x - wd - 8, y + h * 0.8, x - 16, y + h); body.lineTo(x + 16, y + h); body.bezierCurveTo(x + wd + 8, y + h * 0.8, x + wd + 8, y + h * 0.2, x + 16, y); body.closePath();
  for (let k = 1; k < 6; k++) { const yy = y + h * k / 6, ww = 16 + (wd - 6) * sin(PI * k / 6) ** 0.7; ribs.moveTo(x - ww, yy); ribs.lineTo(x + ww, yy); }
  caps.rect(x - 18, y - 4, 36, 6); caps.rect(x - 16, y + h, 32, 6); caps.moveTo(x, y + h + 6); caps.lineTo(x, y + h + 20);
  ctx.globalAlpha = a;
  if (lit > 0.02) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `hsla(${L.hue},100%,60%,${0.07 * lit})`; ctx.beginPath(); ctx.arc(x, y + h / 2, 150, 0, PI * 2); ctx.fill();
    ctx.fillStyle = `hsla(${L.hue},100%,62%,${0.12 * lit})`; ctx.beginPath(); ctx.arc(x, y + h / 2, 78, 0, PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.fillStyle = lit > 0.02 ? `hsla(${L.hue + 8},100%,${46 + 22 * lit}%,${0.55 + 0.4 * lit})` : 'rgba(70,20,22,0.92)'; ctx.fill(body);
  ctx.strokeStyle = lit > 0.02 ? 'rgba(120,40,10,0.5)' : 'rgba(255,110,80,0.4)'; ctx.lineWidth = 1; ctx.stroke(ribs);
  glow(ctx, body, lit > 0.5 ? '#ffd27a' : VER, PAPER, 1, a * (0.55 + 0.45 * lit));
  ctx.fillStyle = '#12070a'; ctx.fill(caps); glow(ctx, caps, GOLD, PAPER, 0.7, a * 0.7);
  ctx.globalAlpha = 1;
}

function drawMid(R, G, view, w, sc) {
  const { ctx } = R, t = R.t, see = (a, b) => b > view.x0 && a < view.x1;
  drawPieces(ctx, sc.mid, view);

  // ---- bamboo: the rings at its joints, a spray of leaves at its top
  const rings = P(), leaves = P(), dim = P(); let any = false;
  for (const b of w.culms) {
    if (b.box.x1 < view.x0 || b.box.x0 > view.x1 || b.box.y0 > view.y1) continue;
    const C = b.chains[0].nodes, Nn = b.nodes; any = true;
    for (let i = 2; i < C.length - 1; i += 2) {
      const p = Nn[C[i]], q = Nn[C[i + 1]], dx = q.x - p.x, dy = q.y - p.y, l = hypot(dx, dy) || 1, r = p.r + 2.5;
      const rg = b.decor ? dim : rings;
      rg.moveTo(p.x + dy / l * r, p.y - dx / l * r); rg.lineTo(p.x - dy / l * r, p.y + dx / l * r);
      if (b.decor) continue;
      if (i > C.length * 0.45) for (const s of [-1, 1]) { const a = Math.atan2(dy, dx) + s * (0.9 + 0.2 * sin(t * 1.3 + i + b.x)), ll = 30 + (i * 7) % 16; leaves.moveTo(p.x, p.y); leaves.quadraticCurveTo(p.x + cos(a) * ll * 0.6 + dx * 0.3, p.y + sin(a) * ll * 0.6 + dy * 0.3, p.x + cos(a) * ll + dx * 0.5, p.y + sin(a) * ll + 6); }
    }
  }
  if (any) { ctx.strokeStyle = 'rgba(120,220,180,0.16)'; ctx.lineWidth = 1.2; ctx.stroke(dim); ctx.strokeStyle = 'rgba(190,255,150,0.55)'; ctx.lineWidth = 1.4; ctx.stroke(rings); ctx.strokeStyle = 'rgba(150,235,120,0.6)'; ctx.lineWidth = 1.6; ctx.stroke(leaves); }

  // ---- the lanterns, and the chimes
  for (const L of w.lanterns) if (see(L.x - 170, L.x + 170) && L.y < view.y1 + 200 && L.y > view.y0 - 200) drawLantern(ctx, L, t);
  for (const c of w.chimes) {
    if (!see(c.x - 60, c.x + 60)) continue;
    const sw = sin(t * 1.6 + c.x) * 0.12 + (c.ringT < 1.5 ? sin(c.ringT * 22) * 0.5 * (1 - c.ringT / 1.5) : 0), p = P(), top = c.y - 34;
    p.moveTo(c.x, top - 22); p.lineTo(c.x, top);
    p.moveTo(c.x - 14, top + 22); p.quadraticCurveTo(c.x - 13, top, c.x, top); p.quadraticCurveTo(c.x + 13, top, c.x + 14, top + 22); p.closePath();
    p.moveTo(c.x, top + 20); p.lineTo(c.x + sin(sw) * 44, top + 20 + cos(sw) * 44);
    const sx = c.x + sin(sw) * 44, sy = top + 20 + cos(sw) * 44; p.rect(sx - 7, sy, 14, 34);
    glow(ctx, p, '#bfe8ff', '#ffffff', 0.9, c.ringT < 1.5 ? 1 : 0.75);
  }

  // ---- the petal, on its cloud, until it is taken
  const pet = w.secrets[0];
  if (!pet.found && see(pet.x - 60, pet.x + 60)) {
    const p = P(), y = pet.y + 6 + sin(t * 1.6) * 5, x = pet.x;
    p.moveTo(x, y - 20); p.quadraticCurveTo(x + 17, y - 4, x, y + 20); p.quadraticCurveTo(x - 17, y - 4, x, y - 20);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,122,224,0.16)'; ctx.beginPath(); ctx.arc(x, y, 42, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(255,150,230,0.5)'; ctx.fill(p); glow(ctx, p, '#ff7ae0', '#fff0fa', 1.1, 1);
  }

  // ---- the dragon
  const D = w.dragon, C = w.dragonPl.chains[0].nodes, N = w.dragonPl.nodes, head = N[C[DR.N - 1]];
  if (see(N[C[0]].x - 120, head.x + 200)) {
    const top = [], bot = [];
    for (let i = 0; i < DR.N; i++) {
      const p = N[C[i]], a = N[C[max(0, i - 1)]], b = N[C[min(DR.N - 1, i + 1)]], dx = b.x - a.x, dy = b.y - a.y, l = hypot(dx, dy) || 1;
      const th = (i < 3 ? 14 + i * 11 : 46) * (i > DR.N - 3 ? 1.12 : 1);
      top.push([p.x, p.y]); bot.push([p.x - dy / l * th, p.y + dx / l * th]);
    }
    const body = P(), belly = P(), spine = P(), scales = P(), fins = P();
    body.moveTo(top[0][0], top[0][1]); for (const [x, y] of top) body.lineTo(x, y); for (let i = DR.N - 1; i >= 0; i--) body.lineTo(bot[i][0], bot[i][1]); body.closePath();
    belly.moveTo(bot[0][0], bot[0][1]); for (const [x, y] of bot) belly.lineTo(x, y);
    spine.moveTo(top[0][0], top[0][1]); for (const [x, y] of top) spine.lineTo(x, y);
    for (let i = 1; i < DR.N - 1; i++) {
      const [tx, ty] = top[i], [bx, by] = bot[i], [nx, ny] = top[i + 1], [mx, my] = bot[i + 1];
      // a hoop of the paper body, and scales between the hoops
      scales.moveTo(tx, ty); scales.lineTo(bx, by);
      for (const f of [0.3, 0.62]) { const ax = tx + (bx - tx) * f, ay = ty + (by - ty) * f, cx = nx + (mx - nx) * f, cy = ny + (my - ny) * f; scales.moveTo(ax, ay); scales.quadraticCurveTo((ax + cx) / 2 + (by - ty) * 0.16, (ay + cy) / 2 + 10, cx, cy); }
      // the cloth along its belly, flying
      const fl = 16 + 8 * sin(t * 7 + i * 1.7); fins.moveTo(bx, by); fins.lineTo((bx + mx) / 2 - 8, (by + my) / 2 + fl); fins.lineTo(mx, my);
    }
    // the tail's tuft
    fins.moveTo(top[0][0], top[0][1]); fins.lineTo(top[0][0] - 46, top[0][1] - 10 + 10 * sin(t * 6)); fins.moveTo(top[0][0], top[0][1] + 6); fins.lineTo(top[0][0] - 40, top[0][1] + 22 + 10 * sin(t * 6 + 1));
    ctx.fillStyle = '#4a0c10'; ctx.fill(body);
    ctx.strokeStyle = 'rgba(255,196,90,0.45)'; ctx.lineWidth = 1.2; ctx.stroke(scales);
    glow(ctx, fins, GOLD, PAPER, 0.9, 0.7); glow(ctx, belly, VER, VERC, 1.1, 0.8); glow(ctx, spine, GOLD, PAPER, 1.6, 1);
    // the head: jaws, a horn, an eye, whiskers; and when it has reared it turns and looks back at you
    const pv = N[C[DR.N - 2]], ang = Math.atan2(head.y - pv.y, head.x - pv.x), fl = 1 - 2 * D.look;
    ctx.save(); ctx.translate(head.x, head.y + 20); ctx.rotate(ang * (1 - D.look) * 0.6); ctx.scale(fl, 1);
    const hd = P(), dt = P(), eye = P(), jaw = 10 + 8 * sin(t * (D.state === 'wait' ? 2 : 6));
    hd.moveTo(-34, -30); hd.lineTo(10, -44); hd.lineTo(64, -34); hd.lineTo(110, -18); hd.lineTo(118, 0); hd.lineTo(60, 6); hd.lineTo(20, 4); hd.lineTo(-30, 26); hd.closePath();
    hd.moveTo(20, 8); hd.lineTo(64, 10 + jaw * 0.4); hd.lineTo(108, 8 + jaw); hd.lineTo(96, 22 + jaw); hd.lineTo(30, 34 + jaw * 0.5); hd.lineTo(-24, 30); hd.closePath();
    dt.moveTo(4, -42); dt.lineTo(-30, -84); dt.lineTo(-4, -60); dt.lineTo(-22, -96);          // the horns
    dt.moveTo(112, -6); dt.quadraticCurveTo(150, -30 + 8 * sin(t * 3), 176, -6 + 12 * sin(t * 3)); dt.moveTo(110, 2); dt.quadraticCurveTo(146, 26 + 8 * sin(t * 3 + 1), 170, 36 + 10 * sin(t * 3 + 1));   // whiskers
    for (let k = 0; k < 5; k++) { dt.moveTo(-30, -26 + k * 12); dt.lineTo(-66 - 8 * sin(t * 5 + k), -34 + k * 16); }   // the mane
    for (let k = 0; k < 4; k++) { dt.moveTo(40 + k * 17, 7); dt.lineTo(46 + k * 17, 16); dt.lineTo(52 + k * 17, 7); }   // teeth
    eye.arc(56, -20, 9, 0, PI * 2);
    ctx.fillStyle = '#5a0e12'; ctx.fill(hd); glow(ctx, hd, VER, VERC, 1.2, 1); glow(ctx, dt, GOLD, PAPER, 1, 0.9);
    ctx.fillStyle = '#fff6d8'; ctx.fill(eye); ctx.fillStyle = '#12070a'; ctx.beginPath(); ctx.arc(56 + 3 * (1 - D.look * 2) * 0, -20, 3.6, 0, PI * 2); ctx.fill();
    ctx.restore();
  }

  // ---- the rockets: in their rack, burning, flying; the fuse
  const RK = w.rockets;
  if (see(RACK.x - 200, 12000) && view.y0 < YAG.y + 200) {
    const fz = P(), F = sc.fuse;
    fz.moveTo(RACK.x - 12, YAG.y - 52); fz.quadraticCurveTo(F.x + 10, F.y - 30, F.x, F.y); fz.moveTo(F.x + 6, F.y); fz.arc(F.x, F.y, 6, 0, PI * 2);
    glow(ctx, fz, RK.state === 'fuse' ? '#fff6d8' : 'rgba(255,196,90,0.8)', '#ffffff', 0.9, RK.state === 'rack' ? 0.6 + 0.4 * sin(t * 5) : 1);
    for (const r of w.rocketList) {
      if (r.done) continue;
      const hx = r.x, hy = r.y, body = P(), stick = P();
      const px = -r.dy, py = r.dx;
      stick.moveTo(hx - r.dx * 100, hy - r.dy * 100); stick.lineTo(hx, hy);
      body.moveTo(hx - r.dx * 34 + px * 8, hy - r.dy * 34 + py * 8); body.lineTo(hx + px * 8, hy + py * 8); body.lineTo(hx + r.dx * 18, hy + r.dy * 18); body.lineTo(hx - px * 8, hy - py * 8); body.lineTo(hx - r.dx * 34 - px * 8, hy - r.dy * 34 - py * 8); body.closePath();
      glow(ctx, stick, GOLD, PAPER, 1.3, 1);
      ctx.fillStyle = `hsl(${r.hue},80%,28%)`; ctx.fill(body); glow(ctx, body, `hsl(${r.hue},100%,62%)`, PAPER, 1, 1);
      if (r.live) {
        ctx.globalCompositeOperation = 'lighter';
        const fx = hx - r.dx * 40, fy = hy - r.dy * 40;
        ctx.fillStyle = 'rgba(255,220,150,0.5)'; ctx.beginPath(); ctx.arc(fx, fy, 12 + 5 * sin(t * 40), 0, PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,170,90,0.35)';
        for (let k = 0; k < min(12, r.tn); k++) { ctx.beginPath(); ctx.arc(r.trail[k * 2], r.trail[k * 2 + 1], 3 + (k * 5) % 4, 0, PI * 2); ctx.fill(); }
        ctx.globalCompositeOperation = 'source-over';
      }
    }
  }
}

function drawFront(R, G, view, w, sc) {
  const { ctx } = R, t = R.t;
  drawPieces(ctx, sc.front, view);
  // ---- the moon in the pond: broken bars of light, a disc of them, under the lantern that goes up to it
  if (view.x1 > 1860 && view.x0 < 2310 && view.y1 > W0) {
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 9; k++) {
      const u = (k + 0.5) / 9, hw = 74 * Math.sqrt(1 - (2 * u - 1) ** 2), y = W0 + 8 + k * 6.5, x = 2085 + sin(t * 1.1 + k * 1.3) * 5;
      ctx.fillStyle = `rgba(255,240,200,${0.34 - 0.012 * k + 0.06 * sin(t * 2 + k)})`; ctx.fillRect(x - hw, y, hw * 2, 2.6);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}

export default {
  id: 'lanterns', name: 'THE LANTERN GARDEN',
  par: 56,                       // lanterns-run (the dragon, the rockets): 33.9 to 34.0 s from the gate, about 20 for the road up to it; the generic bot (FULL=1 beatable, the stair) 65 s; naive 53 to 55 s
  calm: 'lanterns',
  ambience: 'marsh',
  theme: {
    sky: [[0, '#03041a'], [0.4, '#0a0e3c'], [0.72, '#231a5c'], [0.9, '#5a2a6a'], [1, '#a04a5a']],
    body: 'none', stars: true, clouds: true, particles: 'fireflies', layerVPar: 0.14, starCol: '225,228,255',
    layerCol: ['#0a0c30', '#0c0c34', '#0f0a2e'], layerEdge: ['rgba(150,170,255,0.12)', 'rgba(255,150,120,0.14)', 'rgba(255,200,140,0.2)'], haze: '26,18,70',
    greenCol: ['#0c1240', '#0b1a3a', '#0c2434'], roofCol: ['rgba(255,82,54,0.3)', 'rgba(255,82,54,0.45)', 'rgba(255,90,60,0.6)'], bloomCol: ['rgba(255,150,200,0.45)', 'rgba(255,150,200,0.65)', 'rgba(255,160,205,0.85)'],
    layerGlow: 'rgba(255,196,110,',
    stemFill: '#08141a', stemEdge: '#6ad6b0', stemCore: '#e6fff4',
    leafFill: '#0a2420', leafEdge: '#58e0a0', leafCore: '#dcffee', vein: 'rgba(88,224,160,0.36)',
    bladeEdge: '#9be870', bladeCore: '#f0ffd8', vineEdge: '#c8d86a',
    padFill: '#0c2e2a', padEdge: '#62f0c0', padCore: '#e0fff4',
    ground: 'rock', groundFill: '#0b0a1e', groundEdge: '#ffb070', groundCore: '#fff0dc', tuft: 'rgba(140,220,160,0.36)',
    water: 'rgba(4,8,34,0.93)', waterEdge: '#7aa2ff', waterCore: '#e4ecff', glint: '255,226,170',
    facet: 'rgba(106,214,176,0.2)', cattail: '#3a2a16', cattailEdge: '#ffc870',
    banner: '#ffc45a', island: '#0b0a1e', islandEdge: 'rgba(255,176,112,0.45)',
  },
  air: { mist: '255,170,130', mistA: 0.05, rays: '200,214,255', raysA: 0.05, lantern: '255,232,180' },
  bloom: ['#ffb0d0', '#ffd27a', '#fff2e0'],
  layerItem, layerPath,
  /* In D, all three: the garden's own in the Phrygian (the nearest this has to the in-sen
     scale: plucked like a koto, a flute over it, one drum now and then); the dragon's, the
     same mode at twice the pace, festival drums, in on a crash; and the rockets', the same D
     gone Lydian and bright. */
  moods: {
    lanterns: { bpm: 74, steps: 16, root: 62, mode: 'phrygian', prog: [0, 1, 0, 3, 0, 6, 1, 0],
      lead: { inst: 'flute', oct: 1, rhythm: 'x.....x...x.....', vol: 0.42 },
      bass: { inst: 'tri', pat: 'R...........5...', vol: 0.5 },
      comp: { inst: 'pluck', kind: 'arp', pat: 'x..x..x...x.x...', vol: 0.26 },
      pad: { inst: 'pad', vol: 0.1, dark: true },
      drums: { tom: 'x...............', shaker: '......x.......x.' }, echo: 0.42 },
    dragon: { bpm: 148, steps: 16, root: 62, mode: 'phrygian', prog: [0, 1, 0, 6, 0, 1, 3, 1], enter: 'crash',
      lead: { inst: 'pulse', oct: 1, rhythm: 'x.xx..x.x.xx.x..', vol: 0.32 },
      bass: { inst: 'bass', pat: 'R.R.RORO5.5.RORO', vol: 0.5 },
      comp: { inst: 'pluck', kind: 'chord', pat: 'x..x..x.x..x..x.', vol: 0.2 },
      drums: { kick: 'x..x..x.x..x..x.', tom: 'x.xx.xx.x.xx.xxx', snare: '....X.......X...', hat: '..x...x...x...x.', timp: 'x.......x.......' }, echo: 0.16 },
    fireworks: { bpm: 126, steps: 16, root: 62, mode: 'lydian', prog: [0, 4, 1, 4, 0, 5, 1, 4],
      lead: { inst: 'flute', oct: 1, rhythm: 'x...x.x.x...x.xx', vol: 0.44 },
      bass: { inst: 'tri', pat: 'R.......5...R.5.', vol: 0.5 },
      comp: { inst: 'bell', kind: 'arp', pat: 'x.x.x.x.x.x.x.x.', vol: 0.16, oct: 1 },
      pad: { inst: 'choir', vol: 0.16 },
      drums: { kick: 'x.......x.......', tom: '......x.......xx', shaker: 'x.x.x.x.x.x.x.x.' }, echo: 0.36 },
  },
  sections: [
    ['the paddies', -7700, -5700],
    ['the pass and the river', -5700, -3310, [-5690, -520]],
    ['the post town', -3310, 80, [-3300, -90]],
    ['the gate and the grove', 80, 1780],
    ['the pond', 1780, 3700],
    ['the upper pond', 3700, 4930, [3710, UP - 40]],
    ['the pagoda', 4930, 6940, [4940, TER - 40]],
    ['the street', 6940, 9760, [6950, STR - 40]],
    ['the stair to the shrine', 9760, 11150, [9770, STR - 40]],
  ],
  build,
};
