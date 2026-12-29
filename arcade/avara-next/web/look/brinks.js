// What kills you, marked where you can see it. A level's kill zones ("kill": true) and
// hurting zones ("damage") are invisible volumes to the simulation; a player only learns
// of them by dying. So the renderer marks them from the level's own data:
//  - a brink: the top edge of a floor (a solid) where stepping off lands you in a kill zone
//    (Hexfall's sea, Octagon Pit's pit) carries a strip of hazard stripes, on the floor,
//    just inside the edge. A floor that can break (hp) carries its own strip, so the strip
//    goes with it; an edge a broken neighbour opens up is not marked.
//  - a big kill zone (a pit's bottom) is tinted, hatched in the warning red, at its top, so
//    looking down from a brink shows what's below is deadly; on a level whose scenery is the
//    sea, the sea already says so and isn't painted over.
//  - a small one (a vent) gets a hatched ring on its floor.
//  - a maw the scenery draws itself (the Gullet's throat: a living mouth that glows from
//    inside, its sand pouring in) is left to it: a flat hatched disc over it hid the mouth.
// Nothing here changes play: it reads the level, as the simulation does.
import * as THREE from "three/webgpu";
import { attribute, float, fract, smoothstep, step, abs, max, min, mix, vec3, sin, length, positionLocal, positionWorld, cameraPosition } from "three/tsl";
import { T } from "./shared.js";
import { findBrinks, zoneOf, BIG } from "./brinkfind.js";

const AMBER = vec3(1.0, 0.72, 0.08), DARK = vec3(0.05, 0.04, 0.03), RED = vec3(1.0, 0.22, 0.06);

let stripeMat = null;
/** Hazard stripes: amber and near-black diagonals, brightest at the very edge, lit by themselves. */
function brinkMaterial() {
  if (stripeMat) return stripeMat;
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const a = attribute("aAt", "vec2");
  const band = step(0.5, fract(a.x.add(a.y).div(0.5)));
  const edge = float(1).sub(smoothstep(0.0, 0.08, a.y));
  // Far off, the stripes melt into their mix (no shimmer).
  const fine = smoothstep(60, 20, length(positionWorld.sub(cameraPosition)));
  const col = mix(mix(AMBER.mul(0.55), DARK, float(0.5)), mix(DARK, AMBER, band), fine);
  m.colorNode = mix(col, AMBER.mul(1.4), edge.mul(0.7));
  stripeMat = m;
  return m;
}

/** The strip's mesh for one set of quads. */
function stripMesh(b) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute("aAt", new THREE.Float32BufferAttribute(b.at, 2));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, brinkMaterial());
  mesh.name = "brink";
  mesh.receiveShadow = true;
  return mesh;
}

/** A zone's danger paint: hatched red, its rim brighter, breathing slowly. */
function zoneMaterial(round, w, d, big) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const p = positionLocal.xz;
  const edgeD = round ? float(w / 2).sub(length(p)) : min(float(w / 2).sub(abs(p.x)), float(d / 2).sub(abs(p.y)));
  const rim = float(1).sub(smoothstep(0.1, big ? 1.2 : 0.4, edgeD));
  const hatch = step(0.5, fract(p.x.add(p.y).div(big ? 3 : 0.8)));
  const breathe = sin(T.mul(2.2)).mul(0.15).add(0.85);
  m.colorNode = RED.mul(1.3);
  m.opacityNode = max(rim.mul(0.85), hatch.mul(big ? 0.13 : 0.35)).mul(breathe);
  return m;
}

/**
 * Marks `lv`'s kill zones in `group` (the level's), and its breakable floors' brinks on their
 * own meshes (`breakables`: solid index -> { mesh }). `seaScenery`: the level draws a deadly sea.
 * `maws`: round kill zones ({ x, z, r }) the scenery draws as a mouth, not painted over.
 */
export function buildDanger(group, lv, breakables, { seaScenery = false, maws = [] } = {}) {
  const shown = new THREE.Group();
  shown.name = "danger";
  const statics = { pos: [], at: [] };
  for (const b of findBrinks(lv)) {
    const own = breakables.get(b.si);
    if (own) { const m = stripMesh(b); own.mesh.add(m); continue; }
    statics.pos.push(...b.pos); statics.at.push(...b.at);
  }
  if (statics.pos.length) shown.add(stripMesh(statics));
  for (const o of lv.objects ?? []) {
    if (o.type !== "zone" || !(o.kill || o.damage > 0) || !((o.w > 0 && o.d > 0) || o.r > 0)) continue;
    const z = zoneOf(o), big = z.area > BIG;
    if (big && (seaScenery || !o.kill)) continue;
    if (z.round && o.kill && maws.some((m) => m.x === o.x && m.z === o.z && m.r === o.r)) continue;
    const w = z.round ? o.r * 2 : o.w, d = z.round ? o.r * 2 : o.d;
    const geo = z.round ? new THREE.CircleGeometry(o.r, 48) : new THREE.PlaneGeometry(w, d);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, zoneMaterial(z.round, w, d, big));
    // A pit is painted at its top (what you see looking down into it); a vent on its floor.
    mesh.position.set(o.x, big ? z.y + z.h + 0.02 : z.y + 0.03, o.z);
    mesh.renderOrder = 2;
    mesh.name = big ? "pit" : "hazard";
    shown.add(mesh);
  }
  if (shown.children.length) group.add(shown);
  return shown;
}
