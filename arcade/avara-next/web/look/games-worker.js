// The games Browse lists, until there is a server: real
// matches on the real simulation, played here in a worker so the menu never waits on them.
// games.js talks to it; nothing outside games.js knows it exists.
//
// The list is a function of the session's seed and the clock. There are LANES lanes; each
// runs one match after another, every match visible for 80-140 s and already 5-25 s in
// when it appears. A lane's match on the clock is (re)built and played up to the present,
// so a page that reloads finds the same matches, at the same scores. The list shows the
// first few lanes whose match is still going (3-6 of them, the count drifting every 75 s).
//
// Messages in: { t: "watch", seed, pool, lanes, on } (play these of the lanes up to the
// present every half second and post their rows; pool: the levels), { t: "drop", id, spec }
// (a row's match, ready to join). Out: { t: "rows", want, keep, lane, row | null } (a lane's
// game, null when it has ended; keep: the lanes this worker plays now), { t: "ready", id,
// hot } or { t: "fail", id }.
import { loadSim } from "../sim.js";
import { seatMatch } from "./lineup.js";

// Loaded in the background: the handler below is installed at once, so a message that
// arrives while the simulation loads (games.js sends "watch" as soon as it makes us) waits
// for it instead of being dropped.
let sim = null;
const simReady = loadSim(new URL("../sim.wasm", import.meta.url)).then((s) => { sim = s; });
const HZ = 60;
const SEATS = 8;

// ----- the schedule -----
/** A number in [0, 1) from integers: the same everywhere for the same inputs. */
function mix(...xs) {
  let h = 0x9e3779b9;
  for (const x of xs) {
    h = Math.imul(h ^ (x >>> 0), 0x85ebca6b); h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  }
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}
/** How many games the list shows at `t` (ms): 3-6, drifting every 75 s. */
const wantAt = (seed, t) => 3 + Math.floor(4 * mix(seed, Math.floor(t / 75000), 9));
/** The match lane `i` has on the clock at `t` (ms), on one of the `pool` levels. */
function laneAt(seed, pool, i, t) {
  const P = (80 + 60 * mix(seed, i, 1)) * 1000;
  const phi = P * mix(seed, i, 2);
  const j = Math.floor((t - phi) / P);
  const S = phi + j * P;
  const r = (k) => mix(seed, i, j, k);
  return {
    id: `${seed.toString(36)}.${i}.${j}`, lane: i,
    level: pool[Math.floor(r(3) * pool.length)],
    seed: 1 + Math.floor(r(4) * 2147483646),
    bots: 4 + Math.floor(r(5) * 3),
    skill: r(8) < 0.3 ? 2 : 1,
    startMs: S - (5 + 20 * r(6)) * 1000,
    until: S + P,
  };
}

// ----- matches -----
const texts = new Map();
const levelText = (id) => {
  if (!texts.has(id)) texts.set(id, fetch(new URL(`../../levels/${id}.json`, import.meta.url)).then((r) => r.text()));
  return texts.get(id);
};
/** A match seated for a hot-drop: { m, me, spec, ended }. */
async function build(spec) {
  const text = await levelText(spec.level), m = sim.start(text, BigInt(spec.seed));
  const { me } = seatMatch(m, { bots: spec.bots, skill: spec.skill, joinAt: 1, hot: true });
  return { m, me, spec, ended: false, cfg: JSON.parse(text).game ?? null };
}
const over = (m) => m.game().phase === 2 || m.mission !== "running";
const tickAt = (spec, t) => Math.max(1, Math.floor(((t - spec.startMs) / 1000) * HZ));
/** Plays `run` toward `target`, for at most `ms`; true when it got there (or the match ended). */
function advance(run, target, ms = Infinity) {
  const t0 = performance.now();
  while (run.m.tick < target && !run.ended) {
    run.m.step(Math.min(30, target - run.m.tick));
    if (over(run.m)) run.ended = true;
    if (performance.now() - t0 > ms) return false;
  }
  return true;
}

const MODE = { 1: "Hold the flag", 2: "Demolition", 3: "Deathmatch", 4: "Capture the flag" };
/**
 * A run as Browse shows it (see games.js for the row's shape): the level, the mode, the
 * seats, the time left. The clock is the match's own where it has one (deathmatch, flag);
 * Demolition's is at most the rounds still to play (this one's clock, then a full round
 * each); a level with no mode runs until its slot on the schedule ends.
 */
function rowOf(run) {
  const { m, spec } = run, g = m.game();
  let filled = 0;
  for (let s = 0; s < m.playerCount; s++) if (m.player(s).seated) filled++;
  let left;
  if (g.mode === 2) left = Math.max(0, g.phase === 0 ? g.left : 0) + Math.max(0, 2 * g.toWin - 1 - g.round) * (run.cfg?.round_time ?? 100);
  else if (g.left > 0) left = g.left;
  else left = Math.max(0, (spec.until - Date.now()) / 1000);
  return {
    id: spec.id, level: spec.level, name: m.levelName,
    mode: g.mode === 3 && g.teams ? "Team deathmatch" : MODE[g.mode] ?? "Free-for-all",
    seats: { filled, total: Math.max(SEATS, filled + 1) }, left,
    spec: { id: spec.id, level: spec.level, seed: spec.seed, bots: spec.bots, skill: spec.skill, startMs: spec.startMs, until: spec.until },
  };
}

// ----- the lanes -----
const runs = new Map(); // lane -> run
let watch = null, busy = false;
async function pump() {
  if (busy || !watch || !sim) return;
  busy = true;
  try {
    const want = wantAt(watch.seed, Date.now());
    // The lanes the list may need: the ones it shows and spares, for the rows Browse
    // passes over (a game nearly over, a level already listed).
    const keep = watch.lanes.filter((i) => i < want + 4);
    for (const i of keep) {
      const spec = laneAt(watch.seed, watch.pool, i, Date.now());
      let run = runs.get(i);
      if (run?.spec.id !== spec.id) { run?.m.drop(); run = await build(spec); runs.set(i, run); }
      // Bit by bit, so messages (a join) get in between; a join takes the run away.
      while (runs.get(i) === run && !advance(run, tickAt(spec, Date.now()), 40)) await new Promise((r) => setTimeout(r, 0));
      if (runs.get(i) !== run) continue;
      postMessage({ t: "rows", want, keep, lane: i, row: run.ended ? null : rowOf(run) });
      if (!watch) break;
    }
  } finally { busy = false; }
}
setInterval(pump, 500);

/**
 * `run` (at its present) made ready to join: a snapshot from which joining gives you the
 * page's seat (main.js expects the seat after the lineup). Tries a little later if not.
 */
async function ready(run) {
  for (let tries = 0; tries < 16; tries++) {
    const tick = run.m.tick, snap = run.m.snapshot();
    const probe = await build(run.spec);
    probe.m.restore(snap);
    const slot = probe.m.join({ peer: 1, name: "-", hull: 0 });
    const ok = slot === probe.me;
    probe.m.drop();
    if (ok) return { level: run.spec.level, seed: run.spec.seed, bots: run.spec.bots, skill: run.spec.skill, tick, snap };
    advance(run, run.m.tick + 40);
    if (run.ended) return null;
  }
  return null;
}

/** A match on the clock from `spec.startMs`, played to now; when one ends the next begins. */
async function scheduledRun(spec) {
  let s = { ...spec };
  for (let n = 0; n < 8; n++) {
    const run = await build(s);
    advance(run, tickAt(s, Date.now()));
    if (!run.ended) return run;
    s = { ...s, startMs: s.startMs + (run.m.tick / HZ) * 1000 };
    run.m.drop();
  }
  return null;
}

globalThis.onmessage = async ({ data: d }) => {
  await simReady;
  if (d.t === "watch") {
    watch = d.on ? { seed: d.seed, pool: d.pool, lanes: d.lanes } : null;
    if (watch) pump();
    return;
  }
  if (d.t === "drop") {
    // The lane's own run (taken from the lane, which builds itself another), brought to
    // now; if the lane has moved on meanwhile, the match played again here.
    const i = [...runs.keys()].find((k) => runs.get(k).spec.id === d.spec.id);
    const run = i !== undefined ? runs.get(i) : await scheduledRun(d.spec);
    if (i !== undefined) { runs.delete(i); advance(run, tickAt(run.spec, Date.now())); }
    const hot = run && !run.ended ? await ready(run) : null;
    run?.m.drop();
    postMessage(hot ? { t: "ready", id: d.id, hot } : { t: "fail", id: d.id }, hot ? [hot.snap.buffer] : []);
    return;
  }
};
