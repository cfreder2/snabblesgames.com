/*
 * The leaderboards: one per level, by score (score.js: the time and the chains; the
 * time breaks a tie), initials like an arcade's. One per level
 * VERSION too (the level's hash), so a change to a level starts a fresh board instead of
 * leaving times nobody can match.
 *
 * Three sources, merged:
 *   online   the VECTRENCH Supabase project's mantis_runs (supabase/002-leaderboard.sql),
 *            through its mantis_* functions, as telemetry is: the best run of each device
 *   house    runs shipped with the game (ghosts-house.js), so a board is never empty
 *   local    this device's best, kept in localStorage, for when the network is not there
 *
 * The ghost you race: first time on a level, a run from the lower middle of the pack (the
 * 35th percentile: beatable, and a real run); once you have a time, the run just above
 * yours, so there is always someone a little ahead and never the record to start with;
 * at the top, your own best.
 */
import { Ghost, decode } from './ghost.js';
import { HOUSE } from './ghosts-house.js';

const LOCAL = (id, hash) => `mantis.best.${id}.${hash}`;
const INITIALS = 'mantis.initials', COLOR = 'mantis.color';
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* not kept */ } return null; };

export const board = {
  tel: null,                 // the Telemetry: its sign-in and its wire
  get initials() { return store(INITIALS) || 'AAA'; },
  set initials(v) { store(INITIALS, v); },
  // your ghost's colour (ghost.js GHOST_COLORS), chosen with the initials
  get color() { return +(store(COLOR) || 0) || 0; },
  set color(v) { store(COLOR, String(v)); },
};

export function localBest(id, hash) {
  try { return JSON.parse(store(LOCAL(id, hash)) || 'null'); } catch (e) { return null; }
}

// best first: the higher score, then the quicker time
const better = (a, b) => (b.score || 0) - (a.score || 0) || a.ms - b.ms;
// a house run's score: the bot's prey and multiplier, its own time's bonus
const houseScore = (H, ms) => H.pts ? H.pts + Math.round(Math.max(0, 2.5 * H.par - ms / 1000) * 100 * H.mult) : 0;

// the board for a level: every run's score, time and initials (no ghost tracks), best first
export async function boardFor(id, level, hash) {
  const rows = [];
  const house = (HOUSE[id] && HOUSE[id].hash === hash) ? HOUSE[id].runs : [];
  // the house pack in colours of its own
  house.forEach((r, i) => rows.push({ key: 'h' + i, initials: r.initials, ms: r.ms, score: houseScore(HOUSE[id], r.ms), house: true, color: r.color ?? (i + 1) % 8 }));
  const T = board.tel;
  let online = false;
  if (T && T.enabled) {
    const r = await T.rpc('mantis_board', { level, hash });
    if (r && r.status === 200 && Array.isArray(r.data)) {
      online = true;
      for (const x of r.data) rows.push({ key: 'o' + x.id, id: x.id, initials: x.initials, ms: x.ms, score: +x.score || 0, mine: !!x.mine, color: x.color | 0 });
    }
  }
  // offline (or not yet sent), this device's best stands on its own board
  const mine = localBest(id, hash);
  if (mine && !rows.some(r => r.mine && better(r, mine) <= 0)) rows.push({ key: 'local', initials: mine.initials, ms: mine.ms, score: mine.score || 0, mine: true, local: true, color: mine.color | 0 });
  rows.sort(better);
  return { rows, online };
}

// the ghost to race on a level (null: none to be had)
export async function ghostFor(id, level, hash) {
  const { rows } = await boardFor(id, level, hash);
  const mine = localBest(id, hash);
  const others = rows.filter(r => !r.mine);
  let pick = null;
  if (mine) {
    // the run just above yours; at the top, your own
    const ahead = others.filter(r => better(r, mine) < 0);
    pick = ahead.length ? ahead[ahead.length - 1] : { key: 'local' };
  } else if (others.length) {
    pick = others[Math.min(others.length - 1, Math.floor((others.length - 1) * 0.65))];
  }
  if (!pick) return null;
  const track = await trackOf(id, hash, pick);
  return track ? new Ghost(track) : null;
}

async function trackOf(id, hash, r) {
  if (r.key === 'local') { const m = localBest(id, hash); return m && m.ghost ? m : null; }
  if (r.house) {
    // the house's one track, standing still where this member of the pack stops to look
    const H = HOUSE[id], run = H.runs[+r.key.slice(1)], base = decode(H.ghost), out = [];
    const stops = new Map(run.pauses);
    for (let i = 0; i < base.length / 4; i++) {
      const smp = base.subarray(i * 4, i * 4 + 4);
      for (let k = 0; k <= (stops.get(i) || 0); k++) out.push(...smp);
    }
    return { initials: run.initials, ms: run.ms, score: r.score, samples: Int16Array.from(out), house: true, color: r.color };
  }
  const T = board.tel;
  const x = T && T.enabled ? await T.rpc('mantis_ghost', { id: r.id }) : null;
  return x && x.status === 200 && x.data && x.data.ghost ? { initials: r.initials, ms: r.ms, score: r.score, ghost: x.data.ghost, color: r.color } : null;
}

/* A finished run: kept here if it is this device's best, and sent to the board (unless no
   person played it: a test harness, an automated browser). Returns whether it was a new
   best here. */
export async function submitRun(id, level, hash, ms, initials, ghost, color = 0, score = 0) {
  const prev = localBest(id, hash);
  const best = !prev || better({ ms, score }, prev) < 0;
  if (best) store(LOCAL(id, hash), JSON.stringify({ ms, score, initials, ghost, color }));
  else if (prev.initials !== initials || prev.color !== color) store(LOCAL(id, hash), JSON.stringify({ ...prev, initials, color }));
  const T = board.tel;
  if (T && T.enabled && !T.synth) await T.rpc('mantis_submit_run', { level, hash, ms, score, initials, ghost, color, build: T.build, input: T.input, device: T.device });
  return best;
}
