/*
 * The demo's last screen: the worlds past the first five, one after another, and the way to
 * them. Pictures out of the game itself (desktop/pictures.mjs). Its buttons are the pause
 * menu's (draw.js desktopMenu), so keys, a pad and the mouse work it already.
 */
import { DEMO } from './demo.js';

const EACH = 3.6, FADE = 0.7;
const pics = [];
export function loadPitch() {
  if (!DEMO || pics.length) return;
  for (const [name, file] of DEMO.worlds) { const img = new Image(); img.src = file; pics.push({ name, img }); }
}

const FONT = 'ui-monospace, Menlo, Consolas, monospace';
// `t`: seconds since it came up; `menu`: the buttons, which draw.js draws after
// (`end`: the demo has just been finished)
export function drawPitch(ctx, w, h, t, menu, end) {
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#020608'; ctx.fillRect(0, 0, w, h);
  const n = pics.length, k = Math.floor(t / EACH), u = t - k * EACH;
  // filling the screen, drifting in; the next one comes up over it
  const show = (i, age, a) => {
    const { img } = pics[i % n]; if (!img.naturalWidth || a <= 0) return;
    const z = Math.max(w / img.naturalWidth, h / img.naturalHeight) * (1.02 + 0.012 * age), iw = img.naturalWidth * z, ih = img.naturalHeight * z;
    ctx.globalAlpha = a; ctx.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih); ctx.globalAlpha = 1;
  };
  const f = Math.min(1, u / FADE);
  if (n) { if (k > 0 && f < 1) show(k - 1, EACH + u, 1); show(k, u, k === 0 ? Math.min(1, t / 1.2) : f); }
  // dark at the top, for the words, and under the buttons
  let g = ctx.createLinearGradient(0, 0, 0, h * 0.5);
  g.addColorStop(0, 'rgba(2,6,8,0.92)'); g.addColorStop(0.45, 'rgba(2,6,8,0.62)'); g.addColorStop(1, 'rgba(2,6,8,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  g = ctx.createLinearGradient(0, h * 0.62, 0, h);
  g.addColorStop(0, 'rgba(2,6,8,0)'); g.addColorStop(1, 'rgba(2,6,8,0.9)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

  const s = Math.min(1, w / 900, h / 560), x = Math.max(24, w * 0.05);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#c8ffe0'; ctx.font = `600 ${17 * s}px ${FONT}`;
  ctx.fillText(end ? 'THAT WAS THE FIRST FIVE' : 'PAST THESE FIVE', x, 56 * s);
  ctx.fillStyle = '#5dff62'; ctx.font = `800 ${50 * s}px ${FONT}`;
  ctx.fillText('FIFTEEN MORE WORLDS', x, 108 * s);
  ctx.fillStyle = '#c8ffe0'; ctx.font = `500 ${16 * s}px ${FONT}`;
  ctx.fillText(DEMO.store ? 'in the full game, on Steam' : 'in the full game, coming to Steam', x, 138 * s);
  // where this is
  if (n) {
    ctx.globalAlpha = Math.min(1, u / FADE);
    ctx.fillStyle = '#ffffff'; ctx.font = `800 ${28 * s}px ${FONT}`;
    ctx.fillText(pics[k % n].name, x, (menu[0].x > w * 0.5 ? h : menu[0].y) - 34 * s);
    ctx.globalAlpha = 1;
  }
}
