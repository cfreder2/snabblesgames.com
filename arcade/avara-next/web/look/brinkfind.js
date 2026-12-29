// Where a level's floors end over something deadly (brinks.js draws them): pure, so the
// client tests (web/test) and any tool can ask it.
import { footprint, corners, inside, topAt } from "./materials.js";

/** How wide the brink's strip is (m), and how far apart its samples along an edge are. */
export const STRIP = 0.4, SAMPLE = 0.6;
/** A zone bigger than this (m²) is a pit or a sea: tinted, not ringed. */
export const BIG = 900;

/** The zone's footprint test and its height range. */
export function zoneOf(o) {
  const round = !(o.w > 0 && o.d > 0);
  const y = o.y ?? 0, h = o.h ?? 2;
  const has = round ? (x, z) => Math.hypot(x - o.x, z - o.z) <= o.r : (x, z) => Math.abs(x - o.x) <= o.w / 2 && Math.abs(z - o.z) <= o.d / 2;
  const area = round ? Math.PI * o.r * o.r : o.w * o.d;
  return { o, round, y, h, has, area };
}

/** A grid of footprints by their xz bounds, so a point asks only the few near it. */
function grid(fs, cell = 8) {
  const g = new Map(), key = (i, j) => i * 100003 + j;
  for (const f of fs) {
    const cs = corners(f), xs = cs.map((c) => c[0]), zs = cs.map((c) => c[1]);
    for (let i = Math.floor(Math.min(...xs) / cell); i <= Math.floor(Math.max(...xs) / cell); i++)
      for (let j = Math.floor(Math.min(...zs) / cell); j <= Math.floor(Math.max(...zs) / cell); j++) {
        const k = key(i, j);
        if (!g.has(k)) g.set(k, []);
        g.get(k).push(f);
      }
  }
  return (x, z) => g.get(key(Math.floor(x / cell), Math.floor(z / cell))) ?? [];
}

/**
 * The brinks of `lv`: for each solid with one, the strip's quads as
 * { si, pos: [x, y, z ...], at: [along, across ...] } (two triangles a sample).
 */
export function findBrinks(lv) {
  const killers = (lv.objects ?? []).filter((o) => o.type === "zone" && o.kill && ((o.w > 0 && o.d > 0) || o.r > 0)).map(zoneOf);
  if (!killers.length) return [];
  const fs = (lv.solids ?? []).map((s, si) => ({ ...footprint(s), si })).filter((f) => f.src.h > 0);
  const near = grid(fs);
  /** Where a step off `from` (a footprint) at (x, z) lands: the highest top under it (the
   *  floor plane, 0, if none), or Infinity when the floor goes on or a wall stands there. */
  const landing = (x, z, from) => {
    let best = 0;
    for (const f of near(x, z)) {
      if (f === from || !inside(f, x, z)) continue;
      const t = topAt(f, x, z);
      if (t > from.top - 0.3) { if (f.y0 < from.top + 1.5) return Infinity; continue; } // more floor, a wall; or a roof well overhead
      if (t > best) best = t;
    }
    return best;
  };
  const deadly = (x, z, y) => killers.some((k) => k.has(x, z) && y >= k.y - 0.5 && y <= k.y + k.h);
  const out = [];
  for (const f of fs) {
    const s = f.src;
    if (s.hidden || s.prop || f.rise || f.thick) continue;
    // Its top must itself be safe ground: not inside a kill zone.
    if (deadly(f.x, f.z, f.top)) continue;
    const cs = corners(f), pos = [], at = [];
    for (let e = 0; e < cs.length; e++) {
      const [ax, az] = cs[e], [bx, bz] = cs[(e + 1) % cs.length];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.3) continue;
      const tx = (bx - ax) / len, tz = (bz - az) / len;
      // Outward: away from the middle.
      let nx = tz, nz = -tx;
      if (((ax + bx) / 2 - f.x) * nx + ((az + bz) / 2 - f.z) * nz < 0) { nx = -nx; nz = -nz; }
      const n = Math.max(1, Math.round(len / SAMPLE)), step_ = len / n;
      for (let i = 0; i < n; i++) {
        const m = (i + 0.5) * step_, px = ax + tx * m + nx * 0.5, pz = az + tz * m + nz * 0.5;
        const land = landing(px, pz, f);
        if (!Number.isFinite(land) || f.top - land < 1 || !deadly(px, pz, land)) continue;
        // A quad on the top, from the edge in by STRIP (less on a narrow floor).
        const w = Math.min(STRIP, Math.min(f.hw, f.hd) * 0.4), y = f.top + 0.012;
        const p0 = [ax + tx * i * step_, az + tz * i * step_], p1 = [ax + tx * (i + 1) * step_, az + tz * (i + 1) * step_];
        const q0 = [p0[0] - nx * w, p0[1] - nz * w], q1 = [p1[0] - nx * w, p1[1] - nz * w];
        const a0 = i * step_, a1 = (i + 1) * step_;
        for (const [p, a, c] of [[p0, a0, 0], [p1, a1, 0], [q1, a1, 1], [p0, a0, 0], [q1, a1, 1], [q0, a0, 1]]) { pos.push(p[0], y, p[1]); at.push(a, c * w); }
      }
    }
    if (pos.length) out.push({ si: f.si, pos, at });
  }
  return out;
}

