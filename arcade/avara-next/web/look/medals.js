// A mission's medal time: a level may give "medals": [gold, silver, bronze] in seconds
// (docs/LEVELS.md), and the mission-complete card shows the finish time against them and
// the best time this browser has made on the level. Nothing more: no points, no unlocks.
// Pure but for the storage passed in; tested in web/test/medals.test.mjs.

export const BEST_PREFIX = "avaraNext.best.";
export const MEDALS = ["gold", "silver", "bronze"];

/** A level's medal times, or null if it has none (or they aren't three rising times). */
export function medalTimes(level) {
  const m = level?.medals;
  if (!Array.isArray(m) || m.length !== 3 || !m.every((t) => typeof t === "number" && Number.isFinite(t) && t > 0)) return null;
  return m[0] < m[1] && m[1] < m[2] ? m : null;
}

/** A time as the card shows it, in whole tenths rounded down, so what's shown is what's judged. */
const shown = (seconds) => Math.floor(Math.max(0, seconds) * 10 + 1e-6) / 10;

/** The medal a time earns: "gold", "silver", "bronze" or null. */
export function medalFor(seconds, times) {
  if (!times) return null;
  const i = times.findIndex((t) => shown(seconds) <= t);
  return i < 0 ? null : MEDALS[i];
}

/** 83.25 s as "1:23.2" (whole tenths; the rest is cut off, as a stopwatch does). */
export function formatTime(seconds) {
  const tenths = Math.floor(Math.max(0, seconds) * 10 + 1e-6);
  const m = Math.floor(tenths / 600), s = Math.floor((tenths % 600) / 10), t = tenths % 10;
  return `${m}:${String(s).padStart(2, "0")}.${t}`;
}

/** The best time kept for a level (seconds), or null. */
export function bestTime(id, storage = globalThis.localStorage) {
  try {
    const v = Number(storage?.getItem(BEST_PREFIX + id));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch { return null; }
}

/** Keeps a finish time if it beats the best; returns the best before it (or null). */
export function recordTime(id, seconds, storage = globalThis.localStorage) {
  const before = bestTime(id, storage);
  if (before === null || seconds < before) {
    try { storage?.setItem(BEST_PREFIX + id, String(Math.round(seconds * 1000) / 1000)); } catch { /* private mode */ }
  }
  return before;
}

/**
 * What the card shows for a finish: { time, medal, targets: [{ medal, time, got }], best,
 * newBest } (times as text). `before`: the best before this run (recordTime's answer).
 */
export function medalView(seconds, times, before) {
  const medal = medalFor(seconds, times);
  const newBest = before === null || seconds < before;
  return {
    time: formatTime(seconds),
    medal,
    targets: times.map((t, i) => ({ medal: MEDALS[i], time: formatTime(t), got: shown(seconds) <= t })),
    best: formatTime(newBest ? seconds : before),
    newBest,
  };
}
