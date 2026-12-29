// The levels the game offers are the levels the site ships: every id in web/look/catalog.js
// is copied by the site's build (tools/build-site.mjs, for every host), has a file of the
// right kind, and has its own files there.
// Run: node --test web/test/catalog.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LEVELS, TRAINING, MISSIONS, CLASSIC, ALL_MISSIONS, FIRST_MATCH, TEAM_DEATHMATCH, hostName, missionsAfter } from "../look/catalog.js";
import { MISSION_SECTIONS, missionsHtml } from "../look/missionlist.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const level = (id) => path.join(root, "levels", `${id}.json`);
const read = (id) => JSON.parse(fs.readFileSync(level(id), "utf8"));
const build = fs.readFileSync(path.join(root, "tools/build-site.mjs"), "utf8");
const pagesYml = fs.readFileSync(path.join(root, ".github/workflows/pages.yml"), "utf8");

test("the site's build copies the levels the menu offers, from catalog.js", async () => {
  assert.match(build, /const \{ LEVELS, ALL_MISSIONS \} = await import\(.*web\/look\/catalog\.js/, "build-site.mjs reads the list from catalog.js");
  assert.match(pagesYml, /node tools\/build-site\.mjs/, "pages.yml builds with build-site.mjs");
  assert.doesNotMatch(pagesYml, /for id in /, "pages.yml keeps no list of its own");
  const { shippedLevels } = await import("../../tools/build-site.mjs");
  const shipped = await shippedLevels();
  for (const id of LEVELS) assert.ok(shipped.includes(id), `${id} is in catalog.js LEVELS but isn't shipped`);
});

test("every multiplayer level is there and is a multiplayer level", () => {
  for (const id of LEVELS) {
    assert.ok(fs.existsSync(level(id)), `levels/${id}.json is missing`);
    assert.notEqual(read(id).kind, "mission", `${id} is a mission`);
  }
  assert.ok(LEVELS.includes(FIRST_MATCH.level));
});

test("every mission that is there is a mission; the first is training", () => {
  const there = ALL_MISSIONS.filter((id) => fs.existsSync(level(id)));
  assert.ok(there.length >= 7);
  assert.ok(TRAINING.includes(there[0]), "Missions starts with training");
  assert.deepEqual(TRAINING.slice(0, 3), ["basics1", "basics2", "basics3"], "the Basics tutorial first");
  assert.deepEqual(ALL_MISSIONS, [...TRAINING, ...MISSIONS, ...CLASSIC]);
  assert.equal(new Set(ALL_MISSIONS).size, ALL_MISSIONS.length, "a mission is in one section");
  for (const id of there) assert.equal(read(id).kind, "mission", `${id} isn't a mission`);
  for (const id of ALL_MISSIONS) assert.ok(!LEVELS.includes(id), `${id} is a mission and on Host`);
});

test("Classic is Juri Munkki's 1996 missions, and each says so in its designer", () => {
  assert.deepEqual(CLASSIC, ["training1", "training2", "outpost-zombie", "rescue", "spyhunt"]);
  for (const id of CLASSIC) {
    const d = read(id);
    assert.match(d.designer, /^Juri Munkki\b/, `${id}'s designer credits Juri`);
    assert.equal(d.source?.file, "Avara 1.0.1", `${id} is ported from Avara 1.0`);
  }
  for (const id of [...TRAINING, ...MISSIONS].filter((x) => fs.existsSync(level(x)))) assert.doesNotMatch(read(id).designer ?? "", /Juri/, `${id} is not a 1996 mission`);
});

test("Missions shows three headed sections, the Classic one with its note and each card its designer", () => {
  assert.deepEqual(MISSION_SECTIONS.map((x) => x.title), ["Training", "Missions", "Classic Avara (1996)"]);
  assert.deepEqual(MISSION_SECTIONS.map((x) => x.ids), [TRAINING, MISSIONS, CLASSIC]);
  const missions = new Map(ALL_MISSIONS.filter((id) => fs.existsSync(level(id))).map((id) => [id, { name: read(id).name, by: read(id).designer }]));
  const html = missionsHtml(missions);
  assert.deepEqual([...html.matchAll(/<h3>([^<]*)<\/h3>/g)].map((m) => m[1]), ["Training", "Missions", "Classic Avara (1996)"]);
  assert.match(html, /Juri Munkki's missions from Avara 1\.0 \(1996\), kept as he made them\./);
  for (const id of CLASSIC) assert.match(html, new RegExp(`data-id="${id}".*?<small class="by">Juri Munkki`), `${id}'s card credits Juri`);
  assert.equal((html.match(/data-default/g) ?? []).length, 1);
  assert.match(html, new RegExp(`data-id="${[...missions.keys()][0]}" data-default`), "the first card is the default");
  // A section with no mission there isn't shown.
  assert.doesNotMatch(missionsHtml(new Map([["outpost", { name: "Kestrel Outpost", by: "Snabbles Games" }]])), /Classic|Training/);
});

test("Next mission stays in its section; training leads on to the missions", () => {
  assert.deepEqual(missionsAfter(TRAINING.at(-1)), MISSIONS);
  assert.deepEqual(missionsAfter("training1"), CLASSIC.slice(1));
  assert.deepEqual(missionsAfter(CLASSIC.at(-1)), []);
  assert.deepEqual(missionsAfter(MISSIONS.at(-1)), []);
  assert.deepEqual(missionsAfter("fumarole"), []);
});

test("each shipped level's own files (assets/...) are in levels/assets", () => {
  for (const id of [...LEVELS, ...ALL_MISSIONS].filter((x) => fs.existsSync(level(x)))) {
    const refs = fs.readFileSync(level(id), "utf8").match(/"assets\/[^"]+"/g) ?? [];
    for (const r of refs) assert.ok(fs.existsSync(path.join(root, "levels", JSON.parse(r))), `${id} needs ${r}`);
  }
});

test("each team deathmatch is its map, played by two teams, and nothing else differs", () => {
  assert.ok(Object.keys(TEAM_DEATHMATCH).length >= 2);
  for (const [id, base] of Object.entries(TEAM_DEATHMATCH)) {
    assert.ok(LEVELS.includes(id) && LEVELS.includes(base), `${id} and ${base} are both on Host`);
    const t = read(id), b = read(base);
    assert.equal(t.game.mode, "deathmatch");
    assert.equal(t.game.teams, true, `${id} is played by teams`);
    assert.ok(t.game.kills > b.game.kills, `${id}'s frag target is a team's`);
    assert.equal(t.name, b.name, "the same map's name (Host adds Team Deathmatch)");
    // Spawns: split between the teams (each comes in on its own side; one or two on the
    // line may be either team's), or all shared (both come back wherever is clear).
    const spawns = t.objects.filter((o) => o.type === "spawn");
    const n = (team) => spawns.filter((o) => (o.team ?? 0) === team).length;
    assert.equal(n(1), n(2), `${id}: both teams have as many spawns`);
    if (n(1)) assert.ok(n(1) >= 5 && n(0) <= 2, `${id}: ${n(1)} spawns a team and ${n(0)} shared`);
    else assert.ok(n(0) >= 10, `${id}: ${n(0)} shared spawns`);
    // No gun or machine is on a side: a FFA map's team-2 turret would fight for team 2.
    for (const o of t.objects.filter((x) => x.type !== "spawn" && x.team !== undefined)) assert.ok(![1, 2].includes(o.team), `${id}: a ${o.type} on team ${o.team}`);
    // The rest is the map as it is: change both together.
    const part = (d, k) => JSON.stringify(k === "objects" ? d.objects.map((o) => ({ ...o, team: undefined })) : d[k]);
    const differ = [...new Set([...Object.keys(t), ...Object.keys(b)])].filter((k) => !["game", "message"].includes(k) && part(t, k) !== part(b, k));
    assert.deepEqual(differ, [], `${id} differs from ${base} in more than its game, message and teams: remake it from ${base} with the level tools`);
  }
  assert.equal(hostName("Fumarole", read("fumarole-tdm").game), "Team Deathmatch: Fumarole");
  assert.equal(hostName("Fumarole", read("fumarole").game), "Fumarole");
  assert.equal(hostName("Cold Storage", read("coldstorage").game), "Cold Storage");
});

test("Browse's bot matches are played on shipped levels", async () => {
  const src = fs.readFileSync(path.join(root, "web/look/games.js"), "utf8");
  assert.match(src, /import \{ LEVELS \} from "\.\/catalog\.js"/);
});
