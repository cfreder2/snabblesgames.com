// Far Gate Rising — renderer. Everything on the canvas comes from here.
//
// Art is a slot, not a dependency: if art/sprites/<key>.png exists it is drawn, otherwise a
// procedural stand-in fills the same slot at the same size.
//
// The renderer only reads the sim. What the sim does not say out loud (a ship jumping out, a new
// arrival, the player's death, a boarding) is worked out here by comparing one frame with the last.
//
//   sky        far plate, star tiles, twinkling stars, two nebula layers, dust, distant worlds, comet
//   world      sun, asteroid belt (below the play plane), jump points, planets, ships, shots
//   director   the camera: frames the ship with whatever matters (a foe, a planet, the sun)
//   overlay    target brackets, edge arrows, labels (all hidden in cinema mode), title cards
import * as DATA from './data.js';
import { SHIPS, GOVS, SYSTEM_RADIUS } from './data.js';
import { jumpPoints, fmt } from './sim.js';
import { mulberry } from './galaxy.js';
import { sceneLines } from './gate.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rate = (k, dt) => 1 - Math.exp(-k * dt);
const mod = (a, n) => ((a % n) + n) % n;
const hex2rgb = (h) => { const n = parseInt(h.slice(1), 16); return `${n >> 16},${(n >> 8) & 255},${n & 255}`; };
const h32 = (n) => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return (n ^ (n >>> 15)) >>> 0; };
const mkCanvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const F_NAME = (px, w = 500) => `${w} ${px}px Cinzel, "Trajan Pro", Georgia, serif`;
const F_UI = (px, w = 500) => `${w} ${px}px Rajdhani, "Avenir Next", system-ui, sans-serif`;
const NOSHIP = { len: 90, name: 'Ship', role: 'trader' };
const OUTFITS = DATA.OUTFITS || {};
// Teams are the sim's business; the renderer only needs to know who shoots at the player and who
// flies with them. Anything it has never heard of is drawn as neutral traffic.
// The sim marks every ship each tick (`e.hostile`, `e.ally`); an old save or a test without the
// marks falls back on the team.
const hostile = (e) => (e.hostile != null ? !!e.hostile : e.team === 'pirate');
const allied = (e) => !!e.ally || !!e.escort || e.team === 'player' || e.team === 'escort' || e.team === 'ally';
const teamKey = (e) => (e.taleRole === 'militia' ? 'reb' : allied(e) ? 'player' : e.team === 'pirate' ? 'pirate' : e.role !== 'trader' && ENGINE[e.gov] ? e.gov : ENGINE[e.team] ? e.team : 'trader');
// Which family a shot belongs to (blaster, heavy, ion, beam, missile, flak, plasma, nova, mine,
// torpedo, emp) and its mark. From the outfit it carries (`shot.w`), else from its kind and colour.
const FAM_OF_ID = { blaster: 'blaster', heavyblast: 'heavy', ion: 'ion', beam: 'beam', missile: 'missile', flak: 'flak', plasma: 'plasma', nova: 'nova' };
const FAM_BY_COLOR = {};
for (const k of Object.keys(OUTFITS)) { const o = OUTFITS[k]; if (o && o.color) { const f = o.family || FAM_OF_ID[k] || (o.shot === 'missile' ? 'missile' : o.shot === 'beam' ? 'beam' : null); if (f && !FAM_BY_COLOR[o.color]) FAM_BY_COLOR[o.color] = f; } }
function famOf(s) {
  const o = s.w && OUTFITS[s.w], k = s.kind;
  if (k === 'mine' || k === 'torpedo' || k === 'emp') return k;
  let f = (s.family) || (o && (o.family || FAM_OF_ID[s.w])) || FAM_BY_COLOR[s.color] || (k === 'missile' ? 'missile' : k === 'beam' ? 'beam' : 'blaster');
  if (k === 'missile' && f !== 'torpedo') f = 'missile';
  return f;
}
const mkOf = (s) => clamp((s.mk || (s.w && OUTFITS[s.w] && OUTFITS[s.w].mk) || 1), 1, 3);
// a rocket, nose to the right: a body you can see is a thing, not a light
let rocketSprite = null, mineSprite = null;
function rocket() {
  if (rocketSprite) return rocketSprite;
  const c = mkCanvas(64, 24), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 5, 0, 19); gr.addColorStop(0, '#f2f4f8'); gr.addColorStop(0.5, '#aeb6c4'); gr.addColorStop(1, '#4a5160');
  g.fillStyle = '#5a6272'; g.beginPath(); g.moveTo(12, 12); g.lineTo(4, 2); g.lineTo(18, 8); g.closePath(); g.fill(); g.beginPath(); g.moveTo(12, 12); g.lineTo(4, 22); g.lineTo(18, 16); g.closePath(); g.fill();
  g.fillStyle = gr; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(10, 7.5); g.lineTo(46, 7.5); g.quadraticCurveTo(60, 12, 46, 16.5); g.lineTo(10, 16.5); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#d8382c'; g.beginPath(); g.moveTo(46, 7.5); g.quadraticCurveTo(60, 12, 46, 16.5); g.closePath(); g.fill(); g.fillStyle = '#d8382c'; g.fillRect(22, 7.5, 4, 9);
  return (rocketSprite = c);
}
function mine() {
  if (mineSprite) return mineSprite;
  const c = mkCanvas(48), g = c.getContext('2d');
  g.strokeStyle = '#2a2e38'; g.lineWidth = 4; g.lineCap = 'round'; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.beginPath(); g.moveTo(24 + Math.cos(a) * 12, 24 + Math.sin(a) * 12); g.lineTo(24 + Math.cos(a) * 21, 24 + Math.sin(a) * 21); g.stroke(); }
  const gr = g.createRadialGradient(19, 18, 2, 24, 24, 15); gr.addColorStop(0, '#6b7282'); gr.addColorStop(0.6, '#262a33'); gr.addColorStop(1, '#0b0c10');
  g.fillStyle = gr; g.beginPath(); g.arc(24, 24, 14, 0, TAU); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 1; g.stroke();
  return (mineSprite = c);
}
// The story state for the white-hull stripe, handed in by main.js. It must not be read through window.__ev:
// touching that test hook tells telemetry a harness is driving the page, and it stops counting the player.
let __taleFn = null; const __tale = (S) => (__taleFn ? __taleFn(S) : null);
export function useTale(fn) { __taleFn = typeof fn === 'function' ? fn : null; }
const hueLerp = (a, b, t) => a + (((b - a) % 360 + 540) % 360 - 180) * t;

// ------------------------------------------------------------------ assets
// Sprites are optional and loaded on demand. `init()` reads art/sprites/manifest.json (a JSON
// array of keys, written by `node art/manifest.mjs`) so a sprite that does not exist is never
// requested. With no manifest every key is simply tried, and a 404 means "use the stand-in".
// Each painting is asked for as <key>.webp first and <key>.png if that fails (art/webp.py writes the
// .webp files). Nothing is fetched up front: the renderer asks for what the screen needs (the system's
// worlds and stations, each ship as it appears: Renderer.track), and the list init() is given is
// only fetched in the background, one at a time at low priority, after the first minute of play.
// The interface's <img> tags ask for .webp too (ui.js sprite / bayThumb / faces); any of them without its own onerror falls back to the .png here.
if (typeof addEventListener === 'function') addEventListener('error', (ev) => { const t = ev.target; if (t && t.tagName === 'IMG' && !t.dataset.png && !t.getAttribute('onerror') && /\/art\/(sprites|portraits)\/[^/?]+\.webp(\?|$)/.test(t.src)) { t.dataset.png = '1'; t.src = t.src.replace(/\.webp(\?|$)/, '.png$1'); } }, true);
export class Assets {
  constructor() { this.img = {}; this.st = {}; this.known = null; this.wait = null; this.mips = {}; this.asked = {}; this.later = []; }
  init(preload = []) {
    this.wait = new Set(); this.known = undefined; this.later = preload.filter(k => !/^ship_titan_/.test(k));      // (a titan's painting is fetched when she is sighted)
    setTimeout(() => this.idle(), 60000);
    const done = (list) => {
      this.known = list && list.length ? new Set(list) : null;
      const w = this.wait; this.wait = null; for (const k of w) this.want(k);
    };
    const json = (url) => fetch(url, { cache: 'no-cache' }).then(r => (r.ok ? r.text() : ''), () => '');
    const local = /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(location.hostname);
    // the manifest is the truth; a dev server's directory listing is read only when there is no manifest, or with ?art
    // in the address while art is still being drawn (asking for the bare directory everywhere was a 404 on every load)
    json('art/sprites/manifest.json').then((m) => {
      const keys = [];
      try { const j = JSON.parse(m); for (const k of (Array.isArray(j) ? j : j.sprites || [])) keys.push(k); } catch (e) { /* no manifest */ }
      const listing = local && (!keys.length || /[?&]art\b/.test(location.search));
      return (listing ? json('art/sprites/') : Promise.resolve('')).then((dir) => { for (const x of dir.matchAll(/href="([\w.-]+)\.png"/g)) keys.push(x[1]); done(keys); });
    }).catch(() => done(null));
    return this;
  }
  load(keys) { for (const k of keys) this.want(k); }
  want(k, low = false) {
    if (!k || typeof k !== 'string') return 'missing';      // never ask the server for an empty key
    if (this.st[k]) return this.st[k];
    if (this.known === undefined) { this.wait.add(k); this.asked[k] = this.asked[k] || performance.now(); return 'wait'; }
    if (this.known && !this.known.has(k)) return (this.st[k] = 'missing');
    this.st[k] = 'pending'; this.asked[k] = performance.now();
    const go = (again, ext) => {
      const im = new Image(); if (low) im.fetchPriority = 'low';
      im.onload = () => { this.img[k] = im; this.st[k] = 'ok'; };
      // no .webp: the .png. A listed sprite that fails both is more likely a dropped connection than a missing file: try once more
      im.onerror = () => { if (ext !== 'webp') dispatchEvent(new Event('artmiss')); if (ext === 'webp') go(again, 'png'); else if (again > 0 && this.known) setTimeout(() => go(again - 1, 'webp'), 1200 + Math.random() * 1500); else this.st[k] = 'missing'; };
      im.src = `art/sprites/${k}.${ext}` + (again === 2 ? '' : '?r=' + again);
    };
    go(2, 'webp');
    return 'pending';
  }
  // fetched in a few seconds, at low priority (a neighbour system's worlds: wanted before the jump, not before the title)
  soon(keys, ms = 8000) { setTimeout(() => { for (const k of keys) if (!this.st[k]) this.want(k, true); }, ms); }
  // asked for a moment ago and still on its way (the renderer holds a ship back rather than flash a stand-in)
  coming(k) { const s = this.st[k]; return (s === 'pending' || s === 'wait') && performance.now() - (this.asked[k] || 0) < 2000; }
  // after the first minute: the rest of the list, one painting at a time, at low priority, while the page is visible
  idle() {
    const busy = Object.values(this.st).filter(s => s === 'pending').length;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden' || busy > 1 || this.known === undefined) { setTimeout(() => this.idle(), 3000); return; }
    while (this.later.length && this.st[this.later[0]]) this.later.shift();
    if (!this.later.length) return;
    this.want(this.later.shift(), true); setTimeout(() => this.idle(), 1500);
  }
  get(k) { return this.img[k] || (this.want(k), null); }
  // first key of a fallback chain that exists; null while an earlier one is still loading
  pick(keys) { for (const k of keys) { const s = this.want(k); if (s === 'ok') return k; if (s !== 'missing') return null; } return null; }
  // a pre-shrunk copy no more than twice the size it will be drawn at: sharper and far cheaper
  // than letting the canvas minify a 640 px painting down to a 90 px ship every frame
  mip(k, px) {
    const im = this.img[k]; if (!im) return null;
    const big = Math.max(im.width, im.height); let lvl = 0;
    while (lvl < 5 && (big >> (lvl + 1)) >= px) lvl++;      // (five levels: a titan's 1800 px painting comes down to 56 px)
    return this.level(k, lvl);
  }
  level(k, lvl) {
    if (!lvl) return this.img[k];
    const key = k + '@' + lvl; if (this.mips[key]) return this.mips[key];
    const src = this.level(k, lvl - 1), c = mkCanvas(Math.max(1, src.width >> 1), Math.max(1, src.height >> 1));
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
    return (this.mips[key] = c);
  }
}

// ------------------------------------------------------------------ noise
function hash3(x, y, z, s) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function vnoise(x, y, z, s) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  let r = 0;
  for (let dz = 0; dz < 2; dz++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
    r += hash3(xi + dx, yi + dy, zi + dz, s) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
  }
  return r;
}
function fbm(x, y, z, s, oct = 5) {
  let a = 0.5, f = 1, t = 0;
  for (let i = 0; i < oct; i++) { t += a * vnoise(x * f, y * f, z * f, s + i * 17); f *= 2.03; a *= 0.5; }
  return t;
}
const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
function ramp(stops, t) {
  t = clamp(t, 0, 1);
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const a = stops[i - 1], b = stops[i]; return mix(a[1], b[1], (t - a[0]) / (b[0] - a[0])); }
  return stops[stops.length - 1][1];
}
function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  const f = (n) => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return [f(0), f(8), f(4)];
}

const PAL = {
  terran:   [[0, [18, 52, 120]], [0.46, [30, 90, 170]], [0.5, [196, 182, 120]], [0.56, [64, 130, 62]], [0.74, [42, 92, 48]], [0.88, [110, 100, 84]], [1, [236, 238, 240]]],
  ocean:    [[0, [8, 28, 90]], [0.4, [20, 80, 170]], [0.62, [40, 130, 200]], [0.78, [210, 200, 150]], [0.86, [60, 140, 80]], [1, [230, 235, 240]]],
  desert:   [[0, [110, 52, 28]], [0.35, [190, 108, 52]], [0.6, [226, 160, 84]], [0.82, [244, 206, 130]], [1, [250, 232, 190]]],
  ice:      [[0, [48, 84, 150]], [0.3, [110, 156, 214]], [0.55, [190, 220, 244]], [0.8, [232, 244, 252]], [1, [255, 255, 255]]],
  volcanic: [[0, [20, 10, 12]], [0.45, [44, 22, 22]], [0.62, [90, 36, 24]], [0.74, [190, 64, 20]], [0.84, [255, 150, 40]], [1, [255, 226, 130]]],
  barren:   [[0, [40, 38, 40]], [0.4, [88, 84, 82]], [0.7, [140, 132, 124]], [1, [196, 188, 176]]],
};
const GAS = [
  [[0, [120, 72, 40]], [0.3, [190, 130, 80]], [0.5, [236, 206, 156]], [0.7, [196, 120, 74]], [1, [250, 232, 200]]],
  [[0, [30, 60, 110]], [0.35, [70, 120, 180]], [0.55, [170, 210, 240]], [0.8, [90, 150, 200]], [1, [220, 240, 252]]],
  [[0, [90, 40, 110]], [0.4, [160, 80, 150]], [0.6, [236, 170, 200]], [0.8, [140, 80, 170]], [1, [250, 220, 240]]],
];
const ATMO = { terran: [120, 180, 255], ocean: [100, 170, 255], desert: [255, 190, 130], ice: [190, 225, 255], volcanic: [255, 110, 60], barren: [180, 180, 190], gas: [255, 220, 170] };
const BODY_TYPES = ['terran', 'ocean', 'desert', 'ice', 'volcanic', 'gas', 'barren'];

// Baked with light from the UPPER LEFT, so drawing it rotated points the lit side at the star.
export const BAKED_LIGHT = -Math.PI * 0.75;
// `back` > 0 moves the light behind the world: a thin crescent, for bodies far off in the sky.
export function bakePlanet(type, seed, N = 360, back = 0) { const cv = mkCanvas(N); for (const _ of planetRows(cv, type, seed, back)) { /* run to the end */ } return cv; }
function* planetRows(cv, type, seed, back = 0) {
  const N = cv.width, g = cv.getContext('2d'), im = g.createImageData(N, N), d = im.data;
  const R = N / 2 - 6;
  const rng = mulberry(seed), rx = rng() * 40, ry = rng() * 40, rz = rng() * 40;
  const gasPal = GAS[seed % GAS.length];
  const lz = lerp(0.62, -0.42, back), lxy = Math.sqrt(1 - lz * lz);
  const L = [Math.cos(BAKED_LIGHT) * lxy, Math.sin(BAKED_LIGHT) * lxy, lz];
  const atmo = ATMO[type] || ATMO.barren;
  for (let y = 0; y < N; y++) { if (y % 8 === 7) yield; for (let x = 0; x < N; x++) {
    const nx = (x + 0.5 - N / 2) / R, ny = (y + 0.5 - N / 2) / R, r2 = nx * nx + ny * ny;
    const i = (y * N + x) * 4;
    if (r2 > 1.12) { d[i + 3] = 0; continue; }
    const nz = Math.sqrt(Math.max(0, 1 - r2));
    // rotate the sample point so each seed is its own world
    const a = rx, px = nx * Math.cos(a) + nz * Math.sin(a), pz = -nx * Math.sin(a) + nz * Math.cos(a), py = ny;
    let col, spec = 0;
    if (type === 'gas') {
      const warp = fbm(px * 2 + rx, py * 2, pz * 2 + rz, seed, 4) * 0.5;
      const band = (py * 0.5 + 0.5) * 7 + warp * 2.2 + Math.sin(py * 11 + warp * 5) * 0.4;
      const t = (Math.sin(band * 2.4) * 0.5 + 0.5) * 0.7 + fbm(px * 7, py * 14, pz * 7, seed + 3, 3) * 0.3;
      col = ramp(gasPal, t);
    } else {
      const h = fbm(px * 2.2 + rx, py * 2.2 + ry, pz * 2.2 + rz, seed, 6);
      let t = h;
      if (type === 'ice') { const cr = Math.abs(fbm(px * 5, py * 5, pz * 5, seed + 2, 4) - 0.5); t = (h - 0.5) * 1.9 + 0.5 - (cr < 0.035 ? 0.35 : 0); }
      if (type === 'desert') { t = (h - 0.5) * 2.1 + 0.5 + Math.sin((h + py * 0.3) * 38) * 0.06; }
      if (type === 'volcanic') { const veins = 1 - Math.abs(fbm(px * 4, py * 4, pz * 4, seed + 5, 4) - 0.5) * 2; t = h * 0.8 + Math.pow(Math.max(0, veins), 5) * 0.55; }
      if (type === 'barren') { const cr = vnoise(px * 14, py * 14, pz * 14, seed + 9); t = h * 0.9 + (cr > 0.8 ? -0.25 : cr < 0.12 ? 0.12 : 0); }
      col = ramp(PAL[type] || PAL.barren, t);
      if (type === 'terran' || type === 'ocean') {
        const c = clamp((fbm(px * 3.2 + 7, py * 3.2, pz * 3.2 + 3, seed + 31, 5) - 0.5) * 3.2, 0, 1);
        col = mix(col, [250, 252, 255], c * 0.85);
        if (h < 0.5) spec = 1;
      }
      if (type === 'terran' && Math.abs(py) > 0.86) col = mix(col, [240, 245, 250], clamp((Math.abs(py) - 0.86) * 9, 0, 1));
    }
    // lighting
    const lam = nx * L[0] + ny * L[1] + nz * L[2];
    let lit = clamp(lam * 1.15 + 0.04, 0, 1);
    lit = Math.pow(lit, 0.85);
    let r = col[0] * (0.06 + 0.94 * lit), gg = col[1] * (0.06 + 0.94 * lit), b = col[2] * (0.08 + 0.95 * lit);
    if (type === 'volcanic') { const glow = clamp((col[0] - 120) / 135, 0, 1); r = lerp(r, col[0], glow * (1 - lit * 0.5)); gg = lerp(gg, col[1], glow * (1 - lit * 0.5)); b = lerp(b, col[2], glow * 0.6); }
    if (spec && lit > 0.5) { const sp = Math.pow(clamp(lam, 0, 1), 18) * 160; r += sp; gg += sp; b += sp * 1.1; }
    // atmosphere: rim glow, strongest on the lit limb
    const rim = Math.pow(1 - nz, 3) * (0.25 + 0.75 * clamp(lam * 0.9 + 0.5, 0, 1));
    r += atmo[0] * rim * 0.75; gg += atmo[1] * rim * 0.75; b += atmo[2] * rim * 0.75;
    let alpha = 255;
    if (r2 > 1) alpha = clamp((1.12 - r2) / 0.12, 0, 1) * 255 * (type === 'volcanic' || type === 'barren' ? 0.3 : 0.5) * clamp(lam + 0.7, 0.1, 1);
    if (r2 > 1) { r = atmo[0]; gg = atmo[1]; b = atmo[2]; }
    d[i] = clamp(r, 0, 255); d[i + 1] = clamp(gg, 0, 255); d[i + 2] = clamp(b, 0, 255); d[i + 3] = alpha;
  } }
  g.putImageData(im, 0, 0);
}

// Periodic 2D value noise: it tiles exactly, so a baked cloud can be repeated as a pattern. (The
// tile itself never had a seam. The lines the old renderer showed came from drawing each tile
// with drawImage at a fractional, scaled position: the bilinear filter blends a tile's edge
// texels with transparent instead of with the neighbouring tile. A repeating pattern wraps the
// filter across the edge, at any zoom and any sub-pixel offset.)
function pn(x, y, per, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const h = (i, j) => hash3(((i % per) + per) % per, ((j % per) + per) % per, 0, seed);
  return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
}
function pfbm(u, v, per, seed, oct) {
  let a = 0.5, t = 0, p = per;
  for (let i = 0; i < oct; i++) { t += a * pn(u * p, v * p, p, seed + i * 13); p *= 2; a *= 0.5; }
  return t;
}
// A soft cloud-of-light nebula in two related hues, with brighter filaments through the dense
// parts. A generator so a system can be baked a few rows per frame while the ship is in the jump.
function* nebulaRows(cv, hue, seed, per = 4) {
  const N = cv.width, g = cv.getContext('2d'), im = g.createImageData(N, N), d = im.data, s = seed % 1000;
  const c1 = hsl(hue, 0.7, 0.5), c2 = hsl(hue + 48, 0.65, 0.55), c3 = hsl(hue - 40, 0.8, 0.42), hot = hsl(hue + 20, 0.5, 0.86);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N;
      const a = pfbm(u, v, per, s, 5), b = pfbm(u + 0.37, v + 0.61, per + 2, s + 40, 4);
      const rid = 1 - Math.abs(pfbm(u + 0.11, v + 0.83, per + 1, s + 77, 3) * 2 - 1);
      const dens = clamp((a - 0.42) * 3.2, 0, 1), dens2 = clamp((b - 0.46) * 3.0, 0, 1);
      const fil = Math.pow(rid, 7) * dens;
      const col = mix(mix(mix(c1, c3, b), c2, dens * 0.6), hot, fil * 0.55);
      const alpha = clamp(dens * 0.6 + dens2 * 0.27 + fil * 0.3, 0, 0.8);
      const i = (y * N + x) * 4;
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = alpha * 255;
    }
    if (y % 6 === 5) yield;
  }
  g.putImageData(im, 0, 0);
}
export function bakeNebula(hue, seed, N = 512) { const cv = mkCanvas(N); for (const _ of nebulaRows(cv, hue, seed)) { /* run to the end */ } return cv; }
// Dark dust in front of the glow: gives the sky depth.
function* dustRows(cv, seed) {
  const N = cv.width, g = cv.getContext('2d'), im = g.createImageData(N, N), d = im.data, s = seed % 1000;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N;
      const n = pfbm(u, v, 3, s, 5), m = pfbm(u + 0.5, v + 0.21, 2, s + 9, 3);
      const a = clamp((n - 0.5) * 4.5, 0, 1) * clamp((m - 0.42) * 4, 0, 1);
      const i = (y * N + x) * 4;
      d[i] = 3; d[i + 1] = 4; d[i + 2] = 10; d[i + 3] = a * 150;
    }
    if (y % 16 === 15) yield;
  }
  g.putImageData(im, 0, 0);
}

// ------------------------------------------------------------------ small baked sprites
const glowCache = new Map();
function glow(rgb) {
  let c = glowCache.get(rgb); if (c) return c;
  c = mkCanvas(64); const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.22, `rgba(${rgb},0.6)`); gr.addColorStop(0.55, `rgba(${rgb},0.16)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); glowCache.set(rgb, c); return c;
}
// an engine flame: bright at the nozzle (x = 96), fading back to x = 0
const flameCache = new Map();
function flame(rgb) {
  let c = flameCache.get(rgb); if (c) return c;
  c = mkCanvas(112, 32); const g = c.getContext('2d');
  g.save(); g.translate(96, 16); g.scale(6, 1);
  let gr = g.createRadialGradient(0, 0, 0, 0, 0, 16);
  gr.addColorStop(0, `rgba(${rgb},0.95)`); gr.addColorStop(0.3, `rgba(${rgb},0.42)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(-16, -16, 16, 32); g.restore();
  g.save(); g.translate(96, 16); g.scale(3, 0.45);
  gr = g.createRadialGradient(0, 0, 0, 0, 0, 16); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(-16, -16, 16, 32); g.restore();
  gr = g.createRadialGradient(96, 16, 0, 96, 16, 15); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.4, `rgba(${rgb},0.5)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(80, 0, 32, 32);
  flameCache.set(rgb, c); return c;
}
// a bolt of light: head at the right
const boltCache = new Map();
function bolt(rgb) {
  let c = boltCache.get(rgb); if (c) return c;
  c = mkCanvas(96, 24); const g = c.getContext('2d');
  g.save(); g.translate(76, 12); g.scale(4.6, 1);
  let gr = g.createRadialGradient(0, 0, 0, 0, 0, 12); gr.addColorStop(0, `rgba(${rgb},0.9)`); gr.addColorStop(0.45, `rgba(${rgb},0.3)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(-17, -12, 22, 24); g.restore();
  g.lineCap = 'round'; g.strokeStyle = `rgba(${rgb},1)`; g.lineWidth = 5; g.beginPath(); g.moveTo(36, 12); g.lineTo(80, 12); g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(54, 12); g.lineTo(81, 12); g.stroke();
  boltCache.set(rgb, c); return c;
}
let flareSprite = null;
function flare() {
  if (flareSprite) return flareSprite;
  const c = mkCanvas(64), g = c.getContext('2d');
  g.drawImage(glow('255,255,255'), 16, 16, 32, 32);
  for (const [sx, sy] of [[1, 0.06], [0.06, 1]]) {
    g.save(); g.translate(32, 32); g.scale(sx, sy);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 32); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 32, 0, TAU); g.fill(); g.restore();
  }
  return (flareSprite = c);
}
// a shield bubble caught by a hit: a faint shell, bright where it was struck (towards +x)
let shieldSprite = null;
function shieldBubble() {
  if (shieldSprite) return shieldSprite;
  const c = mkCanvas(128), g = c.getContext('2d');
  let gr = g.createRadialGradient(64, 64, 30, 64, 64, 63);
  gr.addColorStop(0, 'rgba(110,190,255,0)'); gr.addColorStop(0.72, 'rgba(110,190,255,0.10)'); gr.addColorStop(0.93, 'rgba(160,225,255,0.5)'); gr.addColorStop(1, 'rgba(160,225,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'lighter';
  gr = g.createRadialGradient(118, 64, 0, 118, 64, 58); gr.addColorStop(0, 'rgba(235,250,255,1)'); gr.addColorStop(0.3, 'rgba(140,215,255,0.55)'); gr.addColorStop(1, 'rgba(110,190,255,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 61, 0, TAU); g.fill();
  g.globalCompositeOperation = 'destination-out';
  gr = g.createRadialGradient(64, 64, 0, 64, 64, 50); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.75, 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return (shieldSprite = c);
}
// a jump point: a soft well of light with spiral arms; two copies turn against each other
let vortexSprite = null;
function vortex() {
  if (vortexSprite) return vortexSprite;
  const c = mkCanvas(192), g = c.getContext('2d');
  const gr = g.createRadialGradient(96, 96, 0, 96, 96, 96);
  gr.addColorStop(0, 'rgba(200,225,255,0.55)'); gr.addColorStop(0.18, 'rgba(130,175,255,0.26)'); gr.addColorStop(0.6, 'rgba(90,120,255,0.07)'); gr.addColorStop(1, 'rgba(90,120,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 192, 192);
  g.translate(96, 96); g.lineCap = 'round';
  for (let arm = 0; arm < 5; arm++) {
    for (let i = 0; i < 26; i++) {
      const f = i / 26, a = arm / 5 * TAU + f * 2.6, r = 12 + f * 70, a2 = a + 0.13, r2 = 12 + (f + 1 / 26) * 70;
      g.strokeStyle = `rgba(180,215,255,${0.5 * (1 - f) * (1 - f) + 0.03})`; g.lineWidth = 2.6 - f * 1.6;
      g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a2) * r2, Math.sin(a2) * r2); g.stroke();
    }
  }
  return (vortexSprite = c);
}
// rays for the sun's corona
let raysSprite = null;
function rays() {
  if (raysSprite) return raysSprite;
  const c = mkCanvas(256), g = c.getContext('2d'), rng = mulberry(77);
  g.translate(128, 128);
  for (let i = 0; i < 34; i++) {
    const a = rng() * TAU, L = 60 + rng() * 68, w = 0.012 + rng() * 0.03;
    const gr = g.createLinearGradient(0, 0, Math.cos(a) * L, Math.sin(a) * L);
    gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a - w) * L, Math.sin(a - w) * L); g.lineTo(Math.cos(a + w) * L, Math.sin(a + w) * L); g.closePath(); g.fill();
  }
  return (raysSprite = c);
}
// a comet: head at x = 232, tail back to x = 0
let cometSprite = null;
function comet() {
  if (cometSprite) return cometSprite;
  const c = mkCanvas(256, 48), g = c.getContext('2d');
  g.save(); g.translate(232, 24); g.scale(11, 1);
  let gr = g.createRadialGradient(0, 0, 0, 0, 0, 21); gr.addColorStop(0, 'rgba(190,225,255,0.55)'); gr.addColorStop(0.3, 'rgba(150,200,255,0.2)'); gr.addColorStop(1, 'rgba(130,180,255,0)');
  g.fillStyle = gr; g.fillRect(-21, -21, 21, 42); g.restore();
  gr = g.createRadialGradient(232, 24, 0, 232, 24, 14); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(200,230,255,0.6)'); gr.addColorStop(1, 'rgba(150,200,255,0)');
  g.fillStyle = gr; g.fillRect(212, 4, 40, 40);
  return (cometSprite = c);
}
// A star tile: thousands of faint points baked once, repeated as a pattern.
function bakeStarTile(seed, N, count, tier) {
  const c = mkCanvas(N), g = c.getContext('2d'), rng = mulberry(seed);
  const cols = ['255,255,255', '207,228,255', '255,232,200', '255,214,206', '190,210,255'];
  for (let i = 0; i < count; i++) {
    const x = rng() * N, y = rng() * N, b = Math.pow(rng(), 3), col = cols[(rng() * cols.length) | 0];
    const s = tier ? 1 + b * 1.1 : 0.8 + b * 0.6, a = tier ? 0.32 + b * 0.6 : 0.16 + b * 0.5;
    g.fillStyle = `rgba(${col},${a})`; g.fillRect(Math.min(x, N - s), Math.min(y, N - s), s, s);
    if (tier && b > 0.8 && x > 6 && y > 6 && x < N - 6 && y < N - 6) { g.globalAlpha = 0.35; g.drawImage(glow(col), x - 5, y - 5, 11, 11); g.globalAlpha = 1; }
  }
  return c;
}
// procedural rock, lit from the upper left like everything else
function bakeRock(seed, N = 96) {
  const c = mkCanvas(N), g = c.getContext('2d'), rng = mulberry(seed * 977 + 5), n = 9 + ((rng() * 5) | 0), R = N / 2 - 3;
  const sx = 0.7 + rng() * 0.3, pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU, r = R * (0.6 + rng() * 0.4); pts.push([N / 2 + Math.cos(a) * r, N / 2 + Math.sin(a) * r * sx]); }
  g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.save(); g.clip();
  const tone = [[150, 136, 120], [112, 108, 112], [170, 150, 118]][seed % 3];
  const gr = g.createLinearGradient(N * 0.2, N * 0.15, N * 0.85, N * 0.9);
  gr.addColorStop(0, `rgb(${tone[0] + 40},${tone[1] + 40},${tone[2] + 40})`); gr.addColorStop(0.5, `rgb(${tone})`); gr.addColorStop(1, 'rgb(22,19,20)');
  g.fillStyle = gr; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 7; i++) {
    const x = N * (0.2 + rng() * 0.6), y = N * (0.2 + rng() * 0.6), r = N * (0.04 + rng() * 0.09);
    g.fillStyle = 'rgba(0,0,0,0.33)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,240,220,0.22)'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, r, 0.6, 2.4); g.stroke();
  }
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${rng() < 0.5 ? '0,0,0' : '255,240,220'},${rng() * 0.16})`; g.fillRect(rng() * N, rng() * N, 2 + rng() * 3, 2 + rng() * 3); }
  g.restore();
  return c;
}
// a piece of wreckage: dark plate with a hot edge
function bakeChunk(seed) {
  const N = 32, c = mkCanvas(N), g = c.getContext('2d'), rng = mulberry(seed * 131 + 9), n = 4 + ((rng() * 3) | 0);
  g.beginPath();
  for (let i = 0; i < n; i++) { const a = i / n * TAU + rng() * 0.5, r = 6 + rng() * 9; (i ? g.lineTo : g.moveTo).call(g, 16 + Math.cos(a) * r, 16 + Math.sin(a) * r * 0.7); }
  g.closePath();
  const gr = g.createLinearGradient(4, 4, 28, 28); gr.addColorStop(0, '#77757c'); gr.addColorStop(0.45, '#2e2c34'); gr.addColorStop(1, '#0d0c10');
  g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(255,140,70,0.28)'; g.lineWidth = 1; g.stroke();
  return c;
}

// ------------------------------------------------------------------ ships (stand-ins)
const TEAM_COL = {
  player: ['#e8f4ff', '#3aa0ff', '#7fe3ff'], pirate: ['#2a2a34', '#c4302b', '#ff7a5a'], fed: ['#dbe6f5', '#4a86d8', '#9ccaff'],
  reb: ['#d8f0de', '#3fae63', '#9ff0b8'], aur: ['#f3e2c0', '#d49a2a', '#ffd27a'], trader: ['#cfc8b8', '#8a7a5a', '#ffe9b0'],
};
const ENGINE = { player: '120,205,255', pirate: '255,112,72', fed: '150,190,255', reb: '140,255,185', aur: '255,200,110', trader: '255,212,150' };
function drawShipVector(g, type, len, team, seed) {
  const sh = SHIPS[type] || NOSHIP; const col = TEAM_COL[team] || TEAM_COL.trader;
  const L = len / 2, w = len * (sh.role === 'trader' || type === 'mule' || type === 'bulwark' ? 0.34 : 0.26);
  const rng = mulberry(seed * 7 + 3);
  const wing = 0.5 + rng() * 0.5;
  g.save();
  const grad = g.createLinearGradient(-w, 0, w, 0);
  grad.addColorStop(0, shade(col[0], -0.28)); grad.addColorStop(0.45, col[0]); grad.addColorStop(1, shade(col[0], -0.4));
  g.fillStyle = grad; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = Math.max(1, len * 0.012);
  g.beginPath();
  g.moveTo(0, -L);
  g.bezierCurveTo(w * 0.35, -L * 0.7, w * 0.5, -L * 0.2, w * 0.45, L * 0.35);
  g.lineTo(w * 0.75 * wing + w * 0.2, L * 0.62); g.lineTo(w * 0.6, L * 0.92); g.lineTo(0, L * 0.78);
  g.lineTo(-w * 0.6, L * 0.92); g.lineTo(-w * 0.75 * wing - w * 0.2, L * 0.62); g.lineTo(-w * 0.45, L * 0.35);
  g.bezierCurveTo(-w * 0.5, -L * 0.2, -w * 0.35, -L * 0.7, 0, -L);
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = col[1];
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(s * w * 0.4, -L * 0.1); g.lineTo(s * w * (1.5 + wing), L * 0.55); g.lineTo(s * w * (1.1 + wing * 0.6), L * 0.82); g.lineTo(s * w * 0.55, L * 0.5); g.closePath(); g.fill(); g.stroke();
  }
  g.fillStyle = col[1]; g.fillRect(-w * 0.07, -L * 0.62, w * 0.14, L * 1.25);
  g.fillStyle = col[2]; g.shadowColor = col[2]; g.shadowBlur = len * 0.12;
  g.beginPath(); g.ellipse(0, -L * 0.3, w * 0.16, L * 0.13, 0, 0, TAU); g.fill();
  g.shadowBlur = 0;
  g.restore();
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = amt < 0 ? 0 : 255, p = Math.abs(amt);
  r = Math.round((f - r) * p + r); g = Math.round((f - g) * p + g); b = Math.round((f - b) * p + b);
  return `rgb(${r},${g},${b})`;
}
// Where a ship's engines and wingtips are, read off the picture itself (nose up, in units of the
// sprite's size, origin at the centre), so flames and running lights sit right on any art.
const SHIP_META = { engines: [{ x: 0, y: 0.42, w: 0.14 }], tips: [{ x: -0.3, y: 0.24 }, { x: 0.3, y: 0.24 }] };
function analyzeShip(im) {
  const N = 96, c = mkCanvas(N), g = c.getContext('2d'); let d;
  try { g.drawImage(im, 0, 0, N, N); d = g.getImageData(0, 0, N, N).data; } catch (e) { return SHIP_META; }
  const A = (x, y) => d[(y * N + x) * 4 + 3] > 110;
  let yb = N - 1;
  find: for (; yb > N / 2; yb--) for (let x = 0; x < N; x++) if (A(x, yb)) break find;
  const row = Math.max(0, yb - 2), runs = [];
  for (let x = 0, x0 = -1; x <= N; x++) {
    const on = x < N && A(x, row);
    if (on && x0 < 0) x0 = x;
    if (!on && x0 >= 0) { if (x - x0 >= 2) runs.push({ x: ((x0 + x) / 2) / N - 0.5, y: yb / N - 0.5 - 0.01, w: (x - x0) / N }); x0 = -1; }
  }
  runs.sort((a, b) => b.w - a.w); runs.length = Math.min(runs.length, 4);
  let best = null;
  for (let y = (N * 0.3) | 0; y < N; y++) {
    let lo = -1, hi = -1;
    for (let x = 0; x < N; x++) if (A(x, y)) { if (lo < 0) lo = x; hi = x; }
    if (lo >= 0 && (!best || hi - lo > best.w)) best = { w: hi - lo, y, lo, hi };
  }
  if (!runs.length || !best) return SHIP_META;
  return { engines: runs, tips: [{ x: (best.lo + 1.5) / N - 0.5, y: best.y / N - 0.5 }, { x: (best.hi - 0.5) / N - 0.5, y: best.y / N - 0.5 }] };
}
// Round twelve: mount points for the nations' warship lines and the titans, derived from their sprites
// (.ev-idle-work/render/r12/derive_hp.py). art/hardpoints.json wins for any hull it lists; these only
// fill the gaps until it has them. Titans carry extra named points: hp (the beam hardpoints, in the
// sim's e.hp12 order), bays (launch bays / hangar mouths), lights (running lights round the outline),
// rails (the Packmother's two launch rails), and the people's own (tow, ring, emitters).
const HP12 = {"fed_bastion":{"class":"capital","draw":0.16,"painted":true,"turrets":[{"x":-0.006,"y":-0.193},{"x":-0.006,"y":0.146},{"x":-0.049,"y":-0.365},{"x":0.049,"y":-0.365},{"x":-0.049,"y":-0.025},{"x":0.049,"y":-0.025},{"x":-0.049,"y":0.064},{"x":0.049,"y":0.064},{"x":-0.143,"y":0.092},{"x":0.143,"y":0.092},{"x":-0.049,"y":0.318},{"x":0.049,"y":0.318}],"muzzles":[{"x":-0.006,"y":-0.477},{"x":-0.098,"y":-0.215},{"x":0.098,"y":-0.215}],"engines":[{"x":-0.142,"y":0.469,"w":0.03},{"x":-0.071,"y":0.469,"w":0.03},{"x":-0.002,"y":0.469,"w":0.03},{"x":0.068,"y":0.469,"w":0.03},{"x":0.139,"y":0.469,"w":0.03}],"r12":true},"titan_fed":{"class":"capital","draw":0.07,"painted":true,"turrets":[],"muzzles":[{"x":-0.002,"y":-0.461}],"engines":[{"x":-0.199,"y":0.457,"w":0.03},{"x":-0.176,"y":0.457,"w":0.03},{"x":-0.152,"y":0.457,"w":0.03},{"x":-0.128,"y":0.457,"w":0.03},{"x":-0.104,"y":0.457,"w":0.03},{"x":-0.081,"y":0.457,"w":0.03},{"x":-0.057,"y":0.457,"w":0.03},{"x":0.053,"y":0.457,"w":0.03},{"x":0.076,"y":0.457,"w":0.03},{"x":0.1,"y":0.457,"w":0.03},{"x":0.123,"y":0.457,"w":0.03},{"x":0.171,"y":0.457,"w":0.03}],"r12":true,"hp":[{"x":-0.021,"y":-0.295},{"x":0.021,"y":-0.295},{"x":-0.021,"y":-0.135},{"x":0.021,"y":-0.135},{"x":-0.021,"y":0.025},{"x":0.021,"y":0.025},{"x":-0.061,"y":0.115},{"x":0.061,"y":0.115},{"x":-0.119,"y":0.193},{"x":0.119,"y":0.193},{"x":-0.275,"y":0.314},{"x":-0.119,"y":0.314},{"x":0.119,"y":0.314},{"x":0.275,"y":0.314}],"emitters":[{"x":0.0,"y":-0.457}],"bays":[{"x":-0.07,"y":-0.109},{"x":0.066,"y":-0.109},{"x":-0.168,"y":0.047},{"x":0.164,"y":0.047},{"x":-0.242,"y":0.203},{"x":0.238,"y":0.203}],"lights":[{"x":-0.141,"y":-0.004},{"x":-0.062,"y":-0.102},{"x":-0.059,"y":-0.172},{"x":-0.027,"y":-0.316},{"x":0.004,"y":-0.371},{"x":0.039,"y":-0.273},{"x":0.055,"y":-0.16},{"x":0.09,"y":-0.055},{"x":0.168,"y":0.047},{"x":0.223,"y":0.152},{"x":0.262,"y":0.258},{"x":0.281,"y":0.348},{"x":0.176,"y":0.27},{"x":0.195,"y":0.395},{"x":0.188,"y":0.449},{"x":0.066,"y":0.285},{"x":0.078,"y":0.457},{"x":0.047,"y":0.402},{"x":-0.051,"y":0.449},{"x":-0.07,"y":0.445},{"x":-0.059,"y":0.266},{"x":-0.137,"y":0.449},{"x":-0.203,"y":0.414},{"x":-0.164,"y":0.309},{"x":-0.23,"y":0.309},{"x":-0.289,"y":0.316},{"x":-0.246,"y":0.207},{"x":-0.199,"y":0.102}]},"aur_lancer":{"class":"medium","draw":0.27,"painted":true,"turrets":[{"x":-0.006,"y":0.021},{"x":0.006,"y":0.104},{"x":-0.002,"y":0.186},{"x":-0.08,"y":0.064},{"x":0.08,"y":0.064}],"muzzles":[{"x":0.0,"y":-0.473}],"engines":[{"x":-0.006,"y":0.465,"w":0.03}],"r12":true,"tow":[{"x":0.0,"y":0.359}]},"aur_falconer":{"class":"medium","draw":0.22,"painted":true,"turrets":[{"x":-0.064,"y":-0.088},{"x":0.064,"y":-0.088},{"x":-0.334,"y":0.057},{"x":0.334,"y":0.057},{"x":-0.064,"y":0.127},{"x":0.064,"y":0.127},{"x":-0.17,"y":0.314},{"x":0.17,"y":0.314}],"muzzles":[{"x":0.002,"y":-0.477}],"engines":[{"x":-0.197,"y":0.414,"w":0.043},{"x":-0.085,"y":0.414,"w":0.039},{"x":-0.04,"y":0.348,"w":0.03},{"x":-0.022,"y":0.375,"w":0.03},{"x":0.021,"y":0.375,"w":0.03},{"x":0.04,"y":0.352,"w":0.03},{"x":0.083,"y":0.414,"w":0.043},{"x":0.194,"y":0.414,"w":0.043}],"r12":true,"tow":[{"x":0.0,"y":0.358}]},"titan_aur":{"class":"capital","draw":0.07,"painted":true,"turrets":[],"muzzles":[{"x":0.0,"y":-0.309}],"engines":[{"x":-0.106,"y":0.254,"w":0.03},{"x":-0.08,"y":0.242,"w":0.03},{"x":-0.043,"y":0.27,"w":0.03},{"x":-0.003,"y":0.277,"w":0.03},{"x":0.038,"y":0.27,"w":0.03},{"x":0.077,"y":0.242,"w":0.03},{"x":0.103,"y":0.238,"w":0.03}],"r12":true,"hp":[{"x":-0.24,"y":-0.15},{"x":0.24,"y":-0.15},{"x":-0.021,"y":-0.068},{"x":0.021,"y":-0.068},{"x":-0.428,"y":-0.045},{"x":0.428,"y":-0.045},{"x":-0.217,"y":0.061},{"x":0.217,"y":0.061},{"x":-0.021,"y":0.064},{"x":0.021,"y":0.064},{"x":-0.021,"y":0.201},{"x":0.021,"y":0.201}],"tow":[{"x":-0.453,"y":-0.035},{"x":0.449,"y":-0.035}],"bays":[{"x":-0.441,"y":-0.078},{"x":0.438,"y":-0.078},{"x":-0.398,"y":0.027},{"x":0.395,"y":0.027},{"x":-0.098,"y":0.129},{"x":0.094,"y":0.129}],"lights":[{"x":-0.422,"y":-0.004},{"x":-0.164,"y":-0.02},{"x":-0.418,"y":-0.109},{"x":-0.23,"y":-0.082},{"x":-0.336,"y":-0.156},{"x":-0.164,"y":-0.098},{"x":-0.191,"y":-0.156},{"x":-0.031,"y":-0.203},{"x":0.027,"y":-0.207},{"x":0.172,"y":-0.145},{"x":0.219,"y":-0.133},{"x":0.328,"y":-0.156},{"x":0.223,"y":-0.082},{"x":0.438,"y":-0.121},{"x":0.164,"y":-0.023},{"x":0.164,"y":-0.004},{"x":0.207,"y":0.02},{"x":0.25,"y":0.047},{"x":0.152,"y":0.043},{"x":0.188,"y":0.078},{"x":0.148,"y":0.195},{"x":0.102,"y":0.242},{"x":-0.035,"y":0.258},{"x":-0.078,"y":0.109},{"x":-0.105,"y":0.066},{"x":-0.277,"y":0.09},{"x":-0.336,"y":0.07},{"x":-0.348,"y":0.039}]},"reb_basker":{"class":"small","draw":0.34,"painted":true,"turrets":[{"x":-0.1,"y":-0.166},{"x":0.1,"y":-0.166}],"muzzles":[{"x":0.002,"y":-0.477},{"x":-0.219,"y":-0.215},{"x":0.219,"y":-0.215}],"engines":[{"x":-0.0,"y":0.469,"w":0.064}],"r12":true},"reb_stillwater":{"class":"medium","draw":0.27,"painted":true,"turrets":[{"x":-0.006,"y":-0.057},{"x":-0.08,"y":-0.186},{"x":0.08,"y":-0.186}],"muzzles":[{"x":0.0,"y":-0.477},{"x":-0.113,"y":-0.215},{"x":0.113,"y":-0.215}],"engines":[{"x":-0.031,"y":0.461,"w":0.03},{"x":0.029,"y":0.461,"w":0.03}],"r12":true},"reb_coldstone":{"class":"medium","draw":0.22,"painted":true,"turrets":[{"x":-0.006,"y":-0.025},{"x":-0.354,"y":-0.143},{"x":0.354,"y":-0.143},{"x":-0.361,"y":0.24},{"x":0.361,"y":0.24}],"muzzles":[{"x":0.0,"y":-0.477},{"x":-0.23,"y":-0.176},{"x":0.293,"y":-0.176}],"engines":[{"x":-0.151,"y":0.391,"w":0.03},{"x":-0.101,"y":0.449,"w":0.03},{"x":-0.046,"y":0.387,"w":0.03},{"x":-0.002,"y":0.461,"w":0.034},{"x":0.097,"y":0.449,"w":0.03}],"r12":true},"reb_sunwarden":{"class":"capital","draw":0.16,"painted":true,"turrets":[{"x":-0.104,"y":-0.275},{"x":0.104,"y":-0.275},{"x":-0.049,"y":-0.041},{"x":0.049,"y":-0.041},{"x":-0.287,"y":-0.018},{"x":0.287,"y":-0.018},{"x":-0.049,"y":0.236},{"x":0.049,"y":0.236}],"muzzles":[{"x":0.0,"y":-0.477},{"x":-0.176,"y":-0.215},{"x":0.176,"y":-0.215}],"engines":[{"x":-0.084,"y":0.461,"w":0.03},{"x":-0.066,"y":0.402,"w":0.09},{"x":-0.029,"y":0.461,"w":0.03},{"x":-0.015,"y":0.398,"w":0.043},{"x":0.026,"y":0.461,"w":0.03},{"x":0.069,"y":0.461,"w":0.03}],"r12":true},"titan_reb":{"class":"capital","draw":0.07,"painted":true,"turrets":[],"muzzles":[{"x":0.002,"y":-0.469}],"engines":[{"x":-0.021,"y":0.414,"w":0.03}],"r12":true,"hp":[{"x":-0.021,"y":-0.361},{"x":0.021,"y":-0.361},{"x":-0.248,"y":-0.275},{"x":0.248,"y":-0.275},{"x":-0.021,"y":-0.006},{"x":0.021,"y":-0.006},{"x":-0.021,"y":0.248},{"x":0.021,"y":0.248}],"emitters":[{"x":0.0,"y":-0.416}],"bays":[{"x":-0.117,"y":-0.113},{"x":0.113,"y":-0.113},{"x":-0.273,"y":0.043},{"x":0.27,"y":0.043},{"x":-0.035,"y":0.199},{"x":0.031,"y":0.199}],"lights":[{"x":-0.199,"y":-0.004},{"x":-0.105,"y":-0.051},{"x":-0.258,"y":-0.277},{"x":-0.242,"y":-0.297},{"x":-0.16,"y":-0.227},{"x":-0.113,"y":-0.199},{"x":-0.066,"y":-0.316},{"x":-0.043,"y":-0.426},{"x":0.051,"y":-0.41},{"x":0.074,"y":-0.305},{"x":0.129,"y":-0.223},{"x":0.191,"y":-0.27},{"x":0.242,"y":-0.297},{"x":0.113,"y":-0.121},{"x":0.121,"y":-0.031},{"x":0.207,"y":0.016},{"x":0.254,"y":0.051},{"x":0.223,"y":0.07},{"x":0.066,"y":0.094},{"x":0.035,"y":0.203},{"x":0.02,"y":0.309},{"x":0.016,"y":0.383},{"x":-0.02,"y":0.371},{"x":-0.023,"y":0.297},{"x":-0.043,"y":0.188},{"x":-0.07,"y":0.078},{"x":-0.129,"y":0.039},{"x":-0.176,"y":0.031}]},"kes_worker":{"class":"small","draw":0.34,"painted":true,"turrets":[{"x":0.002,"y":0.014}],"muzzles":[{"x":-0.015,"y":-0.477}],"engines":[{"x":-0.001,"y":0.457,"w":0.034}],"r12":true,"bays":[{"x":-0.184,"y":-0.074},{"x":0.184,"y":-0.074},{"x":-0.133,"y":0.164},{"x":0.129,"y":0.164}]},"kes_soldier":{"class":"medium","draw":0.27,"painted":true,"turrets":[{"x":-0.002,"y":-0.189},{"x":-0.006,"y":-0.014},{"x":0.002,"y":0.174}],"muzzles":[{"x":0.0,"y":-0.473},{"x":-0.086,"y":-0.195},{"x":0.086,"y":-0.191}],"engines":[{"x":-0.045,"y":0.469,"w":0.043},{"x":0.043,"y":0.469,"w":0.039}],"r12":true,"bays":[{"x":-0.242,"y":-0.074},{"x":0.238,"y":-0.074},{"x":-0.074,"y":0.164},{"x":0.07,"y":0.164}]},"kes_warden":{"class":"medium","draw":0.22,"painted":true,"turrets":[{"x":-0.064,"y":-0.15},{"x":0.064,"y":-0.15},{"x":-0.111,"y":0.08},{"x":0.111,"y":0.08},{"x":-0.1,"y":0.318},{"x":0.1,"y":0.318}],"muzzles":[{"x":0.0,"y":-0.473},{"x":-0.184,"y":-0.223},{"x":0.188,"y":-0.172}],"engines":[{"x":-0.148,"y":0.457,"w":0.056},{"x":-0.001,"y":0.465,"w":0.064},{"x":0.142,"y":0.457,"w":0.052},{"x":0.164,"y":0.445,"w":0.03}],"r12":true,"bays":[{"x":-0.227,"y":-0.074},{"x":0.223,"y":-0.074},{"x":-0.363,"y":0.164},{"x":0.359,"y":0.164}]},"kes_queenguard":{"class":"capital","draw":0.16,"painted":true,"turrets":[{"x":-0.006,"y":-0.193},{"x":-0.006,"y":0.146},{"x":-0.049,"y":-0.021},{"x":0.049,"y":-0.021},{"x":-0.064,"y":0.072},{"x":0.064,"y":0.072},{"x":-0.174,"y":0.1},{"x":0.174,"y":0.1},{"x":-0.049,"y":0.318},{"x":0.049,"y":0.318}],"muzzles":[{"x":0.012,"y":-0.477},{"x":-0.094,"y":-0.215},{"x":0.094,"y":-0.215}],"engines":[{"x":-0.133,"y":0.465,"w":0.03},{"x":-0.094,"y":0.469,"w":0.03},{"x":-0.02,"y":0.469,"w":0.03},{"x":0.019,"y":0.469,"w":0.03},{"x":0.093,"y":0.469,"w":0.03},{"x":0.131,"y":0.465,"w":0.03}],"r12":true,"bays":[{"x":-0.18,"y":-0.074},{"x":0.176,"y":-0.074},{"x":-0.207,"y":0.164},{"x":0.203,"y":0.164}]},"titan_kes":{"class":"capital","draw":0.07,"painted":true,"turrets":[],"muzzles":[{"x":-0.018,"y":-0.465}],"engines":[{"x":-0.092,"y":0.426,"w":0.03},{"x":-0.072,"y":0.445,"w":0.03},{"x":-0.038,"y":0.457,"w":0.03},{"x":0.014,"y":0.426,"w":0.03}],"r12":true,"hp":[{"x":-0.033,"y":-0.264},{"x":0.033,"y":-0.264},{"x":-0.271,"y":-0.061},{"x":0.271,"y":-0.061},{"x":-0.021,"y":0.025},{"x":0.021,"y":0.025},{"x":-0.209,"y":0.154},{"x":0.209,"y":0.154},{"x":-0.053,"y":0.314},{"x":0.053,"y":0.314}],"bays":[{"x":-0.223,"y":-0.129},{"x":0.277,"y":-0.129},{"x":-0.254,"y":-0.012},{"x":0.23,"y":-0.012},{"x":-0.258,"y":0.105},{"x":0.234,"y":0.105},{"x":-0.172,"y":0.223},{"x":0.125,"y":0.223}],"lights":[{"x":-0.254,"y":-0.004},{"x":-0.227,"y":-0.062},{"x":-0.199,"y":-0.098},{"x":-0.223,"y":-0.18},{"x":-0.195,"y":-0.238},{"x":-0.164,"y":-0.309},{"x":-0.094,"y":-0.375},{"x":-0.047,"y":-0.422},{"x":0.02,"y":-0.395},{"x":0.07,"y":-0.305},{"x":0.105,"y":-0.27},{"x":0.188,"y":-0.27},{"x":0.246,"y":-0.211},{"x":0.281,"y":-0.129},{"x":0.211,"y":-0.047},{"x":0.211,"y":0.031},{"x":0.234,"y":0.102},{"x":0.145,"y":0.113},{"x":0.125,"y":0.18},{"x":0.094,"y":0.289},{"x":0.047,"y":0.324},{"x":-0.012,"y":0.438},{"x":-0.098,"y":0.414},{"x":-0.148,"y":0.363},{"x":-0.188,"y":0.266},{"x":-0.207,"y":0.191},{"x":-0.242,"y":0.121},{"x":-0.211,"y":0.066}]},"ool_drifter":{"class":"small","draw":0.34,"painted":true,"turrets":[{"x":-0.104,"y":-0.295},{"x":0.104,"y":-0.295}],"muzzles":[{"x":0.0,"y":-0.477}],"engines":[{"x":-0.202,"y":0.457,"w":0.043},{"x":-0.117,"y":0.391,"w":0.03},{"x":-0.1,"y":0.469,"w":0.043},{"x":0.098,"y":0.465,"w":0.039},{"x":0.2,"y":0.457,"w":0.039}],"r12":true,"emitters":[{"x":-0.238,"y":-0.316}]},"ool_lantern":{"class":"medium","draw":0.27,"painted":true,"turrets":[{"x":-0.006,"y":-0.115},{"x":-0.08,"y":-0.287},{"x":0.08,"y":-0.287}],"muzzles":[{"x":0.002,"y":-0.477}],"engines":[{"x":-0.111,"y":0.469,"w":0.03},{"x":-0.086,"y":0.469,"w":0.03},{"x":-0.062,"y":0.473,"w":0.03},{"x":0.061,"y":0.469,"w":0.03},{"x":0.085,"y":0.469,"w":0.03},{"x":0.108,"y":0.469,"w":0.03}],"r12":true,"emitters":[{"x":-0.09,"y":-0.297}]},"ool_manowar":{"class":"medium","draw":0.22,"painted":true,"turrets":[{"x":-0.006,"y":-0.279},{"x":-0.006,"y":-0.1},{"x":-0.006,"y":0.084},{"x":-0.088,"y":-0.189},{"x":0.088,"y":-0.189}],"muzzles":[{"x":0.0,"y":-0.477}],"engines":[{"x":-0.001,"y":0.43,"w":0.03},{"x":0.0,"y":0.355,"w":0.03}],"r12":true,"emitters":[{"x":-0.051,"y":-0.41},{"x":-0.086,"y":-0.305},{"x":-0.168,"y":-0.18}]},"ool_siphon":{"class":"capital","draw":0.16,"painted":true,"turrets":[{"x":-0.053,"y":-0.303},{"x":0.053,"y":-0.303},{"x":-0.338,"y":-0.143},{"x":0.338,"y":-0.143},{"x":-0.049,"y":-0.021},{"x":0.049,"y":-0.021},{"x":-0.049,"y":0.264},{"x":0.049,"y":0.264}],"muzzles":[{"x":0.002,"y":-0.477},{"x":-0.23,"y":-0.215},{"x":0.23,"y":-0.215}],"engines":[{"x":-0.041,"y":0.457,"w":0.03},{"x":0.039,"y":0.465,"w":0.03}],"r12":true,"emitters":[{"x":-0.195,"y":-0.379},{"x":-0.305,"y":-0.258},{"x":-0.207,"y":-0.176}]},"titan_ool":{"class":"capital","draw":0.07,"painted":true,"turrets":[],"muzzles":[{"x":0.0,"y":-0.461}],"engines":[{"x":-0.117,"y":0.391,"w":0.03},{"x":-0.097,"y":0.336,"w":0.03},{"x":-0.057,"y":0.379,"w":0.03},{"x":0.051,"y":0.406,"w":0.03},{"x":0.115,"y":0.395,"w":0.03}],"r12":true,"hp":[{"x":-0.045,"y":-0.291},{"x":0.045,"y":-0.291},{"x":-0.26,"y":-0.139},{"x":0.26,"y":-0.139},{"x":-0.033,"y":-0.111},{"x":0.033,"y":-0.111},{"x":-0.092,"y":0.064},{"x":0.092,"y":0.064}],"emitters":[{"x":-0.16,"y":-0.379},{"x":-0.238,"y":-0.289},{"x":-0.039,"y":0.117}],"bays":[{"x":-0.25,"y":-0.109},{"x":0.246,"y":-0.109},{"x":-0.215,"y":0.043},{"x":0.211,"y":0.043},{"x":-0.176,"y":0.199},{"x":0.172,"y":0.199}],"lights":[{"x":-0.133,"y":-0.004},{"x":-0.16,"y":-0.055},{"x":-0.195,"y":-0.082},{"x":-0.27,"y":-0.156},{"x":-0.266,"y":-0.242},{"x":-0.223,"y":-0.328},{"x":-0.137,"y":-0.398},{"x":-0.051,"y":-0.43},{"x":0.035,"y":-0.43},{"x":0.121,"y":-0.406},{"x":0.203,"y":-0.344},{"x":0.254,"y":-0.258},{"x":0.258,"y":-0.172},{"x":0.145,"y":-0.062},{"x":0.16,"y":-0.059},{"x":0.09,"y":0.0},{"x":0.059,"y":0.02},{"x":0.078,"y":0.059},{"x":0.066,"y":0.059},{"x":0.012,"y":0.023},{"x":0.035,"y":0.133},{"x":0.027,"y":0.133},{"x":-0.047,"y":0.199},{"x":-0.039,"y":0.133},{"x":-0.016,"y":0.023},{"x":-0.098,"y":0.082},{"x":-0.078,"y":0.055},{"x":-0.062,"y":0.02}]},"rha_runner":{"class":"small","draw":0.34,"painted":true,"turrets":[{"x":-0.006,"y":0.123}],"muzzles":[{"x":0.0,"y":-0.473}],"engines":[{"x":-0.002,"y":0.465,"w":0.069}],"r12":true},"rha_stalker":{"class":"medium","draw":0.27,"painted":true,"turrets":[{"x":-0.006,"y":-0.154},{"x":-0.006,"y":0.01},{"x":0.049,"y":-0.072}],"muzzles":[{"x":0.0,"y":-0.469},{"x":-0.102,"y":-0.195},{"x":0.102,"y":-0.199}],"engines":[{"x":-0.037,"y":0.469,"w":0.034},{"x":0.033,"y":0.469,"w":0.034}],"r12":true},"rha_rendfang":{"class":"medium","draw":0.22,"painted":true,"turrets":[{"x":-0.064,"y":-0.064},{"x":0.064,"y":-0.064},{"x":-0.111,"y":0.318},{"x":0.111,"y":0.318}],"muzzles":[{"x":0.007,"y":-0.473},{"x":-0.238,"y":-0.18},{"x":0.23,"y":-0.172}],"engines":[{"x":-0.139,"y":0.434,"w":0.052},{"x":-0.002,"y":0.465,"w":0.052},{"x":0.137,"y":0.434,"w":0.056}],"r12":true},"rha_alpha":{"class":"capital","draw":0.16,"painted":true,"turrets":[{"x":-0.049,"y":-0.197},{"x":0.049,"y":-0.197},{"x":-0.049,"y":0.107},{"x":0.049,"y":0.107},{"x":-0.049,"y":0.279},{"x":0.049,"y":0.279},{"x":-0.217,"y":0.314},{"x":0.217,"y":0.314}],"muzzles":[{"x":-0.002,"y":-0.469},{"x":-0.102,"y":-0.207},{"x":0.102,"y":-0.211}],"engines":[{"x":-0.13,"y":0.422,"w":0.03},{"x":-0.066,"y":0.426,"w":0.03},{"x":-0.002,"y":0.422,"w":0.03},{"x":0.062,"y":0.426,"w":0.03},{"x":0.126,"y":0.422,"w":0.03}],"r12":true,"bays":[{"x":-0.117,"y":-0.145},{"x":0.109,"y":-0.145},{"x":-0.172,"y":0.047},{"x":0.164,"y":0.047},{"x":-0.254,"y":0.234},{"x":0.25,"y":0.234}]},"titan_rha":{"class":"capital","draw":0.07,"painted":true,"turrets":[],"muzzles":[{"x":0.0,"y":-0.469}],"engines":[{"x":-0.142,"y":0.449,"w":0.03},{"x":-0.111,"y":0.449,"w":0.03},{"x":-0.082,"y":0.449,"w":0.03},{"x":-0.055,"y":0.449,"w":0.03},{"x":-0.026,"y":0.449,"w":0.03},{"x":-0.001,"y":0.449,"w":0.03},{"x":0.023,"y":0.449,"w":0.03},{"x":0.053,"y":0.449,"w":0.03},{"x":0.081,"y":0.449,"w":0.03},{"x":0.109,"y":0.449,"w":0.03},{"x":0.14,"y":0.449,"w":0.03}],"r12":true,"hp":[{"x":-0.006,"y":-0.193},{"x":-0.006,"y":0.146},{"x":-0.021,"y":-0.361},{"x":0.021,"y":-0.361},{"x":-0.061,"y":-0.025},{"x":0.061,"y":-0.025},{"x":-0.205,"y":0.111},{"x":0.205,"y":0.111},{"x":-0.061,"y":0.314},{"x":0.061,"y":0.314}],"bays":[{"x":-0.203,"y":-0.145},{"x":0.199,"y":-0.145},{"x":-0.203,"y":0.043},{"x":0.195,"y":0.043},{"x":-0.215,"y":0.23},{"x":0.211,"y":0.23}],"lights":[{"x":-0.199,"y":-0.004},{"x":-0.199,"y":-0.078},{"x":-0.207,"y":-0.156},{"x":-0.176,"y":-0.234},{"x":-0.148,"y":-0.305},{"x":-0.078,"y":-0.367},{"x":-0.012,"y":-0.441},{"x":0.047,"y":-0.398},{"x":0.117,"y":-0.328},{"x":0.152,"y":-0.27},{"x":0.195,"y":-0.195},{"x":0.195,"y":-0.117},{"x":0.203,"y":-0.039},{"x":0.199,"y":0.039},{"x":0.203,"y":0.117},{"x":0.211,"y":0.195},{"x":0.188,"y":0.27},{"x":0.18,"y":0.348},{"x":0.16,"y":0.426},{"x":0.098,"y":0.445},{"x":0.02,"y":0.445},{"x":-0.059,"y":0.445},{"x":-0.137,"y":0.445},{"x":-0.164,"y":0.383},{"x":-0.195,"y":0.309},{"x":-0.199,"y":0.234},{"x":-0.199,"y":0.156},{"x":-0.207,"y":0.078}],"rails":[[{"x":-0.093,"y":-0.285},{"x":-0.113,"y":-0.098},{"x":-0.121,"y":0.09},{"x":-0.113,"y":0.324}],[{"x":0.093,"y":-0.285},{"x":0.113,"y":-0.098},{"x":0.121,"y":0.09},{"x":0.113,"y":0.324}]]},"tol_scuttler":{"class":"small","draw":0.34,"painted":true,"turrets":[{"x":-0.104,"y":-0.131},{"x":0.104,"y":-0.131}],"muzzles":[{"x":-0.002,"y":-0.477}],"engines":[{"x":-0.004,"y":0.465,"w":0.082},{"x":0.016,"y":0.453,"w":0.03}],"r12":true,"ring":[{"x":-0.168,"y":-0.457},{"x":0.16,"y":-0.457}]},"tol_pincer":{"class":"medium","draw":0.27,"painted":true,"turrets":[{"x":-0.006,"y":-0.158},{"x":-0.006,"y":-0.014},{"x":-0.002,"y":0.096},{"x":-0.061,"y":-0.088}],"muzzles":[{"x":-0.002,"y":-0.477}],"engines":[{"x":-0.076,"y":0.391,"w":0.03},{"x":-0.049,"y":0.469,"w":0.043},{"x":0.043,"y":0.469,"w":0.039}],"r12":true,"ring":[{"x":-0.138,"y":-0.457},{"x":0.137,"y":-0.457}]},"tol_hammershell":{"class":"medium","draw":0.22,"painted":true,"turrets":[{"x":-0.068,"y":-0.283},{"x":0.068,"y":-0.283},{"x":-0.24,"y":-0.01},{"x":0.24,"y":-0.01},{"x":-0.201,"y":0.311},{"x":0.201,"y":0.311}],"muzzles":[{"x":0.0,"y":-0.461},{"x":-0.234,"y":-0.207},{"x":0.234,"y":-0.207}],"engines":[{"x":-0.203,"y":0.441,"w":0.06},{"x":-0.09,"y":0.453,"w":0.056},{"x":0.09,"y":0.453,"w":0.056},{"x":0.202,"y":0.441,"w":0.056}],"r12":true,"ring":[{"x":-0.045,"y":-0.441},{"x":0.041,"y":-0.441}]},"tol_reefholder":{"class":"capital","draw":0.16,"painted":true,"turrets":[{"x":-0.338,"y":-0.354},{"x":0.338,"y":-0.354},{"x":-0.049,"y":-0.088},{"x":0.049,"y":-0.088},{"x":-0.24,"y":-0.037},{"x":0.24,"y":-0.037},{"x":-0.111,"y":0.111},{"x":0.111,"y":0.111},{"x":-0.068,"y":0.314},{"x":0.068,"y":0.314}],"muzzles":[{"x":0.0,"y":-0.477},{"x":-0.234,"y":-0.184},{"x":0.23,"y":-0.184}],"engines":[{"x":-0.155,"y":0.34,"w":0.03},{"x":-0.091,"y":0.414,"w":0.039},{"x":-0.001,"y":0.414,"w":0.039},{"x":0.087,"y":0.414,"w":0.039}],"r12":true,"ring":[{"x":-0.258,"y":-0.457},{"x":0.252,"y":-0.457}]},"titan_tol":{"class":"capital","draw":0.07,"painted":true,"turrets":[],"muzzles":[{"x":-0.005,"y":-0.461}],"engines":[{"x":-0.09,"y":0.315,"w":0.05},{"x":0.0,"y":0.325,"w":0.05},{"x":0.09,"y":0.315,"w":0.05}],"r12":true,"hp":[{"x":-0.252,"y":-0.354},{"x":0.252,"y":-0.354},{"x":-0.412,"y":-0.111},{"x":0.412,"y":-0.111},{"x":-0.021,"y":-0.104},{"x":0.021,"y":-0.104},{"x":-0.115,"y":0.096},{"x":0.115,"y":0.096},{"x":-0.416,"y":0.279},{"x":0.416,"y":0.279},{"x":-0.021,"y":0.291},{"x":0.021,"y":0.291}],"ring":[{"x":-0.164,"y":-0.441},{"x":0.16,"y":-0.441}],"bays":[{"x":-0.426,"y":-0.113},{"x":0.422,"y":-0.113},{"x":-0.43,"y":0.043},{"x":0.422,"y":0.043},{"x":-0.445,"y":0.195},{"x":0.441,"y":0.195}],"lights":[{"x":-0.391,"y":-0.004},{"x":-0.316,"y":-0.078},{"x":-0.363,"y":-0.148},{"x":-0.23,"y":-0.191},{"x":-0.16,"y":-0.199},{"x":-0.176,"y":-0.34},{"x":-0.129,"y":-0.355},{"x":-0.023,"y":-0.246},{"x":0.117,"y":-0.359},{"x":0.18,"y":-0.383},{"x":0.207,"y":-0.277},{"x":0.234,"y":-0.199},{"x":0.363,"y":-0.152},{"x":0.391,"y":-0.105},{"x":0.34,"y":-0.004},{"x":0.395,"y":0.055},{"x":0.301,"y":0.105},{"x":0.391,"y":0.195},{"x":0.223,"y":0.156},{"x":0.25,"y":0.242},{"x":0.316,"y":0.383},{"x":0.004,"y":0.324},{"x":-0.32,"y":0.383},{"x":-0.312,"y":0.301},{"x":-0.422,"y":0.301},{"x":-0.25,"y":0.125},{"x":-0.293,"y":0.102},{"x":-0.297,"y":0.047}]}};
const NOPOSE = Object.freeze({ dx: 0, dy: 0, h: 0, f: 1 });
// each people's signature light: the charge before it fires, and its effect
const SIGCOL = { sovereign: '255,215,140', ark: '255,214,120', sleeper: '255,236,190', hive: '255,190,90', bloom: '130,225,255', packmother: '255,120,70', shell: '255,170,90' };
// How much of a planet painting is the globe: a ringed giant's globe is far smaller than its picture.
function analyzeBody(im) {
  const N = 96, c = mkCanvas(N), g = c.getContext('2d'); let d;
  try { g.drawImage(im, 0, 0, N, N); d = g.getImageData(0, 0, N, N).data; } catch (e) { return { h: 0.97, ox: 0, oy: 0, ringed: false }; }
  // the globe is the tallest solid column; rings are wide but never tall
  let best = 0, bx = 0, by = 0, n = 0, wide = 0;
  for (let x = (N * 0.2) | 0; x < N * 0.8; x++) {
    let run = 0, top = 0;
    for (let y = 0; y <= N; y++) {
      if (y < N && d[(y * N + x) * 4 + 3] > 150) { if (!run) top = y; run++; continue; }
      if (run > best + 1) { best = run; bx = x; by = top + run / 2; n = 1; } else if (run >= best - 1 && run > 0) { bx += x; by += top + run / 2; n++; }
      run = 0;
    }
  }
  if (best < N * 0.25) return { h: 0.97, ox: 0, oy: 0, ringed: false };
  for (let x = 0; x < N; x++) if (d[((by / n | 0) * N + x) * 4 + 3] > 150) wide++;
  return { h: best / N, ox: bx / n / N - 0.5 + 0.5 / N, oy: by / n / N - 0.5, ringed: wide > best * 1.25 };
}

// ------------------------------------------------------------------ renderer
export class Renderer {
  static CROSSING_SECONDS = 30;      // how long the Rift crossing plays; the UI may hide the HUD for exactly this long
  constructor(canvas, assets) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.assets = assets;
    this.cam = { x: 0, y: 0, z: 0.5 };
    this.off = { x: 0, y: 0 }; this.off1 = { x: 0, y: 0 }; this.lead = { x: 0, y: 0 }; this.lz = Math.log(0.5); this.lz1 = this.lz;
    this.anchor = null; this.snap = true; this.lockW = 0; this.arriveT = 99; this.camV = { x: 0, y: 0 };
    this.parts = []; this.rings = []; this.beams = []; this.lights = []; this.streaks = []; this.ghosts = []; this.texts = [];
    this.trails = new WeakMap(); this.born = new WeakMap(); this.seenEnt = new WeakSet(); this.seenShot = new WeakSet();
    this.shieldFx = new WeakMap(); this.spin = new WeakMap();
    this.packs = new Map(); this.pack = null; this.starSys = -1; this.prev = null;
    this.planetCache = new Map(); this.shipCache = new Map(); this.bodyMeta = new Map(); this.tintCache = new Map(); this.rockImgs = []; this.rockLits = []; this.rockFlash = new Map();
    this.t = 0; this.tc = 0; this.flash = 0; this.warp = 0; this.warpAng = 0; this.shake = 0; this.docked = 0; this.slow = 1;
    this.card = null; this.userZoom = 1; this.death = null; this.fade = 0; this.cinema = false;
    this.safe = null; this.safeT = 0; this.selT = 0; this.selLast = null; this.labelA = new Map(); this.measure = new Map();
    this.shoot = null; this.shootT = 6; this.V = {}; this.stat = { engaged: false, selOn: false, selSafe: false, dist: 0 };
    this.chunks = [0, 1, 2].map(bakeChunk);
    // Mount points and turret/module geometry are art data and optional: art/hardpoints.json,
    // art/turrets.json and art/bays.json. Without them (or without sh.bays) nothing extra is drawn.
    this.hp = { ...HP12 }; this.turretInfo = {}; this.bayInfo = {}; this.shotOff = new WeakMap(); this.barrelN = 0;
    this.gone = new WeakSet(); this.paid = new WeakSet(); this.shown = new WeakSet(); this.evAt = new Map(); this.jumpT = 1.5; this.blind = false; this.battle = { w: 0, x: 0, y: 0, t: -9 }; this.cardDim = 0; this.cardSmall = 0;
    this.disp = new WeakMap(); this.ships = []; this.cardN = 0; this.thank = new WeakMap(); this.revolt = null; this.grapples = []; this.arcs = []; this.arcT = new WeakMap(); this.scorch = new WeakMap(); this.empT = new WeakMap(); this.emps = []; this.white = new Map(); this.notices = new Map(); this.cleared = new Map(); this.refugee = new WeakSet(); this.gate = null; this.wrecks = []; this.mv = new WeakMap(); this.comm = new WeakMap(); this.locks = []; this.beat = null; this.beatSlow = 0; this.letter = 0; this.podSeen = new WeakMap();
    const opt = (url, into) => { try { fetch(url, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).then(j => { if (j && typeof j === 'object') { this[into] = into === 'hp' ? { ...HP12, ...j } : j; this.shipCache.clear(); } }, () => {}); } catch (e) { /* no fetch */ } };
    this.bigInfo = {}; this.bigUsed = new Map(); this.bigMaps = new Map(); this.shadeC = new Map(); opt('art/bigstations.json', 'bigInfo'); opt('art/hardpoints.json', 'hp'); opt('art/turrets.json', 'turretInfo'); opt('art/bays.json', 'bayInfo');
    // round twelve: titans (approach, camera beat, signature effects, long deaths), dread, canisters
    this.tArr = new WeakMap(); this.tCam = null; this.tfx = []; this.sched = []; this.tWrecks = []; this.tMask = new Map(); this.titansOn = []; this.dreadW = 0; this.canSeen = new WeakMap(); this.tLaunched = new WeakSet(); this.tBayT = new WeakMap(); this.canGhosts = []; this.spillFrom = new WeakMap();
    this.mouse = null; this.panels = []; this.selBox = null; this.vig = null; this.beaten = null; this.fightW = 0;
    canvas.addEventListener('pointermove', (ev) => { const r = canvas.getBoundingClientRect(); this.mouse = { x: ev.clientX - r.left, y: ev.clientY - r.top, t: this.t }; });
    canvas.addEventListener('pointerleave', () => { this.mouse = null; });
    addEventListener('pointerdown', () => { this.skipCrossing(); });
    this.resize();
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.cv.clientWidth, h = this.cv.clientHeight;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.W = w; this.H = h; this.dpr = dpr; this.safe = null;
  }

  // ---------------------------------------------------------------- per-system dressing
  // Everything a system looks like beyond what the sim knows, from its seed: sky, nebula, twinkling
  // stars, far-off worlds, an asteroid belt, a comet. Baked once, kept for the last few systems.
  packFor(gal, sysId) {
    const key = gal.index * 1000 + sysId; let p = this.packs.get(key);
    if (p && p.sys === gal.systems[sysId]) { this.packs.delete(key); this.packs.set(key, p); return p; }
    const sys = gal.systems[sysId], rng = mulberry((sys.nebSeed ^ 0x51ed27) >>> 0), L = this.galLook(gal), self = this;
    const hue = L.pull ? hueLerp(sys.hue, L.hue, L.pull) : sys.hue, fog = !!sys.nebula;
    p = { key, sys, ready: false, readyT: 0, hue, look: L, fog, plate: null, bodies: [], nebA: mkCanvas(448), nebB: mkCanvas(320), dust: mkCanvas(256) };
    const prng = mulberry((sys.nebSeed ^ 0x2f6b1) >>> 0), todo = [];
    // Everything slow is a step of this job, run a few milliseconds a frame (see workPack): the far
    // plate first, then the clouds, the dust, and last the far-off worlds.
    p.job = (function* () {
      p.plate = self.bakePlate(sys, prng, hue, L, fog); yield;
      yield* nebulaRows(p.nebA, hue, sys.nebSeed, fog ? 3 : 4); yield* nebulaRows(p.nebB, hue + (L.pull ? 38 : 70), sys.nebSeed + 11, 3); yield* dustRows(p.dust, sys.nebSeed + 29);
      p.cloudsDone = true; yield;
      for (const b of todo) {
        const img = mkCanvas(b.giant ? 192 : 104); yield* planetRows(img, b.type, b.seed, b.back);
        const ig = img.getContext('2d'); ig.globalCompositeOperation = 'source-atop'; ig.fillStyle = `hsla(${hue + 10},45%,${b.giant ? 7 : 11}%,${b.giant ? 0.66 : 0.46})`; ig.fillRect(0, 0, img.width, img.height);
        b.img = img; b.t0 = self.t; p.bodies.push(b); yield;
      }
    })();
    // twinkling stars, sorted by colour so the fill style changes four times a frame, not two hundred
    p.stars = [];
    const cols = ['255,255,255', '207,228,255', '255,232,200', '255,208,208'];
    for (let i = 0; i < 190; i++) {
      const l = i < 90 ? 0 : i < 155 ? 1 : 2, b = 0.35 + rng() * 0.65;
      p.stars.push({ x: rng(), y: rng(), par: [0.1, 0.22, 0.46][l], s: (0.8 + rng() * 1.1) * (1 + l * 0.35), tw: rng() * TAU, sp: 0.5 + rng() * 2.2, c: (rng() * 4) | 0, b, big: b > 0.9 && rng() < 0.55 });
    }
    p.stars.sort((a, b) => a.c - b.c); p.starCols = cols.map(c => `rgb(${c})`);
    // far-off worlds: dim, hazed to the colour of the sky, almost still
    const nb = (rng() < 0.8 ? 1 : 0) + (rng() < 0.35 ? 1 : 0);
    for (let i = 0; i < nb; i++) {
      const giant = i === 0 && rng() < 0.4, type = giant ? (rng() < 0.7 ? 'gas' : 'ice') : BODY_TYPES[(rng() * BODY_TYPES.length) | 0];
      todo.push({ giant, type, seed: (rng() * 1e9) | 0, back: 0.35 + rng() * 0.5, fx: giant ? (rng() < 0.5 ? 0.06 + rng() * 0.1 : 0.84 + rng() * 0.1) : 0.12 + rng() * 0.76, fy: giant ? (rng() < 0.5 ? 0.1 + rng() * 0.12 : 0.8 + rng() * 0.12) : 0.14 + rng() * 0.7, r: giant ? 150 + rng() * 90 : 14 + rng() * 24, par: giant ? 0.05 : 0.03 + rng() * 0.03, a: giant ? 0.62 : 0.55 });
    }
    // asteroids: a belt between the worlds in most systems, and a loose field or two
    p.rocks = []; p.belt = null;
    const orbits = sys.planets.map(q => q.orbit);
    if (rng() < 0.72) {
      let best = 0, bd = -1;
      for (let i = 0; i < 8; i++) { const r = 1250 + rng() * 1900, d = Math.min(...orbits.map(o => Math.abs(o - r))); if (d > bd) { bd = d; best = r; } }
      const w = clamp(bd * 0.75, 150, 380), n = 150 + ((rng() * 120) | 0);
      p.belt = { r: best, w, spin: (rng() < 0.5 ? -1 : 1) * 0.0032 };
      for (let i = 0; i < n; i++) p.rocks.push({ belt: 1, a: rng() * TAU, r: best + (rng() + rng() + rng() - 1.5) / 1.5 * w, size: 6 + Math.pow(rng(), 2.6) * 34, v: (rng() * 6) | 0, par: 0.76 + rng() * 0.14, rot: (rng() - 0.5) * 1.1 });
    }
    for (let k = (rng() * 2.4) | 0; k > 0; k--) {
      const a = rng() * TAU, r = 900 + rng() * 2200, cx = Math.cos(a) * r, cy = Math.sin(a) * r, spread = 240 + rng() * 300;
      for (let i = 12 + ((rng() * 18) | 0); i > 0; i--) { const b = rng() * TAU, q = Math.sqrt(rng()) * spread; p.rocks.push({ belt: 0, x: cx + Math.cos(b) * q, y: cy + Math.sin(b) * q, size: 6 + Math.pow(rng(), 2.4) * 30, v: (rng() * 6) | 0, par: 0.76 + rng() * 0.14, rot: (rng() - 0.5) * 1.1 }); }
    }
    p.comet = rng() < 0.45 ? { x: (rng() - 0.5) * 9000, y: (rng() - 0.5) * 6000, a: rng() * TAU, v: 38 + rng() * 40 } : null;
    try { p.jps = jumpPoints({ gal, sysId }); }
    catch (e) { p.jps = sys.links.map(l => { const b = gal.systems[l], ang = Math.atan2(b.y - sys.y, b.x - sys.x); return { x: Math.cos(ang) * SYSTEM_RADIUS, y: Math.sin(ang) * SYSTEM_RADIUS, ang, to: l, name: b.name }; }); }
    // the paintings this system and its neighbours will want, asked for early so nothing pops in
    { const keys = (s) => [this.starKeys(s)[0], ...s.planets.map(q => this.planetKeys(q)[0])];      // this system's sun and worlds now; the neighbours' a little later, at low priority
      for (const k of keys(sys)) this.assets.want(k); this.assets.soon(sys.links.flatMap(l => keys(gal.systems[l]))); }
    for (const k of this.bigKeysOf(sys)) this.assets.want(k);      // the great stations only for this system (and, as packFor runs for it, the next on the route): they are big
    this.packs.set(key, p);
    for (const [k, old] of this.packs) { if (this.packs.size <= 6) break; if (old !== this.pack && !(this.death && this.death.view.pack === old)) this.packs.delete(k); }
    return p;
  }
  // A few milliseconds of baking. Nothing waits for it: a sky that is not finished is drawn with what
  // it has (stars at once, then the plate, the clouds fading in, the far worlds last), so entering a
  // system never costs a long frame, at any game speed.
  workPack(p, ms) {
    if (!p.job) return;
    const t0 = performance.now();
    do {
      const done = p.job.next().done;
      if (p.cloudsDone && !p.ready) { p.ready = true; p.readyT = this.t; p.patA = this.g.createPattern(p.nebA, 'repeat'); p.patB = this.g.createPattern(p.nebB, 'repeat'); p.patD = this.g.createPattern(p.dust, 'repeat'); }
      if (done) { p.job = null; break; }
    } while (ms === Infinity || performance.now() - t0 < ms);
  }
  // What a galaxy's traits do to its sky, so no two galaxies look alike: a hue the systems lean to,
  // how thick the clouds and the dust are, how many stars show through.
  galLook(gal) {
    if (gal.look) return gal.look;
    const ids = gal.traitIds || [], has = (k) => ids.includes(k), L = { hue: 0, pull: 0, neb: 1, stars: 1, dust: 1, band: 1, sat: 1, tint: null };
    if (has('war')) { L.hue = 8; L.pull = 0.84; L.dust = 1.25; L.tint = '255,90,60'; }
    if (has('plague')) { L.hue = 96; L.pull = 0.82; L.sat = 0.72; L.tint = '150,200,90'; }
    if (has('lawless')) { L.hue = 286; L.pull = 0.8; L.dust = 1.5; L.stars = 0.8; L.tint = '170,70,220'; }
    if (has('nebula')) { L.neb *= 1.3; L.stars *= 0.85; }
    if (has('sparse')) { L.neb *= 0.5; L.band = 1.7; L.stars *= 1.2; if (!L.pull) { L.hue = 224; L.pull = 0.8; L.sat = 0.8; } }
    Object.defineProperty(gal, 'look', { value: L, enumerable: false, configurable: true, writable: true });      // not part of any save
    return L;
  }
  // The far sky: a deep gradient and, in most systems, the band of the galaxy with its dark rift.
  bakePlate(sys, rng, hue = sys.hue, L = { band: 1, sat: 1 }, fog = false) {
    const w = 960, h = 600, c = mkCanvas(w, h), g = c.getContext('2d'), sat = 45 * L.sat;
    const bg = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.6);
    bg.addColorStop(0, `hsl(${hue},${sat}%,${fog ? 12 : 8}%)`); bg.addColorStop(0.6, `hsl(${hue + 20},${sat + 5}%,${fog ? 7 : 4.5}%)`); bg.addColorStop(1, fog ? `hsl(${hue + 30},40%,3%)` : '#010206');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const ang = rng() * Math.PI, strength = Math.min(1.5, (rng() < 0.2 ? 0.25 : 0.55 + rng() * 0.45) * L.band), cx = w * (0.3 + rng() * 0.4), cy = h * (0.3 + rng() * 0.4);
    const dx = Math.cos(ang), dy = Math.sin(ang), gauss = () => (rng() + rng() + rng() - 1.5) / 1.5;
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 90; i++) {
      const t = (rng() - 0.5) * 1500, o = gauss() * 70, x = cx + dx * t - dy * o, y = cy + dy * t + dx * o, r = 40 + rng() * 110;
      const col = hsl(hue + (rng() - 0.3) * 70, 0.5, 0.62), gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${(0.03 + rng() * 0.045) * strength})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 1500 * strength; i++) {
      const t = (rng() - 0.5) * 1500, o = gauss() * 85, x = cx + dx * t - dy * o, y = cy + dy * t + dx * o;
      g.fillStyle = `rgba(${['255,255,255', '215,230,255', '255,236,214'][(rng() * 3) | 0]},${0.1 + Math.pow(rng(), 2) * 0.4})`; g.fillRect(x, y, 1, 1);
    }
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 26; i++) {
      const t = (rng() - 0.5) * 1300, o = gauss() * 22, x = cx + dx * t - dy * o, y = cy + dy * t + dx * o, r = 26 + rng() * 60;
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(2,3,9,${0.34 * strength})`); gr.addColorStop(1, 'rgba(2,3,9,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // a far galaxy or two
    g.globalCompositeOperation = 'lighter';
    for (let i = (rng() * 2.6) | 0; i > 0; i--) {
      g.save(); g.translate(rng() * w, rng() * h); g.rotate(rng() * Math.PI); g.scale(1, 0.28 + rng() * 0.4);
      const r = 10 + rng() * 22, gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, 'rgba(255,240,225,0.5)'); gr.addColorStop(0.25, 'rgba(200,210,255,0.16)'); gr.addColorStop(1, 'rgba(160,180,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.restore();
    }
    return c;
  }

  // ---------------------------------------------------------------- sprites
  // A great station for this port, if it has one: the sim's `pl.big` (with `pl.diameter`); for a galaxy
  // where the sim placed none (an older build), any station port gets one of its government's by a
  // stable hash. Returns { key, info, R (world radius), rot (drawn rotation now), ready }.
  bigOf(p, sys) {
    const B = this.bigInfo; if (!B || !p) return null;
    let key = p.big && B[p.big] ? p.big : null;
    if (!key) {
      if (p.big || p.type !== 'station' || this.simBig) return null;
      const gov = sys && (sys.haven ? 'pir' : sys.gov) || 'none', memo = this.bigPick || (this.bigPick = new WeakMap()); let m = memo.get(p);
      if (!m || m.gov !== gov) { let ks = Object.keys(B).filter(k => k[0] !== '_' && B[k].owner === gov && !/relay|nest/.test(k)); if (!ks.length) ks = Object.keys(B).filter(k => k[0] !== '_' && B[k].owner === 'none' && !/relay|nest/.test(k)); m = { gov, key: ks.length ? ks[h32(p.seed | 0) % ks.length] : null }; memo.set(p, m); }
      key = m.key; if (!key) return null;
    }
    return this.bigFor(key, p.diameter, p.seed);
  }
  // the same for a landmark or a nest: a key and a diameter; free ones turn slowly as a whole (a ring station with its ring)
  bigFor(key, diameter, seed) {
    const info = this.bigInfo && this.bigInfo[key]; if (!info) return null;
    const R = (diameter || info.diameter || 900) / 2, free = info.rotation === 'free';
    this.bigUsed.set(key, this.t);
    return { key, info, R, rot: free ? this.t * 0.012 + ((seed | 0) % 628) / 100 : 0, ready: this.assets.want(key) === 'ok' };
  }
  // the radius a body is drawn at: a great station is far larger than the port's landing radius
  rad(p, sys) { const b = p && (p.big || p.type === 'station') ? this.bigOf(p, sys || this.V.sys) : null; return b && b.ready ? b.R : p.size; }
  // a point on a great station (sprite units) in the world
  bigPoint(p, b, q) { const c = Math.cos(b.rot), sn = Math.sin(b.rot), D = b.R * 2; return { x: p.x + (q.x * c - q.y * sn) * D, y: p.y + (q.x * sn + q.y * c) * D }; }
  // what a ship is, in words: the interface's own tag (R.tagOf, set by main.js) so the canvas and the panels agree; null without it
  tag(e) { if (!this.tagOf || !e) return null; try { const s = this.tagOf(e); return typeof s === 'string' && s ? s : null; } catch (err) { return null; } }
  // where a ship lies at dock j of a great station, in the world: on the dock point, nose in to the hull
  dockPose(p, b, j) { const q = b.info.docks[j], bm = this.bigMap(b.key), pt = this.bigPoint(p, b, q); return { x: pt.x, y: pt.y, ang: (bm ? bm.dockA[j] : Math.atan2(-q.y, -q.x)) + b.rot }; }
  // What the painting itself says, read once from a 96 px copy of its alpha: where the hull is (for
  // window glints), its outermost tips (running lights), and which way a ship at each dock lies (nose
  // in to the hull beside her, else in to the middle).
  bigMap(key) {
    let m = this.bigMaps.get(key); if (m) return m;
    const im = this.assets.img[key], info = this.bigInfo[key]; if (!im || !info) return null;
    const N = 96, c = mkCanvas(N), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, N, N);
    let d = null; try { d = g.getImageData(0, 0, N, N).data; } catch (e) { /* tainted: fall back to the middle */ }
    const A = new Uint8Array(N * N); if (d) for (let i = 0; i < N * N; i++) A[i] = d[i * 4 + 3];
    const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? 0 : A[y * N + x]), rn = mulberry(h32(key.split('').reduce((h, ch) => h * 31 + ch.charCodeAt(0), 7) | 0));
    const glints = []; for (let k = 0; k < 6000 && glints.length < 36; k++) { const x = (rn() * N) | 0, y = (rn() * N) | 0; if (at(x, y) > 235 && at(x + 2, y) > 200 && at(x - 2, y) > 200 && at(x, y + 2) > 200 && at(x, y - 2) > 200) glints.push({ x: (x + 0.5) / N - 0.5, y: (y + 0.5) / N - 0.5, s: rn() }); }
    const bins = new Array(12).fill(null);      // the far tip of the hull in each of twelve directions
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (at(x, y) < 200) continue; const u = (x + 0.5) / N - 0.5, v = (y + 0.5) / N - 0.5, r = Math.hypot(u, v), bi = Math.floor(mod(Math.atan2(v, u), TAU) / TAU * 12) % 12; if (!bins[bi] || r > bins[bi].r) bins[bi] = { x: u, y: v, r }; }
    const tips = bins.filter(q => q && q.r > 0.18);
    const dockA = (info.docks || []).map(q => { const cx = (q.x + 0.5) * N, cy = (q.y + 0.5) * N, R = N * 0.12; let sx = 0, sy = 0, tot = 0;
      for (let y = Math.max(0, (cy - R) | 0); y < Math.min(N, cy + R + 1); y++) for (let x = Math.max(0, (cx - R) | 0); x < Math.min(N, cx + R + 1); x++) { const dx = x + 0.5 - cx, dy = y + 0.5 - cy, dd = Math.hypot(dx, dy); if (dd < 1.5 || dd > R) continue; const w = at(x, y) / 255; sx += w * dx / dd; sy += w * dy / dd; tot += w; }
      return tot > 4 && Math.hypot(sx, sy) > tot * 0.22 ? Math.atan2(sy, sx) : Math.atan2(-q.y, -q.x); });
    m = { glints, tips, dockA }; this.bigMaps.set(key, m); return m;
  }
  // The painting with the sun on it: the side towards the star a touch warm, the far side in shadow,
  // baked into one canvas per station at the size drawn and redone only when the light has moved
  // 7.5 degrees across it (a free station turning) or the size changes.
  bigShaded(key, px, rel) {
    const base = this.assets.mip(key, px); if (!base) return null;
    const q = Math.round(mod(rel, TAU) / (TAU / 48)) % 48, id = base.width + ':' + q, c = this.shadeC.get(key);
    if (c && c.id === id) return c.cv;
    const cv = c && c.cv.width === base.width ? c.cv : mkCanvas(base.width, base.height), g = cv.getContext('2d'), W = cv.width, H = cv.height, a = q * TAU / 48, ux = Math.cos(a) * W / 2, uy = Math.sin(a) * H / 2;
    g.globalCompositeOperation = 'copy'; g.drawImage(base, 0, 0, W, H); g.globalCompositeOperation = 'source-atop';
    const gr = g.createLinearGradient(W / 2 + ux, H / 2 + uy, W / 2 - ux, H / 2 - uy); gr.addColorStop(0, 'rgba(255,238,205,0.13)'); gr.addColorStop(0.42, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(3,4,12,0.6)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
    this.shadeC.set(key, { id, cv }); return cv;
  }
  // every great station a system shows: its ports', its landmarks' and its nest's
  bigKeysOf(sys) {
    const out = []; if (!sys || !this.bigInfo) return out;
    for (const p of sys.planets || []) { const b = this.bigOf(p, sys); if (b) out.push(b.key); }
    for (const l of sys.landmarks || []) if (l.big && this.bigInfo[l.big]) out.push(l.big);
    if (sys.nest && this.bigInfo[sys.nest.big || 'bigstation_nest_0']) out.push(sys.nest.big || 'bigstation_nest_0');
    return out;
  }
  // 1.5-3 MB each and seven or eight decoded: only this system's and the next one's are kept
  bigEvict(S) {
    if ((this.evictT = (this.evictT || 0) + 1) % 90) return;
    const keep = new Set(this.bigKeysOf(S.gal.systems[S.sysId])), nx = S.ap && S.ap.route && S.ap.route[0]; if (nx != null) for (const k of this.bigKeysOf(S.gal.systems[nx])) keep.add(k);
    const A = this.assets;
    for (const k of Object.keys(A.img)) { if (!k.startsWith('bigstation') || keep.has(k) || this.t - (this.bigUsed.get(k) || 0) < 20) continue;
      delete A.img[k]; delete A.st[k]; for (const mk of Object.keys(A.mips)) if (mk.startsWith(k + '@')) delete A.mips[mk]; this.shadeC.delete(k); this.bigMaps.delete(k); }
  }
  planetKeys(p) {
    if (p.type === 'station') { const n = h32(p.seed) % 3; return n ? ['station_' + n, 'station'] : ['station']; }
    const n = h32(p.seed) % 3; return n ? [`planet_${p.type}_${n}`, `planet_${p.type}_0`] : [`planet_${p.type}_0`];
  }
  starKeys(sys) {
    // match the painting to the star's colour: 0 yellow-white, 1 blue-white, 2 red, 3 orange
    const n = parseInt(sys.star.slice(1), 16), r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
    const k = b > r ? 1 : gg < r * 0.66 ? 2 : gg < r * 0.8 ? 3 : 0;
    return k ? ['star_' + k, 'star_0'] : ['star_0'];
  }
  // {im, s}: what to draw for a world, and how big the picture is next to the globe's diameter
  planetImage(p) {
    const k = this.assets.pick(this.planetKeys(p));
    if (k) {
      let m = this.bodyMeta.get(k); if (!m) { m = analyzeBody(this.assets.img[k]); this.bodyMeta.set(k, m); }
      return { im: this.assets.img[k], key: k, s: (m.ringed ? 1 : 1.03) / m.h, ox: m.ringed ? m.ox : 0, oy: m.ringed ? m.oy : 0, ringed: m.ringed };
    }
    if (p.type === 'station') return null;
    const key = `${p.type}:${p.seed}`;
    if (!this.planetCache.has(key)) this.planetCache.set(key, bakePlanet(p.type, p.seed));
    return { im: this.planetCache.get(key), key: null, s: 1.12 * (360 / (360 - 12)), ox: 0, oy: 0, ringed: false };
  }
  // {im, key, meta}: the picture for a ship, with a shrunk copy chosen for the size it is drawn at
  shipSprite(type, team) {
    const key = 'ship_' + type, spr = this.assets.get(key);
    let e = this.shipCache.get(spr ? key : type + ':' + team);
    if (e) return e;
    if (spr) e = { src: spr, key, meta: analyzeShip(spr) };
    else {
      const c = mkCanvas(256), g = c.getContext('2d'); g.translate(128, 128); drawShipVector(g, type, 256 * 0.84, team, type.length * 31);
      e = { src: c, key: null, meta: analyzeShip(c) };
    }
    const hp = this.hp[type];
    if (hp && Array.isArray(hp.engines) && hp.engines.length) e.meta = { engines: hp.engines.map(n => ({ x: +n.x || 0, y: +n.y || 0, w: +n.w || clamp(0.22 / hp.engines.length, 0.05, 0.14) })), tips: e.meta.tips };
    this.shipCache.set(spr ? key : type + ':' + team, e); return e;
  }
  shipDark(e) {
    if (e.dark) return e.dark;
    const c = mkCanvas(192), g = c.getContext('2d'); g.drawImage(e.src, 0, 0, 192, 192);
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(6,8,14,0.6)'; g.fillRect(0, 0, 192, 192);
    return (e.dark = c);
  }
  rockImage(v) {
    const base = v % 3, key = this.assets.pick(['asteroid_' + base]), src = key ? this.assets.img[key] : null;
    const slot = this.rockImgs[v];
    if (slot && slot.src === src) return slot.c;
    const N = 80, c = mkCanvas(N), g = c.getContext('2d');
    if (v >= 3) { g.translate(N, 0); g.scale(-1, 1); }
    g.drawImage(src || bakeRock(base + 1), 0, 0, N, N);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(8,11,26,0.46)'; g.fillRect(0, 0, N, N);
    this.rockImgs[v] = { src, c }; return c;
  }

  // ---------------------------------------------------------------- what the sim did this frame
  consume(S, V, quiet, ownDeath) {
    let lastShield = null;
    for (const f of S.fx) {
      if (quiet) continue;
      switch (f.type) {
        case 'explode': if (f === ownDeath) break; if (f.titan) { this.titanDeath(S, f); break; } { const boss = f.target && f.target.boss; this.explosion(f.x, f.y, f.size, f.vx, f.vy, boss ? 1.6 : 1); if (boss) { this.beatSlow = 1.6; this.flash = Math.max(this.flash, 0.45); this.rings.push({ x: f.x, y: f.y, r: 10, v: 800, a: 1, c: '255,235,210', w: 6 }); } } break;
        case 'maneuver': this.maneuver(f.e, f.kind); break;
        case 'callout': if (f.e) this.comm.set(f.e, this.t); break;
        case 'morale': if (f.broke && f.e) { if (f.e === S.sel) this.say(f.x, f.y - 60, 'BREAKS OFF', '220,230,245', 1.8); for (let i = 0; i < 5; i++) this.puff(f.x, f.y, 14, '230,240,255', 0.7, (Math.random() - 0.5) * 120, (Math.random() - 0.5) * 120, 1.6); } break;
        case 'phase': { const b = f.boss; if (b && f.n > 1) { this.rings.push({ x: b.x, y: b.y, r: 20, v: 420, a: 0.9, c: '255,130,80', w: 4 }); this.lights.push({ x: b.x, y: b.y, r: 600, a: 0.8, k: 2 }); } break; }
        case 'shieldbreak': if (f.e) {
          // the shield goes like glass: the whole bubble lights, swells and bursts into shards
          { const L = (SHIPS[f.e.type] || NOSHIP).len; this.addPart({ k: 0, x: f.x, y: f.y, vx: f.e.vx || 0, vy: f.e.vy || 0, life: 0.42, max: 0.42, size: L * 0.5, im: shieldBubble(), add: true, drag: 0, grow: 0.9, alpha: 1.6 }); this.addPart({ k: 0, x: f.x, y: f.y, vx: f.e.vx || 0, vy: f.e.vy || 0, life: 0.16, max: 0.16, size: L * 0.55, im: glow('220,245,255'), add: true, drag: 0, grow: 0.5 });
            for (let i = 0; i < 16; i++) { const a = Math.random() * TAU, v = 90 + Math.random() * 240, life = 0.5 + Math.random() * 0.5; this.addPart({ k: 3, x: f.x + Math.cos(a) * L * 0.55, y: f.y + Math.sin(a) * L * 0.55, vx: (f.e.vx || 0) + Math.cos(a) * v, vy: (f.e.vy || 0) + Math.sin(a) * v, life, max: life, size: 5 + Math.random() * 7 + L * 0.03, rot: a + Math.PI / 2, vr: (Math.random() - 0.5) * 9, drag: 1.2 }); }
            this.lights.push({ x: f.x, y: f.y, r: L * 4, a: 0.7, k: 4 }); }
          for (let i = 0; i < 22; i++) { const a = Math.random() * TAU, v = 140 + Math.random() * 360; this.addPart({ k: 1, x: f.x + Math.cos(a) * 20, y: f.y + Math.sin(a) * 20, vx: (f.e.vx || 0) + Math.cos(a) * v, vy: (f.e.vy || 0) + Math.sin(a) * v, life: 0.35 + Math.random() * 0.5, max: 0.85, size: 2.4, rgb: '170,225,255', drag: 1.6 }); }
          this.rings.push({ x: f.x, y: f.y, r: (SHIPS[f.e.type] || NOSHIP).len * 0.9, v: 240, a: 0.9, c: '160,225,255', w: 2.5 }); this.puff(f.x, f.y, (SHIPS[f.e.type] || NOSHIP).len * 0.9, '150,215,255', 0.3, 0, 0, 0.8);
          this.shieldFx.delete(f.e); if (f.own || f.e === S.sel) this.say(f.x, f.y - 70, 'SHIELDS DOWN', f.own ? '255,130,110' : '160,225,255', 1.6);
        } break;
        case 'ion': if (f.e) { this.sparks(f.x, f.y, 24, '150,200,255', 300); this.rings.push({ x: f.x, y: f.y, r: 10, v: 300, a: 0.8, c: '150,190,255', w: 2 }); if (f.own || f.e === S.sel) this.say(f.x, f.y - 70, f.sys === 'engines' ? 'ENGINES OUT' : 'WEAPONS OUT', f.own ? '255,130,110' : '170,205,255', 2); } break;
        case 'lock': if (f.target && this.locks.length < 8 && !this.locks.some(k => k.e === f.target)) this.locks.push({ e: f.target, from: f.e, t0: this.t, T: Math.max(0.4, f.t || 1) / Math.max(1, S.speed || 1) }); break;
        case 'evaded': this.puff(f.x, f.y, 22, '255,240,220', 0.25, 0, 0, 1.2); this.sparks(f.x, f.y, 8, '255,220,180', 200); this.rings.push({ x: f.x, y: f.y, r: 4, v: 220, a: 0.5, c: '255,230,200', w: 1.5 }); if (f.e === S.ship) this.say(f.e.x, f.e.y - 60, 'EVADED', '200,235,255', 1.2); break;
        case 'ram': this.beatSlow = 1.3; this.shake = Math.max(this.shake, 14); this.lights.push({ x: f.x, y: f.y, r: 800, a: 1, k: 2 }); this.rings.push({ x: f.x, y: f.y, r: 10, v: 600, a: 0.9, c: '255,220,180', w: 5 }); this.sparks(f.x, f.y, 40, '255,210,150', 520); this.puff(f.x, f.y, 70, '255,245,225', 0.28, 0, 0, 1.6); this.puff(f.x, f.y, 110, '255,170,90', 0.6, 0, 0, 1.2); this.flash = Math.max(this.flash, 0.18); for (let i = 0; i < 5; i++) { const a = Math.random() * TAU, v = 60 + Math.random() * 160, life = 2 + Math.random() * 2; this.addPart({ k: 2, x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, size: 5 + Math.random() * 5, im: this.chunks[i % 3], rot: a, vr: (Math.random() - 0.5) * 6, drag: 0.3 }); } this.say(f.x, f.y - 80, 'RAMMED', '255,160,120', 1.8); break;
        case 'boarding': if (f.target) this.rings.push({ x: f.x, y: f.y, r: (SHIPS[f.target.type] || NOSHIP).len, v: -60, a: 0.7, c: '255,217,138', w: 2 }); break;
        case 'loot': this.say(f.x, f.y - 30, '+' + fmt(f.amount || 0), '255,217,138', 2.2); this.puff(f.x, f.y, 40, '255,225,150', 0.35, 0, 0, 1.6); this.rings.push({ x: f.x, y: f.y, r: 6, v: 200, a: 0.8, c: '255,225,150', w: 2 });
          for (let i = 0; i < 12; i++) { const a = Math.random() * TAU, v = 60 + Math.random() * 100; this.addPart({ k: 1, x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.8 + Math.random() * 0.5, max: 1.3, size: 2.2, rgb: '255,217,138', drag: 0.8, home: S.ship }); } break;
        case 'salvage': this.sparks(f.x, f.y, 10, '255,210,150', 120); break;
        case 'rescue': this.rings.push({ x: f.x, y: f.y, r: 12, v: 200, a: 0.8, c: '125,240,168', w: 2.5 }); this.say(f.x, f.y - 60, 'SURVIVORS ABOARD' + (f.amount ? '  +' + fmt(f.amount) : ''), '125,240,168', 2.4); break;
        case 'encounter': this.encounter(S, f); break;
        case 'emp': if (this.emps.length < 4) { this.emps.push({ x: f.x, y: f.y, R: f.r || 700, t0: this.t, hit: new WeakSet() }); this.lights.push({ x: f.x, y: f.y, r: (f.r || 700) * 1.2, a: 0.7, k: 3 }); this.puff(f.x, f.y, 60, '200,225,255', 0.25, 0, 0, 1.4); } break;
        case 'droneLaunch': if (f.e) { const e = f.e, n = Math.min(12, f.n || 6); for (let i = 0; i < n; i++) { const a = e.ang + Math.PI + (Math.random() - 0.5) * 1.2, v = 120 + Math.random() * 160; this.addPart({ k: 1, x: e.x, y: e.y, vx: e.vx + Math.cos(a) * v, vy: e.vy + Math.sin(a) * v, life: 0.5 + i * 0.05, max: 0.9, size: 2, rgb: ENGINE[teamKey(e)] || '200,220,255', drag: 1.2 }); } this.rings.push({ x: e.x, y: e.y, r: 10, v: 160, a: 0.5, c: '200,225,255', w: 1.5 }); } break;
        case 'notice': if (f.world != null) this.notices.set(f.world, { until: f.until, n: f.n, t0: this.t, pad: !!f.pad }); break;
        case 'noticeLifted': this.notices.delete(f.world); break;
        case 'noticeDay': { const pl = this.worldById(S, f.world); if (pl && pl.sys === S.sysId) this.rings.push({ x: pl.x, y: pl.y, r: pl.size * 1.1, v: 120, a: 0.9, c: '255,255,255', w: 1.5 }); break; }
        case 'cleared': this.notices.delete(f.world); this.cleared.set(f.world, this.t); break;
        case 'noticeBroken': { this.notices.delete(f.world); const pl = this.worldById(S, f.world), ow = S.ents.find(e => e.owner === true) || this.lastOwner; const x = ow ? ow.x : pl ? pl.x + pl.size * 1.6 : S.ship.x + 300, y = ow ? ow.y : pl ? pl.y : S.ship.y; this.wrecks.push({ x, y, type: ow ? ow.type : 'frigate', t0: this.t, ang: Math.random() * TAU, sys: S.sysId }); this.explosion(x, y, 160, 0, 0, 1.2); this.lights.push({ x, y, r: 900, a: 1, k: 2 }); break; }
        case 'gateArrivals': if (f.sys != null) this.gate = { sys: f.sys, gal: S.gal }; if (Array.isArray(f.ships)) for (const e of f.ships) if (e && typeof e === 'object') this.refugee.add(e); break;
        case 'grapple': if ((f.by || f.e) && f.target) this.grapples.push({ by: f.by || f.e, target: f.target, t0: this.t, T: Math.max(1, (f.t || 3) / Math.max(1, S.speed || 1)) }); break;
        case 'boarded': this.flash = Math.max(this.flash, 0.2); this.puff(f.x, f.y, 50, '255,240,210', 0.25, 0, 0, 1.2); this.sparks(f.x, f.y, 24, '255,210,150', 320); this.say(f.x, f.y - 70, 'BOARDED' + (f.amount ? '  −' + fmt(f.amount) : ''), '255,130,110', 2.4); this.grapples.length = 0; break;
        case 'packcall': { const L = f.lead || f; for (let i = 0; i < 3; i++) this.rings.push({ x: L.x, y: L.y, r: 30 + i * 70, v: 420, a: 0.8 - i * 0.2, c: '255,150,90', w: 2.5 }); this.lights.push({ x: L.x, y: L.y, r: 700, a: 0.5, k: 3 }); this.beat = { kind: 'ambush', t0: this.t }; break; }
        case 'swarm': if (f.e) { for (let i = 0; i < 3; i++) this.rings.push({ x: f.x, y: f.y, r: 20 + i * 60, v: 340, a: 0.9, c: '255,210,120', w: 2.5 }); this.lights.push({ x: f.x, y: f.y, r: 600, a: 0.6, k: 3 }); if (f.wave) this.say(f.x, f.y - 90, 'WAVE ' + f.wave, '255,210,120', 1.8); } break;
        case 'strip': { for (let i = 0; i < 3; i++) this.sparks(f.x + (Math.random() - 0.5) * 60, f.y + (Math.random() - 0.5) * 60, 8, '255,225,160', 220); const a = Math.random() * TAU, life = 3; this.addPart({ k: 2, x: f.x, y: f.y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life, max: life, size: 9, im: this.chunks[0], rot: a, vr: 2, drag: 0.3, cold: true }); if (f.target === S.ship || f.plate) this.say(f.x, f.y - 60, f.slot != null ? 'FITTING TORN OFF' : 'PLATING STRIPPED', '255,160,120', 2.2); break; }
        case 'shock': if (f.e && f.target) { const p0 = this.pointOf(f.e, 'emitters'); this.arcs.push({ x0: p0.x, y0: p0.y, e: f.target, t0: this.t + (f.chain || 0) * 0.08, T: 0.45 }); this.arcT.set(f.target, this.t); this.lights.push({ x: f.x, y: f.y, r: 300, a: 0.6, k: 5 }); } break;
        case 'betrayal': if (f.e) { this.rings.push({ x: f.x, y: f.y, r: 20, v: 260, a: 0.9, c: f.side === 'ours' ? '125,240,168' : '255,106,90', w: 3 }); this.say(f.x, f.y - 70, f.side === 'ours' ? 'TURNS HER GUNS ON HER OWN' : 'BETRAYED', f.side === 'ours' ? '125,240,168' : '255,106,90', 2.4); } break;
        case 'field': if (S.mode === 'space') this.say(S.ship.x, S.ship.y + 170, f.first ? 'ASTEROID FIELD · ROCK STOPS SHOTS' : 'ASTEROID FIELD', '214,196,168', f.first ? 5 : 3.2); break;
        case 'rockhit': { const rgb = f.color ? hex2rgb(f.color) : '255,255,255'; this.sparks(f.x, f.y, f.kind === 'beam' ? 2 : 4, rgb, 150); this.sparks(f.x, f.y, f.kind === 'beam' ? 1 : 3, '176,158,136', 70); if (f.kind !== 'beam') this.smoke(f.x, f.y, 16, 0.55, 0, 0, 0.3); this.rockFlash.set(f.rock, { t: this.t, x: f.x, y: f.y, rgb }); break; }
        case 'rockcover': if (f.e && !f.e.dead) this.say(f.e.x, f.e.y - (SHIPS[f.e.type] || NOSHIP).len - 40, 'TAKING COVER', f.own ? '150,220,255' : '255,170,120', 2.4); break;
        case 'minefield': this.say(f.x, f.y - 120, 'MINEFIELD', '255,90,70', 3.5); this.rings.push({ x: f.x, y: f.y, r: 320, v: -120, a: 0.7, c: '255,70,50', w: 2 }); break;
        case 'mineTrip': this.rings.push({ x: f.x, y: f.y, r: 90, v: -160, a: 1, c: '255,60,40', w: 2.5 }); break;
        case 'plateFitted': this.rings.push({ x: S.ship.x, y: S.ship.y, r: 20, v: 200, a: 0.8, c: '200,230,255', w: 2 }); this.say(S.ship.x, S.ship.y - 80, 'PLATING RESTORED', '200,230,255', 2.2); break;
        case 'revolt': this.revolt = new Set(f.systems || []); break;
        case 'homeLost': this.vig = { us: false, t0: this.t, T: 4, cold: true }; break;
        case 'thanks': if (f.e) { this.thank.set(f.e, this.t); this.comm.set(f.e, this.t); this.rings.push({ x: f.x, y: f.y, r: 20, v: 160, a: 0.7, c: '255,217,138', w: 2 }); } break;
        case 'stripe': this.stripeOn = !!f.on; break;
        case 'tow': if (f.own || f.target === S.ship) this.say(S.ship.x, S.ship.y - 90, 'UNDER TOW', '255,130,110', 3); break;
        case 'ownerHull': if (f.e) this.lastOwner = f.e; break;
        case 'swing': this.vig = { us: f.to === 'us', t0: this.t, T: 1.5 }; break;
        case 'fightEnd': if (f.result === 'won' && !this.death) this.beat = { kind: 'won', t0: this.t }; break;
        case 'secondwind': if (f.e) { const L = (SHIPS[f.e.type] || NOSHIP).len; this.addPart({ k: 0, x: f.x, y: f.y, vx: f.e.vx || 0, vy: f.e.vy || 0, life: 0.7, max: 0.7, size: L * 0.42, im: shieldBubble(), add: true, drag: 0, grow: 0.5, alpha: 1.5 }); this.rings.push({ x: f.x, y: f.y, r: L * 1.6, v: -L * 1.6, a: 0.9, c: '150,225,255', w: 3 }); this.lights.push({ x: f.x, y: f.y, r: L * 4, a: 0.7, k: 3 }); this.shieldFx.set(f.e, { t: this.t, ang: 0 }); } break;
        case 'beaten': this.strike(S, f); break;
        case 'bayblown': case 'bayLost': case 'baylost': case 'blown': case 'bayDestroyed': { const e = f.e || f.target || f.ship || S.ship, mz = f.slot != null ? this.muzzleOf(e, f.slot) : null, x = mz ? mz.x : f.x != null ? f.x : e.x, y = mz ? mz.y : f.y != null ? f.y : e.y;
          this.sparks(x, y, 22, '255,200,130', 320); this.puff(x, y, 34, '255,235,200', 0.22, e.vx, e.vy, 1.4); this.puff(x, y, 46, '255,140,60', 0.5, e.vx, e.vy, 1.2); this.smoke(x, y, 22, 1.6, e.vx * 0.6, e.vy * 0.6, 0.45); this.lights.push({ x, y, r: 380, a: 0.8, k: 4 });
          for (let i = 0; i < 4; i++) { const a = Math.random() * TAU, v = 70 + Math.random() * 150, life = 2 + Math.random() * 2; this.addPart({ k: 2, x, y, vx: e.vx + Math.cos(a) * v, vy: e.vy + Math.sin(a) * v, life, max: life, size: 4 + Math.random() * 4, im: this.chunks[i % 3], rot: a, vr: (Math.random() - 0.5) * 8, drag: 0.3 }); } break; }
        case 'control': if (f.sys === S.sysId) this.kicker((GOVS[f.gov] ? GOVS[f.gov].short : 'Raiders') + (f.taken ? ' hold this system' : ' driven out')); break;
        case 'hit': { const hx = f.hx != null ? f.hx : f.x, hy = f.hy != null ? f.hy : f.y; this.sparks(hx, hy, f.rear ? 11 : 5, f.rear ? '255,236,190' : '255,176,112', f.rear ? 260 : 160); this.lights.push({ x: hx, y: hy, r: f.rear ? 260 : 160, a: f.rear ? 0.6 : 0.35, k: 9 }); if (f.rear) this.puff(hx, hy, 18, '255,220,160', 0.2, 0, 0, 1.2); break; }
        case 'spark': this.sparks(f.x, f.y, 5, f.color ? hex2rgb(f.color) : '255,255,255'); if (lastShield) this.shieldHit(lastShield, f.x, f.y); break;
        case 'blast': if (f.mine) { this.shotEnd({ kind: 'mine', x: f.x, y: f.y, life: 0 }, { fx: [{ type: 'hit', x: f.x, y: f.y }] }); break; }
          if (f.pd) {      // flak takes a seeker: a small burst, the rocket breaking up
            this.puff(f.x, f.y, 18, '255,235,210', 0.16, 0, 0, 1.1); this.sparks(f.x, f.y, 10, '255,225,190', 260); this.smoke(f.x, f.y, 12, 0.9, 0, 0, 0.4);
            for (let i = 0; i < 3; i++) { const a = Math.random() * TAU, v = 80 + Math.random() * 140, life = 1 + Math.random(); this.addPart({ k: 2, x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, size: 3 + Math.random() * 2, im: this.chunks[i % 3], rot: a, vr: (Math.random() - 0.5) * 14, drag: 0.4 }); }
            if (f.owner && f.slot != null) { const mz = this.muzzleOf(f.owner, f.slot); if (mz) this.streaks.push({ x0: mz.x, y0: mz.y, e: { x: f.x, y: f.y }, t: 0.25, T: 0.42, w: 4, rgb: '255,220,240' }); }
            break; }
          this.sparks(f.x, f.y, 14, '255,176,96', 240); this.rings.push({ x: f.x, y: f.y, r: 4, v: 280, a: 0.7, c: '255,170,90', w: 2 }); this.lights.push({ x: f.x, y: f.y, r: 320, a: 0.6, k: 5 });
          this.puff(f.x, f.y, 26, '255,200,130', 0.25); if (lastShield) this.shieldHit(lastShield, f.x, f.y); break;
        case 'shield': lastShield = f.e; if (f.hx != null && (f.hx !== f.x || f.hy !== f.y)) { this.shieldHit(f.e, f.hx, f.hy); lastShield = null; continue; } if (!this.shieldFx.has(f.e) || this.t - this.shieldFx.get(f.e).t > 0.12) this.shieldFx.set(f.e, { t: this.t, ang: Math.random() * TAU }); continue;
        case 'beam': this.beams.push({ ...f, rgb: hex2rgb(f.color), t: f.big ? 0.75 : 0.1 }); { const te = this.shipAt(S, f.x2, f.y2); if (te) this.scorch.set(te, { t: this.t, a: Math.atan2(f.y1 - f.y2, f.x1 - f.x2) }); } if (lastShield && f.owner) this.shieldHit(lastShield, f.owner.x, f.owner.y); break;
        case 'jump': this.warpAng = f.ang; this.jumpT = Math.max(0.4, S.ap.timer || 1.5); this.blind = !!S.ap.blind; { const to = S.ap.route && S.ap.route[0]; if (to != null && S.gal.systems[to]) this.packFor(S.gal, to); } break;
        case 'arrive': if (S.mode === 'space') {
          this.flash = 1; this.warp = 1; this.warpAng = S.ship.ang; this.arriveT = 0; this.arrival(S.ship, true);
          if (S.policy === 'explorer') this.scan = { x: S.ship.x, y: S.ship.y, t: -0.9, T: 3.2, R: 3400, hit: new Set() };   // the survey sweep
        } break;
        case 'launch': { this.launchT = 0; const pk = this.lastPark; this.launchPl = pk && pk.big ? pk.pl : null; const d = this.disp.get(S.ship) || { a: S.ship.ang, dx: 0, dy: 0, tx: 0, ty: 0 }; this.disp.set(S.ship, d);
          // she lifts from her berth and turns out: the drawn ship starts where she was parked and is eased onto the sim's
          if (pk && Math.hypot(pk.x - S.ship.x, pk.y - S.ship.y) < 1500) { d.dx = pk.x - S.ship.x; d.dy = pk.y - S.ship.y; d.a = pk.ang; d.slow = this.t + 1.6; this.puff(pk.x, pk.y, 30, '255,225,170', 0.5, 0, 0, 1.6); this.rings.push({ x: pk.x, y: pk.y, r: 10, v: 200, a: 0.5, c: '255,230,180', w: 2 }); }
          else this.born.set(S.ship, { t: this.t, T: 0.7, grow: true }); break; }
        case 'purchase': this.bought(S, V, f); break;
        case 'upgrade': this.powerUp = { t: this.t, rgb: '255,235,150' }; this.rings.push({ x: f.x, y: f.y, r: 20, v: 500, a: 1, c: '255,235,150', w: 5 }); this.sparks(f.x, f.y, 40, '255,233,160', 400); break;
        case 'discover': if (this.card && this.card.small && !this.death) { this.card.small = false; this.card.T = 4.6; } this.kicker('Uncharted system · first survey'); break;
        case 'find': this.found(S, f); break;
        case 'cornered': { const c = f.why === 'ion' ? '150,200,255' : '230,70,160'; for (let i = 0; i < 3; i++) this.rings.push({ x: f.x, y: f.y, r: 420 - i * 110, v: -260, a: 0.8, c, w: 2.5 }); this.sparks(f.x, f.y, 20, c, 260); this.say(f.x, f.y - 90, 'DRIVE LOCKED', '255,130,110', 2); break; }
        case 'survey': { const pl = S.gal.systems[S.sysId].planets.find(q => q.id === f.planet); if (pl) { this.surveyFx = { pl, t0: this.t }; this.rings.push({ x: pl.x, y: pl.y, r: pl.size * 1.05, v: 140, a: 0.9, c: '127,227,255', w: 2 }); this.say(pl.x, pl.y - pl.size - 30, 'SURVEYED', '127,227,255', 2); } break; }
        case 'npcjump': if (f.dir === 'in' && f.e) this.arrival(f.e, false); break;
        case 'npclaunch': if (f.e) this.born.set(f.e, { t: this.t, T: 0.9, grow: true }); break;
        case 'mayday': for (let i = 0; i < 3; i++) this.rings.push({ x: f.x, y: f.y, r: 10 + i * 40, v: 190, a: 0.75 - i * 0.15, c: '255,196,106', w: 2 }); this.say(f.x, f.y - 70, 'MAYDAY', '255,196,106'); break;
        case 'disabled': this.sparks(f.x, f.y, 26, '150,210,255', 280); this.rings.push({ x: f.x, y: f.y, r: 8, v: 260, a: 0.7, c: '150,210,255', w: 2 }); if (f.target === S.sel || (f.target && f.target.hulk && Math.hypot(f.x - S.ship.x, f.y - S.ship.y) < 900)) this.say(f.x, f.y - 70, 'DISABLED', '255,196,106'); break;
        case 'plunder': { const worth = (f.value || 0) + (f.amount || 0), bits = [f.tons ? f.tons + ' t' : null, f.fitting && OUTFITS[f.fitting] ? OUTFITS[f.fitting].name : null, worth > 0 ? '+' + fmt(worth) : null].filter(Boolean); if (bits.length) this.say(f.x, f.y - 70, ('PLUNDERED  ' + bits.join('  ·  ')).toUpperCase(), '255,217,138', 2.6); }      // (value: what was taken; amount: the boarding bounty; nothing taken, no words)
          for (let i = 0; i < 18; i++) { const a = Math.random() * TAU, v = 60 + Math.random() * 120; this.addPart({ k: 1, x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.9 + Math.random() * 0.6, max: 1.5, size: 2.2, rgb: '255,217,138', drag: 0.8, home: S.ship }); } break;
        case 'capture': this.say(f.x, f.y - 70, 'PRIZE TAKEN' + (f.value ? '  ' + fmt(f.value) : ''), '125,240,168', 2.8); this.rings.push({ x: f.x, y: f.y, r: 20, v: 240, a: 0.9, c: '125,240,168', w: 3 }); this.sparks(f.x, f.y, 20, '125,240,168', 200); break;
        case 'siege': case 'tribute': { const pl = S.gal.systems[S.sysId].planets.find(q => q.id === f.planet); if (pl) { const c = f.type === 'siege' ? '255,106,90' : '255,217,138'; for (let i = 0; i < 2; i++) this.rings.push({ x: pl.x, y: pl.y, r: pl.size * (1.05 + i * 0.2), v: 160, a: 0.8, c, w: 3 }); if (f.type === 'tribute') this.sparks(pl.x, pl.y, 40, c, pl.size * 2.5); } break; }
        case 'death': if (this.death && this.death.t === 0 && !f.pod) this.death.pod = null; break;
        default: this.consume12(S, f);
      }
      lastShield = null;
    }
    S.fx.length = 0;
  }
  shotEnd(s, S) {
    const fam = famOf(s), mk = 1 + 0.25 * (mkOf(s) - 1), x = s.x, y = s.y, hit = s.life <= 0.02 && S.fx.some(f => (f.type === 'spark' || f.type === 'blast' || f.type === 'hit' || f.type === 'shield') && Math.abs((f.hx != null ? f.hx : f.x) - x) + Math.abs((f.hy != null ? f.hy : f.y) - y) < 140);
    if (fam === 'flak') {      // an airburst: a knot of dirty puffs and glints of shrapnel
      for (let i = 0; i < 3; i++) { const a = Math.random() * TAU, d = Math.random() * 16; this.puff(x + Math.cos(a) * d, y + Math.sin(a) * d, 9 + Math.random() * 6, '255,225,200', 0.16, 0, 0, 1.2); this.smoke(x + Math.cos(a) * d, y + Math.sin(a) * d, 8, 0.7, Math.cos(a) * 20, Math.sin(a) * 20, 0.35); }
      for (let i = 0; i < 5; i++) { const a = Math.random() * TAU, v = 200 + Math.random() * 260; this.addPart({ k: 1, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.16 + Math.random() * 0.16, max: 0.32, size: 1.5, rgb: '255,240,225', drag: 2 }); }
    } else if (!hit) return;
    else if (fam === 'heavy') { this.puff(x, y, 30 * mk, '255,225,150', 0.22, 0, 0, 1.3); this.rings.push({ x, y, r: 4, v: 190, a: 0.7, c: '255,225,150', w: 3 }); this.sparks(x, y, 8, '255,225,150', 240); this.shake = Math.max(this.shake, 2.5 * mk); }
    else if (fam === 'ion') { this.sparks(x, y, 10, '190,215,255', 260); this.puff(x, y, 20 * mk, '170,200,255', 0.2, 0, 0, 1); const e = this.shipAt(S, x, y); if (e) this.arcT.set(e, this.t); }
    else if (fam === 'plasma') {      // a splash: the globe bursts into droplets that fall away
      this.puff(x, y, 34 * mk, '170,255,120', 0.3, 0, 0, 1.2); this.puff(x, y, 18 * mk, '255,250,190', 0.16, 0, 0, 0.8);
      for (let i = 0; i < 9; i++) { const a = Math.random() * TAU, v = 60 + Math.random() * 170; this.addPart({ k: 0, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.4, max: 0.9, size: 5 + Math.random() * 5, im: glow(i % 2 ? '170,255,120' : '255,220,110'), add: true, drag: 1.6, grow: -0.5 }); }
    } else if (fam === 'nova') { this.rings.push({ x, y, r: 8, v: 620, a: 1, c: '255,246,200', w: 5 }); this.rings.push({ x, y, r: 8, v: 260, a: 0.7, c: '255,255,255', w: 2 }); this.addPart({ k: 0, x, y, vx: 0, vy: 0, life: 0.3, max: 0.3, size: 70 * mk, im: flare(), add: true, drag: 0, grow: 0.8 }); this.lights.push({ x, y, r: 900, a: 1.1, k: 3 }); this.flash = Math.max(this.flash, 0.12); this.shake = Math.max(this.shake, 6); this.sparks(x, y, 22, '255,246,200', 480); }
    else if (fam === 'mine') { for (let i = 0; i < 3; i++) this.rings.push({ x, y, r: 6, v: 520 - i * 150, a: 0.9, c: i ? '255,140,90' : '255,255,255', w: 4 - i }); this.explosion(x, y, 120, 0, 0, 1.2); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; this.addPart({ k: 1, x, y, vx: Math.cos(a) * 620, vy: Math.sin(a) * 620, life: 0.35, max: 0.35, size: 2.4, rgb: '255,200,150', drag: 1 }); } }
    else if (fam === 'torpedo') { this.explosion(x, y, 260, 0, 0, 1.6); this.rings.push({ x, y, r: 10, v: 900, a: 1, c: '255,240,220', w: 7 }); this.flash = Math.max(this.flash, 0.3); this.shake = Math.max(this.shake, 14); this.lights.push({ x, y, r: 1400, a: 1.2, k: 1.5 }); }
    else if (fam === 'missile') { this.puff(x, y, 60 * mk, '255,236,190', 0.2, 0, 0, 1.2); for (let i = 0; i < 9; i++) { const a = Math.random() * TAU, v = 30 + Math.random() * 120; this.addPart({ k: 0, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4 + Math.random() * 0.5, max: 0.9, size: (12 + Math.random() * 14) * mk, im: glow(['255,243,192', '255,170,80', '255,110,50'][i % 3]), add: true, drag: 2.2, grow: 1 }); } for (let i = 0; i < 4; i++) this.smoke(x, y, 16 * mk, 1.2, (Math.random() - 0.5) * 70, (Math.random() - 0.5) * 70, 0.4); this.shake = Math.max(this.shake, 4 * mk); }
  }
  worldById(S, id) { if (id == null) return null; for (const s of S.gal.systems) for (const p of s.planets) if (p.id === id || p.name === id) return p; return null; }
  shipAt(S, x, y) { let best = null, bd = 1e9; for (const e of [S.ship, ...S.ents]) { const d = Math.hypot(e.x - x, e.y - y); if (d < bd && d < (SHIPS[e.type] || NOSHIP).len * 0.7 + 40) { bd = d; best = e; } } return best; }
  // A change of intent, shown the way a pilot would see it: a kick of light astern for a boost,
  // puffs of gas down one side for a sidestep, a ripple of gun-flash along the beam for a broadside.
  maneuver(e, kind) {
    if (!e || e.dead || (e.ambush && !this.shown.has(e))) return;
    this.mv.set(e, { kind, t: this.t });
    const sh = SHIPS[e.type] || NOSHIP, L = sh.len, ca = Math.cos(e.ang), sa = Math.sin(e.ang);
    if ((kind === 'attack-run' || kind === 'blow-through' || kind === 'ram') && e.canBoost) {
      const bx = e.x - ca * L * 0.6, by = e.y - sa * L * 0.6, rgb = ENGINE[teamKey(e)] || ENGINE.trader;
      this.rings.push({ x: bx, y: by, r: L * 0.2, v: 110, a: 0.55, c: rgb, w: 2 }); this.puff(bx, by, L * 0.5, rgb, 0.3, e.vx - ca * 200, e.vy - sa * 200, 1.4);
    } else if (kind === 'slide' || kind === 'drift' || kind === 'flank-left' || kind === 'flank-right' || kind === 'evade' || kind === 'screen') {
      const side = kind === 'flank-left' ? -1 : kind === 'flank-right' ? 1 : Math.random() < 0.5 ? -1 : 1;
      for (let i = 0; i < 4; i++) { const f = (i / 3 - 0.5) * L * 0.9, x = e.x + ca * f - sa * side * L * 0.3, y = e.y + sa * f + ca * side * L * 0.3; this.puff(x, y, 7 + L * 0.03, '235,245,255', 0.32, e.vx - sa * side * 150, e.vy + ca * side * 150, 1.6); }
    } else if (kind === 'broadside') {
      for (const side of [-1, 1]) for (let i = 0; i < 5; i++) { const f = (i / 4 - 0.5) * L * 1.1, x = e.x + ca * f - sa * side * L * 0.46, y = e.y + sa * f + ca * side * L * 0.46; const d0 = i * 0.035; this.addPart({ k: 0, x, y, vx: e.vx - sa * side * 90, vy: e.vy + ca * side * 90, life: 0.55 + d0 * 2, max: 0.6 + d0 * 2, size: 13 + L * 0.055, im: glow('255,205,130'), add: true, drag: 1, grow: 1.0, alpha: 0.8 }); this.addPart({ k: 0, x, y, vx: e.vx, vy: e.vy, life: 0.22 + d0 * 2, max: 0.24 + d0 * 2, size: 7 + L * 0.03, im: glow('255,255,255'), add: true, drag: 0, grow: 0.5 });
        for (let k = 0; k < 3; k++) { const v = 260 + Math.random() * 300, j = (Math.random() - 0.5) * 0.5; this.addPart({ k: 1, x, y, vx: e.vx + (-sa * side * Math.cos(j) + ca * Math.sin(j)) * v, vy: e.vy + (ca * side * Math.cos(j) + sa * Math.sin(j)) * v, life: 0.22 + Math.random() * 0.2, max: 0.42, size: 1.8, rgb: '255,230,180', drag: 1.5 }); } }
      this.lights.push({ x: e.x, y: e.y, r: L * 3, a: 0.5, k: 5 });
    }
  }
  // An encounter with a shape gets a card and a beat of camera: an ambush snaps wide to show who was
  // waiting, a duel is letterboxed, the cavalry is framed as it arrives.
  encounter(S, f) {
    const names = { ambush: ['Ambush', 'They were waiting'], convoyraid: ['Convoy under attack', 'Raid in progress'], duel: ['Duel', 'One against one'], runfight: ['Running fight', 'Pursuers astern'], havendefence: ['Haven defence', 'Pirates at the door'],
      laststand: ['Last stand', 'The patrol answers'], nemesis: ['Nemesis', 'An old enemy returns'], hunter: ['Bounty hunter', 'A price on your head'], feint: ['A feint', 'It was never dead'] }, n = names[f.kind];
    if (f.kind === 'danger' && f.e && !this.death) { if (!(this.tCam && this.tCam.e === f.e && this.t - this.tCam.t0 < this.tCam.T)) this.tCam = { e: f.e, t0: this.t, T: f.e.titan ? 5 : 4, big: false }; return; }      // a ship that outclasses us: a beat to look at her
    if (!n || this.death) return;
    // the UI's banner names the encounter; the renderer gives it the camera beat (only a boss gets a card, with its pips)
    this.beat = { kind: f.kind === 'pack' ? 'ambush' : f.kind, t0: this.t, e: f.e || null, x: f.x, y: f.y };
    if (f.kind === 'friend' && f.e) {      // a favour returned: she arrives in gold and green
      this.arrival(f.e, true); for (let i = 0; i < 3; i++) this.rings.push({ x: f.x, y: f.y, r: 20 + i * 60, v: 380, a: 0.9 - i * 0.2, c: i % 2 ? '255,217,138' : '125,240,168', w: 3 }); this.lights.push({ x: f.x, y: f.y, r: 900, a: 0.9, k: 2 }); this.say(f.x, f.y - 90, 'A FRIEND RETURNS THE FAVOUR', '125,240,168', 3.2); this.vig = { us: true, t0: this.t, T: 2 }; }
    if (f.kind === 'ambush' || f.kind === 'feint') for (const e of S.ents) if (e.ambush && Math.hypot(e.x - S.ship.x, e.y - S.ship.y) < 2600 && !this.shown.has(e)) { this.shown.add(e); this.rings.push({ x: e.x, y: e.y, r: 20, v: 320, a: 0.7, c: '255,120,100', w: 2 }); }
  }
  // Beaten, not dead: the flagship strikes. Her lights go, the drive coughs, what she carried
  // spills towards whoever won it, and if the patrol is near a tow line comes across. The scene
  // is cold and quiet where the death scene is fire: nothing explodes.
  strike(S, f) {
    if (this.death) return;
    const sh = S.ship, L = (SHIPS[sh.type] || NOSHIP).len, by = f.by && typeof f.by === 'object' ? f.by : S.ents.find(e => hostile(e) && !e.dead) || null;
    const tug = f.towed ? S.ents.filter(e => e.law && !e.dead).sort((a, b) => Math.hypot(a.x - sh.x, a.y - sh.y) - Math.hypot(b.x - sh.x, b.y - sh.y))[0] || null : null;
    this.beaten = { t0: this.t, T: 7, by, tug, ship: sh };
    this.beat = { kind: 'beaten', t0: this.t }; this.vig = { us: false, t0: this.t, T: 3.5, cold: true };
    this.bakeCrate();
    const n = clamp(Math.round((f.cargo || 0) / 12) + 3, 3, 9);
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = 30 + Math.random() * 70, life = 5 + Math.random() * 2.5; this.addPart({ k: 2, x: sh.x + Math.cos(a) * L * 0.3, y: sh.y + Math.sin(a) * L * 0.3, vx: sh.vx + Math.cos(a) * v, vy: sh.vy + Math.sin(a) * v, life, max: life, size: 7 + Math.random() * 4, im: this.crate, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 2, drag: 0.3, home: by, cold: true }); }
    for (let i = 0; i < 6; i++) this.puff(sh.x, sh.y, L * 0.14, '235,240,250', 1.2, sh.vx + (Math.random() - 0.5) * 90, sh.vy + (Math.random() - 0.5) * 90, 2.4);
    this.rings.push({ x: sh.x, y: sh.y, r: L * 0.5, v: 120, a: 0.6, c: '220,230,245', w: 1.5 });
  }
  // Something bought for the flagship (fx purchase): a ring in the colour of its kind, sparks, a flash over the hull and
  // its name above her. Guns warm, shields blue, armour white, cargo gold, escorts green. A new hull has its own ('upgrade').
  bought(S, V, f) {
    const sh = S.ship; if (!sh || this.hudOff || SHIPS[f.id] && f.what !== 'escort') return;
    const o = DATA.OUTFITS[f.id], rf = f.what === 'refit' ? (DATA.REFITS || {})[f.id] : null, esc = f.what === 'escort';
    if (!o && !rf && !esc) return;
    const kind = esc ? 'escort' : rf ? 'other' : o.kind === 'turret' || o.kind === 'weapon' || o.bay === 'turret' || o.dmg ? 'gun' : o.kind === 'shield' || o.shield ? 'shield' : o.kind === 'armor' || o.hull ? 'armor' : o.cargo ? 'cargo' : 'other';
    const rgb = { gun: '255,170,90', shield: '120,200,255', armor: '230,236,248', cargo: '255,217,138', escort: '125,240,168', other: '200,175,255' }[kind];
    const name = esc ? 'Escort hired' : rf ? (rf.name || 'Refit') : f.what === 'baylevel' ? `${o.name} · level ${f.lvl}` : o.name;
    const pk = S.mode === 'docked' && V && V.dockedAt ? this.parkPose(V) : null, x = pk ? pk.x : sh.x, y = pk ? pk.y : sh.y, L = (SHIPS[sh.type] || NOSHIP).len;
    if (!Number.isFinite(x + y)) return;
    this.rings.push({ x, y, r: L * 0.35, v: 280, a: 0.9, c: rgb, w: 3 }, { x, y, r: L * 0.2, v: 170, a: 0.6, c: '255,255,255', w: 1.5 });
    this.sparks(x, y, 28, rgb, 280); this.lights.push({ x, y, r: L * 4, a: 0.5, k: 3 });
    this.powerUp = { t: this.t, rgb };
    const B = this.buyLabels || (this.buyLabels = []), base = '+ ' + String(name).toUpperCase(), same = B.find(b => b.base === base && b.t < 1.5);
    if (same) { same.n++; same.text = `${base} × ${same.n}`; same.t = Math.min(same.t, 0.3); } else { B.push({ base, text: base, n: 1, rgb, t: 0, T: 2.8 }); if (B.length > 4) B.shift(); }
  }
  // The names of things just bought, stacked over the flagship wherever she is drawn: at her berth or in space (drawShip keeps flagPos).
  drawBuys(g, dt) {
    const B = this.buyLabels; if (!B || !B.length) return; const fp = this.flagPos, on = fp && this.t - fp.t < 0.3;
    if (on) { g.save(); g.font = F_UI(15, 600); g.textAlign = 'center'; }
    let i = 0; for (let j = B.length - 1; j >= 0; j--) { const b = B[j]; b.t += dt; const k = b.t / b.T; if (k >= 1 || !on) continue;
      g.globalAlpha = k < 0.12 ? k / 0.12 : 1 - smooth(0.65, 1, k);
      const y = Math.max((this.safe ? this.safe.t : 0) + 20 + i * 22, fp.y - Math.max(24, fp.len * 0.5) - 30 - i * 22 - 16 * (1 - (1 - k) * (1 - k)));
      this.text(g, b.text, fp.x, y, `rgb(${b.rgb})`, 1.2); i++; }
    if (on) g.restore(); this.buyLabels = B.filter(b => b.t < b.T);
  }
  say(x, y, text, rgb, T = 2.2) {
    if (this.hudOff || this.texts.length >= 8) return;
    for (const o of this.texts) if (o.text === text && o.t < 1.2 && Math.abs(o.x - x) < 500 && Math.abs(o.y - y) < 400) return;      // never the same words twice at once
    let n = 0; for (const o of this.texts) if (Math.abs(o.x - x) < 300 && Math.abs(o.y - y) < 160 && o.t < 1.4) n++;
    y -= n * 26 / Math.max(0.1, this.cam.z);                                                             // do not stack words on words
    this.texts.push({ x, y, text, rgb, t: 0, T });
  }
  kicker(text) { if (this.card && !this.death) this.card.kicker = this.card.kicker ? this.card.kicker + '   ·   ' + text : text; }
  // The explorer's scan turned something up: put it in the world a little off the ship's course,
  // glinting, and say so on the card.
  found(S, f) {
    const sh = S.ship, a = sh.ang + (Math.random() < 0.5 ? 1 : -1) * (0.35 + Math.random() * 0.3), d = 650 + Math.random() * 350;
    (this.pack.finds || (this.pack.finds = [])).push({ x: sh.x + Math.cos(a) * d, y: sh.y + Math.sin(a) * d, ang: Math.random() * TAU, big: !!f.big, t0: this.t, seed: (Math.random() * 1e6) | 0 });
    if (this.pack.finds.length > 3) this.pack.finds.shift();
    this.kicker(f.big ? 'Artifact detected, adrift' : 'Derelict detected · salvage claimed');
  }
  shieldHit(e, fromX, fromY) { this.shieldFx.set(e, { t: this.t, ang: Math.atan2(fromY - e.y, fromX - e.x) }); }
  addPart(p) { if (this.parts.length < 1100) this.parts.push(p); }
  sparks(x, y, n, rgb, v = 160) {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = v * (0.3 + Math.random()); this.addPart({ k: 1, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.3 + Math.random() * 0.4, max: 0.7, size: 1.4 + Math.random() * 1.4, rgb, drag: 2.6 }); }
  }
  puff(x, y, size, rgb, life, vx = 0, vy = 0, grow = 1.4) { this.addPart({ k: 0, x, y, vx, vy, life, max: life, size, im: glow(rgb), add: true, drag: 1, grow }); }
  smoke(x, y, size, life, vx = 0, vy = 0, alpha = 0.4) { this.addPart({ k: 0, x, y, vx, vy, life, max: life, size, im: glow('44,38,40'), add: false, drag: 1.2, grow: 1.6, alpha }); }
  // A ship coming apart: a white core, a fireball, a shockwave, sparks, tumbling plates that glow
  // and cool, smoke, and a flash of light on everything nearby.
  explosion(x, y, size, vx = 0, vy = 0, big = 1) {
    const k = clamp(size / 90, 0.6, 4) * big, q = Math.sqrt(k), load = this.parts.length > 700 ? 0.5 : 1;
    this.lights.push({ x, y, r: 620 * q, a: 1, k: 2.4 });
    this.addPart({ k: 0, x, y, vx: vx * 0.3, vy: vy * 0.3, life: 0.28, max: 0.28, size: 46 * q, im: glow('255,255,255'), add: true, drag: 1, grow: 2.6 });
    for (let i = 0; i < 16 * k * load; i++) {
      const a = Math.random() * TAU, s = (30 + Math.random() * 230) * q;
      const rgb = ['255,243,192', '255,192,96', '255,122,48', '216,64,24'][(Math.random() * 4) | 0];
      this.addPart({ k: 0, x, y, vx: vx * 0.3 + Math.cos(a) * s, vy: vy * 0.3 + Math.sin(a) * s, life: 0.45 + Math.random() * 0.9, max: 1.35, size: (9 + Math.random() * 20) * q, im: glow(rgb), add: true, drag: 2.4, grow: 0.9 });
    }
    for (let i = 0; i < 7 * k * load; i++) { const a = Math.random() * TAU, s = 20 + Math.random() * 110; this.smoke(x, y, (14 + Math.random() * 18) * q, 1.2 + Math.random() * 1.6, vx * 0.2 + Math.cos(a) * s, vy * 0.2 + Math.sin(a) * s, 0.42); }
    for (let i = 0; i < 16 * k * load; i++) { const a = Math.random() * TAU, s = 160 + Math.random() * 520; this.addPart({ k: 1, x, y, vx: vx * 0.3 + Math.cos(a) * s, vy: vy * 0.3 + Math.sin(a) * s, life: 0.5 + Math.random() * 0.9, max: 1.4, size: 1.6 + Math.random() * 1.6, rgb: '255,217,160', drag: 1.3 }); }
    for (let i = 0; i < Math.min(14, 4 + 3 * k) * load; i++) {
      const a = Math.random() * TAU, s = (40 + Math.random() * 190) * q, life = 3.5 + Math.random() * 5;
      this.addPart({ k: 2, x, y, vx: vx * 0.5 + Math.cos(a) * s, vy: vy * 0.5 + Math.sin(a) * s, life, max: life, size: (5 + Math.random() * 9) * q, im: this.chunks[(Math.random() * 3) | 0], rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 7, drag: 0.25 });
    }
    this.rings.push({ x, y, r: 8, v: 430 * q, a: 0.9, c: '255,205,140', w: 5 });
    this.rings.push({ x, y, r: 6, v: 250 * q, a: 0.55, c: '255,255,255', w: 2 });
    this.shake = Math.max(this.shake, Math.min(14, 4 * k));
  }
  // a ship dropping out of hyperspace: a streak in from behind, a flash and a ring
  arrival(e, own) {
    const L = own ? 1700 : 900, ca = Math.cos(e.ang), sa = Math.sin(e.ang);
    this.streaks.push({ x0: e.x - ca * L, y0: e.y - sa * L, e, t: 0, T: own ? 0.7 : 0.55, w: (SHIPS[e.type] || NOSHIP).len * 0.3, rgb: '190,220,255' });
    this.rings.push({ x: e.x, y: e.y, r: 10, v: own ? 900 : 520, a: own ? 0.9 : 0.6, c: '170,210,255', w: own ? 4 : 2.5 });
    this.puff(e.x, e.y, own ? 150 : 90, '200,225,255', 0.4);
    this.lights.push({ x: e.x, y: e.y, r: 500, a: 0.7, k: 3 });
    this.born.set(e, { t: this.t, T: own ? 0.45 : 0.5, hyper: true });
  }
  // The frame-to-frame differences the sim does not announce.
  track(S, ff) {
    const g = S.gal, key = g.index * 1000 + S.sysId, p = this.prev;
    if (p && p.gal !== g) this.beginCrossing(S, p);
    const first = !this.prev || this.starSys < 0;
    let ownDeath = null;
    if (p && S.stats.deaths > p.deaths && !ff && !first && p.mode === 'space') ownDeath = this.beginDeath(S, p);
    const changed = key !== this.starSys || (this.pack && this.pack.sys !== g.systems[S.sysId]);
    if (changed) {
      this.pack = this.packFor(g, S.sysId); this.starSys = key;
      if (first) this.workPack(this.pack, Infinity);                  // behind the veil; every later system bakes as it is flown into
      if (!this.deathView()) this.enterSystem(S, !first && !ff);
    }
    const watching = !this.deathView();
    // every hull in the system, asked for as it arrives (on screen or not): a ship jumping in far off is painted by the time she is near
    this.assets.want('ship_' + S.ship.type); for (const e of S.ents) if (!e.drone) this.assets.want('ship_' + e.type);
    // what the sim says outright about ships leaving and being paid for; the comparison below is
    // only the fallback for anything it did not announce
    if (watching && !ff && !first) for (const f of S.fx) {
      if ((f.type === 'depart' || (f.type === 'npcjump' && f.dir === 'out')) && f.e) { if (!this.gone.has(f.e)) { this.gone.add(f.e); this.leave(f.e, f.type === 'depart' && f.kind === 'land'); } }
      else if ((f.type === 'plunder' || f.type === 'capture') && f.target) this.paid.add(f.target);
    }
    // ships that came and went (bountyNew: what the bounty office paid since the last frame; departed() floats it over our kill)
    this.bountyNew = p && p.bountyE != null ? Math.max(0, (S.stats.bountyEarned || 0) - p.bountyE) : 0;
    if (watching && !changed && !ff && p && p.ents !== undefined) {
      const sys = g.systems[S.sysId], now = new Set(S.ents), byPlanet = (e) => sys.planets.some(q => Math.hypot(q.x - e.x, q.y - e.y) < q.size * 1.3 + 60);
      let born = 0;
      for (const e of S.ents) if (!this.seenEnt.has(e)) {
        this.seenEnt.add(e);
        if (e.spawn != null) { if (!this.born.has(e)) this.born.set(e, { t: this.t, T: 0.4 }); continue; }      // npcjump / npclaunch fx carry the show
        if (++born > 4) continue; if (byPlanet(e)) this.born.set(e, { t: this.t, T: 0.9, grow: true }); else this.arrival(e, false);
      }
      let gone = 0;
      for (const e of p.ents) if (!now.has(e) && ++gone <= 6) this.departed(e, S, byPlanet(e));
    } else for (const e of S.ents) this.seenEnt.add(e);
    // shots that left a muzzle this frame
    let fresh = 0;
    for (const s of S.shots) if (!this.seenShot.has(s)) {
      this.seenShot.add(s); if (ff || !watching || ++fresh > 24) continue;
      const rgb = hex2rgb(s.color), o = s.owner, big = s.kind === 'missile' ? 1.6 : 1, mz = s.slot != null ? this.muzzleOf(o, s.slot, this.barrelN++) : null, fx0 = mz ? mz.x : s.x, fy0 = mz ? mz.y : s.y;
      if (mz) this.shotOff.set(s, { x: mz.x - s.x, y: mz.y - s.y, t: this.t });      // the sim fires from the spine; the eye wants the barrel
      const fam = famOf(s), mk = 1 + 0.25 * (mkOf(s) - 1), ovx = o ? o.vx : 0, ovy = o ? o.vy : 0;
      if (fam === 'missile' || fam === 'torpedo') { const a = s.ang != null ? s.ang : Math.atan2(s.vy, s.vx); for (let i = 0; i < (fam === 'torpedo' ? 9 : 5); i++) this.addPart({ k: 0, x: fx0, y: fy0, vx: ovx - Math.cos(a) * (40 + Math.random() * 90) + (Math.random() - 0.5) * 60, vy: ovy - Math.sin(a) * (40 + Math.random() * 90) + (Math.random() - 0.5) * 60, life: 0.7, max: 0.7, size: 9 * mk, im: glow('215,215,225'), add: false, drag: 1.5, grow: 1.8, alpha: 0.5 }); this.puff(fx0, fy0, 16 * mk, '255,190,120', 0.14, ovx, ovy, 0.8); }
      else if (fam === 'heavy') { this.rings.push({ x: fx0, y: fy0, r: 5, v: 150, a: 0.8, c: rgb, w: 2.5 * mk }); this.puff(fx0, fy0, 22 * mk, rgb, 0.12, ovx, ovy, 0.7); this.puff(fx0, fy0, 10 * mk, '255,255,255', 0.08, ovx, ovy, 0.4); }
      else if (fam === 'nova') { this.addPart({ k: 0, x: fx0, y: fy0, vx: ovx, vy: ovy, life: 0.26, max: 0.26, size: 60 * mk, im: flare(), add: true, drag: 0, grow: -0.8 }); this.puff(fx0, fy0, 46 * mk, '255,246,200', 0.2, ovx, ovy, 0.5); this.rings.push({ x: fx0, y: fy0, r: 60, v: -200, a: 0.8, c: '255,240,190', w: 2 }); this.lights.push({ x: fx0, y: fy0, r: 500, a: 0.8, k: 5 }); }
      else if (fam === 'ion') { this.puff(fx0, fy0, 16 * mk, '190,215,255', 0.1, ovx, ovy, 0.6); this.sparks(fx0, fy0, 3, '190,215,255', 120); }
      else if (fam === 'plasma') { this.puff(fx0, fy0, 24 * mk, '170,255,120', 0.14, ovx, ovy, 0.8); }
      else if (fam === 'flak') { this.puff(fx0, fy0, 9, rgb, 0.06, ovx, ovy, 0.4); }
      else { this.puff(fx0, fy0, 15 * big, rgb, 0.08, ovx, ovy, 0.6); this.puff(fx0, fy0, 7 * big, '255,255,255', 0.06, ovx, ovy, 0.4); }
    }
    // shots that ended this frame: what each family leaves where it stopped
    if (watching && !ff && p && p.shots && p.shots !== S.shots && !changed) { const live = new Set(S.shots); let n = 0; for (const q of p.shots) if (!live.has(q) && ++n <= 16) this.shotEnd(q, S); }
    if (S.sel !== this.selLast) { this.selLast = S.sel; this.selT = this.t; }
    this.consume(S, null, ff || first || !watching && !ownDeath, ownDeath);
    this.prev = { ents: S.ents, shots: S.shots, ship: S.ship, sys: g.systems[S.sysId], gal: g, pack: this.pack, mode: S.mode, deaths: S.stats.deaths, simT: S.t, bountyE: S.stats.bountyEarned || 0 };
  }
  departed(e, S, byPlanet) {
    const sh = SHIPS[e.type] || NOSHIP;
    if (this.gone.has(e) || e.captured) return;
    if (e.dead && !e.silent) {
      if (e.drone) { this.puff(e.x, e.y, 14, '255,220,170', 0.18, 0, 0, 1.4); this.sparks(e.x, e.y, 7, e.mine ? '150,230,255' : '255,150,110', 220); return; }      // a drone dies in a small pop
      if (!hostile(e) || this.hudOff || this.paid.has(e)) return;
      if (e.disabled) {
        // boarded and stripped: the gold comes home
        const m = S.log[0] && /plundered.*: (.+)\.$/.exec(S.log[0].text);
        this.texts.push({ x: e.x, y: e.y - sh.len * 0.7, text: 'PLUNDERED' + (m ? '  +' + m[1] : ''), rgb: '255,217,138', t: 0, T: 2.6 });
        for (let i = 0; i < 18; i++) { const a = Math.random() * TAU, s = 60 + Math.random() * 120; this.addPart({ k: 1, x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.9 + Math.random() * 0.6, max: 1.5, size: 2.2, rgb: '255,217,138', drag: 0.8, home: S.ship }); }
      } else if (e.bounty > 0 && this.bountyNew > 0 && this.ourKill(S, e)) { this.texts.push({ x: e.x, y: e.y - sh.len * 0.7, text: '+' + fmt(this.bountyNew), rgb: '255,217,138', t: 0, T: 2.2 }); this.bountyNew = 0; }      // only what the bounty office actually paid us this frame, and only for our kill
      return;
    }
    this.leave(e, byPlanet);
  }
  // the kill was ours: the last hit was the flagship's, an escort's, a convoy ship's or one of our drones' (the sim's isMine), or we did enough of the damage to share the bounty
  ourKill(S, e) { const o = e.lastHit; if (o && (o === S.ship || o.escort || o.convoy || o.mine === true)) return true; return (e.pdmg || 0) / Math.max(1, (e.hullMax || 0) + (e.shieldMax || 0)) >= ((DATA.ECON && DATA.ECON.assistMin) || 0.25); }
  // it left under its own power: down to a world, or out through hyperspace
  leave(e, byPlanet) {
    if (e.titan) return this.titanLeave(e);
    const sh = SHIPS[e.type] || NOSHIP, spr = this.shipSprite(e.type, teamKey(e));
    this.ghosts.push({ im: spr.src, x: e.x, y: e.y, ang: e.ang, vx: e.vx, vy: e.vy, len: sh.len, t: 0, T: byPlanet ? 0.8 : 0.5, land: byPlanet });
    if (!byPlanet) { this.puff(e.x, e.y, 80, '200,225,255', 0.35); this.rings.push({ x: e.x, y: e.y, r: 8, v: 420, a: 0.5, c: '170,210,255', w: 2 }); this.lights.push({ x: e.x, y: e.y, r: 400, a: 0.6, k: 4 }); }
  }
  sysCard(S) { const sys = S.gal.systems[S.sysId], gov = GOVS[sys.gov] || GOVS.none; const small = this.cardN++ > 0; return { title: sys.name, sub: gov.name, color: gov.color, t: 0, T: small ? 2.6 : 4.6, kicker: null, small }; }
  enterSystem(S, soft) {
    this.card = this.sysCard(S); this.scan = null;
    this.parts.length = 0; this.rings.length = 0; this.beams.length = 0; this.lights.length = 0; this.streaks.length = 0; this.ghosts.length = 0; this.texts.length = 0;
    this.snap = true; this.labelA.clear();
    if (!soft) { this.flash = 0; this.warp = 0; }
  }

  // ---------------------------------------------------------------- crossing the Rift
  // The sim swaps galaxies in one tick. The renderer covers the swap with the passage itself: the
  // ship drawn down a tunnel of light, the name of the galaxy it is bound for, a white-out, and
  // the new sky. Its length is Renderer.CROSSING_SECONDS; `crossingDone` turns true at the end.
  beginCrossing(S, p) {
    const T = Renderer.CROSSING_SECONDS, rng = mulberry((S.seed ^ (S.galIndex * 977)) >>> 0);
    const worlds = []; for (const pl of (p.sys ? p.sys.planets : [])) { if (pl.type === 'station' || worlds.length >= 3) continue; const pi = this.planetImage(pl); if (pi && pi.im) worlds.push({ im: pi.im, a: rng() * TAU, r: 0.5 + rng() * 0.4, s: 0.6 + rng() * 0.6 }); }
    const fleet = [S.ship.type, ...((S.fleet || []).map(r => r.type))].slice(0, 5);
    this.cross = { t: 0, T, type: S.ship.type, from: p.gal.name, to: S.gal.name, index: S.galIndex, seed: (rng() * 1e6) | 0, oldPlate: p.pack ? p.pack.plate : null, worlds, fleet, skies: [], skyHues: [rng() * 360, rng() * 360, rng() * 360], frame: 0,
      govs: Object.values(GOVS).map(gv => hex2rgb(gv.color)).slice(0, 5),
      traits: (S.gal.traitIds || []).filter(k => k !== 'settled').map(k => (DATA.TRAITS && DATA.TRAITS[k] ? DATA.TRAITS[k].name : k)), look: this.galLook(S.gal) };
    // the sky she is leaving, as one picture: its far plate with its clouds and stars laid in
    if (p.pack && p.pack.plate) { const o = mkCanvas(960, 600), q = o.getContext('2d'); q.drawImage(p.pack.plate, 0, 0, 960, 600); q.globalCompositeOperation = 'lighter'; if (p.pack.patA) { q.globalAlpha = 0.75; q.save(); q.scale(2, 2); q.fillStyle = p.pack.patA; q.fillRect(0, 0, 480, 300); q.restore(); } if (this.tiles) { q.globalAlpha = 1; q.fillStyle = this.tiles[1]; q.fillRect(0, 0, 960, 600); q.fillStyle = this.tiles[0]; q.fillRect(0, 0, 960, 600); } this.cross.oldPlate = o; }
    // what streams past in the passage: every hull she has flown up to this one, her escorts, the worlds of the system she left and a few more
    { const c = this.cross, ladder = DATA.PLAYER_SHIPS || [], at = ladder.indexOf(S.ship.type), ships = [...(at > 0 ? ladder.slice(Math.max(0, at - 4), at) : []), ...((S.fleet || []).map(r => r.type)), S.ship.type];
      const pk = Object.keys(this.assets.img).filter(k => k.startsWith('planet_')), wl = c.worlds.map(w => w.im); for (let i = 0; i < 4 && pk.length; i++) wl.push(this.assets.level(pk[(rng() * pk.length) | 0], 1));
      c.stream = []; const n = 13; for (let i = 0; i < n; i++) { const ship = i % 2 === 0 && ships.length, im = ship ? this.shipSprite(ships[(i >> 1) % ships.length], 'player').src : wl.length ? wl[(i >> 1) % wl.length] : null; if (im) c.stream.push({ im, ship: !!ship, an: rng() * TAU, t0: 5.1 + (i / n) * 4.9 + rng() * 0.3, dur: 2 + rng() * 0.9, size: ship ? 0.7 + rng() * 0.3 : 0.6 + rng() * 0.7 }); }
      c.oldHue = p.pack && p.pack.hue != null ? p.pack.hue : (p.sys ? p.sys.hue : 265); c.newHue = c.look.pull ? c.look.hue : S.gal.systems[S.sysId].hue; c.patOld = p.pack && p.pack.patA || null; c.patOld2 = p.pack && p.pack.patB || null; c.bays = (S.ship.bays || []).map(b => (b && b.id ? b.id : null)); }
    // The run, as the sim recorded it at the Gate (S.crossing): the flagship that stays in the throat, the hulls
    // flown in it played back newest first, the people met, what came through. Without a record (an old save) the
    // flagship is the ship of the frame before the crossing, which is the one that went up to the Gate.
    { const c = this.cross, rec = S.crossing && S.crossing.n === S.stats.galaxies ? S.crossing : null, ps = p.ship || {};
      c.flag = rec ? rec.flagship : (SHIPS[ps.type] ? ps.type : c.type); c.flagBays = rec ? rec.bays : (ps.bays || []).map(b => (b && b.id) || null);
      c.lines = rec ? sceneLines(rec) : []; c.rec = rec;
      const hulls = (rec ? rec.hulls : [c.flag]).slice().reverse(), faces = rec ? (rec.met || []).filter(m => m.face).slice(0, 6) : [], wl = c.stream.filter(s => !s.ship).map(s => s.im);
      const seq = []; hulls.forEach((k, i) => { seq.push({ ship: k }); if (faces[i]) seq.push({ face: faces[i] }); if (wl[i]) seq.push({ world: wl[i] }); }); for (let i = hulls.length; i < faces.length; i++) seq.push({ face: faces[i] });
      c.stream = seq.map((x, i) => { const t0 = 5.15 + (i / Math.max(1, seq.length)) * 4.9 + rng() * 0.15, an = rng() * TAU;
        if (x.ship) return { im: this.shipSprite(x.ship, 'player').src, ship: true, an, t0, dur: 2.1 + rng() * 0.6, size: 0.75 + 0.25 * (x.ship === c.flag) };
        if (x.face) return { im: this.faceImage(x.face.face), face: true, name: x.face.name, an, t0, dur: 2.3, size: 0.5 };
        return { im: x.world, ship: false, an, t0, dur: 2 + rng() * 0.9, size: 0.6 + rng() * 0.7 }; }).filter(s => s.im);
      c.kept = rec ? (rec.kept || []).map(k => ({ ...k, im: k.kind === 'ship' ? this.shipSprite(k.id, 'player').src : k.kind === 'turret' && DATA.OUTFITS[k.id] ? this.assets.get(DATA.OUTFITS[k.id].sprite) : null })) : [];
    }
    this.death = null; this.fade = 0; this.slow = 1; this.card = null;
  }
  // A portrait for the crossing's stream of faces (art/portraits; .webp, then .png).
  faceImage(key) {
    const m = this.faceIms || (this.faceIms = new Map()); if (m.has(key)) return m.get(key);
    const im = new Image(); im.onerror = () => { if (!im.dataset.png) { im.dataset.png = '1'; im.src = `art/portraits/${key}.png`; } }; im.src = `art/portraits/${key}.webp`; m.set(key, im); return im;
  }
  // another sky, glimpsed in passing: a far plate in a strange hue, its own clouds, a world of its own
  otherSky(hue, seed, fog) {
    const rng = mulberry(seed), c = this.bakePlate({ hue }, rng, hue, { band: 1.5, sat: 1.1 }, fog), q = c.getContext('2d'); q.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) { const x = rng() * 960, y = rng() * 600, r = 120 + rng() * 220, col = hsl(hue + (rng() - 0.5) * 80, 0.8, 0.55), gr = q.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${0.2 + rng() * 0.25})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = gr; q.fillRect(x - r, y - r, r * 2, r * 2); }
    if (this.tiles) { q.fillStyle = this.tiles[1]; q.fillRect(0, 0, 960, 600); }
    q.globalCompositeOperation = 'source-over';
    const keys = Object.keys(this.assets.img).filter(k => k.startsWith('planet_')), k = keys.length ? keys[(rng() * keys.length) | 0] : null;
    if (k) { const r = 70 + rng() * 90, x = 300 + rng() * 360, y = 200 + rng() * 200; q.save(); q.translate(x, y); q.rotate(rng() * TAU); q.drawImage(this.assets.level(k, 1) || this.assets.img[k], -r, -r, r * 2, r * 2); q.restore(); }
    return c;
  }
  get crossingDone() { return !this.cross; }
  // a click (after three seconds) takes the crossing straight to the far side
  skipCrossing() { const c = this.cross; if (c && c.t > 3 && c.t < c.T - 7.6) { c.t = c.T - 7.6; return true; } return false; }
  // The Rift, in five movements over Renderer.CROSSING_SECONDS:
  //   0-4     the approach: the old sky, and the Rift itself ahead, a wound of light ringed in the five powers' colours
  //   4-5     the threshold: it swallows the frame
  //   5-11    the passage: the galaxy left behind folds shut astern; other skies slide past like windows;
  //           and ahead the far side is made out of what the crosser carries: her own ships, the worlds
  //           she left, the five colours closing into a ring
  //   11-12.5 emergence through that ring into the new galaxy's light
  //   12-15   its name and its nature, over its real sky
  drawCrossing(g, S, dt) {
    const c = this.cross; if (!c) return;
    c.t += dt; c.frame++; const rt = c.t;
    if (rt >= c.T) { this.cross = null; this.cardN = 0; this.card = this.sysCard(S); return; }
    // The scene below was cut for 15 s; it now plays over 30 (CROSSING_SECONDS), on its own clock t:
    //   real 0-8    → 0-4    the approach, slowed: the flagship goes nose-in to the throat and holds it; the launch goes on alone
    //   real 8-9    → 4-5    the threshold
    //   real 9-22   → 5-11   the passage, slowed: the run played back, newest first; the flagship's drive goes behind us
    //   real 22-30  → 11-15  the far side, slowed: its name, its nature, Day 1
    const T = 15, t = rt < 8 ? rt * 0.5 : rt < 9 ? 4 + (rt - 8) : rt < 22 ? 5 + (rt - 9) * 6 / 13 : 11 + (rt - 22) * 0.5;
    if (c.frame > 2 && c.skies.length < 3 && c.frame % 3 === 0) { const h = c.skyHues[c.skies.length]; c.skies.push(this.otherSky(h, c.seed + c.skies.length * 31, c.skies.length === 1)); }
    const { W, H } = this, cx = W / 2, cy = H / 2, R = Math.hypot(W, H) / 2, M = Math.min(W, H), tint = c.look.tint || '170,120,255';
    const inn = smooth(0, 0.6, t), rvl = smooth(T - 3.9, T - 2.3, t), cover = t < T - 2.3 ? 1 : 0, pass = smooth(4.2, 5.2, t), far = smooth(8, 10.5, t), vx = vortex(), ry = rays();
    const holdT = t < 4.6, spr = this.shipSprite(holdT ? (c.flag || c.type) : c.type, 'player');   // the flagship to the throat; after it, the launch
    g.save(); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    // the journey's colour: the old galaxy's, up through white at the middle of the passage, down into the new one's
    const u = smooth(4.2, T - 4, t), hueNow = hueLerp(c.oldHue, c.newHue, u), mid = Math.sin(u * Math.PI), colA = hsl(hueNow, 0.8 - 0.5 * mid, 0.55 + 0.3 * mid), rgbA = `${colA[0] | 0},${colA[1] | 0},${colA[2] | 0}`;
    const pcx = cx + Math.sin(t * 0.83) * W * 0.035 * pass * (1 - far), pcy = cy + Math.cos(t * 0.61) * H * 0.03 * pass * (1 - far);      // the passage rolls under her
    const newPat = this.pack && this.pack.ready ? this.pack.patA : null;
    const clouds = (pat, time, alpha, n) => { if (!pat || alpha <= 0.01) return; for (let i = 0; i < n; i++) { const f = (time * 0.2 + i / n) % 1, sc = 1.6 * Math.pow(8, f); g.globalAlpha = alpha * Math.sin(f * Math.PI); this.fillPattern(g, pat, sc, (i * 137.3 + pcx - cx) / sc, (i * 71.9 + pcy - cy) / sc); } };
    // the new sky blooms outward from where she comes through: everything of the passage is cut away by a growing circle
    const rv = rvl * rvl * R * 1.2, hy = cy + H * 0.14;
    g.save(); if (rvl > 0) { g.beginPath(); g.rect(0, 0, W, H); g.arc(cx, hy, rv, 0, TAU); g.clip('evenodd'); }
    // ---- ground
    g.globalAlpha = cover * inn; g.fillStyle = `hsl(${hueNow},55%,${3 + 5 * mid}%)`; g.fillRect(0, 0, W, H);
    // ---- the approach: the old sky, bent round the aperture as round a lens
    if (t < 5.4) {
      const ap = smooth(0, 4, t), rr = M * lerp(0.08, 0.3, ap * ap) * (1 + pass * pass * 9), rx = cx, ryy = cy - H * 0.1 * (1 - pass), a = cover * inn * (1 - smooth(4.9, 5.4, t));
      if (c.oldPlate) {
        g.globalAlpha = a; g.drawImage(c.oldPlate, -60, -60 + t * 6, W + 120, H + 120);
        for (let k = 35; k >= 0; k--) { const rk = rr * (1.1 + k * 0.08), sc = 1 + 0.9 / (k * 0.19 + 1.1), rot = 0.017 * (36 - k) * ap; g.globalAlpha = a * 0.9; g.save(); g.beginPath(); g.ellipse(rx, ryy, rk * 0.9, rk, 0, 0, TAU); g.clip(); g.translate(rx, ryy); g.rotate(rot); g.scale(sc, sc); g.translate(-rx, -ryy); g.drawImage(c.oldPlate, -60, -60 + t * 6, W + 120, H + 120); g.restore(); }
      }
      g.globalCompositeOperation = 'lighter';
      // a great soft body of light round it, turning
      for (let i = 0; i < 7; i++) { const an = i / 7 * TAU + t * 0.22, d = rr * (1.25 + 0.2 * Math.sin(t * 0.9 + i * 2)), sz = rr * (1.5 + 0.5 * Math.sin(i * 3.1 + t * 0.5)); g.globalAlpha = a * 0.34; g.drawImage(glow(['150,110,255', '255,120,200', '120,170,255'][i % 3]), rx + Math.cos(an) * d * 0.9 - sz, ryy + Math.sin(an) * d - sz, sz * 2, sz * 2); }
      g.globalAlpha = a * 0.75; g.drawImage(glow('170,130,255'), rx - rr * 3.2, ryy - rr * 3.2, rr * 6.4, rr * 6.4);
      for (let i = 0; i < 2; i++) { g.save(); g.translate(rx, ryy); g.rotate(t * 0.1 * (i ? -1.3 : 1) + i); g.globalAlpha = a * 0.6; const sz = rr * (3 + i * 1.4); g.drawImage(ry, -sz, -sz, sz * 2, sz * 2); g.restore(); }
      // through it, the passage already moving
      g.save(); g.beginPath(); g.ellipse(rx, ryy, rr * 0.86, rr, 0, 0, TAU); g.clip();
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = a; g.fillStyle = '#06021a'; g.fillRect(rx - rr, ryy - rr, rr * 2, rr * 2);
      g.globalCompositeOperation = 'lighter'; clouds(c.patOld, t * 1.6, a * 0.9, 4); clouds(c.patOld2, t * 1.6 + 1.7, a * 0.7, 3);
      g.globalAlpha = a * 0.9; g.drawImage(glow('235,225,255'), rx - rr * 0.7, ryy - rr * 0.7, rr * 1.4, rr * 1.4);
      for (let i = 0; i < 3; i++) { const sz = rr * (1.15 - i * 0.25); g.save(); g.translate(rx, ryy); g.scale(0.86, 1); g.rotate(t * (0.7 + i * 0.5) * (i % 2 ? -1 : 1)); if (i % 2) g.scale(-1, 1); g.globalAlpha = a * (0.55 - i * 0.12); g.drawImage(vx, -sz, -sz, sz * 2, sz * 2); g.restore(); }
      g.restore();
      g.lineCap = 'round';
      c.govs.forEach((col, i) => { const a0 = i / 5 * TAU + t * 0.45; g.beginPath(); g.ellipse(rx, ryy, rr * 0.93, rr * 1.08, 0, a0, a0 + TAU / 5 * 0.72); g.strokeStyle = `rgba(${col},${a * 0.3})`; g.lineWidth = Math.max(8, rr * 0.16); g.stroke(); g.strokeStyle = `rgba(${col},${a})`; g.lineWidth = Math.max(2.5, rr * 0.05); g.stroke(); });
      g.strokeStyle = `rgba(245,240,255,${a * 0.9})`; g.lineWidth = 2; g.beginPath(); g.ellipse(rx, ryy, rr * 0.87, rr * 1.01, 0, 0, TAU); g.stroke(); g.strokeStyle = `rgba(200,180,255,${a * 0.25})`; g.lineWidth = Math.max(8, rr * 0.1); g.stroke();
      const lr = mulberry(c.seed + ((t * 14) | 0));
      for (let i = 0; i < 5; i++) { const a0 = lr() * TAU; let px = rx + Math.cos(a0) * rr * 0.88, py = ryy + Math.sin(a0) * rr; g.strokeStyle = `rgba(230,215,255,${a * 0.7 * lr()})`; g.lineWidth = 1.4; g.beginPath(); g.moveTo(px, py); for (let k = 0; k < 5; k++) { px += (lr() - 0.5) * rr * 0.5 + Math.cos(a0) * rr * 0.14; py += (lr() - 0.5) * rr * 0.5 + Math.sin(a0) * rr * 0.14; g.lineTo(px, py); } g.stroke(); }
      // dust drawn in towards it
      const dr = mulberry(c.seed + 5);
      for (let i = 0; i < 60; i++) { const an = dr() * TAU, f = 1 - ((dr() + t * (0.12 + dr() * 0.2)) % 1), d = rr * (1 + f * f * 5), sz = 1.5 + f * 3; g.globalAlpha = a * (1 - f) * 0.7; g.drawImage(glow('220,205,255'), rx + Math.cos(an + (1 - f) * 1.4) * d * 0.9 - sz, ryy + Math.sin(an + (1 - f) * 1.4) * d - sz, sz * 2, sz * 2); }
      g.globalCompositeOperation = 'source-over';
    }
    // ---- the passage
    if (pass > 0 && cover > 0) {
      const a = cover * pass;
      g.globalCompositeOperation = 'lighter';
      // volumes of cloud coming on and going by: the old galaxy's, then the new one's
      clouds(c.patOld, t, a * (1 - u) * 0.7, 4); clouds(c.patOld2, t + 2.3, a * (1 - u) * 0.45, 3); clouds(newPat || c.patOld2, t + 1.1, a * u * 0.75, 4);
      // light from ahead, in shafts
      g.globalAlpha = a * 0.4; g.drawImage(glow(rgbA), pcx - R * 1.15, pcy - R * 1.15, R * 2.3, R * 2.3);
      for (let i = 0; i < 2; i++) { g.save(); g.translate(pcx, pcy); g.rotate(t * 0.16 * (i ? -1 : 1.3) + i * 2); g.globalAlpha = a * (0.2 + 0.14 * mid); const sz = R * (1.5 + i * 0.7); g.drawImage(ry, -sz, -sz, sz * 2, sz * 2); g.restore(); }
      g.globalAlpha = a * (0.4 + 0.3 * mid); g.drawImage(glow('255,255,255'), pcx - R * 0.24, pcy - R * 0.24, R * 0.48, R * 0.48);
      // the walls, and everything streaming past
      for (let i = 0; i < 9; i++) { const f = ((i / 9 + t * 0.32) % 1), rr = f * f * R * 1.25 + 6; g.strokeStyle = `hsla(${hueNow + i * 9},${80 - 50 * mid}%,${72 + 14 * mid}%,${a * f * (1 - f) * 0.9})`; g.lineWidth = 1 + f * 7; g.beginPath(); g.ellipse(pcx, pcy, rr, rr * 0.92, t * 0.1, 0, TAU); g.stroke(); }
      const rng = mulberry(c.seed); g.lineCap = 'round';
      for (let i = 0; i < 230; i++) {
        const an = rng() * TAU, sp = 0.5 + rng() * 1.4, ph = rng(), hue = rng() < 0.2 ? 42 : hueNow + (rng() - 0.5) * 70, f = (ph + t * sp * 0.9) % 1, r0 = f * f * R * 1.15, len = 14 + f * 230, ca = Math.cos(an + t * 0.2), sa = Math.sin(an + t * 0.2);
        g.strokeStyle = `hsla(${hue},${90 - 55 * mid}%,${72 + f * 20}%,${a * f * 0.8})`; g.lineWidth = 0.8 + f * 2.6; g.beginPath(); g.moveTo(pcx + ca * r0, pcy + sa * r0); g.lineTo(pcx + ca * (r0 + len), pcy + sa * (r0 + len)); g.stroke();
      }
      const gA = glow(rgbA), gW = glow('255,255,255');
      for (let i = 0; i < 80; i++) { const an = rng() * TAU, sp = 0.3 + rng() * 0.8, f = (rng() + t * sp * 0.5) % 1, r0 = f * f * R * 1.2, sz = 2 + f * f * 30 * (0.4 + rng()); g.globalAlpha = a * f * (1 - f) * 2.2 * (0.3 + rng() * 0.5); g.drawImage(i % 3 ? gA : gW, pcx + Math.cos(an - t * 0.1) * r0 - sz, pcy + Math.sin(an - t * 0.1) * r0 - sz, sz * 2, sz * 2); }
      g.globalCompositeOperation = 'source-over';
      // the galaxy left behind: a bright disc folding shut and falling away
      if (c.oldPlate && t < 8) {
        const f = smooth(4.6, 7.8, t), sc = lerp(0.8, 0.03, f * f), fold = Math.cos(f * Math.PI * 2.5), ww = W * sc, hh = H * sc;
        g.save(); g.translate(pcx + Math.sin(f * 5) * W * 0.16 * (1 - f), pcy + H * 0.2 * (1 - f) * (1 - f) - H * 0.05); g.rotate(f * 2.2); g.scale(Math.max(0.04, Math.abs(fold)), 1); g.globalAlpha = a * (1 - smooth(0.75, 1, f)) * 0.95;
        g.beginPath(); g.ellipse(0, 0, ww / 2, hh / 2, 0, 0, TAU); g.save(); g.clip(); g.drawImage(c.oldPlate, -ww / 2, -hh / 2, ww, hh); g.restore();
        g.strokeStyle = 'rgba(245,238,255,0.95)'; g.lineWidth = 2; g.stroke(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rgbA},0.4)`; g.lineWidth = 12; g.stroke(); g.restore();
      }
      // other skies, sliding past like lit windows
      c.skies.forEach((sky, i) => {
        const f = (t - (5.6 + i * 1.25)) / 2.6; if (f <= 0 || f >= 1) return;
        const an = c.seed * 0.01 + i * 2.2, d = f * f * R * 0.95, rr = M * (0.03 + f * f * 0.3), x = pcx + Math.cos(an) * d, y = pcy + Math.sin(an) * d * 0.8, al = a * Math.sin(Math.min(1, f * 2.5) * Math.PI / 2) * (1 - smooth(0.8, 1, f));
        g.save(); g.globalAlpha = al; g.beginPath(); g.ellipse(x, y, rr, rr * 0.82, an, 0, TAU); g.clip(); g.drawImage(sky, x - rr * 1.7 - Math.cos(an) * rr * f, y - rr * 1.1, rr * 3.4, rr * 2.2); g.restore();
        g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = al; g.strokeStyle = 'rgba(240,232,255,0.95)'; g.lineWidth = 1.5 + f * 2.5; g.beginPath(); g.ellipse(x, y, rr, rr * 0.82, an, 0, TAU); g.stroke(); g.globalAlpha = al * 0.5; g.drawImage(glow(rgbA), x - rr * 1.7, y - rr * 1.7, rr * 3.4, rr * 3.4); g.restore();
      });
      // what she carries, streaming by: every ship she has flown, the worlds she knew
      for (const it of c.stream) {
        const f = (t - it.t0) / it.dur; if (f <= 0 || f >= 1) continue;
        const d = f * f * R * 1.02, sz = M * (0.015 + f * f * 0.24) * it.size, x = pcx + Math.cos(it.an) * d, y = pcy + Math.sin(it.an) * d * 0.85, al = a * Math.sin(Math.min(1, f * 3) * Math.PI / 2) * (1 - smooth(0.72, 1, f));
        g.save(); g.translate(x, y); g.rotate(it.ship ? it.an + Math.PI / 2 + Math.sin(t * 2 + it.an) * 0.1 : it.an);
        if (it.face) { if (!(it.im.complete && it.im.naturalWidth)) { g.restore(); continue; } g.rotate(-(it.an)); const fr = sz * 0.9; g.globalCompositeOperation = 'lighter'; g.globalAlpha = al * 0.5; g.drawImage(gA, -fr * 1.6, -fr * 1.6, fr * 3.2, fr * 3.2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = al * 0.85; g.save(); g.beginPath(); g.arc(0, 0, fr, 0, TAU); g.clip(); g.drawImage(it.im, -fr, -fr, fr * 2, fr * 2); g.restore(); g.strokeStyle = `rgba(240,232,255,${al * 0.8})`; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, fr, 0, TAU); g.stroke(); if (fr > 18) { g.globalAlpha = al * 0.9; g.font = F_UI(clamp(fr * 0.32, 11, 16), 600); g.fillStyle = '#efeaff'; g.textAlign = 'center'; g.fillText(it.name, 0, fr + clamp(fr * 0.4, 13, 20)); } }
        else if (it.ship) { g.globalAlpha = al * 0.5; g.drawImage(it.im, -sz, -sz, sz * 2, sz * 2); g.globalCompositeOperation = 'lighter'; g.globalAlpha = al * 0.55; g.drawImage(it.im, -sz, -sz, sz * 2, sz * 2); g.globalAlpha = al * 0.35; g.drawImage(gA, -sz * 1.3, -sz * 1.3, sz * 2.6, sz * 2.6); }
        else { g.globalCompositeOperation = 'lighter'; g.globalAlpha = al * 0.4; g.drawImage(gA, -sz * 1.6, -sz * 1.6, sz * 3.2, sz * 3.2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = al * 0.72; g.drawImage(it.im, -sz, -sz, sz * 2, sz * 2); }
        g.restore();
      }
      // ahead, the far side being made of it: her own ships in line, and the five colours closing into the way out
      if (far > 0) {
        const fa = a * far, ex = pcx, ey = pcy - H * 0.02, er = M * lerp(0.05, 0.17, far) * (1 + smooth(T - 4.2, T - 3.2, t) * 12);
        g.globalCompositeOperation = 'lighter';
        c.fleet.forEach((ty, i) => { const sp2 = this.shipSprite(ty, 'player'), l2 = er * 0.8, col = (i - (c.fleet.length - 1) / 2), x = ex + col * er * 0.62, y = ey + Math.abs(col) * er * 0.3 + Math.sin(t * 3 + i) * 3; g.globalAlpha = fa * 0.55 * (0.6 + 0.4 * Math.sin(t * 13 + i * 1.7)); g.drawImage(sp2.src, x - l2 / 2, y - l2 / 2, l2, l2); });
        c.govs.forEach((col, i) => { const a0 = i / 5 * TAU - t * 0.6, sweep = TAU / 5 * lerp(0.05, 1.02, far); g.beginPath(); g.arc(ex, ey, er * 1.5, a0, a0 + sweep); g.strokeStyle = `rgba(${col},${fa * 0.22})`; g.lineWidth = Math.max(22, er * 0.6); g.stroke(); g.strokeStyle = `rgba(${col},${fa * 0.5})`; g.lineWidth = Math.max(10, er * 0.26); g.stroke(); g.strokeStyle = `rgba(${col},${Math.min(1, fa * 1.8)})`; g.lineWidth = Math.max(3.5, er * 0.09); g.stroke(); });
        g.globalAlpha = fa; g.drawImage(glow(tint), ex - er * 1.7, ey - er * 1.7, er * 3.4, er * 3.4); g.globalAlpha = fa * 0.8; g.drawImage(gW, ex - er * 0.7, ey - er * 0.7, er * 1.4, er * 1.4);
        g.globalCompositeOperation = 'source-over';
      }
    }
    g.restore();
    if (rvl > 0 && rvl < 1) { g.save(); g.globalCompositeOperation = 'lighter'; g.beginPath(); g.arc(cx, hy, rv, 0, TAU); g.strokeStyle = `rgba(${tint},${0.35 * (1 - rvl)})`; g.lineWidth = 60; g.stroke(); g.strokeStyle = `rgba(255,255,255,${0.9 * (1 - rvl)})`; g.lineWidth = 5; g.stroke(); g.restore(); }
    // ---- the flagship, always whole and lit; on the far side she is held large for a beat before the game takes her back
    {
      const ap = holdT && c.flag !== c.type ? smooth(0.2, 3.4, t) * 0.8 : smooth(0.2, 4.3, t), hero = smooth(T - 4.3, T - 3.3, t), /* (in the hold the flagship stops short of the throat) */ out = smooth(T - 1.9, T - 0.7, t), len = M * (t < 4.6 ? lerp(0.24, 0.08, ap) : lerp(lerp(0.22, 0.15, far), 0.3, hero) * (1 - 0.45 * out)), y = t < 4.6 ? lerp(cy + H * 0.34, cy - H * 0.08, ap * ap) : lerp(cy + H * lerp(0.26, 0.2, far), hy, hero);
      const al = inn * (t < 4.6 ? 1 - smooth(4.2, 4.6, t) : smooth(4.9, 5.5, t)) * (1 - out), im = spr.key ? this.assets.mip(spr.key, len * 2 * this.dpr) : spr.src;
      if (al > 0.01) {
        g.save(); g.translate(cx + Math.sin(t * 1.7) * 5 + (pcx - cx) * 0.4, y + Math.sin(t * 2.3) * 3); g.rotate(Math.sin(t * 0.83) * 0.07 * pass * (1 - far)); g.globalAlpha = al;
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = al * 0.35; g.drawImage(glow(rgbA), -len * 0.9, -len * 0.9, len * 1.8, len * 1.8);
        for (const n of this.trailNozzles(spr.meta)) { const r = Math.max(6, n.w * len * 3); g.globalAlpha = al * 0.9; g.save(); g.translate(n.x * len, n.y * len); g.rotate(-Math.PI / 2); g.drawImage(flame('170,225,255'), -len * (1.1 + pass * 1.6), -r / 2, len * (1.1 + pass * 1.6) * 112 / 96, r); g.restore(); }
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = al; g.drawImage(im, -len / 2, -len / 2, len, len);
        if (holdT) this.drawBays(g, c.flag || c.type, c.flagBays || c.bays, len, { hull: -Math.PI / 2, alpha: al, parked: true }); else this.drawBays(g, c.type, c.bays, len, { hull: -Math.PI / 2, alpha: al, parked: true });
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = al * (0.12 + 0.2 * mid); g.drawImage(im, -len / 2, -len / 2, len, len); g.restore();
      }
      // the hold: her drive burns white holding the throat open, and the launch slips out ahead of her and on in
      if (holdT && c.flag && c.flag !== c.type) {
        const fx = cx + Math.sin(t * 1.7) * 5 + (pcx - cx) * 0.4, fy = y + Math.sin(t * 2.3) * 3, burn = smooth(1.4, 4.1, t), ga = inn * (1 - smooth(4.3, 4.7, t));
        g.save(); g.globalCompositeOperation = 'lighter';
        g.globalAlpha = ga * burn * 0.9; g.drawImage(glow('255,250,240'), fx - len * 0.5, fy + len * 0.2, len, len * 0.8);
        g.globalAlpha = ga * burn * 0.5; g.drawImage(glow('190,215,255'), fx - len * 1.1, fy - len * 0.3, len * 2.2, len * 2.2);
        const lt = smooth(2.7, 4.15, t), la = ga * smooth(2.55, 2.9, t) * (1 - smooth(4.05, 4.35, t));
        if (la > 0.01) { const ls = this.shipSprite(c.type, 'player'), lim = ls.key ? this.assets.mip(ls.key, len * this.dpr) : ls.src, rx = cx, ry0 = cy - H * 0.1 * (1 - pass), lx = lerp(fx, rx, lt * lt), lyy = lerp(fy - len * 0.42, ry0, lt * lt), lz = len * 0.34 * (1 - 0.55 * lt);
          g.globalAlpha = la * 0.6; g.drawImage(glow('170,225,255'), lx - lz * 0.6, lyy + lz * 0.1, lz * 1.2, lz * 1.4);
          g.globalCompositeOperation = 'source-over'; g.globalAlpha = la; if (lim) g.drawImage(lim, lx - lz / 2, lyy - lz / 2, lz, lz); }
        g.restore();
      }
    }
    // release: a ring of the new sky's light going out from where she came through
    { const f = (t - (T - 3.5)) / 2.2; if (f > 0 && f < 1) { g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${tint},${(1 - f) * 0.5})`; g.lineWidth = 3 + f * 30; g.beginPath(); g.arc(cx, cy, f * R * 1.1, 0, TAU); g.stroke(); g.restore(); } }
    // ---- threshold and emergence: light
    g.globalCompositeOperation = 'source-over';
    const fl1 = smooth(4.1, 4.7, t) * (1 - smooth(4.7, 5.6, t)), fl2 = smooth(T - 4.4, T - 3.9, t) * (1 - smooth(T - 3.9, T - 2.9, t)) * 0.7;
    if (fl1 > 0.01) { g.globalAlpha = fl1 * 0.9; g.fillStyle = '#ece4ff'; g.fillRect(0, 0, W, H); }
    if (fl2 > 0.01) { g.globalAlpha = fl2; g.fillStyle = `rgb(${tint.split(',').map(v => Math.round(lerp(+v, 255, 0.72))).join(',')})`; g.fillRect(0, 0, W, H); }
    // ---- words: where she is leaving, and where she has come
    const words = (text, sub, a, y) => {
      if (a <= 0.01) return; const size = clamp(H * 0.058, 22, 60), ls = size * 0.3; g.globalAlpha = a;
      g.font = F_NAME(size, 500); let s2 = text.toUpperCase(); if ('letterSpacing' in g) g.letterSpacing = ls + 'px'; else s2 = s2.split('').join('  ');
      const fit = Math.min(1, W * 0.86 / (g.measureText(s2).width || 1)); if (fit < 1) { g.font = F_NAME(size * fit, 500); if ('letterSpacing' in g) g.letterSpacing = ls * fit + 'px'; }
      g.shadowColor = `rgb(${tint})`; g.shadowBlur = 26; g.fillStyle = '#f6f2ff'; g.fillText(s2, cx + ls / 2, y); g.shadowBlur = 0;
      { let fs = clamp(size * 0.27, 10.5, 15), sp = 5; const su = sub.toUpperCase(); g.font = F_NAME(fs, 700); if ('letterSpacing' in g) g.letterSpacing = sp + 'px'; const sw2 = g.measureText(su).width; if (sw2 > W * 0.9) { const k = W * 0.9 / sw2; fs = Math.max(8, fs * k); sp *= k; g.font = F_NAME(fs, 700); if ('letterSpacing' in g) g.letterSpacing = sp + 'px'; } g.fillStyle = '#ffd98a'; g.fillText(su, cx + sp / 2, y - size * 1.05); }
      if ('letterSpacing' in g) g.letterSpacing = '0px';
    };
    words('The Far Gate', 'Leaving ' + c.from, smooth(0.7, 1.5, t) * (1 - smooth(3, 3.8, t)), H * 0.15);
    words(c.to, ['Galaxy ' + (c.index + 1), ...c.traits].join('  ·  '), smooth(T - 3.2, T - 2.4, t) * (1 - smooth(T - 0.8, T, t)), H * 0.2);
    if (t > 3 && t < 4.6 + 3 && !this.cinema) { g.globalAlpha = 0.35 * smooth(3, 3.6, t) * (1 - smooth(6.6, 7.6, t)); g.font = F_UI(12, 500); g.fillStyle = '#cfd8ee'; g.fillText('click to skip', cx, H - 22); }
    this.crossingRun(g, c, rt, { cx, cy, W, H, M, pcx, pcy, tint });
    g.restore();
  }
  // What the crossing scene lays over itself, on the real clock rt: Teller's lines; the run played back (the day and
  // the credits running down to Day 1 and the purse); the flagship's drive going, astern; what comes through.
  crossingRun(g, c, rt, v) {
    const { cx, W, H, M, pcx, pcy } = v, rec = c.rec, ease = x => x * x * (3 - 2 * x);
    // a soft dark band under words, so they read on the white frames (the threshold, the burnout, emergence)
    const scrim = (y, w, h, a) => { const gr = g.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0); gr.addColorStop(0, 'rgba(6,4,14,0)'); gr.addColorStop(0.2, 'rgba(6,4,14,0.55)'); gr.addColorStop(0.8, 'rgba(6,4,14,0.55)'); gr.addColorStop(1, 'rgba(6,4,14,0)');
      const o = g.globalAlpha, sb = g.shadowBlur; g.shadowBlur = 0; g.globalAlpha = a; g.fillStyle = gr; g.fillRect(cx - w / 2, y - h / 2, w, h); g.globalAlpha = o; g.shadowBlur = sb; };
    g.save(); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.globalCompositeOperation = 'source-over';
    // the flagship's drive goes: a white burst where the Reach left behind is folding shut
    { const f = (rt - 14) / 1.8; if (f > 0 && f < 1) { const r = M * (0.05 + f * 0.6), a = Math.sin(f * Math.PI); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * 0.9; g.drawImage(glow('255,248,235'), pcx - r, pcy - H * 0.05 - r, r * 2, r * 2); g.globalAlpha = a * 0.18; g.fillStyle = '#fff6ec'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; } }
    // the run, played back: the day and the purse running down
    if (rec) { const a = smooth(9.6, 10.6, rt) * (1 - smooth(20.4, 21.4, rt)); if (a > 0.01) {
      const f = ease(clamp((rt - 10.4) / 10, 0, 1)), size = clamp(H * 0.05, 20, 46);
      scrim(H * 0.13 - size * 0.05, Math.min(W, size * 12), size * 2.4, a * 0.8);
      g.globalAlpha = a; g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 14;
      if (rec.days) { const d = Math.max(1, Math.round(lerp(rec.days, 1, f))); g.font = F_NAME(size, 500); g.fillStyle = '#f6f2ff'; g.fillText(`Day ${d}`, cx, H * 0.13); }
      g.font = F_UI(clamp(size * 0.5, 13, 22), 600); g.fillStyle = '#ffd98a'; g.fillText(`${fmt(Math.round(lerp(rec.credits, rec.purse, f)))} credits`, cx, H * 0.13 + size * 0.9);
      g.shadowBlur = 0; } }
    // what comes through with you
    if (c.kept && c.kept.length) { const a = smooth(15.6, 16.6, rt) * (1 - smooth(21, 22, rt)); if (a > 0.01) {
      const items = c.kept.slice(0, 5), y = H * 0.8, gap = clamp(W * 0.16, 110, 200), x0 = cx - gap * (items.length - 1) / 2, s = clamp(M * 0.07, 34, 64);
      scrim(y, Math.min(W, gap * items.length + s * 3), s * 2.6, a * 0.7);
      g.globalAlpha = a * 0.8; g.font = F_NAME(clamp(H * 0.016, 10, 13), 700); if ('letterSpacing' in g) g.letterSpacing = '4px'; g.fillStyle = '#ffd98a'; g.fillText('COMES THROUGH WITH YOU', cx, y - s * 0.95); if ('letterSpacing' in g) g.letterSpacing = '0px';
      items.forEach((k, i) => { const x = x0 + i * gap, bob = Math.sin(rt * 2 + i) * 3, ia = a * smooth(15.6 + i * 0.35, 16.4 + i * 0.35, rt);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = ia * 0.55; g.drawImage(glow('255,217,138'), x - s, y - s * 0.6 + bob - s * 0.4, s * 2, s * 2); g.globalCompositeOperation = 'source-over';
        const im = k.im && (k.im.complete === undefined || (k.im.complete && k.im.naturalWidth)) ? k.im : null; g.globalAlpha = ia;
        if (im) g.drawImage(im, x - s / 2, y - s * 0.6 + bob - s * 0.1, s, s); else { g.font = F_NAME(s * 0.6, 500); g.fillStyle = '#e0b4ff'; g.fillText(k.kind === 'stars' ? '★' : '◆', x, y + bob); }
        g.font = F_UI(clamp(H * 0.019, 12, 16), 600); g.fillStyle = '#f2ecff'; g.fillText(k.label, x, y + s * 0.62); }); } }
    // Teller's lines
    for (const l of c.lines || []) { const a = smooth(l.t0, l.t0 + 0.6, rt) * (1 - smooth(l.t1 - 0.6, l.t1, rt)); if (a <= 0.01) continue;
      const fs = clamp(H * 0.024, 14, 21); g.font = `italic ${F_UI(fs, 500)}`; scrim(H * 0.9 - fs * 0.7, Math.min(W, g.measureText(l.text).width + fs * 8), fs * 3.6, a); g.globalAlpha = a; g.shadowColor = 'rgba(0,0,0,0.85)'; g.shadowBlur = 12;
      g.font = F_NAME(clamp(fs * 0.55, 9, 12), 700); if ('letterSpacing' in g) g.letterSpacing = '4px'; g.fillStyle = '#9fd8ff'; g.fillText(l.who.toUpperCase(), cx, H * 0.9 - fs * 1.3); if ('letterSpacing' in g) g.letterSpacing = '0px';
      g.font = `italic ${F_UI(fs, 500)}`; g.fillStyle = '#f4f1ff'; let txt = l.text; while (g.measureText(txt).width > W * 0.9 && txt.length > 20) txt = txt.slice(0, -2); g.fillText(txt === l.text ? txt : txt + '…', cx, H * 0.9); g.shadowBlur = 0; }
    // the far side: Day 1
    { const a = smooth(24.4, 25.4, rt) * (1 - smooth(29.2, 30, rt)); if (a > 0.01) { const size = clamp(H * 0.03, 14, 26); g.globalAlpha = a; g.font = F_NAME(size, 500); if ('letterSpacing' in g) g.letterSpacing = '6px'; g.fillStyle = '#ffd98a'; g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 14; g.fillText('DAY 1', cx, H * 0.2 + clamp(H * 0.058, 22, 60) * 1.25); g.shadowBlur = 0; if ('letterSpacing' in g) g.letterSpacing = '0px'; } }
    g.restore();
  }

  // ---------------------------------------------------------------- the player's death
  // The sim replaces the ship and moves the captain to a quiet port in the same tick. The renderer
  // holds on to what it was showing a frame earlier and plays the loss out there, in its own time:
  // the hull burning and breaking up, the pod getting clear, the reactor going, a slow fade, and
  // then the insured ship in orbit at the new port.
  beginDeath(S, p) {
    const old = p.ship, sh = SHIPS[old.type] || NOSHIP;
    const own = S.fx.find(f => f.type === 'explode' && Math.abs(f.x - old.x) + Math.abs(f.y - old.y) < 2) || null;
    let ax = Math.random() * TAU;
    const foe = old.lastHit && !old.lastHit.dead ? old.lastHit : null;
    if (foe) ax = Math.atan2(old.y - foe.y, old.x - foe.x) + (Math.random() - 0.5) * 0.9;
    this.death = {
      t: 0, boomAt: 1.9, cut: 4.5, T: 5.8, boom: false, popT: 0, name: sh.name, len: sh.len,
      pod: old.d && old.d.pod ? { x: old.x, y: old.y, ang: ax, v: 0, out: false, trail: [] } : null,
      view: { live: false, sys: p.sys, gal: p.gal, pack: p.pack, ents: p.ents.filter(e => !e.dead), shots: p.shots, ship: old, mode: 'space', dockedAt: null, sel: null, ap: { phase: 'lost', route: [], goal: null }, manual: false, speed: 1 },
    };
    this.card = null; this.warp = 0; this.flash = 0;
    this.lights.push({ x: old.x, y: old.y, r: 500, a: 0.8, k: 2 }); this.sparks(old.x, old.y, 30, '255,200,140', 320); this.shake = 8;
    return own;
  }
  deathView() { const d = this.death; return d && d.t < d.cut ? d.view : null; }
  stepDeath(S, dt) {
    const d = this.death; if (!d) { this.slow = 1; this.fade = 0; return; }
    const before = d.t; d.t += dt * clamp(0.8 + 0.2 * (S.speed || 1), 1, 2.4);
    const v = d.view, sh = v.ship;
    if (d.t < d.cut) {
      this.slow = d.boom ? 0.55 : 0.4;
      const sdt = dt * this.slow;
      for (const e of v.ents) { e.x += e.vx * sdt; e.y += e.vy * sdt; if (e.flash > 0) e.flash -= sdt; }
      for (const s of v.shots) { s.x += s.vx * sdt; s.y += s.vy * sdt; s.life -= sdt; }
      if (v.shots.some(s => s.life <= 0)) v.shots = v.shots.filter(s => s.life > 0);
      sh.x += sh.vx * sdt * 0.6; sh.y += sh.vy * sdt * 0.6; sh.ang += sdt * 0.9; sh.thrust = 0;
      if (!d.boom) {
        // the hull burns and pops
        d.popT -= dt;
        if (d.popT <= 0) {
          d.popT = 0.13 + Math.random() * 0.2; const a = Math.random() * TAU, r = Math.random() * d.len * 0.45, x = sh.x + Math.cos(a) * r, y = sh.y + Math.sin(a) * r;
          this.puff(x, y, d.len * (0.16 + Math.random() * 0.2), ['255,243,192', '255,170,80', '255,110,50'][(Math.random() * 3) | 0], 0.5, sh.vx * 0.3, sh.vy * 0.3, 1.8);
          this.sparks(x, y, 7, '255,210,150', 260); this.smoke(x, y, d.len * 0.2, 1.6, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, 0.5);
          this.lights.push({ x, y, r: 300, a: 0.5, k: 5 }); sh.flash = 0.12; this.shake = Math.max(this.shake, 3);
        }
        if (d.pod && !d.pod.out && d.t > 1.15) { d.pod.out = true; this.sparks(sh.x, sh.y, 14, '200,235,255', 240); this.rings.push({ x: sh.x, y: sh.y, r: 4, v: 200, a: 0.5, c: '190,230,255', w: 1.5 }); }
        if (d.t >= d.boomAt) {
          d.boom = true; this.explosion(sh.x, sh.y, d.len * 1.4, sh.vx, sh.vy, 1.7);
          this.rings.push({ x: sh.x, y: sh.y, r: 10, v: 900, a: 1, c: '255,240,220', w: 7 }); this.rings.push({ x: sh.x, y: sh.y, r: 10, v: 150, a: 0.7, c: '255,150,90', w: 3 });
          this.flash = 0.75; this.shake = 18; this.lights.push({ x: sh.x, y: sh.y, r: 1400, a: 1.2, k: 1.1 });
        }
      } else if (d.t < 3.2 && Math.random() < dt * 9) { const a = Math.random() * TAU, r = Math.random() * d.len; this.puff(sh.x + Math.cos(a) * r, sh.y + Math.sin(a) * r, 12 + Math.random() * 20, '255,150,70', 0.6, 0, 0, 1.2); }
      const pod = d.pod;
      if (pod && pod.out) {
        pod.v = Math.min(900, pod.v + 900 * sdt + 140 * sdt); pod.x += Math.cos(pod.ang) * pod.v * sdt; pod.y += Math.sin(pod.ang) * pod.v * sdt;
        pod.trail.push({ x: pod.x, y: pod.y }); if (pod.trail.length > 46) pod.trail.shift();
      }
      if (before < 2.5 && d.t >= 2.5) this.card = { title: 'Ship lost', sub: d.name, color: '#ff8a7a', t: 0, T: 2.4, kicker: null, grave: true };
      this.fade = smooth(3.5, d.cut - 0.05, d.t);
    } else {
      if (before < d.cut) {
        // cut to the port where the insurers set the captain down
        this.slow = 1; this.parts.length = 0; this.rings.length = 0; this.lights.length = 0; this.beams.length = 0; this.streaks.length = 0; this.ghosts.length = 0; this.texts.length = 0;
        this.snap = true; this.shake = 0; this.flash = 0; this.warp = 0;
        const pl = S.dockedAt, sys = S.gal.systems[S.sysId];
        this.card = { title: (SHIPS[S.ship.type] || NOSHIP).name, sub: 'Insurance paid', color: '#ffd98a', t: 0, T: 4.6, kicker: pl ? `Recovered at ${pl.name}` : `Recovered in ${sys.name}` };
        if (S.mode === 'space') this.born.set(S.ship, { t: this.t, T: 0.9, grow: true });
      }
      this.slow = 1; this.fade = 1 - smooth(d.cut, d.T, d.t);
      if (d.t >= d.T) { this.death = null; this.fade = 0; }
    }
  }

  // ---------------------------------------------------------------- the frame
  draw(S, dt) {
    dt = dt > 0 ? Math.min(dt, 0.25) : 0;      // a clock that steps back (a harness, a tab woken oddly) must not run every easing backwards
    const g = this.g; this.t += dt;
    const p = this.prev, adv = p ? S.t - p.simT : 0, ff = !p || adv < 0 || adv > 2.5 || p.gal !== S.gal;
    this.tc += this.deathView() ? dt * this.slow : clamp(adv, 0, 0.5);
    const bc = document.body.classList, wasTitle = this.titleOn;
    this.cinema = bc.contains('cinema'); this.titleOn = bc.contains('title'); this.hudOff = this.cinema || this.titleOn || bc.contains('crossing') || !!this.cross;
    this.cardHold = this.titleOn || bc.contains('dockopen') || !!this.cross;
    if (wasTitle && !this.titleOn && this.prev) { this.cardN = 0; this.card = this.sysCard(S); this.safeT = 0; }     // the title screen has gone: now name the system
    this.readSafe(dt);
    { const gm = this.galBig || (this.galBig = new WeakMap()); let v = gm.get(S.gal); if (v == null) { v = S.gal.systems.some(s => s.planets.some(q => q.big)); gm.set(S.gal, v); } this.simBig = v; }      // the sim places great stations: no stand-ins
    this.bigEvict(S);
    this.track(S, ff);
    this.stepDeath(S, dt);
    // bake skies a little every frame: the one in view first, then the one the route leads to
    { const nx = S.ap.route && S.ap.route[0]; if (nx != null && S.gal.systems[nx] && (this.frameN = (this.frameN || 0) + 1) % 20 === 0) { const cur = this.pack; this.packFor(S.gal, nx); this.packs.delete(cur.key); this.packs.set(cur.key, cur); } }
    if (this.pack && this.pack.job) this.workPack(this.pack, 6); else for (const pk of this.packs.values()) if (pk.job) { this.workPack(pk, this.warp > 0 ? 7 : 4); break; }
    if (this.beatSlow > 0 && !this.death) { this.beatSlow -= dt; this.slow = lerp(1, 0.3, smooth(0, 0.25, this.beatSlow)); }      // a beat of slow motion: particles and rings only, the sim's clock is its own
    // a boss gets a name card with a pip for each phase; shown from state, so a system card at arrival cannot swallow it
    { const en = S.encounter, bs = en && en.kind === 'boss' && !this.death ? S.ents.find(e => e.id === en.id && e.boss) : null;
      if (bs) { const ph = bs.boss.phase || 1, key = bs.id + ':' + ph; if (this.bossKey !== key && (!this.card || this.card.enc || this.card.t > 1.8)) { this.bossKey = key; this.card = { title: bs.name || 'Boss', sub: ['', 'Stands off', 'Comes on in person', 'Final stand'][ph] || 'Boss', color: '#ff8a5a', t: 0, T: 3.8, kicker: null, pips: ph, enc: true }; } } }
    const V = this.deathView() || this.liveView(S);
    const { W, H, dpr } = this;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    const docked = V.mode === 'docked' && V.dockedAt;
    this.docked = lerp(this.docked, docked ? 1 : 0, rate(3, dt));
    // R.portView 0..1: how far into the port view the picture is; R.landing / R.launching for the UI's timing
    this.landing = V.live && V.mode === 'space' && V.ap.phase === 'landing'; this.launchT = (this.launchT == null ? 9 : this.launchT) + dt; this.launching = this.launchT < 2;
    this.portGoal = docked ? 1 : this.landing ? 0.45 : 0; this.portView = clamp((this.portView || 0) + clamp(this.portGoal - (this.portView || 0), -dt / 1.6, dt / 2.4), 0, 1);
    const jumping = V.live && V.ap.phase === 'jumping' && V.mode === 'space';
    this.warp = jumping ? Math.max(this.warp, Math.pow(clamp(1 - V.ap.timer / this.jumpT, 0, 1), 1.2)) : Math.max(0, this.warp - dt * 2.2);
    if (jumping && this.blind) this.shake = Math.max(this.shake, 7 * this.warp);
    this.evAt.clear(); for (const ev of S.events || []) if (ev.known !== false && ev.planet != null) this.evAt.set(ev.planet, ev.kind);
    this.camera(V, dt, adv);
    const z = this.cam.z, wx = this.wx, wy = this.wy;
    this.layout(V, dt * (this.deathView() ? this.slow : 1));
    this.updateTrails(V);

    this.drawSky(g, V, dt);
    this.drawSun(g, V, z);
    this.drawBelt(g, V, z);
    this.drawRocks(g, V, z);
    this.drawJumpPoints(g, V, z);
    this.drawStory(g, V, z, S);
    this.drawNest(g, V, z);
    // planets; a ship in parking orbit passes behind its world for half of each turn
    const park = docked && this.docked > 0.3 ? this.parkPose(V) : null;
    for (const pl of V.sys.planets) {
      if (park && pl === V.dockedAt && park.behind) this.drawShip(g, V.ship, V, park);
      this.drawPlanet(g, pl, V, z);
    }
    this.dockT = docked ? (this.dockT || 0) + dt : 0; if (park) this.lastPark = park;
    if (park && V.live) { this.drawBerths(g, V, park, z); this.drawPortWork(g, V, park, z); }
    this.drawCans(g, V, z, dt);      // (S.pods is S.cans now: one drawing, the canisters)
    this.stepParts(dt * this.slow, V);
    this.drawParts(g, z, false);
    this.drawTrails(g, V, z);
    this.drawGhosts(g, z, dt * this.slow);
    { const fl = V.live && !park && V.mode === 'space' ? V.ship : null, order = fl ? [...V.ents, fl] : V.ents.slice();
      order.sort((a, b) => (SHIPS[b.type] || NOSHIP).len - (SHIPS[a.type] || NOSHIP).len);      // big hulls under, small craft over them
      const pv = this.portView || 0; if (pv > 0.02) g.globalAlpha = 1; this.dimAll = 1 - 0.6 * pv;
      this.titansOn = V.live ? V.ents.filter(e => e.titan && !e.dead) : []; this.drawTitanWrecks(g, V, z, dt * this.slow);
      const high = []; for (const e of order) { if (e.titan && this.titanPose(e).h > 0.12) { high.push(e); continue; } this.drawShip(g, e, V, null); }
      for (const e of high) this.drawShip(g, e, V, null);      // a titan still coming down is above everything, its shadow sweeping over the small ships
      this.dimAll = 1; }
    if (V.live) { if (park && !park.behind) this.drawShip(g, V.ship, V, park); if (park && V.repair) this.drawRepair(g, V, park, z); }
    else this.drawDying(g, V, z);
    if (V.live && V.mines) for (const m of V.mines) this.drawShot(g, m.kind ? m : Object.assign(m, { kind: 'mine' }), z);
    for (const s of V.shots) this.drawShot(g, s, z);
    this.drawRound8(g, V, z);
    this.drawTitanFx(g, V, z, dt * this.slow);
    this.drawBeams(g, z, dt * this.slow);
    this.drawEmps(g, V, z);
    this.drawParts(g, z, true);
    this.drawRings(g, z, dt * this.slow);
    if ((this.portView || 0) < 0.95) this.drawMotes(g, dt);
    this.drawScan(g, V, z, dt * this.slow);
    if (!this.hudOff) { this.drawHud(g, V, z, dt); this.drawLabels(g, V, z, dt); this.drawBuys(g, dt); }
    this.drawWarp(g, V, dt);
    this.drawVignette(g, W, H);
    this.drawDread(g, W, H);
    if (this.portView > 0.01) { const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.58); vg.addColorStop(0, 'rgba(20,10,0,0)'); vg.addColorStop(1, `rgba(8,4,2,${0.5 * this.portView})`); g.fillStyle = vg; g.fillRect(0, 0, W, H); }      // port: the frame closes in, warm
    this.drawMomentum(g, V);
    this.drawLetterbox(g, V, dt);
    if (this.cutA > 0.003) { g.fillStyle = `rgba(1,2,6,${this.cutA})`; g.fillRect(0, 0, W, H); }
    if (this.fade > 0.003) { g.fillStyle = `rgba(1,2,6,${this.fade})`; g.fillRect(0, 0, W, H); }
    this.drawCrossing(g, S, dt);
    if (!this.cardHold) this.drawCard(g, W, H, dt); else if (this.card && (this.card.held = (this.card.held || 0) + dt) > 12) this.card = null;
    this.measureFrame(V);
  }
  liveView(S) {
    const V = this.V;
    V.live = true; V.cans = Array.isArray(S.cans) ? S.cans : null; V.gal = S.gal; V.sys = S.gal.systems[S.sysId]; V.pack = this.pack; V.ents = S.ents; V.shots = S.shots; V.ship = S.ship; V.mode = S.mode;
    V.dockedAt = S.mode === 'docked' ? S.dockedAt : null; V.sel = S.sel; V.ap = S.ap; V.manual = S.manual; V.speed = S.paused ? 0 : S.speed; V.hunting = S.policy === 'hunter' || !!(S.ap.goal && S.ap.goal.patrol);
    this.story2 = S.story2 || null; if (S.story2 && Array.isArray(S.story2.cleared)) for (const w of S.story2.cleared) if (!this.cleared.has(w)) this.cleared.set(w, -99);
    V.hail = S.hail || null; V.seek = S.ap.seek || 0; V.now = S.t; V.pods = S.pods || null; V.boarding = S.boarding || null; V.encounter = S.encounter || null; V.control = (S.control && S.control[S.sysId]) || null; V.fight = S.fight || null; V.skirmish = S.skirmish || null; V.repair = S.repair && S.t < S.repair.t0 + S.repair.secs ? S.repair : null; V.portStay = S.portStay || null; V.hasPortStay = 'portStay' in S; V.chase = S.chase || null; V.mines = S.mines || null; V.rocks = V.live ? S.rocks || null : null; V.towed = S.towed || null; V.dead8 = S.deadSpace && S.t < S.deadSpace.until ? S.deadSpace : null; { let st = false; try { const tl = __tale(S); st = !!(tl && tl.stripe); } catch (e) { /* no story */ } V.stripe = st || this.stripeOn === true; } V.cornered = S.cornered && S.t < S.cornered.until ? S.cornered : null; V.surveying = S.mode === 'space' && S.ap.scanT > 0 && !S.ap.surveyed;
    return V;
  }
  // The part of the screen the panels leave free. The camera composes inside it.
  readSafe(dt) {
    this.safeT -= dt;
    if (this.safeT <= 0 || !this.safeGoal || !this.safe) {      // (resize() drops the safe area: read it again at once, or the frame after a resize throws)
      this.safeT = 0.2;
      const { W, H } = this, rect = (id) => { const el = document.getElementById(id); if (!el) return null; const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 ? r : null; };
      let l = 0, t = 0, r = W, b = H;
      const bare = this.cinema || this.titleOn || document.body.classList.contains('crossing');
      const top = !bare && rect('top'), left = !bare && rect('left'), dock = !bare && rect('dock'), radar = !bare && rect('radar'), note = !bare && rect('note');
      if (this.titleOn) { const ti = rect('titlein'); if (ti && ti.left > W * 0.35) r = ti.left - 30; }
      const stack = !bare && rect('stack');
      if (top && top.top < H * 0.3) t = Math.min(top.bottom + 6, H * 0.3);
      if (stack && stack.bottom > H * 0.7) b = Math.min(b, Math.max(stack.top - 6, H * 0.64)); else if (note && note.bottom > H * 0.7) b = Math.min(b, Math.max(note.top - 6, H * 0.7));
      if (dock && dock.width > W * 0.7 && dock.top > H * 0.2) b = Math.min(b, dock.top - 8);                // a bottom sheet (phones)
      else if (dock) r = dock.left - 10; else if (radar && radar.left > W * 0.6) r = radar.left - 10;
      if (left && left.right < W * 0.45) l = left.right + 10;
      if (r - l < Math.max(260, W * 0.2)) l = 0;                           // narrow screens: the planet may sit under the ship card
      if (r - l < 240) r = W;                                              // a dock that covers everything
      this.safeGoal = { l, t, r, b };
      // panels that float over the picture: nothing is labelled underneath them
      this.panels = bare ? [] : ['log', 'target', 'radar', 'left', 'stack', 'dock', 'top', 'goalbar'].map(rect).filter(Boolean).map(q => ({ x0: q.left - 6, x1: q.right + 6, y0: q.top - 6, y1: q.bottom + 6 }));
      if (!this.safe) this.safe = { l, t, r, b };
    }
    const s = this.safe, q = this.safeGoal, k = rate(3.2, dt);
    s.l = lerp(s.l, q.l, k); s.t = lerp(s.t, q.t, k); s.r = lerp(s.r, q.r, k); s.b = lerp(s.b, q.b, k);
  }

  // ---------------------------------------------------------------- the director
  // The camera rides with the ship (so the ship never lags or leaves) and what moves is the framing:
  // an offset and a zoom, each eased through two stages so nothing ever starts or stops abruptly.
  //   cruising   a little lead in the direction of travel, a slow breath of zoom and drift
  //   approach   the destination world (or the sun, or any world close by) is brought into frame
  //   combat     the ship and everyone it is fighting, or who is hunting it, fitted to the screen
  //   docked     the world a little low of centre, the ship circling it
  //   jump       a wide shot on arrival that eases in
  // The player's zoom multiplies the director's. Under manual helm the framing is tighter and quicker.
  camera(V, dt, adv) {
    if (!(this.W >= 8 && this.H >= 8) && this.wx) return;      // no room to draw (an itch fullscreen switch, a collapsed frame): keep the last framing, or log(0) poisons the zoom for good
    const { W, H } = this, sf = this.safe, sw = sf.r - sf.l, shh = sf.b - sf.t, cx = (sf.l + sf.r) / 2, cy = (sf.t + sf.b) / 2;
    const base = this.base = Math.min(W, H) / 1000, ship = V.ship, shp = SHIPS[ship.type] || NOSHIP, t = this.t;
    const zShip = lerp(1, 0.7, clamp((shp.len - 110) / 210, 0, 1)), cruiseZ = base * 0.95 * zShip, zMin = base * (V.manual ? 0.42 : 0.14);
    const zNow = this.cam.z || cruiseZ, sp = clamp(1 + 0.8 * ((V.speed || 1) - 1), 1, 7) * (V.manual ? 2 : 1);
    const docked = V.mode === 'docked' && V.dockedAt, d = this.death;
    let ax = ship.x, ay = ship.y, tx, ty, tz, wC = 0, lock = null;
    if (docked) {
      const pl = V.dockedAt; ax = pl.x; ay = pl.y;
      // The port view: close and still. The world is larger than the frame is tall and sits up and
      // to one side; the flagship holds the foreground. Once in a while the camera goes in on her.
      const tall = sw < shh * 0.8, pk = this.parkPose(V), beat = smooth(0.82, 0.97, Math.sin(t * 0.11 + pl.seed));
      tz = this.portZ(pl) * (1 + 0.015 * Math.sin(t * 0.09)) * (1 + 0.22 * beat);
      tx = ax + pl.size * (tall ? 0.04 : 0.3) + Math.sin(t * 0.07) * pl.size * 0.012; ty = ay + pl.size * (tall ? 0.32 : 0.2) + Math.cos(t * 0.06) * pl.size * 0.01;
      if (pk.big) { const ux = ax - pk.x, uy = ay - pk.y, ul = Math.hypot(ux, uy) || 1; tx = pk.x + ux / ul * sw * 0.2 / tz; ty = pk.y + uy / ul * shh * 0.2 / tz; }      // a great station: settle on the ship at her dock, set a fifth of the frame off centre so the station fills the rest behind her
      tx = lerp(tx, pk.x, 0.45 * beat); ty = lerp(ty, pk.y, 0.45 * beat);
      this.lead.x = this.lead.y = 0;
    } else {
      // lead: look where the ship is going
      const lim = 0.2 * Math.min(sw, shh) / zNow, lv = V.manual ? 0.28 : 0.5; let lx = ship.vx * lv, ly = ship.vy * lv; const ll = Math.hypot(lx, ly);
      if (ll > lim) { lx *= lim / ll; ly *= lim / ll; }
      if (!V.live) lx = ly = 0;
      const kl = rate(1.3 * sp, dt); this.lead.x = lerp(this.lead.x, lx, kl); this.lead.y = lerp(this.lead.y, ly, kl);
      tx = ax + this.lead.x; ty = ay + this.lead.y; tz = cruiseZ;
      // a world or the sun close by: compose the two together
      let body = null, bw = 0;
      const goal = V.ap.goal && V.ap.goal.planet != null && Math.floor(V.ap.goal.planet / 10) === V.sys.id ? V.sys.planets[V.ap.goal.planet % 10] : null;
      for (const pl of V.sys.planets) { const ps = this.rad(pl, V.sys), w = this.cinema ? smooth(5200, 1700, Math.hypot(pl.x - ship.x, pl.y - ship.y) - ps) * (pl === goal ? 1 : 0.9) : smooth(1900, 800, Math.hypot(pl.x - ship.x, pl.y - ship.y) - ps) * (pl === goal ? 1 : 0.5); if (w > bw) { bw = w; body = ps === pl.size ? pl : { x: pl.x, y: pl.y, size: ps }; } }
      { const R = 105 * V.sys.starSize * 1.5, w = this.cinema ? smooth(4600, 1500, Math.hypot(ship.x, ship.y) - R) * 0.85 : smooth(1700, 700, Math.hypot(ship.x, ship.y) - R) * 0.55; if (w > bw) { bw = w; body = { x: 0, y: 0, size: R }; } }
      if (V.live && V.ap.phase === 'landing' && V.ap.pl) { const ps = this.rad(V.ap.pl, V.sys); body = ps === V.ap.pl.size ? V.ap.pl : { x: V.ap.pl.x, y: V.ap.pl.y, size: ps }; bw = 1; }
      const landing = V.live && V.ap.phase === 'landing' && V.ap.pl ? V.ap.pl : null;
      if (body && bw > 0 && V.live && !V.manual) {
        const R = body.size * 1.14, x0 = Math.min(ship.x - shp.len, body.x - R), x1 = Math.max(ship.x + shp.len, body.x + R), y0 = Math.min(ship.y - shp.len, body.y - R), y1 = Math.max(ship.y + shp.len, body.y + R);
        const zb = clamp(Math.min(sw * 0.86 / (x1 - x0), shh * 0.8 / (y1 - y0)), base * (this.cinema ? 0.2 : 0.4), cruiseZ * 1.1);      // in cinema mode the flagship is shown with a world or the sun behind her, from as far back as it takes
        tx = lerp(tx, lerp(ship.x, (x0 + x1) / 2, 0.92), bw); ty = lerp(ty, lerp(ship.y, (y0 + y1) / 2, 0.92), bw); tz = Math.exp(lerp(Math.log(tz), Math.log(zb), bw));
      }
      // friends flying with us: lean the frame towards them, and open it a little, but the ship comes first
      if (V.live) {
        let n = 0, sx = 0, sy = 0, far = 0;
        for (const e of V.ents) { if (!allied(e) || e.dead) continue; const dd = Math.hypot(e.x - ship.x, e.y - ship.y); if (dd > 1300) continue; n++; sx += e.x - ship.x; sy += e.y - ship.y; if (dd > far) far = dd; }
        if (n) { tx += sx / (n + 1) * 0.6; ty += sy / (n + 1) * 0.6; tz = Math.min(tz, Math.max(cruiseZ * 0.62, Math.min(sw, shh) * 0.8 / (2 * far + 300))); }
      }
      if (landing) { const lb = this.bigOf(landing, V.sys), lp = lb && lb.ready && (lb.info.docks || []).length ? this.dockPose(landing, lb, 0) : null, lx = lp ? lerp(landing.x, lp.x, 0.72) : landing.x, ly = lp ? lerp(landing.y, lp.y, 0.72) : landing.y; tx = lerp(tx, lx, 0.8); ty = lerp(ty, ly, 0.8); tz = Math.exp(lerp(Math.log(tz), Math.log(this.portZ(landing)), 0.6)); }      // going down: the camera commits with her
      // breath
      if (!V.manual) { tz *= 1 + 0.03 * Math.sin(t * 0.13) + 0.012 * Math.sin(t * 0.31); tx += Math.sin(t * 0.083) * 14 / zNow; ty += Math.cos(t * 0.061) * 10 / zNow; }
      // the jump: lean into it, and arrive wide
      if (V.live && V.ap.phase === 'jumping') { tx += Math.cos(ship.ang) * 0.14 * sw / zNow * this.warp; ty += Math.sin(ship.ang) * 0.14 * shh / zNow * this.warp; tz *= 1 + 0.1 * this.warp; }
      this.arriveT += dt; if (this.arriveT < 5) { const f = clamp(this.arriveT / 5, 0, 1); tz *= lerp(0.6, 1, 1 - (1 - f) * (1 - f)); }
      // combat: everyone who matters, weighted in smoothly as they close
      if (V.live) {
        let x0 = ship.x, x1 = ship.x, y0 = ship.y, y1 = ship.y, n = 0; const sel = V.sel;
        const add = (x, y, w) => { const px = ship.x + (x - ship.x) * w, py = ship.y + (y - ship.y) * w; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; };
        // in a dogfight the frame belongs to the two ships in it; others wait at the edge as arrows
        { const ch = V.chase, pe = ch && (ch.e || ch.by || (ch.id != null && V.ents.find(q => q.id === ch.id))); if (pe && !pe.dead && pe.x != null) { add(pe.x, pe.y, 1); n++; wC = 1; } }
        const seek = clamp(V.seek || (V.hunting ? 4500 : 1300), 1000, 4500);
        const selD = sel && !sel.dead && hostile(sel) ? Math.hypot(sel.x - ship.x, sel.y - ship.y) : 1e9, tight = smooth(1900, 1100, selD);
        for (const e of V.ents) {
          if (!hostile(e) || e.dead) continue;
          const dd = Math.hypot(e.x - ship.x, e.y - ship.y);
          if (e !== sel && e.ambush && !this.shown.has(e)) continue;
          if (e.trash && !V.fight) continue;                                  // a skirmish is not a fight: the turrets swat it in passing, the camera does not look round
          const pack = sel && sel.squad && e.squad === sel.squad && e !== sel;      // wolves come in wide on either beam: keep every flanker in the picture
          // the captain will go for anything inside `seek`: have it in frame before he does
          const w = e === sel ? smooth(5600, 4800, dd) : e.disabled ? 0 : Math.max(smooth(seek + 1100, seek + 150, dd), e.target === ship ? smooth(3200, 2400, dd) : 0) * (pack ? Math.max(smooth(3000, 2200, dd), lerp(1, smooth(2000, 1100, dd), tight)) : lerp(1, smooth(2000, 1100, dd), tight));
          if (w <= 0) continue;
          add(e.x, e.y, w); add(e.x + (e.vx - ship.vx) * 0.6, e.y + (e.vy - ship.vy) * 0.6, w); n++; if (w > wC) wC = w;
          if (e === sel) lock = e;
        }
        if (n) {
          const pad = 2 * (130 + shp.len * 0.7), zc = clamp(Math.min(sw / (x1 - x0 + pad), shh / (y1 - y0 + pad)), zMin, cruiseZ * 1.2);
          tx = lerp(tx, (x0 + x1) / 2, wC); ty = lerp(ty, (y0 + y1) / 2, wC); tz = Math.exp(lerp(Math.log(tz), Math.log(zc), wC));
        }
      }
      // Nothing after us: take an interest in a fight nearby (patrols and raiders have their own
      // wars). Found by the fire itself, eased in and out, and never more than a lean and a widening.
      {
        const B = this.battle; let n = 0, bx = 0, by = 0;
        if (V.live && wC < 0.05 && !V.manual) for (const sh2 of V.shots) { const o = sh2.owner; if (!o || o === ship || allied(o)) continue; if (Math.abs(sh2.x - ship.x) > 2300 || Math.abs(sh2.y - ship.y) > 2300) continue; n++; bx += sh2.x; by += sh2.y; if (n > 40) break; }
        if (n >= 2) { const k = B.w > 0.02 ? rate(2, dt) : 1; B.x = lerp(B.x, bx / n, k); B.y = lerp(B.y, by / n, k); B.t = t; }
        B.w = clamp(B.w + (t - B.t < 2.5 && wC < 0.05 && V.live && !V.manual ? dt * 0.5 : -dt * 0.7), 0, 1);
        if (B.w > 0.01) {
          const dm = Math.hypot(B.x - ship.x, B.y - ship.y), w = B.w * B.w * (3 - 2 * B.w) * smooth(2500, 1300, dm) * 0.85;
          if (w > 0.01) {
            const x0 = Math.min(ship.x, B.x - 320), x1 = Math.max(ship.x, B.x + 320), y0 = Math.min(ship.y, B.y - 320), y1 = Math.max(ship.y, B.y + 320), pad = 300;
            const zb = clamp(Math.min(sw / (x1 - x0 + pad), shh / (y1 - y0 + pad)), base * 0.3, cruiseZ);
            tx = lerp(tx, (x0 + x1) / 2, w); ty = lerp(ty, (y0 + y1) / 2, w); tz = Math.exp(lerp(Math.log(tz), Math.log(zb), w));
          }
        }
      }
      // the death scene: push in on the wreck, then drift back
      if (d && !V.live) { tz = cruiseZ * (d.boom ? lerp(1.2, 0.86, smooth(d.boomAt, d.cut, d.t)) : lerp(1.02, 1.3, d.t / d.boomAt)); tx = ax; ty = ay; }
    }
    // beats: an ambush snaps wide to show who was waiting; a firing pass is followed close; a ram or a boss's death gets a push
    if (V.live && !docked) {
      const bt = this.beat, age = bt ? t - bt.t0 : 99;
      if (bt && (bt.kind === 'ambush' || bt.kind === 'laststand' || bt.kind === 'convoyraid' || bt.kind === 'runfight' || bt.kind === 'havendefence') && age < 4.5) tz *= lerp(1, 0.68, smooth(0, 0.4, age) * (1 - smooth(3, 4.5, age)));
      const it = ship.intent, ft = lock && lock.intent;
      if (lock && (it === 'attack-run' || it === 'blow-through' || ft === 'attack-run' || ft === 'blow-through')) tz *= 1.1;
      if (this.beatSlow > 0) tz *= 1 + 0.1 * smooth(0, 0.4, this.beatSlow);
      if (bt && bt.kind === 'won' && age < 4 && !lock) { const k = smooth(0, 1.2, age) * (1 - smooth(2.6, 4, age)); tz = Math.exp(lerp(Math.log(tz), Math.log(cruiseZ * 1.28), k)); tx = lerp(tx, ship.x, k * 0.8); ty = lerp(ty, ship.y, k * 0.8); }      // the last kill: in on the flagship among the wreckage
      if (bt && bt.kind === 'beaten' && age < 7) { const k = smooth(0, 0.8, age) * (1 - smooth(5, 7, age)); tz = Math.exp(lerp(Math.log(tz), Math.log(cruiseZ * lerp(1.2, 0.8, smooth(1.5, 6, age))), k)); tx = lerp(tx, ship.x, k); ty = lerp(ty, ship.y, k); }
      // a titan comes in (or a ship that outclasses us shows herself): pull back to hold her and the flagship together, a beat, then ease home
      { const tc = this.tCam, age2 = tc ? t - tc.t0 : 99;
        if (tc && (age2 > tc.T || !V.ents.includes(tc.e) || tc.e.dead)) this.tCam = null;
        else if (tc) { const e = tc.e, R = (SHIPS[e.type] || NOSHIP).len * (e.titan ? 0.82 : 0.9) + 120, k = smooth(0, tc.big ? 2.2 : 1.2, age2) * (1 - smooth(tc.T - (tc.big ? 2.8 : 1.5), tc.T, age2));
          const tp = e.titan ? this.titanPose(e) : NOPOSE, ex = e.x + tp.dx * 0.55, ey = e.y + tp.dy * 0.55;      // (still coming in: hold the way she comes, not only where she will be)
          const x0 = Math.min(ship.x - shp.len, e.x - R, ex - R), x1 = Math.max(ship.x + shp.len, e.x + R, ex + R), y0 = Math.min(ship.y - shp.len, e.y - R, ey - R), y1 = Math.max(ship.y + shp.len, e.y + R, ey + R);
          const zt = clamp(Math.min(sw * 0.84 / (x1 - x0), shh * 0.8 / (y1 - y0)), zMin, cruiseZ);
          tz = Math.exp(lerp(Math.log(tz), Math.log(Math.min(zt, tz)), k)); tx = lerp(tx, (x0 + x1) / 2, k * 0.9); ty = lerp(ty, (y0 + y1) / 2, k * 0.9); } }
      tz = Math.max(tz, zMin);
    }
    const cutSub = this.cutView(V, dt, wC, lock, docked);
    if (cutSub) { ax = cutSub.x; ay = cutSub.y; tx = ax + Math.sin(t * 0.11) * cutSub.r * 0.12; ty = ay + Math.cos(t * 0.09) * cutSub.r * 0.08; tz = clamp(Math.min(sw, shh) * 0.43 / cutSub.r, base * 0.25, base * 1.25) * (1 + 0.05 * Math.sin(t * 0.2)); }
    tz *= this.userZoom;
    // ease: offset from the anchor and log-zoom, two stages each
    let tox = tx - ax, toy = ty - ay, ltz = Math.log(tz);
    if (!Number.isFinite(tox) || !Number.isFinite(toy)) tox = toy = 0;
    if (!Number.isFinite(ltz)) ltz = Number.isFinite(this.lz) ? this.lz : Math.log(Math.max(1e-3, cruiseZ) || 1);
    if (!Number.isFinite(this.lz + this.lz1 + this.off.x + this.off.y + this.off1.x + this.off1.y)) this.snap = true;      // the easing holds a NaN (it never heals by itself): start the framing again
    if (this.snap || !this.anchor) { this.off.x = this.off1.x = tox; this.off.y = this.off1.y = toy; this.lz = this.lz1 = ltz; this.snap = false; this.lead.x = this.lead.y = 0; this.lockW = 0; }
    else {
      // the anchor may hop (a launch puts the ship at the planet's edge): keep the picture where it was
      const jx = ax - this.anchor.x, jy = ay - this.anchor.y, jl = Math.hypot(jx, jy);
      if (jl > 90 + Math.hypot(ship.vx, ship.vy) * Math.max(adv, dt) * 2.5) { this.off.x -= jx; this.off.y -= jy; this.off1.x -= jx; this.off1.y -= jy; }
      const k1 = rate((docked ? 1.25 : this.launchT < 2 ? 1.5 : 2.3) * sp, dt), k2 = rate((docked ? 2.2 : this.launchT < 2 ? 2.4 : 3.8) * sp, dt);
      this.off1.x = lerp(this.off1.x, tox, k1); this.off1.y = lerp(this.off1.y, toy, k1);
      this.off.x = lerp(this.off.x, this.off1.x, k2); this.off.y = lerp(this.off.y, this.off1.y, k2);
      const out = ltz < this.lz1;
      this.lz1 = lerp(this.lz1, ltz, rate((out ? 3.4 : 1.0) * sp, dt)); this.lz = lerp(this.lz, this.lz1, rate((out ? 5.5 : 1.8) * sp, dt));
    }
    this.anchor = { x: ax, y: ay };
    let z = Math.exp(this.lz), camx = ax + this.off.x, camy = ay + this.off.y;
    if (!docked && V.live && !cutSub) {
      // Two promises kept exactly, however the easing is running: the ship stays inside the free
      // part of the screen, and (once the lock has had a moment to ease in) so does its target.
      this.lockW = clamp(this.lockW + (lock ? dt * 2.4 * sp : -dt * 1.5), 0, 1);
      const lw = this.lockW * this.lockW * (3 - 2 * this.lockW) * clamp((1.5 - this.userZoom) / 0.3, 0, 1);
      if (lock && this.lockW > 0) {
        const mgx = Math.min(sw * 0.16, 150) + 60, mgy = Math.min(shh * 0.16, 120) + 60;      // the ship's margin, the target's, and a little air
        const zh = Math.max(Math.min((sw - mgx) / Math.max(1, Math.abs(lock.x - ship.x)), (shh - mgy) / Math.max(1, Math.abs(lock.y - ship.y))), zMin) * this.userZoom;
        if (z > zh) z = Math.exp(lerp(Math.log(z), Math.log(zh), lw));
      }
      const mx = (sw / 2 - Math.min(sw * 0.16, 150)) / z, my = (shh / 2 - Math.min(shh * 0.16, 120)) / z;
      let lox = ship.x - mx, hix = ship.x + mx, loy = ship.y - my, hiy = ship.y + my;
      if (lock && this.lockW > 0) {
        const tmx = (sw / 2 - 46) / z, tmy = (shh / 2 - 46) / z, w = lw;
        const a0 = Math.max(lox, lock.x - tmx), a1 = Math.min(hix, lock.x + tmx), b0 = Math.max(loy, lock.y - tmy), b1 = Math.min(hiy, lock.y + tmy);
        if (a0 <= a1) { lox = lerp(lox, a0, w); hix = lerp(hix, a1, w); } else if (lock.x > ship.x) lox = lerp(lox, hix, w); else hix = lerp(hix, lox, w);
        if (b0 <= b1) { loy = lerp(loy, b0, w); hiy = lerp(hiy, b1, w); } else if (lock.y > ship.y) loy = lerp(loy, hiy, w); else hiy = lerp(hiy, loy, w);
      }
      camx = clamp(camx, lox, hix); camy = clamp(camy, loy, hiy);
      this.off.x = camx - ax; this.off.y = camy - ay;
    } else this.lockW = 0;
    const cam = this.cam;
    if (dt > 0) { this.camV.x = (camx - cam.x) / dt; this.camV.y = (camy - cam.y) / dt; }
    cam.x = camx; cam.y = camy; cam.z = z;
    let ox = 0, oy = 0;
    if (this.shake > 0.1) { ox = (Math.random() - 0.5) * this.shake; oy = (Math.random() - 0.5) * this.shake; this.shake *= Math.pow(0.02, dt); }
    { // dread closing: a slow heavy sway, felt more than seen (and the vignette in drawDread)
      let dw = 0; if (V.live && V.mode === 'space' && !this.death) for (const e of V.ents) { if (!e.dread || e.dead || e.disabled) continue; const L = (SHIPS[e.type] || NOSHIP).len; dw = Math.max(dw, smooth(3400, 900, Math.hypot(e.x - ship.x, e.y - ship.y) - L * 0.5) * (e.titan ? 1 : 0.75)); }
      this.dreadW = lerp(this.dreadW, dw, rate(dw > this.dreadW ? 1.2 : 0.8, dt));
      if (this.dreadW > 0.01) { const w = this.dreadW * Math.min(W, H) / 900; ox += w * (2.2 * Math.sin(t * 1.9) + 1.1 * Math.sin(t * 3.7 + 1)); oy += w * (1.8 * Math.cos(t * 2.3) + 0.9 * Math.sin(t * 4.1 + 2)); } }
    this.cx = cx + ox; this.cy = cy + oy;
    const ccx = this.cx, ccy = this.cy;
    this.wx = (x) => (x - cam.x) * z + ccx; this.wy = (y) => (y - cam.y) * z + ccy;
    // far out, ships are drawn a little larger than life so a wide shot still reads
    this.boost = 1 + clamp((0.5 - z / base) / 0.3, 0, 1) * 0.75;
    this.stat.engaged = !!lock;
  }
  // Cinema mode is a screensaver: when the flagship is only cruising, the director may cut away for
  // a few seconds to something worth looking at (a world with traffic, a passing ship, a fight
  // between others, the sun) and come back. Through black, both ways. Never with a fight, a hail,
  // a jump or a landing in hand; any of those brings it straight home.
  cutView(V, dt, wC, lock, docked) {
    const t = this.t, ship = V.ship, quiet = this.cinema && V.live && V.mode === 'space' && !docked && !V.fight && !lock && wC < 0.05 && !V.hail && !V.manual && V.ap.phase === 'fly' && !this.death && !this.cross && this.arriveT > 7 && !document.body.classList.contains('prompting');
    let c = this.cut; this.cutA = 0;
    if (!c) {
      this.cutIdle = quiet ? (this.cutIdle || 0) + dt : 0;
      if (this.cutIdle < 3.5) return null;
      const far = (o) => Math.hypot(o.x - ship.x, o.y - ship.y), opts = [], B = this.battle;
      for (const pl of V.sys.planets) { const near = V.ents.filter(e => !e.dead && Math.hypot(e.x - pl.x, e.y - pl.y) < pl.size * 4); if (far(pl) > 800) { const o = { kind: 'world', get: () => ({ x: pl.x, y: pl.y, r: pl.size * 2.3 }) }; opts.push(o); if (near.length) opts.push(o, o); } }
      for (const e of V.ents) if (!e.dead && !allied(e) && !e.disabled && !(e.ambush && !this.shown.has(e)) && Math.hypot(e.vx, e.vy) > 60 && far(e) > 900) opts.push({ kind: 'ship', e, get: () => (e.dead || !V.ents.includes(e) ? null : { x: e.x + e.vx * 0.4, y: e.y + e.vy * 0.4, r: 420 + (SHIPS[e.type] || NOSHIP).len }) });
      if (t - B.t < 2 && far(B) > 700) opts.push({ kind: 'battle', get: () => (this.t - B.t > 4 ? null : { x: B.x, y: B.y, r: 650 }) }, { kind: 'battle', get: () => (this.t - B.t > 4 ? null : { x: B.x, y: B.y, r: 650 }) });
      if (far({ x: 0, y: 0 }) > 1000) opts.push({ kind: 'sun', get: () => ({ x: 0, y: 0, r: 105 * V.sys.starSize * 4.2 }) });
      const pool = opts.filter(o => o.kind !== this.cutLast || o.kind === 'battle'), pick = (pool.length ? pool : opts)[(Math.random() * (pool.length || opts.length)) | 0];
      if (!pick) { this.cutIdle = 3; return null; }
      c = this.cut = { t0: t, T: pick.kind === 'ship' ? 7 : 8.5, get: pick.get, kind: pick.kind, on: false }; this.cutLast = pick.kind; this.cutIdle = 0;
    }
    const tt = t - c.t0, F = 0.45; let sub = tt >= F && tt < c.T ? c.get() : null;
    if (tt >= F && tt < c.T - F && (!quiet || !sub)) c.T = Math.max(tt + F, F * 2);       // something needs us: fade and go home
    this.cutA = clamp(Math.max(1 - Math.abs(tt - F) / F, 1 - Math.abs(tt - c.T) / F), 0, 1);
    const on = tt >= F && tt < c.T && !!sub;
    if (on !== c.on) { c.on = on; this.snap = true; }
    if (tt >= c.T + F) { this.cut = null; this.cutIdle = -3; }
    return on ? sub : null;
  }
  measureFrame(V) {
    // for tests and tuning: is the thing we are fighting actually on the screen?
    const st = this.stat, sel = V.live && V.sel && !V.sel.dead && hostile(V.sel) && !(V.sel.trash && !V.fight) && V.ents.includes(V.sel) ? V.sel : null;
    st.sel = !!sel; if (!sel) { st.selOn = st.selSafe = false; st.dist = 0; return; }
    const x = this.wx(sel.x), y = this.wy(sel.y), s = this.safe;
    st.dist = Math.hypot(sel.x - V.ship.x, sel.y - V.ship.y);
    st.selOn = x >= 0 && x <= this.W && y >= 0 && y <= this.H; st.selSafe = x >= s.l && x <= s.r && y >= s.t && y <= s.b;
  }

  // ---------------------------------------------------------------- sky
  // fill the screen with a repeating pattern, scaled about the screen centre and offset in tile pixels
  fillPattern(g, pat, s, ox, oy) {
    const { W, H, dpr } = this, e = W / 2 + s * ox, f = H / 2 + s * oy;
    g.setTransform(dpr * s, 0, 0, dpr * s, dpr * e, dpr * f);
    g.fillStyle = pat; g.fillRect(-e / s, -f / s, W / s + 1, H / s + 1);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  drawSky(g, V, dt) {
    const { W, H } = this, P = V.pack, cam = this.cam, b = this.base, warp = this.warp, t = this.t;
    const zs = 1 + (cam.z / (b * 0.95) - 1) * 0.07;         // the sky answers the zoom, faintly
    const m = 90;
    const L = P.look || { neb: 1, stars: 1, dust: 1 }, fog = P.fog ? 1 : 0;
    if (P.plate) g.drawImage(P.plate, clamp(-cam.x * 0.012, -m, m) - m, clamp(-cam.y * 0.012, -m, m) - m, W + 2 * m, H + 2 * m);
    else { g.fillStyle = `hsl(${P.hue},40%,5%)`; g.fillRect(0, 0, W, H); }
    if (!this.tiles) { this.tiles = [bakeStarTile(11, 1024, 1300, 0), bakeStarTile(23, 1024, 420, 1)].map(c => g.createPattern(c, 'repeat')); }
    g.globalAlpha = (1 - warp * 0.7) * Math.min(1, L.stars) * (1 - 0.45 * fog);
    this.fillPattern(g, this.tiles[0], 1, -cam.x * b * 0.05, -cam.y * b * 0.05);
    this.fillPattern(g, this.tiles[1], 1, -cam.x * b * 0.12, -cam.y * b * 0.12);
    // twinkling stars; in a jump they draw out into lines along the heading
    const Wv = W * 1.2, Hv = H * 1.2, wc = Math.cos(this.warpAng), ws = Math.sin(this.warpAng), fl = flare();
    let col = -1;
    for (const s of P.stars) {
      const x = mod(s.x * Wv - cam.x * b * s.par, Wv) - W * 0.1, y = mod(s.y * Hv - cam.y * b * s.par, Hv) - H * 0.1;
      const tw = 0.62 + 0.38 * Math.sin(t * s.sp + s.tw);
      g.globalAlpha = s.b * tw;
      if (s.c !== col) { col = s.c; g.fillStyle = g.strokeStyle = P.starCols[col]; }
      if (warp > 0.04) {
        const len = warp * warp * (60 + s.par * 900);
        g.lineWidth = s.s * 0.9; g.beginPath(); g.moveTo(x + wc * len * 0.2, y + ws * len * 0.2); g.lineTo(x - wc * len, y - ws * len); g.stroke();
      } else if (s.big) { const r = s.s * (3.2 + tw * 2.2); g.drawImage(fl, x - r, y - r, r * 2, r * 2); }
      else g.fillRect(x, y, s.s, s.s);
    }
    g.globalAlpha = 1;
    if (!P.ready) return;
    // nebula, far layer
    g.globalCompositeOperation = 'lighter';
    const fin = smooth(0, 1.4, t - P.readyT), kn = L.neb * (1 + 0.45 * fog);      // clouds fade in when their bake lands
    g.globalAlpha = Math.min(0.95, 0.56 * kn) * fin; this.fillPattern(g, P.patA, 3.3 * zs, -cam.x * b * 0.05 / 3.3, -cam.y * b * 0.05 / 3.3);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    // far-off worlds, lit by this system's sun, sunk into the haze
    const sunx = this.wx(0), suny = this.wy(0);
    for (const bd of P.bodies) {
      const r = bd.r * (H / 900), x = bd.fx * W - cam.x * b * bd.par, y = bd.fy * H - cam.y * b * bd.par;
      if (x < -r * 1.2 || x > W + r * 1.2 || y < -r * 1.2 || y > H + r * 1.2) continue;
      g.save(); g.translate(x, y); g.rotate(Math.atan2(suny - y, sunx - x) - BAKED_LIGHT); g.globalAlpha = bd.a * smooth(0, 2, t - bd.t0) * (1 - 0.5 * fog);
      g.drawImage(bd.img, -r * 1.1, -r * 1.1, r * 2.2, r * 2.2); g.restore();
    }
    // nebula, near layer, then dust
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = Math.min(0.8, 0.36 * kn) * fin; this.fillPattern(g, P.patB, 3.1 * zs, -cam.x * b * 0.1 / 3.1, -cam.y * b * 0.1 / 3.1);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = Math.min(1, 0.8 * L.dust) * fin; this.fillPattern(g, P.patD, 6.2 * zs, -cam.x * b * 0.16 / 6.2, -cam.y * b * 0.16 / 6.2);
    g.globalAlpha = 1;
    // a comet on its slow way round, tail away from the sun
    const c = P.comet;
    if (c) {
      const par = 0.3, wxm = mod(c.x + Math.cos(c.a) * c.v * t + 7000, 14000) - 7000, wym = mod(c.y + Math.sin(c.a) * c.v * t + 5000, 10000) - 5000;
      const x = W / 2 + (wxm - cam.x) * b * par, y = H / 2 + (wym - cam.y) * b * par;
      if (x > -300 && x < W + 300 && y > -300 && y < H + 300) {
        g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, y); g.rotate(Math.atan2(-wym, -wxm)); g.globalAlpha = 0.75;
        g.drawImage(comet(), -232, -24, 256, 48); g.restore();
      }
    }
    // and now and then a shooting star
    this.shootT -= dt;
    if (this.shootT <= 0) { this.shootT = 7 + Math.random() * 16; const a = Math.PI * (0.15 + Math.random() * 0.25) * (Math.random() < 0.5 ? 1 : -1) + (Math.random() < 0.5 ? 0 : Math.PI); this.shoot = { x: Math.random() * W, y: Math.random() * H * 0.7, a, t: 0, T: 0.5 + Math.random() * 0.4, v: 700 + Math.random() * 600 }; }
    const ss = this.shoot;
    if (ss) {
      ss.t += dt; const f = ss.t / ss.T;
      if (f >= 1) this.shoot = null;
      else {
        const hx = ss.x + Math.cos(ss.a) * ss.v * ss.t, hy = ss.y + Math.sin(ss.a) * ss.v * ss.t, L = 110 * Math.sin(f * Math.PI);
        const gr = g.createLinearGradient(hx, hy, hx - Math.cos(ss.a) * L, hy - Math.sin(ss.a) * L);
        gr.addColorStop(0, `rgba(255,255,255,${0.8 * Math.sin(f * Math.PI)})`); gr.addColorStop(1, 'rgba(180,210,255,0)');
        g.strokeStyle = gr; g.lineWidth = 1.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx - Math.cos(ss.a) * L, hy - Math.sin(ss.a) * L); g.stroke();
      }
    }
  }
  // dust rushing past in front of everything: the cheapest way to feel speed
  drawMotes(g, dt) {
    const { W, H } = this, cam = this.cam, z = cam.z;
    if (!this.motes) { const rng = mulberry(404); this.motes = Array.from({ length: 64 }, () => ({ x: rng(), y: rng(), d: 1.15 + rng() * 0.5, a: 0.1 + rng() * 0.22 })); }
    const vx = clamp(this.camV.x * z * 0.028, -46, 46), vy = clamp(this.camV.y * z * 0.028, -46, 46), Wm = W + 120, Hm = H + 120;
    g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgb(200,220,255)'; g.lineCap = 'round'; g.lineWidth = 1.2;
    for (let pass = 0; pass < 2; pass++) {
      g.globalAlpha = pass ? 0.22 : 0.1; g.beginPath();
      for (const m of this.motes) {
        if ((m.a > 0.2) !== !!pass) continue;
        const x = mod(m.x * Wm - cam.x * z * m.d, Wm) - 60, y = mod(m.y * Hm - cam.y * z * m.d, Hm) - 60;
        g.moveTo(x, y); g.lineTo(x - vx * m.d - 0.6, y - vy * m.d);
      }
      g.stroke();
    }
    g.restore();
  }

  // ---------------------------------------------------------------- sun, belt, jump points, planets
  sunSprite(sys) {
    const keys = this.starKeys(sys), k = this.assets.pick(keys);
    if (!k) return null;
    if (k === keys[0]) return this.assets.img[k];
    // the right painting is missing: recolour the yellow sun to this star's hue
    const key = k + sys.star; let c = this.tintCache.get(key);
    if (!c) {
      const im = this.assets.img[k]; c = mkCanvas(im.width, im.height); const g = c.getContext('2d');
      g.drawImage(im, 0, 0); g.globalCompositeOperation = 'color'; g.fillStyle = sys.star; g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'destination-in'; g.drawImage(im, 0, 0);
      this.tintCache.set(key, c);
    }
    return c;
  }
  drawSun(g, V, z) {
    const sys = V.sys, x = this.wx(0), y = this.wy(0), r = 105 * sys.starSize * z, t = this.t, { W, H } = this;
    if (x < -r * 8 || x > W + r * 8 || y < -r * 8 || y > H + r * 8) return;
    const rgb = hex2rgb(sys.star), gl = glow(rgb);
    g.save(); g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.5; g.drawImage(gl, x - r * 7.5, y - r * 7.5, r * 15, r * 15);
    g.globalAlpha = 0.5; g.drawImage(gl, x - r * 3, y - r * 3, r * 6, r * 6);
    const ry = rays();
    for (let i = 0; i < 2; i++) {
      const s = r * (3.3 + 0.35 * Math.sin(t * 0.5 + i * 2)) * (i ? 0.8 : 1);
      g.save(); g.translate(x, y); g.rotate(t * 0.02 * (i ? -1.4 : 1) + i); g.globalAlpha = 0.34; g.drawImage(ry, -s, -s, s * 2, s * 2); g.restore();
    }
    g.globalAlpha = 1;
    const spr = this.sunSprite(sys);
    if (spr) { g.save(); g.translate(x, y); g.rotate(t * 0.008); g.drawImage(spr, -r * 1.4, -r * 1.4, r * 2.8, r * 2.8); g.restore(); }
    else {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, '#fffdf4'); gr.addColorStop(0.3, sys.star); gr.addColorStop(0.85, sys.star + 'aa'); gr.addColorStop(1, sys.star + '00');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    // a lens flare through the middle of the frame while the star is in view
    if (x > 0 && x < W && y > 0 && y < H) {
      const cx = W / 2, cy = H / 2;
      for (const [f, s, a] of [[0.35, 26, 0.10], [0.62, 60, 0.07], [1.35, 40, 0.08], [1.8, 90, 0.05]]) {
        const fx = x + (cx - x) * f * 1.3, fy = y + (cy - y) * f * 1.3;
        g.globalAlpha = a * 1.6; g.drawImage(gl, fx - s, fy - s, s * 2, s * 2);
      }
    }
    g.restore();
  }
  // Rocks in the play plane (the sim's S.rocks: they stop shots and ships go round them). Drawn as the painting is, full size and unhazed, on a
  // soft shadow, so they read as solid and near; the belt's small blued rocks below them are scenery. A hit lights the rock for a moment.
  rockLit(v) {
    const base = v % 3, key = this.assets.pick(['asteroid_' + base]), src = key ? this.assets.img[key] : null, slot = this.rockLits[v];
    if (slot && slot.src === src) return slot.c;
    const N = 256, c = mkCanvas(N), g = c.getContext('2d');
    if (v >= 3) { g.translate(N, 0); g.scale(-1, 1); }
    g.drawImage(src || bakeRock(base + 1, N), 0, 0, N, N);
    this.rockLits[v] = { src, c }; return c;
  }
  drawRocks(g, V, z) {
    const rocks = V.rocks; if (!rocks || !rocks.length) return;
    const { W, H, dpr } = this, t = this.t, dark = glow('0,0,0');
    for (const k of rocks) {
      const x = this.wx(k.x), y = this.wy(k.y), s = k.r * z / 0.86, m = s * 1.5;
      if (x < -m || x > W + m || y < -m || y > H + m) continue;
      const away = Math.atan2(k.y, k.x);      // the shadow falls away from the sun
      g.globalAlpha = 0.5; g.drawImage(dark, x + Math.cos(away) * s * 0.22 - s * 1.35, y + Math.sin(away) * s * 0.22 - s * 1.35, s * 2.7, s * 2.7); g.globalAlpha = 1;
      const rot = Math.atan2(-k.y, -k.x) - (k.v >= 3 ? -Math.PI * 0.25 : BAKED_LIGHT) + ((k.rot % 1) - 0.5) * 0.7, c = Math.cos(rot) * dpr, sn = Math.sin(rot) * dpr;
      g.setTransform(c, sn, -sn, c, x * dpr, y * dpr);
      g.drawImage(this.rockLit(k.v), -s, -s, s * 2, s * 2);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      { const lit = Math.atan2(-k.y, -k.x), rr = k.r * z; g.strokeStyle = 'rgba(255,214,170,0.34)'; g.lineWidth = Math.max(1, 1.6 * z); g.beginPath(); g.arc(x, y, rr, lit - 1.15, lit + 1.15); g.stroke(); }      // sunlight on the near edge
      const fl = this.rockFlash.get(k.id);
      if (fl) { const a = 1 - (t - fl.t) / 0.3; if (a <= 0) this.rockFlash.delete(k.id); else { const q = 46 * z + 10; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * 0.7; g.drawImage(glow(fl.rgb), this.wx(fl.x) - q, this.wy(fl.y) - q, q * 2, q * 2); g.restore(); } }
    }
  }
  // Asteroids sit below the play plane (they slide a little slower than the ships do, and are
  // dimmed and blued like things seen through distance), so nobody expects to hit one.
  drawBelt(g, V, z) {
    const P = V.pack, { W, H, dpr } = this, cam = this.cam, t = this.t, cx = this.cx, cy = this.cy;
    if (!P.rocks.length) return;
    const bl = P.belt, real = !!(V.rocks && V.rocks.length);
    if (bl) {
      // the belt's dust: two soft arcs of light
      const par = 0.82, sx = cx + (0 - cam.x) * z * par, sy = cy + (0 - cam.y) * z * par, r = bl.r * z * par;
      if (Math.abs(Math.hypot(W / 2 - sx, H / 2 - sy) - r) < Math.hypot(W, H) / 2 + bl.w * z) {
        g.save(); g.globalCompositeOperation = 'lighter';
        g.strokeStyle = 'rgba(195,175,155,0.0075)'; g.beginPath(); g.arc(sx, sy, r, 0, TAU);
        for (let i = 0; i < 9; i++) { g.lineWidth = bl.w * (3 - i * 0.32) * z * par; g.stroke(); }        // nine faint passes: no edge to see
        g.restore();
      }
    }
    for (const k of P.rocks) {
      let x, y;
      if (k.belt) { const a = k.a + t * bl.spin * (bl.r / k.r); x = Math.cos(a) * k.r; y = Math.sin(a) * k.r; } else { x = k.x; y = k.y; }
      const zz = z * k.par, sx = cx + (x - cam.x) * zz, sy = cy + (y - cam.y) * zz, s = Math.max(1.2, (real ? Math.min(k.size, 13) : k.size) * zz);      // (where the system has rocks in the play plane, the scenery below them is gravel: nothing a ship might take for cover)
      if (sx < -s || sx > W + s || sy < -s || sy > H + s) continue;
      const rot = Math.atan2(-y, -x) - (k.v >= 3 ? -Math.PI * 0.25 : BAKED_LIGHT) + k.rot, c = Math.cos(rot) * dpr, sn = Math.sin(rot) * dpr;
      g.setTransform(c, sn, -sn, c, sx * dpr, sy * dpr);
      g.drawImage(this.rockImage(k.v), -s, -s, s * 2, s * 2);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  // Chapter one of the story. The Far Gate: a great ring at the edge of its system, lit on the
  // inbound side only (the look of the Rift in the crossing, built in steel). And what is left when
  // a Notice is broken: the white hull dead and turning, salvage boats coming in.
  gatePos(V, S) {
    { const G = S.story2 && S.story2.R && S.story2.R.gate; if (G && G.sys != null && G.x != null) return G.sys === V.sys.id ? { x: G.x, y: G.y, ang: Math.atan2(G.y, G.x) } : null; }      // the story's own record of the Gate (its lighthouse stands beside it)
    const st = S.story2 || {}, sid = st.gateSys != null ? st.gateSys : st.gate && st.gate.sys != null ? st.gate.sys : st.farGate != null ? (st.farGate.sys != null ? st.farGate.sys : st.farGate) : this.gate && this.gate.gal === S.gal ? this.gate.sys : V.sys.farGate || V.sys.gate ? V.sys.id : null;
    if (sid !== V.sys.id) return null;
    if (st.gate && st.gate.x != null) return st.gate;
    let a = (h32(V.sys.id * 911 + 7) % 628) / 100; for (let i = 0; i < 12 && V.pack.jps.some(j => Math.abs(((j.ang - a) % TAU + TAU * 1.5) % TAU - Math.PI) < 0.5); i++) a += 0.52;
    return { x: Math.cos(a) * SYSTEM_RADIUS * 0.86, y: Math.sin(a) * SYSTEM_RADIUS * 0.86, ang: a };
  }
  drawStory(g, V, z, S) {
    const t = this.t, gp = V.live ? this.gatePos(V, S) : null;
    // landmarks: the lighthouses at a capital's jump points and by the Far Gate (sys.landmarks), at their size, lamps sweeping
    if (V.live) { const L = V.sys.landmarks || [];
      for (const l of L) { const b = l.big && this.bigFor(l.big, l.diameter, h32(((l.x | 0) * 31 + (l.y | 0)) | 0)), x = this.wx(l.x), y = this.wy(l.y), r = b ? b.R * z : 0; if (!b || !b.ready || x < -r * 6 || x > this.W + r * 6 || y < -r * 6 || y > this.H + r * 6) continue; this.drawBig(g, { x: l.x, y: l.y, seed: h32(l.x | 0) }, b, V, x, y, r); }
      if (gp && !L.some(l => l.gate)) { const b = this.bigFor('bigstation_relay_0', null, 7); if (b && b.ready) { const off = { x: gp.x - Math.cos((gp.ang || 0) + 1.2) * 620, y: gp.y - Math.sin((gp.ang || 0) + 1.2) * 620, seed: 7 }; this.drawBig(g, off, b, V, this.wx(off.x), this.wy(off.y), b.R * z); } }      // an older save: the sim put no light by the Gate
    }
    if (gp) {
      const x = this.wx(gp.x), y = this.wy(gp.y), r = 330 * z, inw = Math.atan2(-gp.y, -gp.x);
      if (x > -r * 2 && x < this.W + r * 2 && y > -r * 2 && y < this.H + r * 2) {
        g.save(); g.translate(x, y); g.rotate(inw + Math.PI / 2); g.scale(1, 0.5);       // seen at a slant
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5; g.drawImage(glow('170,130,255'), -r * 1.5, -r * 1.5, r * 3, r * 3); g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(4,2,12,0.92)'; g.beginPath(); g.arc(0, 0, r * 0.9, 0, TAU); g.fill();
        g.globalCompositeOperation = 'lighter'; const vx = vortex(); for (let i = 0; i < 2; i++) { g.save(); g.rotate(t * (0.4 + i * 0.3) * (i ? -1 : 1)); if (i) g.scale(-1, 1); g.globalAlpha = 0.5 - i * 0.15; const sz = r * (0.95 - i * 0.3); g.drawImage(vx, -sz, -sz, sz * 2, sz * 2); g.restore(); }
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.strokeStyle = '#3a4252'; g.lineWidth = Math.max(3, r * 0.11); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); g.strokeStyle = '#8f9bb0'; g.lineWidth = Math.max(1, r * 0.025); g.beginPath(); g.arc(0, 0, r * 1.05, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, r * 0.95, 0, TAU); g.stroke();
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.fillStyle = '#586274'; g.save(); g.rotate(a); g.fillRect(r * 0.94, -r * 0.035, r * 0.12, r * 0.07); g.restore(); }
        g.globalCompositeOperation = 'lighter'; Object.values(GOVS).slice(0, 5).forEach((gv, i) => { const a0 = i / 5 * TAU + t * 0.1; g.strokeStyle = `rgba(${hex2rgb(gv.color)},0.8)`; g.lineWidth = Math.max(1.5, r * 0.03); g.beginPath(); g.arc(0, 0, r, a0, a0 + TAU / 5 * 0.6); g.stroke(); });
        // running lights that only ever run one way: in
        for (let i = 0; i < 5; i++) { const ph = (t * 0.5 + i / 5) % 1, yy = lerp(-r * 2.4, -r * 0.2, ph); g.globalAlpha = Math.sin(ph * Math.PI) * 0.9; for (const sx of [-1, 1]) g.drawImage(glow('255,200,120'), sx * r * 0.5 - r * 0.07, yy * 2 - r * 0.07, r * 0.14, r * 0.14); }
        g.restore();
      }
    }
    for (const w of this.wrecks) {
      if (w.sys !== V.sys.id || !V.live) continue; const age = t - w.t0, x = this.wx(w.x), y = this.wy(w.y), sh = SHIPS[w.type] || NOSHIP, len = sh.len * z * 1.55 * this.boost, spr = this.shipSprite(w.type, 'trader');
      g.save(); g.translate(x, y); g.rotate(w.ang + age * 0.06); g.globalAlpha = 0.95; g.drawImage(this.shipWhite(spr), -len / 2, -len / 2, len, len); g.globalAlpha = 0.6; g.drawImage(this.shipDark(spr), -len / 2, -len / 2, len, len); g.restore();
      g.save(); g.globalAlpha = 0.9; g.drawImage(glow('0,0,0'), x - len * 0.3, y - len * 0.3, len * 0.45, len * 0.45); g.drawImage(glow('0,0,0'), x + len * 0.02, y - len * 0.05, len * 0.38, len * 0.38); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 + 0.3 * Math.sin(t * 5); g.drawImage(glow('255,120,50'), x - len * 0.14, y - len * 0.14, len * 0.16, len * 0.16); g.restore();
      if (this.slow === 1 && Math.random() < 0.05) this.smoke(w.x + (Math.random() - 0.5) * sh.len * 0.5, w.y + (Math.random() - 0.5) * sh.len * 0.5, sh.len * 0.1, 1.6, 0, -8, 0.3);
      // salvage boats: small lights coming in from all sides and settling on her
      g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 4; i++) { const f = clamp((age - 3 - i * 1.6) / 6, 0, 1), e2 = 1 - (1 - f) * (1 - f), an = i * 1.7 + 0.4, d = lerp(900, sh.len * 0.6, e2) * z, bx = x + Math.cos(an) * d, by = y + Math.sin(an) * d * 0.8, r = Math.max(3, 9 * z); if (f <= 0) continue; g.globalAlpha = 0.9; g.drawImage(glow('255,210,140'), bx - r, by - r, r * 2, r * 2); g.fillStyle = '#e8dcc0'; g.fillRect(bx - 1.5, by - 1.5, 3, 3); if (f >= 1 && Math.sin(t * 20 + i * 5) > 0.8) { g.drawImage(glow('200,230,255'), bx - r * 1.5, by - r * 1.5, r * 3, r * 3); } } g.restore();
    }
    if (this.wrecks.length > 3) this.wrecks.shift();
  }
  drawJumpPoints(g, V, z) {
    const next = V.live && V.ap.route && V.ap.route.length ? V.ap.route[0] : null, vx = vortex(), t = this.t;
    for (const jp of V.pack.jps) {
      const x = this.wx(jp.x), y = this.wy(jp.y), r = 150 * z;
      if (x < -r * 2 || x > this.W + r * 2 || y < -r * 2 || y > this.H + r * 2) continue;
      const hot = jp.to === next ? 1 : 0, pulse = 1 + hot * 0.12 * Math.sin(t * 3);
      g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, y);
      g.globalAlpha = 0.6 + hot * 0.4; g.rotate(t * 0.35); g.drawImage(vx, -r * pulse, -r * pulse, r * 2 * pulse, r * 2 * pulse);
      g.globalAlpha = 0.4 + hot * 0.3; g.rotate(-t * 0.8); g.scale(-1, 1); g.drawImage(vx, -r * 0.62, -r * 0.62, r * 1.24, r * 1.24);
      g.restore();
    }
  }
  drawPlanet(g, p, V, z) {
    const big = this.bigOf(p, V.sys), x = this.wx(p.x), y = this.wy(p.y), r = (big && big.ready ? big.R : p.size) * z;
    if (x < -r * 3 || x > this.W + r * 3 || y < -r * 3 || y > this.H + r * 3) return;
    const sunA = Math.atan2(-p.y, -p.x); // towards the star
    const pi = this.planetImage(p);
    if (big && big.ready) return this.drawBig(g, p, big, V, x, y, r);
    if (p.type === 'station') {
      const yard = pi && pi.key === 'station_2', k = pi && pi.key === 'station_1' ? 1.1 : 1;
      g.save(); g.translate(x, y); g.rotate(yard ? (p.seed % 628) / 100 + Math.sin(this.t * 0.02) * 0.06 : this.t * 0.05 + p.seed);
      if (pi) { const im = this.assets.mip(pi.key, r * 2 * this.dpr) || pi.im; g.drawImage(im, -r * k, -r * k, r * 2 * k, r * 2 * k); } else this.drawStationVector(g, r);
      g.restore();
      // docking lights
      const bl = (Math.sin(this.t * 2.2 + p.seed) > 0.7) ? 0.9 : 0.15;
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = bl; g.drawImage(glow('255,90,70'), x - r * 0.2, y - r * 0.2, r * 0.4, r * 0.4); g.restore();
      if (this.noticeOf(p, V)) { g.save(); g.strokeStyle = `rgba(255,255,255,${0.75 + 0.2 * Math.sin(this.t * 1.2)})`; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, r * 1.25, 0, TAU); g.stroke(); g.restore(); }
      return;
    }
    const atmo = ATMO[p.type] || ATMO.barren, rings = p.type === 'gas' && p.seed % 2 === 0 && !pi.ringed;
    g.save(); g.translate(x, y);
    // a soft halo of scattered light
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.2; g.drawImage(glow(`${atmo[0]},${atmo[1]},${atmo[2]}`), -r * 1.7, -r * 1.7, r * 3.4, r * 3.4);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    if (rings) this.drawRingHalf(g, r, sunA, false);
    // paintings keyed off black can be see-through on the night side: put the night back
    if (pi.key) { g.fillStyle = '#04050b'; g.beginPath(); g.arc(0, 0, r * 0.985, 0, TAU); g.fill(); }
    g.save(); g.rotate(sunA - BAKED_LIGHT);
    const im = pi.key ? (this.assets.mip(pi.key, r * 2 * pi.s * this.dpr) || pi.im) : pi.im, hgt = r * 2 * pi.s, wid = hgt * (pi.im.width / pi.im.height);
    g.drawImage(im, -wid / 2 - pi.ox * wid, -hgt / 2 - pi.oy * hgt, wid, hgt);
    g.restore();
    if (rings) this.drawRingHalf(g, r, sunA, true);
    { // a world under Notice wears a thin white ring; its night side shows its cities, and when it is cleared they go out in a sweep
      const nt = this.noticeOf(p, V), cl = this.cleared.get(p.id);
      if (nt || cl != null) {
        const out = cl != null ? clamp((this.t - cl) / 7, 0, 1) : 0, rn = mulberry(p.seed ^ 0x77), na = sunA + Math.PI;
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 46; i++) { const a = na + (rn() - 0.5) * 2.2, d = Math.sqrt(rn()) * 0.86, lx = Math.cos(a) * d, ly = Math.sin(a) * d, sw = (lx * Math.cos(na + 0.6) + ly * Math.sin(na + 0.6)) * 0.5 + 0.5, tw = rn(); if (sw < out * 1.15 - 0.05) continue; const q = Math.max(1.2, r * (0.012 + tw * 0.014)); g.globalAlpha = (0.55 + 0.35 * Math.sin(this.t * (1 + tw * 2) + i)) * clamp((sw - out * 1.15 + 0.05) * 12, 0, 1); g.drawImage(glow('255,214,150'), lx * r - q * 2, ly * r - q * 2, q * 4, q * 4); }
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
        if (nt && nt.pad) { const pa = (p.seed % 628) / 100, px = Math.cos(pa) * r * 0.55, py = Math.sin(pa) * r * 0.55, pr = Math.max(9, r * 0.2); g.strokeStyle = `rgba(255,255,255,${0.8 + 0.2 * Math.sin(this.t * 1.2)})`; g.lineWidth = 1.4; g.beginPath(); g.arc(px, py, pr, 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(px - 1.5, py - 1.5, 3, 3); }      // the Notice is on the pad, not the world
        else if (nt) { g.strokeStyle = `rgba(255,255,255,${0.75 + 0.2 * Math.sin(this.t * 1.2)})`; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, r * 1.16, 0, TAU); g.stroke(); }
        else { g.strokeStyle = 'rgba(190,195,205,0.3)'; g.lineWidth = 1; g.setLineDash([2, 6]); g.beginPath(); g.arc(0, 0, r * 1.16, 0, TAU); g.stroke(); g.setLineDash([]); }
      }
    }
    // the state of the place, in light: a closed port ringed in red, quarantine in a sick green,
    // a tributary in gold, a festival in sparks, a blockade in a hard red pulse
    const t = this.t, ev = this.evAt.get(p.id);
    if (r > 12 && (p.closed || p.plague || p.tribute || ev)) {
      g.lineWidth = Math.max(1, r * 0.012);
      if (p.plague || ev === 'outbreak') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.16 + 0.08 * Math.sin(t * 1.3 + p.seed); g.drawImage(glow('150,210,90'), -r * 1.6, -r * 1.6, r * 3.2, r * 3.2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
      if (p.closed || ev === 'blockade') { const a = ev === 'blockade' ? 0.35 + 0.25 * Math.sin(t * 3) : 0.45; g.strokeStyle = `rgba(255,106,90,${a})`; g.setLineDash([r * 0.14, r * 0.1]); g.lineDashOffset = -t * r * 0.05; g.beginPath(); g.arc(0, 0, r * 1.2, 0, TAU); g.stroke(); g.setLineDash([]); }
      if (p.tribute) { g.strokeStyle = 'rgba(255,217,138,0.5)'; g.beginPath(); g.arc(0, 0, r * 1.12, 0, TAU); g.stroke(); }
      if (ev === 'festival' || ev === 'boom') {
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 9; i++) { const a = i * 0.7 + p.seed + t * 0.05, tw = Math.max(0, Math.sin(t * (1.5 + i * 0.37) + i * 2.1)), q = Math.max(2, r * 0.05) * (0.6 + tw); g.globalAlpha = tw * 0.9; g.drawImage(glow(ev === 'boom' ? '255,200,120' : ['255,120,160', '255,220,120', '120,220,255'][i % 3]), Math.cos(a) * r * 1.08 - q, Math.sin(a) * r * 1.08 - q, q * 2, q * 2); }
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      }
    }
    g.restore();
  }
  // is this world under Notice? From the fx seen, or from the story's own state if it is on S
  noticeOf(p, V) {
    let n = this.notices.get(p.id) || this.notices.get(p.name) || null;
    const st = this.story2; if (!n && st) { const ns = st.notices || st.notice; const one = Array.isArray(ns) ? ns.find(q => q && (q.world === p.id || q.world === p.name)) : ns && (ns.world === p.id || ns.world === p.name) ? ns : null; if (one) n = one; }
    if (n && n.until != null && V.now > n.until + 2) return null;
    return n;
  }
  // A great station at its real size: the painting with the sun on it and its shadow thrown away from
  // the star, running lights at the docks and the far tips, windows that glint (more on the night
  // side), lighters going between the lighter points and the docks, a Notice ring if it is under one,
  // and for the lighthouse a lamp that sweeps.
  drawBig(g, p, b, V, x, y, r) {
    const t = this.t, D = r * 2, sunA = Math.atan2(-p.y, -p.x), rel = sunA - b.rot, im = this.bigShaded(b.key, D * this.dpr, rel) || this.assets.img[b.key], bm = this.bigMap(b.key), dpx = Math.max(2, r * 0.016);
    g.save(); g.translate(x, y);
    g.globalAlpha = 0.55; g.drawImage(glow('0,0,0'), -r * 1.12 - Math.cos(sunA) * r * 0.1, -r * 1.12 - Math.sin(sunA) * r * 0.1, r * 2.24, r * 2.24); g.globalAlpha = 1;      // it has weight: a soft shadow thrown away from the star
    g.save(); g.rotate(b.rot); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(im, -r, -r, D, D);
    g.globalCompositeOperation = 'lighter';
    const dark = (u, v) => clamp(0.5 - (u * Math.cos(rel) + v * Math.sin(rel)) * 1.4, 0, 1);      // 0 on the sunward side, 1 on the far side
    if (bm) {
      bm.glints.forEach((q, i) => { const tw = Math.pow(Math.max(0, Math.sin(t * (0.35 + q.s * 0.8) + i * 2.1)), 5) * (0.35 + 0.65 * dark(q.x, q.y)); if (tw < 0.05) return; const q2 = dpx * (1.2 + q.s); g.globalAlpha = tw; g.drawImage(glow(q.s > 0.8 ? '190,225,255' : '255,232,180'), q.x * D - q2 * 2, q.y * D - q2 * 2, q2 * 4, q2 * 4); });
      bm.tips.forEach((q, i) => { const side = q.x * Math.cos(b.rot) - q.y * Math.sin(b.rot), ph = (t * 0.55 + i * 0.137) % 1, on = ph < 0.08, q2 = dpx * (on ? 2.6 : 1.4); g.globalAlpha = on ? 1 : 0.4; g.drawImage(glow(Math.abs(side) < 0.12 ? '255,250,235' : side < 0 ? '255,80,64' : '110,255,160'), q.x * D - q2, q.y * D - q2, q2 * 2, q2 * 2); });
    }
    (b.info.docks || []).forEach((q, i) => { const ph = (t * 0.7 + i * 0.37) % 1, on = ph < 0.12, q2 = dpx * (on ? 2.2 : 1.3); g.globalAlpha = on ? 1 : 0.35; g.drawImage(glow(i % 2 ? '120,255,170' : '255,190,90'), q.x * D - q2, q.y * D - q2, q2 * 2, q2 * 2); });
    // lighters: little craft between the lighter points and the docks in use (or a few docks if none are)
    const LS = b.info.lighters || [], DK = b.info.docks || [];
    if (LS.length && DK.length && r > 110) { const used = this.dockTaken && this.dockTaken.get(p), ds = used && used.size ? [...used] : [1, 3, 0].filter(j => j < DK.length), n = Math.min(6, 2 + ds.length);
      g.lineCap = 'round';
      for (let i = 0; i < n; i++) { const per = 13 + (i % 3) * 3.7, f = (t / per + i * 0.29) % 1, out = f < 0.5, k = out ? f * 2 : 2 - f * 2, e = k * k * (3 - 2 * k), A0 = LS[i % LS.length], B0 = DK[ds[i % ds.length]], bow = Math.sin(e * Math.PI) * 0.05 * (i % 2 ? 1 : -1);
        const lx = lerp(A0.x, B0.x, e) - (B0.y - A0.y) * bow, ly = lerp(A0.y, B0.y, e) + (B0.x - A0.x) * bow, dx = (B0.x - A0.x) * (out ? 1 : -1), dy = (B0.y - A0.y) * (out ? 1 : -1), dl = Math.hypot(dx, dy) || 1, al = Math.sin(k * Math.PI) * 0.9 + 0.1, q2 = Math.max(2.5, r * 0.011), tl = Math.max(5, r * 0.03);
        g.globalAlpha = al * 0.5; g.strokeStyle = 'rgb(255,214,150)'; g.lineWidth = Math.max(1, q2 * 0.5); g.beginPath(); g.moveTo(lx * D, ly * D); g.lineTo(lx * D - dx / dl * tl, ly * D - dy / dl * tl); g.stroke();
        g.globalAlpha = al; g.drawImage(glow(out ? '255,214,150' : '170,220,255'), lx * D - q2, ly * D - q2, q2 * 2, q2 * 2); }
    }
    g.restore();
    if (/relay/.test(b.key) && Number.isFinite(r)) {      // the lighthouse: a lamp that sweeps round, slowly
      g.globalCompositeOperation = 'lighter'; const a = t * 0.32 + ((p.seed | 0) % 7), ly = -0.02 * D, L = r * 6;
      for (const sd of [0, Math.PI]) { g.save(); g.translate(0, ly); g.rotate(a + sd); const gr = g.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, 'rgba(255,226,170,0.22)'); gr.addColorStop(0.35, 'rgba(255,226,170,0.07)'); gr.addColorStop(1, 'rgba(255,226,170,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -r * 0.05); g.lineTo(L, -L * 0.13); g.lineTo(L, L * 0.13); g.lineTo(0, r * 0.05); g.closePath(); g.fill(); g.restore(); }
      const pulse = 0.45 + 0.15 * Math.sin(t * 1.3); g.globalAlpha = pulse; g.drawImage(glow('255,236,190'), -r * 0.26, ly - r * 0.26, r * 0.52, r * 0.52); g.globalAlpha = 0.8; g.drawImage(glow('255,255,240'), -r * 0.07, ly - r * 0.07, r * 0.14, r * 0.14);
    }
    g.restore();
    const nt = this.noticeOf(p, V);
    if (nt) { g.save(); g.strokeStyle = `rgba(255,255,255,${0.75 + 0.2 * Math.sin(t * 1.2)})`; g.lineWidth = 1.4; g.beginPath();
      if (nt.pad && DK.length) { const q = this.bigPoint(p, b, DK[0]), pr = Math.max(10, r * 0.09); g.arc(this.wx(q.x), this.wy(q.y), pr, 0, TAU); } else g.arc(x, y, r * 1.06, 0, TAU);      // on the pad: ring the dock she would take, not the station
      g.stroke(); g.restore(); }
  }
  drawRingHalf(g, r, sunA, front) {
    g.save(); g.rotate(sunA * 0.1 + 0.4); g.scale(1, 0.28);
    for (let i = 0; i < 5; i++) { g.strokeStyle = `rgba(${230 - i * 8},${210 - i * 6},${180},${(front ? 0.5 : 0.3) - i * 0.06})`; g.lineWidth = r * (0.13 - i * 0.02); g.beginPath(); g.arc(0, 0, r * (1.42 + i * 0.15), front ? 0 : Math.PI, front ? Math.PI : TAU); g.stroke(); }
    g.restore();
  }
  drawStationVector(g, r) {
    g.save(); g.strokeStyle = '#9fb4d8'; g.fillStyle = '#2a3550'; g.lineWidth = r * 0.05;
    g.beginPath(); g.arc(0, 0, r * 0.28, 0, TAU); g.fill(); g.stroke();
    g.beginPath(); g.arc(0, 0, r * 0.7, 0, TAU); g.stroke();
    for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(r * 0.28, 0); g.lineTo(r * 0.7, 0); g.stroke(); g.fillStyle = '#6e86b8'; g.fillRect(r * 0.62, -r * 0.1, r * 0.2, r * 0.2); }
    g.restore();
  }

  // ---------------------------------------------------------------- ships
  // Ion trails: a ribbon per engine, laid down in the world, so a turn draws a curve.
  // What is drawn for a ship is not quite what the sim holds: the heading is eased (the autopilot
  // snaps), hulls that overlap are nudged apart, and idle traffic over a world takes a parking
  // slot round it. `disp` holds that per ship: { a, dx, dy }. Offsets are small next to a hull,
  // except for neutral ships parked at a world, which nobody is shooting at.
  layout(V, dt) {
    const list = this.ships = V.live && V.mode !== 'space' ? V.ents.slice() : [...V.ents, V.ship], n = list.length, t = this.t;
    const D = this.disp, len = (e) => (SHIPS[e.type] || NOSHIP).len;
    for (const e of list) {
      let d = D.get(e); if (!d) { d = { a: e.ang, dx: 0, dy: 0, tx: 0, ty: 0 }; D.set(e, d); }
      let da = ((e.ang - d.a) % TAU + TAU * 1.5) % TAU - Math.PI; if (d.slow > t) d.a += da * rate(2.6, dt); else if (Math.abs(da) > 2.6 || dt > 0.2) d.a = e.ang; else d.a += da * rate(40, dt);      // the sim turns with inertia now; this only takes the edge off a teleport
      d.tx = d.ty = 0; d.dw = 0;
    }
    // traffic idle at a great station takes its docks, in order of id, the first kept for the flagship; this.dockTaken says which are in use
    const slot = new Map(), idle = (e) => e !== V.ship && !hostile(e) && (e.escort ? V.mode === 'docked' || Math.hypot(e.vx, e.vy) < 45 : !e.target && !e.disabled && Math.hypot(e.vx, e.vy) < 45);
    this.dockTaken = new Map();
    for (const pl of V.sys.planets) { const b = this.bigOf(pl, V.sys); if (!b || !b.ready || !(b.info.docks || []).length) continue; const used = new Set([0]), DK = b.info.docks;
      const cand = list.filter(e => idle(e) && Math.hypot(e.x - pl.x, e.y - pl.y) < Math.max(pl.size * 1.3, b.R * 0.5)).sort((a, c) => (a.id || 0) - (c.id || 0));
      let j = 0; for (const e of cand) { while (used.has(j)) j++; if (j >= DK.length) break; used.add(j); slot.set(e, this.dockPose(pl, b, j)); }
      used.delete(0); this.dockTaken.set(pl, used); }
    for (let i = 0; i < n; i++) {
      const a = list[i], da = D.get(a), la = len(a), ra = la * 0.42;
      for (let k = i + 1; k < n; k++) {
        const b = list[k]; if (a.titan || b.titan) continue;      // nothing gives way to a titan: small craft pass over or under her (drawShip casts their shadow on her hull)
        const lb = len(b), rb = lb * 0.42, need = (ra + rb) * (allied(a) && allied(b) ? 1.7 : 0.95); let ox = b.x - a.x, oy = b.y - a.y, dd = Math.hypot(ox, oy);
        if (dd >= need) continue;
        if (dd < 1) { const h = ((a.id || 1) * 2.399 + (b.id || 2)) % TAU; ox = Math.cos(h); oy = Math.sin(h); dd = 1; }
        const push = (need - dd) * 0.5, wa = lb / (la + lb), wb = la / (la + lb), db = D.get(b);      // the smaller hull gives way
        da.tx -= ox / dd * push * wa * 2; da.ty -= oy / dd * push * wa * 2; db.tx += ox / dd * push * wb * 2; db.ty += oy / dd * push * wb * 2;
      }
    }
    for (const e of list) {
      const d = D.get(e), cap = e.escort ? Math.min(len(e) * 1.1, 170) : Math.min(len(e) * 0.5, 72), m = Math.hypot(d.tx, d.ty);
      if (m > cap) { d.tx *= cap / m; d.ty *= cap / m; }
      // traffic idling over a world: each ship its own slot on a slow ring round it
      const ds = slot.get(e);
      if (ds) { const w = e.escort && V.mode === 'docked' ? 1 : smooth(45, 15, Math.hypot(e.vx, e.vy)); d.tx = (ds.x - e.x) * w; d.ty = (ds.y - e.y) * w; d.dk = ds.ang; d.dw = w; }
      else if (idle(e)) for (const pl of V.sys.planets) {
        const dd = Math.hypot(e.x - pl.x, e.y - pl.y); if (dd > pl.size * (e.escort ? 1.25 : 0.8)) continue;
        const h = h32((e.id || 1) * 7919), ang = (h % 628) / 100 + t * 0.03 * ((h >> 9) & 1 ? 1 : -1), R = pl.size * (1.18 + 0.2 * ((h >> 12) % 3)) + len(e) * 0.5, w = e.escort && V.mode === 'docked' ? 1 : smooth(45, 15, Math.hypot(e.vx, e.vy));
        d.tx = (pl.x + Math.cos(ang) * R - e.x) * w; d.ty = (pl.y + Math.sin(ang) * R * 0.62 - e.y) * w; break;
      }
      if (e === V.ship && V.live && V.mode === 'space') {      // the flagship going in to a great station or just out of one: drawn towards her dock, so she comes in to it and leaves from it, not the middle of the painting
        const g0 = V.ap.goal && V.ap.goal.planet != null && Math.floor(V.ap.goal.planet / 10) === V.sys.id ? V.sys.planets[V.ap.goal.planet % 10] : null, pl = V.ap.phase === 'landing' && V.ap.pl ? V.ap.pl : this.launchT < 25 && this.launchPl && V.sys.planets.includes(this.launchPl) ? this.launchPl : g0;
        const b = pl && this.bigOf(pl, V.sys);
        if (b && b.ready && (b.info.docks || []).length) { const dp = this.dockPose(pl, b, 0), w = smooth(b.R * 1.3, b.R * 0.3, Math.hypot(e.x - pl.x, e.y - pl.y)); if (w > 0) { d.tx = (dp.x - pl.x) * w; d.ty = (dp.y - pl.y) * w; d.dk = dp.ang; d.dw = w * w; } }
      }
      const k = rate(d.slow > t ? 1.9 : 2.6, dt); d.dx = lerp(d.dx, d.tx, k); d.dy = lerp(d.dy, d.ty, k);
    }
  }
  dpos(e) { return this.disp.get(e) || { a: e.ang, dx: 0, dy: 0 }; }
  sx(e) { const d = this.disp.get(e); return this.wx(e.x + (d ? d.dx : 0)); }
  sy(e) { const d = this.disp.get(e); return this.wy(e.y + (d ? d.dy : 0)); }
  // at most three ribbons a hull: a dreadnought's twelve nozzles would rule a music stave across the sky
  trailNozzles(meta) {
    if (meta.tn) return meta.tn;
    const en = meta.engines; let tn = en;
    if (en.length > 3) { const so = en.slice().sort((a, b) => a.x - b.x), w = clamp(en.reduce((a, n) => a + n.w, 0) / 3, 0.06, 0.2), y = en.reduce((a, n) => a + n.y, 0) / en.length; tn = [so[0], { x: 0, y, w }, so[so.length - 1]].map(n => ({ x: n.x, y: n.y, w })); }
    return (meta.tn = tn);
  }
  // Ion trails: ribbons laid down in the world, so a turn draws a curve.
  updateTrails(V) {
    const tc = this.tc;
    for (const e of this.ships) {
      const sh = SHIPS[e.type] || NOSHIP, on = e.thrust > 0 && !e.disabled && !e.dead && (V.live || e !== V.ship);
      let tr = this.trails.get(e);
      if (!on) { if (tr && tr.on) { tr.on = false; tr.offAt = tc; } continue; }      // a drive throttles on and off at cruise: only a real pause breaks the ribbon
      const tn = this.trailNozzles(this.shipSprite(e.type, teamKey(e)).meta), d = this.dpos(e), L = sh.len * 1.55, ca = Math.cos(d.a), sa = Math.sin(d.a), ex = e.x + d.dx, ey = e.y + d.dy;
      if (!tr) { tr = { on: false, last: -1, pts: tn.map(() => []) }; this.trails.set(e, tr); }
      if (tr.on && tc - tr.last < 0.03) continue;
      for (let i = 0; i < tn.length; i++) {
        const n = tn[i], pts = tr.pts[i] || (tr.pts[i] = []), x = ex - sa * n.x * L - ca * n.y * L, y = ey + ca * n.x * L - sa * n.y * L, lp = pts[pts.length - 1];
        if (!Number.isFinite(x + y)) continue;      // a hull the sim has put nowhere for a tick lays no ribbon
        if (lp && Math.abs(lp.x - x) + Math.abs(lp.y - y) > 500) pts.length = 0;
        pts.push({ x, y, t: tc, brk: !tr.on && tc - (tr.offAt == null ? -9 : tr.offAt) > 0.35 });
        if (pts.length > 44) pts.shift();
      }
      tr.on = true; tr.last = tc;
    }
  }
  // Each ribbon is one smooth filled shape, wide and bright at the nozzle and drawn out to nothing,
  // with a soft glow of the same shape round it: no joints to bead, no corners to kink.
  drawTrails(g, V, z) {
    const tc = this.tc, MAX = 1.25, X = this.rx || (this.rx = new Float32Array(200)), Y = this.ry || (this.ry = new Float32Array(200)), F = this.rf || (this.rf = new Float32Array(200));
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const e of this.ships) {
      const tr = this.trails.get(e); if (!tr || e.owner === true || e.drone) continue;
      const sh = SHIPS[e.type] || NOSHIP, tn = this.trailNozzles(this.shipSprite(e.type, teamKey(e)).meta), rgb = ENGINE[teamKey(e)] || ENGINE.trader, d = this.dpos(e), L = sh.len * 1.55 * this.boost;
      const ca = Math.cos(d.a), sa = Math.sin(d.a), burst = e.burst ? 1.5 : 1, ex = e.x + d.dx, ey = e.y + d.dy, lit = tr.on || tc - (tr.offAt == null ? -9 : tr.offAt) < 0.35;
      for (let i = 0; i < tr.pts.length; i++) {
        const pts = tr.pts[i], n = tn[i]; if (!n) continue;
        while (pts.length && tc - pts[0].t > MAX) pts.shift();
        const np = pts[pts.length - 1]; if (!np) continue;
        const hx = ex - sa * n.x * L - ca * n.y * L, hy = ey + ca * n.x * L - sa * n.y * L;
        if (Math.abs(np.x - hx) + Math.abs(np.y - hy) > 600) { pts.length = 0; continue; }      // the ship has been moved (a jump, a launch): no ribbon across the system
        // the centre line, newest first: the nozzle, then the laid points back to the last break
        let m = 0;
        if (lit) { X[0] = this.wx(hx); Y[0] = this.wy(hy); F[0] = 1; m = 1; }
        for (let j = pts.length - 1; j >= 0 && m < 60; j--) { const p = pts[j], f = 1 - (tc - p.t) / MAX; if (f <= 0) break; if (m === 0 && !lit && p.brk) break; X[m] = this.wx(p.x); Y[m] = this.wy(p.y); F[m] = f; m++; if (p.brk) break; }
        if (m < 3) continue;
        // the autopilot's path has corners in it: relax the line (the nozzle end stays put), then
        for (let pass = 0; pass < 4; pass++) { let px = X[0], py = Y[0]; for (let q = 1; q < m - 1; q++) { const cx0 = X[q], cy0 = Y[q], k = Math.min(1, q / 3); X[q] = lerp(cx0, (px + 2 * cx0 + X[q + 1]) / 4, k); Y[q] = lerp(cy0, (py + 2 * cy0 + Y[q + 1]) / 4, k); px = cx0; py = cy0; } }
        // round the corners (two passes of corner-cutting), in place from the back
        for (let pass = 0; pass < 2 && m * 2 < 190; pass++) {
          const k = m; for (let q = k - 1; q >= 1; q--) { const ax = X[q - 1], ay = Y[q - 1], af = F[q - 1], bx = X[q], by = Y[q], bf = F[q]; X[q * 2] = ax * 0.25 + bx * 0.75; Y[q * 2] = ay * 0.25 + by * 0.75; F[q * 2] = af * 0.25 + bf * 0.75; X[q * 2 - 1] = ax * 0.75 + bx * 0.25; Y[q * 2 - 1] = ay * 0.75 + by * 0.25; F[q * 2 - 1] = af * 0.75 + bf * 0.25; }
          m = k * 2 - 1;
        }
        const w0 = Math.max(1.4, n.w * L * z * 0.5) * burst, tx = X[m - 1], ty = Y[m - 1];
        if (!(Math.abs(tx - X[0]) + Math.abs(ty - Y[0]) >= 3)) continue;      // (also false for NaN: a non-finite ribbon is not drawn)
        for (let pass = 0; pass < 2; pass++) {
          const wide = pass ? 1 : 3.2, gr = g.createLinearGradient(X[0], Y[0], tx, ty);
          gr.addColorStop(0, `rgba(${rgb},${pass ? 0.62 : 0.14})`); gr.addColorStop(0.5, `rgba(${rgb},${pass ? 0.2 : 0.05})`); gr.addColorStop(1, `rgba(${rgb},0)`);
          g.fillStyle = gr; g.beginPath();
          for (let side = 1; side >= -1; side -= 2) for (let q0 = 0; q0 < m; q0++) {
            const q = side > 0 ? q0 : m - 1 - q0, a = q > 0 ? q - 1 : 0, b = q < m - 1 ? q + 1 : m - 1; let nx = -(Y[b] - Y[a]), ny = X[b] - X[a]; const nl = Math.hypot(nx, ny) || 1;
            const f = (F[q] - F[m - 1]) / Math.max(0.001, F[0] - F[m - 1]), hw = w0 * wide * (0.12 + 0.88 * f * f) * 0.5 * side;
            const x = X[q] + nx / nl * hw, y = Y[q] + ny / nl * hw; if (side > 0 && q0 === 0) g.moveTo(x, y); else g.lineTo(x, y);
          }
          g.closePath(); g.fill();
        }
      }
    }
    g.restore();
  }
  // In port the flagship holds a berth over the lower face of the world (below it on a tall
  // screen), nose up and out, with a slow small sway: a ship at rest, not one still flying. For the
  // first second and a half she comes up to it from where she set down.
  parkPose(V) {
    const p = V.dockedAt, t = this.t, tall = (this.safe.r - this.safe.l) < (this.safe.b - this.safe.t) * 0.8, L = (SHIPS[V.ship.type] || NOSHIP).len * 1.55;
    const z = this.portZ(p), m = Math.min(this.safe.r - this.safe.l, this.safe.b - this.safe.t), want = clamp(L * z, m * 0.24, m * (tall ? 0.5 : 0.4)), fit = want / (L * z);
    const bx = p.x + p.size * (tall ? 0.08 : 0.5) + Math.sin(t * 0.21 + p.seed) * p.size * 0.02, by = p.y + p.size * (tall ? 0.6 : 0.4) + Math.cos(t * 0.17 + p.seed) * p.size * 0.015;
    const e = smooth(0, 1.6, this.dockT || 0), k = e * (2 - e);
    const big = this.bigOf(p, V.sys);
    if (big && big.ready && big.info.docks && big.info.docks.length) {      // at a great station she lies at a real dock, the first, nose in to the arm, at a size that suits the dock (a twelfth of the station or her own, whichever is larger)
      const dp = this.dockPose(p, big, 0), sc = clamp(0.085 * big.R * 2 / L, 1, 3);
      return { x: dp.x + Math.sin(t * 0.21) * 1.5, y: dp.y + Math.cos(t * 0.17) * 1, ang: dp.ang + Math.sin(t * 0.13 + p.seed) * 0.012, behind: false, fit: sc, scale: lerp(1, sc, k), alpha: 1, thrust: 0.06 * (1 - k), big, pl: p };
    }
    return { x: lerp(p.x + p.size * 0.15, bx, k), y: lerp(p.y + p.size * 0.1, by, k), ang: -Math.PI * 0.62 + Math.sin(t * 0.13 + p.seed) * 0.05 + (1 - k) * 0.9, behind: false, fit, scale: fit * (0.55 + 0.45 * k), alpha: clamp((this.docked - 0.3) * 3, 0, 1), thrust: 0.12 * (1 - k) };
  }
  portZ(p) { const sw = this.safe.r - this.safe.l, shh = this.safe.b - this.safe.t, b = this.bigOf(p, this.V.sys); return b && b.ready ? Math.min(shh * 2.1, sw * 2.3) / (2 * b.R) : Math.min(shh * 1.15, sw * 1.5) / (2 * p.size); }      // the world fills the view: wider than the frame is tall
  drawShip(g, e, V, o) {
    const sh = SHIPS[e.type] || NOSHIP, z = this.cam.z, t = this.t;
    const tp = e.titan && !o ? this.titanPose(e) : null;      // a titan coming in: still far off and high, gliding down onto the plane
    const dp = this.dpos(e), px = (o ? o.x : e.x + dp.dx) + (tp ? tp.dx : 0), py = (o ? o.y : e.y + dp.dy) + (tp ? tp.dy : 0); let ang = o ? o.ang : dp.a;
    if (!o && dp.dw > 0) ang += (mod(dp.dk - ang + Math.PI, TAU) - Math.PI) * dp.dw;      // lying at a dock
    const x = this.wx(px), y = this.wy(py);
    let len = sh.len * z * 1.55 * this.boost * (o && o.scale || 1) * (tp ? 1 + 0.32 * tp.h : 1);
    if (x < -len || x > this.W + len || y < -len || y > this.H + len) return;
    if (e.can) return this.drawCan(g, e, x, y, z, V);
    if (e.drone || e.type === 'drone' || e.role === 'drone' || e.swarm) return this.drawDrone(g, e, x, y, z);
    const owner = e.owner === true, refugee = !o && (e.refugee || e.role === 'refugee' || this.refugee.has(e)); if (owner) this.lastOwner = e;
    const isPlayer = e === V.ship, team = teamKey(e), foe = hostile(e), spr = this.shipSprite(e.type, team), meta = spr.meta, rgb = owner ? '255,255,255' : ENGINE[team] || ENGINE.trader;
    if (!spr.key && this.assets.coming('ship_' + e.type)) return;      // her painting is on its way: a moment's wait, not a flash of the stand-in
    let alpha = (o && o.alpha != null ? o.alpha : 1) * (o ? 1 : this.dimAll == null ? 1 : this.dimAll), stretch = 1;
    const born = this.born.get(e);
    if (born) { const f = (t - born.t) / born.T; if (f < 1) { alpha *= clamp(f * 1.6, 0, 1); if (born.hyper) stretch = 1 + (1 - f) * (1 - f) * 4; if (born.grow) len *= 0.55 + 0.45 * f; } }
    if (isPlayer && V.live && !o) {
      if (V.ap.phase === 'landing' && !(dp.dw > 0.5)) { const f = clamp(V.ap.timer / 1.1, 0, 1); len *= 0.6 + 0.4 * f; alpha *= clamp(f * 2.2, 0, 1); ang += (1 - f) * 0.9; }
      if (this.warp > 0 && V.ap.phase === 'jumping') stretch = 1 + this.warp * this.warp * 1.6;
    }
    if (e.disabled) { let sp = this.spin.get(e) || 0; sp += 0.3 * (1 / 60); this.spin.set(e, sp); ang += sp; }
    const waiting = !o && this.isHidden(e, V), hidden = waiting && !!V.sys.nebula, cold = waiting && !hidden;      // in a nebula a shimmer; elsewhere a cold dark hull by the jump point
    if (hidden) alpha *= 0.1 + 0.07 * Math.sin(t * 4.3 + (e.id || 0));
    if (cold) alpha *= 0.8;
    const now = V.now || 0, ion = e.ionT > now ? e.ionSys || 'engines' : isPlayer && V.cornered && V.cornered.why === 'ion' ? 'engines' : null, limp = !!e.feign || !!e.hulk, broken = !!e.limp || !!(e.ai && e.ai.broken) || e.intent === 'run' || e.intent === 'flee';
    if (limp && !e.disabled) { let sp = this.spin.get(e) || 0; sp += 0.2 * (1 / 60); this.spin.set(e, sp); ang += sp; }
    if (alpha <= 0.01) return;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let thr = e.disabled || e.dead || waiting || e.captured || limp || ion === 'engines' || (isPlayer && V.dead8) || t - (this.empT.get(e) || -9) < 1.6 ? 0 : refugee ? 0.25 * (e.thrust || 0) : owner ? 0.5 : o ? o.thrust : (e.thrust || 0);
    if (broken && thr > 0) thr *= Math.sin(t * 31 + (e.id || 0)) * Math.sin(t * 7.3) > -0.25 ? 1 : 0.15;      // a beaten ship's drive sputters
    g.save(); g.globalAlpha = alpha;
    // a soft shadow under the hull, so ships that cross read as one above the other
    if (e.titan && !o) this.titanShadow(g, spr, x, y, len, ang, alpha, tp);
    else if (len > 30 && !waiting && !o) { g.globalAlpha = alpha * 0.42; g.drawImage(glow('0,0,0'), x - len * 0.5 + len * 0.05, y - len * 0.5 + len * 0.07, len, len); g.globalAlpha = alpha; if (this.titansOn.length) this.shadowOnTitan(g, e, spr, x, y, len, ang, alpha); }
    // engines: a flame and a hot core at each nozzle
    if (thr > 0 || (isPlayer && this.warp > 0.05)) {
      const pow = Math.max(thr, isPlayer ? this.warp * 1.6 : 0) * (e.burst ? 1.6 : 1), fi = flame(rgb), gi = glow(rgb);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < meta.engines.length; i++) {
        const n = meta.engines[i], nx = x - sa * n.x * len - ca * n.y * len, ny = y + ca * n.x * len - sa * n.y * len;
        const flick = 0.82 + 0.18 * Math.sin(t * 47 + i * 2.1 + (e.id || 0)) + 0.1 * Math.sin(t * 113 + i);
        const fw = Math.max(5, n.w * len * 2.6), fL = len * (0.1 + 0.8 * Math.min(pow, 1.6)) * flick * (0.7 + n.w * 2.2) * (e.titan ? 0.3 : 1);      // a small steady flame at cruise, a long one in a burn
        g.save(); g.translate(nx, ny); g.rotate(ang);
        g.globalAlpha = alpha * clamp(0.3 + pow * 0.7, 0, 1); g.drawImage(fi, -fL, -fw / 2, fL * 112 / 96, fw);
        g.restore();
        const cr = Math.max(4, n.w * len * 1.9) * (0.9 + 0.1 * flick);
        g.globalAlpha = alpha * clamp(0.4 + pow * 0.5, 0, 1); g.drawImage(gi, nx - cr, ny - cr, cr * 2, cr * 2);
      }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha;
    }
    if (e.dread && !e.disabled && !waiting) { const er = len * (e.titan ? 0.72 : 0.95), pu = 0.75 + 0.25 * Math.sin(t * 1.7 + (e.id || 0)); g.globalAlpha = alpha * 0.6 * pu; g.drawImage(glow('0,0,0'), x - er, y - er, er * 2, er * 2); g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * 0.22 * pu; g.drawImage(glow('200,20,40'), x - er * 0.8, y - er * 0.8, er * 1.6, er * 1.6); g.strokeStyle = `rgba(220,40,60,${0.5 * pu * alpha})`; g.lineWidth = 1.2; g.setLineDash([2, 7]); g.lineDashOffset = t * 9; g.beginPath(); g.arc(x, y, er * 0.72, 0, TAU); g.stroke(); g.setLineDash([]); g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha; }
    if (e.boss && !e.disabled) { const ph = e.boss.phase || 1, er = len * (0.75 + ph * 0.12), pu = 0.8 + 0.2 * Math.sin(t * (2 + ph) + (e.id || 0)); g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * (0.14 + ph * 0.12) * pu * (e.rage ? 1.25 : 1); g.drawImage(glow(ph >= 3 ? '255,70,40' : ph === 2 ? '255,120,60' : '255,170,90'), x - er, y - er, er * 2, er * 2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha; }
    else if ((e.loot || e.hauler || e.salvage) && !e.disabled && !waiting) { const er = len * 0.55; g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * (0.3 + 0.15 * Math.sin(t * 5 + (e.id || 0))); g.drawImage(glow('255,215,120'), x - er, y - er, er * 2, er * 2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha; }
    if (foe && e.rank && !e.disabled && !e.boss && !waiting) { const er = len * 0.7, el = /elite/i.test(e.rank); g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * (el ? 0.3 : 0.14) * (0.8 + 0.2 * Math.sin(t * 3 + (e.id || 0))); g.drawImage(glow(el ? '255,90,60' : '255,150,90'), x - er, y - er, er * 2, er * 2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha; }
    const emp = t - (this.empT.get(e) || -9) < 1.6 || (isPlayer && !!V.dead8);
    if (e.moult) alpha *= 0.85;
    const warm = typeof e.warm === 'number' ? e.warm : e.warm === true ? 1 : null;
    const im = owner ? this.shipWhite(spr) : e.disabled || limp || cold ? this.shipDark(spr) : spr.key ? this.assets.mip(spr.key, len * stretch * this.dpr) : spr.src;
    g.save(); g.translate(x, y); g.rotate(ang + Math.PI / 2); if (stretch !== 1) g.scale(1 / Math.sqrt(stretch), stretch);
    g.drawImage(im, -len / 2, -len / 2, len, len);
    if (e.moult && !owner) { const a0 = g.globalAlpha; g.globalAlpha = a0 * (0.42 + 0.06 * Math.sin(t * 1.7)); g.drawImage(this.shipWhite(spr), -len / 2, -len / 2, len, len); g.globalAlpha = a0; }      // a Tolm in moult: the new shell pale and soft
    if (!owner && (!e.disabled || e.bays)) this.drawBays(g, e.type, e.bays || e.turrets, len, { hull: ang, alpha, e, parked: !!o, dim: !!e.disabled });
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha;
    if (isPlayer) this.flagPos = { x, y, len, t };
    { const pu = isPlayer && this.powerUp, f = pu ? (t - pu.t) / 1.5 : 1;      // just bought something: the hull flashes in its colour
      if (f >= 0 && f < 1) { const k = (1 - f) * (1 - f); g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * k * 0.8; g.drawImage(glow(pu.rgb), -len * 0.65, -len * 0.65, len * 1.3, len * 1.3); g.globalAlpha = alpha * k * 0.55; g.drawImage(this.shipWhite(spr), -len / 2, -len / 2, len, len); g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha; } }
    // light: its own hull flash, and whatever is exploding nearby
    let lit = e.flash > 0 ? clamp(e.flash * 4, 0, 0.7) : 0;
    if (e.heat > 0.45 && !waiting) {      // an overworked burner: the hull glows, then shimmers
      const h = clamp((e.heat - 0.45) / 0.55, 0, 1); g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * h * (e.hot ? 0.55 + 0.2 * Math.sin(t * 19) : 0.4);
      g.drawImage(glow('255,120,50'), -len * 0.4, -len * 0.08, len * 0.8, len * 0.8); g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha;
    }
    if (ion) {      // ion fire has got in: arcs crawl over the hull, engines or guns are dark
      g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(160,205,255,${0.55 + 0.35 * Math.random()})`; g.lineWidth = Math.max(1, len * 0.012); g.lineJoin = 'bevel';
      for (let i = 0; i < 3; i++) { let px = (Math.random() - 0.5) * len * 0.5, py = (ion === 'engines' ? 0.1 + Math.random() * 0.35 : -0.4 + Math.random() * 0.4) * len; g.beginPath(); g.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (Math.random() - 0.5) * len * 0.22; py += (Math.random() - 0.5) * len * 0.16; g.lineTo(px, py); } g.stroke(); }
      g.globalCompositeOperation = 'source-over';
    }
    for (const l of this.lights) { const dd = Math.hypot(l.x - px, l.y - py); if (dd < l.r) lit += l.a * (1 - dd / l.r) * 0.6; }
    if (stretch > 1.05) lit += (stretch - 1) * 0.3;
    if (lit > 0.02) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * Math.min(lit, V.live ? 0.8 : 0.4); g.drawImage(im, -len / 2, -len / 2, len, len); }
    g.restore();
    if (e.titan) this.titanDecor(g, e, V, x, y, len, ang, alpha, spr, o);
    // the hot core of each engine, over the hull
    if (thr > 0 && len > 30) {
      g.globalCompositeOperation = 'lighter'; const gi = glow('255,255,255');
      for (const n of meta.engines) { const nx = x - sa * n.x * len - ca * (n.y - 0.012) * len, ny = y + ca * n.x * len - sa * (n.y - 0.012) * len, cr = Math.max(2, n.w * len * 0.7); g.globalAlpha = alpha * clamp(0.25 + thr * 0.45, 0, 0.8); g.drawImage(gi, nx - cr, ny - cr, cr * 2, cr * 2); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha;
    }
    // running lights: red to port, green to starboard, blinking; pirates run dark but for a dull red pulse
    const struck = isPlayer && this.beaten && t - this.beaten.t0 < this.beaten.T;
    if (len > 26 && !e.titan && !e.disabled && alpha > 0.6 && !waiting && !limp && !owner && !refugee && !emp && !(struck && Math.sin(t * 37) * Math.sin(t * 11.3) < 0.55)) {
      g.globalCompositeOperation = 'lighter';
      const ph = (t * 0.8 + (e.id || 0) * 0.37) % 1, blink = foe ? 0.25 + 0.3 * Math.sin(t * 2 + (e.id || 0)) : ph < 0.09 ? 1 : ph > 0.5 && ph < 0.56 ? 0.7 : 0.16;
      const lr = Math.max(3, len * 0.045) * (1 + blink);
      meta.tips.forEach((tp, i) => {
        const lx = x - sa * tp.x * len - ca * tp.y * len, ly = y + ca * tp.x * len - sa * tp.y * len;
        g.globalAlpha = alpha * clamp(blink, 0, 1); g.drawImage(glow(foe ? '255,60,40' : i ? '90,255,140' : '255,70,60'), lx - lr, ly - lr, lr * 2, lr * 2);
      });
    }
    // shield: a shell that flares where it is struck
    const sf = this.shieldFx.get(e), stier = e.shieldMax > 0 ? clamp(Math.log2(e.shieldMax / 40) / 6, 0, 1) : 0;      // 0 for the Wren's shield, 1 for a dreadnought's
    if ((isPlayer || e.escort) && !o && !waiting && stier > 0.04 && e.shield > 0 && !(e.breakT > now) && V.mode === 'space' && !(sf && t - sf.t < 0.45)) {      // our shields, up: a slow sweep of light, brighter the stronger they are
      const sr = len * 0.62; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * (0.05 + 0.2 * stier) * clamp(e.shield / e.shieldMax, 0, 1) * (0.7 + 0.3 * Math.sin(t * 1.3 + (e.id || 0)));
      g.translate(x, y); g.rotate(t * (0.35 + 0.4 * stier) + (e.id || 0)); g.drawImage(shieldBubble(), -sr, -sr, sr * 2, sr * 2); g.restore();
    }
    if (sf && t - sf.t < 0.45 && e.shieldMax > 0 && !(e.breakT > now)) {
      const f = 1 - (t - sf.t) / 0.45, sr = len * 0.62;
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * f * f * (0.5 + 0.5 * clamp(e.shield / e.shieldMax, 0, 1)) * (1 + 0.6 * stier);
      g.translate(x, y); g.rotate(sf.ang); g.drawImage(shieldBubble(), -sr, -sr, sr * 2, sr * 2);
    }
    g.restore();
    if (!o && !hidden && V.live) {
      // a ship calling for help blinks amber; a prize under a prize crew shows green; a ship on the comm flickers
      if ((e.stranded || e.stricken || e.hulk) && !e.dead) { const ph = (t * 0.55 + (e.id || 0) * 0.31) % 1; g.strokeStyle = `rgba(255,196,106,${(1 - ph) * 0.6})`; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, len * (0.4 + ph * 0.8), 0, TAU); g.stroke(); }
      if (e.captured) { const bl = Math.sin(t * 3 + (e.id || 0)) > 0.3 ? 0.9 : 0.2, r = Math.max(4, len * 0.09); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = bl; g.drawImage(glow('125,240,168'), x - r, y - r, r * 2, r * 2); g.restore(); }
      if (refugee && !e.dead) { const ph = (t * 0.4 + (e.id || 0) * 0.37) % 1, r = Math.max(4, len * 0.07); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = ph < 0.3 ? 1 : 0.2; const rb = r * (ph < 0.3 ? 2.2 : 1.2); g.drawImage(glow('255,170,60'), x - rb * 2, y - rb * 2, rb * 4, rb * 4); if (ph < 0.3) { g.strokeStyle = `rgba(255,180,80,${0.7 * (1 - ph / 0.3)})`; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, len * (0.3 + ph * 1.6), 0, TAU); g.stroke(); } g.restore(); }
      { const sc = this.scorch.get(e); if (sc && t - sc.t < 2.2) { const f = 1 - (t - sc.t) / 2.2, r = Math.max(5, len * 0.13), sx2 = x + Math.cos(sc.a) * len * 0.18, sy2 = y + Math.sin(sc.a) * len * 0.18; g.save(); g.globalAlpha = f * 0.75; g.drawImage(glow('0,0,0'), sx2 - r * 1.3, sy2 - r * 1.3, r * 2.6, r * 2.6); g.globalCompositeOperation = 'lighter'; g.globalAlpha = f * f * (0.8 + 0.2 * Math.sin(t * 30)); g.drawImage(glow('255,120,40'), sx2 - r, sy2 - r, r * 2, r * 2); g.globalAlpha = f * f * f; g.drawImage(glow('255,240,200'), sx2 - r * 0.4, sy2 - r * 0.4, r * 0.8, r * 0.8); g.restore(); } }
      if (emp || t - (this.arcT.get(e) || -9) < 0.9) { g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(190,220,255,${0.5 + 0.4 * Math.random()})`; g.lineWidth = 1.1; g.lineJoin = 'bevel'; for (let i = 0; i < 3; i++) { let ax = x + (Math.random() - 0.5) * len * 0.6, ay = y + (Math.random() - 0.5) * len * 0.6; g.beginPath(); g.moveTo(ax, ay); for (let q = 0; q < 4; q++) { ax += (Math.random() - 0.5) * len * 0.22; ay += (Math.random() - 0.5) * len * 0.22; g.lineTo(ax, ay); } g.stroke(); } g.restore(); }
      const hl = owner ? null : V.hail, cm = owner ? null : this.comm.get(e);
      if (cm != null && t - cm < 0.9 && !(hl && hl.ent === e)) { const fl = (1 - (t - cm) / 0.9) * (0.6 + 0.4 * Math.sin(t * 40)), r = Math.max(5, len * 0.1) * (1 + fl); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = clamp(fl, 0, 1); g.drawImage(glow(foe ? '255,150,120' : '160,225,255'), x - ca * len * 0.2 - r, y - sa * len * 0.2 - r, r * 2, r * 2); g.restore(); }
      if (broken && !e.disabled && this.slow === 1 && Math.random() < 0.05) this.puff(e.x - ca * sh.len * 0.3, e.y - sa * sh.len * 0.3, sh.len * 0.09, '235,240,250', 0.9, e.vx * 0.5 + (Math.random() - 0.5) * 60, e.vy * 0.5 + (Math.random() - 0.5) * 60, 2.2);
      if (hl && hl.ent === e) {
        const a = Math.atan2(V.ship.y - e.y, V.ship.x - e.x), col = hex2rgb((GOVS[e.gov] || GOVS[hl.gov] || GOVS.none).color), fl = 0.6 + 0.4 * Math.sin(t * 23) * Math.sin(t * 7.1);
        g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineWidth = 2.6;
        for (let i = 0; i < 4; i++) { const ph = (t * 1.1 + i / 4) % 1; g.strokeStyle = `rgba(${col},${Math.min(1, (1 - ph) * 1.25 * fl)})`; g.beginPath(); g.arc(x, y, len * 0.5 + ph * Math.max(40, len * 0.9), a - 0.55, a + 0.55); g.stroke(); }
        const r = Math.max(5, len * 0.1) * (1 + fl); g.globalAlpha = fl; g.drawImage(glow(col), x - r, y - r, r * 2, r * 2); g.restore();
      }
    }
    if (warm != null && !waiting && !e.disabled) {      // Mesket: quick and shimmering near the star, frosted and venting out at the rim
      g.save(); g.globalCompositeOperation = 'lighter';
      if (warm > 0.55) { const k = (warm - 0.55) / 0.45, r = len * 0.75; g.globalAlpha = alpha * k * (0.22 + 0.1 * Math.sin(t * 13 + (e.id || 0))); g.drawImage(glow('255,150,60'), x - r, y - r, r * 2, r * 2); for (let i = 0; i < 3; i++) { const ph = (t * 0.9 + i / 3) % 1; g.strokeStyle = `rgba(255,190,120,${(1 - ph) * 0.25 * k})`; g.lineWidth = 1; g.beginPath(); g.ellipse(x, y - ph * len * 0.3, len * (0.3 + ph * 0.25), len * (0.42 + ph * 0.2), ang, 0, TAU); g.stroke(); } }
      else if (warm < 0.4) { const k = (0.4 - warm) / 0.4, r = len * 0.6; g.globalAlpha = alpha * k * 0.3; g.drawImage(glow('170,215,255'), x - r, y - r, r * 2, r * 2); if (this.slow === 1 && Math.random() < 0.05 * k) this.puff(e.x - ca * sh.len * 0.3, e.y - sa * sh.len * 0.3, sh.len * 0.1, '225,240,255', 1.2, e.vx * 0.4, e.vy * 0.4, 2.4); }
      g.restore();
    }
    if (e.salvage && !e.disabled && !waiting && len > 24) {      // Tolm: what they took, lashed along the hull
      g.save(); g.translate(x, y); g.rotate(ang + Math.PI / 2); g.globalAlpha = alpha; const rn = mulberry((e.id || 1) * 17); for (let i = 0; i < 4; i++) { const qx = (i % 2 ? 1 : -1) * len * (0.16 + rn() * 0.06), qy = (rn() - 0.4) * len * 0.5, q = len * (0.06 + rn() * 0.04); g.save(); g.translate(qx, qy); g.rotate(rn() * TAU); g.drawImage(this.chunks[i % 3], -q, -q, q * 2, q * 2); g.restore(); g.strokeStyle = 'rgba(200,170,120,0.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(qx - q, qy); g.lineTo(qx + q, qy); g.stroke(); } g.restore();
    }
    { const th = this.thank.get(e); if (th != null && t - th < 5) { const k = 1 - (t - th) / 5, r = len * 0.9; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * 0.3 * k * (0.8 + 0.2 * Math.sin(t * 4)); g.drawImage(glow('255,217,138'), x - r, y - r, r * 2, r * 2); g.restore(); if (t - (this.comm.get(e) || 0) > 0.8) this.comm.set(e, t); } }
    if (isPlayer && (V.stripe || e.plate > 0)) {      // the white stripe she wears for the story; bare patches where the Tolm took her plating
      g.save(); g.translate(x, y); g.rotate(ang + Math.PI / 2); g.globalAlpha = alpha;
      if (e.plate > 0) {      // where the plating is gone: dark open frame, ribs showing, a hot edge
        const rn = mulberry((e.id || 1) * 31), n = clamp(Math.round(e.plate * 14), 2, 7); g.globalCompositeOperation = 'source-over';
        for (let i = 0; i < n; i++) { const qx = (rn() - 0.5) * len * 0.3, qy = (rn() - 0.5) * len * 0.62, qw = len * (0.07 + rn() * 0.06), qh = len * (0.05 + rn() * 0.05), ra = (rn() - 0.5) * 0.8;
          g.save(); g.translate(qx, qy); g.rotate(ra); g.globalAlpha = alpha * 0.95; g.fillStyle = '#0b0a0d'; g.strokeStyle = 'rgba(255,140,80,0.55)'; g.lineWidth = Math.max(0.8, len * 0.006); g.beginPath(); g.moveTo(-qw, -qh * 0.6); g.lineTo(qw * 0.7, -qh); g.lineTo(qw, qh * 0.5); g.lineTo(-qw * 0.6, qh); g.closePath(); g.fill(); g.stroke();
          g.strokeStyle = 'rgba(120,125,140,0.8)'; g.lineWidth = Math.max(0.7, len * 0.005); for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(k * qw * 0.45, -qh * 0.6); g.lineTo(k * qw * 0.45, qh * 0.6); g.stroke(); } g.restore(); } }
      if (V.stripe) { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = alpha * 0.92; g.fillStyle = '#ffffff'; g.fillRect(-len * 0.16, -len * 0.02, len * 0.32, len * 0.07); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.8; g.strokeRect(-len * 0.16, -len * 0.02, len * 0.32, len * 0.07); }
      g.restore();
    }
    if (isPlayer && !o && V.cornered && V.cornered.why !== 'ion') {
      // snared: an interdiction field holds her, rings turning against each other and lines drawn in to the hull
      const c = '230,70,160', rr = Math.max(40, len * 0.95), pu = 0.7 + 0.3 * Math.sin(t * 6);
      g.save(); g.globalCompositeOperation = 'lighter'; g.lineWidth = 1.6;
      for (let i = 0; i < 2; i++) { g.strokeStyle = `rgba(${c},${(0.6 - i * 0.2) * pu})`; g.setLineDash([10, 8]); g.lineDashOffset = t * 50 * (i ? -1 : 1); g.beginPath(); g.arc(x, y, rr * (1 + i * 0.22), 0, TAU); g.stroke(); }
      g.setLineDash([]); g.strokeStyle = `rgba(${c},${0.35 * pu})`; g.lineWidth = 1;
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + t * 0.4; g.beginPath(); g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); g.lineTo(x + Math.cos(a + 0.5) * len * 0.3, y + Math.sin(a + 0.5) * len * 0.3); g.stroke(); }
      g.globalAlpha = 0.25 * pu; g.drawImage(glow(c), x - rr * 1.2, y - rr * 1.2, rr * 2.4, rr * 2.4); g.restore();
    }
    // a ship in trouble shows it
    if (!o && this.slow === 1 && !e.titan) {
      if (e.hulk || e.feign) { if (Math.random() < 0.05) this.smoke(e.x, e.y, sh.len * 0.1, 1.5, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, 0.3); }
      else if (e.disabled) {
        if (Math.random() < 0.12) this.smoke(e.x, e.y, sh.len * 0.12, 1.3, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, 0.38);
        if (Math.random() < 0.07) { const a = Math.random() * TAU, r = Math.random() * sh.len * 0.3; this.sparks(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, 4, '150,210,255', 120); }
      } else if (e.hull < e.hullMax * 0.35 && !e.dead) {
        const hurt = 1 - e.hull / (e.hullMax * 0.35);
        if (Math.random() < 0.06 + hurt * 0.14) this.smoke(e.x - ca * sh.len * 0.2, e.y - sa * sh.len * 0.2, sh.len * 0.1, 1.1, e.vx * 0.4, e.vy * 0.4, 0.34);
        if (Math.random() < hurt * 0.05) this.sparks(e.x, e.y, 3, '255,190,120', 140);
      }
    }
  }
  // Where slot i of a hull is, in sprite units (x right, y aft, origin at the centre). From
  // art/hardpoints.json when it has the hull; otherwise spread down the spine.
  mount(type, i, n) {
    const hp = this.hp[type], m = hp && hp.turrets && hp.turrets[i];
    if (m) return m;
    return { x: 0, y: n > 1 ? lerp(-0.16, 0.22, i / (n - 1)) : 0.02 };
  }
  // Size of a mounted sprite as a fraction of the hull sprite: the hull's tuned `draw` (or its
  // class's) times the sprite's own `scale`. Barrel ends are in the turret sprite's own units.
  bayGeom(key, type) {
    const turret = key.startsWith('turret_'), j = (turret ? this.turretInfo[key] : this.bayInfo[key]) || {}, hp = this.hp[type] || {};
    const draw = +hp.draw || (j.draw && +j.draw[hp.class || 'medium'] / (+j.scale || 1)) || 0.29;
    return { d: draw * (+j.scale || (turret ? 1 : 0.46)), tips: Array.isArray(j.barrels) && j.barrels.length ? j.barrels : [{ x: 0, y: -0.42 }], rotates: turret && j.rotates !== false };
  }
  // Turrets and visible modules in a hull's hardpoint bays. Called with the context already in the
  // hull's own frame (origin at the hull's centre, nose up, `len` pixels long), so the same code
  // serves ships in flight, the ship in parking orbit and the shipyard portrait.
  //   turret_<family>_<mk>  swivels to its own aim (bay.ang, a world angle)
  //   bay_<family>_<mk>     rides with the hull; boost bays flare, shield bays pulse, scanners sweep
  drawBays(g, type, bays, len, o = {}) {
    if (!Array.isArray(bays) || !bays.length) return;
    const t = this.t, alpha = o.alpha == null ? 1 : o.alpha, e = o.e, dpr = o.dpr || this.dpr;
    for (let i = 0; i < bays.length; i++) {
      const b = bays[i]; if (!b) continue;
      if (b.blown || b.lost || b.destroyed || b.wrecked) {
        const m0 = this.mount(type, i, bays.length), hp0 = this.hp[type] || {}, d0 = Math.max(8, (+hp0.draw || 0.29) * 0.7 * len), mx0 = (+m0.x || 0) * len, my0 = (+m0.y || 0) * len;
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha * 0.85; g.drawImage(glow('0,0,0'), mx0 - d0 * 0.6, my0 - d0 * 0.6, d0 * 1.2, d0 * 1.2);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * (0.25 + 0.25 * Math.max(0, Math.sin(t * 7 + i * 3) * Math.sin(t * 1.3 + i))); g.drawImage(glow('255,120,50'), mx0 - d0 * 0.45, my0 - d0 * 0.45, d0 * 0.9, d0 * 0.9);
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha * 0.9; g.strokeStyle = '#0a0808'; g.lineWidth = Math.max(1, d0 * 0.09); g.beginPath(); for (let q = 0; q < 5; q++) { const qa = q * 1.26 + i; g.moveTo(mx0, my0); g.lineTo(mx0 + Math.cos(qa) * d0 * 0.5, my0 + Math.sin(qa) * d0 * 0.5); } g.stroke();
        // the wound smokes while she flies
        if (e && !o.parked && o.hull != null && this.slow === 1 && Math.random() < 0.1) { const L1 = (SHIPS[type] || NOSHIP).len * 1.55, ca1 = Math.cos(o.hull), sa1 = Math.sin(o.hull); this.smoke(e.x - sa1 * m0.x * L1 - ca1 * m0.y * L1, e.y + ca1 * m0.x * L1 - sa1 * m0.y * L1, L1 * 0.05, 1.1, (e.vx || 0) * 0.5, (e.vy || 0) * 0.5, 0.4); }
        continue;
      }
      const id = typeof b === 'string' ? b : b.id, out = id && OUTFITS[id], key = out && (out.spriteKey && out.spriteKey !== out.sprite && this.assets.pick([out.spriteKey]) ? out.spriteKey : out.sprite); if (!key) continue;
      const geo = this.bayGeom(key, type), turret = geo.rotates, m = this.mount(type, i, bays.length);
      let d = geo.d * len, a = alpha;
      if (d < 14) { if (d < 6) continue; a *= clamp((d - 6) / 4, 0, 1); d = Math.max(d, Math.min(14, len * 0.45)); }      // keep them legible, drop them when they would be dots
      const im = this.assets.mip(key, d * dpr) || this.assets.get(key);
      const mx = (+m.x || 0) * len, my = (+m.y || 0) * len;
      let rot = 0;
      if (turret) rot = o.parked || typeof b === 'string' || b.ang == null ? Math.sin(t * 0.5 + i * 1.9) * 0.6 : b.ang - o.hull;
      g.save(); g.translate(mx, my);
      // a soft shadow thrown down and to the right in screen space, so it sits on the hull
      const sa = -(o.hull == null ? -Math.PI / 2 : o.hull) - Math.PI / 2, sd = d * 0.07;
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = a * 0.66;
      g.drawImage(glow('0,0,0'), -d * 0.6 + Math.cos(sa + 0.8) * sd, -d * 0.6 + Math.sin(sa + 0.8) * sd, d * 1.2, d * 1.2);
      g.globalAlpha = a * (o.dim ? 0.6 : 1); g.rotate(rot);
      if (im) g.drawImage(im, -d / 2, -d / 2, d, d);
      else if (turret) {
        // no painting yet: a plain drum and barrel
        g.fillStyle = '#39424f'; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = Math.max(0.6, d * 0.05);
        g.fillRect(-d * 0.07, -d * 0.48, d * 0.14, d * 0.42); g.strokeRect(-d * 0.07, -d * 0.48, d * 0.14, d * 0.42);
        g.beginPath(); g.arc(0, 0, d * 0.26, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#8fa0b8'; g.beginPath(); g.arc(-d * 0.06, -d * 0.06, d * 0.1, 0, TAU); g.fill();
      } else { g.fillStyle = '#2f3846'; g.strokeStyle = 'rgba(160,190,230,0.5)'; g.lineWidth = Math.max(0.6, d * 0.04); g.fillRect(-d * 0.3, -d * 0.3, d * 0.6, d * 0.6); g.strokeRect(-d * 0.3, -d * 0.3, d * 0.6, d * 0.6); }
      if (!turret && !o.dim) {
        g.globalCompositeOperation = 'lighter';
        if (key.startsWith('bay_boost') && e && (e.thrust > 0 || o.parked)) {
          const sp = Math.hypot(e.vx || 0, e.vy || 0) / Math.max(1, (e.d && e.d.speed) || 250), pw = o.parked ? 0.35 : clamp((sp - 0.45) * 2.2, 0, 1) + (e.burst ? 0.6 : 0);
          if (pw > 0.02) { const fl = d * (0.9 + 1.4 * pw) * (0.85 + 0.15 * Math.sin(t * 53 + i)); g.save(); g.rotate(-Math.PI / 2); g.globalAlpha = a * clamp(0.3 + pw, 0, 1); g.drawImage(flame('255,190,120'), -fl - d * 0.34, -d * 0.2, fl * 112 / 96, d * 0.4); g.restore(); }
        } else if (key.startsWith('bay_shield')) {
          const sf = e && this.shieldFx.get(e), hit = sf ? clamp(1 - (t - sf.t) / 0.6, 0, 1) : 0;
          g.globalAlpha = a * (0.12 + 0.1 * Math.sin(t * 2 + i) + hit * 0.8); g.drawImage(glow('120,200,255'), -d * 0.6, -d * 0.6, d * 1.2, d * 1.2);
        } else if (key.startsWith('bay_scanner')) {
          g.rotate(t * 0.9 + i); const gr = g.createLinearGradient(0, 0, d * 0.75, 0); gr.addColorStop(0, 'rgba(127,227,255,0.55)'); gr.addColorStop(1, 'rgba(127,227,255,0)');
          g.globalAlpha = a; g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, d * 0.75, -0.28, 0.28); g.closePath(); g.fill();
        } else if (key.startsWith('bay_repair')) { g.globalAlpha = a * (0.1 + 0.25 * Math.max(0, Math.sin(t * 1.3 + i))); g.drawImage(glow('125,240,168'), -d * 0.4, -d * 0.4, d * 0.8, d * 0.8); }
      }
      g.restore();
    }
  }
  // World position of the end of a mounted turret's barrels (for flashes and beams), or null.
  fixedMuzzle(e, gun) {
    const hp = this.hp[e.type], ms = hp && hp.muzzles, m = ms && ms.length ? ms[gun != null ? gun % ms.length : 0] : null; if (!m) return null;
    const L = (SHIPS[e.type] || NOSHIP).len * 1.55, ca = Math.cos(e.ang), sa = Math.sin(e.ang), mx = gun == null && ms.length > 1 ? 0 : +m.x || 0;
    return { x: e.x - sa * mx * L - ca * m.y * L, y: e.y + ca * mx * L - sa * m.y * L };
  }
  // `n` picks the barrel (a twin turret fires its barrels in turn); -1 is the middle of them.
  muzzleOf(e, slot, n = -1) {
    const bays = e && (e.bays || e.turrets); if (!Array.isArray(bays) || slot == null || !bays[slot]) return null;
    const b = bays[slot], out = OUTFITS[b.id], key = out && out.sprite; if (!key) return null;
    const sh = SHIPS[e.type] || NOSHIP, L = sh.len * 1.55, m = this.mount(e.type, slot, bays.length), geo = this.bayGeom(key, e.type);
    let bx = 0, by = 0;
    if (n < 0) { for (const q of geo.tips) { bx += +q.x || 0; by += +q.y || 0; } bx /= geo.tips.length; by /= geo.tips.length; } else { const q = geo.tips[n % geo.tips.length]; bx = +q.x || 0; by = +q.y || 0; }
    const ca = Math.cos(e.ang), sa = Math.sin(e.ang), ta = geo.rotates && b.ang != null ? b.ang : e.ang, ct = Math.cos(ta), st = Math.sin(ta), k = geo.d * L;
    // mount (hull frame) + barrel end (turret frame): forward is -y in both pictures
    return { x: e.x - sa * m.x * L - ca * m.y * L + (-st * bx - ct * by) * k, y: e.y + ca * m.x * L - sa * m.y * L + (ct * bx - st * by) * k };
  }
  // A ship with what is mounted on it, nose up, centred in a size x size square of any 2D context:
  // for the shipyard and the outfitter. `bayIds` is the list of outfit ids in slot order (null or
  // '' for an empty bay). Returns false while the hull's painting is still loading (a stand-in is
  // drawn), so a caller can redraw later.
  drawShipPortrait(ctx, type, bayIds = [], size = 160, o = {}) {
    const spr = this.shipSprite(type, o.team || 'player'), len = size * (o.fill || 0.94), dpr = o.dpr || window.devicePixelRatio || 1;
    ctx.save(); ctx.translate((o.x || 0) + size / 2, (o.y || 0) + size / 2);
    const im = spr.key ? this.assets.mip(spr.key, len * dpr) : spr.src;
    ctx.drawImage(im, -len / 2, -len / 2, len, len);
    this.drawBays(ctx, type, (bayIds || []).map(id => (id ? (typeof id === 'string' ? { id, ang: -Math.PI / 2 + (o.aim || 0) } : id) : null)), len, { hull: -Math.PI / 2, alpha: 1, dpr, parked: !!o.animate });
    ctx.restore();
    return !!spr.key;
  }
  shipWhite(spr) {
    let c = this.white.get(spr); if (c) return c;
    c = mkCanvas(256); const g = c.getContext('2d'); g.drawImage(spr.src, 0, 0, 256, 256);
    g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);      // no colour left in her
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,255,255,0.72)'; g.fillRect(0, 0, 256, 256);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(spr.src, 0, 0, 256, 256);
    this.white.set(spr, c); return c;
  }
  // A drone, or one of a swarm: a dart with one engine dot and a thin tail, drawn in a few calls so
  // forty of them cost nothing. Each wobbles a little on its own so the flock reads as alive.
  drawDrone(g, e, x, y, z) {
    if (x < -30 || x > this.W + 30 || y < -30 || y > this.H + 30) return;
    const t = this.t, id = e.id || 0, stun0 = e.stunT > (this.V.now || 0), wob = Math.sin(t * 7 + id * 1.7) * 3 * z, a = stun0 ? t * 3 + id : e.ang + Math.sin(t * 5 + id) * 0.12, ca = Math.cos(a), sa = Math.sin(a), L = Math.max(5, 16 * z * this.boost), ours = e.mine === true || (e.mine == null && allied(e)), stun = e.stunT > (this.V.now || 0), rgb = stun ? '150,160,180' : !ours && hostile(e) ? '255,90,60' : ours ? '110,230,255' : ENGINE[teamKey(e)] || '220,220,230';
    const px = x - sa * wob, py = y + ca * wob, sp = Math.hypot(e.vx || 0, e.vy || 0), tl = clamp(sp * z * 0.09, 4, 30);
    g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rgb},0.45)`; g.lineWidth = 1; g.beginPath(); g.moveTo(px - ca * L * 0.5, py - sa * L * 0.5); g.lineTo(px - ca * (L * 0.5 + tl), py - sa * (L * 0.5 + tl)); g.stroke();
    g.globalCompositeOperation = 'source-over'; g.fillStyle = stun ? '#4a4f5a' : !ours && hostile(e) ? '#7a2a22' : ours ? '#d6f2ff' : '#c9d6e6'; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(px + ca * L * 0.6, py + sa * L * 0.6); g.lineTo(px - ca * L * 0.5 - sa * L * 0.34, py - sa * L * 0.5 + ca * L * 0.34); g.lineTo(px - ca * L * 0.25, py - sa * L * 0.25); g.lineTo(px - ca * L * 0.5 + sa * L * 0.34, py - sa * L * 0.5 - ca * L * 0.34); g.closePath(); g.fill(); g.stroke();
    g.globalCompositeOperation = 'lighter'; const r = Math.max(2.5, L * 0.35); if (stun0) { g.strokeStyle = `rgba(190,220,255,${0.4 + 0.5 * Math.random()})`; g.lineWidth = 1; g.beginPath(); g.moveTo(px - L * 0.5, py + (Math.random() - 0.5) * L); g.lineTo(px, py + (Math.random() - 0.5) * L); g.lineTo(px + L * 0.5, py + (Math.random() - 0.5) * L); g.stroke(); } else g.drawImage(glow(rgb), px - ca * L * 0.42 - r, py - sa * L * 0.42 - r, r * 2, r * 2); g.restore();
  }
  // a named point on a hull (ring, drop, bays, tow, emitters) in the world; the hull's centre if it has none
  pointOf(e, name) {
    const hp = this.hp[e.type], pt = hp && hp[name], q = Array.isArray(pt) ? pt[0] : pt; if (!q) return { x: e.x, y: e.y };
    const L = (SHIPS[e.type] || NOSHIP).len * 1.55, d = this.dpos(e), ca = Math.cos(d.a), sa = Math.sin(d.a);
    return { x: e.x + d.dx - sa * q.x * L - ca * q.y * L, y: e.y + d.dy + ca * q.x * L - sa * q.y * L };
  }
  // A Sirren nest: a place. A knot of woven wreckage with hulks tethered round it and a dull glow
  // where the hoard is.
  drawNest(g, V, z) {
    const n = V.sys.nest; if (!n || n.x == null || !V.live) return;
    const x = this.wx(n.x), y = this.wy(n.y), r = 260 * z; if (x < -r * 3 || x > this.W + r * 3 || y < -r * 3 || y > this.H + r * 3) return;
    const t = this.t, rn = mulberry((V.sys.id * 7919 + 13) | 0);
    g.save(); g.translate(x, y);
    { const b = this.bigFor(n.big || 'bigstation_nest_0', n.diameter, V.sys.id * 7919 + 13);      // the nest-station painting at its size, lit like a port; the woven stand-in only while it loads
      if (b && b.ready) { g.restore(); this.drawBig(g, n, b, V, x, y, b.R * z); if (n.hoard || n.hulks) { g.save(); g.globalCompositeOperation = 'lighter'; const hr = b.R * z * 0.45; g.globalAlpha = (n.hoard ? 0.45 : 0.18) * (0.8 + 0.2 * Math.sin(t * 1.3)); g.drawImage(glow(n.hoard ? '255,200,110' : '200,120,80'), x - hr, y - hr, hr * 2, hr * 2); g.restore(); } return; } }
    g.globalAlpha = 0.6; g.drawImage(glow('0,0,0'), -r * 1.4, -r * 1.4, r * 2.8, r * 2.8); g.globalAlpha = 1;
    const hulks = clamp(3 + (n.hulks || 0), 3, 9), types = Object.keys(SHIPS).filter(k => this.assets.img['ship_' + k]);
    g.strokeStyle = 'rgba(120,95,70,0.4)'; g.lineWidth = Math.max(1, r * 0.02);
    for (let i = 0; i < 44; i++) { const a = rn() * TAU, b = a + 1.5 + rn() * 2.5, r1 = r * (0.15 + rn() * 0.5), r2 = r * (0.15 + rn() * 0.5); g.beginPath(); g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); g.quadraticCurveTo((rn() - 0.5) * r * 0.5, (rn() - 0.5) * r * 0.5, Math.cos(b) * r2, Math.sin(b) * r2); g.stroke(); }
    for (let i = 0; i < 14; i++) { const a = rn() * TAU, d = r * rn() * 0.75, sz = r * (0.08 + rn() * 0.12); g.save(); g.translate(Math.cos(a) * d, Math.sin(a) * d); g.rotate(rn() * TAU); g.drawImage(this.chunks[i % 3], -sz, -sz, sz * 2, sz * 2); g.restore(); }
    for (let i = 0; i < hulks && types.length; i++) { const a = i / hulks * TAU + rn(), d = r * (0.95 + rn() * 0.35) + Math.sin(t * 0.3 + i) * r * 0.02, hx = Math.cos(a) * d, hy = Math.sin(a) * d, sp2 = this.shipSprite(types[(rn() * types.length) | 0], 'trader'), len = r * (0.35 + rn() * 0.3); g.strokeStyle = 'rgba(190,160,120,0.5)'; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6); g.lineTo(hx, hy); g.stroke(); g.save(); g.translate(hx, hy); g.rotate(rn() * TAU + t * 0.02); g.drawImage(this.shipDark(sp2), -len / 2, -len / 2, len, len); g.restore(); }
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = (n.hoard ? 0.5 : 0.2) * (0.8 + 0.2 * Math.sin(t * 1.3)); g.drawImage(glow(n.hoard ? '255,200,110' : '200,120,80'), -r * 0.6, -r * 0.6, r * 1.2, r * 1.2);
    g.restore();
  }
  // Round eight, over the ships: grapple lines, tow cables, a jammer's field, Oolan arcs, the stripe.
  drawRound8(g, V, z) {
    if (!V.live) return; const t = this.t, ship = V.ship;
    g.save(); g.lineCap = 'round';
    // boarders: hooked lines from the cutter's ring to our hull while they cut their way in
    for (const k of this.grapples) { const f = (t - k.t0) / k.T; if (f >= 1 || k.by.dead || !V.ents.includes(k.by)) { k.done = true; continue; }
      const p0 = this.pointOf(k.by, 'ring'), x0 = this.wx(p0.x), y0 = this.wy(p0.y), L = (SHIPS[k.target.type] || NOSHIP).len * 0.3;
      for (let i = -1; i <= 1; i++) { const tx = this.sx(k.target) + i * L * z * 0.6, ty = this.sy(k.target) + Math.abs(i) * L * z * 0.3; g.strokeStyle = 'rgba(255,190,120,0.85)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x0, y0); g.lineTo(tx, ty); g.stroke(); const r = 5; g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.6 + 0.4 * Math.sin(t * 30 + i); g.drawImage(glow('255,220,170'), tx - r * 2, ty - r * 2, r * 4, r * 4); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      const rr = Math.max(30, L * 3 * z); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 5; g.beginPath(); g.arc(this.sx(k.target), this.sy(k.target), rr, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(255,110,90,0.95)'; g.lineWidth = 3; g.beginPath(); g.arc(this.sx(k.target), this.sy(k.target), rr, -Math.PI / 2, -Math.PI / 2 + TAU * f); g.stroke(); }
    if (this.grapples.length) this.grapples = this.grapples.filter(k => !k.done);
    for (const e of V.ents) { if (e.dead) continue;
      // a tug with a hulk on its talon, or with us
      const hk = e.tow && typeof e.tow === 'object' ? e.tow : V.towed && V.towed.by === e.id ? ship : null;
      if (hk) { const p0 = this.pointOf(e, 'tow'), x0 = this.wx(p0.x), y0 = this.wy(p0.y), x1 = this.sx(hk), y1 = this.sy(hk), own = hk === ship, mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + Math.hypot(x1 - x0, y1 - y0) * 0.08;
        g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = own ? 5 : 3.5; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke(); g.strokeStyle = own ? `rgba(255,140,110,${0.75 + 0.25 * Math.sin(t * 8)})` : 'rgba(210,190,150,0.85)'; g.lineWidth = own ? 2.4 : 1.6; g.setLineDash(own ? [] : [7, 4]); g.stroke(); g.setLineDash([]); }
      // a jammer holding our drive: a field from its ring, and a thread of it to us
      if (e.jam && hostile(e) && !e.disabled && !(e.ambush && !this.shown.has(e))) { const p0 = this.pointOf(e, 'ring'), x0 = this.wx(p0.x), y0 = this.wy(p0.y), dd = Math.hypot(e.x - ship.x, e.y - ship.y); g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 3; i++) { const ph = (t * 0.6 + i / 3) % 1; g.strokeStyle = `rgba(200,110,255,${(1 - ph) * 0.5})`; g.lineWidth = 1.5; g.beginPath(); g.arc(x0, y0, (40 + ph * 300) * z, 0, TAU); g.stroke(); }
        if (dd < 1500) { g.strokeStyle = `rgba(200,110,255,${0.3 + 0.2 * Math.sin(t * 12)})`; g.lineWidth = 1.2; g.setLineDash([3, 5]); g.lineDashOffset = -t * 40; g.beginPath(); g.moveTo(x0, y0); g.lineTo(this.sx(ship), this.sy(ship)); g.stroke(); g.setLineDash([]); }
        g.globalCompositeOperation = 'source-over'; }
    }
    // a Kessin hive: the screen of gnats holds a lattice round its lead
    for (const L0 of V.ents) { if (!L0.hive || L0.dead) continue; const gn = V.ents.filter(q => !q.dead && q !== L0 && q.type === 'p_gnat' && !q.drone && Math.hypot(q.x - L0.x, q.y - L0.y) < 700); if (!gn.length) continue;
      g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,200,110,0.28)'; g.lineWidth = 1; g.beginPath(); const lx = this.sx(L0), ly = this.sy(L0); gn.sort((a, b) => Math.atan2(a.y - L0.y, a.x - L0.x) - Math.atan2(b.y - L0.y, b.x - L0.x));
      gn.forEach((q, i) => { const nx = gn[(i + 1) % gn.length]; g.moveTo(lx, ly); g.lineTo(this.sx(q), this.sy(q)); g.lineTo(this.sx(nx), this.sy(nx)); }); g.stroke(); g.globalCompositeOperation = 'source-over'; }
    // Oolan arcs, emitter to hull, jumping on
    g.globalCompositeOperation = 'lighter'; g.lineJoin = 'bevel';
    for (const a of this.arcs) { const f = (t - a.t0) / a.T; if (f >= 1) { a.done = true; continue; } if (f < 0) continue; const x0 = this.wx(a.x0), y0 = this.wy(a.y0), x1 = this.sx(a.e), y1 = this.sy(a.e), n = 9, dl = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / dl, ny = (x1 - x0) / dl;
      for (let pass = 0; pass < 2; pass++) { g.strokeStyle = pass ? `rgba(255,255,255,${0.9 * (1 - f)})` : `rgba(150,200,255,${0.5 * (1 - f)})`; g.lineWidth = pass ? 1.4 : 5; g.beginPath(); g.moveTo(x0, y0); const rn = mulberry(((t * 40) | 0) + pass * 0); for (let i = 1; i < n; i++) { const k = i / n, j = (rn() - 0.5) * dl * 0.12; g.lineTo(lerp(x0, x1, k) + nx * j, lerp(y0, y1, k) + ny * j); } g.lineTo(x1, y1); g.stroke(); } }
    if (this.arcs.length) this.arcs = this.arcs.filter(a => !a.done);
    g.restore();
  }
  // An EMP: a ring of blue-white going out, every shield it crosses flaring and failing as it
  // passes, lights and drives going dark for a moment, static left crawling on the hulls.
  drawEmps(g, V, z) {
    if (!this.emps.length) return; const t = this.t;
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const m of this.emps) {
      const f = (t - m.t0) / 0.9; if (f >= 1) { m.done = true; continue; }
      const R = m.R * (1 - (1 - f) * (1 - f)), x = this.wx(m.x), y = this.wy(m.y), a = 1 - f;
      g.strokeStyle = `rgba(170,205,255,${0.14 * a})`; g.lineWidth = 60 * z; g.beginPath(); g.arc(x, y, Math.max(1, R - 20) * z, 0, TAU); g.stroke();
      g.strokeStyle = `rgba(215,235,255,${0.9 * a})`; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, R * z, 0, TAU); g.stroke();
      const rn = mulberry(((t * 20) | 0) + 3); g.strokeStyle = `rgba(215,235,255,${0.6 * a})`; g.lineWidth = 1;
      for (let i = 0; i < 10; i++) { const an = rn() * TAU; let px = x + Math.cos(an) * R * z, py = y + Math.sin(an) * R * z; g.beginPath(); g.moveTo(px, py); for (let q = 0; q < 3; q++) { px += (rn() - 0.5) * 40; py += (rn() - 0.5) * 40; g.lineTo(px, py); } g.stroke(); }
      if (V.live) for (const e of [V.ship, ...V.ents]) if (!m.hit.has(e) && !e.dead && Math.hypot(e.x - m.x, e.y - m.y) < R) {
        m.hit.add(e); this.empT.set(e, t); const L = (SHIPS[e.type] || NOSHIP).len;
        if (e.shieldMax > 0) { this.addPart({ k: 0, x: e.x, y: e.y, vx: e.vx || 0, vy: e.vy || 0, life: 0.4, max: 0.4, size: L * 0.5, im: shieldBubble(), add: true, drag: 0, grow: 0.9, alpha: 1.5 }); for (let i = 0; i < 8; i++) { const an = Math.random() * TAU, v = 90 + Math.random() * 200, life = 0.4 + Math.random() * 0.4; this.addPart({ k: 3, x: e.x + Math.cos(an) * L * 0.5, y: e.y + Math.sin(an) * L * 0.5, vx: (e.vx || 0) + Math.cos(an) * v, vy: (e.vy || 0) + Math.sin(an) * v, life, max: life, size: 5 + L * 0.03, rot: an, vr: (Math.random() - 0.5) * 9, drag: 1.2 }); } }
      }
    }
    g.restore(); this.emps = this.emps.filter(m => !m.done);
  }
  // Ambushers wait unseen in nebula systems. The renderer keeps them a shimmer until they are close,
  // shooting, hit or locked, then lets them be seen for good.
  isHidden(e, V) {
    if (!e.ambush || this.shown.has(e)) return false;
    const dd = Math.hypot(e.x - V.ship.x, e.y - V.ship.y), lurk = e.ai && e.ai.lurk;
    if (!V.live || (e.ai && 'lurk' in e.ai && !lurk && e.intent !== 'lurk') && !V.sys.nebula || (!lurk && dd < 640) || e.flash > 0 || e.disabled || (e === V.sel && dd < 1000)) { this.shown.add(e); this.rings.push({ x: e.x, y: e.y, r: 20, v: 300, a: 0.6, c: '255,120,100', w: 2 }); return false; }
    return true;
  }
  // the lost ship, between the killing shot and the reactor going
  drawDying(g, V, z) {
    const d = this.death, sh = V.ship; if (!d) return;
    if (!d.boom) {
      this.drawShip(g, sh, V, { x: sh.x, y: sh.y, ang: sh.ang, alpha: 1, scale: 1, thrust: 0 });
      // fire inside the hull
      const x = this.wx(sh.x), y = this.wy(sh.y), r = d.len * z * (0.5 + 0.5 * d.t / d.boomAt) * (0.9 + 0.2 * Math.sin(this.t * 31));
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35 + 0.4 * d.t / d.boomAt; g.drawImage(glow('255,150,70'), x - r, y - r, r * 2, r * 2); g.restore();
    }
    const pod = d.pod;
    if (pod && pod.out) {
      g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      const n = pod.trail.length;
      for (let i = 1; i < n; i++) { const a = pod.trail[i - 1], b = pod.trail[i], f = i / n; g.strokeStyle = `rgba(170,225,255,${0.55 * f * f})`; g.lineWidth = Math.max(1, 5 * z * f); g.beginPath(); g.moveTo(this.wx(a.x), this.wy(a.y)); g.lineTo(this.wx(b.x), this.wy(b.y)); g.stroke(); }
      const x = this.wx(pod.x), y = this.wy(pod.y), L = Math.max(14, 34 * z);
      g.translate(x, y); g.rotate(pod.ang); g.drawImage(bolt('190,235,255'), -L * 0.8, -L * 0.22, L, L * 0.44);
      g.drawImage(glow('220,245,255'), -L * 0.3, -L * 0.3, L * 0.6, L * 0.6);
      g.restore();
    }
  }
  drawGhosts(g, z, dt) {
    for (const h of this.ghosts) {
      h.t += dt; const f = h.t / h.T; if (f >= 1) continue;
      const len = h.len * z * 1.55 * this.boost;
      g.save();
      if (h.land) { h.x += h.vx * dt; h.y += h.vy * dt; g.translate(this.wx(h.x), this.wy(h.y)); g.rotate(h.ang + Math.PI / 2); g.globalAlpha = 1 - f; const s = 1 - f * 0.55; g.drawImage(h.im, -len * s / 2, -len * s / 2, len * s, len * s); }
      else {
        // into hyperspace: drawn out along its heading and gone
        const d = f * f * 2600, st = 1 + f * f * 9;
        g.translate(this.wx(h.x + Math.cos(h.ang) * d), this.wy(h.y + Math.sin(h.ang) * d)); g.rotate(h.ang + Math.PI / 2); g.scale(1 / Math.sqrt(st), st);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = (1 - f) * 0.9; g.drawImage(h.im, -len / 2, -len / 2, len, len);
      }
      g.restore();
    }
    this.ghosts = this.ghosts.filter(h => h.t < h.T);
    // hyperspace streaks: the line of light a ship arrives along
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (const s of this.streaks) {
      s.t += dt; const f = s.t / s.T; if (f >= 1) continue;
      const x0 = this.wx(lerp(s.x0, s.e.x, f)), y0 = this.wy(lerp(s.y0, s.e.y, f)), x1 = this.wx(s.e.x), y1 = this.wy(s.e.y);
      if (!Number.isFinite(x0 + y0 + x1 + y1)) continue;
      const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, `rgba(${s.rgb},0)`); gr.addColorStop(1, `rgba(${s.rgb},${0.8 * (1 - f)})`);
      g.strokeStyle = gr; g.lineWidth = Math.max(1.5, s.w * z * (1 - f * 0.5)); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
    g.restore();
    this.streaks = this.streaks.filter(s => s.t < s.T);
  }

  // ---------------------------------------------------------------- weapons
  // Every weapon family has its own body in flight, so a fight reads as more than lights:
  //   blaster  short bright bolts              heavy   fat slow slugs with a dark heart
  //   ion      crackling blue-white orbs       flak    clusters of pellets that burst in the air
  //   plasma   rolling green-gold globes       nova    a blinding spear
  //   missile  a rocket with flame and smoke   torpedo a big one, with a long white wake
  //   mine     a dark studded sphere, blinking  (beams are drawn in drawBeams)
  drawShot(g, s, z) {
    const so = this.shotOff.get(s), sf = so ? clamp(1 - (this.t - so.t) / 0.22, 0, 1) : 0, t = this.t;
    const x = this.wx(s.x + (so ? so.x * sf : 0)), y = this.wy(s.y + (so ? so.y * sf : 0));
    if (x < -90 || x > this.W + 90 || y < -90 || y > this.H + 90) return;
    const fam = famOf(s), k = Math.max(0.75, z * 1.5) * this.boost * (1 + 0.22 * (mkOf(s) - 1)), ang = s.ang != null && (s.kind === 'missile' || s.kind === 'torpedo') ? s.ang : Math.atan2(s.vy, s.vx), rgb = hex2rgb(s.color || '#ffffff'), id = (s.x * 13 + s.y * 7) | 0;
    g.save(); g.translate(x, y);
    if (fam === 'mine') {
      const r = 21 * k, armed = s.armed !== false, bl = armed ? (Math.sin(t * 5 + (s.id || 0)) > 0.5 ? 1 : 0.1) : (Math.sin(t * 1.6) > 0.8 ? 0.8 : 0.05);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.28; g.drawImage(glow('255,60,40'), -r * 2.2, -r * 2.2, r * 4.4, r * 4.4); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.rotate(t * 0.3 + (s.id || 0)); g.drawImage(mine(), -r, -r, r * 2, r * 2); g.globalCompositeOperation = 'lighter'; g.globalAlpha = bl; g.drawImage(glow('255,50,40'), -r * 0.6, -r * 0.6, r * 1.2, r * 1.2);
      if (armed) { const ph = (t * 0.7 + (s.id || 0) * 0.3) % 1, pr = (s.radius || 160) * z * ph; g.globalAlpha = 1; g.strokeStyle = `rgba(255,70,50,${(1 - ph) * 0.4})`; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, pr, 0, TAU); g.stroke(); }
      g.restore(); return;
    }
    g.rotate(ang);
    if (fam === 'missile' || fam === 'torpedo') {
      const big = fam === 'torpedo' ? 2.1 : 1, L = 30 * k * big, h = L * 0.375, fl = L * (0.9 + 0.3 * Math.sin(t * 60 + id));
      g.globalCompositeOperation = 'lighter'; if (fam === 'torpedo') { g.globalAlpha = 0.7; g.drawImage(flame('200,225,255'), -L * 0.42 - fl * 0.5, -h * 0.22, fl * 0.5 * 112 / 96, h * 0.44); g.globalAlpha = 1; } else g.drawImage(flame('255,170,90'), -L * 0.42 - fl, -h * 0.45, fl * 112 / 96, h * 0.9);
      g.globalCompositeOperation = 'source-over'; g.drawImage(rocket(), -L * 0.5, -h * 0.5, L, h);
      g.restore();
      if (this.slow === 1 && (Math.abs(s.vx) + Math.abs(s.vy) > 5) && Math.random() < 0.7) {      // smoke laid in the world, so a weaving seeker draws its path
        const bx = s.x - Math.cos(ang) * 14 * big, by = s.y - Math.sin(ang) * 14 * big, wob = Math.sin(t * 9 + (s.id || id)) * 5;
        this.addPart({ k: 0, x: bx - Math.sin(ang) * wob, y: by + Math.cos(ang) * wob, vx: (Math.random() - 0.5) * 12, vy: (Math.random() - 0.5) * 12, life: fam === 'torpedo' ? 1.5 : 0.95, max: fam === 'torpedo' ? 1.5 : 0.95, size: fam === 'torpedo' ? 5 : 5.5, im: glow(fam === 'torpedo' ? '196,202,214' : '205,205,215'), add: false, drag: 1, grow: fam === 'torpedo' ? 2.4 : 2.2, alpha: fam === 'torpedo' ? 0.2 : 0.42 });      // (a torpedo's wake thin and grey at the tail, so the rocket reads and not a white blob)
      }
      return;
    }
    g.globalCompositeOperation = 'lighter';
    if (fam === 'heavy') {
      const L = 30 * k, h = 17 * k; g.drawImage(glow(rgb), -L * 1.5, -h * 0.9, L * 2.1, h * 1.8); g.fillStyle = `rgb(${rgb})`; g.beginPath(); g.ellipse(0, 0, L * 0.42, h * 0.36, 0, 0, TAU); g.fill();
      g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(60,30,0,0.75)'; g.beginPath(); g.ellipse(-L * 0.04, 0, L * 0.22, h * 0.17, 0, 0, TAU); g.fill();
      g.globalCompositeOperation = 'lighter'; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(L * 0.26, 0, L * 0.1, h * 0.14, 0, 0, TAU); g.fill();
    } else if (fam === 'ion') {
      const r = 10 * k * (0.9 + 0.15 * Math.sin(t * 40 + id)); g.drawImage(glow('170,200,255'), -r * 2, -r * 2, r * 4, r * 4); g.drawImage(glow('255,255,255'), -r * 0.9, -r * 0.9, r * 1.8, r * 1.8);
      g.strokeStyle = 'rgba(200,225,255,0.9)'; g.lineWidth = 1.1; g.lineJoin = 'bevel'; const rn = mulberry(id + ((t * 30) | 0));
      for (let i = 0; i < 3; i++) { const a = rn() * TAU; let px = Math.cos(a) * r * 0.5, py = Math.sin(a) * r * 0.5; g.beginPath(); g.moveTo(px, py); for (let q = 0; q < 3; q++) { px += Math.cos(a + (rn() - 0.5) * 2.4) * r * 0.75 - r * 0.5; py += Math.sin(a + (rn() - 0.5) * 2.4) * r * 0.75; g.lineTo(px, py); } g.stroke(); }
    } else if (fam === 'flak') {
      const rn = mulberry(id | 1); g.fillStyle = `rgb(${rgb})`;
      for (let i = 0; i < 4; i++) { const ox = (rn() - 0.5) * 22 * k, oy = (rn() - 0.5) * 14 * k, r = (1.6 + rn() * 1.4) * k; g.globalAlpha = 0.5; g.drawImage(glow(rgb), ox - r * 3, oy - r * 3, r * 6, r * 6); g.globalAlpha = 1; g.fillRect(ox - r * 0.7, oy - r * 0.7, r * 1.4, r * 1.4); }
    } else if (fam === 'plasma') {
      const r = 14 * k, a2 = t * 7 + id; g.drawImage(glow('110,235,90'), -r * 2.2, -r * 2.2, r * 4.4, r * 4.4); g.drawImage(glow('170,255,120'), -r * 1.2, -r * 1.2, r * 2.4, r * 2.4);
      g.drawImage(glow('255,225,110'), Math.cos(a2) * r * 0.38 - r * 0.6, Math.sin(a2) * r * 0.38 - r * 0.6, r * 1.2, r * 1.2); g.drawImage(glow('255,255,220'), Math.cos(a2 + 2.4) * r * 0.3 - r * 0.35, Math.sin(a2 + 2.4) * r * 0.3 - r * 0.35, r * 0.7, r * 0.7);
      g.globalAlpha = 0.5; g.drawImage(glow('110,235,90'), -r * 3.4, -r * 0.7, r * 2.6, r * 1.4);
    } else if (fam === 'nova') {
      const L = 150 * k, h = 9 * k; const gr = g.createLinearGradient(-L, 0, L * 0.12, 0); gr.addColorStop(0, 'rgba(255,240,190,0)'); gr.addColorStop(0.7, 'rgba(255,246,200,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(-L, 0); g.lineTo(-L * 0.1, -h); g.lineTo(L * 0.12, 0); g.lineTo(-L * 0.1, h); g.closePath(); g.fill();
      g.globalAlpha = 0.5; g.drawImage(glow('255,240,190'), -L, -h * 3.5, L * 1.2, h * 7); g.globalAlpha = 1; const fr = 34 * k; g.drawImage(flare(), -fr, -fr, fr * 2, fr * 2);
    } else if (fam === 'emp') {
      const r = 12 * k; g.drawImage(glow('200,225,255'), -r * 2, -r * 2, r * 4, r * 4); g.strokeStyle = 'rgba(220,235,255,0.8)'; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, r * (0.8 + 0.3 * Math.sin(t * 20)), 0, TAU); g.stroke();
    } else {
      const L = 28 * k, h = 11 * k; g.drawImage(bolt(rgb), -L * 0.8, -h / 2, L, h);
    }
    g.restore();
  }
  drawBeams(g, z, dt) {
    if (!this.beams.length) return;
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (const b of this.beams) {
      b.t -= dt;
      const o = b.owner, ol = o ? (SHIPS[o.type] || NOSHIP).len * 0.35 : 0, mz = o && o.titan ? this.titanPoint(o, b.slot != null ? 'hp' : 'emitters', b.slot) : o && b.slot != null ? this.muzzleOf(o, b.slot) : o ? this.fixedMuzzle(o, b.gun) : null;
      const x1 = this.wx(mz ? mz.x : o ? o.x + Math.cos(o.ang) * ol : b.x1), y1 = this.wy(mz ? mz.y : o ? o.y + Math.sin(o.ang) * ol : b.y1), x2 = this.wx(b.x2), y2 = this.wy(b.y2);
      const a = clamp(b.t * 12, 0, 1), k = Math.max(0.7, z * 1.5) * (b.big ? 2.8 * (0.85 + 0.3 * Math.random()) : 1);
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2);
      const pulse = 0.8 + 0.2 * Math.sin(this.t * 70 + x1);
      g.strokeStyle = `rgba(${b.rgb},${0.13 * a})`; g.lineWidth = 26 * k * pulse; g.stroke();
      g.strokeStyle = `rgba(${b.rgb},${0.2 * a})`; g.lineWidth = 13 * k; g.stroke();
      g.strokeStyle = `rgba(${b.rgb},${0.7 * a})`; g.lineWidth = 5 * k; g.stroke();
      g.strokeStyle = `rgba(255,255,255,${0.9 * a})`; g.lineWidth = 1.6 * k; g.stroke();
      { const fr = 30 * k * (0.7 + Math.random() * 0.6); g.globalAlpha = a; g.drawImage(flare(), x2 - fr, y2 - fr, fr * 2, fr * 2); g.globalAlpha = 1; }
      const gi = glow(b.rgb), r = 30 * k * (0.8 + Math.random() * 0.4);
      g.globalAlpha = a; g.drawImage(gi, x2 - r, y2 - r, r * 2, r * 2); g.drawImage(gi, x1 - r * 0.6, y1 - r * 0.6, r * 1.2, r * 1.2); g.globalAlpha = 1;
    }
    g.restore(); this.beams = this.beams.filter(b => b.t > 0);
  }

  // The port itself: other ships at their berths on the face of the world, dark and small with a
  // light or two, and the ring of pad lights the flagship rides over.
  drawBerths(g, V, park, z) {
    if (park.big) { const b = park.big, pl = V.dockedAt, tys = ['courier', 'hauler', 'courier', 'mule', 'hauler', 'courier'].filter(k => SHIPS[k]), rn0 = mulberry(pl.seed ^ 0xd0c5), a00 = park.alpha == null ? 1 : park.alpha, used = this.dockTaken && this.dockTaken.get(pl), t = this.t;
      (b.info.docks || []).forEach((q, i) => { const skip = rn0() < 0.3; if (!i || !tys.length || skip || (used && used.has(i))) return;      // dark ships at the other docks, where no real ship lies
        const dp = this.dockPose(pl, b, i), ty = tys[i % tys.length], spr = this.shipSprite(ty, 'trader'), len = SHIPS[ty].len * 1.15 * z, x = this.wx(dp.x), y = this.wy(dp.y);
        g.save(); g.translate(x, y); g.rotate(dp.ang + Math.PI / 2); g.globalAlpha = a00 * 0.4; g.drawImage(glow('0,0,0'), -len * 0.5 + 3, -len * 0.5 + 4, len, len); g.globalAlpha = a00; g.drawImage(spr.src, -len / 2, -len / 2, len, len); g.globalAlpha = a00 * 0.35; g.drawImage(this.shipDark(spr), -len / 2, -len / 2, len, len);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = a00 * (Math.sin(t * 1.7 + i * 2.3) > 0.6 ? 0.95 : 0.25); const r = Math.max(3, len * 0.06); g.drawImage(glow(i % 2 ? '255,90,70' : '120,255,170'), -r, -len * 0.3 - r, r * 2, r * 2); g.restore(); });
      return; }
    const pl = V.dockedAt, t = this.t, a0 = park.alpha == null ? 1 : park.alpha, rn = mulberry(pl.seed ^ 0xbe77), types = ['hauler', 'freighter', 'liner', 'courier', 'hauler'].filter(k => SHIPS[k]);
    for (let i = 0; i < 4 && types.length; i++) {
      const an = rn() * TAU, d = pl.size * (0.25 + rn() * 0.5), wx0 = pl.x + Math.cos(an) * d, wy0 = pl.y + Math.sin(an) * d, ty = types[(rn() * types.length) | 0], rot = rn() * TAU; if (Math.hypot(wx0 - park.x, wy0 - park.y) < pl.size * 0.4) continue;
      const spr = this.shipSprite(ty, 'trader'), len = (SHIPS[ty].len * 0.75) * z, x = this.wx(wx0), y = this.wy(wy0);
      g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = a0 * 0.4; g.drawImage(glow('0,0,0'), -len * 0.5 + 3, -len * 0.5 + 4, len, len); g.globalAlpha = a0 * 0.85; g.drawImage(this.shipDark(spr), -len / 2, -len / 2, len, len);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = a0 * (Math.sin(t * 1.7 + i * 2.3) > 0.6 ? 0.95 : 0.25); const r = Math.max(3, len * 0.07); g.drawImage(glow(i % 2 ? '255,90,70' : '120,255,170'), -r, -len * 0.3 - r, r * 2, r * 2); g.restore();
    }
    // pad lights under the flagship: a ring that runs
    const L = (SHIPS[V.ship.type] || NOSHIP).len * 1.55 * (park.scale || 1), px = this.wx(park.x), py = this.wy(park.y), R = L * z * 0.72;
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a0 * 0.16; g.drawImage(glow('255,200,140'), px - R * 1.9, py - R * 1.9, R * 3.8, R * 3.8);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, on = ((t * 4) | 0) % 12 === i || ((t * 4 + 6) | 0) % 12 === i, r = Math.max(2.5, R * 0.035) * (on ? 1.8 : 1); g.globalAlpha = a0 * (on ? 1 : 0.4); g.drawImage(glow(on ? '255,235,190' : '255,170,90'), px + Math.cos(a) * R - r, py + Math.sin(a) * R * 0.86 - r, r * 2, r * 2); }
    g.restore();
  }
  // In port the work shows: lighters run between the ship and the world with her cargo, and for
  // the first seconds alongside the yard's welders throw sparks off the hull.
  drawPortWork(g, V, park, z) {
    const pl = V.dockedAt, t = this.t, a0 = clamp((this.dockT - 0.6) / 1.2, 0, 1) * (park.alpha == null ? 1 : park.alpha); if (a0 <= 0) return;
    const ps = V.portStay, unloading = V.hasPortStay ? !!(ps && (V.now || 0) < ps.t0 + (ps.work != null ? ps.work : ps.secs)) : true, L0 = (SHIPS[V.ship.type] || NOSHIP).len * (park.scale || 1);
    // the yard at work for as long as the repair takes: welders' sparks, and drones circling the hull
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (let i = 0; unloading && i < 8; i++) {
      const f = (t / (5.5 + i * 0.7) + i * 0.23) % 1, out = f < 0.5, k = out ? f * 2 : 2 - f * 2, e = k * k * (3 - 2 * k), pa = pl.seed + i * 1.9;
      const lq = park.big && park.big.info.lighters && park.big.info.lighters.length ? this.bigPoint(pl, park.big, park.big.info.lighters[i % park.big.info.lighters.length]) : null, px = lq ? lq.x + Math.cos(pa) * 20 : park.x + Math.cos(pa) * pl.size * 0.42, py = lq ? lq.y + Math.sin(pa) * 20 : park.y + Math.sin(pa) * pl.size * 0.42, bow = Math.sin(e * Math.PI) * pl.size * 0.18 * (i % 2 ? 1 : -1);
      const wxp = lerp(park.x, px, e) + bow * 0.6, wyp = lerp(park.y, py, e) - bow, x = this.wx(wxp), y = this.wy(wyp), r = Math.max(3.5, 11 * z), al = a0 * Math.sin(k * Math.PI) * 0.95 + a0 * 0.1;
      const dx = (px - park.x) * (out ? 1 : -1), dy = (py - park.y) * (out ? 1 : -1), dl = Math.hypot(dx, dy) || 1, tl = Math.max(6, 20 * z);
      g.strokeStyle = `rgba(255,214,150,${al * 0.5})`; g.lineWidth = Math.max(1, r * 0.5); g.beginPath(); g.moveTo(x, y); g.lineTo(x - dx / dl * tl, y - dy / dl * tl); g.stroke();
      g.globalAlpha = al; g.drawImage(glow(out ? '255,214,150' : '170,220,255'), x - r, y - r, r * 2, r * 2);
    }
    g.restore();
    if (false) { const L = (SHIPS[V.ship.type] || NOSHIP).len * (park.scale || 1), a = Math.random() * TAU, rr = Math.random() * L * 0.4, x = park.x + Math.cos(a) * rr, y = park.y + Math.sin(a) * rr; this.sparks(x, y, 5, '255,225,160', 90); this.puff(x, y, 9, '200,230,255', 0.14, 0, 0, 0.6); }
  }
  // The yard at work for as long as the repair takes: a warm work-light under the hull, two weld
  // points crawling along the damaged side throwing sparks, and three drones, each with its lamp
  // and a thin beam to the place it is working on.
  drawRepair(g, V, park, z) {
    const t = this.t, a0 = clamp((this.dockT - 0.5) / 1, 0, 1) * (park.alpha == null ? 1 : park.alpha); if (a0 <= 0) return;
    const L0 = (SHIPS[V.ship.type] || NOSHIP).len * 1.55 * (park.scale || 1), ca = Math.cos(park.ang), sa = Math.sin(park.ang), side = (V.ship.id || 0) % 2 ? 1 : -1;
    const at = (f, l) => [park.x + ca * f * L0 + -sa * l * L0, park.y + sa * f * L0 + ca * l * L0], px = this.wx(park.x), py = this.wy(park.y), Lp = L0 * z;
    g.save(); g.globalCompositeOperation = 'lighter';
    g.globalAlpha = a0 * (0.16 + 0.04 * Math.sin(t * 3)); g.drawImage(glow('255,190,110'), px - Lp * 0.75, py - Lp * 0.75, Lp * 1.5, Lp * 1.5);
    const welds = [];
    for (let i = 0; i < 2; i++) { const f = Math.sin(t * (0.5 + i * 0.17) + i * 2.4) * 0.3, w = at(f, side * (0.1 + 0.05 * i)); welds.push(w); const x = this.wx(w[0]), y = this.wy(w[1]), fl = 0.55 + 0.45 * Math.sin(t * 61 + i * 9) * Math.sin(t * 23 + i), r = Math.max(7, Lp * 0.09) * (0.8 + 0.4 * fl);
      g.globalAlpha = a0 * clamp(fl, 0.2, 1); g.drawImage(glow('190,225,255'), x - r * 1.8, y - r * 1.8, r * 3.6, r * 3.6); g.drawImage(glow('255,255,255'), x - r * 0.6, y - r * 0.6, r * 1.2, r * 1.2);
      if (this.slow === 1 && Math.random() < 0.3) this.sparks(w[0], w[1], 3, '255,225,160', 140); }
    g.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const an = t * (0.5 + i * 0.13) + i * 2.1, d = at(Math.cos(an) * 0.62, Math.sin(an) * 0.42), x = this.wx(d[0]), y = this.wy(d[1]), w = welds[i % 2], r = Math.max(5, Lp * 0.035);
      g.globalAlpha = a0 * 0.35; g.strokeStyle = 'rgb(170,225,255)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(this.wx(w[0]), this.wy(w[1])); g.stroke();
      g.globalAlpha = a0 * 0.9; g.drawImage(glow('170,225,255'), x - r * 2, y - r * 2, r * 4, r * 4);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = a0; g.fillStyle = '#dfe8f2'; g.strokeStyle = '#0a0f18'; g.lineWidth = 1; g.beginPath(); g.rect(x - r * 0.5, y - r * 0.5, r, r); g.fill(); g.stroke(); g.globalCompositeOperation = 'lighter'; }
    g.restore();
  }
  // the crate the struck flagship spills (strike): baked once
  bakeCrate() { if (this.crate) return this.crate; const c = this.crate = mkCanvas(40), q = c.getContext('2d'); const gr = q.createLinearGradient(6, 6, 34, 34); gr.addColorStop(0, '#c9b891'); gr.addColorStop(0.5, '#7d6a48'); gr.addColorStop(1, '#2b2418'); q.fillStyle = gr; q.strokeStyle = 'rgba(0,0,0,0.7)'; q.lineWidth = 2; q.beginPath(); q.rect(8, 10, 24, 20); q.fill(); q.stroke(); q.fillStyle = '#ffcf6a'; q.fillRect(8, 17, 24, 3.5); q.strokeStyle = 'rgba(255,240,200,0.5)'; q.lineWidth = 1; q.strokeRect(11, 12.5, 18, 15); return this.crate; }
  // The fight changing hands: a breath of colour at the edge of the frame, cool when the lead
  // comes to us, red when it goes to them. And the struck flagship's scene: a cold dim, and a line
  // across from the tug if the patrol is taking her in tow.
  drawMomentum(g, V) {
    const v = this.vig, t = this.t, { W, H } = this;
    if (v) {
      const f = (t - v.t0) / v.T;
      if (f >= 1) this.vig = null;
      else {
        const a = Math.sin(Math.min(1, f * 3) * Math.PI / 2) * (1 - f) * (v.cold ? 0.5 : 0.3), c = v.cold ? '120,150,190' : v.us ? '90,200,255' : '255,70,50';
        const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.hypot(W, H) * 0.6); gr.addColorStop(0, `rgba(${c},0)`); gr.addColorStop(1, `rgba(${c},${a})`);
        g.save(); g.globalCompositeOperation = v.cold ? 'source-over' : 'lighter'; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
      }
    }
    const b = this.beaten;
    if (b) {
      const age = t - b.t0; if (age > b.T || !V.live || V.ship !== b.ship) { this.beaten = null; return; }
      if (b.tug && !b.tug.dead && !this.hudOff) {
        const k = smooth(1.2, 2.6, age) * (1 - smooth(b.T - 1, b.T, age)), x0 = this.wx(b.tug.x), y0 = this.wy(b.tug.y), x1 = this.wx(b.ship.x), y1 = this.wy(b.ship.y);
        g.save(); g.strokeStyle = `rgba(190,225,255,${0.7 * k})`; g.lineWidth = 1.6; g.setLineDash([10, 6]); g.lineDashOffset = -t * 24; g.beginPath(); g.moveTo(x0, y0); g.lineTo(lerp(x0, x1, k), lerp(y0, y1, k)); g.stroke(); g.restore();
      }
    }
  }
  // A duel is fought between two black bars; a boss arrives between them.
  drawLetterbox(g, V, dt) {
    const en = V.live && V.mode === 'space' ? V.encounter : null, age = en ? (V.now || 0) - (en.t0 || 0) : 99;
    const bt = this.beat, bage = bt ? this.t - bt.t0 : 99, quick = V.live && V.mode === 'space' && bt && (bt.kind === 'hunter' || bt.kind === 'nemesis' || bt.kind === 'feint' || bt.kind === 'duel') && bage < 2.8;      // a face-off: a moment between the bars
    const tc = this.tCam, titanBeat = V.live && tc && tc.big && this.t - tc.t0 < tc.T - 2.5;
    const on = !this.death && (quick || titanBeat || (en && ((en.kind === 'duel' && age < 9) || (en.kind === 'boss' && age < 3.5) || (en.kind === 'nemesis' && age < 3)))) ? 1 : 0;
    this.letter = lerp(this.letter, on, rate(on ? 3.5 : 2, dt));
    if (this.letter < 0.01) return;
    const h = this.H * 0.085 * this.letter; g.fillStyle = '#010206'; g.fillRect(0, 0, this.W, h); g.fillRect(0, this.H - h, this.W, h);
  }
  // The explorer's survey sweep: a ring of light out from the ship that answers on every world it
  // crosses. And what the survey found, adrift: a dead hull, or something stranger.
  drawScan(g, V, z, dt) {
    const sc = this.scan, t = this.t;
    if (sc && V.live) {
      sc.t += dt;
      if (sc.t > sc.T) this.scan = null;
      else if (sc.t > 0) {
        const f = sc.t / sc.T, R = sc.R * (1 - (1 - f) * (1 - f)), x = this.wx(sc.x), y = this.wy(sc.y), a = (1 - f) * (1 - f);
        g.save(); g.globalCompositeOperation = 'lighter';
        g.strokeStyle = `rgba(127,227,255,${0.07 * a})`; g.lineWidth = 90 * z; g.beginPath(); g.arc(x, y, Math.max(1, R - 50) * z, 0, TAU); g.stroke();
        g.strokeStyle = `rgba(160,235,255,${0.55 * a})`; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, R * z, 0, TAU); g.stroke();
        g.restore();
        for (const pl of V.sys.planets) if (!sc.hit.has(pl) && Math.hypot(pl.x - sc.x, pl.y - sc.y) < R) { sc.hit.add(pl); this.rings.push({ x: pl.x, y: pl.y, r: pl.size * 1.05, v: 90, a: 0.7, c: '127,227,255', w: 1.5 }); }
      }
    }
    // the explorer's close survey of a body: a band of light sweeping its face
    { const sv = this.surveyFx && t - this.surveyFx.t0 < 1.4 ? this.surveyFx.pl : null; let pl = sv;
      if (!pl && V.live && V.surveying) { let bd = 1e9; for (const q of V.sys.planets) { const d = Math.hypot(q.x - V.ship.x, q.y - V.ship.y); if (d < bd) { bd = d; pl = q; } } }
      if (pl) { const x = this.wx(pl.x), y = this.wy(pl.y), r = pl.size * z, ph = (t * 0.6) % 1, by = y - r + ph * 2 * r, hw = Math.sqrt(Math.max(0, r * r - (by - y) * (by - y)));
        g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createLinearGradient(0, by - r * 0.22, 0, by); gr.addColorStop(0, 'rgba(127,227,255,0)'); gr.addColorStop(1, 'rgba(127,227,255,0.3)');
        g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.fillStyle = gr; g.fillRect(x - r, by - r * 0.22, r * 2, r * 0.22); g.strokeStyle = 'rgba(190,240,255,0.9)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - hw, by); g.lineTo(x + hw, by); g.stroke(); g.restore();
        g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(127,227,255,0.3)'; g.lineWidth = 1; g.setLineDash([3, 6]); g.beginPath(); g.moveTo(this.sx(V.ship), this.sy(V.ship)); g.lineTo(x, by); g.stroke(); g.restore(); } }
    const finds = V.pack.finds; if (!finds) return;
    for (const f of finds) {
      const x = this.wx(f.x), y = this.wy(f.y); if (x < -120 || x > this.W + 120 || y < -120 || y > this.H + 120) continue;
      const age = t - f.t0, a = clamp(age / 1.2, 0, 1), gl = 0.5 + 0.5 * Math.sin(t * 1.7 + f.seed);
      g.save(); g.translate(x, y);
      if (f.big) {
        // an artifact: a small hard shape with a light that is not a star's
        const r = Math.max(7, 26 * z);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * (0.35 + 0.3 * gl); g.drawImage(glow('190,140,255'), -r * 3, -r * 3, r * 6, r * 6);
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = a; g.rotate(f.ang + t * 0.15);
        g.fillStyle = '#1b1530'; g.strokeStyle = 'rgba(215,180,255,0.9)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.55, 0); g.lineTo(0, r); g.lineTo(-r * 0.55, 0); g.closePath(); g.fill(); g.stroke();
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * gl; g.drawImage(flare(), -r * 1.6, -r * 1.6, r * 3.2, r * 3.2);
      } else {
        // a derelict: a dark hull turning slowly, one working light
        const spr = this.shipSprite(SHIPS.hauler ? 'hauler' : Object.keys(SHIPS)[0], 'trader'), len = Math.max(18, 150 * z);
        g.rotate(f.ang + t * 0.05); g.globalAlpha = a * 0.92; g.drawImage(this.shipDark(spr), -len / 2, -len / 2, len, len);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * (gl > 0.9 ? 1 : 0.12); const r = Math.max(4, len * 0.09); g.drawImage(glow('255,200,120'), -r, -len * 0.3 - r, r * 2, r * 2);
      }
      g.restore();
      if (age < 2.2) { const k = age / 2.2; g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(127,227,255,${(1 - k) * 0.7})`; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, (30 + k * 140) * z, 0, TAU); g.stroke(); g.restore(); }
    }
  }

  // ---------------------------------------------------------------- particles
  // k 0: a soft blob (a baked glow, never a gradient per frame)   1: a spark, drawn as a streak
  // k 2: a tumbling piece of wreckage
  stepParts(dt, V) {
    const ps = this.parts; let n = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]; p.life -= dt; if (p.life <= 0) continue;
      if (p.home && V.live) { const h = p.home, dx = h.x - p.x, dy = h.y - p.y, dd = Math.hypot(dx, dy) || 1, f = 1 - p.life / p.max; p.vx = lerp(p.vx, h.vx + dx / dd * 700, f * dt * 6); p.vy = lerp(p.vy, h.vy + dy / dd * 700, f * dt * 6); if (dd < 30) continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; const d = Math.pow(1 / (1 + p.drag), dt * 2); p.vx *= d; p.vy *= d; if (p.vr) p.rot += p.vr * dt;
      ps[n++] = p;
    }
    ps.length = n;
    for (const l of this.lights) l.a *= Math.exp(-l.k * dt);
    if (this.lights.length) this.lights = this.lights.filter(l => l.a > 0.03);
    if (this.lights.length > 14) this.lights.splice(0, this.lights.length - 14);
  }
  drawParts(g, z, additive) {
    const W = this.W, H = this.H;
    g.save(); g.globalCompositeOperation = additive ? 'lighter' : 'source-over'; g.lineCap = 'round';
    for (const p of this.parts) {
      if (p.k === 2 ? additive : p.k === 1 || p.k === 3 ? !additive : !!p.add !== additive) continue;
      const f = p.life / p.max, x = this.wx(p.x), y = this.wy(p.y);
      if (x < -80 || x > W + 80 || y < -80 || y > H + 80) continue;
      if (p.k === 3) {
        // a shard of shield: a sliver of light turning as it flies
        const sz = Math.max(2, p.size * z), c = Math.cos(p.rot), sn = Math.sin(p.rot);
        g.fillStyle = `rgba(175,230,255,${clamp(f * 1.3, 0, 0.9)})`; g.beginPath(); g.moveTo(x + c * sz, y + sn * sz); g.lineTo(x - sn * sz * 0.22, y + c * sz * 0.22); g.lineTo(x - c * sz * 0.6, y - sn * sz * 0.6); g.lineTo(x + sn * sz * 0.22, y - c * sz * 0.22); g.closePath(); g.fill();
      } else if (p.k === 1) {
        const sx = p.vx * z * 0.035, sy = p.vy * z * 0.035;
        g.strokeStyle = `rgba(${p.rgb},${clamp(f * 1.4, 0, 1)})`; g.lineWidth = Math.max(0.8, p.size * Math.max(0.6, z) * (0.4 + 0.6 * f));
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - sx - 0.5, y - sy); g.stroke();
      } else if (p.k === 2) {
        const s = Math.max(1.5, p.size * z * 1.5), age = p.max - p.life;
        g.save(); g.translate(x, y); g.rotate(p.rot); g.globalAlpha = clamp(p.life / 1.2, 0, 1); g.drawImage(p.im, -s, -s, s * 2, s * 2);
        if (age < 1.6 && !p.cold) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = (1 - age / 1.6) * 0.8; g.drawImage(glow('255,140,60'), -s * 1.4, -s * 1.4, s * 2.8, s * 2.8); }
        g.restore();
      } else {
        const size = p.size * z * (1 + (1 - f) * (p.grow || 0)) * 1.8;
        if (size < 0.5) continue;
        g.globalAlpha = clamp(f * (p.alpha || 1) * (additive ? 1.15 : 1), 0, 1);
        g.drawImage(p.im, x - size, y - size, size * 2, size * 2);
      }
    }
    // the light an explosion throws on the dust around it
    if (additive) for (const l of this.lights) { const r = l.r * z * 0.9; g.globalAlpha = clamp(l.a * 0.16, 0, 0.3); g.drawImage(glow('255,214,170'), this.wx(l.x) - r, this.wy(l.y) - r, r * 2, r * 2); }
    g.restore();
  }
  drawRings(g, z, dt) {
    if (!this.rings.length) return;
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const r of this.rings) {
      r.r += r.v * dt; r.v *= Math.pow(0.35, dt); r.a *= Math.pow(0.03, dt);
      if (r.r <= 0.5) { r.a = 0; continue; }
      const x = this.wx(r.x), y = this.wy(r.y), rr = r.r * z, a = clamp(r.a, 0, 1);
      g.strokeStyle = `rgba(${r.c},${a * 0.25})`; g.lineWidth = r.w * 3.2 * Math.max(0.5, z); g.beginPath(); g.arc(x, y, rr, 0, TAU); g.stroke();
      g.strokeStyle = `rgba(${r.c},${a})`; g.lineWidth = r.w * Math.max(0.5, z); g.stroke();
    }
    g.restore(); this.rings = this.rings.filter(r => r.a > 0.02);
  }

  // ---------------------------------------------------------------- overlay (hidden in cinema mode)
  text(g, s, x, y, fill, ls = 0) {
    if (ls && 'letterSpacing' in g) g.letterSpacing = ls + 'px';
    g.lineWidth = 3; g.strokeStyle = 'rgba(2,4,12,0.6)'; g.lineJoin = 'round'; g.strokeText(s, x, y);
    g.fillStyle = fill; g.fillText(s, x, y);
    if (ls && 'letterSpacing' in g) g.letterSpacing = '0px';
  }
  width(g, s, font, ls = 0) {
    const k = font + '|' + ls + '|' + s; let w = this.measure.get(k);
    if (w == null) { if (this.measure.size > 600) this.measure.clear(); g.font = font; w = g.measureText(s).width + (('letterSpacing' in g) ? ls * s.length : 0); this.measure.set(k, w); }
    return w;
  }
  drawHud(g, V, z, dt) {
    if (!V.live || V.mode !== 'space') return;
    const { W, H } = this, t = this.t, ship = V.ship, sf = this.safe;
    const live = new Set(V.ents), sel = V.sel && !V.sel.dead && live.has(V.sel) ? V.sel : null;
    this.selBox = null;
    { // the flagship's pennant: a chevron in her own colour above the hull, whatever is flying beside her
      const fx = this.sx(ship), fy = this.sy(ship), fl = (SHIPS[ship.type] || NOSHIP).len * z * 1.55 * this.boost, py = fy - Math.max(18, fl * 0.5) - 12, bob = Math.sin(t * 2.2) * 1.5;
      g.save(); g.translate(fx, py + bob); g.fillStyle = 'rgba(127,227,255,0.95)'; g.strokeStyle = 'rgba(2,6,16,0.8)'; g.lineWidth = 2; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(-7, -6); g.lineTo(0, 1); g.lineTo(7, -6); g.lineTo(7, -1.5); g.lineTo(0, 6); g.lineTo(-7, -1.5); g.closePath(); g.stroke(); g.fill(); g.restore();
      this.selBox2 = { x0: fx - 12, x1: fx + 12, y0: py - 10, y1: py + 10 }; }
    g.save(); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    // hull and shield arcs under every damaged hostile
    for (const e of V.ents) {
      if (!hostile(e) || e.dead || e === sel || !(e.hull < e.hullMax || e.shield < e.shieldMax) || (e.ambush && !this.shown.has(e))) continue;
      const x = this.sx(e), y = this.sy(e); if (x < 0 || x > W || y < 0 || y > H) continue;
      const len = (SHIPS[e.type] || NOSHIP).len * z * 1.55 * this.boost, w = clamp(len * 0.5, 22, 60), by = y - len * 0.5 - 8;
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x - w / 2, by, w, 2.5);
      g.fillStyle = e.disabled ? '#ffc46a' : '#ff6a5a'; g.fillRect(x - w / 2, by, w * clamp(e.hull / e.hullMax, 0, 1), 2.5);
      if (e.shieldMax) { g.fillStyle = '#5ac8ff'; g.fillRect(x - w / 2, by - 3, w * clamp(e.shield / e.shieldMax, 0, 1), 1.5); }
    }
    // target brackets (small craft being swatted in passing get none: a thin bar is enough)
    if (sel && !(sel.trash && !V.fight)) {
      const x = this.sx(sel), y = this.sy(sel), sh = SHIPS[sel.type] || NOSHIP, len = sh.len * z * 1.55 * this.boost;
      if (x > -60 && x < W + 60 && y > -60 && y < H + 60) {
        const foe = hostile(sel), col = sel.disabled ? '255,196,106' : foe ? '255,106,90' : allied(sel) ? '125,240,168' : '143,196,255';
        const lockf = clamp((t - this.selT) / 0.4, 0, 1), ease = 1 - (1 - lockf) * (1 - lockf);
        const r = Math.max(20, len * 0.58) * lerp(2.3, 1, ease), c = Math.max(6, r * 0.34), a = 0.35 + 0.6 * ease;
        g.strokeStyle = `rgba(${col},${a})`; g.lineWidth = 1.6; g.lineCap = 'square';
        if (sel.disabled) g.setLineDash([4, 4]);
        g.beginPath();
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(x + sx * r, y + sy * (r - c)); g.lineTo(x + sx * r, y + sy * r); g.lineTo(x + sx * (r - c), y + sy * r); }
        g.stroke(); g.setLineDash([]);
        // bars above, name and range below
        const w = clamp(r * 1.5, 34, 90), by = y - r - 9;
        g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x - w / 2, by, w, 3);
        g.fillStyle = `rgba(${col},0.95)`; g.fillRect(x - w / 2, by, w * clamp(sel.hull / sel.hullMax, 0, 1), 3);
        if (sel.shieldMax) { g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x - w / 2, by - 4, w, 2); g.fillStyle = '#5ac8ff'; g.fillRect(x - w / 2, by - 4, w * clamp(sel.shield / sel.shieldMax, 0, 1), 2); }
        const dist = Math.hypot(sel.x - ship.x, sel.y - ship.y);
        { const bw = Math.max(this.width(g, (sel.name || sh.name).toUpperCase(), F_UI(13, 600), 1.2) + 40, w + 30); this.selBox = { x0: x - bw / 2, x1: x + bw / 2, y0: y - r - 18, y1: y + r + 36 }; }
        g.globalAlpha = ease; g.font = F_UI(13, 600);
        this.text(g, (sel.name ? (sel.nem ? '☠☠ ' : '☠ ') + sel.name : (sel.rank || '') + sh.name).toUpperCase(), x, y + r + 16, sel.nem ? 'rgb(255,150,225)' : `rgba(${col},1)`, 1.2);
        g.font = F_UI(11, 500);
        this.text(g, sel.disabled ? (dist < 400 ? 'BOARDING' : 'DISABLED') + '  ·  ' + Math.round(dist) : foe ? (sel.nem ? 'NEMESIS  ·  ' : sel.dread ? 'DEADLY  ·  ' : sel.hunter ? 'BOUNTY HUNTER  ·  ' : sel.boss ? 'BOSS  ·  ' : sel.name && sel.rank ? sel.rank.toUpperCase() + ' ·  ' : '') + Math.round(dist) : (this.tag(sel) || (allied(sel) ? 'ESCORT' : GOVS[sel.team] ? GOVS[sel.team].short : 'SHIP')).toUpperCase(), x, y + r + 29, `rgba(${col},0.75)`, 1);
        // a veteran wears one pip, an elite two
        const pips = sel.rank ? (/elite/i.test(sel.rank) ? 2 : 1) : 0;
        for (let i = 0; i < pips; i++) { const qx = x + w / 2 + 8 + i * 8, qy = by + 1; g.fillStyle = '#ffd98a'; g.beginPath(); g.moveTo(qx, qy - 3.5); g.lineTo(qx + 3, qy); g.lineTo(qx, qy + 3.5); g.lineTo(qx - 3, qy); g.closePath(); g.fill(); }
        g.globalAlpha = 1;
        // boarding: a line thrown across to the helpless ship
        const bd = V.boarding && V.boarding.id === sel.id ? V.boarding : null;
        if (bd) {
          // alongside and going aboard: the ring fills as the count runs, and runs back if we drift off
          const f = clamp(bd.t / Math.max(0.1, bd.total), 0, 1), rr = r * 1.42;
          g.lineCap = 'butt'; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.stroke();
          g.strokeStyle = `rgba(255,217,138,${0.75 + 0.25 * Math.sin(t * 9)})`; g.lineWidth = 3.4; g.beginPath(); g.arc(x, y, rr, -Math.PI / 2, -Math.PI / 2 + TAU * f); g.stroke();
          for (let i = 0; i < 12; i++) { const a = i / 12 * TAU - Math.PI / 2; g.strokeStyle = 'rgba(255,235,190,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + Math.cos(a) * (rr + 4), y + Math.sin(a) * (rr + 4)); g.lineTo(x + Math.cos(a) * (rr + 8), y + Math.sin(a) * (rr + 8)); g.stroke(); }
          g.font = F_UI(11, 600); this.text(g, 'BOARDING  ' + Math.max(0, bd.total - bd.t).toFixed(1) + 's', x, y - rr - 10, 'rgb(255,217,138)', 1.2);
        }
        if (sel.squad && sel.squad.m && sel.squad.m.length > 1 && !sel.disabled) {
          // the squadron the target flies with: thin lines from its leader
          const L0 = sel.squad.lead || sel; g.strokeStyle = `rgba(${col},0.5)`; g.lineWidth = 1.2; g.setLineDash([4, 6]);
          for (const m of sel.squad.m) if (m !== L0 && !m.dead && !(m.ambush && !this.shown.has(m))) { g.beginPath(); g.moveTo(this.wx(L0.x), this.wy(L0.y)); g.lineTo(this.wx(m.x), this.wy(m.y)); g.stroke(); }
          g.setLineDash([]);
        }
        if (sel.disabled && dist < 900) {
          const px = this.wx(ship.x), py = this.wy(ship.y), near = 1 - clamp(dist / 900, 0, 1);
          g.strokeStyle = `rgba(255,217,138,${0.25 + 0.5 * near})`; g.lineWidth = 1.5; g.setLineDash([6, 7]); g.lineDashOffset = -t * 30;
          g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke(); g.setLineDash([]);
          g.strokeStyle = `rgba(255,217,138,${0.3 + 0.4 * Math.sin(t * 6) * near})`; g.beginPath(); g.arc(x, y, r * (1.25 + 0.08 * Math.sin(t * 6)), 0, TAU); g.stroke();
        }
      }
    }
    // a seeker getting its lock: a ring that closes on the ship it is meant for
    for (const k of this.locks) {
      const f = (t - k.t0) / k.T, e = k.e; if (f >= 1.25 || !e || e.dead) { k.done = true; continue; }
      const x = this.wx(e.x), y = this.wy(e.y), len = (SHIPS[e.type] || NOSHIP).len * z * 1.55 * this.boost, own = e === ship, c = own ? '255,90,70' : '255,190,110';
      const r = Math.max(18, len * 0.55) * lerp(2.4, 1, clamp(f, 0, 1)), a = f < 1 ? 0.35 + 0.5 * f : (1.25 - f) * 4 * (Math.sin(t * 40) > 0 ? 1 : 0.3);
      g.strokeStyle = `rgba(${c},${a})`; g.lineWidth = own ? 2 : 1.4; g.beginPath();
      for (let i = 0; i < 4; i++) { const a0 = i * Math.PI / 2 + t * 2.5; g.moveTo(x + Math.cos(a0 + 0.25) * r, y + Math.sin(a0 + 0.25) * r); g.arc(x, y, r, a0 + 0.25, a0 + Math.PI / 2 - 0.25); }
      g.stroke();
      if (own && f > 0.35) { g.font = F_UI(11, 600); this.text(g, f < 1 ? 'MISSILE LOCK' : 'LAUNCH', x, y - r - 8, `rgba(${c},${Math.min(1, a + 0.3)})`, 1.4); }
    }
    if (this.locks.length) this.locks = this.locks.filter(k => !k.done);
    // floating credit for a kill or a boarding
    g.font = F_UI(15, 600);
    for (const f of this.texts) { f.t += dt; const k = f.t / f.T; if (k >= 1) continue; g.globalAlpha = k < 0.15 ? k / 0.15 : 1 - smooth(0.6, 1, k); this.text(g, f.text, this.wx(f.x), this.wy(f.y) - 34 * (1 - (1 - k) * (1 - k)), `rgb(${f.rgb})`, 1.2); }
    g.globalAlpha = 1; this.texts = this.texts.filter(f => f.t < f.T);
    // a seeker coming for the flagship: a tick on the missile itself, or at the edge of the screen pointing at it
    { let n = 0; for (const q of V.shots) { if ((q.kind !== 'missile' && q.kind !== 'torpedo') || q.target !== ship || ++n > 6) continue;
        const mx = this.wx(q.x), my = this.wy(q.y), on = mx > sf.l + 6 && mx < sf.r - 6 && my > sf.t + 6 && my < sf.b - 6, bl = 0.55 + 0.45 * Math.sin(t * 16);
        if (on) { g.strokeStyle = `rgba(255,80,60,${bl})`; g.lineWidth = 1.4; g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.moveTo(mx + Math.cos(a) * 9, my + Math.sin(a) * 9); g.lineTo(mx + Math.cos(a) * 15, my + Math.sin(a) * 15); } g.stroke(); }
        else { const px0 = this.wx(ship.x), py0 = this.wy(ship.y), a = Math.atan2(my - py0, mx - px0), ex = clamp(mx, sf.l + 14, sf.r - 14), ey = clamp(my, sf.t + 14, sf.b - 14); g.save(); g.translate(ex, ey); g.rotate(a); g.fillStyle = `rgba(255,80,60,${bl})`; g.beginPath(); g.moveTo(9, 0); g.lineTo(-5, -5); g.lineTo(-5, 5); g.closePath(); g.fill(); g.fillRect(-11, -1.5, 5, 3); g.restore(); } } }
    // edge arrows: what matters and is not in frame
    const inset = 30, L = sf.l + inset, R = sf.r - inset, T = sf.t + inset, B = sf.b - inset;
    const px = clamp(this.wx(ship.x), L + 40, R - 40), py = clamp(this.wy(ship.y), T + 40, B - 40);
    const arrow = (wxp, wyp, col, label, strong) => {
      const x = this.wx(wxp), y = this.wy(wyp);
      if (x > sf.l + 8 && x < sf.r - 8 && y > sf.t + 8 && y < sf.b - 8) return;
      const dx = x - px, dy = y - py; let k = Infinity;
      if (dx > 0) k = Math.min(k, (R - px) / dx); else if (dx < 0) k = Math.min(k, (L - px) / dx);
      if (dy > 0) k = Math.min(k, (B - py) / dy); else if (dy < 0) k = Math.min(k, (T - py) / dy);
      const ex = px + dx * k, ey = py + dy * k, a = Math.atan2(dy, dx), s = strong ? 10 : 7, pulse = strong ? 0.75 + 0.25 * Math.sin(t * 5) : 1;
      g.save(); g.translate(ex, ey); g.rotate(a); g.fillStyle = `rgba(${col},${(strong ? 0.95 : 0.5) * pulse})`;
      g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.8, -s * 0.75); g.lineTo(-s * 0.35, 0); g.lineTo(-s * 0.8, s * 0.75); g.closePath(); g.fill(); g.restore();
      const tx = clamp(ex - Math.cos(a) * 30, L + 30, R - 30), ty = clamp(ey - Math.sin(a) * 24 + 4, T + 12, B - 4);
      g.font = F_UI(strong ? 12 : 11, 600); this.text(g, label, tx, ty, `rgba(${col},${strong ? 0.95 : 0.6})`, 1);
    };
    const dk = (e) => { const d = Math.hypot(e.x - ship.x, e.y - ship.y); return d >= 1000 ? (d / 1000).toFixed(1) + 'k' : Math.round(d / 10) * 10 + ''; };
    let shown = 0;
    for (const e of V.ents) {
      if (!hostile(e) || e.dead || shown >= 4 || (e.ambush && !this.shown.has(e))) continue;
      const d = Math.hypot(e.x - ship.x, e.y - ship.y);
      if (!(e === sel || (e.target === ship && d < 4200) || (!e.disabled && d < 2400))) continue;
      shown++; arrow(e.x, e.y, e.disabled ? '255,196,106' : '255,106,90', (e.name ? e.name.toUpperCase() + '  ' : '') + dk(e), true);
    }
    const goal = V.ap.goal && V.ap.goal.planet != null && Math.floor(V.ap.goal.planet / 10) === V.sys.id ? V.sys.planets[V.ap.goal.planet % 10] : null;
    const jp = !goal && V.ap.route && V.ap.route.length ? V.pack.jps.find(j => j.to === V.ap.route[0]) : null, dest = goal || jp;
    if (dest && !V.manual) arrow(dest.x, dest.y, '170,205,255', dest.name.toUpperCase() + '  ' + dk(dest), false);
    g.restore();
  }
  // Names. Laid out in order of importance; a label that would land on a more important one tries
  // the other side of its object and otherwise fades out. They are drawn after the ships, so a
  // ship never crosses over a name.
  drawLabels(g, V, z, dt) {
    const { W, H } = this, items = [], ship = V.ship, docked = V.mode === 'docked';
    const goalId = V.ap.goal && V.ap.goal.planet != null ? V.ap.goal.planet : -1, next = V.ap.route && V.ap.route.length ? V.ap.route[0] : -1;
    const nameF = F_NAME(12, 700), subF = F_UI(11, 500);
    // in a fight the frame belongs to the ships: worlds and lanes fall back, and only the escorts (short) and whatever the pointer is on keep a name
    const fight = this.fightW = lerp(this.fightW, V.live && V.mode === 'space' && (V.fight || this.stat.engaged) ? 1 : 0, rate(3, dt)), calm = 1 - fight;
    const ms = this.mouse, over = (x, y, rr) => ms && Math.hypot(ms.x - x, ms.y - y) < Math.max(44, rr);
    for (const p of V.sys.planets) {
      const x = this.wx(p.x), r = this.rad(p, V.sys) * z, y = this.wy(p.y);
      if (x < -40 || x > W + 40 || y < -r - 40 || y > H + r) continue;
      if (docked && p === V.dockedAt && r > Math.min(W, H) * 0.6) continue;      // berthed at a great station that fills the frame: the port panel names it, and a label has nowhere to go but across her
      const near = Math.hypot(p.x - ship.x, p.y - ship.y) < 1700 || p.id === goalId || docked;
      let sub = null, c2 = null;
      if (near && r > 14 && (fight < 0.5 || over(x, y, r))) sub = p.inhabited ? (p.visitedOnce ? `TECH ${p.tech}` : 'UNCHARTED') : 'UNINHABITED';
      const evk = this.evAt.get(p.id), evn = evk && DATA.EVENTS && DATA.EVENTS[evk] ? DATA.EVENTS[evk].name : null;
      const held = V.control && V.control.gov && GOVS[V.control.gov] ? V.control : null;
      const nt = this.noticeOf(p, V), wasCl = this.cleared.has(p.id), left = nt && nt.until != null ? Math.max(0, nt.until - (V.now || 0)) : null;
      const rv = this.revolt && this.revolt.has(V.sys.id) && p.inhabited;
      const state = wasCl ? 'CLEARED' : rv && !nt ? 'IN REVOLT' : nt ? 'UNDER NOTICE' + (left != null ? '  ·  ' + (left >= 90 ? Math.ceil(left / 90) + ' DAYS' : Math.ceil(left) + ' SEC') : nt.n != null ? '  ·  ' + nt.n : '') : held && p.inhabited ? 'HELD BY ' + GOVS[held.gov].short.toUpperCase() : p.closed ? 'PORTS CLOSED' : p.plague ? 'QUARANTINE' : evn ? evn.toUpperCase() : p.tribute ? 'PAYS TRIBUTE' : null;
      if (state && r > 9 && (fight < 0.5 || over(x, y, r))) { sub = sub ? sub + '  ·  ' + state : state; c2 = wasCl ? '150,155,165' : nt ? '255,255,255' : held && p.inhabited ? hex2rgb(GOVS[held.gov].color) : p.closed || evk === 'blockade' ? '255,130,110' : p.plague || evk === 'outbreak' ? '170,220,110' : '255,217,138'; }
      const a = (p.inhabited ? 0.9 : 0.55) * (r < 9 ? 0.55 : 1) * (docked && p === V.dockedAt ? 0.75 : 1) * (over(x, y, r) ? 1 : 0.4 + 0.6 * calm);
      items.push({ id: 'p' + p.id, x, y: y + r + 20, alt: y - r - (sub ? 24 : 10), l1: p.name.toUpperCase(), l2: sub, c2, f1: nameF, ls: 2, col: p.inhabited ? '214,232,255' : '160,170,190', a, pri: p.id === goalId ? 100 : p.inhabited ? 60 : 30 });
    }
    if (!docked || this.docked < 0.9) for (const jp of V.pack.jps) {
      const x = this.wx(jp.x), y = this.wy(jp.y), r = 95 * z;
      if (x < -40 || x > W + 40 || y < -60 || y > H + 60) continue;
      items.push({ id: 'j' + jp.to, x, y: y + r + 18, alt: y - r - 22, l1: jp.name.toUpperCase(), l2: 'HYPERLANE', f1: nameF, ls: 2, col: '170,205,255', a: (jp.to === next ? 0.95 : 0.6) * (0.35 + 0.65 * calm), pri: jp.to === next ? 90 : 40 });
    }
    if (V.live && V.mode === 'space') for (const e of V.ents) if ((e.name || e.cap || e.titan) && !e.dead && e !== V.sel && !(e.ambush && !this.shown.has(e))) {
      // (round twelve: a capital is named by her class, a titan by her own name and her people; a titan's label keeps to the screen while any of her is on it)
      const nm = e.name || (SHIPS[e.type] || NOSHIP).name || 'Ship', tsub = e.titan ? ((GOVS[e.gov] ? GOVS[e.gov].adj + ' titan' : 'Titan') + (e.mood === 'ally' ? ' · ally' : e.dormant ? ' · asleep' : '')).toUpperCase() : null;
      let len = (SHIPS[e.type] || NOSHIP).len * z * 1.55 * this.boost; const x = e.titan ? clamp(this.sx(e), 90, W - 90) : this.sx(e); let y = this.sy(e);
      if (e.titan) { const sx0 = this.sx(e), sy0 = this.sy(e); if (sx0 < -len * 0.45 || sx0 > W + len * 0.45 || sy0 < -len * 0.45 || sy0 > H + len * 0.45) continue; len *= 0.72; const sf0 = this.safe; y = clamp(y, sf0.t + 30 - len * 0.5 + 16, sf0.b - 50 + len * 0.5 - 16); }
      else if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue;
      const hov = over(x, y, len * 0.6);
      if (fight > 0.5 && !hov && !e.escort && !e.nem && !e.boss && !e.dread && !e.picket && !e.titan && !e.cap) continue;
      if (!hostile(e)) {      // friends and neutrals with a name: small, in their own colour
        const mine = allied(e) || !!e.friend || !!e.saved, short = fight > 0.5 && !hov ? nm.replace(/\s*[("].*$/, '').split(' ').slice(0, 2).join(' ') : nm;
        if (len > 18) items.push({ id: 'e' + e.id, x, y: y + len * 0.5 + 16, alt: y - len * 0.5 - 10, l1: short.toUpperCase(), l2: tsub ? tsub : e.picket ? 'HOLDS THE GATE' : e.taleRole === 'militia' ? 'MILITIA' : (e.friend || e.saved) && (fight < 0.5 || hov) ? 'FRIEND' : fight < 0.5 || hov ? (this.tag(e) || '').toUpperCase() || null : null, plate: e.picket ? 2 : 0, f1: F_UI(11, 600), ls: 1, col: mine ? '125,240,168' : '170,190,215', a: mine ? 0.8 : 0.6, pri: mine ? 50 : 35 });
        continue;
      }
      items.push({ id: 'e' + e.id, x, y: y - len * 0.5 - 16, alt: y + len * 0.5 + 20, l1: (e.nem ? '☠☠ ' : '☠ ') + nm.toUpperCase(), l2: e.nem ? 'NEMESIS' : e.dread ? (e.titan ? 'DEADLY · TITAN' : 'DEADLY') : tsub ? tsub : e.hunter ? 'BOUNTY HUNTER' : e.boss ? 'BOSS' : e.rank ? e.rank.trim().toUpperCase() : null, c2: e.nem ? '255,120,220' : e.dread ? '255,70,80' : null, plate: e.nem ? 1 : e.dread ? 2 : 0, f1: F_UI(e.nem ? 13 : 12, 600), ls: 1, col: e.nem ? '255,150,225' : '255,154,138', a: 0.95, pri: e.nem ? 95 : 80 });
    }
    items.sort((a, b) => b.pri - a.pri);
    const placed = [this.selBox, this.selBox2].filter(Boolean), seen = new Set(), sfr = this.safe, pans = this.panels;
    g.save(); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (const it of items) {
      const w = Math.max(this.width(g, it.l1, it.f1, it.ls), it.l2 ? this.width(g, it.l2, subF, 1.5) : 0) + 12, h = it.l2 ? 30 : 17;
      let y = it.y, ok = false;
      for (const cand of [it.y, it.alt]) {
        const bx = { x0: it.x - w / 2, x1: it.x + w / 2, y0: cand - 13, y1: cand - 13 + h };
        if (bx.y0 < sfr.t || bx.y1 > H - 4 || bx.x1 < sfr.l || bx.x0 > W) continue;
        if (pans.some(q => bx.x0 < q.x1 && bx.x1 > q.x0 && bx.y0 < q.y1 && bx.y1 > q.y0)) continue;
        if (!placed.some(q => bx.x0 < q.x1 && bx.x1 > q.x0 && bx.y0 < q.y1 && bx.y1 > q.y0)) { placed.push(bx); y = cand; ok = true; break; }
      }
      seen.add(it.id);
      const st = this.labelA.get(it.id) || { a: 0, y }; if (ok) st.y = y;
      st.a = lerp(st.a, ok ? 1 : 0, rate(ok ? 4 : 8, dt)); this.labelA.set(it.id, st);
      if (st.a < 0.02) continue;
      g.globalAlpha = it.a * st.a;
      if (it.plate) { g.fillStyle = it.plate === 2 ? 'rgba(30,2,6,0.72)' : 'rgba(40,6,30,0.62)'; g.strokeStyle = it.plate === 2 ? 'rgba(230,50,60,0.8)' : 'rgba(255,120,220,0.7)'; g.lineWidth = 1; g.beginPath(); g.rect(it.x - w / 2, st.y - 14, w, h + 2); g.fill(); g.stroke(); }
      g.font = it.f1; this.text(g, it.l1, it.x, st.y, `rgb(${it.col})`, it.ls);
      if (it.l2) { g.font = subF; g.globalAlpha = it.a * st.a * (it.c2 ? 0.92 : 0.72); this.text(g, it.l2, it.x, st.y + 14, `rgb(${it.c2 || it.col})`, 1.5); }
    }
    g.restore();
    for (const k of this.labelA.keys()) if (!seen.has(k)) this.labelA.delete(k);
  }

  // ---------------------------------------------------------------- warp, vignette, title card
  drawWarp(g, V, dt) {
    const { W, H } = this, w = this.warp;
    if (w > 0.02 && Number.isFinite(this.wx(V.ship.x) + this.wy(V.ship.y))) {
      // the light ahead goes blue and the edges close in
      const x = this.wx(V.ship.x), y = this.wy(V.ship.y);
      const gr = g.createRadialGradient(x, y, 0, x, y, Math.hypot(W, H) * 0.7);
      const risky = this.blind && V.live && V.ap.phase === 'jumping';
      if (risky) { gr.addColorStop(0, `rgba(255,170,210,${0.2 * w})`); gr.addColorStop(0.5, `rgba(200,60,150,${0.1 * w})`); gr.addColorStop(1, `rgba(90,10,40,${0.3 * w})`); }
      else { gr.addColorStop(0, `rgba(160,200,255,${0.16 * w})`); gr.addColorStop(0.5, `rgba(90,130,255,${0.07 * w})`); gr.addColorStop(1, `rgba(20,30,90,${0.22 * w})`); }
      g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.fillRect(0, 0, W, H);
      if (risky) {
        // off the lanes: the drive arcs and the light stutters
        g.strokeStyle = `rgba(255,200,235,${0.5 * w})`; g.lineWidth = 1.3; g.lineJoin = 'bevel';
        for (let i = 0; i < 3; i++) { let px = x, py = y; const a0 = Math.random() * TAU, L = 60 + Math.random() * 200 * w; g.beginPath(); g.moveTo(px, py); for (let k = 0; k < 6; k++) { const a = a0 + (Math.random() - 0.5) * 1.6; px += Math.cos(a) * L / 6; py += Math.sin(a) * L / 6; g.lineTo(px, py); } g.stroke(); }
        if (Math.random() < 0.1 * w) { g.fillStyle = `rgba(255,235,245,${0.1 + 0.2 * Math.random()})`; g.fillRect(0, 0, W, H); }
      }
      g.restore();
    }
    if (V.live && V.ap.phase === 'jumping' && V.mode === 'space' && V.ap.timer < 0.3) { g.fillStyle = `rgba(230,240,255,${clamp((0.3 - V.ap.timer) / 0.3, 0, 1) * 0.9})`; g.fillRect(0, 0, W, H); }
    if (this.flash > 0) { g.fillStyle = `rgba(215,232,255,${this.flash * 0.75})`; g.fillRect(0, 0, W, H); this.flash = Math.max(0, this.flash - dt * 1.7); }
  }
  drawVignette(g, W, H) {
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.38, W / 2, H / 2, Math.hypot(W, H) * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,6,0.6)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }
  // The title card sits in the free part of the screen and is sized to fit it, so a dock panel
  // opening beside it never cuts it off.
  drawCard(g, W, H, dt) {
    const b = this.card; if (!b) return; b.t += dt;
    if (b.t > b.T) { this.card = null; return; }
    const a = b.t < 0.8 ? b.t / 0.8 : b.t > b.T - 1.2 ? (b.T - b.t) / 1.2 : 1, sf = this.safe, sw = sf.r - sf.l, cx = (sf.l + sf.r) / 2;
    const title = b.title.toUpperCase(), sub = b.sub.toUpperCase();
    let size = Math.max(24, H * 0.06) * (b.enc ? 0.6 : 1);
    const tw = this.width(g, title, F_NAME(100, 500), 0) * size / 100 + size * 0.3 * title.length;
    if (tw > sw * 0.88) size *= sw * 0.88 / tw;
    let y = sf.t + (b.enc ? Math.max(H * 0.09, 56) : Math.max(H * 0.13, 64)) + (b.grave ? H * 0.1 : 0);
    // A card never sits on the ships that matter. With a fight on it drops to a small line at the
    // top; and if the ship, its target, a hostile or an escort is still under it, it fades to a ghost.
    const V0 = this.V, flying = V0 && V0.live && V0.mode === 'space' && !this.death && !b.grave;
    this.cardSmall = b.small ? 1 : lerp(this.cardSmall, flying && this.stat.engaged ? 1 : 0, rate(3, dt));
    size *= 1 - (b.small ? 0.58 : 0.45) * this.cardSmall; y = lerp(y, sf.t + 34 + size * 0.6, this.cardSmall);
    let under = 0;
    if (flying) {
      const hw = Math.min(tw, sw * 0.88) * (1 - 0.45 * this.cardSmall) / 2 + 40, y0 = y - size * 1.0, y1 = y + size * 0.95 + (b.kicker ? 34 : 0) + 24;
      const hit = (e) => { const px = this.wx(e.x), py = this.wy(e.y); return px > cx - hw && px < cx + hw && py > y - size - 30 && py < y + size * 0.95 + (b.kicker ? 34 : 0) + 54; };
      const disc = (pl) => { const px = this.wx(pl.x), py = this.wy(pl.y), rr = pl.size * this.cam.z; return px + rr > cx - hw + 30 && px - rr < cx + hw - 30 && py + rr > y - size && py - rr < y + size * 0.95; };
      const any = () => hit(V0.ship) || V0.ents.some(e => !e.dead && hit(e)) || V0.sys.planets.some(disc);      // nor across the face of a world
      if (b.low) y = sf.b - 96 - size * 0.4;
      if (any()) {
        // an encounter card would rather move than fade: try the foot of the screen
        if (b.enc && !b.low) { const y0 = y; y = sf.b - 96 - size * 0.4; if (any()) { y = y0; under = 1; } else b.low = true; }
        else under = 1;
      }
    }
    this.cardDim = lerp(this.cardDim, under, rate(under ? 7 : 2.5, dt));
    // docked, the card belongs above the world, never across it: shrink to fit the gap, or wait
    const V = this.V, pl = V && V.live && V.mode === 'docked' && !this.death ? V.dockedAt : null;
    const pbig = pl && this.bigOf(pl, V.sys);
    if (pl && pbig && pbig.ready && this.lastPark) { if (this.wy(this.lastPark.y) < (sf.t + sf.b) / 2 + 60) y = sf.b - 96 - size * 0.4; }      // a great station fills the frame: the card keeps clear of her at her dock instead
    else if (pl) {
      const top = this.wy(pl.y) - pl.size * this.cam.z - 18, room = top - sf.t - 10, need = size * 1.75 + (b.kicker ? 30 : 0);
      if (room < need) size *= Math.max(0, room / need);
      if (size < 15) { b.t = Math.min(b.t, 0.8); b.held = (b.held || 0) + dt; if (b.held > 12) this.card = null; return; }
      y = Math.min(y, top - size * 0.95 - (b.kicker ? 30 : 0));
    }
    const sz2 = clamp(size * 0.27, 10.5, 15);
    const ls = size * 0.3 + (1 - a) * size * 0.12;
    const a0 = a * (1 - (b.small ? 1 : 0.9) * this.cardDim);
    g.save(); g.globalAlpha = a0; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const spaced = (s, n, font, yy, fill, glowCol) => {
      g.font = font;
      if ('letterSpacing' in g) { g.letterSpacing = n + 'px'; } else s = s.split('').join(' '.repeat(Math.round(n / 2)));
      if (glowCol) { g.shadowColor = glowCol; g.shadowBlur = 22; }
      g.fillStyle = fill; g.fillText(s, cx + n / 2, yy); g.shadowBlur = 0;
      if ('letterSpacing' in g) g.letterSpacing = '0px';
    };
    spaced(sub, sz2 * 0.32, F_NAME(sz2, 700), y - size * 0.62, b.color);
    spaced(title, ls, F_NAME(size, 500), y + size * 0.42, '#f4f8ff', b.color);
    g.strokeStyle = b.color; g.globalAlpha = a0 * 0.6; g.lineWidth = 1;
    const wl = Math.min(sw * 0.36, 280) * a, ly = y + size * 0.42 + size * 0.42;
    g.beginPath(); g.moveTo(cx - wl, ly); g.lineTo(cx + wl, ly); g.stroke();
    if (b.pips) { for (let i = 0; i < 3; i++) { const qx = cx + (i - 1) * 18, qy = ly + 14; g.globalAlpha = a0 * (i < b.pips ? 1 : 0.3); g.fillStyle = i < b.pips ? b.color : '#8a93a8'; g.beginPath(); g.moveTo(qx, qy - 6); g.lineTo(qx + 5, qy); g.lineTo(qx, qy + 6); g.lineTo(qx - 5, qy); g.closePath(); g.fill(); } }
    if (b.kicker && !b.small) { g.globalAlpha = a0 * clamp((b.t - 0.5) / 0.8, 0, 1) * 0.9; spaced(b.kicker.toUpperCase(), 2.4, F_UI(clamp(sz2, 11, 14), 600), ly + sz2 + 12, '#ffe9a0'); }
    g.restore();
  }

  // ================================================================ round twelve: titans, fleets, dread, canisters
  // A titan is drawn by drawShip like any hull and at the same rule (SHIPS len x 1.55: a 1100 Sovereign
  // is three and a half Leviathans), with these on top:
  //   titanPose      the arrival: she drops out of the jump far astern of where the sim has her and comes
  //                  in slow and heavy, high above the plane (larger, her shadow far off), settling onto it
  //   titanShadow    her silhouette on the plane; while she is high she is drawn over the small ships and
  //                  the shadow sweeps across them. Once down, small ships pass over her (shadowOnTitan)
  //   titanDecor     running lights chasing round the hull, hangar glows, the charge before a signature,
  //                  the Sleeper cold and waking, the Bloom breathing, fires when she is hurt
  //   tfx            each people's signature: broadside, tow nets, the strike, drone streams, the field,
  //                  the pack's rails, the claws (drawTitanFx); fleets' volley, cold strike, tow and field
  //   tWrecks        a titan's long death (fires spreading, then the hull breaking) and her slow departure
  //   tCam           the camera's beat (camera(): frame her with the flagship, hold, ease home)
  // Frame time: the painting is drawn from a pre-shrunk mip (Assets.mip, five levels) never more than
  // twice the size it is shown at; lights and glows are small cached sprites.
  titanColor(e) { return hex2rgb((GOVS[e.gov] || GOVS.none).color); }
  titanPose(e) {
    const a = this.tArr.get(e); if (!a) return NOPOSE;
    const f = (this.t - a.t0) / a.T; if (f >= 1 || e.dead) { this.tArr.delete(e); return NOPOSE; }
    const rem = a.D * Math.pow(1 - f, 3);
    return { dx: -Math.cos(a.ang) * rem, dy: -Math.sin(a.ang) * rem, h: Math.pow(1 - f, 1.6), f, a };
  }
  // world position of a point in sprite units on a hull, as drawn (approach, display offset and the wide-shot boost included)
  titanQ(e, q) {
    const tp = e.titan ? this.titanPose(e) : NOPOSE, d = this.dpos(e), L = (SHIPS[e.type] || NOSHIP).len * 1.55 * this.boost * (1 + 0.32 * tp.h), ca = Math.cos(d.a), sa = Math.sin(d.a);
    const cx = e.x + d.dx + tp.dx, cy = e.y + d.dy + tp.dy; if (!q) return { x: cx, y: cy };
    return { x: cx - sa * q.x * L - ca * q.y * L, y: cy + ca * q.x * L - sa * q.y * L };
  }
  titanPoint(e, name, i) { const hp = this.hp[e.type], L0 = hp && hp[name], q = Array.isArray(L0) ? L0[(i == null ? 0 : i) % L0.length] : L0; return this.titanQ(e, q || null); }
  titanDark(spr) {      // a soft black silhouette, for shadows
    if (spr.tdark) return spr.tdark;
    const N = 256, c = mkCanvas(N), g = c.getContext('2d'); g.filter = 'blur(3px)'; g.drawImage(spr.src, 0, 0, N, N); g.filter = 'none';
    g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(0,0,6)'; g.fillRect(0, 0, N, N); return (spr.tdark = c);
  }
  hullDark(spr) {      // a darkened copy large enough for a titan (shipDark's 192 px is for small hulls)
    if (spr.hdark) return spr.hdark;
    const N = 512, c = mkCanvas(N), g = c.getContext('2d'); g.drawImage(spr.key ? this.assets.mip(spr.key, N) || spr.src : spr.src, 0, 0, N, N);
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(6,8,14,0.7)'; g.fillRect(0, 0, N, N); return (spr.hdark = c);
  }
  titanMask(type) {      // 64 x 64 coverage of a titan's painting: is this point over her hull?
    let m = this.tMask.get(type); if (m) return m;
    const im = this.assets.img['ship_' + type]; if (!im) return null;
    const N = 64, c = mkCanvas(N), g = c.getContext('2d'); let d; try { g.drawImage(im, 0, 0, N, N); d = g.getImageData(0, 0, N, N).data; } catch (err) { return null; }
    m = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) m[i] = d[i * 4 + 3] > 120 ? 1 : 0; this.tMask.set(type, m); return m;
  }
  titanShadow(g, spr, x, y, len, ang, alpha, tp) {
    const h = tp ? tp.h : 0, off = len * (0.035 + 0.34 * h), s = 1 - 0.1 * h;
    if (tp && tp.f < 0.45) {      // the long streak she came in along, fading behind her
      const k = 1 - tp.f / 0.45, ca = Math.cos(tp.a.ang), sa = Math.sin(tp.a.ang), L0 = tp.a.D * this.cam.z * this.boost * (1.2 - tp.f), x0 = x - ca * L0, y0 = y - sa * L0;
      const gr = g.createLinearGradient(x0, y0, x, y); gr.addColorStop(0, 'rgba(170,205,255,0)'); gr.addColorStop(0.8, `rgba(190,215,255,${0.35 * k})`); gr.addColorStop(1, `rgba(235,245,255,${0.6 * k})`);
      g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.strokeStyle = gr; g.lineWidth = len * 0.22 * (0.6 + 0.4 * k); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x, y); g.stroke(); g.lineWidth = len * 0.05; g.stroke(); g.restore();
    }
    g.save(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha * (0.5 + 0.2 * h); g.translate(x + off * 0.7, y + off); g.rotate(ang + Math.PI / 2); g.drawImage(this.titanDark(spr), -len * s / 2, -len * s / 2, len * s, len * s); g.restore();
  }
  // A small ship over a titan's hull: her shadow falls on the hull, well off to one side, so she reads as flying above it, not through it.
  shadowOnTitan(g, e, spr, x, y, len, ang, alpha) {
    const off = Math.max(7, len * 0.34), sx = x + off * 0.7, sy = y + off;
    for (const T of this.titansOn) {
      if (T === e || this.titanPose(T).h > 0.12) continue;
      const tl = (SHIPS[T.type] || NOSHIP).len * this.cam.z * 1.55 * this.boost, dx = sx - this.sx(T), dy = sy - this.sy(T); if (Math.abs(dx) > tl * 0.5 || Math.abs(dy) > tl * 0.5) continue;
      const m = this.titanMask(T.type); if (!m) continue;
      const th = this.dpos(T).a + Math.PI / 2, c = Math.cos(th), sn = Math.sin(th), u = (dx * c + dy * sn) / tl + 0.5, v = (-dx * sn + dy * c) / tl + 0.5;
      if (u < 0 || u >= 1 || v < 0 || v >= 1 || !m[((v * 64) | 0) * 64 + ((u * 64) | 0)]) continue;
      g.save(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha * 0.72; g.translate(sx, sy); g.rotate(ang + Math.PI / 2); g.drawImage(this.titanDark(spr), -len * 0.48, -len * 0.48, len * 0.96, len * 0.96); g.restore();
      break;
    }
  }
  titanDecor(g, e, V, x, y, len, ang, alpha, spr, o) {
    if (o) return;
    const hp = this.hp[e.type] || {}, t = this.t, now = V.now || 0, rgb = this.titanColor(e), ca = Math.cos(ang), sa = Math.sin(ang);
    const P = (q) => [x - sa * q.x * len - ca * q.y * len, y + ca * q.x * len - sa * q.y * len];
    const wakeT = e.wakeT > now ? e.wakeT - now : 0, waking = e.dormant ? 0 : wakeT > 0 ? clamp(1 - wakeT / 6, 0, 1) : 1, asleep = 1 - waking;
    g.save();
    if (asleep > 0.01) { g.save(); g.globalAlpha = alpha * 0.55 * asleep; g.translate(x, y); g.rotate(ang + Math.PI / 2); g.drawImage(this.hullDark(spr), -len / 2, -len / 2, len, len); g.restore(); }      // asleep: cold stone, the shade lifting as she wakes
    g.globalCompositeOperation = 'lighter';
    // running lights: a steady glow with a chase going round, the way a city's lights read from far off
    const lights = hp.lights || [], nL = lights.length, lr = Math.max(1.5, len * 0.0055);
    if (len > 50 && nL) {
      const ord = this.lightOrd || (this.lightOrd = new Map()); let oi = ord.get(e.type); if (!oi) { oi = lights.map((q, i) => i).sort((a, b) => lights[a].y - lights[b].y); ord.set(e.type, oi); }      // head first, for waking
      for (let j = 0; j < nL; j++) {
        const i = oi[j], on = j / nL; if (asleep > 0.99 && i % 7) continue;
        if (wakeT > 0 && on > waking * 1.1) continue;
        const ph = (t * 0.32 + i / nL) % 1, chase = ph < 0.05 ? 1 - ph / 0.05 : 0, [lx, ly] = P(lights[i]), fresh = wakeT > 0 && on > waking - 0.12, r = lr * (1 + chase * 1.6) * (fresh ? 1.5 : 1);
        g.globalAlpha = alpha * (0.32 + 0.68 * chase) * (asleep > 0.99 ? 0.3 : 1); g.drawImage(glow(fresh || asleep > 0.99 ? '255,165,70' : i % 3 ? '255,240,215' : rgb), lx - r * 2, ly - r * 2, r * 4, r * 4);
      }
    }
    // hangar mouths: warm light, flaring as she launches
    const lk = clamp(1 - (t - (this.tBayT.get(e) || -9)) / 2.5, 0, 1);
    if (len > 60 && waking > 0.2) for (const q of hp.bays || []) { const [bx, by] = P(q), r = len * (0.022 + 0.03 * lk) * (0.85 + 0.15 * Math.sin(t * 2.3 + q.y * 20)); g.globalAlpha = alpha * (0.3 + 0.6 * lk) * waking; g.drawImage(glow('255,205,150'), bx - r, by - r, r * 2, r * 2); g.globalAlpha *= 0.7; g.drawImage(glow(rgb), bx - r * 1.7, by - r * 1.7, r * 3.4, r * 3.4); }
    // the Bloom breathes; the Sleeper's light moves under the stone as she wakes
    if (e.titan === 'bloom') for (const q of hp.emitters || []) { const [cx2, cy2] = P(q), r = len * 0.11 * (1 + 0.15 * Math.sin(t * 1.3 + q.y * 9)); g.globalAlpha = alpha * 0.2; g.drawImage(glow('120,230,255'), cx2 - r, cy2 - r, r * 2, r * 2); }
    if (wakeT > 0) { const r = len * (0.2 + 0.25 * waking); g.globalAlpha = alpha * 0.25 * Math.sin(waking * Math.PI) * (0.8 + 0.2 * Math.sin(t * 9)); g.drawImage(glow('255,170,70'), x - r, y - r, r * 2, r * 2); if (this.slow === 1 && Math.random() < 0.6 && nL) { const p = this.titanPoint(e, 'lights', (Math.random() * nL) | 0), a = Math.atan2(p.y - e.y, p.x - e.x); const life = 1.8; this.addPart({ k: 0, x: p.x, y: p.y, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, life, max: life, size: 30 + Math.random() * 40, im: glow('150,125,95'), add: false, drag: 0.5, grow: 2, alpha: 0.35 }); /* dust shaken off the stone */ } this.shake = Math.max(this.shake, 2.5); }
    // the charge before her signature: the light gathers where it will come from
    if (e.sigT && e.tl && e.tl.length && !e.dormant && !wakeT) { const k = smooth(e.sigT - 3, e.sigT, now); if (k > 0.01 && k < 1) { const q = (hp.emitters && hp.emitters[0]) || (hp.bays && hp.bays[0]) || { x: 0, y: 0 }, [cx2, cy2] = P(q), r = len * (0.04 + 0.1 * k) * (0.9 + 0.1 * Math.sin(t * 30)); g.globalAlpha = alpha * k * 0.85; g.drawImage(glow(SIGCOL[e.titan] || rgb), cx2 - r, cy2 - r, r * 2, r * 2); g.drawImage(glow('255,255,255'), cx2 - r * 0.3, cy2 - r * 0.3, r * 0.6, r * 0.6); } }
    g.restore();
    // hurt: fires break out across the hull
    const hf = e.hull / Math.max(1, e.hullMax);
    if (hf < 0.6 && this.slow === 1 && Math.random() < (0.6 - hf) * 0.6) { const n = (hp.hp || []).length || 1, p = this.titanPoint(e, Math.random() < 0.5 ? 'hp' : 'lights', (Math.random() * 40) | 0); this.puff(p.x, p.y, 40 + Math.random() * 50, '255,150,70', 0.6, e.vx, e.vy, 1.5); this.smoke(p.x, p.y, 50, 2, e.vx * 0.5, e.vy * 0.5, 0.35); if (Math.random() < 0.3) this.sparks(p.x, p.y, 5, '255,200,140', 200); void n; }
  }

  // ---------------------------------------------------------------- round twelve: what the sim says
  consume12(S, f) {
    const e = f.e, L = (o) => (SHIPS[o.type] || NOSHIP).len;
    switch (f.type) {
      case 'titanSighted': { const K = DATA.TITANS && DATA.TITANS.kinds && DATA.TITANS.kinds[f.kind]; if (K) this.assets.get('ship_' + K.type); break; }      // somewhere in the galaxy: fetch her painting now, not when she is on the screen
      case 'titanArrive': if (e && !f.again) this.titanArrive(S, f); break;
      case 'titanMood': if (e) { const c = f.mood === 'hostile' ? '255,90,80' : f.mood === 'ally' ? '125,240,168' : '220,230,245'; for (let i = 0; i < 2; i++) this.rings.push({ x: e.x, y: e.y, r: L(e) * 0.45 + i * 90, v: 300, a: 0.7, c, w: 4 }); if (f.mood === 'hostile') this.say(e.x, e.y - L(e) * 0.6, 'TURNS ON US', c, 2.6); else if (f.mood === 'ally') this.say(e.x, e.y - L(e) * 0.6, 'FRIENDLY', c, 2.2); } break;
      case 'titanAlly': if (e) { for (let i = 0; i < 3; i++) this.rings.push({ x: e.x, y: e.y, r: L(e) * 0.4 + i * 100, v: 380, a: 0.8 - i * 0.2, c: i % 2 ? '255,217,138' : '125,240,168', w: 4 }); this.say(e.x, e.y - L(e) * 0.6, 'JOINS OUR FIGHT', '125,240,168', 2.8); this.vig = { us: true, t0: this.t, T: 2 }; } break;
      case 'titanLaunch': this.titanLaunched(S, f); break;
      case 'titanBarrage': if (e) { const hp = (this.hp[e.type] || {}).hp || []; hp.forEach((q, i) => this.sched.push({ at: this.t + (i >> 1) * 0.09 + (i % 2) * 0.03, fn: () => { if (e.dead) return; const p = this.titanQ(e, q); this.puff(p.x, p.y, 70, '255,215,140', 0.32, e.vx, e.vy, 1.3); this.puff(p.x, p.y, 30, '255,255,255', 0.12, e.vx, e.vy, 0.6); this.sparks(p.x, p.y, 6, '255,220,170', 280); this.lights.push({ x: p.x, y: p.y, r: 520, a: 0.5, k: 4 }); } })); this.sched.push({ at: this.t + 0.2, fn: () => { this.shake = Math.max(this.shake, 6); } }); this.say(e.x, e.y - L(e) * 0.55, 'BROADSIDE', '255,215,140', 2); } break;
      case 'titanTow': case 'fleetTow': if (e && f.target) {
        const big = !!e.titan, T = f.wreck ? 3.6 : Math.max(1.5, (f.t || 3) / Math.max(1, S.speed || 1));
        if (f.wreck) this.gone.add(f.target);      // hauled in, not jumped out
        this.tfx.push({ kind: 'tow', e, target: f.target, wreck: !!f.wreck, x: f.target.x, y: f.target.y, ang: f.target.ang || 0, t0: this.t, T, big });
        if (f.target === S.ship) this.say(S.ship.x, S.ship.y - 90, 'TOW LINE ON US', '255,130,110', 2.6); else if (f.wreck) this.say(f.x, f.y - 70, 'WRECK TAKEN IN TOW', '255,214,120', 2);
      } break;
      case 'titanStrike': if (e) { const tg = f.target, x = tg ? tg.x : f.x, y = tg ? tg.y : f.y; this.flash = Math.max(this.flash, 0.4); this.shake = Math.max(this.shake, 14); this.beatSlow = Math.max(this.beatSlow, 0.9);
        for (let i = 0; i < 3; i++) this.rings.push({ x, y, r: 20 + i * 40, v: 900 - i * 250, a: 1 - i * 0.2, c: i ? '255,200,120' : '255,255,240', w: 6 - i * 1.5 }); this.puff(x, y, 200, '255,245,220', 0.35, 0, 0, 1.6); this.puff(x, y, 320, '255,190,110', 0.9, 0, 0, 1.2); this.sparks(x, y, 50, '255,230,180', 600); this.lights.push({ x, y, r: 2400, a: 1.3, k: 1.4 });
        this.tfx.push({ kind: 'emit', e, t0: this.t, T: 1.1, rgb: '255,240,200' }); if (tg === S.ship) this.say(x, y - 100, 'STRUCK  −' + fmt(f.amount || 0), '255,130,110', 2.6); } break;
      case 'titanWake': if (e) { this.tfx.push({ kind: 'wake', e, t0: this.t, T: f.t || 6 }); this.say(e.x, e.y - L(e) * 0.6, 'SHE WAKES', '255,190,110', 3); this.lights.push({ x: e.x, y: e.y, r: L(e) * 2, a: 0.6, k: 0.6 }); } break;
      case 'titanSwarm': if (e) { this.tfx.push({ kind: 'swarm', e, t0: this.t, T: 2.6, n: f.n || 10 }); this.tBayT.set(e, this.t); } break;
      case 'titanPulse': case 'siphon': if (e) { const R = f.r || (e.titan ? 2300 : 900); this.tfx.push({ kind: 'pulse', e, t0: this.t, T: e.titan ? 1.9 : 1.2, R, big: !!e.titan, seed: (Math.random() * 1e6) | 0 }); if (e.titan) { this.flash = Math.max(this.flash, 0.12); this.shake = Math.max(this.shake, 5); } this.lights.push({ x: e.x, y: e.y, r: R * 1.2, a: e.titan ? 0.9 : 0.5, k: 2 }); } break;
      case 'titanPack': if (e) { this.tfx.push({ kind: 'pack', e, target: f.target || null, t0: this.t, T: 2.4 }); const p = this.titanPoint(e, 'muzzles', 0); for (let i = 0; i < 3; i++) this.rings.push({ x: p.x, y: p.y, r: 40 + i * 90, v: 500, a: 0.8 - i * 0.2, c: '255,120,70', w: 4 }); this.say(e.x, e.y - L(e) * 0.55, 'THE PACK TURNS', '255,140,90', 2.4); this.beat = { kind: 'ambush', t0: this.t }; } break;
      case 'titanStrip': if (e && f.target) { const tg = f.target; this.tfx.push({ kind: 'claw', e, target: tg, t0: this.t, T: 2.6 });
        this.sched.push({ at: this.t + 0.55, fn: () => { if (tg.dead) return; this.sparks(tg.x, tg.y, 30, '255,200,140', 340); this.shake = Math.max(this.shake, tg === S.ship ? 10 : 4); for (let i = 0; i < 6; i++) { const a = Math.random() * TAU, v = 80 + Math.random() * 120, life = 2.2 + Math.random(); this.addPart({ k: 2, x: tg.x, y: tg.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, size: 6 + Math.random() * 6, im: this.chunks[i % 3], rot: a, vr: (Math.random() - 0.5) * 5, drag: 0.2, home: e, cold: true }); } } });
        if (tg === S.ship) this.say(tg.x, tg.y - 90, f.what && f.what !== 'plate' ? 'TORN AWAY: ' + String(f.what).toUpperCase() : 'PLATING TORN', '255,150,110', 2.8); } break;
      case 'titanSalvage': if (e && f.target) { this.gone.add(f.target); this.tfx.push({ kind: 'tow', e, target: f.target, wreck: true, x: f.target.x, y: f.target.y, ang: f.target.ang || 0, t0: this.t, T: 3.6, big: true, claw: true }); } break;
      case 'titanFelled': if (e) { const K = DATA.TITANS && DATA.TITANS.kinds && DATA.TITANS.kinds[f.kind], gov = GOVS[f.gov] || GOVS.none, nm = (K ? K.name : e.name || 'Titan').replace(/^the /i, 'The ');
        this.sched.push({ at: this.t + 5.4, fn: () => { if (!this.death) this.card = { title: nm, sub: f.by === 'us' ? 'brought down' : 'has fallen', color: gov.color, t: 0, T: 5, kicker: f.by === 'us' && f.bounty ? '+' + fmt(f.bounty) : null, enc: true }; } }); } break;
      case 'capitalArrive': if (e) { const c = f.hostile ? '255,110,100' : this.titanColor(e); for (let i = 0; i < 2; i++) this.rings.push({ x: e.x, y: e.y, r: L(e) * 0.5 + i * 60, v: 260, a: 0.7, c, w: 3 }); this.lights.push({ x: e.x, y: e.y, r: L(e) * 3, a: 0.6, k: 2 }); if (f.hostile) this.say(e.x, e.y - L(e) * 0.7, 'CAPITAL SHIP', c, 2.6); } break;
      case 'capitalFelled': if (e) { this.flash = Math.max(this.flash, 0.22); this.shake = Math.max(this.shake, 12); this.beatSlow = Math.max(this.beatSlow, 1.1); for (let i = 0; i < 3; i++) this.rings.push({ x: e.x, y: e.y, r: 30, v: 1000 - i * 280, a: 0.9, c: i ? '255,170,100' : '255,245,220', w: 6 - i * 1.5 }); } break;
      case 'fleetAction': if (GOVS[f.gov] && GOVS[f.vs]) this.kicker(`Fleet action · ${GOVS[f.gov].short} against ${GOVS[f.vs].short}`); break;
      case 'volley': if (e) { const ms = (e.squad && Array.isArray(e.squad.m) ? e.squad.m : [e]).filter(m => m && !m.dead); ms.forEach((m, j) => this.sched.push({ at: this.t + j * 0.06, fn: () => { const mz = this.fixedMuzzle(m) || { x: m.x, y: m.y }; this.puff(mz.x, mz.y, 26 + L(m) * 0.1, '190,215,255', 0.18, m.vx, m.vy, 1); this.rings.push({ x: mz.x, y: mz.y, r: 6, v: 200, a: 0.6, c: '170,205,255', w: 2 }); } })); } break;
      case 'coldStrike': if (e) { for (let i = 0; i < 2; i++) this.rings.push({ x: e.x, y: e.y, r: L(e) * 0.4 + i * 50, v: 300, a: 0.8, c: '255,180,90', w: 3 }); this.puff(e.x, e.y, L(e), '255,170,80', 0.4, e.vx, e.vy, 1.3); this.lights.push({ x: e.x, y: e.y, r: 700, a: 0.7, k: 3 }); if (f.target === S.ship) this.say(e.x, e.y - L(e) * 0.7, 'AMBUSH', '255,180,90', 2.2); } break;
      case 'canTaken': case 'canPickup': case 'canCollect': case 'pickup': this.canFlash(S, f); break;
      case 'canSpill': this.canSpill(S, f); break;
      case 'canLost': if (f.can) { this.canGhosts.push({ c: f.can, t0: this.t, T: f.why === 'cap' ? 0.4 : 1.2 }); if (this.canGhosts.length > 12) this.canGhosts.shift(); } break;
      case 'raid': this.raidFx(S, f); break;
    }
  }
  titanArrive(S, f) {
    const e = f.e, L = (SHIPS[e.type] || NOSHIP).len, K = DATA.TITANS && DATA.TITANS.kinds && DATA.TITANS.kinds[f.kind], gov = GOVS[f.gov] || GOVS.none;
    this.born.delete(e); this.streaks = this.streaks.filter(s => s.e !== e);
    if (!e.dormant) {
      const D = L * 4.2, ang = e.ang, sx = e.x - Math.cos(ang) * D, sy = e.y - Math.sin(ang) * D;
      this.tArr.set(e, { t0: this.t, T: 10, ang, D });
      this.lights.push({ x: sx, y: sy, r: L * 3, a: 1, k: 0.8 }); this.rings.push({ x: sx, y: sy, r: L * 0.3, v: L * 1.4, a: 0.8, c: '200,225,255', w: 7 }); this.puff(sx, sy, L * 1.3, '210,230,255', 0.9, 0, 0, 1.6);
    }
    this.tCam = { e, t0: this.t, T: 10, big: true };
    const nm = (K ? K.name : e.name || 'Titan').replace(/^the /i, 'The ');
    if (!this.death) this.card = { title: nm, sub: gov.adj + ' titan', color: gov.color, t: 0, T: 6, kicker: f.mood === 'hostile' ? 'Hostile' : f.mood === 'ally' ? 'Friendly' : e.dormant ? 'Asleep' : null, enc: true };
    this.shake = Math.max(this.shake, 3);
  }
  // her escorts come out of the bays (the Packmother's down her rails) and are eased off the hull onto their own courses
  titanLaunched(S, f) {
    const e = f.e; if (!e) return; this.tBayT.set(e, this.t);
    const hp = this.hp[e.type] || {}, rails = e.titan === 'packmother' && hp.rails && hp.rails.length ? hp.rails : null, col = this.titanColor(e); let i = 0;
    for (const m of S.ents) {
      if (m.tEsc !== e.id || m.dead || this.tLaunched.has(m)) continue; this.tLaunched.add(m);
      const p0 = rails ? this.titanQ(e, rails[i % rails.length][0]) : this.titanPoint(e, 'bays', i); i++;
      const d = this.disp.get(m) || { a: m.ang, dx: 0, dy: 0, tx: 0, ty: 0 }; d.dx = p0.x - m.x; d.dy = p0.y - m.y; d.a = e.ang; d.slow = this.t + 1.8; this.disp.set(m, d);
      this.born.set(m, { t: this.t, T: 0.8, grow: true });
      this.puff(p0.x, p0.y, 60, '255,220,170', 0.4, 0, 0, 1.4); this.rings.push({ x: p0.x, y: p0.y, r: 10, v: 170, a: 0.6, c: col, w: 2 });
    }
    if (rails) this.tfx.push({ kind: 'rails', e, t0: this.t, T: 1.4 });
  }
  // a titan's death is long: fires run over the hull for five seconds, then she breaks, and the pieces drift and go dark
  titanDeath(S, f) {
    const e = f.target || f.e; if (!e || !SHIPS[e.type]) { this.explosion(f.x, f.y, f.size || 600, f.vx || 0, f.vy || 0, 1.6); return; }
    const L = SHIPS[e.type].len, d = this.dpos(e);
    this.tWrecks.push({ kind: 'death', type: e.type, spr: this.shipSprite(e.type, teamKey(e)), x: e.x + d.dx, y: e.y + d.dy, ang: d.a, vx: (e.vx || 0) * 0.3, vy: (e.vy || 0) * 0.3, t: 0, T: 24, boomAt: 5.2, L, seed: ((e.id || 1) * 2654435761) >>> 0, rgb: this.titanColor(e) });
    this.explosion(e.x, e.y, L * 0.25, 0, 0, 1.2); this.flash = Math.max(this.flash, 0.2); this.shake = Math.max(this.shake, 8); this.lights.push({ x: e.x, y: e.y, r: L * 2.5, a: 0.9, k: 1 });
  }
  titanLeave(e) {
    const L = (SHIPS[e.type] || NOSHIP).len, d = this.dpos(e);
    this.tWrecks.push({ kind: 'depart', type: e.type, spr: this.shipSprite(e.type, teamKey(e)), x: e.x + d.dx, y: e.y + d.dy, ang: d.a, vx: 0, vy: 0, t: 0, T: 5, L });
    this.lights.push({ x: e.x, y: e.y, r: L * 2, a: 0.5, k: 1 });
  }
  drawTitanWrecks(g, V, z, dt) {
    if (!this.tWrecks.length) return;
    const t = this.t;
    for (const w of this.tWrecks) {
      w.t += dt; w.x += w.vx * dt; w.y += w.vy * dt;
      const len = w.L * z * 1.55 * this.boost, x = this.wx(w.x), y = this.wy(w.y), im = w.spr.key ? this.assets.mip(w.spr.key, len * this.dpr) : w.spr.src, ca = Math.cos(w.ang), sa = Math.sin(w.ang);
      const Q = (q, k = 1) => ({ x: w.x - sa * q.x * w.L * 1.55 * this.boost * k - ca * q.y * w.L * 1.55 * this.boost * k, y: w.y + ca * q.x * w.L * 1.55 * this.boost * k - sa * q.y * w.L * 1.55 * this.boost * k });
      const hp = this.hp[w.type] || {}, pts = [...(hp.hp || []), ...(hp.lights || [])];
      if (w.kind === 'depart') {      // she goes slowly at first, then all at once along her heading
        const f = w.t / w.T; if (f >= 1) continue;
        const dd = Math.pow(f, 3) * w.L * 7, st = 1 + Math.pow(f, 4) * 6, px = this.wx(w.x + ca * dd), py = this.wy(w.y + sa * dd);
        if (!w.flashed && f > 0.72) { w.flashed = true; this.lights.push({ x: w.x + ca * dd, y: w.y + sa * dd, r: w.L * 3, a: 0.9, k: 1.5 }); this.rings.push({ x: w.x + ca * dd, y: w.y + sa * dd, r: w.L * 0.4, v: w.L * 1.2, a: 0.7, c: '190,220,255', w: 5 }); }
        g.save(); g.globalAlpha = 1 - smooth(0.6, 1, f); g.translate(px, py); g.rotate(w.ang + Math.PI / 2); g.scale(1 / Math.sqrt(st), st); g.drawImage(im, -len / 2, -len / 2, len, len);
        if (f > 0.4) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = smooth(0.4, 0.8, f) * (1 - smooth(0.85, 1, f)); g.drawImage(im, -len / 2, -len / 2, len, len); }
        g.restore(); continue;
      }
      const f = w.t / w.T; if (f >= 1) continue;
      if (w.t < w.boomAt) {
        const k = w.t / w.boomAt;
        g.save(); g.translate(x, y); g.rotate(w.ang + Math.PI / 2); g.drawImage(im, -len / 2, -len / 2, len, len); g.globalAlpha = 0.65 * k; g.drawImage(this.hullDark(w.spr), -len / 2, -len / 2, len, len);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.25 * k * (0.7 + 0.3 * Math.sin(t * 17)); g.drawImage(glow('255,120,40'), -len * 0.4, -len * 0.4, len * 0.8, len * 0.8); g.restore();
        if (this.slow > 0.5 && pts.length && Math.random() < dt * (5 + 16 * k)) { const p = Q(pts[(Math.random() * pts.length) | 0]); this.explosion(p.x, p.y, w.L * (0.05 + 0.1 * Math.random() + 0.08 * k), w.vx, w.vy, 0.8 + 0.5 * k); this.lights.push({ x: p.x, y: p.y, r: 900, a: 0.8, k: 3 }); }
        if (this.slow > 0.5 && pts.length && Math.random() < dt * 20) { const p = Q(pts[(Math.random() * pts.length) | 0]); this.smoke(p.x, p.y, w.L * 0.08, 3, w.vx, w.vy, 0.4); }
        this.shake = Math.max(this.shake, 2 + 5 * k);
        continue;
      }
      if (!w.pieces) {      // she breaks: a white flash, the shock of it going out across the system, and three pieces of her
        this.explosion(w.x, w.y, w.L * 1.1, w.vx, w.vy, 1.6); this.flash = Math.max(this.flash, 0.85); this.shake = Math.max(this.shake, 26); this.beatSlow = Math.max(this.beatSlow, 1.6);
        for (let i = 0; i < 3; i++) this.rings.push({ x: w.x, y: w.y, r: w.L * 0.2, v: 1800 - i * 500, a: 1 - i * 0.2, c: i ? '255,180,110' : '255,250,235', w: 10 - i * 3 });
        this.lights.push({ x: w.x, y: w.y, r: w.L * 6, a: 1.5, k: 0.5 });
        for (let i = 0; i < 26; i++) { const a = Math.random() * TAU, v = 80 + Math.random() * 300, life = 4 + Math.random() * 4; this.addPart({ k: 2, x: w.x + Math.cos(a) * w.L * 0.2, y: w.y + Math.sin(a) * w.L * 0.2, vx: w.vx + Math.cos(a) * v, vy: w.vy + Math.sin(a) * v, life, max: life, size: 10 + Math.random() * 18, im: this.chunks[i % 3], rot: a, vr: (Math.random() - 0.5) * 3, drag: 0.1 }); }
        const rn = mulberry(w.seed), a0 = rn() * TAU, n = 3, cx0 = (rn() - 0.5) * 0.08, cy0 = (rn() - 0.5) * 0.08; w.pieces = [];
        const cuts = [0, 1, 2].map(i => { const a = a0 + i * TAU / n + (rn() - 0.5) * 0.5, pts = []; for (let k = 1; k <= 8; k++) { const r = k / 8 * 0.9, j = k < 8 ? (rn() - 0.5) * 0.07 : 0; pts.push([cx0 + Math.cos(a) * r - Math.sin(a) * j, cy0 + Math.sin(a) * r + Math.cos(a) * j]); } return { a, pts }; });      // jagged break lines, shared by the pieces either side
        for (let i = 0; i < n; i++) { const c1 = cuts[i], c2 = cuts[(i + 1) % n], a1 = c1.a, a2 = c2.a + (i === n - 1 ? TAU : 0), am = (a1 + a2) / 2;
          const poly = [[cx0, cy0], ...c1.pts]; for (let s = 1; s < 6; s++) { const a = lerp(a1, a2, s / 6); poly.push([Math.cos(a) * 0.95, Math.sin(a) * 0.95]); } poly.push(...c2.pts.slice().reverse());
          w.pieces.push({ poly, ox: 0, oy: 0, vx: Math.cos(am + w.ang + Math.PI / 2) * (25 + rn() * 30), vy: Math.sin(am + w.ang + Math.PI / 2) * (25 + rn() * 30), rot: 0, vr: (rn() - 0.5) * 0.05 }); }
      }
      const tb = w.t - w.boomAt, fade = 1 - smooth(w.T - w.boomAt - 6, w.T - w.boomAt, tb), dark = this.hullDark(w.spr);
      for (const pc of w.pieces) {
        pc.ox += pc.vx * dt; pc.oy += pc.vy * dt; pc.rot += pc.vr * dt; pc.vx *= 1 - 0.04 * dt; pc.vy *= 1 - 0.04 * dt;
        g.save(); g.translate(x + pc.ox * z, y + pc.oy * z); g.rotate(w.ang + Math.PI / 2 + pc.rot); g.beginPath(); pc.poly.forEach(([px, py], i) => (i ? g.lineTo(px * len, py * len) : g.moveTo(px * len, py * len))); g.closePath(); g.save(); g.clip();
        g.globalAlpha = fade; g.drawImage(im, -len / 2, -len / 2, len, len); g.globalAlpha = fade * clamp(0.5 + tb * 0.05, 0, 0.85); g.drawImage(dark, -len / 2, -len / 2, len, len); g.restore();
        const ember = fade * clamp(1 - tb / 9, 0, 1), mk = ember > 0.02 ? this.titanMask(w.type) : null;      // the broken edges glow where there is hull to glow
        if (mk) { g.globalCompositeOperation = 'lighter'; const er = Math.max(3, len * 0.03); for (let k = 1; k < pc.poly.length; k++) { if (k > 6 && k < pc.poly.length - 6) continue; const s2 = k, q = pc.poly[k], u = q[0], v = q[1]; if (u < -0.5 || u >= 0.5 || v < -0.5 || v >= 0.5 || !mk[(((v + 0.5) * 64) | 0) * 64 + (((u + 0.5) * 64) | 0)]) continue; g.globalAlpha = ember * (0.5 + 0.3 * Math.sin(t * 7 + s2 * 40)); g.drawImage(glow('255,130,50'), u * len - er, v * len - er, er * 2, er * 2); } }
        g.restore();
        if (this.slow > 0.5 && tb < 10 && Math.random() < dt * 3) { const q = pc.poly[1 + ((Math.random() * 6) | 0)], r = Math.random() * 0.5; const lx = q[0] * r, ly = q[1] * r, c0 = Math.cos(w.ang + Math.PI / 2 + pc.rot), s0 = Math.sin(w.ang + Math.PI / 2 + pc.rot), L1 = w.L * 1.55 * this.boost; this.explosion(w.x + pc.ox + (lx * c0 - ly * s0) * L1, w.y + pc.oy + (lx * s0 + ly * c0) * L1, w.L * 0.06, pc.vx, pc.vy, 0.7); }
      }
    }
    this.tWrecks = this.tWrecks.filter(w => w.t < w.T);
  }
  // signatures and fleet ways, over the ships
  drawTitanFx(g, V, z, dt) {
    const t = this.t;
    if (this.sched.length) { const due = this.sched.filter(s => s.at <= t); if (due.length) { this.sched = this.sched.filter(s => s.at > t); for (const s of due) { try { s.fn(); } catch (err) { /* a ship gone mid-effect */ } } } }
    if (!this.tfx.length || !V.live) { if (!V.live) this.tfx.length = 0; return; }
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const fx of this.tfx) {
      const age = t - fx.t0, f = age / fx.T, e = fx.e; if (f >= 1 || !e || (e.dead && fx.kind !== 'tow')) { fx.done = true; continue; }
      const hp = this.hp[e.type] || {}, L = (SHIPS[e.type] || NOSHIP).len, rgb = SIGCOL[e.titan] || this.titanColor(e);
      if (fx.kind === 'tow') {      // the Sirren net: lines from the tow points, a woven net closing round what they hold
        const tg = fx.target, live = !fx.wreck && tg && !tg.dead && (V.ents.includes(tg) || tg === V.ship);
        if (!fx.wreck && (!live || (e.towing && e.towing.id !== tg.id) || (!e.towing && age > 1))) { fx.done = true; continue; }
        let wx2, wy2, ws = 1;
        if (fx.wreck) { const c = this.titanQ(e, null), k = smooth(0.1, 1, f); wx2 = lerp(fx.x, c.x, k * 0.92); wy2 = lerp(fx.y, c.y, k * 0.92); ws = 1 - smooth(0.7, 1, f) * 0.6;
          const ts = SHIPS[tg.type] || NOSHIP, spr = this.shipSprite(tg.type, teamKey(tg)), ll = ts.len * z * 1.55 * this.boost * ws; g.save(); g.globalAlpha = 1 - smooth(0.75, 1, f); g.translate(this.wx(wx2), this.wy(wy2)); g.rotate(fx.ang + age * 0.3 + Math.PI / 2); g.drawImage(this.shipDark(spr), -ll / 2, -ll / 2, ll, ll); g.restore(); }
        else { wx2 = tg.x; wy2 = tg.y; }
        const tl = (SHIPS[tg.type] || NOSHIP).len * z * 1.55 * this.boost * 0.42 * ws, X = this.wx(wx2), Y = this.wy(wy2), src = fx.claw ? (hp.ring || []) : (hp.tow || []), from = src.length ? src.map(q => this.titanQ(e, q)) : [this.titanQ(e, null)];
        const pu = 0.75 + 0.25 * Math.sin(t * 9), col = fx.claw ? '255,170,90' : '255,214,120', a = (1 - smooth(0.85, 1, f)) * (fx.wreck ? 1 : smooth(0, 0.25, age));
        const corners = [0, 1, 2, 3].map(i => { const an = i * TAU / 4 + t * 0.4; return [X + Math.cos(an) * tl, Y + Math.sin(an) * tl]; });
        g.globalCompositeOperation = 'source-over'; g.strokeStyle = `rgba(0,0,0,${0.5 * a})`; g.lineWidth = fx.big ? 5 : 3.5; g.beginPath(); for (const p of from) { const px = this.wx(p.x), py = this.wy(p.y); for (const c of corners) { g.moveTo(px, py); g.lineTo(c[0], c[1]); } } g.stroke();
        g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${col},${0.75 * a * pu})`; g.lineWidth = fx.big ? 2 : 1.4; g.stroke();
        g.strokeStyle = `rgba(${col},${0.55 * a})`; g.lineWidth = 1.1; g.beginPath(); for (let i = 0; i < 4; i++) { const c0 = corners[i], c1 = corners[(i + 1) % 4], c2 = corners[(i + 2) % 4]; g.moveTo(c0[0], c0[1]); g.lineTo(c1[0], c1[1]); g.moveTo(c0[0], c0[1]); g.lineTo((c1[0] + c2[0]) / 2, (c1[1] + c2[1]) / 2); } g.stroke();
        g.globalAlpha = a * 0.5 * pu; g.drawImage(glow(col), X - tl * 1.3, Y - tl * 1.3, tl * 2.6, tl * 2.6); g.globalAlpha = 1;
      } else if (fx.kind === 'emit') { const p = this.titanPoint(e, 'emitters', 0), r = L * z * (0.35 * (1 - f)) + 10; g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - f; g.drawImage(glow(fx.rgb), this.wx(p.x) - r, this.wy(p.y) - r, r * 2, r * 2); g.globalAlpha = 1; }
      else if (fx.kind === 'wake') { /* drawn on the hull by titanDecor (e.wakeT); this only keeps her rumbling */ }
      else if (fx.kind === 'swarm') {      // the hive's mouths open and the drones pour out in streams
        if (this.slow > 0.5 && f < 0.85) { const bays = hp.bays || [], c = this.titanQ(e, null); for (let i = 0; i < bays.length; i++) { const p = this.titanQ(e, bays[i]), base = Math.atan2(p.y - c.y, p.x - c.x) + Math.sin(t * 2 + i) * 0.5; for (let k = 0; k < 2; k++) { const a = base + (Math.random() - 0.5) * 0.5, v = 220 + Math.random() * 260, life = 1.2 + Math.random() * 0.8; if (k) this.addPart({ k: 1, x: p.x, y: p.y, vx: e.vx + Math.cos(a) * v, vy: e.vy + Math.sin(a) * v, life, max: life, size: 2, rgb: '255,200,110', drag: 0.6 }); else this.addPart({ k: 2, x: p.x, y: p.y, vx: e.vx + Math.cos(a) * v, vy: e.vy + Math.sin(a) * v, life, max: life, size: 4 + Math.random() * 2, im: this.chunks[(i + k) % 3], rot: a, vr: 0, drag: 0.6 }); } } }
      } else if (fx.kind === 'pulse') {      // the Bloom's field (and an Oolan capital's): a crackling ring out across the system, bolts jumping inside it
        const c = this.titanQ(e, null), cx = this.wx(c.x), cy = this.wy(c.y), r = fx.R * z * (1 - Math.pow(1 - clamp(age / (fx.T * 0.62), 0, 1), 2.2)), a = 1 - smooth(fx.T * 0.6, fx.T, age);
        if (r > 4) {
          g.globalCompositeOperation = 'lighter';
          const gr = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r); gr.addColorStop(0, 'rgba(60,180,255,0)'); gr.addColorStop(0.85, `rgba(80,200,255,${0.08 * a})`); gr.addColorStop(1, `rgba(170,240,255,${0.16 * a})`); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
          const rn = mulberry(fx.seed + ((t * 24) | 0)), N = fx.big ? 96 : 48;
          for (let pass = 0; pass < 2; pass++) { g.strokeStyle = pass ? `rgba(240,252,255,${0.85 * a})` : `rgba(110,210,255,${0.4 * a})`; g.lineWidth = pass ? 1.4 : 6; g.beginPath(); for (let i = 0; i <= N; i++) { const an = i / N * TAU, rr = r * (1 + (rn() - 0.5) * 0.035); i ? g.lineTo(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr) : g.moveTo(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr); } g.stroke(); }
          const em = (hp.emitters && hp.emitters.length ? hp.emitters : [null]).map(q => this.titanQ(e, q)), nb = fx.big ? 14 : 6;
          g.strokeStyle = `rgba(200,240,255,${0.7 * a})`; g.lineWidth = 1.3; g.beginPath();
          for (let b = 0; b < nb; b++) { const p = em[b % em.length], an = rn() * TAU, ex = cx + Math.cos(an) * r, ey = cy + Math.sin(an) * r; let px = this.wx(p.x), py = this.wy(p.y); g.moveTo(px, py); for (let s = 1; s <= 14; s++) { const k = s / 14, j = (rn() - 0.5) * r * 0.06; px = lerp(this.wx(p.x), ex, k) - Math.sin(an) * j; py = lerp(this.wy(p.y), ey, k) + Math.cos(an) * j; g.lineTo(px, py); } }
          if (fx.big) for (let b = 0; b < 10; b++) { const qx = rn() * this.W, qy = rn() * this.H; if (Math.hypot(qx - cx, qy - cy) > r) continue; let px = qx, py = qy; g.moveTo(px, py); for (let s = 0; s < 4; s++) { px += (rn() - 0.5) * 60; py += (rn() - 0.5) * 60; g.lineTo(px, py); } }      // the field crackling across the whole screen
          g.stroke();
        }
      } else if (fx.kind === 'pack' || fx.kind === 'rails') {      // the Packmother's rails light stern to bow; her pack is bound to her for a moment
        const rails = hp.rails || [], a = 1 - smooth(0.7, 1, f); g.globalCompositeOperation = 'lighter';
        for (const rl of rails) { const pts = rl.map(q => this.titanQ(e, q)); g.strokeStyle = `rgba(255,130,70,${0.35 * a})`; g.lineWidth = Math.max(2, L * z * 0.012); g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(this.wx(p.x), this.wy(p.y)) : g.moveTo(this.wx(p.x), this.wy(p.y)))); g.stroke();
          for (let k = 0; k < 3; k++) { const u = 1 - ((age * 1.6 + k / 3) % 1), seg = u * (pts.length - 1), i0 = Math.min(pts.length - 2, Math.floor(seg)), s = seg - i0; if (i0 < 0) continue; const px = lerp(pts[i0].x, pts[i0 + 1].x, s), py = lerp(pts[i0].y, pts[i0 + 1].y, s), r = Math.max(4, L * z * 0.03); g.globalAlpha = a; g.drawImage(glow('255,170,110'), this.wx(px) - r, this.wy(py) - r, r * 2, r * 2); g.globalAlpha = 1; } }
        if (fx.kind === 'pack') { const nose = this.titanPoint(e, 'muzzles', 0), nx = this.wx(nose.x), ny = this.wy(nose.y); g.strokeStyle = `rgba(255,120,70,${0.4 * a * (0.6 + 0.4 * Math.sin(t * 20))})`; g.lineWidth = 1.2; g.setLineDash([6, 6]); g.lineDashOffset = -t * 60; g.beginPath(); for (const m of V.ents) if (m.tEsc === e.id && !m.dead) { g.moveTo(nx, ny); g.lineTo(this.sx(m), this.sy(m)); } g.stroke(); g.setLineDash([]);
          if (fx.target && !fx.target.dead) { const tx = this.sx(fx.target), ty = this.sy(fx.target), rr = 40 + 30 * (1 - f); g.strokeStyle = `rgba(255,90,60,${0.8 * a})`; g.lineWidth = 2.5; g.beginPath(); g.arc(tx, ty, rr, 0, TAU); g.stroke(); } }
      } else if (fx.kind === 'claw') {      // the Shell-Fortress reaches: two cables from her claws, hooks closing on the hull, then hauling
        const tg = fx.target; if (!tg || tg.dead) { fx.done = true; continue; }
        const reach = smooth(0, 0.45, age), a = 1 - smooth(0.8, 1, f), X = this.sx(tg), Y = this.sy(tg), tl = (SHIPS[tg.type] || NOSHIP).len * z * 1.55 * this.boost * 0.3;
        const claws = (hp.ring && hp.ring.length ? hp.ring : [null, null]).map(q => this.titanQ(e, q));
        claws.forEach((p, i) => { const px = this.wx(p.x), py = this.wy(p.y), side = i ? 1 : -1, ex = lerp(px, X + side * tl * 0.5, reach), ey = lerp(py, Y, reach), an = Math.atan2(ey - py, ex - px);
          g.globalCompositeOperation = 'source-over'; g.strokeStyle = `rgba(20,14,10,${0.8 * a})`; g.lineWidth = Math.max(4, L * z * 0.022); g.beginPath(); g.moveTo(px, py); g.lineTo(ex, ey); g.stroke();
          g.strokeStyle = `rgba(255,170,90,${0.8 * a})`; g.lineWidth = Math.max(1.5, L * z * 0.008); g.setLineDash([8, 5]); g.lineDashOffset = -age * 80 * (f > 0.4 ? -1 : 1); g.stroke(); g.setLineDash([]);
          const shut = smooth(0.35, 0.55, age), hk = Math.max(8, tl * 0.6), op = lerp(0.9, 0.25, shut); g.strokeStyle = `rgba(230,200,160,${a})`; g.lineWidth = Math.max(2, hk * 0.18);
          for (const s2 of [-1, 1]) { g.beginPath(); g.moveTo(ex, ey); g.quadraticCurveTo(ex + Math.cos(an + s2 * op) * hk, ey + Math.sin(an + s2 * op) * hk, ex + Math.cos(an + s2 * op * 0.3) * hk * 1.3, ey + Math.sin(an + s2 * op * 0.3) * hk * 1.3); g.stroke(); } });
        if (age > 0.5 && age < 1.6 && this.slow > 0.5 && Math.random() < 0.5) this.sparks(tg.x, tg.y, 3, '255,210,150', 220);
      }
    }
    g.restore();
    if (this.tfx.length) this.tfx = this.tfx.filter(fx => !fx.done);
  }
  // dread closing: the edges of the frame go dark red, with a slow heartbeat in them
  drawDread(g, W, H) {
    const w = this.dreadW; if (w < 0.01) return;
    const p = this.t % 1.3, beat = Math.exp(-Math.pow(p / 0.08, 2)) + 0.6 * Math.exp(-Math.pow((p - 0.24) / 0.08, 2)), k = w * (0.72 + 0.28 * beat);
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.55, `rgba(30,0,6,${0.22 * k})`); vg.addColorStop(1, `rgba(80,0,14,${0.62 * k})`); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }

  // ---------------------------------------------------------------- floating canisters (sim round thirteen: docs/PIRACY.md)
  // S.cans (S.pods is the same array): { id, x, y, vx, vy, goods, tons, fitting, kind: 'goods' | 'fitting', born, life, until, owner, hot, ... }.
  // (Any entity with e.can is drawn the same way.) A small drifting canister, can_cargo for goods and can_fitting for a fitting, with a
  // soft glow in its colour (amber goods, blue fittings; stolen goods carry a faint red) and a beacon; it pops in, and blinks and fades
  // over its last five seconds. Spills burst from the hull and the canisters are thrown out along short vent streaks (canSpill); a pickup
  // flashes and sends its glints to whoever took it (canTaken); a canister lost to drift or the cap fades where it was (canLost).
  drawCans(g, V, z, dt) {
    const cs = V.live && V.mode === 'space' ? V.cans : null, t = this.t;
    if (cs && cs.length) for (const c of cs) { if (!c || c.gone || c.x == null) continue; const x = this.wx(c.x), y = this.wy(c.y); if (x < -60 || x > this.W + 60 || y < -60 || y > this.H + 60) continue; this.drawCan(g, c, x, y, z, V); }
    if (this.canGhosts.length) { for (const h of this.canGhosts) { const f = (t - h.t0) / h.T; if (f >= 1 || !V.live) { h.done = true; continue; } this.drawCan(g, h.c, this.wx(h.c.x + (h.c.vx || 0) * (t - h.t0)), this.wy(h.c.y + (h.c.vy || 0) * (t - h.t0)), z, V, (1 - f) * (1 - f), 1 - f * 0.4); } this.canGhosts = this.canGhosts.filter(h => !h.done); }
  }
  drawCan(g, c, x, y, z, V, fadeK = null, sizeK = 1) {
    const t = this.t, now = V.now || 0, fit = c.kind === 'fitting' || c.kind === 'fit' || c.kind === 'outfit' || !!c.fitting || !!c.fit || !!c.outfit, key = fit ? 'can_fitting' : 'can_cargo', hot = !!c.hot && !fit;
    let born = this.canSeen.get(c); if (born == null) { born = t; this.canSeen.set(c, born); if (fadeK == null && !this.spillFrom.has(c)) this.rings.push({ x: c.x, y: c.y, r: 8, v: 130, a: 0.6, c: fit ? '130,220,255' : '255,205,120', w: 1.5 }); }
    const end = c.until ?? c.expire ?? c.expires ?? c.t1 ?? c.dieT ?? (c.t0 != null && c.ttl != null ? c.t0 + c.ttl : null), left = end != null ? end - now : null;
    let a = fadeK != null ? fadeK : left == null ? 1 : clamp(left / 5, 0, 1); if (fadeK == null && left != null && left < 5) a *= Math.sin(t * (7 + (5 - left) * 2.5)) > 0 ? 1 : 0.45;
    if (a <= 0.01) return;
    // thrown out of a hull: drawn from the hull to where the sim has it over the first half second
    const sp = this.spillFrom.get(c); let px = x, py = y; if (sp && fadeK == null) { const k = clamp((t - sp.t0) / 0.55, 0, 1), e2 = 1 - (1 - k) * (1 - k); px = lerp(this.wx(sp.x), x, e2); py = lerp(this.wy(sp.y), y, e2); if (k >= 1) this.spillFrom.delete(c); }
    const pop = clamp((t - born) / 0.35, 0, 1), sz = clamp(30 * z * this.boost * 1.3, 22, 34) * (0.4 + 0.6 * pop * (2 - pop)) * sizeK;
    const rgb = fit ? '120,215,255' : hot ? '255,150,110' : '255,200,110', id = c.id || 0, rot = (c.ang || 0) + t * 0.3 * (h32(id * 31 + 7) & 1 ? 1 : -1) + id * 1.7;
    const im = this.assets.get(key), gr = sz * (1.45 + 0.25 * Math.sin(t * 2.6 + id));
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * 0.5; g.drawImage(glow(rgb), px - gr, py - gr, gr * 2, gr * 2);
    if (hot) { g.globalAlpha = a * (0.22 + 0.08 * Math.sin(t * 3.1 + id)); g.drawImage(glow('255,60,50'), px - sz * 0.75, py - sz * 0.75, sz * 1.5, sz * 1.5); }      // stolen: a faint red about it
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = a * 0.5; g.drawImage(glow('0,0,0'), px - sz * 0.55 + sz * 0.12, py - sz * 0.55 + sz * 0.16, sz * 1.1, sz * 1.1); g.globalAlpha = a;
    g.translate(px, py); g.rotate(rot);
    if (im) g.drawImage(this.assets.mip(key, sz * this.dpr) || im, -sz / 2, -sz / 2, sz, sz);
    else { g.fillStyle = fit ? '#3c4552' : '#c8641e'; g.strokeStyle = '#0b0c10'; g.lineWidth = Math.max(1.5, sz * 0.08); g.beginPath(); g.rect(-sz * 0.3, -sz * 0.42, sz * 0.6, sz * 0.84); g.fill(); g.stroke(); g.fillStyle = fit ? '#9aa7b8' : '#f0c020'; g.fillRect(-sz * 0.3, -sz * 0.08, sz * 0.6, sz * 0.16); }
    g.restore();
    const bl = ((t * 0.9 + id * 0.13) % 1) < 0.12 ? 1 : 0.18, br = sz * 0.3; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * bl; g.drawImage(glow(fit ? '170,235,255' : hot ? '255,120,100' : '255,240,190'), px - br, py - br, br * 2, br * 2); g.restore();
  }
  // goods over the side: a burst at the hull, and each canister thrown out along a short vent of gas (a yielding merchant vents toward us)
  canSpill(S, f) {
    const e = f.e, cans = Array.isArray(f.cans) ? f.cans : [], x0 = f.x != null ? f.x : e ? e.x : cans[0] && cans[0].x, y0 = f.y != null ? f.y : e ? e.y : cans[0] && cans[0].y; if (x0 == null) return;
    const L = e ? (SHIPS[e.type] || NOSHIP).len : 80, vent = f.why === 'yield' || f.why === 'overflow' || f.why === 'pod';
    if (!vent) { this.puff(x0, y0, L * 0.5, '255,215,150', 0.3, 0, 0, 1.4); this.sparks(x0, y0, 12, '255,220,160', 220); }
    for (const c of cans) { if (!c || c.x == null) continue; const sx = vent && e ? e.x + (c.x - e.x) * 0.15 : x0, sy = vent && e ? e.y + (c.y - e.y) * 0.15 : y0; this.spillFrom.set(c, { x: sx, y: sy, t0: this.t });
      const a = Math.atan2(c.y - sy, c.x - sx); for (let i = 0; i < 4; i++) this.addPart({ k: 0, x: sx, y: sy, vx: (e ? e.vx : 0) + Math.cos(a + (Math.random() - 0.5) * 0.5) * (90 + i * 40), vy: (e ? e.vy : 0) + Math.sin(a + (Math.random() - 0.5) * 0.5) * (90 + i * 40), life: 0.7 + i * 0.15, max: 1.3, size: 10 + L * 0.06, im: glow('225,232,245'), add: false, drag: 1.4, grow: 2.2, alpha: 0.45 });
      this.rings.push({ x: c.x, y: c.y, r: 4, v: 90, a: 0.45, c: c.kind === 'fitting' ? '130,220,255' : c.hot ? '255,150,110' : '255,210,140', w: 1.2 }); }
    if (vent && e) this.say(e.x, e.y - L * 0.7, f.why === 'yield' ? 'CARGO VENTED' : f.why === 'pod' ? 'CARGO ADRIFT' : 'CARGO DUMPED: HOLD FULL', '255,215,150', 2);
  }
  canFlash(S, f) {
    const c = f.can || null, x = f.x != null ? f.x : c && c.x, y = f.y != null ? f.y : c && c.y; if (x == null) return;
    const fit = !!(f.fitting || (c && (c.kind === 'fitting' || c.fitting))), us = f.by === 'us' || f.by == null || f.by === S.ship, to = us ? S.ship : f.by && typeof f.by === 'object' ? f.by : null;
    const rgb = fit ? '140,225,255' : '255,215,140';
    this.puff(x, y, 46, rgb, 0.3, 0, 0, 1.5); this.puff(x, y, 18, '255,255,255', 0.14, 0, 0, 0.8); this.rings.push({ x, y, r: 6, v: 220, a: us ? 0.9 : 0.5, c: rgb, w: 2.5 }); this.lights.push({ x, y, r: 300, a: 0.6, k: 5 });
    for (let i = 0; i < 12; i++) { const a = Math.random() * TAU, v = 60 + Math.random() * 120; this.addPart({ k: 1, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.8 + Math.random() * 0.5, max: 1.3, size: 2.2, rgb, drag: 0.8, home: to }); }
    if (!us) return;      // someone else's prize: the flash and the glints going to her say enough
    const C = DATA.COMM || {}, gname = f.goods && C[f.goods] ? C[f.goods].name : f.name || null, fname = f.fitting && OUTFITS[f.fitting] ? OUTFITS[f.fitting].name : null;
    const txt = f.text || (f.returned ? 'RETURNED' + (f.amount ? '  +' + fmt(f.amount) : '') : fname ? fname : f.tons ? `+${f.tons} t${gname ? ' ' + gname : ''}` : gname);
    if (txt) this.say(x, y - 40, String(txt).toUpperCase(), f.returned ? '125,240,168' : rgb, 2.2);
  }
  // the pirate path, as the picture sees it: the demand (a hard ring round the merchant), a refusal (her guns run out), a yield (she vents), a patrol come for us
  raidFx(S, f) {
    const v = f.e, L = v ? (SHIPS[v.type] || NOSHIP).len : 100, x = v ? v.x : f.x, y = v ? v.y : f.y; if (x == null) return;
    if (f.kind === 'demand') { for (let i = 0; i < 2; i++) this.rings.push({ x, y, r: L * 1.2 + i * 60, v: -L * 0.8, a: 0.7, c: '255,150,90', w: 2.5 }); if (v) this.comm.set(v, this.t); }
    else if (f.kind === 'refuse') { if (v) { this.comm.set(v, this.t); this.maneuver(v, 'broadside'); } this.say(x, y - L * 0.7, 'REFUSES', '255,130,110', 2); }
    else if (f.kind === 'yield') { if (v) { this.comm.set(v, this.t); const ca = Math.cos(v.ang), sa = Math.sin(v.ang); for (const side of [-1, 1]) for (let i = 0; i < 3; i++) { const q = (i / 2 - 0.5) * L * 0.6, px = v.x + ca * q - sa * side * L * 0.25, py = v.y + sa * q + ca * side * L * 0.25; this.addPart({ k: 0, x: px, y: py, vx: v.vx - sa * side * 120, vy: v.vy + ca * side * 120, life: 1, max: 1, size: 14 + L * 0.06, im: glow('225,232,245'), add: false, drag: 1, grow: 2.2, alpha: 0.5 }); } } this.rings.push({ x, y, r: L * 0.6, v: 120, a: 0.6, c: '255,217,138', w: 2 }); }
    else if (f.kind === 'patrol') { const c = hex2rgb((GOVS[f.gov] || GOVS.none).color); for (let i = 0; i < 3; i++) this.rings.push({ x, y, r: 30 + i * 70, v: 380, a: 0.8 - i * 0.2, c, w: 2.5 }); this.lights.push({ x, y, r: 700, a: 0.5, k: 3 }); }
  }

}
