// The walker's legs: each one finds its own footing, the pair step half a cycle apart,
// and turning on the spot walks the legs in opposite directions. This follows Avara's
// CWalkerActor::MoveLegs and ExtendLeg (Juri Munkki, MIT; see NOTICES.md), in floats.
// The simulation runs the same MoveLegs (crates/sim/src/legs.rs) and its feet decide how
// high the walker stands; fed those feet (s.legs, from an_hectors), this draws them where
// the simulation has them and only works out the knees. Without them (a walker the
// simulation doesn't know), it walks its own legs and feels for the ground itself.
//
// Avara ran its legs once per 64 ms frame. We run every 60 Hz tick and scale each step by
// the share of an Avara frame that passed, so the gait has the same rhythm.

const FRAME = 1 / 15.625; // one Avara frame, in seconds
const TAU = Math.PI * 2;

export const WALKER = {
  legSpace: 0.6, //   hips this far either side of the centre
  upper: 0.905, //    hip to knee
  lower: 1.15, //     knee to foot
  maxReach: 2.0,
  headAbove: 0.35, // the head sits this far above the hips
};

export class Gait {
  constructor(dims = WALKER) {
    this.d = dims;
    this.phase = 0; // in turns
    // Per leg, in the walker's own frame: x forward of the hip line, y relative to the
    // walker's position; world foot position; what it stands on.
    this.legs = [0, 1].map(() => ({ x: 0, y: 0, foot: [0, 0, 0], planted: true }));
    this.lastHeading = null;
  }

  /**
   * One update. s: { x, y, z, heading (rad, 0 is +z), stance (hip height, 0.9..1.75),
   * pitch (rad, positive up), dt (s) }. ground(x, z, top, reach) returns the height of the
   * first solid surface at or below `top` within `reach`, or null.
   *
   * Fed from the simulation (an_hectors), s also carries Avara's own numbers, and the gait
   * uses them instead of guessing from how the heading moved: distance (units per Avara
   * frame), headChange (turns per Avara frame), elevation (stance less crouch), headHeight
   * (hips above s.y, with the pitch term) and phase (the leg cycle, in turns). Then s.y is
   * Avara's location[1] (the sim's `ly`), not the feet. s.legs, if given, is the sim's two
   * feet (left, right): { at: [x, y, z] (where the leg's sensor felt, at the foot's height),
   * planted }; the feet are drawn there, and `ground` isn't asked.
   *
   * Returns { hips, knees, feet, head, groundY }: world positions; groundY is the highest
   * footing found, for the body to stand on.
   */
  step(s, ground) {
    const d = this.d;
    const f = Math.min(4, s.dt / FRAME); // how many Avara frames passed
    const ease = 1 - Math.pow(0.5, f); // "halfway there" per frame
    const sin = Math.sin(s.heading), cos = Math.cos(s.heading);
    if (this.lastHeading === null) this.lastHeading = s.heading;
    let turn = s.heading - this.lastHeading;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.lastHeading = s.heading;
    const real = s.distance !== undefined;
    // Speeds in Avara's per-frame units.
    const distance = real ? s.distance : (s.speed ?? 0) * FRAME;
    const headChange = real ? s.headChange ?? 0 : turn / TAU / Math.max(f, 1e-6);
    const elevation = s.elevation ?? s.stance;
    // Avara: headHeight = elevation + viewPitch * 0.01, where a positive viewPitch looks
    // DOWN (MRotateX tilts the forward axis down), so looking down lifts the hips a
    // centimetre a degree and looking up lowers them. Our pitch is positive up.
    const headHeight = s.headHeight ?? elevation - (s.pitch ?? 0) * (180 / Math.PI) * 0.01;
    const t = d.legSpace * 18 * headChange;
    const speeds = [distance - t, distance + t];
    const absAvg = Math.abs(speeds[0]) + Math.abs(speeds[1]);
    const phaseChange = (Math.sqrt(absAvg) * 0.91) / elevation;
    if (real && s.phase !== undefined) this.phase = s.phase;
    else this.phase += (phaseChange / 10) * f;

    let groundY = -Infinity;
    const feet = [], hips = [], knees = [];
    for (let i = 0; i < 2; i++) {
      const leg = this.legs[i], speed = speeds[i];
      leg.x -= (speed / 4) * f;
      let radius = phaseChange ? speed / phaseChange : speed;
      const phase = this.phase + i * 0.5; // the other leg, half a cycle on
      const targetX = -Math.cos(phase * TAU) * radius;
      radius = Math.abs(radius);
      const targetY = s.y - elevation / 16 + Math.sin(phase * TAU) * radius;
      const side = i ? d.legSpace : -d.legSpace;
      const sim = s.legs?.[i];
      if (sim) {
        // The simulation's foot.
        leg.foot = [sim.at[0], sim.at[1], sim.at[2]];
        leg.planted = sim.planted;
        leg.y = sim.at[1] - s.y;
        leg.x = targetX;
        if (sim.planted) groundY = Math.max(groundY, sim.at[1]);
      } else {
        // Feel for the ground beside this hip, halfway between where the foot is and where
        // it's going.
        const fwd = (targetX + leg.x) / 2;
        const ox = s.x + fwd * sin - side * cos, oz = s.z + fwd * cos + side * sin;
        const top = s.y + 0.2 + elevation / 2;
        const reach = Math.min(elevation + 0.2, top);
        const g = ground(ox, oz, top, reach);
        const floor = g ?? top - reach;
        groundY = Math.max(groundY, floor);
        // Ease the foot's height toward its target; on the ground it plants, in the air it
        // swings forward.
        let y = leg.y + s.y;
        y += (targetY - y) * ease;
        if (y > floor) {
          leg.x += (targetX - leg.x) * ease;
          leg.planted = false;
        } else {
          leg.x += (targetX - speed - leg.x) * ease;
          y = floor;
          leg.planted = true;
        }
        leg.y = y - s.y;
        leg.foot = [ox, y, oz];
      }
      // The knee, from hip to foot with the real segment lengths, bending back.
      const hip = [s.x - side * cos, s.y + headHeight, s.z + side * sin];
      const fx = leg.foot[0] - hip[0], fy = leg.foot[1] - hip[1], fz = leg.foot[2] - hip[2];
      let len = Math.hypot(fx, fy, fz);
      const scale = len > d.maxReach ? d.maxReach / len : 1;
      len = Math.min(len, d.maxReach);
      const foot = [hip[0] + fx * scale, hip[1] + fy * scale, hip[2] + fz * scale];
      const along = ((d.upper * d.upper - d.lower * d.lower) / len + len) / 2;
      const out = Math.sqrt(Math.max(0, d.upper * d.upper - along * along));
      const ux = fx * scale / len, uy = fy * scale / len, uz = fz * scale / len;
      // "Back" is the walker's -forward, made square to the hip-foot line.
      let bx = -sin, by = 0, bz = -cos;
      const dot = bx * ux + by * uy + bz * uz;
      bx -= dot * ux; by -= dot * uy; bz -= dot * uz;
      const bl = Math.hypot(bx, by, bz) || 1;
      const knee = [hip[0] + ux * along + (bx / bl) * out, hip[1] + uy * along + (by / bl) * out, hip[2] + uz * along + (bz / bl) * out];
      hips.push(hip); knees.push(knee); feet.push(foot);
    }
    return { hips, knees, feet, head: [s.x, s.y + headHeight + d.headAbove, s.z], groundY, planted: this.legs.map((l) => l.planted) };
  }
}
