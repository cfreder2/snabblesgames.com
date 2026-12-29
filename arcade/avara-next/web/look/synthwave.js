// The "synthwave" scenery (Synthwave): a retro sunset. A striped sun sits on the horizon
// where the level's first light comes from, magenta at its top and cyan at its foot, its
// bands thicker toward the horizon and drifting slowly down; a cyan glow runs along the
// horizon under rolling magenta smoke; stars twinkle in a violet sky; and the ground is a neon grid that runs out to
// the horizon, a pulse sweeping along it. The sky's and ground's colours are the level's
// own ("sky", "horizon", "ground"); only the sun, stars, glow and grid are added here.
import { float, mix, smoothstep, vec2, vec3, abs, max, dot, normalize, cross, length, fract, floor, step, sin, atan, clamp, mod } from "three/tsl";
import { T, U, skyColor, hash21, hash22, noise } from "./shared.js";

/** How high the sun's middle stands above the horizon, and its radius (radians, about). */
const SUN_UP = 0.1, SUN_R = 0.24;
const CYAN = vec3(0.2, 0.85, 1.0), MAGENTA = vec3(1.0, 0.12, 0.85), SMOKE = vec3(0.7, 0.04, 0.5);

/** The sky's colour looking along `v` (a unit vector). */
export function synthSky(v) {
  const up = v.y;
  const t0 = U.dirToward[0];
  const flat = normalize(vec3(t0.x, 0, t0.z).add(vec3(0.0001, 0, 0)));
  const sun = normalize(flat.add(vec3(0, SUN_UP, 0)));
  let c = skyColor(v);
  // The sky warms toward the sun.
  c = c.add(vec3(0.3, 0.02, 0.36).mul(max(dot(v, sun), 0).pow(4)).mul(0.55));
  // Stars: one cell in thirty or so has one, at a random spot in it, twinkling.
  const p = vec2(atan(v.z, v.x).mul(70), up.mul(110));
  const cell = floor(p);
  const h = hash22(cell);
  const d = length(fract(p).sub(h.mul(0.7).add(0.15)));
  const lit = step(0.965, hash21(cell.add(17.3)));
  const twinkle = sin(T.mul(h.x.mul(3).add(1)).add(h.y.mul(40))).mul(0.35).add(0.65);
  const star = smoothstep(0.09, 0.0, d).mul(lit).mul(twinkle).mul(smoothstep(0.04, 0.3, up));
  // The sun: a disc in front, its bands cut out below its middle.
  const right = normalize(cross(vec3(0, 1, 0), flat));
  const dx = dot(v, right), dy = up.sub(sun.y);
  const front = step(0, dot(v, flat));
  const r = length(vec2(dx, dy));
  const yN = dy.div(SUN_R);
  const disc = smoothstep(SUN_R, SUN_R * 0.985, r).mul(front);
  const grad = mix(CYAN, MAGENTA, smoothstep(-0.9, 0.8, yN));
  const below = clamp(float(0.35).sub(yN).div(1.35), 0, 1);
  const band = fract(yN.mul(7).add(T.mul(0.12)));
  const gap = step(float(1).sub(below.mul(0.6)), band).mul(step(0.001, below));
  const shown = disc.mul(float(1).sub(gap));
  const halo = grad.mul(smoothstep(SUN_R * 2.4, SUN_R, r).mul(front).mul(0.22));
  c = c.mul(float(1).sub(star.mul(front.mul(smoothstep(SUN_R * 1.3, SUN_R, r))))); // no stars on the sun
  c = mix(c, grad.mul(0.95), shown).add(halo).add(vec3(0.9, 0.85, 1.0).mul(star).mul(float(1).sub(disc)).mul(1.4));
  // Magenta smoke rolling low over the horizon, in front of the sun's foot, drifting.
  const sp = vec2(atan(v.z, v.x).mul(3 / (2 * Math.PI)).add(T.mul(0.003)), up.mul(1.6).sub(T.mul(0.004)));
  const puff = noise(sp).r.mul(0.65).add(noise(sp.mul(2.7).add(vec2(0.31, T.mul(0.006)))).a.mul(0.35));
  const smoke = smoothstep(0.4, 0.85, puff).mul(smoothstep(0.012, 0.06, up)).mul(smoothstep(0.42, 0.1, up));
  c = mix(c, c.mul(0.55).add(SMOKE.mul(0.75)), smoke.mul(0.8));
  // The glow along the horizon: a bright line and a wider haze over it.
  c = c.add(CYAN.mul(smoothstep(0.01, 0.0, abs(up)).mul(1.3).add(smoothstep(0.1, 0.0, max(up, 0)).mul(0.16))));
  return c;
}

/**
 * The neon grid's glow on the ground at `wp` (world x, z), `dist` metres from the camera,
 * `jd` metres from the nearest line of the floor's 4 m grid. Lines widen with distance so
 * they stay a pixel or so across, and fade a little toward the horizon; a pulse sweeps
 * along z.
 */
export function synthGrid(wp, dist, jd) {
  const width = float(0.022).add(dist.mul(0.0018));
  const line = float(1).sub(smoothstep(width, width.add(0.03), jd));
  const fade = mix(float(0.35), float(1), smoothstep(220, 15, dist));
  const pulse = smoothstep(3, 0, abs(mod(wp.y.sub(T.mul(12)), 64).sub(32)));
  return CYAN.mul(line.mul(fade).mul(pulse.mul(0.5).add(0.5)));
}
