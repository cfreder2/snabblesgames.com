/* What the ground is made of, under its line: the third of the screen below your feet.
   A world's theme says which (`ground: 'stone'`), and a ground poly may say otherwise
   (`body: 'plate'`; `paving` in the theme is for all that is paved):
     stone   courses of cut blocks, some paler, some cracked      (towers, tombs, workshops)
     rock    facets, broken and close at the top, larger below    (earth, dust, sea floor)
     ice     long clean facets, lit from inside
     plate   steel sheets, seams and rivets, a pipe run through   (silo, factory, station)
     boards  long planks end to end, their grain                  (a house)
   All of it is fixed to the world and made from where it is (no lists kept), fades with depth,
   and only what is on the screen is made. Drawn by draw.js drawGround, clipped to the ground. */
const { floor, ceil, min, max, sin, abs } = Math;
const h2 = (a, b) => { const s = sin(a * 127.1 + b * 311.7) * 43758.5453; return s - floor(s); };
const DEEP = 420;                       // no further down than this
const BANDS = [[0, 70, 1], [70, 160, 0.66], [160, 270, 0.38], [270, DEEP, 0.18]];
const band = d => d < 70 ? 0 : d < 160 ? 1 : d < 270 ? 2 : 3;

// the ground's height along a poly, for x going up
function surface(pts) {
  let i = 0;
  return x => {
    if (x < pts[i][0]) i = 0;
    while (i < pts.length - 2 && pts[i + 1][0] <= x) i++;
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    return bx > ax ? ay + (by - ay) * max(0, min(1, (x - ax) / (bx - ax))) : min(ay, by);
  };
}

export function drawStrata(R, chains, v) {
  const { ctx } = R, T = R.T, L = BANDS.map(() => new Path2D()), lite = BANDS.map(() => new Path2D()), dark = BANDS.map(() => new Path2D()), dots = BANDS.map(() => new Path2D());
  let any = false;
  for (const ch of chains) {
    const p = ch.poly, kind = p.body || (p.paved && T.paving) || T.ground;
    if (!kind || kind === 'none' || p.length < 2) continue;
    const x0 = max(v.x0, p[0][0]), x1 = min(v.x1, p[p.length - 1][0]);
    if (x1 - x0 < 24) continue;
    const at = surface(p), deep = p.under ? min(DEEP, p.under) : DEEP;
    any = true;
    MAKE[kind](at, x0, x1, v, deep, L, lite, dark, dots);
  }
  if (!any) return;
  for (let b = 0; b < BANDS.length; b++) {
    const a = BANDS[b][2];
    ctx.fillStyle = T.groundEdge; ctx.globalAlpha = 0.085 * a; ctx.fill(lite[b]);
    ctx.fillStyle = '#000'; ctx.globalAlpha = 0.26 * a; ctx.fill(dark[b]);
    ctx.strokeStyle = T.groundEdge; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.24 * a; ctx.stroke(L[b]);
    ctx.fillStyle = T.groundCore; ctx.globalAlpha = 0.3 * a; ctx.fill(dots[b]);
  }
  ctx.globalAlpha = 1;
}

const quad = (p, x0, y0, x1, y1) => { p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(x1, y1); p.lineTo(x0, y1); p.closePath(); };
// rows of blocks W by H, each row set off from the last; `each` draws one
function courses(W, H, off, at, x0, x1, v, deep, each) {
  // (each column of the view its own top row: the rows are level, the ground is not)
  let top = 1e9, bot = -1e9;
  for (let x = x0; ; x = min(x1, x + 60)) { const y = at(x); top = min(top, y); bot = max(bot, y); if (x >= x1) break; }
  for (let r = floor(max(top, v.y0) / H); r * H < min(bot + deep, v.y1); r++) {
    const o = (r & 1 ? off : 0) * W + (h2(r, 3) - 0.5) * W * 0.16;
    for (let c = floor((x0 - o) / W); c * W + o < x1; c++) {
      const bx = c * W + o, y = r * H, d = y + H / 2 - at(max(x0, min(x1, bx + W / 2)));
      if (d < -H || d > deep) continue;
      each(bx, y, max(0, d), r, c);
    }
  }
}
const MAKE = {
  stone(at, x0, x1, v, deep, L, lite, dark, dots) {
    courses(118, 46, 0.5, at, x0, x1, v, deep, (x, y, d, r, c) => {
      const b = band(d), k = h2(c, r), g = 3;
      quad(L[b], x + g, y + g, x + 118 - g, y + 46 - g);
      if (k > 0.72) quad(lite[b], x + g, y + g, x + 118 - g, y + 46 - g); else if (k < 0.2) quad(dark[b], x + g, y + g, x + 118 - g, y + 46 - g);
      if (k > 0.44 && k < 0.5) { const l = L[b], u = 30 + 50 * h2(r, c); l.moveTo(x + u, y + g); l.lineTo(x + u - 9, y + 17); l.lineTo(x + u + 5, y + 28); l.lineTo(x + u - 4, y + 46 - g); }
      if (k > 0.6 && k < 0.64) { const m = dots[b]; for (let i = 0; i < 3; i++) m.rect(x + 20 + i * 11, y + 20 + 5 * h2(i, c), 5, 2); }   // (a mason's mark)
    });
  },
  rock(at, x0, x1, v, deep, L, lite, dark, dots) { facets(74, 58, at, x0, x1, v, deep, L, lite, dark, dots, 0.3); },
  ice(at, x0, x1, v, deep, L, lite, dark, dots) { facets(132, 84, at, x0, x1, v, deep, L, lite, dark, dots, 0.5); },
  plate(at, x0, x1, v, deep, L, lite, dark, dots) {
    courses(196, 112, 0.32, at, x0, x1, v, deep, (x, y, d, r, c) => {
      const b = band(d), k = h2(c + 9, r), g = 4, X = x + 196 - g, Y = y + 112 - g;
      const l = L[b]; l.moveTo(x + g + 12, y + g); l.lineTo(X, y + g); l.lineTo(X, Y - 12); l.lineTo(X - 12, Y); l.lineTo(x + g, Y); l.lineTo(x + g, y + g + 12); l.closePath();
      if (k > 0.7) quad(lite[b], x + g, y + g, X, Y); else if (k < 0.25) quad(dark[b], x + g, y + g, X, Y);
      for (const [px, py] of [[x + 20, y + 20], [X - 14, y + 20], [x + 20, Y - 14], [X - 14, Y - 14]]) dots[b].rect(px, py, 3, 3);
      if (k > 0.3 && k < 0.42) for (let i = 0; i < 5; i++) { l.moveTo(x + 62 + i * 15, y + 36); l.lineTo(x + 62 + i * 15, y + 76); }        // a grille
      else if (k > 0.52 && k < 0.62) { l.moveTo(x + g, y + 50); l.lineTo(X, y + 50); l.moveTo(x + g, y + 62); l.lineTo(X, y + 62); quad(l, x + 86, y + 44, x + 102, y + 68); }   // a pipe
    });
  },
  boards(at, x0, x1, v, deep, L, lite, dark, dots) {
    courses(310, 34, 0.37, at, x0, x1, v, deep, (x, y, d, r, c) => {
      const b = band(d), k = h2(c, r + 5), l = L[b];
      l.moveTo(x, y); l.lineTo(x + 310, y); l.moveTo(x, y); l.lineTo(x, y + 34);
      if (k > 0.6) quad(lite[b], x, y, x + 310, y + 34); else if (k < 0.25) quad(dark[b], x, y, x + 310, y + 34);
      const u = 60 + 170 * h2(r, c); l.moveTo(x + u - 40, y + 17); l.quadraticCurveTo(x + u, y + 8 + 6 * k, x + u + 46, y + 18); l.moveTo(x + u - 24, y + 24); l.quadraticCurveTo(x + u + 4, y + 18, x + u + 30, y + 25);
      dots[b].rect(x + 7, y + 9, 2.5, 2.5); dots[b].rect(x + 7, y + 23, 2.5, 2.5);
    });
  },
};
// broken rock: a net of points hung from the surface, each pulled about, cut into triangles;
// some catch the light, some do not
function facets(W, H, at, x0, x1, v, deep, L, lite, dark, dots, lift) {
  const row = [0]; for (let k = 0; row[k] < deep; k++) row.push(row[k] + H * (0.62 + 0.3 * k));
  const P = (c, k) => { const x = c * W + (k & 1 ? W / 2 : 0) + (h2(c, k) - 0.5) * W * 0.62 * (k ? 1 : 0.2); return [x, at(max(x0, min(x1, x))) + row[k] + (k ? (h2(k, c + 40) - 0.5) * H * 0.7 : 0)]; };
  for (let c = floor(x0 / W) - 1; c <= ceil(x1 / W); c++) for (let k = 0; k < row.length - 1; k++) {
    const b = band(row[k]), a0 = P(c, k), a1 = P(c + 1, k), b0 = P(k & 1 ? c + 1 : c, k + 1), b1 = P(k & 1 ? c : c - 1, k + 1);
    if (min(a0[1], a1[1]) > v.y1 || max(b0[1], b1[1]) < v.y0) continue;
    // the two triangles this cell owns: a0 a1 b0, and a0 b0 b1
    for (const [i, t] of [[0, [a0, a1, b0]], [1, [a0, b0, b1]]]) {
      const q = h2(c * 2 + i, k + 7), p = q > 1 - lift ? lite[b] : q < 0.24 ? dark[b] : null;
      if (p) { p.moveTo(t[0][0], t[0][1]); p.lineTo(t[1][0], t[1][1]); p.lineTo(t[2][0], t[2][1]); p.closePath(); }
      if (h2(c + i, k + 21) > 0.3) { L[b].moveTo(t[0][0], t[0][1]); L[b].lineTo(t[2][0], t[2][1]); if (q > 0.35 && k) L[b].lineTo(t[1][0], t[1][1]); }
    }
    if (h2(c, k + 60) > 0.8) dots[b].rect(b0[0] + W * 0.3, b0[1] - H * 0.3, 2.4, 2.4);
  }
}
// the same, for ground a world draws itself: under `pts` (left to right), where it has filled
export function strataUnder(R, pts, v, depth = 700) {
  const n = pts.length - 1; if (pts[n][0] < v.x0 || pts[0][0] > v.x1) return;
  const { ctx } = R, c = new Path2D(); c.moveTo(pts[0][0], pts[0][1]); for (const [x, y] of pts) c.lineTo(x, y);
  let low = -1e9; for (const [, y] of pts) low = max(low, y);
  c.lineTo(pts[n][0], low + depth); c.lineTo(pts[0][0], low + depth); c.closePath();
  ctx.save(); ctx.clip(c); drawStrata(R, [{ poly: pts }], v); ctx.restore();
}
