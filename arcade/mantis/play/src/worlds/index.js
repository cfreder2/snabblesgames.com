/*
 * The worlds past the temple, one file each (src/worlds/<id>.js), in the order they are
 * played: a journey through time. Each file is a whole world: its level, its look, its
 * air, its far silhouettes, its music, what it draws of its own, and the sections its
 * tests cross. Nothing else in the game names a world: this list is the only place.
 *
 * A world that fails to load, or to build, is replaced by a short stand-in, so the levels
 * after it keep their numbers and one broken file never stops the game.
 * The contract is in docs/WORLDS.md.
 */
import { makeGround, makeStem } from '../plants.js';

export const WORLD_IDS = ['glacier', 'nile', 'web', 'belltower', 'workshop', 'lanterns', 'storm', 'nightcity', 'silo', 'house', 'deep', 'factory', 'ring', 'garden'];

function standIn(id, why) {
  return () => {
    const ground = makeGround([[[-420, -520], [-420, -60], [-380, 0], [2000, 0], [2060, -80], [2060, -600]]]);
    const stem = makeStem(1700, 0, { height: 420, seed: 3, flower: 300, goal: true, branches: [{ at: 0.5, ang: 1, len: 120 }] });
    return {
      plants: [ground, stem], bugs: [], water: [], ground, goal: stem.flowers[0],
      checkpoints: [{ x: 80, y: 0 }], checkpoint: null, hints: [{ x: 600, y: -260, title: id.toUpperCase(), line: why }],
      theme: 'meadow', name: id.toUpperCase(), spawn: { x: 120, y: -40 }, killY: 600, bounds: { x0: -420, x1: 2060 },
      waterAt: () => null,
    };
  };
}

// a dropped request is tried again (a fresh URL each time: a failed import stays failed for
// its URL) before the world is given up for its stand-in
async function load(id) {
  for (let a = 0; ; a++) {
    try { return await import(a ? `./${id}.js?retry=${a}` : `./${id}.js`); }
    catch (e) { if (a >= 3 || e instanceof SyntaxError) throw e; await new Promise(r => setTimeout(r, 250 * (a + 1))); }
  }
}
const loaded = await Promise.allSettled(WORLD_IDS.map(load));
export const WORLDS = WORLD_IDS.map((id, i) => {
  const r = loaded[i], W = r.status === 'fulfilled' && r.value.default;
  if (!W || typeof W.build !== 'function') {
    if (r.status === 'rejected') console.warn(`world ${id} did not load: ${r.reason && r.reason.message}`);
    return { id, name: id.toUpperCase(), par: 60, calm: 'meadow', ambience: 'meadow', build: fix(standIn(id, 'not built yet')), missing: true };
  }
  const build = () => {
    try { const w = W.build(); if (!w.checkpoint) w.checkpoint = w.checkpoints[0]; return w; }
    catch (e) { console.warn(`world ${id} did not build: ${e.message}`); return fix(standIn(id, 'failed to build: ' + e.message))(); }
  };
  return { ...W, id, build };
});
function fix(b) { return () => { const w = b(); w.checkpoint = w.checkpoints[0]; return w; }; }

// by theme name (a world's theme is named for its id)
export const WORLD_BY_ID = Object.fromEntries(WORLDS.map(W => [W.id, W]));
