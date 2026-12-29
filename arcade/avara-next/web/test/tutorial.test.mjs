// The first-run tips (web/look/tutorial.js): the steps name the player's own keys, each
// card waits for its action (and long enough to read), Enter moves on, and skip ends them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { tutorialSteps, tutorialRun, READ_S } from "../look/tutorial.js";

const KEYS = { forward: "W", back: "S", left: "A", right: "D", fire: "left click", grenade: "E", missile: "Q", scoutView: "Tab", scout: "T", jump: "Space", stance: "ShiftLeft" };
const keys = (id) => KEYS[id] ?? "?";

test("the steps cover move, look, fire, grenade, missile, scout, jump", () => {
  const s = tutorialSteps(keys);
  assert.deepEqual(s.map((x) => x.id), ["move", "look", "fire", "grenade", "missile", "scout", "jump"]);
  for (const x of s) assert.ok(x.done.length > 0, x.id);
});

test("the cards name the player's keys, and a sentence starts with a capital", () => {
  const s = tutorialSteps(keys);
  assert.match(s.find((x) => x.id === "fire").text, /^Left click fires/);
  assert.match(s.find((x) => x.id === "grenade").text, /^E arms a grenade/);
  const rebound = tutorialSteps((id) => (id === "missile" ? "R" : keys(id)));
  assert.match(rebound.find((x) => x.id === "missile").text, /^R arms/);
  assert.match(tutorialSteps(keys, "classic")[0].text, /turn them/);
});

test("a card stays until its action is done, and for at least READ_S", () => {
  const run = tutorialRun(tutorialSteps(keys));
  for (let i = 0; i < 100; i++) run.tick(0.1);
  assert.equal(run.step.id, "move", "nothing done: still the first card");
  run.act("fire"); run.tick(5);
  assert.equal(run.step.id, "move", "another step's action doesn't count");
  run.act("forward");
  run.tick(0.1);
  assert.equal(run.step.id, "move", "done, but shown for half a second more");
  run.tick(0.5);
  assert.equal(run.step.id, "look");
  run.act("look"); run.tick(0.5);
  assert.equal(run.step.id, "look", "a new card is up at least READ_S");
  run.tick(READ_S);
  assert.equal(run.step.id, "fire");
});

test("next moves on, the last next finishes, skip ends", () => {
  const steps = tutorialSteps(keys);
  const run = tutorialRun(steps);
  for (let i = 0; i < steps.length; i++) { assert.equal(run.finished, false); run.next(); }
  assert.equal(run.finished, true);
  assert.equal(run.step, null);
  const b = tutorialRun(steps);
  b.next(); b.skip();
  assert.equal(b.finished, true);
  b.act("fire"); b.tick(10);
  assert.equal(b.step, null);
});

// A level's own prompts (a tutorial mission's stations): its titled `text` lines, shown on
// the same card when the line comes, with the player's keys filled in.
import { levelPrompts, promptRun, fillKeys, promptReadSeconds, KEY_NAMES } from "../look/tutorial.js";
import fs from "node:fs";

const LEVEL = { objects: [
  { type: "text", input: "start", text: "Walk to the marker. {move} walk.", title: "Walk" },
  { type: "text", input: "got", text: "Marker taken." },
  { type: "text", input: "gate", text: "Hold {jump} to crouch, let go to leap.", title: "Jump" },
  { type: "text", input: "gate2", text: "Hold {jump} to crouch, let go to leap.", title: "Jump again" },
  { type: "spawn", x: 0, z: 0, title: "not a text" },
] };

test("a level's prompts are its titled text lines, in order, one per line", () => {
  assert.deepEqual(levelPrompts(LEVEL), [{ text: "Walk to the marker. {move} walk.", title: "Walk" }, { text: "Hold {jump} to crouch, let go to leap.", title: "Jump" }]);
  assert.deepEqual(levelPrompts({}), []);
  assert.deepEqual(levelPrompts({ objects: [{ type: "text", text: "x", title: "  " }] }), [], "a blank title isn't a prompt");
});

test("{action} names the player's key, capitalised at the start of a sentence", () => {
  assert.equal(fillKeys("{fire} fires. Then {grenade} arms one.", keys), "Left click fires. Then E arms one.");
  assert.equal(fillKeys("Walk: {move}.", keys), "Walk: W A S D.");
  assert.equal(fillKeys("Press {jump} now", keys), "Press Space now");
  assert.equal(fillKeys("{nothing} and {1} stay", keys), "{nothing} and {1} stay");
  assert.equal(fillKeys("plain", keys), "plain");
});

test("every key a prompt can name is an action the menu binds", () => {
  const menu = fs.readFileSync(new URL("../look/menu.js", import.meta.url), "utf8");
  for (const id of KEY_NAMES) assert.match(menu, new RegExp(`\\{ id: "${id}"`), id);
});

test("a prompt shows when its line comes, shrinks after it's read or on Enter, and the next replaces it", () => {
  const run = promptRun(levelPrompts(LEVEL));
  assert.equal(run.card, null);
  assert.equal(run.say("Marker taken."), false, "a line with no title isn't a prompt");
  assert.equal(run.card, null);
  assert.equal(run.say("Walk to the marker. {move} walk."), true);
  assert.deepEqual(run.card, { title: "Walk", text: "Walk to the marker. {move} walk.", index: 0, count: 2, compact: false });
  run.tick(promptReadSeconds(run.card.text) - 0.1);
  assert.equal(run.card.compact, false, "up in full while it's read");
  run.tick(0.2);
  assert.equal(run.card.compact, true, "then a strip");
  assert.equal(run.dismiss(), false, "already small");
  run.say("Hold {jump} to crouch, let go to leap.");
  assert.equal(run.card.title, "Jump");
  assert.equal(run.card.index, 1);
  assert.equal(run.card.compact, false, "a new prompt comes up in full");
  assert.equal(run.dismiss(), true);
  assert.equal(run.card.compact, true, "Enter shrinks it");
});
