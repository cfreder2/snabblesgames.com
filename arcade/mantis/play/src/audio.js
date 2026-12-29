/*
 * Procedural sound. Every effect is synthesised, so nothing has to be loaded, and the
 * landing thump and rebound boing scale with the impact that made them.
 */
let ctx = null, master = null, noiseBuf = null, primed = false, keepAlive = null;
export const audio = { muted: false, state: () => (ctx ? ctx.state : 'none') };

/* Called from every input event; it has to be, on iOS. Sound only starts inside a gesture
   the browser counts, and for a finger that is the LIFT (touchend, pointerup), never the
   touch down: unlocking only on pointerdown, a phone never made a sound. Then iOS has two
   more ways to stay silent:
   - Web Audio obeys the ring/silent switch unless the page says it is playback
     (navigator.audioSession, iOS 17 and later; before that, a silent looping <audio>
     element puts the page in the playback category).
   - After a call or a notification the context is 'interrupted', not 'suspended', and
     waits for the next gesture to be resumed. */
export function unlockAudio() {
  try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { /* not this browser */ }
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = audio.muted ? 0 : 0.55; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    ambience();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') { if (ctx.state !== 'running') ctx.resume().catch(() => {}); if (keepAlive) keepAlive.play().catch(() => {}); }
      else if (keepAlive) keepAlive.pause();
    });
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (!primed) {
    // a silent sound started inside the gesture: what old iOS wanted to call it unlocked
    const b = ctx.createBuffer(1, 1, 22050), src = ctx.createBufferSource();
    src.buffer = b; src.connect(ctx.destination); src.start(0);
    if (!navigator.audioSession) {
      keepAlive = new Audio(silentWav());
      keepAlive.loop = true; keepAlive.setAttribute('playsinline', '');
      keepAlive.play().catch(() => {});
    }
    primed = true;
  }
}

// a tenth of a second of silence, as a WAV
function silentWav() {
  const n = 800, rate = 8000, buf = new Uint8Array(44 + n), v = new DataView(buf.buffer);
  const str = (o, t) => { for (let i = 0; i < t.length; i++) buf[o + i] = t.charCodeAt(i); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, 'data'); v.setUint32(40, n, true);
  buf.fill(128, 44);
  let bin = ''; for (const c of buf) bin += String.fromCharCode(c);
  return 'data:audio/wav;base64,' + btoa(bin);
}

// the context and the master gain, once sound has started (for the music)
export function audioOut() { return ctx ? { ctx, master } : null; }

export function setMuted(m) { audio.muted = m; if (master) master.gain.value = m ? 0 : 0.55; }

function env(g, t, a, peak, dcy) {
  g.gain.setValueAtTime(0.0001, t);
  // (an exponential ramp to 0 throws: a sound asked for at no loudness is the quietest one instead)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak || 0), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy);
}
function noise(t, dur, type, f0, f1, q, peak, a = 0.004) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain(); env(g, t, a, peak, dur);
  s.connect(fl); fl.connect(g); g.connect(master);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + a + 0.05);
}
function tone(t, dur, type, f0, f1, peak, a = 0.003) {
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain(); env(g, t, a, peak, dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + a + 0.05);
}

// a sound that fails is a sound unheard, never a game stopped: sfx is called from inside the step
export function sfx(name, p = 0) {
  try { playSfx(name, p); } catch (e) { console.warn('sfx ' + name + ' failed: ' + e.message); }
}
function playSfx(name, p) {
  if (!ctx || audio.muted) return;
  const t = ctx.currentTime + 0.005;
  switch (name) {
    case 'strike': noise(t, 0.06, 'highpass', 5000, 2500, 0.7, 0.35); tone(t, 0.05, 'square', 1800, 600, 0.06); break;
    case 'whiff': noise(t, 0.09, 'bandpass', 3000, 900, 1.2, 0.18); break;
    case 'lunge': noise(t, 0.18, 'bandpass', 600, 2400, 1.5, 0.22, 0.02); break;
    case 'kill': {
      // a chime, a step up a five-note scale with each kill of a chain: a run of them is a
      // rising phrase, never a siren (it was a square wave, a whole tone up each time)
      const c = Math.min(12, Math.max(0, p - 1)), semi = [0, 2, 4, 7, 9][c % 5] + 12 * Math.floor(c / 5), f = 587.33 * Math.pow(2, semi / 12);
      tone(t, 0.5, 'sine', f, f, 0.16, 0.004);
      tone(t, 0.28, 'sine', f * 2.01, f * 2.01, 0.05, 0.004);
      tone(t, 0.14, 'triangle', f * 3, f * 3, 0.03, 0.002);
      noise(t, 0.05, 'highpass', 7000, 3000, 0.5, 0.2);
      break;
    }
    case 'jump': noise(t, 0.12, 'bandpass', 500, 1400, 1.0, 0.13, 0.01); break;
    case 'rebound': {
      const k = Math.min(1, p / 600);
      tone(t, 0.32, 'sine', 180 + 120 * k, 520 + 300 * k, 0.28, 0.01);
      tone(t, 0.2, 'triangle', 90, 240, 0.14);
      noise(t, 0.15, 'bandpass', 700, 2200, 1.2, 0.12, 0.01);
      break;
    }
    case 'land': {
      const k = Math.min(1, p / 1200);
      if (k < 0.08) break;
      noise(t, 0.08 + k * 0.12, 'lowpass', 900 + 1200 * k, 120, 0.7, 0.12 + 0.3 * k);
      tone(t, 0.1 + 0.1 * k, 'sine', 140, 60, 0.12 * k);
      break;
    }
    case 'step': noise(t, 0.025, 'bandpass', 2600 + Math.random() * 1500, 1800, 3, 0.025); break;
    case 'grab': tone(t, 0.04, 'square', 900, 500, 0.08); noise(t, 0.04, 'highpass', 4000, 2000, 1, 0.12); break;
    case 'release': noise(t, 0.22, 'bandpass', 400, 1800, 1.4, 0.15 + Math.min(0.15, p / 4000), 0.02); break;
    case 'hurt': tone(t, 0.25, 'sawtooth', 220, 70, 0.18); noise(t, 0.2, 'lowpass', 1500, 200, 1, 0.2); break;
    case 'splash': noise(t, 0.5, 'lowpass', 2500, 300, 0.8, 0.35, 0.01); noise(t + 0.05, 0.3, 'bandpass', 3500, 1200, 2, 0.12); break;
    case 'checkpoint': [0, 0.08, 0.16].forEach((d, i) => tone(t + d, 0.25, 'triangle', [523, 659, 784][i], [523, 659, 784][i] * 1.01, 0.1)); break;
    case 'win': [0, 0.1, 0.2, 0.35].forEach((d, i) => tone(t + d, 0.5, 'triangle', [523, 659, 784, 1046][i], [523, 659, 784, 1046][i], 0.12)); break;
    case 'wrap': noise(t, 0.05, 'bandpass', 1800, 1200, 2, 0.06); break;
    case 'buzz': tone(t, 0.5, 'sawtooth', 180, 210, 0.05, 0.05); break;
    case 'puff': noise(t, 0.18, 'bandpass', 900, 300, 0.9, 0.2, 0.005); break;
    case 'sizzle': noise(t, 0.7, 'highpass', 3000, 6000, 0.6, 0.3, 0.01); noise(t, 0.4, 'lowpass', 800, 120, 0.8, 0.25); break;
    case 'boom': {
      // the volcano: far off, a long low roll; p is how close (0..1)
      const k = 0.4 + 0.6 * Math.min(1, p);
      noise(t, 1.6, 'lowpass', 260, 40, 0.8, 0.45 * k, 0.03);
      tone(t, 1.2, 'sine', 55, 28, 0.3 * k, 0.02);
      break;
    }
    case 'roar': {
      // the tyrannosaur: a long rasping bellow; p is how close (0..1)
      const k = 0.35 + 0.65 * Math.min(1, p);
      tone(t, 1.3, 'sawtooth', 150, 62, 0.16 * k, 0.12);
      tone(t, 1.2, 'sawtooth', 97, 48, 0.14 * k, 0.15);
      noise(t, 1.4, 'bandpass', 900, 260, 1.2, 0.3 * k, 0.1);
      noise(t, 1.2, 'lowpass', 400, 80, 0.8, 0.25 * k, 0.08);
      break;
    }
    case 'snarl': tone(t, 0.45, 'sawtooth', 210, 120, 0.12, 0.04); noise(t, 0.4, 'bandpass', 1200, 500, 1.5, 0.2, 0.03); break;
    case 'chomp': noise(t, 0.12, 'highpass', 2500, 900, 0.8, 0.35, 0.002); tone(t, 0.15, 'square', 260, 70, 0.12); break;
    case 'stomp': {
      const k = p > 0 ? Math.min(1, p) : 1;   // (given no weight, a full stomp: the gangs' pull, the dragon's feet)
      tone(t, 0.35, 'sine', 70, 30, 0.35 * k, 0.004);
      noise(t, 0.3, 'lowpass', 500, 60, 0.8, 0.3 * k, 0.004);
      break;
    }
    case 'knock': {
      // a coconut: a hollow wooden clack, louder the harder it hits
      const k = 0.3 + 0.7 * Math.min(1, p);
      noise(t, 0.06, 'bandpass', 1100 + Math.random() * 400, 700, 4, 0.22 * k, 0.002);
      tone(t, 0.09, 'triangle', 420 + Math.random() * 80, 260, 0.1 * k, 0.002);
      break;
    }
    case 'whistle': tone(t, 0.9, 'sine', 1400, 380, 0.05, 0.05); break;
    case 'impact': noise(t, 0.45, 'lowpass', 1400, 90, 0.8, 0.4, 0.004); tone(t, 0.3, 'sine', 120, 40, 0.25); break;
    case 'screech': tone(t, 0.45, 'sawtooth', 1300, 700, 0.06, 0.02); tone(t + 0.02, 0.4, 'square', 1900, 1100, 0.03, 0.02); noise(t, 0.3, 'bandpass', 3000, 1800, 3, 0.08); break;
    case 'geyser': noise(t, 1.1, 'bandpass', 500, 2400, 0.7, 0.22, 0.08); break;
  }
}

/* The world's own sound, per level, under everything (and most of the time instead of
   music: music.js plays only at the key moments). setAmbience(kind) at each level's start.
     meadow   crickets, a few chirps at a time, now and then
     marsh    frogs croaking, crickets thinner
     spore    a slow alien drone, far chimes
     volcano  a low rumble that never stops, crackles
     harbour  the sea's swell, gulls crying */
let amb = 'meadow', bed = null;
export function setAmbience(kind) {
  amb = kind || 'meadow';
  if (!ctx) return;
  startBed();
}
// the continuous part, for the kinds that have one: filtered noise breathing slowly
function startBed() {
  if (bed) { const t = ctx.currentTime; bed.g.gain.setTargetAtTime(0.0001, t, 0.6); const b = bed; setTimeout(() => { try { b.s.stop(); } catch (e) { /* gone */ } }, 3000); bed = null; }
  const spec = { harbour: ['lowpass', 520, 0.05, 0.11, 0.035], volcano: ['lowpass', 110, 0.08, 0.05, 0.02], spore: ['bandpass', 300, 0.012, 0.07, 0.008] }[amb];
  if (!spec) return;
  const [type, f, level, rate, depth] = spec, t = ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = type === 'bandpass' ? 4 : 0.7;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.setTargetAtTime(level, t, 1.2);
  // the swell: a slow LFO on the level (the sea's breaking, the mountain's breathing)
  const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = rate; lg.gain.value = depth;
  l.connect(lg); lg.connect(g.gain); l.start(t);
  s.connect(fl); fl.connect(g); g.connect(master); s.start(t);
  bed = { s, g };
}
function ambience() {
  startBed();
  const tick = () => {
    let next = 1500;
    if (ctx && !audio.muted && document.visibilityState === 'visible') {
      const t = ctx.currentTime + 0.02;
      if (amb === 'meadow' || amb === 'marsh') {
        // crickets
        const f = 4200 + Math.random() * 1400;
        for (let i = 0; i < 3 + (Math.random() * 3 | 0); i++) tone(t + i * 0.055, 0.03, 'sine', f, f * 0.98, amb === 'marsh' ? 0.014 : 0.022);
        next = 700 + Math.random() * 2600;
        // frogs: a croak, a pulse train low in the reeds
        if (amb === 'marsh' && Math.random() < 0.55) {
          const f0 = 95 + Math.random() * 60, n = 3 + (Math.random() * 4 | 0);
          for (let i = 0; i < n; i++) { tone(t + 0.3 + i * 0.07, 0.06, 'square', f0 * 1.1, f0, 0.02); noise(t + 0.3 + i * 0.07, 0.05, 'bandpass', 700, 500, 3, 0.012); }
        }
      } else if (amb === 'spore') {
        // far chimes, glassy and slow
        const f = [1318, 1568, 1760, 2093, 2349][Math.random() * 5 | 0];
        tone(t, 2.2, 'sine', f, f * 0.995, 0.012, 0.02);
        tone(t + 0.01, 1.2, 'sine', f * 2.76, f * 2.75, 0.004, 0.02);
        next = 1800 + Math.random() * 4200;
      } else if (amb === 'volcano') {
        // crackles: a few sharp ticks of something burning
        for (let i = 0; i < 2 + (Math.random() * 4 | 0); i++) noise(t + Math.random() * 0.4, 0.02, 'highpass', 3000, 2500, 0.8, 0.02);
        next = 900 + Math.random() * 2200;
      } else if (amb === 'harbour') {
        // a gull crying: two or three falling calls
        if (Math.random() < 0.45) {
          const f = 1500 + Math.random() * 500, n = 2 + (Math.random() * 2 | 0);
          for (let i = 0; i < n; i++) { tone(t + i * 0.22, 0.18, 'sawtooth', f, f * 0.62, 0.006, 0.03); tone(t + i * 0.22, 0.18, 'sine', f, f * 0.62, 0.012, 0.03); }
        }
        next = 2500 + Math.random() * 4500;
      }
    }
    setTimeout(tick, next);
  };
  setTimeout(tick, 1500);
}
