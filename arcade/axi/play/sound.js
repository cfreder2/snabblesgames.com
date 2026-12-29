// AXI's sound: WHICH sound plays for what, and how loud against the rest.
//
// The synthesis is not here any more. It is in web/audio/, emitted by
// `sound runtime` from tools/sound-cli -- the same code that renders the WAVs
// you can audition on the command line, and the same code VECTRENCH will use.
// AXI carried its own NES primitives and hand-built node graphs; so did
// VECTRENCH; and the two drifted from each other and from anything anyone
// could listen to offline. One synth, every consumer.
//
// What stays here is the part that is AXI's business and no library's: that a
// Mudbug splats a little lower than a Nibbler, that a step alternates feet,
// that a stomp chain climbs, and how loud the King's landing is next to a
// Dewdrop. A cue is a name in the engine plus that policy.

import { Engine } from './audio/index.js?v=7ce8ad8feb';

// name -> [effect, gain, rate]. Rate retunes by playing the same samples
// faster, which is how one wet thud serves four different bugs.
const CUE = {
  jump:       ['jump',         0.85, 1.0],
  jumpBig:    ['jump',         0.95, 0.82],
  land:       ['land',         0.55, 1.0],
  stomp:      ['stomp',        0.9,  1.0],
  kick:       ['punch',        0.85, 1.05],
  shell:      ['ricochet',     0.7,  1.0],
  splat:      ['thud-wet',     0.8,  1.0],
  death:      ['death',        0.9,  1.0],
  oneUp:      ['extralife',    0.9,  1.0],
  talk:       ['blip',         0.5,  1.0],
  chain:      ['coin',         0.7,  1.0],
  grab:       ['select',       0.8,  1.0],
  pause:      ['select',       0.6,  0.8],
  dew:        ['coin',         0.6,  1.0],
  // 0.85, not the 0.7 it was: half of the fix for a step you could not hear.
  // The other half is the music level -- see MUSIC below, which explains why
  // the broadband numbers said this was already loud enough.
  step:       ['footstep',     0.85, 1.0],
  skid:       ['skid',         0.6,  1.0],
  pearl:      ['sparkle',      0.95, 1.0],
  pod:        ['chest',        0.85, 1.0],
  grow:       ['powerup',      0.95, 1.0],
  shrink:     ['powerdown',    0.9,  1.0],
  hurt:       ['hurt',         0.9,  1.0],
  splash:     ['splash-small', 0.8,  1.0],
  swimBurst:  ['swim',         0.6,  1.0],
  checkpoint: ['checkpoint',   0.9,  1.0],
  shrine:     ['levelup',      1.0,  1.0],
  // A stage opening. A rising interval, under the card: short, because the
  // card is a curtain going up and not a ceremony.
  levelStart: ['correct',      0.75, 0.92],
  bossLand:   ['thud-heavy',   0.95, 1.0],
  bossDown:   ['ko',           1.0,  1.0],
  challenge:  ['stinger',      1.0,  1.0],
  portal:     ['warp',         0.8,  1.0],
  // The star's bonus. A tick for every picture that passes the window, quiet
  // because three rows spinning is eight or nine a second; a clack when one
  // stops, loud enough to be the event.
  reelTick:   ['reel-tick',    0.32, 1.0],
  reelStop:   ['reel-stop',    0.9,  1.0],

  // Voices. The game has three frogs in it and used to have none of these.
  croak:      ['croak',        0.75, 1.0],
  croakKing:  ['croak-king',   1.0,  1.0],
  chirp:      ['chirp',        0.7,  1.0],
  // What the King does with his.
  tongue:     ['tongue',       0.9,  1.0],
  gulp:       ['gulp',         0.95, 1.0],
  // The world.
  rustle:     ['rustle',       0.8,  1.0],
  padHop:     ['pad-hop',      0.9,  1.0],
  flagSlide:  ['flag-slide',   0.85, 1.0],
  clay:       ['glass',        0.7,  1.0],
  gate:       ['door',         0.9,  1.0],
  dunk:       ['underwater',   0.7,  1.0],
  bubble:     ['bubble',       0.5,  1.0],
  // A breath let go under water. Quiet: it happens every few seconds for as
  // long as she is down there, and a loud one would be the whole level.
  bubbles:    ['bubbles',      0.42, 1.0],
  // The star at the end of a run, and its wand.
  wand:       ['spell',        0.9,  1.0],
  granted:    ['heal',         0.9,  1.0],
};

// A splat is one recording; the bug decides what it sounds like. Smaller bugs
// are shorter and higher, which is the whole difference between a Mudbug and a
// Nibbler and cheaper than four recordings of the same wet thud.
const SPLAT_RATE = { mudbug: 1.0, glowgrub: 1.12, nibbler: 1.3, dragonfly: 1.45 };

export class Sound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.engine = null;
    this.master = null;
    // How loud, as the player left it. 0.6 is what the mix was balanced at,
    // so it is what "full" means here rather than 1.0.
    this.volume = 0.6;
  }

  /** The one place the master gain is decided, so mute and volume cannot
   *  disagree about it. Both are settings, and either can be changed while a
   *  stomp is still ringing, so it ramps rather than steps. */
  _applyGain() {
    if (!this.master) return;
    const want = this.enabled ? this.volume : 0;
    const g = this.master.gain;
    if (this.ctx && g.setTargetAtTime) g.setTargetAtTime(want, this.ctx.currentTime, 0.02);
    else g.value = want;
  }

  setVolume(v) {
    this.volume = v < 0 ? 0 : v > 1 ? 1 : v;
    this._applyGain();
  }

  /** Safe to call as often as you like; the first gesture is what really
   *  starts it. No browser hands out a running context before one. */
  start() {
    if (this.ctx) {
      if (this.ctx.state !== 'running') this.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    const ctx = new AC();
    this.ctx = ctx;

    // The compressor is AXI's, not the engine's: it is how a stomp chain and a
    // boss landing stay under one ceiling when they arrive together, and that
    // is a question about this game rather than about the sounds.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 8;
    const master = ctx.createGain();
    master.gain.value = this.enabled ? this.volume : 0;
    master.connect(comp);
    comp.connect(ctx.destination);
    this.master = master;

    // 16bit: the SNES/Genesis voicing rather than the NES one. AXI is a soft
    // painted world and the 2A03's three thin channels were always arguing
    // with it.
    this.engine = new Engine(ctx, { era: '16bit', out: master });

    this._watchPage();
  }

  _watchPage() {
    const back = () => this.resume();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) back(); });
    window.addEventListener('pageshow', back);
    window.addEventListener('focus', back);
    // iOS can refuse a resume outside a gesture, so try the next touch too.
    for (const ev of ['pointerdown', 'touchend', 'keydown']) {
      window.addEventListener(ev, back, { passive: true });
    }
  }

  resume() {
    if (!this.ctx) return;
    if (this.ctx.state !== 'running') {
      try { this.ctx.resume()?.catch?.(() => {}); } catch { /* not resumable yet */ }
    }
  }

  setMuted(m) {
    this.enabled = !m;
    this._applyGain();
  }

  /** Fire a cue. Everything below is one line of policy on top of this. */
  cue(name, { gain = 1, rate = 1 } = {}) {
    if (!this.engine || !this.enabled) return;
    const c = CUE[name];
    if (!c) return;
    this.engine.play(c[0], { gain: c[1] * gain, rate: c[2] * rate });
  }

  jump(big = false) { this.cue(big ? 'jumpBig' : 'jump'); }
  land() { this.cue('land'); }
  stomp() { this.cue('stomp'); }
  kick() { this.cue('kick'); }
  shell() { this.cue('shell'); }
  death() { this.cue('death'); }
  oneUp() { this.cue('oneUp'); }
  grab() { this.cue('grab'); }
  skid() { this.cue('skid'); }
  pearl() { this.cue('pearl'); }
  pod() { this.cue('pod'); }
  grow() { this.cue('grow'); }
  shrink() { this.cue('shrink'); }
  hurt() { this.cue('hurt'); }
  splash() { this.cue('splash'); }
  swimBurst() { this.cue('swimBurst'); }
  checkpoint() { this.cue('checkpoint'); }
  shrine() { this.cue('shrine'); }
  levelStart() { this.cue('levelStart'); }
  bossLand(gain = 1) { this.cue('bossLand', { gain }); }
  bossDown() { this.cue('bossDown'); }
  challenge() { this.cue('challenge'); }
  portal() { this.cue('portal'); }
  tongue() { this.cue('tongue'); }
  gulp() { this.cue('gulp'); }
  padHop() { this.cue('padHop'); }
  flagSlide() { this.cue('flagSlide'); }
  clay() { this.cue('clay'); }
  gate() { this.cue('gate'); }
  dunk() { this.cue('dunk'); }
  bubble() { this.cue('bubble'); }
  bubbles() { this.cue('bubbles'); }
  wand() { this.cue('wand'); }
  granted() { this.cue('granted'); }
  /** A reel clicking past. Each reel a step higher than the one before it, so
   *  three running together are a ratchet and not one tick tripled. */
  reelTick(reel = 0) { this.cue('reelTick', { rate: [1, 1.12, 1.26][reel] || 1 }); }
  reelStop() { this.cue('reelStop'); }

  /** A frog's voice. The King is a different recording rather than the same
   *  one pitched down -- a slowed croak is a slowed tape, not a bigger frog. */
  croak(big = false) { this.cue(big ? 'croakKing' : 'croak'); }

  /** Climbing. Rustle varies more than anything else here, because leaves do:
   *  the same three bands at one pitch every time is a hi-hat. */
  rustle() { this.cue('rustle', { rate: 0.85 + Math.random() * 0.3 }); }

  splat(kind) { this.cue('splat', { rate: SPLAT_RATE[kind] || 1 }); }

  /** Alternating feet. The same recording, a little apart, because two steps
   *  at exactly one pitch read as a machine rather than as a walk. */
  step(alt = false) { this.cue('step', { rate: alt ? 1.07 : 0.94, gain: alt ? 0.9 : 1 }); }

  /** Each stomp without touching the ground is worth more than the last, and
   *  the sound has to say so or the scoring is invisible. Four semitones over
   *  eight hits, then it holds: past that it is a squeak. */
  chain(n = 1) {
    const k = Math.min(n, 8);
    this.cue('chain', { rate: Math.pow(2, k / 24), gain: 0.8 + 0.02 * k });
  }

  /** A run of Dewdrops climbs the same way, over a shorter span. */
  dew(run = 0) { this.cue('dew', { rate: Math.pow(2, Math.min(run, 6) / 36) }); }

  /** One blip per character the dialogue box reveals -- and WHOSE blip.
   *  A frog answering in the same tick the axolotl asked in is two characters
   *  sharing a mouth. */
  /** The patter under a line being typed. One sound for everybody.
   *
   * The frogs used to get croaks and Maisie a chirp, and hers was the only one
   * with any snap in it -- a croak is a slow wet thing, and strung two
   * characters apart it mumbles rather than types. So everyone types with her
   * chirp and the RATE says who is talking, which is the same trick CUE
   * already plays to get four bugs out of one wet thud.
   */
  talk(i = 0, who = null) {
    // A little wobble so a long line does not turn into a dial tone.
    const wob = 1 + (i % 3) * 0.03;
    if (who === 'king') return this.cue('chirp', { gain: 0.2, rate: 0.72 * wob });
    if (who === 'frog') return this.cue('chirp', { gain: 0.2, rate: 0.92 * wob });
    this.cue('chirp', { gain: 0.2, rate: 1.1 * wob });
  }
}

/**
 * The music: two rendered tracks and a crossfade between them.
 *
 * It used to be a step sequencer building an oscillator graph every sixteenth
 * on a 25 ms setInterval. That is why the tune could not be auditioned outside
 * the game, could not be diffed, and had to live as arrays of MIDI numbers in
 * a source file. It is a score in tools/sound-cli now --
 * `tracks/overworld-1-axi.snd` and `tracks/boss-king-axi.snd` -- plain text,
 * one bar per line, and the tool renders it in here.
 */
/* How loud the music is against everything else, and the one lever that can
 * say so: the player's volume slider is the MASTER gain, so it moves the music
 * and the sound effects together and cannot change the balance between them.
 *
 * Set by where the FOOTSTEP lands, because that is the quietest thing that has
 * to be heard continuously, and it was not being heard at all.
 *
 * A footstep is a 47 ms thud whose energy sits at 125-250 Hz, and measured
 * broadband it looks comfortable -- nineteen decibels over the music. It is
 * not, because a laptop or a phone reproduces almost nothing below about
 * 400 Hz, so none of that margin reaches the player. What reaches them is the
 * 500-1000 Hz band, and there the step was clearing the music by ONE decibel.
 * Inaudible, while every measurement of the whole signal said it was fine.
 *
 * At 0.45 the tracks run -31.0 dBFS RMS and the step clears them by 7.7 dB in
 * that band, which is a sound you hear rather than one that is technically
 * present. It also puts the music peak at -14.0 dBFS, off the master
 * compressor's threshold, so the background stops driving a compressor that
 * exists for stomps and boss landings.
 *
 * Measure before changing this: the band that matters is 500-2000 Hz, not the
 * broadband number, and not the one your monitors tell you.
 */
const MUSIC = 0.45;

export class Music {
  constructor(sound) {
    this.s = sound;
    this.level = 0.5;
    this.tune = 'world';
    this.on = false;
  }

  start() {
    if (this.on || !this.s.engine) return;
    this.on = true;
    this.play(this.tune, 0.9);
    // The King's theme is rendered while the overworld plays, so walking into
    // his arena does not stop the game for a fifth of a second to think about
    // it. Two hundred milliseconds is four frames dropped at the exact moment
    // a boss is supposed to be making an entrance.
    this.s.engine.warm(TRACK.boss);
    // ...and the star's, for the same reason: it comes up at the worst
    // possible moment to stop and render something.
    this.s.engine.warm(TRACK.star);
    // ...and the bonus game's, which starts the moment a stage is cleared.
    this.s.engine.warm(TRACK.bonus);
  }

  stop() {
    this.on = false;
    this.s.engine?.stopMusic(0.4);
  }

  setLevel(v) {
    this.level = v;
    this.s.engine?.setMusicGain(Math.max(0.0001, v * MUSIC));
  }

  /** Change tune. The crossfade is the engine's; which tune is the game's. */
  setTune(name) {
    if (this.tune === name) return;
    this.tune = name;
    if (this.on) this.play(name, 0.8);
  }

  play(name, fade) {
    this.s.engine?.music(TRACK[name] || TRACK.world,
                         { fade, gain: Math.max(0.0001, this.level * MUSIC) });
  }
}

const TRACK = {
  world: 'overworld-1-axi',
  boss: 'boss-king-axi',
  star: 'star-axi',
  bonus: 'bonus-axi',
};
