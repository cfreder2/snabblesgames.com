// A level's own shaders, as data: small formulas over a surface's inputs, never code.
// A level's "shaders" table names them; a surface's "shader" picks one and may set its
// params. Each output is one formula:
//
//   "shaders": { "warning": {
//     "params": { "speed": 1, "stripe": "#ffcc00" },
//     "color": "mix(base, stripe, step(0.5, fract((x + z) * 0.5 - time * speed)))",
//     "emissive": "stripe * 0.3 * (sin(time * 6) > 0)",
//     "opacity": "1"
//   } }
//
// Inputs: x y z (world, metres), u v (along the surface, metres), nx ny nz (its normal),
// time (seconds), height (0 at the bottom of the thing, 1 at its top), dist (metres to
// the camera), facing (1 square to the camera, 0 edge-on), base (the surface's colour), and
// the shader's params (numbers, or "#rrggbb" colours). Functions: sin cos abs floor fract
// sqrt min max pow mod step clamp mix smoothstep noise(a, b) hash(a, b) rgb(r, g, b)
// luma(c). Operators: + - * / ( ), and < > (1 when true, else 0). Colours are "#rrggbb".
// A colour and a number combine part by part.
//
// This module parses and checks a formula and hands it to a backend: the game builds
// three.js TSL nodes from it (extras.js), the level editor GLSL (avara-next-cli keeps a
// copy of this file; its test checks the two match).
//
// Flashing: a formula whose brightness flashes more than 3 times a second is refused
// (WCAG 2.x's general flash threshold: a flash is a pair of opposite changes in relative
// luminance of 0.1 or more where the darker is under 0.8). checkShader evaluates every
// formula that reads `time` on the CPU at sample points, at 60 Hz and at two faster rates
// (so a rate that aliases to nothing at 60 Hz is still seen), and counts the flashes in
// every one-second window.

export const INPUTS = {
  x: "float", y: "float", z: "float", u: "float", v: "float", nx: "float", ny: "float", nz: "float",
  time: "float", height: "float", dist: "float", facing: "float", base: "vec3",
};
const F1 = ["sin", "cos", "abs", "floor", "fract", "sqrt"];
const F2 = ["min", "max", "pow", "mod", "step"];
export const FUNCTIONS = [...F1, ...F2, "clamp", "mix", "smoothstep", "noise", "hash", "rgb", "luma"];
export const OUTPUTS = { color: "vec3", emissive: "vec3", opacity: "float" };
const MAX_LEN = 600, MAX_NODES = 240, MAX_DEPTH = 32;
/** The largest number a formula or a param may hold (a shader computes in 32-bit floats). */
export const MAX_NUMBER = 1e6;
/** At most this many flashes in any one second (WCAG 2.x, 2.3.1). */
export const MAX_FLASHES = 3;

const isColour = (s) => typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s);
export function colourParts(s) {
  const n = parseInt(s.slice(1), 16);
  // sRGB in the file, linear in the shader (as three.js treats a Color).
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return [lin(((n >> 16) & 255) / 255), lin(((n >> 8) & 255) / 255), lin((n & 255) / 255)];
}

function tokens(src) {
  const out = [];
  const re = /\s*(?:(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?)|(#[0-9a-fA-F]{6})|([A-Za-z_][A-Za-z0-9_]*)|(\S))/gy;
  let m;
  while (re.lastIndex < src.length && (m = re.exec(src))) {
    if (m[1] !== undefined) {
      const v = Number(m[1]);
      if (!Number.isFinite(v) || Math.abs(v) > MAX_NUMBER) throw new Error(`the number ${m[1]} is too big: numbers in a formula are at most ${MAX_NUMBER}`);
      out.push({ t: "num", v });
    }
    else if (m[2] !== undefined) out.push({ t: "col", v: m[2] });
    else if (m[3] !== undefined) out.push({ t: "id", v: m[3] });
    else if (m[4] !== undefined) {
      if (!"+-*/(),<>".includes(m[4])) throw new Error(`unexpected "${m[4]}"`);
      out.push({ t: "op", v: m[4] });
    }
  }
  return out;
}

/**
 * Parses and checks `src` against `params` ({ name: number | "#rrggbb" }). Returns the
 * typed tree: { k: "num"|"col"|"in"|"param"|"op"|"neg"|"call", type: "float"|"vec3", ... }.
 * Throws an Error that says what is wrong.
 */
export function parse(src, params = {}) {
  if (typeof src === "number") src = String(src);
  if (typeof src !== "string" || !src.trim()) throw new Error("a formula should be a non-empty string");
  if (src.length > MAX_LEN) throw new Error(`a formula is at most ${MAX_LEN} characters`);
  const ts = tokens(src);
  let i = 0, nodes = 0;
  const peek = () => ts[i], next = () => ts[i++];
  const want = (v) => { const t = next(); if (!t || t.v !== v) throw new Error(`expected "${v}"${t ? ` before "${t.v}"` : " at the end"}`); };
  const node = (n, depth) => {
    if (++nodes > MAX_NODES) throw new Error(`a formula has at most ${MAX_NODES} parts`);
    if (depth > MAX_DEPTH) throw new Error("a formula is nested too deep");
    return n;
  };
  const both = (a, b) => (a === "vec3" || b === "vec3" ? "vec3" : "float");
  function compare(d) {
    let a = sum(d);
    while (peek()?.v === "<" || peek()?.v === ">") {
      const op = next().v, b = sum(d);
      if (a.type !== "float" || b.type !== "float") throw new Error(`"${op}" compares numbers, not colours`);
      a = node({ k: "op", op, a, b, type: "float" }, d);
    }
    return a;
  }
  function sum(d) {
    let a = prod(d);
    while (peek()?.v === "+" || peek()?.v === "-") { const op = next().v, b = prod(d); a = node({ k: "op", op, a, b, type: both(a.type, b.type) }, d); }
    return a;
  }
  function prod(d) {
    let a = unary(d);
    while (peek()?.v === "*" || peek()?.v === "/") { const op = next().v, b = unary(d); a = node({ k: "op", op, a, b, type: both(a.type, b.type) }, d); }
    return a;
  }
  function unary(d) {
    if (peek()?.v === "-") { next(); const a = unary(d + 1); return node({ k: "neg", a, type: a.type }, d); }
    if (peek()?.v === "+") { next(); return unary(d + 1); }
    return atom(d);
  }
  function atom(d) {
    const t = next();
    if (!t) throw new Error("the formula ends too soon");
    if (t.t === "num") return node({ k: "num", v: t.v, type: "float" }, d);
    if (t.t === "col") return node({ k: "col", v: colourParts(t.v), type: "vec3" }, d);
    if (t.v === "(") { const e = compare(d + 1); want(")"); return e; }
    if (t.t !== "id") throw new Error(`unexpected "${t.v}"`);
    const name = t.v;
    if (peek()?.v === "(") {
      next();
      const args = [];
      if (peek()?.v !== ")") {
        args.push(compare(d + 1));
        while (peek()?.v === ",") { next(); args.push(compare(d + 1)); }
      }
      want(")");
      return node(call(name, args), d);
    }
    if (Object.hasOwn(INPUTS, name)) return node({ k: "in", name, type: INPUTS[name] }, d);
    if (params && typeof params === "object" && Object.hasOwn(params, name)) {
      const p = params[name];
      if (typeof p === "number" && Number.isFinite(p) && Math.abs(p) <= MAX_NUMBER) return node({ k: "param", name, type: "float" }, d);
      if (isColour(p)) return node({ k: "param", name, type: "vec3" }, d);
      throw new Error(`param "${name}" should be a number or "#rrggbb"`);
    }
    throw new Error(`unknown name "${name}" (inputs: ${Object.keys(INPUTS).join(" ")}${Object.keys(params).length ? `; params: ${Object.keys(params).join(" ")}` : ""})`);
  }
  function call(name, args) {
    const n = args.length, arity = (k) => { if (n !== k) throw new Error(`${name} takes ${k} argument${k > 1 ? "s" : ""}, not ${n}`); };
    const types = args.map((a) => a.type);
    if (F1.includes(name)) { arity(1); return { k: "call", name, args, type: types[0] }; }
    if (F2.includes(name)) { arity(2); return { k: "call", name, args, type: both(...types) }; }
    switch (name) {
      case "clamp": arity(3); if (types[1] !== "float" || types[2] !== "float") throw new Error("clamp's limits are numbers"); return { k: "call", name, args, type: types[0] };
      case "mix": arity(3); if (types[2] !== "float") throw new Error("mix's third argument is a number from 0 to 1"); return { k: "call", name, args, type: both(types[0], types[1]) };
      case "smoothstep": arity(3); return { k: "call", name, args, type: both(both(types[0], types[1]), types[2]) };
      case "noise": case "hash": arity(2); if (types.some((x) => x !== "float")) throw new Error(`${name} takes two numbers`); return { k: "call", name, args, type: "float" };
      case "rgb": arity(3); if (types.some((x) => x !== "float")) throw new Error("rgb takes three numbers (0 to 1)"); return { k: "call", name, args, type: "vec3" };
      case "luma": arity(1); if (types[0] !== "vec3") throw new Error("luma takes a colour"); return { k: "call", name, args, type: "float" };
      default: throw new Error(`unknown function "${name}" (${FUNCTIONS.join(" ")})`);
    }
  }
  const tree = compare(0);
  if (i < ts.length) throw new Error(`unexpected "${ts[i].v}"`);
  return tree;
}

/**
 * Checks a whole shader definition. Returns a list of problems (empty when it's fine).
 * def: { params?, color?, emissive?, opacity? }.
 */
export function checkShader(def) {
  const errs = [];
  if (!def || typeof def !== "object" || Array.isArray(def)) return ["a shader is an object: { params, color, emissive, opacity }"];
  const params = def.params ?? {};
  if (typeof params !== "object" || Array.isArray(params)) errs.push("params should be an object of numbers and \"#rrggbb\" colours");
  else for (const [k, v] of Object.entries(params)) {
    if (Object.hasOwn(INPUTS, k) || FUNCTIONS.includes(k)) errs.push(`param "${k}" has the name of an input or function`);
    else if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) errs.push(`param "${k}": letters, digits and _ only`);
    else if (!(typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= MAX_NUMBER) && !isColour(v)) errs.push(`param "${k}" should be a number (at most ${MAX_NUMBER}) or "#rrggbb"`);
  }
  let any = false;
  for (const [out, type] of Object.entries(OUTPUTS)) {
    if (def[out] === undefined) continue;
    any = true;
    try {
      const t = parse(def[out], typeof params === "object" ? params : {});
      if (type === "float" && t.type !== "float") errs.push(`${out}: should be a number, and this is a colour`);
    } catch (e) { errs.push(`${out}: ${e.message}`); }
  }
  for (const k of Object.keys(def)) if (!Object.hasOwn(OUTPUTS, k) && k !== "params" && k !== "doc") errs.push(`unknown key "${k}" (color, emissive, opacity, params, doc)`);
  if (!any) errs.push("give at least one of color, emissive, opacity");
  if (!errs.length) { const f = flashing(def, params); if (f) errs.push(f); }
  return errs;
}

// ---------------- evaluating on the CPU (the flash rule) ----------------

const fract = (x) => x - Math.floor(x);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
// The GLSL helpers' hash and value noise (GLSL_HELPERS below), in doubles.
function xHash(x, y) {
  let px = fract(x * 123.34), py = fract(y * 456.21);
  const d = px * (px + 45.32) + py * (py + 45.32);
  px += d; py += d;
  return fract(px * py);
}
function xNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = xHash(ix, iy), b = xHash(ix + 1, iy), c = xHash(ix, iy + 1), e = xHash(ix + 1, iy + 1);
  return (a + (b - a) * fx) + ((c + (e - c) * fx) - (a + (b - a) * fx)) * fy;
}
const lift = (f) => (a, b) => {
  if (Array.isArray(a) || Array.isArray(b)) {
    const A = Array.isArray(a) ? a : [a, a, a], B = Array.isArray(b) ? b : [b, b, b];
    return [f(A[0], B[0]), f(A[1], B[1]), f(A[2], B[2])];
  }
  return f(a, b);
};
const map1 = (f) => (a) => (Array.isArray(a) ? a.map(f) : f(a));
const safe = (v) => (Number.isFinite(v) ? v : 0);
const OPS = {
  "+": lift((a, b) => a + b), "-": lift((a, b) => a - b), "*": lift((a, b) => a * b), "/": lift((a, b) => safe(a / b)),
  ">": (a, b) => (a >= b ? 1 : 0), "<": (a, b) => (b >= a ? 1 : 0),
};
const CALLS = {
  sin: map1(Math.sin), cos: map1(Math.cos), abs: map1(Math.abs), floor: map1(Math.floor), fract: map1(fract), sqrt: map1((x) => safe(Math.sqrt(x))),
  min: lift(Math.min), max: lift(Math.max), pow: lift((a, b) => safe(Math.pow(a, b))), mod: lift((a, b) => safe(a - b * Math.floor(a / b))),
  step: lift((e, x) => (x < e ? 0 : 1)),
  clamp: (a, lo, hi) => map1((x) => Math.min(hi, Math.max(lo, x)))(a),
  mix: (a, b, t) => lift((x, y) => x + (y - x) * t)(a, b),
  smoothstep: (e0, e1, x) => {
    const f = (a, b, v) => { const t = clamp01(safe((v - a) / (b - a))); return t * t * (3 - 2 * t); };
    if (![e0, e1, x].some(Array.isArray)) return f(e0, e1, x);
    const P = (v) => (Array.isArray(v) ? v : [v, v, v]);
    return [0, 1, 2].map((i) => f(P(e0)[i], P(e1)[i], P(x)[i]));
  },
  noise: xNoise, hash: xHash, rgb: (r, g, b) => [r, g, b],
  luma: (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2],
};

/** A tree as a JS function of { inputs, params }: a number, or [r, g, b] (linear). */
export function compile(tree, params = {}) {
  const P = {};
  for (const [k, v] of Object.entries(params ?? {})) P[k] = typeof v === "number" ? v : isColour(v) ? colourParts(v) : 0;
  const go = (n) => {
    switch (n.k) {
      case "num": { const v = n.v; return () => v; }
      case "col": { const v = n.v; return () => v; }
      case "in": { const k = n.name; return (env) => env[k]; }
      case "param": { const v = P[n.name]; return () => v; }
      case "neg": { const a = go(n.a); return (env) => map1((x) => -x)(a(env)); }
      case "op": { const a = go(n.a), b = go(n.b), f = OPS[n.op]; return (env) => f(a(env), b(env)); }
      case "call": { const args = n.args.map(go), f = CALLS[n.name]; return (env) => f(...args.map((g) => g(env))); }
    }
    throw new Error(`bad node ${n.k}`);
  };
  return go(tree);
}

const usesTime = (n) => n.k === "in" ? n.name === "time" : n.k === "neg" ? usesTime(n.a) : n.k === "op" ? usesTime(n.a) || usesTime(n.b) : n.k === "call" ? n.args.some(usesTime) : false;
const lum = (c) => (Array.isArray(c) ? 0.2126 * clamp01(c[0]) + 0.7152 * clamp01(c[1]) + 0.0722 * clamp01(c[2]) : clamp01(c));

// Places on a surface to watch (fixed, so the check gives the same answer everywhere).
const SAMPLES = [
  [0, 0, 0, 0, 0, 0, 1, 0, 0, 5, 1, "#808080"], [3.7, 1.2, -8.1, 1.3, 0.4, 1, 0, 0, 0.5, 12, 0.7, "#ffffff"],
  [-41.3, 6.5, 22.9, 7.9, 2.2, 0, 0, 1, 1, 40, 0.3, "#202020"], [118.6, 2.1, 57.4, 0.25, 0.75, 0, 0, -1, 0.2, 2, 0.9, "#c04030"],
  [-7.25, 0.4, -93.5, 4.5, 3.25, -1, 0, 0, 0.8, 25, 0.5, "#30a060"], [12.5, 9.75, 12.5, 2.5, 1.75, 0, -1, 0, 0.35, 60, 0.15, "#d0d040"],
  [0.33, 0.66, 0.99, 0.1, 0.9, 0.7, 0.7, 0, 0.6, 8, 1, "#4060ff"], [-0.5, 3.3, 7.7, 9.6, 5.1, 0, 0.7, 0.7, 0.05, 90, 0.05, "#000000"],
];
// Sample rates (Hz), start (s), length (s) and how many of the places: 60 Hz as most screens
// show it, two faster, unrelated rates so a flicker on 60 Hz's own beat still shows, and
// 60 Hz again late in a long match.
const PASSES = [[60, 0, 2, 8], [240, 0, 1.25, 3], [173.3, 711.37, 1.25, 3], [60, 1000.5, 1.25, 4]];

/** Flash transitions' times (s) in a luminance series sampled at `hz` from `t0`. */
function transitions(series, hz, t0) {
  const out = [];
  let lo = series[0], hi = series[0], loI = 0, hiI = 0, dir = 0, start = 0, ext = 0, extI = 0;
  const push = (a, b, i) => { if (Math.min(a, b) < 0.8) out.push(t0 + i / hz); };
  for (let i = 1; i < series.length; i++) {
    const v = series[i];
    if (dir === 0) {
      if (v < lo) { lo = v; loI = i; }
      if (v > hi) { hi = v; hiI = i; }
      if (hi - lo >= 0.1) {
        if (hiI > loI) { dir = 1; start = lo; ext = hi; extI = hiI; } else { dir = -1; start = hi; ext = lo; extI = loI; }
      }
    } else if (dir > 0) {
      if (v > ext) { ext = v; extI = i; } else if (ext - v >= 0.1) { push(start, ext, extI); start = ext; ext = v; extI = i; dir = -1; }
    } else if (v < ext) { ext = v; extI = i; } else if (v - ext >= 0.1) { push(start, ext, extI); start = ext; ext = v; extI = i; dir = 1; }
  }
  // The run still going at the end isn't counted: it may not have turned yet.
  return out;
}

/**
 * The most flashes in any one second of a list of transition times sampled at `hz` (a
 * sample's worth of slack, so sampling jitter doesn't push a 3 Hz flash over).
 */
function mostInASecond(times, hz) {
  let best = 0;
  for (let i = 0, j = 0; i < times.length; i++) {
    while (times[i] - times[j] >= 1 - 1.5 / hz) j++;
    best = Math.max(best, i - j + 1);
  }
  return best / 2;
}

/** The most flashes in any one second of a luminance series (0 to 1) sampled at `hz`: what the checks here count, for the renderer's own lights (flash.js). */
export const flashesPerSecond = (series, hz) => mostInASecond(transitions(series, hz, 0), hz);

const flashCache = new Map();

/**
 * Whether a shader's brightness flashes more than MAX_FLASHES times a second, with these
 * params (default its own): a message saying which output and how fast, or null.
 */
export function flashing(def, params = def?.params ?? {}) {
  if (!def || typeof def !== "object") return null;
  const key = JSON.stringify([def.color, def.emissive, def.opacity, params]);
  if (flashCache.has(key)) return flashCache.get(key);
  let fns;
  try {
    fns = {};
    for (const out of Object.keys(OUTPUTS)) if (def[out] !== undefined) {
      const tree = parse(def[out], params);
      fns[out] = { f: compile(tree, params), timed: usesTime(tree) };
    }
  } catch { return null; } // a formula that doesn't parse is reported by checkShader
  let verdict = null;
  if (Object.values(fns).some((x) => x.timed)) {
    let worst = 0, which = "";
    for (const [hz, t0, secs, places] of PASSES) {
      for (const s of SAMPLES.slice(0, places)) {
        const [x, y, z, u, v, nx, ny, nz, height, dist, facing, base] = s;
        const env = { x, y, z, u, v, nx, ny, nz, height, dist, facing, base: colourParts(base), time: 0 };
        const n = Math.round(hz * secs);
        const series = { color: [], emissive: [], opacity: [], dark: [], light: [] };
        for (let i = 0; i <= n; i++) {
          env.time = t0 + i / hz;
          const c = fns.color ? lum(fns.color.f(env)) : lum(env.base);
          const e = fns.emissive ? lum(fns.emissive.f(env)) : 0;
          const o = fns.opacity ? clamp01(fns.opacity.f(env)) : 1;
          const total = clamp01(c + e);
          series.color.push(c); series.emissive.push(e); series.opacity.push(o);
          // Seen through: over a black and over a white background.
          series.dark.push(total * o); series.light.push(total * o + (1 - o));
        }
        for (const [k, ser] of Object.entries(series)) {
          if ((k === "color" && !fns.color?.timed) || (k === "emissive" && !fns.emissive?.timed) || (k === "opacity" && !fns.opacity?.timed)) continue;
          const f = mostInASecond(transitions(ser, hz, t0), hz);
          if (f > worst) { worst = f; which = k === "dark" || k === "light" ? (fns.opacity?.timed ? "opacity" : fns.emissive?.timed ? "emissive" : "color") : k; }
        }
        if (worst > MAX_FLASHES) break;
      }
      if (worst > MAX_FLASHES) break;
    }
    if (worst > MAX_FLASHES) verdict = `${which}: its brightness flashes about ${Math.floor(worst)} times a second, and more than ${MAX_FLASHES} is refused (flashing can cause seizures). Slow its time terms down (a strobe or flicker at 3 Hz or less, e.g. time * 3), or soften it so the brightness changes by less than a tenth`;
  }
  if (flashCache.size > 500) flashCache.clear();
  flashCache.set(key, verdict);
  return verdict;
}

/**
 * A surface's params over the shader's own: { name, ...overrides } as a level writes it.
 * Overrides that would make it flash (or aren't finite) are dropped: the shader's own
 * params are used instead.
 */
export function paramsFor(def, use) {
  const own = { ...(def.params ?? {}) };
  const out = { ...own };
  let changed = false;
  if (use && typeof use === "object") for (const k of Object.keys(out)) {
    const v = use[k];
    if (v === undefined || typeof v !== typeof out[k]) continue;
    if (typeof v === "number" && !(Number.isFinite(v) && Math.abs(v) <= MAX_NUMBER)) continue;
    if (typeof v === "string" && !isColour(v)) continue;
    if (v !== out[k]) { out[k] = v; changed = true; }
  }
  if (changed && flashing(def, out)) return own;
  return out;
}

/**
 * Builds a tree with a backend: { num(v), col([r,g,b]), input(name), param(name, type),
 * op(op, a, b, ta, tb, type), neg(a), call(name, args, types, type), splat(a) }.
 */
export function build(tree, be) {
  const go = (n) => {
    switch (n.k) {
      case "num": return be.num(n.v);
      case "col": return be.col(n.v);
      case "in": return be.input(n.name);
      case "param": return be.param(n.name, n.type);
      case "neg": return be.neg(go(n.a), n.type);
      case "op": return be.op(n.op, go(n.a), go(n.b), n.a.type, n.b.type, n.type);
      case "call": return be.call(n.name, n.args.map(go), n.args.map((a) => a.type), n.type);
    }
    throw new Error(`bad node ${n.k}`);
  };
  return go(tree);
}

/** GLSL for a tree (the editor's preview). Inputs and params are GLSL names given by `names`. */
export function toGLSL(tree, names = {}) {
  const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
  const up = (s, t, want) => (t === want ? s : `vec3(${s})`);
  return build(tree, {
    num: f,
    col: (c) => `vec3(${c.map(f).join(", ")})`,
    input: (n) => names[n] ?? n,
    param: (n) => names[`param:${n}`] ?? `p_${n}`,
    neg: (a) => `(-${a})`,
    // a > b is step(b, a): 1 when a ≥ b. a < b is step(a, b).
    op: (op, a, b, ta, tb, type) => (op === ">" ? `step(${b}, ${a})` : op === "<" ? `step(${a}, ${b})` : `(${up(a, ta, type)} ${op} ${up(b, tb, type)})`),
    call: (name, args, types, type) => {
      const A = (i) => up(args[i], types[i], type);
      switch (name) {
        case "mod": return `mod(${A(0)}, ${A(1)})`;
        case "step": return `step(${A(0)}, ${A(1)})`;
        case "min": case "max": case "pow": return `${name}(${A(0)}, ${A(1)})`;
        case "clamp": return `clamp(${args[0]}, ${args[1]}, ${args[2]})`;
        case "mix": return `mix(${A(0)}, ${A(1)}, ${args[2]})`;
        case "smoothstep": return `smoothstep(${A(0)}, ${A(1)}, ${A(2)})`;
        case "noise": return `xNoise(vec2(${args[0]}, ${args[1]}))`;
        case "hash": return `xHash(vec2(${args[0]}, ${args[1]}))`;
        case "rgb": return `vec3(${args.join(", ")})`;
        case "luma": return `dot(${args[0]}, vec3(0.2126, 0.7152, 0.0722))`;
        default: return `${name}(${args[0]})`;
      }
    },
  });
}

/** The GLSL helpers toGLSL's output calls. */
export const GLSL_HELPERS = `
float xHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float xNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(xHash(i), xHash(i + vec2(1.0, 0.0)), f.x), mix(xHash(i + vec2(0.0, 1.0)), xHash(i + vec2(1.0, 1.0)), f.x), f.y); }
`;
