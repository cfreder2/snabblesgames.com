// Scenery stands clear of play on every shipped level (web/look/extent.js): the crater, the
// Gullet's desert and the ranges round Cold Storage and Synthwave are sized from it.
// Run: node --test web/test/extent.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { playExtent, sceneryScale, farPlane } from "../look/extent.js";

const level = (name) => JSON.parse(fs.readFileSync(new URL(`../../levels/${name}.json`, import.meta.url), "utf8"));
const levels = fs.readdirSync(new URL("../../levels/", import.meta.url)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));

test("the extent takes in solids, spawns, kill zones and the level's own arena", () => {
  const e = playExtent({ solids: [{ x: 0, z: 0, w: 10, d: 10, h: 2 }], objects: [{ type: "spawn", x: 40, z: 0 }, { type: "zone", x: 0, z: -30, r: 5, kill: 1 }], arena: { min: [-50, -50], max: [10, 10] } });
  assert.equal(e.minX, -50); assert.equal(e.maxX, 41); assert.equal(e.minZ, -50);
  assert.ok(e.reach(e.cx, e.cz) >= Math.hypot(50 + e.cx, 50 + e.cz) - 1e-9);
  // Hidden solids don't count; turned ones by their reach.
  assert.equal(playExtent({ solids: [{ x: 500, z: 0, w: 1, d: 1, hidden: true }, { x: 0, z: 0, w: 2, d: 2 }] }).maxX, 1);
  assert.ok(playExtent({ solids: [{ x: 0, z: 0, w: 6, d: 8, yaw: 30 }] }).maxX >= 5 - 1e-9);
});

test("the crater's inner edge (55 m as drawn) is past the farthest point of play on every level", () => {
  for (const name of levels) {
    const e = playExtent(level(name));
    const inner = 55 * sceneryScale(e, 55);
    for (const [x, z, r] of e.pts) assert.ok(Math.hypot(x - e.cx, z - e.cz) + r < inner, `${name}: (${x}, ${z}) reaches past the crater's ${inner.toFixed(1)} m`);
  }
});

test("a level that fits keeps the scenery's own size; a bigger one grows it", () => {
  assert.equal(sceneryScale(playExtent(level("coldstorage")), 75), 1);
  assert.ok(sceneryScale(playExtent(level("outpost-zombie")), 55) > 2);
});

test("the far plane takes in the scenery from anywhere in play", () => {
  const e = playExtent(level("outpost-zombie"));
  const sceneryR = 205 * sceneryScale(e, 55);
  assert.ok(farPlane(e, sceneryR) > sceneryR + e.reach(e.cx, e.cz));
  assert.equal(farPlane(playExtent(level("yard")), 100), 900);
});
