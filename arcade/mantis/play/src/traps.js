/*
 * What a temple does to keep people out. Scripts, not bodies: nothing you do moves them.
 *
 * THE PENDULUM. A slab of stone hung on two ropes from high overhead, swinging slowly
 * across a gap too wide to glide. It is a deck that carries you, like a ship's (a driven
 * chain: its nodes take no weight). Step on as it comes to you, ride it over, step off.
 *
 * THE BOULDER. A great stone ball at the head of a long way down. Pass it and it rolls,
 * faster than you walk and a little faster than you hop, to the pit at the bottom. The
 * prey along the run is how you stay ahead: every kill throws you on. Miss them and it
 * has you. Like the tyrannosaur it never lets you get away, only ahead: past a leash it
 * hurries, so it is always on your heels.
 */
import { makeDriven } from './plants.js';
const { sin, cos, min, max, hypot } = Math;

export function makePendulum(px, py, o = {}) {
  const L = o.len || 900, A = o.swing || 0.42, T = o.period || 5.2, ph = o.phase || 0, hw = o.half || 90, N = 5;
  const at = t => { const th = A * sin(t * 2 * Math.PI / T + ph); return [px + L * sin(th), py + L * cos(th), th]; };
  const pts = []; const [bx, by] = at(0);
  for (let i = 0; i < N; i++) pts.push([bx - hw + 2 * hw * i / (N - 1), by]);
  const pl = makeDriven('pendulum', pts, pts.map(() => 9), (pl, t) => {
    const [x, y] = at(t), C = pl.chains[0].nodes;
    for (let i = 0; i < N; i++) { const n = pl.nodes[C[i]]; n.x = x - hw + 2 * hw * i / (N - 1); n.y = y; }
  });
  pl.pend = { px, py, hw };
  return pl;
}

// base: walking (~165) loses at once; jump after jump (~480 over ground, measured) loses
// slowly; a fly eaten every couple of seconds keeps you ahead. Past the leash it hurries:
// ahead of it, never away. Each time it catches you it comes a little slower (ease, down
// to easeMin of its pace): nobody is stopped here for good
export const BOULDER = { base: 600, accel: 900, leash: 380, catchUp: 1.3, catchMax: 1150, ease: 0.07, easeMin: 0.72 };

// groundY(x): the top of the ground along its run; trigX: pass this and it rolls; endX: the pit
export function makeBoulder(o) {
  const b = {
    r: o.r || 96, x0: o.x, trigX: o.trigX, endX: o.endX, groundY: o.groundY, waterY: o.waterY,
    caught: 0,
    reset() { this.state = 'wait'; this.x = this.x0; this.y = this.groundY(this.x0) - this.r; this.v = 0; this.vy = 0; this.a = 0; this.t = 0; },
    wasDead: false,
  };
  b.reset();
  return b;
}

export function updateBoulder(b, dt, m, fx) {
  const alive = m.state !== 'dead';
  // back from a death in the run: the stone is at the top again, waiting
  if (alive && b.wasDead && b.state !== 'gone') b.reset();
  b.wasDead = !alive;
  b.t += dt;
  if (b.state === 'wait') {
    if (alive && m.pos.x > b.trigX) { b.state = 'roll'; b.t = 0; if (fx) { fx.sfx('boom', 0.8); fx.shake(10); fx.text(m.pos.x, m.pos.y - 110, 'RUN!', '#ffd27a', 30); } }
    return;
  }
  if (b.state === 'gone') return;
  if (b.state === 'roll') {
    const lead = m.pos.x - (b.x + b.r);
    const pace = BOULDER.base * max(BOULDER.easeMin, 1 - BOULDER.ease * b.caught);
    const want = alive ? min(BOULDER.catchMax, pace + max(0, lead - BOULDER.leash) * BOULDER.catchUp) : 0;
    b.v += max(-900 * dt, min(BOULDER.accel * dt, want - b.v));
    b.x += b.v * dt; b.a += b.v * dt / b.r;
    // it comes down a step with a thump, not a snap
    const gy = b.groundY(b.x) - b.r;
    if (gy > b.y + 4) { b.vy += 2400 * dt; b.y += b.vy * dt; if (b.y >= gy) { b.y = gy; if (fx && b.vy > 300) { fx.shake(7); fx.sfx('impact'); } b.vy = 0; } } else { b.y = gy; b.vy = 0; }
    if (fx && b.v > 60 && (b.shakeT = (b.shakeT || 0) - dt) <= 0) { b.shakeT = 0.28; if (Math.abs(m.pos.x - b.x) < 900) fx.shake(2.5); }
    if (alive && hypot(m.pos.x - b.x, m.pos.y - b.y) < b.r + 16) { b.caught++; m.die('boulder'); }
    if (b.x >= b.endX) { b.state = 'fall'; b.vy = 0; }
  } else if (b.state === 'fall') {
    b.vy += 2000 * dt; b.y += b.vy * dt; b.x += b.v * dt * 0.7; b.a += b.v * dt / b.r;
    if (b.y > b.waterY - b.r * 0.3) { b.state = 'gone'; if (fx) { for (let k = -2; k <= 2; k++) fx.splash(b.x + k * 46, b.waterY); fx.sfx('splash'); fx.sfx('boom', 0.5); fx.shake(14); } }
  }
}

/* A MOVER: a rigid deck that goes where a script says, and carries what stands on it (a
   driven chain, as the pendulum's slab and a ship's hull are). at(t) gives its centre and
   its tilt: { x, y, a } (a in radians, 0 level). half: half its length; n: nodes along it
   (more for a long one). opts: { r: thickness, kind: the plant kind it is drawn as }.
   The script may read anything (the world's clock, a lever's state, where the mantis is):
   keep it smooth, since what stands on it is carried by its motion.
   Returned plant: pl.mover = { half, at }, and pl.chains[0] may be given ice / belt / sticky. */
export function makeMover(half, at, opts = {}) {
  const n = opts.n || Math.max(3, Math.round(half / 45) + 1), p0 = at(0);
  const place = (p, i) => { const u = -half + 2 * half * i / (n - 1); return [p.x + cos(p.a || 0) * u, p.y + sin(p.a || 0) * u]; };
  const pts = []; for (let i = 0; i < n; i++) pts.push(place(p0, i));
  const pl = makeDriven(opts.kind || 'mover', pts, pts.map(() => opts.r || 8), (pl, t) => {
    const p = at(t), C = pl.chains[0].nodes;
    for (let i = 0; i < n; i++) { const q = place(p, i), nd = pl.nodes[C[i]]; nd.x = q[0]; nd.y = q[1]; }
  });
  pl.mover = { half, at };
  return pl;
}
