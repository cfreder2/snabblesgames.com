// Proximity voice: the rules of who hears whom, and how. Pure, no audio and no network,
// so tools/voice_check.mjs can test it in node. web/voice.js turns the answers into sound.
//
// Channels: NEAR is your own voice in the air, heard by anyone close enough, either team.
// RADIO goes to your whole team wherever they are, flat and crackly, but people standing
// next to you (enemies too) still hear you say it. The dead and the watchers talk among
// themselves; the living never hear them. While you fly a scout your ears ride on it.

export const CH = { NONE: 0, NEAR: 1, RADIO: 2 };

export const VOICE = {
  NEAR: 5, //       full volume inside this many units
  FAR: 45, //       silent past this
  WALL: 0.55, //    something solid in the way shortens the range to this share...
  WALL_LOWPASS: 700, // ...and muffles it to this many Hz
  AIR_LOWPASS: [16000, 3500], // open air: bright up close, duller at the edge
  RADIO_CARRY: 0.5, // talking on the radio still carries this share of FAR through the air
  SEND_MARGIN: 1.2, // send to a peer a little beyond hearing, so voices fade in, not pop
};

/** Listener and speaker states: -1 watching, 0 dead, 1 alive, 2 alive and flying a scout. */
export const STATE = { WATCH: -1, DEAD: 0, ALIVE: 1, SCOUTING: 2 };

/**
 * How listener `l` hears speaker `s` talking on channel `ch`.
 * l: { slot, team, state, x, y, z }   s: { slot, team, state, x, y, z, clear }
 * (`clear` is true when nothing solid stands between l's ears and s's mouth.)
 * Returns null when l can't hear it, else { gain 0..1, lowpass Hz, spatial, radio }.
 */
export function hear(l, s, ch) {
  if (!ch || l.slot === s.slot) return null;
  const lAlive = l.state >= STATE.ALIVE, sAlive = s.state >= STATE.ALIVE;
  if (!sAlive) return lAlive ? null : { gain: 0.8, lowpass: 20000, spatial: false, radio: false };
  if (ch === CH.RADIO && l.team === s.team && l.state !== STATE.WATCH) return { gain: 0.9, lowpass: 20000, spatial: false, radio: true };
  if (l.state === STATE.WATCH) return { gain: 0.5, lowpass: 20000, spatial: false, radio: ch === CH.RADIO };
  const d = Math.hypot(s.x - l.x, s.y - l.y, s.z - l.z);
  let far = VOICE.FAR * (ch === CH.RADIO ? VOICE.RADIO_CARRY : 1);
  if (!s.clear) far *= VOICE.WALL;
  if (d >= far) return null;
  const t = Math.max(0, (d - VOICE.NEAR) / (far - VOICE.NEAR));
  const [bright, dull] = VOICE.AIR_LOWPASS;
  const lowpass = s.clear ? bright + (dull - bright) * Math.min(1, d / VOICE.FAR) : VOICE.WALL_LOWPASS;
  return { gain: (1 - t) * (1 - t), lowpass, spatial: true, radio: false };
}

/**
 * Whether a speaker should send audio to a peer at all: hearing range with a margin and
 * walls ignored (the speaker can't see the peer's ears). Every client knows every
 * position, so each one decides this alone, with nothing extra on the wire.
 */
export function worthSending(peer, me, ch) {
  if (!ch) return false;
  const far = { ...me, clear: true };
  if (hear(peer, far, ch)) return true;
  if (peer.state < STATE.ALIVE || me.state < STATE.ALIVE) return false;
  const d = Math.hypot(me.x - peer.x, me.y - peer.y, me.z - peer.z);
  return d < VOICE.FAR * (ch === CH.RADIO ? VOICE.RADIO_CARRY : 1) * VOICE.SEND_MARGIN;
}

/** World (x right, y up, z ahead at yaw 0) to Web Audio (x right, y up, -z ahead). */
export const toAudio = (x, y, z) => [x, y, -z];
export const facing = (yaw) => [Math.sin(yaw), 0, -Math.cos(yaw)];
