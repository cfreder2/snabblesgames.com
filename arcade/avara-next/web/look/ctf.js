// Capture the flag's part of the game (ours), drawn when the level's mode is "ctf":
//
// - The flags in the world: a pole and a waving cloth in the team's colour, standing where
//   the flag lies, or on the back of the HECTOR carrying it. Each goal is a ring of the
//   team's colour painted on the floor.
// - The mode bar: the captures each way and how many win, the clock, and where your
//   own flag is.
// - Markers: both flags (yours while it is away from home, the enemy's always) and your
//   goal while you carry the enemy flag.
// - The end card.
//
// It reads Match.game() and the HECTORs; it changes nothing.
import * as THREE from "three/webgpu";
import { project, edgeArrow, label } from "./marks.js";

const rgbOf = (hex) => { const c = new THREE.Color(hex); return `${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)}`; };

/** A flag on its pole: 2.4 m of steel and a 1.1 × 0.7 m cloth. The group's origin is the pole's foot. */
export function makeFlag(hex) {
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardNodeMaterial({ color: 0xb8c0c8, roughness: 0.35, metalness: 0.7 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 8).translate(0, 1.2, 0), steel);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8).translate(0, 2.43, 0), steel);
  const geo = new THREE.PlaneGeometry(1.1, 0.7, 12, 4).translate(0.55, 2.0, 0);
  const rest = Float32Array.from(geo.attributes.position.array);
  const cloth = new THREE.Mesh(geo, new THREE.MeshStandardNodeMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.35, roughness: 0.8, side: THREE.DoubleSide }));
  for (const m of [pole, knob, cloth]) { m.castShadow = true; m.receiveShadow = true; group.add(m); }
  /** The cloth's wave, at time t (seconds); faster while it's carried. */
  group.userData.wave = (t, fast) => {
    const p = geo.attributes.position.array, k = fast ? 9 : 4.5, amp = fast ? 0.12 : 0.07;
    for (let i = 0; i < p.length; i += 3) {
      const x = rest[i]; // 0 at the pole, 1.1 at the free edge
      p[i + 2] = Math.sin(x * 5 - t * k) * amp * x + (fast ? -0.18 * x * x : 0);
      p[i + 1] = rest[i + 1] - (fast ? 0.05 * x : 0);
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
  };
  return group;
}

/** A goal: a ring of paint on the floor, r metres across the middle. */
function makeGoal(hex, r) {
  const paint = new THREE.MeshStandardNodeMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.25, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.2, r - 0.35), r, 48).rotateX(-Math.PI / 2), paint);
  ring.receiveShadow = true;
  ring.layers.set(1); // paint on the floor: the floor's mirror skips it
  return ring;
}

/**
 * The world's part: flags and goals. scene; teamColor. Returns { update(gs, carrierObject(slot), t) }:
 * carrierObject gives the walker's object (whose origin is the head, facing +z) for a slot,
 * or null when it isn't drawn (your own walker in the cockpit view, or out of sight).
 */
export function buildCtfWorld(scene, gs0, teamColor) {
  const flags = [null, makeFlag(teamColor(1)), makeFlag(teamColor(2))];
  for (const t of [1, 2]) {
    scene.add(flags[t]);
    const g = gs0.goals[t];
    if (g.r > 0) { const ring = makeGoal(teamColor(t), g.r); ring.position.set(g.at[0], g.at[1] + 0.012, g.at[2]); scene.add(ring); }
  }
  function update(gs, carrierObject, t) {
    for (const team of [1, 2]) {
      const f = gs.flags[team], obj = flags[team];
      if (f.state === 1) {
        const host = carrierObject(f.carrier);
        obj.visible = !!host;
        if (host) {
          if (obj.parent !== host) host.add(obj);
          // Worn on the back: a shorter pole from just under the hull, leaning back a little.
          obj.position.set(0, -0.35, -0.6);
          obj.rotation.set(-0.15, Math.PI / 2, 0);
          obj.scale.setScalar(0.7);
        }
      } else {
        if (obj.parent !== scene) scene.add(obj);
        obj.visible = true;
        obj.position.set(f.at[0], f.at[1], f.at[2]);
        obj.scale.setScalar(1);
        obj.rotation.set(f.state === 3 ? 0.5 : 0, t * (f.state === 3 ? 6 : 0), 0);
      }
      obj.userData.wave(t, f.state === 1);
    }
  }
  return { update };
}

export function flagState(gs, team, me, name) {
  const mine = gs.flags[team], theirs = gs.flags[3-team];
  if (theirs.state === 1 && theirs.carrier === me) {
    return gs.needHome && mine.state !== 0 ? "Carrying flag   ·   Return yours to score" : "Carrying flag   ·   Reach your goal";
  }
  const home = mine.state === 0 ? "Home" : mine.state === 1 ? name(mine.carrier) : mine.state === 3 ? "In flight" : "Dropped";
  const away = theirs.state === 0 ? "Home" : theirs.state === 1 ? name(theirs.carrier) : theirs.state === 3 ? "In flight" : "Dropped";
  return "Ours   " + home + "     /     Theirs   " + away;
}

export function flagMarks({ camera, gs, hectors, ctx, W, H, dpr, inset, hidden, team, teamColor, me }) {
    const foe = 3-team, mine = gs.flags[team], theirs = gs.flags[foe];
    // ----- markers -----
    if (hidden || gs.phase === 2) return;
    const where = (f) => {
      if (f.state !== 1) return [f.at[0], f.at[1] + 3.0, f.at[2]];
      if (f.carrier === me) return null;
      const h = [...hectors.values()].find((x) => x.slot === f.carrier);
      return h ? [h.x, h.y + h.eye + 1.4, h.z] : null;
    };
    const mark = (at, rgb, text, tag) => {
      const p = project(camera, at[0], at[1], at[2], W, H, inset);
      if (p.on) {
        const al = p.d < 8 ? Math.max(0, (p.d - 3) / 5) : 0.95;
        if (al <= 0) return;
        flagIcon(ctx, p.x, p.y, 7 * dpr, rgb, al, dpr);
        label(ctx, text ?? `${Math.round(p.d)} m`, p.x, p.y + 16 * dpr, 9, rgb, al * 0.9, dpr);
      } else {
        edgeArrow(ctx, p.x, p.y, p.angle, 12 * dpr, rgb, 0.85, dpr);
        label(ctx, tag, p.x - Math.cos(p.angle) * 17 * dpr, p.y - Math.sin(p.angle) * 17 * dpr, 10, rgb, 0.95, dpr, "700");
      }
    };
    const mineAt = mine.state !== 0 ? where(mine) : null;
    if (mineAt) mark(mineAt, rgbOf(teamColor(team)), mine.state === 1 ? null : "RETURN", "YOURS");
    const theirsAt = where(theirs);
    if (theirsAt) mark(theirsAt, rgbOf(teamColor(foe)), theirs.state === 0 ? null : theirs.state === 1 ? null : "TAKE", "THEIRS");
    if (theirs.state === 1 && theirs.carrier === me) {
      const g = gs.goals[team];
      mark([g.at[0], g.at[1] + 2.5, g.at[2]], rgbOf(teamColor(team)), "GOAL", "GOAL");
    }
  }
/** A flag icon: a pole and a pennant. */
export function flagIcon(ctx, x, y, s, rgb, a, dpr) {
  ctx.lineWidth = 3 * dpr;
  ctx.strokeStyle = `rgba(0,0,0,${0.55 * a})`;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.6, y + s);
  ctx.lineTo(x - s * 0.6, y - s);
  ctx.lineTo(x + s, y - s * 0.45);
  ctx.lineTo(x - s * 0.6, y + s * 0.1);
  ctx.stroke();
  ctx.fillStyle = `rgba(${rgb},${a})`;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.6, y - s);
  ctx.lineTo(x + s, y - s * 0.45);
  ctx.lineTo(x - s * 0.6, y + s * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = `rgba(233,238,246,${a})`;
  ctx.fillRect(x - s * 0.6 - dpr, y - s, 2 * dpr, 2 * s);
}
