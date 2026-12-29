// Shared by the look test's modules: the clock and lightning uniforms, the feature
// switches, the level's light, sky and ground (Avara's lighting model, plus the level's
// lamps and weather), two small noise textures made at startup (so no material pays for
// procedural noise per pixel), and the haze every shader fades into.
import * as THREE from "three/webgpu";
import { playExtent } from "./extent.js";
import { footprint, topAt, inside } from "./materials.js";
import { uniform, texture, vec2, vec3, float, fract, sin, dot, mix, smoothstep, exp, max, min, normalize, cameraPosition, color, select, abs, sign, floor, clamp, length } from "three/tsl";

const q = new URLSearchParams(location.search);
export const quality = q.get("q") === "low" ? "low" : "high";
export const HIGH = quality === "high";
/** ?off=ao,bloom,glass,refl,shadows,csm,steam,rain,embers,cones,traa,bridge,env,grade,marks turns features off, to cost them. */
const offSet = new Set((q.get("off") ?? "").split(",").filter(Boolean));
export const on = (name) => !offSet.has(name);

/** Seconds; main.js sets it each frame (so ?still= freezes every shader). */
export const T = uniform(0);
/** Lightning, 0..1. */
export const flash = uniform(0);
/** The match's clock in seconds (tick / 60), for things every player must see at the same moment (atmosphere.js sets it). */
export const MATCH_T = uniform(0);
/** The wind: rain slants along it, embers and smoke ride it. Blows west to east, a little north. */
export const WIND = new THREE.Vector3(0.92, 0, 0.38);
/** The direction the big kiln's light travels (from the south-south-east, low). */
export const KILN_DIR = new THREE.Vector3(-0.3, -0.36, 0.88).normalize();
/** Horizontal direction from the yard toward the kilns' glow (south). */
export const GLOW_AZ = new THREE.Vector2(-0.12, -1).normalize();

// ----- noise textures -----
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
/** Tileable value-noise fbm, 0..1. */
function fbmChannel(size, base, octaves, seed) {
  const out = new Float32Array(size * size);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const period = base << o;
    const r = rng(seed + o * 101);
    const lat = new Float32Array(period * period);
    for (let i = 0; i < lat.length; i++) lat[i] = r();
    const k = period / size;
    for (let y = 0; y < size; y++) {
      const fy = y * k, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      const ya = (y0 % period) * period, yb = ((y0 + 1) % period) * period;
      for (let x = 0; x < size; x++) {
        const fx = x * k, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
        const xa = x0 % period, xb = (x0 + 1) % period;
        const a = lat[ya + xa] + (lat[ya + xb] - lat[ya + xa]) * sx;
        const b = lat[yb + xa] + (lat[yb + xb] - lat[yb + xa]) * sx;
        out[y * size + x] += (a + (b - a) * sy) * amp;
      }
    }
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}
function dataTex(size, channels) {
  const data = new Uint8Array(size * size * 4);
  for (let c = 0; c < 4; c++) {
    const ch = channels[c];
    for (let i = 0; i < size * size; i++) data[i * 4 + c] = ch ? Math.max(0, Math.min(255, Math.round(ch[i] * 255))) : 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
/** Stretch a 0..1 channel so it uses the whole range (fbm bunches around the middle). */
function contrast(ch, lo, hi) {
  return ch.map((v) => Math.max(0, Math.min(1, (v - lo) / (hi - lo))));
}
// r: soft clouds, g: a second soft field, b: fine grain, a: billowy smoke.
const N = 256;
export const noiseTex = dataTex(N, [
  contrast(fbmChannel(N, 4, 5, 11), 0.25, 0.75),
  contrast(fbmChannel(N, 8, 4, 23), 0.25, 0.75),
  contrast(fbmChannel(N, 32, 3, 37), 0.2, 0.8),
  contrast(fbmChannel(N, 2, 6, 53), 0.28, 0.72),
]);
// Rain streaks: r is thin fast streaks, g is a sparser, longer set. Tiles both ways.
function streakChannel(size, count, minLen, maxLen, seed) {
  const out = new Float32Array(size * size);
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const x = Math.floor(r() * size), y0 = Math.floor(r() * size), len = minLen + r() * (maxLen - minLen), b = 0.35 + r() * 0.65;
    for (let j = 0; j < len; j++) {
      const y = (y0 + j) % size, f = Math.sin((j / len) * Math.PI);
      out[y * size + x] = Math.max(out[y * size + x], b * f);
    }
  }
  return out;
}
export const streakTex = dataTex(N, [streakChannel(N, 230, 18, 60, 5), streakChannel(N, 90, 40, 110, 9), null, null]);

/** Sample the shared noise at a vec2. */
export const noise = (uvNode) => texture(noiseTex, uvNode);
export const streaks = (uvNode) => texture(streakTex, uvNode);
/** A cheap 0..1 hash of a vec2 cell id. */
export const hash21 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
export const hash22 = (p) => fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))).mul(43758.5453));

// ----- the level's light, sky and ground -----
// Avara lights a level with an ambient term and up to four directional lights, and shades
// every face flat: colour x (ambient + the sum of each light's strength x how squarely the
// face looks at it), clamped. A level carries the same numbers ("lights" in its JSON, see
// docs/LEVELS.md); these are Avara's defaults: TEXT 2128, the default script of the
// original Avara 1.0.1 application, lines 258-262 (tools/original/data/defaults.json),
// read by CAvaraGame::EndScript (Avara_C src/Avara/Game/CAvaraGame.c 696-714). Avara 1.0.1
// lights have a strength and no colour: they are white.
export const AVARA_LIGHTS = {
  ambient: { i: 0.4, c: "#ffffff" },
  dir: [{ i: 0.4, a: 45, b: 20, c: "#ffffff" }, { i: 0.3, a: 20, b: 200, c: "#ffffff" }],
};
export const MAX_LIGHTS = 4;
/** The most lamps (a level's "lamps": spots that throw a pool of light) the shaders take. */
export const MAX_LAMPS = 12;
/**
 * The unit vector from the scene toward an Avara light: `a` is its angle above the
 * horizon and `b` its compass angle, in degrees. Avara (CAvaraGame::EndScript) builds the
 * way the light travels as (-sin b cos a, -sin a, cos b cos a); this is its opposite.
 * b = 0 shines from -z, b = 90 from +x. Avara's axes are ours.
 */
export function lightToward(a, b) {
  const ar = (a * Math.PI) / 180, br = (b * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(br) * Math.cos(ar), Math.sin(ar), -Math.cos(br) * Math.cos(ar));
}
// Avara multiplies a colour as the screen shows it (gamma-encoded); we light in linear
// light and encode afterwards. So that a face comes out the tone Avara gives it, the
// strengths are converted: ambient A becomes A^2.2, and a light of strength i becomes
// (A + i)^2.2 - A^2.2, which is exact for a face square to one light and within a few
// percent between.
const GAMMA = 2.2;
/**
 * What the renderer lights with, in linear light: { ambient: Color, dir: [{ color: Color
 * (already times its strength), toward: Vector3, i }] (strongest first), sky, horizon,
 * span: [lo, hi], ground, haze, lamps: [{ at, to, dir: Vector3, angle, color: Color
 * (times its strength), c: its colour alone }], trim: Color or null, wet, rain, scenery,
 * accent: "#rrggbb" (the logo's neon, see levelAccent) }. Read from the level by useLevel().
 */
export const look = {
  ambient: new THREE.Color(), dir: [], sky: new THREE.Color(), horizon: new THREE.Color(), span: [0, 0.05], ground: new THREE.Color(), haze: 0,
  lamps: [], trim: null, wet: 0, rain: 0, scenery: "none", view: null, pits: [], pulls: [], accent: "#ffc23a",
  snow: 0, ash: 0, dust: 0, embers: 0, lightning: 0, clouds: 1, vents: [], cycle: null, moving: false, hidden: [], shafts: [], quakes: [], solids: [], extent: null,
};
/** Uniforms for shaders that light themselves (the scenery, the sky). */
export const U = {
  ambient: uniform(new THREE.Color()),
  dirColor: Array.from({ length: MAX_LIGHTS }, () => uniform(new THREE.Color(0, 0, 0))),
  dirToward: Array.from({ length: MAX_LIGHTS }, () => uniform(new THREE.Vector3(0, 1, 0))),
  sky: uniform(new THREE.Color()), horizon: uniform(new THREE.Color()), ground: uniform(new THREE.Color()),
  spanLo: uniform(0), spanHi: uniform(0.05), haze: uniform(0),
  // A lamp, packed: where it hangs and the square of the distance to where it points;
  // the way it shines and the cosine of its cone's edge; its colour and the cosine of
  // the cone's bright middle.
  lampAt: Array.from({ length: MAX_LAMPS }, () => uniform(new THREE.Vector4(0, 0, 0, 1))),
  lampDir: Array.from({ length: MAX_LAMPS }, () => uniform(new THREE.Vector4(0, -1, 0, 0))),
  lampColor: Array.from({ length: MAX_LAMPS }, () => uniform(new THREE.Vector4(0, 0, 0, 1))),
  trim: uniform(new THREE.Color(0, 0, 0)), wet: uniform(0),
};
/** ?ground=rrggbb, ?wet=, ?rain= and ?haze= try another value than the level's, without editing it. */
const tryNumber = (name, v) => (q.has(name) ? Number(q.get(name)) || 0 : Number(v) || 0);
const unit = (v) => Math.max(0, Math.min(1, v));
/**
 * The level's accent: the neon the title logo (titlelogo.js) and the loading screen's logo light in, a
 * bright colour from the level that stands out against it. The level's "accent" if it has one, else
 * the most saturated of its trim, lamps, horizon, sky and ground, turned up to full saturation
 * (Fumarole's gold if none of them has any colour). As "#rrggbb", in sRGB.
 */
export function levelAccent(lv = {}) {
  if (typeof lv.accent === "string" && /^#[0-9a-f]{6}$/i.test(lv.accent)) return lv.accent.toLowerCase();
  const hsl = { h: 0, s: 0, l: 0 };
  let best = null, bestS = 0.12;
  for (const c of [lv.trim, ...(Array.isArray(lv.lamps) ? lv.lamps.map((l) => l.c) : []), lv.horizon, lv.sky, lv.ground]) {
    if (typeof c !== "string") continue;
    new THREE.Color().setStyle(c, THREE.SRGBColorSpace).getHSL(hsl, THREE.SRGBColorSpace);
    const s = hsl.s * (1 - Math.abs(2 * hsl.l - 1)); // chroma: grey and near-white count for little
    if (s > bestS) { bestS = s; best = hsl.h; }
  }
  return best === null ? "#ffc23a" : "#" + new THREE.Color().setHSL(best, 1, 0.6, THREE.SRGBColorSpace).getHexString(THREE.SRGBColorSpace);
}
// ----- the light over time: a day and night cycle, and lights that turn -----
const num = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);
/** A level's lights, sky and haze as plain numbers and colours, to blend day and night. */
function lightState(L, sky, horizon, ground, haze, base) {
  const amb = { ...(base?.amb ?? AVARA_LIGHTS.ambient), ...(L?.ambient ?? {}) };
  const from = L?.dir ?? base?.dirs ?? AVARA_LIGHTS.dir;
  const dirs = from.slice(0, MAX_LIGHTS).map((d) => ({ i: 0, a: 45, b: 0, c: "#ffffff", spin: 0, ...d }));
  return { amb, dirs, sky: new THREE.Color(sky), horizon: new THREE.Color(horizon), ground: new THREE.Color(ground), haze };
}
let day = null, night = null, lampBase = [];
/** The cycle's night share at `time` seconds: 0 is the level's own light, 1 its night. */
function nightShare(time) {
  const c = look.cycle;
  if (!c) return 0;
  const p = c.start + time / c.length;
  return 0.5 - 0.5 * Math.cos(p * Math.PI * 2);
}
const tmpC = new THREE.Color();
/**
 * Lights the world for `time` seconds into the match: blends the level's light toward its
 * cycle's night, and turns each light that has a `spin`. Sets look and the shaders'
 * uniforms; atmosphere.js moves its lights to match. Nothing to do for a still level.
 */
export function lightAt(time) {
  if (!day) return;
  const n = nightShare(time);
  const lerp = (a, b) => a + (b - a) * n;
  const nt = night ?? day;
  const ai = Math.max(0, lerp(num(day.amb.i, 0.4), num(nt.amb.i, 0.4)));
  look.ambient.set(day.amb.c).lerp(tmpC.set(nt.amb.c), n).multiplyScalar(ai ** GAMMA);
  look.dir = day.dirs.map((d, k) => {
    const e = nt.dirs[k] ?? { ...d, i: 0 };
    const i = Math.max(0, lerp(d.i, e.i));
    let db = (((e.b - d.b) % 360) + 540) % 360 - 180; // the short way round
    const b = d.b + db * n + (lerp(d.spin, e.spin ?? d.spin) * time) / 60;
    const c = new THREE.Color(d.c).lerp(tmpC.set(e.c), n);
    return { i, color: c.multiplyScalar(i > 1 / 32 ? (ai + i) ** GAMMA - ai ** GAMMA : 0), toward: lightToward(lerp(d.a, e.a), b) };
  });
  look.sky.copy(day.sky).lerp(nt.sky, n);
  look.horizon.copy(day.horizon).lerp(nt.horizon, n);
  look.ground.copy(day.ground).lerp(nt.ground, n);
  look.haze = lerp(day.haze, nt.haze);
  pushLight(1 + (look.cycle ? (look.cycle.lamps - 1) * n : 0));
}
/** Hands look's light to the shaders' uniforms; `lampK` scales the lamps (brighter at night). */
function pushLight(lampK = 1) {
  look.lampK = lampK;
  U.ambient.value.copy(look.ambient);
  for (let k = 0; k < MAX_LIGHTS; k++) {
    U.dirColor[k].value.copy(look.dir[k]?.color ?? new THREE.Color(0, 0, 0));
    if (look.dir[k]) U.dirToward[k].value.copy(look.dir[k].toward);
  }
  U.sky.value.copy(look.sky); U.horizon.value.copy(look.horizon); U.ground.value.copy(look.ground);
  U.haze.value = look.haze;
  for (let k = 0; k < MAX_LAMPS; k++) {
    const l = look.lamps[k];
    if (l) setLampColor(k);
  }
}
/** A lamp's pool in the shaders: its colour, as bright as the hour (lampK) and how lit it
 *  is now (`lit`, 0 dark to 1); none for one that casts shadows, which is a real light
 *  instead (atmosphere.js). */
function setLampColor(k) {
  const l = look.lamps[k];
  const f = l.shadow ? 0 : (look.lampK ?? 1) * l.lit;
  U.lampColor[k].value.set(l.color.r * f, l.color.g * f, l.color.b * f, Math.cos(l.angle * 0.45));
}
/** How lit each lamp is now (0 to 1, by place), from the simulation (an_lights). */
export function setLampsLit(lit) {
  look.lamps.forEach((l, k) => {
    const v = Math.max(0, Math.min(1, lit[k] ?? 1));
    if (v === l.lit) return;
    l.lit = v;
    setLampColor(k);
  });
}
/** The most lamps that cast shadows (each a shadow map drawn every frame). */
export const MAX_SHADOW_LAMPS = 4;

/** A level's "vents": where steam, smoke or fire rise, anywhere in or round the level. */
export const VENT_KINDS = ["steam", "smoke", "fire", "dust"];
function vents(list) {
  return (Array.isArray(list) ? list : []).filter((v) => Array.isArray(v?.at) && v.at.length === 3).slice(0, 64).map((v) => ({
    at: v.at.map(Number), kind: VENT_KINDS.includes(v.kind) ? v.kind : "steam", size: Math.max(0.1, Math.min(10, num(v.size, 1))),
    // A vent that flares: idle, then for `for` seconds every `every` seconds of match time (from `offset`).
    every: Math.max(0, num(v.every, 0)), for: Math.max(0.1, num(v.for, 1.5)), offset: num(v.offset, 0),
  }));
}

/**
 * Takes a level's "lights", "sky", "horizon", "horizonSpan", "ground", "haze", "lamps",
 * "trim", "wet", "rain", "snow", "ash", "embers", "lightning", "clouds", "wind", "vents",
 * "cycle", "scenery" and "accent" (all optional). level.js calls it.
 */
export function useLevel(lv = {}) {
  const L = lv.lights ?? {};
  const amb = { ...AVARA_LIGHTS.ambient, ...(L.ambient ?? {}) };
  // Avara switches a light off below 2048/65536. Strongest first: the first casts the shadows.
  const listed = (L.dir ?? AVARA_LIGHTS.dir).slice(0, MAX_LIGHTS).map((d) => ({ i: 0, a: 45, b: 0, c: "#ffffff", spin: 0, ...d }));
  const dirs = listed.filter((d) => d.i > 1 / 32).sort((p, q) => q.i - p.i);
  const A = Math.max(0, amb.i);
  look.ambient.set(amb.c).multiplyScalar(A ** GAMMA);
  look.dir = dirs.map((d) => ({ i: d.i, color: new THREE.Color(d.c).multiplyScalar((A + d.i) ** GAMMA - A ** GAMMA), toward: lightToward(d.a, d.b) }));
  look.sky.set(lv.sky ?? "#000033");
  look.horizon.set(lv.horizon ?? lv.sky ?? "#0000cc");
  look.span = Array.isArray(lv.horizonSpan) ? [Number(lv.horizonSpan[0]) || 0, Number(lv.horizonSpan[1]) || 0.05] : [0, 0.05];
  look.ground.set(q.has("ground") ? "#" + q.get("ground").replace("#", "") : lv.ground ?? "#000033");
  look.haze = tryNumber("haze", lv.haze);
  look.wet = unit(tryNumber("wet", lv.wet));
  look.rain = unit(tryNumber("rain", lv.rain));
  // Weather beyond rain: each 0 (none) to 1 (a blizzard, a fall of ash, a storm of sparks).
  look.snow = unit(tryNumber("snow", lv.snow));
  look.dust = unit(tryNumber("dust", lv.dust));
  look.ash = unit(tryNumber("ash", lv.ash));
  look.embers = q.has("embers") ? unit(Number(q.get("embers")) || 1) : unit(Number(lv.embers) || 0);
  look.clouds = unit(q.has("clouds") ? Number(q.get("clouds")) || 0 : num(lv.clouds, 1));
  // The wind the weather rides, [x, z]: its length is how hard (1 a breeze); play ignores it (a zone's push is the wind that shoves).
  const wd = Array.isArray(lv.wind) && lv.wind.length === 2 ? lv.wind.map(Number) : [0.92, 0.38];
  WIND.set(num(wd[0], 0), 0, num(wd[1], 0));
  look.vents = vents(lv.vents);
  // The level's quakes (a drilling rig's shocks; scenery.js's ocean draws the derrick of one with `drill`).
  look.quakes = (lv.objects ?? []).filter((o) => o?.type === "quake").map((o) => {
    const every = Math.max(0, num(o.every, 0));
    return { x: num(o.x, 0), y: num(o.y, 0), z: num(o.z, 0), r: num(o.r, 30), every, first: num(o.first, every), time: Math.max(0.1, num(o.time, 1.5)), power: num(o.power, 8), drill: !!o.drill };
  });
  // The level's solids as written (the ocean's rig stands under the lowest floor of them).
  look.solids = Array.isArray(lv.solids) ? lv.solids : [];
  look.extent = playExtent(lv);
  // The day and night cycle: the level's own light at the cycle's start, its "night" half a
  // cycle later. `length` in seconds of match time, `start` 0-1 (0.5 starts at night), `lamps`
  // how much brighter the lamps are at night.
  const cy = lv.cycle && typeof lv.cycle === "object" ? lv.cycle : null;
  look.cycle = cy && num(cy.length, 0) > 0 ? { length: num(cy.length, 600), start: num(cy.start, 0), lamps: Math.max(0, num(cy.lamps, 1)) } : null;
  const skyC = lv.sky ?? "#000033", horC = lv.horizon ?? lv.sky ?? "#0000cc";
  // Moving light keeps the level's order: the night's lights pair with its lights by place in
  // the list, and the first listed casts the shadows.
  day = lightState({ ambient: amb, dir: listed }, skyC, horC, look.ground.getStyle(), look.haze);
  const nd = cy?.night ?? null;
  night = look.cycle && nd ? lightState(nd.lights, nd.sky ?? skyC, nd.horizon ?? nd.sky ?? horC, nd.ground ?? look.ground.getStyle(), num(nd.haze, look.haze), day) : null;
  look.moving = !!look.cycle || listed.some((d) => num(d.spin, 0) !== 0);
  look.trim = lv.trim ? new THREE.Color(lv.trim) : null;
  // The logo's neon: on the page as --level-accent (the loading screen and the menu read it), and
  // told to the 3D logo, which eases to it. Only for a real level, not the defaults set at startup.
  look.accent = levelAccent(lv);
  if (Object.keys(lv).length && typeof document !== "undefined") {
    document.documentElement.style.setProperty("--level-accent", look.accent);
    dispatchEvent(new CustomEvent("avara:accent", { detail: look.accent }));
  }
  // What stands beyond the walls (atmosphere.js, scenery.js): nothing unless the level names
  // it. "kiln" is Red Kiln's kilns, stacks and bridge (with lightning) at fixed places made
  // for its map, so only Red Kiln names it; "crater", "frozen", "gullet" and "synthwave" build
  // round any level's walls.
  look.scenery = typeof lv.scenery === "string" ? lv.scenery : "none";
  // Lightning, 0 (none) to 1 (Red Kiln's storm, a strike every 5-11 s; 2 twice as often). The kiln scenery has it unless the level says.
  look.lightning = Math.max(0, Math.min(4, q.has("lightning") ? Number(q.get("lightning")) || 0 : num(lv.lightning, look.scenery === "kiln" ? 1 : 0)));
  // The start screen's view, before anyone is in: [x, y, z, yaw, pitch] in degrees, as ?cam takes it.
  look.view = Array.isArray(lv.view) && lv.view.length >= 3 ? lv.view.map(Number) : null;
  // Round zones on the ground, for scenery that draws them: the deadly ones (pits) and the ones that pull.
  const zones = (Array.isArray(lv.objects) ? lv.objects : []).filter((o) => o.type === "zone" && o.r > 0 && (o.y ?? 0) <= 0.5);
  look.pits = zones.filter((o) => o.kill).map((o) => ({ x: o.x, z: o.z, r: o.r }));
  look.pulls = zones.filter((o) => o.pull > 0).map((o) => ({ x: o.x, z: o.z, r: o.r, pull: o.pull }));
  // Barrages (their hatches, for scenery that draws the mover they ride).
  look.barrages = (Array.isArray(lv.objects) ? lv.objects : []).filter((o) => o.type === "barrage");
  // Lift shafts: a mover that goes up and down, the footprint of each of its boxes at its
  // lowest stop and the top it comes to there, for scenery that draws sand round it.
  look.shafts = (Array.isArray(lv.objects) ? lv.objects : []).filter((o) => o.type === "mover" && Array.isArray(o.path) && o.path.length > 1 && Array.isArray(o.boxes)).flatMap((o) => {
    const ys = o.path.map((q) => Number(q[1]) || 0), lo = Math.min(...ys);
    if (Math.max(...ys) - lo < 0.5) return [];
    const [px, , pz] = o.path[ys.indexOf(lo)];
    return o.boxes.filter((bx) => !bx.yaw).map((bx) => ({ x0: px + (bx.x ?? 0) - bx.w / 2, x1: px + (bx.x ?? 0) + bx.w / 2, z0: pz + (bx.z ?? 0) - bx.d / 2, z1: pz + (bx.z ?? 0) + bx.d / 2, top: lo + (bx.y ?? 0) + bx.h }));
  });
  // Solids the level marks "hidden": collision the renderer doesn't draw as boxes, for scenery that draws its own surface over them.
  // Each is its footprint's bounds, its highest top, and at(x, z): its top there (a ramp's
  // slope, a turned block's footprint), or -Infinity off it.
  look.hidden = (Array.isArray(lv.solids) ? lv.solids : []).filter((s) => s.hidden).map(hiddenSurface);
  // A lamp's strength is counted as a light's is: `i` is what it adds to the tone of a
  // face square to it, where it points.
  look.lamps = (Array.isArray(lv.lamps) ? lv.lamps : []).filter((l) => Array.isArray(l.at) && Array.isArray(l.to)).slice(0, MAX_LAMPS).map((l) => {
    const at = new THREE.Vector3(...l.at), to = new THREE.Vector3(...l.to), i = Math.max(0, Number(l.i ?? 0.3));
    const c = new THREE.Color(l.c ?? "#ffffff");
    return { at, to, dir: to.clone().sub(at).normalize(), angle: Number(l.angle ?? 0.5), i, c, color: c.clone().multiplyScalar((A + i) ** GAMMA - A ** GAMMA), shadow: !!l.shadow, lit: l.on === false ? 0 : 1 };
  });
  // Only the first few that ask cast shadows.
  look.lamps.filter((l) => l.shadow).slice(MAX_SHADOW_LAMPS).forEach((l) => { l.shadow = false; });
  pushLight();
  U.spanLo.value = look.span[0]; U.spanHi.value = Math.max(look.span[1], look.span[0] + 1e-3);
  for (let k = 0; k < MAX_LAMPS; k++) {
    const l = look.lamps[k];
    if (!l) { U.lampColor[k].value.set(0, 0, 0, 1); continue; }
    U.lampAt[k].value.set(l.at.x, l.at.y, l.at.z, l.at.distanceToSquared(l.to));
    U.lampDir[k].value.set(l.dir.x, l.dir.y, l.dir.z, Math.cos(l.angle));
    setLampColor(k);
  }
  U.trim.value.copy(look.trim ?? new THREE.Color(0, 0, 0));
  U.wet.value = look.wet;
  // Moving light: every light the cycle uses exists from the start (one coming on later would recompile shaders).
  if (look.moving) lightAt(0);
  return look;
}
useLevel();
/**
 * Desert sand, for a lit (Lambert) material at world position P: { color, glint }. Wind
 * ripples run across the wind (the level's "wind"), meandering, sharp-crested with a gentle
 * windward side and a steep lee, and the strongest light shades them (each ripple's slope
 * is worked out here, so no normal map); they come and go in patches and fade with distance.
 * Warm and pale patches of different sand, finer grain, paler crests, and glints: a few
 * grains that catch the light and twinkle as the eye moves. `glint` goes in emissiveNode.
 */
export function sandColor(P) {
  const wp = P.xz, dist = length(cameraPosition.sub(P));
  const wv = new THREE.Vector2(WIND.x, WIND.z);
  const wd = wv.lengthSq() > 1e-6 ? wv.normalize() : new THREE.Vector2(0.92, 0.38).normalize();
  const along = dot(wp, vec2(wd.x, wd.y));
  const n1 = noise(wp.mul(0.031)), n2 = noise(wp.mul(0.113).add(0.37)), n3 = noise(wp.mul(0.011).add(0.71));
  // A ripple every 0.75 m, its crests bent by two scales of noise.
  const LAMBDA = 0.75, CREST = 0.72;
  // Gentle bends only: a strong warp closes crests into rings, like wood grain.
  const nk = noise(wp.mul(0.37).add(0.19));
  const s = fract(along.add(n1.r.mul(1.4)).add(n3.g.mul(2.6)).add(nk.r.mul(0.22)).div(LAMBDA));
  const up = s.lessThan(CREST);
  const x1 = s.div(CREST), x2 = s.sub(CREST).div(1 - CREST);
  const dh = select(up, x1.mul(float(1).sub(x1)).mul(6 / CREST), x2.mul(float(1).sub(x2)).mul(-6 / (1 - CREST)));
  const h = select(up, x1.mul(x1).mul(float(3).sub(x1.mul(2))), float(1).sub(x2.mul(x2).mul(float(3).sub(x2.mul(2)))));
  const near = smoothstep(42, 6, dist); // ripples band like wood grain further off
  const patchy = smoothstep(0.25, 0.65, n2.b);
  const g = dh.mul(0.05).mul(near).mul(patchy.mul(0.75).add(0.25)); // the ripple's slope along the wind
  // Lit as a surface tilted by that slope: n·l over a flat face's.
  const L = U.dirToward[0];
  const shade = clamp(float(1).sub(vec2(wd.x, wd.y).mul(g).dot(L.xz).div(max(L.y, 0.25))), 0.5, 1.5);
  const base = vec3(U.ground);
  let col = mix(base.mul(vec3(1.05, 0.97, 0.88)), base.mul(vec3(0.97, 1.0, 1.05)).mul(1.07), smoothstep(0.3, 0.72, n3.r));
  col = col.mul(n2.g.mul(0.09).add(0.955)).mul(noise(wp.mul(0.9)).b.mul(0.07).add(0.965));
  col = col.mul(mix(float(1), h.mul(0.09).add(0.95), near)).mul(shade);
  // Glints: one grain in about three hundred, on a 3.5 cm grid, lit for the eyes that see it.
  const cell = floor(wp.mul(28)), hh = hash21(cell);
  const view = normalize(cameraPosition.sub(P));
  const twinkle = smoothstep(0.85, 1, fract(hh.mul(137.0).add(dot(view, vec3(9.1, 4.7, 7.3)))));
  const glint = vec3(1.0, 0.94, 0.8).mul(smoothstep(0.9955, 0.998, hh).mul(twinkle).mul(smoothstep(20, 3, dist)).mul(1.2));
  return { color: col, glint };
}

/**
 * A hidden solid's top surface (look.hidden), read as the walker's feet read it
 * (materials.js footprint, topAt, inside): a box, a turned box, a prism or a ramp.
 */
function hiddenSurface(s) {
  const f = footprint(s);
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => [f.x + i * f.hw * f.c + k * f.hd * f.s, f.z - i * f.hw * f.s + k * f.hd * f.c]);
  return {
    x0: Math.min(...cs.map((p) => p[0])), x1: Math.max(...cs.map((p) => p[0])), z0: Math.min(...cs.map((p) => p[1])), z1: Math.max(...cs.map((p) => p[1])),
    top: f.top + Math.max(0, f.rise),
    at: (x, z) => (inside(f, x, z) ? topAt(f, x, z) : -Infinity),
  };
}
/** The top of the highest hidden solid over (x, z), or 0. */
export function hiddenTop(x, z) {
  let top = 0;
  for (const s of look.hidden) if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && s.top > top) top = Math.max(top, s.at(x, z));
  return top;
}
/** Avara's flat shading for a shader that lights itself: ambient plus each light on a face with world normal N. */
export function lightSum(N) {
  let sum = vec3(U.ambient);
  for (let k = 0; k < MAX_LIGHTS; k++) sum = sum.add(vec3(U.dirColor[k]).mul(max(dot(N, U.dirToward[k]), 0)));
  return sum;
}
/**
 * The light the level's lamps throw on a face at world position P with world normal N:
 * each a cone with a soft edge, as bright as its strength where it points and fading
 * with the square of the distance past that. No shadows: a lamp hangs high and looks
 * down. Build the shader after useLevel() (it takes as many lamps as the level has).
 */
export function lampSum(P, N) {
  let sum = vec3(0);
  for (let k = 0; k < look.lamps.length; k++) {
    const v = P.sub(U.lampAt[k].xyz), d2 = dot(v, v).max(1e-3);
    const dir = v.div(d2.sqrt());
    const cone = smoothstep(U.lampDir[k].w, U.lampColor[k].w, dot(dir, U.lampDir[k].xyz));
    const facing = max(dot(N, dir).negate(), 0);
    sum = sum.add(U.lampColor[k].rgb.mul(cone.mul(facing).mul(min(U.lampAt[k].w.div(d2), 1.5))));
  }
  return sum;
}
/** The top of a face's tone under the level's lights (a number, for things painted by hand). */
export function topTone() {
  const c = look.ambient.clone();
  for (const d of look.dir) c.add(d.color.clone().multiplyScalar(Math.max(d.toward.y, 0)));
  return c;
}

/** Where a mover comes highest along its path ([x, z]): where a sub surfaces. Its own x, z
 *  if it has no path. */
export function surfacePoint(o) {
  const top = (o.path ?? []).reduce((a, p) => (!a || p[1] > a[1] ? p : a), null);
  return top ? [top[0], top[2]] : [o.x ?? 0, o.z ?? 0];
}

/** The sub under the ice, for the shadow it throws on it (scenery.js sets it each frame):
 *  its origin's x, z, the way its bow points (radians; the bow is -x at 0) and its origin's y. */
export const SUB_AT = uniform(new THREE.Vector4(0, 0, 0, -100));

/** Moving lights that only ice takes: missile motors and blasts (main.js sets them each
 *  frame; frozen levels only). Each is where it is, its reach squared (0 off), and colour. */
export const MAX_FLASHES = 6;
export const FLASH = {
  at: Array.from({ length: MAX_FLASHES }, () => uniform(new THREE.Vector4(0, -100, 0, 0))),
  color: Array.from({ length: MAX_FLASHES }, () => uniform(new THREE.Color(0, 0, 0))),
};
/** The flashes on ice at P with normal N: a soft glow, and a sharp glint where the
 *  surface mirrors one toward the eye (`gloss` 0..1 scales the glint). */
export function flashSum(P, N, gloss = float(1)) {
  let sum = vec3(0);
  const V = normalize(cameraPosition.sub(P));
  const R = N.mul(dot(N, V).mul(2)).sub(V); // the eye's ray, mirrored
  for (let k = 0; k < MAX_FLASHES; k++) {
    const v = FLASH.at[k].xyz.sub(P), d2 = dot(v, v).max(0.5);
    const L = v.div(d2.sqrt());
    const fall = min(FLASH.at[k].w.div(d2), 2);
    const glow = max(dot(N, L), 0).mul(0.35).add(0.1);
    const glint = max(dot(R, L), 0).pow(40).mul(6).mul(gloss);
    sum = sum.add(FLASH.color[k].mul(fall.mul(glow.add(glint))));
  }
  return sum;
}

// ----- the sky and the haze -----
/**
 * The sky's colour along a direction from the eye, as Avara draws it: the horizon colour
 * up to the bottom of the span, the sky colour above its top, a blend between; below the
 * horizon, the ground's colour.
 */
export function skyColor(dir) {
  const t = smoothstep(U.spanLo, U.spanHi, dir.y);
  return mix(vec3(U.horizon), vec3(U.sky), t);
}
/** What distance fades into: the horizon's colour, lit by lightning. `dir` is unused now (the haze is one colour all round). */
export function hazeColor(dir) {
  return vec3(U.horizon).add(vec3(0.3, 0.38, 0.62).mul(flash.mul(0.06)));
}
/**
 * Fog amount, 0..1, for a world position. Avara's haze: 1 - exp(-distance x density),
 * with the level's "haze" as the density (0, Avara's default, is none). No ground layer:
 * it greyed everything at the far end of a lane.
 */
export function fogAmount(worldPos, strength = 1) {
  const dist = worldPos.sub(cameraPosition).length();
  return float(1).sub(exp(dist.mul(U.haze).mul(-strength)));
}
