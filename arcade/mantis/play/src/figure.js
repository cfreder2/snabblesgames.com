/*
 * Every mantis but you, drawn as well as you are.
 *
 * The others (the garden's crowd, the one who leaves every world ahead of you, the ending's
 * company) were line figures, and beside the painted mantis they read as diagrams of one. Here
 * they are the same animal: a real Mantis (mantis.js) stands, walks and flies on a private
 * strip of ground, its poses are drawn once with the game's own sprites (draw.js) into small
 * canvases, dyed, and laid down wherever one is wanted. A pose costs its drawing once; after
 * that a figure is one drawImage, so a crowd of forty costs less than the lines did.
 *
 *   drawFigure(ctx, { x, y, s, f, dye, pose, phase, look, rise, alpha, tilt, glow }, z)
 *     x, y    its feet (flying: its middle)          s     size (1: yours)
 *     f       the way it faces, 1 or -1 (between: turning round)
 *     dye     '#rrggbb', or null for your own green
 *     pose    'stand' | 'walk' | 'fly'               phase 0..1 through a stride or a wingbeat
 *     look    -1 (at the ground) .. 0 (ahead) .. 1 (at the sky): standing only
 *     rise    0..1, up on its legs                   glow  0..1, a soft light of its own colour
 *     z       the scale it is seen at (R.z), to pick how finely it is drawn
 *   figureReady()  false until the sprites have loaded (nothing is drawn till then)
 */
import { Mantis } from './mantis.js';
import { makeGround, stepPlants } from './plants.js';
import { drawMantis, mantisReady } from './draw.js';

const { max, min, abs, floor, round, sin, cos, PI } = Math;
const BOX = { x0: -98, x1: 82, y0: -104, y1: 14 };        // round it, from its feet, in world units
const FLY = { x0: -110, x1: 90, y0: -90, y1: 70 };        // round it in the air, from its middle
const LOOKS = 5, STRIDE = 12, BEATS = 6;
const DT = 1 / 120;
const cache = new Map();
let poses = null;

export const figureReady = () => mantisReady();

/* The poses, taken once from a mantis doing it: a deep copy of what drawing one reads. */
const copy = o => (o === null || typeof o !== 'object') ? o : Array.isArray(o) ? o.map(copy) : Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'grip' && k !== 'step' && k !== 'd' && k !== 'target').map(([k, v]) => [k, copy(v)]));
function snap(m, ox, oy) {
  const rig = copy(m.rig);
  rig.legs.forEach((l, i) => { l.d = m.rig.legs[i].d; });
  return { ox, oy, m: { pos: { ...m.pos }, vel: { ...m.vel }, upA: m.upA, fx: m.fx, facing: m.facing, state: m.state, sf: null, invuln: 0, deadT: 0, strikeT: 0, flutter: m.flutter, airT: m.airT, rig } };
}
function takePoses() {
  const ground = makeGround([[[-4000, 0], [4000, 0]]]);
  const w = { plants: [ground], bugs: [], water: [], ground, checkpoints: [], checkpoint: { x: 0, y: 0 }, spawn: { x: 0, y: -30 }, killY: 900, bounds: { x0: -4000, x1: 4000 }, waterAt: () => null };
  const m = new Mantis(w, 0, -26), inp = { stick: { x: 0, y: 0 }, jump: false, act: false, consume: () => false };
  let time = 0;
  const run = (n, each) => { for (let i = 0; i < n; i++) { time += DT; m.inputStick = inp.stick; m.update(DT, inp, time); if (each) each(); stepPlants(w.plants, DT, time, null, null, 1); m.post(DT); m.events.length = 0; } };
  const out = { stand: [], walk: [], fly: [] };
  run(200);
  for (let k = 0; k < LOOKS; k++) {
    const a = (k / (LOOKS - 1) * 2 - 1) * 1.1;
    run(110, () => { const h = m.headPos(); m.lookAt = { x: h.x + 200 * cos(a), y: h.y - 200 * sin(a) }; });
    out.stand.push(snap(m, m.pos.x, 0));
  }
  // one whole stride at a stroll, cut into even steps of the ground it covers
  inp.stick = { x: 0.6, y: 0 }; run(300);
  const x0 = m.pos.x, L = max(40, m.rig.stride || 50);
  for (let k = 0; k < STRIDE; k++) { let guard = 0; while (m.pos.x < x0 + L * k / STRIDE && guard++ < 400) run(1); out.walk.push(snap(m, m.pos.x, 0)); }
  // gliding, the wings open
  inp.stick = { x: 0.5, y: 0 }; m.leaveSurface(); m.state = 'air';
  const hang = () => { m.state = 'air'; m.pos.y = -700; m.vel.x = 160; m.vel.y = 60; m.glideT = 1; };
  inp.jump = true; run(60, hang);
  for (let k = 0; k < BEATS; k++) { run(4, hang); out.fly.push(snap(m, m.pos.x, m.pos.y)); }
  return out;
}

function picture(pose, i, dye, res) {
  const key = `${pose}${i}|${dye || ''}|${res}`;
  let c = cache.get(key);
  if (c) return c;
  if (!poses) poses = takePoses();
  const P = poses[pose][i], B = pose === 'fly' ? FLY : BOX;
  c = document.createElement('canvas'); c.width = round((B.x1 - B.x0) * res); c.height = round((B.y1 - B.y0) * res);
  const g = c.getContext('2d');
  g.setTransform(res, 0, 0, res, (-B.x0 - P.ox) * res, (-B.y0 - P.oy) * res);
  drawMantis({ ctx: g, t: 0, z: res, dpr: 1, T: {} }, P.m, {});
  if (dye) {
    // dyed: its own light and shade kept, the hue changed
    const plain = document.createElement('canvas'); plain.width = c.width; plain.height = c.height; plain.getContext('2d').drawImage(c, 0, 0);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'color'; g.fillStyle = dye; g.fillRect(0, 0, c.width, c.height);
    // and lifted a little: green is the brightest hue to the eye, the others came out dull
    g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(plain, 0, 0);
    g.restore();
  }
  cache.set(key, c);
  return c;
}

export function drawFigure(ctx, o, z = 1) {
  if (!mantisReady()) return;
  const s = o.s ?? 1, f = o.f ?? 1, pose = o.pose || 'stand', B = pose === 'fly' ? FLY : BOX, a = o.alpha ?? 1;
  if (a <= 0.003 || s <= 0) return;
  const n = pose === 'walk' ? STRIDE : pose === 'fly' ? BEATS : LOOKS;
  const i = pose === 'stand' ? round((max(-1, min(1, o.look ?? 0)) + 1) / 2 * (LOOKS - 1)) : ((floor((o.phase ?? 0) * n) % n) + n) % n;
  const px = s * z, res = px > 4 ? 6 : px > 1.8 ? 3.5 : px > 0.7 ? 1.8 : 0.9;
  const c = picture(pose, i, o.dye || null, res);
  ctx.save();
  ctx.translate(o.x, o.y);
  if (o.glow) {
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * o.glow;
    const cy = pose === 'fly' ? 0 : -46 * s, r = 105 * s, g = ctx.createRadialGradient(0, cy, 0, 0, cy, r);
    g.addColorStop(0, (o.dye || '#7dff8c') + '40'); g.addColorStop(1, (o.dye || '#7dff8c') + '00');
    ctx.fillStyle = g; ctx.fillRect(-r, cy - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = a;
  if (o.tilt) ctx.rotate(o.tilt);
  ctx.scale(s * (abs(f) < 0.08 ? 0.08 * (f < 0 ? -1 : 1) : f), s * (1 + 0.1 * (o.rise || 0)));
  ctx.drawImage(c, B.x0, B.y0, B.x1 - B.x0, B.y1 - B.y0);
  ctx.restore();
}

/* The one who leaves every world ahead of you, seen far off by its flower. `look`: 1 to the
   flower, -1 round at you; `gone`: 0..1, into the flower. */
export function drawOther(ctx, x, y, s, look, gone = 0) {
  if (gone >= 1) return;
  const T = ctx.getTransform(), f = Math.abs(look) < 0.12 ? (look < 0 ? -0.12 : 0.12) : Math.max(-1, Math.min(1, look));
  drawFigure(ctx, { x, y, s, f, dye: '#7dffc8', pose: 'stand', look: 0.5, rise: 0.3 + 0.5 * gone, alpha: 1 - gone, glow: 0.9 }, Math.hypot(T.a, T.b));
}
