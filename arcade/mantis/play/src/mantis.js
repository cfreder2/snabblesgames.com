/*
 * The controller. Intent is designed; the body is honest; the world reacts.
 *
 * Input maps to motion through tuned kinematics: walk speed, jump arc, lunge speed are
 * numbers, not emergent quantities, so a press does the same thing every time and does
 * it within a frame. What the physics contributes is the WORLD's part: the plant's
 * velocity at your feet is added to a jump, a landing is an inelastic collision that
 * bends the plant, the body rides the plant on a stiff spring and the plant carries the
 * reaction of that spring, so it sags under the animal's weight and gives the energy
 * back. That is where the skill lives: time the jump to the plant's return and you
 * leave with both.
 *
 * States: ground (on any surface, any orientation), air, swing (hanging off the
 * raptorial forelegs), lunge (striking across a gap at prey), dead.
 */
import { frame, pointOf, advance, closest, push, collide, kick, distToEnd, deflection, pin, clamp, oneWay, arcTo, groundBelow } from './plants.js';
import { makeRig, updateRig, catchFeet, plantedGrips, bodyFrame, W, SKEL } from './rig.js';
// how far the swinging body's centre stays above the ground it brushes (its belly on the soil)
const SWING_CLEAR = 8;
const SWING_BODY = 22;   // how far the swinging body keeps from the branch its vine hangs from
const { hypot, sin, cos, atan2, max, min, abs, PI, sign, exp } = Math;

export const TUNE = {
  M: 1.0,
  springGain: 3,           // jump speed per unit of bend stored in the plant underfoot
  springMax: 300,
  chargeTime: 0.45, chargePlant: 0.5, chargeGround: 0.2,   // hold down to load a jump
  reboundLate: 0.13, reboundGain: 0.5, reboundMax: 520,    // jump just after landing still rebounds
  g: 1900,
  walk: 172, walkAccel: 1400, walkDecel: 2400,   // a mantis walks deliberately: speed comes from jumps, swings and lunges
  walkCreep: 0.18, walkCurve: 1.5,   // how far the stick is pushed sets the pace: a nudge creeps, all the way is walk
  rockPush: 1.7,           // how hard the legs push into (or pull) the plant when you rock, in body weights
  jump: 780, jumpHoldG: 0.48, jumpHoldMax: 0.3,
  airAccel: 1500, airMax: 380, term: 1500,
  airBrake: 2600,          // pushing against your motion in the air, at ordinary jump speeds
  airBrakeFast: 1500,      // ...and above them: momentum from kills and swings resists a twitch
  // A level's wind is moving air (world.windAir gives its speed). It drags the body toward
  // that speed, per second of the difference: a little folded, hard with the wings spread,
  // so a gust carries a glider off and a held glide into it is slow work, but still goes.
  windBody: 0.8, windWings: 3.0,
  // Rising air (a geyser, the heat over lava). Wings spread ride it as a glider does: they
  // settle to the air's own rise (liftGlide of the lift, up to liftRise) less a small sink,
  // easing toward it at liftGrip per second, so you are carried to the top and held there
  // rather than thrown past it. Folded, it only slows a fall. In it a glide does not tire.
  liftAir: 0.45, liftGlide: 0.35, liftSink: 60, liftGrip: 5, soarLift: 120, soarRest: 1.5, liftRise: 520,
  bounceHold: 1.18,        // a bounce cap throws you higher with jump held
  // hold jump while falling: wings out. The fall is carried by the wings and part of it
  // turns into forward speed. A limited spell per flight, refilled by landing, a grab or
  // a kill, or it would float you over every gap the leaves and vines are there for.
  glideFall: 125, glideTime: 1.0, glideSpeed: 400, glideLift: 0.55, glideG: 0.22,
  coyote: 0.1, jumpBuffer: 0.14, actBuffer: 0.12,
  lungeRange: 220, snapRange: 58, lungeSpeed: 1650, lungeTime: 0.26, killExit: 860, exitCap: 1350,
  grabReach: 120, catchReach: 46, gripHold: 2.5, swingPump: 1250, reel: 170, ropeMin: 30, ropeMax: 115, releaseBoost: 140,
  bladeSpring: 4400, leafSpring: 5600, bendLimit: 0.95, pinSpeed: 1600,   // how hard a grabbed blade or leaf pulls back toward upright (u/s^2 per radian)
  bodyR: 15,
  wallStand: 46,           // how close the middle of you comes to a cliff face you walk up to
  wrapTime: 0.42,          // going round a tip: the body orbits it, nose over first
  easeTime: 0.28,          // moving onto another surface eases, rather than snapping
  hp: 3,
  aimJump: 1,              // from undersides, 0: the jump goes off the surface; 1: where the stick points
  jumpModel: 'formula',    // 'formula': one rule for every surface (jumpFormula); 'rules': the case-by-case jump before it
  throughPush: 0.9, passTime: 1.0,   // a jump up through the branch you hang under: its push, and how long the branch lets you by
};
const wrapA = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };

export class Mantis {
  constructor(world, x, y) {
    this.world = world;
    this.rig = makeRig();
    this.events = [];
    this.spawn(x, y);
    this.kills = 0;
    this.bestCombo = 0;
  }

  spawn(x, y) {
    this.pos = { x, y }; this.vel = { x: 0, y: 0 }; this.prevVel = { x: 0, y: 0 };
    this.upA = -PI / 2; this.facing = 1; this.fx = 1;
    this.state = 'air'; this.surf = null; this.sf = null; this.gs = 0; this.held = null;
    this.crouch = 0; this.rock = 0; this.charge = 0; this.landedT = 9; this.landImpact = 0; this.landDip = 0; this.sway = 0; this.idleT = 0;
    this.pushOff = 0; this.coyote = 0; this.leftCh = null; this.leftT = 0; this.transferCD = 0; this.passCh = null; this.passT = 0;
    this.jumpHold = false; this.airT = 0; this.flutter = false; this.edgeT = 0; this.glideT = TUNE.glideTime;
    this.grab = null; this.grabPt = null; this.ropeL = 60;
    this.lungeBug = null; this.lungeT = 0; this.preSpeed = 0; this.lungeDir = { x: 1, y: 0 };
    this.strikeT = 0; this.strikeAt = null;
    this.target = null; this.targetInRange = false;
    this.airLunge = 1; this.combo = 0; this.comboT = 0;
    this.hp = TUNE.hp; this.invuln = 0; this.deadT = 0;
    this.rebound = null; this.accLocalY = 0; this.nearSurf = null; this.orbit = null; this.easeT = 0;
    this.rig = makeRig();
  }

  emit(type, o = {}) { this.events.push(Object.assign({ type, x: this.pos.x, y: this.pos.y }, o)); }

  /* ================================================================ update */
  update(dt, inp, time) {
    this.time = time;
    this._px = this.pos.x; this._py = this.pos.y;
    const st = inp.stick;
    for (const k of ['pushOff', 'coyote', 'invuln', 'strikeT', 'leftT', 'transferCD', 'easeT', 'passT']) if (this[k] > 0) this[k] -= dt;
    if (this.leftT <= 0) this.leftCh = null;
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    this.prevVel.x = this.vel.x; this.prevVel.y = this.vel.y;

    if (this.state === 'dead') {
      this.deadT -= dt;
      this.vel.y = min(this.vel.y + 300 * dt, 120); this.vel.x *= 0.95;
      this.pos.x += this.vel.x * dt; this.pos.y += this.vel.y * dt;
      if (this.deadT <= 0) this.respawn();
      return;
    }

    this.findTarget(st);
    this.footing(dt);

    // ---- the action button: strike, lunge, or grab
    const actPressed = inp.consume('act', TUNE.actBuffer);
    if (actPressed && this.state !== 'lunge') this.action(st);
    // A vine is caught by flying into it: the forelegs close on it as it passes, the way
    // every swinging game does it (hold down to drop past one). Caught so, it needs no
    // button held: jump leaps off. Taken with strike, anything (a vine too) is held while
    // strike is, and letting go flings you: the old way, the quick one.
    if (this.state === 'air' && st.y < 0.6) { const c = this.findCatch(); if (c) { this.startGrab(c); this.grab.free = !inp.act; } }
    if (this.state === 'swing' && !inp.act && !this.grab.free) this.release(false);

    switch (this.state) {
      case 'ground': this.groundUpdate(dt, inp); this.soilCheck(inp.stick); break;
      case 'air': this.airUpdate(dt, inp); break;
      case 'swing': this.swingUpdate(dt, inp); break;
      case 'lunge': this.lungeUpdate(dt, inp); break;
    }

    // turning reads as the body swinging round in depth
    const ft = this.facing;
    if (this.fx !== ft) this.fx = ft > this.fx ? min(ft, this.fx + dt / 0.14) : max(ft, this.fx - dt / 0.14);
    // what the abdomen and antennae lag behind
    const B = bodyFrame(this);
    const ay = ((this.vel.x - this.prevVel.x) * B.ux + (this.vel.y - this.prevVel.y) * B.uy) / dt;
    this.accLocalY += (ay - this.accLocalY) * min(1, dt * 20);

    // the meadow has edges, however fast you are going
    const bd = this.world.bounds;
    if (this.pos.x < bd.x0 + 12) { this.pos.x = bd.x0 + 12; if (this.vel.x < 0) this.vel.x = 0; }
    if (this.pos.x > bd.x1 - 12) { this.pos.x = bd.x1 - 12; if (this.vel.x > 0) this.vel.x = 0; }
    // death by water
    const wy = this.world.waterAt(this.pos.x);
    // in the water and not climbing out of it (a jump off a sunken pad rises out)
    if (wy !== null && this.pos.y > wy + 6 && this.state !== 'ground' && this.vel.y > -100) this.die('water');
    // a leaf sunk under you: you get a moment to walk back up it, then you are in
    if (wy !== null && this.state === 'ground' && this.pos.y > wy + 2) { this.wetT = (this.wetT || 0) + dt; if (this.wetT > 0.35) this.die('water'); }
    else this.wetT = 0;
    // solid stone is solid (a world that has any says where: solidAt): a body found inside
    // it, however it got there, is put back on top
    if (this.world.solidAt && this.state !== 'ground' && this.state !== 'dead') {
      const sy = this.world.solidAt(this.pos.x, this.pos.y);
      if (sy !== null && this.pos.y > sy + 26) { this.pos.y = sy - 22; this.vel.y = min(this.vel.y, 0); }
    }
    // inside a hollow in the stone (a temple's rooms) its walls and its ceilings hold you:
    // the world says so (confine), from where you were to where you would be
    if (this.world.confine && this.state !== 'dead') this.world.confine(this, this._px, this._py);
    if (this.pos.y > this.world.killY) this.die('fall');
  }

  // after the plants have moved: the rig rides with them
  post(dt) {
    if (this.state === 'ground' && this.surf) this.sf = frame(this.surf);
    updateRig(this.rig, this, this.world, dt);
  }

  /* ================================================================ targeting */
  aimDir(st, upBias) {
    const mag = hypot(st.x, st.y);
    if (mag > 0.3) return { x: st.x / mag, y: st.y / mag };
    const B = bodyFrame(this);
    let x = B.fx0 * this.facing, y = B.fy0 * this.facing;
    // in the world's terms: forward, and a bit up
    const l = hypot(x, y - upBias) || 1;
    return { x: x / l, y: (y - upBias) / l };
  }

  headPos() {
    const B = bodyFrame(this);
    return W(this, B, 34, 22);
  }

  findTarget(st) {
    const aim = this.aimDir(st, 0.2), h = this.headPos();
    const inCave = this.world.inCave, mIn = inCave ? inCave(this.pos.x, this.pos.y, 6) : false;
    let best = null, bs = 1e9;
    for (const b of this.world.bugs) {
      if (!b.alive || b.hidden || b.noTarget) continue;
      // nothing is struck through stone: prey inside a hollow is not prey to one outside it,
      // nor the other way (a lunge at it went through the rock)
      if (inCave && inCave(b.x, b.y) !== mIn) continue;
      const dx = b.x - h.x, dy = b.y - h.y, d = hypot(dx, dy);
      if (d > 330) continue;
      const dot = (dx * aim.x + dy * aim.y) / (d || 1);
      if (dot < -0.15 && d > TUNE.snapRange) continue;
      const s = d * (1.7 - dot) * (b.threat ? 0.8 : 1);
      if (s < bs) { bs = s; best = b; }
    }
    this.target = best;
    // what the eyes follow: the target, or failing that the nearest prey in sight
    let look = best, ld = 520;
    if (!look) for (const b of this.world.bugs) {
      if (!b.alive || b.hidden) continue;
      const d = hypot(b.x - h.x, b.y - h.y);
      if (d < ld) { ld = d; look = b; }
    }
    this.lookAt = look;
    let inR = false;
    if (best) {
      const dx = best.x - h.x, dy = best.y - h.y, d = hypot(dx, dy) || 1;
      // a lunge goes where you aim: beyond striking reach, prey has to be in front of it
      inR = d <= TUNE.snapRange || (d <= TUNE.lungeRange && (dx * aim.x + dy * aim.y) / d > 0.3);
    }
    this.targetInRange = inR;
  }

  action(st) {
    const h = this.headPos();
    const b = this.target;
    if (b && this.targetInRange) {
      const d = hypot(b.x - h.x, b.y - h.y);
      if (d <= TUNE.snapRange) { this.strike(b); return; }
      if (this.state === 'ground' || this.state === 'swing' || this.airLunge > 0) { this.startLunge(b); return; }
    }
    const c = this.findGrab(st);
    if (c) { this.startGrab(c); return; }
    // a whiff: the strike still happens, it just meets nothing
    const B = bodyFrame(this);
    this.strikeT = 0.13; this.strikeAt = W(this, B, 78, 16);
    this.emit('whiff');
  }

  findGrab(st) {
    const B = bodyFrame(this);
    const aim = this.aimDir(st, 0.6);
    const sh = W(this, B, 30, 20);
    const curPlant = this.state === 'ground' && this.surf ? this.surf.ch.plant : null;
    // the forelegs close round stems, blades, vines and broad leaves, not little leaves
    const skip = ch => ch.kind === 'ground' || ch.kind === 'cap' || ch.noGrab || (ch.kind === 'leaf' && !ch.broad) || ch.plant === curPlant || (this.leftCh && ch === this.leftCh && this.leftT > 0.1);
    // Anything within the forelegs' reach can be caught, whichever way you are aiming;
    // aiming just breaks ties. Searching only along the aim missed a vine hanging right
    // overhead while the stick said "right".
    let best = null, bs = 1e9;
    const R = TUNE.grabReach;
    const probes = [[sh.x, sh.y, R]];
    for (const f of [0.4, 0.75]) probes.push([sh.x + aim.x * R * f, sh.y + aim.y * R * f, R * 0.45]);
    for (const [cx, cy, rad] of probes) {
      const c = closest(this.world.plants, cx, cy, rad, { skip });
      if (!c) continue;
      const dx = c.x - sh.x, dy = c.y - sh.y, dd = hypot(dx, dy);
      if (dd > R) continue;
      const s = dd - 45 * (dx * aim.x + dy * aim.y) / (dd || 1);
      if (s < bs) { bs = s; best = c; }
    }
    return best;
  }

  // a vine within the forelegs' close reach, to catch in flight
  findCatch() {
    const B = bodyFrame(this), sh = W(this, B, 30, 20);
    // a vine hangs below where it is tied: from above that, it is not yours to catch (falling
    // past a branch you caught its top, and swung from a rope that hung beneath you)
    const skip = ch => ch.kind !== 'vine' || ch.noGrab || (this.leftCh && ch === this.leftCh && this.leftT > 0) || this.pos.y < ch.plant.nodes[ch.nodes[0]].y + 20;
    return closest(this.world.plants, sh.x, sh.y, TUNE.catchReach, { skip });
  }

  strike(b) {
    this.strikeT = 0.11; this.strikeAt = { x: b.x, y: b.y };
    this.kill(b, false);
  }

  /* ================================================================ ground */
  groundUpdate(dt, inp) {
    const st = inp.stick;
    let f = frame(this.surf);
    this.sf = f;
    if (this.orbit) { this.orbitUpdate(dt, f, inp); return; }
    const mag = hypot(st.x, st.y);
    const mx = mag > 0 ? st.x / mag : 0, my = mag > 0 ? st.y / mag : 0;

    // ---- which way along the surface the stick means. Once a direction is taken it is
    // HELD while the stick stays put, so walking round a curve, up a stem you walked
    // into, or round a leaf tip does not stall when the surface turns under you.
    // A stick that is mostly INTO (or away from) the surface is rocking, not walking,
    // even on a slope: pumping a tilted leaf with "down" must not walk you off its tip.
    let want = 0;
    const intoN = mag > 0.25 ? -(mx * f.nx + my * f.ny) : 0;
    if (mag > 0.25) {
      // down on something you stand on is a crouch, however the top tips under you, and
      // whatever the stick meant a moment ago: a pad rocked by your landing read down as a
      // walk, and down then walked you off its rim into the water
      const crouching = f.ny < -0.4 && my > 0.8;
      if (crouching) this.held = null;
      if (this.held && mx * this.held.mx + my * this.held.my > 0.5) want = this.held.dir * mag;
      else {
        const proj = mx * f.tx + my * f.ty;
        // once rocking, keep rocking while the stick stays roughly into/away: the leaf
        // tilts under you as you pump it, and that must not turn into a walk
        const rocking = abs(this.rock) > 0.25;
        const walk = !crouching && abs(proj) > 0.32 && (rocking ? abs(intoN) < 0.45 : abs(proj) * 1.4 > abs(intoN));
        if (walk) { const dir = sign(proj); this.held = { mx, my, dir }; want = dir * mag; }
        else this.held = null;
      }
    } else this.held = null;

    // the pace from how far the stick is pushed, past the point it starts to mean walking
    if (want !== 0) {
      const u = max(0, min(1, (abs(want) - 0.25) / 0.7));
      want = sign(want) * (TUNE.walkCreep + (1 - TUNE.walkCreep) * u ** TUNE.walkCurve);
    }

    // ---- a cliff face ahead: stop with your nose short of the rock, not your middle at it
    const wa = this.surf.ch.wallAt;
    if (want !== 0 && wa && wa[want > 0 ? 1 : 0] && distToEnd(this.surf, want > 0 ? 1 : -1) < TUNE.wallStand) want = 0;
    // landed closer than that: step back off the rock
    if (wa) for (const d of [1, -1]) if (wa[d > 0 ? 1 : 0]) { const e = distToEnd(this.surf, d); if (e < TUNE.wallStand - 4) advance(this.surf, -d * min(TUNE.wallStand - e, 160 * dt)); }

    // ---- an end of the surface blocks that way (see surfaceEnd)
    let blocked = false;
    if (this.blockDir) {
      if (want !== 0 && sign(want) === this.blockDir) {
        blocked = true;
        if (this.surf.ch.kind === 'ground' && this.surf.ch.wallAt && this.surf.ch.wallAt[this.blockDir > 0 ? 1 : 0]) {
          // a cliff face: there is nowhere to step off to
        } else if (this.surf.ch.kind === 'ground') {
          this.edgeT += dt;
          if (this.edgeT > 0.28) { this.blockDir = 0; this.leaveSurface(); this.coyote = TUNE.coyote; return; }
        } else {
          // round the tip only on purpose: the stick held "round" for a moment
          // "round" is toward the far side; on a tip bent steeply, plain down (on top)
          // or up (underneath) still means it
          const around = !this.surf.ch.oneSided && (-(st.x * f.nx + st.y * f.ny) / (mag || 1) > 0.3 || (f.ny < -0.2 && st.y > 0.5) || (f.ny > 0.2 && st.y < -0.5));
          this.wrapT = around ? (this.wrapT || 0) + dt : 0;
          if (this.wrapT > 0.22) {
            /* Going round the tip is a move, not a cut: the body orbits the end of the
               branch, nose first, over most of half a second, its legs following round.
               Flipping sides in one frame and letting the body spring after it swung it
               through 180 degrees in a tenth of a second. */
            this.wrapT = 0; this.blockDir = 0;
            const f0 = frame(this.surf);
            const th0 = atan2(this.pos.y - f0.cy, this.pos.x - f0.cx);
            const sgn = wrapA(atan2(f0.ty, f0.tx) - th0) > 0 ? 1 : -1;   // over the end, not through the branch
            this.orbit = { t: 0, th0, sgn, a0: this.upA };
            this.surf.side = -this.surf.side;
            if (this.held) this.held.dir = -this.held.dir;
            this.gs = 0;
            this.transferCD = TUNE.wrapTime + 0.1;
            this.emit('wrap');
            f = frame(this.surf); this.sf = f;
            return;
          }
        }
        want = 0;
      } else if (want !== 0) { this.blockDir = 0; this.edgeT = 0; this.wrapT = 0; }
    }
    this.blockDirLast = this.blockDir || this.blockDirLast;

    // ---- rocking: the stick pressed INTO the surface pushes it, pulled AWAY pulls it.
    // Rock it in time with the plant and it swings further each time: pump a leaf like
    // a diving board, or rock a grass blade like a metronome, then jump off the swing.
    const into = mag > 0.3 ? -(mx * f.nx + my * f.ny) : 0;
    const rockT = want === 0 && !blocked && abs(into) > 0.55 ? sign(into) * min(1, (abs(into) - 0.55) / 0.3) * min(1, mag) : 0;
    this.rock += (rockT - this.rock) * min(1, dt * 18);
    this.crouch = max(0, this.rock);
    // holding a crouch loads the jump; you see the plant take it
    if (this.rock > 0.5) this.charge = min(1, this.charge + dt / TUNE.chargeTime);
    else this.charge = max(0, this.charge - dt * 3);
    this.landedT += dt;
    // ---- walk
    // what is underfoot can be ice (it gives little to push or stop on) or a belt (it runs,
    // and you with it): a flag on the chain, or on a piece of ground's points
    const sch = this.surf.ch, ice = sch.ice ?? (sch.poly && sch.poly.ice), belt = (sch.belt ?? (sch.poly && sch.poly.belt)) || 0;
    const target = want * TUNE.walk * (sch.sticky ?? (sch.poly && sch.poly.sticky) ?? 1) + belt;   // (sticky: a fraction of your pace, as on wet silk)
    const acc = (abs(target) > abs(this.gs) && sign(target) === sign(this.gs || target) ? TUNE.walkAccel : TUNE.walkDecel) * (ice ? (ice === true ? 0.1 : ice) : 1);
    this.gs += max(-acc * dt, min(acc * dt, target - this.gs));

    if (abs(this.gs) > 0.5) {
      const end = advance(this.surf, this.gs * dt);
      if (end) this.surfaceEnd(end, st, f, dt);
    }
    if (this.state !== 'ground') return;
    if (this.transferCD <= 0 && abs(this.gs) > 10) this.blockCheck(st);
    if (this.state !== 'ground') return;
    if (this.transferCD <= 0 && mag > 0.5) this.junctionCheck(st, mx, my);
    f = frame(this.surf);
    this.sf = f;

    // ---- facing: forward is the way we are walking
    if (want !== 0) {
      const vx = f.tx * sign(want), vy = f.ty * sign(want);
      const fF = (vx * -f.ny + vy * f.nx) >= 0 ? 1 : -1;
      if (fF !== this.facing) { this.facing = fF; this.emit('turn'); }
    }

    // ---- idle: rock like a leaf in the wind
    if (want === 0 && abs(this.rock) < 0.1) this.idleT += dt; else this.idleT = 0;
    const swayAmt = min(1, max(0, this.idleT - 0.7) * 1.2);
    const tt = this.time;
    const swayT = swayAmt * (3.2 * sin(tt * 5.1) * (0.6 + 0.4 * sin(tt * 0.83)) + 1.2 * sin(tt * 1.9));
    this.sway += (swayT - this.sway) * min(1, dt * 8);

    // ---- the body rides the surface, and the surface carries the animal: its weight
    // rides on the plant's nodes, so the plant sags under it and the two oscillate
    // together as one mass. Rocking adds the legs' push (or pull) along the normal.
    this.landDip *= exp(-dt * 9);
    const ride = SKEL.ride - max(0, this.rock) * 9 + max(0, -this.rock) * 6 - this.landDip;
    const B = { fx0: -f.ny, fy0: f.nx };
    const tx = f.x + f.nx * ride + B.fx0 * this.sway * this.facing;
    const ty = f.y + f.ny * ride + B.fy0 * this.sway * this.facing;
    const ox = this.pos.x, oy = this.pos.y;
    // follow the surface tightly; just after moving onto another surface, ease across
    const ease = this.easeT > 0 ? this.easeT / TUNE.easeTime : 0;
    const k = 1 - exp(-dt * (30 - 22 * ease));
    const px = ox + (f.vx + f.tx * this.gs) * dt, py = oy + (f.vy + f.ty * this.gs) * dt;
    this.pos.x = px + (tx - px) * k; this.pos.y = py + (ty - py) * k;
    this.vel.x = (this.pos.x - ox) / dt; this.vel.y = (this.pos.y - oy) / dt;
    const M = TUNE.M;
    const g = TUNE.g * (this.world.gravity || 1);
    const pushN = this.rock * TUNE.rockPush * M * g;
    const Fx = -f.nx * pushN, Fy = M * g - f.ny * pushN;
    const grips = plantedGrips(this.rig);
    if (!grips.length) grips.push(this.surf);
    for (const g of grips) push(g, Fx / grips.length, Fy / grips.length, M / grips.length);

    // ---- body angle follows the surface. A half-turn (round a leaf tip) goes nose-down.
    const aT = atan2(f.ny, f.nx);
    let da = wrapA(aT - this.upA);
    if (abs(da) > 2.7) da = abs(da) * this.facing;
    this.upA += da * min(1, dt * (13 - 8 * ease));

    // ---- standing in a geyser as it blows: it throws you off your feet and up
    if (this.world.liftLaunch && f.ny < -0.3 && this.world.liftAt(this.pos.x, this.pos.y - 20, this.time) > this.world.liftLaunch) {
      this.leaveSurface(); this.vel.y = -420; this.vel.x += f.vx;
      this.emit('jump', { power: 0 });
      return;
    }

    // ---- rebound: a jump pressed just before landing waits for the plant to come back
    if (this.rebound) {
      this.rebound.t += dt;
      const vsN = f.vx * f.nx + f.vy * f.ny;
      if ((this.rebound.prev > 40 && vsN < this.rebound.prev) || this.rebound.t > 0.16) {
        const e = this.rebound.e;
        this.rebound = null;
        this.jump(f, st, min(TUNE.reboundMax, e * TUNE.reboundGain), true);
        return;
      }
      this.rebound.prev = vsN;
    }

    // ---- jump. Pressed just AFTER touching down on a plant still counts as a rebound.
    if (inp.consume('jump', TUNE.jumpBuffer)) {
      const late = this.landedT < TUNE.reboundLate && this.landImpact > 250 && !this.surf.ch.plant.static && !this.surf.ch.plant.drive;
      const bonus = late ? min(TUNE.reboundMax, this.landImpact * TUNE.reboundGain) : 0;
      this.jump(f, st, bonus, late);
      return;
    }
  }

  orbitUpdate(dt, f, inp) {
    const o = this.orbit;
    o.t += dt;
    const s = min(1, o.t / TUNE.wrapTime), e = s * s * (3 - 2 * s);
    const th = o.th0 + o.sgn * PI * e;
    const R = f.r + SKEL.ride;
    const ox = this.pos.x, oy = this.pos.y;
    this.pos.x = f.cx + cos(th) * R; this.pos.y = f.cy + sin(th) * R;
    this.vel.x = (this.pos.x - ox) / dt; this.vel.y = (this.pos.y - oy) / dt;
    // the body turns with its orbit, from wherever it was facing when it began
    this.upA = th + wrapA(o.a0 - o.th0) * (1 - e);
    const M = TUNE.M;
    push(this.surf, 0, M * TUNE.g * (this.world.gravity || 1), M);
    if (s >= 1) { this.orbit = null; catchFeet(this.rig, this, this.world); return; }
    if (inp.consume('jump', TUNE.jumpBuffer)) { this.orbit = null; this.jump(f, inp.stick, 0, false); }
  }

  // Walked off the end of what it was on.
  surfaceEnd(end, st, f, dt) {
    const ch = this.surf.ch;
    // An end you are not allowed past (an edge of the ground, a leaf tip) BLOCKS that
    // direction, rather than stopping you and letting you walk into it again next frame,
    // which stuttered. Pushing on into the block is handled in groundUpdate: hold it at
    // a ground edge and you step off; hold "round" at a tip and you go round.
    const atTip = end === 'tip';
    if (ch.kind === 'ground' || atTip) {
      this.blockDir = atTip ? 1 : -1;
      this.gs = 0;
      advance(this.surf, atTip ? -1.5 : 1.5);
      return;
    }
    // the base: a chain sharing its root with another (the two halves of a lily pad)
    // walks straight on onto it, away from the root
    if (!ch.parent) {
      const root = ch.nodes[0];
      const sib = ch.plant.chains.find(c => c !== ch && !c.decor && c.kind === ch.kind && c.nodes[0] === root);
      if (sib) {
        const g = { ch: sib, k: 0, t: 0.02, side: 1 };
        const f0 = frame(g);
        const bx = this.pos.x - f0.cx, by = this.pos.y - f0.cy;
        g.side = (bx * -f0.ty + by * f0.tx) >= 0 ? 1 : -1;
        this.setSurface(g, 1, st);
        this.easeT = 0;           // the same surface, carried on: nothing to ease
        return;
      }
    }
    // the base of one arm of a straight spar (a yard, a crow's nest's floor: two branches
    // from one node, opposite ways): straight on onto the other arm, as over a lily pad's
    // halves, not down onto the mast between them
    if (ch.parent) {
      const P = ch.plant.nodes, root = ch.nodes[0], dir = c => { const a = P[c.nodes[0]], b = P[c.nodes[1]], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return [(b.x - a.x) / l, (b.y - a.y) / l]; };
      const d0 = dir(ch);
      const sib = ch.plant.chains.find(c => c !== ch && !c.decor && c.kind === ch.kind && c.parent === ch.parent && c.nodes[0] === root && (() => { const d1 = dir(c); return d0[0] * d1[0] + d0[1] * d1[1] < -0.8; })());
      if (sib) {
        // the same side of it as you were on this one: up stays up
        const g = { ch: sib, k: 0, t: 0.02, side: 1 };
        const f0 = frame(g);
        if (f0.nx * f.nx + f0.ny * f.ny < 0) g.side = -1;
        this.setSurface(g, 1, st);
        this.easeT = 0;
        return;
      }
    }
    // the base: onto whatever this grows from
    if (ch.parent) {
      const par = ch.parent;
      const k = min(ch.hostK, par.nodes.length - 2);
      const t = ch.hostK > par.nodes.length - 2 ? 1 : 0;
      const g = { ch: par, k, t, side: 1 };
      this.landOnto(g, st, true);
      return;
    }
    // a stem's root: down onto the ground beside it
    const c = closest(this.world.plants, f.x, f.y + 6, 40, { skip: c2 => c2.kind !== 'ground' });
    if (c) {
      const g = { ch: c.ch, k: c.k, t: c.t, side: c.side };
      const gf = frame(g);
      // walk away from the stem: along the ground in the direction the body's back faced
      const dir = (gf.tx * f.nx + gf.ty * f.ny) >= 0 ? 1 : -1;
      this.setSurface(g, dir, st);
    } else { this.gs = 0; advance(this.surf, 4); }
  }

  /* The ground is solid to the body too. On a plant whose surface under you has come down
     onto the ground (a branch bent to the soil, a frond resting on the sand), you step off
     it onto the ground, as you do at a stem's root: before, a bush bent down under you took
     you into the sand. */
  soilCheck(st) {
    const pl = this.surf && this.surf.ch.plant;
    if (!pl || pl.static || pl.drive || this.transferCD > 0 || this.orbit) return;
    const f = this.sf || frame(this.surf);
    if (f.ny > -0.2) return;                      // only what you stand on, not a stem's side
    const c = closest(this.world.plants, f.x, f.y + 3, 6, { skip: ch => ch.kind !== 'ground' || ch.slick });
    if (!c) return;
    const g = { ch: c.ch, k: c.k, t: c.t, side: c.side }, gf = frame(g);
    if (gf.ny > -0.5) return;                     // a floor to step onto
    const dir = this.gs ? sign(this.gs) * sign(gf.tx * f.tx + gf.ty * f.ty || 1) : (this.facing || 1);
    this.setSurface(g, dir, st);
  }

  // Put the body on a new surface, choosing the side that faces it and a direction.
  landOnto(g, st, keepDir) {
    const f0 = frame(g);
    const bx = this.pos.x - f0.cx, by = this.pos.y - f0.cy;
    const n1x = -f0.ty, n1y = f0.tx;   // left normal of the raw tangent
    g.side = (bx * n1x + by * n1y) >= 0 ? 1 : -1;
    if (g.ch.oneSided) g.side = g.ch.oneSided;
    const f = frame(g);
    // the direction most like the stick, or the way we were heading
    const mag = hypot(st.x, st.y);
    let vx = st.x, vy = st.y;
    if (mag < 0.3) { const B = bodyFrame(this); vx = B.fx0 * this.facing; vy = B.fy0 * this.facing; }
    let dir = (vx * f.tx + vy * f.ty) >= 0 ? 1 : -1;
    // don't go back through the thing we were on
    if (keepDir && this.sf) {
      const away = (f.tx * this.sf.nx + f.ty * this.sf.ny);
      if (abs(away) > 0.3 && mag < 0.3) dir = away > 0 ? 1 : -1;
    }
    this.setSurface(g, dir, st);
  }

  setSurface(g, dir, st) {
    this.surf = { ch: g.ch, k: g.k, t: g.t, side: g.side };
    const f = frame(this.surf);
    this.sf = f;
    this.gs = dir * max(abs(this.gs), 60);
    const mag = hypot(st.x, st.y);
    this.held = mag > 0.25 ? { mx: st.x / mag, my: st.y / mag, dir } : null;
    const vx = f.tx * dir, vy = f.ty * dir;
    this.facing = (vx * -f.ny + vy * f.nx) >= 0 ? 1 : -1;
    this.transferCD = 0.22;
    this.edgeT = 0; this.blockDir = 0;
    this.easeT = TUNE.easeTime;
    this.emit('transfer');
  }

  // Walking INTO a stem climbs it.
  // Pushing UP at a stem you walk into climbs it. Just walking, you pass in front of it:
  // every stem on the meadow floor was a wall you had to climb up and over to go right.
  blockCheck(st) {
    const f = this.sf, dir = sign(this.gs);
    if (st.x * f.nx + st.y * f.ny < 0.35) return;
    const qx = f.x + f.tx * dir * (12 + abs(this.gs) * 0.02) + f.nx * SKEL.ride * 0.8;
    const qy = f.y + f.ty * dir * (12 + abs(this.gs) * 0.02) + f.ny * SKEL.ride * 0.8;
    const me = this.surf.ch.plant;
    const c = closest(this.world.plants, qx, qy, 5, { skip: ch => ch.plant === me });
    if (!c) return;
    const g = { ch: c.ch, k: c.k, t: c.t, side: c.side };
    const cf = frame(g);
    if (abs(cf.tx * f.tx + cf.ty * f.ty) > 0.85) return;     // running alongside, not across
    // climb "up" from where we were: away from the surface we are leaving
    let d2 = (cf.tx * f.nx + cf.ty * f.ny) >= 0 ? 1 : -1;
    // the side of the new surface facing us
    const bx = this.pos.x - cf.cx, by = this.pos.y - cf.cy;
    g.side = (bx * -cf.ty + by * cf.tx) >= 0 ? 1 : -1;
    if (g.ch.oneSided) g.side = g.ch.oneSided;
    this.setSurface(g, d2, st);
  }

  // A branch, a leaf, a neighbour's stem right here, and the stick points along it.
  junctionCheck(st, mx, my) {
    const f = this.sf;
    const cur = this.surf.ch;
    const near = [];
    const P = this.world.plants;
    // gather the nearest point on each other chain close to where we stand
    const skip = ch => ch === cur || ch.kind === 'ground' && cur.kind === 'ground';
    let c = closest(P, f.x, f.y, 9, { skip });
    if (c) near.push(c);
    // and just ahead, where a branch leaves the stem we are walking up
    const dir = sign(this.gs) || 1;
    const c2 = closest(P, f.x + f.tx * dir * 10, f.y + f.ty * dir * 10, 9, { skip });
    if (c2 && (!c || c2.ch !== c.ch)) near.push(c2);
    const curAlign = abs(this.gs) > 10 ? (mx * f.tx + my * f.ty) * sign(this.gs) : abs(mx * f.tx + my * f.ty);
    // a thin stem is a cylinder: the legs step round it, so a branch on the far side is
    // as reachable as one on this side
    const thin = f.r < 14;
    let best = null, bestA = curAlign + 0.3, bestDir = 0;
    for (const n of near) {
      const g = { ch: n.ch, k: n.k, t: n.t, side: n.side };
      const nf = frame(g);
      for (const d of [1, -1]) {
        const vx = nf.tx * d, vy = nf.ty * d;
        if (!thin && vx * f.nx + vy * f.ny < -0.2) continue;   // that way is through the trunk we are on
        // and there has to be somewhere to go that way
        if (distToEnd(g, d) < 14) continue;
        const a = mx * vx + my * vy;
        if (a > bestA) { bestA = a; best = g; bestDir = d; }
      }
    }
    if (!best) return;
    const bf = frame(best);
    const bx = this.pos.x - bf.cx, by = this.pos.y - bf.cy;
    best.side = (bx * -bf.ty + by * bf.tx) >= 0 ? 1 : -1;
    if (best.ch.oneSided) best.side = best.ch.oneSided;
    this.setSurface(best, bestDir, st);
  }

  // The velocity a jump off surface frame f would leave with: used by jump(), and by the
  // camera to show where a jump being charged will take you.
  jumpVelocity(f, st, bonus) {
    if (TUNE.jumpModel === 'formula') return this.jumpFormula(f, st, bonus);
    // Hanging under a branch with the stick held up into it: up THROUGH it, the way the
    // stick points. A flexible plant only, never rock or an animal's back; jump() then
    // lets the branch's undersides by for a moment (passT), so you come out above it.
    const stMag = hypot(st.x, st.y), pl = this.surf && this.surf.ch.plant;
    if (TUNE.aimJump > 0 && f.ny > 0.3 && stMag > 0.3 && -(st.x * f.nx + st.y * f.ny) / stMag > 0.6 && pl && !pl.static && !pl.drive) {
      const jx = st.x / stMag, jy = st.y / stMag;
      const flexT = this.charge * TUNE.chargePlant * TUNE.jump;
      const sp = (TUNE.jump + bonus + flexT) * TUNE.throughPush;
      return { vx: jx * sp + f.vx, vy: jy * sp + f.vy, jx, jy, sp, spring: 0, charged: flexT, vsN: f.vx * jx + f.vy * jy, through: true };
    }
    let sx = st.x, sy = st.y;
    const sin_ = sx * f.nx + sy * f.ny;
    if (sin_ < 0) { sx -= f.nx * sin_; sy -= f.ny * sin_; }   // pressing into it is pumping, not aiming
    const mag = hypot(sx, sy);
    let jx = f.nx, jy = f.ny;
    // off anything facing up, mostly UP: a leaf rocking under you tilts its normal a
    // long way, and following it slavishly threw pumped jumps sideways
    if (f.ny < -0.2) { jx *= 0.55; jy = jy * 0.55 - 0.8; }
    // off a wall, still up a little; off a ceiling, a push down and away
    else if (f.ny < 0.6) jy -= 0.5;
    if (mag > 0.2) { jx += sx * 0.8; jy += sy * 0.55; }
    const l = hypot(jx, jy) || 1; jx /= l; jy /= l;
    // From under a leaf or a branch, the jump goes where the stick points (`aimJump`):
    // hanging upside down, the stick says where to go, not the leaf. The surface resists
    // what points into it: that part of the aim is lost, so you skim off along it with
    // less push, never through it. Off anything facing up or sideways it is as it was:
    // aimed off a wall, a jump away went flat and lost the lift that wall-jumps need.
    let resist = 1;
    const aim = TUNE.aimJump;
    if (aim > 0 && mag > 0.2 && f.ny > 0.3) {
      const into = max(0, -sin_) / hypot(st.x, st.y);   // how much of the stick pointed into it
      let ax = sx / mag, ay = sy / mag;
      const out = ax * f.nx + ay * f.ny;
      if (out < 0.25) { ax += f.nx * (0.25 - out); ay += f.ny * (0.25 - out); const al = hypot(ax, ay); ax /= al; ay /= al; }
      jx += (ax - jx) * aim; jy += (ay - jy) * aim;
      const l2 = hypot(jx, jy) || 1; jx /= l2; jy /= l2;
      resist = 1 - aim * (0.25 * (1 - max(0, out)) + 0.3 * into);
    }
    // A bent plant is stored energy and it goes into the jump: a leaf pressed down by
    // your weight, a landing or a pump throws you further than the ground does.
    const stored = max(0, -deflection(this.surf));
    const spring = min(TUNE.springMax, stored * TUNE.springGain);
    const flex = !this.surf.ch.plant.static && !this.surf.ch.plant.drive;
    const charged = this.charge * (flex ? TUNE.chargePlant : TUNE.chargeGround) * TUNE.jump;
    const sp = (TUNE.jump + bonus + spring + charged) * resist;
    // the plant's own motion is added too: time it to the plant's return and you get both
    const vsx = f.vx, vsy = f.vy;
    const vsN = vsx * jx + vsy * jy;
    return { vx: jx * sp + vsx + f.tx * this.gs * 0.5, vy: jy * sp + vsy + f.ty * this.gs * 0.5, jx, jy, sp, spring, charged, vsN };
  }

  /* The jump as one formula, the same off every surface: tops, walls, undersides. Its
     weights slide smoothly with how much the surface is a top, a wall or an underside:
     off a top you leap up, under a leaf you go where the stick points.
       direction  the stick, damped sideways and more so up and down (it leans a jump,
                  it does not flatten it), and stronger the more the surface faces down;
                  plus a push straight off the surface, less off a top; plus lift by how
                  much it faces up, a little off a wall, none off an underside
       into it    a flexible plant you aim into, you go THROUGH: no push off it, and its
                  stiffness costs push (a leaf or blade is free, a thick stem costs most
                  of it). Rock, an animal's back, or a top you stand on (down there is the
                  charge) you cannot, and only the part of the aim along it counts
       push       full while you push off it, down to 3/4 aiming along it
       spring     a bent plant springs back outward: with it, its stored energy adds;
                  through it, against it, takes some away. The plant's own motion is
                  added as a vector, so a jump with its swing gains and against it loses
     The stick always decides where; the plant only changes how hard. */
  jumpFormula(f, st, bonus) {
    const pl = this.surf.ch.plant, flex = !pl.static && !pl.drive;
    // how much it is a top and how much an underside, smoothly with the way it faces
    const up = max(0, -f.ny), down = max(0, f.ny);
    const mag = hypot(st.x, st.y);
    let sx = st.x, sy = st.y;
    const an = mag > 0.25 ? (sx * f.nx + sy * f.ny) / mag : 0;   // +1 off it, 0 along, -1 into it
    const through = an < -0.6 && flex && up < 0.3;
    // what of the aim points into something you cannot go through is lost
    if (!through) { const into = sx * f.nx + sy * f.ny; if (into < 0) { sx -= f.nx * into; sy -= f.ny * into; } }
    const w = 1 + 1.5 * down;                          // the stick, stronger hanging under
    const aimed = hypot(sx, sy) > 0.2;
    const pushOff = through ? 0 : 1 - 0.45 * up - (aimed ? 0.6 * down : 0);
    const lift = 0.8 * up + 0.5 * (1 - up - down);
    let jx = (aimed ? sx * 0.8 * w : 0) + f.nx * pushOff;
    let jy = (aimed ? sy * 0.55 * w : 0) + f.ny * pushOff - lift;
    if (through) { jx = sx / mag * 0.8 * w; jy = sy / mag * 0.8 * w - lift; }
    const l = hypot(jx, jy) || 1; jx /= l; jy /= l;
    const dn = jx * f.nx + jy * f.ny;
    const charged = this.charge * (flex ? TUNE.chargePlant : TUNE.chargeGround) * TUNE.jump;
    const stored = max(0, -deflection(this.surf));
    const spring = min(TUNE.springMax, stored * TUNE.springGain) * (dn >= 0 ? min(1, dn / 0.5) : max(-0.5, dn));
    let sp;
    if (through) {
      // a leaf or a blade parts; a stem resists by how thick it is
      const ch = this.surf.ch, k = min(ch.nodes.length - 1, this.surf.k);
      const r = ch.kind === 'stem' ? pl.nodes[ch.nodes[k]].r || 5 : 0;
      const give = max(0.35, min(1, 1.1 - r * 0.045));
      sp = (TUNE.jump + bonus + charged) * TUNE.throughPush * give + spring;
    } else sp = (TUNE.jump + bonus + charged) * (0.75 + 0.25 * min(1, max(0, dn) / 0.5)) + spring;
    sp = max(TUNE.jump * 0.3, sp);
    const vsN = f.vx * jx + f.vy * jy;
    return { vx: jx * sp + f.vx + f.tx * this.gs * 0.5, vy: jy * sp + f.vy + f.ty * this.gs * 0.5, jx, jy, sp, spring, charged, vsN, through };
  }

  jump(f, st, bonus, rebound) {
    const J = this.jumpVelocity(f, st, bonus);
    const { jx, jy, sp, spring, charged, vsN } = J;
    this.charge = 0;
    this.vel.x = J.vx; this.vel.y = J.vy;
    // the push goes back into the plant
    const grips = plantedGrips(this.rig);
    if (!grips.length) grips.push(this.surf);
    const imp = TUNE.M * sp * 0.45;
    for (const g of grips) kick(g, -jx * imp / grips.length, -jy * imp / grips.length, TUNE.M);
    const big = rebound || vsN + spring + charged > 220;
    this.emit(big ? 'rebound' : 'jump', { power: vsN + bonus + spring });
    if (J.through) { this.passCh = this.surf.ch; this.passT = TUNE.passTime; }
    else this.passT = 0;
    this.leaveSurface();
    this.pushOff = 0.07;
    this.jumpHold = true;
  }

  /* Where the current flight comes down, or, while a jump is being charged, where that jump
     would: the arc run forward against the world, with the stick and the wings as they are
     held now. For the camera, so a big move shows where it lands. Returns the apex and the
     landing ({x, y}, and whether it is a hazard), or null when there is nothing to show. */
  predictArc(inp, maxT = 3.2) {
    let x = this.pos.x, y = this.pos.y, vx, vy;
    if (this.state === 'air' || this.state === 'lunge') { vx = this.vel.x; vy = this.vel.y; }
    else if (this.state === 'ground' && this.charge > 0.25 && this.sf) { const J = this.jumpVelocity(this.sf, { x: inp.stick.x, y: 0 }, 0); vx = J.vx; vy = J.vy; }
    else return null;
    const g = TUNE.g * (this.world.gravity || 1), h = 1 / 30, st = inp.stick;
    // what you are leaving is passed through only as long as the flight itself ignores it
    const skip = this.state === 'ground' && this.surf ? this.surf.ch : this.leftCh;
    const skipT = this.state === 'ground' ? 0.15 : max(0, this.leftT);
    let apex = { x, y }, glideT = this.glideT, t = 0;
    // the extra height of jump held through the rise: a charged jump is taken to be held
    let holdT = this.state === 'ground' ? TUNE.jumpHoldMax : this.jumpHold && inp.jump ? max(0, TUNE.jumpHoldMax - this.airT) : 0;
    for (; t < maxT; t += h) {
      // rising air, as airUpdate rides it
      const lift = this.world.liftAt ? this.world.liftAt(x, y, this.time + t) : 0;
      // a glide only once one is plain: already gliding, or jump held past the jump itself
      const glide = inp.jump && (this.flutter || this.airT > TUNE.jumpHoldMax) && (vy > -60 || lift > 0) && glideT > 0 && this.state !== 'ground';
      if (lift > TUNE.soarLift) glideT = min(TUNE.glideTime, glideT + h * TUNE.soarRest);
      if (holdT > 0 && vy < 0) { holdT -= h; vy += g * TUNE.jumpHoldG * h; }
      else if (glide) {
        glideT -= lift < TUNE.soarLift ? h : 0; vy += g * TUNE.glideG * h;
        // the wings catch a fast fall and swoop it forward, as airUpdate does
        if (vy > TUNE.glideFall) {
          const shed = (vy - TUNE.glideFall) * min(1, h * 6), dir = abs(st.x) > 0.2 ? sign(st.x) : sign(vx) || this.facing;
          vy -= shed;
          if (sign(vx) !== dir || abs(vx) < TUNE.glideSpeed * 1.5) vx += dir * shed * TUNE.glideLift;
        }
      }
      else vy += g * h;
      if (lift > 0 && (glide || this.world.liftCarries)) {
        if (!glide) vy -= g * h * min(1, lift / 1200);
        const vup = min(this.world.liftRise || TUNE.liftRise, lift * TUNE.liftGlide);
        vy += ((glide ? TUNE.liftSink : 140) - vup - vy) * min(1, h * TUNE.liftGrip);
      }
      const aMax = glide ? TUNE.glideSpeed : TUNE.airMax;
      if (abs(st.x) > 0.15 && !(sign(st.x) === sign(vx) && abs(vx) > aMax)) vx += st.x * TUNE.airAccel * h;
      vx *= 1 - 0.08 * h; vy = min(vy, TUNE.term);
      // in small enough pieces that a fast fall cannot step through a thin ground line
      const n = max(1, Math.ceil(hypot(vx, vy) * h / 14));
      for (let k = 0; k < n; k++) {
        x += vx * h / n; y += vy * h / n;
        if (y < apex.y) apex = { x, y };
        const wy = this.world.waterAt(x);
        if (wy !== null && y > wy) return { apex, land: { x, y: wy }, hazard: true, t };
        if (y > this.world.killY) return { apex, land: { x, y }, hazard: true, t };
        const c = closest(this.world.plants, x, y, TUNE.bodyR + 8, { skip: ch => ch === skip && t < skipT });
        if (c) {
          const f = frame(c);
          if (this.passT > t && c.ch === this.passCh && f.ny > -0.3) continue;
          if (vx * f.nx + vy * f.ny < 0) return { apex, land: { x: c.x, y: c.y }, hazard: false, t };
        }
      }
    }
    return { apex, land: { x, y }, hazard: false, t, open: true };
  }

  leaveSurface() {
    this.leftCh = this.surf ? this.surf.ch : null;
    this.leftT = 0.17;
    this.surf = null;
    this.state = 'air';
    this.airT = 0;
    this.crouch = 0; this.rock = 0; this.orbit = null;
    this.rebound = null;
  }

  /* ================================================================ air */
  airUpdate(dt, inp) {
    const st = inp.stick;
    this.airT += dt;
    if (!inp.jump) this.jumpHold = false;
    if (this.airT > TUNE.jumpHoldMax) this.jumpHold = false;
    let gm = 1;
    if (this.vel.y < 0 && this.jumpHold) gm = TUNE.jumpHoldG;
    // glide: jump held past the top of the jump
    // rising air, where the level has it: wings spread ride it, and in strong lift soar
    const lift = this.world.liftAt ? this.world.liftAt(this.pos.x, this.pos.y, this.time) : 0;
    this.lift = lift;
    // in the heat the wings rest: what a cool gap took comes back
    if (lift > TUNE.soarLift) this.glideT = min(TUNE.glideTime, this.glideT + dt * TUNE.soarRest);
    const glide = inp.jump && !this.jumpHold && (this.vel.y > -60 || lift > 0) && this.glideT > 0;
    if (glide && !this.flutter) this.emit('glide');
    this.flutter = glide;
    if (glide) {
      if (lift < TUNE.soarLift) this.glideT -= dt;
      gm = TUNE.glideG;
      // a fast fall is caught by the wings and swooped forward
      if (this.vel.y > TUNE.glideFall) {
        const shed = (this.vel.y - TUNE.glideFall) * min(1, dt * 6);
        this.vel.y -= shed;
        const dir = abs(st.x) > 0.2 ? sign(st.x) : this.worldFacing();
        if (sign(this.vel.x) !== dir || abs(this.vel.x) < TUNE.glideSpeed * 1.5) this.vel.x += dir * shed * TUNE.glideLift;
      }
    }
    this.vel.y += TUNE.g * (this.world.gravity || 1) * gm * dt;
    if (lift > 0) {
      // A geyser carries anything in it, wings out or not (liftCarries); the heat over lava
      // only lifts wings spread.
      const rise = this.world.liftRise || TUNE.liftRise;
      if (glide || this.world.liftCarries) {
        // the air bears your weight as it rises, then carries you at its own pace
        if (!glide) this.vel.y -= TUNE.g * (this.world.gravity || 1) * gm * dt * min(1, lift / 1200);
        const vup = min(rise, lift * TUNE.liftGlide);
        this.vel.y += ((glide ? TUNE.liftSink : 140) - vup - this.vel.y) * min(1, dt * TUNE.liftGrip);
      } else if (this.vel.y > -rise) this.vel.y = max(-rise, this.vel.y - lift * TUNE.liftAir * dt);
    }
    // the level's wind: a little on the folded body, a lot on spread wings
    this.windDrag(dt, glide ? TUNE.windWings : TUNE.windBody);
    // Steer. Pushing against your motion turns you round briskly at ordinary jump
    // speeds; at the speeds kills and swings build, momentum resists, so a chain is not
    // thrown away by a twitch. Gliding steers better and further.
    const sx = st.x, aMax = glide ? TUNE.glideSpeed : TUNE.airMax;
    if (abs(sx) > 0.15) {
      const against = this.vel.x !== 0 && sign(sx) !== sign(this.vel.x);
      const a = against ? (abs(this.vel.x) > aMax * 1.2 ? TUNE.airBrakeFast : TUNE.airBrake) : TUNE.airAccel * (glide ? 1.2 : 1);
      if (!(!against && abs(this.vel.x) > aMax)) this.vel.x += sx * a * dt;
    }
    this.vel.x *= 1 - 0.08 * dt;
    this.vel.y = min(this.vel.y, TUNE.term);

    // coyote: a jump just after walking off an edge
    if (this.coyote > 0 && inp.consume('jump', TUNE.jumpBuffer)) {
      this.vel.y = -TUNE.jump; this.jumpHold = true; this.airT = 0; this.coyote = 0;
      this.emit('jump', { power: 0 });
    }

    // facing: the way the stick says, the moment it says it; otherwise the way it flies
    const wantF = abs(st.x) > 0.3 ? sign(st.x) : abs(this.vel.x) > 60 ? sign(this.vel.x) : 0;
    if (wantF) {
      const B = bodyFrame(this);
      const wf = wantF;
      const fF = (B.fx0 * wf) >= 0 ? 1 : -1;
      if (abs(B.fx0) > 0.3 && fF !== this.facing) this.facing = fF;
    }
    const wf = this.worldFacing();
    const pitch = max(-0.5, min(0.65, this.vel.y / 1300));
    const aT = -PI / 2 + wf * pitch;
    this.upA += wrapA(aT - this.upA) * min(1, dt * 6);

    this.moveAndCollide(dt, inp);
  }

  // Moving air drags the body toward its own speed (horizontal: the wind blows along).
  windDrag(dt, k) {
    if (!this.world.windAir) return;
    this.vel.x += (this.world.windAir(this.pos.x, this.time, this.pos.y, this) - this.vel.x) * min(1, k * dt);
  }

  worldFacing() {
    const B = bodyFrame(this);
    const v = B.fx0 * this.facing;
    return v >= 0 ? 1 : -1;
  }

  moveAndCollide(dt, inp) {
    const x0 = this.pos.x, y0 = this.pos.y;
    const x1 = x0 + this.vel.x * dt, y1 = y0 + this.vel.y * dt;
    const n = max(1, Math.ceil(hypot(x1 - x0, y1 - y0) / 7));
    const P = this.world.plants;
    for (let i = 1; i <= n; i++) {
      const px = x0 + (x1 - x0) * i / n, py = y0 + (y1 - y0) * i / n;
      // a cliff face is felt further off than a plant: the head reaches it before the body
      const wc = closest(P, px, py, TUNE.wallStand * 0.7, { skip: ch => !ch.slick });
      if (wc) {
        const g = { ch: wc.ch, k: wc.k, t: wc.t, side: wc.side }, f = frame(g);
        const rel = this.vel.x * f.nx + this.vel.y * f.ny;
        if (rel < 0 && f.ny > -0.5) { this.pos.x = px; this.pos.y = py; this.land(g, f, rel, inp); return; }
      }
      const c = closest(P, px, py, TUNE.bodyR, { skip: ch => ch === this.leftCh });
      if (!c) continue;
      const g = { ch: c.ch, k: c.k, t: c.t, side: c.side };
      const f = frame(g);
      // going through the vine or branch you jumped from: for a moment its undersides and
      // sides let you by, and its top still catches you, so you can come down on it. That
      // one only: every plant's for that moment let you sail through the next vine along,
      // and the vines of one bough are one plant, so not the plant's either.
      if (this.passT > 0 && c.ch === this.passCh && f.ny > -0.3) continue;
      const rel = (this.vel.x - f.vx) * f.nx + (this.vel.y - f.vy) * f.ny;
      if (rel > 90) continue;                     // moving away from it
      // foliage parts for an animal jumping up through it from below
      if (f.ny > 0.45 && this.vel.y < -120 && c.ch.kind !== 'ground') {
        kick(g, this.vel.x * TUNE.M * 0.15, this.vel.y * TUNE.M * 0.15, TUNE.M);
        continue;
      }
      this.pos.x = px; this.pos.y = py;
      this.land(g, f, rel, inp);
      return;
    }
    this.pos.x = x1; this.pos.y = y1;
    // what the legs reach for
    const ahead = closest(P, this.pos.x + this.vel.x * 0.1, this.pos.y + this.vel.y * 0.1, 70, { skip: ch => ch === this.leftCh });
    this.nearSurf = ahead;
  }

  land(g, f, rel, inp) {
    // a bounce cap (a puffball, a jelly-topped stalk) throws you back up, whatever you do
    if (g.ch.bounce && f.ny < -0.35 && rel < -140) { this.bounceOff(g, f, rel, inp); return; }
    // a slick cliff: nothing to hold on to, you glance off it and fall
    // Ignoring the face for a moment after glancing off it, as a plant left behind is
    // ignored, let a mantis still steering into it pass straight through the rock.
    if (g.ch.slick && f.ny > -0.5) {
      const vn = (this.vel.x - f.vx) * f.nx + (this.vel.y - f.vy) * f.ny;
      if (vn < 60) { this.vel.x += f.nx * (60 - vn); this.vel.y += f.ny * (60 - vn); }
      this.vel.y = max(this.vel.y, 0);
      this.pos.x = f.x + f.nx * (TUNE.wallStand * 0.75); this.pos.y = f.y + f.ny * (TUNE.wallStand * 0.75);
      if (-rel > 300) this.emit('land', { power: -rel * 0.5, plant: false });
      return;
    }
    // an inelastic collision with the plant, along the normal: it takes its share
    const dv = collide(g, TUNE.M, this.vel.x, this.vel.y, -f.nx, -f.ny);
    this.vel.x += -f.nx * dv; this.vel.y += -f.ny * dv;
    const impact = -rel;
    const vt = (this.vel.x - f.vx) * f.tx + (this.vel.y - f.vy) * f.ty;
    this.surf = { ch: g.ch, k: g.k, t: g.t, side: g.side };
    this.sf = f;
    this.state = 'ground';
    this.gs = max(-TUNE.walk, min(TUNE.walk, vt * 0.35));
    this.landDip = min(10, max(0, impact) * 0.009);
    // facing: keep looking the way we were going; caught on something steep, look up
    // it, unless sliding down it fast
    let wf = abs(vt) > 80 ? sign(vt) : 0;
    if (abs(f.ny) < 0.5 && !(abs(vt) > 400 && f.ty * sign(vt) > 0)) wf = f.ty < 0 ? 1 : -1;
    let vx, vy;
    if (wf) { vx = f.tx * wf; vy = f.ty * wf; }
    else { const B = bodyFrame(this); vx = B.fx0 * this.facing; vy = B.fy0 * this.facing; }
    this.facing = (vx * -f.ny + vy * f.nx) >= 0 ? 1 : -1;
    this.held = null;
    this.airLunge = 1; this.glideT = TUNE.glideTime;
    this.flutter = false;
    if (this.combo > 0) this.comboT = 0.35;
    this.transferCD = 0.12;
    catchFeet(this.rig, this, this.world);
    this.landedT = 0; this.landImpact = max(0, impact); this.blockDir = 0;
    this.emit('land', { power: impact, plant: !g.ch.plant.static });
    // a jump pressed just before touching down
    if (inp.consume('jump', TUNE.jumpBuffer)) {
      if (g.ch.plant.static || g.ch.plant.drive) this.jump(frame(this.surf), inp.stick, 0, false);
      else this.rebound = { t: 0, e: max(0, impact), prev: -1e9 };
    }
  }

  bounceOff(g, f, rel, inp) {
    const sp = g.ch.bounce * (inp.jump ? TUNE.bounceHold : 1);
    kick(g, this.vel.x * 0.1, -rel * TUNE.M * 0.5, TUNE.M);   // the cap squashes under you
    this.vel.x = this.vel.x * 0.85 + f.vx; this.vel.y = -sp;
    this.state = 'air'; this.airT = 0; this.surf = null; this.orbit = null;
    this.jumpHold = !!inp.jump;
    this.airLunge = 1; this.glideT = TUNE.glideTime;
    this.leftCh = g.ch; this.leftT = 0.2;
    if (this.combo > 0) this.comboT = 0.35;
    this.emit('bounce', { power: sp, x: f.x, y: f.y });
  }

  /* ================================================================ swing */
  startGrab(c) {
    const g = { ch: c.ch, k: c.k, t: c.t, side: c.side };
    if (this.state === 'ground') this.leaveSurface();
    this.state = 'swing';
    this.grab = g;
    const p = pointOf(g);
    this.grabPt = p;
    const ch = g.ch, pl = ch.plant;
    // Where the swing pivots. A vine swings from where it hangs, a blade or a broad leaf
    // bends from its root like a vaulting pole, and a stiff stem is a bar you swing round.
    this.pivot = null; this.spring = 0; this.pinPt = null; this.pinA = null;
    this.glideT = TUNE.glideTime; this.flutter = false;
    if (ch.kind === 'vine' || ch.kind === 'blade' || (ch.kind === 'leaf' && ch.broad)) {
      this.pivot = ch.nodes[0];
      this.spring = ch.kind === 'vine' ? 0 : ch.kind === 'blade' ? TUNE.bladeSpring : TUNE.leafSpring;
      const b = pl.nodes[this.pivot], rb = pl.rest[this.pivot], rg = pl.rest[ch.nodes[min(ch.nodes.length - 1, g.k + 1)]];
      this.restA = atan2(rg.y - rb.y, rg.x - rb.x);   // the direction it grew in
      // the grip stays where the plant can put it: a blade bends, so at its chord from
      // the root; a vine is pulled taut, so at its full length
      this.chord = ch.kind === 'vine' ? arcTo(g) : hypot(p.x - b.x, p.y - b.y);
      this.ropeL = hypot(this.pos.x - b.x, this.pos.y - b.y);
      this.armL = max(20, this.ropeL - this.chord);
      // A blade or leaf is a pole: you hang off it beyond the grip, by your arms. Caught
      // from beside its foot, the grip above you, the body starts nearer the root than the
      // grip; held at that length the pole pinned the grip out past the body and folded it
      // over on itself at the base for the whole swing. The pole straightens and carries
      // the body out to its arms' length beyond the grip.
      this.ropeTarget = this.spring ? max(this.ropeL, this.chord + this.armL) : this.ropeL;
      this.ropeMin = this.ropeL * 0.6; this.ropeMax = this.ropeL * 1.05;
      // a vine: up it to the top, down it to the end
      if (ch.kind === 'vine') { this.ropeMin = this.armL + 14; this.ropeMax = this.armL + arcTo({ ch, k: ch.nodes.length - 2, t: 1 }) - 6; }
    } else {
      const d = hypot(this.pos.x - p.x, this.pos.y - p.y);
      this.ropeL = max(TUNE.ropeMin + 10, min(TUNE.ropeMax, d));
      this.ropeTarget = min(this.ropeL, 72);
      this.ropeMin = TUNE.ropeMin; this.ropeMax = TUNE.ropeMax;
    }
    this.emit('grab');
  }

  swingUpdate(dt, inp) {
    const st = inp.stick;
    const pl = this.grab.ch.plant;
    pl.held = true;
    const long = this.pivot !== null;
    const P = long ? pl.nodes[this.pivot] : pointOf(this.grab);
    const f = frame(this.grab);
    const pvx = long ? 0 : f.vx, pvy = long ? 0 : f.vy;
    this.vel.y += TUNE.g * (this.world.gravity || 1) * dt;
    let rx = this.pos.x - P.x, ry = this.pos.y - P.y;
    let d = hypot(rx, ry) || 1;
    let rhx = rx / d, rhy = ry / d;
    const tx = -rhy, ty = rhx;
    // pump along the arc, reel along the arm
    const pump = (st.x * tx + st.y * ty) * TUNE.swingPump;
    this.vel.x += tx * pump * dt; this.vel.y += ty * pump * dt;
    // a bent blade pulls back toward the way it grew: that is the vault, and the sling
    if (this.spring) {
      const phi = wrapA(atan2(ry, rx) - this.restA);
      const a = -this.spring * phi;
      this.vel.x += tx * a * dt; this.vel.y += ty * a * dt;
      // and it will only bend so far: past that it throws you back
      if (abs(phi) > TUNE.bendLimit) {
        const vt = this.vel.x * tx + this.vel.y * ty;
        if (vt * phi > 0) { this.vel.x -= tx * vt * 1.35; this.vel.y -= ty * vt * 1.35; }
      }
    }
    // hanging, the folded body is in the wind too
    this.windDrag(dt, TUNE.windBody);
    const reel = st.x * rhx + st.y * rhy;
    if (abs(reel) > 0.35 && !this.spring) this.ropeTarget = max(this.ropeMin, min(this.ropeMax, this.ropeTarget + reel * TUNE.reel * dt));
    this.ropeL += (this.ropeTarget - this.ropeL) * min(1, dt * 6);
    // A vine is climbed hand over hand: the grip moves along it with you, so you always
    // hang from it, at the end of what is left of it, your weight on it and the swing
    // carrying you. Up at its top, you can climb out onto the branch (see ontoBranch).
    this.climbTop = false;
    if (long && !this.spring && this.grab.ch.kind === 'vine') {
      const want = max(8, this.ropeL - this.armL), have = arcTo(this.grab);
      if (abs(want - have) > 1) advance(this.grab, want - have);
      this.chord = arcTo(this.grab);
      this.climbTop = this.ropeTarget <= this.ropeMin + 2 && !!this.grab.ch.parent;
    }
    this.pos.x += this.vel.x * dt; this.pos.y += this.vel.y * dt;
    rx = this.pos.x - P.x; ry = this.pos.y - P.y; d = hypot(rx, ry) || 1; rhx = rx / d; rhy = ry / d;
    // A rope only pulls; a blade is a pole and pushes too.
    if (d > this.ropeL || (this.spring && d < this.ropeL)) {
      this.pos.x = P.x + rhx * this.ropeL; this.pos.y = P.y + rhy * this.ropeL;
      const relR = (this.vel.x - pvx) * rhx + (this.vel.y - pvy) * rhy;
      if (relR > 0 || this.spring) {
        if (long) { this.vel.x -= rhx * relR; this.vel.y -= rhy * relR; }
        else {
          // a stem: share the pull with it, never lose momentum to it
          const dv = collide(this.grab, TUNE.M, this.vel.x, this.vel.y, rhx, rhy);
          this.vel.x += rhx * dv; this.vel.y += rhy * dv;
        }
      }
    }
    // The branch a vine hangs from is solid to the body swinging on it: swung up under it
    // you come up against it and fall back. Past its tip, or off a tendril in the open,
    // nothing is in the way and you can swing up and over.
    const host = long && !this.spring ? this.grab.ch.parent : null;
    if (host) {
      const c = closest(this.world.plants, this.pos.x, this.pos.y, SWING_BODY, { skip: ch => ch !== host });
      if (c) {
        let nx = this.pos.x - c.x, ny = this.pos.y - c.y; const nl = hypot(nx, ny);
        if (nl > 1e-3) { nx /= nl; ny /= nl; } else { nx = 0; ny = 1; }
        this.pos.x = c.x + nx * SWING_BODY; this.pos.y = c.y + ny * SWING_BODY;
        const vn = this.vel.x * nx + this.vel.y * ny;
        if (vn < 0) { this.vel.x -= nx * vn * 1.15; this.vel.y -= ny * vn * 1.15; }
      }
    }
    // The ground is solid to the swinging body too: swung low round a stem's foot, it rests
    // on the soil (its belly a little above it) and slides, losing only what drove it in
    const gy = groundBelow(this.world.plants, this.pos.x, this.pos.y);
    if (gy !== null && this.pos.y > gy - SWING_CLEAR) {
      this.pos.y = gy - SWING_CLEAR;
      if (this.vel.y > 0) this.vel.y = 0;
    }
    if (long) {
      // the plant is shown carrying the swing: the grip is put on the arc, short of the body
      // a rope gone slack (thrown up over the top) is drawn to the body, not out past it
      const L = this.spring ? this.chord : min(this.chord, max(4, hypot(this.pos.x - P.x, this.pos.y - P.y) - this.armL));
      // the grip follows the swing at a speed a plant can move at: snapping it onto the
      // arc in one frame on the grab threw the whole plant
      const tx = P.x + rhx * L, ty = P.y + rhy * L;
      if (!this.pinPt) this.pinPt = { ...pointOf(this.grab) };
      const ex = tx - this.pinPt.x, ey = ty - this.pinPt.y, el = hypot(ex, ey), mx = TUNE.pinSpeed * dt;
      if (el > mx) { this.pinPt.x += ex / el * mx; this.pinPt.y += ey / el * mx; } else { this.pinPt.x = tx; this.pinPt.y = ty; }
      if (this.spring) {
        // a blade or leaf is clamped in the forelegs: it points along the swing, and turns
        // toward it no faster than a stem can
        const wa = atan2(rhy, rhx);
        if (this.pinA === undefined || this.pinA === null) { const f0 = frame(this.grab); this.pinA = atan2(f0.ty, f0.tx); }
        const da = wrapA(wa - this.pinA), ma = 14 * dt;
        this.pinA += max(-ma, min(ma, da));
        clamp(this.grab, this.pinPt.x, this.pinPt.y, cos(this.pinA), sin(this.pinA), 0.5);
      } else {
        pin(this.grab, this.pinPt.x, this.pinPt.y, 0.5);
        // a vine off a branch: the vine is pulled about, not the branch by it; the branch
        // takes the rope's tension where the vine hangs from it (your weight and the swing)
        const ch = this.grab.ch;
        if (ch.parent) {
          oneWay(ch);
          const vt2 = (this.vel.x * -rhy + this.vel.y * rhx) ** 2;
          // no more than forelegs can hold: past that a real grip would slip, not the branch break
          const W0 = TUNE.M * TUNE.g * (this.world.gravity || 1);
          const T = min(W0 * TUNE.gripHold, max(0, W0 * rhy + TUNE.M * vt2 / max(30, this.ropeL)));
          push({ ch: ch.parent, k: min(ch.hostK, ch.parent.nodes.length - 2), t: ch.hostK >= ch.parent.nodes.length - 1 ? 1 : 0 }, rhx * T, rhy * T, TUNE.M);
        }
      }
    } else push(this.grab, 0, 0, TUNE.M);
    const G = pointOf(this.grab);
    this.grabPt = G;
    const sp = hypot(this.vel.x, this.vel.y);
    if (sp > TUNE.exitCap) { this.vel.x *= TUNE.exitCap / sp; this.vel.y *= TUNE.exitCap / sp; }
    // The body hangs head-first from its arms, the way a gymnast hangs from a bar, with
    // its belly toward where it is going. Forward points at the grip; of the two backs
    // that allows, take the one facing away from the motion.
    let ax = G.x - this.pos.x, ay = G.y - this.pos.y; const al = hypot(ax, ay) || 1; ax /= al; ay /= al;
    let fc = (ay * this.vel.x - ax * this.vel.y) <= 0 ? 1 : -1;     // U = (F.y, -F.x)*fc; want U.v <= 0
    if (hypot(this.vel.x, this.vel.y) < 80) fc = this.facing;
    if (fc !== this.facing) this.facing = fc;
    const aT = atan2(-ax * fc, ay * fc);
    this.upA += wrapA(aT - this.upA) * min(1, dt * 12);
    if (inp.consume('jump', TUNE.jumpBuffer)) { this.release(true, st); return; }
    // at the top of a vine, still climbing: out onto the branch it hangs from
    if (this.climbTop && st.y < -0.7) this.ontoBranch(inp);
  }

  // From the top of a vine onto the top of its branch, the way you would climb out
  ontoBranch(inp) {
    const ch = this.grab.ch.parent;
    if (!ch) return;
    const k = min(this.grab.ch.hostK, ch.nodes.length - 2), t = this.grab.ch.hostK > ch.nodes.length - 2 ? 1 : 0;
    let g = { ch, k, t, side: 1 }, f = frame(g);
    if (f.ny > 0) { g.side = -1; f = frame(g); }
    if (ch.oneSided) { g.side = ch.oneSided; f = frame(g); }
    this.grab = null; this.pinPt = null; this.state = 'air'; this.climbTop = false;
    this.pos.x = f.x + f.nx * SKEL.ride; this.pos.y = f.y + f.ny * SKEL.ride;
    this.vel.x = f.vx; this.vel.y = f.vy;
    this.land(g, f, 0, inp);
  }

  release(kick, st) {
    if (this.state !== 'swing') return;
    const sp = hypot(this.vel.x, this.vel.y);
    if (sp > 200) { this.vel.x += this.vel.x / sp * TUNE.releaseBoost; this.vel.y += this.vel.y / sp * TUNE.releaseBoost; }
    if (kick) { this.vel.y = min(this.vel.y, 0) - 430; if (st) this.vel.x += st.x * 160; }
    this.leftCh = this.grab.ch; this.leftT = 0.22;
    this.grab = null;
    this.state = 'air'; this.airT = 0; this.jumpHold = kick;
    this.emit('release', { power: sp });
  }

  /* ================================================================ lunge */
  startLunge(b) {
    const h = this.headPos();
    const dx = b.x - h.x, dy = b.y - h.y, d = hypot(dx, dy) || 1;
    this.preSpeed = hypot(this.vel.x, this.vel.y);
    if (this.state === 'swing') { this.leftCh = this.grab.ch; this.leftT = 0.2; this.grab = null; }
    if (this.state === 'ground') {
      // the push off goes into the plant
      const grips = plantedGrips(this.rig);
      const imp = TUNE.M * 900 * 0.4;
      for (const g of grips) kick(g, -dx / d * imp / grips.length, -dy / d * imp / grips.length, TUNE.M);
      this.leaveSurface();
    } else this.airLunge--;
    this.state = 'lunge';
    this.lungeBug = b; this.lungeT = 0;
    this.lungeDir = { x: dx / d, y: dy / d };
    this.vel.x = dx / d * TUNE.lungeSpeed; this.vel.y = dy / d * TUNE.lungeSpeed;
    const wf = sign(dx) || 1;
    const B = bodyFrame(this);
    if (abs(B.fx0) > 0.2) this.facing = (B.fx0 * wf) >= 0 ? 1 : -1;
    this.emit('lunge');
  }

  lungeUpdate(dt, inp) {
    this.lungeT += dt;
    const b = this.lungeBug;
    if (!b || !b.alive) { this.state = 'air'; this.vel.x *= 0.5; this.vel.y *= 0.5; this.airT = 0; return; }
    const h = this.headPos();
    const dx = b.x - h.x, dy = b.y - h.y, d = hypot(dx, dy) || 1;
    if (d <= TUNE.snapRange * 0.9) { this.strikeT = 0.11; this.strikeAt = { x: b.x, y: b.y }; this.kill(b, true); return; }
    // homing: prey dodges, a mantis corrects
    const k = min(1, dt * 18);
    this.vel.x += (dx / d * TUNE.lungeSpeed - this.vel.x) * k;
    this.vel.y += (dy / d * TUNE.lungeSpeed - this.vel.y) * k;
    this.lungeDir = { x: this.vel.x / TUNE.lungeSpeed, y: this.vel.y / TUNE.lungeSpeed };
    this.pos.x += this.vel.x * dt; this.pos.y += this.vel.y * dt;
    // the body lies along the strike
    const wf = sign(this.vel.x) || 1;
    const aT = atan2(this.vel.y, this.vel.x) - wf * PI / 2;
    this.upA += wrapA(aT - this.upA) * min(1, dt * 16);
    if (this.lungeT > TUNE.lungeTime) { this.state = 'air'; this.vel.x *= 0.4; this.vel.y *= 0.4; this.airT = 0; this.emit('miss'); }
  }

  // A kill is a movement move: in the air it sends you on.
  kill(b, fromLunge) {
    b.kill();
    this.kills++;
    const st = this.inputStick || { x: 0, y: 0 };
    const airborne = this.state !== 'ground';
    if (airborne) {
      this.combo++; this.comboT = 0;
      this.bestCombo = max(this.bestCombo, this.combo);
      let sp = max(TUNE.killExit, min(TUNE.exitCap, max(this.preSpeed, hypot(this.vel.x, this.vel.y) * 0.55) + 40 * this.combo));
      if (b.boost) sp = min(TUNE.exitCap * 1.2, sp * b.boost);   // a dragonfly: a catch at speed throws you far
      const mag = hypot(st.x, st.y);
      let ex, ey;
      if (mag > 0.3) { ex = st.x / mag; ey = st.y / mag - 0.35; }
      else { const dx = this.lungeDir.x || this.worldFacing(); ex = dx; ey = (this.lungeDir.y || 0) - 0.9; }
      const l = hypot(ex, ey) || 1;
      this.vel.x = ex / l * sp; this.vel.y = ey / l * sp;
      this.state = 'air'; this.airT = 0; this.jumpHold = false;
      this.airLunge = 1; this.glideT = TUNE.glideTime;
      if (b.bounce) this.vel.y = min(this.vel.y, -b.bounce);
    } else {
      this.combo = 0;
    }
    this.lungeBug = null;
    this.emit('kill', { bx: b.x, by: b.y, bug: b.type, combo: this.combo, air: airborne, b });
  }

  /* ================================================================ harm */
  hurt(fx, fy, by) {
    if (this.invuln > 0 || this.state === 'dead') return;
    // the cloud giant's bubble takes one cannonball or one shark's bite, and pops
    if (this.bubble && (by === 'cannon' || by === 'shark')) {
      this.bubble = false; this.invuln = 1.0;
      const dx = this.pos.x - fx, dy = this.pos.y - fy, d = hypot(dx, dy) || 1;
      this.vel.x += dx / d * 260; this.vel.y += dy / d * 160 - 120;
      this.emit('pop');
      return;
    }
    this.hp--;
    this.hurtBy = by || null;   // what did it, so a death by hits can say whose
    const dx = this.pos.x - fx, dy = this.pos.y - fy, d = hypot(dx, dy) || 1;
    if (this.state === 'ground') this.leaveSurface();
    if (this.state === 'swing') { this.grab = null; }
    this.state = 'air'; this.airT = 0;
    this.vel.x = dx / d * 560; this.vel.y = dy / d * 300 - 320;
    this.invuln = 1.3;
    this.combo = 0;
    this.emit('hurt');
    if (this.hp <= 0) this.die('hp');
  }

  // The last solid ground stood on: where a fall into the water puts you back. A missed
  // jump then costs the jump, not the walk to it. Ground only (never a plant, a deck or an
  // animal's back), well in from its edge, stood on for a moment, and since the checkpoint
  // you hold: a level's own checkpoints (aboard a ship, past a chase) still say where.
  footing(dt) {
    const s = this.surf, ch = s && s.ch;
    // (level ground: not a bank's slope down into the water, nor a log's up from it)
    if (this.state !== 'ground' || !ch || ch.kind !== 'ground' || ch.slick || !ch.poly || !this.sf || this.sf.ny > -0.97) { this.footT = 0; return; }
    if (ch.fx0 === undefined) { ch.fx0 = Infinity; ch.fx1 = -Infinity; for (const [x] of ch.poly) { ch.fx0 = min(ch.fx0, x); ch.fx1 = max(ch.fx1, x); } }
    const x = this.pos.x, w = this.world;
    const in_ = min(60, (ch.fx1 - ch.fx0) * 0.3);
    if (x < ch.fx0 + in_ || x > ch.fx1 - in_ || (w.noFoot && w.noFoot(x))) { this.footT = 0; return; }
    this.footT = (this.footT || 0) + dt;
    if (this.footT > 0.3) this.foot = { x, y: this.pos.y, cp: w.checkpoint };
  }

  die(why) {
    if (this.state === 'dead') return;
    this.state = 'dead'; this.deadT = why === 'water' ? 0.65 : 1.1; this.diedOf = why;
    this.surf = null; this.grab = null;
    this.emit('die', { why, by: why === 'hp' ? this.hurtBy : null });
  }

  respawn() {
    const cp = this.world.checkpoint, f = this.foot;
    const kills = this.kills, best = this.bestCombo;
    // out of the water: back on the ground you left, if you have stood anywhere since the
    // checkpoint; anything else (a hit, a retry) goes back to the checkpoint itself
    // (set down where you stood, not dropped from above it: on a stepping stone a held
    // stick carried the fall past its edge and back into the water)
    if (this.diedOf === 'water' && f && f.cp === cp) this.spawn(f.x, f.y - 3);
    else { this.spawn(cp.x, cp.y - 60); this.foot = null; }
    this.kills = kills; this.bestCombo = best;
    this.emit('respawn');
  }
}
