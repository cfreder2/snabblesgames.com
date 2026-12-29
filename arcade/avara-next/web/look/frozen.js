// A frozen lake's surface (a level with "scenery": "frozen"): black clear ice you can see
// down into, frosted patches, snow drifted in streaks along the wind, white fracture lines,
// and around the lead where the lake's submarine (the mover "sub") comes up, the ice broken
// into floes with dark water in the seams and cracks running out from it. level.js lays it
// on the floor, mirrors the scene in the clear ice, and lets the lake show through.
import { vec2, vec3, float, mix, smoothstep, abs, fract, floor as tslFloor, length, min, max, step, atan, dot, select, sin, cos, clamp } from "three/tsl";
import { noise, hash21, hash22, WIND, surfacePoint, SUB_AT } from "./shared.js";

/** The ice at world point `wp` (xz), `dist` metres from the eye. Returns { color, clear
 *  (0..1, how clear: mirror and see-through), opacity, slope (a tilt, for the light and
 *  the mirror) }. */
export function frozenFloor(wp, dist, lv) {
  const sub = (lv.objects ?? []).find((o) => o.type === "mover" && o.name === "sub");
  const [cx, cz] = sub ? surfacePoint(sub) : [0, 0]; // where it comes up
  const hull = sub?.boxes?.[0] ?? { w: 0, d: 0 };
  const hx = hull.w / 2 + 0.5, hz = hull.d / 2 + 0.5; // the lead: new ice over the hull
  const fine = smoothstep(70, 10, dist);

  // Drifts: noise stretched along the wind, so the snow lies in tongues. The field is bent a
  // little by a slow noise first, so the tongues wander instead of running dead straight
  // across the lake (straight soft streaks read as shafts of light lying on the ice); bent
  // much more, they swirl into marble. Their edges are crisp, with sastrugi across them.
  const wl = Math.hypot(WIND.x, WIND.z) || 1;
  const wd = vec2(WIND.x / wl, WIND.z / wl), wn = vec2(-WIND.z / wl, WIND.x / wl);
  const bend = noise(wp.mul(0.006).add(3.7)).rg.sub(0.5).mul(10);
  const wq = wp.add(bend);
  const a = dot(wq, wd), b = dot(wq, wn);
  const drift = noise(vec2(a.mul(0.009), b.mul(0.026))).r.mul(0.66).add(noise(vec2(a.mul(0.03), b.mul(0.08))).g.mul(0.22)).add(noise(wp.mul(0.12)).b.mul(0.12));
  const snow = smoothstep(0.63, 0.69, drift);
  const sastrugi = smoothstep(0.2, 0.8, fract(b.mul(0.9).add(noise(wp.mul(0.08)).r.mul(3)))).mul(fine);
  // Frost: the ice milky in broad soft swathes, never quite white, and never quite clear.
  const frost = smoothstep(0.25, 0.9, noise(vec2(a.mul(0.007), b.mul(0.014))).b.mul(0.7).add(noise(vec2(a.mul(0.03), b.mul(0.06))).r.mul(0.3))).mul(0.6).add(0.12);
  // Fracture lines in the ice: white, two sizes.
  const crack1 = smoothstep(0.013, 0.002, abs(noise(wp.mul(0.035)).g.sub(0.5)));
  const crack2 = smoothstep(0.01, 0, abs(noise(wp.mul(0.12).add(7.3)).r.sub(0.5))).mul(0.6).mul(fine);

  // The broken middle: floes about 3 m across (cells of a jittered grid), dark water in the
  // seams between them, each floe tilted a little its own way.
  const d = vec2(wp.x.sub(cx), wp.y.sub(cz));
  const r = length(d);
  const R = 15;
  const broken = smoothstep(R, R * 0.55, r);
  const g = wp.mul(0.36).add(noise(wp.mul(0.06)).rg.sub(0.5).mul(1.6)), gi = tslFloor(g), gf = fract(g); // warped, so the floes aren't a honeycomb
  let f1 = float(9), f2 = float(9), near = vec2(0);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const o = vec2(dx, dz), h = hash22(gi.add(o));
    const dd = length(o.add(h).sub(gf));
    f2 = min(f2, max(f1, dd));
    near = select(dd.lessThan(f1), h, near);
    f1 = min(f1, dd);
  }
  const seam = smoothstep(0.06, 0.015, f2.sub(f1)).mul(broken);
  const floeTilt = near.sub(0.5).mul(0.09).mul(broken);
  const floeFrost = hash21(near.mul(97.1)).mul(broken);
  // Cracks running out from the broken middle, wandering.
  const ang = atan(d.y, d.x).add(noise(wp.mul(0.05)).r.mul(0.7));
  const rayM = abs(fract(ang.mul(11 / (Math.PI * 2))).sub(0.5)).mul((Math.PI * 2) / 11).mul(r);
  const ray = smoothstep(0.14, 0.02, rayM).mul(smoothstep(R * 2.4, R * 0.9, r)).mul(step(R * 0.5, r));
  // The lead over the sub: a slot of new black ice, clearest of all.
  const lead = step(abs(d.x), hx).mul(step(abs(d.y), hz));

  const deep = vec3(0.012, 0.055, 0.095), frostCol = vec3(0.68, 0.79, 0.87), snowCol = vec3(0.9, 0.94, 0.98), crackCol = vec3(0.82, 0.91, 0.99);
  const whiten = max(frost, floeFrost.mul(0.6));
  let col = mix(deep, frostCol, whiten);
  col = mix(col, crackCol, max(crack1.mul(0.75), crack2).mul(float(1).sub(snow)));
  col = mix(col, snowCol.mul(sastrugi.mul(0.06).add(0.95)), snow.mul(float(1).sub(broken.mul(0.6))));
  col = mix(col, crackCol, ray.mul(0.8));
  col = mix(col, vec3(0.004, 0.014, 0.025), seam);
  col = mix(col, deep.mul(0.55), lead);
  // The sub prowling under the ice: a long dark shape sliding beneath it, sharper and
  // darker the nearer the ice it comes, gone once its hull is up through the lead.
  let shadow = float(0);
  if (sub) {
    const rel = wp.sub(SUB_AT.xy), yaw = SUB_AT.z;
    const along = dot(rel, vec2(cos(yaw).negate(), sin(yaw))), across = dot(rel, vec2(sin(yaw), cos(yaw)));
    const top = SUB_AT.w.add(hull.h ?? 4); // the hull's top, below the ice
    const low = clamp(top.negate().div(10), 0, 1);
    const e = along.div(hull.w / 2 + 0.6).pow(2).add(across.div(hull.d / 2 + 0.3).pow(2));
    const blur = low.mul(0.5).add(0.15);
    shadow = smoothstep(float(1).add(blur), float(1).sub(blur), e).mul(mix(float(0.9), float(0.55), low)).mul(smoothstep(-0.3, -1.6, top)).mul(float(1).sub(snow.mul(0.6)));
  }
  col = mix(col, vec3(0.003, 0.01, 0.018), shadow);
  const clear = max(max(float(1).sub(whiten).mul(float(1).sub(snow)).mul(float(1).sub(ray)), seam), lead);
  const opacity = mix(mix(mix(float(0.5), float(0.93), whiten), float(1), snow), float(0.28), max(lead, seam.mul(0.7)));
  return { color: col, clear, opacity: max(opacity, shadow.mul(0.85)), slope: floeTilt };
}
