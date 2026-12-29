// The look test's post-processing, in order: ambient occlusion and temporal
// anti-aliasing (high only), bloom, rain on the canopy glass, exposure and tone mapping,
// then a light grade, a vignette and dither on the finished picture. On low it is
// bloom, glass, grade and FXAA. Every stage can be switched off with ?off= to cost it.
// The picture's job is contrast: a lit face comes out the colour and tone the level's
// lights give it (the tone map leaves everything under bright alone), and nothing here
// tints, darkens or greys the whole frame.
import * as THREE from "three/webgpu";
import {
  pass, mrt, output, velocity, vec2, vec3, vec4, float, mix, smoothstep, length, screenUV, screenSize, screenCoordinate, uniform, luminance, convertToTexture,
  toneMapping, sRGBTransferOETF, saturation, floor, fract, sin, cos, atan, step, max, min, abs, interleavedGradientNoise, clamp, getViewPosition,
} from "three/tsl";
import { dangerPaint } from "./danger.js";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { traa } from "three/addons/tsl/display/TRAANode.js";
import { ao } from "three/addons/tsl/display/GTAONode.js";
import { fxaa } from "three/addons/tsl/display/FXAANode.js";
import { T, HIGH, on, hash21, hash22, look } from "./shared.js";

/**
 * Rain on the canopy glass, as a lens: returns how far each pixel's view is bent
 * (`offset`, in screen UV) and where the water is (`water`, 0..1). Three layers: big
 * drops that slide down the glass on the wind leaving a wet trail, and two sizes of
 * beads that sit still, swell and get wiped. Thin in the middle of the view, thick
 * toward the edges, so the fight stays readable.
 */
function glassRain() {
  const aspect = screenSize.x.div(screenSize.y);
  const p = vec2(screenUV.x.mul(aspect), screenUV.y);
  const edge = smoothstep(0.16, 0.62, length(screenUV.sub(0.5).mul(vec2(1, 1.2))));
  const toUV = vec2(float(1).div(aspect), 1);

  // Sliding drops. The wind pushes them across as they run down.
  const lean = vec2(p.x.sub(p.y.mul(0.45)), p.y);
  const grid = vec2(9, 1.7);
  const col = floor(lean.x.mul(grid.x));
  const hc = hash21(vec2(col, 3.1));
  const run = T.mul(hc.mul(0.22).add(0.12)).add(sin(T.mul(1.3).add(hc.mul(40))).mul(0.035));
  const g = vec2(lean.x.mul(grid.x), lean.y.mul(grid.y).sub(run).add(hc.mul(13)));
  const cell = floor(g), n = hash22(cell.add(7.7));
  const st = fract(g).sub(vec2(0.5, 0.62));
  const x = n.x.sub(0.5).mul(0.55).add(sin(lean.y.mul(31).add(n.y.mul(6.28))).mul(0.07));
  const d = vec2(st.x.sub(x).div(grid.x), st.y.div(grid.y)); // from the drop, in view heights
  const R = n.y.mul(0.008).add(0.011);
  const here = step(mix(float(0.86), float(0.42), edge), hash21(cell.add(1.3)));
  const r = length(d.mul(vec2(1, 0.8)));
  const drop = smoothstep(R, R.mul(0.55), r).mul(here);
  // The trail above it: narrow, fading upward, broken into beads.
  const above = d.y.negate();
  const tw = R.mul(0.5).mul(smoothstep(0.3, 0, above).mul(0.7).add(0.3));
  const beads = sin(above.mul(260).add(n.x.mul(20))).mul(0.5).add(0.5);
  const trail = smoothstep(tw, tw.mul(0.3), abs(d.x)).mul(step(0, above)).mul(smoothstep(0.32, 0.02, above)).mul(here).mul(beads.mul(0.6).add(0.4));

  // Still beads, two sizes.
  const bead = (cells, seed, keep) => {
    const q = p.mul(cells).add(seed);
    const c = floor(q), h = hash22(c);
    const dd = fract(q).sub(0.5).sub(h.sub(0.5).mul(0.55));
    const life = fract(hash21(c.add(9.2)).add(T.mul(0.045)));
    const rad = h.x.mul(0.16).add(0.1).mul(smoothstep(0, 0.25, life)).mul(smoothstep(1, 0.9, life));
    const m = smoothstep(rad, rad.mul(0.55), length(dd)).mul(step(keep, h.y));
    return { m, d: dd.div(cells) };
  };
  const b1 = bead(34, 0, mix(float(0.93), float(0.4), edge));
  const b2 = bead(78, 3.7, mix(float(0.9), float(0.42), edge));

  // A drop is a small lens: it shows the scene behind it upside down and squeezed.
  const offset = d.mul(drop).mul(-3.2).add(vec2(d.x, 0).mul(trail).mul(-2.6)).add(b1.d.mul(b1.m).mul(-2.6)).add(b2.d.mul(b2.m).mul(-2.4)).mul(toUV);
  const water = max(max(drop, trail.mul(0.8)), max(b1.m, b2.m.mul(0.8)));
  const rim = max(smoothstep(R.mul(0.6), R, r).mul(drop), smoothstep(0.5, 1, b1.m).oneMinus().mul(b1.m));
  const glint = max(drop.mul(clamp(above.div(R), 0, 1)), b1.m.mul(clamp(b1.d.y.negate().mul(34 * 5), 0, 1)).mul(0.6));
  return { offset, water, rim, glint };
}

/** Snow on the lens: now and then a flake lands near the edge of the view, out of focus
 *  (a soft, uneven blot), and melts in a second or two into a small drop that bends the
 *  view behind it and dries. Few, small, and mostly at the edges. `amount` (the level's
 *  "snow", 0..1) thins it. Returns { offset, water, rim, glint, white }. */
function glassSnow(amount) {
  const aspect = screenSize.x.div(screenSize.y);
  const p = vec2(screenUV.x.mul(aspect), screenUV.y);
  const edge = smoothstep(0.25, 0.68, length(screenUV.sub(0.5).mul(vec2(1, 1.25))));
  const toUV = vec2(float(1).div(aspect), 1);
  const flake = (cells, seed, period, keep) => {
    const q = p.mul(cells).add(seed);
    const c = floor(q), h = hash22(c), h2 = hash22(c.add(5.3));
    const dd = fract(q).sub(0.5).sub(h.sub(0.5).mul(0.5));
    const round = floor(T.div(period).add(h2.x));
    const life = fract(T.div(period).add(h2.x)); // 0 lands, 1 dried
    const here = step(keep, hash21(c.add(round.mul(1.7)))); // a new place each time round
    const r = length(dd.mul(vec2(1, 1.15)));
    const size = h.x.mul(0.06).add(0.09);
    // The flake, out of focus: a soft blot with a ragged edge, gone in the first fifth of its life.
    const ragged = sin(atan(dd.y, dd.x).mul(5).add(h2.y.mul(6.28))).mul(0.18).add(1);
    const blot = smoothstep(size.mul(ragged), size.mul(0.15), r);
    const white = blot.mul(smoothstep(0.22, 0.04, life)).mul(here);
    // The drop it leaves: small, clear, drying smaller.
    const rad = size.mul(0.55).mul(smoothstep(0.04, 0.2, life)).mul(smoothstep(1, 0.5, life));
    const m = smoothstep(rad, rad.mul(0.45), r).mul(here);
    return { white, m, d: dd.div(cells) };
  };
  const k = mix(float(0.995), float(0.93), edge).add(float(1 - Math.min(1, amount)).mul(0.05));
  const f1 = flake(14, 0, 7.5, k), f2 = flake(26, 4.1, 5.5, k);
  const offset = f1.d.mul(f1.m).mul(-1.6).add(f2.d.mul(f2.m).mul(-1.4)).mul(toUV);
  const water = max(f1.m, f2.m.mul(0.8));
  const rim = max(smoothstep(0.5, 1, f1.m).oneMinus().mul(f1.m), smoothstep(0.5, 1, f2.m).oneMinus().mul(f2.m).mul(0.7));
  const glint = f1.m.mul(clamp(f1.d.y.negate().mul(14 * 5), 0, 1)).mul(0.5);
  const white = max(f1.white, f2.white.mul(0.8));
  return { offset, water, rim, glint, white };
}

// `overlay` ({ scene, camera }, optional): the HUD layer (overlay.js), drawn in a pass of its
// own (4× MSAA, cleared to nothing) and laid over the world after the temporal
// anti-aliasing and the water on the glass, so it never smears, jitters or bends, but
// before bloom and the tone map, so its bright edges glow and it sits in the same picture
// as the world.
export function buildPost(renderer, scene, camera, { quality = "high", overlay = null } = {}) {
  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputColorTransform = false; // tone mapping and sRGB happen below, before the grade
  const params = new URLSearchParams(location.search);
  // ?aa=traa|msaa|fxaa|none. High defaults to TRAA, low to FXAA.
  const aa = params.get("aa") ?? (HIGH ? (on("traa") ? "traa" : "none") : on("fxaa") ? "fxaa" : "none");
  const scenePass = pass(scene, camera, aa === "msaa" ? { samples: 4 } : {});
  const exposure = uniform(Number(params.get("exp") ?? 1));
  const useTraa = aa === "traa";
  let col = scenePass.getTextureNode("output");
  const depth = scenePass.getTextureNode("depth");
  let aoPass = null;
  if (useTraa) scenePass.setMRT(mrt({ output, velocity }));
  if (HIGH && on("ao")) {
    // GTAO at half resolution, normals rebuilt from depth, 8 samples; the temporal
    // pass after it hides the noise.
    aoPass = ao(depth, null, camera);
    aoPass.resolutionScale = 0.5;
    aoPass.radius.value = 0.9;
    aoPass.samples.value = 8;
    aoPass.thickness.value = 1.2;
    aoPass.useTemporalFiltering = useTraa;
    col = col.mul(mix(float(1), aoPass.getTextureNode().r, 0.7));
  }
  if (useTraa) col = traa(col, depth, scenePass.getTextureNode("velocity"), camera);
  // A barrage's danger zones, painted on every surface (danger.js): each pixel's world
  // position from the depth buffer.
  if ((look.barrages?.length ?? 0) > 0) {
    const view = getViewPosition(screenUV, depth.sample(screenUV).r, uniform(camera.projectionMatrixInverse));
    const world = uniform(camera.matrixWorld).mul(vec4(view, 1)).xyz;
    col = vec4(col.rgb.add(dangerPaint(world)), 1);
  }
  // Water on the canopy (rain, or snow that melts there) bends the world behind it, not
  // the HUD, which is on the inside: so it comes before the overlay.
  if (on("glass") && (look.rain > 0 || look.scenery === "kiln")) { // the kiln's storm, or a level with rain; a dry crater has none
    const tex = convertToTexture(col);
    const g = glassRain();
    const seen = tex.sample(screenUV.add(g.offset)).rgb;
    col = seen.mul(float(1).sub(g.rim.mul(0.25))).mul(g.water.mul(0.1).add(1)).add(vec3(0.55, 0.7, 1.0).mul(g.glint.mul(0.05)));
  }
  if (on("glass") && look.snow > 0 && look.scenery === "frozen") { // snow that lands on the lens and melts there
    const tex = convertToTexture(col);
    const g = glassSnow(look.snow);
    const seen = tex.sample(screenUV.add(g.offset)).rgb;
    col = mix(seen.mul(float(1).sub(g.rim.mul(0.18))).mul(g.water.mul(0.08).add(1)).add(vec3(0.7, 0.85, 1.0).mul(g.glint.mul(0.06))), vec3(0.88, 0.93, 1.0), g.white.mul(0.55));
  }
  if (overlay) {
    const over = pass(overlay.scene, overlay.camera, { samples: 4 }).getTextureNode("output");
    col = vec4(col.rgb.mul(float(1).sub(over.a)).add(over.rgb), 1); // premultiplied: the target starts clear
  }
  let hdr = col;
  if (on("bloom")) {
    // Only what is brighter than a lit surface blooms: fire, lamps, lit edges, bolts.
    const glow = bloom(col, Number(params.get("bloom") ?? (HIGH ? 0.55 : 0.5)), 0.6, 1.0); // ?bloom=N to try another strength
    hdr = col.add(glow);
  }
  // Exposure, then a tone map that leaves a lit surface exactly as the lights made it:
  // nothing changes below 0.8, and only what is brighter (fire, bolts, glints) rolls off
  // toward white. It is the shoulder of the Khronos neutral tone map without its toe,
  // which pulled every dark colour darker; ACES, which this replaces, darkened the mids
  // and bleached colour. The grade is a touch more colour and a faint vignette; no tint.
  const lit = hdr.rgb.mul(exposure);
  const peak = max(lit.r, max(lit.g, lit.b));
  const rolled = float(1).sub(float(0.04).div(peak.sub(0.6).max(0.2))); // where a peak over 0.8 lands: 0.8 at 0.8, 1 at infinity
  const over = step(0.8, peak);
  const toWhite = float(1).sub(float(1).div(peak.sub(rolled).mul(0.15).add(1))).mul(over);
  let c = mix(lit.mul(mix(float(1), rolled.div(peak.max(1e-4)), over)), vec3(rolled), toWhite);
  if (on("grade")) {
    c = saturation(c, 1.05);
    const v = smoothstep(1.02, 0.45, length(screenUV.sub(0.5).mul(vec2(1.05, 1.25))));
    c = c.mul(mix(float(0.85), float(1), v));
  }
  c = sRGBTransferOETF(clamp(c, 0, 1));
  // Dither: dark gradients band in 8 bits without it.
  c = c.add(interleavedGradientNoise(screenCoordinate).sub(0.5).div(255));
  let out = vec4(c, 1);
  if (aa === "fxaa") out = fxaa(convertToTexture(out));
  pipeline.outputNode = out;
  pipeline.exposure = exposure;
  return pipeline;
}
