// Machinery for the scenery: steelwork built to read as built, not as sticks. Lattice
// trusses with real chords, battens and lacing; tapering lattice towers; enclosed conveyor
// galleries with a lit window strip; clad houses with a roof and a band of paint; and the
// fixings a structure needs to look finished (foot plates, capitals). Everything goes into
// atmosphere.js's writer, so it is lit, weathered (surface.js families) and hazed with the
// rest of the scenery, in the same one mesh.
import * as THREE from "three/webgpu";
import { KIND } from "./surface.js";

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

/** Machinery that writes into `w` (atmosphere.js's dressWriter). */
export function machinery(w) {
  /** A frame along a to b: the unit direction, a level sideways and the up across it. */
  const frame = (a, b) => {
    const d = V3().subVectors(b, a), len = d.length();
    d.normalize();
    const s = Math.abs(d.y) > 0.95 ? V3(1, 0, 0) : V3(-d.z, 0, d.x).normalize();
    const u = V3().crossVectors(s, d).normalize();
    return { d, s, u, len };
  };
  /**
   * A square lattice truss from a to b (its centre line), `wd` wide and `ht` deep: four
   * chords, a batten round it every bay, and lacing zig-zagging down each face.
   */
  function truss(a, b, { wd = 1.6, ht = 1.6, chord = 0.3, lace = 0.15, bay = 2.4, col, kind = KIND.steel, heat = 0 } = {}) {
    const { d, s, u, len } = frame(a, b);
    const o = { col, kind, heat };
    const at = (t, i, j) => V3().copy(a).addScaledVector(d, t * len).addScaledVector(s, (i * wd) / 2).addScaledVector(u, (j * ht) / 2);
    const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [i, j] of C) w.beam(at(0, i, j), at(1, i, j), chord, o);
    const n = Math.max(1, Math.round(len / bay));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      for (let e = 0; e < 4; e++) { const [i0, j0] = C[e], [i1, j1] = C[(e + 1) % 4]; w.beam(at(t, i0, j0), at(t, i1, j1), lace, o); }
      if (k < n) for (let e = 0; e < 4; e++) {
        const [i0, j0] = C[e], [i1, j1] = C[(e + 1) % 4];
        if (k % 2) w.beam(at(t, i0, j0), at((k + 1) / n, i1, j1), lace * 0.85, o);
        else w.beam(at(t, i1, j1), at((k + 1) / n, i0, j0), lace * 0.85, o);
      }
    }
  }
  /**
   * A lattice tower standing at p (its foot's middle), `h` tall, `w0` across at the foot and
   * `w1` at the top: four legs, a girt round it every level and X-bracing on each face, a
   * foot plate under each leg and a cap on top.
   */
  function tower(p, h, w0, w1, { leg = 0.55, brace = 0.22, levels = 0, col, kind = KIND.steel, cap = null } = {}) {
    const n = levels || Math.max(2, Math.round(h / 4));
    const o = { col, kind };
    const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const at = (y, i, j) => { const hw = (w0 + (w1 - w0) * (y / h)) / 2; return V3(p.x + i * hw, p.y + y, p.z + j * hw); };
    for (const [i, j] of C) {
      w.beam(at(0, i, j), at(h, i, j), leg, o);
      w.box(at(0, i, j).x, p.y + 0.15, at(0, i, j).z, leg * 2.6, 0.3, leg * 2.6, 0, { col: cap ?? col, kind: KIND.concrete }); // foot
    }
    for (let k = 0; k <= n; k++) {
      const y0 = (k / n) * h, y1 = ((k + 1) / n) * h;
      for (let e = 0; e < 4; e++) {
        const [i0, j0] = C[e], [i1, j1] = C[(e + 1) % 4];
        w.beam(at(y0, i0, j0), at(y0, i1, j1), brace * 1.3, o);
        if (k < n) { w.beam(at(y0, i0, j0), at(y1, i1, j1), brace, o); w.beam(at(y0, i1, j1), at(y1, i0, j0), brace, o); }
      }
    }
  }
  /**
   * An enclosed conveyor gallery from a to b (the middle of its floor): a clad box `wd` wide
   * and `ht` tall, a strip of windows down each side, and a ridge on its roof.
   */
  function gallery(a, b, { wd = 2.6, ht = 2.4, col, trim, kind = KIND.steel } = {}) {
    const { d, s, len } = frame(a, b);
    const up = V3(0, 1, 0);
    const P = (t, i, y) => V3().copy(a).addScaledVector(d, t * len).addScaledVector(s, (i * wd) / 2).addScaledVector(up, y);
    const mid = V3().addVectors(a, b).multiplyScalar(0.5).addScaledVector(up, ht / 2);
    const body = { col, kind };
    const win = { col: trim ?? col, kind: KIND.windows };
    for (const i of [-1, 1]) {
      w.quad(P(0, i, 0), P(1, i, 0), P(1, i, ht * 0.45), P(0, i, ht * 0.45), mid, body);
      w.quad(P(0, i, ht * 0.45), P(1, i, ht * 0.45), P(1, i, ht * 0.8), P(0, i, ht * 0.8), mid, win);
      w.quad(P(0, i, ht * 0.8), P(1, i, ht * 0.8), P(1, i, ht), P(0, i, ht), mid, body);
    }
    // A pitched roof, and the underside.
    const ridge = (t) => P(t, 0, ht + wd * 0.22);
    for (const i of [-1, 1]) w.quad(P(0, i, ht), P(1, i, ht), ridge(1), ridge(0), mid, { col: trim ?? col, kind });
    w.quad(P(0, -1, 0), P(1, -1, 0), P(1, 1, 0), P(0, 1, 0), mid, body);
    for (const t of [0, 1]) {
      w.quad(P(t, -1, 0), P(t, 1, 0), P(t, 1, ht), P(t, -1, ht), mid, body);
      w.tri(P(t, -1, ht), P(t, 1, ht), ridge(t), mid, body);
    }
    // Ribs round it every 4 m: the cladding's frames.
    const n = Math.max(1, Math.round(len / 4));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      for (const i of [-1, 1]) w.beam(P(t, i * 1.04, 0), P(t, i * 1.04, ht), 0.16, { col: trim ?? col, kind });
    }
  }
  /** A clad house: a box turned by `rot`, a roof slab proud of it, and a band of `band` paint round its top. */
  function house(x, y, z, wd, ht, dp, rot, { col, roof, band, kind = KIND.steel, windows = false } = {}) {
    w.box(x, y + ht / 2, z, wd, ht, dp, rot, { col, kind });
    if (windows) w.box(x, y + ht * 0.6, z, wd + 0.06, ht * 0.22, dp + 0.06, rot, { col, kind: KIND.windows });
    if (band) w.box(x, y + ht - 0.35, z, wd + 0.1, 0.5, dp + 0.1, rot, { col: band, kind });
    w.box(x, y + ht + 0.15, z, wd + 0.5, 0.3, dp + 0.5, rot, { col: roof ?? col, kind });
  }
  /** A ring (a wheel) of `n` beams round centre c, in the plane of unit vectors e1, e2. */
  function ring(c, r, e1, e2, n, t, o) {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      w.beam(V3().copy(c).addScaledVector(e1, Math.cos(a0) * r).addScaledVector(e2, Math.sin(a0) * r), V3().copy(c).addScaledVector(e1, Math.cos(a1) * r).addScaledVector(e2, Math.sin(a1) * r), t, o);
    }
  }
  return { truss, tower, gallery, house, ring };
}

/**
 * Pods hanging in the air: a cluster of the level's solids (touching, their feet level) no
 * more than 14 m across with nothing under it for 10 m gets four retro-thrusters under its
 * corners, each with a soft glow, so it reads as a craft holding station rather than a box
 * left floating. Render only. `solids`: the level's, as written. Returns how many.
 */
export function floaters(w, solids, glows) {
  const boxes = solids.filter((s) => !s.hidden && !s.prop && (s.y ?? 0) > 6).map((s) => {
    const r = Math.hypot(s.w, s.d) / 2; // turned or not, inside this
    return { y: s.y ?? 0, x0: s.x - r, x1: s.x + r, z0: s.z - r, z1: s.z + r, s };
  });
  const groups = [];
  for (const b of boxes) {
    const g = groups.find((q) => Math.abs(q.y - b.y) < 0.6 && b.x0 < q.x1 + 1 && b.x1 > q.x0 - 1 && b.z0 < q.z1 + 1 && b.z1 > q.z0 - 1);
    if (g) { g.x0 = Math.min(g.x0, b.x0); g.x1 = Math.max(g.x1, b.x1); g.z0 = Math.min(g.z0, b.z0); g.z1 = Math.max(g.z1, b.z1); g.n++; }
    else groups.push({ y: b.y, x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, n: 1 });
  }
  const below = (x, z, y) => solids.some((s) => !s.hidden && Math.abs(s.x - x) < s.w / 2 + 1 && Math.abs(s.z - z) < s.d / 2 + 1 && (s.y ?? 0) + s.h <= y + 0.01 && (s.y ?? 0) + s.h > y - 10);
  const charcoal = [0.045, 0.05, 0.06], GLOW = [1.0, 0.86, 0.6];
  let n = 0;
  for (const g of groups) {
    const sx = g.x1 - g.x0, sz = g.z1 - g.z0, mx = (g.x0 + g.x1) / 2, mz = (g.z0 + g.z1) / 2;
    if (g.n < 2 || Math.max(sx, sz) > 14 || Math.min(sx, sz) < 2 || below(mx, mz, g.y)) continue;
    n++;
    const ix = sx * 0.3, iz = sz * 0.3;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = mx + i * ix, z = mz + j * iz;
      w.frustum(x, z, g.y - 0.15, g.y + 0.02, 0.55, 0.55, 8, 0, { col: charcoal, kind: 2 }, false);
      w.frustum(x, z, g.y - 1.0, g.y - 0.15, 0.48, 0.3, 8, 0, { col: charcoal, kind: 2 }, false);
      w.frustum(x, z, g.y - 1.02, g.y - 0.98, 0.42, 0.42, 8, 0, { emit: [2.2, 1.7, 1.1] }, true); // the nozzle's hot throat, seen from below
      glows.push({ at: new THREE.Vector3(x, g.y - 1.4, z), size: 2.6, k: 0.32, c: GLOW });
    }
  }
  return n;
}
