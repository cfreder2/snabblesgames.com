/*
 * The race's score: the time and the chains, as one number, the arcade way.
 *
 *   prey       each bug is worth points the first time it is caught (one that comes back
 *              is worth nothing: there is no farming), times the multiplier as it stands
 *   souls      every catch lets go of souls, more for a bigger bug and more the longer the
 *              air chain it ends; they drift out, then flock to you. Each one you gather is
 *              +1 on the multiplier. A death keeps the multiplier: a slip costs time, not
 *              the run
 *   time       at the goal, the seconds left under two and a half times the level's par,
 *              x100, times the multiplier
 *
 * So the multiplier is what the chains earn, and it multiplies both the prey and the time:
 * a quick run that chains is worth most; a slow, thorough one and a fast, bare one land in
 * the same range. Calm play keeps no score at all (main.js only makes one when racing).
 */
export const BASE = { gnat: 10, aphid: 10, fly: 20, moth: 50, jelly: 50, dragonfly: 50, crab: 80, fish: 80, hornet: 120, ptero: 300, shark: 300 };
export const SOULS = { gnat: 1, aphid: 1, fly: 1, moth: 2, jelly: 2, dragonfly: 2, crab: 3, fish: 3, hornet: 4, ptero: 8, shark: 8 };
const LIVE = 3.2;          // how long a soul waits to be gathered before it fades
const CALM = 0.35;         // how long it drifts before it comes to you
const TOP = 950;           // how fast it can come, at least (and always faster than you)

export class Score {
  constructor(par) {
    this.par = par; this.pts = 0; this.mult = 1; this.kills = 0;
    this.caught = new Set(); this.souls = []; this.gathered = 0;
  }
  // a catch: its points (0 if this bug was caught before), and its souls let go
  kill(b, combo, x, y) {
    if (this.caught.has(b)) return 0;
    this.caught.add(b);
    const p = (BASE[b.type] || 10) * this.mult;
    this.pts += p; this.kills++;
    const n = (SOULS[b.type] || 1) + Math.min(6, Math.max(0, combo - 1));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 120 + Math.random() * 220;
      this.souls.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, t: 0 });
    }
    return p;
  }
  // souls drift, then flock to the mantis; gathered ones raise the multiplier
  update(dt, m) {
    const alive = m.state !== 'dead';
    let got = 0;
    for (let i = this.souls.length - 1; i >= 0; i--) {
      const s = this.souls[i];
      s.t += dt;
      if (s.t > LIVE) { this.souls.splice(i, 1); continue; }
      if (s.t > CALM && alive) {
        const dx = m.pos.x - s.x, dy = m.pos.y - s.y, d = Math.hypot(dx, dy) || 1;
        if (d < 34) { this.souls.splice(i, 1); this.mult++; this.gathered++; got++; continue; }
        const pull = 5200 * Math.min(1, (s.t - CALM) * 2);
        s.vx += dx / d * pull * dt; s.vy += dy / d * pull * dt;
      }
      s.vx *= 1 - Math.min(1, dt * 2.2); s.vy *= 1 - Math.min(1, dt * 2.2);
      // never outrun: a chain throws you faster than any fixed speed, and the souls it
      // earned must still reach you
      const v = Math.hypot(s.vx, s.vy), top = Math.max(TOP, Math.hypot(m.vel.x, m.vel.y) + 500);
      if (v > top) { s.vx *= top / v; s.vy *= top / v; }
      s.x += s.vx * dt; s.y += s.vy * dt;
    }
    return got;
  }
  timeBonus(t) { return Math.round(Math.max(0, 2.5 * this.par - t) * 100 * this.mult); }
  total(t) { return this.pts + this.timeBonus(t); }
}

// the souls in the world: small bright motes, a short tail behind each
export function drawSouls(ctx, S) {
  if (!S || !S.souls.length) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of S.souls) {
    const a = Math.min(1, s.t * 6) * Math.min(1, (LIVE - s.t) * 2);
    ctx.strokeStyle = `rgba(150,255,200,${0.35 * a})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03); ctx.stroke();
    ctx.fillStyle = `rgba(230,255,240,${0.9 * a})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, 3.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export const fmtScore = n => Math.round(n).toLocaleString('en-US');
