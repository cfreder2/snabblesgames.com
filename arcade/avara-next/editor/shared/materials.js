// Surfaces by name: the built-in materials, a level's own ("materials" in its JSON), and
// what each sounds like underfoot and when shot. Render and sound only; the simulation
// never reads any of it. No three.js here, so sound.js and tools can use it too.
//
// A level's own material builds on a built-in one (its "base", panel if none):
//   "materials": { "rusty": { "base": "metal", "color": "#8a4b2a", "roughness": 0.8,
//                             "texture": "assets/rust.png", "uv": 2,
//                             "sound": { "step": "solid-step", "hit": "assets/clank.wav" } } }
// A sound is a name from web/sounds/sounds.json "names", a file beside the level
// ("assets/…": WAV, MP3 or OGG), or { "sound": that, "rate": 1.2, "volume": 1 }.

/** The built-ins. glossy: lit as metal is; step/hit: Avara's recordings, pitched by rate. */
export const BUILTIN = {
  panel: { doc: "Avara's flat colour with faint seams", step: "solid-step", hit: "door-clang" },
  concrete: { doc: "mottled, matt", step: "short-step", hit: "hit" },
  metal: { doc: "brushed, with a sheen", glossy: true, step: "solid-step", hit: "door-clang" },
  plate: { doc: "diamond tread plate", step: "solid-step", hit: { sound: "door-clang", rate: 0.9 } },
  hull: { doc: "riveted, weathered hull plating", step: { sound: "solid-step", rate: 0.9 }, hit: { sound: "door-clang", rate: 0.8 } },
  brick: { doc: "courses of brick", step: "short-step", hit: "hit" },
  snowblock: { doc: "cut blocks of packed snow, as an igloo's: uneven courses, rounded faces, snow on top", step: { sound: "synth:snow", volume: 0.8 }, hit: { sound: "hit", rate: 0.75 } },
  rock: { doc: "rough, blotchy stone", step: { sound: "short-step", rate: 0.9 }, hit: { sound: "hit", rate: 0.9 } },
  ice: { doc: "pale, glossy, a little see-through", glossy: true, step: { sound: "synth:ice", volume: 0.9 }, hit: { sound: "door-clang", rate: 1.35 } },
  glass: { doc: "clear, glossy", glossy: true, step: { sound: "solid-step", rate: 1.5 }, hit: "shield-hit-3" },
  wood: { doc: "planks with grain", step: { sound: "short-step", rate: 0.85 }, hit: "hit-2" },
  grid: { doc: "dark with glowing grid lines (grating)", step: "echo-step", hit: { sound: "door-clang", rate: 1.15 } },
  glow: { doc: "lit from within", step: "solid-step", hit: "door-clang" },
};

// No prototype: a name like "constructor" or "__proto__" is no material.
Object.setPrototypeOf(BUILTIN, null);

/** The ground's sounds (Avara's groundStepSound 160 and GROUNDHITSOUNDID 211). */
export const GROUND = { step: "step", hit: "hit" };

const own = (lv) => (lv && typeof lv.materials === "object" && !Array.isArray(lv.materials) ? lv.materials : {});

/**
 * What a surface's "material" comes to: { name, base, glossy, step, hit, ...look } where
 * look is texture/uv/tint/color/roughness/metalness/opacity/emissive/shader. `ref` is what
 * the level wrote: a name, or { name, texture, uv, tint } (those win over the material's).
 */
export function resolveMaterial(lv, ref) {
  const r = typeof ref === "string" ? { name: ref } : ref && typeof ref === "object" ? ref : {};
  const name = typeof r.name === "string" ? r.name : "panel";
  const has = (o, k) => typeof k === "string" && Object.hasOwn(o, k);
  const mine = has(own(lv), name) ? own(lv)[name] : null;
  const def = mine && typeof mine === "object" ? mine : null;
  const baseName = def ? (has(BUILTIN, def.base) ? def.base : "panel") : has(BUILTIN, name) ? name : "panel";
  const b = BUILTIN[baseName];
  const snd = def?.sound && typeof def.sound === "object" ? def.sound : {};
  const out = { name, base: baseName, custom: !!def, glossy: !!b.glossy, step: snd.step ?? b.step, hit: snd.hit ?? b.hit };
  for (const k of ["color", "texture", "uv", "tint", "roughness", "metalness", "opacity", "emissive", "shader"]) {
    if (def && def[k] !== undefined) out[k] = def[k];
  }
  for (const k of ["texture", "uv", "tint"]) if (r[k] !== undefined) out[k] = r[k];
  // Only the level's own image files: never a URL, a path out of its folder, or another site.
  if (out.texture !== undefined && !isTexture(out.texture)) delete out.texture;
  if (def && (def.roughness !== undefined || def.metalness !== undefined)) out.glossy = true;
  return out;
}

/**
 * Whether a texture names one of the level's own image files ("assets/rust.png",
 * "assets/walls/rust.png"): the only textures a level may use. URLs, absolute paths and
 * ".." never pass, so a level can't make players' browsers fetch from anywhere else.
 */
export const isTexture = (name) => typeof name === "string" && name.length <= 200 && /^assets\/(?:[\w-][\w.-]*\/)*[\w-][\w.-]*\.(png|jpe?g|webp)$/i.test(name) && !name.includes("..");

/** A sound reference as { sound, rate, volume }, or null. */
export function soundRef(s) {
  if (typeof s === "string" && s) return { sound: s, rate: 1, volume: 1 };
  if (s && typeof s === "object" && typeof s.sound === "string") return { sound: s.sound, rate: Number.isFinite(s.rate) ? s.rate : 1, volume: Number.isFinite(s.volume) ? s.volume : 1 };
  return null;
}

/** Every sound a level can play beyond the game's own: its materials', its objects', its placed and ambient ones, and its music. */
export function levelSounds(lv) {
  const out = new Set();
  const add = (s) => { const r = soundRef(s); if (r) out.add(r.sound); };
  for (const b of Object.values(BUILTIN)) { add(b.step); add(b.hit); }
  for (const m of Object.values(own(lv))) if (m?.sound) { add(m.sound.step); add(m.sound.hit); }
  for (const o of lv?.objects ?? []) if (o?.sounds && typeof o.sounds === "object") for (const s of Object.values(o.sounds)) add(s);
  for (const a of [...(lv?.ambience ?? []), ...(lv?.sounds ?? [])]) add(a?.sound);
  add(lv?.music);
  add(GROUND.step); add(GROUND.hit); add(lv?.groundStep);
  return [...out];
}

/** Whether a sound name is a file beside the level rather than one of the game's. */
export const isAsset = (name) => typeof name === "string" && name.length <= 200 && /^assets\/(?:[\w-][\w.-]*\/)*[\w-][\w.-]*\.(wav|mp3|ogg|m4a)$/i.test(name) && !name.includes("..");

// ----- where things are (for the sound of a step or a shot) -----

/** A solid's footprint test, turned or not: { x, z, hw, hd, c, s, y0, top }. */
export function footprint(b) {
  const yaw = ((Number(b.yaw) || 0) * Math.PI) / 180;
  const n = b.sides >= 3 ? Math.min(12, Math.round(b.sides)) : 0;
  const rise = Number(b.rise) || 0, thick = b.thick > 0 ? Number(b.thick) : 0;
  return { x: b.x, z: b.z, hw: b.w / 2, hd: b.d / 2, c: Math.cos(yaw), s: Math.sin(yaw), y0: b.y ?? 0, top: (b.y ?? 0) + b.h, src: b, n, rise, thick };
}

/**
 * A footprint's top at (x, z): its flat top, or a ramp's (the simulation's `slab::ramp`:
 * `h` above `y` at its local −z edge, climbing `rise` to its +z edge).
 */
export function topAt(f, x, z) {
  if (!f.rise) return f.top;
  const lz = (x - f.x) * f.s + (z - f.z) * f.c;
  return f.top + (f.rise * (lz + f.hd)) / (2 * f.hd);
}

/** A prism's corners in its own frame: on the ellipse that fits it, the first on +x. */
const polygon = (f) => Array.from({ length: f.n }, (_, k) => [f.hw * Math.cos((2 * Math.PI * k) / f.n), f.hd * Math.sin((2 * Math.PI * k) / f.n)]);

/** Whether (x, z) is inside a footprint, with `pad` metres to spare. */
export function inside(f, x, z, pad = 0) {
  const dx = x - f.x, dz = z - f.z;
  // World to local: the inverse of x = lx·c + lz·s, z = −lx·s + lz·c.
  const lx = dx * f.c - dz * f.s, lz = dx * f.s + dz * f.c;
  if (!f.n) return Math.abs(lx) <= f.hw + pad && Math.abs(lz) <= f.hd + pad;
  // A convex polygon, corners counter-clockwise: inside every edge, within `pad`.
  const p = polygon(f);
  for (let k = 0; k < f.n; k++) {
    const [ax, az] = p[k], [bx, bz] = p[(k + 1) % f.n];
    const ex = bx - ax, ez = bz - az, len = Math.hypot(ex, ez) || 1;
    if (((lx - ax) * ez - (lz - az) * ex) / len > pad) return false;
  }
  return true;
}

/** The corners of a turned footprint (for bounds). */
export function corners(f) {
  const local = f.n ? polygon(f) : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * f.hw, b * f.hd]);
  return local.map(([lx, lz]) => [f.x + lx * f.c + lz * f.s, f.z - lx * f.s + lz * f.c]);
}
