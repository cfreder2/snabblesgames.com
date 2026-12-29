// Red Kiln's night storm: the sky, the haze, the lights, everything beyond the walls
// (kilns, stacks, domes, the conveyor bridge), and the weather (steam, rain, embers,
// lightning). The light is the level's own, Avara's model (shared.js): an ambient term and
// up to four directional lights, the same for the yard and for the scenery, so every face
// reads by its tone. The storm is an accent on top: fire in the kilns' mouths, steam,
// rain (as much as the level's "rain" says), the level's floodlights with their beams and
// glare, lightning. Costs are kept in the open: everything beyond the walls is one unlit
// mesh with its lighting worked out in the shader, the steam is one instanced draw, and
// the only real lights are the level's (one of them casting shadows) and lightning; the
// floodlights' pools are a few lines in the yard's own shaders (shared.js, lampSum).
import * as THREE from "three/webgpu";
import {
  attribute, color, float, mix, smoothstep, positionWorld, positionLocal, normalWorld, hash, fract, vec2, vec3, instanceIndex, uniform, sin, cos,
  cameraPosition, max, min, abs, fog, exp, normalize, dot, uv, vertexStage, cross, length, positionViewDirection, normalView, mod, step, uniformArray, int,
} from "three/tsl";
import { T, MATCH_T, flash, HIGH, on, WIND, noise, streaks, hazeColor, fogAmount, look, U, lightSum, skyColor, topTone, lightAt, setLampsLit } from "./shared.js";
import { CSMShadowNode } from "three/addons/csm/CSMShadowNode.js";
import { dressScenery, ridgeRing } from "./scenery.js";
import { sceneryAlbedo, aerial, keyGlint, rimLight, KIND } from "./surface.js";
import { floaters } from "./machinery.js";
import { lampLights } from "./flash.js";
import { buildOcean, buildDrills, oceanSky, SEA_LEVEL, SEA_DEATH } from "./ocean.js";
import { synthSky } from "./synthwave.js";

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const EMBER = [1.0, 0.5, 0.06], HOT = [1.0, 0.8, 0.3]; // the fires are gold, not orange-red: that hue is the ember team's
const FIRE_GLOW = [1.0, 0.6, 0.15]; // the light hanging in the steam round a fire
const scaled = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

/** Rain streaks round the camera when the level's "rain" is 1 (the old storm); a level draws its share of them. */
const RAIN_FULL = { high: 9000, low: 3200 };
/** How bright a streak is, and the far sheet of streaks at "rain" 1. */
const RAIN_BRIGHT = 0.42, SHEET_BRIGHT = 0.2;
/** How bright a floodlight's beam in the rain is, and the halo round its lamp. */
const CONE_BRIGHT = 0.24, HALO_BRIGHT = 0.55;
/** The share of the yard's haze that lies over everything beyond the walls. */
const FAR_HAZE = 0.4;
/** The least air density over everything beyond the walls (per metre), whatever the level's haze: a little aerial perspective everywhere. */
const FAR_AIR = 0.0009;

// ----- geometry for everything beyond the walls: one mesh, flat facets -----
function dressWriter() {
  const pos = [], nor = [], col = [], emit = [], heat = [], kind = [];
  const a = V3(), b = V3(), n = V3();
  const val = (x, p) => (typeof x === "function" ? x(p) : x);
  function tri(p0, p1, p2, out, o) {
    a.subVectors(p1, p0); b.subVectors(p2, p0); n.crossVectors(a, b).normalize();
    let ps = [p0, p1, p2];
    if (out && n.dot(a.copy(p0).add(p1).add(p2).divideScalar(3).sub(out)) < 0) { ps = [p0, p2, p1]; n.negate(); }
    for (const p of ps) {
      pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z);
      const c = val(o.col ?? [0.05, 0.045, 0.045], p), e = val(o.emit ?? [0, 0, 0], p);
      col.push(c[0], c[1], c[2]); emit.push(e[0], e[1], e[2]); heat.push(val(o.heat ?? 0, p)); kind.push(val(o.kind ?? 0, p));
    }
  }
  /** `out` is a point the face looks away from (the shape's middle). */
  function quad(p0, p1, p2, p3, out, o) { tri(p0, p1, p2, out, o); tri(p0, p2, p3, out, o); }
  /** A straight-sided n-gon section between two heights; `rot` turns it about its axis. */
  function frustum(cx, cz, y0, y1, r0, r1, sides, rot, o, capTop = true) {
    const mid = V3(cx, (y0 + y1) / 2, cz);
    const ring = (r, y) => Array.from({ length: sides }, (_, i) => { const t = rot + (i / sides) * Math.PI * 2; return V3(cx + Math.sin(t) * r, y, cz + Math.cos(t) * r); });
    const lo = ring(r0, y0), hi = ring(r1, y1);
    for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; quad(lo[i], lo[j], hi[j], hi[i], mid, o); }
    if (capTop) for (let i = 1; i < sides - 1; i++) tri(hi[0], hi[i], hi[i + 1], mid, o);
    return { lo, hi };
  }
  /** A square beam from a to b. */
  function beam(p, q, t, o) {
    const d = V3().subVectors(q, p).normalize();
    const s = V3().crossVectors(d, Math.abs(d.y) > 0.9 ? V3(1, 0, 0) : V3(0, 1, 0)).normalize().multiplyScalar(t / 2);
    const u = V3().crossVectors(d, s).normalize().multiplyScalar(t / 2);
    const c = (base, i, j) => V3().copy(base).addScaledVector(s, i).addScaledVector(u, j);
    const mid = V3().addVectors(p, q).multiplyScalar(0.5);
    const k = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const [a0, a1] = k[i], [b0, b1] = k[(i + 1) % 4]; quad(c(p, a0, a1), c(p, b0, b1), c(q, b0, b1), c(q, a0, a1), mid, o); }
  }
  /** An upright box turned by `rot` about y. */
  function box(cx, cy, cz, w, h, d, rot, o) {
    const cs = Math.cos(rot), sn = Math.sin(rot), mid = V3(cx, cy, cz);
    const P = (x, y, z) => V3(cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs);
    const x = w / 2, y = h / 2, z = d / 2;
    quad(P(-x, -y, z), P(x, -y, z), P(x, y, z), P(-x, y, z), mid, o);
    quad(P(-x, -y, -z), P(x, -y, -z), P(x, y, -z), P(-x, y, -z), mid, o);
    quad(P(x, -y, -z), P(x, -y, z), P(x, y, z), P(x, y, -z), mid, o);
    quad(P(-x, -y, -z), P(-x, -y, z), P(-x, y, z), P(-x, y, -z), mid, o);
    quad(P(-x, y, -z), P(x, y, -z), P(x, y, z), P(-x, y, z), mid, o);
    quad(P(-x, -y, -z), P(x, -y, -z), P(x, -y, z), P(-x, -y, z), mid, o);
  }
  function build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("aColor", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("aEmit", new THREE.Float32BufferAttribute(emit, 3));
    g.setAttribute("aHeat", new THREE.Float32BufferAttribute(heat, 1));
    g.setAttribute("aKind", new THREE.Float32BufferAttribute(kind, 1)); // what it's made of (surface.js KIND)
    g.computeBoundingSphere();
    return g;
  }
  /** Smooth-shaded triangles from shared corners (terrain): `P` corners, `idx` triangles, `o` as tri's per corner. */
  function mesh(P, idx, o) {
    const N = P.map(() => V3());
    for (let k = 0; k < idx.length; k += 3) {
      const [i, j, l] = [idx[k], idx[k + 1], idx[k + 2]];
      a.subVectors(P[j], P[i]); b.subVectors(P[l], P[i]); n.crossVectors(a, b);
      N[i].add(n); N[j].add(n); N[l].add(n);
    }
    for (const v of N) v.normalize();
    for (const i of idx) {
      const p = P[i], q = N[i];
      pos.push(p.x, p.y, p.z); nor.push(q.x, q.y, q.z);
      const c = val(o.col ?? [0.05, 0.045, 0.045], p), e = val(o.emit ?? [0, 0, 0], p);
      col.push(c[0], c[1], c[2]); emit.push(e[0], e[1], e[2]); heat.push(val(o.heat ?? 0, p)); kind.push(val(o.kind ?? 0, p));
    }
  }
  return { tri, quad, frustum, beam, box, mesh, build, get triangles() { return pos.length / 9; } };
}

export function buildAtmosphere(scene, renderer, bounds, { quality = "high", camera = null } = {}) {
  // The floodlights are the level's "lamps": each gets a fixture, a beam in the rain and a
  // halo here; the pool it throws on the yard is drawn by the yard's own shaders (shared.js).
  const FLOODS = look.lamps.map((l) => ({ at: l.at.toArray(), to: l.to.toArray(), angle: l.angle, c: l.c, i: l.i }));
  const cx = (bounds.minX + bounds.maxX) / 2, cz = (bounds.minZ + bounds.maxZ) / 2;
  const camRight = uniform(V3(1, 0, 0)), camUp = uniform(V3(0, 1, 0));
  /** A card's corner, turned to face the camera: `centre` and `size` are nodes. */
  const billboard = (centre, size, stretch = 1) => centre.add(camRight.mul(positionLocal.x.mul(size))).add(camUp.mul(positionLocal.y.mul(size).mul(stretch)));
  const boltDir = uniform(V3(0.45, 0.35, -0.82).normalize());
  const viewDir = normalize(positionWorld.sub(cameraPosition));

  // ----- sky -----
  // The level's two sky colours, as Avara draws them: the horizon colour low, the sky
  // colour above, a clean blend between, and the ground's colour below the horizon. Storm
  // cloud from a noise texture only shades it a little, and lightning lights the cloud
  // from inside around the strike.
  const skyMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  const groundFar = uniform(new THREE.Color()); // the ground's colour as the lights leave its top
  {
    const up = max(viewDir.y, 0);
    const p = viewDir.xz.div(up.add(0.22)).mul(0.22).add(vec2(T.mul(0.004), T.mul(0.0015)));
    const c1 = noise(p).r, c2 = noise(p.mul(2.9).add(vec2(0.31, T.mul(0.003)))).a;
    const clouds = smoothstep(0.25, 0.85, c1.mul(0.62).add(c2.mul(0.38)));
    // Cloud shows only well above the horizon, as a darker and a paler patch of the sky's own colour.
    const high = smoothstep(0.12, 0.5, up).mul(look.clouds); // the level's "clouds": 0 a clear sky
    let sky = skyColor(viewDir).mul(mix(float(1), clouds.mul(0.7).add(0.62), high));
    const near = max(dot(viewDir, boltDir), 0);
    const lit = clouds.mul(clouds).mul(0.85).add(0.15).mul(near.pow(5).mul(0.5).add(near.pow(40).mul(0.8)).add(0.04));
    sky = sky.add(vec3(0.5, 0.62, 1.0).mul(flash).mul(lit));
    if (look.scenery === "synthwave") sky = synthSky(viewDir); // a retro sunset: sun, stars, a glowing horizon
    if (look.scenery === "ocean") sky = oceanSky(viewDir, sky); // stars as it darkens, the sun or moon low over the sea
    // Under the horizon: the ground as an endless floor would look from the eye, out past
    // the end of the real one (level.js), in the level's haze as the floor is (fogAmount):
    // where the floor stops, the ground goes on in the same colour and fades into the
    // horizon's as it nears it. A flat ground colour here was a dark band between the
    // floor's hazy edge and the sky (Octagon Pit). Over the sea, the haze it fades into.
    const down = max(viewDir.y.negate(), 1e-4);
    const reach = max(cameraPosition.y, 0.1).div(down); // metres along the view to y = 0
    const under = mix(vec3(groundFar), hazeColor(viewDir), float(1).sub(exp(reach.mul(U.haze).negate())));
    skyMat.colorNode = mix(look.scenery === "ocean" ? hazeColor(viewDir) : under, sky, smoothstep(-0.004, 0.0, viewDir.y));
  }
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), skyMat);
  skyMesh.position.set(cx, 0, cz);
  skyMesh.renderOrder = -10;
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  // ----- haze -----
  // Avara's: the level's "haze" density, fading into the horizon colour. Thin, so the far
  // end of a lane keeps its colours.
  scene.fogNode = fog(hazeColor(viewDir), fogAmount(positionWorld));

  // ----- lights -----
  // The level's: an ambient light and its directional lights (shared.js turns Avara's
  // strengths and angles into these). The strongest casts the shadows. three.js divides a
  // light by pi on a matt surface, so each is given pi times its strength: a white face
  // square to a light of strength 1 comes out white. Lightning is one more directional
  // light, steep and cold, dark between strikes.
  const ambient = new THREE.AmbientLight(0xffffff, 1);
  scene.add(ambient);
  const suns = [];
  function fitShadow(light, toward) {
    // An orthographic box round the level, seen from the light.
    const z = toward.clone().normalize(), x = V3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x);
    let l = Infinity, r = -Infinity, bo = Infinity, t = -Infinity, n = Infinity, f = -Infinity;
    const back = 220, c = V3(cx, 0, cz), q = V3();
    for (const px of [bounds.minX - 3, bounds.maxX + 3]) for (const py of [0, 14]) for (const pz of [bounds.minZ - 3, bounds.maxZ + 3]) {
      q.set(px, py, pz).sub(c);
      l = Math.min(l, q.dot(x)); r = Math.max(r, q.dot(x)); bo = Math.min(bo, q.dot(y)); t = Math.max(t, q.dot(y));
      n = Math.min(n, back - q.dot(z)); f = Math.max(f, back - q.dot(z));
    }
    light.position.copy(c).addScaledVector(z, back);
    Object.assign(light.shadow.camera, { left: l, right: r, top: t, bottom: bo, near: Math.max(1, n - 5), far: f + 5 });
    light.shadow.camera.updateProjectionMatrix();
  }
  // Cascaded shadow maps (?off=csm for the old single map): three maps, each fitted to a
  // slice of the view, fine near the camera and coarse far off, so a shadow's edge is as
  // sharp on a 200 m level as on a small one. One map over the whole level gave about 10 cm
  // a texel there, and shadow edges crawled as you moved.
  let csm = null, csmView = "";
  function cascade(sun) {
    const reach = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) + 20;
    const margin = 80; // casters up to this far toward the sun from the part in view
    const cam = sun.shadow.camera, metres = -sun.shadow.bias * (cam.far - cam.near);
    Object.assign(cam, { near: 1, far: margin + reach * 1.5 });
    cam.updateProjectionMatrix();
    sun.shadow.bias = -metres / (cam.far - cam.near) / 2; // the same bias in metres, halved: the texels are finer (CSM adds it again for each farther map)
    csm = new CSMShadowNode(sun, { cascades: 3, maxFar: reach, mode: "practical", lightMargin: margin });
    csm.fade = true;
    sun.shadow.shadowNode = csm;
    csm._init({ camera, renderer }); // fitted to the game's camera, not to whichever (the mirror's, the sky capture's) first compiles a lit material
    csmView = viewKey();
  }
  const viewKey = () => `${camera.fov} ${camera.aspect} ${camera.near} ${camera.far} ${camera.zoom}`;
  function applyLights() {
    ambient.color.copy(look.ambient).multiplyScalar(Math.PI);
    look.dir.forEach((d, k) => {
      let sun = suns[k];
      if (!sun) {
        sun = new THREE.DirectionalLight(0xffffff, 1);
        scene.add(sun, sun.target);
        suns.push(sun);
      }
      sun.color.copy(d.color).multiplyScalar(Math.PI);
      sun.target.position.set(cx, 0, cz);
      sun.position.copy(sun.target.position).addScaledVector(d.toward, 220);
      if (k === 0) {
        sun.castShadow = on("shadows");
        const ks = HIGH ? 2048 : 1024;
        sun.shadow.mapSize.set(ks, ks);
        sun.shadow.bias = -0.0006;
        sun.shadow.normalBias = 0.06;
        if (csm) sun.position.copy(sun.target.position).addScaledVector(d.toward, 220);
        else fitShadow(sun, d.toward);
        if (sun.castShadow && camera && on("csm") && !csm) cascade(sun);
      }
    });
    groundFar.value.copy(look.ground).multiply(topTone());
  }
  applyLights();
  // Lamps that cast shadows (a level's "shadow": true, the first MAX_SHADOW_LAMPS) are
  // real spotlights; the shaders' pools leave them out (shared.js setLampColor). As bright
  // as a pool where the lamp points: three.js lights a matt face by colour × intensity /
  // (pi d²), the pool by colour × min(d0² / d², 1.5).
  const spots = look.lamps.map((l) => {
    if (!l.shadow) return null;
    const d0 = l.at.distanceTo(l.to);
    const spot = new THREE.SpotLight(l.color, 0, 0, Math.min(l.angle, Math.PI / 2.2), 0.55, 2);
    spot.position.copy(l.at);
    spot.target.position.copy(l.to);
    spot.userData.full = Math.PI * d0 * d0;
    spot.castShadow = on("shadows");
    const ks = HIGH ? 1024 : 512;
    spot.shadow.mapSize.set(ks, ks);
    spot.shadow.bias = -0.0005;
    spot.shadow.normalBias = 0.05;
    spot.shadow.camera.near = 0.5;
    spot.shadow.camera.far = d0 * 3 + 20;
    scene.add(spot, spot.target);
    return spot;
  });
  // What the simulation says each lamp is, drawn no faster than the flash limit (flash.js).
  const lampStep = lampLights(look.lamps.map((l) => l.lit));
  /**
   * The lamps now, from the simulation: `lit` 1 or 0 by place (an_lights), `gone` the
   * places whose fixture is shot out. A lamp fades out fast and comes on with a short,
   * shallow flicker, and shows each state a quarter second at least however fast the
   * level's signals switch it; its pool, beam, glare, cells and spotlight follow.
   */
  function setLamps(lit, gone, dt, t) {
    if (!look.lamps.length) return;
    look.lamps.forEach((l, k) => {
      const want = lit ? (lit[k] ?? 1) : 1;
      const shown = lampStep(k, want, dt, t);
      const part = lampParts[k];
      if (part) {
        part.group.visible = !gone?.has(k);
        part.lit.value = shown;
        if (part.haloAttr) { part.haloAttr.setY(part.haloAt, HALO_BRIGHT * shown); part.haloAttr.needsUpdate = true; }
      }
      if (beamLit) beamLit.array[k] = shown;
      if (spots[k]) spots[k].intensity = spots[k].userData.full * (look.lampK ?? 1) * shown;
      l.shown = shown;
    });
    setLampsLit(look.lamps.map((l) => l.shown));
  }
  const strike = new THREE.DirectionalLight(0xa9c0ff, 0);
  strike.position.set(cx + 50, 220, cz - 90);
  strike.target.position.set(cx, 0, cz);
  scene.add(strike, strike.target);

  // ----- beyond the walls -----
  // Red Kiln's kilns, stacks and bridge, and its lightning, are the "kiln" scenery; a level
  // that names another gets that instead (scenery.js), round its own walls.
  const kilnScene = look.scenery === "kiln";
  const w = dressWriter();
  // The scenery's own colours, lit by the level's lights like the yard: brick-red kilns
  // (the level's name), dark bands and chimneys, steel for the bridge and the lamps.
  const lin = (hex) => new THREE.Color(hex).toArray();
  const brick = lin("#94584f"), dark = lin("#4b2a3a"), steel = lin("#cfc7b0"), stackCol = lin("#7d7380"), band = lin("#d8d2c4");
  const steamAt = []; // filled as the kilns are placed
  const glows = [];

  /**
   * A kiln: a wide lower tier, a tall tapering upper tier with hot seams up its edges
   * and fire at the crown, and a porch facing `face` (an angle) with the molten mouth.
   */
  function kiln(x, z, R, H, sides, face, { seams = 3, porch = true, far = false } = {}) {
    const rot = face + Math.PI / sides; // a flat side toward `face`
    const fx = Math.sin(face), fz = Math.cos(face);
    const mouth = V3(x + fx * R * 0.98, H * 0.19, z + fz * R * 0.98);
    const crown = V3(x, H, z);
    const heatOf = (p) => Math.min(1, 0.9 * Math.exp(-p.distanceTo(mouth) / (R * 0.75)) + 0.75 * Math.exp(-p.distanceTo(crown) / (R * 0.55)));
    const body = { col: brick, heat: heatOf, kind: KIND.brick };
    const t1 = H * 0.3;
    w.frustum(x, z, 0, t1, R, R * 0.9, sides, rot, body);
    const up = w.frustum(x, z, t1, H, R * 0.8, R * 0.4, sides, rot, body, false);
    // The crown: a lit lip (the fire inside shows only in the steam above it).
    w.frustum(x, z, H, H + R * 0.05, R * 0.43, R * 0.43, sides, rot, { col: dark, emit: scaled(EMBER, 1.2) }, false);
    // Ribs up the edges that face the yard: dark iron, not light (glowing seams are the walkers').
    for (let k = 0; k < seams; k++) {
      const i = ((k % 2 ? -1 : 1) * Math.ceil(k / 2) + sides) % sides;
      const a = up.lo[i], b = up.hi[i];
      const out = V3(a.x - x, 0, a.z - z).normalize().multiplyScalar(R * 0.012);
      w.beam(V3().addVectors(a, out), V3().addVectors(b, out), R * 0.03, { col: dark });
    }
    // Bands round the tiers.
    w.frustum(x, z, t1 - R * 0.03, t1 + R * 0.05, R * 0.93, R * 0.93, sides, rot, { col: dark, heat: heatOf }, true);
    if (porch) {
      // The porch: a tapering block standing out from the kiln, with the mouth in its face.
      const pw = R * 0.62, ph = H * 0.36, pd = R * 0.32;
      const rt = V3(fz, 0, -fx); // to the mouth's right as you face it
      const P = (s, y, o) => V3(x + fx * (R * 0.82 + o) + rt.x * s, y, z + fz * (R * 0.82 + o) + rt.z * s);
      const mid = P(0, ph / 2, pd / 2);
      const pb = pw / 2, pt = pw * 0.36;
      const shell = { col: brick, heat: heatOf, kind: KIND.brick };
      w.quad(P(-pb, 0, 0), P(-pb, 0, pd), P(-pt, ph, pd), P(-pt, ph, 0), mid, shell);
      w.quad(P(pb, 0, 0), P(pb, 0, pd), P(pt, ph, pd), P(pt, ph, 0), mid, shell);
      w.quad(P(-pt, ph, 0), P(pt, ph, 0), P(pt, ph, pd), P(-pt, ph, pd), mid, shell);
      // The face, as a frame round the opening.
      const ob = pb * 0.74, ot = pt * 0.7, oy0 = ph * 0.22, oy1 = ph * 0.86;
      const lerp = (y) => pb + (pt - pb) * (y / ph);
      const front = { col: brick, heat: () => 1, kind: KIND.brick };
      w.quad(P(-pb, 0, pd), P(pb, 0, pd), P(lerp(oy0), oy0, pd), P(-lerp(oy0), oy0, pd), mid, front);
      w.quad(P(-lerp(oy1), oy1, pd), P(lerp(oy1), oy1, pd), P(pt, ph, pd), P(-pt, ph, pd), mid, front);
      w.quad(P(-lerp(oy0), oy0, pd), P(-ob, oy0, pd), P(-ot, oy1, pd), P(-lerp(oy1), oy1, pd), mid, front);
      w.quad(P(lerp(oy0), oy0, pd), P(ob, oy0, pd), P(ot, oy1, pd), P(lerp(oy1), oy1, pd), mid, front);
      // The fire: white-hot low in the middle, deep orange at the rim.
      const core = P(0, oy0 + (oy1 - oy0) * 0.3, pd - 0.5);
      const rim = [P(-ob, oy0, pd - 0.5), P(ob, oy0, pd - 0.5), P(ot, oy1, pd - 0.5), P(-ot, oy1, pd - 0.5)];
      const fire = { emit: (p) => (p === core ? scaled(HOT, far ? 3 : 4) : scaled(EMBER, far ? 1.6 : 2.2)) };
      for (let i = 0; i < 4; i++) w.tri(core, rim[i], rim[(i + 1) % 4], null, fire);
      // A grate of dark bars across the fire, and a lintel: something to read its size by.
      if (!far) {
        const bar = { col: dark, heat: () => 0.5 };
        for (const s of [-0.5, 0, 0.5]) w.beam(P(ob * s, oy0, pd + 0.4), P(ot * s, oy1, pd + 0.4), R * 0.03, bar);
        w.beam(P(-ob * 0.86, oy0 + (oy1 - oy0) * 0.62, pd + 0.4), P(ob * 0.86, oy0 + (oy1 - oy0) * 0.62, pd + 0.4), R * 0.03, bar);
      }
      steamAt.push({ at: P(0, oy0, pd + R * 0.1), n: far ? 5 : 14, size: R * 0.5, rise: H * 0.5, spread: R * 0.5, heat: 1 });
      glows.push({ at: P(0, ph * 0.55, pd + 1), size: R * 1.1, k: far ? 0.1 : 0.24, c: FIRE_GLOW });
    }
    steamAt.push({ at: V3(x, H - R * 0.05, z), n: far ? 5 : 10, size: R * 0.62, rise: H * 0.55, spread: R * 0.3, heat: 0.75 });
    glows.push({ at: V3(x, H + R * 0.1, z), size: R * 0.9, k: far ? 0.06 : 0.12, c: FIRE_GLOW });
  }
  const toYard = (x, z, ax = cx, az = cz) => Math.atan2(ax - x, az - z);
  // The big one stands on the yard's axis beyond the south wall, where the default view looks.
  if (kilnScene) {
  kiln(62, -84, 46, 82, 8, toYard(62, -84, 68, 60), { seams: 5 });
  kiln(-44, -24, 30, 60, 6, toYard(-44, -24, 30, 50), { seams: 3 });
  kiln(180, -22, 26, 50, 6, toYard(180, -22, 110, 40), { seams: 3 });
  kiln(196, -150, 44, 104, 8, toYard(196, -150), { seams: 3, far: true });
  kiln(-40, -230, 52, 118, 8, toYard(-40, -230), { seams: 3, far: true });
  kiln(-120, 90, 36, 76, 6, toYard(-120, 90), { seams: 3, far: true });
  kiln(250, 120, 40, 84, 8, toYard(250, 120), { seams: 3, far: true });
  }

  /** A dome kiln: a faceted half-sphere with a ring of firelit windows. */
  function dome(x, z, R) {
    const seg = 12, rings = 4, mid = V3(x, R * 0.3, z);
    const P = (i, j) => { const t = (i / seg) * Math.PI * 2, e = (j / rings) * (Math.PI / 2); return V3(x + Math.sin(t) * Math.cos(e) * R, Math.sin(e) * R, z + Math.cos(t) * Math.cos(e) * R); };
    const heatOf = (p) => 0.75 * Math.exp(-Math.abs(p.y - R * 0.3) / (R * 0.3));
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const lit = j === 0 && i % 2 === 0;
      const o = lit ? { col: dark, emit: (p) => scaled(p.y > 1 ? EMBER : HOT, p.y > 1 ? 1.8 : 3.5) } : { col: brick, heat: heatOf, kind: KIND.brick };
      if (j === rings - 1) w.tri(P(i, j), P(i + 1, j), P(0, rings), mid, o);
      else w.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), mid, o);
    }
    steamAt.push({ at: V3(x, R * 0.9, z), n: 6, size: R * 0.8, rise: R * 1.6, spread: R * 0.5, heat: 0.6 });
    glows.push({ at: V3(x, R * 0.35, z), size: R * 1.6, k: 0.1, c: FIRE_GLOW });
  }
  if (kilnScene) {
    dome(-52, 84, 30);
    dome(192, 66, 27);
    dome(70, 190, 34);
  }

  /** A chimney: tapering, banded, with a beacon and a plume. */
  function stack(x, z, h, r) {
    const o = { col: stackCol, kind: KIND.concrete };
    w.frustum(x, z, 0, h, r, r * 0.55, 8, 0.3, o, false);
    w.frustum(x, z, h, h + r * 0.6, r * 0.7, r * 0.7, 8, 0.3, o, true);
    w.frustum(x, z, h * 0.62, h * 0.62 + r * 0.5, r * 0.8, r * 0.8, 8, 0.3, o, true);
    // Painted bands near the top, as a tall chimney carries for aircraft (cream, not red: red-orange is a team's).
    for (const f of [0.84, 0.9]) w.frustum(x, z, h * f, h * f + r * 0.7, r * (1 - 0.45 * f) + 0.05, r * (1 - 0.45 * (f + 0.03)) + 0.05, 8, 0.3, { col: band, kind: KIND.steel }, false);
    for (const t of [0, 2.1, 4.2]) w.box(x + Math.sin(t) * r * 0.75, h * 0.95, z + Math.cos(t) * r * 0.75, 0.9, 0.9, 0.9, 0, { emit: [3, 0.15, 0.3] });
    steamAt.push({ at: V3(x, h + r, z), n: 5, size: r * 3.4, rise: 34, spread: r, heat: 0.22, drift: 70 });
  }
  // Beyond the works, so the yard never runs out into flat ground and a band of sky (from
  // the scout's height too): slag heaps and spoil tips scattered between the kilns, some
  // still smouldering, and the low black hills of old tipping all the way round.
  if (kilnScene) {
    const slag = lin("#3a3336"), slag2 = lin("#524649"), EM = [1.0, 0.36, 0.1];
    for (let n = 0; n < 16; n++) {
      const a = n * 0.393 + 0.2 * Math.sin(n * 7.1), d = 150 + 90 * (0.5 + 0.5 * Math.sin(n * 3.7));
      const x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d;
      const r = 9 + 9 * (0.5 + 0.5 * Math.sin(n * 5.3)), h = 5 + 9 * (0.5 + 0.5 * Math.cos(n * 2.9));
      w.frustum(x, z, -1, h, r, r * 0.35, 7, n, { col: n % 2 ? slag : slag2, kind: KIND.basalt }, true);
      if (n % 3 === 0) {
        w.box(x, h + 0.2, z, r * 0.5, 0.4, r * 0.5, n, { col: dark, emit: scaled(EM, 1.4) });
        glows.push({ at: V3(x, h + 1, z), size: r * 0.9, k: 0.12, c: EM });
        steamAt.push({ at: V3(x, h + 0.5, z), n: 4, size: r * 0.5, rise: 18, spread: r * 0.3, heat: 0.3, drift: 50, dust: 0.3, dark: 1 });
      }
    }
    ridgeRing(w, cx, cz, { r0: 300, r1: 720, ridgeR: 470, wob: 46, h0: 26, h1: 62, seed: 12, segs: 96, steps: 10, col: lin("#2d2a2e"), kind: KIND.basalt, sharp: 1.1 });
  }
  if (kilnScene) for (const s of [[18, -52, 128, 4.6], [110, -48, 108, 4], [136, -74, 140, 5.2], [-10, -100, 126, 5], [152, -34, 92, 3.6], [-72, 24, 104, 4.2], [214, 4, 112, 4.6], [100, -170, 156, 6], [26, -176, 146, 6], [-66, 120, 96, 4], [204, 104, 100, 4.2], [-6, -44, 84, 3.4]]) stack(...s);

  // The conveyor bridge: a steel truss high across the yard from a tower beyond the west
  // wall to one beyond the east wall, carrying floodlight banks on its underside.
  const bridge = { a: V3(152, 24, 112), b: V3(-12, 24, 36) };
  // Scenery with parts of its own that move (scenery.js) hands back an update and an ear for the match's events.
  const sceneryLive = kilnScene ? null : dressScenery(look.scenery, { w, steamAt, glows, bounds, cx, cz, extent: look.extent, scene, makeWriter: dressWriter, billboard });
  // The sea and the rig standing in it (ocean.js), and a derrick over each quake with "drill":
  // all in `rig`, which main.js shakes with the level when a quake goes off.
  const rig = new THREE.Group();
  rig.name = "rig";
  scene.add(rig);
  const ocean = look.scenery === "ocean" ? buildOcean(scene, { cx, cz, makeWriter: dressWriter, rig }) : null;
  const drills = buildDrills(scene, { makeWriter: dressWriter, glows, rig });
  // Pods hanging in the air get retro-thrusters (machinery.js).
  floaters(w, look.solids, glows);
  // The level's own "vents": steam, smoke, fire or dust rising where it says, with any scenery.
  // One with "every" flares instead (below): idle but for a pilot flame, then a gout every
  // so often on the match clock.
  const flaring = look.vents.filter((v) => v.every > 0);
  for (const v of flaring) if (v.kind === "fire") {
    const at = V3(...v.at), k = v.size;
    steamAt.push({ at, n: 3, size: 0.7 * k, rise: 2.5 * k, spread: 0.3 * k, heat: 1, drift: 6 });
    glows.push({ at: V3(at.x, at.y + 0.4 * k, at.z), size: 1.8 * k, k: 0.3, c: HOT });
  }
  for (const v of look.vents) {
    if (v.every > 0) continue;
    const at = V3(...v.at), k = v.size;
    if (v.kind === "steam") steamAt.push({ at, n: 6, size: 5 * k, rise: 26 * k, spread: 2.5 * k, heat: 0.04, drift: 40 });
    else if (v.kind === "smoke") steamAt.push({ at, n: 7, size: 5 * k, rise: 30 * k, spread: 2 * k, heat: 0.1, drift: 55, dust: 0.35, dark: 1 });
    else if (v.kind === "dust") steamAt.push({ at, n: 5, size: 7 * k, rise: 6 * k, spread: 10 * k, heat: 0, drift: 90, dust: 1 });
    else {
      steamAt.push({ at, n: 9, size: 2.6 * k, rise: 20 * k, spread: 1.8 * k, heat: 1, drift: 24 });
      glows.push({ at: V3(at.x, at.y + 1.2 * k, at.z), size: 7 * k, k: 0.35, c: HOT });
    }
  }
  if (on("bridge") && kilnScene) {
    const { a, b } = bridge;
    const len = a.distanceTo(b), d = V3().subVectors(b, a).normalize(), side = V3(-d.z, 0, d.x);
    const bw = 2.6, bh = 5, bays = Math.round(len / 6.2);
    const o = { col: steel, heat: 0.12, kind: KIND.steel };
    const at = (t, s, y) => V3().copy(a).addScaledVector(d, t * len).addScaledVector(side, s * bw).setY(a.y + y);
    for (const s of [-1, 1]) for (const y of [0, bh]) w.beam(at(0, s, y), at(1, s, y), 0.55, o);
    for (let i = 0; i <= bays; i++) {
      const t = i / bays;
      for (const s of [-1, 1]) {
        w.beam(at(t, s, 0), at(t, s, bh), 0.3, o);
        if (i < bays) w.beam(at(t, s, i % 2 ? bh : 0), at((i + 1) / bays, s, i % 2 ? 0 : bh), 0.26, o);
      }
      w.beam(at(t, -1, bh), at(t, 1, bh), 0.26, o);
      w.beam(at(t, -1, 0), at(t, 1, 0), 0.26, o);
    }
    // The belt's trough inside the truss, and a hot strip of ore riding it.
    w.box((a.x + b.x) / 2, a.y + 1.5, (a.z + b.z) / 2, len, 0.7, 2.6, Math.atan2(-d.z, d.x), { col: dark, heat: 0.1 });
    // Towers at each end, outside the walls.
    for (const p of [a, b]) {
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) w.beam(V3(p.x + i * 4, 0, p.z + j * 4), V3(p.x + i * 2.6, p.y + bh, p.z + j * 2.6), 0.7, o);
      for (let y = 0; y < 4; y++) for (const [i, j, k, l] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
        const f0 = 4 - (1.4 * y) / 4.8, f1 = 4 - (1.4 * (y + 1)) / 4.8;
        w.beam(V3(p.x + i * f0, y * 6, p.z + j * f0), V3(p.x + k * f1, (y + 1) * 6, p.z + l * f1), 0.3, o);
      }
    }
  }
  // Floodlight fixtures: a bank of cold cells; the wall-top ones stand on a mast with an arm.
  // Each lamp's head is its own: it goes dark when the lamp is switched off, and is gone
  // while its fixture is shot out (lampParts, setLamps).
  const lampParts = FLOODS.map(() => null);
  for (const [fi, f] of FLOODS.entries()) {
    const [x, y, z] = f.at;
    if (y > 20 && !on("bridge")) continue;
    const yaw = Math.atan2(f.to[0] - x, f.to[2] - z);
    const head = dressWriter(), cells = dressWriter();
    head.box(x, y + 0.35, z, 2.6, 0.5, 1.5, yaw, { col: steel });
    for (const i of [-0.8, 0, 0.8]) for (const j of [-0.36, 0.36]) {
      const ox = Math.cos(yaw) * i + Math.sin(yaw) * j, oz = -Math.sin(yaw) * i + Math.cos(yaw) * j;
      cells.box(x + ox, y + 0.06, z + oz, 0.62, 0.12, 0.5, yaw, { emit: scaled(f.c.toArray(), 4.4) });
    }
    lampParts[fi] = { head, cells, glow: glows.length };
    // The glare round the lamp: a soft card of its own colour.
    glows.push({ at: V3(x, y, z), size: 6, k: HALO_BRIGHT, c: f.c.toArray(), lamp: true, fi });
    if (y < 20) {
      // A mast behind the lamp, from the ground (on Red Kiln it rises out of the wall top),
      // and the arm out to it.
      const back = V3(x - Math.sin(yaw) * 3.4, 0, z - Math.cos(yaw) * 3.4);
      w.beam(V3(back.x, 0, back.z), V3(back.x, y + 0.9, back.z), 0.32, { col: steel });
      w.beam(V3(back.x, y + 0.8, back.z), V3(x, y + 0.6, z), 0.22, { col: steel });
    }
  }
  // Lit as Avara lights everything: the facet's colour times the level's ambient and
  // directional lights. On top, only a little baked heat right at each fire, the fires
  // themselves, and lightning.
  const dressMat = new THREE.MeshBasicNodeMaterial();
  {
    const alb = attribute("aColor", "vec3"), em = attribute("aEmit", "vec3"), heat = attribute("aHeat", "float"), kind = attribute("aKind", "float");
    const N = normalWorld, P = positionWorld;
    const dist = length(P.sub(cameraPosition));
    // What each facet is made of (surface.js): rock in strata, basalt, snow where the slope
    // holds it, sand, brick, painted steel, concrete, lit windows.
    const fam = sceneryAlbedo(alb, P, N, kind, { snowLine: look.scenery === "frozen" ? 75 : 90, dist, winCol: look.scenery === "synthwave" ? vec3(1.0, 0.45, 0.85) : undefined });
    const flick = noise(vec2(P.x.add(P.z).mul(0.004).add(T.mul(0.11)), P.y.mul(0.006).sub(T.mul(0.07))));
    const heatL = vec3(1.0, 0.55, 0.1).mul(heat.mul(heat).mul(heat).mul(flick.r.mul(0.5).add(0.75)).mul(0.9));
    const boltL = vec3(0.55, 0.68, 1.0).mul(flash.mul(max(dot(N, boltDir), 0).mul(1.2).add(0.1)));
    const fire = em.mul(flick.a.mul(0.5).add(0.75));
    // A sky fill in the horizon's colour, more on faces that look up: the shadowed side of a
    // ridge is the air's colour, not black.
    const fill = vec3(U.horizon).mul(N.y.mul(0.5).add(0.5).mul(0.24).add(0.1));
    const lit = fam.albedo.mul(lightSum(N).add(heatL).add(boltL).add(fill)).add(fire).add(fam.glow).add(keyGlint(N, P, fam.gloss)).add(rimLight(N, 0.05));
    // Aerial perspective, thicker low down: the far skyline stands in paler layers (and the
    // level's own haze, thinner than the yard's, so the far works stay its skyline).
    dressMat.colorNode = aerial(lit, P, { floorK: FAR_AIR, low: 0.5, hazeK: FAR_HAZE });
    dressMat.fog = false;
  }
  const dressing = new THREE.Mesh(w.build(), dressMat);
  dressing.frustumCulled = false;
  scene.add(dressing);
  // How far the scenery reaches from the yard's middle, for the camera's far plane (main.js):
  // a scenery grown for a big level must never be cut off by it.
  dressing.geometry.computeBoundingBox();
  const bb = dressing.geometry.boundingBox;
  const reach = bb.isEmpty() ? 0 : Math.max(...[bb.min.x, bb.max.x].flatMap((x) => [bb.min.z, bb.max.z].map((z) => Math.hypot(x - cx, z - cz))));
  // The lamps' heads: the steel lit as the dressing is, the cells their own light times
  // how lit the lamp is.
  for (const part of lampParts) {
    if (!part) continue;
    const lit = uniform(1);
    const cm = new THREE.MeshBasicNodeMaterial();
    cm.colorNode = attribute("aColor", "vec3").add(attribute("aEmit", "vec3").mul(lit));
    const group = new THREE.Group();
    group.add(new THREE.Mesh(part.head.build(), dressMat), new THREE.Mesh(part.cells.build(), cm));
    group.traverse((o) => { o.frustumCulled = false; });
    scene.add(group);
    Object.assign(part, { group, lit });
  }

  // ----- glow: soft cards of light hanging in the steam at each fire -----
  const quadGeo = new THREE.PlaneGeometry(1, 1);
  const shown = glows.filter((g) => (g.lamp ? on("cones") : on("steam")));
  if (shown.length) {
    const n = shown.length;
    const origin = new Float32Array(n * 3), par = new Float32Array(n * 2), tint = new Float32Array(n * 3);
    shown.forEach((g, i) => { origin.set([g.at.x, g.at.y, g.at.z], i * 3); par.set([g.size, g.k], i * 2); tint.set(g.c, i * 3); });
    const geo = quadGeo.clone();
    geo.setAttribute("aOrigin", new THREE.InstancedBufferAttribute(origin, 3));
    const parAttr = new THREE.InstancedBufferAttribute(par, 2);
    geo.setAttribute("aPar", parAttr);
    // A lamp's glare follows the lamp (setLamps).
    shown.forEach((g, i) => { if (g.lamp && lampParts[g.fi]) Object.assign(lampParts[g.fi], { haloAttr: parAttr, haloAt: i }); });
    geo.setAttribute("aTint", new THREE.InstancedBufferAttribute(tint, 3));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const o = attribute("aOrigin", "vec3"), p = attribute("aPar", "vec2");
    m.positionNode = billboard(o, p.x);
    const r = length(uv().sub(0.5)).mul(2);
    const fall = smoothstep(1, 0, r).pow(2.2);
    const pulse = sin(T.mul(2.3).add(o.x)).mul(0.06).add(0.94);
    m.colorNode = attribute("aTint", "vec3").mul(fall).mul(p.y).mul(pulse).mul(float(1).sub(vertexStage(fogAmount(o)).mul(0.6)));
    const mesh = new THREE.InstancedMesh(geo, m, n);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    scene.add(mesh);
  }

  // ----- steam and smoke: one instanced draw of soft cards -----
  let steamCount = 0;
  if (on("steam")) {
    const list = [];
    const r = (() => { let s = 7; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); })();
    for (const s of steamAt) for (let i = 0; i < (HIGH ? s.n : Math.ceil(s.n * 0.6)); i++) {
      list.push({ x: s.at.x + (r() - 0.5) * s.spread, y: s.at.y, z: s.at.z + (r() - 0.5) * s.spread, size: s.size * (0.75 + r() * 0.6), phase: (i + r() * 0.5) / s.n, rise: s.rise * (0.8 + r() * 0.4), heat: s.heat, drift: (s.drift ?? 30) * (0.7 + r() * 0.6), seed: r(), dust: s.dust ?? 0, dark: s.dark ?? 0 });
    }
    steamCount = list.length;
    const origin = new Float32Array(steamCount * 3), a = new Float32Array(steamCount * 4), b = new Float32Array(steamCount * 4);
    list.forEach((s, i) => { origin.set([s.x, s.y, s.z], i * 3); a.set([s.size, s.phase, s.rise, s.heat], i * 4); b.set([s.drift, s.seed, s.dust, s.dark], i * 4); });
    const geo = quadGeo.clone();
    geo.setAttribute("aOrigin", new THREE.InstancedBufferAttribute(origin, 3));
    geo.setAttribute("aA", new THREE.InstancedBufferAttribute(a, 4));
    geo.setAttribute("aB", new THREE.InstancedBufferAttribute(b, 4));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
    const o = attribute("aOrigin", "vec3"), A = attribute("aA", "vec4"), B = attribute("aB", "vec4");
    const life = fract(T.mul(0.035).add(A.y));
    const centre = o.add(vec3(WIND.x, 0, WIND.z).mul(life.mul(life).mul(B.x))).add(vec3(0, life.mul(A.z), 0));
    const size = A.x.mul(life.mul(1.3).add(0.55));
    m.positionNode = billboard(centre, size);
    const uvn = uv();
    const q = uvn.mul(0.42).add(vec2(B.y.mul(7.1), B.y.mul(3.3).sub(T.mul(0.012))));
    const billow = noise(q).a.mul(0.7).add(noise(q.mul(2.3)).r.mul(0.3));
    const round = smoothstep(1, 0.25, length(uvn.sub(0.5)).mul(2));
    const fade = smoothstep(0, 0.12, life).mul(smoothstep(1, 0.45, life));
    m.opacityNode = smoothstep(0.2, 0.7, billow).mul(round).mul(fade).mul(0.7);
    // Pale steam in the level's light, warm for a moment where it leaves the fire; lightning fills it.
    const glow = float(1).sub(life).pow(3).mul(A.w);
    const underlit = smoothstep(0.9, 0.1, uvn.y).mul(0.6).add(0.4);
    const pale = vec3(0.62, 0.64, 0.7).mul(lightSum(vec3(0, 1, 0))).mul(underlit.mul(0.35).add(0.65));
    let smoke = mix(pale, vec3(1.0, 0.62, 0.2).mul(1.3), glow.mul(underlit).mul(0.7)).mul(billow.mul(0.5).add(0.6));
    // Dust ("dust" 0..1 on a source): the ground's own colour in the light, blown off it.
    smoke = mix(smoke, vec3(U.ground).mul(lightSum(vec3(0, 1, 0))).mul(billow.mul(0.3).add(0.85)), B.z);
    // Smoke ("dark" 1 on a source, a vent's "smoke"): soot grey, warm only where it leaves the fire.
    smoke = mix(smoke, vec3(0.09, 0.085, 0.08).mul(lightSum(vec3(0, 1, 0)).add(0.15)).add(vec3(1.0, 0.5, 0.15).mul(glow.mul(0.5))), B.w);
    const fogged = vertexStage(fogAmount(centre).mul(0.5));
    const hz = vertexStage(hazeColor(normalize(centre.sub(cameraPosition))));
    m.colorNode = mix(smoke.add(vec3(0.4, 0.5, 0.8).mul(flash.mul(0.4))), hz, fogged);
    const mesh = new THREE.InstancedMesh(geo, m, steamCount);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    scene.add(mesh);
  }

  // ----- flares: vents with "every" -----
  // A gout of fire (or a burst of steam, smoke or dust) for "for" seconds every "every"
  // seconds of match time from "offset", so everyone sees it at once: cards streaming up
  // fast and big at the start, thinning as it dies, and for fire a glare round it.
  if (flaring.length && on("steam")) {
    const NF = HIGH ? 22 : 12;
    const n = flaring.length * NF;
    const origin = new Float32Array(n * 3), tm = new Float32Array(n * 4), kk = new Float32Array(n * 4);
    const KIND = { fire: 0, smoke: 1, steam: 2, dust: 3 };
    flaring.forEach((v, i) => { for (let j = 0; j < NF; j++) { const c = i * NF + j; origin.set(v.at, c * 3); tm.set([v.every, v.for, v.offset, v.size], c * 4); kk.set([(j + 0.37 * ((j * 7) % 5)) / NF, KIND[v.kind], (j * 0.618) % 1, 0], c * 4); } });
    const geo = quadGeo.clone();
    geo.setAttribute("aOrigin", new THREE.InstancedBufferAttribute(origin, 3));
    geo.setAttribute("aT", new THREE.InstancedBufferAttribute(tm, 4));
    geo.setAttribute("aK", new THREE.InstancedBufferAttribute(kk, 4));
    const o = attribute("aOrigin", "vec3"), A = attribute("aT", "vec4"), K = attribute("aK", "vec4");
    const local = mod(MATCH_T.sub(A.z), A.x);
    const env = smoothstep(0, 0.1, local).mul(smoothstep(A.y, A.y.mul(0.5), local));
    const burst = exp(local.mul(-2.2)).mul(step(local, A.y));
    const fire = float(1).sub(min(K.y, 1)), steamy = step(1.5, K.y).mul(step(K.y, 2.5)), dusty = step(2.5, K.y), sooty = step(0.5, K.y).mul(step(K.y, 1.5));
    const life = fract(T.mul(mix(float(0.55), float(1.6), fire)).add(K.x));
    const rise = A.w.mul(mix(float(9), float(5), fire.oneMinus())).mul(burst.mul(1.2).add(1)).mul(float(1).sub(dusty.mul(0.6)));
    const sway = vec3(sin(T.mul(3.1).add(K.z.mul(20))), 0, cos(T.mul(2.7).add(K.z.mul(17)))).mul(A.w.mul(0.25).mul(life));
    const centre = o.add(vec3(WIND.x, 0, WIND.z).mul(life.mul(life).mul(A.w).mul(2.5))).add(vec3(0, life.mul(rise), 0)).add(sway);
    const size = A.w.mul(life.mul(2.6).add(0.9)).mul(burst.mul(0.6).add(1)).mul(env.mul(0.5).add(0.5)).mul(step(0.002, env));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
    m.positionNode = billboard(centre, size);
    const uvn = uv();
    const q = uvn.mul(0.5).add(vec2(K.z.mul(5.3), K.x.mul(3.1).sub(T.mul(0.05))));
    const billow = noise(q).a.mul(0.65).add(noise(q.mul(2.4)).r.mul(0.35));
    const round = smoothstep(1, 0.2, length(uvn.sub(0.5)).mul(2));
    const flame = mix(vec3(1.0, 0.78, 0.38).mul(3.6), vec3(1.0, 0.32, 0.05).mul(2.4), smoothstep(0.02, 0.4, life)).mul(smoothstep(0.9, 0.55, life));
    const sootC = vec3(0.08, 0.075, 0.07).mul(lightSum(vec3(0, 1, 0)).add(0.2));
    const fireC = mix(flame, sootC, smoothstep(0.62, 0.9, life));
    const paleC = vec3(0.7, 0.72, 0.76).mul(lightSum(vec3(0, 1, 0)));
    const dustC = vec3(U.ground).mul(lightSum(vec3(0, 1, 0)));
    let col = mix(fireC, sootC, sooty);
    col = mix(col, paleC, steamy);
    col = mix(col, dustC, dusty);
    m.colorNode = col;
    m.opacityNode = smoothstep(0.2, 0.7, billow).mul(round).mul(env).mul(smoothstep(0, 0.08, life)).mul(smoothstep(1, 0.5, life)).mul(mix(float(0.7), float(0.95), fire));
    const mesh = new THREE.InstancedMesh(geo, m, n);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    scene.add(mesh);
    // The glare round a flaring fire.
    const fires = flaring.filter((v) => v.kind === "fire");
    if (fires.length) {
      const go = new Float32Array(fires.length * 3), gt = new Float32Array(fires.length * 4);
      fires.forEach((v, i) => { go.set(v.at, i * 3); gt.set([v.every, v.for, v.offset, v.size], i * 4); });
      const g2 = quadGeo.clone();
      g2.setAttribute("aOrigin", new THREE.InstancedBufferAttribute(go, 3));
      g2.setAttribute("aT", new THREE.InstancedBufferAttribute(gt, 4));
      const go2 = attribute("aOrigin", "vec3"), gT = attribute("aT", "vec4");
      const gl = mod(MATCH_T.sub(gT.z), gT.x);
      const genv = smoothstep(0, 0.1, gl).mul(smoothstep(gT.y, gT.y.mul(0.5), gl));
      const gb = exp(gl.mul(-2.2)).mul(step(gl, gT.y));
      const gm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      gm.positionNode = billboard(go2.add(vec3(0, gT.w.mul(3), 0)), gT.w.mul(gb.mul(8).add(9)).mul(step(0.002, genv)));
      const fall = smoothstep(1, 0, length(uv().sub(0.5)).mul(2)).pow(2.2);
      gm.colorNode = vec3(...HOT).mul(fall).mul(genv.mul(0.28).add(gb.mul(0.6)));
      const gmesh = new THREE.InstancedMesh(g2, gm, fires.length);
      gmesh.frustumCulled = false;
      gmesh.renderOrder = 5;
      scene.add(gmesh);
    }
  }

  // ----- floodlight beams: a cone of lit rain under each lamp -----
  let beamLit = null; // how lit each lamp is, for its beam
  if (on("cones") && FLOODS.length) {
    const pos = [], uvs = [], par = [], nrm = [], tint = [];
    const seg = 20;
    for (const [fi, f] of FLOODS.entries()) {
      if (f.at[1] > 20 && !on("bridge")) continue;
      const a = V3(...f.at), to = V3(...f.to);
      const d = V3().subVectors(to, a), len = d.length() * 1.04;
      d.normalize();
      const s = V3().crossVectors(d, Math.abs(d.y) > 0.95 ? V3(1, 0, 0) : V3(0, 1, 0)).normalize(), u = V3().crossVectors(d, s).normalize();
      const r0 = 0.5, r1 = Math.tan(f.angle * 0.86) * len;
      const P = (t, k) => { const r = k ? r1 : r0; return V3().copy(a).addScaledVector(d, k ? len : 0).addScaledVector(s, Math.cos(t) * r).addScaledVector(u, Math.sin(t) * r); };
      for (let i = 0; i < seg; i++) {
        const t0 = (i / seg) * Math.PI * 2, t1 = ((i + 1) / seg) * Math.PI * 2;
        const q = [[t0, 0], [t1, 0], [t1, 1], [t0, 0], [t1, 1], [t0, 1]];
        for (const [t, k] of q) {
          const p = P(t, k);
          pos.push(p.x, p.y, p.z); uvs.push(t / (Math.PI * 2), k); par.push(a.x, a.y, a.z, fi); tint.push(f.c.r, f.c.g, f.c.b);
          nrm.push(s.x * Math.cos(t) + u.x * Math.sin(t), s.y * Math.cos(t) + u.y * Math.sin(t), s.z * Math.cos(t) + u.z * Math.sin(t));
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute("aApex", new THREE.Float32BufferAttribute(par, 4));
    geo.setAttribute("aTint", new THREE.Float32BufferAttribute(tint, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const apex = attribute("aApex", "vec4");
    beamLit = uniformArray(FLOODS.map(() => 1), "float");
    const along = uv().y;
    // Bright where you look through the middle of the cone, nothing at its edge.
    const facing = abs(dot(normalize(normalView), positionViewDirection)).pow(1.6);
    const reach = float(1).div(along.mul(7).add(1)).mul(smoothstep(1, 0.55, along)).mul(smoothstep(0, 0.02, along));
    const rainUV = vec2(uv().x.mul(9).add(apex.w.mul(0.37)), along.mul(3).sub(T.mul(1.4)));
    // What the beam lights up: the rain falling through it (when it rains) and the mist.
    const lit = streaks(rainUV).r.mul(look.rain > 0 ? 1.3 : 0).add(noise(vec2(uv().x.mul(2), along.sub(T.mul(0.05)))).r.mul(0.5)).add(0.45);
    // A beam right in front of the eye would wash the view out, so it thins as you come up to it.
    const close = smoothstep(3, 16, length(positionWorld.sub(cameraPosition)));
    m.colorNode = attribute("aTint", "vec3").mul(facing).mul(reach).mul(lit).mul(CONE_BRIGHT).mul(close).mul(float(1).sub(fogAmount(positionWorld).mul(0.5))).mul(beamLit.element(int(apex.w)));
    const mesh = new THREE.Mesh(geo, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    scene.add(mesh);
  }

  // ----- rain -----
  // Thin, pale streaks: enough to say it is raining, never a veil over the view. What
  // lights a drop: the level's light, the floodlight it falls through, and lightning.
  const floodPos = FLOODS.slice(0, 3).map((f) => vec3(...f.at));
  const floodDir = FLOODS.slice(0, 3).map((f) => { const d = V3(...f.to).sub(V3(...f.at)).normalize(); return vec3(d.x, d.y, d.z); });
  const rainLight = (p) => {
    let c = vec3(0.5, 0.55, 0.66).add(vec3(0.6, 0.72, 1.0).mul(flash.mul(0.3)));
    for (let i = 0; i < floodPos.length; i++) {
      const v = p.sub(floodPos[i]), dl = length(v);
      const inCone = smoothstep(Math.cos(FLOODS[i].angle), Math.cos(FLOODS[i].angle * 0.6), dot(v.div(dl), floodDir[i]));
      c = c.add(vec3(0.6, 0.75, 1.0).mul(inCone.mul(float(40).div(dl.mul(dl).add(30)))));
    }
    return c;
  };
  const fall = V3(WIND.x * 5.5, -19, WIND.z * 5.5); // metres a second
  let rainCount = 0;
  if (on("rain") && look.rain > 0) {
    // Near rain: streaks in a box that wraps round the camera, each a quad turned to face you.
    // The level's "rain" sets how many: 1 is the old storm, Red Kiln's 0.5 half of it.
    rainCount = Math.round((HIGH ? RAIN_FULL.high : RAIN_FULL.low) * look.rain);
    const box = 44, tall = 26;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const id = instanceIndex.toFloat();
    const h = vec3(hash(id.mul(4)), hash(id.mul(4).add(1)), hash(id.mul(4).add(2))); // hash() takes whole numbers
    const travel = vec3(fall.x, fall.y, fall.z).mul(T);
    const wrap = vec3(box, tall, box);
    const rel = mod(h.mul(wrap).add(travel).sub(cameraPosition), wrap).sub(wrap.mul(0.5));
    const centre = cameraPosition.add(rel).add(vec3(0, tall * 0.3, 0));
    const axis = vec3(fall.x, fall.y, fall.z).normalize();
    const sideways = normalize(cross(axis, centre.sub(cameraPosition)));
    const len = hash(id.mul(4).add(3)).mul(0.5).add(0.45);
    m.positionNode = centre.add(axis.mul(positionLocal.y.mul(len))).add(sideways.mul(positionLocal.x.mul(0.011)));
    const dist = length(rel);
    const vis = smoothstep(2, 6, dist).mul(smoothstep(box * 0.5, box * 0.3, dist));
    const tip = smoothstep(0, 0.35, uv().y).mul(smoothstep(1, 0.5, uv().y));
    m.colorNode = vertexStage(rainLight(centre).mul(vis)).mul(tip).mul(RAIN_BRIGHT);
    const rain = new THREE.InstancedMesh(quadGeo, m, rainCount);
    rain.frustumCulled = false;
    rain.layers.set(1);
    rain.renderOrder = 8;
    scene.add(rain);
  }
  // Far rain: one sheet of streaks scrolling on a cylinder round the camera, faint: one
  // layer of overdraw, and no brighter than it takes to see it move.
  const sheets = [];
  if (on("rain") && look.rain > 0) {
    const windAz = Math.atan2(WIND.x, WIND.z);
    for (const [radius, reps, vrep, speed, k, ch] of HIGH ? [[18, 18, 7, 3.2, SHEET_BRIGHT * look.rain, "g"]] : [[12, 12, 6, 3.6, SHEET_BRIGHT * look.rain, "r"]]) {
      const g = new THREE.CylinderGeometry(radius, radius, radius * 2.6, 40, 1, true);
      const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, fog: false });
      const ang = uv().x.mul(Math.PI * 2);
      // The wind leans the streaks one way upwind and the other way downwind.
      const lean = sin(ang.sub(windAz + Math.PI / 2)).mul(0.28);
      const su = uv().x.mul(reps).add(uv().y.mul(lean).mul(vrep));
      const s = streaks(vec2(su, uv().y.mul(vrep).add(T.mul(speed))))[ch];
      const edge = smoothstep(0, 0.3, uv().y).mul(smoothstep(1, 0.7, uv().y));
      m.colorNode = rainLight(positionWorld).mul(s).mul(edge).mul(k);
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      mesh.layers.set(1);
      mesh.renderOrder = 7;
      scene.add(mesh);
      sheets.push(mesh);
    }
  }

  // ----- embers: hot streaks riding the wind across the yard -----
  let emberCount = 0;
  // The level's "embers", 0 to 1 (off by default: on Red Kiln they were far too busy; ?embers tries them).
  if (on("embers") && look.embers > 0) {
    emberCount = Math.max(1, Math.round((HIGH ? 1300 : 450) * look.embers));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const id = instanceIndex.toFloat();
    const h = vec3(hash(id.mul(4).add(40001)), hash(id.mul(4).add(40002)), hash(id.mul(4).add(40003)));
    const wrap = vec3(60, 18, 60);
    const speed = h.x.mul(5).add(7);
    const vel = vec3(WIND.x, 0.12, WIND.z).mul(speed);
    const wob = vec3(sin(T.mul(1.9).add(id)), cos(T.mul(1.3).add(id.mul(1.7))).mul(0.8), sin(T.mul(1.1).add(id.mul(0.6)))).mul(0.6);
    const rel = mod(h.mul(wrap).add(vel.mul(T)).add(wob).sub(cameraPosition), wrap).sub(wrap.mul(0.5));
    const centre = cameraPosition.add(rel).add(vec3(0, 6.5, 0));
    const axis = normalize(vel.add(vec3(0, cos(T.mul(1.3).add(id.mul(1.7))).mul(1.5), 0)));
    const sideways = normalize(cross(axis, centre.sub(cameraPosition)));
    const size = hash(id.mul(4).add(40000)).mul(0.035).add(0.03);
    m.positionNode = centre.add(axis.mul(positionLocal.x.mul(size.mul(7)))).add(sideways.mul(positionLocal.y.mul(size)));
    const dist = length(rel);
    const twinkle = sin(T.mul(h.y.mul(9).add(4)).add(id.mul(3.1))).mul(0.35).add(0.65);
    const vis = smoothstep(1.2, 4, dist).mul(smoothstep(35, 22, dist)).mul(twinkle);
    const core = smoothstep(1, 0.2, length(uv().sub(0.5)).mul(2));
    m.colorNode = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.5, 0.14), h.z.mul(h.z)).mul(vertexStage(vis)).mul(core).mul(9);
    const embers = new THREE.InstancedMesh(quadGeo, m, emberCount);
    embers.frustumCulled = false;
    embers.renderOrder = 9;
    scene.add(embers);
  }

  // ----- snow and ash: flakes drifting down round the camera -----
  // The level's "snow" and "ash", 0 to 1: soft round flakes in a box that wraps round the
  // camera, falling slowly, riding the wind and swaying. Snow is white in the level's light;
  // ash is grey, falls slower, drifts further and tumbles.
  const flakeCounts = {};
  const flakes = (name, amount, o) => {
    if (!on(name) || amount <= 0) return;
    const count = Math.max(1, Math.round((HIGH ? o.high : o.low) * amount));
    flakeCounts[name] = count;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
    const id = instanceIndex.toFloat();
    const h = vec3(hash(id.mul(4).add(o.seed)), hash(id.mul(4).add(o.seed + 1)), hash(id.mul(4).add(o.seed + 2)));
    const wrap = vec3(o.box, o.tall, o.box);
    const vel = vec3(WIND.x * o.drift, -o.fall, WIND.z * o.drift).mul(h.y.mul(0.5).add(0.75));
    const sway = vec3(sin(T.mul(o.rate).add(id.mul(1.7))), 0, cos(T.mul(o.rate * 0.8).add(id.mul(2.3)))).mul(o.sway);
    const rel = mod(h.mul(wrap).add(vel.mul(T)).add(sway).sub(cameraPosition), wrap).sub(wrap.mul(0.5));
    const centre = cameraPosition.add(rel).add(vec3(0, o.tall * 0.25, 0));
    const tumble = o.tumble ? abs(sin(T.mul(h.z.mul(3).add(1.5)).add(id))).mul(0.7).add(0.3) : float(1);
    const size = hash(id.mul(4).add(o.seed + 3)).mul(o.size[1] - o.size[0]).add(o.size[0]);
    m.positionNode = centre.add(camRight.mul(positionLocal.x.mul(size))).add(camUp.mul(positionLocal.y.mul(size.mul(tumble))));
    const dist = length(rel);
    const vis = smoothstep(0.6, 2.5, dist).mul(smoothstep(o.box * 0.5, o.box * 0.3, dist));
    const round = smoothstep(0.5, 0.15, length(uv().sub(0.5)));
    const fogged = vertexStage(fogAmount(centre));
    m.colorNode = mix(vec3(...o.color).mul(lightSum(vec3(0, 1, 0)).add(o.lift)), hazeColor(vec3(0, 0, 1)), fogged);
    m.opacityNode = round.mul(vertexStage(vis)).mul(o.alpha);
    const mesh = new THREE.InstancedMesh(quadGeo, m, count);
    mesh.frustumCulled = false;
    mesh.renderOrder = 8;
    scene.add(mesh);
  };
  flakes("snow", look.snow, { high: 7000, low: 2600, seed: 50001, box: 40, tall: 22, fall: 1.3, drift: 1.6, sway: 0.5, rate: 1.1, size: [0.05, 0.11], color: [0.92, 0.94, 1.0], lift: 0.3, alpha: 0.9 });
  // Dust: fine sand grains blowing fast and low along the wind, barely falling.
  flakes("dust", look.dust, { high: 3500, low: 1300, seed: 70001, box: 46, tall: 14, fall: 0.12, drift: 5.5, sway: 0.3, rate: 1.6, size: [0.012, 0.035], color: [0.86, 0.72, 0.5], lift: 0.12, alpha: 0.35 });
  flakes("ash", look.ash, { high: 4500, low: 1700, seed: 60001, box: 40, tall: 22, fall: 0.55, drift: 2.6, sway: 0.8, rate: 0.7, size: [0.04, 0.1], color: [0.2, 0.19, 0.18], lift: 0.08, alpha: 0.85, tumble: true });

  // ----- lightning -----
  // One forked bolt, built once, far beyond the stacks. It is always drawn (so nothing
  // compiles on the first strike) and is black between strikes.
  const bolt = new THREE.Group();
  {
    const pos = [];
    const r = (() => { let s = 20; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); })();
    const strand = (x0, y0, x1, y1, width, steps, depth) => {
      let px = x0, py = y0;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const x = x0 + (x1 - x0) * t + (i < steps ? (r() - 0.5) * (y0 - y1) * 0.11 : 0), y = y0 + (y1 - y0) * t + (r() - 0.5) * 4;
        const wd = width * (1 - t * 0.5);
        const dx = x - px, dy = y - py, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * wd, ny = (dx / l) * wd;
        pos.push(px - nx, py - ny, 0, px + nx, py + ny, 0, x + nx, y + ny, 0, px - nx, py - ny, 0, x + nx, y + ny, 0, x - nx, y - ny, 0);
        if (depth > 0 && r() < 0.24) strand(x, y, x + (r() - 0.5) * 150, y - (40 + r() * 70), width * 0.45, 7, depth - 1);
        px = x; py = y;
      }
    };
    strand(0, 330, 34, 20, 1.5, 22, 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    m.colorNode = vec3(0.72, 0.8, 1.0).mul(flash.mul(flash).mul(45));
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(0, 0, -330);
    mesh.frustumCulled = false;
    bolt.add(mesh);
    if (kilnScene) bolt.position.set(70, 0, 104);
    else bolt.position.set(cx, 0, cz);
    scene.add(bolt);
  }
  // Strikes come on a fixed, seeded schedule (so a frozen clock always shows the same
  // frame): the first at 4.64 s, then every 5 to 11 s at the level's "lightning" 1 (2 twice
  // as often), each at its own bearing.
  const strikes = [{ t: 4.64, az: -0.3 }];
  const often = Math.max(look.lightning, 0.05);
  for (let i = 1; i < 400 * Math.max(1, often); i++) {
    const rr = (k) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
    strikes.push({ t: strikes[i - 1].t + (5 + rr(1) * 6) / often, az: (rr(2) - 0.5) * 2.4 - 0.2 });
  }
  const envelope = (s) => (s < 0 ? 0 : s < 0.05 ? 1 : s < 0.11 ? 0.2 : s < 0.2 ? 0.95 : Math.max(0, 0.95 - (s - 0.2) * 2.6));
  const m4 = new THREE.Matrix4();
  /** `t`: the page's clock (shaders); `matchT`: the match's, which the light's cycle follows so every player sees the same hour. */
  let heard = null; // main.js's sound system, once it has one (hear)
  const flareWas = flaring.map(() => 1e9);
  function update(t, camera, matchT = t) {
    // The sky goes where the camera goes, just inside the far plane: it's drawn first and
    // writes no depth, so everything at any distance is drawn over it, and no camera (a
    // scout, the ghost, a big level's corner) ever sees past its edge.
    skyMesh.position.copy(camera.position);
    skyMesh.scale.setScalar((camera.far * 0.9) / 700);
    if (look.moving) { lightAt(matchT); applyLights(); }
    if (csm && viewKey() !== csmView) { csmView = viewKey(); csm.updateFrustums(); } // the view's shape changed (fov, window size)
    MATCH_T.value = matchT;
    drills?.update(t, matchT, camera, heard);
    ocean?.update(camera);
    // A flare's roar as it lights.
    flaring.forEach((v, i) => {
      const local = (((matchT - v.offset) % v.every) + v.every) % v.every;
      if (local < flareWas[i] && local < 0.5 && matchT > 0.2) heard?.play?.("roar", { def: { id: "name:synth:roar" }, pos: v.at, vol: (v.kind === "fire" ? 28 : 14) * v.size, rate: v.kind === "fire" ? 1 : 1.7, why: `a ${v.kind} vent flares` });
      flareWas[i] = local;
    });
    m4.extractRotation(camera.matrixWorld);
    camRight.value.set(1, 0, 0).applyMatrix4(m4);
    camUp.value.set(0, 1, 0).applyMatrix4(m4);
    for (const s of sheets) s.position.copy(camera.position);
    let cur = strikes[0];
    for (const s of strikes) { if (s.t > t) break; cur = s; }
    const f = look.lightning > 0 ? envelope(t - cur.t) : 0;
    flash.value = f;
    bolt.rotation.y = cur.az;
    boltDir.value.set(-Math.sin(cur.az) * 0.9, 0.42, -Math.cos(cur.az) * 0.9).normalize();
    strike.intensity = f * 1.4;
    sceneryLive?.update?.(t, camera);
  }
  /** A cube map of the sky and everything beyond the walls, from the middle of the yard, prefiltered for reflections. */
  function captureEnvironment(renderer) {
    // Dimmed: main.js shows the map at 2.2, set when the sky was black. At that strength a
    // lit, coloured yard turns a walker's black ceramic into a mid-grey mirror of the level
    // and the walker is lost against it; at about 1 the shell stays dark and keeps its glints.
    const DIM = 0.45;
    const dimmed = (mat) => { const m = mat.clone(); m.colorNode = mat.colorNode.mul(DIM); return m; };
    const env = new THREE.Scene();
    const sky2 = new THREE.Mesh(skyMesh.geometry, dimmed(skyMat));
    sky2.position.copy(skyMesh.position);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), new THREE.MeshBasicNodeMaterial({ fog: false }));
    ground.material.colorNode = vec3(groundFar).mul(DIM);
    ground.position.set(cx, 0, cz);
    env.add(sky2, new THREE.Mesh(dressing.geometry, dimmed(dressMat)), ground);
    env.fogNode = scene.fogNode;
    const target = new THREE.PMREMGenerator(renderer).fromScene(env, 0, 0.5, 1500, { position: V3(cx, 2.5, cz) });
    return target.texture;
  }
  /** Something was destroyed at `pos` ([x, y, z]); the scenery may answer it (the Gullet eats). `sound`: main.js's. */
  const destroyed = (pos, sound) => {
    sceneryLive?.destroyed?.(pos, sound);
    // Into the sea: a splash, and rings of foam.
    if (ocean && pos[1] < SEA_DEATH) {
      ocean.splash(pos);
      sound?.play?.("splash", { def: { id: "name:synth:splash" }, pos, vol: 30, why: "something fell into the sea" });
    }
  };
  /** A quake went off at `pos` ([x, y, z]; main.js, event 23): its derrick slams down. */
  const quake = (pos, matchT) => drills?.quake(pos, matchT);
  /** main.js's sound system, for the drill's whine and the flares' roar. */
  const hear = (sound) => { heard = sound; };
  setLamps(null, null, 0, 0);
  return { update, setLamps, flash, captureEnvironment, destroyed, quake, hear, rig, reach, counts: { dressingTriangles: w.triangles, steamCards: steamCount + glows.length, rain: rainCount, embers: emberCount, ...flakeCounts } };
}
