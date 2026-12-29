// Where play can reach in a level, for scenery that must stand clear of it (scenery.js,
// atmosphere.js) and for the camera's far plane. Plain JS, no three.js, so tests can load it.

/**
 * Where play can reach, for scenery that must stand clear of it: every shown solid (its
 * corners, turned ones by their reach), every spawn, every kill zone and the level's own
 * "arena" rectangle when it gives one. { minX, maxX, minZ, maxZ, cx, cz, pts: [[x, z, r]] };
 * `reach(x, z)` is the farthest any of it lies from (x, z). A level with nothing gives a
 * 20 m square round the origin.
 */
export function playExtent(lv = {}) {
  const pts = [];
  const fin = (v) => Number.isFinite(Number(v));
  for (const s of Array.isArray(lv.solids) ? lv.solids : []) {
    if (!s || s.hidden || !fin(s.x) || !fin(s.z)) continue;
    const w = Math.abs(Number(s.w) || 0) / 2, d = Math.abs(Number(s.d) || 0) / 2;
    if (Number(s.yaw) % 360 || s.sides >= 3) { pts.push([Number(s.x), Number(s.z), Math.hypot(w, d)]); continue; }
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pts.push([Number(s.x) + i * w, Number(s.z) + j * d, 0]);
  }
  for (const o of Array.isArray(lv.objects) ? lv.objects : []) {
    if (!o || !fin(o.x) || !fin(o.z)) continue;
    if (o.type === "spawn") pts.push([Number(o.x), Number(o.z), 1]);
    else if (o.type === "zone" && o.kill && (o.y ?? 0) <= 0.5) pts.push([Number(o.x), Number(o.z), Math.max(0, Number(o.r) || 0)]);
  }
  const a = lv.arena;
  if (a && Array.isArray(a.min) && Array.isArray(a.max) && a.min.every(fin) && a.max.every(fin)) {
    for (const x of [a.min[0], a.max[0]]) for (const z of [a.min[1], a.max[1]]) pts.push([Number(x), Number(z), 0]);
  }
  if (!pts.length) pts.push([-10, -10, 0], [10, 10, 0]);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z, r] of pts) { minX = Math.min(minX, x - r); maxX = Math.max(maxX, x + r); minZ = Math.min(minZ, z - r); maxZ = Math.max(maxZ, z + r); }
  const reach = (x, z) => pts.reduce((m, [px, pz, r]) => Math.max(m, Math.hypot(px - x, pz - z) + r), 0);
  return { minX, maxX, minZ, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, pts, reach };
}


/**
 * How much a scenery built for a yard reaching `designR` metres from its middle must grow to
 * stand clear of this one: 1 for a yard that fits, more for a bigger one. `margin` metres
 * are kept between the farthest point of play and the scenery's inner edge.
 */
export function sceneryScale(extent, designR, margin = 3) {
  const r = extent.reach(extent.cx, extent.cz) + margin;
  return Math.max(1, r / designR);
}

/** The camera's far plane for a level whose scenery reaches `sceneryR` from the middle of play. */
export function farPlane(extent, sceneryR) {
  return Math.max(900, Math.ceil(sceneryR + extent.reach(extent.cx, extent.cz) + 150));
}
