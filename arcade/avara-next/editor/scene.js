// Builds three.js objects for every part of a level, keyed by id, and keeps them in step
// with the level as it changes (only things whose JSON changed are rebuilt).
import * as THREE from "three";
import { CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js"; // Tripo's exports come meshopt-compressed
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { assetUrl } from "./where.js";
import { resolveMaterial } from "./shared/materials.js";
import { parse as parseFormula, toGLSL, checkShader as checkFormulas, paramsFor, GLSL_HELPERS, colourParts } from "./shared/shaderexpr.js";

// The level whose own materials and shaders surfaces resolve against (set on each sync).
let LV = null;

export const TEAM_COLORS = { 0: 0xe8ecf0, 1: 0x149aff, 2: 0xff5a14 };
const teamColor = (t) => TEAM_COLORS[t ?? 0] ?? 0xb38cff;
const ITEM_COLORS = { shields: 0x3fd0ff, energy: 0xffe14a, grenades: 0x8fdc4a, missiles: 0xff7a3a, booster: 0xd36bff, marker: 0xffd700 };
const DEG = Math.PI / 180;
const num = (v, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const col = (c, d) => new THREE.Color(typeof c === "string" && /^#?[0-9a-f]{6}$/i.test(c) ? (c.startsWith("#") ? c : "#" + c) : d);

// ----- shared time for animated shaders -----
export const clock = { t: 0 };
const timeUniform = { value: 0 };
export function tick(dt) { clock.t += dt; timeUniform.value = clock.t; }

// ----- materials: Avara Next's flat colour by default; named materials as procedural textures -----
const texCache = new Map();
function canvasTex(name, draw, size = 128) {
  if (texCache.has(name)) return texCache.get(name);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(name, t);
  return t;
}
const noise = (g, s, k, a) => { for (let i = 0; i < k; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,255,255"},${Math.random() * a})`; g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 3, 1 + Math.random() * 3); } };
const PROC = {
  panel: (g, s) => { g.fillStyle = "#fff"; g.fillRect(0, 0, s, s); g.strokeStyle = "rgba(0,0,0,0.12)"; g.lineWidth = 2; g.strokeRect(1, 1, s - 2, s - 2); },
  concrete: (g, s) => { g.fillStyle = "#f2f2f2"; g.fillRect(0, 0, s, s); noise(g, s, 900, 0.12); },
  metal: (g, s) => { g.fillStyle = "#fff"; g.fillRect(0, 0, s, s); for (let y = 0; y < s; y++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; g.fillRect(0, y, s, 1); } },
  plate: (g, s) => { g.fillStyle = "#eee"; g.fillRect(0, 0, s, s); g.fillStyle = "rgba(0,0,0,0.25)"; for (let y = 8; y < s; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < s; x += 16) { g.save(); g.translate(x, y); g.rotate(0.6); g.fillRect(-5, -1.5, 10, 3); g.restore(); } },
  brick: (g, s) => { g.fillStyle = "#ddd"; g.fillRect(0, 0, s, s); const h = s / 8; for (let r = 0; r < 8; r++) for (let c = -1; c < 4; c++) { g.fillStyle = `hsl(0,0%,${88 + Math.random() * 12}%)`; g.fillRect(c * s / 4 + (r % 2) * s / 8 + 2, r * h + 2, s / 4 - 4, h - 4); } },
  rock: (g, s) => { g.fillStyle = "#e6e6e6"; g.fillRect(0, 0, s, s); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.15})`; g.beginPath(); g.arc(Math.random() * s, Math.random() * s, 3 + Math.random() * 12, 0, 7); g.fill(); } noise(g, s, 600, 0.15); },
  ice: (g, s) => { g.fillStyle = "#fff"; g.fillRect(0, 0, s, s); g.strokeStyle = "rgba(120,180,255,0.35)"; for (let i = 0; i < 10; i++) { g.beginPath(); g.moveTo(Math.random() * s, Math.random() * s); g.lineTo(Math.random() * s, Math.random() * s); g.stroke(); } },
  glass: (g, s) => { g.fillStyle = "#fff"; g.fillRect(0, 0, s, s); g.strokeStyle = "rgba(0,0,0,0.3)"; g.lineWidth = 3; g.strokeRect(0, 0, s, s); },
  wood: (g, s) => { for (let x = 0; x < s; x += s / 6) { g.fillStyle = `hsl(30,20%,${80 + Math.random() * 15}%)`; g.fillRect(x, 0, s / 6, s); g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(x, 0, 1.5, s); } noise(g, s, 400, 0.08); },
  grid: (g, s) => { g.fillStyle = "#222"; g.fillRect(0, 0, s, s); g.strokeStyle = "#fff"; g.lineWidth = 2; g.strokeRect(1, 1, s - 2, s - 2); g.beginPath(); g.moveTo(s / 2, 0); g.lineTo(s / 2, s); g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.globalAlpha = 0.4; g.stroke(); },
  glow: (g, s) => { g.fillStyle = "#fff"; g.fillRect(0, 0, s, s); },
};
const texLoader = new THREE.TextureLoader();

/** A box geometry whose UVs are in metres (textures tile by size), base at y = 0. */
export function boxGeo(w, h, d) {
  const g = new THREE.BoxGeometry(Math.max(w, 1e-3), Math.max(h, 1e-3), Math.max(d, 1e-3));
  g.translate(0, h / 2, 0);
  const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    const [su, sv] = nx > 0.5 ? [d, h] : ny > 0.5 ? [w, d] : [w, h];
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  return g;
}

/** A prism of n sides, base at y 0, its corners on the ellipse that fits w by d, the first on +x (the game's `prism_boxes`). */
export function prismGeo(w, h, d, n) {
  // A cylinder's corners start at thetaStart (sin, cos): π/2 puts the first on +x.
  const c = new THREE.CylinderGeometry(1, 1, Math.max(h, 1e-3), n, 1, false, Math.PI / 2);
  c.scale(Math.max(w, 1e-3) / 2, 1, Math.max(d, 1e-3) / 2);
  c.translate(0, h / 2, 0);
  const g = c.toNonIndexed();
  g.computeVertexNormals();
  return g;
}

/**
 * A ramp (the game's `slab::ramp`): a box, or a prism of `sides`, base at y 0, its top `h`
 * up at its −z edge climbing `rise` to its +z edge, its bottom flat or, with `thick`, that
 * far under the top all the way.
 */
export function rampGeo(w, h, d, rise, thick, sides) {
  const hh = Math.max(h, 1e-3);
  const g0 = sides >= 3 ? prismGeo(w, hh, d, Math.min(12, sides)) : boxGeo(w, hh, d).toNonIndexed();
  const p = g0.attributes.position;
  const D = Math.max(d, 1e-3);
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i), top = h + (rise * (z + D / 2)) / D;
    p.setY(i, p.getY(i) > hh / 2 ? top : thick > 0 ? top - thick : 0);
  }
  g0.computeVertexNormals();
  return g0;
}

const SHADER_FRAG = {
  pulse: `float k = 0.5 + 0.5 * sin(uTime * 6.2832 * uRate); col = mix(base, uColor, k * uStrength * 0.6); emis = uColor * k * uStrength * 0.5;`,
  scroll: `float s = step(0.5, fract(dot(vWorld.xz, normalize(uSpeed + 1e-4)) / max(uWidth * 2.0, 0.01) - uTime * length(uSpeed) / max(uWidth * 2.0, 0.01))); col = mix(base, uColor, s * 0.8);`,
  hologram: `float l = step(0.5, fract(vWorld.y * uLines - uTime * 0.7)); float f = 0.85 + 0.15 * sin(uTime * 37.0); col = uColor * (0.6 + 0.4 * l) * f; emis = col * 0.7; alpha = uOpacity * (0.6 + 0.4 * l);`,
  forcefield: `float edge = pow(1.0 - abs(dot(normalize(vNormalW), normalize(cameraPosition - vWorld))), 2.0); float rip = 0.5 + 0.5 * sin(vWorld.y * 4.0 + uTime * 3.0 * uRate); col = uColor; emis = uColor * (edge + 0.2 * rip); alpha = clamp(uOpacity + edge * 0.6, 0.0, 1.0);`,
  water: `float w = sin(vWorld.x * 1.3 + uTime * uSpeed.x * 4.0) * sin(vWorld.z * 1.1 - uTime * uSpeed.x * 3.0); col = uColor * (0.85 + 0.25 * w); emis = vec3(0.04) * (1.0 + w); alpha = uOpacity;`,
  lava: `float n = sin(vWorld.x * 0.7 + uTime * uSpeed.x * 6.0) + sin(vWorld.z * 0.9 - uTime * uSpeed.x * 5.0) + sin((vWorld.x + vWorld.z) * 1.7 + uTime * uSpeed.x * 3.0); float hot = smoothstep(0.2, 1.8, n); col = mix(uCrust, uColor, hot); emis = uColor * hot * 0.9;`,
  heat: `float k = clamp((vWorld.y - vBase) / max(vHeight, 0.01), 0.0, 1.0); col = mix(base, uColor, k * 0.7); emis = uColor * k * uStrength * 0.6;`,
  flicker: `float r = fract(sin(floor(uTime * uRate) * 91.7) * 4375.5); float on = step(0.3, r); col = mix(base * 0.4, uColor, on); emis = uColor * on * 0.8;`,
};

/** The texture a material tiles (a file, or the named pattern), with its repeat in metres; null if plain. */
function materialMap(m, name) {
  let tex = null;
  if (m.texture) {
    const key = `file:${m.texture}`;
    tex = texCache.get(key);
    if (!tex) {
      tex = texLoader.load(assetUrl(m.texture), (t) => { t.needsUpdate = true; });
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      texCache.set(key, tex);
    }
  } else if (PROC[name] && name !== "glow") tex = canvasTex(name, PROC[name]);
  if (!tex) return null;
  const uv = Array.isArray(m.uv) ? m.uv : [num(m.uv, name === "panel" ? 4 : 2), num(m.uv, name === "panel" ? 4 : 2)];
  return { tex, uv: [uv[0], uv[1] ?? uv[0]] };
}

/**
 * A level's own shader (formulas, shaderexpr.js) as GLSL: the editor's preview of what the
 * game builds as nodes. Null when it doesn't check.
 */
function formulaMaterial(def, use, c, mm, height, turned) {
  if (checkFormulas(def).length) return null;
  const params = paramsFor(def, use);
  const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
  const names = { x: "vWorld.x", y: "vWorld.y", z: "vWorld.z", u: "wuv.x", v: "wuv.y", nx: "n.x", ny: "n.y", nz: "n.z", time: "uTime", height: "hgt", dist: "dist", facing: "facing", base: "base" };
  for (const [k, v] of Object.entries(params)) names[`param:${k}`] = typeof v === "number" ? f(v) : `vec3(${colourParts(v).map(f).join(", ")})`;
  const g = (k) => (def[k] === undefined ? null : toGLSL(parseFormula(def[k], params), names));
  const color = g("color"), emis = g("emissive"), opacity = g("opacity");
  const u = { uTime: timeUniform, uBase: { value: c }, uMap: { value: mm?.tex ?? null }, uHasMap: { value: mm ? 1 : 0 }, uUv: { value: new THREE.Vector2(mm?.uv[0] ?? 1, mm?.uv[1] ?? 1) }, uLightDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() } };
  const transparent = opacity !== null;
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent, depthWrite: !transparent, side: transparent ? THREE.DoubleSide : THREE.FrontSide,
    vertexShader: `varying vec3 vWorld; varying vec3 vNormalW; varying vec3 vLocal; varying vec3 vNormalL; varying float vBase; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; vLocal = position; vNormalL = normal; vNormalW = normalize(mat3(modelMatrix) * normal); vBase = (modelMatrix * vec4(0.0,0.0,0.0,1.0)).y; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uBase; uniform sampler2D uMap; uniform float uHasMap; uniform vec2 uUv; uniform vec3 uLightDir;
      varying vec3 vWorld; varying vec3 vNormalW; varying vec3 vLocal; varying vec3 vNormalL; varying float vBase;
      ${GLSL_HELPERS}
      void main(){
        vec3 n = normalize(vNormalW);
        // Along the surface, in metres: world axes as the game has them, or a turned box's own.
        ${turned ? "vec3 an = abs(vNormalL); vec3 P = vLocal;" : "vec3 an = abs(n); vec3 P = vWorld;"}
        vec2 wuv = an.y > max(an.x, an.z) ? P.xz : (an.x > an.z ? P.zy : P.xy);
        vec3 base = uBase; if (uHasMap > 0.5) base *= texture2D(uMap, wuv / uUv).rgb;
        float hgt = clamp((vWorld.y - vBase) / ${Number(Math.max(height, 0.01)).toFixed(3)}, 0.0, 1.0);
        float dist = length(cameraPosition - vWorld);
        float facing = abs(dot(n, normalize(cameraPosition - vWorld)));
        vec3 col = ${color ?? "base"}; vec3 emis = ${emis ?? "vec3(0.0)"}; float alpha = ${opacity ? `clamp(${opacity}, 0.0, 1.0)` : "1.0"};
        float lit = 0.45 + 0.55 * max(dot(n, uLightDir), 0.0); gl_FragColor = vec4(col * lit + emis, alpha);
#include <colorspace_fragment>
      }`,
  });
  mat.userData.shader = use.name;
  return mat;
}

/** A material for a thing: its colour, named material (built-in or the level's own) and texture, and shader. */
export function makeMaterial(color, material, shader, { opacity = 1, base = 0, height = 1, turned = false } = {}) {
  const r = resolveMaterial(LV, material);
  // A level material's colour wins over the thing's.
  if (r.color) color = r.color;
  const c = col(color, "#8a8f99");
  const m = { texture: r.texture, uv: r.uv, tint: r.tint };
  const name = r.base;
  shader = shader ?? r.shader;
  if (shader) {
    const s = typeof shader === "string" ? { name: shader } : shader;
    const mine = LV?.shaders && Object.hasOwn(LV.shaders, s.name) ? LV.shaders[s.name] : null;
    if (mine) {
      const mm = materialMap(m, name);
      if (mm && m.texture) c.set(m.tint ? col(m.tint, "#ffffff") : color ? c : new THREE.Color(0xffffff));
      const fm = formulaMaterial(mine, s, c, mm, height, turned);
      if (fm) return fm;
    }
    const body = SHADER_FRAG[s.name];
    if (body) {
      const u = {
        uTime: timeUniform, uBase: { value: c }, uColor: { value: col(s.color, { pulse: "#ffd040", scroll: "#ffd040", hologram: "#40e0ff", forcefield: "#7cf0ff", water: "#2a6f8f", lava: "#ff6a10", heat: "#ff8030", flicker: "#fff2c0" }[s.name]) },
        uCrust: { value: col(s.crust, "#2a1208") }, uRate: { value: num(s.rate, s.name === "flicker" ? 6 : s.name === "forcefield" ? 1 : 0.5) },
        uStrength: { value: num(s.strength, s.name === "heat" ? 1 : 0.8) }, uOpacity: { value: num(s.opacity, { hologram: 0.45, forcefield: 0.3, water: 0.75 }[s.name] ?? 1) },
        uLines: { value: num(s.lines, 12) }, uWidth: { value: num(s.width, 0.5) }, uSpeed: { value: Array.isArray(s.speed) ? new THREE.Vector2(...s.speed) : new THREE.Vector2(0, num(s.speed, s.name === "water" ? 0.4 : s.name === "lava" ? 0.08 : 1)) },
        uLightDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
        uMap: { value: null }, uHasMap: { value: 0 }, uUv: { value: new THREE.Vector2(1, 1) },
      };
      // The material underneath still shows: its texture or pattern is the base the effect works on.
      const mm = materialMap(m, name);
      if (mm) {
        u.uMap.value = mm.tex; u.uHasMap.value = 1; u.uUv.value.set(mm.uv[0], mm.uv[1]);
        if (m.texture) u.uBase.value = m.tint ? col(m.tint, "#ffffff") : color ? c : new THREE.Color(0xffffff);
      }
      if (s.name === "water" || s.name === "lava") u.uSpeed.value = new THREE.Vector2(num(s.speed, s.name === "water" ? 0.4 : 0.08), 0);
      const transparent = ["hologram", "forcefield", "water"].includes(s.name);
      const mat = new THREE.ShaderMaterial({
        uniforms: u, transparent, depthWrite: !transparent, side: transparent ? THREE.DoubleSide : THREE.FrontSide,
        vertexShader: `varying vec3 vWorld; varying vec3 vNormalW; varying float vBase; varying float vHeight; uniform float uBaseY; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; vNormalW = normalize(mat3(modelMatrix) * normal); vBase = (modelMatrix * vec4(0.0,0.0,0.0,1.0)).y; vHeight = ${Number(height).toFixed(3)}; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform float uTime; uniform vec3 uBase; uniform vec3 uColor; uniform vec3 uCrust; uniform float uRate; uniform float uStrength; uniform float uOpacity; uniform float uLines; uniform float uWidth; uniform vec2 uSpeed; uniform vec3 uLightDir; uniform sampler2D uMap; uniform float uHasMap; uniform vec2 uUv;
          varying vec3 vWorld; varying vec3 vNormalW; varying float vBase; varying float vHeight;
          void main(){ vec3 base = uBase;
            if (uHasMap > 0.5) { vec3 an = abs(vNormalW); vec2 wuv = an.y > max(an.x, an.z) ? vWorld.xz : (an.x > an.z ? vWorld.zy : vWorld.xy); base *= texture2D(uMap, wuv / uUv).rgb; } vec3 col = base; vec3 emis = vec3(0.0); float alpha = 1.0; ${body}
            float lit = 0.45 + 0.55 * max(dot(normalize(vNormalW), uLightDir), 0.0); gl_FragColor = vec4(col * lit + emis, alpha);
#include <colorspace_fragment>
          }`,
      });
      mat.userData.shader = s.name;
      return mat;
    }
  }
  if (Number.isFinite(r.opacity)) opacity = Math.min(opacity, r.opacity);
  const params = { color: c, transparent: opacity < 1, opacity };
  let mat;
  if (r.custom && (r.roughness !== undefined || r.metalness !== undefined)) mat = new THREE.MeshStandardMaterial({ ...params, metalness: r.metalness ?? (name === "metal" ? 0.7 : 0.1), roughness: r.roughness ?? 0.5 });
  else if (name === "metal") mat = new THREE.MeshStandardMaterial({ ...params, metalness: 0.7, roughness: 0.35 });
  else if (name === "glass" || name === "ice") mat = new THREE.MeshStandardMaterial({ ...params, metalness: 0.1, roughness: name === "ice" ? 0.25 : 0.05, transparent: true, opacity: Math.min(opacity, name === "ice" ? 0.8 : 0.35), depthWrite: false });
  else if (name === "glow") mat = new THREE.MeshLambertMaterial({ ...params, emissive: c, emissiveIntensity: 0.9 });
  else if (name === "grid") mat = new THREE.MeshLambertMaterial({ ...params, emissive: c, emissiveIntensity: 0.5 });
  else mat = new THREE.MeshLambertMaterial(params);
  const mm = materialMap(m, name);
  if (m.texture) { if (m.tint) mat.color = col(m.tint, "#ffffff"); else if (!color) mat.color = new THREE.Color(0xffffff); }
  if (mm) {
    const t = mm.tex.clone();
    t.repeat.set(1 / mm.uv[0], 1 / mm.uv[1]);
    t.needsUpdate = true;
    mat.map = t;
    if (name === "grid") mat.emissiveMap = t;
  }
  if (r.emissive && mat.emissive) { mat.emissive = col(r.emissive, "#000000"); mat.emissiveIntensity = 1; }
  if (opacity < 1) mat.depthWrite = opacity > 0.6;
  return mat;
}

// ----- prop primitives (1 m across, base at y = 0) -----
function primitive(name) {
  let g;
  switch (name) {
    case "cylinder": g = new THREE.CylinderGeometry(0.5, 0.5, 1, 32); g.translate(0, 0.5, 0); break;
    case "cone": g = new THREE.ConeGeometry(0.5, 1, 32); g.translate(0, 0.5, 0); break;
    case "sphere": g = new THREE.SphereGeometry(0.5, 32, 16); g.translate(0, 0.5, 0); break;
    case "torus": g = new THREE.TorusGeometry(0.375, 0.125, 16, 48); g.rotateX(Math.PI / 2); g.translate(0, 0.125, 0); break;
    case "capsule": g = new THREE.CapsuleGeometry(0.25, 0.5, 8, 16); g.translate(0, 0.5, 0); break;
    case "ring": g = new THREE.RingGeometry(0.3, 0.5, 48); g.rotateX(-Math.PI / 2); g.translate(0, 0.01, 0); break;
    case "plane": g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0.01, 0); break;
    case "pyramid": g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4); g.rotateY(Math.PI / 4); g.translate(0, 0.5, 0); break;
    case "wedge": {
      const s = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(-0.5, 1)]);
      g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); break;
    }
    case "arch": {
      const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(-0.5, 1); s.lineTo(0.5, 1); s.lineTo(0.5, 0); s.lineTo(0.3, 0); s.absarc(0, 0.5, 0.3, 0, Math.PI, false); s.lineTo(-0.3, 0); s.lineTo(-0.5, 0);
      g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 24 }); g.translate(0, 0, -0.5); break;
    }
    case "pipe": {
      const s = new THREE.Shape(); s.absarc(0, 0, 0.5, 0, Math.PI * 2, false); const h = new THREE.Path(); h.absarc(0, 0, 0.38, 0, Math.PI * 2, true); s.holes.push(h);
      g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 32 }); g.rotateX(-Math.PI / 2); break;
    }
    default: g = boxGeo(1, 1, 1);
  }
  return g;
}
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const gltfCache = new Map();
function loadMesh(file) {
  if (!gltfCache.has(file)) gltfCache.set(file, new Promise((res, rej) => gltf.load(assetUrl(file), (g) => res(g.scene), undefined, rej)));
  return gltfCache.get(file);
}

// ----- helpers -----
function edges(geo, color = 0x000000, opacity = 0.35) {
  const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
  l.userData.noPick = true;
  return l;
}
function label(text, cls = "") {
  const d = document.createElement("div");
  d.className = `label3d ${cls}`;
  d.textContent = text;
  const o = new CSS2DObject(d);
  o.userData.noPick = true;
  o.userData.label = true;
  return o;
}
function arrow(len, color, head = 0.6) {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 8), new THREE.MeshBasicMaterial({ color }));
  shaft.rotation.x = Math.PI / 2; shaft.position.z = len / 2;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, head, 12), new THREE.MeshBasicMaterial({ color }));
  tip.rotation.x = Math.PI / 2; tip.position.z = len;
  g.add(shaft, tip);
  return g;
}
function ghostBox(w, h, d, color = 0xffffff) {
  const geo = boxGeo(w, h, d);
  const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineDashedMaterial({ color, dashSize: 0.3, gapSize: 0.2, transparent: true, opacity: 0.7 }));
  l.computeLineDistances();
  l.userData.noPick = true;
  return l;
}
function ringLine(r, color, y = 0.05, dashed = true) {
  const pts = [];
  for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2; pts.push(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r)); }
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  const l = new THREE.Line(g, dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.6, gapSize: 0.4 }) : new THREE.LineBasicMaterial({ color }));
  if (dashed) l.computeLineDistances();
  l.userData.noPick = true;
  return l;
}
function polyline(points, color, dashed = false) {
  const g = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const l = new THREE.Line(g, dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.8, gapSize: 0.5 }) : new THREE.LineBasicMaterial({ color }));
  if (dashed) l.computeLineDistances();
  l.userData.noPick = true;
  return l;
}

const LOGIC = new Set(["counter", "and", "timer", "text", "switch"]);

/** Builds the object for one thing. Its root carries userData.id; pickable meshes carry it too. */
function build(kind, t, lv, opts) {
  const root = new THREE.Group();
  const id = t.id;
  const tag = (o) => { o.traverse((c) => { if (c.isMesh && !c.userData.noPick) c.userData.id = id; }); return o; };
  const type = kind === "object" ? t.type : kind;
  if (kind === "solid") {
    const n = Math.round(num(t.sides));
    const ramp = num(t.rise) || num(t.thick) > 0;
    const geo = ramp
      ? rampGeo(num(t.w), num(t.h), num(t.d), num(t.rise), num(t.thick), n)
      : n >= 3 ? prismGeo(num(t.w), num(t.h), num(t.d), Math.min(12, n)) : boxGeo(num(t.w), num(t.h), num(t.d));
    const m = new THREE.Mesh(geo, makeMaterial(t.color ?? "#8a8f99", t.material, t.shader, { height: num(t.h), turned: !!(num(t.yaw) % 90) }));
    m.castShadow = m.receiveShadow = true;
    root.add(m, edges(geo, 0x000000, t.prop ? 0.15 : 0.35));
    if (t.prop) m.material.opacity = 0, m.material.transparent = true, m.material.depthWrite = false; // a prop's collision box: drawn by its prop
    root.position.set(num(t.x), num(t.y), num(t.z));
    root.rotation.y = num(t.yaw) * DEG; // turned about y, as the game turns it
  } else if (kind === "prop") {
    const holder = new THREE.Group();
    const scale = Array.isArray(t.scale) ? t.scale : [num(t.scale, 1), num(t.scale, 1), num(t.scale, 1)];
    const mat = makeMaterial(t.color ?? "#8a8f99", t.material, t.shader, { height: scale[1] });
    if (typeof t.mesh === "string" && /\.(glb|gltf)$/i.test(t.mesh)) {
      const ph = new THREE.Mesh(boxGeo(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x888888, wireframe: true }));
      holder.add(ph);
      loadMesh(t.mesh).then((sceneObj) => {
        const c = sceneObj.clone(true);
        if (t.color || t.material || t.shader) c.traverse((o) => { if (o.isMesh) o.material = mat; });
        c.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.userData.id = id; } });
        holder.remove(ph);
        holder.add(c);
        opts.onAsync?.();
      }).catch(() => { ph.material.color.set(0xff3333); });
    } else {
      const geo = primitive(t.mesh);
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      holder.add(m);
    }
    holder.scale.set(scale[0], scale[1], scale[2]);
    root.add(holder);
    root.position.set(num(t.x), num(t.y), num(t.z));
    root.rotation.set(num(t.pitch) * DEG, num(t.yaw) * DEG, num(t.roll) * DEG, "YXZ");
  } else if (type === "mover") {
    const origin = Array.isArray(t.path) && t.path.length ? t.path[0] : [num(t.x), num(t.y), num(t.z)];
    const group = new THREE.Group();
    for (const b of t.boxes ?? []) {
      const geo = boxGeo(num(b.w), num(b.h), num(b.d));
      const m = new THREE.Mesh(geo, makeMaterial(b.color ?? "#8a8f99", b.material, b.shader, { height: num(b.h) }));
      m.castShadow = m.receiveShadow = true;
      m.position.set(num(b.x), num(b.y), num(b.z));
      m.userData.box = b.id;
      const e = edges(geo, 0x1a3a50, 0.6); e.position.copy(m.position);
      group.add(m, e);
    }
    group.position.set(origin[0], origin[1], origin[2]);
    root.add(group);
    if (Array.isArray(t.path) && t.path.length > 1) {
      const pts = t.mode === "loop" || t.mode == null ? [...t.path, t.path[0]] : t.path;
      root.add(polyline(pts, 0x7fd8ff, true));
      t.path.forEach((p, i) => {
        const h = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshBasicMaterial({ color: i === 0 ? 0x7fd8ff : 0x3a8fb0 }));
        h.position.set(p[0], p[1], p[2]);
        h.userData.pathPoint = i;
        root.add(h);
        if (i > 0 && opts.selected) for (const b of t.boxes ?? []) {
          const gb = ghostBox(num(b.w), num(b.h), num(b.d), 0x7fd8ff);
          gb.position.set(p[0] + num(b.x), p[1] + num(b.y), p[2] + num(b.z));
          root.add(gb);
        }
      });
    }
    root.add(label(`${t.name ?? id}`, "big"));
    root.children[root.children.length - 1].position.set(origin[0], origin[1] + 3, origin[2]);
  } else {
    const x = num(t.x), z = num(t.z);
    const y = num(t.y, type === "ufo" ? 4 : 0);
    root.position.set(x, y, z);
    const ang = num(t.angle) * DEG;
    switch (type) {
      case "spawn": {
        const c = teamColor(t.team);
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 2.4, 20, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
        body.position.y = 1.2;
        const base = new THREE.Mesh(new THREE.CircleGeometry(0.8, 24), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.6 }));
        base.rotation.x = -Math.PI / 2; base.position.y = 0.03;
        const a = arrow(1.6, c); a.position.y = 0.3; a.rotation.y = ang;
        root.add(body, base, a, ringLine(0.8, c, 2.4, false));
        if (t.on === false) body.material.opacity = 0.07;
        break;
      }
      case "turret": {
        const c = teamColor(t.team ?? 2);
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.8, 16), new THREE.MeshLambertMaterial({ color: 0x3a3f46 }));
        b.position.y = 0.4;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 10), new THREE.MeshLambertMaterial({ color: c }));
        head.position.y = 1.0;
        const barrel = arrow(1.4, c, 0.3); barrel.position.y = 1.0; barrel.rotation.y = ang;
        root.add(b, head, barrel);
        if (opts.selected) root.add(ringLine(num(t.range, 50), c, 0.1));
        break;
      }
      case "ufo": {
        const c = teamColor(t.team ?? 2);
        const disc = new THREE.Mesh(new THREE.SphereGeometry(1.5, 24, 10), new THREE.MeshLambertMaterial({ color: c }));
        disc.scale.y = 0.35;
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xc8e8ff }));
        dome.position.y = 0.3;
        const a = arrow(2.2, c, 0.4); a.rotation.y = ang;
        const stalk = polyline([[0, 0, 0], [0, -y, 0]], 0x666666, true);
        root.add(disc, dome, a, stalk);
        if (opts.selected) { root.add(ringLine(num(t.motion, 25), c, -y + 0.1)); }
        break;
      }
      case "goody": {
        const c = ITEM_COLORS[t.item] ?? 0xffffff;
        const g = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.35 }));
        g.position.y = 0.6;
        g.userData.spin = true;
        root.add(g);
        if (t.on === false) g.material.transparent = true, g.material.opacity = 0.35;
        break;
      }
      case "door":
      case "structure":
      case "crate":
      case "site": {
        const w = num(t.w, 2), h = num(t.h, type === "site" ? 4 : 2), d = num(t.d, 2);
        const geo = boxGeo(w, h, d);
        let mat;
        if (type === "site") mat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.18, depthWrite: false });
        else mat = makeMaterial(t.color ?? (type === "crate" ? "#9b7b4a" : "#8a8f99"), t.material, t.shader, { height: h });
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = m.receiveShadow = type !== "site";
        root.add(m, edges(geo, type === "structure" ? teamColor(t.team ?? 2) : type === "site" ? 0xffa040 : 0x000000, type === "structure" ? 0.9 : 0.5));
        if (type === "crate") { const x1 = edges(new THREE.BoxGeometry(w * 0.98, h * 0.98, d * 0.98).translate(0, h / 2, 0), 0x3a2a10, 0.6); root.add(x1); }
        if ((type === "door" || type === "structure") && (t.dx || t.dy || t.dz)) {
          const gb = ghostBox(w, h, d, type === "door" ? 0xffe080 : 0xff8060);
          gb.position.set(num(t.dx), num(t.dy), num(t.dz));
          root.add(gb, polyline([[0, h / 2, 0], [num(t.dx), h / 2 + num(t.dy), num(t.dz)]], 0xffe080, true));
        }
        if (type === "site") root.add(Object.assign(label(`site ${t.name ?? ""}`.trim(), "big"), { position: new THREE.Vector3(0, h + 0.5, 0) }));
        break;
      }
      case "zone": {
        const h = num(t.h, 4);
        const hurt = t.kill || num(t.damage) > 0;
        const c = hurt ? 0xff3040 : t.flow ? 0x40c0ff : t.pull ? 0xb060ff : t.push ? 0x60ffd0 : 0xffffff;
        const geo = t.r != null ? new THREE.CylinderGeometry(num(t.r), num(t.r), h, 40, 1, true).translate(0, h / 2, 0) : boxGeo(num(t.w, 1), h, num(t.d, 1));
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: t.color && t.flow ? col(t.color) : c, transparent: true, opacity: t.kill ? 0.3 : 0.16, side: THREE.DoubleSide, depthWrite: false }));
        root.add(m, edges(geo, c, 0.8));
        const v = t.flow ?? t.push;
        if (v) { const len = Math.min(6, Math.hypot(v[0], v[2]) + 1); const a = arrow(len, c); a.position.y = 0.2; a.rotation.y = Math.atan2(v[0], v[2]); root.add(a); }
        if (t.on === false) m.material.opacity *= 0.4;
        break;
      }
      case "area": {
        const r = num(t.r, 2), h = num(t.h, 4);
        const geo = new THREE.CylinderGeometry(r, r, h, 32, 1, true).translate(0, h / 2, 0);
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
        root.add(m, ringLine(r, 0xffe14a, 0.05), ringLine(r, 0xffe14a, h));
        break;
      }
      case "teleporter": {
        const r = num(t.r, 2);
        const c = t.goal ? 0xffd700 : 0x40ffb0;
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.15, 40), new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: t.on === false ? 0.05 : 0.5 }));
        pad.position.y = 0.075;
        const a = arrow(r + 0.5, c, 0.4); a.position.y = 0.2; a.rotation.y = ang;
        root.add(pad, a);
        if (num(t.inner) > 0) root.add(ringLine(num(t.inner), c, 0.2, false));
        break;
      }
      case "flag": {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3, 8), new THREE.MeshLambertMaterial({ color: 0xdddddd }));
        pole.position.y = 1.5;
        const fc = t.team === 1 ? 0x5fb4ff : t.team === 2 ? 0xff6a4d : 0xffee55; // team flags in the walkers' liveries
        const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8), new THREE.MeshLambertMaterial({ color: fc, side: THREE.DoubleSide }));
        cloth.position.set(0.6, 2.6, 0);
        root.add(pole, cloth);
        break;
      }
      case "goal": {
        const gc = t.team === 2 ? 0xff6a4d : 0x5fb4ff;
        root.add(ringLine(num(t.r, 3), gc, 0.08, false));
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(num(t.r, 3), num(t.r, 3), 0.06, 40), new THREE.MeshLambertMaterial({ color: gc, emissive: gc, emissiveIntensity: 0.3, transparent: true, opacity: 0.35 }));
        disc.position.y = 0.03;
        root.add(disc);
        break;
      }
      case "bomb": {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 10), new THREE.MeshLambertMaterial({ color: 0x222222, emissive: 0xff2000, emissiveIntensity: 0.2 }));
        b.position.y = 0.45;
        root.add(b);
        break;
      }
      default: {
        const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xff00ff, wireframe: true }));
        root.add(m);
      }
    }
    if (t.ride) root.add(polyline([[0, 0, 0], [0, -0.01, 0]], 0x7fd8ff));
  }
  root.userData.id = id;
  root.userData.kind = kind;
  root.userData.type = type;
  tag(root);
  return root;
}

/** The view of a whole level, kept in step by `sync(lv)`. */
export class LevelView {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = "level";
    scene.add(this.root);
    this.items = new Map(); // id -> { obj, json, kind, t }
    this.extras = new THREE.Group(); // ground, lights, route, lamps, teleporter links
    scene.add(this.extras);
    this.labels = new THREE.Group();
    scene.add(this.labels);
    this.showLabels = false;
    this.selected = new Set();
  }

  /** Brings the view in line with the level; returns ids rebuilt. */
  sync(lv, { selected = this.selected, onAsync } = {}) {
    this.lv = lv;
    LV = lv;
    // A change to the level's own materials or shaders redraws whatever has a look.
    const looks = JSON.stringify([lv.materials ?? null, lv.shaders ?? null]);
    this.selected = selected;
    const seen = new Set();
    const rebuilt = [];
    const consider = (kind, t) => {
      if (kind === "object" && LOGIC.has(t.type)) return;
      const json = JSON.stringify(t);
      const key = json + (selected.has(t.id) ? "*" : "") + (/"(material|shader)"/.test(json) ? looks : "");
      seen.add(t.id);
      const cur = this.items.get(t.id);
      if (cur && cur.json === key) return;
      if (cur) { this.root.remove(cur.obj); dispose(cur.obj); }
      const obj = build(kind, t, lv, { selected: selected.has(t.id), onAsync });
      this.root.add(obj);
      this.items.set(t.id, { obj, json: key, kind, t });
      rebuilt.push(t.id);
    };
    for (const s of lv.solids ?? []) consider("solid", s);
    for (const o of lv.objects ?? []) consider("object", o);
    for (const p of lv.props ?? []) consider("prop", p);
    for (const [id, cur] of this.items) if (!seen.has(id)) { this.root.remove(cur.obj); dispose(cur.obj); this.items.delete(id); }
    this.#extras(lv);
    this.#labels();
    return rebuilt;
  }

  #extras(lv) {
    const key = JSON.stringify([lv.ground, lv.sky, lv.lights, lv.lamps, lv.route, lv.sounds, lv.view, (lv.objects ?? []).filter((o) => o.type === "teleporter").map((o) => [o.x, o.y, o.z, o.group, o.to]), lv.arena]);
    if (key === this.extrasKey) return;
    this.extrasKey = key;
    for (const c of [...this.extras.children]) { this.extras.remove(c); dispose(c); }
    // Lights, as Avara Next lights a box: ambient plus up to four directional lights.
    const L = lv.lights ?? { ambient: { i: 0.4 }, dir: [{ i: 0.4, a: 45, b: 20 }, { i: 0.3, a: 20, b: 200 }] };
    const amb = new THREE.AmbientLight(col(L.ambient?.c, "#ffffff"), num(L.ambient?.i, 0.4) * Math.PI);
    this.extras.add(amb);
    (L.dir ?? []).slice(0, 4).forEach((d, i) => {
      const a = num(d.a, 45) * DEG, b = num(d.b) * DEG;
      const dl = new THREE.DirectionalLight(col(d.c, "#ffffff"), num(d.i, 0.4) * Math.PI);
      dl.position.set(Math.sin(b) * Math.cos(a), Math.sin(a), -Math.cos(b) * Math.cos(a)).multiplyScalar(200);
      if (i === 0) {
        dl.castShadow = true;
        dl.shadow.mapSize.set(2048, 2048);
        const s = dl.shadow.camera; s.left = s.bottom = -150; s.right = s.top = 150; s.far = 600;
        dl.shadow.bias = -0.0005;
      }
      this.extras.add(dl, dl.target);
    });
    this.scene.background = col(lv.sky, "#1a2238");
    const groundMat = new THREE.MeshLambertMaterial({ color: col(lv.ground, "#3a3f35") });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.userData.ground = true;
    this.extras.add(ground);
    this.ground = ground;
    const grid = new THREE.GridHelper(400, 400, 0x000000, 0x000000);
    grid.material.transparent = true; grid.material.opacity = 0.12; grid.position.y = 0.01;
    grid.userData.noPick = true;
    const grid10 = new THREE.GridHelper(400, 40, 0x000000, 0x000000);
    grid10.material.transparent = true; grid10.material.opacity = 0.28; grid10.position.y = 0.012;
    grid10.userData.noPick = true;
    this.grids = [grid, grid10];
    this.extras.add(grid, grid10);
    const axes = new THREE.Group();
    axes.add(polyline([[0, 0.02, 0], [6, 0.02, 0]], 0xff4040), polyline([[0, 0.02, 0], [0, 0.02, 6]], 0x4080ff));
    this.extras.add(axes);
    if (Array.isArray(lv.route) && lv.route.length) this.extras.add(polyline(lv.route, 0xffffff, true));
    for (const [i, l] of (lv.lamps ?? []).entries()) {
      if (!Array.isArray(l.at)) continue;
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.8, 12), new THREE.MeshBasicMaterial({ color: col(l.c, "#ffffff") }));
      m.position.set(...l.at);
      if (Array.isArray(l.to)) { m.lookAt(new THREE.Vector3(...l.to)); m.rotateX(Math.PI / 2); this.extras.add(polyline([l.at, l.to], col(l.c, "#ffffff").getHex(), true)); }
      m.userData.noPick = true;
      this.extras.add(m);
      const sl = new THREE.SpotLight(col(l.c, "#ffffff"), num(l.i, 0.3) * 40, 80, num(l.angle, 0.5), 0.5, 1);
      sl.position.set(...l.at);
      if (Array.isArray(l.to)) sl.target.position.set(...l.to);
      this.extras.add(sl, sl.target);
      if (i > 12) break;
    }
    for (const s of lv.sounds ?? []) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), new THREE.MeshBasicMaterial({ color: 0xa0ffa0, wireframe: true }));
      m.position.set(num(s.x), Math.min(num(s.y, 10), 30), num(s.z));
      m.userData.noPick = true;
      this.extras.add(m);
    }
    // Teleporter groups: dashed links between pads, arrows for one-way.
    const tps = (lv.objects ?? []).filter((o) => o.type === "teleporter");
    for (const a of tps) for (const b of tps) {
      if (a === b) continue;
      const linked = (a.group && a.group === b.group && tps.indexOf(a) < tps.indexOf(b)) || (a.to && a.to === b.group);
      if (linked) this.extras.add(polyline([[num(a.x), num(a.y) + 0.3, num(a.z)], [num(b.x), num(b.y) + 0.3, num(b.z)]], a.to ? 0xffd700 : 0x40ffb0, true));
    }
    if (lv.arena?.min && lv.arena?.max) {
      const [x0, z0] = lv.arena.min, [x1, z1] = lv.arena.max;
      this.extras.add(polyline([[x0, 0.05, z0], [x1, 0.05, z0], [x1, 0.05, z1], [x0, 0.05, z1], [x0, 0.05, z0]], 0xff4040, true));
    }
  }

  setLabels(on, filter = null) { this.showLabels = on; this.labelFilter = filter; this.#labels(); }

  #labels() {
    for (const c of [...this.labels.children]) { this.labels.remove(c); c.element?.remove(); }
    for (const [id, it] of this.items) {
      const sel = this.selected.has(id);
      if (!sel && !this.showLabels) continue;
      if (this.labelFilter && !this.labelFilter(it)) continue;
      if (it.kind === "solid" && !sel) continue;
      if (it.t.prop) continue;
      const box = new THREE.Box3().setFromObject(it.obj, true);
      if (box.isEmpty()) continue;
      const t = it.t;
      const name = t.name ? ` ${t.name}` : t.item ? ` ${t.item}` : t.team ? ` t${t.team}` : "";
      const l = label(`${id} ${it.kind === "object" ? t.type : it.kind}${name}`, sel ? "sel" : "");
      l.position.set((box.min.x + box.max.x) / 2, box.max.y + 0.4, (box.min.z + box.max.z) / 2);
      this.labels.add(l);
    }
  }

  /** Highlights the selection: emissive tint on its meshes. */
  highlight(ids) {
    this.selected = new Set(ids);
    for (const [id, it] of this.items) {
      const on = this.selected.has(id);
      it.obj.traverse((o) => {
        if (!o.isMesh || !o.material || o.userData.noPick) return;
        if (o.material.emissive !== undefined && o.material.isMeshLambertMaterial | o.material.isMeshStandardMaterial) {
          if (o.userData.baseEmissive === undefined) o.userData.baseEmissive = o.material.emissive.getHex();
          o.material.emissive.setHex(on ? 0x1c4a66 : o.userData.baseEmissive);
        }
      });
    }
    this.#labels();
  }

  /** Box round things, for framing. */
  boundsOf(ids) {
    const box = new THREE.Box3();
    for (const id of ids) {
      const it = this.items.get(id) ?? this.items.get(String(id).split(".")[0]);
      if (it) box.expandByObject(it.obj, true);
    }
    return box;
  }

  pickables() {
    const out = [];
    this.root.traverse((o) => { if (o.isMesh && o.userData.id && !o.userData.noPick) out.push(o); });
    return out;
  }

  /** The fine grid only up close (it shimmers far away). */
  gridFor(camera, topZoom = null) {
    if (!this.grids) return;
    const near = topZoom != null ? topZoom < 45 : camera.position.y < 35;
    this.grids[0].visible = near;
    this.grids[1].material.opacity = topZoom != null || camera.position.y < 80 ? 0.28 : 0.12;
  }

  animate(dt) {
    for (const it of this.items.values()) it.obj.traverse((o) => { if (o.userData.spin) o.rotation.y += dt * 1.5; });
  }
}

function dispose(obj) {
  obj.traverse((o) => {
    if (o.element) o.element.remove();
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.map?.dispose?.(); m.dispose(); });
  });
}

export { THREE, mergeGeometries };
