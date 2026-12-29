// The results screen: when a match or mission is over, who won, the scoreboard, and what
// next (Play again / Next match, Menu). main.js decides when (the game's phase 2, a
// mission won or lost) and what the buttons do; this draws it in the menu's look
// (menu.css #results) and takes the keys while it is up.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const TEAM_NAMES = { 1: "Cobalt", 2: "Ember" };

/**
 * What the screen says, from the match as the HUD reads it (pure; tested in
 * web/test/results.test.mjs):
 *  - gs: match.game() or null (no mode); mode: the client's mode (0: everyone for themselves);
 *  - mission: "running" | "won" | "lost"; kind: the level's "kind";
 *  - roster: [{ slot, name, team, score, kills, deaths, frags }]; me: your slot; myTeam.
 * Returns { title, tone ("win" | "lose" | "draw"), why, columns, rows, teams }.
 */
export function resultsOf({ gs, mode, mission, kind, roster, me, myTeam }) {
  const dm = gs?.mode === 3;
  const sorted = [...roster].sort((a, b) => (dm ? b.frags - a.frags || a.deaths - b.deaths : b.score - a.score || b.kills - a.kills) || a.slot - b.slot);
  const columns = dm ? ["Frags", "Kills", "Deaths"] : ["Score", "Kills", "Deaths"];
  const rows = sorted.map((p) => ({ name: p.name, team: p.team, me: p.slot === me, cells: dm ? [p.frags, p.kills, p.deaths] : [Math.round(p.score), p.kills, p.deaths] }));
  if (kind === "mission" || (!gs?.mode && mission !== "running")) {
    const won = mission === "won";
    return { title: won ? "Mission complete" : "Mission failed", tone: won ? "win" : "lose", why: "", columns, rows, teams: false };
  }
  let title, tone;
  const why = dm ? ["", "Frag limit", "Time limit", "Sudden death ran out"][gs.ended] ?? ""
    : gs?.mode === 4 ? (gs.captures && Math.max(...gs.wins) >= gs.captures ? "Capture limit" : "Time limit")
      : gs?.mode === 1 ? "Flag held" : gs?.mode === 2 ? "Rounds" : "";
  if (mode === 0) {
    // Everyone for themselves: the top of the table, unless it's shared.
    const top = rows[0], tied = rows.length > 1 && rows[1].cells[0] === top.cells[0];
    if (!top || tied || gs?.ended === 3) { title = "Draw"; tone = "draw"; }
    else if (top.me) { title = "Victory"; tone = "win"; }
    else { title = `${top.name} wins`; tone = "lose"; }
  } else {
    const w = gs?.winner;
    if (w === myTeam) { title = "Victory"; tone = "win"; }
    else if (w === 1 || w === 2) { title = `${TEAM_NAMES[w]} wins`; tone = "lose"; }
    else { title = "Draw"; tone = "draw"; }
  }
  return { title, tone, why, columns, rows, teams: mode !== 0 };
}

const MEDAL_NAMES = { gold: "Gold", silver: "Silver", bronze: "Bronze" };
/**
 * A mission's finish time against its medal times (medals.js medalView): the time, the
 * medal won (or how far off bronze), the three targets, the best time here.
 */
export function medalHtml(m) {
  const won = m.medal ? `<b class="medal ${m.medal}">${MEDAL_NAMES[m.medal]}</b>` : `<b class="medal none">No medal</b>`;
  const targets = m.targets.map((t) => `<li class="${t.medal}${t.got ? " got" : ""}"><i>${MEDAL_NAMES[t.medal]}</i> ${esc(t.time)}</li>`).join("");
  return `<div class="medals">
          <p class="time"><span>Time</span> <strong>${esc(m.time)}</strong> ${won}</p>
          <ul>${targets}</ul>
          <p class="best">${m.newBest ? "New best time" : `Best ${esc(m.best)}`}</p>
        </div>`;
}

/**
 * The screen, in `root` (an element of its own). show(view, actions) puts it up: view is
 * resultsOf's, plus { level, note, tip, medal (medalView's, a mission with medal times) }; actions [{ label, go, primary }]. hide() takes it down.
 */
export function buildResults(root) {
  // Keys pressed in play (Space is jump, Enter fires nothing) mustn't press a button the
  // moment the card comes up: for the first moments it takes no keys and no clicks, and a
  // held key's repeats never press. (A tester holding Space retried a failed mission
  // without ever seeing the card.)
  const SETTLE_MS = 1200;
  let open = false, buttons = [], shownAt = 0;
  const settled = () => performance.now() - shownAt > SETTLE_MS;
  root.id = "results";
  root.hidden = true;
  document.body.appendChild(root);
  const focusAt = (i) => { const b = buttons[(i + buttons.length) % buttons.length]; b?.focus({ preventScroll: true }); };
  addEventListener("keydown", (e) => {
    if (!open) return;
    const i = buttons.indexOf(document.activeElement);
    if (["ArrowRight", "ArrowDown", "Tab"].includes(e.key)) { focusAt(e.shiftKey && e.key === "Tab" ? i - 1 : i + 1); e.preventDefault(); }
    else if (["ArrowLeft", "ArrowUp"].includes(e.key)) { focusAt(i - 1); e.preventDefault(); }
    else if (e.key === "Enter" || e.key === " ") { if (settled() && !e.repeat) (document.activeElement?.closest?.("#results button") ?? buttons[0])?.click(); e.preventDefault(); }
    // Nothing else reaches the game or the Esc menu while the results are up.
    e.stopImmediatePropagation();
  }, true);
  return {
    get open() { return open; },
    show(view, actions) {
      const team = (t) => (view.teams && TEAM_NAMES[t] ? `<i class="team t${t}">${TEAM_NAMES[t]}</i>` : "");
      root.innerHTML = `<section class="card ${view.tone}">
        <p class="level">${esc(view.level ?? "")}</p>
        <h1>${esc(view.title)}</h1>
        ${view.why ? `<p class="why">${esc(view.why)}</p>` : ""}
        ${view.medal ? medalHtml(view.medal) : ""}
        ${view.rows.length > 1 || !view.title.startsWith("Mission") ? `<table>
          <thead><tr><th>Pilot</th>${view.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
          <tbody>${view.rows.map((r) => `<tr class="${r.me ? "me" : ""}"><td>${esc(r.name)}${team(r.team)}</td>${r.cells.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>
        </table>` : ""}
        ${view.tip ? `<p class="tip">${esc(view.tip)}</p>` : ""}
        ${view.note ? `<p class="note">${esc(view.note)}</p>` : ""}
        <nav>${actions.map((a, i) => `<button data-i="${i}" class="${a.primary ? "primary" : ""}">${esc(a.label)}</button>`).join("")}</nav>
      </section>`;
      buttons = [...root.querySelectorAll("button")];
      buttons.forEach((b, i) => b.addEventListener("click", () => { if (settled()) actions[i].go(); }));
      shownAt = performance.now();
      root.hidden = false; open = true;
      document.body.classList.add("results-open");
      focusAt(Math.max(0, actions.findIndex((a) => a.primary)));
    },
    /** A line under the table, changed in place (the next match's countdown). */
    note(text) { const n = root.querySelector(".note"); if (n) n.textContent = text; },
    hide() { root.hidden = true; open = false; document.body.classList.remove("results-open"); },
  };
}
