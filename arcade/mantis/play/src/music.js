/*
 * Music: a 16-bit sound, synthesised like the effects, nothing to load. Pulse and triangle
 * voices, detuned pads, a steel drum, brass, bells, noise drums, and an echo over it all as
 * the old consoles had.
 *
 * A level names a MOOD for where you are and what is happening (the harbour: tranquil
 * Caribbean on the shore, a pirate hornpipe once she sails, a lament as she sinks, the
 * flight to the island). A change of mood waits for the bar line and crossfades; into a
 * fierce one it comes in on a cymbal crash.
 *
 * Each mood is a little composition: a key and mode, eight bars of chords, a bass line, an
 * accompaniment (arpeggio or stabbed chords), drums, and a melody. The melody is made from
 * a motif, A A' B A'' over the eight bars, its strong beats on the chord's tones; the B
 * part is new each time round, the A part stays (the tune you remember), and every third
 * time round the melody rests and the band plays on.
 */
import { audioOut } from './audio.js';

const STORE = 'mantis.music';
let on = true;
try { on = localStorage.getItem(STORE) !== '0'; } catch (e) { /* no storage: on */ }
// on, and (for the tests) the mood playing
export const music = { get on() { return on; }, state: () => ({ ready: Object.keys(MOODS), playing: on && cur ? cur.name : null }) };
// the moments the levels name (their worlds' music(m), and levels.js's calm) as moods here
const ALIAS = { 'rex-chase-mantis': 'chase', 'eruption-mantis': 'eruption', 'pirates-mantis': 'pirates', 'sinking-mantis': 'sinking', 'flight-mantis': 'flight' };
// nothing to render ahead: each mood composes as it plays
export function prepareMusic() {}

const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  mixo: [0, 2, 4, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], phrygian: [0, 1, 3, 5, 7, 8, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
};

/* The moods. bpm; steps a bar (16: 4/4 in sixteenths; 12: 6/8 in eighths, two bars of it);
   root (MIDI) and mode; prog: the chord on each of the eight bars, as a degree of the mode;
   lead: instrument, octave, onset rhythm (one bar, mutated), how busy; bass and comp:
   instrument and pattern (bass: R root, 5 fifth, 3 third, O octave; comp: x); drums: a
   pattern each (x, X accented); pad: sustained chords; echo: how wet. */
const MOODS = {
  meadow: { bpm: 88, steps: 16, root: 65, mode: 'major', prog: [0, 4, 5, 3, 0, 4, 3, 0],
    lead: { inst: 'flute', oct: 1, rhythm: 'x...x.x.x...x...', vol: 0.5 },
    bass: { inst: 'tri', pat: 'R.......5.......', vol: 0.55 },
    comp: { inst: 'pluck', kind: 'arp', pat: 'x.x.x.x.x.x.x.x.', vol: 0.22 },
    pad: { inst: 'pad', vol: 0.12 },
    drums: { shaker: '..x...x...x...x.' }, echo: 0.28 },
  marsh: { bpm: 70, steps: 16, root: 62, mode: 'dorian', prog: [0, 3, 0, 6, 0, 3, 4, 0],
    lead: { inst: 'pulse12', oct: 1, rhythm: 'x.....x...x.....', vol: 0.32 },
    bass: { inst: 'tri', pat: 'R.......R...5...', vol: 0.55 },
    comp: { inst: 'pluck', kind: 'arp', pat: 'x...x...x...x...', vol: 0.18 },
    pad: { inst: 'pad', vol: 0.18 },
    drums: { conga: '..x.......x..x..' }, echo: 0.4 },
  spore: { bpm: 62, steps: 16, root: 64, mode: 'phrygian', prog: [0, 1, 0, 6, 0, 1, 5, 0],
    lead: { inst: 'bell', oct: 1, rhythm: 'x.......x...x...', vol: 0.32 },
    bass: { inst: 'tri', pat: 'R...............', vol: 0.5 },
    comp: { inst: 'bell', kind: 'arp', pat: '..x...x...x...x.', vol: 0.12, oct: 2 },
    pad: { inst: 'pad', vol: 0.2, dark: true },
    drums: { hat: '......x.........' }, echo: 0.5 },
  volcano: { bpm: 84, steps: 16, root: 57, mode: 'minor', prog: [0, 0, 5, 6, 0, 0, 5, 4],
    lead: { inst: 'brass', oct: 1, rhythm: 'x.....x.x.......', vol: 0.3 },
    bass: { inst: 'tri', pat: 'R..R..R.R..R..R.', vol: 0.6 },
    pad: { inst: 'pad', vol: 0.14, dark: true },
    drums: { kick: 'x.......x.......', tom: 'x..x..x.....x.x.' }, echo: 0.3 },
  chase: { bpm: 152, steps: 16, root: 57, mode: 'harmonic', prog: [0, 5, 3, 4, 0, 5, 6, 4], enter: 'crash',
    lead: { inst: 'pulse', oct: 1, rhythm: 'x.x.xx.xx.x.x.x.', vol: 0.34 },
    bass: { inst: 'bass', pat: 'RORORORORORORORO', vol: 0.5 },
    comp: { inst: 'brass', kind: 'chord', pat: 'x.....x...x.....', vol: 0.18 },
    drums: { kick: 'x...x...x...x...', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }, echo: 0.18 },
  eruption: { bpm: 120, steps: 16, root: 62, mode: 'harmonic', prog: [0, 5, 6, 4, 0, 5, 3, 4], enter: 'crash',
    lead: { inst: 'pulse', oct: 1, rhythm: 'x...x.x.x...x.x.', vol: 0.32 },
    bass: { inst: 'bass', pat: 'R.R.R.R.5.5.R.R.', vol: 0.5 },
    comp: { inst: 'brass', kind: 'chord', pat: 'x.......x.....x.', vol: 0.2 },
    pad: { inst: 'pad', vol: 0.12, dark: true },
    drums: { kick: 'x.......x.x.....', timp: 'x...............', tom: '......x.....x.xx', hat: '..x...x...x...x.' }, echo: 0.25 },
  caribbean: { bpm: 100, steps: 16, root: 60, mode: 'major', prog: [0, 3, 4, 0, 0, 3, 4, 0],
    lead: { inst: 'steel', oct: 1, rhythm: 'x..x..x.x.x.....', vol: 0.42 },
    bass: { inst: 'bass', pat: 'R..R..5.R..R..5.', vol: 0.5 },
    comp: { inst: 'pluck', kind: 'chord', pat: '..x...x...x...x.', vol: 0.16 },
    drums: { conga: 'x..x..x...x.x...', shaker: 'x.xxx.xxx.xxx.xx' }, echo: 0.22 },
  pirates: { bpm: 132, steps: 12, root: 62, mode: 'minor', prog: [0, 6, 5, 4, 0, 6, 4, 0], enter: 'crash',
    lead: { inst: 'pulse', oct: 1, rhythm: 'x.xx.xx.xx.x', vol: 0.36 },
    bass: { inst: 'bass', pat: 'R..5..R..5..', vol: 0.5 },
    comp: { inst: 'brass', kind: 'chord', pat: 'x..x..x..x..', vol: 0.16 },
    drums: { kick: 'x.....x.....', snare: '...x.....X..', hat: 'x.xx.xx.xx.x' }, echo: 0.2 },
  sinking: { bpm: 66, steps: 16, root: 62, mode: 'minor', prog: [0, 5, 3, 4, 0, 5, 6, 4], enter: 'crash',
    lead: { inst: 'pulse12', oct: 1, rhythm: 'x.......x...x...', vol: 0.3 },
    bass: { inst: 'tri', pat: 'R...............', vol: 0.55 },
    pad: { inst: 'choir', vol: 0.22 },
    drums: { timp: 'x..x............' }, echo: 0.42 },
  flight: { bpm: 112, steps: 16, root: 65, mode: 'lydian', prog: [0, 4, 5, 3, 0, 4, 3, 4],
    lead: { inst: 'flute', oct: 1, rhythm: 'x...x...x.x.x...', vol: 0.45 },
    bass: { inst: 'tri', pat: 'R.......R...5...', vol: 0.5 },
    comp: { inst: 'pluck', kind: 'arp', pat: 'xxxxxxxxxxxxxxxx', vol: 0.15 },
    pad: { inst: 'pad', vol: 0.14 },
    drums: { kick: 'x.......x.......', shaker: 'x.x.x.x.x.x.x.x.' }, echo: 0.35 },
};
/* The temple (world 6), in D: the same key for all three, so going in at a doorway or
   passing the stone is a change of light, not of piece.
     temple    outside: a slow procession in the harmonic minor. Brass has the tune, a choir
               under it, a harp going round the chords, kettledrums on the bar and toms into
               the next. Old, large, and going somewhere: the last worlds are a climb
     sanctum   inside: the same D gone Phrygian and half asleep. Bells in a long echo, the
               choir, one drum a bar
     boulder   the stone is rolling: twice the pace, the harmonic minor again, in on a crash */
MOODS.temple = { bpm: 80, steps: 16, root: 62, mode: 'harmonic', prog: [0, 5, 3, 4, 0, 3, 5, 4],
  lead: { inst: 'brass', oct: 1, rhythm: 'x...x.x.....x...', vol: 0.3 },
  bass: { inst: 'tri', pat: 'R.......5...R...', vol: 0.58 },
  comp: { inst: 'pluck', kind: 'arp', pat: 'x.x.x.x.x.x.x.x.', vol: 0.17 },
  pad: { inst: 'choir', vol: 0.2 },
  drums: { timp: 'x.......x.......', tom: '............x.xx', shaker: '..x...x...x...x.' }, echo: 0.36 };
MOODS.sanctum = { bpm: 58, steps: 16, root: 62, mode: 'phrygian', prog: [0, 1, 0, 6, 0, 1, 5, 0],
  lead: { inst: 'bell', oct: 1, rhythm: 'x.......x.....x.', vol: 0.3 },
  bass: { inst: 'tri', pat: 'R...............', vol: 0.5 },
  comp: { inst: 'bell', kind: 'arp', pat: '....x.......x...', vol: 0.1, oct: 2 },
  pad: { inst: 'choir', vol: 0.24 },
  drums: { timp: 'x...............' }, echo: 0.55 };
MOODS.boulder = { bpm: 164, steps: 16, root: 62, mode: 'harmonic', prog: [0, 5, 3, 4, 0, 5, 6, 4], enter: 'crash',
  lead: { inst: 'pulse', oct: 1, rhythm: 'x.xx.x.xx.xx.x.x', vol: 0.34 },
  bass: { inst: 'bass', pat: 'RORORORORORORORO', vol: 0.5 },
  comp: { inst: 'brass', kind: 'chord', pat: 'x...x...x...x...', vol: 0.2 },
  drums: { kick: 'x.x.x.x.x.x.x.x.', snare: '....X.......X...', hat: 'xxxxxxxxxxxxxxxx', tom: '..........x..x.x' }, echo: 0.15 };
// home and dry: the Caribbean again, a step higher and a touch quicker
MOODS.island = { ...MOODS.caribbean, root: 62, bpm: 106 };

// ---------------------------------------------------------------- the synthesiser
let A = null;          // { ctx, out, echo, noise, waves }
function setup(o = audioOut()) {
  if (!o) return null;
  const { ctx, master } = o;
  const out = ctx.createGain(); out.gain.value = on ? 0.42 : 0; out.connect(master);
  // the echo: a delay fed back through a darkening filter
  const echoIn = ctx.createGain(), delay = ctx.createDelay(2), fb = ctx.createGain(), lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 2400; fb.gain.value = 0.38; delay.delayTime.value = 0.3;
  echoIn.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(out);
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // pulse waves, the console's lead: 25% and 12.5% duty
  const pulse = duty => {
    const n = 40, re = new Float32Array(n), im = new Float32Array(n);
    for (let k = 1; k < n; k++) re[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
    return ctx.createPeriodicWave(re, im);
  };
  return { ctx, out, echoIn, delay, noise, waves: { pulse: pulse(0.25), pulse12: pulse(0.125) } };
}
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

// an envelope on a gain: attack to peak, down to sustain, held, released
function adsr(g, t, a, peak, d, sus, dur, rel) {
  const p = g.gain;
  p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(peak, t + a);
  p.setTargetAtTime(peak * sus, t + a, d);
  p.setTargetAtTime(0.0001, t + Math.max(a, dur), rel);
}
function osc(type, f, t, end) {
  const o = A.ctx.createOscillator();
  if (A.waves[type]) o.setPeriodicWave(A.waves[type]); else o.type = type;
  o.frequency.setValueAtTime(f, t); o.start(t); o.stop(end);
  return o;
}
function vibrato(o, t, end, depth = 14, rate = 5.5, delay = 0.18) {
  const l = A.ctx.createOscillator(), g = A.ctx.createGain();
  l.frequency.value = rate; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(depth, t + delay + 0.2);
  l.connect(g); g.connect(o.detune); l.start(t); l.stop(end);
}

/* One note. bus: the mood's gain; send: how much of it goes to the echo. */
function note(bus, send, inst, t, dur, m, vel) {
  const ctx = A.ctx, f = hz(m), g = ctx.createGain();
  g.connect(bus);
  if (send > 0) { const s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(A.echoIn); }
  let end;
  switch (inst) {
    case 'pulse': case 'pulse12': {
      end = t + dur + 0.4;
      const o = osc(inst, f, t, end); vibrato(o, t, end);
      adsr(g, t, 0.008, vel * 0.5, 0.12, 0.65, dur, 0.06); o.connect(g); break;
    }
    case 'flute': {
      end = t + dur + 0.5;
      const o = osc('triangle', f, t, end), o2 = osc('sine', f * 2, t, end), g2 = ctx.createGain(); g2.gain.value = 0.18;
      vibrato(o, t, end, 10, 5, 0.25); o.connect(g); o2.connect(g2); g2.connect(g);
      adsr(g, t, 0.05, vel * 0.8, 0.2, 0.8, dur, 0.1); break;
    }
    case 'steel': {
      // a steel pan: a bright strike, partials ringing down, a hair sharp at first
      end = t + 1.4;
      [[1, 1], [2, 0.45], [3.01, 0.2]].forEach(([r, a]) => {
        const o = osc('sine', f * r * 1.008, t, end), h = ctx.createGain();
        o.frequency.exponentialRampToValueAtTime(f * r, t + 0.06);
        h.gain.setValueAtTime(a, t); h.gain.setTargetAtTime(0.0001, t, 0.32 / r);
        o.connect(h); h.connect(g);
      });
      g.gain.setValueAtTime(vel * 0.7, t); break;
    }
    case 'pluck': {
      end = t + Math.min(dur, 0.35) + 0.3;
      const o = osc('square', f, t, end), lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3200, t); lp.frequency.setTargetAtTime(500, t, 0.06);
      o.connect(lp); lp.connect(g);
      adsr(g, t, 0.004, vel * 0.5, 0.08, 0.3, Math.min(dur, 0.35), 0.05); break;
    }
    case 'tri': case 'bass': {
      end = t + dur + 0.3;
      const o = osc('triangle', f, t, end); o.connect(g);
      if (inst === 'bass') { const o2 = osc('square', f, t, end), lp = ctx.createBiquadFilter(), h = ctx.createGain(); lp.type = 'lowpass'; lp.frequency.value = 600; h.gain.value = 0.25; o2.connect(lp); lp.connect(h); h.connect(g); }
      adsr(g, t, 0.005, vel * 0.9, 0.15, 0.7, dur * 0.9, 0.05); break;
    }
    case 'brass': {
      end = t + dur + 0.4;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
      lp.frequency.setValueAtTime(400, t); lp.frequency.linearRampToValueAtTime(2600, t + 0.06); lp.frequency.setTargetAtTime(1300, t + 0.06, 0.15);
      for (const dt of [-6, 6]) { const o = osc('sawtooth', f, t, end); o.detune.value = dt; o.connect(lp); }
      lp.connect(g); adsr(g, t, 0.03, vel * 0.32, 0.2, 0.7, dur, 0.08); break;
    }
    case 'bell': {
      end = t + 2.6;
      const o = osc('sine', f, t, end), o2 = osc('sine', f * 3.5, t, end), h = ctx.createGain();
      h.gain.setValueAtTime(0.35, t); h.gain.setTargetAtTime(0.0001, t, 0.18);
      o.connect(g); o2.connect(h); h.connect(g);
      g.gain.setValueAtTime(vel * 0.6, t); g.gain.setTargetAtTime(0.0001, t, 0.7); break;
    }
    case 'pad': case 'padDark': case 'choir': {
      end = t + dur + 1.2;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = inst === 'padDark' ? 650 : inst === 'choir' ? 1400 : 1000;
      const types = inst === 'choir' ? ['triangle', 'sine'] : ['sawtooth', 'sawtooth'];
      types.forEach((ty, i) => { const o = osc(ty, f, t, end); o.detune.value = i ? 8 : -8; if (inst === 'choir') vibrato(o, t, end, 8, 4.5, 0.4); o.connect(lp); });
      lp.connect(g); adsr(g, t, 0.45, vel * 0.35, 0.5, 0.85, dur, 0.5); break;
    }
    default: return;
  }
}

// drums: noise and swept sines
function drum(bus, send, kind, t, vel) {
  const ctx = A.ctx, g = ctx.createGain(); g.connect(bus);
  if (send > 0) { const s = ctx.createGain(); s.gain.value = send * 0.5; g.connect(s); s.connect(A.echoIn); }
  const nz = (dur, type, f, q, peak) => {
    const s = ctx.createBufferSource(); s.buffer = A.noise;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const h = ctx.createGain(); h.gain.setValueAtTime(peak, t); h.gain.setTargetAtTime(0.0001, t, dur);
    s.connect(fl); fl.connect(h); h.connect(g); s.start(t, Math.random() * 0.5); s.stop(t + dur * 6);
  };
  const sw = (f0, f1, dur, peak, type = 'sine') => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const h = ctx.createGain(); h.gain.setValueAtTime(peak, t); h.gain.setTargetAtTime(0.0001, t, dur * 0.5);
    o.connect(h); h.connect(g); o.start(t); o.stop(t + dur * 4);
  };
  g.gain.value = vel;
  switch (kind) {
    case 'kick': sw(130, 42, 0.16, 0.9); break;
    case 'snare': nz(0.07, 'bandpass', 2200, 0.8, 0.5); sw(220, 160, 0.06, 0.35, 'triangle'); break;
    case 'hat': nz(0.025, 'highpass', 7000, 0.7, 0.22); break;
    case 'shaker': nz(0.03, 'bandpass', 6500, 1.2, 0.14); break;
    case 'conga': sw(320, 230, 0.12, 0.45); break;
    case 'tom': sw(160, 90, 0.18, 0.6); break;
    case 'timp': sw(98, 82, 0.6, 0.8); nz(0.12, 'lowpass', 400, 0.7, 0.2); break;
    case 'crash': nz(0.9, 'highpass', 4500, 0.5, 0.35); nz(0.4, 'bandpass', 3000, 0.6, 0.2); break;
  }
}

// ---------------------------------------------------------------- the composer
const rnd = seed => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
// a scale degree (any integer) to a MIDI note
const pitch = (D, deg) => { const sc = MODES[D.mode], n = sc.length, o = Math.floor(deg / n); return D.root + o * 12 + sc[((deg % n) + n) % n]; };

/* A two-bar motif: from the rhythm, mutated a little, pitches walking by step and landing
   on the chord's tones on the beats. Notes as { s: step from the motif's start, len, deg }. */
function motif(D, r, bars, rhythm) {
  const S = D.steps, out = [];
  const on = [];
  for (let b = 0; b < 2; b++) for (let s = 0; s < S; s++) {
    let x = rhythm[s] === 'x';
    if (r() < 0.12) x = !x && s % 2 === 0 ? true : x && s % (S / 4) !== 0 ? false : x;
    if (b === 1 && s > S - 4) x = false;            // breathe at the end of the motif
    if (x) on.push(b * S + s);
  }
  if (!on.length || on[0] !== 0) on.unshift(0);
  let deg = 7 + Math.floor(r() * 3) * 2;
  for (let i = 0; i < on.length; i++) {
    const s = on[i], len = Math.min((on[i + 1] ?? 2 * S) - s, S / 2), chord = D.prog[bars[Math.floor(s / S)]];
    deg += [-2, -1, -1, 1, 1, 2, 0][Math.floor(r() * 7)];
    deg = Math.max(4, Math.min(12, deg));
    if (s % (S / 4) === 0) {
      // on a beat: the nearest tone of the chord
      const tones = [0, 2, 4].map(k => chord + k);
      let best = deg, bd = 99;
      for (const tn of tones) for (const o of [-7, 0, 7, 14]) { const c = tn + o; if (Math.abs(c - deg) < bd) { bd = Math.abs(c - deg); best = c; } }
      deg = best;
    }
    out.push({ s, len, deg });
  }
  return out;
}

// ---------------------------------------------------------------- the player
let cur = null, want = null, nextT = 0, timer = null, paused = false;

function startMood(name, t) {
  const D = MOODS[name]; if (!D) return null;
  const bus = A.ctx.createGain();
  bus.gain.setValueAtTime(0.0001, t); bus.gain.linearRampToValueAtTime(1, t + (D.enter ? 0.25 : 2.2));
  bus.connect(A.out);
  A.delay.delayTime.setValueAtTime(60 / D.bpm * (D.steps === 12 ? 1 : 0.75), t);
  const r = rnd(name.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 2147483646 + 1);
  const st = { name, D, bus, r, step: 0, bar: 0, cycle: 0, A: motif(D, r, [0, 1], D.lead.rhythm), B: null, phrase: [] };
  if (D.enter === 'crash') { drum(bus, 0.4, 'crash', t, 1); drum(bus, 0.2, 'timp', t, 1); }
  return st;
}
function stopMood(st, t) {
  st.bus.gain.cancelScheduledValues(t);
  st.bus.gain.setValueAtTime(st.bus.gain.value, t);
  st.bus.gain.linearRampToValueAtTime(0.0001, t + 2.5);
  setTimeout(() => st.bus.disconnect(), 4000);
}
// the melody for the eight bars about to start
function phrase(st) {
  const D = st.D, r = st.r, S = D.steps;
  st.B = motif(D, r, [4, 5], D.lead.rhythm);
  if (st.cycle % 4 === 3) st.A = motif(D, r, [0, 1], D.lead.rhythm);   // now and then a new theme
  const shift = (m, bars) => m.map(n => {
    // the A motif again over other chords: its beat notes moved to the new chord's tones
    const ch0 = D.prog[Math.floor(n.s / S)], ch1 = D.prog[bars + Math.floor(n.s / S)];
    return { s: n.s + bars * S, len: n.len, deg: n.s % (S / 4) === 0 ? n.deg + (ch1 - ch0) : n.deg };
  });
  const end = shift(st.A, 6);
  // the last note of the eight bars: home, held
  const last = end[end.length - 1]; if (last) { last.deg = 7; last.len = Math.max(last.len, S / 2); }
  st.phrase = st.cycle % 3 === 2 ? [] : [...st.A, ...shift(st.A, 2), ...st.B.map(n => ({ ...n, s: n.s + 4 * S })), ...end];
}

function playStep(st, t, dt) {
  const D = st.D, S = D.steps, s = st.step, bar = st.bar, chord = D.prog[bar], send = D.echo;
  const beat = S === 12 ? 3 : 4;
  if (s === 0 && bar === 0) phrase(st);
  // the melody
  const at = bar * S + s;
  for (const n of st.phrase) if (n.s === at) note(st.bus, send, D.lead.inst, t, n.len * dt * 0.92, pitch(D, n.deg) + 12 * (D.lead.oct - 1), D.lead.vol * (0.85 + 0.15 * st.r()));
  // the bass
  if (D.bass) {
    const c = D.bass.pat[s];
    if (c && c !== '.') {
      const deg = chord + ({ R: 0, '5': 4, '3': 2, O: 7 })[c];
      let len = 1; while (s + len < S && D.bass.pat[s + len] === '.') len++;
      note(st.bus, send * 0.3, D.bass.inst, t, len * dt * 0.85, pitch(D, deg) - 12, D.bass.vol);
    }
  }
  // the accompaniment
  if (D.comp && D.comp.pat[s] === 'x') {
    const o = (D.comp.oct || 1) - 1;
    if (D.comp.kind === 'arp') {
      const k = s % 8, tones = [0, 2, 4, 7, 9, 7, 4, 2];
      note(st.bus, send, D.comp.inst, t, dt * 1.6, pitch(D, chord + tones[k]) + 12 * o, D.comp.vol);
    } else for (const k of [0, 2, 4]) note(st.bus, send * 0.5, D.comp.inst, t, dt * 1.5, pitch(D, chord + k) + 12 * o, D.comp.vol);
  }
  // the pad: the chord, held for the bar
  if (D.pad && s === 0) for (const k of [0, 2, 4]) note(st.bus, send, D.pad.dark ? 'padDark' : D.pad.inst, t, S * dt, pitch(D, chord + k) - (k ? 0 : 12), D.pad.vol);
  // the drums
  for (const kind in (D.drums || {})) {
    const c = D.drums[kind][s];
    if (c === 'x' || c === 'X') drum(st.bus, send, kind, t, (c === 'X' ? 1 : 0.7) * (s % beat === 0 ? 1 : 0.8));
  }
  // a fill into the bar line every eighth bar, on the fierce ones
  if (D.drums && D.drums.snare && bar === 7 && s >= S - 4) drum(st.bus, 0, 'snare', t, 0.4 + (s - (S - 4)) * 0.15);
}

function schedule() {
  if (!A) { A = setup(); if (!A) return; }
  const ctx = A.ctx;
  if (ctx.state !== 'running') return;
  if (nextT < ctx.currentTime) nextT = ctx.currentTime + 0.05;
  while (nextT < ctx.currentTime + 0.15) if (!stepOnce()) return;
}
// one step of the music at nextT; false when there is nothing to play
function stepOnce() {
  // at the bar line: a new mood, if one is wanted
  if ((!cur || cur.step === 0) && want && (!cur || cur.name !== want)) {
    if (cur) stopMood(cur, nextT);
    cur = startMood(want, nextT);
  }
  if (!cur) return false;
  const D = cur.D, dt = 60 / D.bpm / (D.steps === 12 ? 3 : 4);
  playStep(cur, nextT, dt);
  nextT += dt;
  if (++cur.step >= D.steps) { cur.step = 0; if (++cur.bar >= 8) { cur.bar = 0; cur.cycle++; } }
  return true;
}

/* Render a plan of moods into an offline context, for listening to outside the game and for
   the tests: plan [[mood, seconds], ...], each change at the next bar line as in play. */
export function renderMusic(octx, plan) {
  const keep = { A, cur, want, nextT };
  const master = octx.createGain(); master.gain.value = 0.55; master.connect(octx.destination);
  A = setup({ ctx: octx, master }); A.out.gain.value = 0.42;
  cur = null; nextT = 0.05;
  let t = 0;
  for (const [name, secs] of plan) { want = name; t += secs; while (nextT < t) stepOnce(); }
  ({ A, cur, want, nextT } = keep);
}

/* Each frame: the mood wanted now (a name above), and whether the game is paused (the
   music goes quiet under the pause screen). */
export function updateMusic(name, isPaused) {
  name = ALIAS[name] || name;
  want = MOODS[name] ? name : null;
  if (!timer) timer = setInterval(schedule, 30);
  if (A && paused !== isPaused) {
    paused = isPaused;
    A.out.gain.setTargetAtTime(on ? (paused ? 0.14 : 0.42) : 0, A.ctx.currentTime, 0.2);
  }
}
export function setMusic(v) {
  on = v;
  try { localStorage.setItem(STORE, on ? '1' : '0'); } catch (e) { /* not kept */ }
  if (A) A.out.gain.setTargetAtTime(on ? (paused ? 0.14 : 0.42) : 0, A.ctx.currentTime, 0.15);
}
// the later worlds' own moods (worlds/<id>.js: moods)
// (handed in by main.js: see draw.js registerWorlds)
export function registerMoods(list) { for (const W of list) if (W.moods) Object.assign(MOODS, W.moods); }
export { MOODS };
