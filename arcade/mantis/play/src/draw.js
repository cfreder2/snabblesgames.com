/*
 * Neon low-poly, after the VECTRENCH roster: dark faceted fills, bright edges, bloom
 * faked by stroking each edge three times additively (wide and faint, then narrower,
 * then the core). Everything is drawn from the simulation every frame; there are no
 * sprites, which is what lets every limb be where the physics says it is.
 */
import { desktop } from './desktop.js';
import { DEMO } from './demo.js';
import { drawPitch } from './pitch.js';
import { drawStrata } from './strata.js';
import { bodyFrame, W, SKEL } from './rig.js';
import { PARTS as MPARTS, UNIT as MUNIT } from './mantis-sprites.js';
import { frame } from './plants.js';
import { drawGhost, fmtTime, GHOST_COLORS } from './ghost.js';
import { drawSouls, fmtScore } from './score.js';
import { drawEndingWorld, endingLift } from './ending.js';
import { drawAtmosSky, drawMist, drawAtmosFront, lantern } from './atmos.js';
import { WORLD_THEMES, layerItem, layerItemPath, drawSkyBody, drawGlyphs, drawPortal, drawCaves, drawDoors, drawDoorsBack, drawPendulum, drawBoulder, drawParticles, drawLiquid, drawLift, drawJelly, drawPtero, drawBombs, drawSauropod, drawRex, drawHull, drawCoconuts, drawChest, drawRig, drawShark, drawHarbourFX, drawHarbourSky, drawCrab, drawHarbourProps, drawSharkUnder, drawNest, drawCloudKingdom, drawBubble, drawSaucers, drawHyperspace } from './scenery.js';
export { drawHyperspace };
const { hypot, sin, cos, atan2, max, min, abs, PI, floor, random } = Math;

const C = {
  bg0: '#020608', bg1: '#04161a', moon: 'rgba(90,255,200,',
  stemFill: '#031512', stemEdge: '#1ec9a4', stemCore: '#a8ffe9',
  leafFill: '#04241a', leafEdge: '#2ee68c', leafCore: '#c8ffe0', vein: 'rgba(46,230,140,0.35)',
  bladeEdge: '#43ec74', bladeCore: '#d4ffd8',
  vineEdge: '#2bd6b0',
  groundFill: '#020c0a', groundEdge: '#178a68', groundCore: '#7ff2c8',
  water: 'rgba(2,16,26,0.92)', waterEdge: '#1fa4d8', waterCore: '#bdf0ff',
  mFill: '#082e12', mFill2: '#0b3a17', mEdge: '#5dff62', mCore: '#e2ffd6', mFacet: 'rgba(93,255,98,0.28)',
  mFarEdge: '#2a9a3a', mFarFill: '#041a09', eye: '#e6ff4a',
  wingFill: 'rgba(60,255,140,0.10)', wingEdge: '#6dffa0',
};

/* Each level has a look: its sky and what is in it, the silhouettes in the distance, the
   colours of its plants, ground and water, and what drifts in the air. The mantis keeps
   its own colours everywhere. */
export const THEMES = {
  meadow: {
    sky: [[0, '#020608'], [0.65, '#04161a'], [1, '#03100f']],
    body: 'moon', stars: true, clouds: false, particles: 'fireflies', layers: 'meadow',
    layerCol: ['#06231f', '#083028', '#0b3b2f'], layerEdge: ['rgba(30,200,160,0.10)', 'rgba(30,200,160,0.16)', 'rgba(40,220,170,0.22)'], haze: '4,24,22',
    stemFill: '#031512', stemEdge: '#1ec9a4', stemCore: '#a8ffe9',
    leafFill: '#04241a', leafEdge: '#2ee68c', leafCore: '#c8ffe0', vein: 'rgba(46,230,140,0.35)',
    bladeEdge: '#43ec74', bladeCore: '#d4ffd8', vineEdge: '#2bd6b0',
    padFill: '#05281c', padEdge: '#3fe0a0', padCore: '#d0ffe8',
    groundFill: '#020c0a', groundEdge: '#178a68', groundCore: '#7ff2c8', tuft: 'rgba(46,220,140,0.35)',
    water: 'rgba(2,16,26,0.92)', waterEdge: '#1fa4d8', waterCore: '#bdf0ff', glint: '80,220,255',
    facet: 'rgba(30,201,164,0.22)', cattail: '#6a3a1e', cattailEdge: '#ffb070',
  },
  marsh: {
    sky: [[0, '#0d0620'], [0.4, '#2a0e38'], [0.68, '#74234a'], [0.86, '#d0533f'], [1, '#ff9a4a']],
    body: 'sun', stars: false, clouds: true, particles: 'fluff', layers: 'marsh', streaks: true,
    layerCol: ['#1c0a22', '#26102a', '#311428'], layerEdge: ['rgba(255,150,100,0.07)', 'rgba(255,150,100,0.11)', 'rgba(255,160,110,0.16)'], haze: '44,12,32',
    stemFill: '#1a0d12', stemEdge: '#d8b24a', stemCore: '#fff0b8',
    leafFill: '#0c2216', leafEdge: '#5ad68a', leafCore: '#d8ffe4', vein: 'rgba(90,214,138,0.35)',
    bladeEdge: '#e3b552', bladeCore: '#fff3c8', vineEdge: '#b9e05a',
    // lily pads stand out against the dusk water: a light green with a bright rim
    padFill: '#2f7a48', padEdge: '#a8ffbe', padCore: '#f4fff6',
    groundFill: '#120809', groundEdge: '#b4683e', groundCore: '#ffd0a0', tuft: 'rgba(230,170,90,0.35)',
    water: 'rgba(18,8,30,0.9)', waterEdge: '#ff8a5a', waterCore: '#ffe0c0', glint: '255,170,110',
    facet: 'rgba(216,178,74,0.2)', cattail: '#5a2e16', cattailEdge: '#ffa860',
  },
};

Object.assign(THEMES, WORLD_THEMES);
// the later worlds bring their own (worlds/<id>.js): a theme named for the world, its far
// silhouettes, its small flowers
// (handed in by main.js once they have loaded: this file must not import them, since a
// world imports this file, and the two would wait on each other for ever)
let WORLDS = [], WORLD_BY_ID = {};
export function registerWorlds(list) { WORLDS = list; WORLD_BY_ID = Object.fromEntries(list.map(W => [W.id, W])); for (const W of WORLDS) if (W.theme) THEMES[W.id] = { layers: W.id, ...W.theme }; }

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const R = { canvas, ctx, z: 1, cam: { x: 0, y: 0 }, t: 0, stars: [], layers: [], fireflies: [], tufts: null, dpr: 1, T: THEMES.meadow };
  const rnd = mul(7);
  for (let i = 0; i < 140; i++) R.stars.push({ x: rnd() * 4000, y: rnd() * 900, s: rnd() * 1.4 + 0.3, p: rnd() * 6 });
  setTheme(R, 'meadow');
  return R;
}

// Build the distant silhouettes and the drifting particles for a level's look.
export function setTheme(R, name) {
  const T = R.T = THEMES[name] || THEMES.meadow;
  const rnd = mul({ marsh: 11, alien: 23, prehistoric: 31, harbour: 41, sakaar: 53, temple: 67 }[name] || (WORLD_BY_ID[name] ? 101 + WORLDS.indexOf(WORLD_BY_ID[name]) * 13 : 7));
  const own = WORLD_BY_ID[name];
  R.own = own || null;
  R.layers = [];
  for (let L = 0; L < 3; L++) {
    const items = [];
    const n = [130, 150, 170][L];      // enough to cover a whole level, ~16,000 units
    for (let i = 0; i < n; i++) {
      const x = rnd() * 18000 - 500;
      const it = own && own.layerItem ? own.layerItem(L, rnd, x) : layerItem(T.layers, L, rnd, x);
      if (it) { items.push(it); continue; }
      if (T.layers === 'marsh') {
        // reeds and cattails, and on the far band a ragged line of trees
        const tree = L === 0 && rnd() < 0.35;
        items.push({ x, h: tree ? 300 + rnd() * 260 : [420, 330, 240][L] * (0.5 + rnd() * 0.8), lean: (rnd() - 0.4) * 0.35, curve: (rnd() - 0.3) * 0.4, w: tree ? 40 + rnd() * 60 : [3, 2.6, 2.2][L] * (0.6 + rnd()), tree, cat: !tree && rnd() < 0.4, ph: rnd() * 6 });
      } else {
        const h = [520, 380, 260][L] * (0.5 + rnd() * 0.8);
        items.push({ x, h, lean: (rnd() - 0.5) * 0.4, curve: (rnd() - 0.5) * 0.5, w: [5, 4, 3][L] * (0.6 + rnd()), leaf: rnd() < 0.6, ph: rnd() * 6 });
      }
    }
    R.layers.push({ items, par: [0.15, 0.32, 0.55][L], col: T.layerCol[L], edge: T.layerEdge[L] });
  }
  R.fireflies = [];
  for (let i = 0; i < 100; i++) R.fireflies.push({ x: rnd() * 16000 - 300, y: -40 - rnd() * 700, p: rnd() * 10, s: 0.6 + rnd() });
  R.clouds = [];
  for (let i = 0; i < 9; i++) R.clouds.push({ x: rnd(), y: 0.12 + rnd() * 0.45, w: 0.15 + rnd() * 0.35, h: 0.004 + rnd() * 0.006 });
}

function mul(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function glow(ctx, path, edge, core, w, k = 1) {
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = edge;
  ctx.globalAlpha = 0.09 * k; ctx.lineWidth = w * 6; ctx.stroke(path);
  ctx.globalAlpha = 0.22 * k; ctx.lineWidth = w * 2.6; ctx.stroke(path);
  ctx.globalAlpha = 0.9 * k; ctx.lineWidth = w * 1.1; ctx.stroke(path);
  ctx.strokeStyle = core; ctx.globalAlpha = 0.55 * k; ctx.lineWidth = w * 0.45; ctx.stroke(path);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

/* ================================================================ frame */
export function render(R, G) {
  const { ctx, canvas } = R;
  const Wd = canvas.width, Ht = canvas.height;
  R.t = G.time;
  const z = R.z, cx = R.cam.x, cy = R.cam.y;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  // sky
  const T = R.T;
  const g = ctx.createLinearGradient(0, 0, 0, Ht);
  // a sky whose colours drift (world -1): each stop's hue swings round its own
  if (T.skyHsl) for (const [o, h, s2, l] of T.skyHsl) g.addColorStop(o, `hsl(${(h + 28 * sin(R.t * 0.25 + o * 5) + 360) % 360},${s2}%,${l}%)`);
  else for (const [o, c] of T.sky) g.addColorStop(o, c);
  ctx.fillStyle = g; ctx.fillRect(0, 0, Wd, Ht);
  if (drawSkyBody(R, G, Wd, Ht)) { /* a far world's own sky */ }
  else if (T.body === 'moon') {
    // the moon: a soft disc of light far behind everything
    // (it goes down the sky as the night ends: atmos.js, the journey)
    const dn = R.dawn || 0, mx = Wd * (0.72 - 0.5 * dn) - cx * z * 0.02, my = Ht * (0.22 + 0.3 * dn), ma = 1 - 0.6 * dn;
    R.bodyX = mx; R.bodyY = my; R.bodyCol = '170,255,235';
    const mg = ctx.createRadialGradient(mx, my, 0, mx, my, Ht * 0.6);
    mg.addColorStop(0, `rgba(120,255,210,${0.2 * ma})`); mg.addColorStop(0.12, `rgba(80,240,190,${0.08 * ma})`); mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg; ctx.fillRect(0, 0, Wd, Ht);
    ctx.globalCompositeOperation = 'lighter';
    // a ring round it, as round a moon in damp air
    ctx.strokeStyle = `rgba(150,255,225,${0.07 * ma})`; ctx.lineWidth = Ht * 0.012; ctx.beginPath(); ctx.arc(mx, my, Ht * 0.13, 0, PI * 2); ctx.stroke();
    ctx.fillStyle = `rgba(190,255,230,${0.9 * ma})`;
    ctx.beginPath(); ctx.arc(mx, my, Ht * 0.045, 0, PI * 2); ctx.fill();
    // its seas
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(60,150,130,${0.22 * ma})`;
    for (const [ox, oy, r] of [[-0.012, -0.01, 0.012], [0.014, 0.004, 0.009], [-0.002, 0.018, 0.007]]) { ctx.beginPath(); ctx.arc(mx + Ht * ox, my + Ht * oy, Ht * r, 0, PI * 2); ctx.fill(); }
  } else if (T.body === 'none') {
    R.bodyX = undefined;   // a sky with nothing in it but what the world draws (drawSky)
  } else {
    // the sun, low, half into the haze on the horizon
    // (on the marsh it goes down as you cross: atmos.js, the journey)
    const sx = Wd * 0.68 - cx * z * 0.03, sy = Ht * (0.7 + 0.12 * (T.layers === 'marsh' ? R.dusk || 0 : 0));
    R.sunX = sx; R.bodyX = sx; R.bodyY = sy; R.bodyCol = '255,170,110';
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, Ht * 0.9);
    sg.addColorStop(0, 'rgba(255,190,110,0.5)'); sg.addColorStop(0.15, 'rgba(255,120,80,0.22)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, Wd, Ht);
    const disc = ctx.createLinearGradient(0, sy - Ht * 0.1, 0, sy + Ht * 0.1);
    disc.addColorStop(0, '#ffe2a0'); disc.addColorStop(1, '#ff6a3a');
    ctx.fillStyle = disc; ctx.beginPath(); ctx.arc(sx, sy, Ht * 0.1, 0, PI * 2); ctx.fill();
  }
  if (T.clouds) {
    // long thin strata, lit from below
    for (const c of R.clouds) {
      const x = ((c.x * Wd * 1.6 - cx * z * 0.02) % (Wd * 1.6) + Wd * 1.6) % (Wd * 1.6) - Wd * 0.3;
      ctx.fillStyle = 'rgba(255,120,140,0.13)';
      ctx.fillRect(x, c.y * Ht, c.w * Wd, c.h * Ht + 1);
      ctx.fillStyle = 'rgba(255,190,150,0.10)';
      ctx.fillRect(x + c.w * Wd * 0.1, c.y * Ht + c.h * Ht + 1, c.w * Wd * 0.7, 1.2);
    }
  }
  const starA = T.layers === 'meadow' ? 1 - 0.9 * (R.dawn || 0) : 1;
  if (T.stars) for (const s of R.stars) {
    const x = ((s.x - cx * 0.03) % 4000 + 4000) % 4000 / 4000 * Wd, y = s.y / 900 * Ht * 0.6;
    ctx.fillStyle = `rgba(${T.starCol || '160,255,220'},${starA * (0.25 + 0.25 * sin(R.t * 1.3 + s.p))})`;
    ctx.fillRect(x, y, s.s * R.dpr, s.s * R.dpr);
  }

  if (!T.body || T.body === 'planet' || T.body === 'volcano' || T.body === 'wormhole') R.bodyX = undefined;
  drawAtmosSky(R, G, Wd, Ht);
  if (G.world.drawSky) G.world.drawSky(R, G, Wd, Ht);   // a world's own sky (screen space, over the gradient and its body)

  // parallax bands
  // a sea level: the far shore stands on the sea's horizon, wherever the camera is
  R.seaLevel = G.world.seaLevel;
  // out at sea the land drops below the horizon: a level can fade its far bands with where
  // the camera is (the far bands hardly move, so leaving items out showed land everywhere)
  const land = G.world.landAt ? G.world.landAt(R.cam.x) : 1;
  if (land > 0.01) { ctx.globalAlpha = land; for (const L of R.layers) drawLayer(R, L, Wd, Ht); ctx.globalAlpha = 1; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawMist(R, G, Wd, Ht);

  // world
  ctx.setTransform(z, 0, 0, z, Wd / 2 - cx * z, Ht / 2 - cy * z);
  const view = { x0: cx - Wd / 2 / z - 100, x1: cx + Wd / 2 / z + 100, y0: cy - Ht / 2 / z - 100, y1: cy + Ht / 2 / z + 100 };

  R.blooms = G.world.blooms; R.gl = G.glyphs; R.bounds = G.world.bounds;
  R.lit = lantern(R, G);   // what the mantis lights (atmos.js)
  R.mant = G.mantis;
  if (G.world.sky) drawHarbourSky(R, G.world.sky, view);   // the way to shore's sky
  drawFireflies(R, G, view);
  drawWind(R, G, view);
  drawCheckpoints(R, G, view);
  drawLift(R, G, view);
  if (G.world.drawBack) G.world.drawBack(R, G, view);   // a world's own, behind its plants
  if (G.world.caves) drawDoorsBack(R, G.world.caves, view);   // a temple's portals: the rock and the mouth, behind everything
  for (const pl of G.world.plants) if (pl.decor && inView(pl.box, view)) drawPlant(R, pl, 0.35);
  for (const pl of G.world.plants) if (pl.kind !== 'ground' && !pl.decor && inView(pl.box, view)) drawPlant(R, pl);
  if (G.world.drawMid) G.world.drawMid(R, G, view);   // a world's own, over its plants and under its prey and the animal
  drawPortal(R, G);   // the goal's flower is a door
  drawBugs(R, G, view);
  drawBombs(R, G, view);
  if (G.world.rex) drawRex(R, G.world.rex, view);
  if (G.world.boulder) drawBoulder(R, G.world.boulder, view);
  if (G.world.coconuts) drawCoconuts(R, G.world.coconuts, view);
  if (G.world.shots) drawHarbourFX(R, G, G.world);   // cannon fire: its warnings, shots and smoke
  if (G.world.chest) drawChest(R, G, G.world.chest);
  drawTrail(R, G);
  // the ghost you race, behind you
  if (G.ghost && G.started) drawGhost(R.ctx, G.ghost, G.runTime, R.z);
  if (G.score) drawSouls(R.ctx, G.score);
  // the ending: the craft, their light, the four, the pedestals; and you raised on yours
  if (G.world.beanstalk) drawCloudKingdom(R, G.world.beanstalk, view);
  if (G.ending) { drawEndingWorld(R, G.ending); R.ctx.save(); R.ctx.translate(0, -endingLift(G.ending)); }
  if (G.world.saucers) drawSaucers(R, G.world.saucers, view, false);
  if (!G.noMantis) drawMantis(R, G.mantis, G);   // (noMantis: a look into a world you are not in, main.js peek)
  if (G.world.saucers) drawSaucers(R, G.world.saucers, view, true);
  if (G.mantis.bubble && G.mantis.state !== 'dead') drawBubble(R, G.mantis);
  if (G.ending) R.ctx.restore();
  drawGround(R, G.world.ground, view);
  if (G.world.glyphs) drawGlyphs(R, G.world.glyphs.filter(g => !g.inside), view);   // what is carved in the stone
  if (G.world.props) drawHarbourProps(R, G.world, view);   // the quay's stone, crates, gulls
  drawWater(R, G, view);
  if (G.world.pirate) drawSharkUnder(R, G.world.bugs, view);   // sharks below the surface
  if (G.world.drawFront) G.world.drawFront(R, G, view);   // a world's own, over the animal, the ground and the water
  /* The hollows in the stone (a temple's rooms). From outside there is only the stone, and
     at each doorway a flicker of torchlight. Go in and the world outside goes dark (R.inA,
     eased) and the inside is shown: the rooms, their floors and ledges, their carvings,
     their prey, and the mantis in them. */
  if (G.world.caves) {
    const m = G.mantis, isIn = m.state !== 'dead' && G.world.inCave(m.pos.x, m.pos.y, 4);
    R.inA = Math.max(0, Math.min(1, (R.inA || 0) + (isIn ? 0.05 : -0.05)));
    const a = R.inA * R.inA * (3 - 2 * R.inA);
    drawDoors(R, G.world.caves, view, 1 - a);
    if (a > 0.01) {
      ctx.fillStyle = `rgba(2,3,3,${0.93 * a})`; ctx.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);
      drawCaves(R, G.world.caves, view);
      drawGround(R, G.world.ground, view, true);
      drawGlyphs(R, G.world.glyphs.filter(g => g.inside), view);
      for (const pl of G.world.plants) if (pl.inside && inView(pl.box, view)) drawPlant(R, pl);
      for (const c of G.world.caves.rects) drawBugs(R, G, { x0: Math.max(view.x0, c[0]), y0: Math.max(view.y0, c[1]), x1: Math.min(view.x1, c[2]), y1: Math.min(view.y1, c[3]) });
      if (G.world.inCave(m.pos.x, m.pos.y, 40)) drawMantis(R, m, G);
      for (const d of G.world.caves.doors || []) if (d.nearIn) drawKeyLine(ctx, '{up} go out', G.glyphs, d.x + 80, d.y - 118, 15, a, '#ffe6b0');
      // still coming in or going out: the stone closing over it
      if (a < 0.99) { ctx.fillStyle = R.T.groundFill; ctx.globalAlpha = 1 - a; for (const c of G.world.caves.rects) ctx.fillRect(c[0] - 2, c[1] - 2, c[2] - c[0] + 4, c[3] - c[1] + 4); ctx.globalAlpha = 1; }
    }
  } else R.inA = 0;
  drawFX(R, G);
  drawReticle(R, G);
  if (G.skel) drawSkeleton(R, G.mantis);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawAtmosFront(R, G, Wd, Ht);
  // vignette
  if (!R.plain) {   // (plain: a whole level drawn at once for its overview, no vignette, no hints)
  const vg = ctx.createRadialGradient(Wd / 2, Ht / 2, Ht * 0.35, Wd / 2, Ht / 2, max(Wd, Ht) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, Wd, Ht);
  }
  if (G.flash > 0) { ctx.fillStyle = `rgba(255,40,60,${G.flash * 0.35})`; ctx.fillRect(0, 0, Wd, Ht); }
}

// the small flowers that come up where the mantis has walked, by world
const BLOOM = {
  meadow: ['#fff6c8', '#ff9ad8', '#9ad8ff'], marsh: ['#ffd27a', '#ff8ab8', '#fff0d0'], alien: ['#6affea', '#ff7ae6', '#b9a0ff'],
  temple: ['#ffe08a', '#ff8a6a', '#fff6d8'],
  prehistoric: ['#b6ff6a', '#e8ff9a', '#7dff8a'], harbour: ['#ff7ac8', '#fff2c0', '#ffb060'], sakaar: ['#7affff', '#ff7aff', '#ffff7a'],
};
const inView = (b, v) => !(b.x1 < v.x0 || b.x0 > v.x1 || b.y1 < v.y0 || b.y0 > v.y1);

function drawLayer(R, L, Wd, Ht) {
  const { ctx } = R;
  const z = R.z * (0.55 + L.par * 0.5);
  const ox = Wd / 2 - R.cam.x * L.par * z;
  // where the far bands stand: on a level's sea, its waterline on screen (a band below it
  // showed through the water when the camera rose for a big ship); otherwise low on screen
  const oy = R.seaLevel !== undefined ? Ht / 2 + (R.seaLevel - R.cam.y) * R.z + 2 : Ht * 0.86 - R.cam.y * L.par * z * (R.T.layerVPar ?? 0.5);
  ctx.setTransform(z, 0, 0, z, ox, oy);
  const fill = new Path2D(), edge = new Path2D(), glowP = new Path2D();
  // a level's far colours beyond its silhouettes: roofs, blossom, green hills
  const xp = { roof: new Path2D(), bloom: new Path2D(), green: new Path2D() };
  const x0 = (R.cam.x * L.par) - Wd / 2 / z - 100, x1 = (R.cam.x * L.par) + Wd / 2 / z + 100;
  for (const it of L.items) {
    const x = it.x * (0.6 + L.par * 0.6);
    if (x < x0 - (it.kind === 'sauro' ? 4200 : it.kind === 'rex' ? 3200 : 0) || x > x1 + 300) continue;
    if (it.kind) { if (!(R.own && R.own.layerPath && R.own.layerPath(fill, edge, glowP, it, x, R.t, xp))) layerItemPath(fill, edge, glowP, it, x, R.t, xp); continue; }
    if (x > x1) continue;
    if (it.tree) {
      // a far tree: a ragged dome on a trunk
      const w = it.w, h = it.h;
      fill.moveTo(x - 4, 0); fill.lineTo(x - 4, -h * 0.55);
      for (let k = 0; k <= 8; k++) { const a = PI + k / 8 * PI; const r = w * (0.8 + 0.25 * sin(k * 2.3 + it.ph)); fill.lineTo(x + cos(a) * r, -h * 0.6 + sin(a) * r * 0.9); }
      fill.lineTo(x + 4, -h * 0.55); fill.lineTo(x + 4, 0); fill.closePath();
      continue;
    }
    const segs = 6;
    let px = x, py = 0, a = -PI / 2 + it.lean + sin(R.t * 0.4 + it.ph) * 0.02;
    const pts = [[px, py]];
    for (let i = 0; i < segs; i++) { a += it.curve / segs; px += cos(a) * it.h / segs; py += sin(a) * it.h / segs; pts.push([px, py]); }
    for (let i = 0; i < pts.length; i++) {
      const w = it.w * (1 - i / pts.length) + 0.5;
      const [qx, qy] = pts[i];
      if (i === 0) fill.moveTo(qx - w, qy); else fill.lineTo(qx - w, qy);
    }
    for (let i = pts.length - 1; i >= 0; i--) { const w = it.w * (1 - i / pts.length) + 0.5; fill.lineTo(pts[i][0] + w, pts[i][1]); }
    fill.closePath();
    edge.moveTo(pts[0][0], pts[0][1]); for (const [qx, qy] of pts) edge.lineTo(qx, qy);
    if (it.leaf) {
      const [lx, ly] = pts[4];
      const s = it.lean > 0 ? 1 : -1;
      fill.moveTo(lx, ly); fill.quadraticCurveTo(lx + s * 30, ly - 22, lx + s * 60, ly - 4); fill.quadraticCurveTo(lx + s * 30, ly + 4, lx, ly);
    }
    if (it.cat) {
      // a cattail's seed head near the top
      const [ax, ay] = pts[5], [bx, by] = pts[6];
      const w2 = it.w * 2.2;
      fill.moveTo(ax - w2, ay); fill.lineTo(bx - w2 * 0.8, by + 6); fill.lineTo(bx + w2 * 0.8, by + 6); fill.lineTo(ax + w2, ay); fill.closePath();
    }
  }
  const T = R.T, li = R.layers.indexOf(L);
  if (T.greenCol) { ctx.fillStyle = T.greenCol[li]; ctx.fill(xp.green); }
  ctx.fillStyle = L.col; ctx.fill(fill);
  ctx.strokeStyle = L.edge; ctx.lineWidth = 1.2; ctx.stroke(edge);
  if (T.roofCol) { ctx.fillStyle = T.roofCol[li]; ctx.fill(xp.roof); }
  if (T.bloomCol) { ctx.fillStyle = T.bloomCol[li]; ctx.fill(xp.bloom); }
  if (R.T.layerGlow) {
    // lights out there: bulbs and caps that glow
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = R.T.layerGlow + (0.25 + L.par * 0.5) + ')'; ctx.fill(glowP);
    ctx.globalCompositeOperation = 'source-over';
  }
  // a haze band at the base of each layer
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const hz = ctx.createLinearGradient(0, oy - 80 * z, 0, Ht);
  hz.addColorStop(0, `rgba(${R.T.haze},0)`); hz.addColorStop(1, `rgba(${R.T.haze},0.55)`);
  ctx.fillStyle = hz; ctx.fillRect(0, oy - 80 * z, Wd, Ht);
}

function drawFireflies(R, G, v) {
  const { ctx } = R;
  if (R.T.particles === 'none') return;
  if (drawParticles(R, G, v)) return;
  ctx.globalCompositeOperation = 'lighter';
  if (R.T.particles === 'fluff') {
    // cattail fluff, carried on the wind
    for (const f of R.fireflies) {
      const span = 1400;
      const x = f.x + ((R.t * (40 + f.s * 50) + f.p * 140) % span) - span / 2, y = f.y + sin(R.t * 0.8 + f.p) * 30;
      if (x < v.x0 || x > v.x1 || y < v.y0 || y > v.y1) continue;
      ctx.fillStyle = `rgba(255,230,210,${0.35 + 0.25 * sin(R.t * 2 + f.p)})`;
      ctx.beginPath(); ctx.arc(x, y, 1.2 * f.s, 0, PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,200,0.18)'; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(x - 4 * f.s, y - 2); ctx.lineTo(x + 4 * f.s, y + 1); ctx.stroke();
    }
  } else {
    for (const f of R.fireflies) {
      const x = f.x + sin(R.t * 0.3 + f.p) * 40, y = f.y + sin(R.t * 0.5 + f.p * 2) * 25;
      if (x < v.x0 || x > v.x1 || y < v.y0 || y > v.y1) continue;
      // they wake as you come by, and go out as the night ends
      const m = R.mant, near = m ? max(0, 1 - hypot(x - m.pos.x, y - m.pos.y) / 300) : 0;
      const a = max(max(0, sin(R.t * 1.1 + f.p * 3)) ** 3, near * (0.75 + 0.25 * sin(R.t * 9 + f.p))) * (1 - 0.85 * (R.dawn || 0));
      if (a < 0.02) continue;
      const gr = ctx.createRadialGradient(x, y, 0, x, y, 10 * f.s);
      gr.addColorStop(0, `rgba(220,255,80,${0.35 * a})`); gr.addColorStop(1, 'rgba(220,255,80,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, 10 * f.s, 0, PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(250,255,190,${a})`; ctx.beginPath(); ctx.arc(x, y, 1.3 * f.s, 0, PI * 2); ctx.fill();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

// The wind made visible: faint streaks running with it, thicker in a gust.
function drawWind(R, G, v) {
  const w = G.world;
  if (!R.T.streaks || !w.windAir) return;
  const { ctx } = R;
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    const ry = v.y0 + ((i * 97.3) % 1) * 0 + (i / 26) * (v.y1 - v.y0);
    const wind = w.windAir(R.cam.x, G.time);
    const sp = 300 + abs(wind) * 2.2;
    const span = v.x1 - v.x0 + 400;
    // travelling the way the wind blows: from the left, or in a headwind from the right
    const run = (G.time * sp + i * 211) % span, x = wind < 0 ? v.x1 + 200 - run : v.x0 - 200 + run;
    const a = min(0.22, abs(wind) / 1600);
    if (a < 0.02) continue;
    ctx.strokeStyle = `rgba(255,220,190,${a})`;
    ctx.beginPath(); ctx.moveTo(x, ry); ctx.lineTo(x - (40 + abs(wind) * 0.25) * Math.sign(wind || 1), ry + 2); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}

/* ================================================================ plants */
function chainOutline(pl, ch) {
  const P = pl.nodes, N = ch.nodes;
  const L = [], Rr = [];
  for (let i = 0; i < N.length; i++) {
    const p = P[N[i]];
    const a = P[N[max(0, i - 1)]], b = P[N[min(N.length - 1, i + 1)]];
    let tx = b.x - a.x, ty = b.y - a.y; const l = hypot(tx, ty) || 1; tx /= l; ty /= l;
    const r = p.r;
    L.push([p.x - ty * r, p.y + tx * r]); Rr.push([p.x + ty * r, p.y - tx * r]);
  }
  return { L, R: Rr };
}

function drawPlant(R, pl, dim = 1) {
  const { ctx } = R;
  if (pl.noDraw) return;   // stood on, not seen: the world draws it (a mover's deck under its own art)
  const T = R.T;
  if (pl.sauro) { drawSauropod(R, pl); return; }
  if (pl.ship) { drawHull(R, pl); return; }
  if (pl.mast) drawRig(R, pl);
  if (pl.pend) drawPendulum(R, pl);
  const fill = new Path2D(), edge = new Path2D(), facet = new Path2D();
  const lfill = new Path2D(), ledge = new Path2D(), veins = new Path2D(), lthin = new Path2D();
  const bedge = new Path2D(), cfill = new Path2D(), cedge = new Path2D(), spots = new Path2D();
  const ancient = T.flora === 'prehistoric', needles = new Path2D(), cones = new Path2D();
  for (const ch of pl.chains) {
    if (ch.flag) continue;          // a masthead's flag is drawn by drawRig
    const { L, R: Rr } = chainOutline(pl, ch);
    // a palm frond: a rachis with long leaflets hanging from both sides
    if (ch.palm) { palmFrondPath(pl, ch, lfill, ledge, veins, lthin); continue; }
    if (ancient && (ch.kind === 'leaf' || ch.kind === 'blade')) {
      // the age of ferns: a leaf is a frond, a blade is a horsetail
      if (ch.kind === 'leaf') frondPath(pl, ch, lfill, ledge, veins);
      else horsetailPath(pl, ch, L, Rr, fill, bedge, needles, cones);
      continue;
    }
    if (ch.kind === 'cap') {
      // a bounce cap: a glowing dome, spotted
      cfill.moveTo(L[0][0], L[0][1]);
      for (let i = 1; i < L.length; i++) cfill.lineTo(L[i][0], L[i][1]);
      for (let i = Rr.length - 1; i >= 0; i--) cfill.lineTo(Rr[i][0], Rr[i][1]);
      cfill.closePath();
      const up = ch.nodes.length > 1 && pl.nodes[ch.nodes[1]].x < pl.nodes[ch.nodes[0]].x ? Rr : L;
      cedge.moveTo(up[0][0], up[0][1]); for (const q of up) cedge.lineTo(q[0], q[1]);
      for (let i = 1; i < up.length - 1; i += 2) { const q = up[i]; spots.moveTo(q[0] + 2.4, q[1] + 3); spots.arc(q[0], q[1] + 3, 2.4, 0, PI * 2); }
      continue;
    }
    const isLeaf = ch.kind === 'leaf' || ch.kind === 'pad';
    const f = isLeaf ? lfill : fill;
    f.moveTo(L[0][0], L[0][1]);
    for (let i = 1; i < L.length; i++) f.lineTo(L[i][0], L[i][1]);
    for (let i = Rr.length - 1; i >= 0; i--) f.lineTo(Rr[i][0], Rr[i][1]);
    f.closePath();
    const e = isLeaf ? ledge : ch.kind === 'blade' ? bedge : edge;
    e.moveTo(L[0][0], L[0][1]); for (let i = 1; i < L.length; i++) e.lineTo(L[i][0], L[i][1]);
    e.lineTo(Rr[Rr.length - 1][0], Rr[Rr.length - 1][1]);
    for (let i = Rr.length - 2; i >= 0; i--) e.lineTo(Rr[i][0], Rr[i][1]);
    const P = pl.nodes, N = ch.nodes;
    if (isLeaf) {
      // midrib and low-poly veins: triangles from the rib out to alternate edges
      veins.moveTo(P[N[0]].x, P[N[0]].y);
      for (let i = 1; i < N.length; i++) veins.lineTo(P[N[i]].x, P[N[i]].y);
      for (let i = 1; i < N.length - 1; i++) {
        const p = P[N[i]], q = i % 2 ? L[i + 1] : Rr[i + 1];
        veins.moveTo(p.x, p.y); veins.lineTo(q[0], q[1]);
        const q2 = i % 2 ? Rr[i + 1] : L[i + 1];
        veins.moveTo(p.x, p.y); veins.lineTo(q2[0], q2[1]);
      }
    } else if (pl.palm) {
      // a palm trunk: rings where the old fronds fell, a chevron between each
      for (let i = 1; i < N.length; i++) {
        facet.moveTo(L[i][0], L[i][1]); facet.lineTo(Rr[i][0], Rr[i][1]);
        const mx = (P[N[i - 1]].x + P[N[i]].x) / 2, my = (P[N[i - 1]].y + P[N[i]].y) / 2;
        facet.moveTo((L[i - 1][0] + L[i][0]) / 2, (L[i - 1][1] + L[i][1]) / 2); facet.lineTo(mx, my); facet.lineTo((Rr[i - 1][0] + Rr[i][0]) / 2, (Rr[i - 1][1] + Rr[i][1]) / 2);
      }
    } else if (ch.kind !== 'vine') {
      for (let i = 1; i < N.length - 1; i++) {
        const a = i % 2 ? L[i] : Rr[i], b = i % 2 ? Rr[i + 1] : L[i + 1];
        facet.moveTo(a[0], a[1]); facet.lineTo(b[0], b[1]);
        // scale-tree bark: both diagonals, a lattice of diamonds up the trunk
        if (ancient) { const c = i % 2 ? Rr[i] : L[i], d = i % 2 ? L[i + 1] : Rr[i + 1]; facet.moveTo(c[0], c[1]); facet.lineTo(d[0], d[1]); }
      }
    }
  }
  const pad = pl.kind === 'pad';
  ctx.fillStyle = T.stemFill; ctx.fill(fill);
  ctx.strokeStyle = T.facet; ctx.lineWidth = 0.8; ctx.stroke(facet);
  glow(ctx, edge, pl.kind === 'vine' || pl.kind === 'bough' ? T.vineEdge : T.stemEdge, T.stemCore, 1.3, 0.85 * dim);
  glow(ctx, bedge, T.bladeEdge, T.bladeCore, 1.2, 0.9);
  ctx.fillStyle = pad ? T.padFill : T.leafFill; ctx.globalAlpha = 0.94; ctx.fill(lfill); ctx.globalAlpha = 1;
  ctx.strokeStyle = T.vein; ctx.lineWidth = 0.9; ctx.stroke(veins);
  // a palm's fronds are green wherever its level's leaves are canvas
  const lEdge = pl.palm && T.palmEdge ? T.palmEdge : pad ? T.padEdge : T.leafEdge, lCore = pl.palm && T.palmCore ? T.palmCore : pad ? T.padCore : T.leafCore;
  glow(ctx, ledge, lEdge, lCore, ancient ? 0.8 : pad ? 1.7 : 1.25, 0.9 * (ancient ? dim * 0.6 + 0.4 : 1));
  if (pl.palm) {
    // a palm's leaflets, hundreds of them: one thin bright line each, not the four wide
    // strokes of a glow (those cost a frame's worth of drawing on a beach of palms)
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = lEdge;
    ctx.globalAlpha = 0.8; ctx.lineWidth = 1.5; ctx.stroke(lthin);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  if (ancient) {
    glow(ctx, needles, T.bladeEdge, T.bladeCore, 0.55, 0.75 * dim);
    ctx.fillStyle = '#1a1206'; ctx.fill(cones);
    glow(ctx, cones, '#d8b04a', '#fff0b0', 0.8, 0.9 * dim);
  }
  if (pl.kind === 'cap') {
    ctx.fillStyle = T.capFill || '#2a0a24'; ctx.fill(cfill);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = T.capSpot || 'rgba(255,214,140,0.55)'; ctx.fill(spots);
    ctx.globalCompositeOperation = 'source-over';
    glow(ctx, cedge, T.capEdge || '#ff9a4a', T.capCore || '#ffe8c8', 1.4, 1);
  }
  if (pl.cattail) {
    // the seed head: a dark velvet sausage near the top of the reed
    const N = pl.chains[0].nodes, P = pl.nodes;
    const a = P[N[N.length - 3]], b = P[N[N.length - 2]];
    const dx = b.x - a.x, dy = b.y - a.y, l = hypot(dx, dy) || 1, nx = -dy / l * 6, ny = dx / l * 6;
    const head = new Path2D();
    head.moveTo(a.x + nx, a.y + ny); head.lineTo(b.x + nx * 0.8, b.y + ny * 0.8); head.lineTo(b.x - nx * 0.8, b.y - ny * 0.8); head.lineTo(a.x - nx, a.y - ny); head.closePath();
    ctx.fillStyle = T.cattail; ctx.fill(head);
    glow(ctx, head, T.cattailEdge, '#ffe0c0', 0.9, 0.7);
  }
  // a lily pad, seen a little from above: a flattened disc round its surface (which stays
  // the line you stand on), a bright rim, veins out from the middle; below the waterline the
  // water draws over it
  if (pad && pl.chains.length >= 2) {
    const A = pl.nodes[pl.chains[1].nodes[pl.chains[1].nodes.length - 1]], B = pl.nodes[pl.chains[0].nodes[pl.chains[0].nodes.length - 1]];
    const cx = (A.x + B.x) / 2, cy = (A.y + B.y) / 2, rx = hypot(B.x - A.x, B.y - A.y) / 2 + 6, ry = min(14, rx * 0.12), rot = atan2(B.y - A.y, B.x - A.x);
    const disc = new Path2D(), dy = -ry * 0.35; disc.ellipse(cx, cy + dy, rx, ry, rot, 0, PI * 2);
    ctx.fillStyle = T.padFill; ctx.fill(disc);
    ctx.strokeStyle = 'rgba(200,255,215,0.28)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (const f of [-0.6, -0.25, 0.25, 0.6]) { ctx.moveTo(cx, cy + dy + ry * 0.3); ctx.lineTo(cx + Math.cos(rot) * rx * f * 0.9, cy + dy + Math.sin(rot) * rx * f - ry * 0.45); }
    ctx.stroke();
    glow(ctx, disc, T.padEdge, T.padCore, 1.2, 0.85);
  }
  // lit by the mantis, where it is near (atmos.js: the lantern)
  const lit = R.lit;
  if (lit && dim === 1 && pl.box && lit.x > pl.box.x0 - lit.r && lit.x < pl.box.x1 + lit.r && lit.y > pl.box.y0 - lit.r && lit.y < pl.box.y1 + lit.r) {
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = lit.style; ctx.lineWidth = 2.2;
    ctx.stroke(edge); ctx.stroke(ledge); ctx.stroke(bedge); if (pl.kind === 'cap') ctx.stroke(cedge);
    ctx.lineWidth = 1; ctx.stroke(veins);
    ctx.globalCompositeOperation = 'source-over';
  }
  for (const fl of pl.flowers) drawFlower(R, pl, fl);
  if (pl.nest) drawNest(R, pl);
}

// A palm frond along a leaf chain: the rachis you walk on, and long narrow leaflets from
// both sides of it that hang, swept toward the tip and pulled down, longest mid-frond.
function palmFrondPath(pl, ch, fill, edge, rib, thin) {
  const P = pl.nodes, N = ch.nodes;
  rib.moveTo(P[N[0]].x, P[N[0]].y);
  for (let i = 1; i < N.length; i++) rib.lineTo(P[N[i]].x, P[N[i]].y);
  edge.addPath(rib);
  const n = N.length - 1;
  for (let i = 0; i < n; i++) {
    const a = P[N[i]], b = P[N[i + 1]];
    let tx = b.x - a.x, ty = b.y - a.y; const l = hypot(tx, ty) || 1; tx /= l; ty /= l;
    // two leaflets a side a segment (three was a third more drawing for little more frond)
    for (const u of [0.3, 0.8]) {
      const along = (i + u) / n, px = a.x + (b.x - a.x) * u, py = a.y + (b.y - a.y) * u;
      const len = 12 + 48 * Math.sin(Math.PI * Math.min(1, along * 1.1));
      for (const s of [1, -1]) {
        // out from the rib, toward the tip, and drooping under their own weight
        let vx = -ty * s * 0.75 + tx * 0.55, vy = tx * s * 0.75 + ty * 0.55 + 0.85;
        const vl = hypot(vx, vy) || 1; vx /= vl; vy /= vl;
        const ex = px + vx * len, ey = py + vy * len, w = 3;
        fill.moveTo(px - tx * w, py - ty * w);
        fill.quadraticCurveTo(px + vx * len * 0.5 - ty * s * w, py + vy * len * 0.5 + tx * s * w, ex, ey);
        fill.quadraticCurveTo(px + vx * len * 0.5 + tx * w, py + vy * len * 0.5 + ty * w, px + tx * w, py + ty * w);
        fill.closePath();
        thin.moveTo(px, py); thin.quadraticCurveTo(px + vx * len * 0.5, py + vy * len * 0.5 + 2, ex, ey);
      }
    }
  }
}

// A fern frond along a leaf chain: the rachis, and leaflets down both sides of it, swept
// toward the tip, longest where the leaf is widest. The leaf you walk on is the rachis.
function frondPath(pl, ch, fill, edge, rib) {
  const P = pl.nodes, N = ch.nodes;
  rib.moveTo(P[N[0]].x, P[N[0]].y);
  for (let i = 1; i < N.length; i++) rib.lineTo(P[N[i]].x, P[N[i]].y);
  edge.addPath(rib);
  for (let i = 0; i < N.length - 1; i++) {
    const a = P[N[i]], b = P[N[i + 1]];
    let tx = b.x - a.x, ty = b.y - a.y; const l = hypot(tx, ty) || 1; tx /= l; ty /= l;
    const nx = -ty, ny = tx;
    for (const u of [0.25, 0.75]) {
      const px = a.x + (b.x - a.x) * u, py = a.y + (b.y - a.y) * u;
      const w = a.r + (b.r - a.r) * u;
      const len = 4 + w * 1.9, half = 3;
      for (const s of [1, -1]) {
        const ox = nx * s, oy = ny * s;
        const tipX = px + ox * len + tx * len * 0.55, tipY = py + oy * len + ty * len * 0.55;
        fill.moveTo(px - tx * half, py - ty * half);
        fill.lineTo(px + ox * len * 0.5 - tx * 1.5 + tx * len * 0.15, py + oy * len * 0.5 - ty * 1.5 + ty * len * 0.15);
        fill.lineTo(tipX, tipY);
        fill.lineTo(px + ox * len * 0.45 + tx * (len * 0.3 + 2.5), py + oy * len * 0.45 + ty * (len * 0.3 + 2.5));
        fill.lineTo(px + tx * half, py + ty * half);
        fill.closePath();
        edge.moveTo(px - tx * half, py - ty * half);
        edge.lineTo(px + ox * len * 0.5 - tx * 1.5 + tx * len * 0.15, py + oy * len * 0.5 - ty * 1.5 + ty * len * 0.15);
        edge.lineTo(tipX, tipY);
        edge.lineTo(px + ox * len * 0.45 + tx * (len * 0.3 + 2.5), py + oy * len * 0.45 + ty * (len * 0.3 + 2.5));
        edge.lineTo(px + tx * half, py + ty * half);
      }
    }
  }
}

// A horsetail along a blade chain: a jointed stalk, a whorl of needles at every joint,
// and a cone at the top.
function horsetailPath(pl, ch, L, Rr, fill, edge, needles, cones) {
  const P = pl.nodes, N = ch.nodes;
  fill.moveTo(L[0][0], L[0][1]);
  for (let i = 1; i < L.length; i++) fill.lineTo(L[i][0], L[i][1]);
  for (let i = Rr.length - 1; i >= 0; i--) fill.lineTo(Rr[i][0], Rr[i][1]);
  fill.closePath();
  edge.moveTo(L[0][0], L[0][1]); for (let i = 1; i < L.length; i++) edge.lineTo(L[i][0], L[i][1]);
  edge.moveTo(Rr[0][0], Rr[0][1]); for (let i = 1; i < Rr.length; i++) edge.lineTo(Rr[i][0], Rr[i][1]);
  for (let i = 1; i < N.length - 1; i++) {
    const p = P[N[i]], q = P[N[i + 1]];
    let tx = q.x - p.x, ty = q.y - p.y; const l = hypot(tx, ty) || 1; tx /= l; ty /= l;
    const nx = -ty, ny = tx, u = i / (N.length - 1);
    edge.moveTo(L[i][0], L[i][1]); edge.lineTo(Rr[i][0], Rr[i][1]);   // the joint
    const len = 15 * (1 - u * 0.65);
    for (const s of [1, -1]) for (const [k, sweep] of [[1, 0.75], [0.7, 0.45]]) {
      const vx = nx * s * Math.cos(sweep) + tx * Math.sin(sweep), vy = ny * s * Math.cos(sweep) + ty * Math.sin(sweep);
      needles.moveTo(p.x, p.y); needles.lineTo(p.x + vx * len * k + tx * 3, p.y + vy * len * k + ty * 3);
    }
  }
  const tip = P[N[N.length - 1]], pre = P[N[N.length - 2]];
  let tx = tip.x - pre.x, ty = tip.y - pre.y; const l = hypot(tx, ty) || 1; tx /= l; ty /= l;
  cones.moveTo(tip.x - ty * 3.2, tip.y + tx * 3.2);
  cones.quadraticCurveTo(tip.x + tx * 8 - ty * 4, tip.y + ty * 8 + tx * 4, tip.x + tx * 14, tip.y + ty * 14);
  cones.quadraticCurveTo(tip.x + tx * 8 + ty * 4, tip.y + ty * 8 - tx * 4, tip.x + ty * 3.2, tip.y - tx * 3.2);
  cones.closePath();
}

function drawFlower(R, pl, fl) {
  const { ctx } = R;
  const N = fl.chain.nodes, P = pl.nodes;
  const tip = P[N[N.length - 1]], pre = P[N[N.length - 2]];
  const a = atan2(tip.y - pre.y, tip.x - pre.x);
  const big = fl.goal ? 1.9 : fl.small ? 0.55 : 1;
  const pulse = fl.goal ? 1 + 0.06 * sin(R.t * 3) : 1;
  const hue = fl.hue;
  const petals = new Path2D(), inner = new Path2D();
  const n = 6;
  for (let i = 0; i < n; i++) {
    const pa = a + (i - (n - 1) / 2) * 0.42;
    const len = (28 + (i % 2) * 6) * big * pulse, w = 9 * big;
    const bx = tip.x, by = tip.y;
    const ex = bx + cos(pa) * len, ey = by + sin(pa) * len;
    const mx = bx + cos(pa) * len * 0.55, my = by + sin(pa) * len * 0.55;
    const nx = -sin(pa) * w, ny = cos(pa) * w;
    petals.moveTo(bx, by); petals.lineTo(mx + nx, my + ny); petals.lineTo(ex, ey); petals.lineTo(mx - nx, my - ny); petals.closePath();
    inner.moveTo(bx, by); inner.lineTo(ex, ey);
  }
  ctx.fillStyle = `hsla(${hue},80%,14%,0.95)`; ctx.fill(petals);
  ctx.strokeStyle = `hsla(${hue},100%,70%,0.3)`; ctx.lineWidth = 0.8; ctx.stroke(inner);
  glow(ctx, petals, `hsl(${hue},100%,62%)`, `hsl(${hue},100%,90%)`, 1.3, 1);
  if (fl.goal) {
    ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, 140);
    gr.addColorStop(0, `hsla(${hue},100%,70%,0.35)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(tip.x, tip.y, 140, 0, PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.fillStyle = '#ffe680'; ctx.beginPath(); ctx.arc(tip.x, tip.y, 4 * big, 0, PI * 2); ctx.fill();
}

function drawGround(R, ground, v, inner = false) {
  const { ctx } = R;
  const fill = new Path2D(), edge = new Path2D(), tuft = new Path2D();
  const islands = [], logs = [];
  for (const ch of ground.chains) {
    const pts = ch.poly;
    // what is inside a hollow (a temple's tunnels) is drawn after the hollow, in its own pass
    if (!!pts.inside !== inner) continue;
    if (pts.cloud) continue;      // a cloud you can stand on: drawn as one (drawCloudKingdom)
    if (pts[pts.length - 1][0] < v.x0 || pts[0][0] > v.x1) continue;
    if (pts.log) {
      // a bank that goes on up a fallen log: the earth to the bank's own edge, the log over it
      const L = pts.log, earth = [...pts.slice(0, L.from + 1), ...L.bank];
      fill.moveTo(earth[0][0], earth[0][1]);
      for (const [x, y] of earth) fill.lineTo(x, y);
      fill.lineTo(earth[earth.length - 1][0], 900); fill.lineTo(earth[0][0], 900); fill.closePath();
      edge.moveTo(earth[0][0], earth[0][1]); for (const [x, y] of earth.slice(0, L.from + 1)) edge.lineTo(x, y);
      logs.push(pts.slice(L.from));
      continue;
    }
    fill.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts) fill.lineTo(x, y);
    if (pts.under) {
      // a floating island: the rock tapers to a ragged point underneath
      const xa = pts[0][0], xb = pts[pts.length - 1][0], ya = pts[0][1], yb = pts[pts.length - 1][1], d = pts.under;
      const under = [];
      for (let k = 1; k < 10; k++) {
        const u = k / 10, x = xb + (xa - xb) * u;
        const depth = d * sin(PI * u) ** 0.7 * (0.85 + 0.15 * sin(k * 2.7 + xa));
        under.push([x + sin(k * 5.1 + xa) * 6, ya + (yb - ya) * (1 - u) + depth]);
      }
      // (worked stone: a square-cut block, not a ragged rock)
      if (pts.block) { under.length = 0; under.push([xb, yb + d], [xa, ya + d]); }
      for (const [x, y] of under) fill.lineTo(x, y);
      fill.closePath();
      islands.push({ under, pts });
    } else { fill.lineTo(pts[pts.length - 1][0], 900); fill.lineTo(pts[0][0], 900); fill.closePath(); }
    // the edge, but not a wall up the world's far end where it stands in open air (the
    // bounds stop you there; it was drawn as a lone bright line up the sky beside the goal)
    let nEdge = pts.length;
    const xEnd = R.bounds ? R.bounds.x1 : Infinity;
    while (nEdge > 1 && abs(pts[nEdge - 1][0] - xEnd) < 4 && abs(pts[nEdge - 2][0] - xEnd) < 4 && pts[nEdge - 1][1] < pts[nEdge - 2][1]) nEdge--;
    edge.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < nEdge; i++) edge.lineTo(pts[i][0], pts[i][1]);
    // tufts of short grass along the top, fixed per position (not on paving or crates)
    for (let i = 0; i < pts.length - 1 && !pts.paved; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const L = hypot(bx - ax, by - ay);
      if (abs(by - ay) > L * 0.7) continue;
      for (let s = 10; s < L - 10; s += 23) {
        const h = (s * 7919 + ax) % 17;
        const x = ax + (bx - ax) * s / L, y = ay + (by - ay) * s / L;
        if (x < v.x0 || x > v.x1) continue;
        const sw = sin(R.t * 1.4 + x * 0.02) * 2;
        tuft.moveTo(x, y); tuft.lineTo(x - 3 + sw, y - 8 - h * 0.6);
        tuft.moveTo(x + 2, y); tuft.lineTo(x + 6 + sw, y - 6 - h * 0.4);
      }
    }
  }
  ctx.fillStyle = R.T.groundFill; ctx.fill(fill);
  if (!inner) R.stone = fill;   // what is carved is carved in this (drawGlyphs is clipped to it)
  // the earth under the line: light from the surface sinking into it, and the lie of its
  // layers, following the ground above (it was one flat dark slab, a third of the screen)
  if (!R.lean && !inner) {
  ctx.save(); ctx.clip(fill);
  // (round caps on this wide band left a pale disc past every end of the ground, and round
  // joins a pale lobe in every inner corner of a stair: square, to follow the outline)
  ctx.strokeStyle = R.T.groundEdge; ctx.lineJoin = 'miter'; ctx.miterLimit = 2;
  ctx.lineCap = 'butt';
  ctx.globalAlpha = R.T.ground ? 0.045 : 0.1; ctx.lineWidth = 84; ctx.stroke(edge);
  ctx.lineWidth = 1.3;
  // (where a world says what its ground is made of, that instead: strata.js)
  const made = R.T.ground, bodies = made ? ground.chains.filter(ch => ch.poly && !ch.poly.inside && !ch.poly.cloud && !ch.slick && ch.poly[ch.poly.length - 1][0] > v.x0 && ch.poly[0][0] < v.x1).map(ch => ch.poly.log ? { poly: ch.poly.slice(0, ch.poly.log.from + 1) } : ch) : null;   // (a log leans on its ground: it is not made of it)
  if (!made) for (const [d, a, dash] of [[30, 0.2, [46, 18]], [68, 0.14, [90, 34]], [122, 0.09, [30, 50]], [190, 0.06, [140, 60]]]) {
    ctx.globalAlpha = a; ctx.setLineDash(dash); ctx.lineDashOffset = d * 3;
    ctx.translate(0, d); ctx.stroke(edge); ctx.translate(0, -d);
  }
  ctx.setLineDash([]); ctx.globalAlpha = 1; ctx.miterLimit = 10;
  if (made) drawStrata(R, bodies, v);
  ctx.restore(); }
  // the fallen logs: bark, its grain, the cut end
  for (const lg of logs) {
    const [ax, ay] = lg[0], [bx, by] = lg[lg.length - 1], len = hypot(bx - ax, by - ay), r = 17;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(atan2(by - ay, bx - ax));
    const body = new Path2D(); body.rect(-20, 0, len + 20, r * 2);
    ctx.fillStyle = '#2a1c12'; ctx.fill(body);
    glow(ctx, body, '#b07a48', '#ffe0b8', 0.9, 0.75);
    ctx.strokeStyle = 'rgba(176,122,72,0.45)'; ctx.lineWidth = 1.2;
    for (const f of [0.3, 0.55, 0.8]) { ctx.beginPath(); ctx.moveTo(-10, r * 2 * f); for (let s = 0; s < len; s += 40) ctx.lineTo(s, r * 2 * f + Math.sin(s * 0.11 + f * 7) * 2); ctx.stroke(); }
    const end = new Path2D(); end.ellipse(len, r, 7, r, 0, 0, PI * 2);
    ctx.fillStyle = '#6a4a2a'; ctx.fill(end); glow(ctx, end, '#e0a868', '#fff0d8', 0.8, 0.8);
    ctx.restore();
  }
  if (islands.length) {
    // the underside of each island: a dim edge, and roots hanging from it
    const ue = new Path2D(), roots = new Path2D();
    for (const { under, pts } of islands) {
      ue.moveTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
      for (const [x, y] of under) ue.lineTo(x, y);
      ue.lineTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < under.length - 1; k += 2) {
        const [x, y] = under[k], len = 20 + (k * 37) % 30, sw = sin(R.t * 0.8 + x * 0.05) * 4;
        roots.moveTo(x, y); roots.quadraticCurveTo(x + sw, y + len * 0.6, x + sw * 1.6, y + len);
      }
    }
    ctx.strokeStyle = R.T.islandEdge || 'rgba(120,110,255,0.35)'; ctx.lineWidth = 1.2; ctx.stroke(ue);
    ctx.strokeStyle = R.T.tuft; ctx.lineWidth = 1; ctx.stroke(roots);
  }
  ctx.strokeStyle = R.T.tuft; ctx.lineWidth = 1; ctx.stroke(tuft);
  // where the mantis has walked, small flowers have come up (main.js: worldAnswers)
  const blooms = R.blooms;
  if (blooms && blooms.length && !inner) {
    const cols = (R.own && R.own.bloom) || BLOOM[R.T.layers] || BLOOM.meadow, stems = new Path2D(), heads = [new Path2D(), new Path2D(), new Path2D()];
    for (const b of blooms) {
      if (b.x < v.x0 || b.x > v.x1) continue;
      const g = min(1, (R.t - b.t) / 0.8), e = g * g * (3 - 2 * g), h = (7 + 9 * b.s) * e, sw = sin(R.t * 1.4 + b.p) * 1.6 * e;
      stems.moveTo(b.x, b.y); stems.quadraticCurveTo(b.x, b.y - h * 0.6, b.x + sw, b.y - h);
      const r = 1.1 + 1.5 * b.s * e, hx = b.x + sw, hy = b.y - h;
      for (let q = 0; q < 4; q++) { const a = q * PI / 2 + b.p; heads[b.c].moveTo(hx + cos(a) * r + r * 0.8, hy + sin(a) * r); heads[b.c].arc(hx + cos(a) * r, hy + sin(a) * r, r * 0.8, 0, PI * 2); }
    }
    ctx.strokeStyle = R.T.tuft; ctx.lineWidth = 1; ctx.stroke(stems);
    ctx.globalCompositeOperation = 'lighter';
    for (let c = 0; c < 3; c++) { ctx.fillStyle = cols[c]; ctx.globalAlpha = 0.85; ctx.fill(heads[c]); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  glow(ctx, edge, R.T.groundEdge, R.T.groundCore, 1.5, 0.8);
  if (R.lit) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = R.lit.style; ctx.lineWidth = 2.4; ctx.stroke(edge); ctx.lineWidth = 1.2; ctx.stroke(tuft); ctx.globalCompositeOperation = 'source-over'; }
}

function drawWater(R, G, v) {
  const { ctx } = R;
  for (const w of G.world.water) {
    if (w.x1 < v.x0 || w.x0 > v.x1) continue;
    const x0 = max(w.x0, v.x0), x1 = min(w.x1, v.x1);
    if (drawLiquid(R, G, w, x0, x1)) continue;
    const T = R.T;
    // (`bed`: the ground it lies in, where that is a shape to be seen under it, not a pit's walls)
    if (w.bed) { const b = new Path2D(); b.moveTo(w.bed[0][0], w.y - 40); for (const [x, y] of w.bed) b.lineTo(x, y); b.lineTo(w.bed[w.bed.length - 1][0], w.y - 40); b.closePath(); ctx.save(); ctx.clip(b); }
    ctx.fillStyle = T.water;
    const surf = new Path2D();
    surf.moveTo(x0, w.y);
    for (let x = x0; x <= x1; x += 12) surf.lineTo(x, w.y + sin(x * 0.03 + R.t * 2) * 1.4 + sin(x * 0.011 - R.t) * 1.2);
    const body = new Path2D(surf); body.lineTo(x1, 900); body.lineTo(x0, 900); body.closePath();
    ctx.fill(body);
    // reflection glints
    ctx.globalCompositeOperation = 'lighter';
    for (let x = floor(x0 / 40) * 40; x < x1; x += 40) {
      const a = 0.08 + 0.06 * sin(x * 0.7 + R.t * 1.7);
      ctx.fillStyle = `rgba(${T.glint},${a})`;
      ctx.fillRect(x + sin(R.t + x) * 8, w.y + 10 + (x % 3) * 9, 14, 1.2);
    }
    if ((T.body === 'sun' || T.body === 'moon') && R.bodyX !== undefined) {
      // the sun's road (or the moon's): broken bands of light on the water beneath it
      const sxw = R.cam.x + (R.bodyX - R.canvas.width / 2) / R.z;
      for (let k = 0; k < 14; k++) {
        const yy = w.y + 6 + k * 9, ww = 60 + k * 14 + 20 * sin(R.t * 1.3 + k);
        const xx = sxw + sin(R.t * 0.9 + k * 1.7) * 8;
        if (xx + ww < x0 || xx - ww > x1) continue;
        ctx.fillStyle = `rgba(${R.bodyCol || '255,170,110'},${(T.body === 'moon' ? 0.6 : 1) * (0.16 - k * 0.009)})`;
        ctx.fillRect(max(x0, xx - ww / 2), yy, min(ww, x1 - xx + ww / 2), 2);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    glow(ctx, surf, T.waterEdge, T.waterCore, 1.2, 0.8);
    if (w.bed) ctx.restore();
  }
}

function drawCheckpoints(R, G, v) {
  const { ctx } = R;
  for (const cp of G.world.checkpoints) {
    if (cp.x < v.x0 || cp.x > v.x1) continue;
    const on = cp === G.world.checkpoint || cp.reached;
    const p = new Path2D();
    const y = cp.y - 4, s = 7 + (on ? 1.5 * sin(R.t * 4) : 0);
    p.moveTo(cp.x, y - s * 2.2); p.lineTo(cp.x + s, y - s); p.lineTo(cp.x, y); p.lineTo(cp.x - s, y - s); p.closePath();
    ctx.fillStyle = on ? 'rgba(80,255,180,0.25)' : 'rgba(40,80,70,0.4)'; ctx.fill(p);
    glow(ctx, p, on ? '#5dffb8' : '#2a6a5a', on ? '#e0fff0' : '#5a9a8a', 1, on ? 1 : 0.5);
  }
}

/* The hints. Placed in the world (each stands where its lesson is) but drawn on the screen,
   over everything the world draws, on a soft dark band, never smaller than a size you can
   read whatever the zoom. The rules, so they never pile up:
   - at most two at once: the nearest (one already showing is kept against a slightly nearer
     newcomer, so they do not swap back and forth); the rest fade;
   - one whose place is behind you fades: well past it to the right, or its place gone off
     the bottom of the screen as you climbed;
   - each is kept inside the screen, out of the HUD's places, off the mantis (a box round her,
     her height and where she is going) and off the other hint: of the places it could stand
     it takes the one nearest where it stood last and where it belongs, and eases there, so it
     does not jump about; if there is nowhere clear it fades rather than cover anything;
   - one whose title is already being said (the banner, a word over the world, the callout)
     waits until it has gone, so nothing shows twice.
   Returns the hints' boxes on the screen, for the words off the world to keep clear of. */
const HINT = new WeakMap();
const HMONO = 'ui-monospace, Menlo, Consolas, monospace';
const clampN = (x, a, b) => x < a ? a : x > b ? b : x;
const HINT_MAX = 2;
const hit = (a, b, g = 0) => a[0] < b[2] + g && a[2] > b[0] - g && a[1] < b[3] + g && a[3] > b[1] - g;
// the mantis on the screen (CSS px): her box, and that box grown toward where she is going
function mantisBox(R, m, w, h, zc) {
  const mx = (m.pos.x - R.cam.x) * zc + w / 2, my = (m.pos.y - R.cam.y) * zc + h / 2;
  const box = [mx - 72 * zc - 10, my - 52 * zc - 10, mx + 72 * zc + 10, my + 28 * zc + 8];
  const vx = clampN(m.vel.x * zc * 0.22, -160, 160), vy = clampN(m.vel.y * zc * 0.22, -120, 120);
  const ahead = [min(box[0], box[0] + vx), min(box[1], box[1] + vy), max(box[2], box[2] + vx), max(box[3], box[3] + vy)];
  return m.state === 'dead' ? null : { box, ahead };
}
function drawHints(R, G, rects, said) {
  const { ctx } = R, placed = [], shown = [];
  if (G.paused || !G.world.hints) return placed;
  const d = R.dpr, w = R.canvas.width / d, h = R.canvas.height / d, zc = R.z / d;
  const m = G.mantis, gl = G.glyphs, small = w < 600 || h < 450;
  // the time since the hints were last laid out (they ease by it; nothing moves while paused)
  let HS = R.hintState;
  if (!HS || HS.world !== G.world) HS = R.hintState = { world: G.world, t: G.time };
  const dt = clampN(G.time - HS.t, 0, 0.1); HS.t = G.time;
  const M = small ? 10 : 16;                                    // the margin to the screen's edge
  const ts = clampN(17 * zc, small ? 15 : 16, max(24, h * 0.034)), ls = clampN(12 * zc, small ? 12 : 13, max(16, h * 0.023));
  const maxW = min(w - 2 * M - 24, 780);
  const mb = mantisBox(R, m, w, h, zc);
  const fade = (st, to, up = 5, down = 4) => { st.a += clampN(to - st.a, -dt * down, dt * up); };
  // which: near enough, not behind you, not being said; the nearest two
  const cands = [], all = [];
  for (const hn of G.world.hints) {
    let st = HINT.get(hn);
    if (!st) HINT.set(hn, st = { a: 0, mute: 0, on: false, passed: false });
    all.push([hn, st]);
    const dist = hypot(hn.x - m.pos.x, (hn.y - m.pos.y) * 0.5);
    // fully shown within ~340 units, gone by 560; kept off the title screen
    st.near = max(0, min(1, (560 - dist) / 220)) * (G.started ? 1 - (G.titleA || 0) : 0);
    st.mute += ((said.has(hn.title) ? 1 : 0) - st.mute) * min(1, dt * 12);
    // behind you: well past it, or its place sunk off the bottom of the screen
    const below = ((hn.y - R.cam.y) * zc + h / 2 - h) / h;
    if (m.pos.x > hn.x + 360 || below > 0.3) st.passed = true;
    else if (m.pos.x < hn.x + 220 && below < 0.15) st.passed = false;
    st.key = dist * (st.on ? 0.8 : 1);
    if (st.near > 0.01 && !st.passed && st.mute < 0.5) cands.push([hn, st]);
  }
  cands.sort((p, q) => p[1].key - q[1].key);
  const chosen = new Set(cands.slice(0, HINT_MAX).map(c => c[0]));
  for (const [hn, st] of all) {
    st.on = chosen.has(hn);
    if (!st.on) { fade(st, 0, 5, 7); if (st.a > 0.01 && st.box) drawHint(R, hn, st, st.box, ts, ls, maxW, gl); continue; }
  }
  // where: in order, the nearest first
  for (const [hn, st] of cands.slice(0, HINT_MAX)) {
    ctx.font = `700 ${ts}px ${HMONO}`;
    const tw = ctx.measureText(hn.title).width;
    const lay = keyLayout(ctx, hn.line || '', gl, ls, maxW);
    const gap = ts * 1.25, bw = max(tw, lay.w), half = bw / 2;
    const bh = ts / 2 + gap + (lay.lines.length - 1) * lay.lh + ls * 0.8 + ts / 2;
    st.lay = lay; st.gap = gap;
    // its place in the world, on the screen, kept inside it
    const rax = (hn.x - R.cam.x) * zc + w / 2, ray = (hn.y - R.cam.y) * zc + h / 2 - ts / 2;
    const ax = bw > w - 2 * M ? w / 2 : clampN(rax, M + half, w - M - half), ay = ray;
    // where it stood and where it was going, carried along with its place as the view moves
    const was = st.a > 0.02 && st.sx !== undefined;
    if (was) { const mx = rax - st.rax, my = ray - st.ray; st.sx += mx; st.sy += my; st.ttx += mx; st.tty += my; }
    st.rax = rax; st.ray = ray;
    // the room up and down at a given x: the HUD's places above the middle set how high it may
    // go, those below how low
    const room = cx => {
      let lo = M, hi = h - M;
      for (const r of rects) {
        if (cx + half + 8 < r[0] || cx - half - 8 > r[2]) continue;
        if (r[1] + r[3] < h) lo = max(lo, r[3] + 6); else hi = min(hi, r[1] - 6);
      }
      return [lo, hi - bh];
    };
    const obst = [...placed];
    if (mb) obst.push(mb.ahead, mb.box);
    const clear = (cx, top) => { const bx = [cx - half - 10, top - 10, cx + half + 10, top + bh + 10]; for (const o of obst) if (hit(bx, o, 2)) return false; return true; };
    // the places it could stand: where it belongs, where it stood, and just above or below
    // each thing in its way; then beside the mantis. It takes the clear one nearest where it
    // stood, and where it belongs
    let best = null;
    const xs = [ax];
    if (was) xs.push(clampN(st.ttx, M + half, w - M - half));
    if (mb) xs.push(clampN(mb.ahead[0] - 14 - half, M + half, w - M - half), clampN(mb.ahead[2] + 14 + half, M + half, w - M - half));
    for (const cx of xs) {
      const [lo, hi] = room(cx);
      if (hi < lo) continue;
      const tops = [ay];
      if (was) tops.push(st.tty);
      for (const o of obst) if (cx + half + 10 > o[0] && cx - half - 10 < o[2]) tops.push(o[1] - 14 - bh, o[3] + 14);
      for (const t0 of tops) {
        const top = clampN(t0, lo, hi);
        if (!clear(cx, top)) continue;
        const cost = (was ? abs(top - st.tty) + abs(cx - st.ttx) : 0) + 0.5 * (abs(top - clampN(ay, lo, hi)) + abs(cx - ax));
        if (!best || cost < best.cost) best = { cx, top, cost };
      }
    }
    if (!best) { st.on = false; fade(st, 0); if (st.a > 0.01 && st.box) drawHint(R, hn, st, st.box, ts, ls, maxW, gl); continue; }
    // eased there from where it stood (at once if it was not showing)
    // (a move that would carry it across the mantis or the other hint is not slid: it fades
    // out where it is and comes back where it is going)
    st.ttx = best.cx; st.tty = best.top;
    if (!was) { st.sx = best.cx; st.sy = best.top; st.vis = 1; st.hop = false; }
    const inWay = [...placed.filter((_, i) => i % 2)]; if (mb) inWay.push(mb.box);
    if (!st.hop && (abs(best.cx - st.sx) > 4 || abs(best.top - st.sy) > 4)) {
      const now = [st.sx - half, st.sy, st.sx + half, st.sy + bh];
      const path = [min(st.sx, best.cx) - half, min(st.sy, best.top), max(st.sx, best.cx) + half, max(st.sy, best.top) + bh];
      if (inWay.some(o => hit(path, o) && !hit(now, o))) st.hop = true;
    }
    if (st.hop) { st.vis = max(0, (st.vis ?? 1) - dt * 9); if (st.vis <= 0.02) { st.sx = best.cx; st.sy = best.top; st.hop = false; } }
    else {
      st.vis = min(1, (st.vis ?? 1) + dt * 6);
      const k = 1 - Math.exp(-dt * 9);
      st.sx += (best.cx - st.sx) * k; st.sy += (best.top - st.sy) * k;
    }
    const cx = clampN(st.sx, M + half, w - M - half), top = clampN(st.sy, M, h - M - bh);
    const box = [cx - half, top, cx + half, top + bh];
    // shown; dimmed while it is still across the mantis or the other hint
    fade(st, st.near * (1 - st.mute));
    const over = inWay.some(o => hit([box[0] - 6, box[1], box[2] + 6, box[3]], o));
    st.occ = (st.occ ?? 1) + ((over ? 0.12 : 1) - (st.occ ?? 1)) * min(1, dt * 20);
    placed.push([best.cx - half, best.top, best.cx + half, best.top + bh], box);
    st.box = box;
    drawHint(R, hn, st, box, ts, ls, maxW, gl);
    shown.push({ title: hn.title, box, a: st.a * st.occ * st.vis, ax: rax, ay: ray });
  }
  R.hintsShown = shown;   // (for the tests: what was drawn where)
  ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  return placed;
}
// one hint's band, title and line, in its box
function drawHint(R, hn, st, box, ts, ls, maxW, gl) {
  const { ctx } = R, a = st.a * (st.occ ?? 1) * (st.vis ?? 1);
  if (a <= 0.01 || !st.lay) return;
  const cx = (box[0] + box[2]) / 2, top = box[1], bw = box[2] - box[0], bh = box[3] - box[1];
  // the band: soft-edged, dark, three layers deep (a gradient along it fades its ends); dark
  // enough that what moves behind it does not show through the words
  const bwide = bw + 70;
  const band = ctx.createLinearGradient(cx - bwide / 2, 0, cx + bwide / 2, 0), e = min(0.3, 46 / bwide);
  band.addColorStop(0, 'rgba(0,9,11,0)'); band.addColorStop(e, 'rgba(0,9,11,0.4)');
  band.addColorStop(1 - e, 'rgba(0,9,11,0.4)'); band.addColorStop(1, 'rgba(0,9,11,0)');
  ctx.fillStyle = band;
  for (const pad of [22, 12, 4]) { ctx.globalAlpha = a; ctx.fillRect(cx - bwide / 2, top - pad, bwide, bh + pad * 2); }
  // the title: dark-edged, then lit
  ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `700 ${ts}px ${HMONO}`; ctx.lineJoin = 'round';
  ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,10,12,0.8)'; ctx.strokeText(hn.title, cx, top + ts / 2);
  ctx.fillStyle = '#9fffd6'; ctx.fillText(hn.title, cx, top + ts / 2);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * 0.35; ctx.fillText(hn.title, cx, top + ts / 2);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a;
  // the line: text, with {tokens} drawn as keycaps for the device in use
  KEYOUT = 'rgba(0,10,12,0.75)';
  drawKeyLine(ctx, hn.line || '', gl, cx, top + ts / 2 + st.gap, ls, a, '#8fe8c0', maxW, false, st.lay);
  KEYOUT = null;
  ctx.globalAlpha = 1;
}

// The words that rise off the world (+points, ×chain, SAVED, a secret's name, a world's own
// callouts): drawn on the screen where they happen, over the world, kept inside it, below the
// HUD's top row, off the hints, off the mantis and off each other (a later word goes above
// or below an earlier one), eased there
function drawFXText(R, G, rects, hints) {
  const { ctx } = R, d = R.dpr, w = R.canvas.width / d, h = R.canvas.height / d, zc = R.z / d;
  const mb = mantisBox(R, G.mantis, w, h, zc), placed = [];
  const dt = clampN(G.time - (R.fxT ?? G.time), 0, 0.1); R.fxT = G.time;
  ctx.globalCompositeOperation = 'lighter'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  for (const p of G.fx) {
    if (p.kind !== 'text') continue;
    const k = p.life / p.max, size = clampN(p.size * zc, min(p.size, 13), p.size * 1.5);
    ctx.font = `700 ${size.toFixed(1)}px ${HMONO}`;
    const half = ctx.measureText(p.text).width / 2;
    let x = (p.x - R.cam.x) * zc + w / 2, y = (p.y - R.cam.y) * zc + h / 2;
    x = half * 2 > w - 16 ? w / 2 : clampN(x, 8 + half, w - 8 - half);
    let lo = size + 6;
    for (const r of rects) if (r[1] + r[3] < h && x + half > r[0] && x - half < r[2]) lo = max(lo, r[3] + size + 4);
    const y0 = clampN(y, lo, h - 6);
    // off what is in the way: the nearest clear height, above or below
    const obst = [...hints, ...placed]; if (mb) obst.push(mb.box);
    const bx = yy => [x - half - 4, yy - size - 4, x + half + 4, yy + 6];
    const ok = yy => { for (const o of obst) if (hit(bx(yy), o)) return false; return true; };
    let want = y0;
    if (!ok(y0)) {
      let bestY = null;
      for (const o of obst) for (const yy of [o[1] - 10, o[3] + size + 8]) { const c = clampN(yy, lo, h - 6); if (ok(c) && (bestY === null || abs(c - y0) < abs(bestY - y0))) bestY = c; }
      want = bestY ?? y0;
    }
    p.oy = p.oy === undefined ? want - y0 : p.oy + (want - y0 - p.oy) * min(1, dt * 12);
    y = clampN(y0 + p.oy, lo, h - 6);
    placed.push(bx(y));
    ctx.globalAlpha = min(1, k * 2); ctx.fillStyle = p.col; ctx.fillText(p.text, x, y);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.textAlign = 'left';
}

// A line of help with {tokens} as keycaps. Centred on x (or starting at x when
// `left`), and wrapped at its ' · ' breaks onto further lines when wider than maxW.
// Returns how many lines it took.
// the key caps' colours: the pause screen sets its level's for as long as it draws
let KEYCAP = null;
// a dark edge round the text of a line (the hints, drawn over a bright sky): set while it draws
let KEYOUT = null;
// The line laid out: its rows (each its parts and width), its widest row, its row height
function keyLayout(ctx, line, gl, size, maxW = 1e9) {
  const font = `500 ${size}px ui-monospace, Menlo, Consolas, monospace`;
  const kfont = `700 ${size - 1}px ui-monospace, Menlo, Consolas, monospace`;
  const padX = size * 0.45;
  const measure = str => {
    const parts = str.split(/(\{\w+\})/).filter(Boolean).map(p => {
      const m = p.match(/^\{(\w+)\}$/);
      return m ? { key: gl[m[1]] || m[1] } : { text: p };
    });
    let total = 0;
    for (const p of parts) {
      ctx.font = p.key ? kfont : font;
      p.w = p.key ? ctx.measureText(p.key).width + padX * 2 : ctx.measureText(p.text).width;
      total += p.w + (p.key ? 3 : 0);
    }
    return { parts, total };
  };
  // wrap: greedily pack ' · '-separated chunks into lines that fit; a chunk wider than the
  // line on its own is broken between its words
  const pack = (pieces, sep, out) => {
    let cur = '';
    for (const c of pieces) {
      const tryL = cur ? cur + sep + c : c;
      if (cur && measure(tryL).total > maxW) { out.push(cur); cur = c; } else cur = tryL;
    }
    if (cur) out.push(cur);
  };
  const rough = [], lines = [];
  pack(line.split(' · '), ' · ', rough);
  for (const r of rough) if (maxW < 1e9 && measure(r).total > maxW) pack(r.split(' '), ' ', lines); else lines.push(r);
  const rows = lines.map(measure);
  return { lines: rows, w: rows.reduce((a, r) => max(a, r.total), 0), lh: size * 1.9, font, kfont, padX, kh: size * 1.55 };
}
export function drawKeyLine(ctx, line, gl, x, y, size, alpha = 1, color = '#7fd8b0', maxW = 1e9, left = false, lay = null) {
  const L = lay || keyLayout(ctx, line, gl, size, maxW);
  const { font, kfont, padX, kh, lh } = L;
  const savedAlign = ctx.textAlign, savedBase = ctx.textBaseline;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  L.lines.forEach(({ parts, total }, li) => {
    let cx = left ? x : x - total / 2;
    const ly = y + li * lh;
    for (const p of parts) {
      if (p.key) {
        const r = new Path2D();
        const rx = cx + 1, ry = ly - kh / 2, rw = p.w, rr = 3;
        r.moveTo(rx + rr, ry); r.lineTo(rx + rw - rr, ry); r.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rr);
        r.lineTo(rx + rw, ry + kh - rr); r.quadraticCurveTo(rx + rw, ry + kh, rx + rw - rr, ry + kh);
        r.lineTo(rx + rr, ry + kh); r.quadraticCurveTo(rx, ry + kh, rx, ry + kh - rr);
        r.lineTo(rx, ry + rr); r.quadraticCurveTo(rx, ry, rx + rr, ry); r.closePath();
        ctx.fillStyle = KEYCAP ? KEYCAP.fill : 'rgba(20,70,52,0.85)'; ctx.fill(r);
        ctx.strokeStyle = KEYCAP ? KEYCAP.edge : 'rgba(140,255,200,0.85)'; ctx.lineWidth = 1; ctx.stroke(r);
        ctx.font = kfont; ctx.fillStyle = KEYCAP ? KEYCAP.text : '#e8fff4';
        ctx.fillText(p.key, rx + padX, ly + 0.5);
        cx += p.w + 3;
      } else {
        ctx.font = font; ctx.fillStyle = color;
        if (KEYOUT) { ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = KEYOUT; ctx.strokeText(p.text, cx, ly); }
        ctx.fillText(p.text, cx, ly);
        cx += p.w;
      }
    }
  });
  ctx.textAlign = savedAlign; ctx.textBaseline = savedBase;
  ctx.globalAlpha = alpha;
  return L.lines.length;
}

/* ================================================================ bugs */
function drawBugs(R, G, v) {
  const { ctx } = R;
  for (const b of G.world.bugs) {
    if (b.x < v.x0 || b.x > v.x1 || b.y < v.y0 || b.y > v.y1) continue;
    if (!b.alive || b.type === 'bomb') continue;
    // a world's own creature draws itself (b.draw(ctx, b, t, R), at the origin, in world units)
    if (b.draw) { ctx.save(); ctx.translate(b.x, b.y); if (b.flash > 0) ctx.globalAlpha = 1 - b.flash * 1.5; b.draw(ctx, b, b.t, R); ctx.restore(); continue; }
    const t = b.t;
    ctx.save();
    ctx.translate(b.x, b.y);
    const face = b.vx < -5 ? -1 : 1;
    if (b.flash > 0) ctx.globalAlpha = 1 - b.flash * 1.5;
    switch (b.type) {
      case 'fly': drawFly(ctx, t, face, 1, '#8aa0c8', '#ff3a3a'); break;
      case 'gnat': drawGnat(ctx, t, face); break;
      case 'moth': drawMoth(ctx, t, face); break;
      case 'aphid': drawAphid(ctx, b); break;
      case 'hornet': drawHornet(ctx, b, t, G.mantis); break;
      case 'dragonfly': drawDragonfly(ctx, b, t, face); break;
      case 'fish': drawFish(ctx, b, t); break;
      case 'shark': drawShark(ctx, b, t); break;
      case 'crab': drawCrab(ctx, b, t); break;
      case 'jelly': drawJelly(ctx, b, t); break;
      case 'ptero': drawPtero(ctx, b, t); break;
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

export function poly(pts) { const p = new Path2D(); p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); p.closePath(); return p; }
export function ell(cx, cy, rx, ry, n = 8, rot = 0) { const pts = []; for (let i = 0; i < n; i++) { const a = i / n * PI * 2; pts.push([cx + cos(a + rot) * rx, cy + sin(a + rot) * ry]); } return poly(pts); }

function wings(ctx, t, rate, len, w, col, alpha, ang = -0.9) {
  const flap = sin(t * rate);
  for (const s of [1, -0.6]) {
    const a = ang + flap * 0.6 * s;
    const p = poly([[0, 0], [cos(a - 0.25) * len * 0.6, sin(a - 0.25) * len * 0.6 - w * 0.3], [cos(a) * len, sin(a) * len], [cos(a + 0.3) * len * 0.7, sin(a + 0.3) * len * 0.7 + w * 0.2]]);
    ctx.fillStyle = `rgba(140,240,255,${alpha * 0.25})`; ctx.fill(p);
    glow(ctx, p, col, '#e8fbff', 0.7, alpha);
  }
}

function drawFly(ctx, t, face, s, edge, eye) {
  ctx.scale(face * s, s);
  const body = poly([[-11, 1], [-6, -6], [4, -6], [8, -2], [6, 5], [-4, 6]]);
  ctx.save(); ctx.translate(-1, -5); wings(ctx, t, 70, 17, 6, '#7fe8ff', 0.85); ctx.restore();
  ctx.fillStyle = '#10141c'; ctx.fill(body);
  glow(ctx, body, edge, '#dfe8ff', 0.8, 0.8);
  const e = ell(8, -2, 4.2, 4, 7);
  ctx.fillStyle = eye; ctx.fill(e); glow(ctx, e, eye, '#ffd0d0', 0.6, 1);
  ctx.strokeStyle = '#4a5878'; ctx.lineWidth = 0.8;
  ctx.beginPath(); for (const x of [-4, 0, 3]) { ctx.moveTo(x, 5); ctx.lineTo(x - 3, 11); } ctx.stroke();
}
function drawGnat(ctx, t, face) {
  ctx.scale(face, 1);
  ctx.save(); ctx.translate(0, -2); wings(ctx, t, 90, 8, 3, '#c8fff0', 0.7, -1.1); ctx.restore();
  const b = ell(0, 0, 4.2, 2.6, 6);
  ctx.fillStyle = '#0e1a16'; ctx.fill(b); glow(ctx, b, '#9fffd2', '#ffffff', 0.6, 0.9);
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(160,255,210,0.18)'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
}
function drawMoth(ctx, t, face) {
  ctx.scale(face, 1);
  const flap = sin(t * 11);
  for (const s of [1, -1]) {
    const k = 0.4 + 0.6 * abs(flap);
    const p = poly([[0, 0], [-14 * s * 0.3, -22 * k], [16, -26 * k], [20, -6 * k]]);
    ctx.fillStyle = 'rgba(70,30,30,0.55)'; ctx.fill(p);
    glow(ctx, p, '#ffb0a0', '#fff0e8', 0.8, 0.85);
    void s;
    break;
  }
  const lower = poly([[0, 0], [12, 8 + 4 * flap], [18, 4]]);
  glow(ctx, lower, '#ff6a5a', '#ffd0c0', 0.7, 0.8);
  const b = ell(2, 2, 9, 3.6, 7);
  ctx.fillStyle = '#2a1414'; ctx.fill(b); glow(ctx, b, '#ffc8b0', '#fff', 0.7, 0.8);
  const e = ell(10, 1, 2.2, 2.2, 6); ctx.fillStyle = '#ff3030'; ctx.fill(e);
}
function drawAphid(ctx, b) {
  const a = atan2(b.ny || -1, b.nx || 0) + PI / 2;
  ctx.rotate(a);
  const p = ell(0, -1, 6.5, 4.6, 7);
  ctx.fillStyle = '#1c2e08'; ctx.fill(p); glow(ctx, p, '#c8ff5a', '#f4ffd8', 0.7, 0.9);
  ctx.fillStyle = '#ff4a3a'; ctx.fillRect(4, -3, 1.6, 1.6);
}
function drawHornet(ctx, b, t, m) {
  let face = b.vx < -5 ? -1 : 1;
  if (b.state === 'wind') face = b.aimx < 0 ? -1 : 1;
  if (b.state === 'wind') ctx.translate(sin(t * 90) * 1.6, cos(t * 77) * 1.2);
  ctx.scale(face, 1);
  if (b.state === 'charge') {
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,160,40,0.25)'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(-50, 0); ctx.lineTo(-8, 0); ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.save(); ctx.translate(0, -6); wings(ctx, t, 80, 22, 7, '#ffd27a', 0.8, -1.0); ctx.restore();
  const ab = poly([[-22, 2], [-16, -6], [-4, -7], [0, 0], [-4, 7], [-16, 7]]);
  ctx.fillStyle = '#1a1206'; ctx.fill(ab);
  ctx.save(); ctx.clip(ab);
  ctx.fillStyle = '#ffb020'; for (const x of [-19, -12, -6]) ctx.fillRect(x, -8, 3.2, 16);
  ctx.restore();
  glow(ctx, ab, '#ffb020', '#fff2c8', 0.8, 0.9);
  const th = ell(5, -1, 6.5, 5.5, 7); ctx.fillStyle = '#22180a'; ctx.fill(th); glow(ctx, th, '#ffc040', '#fff', 0.7, 0.8);
  const hd = ell(13, 0, 4.5, 4.8, 6); ctx.fillStyle = '#2a1a08'; ctx.fill(hd);
  const e = ell(14, -1, 2.8, 3.2, 6); ctx.fillStyle = '#ff2a2a'; ctx.fill(e); glow(ctx, e, '#ff3a3a', '#ffd', 0.6, 1);
  const st = poly([[-22, 2], [-29, 3], [-22, 4]]); glow(ctx, st, '#ffb020', '#fff', 0.7, 1);
  if (b.state === 'wind') {
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255,60,40,${0.5 + 0.5 * sin(t * 30)})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 26 - b.st * 18, 0, PI * 2); ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }
}

function drawDragonfly(ctx, b, t, face) {
  ctx.scale(face, 1);
  // two pairs of long clear wings, trembling: barely a beat when it hovers
  const tr = sin(t * 95) * (abs(b.vx) + abs(b.vy) > 200 ? 0.35 : 0.12);
  for (const [ox, a, len] of [[2, -0.25 + tr, 30], [-3, -0.05 - tr, 27]]) {
    const p = new Path2D();
    p.moveTo(ox, -2); p.lineTo(ox - 6 + cos(a) * len * 0.5, -2 + sin(a) * len * 0.5 - 5); p.lineTo(ox - 2 + cos(a) * len, -2 + sin(a) * len - 2); p.lineTo(ox + 2, -1); p.closePath();
    ctx.fillStyle = 'rgba(160,230,255,0.12)'; ctx.fill(p);
    glow(ctx, p, '#9fe8ff', '#ffffff', 0.55, 0.7);
  }
  // the long slender abdomen, segmented, electric blue
  const ab = new Path2D(); ab.moveTo(-4, -1.6); ab.lineTo(-34, -0.8); ab.lineTo(-35, 0.8); ab.lineTo(-4, 1.8); ab.closePath();
  ctx.fillStyle = '#06203a'; ctx.fill(ab); glow(ctx, ab, '#3fb8ff', '#d8f4ff', 0.8, 0.95);
  ctx.strokeStyle = 'rgba(120,210,255,0.5)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); for (let x = -9; x > -34; x -= 5) { ctx.moveTo(x, -1.4); ctx.lineTo(x, 1.4); } ctx.stroke();
  const th = ell(2, 0, 6, 4.2, 7); ctx.fillStyle = '#0a2a44'; ctx.fill(th); glow(ctx, th, '#3fb8ff', '#fff', 0.7, 0.9);
  const e = ell(9, -0.5, 3.6, 3.6, 7); ctx.fillStyle = '#5ff0ff'; ctx.fill(e); glow(ctx, e, '#5ff0ff', '#fff', 0.6, 1);
}

function drawFish(ctx, b, t) {
  const wy = b.waterY;
  ctx.translate(-b.x, -b.y);         // this one draws in world terms: it crosses the surface
  if (b.state !== 'leap') {
    // a shadow under the water; in its tell, rings where it will break the surface
    ctx.globalAlpha = 0.35;
    const sh = ell(b.x, wy + 22, 18, 5, 8); ctx.fillStyle = '#2a0e18'; ctx.fill(sh);
    ctx.globalAlpha = 1;
    if (b.state === 'tell') {
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        const r = ((b.st * 1.8 + k / 3) % 1) * 34 + 4;
        ctx.strokeStyle = `rgba(255,190,140,${0.6 * (1 - r / 38)})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(b.x, wy + 1, r, r * 0.25, 0, 0, PI * 2); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,230,210,0.7)';
      for (let k = 0; k < 4; k++) { const bx = b.x + sin(b.st * 9 + k * 2) * 10, by = wy - ((b.st * 60 + k * 9) % 14); ctx.beginPath(); ctx.arc(bx, by, 1.4, 0, PI * 2); ctx.fill(); }
      ctx.globalCompositeOperation = 'source-over';
    }
  } else {
    ctx.save();
    ctx.translate(b.x, b.y); ctx.rotate(atan2(b.vy, b.vx));
    const body = poly([[20, 0], [12, -9], [-6, -10], [-16, -5], [-18, 0], [-16, 5], [-6, 9], [12, 8]]);
    ctx.fillStyle = '#3a1406'; ctx.fill(body);
    ctx.save(); ctx.clip(body);
    ctx.fillStyle = '#ff9a2e'; ctx.fillRect(-18, -10, 40, 20);
    ctx.fillStyle = '#fff2e0'; ctx.fillRect(-6, -10, 9, 20); ctx.fillRect(8, 2, 8, 8);
    ctx.restore();
    glow(ctx, body, '#ffb050', '#fff4d8', 0.9, 1);
    const tail = poly([[-17, 0], [-30, -10], [-26, 0], [-30, 10]]); ctx.fillStyle = 'rgba(255,150,60,0.5)'; ctx.fill(tail); glow(ctx, tail, '#ffb050', '#fff', 0.7, 0.9);
    const fin = poly([[2, -9], [-6, -16], [-10, -9]]); glow(ctx, fin, '#ffb050', '#fff', 0.6, 0.8);
    ctx.fillStyle = '#100404'; ctx.beginPath(); ctx.arc(13, -3, 1.8, 0, PI * 2); ctx.fill();
    ctx.restore();
  }
  if (b.splashT > 0) {
    ctx.globalCompositeOperation = 'lighter';
    const k = b.splashT / 0.35;
    for (let i = 0; i < 9; i++) {
      const a = -PI / 2 + (i - 4) * 0.28, r = (1 - k) * 34;
      ctx.fillStyle = `rgba(255,210,170,${0.8 * k})`;
      ctx.beginPath(); ctx.arc(b.x + cos(a) * r, wy - 4 + sin(a) * r * 0.9 + (1 - k) * (1 - k) * 30, 1.8, 0, PI * 2); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}

function drawReticle(R, G) {
  const m = G.mantis, b = m.target;
  if (!b || !b.alive || m.state === 'dead' || !G.started) return;
  const { ctx } = R;
  const inR = m.targetInRange;
  const r = b.r + 9 + (inR ? 2 * sin(R.t * 10) : 4);
  const col = inR ? (m.state !== 'ground' && m.airLunge <= 0 ? '#ffd040' : '#7dff8a') : 'rgba(120,200,160,0.5)';
  const p = new Path2D();
  const rot = R.t * 1.5;
  for (let i = 0; i < 4; i++) {
    const a = rot + i * PI / 2;
    const x0 = b.x + cos(a - 0.3) * r, y0 = b.y + sin(a - 0.3) * r;
    const x1 = b.x + cos(a) * r, y1 = b.y + sin(a) * r;
    const x2 = b.x + cos(a + 0.3) * r, y2 = b.y + sin(a + 0.3) * r;
    p.moveTo(x0, y0); p.lineTo(x1, y1); p.lineTo(x2, y2);
  }
  glow(ctx, p, col, '#fff', 0.9, inR ? 1 : 0.5);
}

/* ================================================================ mantis */
function seg(fillP, edgeP, A, B, wa, wb) {
  const dx = B.x - A.x, dy = B.y - A.y, l = hypot(dx, dy) || 1;
  const nx = -dy / l, ny = dx / l;
  const pts = [[A.x + nx * wa, A.y + ny * wa], [B.x + nx * wb, B.y + ny * wb], [B.x - nx * wb, B.y - ny * wb], [A.x - nx * wa, A.y - ny * wa]];
  fillP.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < 4; i++) fillP.lineTo(pts[i][0], pts[i][1]); fillP.closePath();
  edgeP.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < 4; i++) edgeP.lineTo(pts[i][0], pts[i][1]); edgeP.closePath();
}

/* The mantis is the reference itself (tools/art/mantis-reference.png), cut into its body
   parts by tools/mantis_sprites.py, each part pinned to its bone in the rig: at rest it IS
   the reference, and walking, striking or swinging each part goes where its bone goes. A
   part is stretched along its bone to the bone's length and kept its own width across.
   Each is laid down back to front: a dark silhouette (it hides what is behind it), then its
   light, added. The drawn mantis below (drawMantisLines) stands in until they load. */
const SPR = {};
for (const [k, q] of Object.entries(MPARTS)) {
  // a redrawn part (tools/art/redrawn) is drawn as it is, with its own alpha; a cut one is
  // its light, added; either over its dark silhouette
  const img = new Image(), sil = q.sil ? new Image() : null; img.src = q.src; if (sil) sil.src = q.sil;
  SPR[k] = { ...q, img, sil, ok: () => img.complete && img.naturalWidth > 0 && (!sil || (sil.complete && sil.naturalWidth > 0)) };
}
const SPR_ORDER = Object.keys(MPARTS).reverse();   // back to front
export const mantisReady = () => SPR_ORDER.every(k => SPR[k].ok());
export function drawMantis(R, m, G) {
  const rig = m.rig;
  if (!rig.abd.pts.length) return;
  if (!mantisReady()) { drawMantisLines(R, m, G); return; }
  const { ctx } = R, B = bodyFrame(m);
  let alpha = 1;
  if (m.invuln > 0 && floor(m.invuln * 16) % 2 === 0) alpha = 0.35;
  if (m.state === 'dead') alpha = max(0, m.deadT);
  // shadow on the surface under it
  if (m.state === 'ground' && m.sf) {
    const f = m.sf;
    ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(atan2(f.ty, f.tx));
    const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, 50);
    sg.addColorStop(0, `rgba(0,0,0,${0.45 * alpha})`); sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg; ctx.scale(1, 0.25); ctx.beginPath(); ctx.arc(0, 0, 50, 0, PI * 2); ctx.fill();
    ctx.restore();
  }
  // the world's ends of each part's bone, from the rig
  const L = (x, y) => W(m, B, x, y);
  const leg = n => rig.legs.find(l => l.d.name === n);
  const nf = rig.fore[1], ff = rig.fore[0];
  const hookEnd = fl => {
    const fx = fl.elbow.x - fl.coxaEnd.x, fy = fl.elbow.y - fl.coxaEnd.y, fL = hypot(fx, fy) || 1;
    const tx = fl.claw.x - fl.elbow.x, ty = fl.claw.y - fl.elbow.y, tL = hypot(tx, ty) || 1;
    let hx = tx / tL * 0.35 - fx / fL * 0.65, hy = ty / tL * 0.35 - fy / fL * 0.65; const hl = hypot(hx, hy) || 1;
    return { x: fl.claw.x + hx / hl * SKEL.fore.hook, y: fl.claw.y + hy / hl * SKEL.fore.hook };
  };
  const hd = rig.head.dir, p1 = rig.pro.p1, ab = rig.abd.pts;
  const nm = leg('nearMid'), fm = leg('farMid'), nh = leg('nearHind'), fh = leg('farHind');
  const bones = {
    foreHook: [nf.claw, hookEnd(nf)], foreTibia: [nf.elbow, nf.claw], foreFemur: [nf.coxaEnd, nf.elbow], foreCoxa: [nf.shoulder, nf.coxaEnd],
    head: [p1, { x: p1.x + cos(hd) * 13, y: p1.y + sin(hd) * 13 }],
    midFemur: [nm.hip, nm.knee], midTibia: [nm.knee, nm.ankle], midTarsus: [nm.ankle, nm.foot],
    hindFemur: [nh.hip, nh.knee], hindTibia: [nh.knee, nh.ankle], hindTarsus: [nh.ankle, nh.foot],
    neck: [rig.pro.p0, p1], thorax: [L(-7.8, 0), L(7.8, 0)],
    farFemur: [ff.coxaEnd, ff.elbow], farTibia: [ff.elbow, ff.claw],
    farMidFemur: [fm.hip, fm.knee], farMidTibia: [fm.knee, fm.ankle], farMidTarsus: [fm.ankle, fm.foot],
    abdomen: [ab[0], ab[ab.length - 1]],
    farHindTibia: [fh.knee, fh.ankle], farHindTarsus: [fh.ankle, fh.foot],
  };
  // facing the other way, or upside down under a leaf, the parts are mirrored: the
  // reference faces right with its back up, and its forward-cross-up is negative
  const Fx = B.fx0 * B.fx, Fy = B.fy0 * B.fx, mir = (Fx * B.uy - Fy * B.ux) < 0 ? 1 : -1;
  const t0 = ctx.getTransform();
  const draw = (k, img, op) => {
    const q = SPR[k], [P, Q] = bones[k], [[ax, ay], [bx, by]] = q.bone;
    let ex = bx - ax, ey = by - ay; const el = hypot(ex, ey) || 1; ex /= el; ey /= el;
    let gx = Q.x - P.x, gy = Q.y - P.y; const gl = hypot(gx, gy) || 1e-6; gx /= gl; gy /= gl;
    const s1 = gl / el, s2 = MUNIT;
    const fx2 = -ey, fy2 = ex, gx2 = -gy * mir, gy2 = gx * mir;   // the bones' crosswise: the reference's, and the world's
    const m00 = s1 * gx * ex + s2 * gx2 * fx2, m01 = s1 * gx * ey + s2 * gx2 * fy2;
    const m10 = s1 * gy * ex + s2 * gy2 * fx2, m11 = s1 * gy * ey + s2 * gy2 * fy2;
    const tx = P.x - (m00 * ax + m01 * ay), ty = P.y - (m10 * ax + m11 * ay);
    ctx.setTransform(t0); ctx.transform(m00, m10, m01, m11, tx, ty);
    ctx.globalCompositeOperation = op;
    ctx.drawImage(img, q.x, q.y, q.w, q.h);
  };
  ctx.save();
  ctx.globalAlpha = alpha;
  for (const k of SPR_ORDER) {
    if (SPR[k].sil) draw(k, SPR[k].sil, 'source-over');
    draw(k, SPR[k].img, SPR[k].alpha ? 'source-over' : 'lighter');
  }
  ctx.restore();
  // in flight the wings open: drawn over, as before
  if (rig.wing.open > 0.05) {
    const top = []; for (let i = 0; i < ab.length; i++) top.push({ x: ab[i].x + B.ux * 2, y: ab[i].y + B.uy * 2 });
    drawWings(R, m, B, top, alpha);
  }
}

// The mantis drawn in lines: thin bright outlines with a soft glow, the body's planes
// filled dark and faceted. Stands in until the reference's parts have loaded.
const MW = 0.46;                       // outline width, as the reference's
function drawMantisLines(R, m, G) {
  const { ctx } = R;
  const rig = m.rig;
  if (!rig.abd.pts.length) return;     // a fresh spawn the rig has not posed yet
  const B = bodyFrame(m);
  let alpha = 1;
  if (m.invuln > 0 && floor(m.invuln * 16) % 2 === 0) alpha = 0.35;
  if (m.state === 'dead') alpha = max(0, m.deadT);
  ctx.globalAlpha = alpha;
  const L = (x, y) => W(m, B, x, y);
  const near = rig.legs.filter(l => l.d.near), far = rig.legs.filter(l => !l.d.near);

  // shadow on the surface under it
  if (m.state === 'ground' && m.sf) {
    const f = m.sf;
    ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(atan2(f.ty, f.tx));
    const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, 50);
    sg.addColorStop(0, 'rgba(0,0,0,0.45)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg; ctx.scale(1, 0.25); ctx.beginPath(); ctx.arc(0, 0, 50, 0, PI * 2); ctx.fill();
    ctx.restore();
  }

  // ---- far side: legs and foreleg, dimmer
  {
    const f = new Path2D(), e = new Path2D(), sp = new Path2D();
    for (const lg of far) legPaths(f, e, lg);
    foreleg(f, e, sp, rig.fore[0], 0.9);
    ctx.fillStyle = C.mFarFill; ctx.fill(f);
    glow(ctx, e, C.mFarEdge, '#9fe8a8', MW, 0.8 * alpha);
    glow(ctx, sp, C.mFarEdge, '#9fe8a8', MW * 0.8, 0.7 * alpha);
  }

  // ---- abdomen: the reference's profile along the rig's chain
  const ab = rig.abd.pts, A = SKEL.abdomen;
  const top = [], bot = [], wtop = [];
  for (let i = 0; i < ab.length; i++) {
    const a = ab[max(0, i - 1)], b = ab[min(ab.length - 1, i + 1)];
    let tx = b.x - a.x, ty = b.y - a.y; const l = hypot(tx, ty) || 1; tx /= l; ty /= l;
    let nx = -ty, ny = tx;
    if (nx * B.ux + ny * B.uy < 0) { nx = -nx; ny = -ny; }
    top.push({ x: ab[i].x + nx * A.top[i], y: ab[i].y + ny * A.top[i] });
    bot.push({ x: ab[i].x + nx * A.bot[i], y: ab[i].y + ny * A.bot[i] });
    wtop.push({ x: ab[i].x + nx * A.wing[i], y: ab[i].y + ny * A.wing[i] });
  }
  const body = new Path2D(), bodyE = new Path2D(), facets = new Path2D();
  body.moveTo(top[0].x, top[0].y); for (const p of top) body.lineTo(p.x, p.y);
  for (let i = bot.length - 1; i >= 0; i--) body.lineTo(bot[i].x, bot[i].y);
  body.closePath(); bodyE.addPath(body);
  // the facets: a rib at each joint, and diagonals across each segment, as in the reference
  for (let i = 1; i < ab.length - 1; i++) {
    facets.moveTo(top[i].x, top[i].y); facets.lineTo(bot[i].x, bot[i].y);
    facets.moveTo(bot[i].x, bot[i].y); facets.lineTo((top[i + 1].x + bot[i + 1].x) / 2, (top[i + 1].y + bot[i + 1].y) / 2);
    facets.moveTo(top[i].x, top[i].y); facets.lineTo((top[i - 1].x + bot[i - 1].x) / 2 * 0.5 + bot[i - 1].x * 0.5, (top[i - 1].y + bot[i - 1].y) / 2 * 0.5 + bot[i - 1].y * 0.5);
  }
  // ---- thorax: the slim waist the prothorax rises from
  const thP = new Path2D(), th = [[-7.8, 4.3], [2, 6], [8.1, 3], [6.1, -4.2], [-2, -4.8], [-7.8, -4.2]].map(([x, y]) => L(x, y));
  thP.moveTo(th[0].x, th[0].y); for (const p of th) thP.lineTo(p.x, p.y); thP.closePath();
  body.addPath(thP); bodyE.addPath(thP);
  facets.moveTo(th[1].x, th[1].y); facets.lineTo(th[4].x, th[4].y); facets.moveTo(th[2].x, th[2].y); facets.lineTo(th[4].x, th[4].y);
  // ---- prothorax: a long neck, tapering, a little broader behind the head
  const p0 = rig.pro.p0, p1 = rig.pro.p1;
  let ax = p1.x - p0.x, ay = p1.y - p0.y; const al = hypot(ax, ay) || 1; ax /= al; ay /= al;
  let pnx = -ay, pny = ax; if (pnx * B.ux + pny * B.uy < 0) { pnx = -pnx; pny = -pny; }
  const prof = [[-0.08, 2.4], [0.3, 2.0], [0.7, 1.75], [0.92, 2.1], [1.04, 1.8]];
  const pt = prof.map(([u, w]) => ({ x: p0.x + ax * al * u + pnx * w, y: p0.y + ay * al * u + pny * w }));
  const pb = prof.map(([u, w]) => ({ x: p0.x + ax * al * u - pnx * w, y: p0.y + ay * al * u - pny * w }));
  const proP = new Path2D(); proP.moveTo(pt[0].x, pt[0].y); for (const p of pt) proP.lineTo(p.x, p.y); for (let i = pb.length - 1; i >= 0; i--) proP.lineTo(pb[i].x, pb[i].y); proP.closePath();
  body.addPath(proP); bodyE.addPath(proP);
  for (let i = 1; i < pt.length - 1; i++) { facets.moveTo(pt[i].x, pt[i].y); facets.lineTo(pb[i + 1].x, pb[i + 1].y); }

  ctx.fillStyle = C.mFill; ctx.fill(body);
  ctx.strokeStyle = C.mFacet; ctx.lineWidth = 0.45; ctx.stroke(facets);
  glow(ctx, bodyE, C.mEdge, C.mCore, MW, alpha);

  // ---- wings: folded, a band along the back to the tip; opened and beating in flight
  drawWings(R, m, B, top, alpha, bot, wtop);

  // ---- near legs
  {
    const f = new Path2D(), e = new Path2D();
    for (const lg of near) legPaths(f, e, lg);
    ctx.fillStyle = C.mFill2; ctx.fill(f);
    glow(ctx, e, C.mEdge, C.mCore, MW, alpha);
  }

  // ---- head
  drawHead(R, m, B, rig, alpha);

  // ---- near foreleg, in front of everything
  {
    const f = new Path2D(), e = new Path2D(), sp = new Path2D();
    foreleg(f, e, sp, rig.fore[1], 1);
    ctx.fillStyle = C.mFill2; ctx.fill(f);
    glow(ctx, e, C.mEdge, C.mCore, MW, alpha);
    glow(ctx, sp, C.mEdge, C.mCore, MW * 0.85, alpha);
  }
  ctx.globalAlpha = 1;
}

// a walking leg as three tapering tubes, as thick as the reference's
function legPaths(f, e, lg) {
  const mid = lg.d.name.endsWith('Mid');
  seg(f, e, lg.hip, lg.knee, mid ? 1.5 : 1.35, mid ? 1.2 : 1.1);
  seg(f, e, lg.knee, lg.ankle, 1.0, 0.75);
  seg(f, e, lg.ankle, lg.foot, 0.6, 0.35);
}

// A raptorial foreleg: a broad flat coxa, a thick femur spined underneath, the tibia
// spined along its inner edge, and the long hook of the tarsus curving back under, spined.
function foreleg(f, e, spines, fl, k) {
  seg(f, e, fl.shoulder, fl.coxaEnd, 2.9 * k, 1.6 * k);
  seg(f, e, fl.coxaEnd, fl.elbow, 1.6 * k, 1.9 * k);
  seg(f, e, fl.elbow, fl.claw, 1.1 * k, 0.8 * k);
  const fx = fl.elbow.x - fl.coxaEnd.x, fy = fl.elbow.y - fl.coxaEnd.y, fL = hypot(fx, fy) || 1;
  const tx = fl.claw.x - fl.elbow.x, ty = fl.claw.y - fl.elbow.y, tL = hypot(tx, ty) || 1;
  // the hook: on from the tibia's end, bending back under the femur (the reference's)
  let hx = tx / tL * 0.35 - fx / fL * 0.65, hy = ty / tL * 0.35 - fy / fL * 0.65; const hl = hypot(hx, hy) || 1; hx /= hl; hy /= hl;
  const H = SKEL.fore.hook * k, c = fl.claw, end = { x: c.x + hx * H, y: c.y + hy * H };
  seg(f, e, c, end, 0.75 * k, 0.12 * k);
  if (!spines) return;
  // which side faces in (toward where the hook folds): the femur's underside
  let nx = -fy / fL, ny = fx / fL;
  if ((end.x - fl.coxaEnd.x) * nx + (end.y - fl.coxaEnd.y) * ny < 0) { nx = -nx; ny = -ny; }
  const spine = (px, py, dx, dy, len) => { spines.moveTo(px, py); spines.lineTo(px + dx * len, py + dy * len); };
  // eight down the femur's underside, long and short in turn, raked toward the elbow
  for (let i = 0; i < 8; i++) {
    const u = 0.3 + i * 0.085, len = (i % 2 ? 1.6 : 2.8) * k;
    spine(fl.coxaEnd.x + fx * u + nx * 1.7 * k, fl.coxaEnd.y + fy * u + ny * 1.7 * k, nx * 0.85 + fx / fL * 0.5, ny * 0.85 + fy / fL * 0.5, len);
  }
  // the tibia's and the hook's inner edges, toward the femur
  let mx = -ty / tL, my = tx / tL; if (mx * (fl.coxaEnd.x - fl.elbow.x) + my * (fl.coxaEnd.y - fl.elbow.y) < 0) { mx = -mx; my = -my; }
  for (let i = 0; i < 4; i++) { const u = 0.25 + i * 0.2; spine(fl.elbow.x + tx * u + mx * 0.9, fl.elbow.y + ty * u + my * 0.9, mx * 0.9 - tx / tL * 0.4, my * 0.9 - ty / tL * 0.4, 1.8 * k); }
  let qx = -hy, qy = hx; if (qx * (fl.coxaEnd.x - c.x) + qy * (fl.coxaEnd.y - c.y) < 0) { qx = -qx; qy = -qy; }
  for (let i = 0; i < 6; i++) { const u = 0.12 + i * 0.14; spine(c.x + hx * H * u + qx * 0.5, c.y + hy * H * u + qy * 0.5, qx * 0.9 + hx * 0.4, qy * 0.9 + hy * 0.4, (i % 2 ? 1.2 : 2.0) * k); }
}

function drawWings(R, m, B, top, alpha, bot, wt0) {
  const { ctx } = R;
  const rig = m.rig;
  const open = rig.wing.open;
  const hinge = W(m, B, -3, 8);
  if (open <= 0.05 && bot) {
    // Folded, the wings lie along the back as one band, from the waist to a point near the
    // tip, veined across: the reference's
    const wt = wt0, n = top.length;
    const leaf = new Path2D(); leaf.moveTo(wt[0].x, wt[0].y);
    for (let i = 1; i < n; i++) leaf.lineTo(wt[i].x, wt[i].y);
    for (let i = n - 2; i >= 0; i--) leaf.lineTo(top[i].x, top[i].y);
    leaf.closePath();
    const veins = new Path2D();
    for (let i = 0; i < n - 1; i++) for (const u of [0.3, 0.7]) {
      const ax = top[i].x + (top[i + 1].x - top[i].x) * u, ay = top[i].y + (top[i + 1].y - top[i].y) * u;
      const bx = wt[i].x + (wt[i + 1].x - wt[i].x) * (u + 0.15), by = wt[i].y + (wt[i + 1].y - wt[i].y) * (u + 0.15);
      veins.moveTo(ax, ay); veins.lineTo(bx, by);
    }
    ctx.fillStyle = 'rgba(40,200,110,0.16)'; ctx.fill(leaf);
    ctx.strokeStyle = 'rgba(93,255,98,0.3)'; ctx.lineWidth = 0.4; ctx.stroke(veins);
    glow(ctx, leaf, C.mEdge, C.mCore, MW, alpha);
    return;
  }
  const tip = top[top.length - 1];   // the wing runs to the abdomen's tip, a leaf's point
  const base = [[hinge.x, hinge.y], [top[1].x, top[1].y], [top[2].x, top[2].y], [top[3].x, top[3].y], [tip.x, tip.y]];
  const lift = (i) => (open > 0.05 ? 2.5 + i * 0.3 : [1.5, 4, 5.4, 4.6, 0.6][i]);
  for (let w = 0; w < (open > 0.05 ? 2 : 1); w++) {
    // Rotating the wing from pointing back (-F) toward the body's up (U) is a positive
    // turn when facing +F0 and a negative one facing -F0. Signed the other way, the wings
    // opened DOWN, under the abdomen. Gliding they are held spread, with a slow shimmer.
    const beat = m.flutter ? 0.12 * sin(rig.wing.phase + w * 1.4) : 0.55 * sin(rig.wing.phase + w * 1.2);
    const ang = open * (0.42 + w * 0.42 + beat) * (B.fx >= 0 ? 1 : -1);
    const ca = cos(ang), sa = sin(ang);
    const rot = ([x, y]) => { const dx = x - hinge.x, dy = y - hinge.y; return [hinge.x + dx * ca - dy * sa, hinge.y + dx * sa + dy * ca]; };
    // spread, a wing is a broad fan; folded, a narrow sheath along the back
    const spread = 1 + open * (w ? 2.6 : 1.8);
    const outer = base.map(([x, y], i) => rot([x + B.ux * lift(i) * spread, y + B.uy * lift(i) * spread]));
    const inner = base.slice(1, 4).reverse().map(([x, y]) => rot([x - B.ux * (5 + open * 6), y - B.uy * (5 + open * 6)]));
    const p = new Path2D(); p.moveTo(outer[0][0], outer[0][1]); for (const q of outer) p.lineTo(q[0], q[1]); for (const q of inner) p.lineTo(q[0], q[1]); p.closePath();
    const veins = new Path2D();
    for (let i = 1; i < outer.length - 1; i++) { veins.moveTo(outer[0][0], outer[0][1]); veins.lineTo(outer[i][0], outer[i][1]); }
    ctx.fillStyle = w ? 'rgba(60,255,190,0.05)' : C.wingFill; ctx.fill(p);
    ctx.strokeStyle = 'rgba(77,255,196,0.25)'; ctx.lineWidth = 0.6; ctx.stroke(veins);
    glow(ctx, p, C.wingEdge, '#d8fff0', 0.75, (w ? 0.5 : 0.75) * alpha);
  }
}

function drawHead(R, m, B, rig, alpha) {
  const { ctx } = R;
  const p1 = rig.pro.p1;
  const h = rig.head.dir;
  const hx = cos(h), hy = sin(h);
  let ux = -hy, uy = hx; if (ux * B.ux + uy * B.uy < 0) { ux = -ux; uy = -uy; }
  const H = (x, y) => ({ x: p1.x + hx * x + ux * y, y: p1.y + hy * x + uy * y });
  // a wedge, broad across the eyes at the top, its point (the mouth) down and forward
  const pts = [[2.6, 2.8], [2.3, 5.4], [6.9, 7.4], [11.4, 6.7], [13, 3.9], [14.3, -3.3], [8.8, -2.6], [3, -1.3]].map(([x, y]) => H(x, y));
  const p = new Path2D(); p.moveTo(pts[0].x, pts[0].y); for (const q of pts) p.lineTo(q.x, q.y); p.closePath();
  const fac = new Path2D();
  for (const [a, b] of [[0, 6], [7, 4], [2, 5]]) { fac.moveTo(pts[a].x, pts[a].y); fac.lineTo(pts[b].x, pts[b].y); }
  ctx.fillStyle = C.mFill2; ctx.fill(p);
  ctx.strokeStyle = C.mFacet; ctx.lineWidth = 0.45; ctx.stroke(fac);
  glow(ctx, p, C.mEdge, C.mCore, MW, alpha);
  // the compound eye: a yellow disc ringed pale, its glow, and the black pseudopupil
  const ec = H(8.5, 3.6);
  const eye = new Path2D(); eye.arc(ec.x, ec.y, 3.5, 0, PI * 2);
  ctx.fillStyle = C.eye; ctx.fill(eye);
  glow(ctx, eye, '#f0ff9a', '#ffffe8', MW * 0.9, alpha);
  ctx.globalCompositeOperation = 'lighter';
  const eg = ctx.createRadialGradient(ec.x, ec.y, 0, ec.x, ec.y, 9);
  eg.addColorStop(0, `rgba(220,255,80,${0.35 * alpha})`); eg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(ec.x, ec.y, 9, 0, PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  const pe = rig.pupil || { x: 0.4, y: 0 };
  const pp = H(8.5 + pe.x * 0.6, 3.6 + pe.y * 0.6);
  ctx.fillStyle = '#050a02'; ctx.beginPath(); ctx.arc(pp.x, pp.y, 1.15, 0, PI * 2); ctx.fill();
  // antennae
  const an = new Path2D();
  for (const a of rig.antennae) {
    if (!a.p.length) continue;
    an.moveTo(a.p[0].x, a.p[0].y); for (const q of a.p) an.lineTo(q.x, q.y);
  }
  glow(ctx, an, C.mEdge, C.mCore, MW * 0.8, alpha);
}

/* ================================================================ fx */
function drawTrail(R, G) {
  const m = G.mantis, tr = G.trail;
  if (tr.length < 2) return;
  const { ctx } = R;
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 1; i < tr.length; i++) {
    const a = tr[i - 1], b = tr[i];
    const k = i / tr.length;
    const sp = b.s;
    if (sp < 650) continue;
    const s = min(1, (sp - 650) / 600);
    ctx.strokeStyle = `rgba(110,255,140,${0.35 * k * s})`;
    ctx.lineWidth = 10 * k;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  // gliding: two soft lines off the wing tips, fading behind
  const wk = G.wake;
  if (wk && wk.length > 1) {
    const col = R.T.wake || '190,255,230';
    for (const side of [-1, 1]) for (let i = 1; i < wk.length; i++) {
      const a = wk[i - 1], b = wk[i], k = max(0, 1 - (G.time - b.t) / 0.7);
      if (b.t - a.t > 0.1) continue;
      ctx.strokeStyle = `rgba(${col},${0.3 * k * k})`; ctx.lineWidth = 0.6 + 2.6 * k;
      ctx.beginPath(); ctx.moveTo(a.x + a.nx * 30 * side, a.y + a.ny * 30 * side); ctx.lineTo(b.x + b.nx * 30 * side, b.y + b.ny * 30 * side); ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  void m;
}

function drawFX(R, G) {
  const { ctx } = R;
  ctx.globalCompositeOperation = 'lighter';
  for (const p of G.fx) {
    const k = p.life / p.max;
    if (p.kind === 'spark') {
      ctx.strokeStyle = p.col; ctx.globalAlpha = k; ctx.lineWidth = p.size;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
    } else if (p.kind === 'ring') {
      ctx.strokeStyle = p.col; ctx.globalAlpha = k * 0.8; ctx.lineWidth = 2 * k + 0.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - k) + 4, 0, PI * 2); ctx.stroke();
    } else if (p.kind === 'ripple') {
      // a ring on the water, seen from the side: wide and flat
      const u = 1 - k;
      ctx.strokeStyle = p.col; ctx.globalAlpha = k * 0.5; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 6 + p.size * u, 1 + p.size * u * 0.13, 0, 0, PI * 2); ctx.stroke();
    } else if (p.kind === 'dot') {
      ctx.fillStyle = p.col; ctx.globalAlpha = k;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, PI * 2); ctx.fill();
    } else if (p.kind === 'text' && G.ending) {
      ctx.globalAlpha = min(1, k * 2);
      ctx.font = `700 ${p.size}px ui-monospace, Menlo, Consolas, monospace`; ctx.textAlign = 'center';
      ctx.fillStyle = p.col; ctx.fillText(p.text, p.x, p.y);
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

/* ================================================================ hud */
export function drawHUD(R, G, input) {
  const { ctx, canvas } = R;
  const d = R.dpr;
  const Wd = canvas.width, Ht = canvas.height;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const w = Wd / d, h = Ht / d;
  const m = G.mantis;
  // the level's word for the moment (the harbour: she is going down, climb)
  const co = G.started && !G.won && G.world.callout ? G.world.callout(m) : null;
  // first what floats over the world, the hints and the words off it, kept clear of the HUD
  if (!G.ending) {
    const rects = hudRects(G, input, w, h, co);
    const said = new Set();
    if (G.bannerT > 0 && G.started && !G.won) said.add(G.levelName);
    if (co) said.add(co.title);
    for (const p of G.fx) if (p.kind === 'text') said.add(p.text);
    const boxes = drawHints(R, G, rects, said);
    drawFXText(R, G, rects, boxes);
  }
  // the HUD's words on a clean backing: a soft dark plate under each group, so a moth or a
  // hull line passing behind does not run through the numbers
  if (G.started) hudPlate(ctx, 0, 0, 220, m.state !== 'ground' && m.state !== 'dead' ? 66 : 46);
  if (G.race && G.started && !G.won) hudPlate(ctx, w / 2 - 130, 0, w / 2 + 130, 56);
  if (G.started) {
    // life: three leaves
    for (let i = 0; i < 3; i++) {
      const x = 22 + i * 26, y = 26;
      const p = new Path2D(); p.moveTo(x - 9, y + 5); p.quadraticCurveTo(x - 4, y - 10, x + 9, y - 6); p.quadraticCurveTo(x + 4, y + 8, x - 9, y + 5); p.closePath();
      ctx.fillStyle = i < m.hp ? 'rgba(60,255,120,0.3)' : 'rgba(40,60,50,0.3)'; ctx.fill(p);
      glow(ctx, p, i < m.hp ? '#5dff62' : '#2a4a3a', '#e0ffe0', 1, 1);
    }
    ctx.font = '600 15px ui-monospace, Menlo, Consolas, monospace'; ctx.textAlign = 'left';
    ctx.fillStyle = '#8fffc0'; ctx.fillText(`${m.kills}`, 104, 31);
    ctx.fillStyle = '#3f8f6a'; ctx.fillText('prey', 104 + ctx.measureText(`${m.kills} `).width, 31);
    if (m.combo >= 2) {
      const s = 1 + 0.15 * max(0, 1 - G.comboPop * 4);
      ctx.save(); ctx.translate(w / 2, comboY(G)); ctx.scale(s, s);
      ctx.textAlign = 'center'; ctx.font = '800 34px ui-monospace, Menlo, Consolas, monospace';
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#b6ff5a'; ctx.fillText(`×${m.combo}`, 0, 0);
      ctx.font = '600 12px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#6fbf4a';
      ctx.fillText('AIR CHAIN', 0, 18);
      ctx.restore();
    }
    // the lunge charge: one pip, refilled by a kill or a landing; beside it, the glide
    if (m.state !== 'ground' && m.state !== 'dead') {
      ctx.fillStyle = m.airLunge > 0 ? '#7dff8a' : '#2a4a3a';
      ctx.beginPath(); ctx.arc(22, 52, 4, 0, PI * 2); ctx.fill();
      const g = max(0, m.glideT / (G.glideTime || 1));
      ctx.fillStyle = 'rgba(40,80,60,0.6)'; ctx.fillRect(32, 50, 56, 4);
      ctx.fillStyle = m.flutter ? '#c8ffb0' : '#5fbf8a'; ctx.fillRect(32, 50, 56 * g, 4);
    }
  }
  if (co) {
    // low on the screen, on a dark band: the top is where the action is (her crow's nest)
    const a = 0.75 + 0.25 * Math.sin(G.time * 4), y0 = calloutY(w, h);
    ctx.fillStyle = 'rgba(0,10,14,0.55)'; ctx.fillRect(0, y0 - 22, w, 62);
    ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${w < 480 ? 16 : 20}px ui-monospace, Menlo, Consolas, monospace`; ctx.fillStyle = '#ffd36a';
    ctx.fillText(co.title, w / 2, y0);
    drawKeyLine(ctx, co.line, G.glyphs, w / 2, y0 + 24, w < 480 ? 11 : 13, a, '#fff0cc', w - 40);
    ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
  }
  // racing: the score and its multiplier, the clock, and the ghost's gap where you are
  // (calm, nothing: no clock, no score)
  if (G.race && G.started && !G.won) {
    ctx.textAlign = 'center';
    const S = G.score;
    if (S) {
      ctx.font = '800 20px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#e8fff4';
      ctx.textAlign = 'right'; ctx.fillText(fmtScore(S.pts), w / 2 + 6, 28);
      const pop = 1 + max(0, G.multPop || 0) * 1.2;
      ctx.textAlign = 'left'; ctx.font = `800 ${Math.round(17 * pop)}px ui-monospace, Menlo, Consolas, monospace`; ctx.fillStyle = '#b6ff5a';
      ctx.fillText(`×${S.mult}`, w / 2 + 16, 28);
      ctx.textAlign = 'center';
    }
    ctx.font = '600 12px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#8fbfaf';
    let line = fmtTime(G.runTime);
    if (G.ghost) {
      const g = G.gap;
      line += `   racing ${G.ghost.initials} ${g === null ? '' : (g > 0 ? '+' : '−') + Math.abs(g).toFixed(1) + 's'}`;
    }
    ctx.fillText(line, w / 2, 47);
  }
  // build stamp, out of the way of the pause button
  ctx.font = '400 10px ui-monospace, Menlo, Consolas, monospace'; ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(80,160,130,0.45)'; ctx.fillText(G.build, w - 8, h - 6);
  // hold-to-retry: a ring fills, so a stray tap of R cannot throw away the run
  if (G.retryT > 0) {
    const k = min(1, G.retryT / G.retryHold);
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(40,80,60,0.8)';
    ctx.beginPath(); ctx.arc(w / 2, 70, 18, 0, PI * 2); ctx.stroke();
    ctx.strokeStyle = '#7dffb0';
    ctx.beginPath(); ctx.arc(w / 2, 70, 18, -PI / 2, -PI / 2 + k * PI * 2); ctx.stroke();
    ctx.font = '600 12px ui-monospace, Menlo, Consolas, monospace'; ctx.textAlign = 'center'; ctx.fillStyle = '#c8ffe0';
    ctx.fillText('RETRY FROM CHECKPOINT', w / 2, 106);
  }

  drawMusicButton(ctx, input, G);
  if (input.lastDevice === 'touch' || G.touchUI) drawTouch(ctx, input, w, h, G.mantis);
  if (G.debug) drawDebug(ctx, G, w, h);
}

// a soft-edged dark plate behind a group of the HUD's words (x0, y0, x1, y1 in CSS px)
function hudPlate(ctx, x0, y0, x1, y1) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2 + 26, ry = (y1 - y0) / 2 + 16;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, 'rgba(0,8,10,0.62)'); g.addColorStop(0.6, 'rgba(0,8,10,0.5)'); g.addColorStop(1, 'rgba(0,8,10,0)');
  ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}
// the air chain's count: under the score and the clock when they are showing
const comboY = G => G.race && G.started && !G.won ? 98 : 64;
const calloutY = (w, h) => h - (w < 480 ? 150 : 104);
// The HUD's places on the screen (CSS px, [x0, y0, x1, y1]): what floats over the world
// (hints, the words off it) keeps out of them
function hudRects(G, input, w, h, co) {
  const r = [], L = input.layout(), touch = input.lastDevice === 'touch' || G.touchUI;
  if (G.started) r.push([0, 0, 214, 62]);   // the leaves, the prey, the lunge pip and the glide
  if (G.race && G.started && !G.won) r.push([w / 2 - 150, 0, w / 2 + 150, 54]);   // the score, the clock
  if (G.started && G.mantis.combo >= 2) { const y = comboY(G); r.push([w / 2 - 95, y - 32, w / 2 + 95, y + 24]); }
  if (G.retryT > 0) r.push([w / 2 - 115, 46, w / 2 + 115, 112]);
  // the music (and, by touch, the pause button right of it)
  r.push([L.music.x - L.music.r - 12, 0, w, max(L.music.y + L.music.r, touch ? L.pause.y + L.pause.r : 0) + 10]);
  if (touch) r.push([L.act.x - L.act.r - 14, min(L.jump.y - L.jump.r, L.act.y - L.act.r) - 14, w, h]);   // jump and strike
  if (co) { const y0 = calloutY(w, h); r.push([0, y0 - 24, w, y0 + 42]); }
  if (G.bannerT > 0 && G.started && !G.won) r.push([w / 2 - 290, h * 0.3 - 40, w / 2 + 290, h * 0.3 + 34]);
  return r;
}

// The music: one button for every device, a note, struck through when it is off
function drawMusicButton(ctx, input, G) {
  const b = input.layout().music, p = new Path2D(); p.arc(b.x, b.y, b.r, 0, PI * 2);
  ctx.fillStyle = 'rgba(20,60,50,0.22)'; ctx.fill(p);
  glow(ctx, p, '#2f8f6a', '#cfffe8', 1, G.music ? 0.55 : 0.3);
  ctx.globalAlpha = G.music ? 1 : 0.45;
  ctx.fillStyle = '#9fdfc0'; ctx.strokeStyle = '#9fdfc0'; ctx.lineWidth = b.r * 0.12;
  // a quaver: a head and a stem with its flag
  const s = b.r / 18;
  ctx.beginPath(); ctx.ellipse(b.x - 4 * s, b.y + 6 * s, 4.5 * s, 3.4 * s, -0.4, 0, PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(b.x + 0.2 * s, b.y + 5 * s); ctx.lineTo(b.x + 0.2 * s, b.y - 9 * s); ctx.quadraticCurveTo(b.x + 7 * s, b.y - 6 * s, b.x + 6 * s, b.y - 1 * s); ctx.stroke();
  ctx.globalAlpha = 1;
  if (!G.music) { ctx.strokeStyle = '#ff8a8a'; ctx.lineWidth = b.r * 0.14; ctx.beginPath(); ctx.moveTo(b.x - b.r * 0.6, b.y + b.r * 0.6); ctx.lineTo(b.x + b.r * 0.6, b.y - b.r * 0.6); ctx.stroke(); }
}

function drawTouch(ctx, input, w, h, m) {
  const L = input.layout();
  // pause: the only way to the menu (retry, sound) without a keyboard
  {
    const b = L.pause, p = new Path2D(); p.arc(b.x, b.y, b.r, 0, PI * 2);
    ctx.fillStyle = 'rgba(20,60,50,0.25)'; ctx.fill(p);
    glow(ctx, p, '#2f8f6a', '#cfffe8', 1, 0.6);
    ctx.fillStyle = '#9fdfc0';
    ctx.fillRect(b.x - b.r * 0.28, b.y - b.r * 0.38, b.r * 0.18, b.r * 0.76);
    ctx.fillRect(b.x + b.r * 0.1, b.y - b.r * 0.38, b.r * 0.18, b.r * 0.76);
  }
  // in the air the jump button is the wings: it says so, and fades when the glide is spent
  const flying = m && m.state === 'air', spent = flying && m.glideT <= 0;
  for (const [k, lab] of [['jump', flying ? 'GLIDE' : 'JUMP'], ['act', '⚔']]) {
    const b = L[k];
    const held = k === 'jump' ? input.jump : input.act;
    ctx.globalAlpha = k === 'jump' && spent ? 0.4 : 1;
    const p = new Path2D(); p.arc(b.x, b.y, b.r, 0, PI * 2);
    ctx.fillStyle = held ? 'rgba(80,255,160,0.18)' : 'rgba(20,60,50,0.22)'; ctx.fill(p);
    glow(ctx, p, held ? '#7dffb0' : '#2f8f6a', '#cfffe8', 1.2, held ? 1 : 0.6);
    ctx.font = `700 ${k === 'jump' ? 15 : 24}px ui-monospace, Menlo, Consolas, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = held ? '#e0fff0' : '#7fcfac'; ctx.fillText(lab, b.x, b.y + 1);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.globalAlpha = 1;
  const t = input.touch;
  if (t.stickId !== null) {
    const r = L.stickR;
    const p = new Path2D(); p.arc(t.ox, t.oy, r, 0, PI * 2);
    glow(ctx, p, '#2f8f6a', '#cfffe8', 1, 0.6);
    const q = new Path2D(); q.arc(t.ox + t.sx * r, t.oy + t.sy * r, r * 0.38, 0, PI * 2);
    ctx.fillStyle = 'rgba(80,255,160,0.2)'; ctx.fill(q); glow(ctx, q, '#7dffb0', '#fff', 1, 0.9);
  }
}

function drawDebug(ctx, G, w, h) {
  const m = G.mantis;
  const lines = [
    `fps ${G.fps.toFixed(0)}  sim ${G.simMs.toFixed(2)}ms  draw ${G.drawMs.toFixed(2)}ms`,
    `state ${m.state}  gs ${m.gs.toFixed(0)}  v ${hypot(m.vel.x, m.vel.y).toFixed(0)}  facing ${m.facing}`,
    `surf ${m.surf ? m.surf.ch.kind + ' k' + m.surf.k + ' t' + m.surf.t.toFixed(2) + ' s' + m.surf.side : '-'}`,
    `pos ${m.pos.x.toFixed(0)},${m.pos.y.toFixed(0)}  combo ${m.combo} lunge ${m.airLunge}`,
    `plants awake ${G.world.plants.filter(p => p.awake && !p.static).length}`,
  ];
  ctx.font = '400 11px ui-monospace, Menlo, monospace'; ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(8, h - 16 - lines.length * 14, 420, lines.length * 14 + 8);
  ctx.fillStyle = '#9fffd0';
  lines.forEach((l, i) => ctx.fillText(l, 14, h - 10 - (lines.length - 1 - i) * 14));
}

export function drawTitle(R, G) {
  const { ctx, canvas } = R;
  const d = R.dpr;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const w = canvas.width / d, h = canvas.height / d;
  const a = G.titleA;
  if (a <= 0) return;
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(0,6,6,0.35)'; ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  const s = min(1, w / 640);
  ctx.font = `800 ${88 * s}px ui-monospace, Menlo, Consolas, monospace`;
  ctx.globalCompositeOperation = 'lighter';
  const y = h * 0.24;
  for (const [blur, al] of [[0, 1]]) { void blur; ctx.fillStyle = `rgba(93,255,98,${al})`; ctx.fillText('MANTIS', w / 2, y); }
  ctx.globalCompositeOperation = 'source-over';
  // the level picker: < n · NAME >
  {
    const A = titleArrows(w, h);
    ctx.globalAlpha = a;
    ctx.font = `700 ${w < 420 ? 14 : 17}px ui-monospace, Menlo, Consolas, monospace`; ctx.fillStyle = '#c8ffe0'; ctx.textBaseline = 'middle';
    ctx.fillText(`${G.level + 1} · ${G.levelName}`, w / 2, A.y);
    for (const [ax, d] of [[A.lx, -1], [A.rx, 1]]) {
      const p = new Path2D(); p.moveTo(ax - d * 7, A.y - 11); p.lineTo(ax + d * 9, A.y); p.lineTo(ax - d * 7, A.y + 11); p.closePath();
      glow(ctx, p, '#5dffb8', '#e0fff0', 1.2, a);
    }
    ctx.font = '400 11px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#5faf8a';
    ctx.fillText(G.glyphs.device === 'touch' ? 'tap the arrows to choose' : G.glyphs.device === 'pad' ? 'left · right to choose' : '← → to choose', w / 2, A.y + 24);
    // calm or race, once racing is open (finish the game); racing, who you race
    if (G.raceOpen) {
      const M = titleModes(w, h);
      for (const [x, lab, on] of [[M.calm, 'CALM', !G.race], [M.race, 'RACE', G.race]]) {
        const p = new Path2D(); p.rect(x - 50, M.y - 15, 100, 30);
        if (on) { ctx.fillStyle = 'rgba(20,70,52,0.75)'; ctx.fill(p); glow(ctx, p, '#5dffb8', '#e0fff0', 1, a); }
        ctx.font = `${on ? 800 : 500} 15px ui-monospace, Menlo, Consolas, monospace`; ctx.fillStyle = on ? '#e0fff0' : '#5faf8a';
        ctx.fillText(lab, x, M.y + 1);
      }
      ctx.font = '600 13px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#8fd8f0';
      if (G.race) ctx.fillText(G.ghost ? `racing ${G.ghost.initials} · ${fmtTime(G.ghost.seconds)}` : 'no one to race yet: set the time', w / 2, M.y + 30);
    }
    ctx.textBaseline = 'alphabetic';
  }
  const blink = 0.55 + 0.45 * sin(G.time * 3);
  ctx.globalAlpha = a * blink;
  ctx.font = `600 ${15}px ui-monospace, Menlo, Consolas, monospace`;
  ctx.fillStyle = '#c8ffe0';
  // Embedded in another page, a game hears no keys until it has been clicked once, and
  // no page can get round that. Say so, rather than "press any key" to a deaf game.
  const dev = G.glyphs.device;
  const prompt = dev === 'touch' ? 'TAP TO BEGIN' : dev === 'pad' ? 'PRESS A' : G.focused ? 'PRESS ANY KEY' : 'CLICK ONCE TO PLAY';
  ctx.fillText(prompt, w / 2, h * 0.8);
  ctx.globalAlpha = a * 0.85;
  const ctl = dev === 'touch' ? 'THUMB move · JUMP jump, hold to glide · ⚔ strike, grab, hold to swing'
    : dev === 'pad' ? 'stick move · A jump, hold to glide · X strike, grab, hold to swing · START ' + (desktop ? 'menu' : 'pause')
    : `←→↑↓ or WASD move · SPACE / Z / J jump, hold to glide · X / K strike, grab, hold to swing · ${desktop ? 'ESC menu' : 'P pause'}`;
  ctx.font = '400 12px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillStyle = '#5faf8a';
  ctx.textAlign = 'center';
  ctx.fillText(ctl, w / 2, h * 0.8 + 26);
  // the game beaten: ask, once, quietly, for a rating (itch takes it on its own page)
  if (G.raceOpen && G.onItch) {
    const B = titleRate(w, h);
    ctx.globalAlpha = a;
    const p = new Path2D(); p.rect(B.x - B.w / 2, B.y - B.h / 2, B.w, B.h);
    ctx.fillStyle = 'rgba(40,34,8,0.6)'; ctx.fill(p); glow(ctx, p, '#ffd66e', '#fff4d0', 1, a);
    ctx.font = '700 13px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#ffe9a8'; ctx.textBaseline = 'middle';
    ctx.fillText('★ ENJOYED IT? RATE IT ON ITCH.IO', B.x, B.y + 1);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.globalAlpha = 1;
}

// Where the title's rating button is, for drawing and for tapping.
export function titleRate(w, h) {
  return { x: w / 2, y: min(h - 22, h * 0.8 + 54), w: min(w - 32, 300), h: 30 };
}

// Where the title's CALM and RACE are, for drawing and for tapping.
export function titleModes(w, h) {
  const A = titleArrows(w, h);
  return { y: A.y + 56, calm: w / 2 - 62, race: w / 2 + 62 };
}

// Where the title's level arrows are, for drawing and for tapping.
export function titleArrows(w, h) {
  const y = h * 0.24 + min(1, w / 640) * 60 + 18;
  const half = min(170, w * 0.38);
  return { y, lx: w / 2 - half, rx: w / 2 + half, r: 34 };
}

// The level's name as you arrive, fading.
export function drawBanner(R, G) {
  if (!G.started || G.bannerT <= 0 || G.won) return;
  const { ctx, canvas } = R;
  const d = R.dpr;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const w = canvas.width / d, h = canvas.height / d;
  const a = min(1, G.bannerT / 0.8) * min(1, (2.6 - G.bannerT) / 0.4);
  ctx.globalAlpha = max(0, a);
  ctx.textAlign = 'center';
  ctx.globalCompositeOperation = 'lighter';
  ctx.font = `800 ${w < 420 ? 26 : 36}px ui-monospace, Menlo, Consolas, monospace`;
  ctx.fillStyle = R.T.banner || (G.world.theme === 'marsh' ? '#ffc070' : '#5dff62');
  ctx.fillText(G.levelName, w / 2, h * 0.3);
  ctx.globalCompositeOperation = 'source-over';
  ctx.font = '500 12px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#c8ffe0';
  ctx.fillText(G.world.subtitle || `level ${G.level + 1}`, w / 2, h * 0.3 + 24);
  ctx.globalAlpha = 1;
}

export function drawWin(R, G) {
  const { ctx, canvas } = R;
  const d = R.dpr;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const w = canvas.width / d, h = canvas.height / d;
  const a = min(1, G.winT * 1.5);
  ctx.globalAlpha = a;
  // darker than it was: the board and the initials sit over the goal itself
  ctx.fillStyle = 'rgba(0,8,6,0.72)'; ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.globalCompositeOperation = 'lighter';
  const top = h < 520 ? h * 0.13 : h * 0.18;
  ctx.font = `800 ${w < 480 ? 34 : 48}px ui-monospace, Menlo, Consolas, monospace`; ctx.fillStyle = '#ff7ae0';
  ctx.fillText(G.world.goalName || (G.world.theme === 'marsh' ? 'THE LOTUS' : 'THE FLOWER'), w / 2, top);
  ctx.globalCompositeOperation = 'source-over';
  const res = G.result, ms = res ? res.ms : G.runTime * 1000;
  const dev = G.glyphs.device, J = dev === 'touch' ? 'JUMP' : dev === 'pad' ? 'A' : 'SPACE', X = dev === 'touch' ? '⚔' : 'X';
  if (!G.race) {
    // calm: what you caught, and on
    ctx.font = '500 15px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#8fd8f0';
    ctx.fillText(`${G.mantis.kills} prey · best air chain ×${G.mantis.bestCombo}`, w / 2, top + 44);
    if (G.unlocked) {
      ctx.font = '800 17px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#ffd36a';
      ctx.fillText('RACING IS OPEN', w / 2, top + 100);
      ctx.font = '500 13px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#c8ffe0';
      ctx.fillText('choose RACE on the title screen: a clock, ghosts, and a leaderboard', w / 2, top + 124);
    }
    ctx.fillStyle = '#6fbf9a'; ctx.font = '400 13px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(dev === 'touch' ? `tap · next: ${G.nextLevelName}    ${X} · play it again` : `${J} · next: ${G.nextLevelName}    ${X} · play it again`, w / 2, h - 28);
    ctx.globalAlpha = 1;
    return;
  }
  // the score, counting up; under it what made it
  const sc = res && res.score != null ? res.score : 0, up = min(1, max(0, (G.winT - 0.3) / 1.6)), ease = 1 - (1 - up) ** 3;
  ctx.font = '800 34px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#e8fff4';
  ctx.fillText(fmtScore(sc * ease), w / 2, top + 46);
  if (res) {
    ctx.font = '500 13px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#8fd8f0';
    let line = `${fmtTime(ms / 1000)}  ·  prey ${fmtScore(res.pts || 0)}  +  time ${fmtScore(res.bonus || 0)}   (×${res.mult || 1})`;
    if (res.vs && res.vs.score) line += res.vs.score < sc ? `  ·  beat ${res.vs.initials}` : `  ·  ${res.vs.initials} ahead`;
    ctx.globalAlpha = a * min(1, up * 3);
    ctx.fillText(line, w / 2, top + 72);
    ctx.globalAlpha = a;
  }
  const E = G.entry;
  if (E && !E.done) {
    // your initials, arcade style
    const L = entryLayout(w, h);
    ctx.font = '600 12px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#7fbf9f';
    // each label over its own group (in a row on a short screen)
    const B0 = L.boxes[0], B2 = L.boxes[2];
    ctx.fillText('YOUR INITIALS', (B0.x + B2.x + B2.w) / 2, B0.y - (L.short ? 28 : 34));
    L.boxes.forEach((b, i) => {
      const p = new Path2D(); p.rect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = 'rgba(20,70,52,0.7)'; ctx.fill(p);
      glow(ctx, p, i === E.i ? '#ffe680' : '#5dffb8', '#e0fff0', i === E.i ? 1.4 : 0.8, 0.9);
      ctx.font = '800 34px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = i === E.i ? '#fff4c0' : '#e0fff0'; ctx.textBaseline = 'middle';
      ctx.fillText(E.letters[i], b.x + b.w / 2, b.y + b.h / 2 + 2);
      ctx.font = '600 12px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#7fbf9f';
      ctx.fillText('▲', b.x + b.w / 2, b.y - 12); ctx.fillText('▼', b.x + b.w / 2, b.y + b.h + 12);
      ctx.textBaseline = 'alphabetic';
    });
    // and your ghost's colour
    L.swatches.forEach((c, k) => {
      const col = GHOST_COLORS[k];
      ctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; ctx.globalAlpha = k === E.color ? 1 : 0.55;
      ctx.beginPath(); ctx.arc(c.x, c.y, k === E.color ? c.r + 2 : c.r, 0, PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      if (k === E.color) { ctx.strokeStyle = E.i === 3 ? '#ffe680' : '#e0fff0'; ctx.lineWidth = E.i === 3 ? 3 : 2; ctx.beginPath(); ctx.arc(c.x, c.y, c.r + 6, 0, PI * 2); ctx.stroke(); }
    });
    ctx.font = '600 11px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#7fbf9f';
    const S0 = L.swatches[0], S3 = L.swatches[L.short ? 3 : L.swatches.length - 1];
    ctx.fillText('YOUR GHOST', (S0.x + S3.x) / 2, S0.y - (L.short ? 20 : 22));
    if (dev === 'touch') {
      const o = L.ok, p = new Path2D(); p.rect(o.x, o.y, o.w, o.h);
      ctx.fillStyle = 'rgba(20,70,52,0.8)'; ctx.fill(p); glow(ctx, p, '#5dffb8', '#e0fff0', 1, 0.9);
      ctx.font = '700 15px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#e0fff0'; ctx.textBaseline = 'middle';
      ctx.fillText('OK', o.x + o.w / 2, o.y + o.h / 2 + 1); ctx.textBaseline = 'alphabetic';
    } else {
      ctx.font = '400 12px ui-monospace, Menlo, Consolas, monospace'; ctx.fillStyle = '#6fbf9a';
      ctx.fillText(dev === 'pad' ? '↑ ↓ letter or colour · ← → move · A next' : 'type them · → then ↑ ↓ for the colour · ENTER to keep', w / 2, L.short ? L.boxes[0].y + L.boxes[0].h + 34 : L.ok.y + 20);
    }
  } else if (res) {
    drawBoard(ctx, G, res, boardPanel(w, h));
    ctx.fillStyle = '#6fbf9a'; ctx.font = '400 13px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(dev === 'touch' ? `tap · next: ${G.nextLevelName}    ${X} · race again` : `${J} · next: ${G.nextLevelName}    ${X} · race again`, w / 2, h - 28);
  }
  ctx.globalAlpha = 1;
}
// The leaderboard at the goal: a panel, plainly a board. Always the top five (scroll for
// more: the stick, the arrow keys, the wheel, a finger), your row lit, and your best
// under it when it is further down.
export function boardPanel(w, h) {
  const top = h < 520 ? h * 0.13 : h * 0.18, rowH = h < 520 ? 27 : 34, pw = min(400, w - 32);
  return { x: w / 2 - pw / 2, y: top + (h < 520 ? 84 : 92), w: pw, h: 44 + 5 * rowH + 8, rowH, room: h >= 520 };
}
function drawBoard(ctx, G, res, P) {
  const B = res.board, mono = 'ui-monospace, Menlo, Consolas, monospace';
  const box = new Path2D(); box.rect(P.x, P.y, P.w, P.h);
  ctx.fillStyle = 'rgba(2,18,14,0.88)'; ctx.fill(box); glow(ctx, box, '#5dffb8', '#e0fff0', 1, 0.7);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left'; ctx.font = `800 16px ${mono}`; ctx.fillStyle = '#ffd36a';
  ctx.fillText('LEADERBOARD', P.x + 16, P.y + 22);
  ctx.textAlign = 'right'; ctx.font = `600 12px ${mono}`; ctx.fillStyle = '#8ec8c4';
  ctx.fillText(G.levelName + (B ? ` · ${B.rows.length} ${B.rows.length === 1 ? 'run' : 'runs'}` : '') + (B && !B.online ? ' · offline' : ''), P.x + P.w - 16, P.y + 22);
  if (!B) { ctx.textAlign = 'center'; ctx.fillStyle = '#7fbf9f'; ctx.fillText('…', P.x + P.w / 2, P.y + P.h / 2); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; return; }
  const rows = B.rows, me = rows.findIndex(r => r.mine), s0 = min(G.boardScroll || 0, max(0, rows.length - 5));
  for (let j = 0; j < 5; j++) {
    const i = s0 + j, r = rows[i];
    if (!r) break;
    const y = P.y + 44 + j * P.rowH + P.rowH / 2;
    if (r.mine) { ctx.fillStyle = 'rgba(255,214,110,0.16)'; ctx.fillRect(P.x + 6, y - P.rowH / 2 + 2, P.w - 12, P.rowH - 4); }
    ctx.textAlign = 'right'; ctx.font = `600 15px ${mono}`; ctx.fillStyle = r.mine ? '#ffe680' : '#8ec8c4';
    ctx.fillText(`${i + 1}`, P.x + 44, y);
    const col = GHOST_COLORS[r.color | 0] || GHOST_COLORS[0];
    ctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; ctx.beginPath(); ctx.arc(P.x + 62, y, 6, 0, PI * 2); ctx.fill();
    ctx.textAlign = 'left'; ctx.font = `800 22px ${mono}`; ctx.fillStyle = r.mine ? '#fff4c0' : '#e8fff4';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
    ctx.fillText(r.initials, P.x + 80, y + 1);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.textAlign = 'right'; ctx.font = `700 18px ${mono}`; ctx.fillStyle = r.mine ? '#fff4c0' : '#c8ffe0';
    ctx.fillText(fmtScore(r.score || 0), P.x + P.w - 18, y + 1);
    ctx.font = `500 12px ${mono}`; ctx.fillStyle = r.mine ? '#d8c890' : '#6f9f8f';
    ctx.fillText(fmtTime(r.ms / 1000), P.x + P.w - 130, y + 1);
  }
  // more above or below
  ctx.textAlign = 'center'; ctx.font = `600 12px ${mono}`; ctx.fillStyle = '#7fbf9f';
  if (s0 > 0) ctx.fillText('▲', P.x + P.w - 10, P.y + 44);
  if (s0 + 5 < rows.length) ctx.fillText('▼', P.x + P.w - 10, P.y + P.h - 8);
  // under it, only when there is something to say: where you stand, out of sight; and
  // that there is more to see (room allowing)
  const out = me >= 0 && (me < s0 || me >= s0 + 5);
  const line = [out ? `your best: #${me + 1}  ${rows[me].initials}  ${fmtScore(rows[me].score || 0)}` : '', res.best === false ? 'your best stands' : ''].filter(Boolean).join('  ·  ');
  if (line) { ctx.font = `600 13px ${mono}`; ctx.fillStyle = '#ffe680'; ctx.fillText(line, P.x + P.w / 2, P.y + P.h + 16); }
  if (rows.length > 5 && !line && P.room) { ctx.fillStyle = '#4f8f6f'; ctx.font = `400 11px ${mono}`; ctx.fillText(G.glyphs.device === 'touch' ? 'drag to see more' : '↑ ↓ to see more', P.x + P.w / 2, P.y + P.h + 16); }
  ctx.textBaseline = 'alphabetic';
}
// where the initials' boxes and the OK button are, for drawing and for tapping
export function entryLayout(w, h) {
  if (h < 520) {
    // a short screen (a phone held sideways): one row, the letters, the colours in two
    // rows of four, and OK, all under the score
    const bw = 48, bh = 54, gap = 12, sr = 10, sg = 28, okw = 92;
    const row = 3 * bw + 2 * gap + 34 + 3 * sg + 2 * sr + 34 + okw, x0 = w / 2 - row / 2, y = h * 0.13 + 128;
    const sx0 = x0 + 3 * bw + 2 * gap + 34 + sr, cy = y + bh / 2;
    return { boxes: [0, 1, 2].map(i => ({ x: x0 + i * (bw + gap), y, w: bw, h: bh })),
      swatches: GHOST_COLORS.map((c, k) => ({ x: sx0 + (k % 4) * sg, y: cy + (k < 4 ? -15 : 15), r: sr })),
      ok: { x: x0 + row - okw, y: cy - 21, w: okw, h: 42 }, short: true };
  }
  const bw = 54, bh = 64, gap = 16, y = (h < 520 ? h * 0.13 : h * 0.18) + 130;
  const x0 = w / 2 - (3 * bw + 2 * gap) / 2;
  const sr = 12, sgap = 34, sy = y + bh + 62, sx0 = w / 2 - (GHOST_COLORS.length - 1) * sgap / 2;
  return { boxes: [0, 1, 2].map(i => ({ x: x0 + i * (bw + gap), y, w: bw, h: bh })),
    swatches: GHOST_COLORS.map((c, k) => ({ x: sx0 + k * sgap, y: sy, r: sr })),
    ok: { x: w / 2 - 60, y: sy + 30, w: 120, h: 42 } };
}

// joints as dots, bones as lines: for tuning the rig
function drawSkeleton(R, m) {
  const { ctx } = R;
  const dot = (p, c, r = 1.6) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, PI * 2); ctx.fill(); };
  const line = (a, b, c) => { ctx.strokeStyle = c; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); };
  for (const l of m.rig.legs) {
    const c = l.d.near ? '#ff0' : '#f80';
    line(l.hip, l.knee, c); line(l.knee, l.ankle, c); line(l.ankle, l.foot, c);
    dot(l.hip, '#f0f'); dot(l.knee, c); dot(l.ankle, c); dot(l.foot, l.planted ? '#0f0' : '#f00', 2.2);
  }
  for (const f of m.rig.fore) {
    const c = f.near ? '#0ff' : '#08f';
    line(f.shoulder, f.coxaEnd, c); line(f.coxaEnd, f.elbow, c); line(f.elbow, f.claw, c);
    dot(f.shoulder, '#f0f'); dot(f.coxaEnd, c); dot(f.elbow, c); dot(f.claw, '#fff');
  }
  dot(m.pos, '#fff', 2.5);
}

// The pause screen is the controls reference. On a touch screen (or with a mouse) it
// also has buttons: there is no keyboard to press P, M or R with. Wide screens put the
// buttons in a column beside the controls; tall ones stack them underneath.
// (mode, for the desktop menu: '' playing, 'title', 'pitch' the demo's last screen, 'end' that
// screen come to by finishing)
export function pauseMenu(w, h, mode = '') {
  const side = w > h * 1.3;
  if (desktop) return desktopMenu(w, h, side, mode);
  const bw = side ? min(240, w * 0.3) : min(260, w - 40), bh = side ? 40 : 44, gap = side ? 10 : 12;
  const x = side ? w - bw - max(24, w * 0.05) : w / 2 - bw / 2;
  const y0 = side ? h / 2 - (3 * bh + 2 * gap) / 2 + 10 : h - 3 * (bh + gap) - max(24, h * 0.05);
  return [
    { id: 'resume', label: 'RESUME', x, y: y0, w: bw, h: bh },
    { id: 'retry', label: 'RETRY FROM CHECKPOINT', x, y: y0 + bh + gap, w: bw, h: bh },
    { id: 'sound', label: 'SOUND', x, y: y0 + 2 * (bh + gap), w: bw, h: bh },
  ];
}

// The desktop build's: everything a window needs, worked by keys, a pad or the mouse.
// Over the title there is nothing to go back to but the title.
function desktopMenu(w, h, side, mode) {
  const pitch = mode === 'pitch' || mode === 'end';
  const ids = pitch ? [...(DEMO.store ? [['store', 'SEE IT ON STEAM']] : []), ['resume', mode === 'end' ? 'BACK TO THE TITLE' : 'BACK'], ['quit', 'QUIT']]
    : mode === 'title' ? [['resume', 'BACK'], ['sound', 'SOUND'], ['music', 'MUSIC'], ['full', 'FULLSCREEN'], ['quit', 'QUIT']]
    : [['resume', 'RESUME'], ['retry', 'RETRY FROM CHECKPOINT'], ['sound', 'SOUND'], ['music', 'MUSIC'], ['full', 'FULLSCREEN'], ['title', 'CHOOSE A LEVEL'], ['quit', 'QUIT']];
  if (DEMO && !pitch) ids.splice(-1, 0, ['pitch', 'THE FULL GAME']);
  const n = ids.length, gap = 8, bh = min(40, (h * (side ? 0.8 : 0.45)) / n - gap), bw = min(side ? 250 : 260, side ? w * 0.3 : w - 40);
  const x = side ? w - bw - max(24, w * 0.05) : w / 2 - bw / 2;
  const y0 = pitch ? h - n * (bh + gap) - max(16, h * 0.04) : side ? h / 2 - (n * (bh + gap) - gap) / 2 : h - n * (bh + gap) - 16;
  return ids.map(([id, label], i) => ({ id, label, x, y: y0 + i * (bh + gap), w: bw, h: bh }));
}

const CONTROLS = [
  ['move · climb · aim', '{move} {up} {down}'],
  ['jump · hold for height', '{jump}'],
  ['glide', 'hold {jump} while falling'],
  ['charged jump', 'hold {down}, then {jump}'],
  ['rebound off a leaf', '{jump} as you land'],
  ['catch a vine', 'jump into it · {up} climbs · {jump} leaps off'],
  ['strike · lunge · grab', '{act} · hold it to swing on a stem'],
  ['swing', '{move} pumps · {up} {down} reel · {jump} leaps off'],
  ['go round a branch end', 'hold {down} at the tip'],
];

/* The pause screen in its level's colours: the meadow's green, the marsh's mist, the spore
   moon's violet, the volcano's embers, the Caribbean's gold on turquoise. */
const PAUSE_UI = {
  meadow:      { veil: 'rgba(0,8,6,0.82)',    title: '#5dff62', label: '#7fbf9f', text: '#c8ffe0', btn: 'rgba(20,70,52,0.7)',  edge: '#5dffb8', core: '#e0fff0', cap: { fill: 'rgba(20,70,52,0.85)', edge: 'rgba(140,255,200,0.85)', text: '#e8fff4' } },
  marsh:       { veil: 'rgba(2,10,14,0.84)',  title: '#7fe8d8', label: '#7fb2b0', text: '#d0f4f0', btn: 'rgba(18,58,64,0.7)',  edge: '#6fd8cc', core: '#e4fffb', cap: { fill: 'rgba(18,58,64,0.85)', edge: 'rgba(150,235,225,0.85)', text: '#e8fffc' } },
  alien:       { veil: 'rgba(10,4,18,0.84)',  title: '#d08aff', label: '#a88cc8', text: '#ecd8ff', btn: 'rgba(52,22,76,0.7)',  edge: '#c08aff', core: '#f6eaff', cap: { fill: 'rgba(52,22,76,0.85)', edge: 'rgba(214,170,255,0.85)', text: '#f8eeff' } },
  prehistoric: { veil: 'rgba(16,6,2,0.84)',   title: '#ff9a3a', label: '#c89a78', text: '#ffe2c8', btn: 'rgba(78,30,10,0.72)', edge: '#ff8a3a', core: '#fff0e0', cap: { fill: 'rgba(78,30,10,0.85)', edge: 'rgba(255,170,110,0.85)', text: '#fff2e4' } },
  harbour:     { veil: 'rgba(2,14,20,0.82)',  title: '#ffd36a', label: '#8ec8c4', text: '#fff0cc', btn: 'rgba(10,64,72,0.72)', edge: '#ffc85a', core: '#fff6dc', cap: { fill: 'rgba(10,64,72,0.85)', edge: 'rgba(255,214,130,0.85)', text: '#fff8e4' } },
};
export function drawPause(R, G) {
  const U = PAUSE_UI[G.world.theme] || PAUSE_UI.meadow;
  KEYCAP = U.cap;
  try { drawPauseIn(R, G, U); } finally { KEYCAP = null; }
}
function drawMenu(ctx, G, U, menu) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  for (const b of menu) {
    const p = new Path2D(); p.rect(b.x, b.y, b.w, b.h);
    // the desktop menu has one chosen: lit, its words dark on it
    const on = desktop && b === menu[G.menuI];
    ctx.fillStyle = on ? U.edge : U.btn; ctx.fill(p);
    glow(ctx, p, U.edge, U.core, on ? 2 : 1, 0.8);
    ctx.font = `700 ${b.w < 220 ? 12 : 14}px ui-monospace, Menlo, Consolas, monospace`; ctx.fillStyle = on ? '#04120e' : U.core;
    ctx.textBaseline = 'middle';
    const label = b.id === 'sound' ? (G.muted ? 'SOUND: OFF' : 'SOUND: ON')
      : b.id === 'music' ? (G.music ? 'MUSIC: ON' : 'MUSIC: OFF')
      : b.id === 'full' ? (desktop.isFullscreen() ? 'FULLSCREEN: ON' : 'FULLSCREEN: OFF') : b.label;
    ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }
}
function drawPauseIn(R, G, U) {
  const { ctx, canvas } = R;
  const d = R.dpr;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const w = canvas.width / d, h = canvas.height / d;
  const gl = G.glyphs, dev = gl.device;
  const showMenu = desktop || dev === 'touch' || G.mouseSeen;
  const menu = pauseMenu(w, h, G.pitch || (G.started ? '' : 'title')), side = w > h * 1.3;
  if (G.pitch) { drawPitch(ctx, w, h, (performance.now() - G.pitchAt) / 1000, menu, G.pitch === 'end'); drawMenu(ctx, G, U, menu); return; }
  ctx.fillStyle = U.veil; ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  // the table's area: beside the menu on a wide screen, above it on a tall one
  const ax0 = 16, ax1 = showMenu && side ? menu[0].x - 24 : w - 16;
  const aw = ax1 - ax0;
  const small = h < 520;
  ctx.globalCompositeOperation = 'lighter';
  ctx.font = `800 ${small ? 26 : 38}px ui-monospace, Menlo, Consolas, monospace`; ctx.fillStyle = U.title;
  const ty = small ? 36 : max(56, h * 0.1);
  ctx.fillText(G.started ? 'PAUSED' : 'MANTIS', ax0 + aw / 2, ty);
  ctx.globalCompositeOperation = 'source-over';
  const fs = aw < 420 ? 11 : 13;
  const y0 = ty + (small ? 24 : 38);
  // the room the table has: down to the key line, or the buttons under it
  const yEnd = dev !== 'touch' ? (showMenu && !side ? menu[0].y - 22 : h - 30) - 18 : (showMenu && !side ? menu[0].y - 10 : h - 10);
  const rows = (list, lx, colW, stacked) => {
    let y = y0;
    for (const [what, how] of list) {
      ctx.font = `500 ${fs}px ui-monospace, Menlo, Consolas, monospace`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = U.label;
      ctx.fillText(what, lx, y);
      if (stacked) {
        const n = drawKeyLine(ctx, how, gl, lx + 12, y + fs * 1.7, fs, 1, U.text, colW - 12, true);
        y += fs * 1.7 + n * fs * 1.9 + 2;
      } else {
        const n = drawKeyLine(ctx, how, gl, lx + colW * 0.42, y, fs, 1, U.text, colW * 0.58, true);
        y += max(1, n) * fs * 1.95;
      }
    }
  };
  const stacked = aw < 520;             // narrow: what on one line, how indented under it
  // a short screen: the stacked table in two columns, so it ends above the key line
  const tall = CONTROLS.length * (stacked ? fs * 3.7 : fs * 1.95);
  if (stacked && tall > yEnd - y0 && aw >= 360) {
    const half = Math.ceil(CONTROLS.length / 2), cw = (aw - 16) / 2;
    rows(CONTROLS.slice(0, half), ax0, cw, true);
    rows(CONTROLS.slice(half), ax0 + cw + 16, cw, true);
  } else {
    const colW = min(600, aw);
    rows(CONTROLS, ax0 + (aw - colW) / 2, colW, stacked);
  }
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
  if (showMenu) drawMenu(ctx, G, U, menu);
  if (dev !== 'touch') {
    const keys = desktop ? (dev === 'pad' ? '{up} {down} · {jump} choose · {pause} back' : '{up} {down} · {jump} choose · ESC back')
      : dev === 'pad' ? '{pause} resume · hold {retry} retry from checkpoint'
      : '{pause} or any key resume · hold {retry} retry from checkpoint · {mute} sound · {music} music';
    const yb = showMenu && !side ? menu[0].y - 22 : h - 30;
    drawKeyLine(ctx, G.focused ? keys : 'click the game, then press any key', gl, ax0 + aw / 2, yb, 12, 1, U.text, aw);
  }
}

/* The rating, asked for after a death once you have played a while: a card over the
   paused game, RATE or NOT NOW. Anything that would resume the game is "not now". */
export function askLayout(w, h) {
  const cw = min(w - 32, 440), ch = 196, cx = w / 2 - cw / 2, cy = h / 2 - ch / 2;
  const bw = (cw - 48) / 2, by = cy + ch - 58;
  return { card: { x: cx, y: cy, w: cw, h: ch }, rate: { x: cx + 16, y: by, w: bw, h: 42 }, no: { x: cx + 32 + bw, y: by, w: bw, h: 42 } };
}
export function drawAsk(R, G) {
  const { ctx, canvas } = R, d = R.dpr;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const w = canvas.width / d, h = canvas.height / d, L = askLayout(w, h), C = L.card;
  const mono = 'ui-monospace, Menlo, Consolas, monospace', dev = G.glyphs.device;
  ctx.fillStyle = 'rgba(0,6,6,0.55)'; ctx.fillRect(0, 0, w, h);
  const card = new Path2D(); card.rect(C.x, C.y, C.w, C.h);
  ctx.fillStyle = 'rgba(6,20,16,0.94)'; ctx.fill(card); glow(ctx, card, '#5dffb8', '#e0fff0', 1, 1);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `800 ${C.w < 360 ? 17 : 20}px ${mono}`; ctx.fillStyle = '#ffe9a8';
  ctx.fillText('HELP ME IMPROVE MANTIS', w / 2, C.y + 34);
  ctx.font = `400 ${C.w < 360 ? 11 : 12.5}px ${mono}`; ctx.fillStyle = '#c8ffe0';
  ctx.fillText('Enjoying it? A quick rating on itch.io', w / 2, C.y + 70);
  ctx.fillText('tells me what works, and helps others find it.', w / 2, C.y + 90);
  for (const [b, lab, gold] of [[L.rate, '★ RATE IT', true], [L.no, 'NOT NOW', false]]) {
    const p = new Path2D(); p.rect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = gold ? 'rgba(60,48,8,0.85)' : 'rgba(20,70,52,0.6)'; ctx.fill(p);
    glow(ctx, p, gold ? '#ffd66e' : '#5dffb8', gold ? '#fff4d0' : '#e0fff0', 1, 1);
    ctx.font = `700 14px ${mono}`; ctx.fillStyle = gold ? '#fff0c0' : '#c8ffe0';
    ctx.fillText(lab, b.x + b.w / 2, b.y + b.h / 2 + 1);
  }
  const hint = dev === 'touch' ? '' : dev === 'pad' ? 'X rate · A not now' : 'ENTER rate · SPACE not now';
  if (hint) { ctx.font = `400 11px ${mono}`; ctx.fillStyle = '#5faf8a'; ctx.fillText(hint, w / 2, C.y + C.h + 18); }
  ctx.textBaseline = 'alphabetic';
}
