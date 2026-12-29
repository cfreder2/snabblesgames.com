// The renderer's danger marks (web/look/brinkfind.js) against the shipped levels.
// node --test web/test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findBrinks } from "../look/brinkfind.js";

const level = (n) => JSON.parse(readFileSync(new URL(`../../levels/${n}.json`, import.meta.url), "utf8"));
const metres = (bs) => bs.reduce((n, b) => n + b.pos.length / 18, 0) * 0.6;

test("a floor over a kill zone gets a brink; one over safe ground doesn't", () => {
  const lv = {
    solids: [{ x: 0, z: 0, w: 4, h: 3, d: 4 }, { x: 20, z: 0, w: 4, h: 3, d: 4 }],
    objects: [{ type: "zone", x: 0, z: 0, w: 10, d: 10, h: 1, kill: true }],
  };
  const b = findBrinks(lv);
  assert.equal(b.length, 1);
  assert.equal(b[0].si, 0);
  assert.ok(metres(b) > 15 && metres(b) < 17, `all four 4 m edges: ${metres(b)}`);
});

test("floors that touch mark only their open edges", () => {
  const lv = {
    solids: [{ x: 0, z: 0, w: 4, h: 3, d: 4 }, { x: 4, z: 0, w: 4, h: 3, d: 4 }],
    objects: [{ type: "zone", x: 0, z: 0, w: 40, d: 40, h: 1, kill: true }],
  };
  assert.ok(Math.abs(metres(findBrinks(lv)) - 24) < 1.3); // 2 × (4 + 4 + 4) minus the shared edge
});

test("Hexfall's rig and Octagon Pit's floors are marked; Cold Storage has nothing to mark", () => {
  assert.ok(metres(findBrinks(level("hexfall"))) > 50);
  assert.ok(metres(findBrinks(level("octagon"))) > 50);
  assert.equal(findBrinks(level("coldstorage")).length, 0);
});
