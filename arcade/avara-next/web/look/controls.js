// The Modern and Shooter control schemes: the walk keys say which way to walk, relative to
// where you look, and the legs are steered and walked there with the same motor and strafe
// keys Classic sends. Nothing here reaches the simulation but the usual 8-byte input
// (forward, turn, strafe, a head yaw relative to the legs), so Modern, Shooter and Classic
// players are on equal footing and the sim, rollback and checksums don't know which is
// which.
//
// Strafing (the sim's third motor, 70% of the walk; legs.rs `strafe_keys`): `walkKeys`
// turns a way to walk, relative to the legs, into the forward axis and strafe key that walk
// it: forward alone straight ahead or back, the strafe key alone square to the legs, and
// both between (35° to 145° off the legs). So the walker sets off the way the keys say at
// once, whatever the legs are doing, and the legs come round after:
// - Modern: the legs face the view whenever a walk key is down. W and S walk toward and
//   away from it, A and D step left and right of it, diagonals between.
// - Shooter: the legs turn to walk the way the keys say, forwards or backwards, whichever
//   turns them less and keeps the head within its reach; until they get there the walker
//   steps that way sideways (or on a diagonal), and the head keeps the aim.
//
// The view is a world heading (`aim`), turned by the mouse. Each tick the legs' next
// heading is predicted (the motors coast: last tick's turn × the motors' keep, plus what
// this tick's turn key adds, learnt as we go) and the head is sent as the aim less that
// heading, so the view stays put while the legs swing under it. The neck still stops at
// 120°: the view is held there, and the legs turn to follow it (Avara's maxYaw).
//
// W walks toward the view, A to its left, S back, D right (diagonals between). The legs
// walk forwards or backwards, whichever keeps the head within the neck's reach and needs
// the smaller turn (S never swings them round; A or D at most 90°). All keys up: no
// stride and no turn, unless the view is past `follow` from the legs.
//
// Steering, as fast as the motors allow (a skilled Classic player's keys, timed to the
// tick). The motor on the outside of the turn is always driven the way the walk goes; the
// inside one is driven against it (turning on the spot) while the turn still to make,
// less what the legs will coast through anyway, is more than `arc` × `spin`, and with it
// (full stride, the turn key shaded) inside `arc`. So the stride comes on as soon as the
// coast will carry the legs the rest of the way, not when they get there: the motors take
// 0.5 s to reach full speed, and every tick the stride waits is lost. Walking an arc (W
// held, the mouse sweeping), the legs steer ahead by the view's own turn over the coast,
// so they keep up with it instead of trailing it; small errors (`slack`) are left alone,
// as every turn of the legs costs stride.

/** Feel, in degrees. */
export const MODERN = {
  follow: 90, // no keys: the legs follow the view once it is further than this from them
  push: 115, // ...and turn flat out once it is this far (near the neck's 120°)
  arc: 2, // walking: full stride, the turn key shaded, while the turn still to make (less the coast) is within this
  spin: 1.5, // ...the turn key flat out past `arc`, and no stride past `spin` × `arc` (the legs turn on the spot)
  slack: 2, // walking: the legs leave errors this small alone (a jittery mouse would cost stride)
  lead: 1, // walking: how much of the mouse's turn of the view to steer ahead by (over the coast)
  band: 8, // no keys: the turn key is shaded within this of the heading wanted (as the bots' steer)
  neck: 110, // walking forwards or backwards: a way that puts the head past this isn't taken
  hyst: 20, // A or D alone: change between walking forwards and backwards only for this much less turn
  settle: 3, // no keys: following the view, the legs stop this far inside `follow`
};
const DEG = Math.PI / 180;
/** Shooter: Modern's feel, but the legs follow the view sooner with no keys down. */
export const SHOOTER = { ...MODERN, follow: 60, push: 100 };
/** The strafe motor's share of the walk (tuning.rs STRAFE_SHARE), and the way forward and
 *  strafe together walk, off the legs (35°). */
const STRAFE = 0.7, DIAG = Math.atan2(STRAFE, 1);
const NECK = (21845 / 65536) * 2 * Math.PI; // the simulation's MAX_YAW, 120°
const TAU = 2 * Math.PI;
const wrap = (a) => a - TAU * Math.round(a / TAU);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** The legs' push over Avara's (tuning.rs LEG_ACCEL_SCALE: f/(1-f) for Avara's 0.75 over the
 *  same for our LEG_MOTOR_FRICTION, 0.65). */
const LEG_ACCEL_SCALE = (0.75 / 0.25) / (0.65 / 0.35);
/** The motors' keep a tick at an elevation (avara.rs motor_friction): Avara's friction there,
 *  fa = 0.75 - |e - 1.7|/4, made ours (the one that settles at the same speed with the harder
 *  push, f = fa/(fa + scale·(1 - fa))), to the power R. */
const keepAt = (e) => {
  const fa = Math.max(1 / 65536, 0.75 - Math.abs(e - 1.7) / 4);
  return Math.pow(fa / (fa + LEG_ACCEL_SCALE * (1 - fa)), 25 / 96);
};
/** legs.rs drive: the turn the keys give, as the motors' difference (-2..2). */
function keyTurn(forward, turn) {
  const s = (v) => clamp(v, 0, 127) / 127;
  const fwd = s(forward), rev = s(-forward), left = s(turn), right = s(-turn);
  return (Math.max(fwd, left) - Math.max(rev, right)) - (Math.max(fwd, right) - Math.max(rev, left));
}

/**
 * The forward axis (-127..127) and strafe key (-1, 0, 1; + left) that walk the way `rel`
 * (radians off the legs, + left), as near as they can: forward alone within half of 35° of
 * straight ahead or back, else the strafe key with the forward axis shaded to walk exactly
 * that way (the sim walks forward f with a strafe key atan2(0.7, f) off the legs).
 */
export function walkKeys(rel) {
  const a = Math.abs(wrap(rel));
  if (a <= DIAG / 2) return { forward: 127, strafe: 0 };
  if (a >= Math.PI - DIAG / 2) return { forward: -127, strafe: 0 };
  const c = clamp(a, DIAG, Math.PI - DIAG);
  return { forward: Math.round(127 * clamp(STRAFE / Math.tan(c), -1, 1)), strafe: Math.sign(wrap(rel)) };
}

export function createModernControls() {
  const m = {
    aim: 0, // the view's world heading, radians (the simulation's: 0 faces +z, + toward +x)
    valid: false,
    sign: 1, // walking forwards (+1) or backwards (-1)
    moving: false,
    last: null, // the legs' heading at the last tick
    d0: 0, d1: 0, // the legs' turn in the last two ticks
    kd: 0, // the turn the keys gave last tick (keyTurn)
    moved: 0, // the mouse's turn of the view since the last tick
    vr: 0, // ...and its rate, a tick, smoothed (rising slowly, falling fast, so a jittery mouse reads as still)
    gain: 0.1 * DEG, // turn added a tick per unit of keyTurn, learnt (light 0.107°, medium 0.091°, heavy 0.063°)
    /** Forget the view (a respawn, or switching schemes): it starts again from the head. */
    reset() { m.valid = false; m.last = null; m.d0 = m.d1 = 0; m.kd = 0; m.moving = false; m.moved = m.vr = 0; },
    /** Starts the view where the head looks, if it isn't kept already. */
    start(heading, relDeg) { if (!m.valid) { m.aim = wrap(heading + relDeg * DEG); m.valid = true; } },
    /** The head's yaw relative to the legs at `heading`, degrees, within the neck. */
    rel(heading) { return clamp(wrap(m.aim - heading), -NECK, NECK) / DEG; },
    /** The mouse: turn the view by `dDeg` (+ left), the neck holding it within 120° of the legs. */
    mouse(dDeg, heading) {
      const r = clamp(wrap(m.aim - heading) + dDeg * DEG, -NECK, NECK);
      const was = m.aim;
      m.aim = wrap(heading + r);
      m.moved += wrap(m.aim - was);
    },
    /**
     * One tick: { forward, turn, strafe, rel } (rel in degrees, the yaw to send). `fwd` and
     * `left` are -1, 0 or 1 from the keys; `heading` the legs' now (radians), `elevation`
     * theirs; `ref` the heading the keys are relative to (the third-person camera's), or
     * null for the view; `centre` pulls the view toward the legs (look straight ahead);
     * `shooter` the Shooter scheme's legs (they turn to the way to walk).
     */
    tick({ fwd, left, heading, elevation, ref = null, centre = false, shooter = false }) {
      const F = shooter ? SHOOTER : MODERN;
      const keep = keepAt(elevation);
      // What the legs did last tick, and what the turn key did to it.
      const d = m.last === null ? 0 : wrap(heading - m.last);
      if (Math.abs(d) > 10 * DEG) { m.d0 = m.d1 = 0; m.kd = 0; } // a respawn or a teleport
      else {
        m.d0 = m.d1; m.d1 = d;
        if (Math.abs(m.kd) >= 0.5) m.gain += 0.3 * ((m.d1 - m.d0 * keep) / m.kd - m.gain);
        m.gain = clamp(m.gain, 0.005 * DEG, 0.5 * DEG);
      }
      m.last = heading;
      // The neck holds whatever the legs did.
      m.aim = wrap(heading + clamp(wrap(m.aim - heading), -NECK, NECK));
      if (centre) m.aim = wrap(heading + wrap(m.aim - heading) * 0.8348);
      const rel = wrap(m.aim - heading);
      // How far the legs will turn with the turn key let go (the motors' difference dies
      // away by `keep` a tick, whatever the forward key does), and the view's turn by then.
      const T = keep / Math.max(1e-6, 1 - keep);
      const coast = m.d1 * T;
      // (A flick counts as no faster than the legs can turn: they can't follow it any sooner.)
      const top = (2 * m.gain) / Math.max(1e-6, 1 - keep);
      const moved = clamp(m.moved, -top, top);
      const rising = moved * m.vr >= 0 && Math.abs(moved) > Math.abs(m.vr);
      m.vr += (moved - m.vr) * (rising ? 0.15 : 0.5);
      m.moved = 0;
      const steer = (want) => Math.round(clamp((wrap(want - heading) - coast) / (F.band * DEG), -1, 1) * 127);
      let forward = 0, turn = 0, strafe = 0;
      if (fwd || left) {
        // The way to walk.
        const way = wrap((ref ?? m.aim) + Math.atan2(left, fwd));
        let pick = { sign: 1, legs: m.aim }; // Modern: the legs face the view
        if (shooter) {
          // Shooter: the two ways the legs can point to walk it.
          const opts = [1, -1].map((sign) => {
            const legs = wrap(way + (sign < 0 ? Math.PI : 0));
            return { sign, legs, turn: Math.abs(wrap(legs - heading)), neck: Math.abs(wrap(m.aim - legs)) <= F.neck * DEG };
          });
          const ok = opts.some((o) => o.neck) ? opts.filter((o) => o.neck) : opts;
          pick = ok.reduce((a, b) => (b.turn < a.turn ? b : a));
          const same = ok.find((o) => o.sign === m.sign);
          if (m.moving && same && same !== pick && same.turn - pick.turn < F.hyst * DEG) pick = same;
        }
        m.sign = pick.sign;
        // The turn still to make once the legs have coasted, steering ahead of a turning view.
        const rem = (wrap(pick.legs - heading) + F.lead * m.vr * T - coast) / DEG;
        const a = Math.max(0, Math.abs(rem) - F.slack) / F.arc;
        // (legs.rs drive: forward f and turn t push the outside motor by max(f, t) and the
        // inside one by f - t: here the outside motor flat out, the inside one going from
        // full ahead at a = 0, through stopped at a = 1, to full reverse at a = spin.)
        turn = Math.round(Math.sign(rem) * Math.min(1, a) * 127);
        const stride = clamp((F.spin - a) / (F.spin - 1), 0, 1);
        // The keys that walk the way from where the legs will be this tick; the forward
        // axis gives way while the legs turn on the spot, the strafe key never has to.
        const k = walkKeys(way - (heading + m.d1 * keep));
        forward = Math.round(k.forward * stride);
        strafe = k.strafe;
        m.moving = true;
      } else {
        m.moving = false;
        // No keys: the legs follow only a view near the neck's stop.
        const a = Math.abs(rel) / DEG;
        // (They aim a little inside it, so they come to rest rather than hover on the line.)
        if (a > F.follow) turn = a >= F.push ? Math.sign(rel) * 127 : steer(m.aim - Math.sign(rel) * (F.follow - F.settle) * DEG);
      }
      // The head: the view less where the legs will be after this tick. (With a strafe key
      // the sim shades the forward key by 1/√(1 + f²), legs.rs strafe_keys.)
      m.kd = keyTurn(strafe ? Math.round(forward / Math.hypot(1, forward / 127)) : forward, turn);
      const next = heading + m.d1 * keep + m.gain * m.kd;
      const r = clamp(wrap(m.aim - next), -NECK, NECK);
      m.aim = wrap(next + r);
      return { forward, turn, strafe, rel: r / DEG, next };
    },
  };
  return m;
}
