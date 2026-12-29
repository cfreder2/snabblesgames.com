// Playing with other people: the browser's side of the relay (relay/room.js).
//
// The relay passes inputs between the players in one match and never runs the game; every
// browser runs the whole simulation (rollback: crates/sim/src/rollback.rs, an_net_* in
// crates/sim-wasm). The first in a match starts it; anyone after is handed the state by a
// player who has it, then joins at a tick the relay stamps.
//
//   const net = await openNet(url, { build, level });
//   if (net.first) { ...seat yourself...; net.start(match, slot); }
//   else slot = await net.join(match, { name, hull });
//   every tick: net.tick(match, readInput)   (false while it waits for the network)
//
// Inputs go out 3 ticks to a message (20 a second), which keeps a match inside the free
// plan's request budget on Cloudflare (DESIGN.md "The relay").
//
// The relay keeps the clock: an input too late for everyone else is filled in by it (that
// player's last input again) for everyone, the late player included ({fill}), and it says
// how far it has taken our own ({ok}). Our inputs are final only that far (netHold), so a
// slow line holds up only its own player.
//
// Nothing from the relay is used without a check: a malformed message, or one for a tick
// absurdly far from ours, is left out (the relay checks everything players send, so this
// is the second line). If our checksums disagree with the others', the relay has someone
// in step hand us their state ({desync, resync}, then {handoff, resync}) and we carry on
// from it (resync).

const BATCH = 3;
// Our own input delay, in ticks: on a line too slow for everyone else, each input goes in
// for a later tick, so it reaches the relay before the relay fills that tick in. It is set
// from the round trip the relay's {ok} shows (when it heard a message of ours): half of it,
// less the relay's FILL_AFTER, and a little to spare, the longest of the last LAG_KEEP_MS.
// A fill for a tick sent at the present delay raises it too (by a third of the fill, at
// most every DELAY_UP_MS); it comes down a tick every DELAY_DOWN_MS to what the round trip
// needs. Round trips timed while our tab was hidden (its timers slowed) don't count once
// it's back, nor does a delay raised meanwhile.
const MAX_DELAY = 20;
const DELAY_DOWN_MS = 500;
const DELAY_UP_MS = 250;
const FILL_AFTER = 10; // relay/room.js
const DELAY_SPARE = 3;
const LAG_KEEP_MS = 3000;
// How far the game may guess ahead of the inputs it has, in ticks (Session `window`). It
// covers a slow line's round trip less its input delay, so the player on it keeps moving
// (others' hulls are corrected later, not frozen); a quick line never gets near it. Each
// tick of it is a saved state and, at worst, a tick re-run on a rollback.
const WINDOW = 40;
const PART = 200_000; // handoff bytes to a message (base64 is a third bigger)
// What the relay may send (relay/room.js), and how far from our own tick a tick may be.
const MAX_BATCH = 32;
const MAX_FILL = 600;
const MAX_PARTS = 64;
const MAX_LEAD = 1 << 14; // crates/sim/src/rollback.rs MAX_LEAD
const MINE_KEEP = 1200; // our own inputs kept, ticks: to put back after a resync
// A peer playing more than RACE ticks past the relay's clock (and our round trip) is racing
// ahead of everyone: not a clock to keep to (relay/room.js keeps its own pace).
const RACE = 20;
const JOIN_WAIT = 45_000; // ms for the state when joining before starting over
const RESYNC_WAIT = 20_000; // ms for the state after a desync before giving up on it
const isHex = (x) => typeof x === "string" && /^[0-9a-f]{1,16}$/.test(x);
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isPeer = (v) => int(v, 1, 0xffffffff);

const b64 = (bytes) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (v) => v.toString(16);

const isLocal = () => ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).get("relay") !== "remote";
import { RELAY } from "./config.js"; // the deployed relay: config.js, so a move is config only
export { RELAY };
/** The relay's address: this server when it's the dev server (unless ?relay=remote), else the Cloudflare Worker. */
export const relayBase = () => (isLocal() ? `${location.protocol}//${location.host}` : RELAY);
/** Where a match's socket is. */
export const relayUrl = (room) => `${relayBase().replace(/^http/, "ws")}/match/${encodeURIComponent(room)}`;

// A game's key (relay/lobby.js): the lobby gives it to whoever makes the game, the room to
// everyone who plays in it; it starts the game's next room. Kept for this tab only.
const KEY = (name) => `avaraNext.gameKey.${name}`;
const gameOf = (room) => /^([a-z0-9-]{1,24})\.\d{1,9}\.[a-z2-7]{12}$/.exec(String(room ?? ""))?.[1] ?? null;
const keyOf = (name) => { try { return name ? sessionStorage.getItem(KEY(name)) : null; } catch { return null; } };
const keepKey = (name, key) => { try { if (name && /^[0-9a-f]{32}$/.test(String(key ?? ""))) sessionStorage.setItem(KEY(name), key); } catch { /* private mode */ } };

/**
 * Asks the lobby (relay/lobby.js): GET `path`, or POST `body` to it. Quick Join asks for a
 * match on this page's build; asking for a game's room (next) sends its key if we have it,
 * and this browser's host id, and keeps the key that comes back.
 */
export async function lobby(path, body) {
  if (path === "/lobby/quick" && globalThis.avaraSimBuild && /^[0-9a-f]{16}$/.test(globalThis.avaraSimBuild)) path += `?build=${globalThis.avaraSimBuild}`;
  const next = path === "/lobby/next" && body && typeof body === "object";
  if (next) body = { ...body, key: body.key ?? keyOf(String(body.name ?? "")) ?? undefined, owner: body.owner ?? ownerId() };
  const r = await fetch(relayBase() + path, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok && r.status !== 404) throw new Error(`lobby: ${r.status}`);
  const out = await r.json();
  if (next && out?.key) keepKey(gameOf(out.room), out.key);
  return out;
}

/** The site's root (where a game's link lives): localhost:8137/, or cfreder2.github.io/avara-next/. */
export function siteBase() {
  const i = location.pathname.indexOf("/web/");
  return location.origin + (i >= 0 ? location.pathname.slice(0, i + 1) : "/");
}
/** A game's link: the site, then its name (web/link.html finds the match). */
export const gameLink = (name) => siteBase() + name;

/** This browser's id as a host, so its own name stays its own (lobby claim). */
export function ownerId() {
  try {
    let id = localStorage.getItem("avaraNext.owner");
    if (!id) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join(""); localStorage.setItem("avaraNext.owner", id); }
    return id;
  } catch { return "anon"; }
}

/** A new match id: 8 letters and digits, easy to read out. */
export function newMatchId() {
  const A = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => A[b % A.length]).join("");
}

/**
 * Connects and says hello. Resolves with the net once the relay answers:
 * { first, id, mismatch } (mismatch: { build, level } when this page can't join the match).
 */
export function openNet(url, { build, level, name, hull, team, meta = null, onLine = () => {}, onLost = () => {} }) {
  const ws = new WebSocket(url);
  const net = new Net(ws, onLine, onLost);
  // A room the lobby named (name.N.tag): its game's key, if we have it, lets us start it.
  const room = decodeURIComponent(String(url).split("/match/")[1] ?? ""), game = gameOf(room);
  let nobody = false;
  return new Promise((resolve, reject) => {
    ws.onopen = () => { net.opened = true; net.send({ t: "hello", build, level, name, hull, team, meta, clock: 1, v: 2, keys: 1, key: keyOf(game) ?? undefined }); };
    ws.onerror = () => reject(new Error("couldn't reach the relay"));
    // Closed before we're in: held for someone with the key who never came (`alone`). The
    // lobby then gives the game to whoever asks; if that's a new room, go to it.
    ws.onclose = async () => {
      if (!nobody || !game) { reject(new Error("lost the relay")); return; }
      try {
        const next = await lobby("/lobby/next", { name: game });
        if (next?.room && next.room !== room) {
          const u = new URL(location.href);
          u.searchParams.set("match", next.room);
          location.replace(u.href);
          return;
        }
      } catch { /* below */ }
      reject(new Error("nobody has started this match: try again in a moment"));
    };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === "held") onLine("waiting for someone in this game to start the match");
      if (m.t === "alone" && net.id === 0) nobody = true;
      if (m.t === "welcome" && net.id === 0) {
        net.id = m.id;
        net.first = m.first;
        if (m.key) keepKey(game, m.key);
        net.clock = m.clock === true; // the relay keeps the clock: our inputs are final once it has them
        net.v2 = m.v === 2; // the relay stamps join ticks: a host doesn't
        if (!m.first && (m.build !== build || m.level !== level)) net.mismatch = { build: m.build, level: m.level };
        ws.onmessage = (e2) => {
          // One bad message is left out; it never stops the ones after it.
          try { net.receive(JSON.parse(e2.data)); } catch (err) { console.warn("net: a message left out:", err?.message ?? err); }
        };
        ws.onclose = () => { net.closed = true; onLost("lost"); };
        resolve(net);
      }
    };
  });
}

class Net {
  constructor(ws, onLine, onLost) {
    this.ws = ws;
    this.onLine = onLine;
    this.onLost = onLost;
    this.id = 0;
    this.first = false;
    this.mismatch = null;
    this.match = null;
    this.from = Infinity; // the first tick whose input is ours (our join tick)
    this.buffer = []; // messages before the match is ours to play
    this.out = []; // inputs not sent yet
    this.outFrom = 0;
    this.sent = 0; // the newest tick whose input went out
    this.latest = new Map(); // peer -> newest tick of theirs heard (their own inputs, not fills)
    this.fillTo = new Map(); // peer -> the newest tick of theirs the relay filled in
    this.delay = 0; // ticks ahead we stamp our inputs (MAX_DELAY)
    this.delayAt = 0; // when it last changed or we were last filled in
    this.delayFrom = undefined; // the first tick stamped at the present delay (after a raise)
    this.trips = []; // [when, round trip in ticks] from the relay's {ok}s (wantDelay)
    this.flushed = []; // [last tick, when] of the messages sent lately, for timing the round trip
    this.theirDelay = new Map(); // peer -> their delay (their "dl")
    this.theirView = new Map(); // peer -> the newest tick of ours they had heard (their "a")
    this.parts = null;
    this.handoffWait = null;
    this.joinedAt = null;
    this.closed = false;
    this.waitSaid = 0;
    this.sums = []; // the checksums sent, for tests: [tick, hex]
    this.desyncs = [];
    this.resyncs = 0; // times we took the others' state after a desync
    this.resyncing = null; // { buffer, at }: waiting for the state, keeping what comes meanwhile
    this.mine = []; // [tick, input] of our own lately (MINE_KEEP), to put back after a resync
    this.ackTo = 0; // the newest tick of ours the relay has taken
    this.needs = []; // handoffs asked of us before our match was up
    this.isAway = false;
    this.v2 = false;
  }

  send(obj) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(obj)); }

  /** The first player: the match is `match`, us in `slot`, seated from the start. */
  start(match, slot, name) {
    match.setPeer(slot, this.id);
    if (name) match.setName(slot, name);
    match.netStart([slot], WINDOW);
    if (this.clock) match.netHold(this.id);
    this.match = match;
    this.from = 1;
    this.send({ t: "started" });
  }

  /** Anyone after: waits for the state (our join already in it), and plays on until seated. Resolves with our slot. */
  async join(match, { zero }) {
    this.zero = zero;
    // The state, or (after JOIN_WAIT: nobody could hand it over) start over.
    const h = await new Promise((resolve) => {
      this.handoffWait = resolve;
      this.joinTimer = setTimeout(() => { if (this.handoffWait) { this.handoffWait = null; this.onLost("alone"); } }, JOIN_WAIT);
    });
    clearTimeout(this.joinTimer);
    try { this.joinedAt = match.netJoin(h.bytes, WINDOW); } catch (e) { this.onLost("alone"); throw e; }
    if (this.clock) match.netHold(this.id);
    this.match = match;
    // Our join tick: an older relay has the host stamp it in the handoff; else the relay's {cmd, join} says.
    if (!this.v2) this.from = h.join;
    for (const m of this.buffer.splice(0)) this.receive(m);
    for (const n of this.needs.splice(0)) this.handOver(n);
    // Play on (others' inputs as they come, ours standing still from the join tick) until
    // we have our seat.
    let run = 0;
    for (;;) {
      if (this.closed) throw new Error("lost the relay");
      // Never long without a look at the socket (our seat comes by it).
      if (++run % 240 === 0) await new Promise((r) => setTimeout(r, 0));
      const s = match.slotOf(this.id);
      if (s >= 0) { this.flush(); return s; }
      // The relay's {cmd, join} follows the state: until it's here, guessing on would only
      // run us ahead of everyone (and past what the relay will take of ours).
      if (this.from === Infinity) { await new Promise((r) => setTimeout(r, 8)); continue; }
      if (!this.tick(match, () => zero)) await new Promise((r) => setTimeout(r, 8));
    }
  }

  /**
   * One tick: our input for it (once we're seated), then the simulation. Returns false if
   * it has to wait for someone's input (it then rolls in what has arrived).
   */
  tick(match, input) {
    if (this.resyncing) this.checkResync();
    const T = match.tick + 1;
    if (T >= this.from) {
      // This tick's input goes in `delay` ticks on; a delay just raised repeats it to fill the gap.
      const now = performance.now();
      const want = this.wantDelay();
      if (want > this.delay) this.setDelay(want, now);
      else if (this.delay > want && now - this.delayAt > DELAY_DOWN_MS) this.setDelay(this.delay - 1, now);
      const upto = T + this.delay;
      if (upto > this.sent) {
        const packed = input();
        for (let t = Math.max(T, this.sent + 1); t <= upto; t++) this.queue(match, t, packed);
      }
    }
    if (!match.netAdvance()) {
      match.netFlush();
      // Stuck on someone: say so now and then, so the relay can tell who has gone quiet.
      const now = performance.now();
      if (now - this.waitSaid > 500) { this.waitSaid = now; this.flush(); this.send({ t: "wait" }); }
      return false;
    }
    for (const [k, v] of match.netChecksums()) {
      this.send({ t: "sum", k, v: hex(v) });
      this.sums.push([k, hex(v)]);
      if (this.sums.length > 600) this.sums.shift();
    }
    return true;
  }

  /** Our round trip to the relay in ticks, the longest of the last LAG_KEEP_MS (undefined until it has acked us). */
  trip() {
    const now = performance.now();
    while (this.trips.length && now - this.trips[0][0] > LAG_KEEP_MS) this.trips.shift();
    return this.trips.length ? Math.max(...this.trips.map((x) => x[1])) : undefined;
  }

  /** The input delay our round trip needs (0 until the relay has acked something). */
  wantDelay() {
    const trip = this.trip();
    if (trip === undefined) return 0;
    return Math.max(0, Math.min(MAX_DELAY, Math.ceil(trip / 2) - FILL_AFTER + DELAY_SPARE));
  }

  setDelay(d, now) {
    // Ticks stamped from here on are the first at the new delay.
    if (d > this.delay) this.delayFrom = this.sent + 1;
    this.delay = d;
    this.delayAt = now;
  }

  // Our input for tick T: in our own match now, out to the others with the next batch.
  queue(match, T, packed) {
    this.firstSent ??= T;
    match.netInput(this.id, T, packed);
    this.mine.push([T, packed]);
    if (this.mine.length > MINE_KEEP + 200) this.mine.splice(0, 200);
    if (!this.out.length) this.outFrom = T;
    this.out.push(hex(packed));
    this.sent = T;
    if (this.out.length >= BATCH) this.flush();
  }

  /** The hull we come back in: stamped past our own inputs, in our match now, the others' soon. */
  hull(match, hull) {
    this.flush();
    // A relay keeping the clock stamps it past our last tick and sends it back to us too.
    if (this.clock) { this.send({ t: "hull", hull }); return; }
    const tick = Math.max(this.sent, match.tick) + 2;
    match.netCommand(tick, { hull: { peer: this.id, hull } });
    this.send({ t: "hull", tick, hull });
  }

  /**
   * Our tab is hidden or covered (or back): the relay then fills us in standing still rather
   * than dropping us while the browser slows our timers. The page keeps playing meanwhile
   * (heartbeat), so this is only the slack for when it can't.
   */
  away(on) {
    if (this.isAway === !!on) return;
    this.isAway = !!on;
    if (on) this.delayBeforeAway = this.delay;
    else {
      this.trips = [];
      if (this.delay > (this.delayBeforeAway ?? 0)) this.setDelay(this.delayBeforeAway ?? 0, performance.now());
    }
    this.flush();
    this.send({ t: "away", on: this.isAway });
  }

  flush() {
    if (!this.out.length) return;
    const a = {};
    for (const [p, t] of this.latest) a[p] = t;
    this.send({ t: "in", s: this.outFrom, d: this.out, a, dl: this.delay });
    const now = performance.now();
    this.flushed.push([this.sent, now]);
    while (now - this.flushed[0][1] > 2 * LAG_KEEP_MS) this.flushed.shift();
    this.out = [];
  }

  /**
   * How fast to run, as a multiple of real time: faster while behind the others, a little
   * slower while ahead of them (each side measures the other's lead; half the difference is
   * how far apart the two clocks are).
   */
  rate(tick) {
    const now = performance.now();
    const trip = this.trip();
    // The relay's clock, as it is now (a relay before it says nothing). Behind it, we'd be
    // filled in: catch up. A peer far past it is racing ahead: not a clock to keep to.
    const rc = this.relayAt === undefined ? undefined : this.relayNow + (now - this.relayAt) * 60 / 1000;
    if (rc !== undefined && rc - tick > 4) return 1 + Math.min(3, (rc - tick - 3) / 20);
    const far = rc === undefined ? Infinity : rc + (trip ?? 0) + RACE;
    if (!this.latest.size) return 1;
    // While the relay fills our ticks in, nobody hears ours, so what they say they have of
    // ours is stale: then their clock is what we heard of it plus half our round trip.
    const unheard = now - (this.filledAt ?? -Infinity) < 1000;
    let ahead = -Infinity, behind = Infinity;
    for (const [p, heard] of this.latest) {
      // Someone the relay is filling in for is behind on their own line: not a clock to keep to.
      if ((this.fillTo.get(p) ?? -1) >= heard) continue;
      if (heard - (this.theirDelay.get(p) ?? 0) > far) continue;
      // Ticks as played, not as stamped: each side's input delay taken off.
      const t = heard - (this.theirDelay.get(p) ?? 0);
      const mine = tick - t;
      const seen = this.theirView.get(p);
      const view = seen === undefined || unheard ? undefined : seen - this.delay;
      const skew = view === undefined ? mine - (trip === undefined ? 4 : Math.ceil(trip / 2)) : (mine - (t - view)) / 2;
      ahead = Math.max(ahead, skew);
      behind = Math.min(behind, -skew);
    }
    if (ahead === -Infinity) return 1;
    if (ahead > 2) return 1 - Math.min(0.25, (ahead - 1) / 40);
    if (behind > 2) return 1 + Math.min(3, (behind - 1) / 20);
    return 1;
  }

  receive(m) {
    const match = this.match;
    switch (m.t) {
      case "handoff": {
        if (m.resync) { this.restore(m); break; }
        if (!this.handoffWait) break;
        const data = this.gather(m);
        if (data === null) break;
        if (!this.v2 && !Number.isInteger(m.join)) break;
        const done = this.handoffWait;
        this.handoffWait = null;
        done({ bytes: unb64(data), join: m.join });
        break;
      }
      case "ok": // the relay has our inputs up to k, and its clock is at n
        if (!int(m.k, 0, this.sent + MAX_LEAD)) break;
        if (int(m.n, 0, this.sent + MAX_LEAD)) { this.relayNow = m.n; this.relayAt = performance.now(); }
        this.ackTo = Math.max(this.ackTo, m.k);
        if (match) match.netAck(this.id, m.k);
        // How long ago we sent the newest it has heard (h; a relay before it says only k):
        // our round trip, in ticks of real time (not of play, which runs fast or slow).
        {
          const h = m.h ?? m.k, now = performance.now();
          const sent = this.flushed.find(([t]) => t === h);
          if (sent) this.trips.push([now, (now - sent[1]) * 60 / 1000]);
        }
        break;
      case "fill":
      case "in":
      case "cmd":
        if (!match) { if (this.buffer.length < 100_000) this.buffer.push(m); break; }
        if (!this.feed(m)) { console.warn("net: a malformed", m.t, "left out"); break; }
        // Waiting for the others' state after a desync: it comes from before this, so this goes in again after it.
        if (this.resyncing) this.resyncing.buffer.push(m);
        if (m.t === "fill") {
          const to = m.s + m.n - 1;
          this.fillTo.set(m.p, Math.max(this.fillTo.get(m.p) ?? 0, to));
          if (m.p === this.id) {
            match.netAck(this.id, to);
            this.ackTo = Math.max(this.ackTo, to);
            this.filled = (this.filled ?? 0) + m.n;
            this.filledAt = performance.now();
            // Our line is too slow for the others even at this delay: stamp our inputs
            // further ahead, by about a third of how late we were, at most every
            // DELAY_UP_MS (a burst of fills is one). Fills of ticks sent before the delay
            // was last raised (or before our first input, while joining) say nothing of it.
            const now = performance.now();
            if (to >= (this.delayFrom ?? this.firstSent ?? Infinity)) {
              if (now - (this.raisedAt ?? 0) > DELAY_UP_MS) { this.setDelay(Math.min(MAX_DELAY, this.delay + Math.max(1, Math.ceil(m.n / 3))), now); this.raisedAt = now; }
              this.delayAt = now;
            }
          }
          break;
        }
        if (m.t === "in") {
          this.latest.set(m.p, Math.max(this.latest.get(m.p) ?? 0, m.s + m.d.length - 1));
          // What they say they have heard of ours: never more than we have sent.
          const seen = m.a && typeof m.a === "object" ? m.a[this.id] : undefined;
          if (int(seen, 0, this.sent)) this.theirView.set(m.p, seen);
          if (int(m.dl, 0, 60)) this.theirDelay.set(m.p, m.dl);
        } else if (m.join) {
          if (m.join.peer === this.id) {
            if (this.clock) match.netHold(this.id);
            // Ours. Any ticks from it already played (on a guess) we stood still for.
            this.from = m.tick;
            for (let t = m.tick; t <= match.tick; t++) this.queue(match, t, this.zero);
          }
          else this.latest.set(m.join.peer, m.tick - 1);
        } else if (m.leave) {
          this.latest.delete(m.leave.peer);
          this.fillTo.delete(m.leave.peer);
          this.theirDelay.delete(m.leave.peer);
          this.theirView.delete(m.leave.peer);
        }
        break;
      case "need":
        if (!isPeer(m.to)) break;
        this.handOver({ to: m.to, name: String(m.name ?? "").slice(0, 24), hull: int(m.hull, 0, 255) ? m.hull : 255, team: int(m.team, 1, 8) ? m.team : undefined, resync: !!m.resync });
        break;
      case "desync":
        this.desyncs.push(m.k);
        this.onLine(m.resync ? "out of step with the others: taking their state" : `out of step with the others at tick ${m.k}`);
        // Everything the relay sends from here on, whoever hands us their state has after it.
        if (m.resync && match) this.resyncing = { buffer: [], at: performance.now() };
        break;
      case "dropped": this.onLost("dropped"); break;
      case "alone": this.onLost("alone"); break;
    }
  }

  // A fill, inputs or a command from the relay, into the match if it's well formed. Returns whether it was.
  feed(m) {
    const match = this.match, lim = match.tick + MAX_LEAD;
    if (m.t === "fill") {
      if (!isPeer(m.p) || !int(m.s, 1, lim) || !int(m.n, 1, MAX_FILL) || m.s + m.n - 1 > lim || !isHex(m.d)) return false;
      // Too late for the others: the relay's input stands for everyone, ours too.
      const input = BigInt("0x" + m.d), to = m.s + m.n - 1;
      for (let t = m.s; t <= to; t++) match.netFill(m.p, t, input);
      return true;
    }
    if (m.t === "in") {
      if (!isPeer(m.p) || !Array.isArray(m.d) || m.d.length < 1 || m.d.length > MAX_BATCH || !int(m.s, 1, lim) || m.s + m.d.length - 1 > lim || !m.d.every(isHex)) return false;
      for (let i = 0; i < m.d.length; i++) match.netInput(m.p, m.s + i, BigInt("0x" + m.d[i]));
      return true;
    }
    if (!int(m.tick, 1, lim)) return false;
    if (m.join) {
      if (!isPeer(m.join.peer)) return false;
      match.netCommand(m.tick, { join: { peer: m.join.peer, name: String(m.join.name ?? "").slice(0, 24), hull: int(m.join.hull, 0, 255) ? m.join.hull : 255, team: int(m.join.team, 1, 8) ? m.join.team : undefined } });
    } else if (m.hull) {
      if (!isPeer(m.hull.peer) || !int(m.hull.hull, 0, 2)) return false;
      match.netCommand(m.tick, { hull: { peer: m.hull.peer, hull: m.hull.hull } });
    } else if (m.leave) {
      if (!isPeer(m.leave.peer)) return false;
      match.netCommand(m.tick, { leave: m.leave.peer });
    } else return false;
    return true;
  }

  // One part of a handoff; the whole (base64) once every part is in, else null.
  gather(m) {
    if (!int(m.of, 1, MAX_PARTS) || !int(m.part, 0, m.of - 1) || typeof m.data !== "string" || !Number.isInteger(m.tick)) return null;
    if (m.of === 1) return m.data;
    const key = `${m.tick}:${!!m.resync}`;
    if (!this.parts || this.parts.key !== key || this.parts.of !== m.of) this.parts = { key, of: m.of, got: [] };
    this.parts.got[m.part] = m.data;
    if (this.parts.got.filter((x) => typeof x === "string").length < m.of) return null;
    const data = this.parts.got.join("");
    this.parts = null;
    return data;
  }

  // After a desync: carry on from the state someone in step handed us, then put back what
  // has come since (it was sent after their state) and our own inputs past it.
  restore(m) {
    const r = this.resyncing, match = this.match;
    if (!r || !match) return;
    const data = this.gather(m);
    if (data === null) return;
    this.resyncing = null;
    let c;
    try { c = match.netJoin(unb64(data), WINDOW); } catch (e) { this.onLine("couldn't take the others' state"); console.warn("net:", e?.message ?? e); return; }
    if (this.clock) { match.netHold(this.id); match.netAck(this.id, this.ackTo); }
    for (const [t, v] of this.mine) if (t > c) match.netInput(this.id, t, v);
    for (const b of r.buffer) this.feed(b);
    this.resyncs++;
    this.onLine("back in step with the others");
  }

  // Someone needs the match: a newcomer, or (resync) a player out of step. We send the state
  // after our newest settled tick (in parts if it's big). The relay stamps a newcomer's join
  // tick past anything anyone has settled and tells everyone (an older relay: we stamp it J,
  // past every input we have sent, and put it in our own match and the state ourselves).
  handOver(n, tries = 0) {
    const match = this.match;
    if (this.closed) return;
    if (!match) { if (this.needs.length < 32) this.needs.push(n); return; }
    // Not yet (a rollback is due first): soon. If it never can, the relay asks someone else.
    if (!match.netHandoff()) { if (tries < 100) setTimeout(() => this.handOver(n, tries + 1), 30); return; }
    this.flush();
    let J;
    if (!this.v2 && !n.resync) {
      // Past our own ticks the relay filled in too: everyone may have those as final.
      J = Math.max(this.sent, match.tick, this.fillTo.get(this.id) ?? 0) + 2;
      match.netCommand(J, { join: { peer: n.to, name: n.name, hull: n.hull, team: n.team } });
    }
    const h = match.netHandoff();
    if (!h) return;
    const data = b64(h.bytes);
    const of = Math.max(1, Math.ceil(data.length / PART));
    for (let part = 0; part < of; part++) {
      this.send({ t: "handoff", to: n.to, tick: h.tick, part, of, data: data.slice(part * PART, (part + 1) * PART), join: part === of - 1 ? J : undefined, resync: n.resync || undefined });
    }
  }

  /** Waiting for the others' state after a desync for too long: carry on as we are (the relay asks again at the next checkpoint). */
  checkResync() {
    if (this.resyncing && performance.now() - this.resyncing.at > RESYNC_WAIT) this.resyncing = null;
  }

  /** For the lobby: the match's time left (s, or null without a clock) and whether it's over. */
  status(left, done) {
    const now = performance.now();
    if (done === this.statusDone && now - this.statusAt < 20_000) return;
    this.statusDone = done; this.statusAt = now;
    this.send({ t: "status", left, done });
  }

  close() { this.closed = true; this.ws.onclose = null; this.ws.close(); }
}

/**
 * Calls `fn` about every `ms`, even in a hidden or covered tab: a Worker's timer (web/heartbeat.js)
 * isn't slowed there as the page's own timers and drawing are. Returns a function that stops it.
 */
export function heartbeat(fn, ms = 16) {
  try {
    const w = new Worker(new URL("./heartbeat.js", import.meta.url));
    w.onmessage = () => fn();
    w.postMessage(ms);
    return () => w.terminate();
  } catch {
    const i = setInterval(fn, ms);
    return () => clearInterval(i);
  }
}
