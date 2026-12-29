// Scenery beyond the walls for levels that aren't Red Kiln (whose kilns, stacks and bridge
// are atmosphere.js's own). A level names its scenery ("scenery" in its JSON, shared.js);
// atmosphere.js calls dressScenery with its writer, so this is drawn exactly as the kilns
// are: one unlit mesh of flat facets lit by the level's own lights, steam cards, and glows.
//
// - "crater" (Fumarole): the sulphur works at the bottom of a volcanic crater. The crater's
//   wall rises in quarried benches all round, faces of banded tuff over ledges of pale ash, to
//   a rim low and far enough that the sky stays open; fumaroles glow gold and steam on the
//   benches, crusted yellow round each; the works' headframes, a stack and a conveyor
//   gantry stand on them; and the vent in the middle of the arena, inside the Cone, steams.
// - "gullet" (The Gullet): open desert round a living maw. Dunes beyond the walls, mesas
//   and the bleached ribs of something it ate on the skyline, sand blowing off the crests.
//   In the middle the floor opens (level.js leaves a hole over the round kill zone) into a
//   throat of dark flesh ringed with bone teeth that grind round; the sand over the pull
//   zone streams in, spiralling; the four jaws carry curved fangs; the hulls get keels,
//   fins, a mast and a torn sail, and hanging chains. Something falling in is a gulp: the
//   teeth snap shut, the throat clenches, dust bursts off the lip and there is a thump.
import * as THREE from "three/webgpu";
import {
  attribute, float, vec2, vec3, uniform, positionLocal, normalLocal, select, positionWorld, normalWorld, mix, smoothstep, sin, cos, atan, length, log, max, min, normalize, abs, uv, instanceIndex, clamp,
} from "three/tsl";
import { T, lightSum, noise, U, look, hiddenTop, sandColor, surfacePoint, SUB_AT } from "./shared.js";
import { surfaceMaterial } from "./extras.js";
import { KIND } from "./surface.js";
import { machinery } from "./machinery.js";
import { sceneryScale } from "./extent.js";

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const lin = (hex) => new THREE.Color(hex).toArray();
const scaled = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

/** A cheap repeatable wobble, -1..1, for rough rock. */
const wob = (i, k) => {
  const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};

/** Smooth value noise, 0..1, at (x, z): for height fields built once at load. */
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = h(xi, zi), b = h(xi + 1, zi), c = h(xi, zi + 1), d = h(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/**
 * Adds the level's scenery to atmosphere.js's writer. `name`: the level's "scenery";
 * { w: the writer (tri, quad, frustum, beam, box), steamAt, glows: lists to push to,
 * bounds, cx, cz: the yard's middle, scene, makeWriter: a new writer of the same kind,
 * billboard(centre, size): a camera-facing card's corner }. Returns null, or { update(t,
 * camera), destroyed(pos, sound) } for scenery that moves or answers the match's events.
 */
export function dressScenery(name, ctx) {
  if (name === "crater") crater(ctx);
  if (name === "gullet") return gullet(ctx);
  if (name === "frozen") return frozen(ctx);
  if (name === "synthwave") synth(ctx);
  return null;
}

function crater({ w, steamAt, glows, extent }) {
  // Centred on play and sized to it: the skirt starts 3 m past the farthest wall, spawn,
  // kill zone or arena corner (extent.js), whatever the level's size. The profile below was
  // drawn for a yard reaching 52 m; a bigger one scales it out (and up, by less, so the rim
  // doesn't tower over a big level).
  const cx = extent.cx, cz = extent.cz;
  const S = sceneryScale(extent, 55), SH = Math.sqrt(S);
  // Pale ash on the benches, and the sulphur crust where it grows: round the fumaroles.
  // The crater's faces are banded tuff, as a real fumarole field's are: cream, ochre and
  // terracotta layers, so the bowl reads warm, bright and layered instead of as grey facets.
  const TUFF = [lin("#e4d5b0"), lin("#dcc193"), lin("#e8dcc0"), lin("#d6b27c"), lin("#e0cba2"), lin("#c98a62")];
  const deep = lin("#7d6c60"), ash = lin("#ece5d3"), ash2 = lin("#ddd3bd"), crust = lin("#e2ad2c"), pale = lin("#f0d266");
  // One tuff to a bench all the way round (the layers run level), the odd stretch a shade
  // off. (Sulphur stays on the ledges round each vent: a stained face reads as a flat card.)
  const faceCol = (i, k) => TUFF[(k + (wob(i >> 3, k) > 0.7 ? 1 : 0)) % TUFF.length];
  const soot = lin("#2c2f34");
  // The works: cream-painted steel with charcoal fixings, sage cladding, lit windows.
  const cream = lin("#ddd6c2"), charcoal = lin("#3b3e43"), sage = lin("#7f8f74"), slate = lin("#6c747c"), concrete = lin("#a9a59b");
  const HOT = [1.0, 0.66, 0.16]; // the fumaroles' mouths: gold, not the ember team's red-orange
  const SEG = 64;
  // The crater's wall, as (radius, height) from the yard's middle: a skirt that starts
  // under the floor (so the floor always meets it), then benches quarried into it, each a
  // basalt face and a ledge of ash, out to a rim far enough that the sky stays open
  // overhead (about 25 degrees up from the middle, just over the arena's walls), and the
  // rim's back. (The old wall rose to 36 degrees with faces leaning in over the arena, so
  // it read as a cave roof.)
  const profile = [[55, -2], [58, 3], [61, 18], [70, 19], [74, 31], [88, 32], [93, 44], [112, 46], [118, 60], [140, 62], [150, 77], [172, 81], [205, 66]].map(([r, y]) => [r * S, y > 0 ? y * SH : y]);
  const vents = [1.1, 0.3, 2.0, 2.8, 4.6, 3.9, 5.4, 6.0]; // the fumaroles' bearings (radians), clear of the works
  // Which bench each vent stands on (the first three benches, in turn), and how near a
  // vent on bench k bearing t is: 1 at its mouth, 0 a bench's width away. Only the vent's
  // own ledge is crusted: crust at that bearing on every ledge read as pie slices from above.
  const ventBench = (n) => [2, 4, 6][n % 3];
  const ventNear = (t, k) => Math.max(0, ...vents.map((v, n) => (ventBench(n) === k ? Math.max(0, Math.cos(t - v)) ** 90 : 0)));
  const ledgeOf = (k) => profile[k + 1][1] - profile[k][1] < 0.5 * (profile[k + 1][0] - profile[k][0]); // flat enough to be a bench top
  // Each ring wanders a little (rough rock), but never folds back over the one below it:
  // every ring stands at least 0.8 further out and no lower than the one before.
  const ring = [];
  profile.forEach(([r, y], k) => {
    ring.push(Array.from({ length: SEG }, (_, i) => {
      const t = (i / SEG) * Math.PI * 2;
      // (The first ring stays round: it's the clearance from play.)
      let rr = k === 0 ? r : r * (1 + 0.025 * wob(i, k) + 0.03 * Math.sin(t * 3 + k * 0.7));
      let yy = y + (k > 0 && k < profile.length - 1 ? (1.2 * wob(i, k + 20) + 2.5 * Math.sin(t * 2 + 1.3) * (k / profile.length)) * SH : 0);
      if (k > 0) { const below = ring[k - 1][i]; rr = Math.max(rr, Math.hypot(below.x - cx, below.z - cz) + 0.8); if (k < profile.length - 1) yy = Math.max(yy, below.y + 0.3); }
      return V3(cx + Math.sin(t) * rr, yy, cz + Math.cos(t) * rr);
    }));
  });
  // The rock as built, at a bearing t: ring k's point there, and the wall's height at a
  // distance r from the middle (where a leg or a footing comes down on it).
  const ringAt = (k, t) => {
    const f = ((((t / (Math.PI * 2)) * SEG) % SEG) + SEG) % SEG, i0 = Math.floor(f), u = f - i0;
    return V3().lerpVectors(ring[k][i0], ring[k][(i0 + 1) % SEG], u);
  };
  const wallAt = (r, t) => {
    let prev = null;
    for (let k = 0; k < ring.length; k++) {
      const p = ringAt(k, t), pr = Math.hypot(p.x - cx, p.z - cz);
      if (pr >= r) return prev ? prev.y + ((p.y - prev.y) * (r - prev.r)) / Math.max(0.01, pr - prev.r) : p.y;
      prev = { y: p.y, r: pr };
    }
    return prev.y;
  };
  // A place on bench k's ledge at bearing t, on the rock as built (each ring wanders).
  const onBench = (t, k) => { const a = ringAt(k, t), b = ringAt(k + 1, t); return V3().lerpVectors(a, b, 0.55).setY(Math.min(a.y, b.y) - 0.2); };
  for (let k = 0; k + 1 < ring.length; k++) {
    const ledge = ledgeOf(k), back = k === ring.length - 2;
    for (let i = 0; i < SEG; i++) {
      const j = (i + 1) % SEG, t = ((i + 0.5) / SEG) * Math.PI * 2;
      const a = ring[k][i], b = ring[k][j], c = ring[k + 1][j], d = ring[k + 1][i];
      // Faces in bands of tuff; ledges in ash, crusted yellow near a vent.
      // Ledges are one ash all round, crusted only in a patch round each vent (alternate
      // facets of two ashes read from above as pie slices); the low tiers are a shade darker
      // and the high ones lighter, so the bowl has depth from the yard and from above.
      const tier = Math.min(1.08, 0.8 + 0.3 * (k / (ring.length - 2)));
      // On a ledge the crust fades out from the vent vertex by vertex, a patch, not a block.
      const mixc = (p, q, f) => p.map((x, j) => x + (q[j] - x) * f);
      const ledgeCol = (p) => {
        const v = ventNear(Math.atan2(p.x - cx, p.z - cz), k);
        const c = v > 0.5 ? mixc(crust, pale, Math.min(1, (v - 0.5) * 2)) : mixc(k % 4 === 2 ? ash2 : ash, crust, Math.min(1, v * 2));
        return scaled(c, tier);
      };
      const col = ledge ? ledgeCol : scaled(faceCol(i, k), tier);
      // The side the facet shows: toward the middle (and up), except the rim's back.
      const m = V3().add(a).add(b).add(c).add(d).multiplyScalar(0.25);
      const out = back ? V3(cx, m.y + 40, cz) : ledge ? V3(m.x, m.y - 30, m.z) : V3(m.x + (m.x - cx) * 0.5, m.y - 8, m.z + (m.z - cz) * 0.5);
      const o = { col: back ? deep : col, kind: KIND.rock };
      if (ledge || back) { w.quad(a, b, c, d, out, o); continue; }
      // A face is broken in two, its middle pushed out a little, so it reads as rock and not as a slab.
      const bulge = (p, q, n) => { const m = V3().lerpVectors(p, q, 0.5); const r = V3(m.x - cx, 0, m.z - cz).normalize(); return m.addScaledVector(r, (-1.4 - 1.2 * wob(n, k + 90)) * SH).setY(m.y + 0.8 * wob(n, k + 95)); };
      const e = bulge(a, d, i), f = bulge(b, c, j);
      w.quad(a, b, f, e, out, o);
      w.quad(e, f, c, d, out, o);
    }
  }

  // Fumaroles on the benches: a hot mouth in the rock, steam, and a gold glow where it leaves.
  vents.forEach((t, n) => {
    const k = ventBench(n);
    const at = onBench(t, k);
    at.y += 1.1;
    // The mouth: a low fan of hot facets, brightest in the middle.
    const mid = V3(at.x, at.y + 0.4, at.z), R = 2.2 * SH;
    for (let q = 0; q < 6; q++) {
      const a0 = (q / 6) * Math.PI * 2, a1 = ((q + 1) / 6) * Math.PI * 2;
      w.tri(mid, V3(at.x + Math.sin(a0) * R, at.y - 0.3, at.z + Math.cos(a0) * R), V3(at.x + Math.sin(a1) * R, at.y - 0.3, at.z + Math.cos(a1) * R), V3(at.x, at.y - 5, at.z), { col: soot, emit: (p) => (p === mid ? scaled(HOT, 5) : scaled(HOT, 0.8)) });
    }
    steamAt.push({ at, n: 6, size: (5 + (n % 3) * 2) * SH, rise: (26 + (n % 4) * 6) * SH, spread: 3 * SH, heat: 0.25, drift: 40 });
    glows.push({ at: V3(at.x, at.y + 2, at.z), size: 13 * SH, k: 0.3, c: HOT });
    // Glow pooled on the ledge round the mouth.
    glows.push({ at: V3(at.x, at.y + 0.3, at.z), size: 7 * SH, k: 0.22, c: HOT });
  });
  // The vent in the Cone: a column of steam off the arena's middle, lit gold from below.
  steamAt.push({ at: V3(cx, 3.8, cz), n: 14, size: 2.6, rise: 22, spread: 2.2, heat: 0.35, drift: 22 });
  glows.push({ at: V3(cx, 4.4, cz), size: 6, k: 0.2, c: HOT });

  // The works on the benches: headframes (a lattice tower, a clad head house with its
  // sheave wheels, a back-stay truss and a winding house), a stack with a plume, and an
  // enclosed conveyor gallery on lattice trestles running from the north bench down toward
  // the yard. Built heavy enough to read from the yard (surface.js and machinery.js).
  const M = machinery(w);
  const RED = [1.0, 0.18, 0.12]; // aviation lamps: a deep red point, far from the ember team's orange
  function headframe(p, face, h) {
    const fx = Math.sin(face), fz = Math.cos(face), sx = Math.cos(face), sz = -Math.sin(face);
    M.tower(p, h, 5, 3.2, { leg: 0.7, brace: 0.3, col: cream, cap: concrete });
    w.box(p.x, p.y + 0.3, p.z, 7, 1.4, 7, face, { col: concrete, kind: KIND.concrete }); // its footing on the bench
    // The head house on top, and the two sheave wheels over it, edge-on to the yard.
    const top = V3(p.x, p.y + h, p.z);
    M.house(top.x, top.y, top.z, 4.4, 2.6, 4.4, face, { col: sage, roof: charcoal, band: cream, windows: true });
    for (const s2 of [-0.9, 0.9]) {
      const c = V3(top.x + sx * s2, top.y + 4.6, top.z + sz * s2);
      M.ring(c, 1.9, V3(fx, 0, fz), V3(0, 1, 0), 14, 0.3, { col: charcoal, kind: KIND.steel });
      w.beam(V3(c.x - fx * 1.9, c.y, c.z - fz * 1.9), V3(c.x + fx * 1.9, c.y, c.z + fz * 1.9), 0.18, { col: charcoal, kind: KIND.steel });
      w.beam(V3(c.x, top.y + 2.9, c.z), V3(c.x, c.y, c.z), 0.35, { col: cream, kind: KIND.steel });
    }
    // The back-stay: a truss from the head down to the bench behind, away from the yard.
    M.truss(V3(top.x - fx * 1.2, top.y + 1.2, top.z - fz * 1.2), V3(p.x - fx * (h * 0.62), p.y + 0.8, p.z - fz * (h * 0.62)), { wd: 1.4, ht: 1.4, chord: 0.34, lace: 0.16, col: cream });
    // The winding house behind it, the ropes running up to the wheels.
    const wh = V3(p.x - fx * (h * 0.75), p.y, p.z - fz * (h * 0.75));
    M.house(wh.x, wh.y, wh.z, 7, 4.2, 5, face, { col: concrete, roof: charcoal, band: sage, kind: KIND.concrete, windows: true });
    for (const s2 of [-0.9, 0.9]) w.beam(V3(wh.x + sx * s2, wh.y + 3.6, wh.z + sz * s2), V3(top.x + sx * s2 - fx * 1.6, top.y + 4.6, top.z + sz * s2 - fz * 1.6), 0.08, { col: charcoal });
    // A red lamp on the head house's roof.
    w.box(top.x, top.y + 3.1, top.z, 0.35, 0.35, 0.35, 0, { emit: scaled(RED, 4) });
    glows.push({ at: V3(top.x, top.y + 3.2, top.z), size: 2.6, k: 0.35, c: RED });
  }
  const toMid = (p) => Math.atan2(cx - p.x, cz - p.z);
  for (const [t, k, h] of [[0.5, 2, 15], [2.6, 4, 18], [4.3, 2, 14], [5.6, 6, 16]]) {
    const p = onBench(t, k);
    headframe(p, toMid(p), h);
  }
  // A stack on the east bench: concrete, banded, with a gallery ring and red lamps.
  {
    const p = onBench(1.65, 4), r = 3.2, h = 42;
    w.frustum(p.x, p.z, p.y, p.y + h, r, r * 0.62, 12, 0.2, { col: concrete, kind: KIND.concrete }, false);
    w.frustum(p.x, p.z, p.y + h, p.y + h + 1.4, r * 0.7, r * 0.7, 12, 0.2, { col: charcoal, kind: KIND.steel }, true);
    for (const y of [0.78, 0.88]) w.frustum(p.x, p.z, p.y + h * y, p.y + h * y + 1.6, r * (1 - 0.38 * y) + 0.12, r * (1 - 0.38 * y) + 0.12, 12, 0.2, { col: cream, kind: KIND.steel }, true);
    w.frustum(p.x, p.z, p.y + h * 0.62, p.y + h * 0.62 + 0.35, r * 0.8 + 1.2, r * 0.8 + 1.2, 12, 0.2, { col: charcoal, kind: KIND.steel }, true); // the gallery
    w.box(p.x, p.y + 2.2, p.z, 9, 4.4, 6, 0.4, { col: concrete, kind: KIND.concrete }); // the flue house at its foot
    for (const t of [0, 2.1, 4.2]) {
      const at = V3(p.x + Math.sin(t) * r * 0.66, p.y + h + 0.2, p.z + Math.cos(t) * r * 0.66);
      w.box(at.x, at.y, at.z, 0.45, 0.45, 0.45, 0, { emit: scaled(RED, 4) });
      glows.push({ at, size: 2.4, k: 0.3, c: RED });
    }
    steamAt.push({ at: V3(p.x, p.y + h + 1.5, p.z), n: 6, size: 7, rise: 30, spread: 1.5, heat: 0.04, drift: 70 });
  }
  // The conveyor: an enclosed gallery from the north bench sloping down over the crater wall,
  // on lattice trestles, into a transfer house on the lowest bench.
  {
    // From the north bench down to a transfer house standing on the lowest bench, its
    // trestles each down to the rock under it, on a concrete footing.
    const a = onBench(Math.PI + 0.35, 4), bt = Math.PI + 0.32;
    const b = onBench(bt, 2).setY(onBench(bt, 2).y + 5);
    M.gallery(a, b, { wd: 3, ht: 2.6, col: slate, trim: cream });
    const n = 4;
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1), p = V3().lerpVectors(a, b, t);
      const ground = wallAt(Math.hypot(p.x - cx, p.z - cz), Math.atan2(p.x - cx, p.z - cz)) - 0.5;
      if (p.y - ground < 1.5) continue;
      M.tower(V3(p.x, ground, p.z), p.y - ground, 3.6, 2.4, { leg: 0.45, brace: 0.2, col: cream, cap: concrete });
      w.box(p.x, ground + 0.4, p.z, 5, 1.6, 5, toMid(p), { col: concrete, kind: KIND.concrete });
    }
    M.house(a.x, a.y, a.z, 6, 6, 6, toMid(a), { col: sage, roof: charcoal, band: cream, windows: true });
    M.house(b.x, b.y - 5, b.z, 5, 6, 5, toMid(b), { col: sage, roof: charcoal, band: cream, windows: true });
    w.box(b.x, b.y - 5.4, b.z, 7, 1.4, 7, toMid(b), { col: concrete, kind: KIND.concrete });
  }
}

// ---------------------------------------------------------------------------------------
// The Gullet
// ---------------------------------------------------------------------------------------

/** Flat facets in the level's light, as the dressing is, for meshes of their own. `sway`
 * (optional) moves each vertex by its "heat" (0 holds still): rope and canvas in the wind. */
function facetMaterial({ sway = null, side = THREE.FrontSide } = {}) {
  const m = new THREE.MeshBasicNodeMaterial({ side });
  const alb = attribute("aColor", "vec3"), em = attribute("aEmit", "vec3");
  m.colorNode = alb.mul(lightSum(normalWorld)).add(em);
  if (sway) m.positionNode = sway(positionLocal, attribute("aHeat", "float"));
  return m;
}

function gullet({ w, steamAt, glows, cx, cz, scene, makeWriter, billboard, bounds, extent }) {
  // The desert is laid round play (extent.js) and grows with a bigger level: drawn for The
  // Gullet's yard, which reaches about 93 m from its middle.
  const ex = extent.cx, ez = extent.cz, S = sceneryScale(extent, 96);
  const sand = lin("#d9bd82"), sandDark = lin("#b99a5f"), sandPale = lin("#ead3a0"), bone = lin("#ece2c6"), boneDim = lin("#c9bd9c");
  // The mesas are red rock, banded, so the skyline stands apart from the sand and from the
  // arena's tan sandstone; the far ones go lavender in the air.
  const rock1 = lin("#b2683f"), rock2 = lin("#93533a"), rock3 = lin("#cf9460"), capRock = lin("#74503f");
  const flesh = lin("#6a2c34"), fleshDeep = lin("#3a1219"), gum = lin("#4a1a22");
  // The hulls are painted as their decks are (the level's "shipdeck"): teal sides, cream
  // strakes, a red boot-top under the deck's edge and on the keel; the sail is bleached canvas.
  const hullCol = lin("#2c6f78"), hullDark = lin("#215a62"), strake = lin("#e6dcc2"), iron = lin("#3a3f42"), canvas = lin("#e2d4b4"), rope = lin("#8a7d5e");
  const boot = lin("#b0433a");
  // A band of red boot-top under the deck's edge, a cream lip along it, and patches on the
  // sails (ochre, sea green) where they've been mended.
  const scoured = boot, worn = lin("#efe5cb"), patchA = lin("#d9a65a"), patchB = lin("#7fb0a0");

  // ----- the desert beyond the walls: dunes, flat under the arena, rising past the walls -----
  const half = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ, extent.maxX - extent.minX, extent.maxZ - extent.minZ) / 2;
  // The level's own ground: the floor, or a plateau of hidden steps it stands on (sampled inside a corner).
  const BASE = hiddenTop(bounds.minX + 4, bounds.minZ + 4);
  const duneH = (x, z) => BASE + duneRise(x, z);
  const duneRise = (x, z) => {
    const d = Math.max(Math.abs(x - ex), Math.abs(z - ez)) - half - 3;
    if (d < 0) return -0.4; // under the floor: the floor hides it
    const ramp = Math.min(1, d / 45);
    // Long crescent ridges across the wind, and a slow swell.
    const u = x * 0.92 + z * 0.38, v = -x * 0.38 + z * 0.92;
    const ridge = 1 - Math.abs(Math.sin(u * 0.021 + Math.sin(v * 0.013) * 1.6));
    return ramp * (3 + ridge * ridge * 13 + 5 * Math.sin(v * 0.009 + 1) * Math.sin(u * 0.007));
  };
  {
    const S = 12, reachD = half + 330 * Math.sqrt(sceneryScale(extent, 96));
    const lo = Math.floor((Math.min(ex, ez) - reachD) / S) * S, hi = Math.ceil((Math.max(ex, ez) + reachD) / S) * S;
    const P = (x, z) => V3(x, duneH(x, z), z);
    const duneCol = (p) => { const k = Math.max(0, Math.min(1, p.y / 16)); return sandDark.map((v, i) => v + (sandPale[i] - v) * k); };
    for (let x = lo; x < hi; x += S) for (let z = lo; z < hi; z += S) {
      if (Math.abs(x - ex) > reachD + S || Math.abs(z - ez) > reachD + S) continue;
      const a = P(x, z), b = P(x + S, z), c = P(x + S, z + S), d = P(x, z + S);
      if (Math.max(a.y, b.y, c.y, d.y) < BASE) continue; // all under the floor
      const m = V3().add(a).add(b).add(c).add(d).multiplyScalar(0.25);
      // Paler up on the crests, darker in the troughs; the facets do the rest.
      w.quad(a, b, c, d, V3(m.x, m.y - 20, m.z), { col: duneCol, kind: KIND.sand });
    }
  }
  // Mesas on the skyline: banded rock, flat tops, a fallen shoulder of scree.
  const mesa = (x, z, r, h, sides, rot) => {
    const y0 = Math.min(duneH(x, z), BASE) - 2;
    const bands = [[0, 0.35, rock1], [0.35, 0.55, rock3], [0.55, 0.82, rock2], [0.82, 1, rock1]];
    for (const [f0, f1, col] of bands) w.frustum(x, z, y0 + h * f0, y0 + h * f1, r * (1.18 - 0.2 * f0), r * (1.18 - 0.2 * f1), sides, rot, { col, kind: KIND.rock }, f1 === 1);
    w.frustum(x, z, y0 + h, y0 + h + 1.2, r * 0.99, r * 0.93, sides, rot, { col: capRock, kind: KIND.rock }, true);
    w.frustum(x, z, y0, y0 + h * 0.3, r * 1.6, r * 1.12, sides, rot, { col: lin("#b98d62"), kind: KIND.rock }, false); // the scree
  };
  for (const [a, dist, r, h, n] of [[0.3, 300, 46, 62, 7], [1.2, 340, 30, 48, 6], [2.25, 280, 38, 40, 7], [3.4, 320, 52, 70, 8], [4.3, 290, 26, 54, 6], [5.4, 330, 40, 46, 7]]) {
    mesa(ex + Math.sin(a) * dist * S, ez + Math.cos(a) * dist * S, r, h, n, a);
  }
  // Buttes and spires between them, nearer and smaller, so the skyline is broken and has
  // depth from up high as well as from the floor: each a banded stack on its scree.
  for (let n = 0; n < 14; n++) {
    const a = n * 0.449 + 0.15 + 0.12 * wob(n, 301), dist = (205 + 70 * (wob(n, 303) * 0.5 + 0.5)) * S;
    const r = 6 + 9 * (wob(n, 305) * 0.5 + 0.5), h = 14 + 26 * (wob(n, 307) * 0.5 + 0.5);
    mesa(ex + Math.sin(a) * dist, ez + Math.cos(a) * dist, r, h, 5 + (n % 3), a * 2.1);
  }
  // The far desert: a ring of low red ranges all the way round, under the haze, so the sand
  // never runs out into a flat band at the horizon.
  ridgeRing(w, ex, ez, { r0: 360 * S, r1: 760 * S, ridgeR: 520 * S, wob: 50, h0: 30, h1: 78, seed: 9, segs: 96, steps: 10, col: lin("#a8603e"), kind: KIND.rock, sharp: 1.2 });
  // The ribs of something it ate long ago, half buried on a dune to the north-east.
  {
    const bx = ex + 150 * S, bz = ez - 175 * S, len = 70, dir = V3(0.8, 0, 0.6).normalize(), side = V3(-dir.z, 0, dir.x);
    const spine = (t) => V3(bx + dir.x * (t - 0.5) * len, duneH(bx, bz) + 3 + Math.sin(t * Math.PI) * 9, bz + dir.z * (t - 0.5) * len);
    for (let i = 0; i < 12; i++) w.beam(spine(i / 12), spine((i + 1) / 12), 1.6, { col: boneDim, kind: KIND.bone });
    for (let i = 1; i < 10; i++) {
      const t = i / 10, top = spine(t), reach = 16 * Math.sin(t * Math.PI) + 6;
      for (const s of [-1, 1]) {
        let prev = top;
        for (let k = 1; k <= 6; k++) {
          const f = k / 6, a = f * Math.PI * 0.62;
          const p = V3(top.x + side.x * s * Math.sin(a) * reach + dir.x * f * 3, top.y + 6 * Math.sin(a * 0.8) - f * f * (top.y + 4), top.z + side.z * s * Math.sin(a) * reach + dir.z * f * 3);
          w.beam(prev, p, 1.1 - f * 0.5, { col: k > 4 ? boneDim : bone, kind: KIND.bone });
          prev = p;
        }
      }
    }
  }
  // Sand blowing off the dunes' crests, and over the walls.
  for (let n = 0; n < 10; n++) {
    const a = n * 0.63 + 0.2, d = half + 30 + (n % 3) * 40;
    const x = ex + Math.sin(a) * d, z = ez + Math.cos(a) * d;
    steamAt.push({ at: V3(x, Math.max(0, duneH(x, z)) + 1, z), n: 5, size: 9, rise: 6, spread: 14, heat: 0, drift: 90, dust: 1 });
  }

  // ----- the maw -----
  const pit = look.pits?.[0] ?? { x: cx, z: cz, r: 11 };
  const PX = pit.x, PZ = pit.z, PR = pit.r;
  const gulp = uniform(-100); // when it last swallowed (T)
  const since = T.sub(gulp);
  const clench = smoothstep(0, 0.08, since).mul(float(1).sub(smoothstep(0.25, 1.6, since))); // 0..1, a sharp close and a slow open

  // The throat: sand lip, then flesh in rings going down into the dark, breathing, and hot
  // from inside: the deeper it goes the more it glows, an ember red that swells with each
  // breath and flares when it swallows. That glow, the sand pouring in over the lip and the
  // teeth are what say it kills (brinks.js leaves it unpainted).
  const RINGS = [[PR + 0.6, -0.05, sandDark], [PR - 0.4, -1.4, sandDark], [PR - 1.4, -2.6, flesh], [PR - 2.6, -3.4, fleshDeep], [PR - 3.4, -5.2, flesh], [PR - 4.6, -6.4, fleshDeep], [PR - 5.4, -8.6, flesh], [PR - 6.8, -10, fleshDeep], [PR - 7.6, -13, gum], [PR - 9.4, -17, fleshDeep], [1.2, -24, fleshDeep], [0, -34, fleshDeep]];
  /** The throat wall's radius at depth y (between its rings). */
  const wallR = (y) => {
    for (let k = 0; k + 1 < RINGS.length; k++) {
      const [r0, y0] = RINGS[k], [r1, y1] = RINGS[k + 1];
      if (y <= y0 && y >= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
    }
    return 0;
  };
  // Breathing: the rings swell and narrow in a slow wave going down; a gulp clenches them.
  // (The sand pouring in over the wall squeezes with it.)
  const squeezeOf = (p) => {
    const depthOf = smoothstep(-1, -8, p.y);
    const breathe = sin(T.mul(1.3).add(p.y.mul(0.45))).mul(0.06).mul(depthOf);
    return float(1).add(breathe).sub(clench.mul(0.42).mul(depthOf));
  };
  const EMBER_IN = vec3(1.0, 0.3, 0.07);
  const glowPulse = sin(T.mul(1.3)).mul(0.25).add(0.75).add(clench.mul(1.2));
  {
    const tw = makeWriter();
    const SEG = 40;
    const P = (k, i) => { const t = (i / SEG) * Math.PI * 2, [r, y] = RINGS[k]; const rr = r * (1 + 0.04 * wob(i, k + 60)); return V3(Math.sin(t) * rr, y + (k > 0 ? 0.25 * wob(i, k + 70) : 0), Math.cos(t) * rr); };
    for (let k = 0; k + 1 < RINGS.length; k++) for (let i = 0; i < SEG; i++) {
      const a = P(k, i), b = P(k, i + 1), c = P(k + 1, i + 1), d = P(k + 1, i);
      const depth = Math.min(1, -RINGS[k + 1][1] / 24);
      const m = V3().add(a).add(b).add(c).add(d).multiplyScalar(0.25);
      // Ridged: every other band of a ring a shade darker, so the rings read going down.
      const col = RINGS[k][2].map((v) => v * (1 - 0.75 * depth) * (i % 2 ? 0.9 : 1));
      tw.quad(a, b, c, d, V3(m.x * 1.6, m.y - 1, m.z * 1.6), { col, heat: depth });
    }
    const mat = facetMaterial();
    const p = positionLocal, sq = squeezeOf(p);
    mat.positionNode = vec3(p.x.mul(sq), p.y, p.z.mul(sq));
    // Deeper is darker, whatever the light, then hot: the glow comes up from the dark below.
    const heat = attribute("aHeat", "float");
    const glow = smoothstep(-4, -20, p.y).mul(glowPulse);
    mat.colorNode = attribute("aColor", "vec3").mul(lightSum(normalWorld).mul(float(1).sub(heat.mul(0.6))))
      .add(vec3(0.05, 0.012, 0.012).mul(float(1).sub(heat)))
      .add(EMBER_IN.mul(glow).mul(0.55));
    const throat = new THREE.Mesh(tw.build(), mat);
    throat.position.set(PX, 0, PZ);
    throat.frustumCulled = false;
    scene.add(throat);
  }
  // The light it gives off, hanging in the throat: seen from the rim and above, hidden by
  // the sand from far off on the floor.
  glows.push({ at: V3(PX, -7, PZ), size: PR * 2.2, k: 0.5, c: [1.0, 0.32, 0.08] });
  glows.push({ at: V3(PX, -2.5, PZ), size: PR * 1.6, k: 0.16, c: [1.0, 0.45, 0.15] });
  // Sand pouring over the lip and sliding down the throat wall in streams, faster as it
  // falls, thinning out into the dark: the pull's sand going where it goes.
  {
    const SEG = 72, ROWS = 10, pos = [], fy = [], idx = [];
    for (let k = 0; k <= ROWS; k++) {
      const f = k / ROWS, y = 0.12 - f * 7.2;
      // Over the lip from the sand, then just inside the wall.
      const r = f < 0.12 ? PR + 1.6 - (f / 0.12) * 2.0 : wallR(y) - 0.18;
      for (let i = 0; i <= SEG; i++) { const t = (i / SEG) * Math.PI * 2; pos.push(Math.sin(t) * r, y, Math.cos(t) * r); fy.push(f); }
    }
    for (let k = 0; k < ROWS; k++) for (let i = 0; i < SEG; i++) {
      const a = k * (SEG + 1) + i, b = a + SEG + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aFall", new THREE.Float32BufferAttribute(fy, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const p = positionLocal, sq = squeezeOf(p);
    m.positionNode = vec3(p.x.mul(sq), p.y, p.z.mul(sq));
    const f = attribute("aFall", "float"), a = atan(p.x, p.z);
    // Streams round the lip; each slides down (faster lower), wavering a little.
    const u = a.div(Math.PI * 2).mul(46);
    const v = f.mul(f).mul(2.2).add(f).sub(T.mul(0.55));
    const stream = smoothstep(0.45, 0.68, noise(vec2(u.add(sin(v.mul(2)).mul(0.3)), v.mul(0.18))).r);
    const fine = smoothstep(0.52, 0.72, noise(vec2(u.mul(1.7).add(3.1), v.mul(0.5))).g);
    const fade = smoothstep(1, 0.45, f).mul(smoothstep(0, 0.06, f));
    const lit = vec3(U.ground).mul(lightSum(vec3(0, 1, 0)));
    // Lit from above near the lip; lower down, the throat's ember light catches the grains.
    m.colorNode = mix(lit.mul(0.95), lit.mul(0.35).add(EMBER_IN.mul(glowPulse).mul(0.45)), smoothstep(0.2, 0.9, f));
    m.opacityNode = max(stream.mul(0.85), fine.mul(0.35)).mul(fade);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(PX, 0, PZ);
    mesh.renderOrder = 1;
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  // Embers of its heat lifting out of the throat with the dust.
  steamAt.push({ at: V3(PX, -6, PZ), n: 8, size: 4, rise: 14, spread: 6, heat: 1, drift: 10, dust: 0.4 });

  // Rings of teeth set into the throat wall, as a lamprey's are: curved hooks rooted in the
  // flesh, rising out of it and curling in and down toward the middle, so whatever goes in
  // can't climb back. Three rings, big under the lip and smaller deeper, each grinding round
  // its own way; a gulp snaps the tips in and down. Every tip stays below the lip
  // (TIP_BELOW), so nothing pokes up out of the sand, and inside the wall's mouth, clear of
  // the jaws (which close to PR + 0.25 on the sand above).
  const teeth = [];
  const TIP_BELOW = -0.35;
  const old = lin("#d8c79c");
  /**
   * A curved fang into writer `wr`: rooted at `root`, growing along `inward` (level) for `L`,
   * rising `rise` on the way and hooking down at the end, `B` wide at the root. Each vertex's
   * heat is how far along it lies (0 root, 1 tip), for the snap of a bite.
   */
  function fang(wr, root, inward, L, rise, B, col) {
    const side = V3(-inward.z, 0, inward.x);
    const spine = (f) => V3().copy(root).addScaledVector(inward, L * f).setY(root.y + rise * Math.sin(Math.PI * 0.85 * f) - L * 0.12 * f * f);
    const N = 6, SIDES = 5, secs = [];
    for (let s = 0; s <= N; s++) {
      const f = s / N, c = spine(f);
      const ahead = spine(Math.min(1, f + 0.05)).sub(spine(Math.max(0, f - 0.05))).normalize();
      const norm = V3().crossVectors(ahead, side).normalize();
      const w = B * (1 - f) ** 0.8 + 0.03, d = w * 0.75;
      secs.push(Array.from({ length: SIDES }, (_, k) => {
        const a = (k / SIDES) * Math.PI * 2;
        return V3().copy(c).addScaledVector(side, Math.cos(a) * w).addScaledVector(norm, Math.sin(a) * d);
      }));
    }
    const along = (p) => Math.max(0, Math.min(1, V3().subVectors(p, root).dot(inward) / L));
    for (let s = 0; s < N; s++) for (let k = 0; k < SIDES; k++) {
      const k1 = (k + 1) % SIDES;
      // A gum-dark root, pale bone above; the underside a shade dimmer.
      const c = s === 0 ? gum : k >= 3 ? boneDim : col;
      wr.quad(secs[s][k], secs[s][k1], secs[s + 1][k1], secs[s + 1][k], spine((s + 0.5) / N), { col: c, heat: along });
    }
    const tip = spine(1);
    for (let k = 0; k < SIDES; k++) wr.tri(secs[N][k], secs[N][(k + 1) % SIDES], tip, spine(0.9), { col, heat: 1 });
  }
  for (const [y0, n, len, base, dirn] of [[-2.2, 16, 3.6, 0.62, 1], [-5.6, 13, 2.8, 0.5, -1], [-9.4, 10, 2.1, 0.4, 1]]) {
    const tw = makeWriter();
    const r0 = wallR(y0) + 0.35; // the root, a little into the flesh
    for (let i = 0; i < n; i++) {
      const t = ((i + (dirn > 0 ? 0 : 0.5)) / n) * Math.PI * 2;
      const L = len * (0.85 + 0.25 * (wob(i, n) * 0.5 + 0.5)), B = base * (0.85 + 0.3 * (wob(i, n + 3) * 0.5 + 0.5));
      const out = V3(Math.sin(t), 0, Math.cos(t));
      // Out of the wall rising, then hooking over and down; the tip no higher than the lip allows.
      fang(tw, V3(out.x * r0, y0, out.z * r0), out.clone().negate(), L, Math.min(L * 0.55, TIP_BELOW - y0 - 0.2), B, i % 4 === 1 ? old : bone);
    }
    const mat = facetMaterial();
    const p = positionLocal, along = attribute("aHeat", "float");
    const rad = normalize(vec3(p.x, 0, p.z));
    // Breathing with the wall, and on a gulp the hooks snap in and down, the tips most.
    const sq = squeezeOf(p);
    const snap = along.mul(along).mul(clench);
    mat.positionNode = vec3(p.x.mul(sq), p.y, p.z.mul(sq)).sub(rad.mul(snap.mul(len * 0.45))).sub(vec3(0, snap.mul(len * 0.3), 0));
    const mesh = new THREE.Mesh(tw.build(), mat);
    mesh.position.set(PX, 0, PZ);
    mesh.frustumCulled = false;
    scene.add(mesh);
    teeth.push({ mesh, speed: 0.04 * dirn * (1 + 0.3 * teeth.length) });
  }

  // ----- the crater: the sand over the level's hidden steps, smoothed, streaming in -----
  // The level builds the crater's slope from steps it marks hidden (collision only); here the
  // sand is drawn over them as one smooth surface, round the throat. Its height at each
  // distance from the throat is the steps' height averaged round the circle, then smoothed
  // along it, so the feet stay within half a step of the sand.
  const pulls = (look.pulls ?? []).filter((p) => Math.hypot(p.x - PX, p.z - PZ) < 1).sort((a, b) => b.r - a.r);
  const PULL = pulls[0]?.r ?? PR * 4;
  const R0 = PR + 0.6, DR = 0.25, ANG = 48;
  const raw = [];
  // Shown boxes, flat and square: the sand never shows where one stands, so the steps under
  // them don't count. (The bounds take in the hidden walls round the yard, 50 m tall: counted,
  // they lifted the plateau to 21.6 m, over the corner terraces at 19.8 and their pads.)
  const shown = look.solids.filter((s) => !s.hidden && !s.prop && !(Number(s.yaw) % 360) && !(s.sides >= 3) && !(s.rise > 0))
    .map((s) => ({ x0: s.x - s.w / 2, x1: s.x + s.w / 2, z0: s.z - s.d / 2, z1: s.z + s.d / 2 }));
  const underShown = (x, z) => shown.some((s) => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1);
  for (let i = 0; ; i++) {
    const r = R0 + i * DR;
    // Only the circle's points inside the level: past the walls there are no steps, and
    // counting them as floor drew the plateau's corners sloping down under feet that stay up.
    let sum = 0, n = 0, inside = 0;
    for (let a = 0; a < ANG; a++) {
      const t = (a / ANG) * Math.PI * 2, x = PX + Math.sin(t) * r, z = PZ + Math.cos(t) * r;
      if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) continue;
      inside++;
      if (underShown(x, z)) continue;
      sum += hiddenTop(x, z); n++;
    }
    if (!inside) break;
    if (!n) { if (raw.length) raw.push(raw[raw.length - 1]); continue; } // a ring all under boxes: as the last
    raw.push(sum / n);
    // Out to where the steps stop changing: the floor again (a crater), or the plateau's level (a pit).
    if (r > PULL + 6 && Math.abs(sum / n - raw[raw.length - 9]) < 0.01) break;
    if (r > 160) break;
  }
  const W = 6; // ±1.5 m
  const prof = raw.map((_, i) => { let s = 0, n = 0; for (let k = i - W; k <= i + W; k++) { s += raw[Math.max(0, Math.min(raw.length - 1, k))]; n++; } return s / n; });
  const REND = R0 + (raw.length - 1) * DR;
  const TOP = prof[prof.length - 1]; // the ground the crater opens in: 0 for a raised ring, the plateau for a pit
  // The steps are boxes, so at one distance from the throat the floor differs by a step or
  // more round the circle; one height per distance put the sand up to 2 m over the feet
  // there (a crouched eye went under it). So the sand is the steps' own heights, blurred
  // (two box blurs of ±0.75 m), which keeps it within about half a step of the feet everywhere.
  const sandField = (() => {
    const C = 0.25, BR = 3, ext = REND + 2, N = Math.ceil((2 * ext) / C), x0 = PX - ext, z0 = PZ - ext;
    let f = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = x0 + (i + 0.5) * C, z = z0 + (j + 0.5) * C;
      if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) f[j * N + i] = TOP;
    }
    for (const s of look.hidden) {
      const i0 = Math.max(0, Math.ceil((s.x0 - x0) / C - 0.5)), i1 = Math.min(N - 1, Math.floor((s.x1 - x0) / C - 0.5));
      const j0 = Math.max(0, Math.ceil((s.z0 - z0) / C - 0.5)), j1 = Math.min(N - 1, Math.floor((s.z1 - z0) / C - 0.5));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const t = s.at(x0 + (i + 0.5) * C, z0 + (j + 0.5) * C);
        if (t > f[j * N + i]) f[j * N + i] = t;
      }
    }
    const blur = (src, dx, dy) => {
      const out = new Float32Array(N * N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        let sum = 0;
        for (let k = -BR; k <= BR; k++) {
          const ii = Math.max(0, Math.min(N - 1, i + k * dx)), jj = Math.max(0, Math.min(N - 1, j + k * dy));
          sum += src[jj * N + ii];
        }
        out[j * N + i] = sum / (2 * BR + 1);
      }
      return out;
    };
    for (let pass = 0; pass < 2; pass++) f = blur(blur(f, 1, 0), 0, 1);
    return (x, z) => {
      const u = Math.max(0, Math.min(N - 1.001, (x - x0) / C - 0.5)), v = Math.max(0, Math.min(N - 1.001, (z - z0) / C - 0.5));
      const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
      const g = (ii, jj) => f[Math.min(N - 1, jj) * N + Math.min(N - 1, ii)];
      return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
    };
  })();
  // The sand at a point: the blurred steps, flat at the lip, meeting the plateau at REND.
  const sandY = (x, z) => {
    const r = Math.hypot(x - PX, z - PZ);
    if (r >= REND) return TOP;
    const y = sandField(x, z), out = Math.max(0, Math.min(1, (r - (REND - 1.5)) / 1.5));
    return y + (TOP - y) * out * out * (3 - 2 * out);
  };
  const crater = (() => {
    const SEG = 320, step = 0.4, n = Math.ceil((REND - R0) / step);
    const pos = [], idx = [];
    for (let k = 0; k <= n; k++) {
      const r = Math.min(REND, R0 + k * step);
      for (let i = 0; i <= SEG; i++) { const t = (i / SEG) * Math.PI * 2, x = Math.sin(t) * r, z = Math.cos(t) * r; pos.push(x, sandY(PX + x, PZ + z), z); }
    }
    for (let k = 0; k < n; k++) for (let i = 0; i < SEG; i++) {
      const a = k * (SEG + 1) + i, b = a + SEG + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1); // counter-clockwise seen from above: the faces look up
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  })();
  // Lift shafts in the sand: where a lift's deck comes down flush with the sand, the sand
  // stops round it (it would cover the deck), and the shaft under it is drawn, sand-dark,
  // down to the hidden steps it is cut into.
  const sandAt = sandY;
  const shafts = look.shafts.filter((s) => Math.abs(sandAt((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2) - s.top) < 0.6);
  const cut = (m) => {
    if (!shafts.length) return;
    let inside = float(0);
    for (const s of shafts) {
      const P = positionWorld;
      inside = max(inside, select(P.x.greaterThan(s.x0).and(P.x.lessThan(s.x1)).and(P.z.greaterThan(s.z0)).and(P.z.lessThan(s.z1)), float(1), float(0)));
    }
    m.opacityNode = float(1).sub(inside);
    m.alphaTest = 0.5;
  };
  for (const s of shafts) {
    const floor = hiddenTop((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2), h = s.top - floor;
    if (h < 0.05) continue;
    const g = new THREE.BoxGeometry(s.x1 - s.x0, h, s.z1 - s.z0);
    const m = new THREE.MeshLambertNodeMaterial({ side: THREE.BackSide }); // its inside: the walls and the floor
    m.colorNode = sandColor(positionWorld).color.mul(0.55);
    const box = new THREE.Mesh(g, m);
    box.position.set((s.x0 + s.x1) / 2, floor + h / 2, (s.z0 + s.z1) / 2);
    box.receiveShadow = true;
    scene.add(box);
  }
  {
    // Sand (shared.js sandColor), lit and shadowed as the floor is; darker the deeper it lies
    // below the ground round it, as a hollow is.
    // Both sides: an eye that does get under it sees sand, not the void under the level.
    const sm = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide, shadowSide: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const sand = sandColor(positionWorld);
    const deep = TOP > 0.5 ? smoothstep(TOP, 0, positionWorld.y).mul(0.32) : float(0);
    sm.colorNode = sand.color.mul(float(1).sub(deep));
    sm.emissiveNode = sand.glint;
    cut(sm);
    const mesh = new THREE.Mesh(crater, sm);
    mesh.position.set(PX, 0, PZ);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    // A pit opens in a plateau: the plateau's sand, out past the walls to the dunes.
    if (TOP > 0.5) {
      const g = new THREE.RingGeometry(REND - 0.05, 650, 128, 1).rotateX(-Math.PI / 2);
      const pm = new THREE.MeshLambertNodeMaterial();
      const ps = sandColor(positionWorld);
      pm.colorNode = ps.color; pm.emissiveNode = ps.glint;
      cut(pm);
      const plateau = new THREE.Mesh(g, pm);
      plateau.position.set(PX, TOP, PZ);
      plateau.receiveShadow = true;
      scene.add(plateau);
    }
  }
  // The sand streaming in: a spiral of furrows moving toward the throat at the pull's own
  // speed where they are (the level's pull rings add up toward the middle), so what you see
  // drag is what drags you.
  {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const p = positionLocal.xz, r = length(p), a = atan(p.y, p.x);
    // Seconds the sand takes to get from the pull's edge to here: each ring's stretch at its speed.
    let tau = float(0), speed = 0;
    const edges = [...pulls.map((q) => q.r), PR];
    for (let j = 0; j < pulls.length; j++) {
      speed += pulls[j].pull;
      tau = tau.add(clamp(float(edges[j]).sub(r), 0, edges[j] - edges[j + 1]).div(speed));
    }
    const u = a.div(Math.PI * 2).mul(36).add(log(r).mul(5)), v = tau.sub(T).mul(0.35);
    const fur = smoothstep(0.5, 0.75, noise(vec2(u, v)).r);
    const fine = smoothstep(0.5, 0.8, noise(vec2(u.mul(2), v.mul(2.5))).b);
    const lip = smoothstep(PR + 6, PR + 0.3, r); // the sand tipping in over the lip
    const edge = smoothstep(PULL + 2, PULL - 6, r);
    const lit = vec3(U.ground).mul(lightSum(normalWorld));
    const dark = lit.mul(0.62), light = lit.mul(1.12);
    m.colorNode = mix(mix(light, dark, fur), dark.mul(0.75), lip);
    m.opacityNode = max(max(fur.mul(0.6), fine.mul(0.25)), lip.mul(0.85)).mul(edge);
    const mesh = new THREE.Mesh(crater, m);
    mesh.position.set(PX, 0.03, PZ);
    mesh.renderOrder = 1;
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  // Its breath: a slow dusty plume out of the throat, and a wider, fainter haze over it
  // that the low sun catches.
  steamAt.push({ at: V3(PX, -3, PZ), n: 18, size: 7, rise: 16, spread: 5, heat: 0, drift: 18, dust: 0.85 });
  steamAt.push({ at: V3(PX, 2, PZ), n: 10, size: 13, rise: 22, spread: 9, heat: 0, drift: 26, dust: 0.45 });

  // A gulp's dust: a ring of cards bursting off the lip, out and up, gone in under two seconds.
  {
    const N = 22;
    const geo = new THREE.PlaneGeometry(1, 1);
    const ang = new Float32Array(N);
    for (let i = 0; i < N; i++) ang[i] = (i / N) * Math.PI * 2 + wob(i, 9) * 0.12;
    geo.setAttribute("aAng", new THREE.InstancedBufferAttribute(ang, 1));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    const a = attribute("aAng", "float"), age = since.max(0);
    const reach = float(PR).add(age.mul(10).div(age.add(0.4)));
    const centre = vec3(sin(a).mul(reach).add(PX), age.mul(2.5).add(0.8), cos(a).mul(reach).add(PZ));
    m.positionNode = billboard(centre, age.mul(6).add(4));
    const round = smoothstep(0.5, 0.1, length(uv().sub(0.5)));
    const billow = noise(uv().mul(0.6).add(vec2(a, age.mul(0.1)))).a;
    m.opacityNode = round.mul(billow.mul(0.6).add(0.4)).mul(float(1).sub(smoothstep(0.3, 2.0, age))).mul(smoothstep(0, 0.05, age));
    m.colorNode = vec3(U.ground).mul(lightSum(vec3(0, 1, 0))).mul(0.82);
    const mesh = new THREE.InstancedMesh(geo, m, N);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    scene.add(mesh);
  }

  // ----- the jaws: old jawbone (the box, in the level's "jawbone"), a flared foot, rounded
  // ends, a ridge of gum along the top, and a row of teeth: three hooked fangs (the throat's
  // `fang`) curling toward the throat, smaller teeth between them, and a lower row behind.
  // Nothing reaches more than 0.6 m past the box.
  const tooth = (wr, base, up, inward, across, h, wd, curve, col) => {
    // A square tooth from `base`, `h` tall and `wd` wide, bending toward `inward` by `curve` at the tip.
    const N = 5, secs = [];
    for (let s = 0; s <= N; s++) {
      const f = s / N, hw = wd * (1 - f) * 0.5 + 0.04;
      const c = V3().copy(base).addScaledVector(up, h * f).addScaledVector(inward, curve * f * f);
      secs.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => V3().copy(c).addScaledVector(across, a * hw).addScaledVector(inward, b * hw * 0.8)));
    }
    for (let s = 0; s < N; s++) for (let k = 0; k < 4; k++) {
      const mid = V3().copy(base).addScaledVector(up, h * (s + 0.5) / N).addScaledVector(inward, curve * ((s + 0.5) / N) ** 2);
      wr.quad(secs[s][k], secs[s][(k + 1) % 4], secs[s + 1][(k + 1) % 4], secs[s + 1][k], mid, { col: k === 2 ? boneDim : col });
    }
  };
  const movers = [];
  scene.traverse((o) => { if (o.userData?.mover) movers.push(o); });
  for (const mv of movers) {
    const spec = mv.userData.mover;
    if (/^jaw/.test(spec.name ?? "")) {
      const [a, b] = spec.path, box = spec.boxes[0];
      const inward = V3(b[0] - a[0], 0, b[2] - a[2]).normalize(), across = V3(-inward.z, 0, inward.x), up = V3(0, 1, 0);
      const jw = makeWriter(), bw = makeWriter(); // teeth and gum in flat colours; bone in the jaw's material
      const halfA = Math.abs(across.x) > 0.5 ? box.w / 2 : box.d / 2, halfI = Math.abs(inward.x) > 0.5 ? box.w / 2 : box.d / 2;
      const y0 = box.y ?? 0, top = y0 + box.h;
      const L = (s, i, y) => V3().addScaledVector(across, s).addScaledVector(inward, i).setY(y);
      const inside = L(0, 0, y0 + box.h / 2);
      // The foot flares out into the sand on both long sides, its upper edge uneven.
      for (const side of [-1, 1]) {
        const N = 4, rim = (k) => y0 + 1.5 + 0.45 * wob(k + (side > 0 ? 10 : 0), 31);
        for (let k = 0; k < N; k++) {
          const s0 = -halfA + (2 * halfA * k) / N, s1 = -halfA + (2 * halfA * (k + 1)) / N;
          bw.quad(L(s0, side * (halfI + 0.02), rim(k)), L(s1, side * (halfI + 0.02), rim(k + 1)), L(s1, side * (halfI + 0.55), y0 - 0.3), L(s0, side * (halfI + 0.55), y0 - 0.3), inside, { col: boneDim });
        }
      }
      // Rounded ends: a knuckle of bone at each, a little narrower toward the top.
      for (const e of [-1, 1]) {
        const c = L(e * (halfA - 0.25), 0, 0);
        bw.frustum(c.x, c.z, y0 - 0.3, top - 0.5, halfI + 0.15, halfI - 0.05, 7, 0.3, { col: bone }, false);
        bw.frustum(c.x, c.z, top - 0.5, top + 0.15, halfI - 0.05, halfI - 0.5, 7, 0.3, { col: bone }, true);
      }
      // Ridges down the outer face, as on a real jaw.
      for (const s of [-0.45, 0.1, 0.55]) bw.beam(L(s * halfA, -halfI - 0.06, y0 + 0.2), L(s * halfA + 0.3, -halfI - 0.06, top - 0.5), 0.32, { col: boneDim });
      // The gum: a lumpy ridge of flesh along the top that the teeth come up through.
      {
        const N = 8, hgt = (k) => top + 0.55 + 0.22 * wob(k, 11);
        const sec = (k) => {
          const s = -halfA - 0.05 + ((2 * halfA + 0.1) * k) / N, h = hgt(k);
          return [L(s, -halfI - 0.15, top - 0.55 - 0.15 * wob(k, 13)), L(s, -halfI * 0.45, h), L(s, halfI * 0.45, h - 0.06), L(s, halfI + 0.15, top - 0.55 - 0.15 * wob(k, 15))];
        };
        for (let k = 0; k < N; k++) {
          const a = sec(k), b = sec(k + 1), back = L(-halfA + ((2 * halfA) * (k + 0.5)) / N, 0, top - 1.2);
          for (let f = 0; f < 3; f++) jw.quad(a[f], a[f + 1], b[f + 1], b[f], back, { col: f === 1 ? flesh : f === 2 ? lin("#8a3e48") : lin("#5c2430") });
        }
        for (const k of [0, N]) { const a = sec(k); jw.quad(a[0], a[1], a[2], a[3], L(0, 0, top - 1), { col: gum }); }
      }
      // Teeth: three fangs, smaller ones between, and a lower row behind; some yellowed.
      const old = lin("#d8c79c");
      // The fangs are hooks, rising out of the gum and curling over toward the throat, their
      // tips no more than 0.6 m past the jaw's face (they show what the jaw sweeps).
      for (const [s, rise, len, b] of [[-0.62, 2.4, 1.9, 0.42], [0, 3.2, 2.3, 0.55], [0.62, 2.4, 1.9, 0.42]]) fang(jw, L(s * halfA, -halfI * 0.3, top), inward, len, rise, b, bone);
      for (const [n, s] of [-0.9, -0.31, 0.31, 0.9].entries()) tooth(jw, L(s * halfA, halfI * 0.45, top), up, inward, across, 1.5 + 0.3 * wob(n, 41), 0.75, 0.5, n % 2 ? old : bone);
      for (const [n, s] of [-0.75, -0.42, -0.12, 0.2, 0.48, 0.8].entries()) tooth(jw, L(s * halfA, -halfI * 0.4, top + 0.1), up, inward, across, 1.3 + 0.35 * wob(n, 43), 0.7, 0.5, n % 3 ? bone : old);
      const mesh = new THREE.Mesh(jw.build(), facetMaterial());
      mesh.castShadow = true;
      mv.add(mesh);
      // The bone in the jaw's own material (the level's "jawbone"), laid on in its own coordinates.
      const nl = abs(normalLocal), pl = positionLocal;
      const uvJ = select(nl.y.greaterThan(max(nl.x, nl.z)), pl.xz, select(nl.x.greaterThan(nl.z), pl.zy, pl.xy));
      const bm = new THREE.Mesh(bw.build(), surfaceMaterial({ material: "jawbone", base: attribute("aColor", "vec3"), uv: uvJ, height: clamp(pl.y.sub(y0).div(top - y0), 0, 1) }));
      bm.castShadow = bm.receiveShadow = true;
      mv.add(bm);
    }
  }

  // ----- the hulls: a keel, fins, chains, and on the drifter a mast with a torn sail -----
  const swayOf = (p, k) => p.add(vec3(sin(T.mul(1.1).add(p.x.mul(0.3)).add(p.z.mul(0.2))).mul(0.35), 0, cos(T.mul(0.9).add(p.x.mul(0.2))).mul(0.25)).mul(k));
  for (const mv of movers) {
    const spec = mv.userData.mover;
    const deck = spec.boxes[0];
    if (!(spec.name?.startsWith("drifter") || spec.name === "high")) continue;
    const hw = makeWriter(), sw = makeWriter();
    const X = deck.w / 2, Z = deck.d / 2, y0 = deck.y ?? -1, long = deck.w > deck.d * 1.3; // the high is square
    const keelY = y0 - (long ? 3.2 : 3.6);
    if (long) {
      // A double-ended skiff's bottom: two long sides down to a keel line, pointed ends.
      const kx = X * 0.82, ck = V3(0, keelY + 1, 0);
      const A = V3(-X, y0, -Z), B = V3(X, y0, -Z), C = V3(X, y0, Z), D = V3(-X, y0, Z), K0 = V3(-kx, keelY, 0), K1 = V3(kx, keelY, 0);
      hw.quad(A, B, K1, K0, ck, { col: hullCol });
      hw.quad(D, C, K1, K0, ck, { col: hullDark });
      hw.tri(B, C, K1, ck, { col: hullDark });
      hw.tri(A, D, K0, ck, { col: hullCol });
      // Strakes: dark planks along each side.
      for (const f of [0.35, 0.7]) for (const s of [-1, 1]) hw.beam(V3(-X + (X - kx) * f, y0 + (keelY - y0) * f, s * Z * (1 - f)), V3(X - (X - kx) * f, y0 + (keelY - y0) * f, s * Z * (1 - f)), 0.18, { col: strake });
      // Fins under each end.
      for (const s of [-1, 1]) {
        hw.quad(V3(s * kx * 0.9, keelY, -0.12), V3(s * kx * 0.55, keelY, -0.12), V3(s * kx * 0.75, keelY - 2.4, -0.12), V3(s * kx * 1.05, keelY - 1.6, -0.12), V3(s * kx * 0.8, keelY - 1, 2), { col: boot });
        hw.quad(V3(s * kx * 0.9, keelY, 0.12), V3(s * kx * 0.55, keelY, 0.12), V3(s * kx * 0.75, keelY - 2.4, 0.12), V3(s * kx * 1.05, keelY - 1.6, 0.12), V3(s * kx * 0.8, keelY - 1, -2), { col: boot });
      }
      // The mast on the deckhouse, a yard across it, and a torn sail that the wind works.
      const house = spec.boxes.find((b) => b !== deck && b.h > 2);
      if (house) {
      const mx = house.x, mz = house.z, mt = house.h + 8.5;
      hw.beam(V3(mx, house.h, mz), V3(mx, mt, mz), 0.32, { col: iron });
      hw.beam(V3(mx, mt - 0.6, mz - 3.6), V3(mx, mt - 0.6, mz + 3.6), 0.22, { col: iron });
      // The sail bellies out in the wind, so its facets catch the light unevenly; it is
      // bleached toward the yard and grimy toward its torn foot, with battens across it, a
      // maw painted on it, and stays from the masthead to the hull's ends.
      const rows = 4, cols = 4, SUB = 2, top = mt - 0.7, bot = house.h + 3.2;
      const torn = (r, c) => (r === rows - 1 && (c === 1 || c === 3)) || (r === rows - 2 && c === 3);
      const at = (fz, fy, off = 0) => {
        const ragged = fy > 0.999 ? wob(Math.round(fz * cols * SUB), 5) * 0.6 : 0;
        const belly = Math.sin(Math.PI * fz) * (0.4 + 0.6 * Math.sin(Math.PI * (0.15 + 0.7 * fy))) * 0.95;
        return V3(mx + 0.25 + belly + off, top - (top - bot) * fy - ragged, mz - 3.4 + 6.8 * fz);
      };
      const k = (p) => Math.max(0, (top - p.y) / (top - bot)) * 1.6;
      const pale = lin("#f4ecd8"), grime = lin("#b89f78"), backCloth = canvas.map((v) => v * 0.82);
      const weather = (col, fy, n) => { const t = 0.94 + 0.12 * wob(n, 17); return col.map((v, i) => (v + (pale[i] - v) * (1 - fy) * 0.38 + (grime[i] - v) * fy * fy * 0.45) * t); };
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        if (torn(r, c)) continue;
        const cloth = (r === 1 && c === 2) ? patchA : (r === 2 && c === 0) ? patchB : (r + c) % 2 ? canvas : canvas.map((v) => v * 0.9);
        for (let i = 0; i < SUB; i++) for (let j = 0; j < SUB; j++) {
          const z0 = (c * SUB + i) / (cols * SUB), z1 = (c * SUB + i + 1) / (cols * SUB), y0 = (r * SUB + j) / (rows * SUB), y1 = (r * SUB + j + 1) / (rows * SUB);
          const q = [at(z0, y0), at(z1, y0), at(z1, y1), at(z0, y1)], mid = at((z0 + z1) / 2, (y0 + y1) / 2);
          const col = weather(cloth, (y0 + y1) / 2, r * 31 + c * 7 + i * 3 + j);
          sw.quad(q[0], q[1], q[2], q[3], V3(mid.x - 3, mid.y, mid.z), { col, heat: k });
          sw.quad(q[0], q[1], q[2], q[3], V3(mid.x + 3, mid.y, mid.z), { col: weather(backCloth, (y0 + y1) / 2, r * 13 + c + i + j), heat: k });
        }
      }
      // Battens: a rope across the sail between each row of panels, on both faces.
      for (let r = 1; r < rows; r++) for (let i = 0; i < cols * SUB; i++) {
        const fz0 = i / (cols * SUB), fz1 = (i + 1) / (cols * SUB), fy = r / rows, c = Math.floor(fz0 * cols);
        if (torn(r, c) && torn(r - 1, c)) continue;
        for (const off of [0.06, -0.06]) sw.beam(at(fz0, fy, off), at(fz1, fy, off), 0.09, { col: rope, heat: k });
      }
      // The painted maw: a faded rust ring with three teeth pointing in, on both faces.
      {
        const paint = lin("#9a4f2e"), cz0 = 0.42, cy0 = 0.42, R0 = 1.25, R1 = 0.85, N = 16;
        const S = (dz, dy, off) => at(cz0 + dz / 6.8, cy0 + dy / (top - bot), off);
        for (const off of [0.035, -0.035]) {
          const away = off > 0 ? -3 : 3;
          for (let n = 0; n < N; n++) {
            const a0 = (n / N) * Math.PI * 2, a1 = ((n + 1) / N) * Math.PI * 2;
            const q = [S(Math.sin(a0) * R0, Math.cos(a0) * R0, off), S(Math.sin(a1) * R0, Math.cos(a1) * R0, off), S(Math.sin(a1) * R1, Math.cos(a1) * R1, off), S(Math.sin(a0) * R1, Math.cos(a0) * R1, off)];
            sw.quad(q[0], q[1], q[2], q[3], V3(q[0].x + away, q[0].y, q[0].z), { col: paint, heat: k });
          }
          for (let n = 0; n < 3; n++) {
            const a = (n / 3) * Math.PI * 2 + 0.5, w0 = 0.32;
            const b0 = S(Math.sin(a - w0) * R1, Math.cos(a - w0) * R1, off), b1 = S(Math.sin(a + w0) * R1, Math.cos(a + w0) * R1, off), tip = S(Math.sin(a) * 0.25, Math.cos(a) * 0.25, off);
            sw.tri(b0, b1, tip, V3(tip.x + away, tip.y, tip.z), { col: paint, heat: k });
          }
        }
      }
      // Stays: ropes from the masthead down to the hull's two ends.
      for (const e of [-1, 1]) sw.beam(V3(mx, mt - 0.3, mz), V3(e * (X - 0.5), 0.15, 0), 0.07, { col: rope, heat: 0 });
      }
    } else {
      // The high hull: a square barge with a stepped bottom and a weight hung under it.
      hw.frustum(0, 0, keelY + 1.6, y0, Math.SQRT2 * X * 0.55, Math.SQRT2 * X, 4, Math.PI / 4, { col: hullCol }, false);
      hw.frustum(0, 0, keelY, keelY + 1.6, Math.SQRT2 * X * 0.25, Math.SQRT2 * X * 0.55, 4, Math.PI / 4, { col: hullDark }, false);
      hw.frustum(0, 0, keelY - 1.2, keelY, 0.01, Math.SQRT2 * X * 0.25, 4, Math.PI / 4, { col: boot }, false);
      // A pennant pole at one corner.
      hw.beam(V3(X - 0.6, 0, Z - 0.6), V3(X - 0.6, 7, Z - 0.6), 0.2, { col: iron });
      const pt = V3(X - 0.6, 6.8, Z - 0.6);
      sw.tri(pt, V3(pt.x, pt.y - 1.4, pt.z), V3(pt.x + 2.6, pt.y - 0.5, pt.z + 0.3), V3(pt.x, pt.y, pt.z - 1), { col: canvas, heat: (p) => (p.x > pt.x + 1 ? 1.5 : 0) });
      sw.tri(pt, V3(pt.x, pt.y - 1.4, pt.z), V3(pt.x + 2.6, pt.y - 0.5, pt.z + 0.3), V3(pt.x, pt.y, pt.z + 1), { col: canvas, heat: (p) => (p.x > pt.x + 1 ? 1.5 : 0) });
    }
    // Round the deck's edge: worn paint on the lip, and a scoured band below it.
    {
      const P = [V3(-X, 0, -Z), V3(X, 0, -Z), V3(X, 0, Z), V3(-X, 0, Z)];
      for (let i = 0; i < 4; i++) {
        const a = P[i], b = P[(i + 1) % 4], out = V3((a.x + b.x) / 2, 0, (a.z + b.z) / 2).normalize().multiplyScalar(0.06);
        hw.beam(a.clone().add(out).setY(y0 + 0.88), b.clone().add(out).setY(y0 + 0.88), 0.16, { col: worn });
        hw.beam(a.clone().add(out).setY(y0 + 0.12), b.clone().add(out).setY(y0 + 0.12), 0.3, { col: scoured });
      }
    }
    // Chains hanging from the deck's edge, each with a weight, swaying.
    const hangs = long ? [[-X * 0.8, -Z], [X * 0.3, -Z], [X * 0.75, Z], [-X * 0.35, Z]] : [[-X, -Z], [X, -Z], [X, Z], [-X, Z]];
    hangs.forEach(([hx, hz], n) => {
      const len = 3 + (n % 3) * 1.6, ya = y0 - 0.2;
      const steps = 5;
      for (let s = 0; s < steps; s++) {
        const a = V3(hx, ya - (len * s) / steps, hz), b = V3(hx, ya - (len * (s + 1)) / steps, hz);
        sw.beam(a, b, 0.12, { col: rope, heat: (p) => (ya - p.y) / len });
      }
      sw.box(hx, ya - len - 0.3, hz, 0.6, 0.6, 0.6, 0.4, { col: iron, heat: 1 });
    });
    // The hull in the same riveted plating as its deck (the "hull" material), laid on in the
    // hull's own coordinates so it rides with it.
    const nl = abs(normalLocal), pl = positionLocal;
    const hullUV = select(nl.y.greaterThan(max(nl.x, nl.z)), pl.xz, select(nl.x.greaterThan(nl.z), pl.zy, pl.xy));
    const hull = new THREE.Mesh(hw.build(), surfaceMaterial({ material: "hull", base: attribute("aColor", "vec3"), uv: hullUV, height: clamp(pl.y.sub(keelY).div(-keelY), 0, 1) }));
    hull.castShadow = true;
    mv.add(hull);
    const swing = new THREE.Mesh(sw.build(), facetMaterial({ sway: swayOf }));
    swing.castShadow = true;
    mv.add(swing);
  }

  let gulpAt = -100;
  return {
    update(t) {
      for (const k of teeth) k.mesh.rotation.y = t * k.speed;
      void gulpAt;
    },
    /** Something was destroyed at `pos`: in the throat, it was eaten. */
    destroyed(pos, sound) {
      const [x, y, z] = pos;
      if (Math.hypot(x - PX, z - PZ) > PR + 1 || y > 4) return;
      gulp.value = T.value;
      gulpAt = T.value;
      sound?.play?.("blast", { pos: [PX, 0, PZ], rate: 0.42, vol: 30, why: "the gullet feeds" });
    },
  };
}

// ---------------------------------------------------------------------------------------
// A frozen lake ("frozen": Cold Storage)
// ---------------------------------------------------------------------------------------

/** The lake's water under the ice, lit by what comes through it. */
const WATER = lin("#14506a");

/** Flat facets in the level's light, fading into the lake's water with depth below the ice. */
function underwaterMaterial() {
  const m = new THREE.MeshBasicNodeMaterial();
  const alb = attribute("aColor", "vec3"), em = attribute("aEmit", "vec3");
  const lit = alb.mul(lightSum(normalWorld)).add(em);
  const under = smoothstep(0.1, -0.4, positionWorld.y); // below the ice, the light is blue and dim
  const depth = clamp(positionWorld.y.negate().div(26), 0, 1);
  const water = vec3(...WATER);
  m.colorNode = mix(lit, mix(lit.mul(vec3(0.55, 0.75, 0.9)), water, depth.mul(0.8)), under);
  m.fog = false; // under the ice the water is the haze (the level's would tint it like the air)
  return m;
}

/**
 * The lake under the ice, its submarine (the mover "sub": the level's boxes give way to a
 * low-poly hull with a sail, planes, masts, a rudder and a screw, rimed with frost, snow on
 * the deck and icicles under every edge, and hatches that open aft of the sail when it is
 * up), broken floes heaped round the lead it comes up through, and far off, snowy
 * mountains and icebergs locked in the ice.
 */
/**
 * A ring of mountains round (cx, cz) in the writer `w`: a smooth-shaded height field from
 * r0 to r1 whose ridge line (at ridgeR, wandering by `wob`) rises to peaks between h0 and h1,
 * with ridged noise for gullies and spurs. `low(t)` (0..1, by bearing t in radians) can
 * lower it somewhere, `sharp` makes the peaks pointier. `col`, `kind`: what it's made of.
 */
export function ridgeRing(w, cx, cz, { r0, r1, ridgeR, wob: rw, h0, h1, seed, segs, steps, col, kind, low = () => 1, sharp = 1.5 }) {
  const P = [], idx = [];
  const ridged = (x, z) => {
    let sum = 0, amp = 1, f = 0.016, norm = 0;
    for (let o = 0; o < 4; o++) { sum += amp * (1 - Math.abs(vnoise(x * f + seed * 7.1, z * f - seed * 3.3) * 2 - 1)); norm += amp; amp *= 0.5; f *= 2.1; }
    return sum / norm;
  };
  for (let j = 0; j <= steps; j++) {
    const r = r0 + ((r1 - r0) * j) / steps;
    for (let i = 0; i < segs; i++) {
      const t = (i / segs) * Math.PI * 2;
      const rr = ridgeR + rw * (0.6 * Math.sin(t * 3 + seed) + 0.4 * Math.sin(t * 7 + seed * 2.3));
      const peak = low(t) * (h0 + (h1 - h0) * (0.5 + 0.3 * Math.sin(t * 5 + seed * 1.7) + 0.2 * Math.sin(t * 11 + seed * 0.4)));
      const dr = r - rr, wdt = dr < 0 ? 42 : 70;
      const x = cx + Math.cos(t) * r, z = cz + Math.sin(t) * r;
      const env = Math.exp(-((dr / wdt) ** 2));
      const y = j === 0 ? -3 : j === steps ? -8 : -3 + env * peak * (0.3 + 0.95 * ridged(x, z) ** sharp);
      P.push(V3(x, y, z));
    }
  }
  for (let j = 0; j < steps; j++) for (let i = 0; i < segs; i++) {
    const a = j * segs + i, b = j * segs + ((i + 1) % segs), c = (j + 1) * segs + i, d = (j + 1) * segs + ((i + 1) % segs);
    idx.push(a, c, b, b, c, d);
  }
  // Faces toward the middle: flip the winding if the first triangle looks away.
  const e1 = V3().subVectors(P[idx[1]], P[idx[0]]), e2 = V3().subVectors(P[idx[2]], P[idx[0]]);
  if (e1.cross(e2).y < 0) for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
  w.mesh(P, idx, { col, kind });
}

/**
 * Synthwave's world beyond the walls: dark mountains with a grid of neon draped over them
 * all the way round, lower where the sun sets so it sits in a notch; a city's skyline the
 * other way, towers of lit windows with neon strips round their roofs and a light on each
 * of the tallest masts; and a farther range behind, paler in the haze. Nothing flashes.
 */
function synth({ w, glows, extent }) {
  // Round play (extent.js), bigger for a bigger level: drawn for Synthwave's, about 77 m.
  const cx = extent.cx, cz = extent.cz, S = sceneryScale(extent, 80);
  const sun = look.dir[0]?.toward ?? V3(1, 0, 0);
  const sunT = Math.atan2(sun.z, sun.x);
  const off = (t, c) => { const d = Math.abs(((t - c + Math.PI * 3) % (Math.PI * 2)) - Math.PI); return d; };
  // A notch where the sun is: the near range sinks to a third there.
  const notch = (t) => 1 - 0.68 * Math.exp(-((off(t, sunT) / 0.42) ** 2));
  ridgeRing(w, cx, cz, { r0: 150 * S, r1: 330 * S, ridgeR: 215 * S, wob: 22, h0: 34, h1: 78, seed: 4, segs: 120, steps: 14, col: lin("#ff3ad0"), kind: KIND.neon, low: notch, sharp: 2.2 });
  ridgeRing(w, cx, cz, { r0: 300 * S, r1: 560 * S, ridgeR: 420 * S, wob: 36, h0: 70, h1: 130, seed: 6, segs: 96, steps: 12, col: lin("#9a4dff"), kind: KIND.neon, low: (t) => 1 - 0.45 * Math.exp(-((off(t, sunT) / 0.3) ** 2)), sharp: 2 });

  // The city: across the yard from the sun, towers between 105 and 175 m out.
  const R = (n) => { const v = Math.sin(n * 91.7 + 13.1) * 43758.5453; return v - Math.floor(v); };
  const body = lin("#1c1640"), PINK = [1.0, 0.25, 0.8], CYAN = [0.25, 0.9, 1.0];
  const towers = [];
  for (let n = 0; n < 46; n++) {
    const t = sunT + Math.PI + (R(n) - 0.5) * 2.3;
    const r = (105 + R(n + 100) * 70) * S;
    const wd = 7 + R(n + 200) * 12, dp = 7 + R(n + 300) * 12;
    const h = (16 + R(n + 400) ** 1.6 * 58) * (1 - 0.35 * Math.abs(R(n) - 0.5));
    const x = cx + Math.cos(t) * r, z = cz + Math.sin(t) * r, rot = -t + (R(n + 500) - 0.5) * 0.3;
    w.box(x, h / 2 - 1, z, wd, h, dp, rot, { col: body, kind: KIND.windows });
    // A neon strip round the roof, every other tower, pink or cyan.
    if (n % 2 === 0) {
      const c = n % 4 === 0 ? PINK : CYAN;
      w.box(x, h - 1.4, z, wd + 0.3, 0.5, dp + 0.3, rot, { col: [0, 0, 0], emit: c.map((v) => v * 1.6) });
    }
    towers.push({ x, z, h, wd, dp, rot });
  }
  // Masts on the three tallest, each with a steady light on top.
  towers.sort((a, b) => b.h - a.h);
  for (const tw of towers.slice(0, 3)) {
    const top = tw.h - 1 + 14;
    w.box(tw.x, tw.h - 1 + 7, tw.z, 0.8, 14, 0.8, tw.rot, { col: lin("#2a2350"), kind: KIND.steel });
    w.box(tw.x, top + 0.4, tw.z, 1.4, 0.8, 1.4, tw.rot, { col: [0, 0, 0], emit: [3, 0.4, 1.6] });
    glows.push({ at: V3(tw.x, top + 0.4, tw.z), size: 9, k: 0.35, c: [1.0, 0.3, 0.8] });
  }
}

function frozen({ w, scene, makeWriter, extent }) {
  // Round play (extent.js), bigger for a bigger level: drawn for Cold Storage's, about 71 m.
  const cx = extent.cx, cz = extent.cz, S = sceneryScale(extent, 75);
  // ----- the lake: dark water, lighter where light comes down through the broken ice -----
  const movers = [];
  scene.traverse((o) => { if (o.userData?.mover) movers.push(o); });
  const sub = movers.find((m) => m.userData.mover.name === "sub");
  const [sx, sz] = sub ? surfacePoint(sub.userData.mover) : [cx, cz]; // where it comes up
  {
    const g = new THREE.PlaneGeometry(1400 * S, 1400 * S);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicNodeMaterial();
    const d = length(positionWorld.xz.sub(vec2(sx, sz)));
    const shaft = smoothstep(26, 2, d).mul(noise(positionWorld.xz.mul(0.05).add(T.mul(0.01))).r.mul(0.6).add(0.6));
    m.colorNode = vec3(...WATER).mul(noise(positionWorld.xz.mul(0.013)).g.mul(0.5).add(0.55)).add(vec3(0.05, 0.16, 0.2).mul(shaft));
    m.fog = false;
    const lake = new THREE.Mesh(g, m);
    lake.position.set(cx, -22, cz);
    scene.add(lake);
  }

  const spin = [], lids = [];
  let dress = null;
  if (sub) {
    const spec = sub.userData.mover, hull = spec.boxes[0], sail = spec.boxes[1];
    for (const c of [...sub.children]) if (c.isMesh) c.visible = false; // the boxes give way to the hull
    // Everything drawn goes in one group that turns to face the way the sub goes (its
    // bow is -x); it comes into the lead bow first, lined up with its boxes.
    dress = new THREE.Group();
    sub.add(dress);
    const hw = makeWriter();
    const L = hull.w / 2, R = Math.min(hull.h, hull.d) / 2, cy = (hull.y ?? 0) + hull.h / 2;
    const ry = hull.h / 2, rz = hull.d / 2;
    const dark = lin("#2b343b"), rime = lin("#8ea6b6"), snow = lin("#eef5fa"), red = lin("#6e2420"), ice = lin("#cfe9f6");
    // Stations along the hull, bow (-x) to stern: [x, how much of the full section].
    const st = [[-1, 0.1], [-0.94, 0.48], [-0.84, 0.78], [-0.71, 0.95], [-0.56, 1], [0.55, 1], [0.71, 0.88], [0.85, 0.62], [0.96, 0.32], [1, 0.12]];
    const ring = (i) => {
      const [fx, k] = st[i];
      return Array.from({ length: 8 }, (_, j) => {
        const a = ((j + 0.5) * Math.PI) / 4; // from the top, round toward +z
        return V3(fx * L, cy + Math.cos(a) * ry * k, Math.sin(a) * rz * k);
      });
    };
    // Each facet's colour by where it faces: snow on top, rime on the shoulders, red below.
    const facetCol = (j, i) => {
      const c = j === 7 ? 0 : j + 1; // the facet centred on (c x 45 degrees) from the top
      if (c === 0) return snow;
      if (c === 1 || c === 7) return wob(i, c) > -0.2 ? rime : snow;
      if (c === 2 || c === 6) return wob(i, c + 9) > 0.55 ? rime : dark;
      return red;
    };
    for (let i = 0; i < st.length - 1; i++) {
      const a = ring(i), b = ring(i + 1), mid = V3(((st[i][0] + st[i + 1][0]) / 2) * L, cy, 0);
      for (let j = 0; j < 8; j++) hw.quad(a[j], a[(j + 1) % 8], b[(j + 1) % 8], b[j], mid, { col: facetCol(j, i) });
    }
    for (const [i, tip] of [[0, -L - 0.25], [st.length - 1, L + 0.2]]) {
      const r = ring(i), p = V3(tip, cy, 0), m2 = V3(tip * 0.9, cy, 0);
      for (let j = 0; j < 8; j++) hw.tri(r[j], r[(j + 1) % 8], p, V3(tip < 0 ? tip + 2 : tip - 2, cy, 0), { col: j >= 2 && j <= 4 ? red : dark });
      void m2;
    }
    // The casing along the deck, snow lying on it.
    const top = (hull.y ?? 0) + hull.h;
    hw.box(-0.04 * L, top - 0.1, 0, L * 1.55, 0.2, 1.7, 0, { col: (p) => (p.y > top - 0.05 ? snow : dark) });
    // Icicles along the shoulders, where the hull comes out of the ice when it is up.
    const shoulder = cy + Math.cos((3 * Math.PI) / 8) * ry;
    for (let n = 0; n < 26; n++) {
      const x = (-0.62 + (1.22 * n) / 25) * L, side = n % 2 ? 1 : -1, z = side * Math.sin((3 * Math.PI) / 8) * rz;
      const len = 0.35 + 0.45 * (wob(n, 3) + 1);
      hw.frustum(x + 0.2 * wob(n, 5), z, shoulder + 0.05, shoulder - len, 0.09 + 0.04 * wob(n, 7), 0.0, 4, n, { col: ice, emit: scaled(ice, 0.15) }, false);
    }
    // The sail: a teardrop in plan, tapering a little, its top under snow.
    if (sail) {
      const sxc = sail.x, sy0 = top - 0.3, sy1 = (sail.y ?? top) + sail.h, hl = sail.w / 2, hd = sail.d / 2;
      const prof = [[-1, 0], [-0.76, 0.8], [-0.27, 1], [0.44, 0.92], [1, 0.3], [1, -0.3], [0.44, -0.92], [-0.27, -1], [-0.76, -0.8]];
      const lo = prof.map(([u, v]) => V3(sxc + u * hl, sy0, v * hd));
      const hi = prof.map(([u, v]) => V3(sxc + 0.15 + u * hl * 0.9, sy1, v * hd * 0.9));
      const smid = V3(sxc, (sy0 + sy1) / 2, 0);
      for (let j = 0; j < prof.length; j++) {
        const k = (j + 1) % prof.length;
        hw.quad(lo[j], lo[k], hi[k], hi[j], smid, { col: (p) => (p.y > sy1 - 0.6 ? rime : wob(j, 21) > 0.5 && p.y > sy1 - 1.5 ? rime : dark) });
      }
      for (let j = 1; j < prof.length - 1; j++) hw.tri(hi[0], hi[j], hi[j + 1], V3(sxc, sy1 - 1, 0), { col: snow });
      // Icicles from the sail's top lip.
      for (let n = 0; n < 9; n++) { const p = hi[n]; hw.frustum(p.x * 0.97 + sxc * 0.03, p.z * 0.95, sy1 - 0.05, sy1 - 0.4 - 0.4 * (wob(n, 23) + 1), 0.07, 0, 4, n, { col: ice, emit: scaled(ice, 0.15) }, false); }
      // Planes off the sail, snow on them, icicles under.
      const py = sy0 + (sy1 - sy0) * 0.62;
      for (const side of [-1, 1]) {
        hw.box(sxc - hl * 0.3, py, side * (hd + 0.8), hl * 0.75, 0.16, 1.7, 0, { col: (p) => (p.y > py ? snow : dark) });
        for (let n = 0; n < 4; n++) hw.frustum(sxc - hl * 0.6 + n * 0.45, side * (hd + 0.25 + n * 0.42), py - 0.08, py - 0.45 - 0.3 * (wob(n, side + 30) + 1), 0.06, 0, 4, n, { col: ice, emit: scaled(ice, 0.15) }, false);
      }
      // Masts: a periscope, a mast with a box on it, a snorkel.
      hw.beam(V3(sxc - hl * 0.35, sy1, 0), V3(sxc - hl * 0.35, sy1 + 1.5, 0), 0.18, { col: dark });
      hw.beam(V3(sxc + 0.1, sy1, 0.25), V3(sxc + 0.1, sy1 + 1.1, 0.25), 0.26, { col: dark });
      hw.box(sxc + 0.1, sy1 + 1.2, 0.25, 0.6, 0.22, 0.3, 0, { col: (p) => (p.y > sy1 + 1.25 ? snow : dark) });
      hw.beam(V3(sxc + hl * 0.55, sy1, -0.2), V3(sxc + hl * 0.55, sy1 + 0.8, -0.2), 0.3, { col: dark });
    }
    // The rudder and the stern planes, and the screw behind them.
    hw.box(L * 0.9, top + 0.75, 0, 1.4, 1.6, 0.14, 0, { col: (p) => (p.y > top + 1.5 ? snow : dark) });
    hw.box(L * 0.9, cy - ry - 0.5, 0, 1.4, 1.4, 0.14, 0, { col: red });
    hw.box(L * 0.9, cy, 0, 1.3, 0.14, hull.d + 0.6, 0, { col: (p) => (p.y > cy ? rime : dark) });
    const hm = new THREE.Mesh(hw.build(), underwaterMaterial());
    hm.castShadow = true;
    dress.add(hm);
    {
      const pw = makeWriter();
      for (let n = 0; n < 5; n++) {
        const a = (n * Math.PI * 2) / 5, c = Math.cos(a), sn = Math.sin(a);
        const r0 = 0.25, r1 = 1.3;
        pw.quad(V3(0, c * r0 - sn * 0.2, sn * r0 + c * 0.2), V3(0, c * r1 - sn * 0.28, sn * r1 + c * 0.28), V3(0.12, c * r1 + sn * 0.28, sn * r1 - c * 0.28), V3(0.12, c * r0 + sn * 0.2, sn * r0 - c * 0.2), V3(-1, 0, 0), { col: lin("#6b5a3a") });
        pw.quad(V3(0, c * r0 - sn * 0.2, sn * r0 + c * 0.2), V3(0, c * r1 - sn * 0.28, sn * r1 + c * 0.28), V3(0.12, c * r1 + sn * 0.28, sn * r1 - c * 0.28), V3(0.12, c * r0 + sn * 0.2, sn * r0 - c * 0.2), V3(1, 0, 0), { col: lin("#6b5a3a") });
      }
      pw.frustum(0, 0, -0.3, 0.3, 0.3, 0.12, 6, 0, { col: dark });
      const prop = new THREE.Mesh(pw.build(), underwaterMaterial());
      const pivot = new THREE.Group();
      pivot.position.set(L + 0.35, cy, 0);
      prop.rotation.z = Math.PI / 2; // the frustum's axis along x
      pivot.add(prop);
      dress.add(pivot);
      spin.push(pivot);
    }
    // The battery's hatches, aft of the sail where the barrage rides: lids hinged on one
    // side that swing open while the sub is up.
    const br = (look.barrages ?? []).find((b) => b.ride === "sub");
    const hx = br ? br.x - spec.x : L * 0.45, along = br ? ((br.angle ?? 0) % 180 === 90 ? [1, 0] : [0, 1]) : [1, 0];
    const holes = makeWriter(), lidW = makeWriter();
    for (let n = 0; n < 4; n++) {
      const off = n - 1.5, x = hx + along[0] * off, z = along[1] * off;
      holes.quad(V3(x - 0.35, top + 0.01, z - 0.35), V3(x + 0.35, top + 0.01, z - 0.35), V3(x + 0.35, top + 0.01, z + 0.35), V3(x - 0.35, top + 0.01, z + 0.35), V3(x, top - 1, z), { col: lin("#07090b") });
    }
    lidW.box(0, 0.05, -0.38, 0.8, 0.1, 0.78, 0, { col: (p) => (p.y > 0.08 ? snow : dark) });
    const lidGeo = lidW.build(), lidMat = underwaterMaterial();
    dress.add(new THREE.Mesh(holes.build(), underwaterMaterial()));
    for (let n = 0; n < 4; n++) {
      const off = n - 1.5, pivot = new THREE.Group();
      pivot.position.set(hx + along[0] * off, top + 0.01, along[1] * off + 0.39);
      pivot.add(new THREE.Mesh(lidGeo, lidMat));
      dress.add(pivot);
      lids.push(pivot);
    }
  }

  // ----- broken floes heaped round the lead the sub comes up through -----
  if (sub) {
    const spec = sub.userData.mover, hull = spec.boxes[0];
    const [ux, uz] = surfacePoint(spec);
    const fw = makeWriter();
    const hx = hull.w / 2 + 0.6, hz = hull.d / 2 + 0.6;
    const top = lin("#f2faff"), side = lin("#5eaed6");
    const e = new THREE.Euler(), q = new THREE.Vector3();
    const slab = (x, z, w2, d2, t, yaw, tilt, lift) => {
      e.set(tilt, yaw, 0, "YXZ");
      const P = (u, v, y) => q.set(u, y, v).applyEuler(e).clone().add(V3(x, lift, z));
      const c = V3(x, lift, z);
      const t0 = [P(-w2, -d2, t), P(w2, -d2, t), P(w2, d2, t), P(-w2, d2, t)], b0 = [P(-w2, -d2, -t), P(w2, -d2, -t), P(w2, d2, -t), P(-w2, d2, -t)];
      fw.quad(t0[0], t0[1], t0[2], t0[3], c.clone().addScaledVector(t0[0].clone().sub(b0[0]).normalize(), -1), { col: top, emit: scaled(top, 0.08) });
      for (let k = 0; k < 4; k++) fw.quad(b0[k], b0[(k + 1) % 4], t0[(k + 1) % 4], t0[k], c, { col: side, emit: scaled(side, 0.3) });
    };
    for (let n = 0; n < 46; n++) {
      // Round the lead's edge: a place on its rim, then out from it.
      const u = n / 46, perim = 2 * (hx + hz);
      let px, pz, ox, oz, s = u * 2 * perim;
      if (s < 2 * hx) { px = -hx + s; pz = hz; ox = 0; oz = 1; }
      else if ((s -= 2 * hx) < 2 * hz) { px = hx; pz = hz - s; ox = 1; oz = 0; }
      else if ((s -= 2 * hz) < 2 * hx) { px = hx - s; pz = -hz; ox = 0; oz = -1; }
      else { s -= 2 * hx; px = -hx; pz = -hz + s; ox = -1; oz = 0; }
      const out = 0.4 + 2.6 * (wob(n, 51) * 0.5 + 0.5) ** 2;
      const x = ux + px + ox * out + 0.4 * wob(n, 53), z = uz + pz + oz * out + 0.4 * wob(n, 55);
      const w2 = 0.5 + 0.7 * (wob(n, 57) * 0.5 + 0.5), d2 = 0.4 + 0.6 * (wob(n, 59) * 0.5 + 0.5);
      const near = out < 1.4;
      const tilt = near ? 0.35 + 0.4 * (wob(n, 61) * 0.5 + 0.5) : 0.05 * wob(n, 63);
      // A tilted slab leans away from the lead (its near edge pushed up by the hull).
      const yaw = Math.atan2(ox, oz) + 0.3 * wob(n, 65);
      slab(x, z, w2, d2, 0.12 + 0.06 * wob(n, 67), yaw, -tilt, near ? Math.sin(tilt) * d2 * 0.6 : 0.04);
    }
    const fm = new THREE.Mesh(fw.build(), facetMaterial());
    fm.castShadow = fm.receiveShadow = true;
    scene.add(fm);
  }

  // ----- far off: a ring of snowy mountains, and icebergs locked in the lake -----
  // Two unbroken ranges all the way round (no gap for the lake to run out to the horizon): a
  // nearer one and a higher one behind it, each a smooth-shaded height field whose ridge line
  // wanders in and out and rises to peaks, with ridged noise for gullies and spurs. Snow lies
  // where the slope holds it and everywhere high up, bare rock on the steep faces (surface.js,
  // "snowrock"); the air (aerial) puts the far range in a paler layer behind the near one.
  const berg = lin("#e4f4fb"), bergSide = lin("#8fc4de");
  ridgeRing(w, cx, cz, { r0: 190 * S, r1: 420 * S, ridgeR: 285 * S, wob: 28, h0: 48, h1: 105, seed: 1, segs: 160, steps: 22, col: lin("#3a475a"), kind: KIND.snowrock });
  ridgeRing(w, cx, cz, { r0: 380 * S, r1: 640 * S, ridgeR: 500 * S, wob: 40, h0: 95, h1: 175, seed: 2, segs: 128, steps: 16, col: lin("#435066"), kind: KIND.snowrock });
  for (let n = 0; n < 9; n++) {
    const a = (n / 9) * Math.PI * 2 + 0.5 + 0.2 * wob(n, 81), r = (95 + 55 * (wob(n, 83) * 0.5 + 0.5)) * S;
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    const h = 5 + 11 * (wob(n, 85) * 0.5 + 0.5), r0 = 8 + 10 * (wob(n, 87) * 0.5 + 0.5), r1 = r0 * (0.7 + 0.15 * wob(n, 89));
    w.frustum(x, z, -1, h, r0, r1, 5 + (n % 2), n * 1.7, { col: (p) => (p.y > h - 0.6 ? berg : bergSide), emit: scaled(berg, 0.08) });
    // A broken step on its top.
    w.frustum(x + r1 * 0.3, z - r1 * 0.2, h - 0.2, h + 2 + 3 * (wob(n, 95) * 0.5 + 0.5), r1 * 0.5, r1 * 0.35, 5, n * 2.3, { col: (p) => (p.y > h + 1.5 ? berg : bergSide), emit: scaled(berg, 0.08) });
  }

  let last = null, lastT = null, yaw = 0;
  return {
    update(t) {
      if (!sub) return;
      const p = sub.position, spec = sub.userData.mover;
      const upY = (spec.path ?? []).reduce((m, q) => Math.max(m, q[1]), -Infinity);
      const open = Math.max(0, Math.min(1, (p.y - ((Number.isFinite(upY) ? upY : 0) - 1.6)) / 1.3));
      for (const l of lids) l.rotation.x = open * 1.95;
      const dt = lastT === null ? 0 : Math.max(0, Math.min(0.1, t - lastT));
      const dx = last ? p.x - last.x : 0, dy = last ? p.y - last.y : 0, dz = last ? p.z - last.z : 0;
      // Under way, it turns to face where it goes; its screw turns with how fast it goes.
      if (dt > 0 && Math.hypot(dx, dz) > 0.2 * dt) {
        const want = Math.atan2(dz, -dx);
        let d = want - yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        yaw += Math.sign(d) * Math.min(Math.abs(d), 0.9 * dt);
      }
      if (dress) dress.rotation.y = yaw;
      SUB_AT.value.set(p.x, p.z, yaw, p.y);
      const speed = dt > 0 ? Math.hypot(dx, dy, dz) / dt : 0;
      for (const s of spin) s.rotation.x += 0.004 + Math.min(0.25, speed * 0.04);
      last = p.clone(); lastT = t;
    },
  };
}
