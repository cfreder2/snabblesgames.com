// Where a barrage's missiles will come down, painted by the HUD onto whatever is there:
// the floor, blocks, walls, walkers. post.js rebuilds each pixel's world position from the
// depth buffer and paints the zones on it, so the paint lies on every surface as if
// projected from above. Each zone comes in as a ring closing from twice its size onto the
// blast's range, with a sweep going round it ("calculating"); then it holds, hatched, a
// cross at its middle, and blinks faster and faster until its missile lands there.
// main.js feeds it the sim's Barrage events: each zone as its missile tips over the top of
// its climb and starts down (about 3 s before it lands), and its aim point again when it
// blows, wherever that is.
import * as THREE from "three/webgpu";
import { uniform, vec2, vec3, float, length, abs, fract, smoothstep, step, max, min, sin, atan, mix } from "three/tsl";

export const MAX_ZONES = 24;
/** Each zone: x, z, range, the time it came in (0: none); and the ground's y there. */
const ZONE = Array.from({ length: MAX_ZONES }, () => uniform(new THREE.Vector4(0, 0, 0, -1)));
const ZONE_Y = Array.from({ length: MAX_ZONES }, () => uniform(0));
/** The HUD's clock, seconds (main.js sets it each frame). */
export const dangerClock = uniform(0);
/** How long a zone can stay up waiting for its missile (it goes as soon as one lands in it). */
const LONGEST = 6;
/** How much of a blast's range the zone shows: where it does real damage, not its edge. */
const CORE = 0.6;
/** The paint's colour: the HUD's warning red-orange, bright enough to glow. */
const RED = vec3(1.0, 0.22, 0.06);

const zones = []; // { x, y, z, r, born }

/** A missile will come down at `at` ([x, y, z]), its blast reaching `r` metres. */
export function addZone(at, r, now) {
  if (zones.length >= MAX_ZONES) zones.shift();
  zones.push({ x: at[0], y: at[1], z: at[2], r, born: now });
}
/** The missile aimed at `aim` has blown, wherever it was: its zone is done. */
export function landed(aim) {
  let best = -1, bd = 0.5;
  for (let i = 0; i < zones.length; i++) {
    const d = Math.hypot(aim[0] - zones[i].x, aim[2] - zones[i].z);
    if (d < bd) { bd = d; best = i; }
  }
  if (best >= 0) zones.splice(best, 1);
}
export function clearZones() { zones.length = 0; }
export const anyZones = () => zones.length > 0;

/** Each frame: drops zones that waited too long, and hands the rest to the shader. */
export function updateZones(now) {
  dangerClock.value = now;
  for (let i = zones.length - 1; i >= 0; i--) if (now - zones[i].born > LONGEST) zones.splice(i, 1);
  for (let k = 0; k < MAX_ZONES; k++) {
    const z = zones[k];
    if (z) { ZONE[k].value.set(z.x, z.z, z.r, z.born); ZONE_Y[k].value = z.y; }
    else ZONE[k].value.set(0, 0, 0, -1);
  }
}

/** The paint at world point P (a vec3 node): its colour times how much shows (add it). */
export function dangerPaint(P) {
  let sum = float(0);
  for (let k = 0; k < MAX_ZONES; k++) {
    const zd = ZONE[k];
    const live = step(0, zd.w);
    const age = dangerClock.sub(zd.w).max(0);
    const r = zd.z.mul(CORE);
    const rel = vec2(P.x.sub(zd.x), P.z.sub(zd.y));
    const d = length(rel);
    // Only on what is near the ground there: the floor, blocks, walls and walkers, not the sky.
    const h = P.y.sub(ZONE_Y[k]);
    const band = smoothstep(-2, -0.5, h).mul(smoothstep(12, 7, h));
    // Coming in: the ring closes from twice the range onto it in the first 0.9 s.
    const s = smoothstep(0, 0.9, age);
    const ringR = mix(r.mul(2.2), r, s);
    const ring = smoothstep(0.22, 0.04, abs(d.sub(ringR)));
    const inner = smoothstep(0.12, 0.02, abs(d.sub(r.mul(0.5)))).mul(0.6).mul(s);
    // Hatching inside, drifting; ticks round the ring; a cross at the middle.
    const hatch = step(0.82, fract(rel.x.add(rel.y).mul(0.9).sub(age.mul(0.6)))).mul(step(d, r)).mul(0.22).mul(s);
    const ang = atan(rel.y, rel.x);
    const ticks = step(0.85, fract(ang.mul(12 / (Math.PI * 2)))).mul(step(r, d)).mul(step(d, r.add(0.7))).mul(s);
    const cross = max(step(abs(rel.x), 0.07).mul(step(abs(rel.y), 0.9)), step(abs(rel.y), 0.07).mul(step(abs(rel.x), 0.9))).mul(s);
    // The sweep going round while it calculates (the first 1.4 s).
    const sweepA = fract(ang.div(Math.PI * 2).sub(age.mul(1.4)));
    const sweep = smoothstep(0.94, 1, sweepA).mul(step(d, ringR)).mul(smoothstep(1.4, 0.9, age)).mul(0.22);
    // Blinking faster as it waits: from once a second to about five.
    const blink = sin(age.mul(age.mul(0.55).add(5))).mul(0.3).add(0.75);
    const paint = max(max(ring, inner), max(max(hatch, ticks), max(cross, sweep))).mul(blink).mul(smoothstep(0, 0.15, age));
    sum = max(sum, paint.mul(band).mul(live)); // overlapping zones: the strongest, not the sum
  }
  return RED.mul(sum.mul(1.5));
}
