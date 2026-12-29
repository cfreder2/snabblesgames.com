// The HECTOR, as Avara built it. The parts are Juri Munkki's own models (walker/models.js,
// made from the DXFs of his MIT source release by walker/dxf2walker.py; see NOTICES.md),
// at their own size, put together the way Avara's CWalkerActor::PlaceParts does it:
//   - the head is the hull's model, one for each class: light twisthull2.dxf, medium
//     midsize.dxf, heavy Walker-Head.dxf (Avara's HULL records 128, 129 and 130). It rides
//     0.25 m (light) or 0.35 m above the hips, turns and pitches with the view, and banks
//     a sixth of its turn into it. Its two tubes are the guns;
//   - two upper legs (Walker-Leg-High.dxf) hang from hips 0.6 m either side of the middle,
//     and a lower leg (Walker-Leg-Low.dxf) from each knee, 0.905 m down the upper leg. The
//     legs are the same on every hull. The second leg is the first turned half round;
//   - an armed grenade (grenade.dxf) is carried at (0, -0.2, 0.95) in the head's frame and
//     an armed smart missile (guido.dxf) at (0, 0.45, 0.6).
// Avara's walker has no feet or joints of its own: a lower leg ends in a point.
//
// The colours are Avara's scheme: the hull's shell and the legs take the team's colour
// (Avara's marker colour), the canopy is glass and the tubes are gun metal.
//
// One walker is one draw call and one material: every part is in one buffer, each vertex
// names its part, and the vertex shader places it from a small uniform array (a position,
// a scale and a quaternion per part). The geometry is built once per hull and shared.
// Faces are flat, as Avara shades them; the shader is described at shellMaterial.

import * as THREE from "three";
import {
  Fn, attribute, cameraPosition, cross, dot, float, fwidth, int, interleavedGradientNoise, min, mix, modelWorldMatrix, normalGeometry, normalLocal, normalize, output,
  positionGeometry, positionView, screenCoordinate, smoothstep, step, uniform, uniformArray, vec3, vec4,
} from "three/tsl";
import { WALKER_MODELS } from "./walker/models.js";
import { lampSum } from "./shared.js";

// ----- Avara's numbers (CWalkerActor.c, CAbstractPlayer.c, CGrenade.c, CSmart.c) -----
const LEG_SPACE = 0.6, LEG_HIGH = 0.905, LEG_LOW = 1.15, MAX_LEG = 2.0; // LEGSPACE, LEGHIGHLEN, LEGLOWLEN, MAXLEGLEN
// A ready gun retains only a dim afterglow. No separate heat timer:
// slower recharge at low energy naturally keeps the muzzle hot longer.
function gunHeat({ guns, activeGun, fullGun }, i) {
  if (!(fullGun > activeGun && activeGun > 0)) return 0;
  const q = Math.max(0, guns[i]);
  return q < activeGun ? 1 - 0.45 * q / activeGun
    : 0.15 * Math.max(0, fullGun - q) / (fullGun - activeGun);
}

const BEST_STANCE = 1.7; //                BESTSPEEDHEIGHT: the hips' usual height
const GUN = [0.25, 0, 0.75]; //            gunOffset: where a shot leaves, in the head's frame (the other gun mirrored)
const EYE = 0.25; //                       viewOffset: the view is from this far above the head's origin
const GRENADE_AT = [0, -0.2, 0.95]; //     CGrenade::PlaceParts, armed
const MISSILE_AT = [0, 0.45, 0.6]; //      CSmart::PlaceParts, armed
const BANK = -1 / 6; //                    the head rolls this share of its turn (PlaceParts: viewYaw / -6)
const HITHER = 0.1; //                     your own parts are drawn from this near (their private hither)

/** The three hulls: the head's model and how far it rides above the hips (the HULL record's riding height). */
const HULLS = [
  { name: "light", model: "light", ride: 0.25 },
  { name: "medium", model: "medium", ride: 0.35 },
  { name: "heavy", model: "heavy", ride: 0.35 },
];

/** The leg numbers for a hull, for `new Gait(walkerDims(hull))`, and its usual stance. Avara's legs are the same on every hull. */
export function walkerDims(hull = 1) {
  const h = HULLS[hull] ?? HULLS[1];
  return { legSpace: LEG_SPACE, upper: LEG_HIGH, lower: LEG_LOW, maxReach: MAX_LEG, headAbove: h.ride, stance: BEST_STANCE };
}

// The teams' colours: the shell's, the colour a hit flashes, and the paler one at the rim.
// actors.js paints the guard guns, UFOs and scouts in the same.
export const TEAMS = {
  1: { shell: 0x149aff, glow: 0x5fb4ff, sheen: 0xa8dcff }, // cobalt
  2: { shell: 0xff5a14, glow: 0xff6a4d, sheen: 0xffc890 }, // ember
};
// What a face is made of, by the model's `kinds`. `team` faces take the team's colour;
// `own` is the share of its colour a face gives off by itself, so a face in shadow keeps
// its colour (and a walker its team) at any range.
const KINDS = [
  { team: 1, color: 0x000000, roughness: 0.46, metalness: 0, own: 0.2 }, //       0 shell
  { team: 0, color: 0x0c2f66, roughness: 0.08, metalness: 0.7, own: 0.04 }, //    1 glass: a dark blue canopy that mirrors the sky
  { team: 0, color: 0x8f959e, roughness: 0.34, metalness: 0.85, own: 0.03 }, //   2 gun metal
  { team: 0, color: 0xd9c31f, roughness: 0.5, metalness: 0, own: 0.15 }, //       3 grenade, yellow
  { team: 0, color: 0xc7281a, roughness: 0.5, metalness: 0, own: 0.15 }, //       4 grenade, red
  // The smart missile is matt paint, as the hull is (it was a gun metal that mirrored the
  // sky, and read as a shiny lump on the head): a pale body, dark wings, and the red
  // thrusters CSmart gives it, dark while armed (missile.js lights them once it flies).
  { team: 0, color: 0x30353d, roughness: 0.72, metalness: 0, own: 0.06 }, //      5 missile wings
  { team: 0, color: 0x400000, roughness: 0.6, metalness: 0, own: 0.3 }, //        6 missile thrusters (CSmart::Arm: 0x400000)
  { team: 0, color: 0xc4c0b6, roughness: 0.66, metalness: 0, own: 0.1 }, //       7 missile body
];
const RIM = 0.3; //      the rim light's strength, at a face seen edge-on
const EDGE = 0.5; //     how far a face's edge is lightened toward the team's pale shade: a worn arris that catches the light
const EDGE_PX = 1.1; //  the edge line's width, in pixels (each face draws its own half of a shared edge)
const EDGE_FAR = [16, 42]; // m: the edge lines fade out over this range (a far walker is a few pixels of plain colour)
const FAR_OWN = 0.4; //  the team's faces give off this much more of their colour by EDGE_FAR's end, against the haze
const FAR_RIM = 0.4; //  and the rim is down to this share there: at a few pixels a walker is mostly edge-on faces, and the pale rim washes its colour out
const COCKPIT_DIM = 0.45; // your own hull, in the corners of your view, is this much darker
const CAP = 1.0; //      the brightest a lit face gets: at the bloom threshold (post.js), so only a hit blooms
const HIT_GLOW = 0.9; // emission per unit of a hit's extra ambient (setGlow)
// missile.js draws a smart missile on its own (in flight, and in your cockpit) with the same look,
// and actors.js the guard guns, UFOs, scouts, pickups and grenades.
export const LOOK = { KINDS, RIM, EDGE, EDGE_PX, EDGE_FAR, FAR_OWN, FAR_RIM, CAP, HITHER };

// Parts (rows in the pose array).
const HEAD = 0, GUNS = 1, UPPER = 2, LOWER = 4, GRENADE = 6, MISSILE = 7, PARTS = 8;

/** Builds a hull's geometry: every part's triangles, each vertex with its part and what it is made of. */
function buildHull(index) {
  // Keep the shared actor palette untouched.
  const enamel = { ...KINDS[0], roughness: 0.38 };
  const steel = { ...KINDS[2], color: 0x777f89, roughness: 0.42, metalness: 0.76 };
  const shin = { team: 0, color: 0x485361, roughness: 0.43, metalness: 0.65, own: 0.08 };
  const H = HULLS[index];
  const pos = [], nor = [], info = [], tint = [], edge = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
  let tris = 0, top = -Infinity, tip = 0, breech = Infinity;
  /** Adds a model's triangles to `part` (a function of the triangle's kind). */
  const add = (model, part) => {
    const t = model.tris, count = model.kinds.length;
    // Which of a triangle's sides are a face's real edges: a side shared with a triangle
    // in the same plane and of the same stuff is the cut across a flat face (the DXF's
    // quads are split in two), and gets no edge line.
    const normals = [], sides = new Map();
    const corner = (f, v) => `${t[f * 9 + v * 3].toFixed(4)},${t[f * 9 + v * 3 + 1].toFixed(4)},${t[f * 9 + v * 3 + 2].toFixed(4)}`;
    const sideKey = (f, v) => [corner(f, v), corner(f, (v + 1) % 3)].sort().join("|"); // the side from corner v to the next
    for (let f = 0; f < count; f++) {
      const o = f * 9;
      a.set(t[o + 3] - t[o], t[o + 4] - t[o + 1], t[o + 5] - t[o + 2]);
      b.set(t[o + 6] - t[o], t[o + 7] - t[o + 1], t[o + 8] - t[o + 2]);
      normals.push(new THREE.Vector3().crossVectors(a, b).normalize());
      for (let v = 0; v < 3; v++) { const key = sideKey(f, v); if (!sides.has(key)) sides.set(key, []); sides.get(key).push(f); }
    }
    const cut = (f, v) => sides.get(sideKey(f, v)).some((g) => g !== f && model.kinds[g] === model.kinds[f] && normals[g].dot(normals[f]) > 0.999);
    for (let f = 0; f < count; f++) {
      const o = f * 9, k = model.kinds[f], p = part(k);
      const K = p === GUNS ? steel : p === LOWER || p === LOWER + 1 ? shin : k === 0 ? enamel : KINDS[k];
      n.copy(normals[f]);
      c.set(K.color);
      // aEdge: a corner's own coordinate is 1 at the corner and 0 on the side opposite, so
      // near 0 is near that side; a cut side's coordinate is 1 at all three corners.
      const off = [cut(f, 1), cut(f, 2), cut(f, 0)]; // the side opposite corner 0 runs from corner 1 to 2, and so on
      for (let v = 0; v < 3; v++) {
        pos.push(t[o + v * 3], t[o + v * 3 + 1], t[o + v * 3 + 2]);
        nor.push(n.x, n.y, n.z);
        info.push(p, K.team, K.roughness, K.metalness);
        tint.push(c.r, c.g, c.b, K.own);
        for (let e = 0; e < 3; e++) edge.push(off[e] || e === v ? 1 : 0);
        if (p === HEAD) top = Math.max(top, t[o + v * 3 + 1]);
        if (p === GUNS) {
          const z = t[o + v * 3 + 2];
          tip = Math.max(tip, z);
          breech = Math.min(breech, z);
        }
      }
      tris++;
    }
  };
  const M = WALKER_MODELS;
  add(M[H.model], (k) => (k === 2 ? GUNS : HEAD));
  for (let i = 0; i < 2; i++) { add(M.legHigh, () => UPPER + i); add(M.legLow, () => LOWER + i); }
  add(M.grenade, () => GRENADE);
  add(M.missile, () => MISSILE);
  let missileTop = -Infinity;
  for (let i = 1; i < M.missile.tris.length; i += 3) missileTop = Math.max(missileTop, M.missile.tris[i]);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geometry.setAttribute("aInfo", new THREE.Float32BufferAttribute(info, 4));
  geometry.setAttribute("aTint", new THREE.Float32BufferAttribute(tint, 4));
  geometry.setAttribute("aEdge", new THREE.Float32BufferAttribute(edge, 3));
  // The shader moves every vertex, so the bounds are the walker's reach, not the buffer's:
  // from the head's origin, the legs reach 2 m from hips 0.6 m out and a ride below.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.6, 0), 2.9);
  return {
    H, geometry, triangles: tris, users: 0,
    breech, tip, // axial extent of the tubes in head space
    top: Math.max(top, MISSILE_AT[1] + missileTop), // the highest point above the head's origin (the armed missile's wing)
  };
}

const hullCache = [];
function acquireHull(index) {
  const h = (hullCache[index] ??= buildHull(index));
  h.users++;
  return h;
}
function releaseHull(index) {
  const h = hullCache[index];
  if (h && --h.users <= 0) { h.geometry.dispose(); hullCache[index] = undefined; }
}

/** Rotates v by the quaternion q. */
const rotate = (q, v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));

/**
 * The walker's one material. Avara shades a face flat: its colour times the level's
 * ambient and directional lights. This keeps the flat faces (a normal a face, no
 * smoothing) and lights them with the scene's own lights, so a walker takes the level's
 * key and fill, stands in the level's shadows and casts its own, and shows in the wet
 * floor like everything else. On top of that:
 *   - the level's lamps (shared.js lampSum), which are pools worked out in each shader;
 *   - a satin paint on the shell, glass on the canopy and metal on the tubes: each facet
 *     mirrors its own patch of the sky, which is what tells one facet from the next;
 *   - `own`: a share of its colour every face gives off, so the dark side of a walker is
 *     still its team's colour;
 *   - a rim: a face seen edge-on is lit in a paler shade of the team's colour, which
 *     draws the outline against whatever is behind;
 *   - an edge line: a pixel along each face's real edges is paler, like a worn arris, so
 *     every facet is outlined however the light falls. It fades out with distance, where
 *     the team's faces give off more of their own colour instead (against the haze);
 *   - a hit's flash (setGlow), the only part let over the bloom threshold.
 * `cockpit` is your own head seen from its eye: nearer than Avara's 0.1 m it isn't drawn
 * (as Avara's hither cuts it), and it is matt, darker and rimless, so the corners of the
 * view are the hull's colour and not a glare.
 */
function shellMaterial(team, pose, hit, heat, hull, cockpit = false, fade = null) {
  const T = TEAMS[team];
  const m = new THREE.MeshStandardNodeMaterial();

  const info = attribute("aInfo", "vec4"), tint = attribute("aTint", "vec4");
  const row = int(info.x.add(0.5)).mul(2);
  const P = pose.element(row), Q = pose.element(row.add(1));
  const place = rotate(Q, positionGeometry.mul(P.w)).add(P.xyz); // in the walker's frame
  const face = rotate(Q, normalGeometry);
  m.positionNode = Fn(() => { normalLocal.assign(face); return place; })();
  const at = modelWorldMatrix.mul(vec4(place, 1)).xyz.toVarying("vWalkerAt");
  const N = normalize(modelWorldMatrix.mul(vec4(face, 0)).xyz.toVarying("vWalkerN"));

  const shell = uniform(new THREE.Color(T.shell)), sheen = uniform(new THREE.Color(T.sheen)), glow = uniform(new THREE.Color(T.glow));
  // All three corners of a triangle carry the same values, so these are flat across a face.
  const made = info.toVarying("vWalkerMade"), paint = tint.toVarying("vWalkerPaint");
  const toEye = cameraPosition.sub(at);
  const far = smoothstep(EDGE_FAR[0], EDGE_FAR[1], toEye.length());
  // The edge line: how many pixels this point is from the nearest real edge of its face.
  const bary = attribute("aEdge", "vec3").toVarying("vWalkerEdge");
  const px = bary.div(fwidth(bary).max(1e-5));
  const line = float(1).sub(smoothstep(EDGE_PX * 0.5, EDGE_PX * 1.5, min(px.x, min(px.y, px.z)))).mul(float(1).sub(far)).mul(EDGE);
  // At range the graphite shins regain team colour along with the upper legs.
  const distantShin = float(1).sub(step(1, made.x.sub(LOWER + 0.5).abs())).mul(far);
  const plain = mix(paint.rgb.add(shell.mul(made.y)), shell, distantShin);
  const lined = mix(plain, mix(plain.mul(1.5).add(0.06), sheen, made.y), line);
  const base = cockpit ? lined.mul(COCKPIT_DIM) : lined;
  m.colorNode = base;
  m.roughnessNode = cockpit ? made.z.max(0.62) : made.z;
  m.metalnessNode = cockpit ? made.w.mul(0.5) : made.w;

  const away = float(1).sub(dot(N, normalize(toEye)).abs()).clamp(0, 1);
  const rim = sheen.mul(away.pow(3).mul(cockpit ? 0 : RIM)).mul(mix(1, FAR_RIM, far));
  const own = cockpit ? paint.w.mul(0.5) : paint.w.add(made.y.mul(far).add(distantShin).mul(FAR_OWN));
  // Select the barrel in model space before head rotation. Gun 0 is on the
  // pilot's right (-X). Interpolate the axial position, then shape it per pixel.
  const gun = float(1).sub(step(0.5, info.x.sub(GUNS).abs()));
  const level = mix(heat.x, heat.y, step(0, positionGeometry.x)).mul(gun).toVarying("vGunHeat");
  const z = positionGeometry.z.toVarying("vGunZ");
  const tip = smoothstep(hull.tip - (hull.tip - hull.breech) * 0.18, hull.tip, z);
  const hot = level.mul(tip).mul(cockpit ? 1 : float(1).sub(far).mul(0.65));
  const ember = vec3(1, level.mul(0.22), 0.012).mul(hot);
  m.emissiveNode = base.mul(own.add(lampSum(at, N))).add(rim).add(ember);
  // A hit lights the whole walker for a moment (CGlowActors: the hit actor's parts get
  // twice its glow as extra ambient). `hit` is that extra ambient, 0 to 3.6.
  const flash = mix(glow, vec3(1), 0.45).mul(hit.mul(HIT_GLOW));
  m.outputNode = vec4(min(output.rgb, vec3(CAP)).add(flash), output.a);
  if (cockpit) m.maskNode = positionView.z.negate().greaterThan(HITHER);
  // Fading out (the Shooter scheme hides what your walker's eyes can't see): a screen-door
  // dither, so it needs no sorting, smoothed by the temporal anti-aliasing.
  else if (fade) m.maskNode = interleavedGradientNoise(screenCoordinate.xy).lessThan(fade);
  return m;
}

// ---------------------------------------------------------------------------------

const X = new THREE.Vector3(1, 0, 0);
const HALF_ROUND = new THREE.Quaternion(0, 1, 0, 0); // the second leg: the first turned half round its own length (PreFlipY)
const ORIGIN = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _v = new THREE.Vector3();
const _hip = new THREE.Vector3(), _knee = new THREE.Vector3(), _foot = new THREE.Vector3();

/**
 * A walker. `team` is 1 (cobalt) or 2 (ember); `hull` is 0 light, 1 medium, 2 heavy;
 * `cockpit` is for your own walker's head seen from its eye (see shellMaterial).
 *
 * Returns { object, update(g, heading, dt, { armed: { grenade, missile }, look: { yaw, pitch }, only }), dispose() }.
 * `g` is what `Gait.step` returned (use `new Gait(walkerDims(hull))`), and `heading` is
 * the heading the gait was given. `look` is where the head looks relative to the legs, in
 * radians: yaw toward the heading's growing side (Avara holds it within 120 degrees),
 * pitch up. With only: "guns", only the tubes are drawn; with only: "cockpit", the whole
 * head, unturned (a first-person view, from `mounts.eye`, turns with the view itself).
 * Add `object` to the scene yourself: the walker is placed in world space.
 * Also returned: `mounts`, in the head's frame: `muzzles` (the ends of the two tubes),
 * `guns` (where Avara's shots leave), `missile` and `grenade` (the armed weapons), `eye`
 * and `top` (the highest point); `setGlow`; `shatterSource`; and `stats`.
 */
export function createWalker({ team = 1, hull = 1, cockpit = false } = {}) {
  if (!TEAMS[team]) team = 1;
  if (!HULLS[hull]) hull = 1;
  const B = acquireHull(hull), H = B.H;

  const pose = [];
  for (let i = 0; i < PARTS; i++) pose.push(new THREE.Vector4(0, 0, 0, 1), new THREE.Vector4(0, 0, 0, 1));
  const poseNode = uniformArray(pose, "vec4");
  const hitGlow = uniform(0);
  const fade = uniform(1);
  const heat = uniform(new THREE.Vector2());
  const material = shellMaterial(team, poseNode, hitGlow, heat, B, cockpit, cockpit ? null : fade);
  const mesh = new THREE.Mesh(B.geometry, material);
  mesh.castShadow = true;
  const object = new THREE.Group();
  object.name = `walker-${H.name}-${team === 2 ? "ember" : "cobalt"}`;
  object.add(mesh);

  const setPart = (part, p, q, scale = 1) => { pose[part * 2].set(p.x, p.y, p.z, scale); pose[part * 2 + 1].set(q.x, q.y, q.z, q.w); };
  const headQ = new THREE.Quaternion(), legQ = new THREE.Quaternion();

  /** A limb's turn: its length along `yAxis` (pointing up it), x across the walker, z toward the front. */
  function limb(yAxis, out) {
    _x.copy(X).addScaledVector(yAxis, -X.dot(yAxis)).normalize();
    _z.crossVectors(_x, yAxis);
    return out.setFromRotationMatrix(_m.makeBasis(_x, yAxis, _z));
  }

  function update(g, heading, dt, opts) {
    object.position.set(g.head[0], g.head[1], g.head[2]);
    object.rotation.set(0, heading, 0);
    const c = Math.cos(heading), s = Math.sin(heading);
    const toLocal = (p, out) => {
      const dx = p[0] - g.head[0], dz = p[2] - g.head[2];
      return out.set(dx * c - dz * s, p[1] - g.head[1], dx * s + dz * c);
    };

    // The head (PlaceParts): rolled a sixth of its turn into the turn, then pitched, then
    // turned. The tubes are part of it, and an armed weapon rides on it.
    const yaw = opts?.look?.yaw || 0, pitch = opts?.look?.pitch || 0;
    if (opts?.only === "cockpit") headQ.identity();
    else headQ.setFromEuler(_e.set(-pitch, yaw, yaw * BANK, "YXZ"));
    setPart(HEAD, ORIGIN, headQ);
    setPart(GUNS, ORIGIN, headQ);
    const charge = opts?.charge;
    if (charge) heat.value.set(gunHeat(charge, 0), gunHeat(charge, 1));
    else heat.value.set(0, 0);
    setPart(GRENADE, _v.fromArray(GRENADE_AT).applyQuaternion(headQ), headQ, opts?.armed?.grenade ? 1 : 0);
    setPart(MISSILE, _v.fromArray(MISSILE_AT).applyQuaternion(headQ), headQ, opts?.armed?.missile ? 1 : 0);

    // The legs, from the gait's hips, knees and feet (Avara's ExtendLeg): the upper leg
    // hangs from the hip toward the knee, the lower from the knee toward the foot.
    for (let i = 0; i < 2; i++) {
      toLocal(g.hips[i], _hip); toLocal(g.knees[i], _knee); toLocal(g.feet[i], _foot);
      limb(_y.subVectors(_hip, _knee).normalize(), legQ);
      if (i) legQ.multiply(HALF_ROUND);
      setPart(UPPER + i, _hip, legQ);
      limb(_y.subVectors(_knee, _foot).normalize(), legQ);
      if (i) legQ.multiply(HALF_ROUND);
      setPart(LOWER + i, _knee, legQ);
    }

    // opts.only = "guns": just the tubes. "cockpit": the head as well (your own, seen from its eye).
    if (opts?.only === "guns" || opts?.only === "cockpit") {
      for (let p = 0; p < PARTS; p++) if (p !== GUNS && !(opts.only === "cockpit" && p === HEAD)) pose[p * 2].w = 0;
    }
  }

  // A resting pose, so the walker is whole before its first update.
  {
    const y = -H.ride, down = BEST_STANCE;
    const along = ((LEG_HIGH * LEG_HIGH - LEG_LOW * LEG_LOW) / down + down) / 2;
    const out = Math.sqrt(Math.max(0, LEG_HIGH * LEG_HIGH - along * along));
    update({
      head: [0, 0, 0],
      hips: [[LEG_SPACE, y, 0], [-LEG_SPACE, y, 0]],
      knees: [[LEG_SPACE, y - along, -out], [-LEG_SPACE, y - along, -out]],
      feet: [[LEG_SPACE, y - down, 0], [-LEG_SPACE, y - down, 0]],
    }, 0, 0, null);
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    object.removeFromParent();
    material.dispose();
    releaseHull(hull);
  }

  /**
   * The walker's triangles as drawn now, in world space, for shatter.js: { parts: [{ tris,
   * count, color, emissive }] }, one part for each part's each colour, 9 floats a
   * triangle. A piece keeps its face's colour, and the shell's pieces shine a little in
   * the team's. Call after update().
   */
  function shatterSource() {
    object.updateMatrixWorld(true);
    const pos = B.geometry.attributes.position.array, info = B.geometry.attributes.aInfo.array, tint = B.geometry.attributes.aTint.array;
    const world = object.matrixWorld, T = TEAMS[team];
    const shell = new THREE.Color(T.shell), glowC = new THREE.Color(T.glow);
    const lists = new Map();
    for (let v = 0; v < pos.length / 3; v += 3) {
      const part = Math.round(info[v * 4]), isTeam = info[v * 4 + 1] > 0.5;
      const P = pose[part * 2], Q = pose[part * 2 + 1];
      if (P.w < 0.01) continue;
      const color = isTeam ? shell.toArray() : [tint[v * 4], tint[v * 4 + 1], tint[v * 4 + 2]];
      const key = part + ":" + color.join(",");
      let l = lists.get(key);
      if (!l) lists.set(key, (l = { list: [], color, emissive: isTeam ? glowC.toArray().map((x) => x * 0.35) : [0, 0, 0] }));
      for (let k = 0; k < 3; k++) {
        _v.fromArray(pos, (v + k) * 3).multiplyScalar(P.w).applyQuaternion(_q.set(Q.x, Q.y, Q.z, Q.w));
        _v.x += P.x; _v.y += P.y; _v.z += P.z;
        _v.applyMatrix4(world);
        l.list.push(_v.x, _v.y, _v.z);
      }
    }
    return { parts: [...lists.values()].map((l) => ({ tris: new Float32Array(l.list), count: l.list.length / 9, color: l.color, emissive: l.emissive })) };
  }

  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  return {
    object, update, dispose, shatterSource,
    /** A hit's glow: CGlowActors' extra ambient (twice the glow), 0 to 3.6. */
    setGlow: (x) => { hitGlow.value = x; },
    /** How much of the walker shows, 0 to 1 (dithered); its shadow only when it all does. */
    setFade: (x) => { fade.value = x; mesh.visible = x > 0.001; mesh.castShadow = x > 0.999; },
    mounts: {
      muzzles: [V(GUN[0], GUN[1], B.tip), V(-GUN[0], GUN[1], B.tip)],
      guns: [V(GUN[0], GUN[1], GUN[2]), V(-GUN[0], GUN[1], GUN[2])],
      missile: V(...MISSILE_AT), grenade: V(...GRENADE_AT), eye: V(0, EYE, 0), top: B.top,
    },
    stats: { triangles: B.triangles, drawCalls: 1, materials: 1 },
  };
}
