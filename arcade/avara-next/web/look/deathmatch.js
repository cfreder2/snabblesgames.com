// Live deathmatch standings. The full table is shared with the other modes.
export function deathmatch(gs, roster, me, color) {
  const mine = roster.find(p => p.slot === me) ?? { team:1, frags:0 };
  const goal = gs.kills > 0 ? "OF " + gs.kills : "";
  if (gs.teams) {
    const t = mine.team === 2 ? 2 : 1, f = 3-t;
    const win = gs.frags[t] - gs.frags[f];
    return { title:"TEAM DM", first:[gs.frags[t],color(t)], second:[gs.frags[f],color(f)], goal,
      // Nothing to say until someone has scored ("Your frags 0 · Tied" at the start is obvious).
      detail:gs.frags[t] || gs.frags[f] ? `Your frags   ${mine.frags}     ·     ${win ? (win>0 ? "Leading by " : "Trailing by ") + Math.abs(win) : "Tied"}` : "",
      result:win ? (win>0 ? "VICTORY" : "DEFEAT") : "DRAW" };
  }
  const place = 1 + roster.filter(p => p.frags > mine.frags).length;
  const tied = roster.some(p => p.slot !== me && p.frags === mine.frags);
  const leader = roster.find(p => p.slot === gs.leader);
  const other = Math.max(0,...roster.filter(p=>p.slot!==me).map(p=>p.frags));
  const lead = !leader ? (gs.best>0 ? "Tied for first" : "No leader yet")
    : leader.slot === me ? "You lead by " + (mine.frags-other) : leader.name + " leads with " + leader.frags;
  return { title:"DEATHMATCH", first:[mine.frags,color(mine.team)], second:[gs.kills || "∞"], separator:"/", goal:"FRAGS",
    // Nothing to say until someone has scored ("Tied #1 of 6 · No leader yet" is obvious).
    detail:mine.frags || other ? `${tied ? "Tied " : ""}#${place} of ${roster.length}     ·     ${lead}` : "",
    result:gs.ended===3 || !leader ? "DRAW" : leader.slot===me ? "VICTORY" : leader.name + " WINS" };
}
