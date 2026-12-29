/*
 * The tyrannosaur: a race against a wall with teeth. It sleeps across the path on the
 * cliff top; walk past its nose and it wakes, roars and comes after you. It is faster
 * than you walk and slower than you move: hop, rebound, vault and kill to stay ahead.
 * It keeps pace with a good run (if you get far ahead it hurries, so it is always in
 * sight) and every few seconds, close behind you, it rears, opens its jaws and lunges.
 * Anywhere behind its snout is inside it. At the last chasm it skids to the edge and
 * can only roar.
 *
 * It is a script, not a body: nothing you do moves it. The world feels it: every step
 * shakes the ground and kicks the plants near its feet, and it shoulders through ferns.
 */
const { sin, cos, min, max, abs, hypot, PI } = Math;
const smooth = u => (u = max(0, min(1, u)), u * u * (3 - 2 * u));

export const REX = {
  base: 228,          // its running pace: walking (~165 over ground) loses, hopping (~230) only holds it, chaining wins (210 was not dangerous enough)
  catchUp: 1.1,       // per unit of lead past `leash`, extra speed: a run of kills gets you
  leash: 430, catchMax: 700,   // ahead, never away, so it is always on screen behind you
  accel: 360,
  stride: 230,        // how far a foot travels in one stance
  snapGap: 250,       // close enough to lunge at
  lunge: 170,         // how far the head shoots forward
  wind: 0.42, lungeT: 0.22, recover: 0.35, cool: 1.3,   // a quicker snap, and sooner again
  wake: 1.4,
  snout: 285,         // from the hips to the tip of the snout, standing
};

export function makeRex(o) {
  const rex = {
    sleepX: o.sleepX,          // the snout's x, asleep
    y: o.y,                    // the ground it runs on
    wakeX: o.wakeX,            // walk past this and it wakes
    stopX: o.stopX,            // the snout goes no further than this (the last chasm)
    feet: [{ x: 0, lift: 0 }, { x: 0, lift: 0 }],
    reset() {
      this.state = 'sleep'; this.st = 0; this.v = 0; this.d = 0;
      this.x = this.sleepX - REX.snout;
      this.crouch = 1; this.pitch = 0; this.jaw = 0; this.ext = 0; this.cool = 0; this.rage = 0;
      this.feet[0].x = this.x + 30; this.feet[1].x = this.x - 10;
      this.feet[0].lift = this.feet[1].lift = 0;
    },
    // waiting at the chasm's edge (a checkpoint past the chase)
    park() {
      this.reset();
      this.state = 'stop'; this.crouch = 0; this.x = this.stopX - REX.snout;
      this.feet[0].x = this.x + 30; this.feet[1].x = this.x - 10;
    },
  };
  rex.reset();
  return rex;
}

/* Where its parts are, now: shared by the chase (what the jaws reach) and the drawing. */
export function rexPose(rex, t) {
  const c = rex.crouch, moving = rex.v > 20;
  const S = REX.stride;
  const bob = moving ? abs(sin(PI * rex.d / S)) * 7 : sin(t * (c > 0.5 ? 1.3 : 2)) * (c > 0.5 ? 3 : 1.5);
  const hipH = 190 * (1 - c) + 80 * c;
  const hx = rex.x, hy = rex.y - hipH + bob;
  const rot = (moving ? 0.07 : 0) + c * 0.04;
  const cr = cos(rot), sr = sin(rot);
  const L = (x, y) => [hx + x * cr - y * sr, hy + x * sr + y * cr];
  const piv = L(160, -36);
  const ha = rot + rex.pitch + c * 0.22;
  const ca = cos(ha), sa = sin(ha);
  // the lunge stretches the neck along the body
  piv[0] += rex.ext * cr; piv[1] += rex.ext * sr;
  const H = (x, y) => [piv[0] + x * ca - y * sa, piv[1] + x * sa + y * ca];
  return { hx, hy, rot, L, piv, ha, H, snout: H(118, 0), mouth: H(70, 8), c };
}

function shove(plants, x, y, r, vx, vy) {
  for (const pl of plants) {
    if (pl.static || pl.drive || pl.kind === 'ground') continue;
    const b = pl.box;
    if (b && (x + r < b.x0 || x - r > b.x1 || y + r < b.y0 || y - r > b.y1)) continue;
    const h = pl.lastDt || 1 / 120;
    for (const p of pl.nodes) {
      if (!(p.im > 0)) continue;
      const d = hypot(p.x - x, p.y - y);
      if (d > r) continue;
      const k = 1 - d / r;
      p.px -= vx * k * h; p.py -= vy * k * h;
    }
  }
}

export function updateRex(rex, dt, t, m, fx, world) {
  const alive = m.state !== 'dead';
  // back from a death: asleep again if the checkpoint is before the chase, else waiting
  // at the edge it could not cross
  if (alive && rex.wasDead) { if (world.checkpoint.x < rex.wakeX) rex.reset(); else rex.park(); }
  rex.wasDead = !alive;
  rex.st += dt;
  rex.cool -= dt;
  const P0 = rexPose(rex, t);
  const gap = m.pos.x - P0.snout[0] + rex.ext;   // the lead you have, not counting a lunge
  const ease = (cur, to, k) => cur + (to - cur) * min(1, dt * k);
  let want = 0;
  switch (rex.state) {
    case 'sleep':
      rex.crouch = 1; rex.jaw = ease(rex.jaw, 0.08 + 0.06 * sin(t * 1.3), 4);
      // past its nose, close by, it wakes; already past the chase (a later checkpoint),
      // it is waiting at the edge it could not cross
      if (alive && m.pos.x > rex.stopX) rex.park();
      else if (alive && m.pos.x > rex.wakeX && m.pos.x < rex.wakeX + 900) {
        rex.state = 'wake'; rex.st = 0;
        if (fx) { fx.sfx('roar', 1); fx.shake(5); }
      }
      break;
    case 'wake': {
      const u = rex.st / REX.wake;
      rex.crouch = 1 - smooth(u / 0.55);
      rex.pitch = ease(rex.pitch, u > 0.3 && u < 0.85 ? -0.55 : 0, 6);
      rex.jaw = ease(rex.jaw, u > 0.3 && u < 0.85 ? 1 : 0.2, 8);
      if (u > 0.4 && u < 0.85 && fx) fx.shake(3);
      if (u >= 1) { rex.state = 'chase'; rex.st = 0; rex.cool = 1.2; }
      break;
    }
    case 'chase':
      want = REX.base + min(REX.catchMax, max(0, gap - REX.leash) * REX.catchUp);
      rex.pitch = ease(rex.pitch, 0.04 * sin(t * 6), 6);
      rex.jaw = ease(rex.jaw, 0.25 + 0.15 * sin(t * 7), 6);
      if (alive && gap < REX.snapGap && rex.cool <= 0) { rex.state = 'wind'; rex.st = 0; if (fx) fx.sfx('snarl'); }
      break;
    case 'wind':
      // the tell: it rears, eyes flaring, jaws wide
      want = REX.base * 0.75;
      rex.pitch = ease(rex.pitch, -0.45, 10); rex.jaw = ease(rex.jaw, 1, 10); rex.rage = 1;
      if (rex.st > REX.wind) { rex.state = 'lunge'; rex.st = 0; }
      break;
    case 'lunge': {
      want = REX.base * 0.75;
      const u = min(1, rex.st / REX.lungeT);
      rex.ext = REX.lunge * (1 - (1 - u) * (1 - u));
      rex.pitch = ease(rex.pitch, 0.12, 14); rex.jaw = 1 - smooth((u - 0.5) / 0.5);
      if (u >= 1) { rex.state = 'recover'; rex.st = 0; if (fx) fx.sfx('chomp'); }
      break;
    }
    case 'recover':
      want = REX.base * 0.85;
      rex.ext = REX.lunge * (1 - smooth(rex.st / REX.recover));
      rex.pitch = ease(rex.pitch, 0, 6); rex.jaw = ease(rex.jaw, 0.25, 6); rex.rage = ease(rex.rage, 0, 3);
      if (rex.st > REX.recover) { rex.state = 'chase'; rex.st = 0; rex.cool = REX.cool; rex.ext = 0; }
      break;
    case 'eat':
      rex.pitch = ease(rex.pitch, 0.2, 4); rex.jaw = ease(rex.jaw, 0.05, 10); rex.ext = ease(rex.ext, 0, 4);
      break;
    case 'stop': {
      // skid to the edge, then rear and roar across it, now and then
      rex.ext = ease(rex.ext, 0, 4); rex.rage = ease(rex.rage, 0, 2);
      const s = rex.st % 3.2, s0 = (rex.st - dt) % 3.2;
      const roar = s > 0.4 && s < 1.6;
      rex.pitch = ease(rex.pitch, roar ? -0.5 : 0.1, 5); rex.jaw = ease(rex.jaw, roar ? 1 : 0.15, 7);
      if (fx && s0 < 0.4 && s >= 0.4 && abs(m.pos.x - rex.stopX) < 1400) fx.sfx('roar', 0.7);
      break;
    }
  }
  // speed, and the edge it cannot cross
  if (!alive && rex.state !== 'sleep' && rex.state !== 'stop') { rex.state = 'eat'; rex.ext = 0; }
  if (rex.state === 'eat' || rex.state === 'stop' || rex.state === 'sleep' || rex.state === 'wake') want = 0;
  const brake = rex.state === 'stop' ? 900 : REX.accel * 3;
  rex.v = want > rex.v ? min(want, rex.v + REX.accel * dt) : max(want, rex.v - brake * dt);
  const room = rex.stopX - (rex.x + REX.snout);
  if (rex.state !== 'stop' && rex.state !== 'sleep' && room < rex.v * 0.6 + 30) {
    rex.state = 'stop'; rex.st = 0;
  }
  if (rex.state === 'stop') {
    rex.v = min(rex.v, max(0, room) * 3);
    if (rex.v > 40 && fx && Math.random() < dt * 30) fx.burst(rex.feet[0].x, rex.y, 2, ['#c8905a', '#ffb070'], 160);
  }
  rex.x += rex.v * dt;
  rex.d += rex.v * dt;

  // the feet: planted while it runs, so they never slide; settling when it stops
  const S = REX.stride, off = 15;
  for (let i = 0; i < 2; i++) {
    const f = rex.feet[i];
    if (rex.v > 20) {
      const u = ((rex.d / (2 * S) + i * 0.5) % 1 + 1) % 1;
      const prevLift = f.lift;
      if (u < 0.5) { f.x = rex.x + off + S / 2 - 2 * S * u; f.lift = 0; }
      else { f.x = rex.x + off - S / 2 + 2 * S * (u - 0.5); f.lift = sin((u - 0.5) * 2 * PI) * 38; }
      if (prevLift > 0 && f.lift === 0) footfall(rex, f.x, m, fx, world);
    } else {
      const rest = rex.x + (i ? -12 : 32) - rex.crouch * 10;
      f.x += (rest - f.x) * min(1, dt * 6); f.lift = max(0, f.lift - dt * 200);
    }
  }
  // shouldering through the ferns: what is just ahead of its chest and head is pushed on
  if (rex.v > 20) {
    const P = rexPose(rex, t);
    shove(world.plants, P.snout[0] + 20, P.snout[1] + 40, 110, rex.v * 2.2, -60);
    shove(world.plants, P.hx + 110, P.hy + 40, 120, rex.v * 1.8, 40);
  }

  // the jaws. Anywhere behind the snout is inside the animal; in front, only the mouth.
  if (alive && (rex.state === 'chase' || rex.state === 'wind' || rex.state === 'lunge' || rex.state === 'recover')) {
    const P = rexPose(rex, t);
    const inMouth = hypot(m.pos.x - P.mouth[0], m.pos.y - P.mouth[1]) < 62 || hypot(m.pos.x - P.snout[0], m.pos.y - P.snout[1]) < 40;
    if (inMouth || m.pos.x < P.snout[0] - 25) {
      rex.state = 'eat'; rex.st = 0;
      if (fx) { fx.sfx('chomp'); fx.shake(9); }
      m.die('rex');
    }
  }
}

function footfall(rex, x, m, fx, world) {
  const dist = abs(m.pos.x - x);
  shove(world.plants, x, rex.y, 170, 0, 260);
  if (!fx) return;
  const k = max(0, 1 - dist / 1400);
  if (k > 0) { fx.sfx('stomp', k); fx.shake(1 + 4 * k); }
  fx.burst(x, rex.y - 4, 6, ['#c8905a', '#ffb070', '#6a3a1c'], 170);
}
