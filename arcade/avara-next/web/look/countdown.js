// The respawn countdown (ours): while you're dead, the seconds until you're back, as big 3D digits in the
// logo's letterforms (logofont.js), lit in the level's neon as the logo's NEXT is: a near-white face going to
// the full colour on the bevels and dark accent on the sides. Each new number drops in, then it sways a
// little so it reads as solid. It hangs in the overlay's scene (overlay.js, which post.js lays over the
// world before bloom), so it needs no renderer of its own and the bright face glows.
//
// Under it, the hull you'll come back in: 1 light, 2 medium, 3 heavy (main.js chooseHull), the
// chosen one lit. The scoreboard (modernhud.js) comes up below both once the shatter has played.
import * as THREE from "three/webgpu";
import { Fn, uniform, vec3, mix, pow, abs, dot, normalView } from "three/tsl";
import { GLYPHS, glyphShape } from "./logofont.js";

const DEG = Math.PI / 180;
const DIST = 18.75; // metres ahead of the eye
const HEIGHT = 0.16; // a digit's height, as a share of the view's
const DOWN = 0.17; // its middle, as a share of the view's height down from the top
const HULL_NAMES = ["LIGHT","MEDIUM","HEAVY"];
const GAP = 1.4; // between digits, in glyph units (cap height 10)
const POP = 0.38; // seconds a new number takes to drop in

const easeOutBack = (t) => { const c = 1.7; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };

/** The countdown, in the overlay `{ scene, camera }` (overlay.js). */
export function buildCountdown({ scene, camera }, display) {
  const accent = uniform(new THREE.Color("#ffc23a"));
  const setAccent = (c) => { try { if (c) accent.value.setStyle(c); } catch { /* not a colour */ } };
  setAccent(getComputedStyle(document.documentElement).getPropertyValue("--level-accent").trim());
  addEventListener("avara:accent", (e) => setAccent(e.detail));

  const mat = new THREE.MeshBasicNodeMaterial({ fog: false });
  mat.colorNode = Fn(() => {
    const facing = abs(dot(normalView, vec3(0, 0, 1)));
    const face = mix(vec3(accent), vec3(1, 1, 1), 0.35).mul(1.6);
    return mix(vec3(accent).mul(0.3), face, pow(facing, 3));
  })();
  const geos = new Map();
  const geoOf = (ch) => {
    if (!geos.has(ch)) {
      const gl = GLYPHS[ch];
      const g = new THREE.ExtrudeGeometry(glyphShape(gl), { depth: 2.4, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.38, bevelSegments: 1, curveSegments: 1 });
      g.translate(0, -5, -1.2);
      geos.set(ch, g);
    }
    return geos.get(ch);
  };

  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  let word = null, shown = null, popAt = 0, clock = 0;

  function setText(text) {
    if (word) group.remove(word);
    word = new THREE.Group();
    let x = 0;
    for (const ch of text) {
      const gl = GLYPHS[ch];
      if (!gl) continue;
      const m = new THREE.Mesh(geoOf(ch), mat);
      m.position.x = x;
      word.add(m);
      x += gl.w + GAP;
    }
    const w = x - GAP;
    for (const m of word.children) m.position.x -= w / 2;
    group.add(word);
  }

  /**
   * Each frame. seconds: the whole seconds left to show, or null for none; view: the main camera;
   * hull: the hull you'll come back in (0-2), or null to hide the row; hulls: the ones the
   * level offers (the others aren't shown).
   */
  function update({ dt, seconds, view, hull = null, hulls = [0, 1, 2] }) {
    clock += dt;

    if (hull !== null) {
      const { W,H,scale }=display;
      const width=Math.min(105*scale,W/(hulls.length+1));
      hulls.forEach((id,i)=>{
        const x=W/2+(i-hulls.length/2)*width, y=H*.26;
        const color=id===hull ? "#ffda77" : "#a9cfeb";
        display.plate(x,y,width-3,26*scale,color);
        display.text((id+1)+"   "+HULL_NAMES[id],x+width/2,y+13*scale,14*scale,color,"center",width-16);
      });
    }
    if (seconds === null || seconds === undefined) { group.visible = false; shown = null; return; }
    if (camera.fov !== view.fov || camera.aspect !== view.aspect) { camera.fov = view.fov; camera.aspect = view.aspect; camera.updateProjectionMatrix(); }
    const text = String(seconds);
    if (text !== shown) { setText(text); shown = text; popAt = clock; }
    group.visible = true;
    const halfH = Math.tan((camera.fov * DEG) / 2) * DIST;
    const unit = (HEIGHT * 2 * halfH) / 10;
    const k = Math.min(1, (clock - popAt) / POP), e = easeOutBack(k);
    group.position.set(0, halfH * (1 - 2 * DOWN) + (1 - e) * 1.2 * unit * 10, -DIST);
    group.scale.setScalar(unit * (1.5 - 0.5 * e));
    group.rotation.set(-0.12 + (1 - e) * -0.6, 0.22 * Math.sin(clock * 1.4) + (1 - e) * 0.9, 0);
  }
  return { update };
}
