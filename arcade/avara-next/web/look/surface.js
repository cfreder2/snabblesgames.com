// Shared surface detail, all of it worked out in the shader (no textures from anywhere but
// shared.js's two small noise maps): what turns a flat-coloured box into a built thing and a
// flat-coloured facet of scenery into rock, snow, sand, brick or painted steel.
//
// - faceDetail: a level box's face (level.js and extras.js, from the geometry writer's face
//   coordinates): panels with bevelled seams (a lit lip under each seam, a shadowed foot over
//   it), bolts, a louvred grille on the odd panel, a kick plate and a darkening at the foot
//   of each wall (the ambient occlusion a wall gets where it meets what it stands on), a
//   faint lift toward the top, worn bright arrises, and on a top a painted edge line where it
//   drops away and faint tiles. Everything but the occlusion, the gradient and the edges
//   fades out with distance, so a far box is its plain colour (and none of it shimmers).
// - floorDetail: the ground's slabs, bevelled, some split into tiles, a few with a grate,
//   and the contact shadow round every wall's foot (bakeContact: a small top-down map of
//   where the level's solids stand, made once at load).
// - The scenery's families (sceneryAlbedo): basalt and banded rock, snow that lies where the
//   slope holds it, wind-rippled sand, brick in courses with soot, painted steel with lit
//   edges, concrete, and lit windows; aerial perspective (aerial) that fades distance toward
//   the horizon low down and toward the sky up high, thicker near the ground, so the
//   skyline stands in layers; and a rim light (rimLight) that lifts silhouettes.
// Heavier parts (bolts, grilles, grates, triplanar detail) only at high quality (?q=low
// leaves them out).
import * as THREE from "three/webgpu";
import {
  float, vec2, vec3, fract, floor, min, max, abs, step, smoothstep, mix, round, length, sin, dot, clamp, normalize, cameraPosition, positionWorld, texture, exp, select, fwidth,
} from "three/tsl";
import { HIGH, hash21, noise, U } from "./shared.js";

const is = (x, k) => step(k - 0.5, x).mul(float(1).sub(step(k + 0.5, x)));
/** 1 inside [a, b] (metres), soft over `s` either side. */
const band = (x, a, b, s = 0.006) => smoothstep(a - s, a + s, x).mul(float(1).sub(smoothstep(b - s, b + s, x)));

/** A pixel-aware band: 1 within `w` metres of 0 along `d`, never thinner than about a pixel (`fw`, metres a pixel). */
const line = (d, w, fw) => float(1).sub(smoothstep(max(float(w), fw.mul(0.9)), max(float(w), fw.mul(0.9)).add(fw.mul(0.8)), d));

/** The seven-segment masks of 0-9 (bits a b c d e f g = 1 2 4 8 16 32 64). */
const DIGITS = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111];
/**
 * A stencilled digit `d` (a float node, 0-9) in a cell: `p` 0..1 across and up it. Seven
 * segments with the stencil's gaps where they meet; `aa`, softness in cell units.
 */
function digit(p, d, aa) {
  let mask = float(0);
  DIGITS.forEach((m, i) => { mask = mask.add(is(d, i).mul(m)); });
  const bit = (k) => fract(floor(mask.div(2 ** k)).mul(0.5)).mul(2); // 1 if bit k is set
  const t = 0.17, x = p.x, y = p.y;
  const edge = (a, b, q) => smoothstep(float(a).sub(aa), float(a).add(aa), q).mul(float(1).sub(smoothstep(float(b).sub(aa), float(b).add(aa), q)));
  const bx = (a, b) => edge(a, b, x), by = (a, b) => edge(a, b, y);
  const hor = (yc) => bx(0.14, 0.86).mul(by(yc - t / 2, yc + t / 2));
  const ver = (xc, y0, y1) => bx(xc - t / 2, xc + t / 2).mul(by(y0, y1));
  return max(max(max(hor(1 - t / 2).mul(bit(0)), ver(1 - t / 2, 0.54, 0.93).mul(bit(1))), max(ver(1 - t / 2, 0.07, 0.46).mul(bit(2)), hor(t / 2).mul(bit(3)))),
    max(max(ver(t / 2, 0.07, 0.46).mul(bit(4)), ver(t / 2, 0.54, 0.93).mul(bit(5))), hor(0.5).mul(bit(6))));
}

/**
 * Detail for one face of a level box. `f` is the writer's face coordinates (u, v: metres
 * along and up the face; W, H: its size), `ftype` its face type (0 side, 1 top, 2 top
 * chamfer, 3 upright chamfer, 4 underside, 5 a ramp's slope: u across, v up it), `near` 0..1 how close.
 * `panelW`: how wide a panel is (m). `seed`: a node that differs box to box. `panels`: 1 for
 * plain painted panels (seams, bolts, colour blocks, stencils), 0 for a surface with its own
 * pattern (it keeps only the light and shade). `plinth`: 1 where a wall stands on the floor
 * (a darker base course). `hazard`: 1 on a mover (yellow and black stripes round its foot).
 *
 * Lines are drawn at least about a pixel wide (fwidth of the face's own metres) and fade
 * only once the thing they divide is too small on screen to tell apart, so seams, edges and
 * bands still read across the arena at 10-40 m instead of vanishing past a dozen metres.
 *
 * Returns { shade: a multiplier for the colour, lift: an amount to brighten toward white
 * (edges, lips, a top's painted line), relief: a height for the bump, glow: where a
 * downlight under a floor overhead shines (0..1), stencil: where a number or arrow is
 * painted (0..1), hazard: where hazard stripes are (0..1), stripe: which of them is yellow }.
 */
export function faceDetail(f, ftype, near, { panelW = float(3.5), seed = float(0), panels = float(1), plinth = float(1), hazard = float(0) } = {}) {
  const u = f.x, v = f.y, W = f.z, H = f.w;
  const side = is(ftype, 0), top = is(ftype, 1), cham = is(ftype, 2).add(is(ftype, 3));
  // Metres a pixel across this face, and how resolvable a thing `m` metres across is (0
  // under ~6 px, 1 over ~16 px): detail fades by its size on screen, not by distance alone.
  const fw = max(fwidth(u), fwidth(v)).max(1e-4);
  const seen = (m) => smoothstep(6, 16, float(m).div(fw));
  // ----- a side: panels in a grid that always lands its seams on the box's edges -----
  const nU = max(1, round(W.div(panelW))), nV = max(1, round(H.div(2.6)));
  const cu = W.div(nU), cv = H.div(nV);
  const pu = fract(u.div(cu)), pv = fract(v.div(cv));
  const iu = floor(u.div(cu)), iv = floor(v.div(cv));
  const toL = pu.mul(cu), toR = float(1).sub(pu).mul(cu), toB = pv.mul(cv), toT = float(1).sub(pv).mul(cv);
  const dSeam = min(min(toL, toR), min(toB, toT));
  const panelSeen = seen(min(cu, cv));
  const seam = line(dSeam, 0.02, fw).mul(panels).mul(panelSeen);
  // The bevel: each panel's top edge catches the light, its foot is in the lip's shadow.
  const lipT = band(toT, 0.022, 0.07).mul(panels).mul(panelSeen), lipB = band(toB, 0.022, 0.08).mul(panels).mul(panelSeen);
  const ph = hash21(vec2(iu, iv).add(seed.mul(7.13)));
  // Colour-blocked panels: alternate ones a step lighter, and each its own faint shade.
  const checker = fract(iu.add(iv).mul(0.5)).mul(2); // 0, 1, 0, 1 …
  const tone = ph.sub(0.5).mul(0.06).add(checker.sub(0.5).mul(0.09)).mul(panels).mul(panelSeen);
  // Bolts: four to a panel, 9 cm in from its corners.
  let bolt = float(0), boltRing = float(0);
  if (HIGH) {
    const bd = length(vec2(min(toL, toR).sub(0.09), min(toB, toT).sub(0.09)));
    bolt = smoothstep(0.022, 0.012, bd).mul(panels).mul(near);
    boltRing = band(bd, 0.022, 0.03, 0.004).mul(panels).mul(near);
  }
  // A louvred grille in about one panel in nine (not on the bottom row: that's the base course).
  let grille = float(0), slat = float(0);
  if (HIGH) {
    const inset = min(min(toL, toR), min(toB, toT));
    const big = step(1.4, cu).mul(step(1.2, cv)).mul(step(0.5, iv));
    grille = step(0.89, ph).mul(big).mul(smoothstep(0.24, 0.26, inset)).mul(panels).mul(seen(0.6));
    const s = fract(v.div(0.075));
    slat = smoothstep(0.55, 0.75, s).sub(smoothstep(0.08, 0.0, s).mul(0.6)).mul(near).add(float(1).sub(near).mul(0.4)); // far off, the slats are their average
  }
  // The base course: a darker band of paint round the foot of a wall (its own colour a
  // step down), a lit lip over it; and the darkening where the wall meets what it stands on.
  const tall = step(1.1, H);
  const courseH = min(float(0.75), H.mul(0.3));
  const course = float(1).sub(smoothstep(courseH.sub(fw.mul(0.5)), courseH.add(fw.mul(0.5)), v)).mul(tall).mul(plinth);
  const courseLip = line(abs(v.sub(courseH).sub(0.03)), 0.03, fw).mul(tall).mul(plinth);
  const foot = mix(float(0.6), float(1), smoothstep(0.0, 0.9, v));
  // Light from the sky: a wall darkens toward its foot over its whole height, as a lit
  // room's walls do, so a box has form even in flat light.
  const rise = mix(float(0.86), float(1.05), smoothstep(0.0, min(H, float(6)), v));
  // The cap: the top 18 cm of a side painted a step lighter, a flashing that draws each
  // wall's top edge against what is behind it.
  const cap = float(1).sub(step(0.18, H.sub(v))).mul(step(0.9, H));
  const capLine = line(abs(H.sub(v).sub(0.18)), 0.012, fw).mul(step(0.9, H));
  // The arrises: a bright line down each upright edge and along the top, at least a pixel.
  const arris = line(min(min(u, W.sub(u)), H.sub(v)), 0.035, fw);
  // Hazard stripes round a mover's foot (it crushes and shoves): yellow and black, 45 degrees.
  const hzH = min(float(0.45), H.mul(0.35));
  const hz = float(1).sub(step(hzH, v)).mul(hazard).mul(tall);
  const stripe = step(0.5, fract(u.add(v).div(0.36)));
  // A stencilled number on a big wall, high up in its first panel: two digits, a different
  // pair box to box (about two faces in three), in its own paint.
  let stencil = float(0);
  if (HIGH) {
    const big = step(3.9, W).mul(step(2.3, H)).mul(panels).mul(step(0.33, hash21(vec2(seed, 2.9))));
    const dh = min(float(0.9), H.mul(0.32)), dw = dh.mul(0.62), gap = dh.mul(0.16);
    const v0 = min(H.sub(dh).sub(0.45), float(2.0));
    const lx = u.sub(0.45), ly = v.sub(v0).div(dh);
    const n = floor(hash21(vec2(seed, 7.7)).mul(99)).add(1);
    const d0 = floor(n.div(10)), d1 = n.sub(d0.mul(10));
    const aa = fw.div(dh).mul(0.8).max(0.01);
    const inY = step(0, ly).mul(step(ly, 1));
    const c0 = lx.div(dw), c1 = lx.sub(dw).sub(gap).div(dw);
    const g0 = step(0, c0).mul(step(c0, 1)), g1 = step(0, c1).mul(step(c1, 1));
    stencil = max(digit(vec2(c0, ly), d0, aa).mul(g0), digit(vec2(c1, ly), d1, aa).mul(g1)).mul(inY).mul(big).mul(seen(dh.mul(0.3)));
  }
  const sideShade = foot.mul(rise).mul(float(1).add(tone))
    .mul(float(1).sub(seam.mul(0.5)))
    .mul(float(1).sub(lipB.mul(0.18).mul(near.mul(0.5).add(0.5))))
    .mul(float(1).sub(course.mul(0.16)))
    .mul(float(1).sub(boltRing.mul(0.25)))
    .mul(float(1).sub(grille.mul(float(0.24).sub(slat.mul(0.22)))));
  const sideLift = lipT.mul(0.16).add(bolt.mul(0.07)).add(courseLip.mul(0.16)).add(cap.mul(0.13)).add(capLine.mul(0.1)).add(arris.mul(0.2));
  const sideRelief = float(1).sub(seam).add(bolt.mul(0.6)).add(grille.mul(slat).mul(0.5)).sub(courseLip.mul(0.5));

  // ----- a top: a bold painted line where it drops away, and tiles -----
  const e = min(min(u, W.sub(u)), min(v, H.sub(v)));
  const walk = step(1.6, min(W, H)); // only on a top big enough to stand on
  const edgeLine = band(e, 0.14, 0.32, 0.01).mul(walk);
  const tu = fract(u.div(2)), tv = fract(v.div(2));
  const tile = line(min(min(tu, float(1).sub(tu)), min(tv, float(1).sub(tv))).mul(2), 0.014, fw).mul(walk).mul(step(0.4, e)).mul(seen(2));
  const th = hash21(floor(vec2(u, v).div(2)).add(seed.mul(3.1)));
  const topShade = float(1).sub(tile.mul(0.2)).mul(float(1).add(th.sub(0.5).mul(0.06).mul(walk).mul(seen(2)).mul(panels)));
  const topLift = edgeLine.mul(0.32).add(line(e, 0.03, fw).mul(0.15));

  // ----- an underside (a floor overhead): girders, a deck between them, and downlights -----
  const under = is(ftype, 4);
  const gu = abs(fract(u.div(2.4)).sub(0.5)).mul(2.4), gv = abs(fract(v.div(4.8)).sub(0.5)).mul(4.8);
  const girder = max(band(gu, 1.08, 1.2, 0.01), band(gv, 2.25, 2.4, 0.01));
  const girderLip = max(band(gu, 1.0, 1.08, 0.01), band(gv, 2.17, 2.25, 0.01));
  const bigU = step(3, min(W, H));
  const lampD = length(vec2(abs(fract(u.div(4.8)).sub(0.5)).mul(4.8), gv));
  const downlight = smoothstep(0.2, 0.12, lampD).mul(bigU).mul(step(0.6, min(min(u, W.sub(u)), min(v, H.sub(v)))));
  const underShade = float(0.85).sub(girder.mul(0.3).mul(bigU)).add(girderLip.mul(0.12).mul(bigU));

  // ----- a ramp's slope: striped nosings, painted edges and arrows up it -----
  // A nosing at each end (hazard stripes on painted ramps) with a line where it meets the
  // slope, a painted line down each edge, and chevrons up the middle pointing the way up,
  // so a ramp reads as the way up from across the arena. Nothing runs across the slope in
  // between: treads every half metre and plate seams made ramps read as stairs (round 3).
  // Instead the slope's surface is grooved along the fall line, faintly, as a non-slip deck.
  const slope = is(ftype, 5);
  const eu = min(u, W.sub(u)), ev = min(v, H.sub(v));
  const nose = float(1).sub(step(0.42, ev));
  const noseLine = band(ev, 0.42, 0.46, 0.008);
  const lane = step(0.46, ev).mul(smoothstep(0.3, 0.34, eu)); // inside the nosings and the edge lines
  const groove = band(fract(u.div(0.3)), 0.44, 0.56, 0.02).mul(lane).mul(seen(0.5));
  const tread = float(0), treadLip = float(0), plateSeam = float(0);
  const sideLine = band(eu, 0.1, 0.26, 0.01).mul(step(1.2, W));
  const sArris = line(min(eu, ev), 0.04, fw);
  // Chevrons: one every 2.2 m up the middle, a metre and a bit wide, pointing up the slope.
  const cxm = abs(u.sub(W.mul(0.5)));
  const chev = fract(v.add(cxm.mul(0.7)).div(2.2)); // the point (the middle) highest up the slope
  const chevron = band(chev, 0.0, 0.16, 0.012).mul(step(cxm, min(float(0.75), W.mul(0.25)))).mul(step(1.1, ev)).mul(step(1.6, W)).mul(panels);
  const slopeShade = float(1).sub(groove.mul(0.08)).sub(plateSeam.mul(0.3)).sub(noseLine.mul(0.25))
    .mul(float(1).add(th.sub(0.5).mul(0.04).mul(seen(2))));
  const slopeLift = tread.mul(0.07).add(treadLip.mul(0.12)).add(sideLine.mul(0.28)).add(nose.mul(float(1).sub(panels)).mul(0.1)).add(sArris.mul(0.12));
  const slopeRelief = float(1).sub(groove.mul(0.3)).add(tread.mul(0.5)).sub(plateSeam.mul(0.6)).sub(noseLine.mul(0.6));
  const slopeStripe = step(0.5, fract(u.add(v).div(0.5)));

  // ----- a chamfer: a worn edge, pale, that draws the line between two faces -----
  const shade = side.mul(sideShade).add(top.mul(topShade)).add(cham.mul(1.2)).add(under.mul(underShade)).add(slope.mul(slopeShade));
  const lift = side.mul(sideLift).add(top.mul(topLift)).add(cham.mul(0.12)).add(slope.mul(slopeLift));
  const relief = side.mul(sideRelief).add(top.mul(float(1).sub(tile))).add(slope.mul(slopeRelief));
  return {
    shade, lift, relief, glow: downlight.mul(under),
    stencil: side.mul(stencil).add(slope.mul(chevron)),
    hazard: side.mul(hz).add(slope.mul(nose).mul(panels)),
    stripe: side.mul(stripe).add(slope.mul(slopeStripe)),
  };
}

/** A box's colour with faceDetail's paint on it: numbers and arrows in a tone of its own colour (dark on a pale box, pale on a dark one), hazard stripes yellow and charcoal. */
export function paintFace(albedo, base, fd) {
  const lum = dot(base, vec3(0.2126, 0.7152, 0.0722));
  const ink = mix(mix(base, vec3(1), 0.72), base.mul(0.38), step(0.28, lum));
  let c = mix(albedo, ink, fd.stencil.mul(0.85));
  const hz = mix(vec3(0.07, 0.07, 0.075), vec3(0.95, 0.72, 0.08), fd.stripe);
  c = mix(c, hz, fd.hazard.mul(0.92));
  return c;
}

/**
 * 1 along a face's outer edges (the top and upright arrises of a side, the rim of a top or
 * slope), soft over `wide` metres: for edges drawn in light (Synthwave's neon trim). The
 * foot of a side is left dark: it stands on the floor.
 */
export function edgeLines(f, ftype, wide = 0.06) {
  const u = f.x, v = f.y, W = f.z, H = f.w;
  const side = is(ftype, 0), flat = is(ftype, 1).add(is(ftype, 5));
  const dSide = min(min(u, W.sub(u)), H.sub(v));
  const dFlat = min(min(u, W.sub(u)), min(v, H.sub(v)));
  // A box's chamfers are its edges: they glow whole.
  return float(1).sub(smoothstep(wide * 0.4, wide, dSide)).mul(side).add(float(1).sub(smoothstep(wide * 0.4, wide, dFlat)).mul(flat)).add(is(ftype, 2)).add(is(ftype, 3));
}

/**
 * The faint rim of the horizon's colour round a surface seen edge-on (an emissive term):
 * it lifts a dark wall off a dark backdrop. N, the world normal; `k`, how strong.
 */
export function rimLight(N, k = 0.06) {
  const V = normalize(cameraPosition.sub(positionWorld));
  const f = float(1).sub(abs(dot(N, V))).pow(3);
  return vec3(U.horizon).mul(f.mul(k));
}

// ----- the floor's contact shadow: a top-down map of where the solids stand -----
/**
 * A small top-down map of how much of the ground round each point is covered by a solid
 * standing on it, blurred: the floor darkens toward each wall's foot. `solids` are the
 * level's ({ x, z, w, d, y, h, yaw, sides }) with `inside(s, x, z)` testing a footprint.
 * Returns { tex, origin: [x0, z0], size: [sx, sz] } or null.
 */
export function bakeContact(solids, inside, bounds) {
  const C = 0.25, pad = 6;
  const x0 = bounds.minX - pad, z0 = bounds.minZ - pad;
  const sx = bounds.maxX - bounds.minX + 2 * pad, sz = bounds.maxZ - bounds.minZ + 2 * pad;
  if (!(sx > 0 && sz > 0)) return null;
  const k = Math.max(1, Math.max(sx, sz) / C / 1024); // at most 1024 a side
  const c = C * k, NX = Math.ceil(sx / c), NZ = Math.ceil(sz / c);
  let f = new Float32Array(NX * NZ);
  for (const s of solids) {
    if (!s.f || (s.y0 ?? 0) > 0.3 || s.top - (s.y0 ?? 0) < 0.4) continue;
    const i0 = Math.max(0, Math.floor((s.x0 - x0) / c)), i1 = Math.min(NX - 1, Math.ceil((s.x1 - x0) / c));
    const j0 = Math.max(0, Math.floor((s.z0 - z0) / c)), j1 = Math.min(NZ - 1, Math.ceil((s.z1 - z0) / c));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5) * c, z = z0 + (j + 0.5) * c;
      if (inside(s.f, x, z)) f[j * NX + i] = 1;
    }
  }
  const R = Math.max(1, Math.round(0.6 / c));
  const blur = (src, dx, dy) => {
    const out = new Float32Array(NX * NZ);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      let sum = 0;
      for (let q = -R; q <= R; q++) {
        const ii = Math.max(0, Math.min(NX - 1, i + q * dx)), jj = Math.max(0, Math.min(NZ - 1, j + q * dy));
        sum += src[jj * NX + ii];
      }
      out[j * NX + i] = sum / (2 * R + 1);
    }
    return out;
  };
  for (let p = 0; p < 2; p++) f = blur(blur(f, 1, 0), 0, 1);
  const data = new Uint8Array(NX * NZ * 4);
  for (let i = 0; i < NX * NZ; i++) { const v = Math.round(Math.min(1, f[i]) * 255); data[i * 4] = v; data[i * 4 + 1] = v; data[i * 4 + 2] = v; data[i * 4 + 3] = 255; }
  const tex = new THREE.DataTexture(data, NX, NZ, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return { tex, origin: [x0, z0], size: [NX * c, NZ * c] };
}

/** How much of the ground round world point `wp` (xz) a solid covers (0..1), from bakeContact's map. */
export function contactAt(map, wp) {
  if (!map) return float(0);
  return texture(map.tex, wp.sub(vec2(...map.origin)).div(vec2(...map.size))).r;
}

/**
 * The ground's detail at world point `wp` (xz), `dist` from the eye, for a paved floor of 4 m
 * slabs. Returns { shade, lift, joint (0..1) }: shade multiplies the ground's colour, lift
 * brightens it (a joint's lit edge).
 */
export function floorDetail(wp, dist) {
  const fine = smoothstep(60, 10, dist), close = smoothstep(26, 5, dist);
  const fw = max(fwidth(wp.x), fwidth(wp.y)).max(1e-4);
  const seen = (m) => smoothstep(6, 16, float(m).div(fw));
  const cell = floor(wp.div(4)), h = hash21(cell);
  const p = fract(wp.div(4)).mul(4); // metres across the slab
  const toE = min(min(p.x, float(4).sub(p.x)), min(p.y, float(4).sub(p.y)));
  // Joints at least about a pixel wide, as long as a slab is big enough on screen to tell apart.
  const joint = line(toE, 0.035, fw).mul(seen(4));
  // The bevel: the slab's edge a little paler just inside its joint.
  const bevel = band(toE, 0.05, 0.13, 0.02).mul(fine);
  // A third of the slabs are laid as four tiles; a few carry a grate.
  const split = step(0.66, h);
  const q = fract(wp.div(2)).mul(2), toT = min(min(q.x, float(2).sub(q.x)), min(q.y, float(2).sub(q.y)));
  const tileJ = line(toT, 0.018, fw).mul(split).mul(seen(2));
  const th = hash21(floor(wp.div(2)).add(5.3));
  let grate = float(0), bars = float(0);
  if (HIGH) {
    const g = step(h, 0.06);
    const c = abs(p.sub(2));
    const inR = step(max(c.x, c.y), 0.7);
    grate = g.mul(inR).mul(close);
    bars = smoothstep(0.35, 0.5, fract(p.x.div(0.1))).mul(step(max(c.x, c.y), 0.62));
  }
  const frame = band(max(abs(p.x.sub(2)), abs(p.y.sub(2))), 0.62, 0.72, 0.01);
  // Colour-blocked: each slab its own shade, a few a full step lighter or darker, so the
  // paving reads as laid slabs from across the yard and not as one grey.
  const block = h.sub(0.5).mul(0.12).add(step(0.86, h).mul(0.07)).sub(step(h, 0.12).mul(0.06));
  const shade = mix(float(1), block.add(1), seen(4))
    .mul(float(1).add(th.sub(0.5).mul(0.07).mul(split).mul(seen(2))))
    .mul(float(1).sub(joint.mul(0.42)))
    .mul(float(1).sub(tileJ.mul(0.24)))
    .mul(float(1).sub(grate.mul(float(0.45).sub(bars.mul(0.3)))));
  const lift = bevel.mul(0.07).add(grate.mul(frame).mul(0.1));
  return { shade, lift, joint: max(joint, tileJ) };
}

// ----- scenery: the families a facet of it can be made of -----
/** The families, by number (the scenery writer's `kind`). */
export const KIND = { plain: 0, rock: 1, steel: 2, snowrock: 3, sand: 4, brick: 5, concrete: 6, windows: 7, basalt: 8, bone: 9, neon: 10 };

/**
 * A scenery facet's colour before light, by its family. `alb` the facet's own colour, P the
 * world position, N the world normal, `kind` the family (a float node). Returns { albedo,
 * glow (light it gives off by itself), gloss (0..1, how much it catches the key light) }.
 */
export function sceneryAlbedo(alb, P, N, kind, { snowLine = 60, dist, winCol = vec3(1.0, 0.82, 0.55) }) {
  const fine = smoothstep(400, 60, dist);
  const An = abs(N);
  // Triplanar coordinates for noise (each face takes the two axes it lies along), and a
  // cheaper single lookup far off.
  const tri = (s, ch) => {
    const a = noise(P.zy.mul(s)), b = noise(P.xz.mul(s)), c = noise(P.xy.mul(s));
    const w = An.div(An.x.add(An.y).add(An.z).add(1e-4));
    return a[ch].mul(w.x).add(b[ch].mul(w.y)).add(c[ch].mul(w.z));
  };
  const coarse = HIGH ? tri(0.018, "r") : noise(P.xz.mul(0.018)).r;
  const grain = HIGH ? tri(0.11, "g") : noise(P.xz.mul(0.11)).g;
  // Strata: bands across the height, bent by noise, each its own shade.
  const warp = noise(vec2(P.x.add(P.z).mul(0.004), P.y.mul(0.01))).r.mul(10);
  const sy = P.y.add(warp).div(3.2);
  const layer = hash21(vec2(floor(sy), 3.7));
  const strata = layer.sub(0.5).mul(0.28).add(float(1).sub(smoothstep(0.85, 1, fract(sy)).mul(0.18)));
  // Broad beds (11 m) that still read from far off, where the 3 m strata blur together;
  // and on steep faces, erosion gullies: narrow dark grooves running down the fall line,
  // each with a lit lip, so a mesa's or a crater's face reads carved, not flat.
  const bed = hash21(vec2(floor(P.y.add(warp).div(11)), 9.1)).sub(0.5).mul(0.24).add(1);
  const alongR = select(An.x.greaterThan(An.z), P.z, P.x);
  const gq = noise(vec2(alongR.mul(0.045), P.y.mul(0.0035).add(coarse.mul(0.4)))).g;
  const steep = smoothstep(0.55, 0.25, An.y);
  const gully = smoothstep(0.62, 0.74, gq).mul(0.3).sub(smoothstep(0.56, 0.62, gq).mul(smoothstep(0.66, 0.62, gq)).mul(0.1)).mul(steep);
  // Rock: banded, mottled, carved.
  const rock = alb.mul(strata).mul(bed).mul(float(1).sub(gully)).mul(coarse.mul(0.3).add(0.85)).mul(mix(float(1), grain.mul(0.16).add(0.92), fine));
  // Basalt: columns (vertical joints), less banding, warm grey.
  const col = abs(fract(select(An.x.greaterThan(An.z), P.z, P.x).mul(0.42).add(coarse.mul(0.35))).sub(0.5));
  const basalt = alb.mul(coarse.mul(0.28).add(0.86)).mul(float(1).sub(smoothstep(0.44, 0.5, col).mul(0.2).mul(smoothstep(160, 40, dist)).mul(smoothstep(0.5, 0.2, An.y)))).mul(mix(float(1), strata, 0.4));
  // Snow on rock: on any slope gentle enough to hold it (its edge ragged by noise, and
  // streaked down the fall line so the rock shows in ribs), more of it the higher up.
  const fall = noise(vec2(P.x.add(P.z).mul(0.11), P.y.mul(0.02))).r;
  const holds = smoothstep(0.53, 0.58, N.y.add(coarse.sub(0.5).mul(0.2)).add(fall.sub(0.5).mul(0.28)));
  const high = smoothstep(snowLine * 0.6, snowLine * 1.1, P.y.add(coarse.sub(0.5).mul(snowLine * 0.4)));
  const snowAmt = clamp(max(holds.mul(smoothstep(snowLine * 0.05, snowLine * 0.3, P.y)), high.mul(smoothstep(0.3, 0.42, N.y))), 0, 1);
  const snowCol = vec3(0.93, 0.955, 0.985).mul(grain.mul(0.04).add(0.97));
  const snowrock = mix(rock, snowCol, snowAmt);
  // Sand: pale on crests, ripples across the wind, warmer in the troughs.
  // Two sizes of ripple, the big ones bold enough to read from the yard (a dune's face is
  // otherwise one flat tan), the troughs a warmer, deeper shade than the crests.
  const rip = sin(P.x.mul(0.92).add(P.z.mul(0.38)).mul(0.9).add(coarse.mul(14))).mul(0.5).add(0.5);
  const swell = sin(P.x.mul(0.92).add(P.z.mul(0.38)).mul(0.16).add(coarse.mul(9))).mul(0.5).add(0.5);
  const sand = mix(alb.mul(vec3(0.86, 0.8, 0.74)), alb.mul(1.06), swell.mul(0.6).add(rip.mul(0.4).mul(fine)))
    .mul(grain.mul(0.08).add(0.96)).mul(coarse.mul(0.12).add(0.94));
  // Brick: courses 0.9 m (it's far off), each brick its own tone, soot climbing from the foot.
  const row = floor(P.y.div(0.9));
  const along = select(An.x.greaterThan(An.z), P.z, P.x);
  const bu = fract(along.div(2.2).add(row.mul(0.5))), bv = fract(P.y.div(0.9));
  const mortar = max(smoothstep(0.06, 0.02, bu), smoothstep(0.1, 0.03, bv)).mul(fine);
  const bt = hash21(vec2(floor(along.div(2.2).add(row.mul(0.5))), row));
  const soot = smoothstep(0.35, 0.8, coarse).mul(0.35);
  // Far off the bricks are too small to see: dark courses every 6 m, and soot streaking down.
  const course = smoothstep(0.9, 0.95, fract(P.y.div(6))).mul(0.22);
  const streak = smoothstep(0.45, 0.8, noise(vec2(along.mul(0.08), P.y.mul(0.008))).g).mul(0.25);
  const brick = alb.mul(bt.mul(0.18).add(0.9)).mul(float(1).sub(mortar.mul(0.35))).mul(float(1).sub(soot)).mul(float(1).sub(course)).mul(float(1).sub(streak));
  // Painted steel: clean, a faint mottle; it catches the key light (gloss).
  const steel = alb.mul(grain.mul(0.06).add(0.97));
  // Concrete: board-marked courses and a faint stain under each.
  const lift = fract(P.y.div(1.2));
  const concrete = alb.mul(coarse.mul(0.14).add(0.93)).mul(float(1).sub(smoothstep(0.03, 0.0, lift).mul(0.18).mul(fine)));
  // Windows: a grid of panes, some lit.
  const wu = fract(along.div(1.6)), wv = fract(P.y.div(2.2));
  const pane = step(0.18, wu).mul(step(wu, 0.82)).mul(step(0.25, wv)).mul(step(wv, 0.75));
  const litPane = step(0.45, hash21(vec2(floor(along.div(1.6)), floor(P.y.div(2.2))).add(1.7)));
  const windows = mix(alb, alb.mul(0.4), pane);
  // Bone: smooth, pale, faint pits.
  const bone = alb.mul(grain.mul(0.08).add(0.95)).mul(coarse.mul(0.1).add(0.95));
  // Neon: a dark surface with a grid of light draped over it from above (10 m squares),
  // each line about a pixel and a half wide, fading out before the squares get too small to
  // tell apart; its colour is the facet's.
  const nq = P.xz.div(10), gw = fwidth(nq).max(1e-4);
  const gd = abs(fract(nq).sub(0.5)).mul(-1).add(0.5).div(gw); // distance to the nearest line, in pixels
  const gridLine = float(1).sub(smoothstep(0.6, 1.6, min(gd.x, gd.y))).mul(float(1).sub(smoothstep(0.12, 0.35, max(gw.x, gw.y))));
  const neon = alb.mul(0.1);
  const k = (n) => is(kind, n);
  const albedo = alb.mul(k(0))
    .add(rock.mul(k(1))).add(steel.mul(k(2))).add(snowrock.mul(k(3))).add(sand.mul(k(4)))
    .add(brick.mul(k(5))).add(concrete.mul(k(6))).add(windows.mul(k(7))).add(basalt.mul(k(8))).add(bone.mul(k(9))).add(neon.mul(k(10)));
  const glow = winCol.mul(pane.mul(litPane).mul(0.9)).mul(k(7)).add(alb.mul(gridLine.mul(1.3).add(0.04)).mul(k(10)));
  const gloss = k(2).add(snowAmt.mul(k(3)).mul(0.35)).add(k(9).mul(0.3));
  return { albedo, glow, gloss, snow: snowAmt.mul(k(3)) };
}

/**
 * Aerial perspective for scenery: colour `col` at world point P fades with distance toward
 * the horizon's colour low down and the sky's higher up, thicker near the ground than above
 * it, so far ridges stand paler and bluer than near ones and the skyline reads in layers.
 * `haze`: the level's own haze density; `floorK`: the least density (so a level with no
 * haze still has some depth); `low`: how much thicker the air is at the foot.
 */
export function aerial(col, P, { floorK = 0.0016, low = 0.6, sky = true, hazeK = 0.4 } = {}) {
  const d = length(P.sub(cameraPosition));
  const k = max(U.haze.mul(hazeK), float(floorK));
  const thick = float(1).add(smoothstep(60, 0, P.y).mul(low));
  const a = float(1).sub(exp(d.mul(k).mul(thick).negate()));
  const up = clamp(P.y.sub(cameraPosition.y).div(d.max(1)), 0, 1);
  const tint = sky ? mix(vec3(U.horizon), mix(vec3(U.horizon), vec3(U.sky), 0.5), smoothstep(0.05, 0.4, up)) : vec3(U.horizon);
  return mix(col, tint, clamp(a, 0, 0.92));
}

/** A Blinn glint of the key light on a facet (painted steel, wet rock), `gloss` 0..1. */
export function keyGlint(N, P, gloss, power = 40) {
  const V = normalize(cameraPosition.sub(P));
  const L = normalize(U.dirToward[0]);
  const Hh = normalize(V.add(L));
  const s = max(dot(N, Hh), 0).pow(power);
  return vec3(U.dirColor[0]).mul(s.mul(gloss).mul(0.35));
}

