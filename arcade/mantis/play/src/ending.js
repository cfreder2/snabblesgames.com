/*
 * The ending: the treasure found, the game finished (calm). A short film, played on the
 * island itself, then racing opens.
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
import { drawGhost, GHOST_COLORS } from './ghost.js';

export const ENDING = 22;            // seconds, to the prompt
const CREW = [                       // the four: where they stand (from you), their colour, how high they go
  { dx: -330, col: 1, lift: 70 }, { dx: -165, col: 2, lift: 120 },
  { dx: 165, col: 4, lift: 120 }, { dx: 330, col: 0, lift: 70 },
];
const ME_LIFT = 185;
const ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
const span = (t, a, b) => ease((t - a) / (b - a));
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export const SETTLE = 1;             // seconds the camera takes to come round to the mantis
export const SKIPPABLE = ENDING;     // the four up on their pedestals, NEW GAME+ shown: a press goes on

// begun where the mantis stands: the ground under its feet, which way it faces, and where
// the camera was, to come round from
export function startEnding(m, cam) {
  let gy = m.pos.y + 30;
  for (const l of m.rig.legs) if (l.foot) gy = Math.max(gy, l.foot.y);
  return { t: cam ? -SETTLE : 0, x: m.pos.x, y: m.pos.y, gy, fx: m.facing || 1, cam: cam && { ...cam } };
}

// the music for the moment: quiet for the words, the island, the craft, then the flight
export function endingMusic(E) {
  if (E.t < 4.2) return null;
  if (E.t < 9.5) return 'island';
  if (E.t < 16.5) return 'spore';
  return 'flight';
}

// the camera: up close on the head, drawing back and up to the sky over the island
export function endingCamera(E, m, zN) {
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
  const h = m.headPos();
  if (E.t < 8.2) return { x: h.x + E.fx * 40, y: h.y + 6 };
  return { x: E.x + E.fx * 60, y: E.gy - 450 };
}

// how far the mantis (yours) is raised, for drawing it on its pedestal
export const endingLift = E => span(E.t, 17.5, 20.5) * ME_LIFT;

// how blurred the world is up close (the eyes coming into focus)
export const endingBlur = E => E.t < 4.2 ? 0 : 14 * (1 - span(E.t, 4.6, 7.4));

/* In the world, before your mantis: the craft, their light, the four, the pedestals. */
export function drawEndingWorld(R, E) {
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
    const g = { color: c.col, initials: '', vivid: true, at: () => ({ x, y: E.y - lift, upA: -Math.PI / 2, fx: face, state: 'ground', done: false }) };
    drawGhost(ctx, g, t, R.z, 0.6 + 1.4 * k);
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
  if (t > 16.5) {
    const a = span(t, 16.5, 17.5);
    ctx.font = `800 ${Math.min(48, w / 12)}px ${mono}`; ctx.fillStyle = `rgba(255,214,110,${a})`;
    ctx.fillText('NEW GAME+', w / 2, h * 0.09);
    ctx.font = `700 ${Math.min(22, w / 26)}px ${mono}`; ctx.fillStyle = `rgba(232,255,244,${a})`;
    ctx.fillText('RACE MODE', w / 2, h * 0.09 + Math.min(40, w / 16));
  }
  if (t > ENDING) {
    const a = 0.55 + 0.45 * Math.sin(t * 3);
    ctx.font = `600 15px ${mono}`; ctx.fillStyle = `rgba(200,255,224,${a})`;
    ctx.fillText(dev === 'touch' ? 'TAP TO RACE' : dev === 'pad' ? 'PRESS A TO RACE' : 'PRESS ANY KEY TO RACE', w / 2, h - 34);
  }
  ctx.textBaseline = 'alphabetic';
}
