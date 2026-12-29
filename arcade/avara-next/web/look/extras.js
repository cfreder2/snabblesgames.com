// What a level can say about its look beyond flat colour, all of it render-only (the
// simulation never reads it; it only changes the level's hash, as `lights` does):
//   - `material` on a solid, crate or mover box: a named surface, optionally with a texture
//     from levels/assets/ tiled in metres;
//   - `shader` on the same: a named effect with parameters (pulse, scroll, hologram, …);
//   - `props`: meshes placed and turned freely (built-in primitives, or glTF files in
//     levels/assets/). A prop that collides has a solid tagged "prop": "<id>" kept in step
//     with it by the level editor; that solid is not drawn (the prop is).
// A level may also define its own materials (built on these, materials.js) and its own
// shaders as formulas (shaderexpr.js): data, checked and built here, never code from the
// level. docs/LEVELS.md, "Materials, shaders and props".
import * as THREE from "three/webgpu";
import {
  attribute, float, vec2, vec3, sin, fract, floor as tslFloor, abs, max, min, mix, smoothstep, step, dot, normalize, length,
  positionWorld, positionLocal, normalWorld, cameraPosition, texture, select, uniform, cos, sqrt, pow, mod, clamp, wgslFn, glslFn,
} from "three/tsl";
import { resolveMaterial } from "./materials.js";
import { parse as parseFormula, build as buildFormula, checkShader, paramsFor, OUTPUTS } from "./shaderexpr.js";
import { T, noise, hash21, lampSum, look, flashSum, U } from "./shared.js";
import { HOLO_SHIMMER, scrollRate } from "./flash.js";
import { faceDetail, paintFace, rimLight, edgeLines } from "./surface.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js"; // Tripo's exports come meshopt-compressed

const DEG = Math.PI / 180;
const num = (v, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const hex = (c, d) => new THREE.Color(typeof c === "string" && /^#?[0-9a-f]{6}$/i.test(c) ? (c[0] === "#" ? c : "#" + c) : d);
/** A constant colour node (vec3 of a THREE.Color compiles to black, so pass the parts). */
const rgb = (c, d) => { const k = hex(c, d); return vec3(k.r, k.g, k.b); };

// The level whose own materials and shaders surfaces may name (set by useLooks).
let LV = null;
/** Makes `lv`'s "materials" and "shaders" tables the ones surfaces resolve against. */
export function useLooks(lv) { LV = lv; }

/** World-space UVs in metres: each face takes the two axes it lies along. */
function worldUV() {
  const n = abs(normalWorld);
  return select(n.y.greaterThan(max(n.x, n.z)), positionWorld.xz, select(n.x.greaterThan(n.z), positionWorld.zy, positionWorld.xy));
}

const texCache = new Map();
function loadTexture(url) {
  if (!texCache.has(url)) {
    const t = new THREE.TextureLoader().load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    texCache.set(url, t);
  }
  return texCache.get(url);
}

/**
 * A material for a level surface. `base` is a colour node (the box's own colour, from its
 * vertex colours or a constant). `height` is a node from 0 at the bottom of the thing to 1
 * at its top (for heat). `assets` is the URL the level's assets are under.
 */
// Level shaders that can't be drawn here fall back to their plain material (docs/COMMUNITY.md):
// ?plain, or the lost-view reload's "without level shaders" (sessionStorage), skips them all;
// one that throws while it's built, or (checkLevelShaders) doesn't compile on this GPU, is
// replaced by the plain one and reported. ?breakshader=NAME makes one fail, for testing.
const QS = new URLSearchParams(globalThis.location?.search ?? "");
let PLAIN = QS.has("plain");
try { PLAIN ||= globalThis.sessionStorage?.getItem("avaraNext.plainShaders") === "1"; } catch { /* private mode */ }
/** Whether level shaders are skipped on this page. */
export const plainShaders = () => PLAIN;
/** Every level shader that failed on this page: { shader, why, log }. */
export const shaderFailures = [];

export function surfaceMaterial(args) {
  const { material, shader, height = float(0.5), assets, uv = null, face = null, info = null, tint = null, noFormula = false } = args;
  let { base } = args;
  const m0 = resolveMaterial(LV, material);
  const name = m0.base;
  const glossy = m0.glossy;
  const mat = glossy ? new THREE.MeshStandardNodeMaterial() : new THREE.MeshLambertNodeMaterial();
  if (!glossy) mat.setupEnvironment = () => null;
  // A material's own colour wins over the surface's.
  if (m0.color) base = rgb(m0.color, "#8a8f99");
  const uvm = uv ?? worldUV();
  const fade = smoothstep(60, 12, length(positionWorld.sub(cameraPosition))); // detail fades with distance
  let albedo = base;
  let emissive = null;
  const uvScale = Array.isArray(m0.uv) ? vec2(num(m0.uv[0], 2), num(m0.uv[1] ?? m0.uv[0], 2)) : vec2(num(m0.uv, 2));
  if (m0.texture) {
    const tex = loadTexture(new URL(m0.texture, assets).href);
    const tint = m0.tint ? rgb(m0.tint, "#ffffff") : base;
    albedo = texture(tex, uvm.div(uvScale)).rgb.mul(tint);
  } else {
    const p = uvm.div(uvScale.div(2));
    switch (name) {
      case "concrete": albedo = base.mul(noise(uvm.mul(0.35)).r.mul(0.18).add(0.91).mul(mix(float(1), noise(uvm.mul(2.1)).g.mul(0.1).add(0.95), fade))); break;
      case "metal": albedo = base.mul(noise(vec2(uvm.x.mul(0.05), uvm.y.mul(3))).r.mul(0.12).add(0.94)); mat.metalness = 0.65; mat.roughness = 0.35; break;
      case "plate": {
        const c = fract(p.mul(2)).sub(0.5);
        const diamond = step(abs(c.x.add(c.y)).add(abs(c.x.sub(c.y)).mul(3)), 0.35);
        albedo = base.mul(float(0.9).add(diamond.mul(0.18).mul(fade)));
        break;
      }
      case "hull": {
        // Riveted plating, weathered: plates in offset courses, dark seams with rivets
        // along them, each plate its own shade (a few patched in rust), grime streaking
        // down from each seam, and the lower part of the thing dustier.
        const PW = 1.8, PH = 0.9;
        const row = tslFloor(uvm.y.div(PH)), shift = row.mul(PW * 0.5);
        const colI = tslFloor(uvm.x.add(shift).div(PW));
        const pu = fract(uvm.x.add(shift).div(PW)), pv = fract(uvm.y.div(PH));
        const hh = hash21(vec2(colI, row));
        const seam = max(max(step(pu, 0.012), step(float(0.988), pu)), max(step(pv, 0.025), step(float(0.975), pv)));
        // Rivets: round heads 4 cm across, every 0.2 m, just inside each plate's top and bottom seams.
        const du = fract(uvm.x.add(shift).div(0.2)).sub(0.5).mul(0.2);
        const dv = min(abs(pv.sub(0.08)), abs(pv.sub(0.92))).mul(PH);
        const rivet = step(length(vec2(du, dv)), 0.022);
        const rust = vec3(0.55, 0.33, 0.2);
        let tone = base.mul(hh.mul(0.16).add(0.88));
        tone = mix(tone, base.mul(rust).mul(1.6), step(0.86, hh).mul(0.55));
        // Grime runs down from the seam above: streaks, strongest just below it.
        const streak = noise(vec2(uvm.x.mul(3.1), uvm.y.mul(0.35))).r;
        const run = smoothstep(0.35, 0.75, streak).mul(pv.mul(0.6).add(0.15));
        tone = tone.mul(float(1).sub(run.mul(0.22).mul(fade)));
        tone = mix(tone, tone.mul(vec3(1.08, 1.0, 0.86)), smoothstep(0.6, 0.0, height).mul(0.35)); // dust low down
        albedo = mix(tone, tone.mul(0.55), seam.mul(fade));
        albedo = mix(albedo, base.mul(1.25), rivet.mul(fade));
        mat.metalness = 0.0;
        break;
      }
      case "brick": {
        const row = tslFloor(uvm.y.div(0.25));
        const bu = fract(uvm.x.div(0.5).add(row.mul(0.5))), bv = fract(uvm.y.div(0.25));
        const mortar = max(step(bu, 0.04), step(bv, 0.08));
        const tone = hash21(vec2(tslFloor(uvm.x.div(0.5).add(row.mul(0.5))), row)).mul(0.14).add(0.9);
        albedo = mix(base.mul(tone), base.mul(0.62), mortar.mul(fade));
        break;
      }
      case "snowblock": {
        // An igloo's wall: courses 0.85 m high, each its own block length and offset;
        // narrow joints in blue shadow; each block's face rounded (darker into its edges,
        // lighter toward its top, where the light falls); packed-snow grain; snow on tops.
        const CH = 0.85, row = tslFloor(uvm.y.div(CH));
        const len = hash21(vec2(row, 3.7)).mul(0.8).add(1.3), off = hash21(vec2(row, 9.1)).mul(len);
        const cu = uvm.x.add(off).div(len), colI = tslFloor(cu), fu = fract(cu), fv = fract(uvm.y.div(CH));
        const near = min(min(fu, float(1).sub(fu)).mul(len), min(fv, float(1).sub(fv)).mul(CH));
        const joint = float(1).sub(smoothstep(0.012, 0.04, near));
        const round = smoothstep(0.0, 0.3, near).pow(0.6);
        const tone = hash21(vec2(colI, row)).mul(0.07).add(0.95);
        const grain = noise(uvm.mul(2.7)).r.mul(0.05).add(noise(uvm.mul(0.4)).g.mul(0.06)).add(0.92);
        const face = base.mul(tone).mul(grain).mul(mix(float(0.68), float(1), round)).mul(mix(float(0.86), float(1.06), fv.pow(0.7)));
        albedo = mix(face, base.mul(vec3(0.5, 0.62, 0.78)), joint.mul(fade.mul(0.6).add(0.4)));
        if (face && info && tint) {
          // Laid as real blocks (level.js layBlocks): hot 2 is a block, shaded from its own
          // face (rounded into its edges, lit toward its top, its own tone); hot 3 is the
          // box behind, seen only in the joints, in blue shadow.
          const fu2 = face.x, fv2 = face.y, W2 = face.z, H2 = face.w;
          const edge = min(min(fu2, W2.sub(fu2)), min(fv2, H2.sub(fv2)));
          const rnd = smoothstep(0.0, 0.22, edge).pow(0.55);
          const lit = mix(float(0.88), float(1.05), clamp(fv2.div(max(H2, 0.01)), 0, 1).pow(0.8));
          const dents = noise(uvm.mul(1.9)).r.mul(0.07).add(0.95);
          const block = tint.mul(grain).mul(dents).mul(mix(float(0.62), float(1), rnd)).mul(lit);
          const isJoint = step(2.5, info.w), isBlock = step(1.5, info.w).sub(isJoint);
          albedo = mix(albedo, block, isBlock);
          albedo = mix(albedo, base.mul(vec3(0.66, 0.75, 0.86)).mul(noise(uvm.mul(3.3)).g.mul(0.12).add(0.9)), isJoint);
        }
        // Snow lies on the tops; a ramp's slope is trodden, so its blocks show through.
        const onSlope = info ? step(4.5, info.y) : float(0);
        const topSnow = smoothstep(0.55, 0.8, normalWorld.y).mul(float(1).sub(onSlope.mul(0.8)));
        albedo = mix(albedo, vec3(0.97, 0.985, 1.0).mul(noise(uvm.mul(1.3)).b.mul(0.06).add(0.95)), topSnow);
        // Snow scatters light inside it: its shade is blue-white, never grey; and it glints.
        const glintCell = tslFloor(uvm.mul(26).add(normalWorld.mul(7).xz)), gh = hash21(glintCell);
        const glint = step(0.985, gh).mul(sin(dot(normalize(positionWorld.sub(cameraPosition)), vec3(gh.mul(40), 13.1, gh.mul(-23))).mul(9)).max(0).pow(6)).mul(fade);
        emissive = albedo.mul(vec3(0.16, 0.22, 0.3)).add(vec3(0.85, 0.92, 1.0).mul(glint.mul(0.7)));
        break;
      }
      case "rock": albedo = base.mul(noise(uvm.mul(0.21)).r.mul(0.28).add(0.82)).mul(noise(uvm.mul(0.9)).b.mul(0.14).add(0.93)); break;
      case "ice": {
        // Solid ice: it's cover, so it reads as cover. Opaque (it was see-through, and a
        // face filling the view near a walker turned the screen milky white), deep blue in
        // each face's middle as thick ice is, paler toward the bright bevelled edges, a few
        // thin fracture lines and strings of bubbles inside, frost creeping up from the foot.
        // It casts a shadow like anything solid.
        mat.metalness = 0.05; mat.roughness = 0.07;
        if (!face) { albedo = base.mul(vec3(0.62, 0.82, 0.95)); break; }
        const fu = face.x, fv = face.y, W = face.z, H = face.w;
        const edge = min(min(fu, W.sub(fu)), min(fv, H.sub(fv)));
        const rim = smoothstep(0.14, 0.0, edge);
        const core = smoothstep(0.05, min(W, H).mul(0.42), edge);
        // Up close the lines step back: a face filling the view is the block, not a web of white.
        const near = smoothstep(1.5, 5, length(positionWorld.sub(cameraPosition)));
        const q = vec2(fu, fv).add(W.mul(1.37)).add(H.mul(0.61)); // each face of its own size its own veils
        const veil = smoothstep(0.018, 0.0, abs(noise(q.mul(0.16)).r.sub(0.5))).mul(0.4)
          .add(smoothstep(0.012, 0.0, abs(noise(q.mul(0.47).add(3.1)).g.sub(0.5))).mul(0.3).mul(fade)).mul(near.mul(0.6).add(0.4));
        const bc = q.mul(2.6), bi = tslFloor(bc), bh = hash21(bi), bh2 = hash21(bi.add(17.3));
        const bd = length(fract(bc).sub(vec2(bh, bh2).mul(0.6).add(0.2)));
        const bubble = smoothstep(bh2.mul(0.05).add(0.03), bh2.mul(0.05).add(0.01), bd).mul(step(0.62, bh.add(core.mul(0.25)))).mul(fade).mul(0.6);
        const frost = smoothstep(0.9, 0.0, fv.add(noise(q.mul(0.9)).b.mul(0.5)));
        const deep = base.mul(vec3(0.34, 0.56, 0.74)), pale = base.mul(vec3(0.78, 0.93, 1.0));
        albedo = mix(pale, deep, core.mul(0.8));
        albedo = mix(albedo, vec3(0.86, 0.93, 0.98), max(max(veil, bubble), frost.mul(0.6)));
        albedo = mix(albedo, vec3(0.97, 0.99, 1.0), rim.mul(0.85));
        // Light scattered inside: a faint glow from within, most at the edges where it's thin.
        emissive = base.mul(vec3(0.05, 0.1, 0.14)).mul(float(1).sub(core).mul(0.6).add(0.4)).add(vec3(0.5, 0.7, 0.85).mul(rim.mul(0.16)));
        if (look.scenery === "frozen") emissive = emissive.add(flashSum(positionWorld, normalWorld, float(1).sub(frost)).mul(mix(vec3(0.8, 0.95, 1.0), vec3(1), rim)).mul(0.6));
        mat.roughnessNode = mix(float(0.05), float(0.5), max(frost, rim.mul(0.4)));
        break;
      }
      case "glass": albedo = base; mat.metalness = 0.1; mat.roughness = 0.03; mat.transparent = true; mat.opacity = 0.35; mat.depthWrite = false; break;
      case "wood": albedo = base.mul(sin(uvm.x.mul(9).add(noise(uvm.mul(vec2(0.4, 0.05))).r.mul(6))).mul(0.06).add(0.95)).mul(float(1).sub(step(fract(uvm.x.div(0.3)), 0.03).mul(0.25).mul(fade))); break;
      case "grid": {
        const g = fract(uvm.div(uvScale.div(2)));
        const line = max(step(g.x, 0.03), step(g.y, 0.03));
        albedo = mix(vec3(0.06), base, line);
        emissive = base.mul(line).mul(0.8);
        break;
      }
      case "glow": emissive = base.mul(0.9); break;
      default: break;
    }
  }
  // A level material's own numbers.
  if (glossy) {
    if (Number.isFinite(m0.roughness)) mat.roughness = Math.max(0, Math.min(1, m0.roughness));
    if (Number.isFinite(m0.metalness)) mat.metalness = Math.max(0, Math.min(1, m0.metalness));
  }
  if (Number.isFinite(m0.opacity) && m0.opacity < 1) { mat.transparent = true; mat.opacity = Math.max(0, m0.opacity); mat.depthWrite = m0.opacity > 0.6; }
  if (m0.emissive) emissive = (emissive ?? vec3(0)).add(rgb(m0.emissive, "#000000"));
  // Effects: the surface's shader, else its material's.
  const s = typeof (shader ?? m0.shader) === "string" ? { name: shader ?? m0.shader } : shader ?? m0.shader;
  const mine = s?.name && LV?.shaders && typeof LV.shaders === "object" ? LV.shaders[s.name] : null;
  if (mine && typeof mine === "object" && !PLAIN && !noFormula) {
    let out = null;
    try {
      out = formulaShader(mine, s, { albedo, height, uvm });
      if (out && QS.get("breakshader") === s.name) out.color = brokenNode();
    } catch (e) {
      shaderFailures.push({ shader: s.name, why: "built", log: String(e?.message ?? e) });
      console.error(`level shader "${s.name}" didn't build; drawn plain:`, e);
    }
    if (out) {
      // checkLevelShaders compiles it before the match and puts this back if it fails.
      mat.userData.levelShader = s.name;
      mat.userData.plain = () => surfaceMaterial({ ...args, noFormula: true });
      albedo = out.color ?? albedo;
      if (out.emissive) emissive = (emissive ?? vec3(0)).add(out.emissive);
      if (out.opacity) { mat.transparent = true; mat.depthWrite = false; mat.opacityNode = clamp(out.opacity, 0, 1); }
    }
  } else if (s?.name) {
    const col = (d) => rgb(s.color, d);
    // At most 3 a second, whatever the level says: faster flashing can cause seizures.
    const rate = Math.min(3, Math.max(0, num(s.rate, s.name === "flicker" ? 3 : s.name === "forcefield" ? 1 : 0.5)));
    switch (s.name) {
      case "pulse": {
        const k = sin(T.mul(Math.PI * 2 * rate)).mul(0.5).add(0.5).mul(num(s.strength, 0.8));
        albedo = mix(albedo, col("#ffd040"), k.mul(0.5));
        emissive = (emissive ?? vec3(0)).add(col("#ffd040").mul(k.mul(0.6)));
        break;
      }
      case "scroll": {
        const sp = Array.isArray(s.speed) ? s.speed : [0, num(s.speed, 1)];
        const len = Math.hypot(sp[0], sp[1]) || 1, w = Math.max(0.01, num(s.width, 0.5));
        const along = dot(positionWorld.xz, vec2(sp[0] / len, sp[1] / len));
        const band = step(0.5, fract(along.div(w * 2).sub(T.mul(scrollRate(len, w))))); // each band past a point is a flash
        albedo = mix(albedo, col("#ffd040"), band.mul(0.85));
        break;
      }
      case "hologram": {
        const lines = step(0.5, fract(positionWorld.y.mul(num(s.lines, 12)).sub(T.mul(0.7))));
        // A faint shimmer, slow and shallow enough not to count as flashing (flash.js).
        const flick = sin(T.mul(Math.PI * 2 * HOLO_SHIMMER.hz)).mul(HOLO_SHIMMER.depth / 2).add(1 - HOLO_SHIMMER.depth / 2);
        albedo = col("#40e0ff");
        emissive = col("#40e0ff").mul(lines.mul(0.35).add(0.45)).mul(flick);
        mat.transparent = true; mat.depthWrite = false; mat.side = THREE.DoubleSide;
        mat.opacityNode = float(num(s.opacity, 0.45)).mul(lines.mul(0.4).add(0.6));
        break;
      }
      case "forcefield": {
        const view = normalize(cameraPosition.sub(positionWorld));
        const edge = float(1).sub(abs(dot(normalWorld, view))).pow(2);
        const rip = sin(positionWorld.y.mul(4).add(T.mul(3 * rate))).mul(0.5).add(0.5);
        albedo = col("#7cf0ff");
        emissive = col("#7cf0ff").mul(edge.add(rip.mul(0.2)));
        mat.transparent = true; mat.depthWrite = false; mat.side = THREE.DoubleSide;
        mat.opacityNode = min(float(num(s.opacity, 0.3)).add(edge.mul(0.6)), 1);
        break;
      }
      case "water": {
        const sp = num(s.speed, 0.4);
        const w = sin(positionWorld.x.mul(1.3).add(T.mul(sp * 4))).mul(sin(positionWorld.z.mul(1.1).sub(T.mul(sp * 3))));
        albedo = col("#2a6f8f").mul(w.mul(0.25).add(0.9));
        emissive = vec3(0.03).mul(w.add(1));
        mat.transparent = true; mat.opacity = num(s.opacity, 0.75);
        break;
      }
      case "lava": {
        const sp = num(s.speed, 0.08);
        const n = sin(positionWorld.x.mul(0.7).add(T.mul(sp * 6))).add(sin(positionWorld.z.mul(0.9).sub(T.mul(sp * 5)))).add(noise(positionWorld.xz.mul(0.08).add(T.mul(sp * 0.2))).r.mul(2));
        const hot = smoothstep(0.6, 2.4, n);
        albedo = mix(rgb(s.crust, "#2a1208"), col("#ff6a10"), hot);
        emissive = col("#ff6a10").mul(hot.mul(0.95));
        break;
      }
      case "heat": {
        const k = height.clamp(0, 1);
        albedo = mix(albedo, col("#ff8030"), k.mul(0.6));
        emissive = (emissive ?? vec3(0)).add(col("#ff8030").mul(k.mul(num(s.strength, 1) * 0.6)));
        break;
      }
      case "flicker": {
        const on = step(0.3, hash21(vec2(tslFloor(T.mul(rate)), 3.7)));
        albedo = mix(albedo.mul(0.4), col("#fff2c0"), on);
        emissive = col("#fff2c0").mul(on.mul(0.8));
        break;
      }
      default: break;
    }
  }
  // A box's own face (level.js's writer): the shared detail (surface.js faceDetail). Panel
  // gets the lot; a surface with its own pattern only the foot's shadow, the lift toward the
  // top, the worn arrises and a top's edge line. Not on see-through or glowing ones; on snow
  // blocks, only on a ramp's slope. Laid over the level's own shader, so a ramp's treads show
  // whatever it's made of.
  const detailed = face && info && !["ice", "glass", "glow", "grid"].includes(name);
  if (detailed) {
    const near = smoothstep(45, 10, length(positionWorld.sub(cameraPosition)));
    const isPanel = name === "panel" && !m0.texture;
    const seed = face.z.mul(1.37).add(face.w.mul(2.11)).add(positionWorld.y.sub(face.y).mul(0.71));
    const painted = !m0.custom && (isPanel || ["metal", "plate", "concrete"].includes(name));
    const fd = faceDetail(face, info.y, near, { seed, panels: float(isPanel ? 1 : 0), plinth: float(isPanel ? 1 : 0).mul(step(info.x, 0.5)), hazard: float(painted ? 1 : 0).mul(step(0.5, info.x)).mul(step(info.x, 1.5)) });
    // Snow blocks have their own shading: on them only a ramp's slope (its treads and lips).
    const k = name === "snowblock" ? step(4.5, info.y) : float(1);
    albedo = mix(albedo, paintFace(mix(albedo.mul(fd.shade), vec3(1), fd.lift.mul(0.5)), albedo, fd), k);
    // The coping round the top of a box nobody can jump onto (level.js boxMaterial's), in the
    // level's trim colour and lit by itself, whatever the box is made of.
    if (look.trim && !mat.transparent) {
      const fu = face.x, fv = face.y, W = face.z, H = face.w, ft = info.y;
      const isT = (k) => step(k - 0.5, ft).mul(step(ft, k + 0.5));
      const edge = min(min(fu, W.sub(fu)), min(fv, H.sub(fv)));
      const coping = info.z.mul(max(isT(2), max(isT(0).mul(step(H.sub(0.16), fv)), isT(1).mul(float(1).sub(step(0.26, edge))))));
      albedo = mix(albedo, vec3(U.trim), coping);
      emissive = (emissive ?? vec3(0)).add(vec3(U.trim).mul(coping.mul(0.85)));
    }
    // Synthwave: every edge drawn in its own colour's light, as neon tubing.
    if (look.scenery === "synthwave" && !mat.transparent) emissive = (emissive ?? vec3(0)).add(albedo.mul(1.4).add(0.05).mul(edgeLines(face, info.y, 0.05)));
  }
  mat.colorNode = albedo;
  let glow = look.lamps.length ? albedo.mul(lampSum(positionWorld, normalWorld)) : null;
  if (detailed && !mat.transparent) glow = (glow ?? vec3(0)).add(rimLight(normalWorld, 0.07));
  if (emissive) glow = glow ? glow.add(emissive) : emissive;
  if (glow) mat.emissiveNode = glow;
  return mat;
}

/** A node that compiles on no GPU (?breakshader): the fallback's test. */
function brokenNode() {
  return QS.has("gl") ? glslFn("vec3 avaraBroken() { return no_such_thing; }")() : wgslFn("fn avaraBroken() -> vec3<f32> { return no_such_thing; }")();
}

/**
 * Before play: compiles each material that carries a level shader, alone, with the scene's
 * lights. One the GPU rejects (or that throws) goes back to its plain material on every mesh
 * that has it. Returns the failures: { shader, why, log }, also kept in shaderFailures.
 */
export async function checkLevelShaders(renderer, scene, camera) {
  const byMat = new Map();
  scene.traverse((o) => { if (o.isMesh && o.material?.userData?.levelShader) (byMat.get(o.material) ?? byMat.set(o.material, []).get(o.material)).push(o); });
  const failed = [];
  for (const [mat, meshes] of byMat) {
    const log = [], prev = THREE.getConsoleFunction();
    THREE.setConsoleFunction((type, msg, ...rest) => {
      if (type === "error") log.push([msg, ...rest].map((x) => (x instanceof Error ? x.message : typeof x === "string" ? x : JSON.stringify(x) ?? String(x))).join(" "));
      if (prev) prev(type, msg, ...rest); else (console[type] ?? console.log)(msg, ...rest);
    });
    const probe = new THREE.Mesh(meshes[0].geometry, mat);
    probe.matrixWorld.copy(meshes[0].matrixWorld);
    try { await renderer.compileAsync(probe, camera, scene); } catch (e) { log.push(String(e?.message ?? e)); }
    THREE.setConsoleFunction(prev);
    if (!log.length) continue;
    const f = { shader: mat.userData.levelShader, why: "compiled", log: log.join("\n").slice(0, 4000) };
    failed.push(f); shaderFailures.push(f);
    const plain = mat.userData.plain();
    for (const m of meshes) m.material = plain;
    mat.dispose();
  }
  return failed;
}

/**
 * A level's own shader (shaderexpr.js) as nodes: { color, emissive, opacity }, each null
 * when not given. A formula that doesn't check is skipped with a console warning, and the
 * surface keeps its material.
 */
function formulaShader(def, use, { albedo, height, uvm }) {
  const errs = checkShader(def);
  if (errs.length) { console.warn(`shader "${use.name}": ${errs.join("; ")}`); return null; }
  const params = paramsFor(def, use);
  const view = normalize(cameraPosition.sub(positionWorld));
  const inputs = {
    x: positionWorld.x, y: positionWorld.y, z: positionWorld.z, u: uvm.x, v: uvm.y,
    nx: normalWorld.x, ny: normalWorld.y, nz: normalWorld.z, time: T, height: float(height),
    dist: length(positionWorld.sub(cameraPosition)), facing: abs(dot(normalWorld, view)), base: albedo,
  };
  const splat = (a, ta, type) => (ta === type ? a : vec3(a));
  const be = {
    num: (v) => float(v),
    col: (c) => vec3(c[0], c[1], c[2]),
    input: (n) => inputs[n],
    param: (n, type) => (type === "vec3" ? rgb(params[n], "#ffffff") : float(params[n])),
    neg: (a) => a.mul(-1),
    op: (op, a, b, ta, tb, type) => {
      if (op === ">") return step(b, a);
      if (op === "<") return step(a, b);
      const A = splat(a, ta, type), B = splat(b, tb, type);
      return op === "+" ? A.add(B) : op === "-" ? A.sub(B) : op === "*" ? A.mul(B) : A.div(B);
    },
    call: (name, args, types, type) => {
      const A = (i) => splat(args[i], types[i], type);
      switch (name) {
        case "sin": return sin(args[0]);
        case "cos": return cos(args[0]);
        case "abs": return abs(args[0]);
        case "floor": return tslFloor(args[0]);
        case "fract": return fract(args[0]);
        case "sqrt": return sqrt(args[0]);
        case "min": return min(A(0), A(1));
        case "max": return max(A(0), A(1));
        case "pow": return pow(A(0), A(1));
        case "mod": return mod(A(0), A(1));
        case "step": return step(A(0), A(1));
        case "clamp": return clamp(args[0], args[1], args[2]);
        case "mix": return mix(A(0), A(1), args[2]);
        case "smoothstep": return smoothstep(A(0), A(1), A(2));
        case "noise": return noise(vec2(args[0], args[1]).mul(0.25)).r; // about one feature a unit, as the editor's xNoise
        case "hash": return hash21(vec2(args[0], args[1]));
        case "rgb": return vec3(args[0], args[1], args[2]);
        case "luma": return dot(args[0], vec3(0.2126, 0.7152, 0.0722));
      }
      throw new Error(name);
    },
  };
  const out = {};
  for (const k of Object.keys(OUTPUTS)) out[k] = def[k] === undefined ? null : buildFormula(parseFormula(def[k], params), be);
  return out;
}

/** The key that groups surfaces sharing one material (a turned box's surface runs along it, so it differs). */
export const surfaceKey = (t) => (t.material || t.shader ? JSON.stringify([t.material ?? null, t.shader ?? null, !!(Number(t.yaw) % 90)]) : null);

/** A material for boxes written by level.js's geometry writer (colour in aColor, height from aFace). */
export function boxSurface(t, assets, { moving = false } = {}) {
  const f = attribute("aFace", "vec4");
  // A box turned off the grid, or one that moves (a mover's, a crate), takes its surface's
  // coordinates from the box itself (aFace: metres along and up each face), so a texture
  // runs along its sides and rides with it instead of sliding over it.
  // A ramp's slope (face type 5) takes the face's own too, so its bricks or plates run up
  // the slope at their true size instead of being stretched along it.
  const info = attribute("aInfo", "vec4");
  const uv = moving || Number(t.yaw) % 90 ? f.xy : select(info.y.greaterThan(4.5), f.xy, worldUV());
  return surfaceMaterial({ material: t.material, shader: t.shader, base: attribute("aColor", "vec3"), height: f.y.div(max(f.w, 0.01)), assets, uv, face: f, info, tint: attribute("aColor", "vec3") });
}

// ----- props -----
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
    case "wedge": { const s = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(-0.5, 1)]); g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); break; }
    case "arch": {
      const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(-0.5, 1); s.lineTo(0.5, 1); s.lineTo(0.5, 0); s.lineTo(0.3, 0); s.absarc(0, 0.5, 0.3, 0, Math.PI, false); s.lineTo(-0.3, 0); s.lineTo(-0.5, 0);
      g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 24 }); g.translate(0, 0, -0.5); break;
    }
    case "pipe": { const s = new THREE.Shape(); s.absarc(0, 0, 0.5, 0, Math.PI * 2, false); const h = new THREE.Path(); h.absarc(0, 0, 0.38, 0, Math.PI * 2, true); s.holes.push(h); g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 32 }); g.rotateX(-Math.PI / 2); break; }
    default: g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0);
  }
  return g;
}

/**
 * Draws the level's props into `group`. Meshes from files arrive when loaded. A prop with
 * `ride` (a mover's name) is carried by that mover: `rideOn(name)` gives { obj, at }, the
 * mover's mesh and its starting origin, and the prop's x, y, z (world, where the mover
 * starts, as for anything that rides) become its place on the mover.
 */
export function buildProps(group, lv, assets, rideOn = () => null) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  for (const p of Array.isArray(lv.props) ? lv.props : []) {
    const root = new THREE.Group();
    const s = Array.isArray(p.scale) ? p.scale : [num(p.scale, 1), num(p.scale, 1), num(p.scale, 1)];
    const holder = new THREE.Group();
    holder.scale.set(s[0], s[1] ?? s[0], s[2] ?? s[0]);
    const mat = surfaceMaterial({ material: p.material, shader: p.shader, base: rgb(p.color, "#8a8f99"), height: positionLocal.y, assets });
    if (typeof p.mesh === "string" && /\.(glb|gltf)$/i.test(p.mesh)) {
      loader.load(new URL(p.mesh, assets).href, (g) => {
        g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (p.color || p.material || p.shader) o.material = mat; } });
        holder.add(g.scene);
      }, undefined, () => {});
    } else {
      const m = new THREE.Mesh(primitive(p.mesh), mat);
      m.castShadow = m.receiveShadow = !mat.transparent;
      holder.add(m);
    }
    root.add(holder);
    const ride = typeof p.ride === "string" ? rideOn(p.ride) : null;
    root.position.set(num(p.x) - (ride ? ride.at[0] : 0), num(p.y) - (ride ? ride.at[1] : 0), num(p.z) - (ride ? ride.at[2] : 0));
    root.rotation.set(num(p.pitch) * DEG, num(p.yaw) * DEG, num(p.roll) * DEG, "YXZ");
    root.name = `prop ${p.name ?? p.mesh}`;
    (ride ? ride.obj : group).add(root);
  }
}
