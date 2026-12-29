// The open sea ("scenery": "ocean") and the drilling derricks of a level's quakes.
//
// - The sea: one mesh where the floor would be, a polar grid fine near the arena and coarse
//   out to the horizon, its vertices lifted by a few Gerstner swells (25 to 65 m long, up to
//   about 2.5 m high together) that die away far out, where the haze has the water anyway.
//   Its mean level is SEA_LEVEL; the level's kill zone reaches above it, so whatever falls
//   in is gone. Each pixel works out the swells' normal again, with fine chop from noise,
//   and is coloured as deep water (the level's "ground") that mirrors the sky by Fresnel
//   (the level's own sky and horizon), a glint toward the first light (a path of light
//   across the swells when it is low: a sunset), white foam on the crests and round the
//   rig's legs, and rings of foam where something fell in. It takes the shadows.
// - The sky over the sea: stars as the sky darkens (the level's colours, or its cycle's
//   night), and the first light's disc low over the water: a sun, paling to a moon at night.
// - The rig: steel legs standing in the sea under the lowest floor of the level's solids,
//   braced, rust-streaked and dark where the swells wash them, and a bundle of conductor
//   pipes down the middle.
// - A derrick over each quake with "drill": a lattice tower with its crown, the travelling
//   block, and the kelly and drill string turning down its middle. For the 2 s before each
//   shock (on the match clock, as the simulation's quake: the first at "first", then every
//   "every" seconds) it winds up, spinning faster, lowering, the rotary table glowing and
//   throwing sparks, with a rising whine; then it slams down and judders through the shock,
//   and draws back up.
// atmosphere.js builds these and calls update each frame; main.js shakes `rig` with the
// level when a quake goes off (event 23).
import * as THREE from "three/webgpu";
import {
  float, vec2, vec3, sin, cos, dot, normalize, mix, smoothstep, max, min, abs, length, clamp, pow, positionLocal, positionWorld, cameraPosition,
  transformNormalToView, uniform, attribute, uv, instanceIndex, fract, floor as tslFloor, step, atan, exp, normalWorld, hash, select,
} from "three/tsl";
import { T, U, look, noise, hash21, hash22, skyColor, lightSum } from "./shared.js";

/** The sea's mean level (m). The level's kill zone should reach above it. */
export const SEA_LEVEL = 1.2;
/** A HECTOR that dies lower than this over the sea went into it: a splash, not a blast. */
export const SEA_DEATH = SEA_LEVEL + 5;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const lin = (hex) => new THREE.Color(hex).toArray();

// The swells: [heading (radians), wavelength (m), height (m), steepness]. Deep water: a
// wave of length L runs at sqrt(g L / 2 pi), so the long ones roll by slowly.
const WAVES = [[0.35, 72, 1.35, 0.6], [-0.5, 45, 0.8, 0.6], [1.2, 28, 0.4, 0.6], [-1.3, 17, 0.2, 0.5], [2.4, 11, 0.1, 0.4]];
const AMP = WAVES.reduce((s, w) => s + w[2], 0);

/** The swells at world xz (a vec2 node), scaled by `fade`: their displacement and normal. */
function swell(xz, fade) {
  let dx = float(0), dy = float(0), dz = float(0), nx = float(0), ny = float(0), nz = float(0);
  for (const [ang, L, A, Q] of WAVES) {
    const d = [Math.cos(ang), Math.sin(ang)], k = (2 * Math.PI) / L, w = Math.sqrt(9.8 * k);
    const ph = xz.x.mul(d[0] * k).add(xz.y.mul(d[1] * k)).sub(T.mul(w));
    const c = cos(ph), s = sin(ph), a = fade.mul(A);
    dx = dx.add(c.mul(a.mul(Q * d[0])));
    dz = dz.add(c.mul(a.mul(Q * d[1])));
    dy = dy.add(s.mul(a));
    nx = nx.add(c.mul(a.mul(d[0] * k)));
    nz = nz.add(c.mul(a.mul(d[1] * k)));
    ny = ny.add(s.mul(a.mul(Q * k)));
  }
  return { disp: vec3(dx, dy, dz), normal: normalize(vec3(nx.negate(), float(1).sub(ny), nz.negate())) };
}

// The chop: short wind waves that only tilt the surface (no lift), each [heading, wavelength
// m, slope]. Crisp crests in rows, where noise made blotches.
const RIPPLES = [[0.2, 6.3, 0.05], [-0.7, 4.1, 0.045], [1.0, 3.3, 0.04], [-1.6, 2.4, 0.035], [2.3, 1.9, 0.03], [0.6, 1.45, 0.026], [-2.6, 1.15, 0.022], [1.9, 0.9, 0.018]];

/** The chop's tilt at world xz (a vec2 node): a vec2 to add to the normal's x and z. */
function chopTilt(xz) {
  let tx = float(0), tz = float(0);
  for (const [ang, L, S] of RIPPLES) {
    const d = [Math.cos(ang), Math.sin(ang)], k = (2 * Math.PI) / L, w = Math.sqrt(9.8 * k);
    // A sharper crest than a sine: the slope of (1 - cos)^1.5, peaked where the wave tops.
    const ph = xz.x.mul(d[0] * k).add(xz.y.mul(d[1] * k)).sub(T.mul(w));
    const sl = sin(ph).mul(cos(ph.mul(0.5)).abs().pow(0.6)).mul(S);
    tx = tx.add(sl.mul(d[0]));
    tz = tz.add(sl.mul(d[1]));
  }
  return vec2(tx, tz);
}

/** The sea's surface height at world (x, z) at time t (s), the swells only, for effects. */
export function seaHeight(x, z, t) {
  let y = SEA_LEVEL;
  for (const [ang, L, A] of WAVES) {
    const k = (2 * Math.PI) / L, w = Math.sqrt(9.8 * k);
    y += Math.sin(x * Math.cos(ang) * k + z * Math.sin(ang) * k - t * w) * A;
  }
  return y;
}

/** A disc of rings, fine in the middle and coarse at the edge, facing up. */
function polarGrid(rings, segs, rMax) {
  const pos = [], idx = [];
  for (let i = 0; i <= rings; i++) {
    const r = rMax * Math.pow(i / rings, 2.4);
    for (let j = 0; j < segs; j++) { const t = (j / segs) * Math.PI * 2; pos.push(Math.cos(t) * r, 0, Math.sin(t) * r); }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
    const a = i * segs + j, b = i * segs + ((j + 1) % segs), c = (i + 1) * segs + j, d = (i + 1) * segs + ((j + 1) % segs);
    idx.push(a, b, c, b, d, c); // seen from above, anticlockwise turns from +x toward -z... checked below
  }
  // Make sure the triangles face up (a lit material draws only its front).
  const p = (k) => V3(pos[k * 3], 0, pos[k * 3 + 2]);
  const n = V3().crossVectors(p(idx[segs * 6 + 1]).sub(p(idx[segs * 6])), p(idx[segs * 6 + 2]).sub(p(idx[segs * 6])));
  if (n.y < 0) for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(V3(0, 0, 0), rMax);
  return g;
}

/** How dark the sky is, 0 (day) to 1 (night): stars come out with it. */
function darkness() {
  const lum = dot(vec3(U.sky), vec3(0.3, 0.55, 0.15));
  return smoothstep(0.16, 0.025, lum);
}

/** The sky over the sea along `v` (unit), on top of its colour `c`: stars, and the first light's disc. */
export function oceanSky(v, c) {
  const up = v.y, dark = darkness();
  // Stars: one cell in thirty has one, twinkling; brighter ones rarer.
  const p = vec2(atan(v.z, v.x).mul(90), up.mul(140));
  const cell = tslFloor(p), h = hash22(cell);
  const d = length(fract(p).sub(h.mul(0.7).add(0.15)));
  const lit = step(0.962, hash21(cell.add(17.3)));
  const big = step(0.993, hash21(cell.add(3.1))).mul(1.6).add(1);
  const twinkle = sin(T.mul(h.x.mul(3).add(1)).add(h.y.mul(40))).mul(0.3).add(0.7);
  const star = smoothstep(0.08, 0.0, d).mul(lit).mul(big).mul(twinkle).mul(smoothstep(0.03, 0.25, up)).mul(dark);
  // The first light low over the sea: a sun, a pale moon once it's dark.
  const L = U.dirToward[0];
  const cosA = dot(v, normalize(L));
  const above = smoothstep(-0.01, 0.02, up);
  const disc = smoothstep(0.99955, 0.99975, cosA).mul(above);
  const sunC = vec3(U.dirColor[0]).mul(1.0 / Math.PI);
  const sunTint = mix(sunC.mul(2.2).add(vec3(0.6, 0.45, 0.25)), vec3(0.9, 0.93, 1.0).mul(1.6), dark);
  const halo = pow(max(cosA, 0), 18).mul(0.35).add(pow(max(cosA, 0), 300).mul(0.6)).mul(above).mul(mix(float(1), float(0.25), dark));
  return c.add(vec3(0.85, 0.88, 1.0).mul(star).mul(1.3)).add(sunTint.mul(halo).mul(0.6)).add(sunTint.mul(disc).mul(2.2));
}

/**
 * The sea and the rig's legs. `cx`, `cz`: the yard's middle. Returns { water, rig: the
 * group of what stands in the sea (shaken with the level), splash(pos), update() }.
 */
export function buildOcean(scene, { cx, cz, makeWriter, rig }) {
  // ----- where the rig stands: the lowest floor of the level's solids, well clear of the sea -----
  const raised = look.solids.filter((s) => (s.y ?? 0) >= 6);
  let legs = [], bottom = 0, rcx = cx, rcz = cz, R = 0;
  if (raised.length) {
    bottom = Math.min(...raised.map((s) => s.y ?? 0));
    const floor = raised.filter((s) => (s.y ?? 0) < bottom + 0.5);
    rcx = floor.reduce((a, s) => a + s.x, 0) / floor.length;
    rcz = floor.reduce((a, s) => a + s.z, 0) / floor.length;
    R = Math.max(...floor.map((s) => Math.hypot(s.x - rcx, s.z - rcz) + Math.max(s.w ?? 1, s.d ?? 1) / 2));
    const n = R > 30 ? 8 : 6, lr = R * 0.6;
    for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2 + Math.PI / n; legs.push([rcx + Math.sin(t) * lr, rcz + Math.cos(t) * lr]); }
  }
  const LEG_R = 1.05;

  // ----- the water -----
  const splashes = Array.from({ length: 4 }, () => uniform(new THREE.Vector4(0, 0, -100, 0)));
  const SPLASH_N = 320;
  let nextSplash = 0, sprayCam = null;
  const m = new THREE.MeshLambertNodeMaterial();
  const centre = vec2(cx, cz);
  {
    const local = positionLocal;
    const fadeV = smoothstep(480, 220, length(local.xz));
    m.positionNode = local.add(swell(local.xz.add(centre), fadeV).disp);
    const xz = positionWorld.xz;
    const toEye = cameraPosition.sub(positionWorld);
    const dist = length(toEye);
    const fade = smoothstep(480, 220, length(xz.sub(centre)));
    let n = swell(xz, fade).normal;
    const near = smoothstep(160, 12, dist);
    // The chop, fading out with distance (far off it would only shimmer), and a little broad
    // noise so the rows of ripples aren't too regular.
    const c1 = noise(xz.mul(0.05).add(vec2(T.mul(0.01), T.mul(0.006))));
    const chop = chopTilt(xz).mul(near.mul(c1.r.mul(0.9).add(0.55))).add(vec2(c1.g.sub(0.5), c1.b.sub(0.5)).mul(0.03));
    n = normalize(n.add(vec3(chop.x, 0, chop.y)));
    m.normalNode = transformNormalToView(n);
    const h = positionWorld.y.sub(SEA_LEVEL);
    const V = normalize(toEye), ndv = clamp(dot(n, V), 0, 1);
    const R0 = n.mul(dot(n, V).mul(2)).sub(V);
    // Reflections look a little up the sky, not along the horizon: the swells' faces tilt, and
    // the horizon's band alone made a sunset sea one sheet of orange.
    const Rs = normalize(vec3(R0.x, max(R0.y, 0.07), R0.z));
    const fres = float(1).sub(ndv).pow(5).mul(0.96).add(0.035);
    const L = normalize(U.dirToward[0]), sunC = vec3(U.dirColor[0]).mul(1.0 / Math.PI);
    const rl = max(dot(Rs, L), 0);
    const sunUp = smoothstep(-0.06, 0.04, L.y);
    const glint = pow(rl, 600).mul(16).add(pow(rl, 70).mul(1.6)).add(pow(rl, 10).mul(0.06)).mul(sunUp).mul(mix(float(1), float(0.35), darkness()));
    // Foam: on the highest crests, streaked by noise; round each leg where the swells break on it; and the splashes' rings.
    const fn = noise(xz.mul(0.21).add(vec2(T.mul(0.012), 0))).g.mul(0.6).add(noise(xz.mul(0.7).sub(vec2(0, T.mul(0.03)))).r.mul(0.4));
    let foam = smoothstep(0.88, 1.08, h.div(AMP).mul(0.8).add(fn.mul(0.45))).mul(fade).mul(0.85);
    for (const [lx, lz] of legs) {
      const dl = length(xz.sub(vec2(lx, lz)));
      foam = max(foam, smoothstep(LEG_R + 2.6, LEG_R + 0.2, dl).mul(smoothstep(0.25, 0.65, fn)).mul(0.9));
    }
    for (const s of splashes) {
      const age = T.sub(s.z), ds = length(xz.sub(s.xy));
      const r = age.mul(3.2).add(0.8);
      const live = step(0, age).mul(exp(age.mul(-0.45)));
      foam = max(foam, smoothstep(1.6, 0.0, abs(ds.sub(r))).mul(live).mul(smoothstep(0.2, 0.6, fn).mul(0.7).add(0.3)));
      foam = max(foam, smoothstep(r, r.mul(0.3), ds).mul(live).mul(exp(age.mul(-0.9))).mul(fn.mul(0.6).add(0.4)));
    }
    foam = clamp(foam, 0, 1);
    const deep = vec3(U.ground);
    // The water's body: deep and dark, a little lighter and greener up the faces of the swells.
    const body = deep.mul(clamp(h.mul(0.12).add(0.75), 0.5, 1.2)).add(vec3(0.0, 0.02, 0.015).mul(smoothstep(0, 2, h)));
    m.colorNode = mix(body.mul(0.3), vec3(0.82, 0.86, 0.9), foam);
    // Light through the thin crests: looking toward the light, a swell's top glows sea-green.
    const Lf = normalize(vec3(L.x, 0, L.z).add(vec3(0.0001, 0, 0)));
    const through = clamp(dot(V.negate(), Lf), 0, 1).pow(3).mul(smoothstep(-0.2, AMP * 0.8, h)).mul(sunUp).mul(mix(float(1), float(0.3), darkness()));
    const sss = vec3(0.1, 0.55, 0.45).mul(sunC).mul(through).mul(1.6);
    const sky = skyColor(Rs);
    m.emissiveNode = sky.mul(fres.mul(0.5)).mul(float(1).sub(foam.mul(0.8))).add(sunC.mul(glint).mul(float(1).sub(foam))).add(body.mul(0.45).add(sss).mul(float(1).sub(foam)));
  }
  const water = new THREE.Mesh(polarGrid(140, 256, 860), m); // inside the camera's far plane (900 m)
  water.position.set(cx, SEA_LEVEL, cz);
  water.receiveShadow = true;
  water.frustumCulled = false;
  water.renderOrder = -2;
  scene.add(water);

  // ----- the rig's legs, bracing and conductors -----
  if (legs.length) {
    const w = makeWriter();
    const steel = lin("#8a8f8c"), yellow = lin("#b89a3a"), dark = lin("#3a3d3c");
    const top = bottom - 0.02, braceLo = 6.2, braceHi = bottom - 2.6;
    for (const [lx, lz] of legs) {
      w.frustum(lx, lz, -8, top - 1.2, LEG_R, LEG_R, 12, 0, { col: yellow }, false);
      w.frustum(lx, lz, top - 1.2, top, LEG_R, LEG_R * 1.6, 12, 0, { col: steel }); // the leg's head, flaring under the deck
    }
    for (let i = 0; i < legs.length; i++) {
      const [ax, az] = legs[i], [bx, bz] = legs[(i + 1) % legs.length];
      for (const y of [braceLo, braceHi]) w.beam(V3(ax, y, az), V3(bx, y, bz), 0.5, { col: steel });
      w.beam(V3(ax, braceLo, az), V3(bx, braceHi, bz), 0.34, { col: steel });
      w.beam(V3(bx, braceLo, bz), V3(ax, braceHi, az), 0.34, { col: steel });
      // A spoke in to the conductors in the middle.
      w.beam(V3(ax, braceHi, az), V3(rcx, braceHi, rcz), 0.34, { col: steel });
    }
    for (const [ox, oz] of [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7], [0.5, 0.5]]) w.frustum(rcx + ox, rcz + oz, -6, top, 0.26, 0.26, 8, 0, { col: dark }, true);
    w.frustum(rcx, rcz, braceHi - 0.3, braceHi + 0.3, 1.5, 1.5, 8, 0, { col: steel }); // the conductors' guide
    const rm = new THREE.MeshBasicNodeMaterial();
    const alb = attribute("aColor", "vec3");
    const P = positionWorld;
    // Rust running down from the joints in streaks; below the swells' reach, wet, dark and weedy.
    const streak = noise(vec2(P.x.add(P.z).mul(0.45), P.y.mul(0.035))).r.mul(0.7).add(noise(vec2(P.x.sub(P.z).mul(1.3), P.y.mul(0.09))).g.mul(0.3));
    const rust = smoothstep(0.5, 0.78, streak);
    const wet = smoothstep(SEA_LEVEL + AMP + 1.5, SEA_LEVEL + 0.5, P.y);
    let col = mix(alb, vec3(0.33, 0.14, 0.06), rust.mul(0.75));
    col = mix(col, vec3(0.05, 0.075, 0.06), wet.mul(0.85));
    rm.colorNode = col.mul(lightSum(normalWorld));
    const mesh = new THREE.Mesh(w.build(), rm);
    mesh.frustumCulled = false;
    rig.add(mesh);
  }

  // ----- the splash: what a HECTOR going into the sea throws up -----
  // Each splash slot has SPLASH_N sprites of four kinds, by their place in it: a crown of
  // drops thrown up and out round the hole, the jet that comes up out of it a moment later
  // as it closes, fine spray flung wide and fast, and mist that hangs and drifts. Drops are
  // streaks drawn along their own motion; all fall as anything does (9.8 m/s²) and are gone
  // where they meet the water again. Lit by the level's lights, a touch of the sky in them.
  {
    const N = SPLASH_N;
    const sm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    const id = instanceIndex.toFloat();
    const slot = tslFloor(id.div(N)), j = id.sub(slot.mul(N)).div(N); // 0..1 within the slot: which kind
    const s = select(slot.lessThan(0.5), splashes[0], select(slot.lessThan(1.5), splashes[1], select(slot.lessThan(2.5), splashes[2], splashes[3])));
    const hh = vec3(hash(id.add(17)), hash(id.add(71)), hash(id.add(131))), h4 = hash(id.add(301));
    const crown = step(j, 0.36), fine = step(0.36, j).mul(step(j, 0.6)), jet = step(0.6, j).mul(step(j, 0.72));
    const bloom = step(0.72, j).mul(step(j, 0.87)), mist = step(0.87, j), puffy = bloom.add(mist);
    const pick = (c, f, je, bl, mi) => crown.mul(c).add(fine.mul(f)).add(jet.mul(je)).add(bloom.mul(bl)).add(mist.mul(mi));
    // When each starts (the jet waits for the hole to close, the mist for the spray), how fast it goes out and up.
    const delay = pick(0, 0, hh.x.mul(0.15).add(0.3), hh.x.mul(0.06), hh.x.mul(0.3).add(0.1));
    const age = T.sub(s.z).sub(delay);
    const ang = hh.y.mul(Math.PI * 2);
    const outV = pick(hh.z.mul(2.5).add(2.5), hh.z.mul(4.5).add(4.5), hh.z.mul(0.25), hh.z.mul(1.2).add(0.3), hh.z.mul(1.4).add(0.6));
    const upV = pick(h4.mul(3).add(4), h4.mul(5).add(2), h4.mul(5).add(8), h4.mul(2.5).add(1.5), h4.mul(1.2).add(1.4));
    const grav = pick(9.8, 9.8, 9.8, 9.8, 0.9);
    const r0 = pick(0.9, 0.6, hh.z.mul(0.3), hh.z.mul(0.8), 1.0); // where round the hole it starts
    const dir = vec2(cos(ang), sin(ang));
    const outAt = r0.add(outV.mul(age));
    const y0 = s.w;
    const at = vec3(s.x.add(dir.x.mul(outAt)), y0.add(mist.mul(1.2)).add(upV.mul(age)).sub(grav.mul(0.5).mul(age).mul(age)), s.y.add(dir.y.mul(outAt)));
    const vel = vec3(dir.x.mul(outV), upV.sub(grav.mul(age)), dir.y.mul(outV));
    const life = pick(2.2, 2.0, 2.4, 1.4, 2.4);
    const live = step(0, age).mul(step(age, life)).mul(max(mist, step(y0.sub(0.5), at.y))).mul(step(-50, s.z));
    // (Mist starts a metre up and rises, so it doesn't cut a hard line where it meets the water.)
    // A drop is a thin streak along its motion, longer the faster it goes; whitewater and mist
    // are soft puffs facing the eye that swell as they go.
    const toEye = normalize(cameraPosition.sub(at));
    const along = normalize(vel.add(vec3(0, 0.0001, 0)));
    const side = normalize(along.cross(toEye).add(vec3(0.0001, 0, 0)));
    const camR = uniform(V3(1, 0, 0)), camU = uniform(V3(0, 1, 0));
    sprayCam = { camR, camU };
    const dropW = pick(hh.z.mul(0.08).add(0.07), hh.z.mul(0.03).add(0.035), hh.z.mul(0.15).add(0.22), 0, 0);
    const dropL = dropW.mul(2.2).add(length(vel).mul(0.045)).mul(float(1).add(jet.mul(1.4)));
    const puff = pick(0, 0, 0, hh.z.mul(0.9).add(0.9).mul(age.mul(1.2).add(0.7)), hh.z.mul(0.9).add(1.1).mul(age.mul(0.55).add(0.6)));
    const ax = mix(side.mul(dropW), camR.mul(puff), puffy).mul(live), ay = mix(along.mul(dropL), camU.mul(puff), puffy).mul(live);
    sm.positionNode = at.add(ax.mul(positionLocal.x)).add(ay.mul(positionLocal.y));
    const q = uv().sub(0.5);
    const d = length(q);
    // Streaks: soft-edged, brightest at the head. Puffs: lumpy with noise, softer for mist.
    const lump = noise(q.mul(1.3).add(vec2(hh.x.mul(9), hh.y.mul(9)))).r;
    const shape = mix(smoothstep(0.5, 0.05, d).mul(q.y.add(0.5).mul(0.6).add(0.4)), smoothstep(0.5, 0.1, d.add(lump.sub(0.5).mul(0.25))), puffy);
    const lit = lightSum(vec3(0, 1, 0)).mul(0.65).add(0.35);
    const skyTint = vec3(U.sky).mul(0.25).add(vec3(U.dirColor[0]).mul(0.15));
    sm.colorNode = vec3(0.92, 0.96, 1.0).mul(lit).mul(mix(float(1), float(0.88), mist)).add(skyTint);
    const fadeOut = smoothstep(life, life.mul(0.5), age);
    sm.opacityNode = shape.mul(fadeOut).mul(pick(0.95, 0.9, 0.9, 0.85, 0.26)).mul(live);
    const spray = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), sm, N * splashes.length);
    spray.frustumCulled = false;
    spray.renderOrder = 8;
    scene.add(spray);
  }
  const m4 = new THREE.Matrix4();

  return {
    water,
    update(camera) {
      m4.extractRotation(camera.matrixWorld);
      sprayCam.camR.value.set(1, 0, 0).applyMatrix4(m4);
      sprayCam.camU.value.set(0, 1, 0).applyMatrix4(m4);
    },
    /** Something fell in at `pos`: spray, and rings of foam spreading from it. */
    splash(pos) {
      const u = splashes[nextSplash++ % splashes.length];
      u.value.set(pos[0], pos[2], T.value, seaHeight(pos[0], pos[2], T.value));
    },
  };
}

/**
 * A derrick over each of the level's quakes with "drill". `glows`: atmosphere.js's list
 * (the crown's beacon). Returns { update(t, matchT, sound), quake(pos) } or null.
 */
export function buildDrills(scene, { makeWriter, glows, rig }) {
  const drills = look.quakes.filter((q) => q.drill);
  if (!drills.length) return null;
  const steel = lin("#a3a7a6"), red = lin("#b0372a"), white = lin("#d8d8d0"), yellow = lin("#c9a12a"), dark = lin("#2e3130");
  const H = 20, B0 = 1.6, B1 = 0.55;
  const w = makeWriter();
  const parts = [];
  for (const q of drills) {
    const hw = (y) => B0 + (B1 - B0) * (y / H);
    const C = (sx, sz, y) => V3(q.x + sx * hw(y), q.y + y, q.z + sz * hw(y));
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [sx, sz] of corners) w.beam(C(sx, sz, 0), C(sx, sz, H), 0.3, { col: (p) => ((p.y - q.y) % 5 < 2.5 ? red : white) });
    const levels = 8;
    for (let k = 0; k <= levels; k++) {
      const y0 = (k / levels) * H, y1 = ((k + 1) / levels) * H;
      for (let i = 0; i < 4; i++) {
        const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4];
        w.beam(C(ax, az, y0), C(bx, bz, y0), 0.16, { col: steel });
        if (k < levels) { w.beam(C(ax, az, y0), C(bx, bz, y1), 0.1, { col: steel }); w.beam(C(bx, bz, y0), C(ax, az, y1), 0.1, { col: steel }); }
      }
    }
    // The crown block and its sheaves, a monkey board, and the beacon.
    w.box(q.x, q.y + H + 0.5, q.z, 1.8, 1.0, 1.8, 0, { col: yellow });
    w.box(q.x, q.y + H + 1.2, q.z, 0.8, 0.4, 0.8, 0, { col: dark });
    w.box(q.x + 0.9, q.y + H * 0.62, q.z, 1.2, 0.12, 1.6, 0, { col: steel });
    w.box(q.x, q.y + H + 1.55, q.z, 0.3, 0.3, 0.3, 0, { emit: [5, 0.25, 0.15] });
    glows.push({ at: V3(q.x, q.y + H + 1.55, q.z), size: 3.2, k: 0.5, c: [1.0, 0.15, 0.08] });
    // The drill floor's plate and the rotary table in it.
    w.box(q.x, q.y + 0.04, q.z, 2 * B0 + 0.4, 0.08, 2 * B0 + 0.4, 0, { col: dark });

    // What moves: the travelling block (it goes up and down), and the kelly and drill
    // string under it (they also turn). A glow at the rotary table where it bites.
    const g = new THREE.Group();
    g.position.set(q.x, q.y, q.z);
    const bw = makeWriter(), sw = makeWriter();
    bw.box(0, 0, 0, 1.2, 1.9, 0.9, 0, { col: yellow }); // the travelling block
    bw.box(0, 1.2, 0, 0.6, 0.5, 0.6, 0, { col: dark });
    bw.box(0, -0.75, 0, 0.8, 0.6, 0.8, 0, { col: red }); // the top drive's motor
    bw.beam(V3(-0.3, 0.75, 0), V3(-0.15, H - 13.5, 0), 0.05, { col: dark }); // the lines up to the crown
    bw.beam(V3(0.3, 0.75, 0), V3(0.15, H - 13.5, 0), 0.05, { col: dark });
    sw.box(0, -0.75 - 3.5, 0, 0.55, 7, 0.55, 0, { col: (p) => (Math.floor((p.y + 40) / 1.1) % 2 ? yellow : dark) }); // the kelly, square, under the block, banded so its turning shows
    sw.frustum(0, 0, -0.75 - 7 - 14, -0.75 - 7, 0.24, 0.24, 8, 0, { col: steel, heat: (p) => Math.max(0, 1 - Math.abs(p.y + 14.5) / 3) }, false);
    sw.frustum(0, 0, -0.75 - 7 - 0.2, -0.75 - 7 + 0.2, 0.3, 0.3, 8, 0, { col: steel });
    const glowK = uniform(0);
    const mat = new THREE.MeshBasicNodeMaterial();
    mat.colorNode = attribute("aColor", "vec3").mul(lightSum(normalWorld)).add(attribute("aEmit", "vec3")).add(vec3(1.0, 0.42, 0.1).mul(attribute("aHeat", "float").mul(glowK).mul(4)));
    const block = new THREE.Mesh(bw.build(), mat), spin = new THREE.Mesh(sw.build(), mat);
    block.frustumCulled = spin.frustumCulled = false;
    const mover = new THREE.Group();
    mover.add(block, spin);
    g.add(mover);
    // The rotary table: a ring that glows as it winds up.
    const ringM = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    ringM.colorNode = vec3(1.0, 0.45, 0.12).mul(glowK.mul(3));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.75, 24).rotateX(-Math.PI / 2), ringM);
    ring.position.y = 0.1;
    g.add(ring);
    // Sparks: thrown off the table, falling.
    const sparkK = uniform(0);
    const NS = 64;
    const sm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const id = instanceIndex.toFloat();
    const hh = vec3(hash(id.add(91)), hash(id.add(193)), hash(id.add(311)));
    const age = fract(T.mul(hh.x.mul(0.8).add(1.4)).add(hh.y));
    const ang = hh.z.mul(Math.PI * 2);
    const sp = hh.y.mul(5).add(3);
    const at = vec3(cos(ang).mul(sp).mul(age), age.mul(hh.x.mul(4).add(2.5)).sub(age.mul(age).mul(4.9)).add(0.3), sin(ang).mul(sp).mul(age));
    const camR = uniform(V3(1, 0, 0)), camU = uniform(V3(0, 1, 0));
    const size = float(0.08).mul(step(age, 0.9));
    sm.positionNode = at.add(camR.mul(positionLocal.x.mul(size))).add(camU.mul(positionLocal.y.mul(size).mul(3)));
    const round = smoothstep(0.5, 0.1, length(uv().sub(0.5)));
    sm.colorNode = mix(vec3(1.0, 0.9, 0.5), vec3(1.0, 0.35, 0.05), age).mul(round).mul(sparkK).mul(float(1).sub(age)).mul(6);
    const sparks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), sm, NS);
    sparks.frustumCulled = false;
    sparks.renderOrder = 9;
    g.add(sparks);
    rig.add(g);
    parts.push({ q, mover, spin, glowK, sparkK, camR, camU, angle: 0, manual: -1e9, wound: false });
  }
  const mesh = new THREE.Mesh(w.build(), (() => {
    const m = new THREE.MeshBasicNodeMaterial();
    m.colorNode = attribute("aColor", "vec3").mul(lightSum(normalWorld)).add(attribute("aEmit", "vec3"));
    return m;
  })());
  mesh.frustumCulled = false;
  rig.add(mesh);

  const m4 = new THREE.Matrix4();
  let lastT = null;
  /** Where quake `q` is at match time `mt`: seconds from its nearest shock's start (negative before it). */
  const rel = (q, mt, manual) => {
    let r = mt - manual;
    if (q.every > 0) {
      const k = Math.floor((mt - q.first + 2) / q.every);
      const s = k < 0 ? q.first : q.first + k * q.every;
      const r2 = mt - s;
      const active = (x) => x >= -2 && x < q.time + 3;
      if (!active(r) || (active(r2) && r2 < r)) r = r2;
    }
    return r;
  };
  return {
    update(t, matchT, camera, sound) {
      const dt = lastT === null ? 0 : Math.min(0.1, Math.max(0, t - lastT));
      lastT = t;
      m4.extractRotation(camera.matrixWorld);
      for (const p of parts) {
        p.camR.value.set(1, 0, 0).applyMatrix4(m4);
        p.camU.value.set(0, 1, 0).applyMatrix4(m4);
        const { q } = p, r = rel(q, matchT, p.manual);
        let spinRate = 2.5, lower = 0, glow = 0, spark = 0, judder = 0;
        if (r >= -2 && r < 0) {
          const k = (r + 2) / 2;
          spinRate = 2.5 + 14 * k * k; lower = 1.5 * k; glow = k * k; spark = k > 0.5 ? (k - 0.5) * 1.2 : 0;
          if (!p.wound) { p.wound = true; sound?.play?.("whine", { def: { id: "name:synth:whine" }, pos: [q.x, q.y + 2, q.z], vol: 30, why: "the drill winds up" }); }
        } else if (r >= 0 && r < q.time) {
          spinRate = 17; lower = 1.5 + 2.5 * Math.min(1, r / 0.12); glow = 1; spark = 1; judder = 0.09;
        } else if (r >= q.time && r < q.time + 3) {
          const f = (r - q.time) / 3, e = 1 - f * f * (3 - 2 * f);
          spinRate = 2.5 + 14.5 * (1 - f); lower = 4 * e; glow = e * e; spark = 0;
        }
        if (r < -2 || r >= 0) p.wound = false;
        p.angle += spinRate * dt;
        p.spin.rotation.y = p.angle;
        p.mover.position.set((Math.random() - 0.5) * judder, H - 6 - lower + (Math.random() - 0.5) * judder, (Math.random() - 0.5) * judder);
        p.glowK.value = glow;
        p.sparkK.value = spark;
      }
    },
    /** A quake went off at `pos` (main.js, event 23): one that only a signal sets off shows it too. */
    quake(pos, matchT) {
      for (const p of parts) {
        if (Math.hypot(p.q.x - pos[0], p.q.z - pos[2]) > 0.5) continue;
        const r = rel(p.q, matchT, -1e9);
        if (!(r >= -0.25 && r < p.q.time)) p.manual = matchT;
      }
    },
  };
}
