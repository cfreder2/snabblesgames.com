// The logo's letterforms (brand/logo/logo.js has the same AVARA and NEXT): angular shapes, no font.
// Cap height 10, x from 0; a glyph is { w, outline, hole? (one), holes? (several), keystone? (the A's) }.
// The digits are ours, drawn to match: cut corners, wedge-shaped counters like the E's, and pointed
// ones like the A's notch. The title logo (titlelogo.js) and the respawn countdown (countdown.js) use them.
import * as THREE from "three/webgpu";

export const GLYPHS = {
  A: { w: 9, outline: [[0, 0], [3, 0], [4.5, 4.4], [6, 0], [9, 0], [5.7, 10], [3.3, 10]], keystone: [[3.75, 0], [5.25, 0], [4.5, 2.2]] },
  V: { w: 9, outline: [[3.3, 0], [5.7, 0], [9, 10], [6, 10], [4.5, 5.6], [3, 10], [0, 10]] },
  R: {
    w: 9.2,
    outline: [[0, 0], [2.7, 0], [2.7, 3.7], [4.3, 3.7], [6.3, 0], [9.2, 0], [6.8, 4.3], [8.4, 5.6], [8.4, 8.5], [6.9, 10], [0, 10]],
    hole: [[2.7, 5.9], [2.7, 7.9], [5.4, 7.9], [5.9, 7.4], [5.9, 6.4], [5.4, 5.9]],
  },
  // N E X T are NEXT's, drawn lighter than AVARA (strokes 1.5, not 2.6), with stems cut off square at 45° to a blade
  // and arms that end in points. The title slants them forward (titlelogo.js, slant).
  N: { w: 10, outline: [[0, 1.5], [1.5, 0], [1.5, 8.1], [7.9, 0], [10, 0], [10, 8.5], [8.5, 10], [8.5, 1.9], [2.1, 10], [0, 10]] },
  E: { w: 8.6, outline: [[0, 1.5], [1.5, 0], [8.6, 0], [7.2, 1.4], [1.5, 1.4], [1.5, 4.3], [6.9, 4.3], [6.2, 5.7], [1.5, 5.7], [1.5, 8.6], [7.2, 8.6], [8.6, 10], [0, 10]] },
  X: { w: 10, outline: [[0, 0], [2.1, 0], [5, 3.67], [7.9, 0], [10, 0], [6.05, 5], [10, 10], [7.9, 10], [5, 6.33], [2.1, 10], [0, 10], [3.95, 5]] },
  T: { w: 9.4, outline: [[3.95, 1.5], [5.45, 0], [5.45, 8.6], [8, 8.6], [9.4, 10], [0, 10], [1.4, 8.6], [3.95, 8.6]] },
  0: { w: 8, outline: [[1.6, 0], [6.4, 0], [8, 1.6], [8, 8.4], [6.4, 10], [1.6, 10], [0, 8.4], [0, 1.6]], holes: [[[4, 2.4], [5.4, 4.2], [5.4, 5.8], [4, 7.6], [2.6, 5.8], [2.6, 4.2]]] },
  1: { w: 6, outline: [[2.6, 0], [5.2, 0], [5.2, 10], [3, 10], [0, 7.2], [2.6, 7.2]] },
  2: { w: 8, outline: [[0, 0], [8, 0], [7.3, 2.4], [3.6, 2.4], [8, 6.6], [8, 8.4], [6.4, 10], [1.6, 10], [0, 8.4], [0, 7.2], [2.6, 7.2], [2.6, 7.6], [5.4, 7.6], [5.4, 6.9], [0, 2]] },
  3: { w: 8, outline: [[0, 0], [6.4, 0], [8, 1.6], [8, 8.4], [6.4, 10], [0, 10], [0.7, 7.8], [5.3, 6.6], [1.6, 5.8], [1.1, 4.2], [5.3, 3.4], [0.7, 2.2]] },
  4: { w: 8, outline: [[4.8, 0], [7.4, 0], [7.4, 2.4], [8, 2.4], [8, 4.6], [7.4, 4.6], [7.4, 10], [4.8, 10], [0, 4.6], [0, 2.4], [4.8, 2.4]], holes: [[[3.1, 4.6], [4.8, 4.6], [4.8, 6.6]]] },
  5: { w: 8, outline: [[0, 0], [6.4, 0], [8, 1.6], [8, 5], [6.4, 6.6], [2.6, 6.6], [2.6, 7.6], [7.3, 7.6], [8, 10], [0, 10], [0, 4.2], [5.4, 4.2], [5.4, 2.4], [0, 2.4]] },
  6: { w: 8, outline: [[1.6, 0], [6.4, 0], [8, 1.6], [8, 5], [6.4, 6.6], [2.6, 6.6], [2.6, 7.6], [7.3, 7.6], [8, 10], [1.6, 10], [0, 8.4], [0, 1.6]], holes: [[[2.6, 2.4], [5.4, 2.4], [5.4, 3.6], [4.8, 4.2], [2.6, 4.2]]] },
  7: { w: 8, outline: [[1.6, 0], [4.4, 0], [8, 7.8], [8, 10], [0, 10], [0.7, 7.6], [5, 7.6]] },
  8: { w: 8, outline: [[1.6, 0], [6.4, 0], [8, 1.6], [8, 4.2], [7.2, 5], [8, 5.8], [8, 8.4], [6.4, 10], [1.6, 10], [0, 8.4], [0, 5.8], [0.8, 5], [0, 4.2], [0, 1.6]], holes: [[[2.6, 2.4], [5.4, 2.4], [5.4, 3.6], [4, 4.1], [2.6, 3.6]], [[2.6, 6.4], [4, 5.9], [5.4, 6.4], [5.4, 7.6], [2.6, 7.6]]] },
  9: { w: 8, outline: [[6.4, 10], [1.6, 10], [0, 8.4], [0, 5], [1.6, 3.4], [5.4, 3.4], [5.4, 2.4], [0.7, 2.4], [0, 0], [6.4, 0], [8, 1.6], [8, 8.4]], holes: [[[5.4, 7.6], [2.6, 7.6], [2.6, 6.4], [3.2, 5.8], [5.4, 5.8]]] },
};

/** A THREE.Shape from an outline and its holes (each a list of [x, y]). */
export function shapeOf(points, holes = []) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y)).reverse()));
  return s;
}
/** A glyph's shape, with its hole or holes. */
export const glyphShape = (gl) => shapeOf(gl.outline, gl.holes ?? (gl.hole ? [gl.hole] : []));
/** A glyph slanted forward: x moves right by `s` per unit up (its w is kept, so the spacing is). */
export function slanted(gl, s) {
  if (!s) return gl;
  const f = (pts) => pts.map(([x, y]) => [x + s * (y - 5), y]);
  return { ...gl, outline: f(gl.outline), hole: gl.hole && f(gl.hole), holes: gl.holes?.map(f), keystone: gl.keystone && f(gl.keystone) };
}
