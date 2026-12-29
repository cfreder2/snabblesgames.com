/*
 * The scenery of the far worlds: the alien moon (level 3) and the age of the volcano
 * (level 4). Their skies, what stands in the distance, what drifts in the air, the
 * liquids, the rising air, and the creatures only they have. Same neon low-poly as
 * draw.js, whose helpers it borrows.
 */
import { glow, poly, ell, drawKeyLine } from './draw.js';
import { rexPose, REX } from './trex.js';
const { hypot, sin, cos, atan2, max, min, abs, PI, floor } = Math;

export const WORLD_THEMES = {
  alien: {
    sky: [[0, '#04020e'], [0.45, '#120a30'], [0.78, '#2a0e48'], [1, '#3c1858']],
    body: 'planet', stars: true, clouds: false, particles: 'spores', layers: 'alien',
    layerCol: ['#110826', '#170b32', '#1e0e3e'], layerEdge: ['rgba(120,210,255,0.08)', 'rgba(150,120,255,0.13)', 'rgba(200,120,255,0.2)'], haze: '30,10,64',
    layerGlow: 'rgba(110,255,230,', starCol: '200,190,255',
    stemFill: '#0c0620', stemEdge: '#b46cff', stemCore: '#f1e2ff',
    leafFill: '#190830', leafEdge: '#ff5ad8', leafCore: '#ffe2f6', vein: 'rgba(255,90,216,0.35)',
    bladeEdge: '#4affd2', bladeCore: '#ddfff7', vineEdge: '#6ad2ff',
    padFill: '#0c2a1c', padEdge: '#4fe0a0', padCore: '#d0ffe8',
    capFill: '#2a0a24', capEdge: '#ff9a4a', capCore: '#ffe8c8', capSpot: 'rgba(255,214,140,0.55)',
    groundFill: '#090518', groundEdge: '#6a5cff', groundCore: '#ddd6ff', tuft: 'rgba(110,255,220,0.35)',
    water: 'rgba(5,12,10,0.95)', waterEdge: '#9aff5a', waterCore: '#efffd8', glint: '160,255,110',
    facet: 'rgba(180,108,255,0.2)', cattail: '#3a1450', cattailEdge: '#ff8ae8',
    banner: '#c890ff', island: '#0d0722', islandEdge: 'rgba(120,110,255,0.35)',
  },
  prehistoric: {
    sky: [[0, '#080303'], [0.4, '#1c0705'], [0.72, '#3c0f07'], [1, '#62200c']],
    body: 'volcano', stars: false, clouds: false, particles: 'ash', layers: 'prehistoric', flora: 'prehistoric', layerVPar: 0.28,
    layerCol: ['#150806', '#1b0a07', '#220d08'], layerEdge: ['rgba(255,120,60,0.07)', 'rgba(255,130,70,0.11)', 'rgba(255,150,80,0.15)'], haze: '70,16,6',
    stemFill: '#0a1009', stemEdge: '#86c94e', stemCore: '#e6ffcc',
    leafFill: '#0a1a09', leafEdge: '#58dc6a', leafCore: '#dbffd8', vein: 'rgba(88,220,106,0.35)',
    bladeEdge: '#b4d64a', bladeCore: '#f4ffd0', vineEdge: '#90d06a',
    padFill: '#0c2a1c', padEdge: '#4fe0a0', padCore: '#d0ffe8',
    capFill: '#24120a', capEdge: '#ffb050', capCore: '#ffecc0', capSpot: 'rgba(255,220,150,0.5)',
    groundFill: '#0c0605', groundEdge: '#b0552c', groundCore: '#ffc896', tuft: 'rgba(130,200,90,0.3)',
    water: 'rgba(90,16,2,0.97)', waterEdge: '#ff8a1e', waterCore: '#fff2b8', glint: '255,210,100',
    facet: 'rgba(134,201,78,0.2)', cattail: '#5a2e16', cattailEdge: '#ffa860',
    banner: '#ff9a40', island: '#0c0605', islandEdge: 'rgba(255,120,60,0.3)',
    sauroFill: '#16100c', sauroBelly: '#0e0a08', sauroEdge: '#e8a65a', sauroCore: '#fff0d0', sauroMark: 'rgba(232,166,90,0.22)',
  },
  // a Caribbean harbour at the golden hour: a deep blue sky warming to gold at the
  // horizon, green volcanic peaks, a town of red roofs, turquoise water, sand, palms and
  // bougainvillea; wood and rope and canvas on the ships
  harbour: {
    sky: [[0, '#08203c'], [0.42, '#185678'], [0.68, '#3f8ea0'], [0.84, '#e9a866'], [1, '#ffd48a']],
    body: 'sun', stars: false, clouds: true, particles: 'fluff', layers: 'harbour',
    layerCol: ['#163a44', '#11303a', '#0c242c'], layerEdge: ['rgba(255,220,160,0.10)', 'rgba(255,220,160,0.15)', 'rgba(255,230,170,0.2)'], haze: '20,60,80',
    layerGlow: 'rgba(255,200,120,',
    greenCol: ['#1f5a4c', '#1a4e38', '#16442c'], roofCol: ['rgba(210,90,60,0.55)', 'rgba(225,95,60,0.8)', 'rgba(240,105,65,0.95)'], bloomCol: ['rgba(255,110,200,0.5)', 'rgba(255,100,200,0.75)', 'rgba(255,90,195,0.95)'],
    stemFill: '#120a06', stemEdge: '#d89a5a', stemCore: '#ffe6c8',
    leafFill: '#0c2216', leafEdge: '#5ad68a', leafCore: '#d8ffe4', vein: 'rgba(90,214,138,0.35)',
    bladeEdge: '#9ad65a', bladeCore: '#f0ffd0', vineEdge: '#d2b07a',
    padFill: '#0c2a1c', padEdge: '#4fe0a0', padCore: '#d0ffe8',
    capFill: '#24120a', capEdge: '#ffb050', capCore: '#ffecc0', capSpot: 'rgba(255,220,150,0.5)',
    groundFill: '#5a4426', groundEdge: '#f2cc84', groundCore: '#fff6dc', tuft: 'rgba(140,230,120,0.4)',
    water: 'rgba(6,84,96,0.95)', waterEdge: '#5ff6e6', waterCore: '#e8fffb', glint: '170,255,240',
    facet: 'rgba(216,154,90,0.2)', cattail: '#3a2414', cattailEdge: '#d89a5a',
    banner: '#ffd27a', island: '#163a44', islandEdge: 'rgba(255,220,160,0.3)',
    hullFill: '#1a0f08', hullEdge: '#e8a864', hullCore: '#fff0d8', hullMark: 'rgba(232,168,100,0.25)',
    palmEdge: '#5ad68a', palmCore: '#d8ffe4',
  },
  // the temple: a jungle before dawn, green going to gold at the horizon; worked stone the
  // colour of old honey; lianas and great leaves
  temple: {
    sky: [[0, '#031412'], [0.45, '#0a3a30'], [0.75, '#2f6a3c'], [0.9, '#c9a94a'], [1, '#ffe08a']],
    body: 'sun', stars: false, clouds: true, particles: 'fireflies', layers: 'temple', layerVPar: 0.3,
    layerCol: ['#0c2a26', '#0b3327', '#0a3d27'], layerEdge: ['rgba(255,220,130,0.10)', 'rgba(160,255,170,0.14)', 'rgba(170,255,160,0.2)'], haze: '10,50,34',
    greenCol: ['#103a32', '#0e4030', '#0c4a2c'], roofCol: ['rgba(255,200,90,0.3)', 'rgba(255,200,90,0.5)', 'rgba(255,200,90,0.8)'], bloomCol: ['rgba(255,120,90,0.5)', 'rgba(255,110,90,0.75)', 'rgba(255,100,90,0.95)'],
    stemFill: '#06180f', stemEdge: '#58d68a', stemCore: '#e0ffe8',
    leafFill: '#06281a', leafEdge: '#3df08a', leafCore: '#d8ffe4', vein: 'rgba(61,240,138,0.38)',
    bladeEdge: '#a8e05a', bladeCore: '#f2ffd0', vineEdge: '#c8d86a',
    padFill: '#0c3a22', padEdge: '#6affb0', padCore: '#e0fff0',
    groundFill: '#14110a', groundEdge: '#e8b85a', groundCore: '#fff2cc', tuft: 'rgba(120,230,120,0.4)',
    water: 'rgba(2,26,24,0.93)', waterEdge: '#3fe0c0', waterCore: '#d8fff6', glint: '120,255,220',
    facet: 'rgba(88,214,138,0.22)', cattail: '#5a3a16', cattailEdge: '#ffc870',
    banner: '#ffd27a', island: '#14110a', islandEdge: 'rgba(232,184,90,0.5)',
  },
  // world -1 (the meadow's secret): a junk-planet sky gone psychedelic, Sakaar's, its hues
  // drifting; jagged mountains in neon; a far city of onion domes, temple spires and
  // minarets; and a jungle on the mountainsides you climb through
  sakaar: {
    sky: [[0, '#14002e'], [0.35, '#4a0a78'], [0.6, '#c0167f'], [0.8, '#ff6a2a'], [0.93, '#ffd23f'], [1, '#3df5ff']],
    skyHsl: [[0, 272, 100, 9], [0.35, 285, 85, 25], [0.6, 322, 85, 42], [0.8, 18, 100, 56], [0.93, 47, 100, 62], [1, 183, 100, 62]],
    body: 'wormhole', stars: true, clouds: false, particles: 'spores', layers: 'sakaar', layerVPar: 0.32,
    layerCol: ['#26084a', '#38095a', '#0b2e26'], layerEdge: ['rgba(255,90,240,0.22)', 'rgba(255,200,80,0.28)', 'rgba(80,255,200,0.3)'], haze: '70,8,90',
    greenCol: ['#3c0f74', '#55117a', '#0f4a38'], roofCol: ['rgba(255,190,70,0.35)', 'rgba(255,175,60,0.6)', 'rgba(255,150,40,0.9)'], bloomCol: ['rgba(255,90,210,0.55)', 'rgba(255,90,210,0.8)', 'rgba(255,80,200,0.95)'],
    layerGlow: 'rgba(120,255,240,', starCol: '255,220,255',
    stemFill: '#1a0430', stemEdge: '#ff3df2', stemCore: '#ffe2fc',
    leafFill: '#04261c', leafEdge: '#3dffb4', leafCore: '#e0fff4', vein: 'rgba(61,255,180,0.4)',
    bladeEdge: '#3df5ff', bladeCore: '#e0ffff', vineEdge: '#ffd23f',
    padFill: '#0c2a1c', padEdge: '#4fe0a0', padCore: '#d0ffe8',
    capFill: '#2a0a24', capEdge: '#ff9a4a', capCore: '#ffe8c8', capSpot: 'rgba(255,214,140,0.55)',
    groundFill: '#18052c', groundEdge: '#ff7a1a', groundCore: '#ffe6c0', tuft: 'rgba(61,255,180,0.45)',
    water: 'rgba(40,0,70,0.92)', waterEdge: '#3df5ff', waterCore: '#f0ffff', glint: '120,255,250',
    facet: 'rgba(255,61,242,0.22)', cattail: '#3a1450', cattailEdge: '#ff8ae8',
    banner: '#ffd23f', island: '#18052c', islandEdge: 'rgba(255,122,26,0.45)',
  },
};

/* ---------------------------------------------------------------- distant silhouettes */
// One far item for a level's look, on band L (0 far .. 2 near), or null for the default.
export function layerItem(name, L, rnd, x) {
  if (name === 'alien') {
    const r = rnd();
    if (L === 0) {
      if (r < 0.3) return { kind: 'mush', x, h: 260 + rnd() * 320, w: 9 + rnd() * 8, cw: 70 + rnd() * 90, lean: (rnd() - 0.5) * 0.25, ph: rnd() * 6 };
      if (r < 0.55) return { kind: 'spire', x, h: 300 + rnd() * 420, w: 18 + rnd() * 26, lean: (rnd() - 0.5) * 0.18, ph: rnd() * 6 };
      if (r < 0.62) return { kind: 'arch', x, h: 160 + rnd() * 160, w: 160 + rnd() * 200, t: 10 + rnd() * 10, ph: rnd() * 6 };
      return { kind: 'bulb', x, h: 200 + rnd() * 260, w: 3 + rnd() * 2, curve: (rnd() - 0.5) * 0.9, lean: (rnd() - 0.5) * 0.3, b: 8 + rnd() * 10, ph: rnd() * 6 };
    }
    if (L === 1) {
      if (r < 0.25) return { kind: 'mush', x, h: 160 + rnd() * 200, w: 6 + rnd() * 5, cw: 40 + rnd() * 60, lean: (rnd() - 0.5) * 0.3, ph: rnd() * 6 };
      if (r < 0.4) return { kind: 'spire', x, h: 160 + rnd() * 240, w: 10 + rnd() * 14, lean: (rnd() - 0.5) * 0.2, ph: rnd() * 6 };
      return { kind: 'bulb', x, h: 140 + rnd() * 200, w: 2.6 + rnd() * 2, curve: (rnd() - 0.5) * 1.1, lean: (rnd() - 0.5) * 0.35, b: 6 + rnd() * 8, ph: rnd() * 6 };
    }
    if (r < 0.2) return { kind: 'spire', x, h: 90 + rnd() * 140, w: 8 + rnd() * 10, lean: (rnd() - 0.5) * 0.3, ph: rnd() * 6 };
    return { kind: 'bulb', x, h: 90 + rnd() * 150, w: 2.2 + rnd() * 1.6, curve: (rnd() - 0.5) * 1.3, lean: (rnd() - 0.5) * 0.4, b: 4 + rnd() * 6, ph: rnd() * 6 };
  }
  if (name === 'prehistoric') {
    const r = rnd();
    if (L === 0) {
      // a herd: sauropods walking together the same way, big and small
      if (r < 0.14) return { kind: 'sauro', x, s: 0.6 + rnd() * 0.6, dir: x % 3000 < 1500 ? 1 : -1, ph: rnd() * 6, sp: 7 + rnd() * 3 };
      if (r < 0.5) return { kind: 'araucaria', x, h: 340 + rnd() * 300, w: 6 + rnd() * 4, tiers: 5 + floor(rnd() * 4), ph: rnd() * 6 };
      return { kind: 'treefern', x, h: 200 + rnd() * 220, w: 6 + rnd() * 4, lean: (rnd() - 0.5) * 0.3, n: 7, fl: 70 + rnd() * 50, ph: rnd() * 6 };
    }
    if (L === 1) {
      if (r < 0.07) return { kind: 'sauro', x, s: 0.45 + rnd() * 0.3, dir: rnd() < 0.5 ? -1 : 1, ph: rnd() * 6, sp: 10 + rnd() * 8 };
      if (r < 0.11) return { kind: 'rex', x, s: 0.7 + rnd() * 0.3, dir: rnd() < 0.5 ? -1 : 1, ph: rnd() * 6, sp: 22 + rnd() * 10 };
      if (r < 0.55) return { kind: 'treefern', x, h: 150 + rnd() * 180, w: 5 + rnd() * 3, lean: (rnd() - 0.5) * 0.35, n: 7, fl: 55 + rnd() * 40, ph: rnd() * 6 };
      return { kind: 'cycad', x, h: 40 + rnd() * 70, w: 10 + rnd() * 8, n: 9, fl: 40 + rnd() * 30, ph: rnd() * 6 };
    }
    if (r < 0.45) return { kind: 'horsetail', x, h: 90 + rnd() * 150, w: 2.4 + rnd() * 1.4, lean: (rnd() - 0.5) * 0.25, ph: rnd() * 6 };
    if (r < 0.75) return { kind: 'cycad', x, h: 20 + rnd() * 50, w: 8 + rnd() * 6, n: 8, fl: 34 + rnd() * 26, ph: rnd() * 6 };
    return { kind: 'treefern', x, h: 90 + rnd() * 110, w: 4 + rnd() * 2, lean: (rnd() - 0.5) * 0.4, n: 6, fl: 40 + rnd() * 30, ph: rnd() * 6 };
  }
  if (name === 'harbour') {
    const r = rnd();
    if (L === 0) {
      // the far shore: green volcanic peaks standing out of the sea, rolling hills, ships
      if (r < 0.1) return { kind: 'pitons', x, s: 0.8 + rnd() * 0.5, ph: rnd() * 6 };
      if (r < 0.5) return { kind: 'hills', x, w: 500 + rnd() * 500, h: 120 + rnd() * 180, ph: rnd() * 6 };
      if (r < 0.62) return { kind: 'lighthouse', x, h: 200 + rnd() * 100, w: 22 + rnd() * 8, ph: rnd() * 6 };
      return { kind: 'farship', x, s: 0.5 + rnd() * 0.4, masts: 2 + floor(rnd() * 2), dir: rnd() < 0.5 ? -1 : 1, ph: rnd() * 6 };
    }
    if (L === 1) {
      // the town on the shore: red roofs, palms between, ships in the bay
      if (r < 0.45) return { kind: 'town', x, n: 3 + floor(rnd() * 5), h: 50 + rnd() * 60, ph: rnd() * 6 };
      if (r < 0.75) return { kind: 'farpalm', x, h: 140 + rnd() * 120, lean: (rnd() - 0.5) * 0.5, ph: rnd() * 6 };
      return { kind: 'farship', x, s: 0.7 + rnd() * 0.5, masts: 2 + floor(rnd() * 2), dir: rnd() < 0.5 ? -1 : 1, ph: rnd() * 6 };
    }
    if (r < 0.4) return { kind: 'farpalm', x, h: 120 + rnd() * 130, lean: (rnd() - 0.5) * 0.6, ph: rnd() * 6 };
    if (r < 0.75) return { kind: 'bloom', x, w: 40 + rnd() * 60, h: 30 + rnd() * 40, ph: rnd() * 6 };
    return { kind: 'piling', x, h: 40 + rnd() * 110, w: 5 + rnd() * 4, ph: rnd() * 6 };
  }
  if (name === 'temple') {
    const r = rnd();
    if (L === 0) return r < 0.6 ? { kind: 'peak', x, h: 380 + rnd() * 420, w: 300 + rnd() * 380, ph: rnd() * 6 } : { kind: 'hills', x, w: 500 + rnd() * 500, h: 140 + rnd() * 180, ph: rnd() * 6 };
    if (L === 1) return r < 0.55 ? { kind: 'treefern', x, h: 170 + rnd() * 200, w: 5 + rnd() * 3, lean: (rnd() - 0.5) * 0.35, n: 7, fl: 60 + rnd() * 40, ph: rnd() * 6 } : { kind: 'farpalm', x, h: 150 + rnd() * 140, lean: (rnd() - 0.5) * 0.5, ph: rnd() * 6 };
    if (r < 0.45) return { kind: 'farpalm', x, h: 120 + rnd() * 140, lean: (rnd() - 0.5) * 0.6, ph: rnd() * 6 };
    if (r < 0.8) return { kind: 'treefern', x, h: 90 + rnd() * 120, w: 4 + rnd() * 2, lean: (rnd() - 0.5) * 0.4, n: 6, fl: 40 + rnd() * 30, ph: rnd() * 6 };
    return { kind: 'bloom', x, w: 40 + rnd() * 60, h: 30 + rnd() * 40, ph: rnd() * 6 };
  }
  if (name === 'sakaar') {
    const r = rnd();
    if (L === 0) return { kind: 'peak', x, h: 520 + rnd() * 520, w: 260 + rnd() * 360, ph: rnd() * 6 };
    if (L === 1) {
      if (r < 0.7) return { kind: 'city', x, n: 3 + floor(rnd() * 4), h: 40 + rnd() * 55, ph: rnd() * 6 };
      return { kind: 'peak', x, h: 260 + rnd() * 260, w: 200 + rnd() * 200, ph: rnd() * 6 };
    }
    if (r < 0.45) return { kind: 'farpalm', x, h: 120 + rnd() * 140, lean: (rnd() - 0.5) * 0.6, ph: rnd() * 6 };
    if (r < 0.75) return { kind: 'treefern', x, h: 90 + rnd() * 120, w: 4 + rnd() * 2, lean: (rnd() - 0.5) * 0.4, n: 6, fl: 40 + rnd() * 30, ph: rnd() * 6 };
    return { kind: 'bloom', x, w: 40 + rnd() * 60, h: 30 + rnd() * 40, ph: rnd() * 6 };
  }
  return null;
}

// a tapered stalk from (x, 0), returned as its centre points
function stalk(x, h, lean, curve, segs) {
  let px = x, py = 0, a = -PI / 2 + lean;
  const pts = [[px, py]];
  for (let i = 0; i < segs; i++) { a += curve / segs; px += cos(a) * h / segs; py += sin(a) * h / segs; pts.push([px, py]); }
  return pts;
}
function ribbon(fill, pts, w0, w1) {
  const n = pts.length, L = [], Rr = [];
  for (let i = 0; i < n; i++) {
    const a = pts[max(0, i - 1)], b = pts[min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = hypot(tx, ty) || 1; tx /= l; ty /= l;
    const w = w0 + (w1 - w0) * i / (n - 1);
    L.push([pts[i][0] - ty * w, pts[i][1] + tx * w]); Rr.push([pts[i][0] + ty * w, pts[i][1] - tx * w]);
  }
  fill.moveTo(L[0][0], L[0][1]);
  for (const p of L) fill.lineTo(p[0], p[1]);
  for (let i = n - 1; i >= 0; i--) fill.lineTo(Rr[i][0], Rr[i][1]);
  fill.closePath();
}
// a frond: a drooping leaf from (x, y) at angle a
function frond(fill, x, y, a, len, w, droop) {
  const pts = [];
  let px = x, py = y, aa = a;
  for (let i = 0; i <= 5; i++) { pts.push([px, py]); aa += droop / 5; px += cos(aa) * len / 5; py += sin(aa) * len / 5; }
  ribbon(fill, pts, w, 0.4);
}

export function layerItemPath(fill, edge, glowP, it, x, t, xp) {
  switch (it.kind) {
    case 'peak': {
      // a jagged mountain, its ridges lit
      const n = 7, pts = [];
      for (let k = 0; k <= n; k++) {
        const u = k / n, ridge = 1 - abs(u - 0.5) * 2;
        pts.push([x - it.w / 2 + it.w * u, -it.h * ridge ** 1.3 * (0.75 + 0.25 * sin(k * 3.7 + it.ph)) * (k === 0 || k === n ? 0 : 1)]);
      }
      xp.green.moveTo(pts[0][0], 0);
      for (const [px, py] of pts) xp.green.lineTo(px, py);
      xp.green.closePath();
      edge.moveTo(pts[1][0], pts[1][1]); for (const [px, py] of pts.slice(1, -1)) edge.lineTo(px, py);
      break;
    }
    case 'city': {
      // a stretch of a far city, the way Indian cities stand on their hills: onion domes,
      // a temple's tiered spire (shikhara), chhatris (little domes on pillars), minarets
      let hx = x;
      for (let k = 0; k < it.n; k++) {
        const v = (k * 7 + floor(it.ph * 10)) % 4, w = 40 + ((k * 31 + it.ph * 13) % 30), h = it.h * (0.7 + ((k * 41) % 50) / 100);
        fill.moveTo(hx, 0); fill.lineTo(hx, -h); fill.lineTo(hx + w, -h); fill.lineTo(hx + w, 0); fill.closePath();
        const cx = hx + w / 2, top = -h;
        if (v === 0) {
          // an onion dome with its finial
          const r = w * 0.3;
          xp.roof.moveTo(cx - r, top); xp.roof.bezierCurveTo(cx - r * 1.35, top - r * 1.1, cx - r * 0.2, top - r * 1.5, cx, top - r * 2.1);
          xp.roof.bezierCurveTo(cx + r * 0.2, top - r * 1.5, cx + r * 1.35, top - r * 1.1, cx + r, top); xp.roof.closePath();
          edge.moveTo(cx, top - r * 2.1); edge.lineTo(cx, top - r * 2.6);
        } else if (v === 1) {
          // a shikhara: a tall curved spire in tiers, an amalaka on top
          const sh = h * 0.9;
          xp.roof.moveTo(hx + 2, top); xp.roof.quadraticCurveTo(hx + w * 0.12, top - sh * 0.7, cx, top - sh);
          xp.roof.quadraticCurveTo(hx + w * 0.88, top - sh * 0.7, hx + w - 2, top); xp.roof.closePath();
          for (let q = 1; q < 5; q++) { const y = top - sh * q / 5, hw = w * 0.5 * (1 - (q / 5) ** 1.6); edge.moveTo(cx - hw, y); edge.lineTo(cx + hw, y); }
          xp.roof.moveTo(cx + 7, top - sh - 3); xp.roof.ellipse(cx, top - sh - 3, 7, 3.5, 0, 0, PI * 2);
        } else if (v === 2) {
          // chhatris: little domes on pillars along the roof
          for (const f of [0.22, 0.78]) {
            const px = hx + w * f, r = w * 0.16;
            edge.moveTo(px - r, top); edge.lineTo(px - r, top - r * 1.6); edge.moveTo(px + r, top); edge.lineTo(px + r, top - r * 1.6);
            xp.roof.moveTo(px - r * 1.3, top - r * 1.6); xp.roof.quadraticCurveTo(px, top - r * 3.4, px + r * 1.3, top - r * 1.6); xp.roof.closePath();
          }
        } else {
          // a minaret: tall and thin, a balcony, a small dome
          const mx = hx + w * 0.8, mh = h * 1.7, mw = 5;
          fill.moveTo(mx - mw, 0); fill.lineTo(mx - mw, -mh); fill.lineTo(mx + mw, -mh); fill.lineTo(mx + mw, 0); fill.closePath();
          edge.moveTo(mx - mw * 2, -mh * 0.75); edge.lineTo(mx + mw * 2, -mh * 0.75);
          xp.roof.moveTo(mx - mw * 1.4, -mh); xp.roof.quadraticCurveTo(mx, -mh - mw * 4, mx + mw * 1.4, -mh); xp.roof.closePath();
        }
        // lit windows, arched
        for (let q = 0; q < 3; q++) if ((k + q + floor(it.ph * 5)) % 2 === 0) { const wx = hx + w * (0.25 + q * 0.25), wy = -h * 0.45; glowP.moveTo(wx + 2.4, wy); glowP.arc(wx, wy, 2.4, 0, PI * 2); }
        hx += w + 6;
      }
      break;
    }
    case 'pitons': {
      // two steep green peaks, the taller and the lesser, their flanks curving in
      const S = it.s;
      for (const [dx, h, w] of [[0, 640, 250], [330, 520, 200]]) {
        const px = x + dx * S, H = h * S, Wd = w * S;
        xp.green.moveTo(px - Wd * 1.7, 0);
        xp.green.quadraticCurveTo(px - Wd * 0.5, -H * 0.25, px - Wd * 0.18, -H * 0.85);
        xp.green.lineTo(px, -H); xp.green.lineTo(px + Wd * 0.2, -H * 0.86);
        xp.green.quadraticCurveTo(px + Wd * 0.5, -H * 0.25, px + Wd * 1.7, 0); xp.green.closePath();
        edge.moveTo(px - Wd * 0.18, -H * 0.85); edge.lineTo(px, -H); edge.lineTo(px + Wd * 0.2, -H * 0.86);
      }
      break;
    }
    case 'hills': {
      // a green ridge, rolling
      xp.green.moveTo(x - it.w / 2, 0);
      for (let k = 0; k <= 10; k++) { const u = k / 10; xp.green.lineTo(x - it.w / 2 + it.w * u, -it.h * (0.55 + 0.45 * sin(PI * u)) * (0.85 + 0.15 * sin(u * 9 + it.ph))); }
      xp.green.lineTo(x + it.w / 2, 0); xp.green.closePath();
      break;
    }
    case 'town': {
      // houses up the shore: pale walls, red roofs, lit windows
      let hx = x;
      for (let k = 0; k < it.n; k++) {
        const w = 30 + ((k * 37 + it.ph * 10) % 26), h = it.h * (0.6 + ((k * 53) % 50) / 100), base = -((k * 29) % 40);
        fill.moveTo(hx, 0); fill.lineTo(hx, base - h); fill.lineTo(hx + w, base - h); fill.lineTo(hx + w, 0); fill.closePath();
        xp.roof.moveTo(hx - 3, base - h); xp.roof.lineTo(hx + w / 2, base - h - w * 0.42); xp.roof.lineTo(hx + w + 3, base - h); xp.roof.closePath();
        if ((k * 7 + floor(it.ph * 3)) % 2 === 0) { const wx = hx + w * 0.5, wy = base - h * 0.5; glowP.moveTo(wx + 2.5, wy); glowP.arc(wx, wy, 2.5, 0, PI * 2); }
        hx += w + 3;
      }
      break;
    }
    case 'farpalm': {
      // a palm on the shore: a curved trunk and a crown of drooping fronds
      const pts = stalk(x, it.h, it.lean + sin(t * 0.4 + it.ph) * 0.02, -it.lean * 0.8, 6);
      ribbon(fill, pts, 4, 2.4);
      const [tx, ty] = pts[pts.length - 1];
      for (let k = 0; k < 7; k++) frond(fill, tx, ty, -PI / 2 + (k - 3) * 0.55 + sin(t * 0.6 + it.ph + k) * 0.04, it.h * 0.42, 5, (k < 3 ? -1 : 1) * 1.1);
      break;
    }
    case 'bloom': {
      // a bougainvillea bush, dark leaves under a mass of pink
      fill.moveTo(x - it.w / 2, 0);
      for (let k = 0; k <= 8; k++) { const a = PI + k / 8 * PI; fill.lineTo(x + cos(a) * it.w / 2, sin(a) * it.h * (0.9 + 0.15 * sin(k * 2.1 + it.ph))); }
      fill.closePath();
      for (let k = 0; k < 14; k++) {
        const a = PI + (k + 0.5) / 14 * PI, rr = 0.55 + 0.4 * ((k * 37 + floor(it.ph * 7)) % 10) / 10;
        const bx = x + cos(a) * it.w / 2 * rr, by = sin(a) * it.h * rr;
        xp.bloom.moveTo(bx + 5, by); xp.bloom.arc(bx, by, 4 + (k % 3), 0, PI * 2);
      }
      break;
    }
    case 'mush': {
      const pts = stalk(x, it.h, it.lean + sin(t * 0.3 + it.ph) * 0.01, 0.15, 5);
      ribbon(fill, pts, it.w, it.w * 0.6);
      const [tx, ty] = pts[pts.length - 1];
      // the cap: a dome, scalloped underneath
      fill.moveTo(tx - it.cw, ty + 8);
      for (let k = 0; k <= 10; k++) { const a = PI + k / 10 * PI; fill.lineTo(tx + cos(a) * it.cw, ty + sin(a) * it.cw * 0.55); }
      for (let k = 0; k <= 6; k++) fill.lineTo(tx + it.cw - k * it.cw / 3, ty + 8 + (k % 2) * 6);
      fill.closePath();
      edge.moveTo(tx - it.cw, ty + 8);
      for (let k = 0; k <= 10; k++) { const a = PI + k / 10 * PI; edge.lineTo(tx + cos(a) * it.cw, ty + sin(a) * it.cw * 0.55); }
      for (let k = 0; k < 4; k++) { const gx = tx + (k - 1.5) * it.cw * 0.4, gy = ty - it.cw * 0.25 * (1 - abs(k - 1.5) / 2); glowP.moveTo(gx + 3, gy); glowP.arc(gx, gy, 3, 0, PI * 2); }
      break;
    }
    case 'spire': {
      // a crystal: a long faceted shard and a smaller one leaning on it
      const tx = x + sin(it.lean) * it.h, ty = -it.h;
      fill.moveTo(x - it.w, 0); fill.lineTo(tx - it.w * 0.2, ty + it.h * 0.08); fill.lineTo(tx, ty); fill.lineTo(tx + it.w * 0.25, ty + it.h * 0.1); fill.lineTo(x + it.w, 0); fill.closePath();
      edge.moveTo(x, 0); edge.lineTo(tx, ty);
      const sx = x + it.w * 1.2, sh = it.h * 0.45;
      fill.moveTo(sx - it.w * 0.5, 0); fill.lineTo(sx + sh * 0.3, -sh); fill.lineTo(sx + it.w * 0.6, 0); fill.closePath();
      glowP.moveTo(tx + 2.5, ty + 4); glowP.arc(tx, ty + 4, 2.5, 0, PI * 2);
      break;
    }
    case 'arch': {
      const pts = [];
      for (let k = 0; k <= 12; k++) { const a = PI + k / 12 * PI; pts.push([x + cos(a) * it.w / 2, sin(a) * it.h]); }
      ribbon(fill, pts, it.t, it.t);
      edge.moveTo(pts[0][0], pts[0][1]); for (const p of pts) edge.lineTo(p[0], p[1]);
      break;
    }
    case 'bulb': {
      const pts = stalk(x, it.h, it.lean + sin(t * 0.5 + it.ph) * 0.04, it.curve, 6);
      ribbon(fill, pts, it.w, it.w * 0.4);
      edge.moveTo(pts[0][0], pts[0][1]); for (const p of pts) edge.lineTo(p[0], p[1]);
      const [bx, by] = pts[pts.length - 1];
      fill.moveTo(bx + it.b, by); fill.arc(bx, by, it.b, 0, PI * 2);
      const pulse = 0.6 + 0.4 * sin(t * 1.3 + it.ph);
      glowP.moveTo(bx + it.b * 0.5 * pulse, by); glowP.arc(bx, by, it.b * 0.5 * pulse, 0, PI * 2);
      break;
    }
    case 'araucaria': {
      // a monkey-puzzle: a bare trunk and tiers of tufted branches near the top
      const sw = sin(t * 0.25 + it.ph) * 0.01;
      const pts = stalk(x, it.h, sw, 0.02, 6);
      ribbon(fill, pts, it.w, it.w * 0.4);
      for (let k = 0; k < it.tiers; k++) {
        const u = 0.5 + 0.5 * k / it.tiers, y = -it.h * u, span = (1 - u) * it.h * 0.55 + 16;
        for (const s of [-1, 1]) frond(fill, x + sw * it.h * u, y, s > 0 ? -0.15 : PI + 0.15, span, 4, s * 0.5);
      }
      break;
    }
    case 'treefern': {
      const pts = stalk(x, it.h, it.lean + sin(t * 0.35 + it.ph) * 0.015, it.lean * 0.6, 5);
      ribbon(fill, pts, it.w, it.w * 0.7);
      const [tx, ty] = pts[pts.length - 1];
      for (let k = 0; k < it.n; k++) {
        const a = -PI / 2 + (k - (it.n - 1) / 2) * 0.42 + sin(t * 0.6 + it.ph + k) * 0.03;
        frond(fill, tx, ty, a, it.fl, 5, (a + PI / 2) * 1.6);
      }
      break;
    }
    case 'cycad': {
      fill.moveTo(x - it.w, 0); fill.lineTo(x - it.w * 0.8, -it.h); fill.lineTo(x + it.w * 0.8, -it.h); fill.lineTo(x + it.w, 0); fill.closePath();
      for (let k = 0; k < it.n; k++) {
        const a = -PI / 2 + (k - (it.n - 1) / 2) * 0.36;
        frond(fill, x, -it.h, a, it.fl, 3.5, (a + PI / 2) * 0.9);
      }
      break;
    }
    case 'horsetail': {
      const pts = stalk(x, it.h, it.lean + sin(t * 0.5 + it.ph) * 0.02, 0.05, 6);
      ribbon(fill, pts, it.w, it.w * 0.5);
      for (let k = 1; k < pts.length - 1; k++) { const [px, py] = pts[k]; edge.moveTo(px - 7, py + 4); edge.lineTo(px, py); edge.lineTo(px + 7, py + 4); }
      break;
    }
    case 'farship': {
      // a ship far off, riding at anchor: a hull, masts, a sail on each
      const S = it.s, d = it.dir, bob = sin(t * 0.6 + it.ph) * 3 * S, roll = sin(t * 0.5 + it.ph) * 0.03;
      const P = (lx, ly) => [x + d * (lx * cos(roll) - ly * sin(roll)) * S, (ly * cos(roll) + lx * sin(roll)) * S + bob];
      const hull = [[-130, -22], [-110, -30], [120, -24], [150, -34], [120, 4], [-100, 6]].map(([a, b]) => P(a, b));
      fill.moveTo(hull[0][0], hull[0][1]); for (const q of hull) fill.lineTo(q[0], q[1]); fill.closePath();
      edge.moveTo(hull[0][0], hull[0][1]); for (let k = 1; k < 4; k++) edge.lineTo(hull[k][0], hull[k][1]);
      for (let k = 0; k < it.masts; k++) {
        const mx = -60 + k * 70, mh = 170 - abs(k - 1) * 30;
        const a = P(mx - 2, -28), b = P(mx - 2, -28 - mh), c = P(mx + 2, -28 - mh), e = P(mx + 2, -28);
        fill.moveTo(a[0], a[1]); fill.lineTo(b[0], b[1]); fill.lineTo(c[0], c[1]); fill.lineTo(e[0], e[1]); fill.closePath();
        const sail = [P(mx - 34, -40 - mh * 0.85), P(mx + 34, -40 - mh * 0.85), P(mx + 30 + 6 * sin(t + it.ph), -50 - mh * 0.35), P(mx - 30, -50 - mh * 0.35)];
        fill.moveTo(sail[0][0], sail[0][1]); for (const q of sail) fill.lineTo(q[0], q[1]); fill.closePath();
        edge.moveTo(sail[0][0], sail[0][1]); edge.lineTo(sail[1][0], sail[1][1]);
      }
      const lamp = P(140, -40);
      glowP.moveTo(lamp[0] + 2, lamp[1]); glowP.arc(lamp[0], lamp[1], 2, 0, PI * 2);
      break;
    }
    case 'lighthouse': {
      const h = it.h, w = it.w;
      fill.moveTo(x - w, 0); fill.lineTo(x - w * 0.6, -h); fill.lineTo(x + w * 0.6, -h); fill.lineTo(x + w, 0); fill.closePath();
      fill.moveTo(x - w * 0.8, -h); fill.lineTo(x, -h - w * 1.1); fill.lineTo(x + w * 0.8, -h); fill.closePath();
      edge.moveTo(x - w, 0); edge.lineTo(x - w * 0.6, -h); edge.lineTo(x + w * 0.6, -h); edge.lineTo(x + w, 0);
      // the lamp, turning: bright as it faces you
      const k = 0.5 + 0.5 * sin(t * 1.2 + it.ph);
      glowP.moveTo(x + 4 + 6 * k, -h + 10); glowP.arc(x, -h + 10, 4 + 6 * k, 0, PI * 2);
      break;
    }
    case 'roofs': {
      // a row of harbour houses, gabled, a lit window here and there
      let hx = x;
      for (let k = 0; k < it.n; k++) {
        const w = 34 + ((k * 37 + it.ph * 10) % 26), h = it.h * (0.7 + ((k * 53) % 40) / 100);
        fill.moveTo(hx, 0); fill.lineTo(hx, -h); fill.lineTo(hx + w / 2, -h - w * 0.45); fill.lineTo(hx + w, -h); fill.lineTo(hx + w, 0); fill.closePath();
        edge.moveTo(hx, -h); edge.lineTo(hx + w / 2, -h - w * 0.45); edge.lineTo(hx + w, -h);
        if ((k * 7 + floor(it.ph * 3)) % 3 === 0) { const wx = hx + w * 0.35, wy = -h * 0.55; glowP.moveTo(wx + 3, wy); glowP.arc(wx, wy, 3, 0, PI * 2); }
        hx += w + 4;
      }
      break;
    }
    case 'piling': {
      // a post of an old jetty, leaning, the water at its foot
      const lean = sin(it.ph) * 0.08;
      fill.moveTo(x - it.w, 0); fill.lineTo(x - it.w + lean * it.h, -it.h); fill.lineTo(x + it.w + lean * it.h, -it.h); fill.lineTo(x + it.w, 0); fill.closePath();
      edge.moveTo(x - it.w + lean * it.h, -it.h); edge.lineTo(x + it.w + lean * it.h, -it.h);
      break;
    }
    case 'rex': {
      // a tyrannosaur striding, head low, tail out behind as a counterweight
      const s = it.s, d = it.dir, wx = x + ((t * it.sp * d) % 3000), step = t * 2.2 + it.ph;
      const bob = Math.abs(sin(step)) * 4 * s;
      const body = [
        [wx - d * 120 * s, -96 * s - bob], [wx - d * 40 * s, -118 * s - bob], [wx + d * 30 * s, -128 * s - bob],
        [wx + d * 62 * s, -140 * s - bob], [wx + d * 98 * s, -142 * s - bob], [wx + d * 108 * s, -128 * s - bob],
        [wx + d * 96 * s, -116 * s - bob], [wx + d * 64 * s, -116 * s - bob], [wx + d * 44 * s, -100 * s - bob],
        [wx + d * 10 * s, -86 * s - bob], [wx - d * 40 * s, -92 * s - bob],
      ];
      fill.moveTo(body[0][0], body[0][1]);
      for (const p of body) fill.lineTo(p[0], p[1]);
      fill.closePath();
      for (const ph of [0, PI]) {
        const sw = sin(step + ph) * 22 * s, lift = max(0, sin(step + ph + PI / 2)) * 10 * s;
        fill.moveTo(wx - 12 * s, -96 * s - bob); fill.lineTo(wx + d * 8 * s, -100 * s - bob);
        fill.lineTo(wx + sw * d * 0.5 + d * 4 * s, -46 * s); fill.lineTo(wx + sw * d + d * 14 * s, -lift); fill.lineTo(wx + sw * d - d * 8 * s, -lift);
        fill.lineTo(wx + sw * d * 0.5 - d * 10 * s, -46 * s); fill.closePath();
      }
      edge.moveTo(body[0][0], body[0][1]); for (let k = 1; k < 6; k++) edge.lineTo(body[k][0], body[k][1]);
      break;
    }
    case 'sauro': {
      // a sauropod far off, walking. It wraps round the band, so it is always going somewhere.
      const s = it.s, wx = x + ((t * it.sp * it.dir) % 4000), d = it.dir;
      const step = t * 1.2 + it.ph;
      const body = [];
      body.push([wx - d * 160 * s, -110 * s]);                       // tail tip
      body.push([wx - d * 70 * s, -150 * s]);
      body.push([wx, -175 * s]);                                     // back
      body.push([wx + d * 60 * s, -170 * s]);
      body.push([wx + d * 120 * s, -260 * s]);                       // neck
      body.push([wx + d * 150 * s, -330 * s]);                       // head
      body.push([wx + d * 164 * s, -326 * s]);
      body.push([wx + d * 138 * s, -312 * s]);
      body.push([wx + d * 92 * s, -200 * s]);
      body.push([wx + d * 60 * s, -110 * s]);                        // chest
      body.push([wx - d * 50 * s, -105 * s]);                        // belly
      body.push([wx - d * 90 * s, -125 * s]);
      fill.moveTo(body[0][0], body[0][1]);
      for (const p of body) fill.lineTo(p[0], p[1]);
      fill.closePath();
      for (const [lx, ph] of [[-60, 0], [-30, PI], [40, PI * 0.5], [70, PI * 1.5]]) {
        const sw = sin(step + ph) * 10 * s;
        fill.moveTo(wx + d * lx * s - 9 * s, -115 * s); fill.lineTo(wx + d * lx * s + sw - 8 * s, 0); fill.lineTo(wx + d * lx * s + sw + 8 * s, 0); fill.lineTo(wx + d * lx * s + 9 * s, -115 * s); fill.closePath();
      }
      edge.moveTo(body[0][0], body[0][1]); for (let k = 1; k < 7; k++) edge.lineTo(body[k][0], body[k][1]);
      break;
    }
  }
}

/* ---------------------------------------------------------------- skies */
export function drawSkyBody(R, G, Wd, Ht) {
  const { ctx } = R;
  const T = R.T, cx = R.cam.x, z = R.z;
  if (T.body === 'wormhole') {
    // a swirl in the sky, ring on ring of colour turning round a bright eye, and lesser
    // ones far off: the sky of a world that is not on any map
    const t = R.t;
    for (const [fx, fy, fr, sp] of [[0.7, 0.24, 0.26, 1], [0.18, 0.15, 0.08, -1.6], [0.45, 0.08, 0.05, 2.2]]) {
      const px = Wd * fx - cx * z * 0.012, py = Ht * fy, pr = Ht * fr;
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 9; k++) {
        const u = k / 9, rr = pr * (1 - u * 0.85), hue = (k * 40 + t * 30 * sp) % 360;
        ctx.strokeStyle = `hsla(${hue},100%,60%,${0.12 + u * 0.1})`; ctx.lineWidth = pr * 0.09;
        ctx.beginPath(); ctx.ellipse(px, py, rr, rr * 0.55, t * 0.2 * sp + k * 0.35, 0, PI * 1.6); ctx.stroke();
      }
      const eye = ctx.createRadialGradient(px, py, 0, px, py, pr * 0.3);
      eye.addColorStop(0, 'rgba(255,255,255,0.9)'); eye.addColorStop(0.4, 'rgba(255,200,255,0.35)'); eye.addColorStop(1, 'rgba(255,100,255,0)');
      ctx.fillStyle = eye; ctx.beginPath(); ctx.arc(px, py, pr * 0.3, 0, PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    return true;
  }
  if (T.body === 'planet') {
    // a ringed giant low over the horizon, and two small moons
    const px = Wd * 0.3 - cx * z * 0.015, py = Ht * 0.34, pr = Ht * 0.24;
    const halo = ctx.createRadialGradient(px, py, pr * 0.9, px, py, pr * 2.2);
    halo.addColorStop(0, 'rgba(160,110,255,0.16)'); halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo; ctx.fillRect(0, 0, Wd, Ht);
    const ringBack = () => { ctx.beginPath(); ctx.ellipse(px, py, pr * 1.85, pr * 0.42, -0.32, PI, PI * 2); };
    const ringFront = () => { ctx.beginPath(); ctx.ellipse(px, py, pr * 1.85, pr * 0.42, -0.32, 0, PI); };
    ctx.globalCompositeOperation = 'lighter';
    for (const [w, a] of [[pr * 0.16, 0.06], [pr * 0.06, 0.12]]) { ctx.strokeStyle = `rgba(190,170,255,${a})`; ctx.lineWidth = w; ringBack(); ctx.stroke(); }
    ctx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.beginPath(); ctx.arc(px, py, pr, 0, PI * 2); ctx.clip();
    const body = ctx.createLinearGradient(px - pr, py - pr, px + pr, py + pr);
    body.addColorStop(0, '#5a3a9a'); body.addColorStop(0.55, '#2a1650'); body.addColorStop(1, '#0c0620');
    ctx.fillStyle = body; ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    // bands, drifting
    for (let k = 0; k < 9; k++) {
      const y = py - pr + (k + 0.5) * pr * 2 / 9 + sin(R.t * 0.05 + k) * 2;
      ctx.fillStyle = k % 2 ? 'rgba(255,170,230,0.07)' : 'rgba(120,200,255,0.06)';
      ctx.fillRect(px - pr, y, pr * 2, pr * (0.08 + (k % 3) * 0.04));
    }
    // the night side
    const sh = ctx.createRadialGradient(px + pr * 0.7, py + pr * 0.5, pr * 0.2, px + pr * 0.4, py + pr * 0.3, pr * 1.4);
    sh.addColorStop(0, 'rgba(4,2,14,0.85)'); sh.addColorStop(1, 'rgba(4,2,14,0)');
    ctx.fillStyle = sh; ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(200,170,255,0.5)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(px, py, pr, PI * 0.9, PI * 1.75); ctx.stroke();
    for (const [w, a] of [[pr * 0.16, 0.08], [pr * 0.06, 0.18], [pr * 0.015, 0.5]]) { ctx.strokeStyle = `rgba(200,180,255,${a})`; ctx.lineWidth = w; ringFront(); ctx.stroke(); }
    for (const [mx, my, mr, col] of [[0.74, 0.16, 0.025, '210,255,240'], [0.86, 0.3, 0.014, '255,200,240']]) {
      const x = Wd * mx - cx * z * 0.03, y = Ht * my;
      ctx.fillStyle = `rgba(${col},0.85)`; ctx.beginPath(); ctx.arc(x, y, Ht * mr, 0, PI * 2); ctx.fill();
      const g = ctx.createRadialGradient(x, y, 0, x, y, Ht * mr * 5); g.addColorStop(0, `rgba(${col},0.18)`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(x - Ht * mr * 5, y - Ht * mr * 5, Ht * mr * 10, Ht * mr * 10);
    }
    ctx.globalCompositeOperation = 'source-over';
    return true;
  }
  if (T.body === 'volcano') {
    const e = G.world.eruptT || 0;                 // 1 just after an eruption, decaying
    /* Far off, and huge: it stands on the horizon and scrolls with the farthest of the
       parallax, slowly from the right of the sky to the left over the whole level, and
       sinks a little as you climb, as the hills in front of it do. Fixed to the screen it
       read as a picture stuck on the sky. */
    const par = 0.05, zz = z * (0.55 + par * 0.5);
    const vx = Wd * 0.8 - cx * par * zz;
    const base = Ht * 0.9 - R.cam.y * par * zz * (T.layerVPar ?? 0.5);
    const size = Ht * 0.78, peak = base - size, hw = size * 1.35;
    // the glow of the sky over it, flaring with each eruption
    const sg = ctx.createRadialGradient(vx, peak, 0, vx, peak, Ht * (0.9 + e * 0.3));
    sg.addColorStop(0, `rgba(255,110,40,${0.32 + 0.35 * e})`); sg.addColorStop(0.25, `rgba(200,50,20,${0.14 + 0.15 * e})`); sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, Wd, Ht);
    // the plume: dark billows rising and drifting
    for (let k = 0; k < 14; k++) {
      const u = ((R.t * 0.03 + k / 14) % 1);
      const x = vx + u * Ht * 0.45 + sin(k * 2.1 + R.t * 0.2) * Ht * 0.03, y = peak - u * Ht * 0.42, r = Ht * (0.04 + u * 0.12);
      ctx.fillStyle = `rgba(30,12,10,${0.55 * (1 - u * 0.6)})`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,120,50,${0.06 * (1 - u) * (1 + e * 2)})`;
      ctx.beginPath(); ctx.arc(x, y + r * 0.4, r * 0.8, 0, PI * 2); ctx.fill();
    }
    // pterosaurs wheeling far off, in front of the plume
    ctx.strokeStyle = 'rgba(30,10,6,0.85)'; ctx.lineWidth = 2;
    for (let k = 0; k < 5; k++) {
      const u = ((R.t * 0.012 + k * 0.23) % 1);
      const x = Wd * (1.1 - u * 1.3) - cx * z * 0.01, y = Ht * (0.12 + 0.12 * ((k * 0.37) % 1)) + sin(R.t * 0.4 + k) * Ht * 0.02;
      const f = sin(R.t * 2.2 + k * 1.7) * 0.6, w = Ht * 0.018 * (0.7 + (k % 3) * 0.2);
      ctx.beginPath(); ctx.moveTo(x - w * 1.6, y - w * f); ctx.lineTo(x - w * 0.5, y - w * 0.15); ctx.lineTo(x, y); ctx.lineTo(x + w * 0.5, y - w * 0.15); ctx.lineTo(x + w * 1.6, y - w * f); ctx.stroke();
    }
    // the cone
    const cone = new Path2D();
    cone.moveTo(vx - hw, base);
    cone.lineTo(vx - hw * 0.5, base - (base - peak) * 0.45);
    cone.lineTo(vx - hw * 0.16, peak + Ht * 0.02);
    cone.lineTo(vx - hw * 0.08, peak);
    cone.lineTo(vx - hw * 0.02, peak + Ht * 0.012);
    cone.lineTo(vx + hw * 0.04, peak + Ht * 0.004);
    cone.lineTo(vx + hw * 0.1, peak + Ht * 0.01);
    cone.lineTo(vx + hw * 0.2, peak + Ht * 0.05);
    cone.lineTo(vx + hw * 0.55, base - (base - peak) * 0.35);
    cone.lineTo(vx + hw, base);
    cone.lineTo(vx + hw, Ht); cone.lineTo(vx - hw, Ht); cone.closePath();
    ctx.fillStyle = '#120605'; ctx.fill(cone);
    // lava running down its flanks
    ctx.globalCompositeOperation = 'lighter';
    const rivers = [[-0.04, -0.3, 0.2], [0.03, 0.22, 0.7], [0.07, 0.42, 1.3]];
    for (const [x0, x1, ph] of rivers) {
      const p = new Path2D();
      p.moveTo(vx + hw * x0, peak + Ht * 0.01);
      for (let k = 1; k <= 8; k++) { const u = k / 8; p.lineTo(vx + hw * (x0 + (x1 - x0) * u) + sin(u * 9 + ph) * Ht * 0.01, peak + (base - peak) * u * 0.8); }
      ctx.strokeStyle = `rgba(255,110,30,${0.25 + 0.2 * e})`; ctx.lineWidth = 3; ctx.stroke(p);
      ctx.strokeStyle = `rgba(255,210,120,${0.35 + 0.3 * e})`; ctx.lineWidth = 1; ctx.stroke(p);
    }
    // the crater, and in an eruption a fountain of fire
    const cg = ctx.createRadialGradient(vx, peak, 0, vx, peak, Ht * 0.06 * (1 + e));
    cg.addColorStop(0, `rgba(255,230,150,${0.7 + 0.3 * e})`); cg.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(vx, peak, Ht * 0.06 * (1 + e), 0, PI * 2); ctx.fill();
    if (e > 0.02) {
      for (let k = 0; k < 40; k++) {
        const a = -PI / 2 + sin(k * 12.9898) * 0.7, sp = 0.5 + ((k * 0.618) % 1);
        const u = 1 - e, d = u * Ht * 0.35 * sp;
        const x = vx + cos(a) * d, y = peak + sin(a) * d + u * u * Ht * 0.3;
        ctx.fillStyle = `rgba(255,${150 + (k % 3) * 40},60,${e})`;
        ctx.fillRect(x, y, 2.5, 2.5);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    return true;
  }
  return false;
}

/* ---------------------------------------------------------------- what drifts in the air */
export function drawParticles(R, G, v) {
  const { ctx } = R;
  const kind = R.T.particles;
  if (kind !== 'spores' && kind !== 'ash') return false;
  ctx.globalCompositeOperation = 'lighter';
  for (const f of R.fireflies) {
    if (kind === 'spores') {
      // spores rise in the thin air, glowing and fading
      const span = 900, u = ((R.t * (14 + f.s * 16) + f.p * 90) % span) / span;
      const x = f.x + sin(R.t * 0.6 + f.p * 3) * 30, y = f.y + 300 - u * span;
      if (x < v.x0 || x > v.x1 || y < v.y0 || y > v.y1) continue;
      const a = sin(u * PI) * (0.4 + 0.3 * sin(R.t * 2 + f.p));
      ctx.fillStyle = f.p % 2 < 1 ? `rgba(120,255,230,${a})` : `rgba(255,140,240,${a})`;
      ctx.beginPath(); ctx.arc(x, y, 1.4 * f.s, 0, PI * 2); ctx.fill();
    } else {
      // ash drifts down; every fifth mote is an ember going up
      const ember = (f.p * 7 | 0) % 5 === 0;
      const span = 1000, u = ((R.t * (ember ? 60 : 22 + f.s * 14) + f.p * 100) % span) / span;
      const x = f.x + sin(R.t * 0.7 + f.p) * 26 + (ember ? 0 : u * 120), y = ember ? f.y + 400 - u * span : f.y - 400 + u * span;
      if (x < v.x0 || x > v.x1 || y < v.y0 || y > v.y1) continue;
      if (ember) { ctx.fillStyle = `rgba(255,${120 + (f.p * 40 | 0) % 100},40,${0.8 * sin(u * PI)})`; ctx.fillRect(x, y, 1.8, 1.8); }
      else { ctx.fillStyle = `rgba(200,180,170,${0.22 * sin(u * PI)})`; ctx.fillRect(x, y, 2.4 * f.s, 1.2 * f.s); }
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  return true;
}

/* ---------------------------------------------------------------- liquids */
// Lava and acid. Returns false for water, which draw.js does itself.
export function drawLiquid(R, G, w, x0, x1) {
  const liquid = G.world.liquid;
  if (liquid !== 'lava' && liquid !== 'acid') return false;
  const { ctx } = R, T = R.T, t = R.t;
  const surf = new Path2D();
  const wave = liquid === 'lava' ? (x => sin(x * 0.02 + t * 0.8) * 2.2 + sin(x * 0.007 - t * 0.5) * 2) : (x => sin(x * 0.04 + t * 2.4) * 1.6 + sin(x * 0.013 - t) * 1.2);
  surf.moveTo(x0, w.y + wave(x0));
  for (let x = x0; x <= x1; x += 10) surf.lineTo(x, w.y + wave(x));
  surf.lineTo(x1, w.y + wave(x1));
  const body = new Path2D(surf); body.lineTo(x1, 900); body.lineTo(x0, 900); body.closePath();
  if (liquid === 'lava') {
    const g = ctx.createLinearGradient(0, w.y - 4, 0, w.y + 140);
    g.addColorStop(0, '#ff9a2a'); g.addColorStop(0.08, '#e0400e'); g.addColorStop(0.4, '#6a1204'); g.addColorStop(1, '#200402');
    ctx.fillStyle = g; ctx.fill(body);
    // The crust: dark plates drifting on the flow, cracked with light between. Where heat
    // rises (a thermal) there is none and the lava burns bright, so you can see where it
    // will hold you up.
    const hotAt = x => { for (const th of G.world.thermals || []) if (th.y === w.y && x > th.x0 + 10 && x < th.x1 - 10) return true; return false; };
    ctx.save(); ctx.clip(body);
    for (const th of G.world.thermals || []) {
      if (th.y !== w.y || th.x1 < x0 || th.x0 > x1) continue;
      const hg = ctx.createLinearGradient(0, w.y - 6, 0, w.y + 60);
      hg.addColorStop(0, '#fff2a0'); hg.addColorStop(0.15, '#ffb030'); hg.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.fillStyle = hg; ctx.fillRect(th.x0, w.y - 6, th.x1 - th.x0, 66);
    }
    ctx.fillStyle = 'rgba(34,8,4,0.85)';
    for (let x = floor(x0 / 52) * 52 - 52; x < x1 + 52; x += 52) {
      const cx = x + ((t * 9) % 52), h = (x * 7919) % 13;
      if (hotAt(cx)) continue;
      const p = poly([[cx - 26, w.y + 3], [cx - 10, w.y + 0 + h * 0.2], [cx + 20, w.y + 1], [cx + 28, w.y + 9 + h * 0.3], [cx + 4, w.y + 14], [cx - 22, w.y + 11]]);
      ctx.fill(p);
    }
    ctx.restore();
    // heat glow above it
    ctx.globalCompositeOperation = 'lighter';
    const hg = ctx.createLinearGradient(0, w.y - 90, 0, w.y + 4);
    hg.addColorStop(0, 'rgba(255,90,20,0)'); hg.addColorStop(1, 'rgba(255,110,30,0.28)');
    ctx.fillStyle = hg; ctx.fillRect(x0, w.y - 90, x1 - x0, 94);
    // bubbles that swell and pop
    for (let x = floor(x0 / 53) * 53; x < x1; x += 53) {
      const ph = (t * 0.7 + (x * 0.618) % 1) % 1, r = ph < 0.8 ? ph * 7 : (1 - ph) * 28;
      ctx.strokeStyle = `rgba(255,220,130,${ph < 0.8 ? 0.6 : 0.9 * (1 - ph) * 5})`; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(x + 20 * sin(x), w.y + 2, max(0.5, r), PI, PI * 2); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  } else {
    ctx.fillStyle = T.water; ctx.fill(body);
    ctx.globalCompositeOperation = 'lighter';
    // a sheen just over and under the surface, nothing deeper: it is dark, and it glows
    const hg = ctx.createLinearGradient(0, w.y - 24, 0, w.y + 34);
    hg.addColorStop(0, 'rgba(140,255,90,0)'); hg.addColorStop(0.45, 'rgba(140,255,90,0.09)'); hg.addColorStop(1, 'rgba(140,255,90,0)');
    ctx.fillStyle = hg; ctx.fillRect(x0, w.y - 24, x1 - x0, 58);
    for (let x = floor(x0 / 37) * 37; x < x1; x += 37) {
      const u = (t * 0.5 + (x * 0.618) % 1) % 1;
      ctx.fillStyle = `rgba(190,255,140,${0.35 * u})`;
      ctx.beginPath(); ctx.arc(x + sin(x + t) * 6, w.y + 60 - u * 58, 1.2 + u * 1.2, 0, PI * 2); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  glow(ctx, surf, T.waterEdge, T.waterCore, 1.3, 0.9);
  return true;
}

/* ---------------------------------------------------------------- rising air */
export function drawLift(R, G, v) {
  const { ctx } = R, w = G.world, t = G.time;
  if (!w.geysers && !w.thermals) return;
  ctx.globalCompositeOperation = 'lighter';
  for (const g of w.geysers || []) {
    if (g.x + 120 < v.x0 || g.x - 120 > v.x1) continue;
    const s = w.geyserState(g, t);
    // the vent: a mound with a lit throat that brightens before it blows
    const vent = poly([[g.x - 34, g.y + 2], [g.x - 12, g.y - 12], [g.x + 12, g.y - 12], [g.x + 34, g.y + 2]]);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#140a26'; ctx.fill(vent);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, vent, '#6ad2ff', '#e8fbff', 1, 0.5 + s.tell * 0.5 + s.on * 0.5);
    const tg = ctx.createRadialGradient(g.x, g.y - 12, 0, g.x, g.y - 12, 40 + s.tell * 30);
    tg.addColorStop(0, `rgba(120,255,230,${0.15 + 0.5 * max(s.tell, s.on)})`); tg.addColorStop(1, 'rgba(120,255,230,0)');
    ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(g.x, g.y - 12, 70, 0, PI * 2); ctx.fill();
    if (s.tell > 0) {
      // puffs: it is about to go
      for (let k = 0; k < 6; k++) {
        const u = (t * 2.2 + k / 6) % 1;
        ctx.fillStyle = `rgba(160,255,235,${0.5 * (1 - u) * s.tell})`;
        ctx.beginPath(); ctx.arc(g.x + sin(k * 3 + t * 4) * 10, g.y - 14 - u * 50, 2 + u * 3, 0, PI * 2); ctx.fill();
      }
    }
    if (s.on > 0) {
      // the column: a sheet of light and a stream of spores, up to its top
      const H = g.y - g.top;
      const cg = ctx.createLinearGradient(0, g.top, 0, g.y);
      cg.addColorStop(0, 'rgba(120,255,230,0)'); cg.addColorStop(0.6, `rgba(120,255,230,${0.1 * s.on})`); cg.addColorStop(1, `rgba(160,255,240,${0.22 * s.on})`);
      ctx.fillStyle = cg; ctx.fillRect(g.x - g.w / 2, g.top, g.w, H);
      for (let k = 0; k < 46; k++) {
        const u = (t * (0.9 + (k % 5) * 0.12) + k * 0.137) % 1;
        const x = g.x + sin(k * 7.3 + t * 3) * g.w * 0.4 * (0.4 + u * 0.6), y = g.y - 14 - u * H;
        ctx.fillStyle = k % 3 ? `rgba(140,255,230,${0.7 * s.on * (1 - u)})` : `rgba(255,150,240,${0.6 * s.on * (1 - u)})`;
        ctx.fillRect(x, y, 2.2, 2.2 + 6 * s.on);
      }
    }
  }
  for (const th of w.thermals || []) {
    if (th.x1 < v.x0 || th.x0 > v.x1) continue;
    // the column: hot air you can see, brightest low, fading to a lit edge at its top
    const H = th.y - th.top;
    const cg = ctx.createLinearGradient(0, th.top, 0, th.y);
    cg.addColorStop(0, 'rgba(255,140,50,0)'); cg.addColorStop(0.12, 'rgba(255,140,50,0.07)'); cg.addColorStop(1, 'rgba(255,150,60,0.2)');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.moveTo(th.x0, th.y);
    for (let k = 0; k <= 10; k++) { const u = k / 10; ctx.lineTo(th.x0 + sin(u * 6 + t * 1.5) * 8 * u, th.y - H * u); }
    for (let k = 10; k >= 0; k--) { const u = k / 10; ctx.lineTo(th.x1 + sin(u * 6 + t * 1.7 + 2) * 8 * u, th.y - H * u); }
    ctx.closePath(); ctx.fill();
    // the top: where it stops carrying you
    ctx.strokeStyle = `rgba(255,180,90,${0.22 + 0.08 * sin(t * 2)})`; ctx.lineWidth = 1.2;
    ctx.setLineDash([10, 9]); ctx.lineDashOffset = -t * 20;
    ctx.beginPath(); ctx.moveTo(th.x0 + 10, th.top + 30); ctx.lineTo(th.x1 - 10, th.top + 30); ctx.stroke();
    ctx.setLineDash([]);
    if (th.ground) {
      // the cracks it rises from
      ctx.strokeStyle = 'rgba(255,170,70,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = th.x0 + 20; x < th.x1 - 20; x += 46) { ctx.moveTo(x, th.y - 1); ctx.lineTo(x + 12, th.y - 3); ctx.lineTo(x + 20, th.y - 1); ctx.lineTo(x + 32, th.y - 2); }
      ctx.stroke();
    }
    // heat shimmer: wavering threads of hot air going up
    ctx.lineWidth = 1;
    for (let x = th.x0 + 30; x < th.x1 - 20; x += 46) {
      const p = new Path2D();
      const ph = (x * 0.37) % 6;
      for (let k = 0; k <= 12; k++) {
        const u = k / 12, y = th.y - u * (th.y - th.top);
        const xx = x + sin(u * 8 - t * 3 + ph) * 7 * u;
        if (k === 0) p.moveTo(xx, y); else p.lineTo(xx, y);
      }
      ctx.strokeStyle = `rgba(255,170,90,${0.16 + 0.06 * sin(t * 2 + ph)})`;
      ctx.stroke(p);
    }
    for (let k = 0; k < (th.x1 - th.x0) / 14; k++) {
      // embers carried up it, fast: the air moves
      const u = (t * 0.6 + k * 0.173) % 1, x = th.x0 + ((k * 97.13) % (th.x1 - th.x0)) + sin(t * 2 + k) * 10;
      ctx.fillStyle = `rgba(255,${150 + (k % 4) * 25},60,${0.9 * (1 - u)})`;
      ctx.fillRect(x, th.y - u * (th.y - th.top), 2, 4);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

/* ---------------------------------------------------------------- creatures */
export function drawJelly(ctx, b, t) {
  // a bell that pulses, trailing tentacles that lag the beat
  const beat = sin(t * 2.4 + b.hx * 0.01), sq = 1 + beat * 0.12;
  const bell = new Path2D();
  const rx = 17 * sq, ry = 13 / sq;
  bell.moveTo(-rx, 2);
  for (let k = 0; k <= 10; k++) { const a = PI + k / 10 * PI; bell.lineTo(cos(a) * rx, sin(a) * ry * 1.3 + 2); }
  for (let k = 0; k <= 6; k++) bell.lineTo(rx - k * rx / 3, 2 + (k % 2) * 4);
  bell.closePath();
  ctx.fillStyle = 'rgba(80,20,120,0.55)'; ctx.fill(bell);
  glow(ctx, bell, '#c890ff', '#f8eaff', 0.9, 1);
  const tent = new Path2D();
  for (let k = 0; k < 5; k++) {
    const x0 = (k - 2) * rx * 0.38;
    tent.moveTo(x0, 4);
    for (let j = 1; j <= 5; j++) tent.lineTo(x0 + sin(t * 3 - j * 0.8 + k) * j * 1.4, 4 + j * 7);
  }
  glow(ctx, tent, '#7ad8ff', '#e8fbff', 0.6, 0.8);
  ctx.globalCompositeOperation = 'lighter';
  const core = ctx.createRadialGradient(0, -4, 0, 0, -4, 16);
  core.addColorStop(0, `rgba(255,170,250,${0.5 + 0.2 * beat})`); core.addColorStop(1, 'rgba(255,170,250,0)');
  ctx.fillStyle = core; ctx.beginPath(); ctx.arc(0, -4, 16, 0, PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}

export function drawPtero(ctx, b, t) {
  // A pteranodon from the side: each wing is skin stretched from the body out along the
  // arm to the wrist and on along one very long finger, its trailing edge curving back to
  // the hind legs. It beats slowly and bends at the wrist; it folds to scream, and sweeps
  // back to dive.
  const face = b.vx < -5 ? -1 : 1;
  ctx.scale(face * 1.6, 1.6);
  const diving = b.state === 'charge', folding = b.state === 'wind';
  if (diving) ctx.rotate(Math.atan2(b.vy, Math.abs(b.vx)) * 0.7);
  // it soars more than it flaps: bursts of slow beats, then wings held out
  const beat = Math.sin(t * 2.4) * (0.35 + 0.65 * Math.max(0, Math.sin(t * 0.55 + b.hx)));
  const wing = (far) => {
    // facing right: back is -x. The near wing beats between raised-back and level-back;
    // the far one opposite it, below, foreshortened. The finger always sweeps further back
    // than the arm, so the wing is a long narrow scythe, not a sail.
    const k = far ? 0.62 : 1;
    let a, fa, finger = 48;
    if (folding) { a = -2.75; finger = 18; }
    else if (diving) { a = -2.98; finger = 34; }
    else a = far ? -2.55 + 0.3 * beat : -2.2 + 0.6 * beat;
    if (far) a = -a;                       // mirrored below
    fa = far ? a + 0.6 : a - 0.85;         // bent back at the wrist
    const sx = 2, sy = -3;
    const wx = sx + Math.cos(a) * 22 * k, wy = sy + Math.sin(a) * 22 * k;
    const tx = wx + Math.cos(fa) * finger * k, ty = wy + Math.sin(fa) * finger * k;
    const hx = -14, hy = 2;
    const cx = (wx + hx) * 0.5 + (tx - wx) * 0.18, cy = (wy + hy) * 0.5 + (ty - wy) * 0.18;
    const p = new Path2D();
    p.moveTo(sx + 2, sy); p.lineTo(wx, wy); p.lineTo(tx, ty);
    p.quadraticCurveTo(cx, cy, hx, hy);
    p.lineTo(-4, 1); p.closePath();
    return { p, wx, wy, tx, ty };
  };
  const back = wing(true), front = wing(false);
  ctx.fillStyle = 'rgba(48,20,10,0.92)'; ctx.fill(back.p);
  glow(ctx, back.p, '#c8743a', '#ffd8b0', 0.7, 0.5);
  // body: a short torso and a stub of a tail, legs trailing
  const body = poly([[-17, 2], [-8, -4], [6, -6], [13, -4], [11, 2], [-4, 4]]);
  ctx.fillStyle = '#3a1a0c'; ctx.fill(body); glow(ctx, body, '#ffb070', '#fff0dc', 0.9, 1);
  const legs = new Path2D(); legs.moveTo(-12, 3); legs.lineTo(-22, 7); legs.moveTo(-10, 3); legs.lineTo(-21, 4);
  glow(ctx, legs, '#ffb070', '#fff0dc', 0.6, 0.8);
  // neck and head: a long toothless beak and a crest swept back
  const head = poly([[11, -5], [17, -10], [24, -10], [50, -6], [24, -3], [16, -2]]);
  ctx.fillStyle = '#3a1a0c'; ctx.fill(head); glow(ctx, head, '#ffb070', '#fff0dc', 0.9, 1);
  const crest = poly([[19, -10], [-2, -19], [2, -16], [23, -9]]);
  ctx.fillStyle = '#5a240e'; ctx.fill(crest); glow(ctx, crest, '#ff7a3a', '#ffe0c0', 0.8, 1);
  ctx.fillStyle = folding ? '#ff3a1a' : '#ffd070'; ctx.beginPath(); ctx.arc(20, -7.5, 1.6, 0, PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(80,32,14,0.95)'; ctx.fill(front.p);
  glow(ctx, front.p, '#ff9a50', '#ffe8c8', 0.85, 0.95);
  // the long finger, bright along the leading edge
  const lead = new Path2D(); lead.moveTo(4, -3); lead.lineTo(front.wx, front.wy); lead.lineTo(front.tx, front.ty);
  glow(ctx, lead, '#ffc080', '#fff4e0', 1.1, 1);
  if (folding) {
    // the scream
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) {
      const r = ((b.st * 2.5 + k / 3) % 1) * 40 + 8;
      ctx.strokeStyle = `rgba(255,120,60,${0.6 * (1 - r / 48)})`; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(46, -5, r, -0.6, 0.6); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}

// Bombs draw where they will land as well as where they are, so they are not culled with
// the other creatures: the warning glow, the bomb on its arc, the burst.
export function drawBombs(R, G, v) {
  const { ctx } = R, t = G.time;
  for (const b of G.world.bugs) {
    if (b.type !== 'bomb') continue;
    if (b.tx < v.x0 - 200 || b.tx > v.x1 + 200) continue;
    ctx.globalCompositeOperation = 'lighter';
    if (b.warn > 0) {
      // a glow on the spot, tightening as it comes
      const k = b.warn, r = b.blast * (1.4 - k * 0.6);
      const g = ctx.createRadialGradient(b.tx, b.ty, 0, b.tx, b.ty, r);
      g.addColorStop(0, `rgba(255,80,30,${0.12 + 0.35 * k})`); g.addColorStop(1, 'rgba(255,60,20,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.tx, b.ty, r, 0, PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(255,140,60,${0.35 + 0.5 * k})`; ctx.lineWidth = 1.5 + k * 1.5;
      ctx.beginPath(); ctx.ellipse(b.tx, b.ty, r * 0.8, r * 0.25, 0, 0, PI * 2); ctx.stroke();
      if (sin(t * 22) > 0) { ctx.beginPath(); ctx.ellipse(b.tx, b.ty, r * 0.35, r * 0.1, 0, 0, PI * 2); ctx.stroke(); }
    }
    if (b.live && b.y > v.y0 - 60) {
      // the bomb, smoking, on its way down
      for (let k = 1; k <= 8; k++) {
        const x = b.x - b.vx * 0.018 * k, y = b.y - b.vy * 0.018 * k;
        ctx.fillStyle = `rgba(255,${120 + k * 10},40,${0.5 * (1 - k / 9)})`;
        ctx.beginPath(); ctx.arc(x, y, b.r * (1 - k / 11), 0, PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      const rock = ell(b.x, b.y, b.r, b.r * 0.85, 7, t * 4);
      ctx.fillStyle = '#2a0c04'; ctx.fill(rock);
      glow(ctx, rock, '#ff7a2a', '#ffe0a0', 1.1, 1);
      ctx.globalCompositeOperation = 'lighter';
    }
    if (b.boomT > 0) {
      const k = b.boomT / 0.6;
      const g = ctx.createRadialGradient(b.tx, b.ty, 0, b.tx, b.ty, b.blast * 1.3);
      g.addColorStop(0, `rgba(255,230,160,${0.8 * k})`); g.addColorStop(0.4, `rgba(255,110,30,${0.5 * k})`); g.addColorStop(1, 'rgba(255,60,20,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.tx, b.ty, b.blast * 1.3, 0, PI * 2); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}

/* ---------------------------------------------------------------- the sauropod */
// Drawn around its spine, the chain you walk on: the top of its back is the top line of
// the body, and the belly, legs, neck and head hang from it.
export function drawSauropod(R, pl) {
  const { ctx } = R, T = R.T, S = pl.sauro, P = pl.nodes, N = pl.chains[0].nodes;
  const top = [], bot = [];
  for (let i = 0; i < N.length; i++) {
    const p = P[N[i]];
    const a = P[N[max(0, i - 1)]], b = P[N[min(N.length - 1, i + 1)]];
    let tx = b.x - a.x, ty = b.y - a.y; const l = hypot(tx, ty) || 1; tx /= l; ty /= l;
    // the outward normal on the walked side (up for a spine running left to right)
    const nx = ty, ny = -tx;
    const depth = S.depth[i];
    top.push([p.x + nx * p.r, p.y + ny * p.r]);
    bot.push([p.x - nx * depth, p.y - ny * depth]);
  }
  // legs first, behind the body: pillars from the hips and shoulders to the ground
  const legs = new Path2D(), legEdge = new Path2D();
  for (const lg of S.legs) {
    const hp = P[N[lg.at]];
    const hx = hp.x + lg.dx, hy = hp.y + S.depth[lg.at] * 0.55;
    const fx = lg.fx, fy = S.groundY;
    legs.moveTo(hx - lg.w, hy); legs.lineTo((hx + fx) / 2 - lg.w * 0.95 + lg.knee, (hy + fy) / 2); legs.lineTo(fx - lg.w * 0.85, fy); legs.lineTo(fx + lg.w * 0.95, fy);
    legs.lineTo((hx + fx) / 2 + lg.w * 0.95 + lg.knee, (hy + fy) / 2); legs.lineTo(hx + lg.w, hy); legs.closePath();
    legEdge.moveTo(fx - lg.w * 0.85, fy); legEdge.lineTo((hx + fx) / 2 - lg.w * 0.95 + lg.knee, (hy + fy) / 2); legEdge.lineTo(hx - lg.w, hy);
    if (lg.far) continue;
  }
  ctx.fillStyle = T.sauroBelly; ctx.fill(legs);
  glow(ctx, legEdge, T.sauroEdge, T.sauroCore, 0.9, 0.35);
  // the outline runs smooth through its points: an animal, not a girder
  const curve = (path, pts, first) => {
    if (first) path.moveTo(pts[0][0], pts[0][1]); else path.lineTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) path.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    path.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  };
  const body = new Path2D();
  curve(body, top, true);
  curve(body, bot.slice().reverse(), false);
  body.closePath();
  ctx.fillStyle = T.sauroFill; ctx.fill(body);
  // its markings: bands across the back
  const marks = new Path2D();
  for (let i = 2; i < N.length - 3; i += 2) { marks.moveTo(top[i][0], top[i][1]); marks.lineTo((top[i][0] * 0.55 + bot[i][0] * 0.45), (top[i][1] * 0.55 + bot[i][1] * 0.45)); }
  ctx.strokeStyle = T.sauroMark; ctx.lineWidth = 3; ctx.stroke(marks);
  const back = new Path2D(); curve(back, top, true);
  const belly = new Path2D(); curve(belly, bot, true);
  glow(ctx, belly, T.sauroEdge, T.sauroCore, 1, 0.3);
  glow(ctx, back, T.sauroEdge, T.sauroCore, 1.5, 0.95);
  // the head: at the end of the neck, a snout, and an eye that blinks
  const h = P[N[N.length - 1]], hb = P[N[N.length - 2]];
  const ha = atan2(h.y - hb.y, h.x - hb.x);
  ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(ha);
  const head = poly([[-14, -10], [10, -12], [30, -6], [34, 2], [28, 8], [4, 10], [-14, 8]]);
  ctx.fillStyle = T.sauroFill; ctx.fill(head);
  glow(ctx, head, T.sauroEdge, T.sauroCore, 1.1, 0.9);
  const blink = (R.t * 0.4 + pl.id) % 4 < 0.12;
  ctx.fillStyle = '#ffe080';
  if (blink) ctx.fillRect(3, -5, 7, 1.2); else { ctx.beginPath(); ctx.arc(6, -4, 2.4, 0, PI * 2); ctx.fill(); }
  ctx.strokeStyle = 'rgba(232,166,90,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(14, 5); ctx.lineTo(31, 3); ctx.stroke();
  ctx.restore();
}

/* ---------------------------------------------------------------- the tyrannosaur */
// Drawn from its pose (trex.js): the far leg, the body from tail tip to neck, the near
// leg, then the head with a jaw that drops open. Its eyes burn red when it is about to lunge.
export function drawRex(R, rex, v) {
  if (rex.x - 420 > v.x1 || rex.x + 520 < v.x0) return;
  const { ctx } = R, t = R.t, P = rexPose(rex, t);
  const FILL = '#1c0d08', BELLY = '#120806', EDGE = '#ff8a3a', CORE = '#ffe2c0';
  const sw = (rex.v > 20 ? sin(PI * rex.d / REX.stride) * 0.6 : sin(t * 0.8)) * 6;
  const curve = (path, pts, first) => {
    if (first) path.moveTo(pts[0][0], pts[0][1]); else path.lineTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) path.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    path.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  };
  const limb = (path, a, b, wa, wb) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    path.moveTo(a[0] + nx * wa, a[1] + ny * wa); path.lineTo(b[0] + nx * wb, b[1] + ny * wb);
    path.lineTo(b[0] - nx * wb, b[1] - ny * wb); path.lineTo(a[0] - nx * wa, a[1] - ny * wa); path.closePath();
  };
  // a leg: hip, knee forward, a raised heel, three toes on the ground
  const leg = (f, far) => {
    const J = P.L(12, 24), foot = [f.x, rex.y - f.lift];
    const A = [foot[0] - 22 - 40 * P.c, foot[1] - 48 + 30 * P.c];
    const l1 = 100, l2 = 92;
    let dx = A[0] - J[0], dy = A[1] - J[1], d = hypot(dx, dy) || 1;
    const dd = min(l1 + l2 - 1, max(abs(l1 - l2) + 4, d));
    const base = atan2(dy, dx), a1 = Math.acos(max(-1, min(1, (l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd))));
    const K = [J[0] + l1 * cos(base - a1), J[1] + l1 * sin(base - a1)];
    const p = new Path2D();
    limb(p, J, K, 30, 17); limb(p, K, A, 14, 9); limb(p, A, foot, 9, 6);
    p.moveTo(foot[0] - 8, foot[1]); p.lineTo(foot[0] + 26, foot[1] - 2); p.lineTo(foot[0] + 30, foot[1] + 1); p.lineTo(foot[0] - 10, foot[1] + 2); p.closePath();
    const e = new Path2D(); e.moveTo(J[0] + 28, J[1]); e.lineTo(K[0] + 16, K[1]); e.lineTo(A[0] + 8, A[1]); e.lineTo(foot[0] + 30, foot[1]);
    ctx.fillStyle = far ? BELLY : FILL; ctx.fill(p);
    glow(ctx, e, EDGE, CORE, far ? 0.7 : 1, far ? 0.3 : 0.7);
  };
  leg(rex.feet[1], true);
  // the body: the top line from the tail tip over the hips to the neck, the belly back
  const top = [[-330, 32 + sw * 2], [-250, 8 + sw], [-150, -22 + sw * 0.4], [-60, -44], [0, -52], [70, -52], [128, -40], [160, -46], [176, -56]].map(([x, y]) => P.L(x, y));
  const bot = [[-330, 37 + sw * 2], [-250, 24 + sw], [-150, 12 + sw * 0.4], [-60, 26], [0, 44], [62, 64], [118, 44], [150, 12], [170, -6]].map(([x, y]) => P.L(x, y));
  const body = new Path2D(); curve(body, top, true); curve(body, bot.slice().reverse(), false); body.closePath();
  ctx.fillStyle = FILL; ctx.fill(body);
  const marks = new Path2D();
  for (let i = 1; i < 7; i++) { const a = top[i], b = bot[i]; marks.moveTo(a[0], a[1]); marks.lineTo(a[0] * 0.6 + b[0] * 0.4, a[1] * 0.6 + b[1] * 0.4); }
  ctx.strokeStyle = 'rgba(255,138,58,0.22)'; ctx.lineWidth = 4; ctx.stroke(marks);
  const back = new Path2D(); curve(back, top, true);
  const belly = new Path2D(); curve(belly, bot, true);
  glow(ctx, belly, EDGE, CORE, 1, 0.3);
  glow(ctx, back, EDGE, CORE, 1.6, 0.95);
  // the little arms
  const arm = new Path2D(), sh = P.L(120, 34), el = P.L(140, 52 + sw * 0.3), hd = P.L(154, 44);
  limb(arm, sh, el, 6, 4); limb(arm, el, hd, 4, 2.5);
  ctx.fillStyle = FILL; ctx.fill(arm); glow(ctx, arm, EDGE, CORE, 0.7, 0.6);
  leg(rex.feet[0], false);
  // the head: a skull, and a jaw hinged at the back that drops open
  const H = P.H, ja = rex.jaw * 0.6;
  const Jw = (x, y) => { const cx = x - 14, cy = y - 6; return H(14 + cx * cos(ja) - cy * sin(ja), 6 + cx * sin(ja) + cy * cos(ja)); };
  const jawPts = [[6, 4], [40, 6], [100, 8], [106, 13], [84, 22], [40, 24], [8, 20]].map(([x, y]) => Jw(x, y));
  const jaw = poly(jawPts);
  ctx.fillStyle = BELLY; ctx.fill(jaw); glow(ctx, jaw, EDGE, CORE, 1, 0.8);
  const skull = poly([[-6, -22], [30, -28], [70, -22], [108, -10], [118, -2], [116, 6], [60, 8], [10, 10], [-8, 6]].map(([x, y]) => H(x, y)));
  ctx.fillStyle = FILL; ctx.fill(skull);
  // teeth, top and bottom
  ctx.fillStyle = '#ffe8d0';
  const teeth = new Path2D();
  for (let x = 34; x < 112; x += 9) { const a = H(x, 6), b = H(x + 3, 14), c = H(x + 6, 6); teeth.moveTo(a[0], a[1]); teeth.lineTo(b[0], b[1]); teeth.lineTo(c[0], c[1]); }
  for (let x = 40; x < 100; x += 10) { const a = Jw(x, 8), b = Jw(x + 3, 1), c = Jw(x + 6, 8); teeth.moveTo(a[0], a[1]); teeth.lineTo(b[0], b[1]); teeth.lineTo(c[0], c[1]); }
  ctx.fill(teeth);
  glow(ctx, skull, EDGE, CORE, 1.3, 0.95);
  // the eye: shut asleep, amber awake, red as it lunges
  const eye = H(34, -13);
  if (rex.state === 'sleep') { ctx.strokeStyle = 'rgba(255,200,120,0.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(eye[0] - 5, eye[1]); ctx.lineTo(eye[0] + 5, eye[1] + 1); ctx.stroke(); }
  else {
    const r = rex.rage;
    if (r > 0.05) {
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(eye[0], eye[1], 0, eye[0], eye[1], 26);
      g.addColorStop(0, `rgba(255,60,30,${0.7 * r})`); g.addColorStop(1, 'rgba(255,40,20,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(eye[0], eye[1], 26, 0, PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.fillStyle = r > 0.3 ? '#ff3a1a' : '#ffd040';
    ctx.beginPath(); ctx.arc(eye[0], eye[1], 3.4, 0, PI * 2); ctx.fill();
  }
  // asleep, its breath; awake and wide-jawed, the roar
  if (rex.state === 'sleep') {
    const s = (t * 0.45) % 1, n = H(122, 0);
    ctx.fillStyle = `rgba(255,190,140,${0.25 * (1 - s)})`; ctx.beginPath(); ctx.arc(n[0] + s * 30, n[1] - s * 14, 3 + s * 9, 0, PI * 2); ctx.fill();
  } else if (rex.jaw > 0.8) {
    const mo = H(118, 10);
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) {
      const r = ((t * 2.2 + k / 3) % 1) * 70 + 12;
      ctx.strokeStyle = `rgba(255,140,70,${0.55 * (1 - r / 82)})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(mo[0], mo[1], r, P.ha - 0.6, P.ha + 0.6); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}

/* ---------------------------------------------------------------- ships */
// A hull, drawn round its deck (the chain you walk on): planking down to the keel, rails
// along the decks, two rows of gunports with their cannon, the stern castle's lit windows
// and lantern, a figurehead at the bow. The water drawn over it later hides what is below
// the waterline.
const KEEL = {
  galleon: [[600, 80], [400, 104], [0, 124], [-400, 108], [-600, 72]],
  boat: [[80, 10], [0, 16], [-80, 10]],
};
export function drawHull(R, pl) {
  const { ctx } = R, T = R.T, S = pl.ship, P = pl.shipPose, N = pl.chains[0].nodes;
  // a pirate ship is black: tarred hull, cold grey trim
  const EDGE = S.dark ? '#9aa8c8' : T.hullEdge || '#e0a060', CORE = S.dark ? '#eef3ff' : T.hullCore || '#fff0d8';
  const FILL = S.dark ? '#08080c' : T.hullFill || '#140c08', MARK = S.dark ? 'rgba(154,168,200,0.2)' : T.hullMark || 'rgba(224,160,96,0.22)';
  const at = (lx, ly) => S.at(P, lx, ly);
  const top = N.map(i => [pl.nodes[i].x, pl.nodes[i].y]);
  const keel = (KEEL[S.kind] || KEEL.galleon).map(([lx, ly]) => at(lx, ly));
  const big = S.kind !== 'boat';
  const body = new Path2D();
  body.moveTo(top[0][0], top[0][1]);
  for (const q of top) body.lineTo(q[0], q[1]);
  for (const q of keel) body.lineTo(q[0], q[1]);
  body.closePath();
  ctx.fillStyle = FILL; ctx.fill(body);
  // planking: lines that follow the sheer, down the side
  const planks = new Path2D();
  const x0 = S.deck[0][0], x1 = S.deck[S.deck.length - 1][0];
  for (let k = 1; k <= (big ? 6 : 2); k++) {
    for (let i = 0; i <= 16; i++) {
      const u = i / 16, lx = x0 + (x1 - x0) * (0.04 + 0.92 * u);
      const ly = (big ? -205 : -36) + k * (big ? 50 : 14) + 22 * Math.pow(2 * u - 1, 2) * k * (big ? 0.5 : 0.25);
      const q = at(lx, ly);
      if (i === 0) planks.moveTo(q[0], q[1]); else planks.lineTo(q[0], q[1]);
    }
  }
  ctx.strokeStyle = MARK; ctx.lineWidth = 2; ctx.stroke(planks);
  const outline = new Path2D(); outline.moveTo(keel[0][0], keel[0][1]); for (const q of keel) outline.lineTo(q[0], q[1]);
  glow(ctx, outline, EDGE, CORE, 0.9, 0.35);
  const deckLine = new Path2D(); deckLine.moveTo(top[0][0], top[0][1]); for (const q of top) deckLine.lineTo(q[0], q[1]);
  glow(ctx, deckLine, EDGE, CORE, 1.4, 0.95);
  if (!big) return;
  // rails: posts along every deck (not the sides) and a rail along their tops
  const rail = new Path2D(), posts = new Path2D();
  for (let i = 1; i < S.deck.length - 2; i++) {
    const [ax, ay] = S.deck[i], [bx, by] = S.deck[i + 1];
    if (Math.abs(by - ay) > Math.abs(bx - ax)) continue;
    const n = Math.max(1, Math.round((bx - ax) / 34));
    for (let k = 0; k <= n; k++) {
      const lx = ax + (bx - ax) * k / n, ly = ay + (by - ay) * k / n;
      const a = at(lx, ly), b = at(lx, ly - 26);
      posts.moveTo(a[0], a[1]); posts.lineTo(b[0], b[1]);
      if (k === 0) rail.moveTo(b[0], b[1]); else rail.lineTo(b[0], b[1]);
    }
  }
  ctx.strokeStyle = S.dark ? 'rgba(154,168,200,0.4)' : 'rgba(224,160,96,0.45)'; ctx.lineWidth = 1.6; ctx.stroke(posts);
  glow(ctx, rail, EDGE, CORE, 0.8, 0.6);
  // gunports, two rows, a cannon's muzzle in each
  const ports = new Path2D(), guns = new Path2D();
  for (const [row, y] of [[0, -160], [1, -88]]) for (let lx = -380 + row * 45; lx <= 360; lx += 90) {
    const q = [at(lx - 14, y), at(lx + 14, y), at(lx + 14, y + 26), at(lx - 14, y + 26)];
    ports.moveTo(q[0][0], q[0][1]); for (const p of q) ports.lineTo(p[0], p[1]); ports.closePath();
    const m0 = at(lx - 5, y + 8), m1 = at(lx + 5, y + 8), m2 = at(lx + 5, y + 18), m3 = at(lx - 5, y + 18);
    guns.moveTo(m0[0], m0[1]); guns.lineTo(m1[0], m1[1]); guns.lineTo(m2[0], m2[1]); guns.lineTo(m3[0], m3[1]); guns.closePath();
  }
  ctx.fillStyle = '#05030a'; ctx.fill(ports);
  glow(ctx, ports, EDGE, CORE, 0.7, 0.6);
  ctx.fillStyle = '#1c1c22'; ctx.fill(guns);
  glow(ctx, guns, '#8a94a8', '#e0e8ff', 0.6, 0.6);
  // the stern castle: rows of lit windows, and the lantern above
  ctx.globalCompositeOperation = 'lighter';
  for (const [wx, wy] of [[-640, -300], [-600, -300], [-560, -300], [-640, -255], [-600, -255]]) {
    const q = at(wx, wy);
    ctx.fillStyle = S.dark ? 'rgba(120,255,170,0.45)' : 'rgba(255,190,90,0.75)'; ctx.fillRect(q[0] - 7, q[1] - 9, 14, 18);
  }
  const L = at(-668, -392);
  const g = ctx.createRadialGradient(L[0], L[1], 0, L[0], L[1], 60);
  g.addColorStop(0, 'rgba(255,200,110,0.55)'); g.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(L[0], L[1], 60, 0, PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#ffe2a0'; ctx.beginPath(); ctx.arc(L[0], L[1], 5, 0, PI * 2); ctx.fill();
  const stern = new Path2D(); stern.moveTo(...at(-668, -345)); stern.lineTo(...at(-668, -392));
  glow(ctx, stern, EDGE, CORE, 0.8, 0.7);
  // a figurehead under the bow: a carved woman leaning out over the sea
  const fh = [at(700, -290), at(752, -270), at(770, -240), at(750, -228), at(728, -200), at(706, -206)];
  const fig = new Path2D(); fig.moveTo(fh[0][0], fh[0][1]); for (const q of fh) fig.lineTo(q[0], q[1]); fig.closePath();
  ctx.fillStyle = FILL; ctx.fill(fig);
  glow(ctx, fig, S.dark ? '#c8d0e8' : '#f0c070', '#fff4d8', 1, 0.85);
}

// A mast's canvas and colours: a sail hanging from each yard, carried by the yard's own
// arms so it swings and tilts with them, bellied by the wind; at the masthead, the black
// flag. Drawn behind the mast.
export function drawRig(R, pl) {
  const { ctx } = R, t = R.t, P = pl.nodes;
  for (const sl of pl.sails || []) {
    const l = pl.chains[sl.l].nodes, r = pl.chains[sl.r].nodes;
    const topLine = [...l.slice().reverse(), ...r.slice(1)].map(i => [P[i].x, P[i].y]);
    const n = topLine.length - 1, belly = 22 + 8 * sin(t * 0.9 + sl.drop * 0.01);
    // a pirate's sails are black and torn: the foot ragged, a hole or two
    const rag = pl.dark ? 1 : 0;
    const bottom = topLine.map(([x, y], i) => { const u = i / n; return [x + belly * sin(PI * u) * 0.6, y + sl.drop - belly * 0.4 * sin(PI * u) - rag * (i % 2 ? 26 : 4) * (0.6 + 0.4 * sin(i * 2.7 + sl.drop))]; });
    const sail = new Path2D();
    sail.moveTo(topLine[0][0], topLine[0][1]);
    for (const q of topLine) sail.lineTo(q[0], q[1]);
    for (let i = bottom.length - 1; i >= 0; i--) {
      const [x, y] = bottom[i];
      const cx = x + belly * 0.5, cy = y;
      if (i === bottom.length - 1) sail.lineTo(x, y); else sail.quadraticCurveTo(cx, cy + 6, x, y);
    }
    sail.closePath();
    // a pirate's are shot through: holes, part of the sail's own shape, filled even-odd
    if (pl.dark) for (let k = 1; k < n - 1; k += 2) {
      const a = topLine[k], b = bottom[k], hx = a[0] * 0.5 + b[0] * 0.5, hy = a[1] * 0.45 + b[1] * 0.55, rx = 9 + (k % 3) * 4;
      sail.moveTo(hx + rx * cos(k), hy + rx * sin(k));   // each hole its own outline, not joined to the last
      sail.ellipse(hx, hy, rx, 6 + (k % 2) * 4, k, 0, PI * 2);
    }
    ctx.fillStyle = pl.dark ? 'rgba(10,10,14,0.62)' : 'rgba(232,218,184,0.16)'; ctx.fill(sail, 'evenodd');
    const seams = new Path2D();
    for (let i = 1; i < n; i += 1) { seams.moveTo(topLine[i][0], topLine[i][1]); seams.lineTo(bottom[i][0], bottom[i][1]); }
    ctx.strokeStyle = pl.dark ? 'rgba(150,160,190,0.14)' : 'rgba(232,218,184,0.18)'; ctx.lineWidth = 1; ctx.stroke(seams);
    glow(ctx, sail, pl.dark ? '#8a94b0' : '#e8dab8', pl.dark ? '#e0e8ff' : '#fffaf0', 0.8, 0.55);
  }
  if (pl.flag) {
    // a flag on its staff above the masthead, rippling: a pirate's black flag, or the Union
    const N = pl.chains[0].nodes;
    let a = P[N[N.length - 1]], b = P[N[N.length - 2]], ux = a.x - b.x, uy = a.y - b.y, len = 60;
    if (pl.nest) {
      // over a crow's nest the staff stands at the basket's far rim, so the floor is clear
      const r = pl.chains[pl.nest.r].nodes, l = pl.chains[pl.nest.l].nodes, e = P[r[r.length - 1]], f = P[l[l.length - 1]];
      const fx = e.x - f.x, fy = e.y - f.y, fl = Math.hypot(fx, fy) || 1;
      ux = fy / fl; uy = -fx / fl;
      a = { x: e.x + fx / fl * 4 + ux * 18, y: e.y + fy / fl * 4 + uy * 18 }; len = 90;
    }
    const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
    const top = [a.x + ux * len, a.y + uy * len];
    const staff = new Path2D(); staff.moveTo(a.x, a.y); staff.lineTo(top[0], top[1]);
    glow(ctx, staff, '#d89a5a', '#ffe6c8', 0.8, 0.8);
    const W = 74, H = 46, pts = [];
    for (let i = 0; i <= 6; i++) { const u = i / 6, w = sin(t * 4 - u * 5) * 6 * u; pts.push([top[0] + W * u, top[1] + w]); }
    const flag = new Path2D(); flag.moveTo(pts[0][0], pts[0][1]);
    for (const q of pts) flag.lineTo(q[0], q[1]);
    for (let i = pts.length - 1; i >= 0; i--) flag.lineTo(pts[i][0], pts[i][1] + H);
    flag.closePath();
    if (pl.flag === 'union') {
      // the Union Flag of 1707 (before St Patrick's saltire): St George's red cross, edged
      // white, over St Andrew's white saltire on blue; drawn along the ripple
      const q = (u, v) => [top[0] + W * u, top[1] + sin(t * 4 - u * 5) * 6 * u + H * v];
      const line = (u0, v0, u1, v1) => { const p = new Path2D(); for (let i = 0; i <= 8; i++) { const k = i / 8, r = q(u0 + (u1 - u0) * k, v0 + (v1 - v0) * k); if (i) p.lineTo(r[0], r[1]); else p.moveTo(r[0], r[1]); } return p; };
      ctx.save(); ctx.clip(flag);
      ctx.fillStyle = '#1a2f6e'; ctx.fill(flag);
      ctx.strokeStyle = '#f4f2ea'; ctx.lineWidth = H * 0.2;
      ctx.stroke(line(0, 0, 1, 1)); ctx.stroke(line(1, 0, 0, 1));
      const cross = [line(0.5, -0.1, 0.5, 1.1), line(-0.05, 0.5, 1.05, 0.5)];
      ctx.lineWidth = H * 0.34; for (const c of cross) ctx.stroke(c);
      ctx.strokeStyle = '#c8202e'; ctx.lineWidth = H * 0.2; for (const c of cross) ctx.stroke(c);
      ctx.restore();
      glow(ctx, flag, '#c8d0e0', '#ffffff', 0.7, 0.5);
      return;
    }
    ctx.fillStyle = '#060608'; ctx.fill(flag);
    glow(ctx, flag, '#9aa0b0', '#ffffff', 0.7, 0.6);
    // the skull and crossed bones
    const cx = top[0] + W * 0.5, cy = top[1] + H * 0.45 + sin(t * 4 - 2.5) * 3;
    ctx.fillStyle = '#f2efe6';
    ctx.beginPath(); ctx.arc(cx, cy - 4, 8, 0, PI * 2); ctx.fill();
    ctx.fillRect(cx - 5, cy + 2, 10, 6);
    ctx.fillStyle = '#060608'; ctx.beginPath(); ctx.arc(cx - 3, cy - 4, 2.2, 0, PI * 2); ctx.arc(cx + 3, cy - 4, 2.2, 0, PI * 2); ctx.fill();
    ctx.strokeStyle = '#f2efe6'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(cx - 14, cy + 4); ctx.lineTo(cx + 14, cy + 16); ctx.moveTo(cx + 14, cy + 4); ctx.lineTo(cx - 14, cy + 16); ctx.stroke();
  }
}

/* ---------------------------------------------------------------- coconuts and the chest */
export function drawCoconuts(R, list, v) {
  const { ctx } = R;
  for (const c of list) {
    if (c.x < v.x0 || c.x > v.x1 || c.y < v.y0 || c.y > v.y1 || c.y > 900) continue;
    const shell = ell(c.x, c.y, c.r, c.r * 0.92, 9, c.ang);
    ctx.fillStyle = '#2a1a0c'; ctx.fill(shell);
    glow(ctx, shell, '#c8925a', '#fff0d8', 0.9, 0.85);
    // its three eyes, turning as it rolls
    ctx.fillStyle = '#0c0704';
    for (let k = 0; k < 3; k++) { const a = c.ang + k * 0.5; ctx.beginPath(); ctx.arc(c.x + cos(a) * c.r * 0.45, c.y + sin(a) * c.r * 0.45, 1.7, 0, PI * 2); ctx.fill(); }
  }
}

// A treasure chest: banded wood, a lock, and a lid that swings open on gold when you reach it.
export function drawChest(R, G, ch) {
  const { ctx } = R, t = R.t;
  ch.open = G.won ? Math.min(1, (G.winT || 0) * 1.4) : 0;   // swings open over the first moments of the win
  const x = ch.x, y = ch.y, w = 84, h = 46;
  ctx.save(); ctx.translate(x, y);
  // the gold inside, glowing up past the lid
  ctx.globalCompositeOperation = 'lighter';
  const k = 0.35 + 0.65 * ch.open + 0.08 * sin(t * 3);
  const g = ctx.createRadialGradient(0, -h, 0, 0, -h, 120);
  g.addColorStop(0, `rgba(255,214,90,${0.5 * k})`); g.addColorStop(1, 'rgba(255,170,40,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -h, 120, 0, PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  if (ch.open > 0.2) {
    ctx.fillStyle = '#ffcf4a';
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.ellipse(-30 + i * 7.5, -h + 4 - (i % 3) * 4, 6, 3, 0, 0, PI * 2); ctx.fill(); }
  }
  const box = poly([[-w / 2, 0], [-w / 2, -h], [w / 2, -h], [w / 2, 0]]);
  ctx.fillStyle = '#2a160a'; ctx.fill(box);
  glow(ctx, box, '#e0a060', '#fff0d8', 1.1, 0.9);
  const bands = new Path2D();
  for (const bx of [-w / 2 + 12, w / 2 - 12]) { bands.moveTo(bx, 0); bands.lineTo(bx, -h); }
  bands.moveTo(-w / 2, -h * 0.45); bands.lineTo(w / 2, -h * 0.45);
  glow(ctx, bands, '#d8b04a', '#fff0b0', 0.9, 0.85);
  ctx.fillStyle = '#ffd24a'; ctx.fillRect(-6, -h + 2, 12, 14);
  // the lid, hinged at the back, rounded
  ctx.translate(-w / 2, -h); ctx.rotate(-ch.open * 1.9);
  const lid = new Path2D(); lid.moveTo(0, 0); lid.lineTo(0, -10);
  lid.quadraticCurveTo(w / 2, -34, w, -10); lid.lineTo(w, 0); lid.closePath();
  ctx.fillStyle = '#2a160a'; ctx.fill(lid);
  glow(ctx, lid, '#e0a060', '#fff0d8', 1.1, 0.9);
  ctx.restore();
}

/* ---------------------------------------------------------------- sharks and cannon */
// One shark, the same shape swimming and leaping: a body about seven times as long as its
// dorsal fin is tall, the fin growing out of the back. Swimming, the back rides just under
// the surface, so the fin standing out of the water is the top of the body below it.
const SHARK_S = 1.9;
const SHARK_BODY = [[46, 0], [30, -11], [0, -14], [-30, -9], [-48, -3], [-64, -18], [-58, 0], [-64, 16], [-48, 4], [-30, 9], [0, 12], [26, 9]];
// rooted well inside the back, so no water shows between fin and body
const SHARK_DORSAL = [[8, -6], [4, -15], [-6, -36], [-11, -35], [-18, -11], [-18, -6]];
const SHARK_FIN_X = -6;          // the fin's tip, in the body's frame: where b.x is
const SHARK_BACK = 14;           // the top of the back, below the body's centre line
// where a swimming shark's body sits: the fin's tip over b.x, the back 4 below the surface
function sharkFrame(ctx, b) {
  const d = b.dir || 1;
  ctx.translate(b.x - d * SHARK_FIN_X * SHARK_S, b.waterY + 4 + SHARK_BACK * SHARK_S);
  ctx.scale(d * SHARK_S, SHARK_S);
}
// A shark, in world terms (it crosses the surface): circling, its fin and the wake it
// cuts; in its tell, the fin racing in with rings where it will break the water; leaping,
// the whole fish, jaws open.
export function drawShark(ctx, b, t) {
  const wy = b.waterY, d = b.dir || 1;
  ctx.translate(-b.x, -b.y);
  if (b.state !== 'leap') {
    // the fin: the body's own, out of the water (the rest of the body is drawn under the
    // surface: drawSharkUnder, after the water, which hides the fin's root)
    ctx.save(); sharkFrame(ctx, b);
    const fin = poly(SHARK_DORSAL);
    ctx.fillStyle = '#16202a'; ctx.fill(fin);
    ctx.restore();
    // its outline, in world units so it reads at any zoom
    ctx.save(); sharkFrame(ctx, b);
    ctx.strokeStyle = 'rgba(200,228,245,0.9)'; ctx.lineWidth = 2.2 / SHARK_S; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(4, -15); ctx.lineTo(-6, -36); ctx.lineTo(-11, -35); ctx.lineTo(-18, -11); ctx.stroke();
    ctx.restore();
    // white water cut at its leading edge
    ctx.fillStyle = 'rgba(245,255,252,0.85)';
    ctx.beginPath(); ctx.ellipse(b.x + d * 22, wy + 1, 18, 3, 0, 0, PI * 2); ctx.fill();
    if (b.state === 'tell') {
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        const r = ((b.st * 1.6 + k / 3) % 1) * 46 + 6;
        ctx.strokeStyle = `rgba(200,255,250,${0.6 * (1 - r / 52)})`; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(b.aimX, wy + 2, r, r * 0.25, 0, 0, PI * 2); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    return;
  }
  // leaping: nose up along its flight, jaws open
  const a = atan2(b.vy, b.vx);
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(a); ctx.scale(SHARK_S, SHARK_S);
  const body = poly([...SHARK_BODY.slice(0, 2), ...SHARK_DORSAL.slice(1, 5), ...SHARK_BODY.slice(3)]);
  ctx.fillStyle = '#2a3440'; ctx.fill(body);
  glow(ctx, body, '#a8c0d0', '#f0faff', 1.2, 0.95);
  const belly = poly([[40, 4], [0, 12], [-30, 9], [0, 6]]);
  ctx.fillStyle = 'rgba(230,240,245,0.85)'; ctx.fill(belly);
  // the jaws and their teeth
  ctx.fillStyle = '#3a0a10';
  ctx.beginPath(); ctx.moveTo(46, 0); ctx.lineTo(24, 2); ctx.lineTo(40, 9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(27 + k * 4.5, 2); ctx.lineTo(29 + k * 4.5, 6); ctx.lineTo(31 + k * 4.5, 2); ctx.fill(); }
  ctx.fillStyle = '#05080a'; ctx.beginPath(); ctx.arc(32, -6, 2.4, 0, PI * 2); ctx.fill();
  ctx.restore();
}

// The navy's fire: a warning at the edge of the screen where a shot is coming (the height
// it will cross at, pulsing faster as it nears), the shots in flight with their smoke, and
// the smoke at the guns.
export function drawHarbourFX(R, G, w) {
  const { ctx } = R, t = R.t;
  const left = R.cam.x - R.canvas.width / 2 / R.z;
  // the holes torn in her side, riding her: black, their rims splintered and glowing
  if (w.holes.length) {
    const S = w.pirate.ship, Pp = w.pirate.shipPose;
    for (const h of w.holes) {
      const path = new Path2D();
      h.pts.forEach(([lx, ly], i) => { const q = S.at(Pp, lx, ly); if (i) path.lineTo(q[0], q[1]); else path.moveTo(q[0], q[1]); });
      path.closePath();
      ctx.fillStyle = '#030203'; ctx.fill(path);
      glow(ctx, path, '#ff9a50', '#ffe0b0', 1.4, 0.8);
      // splinters bent out at the rim
      const sp = new Path2D();
      h.pts.forEach(([lx, ly], i) => { if (i % 2) return; const q = S.at(Pp, lx, ly), o = S.at(Pp, h.lx + (lx - h.lx) * 1.45, h.ly + (ly - h.ly) * 1.45); sp.moveTo(q[0], q[1]); sp.lineTo(o[0], o[1]); });
      ctx.strokeStyle = 'rgba(216,154,90,0.9)'; ctx.lineWidth = 4; ctx.stroke(sp);
    }
  }
  // timber: planks and splinters, spinning through the air and afloat
  for (const d of w.debris) {
    const k = Math.min(1, d.life / 1.5);
    ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.a); ctx.globalAlpha = k;
    ctx.fillStyle = '#5a3a20'; ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
    ctx.strokeStyle = '#e0a868'; ctx.lineWidth = 2; ctx.strokeRect(-d.w / 2, -d.h / 2, d.w, d.h);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  for (const p of w.smoke) {
    const k = p.life / p.max;
    if (p.water) { ctx.fillStyle = `rgba(225,250,255,${0.75 * k})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.4 - k * 0.4), 0, PI * 2); ctx.fill(); continue; }
    ctx.fillStyle = `rgba(200,200,205,${0.35 * k})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.6 - k * 0.6), 0, PI * 2); ctx.fill();
  }
  for (const wn of w.warnings) {
    // at the gun's muzzle: a red glow swelling, and a line along where the shot is laid
    const k = 1 - Math.max(0, wn.t) / 1.0, x = wn.x, y = wn.y, s = 1 / R.z;
    const pulse = 0.5 + 0.5 * sin(t * (10 + 20 * k));
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 0, x, y, (30 + 40 * k) * s);
    g.addColorStop(0, `rgba(255,70,40,${0.4 + 0.45 * pulse})`); g.addColorStop(1, 'rgba(255,40,20,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, (30 + 40 * k) * s, 0, PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = `rgba(255,90,70,${0.6 + 0.4 * pulse})`; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.arc(x, y, 16 * s, 0, PI * 2); ctx.stroke();
    ctx.strokeStyle = `rgba(255,90,70,${0.18 + 0.4 * k})`; ctx.lineWidth = (1.5 + 2 * k) * s; ctx.setLineDash([16 * s, 12 * s]);
    ctx.beginPath(); ctx.moveTo(x + wn.dx * 24 * s, y + wn.dy * 24 * s); ctx.lineTo(x + wn.dx * 6000, y + wn.dy * 6000); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const sh of w.shots) {
    // drawn large: the camera is far out at sea, and a shot must read at a glance
    const r = Math.max(sh.flat ? 18 : 12, 7 / R.z);
    // its trail of smoke, long behind a flat shot
    ctx.strokeStyle = 'rgba(225,225,230,0.3)'; ctx.lineWidth = r * 0.9;
    ctx.beginPath(); ctx.moveTo(sh.x, sh.y); ctx.lineTo(sh.x - sh.vx * (sh.flat ? 0.22 : 0.06), sh.y - sh.vy * (sh.flat ? 0.22 : 0.06)); ctx.stroke();
    const ball = ell(sh.x, sh.y, r, r, 10);
    ctx.fillStyle = '#0c0c10'; ctx.fill(ball); glow(ctx, ball, '#ff8a50', '#fff0d0', 1, 0.9);
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(sh.x + r * 0.3, sh.y - r * 0.35, r * 0.25, 0, PI * 2); ctx.fill();
  }
}

// The sky of the way to shore (harbour): a rainbow over the island, soft clouds along the
// way, flocks of seabirds crossing it. Only to look at, behind everything; it comes in with
// sky.on.
export function drawHarbourSky(R, sky, view) {
  if (!sky || !(sky.on > 0)) return;
  const { ctx } = R, t = R.t, a = sky.on;
  // the rainbow: soft bands, faint at their feet
  const rb = sky.rainbow;
  if (rb.x - rb.r < view.x1 && rb.x + rb.r > view.x0 && rb.y - rb.r < view.y1) {
    const cols = ['255,70,70', '255,150,60', '255,230,90', '110,230,110', '90,170,255', '150,110,240'];
    ctx.globalCompositeOperation = 'lighter';
    cols.forEach((c, i) => {
      const r = rb.r - i * 26;
      const g = ctx.createLinearGradient(0, rb.y - rb.r, 0, rb.y);
      g.addColorStop(0, `rgba(${c},${0.17 * a})`); g.addColorStop(0.75, `rgba(${c},${0.08 * a})`); g.addColorStop(1, `rgba(${c},0)`);
      ctx.strokeStyle = g; ctx.lineWidth = 28;
      ctx.beginPath(); ctx.arc(rb.x, rb.y, r, PI, PI * 2); ctx.stroke();
    });
    ctx.globalCompositeOperation = 'source-over';
  }
  // clouds: puffs, lit warm from below
  for (const c of sky.clouds) {
    if (c.x + c.w < view.x0 || c.x - c.w > view.x1) continue;
    const dx = sin(t * 0.2 + c.x) * 8;
    for (let k = 0; k < 5; k++) {
      const px = c.x + dx + (k - 2) * c.w * 0.32, py = c.y - (k % 2) * c.h * 0.35, r = c.h * (0.75 + 0.25 * ((k * 7) % 3));
      const g = ctx.createRadialGradient(px, py - r * 0.3, 0, px, py, r * 1.3);
      g.addColorStop(0, `rgba(255,250,240,${0.85 * a})`); g.addColorStop(0.7, `rgba(255,220,200,${0.55 * a})`); g.addColorStop(1, 'rgba(255,200,180,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r * 1.3, 0, PI * 2); ctx.fill();
    }
  }
  // flocks: dark gull Vs, wings beating
  ctx.strokeStyle = `rgba(40,30,40,${0.75 * a})`; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const f of sky.flocks) {
    if (f.x + 300 < view.x0 || f.x - 300 > view.x1) continue;
    for (const b of f.birds) {
      const x = f.x + b.dy * 1.4, y = f.y + b.dx * 0.6 + sin(t * 1.5 + b.ph) * 6, w = sin(t * 9 + b.ph * 3) * 7;
      ctx.beginPath(); ctx.moveTo(x - 13, y - w); ctx.quadraticCurveTo(x - 5, y - 4 - w * 0.4, x, y); ctx.quadraticCurveTo(x + 5, y - 4 - w * 0.4, x + 13, y - w); ctx.stroke();
    }
  }
}

// A crab, side on, at its own origin: a red-orange shell, three legs a side scuttling as
// it moves, claws up when cornered, eyes on stalks.
export function drawCrab(ctx, b, t) {
  // turned to the surface it is on: up a trunk, along a crate's side
  if (b.nx !== undefined) ctx.rotate(Math.atan2(b.nx, -b.ny));
  const walk = Math.abs(b.vx) > 8 ? t * 22 : 0, up = b.claws || 0;
  ctx.strokeStyle = '#ff9a6a'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  const legs = new Path2D();
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    const x0 = s * (6 + k * 3), ph = sin(walk + k * 2.1 + (s > 0 ? 0 : PI)) * 3;
    legs.moveTo(x0, 2); legs.lineTo(x0 + s * 7, -2 + ph * 0.5); legs.lineTo(x0 + s * 10 + ph, 9);
  }
  ctx.stroke(legs);
  // claws: on the ground picking, or raised
  for (const s of [-1, 1]) {
    const ax = s * 12, ay = -2, cx = s * (17 + 2 * up), cy = -4 - 16 * up + (up ? 0 : sin(t * 3 + s) * 1.5);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(cx, cy); ctx.stroke();
    const claw = ell(cx + s * 2, cy - 2, 5, 4, 8);
    ctx.fillStyle = '#e8562c'; ctx.fill(claw); glow(ctx, claw, '#ffb08a', '#fff0e0', 0.7, 0.7);
  }
  const shell = ell(0, -3, 13, 8, 12);
  ctx.fillStyle = '#d8452a'; ctx.fill(shell); glow(ctx, shell, '#ffb08a', '#fff0e0', 1, 0.9);
  ctx.fillStyle = 'rgba(255,220,190,0.5)'; ctx.beginPath(); ctx.ellipse(-3, -6, 5, 2, 0, 0, PI * 2); ctx.fill();
  // eyes on stalks
  ctx.strokeStyle = '#ffb08a'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-3, -9); ctx.lineTo(-4, -15); ctx.moveTo(3, -9); ctx.lineTo(4, -15); ctx.stroke();
  ctx.fillStyle = '#0a0a0a'; ctx.beginPath(); ctx.arc(-4, -16, 2, 0, PI * 2); ctx.arc(4, -16, 2, 0, PI * 2); ctx.fill();
}

// The harbour's fauna and furniture, after the ground. Gulls: perched on the sand, the
// islets and the quay, up and away when you come near. Props: the quay's stone face, crates,
// barrels, bollards and lanterns.
export function drawHarbourProps(R, w, view) {
  const { ctx } = R, t = R.t;
  for (const p of w.props) {
    if (p.x1 !== undefined ? (p.x1 < view.x0 || p.x0 > view.x1) : (p.x + 80 < view.x0 || p.x - 80 > view.x1)) continue;
    if (p.kind === 'quay') {
      // dressed stone, course on course, down into the water
      const face = new Path2D(); face.rect(p.x0, p.y, p.x1 - p.x0, p.bottom - p.y);
      ctx.fillStyle = '#4a4440'; ctx.fill(face);
      const joints = new Path2D();
      for (let y = p.y + 22, row = 0; y < p.bottom; y += 22, row++) {
        joints.moveTo(p.x0, y); joints.lineTo(p.x1, y);
        for (let x = p.x0 + (row % 2 ? 30 : 0); x < p.x1; x += 60) { joints.moveTo(x, y - 22); joints.lineTo(x, y); }
      }
      ctx.strokeStyle = 'rgba(20,16,14,0.6)'; ctx.lineWidth = 2; ctx.stroke(joints);
      const top = new Path2D(); top.moveTo(p.x0, p.y); top.lineTo(p.x1, p.y);
      glow(ctx, top, '#e8c890', '#fff4e0', 1.2, 0.8);
    } else if (p.kind === 'crate') {
      const box = new Path2D(); box.rect(p.x - p.w / 2, p.y - p.h, p.w, p.h);
      ctx.fillStyle = '#6a4a2a'; ctx.fill(box);
      const slats = new Path2D();
      for (let k = 1; k < 4; k++) { slats.moveTo(p.x - p.w / 2, p.y - p.h * k / 4); slats.lineTo(p.x + p.w / 2, p.y - p.h * k / 4); }
      slats.moveTo(p.x - p.w / 2, p.y - p.h); slats.lineTo(p.x + p.w / 2, p.y); slats.moveTo(p.x + p.w / 2, p.y - p.h); slats.lineTo(p.x - p.w / 2, p.y);
      ctx.strokeStyle = 'rgba(30,18,8,0.55)'; ctx.lineWidth = 2; ctx.stroke(slats);
      glow(ctx, box, '#d89a5a', '#ffe6c8', 1, 0.75);
    } else if (p.kind === 'barrel') {
      const b = ell(p.x, p.y - 26, 18, 26, 14);
      ctx.fillStyle = '#5a3a1e'; ctx.fill(b); glow(ctx, b, '#d89a5a', '#ffe6c8', 0.9, 0.7);
      ctx.strokeStyle = '#2a2a2e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(p.x - 17, p.y - 40); ctx.lineTo(p.x + 17, p.y - 40); ctx.moveTo(p.x - 17, p.y - 12); ctx.lineTo(p.x + 17, p.y - 12); ctx.stroke();
    } else if (p.kind === 'bollard') {
      const b = poly([[p.x - 9, p.y], [p.x - 8, p.y - 22], [p.x - 12, p.y - 28], [p.x + 12, p.y - 28], [p.x + 8, p.y - 22], [p.x + 9, p.y]]);
      ctx.fillStyle = '#2a2a2e'; ctx.fill(b); glow(ctx, b, '#9aa0b0', '#ffffff', 0.8, 0.6);
    } else if (p.kind === 'lantern') {
      const post = new Path2D(); post.moveTo(p.x, p.y); post.lineTo(p.x, p.y - 150); post.lineTo(p.x + 22, p.y - 150);
      ctx.strokeStyle = '#2a2a2e'; ctx.lineWidth = 5; ctx.stroke(post);
      const fl = 0.85 + 0.15 * sin(t * 9 + p.x);
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(p.x + 22, p.y - 132, 0, p.x + 22, p.y - 132, 70);
      g.addColorStop(0, `rgba(255,200,110,${0.5 * fl})`); g.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x + 22, p.y - 132, 70, 0, PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#ffe0a0'; ctx.fillRect(p.x + 15, p.y - 144, 14, 20);
    }
  }
  // gulls
  for (const g of w.gulls) {
    if (g.x < view.x0 - 50 || g.x > view.x1 + 50) continue;
    ctx.save(); ctx.translate(g.x, g.y); ctx.scale(g.face, 1);
    if (g.state === 'perch') {
      ctx.strokeStyle = '#e8a040'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-2, -2); ctx.lineTo(-3, 4); ctx.moveTo(3, -2); ctx.lineTo(2, 4); ctx.stroke();
      const peck = sin(t * 0.7 + g.ph) > 0.85 ? 4 : 0;
      const body = ell(0, -9, 13, 7, 12);
      ctx.fillStyle = '#f2f0ea'; ctx.fill(body);
      ctx.fillStyle = '#8a929e'; ctx.beginPath(); ctx.ellipse(-3, -11, 9, 4, -0.15, 0, PI * 2); ctx.fill();
      ctx.fillStyle = '#f2f0ea'; ctx.beginPath(); ctx.arc(10, -16 + peck, 5, 0, PI * 2); ctx.fill();
      ctx.fillStyle = '#f0b030'; ctx.beginPath(); ctx.moveTo(14, -16 + peck); ctx.lineTo(21, -15 + peck); ctx.lineTo(14, -14 + peck); ctx.fill();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(11, -17 + peck, 1.2, 0, PI * 2); ctx.fill();
      glow(ctx, body, '#ffffff', '#ffffff', 0.5, 0.4);
    } else {
      const f = sin(t * 12 + g.ph) * 10;
      ctx.strokeStyle = '#f2f0ea'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-20, -f); ctx.quadraticCurveTo(-8, -6 - f * 0.4, 0, 0); ctx.quadraticCurveTo(8, -6 - f * 0.4, 20, -f); ctx.stroke();
      ctx.fillStyle = '#f2f0ea'; ctx.beginPath(); ctx.ellipse(2, 1, 9, 4, 0, 0, PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

// Sharks under the surface, drawn after the water: the whole of each, a dark shape gliding
// below its fin, so the fin reads as a shark's and not a thing of its own.
export function drawSharkUnder(R, bugs, view) {
  const { ctx } = R, t = R.t;
  for (const b of bugs) {
    if (b.type !== 'shark' || !b.alive || b.state === 'leap' || b.x < view.x0 - 200 || b.x > view.x1 + 200) continue;
    const sw = sin(t * 6 + b.x * 0.01) * 0.12;
    ctx.save(); sharkFrame(ctx, b);
    // the body, its tail beating, and the fin's root rising into the surface: one shape
    const body = SHARK_BODY.map(([x, y], i) => (i === 5 || i === 7) ? [x, y + sw * 40] : [x, y]);
    const shape = poly([...body.slice(0, 2), ...SHARK_DORSAL.slice(1, 5), ...body.slice(3)]);
    ctx.fillStyle = 'rgba(10,22,32,0.78)'; ctx.fill(shape);
    ctx.strokeStyle = 'rgba(160,220,235,0.4)'; ctx.lineWidth = 1.2 / SHARK_S; ctx.stroke(shape);
    const pec = poly([[8, 6], [-8, 22], [-4, 6]]);
    ctx.fillStyle = 'rgba(10,22,32,0.7)'; ctx.fill(pec);
    ctx.restore();
  }
}

// A crow's nest, drawn over its mast (the mast ends at its floor, out of sight in the
// basket): its floor the two short arms, a round basket of planks under it.
export function drawNest(R, pl) {
  const { ctx } = R, P = pl.nodes;
  const l = pl.chains[pl.nest.l].nodes, r = pl.chains[pl.nest.r].nodes;
  const a = P[l[l.length - 1]], b = P[r[r.length - 1]];
  const ux = b.x - a.x, uy = b.y - a.y, L = Math.hypot(ux, uy) || 1, nx = uy / L, ny = -ux / L;   // up, off the floor
  const q = (u, h) => [a.x + ux * u + nx * h, a.y + uy * u + ny * h];
  const basket = new Path2D(), pts = [q(-0.04, 2), q(-0.04, 18), q(1.04, 18), q(1.04, 2), q(0.86, -44), q(0.14, -44)];
  basket.moveTo(pts[0][0], pts[0][1]); for (const p2 of pts) basket.lineTo(p2[0], p2[1]); basket.closePath();
  ctx.fillStyle = pl.dark ? '#1a1410' : '#3a2a1a'; ctx.fill(basket);
  glow(ctx, basket, '#d89a5a', '#ffe6c8', 1, 0.8);
  const planks = new Path2D();
  for (const h of [-14, -30]) { const p0 = q(-0.04, h), p1 = q(1.04, h); planks.moveTo(p0[0], p0[1]); planks.lineTo(p1[0], p1[1]); }
  ctx.strokeStyle = 'rgba(216,154,90,0.5)'; ctx.lineWidth = 1.5; ctx.stroke(planks);
}

/* ---------------------------------------------------------------- the cloud kingdom (a secret) */
// A cloud you can stand on, high over the harbour, a castle on it and a giant beside the
// castle: big, soft, made of cloud himself, who waves and gives a bubble to whoever climbs up.
export function drawCloudKingdom(R, C, view) {
  if (C.x1 < view.x0 - 400 || C.x0 > view.x1 + 400 || C.y > view.y1 + 300 || C.y < view.y0 - 700) return;
  const { ctx } = R, t = R.t, y = C.y;
  ctx.save();
  // the castle, behind: towers and a gate, pale stone with a blue glow, pennants
  const cx = C.castle, base = y + 6;
  const castle = new Path2D();
  castle.rect(cx - 110, base - 150, 220, 150);
  for (const [tx, w, h] of [[-130, 56, 250], [74, 56, 250], [-28, 56, 300]]) castle.rect(cx + tx, base - h, w, h);
  ctx.fillStyle = '#c9d6ea'; ctx.fill(castle);
  glow(ctx, castle, '#9fc8ff', '#ffffff', 1, 0.8);
  const roofs = new Path2D();
  for (const [tx, w, h] of [[-130, 56, 250], [74, 56, 250], [-28, 56, 300]]) { roofs.moveTo(cx + tx - 8, base - h); roofs.lineTo(cx + tx + w / 2, base - h - 70); roofs.lineTo(cx + tx + w + 8, base - h); roofs.closePath(); }
  ctx.fillStyle = '#7a8fc8'; ctx.fill(roofs); glow(ctx, roofs, '#9fc8ff', '#ffffff', 0.8, 0.8);
  // the battlements, the gate, the windows
  ctx.fillStyle = '#c9d6ea';
  for (let k = 0; k < 8; k++) ctx.fillRect(cx - 110 + k * 30, base - 166, 16, 18);
  ctx.fillStyle = '#2a3048';
  ctx.beginPath(); ctx.moveTo(cx - 26, base); ctx.lineTo(cx - 26, base - 60); ctx.arc(cx, base - 60, 26, Math.PI, 0); ctx.lineTo(cx + 26, base); ctx.fill();
  ctx.fillStyle = '#ffe6a0';
  for (const [wx, wy] of [[-102, 190], [82, 190], [-6, 240], [-80, 100], [60, 100]]) ctx.fillRect(cx + wx, base - wy, 12, 20);
  for (const [tx, h] of [[-102, 250], [102, 250], [0, 300]]) {
    const px = cx + tx, py = base - h - 70;
    ctx.strokeStyle = '#e8eef8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - 34); ctx.stroke();
    ctx.fillStyle = '#ff7ae0'; ctx.beginPath(); ctx.moveTo(px, py - 34); ctx.lineTo(px + 30 + Math.sin(t * 4 + tx) * 4, py - 27); ctx.lineTo(px, py - 20); ctx.fill();
  }
  // the giant: a seated figure of cloud, his head as big as the mantis is long, waving
  const gx = C.giant, gy = y + 4, wave = Math.sin(t * 2.2);
  const puff = (x, yy, r, a = 0.95) => { ctx.fillStyle = `rgba(240,246,255,${a})`; ctx.beginPath(); ctx.arc(x, yy, r, 0, Math.PI * 2); ctx.fill(); };
  // body and legs
  for (const [x, yy, r] of [[-70, -30, 46], [70, -30, 46], [-40, -110, 70], [40, -110, 70], [0, -170, 76], [0, -90, 64]]) puff(gx + x, gy + yy, r);
  // the waving arm
  const ax = gx + 80, ay = gy - 190, hx = ax + 70 + wave * 20, hy = ay - 90 - Math.abs(wave) * 10;
  for (let k = 0; k <= 4; k++) puff(ax + (hx - ax) * k / 4, ay + (hy - ay) * k / 4, 30 - k * 2);
  puff(gx - 90, gy - 150, 34); puff(gx - 110, gy - 90, 30);
  // the head: cheeks, a beard of cloud, kind eyes that blink
  for (const [x, yy, r] of [[0, -290, 62], [-46, -270, 40], [46, -270, 40], [0, -232, 46], [-30, -222, 30], [30, -222, 30]]) puff(gx + x, gy + yy, r);
  const blink = (t % 4.2) < 0.15 ? 0.15 : 1;
  ctx.fillStyle = '#3a4a70';
  for (const ex of [-20, 20]) { ctx.beginPath(); ctx.ellipse(gx + ex, gy - 300, 6, 8 * blink, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = '#7a8fb8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(gx, gy - 276, 16, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  ctx.fillStyle = 'rgba(255,170,200,0.45)';
  for (const ex of [-40, 40]) { ctx.beginPath(); ctx.arc(gx + ex, gy - 278, 10, 0, Math.PI * 2); ctx.fill(); }
  // a soft glow round him while he is giving
  if (C.gave > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(160,210,255,${0.25 * Math.min(1, C.gave)})`; ctx.beginPath(); ctx.arc(gx, gy - 160, 230, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
  // the cloud itself, over his feet and the castle's foot: heaped puffs along its top
  for (let x = C.x0 + 20; x <= C.x1 - 20; x += 38) {
    const k = (x - C.x0) / (C.x1 - C.x0), r = 34 + 22 * Math.sin(Math.PI * k) + 8 * Math.sin(x * 0.07);
    puff(x, y + 26 + Math.sin(x * 0.05 + t * 0.6) * 3, r, 1);
  }
  for (let x = C.x0 + 60; x <= C.x1 - 60; x += 52) puff(x, y + 70 + Math.sin(x * 0.09) * 8, 40, 0.92);
  ctx.restore();
}

// the giant's bubble round the mantis: a thin, wobbling sphere with a moving sheen
export function drawBubble(R, m) {
  const { ctx } = R, t = R.t, r = 62 + Math.sin(t * 3.1) * 2.5;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(m.pos.x, m.pos.y, r * 0.6, m.pos.x, m.pos.y, r);
  g.addColorStop(0, 'rgba(160,220,255,0)'); g.addColorStop(1, 'rgba(160,220,255,0.18)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(m.pos.x, m.pos.y, r, r * (0.96 + Math.sin(t * 4.3) * 0.03), 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(200,236,255,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
  // the sheen: a short bright arc that slides round, tinted like soap
  const a0 = t * 1.3;
  ctx.strokeStyle = 'rgba(255,200,240,0.55)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(m.pos.x, m.pos.y, r - 6, a0, a0 + 0.7); ctx.stroke();
  ctx.strokeStyle = 'rgba(190,255,220,0.5)';
  ctx.beginPath(); ctx.arc(m.pos.x, m.pos.y, r - 6, a0 + Math.PI, a0 + Math.PI + 0.5); ctx.stroke();
  ctx.restore();
}

/* ---------------------------------------------------------------- the meadow's secret */
// The two saucers high over the meadow (level.js SKY): one crashed on its rock, a cord
// hanging from its rim; one standing on the moon rock above, its door open. The back layer
// is drawn before the mantis (the hulls, the room inside, the console), the front after
// (the standing saucer's frame, so you are seen inside it).
export function drawSaucers(R, S, view, front) {
  if (view.y0 > -1800 || view.x1 < S.x0 - 200 || view.x0 > S.ship.x + 700) return;
  const { ctx } = R, t = R.t;
  ctx.save();
  if (!front) {
    // craters on the two moon rocks
    ctx.fillStyle = 'rgba(200,220,255,0.10)'; ctx.strokeStyle = 'rgba(200,230,255,0.25)'; ctx.lineWidth = 1;
    for (const [x, y, r] of [[9230, -2540, 18], [9360, -2520, 11], [9560, -2530, 15], [9960, -2730, 14], [10130, -2700, 22], [10350, -2725, 12]]) {
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.45, 0, 0, PI * 2); ctx.fill(); ctx.stroke();
    }
    // the wreck: tipped over, half sunk in the rock, one light still blinking
    const W = S.wreck;
    ctx.save(); ctx.translate(W.x, W.y); ctx.rotate(W.tilt);
    const hull = new Path2D(); hull.ellipse(0, 0, W.w / 2, 40, 0, 0, PI * 2);
    ctx.fillStyle = '#141826'; ctx.fill(hull); glow(ctx, hull, '#8ab4ff', '#e8f2ff', 1, 0.8);
    const dome = new Path2D(); dome.ellipse(-30, -30, 90, 55, 0, PI, 0); dome.lineTo(60, -30);
    ctx.fillStyle = 'rgba(120,200,255,0.12)'; ctx.fill(dome); glow(ctx, dome, '#7af0ff', '#e0ffff', 0.9, 0.7);
    // the dome cracked
    ctx.strokeStyle = 'rgba(220,250,255,0.7)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-60, -62); ctx.lineTo(-38, -44); ctx.lineTo(-48, -32); ctx.moveTo(-38, -44); ctx.lineTo(-14, -50); ctx.stroke();
    for (let k = 0; k < 9; k++) {
      const x = -W.w / 2 + 30 + k * (W.w - 60) / 8, on = k === 6 ? (sin(t * 5) > 0.3 ? 1 : 0.1) : 0.12;
      ctx.fillStyle = `rgba(255,${k === 6 ? 90 : 200},${k === 6 ? 90 : 255},${on})`; ctx.beginPath(); ctx.arc(x, 6, 5, 0, PI * 2); ctx.fill();
    }
    ctx.restore();
    // smoke, still rising
    for (let k = 0; k < 6; k++) {
      const u = ((t * 0.25 + k / 6) % 1), x = W.x - 40 + sin(u * 6 + k) * 20 + u * 60, y = W.y - 40 - u * 260;
      ctx.fillStyle = `rgba(160,170,190,${0.07 * (1 - u)})`; ctx.beginPath(); ctx.arc(x, y, 10 + u * 30, 0, PI * 2); ctx.fill();
    }
  }
  // the standing saucer
  const H = S.ship, x = H.x, y = H.y, rx = H.w / 2, floor = y - 4, roof = y - 150, lit = S.pressed > 0 ? 1 : 0;
  if (!front) {
    // the room: a dark ring of wall, lit panels
    const room = new Path2D(); room.ellipse(x, floor - 70, rx - 20, 80, 0, PI, 0); room.lineTo(x + rx - 20, floor); room.lineTo(x - rx + 20, floor); room.closePath();
    ctx.fillStyle = '#0c0a1a'; ctx.fill(room);
    ctx.fillStyle = 'rgba(120,255,200,0.10)';
    for (let k = 0; k < 6; k++) ctx.fillRect(x - rx + 50 + k * 52, floor - 120, 34, 50);
    // the dome above, and the hull's upper rim
    const dome = new Path2D(); dome.ellipse(x, roof + 6, 120, 70, 0, PI, 0); dome.closePath();
    ctx.fillStyle = 'rgba(140,220,255,0.14)'; ctx.fill(dome); glow(ctx, dome, '#7af0ff', '#e0ffff', 1, 0.8);
    // its legs on the rock
    ctx.strokeStyle = '#8ab4ff'; ctx.lineWidth = 3;
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + d * (rx - 40), floor - 10); ctx.lineTo(x + d * (rx + 10), floor + 4); ctx.stroke(); }
    // the console and its button
    const B = S.button, pulse = 0.55 + 0.45 * sin(t * 4);
    ctx.fillStyle = '#1c2236'; ctx.fillRect(B.x - 26, B.y + 6, 52, floor - B.y - 6);
    ctx.strokeStyle = '#8ab4ff'; ctx.lineWidth = 1.5; ctx.strokeRect(B.x - 26, B.y + 6, 52, floor - B.y - 6);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = lit ? 'rgba(120,255,255,0.9)' : `rgba(255,60,90,${0.5 + 0.5 * pulse})`;
    ctx.beginPath(); ctx.arc(B.x, B.y, 10, 0, PI * 2); ctx.fill();
    ctx.fillStyle = lit ? 'rgba(120,255,255,0.25)' : `rgba(255,60,90,${0.18 * pulse})`;
    ctx.beginPath(); ctx.arc(B.x, B.y, 30, 0, PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  } else {
    // the hull's frame over you: its rim, the band of lights, the open door
    const ring = new Path2D(); ring.ellipse(x, roof + 6, rx, 34, 0, 0, PI * 2);
    ctx.fillStyle = '#141826'; ctx.fill(ring); glow(ctx, ring, '#8ab4ff', '#e8f2ff', 1, 0.85);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12 + t * 0.15) % 1, lx = x + cos(a * PI * 2) * (rx - 16), ly = roof + 6 + sin(a * PI * 2) * 26;
      if (sin(a * PI * 2) < -0.1) continue;
      ctx.fillStyle = lit ? '#7affff' : (k % 3 ? '#ffe07a' : '#ff7ae0'); ctx.beginPath(); ctx.arc(lx, ly, 4, 0, PI * 2); ctx.fill();
    }
    const skirt = new Path2D();
    skirt.moveTo(x - rx, roof + 6); skirt.lineTo(x - rx + 24, floor); skirt.moveTo(x + rx, roof + 6); skirt.lineTo(x + rx - 24, floor);
    skirt.moveTo(x - rx + 24, floor); skirt.lineTo(H.door - 60, floor); skirt.moveTo(H.door + 30, floor); skirt.lineTo(x + rx - 24, floor);
    ctx.strokeStyle = 'rgba(138,180,255,0.75)'; ctx.lineWidth = 2.5; ctx.stroke(skirt);
    // the door: a lit doorway in the hull, its ramp down to the rock
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(0, roof + 30, 0, floor);
    g.addColorStop(0, 'rgba(120,255,220,0)'); g.addColorStop(1, 'rgba(120,255,220,0.22)');
    ctx.fillStyle = g; ctx.fillRect(H.door - 60, roof + 30, 90, floor - roof - 30);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = '#7af0ff'; ctx.lineWidth = 2; ctx.strokeRect(H.door - 60, roof + 30, 90, floor - roof - 30);
  }
  ctx.restore();
}

// Hyperspace: the stars drawn out into streaks from the middle of the screen, white then
// the colours of where you are going. u runs 0..1 (in), then the arrival flash fades it.
export function drawHyperspace(R, u, out) {
  const { ctx, canvas } = R, d = R.dpr, w = canvas.width / d, h = canvas.height / d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const a = out ? 1 - u : min(1, u * 1.6);
  ctx.fillStyle = `rgba(6,0,20,${0.85 * a})`; ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  const cx = w / 2, cy = h / 2, N = 160, sp = out ? 1 : u * u;
  for (let i = 0; i < N; i++) {
    const ang = i * 2.399, r0 = ((i * 97) % 100) / 100 * max(w, h) * 0.15 + 10;
    const len = 30 + sp * max(w, h) * (0.4 + ((i * 53) % 10) / 20), r1 = r0 + len;
    const hue = (i * 37 + R.t * 200) % 360;
    ctx.strokeStyle = `hsla(${hue},100%,${70 + 20 * (1 - sp)}%,${0.7 * a})`; ctx.lineWidth = 1.2 + sp * 2;
    ctx.beginPath(); ctx.moveTo(cx + cos(ang) * r0, cy + sin(ang) * r0); ctx.lineTo(cx + cos(ang) * r1, cy + sin(ang) * r1); ctx.stroke();
  }
  if (!out && u > 0.8) { ctx.fillStyle = `rgba(255,255,255,${(u - 0.8) * 5})`; ctx.fillRect(0, 0, w, h); }
  if (out) { ctx.fillStyle = `rgba(255,255,255,${max(0, 0.9 - u * 2)})`; ctx.fillRect(0, 0, w, h); }
  ctx.globalCompositeOperation = 'source-over';
}

/* ---------------------------------------------------------------- what is carved, and the doors */
// Carvings in worked stone (a world's `glyphs`): a few lines each, cut shallow, catching
// the light. They are the story, for whoever looks: who has always been here.
//   offer   a mantis, standing, holds a flower out to three who kneel
//   door    a mantis stepping out of a flower ringed like a door
//   saucer  a disc over a stepped pyramid, lines of light down from it
//   eye     the mantis's face, the two great eyes, over a lintel
export function drawGlyphs(R, list, v) {
  const { ctx } = R;
  // carved in the stone, so only where there is stone: a carving near a stair ran out over
  // the steps and into the air (what is inside a hollow is on its back wall, and is not cut)
  const cut = R.stone && list.some(g => !g.inside);
  if (cut) { ctx.save(); ctx.clip(R.stone); }
  for (const g of list) {
    if (g.x < v.x0 - 300 || g.x > v.x1 + 300) continue;
    const p = new Path2D(), s = g.s || 1, X = (x) => g.x + x * s, Y = (y) => g.y + y * s;
    const L = (...q) => { p.moveTo(X(q[0]), Y(q[1])); for (let i = 2; i < q.length; i += 2) p.lineTo(X(q[i]), Y(q[i + 1])); };
    const C = (x, y, r) => { p.moveTo(X(x) + r * s, Y(y)); p.arc(X(x), Y(y), r * s, 0, PI * 2); };
    // a mantis, upright, facing d: abdomen, long neck, head and eyes, a foreleg raised
    const mantis = (x, y, d) => {
      L(x - 34 * d, y, x - 6 * d, y - 22, x + 4 * d, y - 64); L(x - 34 * d, y, x - 12 * d, y - 6, x - 6 * d, y - 22);
      L(x + 4 * d, y - 64, x + 14 * d, y - 76, x + 2 * d, y - 84, x + 4 * d, y - 64); C(x + 9 * d, y - 76, 2.5);
      L(x + 2 * d, y - 84, x - 10 * d, y - 104); L(x + 6 * d, y - 86, x + 2 * d, y - 108);
      L(x + 2 * d, y - 52, x + 22 * d, y - 60, x + 30 * d, y - 44); L(x - 2 * d, y - 30, x + 12 * d, y + 4); L(x - 16 * d, y - 12, x - 22 * d, y + 4); L(x - 8 * d, y - 20, x - 2 * d, y + 4);
    };
    const flower = (x, y, r) => { C(x, y, r * 0.35); for (let k = 0; k < 6; k++) { const a = k * PI / 3; L(x + cos(a) * r * 0.35, y + sin(a) * r * 0.35, x + cos(a - 0.3) * r, y + sin(a - 0.3) * r, x + cos(a + 0.3) * r, y + sin(a + 0.3) * r, x + cos(a) * r * 0.35, y + sin(a) * r * 0.35); } };
    const kneeler = (x, y) => { C(x, y - 34, 6); L(x, y - 28, x + 2, y - 8, x + 16, y - 4, x + 16, y + 4); L(x + 2, y - 8, x - 10, y + 4); L(x, y - 22, x - 14, y - 30); };
    if (g.kind === 'offer') { mantis(-70, 40, 1); flower(-26, -8, 15); L(-26, 7, -26, 20); kneeler(40, 40); kneeler(84, 40); kneeler(128, 40); L(-130, 46, 160, 46); L(-130, -80, 160, -80); }
    else if (g.kind === 'door') { flower(0, -20, 46); C(0, -20, 60); C(0, -20, 72); mantis(18, 62, 1); L(-90, 68, 100, 68); }
    else if (g.kind === 'saucer') {
      p.moveTo(X(-60), Y(-50)); p.ellipse(X(0), Y(-50), 60 * s, 12 * s, 0, PI, PI * 3); p.moveTo(X(-24), Y(-58)); p.ellipse(X(0), Y(-58), 24 * s, 14 * s, 0, PI, PI * 2);
      for (const dx of [-36, -12, 12, 36]) L(dx, -36, dx * 1.5, 14);
      L(-70, 60, -70, 40, -46, 40, -46, 24, -22, 24, -22, 10, 22, 10, 22, 24, 46, 24, 46, 40, 70, 40, 70, 60);
    } else if (g.kind === 'eye') {
      L(-50, -10, 0, 40, 50, -10, 30, -34, -30, -34, -50, -10); p.moveTo(X(-10), Y(-12)); p.ellipse(X(-26), Y(-12), 16 * s, 11 * s, 0.5, 0, PI * 2); p.moveTo(X(42), Y(-12)); p.ellipse(X(26), Y(-12), 16 * s, 11 * s, -0.5, 0, PI * 2);
      C(-24, -10, 3); C(24, -10, 3); L(-30, -34, -60, -70); L(30, -34, 60, -70); L(-90, 56, 90, 56);
    }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 3.4; ctx.stroke(p);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = g.col || 'rgba(232,184,90,0.42)'; ctx.lineWidth = 1.6; ctx.stroke(p);
    // lit by the mantis when it is near, as everything is
    if (R.lit) { ctx.strokeStyle = R.lit.style; ctx.lineWidth = 2; ctx.stroke(p); }
    ctx.globalCompositeOperation = 'source-over';
  }
  if (cut) ctx.restore();
}

// A flower that is a door: every world's goal. Rings turning round it, seen a little from
// the side, and motes drawn up into it.
export function drawPortal(R, G) {
  const gl = G.world.goal; if (!gl || !gl.chain || G.world.chest) return;
  const N = gl.chain.nodes, q = gl.chain.plant.nodes[N[N.length - 1]], { ctx } = R, t = R.t;
  ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 4; k++) {
    const r = 46 + k * 22 + 5 * sin(t * 1.3 + k), a = 0.34 - k * 0.07;
    ctx.strokeStyle = `hsla(${(300 + k * 26 + t * 20) % 360},100%,72%,${a})`; ctx.lineWidth = 2.2 - k * 0.35;
    ctx.beginPath(); ctx.ellipse(q.x, q.y, r, r * (0.42 + 0.08 * sin(t * 0.7 + k * 1.7)), t * (k % 2 ? -0.5 : 0.4) + k, 0, PI * 2); ctx.stroke();
  }
  for (let k = 0; k < 14; k++) {
    const u = (t * 0.35 + k / 14) % 1, a = k * 2.4 + t * 0.6, r = 130 * (1 - u);
    ctx.fillStyle = `rgba(255,190,245,${0.7 * u})`; ctx.fillRect(q.x + cos(a) * r, q.y + sin(a) * r * 0.5 + 70 * (1 - u), 2, 2);
  }
  const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, 90);
  g.addColorStop(0, 'rgba(255,170,240,0.22)'); g.addColorStop(1, 'rgba(255,120,230,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, 90, 0, PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}

// The hollows in worked stone: a world's `caves` ({ rects: [x0, y0, x1, y1], torches }).
// Dark, their edges cut square, torches burning in them. Drawn over the stone they are in.
export function drawCaves(R, C, v) {
  const { ctx } = R, t = R.t;
  const p = new Path2D();
  for (const [x0, y0, x1, y1] of C.rects) { if (x1 < v.x0 || x0 > v.x1) continue; p.rect(x0, y0, x1 - x0, y1 - y0); }
  ctx.fillStyle = '#050403'; ctx.fill(p);
  // the courses of the masonry, faint, on the back wall
  ctx.save(); ctx.clip(p);
  ctx.strokeStyle = 'rgba(232,184,90,0.07)'; ctx.lineWidth = 1; ctx.beginPath();
  const xa = Math.floor(v.x0 / 90) * 90, ya = Math.floor(v.y0 / 46) * 46;
  for (let y = ya; y < v.y1; y += 46) { ctx.moveTo(v.x0, y); ctx.lineTo(v.x1, y); for (let x = xa + (Math.round(y / 46) % 2 ? 45 : 0); x < v.x1; x += 90) { ctx.moveTo(x, y); ctx.lineTo(x, y + 46); } }
  ctx.stroke();
  // torchlight
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y] of C.torches || []) {
    if (x < v.x0 - 300 || x > v.x1 + 300) continue;
    const f = 0.8 + 0.2 * sin(t * 9 + x) * sin(t * 5.3 + x * 0.3), r = 230 * f;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,180,80,${0.3 * f})`); g.addColorStop(0.4, `rgba(255,120,40,${0.1 * f})`); g.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.fillStyle = `rgba(255,230,150,${0.9 * f})`; ctx.beginPath(); ctx.ellipse(x, y - 6, 4, 9 * f, 0, 0, PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(232,184,90,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.lineTo(x, y + 22); ctx.moveTo(x - 6, y + 2); ctx.lineTo(x + 6, y + 2); ctx.stroke();
  }
  // the hatches in the roof: daylight coming down through each, so the way out is a hole
  // you can see and not a ceiling you happen to pass through
  for (const hch of C.hatches || []) {
    if (hch.x1 < v.x0 - 200 || hch.x0 > v.x1 + 200) continue;
    const g = ctx.createLinearGradient(0, hch.y, 0, hch.y + 560);
    g.addColorStop(0, 'rgba(200,255,220,0.34)'); g.addColorStop(1, 'rgba(200,255,220,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(hch.x0, hch.y); ctx.lineTo(hch.x1, hch.y); ctx.lineTo(hch.x1 + 70, hch.y + 560); ctx.lineTo(hch.x0 - 70, hch.y + 560); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 9; i++) { const u = (t * 0.12 + i / 9) % 1; ctx.fillStyle = `rgba(220,255,235,${0.5 * Math.sin(u * PI)})`; ctx.fillRect(hch.x0 + (hch.x1 - hch.x0) * ((i * 0.37) % 1) + sin(t + i) * 8, hch.y + u * 420, 2, 2); }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
  ctx.strokeStyle = 'rgba(232,184,90,0.28)'; ctx.lineWidth = 1.4; ctx.stroke(p);
}

// A temple's pendulum (traps.js): the ropes from its pivot to the slab's ends, the ring it
// hangs from, and the carved weight under the slab. The slab itself is drawn as a plant.
export function drawPendulum(R, pl) {
  const { ctx } = R, P = pl.pend, N = pl.chains[0].nodes, a = pl.nodes[N[0]], b = pl.nodes[N[N.length - 1]], cx = (a.x + b.x) / 2;
  const ropes = new Path2D(); ropes.moveTo(P.px, P.py); ropes.lineTo(a.x + 12, a.y); ropes.moveTo(P.px, P.py); ropes.lineTo(b.x - 12, b.y);
  glow(ctx, ropes, '#c8b070', '#fff0c8', 0.9, 0.7);
  const ring = new Path2D(); ring.arc(P.px, P.py, 12, 0, PI * 2); glow(ctx, ring, '#e8b85a', '#fff2cc', 1.1, 0.9);
  const w = new Path2D(); w.moveTo(a.x + 6, a.y + 8); w.lineTo(b.x - 6, b.y + 8); w.lineTo(cx + 46, a.y + 58); w.lineTo(cx, a.y + 84); w.lineTo(cx - 46, a.y + 58); w.closePath();
  ctx.fillStyle = '#14110a'; ctx.fill(w); glow(ctx, w, '#e8b85a', '#fff2cc', 1.1, 0.8);
  const eye = new Path2D(); eye.ellipse(cx - 18, a.y + 36, 12, 8, 0.5, 0, PI * 2); eye.moveTo(cx + 30, a.y + 36); eye.ellipse(cx + 18, a.y + 36, 12, 8, -0.5, 0, PI * 2);
  ctx.strokeStyle = 'rgba(232,184,90,0.5)'; ctx.lineWidth = 1.4; ctx.stroke(eye);
}

// The boulder (traps.js): a great ball of worked stone, its courses turning as it rolls.
export function drawBoulder(R, b, v) {
  if (b.state === 'gone' || b.x + b.r < v.x0 || b.x - b.r > v.x1) return;
  const { ctx } = R, r = b.r;
  ctx.save(); ctx.translate(b.x, b.y);
  const disc = new Path2D(); disc.arc(0, 0, r, 0, PI * 2);
  ctx.fillStyle = '#17120a'; ctx.fill(disc);
  ctx.save(); ctx.rotate(b.a); ctx.clip(disc);
  const lines = new Path2D();
  for (let k = -3; k <= 3; k++) { lines.moveTo(-r, k * r * 0.3); lines.lineTo(r, k * r * 0.3); for (let j = -3; j <= 3; j++) { const x = j * r * 0.42 + (k % 2 ? r * 0.21 : 0); lines.moveTo(x, k * r * 0.3); lines.lineTo(x, (k + 1) * r * 0.3); } }
  ctx.strokeStyle = 'rgba(232,184,90,0.3)'; ctx.lineWidth = 1.3; ctx.stroke(lines);
  // the face carved on it, coming round
  const face = new Path2D(); face.ellipse(-r * 0.3, -r * 0.1, r * 0.2, r * 0.13, 0.5, 0, PI * 2); face.moveTo(r * 0.5, -r * 0.1); face.ellipse(r * 0.3, -r * 0.1, r * 0.2, r * 0.13, -0.5, 0, PI * 2);
  face.moveTo(-r * 0.25, r * 0.3); face.lineTo(0, r * 0.5); face.lineTo(r * 0.25, r * 0.3);
  ctx.strokeStyle = 'rgba(255,214,130,0.6)'; ctx.lineWidth = 2; ctx.stroke(face);
  ctx.restore();
  glow(ctx, disc, '#e8b85a', '#fff2cc', 1.6, b.state === 'wait' ? 0.6 : 1);
  ctx.restore();
  // dust where it meets the ground
  if (b.state === 'roll' && b.v > 80) {
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 8; k++) { const u = (R.t * 2.2 + k / 8) % 1; ctx.fillStyle = `rgba(255,220,160,${0.4 * (1 - u)})`; ctx.fillRect(b.x - r * 0.4 - u * 120 + sin(k * 7) * 20, b.y + r - 4 - u * 46 * (0.4 + (k % 3) * 0.3), 3, 3); }
    ctx.globalCompositeOperation = 'source-over';
  }
}

/* A hollow's doorways, seen from outside (a world's caves.doors: x, the floor's y, height,
   and tread, the width of the step above). Each is a GATE built into the pyramid's side,
   of the pyramid's own stone: a squared block that fills the notch of the next step, so
   its roof is that step's tread carried on, and stands out a little over the step below
   on a plinth, its face battered as a pylon's is. In it a corbelled arch, the stones
   stepping in to a capstone, as these builders made them. The mouth is black at its rim
   and lit from deep inside, so it has depth: a passage with a light down it. A cornice,
   the courses of the masonry, an eye carved over the capstone, a torch in the wall either
   side, and the light from within lying across the step in front.

   Drawn in two passes, because the stair is: the gate and the whole mouth go behind the
   animal (it walks in front of the wall, then in), and after the ground is drawn the part
   of the mouth that is in the riser is drawn again over it. */
const archPath = (d) => {
  const p = new Path2D(), x0 = d.x - 58, x1 = d.x + 78, y = d.y, s = 15;
  p.moveTo(x0, y); p.lineTo(x0, y - 84);
  p.lineTo(x0 + s, y - 84); p.lineTo(x0 + s, y - 106); p.lineTo(x0 + 2 * s, y - 106); p.lineTo(x0 + 2 * s, y - 128); p.lineTo(x0 + 3 * s, y - 128); p.lineTo(x0 + 3 * s, y - 150);
  p.lineTo(x1 - 3 * s, y - 150); p.lineTo(x1 - 3 * s, y - 128); p.lineTo(x1 - 2 * s, y - 128); p.lineTo(x1 - 2 * s, y - 106); p.lineTo(x1 - s, y - 106); p.lineTo(x1 - s, y - 84); p.lineTo(x1, y - 84);
  p.lineTo(x1, y); p.closePath(); return p;
};
function archLight(R, d, k) {
  const { ctx } = R, t = R.t, f = 0.82 + 0.18 * sin(t * 7.1 + d.x) * sin(t * 4.3 + d.x * 0.7), a = archPath(d);
  ctx.fillStyle = `rgba(0,0,0,${k})`; ctx.fill(a);
  ctx.save(); ctx.clip(a);
  ctx.globalCompositeOperation = 'lighter';
  // the light down the passage: bright and small far in, fading to nothing at the mouth
  const cx = d.x + 10, cy = d.y - 58;   // the middle of the mouth: lit alike both sides of the stair's line
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 118);
  g.addColorStop(0, `rgba(255,236,170,${f * k})`); g.addColorStop(0.16, `rgba(255,176,84,${0.85 * f * k})`); g.addColorStop(0.5, `rgba(190,80,26,${0.4 * f * k})`); g.addColorStop(1, 'rgba(60,16,4,0)');
  ctx.fillStyle = g; ctx.fillRect(d.x - 70, d.y - 170, 170, 172);
  // the passage itself, going away: frame within frame, each smaller and nearer the light
  ctx.lineWidth = 1.2;
  for (const u of [0.72, 0.5, 0.32]) {
    ctx.strokeStyle = `rgba(255,190,110,${0.34 * (1.1 - u) * k})`;
    const w = 68 * u, h = 120 * u, bx = cx - w, by = d.y - (d.y - cy) * (1 - u) - 4 * u;
    ctx.strokeRect(bx, by - h, w * 2, h);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
}
// the slab that shuts a gate, in its mouth: it goes up into the lintel as the gate opens
function doorSlab(R, d, k) {
  if (d.open >= 1) return;
  const { ctx } = R, up = d.open * 156, a = archPath(d);
  ctx.save(); ctx.clip(a);
  const y0 = d.y - 152 - up, slab = new Path2D(); slab.rect(d.x - 60, y0, 140, 154);
  ctx.fillStyle = `rgba(30,23,12,${k})`; ctx.fill(slab);
  const c = new Path2D();
  for (let r = 1; r < 4; r++) { c.moveTo(d.x - 60, y0 + r * 38); c.lineTo(d.x + 80, y0 + r * 38); }
  c.ellipse(d.x - 8, y0 + 62, 13, 8, 0.45, 0, PI * 2); c.moveTo(d.x + 41, y0 + 62); c.ellipse(d.x + 28, y0 + 62, 13, 8, -0.45, 0, PI * 2);
  c.moveTo(d.x - 26, y0 + 86); c.lineTo(d.x + 10, y0 + 104); c.lineTo(d.x + 46, y0 + 86);
  ctx.strokeStyle = `rgba(232,184,90,${0.5 * k})`; ctx.lineWidth = 1.4; ctx.stroke(c);
  // the light under it as it lifts
  if (d.open > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,220,150,${0.9 * k})`; ctx.fillRect(d.x - 60, y0 + 152, 140, 3); ctx.globalCompositeOperation = 'source-over'; }
  ctx.restore();
}
// the first pass: behind the plants and the animal
export function drawDoorsBack(R, C, v) {
  const { ctx } = R, t = R.t, T = R.T;
  for (const d of C.doors || []) {
    if (d.x < v.x0 - 600 || d.x > v.x1 + 500) continue;
    const X = x => d.x + x, Y = y => d.y + y, TW = d.tread || 230, H = 2 * d.h, lit = 0.3 + 0.7 * (d.open ?? 1), f = lit * (0.82 + 0.18 * sin(t * 7.1 + d.x) * sin(t * 4.3 + d.x * 0.7));
    // the block: from a plinth out over the lower step, its face leaning back, up to the
    // level of the next step's tread and along to where that step begins
    const block = new Path2D();
    block.moveTo(X(-112), Y(0)); block.lineTo(X(-112), Y(-16)); block.lineTo(X(-98), Y(-16)); block.lineTo(X(-86), Y(-H + 16));
    block.lineTo(X(-100), Y(-H + 16)); block.lineTo(X(-100), Y(-H)); block.lineTo(X(TW), Y(-H)); block.lineTo(X(TW), Y(0)); block.closePath();
    ctx.fillStyle = T.groundFill; ctx.fill(block);
    ctx.save(); ctx.clip(block);
    // the courses of its masonry, as the pyramid's
    const c = new Path2D();
    for (let k = 1; k * 37 < H; k++) { const y = Y(-k * 37); c.moveTo(X(-112), y); c.lineTo(X(TW), y); for (let x = -112 + (k % 2 ? 46 : 0); x < TW; x += 92) { c.moveTo(X(x), y); c.lineTo(X(x), y + 37); } }
    ctx.strokeStyle = 'rgba(232,184,90,0.2)'; ctx.lineWidth = 1; ctx.stroke(c);
    // lit by its own doorway and its torches
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(X(10), Y(-74), 30, X(10), Y(-74), 250);
    halo.addColorStop(0, `rgba(255,160,70,${0.4 * f})`); halo.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = halo; ctx.fillRect(X(-260), Y(-H - 20), 560, H + 30);
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
    glow(ctx, block, T.groundEdge, T.groundCore, 1.5, 0.8);
    // the cornice under its roof, and a band over the door
    const band = new Path2D(); band.moveTo(X(-86), Y(-H + 16)); band.lineTo(X(TW), Y(-H + 16)); band.moveTo(X(-90), Y(-H + 30)); band.lineTo(X(TW), Y(-H + 30));
    band.moveTo(X(-92), Y(-170)); band.lineTo(X(112), Y(-170));
    ctx.strokeStyle = 'rgba(255,200,120,0.55)'; ctx.lineWidth = 1.4; ctx.stroke(band);
    // two pilasters framing the door
    const pil = new Path2D(); for (const x of [-84, 86]) { pil.rect(X(x), Y(-170), 18, 170); }
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fill(pil); ctx.strokeStyle = 'rgba(255,200,120,0.5)'; ctx.lineWidth = 1.3; ctx.stroke(pil);
    // the mouth, and the stones of its arch
    archLight(R, d, 1); doorSlab(R, d, 1);
    glow(ctx, archPath(d), '#ffb85a', '#fff2cc', 2.2, 1);
    // the eye over the capstone
    const eye = new Path2D();
    eye.ellipse(X(-8), Y(-190), 13, 8, 0.45, 0, PI * 2); eye.moveTo(X(41), Y(-190)); eye.ellipse(X(28), Y(-190), 13, 8, -0.45, 0, PI * 2);
    eye.moveTo(X(-28), Y(-176)); eye.lineTo(X(10), Y(-160)); eye.lineTo(X(48), Y(-176));
    ctx.strokeStyle = 'rgba(255,214,130,0.75)'; ctx.lineWidth = 1.6; ctx.stroke(eye);
    // a torch in the wall either side. The near one is the lever: pulled, it tips toward the door
    for (const bx of [-75, 95]) {
      const by = -112, fl = 0.8 + 0.2 * sin(t * 9 + bx + d.x), tip = bx < 0 ? min(1, (d.open || 0) * 3) * 0.95 : 0;
      ctx.save(); ctx.translate(X(bx), Y(by + 30)); ctx.rotate(tip);
      ctx.strokeStyle = 'rgba(232,184,90,0.95)'; ctx.lineWidth = bx < 0 ? 3 : 2; ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(0, 0); ctx.moveTo(-7, -26); ctx.lineTo(7, -26); ctx.stroke();
      if (bx < 0) { ctx.fillStyle = 'rgba(232,184,90,0.95)'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, PI * 2); ctx.fill(); }
      ctx.globalCompositeOperation = 'lighter';
      const tg = ctx.createRadialGradient(0, -38, 0, 0, -38, 90);
      tg.addColorStop(0, `rgba(255,190,90,${0.5 * fl})`); tg.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = tg; ctx.fillRect(-90, -128, 180, 180);
      ctx.fillStyle = 'rgba(255,150,50,0.85)'; ctx.beginPath(); ctx.ellipse(0, -36, 7, 15 * fl, sin(t * 6 + bx) * 0.15 - tip, 0, PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,244,190,1)'; ctx.beginPath(); ctx.ellipse(0, -39, 4, 10 * fl, sin(t * 6 + bx) * 0.15 - tip, 0, PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.restore();
    }
  }
}
// the second pass, over the ground: the mouth where it is in the riser, the light on the
// step, the motes; and the hatches
export function drawDoors(R, C, v, k) {
  if (k < 0.02) return;
  const { ctx } = R, t = R.t;
  for (const d of C.doors || []) {
    if (d.x < v.x0 - 600 || d.x > v.x1 + 400) continue;
    const f = (d.open ?? 1) * (0.82 + 0.18 * sin(t * 7.1 + d.x) * sin(t * 4.3 + d.x * 0.7));
    // (from a little before the riser and a little over the tread, so the stair's own edge
    // lines, which run through the doorway, are under it and the mouth is one piece)
    ctx.save(); ctx.beginPath(); ctx.rect(d.x - 9, d.y - d.h - 9, 99, d.h + 9); ctx.clip();
    archLight(R, d, k); doorSlab(R, d, k);
    ctx.globalAlpha = k; glow(ctx, archPath(d), '#ffb85a', '#fff2cc', 2.2, 1); ctx.globalAlpha = 1;
    ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
    // the light from within, lying across the step in front
    const s = ctx.createLinearGradient(d.x - 300, 0, d.x + 40, 0);
    s.addColorStop(0, 'rgba(255,160,70,0)'); s.addColorStop(1, `rgba(255,180,90,${0.8 * f * k})`);
    ctx.fillStyle = s; ctx.fillRect(d.x - 300, d.y - 5, 340, 5);
    for (let i = 0; i < 8; i++) { const u = (t * 0.26 + i / 8) % 1; ctx.fillStyle = `rgba(255,205,130,${0.8 * (1 - u) * k})`; ctx.fillRect(d.x + 20 - u * 260, d.y - 50 - u * 70 + sin(i * 9 + t) * 16, 2.4, 2.4); }
    ctx.globalCompositeOperation = 'source-over';
    // what to do here, said when you stand before it
    if (d.near) { const line = !d.pulled ? '{up} pull the torch' : d.open >= 1 ? '{up} go in' : ''; if (line) drawKeyLine(ctx, line, R.gl, d.x - 10, d.y - 2 * d.h - 34, 16, k, '#ffe6b0'); }
  }
  // the hatches, from above: a square well in the summit's floor, a stone rim round it,
  // torchlight coming up out of it
  for (const hch of C.hatches || []) {
    if (hch.x1 < v.x0 - 300 || hch.x0 > v.x1 + 300) continue;
    const f = 0.8 + 0.2 * sin(t * 7 + hch.x0), cx = (hch.x0 + hch.x1) / 2;
    ctx.fillStyle = `rgba(0,0,0,${0.95 * k})`; ctx.fillRect(hch.x0, hch.y - 1, hch.x1 - hch.x0, 26);
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(0, hch.y - 170, 0, hch.y + 20);
    g.addColorStop(0, 'rgba(255,160,70,0)'); g.addColorStop(1, `rgba(255,170,80,${0.4 * f * k})`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(hch.x0, hch.y + 20); ctx.lineTo(hch.x1, hch.y + 20); ctx.lineTo(hch.x1 + 40, hch.y - 170); ctx.lineTo(hch.x0 - 40, hch.y - 170); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    const rim = new Path2D(); rim.rect(hch.x0 - 14, hch.y - 12, 14, 12); rim.rect(hch.x1, hch.y - 12, 14, 12);
    ctx.fillStyle = '#14110a'; ctx.globalAlpha = k; ctx.fill(rim); glow(ctx, rim, '#e8b85a', '#fff2cc', 1.2, 0.9); ctx.globalAlpha = 1;
    void cx;
  }
}
