// A mission's medal time (web/look/medals.js) and how the results card shows it.
// Run: node --test web/test/medals.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { medalTimes, medalFor, formatTime, bestTime, recordTime, medalView, BEST_PREFIX } from "../look/medals.js";
import { medalHtml } from "../look/results.js";

const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };

test("a level's medal times are three rising times in seconds, or none", () => {
  assert.deepEqual(medalTimes({ medals: [40, 55, 80] }), [40, 55, 80]);
  for (const bad of [undefined, [40, 55], [55, 40, 80], [40, 40, 80], [0, 55, 80], [40, "55", 80], "40"]) assert.equal(medalTimes({ medals: bad }), null, JSON.stringify(bad));
});

test("the medal is the best target the time meets, judged on the tenths shown", () => {
  const t = [40, 55, 80];
  assert.equal(medalFor(39.9, t), "gold");
  assert.equal(medalFor(40.05, t), "gold", "shown as 0:40.0, so it's gold");
  assert.equal(medalFor(40.1, t), "silver");
  assert.equal(medalFor(80, t), "bronze");
  assert.equal(medalFor(80.2, t), null);
  assert.equal(medalFor(10, null), null);
});

test("times read as m:ss.t", () => {
  assert.equal(formatTime(83.25), "1:23.2");
  assert.equal(formatTime(5), "0:05.0");
  assert.equal(formatTime(0.3), "0:00.3");
  assert.equal(formatTime(600), "10:00.0");
});

test("the best time per level is kept, and only beaten by a faster one", () => {
  const s = store();
  assert.equal(bestTime("basics1", s), null);
  assert.equal(recordTime("basics1", 61.5, s), null);
  assert.equal(bestTime("basics1", s), 61.5);
  assert.equal(recordTime("basics1", 70, s), 61.5, "slower: the best stays");
  assert.equal(bestTime("basics1", s), 61.5);
  assert.equal(recordTime("basics1", 50.25, s), 61.5);
  assert.equal(bestTime("basics1", s), 50.25);
  assert.equal(bestTime("basics2", s), null, "each level its own");
  assert.ok(s.m.has(`${BEST_PREFIX}basics1`));
  const broken = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); } };
  assert.equal(bestTime("x", broken), null);
  assert.equal(recordTime("x", 3, broken), null, "private mode: no best, no error");
});

test("the card: the time, the medal, the three targets and the best", () => {
  const first = medalView(47.3, [40, 55, 80], null);
  assert.deepEqual(first, { time: "0:47.3", medal: "silver", newBest: true, best: "0:47.3",
    targets: [{ medal: "gold", time: "0:40.0", got: false }, { medal: "silver", time: "0:55.0", got: true }, { medal: "bronze", time: "1:20.0", got: true }] });
  const slower = medalView(90, [40, 55, 80], 47.3);
  assert.equal(slower.medal, null);
  assert.equal(slower.newBest, false);
  assert.equal(slower.best, "0:47.3");
  const html = medalHtml(first);
  assert.match(html, /0:47\.3/);
  assert.match(html, /class="medal silver">Silver/);
  assert.match(html, /New best time/);
  assert.match(medalHtml(slower), /No medal/);
  assert.match(medalHtml(slower), /Best 0:47\.3/);
});
