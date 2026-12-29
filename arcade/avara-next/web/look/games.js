// Browse's games, for the menu (menu.js).
//
// Browse asks a games provider: (onRows) => stop. It calls onRows(rows) whenever the list
// changes (at least each second while it is watched) and returns a function that stops
// it; provider.join(row) is a promise of a match for main.js (or a rejection when the game
// has gone). A row is one game in progress, and all Browse shows of it:
//   { id, level (levels/<level>.json), name (the level's), mode ("Deathmatch", "Hold the
//     flag", ...), seats: { filled, total } (always at least one open), left (seconds of
//     the match still to play), spec (what join needs; the provider's own) }
// No names, no scores and no count of everyone playing: a game, its mode, its seats, its
// time.
// A server fills the same rows from its list. Until there is one, localGames plays real
// matches in a worker (games-worker.js) on a schedule made from the session's seed and the
// clock, so the list is the same after a reload and always has 3-6 games in it.
// (Friends, set aside for now, are in friends.js.)

import { LEVELS } from "./catalog.js";

/** The levels games are played on: the ones the site ships (catalog.js). */
const POOL = LEVELS;
const HOT = "avaraNext.hotdrop";

/** This browser session's seed: the list is the same until the tab closes. */
function sessionSeed() {
  try {
    let s = Number(sessionStorage.getItem("avaraNext.browseSeed"));
    if (!s) { s = 1 + Math.floor(Math.random() * 2147483646); sessionStorage.setItem("avaraNext.browseSeed", String(s)); }
    return s;
  } catch { return 12345; }
}

// ----- the hot-drop: the match as it stood, for the page that joins it -----
const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
/** Keeps a match ready to join (from the worker) and says how to load it (main.js matchUrl). */
function handOver(hot) {
  try { sessionStorage.setItem(HOT, JSON.stringify({ ...hot, snap: b64(hot.snap) })); } catch { /* the page plays it up to then itself */ }
  return { level: hot.level, seed: hot.seed, bots: hot.bots, skill: hot.skill, joinAt: ((hot.tick + 1) / 60).toFixed(4) };
}
/**
 * For main.js: the snapshot Browse left for this hot-drop (the level, seed,
 * bots and skill as the page has them; the match one tick before `joinTick`), or null.
 */
export function hotSnapshot({ level, seed, bots, skill }, joinTick) {
  try {
    const h = JSON.parse(sessionStorage.getItem(HOT) ?? "null");
    if (!h || h.level !== level || String(h.seed) !== String(seed) || h.bots !== bots || h.skill !== skill || h.tick + 1 !== joinTick) return null;
    return Uint8Array.from(atob(h.snap), (c) => c.charCodeAt(0));
  } catch { return null; }
}

// ----- the worker(s) -----
let workers = null, asks = 0;
const waiting = new Map(); // request id -> { resolve, reject }
function pool() {
  if (workers) return workers;
  const n = Math.max(1, Math.min(2, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
  workers = Array.from({ length: n }, (_, k) => {
    const w = new Worker(new URL("./games-worker.js", import.meta.url), { type: "module" });
    w.lanes = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => i % n === k);
    w.onmessage = ({ data: d }) => {
      if (d.t === "rows") {
        latest.want = d.want;
        for (const i of w.lanes) if (!d.keep.includes(i)) latest.lanes.delete(i);
        latest.lanes.set(d.lane, d.row);
        tell();
      }
      const p = waiting.get(d.id);
      if (!p) return;
      waiting.delete(d.id);
      if (d.t === "ready") p.resolve(d); else p.reject(new Error("gone"));
    };
    return w;
  });
  return workers;
}
const ask = (w, msg) => new Promise((resolve, reject) => { const id = ++asks; waiting.set(id, { resolve, reject }); w.postMessage({ ...msg, id }); });

const latest = { want: 3, lanes: new Map() };
const watchers = new Set();
// A game about to end isn't worth joining, and the same level twice reads like a glitch.
const MIN_LEFT = 40;
const shown = () => {
  const seen = new Set();
  return [...latest.lanes.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1])
    .filter((r) => r && r.left >= MIN_LEFT && !seen.has(r.level) && seen.add(r.level))
    .slice(0, latest.want);
};
const tell = () => { const rows = shown(); for (const f of watchers) f(rows); };
let warmed = 0;
function setWatching(on) {
  const seed = sessionSeed();
  for (const w of pool()) w.postMessage({ t: "watch", seed, pool: POOL, lanes: w.lanes, on });
}

/**
 * Browse's provider until there is a server: real matches played in a worker. warm()
 * gets the list ready before Browse opens (a few seconds of play, then it waits).
 */
export function localGames() {
  const provider = (onRows) => {
    watchers.add(onRows);
    if (watchers.size === 1) { clearTimeout(warmed); setWatching(true); }
    if (latest.lanes.size) onRows(shown());
    return () => { watchers.delete(onRows); if (!watchers.size) setWatching(false); };
  };
  provider.join = async (row) => handOver((await ask(pool()[0], { t: "drop", spec: row.spec })).hot);
  provider.warm = () => {
    if (watchers.size) return;
    setWatching(true);
    clearTimeout(warmed);
    warmed = setTimeout(() => { if (!watchers.size) setWatching(false); }, 8000);
  };
  return provider;
}
