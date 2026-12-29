/*
 * Prey and threats. Prey is also terrain: a line of gnats over a gap is a path, because
 * every kill in the air refreshes the lunge and sends you on. So prey comes back.
 */
import { pointOf, frame, advance, closest } from './plants.js';
const { hypot, sin, cos, max, min, abs, PI, random } = Math;

const DEF = {
  fly:    { r: 10, respawn: 5,   score: 1, bounce: 0 },
  gnat:   { r: 7,  respawn: 2.6, score: 1, bounce: 0 },
  aphid:  { r: 7,  respawn: 7,   score: 1, bounce: 0 },
  moth:   { r: 13, respawn: 6,   score: 2, bounce: 380 },   // a kill pops you upward
  hornet: { r: 14, respawn: 9,   score: 3, bounce: 0, threat: true },
  dragonfly: { r: 13, respawn: 4.5, score: 2, bounce: 0, boost: 1.25 },   // fast; a catch throws you far
  fish:   { r: 17, respawn: 5,   score: 3, bounce: 620, threat: true },  // leaps at you from below
  jelly:  { r: 15, respawn: 4,   score: 2, bounce: 540 },   // drifts in the thin air; a kill pops you upward
  ptero:  { r: 30, respawn: 9,   score: 4, bounce: 760, threat: true },  // circles, screams, dives
  bomb:   { r: 15, respawn: 0,   score: 0, bounce: 0, threat: true },    // not prey: get out from under it
  shark:  { r: 24, respawn: 6,   score: 4, bounce: 780, threat: true },  // circles, then leaps at you from the water
  crab:   { r: 13, respawn: 7,   score: 2, bounce: 300 },   // scuttles sideways on the sand; runs from you
};

export function makeBug(type, x, y, o = {}) {
  const d = DEF[type];
  return Object.assign({
    type, x, y, hx: x, hy: y, vx: 0, vy: 0, r: d.r, alive: true, t: random() * 10,
    respawnT: 0, respawn: d.respawn, bounce: d.bounce, threat: !!d.threat, state: 'idle', st: 0,
    flash: 0, dieT: 0, boost: d.boost || 0, hidden: type === 'fish', tx: x, ty: y, rest: 1.5, noTarget: type === 'bomb',
    kill() { this.alive = false; this.respawnT = this.respawn; this.dieT = 0.35; this.dx = this.x; this.dy = this.y; },
  }, o);
}

// An aphid sits on a plant and rides it.
export function makeAphid(ch, k, t, side) {
  const b = makeBug('aphid', 0, 0);
  b.grip = { ch, k, t, side };
  b.home = { ch, k, t, side };
  const p = pointOf(b.grip);
  b.x = p.x; b.y = p.y; b.hx = p.x; b.hy = p.y;
  b.dir = random() < 0.5 ? -1 : 1;
  return b;
}

export function updateBugs(bugs, dt, m, world) {
  for (const b of bugs) {
    b.t += dt;
    if (b.dieT > 0) b.dieT -= dt;
    if (!b.alive) {
      b.respawnT -= dt;
      // only come back out of sight of the animal, or after long enough that it is fair
      const far = hypot(b.hx - m.pos.x, b.hy - m.pos.y) > 140;
      if (b.respawnT <= 0 && far) {
        b.alive = true; b.x = b.hx; b.y = b.hy; b.vx = b.vy = 0; b.state = 'idle'; b.st = 0; b.flash = 0.4;
        if (b.type === 'fish') { b.hidden = true; b.rest = 2; }
        if (b.home) { b.grip = { ...b.home }; }
      }
      continue;
    }
    if (b.flash > 0) b.flash -= dt;
    const dx = m.pos.x - b.x, dy = m.pos.y - b.y, dm = hypot(dx, dy);
    switch (b.type) {
      case 'fly': {
        // a lazy figure of eight, edging away when the mantis is close
        let tx = b.hx + cos(b.t * 1.3) * 34, ty = b.hy + sin(b.t * 2.3) * 18;
        // (a calm one holds its place: a line of them is a way across, not a chase)
        if (!b.calm && dm < 150 && m.state !== 'dead') { tx -= dx / dm * 55; ty -= dy / dm * 35; }
        b.vx += ((tx - b.x) * 9 - b.vx * 3.5) * dt;
        b.vy += ((ty - b.y) * 9 - b.vy * 3.5) * dt;
        break;
      }
      case 'gnat': {
        const tx = b.hx + cos(b.t * 2.7 + b.hx) * 7, ty = b.hy + sin(b.t * 3.9 + b.hy) * 6;
        b.vx += ((tx - b.x) * 20 - b.vx * 6) * dt;
        b.vy += ((ty - b.y) * 20 - b.vy * 6) * dt;
        break;
      }
      case 'moth': {
        const tx = b.hx + sin(b.t * 0.9) * 50, ty = b.hy + sin(b.t * 1.7) * 26 + sin(b.t * 7) * 4;
        b.vx += ((tx - b.x) * 5 - b.vx * 2.5) * dt;
        b.vy += ((ty - b.y) * 5 - b.vy * 2.5) * dt;
        break;
      }
      case 'aphid': {
        // crawl slowly along the stem, turning round at the ends
        if (b.grip) {
          const e = advance(b.grip, b.dir * 14 * dt);
          if (e) b.dir = -b.dir;
          const p = pointOf(b.grip);
          const f = frame(b.grip);
          b.x = p.x + f.nx * 4; b.y = p.y + f.ny * 4; b.nx = f.nx; b.ny = f.ny;
        }
        b.vx = b.vy = 0;
        break;
      }
      case 'hornet': hornet(b, dt, m, dx, dy, dm); break;
      case 'dragonfly': dragonfly(b, dt, m, dx, dy, dm); break;
      case 'fish': fish(b, dt, m, world); break;
      case 'shark': shark(b, dt, m, world); break;
      case 'jelly': {
        // a slow pulse of a bell: it rises on each beat and sinks between
        const tx = b.hx + sin(b.t * 0.35 + b.hy) * 36, ty = b.hy + sin(b.t * 0.8 + b.hx * 0.01) * 46;
        b.vx += ((tx - b.x) * 2.2 - b.vx * 1.6) * dt;
        b.vy += ((ty - b.y) * 2.2 - b.vy * 1.6) * dt;
        break;
      }
      case 'ptero': ptero(b, dt, m, dx, dy, dm, world); break;
      case 'bomb': bomb(b, dt, m, world); break;
      case 'crab': crab(b, dt, m, dx, dy, world); break;
    }
    if (b.type !== 'aphid' && b.type !== 'fish' && b.type !== 'bomb' && b.type !== 'crab') { b.x += b.vx * dt; b.y += b.vy * dt; }
  }
}

/* A crab walks on surfaces as the mantis does: it holds a grip on a chain (the sand, a
   crate's sides and top, a palm's trunk, a bush's stem) and goes along it, its body
   turned to the surface. Where its chain ends it steps onto whatever it meets there; where
   a wall or a trunk rises just ahead of it, it may go up it. It potters about its home
   stretch; come near and it runs from you, along whatever it is on, up a palm if one is
   there. In a palm's crown it sits and picks at the coconuts, knocking them loose, and
   after a while comes down. It is prey: strike it. */
const CLIMB = new Set(['ground', 'stem']);
const crabOn = c => c.ch && CLIMB.has(c.ch.kind) && !c.ch.decor && !c.ch.plant.decor && !c.ch.plant.drive;
function crabGrip(b, g) { b.grip = { ch: g.ch, k: g.k, t: g.t, side: g.ch.oneSided || g.side }; }
function crab(b, dt, m, dx, dy, world) {
  if (!b.grip) {
    // first step: onto the sand under it, which is home
    const c = closest(world.plants, b.hx, b.gy - 2, 40, { skip: ch => ch.kind !== 'ground' });
    if (!c) { b.y = b.gy - 9; return; }
    crabGrip(b, c); b.home = { ...b.grip }; b.dir = 1;
  }
  const R = b.range || 120, near = Math.abs(dx) < 220 && Math.abs(dy) < 220 && m.state !== 'dead';
  let f = frame(b.grip);
  const onGround = b.grip.ch.kind === 'ground';
  b.st -= dt;
  let speed;
  if (b.sit > 0) {
    // in a crown: picking at the coconuts, then down again
    b.sit -= dt; speed = 0;
    if (world.coconuts && random() < dt * 0.6) for (const c of world.coconuts) if (c.hung && c.palm === b.grip.ch.plant && hypot(c.x - b.x, c.y - b.y) < 70) { c.hung = false; c.vx = (random() - 0.5) * 120; c.vy = -60; break; }
    if (b.sit <= 0) b.rest = 8 + random() * 10;   // down again (it turned at the top), and a while on the ground before the next climb
  } else if (near) {
    // run: along the surface away from you
    // (up is away, on anything steep, unless you are well above it)
    const away = f.tx * -dx + f.ty * -dy - f.ty * 120;
    // it holds a direction a moment once it has taken it: over a corner (a crate's top
    // to its far side) up and away weigh the same, and it dithered there
    b.commit = (b.commit || 0) - dt;
    const want = away >= 0 ? 1 : -1;
    b.flipT = Math.max(0, (b.flipT || 0) - dt * 0.6);
    if (want !== b.dir && b.commit <= 0) { b.dir = want; b.commit = 0.5; b.flipT += 1; }
    speed = onGround && Math.abs(f.ty) < 0.5 ? 300 : 190;
    // nowhere left to run (it keeps turning back): it stands its ground, claws up
    if (b.flipT > 1.8) {
      speed = 0;
      // not on the very corner, where it would stand at a slant over the edge: back off it
      if (Math.abs(f.tx) < 0.95 && Math.abs(f.ty) < 0.95) { advance(b.grip, -b.dir * 6); f = frame(b.grip); }
    }
  } else {
    if (b.st <= 0) {
      b.st = 0.6 + random() * 1.6;
      // on the ground: potter, now and then stop; climbing: keep on
      b.pace = onGround ? (random() < 0.3 ? 0 : 40 + random() * 50) : 110;
      if (onGround && random() < 0.5) b.dir = -b.dir;
    }
    speed = b.pace ?? 50;
  }
  b.claws = Math.max(0, Math.min(1, (b.claws || 0) + dt * (near && speed > 0 ? -3 : near ? 6 : -2)));
  if (speed > 0) {
    // home: pottering on its own sand it keeps to its own stretch (running from you it
    // may leave it, and potters back); never into the sea
    const wx = f.tx * b.dir;
    if (!near && b.grip.ch === b.home.ch && Math.abs(f.tx) > 0.5 && ((b.x < b.hx - R && wx < 0) || (b.x > b.hx + R && wx > 0))) b.dir = -b.dir;
    const ahead = pointOf(b.grip), wa = world.waterAt ? world.waterAt(ahead.x + wx * 20) : null;
    if (wa !== null && ahead.y > wa - 6 && f.ty * b.dir > -0.2) { b.dir = -b.dir; if (near) speed = 0; }
  }
  if (speed > 0) {
    const from = pointOf(b.grip);
    const end = advance(b.grip, b.dir * speed * dt);
    f = frame(b.grip);
    if (end) {
      // the end of its chain: onto what it meets there, or back
      const p = pointOf(b.grip);
      const c = closest(world.plants, p.x + f.nx * 4, p.y + f.ny * 4, 26, { skip: ch => ch === b.grip.ch || !crabOn({ ch }) });
      if (end === 'tip' && b.grip.ch.kind === 'stem') {
        // the top of a stem: a palm's crown, to sit in; a twig's end, to turn back from
        if (b.grip.ch.plant.palm && b.grip.ch.parent == null) b.sit = 2 + random() * 4;
        b.dir = -b.dir;
      }
      else if (c) {
        crabGrip(b, c);
        // on, away from where it was
        const g2 = frame(b.grip), q = pointOf(b.grip);
        b.dir = (g2.tx * (q.x - from.x) + g2.ty * (q.y - from.y)) >= 0 ? 1 : -1;
        if (Math.abs(g2.tx * (q.x - from.x) + g2.ty * (q.y - from.y)) < 1) b.dir = g2.ty < 0 ? 1 : -1;
      } else b.dir = -b.dir;
    } else if (near || (b.rest = (b.rest || 0) - dt) <= 0) {
      // a wall or a trunk just ahead of it: up it (always when running, sometimes when not)
      const p = pointOf(b.grip), wx = f.tx * b.dir, wy = f.ty * b.dir;
      const c = closest(world.plants, p.x + wx * 18 + f.nx * 8, p.y + wy * 18 + f.ny * 8, 12, { skip: ch => ch === b.grip.ch || !crabOn({ ch }) });
      // (pottering, only up a palm or a crate: a bush's twigs are no place to potter)
      if (c && (near || (random() < 0.02 && (c.ch.kind === 'ground' || c.ch.plant.palm)))) {
        const g = { ch: c.ch, k: c.k, t: c.t, side: c.ch.oneSided || c.side }, g2 = frame(g);
        if (Math.abs(g2.ty) > 0.55 || c.ch.kind === 'stem') {
          crabGrip(b, c);
          b.dir = g2.ty < 0 ? 1 : -1;      // up it
        }
      }
    }
  }
  const p = pointOf(b.grip);
  b.nx = f.nx; b.ny = f.ny;
  b.x = p.x + f.nx * 9; b.y = p.y + f.ny * 9;
  b.vx = f.tx * b.dir * speed; b.vy = 0;
  b.face = (f.tx * b.dir >= 0) ? 1 : -1;
}

function hornet(b, dt, m, dx, dy, dm) {
  b.st += dt;
  const alive = m.state !== 'dead';
  switch (b.state) {
    case 'idle': {
      const tx = b.hx + sin(b.t * 0.8) * 90, ty = b.hy + sin(b.t * 1.9) * 20;
      b.vx += ((tx - b.x) * 4 - b.vx * 2.5) * dt;
      b.vy += ((ty - b.y) * 4 - b.vy * 2.5) * dt;
      if (alive && dm < 290 && b.st > 0.8) { b.state = 'wind'; b.st = 0; }
      break;
    }
    case 'wind':
      // the telegraph: it stops, faces you, and shivers
      b.vx *= 0.85; b.vy *= 0.85;
      b.aimx = dx / dm; b.aimy = dy / dm;
      if (b.st > 0.62) { b.state = 'charge'; b.st = 0; b.vx = b.aimx * 860; b.vy = b.aimy * 860; }
      break;
    case 'charge':
      if (dm < b.r + 16 && alive) m.hurt(b.x, b.y, b.type);
      if (b.st > 0.5) { b.state = 'recover'; b.st = 0; }
      break;
    case 'recover':
      b.vx *= 0.94; b.vy *= 0.94;
      b.vx += (b.hx - b.x) * 2 * dt; b.vy += (b.hy - b.y) * 2 * dt;
      if (b.st > 1.0) { b.state = 'idle'; b.st = 0; }
      break;
  }
}

// Hovers dead still, then darts. Too close and it darts away from you.
function dragonfly(b, dt, m, dx, dy, dm) {
  b.st -= dt;
  const near = dm < 120 && m.state !== 'dead';
  if (b.st <= 0 || (near && b.state !== 'flee')) {
    let tx, ty;
    if (near) { tx = b.x - dx / dm * 170; ty = b.y - dy / dm * 80 - 30; b.state = 'flee'; }
    else { tx = b.hx + (random() * 2 - 1) * 170; ty = b.hy + (random() * 2 - 1) * 70; b.state = 'dart'; }
    b.tx = max(b.hx - 230, min(b.hx + 230, tx)); b.ty = max(b.hy - 120, min(b.hy + 90, ty));
    b.st = 0.6 + random() * 0.9;
  }
  const ex = b.tx - b.x, ey = b.ty - b.y, el = hypot(ex, ey) || 1;
  const want = min(950, el * 11);
  const k = min(1, dt * 14);
  b.vx += (ex / el * want - b.vx) * k; b.vy += (ey / el * want - b.vy) * k;
}

/* Lurks under the surface. When the mantis passes low overhead, ripples show where it
   will break the water, and half a second later it leaps at where the mantis will be.
   Strike it in the air and it throws you upward; let it reach you and it hurts. */
function fish(b, dt, m, w) {
  b.st += dt;
  const wy = b.waterY;
  switch (b.state) {
    case 'idle': {
      b.hidden = true;
      b.x = b.hx + sin(b.t * 0.6) * 40; b.y = wy + 26;
      const over = w.waterAt(m.pos.x) !== null;
      if (m.state !== 'dead' && over && abs(m.pos.x - b.x) < 260 && m.pos.y > wy - 300 && b.st > b.rest) {
        b.state = 'tell'; b.st = 0;
        b.aimX = max(b.hx - 320, min(b.hx + 320, m.pos.x + m.vel.x * 0.45));
      }
      break;
    }
    case 'tell':
      b.hidden = true;
      b.x += (b.aimX - b.x) * min(1, dt * 5); b.y = wy + 18;
      if (b.st > 0.55) {
        b.state = 'leap'; b.st = 0; b.hidden = false;
        const h = max(150, min(340, wy - m.pos.y + 60));
        b.vy = -Math.sqrt(2 * 1900 * h);
        const up = -b.vy / 1900;
        b.vx = max(-480, min(480, (m.pos.x + m.vel.x * up - b.x) / up));
        b.y = wy; b.splashT = 0.35;
      }
      break;
    case 'leap':
      b.vy += 1900 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if (m.state !== 'dead' && hypot(m.pos.x - b.x, m.pos.y - b.y) < b.r + 18) m.hurt(b.x, b.y, b.type);
      if (b.y > wy + 8 && b.vy > 0) { b.state = 'idle'; b.st = 0; b.rest = 2 + random() * 1.5; b.hidden = true; b.splashT = 0.35; }
      break;
  }
  if (b.splashT > 0) b.splashT -= dt;
}

/* A shark. Its fin circles at the surface, round where it lives; when the mantis is low
   over the water near it, it turns, rushes in under where the mantis is going (the fin
   cutting a wake: the tell) and leaps, jaws first, much higher than a fish. Strike it in
   the air and it throws you high; let it reach you and it bites. */
function shark(b, dt, m, w) {
  b.st += dt;
  const wy = b.waterY;
  switch (b.state) {
    case 'idle': {
      b.hidden = true;
      const a = b.t * b.speed + b.ph;
      const nx = b.hx + cos(a) * b.R;
      b.dir = nx > b.x ? 1 : -1;
      b.x = nx; b.y = wy + 10;
      const over = w.waterAt(m.pos.x) !== null;
      if (m.state !== 'dead' && over && abs(m.pos.x - b.x) < 340 && m.pos.y > wy - 380 && b.st > b.rest) {
        b.state = 'tell'; b.st = 0;
        b.aimX = max(b.hx - b.R - 200, min(b.hx + b.R + 200, m.pos.x + m.vel.x * 0.5));
      }
      break;
    }
    case 'tell':
      b.hidden = true;
      b.dir = b.aimX > b.x ? 1 : -1;
      b.x += (b.aimX - b.x) * min(1, dt * 4); b.y = wy + 10;
      if (b.st > 0.7) {
        b.state = 'leap'; b.st = 0; b.hidden = false;
        const h = max(180, min(420, wy - m.pos.y + 70));
        b.vy = -Math.sqrt(2 * 1900 * h);
        const up = -b.vy / 1900;
        b.vx = max(-520, min(520, (m.pos.x + m.vel.x * up - b.x) / up));
        b.y = wy; b.splashT = 0.4;
        if (w.fx) w.fx.sfx('splash');
      }
      break;
    case 'leap':
      b.vy += 1900 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      b.dir = b.vx >= 0 ? 1 : -1;
      if (m.state !== 'dead' && hypot(m.pos.x - b.x, m.pos.y - b.y) < b.r + 18) m.hurt(b.x, b.y, b.type);
      if (b.y > wy + 8 && b.vy > 0) { b.state = 'idle'; b.st = 0; b.rest = 2.5 + random() * 2; b.hidden = true; b.splashT = 0.4; b.t = (Math.acos(max(-1, min(1, (b.x - b.hx) / b.R))) - b.ph) / b.speed; }
      break;
  }
  if (b.splashT > 0) b.splashT -= dt;
}

export function makeShark(x, waterY, R = 260, ph = 0) {
  const b = makeBug('shark', x, waterY + 10);
  Object.assign(b, { waterY, R, ph, speed: 0.55 + random() * 0.15, dir: 1, rest: 1.5 });
  return b;
}

export function makeFish(x, waterY) {
  const b = makeBug('fish', x, waterY + 26);
  b.waterY = waterY;
  return b;
}

/* A pterosaur. Circles high on the thermals; when you are below it and in reach it
   screams, folds its wings and dives at where you are going. Strike it as it comes and it
   throws you up high; let it reach you and it hurts. */
function ptero(b, dt, m, dx, dy, dm, w) {
  b.st += dt;
  const alive = m.state !== 'dead';
  switch (b.state) {
    case 'idle': {
      const tx = b.hx + cos(b.t * 0.45) * 240, ty = b.hy + sin(b.t * 0.9) * 50;
      b.vx += ((tx - b.x) * 1.6 - b.vx * 1.1) * dt;
      b.vy += ((ty - b.y) * 1.6 - b.vy * 1.1) * dt;
      if (alive && abs(dx) < 430 && dy > 80 && dy < 460 && b.st > 1.6) {
        b.state = 'wind'; b.st = 0;
        if (w.fx) w.fx.sfx('screech');
      }
      break;
    }
    case 'wind':
      // the tell: it pulls up, screams, and folds
      b.vx *= 1 - dt * 3; b.vy += (-90 - b.vy) * min(1, dt * 4);
      b.aimx = m.pos.x + m.vel.x * 0.55; b.aimy = m.pos.y + max(-200, min(200, m.vel.y * 0.3));
      if (b.st > 0.75) {
        b.state = 'charge'; b.st = 0;
        const ex = b.aimx - b.x, ey = b.aimy - b.y, el = hypot(ex, ey) || 1;
        b.vx = ex / el * 820; b.vy = ey / el * 820;
      }
      break;
    case 'charge': {
      // a dive steepens under its own weight and pulls out low
      b.vy += 500 * dt;
      if (dm < b.r + 18 && alive) m.hurt(b.x, b.y, b.type);
      if (b.st > 0.95 || b.y > b.aimy + 40) { b.state = 'recover'; b.st = 0; }
      break;
    }
    case 'recover':
      b.vx *= 1 - dt * 0.8;
      b.vx += (b.hx - b.x) * 1.2 * dt; b.vy += ((b.hy - b.y) * 2 - b.vy * 1.4) * dt;
      if (b.st > 2.0) { b.state = 'idle'; b.st = 0; }
      break;
  }
}

/* A lava bomb, thrown by the volcano on a fixed beat. From the moment it is thrown, a glow
   marks where it will land; it arcs in and bursts there, hurting anything close and
   shoving the plants. Then it cools and waits for the next eruption. */
function bomb(b, dt, m, w) {
  b.clock = (b.clock || 0) + dt;
  const s = ((b.clock + b.phase) % b.period + b.period) % b.period;
  const F = b.flight;
  const prev = b.s ?? s;
  b.s = s;
  if (s < F) {
    if (prev > s) {   // a new throw: heard, and seen in the sky, if it is yours
      b.thrown = true; b.flash = 0;
      const near = abs(b.tx - m.pos.x) < 1300;
      if (near && w.fx && !b.quiet) { w.fx.sfx('boom', 1); w.fx.sfx('whistle'); w.fx.shake(3); }
      if (near) w.eruptT = 1;
    }
    const tau = s, sx = b.tx + b.from * 640, sy = b.ty - 1400, g = 1400;
    const vx = (b.tx - sx) / F, vy = (b.ty - sy - 0.5 * g * F * F) / F;
    b.x = sx + vx * tau; b.y = sy + vy * tau + 0.5 * g * tau * tau;
    b.vx = vx; b.vy = vy + g * tau;
    b.hidden = false; b.live = true;
  } else {
    if (b.live) {
      // it lands
      b.live = false; b.boomT = 0.6;
      b.x = b.tx; b.y = b.ty;
      if (m.state !== 'dead' && hypot(m.pos.x - b.tx, m.pos.y - b.ty) < b.blast) m.hurt(b.tx, b.ty + 30, b.type);
      if (w.fx) { w.fx.sfx('impact'); w.fx.burst(b.tx, b.ty, 22, ['#ff7a2a', '#ffd070', '#ffffff'], 520); w.fx.ring(b.tx, b.ty, '#ff9a40', b.blast); w.fx.shake(6); }
      for (const pl of w.plants) {
        if (pl.static || pl.decor || pl.drive) continue;
        if (b.tx < pl.box.x0 - 80 || b.tx > pl.box.x1 + 80) continue;
        for (const p of pl.nodes) {
          if (p.im <= 0) continue;
          const ex = p.x - b.tx, ey = p.y - b.ty, d = hypot(ex, ey);
          if (d < 160) { const k = (1 - d / 160) * 9; p.px -= ex / (d || 1) * k; p.py -= (ey / (d || 1) - 0.6) * k; }
        }
      }
    }
    b.hidden = true;
  }
  if (b.boomT > 0) b.boomT -= dt;
  // the warning: from the throw until it lands
  b.warn = s < F ? s / F : 0;
}

export function makeBomb(tx, ty, o = {}) {
  const b = makeBug('bomb', tx, ty - 1400);
  Object.assign(b, { tx, ty, period: 6, phase: 0, flight: 1.5, from: 1, blast: 80, hidden: true, live: false, warn: 0, boomT: 0 }, o);
  return b;
}
