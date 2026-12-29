// The simulation, loaded from sim.wasm. Works in browsers, Electron, Capacitor and Node.
// The renderer only reads from it; everything that matters happens inside.
//
// If the simulation ever panics, the instance is dead: a panic aborts the call midway
// (sim.wasm is built with panic = "abort"), leaving its state half changed. From then on
// `sim.failed` holds the error (its message is what the simulation said), every call on the
// Sim or any of its Matches throws that error, and `sim.onfail(error)` is called once if
// set. Show it and offer a reload; a fresh loadSim gives a working instance.

/** The layout of sim.wasm's exports this file reads (crates/sim-wasm `ABI`). A sim.wasm
 *  with another is refused: the game files are out of date. */
export const ABI = 2;
/** What a page shows when sim.wasm and this file don't match. */
export const OUT_OF_DATE = "the game files are out of date: reload";

export const RENDER_STRIDE = 16;
export const SOLID_STRIDE = 7;
export const EVENT_STRIDE = 6;
export const PLAYER_STRIDE = 18;
/** Floats before the sites in an_game. */
export const GAME_HEAD = 48;
export const BLOCK_STRIDE = 9;
export const VOICE_STRIDE = 6;
export const HECTOR_STRIDE = 33;
export const SCOUT_STRIDE = 13;
export const SPOT_STRIDE = 6;
export const RADAR_STRIDE = 6;
export const HUD_STRIDE = 51;
export const RESULT_LEN = 5;

// Entity kinds by code, as `Kind::code` in crates/sim/src/world.rs numbers them.
export const KIND = {
  1: "hector", 2: "plasma", 3: "grenade", 4: "missile", 5: "ufo", 6: "turret", 7: "drone",
  8: "goody", 9: "door", 10: "area", 11: "teleporter", 12: "spawn", 13: "counter", 14: "and",
  15: "timer", 16: "text", 17: "mover", 18: "zone", 19: "crate", 20: "scout",
};

// One byte of buttons. The sim acts on the press edge for the arm keys, scout and boost;
// FIRE follows Avara's click-or-hold rule; JUMP gathers while held and leaps on release.
// DOWN only matters while flying the scout. SCOUT_LOOK says the yaw and pitch sent are
// the scout's own look (a world heading, the whole turn), not the head's.
export const BTN = { FIRE: 1, ARM_GRENADE: 2, ARM_MISSILE: 4, JUMP: 8, DOWN: 16, BOOST: 32, SCOUT_LOOK: 64, SCOUT: 128 };

/** Angle units: 65,536 to a full turn. */
export const ANG = 65536;
/** Stance is sent as a signed byte: metres = 1.7 + s * STANCE_STEP. */
export const STANCE_STEP = 420 / 65536;
export const STANCE = { min: 0.9, best: 1.7, max: 1.75 };
export const stanceByte = (m) => Math.max(-128, Math.min(8, Math.round((m - STANCE.best) / STANCE_STEP)));
/** What a scout nobody flies does (crates/sim/src/scout.rs `mode`): Avara's scout orders. */
export const SCOUT_MODE = { STAY: 0, FOLLOW: 1, LEAD: 2, LEFT: 3, RIGHT: 4, HOME: 5 };
/** A stance byte of SCOUT_ORDER + mode orders the scout to that mode instead (input.rs);
 *  the stance holds that tick. Sent for one tick. */
export const SCOUT_ORDER = 120;
/** A stance byte of AWAY says the person isn't in the match yet (input.rs): not clicked in,
 *  or in the menu or the results. The walker stands and keeps its spawn protection. */
export const AWAY = 127;

/**
 * Packs an input into the 64-bit form the simulation and the network use (8 bytes):
 * forward i8, turn i8 (+ turns the heading toward +x), head yaw relative to the legs i16
 * and pitch i16 (angle units, up positive), stance i8, buttons u8. `strafe` (+ steps left,
 * - right, only its sign counts) rides in the pitch's top two bits, XORed with its sign
 * (01 left, 10 right), as crates/sim/src/input.rs packs it; with SCOUT_LOOK the pitch is
 * the scout's, all 16 bits, and there is no strafe.
 */
export function packInput({ forward = 0, turn = 0, yaw = 0, pitch = 0, stance = 0, buttons = 0, strafe = 0 }) {
  let p = pitch & 0xffff;
  if (!(buttons & BTN.SCOUT_LOOK)) p = (Math.max(-8192, Math.min(8191, pitch)) & 0xffff) ^ ((strafe > 0 ? 1 : strafe < 0 ? 2 : 0) << 14);
  const lo = (forward & 0xff) | ((turn & 0xff) << 8) | ((yaw & 0xffff) << 16);
  const hi = p | ((stance & 0xff) << 16) | ((buttons & 0xff) << 24);
  return (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0);
}

/**
 * A relay command as bytes (crates/sim/src/seats.rs `Command`; docs/DESIGN.md, "Seats"):
 *   { join: { peer, name, hull?, skill? } }  a person joins (peer: who they are to the relay,
 *       not 0; hull 0-2 or the seat's; skill 0 easy .. 3000 ace, or the median)
 *   { leave: peer }                          the person with that peer id leaves
 *   { leaveSlot: slot }                      whoever sits in that slot leaves
 *   { hull: { peer, hull } }                 that person comes back in this hull (0-2)
 * Every peer applies it just before the tick the relay stamps it with.
 */
export function encodeCommand(c) {
  if (c.join) {
    const { peer, name = "", hull = 255, skill = 0xffff, team } = c.join;
    let nb = enc.encode(name);
    if (nb.length > 255) nb = enc.encode(name.slice(0, 63));
    // The team asked for, only when there is one (seats.rs Command::encode).
    const teamed = Number.isInteger(team);
    const b = new Uint8Array(9 + nb.length + (teamed ? 1 : 0)), v = new DataView(b.buffer);
    b[0] = 1; v.setUint32(1, peer >>> 0, true); b[5] = hull ?? 255; v.setUint16(6, skill ?? 0xffff, true); b[8] = nb.length; b.set(nb, 9);
    if (teamed) b[9 + nb.length] = team & 0xff;
    return b;
  }
  if (c.leave !== undefined) { const b = new Uint8Array(5); b[0] = 2; new DataView(b.buffer).setUint32(1, c.leave >>> 0, true); return b; }
  if (c.leaveSlot !== undefined) return new Uint8Array([3, c.leaveSlot & 0xff]);
  if (c.hull) { const b = new Uint8Array(6); b[0] = 4; new DataView(b.buffer).setUint32(1, c.hull.peer >>> 0, true); b[5] = c.hull.hull & 0xff; return b; }
  throw new Error("unknown command");
}

export async function loadSim(source) {
  const bytes = source instanceof ArrayBuffer || ArrayBuffer.isView(source)
    ? source
    : await (await fetch(source ?? new URL("./sim.wasm", import.meta.url))).arrayBuffer();
  let instance;
  try {
    ({ instance } = await WebAssembly.instantiate(bytes, {}));
  } catch (e) {
    // A module that wants imports this file doesn't give is another build.
    if (e instanceof WebAssembly.LinkError) throw new Error(OUT_OF_DATE, { cause: e });
    throw e;
  }
  const sim = new Sim(instance.exports);
  // Which build this is: peers in one match must all run the same simulation.
  try {
    const d = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    sim.build = [...d.slice(0, 8)].map((x) => x.toString(16).padStart(2, "0")).join("");
    // For the lobby: Quick Join asks for a match on this build (net.js lobby).
    if (typeof globalThis === "object" && !globalThis.avaraSimBuild) globalThis.avaraSimBuild = sim.build;
  } catch { sim.build = "unknown"; }
  return sim;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

/**
 * The exports, each function wrapped: once the instance has failed every call throws its
 * error; an exception out of the module (a trap: a panic, or the stack running out) fails
 * it. Anything else (a TypeError: the caller's arguments, refused before the module runs)
 * does no harm and is passed on.
 */
function guard(raw, sim) {
  const x = {};
  for (const [k, f] of Object.entries(raw)) {
    if (typeof f !== "function") { x[k] = f; continue; }
    x[k] = (...a) => {
      if (sim.failed) throw sim.failed;
      try { return f(...a); } catch (e) {
        if (!(e instanceof WebAssembly.RuntimeError || e instanceof RangeError || e?.name === "InternalError")) throw e;
        throw sim.die(e, raw);
      }
    };
  }
  return x;
}

export class Sim {
  constructor(raw) {
    const abi = typeof raw.an_abi === "function" ? raw.an_abi() : 0;
    if (abi !== ABI) {
      const e = new Error(OUT_OF_DATE);
      e.abi = { wasm: abi, js: ABI };
      throw e;
    }
    /** The error that stopped this instance (see the top of this file), or null. */
    this.failed = null;
    /** Called once, with that error, when the instance stops. */
    this.onfail = null;
    this.abi = abi;
    const v = raw.an_version();
    this.version = `${v >> 16}.${(v >> 8) & 255}.${v & 255}`;
    this.x = guard(raw, this);
  }
  /** Marks the instance dead after `e` escaped a call, and returns the error to throw. */
  die(e, raw) {
    if (this.failed) return this.failed;
    let said = "";
    try { said = dec.decode(new Uint8Array(raw.memory.buffer, raw.an_panic(), raw.an_panic_len())); } catch {}
    const err = new Error(`the simulation stopped: ${said || e?.message || e}`, { cause: e });
    err.panic = said;
    this.failed = err;
    if (typeof this.onfail === "function") {
      try { this.onfail(err); } catch (h) { console.error(h); }
    }
    return err;
  }
  f32(ptr, len) {
    return new Float32Array(this.x.memory.buffer, ptr, len).slice();
  }
  bytes(ptr, len) {
    return new Uint8Array(this.x.memory.buffer, ptr, len).slice();
  }
  /** Starts a match; returns a Match. */
  start(levelJson, seed = 1n) {
    const data = enc.encode(typeof levelJson === "string" ? levelJson : JSON.stringify(levelJson));
    const p = this.x.an_alloc(data.length);
    new Uint8Array(this.x.memory.buffer, p, data.length).set(data);
    const h = this.x.an_new(p, data.length, BigInt(seed));
    this.x.an_free(p, data.length);
    if (h < 0) throw new Error(dec.decode(this.bytes(this.x.an_error(), this.x.an_error_len())));
    return new Match(this, h);
  }
}

export class Match {
  constructor(sim, h) {
    this.sim = sim;
    this.x = sim.x;
    this.h = h;
  }
  addPlayer(team, botSkill = -1) { return this.x.an_add_player(this.h, team, botSkill); }
  /**
   * Applies a relay command now, before the next step (see encodeCommand). Returns the
   * seat it concerned, or -1.
   */
  command(c) {
    const data = c instanceof Uint8Array ? c : encodeCommand(c);
    const p = this.x.an_alloc(data.length);
    new Uint8Array(this.x.memory.buffer, p, data.length).set(data);
    const r = this.x.an_command(this.h, p, data.length);
    this.x.an_free(p, data.length);
    return r;
  }
  /** A person joins and takes a bot's seat; returns their slot. */
  join({ peer, name, hull, skill, team }) { return this.command({ join: { peer, name, hull, skill, team } }); }
  /** The person with this peer id leaves; a bot takes the seat. */
  leave(peer) { return this.command({ leave: peer }); }
  /** Whoever sits in `slot` leaves (people only). */
  leaveSlot(slot) { return this.command({ leaveSlot: slot }); }
  /** The seat of the person with this peer id, or -1. */
  slotOf(peer) { return this.x.an_slot_of(this.h, peer); }
  /** The peer id of the person in `slot` (0 if the relay hasn't named them). */
  peerOf(slot) { return this.x.an_peer_of(this.h, slot); }
  /** Names a person seated at the start with their peer id, before the first tick. */
  setPeer(slot, peer) { this.x.an_set_peer(this.h, slot, peer); }
  /** A person seated at the start: their callsign, before the first tick. */
  setName(slot, name) {
    const b = enc.encode(String(name).slice(0, 24)), p = this.x.an_alloc(Math.max(1, b.length));
    new Uint8Array(this.x.memory.buffer, p, b.length).set(b);
    this.x.an_set_name(this.h, slot, p, b.length);
    this.x.an_free(p, Math.max(1, b.length));
  }
  /** The name in the nth seat event (19: joined or left) this tick. */
  rosterName(n) { return this.str(this.x.an_roster_name(this.h, n)); }
  /** 0 light, 1 medium, 2 heavy: applies from the next spawn. */
  setHull(slot, hull) { this.x.an_set_hull(this.h, slot, hull); }
  setInput(slot, input) { this.x.an_set_input(this.h, slot, typeof input === "bigint" ? input : packInput(input)); }
  step(n = 1) { this.x.an_step(this.h, n); }
  get tick() { return this.x.an_tick(this.h); }
  get checksum() { return BigInt.asUintN(64, this.x.an_checksum(this.h)); }
  get levelHash() { return BigInt.asUintN(64, this.x.an_level_hash(this.h)); }
  get levelName() { return dec.decode(this.sim.bytes(this.x.an_level_name(this.h), this.x.an_bytes_len(this.h))); }
  get playerTeam() { return this.x.an_level_player_team(this.h); }
  get lives() { return this.x.an_level_lives(this.h); }
  /** A mission's marker count, { got, of } (Training Grounds' 'A's), or null on a level without one. */
  get goal() { const v = this.x.an_goal ? this.x.an_goal(this.h) : 0; return v ? { got: v >>> 16, of: v & 0xffff } : null; }
  /** "running", "won" or "lost". A game mode's end (game().phase 2) reads as "won". */
  get mission() { return ["running", "won", "lost"][this.x.an_mission(this.h)]; }
  /** The match is over: a mode decided it or the mission ended. Nothing scores, hurts,
   *  respawns or fires from then on; the world still steps (bodies settle, clocks run). */
  get over() { return this.x.an_mission(this.h) !== 0; }
  /**
   * How it ended: { over, mission: "running" | "won" | "lost", endTick, team, slot }. team:
   * the winning team (0 none or a draw; a won mission, the players' team). slot: the winner
   * in a free-for-all deathmatch, else null.
   */
  /** The winning team once over (0 none, a draw, or still playing). In a free-for-all
   *  deathmatch each seat is its own team, 10 + slot; the seat is result().slot. */
  get winner() { return this.result().team; }
  /** The error that stopped the simulation (sim.failed), or null. */
  get failed() { return this.sim.failed; }
  result() {
    const v = this.sim.f32(this.x.an_result(this.h), RESULT_LEN);
    return { over: v[0] === 1, mission: ["running", "won", "lost"][v[1]], endTick: v[2], team: v[3], slot: v[4] === 255 ? null : v[4] };
  }
  /** Every living HECTOR, HECTOR_STRIDE floats each: see an_hectors. */
  hectors() {
    const v = this.sim.f32(this.x.an_hectors(this.h), this.x.an_out_len(this.h));
    const out = [];
    for (let i = 0; i + HECTOR_STRIDE <= v.length; i += HECTOR_STRIDE) {
      out.push({
        id: v[i], slot: v[i + 1], team: v[i + 2], hull: v[i + 3], x: v[i + 4], y: v[i + 5], z: v[i + 6],
        heading: v[i + 7], headYaw: v[i + 8], pitch: v[i + 9], ly: v[i + 10], stance: v[i + 11], crouch: v[i + 12],
        elevation: v[i + 13], headHeight: v[i + 14], distance: v[i + 15], headChange: v[i + 16], phase: v[i + 17],
        grounded: v[i + 18] === 1, armed: v[i + 19], eye: v[i + 20], shields: v[i + 21], scouting: v[i + 22] === 1, lock: v[i + 23],
        // The sim's feet (left, right): where each leg's sensor felt, the foot's height, planted.
        legs: [0, 1].map((k) => ({ at: [v[i + 24 + 4 * k], v[i + 25 + 4 * k], v[i + 26 + 4 * k]], planted: v[i + 27 + 4 * k] === 1 })),
        // Spawn protection: ticks left in which weapons can't hurt it (0 none; firing ends it).
        protect: v[i + 32],
      });
    }
    return out;
  }
  /** What one player's HUD shows, HUD_STRIDE floats: see an_hud. */
  hud(slot) {
    const v = this.sim.f32(this.x.an_hud(this.h, slot), HUD_STRIDE);
    return {
      alive: v[0] === 1, shields: v[1], maxShields: v[2], energy: v[3], maxEnergy: v[4], guns: [v[5], v[6]],
      fullGun: v[7], activeGun: v[8], grenades: v[9], missiles: v[10], boosters: v[11], lives: v[12], score: v[13],
      armed: v[14], lock: v[15], lockAt: [v[16], v[17], v[18]],
      gunHit: [{ dist: v[19], target: v[20] === 1 }, { dist: v[21], target: v[22] === 1 }],
      grenadeAt: [v[23], v[24], v[25]], smartDist: v[26], eye: [v[27], v[28], v[29]], eyeYaw: v[30], eyePitch: v[31],
      boostLeft: v[32], scouting: v[33] === 1, heading: v[34], headYaw: v[35], time: v[36], gunSide: v[37], gunFwd: v[38],
      lockLine: v[40], smartOn: v[41], grenadeHits: v[42], grenadeDir: [v[43], v[44], v[45]], vel: [v[46], v[47], v[48]],
      outLeft: v[49],
      // Spawn protection: ticks left in which weapons can't hurt it (0 none; firing ends it).
      protect: v[50],
    };
  }
  /**
   * The grenade sight for the frame being drawn: where `slot`'s armed grenade lands if
   * thrown from a head at `head` [x,y,z] turned to `yaw` (world, rad) and `pitch` (rad, up),
   * the walker moving at `vel` [x,y,z] a tick, flown by the simulation's own maths. { at: [x,y,z], dir: [x,y,z], hits: target id or 0 },
   * or null with no grenade armed.
   */
  grenadeSight(slot, head, yaw, pitch, vel) {
    const p = this.x.an_grenade_sight(this.h, slot, head[0], head[1], head[2], yaw, pitch, vel[0], vel[1], vel[2]);
    const v = this.sim.f32(p, 7);
    if (v[0] === 0 && v[1] === 0 && v[2] === 0 && v[3] === 0 && v[4] === 0 && v[5] === 0) return null;
    return { at: [v[0], v[1], v[2]], dir: [v[3], v[4], v[5]], hits: v[6] };
  }
  /** One player's scout: see an_scout. out 0 none, 1 not flown, 2 flown; mode SCOUT_MODE. */
  scout(slot) {
    const v = this.sim.f32(this.x.an_scout(this.h, slot), SCOUT_STRIDE);
    return { out: v[0], pos: [v[1], v[2], v[3]], yaw: v[4], pitch: v[5], shields: v[6], maxShields: v[7], left: v[8], id: v[9], flown: v[10] === 1, dist: v[11], mode: v[12] };
  }
  /** For a camera: how far from a toward b ([x, y, z]) is clear of walls, doors, movers,
   *  crates and the ground (the whole way when nothing is in it). */
  viewRay(a, b) { return this.x.an_view_ray(this.h, a[0], a[1], a[2], b[0], b[1], b[2]); }
  /** The enemies a team's scouts see or saw a moment ago: see an_spotted. */
  spotted(team) {
    const v = this.sim.f32(this.x.an_spotted(this.h, team), this.x.an_out_len(this.h));
    const out = [];
    for (let i = 0; i + SPOT_STRIDE <= v.length; i += SPOT_STRIDE) out.push({ id: v[i], slot: v[i + 1], pos: [v[i + 2], v[i + 3], v[i + 4]], age: v[i + 5] });
    return out;
  }
  /** What a team's scouts see this tick, for the radar: see an_radar. what: "scout",
   *  "friend" or "enemy". */
  radar(team) {
    const v = this.sim.f32(this.x.an_radar(this.h, team), this.x.an_out_len(this.h));
    const out = [];
    for (let i = 0; i + RADAR_STRIDE <= v.length; i += RADAR_STRIDE) out.push({ id: v[i], slot: v[i + 1], pos: [v[i + 2], v[i + 3], v[i + 4]], what: ["scout", "friend", "enemy"][v[i + 5]] });
    return out;
  }
  render() { const p = this.x.an_render(this.h); return this.sim.f32(p, this.x.an_out_len(this.h)); }
  blocks() { const p = this.x.an_blocks(this.h); return this.sim.f32(p, this.x.an_out_len(this.h)); }
  /** The switches (doors with a hit signal): [entity id, 1 on / 0 off / -1 keeps no state] pairs, flat. */
  lamps() { const p = this.x.an_lamps(this.h); return this.sim.f32(p, this.x.an_out_len(this.h)); }
  /** The level's floodlights now, by place in its lamps: 1 lit, 0 dark. */
  lights() { const p = this.x.an_lights(this.h); return this.sim.f32(p, this.x.an_out_len(this.h)); }
  solids() { const p = this.x.an_solids(this.h); return this.sim.f32(p, this.x.an_out_len(this.h)); }
  /** The level's broken solids now (things with hit points), each its place in the level's solids. */
  broken() { const p = this.x.an_broken(this.h); return Array.from(this.sim.f32(p, this.x.an_out_len(this.h))); }
  events() { const p = this.x.an_events(this.h); return this.sim.f32(p, this.x.an_out_len(this.h)); }
  get playerCount() { return this.x.an_player_count(this.h); }
  /** One player: see an_player. A slot nobody has (yet) reads as an empty seat. */
  player(slot) {
    const p = this.x.an_player(this.h, slot);
    const v = p ? this.sim.f32(p, PLAYER_STRIDE) : new Float32Array(PLAYER_STRIDE);
    return {
      hector: v[0], team: v[1], lives: v[2], score: v[3], kills: v[4], deaths: v[5],
      shields: v[6], energy: v[7], grenades: v[8], missiles: v[9], boosters: v[10], drones: v[11],
      guns: [v[12], v[13]], bot: v[14] === 1, respawnIn: v[15], frags: v[16],
      // An empty seat (whoever sat there left): leave it off the scoreboard.
      seated: v[17] === 1,
    };
  }
  text(n) { return dec.decode(this.sim.bytes(this.x.an_text(this.h, n), this.x.an_bytes_len(this.h))); }
  str(ptr) { return dec.decode(this.sim.bytes(ptr, this.x.an_bytes_len(this.h))); }
  /** The words of the nth callout heard this tick. */
  said(n) { return this.str(this.x.an_said(this.h, n)); }
  playerName(slot) { return this.str(this.x.an_player_name(this.h, slot)); }
  playerPersona(slot) { return this.str(this.x.an_player_persona(this.h, slot)); }
  siteName(n) { return this.str(this.x.an_site_name(this.h, n)); }
  /** The most players a team can have in this level's mode; see an_max_team. */
  maxTeam() {
    return this.x.an_max_team(this.h);
  }

  game() {
    const p = this.x.an_game(this.h);
    const v = this.sim.f32(p, this.x.an_out_len(this.h));
    const sites = [];
    for (let i = GAME_HEAD; i + 6 <= v.length; i += 6) sites.push({ min: [v[i], v[i + 1], v[i + 2]], max: [v[i + 3], v[i + 4], v[i + 5]] });
    return {
      mode: v[0], phase: v[1], round: v[2], attack: v[3], plan: v[4], item: [v[5], v[6], v[7]], carrier: v[8],
      planted: v[9] === 1, left: v[10], defuse: v[11], plant: v[12], winner: v[13], toWin: v[14],
      wins: [0, v[15], v[16]], held: [0, v[17], v[18]], target: v[19], sites,
      // Deathmatch: frags to win, two teams or none, the leader (255 nobody), the most frags,
      // each team's frags, how it ended (0 not yet, 1 kill target, 2 time, 3 draw), overtime.
      kills: v[20], teams: v[21] === 1, leader: v[22], best: v[23], frags: [0, v[24], v[25]], ended: v[26], overtime: v[27] === 1,
      // Capture the flag: each team's flag (state 0 home, 1 carried, 2 loose, 3 flying), the
      // captures to win (captures themselves are `wins`), each team's goal, whether a team's
      // own flag must be home to score.
      flags: [null, { at: [v[28], v[29], v[30]], carrier: v[31], state: v[32] }, { at: [v[33], v[34], v[35]], carrier: v[36], state: v[37] }],
      captures: v[38],
      goals: [null, { at: [v[39], v[40], v[41]], r: v[42] }, { at: [v[43], v[44], v[45]], r: v[46] }],
      needHome: v[47] === 1,
    };
  }
  snapshot() { return this.sim.bytes(this.x.an_snapshot(this.h), this.x.an_bytes_len(this.h)); }
  restore(bytes) {
    const p = this.x.an_alloc(bytes.length);
    new Uint8Array(this.x.memory.buffer, p, bytes.length).set(bytes);
    const r = this.x.an_restore(this.h, p, bytes.length);
    this.x.an_free(p, bytes.length);
    if (r < 0) throw new Error("snapshot rejected");
  }
  // ----- a networked match (rollback over the relay: net.js; an_net_* in crates/sim-wasm) -----
  /** Makes this a networked match; `slots` are the people seated at the start (each named by setPeer). */
  netStart(slots, window = 12) {
    const b = Uint8Array.from(slots);
    const p = this.x.an_alloc(Math.max(1, b.length));
    new Uint8Array(this.x.memory.buffer, p, b.length).set(b);
    const r = this.x.an_net_start(this.h, p, b.length, window);
    this.x.an_free(p, Math.max(1, b.length));
    if (r < 0) throw new Error("net start failed");
    this.net = true;
  }
  /** What someone joining needs, or null if it can't be handed over yet. { tick, bytes } */
  netHandoff() {
    const tick = this.x.an_net_handoff(this.h);
    if (tick < 0) return null;
    return { tick, bytes: this.sim.bytes(this.x.an_bytes_ptr(this.h), this.x.an_bytes_len(this.h)) };
  }
  /** Carries on from another peer's handoff bytes; returns the tick it starts at. */
  netJoin(bytes, window = 12) {
    const p = this.x.an_alloc(bytes.length);
    new Uint8Array(this.x.memory.buffer, p, bytes.length).set(bytes);
    const r = this.x.an_net_join(this.h, p, bytes.length, window);
    this.x.an_free(p, bytes.length);
    if (r < 0) throw new Error("handoff rejected: " + dec.decode(this.sim.bytes(this.x.an_error(), this.x.an_error_len())));
    this.net = true;
    return r;
  }
  netInput(peer, tick, input) { this.x.an_net_input(this.h, peer, tick, typeof input === "bigint" ? input : packInput(input)); }
  /** The relay filled in `peer`'s input at `tick` (it came too late): it replaces what we had, our own included. */
  netFill(peer, tick, input) { this.x.an_net_fill(this.h, peer, tick, typeof input === "bigint" ? input : packInput(input)); }
  /** Our own inputs are final only once the relay has taken them (netAck). */
  netHold(peer) { this.x.an_net_hold(this.h, peer); }
  /** The relay has taken `peer`'s inputs up to `tick`. */
  netAck(peer, tick) { this.x.an_net_ack(this.h, peer, tick); }
  netCommand(tick, c) {
    const data = c instanceof Uint8Array ? c : encodeCommand(c);
    const p = this.x.an_alloc(data.length);
    new Uint8Array(this.x.memory.buffer, p, data.length).set(data);
    const r = this.x.an_net_command(this.h, tick, p, data.length);
    this.x.an_free(p, data.length);
    return r;
  }
  /** One more tick if the window allows; false while it waits for the network. */
  netAdvance() { return this.x.an_net_advance(this.h) === 1; }
  netFlush() { this.x.an_net_flush(this.h); }
  get netConfirmed() { return this.x.an_net_confirmed(this.h) >>> 0; }
  /** Checksums of final states not read before: [[tick, checksum bigint]]. */
  netChecksums() {
    const b = this.sim.bytes(this.x.an_net_checksums(this.h), this.x.an_bytes_len(this.h));
    const v = new DataView(b.buffer), out = [];
    for (let i = 0; i + 12 <= b.length; i += 12) out.push([v.getUint32(i, true), v.getBigUint64(i + 4, true)]);
    return out;
  }
  /** For finding a desync: keep the latest `n` checksummed states; netSumState(k) is one as JSON text. */
  netKeepStates(n) { this.x.an_net_keep_states(this.h, n); }
  netSumState(k) { return dec.decode(this.sim.bytes(this.x.an_net_sum_state(this.h, k), this.x.an_bytes_len(this.h))); }
  /** How far rollbacks moved each HECTOR since last asked: [[entity id, dx, dy, dz]]. */
  netCorrections() {
    const v = this.sim.f32(this.x.an_net_corrections(this.h), this.x.an_out_len(this.h)), out = [];
    for (let i = 0; i + 4 <= v.length; i += 4) out.push([v[i], v[i + 1], v[i + 2], v[i + 3]]);
    return out;
  }
  netStats() {
    const v = this.sim.f32(this.x.an_net_stats(this.h), this.x.an_out_len(this.h));
    return { rollbacks: v[0], resimulated: v[1], deepest: v[2], stalls: v[3], wrongGuesses: v[4] };
  }
  /**
   * Where voices come from, heard by `listener` (a slot, or -1 watching): see an_voice.
   * Read only, safe any frame. { ears: {x,y,z,yaw,state}, players: [{x,y,z,team,state,clear}] }
   */
  voice(listener) {
    const v = this.sim.f32(this.x.an_voice(this.h, listener), this.x.an_out_len(this.h));
    const ears = { x: v[0], y: v[1], z: v[2], yaw: v[3], state: v[4] };
    const players = [];
    for (let i = VOICE_STRIDE; i + VOICE_STRIDE <= v.length; i += VOICE_STRIDE)
      players.push({ x: v[i], y: v[i + 1], z: v[i + 2], team: v[i + 3], state: v[i + 4], clear: v[i + 5] === 1 });
    return { ears, players };
  }
  drop() { this.x.an_drop(this.h); }
}
