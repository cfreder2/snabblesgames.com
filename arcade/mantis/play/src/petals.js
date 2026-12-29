/*
 * The petals: one hidden in each world past the temple (a secret with id 'petal'), kept on
 * this device once found, so the Garden can know how many you carry. All fourteen open the
 * true ending (src/worlds/garden.js).
 *
 *   petalsFound()      -> a Set of world ids whose petal has been found
 *   markPetal(id)      -> keep it; returns true the first time
 *   PETAL_WORLDS       -> the fourteen ids, in order (worlds/index.js WORLD_IDS)
 *
 * The Garden's own petal is given, not found: it counts like the rest.
 * `?petals=all` (or `?petals=none`) sets the store for testing.
 */
import { WORLD_IDS } from './worlds/index.js';

const KEY = 'mantis.petals';
export const PETAL_WORLDS = WORLD_IDS;

function read() {
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return new Set(Array.isArray(a) ? a.filter(id => PETAL_WORLDS.includes(id)) : []); }
  catch (e) { return new Set(); }
}
function write(s) { try { localStorage.setItem(KEY, JSON.stringify([...s])); } catch (e) { /* not kept */ } }

try {
  const q = new URLSearchParams(location.search).get('petals');
  if (q === 'all') write(new Set(PETAL_WORLDS)); else if (q === 'none') write(new Set());
} catch (e) { /* no location */ }

export function petalsFound() { return read(); }
export function markPetal(id) {
  if (!PETAL_WORLDS.includes(id)) return false;
  const s = read(); if (s.has(id)) return false;
  s.add(id); write(s); return true;
}
