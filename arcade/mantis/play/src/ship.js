/*
 * Ships. A hull is a back you walk on, like the sauropod's: a deck line moved by a script
 * (the swell) that carries whatever stands on it as it rolls. What stands on the deck is
 * real plants, not scenery: a mast is a stem, its yards are branches, the rigging is
 * ropes hung from the yards. Their roots ride the hull, so the mast sways with the roll
 * and flexes under you, the ropes swing, and the roll throws them.
 *
 * Everything is built level (no roll, no heave) at the ship's rest pose and remembered in
 * the ship's own frame. Each step the swell moves that frame: the deck follows exactly,
 * the roots of the rig and the rig's rest shape follow (so a rolling mast is not taken for
 * a bent one), and the springs do the rest.
 */
import { makeDriven, makeStem, hangVine, updateBox } from './plants.js';
const { sin, cos, max, min } = Math;

// A galleon, its stern to the left: up the stern from the water, a raised quarterdeck,
// the waist, a forecastle, the bow and down to the water again. One chain, walkable on
// its outer side, so the hull's sides are walls you can catch and climb. y is from the
// waterline, up negative.
const GALLEON = [[-680, 10], [-670, -320], [-610, -345], [-440, -345], [-420, -210], [380, -210], [420, -250], [600, -265], [700, -300], [712, 10]];
// a rowing boat: a shallow curve, gunwale to gunwale
const BOAT = [[-114, 4], [-110, -28], [-90, -36], [-40, -40], [40, -40], [90, -36], [112, -30], [116, 4]];

export function deckY(deck, lx) {
  for (let i = 1; i < deck.length; i++) {
    const [x0, y0] = deck[i - 1], [x1, y1] = deck[i];
    if (lx >= x0 && lx <= x1) return y0 + (y1 - y0) * (lx - x0) / (x1 - x0 || 1);
  }
  return deck[lx < deck[0][0] ? 0 : deck.length - 1][1];
}

/* makeShip(cx, waterY, o): o.kind 'galleon' or 'boat'; o.roll (radians), o.heave, o.period
   (seconds per roll), o.phase; o.masts: [{ x, h, lean, flag, yards: [{ at, len, ropes:
   [len, len], sail, nest }] }] (x along the deck, a yard's ropes hang from its two arm ends, a
   sail hangs from it unless sail is false; lean tips a mast forward: a bowsprit). Returns the hull plant;
   push it, then every plant in hull.ship.rig, after it into the level's plants: the hull
   must move before the rig steps. */
export function makeShip(cx, waterY, o = {}) {
  const deck = (o.deck || (o.kind === 'boat' ? BOAT : GALLEON)).map(p => p.slice());
  const roll = o.roll ?? 0.05, heave = o.heave ?? 6, w = 2 * Math.PI / (o.period || 5), ph = o.phase || 0;
  // set by the level: sink, a ship going down (how far it has settled, and its list); move,
  // a ship under way (how far it has sailed from where it was built)
  const sink = { y: 0, a: 0 }, move = { x: 0 };
  const pose = t => ({ a: roll * sin(w * t + ph) + sink.a, h: heave * sin(w * 1.37 * t + ph * 0.7) + sink.y });
  const at = (P, lx, ly) => { const c = cos(P.a), s = sin(P.a); return [cx + move.x + lx * c - ly * s, waterY + P.h + lx * s + ly * c]; };

  // the rig, built level, remembered in the ship's frame
  const rig = [];
  for (const m of o.masts || []) {
    const baseY = waterY + deckY(deck, m.x);
    const branches = [];
    for (const y of m.yards || []) for (const side of [-1, 1]) branches.push({ at: y.at, ang: side * Math.PI / 2, len: y.len, leaves: false, curve: 0, stiff: y.nest ? 6 : 1.4 });
    const mast = makeStem(cx + m.x, baseY, { height: m.h, lean: m.lean || 0, leaves: false, stiff: m.stiff ?? 6, seed: m.seed || 3, branches, r: m.r || 15 });
    mast.mast = true; mast.dark = !!o.dark;
    mast.flag = m.flag === true ? 'pirate' : m.flag || false;   // a flag at the masthead: true, a pirate's black flag; or 'union'
    // a sail from each yard, down to the yard below it (or near the deck)
    const ys = (m.yards || []).map((y, i) => ({ y, i })).sort((a, b) => a.y.at - b.y.at);
    mast.sails = [];
    ys.forEach(({ y, i }, j) => {
      if (y.sail === false || y.nest) return;
      const below = j > 0 ? ys[j - 1].y.at : 0.14;
      mast.sails.push({ l: 1 + i * 2, r: 2 + i * 2, drop: (y.at - below) * m.h * 0.86 });
    });
    // a crow's nest: a yard's two arms are its floor, drawn with a basket under them
    (m.yards || []).forEach((y, i) => { if (y.nest) mast.nest = { l: 1 + i * 2, r: 2 + i * 2 }; });
    // a rope from each arm's end
    let bi = 1;
    for (const y of m.yards || []) for (const side of [0, 1]) {
      const arm = mast.chains[bi++], len = (y.ropes || [])[side];
      if (len) hangVine(mast, arm.nodes.length - 1, len, (m.seed || 3) * 7 + bi, arm, false);
    }
    // the last leaf at the masthead makeStem adds is a pennant here: drawn, not stood on
    // the leaf makeStem puts at a stem's top is not a ship's: never stood on, never drawn
    for (const ch of mast.chains) if (ch.kind === 'leaf') { ch.decor = true; ch.flag = true; }
    rig.push(mast);
  }
  const frame = pl => {
    // (a rig sleeps off screen like any plant: asleep, its ship carries all of it, at rest,
    // below; pinned awake, three ships' rigs cost more than the rest of the harbour)
    pl.carry = pl.nodes.map(n => [n.x - cx, n.y - waterY]);
    pl.restLocal = pl.rest.map(r => [r.x - cx, r.y - waterY]);
    // the nodes the hull holds: the roots (fixed, not hung ropes' ghosts, which follow their host)
    const ghosts = new Set((pl.vineGhosts || []).map(g => g.ghost));
    pl.roots = pl.nodes.map((n, i) => i).filter(i => pl.nodes[i].im <= 0 && !ghosts.has(i));
  };
  rig.forEach(frame);

  const P0 = pose(0);
  const pts = deck.map(([lx, ly]) => at(P0, lx, ly));
  const hull = makeDriven('hull', pts, pts.map(() => 4), (pl, t) => {
    const P = pose(t);
    const N = pl.chains[0].nodes;
    for (let i = 0; i < N.length; i++) { const q = at(P, deck[i][0], deck[i][1]); pl.nodes[N[i]].x = q[0]; pl.nodes[N[i]].y = q[1]; }
    for (const r of rig) {
      if (!r.awake) {
        // asleep, out of sight: carried whole, at rest in her frame, so it wakes where she is
        for (let i = 0; i < r.nodes.length; i++) { const q = at(P, r.restLocal[i][0], r.restLocal[i][1]), n = r.nodes[i]; n.x = n.px = q[0]; n.y = n.py = q[1]; }
        for (let i = 0; i < r.rest.length; i++) { const q = at(P, r.restLocal[i][0], r.restLocal[i][1]); r.rest[i].x = q[0]; r.rest[i].y = q[1]; }
        updateBox(r);
        continue;
      }
      for (const i of r.roots) { const q = at(P, r.carry[i][0], r.carry[i][1]); r.nodes[i].x = q[0]; r.nodes[i].y = q[1]; }
      for (let i = 0; i < r.rest.length; i++) { const q = at(P, r.restLocal[i][0], r.restLocal[i][1]); r.rest[i].x = q[0]; r.rest[i].y = q[1]; }
    }
    pl.shipPose = P;
  });
  hull.ship = { deck, cx, waterY, at, pose, rig, kind: o.kind || 'galleon', len: deck[deck.length - 1][0] - deck[0][0], dark: !!o.dark, sink, move };
  hull.shipPose = P0;
  return hull;
}

// Where the deck is, in the world, under x at time t (for checkpoints, tests and hints).
export function deckAt(hull, x, t) {
  const S = hull.ship, P = S.pose(t);
  const lx = (x - S.cx - S.move.x) / cos(P.a);
  const q = S.at(P, max(S.deck[0][0], min(S.deck[S.deck.length - 1][0], lx)), deckY(S.deck, lx));
  return q[1];
}
