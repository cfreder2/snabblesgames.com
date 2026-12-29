// Avara's sounds, on Web Audio. The samples are Juri Munkki's originals (Avara_C/sound,
// MIT; tools/sounds/convert.py, NOTICES.md). How they play is ported from his sound
// system, "Doppler" (Avara_C/src/Libraries/Doppler: CSoundMixer.c, CBasicSound.c,
// CRateSound.c, CSoundHub.c; Juri Munkki, MIT) and from the game's call sites
// (Avara_C/src/Avara/Game/*.c), cited per sound below:
//
// - Loudness: a sound's volume v is in Avara's units; at distance d it plays at
//   min(1, v·25/d²): full volume at 5 m for v = 1 (SetSoundEnvironment(FIX(400), FIX(5)),
//   CAvaraGame.c:84; CBasicSound::CalculateMotionVolume). One sound is at most half of
//   full scale (volumeMax = VOLUMERANGE/2).
// - Stereo: Avara's "soft" (headphone) separation, left:right = (2 - r):(2 + r) where r is
//   the sound's direction dotted with the listener's right (CalculateMotionVolume).
// - Sound travels at 400 m/s: a far sound starts late (CRateSound::FirstFrame) and a moving
//   one is Doppler-shifted, its rate held within ½ to 4 times (CRateSound::CalcVolume).
// - Voices: Avara played 32 sounds at once and mixed only the loudest 4 a side, capping
//   the total at full scale by cutting off whatever came after (CSoundMixer::AddSound,
//   DoubleBack). Ours: 64 at once (a new one past that is dropped), the loudest 16 a side
//   (&voices=N), anything under 1/32 of the total dropped, and when the total is past full
//   scale every sound is turned down by the same share instead of the quieter ones cut.
// - Small sounds far away are never started: DoSound skips a volume of 0.3 or less, and
//   one under 40 that would be quieter than 0.8 by a rough estimate
//   (CAbstractActor::DoSound, CAbstractActor.c:918).
//
// Level sounds: a level's "ambience" (heard everywhere) and "sounds" (placed at a spot)
// name samples from sounds.json "names" or files beside the level ("assets/…"); see
// startAmbience and docs/LEVELS.md.
//
// Surfaces: a step on a solid and a shot hitting one play its material's sounds
// (look/materials.js: metal clangs as Avara's walls do, concrete thuds, glass rings), and
// a door, structure or goody may name its own ("sounds": { "open", "stop", "hit",
// "pickup" }). All of them are Avara's recordings unless a level brings its own files.
//
// Controls: audio starts on the first click or key (autoplay rules); mute(on) mutes (the
// page binds it to a key: M unless changed in the menu); setVolume(master, effects) sets
// the levels, effects being the game's sounds and not the level's ambience; hold(on)
// silences everything while the game is paused; &vol=0..1 sets the volume; &nosound
// turns sound off; &voices=N mixes N per side (16 unless given).
import { Gait } from "./gait.js";
import { resolveMaterial, soundRef, levelSounds, isAsset, footprint, inside } from "./look/materials.js";
import { isSynth, synthBuffer, SYNTH_NAMES } from "./synthsounds.js";

const SPEED_OF_SOUND = 400; // m/s
const AVARA_FRAME = 1 / 15.625; // s
const VOLUME_MAX = 64; // one sound's most, of 128 (full scale)
const MAX_CHANNELS = 64;
const EVENT_STRIDE = 6, RENDER_STRIDE = 16, BLOCK_STRIDE = 9; // as sim.js
const BOOST_SECONDS = 80 * AVARA_FRAME; // BOOSTLENGTH frames (CAbstractPlayer.c:677)

// What makes which sound: id (Avara's HSND resource), volume (Avara units), and where in
// Avara_C it comes from.
export const TABLE = {
  shot: { id: 200, vol: 3, src: "CAbstractMissile.c:186-192: soundResId 200 (line 14), volume speed·0.5, speed 6/frame (CPlayerMissile)" },
  grenade: { id: 201, vol: 3, rate: 0.5, loop: -1, src: "CGrenade.c:112-116: 201 at rate 0.5, volume 3, loops until it's gone" },
  missile: { id: 201, vol: 3, rate: 1, loop: -1, src: "CSmart.c:222-226: 201 at rate 1, volume 3, loops" },
  wallHit: { id: 210, per: 25, src: "CAbstractActor.c:979 WasHit: hitSoundId (CWallActor.c:118 hitSoundDefault = 210) at hitVolume 25 (CAbstractActor.h:23) × energy" },
  groundHit: { id: 211, per: 8, src: "CAbstractMissile.c:145: GROUNDHITSOUNDID 211 (line 13) at 8 × energy" },
  hectorHit: { id: 222, per: 25, src: "CAbstractPlayer.c:232 hitSound = playerHitSoundDefault (snShieldHit2 222); WasHit at 25 × energy" },
  shieldHit: { id: 220, per: 25, src: "CScout.c:52 hitSoundId 220; CGlowActors.c:24 shieldHitSoundDefault" },
  blast: { id: 230, vol: 40, src: "CAbstractActor.c:393 Blast: blastSoundDefault 230 at blastVolume 40 (CAbstractActor.h:24)" },
  grenadeBlast: { id: 231, vol: 40, src: "CGrenade.c:24 blastSound 231; Blast at 40" },
  missileBlast: { id: 301, vol: 40, src: "CWeapon.c:29 blastSound MINEBLOWSOUND 301 (CSmart keeps it)" },
  scoutBlast: { id: "scout", vol: 40, src: "ours: scoutdestroyed.aiff from the release; Avara_C never plays it" },
  step: { id: 160, src: "CWalkerActor.c:412-434: groundStepSound 160 (CAvaraGame.c:726), power = drop + leg speed, ×2" },
  solidStep: { id: 161, src: "CWalkerActor.c:405-408: the solid's stepSound, default 161 (CAbstractActor.c:475)" },
  boost: { id: 413, vol: 2, src: "CAbstractPlayer.c:673-678: 413 at volume 2 on the player, length BOOSTLENGTH" },
  incarnate: { id: 411, vol: 12, src: "CAbstractPlayer.c:1172 IncarnateSound: incarnateSound (snIncarnate 411) at incarnateVolume 12" },
  teleport: { id: 410, vol: 10, src: "CTeleporter.c:25-28: 410 at volume 10; moves with the player (CAbstractPlayer.c:1317-1330)" },
  goody: { id: 250, vol: 15, src: "CGoody.c:156: the goody's sound (snGoody 250) at its volume (15)" },
  door: { id: 400, vol: 15, loop: -1, src: "CDoorActor.c:220-250 DoorSound: openSound/closeSound 400 looping, volume 15" },
  doorStop: { id: 401, vol: 15, src: "CDoorActor.c:220-250: stopSound 401 once" },
  switchHit: { id: "name:synth:click", vol: 14, src: "ours: a switch shot (event 25)" },
  switchOn: { id: "name:synth:on", vol: 9, src: "ours: what a switch drives turned on" },
  switchOff: { id: "name:synth:off", vol: 9, src: "ours: what a switch drives turned off" },
  text: { id: 150, vol: 0.25, src: "CTextActor.c:33-34,163: 150 at 0.25, not placed" },
  chatMine: { id: 151, vol: 0.25, src: "CAbstractPlayer.c:815: 151 for the local player, 0.25" },
  chat: { id: 152, vol: 0.25, src: "CAbstractPlayer.c:815: 152 for others, 0.25" },
  win: { id: 412, vol: 12, src: "CAbstractPlayer.c:1413: winSound 412 at winVolume 12 (lines 234-235)" },
};

/** A sound system for one match. With &nosound it does nothing. */
export function createSound(opts) {
  const q = opts.q ?? new URLSearchParams(location.search);
  if (q.has("nosound") || typeof AudioContext === "undefined") return { tick() {}, frame() {}, mute() {}, setVolume() {}, hold() {}, counts: {}, log: [], off: true };
  return new Sound(opts, q);
}

class Sound {
  constructor({ match, me, walkers, ground, dims, level, assets, base = new URL("./sounds/", import.meta.url) }, q) {
    this.match = match;
    this.level = level ?? {};
    this.assets = assets ?? null; // the level's folder, for "assets/…" sounds
    this.surfaces = surfacesOf(this.level);
    this.ambienceOn = false;
    this.me = me;
    this.walkers = walkers; // HECTOR id -> { gait }, from the renderer: steps match the legs drawn
    this.ground = ground;
    this.dims = dims;
    this.maxMix = Number(q.get("voices") ?? 16) || 16;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.volume = Math.max(0, Math.min(1, Number(q.get("vol") ?? 1)));
    this.muted = false;
    this.held = false;
    this.master.gain.value = this.volume;
    this.bus = this.ctx.createChannelMerger(2);
    this.bus.connect(this.master);
    // The game's own sounds (TABLE) go through the effects level; the level's ambience
    // and placed sounds don't.
    // The level's music has a level of its own and no part in the mix: it never loses its
    // voice to gunfire.
    this.music = this.ctx.createGain();
    this.music.connect(this.master);
    this.musicLevel = 1;
    this.fx = this.ctx.createGain();
    this.fxBus = this.ctx.createChannelMerger(2);
    this.fxBus.connect(this.fx).connect(this.master);
    this.master.connect(this.ctx.destination);
    this.buffers = new Map(); // id -> { buffer, loop, rate, length }
    this.voices = [];
    this.ents = new Map(); // entity id -> { kind, pos, vel }
    this.lamps = new Map(); // switch id -> its lamp last tick (1 on, 0 off, -1 none)
    this.switched = new Map(); // switch id -> { tick, pos } it was last shot
    this.lastSlotPos = new Map(); // slot -> head position last tick
    this.boosters = new Map(); // slot -> boosters last tick
    this.doors = new Map(); // door id -> { min, moving, voice }
    this.legs = new WeakMap(); // gait -> per-leg { planted, y, vy, at }
    this.ownGaits = new Map(); // HECTOR id -> Gait, for walkers the renderer doesn't draw (you)
    this.cur = null;
    this.listener = { pos: [0, 0, 0], right: [1, 0, 0], vel: [0, 0, 0] };
    this.counts = {};
    this.log = [];
    this.peak = {}; // the most voices of one sound playing at once
    this.t = 0;
    this.loaded = false;
    this.pending = [];
    this.ready = this.load(base).then(() => {
      this.loaded = true;
      for (const [k, o, t] of this.pending.splice(0)) if (this.t - t < 1.5) this.play(k, o);
    });
    const wake = () => { if (this.ctx.state !== "running") this.ctx.resume(); };
    addEventListener("pointerdown", wake);
    addEventListener("keydown", wake);
  }

  mute(on) {
    this.muted = on;
    this.applyGain();
  }

  /** The levels, 0 to 1: everything, and within it the game's sounds and the music. */
  setVolume(master, effects = 1, music = 1) {
    this.volume = Math.max(0, Math.min(1, master));
    this.effects = Math.max(0, Math.min(1, effects));
    this.musicLevel = Math.max(0, Math.min(1, music));
    this.fx.gain.setTargetAtTime(this.effects, this.ctx.currentTime, 0.02);
    this.music.gain.setTargetAtTime(this.musicLevel, this.ctx.currentTime, 0.02);
    this.applyGain();
  }

  /**
   * The level's "music": a file ("assets/…"), or { sound, volume (0.5), loop, lead }. It
   * loops from start to end, without a gap. An MP3 decodes with a little silence in front
   * unless the decoder reads its gapless tag: given `loop` (the loop's length, seconds) and
   * `lead` (that silence), a buffer longer than the loop is looped from `lead` on.
   */
  startMusic() {
    const m = typeof this.level.music === "string" ? { sound: this.level.music } : this.level.music;
    const b = m && this.buffers.get(`name:${m.sound}`);
    if (!b) return;
    const src = this.ctx.createBufferSource();
    src.buffer = b.buffer;
    src.loop = true;
    const len = Number(m.loop), lead = Number(m.lead) || 0;
    let from = 0;
    if (len > 0 && b.buffer.duration > len + 0.002) {
      from = lead;
      src.loopStart = lead;
      src.loopEnd = lead + len;
    }
    const g = this.ctx.createGain();
    g.gain.value = Math.max(0, Math.min(1, m.volume ?? 0.5));
    src.connect(g).connect(this.music);
    src.start(this.ctx.currentTime, from);
  }

  /** Silent while the game is paused (the menu); `mute` is the player's own. */
  hold(on) {
    this.held = on;
    this.applyGain();
  }

  applyGain() {
    this.master.gain.setTargetAtTime(this.muted || this.held ? 0 : this.volume, this.ctx.currentTime, 0.02);
  }

  async load(base) {
    const man = await (await fetch(new URL("sounds.json", base))).json();
    const want = new Set(Object.values(TABLE).map((s) => String(s.id)));
    const get = async (key, s) => {
      const bytes = await (await fetch(new URL(s.file, base))).arrayBuffer();
      const buffer = await this.ctx.decodeAudioData(bytes);
      this.buffers.set(key, { buffer, loop: s.loop?.end > (s.loop?.start ?? 0) ? s.loop : null, rate: s.rate ?? buffer.sampleRate });
    };
    // The level's sounds by name (sounds.json "names"), or its own files beside it.
    const named = levelSounds(this.level);
    const files = named.filter((n) => isAsset(n) && this.assets);
    // Sounds made in code ("synth:snow"): built here, nothing to fetch.
    for (const n of SYNTH_NAMES) this.buffers.set(`name:${n}`, { buffer: synthBuffer(this.ctx, n), loop: null, rate: this.ctx.sampleRate });
    for (const n of named) if (!isAsset(n) && !isSynth(n) && !man.names?.[n]) console.warn(`sound: the level names "${n}", which sounds.json doesn't have`);
    const file = async (n) => {
      try {
        const bytes = await (await fetch(new URL(n, this.assets))).arrayBuffer();
        const buffer = await this.ctx.decodeAudioData(bytes);
        this.buffers.set(`name:${n}`, { buffer, loop: null, rate: buffer.sampleRate });
      } catch { console.warn(`sound: couldn't load the level's ${n}`); }
    };
    await Promise.all([
      ...Object.entries(man.ids).filter(([id]) => want.has(id)).map(([id, s]) => get(id, s)),
      ...named.filter((n) => man.names?.[n]).map((n) => get(`name:${n}`, man.names[n])),
      ...files.map(file),
    ]);
  }

  /**
   * The level's sounds, started once the samples are in and the audio is awake. Avara's
   * CSoundActor (CSoundActor.c): a placed one (isPlaced, the default) sits at its spot and
   * fades with distance like any sound, volume 10 and 10 m up unless set; an unplaced one
   * plays at a fixed level on each side (volume.0, volume.1) wherever you are. Levels loop
   * them (loopCount -1), so ours loop unless "loop" says otherwise.
   */
  startAmbience() {
    this.ambienceOn = true;
    this.startMusic();
    const has = (n) => this.buffers.has(`name:${n}`);
    for (const a of this.level.ambience ?? []) {
      if (!has(a.sound)) continue;
      const v = a.volume ?? 0.5;
      this.play(`ambience ${a.sound}`, { def: { id: `name:${a.sound}` }, vol: v, side: [a.left ?? v, a.right ?? v], rate: a.rate, loop: a.loop ?? -1, why: "level ambience" });
    }
    for (const a of this.level.sounds ?? []) {
      if (!has(a.sound)) continue;
      this.play(`sound ${a.sound}`, { def: { id: `name:${a.sound}` }, vol: a.volume ?? 10, pos: [a.x ?? 0, a.y ?? 10, a.z ?? 0], rate: a.rate, loop: a.loop ?? -1, why: `placed at ${a.x},${a.y ?? 10},${a.z}` });
    }
  }

  // ----- starting and stopping -----

  /**
   * Starts sound `kind` (a TABLE key). o: { vol, pos | ent | slot (follows it) | ear (at
   * the listener) | at (a function of seconds since start), rate, loop, seconds, culled
   * (DoSound's rule), why }.
   */
  play(kind, o = {}) {
    // o.def names another sample for a game sound (a material's step, a door's own open).
    const def = TABLE[kind] && o.def ? { ...TABLE[kind], ...o.def } : TABLE[kind] ?? o.def;
    const vol = o.vol ?? def.vol ?? 1;
    const rec = { t: +this.t.toFixed(3), tick: this.cur?.tick ?? 0, kind, id: def.id, vol: +vol.toFixed(3), why: o.why ?? "" };
    const pos = this.where(o, 0);
    // CAbstractActor::DoSound: too quiet to bother with.
    if (o.culled) {
      if (vol <= 0.3) return this.note(rec, "too quiet");
      if (vol < 40 && pos) {
        const d = Math.hypot(pos[0] - this.listener.pos[0], pos[1] - this.listener.pos[1], pos[2] - this.listener.pos[2]);
        if (d > 2 && (5 * vol) / d < 0.8) return this.note(rec, "too far");
      }
    }
    const b = this.buffers.get(String(def.id));
    if (!b && !this.loaded) {
      // Still loading: hold it a moment (the first tick's spawns come before the samples).
      if (this.pending.length < 64) this.pending.push([kind, o, this.t]);
      return null;
    }
    if (!b) return this.note(rec, "not loaded");
    // Before the first click the context is asleep: a sound started now would wait and
    // then go off with all the others at once.
    if (this.ctx.state !== "running") return this.note(rec, "audio asleep");
    if (this.voices.length >= MAX_CHANNELS) return this.note(rec, "no channel");
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = b.buffer;
    const rate = o.rate ?? def.rate ?? 1;
    src.playbackRate.value = rate;
    const loop = o.loop ?? def.loop ?? b.loop?.count ?? 0;
    let loopUntil = Infinity;
    if (b.loop && loop !== 0) {
      src.loop = true;
      src.loopStart = b.loop.start / b.rate;
      src.loopEnd = b.loop.end / b.rate;
      let n = loop;
      // CBasicSound::SetSoundLength: loop enough times to last `seconds`.
      if (o.seconds) n = Math.max(0, Math.floor((o.seconds * b.rate * rate - b.buffer.length) / (b.loop.end - b.loop.start)));
      if (n > 0) loopUntil = (b.loop.start + n * (b.loop.end - b.loop.start)) / b.rate / rate;
      if (n === 0) src.loop = false;
    } else if (!b.loop && loop !== 0 && !TABLE[kind]) {
      // A level sound with no loop points loops whole.
      src.loop = true;
      if (loop > 0) loopUntil = (loop + 1) * b.buffer.duration / rate;
    }
    const gl = ctx.createGain(), gr = ctx.createGain();
    gl.gain.value = gr.gain.value = 0;
    const bus = TABLE[kind] ? this.fxBus : this.bus;
    src.connect(gl).connect(bus, 0, 0);
    src.connect(gr).connect(bus, 0, 1);
    // CRateSound::FirstFrame: a sound starts as late as it takes to get here.
    const d = pos ? Math.hypot(pos[0] - this.listener.pos[0], pos[1] - this.listener.pos[1], pos[2] - this.listener.pos[2]) : 0;
    const start = ctx.currentTime + d / SPEED_OF_SOUND;
    src.start(start);
    const v = { kind, def, src, gl, gr, vol, rate, o, start, born: this.t, loopUntil: start + loopUntil, lastD: d, ended: false };
    src.onended = () => { v.ended = true; };
    this.voices.push(v);
    rec.played = true;
    this.count(kind);
    this.log.length < 50000 && this.log.push(rec);
    const n = this.voices.filter((x) => x.kind === kind).length;
    this.peak[kind] = Math.max(this.peak[kind] ?? 0, n);
    return v;
  }

  note(rec, why) {
    rec.played = false;
    rec.skip = why;
    this.count(kind(rec), why);
    this.log.length < 50000 && this.log.push(rec);
    return null;
  }

  count(k, skipped) {
    const c = (this.counts[k] ??= { played: 0, skipped: 0 });
    if (skipped) c.skipped++;
    else c.played++;
  }

  stop(v) {
    if (!v || v.ended) return;
    v.ended = true;
    const t = this.ctx.currentTime;
    // CBasicSound::EndFrame stops on the next mix frame; a short fade keeps it from clicking.
    v.gl.gain.setTargetAtTime(0, t, 0.005);
    v.gr.gain.setTargetAtTime(0, t, 0.005);
    try { v.src.stop(Math.max(t, v.start) + 0.03); } catch { /* not started */ }
  }

  /** Where a voice is now: a fixed spot, an entity, a HECTOR's head, or the ear. */
  where(o, age) {
    if (o.at) return o.at(age);
    if (o.pos) return o.pos;
    if (o.ent !== undefined) {
      const e = this.ents.get(o.ent);
      if (e) o.last = e.pos;
      return o.last ?? null;
    }
    if (o.slot !== undefined) {
      const p = this.lastSlotPos.get(o.slot);
      if (p) o.last = p;
      return o.last ?? null;
    }
    return null; // at the ear
  }

  velocity(o) {
    if (o.ent !== undefined) return this.ents.get(o.ent)?.vel ?? [0, 0, 0];
    if (o.slot !== undefined) return this.slotVel?.get(o.slot) ?? [0, 0, 0];
    if (o.vel) return o.vel;
    return null;
  }

  // ----- the simulation, once a tick -----

  tick(cur) {
    this.cur = cur;
    const m = this.match;
    // Entities: what's new starts its sound, what's gone stops it.
    const seen = new Set(), gone = [];
    const e = cur.ents;
    for (let i = 0; i < e.length; i += RENDER_STRIDE) {
      const id = e[i], kind = e[i + 1], pos = [e[i + 3], e[i + 4], e[i + 5]];
      seen.add(id);
      const old = this.ents.get(id);
      const vel = old ? [(pos[0] - old.pos[0]) * 60, (pos[1] - old.pos[1]) * 60, (pos[2] - old.pos[2]) * 60] : [0, 0, 0];
      this.ents.set(id, { kind, pos, vel, team: e[i + 2], ext: [e[i + 12], e[i + 13], e[i + 14]], voice: old?.voice });
      if (!old) {
        const ent = this.ents.get(id);
        if (kind === 2) ent.voice = this.play("shot", { ent: id, why: `plasma ${id}` });
        if (kind === 3) ent.voice = this.play("grenade", { ent: id, why: `grenade ${id}` });
        if (kind === 4) ent.voice = this.play("missile", { ent: id, why: `missile ${id}` });
      }
      if (kind === 9) this.door(id, pos);
    }
    for (const [id, ent] of this.ents) {
      if (seen.has(id)) continue;
      // CAbstractMissile::Deactivate, CWeapon: ReleaseLinkAndKillSounds.
      this.stop(ent.voice);
      gone.push({ id, ...ent });
      this.ents.delete(id);
      if (ent.kind === 9) this.doors.delete(id);
    }

    // HECTORs: where each player's sound link is, and its boosts.
    const slotVel = new Map();
    for (const h of cur.hectors.values()) {
      const p = [h.x, h.y + (h.eye || 1.7), h.z];
      const old = this.lastSlotPos.get(h.slot);
      if (old) slotVel.set(h.slot, [(p[0] - old[0]) * 60, (p[1] - old[1]) * 60, (p[2] - old[2]) * 60]);
    }
    this.slotVel = slotVel;
    const before = new Map(this.lastSlotPos);
    for (const h of cur.hectors.values()) this.lastSlotPos.set(h.slot, [h.x, h.y + (h.eye || 1.7), h.z]);
    for (let s = 0; s < m.playerCount; s++) {
      const n = m.player(s).boosters;
      const was = this.boosters.get(s);
      // CAbstractPlayer::KeyboardControl: a boost spends a booster and plays 413.
      if (was !== undefined && n < was) this.play("boost", { slot: s, seconds: BOOST_SECONDS, why: `slot ${s}` });
      this.boosters.set(s, n);
    }

    // Switches: a lamp that changes within a second of its switch being shot chimes there,
    // rising for on, falling for off (once for all the switches on one thing: the one shot).
    const lamps = cur.lamps ?? [];
    for (let i = 0; i < lamps.length; i += 2) {
      const id = lamps[i], lit = lamps[i + 1], was = this.lamps.get(id);
      this.lamps.set(id, lit);
      const hit = this.switched.get(id);
      if (was === undefined || was === lit || lit < 0 || !hit || (cur.tick ?? 0) - hit.tick > 60) continue;
      this.play(lit ? "switchOn" : "switchOff", { pos: hit.pos, why: `switch ${id} ${lit ? "on" : "off"}` });
      this.switched.delete(id);
    }

    // Events.
    const ev = m.events();
    const destroyedAt = [];
    const killed = new Set();
    for (let i = 0; i < ev.length; i += EVENT_STRIDE) if (ev[i] === 4) destroyedAt.push([ev[i + 3], ev[i + 4], ev[i + 5]]);
    for (let i = 0; i < ev.length; i += EVENT_STRIDE) {
      if (ev[i] === 3) {
        // A hit that destroys plays the blast instead (CAbstractActor::WasHit).
        const pos = [ev[i + 3], ev[i + 4], ev[i + 5]];
        if (destroyedAt.some((d) => near(d, pos, 0.01))) killed.add(ev[i + 1]);
      }
    }
    const myTeam = m.player(this.me).team;
    for (let i = 0; i < ev.length; i += EVENT_STRIDE) {
      const t = ev[i], a = ev[i + 1], b = ev[i + 2], pos = [ev[i + 3], ev[i + 4], ev[i + 5]];
      if (t === 1) {
        this.count(["fired plasma", "fired grenade", "fired missile"][b] ?? "fired");
        // A missile nobody's walker fired (a barrage: the sub's battery): a loud launch,
        // heard across the arena.
        if (b === 2 && this.ents.get(a)?.kind !== 1) this.play("launch", { def: { id: "name:synth:launch" }, pos, vol: 30, rate: 0.9 + Math.random() * 0.2, why: `barrage ${a}` });
      }
      else if (t === 14) {
        const energy = b * 0.3; // damage units back to Avara's (SHIELD_SCALE 10/3)
        if (a === 1) this.play("groundHit", { pos, vol: TABLE.groundHit.per * energy, culled: true, why: "ground" });
        else this.surfaceSound("wallHit", "hit", this.surfaceAt(pos, false), { pos, vol: TABLE.wallHit.per * energy, culled: true, why: ["", "", "wall", "door", "block"][a] });
      } else if (t === 3) {
        if (a === 0 || killed.has(a)) continue; // walls come as impacts (14)
        const k = this.ents.get(a)?.kind ?? gone.find((g) => g.id === a)?.kind;
        const energy = b > 0 ? b * 0.3 : 0.25; // a friendly hit does nothing, but still clanks
        const kind = k === 1 ? "hectorHit" : k === 20 || k === 5 || k === 6 || k === 7 ? "shieldHit" : "wallHit";
        // A structure (or anything else drawn as a box) sounds as its material, or its own "hit".
        const obj = kind === "wallHit" ? this.level.objects?.[a - 1] : null;
        if (obj) this.surfaceSound("wallHit", "hit", { obj }, { pos, vol: TABLE[kind].per * energy, culled: true, why: `target ${a} kind ${k}` });
        else this.play(kind, { pos, vol: TABLE[kind].per * energy, culled: true, why: `target ${a} kind ${k}` });
      } else if (t === 25) {
        // A switch shot: a click (once a tick however many shots or blasts), and its lamp
        // is watched a second for the thing it drives turning on or off.
        if (this.switched.get(a)?.tick === (cur.tick ?? 0)) continue;
        this.switched.set(a, { tick: cur.tick ?? 0, pos });
        this.play("switchHit", { pos, why: `switch ${a}` });
      } else if (t === 4) {
        // A walker lost to the sea (the ocean scenery) goes in with a splash, not a blast (the
        // scenery plays it; SEA_DEATH in look/ocean.js).
        if (a === 1 && this.level.scenery === "ocean" && pos[1] < 6.2) continue;
        this.play(a === 20 ? "scoutBlast" : "blast", { pos, culled: true, why: `kind ${a}` });
      } else if (t === 2) {
        if (destroyedAt.some((d) => near(d, pos, 0.01))) continue; // the blast above
        let best = null, bd = 3;
        for (const g of gone) {
          if (g.kind !== 3 && g.kind !== 4) continue;
          const d = Math.hypot(g.pos[0] - pos[0], g.pos[1] - pos[1], g.pos[2] - pos[2]);
          if (d < bd) { bd = d; best = g; }
        }
        const kind = best?.kind === 3 ? "grenadeBlast" : best?.kind === 4 ? "missileBlast" : "blast";
        this.play(kind, { pos, culled: true, why: best ? `${best.kind === 3 ? "grenade" : "missile"} ${best.id}` : `size ${a.toFixed(1)}` });
        // A big blast (a barrage missile's: power 4 and up) booms under Avara's blast.
        if (a >= 4) this.play("boom", { def: { id: "name:synth:boom" }, pos, vol: Math.min(60, 10 * a), rate: 0.92 + Math.random() * 0.12, why: `big blast ${a.toFixed(1)}` });
      } else if (t === 5) {
        // The goody taken: the one nearest the player that names its own "pickup", if any.
        const at = this.lastSlotPos.get(a), own = at && this.ownSound("pickup", at, (o) => o.type === "goody");
        this.play("goody", { pos: at, culled: true, def: own?.def, rate: own?.rate, vol: own ? TABLE.goody.vol * own.volume : undefined, why: `slot ${a} item ${b}` });
      } else if (t === 6) {
        this.play("text", { why: `text ${a}` });
      } else if (t === 7) {
        // CAbstractPlayer::TryTransport: the sound runs from where you were to where you
        // are over three quarters of its length.
        const from = before.get(a) ?? this.lastSlotPos.get(a), to = this.lastSlotPos.get(a);
        const len = 22136 / 22050 * 0.75;
        this.play("teleport", { at: (s) => lerp3(from, to, Math.min(1, s / len)), why: `slot ${a}` });
      } else if (t === 8) {
        this.play("incarnate", { pos: this.lastSlotPos.get(a), why: `slot ${a}` });
      } else if (t === 9) {
        this.play("win", { why: "mission" });
      } else if (t === 12) {
        if (b === myTeam) this.play(a === this.me ? "chatMine" : "chat", { why: `slot ${a}` });
      } else if (t === 13) {
        if (a === 9 && Math.floor(b / 256) === myTeam) this.play("win", { why: "match" });
      }
    }
  }

  /** Doors: a loop while one moves, a thud when it stops (CDoorActor::DoorSound). */
  door(id, pos) {
    let d = this.doors.get(id);
    if (!d) { this.doors.set(id, { pos, moving: false, voice: null, still: 0 }); return; }
    const moved = !near(d.pos, pos, 1e-4);
    d.pos = pos;
    const own = (k) => { const r = soundRef(this.level.objects?.[id - 1]?.sounds?.[k]); return r ? { def: { id: `name:${r.sound}` }, rate: r.rate, vol: TABLE[k === "open" ? "door" : "doorStop"].vol * r.volume } : {}; };
    if (moved && !d.moving) {
      d.moving = true;
      d.still = 0;
      d.voice = this.play("door", { ent: id, why: `door ${id}`, ...own("open") });
    } else if (!moved && d.moving && ++d.still > 2) {
      d.moving = false;
      this.stop(d.voice);
      this.play("doorStop", { pos, why: `door ${id}`, ...own("stop") });
    } else if (moved) d.still = 0;
  }

  // ----- every frame: footsteps, then the mix -----

  frame(camera, dt) {
    if (!this.cur) return;
    this.t += dt;
    const e = camera.matrixWorld.elements;
    const lp = [e[12], e[13], e[14]];
    const lv = this.listener.pos;
    const v = dt > 0 ? [(lp[0] - lv[0]) / dt, (lp[1] - lv[1]) / dt, (lp[2] - lv[2]) / dt] : [0, 0, 0];
    // A camera that jumps (a respawn, the scout) isn't moving at 1,000 m/s.
    const jump = Math.hypot(...v) > 60;
    this.listener = { pos: lp, right: [e[0], e[1], e[2]], vel: jump ? [0, 0, 0] : v };
    if (!this.ambienceOn && this.loaded && this.ctx.state === "running") this.startAmbience();
    this.steps(dt);
    this.mix(dt);
  }

  /** Footsteps from the legs: a foot that comes down plants a step (CWalkerActor.c:394-434). */
  steps(dt) {
    for (const h of this.cur.hectors.values()) {
      let gait = this.walkers.get(h.id)?.gait;
      if (!gait) {
        // Yours isn't drawn in first person, so walk a pair of legs here.
        gait = this.ownGaits.get(h.id);
        if (!gait) { gait = new Gait(this.dims ? this.dims(h.hull) : undefined); this.ownGaits.set(h.id, gait); }
        gait.step({ x: h.x, y: h.ly, z: h.z, heading: h.heading, pitch: h.pitch, stance: h.stance, elevation: h.elevation,
          headHeight: h.headHeight, distance: h.distance, headChange: h.headChange, phase: h.phase, legs: h.legs, dt }, this.ground);
      }
      let st = this.legs.get(gait);
      if (!st) { st = gait.legs.map((l) => ({ planted: l.planted, y: l.foot[1], vy: 0, at: -1 })); this.legs.set(gait, st); continue; }
      const turn = 0.6 * 18 * (h.headChange || 0);
      const hits = [];
      for (let i = 0; i < 2; i++) {
        const leg = gait.legs[i], s = st[i];
        const y = leg.foot[1];
        if (dt > 0) s.vy = (y - s.y) / dt;
        const landed = leg.planted && !s.planted;
        s.planted = leg.planted;
        s.y = y;
        if (!landed || this.t - s.at < 0.12) continue;
        s.at = this.t;
        // power = the foot's drop in its last Avara frame + the leg's speed, doubled.
        const drop = Math.max(0, -s.vy * AVARA_FRAME);
        const lsp = Math.abs((h.distance || 0) + (i ? turn : -turn));
        hits.push({ i, power: (drop + lsp) * 2, solid: y > 0.05, at: leg.foot });
      }
      if (!hits.length) continue;
      if (hits.length === 2 && hits[0].solid === hits[1].solid) {
        // Both feet on the same sound: one step, their power added, between them.
        const at = lerp3(hits[0].at, hits[1].at, 0.5);
        this.step(h, hits[0].solid, hits[0].power + hits[1].power, at, "both");
      } else for (const s of hits) this.step(h, s.solid, s.power, s.at, s.i ? "right" : "left");
    }
  }

  step(h, solid, power, at, which) {
    if (power <= 0.01) return; // FIX3(10)
    const o = { pos: [...at], vol: power, culled: true, why: `slot ${h.slot} ${which}` };
    if (!solid) {
      // The level's own ground step ("groundStep"), else Avara's.
      const g = soundRef(this.level.groundStep);
      if (!g) return this.play("step", o);
      return this.play("step", { ...o, def: { id: `name:${g.sound}` }, rate: (g.rate ?? 1) * (isSynth(g.sound) ? 0.92 + Math.random() * 0.16 : 1), vol: o.vol * g.volume, why: `${o.why} ${g.sound}` });
    }
    this.surfaceSound("solidStep", "step", this.surfaceAt(at, true), o);
  }

  // ----- surfaces -----

  /**
   * What `pos` is on (top: a foot on its top) or in (a shot's impact): { solid } from the
   * level's fixed solids, { obj } for a door, mover or crate from the blocks, or null.
   */
  surfaceAt(pos, top) {
    const [x, y, z] = pos;
    let best = null, bd = Infinity;
    for (const f of this.surfaces) {
      if (top ? Math.abs(f.top - y) > 0.25 : y < f.y0 - 0.15 || y > f.top + 0.15) continue;
      if (!inside(f, x, z, 0.15)) continue;
      const d = top ? Math.abs(f.top - y) : 0;
      if (d < bd) { bd = d; best = { solid: f.src, prop: f.prop }; }
    }
    if (best) return best;
    const b = this.cur?.blocks;
    if (!b) return null;
    for (let i = 0; i < b.length; i += BLOCK_STRIDE) {
      const top1 = b[i + 4];
      if (x < b[i] - 0.15 || x > b[i + 3] + 0.15 || z < b[i + 2] - 0.15 || z > b[i + 5] + 0.15) continue;
      if (top ? Math.abs(top1 - y) > 0.25 : y < b[i + 1] - 0.15 || y > top1 + 0.15) continue;
      return { obj: this.level.objects?.[b[i + 8] - 1] ?? null };
    }
    return null;
  }

  /** Plays game sound `kind` as `what` ("step" or "hit") sounds on surface `at` (surfaceAt). */
  surfaceSound(kind, what, at, o) {
    let ref = null;
    const thing = at?.prop ?? at?.solid ?? at?.obj;
    if (thing) {
      // An object's own sound first, then its material's (a mover's first box that names one).
      ref = soundRef(thing.sounds?.[what]);
      const mref = thing.material ?? thing.boxes?.find((x) => x.material)?.material;
      if (!ref && (mref || thing.type !== "crate")) ref = soundRef(resolveMaterial(this.level, mref)[what]);
    }
    if (!ref) return this.play(kind, o);
    // A sound made in code is the same every time: a little pitch wander keeps a run of steps from ticking like a clock.
    const rate = (ref.rate ?? 1) * (isSynth(ref.sound) ? 0.92 + Math.random() * 0.16 : 1);
    return this.play(kind, { ...o, def: { id: `name:${ref.sound}` }, rate, vol: o.vol * ref.volume, why: `${o.why} ${ref.sound}` });
  }

  /** The nearest object within 4 m of `at` that passes `test` and names its own sound `k`. */
  ownSound(k, at, test) {
    let best = null, bd = 16;
    for (const o of this.level.objects ?? []) {
      if (!test(o) || !o.sounds?.[k]) continue;
      const d = (o.x - at[0]) ** 2 + (o.z - at[2]) ** 2;
      if (d < bd) { bd = d; best = o; }
    }
    const r = best && soundRef(best.sounds[k]);
    return r ? { def: { id: `name:${r.sound}` }, rate: r.rate, volume: r.volume } : null;
  }

  /** CSoundMixer::DoubleBack, per side: the loudest maxMix, all turned down alike when together they pass full scale. */
  mix(dt) {
    const L = this.listener, now = this.ctx.currentTime;
    const live = [];
    for (const v of this.voices) {
      if (v.ended) continue;
      if (now >= v.loopUntil && v.src.loop) v.src.loop = false;
      const age = Math.max(0, now - v.start);
      const p = this.where(v.o, age);
      let l = 0, r = 0, rate = v.rate;
      if (!p) {
        // At the ear, or not placed: SetVolume's level on both sides.
        const side = v.o.side ?? [v.vol, v.vol]; // CBasicSound::SetDirectVolumes
        l = Math.min(VOLUME_MAX, side[0] * VOLUME_MAX);
        r = Math.min(VOLUME_MAX, side[1] * VOLUME_MAX);
      } else {
        const rel = [p[0] - L.pos[0], p[1] - L.pos[1], p[2] - L.pos[2]];
        const d2 = rel[0] * rel[0] + rel[1] * rel[1] + rel[2] * rel[2];
        const d = Math.sqrt(d2);
        const adj = Math.min(1, d2 > 0 ? (v.vol * 25) / d2 : 4 * v.vol);
        const bal = d > 0 ? (rel[0] * L.right[0] + rel[1] * L.right[1] + rel[2] * L.right[2]) / d : 0;
        // Soft stereo, 3:1 at the side, scaled so the middle is as loud as mono.
        l = Math.min(VOLUME_MAX, (adj * VOLUME_MAX * (2 - bal)) / 2);
        r = Math.min(VOLUME_MAX, (adj * VOLUME_MAX * (2 + bal)) / 2);
        // Doppler: how fast the distance closes, against the speed of sound.
        const sv = this.velocity(v.o) ?? [0, 0, 0];
        const closing = d > 0 ? -(((sv[0] - L.vel[0]) * rel[0] + (sv[1] - L.vel[1]) * rel[1] + (sv[2] - L.vel[2]) * rel[2]) / d) : 0;
        rate = v.rate * Math.max(0.5, Math.min(4, 1 + closing / SPEED_OF_SOUND));
        v.lastD = d;
      }
      // Before it starts (still on its way), it doesn't count.
      if (now < v.start) l = r = 0;
      v.want = [l, r];
      v.pitch = rate;
      live.push(v);
    }
    for (const side of [0, 1]) {
      const total = live.reduce((s, v) => s + v.want[side], 0);
      const floor = Math.floor(total / 32);
      const order = live.filter((v) => v.want[side] > 0 && v.want[side] >= floor).sort((a, b) => b.want[side] - a.want[side]);
      const mixed = order.slice(0, this.maxMix);
      const sum = mixed.reduce((s, v) => s + v.want[side], 0);
      const k = sum > 2 * VOLUME_MAX ? (2 * VOLUME_MAX) / sum : 1;
      const got = new Map(mixed.map((v) => [v, v.want[side] * k]));
      for (const v of live) (side ? v.gr : v.gl).gain.setTargetAtTime((got.get(v) ?? 0) / (2 * VOLUME_MAX), now, 0.012);
    }
    for (const v of live) v.src.playbackRate.setTargetAtTime(v.pitch, now, 0.03);
    this.voices = this.voices.filter((v) => !v.ended);
  }
}

const kind = (rec) => rec.kind;

/** The level's fixed solids as footprints (turned ones too); a prop's solid sounds as the prop. */
function surfacesOf(lv) {
  const props = new Map((Array.isArray(lv.props) ? lv.props : []).map((p) => [p.id, p]));
  return (Array.isArray(lv.solids) ? lv.solids : []).filter((s) => Number.isFinite(s?.w)).map((s) => {
    const f = footprint(s);
    if (s.prop) f.prop = props.get(s.prop) ?? null;
    return f;
  });
}
const near = (a, b, eps) => Math.abs(a[0] - b[0]) < eps && Math.abs(a[1] - b[1]) < eps && Math.abs(a[2] - b[2]) < eps;
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
