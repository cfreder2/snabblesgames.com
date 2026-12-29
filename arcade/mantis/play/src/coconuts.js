/*
 * Coconuts: the first loose things in the world. A coconut hangs in a palm's crown until
 * the palm is shaken (you land in it, its fronds whip) or you brush it, then it is a ball:
 * it falls, bounces and rolls, clattering. It meets what is solid: the ground, rock, a
 * ship's deck and hull (taking the surface's own velocity into the bounce, so on a rolling
 * deck it rolls with the roll), and other coconuts. Not plants: a heavy nut falls through
 * fronds and twigs. Colliding with them, coconuts lodged in the palms' crowns and in the
 * bushes and hung there. It floats on water and drifts. You can shove it about.
 */
import { closest, frame } from './plants.js';
const { hypot, min, sin } = Math;

const G = 1900, E = 0.42, ROLL = 0.982, SHAKE = 150, REGROW = 7;

// Coconuts in a palm's crown: n of them round its top node.
export function hangCoconuts(palm, n, list) {
  for (let i = 0; i < n; i++) {
    const ox = (i - (n - 1) / 2) * 15, oy = 10 + (i % 2) * 6;
    const c = { r: 10, x: 0, y: 0, vx: 0, vy: 0, ang: i, palm, ox, oy, hung: true, lostT: 0 };
    place(c);
    list.push(c);
  }
}
function place(c) {
  const p = c.palm.nodes[c.palm.crown];
  c.x = p.x + c.ox; c.y = p.y + c.oy; c.vx = c.vy = 0;
}

// what a coconut hits: ground and rock, and a ship's hull; not a plant's leaves and stems
const solidOnly = ch => !(ch.plant.static || ch.plant.drive);

// Coconuts against each other: equal masses, so they push apart and swap what they had of
// their speed along the line between them (less what the knock loses).
function collidePairs(list, fx) {
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (a.hung) continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (b.hung) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = hypot(dx, dy), rr = a.r + b.r;
      if (d >= rr || d < 1e-6) continue;
      const nx = dx / d, ny = dy / d, push = (rr - d) / 2;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (vn >= 0) continue;
      const k = -vn * (1 + E) / 2;
      a.vx -= nx * k; a.vy -= ny * k; b.vx += nx * k; b.vy += ny * k;
      if (-vn > 140 && fx) fx.sfx('knock', min(1, -vn / 800));
    }
  }
}

export function updateCoconuts(list, dt, m, world, fx) {
  for (const c of list) {
    if (c.hung) {
      const p = c.palm.nodes[c.palm.crown];
      const vs = 1 / (c.palm.lastDt || 1 / 120);
      const shake = hypot(p.x - p.px, p.y - p.py) * vs;
      place(c);
      // shaken loose, or knocked by you
      if (shake > SHAKE || (m.state !== 'dead' && hypot(m.pos.x - c.x, m.pos.y - c.y) < c.r + 24)) {
        c.hung = false; c.vx = (p.x - p.px) * vs * 0.6; c.vy = (p.y - p.py) * vs * 0.6;
      }
      continue;
    }
    // lost (sunk out of the world): one grows back in the crown
    if (c.y > world.killY) { c.lostT += dt; if (c.lostT > REGROW) { c.hung = true; c.lostT = 0; place(c); } continue; }
    const n = 2, h = dt / n;
    for (let s = 0; s < n; s++) step(c, h, m, world, fx);
  }
  collidePairs(list, fx);
}

function step(c, h, m, world, fx) {
  c.vy += G * h;
  // afloat: held at the surface, bobbing, slowed by the water
  const wy = world.waterAt ? world.waterAt(c.x) : null;
  if (wy !== null && c.y > wy - c.r * 0.4) {
    const target = wy - c.r * 0.3 + sin(c.x * 0.02 + c.ang) * 1.5;
    // the water bears its weight (the spring alone let it settle 30 under), then holds it
    // at the surface
    c.vy += (-G + (target - c.y) * 60 - c.vy * 6) * h;
    c.vx *= 1 - min(1, 1.2 * h);
    if (c.y > wy + c.r * 2 && fx && c.vy > 300) fx.splash && fx.splash(c.x, wy);
  }
  c.x += c.vx * h; c.y += c.vy * h;
  // a surface: out of it, and the bounce off it, measured against the surface's own motion
  const g = closest(world.plants, c.x, c.y, c.r + 2, { skip: solidOnly });
  if (g && g.d < c.r) {
    const f = frame(g);
    const nx = f.nx, ny = f.ny;
    c.x += nx * (c.r - g.d); c.y += ny * (c.r - g.d);
    const rx = c.vx - f.vx, ry = c.vy - f.vy;
    const vn = rx * nx + ry * ny;
    if (vn < 0) {
      let tx = rx - vn * nx, ty = ry - vn * ny;
      tx *= ROLL; ty *= ROLL;
      const bounce = -vn > 90 ? E : 0;               // a slow contact settles and rolls
      c.vx = f.vx + tx - vn * nx * bounce; c.vy = f.vy + ty - vn * ny * bounce;
      c.ang += (tx * f.tx + ty * f.ty) / c.r * h * 8;
      if (-vn > 140 && fx) fx.sfx('knock', min(1, -vn / 800));
    }
  } else c.ang += c.vx / c.r * h * 0.3;
  // the mantis shoves it
  if (m.state !== 'dead') {
    const dx = c.x - m.pos.x, dy = c.y - m.pos.y, d = hypot(dx, dy);
    if (d < c.r + 18 && d > 0.01) {
      const nx = dx / d, ny = dy / d;
      c.x = m.pos.x + nx * (c.r + 18); c.y = m.pos.y + ny * (c.r + 18);
      const rel = (c.vx - m.vel.x) * nx + (c.vy - m.vel.y) * ny;
      if (rel < 0) { c.vx -= rel * nx * 1.3; c.vy -= rel * ny * 1.3; if (-rel > 200 && fx) fx.sfx('knock', min(1, -rel / 900)); }
    }
  }
  const sp = hypot(c.vx, c.vy);
  if (sp > 2000) { c.vx *= 2000 / sp; c.vy *= 2000 / sp; }
}
