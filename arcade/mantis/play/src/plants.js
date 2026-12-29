/*
 * Plants: stems, branches, leaves, grass and vines as verlet chains, and the surfaces
 * they offer.
 *
 * The thing the mantis stands on IS the simulated plant. A foot holds a (chain, segment,
 * t, side) on it, and that turns back into a world point every frame, so when the plant
 * bends the foot rides with it.
 *
 * The solver and its scaling rules come from tools/veg.js on the prototype branch, where each was
 * measured the hard way:
 *   - bending is an XPBD constraint on a node's perpendicular OFFSET from the line
 *     through its neighbours (well behaved on a straight stem, where an angle strut is
 *     degenerate);
 *   - bending compliance goes as segment length cubed and inverse radius to the fourth,
 *     so a plant is the same plant however finely it is cut, and a tall stem has the
 *     trunk it needs to stand;
 *   - a joint has a hard stop at the end of its elastic range, applied once per substep
 *     and only part of the way, because applied inside the loop it pumps energy;
 *   - a plant needs as many solver passes as it has joints between its root and its
 *     furthest tip;
 *   - a landing is an inelastic collision against the BEAM's effective mass at that
 *     point, not against the node it happened to hit.
 */
const { hypot, sin, cos, atan2, max, min, abs, PI, sqrt, pow } = Math;

export const PLANT = {
  gravity: 900,      // plants hold themselves up against a gentler g than the animal falls in
  damp: 0.991,       // per 1/60 s: low, so a leaf you load gives it back
  maxSub: 6,
  wind: 55,          // force
  windFreq: 0.3,
  baseCompliance: 5e-5,
  maxBend: 0.52,
  clamp: true,
  // Strain-rate damping, per second. A real stem resists how FAST it bends, so ripples
  // (S-curves, the higher bending modes) die almost at once while the plant's main sway
  // keeps its bounce. Drag-like damping alone damped both alike, and anything thrown hard
  // waved its arms for five seconds like a car-lot tube man.
  bendDamp: 60,
  vmax: 2200,        // no node moves faster than this; a plant is not a whip
  vineDrag: 1.6,     // per second, on top of the global damping
  buoyK: 120,        // a floating pad: upward force per unit sunk below the surface
  soakK: 1.6,        // a pad stood on waterlogs: its buoyancy falls by up to this factor + 1
  soakRate: 0.45, soakDry: 0.8,      // how fast a stood-on pad waterlogs, and dries out again
  load: 'mass',      // 'mass': a load is added to the nodes' mass; 'force': it only shares their acceleration
};
const REFSEG = 52, REFR = 5.5, DENS = 0.0028;

let NEXT_ID = 1;

export function rng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function newPlant(kind, x, y) {
  return {
    id: NEXT_ID++, kind, x, y,
    nodes: [], links: [], bends: [], chains: [],
    iters: 8, t: 0, lastDt: 1 / 120, awake: true, sub: 1,
    box: { x0: x, y0: y, x1: x, y1: y },
    flowers: [], static: false, hue: 0,
  };
}

function addNode(pl, x, y, r, mass, extra) {
  const n = { x, y, px: x, py: y, im: mass > 0 ? 1 / mass : 0, r, fx: 0, fy: 0, fm: 0 };
  if (extra) Object.assign(n, extra);
  pl.nodes.push(n);
  return pl.nodes.length - 1;
}

function bendH(A, B, C) {
  const ux = C.x - A.x, uy = C.y - A.y, L = hypot(ux, uy) || 1e-6;
  return (ux * (B.y - A.y) - uy * (B.x - A.x)) / L;
}
const wrap = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
function ang3(A, B, C) {
  return wrap(atan2(C.y - B.y, C.x - B.x) - atan2(B.y - A.y, B.x - A.x));
}

function addBend(pl, a, b, c, stiffMul, lim, rOver) {
  const P = pl.nodes, B = P[b];
  const l = (hypot(P[c].x - B.x, P[c].y - B.y) + hypot(B.x - P[a].x, B.y - P[a].y)) / 2;
  // bending goes with the stem's THICKNESS, which for a leaf is not its drawn width
  const r = max(0.6, rOver ?? B.br ?? B.r);
  const comp = PLANT.baseCompliance * pow(l / REFSEG, 3) * pow(REFR / r, 4) / stiffMul;
  pl.bends.push({ a, b, c, h: bendH(P[a], B, P[c]), rest: ang3(P[a], B, P[c]), lim, comp, lam: 0 });
}

/*
 * Grow a chain from an existing node.
 *   base      node index it grows from (an anchor, or a node on a host chain)
 *   prev      node "behind" base, for the bend at the joint (a ghost, or the host's previous)
 *   ang       initial direction (radians, y down)
 *   len,segs  length and resolution
 *   radius    u -> surface radius, u = 0 at base, 1 at tip
 *   curve     bow per REFSEG of length (constant curvature, resolution independent)
 */
function grow(pl, o) {
  const P = pl.nodes;
  const ch = {
    plant: pl, kind: o.kind, nodes: [o.base], parent: o.parent || null, hostK: o.hostK ?? 0,
    children: [], oneSided: 0, len: o.len, idx: pl.chains.length, color: o.color || 0,
  };
  const l = o.len / o.segs;
  let x = P[o.base].x, y = P[o.base].y, a = o.ang;
  const dc = (o.curve || 0) * (l / REFSEG);
  for (let i = 1; i <= o.segs; i++) {
    a += dc + (o.wiggle ? o.wiggle(i / o.segs) : 0);
    x += cos(a) * l; y += sin(a) * l;
    const u = i / o.segs;
    const r = o.radius(u);
    const mass = max(0.06, DENS * 2 * max(r, 1.2) * l * (o.massMul || 1));
    const extra = {};
    if (o.bendR) extra.br = o.bendR(u);
    if (o.kind === 'vine') { extra.g = 1; extra.drag = PLANT.vineDrag; }   // ropes hang, and air stops them
    const ni = addNode(pl, x, y, r, mass, extra);
    pl.links.push({ a: ch.nodes[ch.nodes.length - 1], b: ni, len: l });
    ch.nodes.push(ni);
  }
  const stiff = o.stiff ?? 1, lim = o.lim === undefined ? PLANT.maxBend : o.lim;
  // the joint where a chain leaves its host bends with the CHAIN's thickness: a leaf's
  // stalk is not as thick as the trunk it grows from
  const jr = o.bendR ? o.bendR(0) : (o.parent ? o.radius(0) : undefined);
  if (o.prev !== undefined && o.prev !== null) addBend(pl, o.prev, o.base, ch.nodes[1], stiff * (o.jointStiff ?? 1.4), lim === null ? null : lim * 0.8, jr);
  for (let i = 1; i < ch.nodes.length - 1; i++) addBend(pl, ch.nodes[i - 1], ch.nodes[i], ch.nodes[i + 1], stiff, lim);
  pl.chains.push(ch);
  if (o.parent) o.parent.children.push({ chain: ch, k: o.hostK });
  return ch;
}

function rootNode(pl, x, y, ang, l, r) {
  const base = addNode(pl, x, y, r, 0);
  const ghost = addNode(pl, x - cos(ang) * l, y - sin(ang) * l, 0, 0, { ghost: true });
  return { base, ghost };
}

function finish(pl) {
  // passes = joints between the anchor and the furthest tip
  const depth = ch => ch.nodes.length - 1 + (ch.parent ? depth(ch.parent) : 0);
  let d = 0;
  for (const ch of pl.chains) d = max(d, depth(ch));
  pl.iters = max(6, min(26, d + 2));
  pl.rest = pl.nodes.map(n => ({ x: n.x, y: n.y }));
  updateBox(pl);
  return pl;
}

const taper = (r0, r1, p = 1) => u => r1 + (r0 - r1) * pow(1 - u, p);
// a leaf blade seen nearly edge-on: thin at the stalk, full in the middle, a point at the tip
const leafProfile = (w) => u => max(0.8, w * (0.25 * (1 - u) + 0.95 * sin(PI * pow(u, 0.8))));

/* ------------------------------------------------------------------ recipes */

// One upright stem with side branches, each carrying leaves. `opts.branches` is
// [{at, ang, len, leaves}] with `at` a fraction of the trunk and `ang` relative to it.
export function makeStem(x, y, opts) {
  const o = Object.assign({ height: 420, lean: 0, curve: 0, r: 0, stiff: 1, seed: 1, branches: null, leaves: true, flower: false, segLen: 46 }, opts);
  // a tall stem is a thick stem: rigidity goes as width^4, which is what lets it stand
  if (!o.r) o.r = 6 * pow(o.height / 420, 0.75);
  const rnd = rng(o.seed);
  const pl = newPlant('stem', x, y);
  const up = -PI / 2 + o.lean;
  const segs = max(3, Math.round(o.height / o.segLen));
  const { base, ghost } = rootNode(pl, x, y, up, o.height / segs, o.r);
  const trunk = grow(pl, { kind: 'stem', base, prev: ghost, ang: up, len: o.height, segs, radius: taper(o.r, o.r * 0.32, 1.2), curve: o.curve, stiff: o.stiff });
  const brs = o.branches || [];
  for (const b of brs) {
    // at 1 or more: from the trunk's very tip (a crow's nest: no trunk poking up through it)
    const k = b.at >= 1 ? segs : max(1, min(segs - 1, Math.round(b.at * segs)));
    const host = trunk.nodes[k];
    const hostAng = atan2(pl.nodes[host].y - pl.nodes[trunk.nodes[k - 1]].y, pl.nodes[host].x - pl.nodes[trunk.nodes[k - 1]].x);
    const bsegs = max(2, Math.round(b.len / 40));
    const br = grow(pl, {
      kind: 'stem', base: host, prev: trunk.nodes[k - 1], parent: trunk, hostK: k,
      ang: hostAng + b.ang, len: b.len, segs: bsegs,
      radius: taper(pl.nodes[host].r * 0.75, 1.4, 1.1), curve: b.curve ?? (b.ang > 0 ? 0.08 : -0.08),
      stiff: o.stiff * (b.stiff ?? 0.9),
    });
    if (b.leaves !== false) addLeaf(pl, br, br.nodes.length - 1, b.leafAng ?? (b.ang > 0 ? 0.35 : -0.35), b.leafLen ?? 70 + rnd() * 30, rnd);
    if (b.flower) pl.flowers.push({ chain: br, hue: b.flower });
  }
  if (o.leaves) {
    // leaves up the trunk, alternating sides
    for (let k = 2; k < segs; k += 2) {
      if (brs.some(b => Math.round(b.at * segs) === k)) continue;
      const side = (k / 2) % 2 ? 1 : -1;
      addLeaf(pl, trunk, k, side * (0.9 + rnd() * 0.4), 44 + rnd() * 26, rnd);
    }
  }
  if (o.flower) pl.flowers.push({ chain: trunk, hue: o.flower, goal: !!o.goal });
  else addLeaf(pl, trunk, segs, 0.5 * (rnd() < 0.5 ? -1 : 1), 50, rnd);
  return finish(pl);
}

function addLeaf(pl, host, k, relAng, len, rnd, w) {
  const P = pl.nodes, hi = host.nodes[k], pi = host.nodes[k - 1];
  const hostAng = atan2(P[hi].y - P[pi].y, P[hi].x - P[pi].x);
  // leaves droop: bias the growth direction toward horizontal-and-down a little
  return grow(pl, {
    kind: 'leaf', base: hi, prev: pi, parent: host, hostK: k,
    ang: hostAng + relAng, len, segs: Math.max(3, Math.round(len / 22)),
    radius: leafProfile(w || 5 + len * 0.05), curve: relAng > 0 ? 0.32 : -0.32,
    bendR: taper(2.1, 1.0), stiff: 1, massMul: 0.45, lim: 0.45, jointStiff: 1.2,
  });
}

// A palm: a tall trunk that curves as it rises, ringed where old fronds fell, and a crown
// of long fronds from its top that arch out and droop, springy to land on. The crown's
// top node is where coconuts hang (pl.crown).
export function makePalm(x, y, opts) {
  const o = Object.assign({ height: 420, lean: 0.12, curve: 0.05, r: 9, fronds: 7, frondLen: 190, seed: 1, stiff: 2.2 }, opts);
  const rnd = rng(o.seed);
  const pl = newPlant('stem', x, y);
  const up = -PI / 2 + o.lean;
  const segs = max(4, Math.round(o.height / 46));
  const { base, ghost } = rootNode(pl, x, y, up, o.height / segs, o.r);
  const trunk = grow(pl, { kind: 'stem', base, prev: ghost, ang: up, len: o.height, segs, radius: taper(o.r, o.r * 0.6, 1), curve: o.curve, stiff: o.stiff });
  const top = trunk.nodes[segs], prev = trunk.nodes[segs - 1];
  const P = pl.nodes, hostAng = atan2(P[top].y - P[prev].y, P[top].x - P[prev].x);
  for (let i = 0; i < o.fronds; i++) {
    // spread from back over the top to the front, the outer ones lower and longer
    const u = o.fronds > 1 ? i / (o.fronds - 1) : 0.5, side = u < 0.5 ? -1 : 1;
    const rel = (u - 0.5) * 3.6 + (rnd() - 0.5) * 0.2;
    const len = o.frondLen * (0.8 + 0.35 * abs(u - 0.5) * 2) * (0.9 + rnd() * 0.2);
    const f = grow(pl, {
      kind: 'leaf', base: top, prev, parent: trunk, hostK: segs,
      ang: hostAng + rel, len, segs: max(4, Math.round(len / 28)),
      radius: leafProfile(9), curve: side * (0.2 + 0.12 * abs(u - 0.5) * 2),
      bendR: taper(2.6, 1.1), stiff: 1.3, massMul: 0.5, lim: 0.42, jointStiff: 1.6,
    });
    f.palm = true;
  }
  pl.palm = true; pl.crown = top;
  return finish(pl);
}

// A low broad leaf on a short thick petiole: a springboard.
export function makeBroadleaf(x, y, opts) {
  const o = Object.assign({ stalk: 120, lean: 0.15, len: 230, dir: 1, w: 13, stiff: 1, seed: 3, droop: 0.12 }, opts);
  const pl = newPlant('broadleaf', x, y);
  const up = -PI / 2 + o.lean * o.dir;
  const segs = max(2, Math.round(o.stalk / 40));
  const { base, ghost } = rootNode(pl, x, y, up, o.stalk / segs, 7);
  const stalk = grow(pl, { kind: 'stem', base, prev: ghost, ang: up, len: o.stalk, segs, radius: taper(7.5, 5.5), curve: o.dir * 0.12, stiff: o.stiff * 3.2 });
  const tip = stalk.nodes.length - 1;
  const blade = grow(pl, {
    kind: 'leaf', base: stalk.nodes[tip], prev: stalk.nodes[tip - 1], parent: stalk, hostK: tip,
    ang: o.dir > 0 ? -o.droop * 0.5 : PI + o.droop * 0.5, len: o.len, segs: Math.round(o.len / 26),
    radius: leafProfile(o.w), bendR: taper(4.4, 3.0), curve: o.dir * o.droop, stiff: o.stiff, massMul: 0.55, lim: 0.3,
    jointStiff: 14,   // the stalk holds the blade out: it flexes along its length, not at a hinge
  });
  blade.broad = true;
  return finish(pl);
}

// A tall grass blade: light, flexible, the thing to vault on.
export function makeBlade(x, y, opts) {
  const o = Object.assign({ height: 380, lean: 0.1, curve: 0.07, r: 4.2, stiff: 0.4, seed: 5, cattail: false }, opts);
  const pl = newPlant('blade', x, y);
  pl.cattail = o.cattail;          // a reed with a seed head: drawn, not simulated differently
  const up = -PI / 2 + o.lean;
  const segs = max(4, Math.round(o.height / 34));
  const { base, ghost } = rootNode(pl, x, y, up, o.height / segs, o.r);
  const ch = grow(pl, { kind: 'blade', base, prev: ghost, ang: up, len: o.height, segs, radius: taper(o.r, 1, 0.9), curve: o.curve, stiff: o.stiff, massMul: 0.8, lim: 0.32 });
  ch.turnMax = o.turnMax ?? 0.75;  // it bows, it never folds: see clampTurn
  return finish(pl);
}

// A lily pad: two halves grown out from a centre anchored at the surface, floating.
// Its nodes feel gravity and buoyancy, so it lies on the water, rocks, and its rim dips
// under weight. `flower` puts a lily on a short stem at its centre.
export function makePad(x, waterY, opts) {
  /* A raft, not a cantilever: the whole pad floats, its centre included, held only from
     drifting (pinX). Weight on it sinks it and tips it toward the weight; held at the
     centre instead, its rim could only bend so far, hit that limit at drowning depth the
     moment anything reached it, and buoyancy had no say. */
  const o = Object.assign({ len: 150, flower: 0, bend: 0.45 }, opts);
  const pl = newPlant('pad', x, waterY);
  pl.waterY = waterY;
  const half = o.len / 2, segs = max(3, Math.round(half / 18));
  const base = addNode(pl, x, waterY - 1, 4, 0.5, { pinX: x });
  const shape = u => max(1.6, 4.2 * (1 - u * u * u) + 0.6);
  const bendR = taper(3.4 * o.bend, 2.0 * o.bend);
  const right = grow(pl, { kind: 'pad', base, ang: 0, len: half, segs, radius: shape, bendR, stiff: 1, massMul: 0.5, lim: 0.3 });
  grow(pl, { kind: 'pad', base, prev: right.nodes[1], ang: PI, len: half, segs, radius: shape, bendR, stiff: 1, massMul: 0.5, lim: 0.3, jointStiff: 3 });
  for (const ch of pl.chains) for (const i of ch.nodes) { const n = pl.nodes[i]; if (n.im > 0) { n.buoy = true; n.g = 1; n.drag = 2.5; } }
  // only its top is a surface: under a floating pad is the water, nothing to walk round to
  pl.chains[0].oneSided = -1; pl.chains[1].oneSided = 1;
  if (o.flower) {
    const st = grow(pl, { kind: 'stem', base, prev: right.nodes[1], parent: right, hostK: 0, ang: -PI / 2 - 0.1, len: 22, segs: 2, radius: taper(1.6, 1.0), stiff: 2 });
    pl.flowers.push({ chain: st, hue: o.flower, small: true });
  }
  return finish(pl);
}

// A bounce cap: a short thick stalk under a domed cap that throws whatever lands on it
// back up (`bounce`, in units/s). Two halves grown out from the top of the stalk, like a
// pad's, drooping at the rim. Not grabbed; walked on if you get onto it gently.
export function makeCap(x, y, opts) {
  const o = Object.assign({ stalk: 90, w: 120, bounce: 1100, lean: 0, seed: 3, hue: 0 }, opts);
  const pl = newPlant('cap', x, y);
  const up = -PI / 2 + o.lean;
  const segs = max(2, Math.round(o.stalk / 30));
  const { base, ghost } = rootNode(pl, x, y, up, o.stalk / segs, 9);
  const stalk = grow(pl, { kind: 'stem', base, prev: ghost, ang: up, len: o.stalk, segs, radius: taper(9, 7), curve: 0, stiff: 4 });
  const top = stalk.nodes[stalk.nodes.length - 1], below = stalk.nodes[stalk.nodes.length - 2];
  const half = o.w / 2, hs = max(3, Math.round(half / 16));
  const shape = u => max(2, 7 * (1 - u * u) + 1);
  const right = grow(pl, { kind: 'cap', base: top, prev: below, parent: stalk, hostK: segs, ang: 0, len: half, segs: hs, radius: shape, bendR: taper(5, 3.5), curve: 0.22, stiff: 2.5, massMul: 0.5, lim: 0.35, jointStiff: 4 });
  const left = grow(pl, { kind: 'cap', base: top, prev: right.nodes[1], parent: stalk, hostK: segs, ang: PI, len: half, segs: hs, radius: shape, bendR: taper(5, 3.5), curve: -0.22, stiff: 2.5, massMul: 0.5, lim: 0.35, jointStiff: 4 });
  right.bounce = left.bounce = o.bounce;
  // only its top is a surface: you stand on a cap, you do not walk about underneath it
  right.oneSided = -1; left.oneSided = 1;
  pl.capHue = o.hue;
  return finish(pl);
}

// Something moved by a script that you can walk on: one chain through `pts`, its nodes
// carrying no mass, so nothing you do moves it. `drive(pl, time, dt)` places the nodes
// each step (see stepPlants); what you stand on carries you with it.
export function makeDriven(kind, pts, radii, drive) {
  const pl = newPlant(kind, pts[0][0], pts[0][1]);
  const ch = { plant: pl, kind: 'stem', nodes: [], parent: null, children: [], oneSided: -1, idx: 0, noGrab: true };
  pts.forEach(([x, y], i) => ch.nodes.push(addNode(pl, x, y, radii[i], 0)));
  for (let i = 1; i < ch.nodes.length; i++) pl.links.push({ a: ch.nodes[i - 1], b: ch.nodes[i], len: Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) });
  pl.chains.push(ch);
  pl.drive = drive;
  return finish(pl);
}

// A vine hanging from an anchor: a rope that bends, the classic swing.
export function makeVine(x, y, opts) {
  const o = Object.assign({ len: 300, r: 3, seed: 7, leaves: true }, opts);
  const rnd = rng(o.seed);
  const pl = newPlant('vine', x, y);
  const down = PI / 2;
  const segs = max(4, Math.round(o.len / 30));
  const { base, ghost } = rootNode(pl, x, y, down, o.len / segs, o.r);
  const ch = grow(pl, { kind: 'vine', base, prev: ghost, ang: down, len: o.len, segs, radius: taper(o.r, 2.2), curve: 0, stiff: 0.3, massMul: 0.3, lim: null, jointStiff: 0.1 });
  // the little leaves on a vine are scenery: drawn and swaying, never stood on or caught
  if (o.leaves) for (let k = 2; k < segs; k += 3) addLeaf(pl, ch, k, (k % 2 ? 1 : -1) * 1.1, 26 + rnd() * 12, rnd, 4).decor = true;
  return finish(pl);
}

// A thick horizontal bough anchored at one end (a canopy branch the vines hang from).
export function makeBough(x, y, opts) {
  const o = Object.assign({ len: 600, dir: 1, ang: 0.08, r: 16, stiff: 6, curve: 0.02 }, opts);
  const pl = newPlant('bough', x, y);
  const a = o.dir > 0 ? o.ang : PI - o.ang;
  const segs = max(4, Math.round(o.len / 60));
  const { base, ghost } = rootNode(pl, x, y, a, o.len / segs, o.r);
  grow(pl, { kind: 'stem', base, prev: ghost, ang: a, len: o.len, segs, radius: taper(o.r, o.r * 0.45), curve: o.curve * o.dir, stiff: o.stiff, lim: 0.25 });
  return finish(pl);
}

// Static ground: polylines that never move. Walkable on their upper side only.
export function makeGround(polys) {
  const pl = newPlant('ground', 0, 0);
  pl.static = true;
  for (const poly of polys) {
    const ch = { plant: pl, kind: 'ground', nodes: [], parent: null, children: [], oneSided: 0, idx: pl.chains.length };
    for (const [x, y] of poly) ch.nodes.push(addNode(pl, x, y, 0, 0));
    // the walkable side is the one facing up
    // the left normal (-ty, tx) of a segment running rightward points DOWN (y is down),
    // so the upper side of a left-to-right polyline is side -1
    const a = pl.nodes[ch.nodes[0]], b = pl.nodes[ch.nodes[1]];
    ch.oneSided = b.x >= a.x ? -1 : 1;
    ch.poly = poly;
    if (poly.slick) ch.slick = true;
    pl.chains.push(ch);
  }
  // A ground line that ends against a cliff face (a slick wall starting or finishing
  // there) is blocked at that end: you walk up to the rock, not off into it.
  const walls = pl.chains.filter(c => c.slick);
  const touches = (x, y) => walls.some(w => { const p0 = w.poly[0], p1 = w.poly[w.poly.length - 1]; return Math.hypot(p0[0] - x, p0[1] - y) < 14 || Math.hypot(p1[0] - x, p1[1] - y) < 14; });
  for (const ch of pl.chains) {
    if (ch.slick) continue;
    const p0 = ch.poly[0], p1 = ch.poly[ch.poly.length - 1];
    ch.wallAt = [touches(p0[0], p0[1]), touches(p1[0], p1[1])];
  }
  return finish(pl);
}

// Hang a vine off a node of a bough so the bough carries it. `ch` is the chain it hangs
// from (the bough itself unless given: a ship's yard is a branch of its mast), and a rope
// has no leaves.
export function hangVine(bough, k, len, seed = 9, ch = bough.chains[0], leaves = true) {
  const pl = bough;
  const host = ch.nodes[k];
  const segs = max(4, Math.round(len / 30));
  const rnd = rng(seed);
  // a ghost directly above the host so the vine's first joint has something to hang from
  const n = pl.nodes[host];
  const g = addNode(pl, n.x, n.y - len / segs, 0, 0, { ghost: true });
  const v = grow(pl, { kind: 'vine', base: host, prev: g, parent: ch, hostK: k, ang: PI / 2, len, segs, radius: taper(3, 2), curve: 0, stiff: 0.3, massMul: 0.3, lim: null, jointStiff: 0.1 });
  // the ghost has to ride with the bough; keep it pinned relative to the host each step
  v.ghostOf = { ghost: g, host, dy: -len / segs };
  pl.vineGhosts = pl.vineGhosts || [];
  pl.vineGhosts.push(v.ghostOf);
  if (leaves) for (let kk = 3; kk < segs; kk += 3) addLeaf(pl, v, kk, (kk % 2 ? 1 : -1) * 1.15, 24 + rnd() * 10, rnd, 4).decor = true;
  return finish(pl), v;
}

/* ------------------------------------------------------------------ simulation */

export function updateBox(pl) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const n of pl.nodes) {
    if (n.ghost) continue;
    if (n.x < x0) x0 = n.x; if (n.x > x1) x1 = n.x;
    if (n.y < y0) y0 = n.y; if (n.y > y1) y1 = n.y;
  }
  const pad = 20;
  pl.box.x0 = x0 - pad; pl.box.y0 = y0 - pad; pl.box.x1 = x1 + pad; pl.box.y1 = y1 + pad;
}

function solveLink(P, l, ow) {
  const a = P[l.a], b = P[l.b];
  // a vine being swung on: its pull does not reach the branch it hangs from (see oneWay)
  const ia = ow && l.a === ow.host && ow.vine.has(l.b) ? 0 : a.im, ib = ow && l.b === ow.host && ow.vine.has(l.a) ? 0 : b.im;
  const w = ia + ib;
  if (w <= 0) return;
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = hypot(dx, dy) || 1e-6;
  const c = (d - l.len) / (d * w);
  a.x += dx * c * ia; a.y += dy * c * ia;
  b.x -= dx * c * ib; b.y -= dy * c * ib;
}

function solveBend(P, c, a2, ow) {
  // the joint where a swung vine meets its branch bends the vine, never the branch
  if (ow && (ow.vine.has(c.a) || ow.vine.has(c.b) || ow.vine.has(c.c)) && (c.a === ow.host || c.b === ow.host || c.c === ow.host)) return;
  const A = P[c.a], B = P[c.b], C = P[c.c];
  const ux = C.x - A.x, uy = C.y - A.y, L = hypot(ux, uy) || 1e-6;
  const nx = -uy / L, ny = ux / L;
  const err = ((ux * (B.y - A.y) - uy * (B.x - A.x)) / L) - c.h;
  const w = B.im + (A.im + C.im) * 0.25;
  if (w <= 0) return;
  const ac = c.comp * a2;
  const dl = (-err - ac * c.lam) / (w + ac);
  c.lam += dl;
  B.x += nx * dl * B.im; B.y += ny * dl * B.im;
  A.x -= nx * dl * A.im * 0.5; A.y -= ny * dl * A.im * 0.5;
  C.x -= nx * dl * C.im * 0.5; C.y -= ny * dl * C.im * 0.5;
}

function clampBend(P, c) {
  if (c.lim === null || c.lim === undefined) return;
  const A = P[c.a], B = P[c.b], C = P[c.c];
  if (C.im <= 0) return;
  const over = wrap(ang3(A, B, C) - c.rest);
  const ex = abs(over) - c.lim;
  if (ex <= 0) return;
  const fix = -Math.sign(over) * ex * 0.5;
  const ca = cos(fix), sa = sin(fix);
  const dx = C.x - B.x, dy = C.y - B.y;
  const nx = B.x + dx * ca - dy * sa, ny = B.y + dx * sa + dy * ca;
  // An inelastic stop. Moving the node alone changes the velocity verlet reads off it,
  // and a leaf pumped against its limit every step banked that until it hit 21,000
  // units/s. So keep the velocity, less whatever part of it drives into the limit.
  let vx = C.x - C.px, vy = C.y - C.py;
  let mx = nx - C.x, my = ny - C.y; const ml = hypot(mx, my);
  if (ml > 1e-9) { mx /= ml; my /= ml; const into = vx * mx + vy * my; if (into < 0) { vx -= mx * into; vy -= my * into; } }
  C.x = nx; C.y = ny; C.px = nx - vx; C.py = ny - vy;
}

// A limit on the whole chain, not one joint: no segment turns further than `turnMax` from
// the direction it grew in. Every joint of a tall reed can be inside its own limit and the
// reed still curl into a hoop, and a gust with a mantis at the tip did just that, carrying
// it into the water at 1000 units/s. Rooted chains only: their rest directions mean
// something because the root never moves. The stop is inelastic, as in clampBend.
function clampTurn(P, ch, R) {
  const N = ch.nodes;
  for (let i = 1; i < N.length; i++) {
    const A = P[N[i - 1]], B = P[N[i]];
    if (B.im <= 0) continue;
    const ra = R[N[i - 1]], rb = R[N[i]];
    const over = wrap(atan2(B.y - A.y, B.x - A.x) - atan2(rb.y - ra.y, rb.x - ra.x));
    const ex = abs(over) - ch.turnMax;
    if (ex <= 0) continue;
    // swing this segment and everything beyond it back to the limit, about its inner end
    const sg = Math.sign(over), ca = cos(-sg * ex), sa = sin(-sg * ex);
    for (let j = i; j < N.length; j++) {
      const C = P[N[j]];
      if (C.im <= 0) continue;
      const dx = C.x - A.x, dy = C.y - A.y, d = hypot(dx, dy) || 1e-6;
      let vx = C.x - C.px, vy = C.y - C.py;
      const tx = -dy / d * sg, ty = dx / d * sg, into = vx * tx + vy * ty;
      if (into > 0) { vx -= tx * into; vy -= ty * into; }
      C.x = A.x + dx * ca - dy * sa; C.y = A.y + dx * sa + dy * ca;
      C.px = C.x - vx; C.py = C.y - vy;
    }
  }
}

// Take out part of a joint's velocity RELATIVE to its neighbours, conserving momentum.
// Smooth sway has little of it; a ripple is nothing but.
function dampBend(P, c, kd) {
  const A = P[c.a], B = P[c.b], C = P[c.c];
  if (B.im <= 0) return;
  const w = B.im + (A.im + C.im) * 0.25;
  const vx = (B.x - B.px) - ((A.x - A.px) + (C.x - C.px)) * 0.5;
  const vy = (B.y - B.py) - ((A.y - A.py) + (C.y - C.py)) * 0.5;
  const jx = vx * kd / w, jy = vy * kd / w;
  B.px += jx * B.im; B.py += jy * B.im;
  if (A.im > 0) { A.px -= jx * A.im * 0.5; A.py -= jy * A.im * 0.5; }
  if (C.im > 0) { C.px -= jx * C.im * 0.5; C.py -= jy * C.im * 0.5; }
}

// A grip held where something has decided it goes (a swing), solved WITH the plant's own
// constraints so the whole chain shapes itself round it. Moving it from outside the
// solver fought the constraints every frame, and every fight was left behind as
// velocity: a released blade went off at 3,000 units/s.
function solvePin(pn) {
  if (pn.node) {
    const n = pn.node;
    if (n.im <= 0) return;
    n.x += (pn.x - n.x) * pn.k; n.y += (pn.y - n.y) * pn.k;
    return;
  }
  const g = pn.g, [a, b] = segOf(g.ch, g.k), t = g.t;
  const S = (1 - t) * (1 - t) * a.im + t * t * b.im;
  if (S <= 0) return;
  const cx = a.x + (b.x - a.x) * t, cy = a.y + (b.y - a.y) * t;
  const dx = (pn.x - cx) * pn.k / S, dy = (pn.y - cy) * pn.k / S;
  a.x += dx * (1 - t) * a.im; a.y += dy * (1 - t) * a.im;
  b.x += dx * t * b.im; b.y += dy * t * b.im;
}

/* A vine swung on, held from its branch one way: the swing's grip pulls the vine about,
   and the vine does not haul the branch after it. The branch is the stronger thing; a
   light vine dragging it by its links each step bent a whole bough down to the ground. */
export function oneWay(ch) {
  const pl = ch.plant;
  if (pl.static || !ch.parent) return;
  pl.oneWay = ch.oneWay || (ch.oneWay = { host: ch.nodes[0], vine: new Set(ch.nodes.slice(1)) });
}

export function pin(g, x, y, k = 0.5) {
  const pl = g.ch.plant;
  if (pl.static) return;
  (pl.pins || (pl.pins = [])).push({ g, x, y, k });
}

// Hold a grip's position AND its direction, the way forelegs clamped round a stem do:
// the segment under the grip is laid along (dx, dy). A pin joint let the stem pivot
// inside the grasp, and the free part beyond it whipped into hooks.
export function clamp(g, x, y, dx, dy, k = 0.5) {
  const pl = g.ch.plant;
  if (pl.static) return;
  const [a, b] = segOf(g.ch, g.k);
  const L = hypot(b.x - a.x, b.y - a.y);
  const pins = pl.pins || (pl.pins = []);
  pins.push({ node: a, x: x - dx * L * g.t, y: y - dy * L * g.t, k });
  pins.push({ node: b, x: x + dx * L * (1 - g.t), y: y + dy * L * (1 - g.t), k });
}

// Arc length along a chain from its base to a grip.
export function arcTo(g) {
  let d = 0;
  for (let k = 0; k < g.k; k++) { const [p, q] = segOf(g.ch, k); d += hypot(q.x - p.x, q.y - p.y); }
  const [a, b] = segOf(g.ch, g.k);
  return d + hypot(b.x - a.x, b.y - a.y) * g.t;
}

// The meadow's breeze: gentle, everywhere, never still. A level can supply its own.
export function breeze(x, t) {
  return PLANT.wind * sin(t * PLANT.windFreq * 6.283 + x * 0.0037) * 0.7;
}

function stepOnce(pl, h, dampH, a2, windT, windFn, gScale) {
  const P = pl.nodes;
  // only hanging plants feel gravity: everything else is grown in the shape it holds,
  // and its springs are tuned against the animal, not against its own weight
  const g = PLANT.gravity * gScale * h * h;
  for (let i = 0; i < P.length; i++) {
    const p = P[i];
    if (p.im <= 0) { p.px = p.x; p.py = p.y; continue; }
    // vines are light for their surface: air drag stops them swinging as a whole
    const dr = p.drag ? dampH * Math.exp(-p.drag * h) : dampH;
    let vx = (p.x - p.px) * dr, vy = (p.y - p.py) * dr;
    const sp = hypot(vx, vy), cap = PLANT.vmax * h;
    if (sp > cap) { vx *= cap / sp; vy *= cap / sp; }
    p.px = p.x; p.py = p.y;
    // a load resting on the node shares its acceleration (veg.js V.push). Putting the
    // load's mass INTO the node instead (so the springs saw it too) was tried: a
    // mantis-weight on a 0.1-mass leaf node is a 20:1 ratio Gauss-Seidel cannot hold,
    // and a pumped trunk leaf went to 25,000 units/s.
    const lw = p.fm && PLANT.load === 'force' ? 1 / (1 / p.im + p.fm) : p.im;
    const gust = windFn(p.x, windT) + PLANT.wind * sin(windT * 1.7 + p.x * 0.011 + i) * 0.3;
    // Wind pushes on area, and the light bits of a plant have little of it. As a plain
    // force it accelerated the lightest nodes hardest: vines leaned 20-plus degrees and
    // stayed there, and little leaves flapped like flags.
    p.x += vx + (gust * min(p.im, 2) + p.fx * lw) * h * h;
    p.y += vy + (p.g ? g : 0) + p.fy * lw * h * h;
    // Floating: pushed up by however far it is below the surface, as a FORCE, so a pad
    // carrying the animal's weight sinks further than an empty one. Its rim dips under a
    // mantis standing near it, which is why on a pad you keep moving.
    if (p.buoy) { const depth = p.y - pl.waterY; if (depth > 0) p.y -= PLANT.buoyK / (1 + PLANT.soakK * (pl.soak || 0)) * depth * p.im * h * h; }
  }
  for (const c of pl.bends) c.lam = 0;
  for (let k = 0; k < pl.iters; k++) {
    for (const l of pl.links) solveLink(P, l, pl.oneWay);
    for (const c of pl.bends) solveBend(P, c, a2, pl.oneWay);
    if (pl.pins) for (const pn of pl.pins) solvePin(pn);
  }
  if (PLANT.clamp) {
    for (const c of pl.bends) clampBend(P, c);
    for (const ch of pl.chains) if (ch.turnMax) clampTurn(P, ch, pl.rest);
  }
  for (const l of pl.links) solveLink(P, l, pl.oneWay);
  for (const p of P) if (p.pinX !== undefined) { p.x = p.pinX; p.px = p.pinX; }
  if (PLANT.bendDamp) {
    // an animal holding the plant deadens it: its legs and body soak up the vibration
    const kd = 1 - Math.exp(-PLANT.bendDamp * (pl.held ? 4 : 1) * h);
    for (const c of pl.bends) dampBend(P, c, kd);
  }
  if (pl.vineGhosts) for (const vg of pl.vineGhosts) {
    const host = P[vg.host], gh = P[vg.ghost];
    gh.x = gh.px = host.x; gh.y = gh.py = host.y + vg.dy;
  }
  if (soil) touchSoil(pl, soil);
}

/* The ground is solid to plants too. A branch or frond pressed down (by your weight, a
   gust, a coconut) rests on the soil instead of going into it: before, a low bush bent
   under the mantis carried it down through the sand. What comes down into the ground
   from above is put back on it, its sinking stopped and its sliding slowed. Only from
   above: the walkable top of the ground is one way, and the first version pushed up the
   tendrils hanging just under the spore moon's floating islands. */
const SOIL_DEPTH = 40;
let soil = null;
function soilOf(plants) {
  const segs = [];
  for (const pl of plants) {
    if (pl.kind !== 'ground') continue;
    for (const ch of pl.chains) {
      if (ch.slick || !ch.poly) continue;
      for (let i = 1; i < ch.poly.length; i++) {
        const [ax, ay] = ch.poly[i - 1], [bx, by] = ch.poly[i];
        if (abs(bx - ax) < abs(by - ay) * 0.3) continue;   // a wall, not a floor
        segs.push({ x0: min(ax, bx), x1: max(ax, bx), ax, ay, bx, by });
      }
    }
  }
  return segs;
}
// The walkable ground's height under x, the nearest top at or below y - reach (one way, as
// the soil is: a body under a floating island is not on top of it); null if none.
export function groundBelow(plants, x, y, reach = 30) {
  const segs = plants.soil || (plants.soil = soilOf(plants));
  let best = null;
  for (const g of segs) {
    if (x < g.x0 || x > g.x1) continue;
    const gy = g.ay + (g.by - g.ay) * (x - g.ax) / ((g.bx - g.ax) || 1e-6);
    if (gy >= y - reach && (best === null || gy < best)) best = gy;
  }
  return best;
}
function touchSoil(pl, segs) {
  const b = pl.box, near = [];
  for (const g of segs) if (g.x1 >= b.x0 && g.x0 <= b.x1 && max(g.ay, g.by) + SOIL_DEPTH >= b.y0 && min(g.ay, g.by) <= b.y1 + SOIL_DEPTH) near.push(g);
  if (!near.length) return;
  for (const p of pl.nodes) {
    if (!(p.im > 0) || p.ghost) continue;
    for (const g of near) {
      if (p.x < g.x0 || p.x > g.x1) continue;
      const gy = g.ay + (g.by - g.ay) * (p.x - g.ax) / ((g.bx - g.ax) || 1e-6);
      const under = p.y + p.r - gy;
      // only what came down into it from above, as the walkable top of the ground is one
      // way: a tendril hanging under a floating island never came through its top
      if (under > 0 && under < SOIL_DEPTH && p.py + p.r <= gy + 1) {
        p.y = gy - p.r;
        if (p.py < p.y) p.py = p.y;                  // no further down (verlet: down is y - py > 0)
        p.px += (p.x - p.px) * 0.4;                  // the soil holds it: sliding slowed
      }
    }
  }
}

export function stepPlants(plants, dt, time, view, windFn = breeze, gScale = 1) {
  soil = plants.soil || (plants.soil = soilOf(plants));
  for (const pl of plants) {
    if (pl.static) continue;
    if (pl.drive) {
      // moved by a script, not by springs: an animal you can stand on. It moves wherever it
      // is, on screen or off, and what it does to whatever stands on it is its velocity.
      for (const p of pl.nodes) { p.px = p.x; p.py = p.y; p.fx = p.fy = p.fm = 0; }
      pl.drive(pl, time, dt);
      pl.awake = true; pl.lastDt = dt; pl.pins = null; pl.oneWay = null; pl.held = false; pl.t += dt;
      updateBox(pl);
      continue;
    }
    if (view && !pl.pinned && (pl.box.x1 < view.x0 || pl.box.x0 > view.x1 || pl.box.y1 < view.y0 || pl.box.y0 > view.y1)) {
      pl.awake = false; pl.pins = null; pl.oneWay = null;
      for (const p of pl.nodes) { p.fx = p.fy = p.fm = 0; p.px = p.x; p.py = p.y; }
      continue;
    }
    pl.awake = true;
    // substep only when something is moving fast (an impact), never clamp it away
    let vmax = 0;
    for (const p of pl.nodes) if (p.im > 0) { const d = abs(p.x - p.px) + abs(p.y - p.py); if (d > vmax) vmax = d; }
    vmax /= pl.lastDt;
    const n = max(1, min(PLANT.maxSub, Math.ceil(vmax * dt / 9)));
    const h = dt / n, a2 = 1 / (h * h), dampH = pow(PLANT.damp, h * 60);
    // verlet stores velocity as a displacement per step: rescale it to the new step
    if (abs(h - pl.lastDt) > 1e-9) {
      const r = h / pl.lastDt;
      for (const p of pl.nodes) if (p.im > 0) { p.px = p.x - (p.x - p.px) * r; p.py = p.y - (p.y - p.py) * r; }
    }
    // a pad carrying weight slowly waterlogs, and sinks further, until it is left alone
    if (pl.kind === 'pad') {
      const loaded = pl.nodes.some(p => p.fm > 0);
      pl.soak = loaded ? min(1, (pl.soak || 0) + dt * PLANT.soakRate) : max(0, (pl.soak || 0) - dt * PLANT.soakDry);
    }
    // An animal standing on the plant is part of it for the step: its mass is added to
    // the nodes it stands on, so the springs bend the loaded plant as the heavy thing it
    // now is. Sharing only the load's FORCE (veg.js) left the springs moving it like a
    // light plant: a leaf landed on from 300 units dipped 3, then crept.
    const heavy = PLANT.load === 'mass';
    if (heavy) for (const p of pl.nodes) if (p.fm > 0 && p.im > 0) { p.im0 = p.im; p.im = 1 / (1 / p.im + p.fm); }
    for (let k = 0; k < n; k++) stepOnce(pl, h, dampH, a2, time + k * h, windFn, gScale);
    for (const p of pl.nodes) { if (p.im0) { p.im = p.im0; p.im0 = 0; } p.fx = p.fy = p.fm = 0; }
    pl.pins = null; pl.oneWay = null; pl.held = false;
    pl.t += dt; pl.lastDt = h; pl.sub = n;
    updateBox(pl);
  }
}

/* ------------------------------------------------------------------ surfaces */

// A grip: { ch, k, t, side }. ch.plant is the plant. side is +1/-1 relative to the
// segment's left normal (-ty, tx).
export function segOf(ch, k) {
  const P = ch.plant.nodes;
  return [P[ch.nodes[k]], P[ch.nodes[k + 1]]];
}

export function frame(g, out = {}) {
  const [a, b] = segOf(g.ch, g.k);
  let dx = b.x - a.x, dy = b.y - a.y;
  const L = hypot(dx, dy) || 1e-6;
  let tx = dx / L, ty = dy / L;
  const cx = a.x + dx * g.t, cy = a.y + dy * g.t;
  const r = a.r + (b.r - a.r) * g.t;
  // smooth the tangent across joints so the body does not snap at every node
  const n = g.ch.nodes.length - 1;
  let sx = tx, sy = ty;
  if (g.t < 0.5 && g.k > 0) {
    const [p] = segOf(g.ch, g.k - 1);
    const qx = a.x - p.x, qy = a.y - p.y, ql = hypot(qx, qy) || 1;
    const w = 0.5 - g.t;
    sx = tx * (1 - w) + (qx / ql) * w; sy = ty * (1 - w) + (qy / ql) * w;
  } else if (g.t > 0.5 && g.k < n - 1) {
    const [, q] = segOf(g.ch, g.k + 1);
    const qx = q.x - b.x, qy = q.y - b.y, ql = hypot(qx, qy) || 1;
    const w = g.t - 0.5;
    sx = tx * (1 - w) + (qx / ql) * w; sy = ty * (1 - w) + (qy / ql) * w;
  }
  const sl = hypot(sx, sy) || 1; sx /= sl; sy /= sl;
  const s = g.side;
  out.x = cx + (-ty) * s * r; out.y = cy + tx * s * r;   // the surface point
  out.cx = cx; out.cy = cy; out.r = r;
  out.tx = sx; out.ty = sy;                              // tangent, toward the tip
  out.nx = -sy * s; out.ny = sx * s;                      // outward normal on our side
  out.len = L;
  const vs = 1 / (g.ch.plant.lastDt || 1 / 120);
  out.vx = ((a.x - a.px) * (1 - g.t) + (b.x - b.px) * g.t) * vs;
  out.vy = ((a.y - a.py) * (1 - g.t) + (b.y - b.py) * g.t) * vs;
  if (g.ch.plant.static || !g.ch.plant.awake) out.vx = out.vy = 0;
  return out;
}

export function pointOf(g) {
  const [a, b] = segOf(g.ch, g.k);
  const dx = b.x - a.x, dy = b.y - a.y, L = hypot(dx, dy) || 1e-6;
  const r = a.r + (b.r - a.r) * g.t;
  return { x: a.x + dx * g.t - dy / L * g.side * r, y: a.y + dy * g.t + dx / L * g.side * r };
}

// Move a grip along its chain by arc length ds. Returns 'tip', 'base' or null.
export function advance(g, ds) {
  const ch = g.ch, last = ch.nodes.length - 2;
  let guard = 0;
  while (guard++ < 64) {
    const [a, b] = segOf(ch, g.k);
    const L = hypot(b.x - a.x, b.y - a.y) || 1e-6;
    const s = g.t * L + ds;
    if (s >= 0 && s <= L) { g.t = s / L; return null; }
    if (s > L) {
      if (g.k >= last) { g.t = 1; return 'tip'; }
      ds = s - L; g.k++; g.t = 0;
    } else {
      if (g.k <= 0) { g.t = 0; return 'base'; }
      ds = s; g.k--; g.t = 1;
    }
  }
  return null;
}

// Distance along the chain from grip to its tip (or base).
export function distToEnd(g, toward) {
  const ch = g.ch;
  let d = 0;
  const [a, b] = segOf(ch, g.k);
  const L = hypot(b.x - a.x, b.y - a.y);
  if (toward > 0) {
    d += (1 - g.t) * L;
    for (let k = g.k + 1; k < ch.nodes.length - 1; k++) { const [p, q] = segOf(ch, k); d += hypot(q.x - p.x, q.y - p.y); }
  } else {
    d += g.t * L;
    for (let k = 0; k < g.k; k++) { const [p, q] = segOf(ch, k); d += hypot(q.x - p.x, q.y - p.y); }
  }
  return d;
}

/*
 * The nearest surface to (x, y) within maxD, across every plant. Returns a grip plus
 * where it is: { ch, k, t, side, x, y, d } where d is the distance from the point to
 * the SURFACE (0 if inside the stem).
 */
export function closest(plants, x, y, maxD, opt = {}) {
  let best = null, bd = maxD;
  for (const pl of plants) {
    if (pl.decor) continue;     // scenery: drawn behind, never touched
    const bx = pl.box;
    if (x < bx.x0 - maxD || x > bx.x1 + maxD || y < bx.y0 - maxD || y > bx.y1 + maxD) continue;
    const P = pl.nodes;
    for (const ch of pl.chains) {
      if (ch.decor) continue;       // scenery on a plant: the leaves on a vine
      if (opt.skip && opt.skip(ch)) continue;
      const N = ch.nodes;
      for (let k = 0; k < N.length - 1; k++) {
        const a = P[N[k]], b = P[N[k + 1]];
        const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1e-6;
        let t = ((x - a.x) * dx + (y - a.y) * dy) / L2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = a.x + dx * t, cy = a.y + dy * t;
        const ex = x - cx, ey = y - cy;
        const dc = hypot(ex, ey);
        const r = a.r + (b.r - a.r) * t;
        const d = max(0, dc - r);
        if (d < bd || (d === 0 && best && best.d === 0 && dc < best.dc)) {
          const L = sqrt(L2);
          const side0 = ((-dy / L) * ex + (dx / L) * ey) >= 0 ? 1 : -1;
          let side = side0;
          // Ground is the top of something solid: a point a hair below the line is inside
          // it, and the place to stand is still the top. Refusing it lost half of all foot
          // targets (they sit exactly on the surface) and planted those feet short.
          if (ch.oneSided) side = ch.oneSided;
          // only surfaces facing a given way (a foot wants ground under it, not the side of
          // a stem it is walking past)
          if (opt.face && ((-dy / L) * side * opt.face.x + (dx / L) * side * opt.face.y) < opt.face.min) continue;
          bd = d;
          best = { ch, k, t, side, d, dc, cx, cy };
        }
      }
    }
  }
  if (best) { const p = pointOf(best); best.x = p.x; best.y = p.y; }
  return best;
}

// Push on a plant at a grip, spread over its segment. `mass` rides on the nodes.
export function push(g, fx, fy, mass) {
  if (g.ch.plant.static) return;
  const [a, b] = segOf(g.ch, g.k);
  const t = g.t;
  if (a.im > 0) { a.fx += fx * (1 - t); a.fy += fy * (1 - t); if (mass) a.fm += mass * (1 - t); }
  if (b.im > 0) { b.fx += fx * t; b.fy += fy * t; if (mass) b.fm += mass * t; }
}

// Effective mass a transverse impulse sees at this point: a third of the chain over the
// square of how far out along it the point is (a cantilever's first mode).
export function inertia(g) {
  const ch = g.ch;
  if (ch.plant.static || ch.plant.drive) return 1e9;   // ground, or something far heavier than you
  let M = 0;
  for (const i of ch.nodes) { const p = ch.plant.nodes[i]; if (p.im > 0) M += 1 / p.im; }
  // a chain hanging off a host also drags the host: count it, less the further down
  let host = ch.parent, f = 0.5;
  while (host) { for (const i of host.nodes) { const p = ch.plant.nodes[i]; if (p.im > 0) M += f / p.im; } host = host.parent; f *= 0.5; }
  const u = max(0.14, (g.k + g.t) / max(1, ch.nodes.length - 1));
  if (ch.kind === 'vine') return M * 0.5;   // a rope: it moves wherever it is pulled
  return M / 3 / (u * u);
}

// Inelastic collision between a body (mass, velocity) and the plant at grip g, along
// direction (dx,dy) only (unit). Returns the change in the body's velocity along it.
export function collide(g, mass, vx, vy, dx, dy) {
  const f = frame(g);
  const rel = (vx - f.vx) * dx + (vy - f.vy) * dy;
  const m = inertia(g);
  if (m >= 1e8) return -rel;              // static: the body loses all of it
  const k = mass / (mass + m);
  // the plant gains k*rel along the direction; the body loses (1-k)*rel
  const dv = rel * k;
  const [a, b] = segOf(g.ch, g.k);
  for (const [p, w] of [[a, 1 - g.t], [b, g.t]]) {
    if (p.im <= 0) continue;
    // set the node velocity (verlet: through px) by w of the change
    const h = g.ch.plant.lastDt;
    p.px -= dx * dv * w * h;
    p.py -= dy * dv * w * h;
  }
  return -rel * (1 - k);
}

// An impulse into the plant at a grip (a push-off, a shove), bounded by the mass of the
// thing doing the pushing so a light twig dips instead of whipping. Never on static ground.
export function kick(g, ix, iy, bodyMass) {
  if (g.ch.plant.static) return;
  const m = inertia(g) + bodyMass;
  const dvx = ix / m, dvy = iy / m;
  const [a, b] = segOf(g.ch, g.k);
  const h = g.ch.plant.lastDt;
  for (const [p, w] of [[a, 1 - g.t], [b, g.t]]) {
    if (p.im <= 0) continue;
    p.px -= dvx * w * h; p.py -= dvy * w * h;
  }
}

// How far the surface at a grip is bent from the shape the plant grew in, along the
// grip's outward normal: negative when it has been pushed in (loaded), positive when it
// has sprung past rest. A bent plant is stored energy.
export function deflection(g) {
  const pl = g.ch.plant;
  if (pl.static || pl.drive || !pl.rest) return 0;   // an animal's back is not a bent stem
  const ia = g.ch.nodes[g.k], ib = g.ch.nodes[g.k + 1];
  const a = pl.nodes[ia], b = pl.nodes[ib], ra = pl.rest[ia], rb = pl.rest[ib];
  const dx = (a.x - ra.x) * (1 - g.t) + (b.x - rb.x) * g.t;
  const dy = (a.y - ra.y) * (1 - g.t) + (b.y - rb.y) * g.t;
  const f = frame(g);
  return dx * f.nx + dy * f.ny;
}

// Steer the grip toward a point, nodes and their velocity: the plant is shown carrying
// what a swing has decided. Its own constraints then shape the rest of it.
export function drive(g, tx, ty, vx, vy, k) {
  if (g.ch.plant.static) return;
  const [a, b] = segOf(g.ch, g.k);
  const p = pointOf(g);
  const dx = (tx - p.x) * k, dy = (ty - p.y) * k;
  const h = g.ch.plant.lastDt;
  for (const [n, w] of [[a, 1 - g.t], [b, g.t]]) {
    if (n.im <= 0) continue;
    n.x += dx * w; n.y += dy * w;
    n.px = n.x - vx * h * w - (n.x - n.px) * (1 - w); n.py = n.y - vy * h * w - (n.y - n.py) * (1 - w);
  }
}

export function stretchOf(pl) {
  let m = 0;
  for (const l of pl.links) {
    if (!l.len) continue;
    const a = pl.nodes[l.a], b = pl.nodes[l.b];
    m = max(m, abs(hypot(b.x - a.x, b.y - a.y) - l.len) / l.len);
  }
  return m;
}

export function tipOf(ch) {
  const n = ch.plant.nodes[ch.nodes[ch.nodes.length - 1]];
  return n;
}
