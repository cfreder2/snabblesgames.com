// The smart missile (CSmart), as it flies and as it sits armed in your own view. The model
// is Juri Munkki's guido.dxf (walker/models.js, the `missile` part; MIT, see NOTICES.md),
// at its own size: Avara's CSmart loads it as part 802, and walker.js carries the same
// model on every walker's head while it is armed. It is drawn the way the walker is
// (walker.js shellMaterial): flat faces of matt paint lit by the level's lights and lamps,
// a share of its own colour so it never goes black, a pale rim on faces seen edge-on, and
// a fine pale line along each face's edges. A pale body, dark wings and red thrusters,
// dark while armed and full red once it flies (CSmart::Arm sets them to 0x400000, Locate
// back to the bright marker red).
//
// Ours, as it flies:
// - a short hot flame out of the tail, flickering. Every missile's flame is one instance
//   of one mesh (one draw call for all of them), a strip turned about the missile's line
//   to face the eye;
// - a thin trail of pale smoke that drifts with the wind, swells and fades. Puffs are
//   laid along the tail's path at a fixed spacing and live in one pool, one instanced
//   mesh (one draw call however many missiles fly); only new puffs are written, and each
//   ages in its shader. The quality setting sets the pool, the spacing and how long a
//   puff lives.
// Neither is drawn in the floor's mirror (layer 1).
import * as THREE from "three/webgpu";
import {
  attribute, cameraPosition, cross, dot, float, fwidth, max, min, mix, normalize, normalWorld, output, positionLocal, positionView, positionWorld,
  smoothstep, uniform, uv, vec2, vec3, vec4, vertexStage, color,
} from "three/tsl";
import { WALKER_MODELS } from "./walker/models.js";
import { LOOK } from "./walker.js";
import { WIND, lampSum, lightSum, hazeColor, fogAmount, noise } from "./shared.js";

const HOT = 0xfe0000; //   the thrusters in flight (CSmart's kOtherMarkerColor)
const HOT_OWN = 0.85; //   and how much of that red they give off
const RIM_TINT = 0xdce4ee; // the pale rim and edge shade (the walker's is its team's)
const NOZZLE = -0.22; //   m along the missile: where its body ends and the flame starts
const FLAME = { length: 0.62, width: 0.2, bright: 2.1 };
const SMOKE = {
  high: { pool: 2048, spacing: 0.12, life: 1.15, size: [0.17, 0.5], alpha: 0.22 },
  low: { pool: 640, spacing: 0.24, life: 0.75, size: [0.2, 0.46], alpha: 0.3 },
};
const MAX_FLAMES = 48;

/** The model's triangles with what the shader needs: a face normal, colour and glow, edges, and whether it is a thruster. */
function buildGeometry() {
  const model = WALKER_MODELS.missile, t = model.tris, count = model.kinds.length;
  const pos = [], nor = [], tint = [], edge = [], hot = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Color();
  // A side shared with a triangle in the same plane and of the same stuff is the cut
  // across a flat face (walker.js does the same), and gets no edge line.
  const normals = [], sides = new Map();
  const corner = (f, v) => `${t[f * 9 + v * 3].toFixed(4)},${t[f * 9 + v * 3 + 1].toFixed(4)},${t[f * 9 + v * 3 + 2].toFixed(4)}`;
  const sideKey = (f, v) => [corner(f, v), corner(f, (v + 1) % 3)].sort().join("|");
  for (let f = 0; f < count; f++) {
    const o = f * 9;
    a.set(t[o + 3] - t[o], t[o + 4] - t[o + 1], t[o + 5] - t[o + 2]);
    b.set(t[o + 6] - t[o], t[o + 7] - t[o + 1], t[o + 8] - t[o + 2]);
    normals.push(new THREE.Vector3().crossVectors(a, b).normalize());
    for (let v = 0; v < 3; v++) { const k = sideKey(f, v); if (!sides.has(k)) sides.set(k, []); sides.get(k).push(f); }
  }
  const cut = (f, v) => sides.get(sideKey(f, v)).some((g) => g !== f && model.kinds[g] === model.kinds[f] && normals[g].dot(normals[f]) > 0.999);
  for (let f = 0; f < count; f++) {
    const o = f * 9, k = model.kinds[f], K = LOOK.KINDS[k], n = normals[f];
    c.set(K.color);
    const off = [cut(f, 1), cut(f, 2), cut(f, 0)];
    for (let v = 0; v < 3; v++) {
      pos.push(t[o + v * 3], t[o + v * 3 + 1], t[o + v * 3 + 2]);
      nor.push(n.x, n.y, n.z);
      tint.push(c.r, c.g, c.b, K.own);
      for (let e = 0; e < 3; e++) edge.push(off[e] || e === v ? 1 : 0);
      hot.push(k === 6 ? 1 : 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("aTint", new THREE.Float32BufferAttribute(tint, 4));
  g.setAttribute("aEdge", new THREE.Float32BufferAttribute(edge, 3));
  g.setAttribute("aHot", new THREE.Float32BufferAttribute(hot, 1));
  g.computeBoundingSphere();
  return g;
}

/** The missile's paint: walker.js's look without the team. `flying` lights the thrusters; `cockpit` is your own, seen from its eye. */
function bodyMaterial({ flying = false, cockpit = false } = {}) {
  const L = LOOK;
  const m = new THREE.MeshStandardNodeMaterial({ roughness: cockpit ? 0.75 : 0.68, metalness: 0 });
  const paint = attribute("aTint", "vec4").toVarying("vMslPaint");
  const hot = attribute("aHot", "float").toVarying("vMslHot");
  const bary = attribute("aEdge", "vec3").toVarying("vMslEdge");
  const toEye = cameraPosition.sub(positionWorld);
  const far = smoothstep(L.EDGE_FAR[0], L.EDGE_FAR[1], toEye.length());
  const px = bary.div(fwidth(bary).max(1e-5));
  const line = float(1).sub(smoothstep(L.EDGE_PX * 0.5, L.EDGE_PX * 1.5, min(px.x, min(px.y, px.z)))).mul(float(1).sub(far)).mul(L.EDGE);
  const sheen = color(RIM_TINT);
  const rgb = flying ? mix(paint.rgb, color(HOT), hot) : paint.rgb;
  const lined = mix(rgb, mix(rgb.mul(1.5).add(0.06), sheen, 0.25), line);
  // Your own hull in the view's corners is darkened (walker.js COCKPIT_DIM) so it isn't a
  // glare; the missile is small and seen from below, and that dark it was a black shape.
  const base = cockpit ? lined.mul(0.75) : lined;
  m.colorNode = base;
  const N = normalize(normalWorld);
  const away = float(1).sub(dot(N, normalize(toEye)).abs()).clamp(0, 1);
  const rim = sheen.mul(away.pow(3).mul(cockpit ? 0 : L.RIM)).mul(mix(1, L.FAR_RIM, far));
  const own = flying ? mix(paint.w, float(HOT_OWN), hot) : paint.w;
  m.emissiveNode = base.mul(own.add(lampSum(positionWorld, N))).add(rim);
  m.outputNode = vec4(min(output.rgb, vec3(L.CAP)), output.a);
  if (cockpit) m.maskNode = positionView.z.negate().greaterThan(L.HITHER);
  return m;
}

/**
 * The missiles' look. `make()` is a missile in flight (place and turn it as the
 * simulation says: +z is its nose); `cockpit()` the armed one in your own view;
 * `update(things, camera, dt)` once a frame after the things are placed lays the smoke
 * and the flames for every thing of kind "missile" in `things` (main.js's Map).
 * `stats()`: draw calls and live puffs.
 */
export function buildMissiles(scene, { quality = "high" } = {}) {
  const geometry = buildGeometry();
  const flyMat = bodyMaterial({ flying: true });
  const armedMat = bodyMaterial({ cockpit: true });
  const S = SMOKE[quality === "low" ? "low" : "high"];
  const now = uniform(0);
  const camRight = uniform(new THREE.Vector3(1, 0, 0)), camUp = uniform(new THREE.Vector3(0, 1, 0));

  // ----- smoke: one pool of puffs -----
  const puffAt = new Float32Array(S.pool * 4).fill(-1e6); // x, y, z, birth time
  const puffPar = new Float32Array(S.pool * 4); //           size at birth, size at death, seed, drift
  const quad = new THREE.PlaneGeometry(1, 1);
  const smokeGeo = quad.clone();
  const atAttr = new THREE.InstancedBufferAttribute(puffAt, 4).setUsage(THREE.DynamicDrawUsage);
  const parAttr = new THREE.InstancedBufferAttribute(puffPar, 4).setUsage(THREE.DynamicDrawUsage);
  smokeGeo.setAttribute("aPuff", atAttr);
  smokeGeo.setAttribute("aPuffPar", parAttr);
  const smokeMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  {
    const P = attribute("aPuff", "vec4"), Q = attribute("aPuffPar", "vec4");
    const age = now.sub(P.w).div(S.life);
    const alive = smoothstep(1, 0.999, age).mul(smoothstep(-0.001, 0, age));
    const life = age.clamp(0, 1);
    // It drifts with the wind and rises a little, slowing as it goes.
    const went = life.mul(float(2).sub(life));
    const centre = P.xyz.add(vec3(WIND.x, 0.35, WIND.z).mul(went.mul(Q.w)));
    const size = mix(Q.x, Q.y, life.sqrt()).mul(alive);
    smokeMat.positionNode = centre.add(camRight.mul(positionLocal.x.mul(size))).add(camUp.mul(positionLocal.y.mul(size)));
    const uvn = uv();
    const billow = noise(uvn.mul(0.35).add(vec2(Q.z.mul(7.1), Q.z.mul(3.3)))).a;
    const round = smoothstep(1, 0.2, uvn.sub(0.5).length().mul(2));
    const fade = smoothstep(0, 0.06, life).mul(float(1).sub(life).pow(1.6));
    smokeMat.opacityNode = round.mul(fade).mul(billow.mul(0.6).add(0.55)).mul(S.alpha);
    // Pale in the level's light (as the steam is), warm for a moment where it leaves the flame.
    const warm = float(1).sub(life).pow(24);
    const pale = vec3(0.72, 0.74, 0.78).mul(lightSum(vec3(0, 1, 0)).mul(0.6).add(0.3));
    const lit = mix(pale, vec3(1.0, 0.55, 0.22).mul(1.2), warm.mul(0.6));
    const c0 = vertexStage(centre);
    smokeMat.colorNode = mix(lit, vertexStage(hazeColor(normalize(c0.sub(cameraPosition)))), vertexStage(fogAmount(c0).mul(0.5)));
  }
  const smoke = new THREE.InstancedMesh(smokeGeo, smokeMat, S.pool);
  smoke.frustumCulled = false;
  smoke.renderOrder = 4;
  smoke.layers.set(1);
  scene.add(smoke);
  let next = 0, lo = Infinity, hi = -1, lastPuff = -1e6;

  // ----- flames: a strip out of each tail -----
  const flameAt = new Float32Array(MAX_FLAMES * 4); // nozzle x, y, z, length
  const flameDir = new Float32Array(MAX_FLAMES * 4); // forward x, y, z, brightness
  const flameGeo = quad.clone();
  const fAt = new THREE.InstancedBufferAttribute(flameAt, 4).setUsage(THREE.DynamicDrawUsage);
  const fDir = new THREE.InstancedBufferAttribute(flameDir, 4).setUsage(THREE.DynamicDrawUsage);
  flameGeo.setAttribute("aFlame", fAt);
  flameGeo.setAttribute("aFlameDir", fDir);
  const flameMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  {
    const A = attribute("aFlame", "vec4"), D = attribute("aFlameDir", "vec4");
    const dir = normalize(D.xyz), toCam = normalize(cameraPosition.sub(A.xyz));
    // The strip lies in the view's plane along the missile's line as the eye sees it, as
    // long as that line looks: seen from straight behind (a missile flying away from you)
    // it shrinks to a round glow on the nozzle.
    const endOn = dot(dir, toCam).abs();
    const along = normalize(dir.sub(toCam.mul(dot(dir, toCam))).add(camUp.mul(1e-4)));
    const side = normalize(cross(along, toCam));
    const len = max(A.w.mul(float(1).sub(endOn.mul(endOn)).sqrt()), FLAME.width * 1.2);
    const round = endOn.pow(6);
    // y runs from the nozzle (0) back along the flame (1); it starts a little inside the
    // body, and a round glow is centred on the nozzle.
    const y = positionLocal.y.add(0.5);
    const start = mix(float(0.04), len.mul(0.5), round);
    flameMat.positionNode = A.xyz.add(along.mul(y.mul(len).negate().add(start))).add(side.mul(positionLocal.x.mul(FLAME.width)));
    const u = uv(), a = u.y, x = u.x.sub(0.5).mul(2).abs();
    const w = mix(float(0.95), float(0.08), a.pow(0.75));
    const body = smoothstep(w, w.mul(0.35), x);
    const core = smoothstep(w.mul(0.5), 0, x).mul(float(1).sub(a).pow(3));
    const fall = smoothstep(0, 0.1, a).mul(float(1).sub(a).pow(1.4));
    const hue = mix(vec3(1.0, 0.24, 0.05), vec3(1.0, 0.78, 0.35), float(1).sub(a).pow(2)).add(vec3(0.5, 0.45, 0.35).mul(core));
    const r = float(1).sub(u.sub(0.5).length().mul(2)).clamp(0, 1);
    const glowEnd = vec3(1.0, 0.6, 0.25).mul(r.pow(2)).add(vec3(0.6, 0.5, 0.35).mul(r.pow(6)));
    const shape = mix(hue.mul(body.mul(fall).add(core.mul(0.6))), glowEnd, vertexStage(round));
    // Within a few metres of the eye it is dimmer, so it never blooms across the view.
    const nearDim = smoothstep(1.5, 8, positionView.length()).mul(0.55).add(0.45);
    flameMat.colorNode = shape.mul(D.w).mul(nearDim);
  }
  const flames = new THREE.InstancedMesh(flameGeo, flameMat, MAX_FLAMES);
  flames.frustumCulled = false;
  flames.renderOrder = 5;
  flames.layers.set(1);
  flames.count = 0;
  scene.add(flames);

  // Warm-up: the missile's paints and the flame are drawn, too small to see, for the first
  // frames, so their shaders are built with the level's and the first missile fired
  // doesn't wait a few frames for them (WebGPU builds them in the background).
  const warm = [new THREE.Mesh(geometry, flyMat), new THREE.Mesh(geometry, armedMat)];
  for (const w of warm) { w.frustumCulled = false; w.scale.setScalar(1e-4); w.layers.set(1); scene.add(w); }
  let warmFrames = 30;
  const trails = new WeakMap(); // missile object -> { last: Vector3 (the nozzle a frame ago), carry: metres since the last puff }
  const nozzle = new THREE.Vector3(), fwd = new THREE.Vector3(), from = new THREE.Vector3(), p = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  let clock = 0, flick = 1, puffs = 0;
  const rand = () => { flick = (flick * 16807) % 2147483647; return flick / 2147483647; };

  function puff(x, y, z, born) {
    const i = next;
    next = (next + 1) % S.pool;
    puffAt[i * 4] = x; puffAt[i * 4 + 1] = y; puffAt[i * 4 + 2] = z; puffAt[i * 4 + 3] = born;
    const r = rand();
    puffPar[i * 4] = S.size[0] * (0.8 + r * 0.4);
    puffPar[i * 4 + 1] = S.size[1] * (0.75 + rand() * 0.5);
    puffPar[i * 4 + 2] = r;
    puffPar[i * 4 + 3] = 0.25 + rand() * 0.35;
    lo = Math.min(lo, i); hi = Math.max(hi, i);
    lastPuff = born;
    puffs++;
  }

  function update(things, camera, dt) {
    clock += dt;
    now.value = clock;
    m4.extractRotation(camera.matrixWorld);
    camRight.value.set(1, 0, 0).applyMatrix4(m4);
    camUp.value.set(0, 1, 0).applyMatrix4(m4);
    let n = 0;
    for (const th of things.values()) {
      if (th.kind !== "missile" || !th.obj.visible) continue;
      const o = th.obj;
      o.updateMatrixWorld();
      fwd.set(0, 0, 1).transformDirection(o.matrixWorld);
      nozzle.set(0, 0, NOZZLE).applyMatrix4(o.matrixWorld);
      if (n < MAX_FLAMES) {
        flameAt[n * 4] = nozzle.x; flameAt[n * 4 + 1] = nozzle.y; flameAt[n * 4 + 2] = nozzle.z;
        flameAt[n * 4 + 3] = FLAME.length * (0.82 + rand() * 0.3);
        flameDir[n * 4] = fwd.x; flameDir[n * 4 + 1] = fwd.y; flameDir[n * 4 + 2] = fwd.z;
        flameDir[n * 4 + 3] = FLAME.bright * (0.9 + rand() * 0.2);
        n++;
      }
      // Smoke: puffs along the path the tail took since the last frame, a little behind
      // the flame, each born when the tail passed its spot.
      p.copy(nozzle).addScaledVector(fwd, -0.3);
      let t = trails.get(o);
      if (!t) { trails.set(o, (t = { last: p.clone(), carry: S.spacing * 0.5 })); continue; }
      from.copy(t.last);
      const d = from.distanceTo(p);
      if (d > 20) { t.last.copy(p); continue; } // a jump (a missile reused): no streak
      let s = S.spacing - t.carry, made = 0;
      while (s <= d && made < 24) {
        const k = s / d;
        puff(from.x + (p.x - from.x) * k, from.y + (p.y - from.y) * k, from.z + (p.z - from.z) * k, clock - dt * (1 - k));
        s += S.spacing; made++;
      }
      t.carry = d - (s - S.spacing);
      t.last.copy(p);
    }
    if (warmFrames > 0) {
      fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
      for (const w of warm) w.position.copy(camera.position).addScaledVector(fwd, 2);
      if (!n) { flameAt.set([...warm[0].position.toArray(), 0.01], 0); flameDir.set([0, 0, 1, 0], 0); n = 1; }
      if (--warmFrames === 0) for (const w of warm) w.removeFromParent();
    }
    flames.count = n;
    smoke.visible = clock - lastPuff < S.life || warmFrames > 0; // no draw call while no smoke is left
    if (n) { fAt.needsUpdate = true; fDir.needsUpdate = true; }
    if (hi >= 0) {
      atAttr.clearUpdateRanges?.(); parAttr.clearUpdateRanges?.();
      atAttr.addUpdateRange?.(lo * 4, (hi - lo + 1) * 4); parAttr.addUpdateRange?.(lo * 4, (hi - lo + 1) * 4);
      atAttr.needsUpdate = true; parAttr.needsUpdate = true;
      lo = Infinity; hi = -1;
    }
  }

  return {
    make() {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(geometry, flyMat));
      return g;
    },
    cockpit() {
      return new THREE.Mesh(geometry, armedMat);
    },
    update,
    stats: () => ({ drawCalls: 2, puffs, pool: S.pool }),
  };
}
