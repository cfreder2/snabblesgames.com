// The levels the game ships with, in one place: the menu (menu.js), Browse's bot matches
// (games.js) and the site's build (tools/build-site.mjs copies exactly these files for
// every host; web/test/catalog.test.mjs and hosts.test.mjs check it).

/**
 * The multiplayer levels: Host, Quick Join and Browse offer only these (levels/<id>.json,
 * as ?level= takes them); the first is the default. Fumarole first: an everyone-for-
 * themselves deathmatch on one small floor is the gentlest way in. Then the team
 * deathmatches (TEAM_DEATHMATCH).
 */
export const LEVELS = ["fumarole", "coldstorage", "gullet", "synthwave", "kiln", "hexfall", "fumarole-tdm", "hexfall-tdm", "gullet-tdm"];

/**
 * The team deathmatches, each a map of LEVELS played by two teams: `<map>-tdm.json` is a
 * copy of `<map>.json` made with the level tools, with `"teams": true` in its `game`, a
 * frag target for a team, and its spawns split between teams 1 and 2 (Fumarole, Hexfall:
 * each team comes in on its own side) or all shared (Gullet, whose sides aren't even), and
 * no turret on either team. Nothing else differs (web/test/catalog.test.mjs), so a change
 * to the map is made to both. Host calls them "Team Deathmatch: <map>" (hostName).
 */
export const TEAM_DEATHMATCH = { "fumarole-tdm": "fumarole", "hexfall-tdm": "hexfall", "gullet-tdm": "gullet" };

/** A level as Host's Level choice names it: a team deathmatch says so before the map's name. */
export const hostName = (name, game) => (game?.mode === "deathmatch" && game.teams ? `Team Deathmatch: ${name}` : name);

// The single-player missions ("kind": "mission" in their files), in three sections, each
// listed in Missions under its own heading, in order. A mission whose file isn't there
// isn't listed. Never in LEVELS, so never on Host, Quick Join or Browse.

/**
 * Training: how to play, in order. The Basics tutorial (look and walk, jump, climb; the
 * lift, a moving platform, guns; grenades, missiles and the scout, shields, then all of
 * it), then the weapons range (guns, grenades, smart missiles, the scout).
 */
export const TRAINING = ["basics1", "basics2", "basics3", "training3"];

/** Snabbles Games' own missions, easiest first: Kestrel Outpost (towers that shoot back). */
export const MISSIONS = ["outpost"];

/**
 * Juri Munkki's missions from Avara 1.0 (1996), kept as he made them, in the order Avara
 * had them: the Training Grounds course (walk, jump, the lift, the scout) and its movement
 * exam (a switch, a moving platform, against the clock), then Outpost Zombie (raiders),
 * Rescue (shoot around a ship you must not hit) and Spy Hunt (find three in a base).
 */
export const CLASSIC = ["training1", "training2", "outpost-zombie", "rescue", "spyhunt"];

/** Every mission, in the order Missions lists them. */
export const ALL_MISSIONS = [...TRAINING, ...MISSIONS, ...CLASSIC];

/**
 * The missions "Next mission" may lead to after winning `id`, in order (the first whose
 * file is there): the rest of its section, and after training the missions. Classic
 * plays through on its own.
 */
export function missionsAfter(id) {
  const run = CLASSIC.includes(id) ? CLASSIC : [...TRAINING, ...MISSIONS];
  const i = run.indexOf(id);
  return i < 0 ? [] : run.slice(i + 1);
}

/** Quick Join's first match for a browser that has never played: Fumarole against easy bots, here. */
export const FIRST_MATCH = { level: "fumarole", bots: 4, skill: 0 };

/** The bots' skill as Host offers it (lineup.js ?skill). */
export const SKILLS = [[0, "Easy"], [1, "Normal"], [2, "Hard"], [3, "Ace"]];
