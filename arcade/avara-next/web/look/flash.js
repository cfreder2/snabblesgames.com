// The renderer's own lights kept under the flash limit (WCAG 2.3.1, the general flash
// threshold): at most 3 flashes in any one second, a flash being a pair of opposite
// changes in brightness of a tenth or more. A level's own shaders are held to it when
// they're checked (shaderexpr.js flashing); these are the lights the renderer adds: a lamp
// switching and coming on, and the built-in effects. The simulation's lamps go on and off
// as the level's signals say, as often as they say; the lamp you see follows them no
// faster than this, so a level can't strobe one. (Only what's drawn is held back: the
// simulation is untouched.)

/** Flashes a second, at most. */
export const MAX_FLASH_HZ = 3;

/** The least time a lamp shows one state before it may show the other: two changes are a flash, so at most 2 a second. */
export const LAMP_HOLD = 0.25;

/** How far a lamp coming on dips as it stutters, as a fluorescent does: under a tenth of its light, too little to count as a flash. */
export const STUTTER_DEPTH = 0.07;

/** The hologram effect's shimmer: how often (under MAX_FLASH_HZ) and how deep (a share of its glow, far under a tenth). */
export const HOLO_SHIMMER = { hz: 2, depth: 0.03 };

/**
 * The lamps as drawn, from `lit` (each lamp's state at the start, 1 or 0). Returns
 * step(k, want, dt, t): lamp k's brightness now (0 to 1), given what the simulation says
 * (`want`), the frame's `dt` and the clock `t` (seconds). A new state shows once the last
 * one has shown for LAMP_HOLD; a lamp fades out fast and comes on over a quarter second,
 * with a shallow stutter for the first part of the way.
 */
export function lampLights(lit) {
  const target = lit.map((v) => Number(v ?? 1));
  const level = [...target];
  const held = target.map(() => LAMP_HOLD);
  return function step(k, want, dt, t) {
    want = Number(want);
    if (target[k] === undefined) { target[k] = want; level[k] = want; held[k] = LAMP_HOLD; }
    held[k] += dt;
    if (want !== target[k] && held[k] >= LAMP_HOLD) { target[k] = want; held[k] = 0; }
    const to = target[k];
    let v = level[k];
    v = to > v ? Math.min(to, v + dt * 4) : Math.max(to, v - dt * 14);
    level[k] = v;
    if (!(to > 0 && v < 1)) return v;
    return v < 0.6 && Math.sin(t * 60 + k * 7) <= 0.2 ? v * (1 - STUTTER_DEPTH) : v;
  };
}

/**
 * The scroll effect's bands: how many pass a point a second (each one a flash), at most
 * MAX_FLASH_HZ whatever the level's speed and width say.
 */
export const scrollRate = (speed, width) => Math.min(Math.abs(speed) / (width * 2), MAX_FLASH_HZ);
