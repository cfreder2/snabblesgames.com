// Proximity voice chat: the microphone, the mix (Web Audio, HRTF panning), and a mesh of
// audio-only WebRTC connections. The rules live in voice-mix.js; positions come from the
// simulation (Match.voice), which every client has, so nothing about positions crosses
// the network: only audio, and a word saying which channel each speaker is on.
//
// Signalling is any object with send(msg) and an onmessage hook (see connectRoom): the dev
// server's /room/<name> WebSocket today, the match relay later. Peers are named by an id;
// slotOf(id) says which player slot speaks for them.

import { CH, hear, worthSending, toAudio, facing } from "./voice-mix.js";

const SEND_HOLD_MS = 1500; // keep sending this long after a peer drops out of range
const OPEN_MIC_LEVEL = 0.02; // open mic opens above this RMS...
const OPEN_MIC_HOLD_MS = 400; // ...and stays open this long after
const MAX_BITRATE = 32000;

export class Voice {
  /**
   * opts.slotOf(id) -> slot for a remote id (or -1 for unknown); opts.iceServers.
   * The page calls start() from a click (browsers need a gesture for the mic and audio),
   * then update(view) every frame, and setKeys(near, radio) from its keyboard.
   */
  constructor({ slotOf, iceServers = [] } = {}) {
    this.slotOf = slotOf ?? ((id) => Number(id));
    this.iceServers = iceServers;
    this.on = false;
    this.mode = "push"; // "push" (hold V) or "open" (voice opens it)
    this.keys = { near: false, radio: false };
    this.talking = CH.NONE;
    this.level = 0;
    this.deafened = false;
    this.voices = new Map(); // id -> remote voice (audio graph + talk state + mute)
    this.peers = new Map(); // id -> RTCPeerConnection bundle
    this.openUntil = 0;
    this.signal = null;
    this.id = null;
  }

  async start({ tone = false } = {}) {
    if (this.on) return;
    const ctx = (this.ctx = new AudioContext());
    await ctx.resume();
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    let src;
    if (tone) {
      // No microphone: a wobbling buzz stands in for a voice.
      const o = ctx.createOscillator(), lfo = ctx.createOscillator(), depth = ctx.createGain();
      o.type = "sawtooth"; o.frequency.value = 160; lfo.frequency.value = 3; depth.gain.value = 40;
      lfo.connect(depth).connect(o.frequency); o.start(); lfo.start();
      src = ctx.createGain(); src.gain.value = 0.25; o.connect(src);
    } else {
      this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      src = ctx.createMediaStreamSource(this.mic);
    }
    this.meter = ctx.createAnalyser();
    this.meter.fftSize = 512;
    this.gate = ctx.createGain();
    this.gate.gain.value = 0;
    const out = ctx.createMediaStreamDestination();
    src.connect(this.meter);
    src.connect(this.gate).connect(out);
    this.outStream = out.stream;
    this.track = out.stream.getAudioTracks()[0];
    this.buf = new Float32Array(this.meter.fftSize);
    this.on = true;
  }

  /** Joins a signalling room: { send(msg), onmessage }; see connectRoom. */
  join(signal) {
    this.signal = signal;
    this.id = signal.id;
    signal.onmessage = (m) => this.#onSignal(m);
    signal.send({ t: "hello" });
  }

  setKeys(near, radio) { this.keys = { near, radio }; }

  /** Hears your own voice as if `slot` said it: walk around and listen. */
  loopback(slot) {
    if (!this.on) return;
    const v = this.#voice("loop", this.outStream);
    v.slot = slot;
    v.loop = true;
  }

  mute(id, yes) { const v = this.voices.get(id); if (v) v.muted = yes; }

  /**
   * view: { me: {slot, team, state, x, y, z, yaw}, players: [{team, state, x, y, z, clear}] }
   * from Match.voice(); called every frame.
   */
  update(view) {
    if (!this.on) return;
    const now = performance.now();
    // What am I saying, and on which channel?
    this.meter.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (const s of this.buf) sum += s * s;
    this.level = Math.sqrt(sum / this.buf.length);
    if (this.mode === "open" && this.level > OPEN_MIC_LEVEL) this.openUntil = now + OPEN_MIC_HOLD_MS;
    const near = this.keys.near || (this.mode === "open" && now < this.openUntil);
    const ch = this.keys.radio ? CH.RADIO : near ? CH.NEAR : CH.NONE;
    if (ch !== this.talking) {
      this.talking = ch;
      this.signal?.send({ t: "talk", ch });
    }
    this.gate.gain.setTargetAtTime(ch ? 1 : 0, this.ctx.currentTime, 0.015);

    // Where my ears are.
    const L = this.ctx.listener, [ex, ey, ez] = toAudio(view.me.x, view.me.y, view.me.z), [fx, fy, fz] = facing(view.me.yaw);
    if (L.positionX) {
      L.positionX.value = ex; L.positionY.value = ey; L.positionZ.value = ez;
      L.forwardX.value = fx; L.forwardY.value = fy; L.forwardZ.value = fz;
      L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    } else {
      L.setPosition(ex, ey, ez); L.setOrientation(fx, fy, fz, 0, 1, 0);
    }

    // Each voice: how loud, how muffled, from where, radio or air.
    const t = this.ctx.currentTime;
    for (const [id, v] of this.voices) {
      const slot = v.loop ? v.slot : this.slotOf(id);
      const p = view.players[slot];
      const talk = v.loop ? this.talking : v.talk;
      const h = p && !v.muted && !this.deafened ? hear(view.me, { ...p, slot }, talk) : null;
      v.heard = h;
      v.near.gain.setTargetAtTime(h && h.spatial ? h.gain : 0, t, 0.05);
      v.radio.gain.setTargetAtTime(h && h.radio ? h.gain : 0, t, 0.02);
      v.flat.gain.setTargetAtTime(h && !h.spatial && !h.radio ? h.gain : 0, t, 0.05);
      if (h && h.spatial) {
        v.air.frequency.setTargetAtTime(h.lowpass, t, 0.08);
        const [px, py, pz] = toAudio(p.x, p.y, p.z);
        if (v.pan.positionX) { v.pan.positionX.value = px; v.pan.positionY.value = py; v.pan.positionZ.value = pz; }
        else v.pan.setPosition(px, py, pz);
      }
    }

    // Send to a peer only while they could hear me (or soon might).
    const meSpeaking = { ...view.me, clear: true };
    for (const [id, peer] of this.peers) {
      const slot = this.slotOf(id), p = view.players[slot];
      const want = p && ch !== CH.NONE && worthSending({ ...p, slot }, meSpeaking, ch);
      if (want) peer.sendUntil = now + SEND_HOLD_MS;
      const sending = now < peer.sendUntil;
      if (sending !== peer.sending && peer.sender) {
        peer.sending = sending;
        peer.sender.replaceTrack(sending ? this.track : null).catch(() => {});
      }
    }
  }

  /** For the HUD and the checks. */
  stats() {
    const peers = [...this.peers].map(([id, p]) => ({ id, slot: this.slotOf(id), state: p.pc.connectionState, sending: p.sending }));
    const voices = [...this.voices].map(([id, v]) => ({ id, slot: v.loop ? v.slot : this.slotOf(id), talk: v.loop ? this.talking : v.talk, heard: v.heard, muted: v.muted, level: v.levelNow() }));
    return { on: this.on, id: this.id, talking: this.talking, level: this.level, mode: this.mode, peers, voices };
  }

  /** Which slots are talking right now, and on what, for drawing rings. */
  speaking() {
    const out = [];
    for (const [id, v] of this.voices) {
      const talk = v.loop ? this.talking : v.talk;
      if (talk && v.heard) out.push({ slot: v.loop ? v.slot : this.slotOf(id), ch: talk });
    }
    return out;
  }

  stop() {
    this.signal?.send({ t: "bye" });
    this.signal?.close?.();
    for (const p of this.peers.values()) p.pc.close();
    this.peers.clear();
    this.voices.clear();
    this.mic?.getTracks().forEach((t) => t.stop());
    this.ctx?.close();
    this.on = false;
  }

  // ----- inside -----

  #voice(id, stream) {
    this.voices.get(id)?.drop();
    const ctx = this.ctx;
    // Chrome only lets a remote WebRTC stream into Web Audio while a media element plays it.
    const el = new Audio();
    el.srcObject = stream;
    el.muted = true;
    el.play().catch(() => {});
    const src = ctx.createMediaStreamSource(stream);
    const meter = ctx.createAnalyser();
    meter.fftSize = 256;
    src.connect(meter);
    // In the air: muffled by distance and walls, placed in 3D.
    const air = ctx.createBiquadFilter();
    air.type = "lowpass";
    const pan = new PannerNode(ctx, { panningModel: "HRTF", distanceModel: "linear", rolloffFactor: 0, refDistance: 1, maxDistance: 10000 });
    const near = ctx.createGain(); near.gain.value = 0;
    src.connect(air).connect(pan).connect(near).connect(this.master);
    // On the radio: narrow band, a little grit.
    const hp = new BiquadFilterNode(ctx, { type: "highpass", frequency: 320 });
    const lp = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 3200 });
    const grit = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = (i / 255) * 2 - 1; curve[i] = Math.tanh(2.5 * x) / Math.tanh(2.5); }
    grit.curve = curve;
    const radio = ctx.createGain(); radio.gain.value = 0;
    src.connect(hp).connect(lp).connect(grit).connect(radio).connect(this.master);
    // Flat: the dead and the watchers among themselves.
    const flat = ctx.createGain(); flat.gain.value = 0;
    src.connect(flat).connect(this.master);
    const buf = new Float32Array(meter.fftSize);
    const v = {
      talk: this.pendingTalk?.get(id) ?? CH.NONE, muted: false, heard: null, air, pan, near, radio, flat,
      levelNow() { meter.getFloatTimeDomainData(buf); let s = 0; for (const x of buf) s += x * x; return Math.sqrt(s / buf.length); },
      drop() { for (const n of [src, air, pan, near, hp, lp, grit, radio, flat, meter]) n.disconnect(); el.srcObject = null; },
    };
    this.voices.set(id, v);
    return v;
  }

  /** The caller adds the one audio line; the answerer takes it over (see "offer"). */
  #peer(id, caller) {
    let peer = this.peers.get(id);
    if (peer) return peer;
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    peer = { pc, sender: null, sending: true, sendUntil: 0 };
    this.peers.set(id, peer);
    if (caller) peer.sender = pc.addTransceiver(this.track, { direction: "sendrecv", streams: [this.outStream] }).sender;
    pc.onicecandidate = (e) => e.candidate && this.signal.send({ t: "ice", to: id, c: e.candidate });
    pc.ontrack = (e) => this.#voice(id, e.streams[0] ?? new MediaStream([e.track]));
    pc.onconnectionstatechange = async () => {
      if (pc.connectionState === "connected") {
        const params = peer.sender.getParameters();
        if (!params.encodings?.length) params.encodings = [{}];
        params.encodings[0].maxBitrate = MAX_BITRATE;
        await peer.sender.setParameters(params).catch(() => {});
      }
      if (pc.connectionState === "failed" || pc.connectionState === "closed") this.#forget(id);
    };
    return peer;
  }

  #forget(id) {
    this.peers.get(id)?.pc.close();
    this.peers.delete(id);
    this.voices.get(id)?.drop();
    this.voices.delete(id);
  }

  async #onSignal(m) {
    if (!this.on || m.from === this.id) return;
    const id = m.from;
    switch (m.t) {
      case "hello": // someone new: tell them we're here; the lower id calls
        this.signal.send({ t: "here", to: id, ch: this.talking });
      // falls through
      case "here":
        if (this.id < id && !this.peers.has(id)) {
          const { pc } = this.#peer(id, true);
          await pc.setLocalDescription(await pc.createOffer());
          this.signal.send({ t: "offer", to: id, sdp: pc.localDescription });
        }
        if (m.ch !== undefined) this.#talk(id, m.ch);
        break;
      case "offer": {
        const peer = this.#peer(id, false);
        const { pc } = peer;
        await pc.setRemoteDescription(m.sdp);
        const tr = pc.getTransceivers()[0];
        tr.direction = "sendrecv";
        await tr.sender.replaceTrack(this.track);
        tr.sender.setStreams?.(this.outStream);
        peer.sender = tr.sender;
        await pc.setLocalDescription(await pc.createAnswer());
        this.signal.send({ t: "answer", to: id, sdp: pc.localDescription });
        break;
      }
      case "answer":
        await this.peers.get(id)?.pc.setRemoteDescription(m.sdp);
        break;
      case "ice":
        await this.peers.get(id)?.pc.addIceCandidate(m.c).catch(() => {});
        break;
      case "talk":
        this.#talk(id, m.ch);
        break;
      case "bye":
        this.#forget(id);
        break;
    }
  }

  #talk(id, ch) {
    // A word can beat the audio here: keep it for when the voice arrives.
    (this.pendingTalk ??= new Map()).set(id, ch);
    const v = this.voices.get(id);
    if (v) v.talk = ch;
  }
}

/**
 * A signalling room over WebSocket: the dev server's /room/<name> (tools/serve.mjs). The
 * server gives each socket an id and relays JSON; a message with `to` goes to that id only.
 */
export function connectRoom(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const room = { id: null, onmessage: null, send: (m) => ws.readyState === 1 && ws.send(JSON.stringify(m)), close: () => ws.close() };
    ws.onerror = reject;
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === "you") { room.id = m.id; resolve(room); return; }
      room.onmessage?.(m);
    };
  });
}
