// Sound and music. Everything is synthesised at runtime with WebAudio: no files, no network.
// Driven from main.js only (audio.frame before the renderer eats S.fx); the sim never imports this.
//   Engine  master chain (bus -> compressor -> soft clip), one generated reverb impulse, node accounting
//   Music   generative score: pads, a sparse lead, tension layer, swells, and one theme that keeps
//           coming back; key, mode and colour per star system, government and galaxy
//   Sfx     one-shot effects with two voice pools and per-type cooldowns
//   audio   the live controller: unlock on first gesture, settings, typed sim events, tab visibility
// Every scheduling call takes an explicit time, so the same code renders in an OfflineAudioContext
// (renderCheck and soakCheck, used by the tests to measure levels since nobody can listen in CI).
import { OUTFITS, ratingName } from './data.js';

const STORE = 'ev-idle-audio-1';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- engine
const TRIM = 0.55;         // undoes the compressor's built-in make-up gain (x1.806 measured in Chrome, see tests)
const VOL = (v) => { const x = clamp(v, 0, 1) / 0.8; return x * x; };   // slider 0..1, 0.8 is unity

function impulse(c, secs, rnd) {
  const n = (secs * c.sampleRate) | 0, b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch); let lp = 0;
    for (let i = 0; i < n; i++) {
      const tt = i / c.sampleRate;
      const a = 0.06 + 0.5 * Math.exp(-tt * 1.7);            // the tail gets darker as it rings out
      lp += a * ((rnd() * 2 - 1) - lp);
      d[i] = lp * Math.exp(-tt * 1.75) * Math.min(1, tt / 0.03) * (1 - i / n);
    }
  }
  return b;
}
function softClip() {
  const n = 2049, cv = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x); cv[i] = a <= 0.5 ? x : Math.sign(x) * (0.5 + 0.42 * Math.tanh((a - 0.5) / 0.42)); }
  return cv;
}

class Engine {
  constructor(ctx, seed = 1) {
    const c = this.ctx = ctx; this.rnd = mulberry(seed); this.track = null;
    // what was made and what was let go: sources started/ended, voices (a strip of nodes) opened/freed, pad chords
    this.acct = { src: 0, srcEnded: 0, voices: 0, voicesFreed: 0, chords: 0, chordsFreed: 0 };
    this.sum = c.createGain();
    const k = this.comp = c.createDynamicsCompressor();
    k.threshold.value = -15; k.knee.value = 12; k.ratio.value = 8; k.attack.value = 0.005; k.release.value = 0.28;
    this.trim = this.gain(TRIM);
    this.clip = c.createWaveShaper(); this.clip.curve = softClip();
    this.out = this.gain(1);
    // `life` is everything; it is pulled to near nothing in dead space and when a world is cleared. `raw` goes round it.
    this.life = this.gain(1); this.raw = this.gain(1); this.sum.connect(this.life); this.life.connect(k); this.raw.connect(k); k.connect(this.trim); this.trim.connect(this.clip); this.clip.connect(this.out); this.out.connect(c.destination);
    this.musicBus = this.gain(1); this.musicBus.connect(this.sum);
    this.sfxBus = this.gain(1); this.sfxF = this.filt('lowpass', 18000, 0.5); this.sfxBus.connect(this.sfxF); this.sfxF.connect(this.sum);   // the filter closes when the ship is ionised
    this.rev = c.createConvolver(); this.rev.buffer = impulse(c, 3.8, this.rnd);
    this.revOut = this.gain(0.8); this.rev.connect(this.revOut); this.revOut.connect(this.sum);
    this.musicWet = this.gain(1); this.musicWet.connect(this.rev);
    this.sfxWet = this.gain(1); this.sfxWet.connect(this.rev);
    const nb = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = this.rnd() * 2 - 1;
  }
  setVol(music, sfx, t = this.ctx.currentTime) {
    for (const [n, v] of [[this.musicBus, music], [this.musicWet, music], [this.sfxBus, sfx], [this.sfxWet, sfx]]) n.gain.setTargetAtTime(VOL(v), t, 0.04);
  }
  gain(v) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  filt(type, f, q = 0.7) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  pan(v) { const c = this.ctx; if (!c.createStereoPanner) return c.createGain(); const p = c.createStereoPanner(); p.pan.value = clamp(v, -1, 1); return p; }
  src(s, t1) { const a = this.acct; a.src++; s.addEventListener('ended', () => { a.srcEnded++; }, { once: true }); if (this.track) this.track.push([s, t1]); return s; }
  osc(type, f, t0, t1, detune = 0) {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.start(t0); o.stop(t1);
    return this.src(o, t1);
  }
  noiseSrc(t0, t1, rate = 1) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = rate; s.start(t0, this.rnd() * 1.6); s.stop(t1);
    return this.src(s, t1);
  }
  // a voice: begin(), build sources, then end(nodes) frees those nodes when the last source stops
  begin() { this.track = []; }
  end(...nodes) {
    let last = null, lt = -1; for (const [s, t1] of this.track) if (t1 > lt) { lt = t1; last = s; }
    this.track = null; const a = this.acct;
    if (last) { a.voices++; last.addEventListener('ended', () => { a.voicesFreed++; for (const n of nodes) if (n) try { n.disconnect(); } catch (e) { /* gone */ } }, { once: true }); }
    return lt;
  }
  // level -> pan -> bus, with a reverb send
  strip(bus, wetBus, pan, lvl, wet) {
    const g = this.gain(lvl), p = this.pan(pan); g.connect(p); p.connect(bus);
    let w = null; if (wet > 0) { w = this.gain(wet); p.connect(w); w.connect(wetBus); }
    return { in: g, nodes: [g, p, w] };
  }
}
const sweep = (p, t, v0, v1, dur) => { p.setValueAtTime(v0, t); p.exponentialRampToValueAtTime(v1, t + dur); };
const perc = (p, t, peak, atk, dur) => { p.setValueAtTime(0, t); p.linearRampToValueAtTime(peak, t + atk); p.exponentialRampToValueAtTime(0.0001, t + atk + dur); };

// ---------------------------------------------------------------- music
const MODES = {
  ionian: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
  aurelian: [0, 2, 4, 6, 7, 9, 10],                            // lydian dominant: the Empire's gilded, slightly foreign scale
};
const SPACE_MODES = ['dorian', 'dorian', 'dorian', 'lydian', 'lydian', 'lydian', 'aeolian', 'aeolian', 'mixolydian', 'mixolydian', 'ionian'];
const DOCK_MODES = ['ionian', 'lydian', 'mixolydian', 'ionian'];
// each government has a sound: its modes, the instrument that carries the tune, how open the pads are, its pace
const GOV = {
  fed: { space: ['ionian', 'lydian', 'mixolydian', 'ionian', 'dorian'], dock: ['ionian', 'ionian', 'lydian'], voice: 'horn', cut: 1.1, beat: 0.95 },   // orderly, bright, brass
  reb: { space: ['dorian', 'mixolydian', 'dorian', 'aeolian'], dock: ['mixolydian', 'ionian', 'mixolydian'], voice: 'pluck', cut: 1, beat: 0.9 },       // frontier strings
  aur: { space: ['aurelian', 'lydian', 'aurelian', 'phrygian'], dock: ['lydian', 'aurelian'], voice: 'bell', cut: 1.05, beat: 1.1 },                    // gilded bells
  kes: { space: ['dorian', 'ionian', 'mixolydian'], dock: ['ionian', 'mixolydian'], voice: 'pluck', cut: 1, beat: 0.86 },                              // the Concord: exact, busy, small
  ool: { space: ['lydian', 'lydian', 'aurelian', 'dorian'], dock: ['lydian'], voice: 'glass', cut: 0.95, beat: 1.25 },                                 // the Tide: slow and glassy
  rha: { space: ['aeolian', 'dorian', 'dorian'], dock: ['dorian', 'mixolydian'], voice: 'horn', cut: 0.95, beat: 0.92 },                               // the Ranges: horns, on the move
  tol: { space: ['phrygian', 'aeolian', 'dorian'], dock: ['aeolian', 'dorian'], voice: 'flute', cut: 0.85, beat: 1.18, drop: 12 },                     // the Holds: low and patient
  none: { space: SPACE_MODES, dock: DOCK_MODES, voice: null, cut: 1, beat: 1 },
  pir: { space: ['aeolian', 'phrygian', 'aeolian', 'dorian'], dock: ['dorian', 'aeolian', 'mixolydian'], voice: 'flute', cut: 0.72, beat: 1.15, dark: 0.1, drop: 12 },
};
// where a chord on each scale degree likes to go next
const NEXT = [[0, 2, 1, 4, 3, 3, 1], [2, 0, 1, 2, 3, 1, 1], [1, 1, 0, 3, 1, 3, 0], [4, 1, 1, 0, 3, 2, 1], [4, 0, 1, 2, 0, 3, 0], [2, 2, 1, 4, 2, 0, 1], [4, 0, 1, 2, 1, 2, 0]];
const PAD = 0.42;
const PULSE_SPARSE = [1, 0, 0, 0, 0.6, 0, 0, 0, 0.8, 0, 0, 0, 0.6, 0, 0.5, 0];
const PULSE_DENSE = [1, 0, 0.5, 0.6, 0.8, 0, 0.5, 0.6, 1, 0, 0.5, 0.6, 0.8, 0.5, 0.7, 0.6];
const PULSE_SYNC = [1, 0, 0, 0.6, 0, 0, 0.8, 0, 0.5, 0, 0.9, 0, 0, 0.6, 0.7, 0];
const PULSE_DRIVE = [1, 0.5, 0.7, 0.6, 0.9, 0.5, 0.7, 0.6, 1, 0.5, 0.7, 0.6, 0.9, 0.6, 0.8, 0.7];
const CELLS = [[0, 0, 0, 0], [0, 0, 2, 0], [0, 2, 3, 2], [0, 4, 3, 2], [0, 0, 5, 4], [0, 3, 0, 4]];   // the scale degrees a bar of the ostinato walks through
// A nemesis has a motif of its own: four low notes that lean on the flat second, nothing like the theme.
const NEM = [[0, 1, -1, 0], [0, -2, 1, 0], [4, 1, 0, 0], [0, 1, 4, 1], [0, -1, 1, -2]], NEM_RH = [[0.5, 0.5, 1, 2], [1, 0.5, 0.5, 2], [0.75, 0.25, 1, 2]];
export const hash = (v) => { let h = 2166136261; for (const c of String(v)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
// The theme, in scale degrees and beats: up a fifth, lean on the fourth, up to the octave, and home
// by steps (A); the answer climbs past the octave and stays there (B). Played in whatever mode the
// place is in, so it is the same tune and never quite the same notes.
const THEME_A = [[0, 1], [4, 1], [3, 0.5], [4, 0.5], [7, 2], [6, 1], [4, 1], [5, 0.5], [4, 0.5], [2, 2]];
const THEME_B = [[0, 1], [4, 1], [3, 0.5], [4, 0.5], [7, 1.5], [8, 0.5], [9, 3]];
const THEME_CHORDS = [[0, 0], [3, 4], [4, 6], [0, 8], [5, 10], [3, 12], [0, 14]];     // [degree, beat]
const TITLE = { id: 'title', base: 38, space: 'ionian', dock: 'lydian', tense: 'aeolian', beat: 1.2, cut: 1150, detune: 8, voice: 'bell', motif: [[0, 2], [2, 1], [-1, 1], [2, 2]], gov: 'none', dark: 0, drop: 0, muffle: 16000, wetX: 1, rest: 1.2, chordX: 1.1, hollow: false, heart: null, shim: 0.7, echo: 0.62 };

// c: { gov, haven, nebula, capital, traits: [ids], gal: index }
export function profileFor(sysId, galKey = 0, c = {}) {
  const r = mulberry(Math.imul(sysId + 1, 0x9E3779B1) ^ Math.imul(galKey + 1, 0x85EBCA6B)); r(); r();
  const pick = (a) => a[(r() * a.length) | 0];
  const G = GOV[c.gov] || GOV.none, tr = c.traits || [], has = (id) => tr.includes(id), gi = c.gal || 0;
  const base = 33 + ((r() * 12) | 0), any = pick(SPACE_MODES), anyDock = pick(DOCK_MODES);
  const P = {
    id: sysId + ':' + galKey, base,                                    // tonic between A1 and G#2
    space: G === GOV.none ? any : pick(G.space), dock: G === GOV.none ? anyDock : pick(G.dock), tense: r() < 0.35 ? 'phrygian' : 'aeolian',
    beat: (1.05 + r() * 0.5) * G.beat, cut: (820 + r() * 560) * G.cut, detune: 5 + r() * 7, voice: r() < 0.55 ? 'bell' : 'flute',
    motif: Array.from({ length: 4 + ((r() * 3) | 0) }, () => [pick([-2, -1, -1, 1, 1, 2, 2, 3, -3, 4]), pick([1, 1, 2, 2, 3, 0.5, 1.5])]),
    gov: c.gov || 'none', capital: !!c.capital, dark: G.dark || 0, drop: G.drop || 0, muffle: 16000, wetX: 1, rest: 1, chordX: 1, hollow: false, heart: null, shim: 1,
    echo: [0.62, 0.5, 0.74, 0.56, 0.68][gi % 5],                      // every galaxy has its own echo
  };
  if (G.voice && r() < 0.75) P.voice = G.voice;
  // the galaxy's character
  if (has('war')) { P.beat *= 0.88; P.heart = 'war'; if (r() < 0.4) P.space = pick(['aeolian', 'dorian']); }
  if (has('nebula')) { P.wetX *= 1.25; P.chordX *= 1.2; }
  if (has('plague')) { P.hollow = true; P.detune *= 1.5; P.rest *= 1.6; P.beat *= 1.15; if (r() < 0.5) P.space = 'aeolian'; }
  if (has('sparse')) { P.rest *= 1.8; P.chordX *= 1.4; P.shim = 0.55; }
  if (has('lawless')) { P.dark += 0.07; P.cut *= 0.9; }
  // the place itself
  if (c.haven) { P.dark += 0.14; P.muffle = 2600; P.heart = 'haven'; P.space = pick(['phrygian', 'aeolian']); P.dock = 'aeolian'; P.voice = 'flute'; P.drop = 12; P.cut *= 0.85; }
  if (c.nebula) { P.muffle = 1050; P.wetX *= 1.6; P.voice = 'glass'; P.detune *= 1.7; P.shim *= 0.5; P.space = pick(['lydian', 'phrygian', 'aurelian']); P.rest *= 1.3; }
  return P;
}

class Music {
  constructor(eng) {
    const e = this.e = eng, c = this.c = eng.ctx; this.rnd = eng.rnd;
    // everything passes one low-pass on the way out, so a nebula can muffle the whole orchestra
    this.outF = e.filt('lowpass', 16000, 0.5); this.outF.connect(e.musicBus);
    this.wetF = e.filt('lowpass', 16000, 0.5); this.wetG = e.gain(1); this.wetF.connect(this.wetG); this.wetG.connect(e.musicWet);
    const bus = (lvl, wet) => { const g = e.gain(lvl); g.connect(this.outF); const w = e.gain(wet); g.connect(w); w.connect(this.wetF); return g; };
    this.pad = bus(PAD, 0.5); this.lead = bus(0.36, 0.75); this.low = bus(0.5, 0.18); this.big = bus(0.3, 0.55);
    // a dark tape-ish echo on the lead
    const d = this.echo = c.createDelay(2); d.delayTime.value = 0.62; const lp = e.filt('lowpass', 1500, 0.5), fb = e.gain(0.36), send = e.gain(0.32);
    this.lead.connect(send); send.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(this.outF); lp.connect(this.wetF);
    // the tension drone is always there, usually silent
    this.droneG = e.gain(0); const df = e.filt('lowpass', 240, 1.6); df.connect(this.droneG); this.droneG.connect(this.low);
    this.drone = [c.createOscillator(), c.createOscillator()];
    this.drone.forEach((o, i) => { o.type = 'sawtooth'; o.frequency.value = 55; const g = e.gain(i ? 0.25 : 0.6); o.connect(g); g.connect(df); });
    this.profile = null; this.pending = null; this.mood = 'cruise'; this.tension = 0; this.inTension = false; this.warm = 0;
    this.cur = null; this.deg = 0; this.melI = 0; this.pi = 0; this.started = false; this.homeNext = false; this.themes = 0;
    this.nChord = this.nMel = this.nPulse = this.nShim = this.nArp = this.nTheme = Infinity;
    this.lastForce = -99; this.lastSwell = -99; this.lastDisc = -99; this.lastHull = -99; this.lastResolve = -99; this.hold = 0;
    // a fight is one piece of music with a shape: entry, a sustain that grows, climaxes, release
    this.fight = { t0: -99, tIn: -99, lastEnd: -99, flavor: null, flavorT: -99, phase: 0, heroic: false, climaxUntil: 0, cell: 1, k: 0, nem: 0, n: 0, enters: 0, climaxes: 0, resolves: 0 };
    this.calmSince = null; this.ion = false; this.unease = 0; this.portK = 0;
  }
  start(t) {
    if (this.started) return; this.started = true;
    this.drone.forEach(o => o.start(t));
    this.nChord = t; this.nMel = t + 5 + this.rnd() * 4; this.nPulse = t; this.nShim = t + 12 + this.rnd() * 10; this.nArp = t + 4;
    this.apply(t);
  }
  // ---- harmony helpers
  scale() { const P = this.profile; return MODES[this.inTension && !this.fight.heroic ? P.tense : this.mood === 'dock' ? P.dock : P.space]; }
  plainScale() { const P = this.pending || this.profile; return MODES[this.mood === 'dock' ? P.dock : P.space]; }
  midiAt(i, lo, sc = this.scale()) { const o = Math.floor(i / 7), d = ((i % 7) + 7) % 7; return lo + sc[d] + 12 * o; }
  // tonal effects borrow the current key: degree index 0 is the tonic around A3
  freqAt(i) { const P = this.profile; return P ? mtof(this.midiAt(i, P.base + 24, this.plainScale())) : mtof(57 + MODES.ionian[((i % 7) + 7) % 7] + 12 * Math.floor(i / 7)); }
  pickDegree(sc) {
    const w = NEXT[this.deg].slice();
    for (let d = 0; d < 7; d++) { if ((sc[(d + 4) % 7] + (d + 4 >= 7 ? 12 : 0) - sc[d]) % 12 === 6) w[d] = 0; }   // no diminished triads
    if (this.inTension) { w[0] += 2; w[5] += 2; w[3] += 1; w[2] = 0; }
    w[this.deg] = 0;
    let tot = w.reduce((a, b) => a + b, 0), x = this.rnd() * tot;
    if (!tot) return 0;
    for (let d = 0; d < 7; d++) { x -= w[d]; if (x < 0) return d; }
    return 0;
  }
  chordLen() { const r = this.rnd(), P = this.profile; return (this.inTension ? 6 + r * 5 : this.mood === 'dock' ? 9 + r * 8 : 10 + r * 12) * (this.inTension ? 1 : P.chordX); }
  // the profile's colour, applied to the long-lived nodes
  apply(t) {
    const P = this.profile; if (!P || !this.started) return;
    this.drone[0].frequency.setTargetAtTime(mtof(P.base), t, 0.6);
    this.drone[1].frequency.setTargetAtTime(mtof(P.base + 12 + MODES[P.tense][5]), t, 0.6);
    this.outF.frequency.setTargetAtTime(this.ion ? Math.min(650, P.muffle) : P.muffle, t, this.ion ? 0.08 : 0.8); this.wetF.frequency.setTargetAtTime(Math.min(16000, P.muffle * 1.6), t, 0.8);
    this.wetG.gain.setTargetAtTime(P.wetX * (1 - 0.35 * this.portK), t, 0.8); this.echo.delayTime.setTargetAtTime(P.echo, t, 0.4);
    this.setDrone(t);
  }
  setDrone(t) { const P = this.profile; this.droneG.gain.setTargetAtTime(Math.pow(this.tension, 1.6) * 0.22 + (P ? P.dark : 0) * 0.5, t, 1.2); }

  // ---- pads
  release(ch, t, tau = 2.2) {
    if (!ch || ch.dead) return; ch.dead = true;
    if (ch.t0 > t) { ch.g.gain.cancelScheduledValues(0); ch.g.gain.value = 0; tau = 0.01; t = Math.max(t, this.c.currentTime); }
    else ch.g.gain.setTargetAtTime(0, t, tau);
    for (const o of ch.oscs) try { o.stop(t + tau * 7 + 0.1); } catch (e) { /* already stopped */ }
  }
  startChord(t, o = {}) {
    if (this.pending) { this.profile = this.pending; this.pending = null; if (o.degree == null) o.degree = 0; this.apply(t); }
    const P = this.profile; if (!P) return;
    const e = this.e, r = this.rnd, sc = this.scale();
    const deg = o.degree != null ? o.degree : this.homeNext ? 0 : this.pickDegree(sc);
    this.homeNext = false; this.deg = deg;
    const pc = (i) => sc[(deg + i) % 7];
    let b = P.base + pc(0); if (b > P.base + 7) b -= 12; if (b < 31) b += 12;
    const fit = (p, lo) => { let m = P.base + p; while (m < lo) m += 12; while (m >= lo + 12) m -= 12; return m; };
    const notes = [b + 12, fit(pc(2), b + 14), P.hollow ? b + 24 : fit(pc(1), b + 24)];
    const x = r(), ninth = (pc(1) - pc(0) + 12) % 12 === 2;
    if (P.hollow) notes.push(fit(pc(2), b + 26));                // a plague galaxy: open fifths, no third to say major or minor
    else if (x < 0.4 && ninth) notes.push(b + 36, fit(pc(1), b + 25));
    else if (x < 0.7) notes.push(fit(pc(6), b + 29)); else notes.push(b + 36);
    const atk = o.atk || (this.inTension ? 2.5 : this.mood === 'dock' ? 3 : 4);
    const cut = P.cut * (this.inTension ? 0.72 : this.mood === 'dock' ? 0.88 : 1) * (o.bright ? 1.9 : 1);
    const g = e.gain(0), f = e.filt('lowpass', cut * 0.7, 0.4), oscs = [];
    f.frequency.setValueAtTime(cut * 0.7, t); f.frequency.setTargetAtTime(cut * 1.6, t, atk * 1.2); f.frequency.setTargetAtTime(cut * 0.95, t + atk * 3.5, 6);
    f.connect(g); g.connect(this.pad);
    const far = t + 600;                                       // released long before this
    [...new Set(notes)].forEach((m, i) => {
      for (const s of [-1, 1]) {
        const os = e.osc(i === 0 && s < 0 ? 'triangle' : 'sawtooth', mtof(m), t, far, s * P.detune * (0.6 + r() * 0.8));
        const ng = e.gain(([0.95, 0.8, 0.7, 0.45, 0.4][i] || 0.4) * 0.12), p = e.pan(s * (0.2 + r() * 0.55));
        os.connect(ng); ng.connect(p); p.connect(f); oscs.push(os);
      }
    });
    const bs = e.osc('sine', mtof(b), t, far), bg = e.gain(0.09); bs.connect(bg); bg.connect(g); oscs.push(bs);
    const bt = e.osc('triangle', mtof(b), t, far), btg = e.gain(0.1); bt.connect(btg); btg.connect(f); oscs.push(bt);
    if (this.warm > 0.05) {                                    // escorts in formation: a second rank of low, round voices
      for (const [m, pn] of [[b + 19, -0.5], [b + 24, 0.5], [b + 12, 0]]) { const os = e.osc('triangle', mtof(m), t, far, pn * 8), wg = e.gain(0.085 * this.warm), p = e.pan(pn); os.connect(wg); wg.connect(p); p.connect(g); oscs.push(os); }
    }
    g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime((o.gain || 1) * (this.inTension ? 0.8 : 1), t, atk / 3);
    if (o.gain > 1) g.gain.setTargetAtTime(1, t + atk * 2, 4);
    const a = e.acct; a.chords++; oscs[0].addEventListener('ended', () => { a.chordsFreed++; try { g.disconnect(); } catch (er) { /* gone */ } }, { once: true });
    this.release(this.cur, t, o.cross || 2.2);
    this.cur = { g, f, oscs, t0: t, b, tones: notes.map(m => ((m - P.base) % 12 + 12) % 12), dead: false };
  }
  forceChord(t, o = {}) { this.lastForce = t; this.startChord(t, o); this.nChord = t + this.chordLen(); }

  // ---- voices
  leadNote(t, midi, vel, dur, timbre, pan = (this.rnd() - 0.5) * 0.8) {
    const e = this.e, f = mtof(midi); e.begin();
    const s = e.strip(this.lead, this.lead, pan, 1, 0), g = e.gain(0); g.connect(s.in);
    if (timbre === 'flute') {
      const end = t + dur + 2.2, a = e.osc('sine', f, t, end), b2 = e.osc('triangle', f, t, end), bg = e.gain(0.22), lp = e.filt('lowpass', Math.min(5000, f * 3), 0.5);
      const lfo = e.osc('sine', 4.6 + this.rnd(), t, end), lg = e.gain(0); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(6, t + 0.6);
      lfo.connect(lg); lg.connect(a.detune); lg.connect(b2.detune);
      a.connect(lp); b2.connect(bg); bg.connect(lp); lp.connect(g);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * 0.8, t + 0.16); g.gain.setTargetAtTime(vel * 0.6, t + 0.16, 0.5); g.gain.setTargetAtTime(0, t + dur * 0.9, 0.38);
    } else if (timbre === 'horn') {                            // two saws behind a filter that opens with the breath
      const end = t + dur + 2, lp = e.filt('lowpass', 300, 0.7), top = Math.min(1700, f * 2.6);
      for (const d of [-6, 6]) { const a = e.osc('sawtooth', f, t, end, d); a.connect(lp); }
      lp.frequency.setValueAtTime(f * 0.9, t); lp.frequency.linearRampToValueAtTime(top, t + 0.12); lp.frequency.setTargetAtTime(top * 0.6, t + 0.12, 0.5); lp.connect(g);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * 0.42, t + 0.09); g.gain.setTargetAtTime(vel * 0.32, t + 0.09, 0.4); g.gain.setTargetAtTime(0, t + dur * 0.88, 0.3);
    } else if (timbre === 'glass') {                           // a slow, wavering pair of sines: the nebula's voice
      const end = t + dur + 9, lfo = e.osc('sine', 0.7 + this.rnd() * 0.6, t, end), lg = e.gain(9); lfo.connect(lg);
      for (const d of [-5, 5]) { const a = e.osc('sine', f, t, end, d); lg.connect(a.detune); a.connect(g); }
      g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(vel * 0.5, t, 0.16); g.gain.setTargetAtTime(0, t + Math.max(0.6, dur * 0.8), 1.5);
    } else if (timbre === 'pluck') {
      const end = t + 3, a = e.osc('triangle', f, t, end), b2 = e.osc('sine', f * 2, t, end), bg = e.gain(0.15), lp = e.filt('lowpass', 2400, 0.5);
      a.connect(lp); b2.connect(bg); bg.connect(lp); lp.connect(g);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.008); g.gain.setTargetAtTime(0, t + 0.008, 0.42);
    } else {
      const tau = 0.8 + Math.min(2, dur) * 0.45, end = t + tau * 6.5;
      [[1, 1, 1], [2, 0.2, 0.5], [3.01, 0.06, 0.22]].forEach(([h, lv, k]) => {
        if (f * h > 6000) return;
        const os = e.osc('sine', f * h, t, end), og = e.gain(0); os.connect(og); og.connect(g);
        og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(lv, t + 0.012); og.gain.setTargetAtTime(0, t + 0.012, tau * k);
      });
      g.gain.value = vel;
    }
    e.end(...s.nodes, g);
  }
  brass(t, midis, o = {}) {
    const e = this.e, atk = o.atk || 1.6, hold = o.hold || 2, rel = o.rel || 4, cut = o.cut || 1500, end = t + atk + hold + rel * 2.5; e.begin();
    const g = e.gain(0), f = e.filt('lowpass', 180, 0.8); f.connect(g); g.connect(this.big);
    f.frequency.setValueAtTime(180, t); f.frequency.linearRampToValueAtTime(cut, t + atk); f.frequency.setTargetAtTime(240, t + atk + hold, rel / 2.5);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.gain || 0.6, t + atk); g.gain.setTargetAtTime(0, t + atk + hold, rel / 3);
    midis.forEach((m, i) => { for (const s of [-1, 1]) { const os = e.osc('sawtooth', mtof(m), t, end, s * 9), ng = e.gain(0.5 / midis.length), p = e.pan(s * 0.5 * (i % 2 ? 1 : 0.5)); os.connect(ng); ng.connect(p); p.connect(f); } });
    e.end(g, f);
  }
  wash(t, atk, rel, lvl, hp = 2600) {
    const e = this.e; e.begin();
    const n = e.noiseSrc(t, t + atk + rel * 2.2), h = e.filt('highpass', hp, 0.5), l = e.filt('lowpass', 6200, 0.5), g = e.gain(0);
    n.connect(h); h.connect(l); l.connect(g); g.connect(this.big);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl, t + atk); g.gain.setTargetAtTime(0, t + atk, rel / 3);
    e.end(g);
  }
  timp(t, midi, vel) {
    const e = this.e, f = mtof(midi); e.begin();
    const g = e.gain(0); g.connect(this.low);
    const a = e.osc('sine', f, t, t + 2.4), b2 = e.osc('sine', f * 1.5, t, t + 1), bg = e.gain(0.25), n = e.noiseSrc(t, t + 0.08), nl = e.filt('lowpass', 320), ng = e.gain(0.5);
    sweep(a.frequency, t, f * 1.5, f, 0.07); a.connect(g); b2.connect(bg); bg.connect(g); n.connect(nl); nl.connect(ng); ng.connect(g);
    perc(ng.gain, t, 0.5, 0.004, 0.07); perc(bg.gain, t, 0.25, 0.004, 0.5);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.006); g.gain.setTargetAtTime(0, t + 0.006, 0.34);
    e.end(g);
  }
  stab(t, midi, vel) {
    const e = this.e, T = this.tension; e.begin();
    const g = e.gain(0), cut = 280 + 800 * T, f = e.filt('lowpass', cut, 1); f.connect(g); g.connect(this.low);
    sweep(f.frequency, t, cut * 2.2, cut, 0.12);
    for (const [m, d, lv] of [[midi, -8, 0.4], [midi, 8, 0.4], [midi - 12, 0, 0.3]]) { const os = e.osc('sawtooth', mtof(m), t, t + 0.9, d), og = e.gain(lv); os.connect(og); og.connect(f); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.01); g.gain.setTargetAtTime(0, t + 0.01, 0.1 + 0.05 * (1 - T));
    e.end(g, f);
  }
  lowTonic() { const b = this.tonic(); return b - (b > 45 ? 12 : 0); }

  // ---- the theme
  themeLo() { const P = this.pending || this.profile; return P.base + (P.base <= 34 ? 36 : 24) - (P.drop || 0) * (P.base <= 34 ? 1 : 0); }
  // o: part 'head' | 'A' | 'full', beat, voice, vel, lo, sc, pan
  theme(t, o = {}) {
    const P = this.pending || this.profile, beat = o.beat || P.beat * 0.6, sc = o.sc || this.plainScale(), lo = o.lo || this.themeLo();
    const seq = o.part === 'head' ? THEME_A.slice(0, 5) : o.part === 'A' ? THEME_A : [...THEME_A, ...THEME_B];
    let tt = t;
    seq.forEach(([ix, d], k) => { let m = this.midiAt(ix, lo, sc); while (m > 88) m -= 12; this.leadNote(tt, m, (o.vel || 0.7) * (k % 5 === 4 ? 1.1 : 1), d * beat * 1.1, o.voice || 'bell', o.pan != null ? o.pan : Math.sin(k * 1.3) * 0.25); tt += d * beat; });
    this.themes++;
    return tt;
  }
  // the whole tune with its own harmony under it; returns when it ends
  themeChords(t, o = {}) {
    const beat = o.beat || 0.7, full = o.part !== 'A';
    for (const [deg, bt] of THEME_CHORDS) { if (!full && bt > 8) break; this.forceChord(t + bt * beat, { degree: deg, atk: o.atk || 1.2, bright: true, cross: 0.9, gain: 1.1 }); }
    const end = this.theme(t, { ...o, beat, part: full ? 'full' : 'A' });
    if (o.double) this.theme(t, { ...o, beat, part: full ? 'full' : 'A', voice: o.double, lo: (o.lo || this.themeLo()) - 12, vel: (o.vel || 0.7) * 0.8, pan: 0 });
    this.nChord = end + 2.5 + this.rnd() * 3; this.hold = Math.max(this.hold, end + 2.5); this.nMel = Math.max(this.nMel, this.hold + 2); this.homeNext = false;
    return end;
  }

  // ---- generative lines
  chordIndex(i) { // nudge a scale index onto the nearest chord tone
    const tones = [this.deg % 7, (this.deg + 2) % 7, (this.deg + 4) % 7];
    for (const d of [0, 1, -1, 2, -2]) if (tones.includes((((i + d) % 7) + 7) % 7)) return i + d;
    return i;
  }
  phrase(t) {
    const P = this.profile, r = this.rnd, beat = P.beat * (this.mood === 'dock' ? 1.12 : 1);
    if (t < this.hold) return this.hold + beat;
    if (this.tension > 0.6 && r() < 0.7) return t + beat * 4;
    const tense = this.tension > 0.35, rest = beat * (this.mood === 'dock' ? 3 + r() * 5 : 4 + r() * 9) * (1 + this.tension) * P.rest;
    // now and then the place hums the theme to itself
    if (!tense && !this.inTension && r() < (this.calm ? 0.2 : 0.11)) { const end = this.theme(t, { part: 'head', beat: beat * 0.75, voice: P.voice, vel: 0.6 }); return end + rest; }
    const sc = this.scale(), lo = P.base + 36 - (tense ? 12 : 0) - P.drop;
    const top = (i) => this.midiAt(i, lo, sc) <= 86 - (tense ? 12 : 0) - P.drop;
    let steps;
    if (r() < 0.6) { steps = P.motif.slice(0, 3 + ((r() * (P.motif.length - 2)) | 0)); if (r() < 0.2) steps = steps.map(([s, d]) => [-s, d]); }
    else steps = Array.from({ length: 2 + ((r() * 4) | 0) }, () => [[-2, -1, -1, 1, 1, 2][(r() * 6) | 0], [1, 1, 2, 2, 3, 1.5][(r() * 6) | 0]]);
    let i = this.chordIndex(clamp(this.melI + ((r() * 3) | 0) - 1, -3, 8)), tt = t;
    steps.forEach(([s, d], k) => {
      if (k) i += s;
      i = clamp(i, -4, 10); while (!top(i)) i--;
      if (k === steps.length - 1) { i = this.chordIndex(i); while (!top(i)) i -= 2; d = Math.max(d, 2); }
      this.leadNote(tt, this.midiAt(i, lo, sc), (0.55 + r() * 0.3) * (k === 0 ? 1 : 0.85) * (1 - this.tension * 0.3), d * beat, P.voice);
      tt += d * beat;
    });
    this.melI = i;
    // unease at the edges: now and then the phrase is answered, late and far off, by one note that does not belong
    if (this.unease > 0.05 && !tense && r() < 0.3 * this.unease + 0.1) { let m = this.midiAt(i, lo, sc) + (r() < 0.5 ? 1 : 6); while (m > 86) m -= 12; this.leadNote(tt + beat * (1.5 + r()), m, 0.16 + 0.12 * this.unease, 3, 'glass', r() < 0.5 ? -0.7 : 0.7); }
    return tt + rest;
  }
  arp(t) {
    const P = this.profile, r = this.rnd;
    if (this.mood !== 'dock' || t < this.hold || this.tension > 0.3 || !this.cur) return t + 2;
    const sc = this.scale(), lo = P.base + 24, d = this.deg, idx = [d, d + 2, d + 4, d + 7, d + 9, d + 11].map(i => i > 9 ? i - 7 : i).sort((a, b2) => a - b2);
    const n = 4 + ((r() * 5) | 0), step = P.beat / (r() < 0.5 ? 2 : 3), up = r() < 0.7;
    for (let k = 0; k < n; k++) { const j = up ? k % idx.length : (idx.length - 1 - (k % idx.length)); this.leadNote(t + k * step, this.midiAt(idx[j], lo, sc), 0.5 * (1 - k / (n * 1.6)), 1, 'pluck', (k / n - 0.5) * 0.9 * (up ? 1 : -1)); }
    return t + n * step + P.beat * (3 + r() * 6) * P.rest;
  }
  shimmer(t) {
    const P = this.profile, r = this.rnd, e = this.e;
    if (this.tension > 0.5 || t < this.hold || !this.cur) return t + 8;
    let m = P.base + 48 + this.cur.tones[(r() * 3) | 0]; while (m > 88) m -= 12;
    const atk = 3 + r() * 2, hold = 2 + r() * 4, end = t + atk + hold + 14; e.begin();
    const s = e.strip(this.lead, this.lead, (r() - 0.5) * 1.2, 1, 0), g = e.gain(0); g.connect(s.in);
    for (const [h, dt, lv] of [[1, -4, 0.5], [1, 4, 0.5], [2, 0, 0.08]]) { const os = e.osc('sine', mtof(m) * h, t, end, dt), og = e.gain(lv); os.connect(og); og.connect(g); }
    g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(0.4, t, atk / 3); g.gain.setTargetAtTime(0, t + atk + hold, 2.4);
    e.end(...s.nodes, g);
    return t + (14 + r() * 30) * P.shim;
  }
  tickN(t, vel) { const e = this.e; e.begin(); const n = e.noiseSrc(t, t + 0.07), bp = e.filt('bandpass', 2600, 1), g = e.gain(0); n.connect(bp); bp.connect(g); g.connect(this.low); perc(g.gain, t, vel, 0.002, 0.04); e.end(g); }
  pulse(t) {
    const P = this.profile, T = this.tension, i = this.pi++ % 32, j = i % 16, F = this.fight;
    if (T > 0.14 && t >= this.hold && this.cur) {
      const on = this.inTension, age = on ? t - F.t0 : 0, climax = on && t < F.climaxUntil, boss = on && F.flavor === 'boss' ? F.phase : 0;
      // the pattern grows with the fight: sparse at the entry, then two alternating figures, all sixteen at a climax
      const pat = climax || boss >= 3 ? PULSE_DRIVE : on && (F.flavor === 'duel' || boss === 1) ? PULSE_SPARSE : T > 0.55 || age > 10 ? (((this.pi >> 6) & 1) ? PULSE_SYNC : PULSE_DENSE) : PULSE_SPARSE;
      const acc = pat[j], lvl = clamp((T - 0.14) / 0.6, 0, 1) * (climax ? 1.15 : 1), sc = F.heroic ? this.plainScale() : MODES[P.tense];
      let m = P.base + this.cur.tones[0]; while (m < P.base + 10) m += 12; while (m >= P.base + 22) m -= 12;
      const cell = on && age > 8 && F.flavor !== 'duel' ? CELLS[F.cell] : CELLS[0];
      if (acc) this.stab(t, m + (j % 4 === 0 ? sc[cell[j >> 2]] : j === 14 ? sc[1] : 0), acc * lvl * 0.55);
      const lowM = P.base + (P.base < 38 ? 12 : 0);
      if (j === 0 && (T > 0.5 || boss)) this.timp(t, lowM, 0.55 * Math.max(T, boss ? 0.7 : 0));
      if (boss === 1 && j === 8) this.timp(t, lowM, 0.3);
      if (climax && j && j % 4 === 0) this.timp(t, lowM, 0.3);
      if (j === 10 && T > 0.75 && this.rnd() < 0.5) this.timp(t, P.base + 7 + (P.base < 38 ? 0 : -12), 0.35 * T);
      if (on && (age > 18 || climax || boss >= 2) && j % 4 === 2) this.tickN(t, climax ? 0.2 : 0.12);
      if (on && i === 0 && age > 14 && F.flavor !== 'duel' && !climax) { const d = [4, 5, 4, 2, 3, 4][F.k++ % 6]; this.leadNote(t, P.base + 24 + sc[d], 0.42, P.beat * 5, 'horn', F.k % 2 ? -0.3 : 0.3); }   // a slow line over the top once the fight has lasted
      if (on && F.flavor === 'nemesis' && i === 0 && ((this.pi >> 5) & 1)) this.nemMotif(t + P.beat * 0.5, 0.5);
      if (on && F.flavor === 'duel' && i === 16) this.leadNote(t, P.base + 31, 0.38, P.beat * 2.5, 'horn', 0);
    } else if (P.heart && t >= this.hold && this.mood !== 'title') {
      const lowM = P.base + (P.base < 38 ? 12 : 0);
      if (P.heart === 'haven' && (i === 0 || i === 3)) this.timp(t, lowM, i ? 0.16 : 0.24);            // a haven has a pulse: lub-dub, every other bar
      if (P.heart === 'war' && this.mood !== 'dock' && (i === 0 || i === 6 || i === 8)) this.timp(t, lowM + (i === 6 ? 7 : 0), i ? 0.11 : 0.17);   // a galaxy at war: far-off drums
    }
    return t + P.beat / 4;
  }
  advance(until) {
    if (!this.started || !(this.profile || this.pending)) return;
    let guard = 0;
    while (this.nTheme < until && guard++ < 50) this.nTheme = this.titleTheme(this.nTheme);
    while (this.nChord < until && guard++ < 500) { const t = this.nChord; this.startChord(t); this.nChord = t + this.chordLen(); }
    while (this.nPulse < until && guard++ < 4000) this.nPulse = this.pulse(this.nPulse);
    while (this.nMel < until && guard++ < 4500) this.nMel = this.phrase(this.nMel);
    while (this.nArp < until && guard++ < 5000) this.nArp = this.arp(this.nArp);
    while (this.nShim < until && guard++ < 5500) this.nShim = this.shimmer(this.nShim);
  }
  // after a pause in scheduling (suspended context, throttled timer) nothing should try to catch up
  rebase(t) { for (const k of ['nChord', 'nMel', 'nPulse', 'nShim', 'nArp', 'nTheme']) if (this[k] < t) this[k] = t + (k === 'nChord' || k === 'nPulse' ? 0 : this.rnd() * 3); }

  // ---- state from the game
  setSystem(sysId, galKey, t, now = false, c = {}) {
    const id = sysId + ':' + galKey; if ((this.pending || this.profile || {}).id === id) return false;
    const P = profileFor(sysId, galKey, c);
    if (!this.profile) { this.profile = P; this.apply(t); return true; }
    this.pending = P;
    if (now && t >= this.hold) this.forceChord(t, { degree: 0 });
    else this.nChord = Math.min(this.nChord, Math.max(t, this.lastForce + 8, this.hold));    // a fast ship does not re-key every second
    return true;
  }
  setMood(m, t) {
    if (m === this.mood) return; this.mood = m;
    if (this.started && this.profile && !this.inTension) { this.nChord = Math.min(this.nChord, Math.max(t + 0.4, this.lastForce + 5, this.hold)); this.nArp = Math.min(this.nArp, t + 3); }
  }
  // Tension from the game. Entering needs it high; leaving needs it low for five seconds and the
  // music to have run eight, so a string of three-second skirmishes is one fight, not eight.
  setTension(v, t) {
    this.tension = v = clamp(v, 0, 1);
    this.setDrone(t);
    this.pad.gain.setTargetAtTime(PAD * (1 - 0.25 * v), t, 1.5);
    if (!this.started || !this.profile || this.mood === 'title') return;
    const F = this.fight;
    if (F.heroT && t > F.heroT && F.flavor !== 'cavalry') { F.heroic = false; F.heroT = 0; }
    if (!this.inTension) { if (v > 0.42) this.enterFight(t); else if (F.flavor && v < 0.05 && t - F.flavorT > 20) { F.flavor = null; F.heroic = false; F.phase = 0; } }
    else if (v < 0.16) { if (this.calmSince == null) this.calmSince = t; if (t - this.calmSince >= 5 && t - F.tIn >= 8) this.leaveFight(t); }
    else if (v > 0.22) this.calmSince = null;
  }
  enterFight(t) {
    const F = this.fight, again = t - F.lastEnd < 15;            // back in so soon it is the same fight: no new entry
    this.inTension = true; this.calmSince = null; F.tIn = t; F.enters++; F.climaxUntil = 0;
    if (!again) { F.t0 = t; F.cell = 1 + ((this.rnd() * (CELLS.length - 1)) | 0); F.k = 0; F.n++; }
    if (!again && t + 0.2 >= this.hold) { this.forceChord(t + 0.2, { degree: this.rnd() < 0.5 ? 0 : 5, atk: 2 }); this.timp(t + 0.2, this.lowTonic(), 0.4); }
    else this.nChord = Math.min(this.nChord, Math.max(t + 1, this.hold));
  }
  leaveFight(t) {
    const F = this.fight, long = t - F.t0 > 12;
    this.endFight(t);
    if (long && t + 0.2 >= this.hold && t - this.lastResolve > 30) { this.lastResolve = t; F.resolves++; this.resolve(t + 0.2); }
    else { this.homeNext = true; this.nChord = Math.min(this.nChord, Math.max(t + 1.2, this.hold)); }   // a short one just lets go
  }
  endFight(t) { const F = this.fight; if (this.inTension) F.lastEnd = t; this.inTension = false; this.calmSince = null; F.flavor = null; F.phase = 0; F.heroic = false; F.heroT = 0; F.climaxUntil = 0; }
  // the lead changes hands, a boss turns, help arrives: eight bars of everything
  climax(t) {
    const F = this.fight; if (!this.inTension || t < this.hold || t < F.climaxUntil + 6) return false;
    F.climaxUntil = t + 8; F.climaxes++;
    const b = this.tonic(), low = this.lowTonic();
    this.forceChord(t, { degree: F.heroic ? 0 : this.deg === 5 ? 3 : 5, atk: 1.1, bright: true, gain: 1.15, cross: 0.9 });
    this.brass(t, F.heroic ? [b, b + 7, b + 12, b + 12 + this.third(), b + 19] : [b, b + 7, b + 12, b + 15, b + 20], { atk: 1.4, hold: 3.5, rel: 4, cut: F.heroic ? 1600 : 1150, gain: 0.5 });
    for (let k = 0; k < 4; k++) this.timp(t + k * 0.16, low, 0.28 + k * 0.12);
    this.wash(t, 1.2, 3, 0.05);
    return true;
  }
  // The sim says the lead has changed (fx swing). Toward us the brass climbs into the major; toward
  // them it sinks. In a serious fight it is also a climax.
  swing(to, t) {
    if (!this.started || !this.profile || this.mood === 'title' || t < this.hold) return;
    const F = this.fight, b = this.tonic(), us = to === 'us', th = us ? this.third() : 3;
    if (this.inTension) { if (us && F.flavor !== 'boss') { F.heroic = true; F.heroT = t + 9; } this.climax(t); }
    (us ? [[0, b + 12], [0.16, b + 12 + th], [0.32, b + 19]] : [[0, b + 19], [0.18, b + 15], [0.36, b + 13]]).forEach(([dt, m], k) => this.leadNote(t + dt, m, 0.5, k === 2 ? 1.4 : 0.25, 'horn', 0));
    this.timp(t + (us ? 0.32 : 0.36), this.lowTonic(), 0.4);
  }
  // How the fight ended (fx fightEnd / beaten). A trivial one gets nothing: the pulse just stops.
  fightEnd(result, t, serious) {
    if (!this.started || !this.profile || this.mood === 'title') return;
    const F = this.fight, was = this.inTension, long = t - F.t0 > 12, b = this.tonic(), low = this.lowTonic();
    if (result === 'died') return;                             // the death scene has it
    if (!was && !serious && result !== 'lost') return;
    if (t < this.hold) { this.endFight(t); return; }
    this.endFight(t);
    if (result === 'won') {
      if ((was || serious) && t - this.lastResolve > 20) { this.lastResolve = t; F.resolves++; this.resolve(t + 0.2); if (long) { this.timp(t + 0.2, low, 0.5); this.theme(t + 1.6, { part: 'head', beat: 0.4, voice: 'horn', vel: 0.6, pan: 0 }); } }
      else { this.homeNext = true; this.nChord = Math.min(this.nChord, t + 1); }
    } else if (result === 'lost') this.bruised(t);
    else if (result === 'fled') {                              // away, and breathing: a falling run that lands on the fifth, not home
      [[0, 7], [0.14, 5], [0.28, 3], [0.42, 0]].forEach(([dt, st]) => this.leadNote(t + dt, b + 24 + st, 0.4, 0.5, 'pluck', 0));
      this.forceChord(t + 0.5, { degree: 4, atk: 2.5 });
    } else {                                                   // drawn: nobody won; the chord does not resolve
      this.forceChord(t + 0.2, { degree: 3, atk: 2.5 }); this.brass(t + 0.2, [b, b + 7, b + 12, b + 17], { atk: 1.8, hold: 1.2, rel: 4, cut: 800, gain: 0.32 });
    }
  }
  // Beaten but alive: the flagship strikes and limps away. Not the death music: a low minor chord
  // that sags, a slow uneven drum, and the home chord comes back dark and late.
  bruised(t) {
    if (!this.started || !this.profile || this.mood === 'title' || t - (this.lastBruise ?? -99) < 10) return; this.lastBruise = t; this.lastSwell = t;
    const b = this.tonic(), low = this.lowTonic();
    this.endFight(t); this.release(this.cur, t, 1.2); this.cur = null; this.lastForce = t;
    this.brass(t, [b, b + 7, b + 12, b + 15], { atk: 1.2, hold: 2.2, rel: 6, cut: 700, gain: 0.45 });
    this.brass(t + 3, [b - 2, b + 5, b + 10, b + 14], { atk: 1.5, hold: 1.5, rel: 6, cut: 560, gain: 0.34 });
    for (const [dt, v] of [[0, 0.5], [0.9, 0.3], [2.1, 0.4], [3, 0.26], [4.4, 0.3]]) this.timp(t + dt, low, v);
    [[1.2, 7], [2.2, 3], [3.4, 2]].forEach(([dt, st]) => this.leadNote(t + dt, b + 24 + st, 0.4, 1.6, 'horn', 0));
    this.hold = Math.max(this.hold, t + 7); this.nChord = t + 5.2; this.deg = 3; this.homeNext = true; this.nMel = Math.max(this.nMel, this.hold + 3);
  }
  nemMotif(t, vel) {
    const F = this.fight, P = this.profile, sh = NEM[F.nem % NEM.length], rh = NEM_RH[(F.nem >>> 3) % NEM_RH.length], beat = P.beat * 0.55; let tt = t;
    sh.forEach((ix, k) => { this.leadNote(tt, this.midiAt(ix, P.base + 24, MODES.phrygian), vel, rh[k] * beat * 1.2, 'horn', 0); tt += rh[k] * beat; });
    this.timp(t, this.lowTonic(), vel * 0.5);
    return tt;
  }
  // an encounter with a shape gets a sting and colours the fight that follows
  encounter(kind, t, o = {}) {
    if (!this.started || !this.profile || this.mood === 'title' || t < this.hold) return;
    const F = this.fight, P = this.profile, b = this.tonic(), low = this.lowTonic(), horn = (dt, m, len, v = 0.5) => this.leadNote(t + dt, m, v, len, 'horn', 0);
    F.flavorT = t;
    switch (kind) {
      case 'ambush':                                             // sudden: no entry, the fight is simply there
        F.flavor = 'ambush'; if (!this.inTension) this.enterFight(t); F.t0 = Math.min(F.t0, t - 11);
        this.brass(t, [b, b + 6, b + 12, b + 13], { atk: 0.06, hold: 0.5, rel: 1.6, cut: 1500, gain: 0.55 }); this.timp(t, low, 0.8); this.timp(t + 0.18, low, 0.5);
        for (const m of [b + 12, b + 13, b + 18]) this.stab(t, m, 0.5);
        break;
      case 'duel': F.flavor = 'duel'; this.timp(t, low, 0.5); this.timp(t + 0.6, low, 0.5); horn(0.1, b + 12, 0.5); horn(0.7, b + 19, 1.6); break;   // formal: two strokes and a call
      case 'nemesis': F.flavor = 'nemesis'; F.nem = o.id >>> 0; this.nemMotif(t + 0.15, 0.8); break;
      case 'laststand':                                          // the patrol has jumped in: the same fight, now in the major
        F.flavor = 'cavalry'; F.heroic = true;
        if (this.inTension) { F.climaxUntil = 0; this.climax(t); } else this.brass(t, [b, b + 7, b + 12, b + 12 + this.third()], { atk: 1, hold: 2, rel: 4, cut: 1500, gain: 0.5 });
        this.theme(t + 1, { part: 'head', beat: 0.42, voice: 'horn', vel: 0.85, pan: 0 });
        break;
      case 'runfight': F.flavor = 'run'; if (this.inTension) F.t0 = Math.min(F.t0, t - 11); this.timp(t, low + 7, 0.4); this.timp(t + 0.15, low + 7, 0.4); this.timp(t + 0.3, low, 0.6); break;
      case 'havendefence': case 'convoyraid': horn(0, b + 12, 0.4); horn(0.45, b + 17, 1.2); this.timp(t + 0.45, low, 0.45); break;
      case 'hunter': F.flavor = 'hunter'; horn(0, b + 13, 0.5); horn(0.55, b + 12, 0.5); horn(1.1, b + 13, 0.5); horn(1.65, b + 12, 1.4); this.timp(t + 1.65, low, 0.5); break;
      case 'friend':                                             // someone who owes us has jumped in: warm, and the fight turns
        F.heroic = true; F.heroT = t + 10; horn(0, b + 12, 0.3, 0.45); horn(0.3, b + 12 + this.third(), 0.3, 0.45); horn(0.6, b + 19, 1.6, 0.55); this.leadNote(t + 0.6, b + 36, 0.35, 2, 'bell', 0.3);
        if (this.inTension) { F.climaxUntil = Math.min(F.climaxUntil, t - 7); this.climax(t + 0.6); }
        break;
      case 'pack': F.flavor = 'run'; this.timp(t, low, 0.45); this.timp(t + 0.22, low, 0.3); this.timp(t + 0.44, low, 0.45); break;       // the howl is the effect's; the drums are ours
      case 'crew': horn(0, b + 12, 0.5, 0.4); horn(0.55, b + 10, 1.2, 0.45); this.timp(t + 0.55, low, 0.45); break;                        // a mixed crew that means it
      case 'danger': horn(0, b + 12, 0.7, 0.36); horn(0.8, b + 13, 1.4, 0.4); break;                                                         // a warning, nothing more
      case 'feint': [[0, 0], [0.3, 3], [0.6, 6]].forEach(([dt, st]) => this.leadNote(t + dt, b + 36 + st, 0.4, 1.2, 'glass', 0)); break;       // something is not what it looks like
    }
  }
  // a story boss: phase 1 stands off (slow, heavy), 2 comes on in person, 3 is fury
  bossPhase(n, t) {
    if (!this.started || !this.profile || this.mood === 'title') return;
    const F = this.fight; F.flavor = 'boss'; F.flavorT = t; F.phase = clamp(n, 1, 3);
    if (!this.inTension && t >= this.hold) this.enterFight(t);
    if (F.phase >= 2) { F.climaxUntil = Math.min(F.climaxUntil, t - 7); this.climax(t + 0.1); }
  }
  // the Rift's mystery lines: a whole-tone line that settles a semitone away from where home is
  epilogue(t) {
    if (!this.started || !this.profile) return;
    const P = this.pending || this.profile, lo = P.base + 36, b = this.tonic();
    [[0, 8], [1.7, 4], [3.4, 10], [5.1, 6], [7, 1]].forEach(([dt, st], n) => { let m = lo + st; while (m > 84) m -= 12; this.leadNote(t + dt, m, 0.42, 3, 'glass', n % 2 ? 0.4 : -0.4); });
    this.brass(t + 6.8, [b + 1, b + 8, b + 13], { atk: 2.5, hold: 2, rel: 5, cut: 600, gain: 0.26 });
    this.hold = Math.max(this.hold, t + 11); this.nMel = Math.max(this.nMel, this.hold + 2);
  }
  // in port the music is warmer and smaller: less hall, a little lower
  setPort(k, t) { k = clamp(k, 0, 1); if (Math.abs(k - this.portK) < 0.04 && !(k === 0 && this.portK) && !(k === 1 && this.portK < 1)) return; this.portK = k; const P = this.profile; if (!P) return; this.wetG.gain.setTargetAtTime(P.wetX * (1 - 0.35 * k), t, 0.5); this.lead.gain.setTargetAtTime(0.36 * (1 - 0.15 * k), t, 0.5); }
  // A new hull, handed over at the yard for T seconds (fx newShip): the home chord opens, the theme's
  // first strain is played through once at a walking pace on bells with a horn under it, and the last
  // note lands as the ship is released.
  handover(t, T = 12, quiet = false) {
    if (!this.started || !this.profile || this.mood === 'title' || t < this.hold || t - this.lastHull < 8) return false; this.lastHull = t;
    const b = this.tonic(), beat = clamp((T - 2.6) / 10, 0.5, 1.1), v = quiet ? 0.5 : 0.8;
    this.forceChord(t, { degree: 0, atk: 1.6, bright: true, gain: quiet ? 1.05 : 1.2, cross: 1.2 });
    if (!quiet) { this.brass(t, [b, b + 12, b + 19, b + 24 + this.third()], { atk: 1.4, hold: 2, rel: 5, cut: 1400, gain: 0.42 }); this.timp(t + 0.05, this.lowTonic(), 0.4); }
    const end = this.themeChords(t + 1.2, { part: 'A', beat, voice: 'bell', double: quiet ? null : 'horn', vel: v, atk: 1.3 });
    if (!quiet) { this.wash(end - 0.6, 0.6, 4, 0.04); this.timp(end, this.lowTonic(), 0.5); [7, 9, 11, 14].forEach((ix, k) => { let m = this.midiAt(ix, this.themeLo(), this.plainScale()); while (m > 88) m -= 12; this.leadNote(end + 0.1 + k * 0.11, m, 0.5, 1.5, 'pluck', (k / 3 - 0.5) * 0.8); }); }
    this.forceChord(end, { degree: 0, atk: 1, bright: true, gain: 1.15 }); this.nChord = end + this.chordLen();
    return true;
  }
  setIon(on, t) { if (on === this.ion) return; this.ion = on; const P = this.profile; if (P) this.outF.frequency.setTargetAtTime(on ? Math.min(650, P.muffle) : P.muffle, t, on ? 0.08 : 0.5); }
  tonic() { const P = this.pending || this.profile; return P.base + (P.base > 40 ? 0 : 12); }   // a low tonic that small speakers can still play
  third() { const P = this.pending || this.profile; return MODES[this.mood === 'dock' ? P.dock : P.space][2]; }
  // the title screen: the theme, whole, then the sky it came from; it returns in other clothes
  title(t) {
    if (this.mood === 'title' && this.started) return;
    this.profile = TITLE; this.pending = null; this.mood = 'title'; this.endFight(t); this.tension = 0;
    this.start(t); this.apply(t); this.release(this.cur, t, 1); this.cur = null;
    this.forceChord(t, { degree: 0, atk: 2.4, gain: 1.1 }); this.nTheme = t + 3.2; this.hold = t + 3.2; this.nMel = t + 30; this.titleN = 0;
  }
  titleTheme(t) {
    if (this.mood !== 'title') return Infinity;
    const k = this.titleN++, v = [['bell', 'horn', 0.74], ['glass', null, 1.0], ['horn', null, 0.8], ['pluck', 'flute', 0.7]][k % 4];
    const end = this.themeChords(t, { beat: v[2], voice: v[0], double: v[1], vel: 0.72, part: k % 4 === 1 ? 'A' : 'full', lo: TITLE.base + 24 + (k % 4 === 1 ? 12 : 0) });
    if (k === 0) { this.wash(t - 0.4, 1.4, 4, 0.035); this.timp(t + 4 * v[2], this.lowTonic(), 0.3); }
    return end + 24 + this.rnd() * 16;
  }
  // out of the title and into the game's own sky
  leaveTitle(t, mood) { if (this.mood !== 'title') return; this.mood = mood; this.nTheme = Infinity; this.hold = Math.min(this.hold, t + 1.5); this.nMel = t + 6 + this.rnd() * 4; this.lastForce = -99; }
  // the fight is over: back to the home chord, a soft horn on top
  resolve(t) {
    this.forceChord(t, { degree: 0, atk: 2.2, bright: true, gain: 1.15 });
    const b = this.tonic(); this.brass(t + 0.3, [b + 12, b + 19, b + 24 + this.third()], { atk: 2.2, hold: 1.5, rel: 5, cut: 900, gain: 0.4 });
    this.hold = Math.max(this.hold, t + 3); this.nMel = Math.min(this.nMel, t + 4);
  }
  // charging the drive
  riser(t, dur) { if (t - this.lastSwell > 6) this.wash(t, Math.max(0.3, dur), 0.8, 0.07, 3200); }
  // out of hyperspace: the new system's home chord, opened up. A capital gets the theme on horns.
  arrival(t) {
    if (!this.started || t < this.hold || t - this.lastSwell < 18) return;
    this.lastSwell = t;
    this.forceChord(t, { degree: 0, atk: 1.6, bright: true, gain: 1.25, cross: 1.2 });
    const P = this.profile, b = this.tonic(), th = this.third(), cap = P.capital;
    this.brass(t, [b, b + 12, b + 19, b + 24 + th], { atk: 1.8, hold: cap ? 3.5 : 2.2, rel: 5, cut: cap ? 1500 : 1300, gain: cap ? 0.56 : 0.5 });
    this.wash(t, 1.6, 4, 0.05); this.timp(t + 0.05, this.lowTonic(), 0.5);
    if (cap) {
      const end = this.theme(t + 1.3, { part: 'head', beat: P.beat * 0.62, voice: 'horn', vel: 0.85, pan: 0 }); this.timp(t + 1.3 + P.beat * 0.62 * 3, this.lowTonic(), 0.4);
      this.hold = Math.max(this.hold, end + 2.5);
    } else {
      const sc = this.scale(), lo = P.base + 36 - P.drop; let i = 4;
      P.motif.slice(0, 3).forEach(([s, d], k) => { if (k) i += s; i = clamp(i, 0, 8); let m = this.midiAt(i, lo, sc); while (m > 86) m -= 12; this.leadNote(t + 1.4 + k * P.beat, m, 0.7, 2, P.voice === 'glass' ? 'glass' : 'bell'); });
      this.hold = Math.max(this.hold, t + 1.4 + 3 * P.beat + 2);
    }
    this.nMel = Math.max(this.nMel, this.hold); this.nShim = Math.min(this.nShim, t + 5);
  }
  // a system nobody has charted: brighter, and a rising figure
  discover(t) {
    if (!this.started || t < this.hold || t - this.lastDisc < 6) return; this.lastDisc = t; this.lastSwell = t;
    this.forceChord(t, { degree: 0, atk: 1.4, bright: true, gain: 1.3, cross: 1.2 });
    const P = this.profile, b = this.tonic(), th = this.third(), sc = this.plainScale(), lo = P.base + 24, step = P.beat / 3;
    this.brass(t, [b, b + 12, b + 19, b + 24 + th, b + 31], { atk: 2.2, hold: 3, rel: 6, cut: 1700, gain: 0.55 });
    this.wash(t, 2.2, 5, 0.06); this.timp(t + 0.05, this.lowTonic(), 0.55);
    [0, 2, 4, 7, 8, 9, 11, 14].forEach((ix, k) => { let m = this.midiAt(ix, lo, sc); while (m > 88) m -= 12; this.leadNote(t + 0.9 + k * step, m, 0.5 + k * 0.04, k === 7 ? 4 : 1.2, k < 4 ? 'pluck' : 'bell', (k / 7 - 0.5) * 0.9); });
    this.hold = Math.max(this.hold, t + 0.9 + 8 * step + 3.5); this.nMel = Math.max(this.nMel, this.hold); this.nShim = Math.min(this.nShim, t + 6);
  }
  // a new hull: the head of the theme, quick and bright, over the home chord
  newHull(t) {
    if (!this.started || this.mood === 'title' || t < this.hold || t - this.lastHull < 8) return; this.lastHull = t;
    const P = this.profile, b = this.tonic();
    this.forceChord(t, { degree: 0, atk: 1.2, bright: true, gain: 1.2, cross: 1 });
    this.brass(t, [b, b + 12, b + 19, b + 24 + this.third()], { atk: 0.9, hold: 2, rel: 4, cut: 1500, gain: 0.5 });
    const end = this.theme(t + 0.15, { part: 'head', beat: 0.36, voice: 'bell', vel: 0.85 }); this.theme(t + 0.15, { part: 'head', beat: 0.36, voice: 'horn', vel: 0.6, lo: this.themeLo() - 12, pan: 0 });
    this.timp(t + 0.15 + 0.36 * 3, this.lowTonic(), 0.45);
    this.hold = Math.max(this.hold, end + 2.5); this.nMel = Math.max(this.nMel, this.hold);
  }
  // Crossing the Rift. For T seconds (the cinematic, HUD hidden) everything climbs over the dominant;
  // on the far side the theme arrives whole, on brass and bells, and a bVI, bVII, I coda closes it.
  rift(t, T = 5.2) {
    if (!this.started) return; this.lastSwell = t; this.lastForce = t; this.endFight(t); this.nTheme = Infinity;
    if (this.pending) { this.profile = this.pending; this.pending = null; }
    this.mood = 'dock'; this.apply(t);
    const P = this.profile, b = this.tonic(), low = this.lowTonic(), sc = this.plainScale(), lo = this.themeLo();
    this.release(this.cur, t, 0.9); this.cur = null;
    // the climb
    let V = b + 7; if (V > 52) V -= 12;
    this.brass(t, [V, V + 7, V + 12, V + 14, V + 17], { atk: T * 0.94, hold: 0.15, rel: 1.1, cut: 1700, gain: 0.62 });
    this.wash(t, T * 0.97, 1, 0.1, 1800);
    for (let k = 0, x = 0; x < 0.985; k++, x = 1 - Math.pow(0.84, k)) this.timp(t + T * x, V - (V > 45 ? 12 : 0), 0.14 + 0.5 * x * x);       // a roll that tightens
    for (let k = 0; k < 9; k++) { let m = this.midiAt(4 + k, lo, sc); while (m > 88) m -= 12; this.leadNote(t + 0.5 + (T - 0.9) * (k / 9), m, 0.35 + k * 0.05, 1.5, 'bell', (k / 8 - 0.5) * 1.2); }
    // the far side
    const h = t + T, beat = 0.66;
    this.wash(h, 0.04, 6, 0.1, 2200); this.timp(h, low, 0.85); this.timp(h + 4 * beat, low, 0.5); this.timp(h + 8 * beat, low, 0.55); this.timp(h + 14 * beat, low, 0.6);
    const end = this.themeChords(h, { beat, voice: 'bell', double: 'horn', vel: 0.85, atk: 0.9, lo });
    for (const [deg, bt] of THEME_CHORDS) { const r0 = b + sc[deg] - (sc[deg] > 6 ? 12 : 0), tri = [sc[(deg + 2) % 7] - sc[deg], sc[(deg + 4) % 7] - sc[deg]].map(v => (v + 12) % 12); this.brass(h + bt * beat, [r0, r0 + 12, r0 + 12 + tri[0], r0 + 12 + tri[1]], { atk: 0.5, hold: beat * 1.6, rel: 2.4, cut: 1500, gain: 0.5 }); }
    // coda
    let tt = end + 0.3; this.release(this.cur, tt, 0.8); this.cur = null;
    [[8, 2.7, 1200, 0.6], [10, 2.7, 1500, 0.66], [0, 7, 2000, 0.8]].forEach(([root, dur, cut, gain], k) => {
      const r0 = b + root - (root > 6 ? 12 : 0);
      this.brass(tt, [r0, r0 + 12, r0 + 16, r0 + 19, r0 + 24, ...(k === 2 ? [r0 + 26] : [])], { atk: k === 2 ? 1.6 : 1.1, hold: dur - 1.4, rel: 3.2, cut, gain });
      this.timp(tt + 0.05, r0 - (r0 > 45 ? 12 : 0), k === 2 ? 0.85 : 0.55);
      if (k === 2) {
        this.wash(tt, 1.6, 6, 0.09); this.nChord = tt + 0.4; this.homeNext = true;
        [0, 2, 4, 7, 9, 11, 14, 16, 14, 11, 9, 7].forEach((ix, n) => { let m = this.midiAt(ix, P.base + 24, MODES.lydian); while (m > 88) m -= 12; this.leadNote(tt + 1.4 + n * 0.3, m, 0.6, 2, n % 2 ? 'pluck' : 'bell', Math.sin(n) * 0.6); });
        this.hold = tt + 8; this.nMel = this.hold + 3; this.nShim = tt + 4;
      }
      tt += dur;
    });
    this.riftEnd = tt;
  }
  // The death scene (5.8 s on screen): a heartbeat, the breath before the hull goes at `boom`, a long
  // dark chord, and when the picture cuts home the theme's first notes in the minor, slowly.
  death(t, boom = 1.9, cut = 4.5) {
    if (!this.started || !this.profile || this.mood === 'title') return; this.lastSwell = t; this.endFight(t);
    const P = this.profile, b = this.tonic(), low = this.lowTonic();
    this.release(this.cur, t, 0.5); this.cur = null; this.lastForce = t;
    for (const [dt, v] of [[0.2, 0.5], [0.52, 0.32], [1.1, 0.55], [1.42, 0.36]]) this.timp(t + dt, low, v);
    this.wash(t + 0.3, boom - 0.35, 0.25, 0.06, 3000);
    this.brass(t + boom + 0.2, [b, b + 7, b + 12, b + 15], { atk: 2.6, hold: 3, rel: 7, cut: 520, gain: 0.5 });
    this.leadNote(t + boom + 0.9, b + 36 + 7, 0.35, 3, 'glass', 0);
    const beat = Math.max(0.9, P.beat * 0.95), end = this.theme(t + cut, { part: 'head', beat, voice: 'bell', vel: 0.62, sc: MODES.aeolian, lo: P.base + 24 + (P.base < 39 ? 12 : 0), pan: 0 });
    this.hold = end + 3; this.nChord = end + 0.8; this.nMel = this.hold + 2; this.deg = 3; this.homeNext = true;
  }
}

// ---------------------------------------------------------------- effects
// [cooldown s, nominal length s, pool (0 small, 1 large)]
const LIM = {
  bolt: [0.07, 0.25, 0], heavy: [0.085, 0.3, 0], ion: [0.075, 0.25, 0], plasma: [0.09, 0.5, 0], nova: [0.12, 0.8, 0], rail: [0.06, 0.2, 0],
  flak: [0.07, 0.15, 0], beam: [0.11, 0.25, 0], missile: [0.18, 0.7, 0], shield: [0.09, 0.2, 0], hull: [0.09, 0.25, 0],
  blast: [0.12, 0.9, 0], explode: [0.14, 1.2, 1], jumpCharge: [0.5, 1.5, 1], jumpBoom: [0.5, 2.2, 1], landing: [0.6, 1, 0], dock: [0.6, 0.6, 1], launch: [0.6, 1.4, 1],
  purchase: [0.25, 0.7, 1], refit: [0.3, 0.8, 1], hire: [0.5, 1, 1], upgrade: [0.8, 1.4, 1], coin: [0.35, 0.4, 0], accept: [0.3, 0.5, 1], complete: [0.5, 1.4, 1], jobFail: [0.6, 1, 1],
  rating: [2, 2, 1], click: [0.035, 0.05, 1], alarm: [1.1, 0.5, 1], death: [2, 4.6, 1], chime: [0.6, 1.2, 0], story: [1.5, 2.2, 1], disable: [0.4, 0.6, 0], sparkle: [1, 1.2, 0],
  find: [0.8, 1.6, 1], sting: [1.2, 2, 1], sour: [1.2, 1.4, 1], plunder: [0.6, 1, 1], lost: [1.5, 2, 1], hail: [0.6, 0.6, 1], hailEnd: [0.3, 0.4, 1], tick: [0.2, 0.08, 1],
  wind: [1.5, 1, 1], fightOver: [1.5, 0.6, 0], burn: [0.6, 0.5, 0], callout: [0.9, 0.7, 0], morale: [1.5, 1, 1], bossSting: [2, 2, 1], shieldbreak: [0.4, 0.5, 0], ionhit: [0.5, 0.8, 0], lockwarn: [1.5, 1.4, 1], lockpip: [0.8, 0.2, 0],
  evaded: [0.8, 0.4, 0], ram: [0.6, 0.8, 1], boardTick: [0.25, 0.1, 1], pod: [0.5, 0.3, 0], loot: [0.6, 0.7, 0], salvage: [2, 0.7, 0], rescue: [1.5, 1.6, 1], control: [2, 1.8, 1], saga: [3, 1.6, 0], storybeat: [1.5, 1.2, 1], sputter: [2, 0.5, 0],
  howl: [4, 2.4, 1], strip: [1.5, 0.8, 0], tow: [2.5, 1.4, 1], nest: [3, 1.6, 1], swarm: [3, 1.8, 1], shock: [0.5, 0.5, 0], deadTick: [0.9, 0.2, 1], buyoff: [2, 1, 1], betrayal: [3, 1.8, 1], grapple: [2, 1, 1], breach: [2, 1.4, 1], thanks: [3, 1.4, 1],
  mineLaid: [1.2, 0.3, 0], mineArmed: [1.5, 0.1, 0], mineTrip: [0.8, 0.8, 0], minefield: [6, 1.6, 1], torpedo: [0.8, 1.6, 0], emp: [1.2, 1.6, 1], dronePop: [0.5, 0.4, 0],
  orderPlaced: [0.6, 0.5, 1], fit: [0.5, 1.4, 1], offer: [8, 1, 1], declined: [6, 0.5, 1], fleet: [3, 1, 1], home: [3, 2, 1], page: [1.5, 0.3, 1], stamp: [1, 0.5, 1], noticeBell: [3, 5, 1], noticeTick: [5, 5, 1], lifted: [4, 3, 1], revolt: [8, 3, 1], stripe: [5, 3, 1], picket: [5, 2, 1], launchReady: [5, 2, 1],
  teller: [4, 0.4, 1], clatter: [3, 1, 0], tannoy: [5, 1.6, 0],
  mayday: [2.5, 1.6, 0], rumble: [1.2, 1.6, 0], warhorn: [5, 3, 1], npcjump: [0.25, 0.6, 0], flyby: [0.4, 0.7, 0], siege: [3, 2.4, 1], tribute: [1.5, 1.6, 1], news: [1.5, 0.7, 1], distress: [3, 2.6, 1],
};
const MINOR_CAP = 8, MAJOR_CAP = 8;   // small sounds and big ones are counted apart, so neither starves the other
const THIN = { bolt: 1, heavy: 1, ion: 1, plasma: 0.8, nova: 0.6, rail: 1, flak: 1, beam: 1, shield: 1, hull: 1, missile: 0.6, blast: 0.6, coin: 0.5, explode: 0.35, chime: 0.3, npcjump: 1, flyby: 1, rumble: 0.3, strip: 1, shock: 1, mineLaid: 1, mineArmed: 1, mineTrip: 0.6, torpedo: 0.6, dronePop: 1, burn: 1, callout: 0.6, shieldbreak: 0.8, ionhit: 0.8, lockpip: 1, evaded: 1, pod: 1, loot: 0.5, salvage: 1, morale: 0.5 };  // how much game speed stretches a cooldown
// gun families: start pitch, how far it falls, length, square under the saw, sub thump, noise, level, top of the low-pass
const GUNS = {
  bolt: { f: 1500, drop: 0.2, dur: 0.1, sq: 0.35, sub: 0, nz: 0, lvl: 0.5, lp: 3600 },
  heavy: { f: 640, drop: 0.17, dur: 0.2, sq: 0.85, sub: 0.6, nz: 0.15, lvl: 0.5, lp: 2600 },
  ion: { f: 1250, drop: 0.42, dur: 0.17, sq: 0.2, sub: 0, nz: 0, lvl: 0.42, lp: 3800, fm: [190, 620] },
  plasma: { f: 470, drop: 0.16, dur: 0.34, sq: 0.6, sub: 0.75, nz: 0.4, lvl: 0.5, lp: 2200, q: 3 },
  nova: { f: 880, drop: 0.07, dur: 0.5, sq: 0.5, sub: 1, nz: 0.5, lvl: 0.55, lp: 3000, tail: true },
  rail: { f: 2300, drop: 0.5, dur: 0.06, sq: 0.1, sub: 0.25, nz: 0.9, lvl: 0.4, lp: 5200, crack: true },
};
const MKF = [1, 0.87, 0.76], MKD = [1, 1.15, 1.32], MKL = [1, 1.1, 1.22];   // a higher mark is lower, longer, louder
const FIXED = { blaster: 'bolt', heavyblast: 'heavy', ion: 'ion', beam: 'beam', missile: 'missile', flak: 'flak', plasma: 'plasma', nova: 'nova', fedrail: 'rail' };
const FAMILY = { torpedo: 'torpedo', blaster: 'bolt', heavy: 'heavy', flak: 'flak', missile: 'missile', ion: 'ion', beam: 'beam', plasma: 'plasma', nova: 'nova' };
// which voice a weapon id speaks with, and its mark
export function gunVoice(w, kind) {
  if (kind === 'torpedo') return ['torpedo', clamp((OUTFITS[w] || {}).mk || 1, 1, 3)];
  const o = OUTFITS[w]; if (!o) return [kind === 'missile' ? 'missile' : kind === 'beam' ? 'beam' : 'bolt', 1];
  return [FAMILY[o.family] || FIXED[w] || (o.shot === 'missile' ? 'missile' : o.shot === 'beam' ? 'beam' : 'bolt'), clamp(o.mk || 1, 1, 3)];
}

class Sfx {
  constructor(eng, music) { this.e = eng; this.m = music; this.last = {}; this.pool = [[], []]; this.speed = 1; this.stats = { played: 0, dropped: 0, by: {} }; }
  play(name, o = {}, t = this.e.ctx.currentTime) {
    const L = LIM[name]; if (!L || !this[name]) return false;
    const cd = L[0] * (1 + (this.speed - 1) * 0.14 * (THIN[name] || 0));
    if (t - (this.last[name] ?? -99) < cd) { this.stats.dropped++; return false; }
    if ((o.vol ?? 1) < 0.03) return false;
    const pool = this.pool[L[2]]; let n = 0; for (const v of pool) if (v > t) pool[n++] = v; pool.length = n;
    if (n >= (L[2] ? MAJOR_CAP : MINOR_CAP)) { this.stats.dropped++; return false; }
    this.last[name] = t; pool.push(t + L[1]); this.stats.played++; this.stats.by[name] = (this.stats.by[name] || 0) + 1;
    const busy = 1 / Math.sqrt(1 + n / 5);                     // a crowd of voices is each a little quieter
    this[name](t, { ...o, vol: (o.vol ?? 1) * busy });
    return true;
  }
  out(o, lvl, wet) { const e = this.e; e.begin(); return o.raw ? e.strip(e.raw, e.raw, o.pan || 0, lvl * (o.vol ?? 1), 0) : e.strip(e.sfxBus, e.sfxWet, o.pan || 0, lvl * (o.vol ?? 1), wet); }   // o.raw: straight to the limiter, past the buses and the hall
  note(dst, t, f, lv, tau, type = 'sine', atk = 0.006) { const e = this.e, os = e.osc(type, f, t, t + atk + tau * 7), g = e.gain(0); os.connect(g); g.connect(dst); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lv, t + atk); g.gain.setTargetAtTime(0, t + atk, tau); return os; }
  bell(dst, t, f, lv, tau) { this.note(dst, t, f, lv, tau); if (f * 2.76 < 7000) this.note(dst, t, f * 2.76, lv * 0.12, tau * 0.35); this.note(dst, t, f * 2, lv * 0.2, tau * 0.6); }
  // a short soft-brass note (two saws through a low-pass), for stings
  horn(dst, t, f, lv, len, cut = 1700) { const e = this.e, lp = e.filt('lowpass', cut, 0.8), g = e.gain(0); lp.connect(g); g.connect(dst); for (const d of [-7, 7]) { const os = e.osc('sawtooth', f, t, t + len + 0.9, d); os.connect(lp); } sweep(lp.frequency, t, cut * 0.45, cut, 0.07); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lv, t + 0.025); g.gain.setTargetAtTime(lv * 0.75, t + 0.03, 0.2); g.gain.setTargetAtTime(0, t + len, 0.14); }
  thud(dst, t, f, lv, tau = 0.12) { const e = this.e, th = e.osc('sine', f, t, t + tau * 7 + 0.05), g = e.gain(0); sweep(th.frequency, t, f * 1.5, f * 0.75, 0.08); th.connect(g); g.connect(dst); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lv, t + 0.005); g.gain.setTargetAtTime(0, t + 0.005, tau); }

  // ---- guns
  gun(t, o, G) {
    const e = this.e, mk = clamp(o.mk || 1, 1, 3) - 1, f0 = G.f * MKF[mk] * (0.95 + e.rnd() * 0.1) * (o.own ? 1 : 0.86), dur = G.dur * MKD[mk];
    const s = this.out(o, G.lvl * MKL[mk], 0.1), g = e.gain(0), bp = e.filt('bandpass', f0 * 0.7, G.q || 0.9), lp = e.filt('lowpass', G.lp);
    const a = e.osc('sawtooth', f0, t, t + dur + 0.03), b = e.osc('square', f0 * 0.5, t, t + dur + 0.03), bg = e.gain(G.sq);
    sweep(a.frequency, t, f0, f0 * G.drop, dur); sweep(b.frequency, t, f0 * 0.5, f0 * G.drop * 0.6, dur); sweep(bp.frequency, t, f0 * 0.9, f0 * Math.max(0.3, G.drop * 1.5), dur);
    if (G.fm) { const m = e.osc('sine', G.fm[0], t, t + dur + 0.03), mg = e.gain(G.fm[1]); m.connect(mg); mg.connect(a.frequency); }
    a.connect(bp); b.connect(bg); bg.connect(bp); bp.connect(lp); lp.connect(g); g.connect(s.in);
    perc(g.gain, t, 1, G.crack ? 0.001 : 0.004, dur);
    const sub = G.sub + (mk === 2 ? 0.35 : mk === 1 ? 0.12 : 0);
    if (sub > 0) this.thud(s.in, t, 110 * MKF[mk], 0.8 * Math.min(1.2, sub), 0.05 + dur * 0.25);
    if (G.nz) { const n = e.noiseSrc(t, t + dur + 0.05), nf = e.filt(G.crack ? 'highpass' : 'bandpass', G.crack ? 2500 : f0 * 1.2, 0.8), ng = e.gain(0); n.connect(nf); nf.connect(ng); ng.connect(s.in); perc(ng.gain, t, G.nz * 0.6, 0.002, G.crack ? 0.04 : dur * 0.7); }
    if (G.tail) { this.note(s.in, t + 0.02, f0 * 1.5, 0.12, 0.3); this.note(s.in, t + 0.02, f0 * 2.01, 0.07, 0.22); }
    e.end(...s.nodes);
  }
  bolt(t, o) { this.gun(t, o, GUNS.bolt); }
  heavy(t, o) { this.gun(t, o, GUNS.heavy); }
  ion(t, o) { this.gun(t, o, GUNS.ion); }
  plasma(t, o) { this.gun(t, o, GUNS.plasma); }
  nova(t, o) { this.gun(t, o, GUNS.nova); }
  rail(t, o) { this.gun(t, o, GUNS.rail); }
  flak(t, o) {
    const e = this.e, mk = clamp(o.mk || 1, 1, 3) - 1, s = this.out(o, 0.46 * MKL[mk], 0.08), n = e.noiseSrc(t, t + 0.1), bp = e.filt('bandpass', (1500 + e.rnd() * 500) * MKF[mk], 0.8), g = e.gain(0);
    n.connect(bp); bp.connect(g); g.connect(s.in); perc(g.gain, t, 1, 0.002, 0.06 * MKD[mk]);
    this.thud(s.in, t, 200 * MKF[mk], 0.7, 0.03);
    e.end(...s.nodes);
  }
  beam(t, o) {
    const e = this.e, mk = clamp(o.mk || 1, 1, 3) - 1, k = MKF[mk], dur = 0.2, s = this.out(o, 0.17 * MKL[mk], 0.1), g = e.gain(0), bp = e.filt('bandpass', 820 * k, 1.6), trem = e.gain(0.7);
    for (const f of [176, 264.5, 353]) { const os = e.osc('sawtooth', f * k * (0.99 + e.rnd() * 0.02), t, t + dur + 0.05); os.connect(bp); }
    const l = e.osc('sine', 37 - mk * 5, t, t + dur + 0.05), lg = e.gain(0.3); l.connect(lg); lg.connect(trem.gain);
    const hi = e.osc('sine', 1320 * k, t, t + dur + 0.05), hg = e.gain(0.08); hi.connect(hg); hg.connect(trem);
    bp.connect(trem); trem.connect(g); g.connect(s.in);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.02); g.gain.setValueAtTime(1, t + dur - 0.08); g.gain.linearRampToValueAtTime(0, t + dur + 0.04);
    e.end(...s.nodes);
  }
  missile(t, o) {
    const e = this.e, mk = clamp(o.mk || 1, 1, 3) - 1, k = MKF[mk], s = this.out(o, 0.4 * MKL[mk], 0.2), n = e.noiseSrc(t, t + 0.7), bp = e.filt('bandpass', 300, 1.4), g = e.gain(0);
    sweep(bp.frequency, t, 320 * k, 2100 * k, 0.5); n.connect(bp); bp.connect(g); g.connect(s.in);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.03); g.gain.setTargetAtTime(0, t + 0.08, 0.16 * MKD[mk]);
    const r = e.osc('sawtooth', 80, t, t + 0.6), rl = e.filt('lowpass', 380), rg = e.gain(0); sweep(r.frequency, t, 75 * k, 170 * k, 0.5);
    r.connect(rl); rl.connect(rg); rg.connect(s.in); perc(rg.gain, t, 0.7, 0.02, 0.5);
    e.end(...s.nodes);
  }
  // ---- hits
  shield(t, o) {
    const e = this.e, f = (o.own ? 880 : 1180) * (0.92 + e.rnd() * 0.16), s = this.out(o, o.own ? 0.38 : 0.28, 0.25), g = e.gain(0);
    const a = e.osc('sine', f, t, t + 0.3), m = e.osc('sine', f * 0.31, t, t + 0.3), mg = e.gain(f * 0.45), b = e.osc('sine', f * 1.5, t, t + 0.3), bg = e.gain(0.3);
    sweep(a.frequency, t, f, f * 0.62, 0.16); m.connect(mg); mg.connect(a.frequency); a.connect(g); b.connect(bg); bg.connect(g); g.connect(s.in);
    perc(g.gain, t, 1, 0.004, 0.17);
    e.end(...s.nodes);
  }
  hull(t, o) {
    const e = this.e, s = this.out(o, o.own ? 0.5 : 0.36, 0.12), n = e.noiseSrc(t, t + 0.14), lp = e.filt('lowpass', o.own ? 700 : 1000), g = e.gain(0);
    n.connect(lp); lp.connect(g); g.connect(s.in); perc(g.gain, t, 1, 0.003, 0.09);
    const th = e.osc('sine', 150, t, t + 0.2), tg = e.gain(0); sweep(th.frequency, t, o.own ? 140 : 180, 60, 0.12); th.connect(tg); tg.connect(s.in); perc(tg.gain, t, 0.9, 0.003, 0.13);
    for (const f of [415, 622]) { const c = e.osc('square', f * (0.95 + e.rnd() * 0.1), t, t + 0.25), cl = e.filt('lowpass', 1800), cg = e.gain(0); c.connect(cl); cl.connect(cg); cg.connect(s.in); perc(cg.gain, t, 0.12, 0.002, 0.14); }
    if (o.rear) { this.thud(s.in, t, 95, 0.55, 0.1); const c = e.osc('square', 277, t, t + 0.3), cl = e.filt('lowpass', 1200), cg = e.gain(0); c.connect(cl); cl.connect(cg); cg.connect(s.in); perc(cg.gain, t, 0.16, 0.002, 0.2); }   // a hit from astern goes deeper
    e.end(...s.nodes);
  }
  blast(t, o) { this.explode(t, { ...o, size: 42, vol: (o.vol ?? 1) * 0.8 }); }
  explode(t, o) {
    const e = this.e, k = clamp((o.size || 90) / 90, 0.45, 4), rk = Math.sqrt(k), dur = 0.6 + 0.55 * k;
    const s = this.out(o, Math.min(0.8, 0.3 * (0.7 + 0.42 * k)), 0.3), n = e.noiseSrc(t, t + dur + 0.6, 0.7), lp = e.filt('lowpass', 2000, 0.6), g = e.gain(0);
    sweep(lp.frequency, t, 2600 / rk, 85, dur * 0.85); n.connect(lp); lp.connect(g); g.connect(s.in);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.006); g.gain.setTargetAtTime(0, t + 0.02, dur / 4);
    const sub = e.osc('sine', 100, t, t + dur + 0.4), sg = e.gain(0); sweep(sub.frequency, t, 115 / rk, 30, dur * 0.6); sub.connect(sg); sg.connect(s.in);
    sg.gain.setValueAtTime(0, t); sg.gain.linearRampToValueAtTime(0.9, t + 0.008); sg.gain.setTargetAtTime(0, t + 0.03, dur / 4.5);
    const c = e.noiseSrc(t, t + 0.06), ch = e.filt('highpass', 1400), cg = e.gain(0); c.connect(ch); ch.connect(cg); cg.connect(s.in); perc(cg.gain, t, 0.5, 0.001, 0.035);
    if (k > 1.2) {                                             // a big ship comes apart in stages
      const n2 = e.noiseSrc(t + 0.14, t + dur + 0.9, 0.5), l2 = e.filt('lowpass', 500, 0.7), g2 = e.gain(0); n2.connect(l2); l2.connect(g2); g2.connect(s.in);
      sweep(l2.frequency, t + 0.14, 700, 70, dur); g2.gain.setValueAtTime(0, t + 0.14); g2.gain.linearRampToValueAtTime(0.7, t + 0.2); g2.gain.setTargetAtTime(0, t + 0.24, dur / 3.2);
    }
    e.end(...s.nodes);
  }
  disable(t, o) { const e = this.e, s = this.out(o, 0.3, 0.25), a = e.osc('triangle', 500, t, t + 0.6), lp = e.filt('lowpass', 1500), g = e.gain(0); sweep(a.frequency, t, 620, 120, 0.45); a.connect(lp); lp.connect(g); g.connect(s.in); perc(g.gain, t, 1, 0.01, 0.42); e.end(...s.nodes); }
  // ---- travel
  jumpCharge(t, o) {   // as long as the drive actually takes: 1.5 s on a lane, longer on a thin one, 3 s blind
    const e = this.e, dur = clamp(o.dur || 1.5, 0.25, 3.4), s = this.out(o, 0.16, 0.3), g = e.gain(0), lp = e.filt('lowpass', 200, 2), end = t + dur + 0.1;
    const a = e.osc('sawtooth', 55, t, end), b = e.osc('sawtooth', 55.6, t, end), w = e.osc('sine', 220, t, end), wg = e.gain(0.12);
    for (const os of [a, b]) { sweep(os.frequency, t, 52, 230, dur); os.connect(lp); }
    sweep(w.frequency, t, 300, 1500, dur); w.connect(wg); wg.connect(g); sweep(lp.frequency, t, 220, 2600, dur); lp.connect(g);
    const n = e.noiseSrc(t, end), bp = e.filt('bandpass', 500, 1.2), ng = e.gain(0.5); sweep(bp.frequency, t, 400, 4200, dur); n.connect(bp); bp.connect(ng); ng.connect(g);
    const trem = e.gain(1); g.connect(trem); trem.connect(s.in);
    if (o.blind) { const l = e.osc('sine', 9, t, end), lg = e.gain(0.35); sweep(l.frequency, t, 6, 19, dur); l.connect(lg); lg.connect(trem.gain); }   // no lane: the drive shudders
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + dur * 0.3); g.gain.linearRampToValueAtTime(1, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.06);
    e.end(...s.nodes);
  }
  jumpBoom(t, o) {
    const e = this.e, s = this.out(o, 0.36 * (o.big ? 1.3 : 1), 0.55), sub = e.osc('sine', 70, t, t + 2.2), sg = e.gain(0);
    sweep(sub.frequency, t, 82, 28, 1.3); sub.connect(sg); sg.connect(s.in); sg.gain.setValueAtTime(0, t); sg.gain.linearRampToValueAtTime(1, t + 0.012); sg.gain.setTargetAtTime(0, t + 0.05, 0.4);
    const n = e.noiseSrc(t, t + 2), lp = e.filt('lowpass', 4000, 0.8), ng = e.gain(0); sweep(lp.frequency, t, 4200, 140, 1.3); n.connect(lp); lp.connect(ng); ng.connect(s.in);
    ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(0.55, t + 0.01); ng.gain.setTargetAtTime(0, t + 0.04, 0.34);
    const f = this.m.freqAt(7); this.bell(s.in, t + 0.02, f, 0.1, 0.7); this.bell(s.in, t + 0.02, f * 1.5, 0.06, 0.6);
    e.end(...s.nodes);
  }
  // somebody else coming out of, or going into, hyperspace
  npcjump(t, o) {
    const e = this.e, inn = o.dir !== 'out', s = this.out(o, 0.28, 0.45), n = e.noiseSrc(t, t + 0.5), bp = e.filt('bandpass', 900, 1.5), g = e.gain(0);
    sweep(bp.frequency, t, inn ? 3200 : 500, inn ? 380 : 3400, 0.32); n.connect(bp); bp.connect(g); g.connect(s.in); perc(g.gain, t, 1, inn ? 0.01 : 0.2, inn ? 0.32 : 0.12);
    if (inn) this.thud(s.in, t + 0.02, 70, 0.7, 0.1);
    e.end(...s.nodes);
  }
  flyby(t, o) {   // a ship lifting from a port, or setting down
    const e = this.e, s = this.out(o, 0.3, 0.3), n = e.noiseSrc(t, t + 0.7), bp = e.filt('bandpass', 600, 1.2), g = e.gain(0);
    sweep(bp.frequency, t, o.up ? 350 : 1300, o.up ? 1400 : 320, 0.5); n.connect(bp); bp.connect(g); g.connect(s.in); perc(g.gain, t, 1, 0.15, 0.4);
    e.end(...s.nodes);
  }
  landing(t, o) {
    const e = this.e, dur = clamp(o.dur || 1, 0.3, 1.1), s = this.out(o, 0.28, 0.25), n = e.noiseSrc(t, t + dur + 0.3), bp = e.filt('bandpass', 1800, 1.3), g = e.gain(0);
    sweep(bp.frequency, t, 1900, 280, dur); n.connect(bp); bp.connect(g); g.connect(s.in);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + dur * 0.35); g.gain.linearRampToValueAtTime(0, t + dur + 0.2);
    const a = e.osc('sine', 300, t, t + dur + 0.1), ag = e.gain(0); sweep(a.frequency, t, 320, 110, dur); a.connect(ag); ag.connect(s.in); perc(ag.gain, t, 0.35, dur * 0.4, dur * 0.6);
    e.end(...s.nodes);
  }
  dock(t, o) {
    const e = this.e, s = this.out(o, 0.46, 0.3);
    for (const [dt, lv] of [[0, 1], [0.17, 0.55]]) {
      this.thud(s.in, t + dt, 70, lv, 0.04);
      const n = e.noiseSrc(t + dt, t + dt + 0.1), lp = e.filt('lowpass', 650), ng = e.gain(0); n.connect(lp); lp.connect(ng); ng.connect(s.in); perc(ng.gain, t + dt, lv * 0.7, 0.002, 0.05);
    }
    const h = e.noiseSrc(t + 0.2, t + 0.75), hp = e.filt('highpass', 3200), hg = e.gain(0); h.connect(hp); hp.connect(hg); hg.connect(s.in); perc(hg.gain, t + 0.22, 0.09, 0.05, 0.4);
    this.bell(s.in, t + 0.3, this.m.freqAt(4), 0.12, 0.5);
    e.end(...s.nodes);
  }
  launch(t, o) {
    const e = this.e, s = this.out(o, 0.17, 0.25), n = e.noiseSrc(t, t + 1.5), bp = e.filt('bandpass', 250, 1.1), g = e.gain(0);
    sweep(bp.frequency, t, 240, 1500, 1); n.connect(bp); bp.connect(g); g.connect(s.in);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.35); g.gain.setTargetAtTime(0, t + 0.5, 0.28);
    const r = e.osc('sawtooth', 60, t, t + 1.4), rl = e.filt('lowpass', 380), rg = e.gain(0); sweep(r.frequency, t, 58, 118, 1); r.connect(rl); rl.connect(rg); rg.connect(s.in);
    rg.gain.setValueAtTime(0, t); rg.gain.linearRampToValueAtTime(0.8, t + 0.3); rg.gain.setTargetAtTime(0, t + 0.45, 0.25);
    e.end(...s.nodes);
  }
  // ---- money and work (tuned to the system's key)
  purchase(t, o) { const e = this.e, s = this.out(o, 0.18, 0.3), m = this.m; this.bell(s.in, t, m.freqAt(11), 0.8, 0.14); this.bell(s.in, t + 0.085, m.freqAt(14), 1, 0.3); e.end(...s.nodes); }
  refit(t, o) {   // a yard at work: three ratchet clicks, then the bell
    const e = this.e, s = this.out(o, 0.2, 0.3), m = this.m;
    for (let k = 0; k < 3; k++) { const n = e.noiseSrc(t + k * 0.07, t + k * 0.07 + 0.04), bp = e.filt('bandpass', 2200 + k * 300, 3), g = e.gain(0); n.connect(bp); bp.connect(g); g.connect(s.in); perc(g.gain, t + k * 0.07, 0.6, 0.002, 0.025); }
    this.bell(s.in, t + 0.24, m.freqAt(9), 0.8, 0.2); this.bell(s.in, t + 0.33, m.freqAt(13), 0.9, 0.35);
    e.end(...s.nodes);
  }
  hire(t, o) { const e = this.e, s = this.out(o, 0.2, 0.4), m = this.m; this.horn(s.in, t, m.freqAt(4), 0.6, 0.16, 1400); this.horn(s.in, t + 0.2, m.freqAt(7), 0.7, 0.45, 1500); this.bell(s.in, t + 0.2, m.freqAt(14), 0.35, 0.4); e.end(...s.nodes); }
  upgrade(t, o) { const e = this.e, s = this.out(o, 0.12, 0.5), m = this.m; [0, 2, 4, 7, 9, 11, 14].forEach((ix, k) => this.bell(s.in, t + k * 0.075, m.freqAt(ix + 7), 0.6 + k * 0.06, k === 6 ? 0.7 : 0.25)); e.end(...s.nodes); }
  coin(t, o) { const e = this.e, s = this.out(o, 0.18, 0.25), m = this.m, ix = 9 + clamp(Math.round((o.size || 0) * 1.2), 0, 7); this.bell(s.in, t, m.freqAt(ix), 1, 0.11); this.bell(s.in, t + 0.06, m.freqAt(ix + 2), 0.7, 0.16); e.end(...s.nodes); }
  plunder(t, o) {   // a hold being emptied: a clank, then coins tumbling down
    const e = this.e, s = this.out(o, 0.2, 0.35), m = this.m; this.thud(s.in, t, 120, 0.8, 0.05);
    for (const f of [530, 797]) { const c = e.osc('square', f, t, t + 0.3), cl = e.filt('lowpass', 2000), cg = e.gain(0); c.connect(cl); cl.connect(cg); cg.connect(s.in); perc(cg.gain, t, 0.14, 0.002, 0.16); }
    [16, 14, 13, 11, 14].forEach((ix, k) => this.bell(s.in, t + 0.12 + k * 0.07, m.freqAt(ix), 0.7, 0.1 + (k === 4 ? 0.2 : 0)));
    e.end(...s.nodes);
  }
  tribute(t, o) { const e = this.e, s = this.out(o, 0.2, 0.5), m = this.m; this.horn(s.in, t, m.freqAt(0), 0.5, 0.9, 1200); this.horn(s.in, t, m.freqAt(4), 0.45, 0.9, 1200); [9, 11, 14, 16, 18].forEach((ix, k) => this.bell(s.in, t + 0.1 + k * 0.08, m.freqAt(ix), 0.7, k === 4 ? 0.5 : 0.14)); e.end(...s.nodes); }
  accept(t, o) { const e = this.e, s = this.out(o, 0.15, 0.3), m = this.m, lp = e.filt('lowpass', 2600); lp.connect(s.in); this.note(lp, t, m.freqAt(7), 0.9, 0.08, 'triangle'); this.note(lp, t + 0.11, m.freqAt(11), 1, 0.16, 'triangle'); e.end(...s.nodes); }
  complete(t, o) { const e = this.e, s = this.out(o, 0.15, 0.5), m = this.m; [7, 9, 11].forEach((ix, k) => this.bell(s.in, t + k * 0.1, m.freqAt(ix), 0.7, 0.2)); this.bell(s.in, t + 0.32, m.freqAt(14), 1, 0.75); e.end(...s.nodes); }
  jobFail(t, o) { const e = this.e, s = this.out(o, 0.16, 0.4), f = this.m.freqAt(7), lp = e.filt('lowpass', 1800); lp.connect(s.in); this.note(lp, t, f * 1.189, 0.9, 0.16, 'triangle'); this.note(lp, t + 0.18, f, 0.9, 0.16, 'triangle'); this.note(lp, t + 0.36, f * 0.944, 1, 0.4, 'triangle'); e.end(...s.nodes); }
  rating(t, o) {
    const e = this.e, s = this.out(o, 0.19, 0.5), m = this.m;
    [[0, 0, 0.13], [0.18, 0, 0.13], [0.36, 4, 0.13], [0.54, 7, 0.8]].forEach(([dt, ix, len]) => this.horn(s.in, t + dt, m.freqAt(ix + 7), 0.55, len, 1900));
    for (const ix of [2, 4]) this.horn(s.in, t + 0.54, m.freqAt(ix + 7), 0.3, 0.8, 1600);
    e.end(...s.nodes);
  }
  // a proud sting: capture ('capture'), standing up ('up'), a government's charter ('charter'), a duel won ('duel')
  sting(t, o) {
    const e = this.e, m = this.m, kind = o.kind || 'up', s = this.out(o, kind === 'up' ? 0.17 : 0.21, 0.5);
    if (kind === 'up') { this.horn(s.in, t, m.freqAt(4), 0.6, 0.14, 1500); this.horn(s.in, t + 0.17, m.freqAt(7), 0.7, 0.6, 1700); this.horn(s.in, t + 0.17, m.freqAt(2), 0.3, 0.6, 1300); }
    else {
      const seq = kind === 'charter' ? [[0, 0, 0.2], [0.24, 4, 0.2], [0.48, 3, 0.1], [0.6, 4, 0.1], [0.72, 7, 1.3]] : kind === 'duel' ? [[0, 4, 0.1], [0.13, 4, 0.1], [0.26, 7, 0.9]] : [[0, 0, 0.1], [0.14, 4, 0.1], [0.28, 7, 0.22], [0.54, 9, 1]];
      const lastT = seq[seq.length - 1][0];
      seq.forEach(([dt, ix, len]) => this.horn(s.in, t + dt, m.freqAt(ix + 7), 0.55, len, 1900));
      for (const ix of [0, 4]) this.horn(s.in, t + lastT, m.freqAt(ix), 0.32, seq[seq.length - 1][2], 1300);
      this.thud(s.in, t + lastT, 75, 0.7, 0.2); this.bell(s.in, t + lastT, m.freqAt(14), 0.3, 0.6);
    }
    e.end(...s.nodes);
  }
  // the opposite: standing lost, a duel lost
  sour(t, o) { const e = this.e, s = this.out(o, 0.17, 0.45), f = this.m.freqAt(7); this.horn(s.in, t, f, 0.6, 0.16, 1100); this.horn(s.in, t + 0.2, f * 0.944, 0.6, 0.16, 1000); this.horn(s.in, t + 0.4, f * 0.707, 0.7, 0.7, 800); this.horn(s.in, t + 0.4, f * 0.5, 0.4, 0.7, 700); e.end(...s.nodes); }
  lost(t, o) { const e = this.e, s = this.out(o, 0.18, 0.7), m = this.m, sc = MODES.aeolian, f = m.freqAt(0) * 2, r = (st) => Math.pow(2, st / 12); this.horn(s.in, t, f * r(sc[4]), 0.6, 0.5, 1000); this.horn(s.in, t + 0.6, f * r(sc[2]), 0.6, 0.5, 900); this.horn(s.in, t + 1.2, f, 0.65, 1, 800); e.end(...s.nodes); }
  find(t, o) {
    const e = this.e, s = this.out(o, o.big ? 0.17 : 0.12, 0.8), m = this.m;
    (o.big ? [7, 11, 9, 14, 11, 16, 18] : [9, 11, 16]).forEach((ix, k, a) => this.bell(s.in, t + k * (o.big ? 0.13 : 0.12), m.freqAt(ix), 0.7 + k * 0.04, k === a.length - 1 ? 0.9 : 0.3));
    if (o.big) { this.horn(s.in, t + 0.78, m.freqAt(0), 0.3, 1, 1100); this.horn(s.in, t + 0.78, m.freqAt(4), 0.3, 1, 1100); }
    e.end(...s.nodes);
  }
  chime(t, o) { const e = this.e, s = this.out(o, 0.09, 0.7), m = this.m; this.bell(s.in, t, m.freqAt(11), 0.8, 0.4); this.bell(s.in, t + 0.14, m.freqAt(15), 1, 0.6); e.end(...s.nodes); }
  story(t, o) { const e = this.e, s = this.out(o, 0.1, 0.9), m = this.m; [[0, 7], [0.22, 10], [0.44, 8], [0.8, 12]].forEach(([dt, ix], k) => this.bell(s.in, t + dt, m.freqAt(ix), 0.7 + k * 0.1, k === 3 ? 1 : 0.45)); e.end(...s.nodes); }
  sparkle(t, o) { const e = this.e, s = this.out(o, 0.07, 0.8), m = this.m; for (let k = 0; k < 6; k++) this.bell(s.in, t + k * 0.09 + e.rnd() * 0.03, m.freqAt(14 + [0, 2, 4, 1, 5, 7][k]), 0.6, 0.3); e.end(...s.nodes); }
  // ---- the bridge
  click(t, o) { const e = this.e, s = this.out(o, 0.16, 0.05), a = e.osc('sine', 1400, t, t + 0.06), g = e.gain(0); sweep(a.frequency, t, 1500, 1000, 0.03); a.connect(g); g.connect(s.in); perc(g.gain, t, 1, 0.002, 0.028); e.end(...s.nodes); }
  alarm(t, o) {
    const e = this.e, s = this.out(o, 0.12, 0.2), lp = e.filt('lowpass', 1300); lp.connect(s.in);
    for (const [dt, f, len] of [[0, 622, 0.13], [0.19, 466, 0.17]]) { const a = e.osc('square', f, t + dt, t + dt + len + 0.05), g = e.gain(0); a.connect(g); g.connect(lp); g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(1, t + dt + 0.012); g.gain.setValueAtTime(1, t + dt + len); g.gain.linearRampToValueAtTime(0, t + dt + len + 0.03); }
    e.end(...s.nodes);
  }
  // comms: three rising pips through a small speaker
  hail(t, o) { const e = this.e, s = this.out(o, 0.24, 0.2), bp = e.filt('bandpass', 1500, 1.2); bp.connect(s.in); [[0, 1047], [0.09, 1319], [0.18, 1568], [0.36, 1568]].forEach(([dt, f]) => this.note(bp, t + dt, f, 1, 0.035, 'triangle', 0.004)); e.end(...s.nodes); }
  hailEnd(t, o) { const e = this.e, s = this.out(o, 0.27, 0.2), bp = e.filt('bandpass', 1300, 1.2); bp.connect(s.in); (o.byPlayer ? [[0, 1319], [0.08, 1047]] : [[0, 1047], [0.1, 784], [0.2, 784]]).forEach(([dt, f]) => this.note(bp, t + dt, f, 1, 0.04, 'triangle', 0.004)); e.end(...s.nodes); }
  // the hail clock: a dry tick that climbs as the time runs out
  tick(t, o) { const e = this.e, u = clamp(o.urg || 0, 0, 1), s = this.out(o, 0.22 + 0.1 * u, 0.08), f = 900 + 500 * u; this.note(s.in, t, f, 1, 0.012, 'triangle', 0.002); this.note(s.in, t, f * 2.4, 0.3, 0.006, 'sine', 0.001); e.end(...s.nodes); }
  // a ship in trouble: a wavering two-tone call through radio hash
  mayday(t, o) {
    const e = this.e, s = this.out({ ...o, vol: Math.max(0.45, o.vol ?? 1) }, 0.28, 0.4), bp = e.filt('bandpass', 1100, 2.2); bp.connect(s.in);
    for (let k = 0; k < 3; k++) { const t0 = t + k * 0.42, a = e.osc('square', 740, t0, t0 + 0.36), g = e.gain(0); a.frequency.setValueAtTime(932, t0); a.frequency.setValueAtTime(698, t0 + 0.16); a.connect(g); g.connect(bp); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.5, t0 + 0.02); g.gain.setValueAtTime(0.5, t0 + 0.28); g.gain.linearRampToValueAtTime(0, t0 + 0.33); }
    const n = e.noiseSrc(t, t + 1.4), nf = e.filt('bandpass', 2600, 0.8), ng = e.gain(0.07); n.connect(nf); nf.connect(ng); ng.connect(s.in); ng.gain.setValueAtTime(0.07, t + 1.2); ng.gain.linearRampToValueAtTime(0, t + 1.38);
    e.end(...s.nodes);
  }
  // someone else's battle, a long way off: soft thumps behind a wall
  rumble(t, o) {
    const e = this.e, s = this.out({ ...o, vol: clamp(o.vol ?? 1, 0.35, 0.8) }, 0.34, 0.7), r = e.rnd;
    for (let k = 0, n = 2 + ((r() * 3) | 0); k < n; k++) { const t0 = t + k * (0.12 + r() * 0.3), src = e.noiseSrc(t0, t0 + 0.9, 0.5), lp = e.filt('lowpass', 170 + r() * 110, 0.7), g = e.gain(0); src.connect(lp); lp.connect(g); g.connect(s.in); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.6 + r() * 0.4, t0 + 0.03); g.gain.setTargetAtTime(0, t0 + 0.05, 0.16); this.thud(s.in, t0, 48 + r() * 14, 0.5, 0.14); }
    e.end(...s.nodes);
  }
  // raiders have jumped in: a low two-note call
  warhorn(t, o) { const e = this.e, s = this.out(o, 0.2, 0.6), f = this.m.freqAt(0) / 2; this.horn(s.in, t, f, 0.7, 0.7, 700); this.horn(s.in, t + 0.85, f * 1.498, 0.8, 1.3, 800); this.horn(s.in, t + 0.85, f * 0.749, 0.5, 1.3, 600); e.end(...s.nodes); }
  // demanding tribute: war drums
  siege(t, o) {
    const e = this.e, s = this.out(o, 0.34, 0.4);
    [[0, 62, 1], [0.3, 62, 0.6], [0.45, 62, 0.75], [0.9, 62, 1], [1.2, 62, 0.6], [1.35, 62, 0.75], [1.5, 82, 0.9], [1.8, 52, 1.1]].forEach(([dt, f, lv]) => {
      this.thud(s.in, t + dt, f, lv, 0.16);
      const n = e.noiseSrc(t + dt, t + dt + 0.07), lp = e.filt('lowpass', 420), g = e.gain(0); n.connect(lp); lp.connect(g); g.connect(s.in); perc(g.gain, t + dt, lv * 0.45, 0.003, 0.05);
    });
    e.end(...s.nodes);
  }
  news(t, o) { const e = this.e, s = this.out(o, 0.17, 0.15), bp = e.filt('bandpass', 1700, 1.5); bp.connect(s.in); [0, 0.07, 0.14, 0.28, 0.35].forEach((dt, k) => this.note(bp, t + dt, [1397, 1397, 1760, 1397, 1760][k], 1, 0.022, 'square', 0.003)); e.end(...s.nodes); }
  // a distress beacon on the chart: two sonar pings
  distress(t, o) { const e = this.e, s = this.out(o, 0.14, 0.9), f = this.m.freqAt(11); for (const dt of [0, 0.9]) { this.note(s.in, t + dt, f, 1, 0.3); this.note(s.in, t + dt, f * 1.005, 0.6, 0.45); } e.end(...s.nodes); }
  // a second wind: ours is shields slamming back up; theirs is the same thing an octave down and crooked
  wind(t, o) {
    const e = this.e, m = this.m, s = this.out(o, 0.2, 0.4), n = e.noiseSrc(t, t + 0.5), bp = e.filt('bandpass', 600, 2), g = e.gain(0); sweep(bp.frequency, t, 500, 3200, 0.3); n.connect(bp); bp.connect(g); g.connect(s.in); perc(g.gain, t, 0.5, 0.2, 0.15);
    if (o.own) { [4, 7, 9].forEach((ix, k) => this.horn(s.in, t + 0.1 + k * 0.1, m.freqAt(ix), 0.5, k === 2 ? 0.5 : 0.08, 1700)); this.bell(s.in, t + 0.32, m.freqAt(14), 0.35, 0.4); }
    else { const f = m.freqAt(0); [1, 1.059, 1.414].forEach((r, k) => this.horn(s.in, t + 0.1 + k * 0.1, f * r, 0.5, k === 2 ? 0.5 : 0.08, 1000)); }
    e.end(...s.nodes);
  }
  // a small fight is over: two soft notes, up for a win, level for anything else
  fightOver(t, o) { const e = this.e, m = this.m, s = this.out(o, 0.13, 0.4), lp = e.filt('lowpass', 2200); lp.connect(s.in); this.note(lp, t, m.freqAt(7), 0.8, 0.1, 'triangle'); this.note(lp, t + 0.12, m.freqAt(o.won ? 9 : 7), 0.9, 0.22, 'triangle'); e.end(...s.nodes); }
  // ---- pilots and the unscripted
  // a ship lighting its afterburner for a pass
  burn(t, o) {
    const e = this.e, s = this.out(o, 0.4, 0.15), n = e.noiseSrc(t, t + 0.6), bp = e.filt('bandpass', 500, 1.2), g = e.gain(0);
    sweep(bp.frequency, t, 450, 1700, 0.35); n.connect(bp); bp.connect(g); g.connect(s.in); perc(g.gain, t, 1, 0.05, 0.4);
    const r = e.osc('sawtooth', 70, t, t + 0.6), rl = e.filt('lowpass', 320), rg = e.gain(0); sweep(r.frequency, t, 68, 135, 0.4); r.connect(rl); rl.connect(rg); rg.connect(s.in); perc(rg.gain, t, 0.6, 0.04, 0.4);
    e.end(...s.nodes);
  }
  // Comms without speech: a squelch, a few voiced syllables through a small speaker, a squelch. The
  // pitch is the speaker's (o.seed), the timbre is their government's.
  callout(t, o) {
    const e = this.e, seed = o.seed >>> 0, r = mulberry(seed + ((t * 7) | 0)), mean = o.mood === 'mean', mp = mean ? 0.75 : 1, ms = mean ? 1.35 : 1, f0 = (105 + (seed % 97) / 97 * 110) * mp, sp = o.species || 'human';
    const G = { fed: [1500, 5, 'sawtooth', 0.03, 0.085], reb: [1100, 4, 'sawtooth', 0.1, 0.105], aur: [1900, 7, 'triangle', 0, 0.115], pir: [850, 3, 'square', 0.09, 0.09], none: [1250, 4, 'sawtooth', 0.06, 0.095], player: [1650, 5, 'sawtooth', 0.05, 0.085] }[o.gov] || [1250, 4, 'sawtooth', 0.06, 0.095];
    const LV = { human: o.gov === 'aur' ? 1 : o.gov === 'fed' || o.gov === 'player' ? 0.75 : 0.55, insect: 0.8, jelly: 0.16, lizard: 0.5, raptor: 0.5, avian: 0.2, crust: 0.3 }[sp] || 0.55;
    const n = clamp(o.n || 4, 2, 7), s = this.out(o, LV, 0.08), hp = e.filt('highpass', sp === 'lizard' || sp === 'crust' ? 120 : 450, 0.7), lp = e.filt('lowpass', mean ? 1900 : 2800, 0.7); hp.connect(lp); lp.connect(s.in);
    const squelch = (t0, len) => { const q = e.noiseSrc(t0, t0 + len + 0.02), qf = e.filt('highpass', 2000), qg = e.gain(0); q.connect(qf); qf.connect(qg); qg.connect(hp); perc(qg.gain, t0, 0.25, 0.002, len); };
    const click = (t0, f, q, lv, len) => { const c = e.noiseSrc(t0, t0 + len + 0.02), cf = e.filt('bandpass', f, q), cg = e.gain(0); c.connect(cf); cf.connect(cg); cg.connect(hp); perc(cg.gain, t0, lv, 0.001, len); };
    squelch(t, 0.025); let tt = t + 0.045;
    if (sp === 'insect') {                                     // Kessin: a dry chitter, clicks in quick uneven groups
      for (let k = 0; k < n; k++) { const m = 3 + ((r() * 4) | 0), gap = (0.017 + r() * 0.012) * ms, f = (2300 + (seed % 7) * 180 + r() * 500) * mp; for (let q = 0; q < m; q++) click(tt + q * gap, f * (1 + q * 0.03), 7, 0.9, 0.006); tt += m * gap + (0.05 + r() * 0.06) * ms; }
    } else if (sp === 'jelly') {                               // Oolan: soft glass tones that swell and overlap
      const base = (380 + (seed % 11) * 34) * mp;
      for (let k = 0; k < Math.min(n, 4); k++) { const f = base * [1, 1.2, 1.5, 0.89, 1.335][(r() * 5) | 0], len = (0.26 + r() * 0.16) * ms, g = e.gain(0); for (const d of [-4, 4]) { const a = e.osc('sine', f, tt, tt + len + 0.4, d); a.connect(g); } g.connect(hp); g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(0.5, tt + len * 0.6); g.gain.setTargetAtTime(0, tt + len * 0.6, 0.09); tt += len * 0.7; }
      tt += 0.2;
    } else if (sp === 'lizard') {                              // Mesket: slow, low rasps
      for (let k = 0; k < Math.min(n, 4); k++) { const len = (0.2 + r() * 0.12) * ms, f = (72 + (seed % 5) * 7) * mp * (1 + (r() - 0.5) * 0.12), a = e.osc('sawtooth', f, tt, tt + len + 0.03), am = e.gain(0.5), l = e.osc('square', 26 + r() * 8, tt, tt + len + 0.03), lg = e.gain(0.5), bp = e.filt('bandpass', 420 + r() * 200, 1.4), g = e.gain(0); l.connect(lg); lg.connect(am.gain); a.connect(am); am.connect(bp); bp.connect(g); g.connect(hp); perc(g.gain, tt, 1, 0.03, len); tt += len + (0.07 + r() * 0.06) * ms; }
    } else if (sp === 'raptor') {                              // Rhask: sharp barks that rise
      for (let k = 0; k < Math.min(n, 4); k++) { const len = (0.07 + r() * 0.03) * ms, f = (230 + (seed % 6) * 22) * mp, a = e.osc('sawtooth', f, tt, tt + len + 0.03), bp = e.filt('bandpass', 1300, 2), g = e.gain(0); sweep(a.frequency, tt, f, f * (1.9 + r() * 0.5), len); sweep(bp.frequency, tt, 900, 1900, len); a.connect(bp); bp.connect(g); g.connect(hp); perc(g.gain, tt, 1, 0.004, len); tt += len + (k % 2 ? 0.14 : 0.05) * ms; }
    } else if (sp === 'avian') {                               // Sirren: quick fluting, each note with a turn in it
      const base = (880 + (seed % 9) * 60) * mp;
      for (let k = 0; k < n + 2; k++) { const len = (0.05 + r() * 0.04) * ms, f = base * [1, 1.125, 1.335, 1.5, 0.84, 1.68][(r() * 6) | 0], a = e.osc('sine', f, tt, tt + len + 0.04), g = e.gain(0); a.frequency.setValueAtTime(f, tt); a.frequency.linearRampToValueAtTime(f * (r() < 0.5 ? 1.12 : 0.9), tt + len); a.connect(g); g.connect(hp); perc(g.gain, tt, 0.8, 0.008, len); tt += len + (r() < 0.25 ? 0.09 : 0.012) * ms; }
    } else if (sp === 'crust') {                               // Tolm: wet clacks and thumps
      for (let k = 0; k < Math.min(n, 5); k++) { const thump = r() < 0.4; if (thump) this.thud(hp, tt, 88 * mp, 0.9, 0.05); else { click(tt, 850 * mp + r() * 300, 3, 1, 0.012); const w = e.osc('sine', 400, tt, tt + 0.09), wg = e.gain(0); sweep(w.frequency, tt, 430 * mp, 150 * mp, 0.06); w.connect(wg); wg.connect(hp); perc(wg.gain, tt, 0.6, 0.002, 0.06); } tt += (thump ? 0.16 : 0.07 + r() * 0.08) * ms; }
    } else for (let k = 0; k < n; k++) {                       // humans: voiced syllables, coloured by the flag they fly
      const len = G[4] * (0.7 + r() * 0.6) * ms, f = o.gov === 'aur' ? f0 * [1, 1.125, 1.25, 1.5, 0.89][(r() * 5) | 0] : f0 * (1 + (r() - 0.5) * G[3] * 4) * (k === n - 1 ? 0.9 : 1);
      const v = e.osc(G[2], f, tt, tt + len + 0.03), bp = e.filt('bandpass', G[0] * (0.55 + r() * 0.9), G[1]), g = e.gain(0); v.connect(bp); bp.connect(g); g.connect(hp);
      perc(g.gain, tt, 1, 0.008, len * 0.8);
      if (o.gov === 'pir') { const z = e.noiseSrc(tt, tt + len), zf = e.filt('bandpass', 1400, 1), zg = e.gain(0); z.connect(zf); zf.connect(zg); zg.connect(hp); perc(zg.gain, tt, 0.25, 0.005, len * 0.6); }
      tt += len + (0.012 + r() * 0.02) * ms;
    }
    squelch(tt + 0.01, 0.04);
    e.end(...s.nodes);
  }
  // a ship's nerve goes (broke), or comes back. Theirs breaking is good news; ours is not.
  morale(t, o) {
    const e = this.e, s = this.out(o, 0.17, 0.45), m = this.m;
    if (!o.broke) { this.horn(s.in, t, m.freqAt(4), 0.5, 0.12, 1300); this.horn(s.in, t + 0.15, m.freqAt(7), 0.55, 0.3, 1400); }
    else {
      [9, 7, 4].forEach((ix, k) => this.horn(s.in, t + k * 0.13, m.freqAt(ix), 0.5, 0.1, 1400));
      if (o.good) { this.bell(s.in, t + 0.42, m.freqAt(11), 0.5, 0.35); this.bell(s.in, t + 0.5, m.freqAt(14), 0.6, 0.5); this.horn(s.in, t + 0.42, m.freqAt(0), 0.35, 0.5, 1100); }
      else { const f = m.freqAt(0); this.horn(s.in, t + 0.42, f * 1.059, 0.5, 0.2, 900); this.horn(s.in, t + 0.68, f, 0.55, 0.6, 800); }
    }
    e.end(...s.nodes);
  }
  // a boss turns: heavier and more crooked each phase
  bossSting(t, o) {
    const e = this.e, n = clamp(o.n || 1, 1, 3), s = this.out(o, 0.2 + 0.03 * n, 0.6), f = this.m.freqAt(0) / 2;
    this.horn(s.in, t, f, 0.8, 1.2, 700); this.thud(s.in, t, 55, 0.9, 0.25);
    if (n >= 2) this.horn(s.in, t, f * 1.059, 0.45, 1.2, 800);
    if (n >= 3) this.horn(s.in, t, f * 1.414, 0.45, 1.2, 900);
    for (let k = 0; k < n; k++) this.horn(s.in, t + 0.1 + k * 0.15, f * 2 * [1, 1.189, 1.498][k], 0.5, k === n - 1 ? 0.7 : 0.1, 1300 + 200 * k);
    if (n >= 2) { const c = e.noiseSrc(t, t + 1.2), cf = e.filt('bandpass', 2400, 0.6), cg = e.gain(0); c.connect(cf); cf.connect(cg); cg.connect(s.in); perc(cg.gain, t, 0.12 * n, 0.01, 0.9); }
    e.end(...s.nodes);
  }
  // a shield beaten to nothing: glass going, and when it is ours, two sharp pips after
  shieldbreak(t, o) {
    const e = this.e, r = e.rnd, s = this.out(o, o.own ? 0.3 : 0.32, 0.5);
    for (let k = 0; k < 7; k++) { const t0 = t + r() * 0.12, f = 1700 + r() * 3300, a = e.osc('sine', f, t0, t0 + 0.5), g = e.gain(0); sweep(a.frequency, t0, f, f * 0.78, 0.3); a.connect(g); g.connect(s.in); perc(g.gain, t0, 0.22, 0.002, 0.08 + r() * 0.22); }
    const n = e.noiseSrc(t, t + 0.12), nf = e.filt('highpass', 3000), ng = e.gain(0); n.connect(nf); nf.connect(ng); ng.connect(s.in); perc(ng.gain, t, 0.5, 0.001, 0.07);
    const w = e.osc('sine', 600, t, t + 0.4), wg = e.gain(0); sweep(w.frequency, t, 640, 120, 0.26); w.connect(wg); wg.connect(s.in); perc(wg.gain, t, 0.6, 0.004, 0.26);
    if (o.own) { this.thud(s.in, t, 80, 0.8, 0.1); const lp = e.filt('lowpass', 1800); lp.connect(s.in); for (const dt of [0.26, 0.42]) this.note(lp, t + dt, 880, 0.5, 0.035, 'square', 0.004); }
    e.end(...s.nodes);
  }
  // ion fire on a bare hull: crackle, and when it is ours, the engines (a falling whine) or the guns (dead pips) going out
  ionhit(t, o) {
    const e = this.e, r = e.rnd, s = this.out(o, o.own ? 0.28 : 0.26, 0.3), n = e.noiseSrc(t, t + 0.7), bp = e.filt('bandpass', 3000, 2), g = e.gain(0), z = e.osc('square', 97, t, t + 0.7), zf = e.filt('bandpass', 800, 1.5), zg = e.gain(0.35);
    n.connect(bp); bp.connect(g); z.connect(zf); zf.connect(zg); zg.connect(g); g.connect(s.in);
    g.gain.setValueAtTime(0, t); for (let k = 0, tt = t; k < 14 && tt < t + 0.6; k++) { g.gain.setValueAtTime(0.4 + r() * 0.6, tt); tt += 0.008 + r() * 0.03; g.gain.setValueAtTime(0, tt); tt += 0.006 + r() * 0.05; }
    if (o.own && o.sys === 'weapons') { const lp = e.filt('lowpass', 1600); lp.connect(s.in); for (let k = 0; k < 3; k++) this.note(lp, t + 0.2 + k * 0.11, 520 - k * 60, 0.5, 0.025, 'square', 0.003); }
    else if (o.own) { const w = e.osc('sawtooth', 900, t + 0.1, t + 1), wf = e.filt('lowpass', 1400), wg = e.gain(0); sweep(w.frequency, t + 0.1, 760, 70, 0.7); w.connect(wf); wf.connect(wg); wg.connect(s.in); perc(wg.gain, t + 0.1, 0.5, 0.02, 0.7); }
    e.end(...s.nodes);
  }
  // a seeker is locking on to us: pips that close up, then a held tone
  lockwarn(t, o) {
    const e = this.e, dur = clamp(o.dur || 1, 0.3, 1.6), s = this.out(o, 0.2, 0.1), lp = e.filt('lowpass', 2100); lp.connect(s.in);
    let tt = t, gap = 0.2; while (tt < t + dur - 0.2) { this.note(lp, tt, 1245, 0.7, 0.02, 'square', 0.003); tt += gap; gap = Math.max(0.07, gap * 0.8); }
    const a = e.osc('square', 1480, t + dur - 0.18, t + dur + 0.12), g = e.gain(0); a.connect(g); g.connect(lp); g.gain.setValueAtTime(0, t + dur - 0.18); g.gain.linearRampToValueAtTime(0.7, t + dur - 0.17); g.gain.setValueAtTime(0.7, t + dur + 0.05); g.gain.linearRampToValueAtTime(0, t + dur + 0.09);
    e.end(...s.nodes);
  }
  lockpip(t, o) { const e = this.e, s = this.out(o, 0.17, 0.1); this.note(s.in, t, 1568, 1, 0.02); this.note(s.in, t + 0.07, 2093, 0.9, 0.03); e.end(...s.nodes); }   // our own seeker has its lock
  evaded(t, o) { const e = this.e, s = this.out(o, 0.5, 0.2), n = e.noiseSrc(t, t + 0.3), bp = e.filt('bandpass', 2400, 2), g = e.gain(0); sweep(bp.frequency, t, 2600, 480, 0.2); n.connect(bp); bp.connect(g); g.connect(s.in); perc(g.gain, t, 1, 0.03, 0.18); if (o.own) this.bell(s.in, t + 0.16, this.m.freqAt(11), 0.12, 0.2); e.end(...s.nodes); }
  ram(t, o) {
    const e = this.e, s = this.out(o, 0.5, 0.3), n = e.noiseSrc(t, t + 0.4), lp = e.filt('lowpass', 650), g = e.gain(0); n.connect(lp); lp.connect(g); g.connect(s.in); perc(g.gain, t, 1, 0.003, 0.25);
    this.thud(s.in, t, 58, 1, 0.16);
    for (const f of [207, 311, 466]) { const c = e.osc('square', f * (0.96 + e.rnd() * 0.08), t, t + 0.5), cl = e.filt('lowpass', 1500), cg = e.gain(0); c.connect(cl); cl.connect(cg); cg.connect(s.in); perc(cg.gain, t, 0.13, 0.002, 0.3); }
    const w = e.osc('sawtooth', 110, t + 0.05, t + 0.8), wf = e.filt('lowpass', 420), wg = e.gain(0); sweep(w.frequency, t + 0.05, 118, 58, 0.55); w.connect(wf); wf.connect(wg); wg.connect(s.in); perc(wg.gain, t + 0.05, 0.5, 0.03, 0.55);
    e.end(...s.nodes);
  }
  // boarders are across: a clock, quickening (o.prog 0..1), a heartbeat under every other tick
  boardTick(t, o) { const e = this.e, p = clamp(o.prog || 0, 0, 1), s = this.out(o, 0.15 + 0.05 * p, 0.12); this.note(s.in, t, ((o.k | 0) % 2 ? 620 : 520) * (1 + 0.3 * p), 1, 0.014, 'triangle', 0.002); if (!((o.k | 0) % 2)) this.thud(s.in, t, 50, 0.7, 0.07); e.end(...s.nodes); }
  pod(t, o) { const e = this.e, s = this.out(o, 0.36, 0.2), n = e.noiseSrc(t, t + 0.08), bp = e.filt('bandpass', 1200, 1.5), g = e.gain(0); n.connect(bp); bp.connect(g); g.connect(s.in); perc(g.gain, t, 0.7, 0.002, 0.05); this.thud(s.in, t, 150, 0.7, 0.04); const a = this.note(s.in, t + 0.06, 880, 0.3, 0.07); sweep(a.frequency, t + 0.06, 880, 640, 0.15); e.end(...s.nodes); }
  // a pod picked up (ours: a bright run) or cargo carried off by a raider (a small dull fall)
  loot(t, o) { const e = this.e, m = this.m, s = this.out(o, o.mine ? 0.15 : 0.2, 0.35); if (o.mine) [11, 14, 16, 18].forEach((ix, k) => this.bell(s.in, t + k * 0.06, m.freqAt(ix), 0.7, k === 3 ? 0.35 : 0.12)); else { const lp = e.filt('lowpass', 1500); lp.connect(s.in); this.note(lp, t, m.freqAt(7), 0.8, 0.07, 'triangle'); this.note(lp, t + 0.1, m.freqAt(5), 0.8, 0.12, 'triangle'); } e.end(...s.nodes); }
  salvage(t, o) {
    const e = this.e, s = this.out(o, 0.5, 0.2);
    for (let k = 0; k < 4; k++) { const n = e.noiseSrc(t + k * 0.09, t + k * 0.09 + 0.04), bp = e.filt('bandpass', 1700 + k * 150, 3), g = e.gain(0); n.connect(bp); bp.connect(g); g.connect(s.in); perc(g.gain, t + k * 0.09, 0.7, 0.002, 0.025); }
    const h = e.noiseSrc(t + 0.3, t + 0.75), hf = e.filt('highpass', 3800), hg = e.gain(0); h.connect(hf); hf.connect(hg); hg.connect(s.in); perc(hg.gain, t + 0.3, 0.07, 0.05, 0.3);
    e.end(...s.nodes);
  }
  rescue(t, o) { const e = this.e, m = this.m, s = this.out(o, 0.18, 0.6); this.horn(s.in, t, m.freqAt(0), 0.45, 1.1, 1000); this.horn(s.in, t + 0.12, m.freqAt(4), 0.4, 1, 1000); this.horn(s.in, t + 0.24, m.freqAt(7), 0.4, 0.9, 1100); this.bell(s.in, t + 0.45, m.freqAt(9), 0.4, 0.5); this.bell(s.in, t + 0.62, m.freqAt(11), 0.45, 0.7); e.end(...s.nodes); }
  // a system changes hands: down a fourth when it is taken, up when it is won back
  control(t, o) { const e = this.e, s = this.out(o, 0.17, 0.5), f = this.m.freqAt(0); this.horn(s.in, t, o.taken ? f * 1.335 : f, 0.6, 0.45, 900); this.horn(s.in, t + 0.55, o.taken ? f : f * 1.335, 0.65, 1, o.taken ? 750 : 1100); this.thud(s.in, t + 0.55, 60, 0.6, 0.16); e.end(...s.nodes); }
  saga(t, o) { const e = this.e, m = this.m, s = this.out(o, 0.11, 0.8); this.bell(s.in, t, m.freqAt(4) / 2, 0.9, 0.8); this.bell(s.in, t + 0.28, m.freqAt(11), 0.5, 0.6); e.end(...s.nodes); }   // something worth writing down
  storybeat(t, o) { const e = this.e, m = this.m, s = this.out(o, 0.09, 0.8); this.bell(s.in, t, m.freqAt(7), 0.8, 0.5); this.bell(s.in, t + 0.3, m.freqAt(10), 0.9, 0.7); e.end(...s.nodes); }
  // the afterburner overheats and cuts out
  sputter(t, o) { const e = this.e, s = this.out(o, 0.5, 0.15); for (let k = 0; k < 3; k++) { const t0 = t + k * 0.09, n = e.noiseSrc(t0, t0 + 0.07), bp = e.filt('bandpass', 900 - k * 220, 1.5), g = e.gain(0); n.connect(bp); bp.connect(g); g.connect(s.in); perc(g.gain, t0, 0.8 - k * 0.2, 0.004, 0.05); } const a = e.osc('sawtooth', 140, t, t + 0.45), lp = e.filt('lowpass', 500), g = e.gain(0); sweep(a.frequency, t, 150, 55, 0.35); a.connect(lp); lp.connect(g); g.connect(s.in); perc(g.gain, t, 0.5, 0.01, 0.35); e.end(...s.nodes); }
  // ---- the seven peoples at work
  // a Rhask pack: the lead's call (up, over and down), then the pack answering from wherever it is
  howl(t, o) {
    const e = this.e, s = this.out({ ...o, vol: Math.max(0.5, o.vol ?? 1) }, 0.16, 0.6), one = (t0, f, lv, pan) => { const a = e.osc('sawtooth', f, t0, t0 + 1.3), b = e.osc('sine', f, t0, t0 + 1.3), bp = e.filt('bandpass', f * 2.4, 1.6), g = e.gain(0), p = e.pan(pan); for (const os of [a, b]) { os.frequency.setValueAtTime(f * 0.62, t0); os.frequency.exponentialRampToValueAtTime(f * 1.08, t0 + 0.3); os.frequency.setTargetAtTime(f, t0 + 0.3, 0.12); os.frequency.setTargetAtTime(f * 0.8, t0 + 0.85, 0.2); } a.connect(bp); b.connect(g); bp.connect(g); g.connect(p); p.connect(s.in); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(lv, t0 + 0.22); g.gain.setTargetAtTime(0, t0 + 0.75, 0.16); };
    one(t, 400, 0.5, 0);
    for (let k = 0, n = clamp(o.n || 0, 0, 3); k < n; k++) one(t + 0.75 + k * 0.33 + e.rnd() * 0.1, 400 * [1.19, 0.89, 1.335][k], 0.22, k % 2 ? 0.7 : -0.7);
    e.end(...s.nodes);
  }
  // Tolm stripping a hulk (or us): a cutting torch, then plate tearing
  strip(t, o) {
    const e = this.e, s = this.out(o, o.own ? 0.3 : 0.2, 0.2), h = e.noiseSrc(t, t + 0.5), hf = e.filt('bandpass', 3200, 1.5), hg = e.gain(0); h.connect(hf); hf.connect(hg); hg.connect(s.in); hg.gain.setValueAtTime(0, t); hg.gain.linearRampToValueAtTime(0.35, t + 0.05); hg.gain.setValueAtTime(0.35, t + 0.3); hg.gain.linearRampToValueAtTime(0, t + 0.42);
    const a = e.osc('sawtooth', 600, t + 0.38, t + 0.8), bp = e.filt('bandpass', 900, 6), g = e.gain(0); sweep(a.frequency, t + 0.38, 720, 260, 0.3); sweep(bp.frequency, t + 0.38, 1300, 500, 0.3); a.connect(bp); bp.connect(g); g.connect(s.in); perc(g.gain, t + 0.38, 0.9, 0.01, 0.3);
    this.thud(s.in, t + 0.66, 90, 0.8, 0.07);
    e.end(...s.nodes);
  }
  // a tow cable taking the strain (o.own: it is us on the end of it); o.end: it parts
  tow(t, o) {
    const e = this.e, s = this.out(o, o.own ? 0.2 : 0.18, 0.3);
    if (o.end) { const a = e.osc('sawtooth', 300, t, t + 0.5), lp = e.filt('lowpass', 1400), g = e.gain(0); sweep(a.frequency, t, 520, 90, 0.25); a.connect(lp); lp.connect(g); g.connect(s.in); perc(g.gain, t, 0.9, 0.002, 0.3); this.thud(s.in, t, 70, 0.7, 0.08); }
    else { const a = e.osc('sawtooth', 58, t, t + 1.5), am = e.gain(0.5), l = e.osc('sine', 7, t, t + 1.5), lg = e.gain(0.5), lp = e.filt('lowpass', 520, 2), g = e.gain(0); sweep(a.frequency, t, 52, 74, 1.2); sweep(l.frequency, t, 5, 13, 1.2); l.connect(lg); lg.connect(am.gain); a.connect(am); am.connect(lp); lp.connect(g); g.connect(s.in); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.5); g.gain.setTargetAtTime(0, t + 0.9, 0.2);
      const c = e.osc('sine', 130, t + 0.2, t + 1.3), cg = e.gain(0); sweep(c.frequency, t + 0.2, 118, 172, 1); c.connect(cg); cg.connect(s.in); perc(cg.gain, t + 0.2, 0.3, 0.4, 0.6); }
    e.end(...s.nodes);
  }
  // a Sirren nest: found (three fluting tones that do not agree), raided (the hoard), eaten (a hulk going in)
  nest(t, o) {
    const e = this.e, s = this.out(o, 0.14, 0.7), m = this.m;
    if (o.what === 'raided') [11, 14, 16].forEach((ix, k) => this.bell(s.in, t + k * 0.09, m.freqAt(ix), 0.7, 0.2));
    else if (o.what === 'eaten') { const n = e.noiseSrc(t, t + 0.7), lp = e.filt('lowpass', 500), g = e.gain(0); n.connect(lp); lp.connect(g); g.connect(s.in); g.gain.setValueAtTime(0, t); for (let k = 0; k < 5; k++) { g.gain.setValueAtTime(0.8, t + k * 0.12); g.gain.setTargetAtTime(0, t + k * 0.12 + 0.02, 0.03); } this.thud(s.in, t + 0.6, 70, 0.6, 0.12); }
    else [[0, 990], [0.25, 1180], [0.5, 1050]].forEach(([dt, f]) => { const a = e.osc('sine', f, t + dt, t + dt + 1.4), g = e.gain(0); a.frequency.setValueAtTime(f, t + dt); a.frequency.linearRampToValueAtTime(f * 1.03, t + dt + 0.5); a.connect(g); g.connect(s.in); perc(g.gain, t + dt, 0.5, 0.12, 1); });
    e.end(...s.nodes);
  }
  // a Kessin wave coming on: wings, more of them by the moment
  swarm(t, o) {
    const e = this.e, k = clamp((o.n || 4) / 8, 0.3, 1), s = this.out({ ...o, vol: Math.max(0.45, o.vol ?? 1) }, 0.12 + 0.08 * k, 0.3), bp = e.filt('bandpass', 700, 1.2), am = e.gain(0.55), g = e.gain(0);
    for (const f of [182, 196, 221, 247]) { const a = e.osc('sawtooth', f, t, t + 1.9, (e.rnd() - 0.5) * 30); sweep(a.frequency, t, f * 0.8, f * 1.25, 1.5); a.connect(bp); }
    const l = e.osc('sawtooth', 96, t, t + 1.9), lg = e.gain(0.45); sweep(l.frequency, t, 80, 128, 1.5); l.connect(lg); lg.connect(am.gain); sweep(bp.frequency, t, 500, 1300, 1.5);
    bp.connect(am); am.connect(g); g.connect(s.in); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 1.2); g.gain.setTargetAtTime(0, t + 1.3, 0.14);
    e.end(...s.nodes);
  }
  // an Oolan arc: a snap, and one fainter for every hull it jumps to
  shock(t, o) {
    const e = this.e, s = this.out(o, o.own ? 0.3 : 0.2, 0.25);
    for (let k = 0, n = 1 + clamp(o.chain || 0, 0, 3); k < n; k++) { const t0 = t + k * 0.07, lv = 1 / (1 + k), c = e.noiseSrc(t0, t0 + 0.03), cf = e.filt('highpass', 1800), cg = e.gain(0); c.connect(cf); cf.connect(cg); cg.connect(s.in); perc(cg.gain, t0, 0.7 * lv, 0.001, 0.015); const z = e.osc('sawtooth', 2000, t0, t0 + 0.12), zf = e.filt('lowpass', 3200), zg = e.gain(0); sweep(z.frequency, t0, 2600, 320, 0.06); z.connect(zf); zf.connect(zg); zg.connect(s.in); perc(zg.gain, t0, 0.6 * lv, 0.001, 0.07); }
    if (o.own) this.thud(s.in, t, 60, 0.7, 0.12);
    e.end(...s.nodes);
  }
  // dead in space: all there is to hear, a slow tick carried by the hull (it goes round the life gain)
  deadTick(t, o) { const e = this.e, s = this.out({ ...o, raw: true }, 0.05, 0); this.note(s.in, t, 240, 1, 0.02, 'triangle', 0.003); this.thud(s.in, t, 46, 0.5, 0.05); e.end(...s.nodes); }
  // a human crew names its price (and o.paid: is paid)
  buyoff(t, o) { const e = this.e, m = this.m, s = this.out(o, 0.13, 0.3), lp = e.filt('lowpass', 1700); lp.connect(s.in); this.note(lp, t, m.freqAt(7), 0.8, 0.09, 'triangle'); this.note(lp, t + 0.13, m.freqAt(6), 0.8, 0.14, 'triangle'); if (o.paid) [13, 11, 9].forEach((ix, k) => this.bell(s.in, t + 0.3 + k * 0.07, m.freqAt(ix), 0.5, 0.1)); e.end(...s.nodes); }
  betrayal(t, o) { const e = this.e, s = this.out(o, 0.16, 0.5), f = this.m.freqAt(7), n = e.noiseSrc(t, t + 0.3), bp = e.filt('bandpass', 2600, 4), g = e.gain(0); sweep(bp.frequency, t, 3400, 900, 0.22); n.connect(bp); bp.connect(g); g.connect(s.in); perc(g.gain, t, 0.5, 0.01, 0.22); this.horn(s.in, t + 0.2, f, 0.55, 0.3, 1100); this.horn(s.in, t + 0.55, f * 0.707, 0.65, 0.9, 850); e.end(...s.nodes); }
  // a boarding cutter clamps on: heard through the hull
  grapple(t, o) { const e = this.e, s = this.out(o, 0.4, 0.2), lp = e.filt('lowpass', 420, 1); lp.connect(s.in); this.thud(lp, t, 64, 1, 0.14); const c = e.osc('square', 196, t, t + 0.9), cg = e.gain(0); c.connect(cg); cg.connect(lp); perc(cg.gain, t, 0.3, 0.003, 0.6); for (const dt of [0.32, 0.5]) this.thud(lp, t + dt, 110, 0.45, 0.04); e.end(...s.nodes); }
  // and they are through: the lock blows, air goes, two alarm pips
  breach(t, o) { const e = this.e, s = this.out(o, 0.34, 0.3); this.thud(s.in, t, 70, 1, 0.12); const n = e.noiseSrc(t, t + 0.9), bp = e.filt('bandpass', 1800, 0.8), g = e.gain(0); sweep(bp.frequency, t, 2600, 600, 0.7); n.connect(bp); bp.connect(g); g.connect(s.in); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.7, t + 0.01); g.gain.setTargetAtTime(0, t + 0.05, 0.2); const lp = e.filt('lowpass', 1600); lp.connect(s.in); for (const dt of [0.5, 0.68]) this.note(lp, t + dt, 740, 0.3, 0.04, 'square', 0.004); e.end(...s.nodes); }
  thanks(t, o) { const e = this.e, m = this.m, s = this.out(o, 0.13, 0.6); this.horn(s.in, t, m.freqAt(0), 0.35, 0.7, 950); this.bell(s.in, t + 0.1, m.freqAt(9), 0.5, 0.4); this.bell(s.in, t + 0.3, m.freqAt(11), 0.55, 0.6); if (o.gift) this.bell(s.in, t + 0.5, m.freqAt(14), 0.4, 0.3); e.end(...s.nodes); }
  // ---- weapons that are not guns
  mineLaid(t, o) { const e = this.e, s = this.out(o, 0.2, 0.15); this.thud(s.in, t, 130, 0.7, 0.04); this.note(s.in, t + 0.08, 520, 0.25, 0.04, 'triangle'); e.end(...s.nodes); }
  mineArmed(t, o) { const e = this.e, s = this.out(o, 0.1, 0.1); this.note(s.in, t, 1100, 1, 0.008, 'triangle', 0.001); e.end(...s.nodes); }
  // a fuse: the whine climbs for as long as the fuse burns; the blast is its own event
  mineTrip(t, o) { const e = this.e, dur = clamp(o.dur || 0.6, 0.2, 1.2), s = this.out(o, o.own ? 0.22 : 0.14, 0.15), a = e.osc('triangle', 500, t, t + dur + 0.03), lp = e.filt('lowpass', 2600), g = e.gain(0); sweep(a.frequency, t, 420, 1500, dur); a.connect(lp); lp.connect(g); g.connect(s.in); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.02); e.end(...s.nodes); }
  minefield(t, o) { const e = this.e, s = this.out(o, 0.12, 0.2), lp = e.filt('lowpass', 1200); lp.connect(s.in); for (let k = 0; k < 3; k++) this.note(lp, t + k * 0.42, 330, 0.9, 0.08, 'triangle', 0.01); e.end(...s.nodes); }
  // a torpedo away: the tube's thump, then the thing itself going past, falling in pitch
  torpedo(t, o) {
    const e = this.e, mk = clamp(o.mk || 1, 1, 3) - 1, s = this.out(o, 0.34 * MKL[mk], 0.2); this.thud(s.in, t, 62 * MKF[mk], 1, 0.12);
    const n = e.noiseSrc(t, t + 0.12), nf = e.filt('lowpass', 500), ng = e.gain(0); n.connect(nf); nf.connect(ng); ng.connect(s.in); perc(ng.gain, t, 0.7, 0.003, 0.08);
    const a = e.osc('sawtooth', 140, t + 0.1, t + 1.6), lp = e.filt('lowpass', 480, 1.4), g = e.gain(0); a.frequency.setValueAtTime(150 * MKF[mk], t + 0.1); a.frequency.setTargetAtTime(86 * MKF[mk], t + 0.5, 0.25); a.connect(lp); lp.connect(g); g.connect(s.in); g.gain.setValueAtTime(0, t + 0.1); g.gain.linearRampToValueAtTime(0.5, t + 0.5); g.gain.setTargetAtTime(0, t + 0.7, 0.25);
    e.end(...s.nodes);
  }
  // an EMP: a deep thud and a wash; ours ends on a rising tone, theirs on a falling one
  emp(t, o) {
    const e = this.e, s = this.out({ ...o, vol: Math.max(0.5, o.vol ?? 1) }, 0.26, 0.5); this.thud(s.in, t, 44, 1, 0.3);
    const n = e.noiseSrc(t, t + 1.4), lp = e.filt('lowpass', 3000, 0.7), g = e.gain(0); sweep(lp.frequency, t, 3200, 180, 0.9); n.connect(lp); lp.connect(g); g.connect(s.in); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.02); g.gain.setTargetAtTime(0, t + 0.1, 0.3);
    const a = e.osc('sine', 200, t + 0.05, t + 1), ag = e.gain(0); sweep(a.frequency, t + 0.05, o.ours ? 160 : 420, o.ours ? 420 : 110, 0.6); a.connect(ag); ag.connect(s.in); perc(ag.gain, t + 0.05, 0.3, 0.05, 0.6);
    e.end(...s.nodes);
  }
  dronePop(t, o) { const e = this.e, s = this.out(o, 0.26, 0.15); for (let k = 0, n = clamp(o.n || 1, 1, 4); k < n; k++) { const t0 = t + k * 0.07 + e.rnd() * 0.02, c = e.noiseSrc(t0, t0 + 0.05), bp = e.filt('bandpass', 1500 + k * 200, 2), g = e.gain(0); c.connect(bp); bp.connect(g); g.connect(s.in); perc(g.gain, t0, 0.7, 0.002, 0.03); this.thud(s.in, t0, 210, 0.4, 0.02); } e.end(...s.nodes); }
  // ---- the store. `fit` is the game's reward: the same latch every time, then a tail that says what was fitted.
  orderPlaced(t, o) { const e = this.e, m = this.m, s = this.out(o, 0.1, 0.25), lp = e.filt('lowpass', 2400); lp.connect(s.in); this.note(lp, t, m.freqAt(7), 0.8, 0.06, 'triangle'); this.note(lp, t + 0.09, m.freqAt(9), 0.9, 0.12, 'triangle'); e.end(...s.nodes); }
  fit(t, o) {
    const e = this.e, m = this.m, k = o.kind || 'module', s = this.out(o, 0.26 * (o.ai ? 0.7 : 1), 0.35);
    // the latch: a click, the weight going home, a short ring
    const c = e.noiseSrc(t, t + 0.03), cf = e.filt('bandpass', 2400, 2.5), cg = e.gain(0); c.connect(cf); cf.connect(cg); cg.connect(s.in); perc(cg.gain, t, 0.7, 0.001, 0.014);
    this.thud(s.in, t + 0.05, k === 'hull' ? 62 : 96, 1, k === 'hull' ? 0.16 : 0.07);
    for (const f of [311, 466]) { const r = e.osc('sine', f, t + 0.05, t + 0.5), rg = e.gain(0); r.connect(rg); rg.connect(s.in); perc(rg.gain, t + 0.05, 0.14, 0.002, 0.22); }
    const T = t + 0.2;
    if (k === 'hull') { this.horn(s.in, T, m.freqAt(0), 0.4, 0.9, 1100); this.horn(s.in, T, m.freqAt(4), 0.35, 0.9, 1100); this.bell(s.in, T + 0.1, m.freqAt(7), 0.45, 0.5); this.bell(s.in, T + 0.24, m.freqAt(11), 0.5, 0.8); }
    else if (k === 'turret') { for (let q = 0; q < 2; q++) { const n = e.noiseSrc(T + q * 0.06 - 0.14, T + q * 0.06 - 0.1), bp = e.filt('bandpass', 1900, 3), g = e.gain(0); n.connect(bp); bp.connect(g); g.connect(s.in); perc(g.gain, T + q * 0.06 - 0.14, 0.4, 0.002, 0.02); } this.bell(s.in, T, m.freqAt(7), 0.5, 0.18); this.bell(s.in, T + 0.1, m.freqAt(11), 0.6, 0.4); }
    else if (k === 'refit') { this.bell(s.in, T, m.freqAt(7), 0.45, 0.16); this.bell(s.in, T + 0.09, m.freqAt(9), 0.5, 0.16); this.bell(s.in, T + 0.18, m.freqAt(11), 0.55, 0.45); }
    else if (k === 'home') { this.horn(s.in, T, m.freqAt(0), 0.35, 0.8, 900); this.bell(s.in, T + 0.05, m.freqAt(4), 0.5, 0.7); }
    else { const h = e.noiseSrc(T - 0.1, T + 0.2), hf = e.filt('highpass', 3000), hg = e.gain(0); h.connect(hf); hf.connect(hg); hg.connect(s.in); perc(hg.gain, T - 0.1, 0.08, 0.03, 0.2); this.bell(s.in, T, m.freqAt(9), 0.55, 0.45); }   // a module: air, and one warm bell
    e.end(...s.nodes);
  }
  offer(t, o) { const e = this.e, m = this.m, s = this.out(o, 0.07, 0.5); this.bell(s.in, t, m.freqAt(7), 0.8, 0.4); this.bell(s.in, t + 0.22, m.freqAt(9), 0.7, 0.5); e.end(...s.nodes); }
  declined(t, o) { const e = this.e, s = this.out(o, 0.12, 0.15), lp = e.filt('lowpass', 1500); lp.connect(s.in); this.note(lp, t, 392, 1, 0.07, 'triangle', 0.008); e.end(...s.nodes); }
  // word from a ship out on a run: back (o.r 'back'), laid up ('damaged'), or anything else (a plain blip). A ship lost uses `lost`.
  fleet(t, o) { const e = this.e, m = this.m, s = this.out(o, 0.1, 0.4), lp = e.filt('lowpass', 2000); lp.connect(s.in); if (o.r === 'back') { this.note(lp, t, m.freqAt(4), 0.8, 0.1, 'triangle'); this.note(lp, t + 0.13, m.freqAt(7), 0.9, 0.2, 'triangle'); } else if (o.r === 'damaged') { this.note(lp, t, m.freqAt(4), 0.8, 0.1, 'triangle'); this.note(lp, t + 0.13, m.freqAt(3), 0.9, 0.2, 'triangle'); this.thud(s.in, t + 0.13, 120, 0.4, 0.05); } else this.note(lp, t, m.freqAt(4), 1.2, 0.08, 'triangle'); e.end(...s.nodes); }
  home(t, o) { const e = this.e, m = this.m, s = this.out(o, 0.14, 0.7); this.horn(s.in, t, m.freqAt(0), 0.4, 1.3, 900); this.horn(s.in, t + 0.15, m.freqAt(2), 0.35, 1.2, 900); this.horn(s.in, t + 0.3, m.freqAt(4), 0.35, 1.1, 950); this.bell(s.in, t + 0.5, m.freqAt(7), 0.4, 0.8); e.end(...s.nodes); }
  // ---- the story
  page(t, o) { const e = this.e, s = this.out(o, 0.12, 0.1), n = e.noiseSrc(t, t + 0.26), bp = e.filt('bandpass', 1800, 1.2), g = e.gain(0); sweep(bp.frequency, t, 1300, 2600, 0.2); n.connect(bp); bp.connect(g); g.connect(s.in); perc(g.gain, t, 1, 0.08, 0.14); e.end(...s.nodes); }   // a page turned
  // the inspector's stamp on a slip: always the same two sounds, so it is known the second time
  stamp(t, o) { const e = this.e, s = this.out(o, 0.26, 0.12); this.thud(s.in, t, 105, 1, 0.045); const c = e.noiseSrc(t, t + 0.03), cf = e.filt('bandpass', 1500, 1.2), cg = e.gain(0); c.connect(cf); cf.connect(cg); cg.connect(s.in); perc(cg.gain, t, 0.55, 0.001, 0.018); const pz = e.noiseSrc(t + 0.16, t + 0.3), pf = e.filt('bandpass', 2600, 1.5), pg = e.gain(0); pz.connect(pf); pf.connect(pg); pg.connect(s.in); perc(pg.gain, t + 0.16, 0.12, 0.03, 0.08); e.end(...s.nodes); }
  // the Notice is served: one cold bell, the same pitch wherever we are (it is not in anyone's key). On our own pad it is struck twice, lower.
  noticeBell(t, o) {
    const e = this.e, s = this.out(o, o.soft ? 0.06 : 0.24, 0.9), f = o.pad ? 415.3 : 622.25;
    for (const dt of o.pad ? [0, 2.2] : [0]) for (const [h, lv, tau] of [[1, 1, 1.5], [2.41, 0.4, 0.7], [3.9, 0.2, 0.35], [1.006, 0.5, 1.5]]) { const a = e.osc('sine', f * h, t + dt, t + dt + tau * 6.5), g = e.gain(0); a.connect(g); g.connect(s.in); g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(lv * 0.5, t + dt + 0.004); g.gain.setTargetAtTime(0, t + dt + 0.004, tau); }
    e.end(...s.nodes);
  }
  // a day gone off a Notice: a slow dry tick, three of them (five when it is ours), and the bell again very far off
  noticeTick(t, o) { const e = this.e, s = this.out(o, 0.11, 0.2); for (let k = 0, n = o.pad ? 5 : 3; k < n; k++) { this.note(s.in, t + k, 310, 1, 0.012, 'triangle', 0.002); this.thud(s.in, t + k, 70, 0.3, 0.03); } e.end(...s.nodes); this.noticeBell(t + 0.5, { ...o, soft: true }); }
  // a Notice lifted or broken: the same bell with the cold taken out of it, and a breath of horn
  lifted(t, o) { const e = this.e, s = this.out(o, o.big ? 0.17 : 0.12, 0.8), f = 622.25; this.bell(s.in, t, f, 0.7, 1.2); this.bell(s.in, t + 0.5, f * 1.26, 0.6, 1.2); this.bell(s.in, t + 1, f * 1.498, 0.6, 1.6); this.horn(s.in, t + 1, f / 4, 0.4, 1.4, 800); this.horn(s.in, t + 1, f / 4 * 1.498, 0.3, 1.4, 800); e.end(...s.nodes); }
  revolt(t, o) { const e = this.e, m = this.m, s = this.out(o, 0.15, 0.6); [[0, 62, 0.8], [0.4, 62, 0.5], [0.6, 62, 0.6], [1.2, 62, 0.9], [1.6, 82, 0.8]].forEach(([dt, f, lv]) => this.thud(s.in, t + dt, f, lv, 0.14)); this.horn(s.in, t + 1.2, m.freqAt(0), 0.5, 0.35, 1100); this.horn(s.in, t + 1.6, m.freqAt(4), 0.6, 1.2, 1300); e.end(...s.nodes); }
  // marked: a stamp that rings on, cold
  stripe(t, o) { this.stamp(t, o); this.noticeBell(t + 0.2, { ...o, soft: false, pad: false, vol: (o.vol ?? 1) * 0.6 }); }
  picket(t, o) { const e = this.e, s = this.out(o, 0.14, 0.5), f = this.m.freqAt(0) / 2; this.horn(s.in, t, f, 0.6, 0.6, 700); this.horn(s.in, t + 0.75, f, 0.6, 1, 700); if (o.end) this.horn(s.in, t + 1.5, f * 1.26, 0.5, 0.8, 800); e.end(...s.nodes); }
  launchReady(t, o) { const e = this.e, m = this.m, s = this.out(o, 0.13, 0.6); this.thud(s.in, t, 60, 0.6, 0.2); [0, 4, 7].forEach((ix, k) => this.horn(s.in, t + 0.15 + k * 0.28, m.freqAt(ix), 0.45, k === 2 ? 1.2 : 0.2, 1100)); e.end(...s.nodes); }
  // Teller, the ship's own voice: two plain tones a fourth apart and a short third. Always these pitches, always dry.
  teller(t, o) { const e = this.e, s = this.out(o, 0.09, 0.04); this.note(s.in, t, 587.33, 1, 0.05, 'sine', 0.008); this.note(s.in, t + 0.11, 783.99, 1, 0.05, 'sine', 0.008); this.note(s.in, t + 0.22, 783.99, 0.5, 0.09, 'sine', 0.008); e.end(...s.nodes); }
  // ---- port: things heard across a hall
  clatter(t, o) { const e = this.e, r = e.rnd, s = this.out(o, 0.07, 0.9); for (let k = 0, n = 2 + ((r() * 3) | 0); k < n; k++) { const t0 = t + k * (0.12 + r() * 0.25); if (r() < 0.5) this.thud(s.in, t0, 90 + r() * 80, 0.8, 0.04); else { const c = e.osc('square', 260 + r() * 500, t0, t0 + 0.2), cl = e.filt('lowpass', 1500), cg = e.gain(0); c.connect(cl); cl.connect(cg); cg.connect(s.in); perc(cg.gain, t0, 0.25, 0.002, 0.1); } } e.end(...s.nodes); }
  // the port's own call, by the people who keep it
  tannoy(t, o) {
    const e = this.e, m = this.m, r = e.rnd, p = o.people || 'human', s = this.out(o, 0.055 * (p === 'insect' ? 5 : p === 'lizard' ? 2.5 : 1), 1), bp = e.filt('bandpass', 1100, 0.8); bp.connect(s.in);
    if (p === 'insect') for (let k = 0; k < 9; k++) { const t0 = t + k * 0.05 + (k > 4 ? 0.15 : 0), c = e.noiseSrc(t0, t0 + 0.02), cf = e.filt('bandpass', 2600, 6), cg = e.gain(0); c.connect(cf); cf.connect(cg); cg.connect(s.in); perc(cg.gain, t0, 1, 0.001, 0.008); }
    else if (p === 'jelly') [[0, 7], [0.5, 9], [1, 11]].forEach(([dt, ix]) => { const a = e.osc('sine', m.freqAt(ix), t + dt, t + dt + 1.2), g = e.gain(0); a.connect(g); g.connect(s.in); perc(g.gain, t + dt, 0.8, 0.35, 0.6); });
    else if (p === 'lizard') { this.bell(bp, t, m.freqAt(0), 1, 0.9); this.bell(bp, t + 0.9, m.freqAt(0), 0.7, 0.9); }
    else if (p === 'raptor') { this.horn(s.in, t, m.freqAt(0), 0.9, 0.3, 900); this.horn(s.in, t + 0.4, m.freqAt(4), 1, 0.7, 1000); }
    else if (p === 'avian') [14, 16, 14, 18].forEach((ix, k) => this.note(s.in, t + k * 0.09, m.freqAt(ix), 0.7, 0.05));
    else if (p === 'crust') [0, 0.16, 0.5].forEach(dt => this.thud(s.in, t + dt, 120, 1, 0.06));
    else [7, 4, 9].forEach((ix, k) => this.bell(bp, t + k * 0.32, m.freqAt(ix), 0.9, 0.5));     // humans: three notes, then somebody says something nobody catches
    e.end(...s.nodes);
  }
  // the ship is lost: the groan as she goes, and at `boom` the hull itself
  death(t, o) {
    const e = this.e, boom = o.boom ?? 1.9, s = this.out(o, 0.2, 0.5), lp = e.filt('lowpass', 700, 1), g = e.gain(0); lp.connect(g); g.connect(s.in);
    for (const d of [-12, 12]) { const a = e.osc('sawtooth', 220, t, t + boom + 2.6, d); a.frequency.setValueAtTime(233, t); a.frequency.exponentialRampToValueAtTime(150, t + boom); a.frequency.exponentialRampToValueAtTime(39, t + boom + 2.2); a.connect(lp); }
    lp.frequency.setValueAtTime(500, t); lp.frequency.exponentialRampToValueAtTime(950, t + boom); lp.frequency.exponentialRampToValueAtTime(160, t + boom + 2.2);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.45, t + Math.max(0.1, boom * 0.9)); g.gain.linearRampToValueAtTime(1, t + boom + 0.05); g.gain.setTargetAtTime(0, t + boom + 0.6, 0.55);
    e.end(...s.nodes);
    this.explode(t + boom, { size: o.size || 240, vol: 1.1 * (o.vol ?? 1), pan: 0 });
  }
}

// ---------------------------------------------------------------- ambience
// The sounds that are always there and only change level: the engine bed (throttle and heat), the
// port (a hall, with wind, water or machinery by the world and calls by the people who keep it),
// drones nearby, the white ship's tone, and the `life` gain that takes everything away.
export const PEOPLE = { fed: 'human', kes: 'insect', aur: 'avian', reb: 'lizard', ool: 'jelly', rha: 'raptor', tol: 'crust' };
const WORLD = { terran: [0.5, 0.15, 0], ocean: [0.3, 0.8, 0], desert: [0.8, 0, 0], ice: [0.9, 0, 0.1], barren: [0.3, 0, 0.5], volcanic: [0.2, 0, 0.7], gas: [0.4, 0, 0.6], station: [0, 0, 1] };   // wind, water, machinery
const PORT = 0.085, OWNER = 0.016;
class Ambience {
  constructor(eng, sfx) {
    const e = this.e = eng, c = eng.ctx; this.sfx = sfx; this.on = false; this.src = [];
    const osc = (type, f) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; this.src.push(o); return o; };
    const lfo = (hz, depth, param) => { const o = osc('sine', hz), g = e.gain(depth); o.connect(g); g.connect(param); return g; };
    this.bedF = e.filt('bandpass', 220, 1.6); this.bedG = e.gain(0); this.bed = [osc('sawtooth', 62), osc('sawtooth', 93.5)]; this.bed.forEach(o => o.connect(this.bedF)); this.bedF.connect(this.bedG); this.bedG.connect(e.sfxBus);
    const n = c.createBufferSource(); n.buffer = e.noise; n.loop = true; this.src.push(n);
    this.portG = e.gain(0); this.portG.connect(e.sfxBus); const pw = e.gain(0.35); this.portG.connect(pw); pw.connect(e.sfxWet);
    const branch = (f) => { const g = e.gain(0); n.connect(f); f.connect(g); g.connect(this.portG); return g; };
    this.room = branch(e.filt('lowpass', 360, 0.5)); this.windF = e.filt('bandpass', 520, 0.7); this.wind = branch(this.windF); this.water = branch(e.filt('bandpass', 1500, 3));
    this.hum = e.gain(0); [osc('sine', 50), osc('sine', 100.4)].forEach((o, i) => { const g = e.gain(i ? 0.4 : 1); o.connect(g); g.connect(this.hum); }); this.hum.connect(this.portG);
    this.gust = lfo(0.11, 0, this.wind.gain); lfo(0.07, 160, this.windF.frequency); this.burble = lfo(1.7, 0, this.water.gain); this.burble2 = lfo(0.43, 0, this.water.gain);
    this.droneG = e.gain(0); const df = e.filt('bandpass', 1500, 3), dam = e.gain(0.6); [osc('sawtooth', 311), osc('sawtooth', 317.5)].forEach(o => o.connect(df)); df.connect(dam); dam.connect(this.droneG); this.droneG.connect(e.sfxBus); lfo(86, 0.4, dam.gain);
    this.ownerG = e.gain(0); osc('sine', 932.33).connect(this.ownerG); this.ownerG.connect(e.raw);   // one bare sine, dry, past every bus: nothing else in the game is that
    this.st = { thr: -1, heat: 0, on: 1, pv: 0, key: '', drones: 0, owner: false, life: 1 }; this.people = 'human'; this.nPort = Infinity;
  }
  start(t) { if (this.on) return; this.on = true; for (const o of this.src) o.start(t); }
  // thr: the throttle 0..1 as flown (cruise sits near 0.25); heat 0..1: the afterburner cooking; pv: how far into port we are (the engine winds down on the way in)
  engine(thr, heat, pv, t) {
    const st = this.st, on = Math.pow(1 - clamp(pv, 0, 1), 1.5); thr = clamp(thr, 0, 1);
    if (Math.abs(thr - st.thr) < 0.02 && Math.abs(heat - st.heat) < 0.03 && Math.abs(on - st.on) < 0.03) return;
    st.thr = thr; st.heat = heat; st.on = on; const k = (0.72 + 0.4 * thr + 0.5 * heat) * (0.55 + 0.45 * on), tau = 0.35;
    this.bedG.gain.setTargetAtTime(on * (0.008 + 0.026 * thr + 0.075 * Math.pow(heat, 1.5)), t, tau);
    this.bedF.frequency.setTargetAtTime(190 + 260 * thr + 900 * heat, t, tau);
    this.bed[0].frequency.setTargetAtTime(62 * k, t, tau); this.bed[1].frequency.setTargetAtTime(93.5 * k * (1 + 0.05 * heat), t, tau);
  }
  port(pv, people, world, t) {
    const st = this.st, key = people + ':' + world, r = this.e.rnd; pv = clamp(pv, 0, 1);
    if (key !== st.key && pv > 0.02) {
      st.key = key; this.people = people; const W = WORLD[world] || WORLD.terran, wat = Math.min(1, W[1] + (people === 'jelly' ? 0.6 : 0)), set = (p, v) => p.setTargetAtTime(v, t, 0.5);   // an Oolan hall has water in it whatever the world
      set(this.room.gain, 0.6); set(this.wind.gain, W[0] * 0.5); set(this.gust.gain, W[0] * 0.3); set(this.water.gain, wat * 0.35); set(this.burble.gain, wat * 0.2); set(this.burble2.gain, wat * 0.12); set(this.hum.gain, W[2] * 0.12);
    }
    if (Math.abs(pv - st.pv) > 0.02 || (pv !== st.pv && (pv === 0 || pv === 1))) { st.pv = pv; this.portG.gain.setTargetAtTime(Math.pow(pv, 1.5) * PORT, t, 0.3); }
    if (pv > 0.6) { if (this.nPort === Infinity) this.nPort = t + 2 + r() * 3; } else this.nPort = Infinity;
  }
  drones(k, t) { k = Math.min(10, k | 0); if (k === this.st.drones) return; this.st.drones = k; this.droneG.gain.setTargetAtTime(k / 10 * 0.022, t, 0.4); }
  owner(on, t) { if (on === this.st.owner) return; this.st.owner = on; this.ownerG.gain.setTargetAtTime(on ? OWNER : 0, t, on ? 0.9 : 1.3); }
  life(v, t, tau) { if (v === this.st.life) return; this.st.life = v; this.e.life.gain.setTargetAtTime(v, t, tau); }
  // things heard across the hall while we lie in port: one every six to sixteen seconds
  advance(until) { const r = this.e.rnd; let g = 0; while (this.nPort < until && g++ < 50) { const o = { pan: (r() - 0.5) * 1.2 }; if (r() < 0.55) this.sfx.play('clatter', o, this.nPort); else this.sfx.play('tannoy', { ...o, people: this.people }, this.nPort); this.nPort += 6 + r() * 10; } }
  rebase(t) { if (this.nPort < t) this.nPort = t + 1; }
}

// ---------------------------------------------------------------- the live controller
const CATCHUP = 2.5;   // more simulated seconds than this in one frame is a fast-forward: resync, play nothing
const ALARM = { below: 0.25, rearm: 0.4, calls: 5, every: 1.5 };

export const audio = {
  ctx: null, eng: null, music: null, sfx: null, set: { music: 0.8, sfx: 0.8, muted: false }, hidden: false, fresh: true,
  seen: new WeakSet(), prev: null, tens: 0, tensT: 0, sent: 0, alarm: { n: 0, armed: true, next: 0, total: 0 }, timer: 0, quiet: 0, nextTick: 0, nextRumble: 0, lead: 0, nextBoard: 0, boardK: 0, serious: false, ionOn: false, heatSent: 0, amb: null, thr: 0, ownerE: null, hushUntil: 0, empUntil: 0, nextDead: 0, nextTow: 0, striped: false, logTop: null, lastTeller: -99, wasHot: false, hurt: false, bed: null,

  init() {
    if (this.inited) return this; this.inited = true;
    try { Object.assign(this.set, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch (e) { /* private mode */ }
    this.set.music = clamp(+this.set.music || 0, 0, 1); this.set.sfx = clamp(+this.set.sfx || 0, 0, 1); this.set.muted = !!this.set.muted;
    const unlock = () => this.unlock();
    // the lift, never the press: iOS only unlocks audio on touchend/pointerup/click
    for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, unlock, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => this.visibility());
    document.addEventListener('click', (ev) => {
      const el = ev.target.closest && ev.target.closest('button,[data-act],input[type=checkbox]'); if (!el) return;
      if (el.dataset.act === 'audio') this.openSettings(); else if (el.dataset.act === 'mute') this.toggleMute();
      if (this.live()) this.sfx.play('click');
    });
    this.bindUI(); this.paint();
    return this;
  },
  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    if (!this.ctx) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* not iOS 17 */ }
      try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { return; }
      this.eng = new Engine(this.ctx, (Date.now() & 0x7fffffff) || 1); this.music = new Music(this.eng); this.sfx = new Sfx(this.eng, this.music);
      this.tap = this.ctx.createAnalyser(); this.tap.fftSize = 2048; this.eng.out.connect(this.tap);
      this.eng.setVol(this.set.music, this.set.sfx);
      this.amb = new Ambience(this.eng, this.sfx);
      this.eng.out.gain.value = 0; this.fresh = true;
      this.timer = setInterval(() => this.tick(), 100);
      this.ctx.onstatechange = () => { if (this.ctx.state !== 'running') this.fresh = true; };
      if (this.set.muted) this.park();
    }
    if (this.ctx.state !== 'running' && !this.hidden && !this.set.muted) this.ctx.resume().catch(() => {});
    this.level(2.5);
  },
  live() { return !!this.ctx && this.ctx.state === 'running' && !this.set.muted && !this.hidden; },
  level(fade = 0.08) { if (this.ctx) this.eng.out.gain.setTargetAtTime(this.set.muted || this.hidden ? 0 : 1, this.ctx.currentTime, fade / 3); },
  tick() {
    if (!this.live() || !this.music.started) return;
    const now = this.ctx.currentTime; this.music.rebase(now); this.music.advance(now + 0.35); this.amb.rebase(now); this.amb.advance(now + 0.35);
  },
  // a hidden tab or a mute fades out, then stops the clock so nothing is computed
  park() { clearTimeout(this.parkT); this.parkT = setTimeout(() => { if (this.ctx && (this.hidden || this.set.muted) && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }, 450); },
  wake() { clearTimeout(this.parkT); this.fresh = true; if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); },
  visibility() { this.hidden = document.hidden; this.level(0.25); if (this.hidden) this.park(); else if (!this.set.muted) this.wake(); },
  save() { try { localStorage.setItem(STORE, JSON.stringify(this.set)); } catch (e) { /* private mode */ } },
  toggleMute(v) { this.set.muted = v == null ? !this.set.muted : !!v; this.level(0.1); if (this.set.muted) this.park(); else if (!this.hidden) this.wake(); this.save(); this.paint(); },
  setMusic(v) { this.set.music = clamp(v, 0, 1); if (this.eng) this.eng.setVol(this.set.music, this.set.sfx); this.save(); this.paint(); },
  setSfx(v) { this.set.sfx = clamp(v, 0, 1); if (this.eng) this.eng.setVol(this.set.music, this.set.sfx); this.save(); this.paint(); },

  // ---- settings panel (markup lives in index.html beside the other modals)
  bindUI() {
    const $ = (id) => document.getElementById(id), m = $('volmusic'), s = $('volsfx'); if (!m || !s) return;
    m.addEventListener('input', () => this.setMusic(m.value / 100));
    s.addEventListener('input', () => { this.setSfx(s.value / 100); if (this.live()) this.sfx.play('coin', { size: 2 }); });
    for (const el of [m, s]) el.addEventListener('change', () => el.blur());       // give the keyboard back to the game
  },
  openSettings() { const m = document.getElementById('audiom'); if (m) { m.classList.add('show'); this.paint(); } },
  paint() {
    const $ = (id) => document.getElementById(id), set = this.set;
    document.body.classList.toggle('muted', set.muted);
    if (!$('volmusic')) return;
    if (document.activeElement !== $('volmusic')) $('volmusic').value = Math.round(set.music * 100);
    if (document.activeElement !== $('volsfx')) $('volsfx').value = Math.round(set.sfx * 100);
    if ($('volmusicv')) $('volmusicv').textContent = Math.round(set.music * 100); if ($('volsfxv')) $('volsfxv').textContent = Math.round(set.sfx * 100);
    const b = $('mutebtn'); if (b) { b.textContent = set.muted ? 'Unmute' : 'Mute'; b.classList.toggle('on', set.muted); }
  },

  // ---- the game, once per rendered frame, after step() and before the renderer clears S.fx
  snap(S) { return { t: S.t, sys: S.sysId, gal: S.galIndex, credits: S.credits }; },
  where(S, R, x, y) {
    const cam = R.cam, hw = (R.W || innerWidth) / 2;
    const d = Math.hypot(x - S.ship.x, y - S.ship.y), k = d / 1300;
    return { pan: clamp(((x - cam.x) * cam.z) / hw, -1, 1) * 0.8, vol: 1 / (1 + k * k) };
  },
  sysCtx(S) {
    const sys = S.gal.systems[S.sysId] || {}, g = S.gal;
    return { gov: sys.gov, haven: !!sys.haven, nebula: !!sys.nebula, capital: !!sys.capital, traits: g.traitIds || (g.traits || []).map(t => t.id || t), gal: S.galIndex };
  },
  galKey(S) { return S.seed + S.galIndex * 7919; },
  frame(S, R, dt) {
    const p = this.prev, adv = p ? S.t - p.t : 0, title = document.body.classList.contains('title');
    const skip = !this.live() || this.fresh || !p || title || adv < 0 || adv > CATCHUP || S.fx.length > 300;
    if (skip) {
      for (const s of S.shots) this.seen.add(s);
      this.prev = this.snap(S);
      if (this.live()) {                                       // pick the score up where the game is, quietly
        const now = this.ctx.currentTime + 0.05, mu = this.music; this.fresh = false;
        if (title) mu.title(now);
        else { this.enter(S, now); mu.start(now); }
        this.amb.start(now); this.logTop = S.log[0] || null;
        this.alarm.armed = false;
      }
      return;
    }
    const now = this.ctx.currentTime + 0.01, sfx = this.sfx, mu = this.music, sh = S.ship, cur = this.snap(S), speed = S.speed || 1;
    sfx.speed = speed;
    if (mu.mood === 'title') this.enter(S, now);               // the title has just been left
    const rifted = cur.gal !== p.gal, at = (x, y) => this.where(S, R, x, y);
    let n = 0, discovered = false, died = null, paid = false, hull = false, tellerDue = false;
    const fitted = S.fx.some(f => f.type === 'orderFitted'), newShip = S.fx.find(f => f.type === 'newShip') || null;
    const voice = (e, spk) => ({ species: (spk && spk.species) || (e && e.species) || 'human', mood: (spk && spk.mood) || (e && e.mean ? 'mean' : null), seed: hash(spk && spk.id ? spk.id : e ? (e.name || e.id || e.type) : 'crew'), gov: !e || e === sh || e.escort ? 'player' : e.gov });
    for (const f of S.fx) if (f.type === 'death') died = f;
    for (const f of S.fx) {
      if (++n > 90) break;
      switch (f.type) {
        // ---- combat
        case 'explode': if (died && f.target && f.target.team === 'player' && !f.target.escort) break; sfx.play('explode', { ...at(f.x, f.y), size: f.size }, now); break;   // her own end is scored by the death scene
        case 'hit': sfx.play('hull', { ...at(f.hx ?? f.x, f.hy ?? f.y), own: !!f.own, rear: !!f.rear }, now); break;
        case 'shield': sfx.play('shield', { ...at(f.hx ?? f.x, f.hy ?? f.y), own: f.e === sh }, now); break;
        case 'blast': if (f.mine) sfx.play('explode', { ...at(f.x, f.y), size: 120 }, now); else sfx.play('blast', { ...at(f.x, f.y), vol: at(f.x, f.y).vol * (f.pd ? 0.6 : 1) }, now); break;
        case 'beam': { const [, mk] = gunVoice(f.w, 'beam'), o = at(f.x1, f.y1); if (f.owner !== sh) o.vol *= 0.75; sfx.play('beam', { ...o, mk }, now); break; }
        case 'disabled': sfx.play('disable', at(f.x, f.y), now); break;
        case 'capture': sfx.play('sting', { kind: 'capture' }, now + 0.15); paid = true; break;
        case 'plunder': sfx.play('plunder', {}, now + 0.2); paid = true; break;
        case 'escortLost': sfx.play('lost', {}, now + 0.4); break;
        case 'duel': sfx.play(f.won ? 'sting' : 'sour', { kind: 'duel' }, now + 0.3); break;
        case 'rating': sfx.play('rating', {}, now + 0.35); break;
        // ---- travel
        case 'jump': { const dur = (S.ap.phase === 'jumping' && S.ap.timer > 0 ? S.ap.timer : 1.5) / speed; sfx.play('jumpCharge', { dur, blind: !!f.blind }, now); mu.riser(now, dur); break; }
        case 'arrive': if (!rifted) sfx.play('jumpBoom', {}, now); break;
        case 'launch': sfx.play('launch', {}, now); break;
        case 'landing': sfx.play('landing', { dur: 1.1 / speed }, now); break;
        case 'docked': if (!died && !rifted) sfx.play('dock', {}, now); break;
        case 'npcjump': sfx.play('npcjump', { ...at(f.x, f.y), dir: f.dir }, now); break;
        case 'npclaunch': sfx.play('flyby', { ...at(f.x, f.y), up: true }, now); break;
        case 'depart': if (f.kind === 'land') sfx.play('flyby', { ...at(f.x, f.y), up: false }, now); break;
        case 'discover': discovered = true; break;
        case 'find': sfx.play('find', { big: !!f.big }, now + 0.25); paid = true; break;
        // ---- port and work
        case 'upgrade': hull = true; if (!newShip) sfx.play('upgrade', {}, now); break;
        case 'purchase': if (f.what === 'ship' || fitted) break; sfx.play(f.what === 'refit' ? 'refit' : f.what === 'escort' ? 'hire' : 'purchase', {}, now); paid = true; break;
        case 'job':
          if (f.what === 'accepted') sfx.play('accept', {}, now);
          else if (f.what === 'completed') { sfx.play('complete', {}, now + 0.1); if (f.story) sfx.play('story', {}, now + 0.7); paid = true; }
          else if (f.what === 'failed') sfx.play('jobFail', {}, now);
          else sfx.play('chime', {}, now);
          break;
        case 'string': sfx.play('sting', { kind: 'charter' }, now + 0.5); break;
        case 'standing': sfx.play(f.up ? 'sting' : 'sour', { kind: 'up' }, now + 0.2); break;
        case 'tribute': sfx.play('tribute', {}, now + 0.2); paid = true; break;
        case 'siege': sfx.play('siege', {}, now); break;
        // ---- the wider world
        case 'hail': { sfx.play('hail', {}, now); this.nextTick = now + 1; const h = S.hail; if (h) sfx.play('callout', { ...voice(h.ent, h.speaker), n: 4, vol: 0.9 }, now + 0.55); break; }   // the chirp, then whoever it is, in their own voice
        case 'hailEnd': sfx.play('hailEnd', { byPlayer: !!f.byPlayer }, now); break;
        case 'mayday': sfx.play('mayday', at(f.x, f.y), now); break;
        case 'battle': sfx.play('warhorn', {}, now + 0.3); this.nextRumble = now + 1.5; break;
        case 'event': sfx.play('news', {}, now); break;
        // ---- pilots and the unscripted
        case 'maneuver': if (f.e && f.e !== sh && (/attack-run|blow-through|pass/.test(f.kind) || (f.kind === 'extend' && f.e.burst))) sfx.play('burn', at(f.e.x, f.e.y), now); break;
        case 'callout': case 'banter': { const e = f.e, o = e ? at(e.x, e.y) : { pan: 0, vol: 1 }; sfx.play('callout', { ...voice(e, f.speaker), pan: o.pan * 0.7, vol: (0.45 + 0.55 * o.vol) * (f.type === 'banter' ? 0.7 : 1), n: Math.round((f.text || '').length / 9) }, now); break; }
        case 'morale': if (f.e) sfx.play('morale', { ...at(f.e.x, f.e.y), vol: Math.max(0.5, at(f.e.x, f.e.y).vol), broke: !!f.broke, good: !(f.e.escort || f.e.convoy) && (f.e.hostile ?? f.e.team === 'pirate') }, now + 0.1); break;
        case 'phase': { const lv = clamp((f.n || 1) + (f.enraged ? 1 : 0), 1, 3); sfx.play('bossSting', { n: lv }, now); mu.bossPhase(lv, now + 0.05); break; }
        case 'shieldbreak': sfx.play('shieldbreak', { ...at(f.x, f.y), own: !!f.own }, now); break;
        case 'ion': sfx.play('ionhit', { ...at(f.x, f.y), own: !!f.own, sys: f.sys }, now); break;
        case 'lock': if (f.target === sh) sfx.play('lockwarn', { dur: (f.t || 1) / speed }, now); else if (f.e === sh || (f.e && f.e.escort)) sfx.play('lockpip', {}, now); break;
        case 'evaded': sfx.play('evaded', { ...at(f.x, f.y), own: f.e === sh }, now); break;
        case 'ram': sfx.play('ram', at(f.x, f.y), now); break;
        case 'boarding': this.nextBoard = now; this.boardK = 0; break;
        case 'pod': sfx.play('pod', at(f.x, f.y), now); break;
        case 'loot': { const mine = !f.to; sfx.play('loot', { ...at(f.x, f.y), mine }, now + (mine ? 0.1 : 0)); if (mine) paid = true; break; }
        case 'salvage': sfx.play('salvage', at(f.x, f.y), now); break;
        case 'rescue': sfx.play('rescue', {}, now + 0.2); paid = true; break;
        case 'encounter': mu.encounter(f.kind, now + 0.05, { id: f.e && f.e.nem ? hash(f.e.nem.name || f.e.name || f.e.id) : 0 }); if (f.kind === 'ambush') this.tens = Math.max(this.tens, 0.7); break;
        case 'control': sfx.play('control', { taken: !!f.taken }, now + 0.3); break;
        case 'saga': sfx.play('saga', {}, now + 0.6); break;
        case 'storybeat': sfx.play('storybeat', {}, now + 0.2); break;
        // ---- the seven peoples
        case 'packcall': sfx.play('howl', { ...at(f.x, f.y), n: f.scout ? 0 : f.n }, now); break;
        case 'strip': { const own = f.target === sh; sfx.play('strip', { ...(own ? {} : at(f.x, f.y)), own }, now); break; }
        case 'tow': { const own = !!f.own || f.target === sh; sfx.play('tow', { ...(own ? {} : at(f.x, f.y)), own, end: !!f.end }, now); break; }
        case 'nest': sfx.play('nest', { ...at(f.x ?? sh.x, f.y ?? sh.y), vol: 1, what: f.raided ? 'raided' : f.eaten || f.target ? 'eaten' : 'found' }, now + 0.2); if (f.raided) paid = true; break;
        case 'swarm': sfx.play('swarm', { ...at(f.x, f.y), n: f.n }, now); break;
        case 'shock': sfx.play('shock', { ...at(f.x, f.y), own: !!f.own, chain: f.chain }, now); break;
        case 'buyoff': sfx.play('buyoff', { paid: !!f.paid }, now + 0.2); if (f.paid) paid = true; break;
        case 'betrayal': sfx.play('betrayal', {}, now + 0.2); break;
        case 'grapple': sfx.play('grapple', {}, now); break;
        case 'boarded': sfx.play('breach', {}, now); paid = true; break;
        case 'thanks': sfx.play('thanks', { gift: !!f.gift }, now + 0.4); paid = true; break;
        // ---- weapons that are not guns
        case 'mineLaid': sfx.play('mineLaid', at(f.x, f.y), now); break;
        case 'mineArmed': sfx.play('mineArmed', at(f.x, f.y), now); break;
        case 'mineTrip': sfx.play('mineTrip', { ...at(f.x, f.y), own: f.target === sh, dur: 0.6 / speed }, now); break;
        case 'minefield': sfx.play('minefield', {}, now + 0.3); break;
        case 'emp': { const ours = f.by === sh || !!(f.by && (f.by.escort || f.by.mine)), o = at(f.x, f.y); sfx.play('emp', { ...o, ours }, now); if (!ours && Math.hypot(f.x - sh.x, f.y - sh.y) < (f.r || 0)) this.empUntil = now + 0.7; break; }
        case 'droneLaunch': sfx.play('dronePop', { ...at(f.x, f.y), n: f.n }, now); break;
        // ---- orders, the store, home
        case 'orderPlaced': sfx.play('orderPlaced', {}, now); break;
        case 'orderFitted': { const id = String(f.id || ''), k = f.kind === 'hull' ? 'hull' : /^turret_/.test(id) ? 'turret' : f.kind === 'refit' || f.kind === 'baylevel' ? 'refit' : 'module'; if (f.kind === 'escort') sfx.play('hire', {}, now); else sfx.play('fit', { kind: k, ai: f.by === 'ai' }, now); paid = true; break; }
        case 'plateFitted': sfx.play('fit', { kind: 'refit', ai: true }, now); paid = true; break;
        case 'upgradeOffer': sfx.play('offer', {}, now + 0.3); break;
        case 'newShip': { hull = true; const T = clamp(((S.handover && S.handover.until > S.t ? S.handover.until - S.t : 12)) / speed, 4, 12), quiet = f.by === 'insurance'; if (!quiet && !fitted) sfx.play('fit', { kind: 'hull' }, now); if (!died) mu.handover(now + 0.5, T, quiet); break; }
        case 'declined': sfx.play('declined', {}, now + 0.35); tellerDue = true; break;
        case 'fleetReport': { const r = String(f.result || ''); if (/lost|missing|gone|wreck/.test(r)) sfx.play('lost', { vol: 0.7 }, now + 0.3); else sfx.play('fleet', { r: /damag|laid|repair|hurt/.test(r) ? 'damaged' : /back|home|paid|summary|return/.test(r) ? 'back' : '' }, now + 0.3); break; }
        case 'homeUpgrade': sfx.play('fit', { kind: 'home' }, now); paid = true; break;
        case 'homeMoved': sfx.play('home', {}, now + 0.3); paid = true; break;
        // ---- the story
        case 'storyBeat': if (f.speaker && (f.speaker.role === 'autopilot' || /teller/i.test(f.speaker.id || f.speaker.name || ''))) tellerDue = true; else sfx.play('page', {}, now); break;
        case 'slip': sfx.play('stamp', {}, now + 0.2); break;
        case 'notice': sfx.play('noticeBell', { pad: !!f.pad }, now + 0.4); break;
        case 'noticeDay': sfx.play('noticeTick', { pad: !!f.pad }, now + 0.3); break;
        case 'noticeLifted': case 'noticeWithdrawn': sfx.play('lifted', {}, now + 0.4); break;
        case 'noticeBroken': sfx.play('lifted', { big: true }, now + 0.4); if (!mu.inTension && now >= mu.hold) mu.resolve(now + 1.4); this.hushUntil = 0; break;
        case 'cleared': this.hushUntil = now + (f.pad ? 11 : 8); break;                 // the world's lights go out: nothing is added, everything is taken away
        case 'ownerHull': this.ownerE = f.e || null; break;
        case 'revolt': sfx.play('revolt', {}, now + 0.5); break;
        case 'stripe': this.striped = f.on !== false; if (this.striped) sfx.play('stripe', {}, now + 0.3); break;
        case 'picket': sfx.play('picket', {}, now + 0.3); break;
        case 'picketEnd': sfx.play('picket', { end: true }, now + 0.3); break;
        case 'homeLost': sfx.play('noticeBell', { pad: true }, now + 0.5); mu.bruised(now + 0.6); break;
        case 'launchReady': sfx.play('launchReady', {}, now + 0.4); break;
        case 'epilogue': this.epi = true; break;
        // ---- the sim's own account of the fight
        case 'fightStart': this.serious = false; if ((f.foes || 0) >= 4) mu.timp(now, mu.lowTonic(), 0.3); break;
        case 'swing': mu.swing(f.to, now + 0.05); break;
        case 'secondwind': sfx.play('wind', { ...(f.own ? {} : at(f.x ?? sh.x, f.y ?? sh.y)), own: !!f.own }, now); if (f.own && mu.inTension) { mu.fight.heroic = true; mu.fight.heroT = now + 9; mu.climax(now + 0.1); } break;
        case 'fightEnd': { const big = this.serious || mu.inTension; if (big || f.result === 'lost') mu.fightEnd(f.result, now + 0.1, this.serious); else if (f.result !== 'died') sfx.play('fightOver', { won: f.result === 'won' }, now + 0.3); this.serious = false; this.tens = Math.min(this.tens, 0.12); break; }
        case 'beaten': mu.bruised(now + 0.1); sfx.play('sour', {}, now + 0.6); this.quiet = now + 9; this.tens = 0; break;
        case 'distress': sfx.play('distress', {}, now); break;
      }
    }
    // new shots in flight are weapons that just fired; each carries its outfit id
    n = 0;
    for (const s of S.shots) {
      if (this.seen.has(s)) continue; this.seen.add(s); if (++n > 24) continue;
      const [voice, mk] = gunVoice(s.w, s.kind), o = { ...at(s.x, s.y), own: s.owner === sh, mk };
      if (!o.own) o.vol *= 0.75;
      sfx.play(voice, o, now);
    }
    if (!paid && !hull && !rifted && !died && cur.credits > p.credits + 0.5) sfx.play('coin', { size: Math.log10(cur.credits - p.credits) - 2 }, now);
    if (died) {
      const d = R.death || {}, boom = d.boomAt ?? 1.9;
      sfx.play('death', { boom, size: 240 }, now); mu.death(now + 0.02, boom, d.cut ?? 4.5); if (died.letter) sfx.play('saga', {}, now + (d.T ?? 5.8) + 1.2);   // the insurer's letter this.quiet = now + (d.T ?? 5.8) + 6; this.tens = 0;
    }
    // hull alarm: a few calls, then it trusts you heard; it re-arms once the hull is mended
    const hf = sh.hull / Math.max(1, sh.hullMax), al = this.alarm;
    if (S.mode !== 'space' || hf > ALARM.rearm) { al.armed = true; al.n = 0; }
    else if (hf < ALARM.below && al.armed && now >= al.next && !died) { if (sfx.play('alarm', {}, now)) { al.total++; al.next = now + ALARM.every; if (++al.n >= ALARM.calls) al.armed = false; } }
    // the hail clock
    const h = S.hail;
    if (h && h.total > 0) { const frac = h.left / h.total; if (frac < 0.45 && now >= this.nextTick) { const urg = 1 - frac / 0.45; sfx.play('tick', { urg }, now); this.nextTick = now + lerp(0.9, 0.26, urg); } }

    // boarders across: the clock runs while S.boarding lasts; capture or plunder ends it with their own sounds
    const bd = S.boarding;
    if (bd && bd.total > 0 && now >= this.nextBoard) { const prog = clamp(bd.t / bd.total, 0, 1); sfx.play('boardTick', { prog, k: this.boardK++ }, now); this.nextBoard = now + lerp(0.56, 0.3, prog); }
    // The ship's own state. The engine bed follows the throttle as flown (smoothed, so a pilot feathering it is
    // not heard as flutter) and winds down on the way into port; heat strains it; an ion hit or an EMP muffles everything.
    const space = S.mode === 'space', heat = space && !died ? clamp(((sh.heat || 0) - 0.25) / 0.75, 0, 1) : 0, ion = space && ((sh.ionT || 0) > S.t || now < this.empUntil);
    const amb = this.amb, pv = R.portView != null ? R.portView : space ? 0 : 1, pl = S.dockedAt || (S.ap && S.ap.phase === 'landing' && S.ap.pl) || this.lastPort || null;
    this.thr += ((space && !died ? clamp(sh.thrust || 0, 0, 1) : 0) - this.thr) * (1 - Math.exp(-dt / 0.45));
    amb.engine(this.thr, heat, pv, now);
    if (pl) { this.lastPort = pl; amb.port(pv, PEOPLE[pl.gov] || 'human', pl.type || 'terran', now); } else amb.port(0, 'human', 'terran', now);
    mu.setPort(pv, now);
    let drones = 0; if (space) for (const e of S.ents) if (e.drone && !e.dead && Math.abs(e.x - sh.x) + Math.abs(e.y - sh.y) < 2200) drones++;
    amb.drones(drones, now);
    const ow = this.ownerE, owner = !!ow && space && !ow.dead && S.ents.includes(ow); if (ow && !owner && (ow.dead || !space)) this.ownerE = null;
    amb.owner(owner, now);
    // dead in space, or a world just cleared: everything is taken away (the tick and the white tone go round it)
    const dead = space && !!S.deadSpace, hush = now < this.hushUntil;
    amb.life(dead ? 0.05 : hush ? 0.015 : 1, now, dead ? 0.06 : hush ? 0.5 : this.amb.st.life < 0.03 ? 2.2 : 0.5);
    if (dead && now >= this.nextDead) { sfx.play('deadTick', {}, now); this.nextDead = now + 1.3; }
    // under tow: the cable, again and again
    if (S.towed && space && now >= this.nextTow) { sfx.play('tow', { own: true }, now); this.nextTow = now + 3.2; }
    // Teller has said something (its log lines carry its name; the story's beats carry its role)
    { const top = S.log[0] || null; if (top !== this.logTop) { this.logTop = top; if (top && /^Teller\b/.test(top.text || '')) tellerDue = true; } }
    if (tellerDue && now - this.lastTeller > 4 && !died) { this.lastTeller = now; sfx.play('teller', {}, now + 0.15); }
    // chapter one is a trader's life: the theme comes round more often, and unease is only ever at the edges
    { const st2 = S.story2, nn = (S.notices || (st2 && st2.R && st2.R.notices) || []).length; mu.calm = !!(st2 && st2.W && st2.W.ch === 1); mu.unease = clamp((nn ? 0.35 : 0) + (owner ? 0.5 : 0) + (this.striped ? 0.15 : 0) + (S.towed ? 0.6 : 0), 0, 1); }
    if (space && sh.hot && !this.wasHot) sfx.play('sputter', {}, now); this.wasHot = !!sh.hot;
    if (ion !== this.ionOn) { this.ionOn = ion; this.eng.sfxF.frequency.setTargetAtTime(ion ? 900 : 18000, now, ion ? 0.05 : 0.4); mu.setIon(ion, now); }

    // ---- score
    if (rifted) { mu.setSystem(S.sysId, this.galKey(S), now, false, this.sysCtx(S)); const T = (R.constructor && R.constructor.CROSSING_SECONDS) || 5.2; mu.rift(now + 0.05, T); sfx.play('jumpCharge', { dur: 3.3 }, now + T - 3.4); sfx.play('jumpBoom', { big: true }, now + T); this.quiet = now + T + 24; this.tens = 0; }
    else if (cur.sys !== p.sys) { const changed = mu.setSystem(S.sysId, this.galKey(S), now, false, this.sysCtx(S)); if (discovered) mu.discover(now + 0.05); else if (changed) mu.arrival(now + 0.05); }
    else if (discovered) mu.discover(now + 0.05);
    if (this.epi) { this.epi = false; mu.epilogue(rifted ? mu.riftEnd + 1.5 : now + 0.5); }
    if (discovered) sfx.play('sparkle', {}, now + 0.5);
    if (hull && !died && !newShip) mu.newHull(now + 0.5);
    if (!rifted) mu.setMood(S.mode === 'docked' ? 'dock' : 'cruise', now);
    // escorts in formation warm the pads
    let esc = 0; if (S.mode === 'space') { for (const e of S.ents) if (e.escort && !e.dead) esc++; } else esc = (S.fleet || []).length;
    mu.warm = clamp(esc / 3, 0, 1);
    // tension follows whoever means the ship harm; a battle between others is only heard
    let threat = 0, raid = null, foes = 0, theirs = 0;
    if (S.mode === 'space') for (const e of S.ents) {
      if (e.dead) continue; if (e.role === 'raid') raid = e;
      if (e.disabled || e.feign || !(e.hostile ?? e.team === 'pirate')) continue;
      const near = clamp((3000 - Math.hypot(e.x - sh.x, e.y - sh.y)) / 2200, 0, 1); threat += near;
      if (near > 0) { foes++; theirs += (e.hull / Math.max(1, e.hullMax) + e.shield / Math.max(1, e.shieldMax || 1)) / 2; }
    }
    // the shape of the fight. When the sim keeps S.fight it says who is ahead (fx swing); otherwise work it out here.
    const SF = S.fight, hasSF = SF !== undefined;
    if (hasSF) { if (SF && SF.lowHull && !this.hurt && mu.inTension) { this.hurt = true; mu.climax(now); } if (!SF && hf > 0.5) this.hurt = false; }
    else if (foes && mu.inTension) {
      const d = (hf + sh.shield / Math.max(1, sh.shieldMax || 1)) / 2 - theirs / foes, lead = d > 0.12 ? 1 : d < -0.12 ? -1 : this.lead;
      if (lead !== this.lead && this.lead !== 0) mu.climax(now);
      this.lead = lead;
      if (hf < 0.35 && !this.hurt) { this.hurt = true; mu.climax(now); }
    } else if (!foes) { this.lead = 0; if (hf > 0.5) this.hurt = false; }
    { const en = S.encounter, F = mu.fight; if (en && en.kind === 'boss' && mu.inTension && F.flavor !== 'boss') { F.flavor = 'boss'; F.phase = clamp(en.phase || 1, 1, 3); } }
    if (raid && threat < 0.05 && now >= this.nextRumble) { sfx.play('rumble', at(raid.x, raid.y), now); this.nextRumble = now + 2 + Math.random() * 2.8; }
    let target = S.mode === 'space' && threat > 0 ? clamp(0.2 + threat * 0.4 + (S.shots.length ? 0.2 : 0) + (hf < 0.5 ? 0.15 : 0), 0, 1) : raid ? 0.24 : 0;
    if (hasSF) {
      // Most fights are trash and over in seconds: they get a light pulse and never enter the fight music.
      // One where the odds have dipped under 0.7 is serious and gets the whole arc, driven by phase and odds.
      if (SF && S.mode === 'space') {
        if (SF.min < 0.7 || SF.lowHull || (S.encounter && S.encounter.kind === 'boss')) this.serious = true;
        target = this.serious ? clamp(({ opening: 0.5, trading: 0.62, turning: 0.85, closing: 0.58 }[SF.phase] || 0.6) + (1 - clamp(SF.odds, 0, 1)) * 0.3, 0.46, 1) : Math.min(0.36, 0.22 + threat * 0.1);
      } else target = Math.min(target, raid ? 0.24 : threat > 0 ? 0.2 : 0);
    }
    if (S.towed && space) target = Math.max(Math.min(target, 0.38), 0.34);   // dread, not a fight
    if (now < this.quiet || dead || hush) target = 0;
    this.tens += (target - this.tens) * (1 - Math.exp(-dt / (target > this.tens ? 1.6 : 4.5)));
    if (this.tens < 0.004) this.tens = 0;
    if (now - this.tensT > 0.2 && Math.abs(this.tens - this.sent) > 0.008) { this.tensT = now; this.sent = this.tens; mu.setTension(this.tens, now); }
    this.prev = cur;
  },
  // put the score in the system the ship is in (first frame, after a resync, on leaving the title)
  enter(S, now) {
    const mu = this.music, mood = S.mode === 'docked' ? 'dock' : 'cruise';
    if (mu.mood === 'title') { mu.leaveTitle(now, mood); mu.setSystem(S.sysId, this.galKey(S), now, true, this.sysCtx(S)); }
    else { mu.setSystem(S.sysId, this.galKey(S), now, false, this.sysCtx(S)); mu.setMood(mood, now); }
  },
  // peak of what is leaving the master right now (tests)
  peak() { if (!this.tap) return 0; const b = new Float32Array(this.tap.fftSize); this.tap.getFloatTimeDomainData(b); let m = 0; for (const v of b) m = Math.max(m, Math.abs(v)); return m; },
};

// ---------------------------------------------------------------- offline render (tests, and auditioning)
// Renders a named scene through the real engine and returns the AudioBuffer.
export const SFX_NAMES = Object.keys(LIM);
export const MUSIC_SCENES = ['cruise', 'dock', 'combat', 'build', 'fight', 'flap', 'ambush', 'duel', 'nemesis', 'laststand', 'boss', 'swings', 'beaten', 'trash', 'jump', 'capital', 'discover', 'newhull', 'title', 'rift', 'death', 'epilogue', 'port', 'notice', 'owner', 'fits', 'handover', 'dead', 'unease', 'engine', 'towed'];
export async function renderCheck({ kind = 'music', name = 'cruise', secs = 60, sys = 3, seed = 7, music = 0.8, sfx = 0.8, opts = {}, ctx = {}, warm = 0 } = {}) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, sr = 44100;
  const c = new OAC(2, Math.ceil(secs * sr), sr), e = new Engine(c, seed), m = new Music(e), fx = new Sfx(e, m), amb = new Ambience(e, fx);
  e.musicBus.gain.value = e.musicWet.gain.value = VOL(music); e.sfxBus.gain.value = e.sfxWet.gain.value = VOL(sfx);
  const info = {};
  if (kind === 'sfx') {
    m.profile = profileFor(sys, 1);
    fx.play(name, { size: 90, dur: 1.5, ...opts }, 0.05);
  } else if (kind === 'storm') {                               // a huge fight at 16x: hundreds of requests a second
    m.profile = profileFor(sys, 1); fx.speed = opts.speed || 16;
    const names = [...'bolt,bolt,bolt,bolt,heavy,heavy,ion,ion,plasma,nova,rail,flak,flak,flak,beam,beam,beam,shield,shield,shield,shield,hull,hull,hull,hull,missile,missile,blast,blast,coin,npcjump,rumble,burn,burn,callout,shieldbreak,ionhit,pod,evaded'.split(','), 'explode'];
    for (let t = 0.05; t < secs - 3; t += 1 / (opts.rate || 400)) fx.play(names[(e.rnd() * names.length) | 0], { pan: e.rnd() * 2 - 1, size: 40 + e.rnd() * 300, mk: 1 + ((e.rnd() * 3) | 0), own: e.rnd() < 0.3, seed: (e.rnd() * 1e9) | 0, gov: ['fed', 'reb', 'aur', 'pir'][(e.rnd() * 4) | 0], n: 4 }, t);
    info.sfx = fx.stats;
  } else {
    m.warm = warm;
    const T = (v, t) => m.setTension(v, t);
    if (name === 'title') { m.title(0.05); m.advance(secs); }
    else if (name === 'fits') {                                 // the store's sounds on their own: an order, each kind of fit, Teller, the stamp twice
      m.profile = profileFor(sys, 1, ctx); fx.play('orderPlaced', {}, 0.3);
      ['hull', 'turret', 'module', 'refit', 'home'].forEach((k, i) => fx.play('fit', { kind: k }, 1.2 + i * 2.4));
      fx.play('teller', {}, 13.6); fx.play('stamp', {}, 15.4); fx.play('stamp', {}, 17); fx.play('offer', {}, 18.6); fx.play('declined', {}, 20.4);
    }
    else {
      m.setSystem(sys, 1, 0, false, ctx); m.start(0.05);
      if (name === 'dock') { m.mood = 'dock'; m.advance(secs); }
      else if (name === 'combat') { T(0.9, 0.05); m.advance(secs); }
      else if (name === 'build') {                             // calm, a fight builds, it ends, calm again
        m.advance(12); for (let t = 12; t < 26; t += 0.25) { T(clamp((t - 12) / 12, 0, 1), t); m.advance(t + 0.25); }
        m.advance(40); for (let t = 40; t < 50; t += 0.25) { T(clamp(1 - (t - 40) / 7, 0, 1), t); m.advance(t + 0.25); }
        m.advance(secs);
      } else if (['fight', 'ambush', 'duel', 'nemesis', 'laststand', 'boss'].includes(name)) {
        // a fight of about forty seconds, the tension smoothed the way the live controller does it, with the scene's events on top
        let v = 0; const ev = { fight: [[24, () => m.climax(24)]], ambush: [[6, () => { m.encounter('ambush', 6); v = 0.7; }]], duel: [[5, () => m.encounter('duel', 5)]], nemesis: [[5, () => m.encounter('nemesis', 5, { id: hash(opts.nem || 'Vask the Red') })]],
          laststand: [[20, () => m.climax(20)], [28, () => m.encounter('laststand', 28)]], boss: [[5, () => { fx.play('bossSting', { n: 1 }, 5); m.bossPhase(1, 5.05); }], [19, () => { fx.play('bossSting', { n: 2 }, 19); m.bossPhase(2, 19.05); }], [31, () => { fx.play('bossSting', { n: 3 }, 31); m.bossPhase(3, 31.05); }]] }[name];
        for (let t = 0.25; t < secs; t += 0.25) { for (const [at, fn] of ev) if (Math.abs(t - at) < 0.12) fn(); const target = t > 6 && t < 44 ? 0.85 : 0; v += (target - v) * (1 - Math.exp(-0.25 / (target > v ? 1.6 : 4.5))); T(v, t); m.advance(t + 0.25); }
      } else if (name === 'swings') {                           // a serious fight as the sim tells it: phases, the lead lost and won back, a second wind, won
        let v = 0; const ph = (t) => t < 12 ? ['opening', 0.6] : t < 22 ? ['trading', 0.45] : t < 34 ? ['turning', 0.3] : ['closing', 0.75];
        for (let t = 0.25; t < secs; t += 0.25) {
          const on = t > 5 && t < 42, [phase, odds] = ph(t), target = on ? clamp({ opening: 0.5, trading: 0.62, turning: 0.85, closing: 0.58 }[phase] + (1 - odds) * 0.3, 0.46, 1) : 0;
          if (Math.abs(t - 16) < 0.12) m.swing('them', 16); if (Math.abs(t - 30) < 0.12) { fx.play('wind', { own: true }, 30); m.fight.heroic = true; m.fight.heroT = 39; m.climax(30.1); } if (Math.abs(t - 35) < 0.12) m.swing('us', 35);
          if (Math.abs(t - 42) < 0.12) { m.fightEnd('won', 42.1, true); v = 0.1; }
          v += (target - v) * (1 - Math.exp(-0.25 / (target > v ? 1.6 : 4.5))); T(v, t); m.advance(t + 0.25);
        }
      } else if (name === 'beaten') {
        let v = 0; for (let t = 0.25; t < secs; t += 0.25) { const target = t > 5 && t < 28 ? 0.9 : 0; if (Math.abs(t - 20) < 0.12) m.swing('them', 20); if (Math.abs(t - 28) < 0.12) { m.fightEnd('lost', 28.1, true); m.bruised(28.1); fx.play('sour', {}, 28.6); v = 0; } v += (target - v) * (1 - Math.exp(-0.25 / (target > v ? 1.6 : 4.5))); T(v, t); m.advance(t + 0.25); }
      } else if (name === 'trash') {                            // six trivial fights, capped under the threshold: the fight music must never start
        let v = 0; for (let t = 0.25; t < secs; t += 0.25) { const k = (t - 5) % 9, target = t > 5 && k < 5 ? 0.34 : 0; if (t > 5 && Math.abs(k - 5) < 0.12) fx.play('fightOver', { won: true }, t + 0.3); v += (target - v) * (1 - Math.exp(-0.25 / (target > v ? 1.6 : 4.5))); T(v, t); m.advance(t + 0.25); }
      } else if (name === 'flap') {                             // eight three-second skirmishes four seconds apart: one fight to the score, not eight
        let v = 0; for (let t = 0.25; t < secs; t += 0.25) { const target = t > 5 && t < 60 && (t - 5) % 7 < 3 ? 0.8 : 0; v += (target - v) * (1 - Math.exp(-0.25 / (target > v ? 1.6 : 4.5))); T(v, t); m.advance(t + 0.25); }
      } else if (name === 'epilogue') { m.mood = 'dock'; m.advance(8); m.epilogue(8); m.advance(secs);
      } else if (name === 'jump' || name === 'capital') { const cap = name === 'capital', d = cap ? 3 : 1.5; m.advance(8); m.riser(10 - d, d); fx.play('jumpCharge', { dur: d, blind: cap }, 10 - d); m.advance(10); fx.play('jumpBoom', {}, 10); m.setSystem(sys + 11, 1, 10, false, { ...ctx, gov: cap ? 'fed' : ctx.gov, capital: cap }); m.arrival(10.05); m.advance(secs); }
      else if (name === 'discover') { m.advance(8); m.setSystem(sys + 5, 1, 8, false, ctx); m.discover(8.05); fx.play('sparkle', {}, 8.5); m.advance(secs); }
      else if (name === 'port') {
        // a cruise, the descent (the engine winds down as the port comes up), a stay in port, and the launch
        const people = ctx.people || PEOPLE[ctx.gov] || 'human', world = ctx.world || 'terran', down = 5, up = secs - 7; amb.start(0.02); let pv = 0;
        for (let t = 0.25; t < secs; t += 0.25) {
          const goal = t > down && t < up ? 1 : 0; pv = clamp(pv + clamp(goal - pv, -0.25 / 1.6, 0.25 / 2.4), 0, 1);
          if (Math.abs(t - down) < 0.12) fx.play('landing', { dur: 1.1 }, t); if (Math.abs(t - down - 1.6) < 0.12) fx.play('dock', {}, t); if (Math.abs(t - up) < 0.12) fx.play('launch', {}, t);
          m.setMood(pv > 0.4 ? 'dock' : 'cruise', t); m.setPort(pv, t); amb.engine(goal ? 0.05 : 0.26, 0, pv, t); amb.port(pv, people, world, t); m.advance(t + 0.25); amb.advance(t + 0.25);
        }
      } else if (name === 'notice') {                           // the bell; a day gone; the world cleared (eight seconds with nothing in them); our own pad; lifted
        amb.start(0.02); amb.engine(0.25, 0, 0, 0.05); m.unease = 0.35;
        for (let t = 0.25; t < secs; t += 0.25) {
          const near = (x) => Math.abs(t - x) < 0.12;
          if (near(5)) fx.play('noticeBell', {}, 5); if (near(14)) fx.play('noticeTick', {}, 14); if (near(22)) amb.life(0.015, 22, 0.5); if (near(30)) amb.life(1, 30, 2.2);
          if (near(40)) fx.play('noticeBell', { pad: true }, 40); if (near(50)) fx.play('lifted', {}, 50);
          m.advance(t + 0.25);
        }
      } else if (name === 'owner') { amb.start(0.02); amb.engine(0.25, 0, 0, 0.05); m.advance(6); m.unease = 0.85; amb.owner(true, 6); m.advance(24); amb.owner(false, 24); m.unease = 0; m.advance(secs); }
      else if (name === 'handover') { m.mood = 'dock'; m.advance(6); fx.play('fit', { kind: 'hull' }, 6); m.handover(6.5, 12); m.advance(secs); }
      else if (name === 'dead') {                               // a fight, an Oolan arc, dead in space for ten seconds, and back
        amb.start(0.02); amb.engine(0.6, 0, 0, 0.05); T(0.7, 0.05); m.advance(10); fx.play('shock', { own: true, chain: 2 }, 10); amb.life(0.05, 10, 0.06); amb.engine(0, 0, 0, 10); T(0, 10);
        for (let t = 10.4; t < 20; t += 1.3) fx.play('deadTick', {}, t);
        m.advance(20); amb.life(1, 20, 0.5); amb.engine(0.3, 0, 0, 20); m.advance(secs);
      } else if (name === 'unease') { m.unease = 1; m.calm = true; m.advance(secs); }
      else if (name === 'engine') {                             // the bed alone: cruise, full throttle, the afterburner cooking, throttle shut
        e.musicBus.gain.value = e.musicWet.gain.value = 0; amb.start(0.02);
        for (let t = 0.25; t < secs; t += 0.25) { const thr = t < 10 ? 0.26 : t < 20 ? 1 : t < 30 ? 1 : t < 40 ? 0.26 : 0, heat = t >= 20 && t < 30 ? (t - 20) / 10 : t >= 30 && t < 36 ? 1 - (t - 30) / 6 : 0; amb.engine(thr, heat, 0, t); amb.drones(t > 44 && t < 54 ? 8 : 0, t); }
      } else if (name === 'towed') { amb.start(0.02); amb.engine(0.1, 0, 0, 0.05); m.unease = 0.6; T(0.36, 0.05); for (let t = 0.5; t < secs - 4; t += 3.2) fx.play('tow', { own: true }, t); m.advance(secs); }
      else if (name === 'newhull') { m.mood = 'dock'; m.advance(8); fx.play('upgrade', {}, 8); m.newHull(8.5); m.advance(secs); }
      else if (name === 'rift') { m.advance(5); m.setSystem(sys + 23, 2, 5, false, { ...ctx, gal: 1 }); m.rift(5.05, 5.2); fx.play('jumpCharge', { dur: 3.3 }, 5 + 5.2 - 3.4); fx.play('jumpBoom', { big: true }, 10.2); m.advance(secs); info.riftEnd = m.riftEnd; }
      else if (name === 'death') { T(0.8, 0.05); m.advance(8); T(0, 8); fx.play('death', { boom: 1.9 }, 8); m.death(8.02, 1.9, 4.5); m.mood = 'dock'; m.advance(secs); }
      else m.advance(secs);
    }
    info.profile = m.profile; info.themes = m.themes; info.fight = { ...m.fight };
  }
  const buf = await c.startRendering(); buf.info = info; buf.acct = e.acct;
  return buf;
}

// A simulated hour (or more) of play at a low sample rate, scheduled a quarter second at a time the
// way the live tick does it, with systems, fights, deaths, Rift crossings and every effect. Returns
// the engine's create/free accounting sampled once a minute: what is still open must not grow.
export async function soakCheck({ minutes = 60, sr = 8000, seed = 11 } = {}) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, secs = minutes * 60, step = 0.25;
  const c = new OAC(1, Math.ceil(secs * sr), sr), e = new Engine(c, seed), m = new Music(e), fx = new Sfx(e, m), amb = new Ambience(e, fx), r = e.rnd; amb.start(0.01);
  const samples = [], govs = ['fed', 'reb', 'aur', 'none', 'pir', 'kes', 'ool', 'rha', 'tol'], species = ['human', 'insect', 'jelly', 'lizard', 'raptor', 'avian', 'crust'], worlds = Object.keys(WORLD), traits = ['war', 'nebula', 'plague', 'sparse', 'lawless'];
  const minor = ['bolt', 'heavy', 'ion', 'plasma', 'nova', 'rail', 'flak', 'beam', 'missile', 'torpedo', 'shield', 'hull', 'blast'], other = SFX_NAMES.filter(n => !minor.includes(n) && n !== 'death');
  let sys = 1, gal = 0, tens = 0;
  const key = () => 1000 + gal * 7919, cx = () => ({ gov: govs[(r() * 9) | 0], haven: r() < 0.1, nebula: r() < 0.15, capital: r() < 0.15, traits: gal ? [traits[gal % 5], traits[(gal + 2) % 5]] : [], gal });
  const work = (t) => {
    const a = t + 0.02, cyc = t % 150;
    if (t < 0.01) m.title(a);
    else if (m.mood === 'title') { if (t > 45) { m.leaveTitle(a, 'dock'); m.setSystem(sys, key(), a, true, cx()); } }
    else {
      if (Math.abs(t % 37) < step / 2) { sys++; const d = 1.5 + r() * 1.5; fx.play('jumpCharge', { dur: d, blind: d > 2.6 }, a); m.riser(a, d); fx.play('jumpBoom', {}, a + d); m.setSystem(sys, key(), a + d, false, cx()); if (r() < 0.4) m.discover(a + d + 0.05); else m.arrival(a + d + 0.05); }
      m.setMood(cyc > 120 && cyc < 135 ? 'dock' : 'cruise', a); m.warm = (sys % 4) / 3;
      const fight = cyc > 40 && cyc < 95, target = fight ? 0.9 : 0; tens += (target - tens) * 0.06; m.setTension(tens, a);
      if (fight) { for (let k = 0; k < 6; k++) fx.play(minor[(r() * minor.length) | 0], { pan: r() * 2 - 1, mk: 1 + ((r() * 3) | 0), own: r() < 0.4 }, a + k * 0.04); if (r() < 0.08) fx.play('explode', { size: 40 + r() * 300 }, a); }
      if (r() < 0.12) fx.play(other[(r() * other.length) | 0], { pan: r() - 0.5, big: r() < 0.3, kind: ['up', 'capture', 'charter', 'duel'][(r() * 4) | 0], urg: r(), dur: 1 + r() * 2, seed: (r() * 1e9) | 0, gov: govs[(r() * 9) | 0], species: species[(r() * 7) | 0], mood: r() < 0.2 ? 'mean' : null, people: species[(r() * 7) | 0], chain: (r() * 3) | 0, what: ['found', 'raided', 'eaten'][(r() * 3) | 0], end: r() < 0.3, paid: r() < 0.5, ours: r() < 0.5, pad: r() < 0.3, r: ['back', 'damaged', ''][(r() * 3) | 0], n: 2 + ((r() * 6) | 0), own: r() < 0.5, broke: r() < 0.7, good: r() < 0.5, prog: r(), k: (r() * 9) | 0, mine: r() < 0.5, taken: r() < 0.5, sys: r() < 0.5 ? 'weapons' : 'engines' }, a);
      if (fight && r() < 0.012) m.encounter(['ambush', 'duel', 'nemesis', 'laststand', 'runfight', 'havendefence', 'hunter', 'feint'][(r() * 8) | 0], a, { id: (r() * 1e9) | 0 });
      if (fight && r() < 0.008) m.bossPhase(1 + ((r() * 3) | 0), a);
      if (fight && r() < 0.01) m.climax(a);
      if (fight && r() < 0.01) m.swing(r() < 0.5 ? 'us' : 'them', a);
      if (Math.abs(cyc - 95) < step / 2) { const res = ['won', 'won', 'lost', 'fled', 'drawn'][(r() * 5) | 0]; m.fightEnd(res, a, r() < 0.6); tens = 0; }
      if (r() < 0.002) m.epilogue(a);
      m.setIon(cyc > 60 && cyc < 64, a);
      if (Math.abs(t % 420 - 200) < step / 2) { if (r() < 0.5) m.newHull(a); else m.handover(a, 12, r() < 0.3); }
      { const dock = cyc > 120 && cyc < 135, pv = clamp(dock ? (cyc - 120) / 3 : cyc >= 135 ? 1 - (cyc - 135) / 2 : 0, 0, 1); amb.engine(fight ? 0.5 + 0.5 * r() : 0.26, fight && cyc > 70 && cyc < 80 ? r() : 0, pv, a); amb.port(pv, species[sys % 7], worlds[sys % worlds.length], a); m.setPort(pv, a); }
      amb.drones(fight ? (r() * 9) | 0 : 0, a); amb.owner(cyc > 20 && cyc < 34 && sys % 5 === 0, a); m.unease = sys % 5 === 0 ? 0.6 : 0;
      { const hush = t % 700 > 400 && t % 700 < 409, deadS = cyc > 85 && cyc < 91 && sys % 3 === 0; amb.life(deadS ? 0.05 : hush ? 0.015 : 1, a, deadS ? 0.06 : 0.5); }
      if (Math.abs(t % 610 - 300) < step / 2) { fx.play('death', {}, a); m.death(a, 1.9, 4.5); tens = 0; }
      if (Math.abs(t % 1150 - 900) < step / 2) { gal++; sys += 50; m.setSystem(sys, key(), a, false, cx()); m.rift(a, 5.2); tens = 0; }
    }
    m.rebase(t); m.advance(t + 0.35); amb.rebase(t); amb.advance(t + 0.35);
    if (Math.abs(t % 60) < step / 2) { const q = e.acct; samples.push({ min: Math.round(t / 60), openSrc: q.src - q.srcEnded, openVoices: q.voices - q.voicesFreed, openChords: q.chords - q.chordsFreed, src: q.src, voices: q.voices, chords: q.chords }); }
  };
  work(0);
  for (let t = step; t < secs - 0.01; t += step) c.suspend(t).then(() => { work(t); c.resume(); });
  const buf = await c.startRendering(), d = buf.getChannelData(0);
  await new Promise(res => setTimeout(res, 300));               // let the last 'ended' events land
  let peak = 0, bad = 0, sq = 0; for (let i = 0; i < d.length; i++) { const x = d[i]; if (!Number.isFinite(x)) { bad++; continue; } const ab = Math.abs(x); if (ab > peak) peak = ab; sq += x * x; }
  const q = e.acct;
  return { minutes, samples, end: { openSrc: q.src - q.srcEnded, openVoices: q.voices - q.voicesFreed, openChords: q.chords - q.chordsFreed, ...q }, peak, rms: Math.sqrt(sq / d.length), bad, sfx: fx.stats, themes: m.themes };
}
