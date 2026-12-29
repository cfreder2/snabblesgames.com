// Who sits where when a match is made: the page (main.js) and Browse's games
// (games-worker.js) seat a match with this, so the same level, seed and lineup give the
// same call signs and personalities everywhere (they come from the world's random
// generator, in seat order).
//
// Seat 0 is yours and the bots follow. Three ways in:
//  - you play from the start (the default): seat 0 is you;
//  - ?joinAt=S: a bot holds seat 0 and you join S seconds in, taking a bot's seat (a dev
//    hook for the seats, docs/DESIGN.md "Seats");
//  - ?joinAt=S&ff, a hot-drop (Browse): seat 0 was someone who has left (so the
//    bots are the same as in a match you play from the start), the match is already S
//    seconds in when the page opens, and you join then.

/** What the URL asks for. */
export function lineupOf(q) {
  const joinAt = q.has("joinAt") ? Number(q.get("joinAt")) : null;
  const skills = q.has("skills") ? q.get("skills").split(",").map(Number) : null;
  return {
    bots: Number(q.get("bots") ?? 6),
    skill: Number(q.get("skill") ?? 1),
    skills, // a skill for each bot (0-3), else `skill` for all
    team: Number(q.get("team") ?? 1),
    joinAt,
    hot: joinAt !== null && q.has("ff"),
  };
}

/** The level's mode as the client plays it: a deathmatch with no teams is a free-for-all (0). */
export const modeOf = (match) => ((g) => (g.mode === 3 && !g.teams ? 0 : g.mode))(match.game());

/**
 * Seats `match` (fresh from Sim.start) for `lineup`; hull is seat 0's. Returns the mode,
 * seat 0, how many bots, and `me`, the seat you play in (with joinAt, the one you'll get).
 */
export function seatMatch(match, { bots = 6, skill = 1, skills = null, team = 1, joinAt = null, hot = false } = {}, hull = 0) {
  const mode = modeOf(match);
  const nBots = Math.max(0, Math.min(bots, mode ? 2 * match.maxTeam() - 1 : 63));
  const teamOf = (i) => (mode ? (i === 0 ? team : i % 2 === 1 ? 3 - team : team) : match.lives >= 0 ? match.playerTeam : 10 + i);
  const seat0 = match.addPlayer(teamOf(0), joinAt === null || hot ? -1 : skill);
  match.setHull(seat0, hull); // Avara's default HECTOR is the light one
  for (let i = 0; i < nBots; i++) match.setHull(match.addPlayer(teamOf(i + 1), Number.isFinite(skills?.[i]) ? skills[i] : skill), (mode ? Math.floor(i / 2) : i) % 3);
  // A hot-drop: whoever had seat 0 left before it began.
  if (hot) match.leaveSlot(seat0);
  return { mode, seat0, nBots, me: joinAt === null ? seat0 : match.playerCount };
}
