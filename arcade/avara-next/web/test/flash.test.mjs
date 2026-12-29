// The renderer's own lights under the flash limit (web/look/flash.js): at most 3 flashes in
// any second, counted as the level shader check counts them (shaderexpr.js), whatever a
// level's signals do to a lamp.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lampLights, LAMP_HOLD, STUTTER_DEPTH, HOLO_SHIMMER, MAX_FLASH_HZ, scrollRate } from "../look/flash.js";
import { flashesPerSecond } from "../look/shaderexpr.js";

const HZ = 60;
/** A lamp's brightness, frame by frame at 60 frames a second, for `secs`, as the simulation switches it by `want(tick)`. */
function lampSeries(want, secs, start = 0) {
  const step = lampLights([start]);
  const out = [];
  for (let i = 0; i < secs * HZ; i++) out.push(step(0, want(i), 1 / HZ, i / HZ));
  return out;
}

test("a lamp a level's signals switch every few ticks flashes at most 3 times a second", () => {
  for (const every of [1, 2, 3, 5, 8, 10, 12, 15, 20, 30]) {
    const s = lampSeries((i) => (Math.floor(i / every) % 2 ? 0 : 1), 6);
    const f = flashesPerSecond(s, HZ);
    assert.ok(f <= MAX_FLASH_HZ, `switched every ${every} ticks: ${f} flashes a second`);
  }
  // At random, too.
  let r = 7;
  const rnd = () => ((r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 2 ** 32);
  const s = lampSeries(() => (rnd() < 0.5 ? 1 : 0), 10);
  assert.ok(flashesPerSecond(s, HZ) <= MAX_FLASH_HZ);
});

test("a lamp still follows a level that switches it slowly, and shows every state at least LAMP_HOLD", () => {
  const s = lampSeries((i) => (i < 60 ? 0 : i < 180 ? 1 : 0), 4);
  assert.equal(s[30], 0);
  assert.equal(s[150], 1, "on a second after it's switched on");
  assert.equal(s[230], 0, "off soon after it's switched off");
  assert.ok(LAMP_HOLD >= 1 / (2 * MAX_FLASH_HZ));
});

test("coming on, a lamp's stutter is too shallow to count as a flash", () => {
  const s = lampSeries(() => 1, 2, 0);
  assert.equal(flashesPerSecond(s, HZ), 0);
  assert.ok(STUTTER_DEPTH < 0.1);
  // It does stutter: now and then under the smooth way up (a quarter second from 0 to 1).
  const dips = s.filter((v, i) => v < Math.min(1, ((i + 1) * 4) / HZ) - 1e-9).length;
  assert.ok(dips > 0, "a stutter as it comes on");
});

test("the hologram's shimmer is slow and shallow, and the scroll's bands pass at most 3 a second", () => {
  assert.ok(HOLO_SHIMMER.hz <= MAX_FLASH_HZ && HOLO_SHIMMER.depth < 0.1);
  const glow = Array.from({ length: 5 * HZ }, (_, i) => Math.sin((i / HZ) * Math.PI * 2 * HOLO_SHIMMER.hz) * (HOLO_SHIMMER.depth / 2) + 1 - HOLO_SHIMMER.depth / 2);
  assert.equal(flashesPerSecond(glow, HZ), 0);
  assert.equal(scrollRate(1, 0.5), 1);
  assert.equal(scrollRate(20, 0.1), MAX_FLASH_HZ, "a fast, fine scroll is slowed to the limit");
  assert.equal(scrollRate(-20, 0.1), MAX_FLASH_HZ);
});

test("the old stutter and shimmer would have failed: the counter sees them", () => {
  // A full-depth stutter at 9.5 Hz, and a strobe: what the limit is for.
  const strobe = Array.from({ length: 2 * HZ }, (_, i) => (Math.sin((i / HZ) * 60) > 0.2 ? 1 : 0.15));
  assert.ok(flashesPerSecond(strobe, HZ) > MAX_FLASH_HZ);
});
