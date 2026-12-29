// Marks over the view: where a world point lands on the HUD, and, when it is
// off the screen or behind you, where on the screen's edge an arrow toward it goes.
// Shared by the objective's markers (objective.js) and the scout's (scoutview.js).
import * as THREE from "three/webgpu";

const v = new THREE.Vector3();

/**
 * Projects world point (x, y, z) for `camera` onto a W × H canvas. Returns { x, y, on, d }:
 * on screen (inside `inset`: { l, r, t, b } in canvas pixels) it is the point itself; off
 * it, or behind, it is where a ray from the middle of the screen toward the point leaves
 * the inset box, with `angle` the ray's direction (radians, 0 = right, clockwise, as the
 * canvas measures). `d` is the distance from the camera in metres.
 */
export function project(camera, x, y, z, W, H, inset) {
  const d = Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z);
  v.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  const behind = v.z > -0.1;
  const cx = v.x, cy = v.y;
  if (!behind) {
    v.applyMatrix4(camera.projectionMatrix);
    const sx = ((v.x + 1) / 2) * W, sy = ((1 - v.y) / 2) * H;
    if (sx >= inset.l && sx <= W - inset.r && sy >= inset.t && sy <= H - inset.b) return { x: sx, y: sy, on: true, d };
  }
  // Off screen: the direction in the view's plane (x right, y down on the canvas). A point
  // behind you mostly matters left or right, so its up/down is played down; one right
  // behind you points down, the way you'd turn round.
  let dx = cx, dy = -cy;
  if (behind) {
    dy *= 0.3;
    if (Math.abs(cx) < 0.25 * Math.abs(v.z)) dy = Math.abs(v.z);
  }
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) dy = 1;
  const angle = Math.atan2(dy, dx);
  const mx = W / 2, my = (inset.t + H - inset.b) / 2;
  const hw = W / 2 - inset.l, ht = my - inset.t, hb = H - inset.b - my;
  const c = Math.cos(angle), s = Math.sin(angle);
  const kx = Math.abs(c) > 1e-6 ? hw / Math.abs(c) : Infinity;
  const ky = s > 1e-6 ? hb / s : s < -1e-6 ? ht / -s : Infinity;
  const k = Math.min(kx, ky);
  return { x: mx + c * k, y: my + s * k, on: false, angle, d };
}

/** An arrow at (x, y) pointing along `angle`, `s` pixels long, in "r,g,b" at `alpha`. */
export function edgeArrow(ctx, x, y, angle, s, rgb, alpha, dpr) {
  ctx.origin(x, y, angle);
  ctx.beginPath();
  ctx.moveTo(s * 0.55, 0);
  ctx.lineTo(-s * 0.45, -s * 0.5);
  ctx.lineTo(-s * 0.2, 0);
  ctx.lineTo(-s * 0.45, s * 0.5);
  ctx.closePath();
  ctx.lineWidth = 3 * dpr;
  ctx.strokeStyle = `rgba(0,0,0,${0.55 * alpha})`;
  ctx.stroke();
  ctx.fillStyle = `rgba(${rgb},${alpha})`;
  ctx.fill();
  ctx.origin();
}

export function label(ctx, text, x, y, px, rgb, alpha, dpr) {
  ctx.text(text, x, y, (px+2)*dpr, "rgb("+rgb+")", "center", Infinity, alpha);
}
