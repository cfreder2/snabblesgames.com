/*
 * The ending: the game finished (calm). A short film, then racing opens. Which film depends on
 * the last level: the garden's two doors each have their own (below, THE GARDEN'S FILMS); any
 * other last level (the island of the five-level build) has the island's:
 *
 *   THE END . . .          black, the words, the dots one by one
 *   the eyes               up close on the mantis's head, out of focus; it sharpens, the
 *                          pseudopupils find you
 *   the sky                the camera draws back as it looks up: four craft come in
 *   the light              each lets down a shaft of light in its own colour, and a mantis
 *                          forms in each, two either side of you
 *   NEW GAME+ / RACE MODE  pedestals rise under all five, yours the middle and the highest
 *
 * First the camera settles on the mantis where it stands (a second before the clock's zero),
 * so the film opens on you, not wherever the camera happened to be. No press skips it
 * until the four have come and racing has opened; then a press goes to the title, on RACE.
 * main.js runs the clock, hands the camera and the eyes to this, and draws it.
 */
import { GHOST_COLORS } from './ghost.js';
import { drawFigure } from './figure.js';

export const ENDING = 22;            // seconds, to the prompt
const CREW = [                       // the four: where they stand (from you), their colour, how high they go
  { dx: -330, col: 1, lift: 70 }, { dx: -165, col: 2, lift: 120 },
  { dx: 165, col: 4, lift: 120 }, { dx: 330, col: 0, lift: 70 },
];
const ME_LIFT = 185;
const ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
const span = (t, a, b) => ease((t - a) / (b - a));
const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export const SETTLE = 1;             // seconds the camera takes to come round to the mantis
export const SKIPPABLE = ENDING;     // the four up on their pedestals, NEW GAME+ shown: a press goes on

// begun where the mantis stands: the ground under its feet, which way it faces, and where
// the camera was, to come round from. A world with doors of its own (the garden: `doorGoal`,
// `onwardGoal`, `endingStage`) gets its own film, the one for the door it was won by.
// (names: the worlds' names in order, for the way between them; main.js passes them, as this
// file is drawn from draw.js, which the worlds import: it cannot import them itself)
export function startEnding(m, cam, world = m.world, names = []) {
  if (world && (world.endingStage || world.doorGoal || world.onwardGoal)) return startFilm(m, cam, world, names);
  return startIsland(m, cam);
}
function startIsland(m, cam) {
  let gy = m.pos.y + 30;
  for (const l of m.rig.legs) if (l.foot) gy = Math.max(gy, l.foot.y);
  // A goal that is a flower high on its stem (every world's but the harbour's): the ending
  // is not held up there, its pedestals standing on nothing. It is on the ground under the
  // flower, and the mantis is set down on it once the screen has gone dark (main.js: drop).
  let floor = null;
  for (const ch of (m.world.ground ? m.world.ground.chains : [])) {
    const p = ch.poly; if (!p || ch.slick || p.inside || p.under) continue;
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1]; if (bx <= ax || m.pos.x < ax || m.pos.x > bx) continue;
      const y = ay + (by - ay) * (m.pos.x - ax) / (bx - ax);
      if (y > m.pos.y && (floor === null || y < floor)) floor = y;
    }
  }
  const drop = floor !== null && floor - gy > 80;
  if (drop) gy = floor;
  return { kind: 'island', end: ENDING, skip: SKIPPABLE, t: cam ? -SETTLE : 0, x: m.pos.x, y: drop ? floor - 30 : m.pos.y, gy, fx: m.facing || 1, cam: cam && { ...cam }, drop };
}

// the music for the moment: quiet for the words, the island, the craft, then the flight
export function endingMusic(E) {
  if (E.kind === 'home') return E.t < FILM.home.scene ? 'hush' : E.t < FILM.home.scene + 13.2 ? 'meadow' : 'flight';
  if (E.kind === 'onward') return E.t < FILM.onward.out ? 'first' : 'flight';
  if (E.t < 4.2) return null;
  if (E.t < 9.5) return 'island';
  if (E.t < 16.5) return 'spore';
  return 'flight';
}

// the camera: up close on the head, drawing back and up to the sky over the island
export function endingCamera(E, m, zN, cw = 1280, ch = 720) {
  if (E.kind !== 'island') return filmCamera(E, zN, cw, ch);
  const h = m.headPos();
  // first, round to the mantis at the zoom it was at, and held there while the dark comes
  // down; the close-up begins only once the screen is black
  if (E.t < 0.8 && E.cam) {
    const u = ease(E.t / SETTLE + 1);
    return { x: E.cam.x + (m.pos.x - E.cam.x) * u, y: E.cam.y + (m.pos.y - E.cam.y) * u, z: E.cam.z };
  }
  const out = span(E.t, 8, 12.5);
  const zClose = zN * 9, zWide = zN * 0.62;
  const z = zClose * Math.pow(zWide / zClose, out);
  const lift = span(E.t, 17.5, 20.5) * ME_LIFT;
  const x = h.x + (E.x - h.x) * out, y = h.y + (E.gy - 300 - h.y) * out;
  return { x, y, z };
}

// where the eyes look: ahead of the face as they find you, then up to the craft
export function endingLook(E, m) {
  if (E.kind !== 'island') return filmLook(E, m);
  const h = m.headPos();
  if (E.t < 8.2) return { x: h.x + E.fx * 40, y: h.y + 6 };
  return { x: E.x + E.fx * 60, y: E.gy - 450 };
}

// how far the mantis (yours) is raised, for drawing it on its pedestal
// (in the garden's films, once it has gone through, it is not drawn: put far out of sight)
export const endingLift = E => E.kind === 'island' ? span(E.t, 17.5, 20.5) * ME_LIFT : hidden(E) ? 1e5 : 0;

// how blurred the world is up close (the eyes coming into focus)
export const endingBlur = E => E.kind !== 'island' || E.t < 4.2 ? 0 : 14 * (1 - span(E.t, 4.6, 7.4));

/* In the world, before your mantis: the craft, their light, the four, the pedestals. */
export function drawEndingWorld(R, E) {
  if (E.kind !== 'island') return drawFilmWorld(R, E);
  const { ctx } = R, t = E.t, gy = E.gy;
  const arrive = span(t, 9.5, 13);
  ctx.save();
  CREW.forEach((c, i) => {
    const C = GHOST_COLORS[c.col], cx = E.x + c.dx;
    // the craft: in from high above, each a little after the last, then hovering
    const a = ease((arrive * 1.6 - i * 0.15));
    const sx = cx + (i < 2 ? -1 : 1) * 900 * (1 - a), sy = gy - 450 - 700 * (1 - a) + Math.sin(t * 1.7 + i) * 6;
    if (a > 0) {
      // the beam, once it is over its place
      const on = span(t, 13 + i * 0.6, 13.6 + i * 0.6) * (1 - span(t, 20.5, 22));
      if (on > 0) {
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createLinearGradient(0, sy, 0, gy);
        g.addColorStop(0, rgba(C, 0.55 * on)); g.addColorStop(1, rgba(C, 0.12 * on));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(sx - 26, sy + 10); ctx.lineTo(sx + 26, sy + 10); ctx.lineTo(cx + 70, gy); ctx.lineTo(cx - 70, gy); ctx.closePath(); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
      // the saucer: a dark disc, a glowing rim of lights, a dome
      ctx.fillStyle = '#10141c';
      ctx.beginPath(); ctx.ellipse(sx, sy, 78, 18, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgba(C, 0.95); ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = rgba(C, 0.35);
      ctx.beginPath(); ctx.ellipse(sx, sy - 12, 30, 20, 0, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = rgba(C, 0.8); ctx.lineWidth = 1.5; ctx.stroke();
      for (let k = 0; k < 7; k++) {
        const u = (k / 7 + t * 0.4) % 1, lx = sx + Math.cos(u * Math.PI * 2) * 62, ly = sy + Math.sin(u * Math.PI * 2) * 12;
        ctx.fillStyle = Math.sin(u * Math.PI * 2) > -0.2 ? '#ffffff' : rgba(C, 0.6);
        ctx.beginPath(); ctx.arc(lx, ly, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
    // its pedestal, rising
    const lift = span(t, 17.5, 20.5) * c.lift;
    if (lift > 0) pedestal(ctx, cx, gy, lift, C);
  });
  // yours, the middle and the highest
  const me = endingLift(E);
  if (me > 0) pedestal(ctx, E.x, gy, me, [125, 255, 140]);
  // the four, forming in the light, then raised with their pedestals
  CREW.forEach((c, i) => {
    const k = span(t, 13.4 + i * 0.6, 14.8 + i * 0.6);
    if (k <= 0) return;
    const lift = span(t, 17.5, 20.5) * c.lift, x = E.x + c.dx, face = c.dx < 0 ? 1 : -1;
    drawFigure(ctx, { x, y: gy - lift, f: face, dye: hex(GHOST_COLORS[c.col]), alpha: k, look: 0.5 * span(t, 20.5, 21.5), rise: 0.3 * Math.sin(t * 1.1 + i), glow: 0.8 }, R.z);
    if (k < 1) {
      // sparkle as it forms
      ctx.globalCompositeOperation = 'lighter';
      for (let s = 0; s < 10; s++) {
        const a2 = s * 2.4 + t * 3, r = 20 + 50 * (1 - k);
        ctx.fillStyle = rgba(GHOST_COLORS[c.col], 0.8 * (1 - k));
        ctx.beginPath(); ctx.arc(x + Math.cos(a2) * r, E.y - lift + Math.sin(a2) * r * 0.6, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  });
  ctx.restore();
}

function pedestal(ctx, x, gy, h, C) {
  const w = 92, top = gy - h;
  ctx.fillStyle = '#1a1d24';
  ctx.fillRect(x - w / 2, top, w, h);
  ctx.fillStyle = '#262a34';
  ctx.fillRect(x - w / 2 - 10, top - 10, w + 20, 12);              // the cap
  ctx.fillRect(x - w / 2 - 6, gy - 12, w + 12, 12);                // the foot
  ctx.strokeStyle = rgba(C, 0.85); ctx.lineWidth = 2;
  ctx.strokeRect(x - w / 2 - 10, top - 10, w + 20, 12);
  ctx.strokeStyle = rgba(C, 0.35); ctx.lineWidth = 1.2;
  for (const f of [-0.25, 0, 0.25]) { ctx.beginPath(); ctx.moveTo(x + f * w, top + 4); ctx.lineTo(x + f * w, gy - 14); ctx.stroke(); }
}

/* Over the screen: the black and the words. */
export function drawEndingOverlay(R, E, dev) {
  if (E.kind !== 'island') return drawFilmOverlay(R, E, dev);
  const { ctx, canvas } = R, d = R.dpr, w = canvas.width / d, h = canvas.height / d, t = E.t;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  // black: down over the treasure, held for the words, lifting on the eyes
  const black = t < 0.8 ? t / 0.8 : t < 4.2 ? 1 : 1 - span(t, 4.2, 5.4);
  if (black > 0) { ctx.fillStyle = `rgba(0,0,0,${black})`; ctx.fillRect(0, 0, w, h); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const mono = 'ui-monospace, Menlo, Consolas, monospace';
  if (t > 0.8 && t < 4.2) {
    const a = Math.min(span(t, 0.8, 1.6), 1 - span(t, 3.5, 4.1));
    ctx.font = `800 ${Math.min(64, w / 9)}px ${mono}`; ctx.fillStyle = `rgba(232,255,244,${a})`;
    const dots = Math.max(0, Math.min(3, Math.floor((t - 1.6) / 0.45)));
    ctx.fillText('THE END' + '.'.repeat(dots) + ' '.repeat(3 - dots), w / 2, h / 2);
  }
  drawOffer(ctx, w, h, t, 16.5, ENDING, dev);
  ctx.textBaseline = 'alphabetic';
}
// NEW GAME+ and RACE MODE, from `at`; and, once a press goes on (`skip`), what to press
function drawOffer(ctx, w, h, t, at, skip, dev) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (t > at) {
    const a = span(t, at, at + 1);
    ctx.font = `800 ${Math.min(48, w / 12)}px ${MONO}`; ctx.fillStyle = `rgba(255,214,110,${a})`;
    ctx.fillText('NEW GAME+', w / 2, h * 0.09);
    ctx.font = `700 ${Math.min(22, w / 26)}px ${MONO}`; ctx.fillStyle = `rgba(232,255,244,${a})`;
    ctx.fillText('RACE MODE', w / 2, h * 0.09 + Math.min(40, w / 16));
  }
  if (t > skip) {
    const a = 0.55 + 0.45 * Math.sin(t * 3);
    ctx.font = `600 15px ${MONO}`; ctx.fillStyle = `rgba(200,255,224,${a})`;
    ctx.fillText(dev === 'touch' ? 'TAP TO RACE' : dev === 'pad' ? 'PRESS A TO RACE' : 'PRESS ANY KEY TO RACE', w / 2, h - 34);
  }
}

/* ================================================================ THE GARDEN'S FILMS

   Won at the heart of the first flower, by one of its two doors. They are played in the game
   itself, not drawn beside it: the mantis is the one you played, the others are the same animal
   (figure.js), the meadow it goes home to is the first level, and the worlds it passes on the
   way on are the worlds you crossed, seen through their doors.

   THE DOOR HOME (the plain ending)
     goodbye         it stands by the door; the one who left every world ahead of you has come up
                     to see it off, with others; it turns to them, they bow, and it goes in
     the garden      the light ebbs; the camera draws back over the first flower, open; dark
     home            the meadow, the real one, where the game began: at the end of its night the
                     flower lights, and the mantis comes out of it, glides down, and walks in the
                     grass, flowers coming up behind it. Small ones come out of the grass to it
     the petal       it sets down the petal it was given. It takes: a stem, a bud, a flower
     THE END . . .   they look up; the camera draws back on the first light. NEW GAME+

   THE WAY ON (the true ending: all fourteen petals)
     the flower      it opens wide, fourteen petals, each a world's colour; into it, after the other
     the way         door through door through door: each world you crossed, from the meadow on, fills
                     the screen, and in the middle of it the next one's flower is already opening
     on              out into a world nobody has seen, at dawn: the plain is full of flowers, and
                     out of every one of them somebody is coming. THE END . . . NEW GAME+

   main.js runs the clock and lends the films what they need of it (`E.api`): a scene to play in
   (`scene`), a look into another world (`peek`), whether they have been seen before (then a press
   skips them). */
const FILM = {
  home: { hop: 0.8, go: 4.6, in: 6, gone: 6.05, dark: 9.7, scene: 9.8, offer: 33, end: 34.5 },
  onward: { hop: 0.8, go: 3.8, in: 5.2, gone: 5.25, way: 5.8, out: 24.6, offer: 35.5, end: 37 },
};
const STEP = 0.96;                    // seconds a world fills the screen, on the way
// each world's petal, in their order (worlds/garden.js PETALS)
const HUES = [190, 42, 210, 44, 24, 8, 40, 320, 52, 34, 200, 26, 215, 300];
// the worlds on the way, in the order they were crossed: where the camera looks in each, how close
// (a share of the normal view), and its flower's hue
const WAYSIDE = [
  ['meadow', 9750, -300, 0.62, 160], ['marsh', 9000, -250, 0.6, 18], ['alien', 8300, -330, 0.55, 285], ['volcano', 9300, -330, 0.5, 14],
  ['harbour', 2150, -420, 0.42, 38], ['temple', 3000, -420, 0.5, 90], ['glacier', 5000, -420, 0.55, 190], ['nile', 2350, -560, 0.6, 42],
  ['web', 5300, -1200, 0.5, 210], ['belltower', 3300, -1650, 0.55, 44], ['workshop', 7350, -2080, 0.6, 24], ['lanterns', 7500, -1420, 0.55, 8],
  ['storm', 5900, -1500, 0.5, 40], ['nightcity', 5650, -1300, 0.6, 320], ['silo', 7300, -1000, 0.55, 52], ['house', 8700, -1660, 0.62, 34],
  ['deep', 2700, -2150, 0.6, 200], ['factory', 4400, -880, 0.6, 26], ['ring', 9900, -1500, 0.55, 215],
];
const lerp = (a, b, u) => a + (b - a) * u;
const clamp01 = u => Math.max(0, Math.min(1, u));
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const OTHER = '#7dffc8';              // the one who leaves every world ahead of you
const DYES = ['#ff9ad8', '#ffd98a', '#bfa8ff', '#7ab8ff', '#ffb07a', '#8af0a0'];
const MONO = 'ui-monospace, Menlo, Consolas, monospace';

function startFilm(m, cam, world, names) {
  const kind = world.onwardGoal && world.goal === world.onwardGoal ? 'onward' : 'home';
  const gl = kind === 'onward' ? world.onwardGoal : world.doorGoal || world.goal;
  const N = gl.chain.nodes, tip = gl.chain.plant.nodes[N[N.length - 1]];
  const given = world.endingStage && world.endingStage[kind];
  const st = given ? { x: given.x, y: given.y } : stageNear(m, world, tip);
  const F = FILM[kind];
  return {
    kind, end: F.end, skip: F.end, t: cam ? -SETTLE : 0, cam: cam && { ...cam }, names,
    sx: st.x, sy: st.y,                    // the stage: where it stands, by the door
    dx: tip.x, dy: tip.y,                  // the door: its flower
    fx: tip.x >= st.x ? 1 : -1,            // facing the door
    views: [],                             // the way's worlds, as they are looked into
  };
}

// Clear ground by the door when the world names none: where the mantis already stands, if that
// is by the door; else the floor beside the door, on the side it came from, a short way down
function stageNear(m, world, tip) {
  if (m.state === 'ground' && m.sf && Math.abs(m.pos.x - tip.x) < 360 && Math.abs(m.sf.y - tip.y) < 420) return { x: m.pos.x, y: m.sf.y };
  const side = m.pos.x <= tip.x ? -1 : 1;
  for (const s of [side, -side]) for (const off of [150, 220, 90, 300]) {
    const x = tip.x + s * off, y = floorUnder(world, x, tip.y - 40);
    if (y !== null && y - tip.y < 420) return { x, y };
  }
  return { x: m.pos.x, y: m.pos.y + 30 };
}
function floorUnder(world, x, y0) {
  let best = null;
  for (const ch of (world.ground ? world.ground.chains : [])) {
    const p = ch.poly; if (!p || ch.slick || p.inside || p.under) continue;
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1]; if (bx <= ax || x < ax || x > bx) continue;
      const y = ay + (by - ay) * (x - ax) / (bx - ax);
      if (y > y0 && (best === null || y < best)) best = y;
    }
  }
  return best;
}

/* The meadow, home. Seconds from the cut to it (E.t - FILM.home.scene). */
const HOME = { out: 2.6, free: 3, down: 5.4, small: 6.2, petal: 13.2, sprout: 14.2, bloom: 16.6, up: 17.6, back: 18, word: 19.6 };
const SMALL = [{ from: 720, to: 118, s: 0.44, v: 105, at: 0 }, { from: 900, to: 186, s: 0.36, v: 118, at: 0.5 }, { from: 1010, to: 238, s: 0.4, v: 122, at: 1.1 }];
const inMeadow = E => E.kind === 'home' && !!E.home;

/* Each tick, before the mantis moves (main.js). What the films do to the game: change the scene,
   look into the next world, hold the stick. */
export function endingTick(E, G, dt) {
  if (E.kind === 'island' || !E.api) return;
  if (E.t >= 0) G.world.film = true;   // (the world lets go of the mantis: the film has it now)
  if (E.api.seen && E.skip > 2) E.skip = 2;
  if (E.kind === 'onward') {
    // the worlds of the way, looked into one at a time while the flower opens, a few ticks apart
    const n = E.views.length;
    if (n < WAYSIDE.length && E.t > 0.1 + n * 0.22) { const [id, x, y, k] = WAYSIDE[n]; E.views.push(E.api.peek(id, x, y, k)); }
    return;
  }
  if (!E.home && E.t >= FILM.home.scene) {
    const w = E.api.scene('meadow', g => ({ x: g.x, y: g.y + 10 })), N = w.goal.chain.nodes, tip = w.goal.chain.plant.nodes[N[N.length - 1]];
    E.home = { tip, land: tip.x - 330, stop: tip.x - 500, floor: x => floorUnder(w, x, -200) ?? 0 };
    E.inp = { stick: { x: 0, y: 0 }, jump: false, act: false, consume: () => false };
  }
  if (!E.home) return;
  const s = E.t - FILM.home.scene, m = G.mantis, H = E.home, st = E.inp.stick;
  st.x = 0; E.inp.jump = false;
  if (m.state === 'ground' && s > HOME.down) H.down = true;
  if (H.down && !H.there) { st.x = -0.55; if (m.pos.x < H.stop) { H.there = s; H.x = m.pos.x; } }
  if (H.there && s > HOME.up) m.facing = 1;
}

/* Where the film holds the mantis this tick (main.js sets it there), or null to leave it be:
   down from the flower to the stage, then (left to stand) up into the door, and kept there. */
export function endingHold(E, m) {
  if (E.kind === 'island' || E.t < 0) return null;
  const F = FILM[E.kind], t = E.t;
  if (inMeadow(E)) {
    // out of the flower, and down past its leaves in one long glide to the grass
    const s = t - F.scene, H = E.home, u = clamp01((s - HOME.free) / (HOME.down - HOME.free)), v = u * u * (1.6 - 0.6 * u);
    return s < HOME.down ? { x: lerp(H.tip.x, H.land, Math.sin(u * Math.PI / 2)), y: lerp(H.tip.y + 6, H.floor(H.land) - 44, v) - 30 * Math.sin(Math.PI * Math.min(1, u * 2.4)), f: -1 } : null;
  }
  if (E.hx === undefined) { E.hx = m.pos.x; E.hy = m.pos.y; E.hop = m.state !== 'ground' || Math.hypot(m.pos.x - E.sx, m.pos.y + 30 - E.sy) > 40; }
  if (t < F.hop) {
    if (!E.hop) return null;
    const u = ease(t / F.hop);
    return { x: lerp(E.hx, E.sx, u), y: lerp(E.hy, E.sy - 32, u) - 80 * Math.sin(Math.PI * u), f: E.fx };
  }
  if (t < F.go) { if (E.kind === 'home') m.facing = t > 1.2 && t < 3.7 ? -E.fx : E.fx; return null; }
  if (E.ox === undefined) { E.ox = m.pos.x; E.oy = m.pos.y; }
  const u = ease((t - F.go) / (F.in - F.go));
  return { x: lerp(E.ox, E.dx, u), y: lerp(E.oy, E.dy, u) - 50 * Math.sin(Math.PI * u), f: E.fx };
}

// what the mantis looks at, in the films
function filmLook(E, m) {
  if (inMeadow(E)) {
    const s = E.t - FILM.home.scene, H = E.home;
    if (s > HOME.up) return { x: H.tip.x, y: H.tip.y };
    if (s > HOME.petal) return { x: H.stop - 62, y: -20 - 60 * span(s, HOME.sprout, HOME.bloom) };
    if (s > HOME.small + 2) return { x: H.stop - 140, y: -10 };
    return { x: m.pos.x - 200, y: m.pos.y - 20 };
  }
  if (E.kind === 'home' && E.t > 1.2 && E.t < 3.7) return { x: E.sx - E.fx * 200, y: E.sy - 40 + 60 * span(E.t, 2.2, 2.7) * (1 - span(E.t, 3.1, 3.6)) };
  return { x: E.dx, y: E.dy };
}
const hidden = E => inMeadow(E) ? E.t - FILM.home.scene < HOME.out : E.t > FILM[E.kind].gone;

// the stage and the door framed together; drawing back over the garden, or in to the flower
function filmCamera(E, zN, cw, ch) {
  const F = FILM[E.kind], t = E.t, on = E.kind === 'onward';
  if (inMeadow(E)) return homeCamera(E, zN, cw, ch);
  const x0 = Math.min(E.sx, E.dx) - (on ? 280 : 430), x1 = Math.max(E.sx, E.dx) + 280;
  const y0 = Math.min(E.sy, E.dy) - (on ? 330 : 280), y1 = Math.max(E.sy, E.dy) + 110;
  let z = Math.min(zN, cw / (x1 - x0), ch / (y1 - y0)), x = (x0 + x1) / 2, y = (y0 + y1) / 2;
  if (on) {
    const k = span(t, F.go, F.way);
    z *= 1 + 1.2 * k; x = lerp(x, E.dx, k); y = lerp(y, E.dy, k);
  } else {
    const k = span(t, F.gone + 0.4, F.dark + 0.6);
    z *= 1 - 0.55 * k; y += 60 * k; x -= 420 * k;
  }
  if (t < 0 && E.cam) {
    const u = ease(t / SETTLE + 1);
    return { x: lerp(E.cam.x, x, u), y: lerp(E.cam.y, y, u), z: E.cam.z * Math.pow(z / E.cam.z, u) };
  }
  return { x, y, z };
}
// on the flower; down with the mantis; close on the small ones and the petal; back, on the morning
function homeCamera(E, zN, cw, ch) {
  const H = E.home, s = E.t - FILM.home.scene, m = E.api.mantis();
  const wide = Math.min(zN * 0.62, cw / 1500, ch / 940);
  const near = Math.min(zN * 1.35, cw / 620);
  let aim;
  if (s < HOME.free) aim = { x: H.tip.x, y: H.tip.y + 10, z: zN * 1.25 };
  else if (s < HOME.small + 2.4) aim = { x: m.pos.x - 60, y: Math.min(m.pos.y - 30, -110), z: zN };
  else if (s < HOME.back) aim = { x: H.stop - 70, y: -78, z: near };
  else aim = { x: H.tip.x - 260, y: 130 - ch / wide / 2, z: wide };
  if (!H.cam) H.cam = { ...aim, s };
  // eased toward where it should be: quick to follow a flight, slow to draw back
  const c = H.cam, dt = Math.max(0, Math.min(0.1, s - c.s)), k = 1 - Math.exp(-dt * (s < HOME.small ? 2.6 : s < HOME.back ? 1.3 : 0.6)); c.s = s;
  c.x += (aim.x - c.x) * k; c.y += (aim.y - c.y) * k; c.z *= Math.pow(aim.z / c.z, k);
  return { x: c.x, y: c.y, z: c.z };
}

/* ---------------------------------------------------------------- in the world, behind the mantis */
function drawFilmWorld(R, E) {
  if (E.kind === 'onward') return drawBloom(R, E);
  if (inMeadow(E)) return drawHome(R, E);
  drawDoorLight(R, E);
  // those who came to see it off: the nearest the one you followed. They bow as it turns to them,
  // and watch it go
  const t = E.t, a = span(t, -0.6, 0.6), back = -E.fx;
  const bow = span(t, 2.2, 2.7) * (1 - span(t, 3.3, 3.8)), watch = span(t, FILM.home.go, FILM.home.in);
  const from = 220 * (1 - span(t, -1, 1.4));
  [[150, 1.04, OTHER], [290, 0.94, DYES[0]], [384, 0.5, DYES[1]]].forEach(([d, s, dye], i) => {
    const walking = from > 4;
    drawFigure(R.ctx, { x: E.sx + back * (d + from), y: E.sy, s, f: E.fx, dye, pose: walking ? 'walk' : 'stand', phase: from / 55 * -1 + i * 0.3, look: -bow + 0.6 * watch, rise: 0.12 * Math.sin(t * 1.2 + i * 2) + watch, alpha: a, glow: i ? 0.5 : 0.9 }, R.z);
  });
}
// the door home: its light swells as you stand before it, is brightest as you go in, and ebbs
function drawDoorLight(R, E) {
  const { ctx } = R, t = E.t, F = FILM.home, x = E.dx, y = E.dy;
  const k = span(t, 0.3, 3.3) * 0.7 + span(t, F.go, F.in) * 0.3 - span(t, F.in + 0.2, F.dark) * 0.85;
  if (k <= 0.01) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, 420);
  g.addColorStop(0, `rgba(190,255,232,${0.5 * k})`); g.addColorStop(0.35, `rgba(150,255,220,${0.16 * k})`); g.addColorStop(1, 'rgba(150,255,220,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 420, 0, Math.PI * 2); ctx.fill();
  // soft rays, turning slowly
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + t * 0.07, w = 0.07 + 0.03 * Math.sin(i * 2.1 + t), L = 300 + 140 * Math.sin(i * 1.7 + t * 0.6);
    ctx.fillStyle = fade(ctx, x, y, L, '200,255,236', 0.13 * k);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a - w) * L, y + Math.sin(a - w) * L * 1.2); ctx.lineTo(x + Math.cos(a + w) * L, y + Math.sin(a + w) * L * 1.2); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

const fade = (ctx, x, y, r, col, a) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); return g; };
// a faceted petal, the game's own cut: dark glass, a bright edge, a line down it
function petal(ctx, x, y, a, L, W) {
  const c = Math.cos(a), s = Math.sin(a), px = -s, py = c;
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + c * L * 0.45 + px * W, y + s * L * 0.45 + py * W); ctx.lineTo(x + c * L, y + s * L);
  ctx.lineTo(x + c * L * 0.45 - px * W, y + s * L * 0.45 - py * W); ctx.closePath();
}
function lotus(ctx, x, y, r, open, hue, alpha = 1, n = 7) {
  if (alpha <= 0.01) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.lineJoin = 'round';
  for (const row of [0, 1]) for (let k = 0; k < n - row; k++) {
    const a = -Math.PI / 2 + (k - (n - row - 1) / 2) / n * Math.PI * (0.35 + 0.95 * open), L = r * (row ? 0.72 : 1);
    petal(ctx, x, y, a, L, L * (0.1 + 0.1 * open));
    ctx.fillStyle = hsl(hue, 80, row ? 26 : 15, 0.92); ctx.fill();
    ctx.strokeStyle = hsl(hue, 100, 64, 0.3); ctx.lineWidth = r * 0.11; ctx.stroke();
    ctx.strokeStyle = hsl(hue, 100, 82); ctx.lineWidth = Math.max(0.8, r * 0.028); ctx.stroke();
  }
  ctx.restore();
}
function lightAt(ctx, x, y, r, col, a) {
  if (a <= 0.004 || r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.4, `rgba(${col},${a * 0.28})`); g.addColorStop(1, `rgba(${col},0)`);
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over';
}

// the meadow, home: the flower's light; the small ones; the petal, and what comes of it
function drawHome(R, E) {
  const { ctx } = R, H = E.home, s = E.t - FILM.home.scene, t = E.t;
  ctx.save();
  // the flower lights, brightest as the mantis comes out of it, and stays lit a little
  const lit = span(s, 0.6, HOME.out) - 0.75 * span(s, HOME.out + 0.2, HOME.out + 3);
  lightAt(ctx, H.tip.x, H.tip.y, 460, '255,150,232', 0.6 * lit);
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2 + t * 0.1, L = (160 + 90 * Math.sin(i * 2.3 + t)) * lit; if (L < 4) continue;
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = fade(ctx, H.tip.x, H.tip.y, L, '255,190,240', 0.22 * lit);
    ctx.beginPath(); ctx.moveTo(H.tip.x, H.tip.y); ctx.lineTo(H.tip.x + Math.cos(a - 0.07) * L, H.tip.y + Math.sin(a - 0.07) * L); ctx.lineTo(H.tip.x + Math.cos(a + 0.07) * L, H.tip.y + Math.sin(a + 0.07) * L); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  // the small ones, out of the grass and up to it: they run, stop, and look up at it; then where it looks
  const up = span(s, HOME.up + 0.2, HOME.up + 1);
  SMALL.forEach((c, i) => {
    const q = s - HOME.small - c.at; if (q < 0) return;
    // in little runs, a stop between each, as small things come up to a large one
    const run = q * 0.72 + 0.16 * Math.sin(q * 3.4 + i), d = Math.max(c.to, c.from - run * c.v), going = d > c.to + 0.5, x = H.stop - d;
    const hop = up > 0 && up < 1 && i === 1 ? 16 * Math.sin(Math.PI * up) : 0;
    const toBud = span(s, HOME.petal, HOME.petal + 0.6) * (1 - up);
    drawFigure(ctx, { x, y: H.floor(x) - hop, s: c.s, f: 1, dye: ['#a8ff8a', '#8affc0', '#d8ff8a'][i], pose: going ? 'walk' : 'stand', phase: -d / (55 * c.s), look: 0.9 - 1.3 * toBud * (1 - span(s, HOME.sprout, HOME.bloom)), rise: (going ? 0 : 0.5 + 0.5 * Math.sin(t * 2.2 + i * 2)), alpha: span(q, 0, 0.5) }, R.z);
  });
  // the petal: from its forelegs down to the ground; it takes, and it grows
  const px = H.stop - 62, gy = H.floor(px), set = span(s, HOME.petal, HOME.sprout);
  if (s > HOME.petal && s < HOME.sprout + 0.5) {
    const x = lerp(H.stop - 34, px, set), y = lerp(-62, gy - 4, set) - 26 * Math.sin(Math.PI * set), a = 1 - span(s, HOME.sprout, HOME.sprout + 0.5);
    lightAt(ctx, x, y, 70, '255,122,224', 0.7 * a);
    ctx.globalAlpha = a; petal(ctx, x, y + 8, -Math.PI / 2 + 0.5 * Math.sin(t * 2), 20, 6); ctx.fillStyle = '#ff9ae8'; ctx.fill(); ctx.strokeStyle = '#fff0fa'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.globalAlpha = 1;
  }
  const grow = span(s, HOME.sprout, HOME.bloom), open = span(s, HOME.bloom - 0.5, HOME.bloom + 1.2);
  if (grow > 0) {
    const h = 96 * grow, sway = 3 * Math.sin(t * 1.1) * grow, tx = px + 7 * grow + sway, ty = gy - h;
    for (const [w, col] of [[7, 'rgba(46,230,140,0.18)'], [3.4, 'rgba(46,230,140,0.5)'], [1.4, '#c8ffe0']]) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(px, gy); ctx.quadraticCurveTo(px - 9 * grow, gy - h * 0.55, tx, ty); ctx.stroke();
      for (const [f, dir] of [[0.35, -1], [0.55, 1]]) { const g2 = span(grow, f, f + 0.4); if (g2 <= 0) continue; const lx = px - 6, ly = gy - h * f; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.quadraticCurveTo(lx + dir * 14 * g2, ly - 14 * g2, lx + dir * 30 * g2, ly - 5 * g2); ctx.quadraticCurveTo(lx + dir * 14 * g2, ly - 1, lx, ly); ctx.stroke(); }
    }
    lightAt(ctx, tx, ty - 6, 60 + 190 * open, '255,122,224', 0.3 * grow + 0.35 * open * (1 - 0.5 * span(s, HOME.bloom + 1, HOME.bloom + 4)));
    lotus(ctx, tx, ty, 8 + 19 * open, 0.1 + 0.9 * open, 312, grow);
    // its pollen, going up into the morning
    if (open > 0) for (let i = 0; i < 26; i++) { const u = (t * 0.13 + hash(i)) % 1, x = tx + (hash(i + 9) - 0.5) * 60 + 90 * u * Math.sin(i + t * 0.4), y = ty - 280 * u; ctx.fillStyle = `rgba(255,${180 + 60 * hash(i + 3)},200,${open * 0.85 * Math.sin(Math.PI * u)})`; ctx.beginPath(); ctx.arc(x, y, 1.1 + 1.3 * hash(i + 5), 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}

// the way on: the flower of fourteen colours opens wide, each petal a world's
function flowerOf14(ctx, x, y, open, t, size, alpha = 1) {
  if (open <= 0.01) return;
  const L = size * (0.2 + 0.8 * open), W = size * 0.17 * (0.4 + 0.6 * open);
  for (const row of [0, 1]) for (let k = 0; k < 14; k++) {
    const a = -Math.PI / 2 + (k + row * 0.5) / 14 * Math.PI * 2 + t * 0.06 * (row ? -1 : 1) + (1 - open) * 0.6, h = HUES[k], l = L * (row ? 0.62 : 1) * (0.94 + 0.06 * Math.sin(t * 1.3 + k));
    petal(ctx, x, y, a, l, W * (row ? 0.7 : 1));
    ctx.fillStyle = hsl(h, 75, row ? 34 : 20, 0.86 * alpha); ctx.fill();
    ctx.strokeStyle = hsl(h, 100, 66, 0.28 * alpha); ctx.lineWidth = size / 22; ctx.stroke();
    ctx.strokeStyle = hsl(h, 100, 82, 0.95 * alpha); ctx.lineWidth = Math.max(1.2, size / 110); ctx.stroke();
    // its facet: the light half
    const c = Math.cos(a), s = Math.sin(a);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + c * l * 0.45 - s * W * (row ? 0.7 : 1), y + s * l * 0.45 + c * W * (row ? 0.7 : 1)); ctx.lineTo(x + c * l, y + s * l); ctx.closePath();
    ctx.fillStyle = hsl(h, 90, 60, 0.2 * alpha); ctx.fill();
  }
  lightAt(ctx, x, y, size * 0.6, '255,248,236', 0.85 * open * alpha);
}
function drawBloom(R, E) {
  const { ctx } = R, t = E.t, F = FILM.onward, open = span(t, 0.2, 3.4);
  ctx.save();
  lightAt(ctx, E.dx, E.dy, 620 * open, '255,210,240', 0.3 * open);
  flowerOf14(ctx, E.dx, E.dy, open, t, 230 * (1 + 0.15 * span(t, F.go, F.in)));
  ctx.restore();
}

/* ---------------------------------------------------------------- over the screen */
function worldTransform(R) {
  const z = R.z, c = R.canvas;
  R.ctx.setTransform(z, 0, 0, z, c.width / 2 - R.cam.x * z, c.height / 2 - R.cam.y * z);
}
// the light it goes into, at the door, over everything: brightest the moment it is gone
function drawTakenLight(R, E, x, y, at, col, size = 1) {
  const k = span(E.t, at - 0.7, at) * (1 - span(E.t, at + 0.1, at + 1.4));
  if (k <= 0.01) return;
  const { ctx } = R;
  worldTransform(R);
  ctx.globalCompositeOperation = 'lighter';
  const r = (120 + 80 * k) * size, g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(255,255,255,${k})`); g.addColorStop(0.45, `rgba(${col},${0.8 * k})`); g.addColorStop(1, `rgba(${col},0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}
// THE END, and its dots, one by one
function drawTheEnd(ctx, w, y, t, size) {
  if (t < 0) return;
  const dots = Math.max(0, Math.min(3, Math.floor((t - 1.2) / 0.55)));
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `800 ${size}px ${MONO}`;
  const a = span(t, 0, 1.2);
  ctx.shadowColor = `rgba(4,10,16,${0.8 * a})`; ctx.shadowBlur = size * 0.5;
  ctx.fillStyle = `rgba(240,255,248,${a})`; ctx.fillText('THE END' + '.'.repeat(dots) + ' '.repeat(3 - dots), w / 2, y);
  ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
}
function drawFilmOverlay(R, E, dev) {
  const { ctx, canvas } = R, d = R.dpr, w = canvas.width / d, h = canvas.height / d, t = E.t, F = FILM[E.kind];
  ctx.save();
  if (E.kind === 'home') {
    if (!E.home) drawTakenLight(R, E, E.dx, E.dy, F.in, '190,255,232');
    else drawTakenLight(R, E, E.home.tip.x, E.home.tip.y, F.scene + HOME.out, '255,170,238', 0.8);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    const black = Math.min(span(t, F.dark - 1.4, F.dark), 1 - span(t, F.scene + 0.1, F.scene + 1.8));
    if (black > 0) { ctx.fillStyle = `rgba(0,0,0,${black})`; ctx.fillRect(0, 0, w, h); }
    // where this is, as the meadow's own banner says it
    const nm = Math.min(span(t, F.scene + 1, F.scene + 1.8), 1 - span(t, F.scene + 3.6, F.scene + 4.6));
    if (nm > 0) { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `700 ${Math.round(Math.min(22, w / 28))}px ${MONO}`; ctx.fillStyle = `rgba(232,255,244,${0.85 * nm})`; ctx.fillText('THE MEADOW', w / 2, h * 0.12); }
    const at = t - F.scene - HOME.word;
    drawTheEnd(ctx, w, h * lerp(0.3, 0.36, span(t, F.offer - 1, F.offer)), at, Math.min(60, w / 10));
  } else {
    if (t < F.way) drawTakenLight(R, E, E.dx, E.dy, F.in, '255,236,250');
    ctx.setTransform(d, 0, 0, d, 0, 0);
    if (t > F.way - 0.4 && t < F.out) drawWay(ctx, w, h, t - F.way, E, d);
    if (t >= F.out - 0.1) drawOn(ctx, w, h, t - F.out, d);
    const white = Math.max(span(t, F.in - 0.2, F.way - 0.2) * (1 - span(t, F.way, F.way + 0.8)), span(t, F.out - 0.7, F.out) * (1 - span(t, F.out, F.out + 1.8)));
    if (white > 0) { ctx.fillStyle = `rgba(255,252,246,${white})`; ctx.fillRect(0, 0, w, h); }
    drawTheEnd(ctx, w, h * 0.3, t - F.out - 7, Math.min(60, w / 10));
  }
  drawOffer(ctx, w, h, t, F.offer, F.end, dev);
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
}

/* The way: a world fills the screen; in the middle of it the next one's flower opens, its petals
   round a door with that world in it; it comes on until it is all there is; and in the middle of
   that, the next. */
function drawWay(ctx, w, h, t, E, dpr) {
  const S = h / 390, cx = w / 2, cy = h * 0.47, D = Math.hypot(w, h) * 0.56;
  const q = Math.max(0, t) / STEP, k = Math.min(WAYSIDE.length - 1, Math.floor(q)), u = Math.min(1, q - k);
  const view = (i, zoom) => {
    const c = E.views[i]; if (!c) { ctx.fillStyle = '#05030c'; ctx.fillRect(0, 0, w, h); return; }
    const cover = Math.max(w / c.width, h / c.height) * zoom, W = c.width * cover, H = c.height * cover;
    ctx.drawImage(c, cx - W / 2, cy - H * 0.47, W, H);
  };
  const drift = v => 1.02 + 0.5 * v * v;                          // a world comes toward you as you cross it
  ctx.save(); ctx.fillStyle = '#05030c'; ctx.fillRect(0, 0, w, h); view(k, drift(u)); ctx.restore();
  const next = k + 1, last = next >= WAYSIDE.length;
  const r = D * Math.pow(0.035, 1 - u), hue = last ? 330 : WAYSIDE[next][4], N = 9;
  // the flower the next is seen through: petals out round the door, turning as it comes
  lightAt(ctx, cx, cy, r * 2.6, last ? '255,236,220' : '255,255,255', 0.34);
  const turn = q * 0.35;
  for (const row of [1, 0]) for (let i = 0; i < N; i++) {
    const a = (i + row * 0.5) / N * Math.PI * 2 + turn, bx = cx + Math.cos(a) * r * 0.7, by = cy + Math.sin(a) * r * 0.7;
    petal(ctx, bx, by, a, r * (row ? 1.25 : 0.95), r * 0.3);
    ctx.fillStyle = hsl(hue, 80, row ? 13 : 22, 0.88); ctx.fill();
    ctx.strokeStyle = hsl(hue, 100, 62, 0.3); ctx.lineWidth = r * 0.06; ctx.stroke();
    ctx.strokeStyle = hsl(hue, 100, 80); ctx.lineWidth = Math.max(1, r * 0.014); ctx.stroke();
  }
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  if (last) { ctx.fillStyle = '#fff2e2'; ctx.fillRect(0, 0, w, h); }
  else {
    // (small while its door is small: the whole of it is seen through there, not its middle)
    view(next, 1.02 * Math.min(1, Math.max(r / (0.47 * h), r / (0.5 * w))));
    ctx.fillStyle = `rgba(4,2,12,${0.35 * (1 - u)})`; ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
  ctx.strokeStyle = hsl(hue, 100, 88, 0.9); ctx.lineWidth = Math.max(1.5, r * 0.02); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  // loose petals streaming past, every world's colour
  for (let i = 0; i < 34; i++) {
    const v = (t * 0.42 + hash(i)) % 1, a = i * 2.399, rr = Math.pow(v, 2.2) * D * 1.2 + 20 * S;
    petal(ctx, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, a + t * (hash(i + 5) - 0.5) * 3, (3 + 22 * v) * S, (1 + 6 * v) * S);
    ctx.fillStyle = hsl(HUES[i % 14], 100, 74, 0.75 * Math.min(1, v * 3)); ctx.fill();
  }
  // the two of them: the other ahead, near the door; you after it, wings open
  const bob = p => Math.sin(t * 1.5 + p) * 7 * S, come = span(t, -0.2, 1.4);
  drawFigure(ctx, { x: cx + 74 * S, y: cy + 4 * S + bob(0), s: 0.62 * S, f: 1, dye: OTHER, pose: 'fly', phase: t * 2.6, tilt: -0.12 + 0.05 * Math.sin(t), alpha: come, glow: 0.9 }, dpr);
  drawFigure(ctx, { x: cx - (150 - 70 * come) * S, y: cy + 62 * S + bob(2), s: 1.15 * S, f: 1, dye: null, pose: 'fly', phase: t * 2.6 + 0.4, tilt: -0.14 + 0.05 * Math.sin(t * 0.9 + 1), alpha: come, glow: 0.7 }, dpr);
  // where this is
  const a = Math.min(1, u * 6) * Math.min(1, (1 - u) * 5), name = E.names[k];
  if (name) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `800 ${Math.round(Math.min(26, w / 24))}px ${MONO}`;
    ctx.shadowColor = '#000'; ctx.shadowBlur = 12; ctx.fillStyle = hsl(WAYSIDE[k][4], 100, 84, a); ctx.fillText(name, cx, h * 0.88); ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
  }
}

/* On: a world nobody has seen, at dawn. A plain of flowers, near and far, and as the sun comes up
   they open, one after another, each a door; and out of each somebody comes. */
const DOORS = [];
for (let i = 0; i < 17; i++) DOORS.push({ x: -0.32 + 1.6 * ((i * 0.618) % 1), d: 0.1 + 0.8 * Math.pow(i / 16, 1.5), hue: HUES[i % 14], at: 1.2 + 3.6 * hash(i * 3.1), ph: hash(i) * 6 });
function drawOn(ctx, w, h, t, dpr) {
  const S = h / 390, hz = h * 0.6, pan = 34 * S * span(t, 0, 12), rise = span(t, 0, 10);
  const sky = ctx.createLinearGradient(0, 0, 0, hz);
  sky.addColorStop(0, '#0c0a2c'); sky.addColorStop(0.4, '#3b2468'); sky.addColorStop(0.72, '#b4557f'); sky.addColorStop(0.92, '#ff9f7a'); sky.addColorStop(1, '#ffdca0');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, hz + 2);
  for (let k = 0; k < 90; k++) { const y = hash(k + 7) * hz * 0.6; ctx.fillStyle = `rgba(255,240,250,${(0.8 - 0.55 * rise) * (1 - y / (hz * 0.62)) * (0.6 + 0.4 * Math.sin(t * 1.5 + k))})`; ctx.fillRect(hash(k) * w, y, 1.5 * S, 1.5 * S); }
  // two moons going down, a ringed one and its little one: it is nowhere you have been
  const mx = w * 0.2 - pan * 0.1, my = h * 0.17;
  ctx.fillStyle = 'rgba(214,190,255,0.5)'; ctx.beginPath(); ctx.arc(mx, my, 24 * S, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(30,18,70,0.6)'; ctx.beginPath(); ctx.arc(mx - 9 * S, my - 5 * S, 23 * S, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(232,214,255,0.55)'; ctx.lineWidth = 2 * S; ctx.beginPath(); ctx.ellipse(mx, my, 44 * S, 8 * S, -0.35, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,220,240,0.6)'; ctx.beginPath(); ctx.arc(mx + 62 * S, my + 26 * S, 5 * S, 0, Math.PI * 2); ctx.fill();
  // the sun, and its light in long shafts
  const sx = w * 0.62 - pan * 0.15, sy = hz + 16 * S - 74 * S * rise;
  lightAt(ctx, sx, sy, 320 * S, '255,214,160', 0.75);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, hz + 4 * S); ctx.clip(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) { const a = -Math.PI * (i + 0.5) / 9 + 0.04 * Math.sin(t * 0.3 + i), L = 620 * S; ctx.fillStyle = `rgba(255,214,160,${0.05 * rise})`; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a - 0.06) * L, sy + Math.sin(a - 0.06) * L); ctx.lineTo(sx + Math.cos(a + 0.06) * L, sy + Math.sin(a + 0.06) * L); ctx.fill(); }
  ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#fff3d8'; ctx.beginPath(); ctx.arc(sx, sy, 30 * S, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  // the far ranges, faceted, their sunward faces lit
  const range = (y, amp, step, seed, px, col, lit) => {
    const P = []; for (let i = -1; i * step < w + step * 2; i++) P.push([i * step - px % step + (hash(seed + i) - 0.5) * step * 0.6, y - amp * (0.25 + 0.75 * hash(seed + i * 2.7))]);
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-9, h); for (const [x, yy] of P) ctx.lineTo(x, yy); ctx.lineTo(w + 9, h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = lit; for (let i = 1; i < P.length - 1; i++) { const s = P[i][0] < sx ? 1 : -1, o = P[i + s]; if (!o || o[1] < P[i][1]) continue; ctx.beginPath(); ctx.moveTo(P[i][0], P[i][1]); ctx.lineTo(o[0], o[1]); ctx.lineTo(P[i][0] + s * step * 0.1, y + 4 * S); ctx.closePath(); ctx.fill(); }
  };
  range(hz + 2 * S, 74 * S, 78 * S, 3, pan * 0.2, '#6b3a74', 'rgba(255,170,140,0.16)'); range(hz + 8 * S, 40 * S, 52 * S, 41, pan * 0.32, '#472a5e', 'rgba(255,160,150,0.14)');
  const plain = ctx.createLinearGradient(0, hz, 0, h); plain.addColorStop(0, '#5a3560'); plain.addColorStop(0.16, '#33204c'); plain.addColorStop(1, '#120a22');
  ctx.fillStyle = plain; ctx.fillRect(0, hz + 5 * S, w, h);
  // water lying on the plain, with the sun in it
  ctx.fillStyle = 'rgba(255,190,150,0.5)'; for (let i = 0; i < 13; i++) { const y = hz + (9 + i * 3.1) * S, ww = (26 + 44 * hash(i + 2) + i * 4) * S; ctx.globalAlpha = 0.6 * rise * (1 - i / 14); ctx.fillRect(sx - ww / 2 + 6 * S * Math.sin(t * 1.1 + i), y, ww, 1.3 * S); } ctx.globalAlpha = 1;
  // the flowers, far to near: a stem, the bud opening, its light, and who comes out of it
  for (const D of DOORS) {
    const y = hz + 12 * S + D.d * D.d * 104 * S, sc = 0.16 + 0.75 * D.d, x = D.x * w - pan * (0.4 + D.d) + 0.1 * w, H = 92 * S * sc, on = span(t, D.at, D.at + 1.6), sway = 3 * S * sc * Math.sin(t * 0.8 + D.ph);
    if (x < -80 * S || x > w + 80 * S) continue;
    const tx = x + sway, ty = y - H;
    ctx.globalCompositeOperation = 'lighter';
    if (on > 0) { const g = ctx.createLinearGradient(0, ty - 150 * S * sc, 0, ty); g.addColorStop(0, hsl(D.hue, 100, 74, 0)); g.addColorStop(1, hsl(D.hue, 100, 74, 0.2 * on)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(tx - 9 * S * sc, ty); ctx.lineTo(tx - 34 * S * sc, ty - 150 * S * sc); ctx.lineTo(tx + 34 * S * sc, ty - 150 * S * sc); ctx.lineTo(tx + 9 * S * sc, ty); ctx.fill(); }
    const pool = ctx.createRadialGradient(x, y, 0, x, y, 60 * S * sc); pool.addColorStop(0, hsl(D.hue, 100, 70, 0.34 * on)); pool.addColorStop(1, hsl(D.hue, 100, 70, 0)); ctx.save(); ctx.translate(0, y * 0.7); ctx.scale(1, 0.3); ctx.fillStyle = pool; ctx.beginPath(); ctx.arc(x, y, 60 * S * sc, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    for (const [lw, col] of [[5, 'rgba(61,240,160,0.2)'], [1.8, '#5ff0b0']]) { ctx.strokeStyle = col; ctx.lineWidth = lw * S * sc; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - 9 * S * sc, y - H * 0.5, tx, ty); ctx.stroke(); }
    lotus(ctx, tx, ty, 25 * S * sc, 0.06 + 0.94 * on, D.hue);
    if (on > 0.4) lightAt(ctx, tx, ty - 6 * S * sc, 42 * S * sc, '255,246,230', 0.5 * on);
    // out of its light, down, and a few steps toward the hill
    const c = t - D.at - 1.3; if (c <= 0) continue;
    const dir = D.x * w > w * 0.4 ? -1 : 1, fall = clamp01(c / 1.1), walk = Math.max(0, Math.min(c - 1.1, 2.6)) * 24 * S * sc, sz = 0.42 * S * sc * 1.5;
    const mx2 = tx + dir * (16 * S * sc * fall + walk), dye = `#${hueHex(D.hue)}`;
    if (fall < 1) drawFigure(ctx, { x: mx2, y: lerp(ty, y - 14 * S * sc, ease(fall)), s: sz, f: dir, dye, pose: 'fly', phase: t * 2.4 + D.ph, alpha: span(c, 0, 0.4), glow: 0.6 }, dpr);
    else drawFigure(ctx, { x: mx2, y: y + 2 * S * sc, s: sz, f: dir, dye, pose: c < 3.7 ? 'walk' : 'stand', phase: walk / (55 * sz), look: 0.6, rise: 0.4 * Math.sin(t * 1.4 + D.ph), glow: 0.3 }, dpr);
  }
  // the near hill, its grass, and the flower they came by, closing
  const hx = w * 0.3 - pan * 1.3, hy = h * 0.83, hill = x => hy - 6 * S - 26 * S * Math.exp(-Math.pow((x - hx) / (210 * S), 2)) + 30 * S * Math.pow((x - hx) / w, 2);
  ctx.beginPath(); ctx.moveTo(-9, h + 9); for (let x = -9; x <= w + 12 * S; x += 12 * S) ctx.lineTo(x, hill(x)); ctx.lineTo(w + 12 * S, h + 9); ctx.closePath(); ctx.fillStyle = '#0a0616'; ctx.fill();
  for (const [lw, col] of [[7, 'rgba(255,190,150,0.12)'], [1.7, '#ffd9b8']]) { ctx.strokeStyle = col; ctx.lineWidth = lw * S; ctx.beginPath(); for (let x = -9; x <= w + 12 * S; x += 12 * S) x < 0 ? ctx.moveTo(x, hill(x)) : ctx.lineTo(x, hill(x)); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,196,160,0.5)'; ctx.lineWidth = 1 * S; ctx.beginPath();
  for (let i = 0; i < 150; i++) { const x = hash(i * 1.7) * w * 1.1 - pan * 0.6, y = hill(x), L = (5 + 11 * hash(i + 3)) * S; ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 1 * S, y - L * 0.6, x + (hash(i) - 0.5) * 7 * S + 1.6 * S * Math.sin(t * 1.3 + x * 0.02), y - L); } ctx.stroke();
  const close = 1 - 0.55 * span(t, 1.5, 6), fx = hx - 108 * S, fy = hill(fx) - 132 * S;
  for (const [lw, col] of [[8, 'rgba(61,240,160,0.2)'], [2.6, '#7dffc0']]) { ctx.strokeStyle = col; ctx.lineWidth = lw * S; ctx.beginPath(); ctx.moveTo(fx + 8 * S, hill(fx)); ctx.quadraticCurveTo(fx - 14 * S, fy + 70 * S, fx, fy); ctx.stroke(); }
  flowerOf14(ctx, fx, fy, close, t + 20, 72 * S);
  // the two of them at the top: down out of the flower, walking on; the other looks round at you
  const land = span(t, 0.5, 1.8), go = 74 * S * span(t, 1.9, 4), turn = span(t, 5, 5.5) - span(t, 7.4, 7.9), sz = 0.92 * S;
  const pair = (x1, dye, f, dl, look) => {
    const x = lerp(fx, x1 - 74 * S, land) + go, y = lerp(fy, hill(x) + 1 * S, land), walking = t > 1.8 && t < 4;
    drawFigure(ctx, { x, y: land < 0.98 ? y - 20 * S * (1 - land) : y, s: sz, f, dye, pose: land < 0.98 ? 'fly' : walking ? 'walk' : 'stand', phase: land < 0.98 ? t * 2.6 + dl : go / (55 * sz) + dl, look, rise: 0.1 * Math.sin(t + dl), glow: 0.5 }, dpr);
  };
  pair(hx + 116 * S, OTHER, Math.cos(Math.PI * clamp01(turn)), 0.4, 0.4 * (1 - turn));
  pair(hx + 4 * S, null, 1, 0, 0.55 * span(t, 6, 8));
  // and the near grass goes by, dark, in front of it all
  ctx.fillStyle = '#05030c'; for (let i = 0; i < 26; i++) { const x = hash(i * 7.3) * w * 1.25 - pan * 2.4, L = (34 + 60 * hash(i + 11)) * S, ln = (hash(i + 4) - 0.5) * 30 * S + 3 * S * Math.sin(t + i); ctx.beginPath(); ctx.moveTo(x - 3 * S, h); ctx.quadraticCurveTo(x, h - L * 0.6, x + ln, h - L); ctx.quadraticCurveTo(x + 4 * S, h - L * 0.5, x + 4 * S, h); ctx.fill(); }
  // motes of light, up from the flowers
  for (let i = 0; i < 40; i++) { const u = (t * 0.07 + hash(i + 50)) % 1; ctx.fillStyle = hsl(HUES[i % 14], 100, 80, 0.7 * Math.sin(Math.PI * u) * span(t, 2, 5)); ctx.beginPath(); ctx.arc(hash(i + 60) * w + 16 * S * Math.sin(t * 0.6 + i), hz + 90 * S - u * 230 * S, (0.8 + hash(i)) * S, 0, Math.PI * 2); ctx.fill(); }
}
const hueHex = h => { const f = n => { const k = (n + h / 30) % 12, a = 0.36; return Math.round(255 * Math.min(1, 0.7 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return f(0) + f(8) + f(4); };
