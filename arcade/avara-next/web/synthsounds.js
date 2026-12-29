// Sounds made here rather than recorded: footsteps for snow and ice, soft enough to hear
// hundreds of times. A material or a level names one as "synth:<name>" wherever it would
// name a recording (sound.js makes the buffer at load instead of fetching a file).
//
//   synth:snow  a step in packed snow: a soft low press and a short crunch of fine grains.
//   synth:ice   a step on a block of ice: a dull, short knock with a faint crackle; no ring.
//   synth:launch  a missile leaving its tube: a crack, a roar climbing away, a low thump.
//   synth:boom    a big blast: a crack, a deep boom rolling off, debris pattering down.
//   synth:rumble  a drill striking: a slam and a long shuddering rumble.
//   synth:whine   a drill winding up: a motor whine climbing over 2 s.
//   synth:roar    a flare stack igniting: a whump and a roar of burning gas.
//   synth:splash  something big falling into the sea.
//   synth:click   a switch thrown: a relay's snap, a low clunk and the latch catching.
//   synth:on      something switched on: two rising tones.
//   synth:off     something switched off: two falling tones.

/** A repeatable random number source (mulberry32), so a sound is the same on every load. */
function rand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One-pole low-pass of `x` in place (cutoff in Hz). */
function lowpass(x, hz, sr) {
  const k = 1 - Math.exp((-2 * Math.PI * hz) / sr);
  let y = 0;
  for (let i = 0; i < x.length; i++) { y += k * (x[i] - y); x[i] = y; }
}
/** One-pole high-pass of `x` in place. */
function highpass(x, hz, sr) {
  const k = Math.exp((-2 * Math.PI * hz) / sr);
  let px = 0, y = 0;
  for (let i = 0; i < x.length; i++) { y = k * (y + x[i] - px); px = x[i]; x[i] = y; }
}

function snow(sr) {
  const n = Math.round(sr * 0.26), out = new Float32Array(n), r = rand(1717);
  // The press: low, soft noise swelling and dying over 90 ms.
  const press = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    press[i] = (r() * 2 - 1) * Math.min(1, t / 0.012) * Math.exp(-t / 0.05);
  }
  lowpass(press, 420, sr); lowpass(press, 420, sr);
  // The crunch: many tiny grain clicks, thickest just after the foot lands, thinning out.
  const grains = new Float32Array(n);
  for (let g = 0; g < 140; g++) {
    const at = 0.008 + Math.pow(r(), 1.8) * 0.17;
    const len = 0.0015 + r() * 0.004, amp = (0.35 + r() * 0.65) * Math.exp(-at / 0.09);
    const i0 = Math.round(at * sr), m = Math.round(len * sr);
    for (let i = 0; i < m && i0 + i < n; i++) grains[i0 + i] += (r() * 2 - 1) * amp * Math.exp(-i / (m * 0.3));
  }
  highpass(grains, 900, sr); lowpass(grains, 5200, sr);
  for (let i = 0; i < n; i++) out[i] = press[i] * 2.2 + grains[i] * 0.9;
  return out;
}

function ice(sr) {
  const n = Math.round(sr * 0.16), out = new Float32Array(n), r = rand(4242);
  // The knock: a short low thump.
  const thump = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    thump[i] = (r() * 2 - 1) * Math.min(1, t / 0.002) * Math.exp(-t / 0.022);
  }
  lowpass(thump, 650, sr); lowpass(thump, 650, sr);
  // A faint crackle of frost under the foot, gone in 60 ms.
  const crackle = new Float32Array(n);
  for (let g = 0; g < 40; g++) {
    const at = 0.002 + r() * 0.05, len = 0.001 + r() * 0.0025, amp = (0.3 + r() * 0.7) * Math.exp(-at / 0.025);
    const i0 = Math.round(at * sr), m = Math.round(len * sr);
    for (let i = 0; i < m && i0 + i < n; i++) crackle[i0 + i] += (r() * 2 - 1) * amp * Math.exp(-i / (m * 0.3));
  }
  highpass(crackle, 1800, sr); lowpass(crackle, 6000, sr);
  for (let i = 0; i < n; i++) out[i] = thump[i] * 2.6 + crackle[i] * 0.35;
  return out;
}

function launch(sr) {
  const n = Math.round(sr * 1.5), out = new Float32Array(n), r = rand(9090);
  // Ignition: a sharp crack.
  const crack = new Float32Array(n);
  for (let i = 0; i < Math.round(sr * 0.05); i++) crack[i] = (r() * 2 - 1) * Math.exp(-i / (sr * 0.008));
  highpass(crack, 500, sr);
  // The motor: a roar that comes up fast, brightens as it climbs away, then fades.
  const roar = new Float32Array(n);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const env = Math.min(1, t / 0.04) * Math.exp(-Math.max(0, t - 0.15) / 0.5);
    const hz = 350 + 2200 * Math.min(1, t / 0.6);
    const k = 1 - Math.exp((-2 * Math.PI * hz) / sr);
    lp += k * ((r() * 2 - 1) - lp);
    roar[i] = lp * env * (1 + 0.25 * Math.sin(2 * Math.PI * 31 * t)); // a little flutter
  }
  // A low thump under it.
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    out[i] = crack[i] * 0.9 + roar[i] * 2.4 + Math.sin(2 * Math.PI * (55 - 20 * t) * t) * Math.exp(-t / 0.12) * 0.7;
  }
  return out;
}

/** A big blast (a barrage missile coming down): a hard crack, a deep boom rolling off,
 *  and ice and debris pattering down after. */
function boom(sr) {
  const n = Math.round(sr * 2.4), out = new Float32Array(n), r = rand(4242);
  const crack = new Float32Array(n);
  for (let i = 0; i < Math.round(sr * 0.06); i++) crack[i] = (r() * 2 - 1) * Math.exp(-i / (sr * 0.012));
  highpass(crack, 700, sr);
  const body = new Float32Array(n);
  for (let i = 0; i < n; i++) body[i] = (r() * 2 - 1) * Math.exp(-i / (sr * 0.45));
  lowpass(body, 260, sr);
  lowpass(body, 260, sr);
  // The patter: sparse bright ticks, thinning out, as ice comes down.
  const patter = new Float32Array(n);
  for (let i = Math.round(sr * 0.25); i < n; i++) {
    const t = i / sr;
    if (r() < 0.0016 * Math.exp(-(t - 0.25) / 0.7)) {
      const a = 0.25 + r() * 0.5, len = Math.round(sr * (0.004 + r() * 0.01));
      for (let j = 0; j < len && i + j < n; j++) patter[i + j] += (r() * 2 - 1) * a * Math.exp(-j / (len * 0.3));
    }
  }
  highpass(patter, 2500, sr);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph += (2 * Math.PI * (38 + 50 * Math.exp(-t / 0.08))) / sr;
    const thump = Math.sin(ph) * Math.exp(-t / 0.35);
    out[i] = crack[i] * 1.1 + body[i] * 3.2 + thump * 0.9 + patter[i] * 0.5;
  }
  return out;
}

/** A rig's drill striking: a deep slam and a long rumble that shudders and dies over 2.5 s. */
function rumble(sr) {
  const n = Math.round(sr * 2.6), out = new Float32Array(n), r = rand(5151);
  const body = new Float32Array(n);
  for (let i = 0; i < n; i++) body[i] = r() * 2 - 1;
  lowpass(body, 120, sr); lowpass(body, 120, sr); lowpass(body, 160, sr);
  const clank = new Float32Array(n);
  for (let i = 0; i < Math.round(sr * 0.18); i++) clank[i] = (r() * 2 - 1) * Math.exp(-i / (sr * 0.03));
  lowpass(clank, 1400, sr);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const env = Math.min(1, t / 0.02) * Math.exp(-t / 1.1);
    const judder = 0.65 + 0.35 * Math.sin(2 * Math.PI * 9 * t) * Math.sin(2 * Math.PI * 3.1 * t + 1);
    ph += (2 * Math.PI * (34 + 26 * Math.exp(-t / 0.15))) / sr;
    out[i] = body[i] * 7 * env * judder + Math.sin(ph) * 0.8 * Math.exp(-t / 0.6) + clank[i] * 1.2;
  }
  return out;
}

/** A drill winding up: a motor whine climbing over 2 s, with a grinding rasp under it. */
function whine(sr) {
  const n = Math.round(sr * 2.0), out = new Float32Array(n), r = rand(6262);
  const rasp = new Float32Array(n);
  for (let i = 0; i < n; i++) rasp[i] = r() * 2 - 1;
  highpass(rasp, 700, sr); lowpass(rasp, 2600, sr);
  let ph = 0, ph2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, k = t / 2;
    const f = 90 + 520 * k * k;
    ph += (2 * Math.PI * f) / sr; ph2 += (2 * Math.PI * f * 2.02) / sr;
    const env = Math.min(1, t / 0.3) * (0.4 + 0.6 * k) * (t > 1.95 ? Math.max(0, (2 - t) / 0.05) : 1);
    out[i] = (Math.sin(ph) * 0.6 + Math.sin(ph2) * 0.25 + rasp[i] * 0.5 * k) * env;
  }
  return out;
}

/** A flare stack igniting: a whump and a roar of burning gas that dies away. */
function roar(sr) {
  const n = Math.round(sr * 1.8), out = new Float32Array(n), r = rand(7373);
  const noiseLo = new Float32Array(n), noiseHi = new Float32Array(n);
  for (let i = 0; i < n; i++) { noiseLo[i] = r() * 2 - 1; noiseHi[i] = r() * 2 - 1; }
  lowpass(noiseLo, 300, sr); lowpass(noiseLo, 300, sr);
  highpass(noiseHi, 900, sr); lowpass(noiseHi, 3500, sr);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const env = Math.min(1, t / 0.05) * Math.exp(-t / 0.7);
    const flutter = 0.75 + 0.25 * Math.sin(2 * Math.PI * 13 * t + Math.sin(2 * Math.PI * 4 * t));
    out[i] = (noiseLo[i] * 4 + noiseHi[i] * 0.7) * env * flutter;
  }
  return out;
}

/** Something big falling into the sea: a hollow plunge and spray hissing down. */
function splash(sr) {
  const n = Math.round(sr * 1.6), out = new Float32Array(n), r = rand(8484);
  const hiss = new Float32Array(n), body = new Float32Array(n);
  for (let i = 0; i < n; i++) { hiss[i] = r() * 2 - 1; body[i] = r() * 2 - 1; }
  highpass(hiss, 1500, sr); lowpass(hiss, 7000, sr);
  lowpass(body, 400, sr); lowpass(body, 400, sr);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph += (2 * Math.PI * (160 - 90 * Math.min(1, t / 0.12))) / sr;
    const plunge = Math.sin(ph) * Math.exp(-t / 0.1);
    out[i] = body[i] * 3 * Math.exp(-t / 0.18) + plunge * 0.8 + hiss[i] * 0.9 * Math.min(1, t / 0.08) * Math.exp(-t / 0.5);
  }
  return out;
}

/** A switch thrown: a bright snap, a low clunk under it, and the latch 30 ms later. */
function click(sr) {
  const n = Math.round(sr * 0.16), out = new Float32Array(n), r = rand(9191);
  const snap = new Float32Array(n);
  for (let i = 0; i < n; i++) snap[i] = r() * 2 - 1;
  highpass(snap, 2500, sr); lowpass(snap, 9000, sr);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, t2 = t - 0.03;
    ph += (2 * Math.PI * (150 + 90 * Math.exp(-t / 0.01))) / sr;
    const hit = Math.exp(-t / 0.004) + (t2 > 0 ? 0.55 * Math.exp(-t2 / 0.003) : 0);
    out[i] = snap[i] * 3 * hit + Math.sin(ph) * 0.9 * Math.min(1, t / 0.002) * Math.exp(-t / 0.035);
  }
  return out;
}

/** Two short tones, `a` then `b` Hz, a little square in them, each with a soft edge. */
function tones(sr, a, b) {
  const len = 0.09, n = Math.round(sr * len * 2.6), out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, second = t >= len, u = second ? t - len : t;
    const f = second ? b : a;
    ph += (2 * Math.PI * f) / sr;
    const env = Math.min(1, u / 0.006) * Math.exp(-u / (second ? 0.11 : 0.05));
    out[i] = (Math.sin(ph) + Math.sin(3 * ph) * 0.18 + Math.sin(2 * ph) * 0.1) * env;
  }
  return out;
}
const on = (sr) => tones(sr, 660, 990);
const off = (sr) => tones(sr, 880, 520);

const MAKERS = { snow, ice, launch, boom, rumble, whine, roar, splash, click, on, off };
/** Every sound made here, by the name a level uses for it. */
export const SYNTH_NAMES = Object.keys(MAKERS).map((k) => `synth:${k}`);

/** Whether `name` is one made here ("synth:snow"). */
export const isSynth = (name) => typeof name === "string" && name.startsWith("synth:") && name.slice(6) in MAKERS;

/** The AudioBuffer for synth sound `name` in `ctx`, normalised to a peak of 0.5. */
export function synthBuffer(ctx, name) {
  const sr = ctx.sampleRate, data = MAKERS[name.slice(6)](sr);
  let peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  const g = peak > 0 ? 0.5 / peak : 1;
  const buf = ctx.createBuffer(1, data.length, sr);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) ch[i] = data[i] * g;
  return buf;
}
