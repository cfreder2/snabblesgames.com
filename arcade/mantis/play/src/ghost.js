/*
 * Ghosts: a run, recorded, raced against.
 *
 * A run is sampled twenty times a second (the sim is a fixed 120 Hz step, so a run plays
 * out the same on any device and its ghost replays it exactly enough to race): where the
 * mantis is, which way is up for its body, which way it faces, and what it is doing. Four
 * 16-bit numbers a sample, about 160 bytes a second, kept and sent as base64.
 *
 * The race is against the clock: the gap shown is how far behind or ahead of the ghost
 * you are AT THE PLACE YOU ARE (the time it reached your x, against your time), which is
 * fair however the two of you got there.
 */
const HZ = 20, DT = 1 / HZ;
// A ghost's colour, chosen with the initials: [r, g, b] of its glow. 0 is the original ice.
export const GHOST_COLORS = [[150, 225, 255], [255, 120, 210], [255, 210, 90], [140, 255, 120], [190, 140, 255], [255, 150, 70], [255, 90, 90], [240, 240, 240]];
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const tint = (c, k) => c.map(v => Math.round(v + (255 - v) * k));
const STATES = ['ground', 'air', 'swing', 'lunge', 'dead'];

export class Recorder {
  constructor() { this.s = []; this.next = 0; }
  // called every step with the run's clock; samples at 20 Hz
  add(t, m) {
    while (t >= this.next) {
      const st = Math.max(0, STATES.indexOf(m.state));
      this.s.push(Math.round(m.pos.x), Math.round(m.pos.y), Math.round(m.upA * 1000), st * 2 + (m.fx > 0 ? 1 : 0));
      this.next += DT;
    }
  }
  encode() { return encode(this.s); }
}

function encode(arr) {
  const a = new Int16Array(arr.map(v => Math.max(-32768, Math.min(32767, v))));
  const u8 = new Uint8Array(a.buffer);
  let bin = '';
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(bin);
}
export function decode(b64) {
  const bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Int16Array(u8.buffer, 0, u8.length >> 1);
}

/* A ghost to race: { initials, ms, house } plus its track. */
export class Ghost {
  constructor({ initials, ms, score, ghost, samples, house, color }) {
    this.initials = initials; this.ms = ms; this.score = score || 0; this.house = !!house;
    this.color = GHOST_COLORS[color | 0] ? color | 0 : 0;
    const d = samples || decode(ghost);
    this.n = d.length >> 2;
    this.x = new Float32Array(this.n); this.y = new Float32Array(this.n); this.a = new Float32Array(this.n); this.f = new Int8Array(this.n);
    for (let i = 0; i < this.n; i++) { this.x[i] = d[i * 4]; this.y[i] = d[i * 4 + 1]; this.a[i] = d[i * 4 + 2] / 1000; this.f[i] = d[i * 4 + 3]; }
    // the furthest it had got by each sample: the gap looks up when it first reached an x
    this.reach = new Float32Array(this.n);
    for (let i = 0, r = -1e9; i < this.n; i++) this.reach[i] = r = Math.max(r, this.x[i]);
  }
  get seconds() { return this.ms / 1000; }
  // where it is at time t (interpolated), or the end of its run
  at(t) {
    const u = Math.max(0, Math.min(this.n - 1, t * HZ)), i = Math.floor(u), j = Math.min(this.n - 1, i + 1), k = u - i;
    let da = this.a[j] - this.a[i]; da = Math.atan2(Math.sin(da), Math.cos(da));
    const code = this.f[i];
    return { x: this.x[i] + (this.x[j] - this.x[i]) * k, y: this.y[i] + (this.y[j] - this.y[i]) * k, upA: this.a[i] + da * k,
      fx: code & 1 ? 1 : -1, state: STATES[code >> 1] || 'ground', done: t * HZ >= this.n - 1 };
  }
  // the time it first got as far as x (null: it never did)
  timeAt(x) {
    let lo = 0, hi = this.n - 1;
    if (this.reach[hi] < x) return null;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this.reach[mid] >= x) hi = mid; else lo = mid + 1; }
    return lo * DT;
  }
}

/* The ghost in the world: the mantis's outline, pale and glowing, its initials over it.
   Drawn in world coordinates, before the mantis, so you are always in front of it. */
export function drawGhost(ctx, g, t, z, k = 1) {
  const p = g.at(t);
  if (p.state === 'dead') return;
  const ux = Math.cos(p.upA), uy = Math.sin(p.upA), fx = -uy * p.fx, fy = ux * p.fx;   // up, and forward
  const W = (lx, ly) => [p.x + fx * lx + ux * ly, p.y + fy * lx + uy * ly];
  const line = (pts) => { ctx.beginPath(); pts.forEach(([lx, ly], i) => { const [x, y] = W(lx, ly); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke(); };
  ctx.save();
  ctx.globalAlpha = Math.min(1, (p.done ? 0.25 : 0.55) * k);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // the mantis's own proportions (rig.js SKEL), as a pale outline: the abdomen trailing,
  // the prothorax raised to the head, forelegs folded, four legs down to its feet
  const poly = (pts) => { ctx.beginPath(); pts.forEach(([lx, ly], i) => { const [x, y] = W(lx, ly); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); };
  const abdomen = [[-8, 7], [-24, 12], [-40, 14], [-56, 13], [-70, 9], [-70, 6], [-56, 3], [-40, 1], [-24, 0], [-8, -1]];
  const head = [[27, 29], [38, 37], [31, 42], [25, 35]];
  const C = GHOST_COLORS[g.color || 0];
  ctx.fillStyle = rgba(C, 0.22);
  poly(abdomen); ctx.fill(); poly(head); ctx.fill();
  // (vivid: the ending's mantises, in their own colours rather than a ghost's pale ones)
  for (const [w, col] of [[6, rgba(C, g.vivid ? 0.4 : 0.24)], [2, rgba(tint(C, g.vivid ? 0.15 : 0.55), 0.95)]]) {
    ctx.strokeStyle = col; ctx.lineWidth = w;
    poly(abdomen); ctx.stroke(); poly(head); ctx.stroke();
    line([[-8, 3], [7, 6], [28, 31]]);                                   // the thorax, raised
    line([[24, 26], [31, 13], [45, 28], [36, 20]]);                      // a raptorial foreleg, folded
    line([[3, 1], [20, 12], [36, -25]]); line([[2, 0], [24, 9], [44, -25]]);            // the middle legs
    line([[-6, 1], [-30, 13], [-62, -25]]); line([[-7, 0], [-28, 10], [-55, -25]]);     // the hind legs
  }
  ctx.globalCompositeOperation = 'source-over';
  if (!g.initials) { ctx.restore(); return; }
  ctx.globalAlpha = p.done ? 0.35 : 0.8;
  ctx.font = `700 ${Math.round(13 / Math.max(0.4, z))}px ui-monospace, Menlo, Consolas, monospace`; ctx.textAlign = 'center';
  ctx.fillStyle = rgba(tint(C, 0.35), 1); ctx.fillText(g.initials, p.x, p.y - 70);
  ctx.restore();
}

export function fmtTime(s) {
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(2)}`;
}
