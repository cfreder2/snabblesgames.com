/*
 * The animal's body: skeleton, gait, foot planning, IK and secondary motion.
 *
 * The controller (mantis.js) owns where the body IS. This owns what it looks like
 * getting there, and it is not allowed to lie: every planted foot holds a real grip on
 * a real surface, found by searching the plants, and stays on it while the plant moves.
 * The legs are solved to reach those grips. A foot that drifts too far from where the
 * stance wants it steps, in a diagonal gait, and never while the opposite pair is up.
 *
 * Local frame: x forward, y up (away from the surface). World = pos + F0*(x*fx) + U*y,
 * where U is the body's up and F0 = (-U.y, U.x) is "right" when upright. fx runs from
 * +1 to -1 through a turn, so a turn reads as the body swinging round in depth.
 */
import { closest, pointOf, frame, groundBelow } from './plants.js';
const { hypot, sin, cos, atan2, max, min, abs, PI, sqrt, exp } = Math;

export const SKEL = {
  ride: 25,
  // walking legs: hip, foot home (on the surface), segment lengths, gait group. Long and
  // thin, the knees standing high over the body, as a mantis's do
  legs: [
    { name: 'farMid',   hip: [0.7, -10], home: [24.7, -25],  air: [22, -33], femur: 13.6, tibia: 18.6, tarsus: 4.7, group: 1, near: false, fwd: 1 },
    { name: 'farHind',  hip: [-17, -6], home: [-62.4, -25], air: [-56, -31], femur: 22.3, tibia: 26.2, tarsus: 9.2, group: 0, near: false, fwd: -1 },
    { name: 'nearMid',  hip: [0.7, -10],  home: [35.1, -25],  air: [31, -34], femur: 18.8, tibia: 20.7, tarsus: 7.2, group: 0, near: true,  fwd: 1 },
    { name: 'nearHind', hip: [-13, -6.4], home: [-46.1, -25], air: [-44, -32], femur: 19.1, tibia: 32.9, tarsus: 8, group: 1, near: true,  fwd: -1 },
  ],
  // a mantis stands with its long prothorax raised nearly upright, the head on top and the
  // forelegs folded before it; carried low and level it read as a cricket
  // measured off the reference image (one unit = 7.7 of its pixels, the thorax at the origin)
  pro: { base: [5.2, 4.7], len: 23.3, pitch: 0.895 },
  abdomen: { root: [-7.8, 0], segs: [11.8, 11.8, 11.8, 11.8, 11.7], widths: [8, 10, 10.5, 10, 7, 1], angle: PI,
    // its profile off the reference, at each point from the root back: the back (under the
    // folded wings), the belly, and the wings' upper edge
    top: [2.5, 1.2, 1.05, 0.9, 0.5, -0.9], bot: [-6, -10.5, -10.8, -9.8, -7.2, -0.9], wing: [4.4, 4.8, 4.9, 4.3, 3.2, -0.9] },
  fore: { at: 0.85, coxa: 19.8, femur: 30, tibia: 16.1, hook: 11.9, farFemur: 23.3, farTibia: 22.8 },
};
// how far above the ground a folded foreleg's tibia end and hook keep (rig: fl.lift)
const FORE_CLEAR = 9;
const REACH = l => (l.femur + l.tibia) * 0.97 + l.tarsus * 0.8;
// body travel per gait cycle, and the share of the cycle each foot spends in the air. The
// stride lengthens a little with pace, as an animal's does; how far is set by the middle
// legs' reach (at 76 they landed short and dragged far behind the hip).
const GAIT = { stride: 50, swing: 0.45, strideMin: 46, strideMax: 58, strideFrom: 40, strideTo: 172 };
const strideAt = gs => GAIT.strideMin + (GAIT.strideMax - GAIT.strideMin) * max(0, min(1, (abs(gs) - GAIT.strideFrom) / (GAIT.strideTo - GAIT.strideFrom)));

export function makeRig() {
  return {
    legs: SKEL.legs.map(d => ({
      d, grip: null, foot: { x: 0, y: 0 }, step: null, knee: { x: 0, y: 0 }, ankle: { x: 0, y: 0 },
      hip: { x: 0, y: 0 }, lastStep: 0, planted: false,
    })),
    fore: [0, 1].map(i => ({
      near: i === 1, claw: { x: 0, y: 0 }, elbow: { x: 0, y: 0 }, coxaEnd: { x: 0, y: 0 }, shoulder: { x: 0, y: 0 },
      reach: 0, target: null, strikeT: 0,
    })),
    antennae: [0, 1].map(() => ({ p: [], init: false })),
    abd: { a: 0, v: 0, pts: [] },
    head: { a: 0, v: 0, pos: { x: 0, y: 0 }, dir: 0 },
    pro: { pitch: SKEL.pro.pitch, p0: { x: 0, y: 0 }, p1: { x: 0, y: 0 } },
    wing: { open: 0, phase: 0 },
    sway: 0, idleT: 0, t: 0, init: false, gaitT: 0,
  };
}

/* ---------------------------------------------------------------- frame helpers */

export function bodyFrame(m) {
  const ux = cos(m.upA), uy = sin(m.upA);
  return { ux, uy, fx0: -uy, fy0: ux, fx: m.fx };
}
export function W(m, B, lx, ly) {
  return { x: m.pos.x + B.fx0 * lx * B.fx + B.ux * ly, y: m.pos.y + B.fy0 * lx * B.fx + B.uy * ly };
}

// Two-bone IK choosing by the SIGN of the bend: cross(femur, tibia) has the sign `bend`
// (in world terms). The two solutions mirror each other across the hip-target line and
// bend opposite ways, so this choice is unambiguous and never flips.
export function ikBend(hip, target, l1, l2, bend, out) {
  let dx = target.x - hip.x, dy = target.y - hip.y;
  const d = hypot(dx, dy) || 1e-6;
  const dc = max(abs(l1 - l2) + 0.01, min(l1 + l2 - 0.01, d));
  dx /= d; dy /= d;
  const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc), h = sqrt(max(0, l1 * l1 - a * a));
  const tx = hip.x + dx * dc, ty = hip.y + dy * dc;
  for (const s of [1, -1]) {
    const kx = hip.x + dx * a - dy * h * s, ky = hip.y + dy * a + dx * h * s;
    const cr = (kx - hip.x) * (ty - ky) - (ky - hip.y) * (tx - kx);
    if (Math.sign(cr) === Math.sign(bend) || s === -1) { out.x = kx; out.y = ky; return; }
  }
}

// Two-bone IK. Returns the knee, choosing the solution whose knee lies further along
// `pref` (a world vector): knees up for walking legs, which is also their joint stop.
export function ik2(hip, target, l1, l2, prefx, prefy, out) {
  let dx = target.x - hip.x, dy = target.y - hip.y;
  let d = hypot(dx, dy) || 1e-6;
  const dmax = l1 + l2 - 0.01, dmin = abs(l1 - l2) + 0.01;
  const dc = max(dmin, min(dmax, d));
  dx /= d; dy /= d;
  const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc);
  const h = sqrt(max(0, l1 * l1 - a * a));
  const bx = hip.x + dx * a, by = hip.y + dy * a;
  const px = -dy, py = dx;
  const k1x = bx + px * h, k1y = by + py * h, k2x = bx - px * h, k2y = by - py * h;
  const s1 = (k1x - hip.x) * prefx + (k1y - hip.y) * prefy, s2 = (k2x - hip.x) * prefx + (k2y - hip.y) * prefy;
  out.x = s1 >= s2 ? k1x : k2x; out.y = s1 >= s2 ? k1y : k2y;
  return d <= dmax + 0.5;
}

/* ---------------------------------------------------------------- footholds */

// Something this foot can hold near `want`: on a surface facing the body, within the
// leg's reach of its hip.
function foothold(world, leg, hip, want, B, reach, prefCh) {
  // a foot holds what faces the body: not the far side, and not the side of a stem the
  // animal is only walking past. Asked of the search itself, so the nearest surface a
  // foot CAN use is found, rather than the nearest of all being found and refused.
  const face = { x: B.ux, y: B.uy, min: 0.2 };
  const ok = c => !!c && hypot(c.x - hip.x, c.y - hip.y) < reach;
  let c = closest(world.plants, want.x, want.y, 24, { face });
  if (ok(c)) return c;
  // nearer the hip, then closer in: a curved surface can sit off the line the foot reached along
  for (const f of [0.55, 0.25]) {
    const p = { x: hip.x + (want.x - hip.x) * f, y: hip.y + (want.y - hip.y) * f };
    c = closest(world.plants, p.x, p.y, reach * 0.6, { face });
    if (ok(c)) return c;
  }
  if (prefCh) {
    c = closest(world.plants, want.x, want.y, 60, { face, skip: ch => ch !== prefCh });
    if (ok(c)) return c;
  }
  return null;
}

/* ---------------------------------------------------------------- update */

export function updateRig(rig, m, world, dt) {
  const B = bodyFrame(m);
  rig.t += dt;
  const grounded = m.state === 'ground';
  const airborne = !grounded;

  if (!rig.init) {
    for (const leg of rig.legs) {
      const h = W(m, B, ...leg.d.home);
      leg.foot.x = h.x; leg.foot.y = h.y;
    }
    rig.init = true;
  }

  // relative velocity of body over the surface, to lead the steps
  let vrx = m.vel.x, vry = m.vel.y;
  if (grounded && m.sf) { vrx -= m.sf.vx; vry -= m.sf.vy; }
  const speed = hypot(vrx, vry);

  /* ---- walking legs */
  rig.stride = strideAt(m.gs || 0);
  if (grounded && abs(m.gs || 0) > 15) rig.gaitT += abs(m.gs) * dt / rig.stride;
  // Turned round: the feet are all on the wrong side of their hips now. Step them round
  // straight away, one diagonal pair then the other, rather than leaving the legs
  // crossed until an idle tidy-up gets to them up to a second later.
  /* A turn rotates the WHOLE animal in depth, not just its body. Squashing the body
     alone through the turn left the feet planted wide while the hips collapsed to the
     middle: the legs stretched to reach them and the knees folded as it went edge-on.
     So through a turn the rig is posed side-on (Bf) and every point of it is projected
     through the same squash as the body (sq): legs and forelegs come round with it,
     and the feet set down on the far side when the turn is done. */
  const turning = abs(B.fx) < 0.999;
  const Bf = { ux: B.ux, uy: B.uy, fx0: B.fx0, fy0: B.fy0, fx: B.fx >= 0 ? 1 : -1 };
  const kq = abs(B.fx);
  const sq = p => {
    const ax = p.x - m.pos.x, ay = p.y - m.pos.y;
    const a = ax * B.fx0 + ay * B.fy0, b = ax * B.ux + ay * B.uy;
    return { x: m.pos.x + B.fx0 * a * kq + B.ux * b, y: m.pos.y + B.fy0 * a * kq + B.uy * b };
  };
  const stepping = [0, 0];
  for (const leg of rig.legs) if (leg.step) stepping[leg.d.group]++;
  let planted = 0;
  for (const leg of rig.legs) if (leg.grip && !leg.step) planted++;

  for (const leg of rig.legs) {
    const d = leg.d;
    if (turning && grounded) {
      leg.grip = null; leg.step = null; leg.planted = false;
      const hipF = W(m, Bf, d.hip[0], d.hip[1]), footF = W(m, Bf, d.home[0], d.home[1]);
      const tdx = Bf.fx0 * Bf.fx * d.fwd, tdy = Bf.fy0 * Bf.fx * d.fwd;
      const ankF = { x: footF.x - tdx * d.tarsus + Bf.ux * 3, y: footF.y - tdy * d.tarsus + Bf.uy * 3 };
      const kneeF = { x: 0, y: 0 };
      ikBend(hipF, ankF, d.femur, d.tibia, d.fwd * Bf.fx, kneeF);
      leg.hip = sq(hipF); leg.knee = sq(kneeF); leg.ankle = sq(ankF);
      const ft = sq(footF); leg.foot.x = ft.x; leg.foot.y = ft.y;
      continue;
    }
    const hip = W(m, B, d.hip[0], d.hip[1]);
    leg.hip = hip;
    const reach = REACH(d);

    if (grounded) {
      // where the stance wants this foot: its home, led by the motion
      const crouch = m.crouch || 0;
      const home = W(m, B, d.home[0] * (1 + crouch * 0.12), d.home[1] + crouch * 6);
      const lead = 0.1;
      const want = { x: home.x + vrx * lead, y: home.y + vry * lead };

      if (leg.step) {
        // a step timed for a slow pace hurries if the pace picks up (setting off, coming out
        // of a turn): the body would otherwise walk away from the foot still in the air
        if (leg.step.adv && abs(m.gs || 0) > 15) leg.step.dur = min(leg.step.dur, max(0.06, leg.step.adv / abs(m.gs)));
        leg.step.t += dt / leg.step.dur;
        const to = pointOf(leg.step.to);
        const s = min(1, leg.step.t), e = s * s * (3 - 2 * s);
        const lift = leg.step.lift * sin(PI * s);
        leg.foot.x = leg.step.from.x + (to.x - leg.step.from.x) * e + B.ux * lift;
        leg.foot.y = leg.step.from.y + (to.y - leg.step.from.y) * e + B.uy * lift;
        if (s >= 1) { leg.grip = leg.step.to; leg.step = null; leg.lastStep = rig.t; m.onFootfall && m.onFootfall(leg); }
      } else if (leg.grip) {
        const p = pointOf(leg.grip);
        leg.foot.x = p.x; leg.foot.y = p.y;
      }

      if (!leg.step) {
        /* A gait clocked by distance walked. The diagonal pairs swing in alternate halves
           of the cycle, so two feet are always down, and each step lands half a stance
           AHEAD of the foot's resting place, so the stance is centred on it. Stepping only
           once a foot had drifted far enough, and only after the other pair had landed,
           fell behind at a walk: the middle feet trailed under the hips and the knees
           folded onto the ground. */
        const far = hypot(leg.foot.x - hip.x, leg.foot.y - hip.y) > reach || !leg.grip;
        const walking = abs(m.gs || 0) > 15 && m.sf;
        let target = null, dur = 0.12, hipAt = hip, adv = 0;
        if (walking) {
          const ph = rig.gaitT + (d.group ? 0.5 : 0);
          const cyc = Math.floor(ph), frac = ph - cyc;
          if (frac < GAIT.swing && leg.cycle !== cyc) {
            leg.cycle = cyc;
            const rem = GAIT.swing - frac;
            const dir = Math.sign(m.gs);
            const lead = (0.5 * (1 - GAIT.swing) + rem) * rig.stride;
            target = { x: home.x + m.sf.tx * dir * lead, y: home.y + m.sf.ty * dir * lead };
            // a step takes as long as the walk gives it: slow walking, slow legs. Capped at a
            // fifth of a second, a creep was a run of quick twitches and pauses.
            dur = max(0.06, min(0.5, rem * rig.stride / abs(m.gs)));
            // can the leg reach it from where the hip WILL be when the foot lands? Asked of
            // the hip as it is now, every step looked too long and was planted short.
            adv = rem * rig.stride;
            hipAt = { x: hip.x + m.sf.tx * dir * adv, y: hip.y + m.sf.ty * dir * adv };
          }
        } else {
          // standing: tidy any foot left out of place, one pair at a time
          const err = hypot(leg.foot.x - home.x, leg.foot.y - home.y);
          const otherUp = stepping[1 - d.group] > 0;
          if (rig.t - leg.lastStep > 0.25 && err > 7 && !otherUp && planted > 2) { target = home; dur = 0.14; }
        }
        if (far && !target) { target = home; dur = 0.08; }
        if (target) {
          const fh = foothold(world, leg, hipAt, target, B, reach, m.surf && m.surf.ch);
          if (fh && (far || hypot(fh.x - leg.foot.x, fh.y - leg.foot.y) > 4)) {
            leg.step = { from: { x: leg.foot.x, y: leg.foot.y }, fromGrip: leg.grip, to: { ch: fh.ch, k: fh.k, t: fh.t, side: fh.side }, t: 0, dur, adv, lift: 7 + min(8, abs(m.gs || 0) * 0.02) };
            stepping[d.group]++;
            if (leg.grip) planted--;
          } else if (far && !fh) {
            leg.grip = null;
          }
        }
      }
      if (!leg.grip && !leg.step) airFoot(leg, m, B, dt, world);
    } else {
      // push-off: a foot keeps hold for a moment while the legs extend
      if (leg.grip && m.pushOff > 0 && hypot(leg.foot.x - hip.x, leg.foot.y - hip.y) < reach * 1.02) {
        const p = pointOf(leg.grip);
        leg.foot.x = p.x; leg.foot.y = p.y;
      } else {
        leg.grip = null; leg.step = null;
        airFoot(leg, m, B, dt, world);
      }
    }

    // ankle: the tarsus lies along the surface, pointing out from the body
    let tdx, tdy;
    if (leg.grip || leg.step) {
      /* Everything about the foot changes CONTINUOUSLY through a step: the surface frame it
         lies along blends from where it took off to where it lands, and the tarsus curls up
         and back down with the arc. Switched in one frame at take-off and again at
         landing, the ankle jumped ~5 units twice a step, the knee snapped after it, and
         the legs peaked near 3,000 degrees a second: the walk looked frantic. */
      let fx_, fy_, fnx, fny, lift = 0;
      if (leg.step) {
        const s = min(1, leg.step.t), e = s * s * (3 - 2 * s);
        const f1 = frame(leg.step.to), f0 = leg.step.fromGrip ? frame(leg.step.fromGrip) : f1;
        fx_ = f0.tx + (f1.tx - f0.tx) * e; fy_ = f0.ty + (f1.ty - f0.ty) * e;
        fnx = f0.nx + (f1.nx - f0.nx) * e; fny = f0.ny + (f1.ny - f0.ny) * e;
        const tl = hypot(fx_, fy_) || 1, nl = hypot(fnx, fny) || 1;
        fx_ /= tl; fy_ /= tl; fnx /= nl; fny /= nl;
        lift = 0.5 * sin(PI * s);
      } else {
        const f = frame(leg.grip);
        fx_ = f.tx; fy_ = f.ty; fnx = f.nx; fny = f.ny;
      }
      const out = (fx_ * B.fx0 + fy_ * B.fy0) * B.fx * d.fwd >= 0 ? 1 : -1;
      tdx = fx_ * out; tdy = fy_ * out;
      tdx = tdx * (1 - lift) + B.ux * lift * -0.3; tdy = tdy * (1 - lift) + B.uy * lift * -0.3;
      leg.ankle.x = leg.foot.x - tdx * d.tarsus + fnx * 3;
      leg.ankle.y = leg.foot.y - tdy * d.tarsus + fny * 3;
    } else {
      // hanging: the tarsus curls down and out
      const fx = B.fx0 * B.fx * d.fwd, fy = B.fy0 * B.fx * d.fwd;
      leg.ankle.x = leg.foot.x - fx * d.tarsus * 0.7 + B.ux * d.tarsus * 0.7;
      leg.ankle.y = leg.foot.y - fy * d.tarsus * 0.7 + B.uy * d.tarsus * 0.7;
    }
    // knees up, and a little toward the leg's own end of the body
    /* A knee bends one way only. In the body's own frame a middle leg's knee folds
       forward-and-up and a hind leg's back-and-up, which is a fixed SIGN of the bend
       between femur and tibia. Choosing the solution by preferring "up" instead left it
       to a coin toss whenever a foot sat level with or above the hip, which on a curved,
       bending leaf it often does: knees popped inside out 40-odd times in ten seconds. */
    ikBend(hip, leg.ankle, d.femur, d.tibia, d.fwd * (B.fx >= 0 ? 1 : -1), leg.knee);
    leg.planted = !!leg.grip && !leg.step;
  }

  // the turn is done: set the feet down on whatever is under them
  if (rig.wasTurning && !turning && grounded) catchFeet(rig, m, world);
  rig.wasTurning = turning && grounded;

  /* ---- prothorax and head */
  const pitchT = m.state === 'lunge' ? 0.25 : m.target ? 1.05 : grounded ? 0.94 - min(0.18, abs(m.gs || 0) * 0.0007) : 0.6;
  rig.pro.pitch += (pitchT - rig.pro.pitch) * min(1, dt * 10);
  const pb = SKEL.pro.base;
  const p0 = W(m, B, pb[0], pb[1]);
  const pl = SKEL.pro.len;
  const p1 = W(m, B, pb[0] + cos(rig.pro.pitch) * pl, pb[1] + sin(rig.pro.pitch) * pl);
  rig.pro.p0 = p0; rig.pro.p1 = p1;

  // head: swivels to the target, the mantis's signature
  const fwdA = atan2(B.fy0 * B.fx, B.fx0 * B.fx);   // world angle of forward
  /* The head's turn is kept RELATIVE to the prothorax, within the neck's range, and in
     the body's own sense (positive toward its back, whichever way it faces). Prey
     passing behind that range used to wrap its angle from one limit to the other, and the
     head, eased by the shortest WORLD angle, snapped across, sometimes through the back
     of its own neck. Now prey out of range behind holds the head on the side it is
     already turned to, and it only comes round through the front. A damped spring with
     a top speed makes changing target a swivel, not a snap. */
  const fs = B.fx >= 0 ? 1 : -1;
  const proA = atan2(p1.y - p0.y, p1.x - p0.x);
  const LIM = 1.6;
  const cur = rig.head.rel || 0;
  let want;
  if (m.target) {
    const raw = wrapA(atan2(m.target.y - p1.y, m.target.x - p1.x) - proA) * fs;
    want = abs(raw) <= LIM ? raw : (cur !== 0 ? Math.sign(cur) : Math.sign(raw)) * LIM;
  } else {
    want = max(-LIM, min(LIM, wrapA(fwdA - proA) * fs + 0.25 * sin(rig.t * 0.7) * sin(rig.t * 0.31)));
  }
  const kh = m.target ? 520 : 140, ch = 2 * sqrt(kh);
  rig.head.v = (rig.head.v || 0) + (kh * (want - cur) - ch * (rig.head.v || 0)) * dt;
  rig.head.v = max(-13, min(13, rig.head.v));
  let rel = cur + rig.head.v * dt;
  if (abs(rel) > LIM) { rel = Math.sign(rel) * LIM; rig.head.v = 0; }
  if (!rig.head.init) { rel = want; rig.head.v = 0; }
  rig.head.rel = rel;
  rig.head.dir = proA + rel * fs;
  rig.head.init = true;
  rig.head.pos = p1;
  /* ---- the pseudopupil: the dark spot in a mantis's eye that seems to watch you.
     It follows the prey being looked at, moving across the eye quickly but not
     instantly, and with no prey it looks ahead and drifts a little. Kept in the head's
     own frame: x along the face, y toward the top of the head. */
  {
    const hx = cos(rig.head.dir), hy = sin(rig.head.dir);
    let ux = -hy, uy = hx; if (ux * B.ux + uy * B.uy < 0) { ux = -ux; uy = -uy; }
    const eye = { x: p1.x + hx * 5.2 + ux * 4.2, y: p1.y + hy * 5.2 + uy * 4.2 };
    let tx = 1.0 + 0.4 * sin(rig.t * 0.9), ty = 0.3 * sin(rig.t * 0.53);
    const lk = m.lookAt;
    if (lk) {
      const vx = lk.x - eye.x, vy = lk.y - eye.y, vl = hypot(vx, vy) || 1;
      tx = (vx * hx + vy * hy) / vl * 2.3; ty = (vx * ux + vy * uy) / vl * 2.0;
    }
    const pe = rig.pupil || (rig.pupil = { x: tx, y: ty });
    const k = min(1, dt * 16);
    pe.x += (tx - pe.x) * k; pe.y += (ty - pe.y) * k;
  }

  /* ---- forelegs: posed side-on (Bf), then projected through any turn (sq) */
  const p0f = W(m, Bf, pb[0], pb[1]);
  const p1f = W(m, Bf, pb[0] + cos(rig.pro.pitch) * pl, pb[1] + sin(rig.pro.pitch) * pl);
  for (const fl of rig.fore) {
    const B = Bf;   // eslint-disable-line no-shadow -- everything below is posed side-on
    // the far foreleg seen beyond the near one is drawn shorter in the reference
    const FEM = fl.near ? SKEL.fore.femur : SKEL.fore.farFemur, TIB = fl.near ? SKEL.fore.tibia : SKEL.fore.farTibia;
    const s = { x: p0f.x + (p1f.x - p0f.x) * SKEL.fore.at, y: p0f.y + (p1f.y - p0f.y) * SKEL.fore.at };
    const off = 0;   // the far foreleg from the same place: the reference's
    s.x -= B.ux * (1.5 + off * 0.3) - B.fx0 * B.fx * off; s.y -= B.uy * (1.5 + off * 0.3) - B.fy0 * B.fx * off;
    // coxa hangs down and forward from the front of the prothorax
    const ca = rig.pro.pitch - 2.43;   // the coxa hangs straight down
    const ce = { x: s.x + (B.fx0 * B.fx * cos(ca) + B.ux * sin(ca)) * SKEL.fore.coxa, y: s.y + (B.fy0 * B.fx * cos(ca) + B.uy * sin(ca)) * SKEL.fore.coxa };
    // Folded: the claw tucked back under the femur, praying. Kept as joint ANGLES: the
    // femur's direction, and the tibia's bend relative to it (the jackknife).
    const dirW = a => ({ x: B.fx0 * B.fx * cos(a) + B.ux * sin(a), y: B.fy0 * B.fx * cos(a) + B.uy * sin(a) });
    // The femur is held up in front of the head, and the tibia folds against its
    // UNDERSIDE, where the spines are, so prey is clamped from below. Folded over the top
    // of it instead (the first version), the pincers were upside down.
    // folded, raised the more the ground comes up under it (fl.lift, see below)
    const fa = (fl.near ? 0.679 : 0.464) + 0.04 * sin(rig.t * 1.3 + (fl.near ? 0 : 1)) + (fl.lift || 0);
    const fd = dirW(fa), td = dirW(fa - (fl.near ? 1.742 : 2.38));   // the tibia hangs open below it, hooked, not shut flat
    const femF = atan2(fd.y, fd.x), relF = wrapA(atan2(td.y, td.x) - femF);
    // reach: strike or grab overrides the fold
    let reachT = 0, tgt = null;
    if (m.grab) { tgt = m.grabPt; reachT = 1; }
    else if (m.strikeT > 0) { tgt = m.strikeAt; reachT = 1; }
    else if (m.state === 'lunge' && m.lungeBug) { tgt = m.lungeBug; reachT = 0.9; }
    else if (airborne && m.state === 'air' && m.vel.y > 200) { reachT = 0.25; tgt = W(m, B, 58, 4); }   // braced for the landing, held clear of it
    const rate = reachT > fl.reach ? 45 : 9;   // out in a flash, back slowly
    fl.reach += (reachT - fl.reach) * min(1, dt * rate);
    if (tgt) fl.target = { x: tgt.x + (fl.near ? 0 : 3), y: tgt.y + (fl.near ? 0 : -2) };
    /* A strike is the fold UNFOLDING, so it is blended in joint angles: the femur swings,
       the tibia opens like a jackknife and closes again. Blending the claw's position
       instead and re-solving the arm every frame let the elbow choose either way to bend,
       and partway back from a strike it chose the other one and snapped inside out. The
       joint bends one way only: the reach pose is the IK solution that bends like the fold. */
    let femA = femF, rel = relF;
    if (fl.reach > 0.001 && fl.target) {
      const r = reachPose(ce, fl.target, FEM, TIB, relF);
      femA = femF + wrapA(r.fem - femF) * fl.reach;
      rel = relF + (r.rel - relF) * fl.reach;
    }
    const el = { x: ce.x + cos(femA) * FEM, y: ce.y + sin(femA) * FEM };
    const cl = { x: el.x + cos(femA + rel) * TIB, y: el.y + sin(femA + rel) * TIB };
    fl.shoulder = sq(s); fl.coxaEnd = sq(ce); fl.elbow = sq(el); fl.claw = sq(cl);
    /* A mantis carries its raptorial legs clear of the ground: where the ground comes up
       under them (a slope walked up, a bump, the body tipped at a bank's edge) it folds
       them up out of the way, and lets them down again after. Measured at the tibia's end
       and the hook's tip, folded only (a strike or a grab reaches where it must). */
    let clear = 1e9;
    if (grounded && !m.grab && !(m.strikeT > 0) && m.state !== 'lunge') {
      const c = fl.claw, e2 = fl.elbow, ce2 = fl.coxaEnd;
      const fx = e2.x - ce2.x, fy = e2.y - ce2.y, fL = hypot(fx, fy) || 1, tx = c.x - e2.x, ty = c.y - e2.y, tL = hypot(tx, ty) || 1;
      let hx = tx / tL * 0.35 - fx / fL * 0.65, hy = ty / tL * 0.35 - fy / fL * 0.65; const hl = hypot(hx, hy) || 1;
      const tip = { x: c.x + hx / hl * SKEL.fore.hook, y: c.y + hy / hl * SKEL.fore.hook };
      for (const q of [c, tip]) { const gy = groundBelow(world.plants, q.x, q.y, 60); if (gy !== null) clear = min(clear, gy - q.y); }
    }
    const liftT = clear < 1e8 ? max(0, min(1.1, (fl.lift || 0) + (FORE_CLEAR - clear) / 30)) : 0;
    fl.lift = (fl.lift || 0) + (liftT - (fl.lift || 0)) * min(1, dt * (liftT > (fl.lift || 0) ? 14 : 4));
  }

  /* ---- abdomen: lags the body, a spring */
  const accY = m.accLocalY || 0;
  const abdT = (grounded ? 0.04 : -0.1) + max(-0.35, min(0.35, -accY * 0.00012)) + 0.03 * sin(rig.t * 2.2);
  rig.abd.v += ((abdT - rig.abd.a) * 120 - rig.abd.v * 12) * dt;
  rig.abd.a += rig.abd.v * dt;
  const ab = SKEL.abdomen;
  let a = ab.angle, p = ab.root;
  const pts = [W(m, B, p[0], p[1])];
  let lx = p[0], ly = p[1];
  for (let i = 0; i < ab.segs.length; i++) {
    a += -rig.abd.a * 0.45 + 0.003;   // carried straight back, the tip at the abdomen's middle height
    lx += cos(a) * ab.segs[i]; ly += sin(a) * ab.segs[i];
    pts.push(W(m, B, lx, ly));
  }
  rig.abd.pts = pts;

  /* ---- wings */
  const wingT = m.flutter ? 1 : (airborne && m.state !== 'swing' ? 0.18 : 0);
  rig.wing.open += (wingT - rig.wing.open) * min(1, dt * (wingT > rig.wing.open ? 14 : 6));
  rig.wing.phase += dt * (m.flutter ? 9 : 6);

  /* ---- antennae: sprung chains off the head */
  for (let i = 0; i < 2; i++) {
    const an = rig.antennae[i];
    const hd = rig.head.dir;
    const hx = cos(hd), hy = sin(hd);
    // head-local up: perpendicular to the face, on the body's up side
    let upx = -hy, upy = hx;
    if (upx * B.ux + upy * B.uy < 0) { upx = -upx; upy = -upy; }
    const base = { x: p1.x + hx * 9.4 + upx * 7.4, y: p1.y + hy * 9.4 + upy * 7.4 };
    const ua = i ? 0.17 : 0.56, restA = atan2(hy * cos(ua) + upy * sin(ua), hx * cos(ua) + upx * sin(ua));
    const seg = i ? 10.6 : 9;
    if (!an.init) {
      an.p = [];
      for (let k = 0; k < 5; k++) an.p.push({ x: base.x + cos(restA) * seg * k, y: base.y + sin(restA) * seg * k, px: 0, py: 0 });
      for (const q of an.p) { q.px = q.x; q.py = q.y; }
      an.init = true;
    }
    an.p[0].x = base.x; an.p[0].y = base.y;
    for (let k = 1; k < an.p.length; k++) {
      const q = an.p[k];
      const vx = (q.x - q.px) * 0.88, vy = (q.y - q.py) * 0.88;
      q.px = q.x; q.py = q.y;
      // pull toward the rest curve: each segment bends a little more than the last
      const ra = restA - k * 0.03 * (B.fx >= 0 ? 1 : -1) * (B.uy < 0 ? 1 : -1);
      const tx = an.p[0].x + cos(ra) * seg * k, ty = an.p[0].y + sin(ra) * seg * k;
      q.x += vx + (tx - q.x) * 0.16 + sin(rig.t * 3 + k + i) * 0.15;
      q.y += vy + (ty - q.y) * 0.16 + 0.12;
    }
    for (let it = 0; it < 3; it++) for (let k = 1; k < an.p.length; k++) {
      const a0 = an.p[k - 1], b0 = an.p[k];
      const dx = b0.x - a0.x, dy = b0.y - a0.y, dd = hypot(dx, dy) || 1;
      const c = (dd - seg) / dd;
      if (k === 1) { b0.x -= dx * c; b0.y -= dy * c; }
      else { a0.x += dx * c * 0.5; a0.y += dy * c * 0.5; b0.x -= dx * c * 0.5; b0.y -= dy * c * 0.5; }
    }
  }
}

function airFoot(leg, m, B, dt, world) {
  const d = leg.d;
  // hanging pose, with the legs reaching for anything about to be landed on
  let t = W(m, B, d.air[0], d.air[1]);
  if (m.state === 'swing') t = W(m, B, d.air[0] * 0.7, d.air[1] * 1.15);
  if (m.state === 'lunge') t = W(m, B, d.air[0] * 1.3 - 10, d.air[1] * 0.6);
  if (m.state === 'air' && m.nearSurf) {
    const c = m.nearSurf;
    const hip = leg.hip;
    const dd = hypot(c.x - hip.x, c.y - hip.y);
    if (dd < REACH(d) * 1.6) { const w = 0.55; t = { x: t.x * (1 - w) + (c.x + (t.x - m.pos.x) * 0.4) * w, y: t.y * (1 - w) + (c.y + (t.y - m.pos.y) * 0.4) * w }; }
  }
  // lag: the leg is dragged by the body, which is what makes it read as a limb
  const k = 1 - exp(-dt * (m.state === 'swing' ? 7 : 16));
  leg.foot.x += (t.x - leg.foot.x) * k;
  leg.foot.y += (t.y - leg.foot.y) * k;
  // and it cannot be further than the leg is long
  const hip = leg.hip, r = REACH(leg.d) * 0.98;
  const dx = leg.foot.x - hip.x, dy = leg.foot.y - hip.y, dd = hypot(dx, dy);
  if (dd > r) { leg.foot.x = hip.x + dx / dd * r; leg.foot.y = hip.y + dy / dd * r; }
}

// Plant every foot on whatever is under it (on landing), via a quick step.
export function catchFeet(rig, m, world) {
  const B = bodyFrame(m);
  for (const leg of rig.legs) {
    const hip = W(m, B, ...leg.d.hip);
    const home = W(m, B, ...leg.d.home);
    const want = { x: (home.x + leg.foot.x) / 2, y: (home.y + leg.foot.y) / 2 };
    const fh = foothold(world, leg, hip, want, B, REACH(leg.d), m.surf && m.surf.ch);
    if (fh) leg.step = { from: { x: leg.foot.x, y: leg.foot.y }, to: { ch: fh.ch, k: fh.k, t: fh.t, side: fh.side }, t: 0, dur: 0.05 + Math.random() * 0.04, lift: 2 };
    else { leg.grip = null; leg.step = null; }
  }
}

// The grips the body's weight goes through.
export function plantedGrips(rig) {
  const out = [];
  for (const leg of rig.legs) if (leg.grip && !leg.step) out.push(leg.grip);
  return out;
}

const wrapA = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };

// The arm pose that puts the claw on `target`, as (femur angle, tibia bend), taking the
// IK solution whose elbow bends the same way as `relSign`.
function reachPose(base, target, l1, l2, relSign) {
  let dx = target.x - base.x, dy = target.y - base.y;
  const d = hypot(dx, dy) || 1e-6;
  const dc = max(abs(l1 - l2) + 0.01, min(l1 + l2 - 0.01, d));
  dx /= d; dy /= d;
  const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc), h = sqrt(max(0, l1 * l1 - a * a));
  const tx = base.x + dx * dc, ty = base.y + dy * dc;
  let best = null;
  for (const s of [1, -1]) {
    const kx = base.x + dx * a - dy * h * s, ky = base.y + dy * a + dx * h * s;
    const fem = atan2(ky - base.y, kx - base.x);
    const rel = wrapA(atan2(ty - ky, tx - kx) - fem);
    if (!best || (Math.sign(rel) === Math.sign(relSign) && Math.sign(best.rel) !== Math.sign(relSign))) best = { fem, rel };
  }
  return best;
}
