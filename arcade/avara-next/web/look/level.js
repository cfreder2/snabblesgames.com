// Red Kiln's real geometry (levels/kiln.json) for the look test. Every solid, crate and
// mover keeps its box and its own colour from the level, as Avara draws them: one flat
// colour a box, shaded by the level's lights so the top and each side come out a
// different tone. The box is chamfered (its edges catch the light) and its faces carry
// faint panel seams; crates are framed and ribbed. A box too tall for any hull to jump
// onto carries a lit coping along its top (the level's "trim"). The static boxes are one
// mesh (one draw call per pass). The floor is the level's ground colour, in slabs; as wet
// as the level's "wet" says, with puddles, rain ripples and a planar mirror. The level's
// lamps throw their pools on the boxes and the floor alike.
import * as THREE from "three/webgpu";
import {
  attribute, float, mix, positionWorld, positionView, normalView, reflector, smoothstep, uniform, vec2, vec3, dot, clamp, abs, sin,
  floor as tslFloor, fract, step, max, min, cameraPosition, dFdx, dFdy, faceDirection, transformNormalToView, normalize, screenUV, length, round, normalWorld,
  uv, positionLocal,
} from "three/tsl";
import { T, HIGH, on, noise, hash21, hash22, useLevel, U, look, lampSum, sandColor, flashSum } from "./shared.js";
import { surfaceKey, boxSurface, buildProps, useLooks } from "./extras.js";
import { footprint, corners, inside, topAt, resolveMaterial } from "./materials.js";
import { synthGrid } from "./synthwave.js";
import { faceDetail, paintFace, rimLight, floorDetail, bakeContact, contactAt } from "./surface.js";
import { frozenFloor } from "./frozen.js";
import { buildDanger } from "./brinks.js";
import { buildMarkings } from "./markings.js";

/** A box whose top is this far above the floor is out of every hull's jump (the light hull's is 4.8 m): it gets the coping. */
const COPING_FROM = 5;
/** How wide the coping is (metres down the side and in from the edge of the top), and how brightly it glows by itself. */
const COPING_WIDE = 0.16, COPING_GLOW = 0.85;
/** The share of the floor's mirror that shows at "wet" 1: on damp ground, and in a puddle. */
const MIRROR_DAMP = 0.2, MIRROR_PUDDLE = 1.25;
/** The wet floor's sheen under the level's lights at "wet" 1 (a specular colour): damp ground, and a puddle. */
const SHEEN_DAMP = 0.06, SHEEN_PUDDLE = 0.2;
/** How much more of the ambient light wet ground gives back, at "wet" 1. */
const WET_FILL = 1.2;

// ----- chamfered boxes, written straight into one set of arrays -----
function geometryWriter() {
  const pos = [], nor = [], col = [], face = [], info = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  // Each shape's underside is drawn a millimetre or few up inside it, a different amount
  // shape to shape, so two decks whose undersides share a plane don't fight over it.
  let shapes = 0;
  const lift = () => 0.001 + ((shapes++ * 0.618034) % 1) * 0.004;
  function tri(p0, p1, p2, normal, c, f0, f1, f2, inf) {
    a.subVectors(p1, p0); b.subVectors(p2, p0); n.crossVectors(a, b);
    const flip = n.dot(normal) < 0;
    const ps = flip ? [p0, p2, p1] : [p0, p1, p2], fs = flip ? [f0, f2, f1] : [f0, f1, f2];
    for (let i = 0; i < 3; i++) {
      pos.push(ps[i].x, ps[i].y, ps[i].z);
      nor.push(normal.x, normal.y, normal.z);
      col.push(c.r, c.g, c.b);
      face.push(fs[i][0], fs[i][1], fs[i][2], fs[i][3]);
      info.push(inf[0], inf[1], inf[2], inf[3]);
    }
  }
  function quad(p0, p1, p2, p3, normal, c, f0, f1, f2, f3, inf) {
    tri(p0, p1, p2, normal, c, f0, f1, f2, inf);
    tri(p0, p2, p3, normal, c, f0, f2, f3, inf);
  }
  /**
   * A box with its top and upright edges chamfered. `o` is { x, y, z, w, h, d } with
   * (x, z) the centre and y the bottom. Face types: 0 side, 1 top, 2 top chamfer,
   * 3 upright chamfer, 4 underside.
   */
  function box(o, hex, kind, trim, hot) {
    const start = pos.length;
    const c = new THREE.Color(hex);
    const hw = o.w / 2, hd = o.d / 2, y0 = o.y, y1 = o.y + o.h;
    const ch = o.ch ? Math.min(o.ch, o.w * 0.2, o.d * 0.2, o.h * 0.2) : Math.min(0.07, o.w * 0.12, o.d * 0.12, o.h * 0.2);
    const V = (x, y, z) => new THREE.Vector3(o.x + x, y, o.z + z);
    const inf = (t) => [kind, t, trim, hot];
    // Four sides. Each has an outward normal (nx, nz) and a tangent running left to
    // right as you face it; u runs along the tangent, v up from the box's base.
    const sides = [
      { nx: 1, nz: 0, half: hw, span: hd }, { nx: -1, nz: 0, half: hw, span: hd },
      { nx: 0, nz: 1, half: hd, span: hw }, { nx: 0, nz: -1, half: hd, span: hw },
    ];
    for (const s of sides) {
      const tx = -s.nz, tz = s.nx; // tangent
      const W = s.span * 2, H = o.h;
      const P = (along, y, out) => V(s.nx * (s.half - out) + tx * along, y, s.nz * (s.half - out) + tz * along);
      const F = (along, y) => [along + s.span, y - y0, W, H];
      const nrm = new THREE.Vector3(s.nx, 0, s.nz);
      const l = -s.span + ch, r = s.span - ch, top = y1 - ch;
      quad(P(l, y0, 0), P(r, y0, 0), P(r, top, 0), P(l, top, 0), nrm, c, F(l, y0), F(r, y0), F(r, top), F(l, top), inf(0));
      // The chamfer along the top of this side.
      quad(P(l, top, 0), P(r, top, 0), P(r, y1, ch), P(l, y1, ch), new THREE.Vector3(s.nx, 1, s.nz).normalize(), c, F(l, top), F(r, top), F(r, y1), F(l, y1), inf(2));
      // The upright chamfer at this side's right end, shared with the next side round.
      const cn = new THREE.Vector3(s.nx + tx, 0, s.nz + tz).normalize();
      quad(P(r, y0, 0), P(s.span, y0, ch), P(s.span, top, ch), P(r, top, 0), cn, c, F(r, y0), F(s.span, y0), F(s.span, top), F(r, top), inf(3));
      // And the corner facet above it.
      tri(P(r, top, 0), P(s.span, top, ch), P(r, y1, ch), new THREE.Vector3(s.nx + tx, 1, s.nz + tz).normalize(), c, F(r, top), F(s.span, top), F(r, y1), inf(2));
    }
    const up = new THREE.Vector3(0, 1, 0), dn = new THREE.Vector3(0, -1, 0);
    const TF = (x, z) => [x + hw, z + hd, o.w, o.d];
    quad(V(-hw + ch, y1, -hd + ch), V(hw - ch, y1, -hd + ch), V(hw - ch, y1, hd - ch), V(-hw + ch, y1, hd - ch), up, c, TF(-hw + ch, -hd + ch), TF(hw - ch, -hd + ch), TF(hw - ch, hd - ch), TF(-hw + ch, hd - ch), inf(1));
    // A wall on the ground never shows its underside, but movers and crates are built about
    // their own origin and leave the ground, so theirs always is drawn.
    const yu = y0 + lift();
    if (y0 > 0.01 || kind !== 0) quad(V(-hw, yu, -hd), V(hw, yu, -hd), V(hw, yu, hd), V(-hw, yu, hd), dn, c, TF(-hw, -hd), TF(hw, -hd), TF(hw, hd), TF(-hw, hd), inf(4));
    turn(o, start);
  }
  // A turned shape (yaw, degrees: +z toward +x, as three.js turns about y): turn what was
  // written from `start` on about its centre.
  function turn(o, start) {
    const yaw = ((Number(o.yaw) || 0) * Math.PI) / 180;
    if (!yaw) return;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    for (let i = start; i < pos.length; i += 3) {
      const lx = pos[i] - o.x, lz = pos[i + 2] - o.z;
      pos[i] = o.x + lx * cs + lz * sn; pos[i + 2] = o.z - lx * sn + lz * cs;
      const nx = nor[i], nz = nor[i + 2];
      nor[i] = nx * cs + nz * sn; nor[i + 2] = -nx * sn + nz * cs;
    }
  }
  /**
   * A prism of `o.sides` sides, its corners on the ellipse that fits w by d, the first on
   * its own +x (the simulation's `prism_boxes`), with its top edges chamfered. Face types
   * as box's.
   */
  function prism(o, hex, kind, trim, hot) {
    const start = pos.length;
    const c = new THREE.Color(hex);
    const n = Math.max(3, Math.min(12, Math.round(o.sides)));
    const hw = o.w / 2, hd = o.d / 2, y0 = o.y, y1 = o.y + o.h;
    const ch = Math.min(0.07, Math.min(hw, hd) * 0.12, o.h * 0.2);
    const inf = (t) => [kind, t, trim, hot];
    const ring = (inset) => Array.from({ length: n }, (_, k) => {
      const a = (2 * Math.PI * k) / n;
      // Inset along the corner's direction, enough to bring each face in by `inset`.
      const r = 1 - inset / Math.max(1e-6, Math.min(hw, hd) * Math.cos(Math.PI / n));
      return [hw * Math.cos(a) * r, hd * Math.sin(a) * r];
    });
    const outer = ring(0), inner = ring(ch);
    const V = (p, y) => new THREE.Vector3(o.x + p[0], y, o.z + p[1]);
    let along = 0;
    for (let k = 0; k < n; k++) {
      const p = outer[k], q = outer[(k + 1) % n], pi = inner[k], qi = inner[(k + 1) % n];
      const ex = q[0] - p[0], ez = q[1] - p[1], len = Math.hypot(ex, ez) || 1;
      const nrm = new THREE.Vector3(ez / len, 0, -ex / len);
      if (nrm.x * (p[0] + q[0]) + nrm.z * (p[1] + q[1]) < 0) nrm.negate();
      const F = (u, y) => [along + u, y - y0, len, o.h];
      const top = y1 - ch;
      quad(V(p, y0), V(q, y0), V(q, top), V(p, top), nrm, c, F(0, y0), F(len, y0), F(len, top), F(0, top), inf(0));
      quad(V(p, top), V(q, top), V(qi, y1), V(pi, y1), new THREE.Vector3(nrm.x, 1, nrm.z).normalize(), c, F(0, top), F(len, top), F(len, y1), F(0, y1), inf(2));
      along += len;
    }
    const up = new THREE.Vector3(0, 1, 0), dn = new THREE.Vector3(0, -1, 0);
    const TF = (p) => [p[0] + hw, p[1] + hd, o.w, o.d];
    const mid = [0, 0], yu = y0 + lift();
    // The top's face coordinates are its distance in from the edge (each fan triangle runs
    // from the apothem at the middle to nothing at the rim), so its painted edge line and
    // tiles follow the polygon: rings, on a hexagon.
    const ap = Math.max(0.01, Math.min(hw, hd) * Math.cos(Math.PI / n) - ch), TM = [ap, ap, 2 * ap, 2 * ap], TE = [0, 0, 2 * ap, 2 * ap];
    for (let k = 0; k < n; k++) {
      const p = inner[k], q = inner[(k + 1) % n];
      tri(V(mid, y1), V(p, y1), V(q, y1), up, c, TM, TE, TE, inf(1));
      if (y0 > 0.01 || kind !== 0) tri(V(mid, yu), V(outer[k], yu), V(outer[(k + 1) % n], yu), dn, c, TF(mid), TF(outer[k]), TF(outer[(k + 1) % n]), inf(4));
    }
    turn(o, start);
  }
  /**
   * A ramp (the simulation's `slab::ramp`): the footprint of a box, or of a prism if it has
   * `sides`, its top `h` above `y` at the local −z edge climbing `rise` to the +z edge, its
   * bottom flat at `y` or, with `thick`, that far under the top all the way. Face types as
   * box's (no chamfers), and 5 for a sloped top.
   */
  function ramp(o, hex, kind, trim, hot) {
    const start = pos.length;
    const c = new THREE.Color(hex);
    const hw = o.w / 2, hd = o.d / 2, y0 = o.y, rise = Number(o.rise) || 0, thick = o.thick > 0 ? Number(o.thick) : 0;
    const n = o.sides >= 3 ? Math.max(3, Math.min(12, Math.round(o.sides))) : 0;
    const ring = n
      ? Array.from({ length: n }, (_, k) => { const a = (2 * Math.PI * k) / n; return [hw * Math.cos(a), hd * Math.sin(a)]; })
      : [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
    const g = rise / (2 * hd);
    const topY = (lz) => y0 + o.h + g * (lz + hd);
    const botY = (lz) => (thick ? topY(lz) - thick : y0);
    const V = (p, y) => new THREE.Vector3(o.x + p[0], y, o.z + p[1]);
    const inf = (t) => [kind, t, trim, hot];
    const H = Math.max(o.h, o.h + rise, thick);
    let along = 0;
    for (let k = 0; k < ring.length; k++) {
      const p = ring[k], q = ring[(k + 1) % ring.length];
      const ex = q[0] - p[0], ez = q[1] - p[1], len = Math.hypot(ex, ez) || 1;
      const nrm = new THREE.Vector3(ez / len, 0, -ex / len);
      if (nrm.x * (p[0] + q[0]) + nrm.z * (p[1] + q[1]) < 0) nrm.negate();
      const F = (u, y) => [along + u, y - y0, len, H];
      const pb = botY(p[1]), qb = botY(q[1]), pt = topY(p[1]), qt = topY(q[1]);
      if (pt - pb > 1e-4 || qt - qb > 1e-4) quad(V(p, pb), V(q, qb), V(q, qt), V(p, pt), nrm, c, F(0, pb), F(len, qb), F(len, qt), F(0, pt), inf(0));
      along += len;
    }
    const TF = (p) => [p[0] + hw, p[1] + hd, o.w, o.d];
    // The sloped top is face type 5: u across it, v up the slope, both in metres along the
    // surface, so its pattern, lips and treads run with the slope instead of being squashed.
    const sl = Math.hypot(1, g), SF = (p) => [p[0] + hw, (p[1] + hd) * sl, o.w, 2 * hd * sl];
    const up = new THREE.Vector3(0, 1, -g).normalize(), dn = thick ? new THREE.Vector3(0, -1, g).normalize() : new THREE.Vector3(0, -1, 0);
    const mid = [0, 0];
    for (let k = 0; k < ring.length; k++) {
      const p = ring[k], q = ring[(k + 1) % ring.length];
      tri(V(mid, topY(0)), V(p, topY(p[1])), V(q, topY(q[1])), up, c, SF(mid), SF(p), SF(q), inf(rise ? 5 : 1));
      if (y0 > 0.01 || thick || kind !== 0) tri(V(mid, botY(0)), V(p, botY(p[1])), V(q, botY(q[1])), dn, c, TF(mid), TF(p), TF(q), inf(4));
    }
    turn(o, start);
  }
  /** A level's solid: a ramp if it has `rise` or `thick`, a prism if it has `sides`, else a box. */
  function solid(o, hex, kind, trim, hot) {
    if (o.rise || o.thick > 0) return ramp(o, hex, kind, trim, hot);
    return o.sides >= 3 ? prism(o, hex, kind, trim, hot) : box(o, hex, kind, trim, hot);
  }
  function build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("aColor", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("aFace", new THREE.Float32BufferAttribute(face, 4));
    g.setAttribute("aInfo", new THREE.Float32BufferAttribute(info, 4));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
  return { box, prism, ramp, solid, build };
}

/**
 * An igloo's wall as real blocks: the box itself is drawn as the joint (hot 3, in shadow),
 * and every side is laid over with cut blocks a few centimetres proud (hot 2), courses of
 * their own lengths and offsets, the corners bonded course by course. The snowblock
 * material shades each block from its own face coordinates. Only for unturned boxes.
 * The blocks go into `skin`: a few centimetres proud of the box, their shadow is the box's,
 * so only the box casts one (each block is a chamfered box: Cold Storage's walls are 3,800
 * of them, 169k triangles, which every shadow cascade drew again).
 */
function layBlocks(w, s, skin = w) {
  const y0 = s.y ?? 0, H = s.h, hw = s.w / 2, hd = s.d / 2;
  w.box({ x: s.x, y: y0, z: s.z, w: s.w, h: H, d: s.d }, s.color ?? "#eef4f9", 0, 0, 3);
  let seed = (Math.round(s.x * 73 + s.z * 151 + y0 * 37 + H * 11) | 0) >>> 0;
  const rand = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const P = 0.03, T = Math.min(0.3, hw, hd), G = 0.07; // proud, thickness, joint
  const n = Math.max(1, Math.round(H / 0.8)), ch = H / n;
  const base = new THREE.Color(s.color ?? "#eef4f9");
  const tone = () => { const k = 0.93 + rand() * 0.09; return new THREE.Color(base.r * k, base.g * k, base.b * (k + 0.01)); };
  for (let k = 0; k < n; k++) {
    const by = y0 + k * ch + (k ? G / 2 : 0), bh = ch - (k ? G / 2 : 0) - (k < n - 1 ? G / 2 : 0);
    // Faces along z (normal ±x) take the corners on even courses, faces along x on odd.
    for (const f of [{ ax: "x", sg: 1 }, { ax: "x", sg: -1 }, { ax: "z", sg: 1 }, { ax: "z", sg: -1 }]) {
      const alongZ = f.ax === "x", half = alongZ ? hw : hd, span = alongZ ? hd : hw;
      const corners = (k % 2 === 0) === alongZ;
      const lim = corners ? span + P : span + P - T - G;
      const len0 = 1.2 + rand() * 0.8;
      let a = -lim - rand() * len0;
      while (a < lim) {
        const len = 1.2 + rand() * 0.8;
        const lo = Math.max(a, -lim), hi = Math.min(a + len, lim);
        a += len + G;
        if (hi - lo < 0.25) continue;
        const mid = (lo + hi) / 2, run = hi - lo;
        // Each block stands out by its own amount, so the face is uneven in the light.
        const t = T + (rand() - 0.5) * 0.06, out = f.sg * (half + P - T + t / 2);
        const b = alongZ
          ? { x: s.x + out, y: by, z: s.z + mid, w: t, h: bh, d: run, ch: 0.11 }
          : { x: s.x + mid, y: by, z: s.z + out, w: run, h: bh, d: t, ch: 0.11 };
        skin.box(b, "#" + tone().getHexString(), 0, 0, 2);
      }
    }
  }
}

/** Bend the shading normal by a procedural height (the bump map's maths, for a node). */
function bump(height, scale) {
  const dH = vec2(dFdx(height), dFdy(height)).mul(scale);
  const sx = positionView.dFdx().normalize(), sy = positionView.dFdy().normalize();
  const R1 = sy.cross(normalView), R2 = normalView.cross(sx);
  const det = sx.dot(R1).mul(faceDirection);
  const grad = det.sign().mul(dH.x.mul(R1).add(dH.y.mul(R2)));
  return det.abs().mul(normalView).sub(grad).normalize();
}

/**
 * The one material every level box shares. A box is its level colour on every face; the
 * lights do the rest. `kind` (0 wall, 1 mover, 3 crate) picks the faint detail drawn on
 * its sides, which fades out with distance so far boxes are plain flat colour.
 */
function boxMaterial() {
  // Matt, as Avara's walls are: diffuse light only. A glossy surface throws the key
  // light's glare over every face turned toward it and greys its colour.
  const m = new THREE.MeshLambertNodeMaterial();
  m.setupEnvironment = () => null; // lit by the level's lights only: a sky reflection would tint every face toward the sky
  const base = attribute("aColor", "vec3"), f = attribute("aFace", "vec4"), inf = attribute("aInfo", "vec4");
  const u = f.x, v = f.y, W = f.z, H = f.w;
  const kind = inf.x, ftype = inf.y;
  const is = (x, k) => step(k - 0.5, x).mul(float(1).sub(step(k + 0.5, x)));
  const mover = is(kind, 1), crate = is(kind, 3);
  const side = is(ftype, 0), top = is(ftype, 1), chamTop = is(ftype, 2), chamUp = is(ftype, 3);
  const trim = inf.z;
  const dist = length(positionWorld.sub(cameraPosition));
  const near = smoothstep(60, 12, dist); // detail fades before it can shimmer or grey a far face

  // Panels with bevelled seams, bolts and the odd grille; a kick plate and a darkening at
  // each wall's foot; worn bright arrises; on a top, a painted line where it drops away
  // (surface.js faceDetail). Crates keep their own frame and ribs.
  const pw = mix(float(3.5), float(2), mover);
  const seed = W.mul(1.37).add(H.mul(2.11)).add(positionWorld.y.sub(v).mul(0.71));
  const fd = faceDetail(f, ftype, near, { panelW: pw, seed, panels: float(1).sub(crate), plinth: float(1).sub(crate).sub(mover).max(0), hazard: mover });
  // Crates: ribbed sides in a frame.
  const rib = sin(u.mul(24.2)).mul(0.5).add(0.5);
  const frame = float(1).sub(step(0.14, min(min(u, W.sub(u)), min(v, H.sub(v))))).mul(crate).mul(side);

  // Colour: the level's, shaded by the detail, its lit edges a little paler.
  const detail = fd.shade.sub(frame.mul(0.25)).sub(rib.mul(crate).mul(side).mul(near).mul(0.07));
  let albedo = mix(base.mul(detail), vec3(1), fd.lift.mul(0.5)).add(fd.lift.mul(0.02));
  // Its paint: stencilled numbers on big walls, chevrons up a ramp, hazard stripes round a mover's foot and a ramp's ends.
  albedo = paintFace(albedo, base, fd);
  // The coping: a strip of the level's trim colour round the top of a box nobody can jump
  // onto. It is painted that colour and gives off a little light of its own, so a wall's
  // top edge reads against the sky, against the floor from above, and in shadow.
  let coping = null;
  if (look.trim) {
    const edge = min(min(u, W.sub(u)), min(v, H.sub(v))); // on the top face: metres from the box's edge
    coping = trim.mul(max(chamTop, max(side.mul(step(H.sub(COPING_WIDE), v)), top.mul(float(1).sub(step(COPING_WIDE + 0.1, edge))))));
    albedo = mix(albedo, vec3(U.trim), coping);
  }
  m.colorNode = albedo;
  // The lamps' pools, and the coping's own light.
  let glow = null;
  if (look.lamps.length) glow = albedo.mul(lampSum(positionWorld, normalWorld));
  if (coping) glow = (glow ?? vec3(0)).add(vec3(U.trim).mul(coping.mul(COPING_GLOW)));
  // A faint rim of the horizon's colour where a face turns away: walls stand off the backdrop.
  glow = (glow ?? vec3(0)).add(rimLight(normalWorld, 0.07));
  // The downlights under a floor overhead: a warm white, steady.
  glow = glow.add(vec3(1.0, 0.9, 0.72).mul(fd.glow.mul(1.6)));
  m.emissiveNode = glow;

  const relief = fd.relief.mul(float(1).sub(crate)).add(rib.mul(crate).mul(0.4));
  m.normalNode = bump(relief.mul(side.add(is(ftype, 1)).add(is(ftype, 5))).mul(near), 0.35);
  return m;
}

/**
 * Launch pads: every zone whose push lifts (push y > 0) is drawn as a plate on its floor,
 * the zone's "color" (a pale aquamarine by default), with chevrons streaming the way the
 * push throws you (rings spreading out if it throws straight up), and a faint column of
 * rising streaks as tall as the zone. Returns a group, or null when the level has none.
 */
function buildPads(zones) {
  const pads = zones.filter((o) => Array.isArray(o.push) && o.push[1] > 0 && ((o.w > 0 && o.d > 0) || o.r > 0));
  if (!pads.length) return null;
  const group = new THREE.Group();
  group.name = "pads";
  for (const o of pads) {
    const c = new THREE.Color(o.color ?? "#8ff7e0"), col = vec3(c.r, c.g, c.b);
    const round_ = !(o.w > 0 && o.d > 0), w = round_ ? o.r * 2 : o.w, d = round_ ? o.r * 2 : o.d, h = o.h ?? 2;
    const side = Math.hypot(o.push[0], o.push[2]), dx = side > 1e-3 ? o.push[0] / side : 0, dz = side > 1e-3 ? o.push[2] / side : 0;
    const y = (o.y ?? 0) + 0.04;
    // The plate: metres from its middle, along the throw and across it.
    const plate = round_ ? new THREE.CircleGeometry(o.r, 40) : new THREE.PlaneGeometry(w, d);
    plate.rotateX(-Math.PI / 2);
    const pm = new THREE.MeshBasicNodeMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const p = positionLocal.xz;
    const along = p.x.mul(dx).add(p.y.mul(dz)), across = p.x.mul(dz).sub(p.y.mul(dx));
    const r = length(p);
    const sweep = side > 1e-3 ? fract(along.add(abs(across).mul(0.6)).div(1.2).sub(T.mul(1.4))) : fract(r.div(1.0).sub(T.mul(1.2)));
    const mark = smoothstep(0.0, 0.06, sweep).mul(float(1).sub(smoothstep(0.22, 0.3, sweep)));
    const edgeD = round_ ? float(o.r).sub(r) : min(float(w / 2).sub(abs(p.x)), float(d / 2).sub(abs(p.y)));
    const rim = float(1).sub(smoothstep(0.08, 0.22, edgeD));
    pm.colorNode = mix(col.mul(0.22), col.mul(1.6), max(mark.mul(0.85), rim));
    const pmesh = new THREE.Mesh(plate, pm);
    pmesh.position.set(o.x, y, o.z);
    group.add(pmesh);
    // The column: open sides only, additive, fading upward, streaks rising.
    const colG = round_ ? new THREE.CylinderGeometry(o.r, o.r, h, 32, 1, true) : new THREE.BoxGeometry(w, h, d);
    if (!round_) { const idx = colG.getIndex().array; colG.setIndex(Array.from(idx).slice(0, 12).concat(Array.from(idx).slice(24))); colG.clearGroups(); } // drop top and bottom
    const cm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const v = positionLocal.y.div(h).add(0.5); // 0 at the plate, 1 at the top
    const u = uv().x.mul(round_ ? 24 : 6);
    const streak = smoothstep(0.75, 1, fract(u.add(hash21(vec2(tslFloor(u), 1)).mul(7)))).mul(smoothstep(0.55, 0.9, fract(v.mul(1.5).sub(T.mul(1.1)).add(hash21(vec2(tslFloor(u), 2))))));
    cm.colorNode = col.mul(float(1).sub(v).mul(0.12).add(streak.mul(float(1).sub(v)).mul(0.5)));
    const cmesh = new THREE.Mesh(colG, cm);
    cmesh.position.set(o.x, (o.y ?? 0) + h / 2, o.z);
    cmesh.renderOrder = 2;
    group.add(cmesh);
  }
  return group;
}

/**
 * Conveyor belts: every zone with a "flow" is drawn as a strip on the ground the size of
 * the zone, with chevrons that run the way the flow carries you and at its speed. The
 * strip is the zone's "color" (a dull rubber by default), matt even in the wet. One mesh
 * for all of them. Returns null when the level has none.
 */
function buildBelts(zones) {
  const belts = zones.filter((o) => Array.isArray(o.flow) && Math.hypot(o.flow[0], o.flow[2]) > 1e-3 && o.w > 0 && o.d > 0); // box zones only
  if (!belts.length) return null;
  const pos = [], col = [], flow = [], at = [];
  for (const o of belts) {
    const speed = Math.hypot(o.flow[0], o.flow[2]), dx = o.flow[0] / speed, dz = o.flow[2] / speed;
    const c = new THREE.Color(o.color ?? "#4a4f55"), y = (o.y ?? 0) + 0.03, hw = o.w / 2, hd = o.d / 2;
    const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, -hd], [hw, hd], [-hw, hd]];
    for (const [x, z] of corners.reverse()) { // wound to face up
      pos.push(o.x + x, y, o.z + z); col.push(c.r, c.g, c.b); flow.push(dx, dz, speed);
      at.push(x * dx + z * dz, x * dz - z * dx); // metres along the flow, and across it from the middle
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aColor", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("aFlow", new THREE.Float32BufferAttribute(flow, 3));
  g.setAttribute("aAt", new THREE.Float32BufferAttribute(at, 2));
  g.computeVertexNormals();
  const m = new THREE.MeshLambertNodeMaterial();
  m.setupEnvironment = () => null;
  const base = attribute("aColor", "vec3"), f = attribute("aFlow", "vec3"), a = attribute("aAt", "vec2");
  // A chevron every 2 m, its point leading; it slides along at the flow's speed.
  const s = fract(a.x.add(abs(a.y).mul(0.45)).sub(f.z.mul(T)).div(2));
  const chevron = smoothstep(0.0, 0.03, s).mul(float(1).sub(smoothstep(0.16, 0.19, s)));
  const fine = smoothstep(70, 20, length(positionWorld.sub(cameraPosition))); // far off, the chevrons melt into their average
  const mark = mix(float(0.17), chevron, fine);
  const albedo = mix(base, base.mul(1.9).add(0.04), mark);
  m.colorNode = albedo;
  if (look.lamps.length) m.emissiveNode = albedo.mul(lampSum(positionWorld, vec3(0, 1, 0)));
  const mesh = new THREE.Mesh(g, m);
  mesh.name = "belts";
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds the level into `scene`. Returns { bounds, movers, crates, solids, floor, update } where
 * movers have update(t) and place(p), crates place(x, y, z), solids are axis-aligned boxes for the walker's feet, and
 * update(camera) keeps the floor's mirror lined up with the view.
 */
export async function buildLevel(scene, url, { reflections = true } = {}) {
  const lv = await (await fetch(url)).json();
  useLevel(lv); // the level's lights, sky and ground, for every module
  useLooks(lv); // its own materials and shaders
  const solids = [];
  const group = new THREE.Group();
  group.name = "level";
  scene.add(group);
  const mat = boxMaterial();
  const stat = geometryWriter();
  // Render-only looks (extras.js): solids with a material or shader get their own mesh per
  // look; a prop's collision solid is not drawn (the prop is). Assets sit beside the level.
  const assets = new URL("./", url).href;
  const styled = new Map(); // key -> { writer, t }
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  // Solids with hit points (the simulation's `breakable`), by their place in lv.solids:
  // each its own mesh, so it can be hidden and shattered when it breaks.
  const breakables = new Map();
  lv.solids.forEach((s, si) => {
    // A prop's collision box is drawn as the prop; a hidden solid is drawn by something else (the Gullet's sand).
    const key = s.prop || s.hidden ? null : surfaceKey(s);
    const isRamp = !!(s.rise || s.thick > 0);
    const shape = { x: s.x, y: s.y ?? 0, z: s.z, w: s.w, h: s.h, d: s.d, yaw: s.yaw, sides: s.sides, rise: s.rise, thick: s.thick };
    const trim = !isRamp && (s.y ?? 0) + s.h >= COPING_FROM ? 1 : 0;
    const breaks = s.hp > 0 && !s.prop && !s.hidden;
    if (key && !breaks && !styled.has(key)) styled.set(key, { writer: geometryWriter(), skin: null, t: s });
    if (breaks) {
      const own = geometryWriter();
      own.solid(shape, s.color ?? "#8a8f99", 0, trim, 0);
      const mesh = new THREE.Mesh(own.build(), key ? boxSurface(s, assets) : mat);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = `solid ${si}`;
      group.add(mesh);
      breakables.set(si, { mesh, src: s });
    } else if (!s.prop && !s.hidden && key && !(Number(s.yaw) % 360) && !s.sides && !isRamp && resolveMaterial(lv, s.material).base === "snowblock") { const st = styled.get(key); layBlocks(st.writer, s, (st.skin ??= geometryWriter())); }
    else if (!s.prop && !s.hidden) (key ? styled.get(key).writer : stat).solid(shape, s.color ?? "#8a8f99", 0, trim, 0);
    if (Number(s.yaw) % 360 || s.sides >= 3 || isRamp) {
      // Turned, or a ramp: the legs test its footprint turned and its top where they stand
      // (groundFn), the bounds take its corners.
      const f = footprint(s);
      const cs = corners(f), xs = cs.map((c) => c[0]), zs = cs.map((c) => c[1]);
      solids.push({ x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), y0: f.y0, top: f.top + Math.max(0, f.rise), turned: f });
    } else {
      solids.push({ x0: s.x - s.w / 2, x1: s.x + s.w / 2, z0: s.z - s.d / 2, z1: s.z + s.d / 2, y0: s.y ?? 0, top: (s.y ?? 0) + s.h });
    }
    const last = solids[solids.length - 1];
    if (breakables.has(si)) breakables.get(si).ground = { ...last, entry: last };
    minX = Math.min(minX, last.x0); maxX = Math.max(maxX, last.x1);
    minZ = Math.min(minZ, last.z0); maxZ = Math.max(maxZ, last.z1);
  });
  // Paint on the ground from the level's objects: spawn pads, pickup rings, team zones, site letters (markings.js).
  if (on("marks")) buildMarkings(group, lv, groundFn(solids.slice()));
  // Where the solids stand, for the floor's contact shadow.
  const contactList = lv.solids.filter((s) => !s.hidden && !(s.hp > 0) && !(s.y > 0.3)).map((s) => {
    const f = footprint(s), cs = corners(f), xs = cs.map((c) => c[0]), zs = cs.map((c) => c[1]);
    return { f, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), y0: f.y0, top: f.top };
  });
  // A broken solid is not drawn and not stood on; back, it is both again.
  for (const b of breakables.values()) {
    b.show = (on) => {
      if (b.mesh.visible === on) return;
      b.mesh.visible = on;
      b.ground.entry.top = on ? b.ground.top : -1e9;
    };
  }
  const movers = [], crates = [];
  const riders = new Map(); // mover name -> { obj, at }: what props with "ride" are carried by
  lv.objects.forEach((o, oi) => {
    if (o.type === "crate") {
      // Crates are loose in the simulation (blasts shove them), so each is its own mesh,
      // built round its base centre and placed with place(x, y, z).
      const b = { x: o.x, z: o.z, y: o.y ?? 0, w: o.w ?? 1.5, d: o.d ?? 1.5, h: o.h ?? 1.5 };
      const cw = geometryWriter();
      cw.box({ x: 0, y: 0, z: 0, w: b.w, h: b.h, d: b.d }, o.color ?? "#9b7b4a", 3, 0, 0);
      const cm = new THREE.Mesh(cw.build(), surfaceKey(o) ? boxSurface(o, assets, { moving: true }) : mat);
      cm.castShadow = cm.receiveShadow = true;
      group.add(cm);
      const solid = { x0: 0, x1: 0, z0: 0, z1: 0, y0: 0, top: 0 };
      solids.push(solid);
      const crate = {
        size: [b.w, b.h, b.d],
        place(x, y, z) {
          cm.position.set(x, y, z);
          solid.x0 = x - b.w / 2; solid.x1 = x + b.w / 2; solid.z0 = z - b.d / 2; solid.z1 = z + b.d / 2;
          solid.y0 = y; solid.top = y + b.h;
        },
        // Gone (eaten, or waiting to come back): not drawn, and nothing to stand on.
        show(on) {
          if (cm.visible === on) return;
          cm.visible = on;
          if (!on) { solid.x0 = solid.x1 = solid.z0 = solid.z1 = 0; solid.y0 = solid.top = -1e9; }
        },
      };
      crate.place(b.x, b.y, b.z);
      crate.id = oi + 1; // the simulation's id for a level's object is its place + 1
      crate.mesh = cm;
      crates.push(crate);
    }
    if (o.type === "mover") {
      const w = geometryWriter();
      const boxes = [];
      const own = new Map(); // boxes with their own look: key -> { writer, t }
      for (const b of o.boxes) {
        const key = surfaceKey(b);
        if (key && !own.has(key)) own.set(key, { writer: geometryWriter(), t: b });
        // A hidden box still carries and blocks; something else draws it (a prop riding the mover).
        if (!b.hidden) (key ? own.get(key).writer : w).box({ x: b.x, y: b.y ?? 0, z: b.z, w: b.w, h: b.h, d: b.d }, b.color ?? "#8a8f99", 1, 0, 0);
        const solid = { b, x0: 0, x1: 0, z0: 0, z1: 0, y0: 0, top: 0 };
        boxes.push(solid);
        solids.push(solid);
      }
      const mg = new THREE.Mesh(w.build(), mat);
      mg.castShadow = mg.receiveShadow = true;
      for (const { writer, t } of own.values()) {
        const part = new THREE.Mesh(writer.build(), boxSurface(t, assets, { moving: true }));
        part.castShadow = part.receiveShadow = true;
        mg.add(part);
      }
      mg.userData.mover = o; // scenery.js dresses some movers (the Gullet's hulls and jaws) by name
      if (o.name) riders.set(o.name, { obj: mg, at: [o.x, o.y ?? 0, o.z] });
      group.add(mg);
      const path = o.path, wait = o.wait ?? 0;
      const legs = path.length - 1;
      // A leg takes `time` seconds, or its length over `speed`.
      const legLen = Math.hypot(path[1][0] - path[0][0], path[1][1] - path[0][1], path[1][2] - path[0][2]);
      const time = o.time ?? (o.speed ? legLen / o.speed : 3);
      movers.push({
        update(t) {
          // Ping-pong along the path with a wait at each end, eased.
          const cycle = 2 * (legs * time + wait);
          const u = t % cycle;
          let k;
          if (u < legs * time) k = u / time;
          else if (u < legs * time + wait) k = legs;
          else if (u < 2 * legs * time + wait) k = legs - (u - legs * time - wait) / time;
          else k = 0;
          const i = Math.min(legs - 1, Math.floor(k)), fr = k - i;
          const e = o.ease ? fr * fr * (3 - 2 * fr) : fr;
          const a = path[i], c = path[i + 1];
          this.place([a[0] + (c[0] - a[0]) * e, a[1] + (c[1] - a[1]) * e, a[2] + (c[2] - a[2]) * e]);
        },
        /** Puts the mover's origin at p (from the simulation). `first` is its first box, to read p back from a box. */
        first: o.boxes[0],
        id: oi + 1, // the simulation's id for a level's object is its place + 1
        mesh: mg,
        // Broken (hit points: the simulation's `breakable`): not drawn, nothing to stand on.
        show(on) {
          if (mg.visible === on) return;
          mg.visible = on;
          if (!on) for (const s of boxes) { s.x0 = s.x1 = s.z0 = s.z1 = 0; s.y0 = s.top = -1e9; }
        },
        place(p) {
          mg.position.set(p[0], p[1], p[2]);
          for (const s of boxes) {
            const b = s.b;
            s.x0 = p[0] + b.x - b.w / 2; s.x1 = p[0] + b.x + b.w / 2;
            s.z0 = p[2] + b.z - b.d / 2; s.z1 = p[2] + b.z + b.d / 2;
            s.y0 = p[1] + (b.y ?? 0); s.top = s.y0 + b.h;
          }
        },
      });
    }
  });
  const level = new THREE.Mesh(stat.build(), mat);
  level.castShadow = level.receiveShadow = true;
  group.add(level);
  for (const { writer, skin, t } of styled.values()) {
    const m = new THREE.Mesh(writer.build(), boxSurface(t, assets));
    m.castShadow = m.receiveShadow = !m.material.transparent;
    group.add(m);
    if (!skin) continue;
    // The blocks laid over the boxes (layBlocks): in the light and in shadow, but casting none.
    const k = new THREE.Mesh(skin.build(), m.material);
    k.name = "blocks";
    k.receiveShadow = !m.material.transparent;
    group.add(k);
  }
  buildProps(group, lv, assets, (name) => riders.get(name) ?? null);
  const belts = buildBelts(lv.objects.filter((o) => o.type === "zone"));
  if (belts) group.add(belts);
  const pads = buildPads(lv.objects.filter((o) => o.type === "zone"));
  if (pads) group.add(pads);
  // What kills you, where you can see it: brinks over kill zones, pits and vents (brinks.js).
  // The Gullet's throat is its own warning (scenery.js): it glows from inside and the sand pours in.
  if (on("danger")) buildDanger(group, lv, breakables, { seaScenery: look.scenery === "ocean", maws: look.scenery === "gullet" ? look.pits.slice(0, 1) : [] });

  // ----- the floor -----
  // The level's ground colour, in 4 m slabs with faint joints. How wet it is comes from
  // the level ("wet", 0 dry to 1 a sheet of water): puddles lie in the low patches and
  // rain rings spread across them; a puddle mirrors the scene (a planar reflection at
  // half resolution) and the damp ground between them mirrors it faintly and blurred, so
  // the ground keeps its own colour. A dry level pays for none of it.
  // Big enough that its edge is never in view, however far play reaches (extent.js): it
  // runs under the scenery, or out into the haze where there is none.
  const size = Math.max(700, 2 * Math.ceil((look.extent?.reach((minX + maxX) / 2, (minZ + maxZ) / 2) ?? 100) + 400));
  const floorGeo = new THREE.PlaneGeometry(size, size);
  floorGeo.rotateX(-Math.PI / 2);
  // Dry, the floor is matt. Wet, it also has a broad sheen: looking toward a light, the
  // ground between you and it shines with that light's colour (and not in a shadow), as a
  // wet yard does at night. The mirror below is the rest of its shine.
  // A frozen lake ("scenery": "frozen", frozen.js) is ice: it shines and mirrors where it
  // is clear, and lets the lake under it show through.
  const frozen = look.scenery === "frozen";
  const fm = look.wet > 0 || frozen ? new THREE.MeshPhongNodeMaterial({ transparent: frozen, depthWrite: true }) : new THREE.MeshLambertNodeMaterial();
  const wp = positionWorld.xz;
  const toEye = cameraPosition.sub(positionWorld);
  const dist = length(toEye);
  const n1 = noise(wp.mul(0.031)), n2 = noise(wp.mul(0.113).add(0.37));
  const grain = noise(wp.mul(0.9)).b;
  const jx = abs(fract(wp.x.div(4)).sub(0.5)).mul(4), jz = abs(fract(wp.y.div(4)).sub(0.5)).mul(4);
  const jd = float(2).sub(max(jx, jz)); // metres to the nearest joint
  const fine = smoothstep(60, 12, dist); // joints and grain fade with distance
  // Paved in 4 m slabs, except the Gullet's open sand, which is rippled by the wind instead.
  const sandy = look.scenery === "gullet";
  const synth = look.scenery === "synthwave"; // a neon grid instead of slabs (synthwave.js)
  // The slabs (surface.js floorDetail): bevelled joints, some laid as tiles, the odd grate.
  const paved = !sandy && !synth && !frozen;
  const fd = paved ? floorDetail(wp, dist) : null;
  const joint = paved ? fd.joint : float(0);
  const ice = frozen ? frozenFloor(wp, dist, lv) : null;
  const wet = look.wet > 0 || frozen;
  const puddle = frozen ? ice.clear : wet ? smoothstep(0.56, 0.7, n1.r.mul(0.65).add(n2.g.mul(0.35))) : float(0);
  // Painted lane lines down the long centre yard, worn; they stay matt in the wet.
  const laneX = min(abs(wp.x.sub(58.5)), abs(wp.x.sub(81.5)));
  const lane = look.scenery !== "kiln" ? float(0) : float(1).sub(step(0.11, laneX)).mul(step(37, wp.y)).mul(float(1).sub(step(97, wp.y))).mul(step(0.35, fract(wp.y.div(5)))).mul(smoothstep(0.3, 0.5, grain.add(n2.r.mul(0.4))));
  const sandRipple = sin(wp.x.mul(0.92).add(wp.y.mul(0.38)).mul(1.6).add(n1.r.mul(9))).mul(0.5).add(0.5);
  const slabTone = paved ? fd.shade : sandy ? sandRipple.mul(0.07).add(0.95).mul(n2.g.mul(0.1).add(0.95)) : float(1);
  let floorCol = vec3(U.ground).mul(slabTone).mul(mix(float(1), grain.mul(0.06).add(0.97), fine));
  if (paved) floorCol = floorCol.add(vec3(U.ground).add(0.04).mul(fd.lift));
  // The contact shadow round each wall's foot (surface.js bakeContact): the walls stand on
  // the floor instead of floating over it.
  const contact = !sandy && on("ao") ? bakeContact(contactList, inside, { minX, maxX, minZ, maxZ }) : null;
  if (contact) {
    const occ = contactAt(contact, wp);
    floorCol = floorCol.mul(float(1).sub(occ.mul(frozen ? 0.3 : synth ? 0.4 : 0.6)));
    // A painted keep-clear line round every wall's foot, half a metre out: the map's contour.
    if (paved) floorCol = mix(floorCol, vec3(U.ground).mul(0.35).add(0.42), smoothstep(0.03, 0.045, occ).mul(smoothstep(0.08, 0.065, occ)).mul(smoothstep(110, 30, dist)).mul(0.7));
  }
  floorCol = mix(floorCol, vec3(0.78, 0.74, 0.5), lane.mul(0.85));
  // Wet concrete is darker than dry, and darker again under standing water.
  if (wet && !frozen) floorCol = floorCol.mul(mix(float(1), mix(float(0.9), float(0.74), puddle), U.wet.mul(float(1).sub(lane))));
  if (frozen) { floorCol = ice.color; fm.opacityNode = ice.opacity; }
  fm.colorNode = floorCol;
  if (sandy) { const sand = sandColor(positionWorld); fm.colorNode = sand.color; fm.emissiveNode = sand.glint; }
  // The Gullet's throat: no floor over its round kill zone (scenery.js draws the hole).
  if (sandy && look.pits.length) fm.maskNode = look.pits.map((p) => length(wp.sub(vec2(p.x, p.z))).greaterThan(p.r)).reduce((a, b) => a.and(b));
  fm.setupEnvironment = () => null; // the planar mirror is this floor's reflection; no second one from the sky capture

  // Rain rings: each cell of a grid gets a drop at a random place and time; a ring
  // spreads from it and dies. Two grids at different sizes. The result is a slope
  // (dx, dz), used for both the light and the mirror.
  const ring = (scale, rate, seed) => {
    const p = wp.mul(scale).add(seed);
    const cell = tslFloor(p), h = hash22(cell);
    const centre = h.sub(0.5).mul(0.5);
    const d = fract(p).sub(0.5).sub(centre);
    const r = length(d);
    const age = fract(T.mul(rate).add(h.x.mul(7.3)).add(h.y));
    const front = age.mul(0.42);
    const band = smoothstep(0.09, 0, abs(r.sub(front)));
    const wave = sin(r.sub(front).mul(70)).mul(band).mul(float(1).sub(age).pow(2));
    return d.div(r.max(1e-3)).mul(wave);
  };
  const rippleFade = smoothstep(55, 8, dist);
  const ripple = wet && !frozen ? ring(1.7, 1.5, 0).add(ring(1.05, 1.1, 5.2)).mul(0.65).mul(rippleFade).mul(puddle.mul(0.75).add(0.25)) : vec2(0);
  // The damp concrete between puddles is finely uneven, which smears what it mirrors.
  const micro = noise(wp.mul(0.21)).rg.sub(0.5).mul(float(1).sub(puddle)).mul(0.006);
  const slope = frozen ? ice.slope.add(micro.mul(0.5)) : ripple.mul(0.3).add(micro);
  const nWorld = normalize(vec3(slope.x.negate(), 1, slope.y.negate()));
  if (wet) {
    fm.normalNode = transformNormalToView(nWorld);
    fm.specularNode = frozen ? vec3(mix(float(0.08), float(0.5), puddle)) : vec3(mix(float(SHEEN_DAMP), float(SHEEN_PUDDLE), puddle).mul(U.wet).mul(float(1).sub(lane)));
    fm.shininessNode = frozen ? mix(float(20), float(90), puddle) : mix(float(12), float(28), puddle);
  }
  // The lamps' pools on the ground.
  let floorGlow = look.lamps.length ? floorCol.mul(lampSum(positionWorld, vec3(0, 1, 0))) : null;
  // Wet ground gives back a little of the whole sky wherever it lies, so a shadow on it is
  // shallower than on a dry floor: the ground can be a dark colour without its shadows
  // going black.
  if (wet && !frozen) { const fill = floorCol.mul(vec3(U.ambient)).mul(U.wet.mul(WET_FILL)); floorGlow = floorGlow ? floorGlow.add(fill) : fill; }

  let reflection = null;
  const camRight = uniform(new THREE.Vector3(1, 0, 0)), camFwd = uniform(new THREE.Vector3(0, 0, -1));
  if (reflections && on("refl") && wet) {
    reflection = reflector({ resolutionScale: HIGH ? 0.5 : 0.35, generateMipmaps: true, bounces: false });
    reflection.target.rotateX(-Math.PI / 2);
    scene.add(reflection.target);
    // A tilted patch of water throws its reflection sideways by about twice the tilt.
    const off = vec2(dot(slope, camRight.xz).negate(), dot(slope, camFwd.xz)).mul(vec2(0.55, 1.1));
    reflection.uvNode = screenUV.flipX().add(off);
    const mirror = reflection.blur(float(1).sub(puddle).mul(frozen ? 0.45 : 0.2));
    // Fresnel: water mirrors hardest at grazing angles, which is most of what a walker sees.
    const ndv = clamp(dot(normalize(toEye), nWorld), 0, 1);
    const fres = float(1).sub(ndv).pow(4).mul(0.9).add(0.06);
    // How much of the mirror shows: at "wet" 1 the damp ground gives back 0.2 of it and a
    // puddle all of it; Red Kiln's 0.5 is half that.
    // On ice the mirror is half what open water gives, and broken up by the frost: at full
    // strength the far ranges and ramps lay big flat pale wedges across the lake.
    const share = frozen ? mix(float(0.04), float(0.38), puddle.mul(puddle)) : mix(float(MIRROR_DAMP), float(MIRROR_PUDDLE), puddle).mul(U.wet);
    const mirrored = mirror.rgb.mul(fres).mul(share).mul(float(1).sub(lane.mul(0.7)));
    floorGlow = floorGlow ? floorGlow.add(mirrored) : mirrored;
  }
  // Missiles and blasts light the ice and glint in it.
  if (frozen) { const fl = flashSum(positionWorld, nWorld, puddle).mul(mix(float(0.5), float(1), puddle)); floorGlow = floorGlow ? floorGlow.add(fl) : fl; }
  if (synth) floorGlow = floorGlow ? floorGlow.add(synthGrid(wp, dist, jd)) : synthGrid(wp, dist, jd);
  if (floorGlow) fm.emissiveNode = floorGlow;
  const floor = new THREE.Mesh(floorGeo, fm);
  floor.receiveShadow = true;
  if (frozen) floor.renderOrder = -1; // the ice first of the see-through things: blocks on it show it through them
  floor.position.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  if (look.scenery === "ocean") floor.visible = false; // the sea is the floor (ocean.js)
  scene.add(floor);

  const m4 = new THREE.Matrix4();
  function update(camera) {
    m4.extractRotation(camera.matrixWorld);
    camRight.value.set(1, 0, 0).applyMatrix4(m4);
    camFwd.value.set(0, 0, -1).applyMatrix4(m4).setY(0).normalize();
    // Weather and the cockpit stay out of the mirror: they'd cost a second time for nothing.
    if (reflection) reflection.reflector.getVirtualCamera(camera).layers.set(0);
  }
  return { level: lv, group, bounds: { minX, maxX, minZ, maxZ }, movers, crates, solids, breakables, floor, reflection, update };
}

/** The first solid surface at or below `top` within `reach` at (x, z), for the legs. */
export function groundFn(solids) {
  return (x, z, top, reach) => {
    let best = 0;
    for (const b of solids) {
      if (!(x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) || b.top < -1e8) continue;
      const t = b.turned?.rise ? topAt(b.turned, x, z) : b.top;
      if (t <= top + 1e-6 && t > best && (!b.turned || inside(b.turned, x, z))) best = t;
    }
    return top - best <= reach ? best : null;
  };
}
