// The results screen says who won (web/look/results.js resultsOf).
// Run: node --test web/test/results.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { resultsOf } from "../look/results.js";

const p = (slot, name, team, frags, score = frags) => ({ slot, name, team, frags, score, kills: frags, deaths: 1 });

test("everyone for themselves: the top frags win; you, or them by name; a shared top is a draw", () => {
  const gs = { mode: 3, teams: false, ended: 1, winner: 0 };
  assert.equal(resultsOf({ gs, mode: 0, mission: "running", kind: "multiplayer", roster: [p(0, "Me", 10, 20), p(1, "Kit", 11, 7)], me: 0, myTeam: 10 }).title, "Victory");
  const r = resultsOf({ gs, mode: 0, mission: "running", kind: "multiplayer", roster: [p(0, "Me", 10, 3), p(1, "Kit", 11, 20)], me: 0, myTeam: 10 });
  assert.equal(r.title, "Kit wins"); assert.equal(r.tone, "lose"); assert.equal(r.why, "Frag limit");
  assert.deepEqual(r.rows.map((x) => x.name), ["Kit", "Me"]);
  assert.equal(resultsOf({ gs: { ...gs, ended: 2 }, mode: 0, mission: "running", kind: "multiplayer", roster: [p(0, "Me", 10, 5), p(1, "Kit", 11, 5)], me: 0, myTeam: 10 }).title, "Draw");
});

test("teams: the winning team, from the game", () => {
  const roster = [p(0, "Me", 1, 0, 30), p(1, "Kit", 2, 0, 10)];
  const gs = { mode: 1, winner: 1, wins: [0, 0, 0] };
  assert.equal(resultsOf({ gs, mode: 1, mission: "running", kind: "multiplayer", roster, me: 0, myTeam: 1 }).title, "Victory");
  assert.equal(resultsOf({ gs, mode: 1, mission: "running", kind: "multiplayer", roster, me: 1, myTeam: 2 }).title, "Cobalt wins");
  assert.equal(resultsOf({ gs: { ...gs, winner: 0 }, mode: 1, mission: "running", kind: "multiplayer", roster, me: 0, myTeam: 1 }).title, "Draw");
  assert.equal(resultsOf({ gs, mode: 1, mission: "running", kind: "multiplayer", roster, me: 0, myTeam: 1 }).columns[0], "Score");
});

test("missions: complete or failed", () => {
  const roster = [p(0, "Me", 1, 0)];
  assert.equal(resultsOf({ gs: null, mode: 0, mission: "won", kind: "mission", roster, me: 0, myTeam: 1 }).title, "Mission complete");
  assert.equal(resultsOf({ gs: null, mode: 0, mission: "lost", kind: "mission", roster, me: 0, myTeam: 1 }).tone, "lose");
});
