/*
 * The sauropod: a dinosaur you climb, and a lift. Its spine, from the tip of its tail
 * (resting near the ground) over its back and up its neck to its head, is one chain you
 * can walk on. It grazes with its head down at the ground, then raises its neck to
 * browse high up, slowly, on a fixed beat: ride its head up, or climb its neck.
 */
import { makeDriven } from './plants.js';
const { sin, cos, min, max, PI } = Math;

const TAIL = 7, NECK = 8;
const DOWN = 4, RISE = 3.5, UP = 4, FALL = 3.5, CYCLE = DOWN + RISE + UP + FALL;
const smooth = u => u * u * (3 - 2 * u);

// 0 with its head down, 1 with it up, through the cycle
export function neckLift(t, phase = 0) {
  const s = ((t + phase) % CYCLE + CYCLE) % CYCLE;
  if (s < DOWN) return 0;
  if (s < DOWN + RISE) return smooth((s - DOWN) / RISE);
  if (s < DOWN + RISE + UP) return 1;
  return 1 - smooth((s - DOWN - RISE - UP) / FALL);
}

function pose(cx, gy, t, phase, out) {
  const u = neckLift(t, phase);
  const bob = 4 * sin(t * 1.1);
  const H = [cx - 130, gy - 330 + bob], S = [cx + 120, gy - 362 + bob * 0.7], M = [cx, gy - 372 + bob];
  const pts = [];
  // the tail, built out from the hips and then reversed so the chain starts at its tip
  const tail = [];
  let x = H[0], y = H[1];
  const sway = sin(t * 0.6 + phase) * 0.05;
  for (let k = 0; k < TAIL; k++) {
    const a = PI - (0.4 + 0.067 * k) + sway * (k / TAIL);
    x += cos(a) * 80; y += sin(a) * 80;
    tail.push([x, y]);
  }
  for (let k = TAIL - 1; k >= 0; k--) pts.push(tail[k]);
  pts.push(H, M, S);
  // the neck: its angle at the shoulders and how it bends along its length
  const beta = 0.3 + (-0.85 - 0.3) * u, kappa = 0.03 + 0.03 * u;
  x = S[0]; y = S[1];
  for (let k = 0; k < NECK; k++) {
    const a = beta + k * kappa;
    x += cos(a) * 100; y += sin(a) * 100;
    pts.push([x, y]);
  }
  const a = beta + NECK * kappa * 0.8;
  pts.push([x + cos(a) * 34, y + sin(a) * 34]);   // the head
  if (out) for (let i = 0; i < pts.length; i++) { out[i].x = pts[i][0]; out[i].y = pts[i][1]; }
  return pts;
}

export function makeSauropod(cx, gy, o = {}) {
  const phase = o.phase || 0;
  const pts = pose(cx, gy, 0, phase);
  const n = pts.length;
  const radii = pts.map(() => 4);
  const pl = makeDriven('sauropod', pts, radii, (pl, t) => {
    const N = pl.chains[0].nodes;
    pose(cx, gy, t, phase, N.map(i => pl.nodes[i]));
  });
  // how deep the body is below the walked line, node by node: a thin tail, a deep body,
  // a slender neck
  const depth = [];
  for (let k = 0; k < TAIL; k++) depth.push(6 + 34 * k / (TAIL - 1));
  depth.push(120, 150, 128);
  for (let k = 0; k < NECK; k++) depth.push(58 - 34 * k / (NECK - 1));
  depth.push(14);
  const hip = TAIL, sh = TAIL + 2;
  pl.sauro = {
    depth, groundY: gy,
    legs: [
      { at: hip, dx: -30, fx: cx - 170, w: 24, knee: -6 },
      { at: hip, dx: 26, fx: cx - 96, w: 26, knee: -8 },
      { at: sh, dx: -24, fx: cx + 92, w: 22, knee: 6 },
      { at: sh, dx: 26, fx: cx + 150, w: 24, knee: 8 },
    ],
  };
  pl.headAt = t => { const p = pose(cx, gy, t, phase); return p[n - 1]; };
  return pl;
}
