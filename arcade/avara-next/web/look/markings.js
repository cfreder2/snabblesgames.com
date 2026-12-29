// Paint on the ground, from the level's own objects: what makes an arena read as built and
// run rather than as boxes on a floor. All of it render-only, one mesh, worked out in the
// shader (no textures):
//   - each spawn's pad: a square outline with corner ticks, its number stencilled across the
//     back, and an arrow pointing the way it faces (or, in a mode with an objective, toward
//     the nearest one), in the team's colour where the spawn has a team;
//   - each pickup's ring, with a cross in it;
//   - a team's zone round its flag or goal: a wash of the team's colour inside a border of
//     diagonal stripes;
//   - a demolition site's letter, large, in the middle of its yellow band (main.js draws
//     the band).
// It sits on whatever the object stands on (the level's solids or the floor), lit by the
// level's lights, and stays matt and quiet so walkers, shots and pickups keep the eye.
import * as THREE from "three/webgpu";
import { attribute, float, vec2, vec3, abs, max, min, step, smoothstep, fract, floor as tslFloor, length, fwidth, positionWorld, cameraPosition } from "three/tsl";
import { look, lampSum } from "./shared.js";

/** The teams' paint: the walkers' glow colours (walker.js TEAMS), so a zone matches its team. */
const TEAM_PAINT = { 1: "#5fb4ff", 2: "#ff6a4d" };
/** Paint with no team: a warm off-white. */
const NEUTRAL = "#efe6cf";
/** How strongly the paint covers what is under it. */
const PAINT = 0.62;
/** The seven-segment masks of 0-9, then A and b (bits a b c d e f g = 1 2 4 8 16 32 64). */
const GLYPHS = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111, 119, 124];
const KIND = { pad: 0, ring: 1, zone: 2, letter: 3 };

/** A seven-segment glyph `g` (a float node) in a cell, p 0..1 across and up it, softened by `aa`. */
function glyph(p, g, aa) {
  let mask = float(0);
  GLYPHS.forEach((m, i) => { mask = mask.add(step(i - 0.5, g).mul(step(g, i + 0.5)).mul(m)); });
  const bit = (k) => fract(tslFloor(mask.div(2 ** k)).mul(0.5)).mul(2);
  const t = 0.17, x = p.x, y = p.y;
  const edge = (a, b, q) => smoothstep(float(a).sub(aa), float(a).add(aa), q).mul(float(1).sub(smoothstep(float(b).sub(aa), float(b).add(aa), q)));
  const box = (x0, x1, y0, y1) => edge(x0, x1, x).mul(edge(y0, y1, y));
  const hor = (yc) => box(0.14, 0.86, yc - t / 2, yc + t / 2);
  const ver = (xc, y0, y1) => box(xc - t / 2, xc + t / 2, y0, y1);
  return max(max(max(hor(1 - t / 2).mul(bit(0)), ver(1 - t / 2, 0.54, 0.93).mul(bit(1))), max(ver(1 - t / 2, 0.07, 0.46).mul(bit(2)), hor(t / 2).mul(bit(3)))),
    max(max(ver(t / 2, 0.07, 0.46).mul(bit(4)), ver(t / 2, 0.54, 0.93).mul(bit(5))), hor(0.5).mul(bit(6))));
}

/**
 * Builds the paint into `group`. `lv` the level, `ground(x, z, top, reach)` the height of
 * what stands under a point (level.js groundFn over the level's own solids). Returns the
 * mesh, or null when there is nothing to paint.
 */
export function buildMarkings(group, lv, ground) {
  const objs = Array.isArray(lv.objects) ? lv.objects : [];
  const decals = []; // { x, y, z, yaw, size, kind, col, g0, g1 }
  const under = (o) => {
    if (o.ride) return null; // carried by a mover: no paint under it
    const y0 = Number(o.y) || 0;
    const h = ground(o.x, o.z, y0 + 0.6, 4);
    return h === null ? null : h;
  };
  // What a spawn's arrow points at in a mode with an objective: flags, goals, sites, the hill.
  const goals = objs.filter((o) => ["flag", "goal", "site", "hill"].includes(o.type) && Number.isFinite(o.x) && Number.isFinite(o.z));
  const spawns = objs.filter((o) => o.type === "spawn" && Number.isFinite(o.x) && Number.isFinite(o.z));
  spawns.forEach((o, i) => {
    const y = under(o);
    if (y === null) return;
    let yaw = ((Number(o.angle) || 0) * Math.PI) / 180;
    // Teamed spawns point at the other team's flag or goal; others the way they face.
    if (o.team && goals.length) {
      const theirs = goals.filter((g) => g.team && g.team !== o.team);
      const pick = (theirs.length ? theirs : goals).reduce((a, b) => (Math.hypot(b.x - o.x, b.z - o.z) < Math.hypot(a.x - o.x, a.z - o.z) ? b : a));
      yaw = Math.atan2(pick.x - o.x, pick.z - o.z);
    }
    const n = (i % 99) + 1;
    decals.push({ x: o.x, y, z: o.z, yaw, size: 1.5, kind: KIND.pad, col: TEAM_PAINT[o.team] ?? NEUTRAL, g0: Math.floor(n / 10), g1: n % 10 });
  });
  for (const o of objs) {
    if (o.type !== "goody" || !Number.isFinite(o.x) || !Number.isFinite(o.z)) continue;
    const y = under(o);
    if (y === null) continue;
    decals.push({ x: o.x, y, z: o.z, yaw: 0, size: 1.25, kind: KIND.ring, col: NEUTRAL, g0: 0, g1: 0 });
  }
  // Team zones round each team's flag (or its goal where there is no flag).
  for (const t of [1, 2]) {
    const home = objs.find((o) => o.type === "flag" && o.team === t) ?? objs.find((o) => o.type === "goal" && o.team === t);
    if (!home) continue;
    const y = under(home);
    if (y === null) continue;
    decals.push({ x: home.x, y, z: home.z, yaw: 0, size: Math.max(6, (Number(home.r) || 4) + 3.5), kind: KIND.zone, col: TEAM_PAINT[t], g0: 0, g1: 0 });
  }
  // A demolition site's letter (A or B: the first letter of its name), 3 m tall.
  for (const o of objs) {
    if (o.type !== "site" || typeof o.name !== "string") continue;
    const ch = o.name.trim()[0]?.toUpperCase();
    const g = ch === "A" ? 10 : ch === "B" ? 11 : /\d/.test(ch ?? "") ? Number(ch) : -1;
    if (g < 0) continue;
    const y = under(o);
    if (y === null) continue;
    decals.push({ x: o.x, y, z: o.z, yaw: Math.PI, size: 1.8, kind: KIND.letter, col: "#f2c53d", g0: g, g1: 0 });
  }
  if (!decals.length) return null;

  const pos = [], loc = [], par = [], col = [];
  for (const d of decals) {
    const c = new THREE.Color(d.col), cs = Math.cos(d.yaw), sn = Math.sin(d.yaw), s = d.size, y = d.y + 0.018;
    // Local y forward (the way the arrow points: (sin yaw, cos yaw) in xz), local x to the
    // right of someone facing that way ((-cos yaw, sin yaw)), so the numbers read the right
    // way round from behind the pad.
    const corner = (lx, ly) => [d.x - lx * cs + ly * sn, y, d.z + lx * sn + ly * cs];
    const quad = [[-s, -s], [s, -s], [s, s], [-s, -s], [s, s], [-s, s]];
    for (const [lx, ly] of quad) {
      pos.push(...corner(lx, ly));
      loc.push(lx, ly);
      par.push(d.kind, s, d.g0, d.g1);
      col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aLoc", new THREE.Float32BufferAttribute(loc, 2));
  g.setAttribute("aPar", new THREE.Float32BufferAttribute(par, 4));
  g.setAttribute("aCol", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  // Wind each triangle to face up.
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const ax = p.getX(i + 1) - p.getX(i), az = p.getZ(i + 1) - p.getZ(i), bx = p.getX(i + 2) - p.getX(i), bz = p.getZ(i + 2) - p.getZ(i);
    if (az * bx - ax * bz < 0) {
      for (const a of [p, g.attributes.aLoc, g.attributes.aPar, g.attributes.aCol]) {
        const k = a.itemSize, arr = a.array, t = arr.slice((i + 1) * k, (i + 2) * k);
        arr.copyWithin((i + 1) * k, (i + 2) * k, (i + 3) * k);
        arr.set(t, (i + 2) * k);
      }
    }
  }
  g.computeBoundingSphere();

  const m = new THREE.MeshLambertNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  m.setupEnvironment = () => null;
  const lp = attribute("aLoc", "vec2"), pr = attribute("aPar", "vec4"), tint = attribute("aCol", "vec3");
  const kind = pr.x, s = pr.y;
  const isK = (k) => step(k - 0.5, kind).mul(step(kind, k + 0.5));
  const fw = max(fwidth(lp.x), fwidth(lp.y)).max(1e-4);
  const ln = (d, w) => float(1).sub(smoothstep(max(float(w), fw.mul(0.8)), max(float(w), fw.mul(0.8)).add(fw), d)); // at least about a pixel
  const ax = abs(lp.x), ay = abs(lp.y), box = max(ax, ay);
  // The pad: an outline, ticks at its corners, an arrow forward, two digits at the back.
  const outline = ln(abs(box.sub(s.sub(0.08))), 0.05);
  const ticks = ln(abs(box.sub(s.add(0.18))), 0.05).mul(step(s.sub(0.15), min(ax, ay)));
  const fy = lp.y.sub(0.15).add(ax.mul(0.9));
  const arrow = step(0, fy).mul(step(fy, 0.32)).mul(step(ax, 0.62)).add(step(ax, 0.13).mul(step(-0.25, lp.y)).mul(step(lp.y, 0.2)));
  const dh = float(0.62), dw = dh.mul(0.6), aa = fw.div(dh).mul(0.8).max(0.01);
  const dy = lp.y.add(s).sub(0.28).div(dh);
  const c0 = lp.x.add(dw).add(0.05).div(dw), c1 = lp.x.sub(0.05).div(dw);
  const inC = (c) => step(0, c).mul(step(c, 1));
  const digits = max(glyph(vec2(c0, dy), pr.z, aa).mul(inC(c0)), glyph(vec2(c1, dy), pr.w, aa).mul(inC(c1))).mul(step(0, dy)).mul(step(dy, 1));
  const pad = max(max(outline, ticks), max(arrow.min(1), digits));
  // The pickup's ring, and a cross in it.
  const r = length(lp);
  const ring = ln(abs(r.sub(s.sub(0.12))), 0.06).add(ln(abs(r.sub(s.sub(0.32))), 0.025).mul(0.6));
  const cross = step(min(ax, ay), 0.07).mul(step(max(ax, ay), 0.45));
  const pick = max(ring.min(1), cross);
  // A team's zone: a wash inside a border of diagonal stripes.
  const border = step(s.sub(0.9), box).mul(step(box, s));
  const stripes = step(0.5, fract(lp.x.add(lp.y).div(1.1)));
  const zoneEdge = ln(abs(box.sub(s)), 0.05).add(ln(abs(box.sub(s.sub(0.9))), 0.04));
  const zone = max(border.mul(stripes).mul(0.85), max(zoneEdge.min(1), step(box, s).mul(0.2)));
  // A site's letter, its glyph 3 m tall.
  const lh = s.mul(1.7), lw = lh.mul(0.6);
  const lc = vec2(lp.x.add(lw.mul(0.5)).div(lw), lp.y.add(lh.mul(0.5)).div(lh));
  const letter = glyph(lc, pr.z, fw.div(lh).mul(0.8).max(0.004)).mul(inC(lc.x)).mul(inC(lc.y));
  const mask = pad.mul(isK(KIND.pad)).add(pick.mul(isK(KIND.ring))).add(zone.mul(isK(KIND.zone))).add(letter.mul(isK(KIND.letter)));
  // Far off, paint thins out a little (it shouldn't shimmer or out-shout what is on it).
  const far = smoothstep(140, 50, length(positionWorld.sub(cameraPosition))).mul(0.5).add(0.5);
  m.colorNode = tint;
  m.opacityNode = mask.clamp(0, 1).mul(PAINT).mul(far);
  let glow = look.lamps.length ? tint.mul(lampSum(positionWorld, vec3(0, 1, 0))) : null;
  // On Synthwave's neon floor the paint is light, as everything there is.
  if (look.scenery === "synthwave") glow = (glow ?? vec3(0)).add(tint.mul(0.9));
  if (glow) m.emissiveNode = glow;
  const mesh = new THREE.Mesh(g, m);
  mesh.name = "markings";
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  mesh.layers.set(1); // paint on the floor: the floor's mirror skips it
  group.add(mesh);
  return mesh;
}
