// Shatter: things burst into flying triangles of their own surface, as Avara's do. A port
// of Juri Munkki's Avara (MIT): CAbstractActor::Shatter and ::Blast, CDepot::FireSlivers,
// CSliverPart::Activate and ::SliverAction. The rules are written down in docs/DESIGN.md,
// "Shatter".
//
// Avara fires small, medium and large sliver triangles, each coloured from a random
// polygon of the part that broke. Here the triangles are cut in code from the part's own
// faces, in world space as the part stands, so a piece keeps its face's colour, normal
// and place: big faces are halved along their longest edge until a piece is no bigger
// than its size class; faces too small to matter are rarely picked (by area). Things with
// no mesh of their own (a bolt striking, a blast in the air) get Avara's own sliver
// shape (an equilateral triangle), in their colours.
//
// Every sliver of every shatter is one triangle in one buffer drawn in one call: a fixed
// pool, filled from the front, with a dead sliver's slot taken by the last live one. The
// CPU moves the live slivers each frame (Avara's speed, drag, gravity and bounce); the
// shader shades them by age from a per-vertex death time.
//
//   const fx = createShatter(scene, { ground });
//   fx.shatter(source, { ...SLIVERS.hector, camera });   // an actor breaks (Blast)
//   fx.burst(origin, dir, { n, scale, speed, spread, life, size, palette, camera });
//   fx.update(dt);                                         // once a frame
import * as THREE from "three/webgpu";
import { attribute, uniform, float, exp2, clamp, vec3 } from "three/tsl";

/** Avara's frame, in seconds (CAvaraGame.c:178): its speeds and lives are per frame. */
export const FRAME = 0.064;
/**
 * The three size classes (kSmallSliver, kMediumSliver, kLargeSliver): the edge of Juri's
 * sliver triangles (Avara_C/dxf sliver-small, sliver0 and sliver1: equilateral), metres.
 */
export const SLIVER_SIZES = [0.216, 0.432, 0.865];
/**
 * Each actor's sliverCounts (per size class) and sliverLives (frames), from the actor
 * constructors. Blast() breaks an actor with these at speed factor 0.5.
 */
export const SLIVERS = {
  actor: { counts: [12, 0, 0], lives: [12, 12, 12] }, //  CAbstractActor.c:265-270
  hector: { counts: [12, 18, 2], lives: [12, 12, 12] }, // CAbstractPlayer.c:159-161
  weapon: { counts: [4, 0, 0], lives: [12, 12, 12] }, //   CWeapon.c:31 (grenade, missile)
  ufo: { counts: [10, 5, 0], lives: [10, 10, 12] }, //     CUfo.c:27-31
  guard: { counts: [8, 2, 0], lives: [12, 12, 12] }, //   CGuardActor.c:23-24 (turret)
};

const GRAVITY = 0.02 / (FRAME * FRAME); // sliverGravity, -FIX3(20) a frame: m/s²
const KEEP = 0.98; //   a frame's drag (CSliverPart::SliverAction)
const BOUNCE = 0.6; //  what a bounce off the ground keeps of the fall
const DEG = Math.PI / 180;

/**
 * A source from any meshes: each Mesh under `object` is a part; its triangles are taken in
 * world space as it stands. `look(mesh)` gives { color, emissive } ([r,g,b] linear) for a
 * mesh, or null to leave it out; by default the material's colour, unlit.
 */
export function meshSource(object, look = (m) => ({ color: m.material.color?.toArray() ?? [0.5, 0.5, 0.5], emissive: [0, 0, 0] })) {
  object.updateMatrixWorld(true);
  const parts = [], v = new THREE.Vector3();
  object.traverse((m) => {
    if (!m.isMesh || !m.visible) return;
    const c = look(m);
    if (!c) return;
    const p = m.geometry.attributes.position, ix = m.geometry.index;
    const n = ix ? ix.count : p.count, tris = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld);
      tris[i * 3] = v.x; tris[i * 3 + 1] = v.y; tris[i * 3 + 2] = v.z;
    }
    parts.push({ tris, count: n / 3, color: c.color, emissive: c.emissive });
  });
  return { parts };
}

/** A part's middle (area-weighted) and enclosing radius, and its faces' running area. */
function measure(part) {
  const t = part.tris, cum = new Float32Array(part.count);
  let a = 0, cx = 0, cy = 0, cz = 0;
  for (let f = 0; f < part.count; f++) {
    const o = f * 9;
    const ux = t[o + 3] - t[o], uy = t[o + 4] - t[o + 1], uz = t[o + 5] - t[o + 2];
    const wx = t[o + 6] - t[o], wy = t[o + 7] - t[o + 1], wz = t[o + 8] - t[o + 2];
    const s = 0.5 * Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx);
    a += s; cum[f] = a;
    cx += s * (t[o] + t[o + 3] + t[o + 6]) / 3; cy += s * (t[o + 1] + t[o + 4] + t[o + 7]) / 3; cz += s * (t[o + 2] + t[o + 5] + t[o + 8]) / 3;
  }
  const c = a > 0 ? [cx / a, cy / a, cz / a] : [t[0], t[1], t[2]];
  let r = 0;
  for (let i = 0; i < part.count * 3; i++) r = Math.max(r, Math.hypot(t[i * 3] - c[0], t[i * 3 + 1] - c[1], t[i * 3 + 2] - c[2]));
  part.center = c; part.radius = r; part.cum = cum; part.area = a;
  return part;
}

export function createShatter(scene, { pool = 2048, ground = null } = {}) {
  const N = pool;
  const pos = new Float32Array(N * 9), nor = new Float32Array(N * 9), col = new Float32Array(N * 9), emi = new Float32Array(N * 9), die = new Float32Array(N * 3);
  const local = new Float32Array(N * 9); // each corner from the sliver's middle
  const at = new Float32Array(N * 3), vel = new Float32Array(N * 3), floor = new Float32Array(N), end = new Float32Array(N);
  // The ground under a sliver is looked up again each time it moves CELL across (a scan of
  // the level's boxes), so one that flies off a ledge falls to the ground below and one that
  // flies into a step bounces off it. It rests with its lowest corner LIFT above the ground,
  // never half in it: a triangle through the floor flickers as depth decides who wins.
  const low = new Float32Array(N), chk = new Float32Array(N * 2);
  const CELL = 0.5, LIFT = 0.02;
  const geo = new THREE.BufferGeometry();
  const attr = (name, arr, n) => { const a = new THREE.BufferAttribute(arr, n); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  const aPos = attr("position", pos, 3), aNor = attr("normal", nor, 3), aCol = attr("aColor", col, 3), aEmi = attr("aEmissive", emi, 3), aDie = attr("aDie", die, 1);
  // Never empty: with nothing live it draws one triangle with no area, so its shader is
  // built at startup, not in the frame of the first blast.
  geo.setDrawRange(0, 3);

  // Avara's slivers shine with half a unit of extra ambient and go dark over their last
  // frames: extraAmbient = 0.5 - 2 >> framesLeft. Scaled so a fresh sliver is its own
  // colour, k = 0.5 + extraAmbient: 1 while young, 0.75, 0.5, 0 at the end.
  const now = uniform(0);
  const left = attribute("aDie", "float").sub(now).div(FRAME);
  const k = clamp(float(1).sub(exp2(left.negate()).mul(2)), 0, 1);
  const mat = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.3, metalness: 0.2 });
  mat.colorNode = attribute("aColor", "vec3").mul(k);
  mat.emissiveNode = attribute("aEmissive", "vec3").mul(k);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.name = "slivers";
  scene.add(mesh);

  let live = 0, t = 0, dirty = false;
  const stats = { live: 0, fired: 0, dropped: 0 };

  function put(i, cx, cy, cz, vx, vy, vz, life, color, emissive, nx, ny, nz) {
    at[i * 3] = cx; at[i * 3 + 1] = cy; at[i * 3 + 2] = cz;
    vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    end[i] = t + life;
    floor[i] = ground ? ground(cx, cz, cy) : 0;
    chk[i * 2] = cx; chk[i * 2 + 1] = cz;
    for (let c = 0; c < 3; c++) {
      const o = i * 9 + c * 3;
      nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
      col[o] = color[0]; col[o + 1] = color[1]; col[o + 2] = color[2];
      emi[o] = emissive[0]; emi[o + 1] = emissive[1]; emi[o + 2] = emissive[2];
      die[i * 3 + c] = t + life;
      pos[o] = cx + local[o]; pos[o + 1] = cy + local[o + 1]; pos[o + 2] = cz + local[o + 2];
    }
    low[i] = Math.min(local[i * 9 + 1], local[i * 9 + 4], local[i * 9 + 7]);
    dirty = true;
  }
  function take() {
    if (live >= N) { stats.dropped++; return -1; }
    stats.fired++;
    return live++;
  }
  const by9 = [pos, nor, col, emi, local], by3 = [die, at, vel], once = [aNor, aCol, aEmi];
  function move(from, to) {
    for (const a of by9) a.copyWithin(to * 9, from * 9, from * 9 + 9);
    for (const a of by3) a.copyWithin(to * 3, from * 3, from * 3 + 3);
    floor[to] = floor[from]; end[to] = end[from]; low[to] = low[from];
    chk[to * 2] = chk[from * 2]; chk[to * 2 + 1] = chk[from * 2 + 1];
  }

  // Scratch for a piece's corners.
  const A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0], M = [0, 0, 0];
  const d2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
  const mid = (p, q) => { M[0] = (p[0] + q[0]) / 2; M[1] = (p[1] + q[1]) / 2; M[2] = (p[2] + q[2]) / 2; };
  const set = (p, q) => { p[0] = q[0]; p[1] = q[1]; p[2] = q[2]; };

  /** Cuts a piece no longer than `size` out of face f: halves along the longest edge. */
  function cut(part, f, size) {
    const t9 = part.tris, o = f * 9;
    A[0] = t9[o]; A[1] = t9[o + 1]; A[2] = t9[o + 2];
    B[0] = t9[o + 3]; B[1] = t9[o + 4]; B[2] = t9[o + 5];
    C[0] = t9[o + 6]; C[1] = t9[o + 7]; C[2] = t9[o + 8];
    const lim = (size * 1.2) ** 2;
    for (let k = 0; k < 16; k++) {
      const ab = d2(A, B), bc = d2(B, C), ca = d2(C, A);
      const L = Math.max(ab, bc, ca);
      if (L <= lim) break;
      const keepFirst = Math.random() < 0.5;
      if (L === ab) { mid(A, B); set(keepFirst ? B : A, M); }
      else if (L === bc) { mid(B, C); set(keepFirst ? C : B, M); }
      else { mid(C, A); set(keepFirst ? A : C, M); }
    }
  }

  /** A random face of the part, by area. */
  function pick(part) {
    const x = Math.random() * part.area, cum = part.cum;
    let lo = 0, hi = part.count - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < x) lo = m + 1; else hi = m; }
    return lo;
  }

  // Avara's sliver triangle (sliver-small.dxf: equilateral), corners from its middle, per
  // unit of edge.
  const SHAPE = [0, 1, 2].map((c) => [Math.cos(Math.PI / 2 + (c * 2 * Math.PI) / 3) / Math.sqrt(3), Math.sin(Math.PI / 2 + (c * 2 * Math.PI) / 3) / Math.sqrt(3)]);
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nrm = new THREE.Vector3(), dirV = new THREE.Vector3(), off = new THREE.Vector3(), q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
  const view = new THREE.Vector3();

  /**
   * CDepot::FireSlivers: n slivers of size class `size` from `origin`, flung along `dir`
   * within `spread` degrees, `scale` × (0.25 to 0.75) out, at speed factor × that a frame,
   * living `life` frames. From a part's faces (`part`) or in the `palette`'s colours
   * ([{ color, emissive }]). Far or unseen, Avara fires fewer and bigger.
   */
  function fire(n, origin, dir, scale, speedFactor, spread, life, size, part, palette, camera) {
    if (n > 2 && camera) {
      view.set(origin[0], origin[1], origin[2]).applyMatrix4(camera.matrixWorldInverse);
      const z = -view.z; // Avara's view looks down +z
      if (z < -10 || z > camera.far) { n = (n + 3) >> 2; if (size < 2) size++; }
      else {
        const zz = z + 5;
        if (zz > camera.far || zz < 0 || view.x > zz || view.y > zz || view.x < -zz || view.y < -zz) n = (n + 1) >> 1;
      }
    }
    dirV.set(dir[0], dir[1], dir[2]);
    if (dirV.lengthSq() < 1e-8) dirV.set(0, 1, 0);
    q.setFromUnitVectors(Z, dirV.normalize());
    const sz = SLIVER_SIZES[size], seconds = life * FRAME;
    while (n-- > 0) {
      const i = take();
      if (i < 0) return;
      // TranslatePartZ(scale × (0.25 + rand/2)), RotateX(spread × rand), RotateZ(360 × rand),
      // then turned from +z to the direction.
      const th = spread * Math.random() * DEG, ph = Math.random() * Math.PI * 2;
      const len = scale * (0.25 + Math.random() * 0.5);
      off.set(Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)).applyQuaternion(q);
      const sp = (speedFactor * len) / FRAME; // m/s
      let cx, cy, cz, look;
      if (part) {
        const f = pick(part);
        cut(part, f, sz);
        cx = (A[0] + B[0] + C[0]) / 3; cy = (A[1] + B[1] + C[1]) / 3; cz = (A[2] + B[2] + C[2]) / 3;
        const o = i * 9;
        local[o] = A[0] - cx; local[o + 1] = A[1] - cy; local[o + 2] = A[2] - cz;
        local[o + 3] = B[0] - cx; local[o + 4] = B[1] - cy; local[o + 5] = B[2] - cz;
        local[o + 6] = C[0] - cx; local[o + 7] = C[1] - cy; local[o + 8] = C[2] - cz;
        e1.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); e2.set(C[0] - A[0], C[1] - A[1], C[2] - A[2]);
        nrm.crossVectors(e1, e2).normalize();
        // A piece of the part flies out from the part's middle, past where it was.
        e1.set(cx - part.center[0], cy - part.center[1], cz - part.center[2]);
        if (e1.lengthSq() > 1e-6) off.copy(e1.normalize());
        look = part;
      } else {
        // Avara's own sliver, in a random turn, `len` out from the origin.
        cx = origin[0] + off.x * len; cy = origin[1] + off.y * len; cz = origin[2] + off.z * len;
        e1.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        e2.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).cross(e1).normalize();
        nrm.crossVectors(e1, e2);
        const j = 0.85 + Math.random() * 0.3, o = i * 9;
        for (let c = 0; c < 3; c++) {
          const [x, y] = SHAPE[c];
          local[o + c * 3] = (e1.x * x + e2.x * y) * sz * j;
          local[o + c * 3 + 1] = (e1.y * x + e2.y * y) * sz * j;
          local[o + c * 3 + 2] = (e1.z * x + e2.z * y) * sz * j;
        }
        look = palette[(Math.random() * palette.length) | 0];
      }
      put(i, cx, cy, cz, off.x * sp, off.y * sp, off.z * sp, seconds, look.color, look.emissive, nrm.x, nrm.y, nrm.z);
    }
  }

  /**
   * CAbstractActor::Shatter: an actor breaks. Each size class's count is shared among the
   * parts by their triangle counts (Avara: polygon counts), and each part's slivers fly
   * from its middle at speedFactor × atan(2r)/2 (r its enclosing radius), every way.
   * `source`: { parts: [{ tris, count, color, emissive }] } (meshSource, a walker's
   * shatterSource). Blast() is shatter(source, SLIVERS.<actor>) at speed 0.5.
   */
  function shatter(source, { counts = SLIVERS.actor.counts, lives = SLIVERS.actor.lives, speed = 0.5, camera = null } = {}) {
    const parts = source.parts.filter((p) => p.count > 0).map(measure).filter((p) => p.area > 0);
    let total = 0;
    for (const p of parts) total += p.count;
    if (!total) return;
    const done = [0, 0, 0];
    let counter = 0;
    for (let k = parts.length - 1; k >= 0; k--) {
      const p = parts[k];
      const blow = (speed * Math.atan2(p.radius, 0.5)) / 2; // FRadArcTan2(FIX3(500), r) >> 1
      counter += p.count;
      for (let s = 0; s < 3; s++) {
        if (!counts[s] || !lives[s]) continue;
        const share = Math.floor((counts[s] * counter) / total) - done[s];
        if (share > 0) {
          fire(share, p.center, [0, 1, 0], p.radius, blow, 180, lives[s], s, p, null, camera);
          done[s] += share;
        }
      }
    }
  }

  /** FireSlivers with no part: Avara's sliver shape in the palette's colours. */
  function burst(origin, dir, { n, scale, speed, spread, life, size = 0, palette, camera = null }) {
    fire(n, origin, dir, scale, speed, spread, life, size, null, palette, camera);
  }

  /** Moves the slivers on by dt seconds (CSliverPart::SliverAction, per second). */
  function update(dt) {
    t += dt;
    now.value = t;
    const keep = Math.pow(KEEP, dt / FRAME);
    for (let i = 0; i < live; ) {
      if (t >= end[i]) {
        live--;
        if (i !== live) move(live, i);
        dirty = true;
        continue;
      }
      const j = i * 3;
      vel[j + 1] -= GRAVITY * dt;
      const px = at[j], pz = at[j + 2];
      at[j] += vel[j] * dt; at[j + 1] += vel[j + 1] * dt; at[j + 2] += vel[j + 2] * dt;
      if (ground && (Math.abs(at[j] - chk[i * 2]) > CELL || Math.abs(at[j + 2] - chk[i * 2 + 1]) > CELL)) {
        const g = ground(at[j], at[j + 2], at[j + 1] + 1.5);
        if (g > at[j + 1] + low[i] + 0.05) { at[j] = px; at[j + 2] = pz; vel[j] *= -BOUNCE; vel[j + 2] *= -BOUNCE; } // into a step: off it
        else { floor[i] = g; chk[i * 2] = at[j]; chk[i * 2 + 1] = at[j + 2]; }
      }
      const rest = floor[i] + LIFT - low[i]; // the middle's height with the lowest corner on the ground
      if (at[j + 1] < rest) { at[j + 1] = 2 * rest - at[j + 1]; vel[j + 1] *= -BOUNCE; }
      vel[j] *= keep; vel[j + 1] *= keep; vel[j + 2] *= keep;
      const o = i * 9;
      for (let c = 0; c < 9; c += 3) {
        pos[o + c] = at[j] + local[o + c]; pos[o + c + 1] = at[j + 1] + local[o + c + 1]; pos[o + c + 2] = at[j + 2] + local[o + c + 2];
      }
      i++;
    }
    if (!live) pos.fill(0, 0, 9);
    geo.setDrawRange(0, Math.max(1, live) * 3);
    if (live || dirty) {
      aPos.clearUpdateRanges(); aPos.addUpdateRange(0, Math.max(1, live) * 9); aPos.needsUpdate = true;
    }
    if (dirty) {
      for (const a of once) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, live) * 9); a.needsUpdate = true; }
      aDie.clearUpdateRanges(); aDie.addUpdateRange(0, Math.max(1, live) * 3); aDie.needsUpdate = true;
      dirty = false;
    }
    stats.live = live;
  }

  return { shatter, burst, update, mesh, stats };
}
