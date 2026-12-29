// The title screen.
//
// Everything here is drawn from the same atlas the stage uses: the parallax
// band, the clouds, the ground, the cattails, the shrine and Maisie's idle
// cycle. The one thing the sheets do not contain is a wordmark, so the title
// itself is type: layered outline, gradient fill and a drop shadow, which is
// the best a font can do standing in for lettering someone should eventually
// draw.

import { t as say, LOCALES, NATIVE } from './i18n.js?v=7ce8ad8feb';

// What the player is holding decides what the title screen says. A keyboard is
// not how this game is meant to be played and a pad is not either, so neither
// is guessed at: both are printed, on the one screen with room for them.
//
// The test is for a phone rather than for a keyboard, and it shows the legend
// whenever it is not sure. Asking "does this device have a keyboard" has no
// answer a browser can give: headless Chrome reports no pointer at all, a
// touchscreen laptop reports a touchscreen, and a phone with a keyboard paired
// to it reports a phone. Asking "is this a touch device and nothing else" does
// have an answer, and being wrong about it costs four lines of grey text.
//
// Whatever it decides, the first keypress settles the argument, and a gamepad
// announcing itself overrules both.
const TOUCH_ONLY = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 &&
  typeof matchMedia === 'function' && !matchMedia('(any-pointer: fine)').matches;

const KEY_ROWS = [
  ['keys.move', '\u2190 \u2192   A D'],
  ['keys.climb', '\u2191 \u2193   W S'],
  ['keys.jump', 'SPACE   Z   K'],
  ['keys.restart', 'R'],
  ['keys.pause', 'ESC   P'],
  ['ui.language', 'L'],
];
// Face buttons by position rather than by letter: A on an Xbox pad is the same
// button as cross on a PlayStation one, and naming either is wrong half the
// time. The circles are what the player is looking at.
const PAD_ROWS = [
  ['keys.move', 'STICK   D-PAD'],
  ['keys.climb', '\u2191 \u2193'],
  ['keys.jump', 'A  /  \u2715'],
  ['keys.restart', 'SELECT'],
  ['keys.pause', 'START'],
  ['ui.language', 'LB  RB'],
];

/** How many rows the settings panel has above its buttons. */
export const PANEL_ROWS = 7;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}


/** One standing thing, leaning on its own clock.
 *
 * `seed` gives it a phase and a rate of its own. Sharing either is what makes
 * a row of plants look like scenery rather than weather: one phase and they
 * are a chorus line, one rate and they are a metronome. Apart, they drift out
 * of step and back into it, which is what a few plants in the same breeze do.
 *
 * It pivots on the base, because that is where a plant is held.
 */
function sway(ctx, S, name, cx, baseY, size, amount, now, seed) {
  const r = (n) => ((Math.sin(n * 127.1) * 43758.5453) % 1 + 1) % 1;
  const hz = 0.22 + r(seed) * 0.16;
  const phase = r(seed + 41) * Math.PI * 2;
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.rotate(amount * Math.sin(now / 1000 * hz * 6.2832 + phase));
  S.blitStanding(ctx, name, 0, 0, size);
  ctx.restore();
}

export class Title {
  constructor(sprites, pal) {
    this.sprites = sprites;
    this.pal = pal;
    this.t = 0;
    this.bugX = 0.62;
    this.keyboard = !TOUCH_ONLY;
    this.pad = false;
    this.langRect = null;        // where the language row is, for tapping it
    this.lang = 'en';            // set by the game, which owns the choice
    this.gearRect = null;        // and where the settings button is
    this.settingsOpen = false;
    this.settings = null;        // the game owns these too; this only draws them
    this.rows = [];              // the panel's controls, as drawn
    this.pick = 0;               // which one the keyboard is on
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', () => { this.keyboard = true; },
                              { once: true, passive: true });
      window.addEventListener('gamepadconnected', () => { this.pad = true; });
      window.addEventListener('gamepaddisconnected', () => { this.pad = false; });
    }
  }

  get prompt() {
    return this.pad ? say('title.pad')
         : this.keyboard ? say('title.key') : say('title.tap');
  }
  get controls() {
    return this.pad ? PAD_ROWS : this.keyboard ? KEY_ROWS : [];
  }

  /** Did that tap land on the language row? */
  hitLanguage(p) {
    return !this.settingsOpen && inside(p, grow(this.langRect, 10));
  }

  /** Did it land on the settings button? */
  hitGear(p) {
    return !this.settingsOpen && inside(p, grow(this.gearRect, 10));
  }

  /** What the panel was hit on: a row's name and which way, or null.
   *
   * The rectangles come from the last frame that drew the panel, so what you
   * can see and what you can hit are the same shape by construction rather
   * than by two lists agreeing with each other.
   */
  /** Moving the A button: which of the two buttons, if either, was pressed. */
  hitPlacing(p) {
    if (!this.placing) return null;
    if (inside(p, this.placeDone)) return 'done';
    if (inside(p, this.placeReset)) return 'reset';
    return null;
  }

  /** The screen for moving the A button: the title behind glass, the button
   * where it is now, a line saying what to do, and DONE and RESET. */
  drawPlacing(ctx, vw, vh, safe) {
    const P = this.pal, A = this.placeA;
    ctx.save();
    ctx.fillStyle = 'rgba(12, 9, 26, 0.9)';
    ctx.fillRect(0, 0, vw, vh);
    const fs = Math.max(14, vh / 9 * 0.24);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 ${Math.round(fs)}px system-ui, sans-serif`;
    ctx.fillStyle = P.white;
    ctx.fillText(say('ui.placeA'), vw / 2, safe.top + fs * 2.2);
    if (A) {
      const k = A.r / 38;
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = P.white;
      ctx.beginPath(); ctx.arc(A.x, A.y, A.r, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = P.uiGold; ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.arc(A.x, A.y, A.r + 10, 0, 7); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(40,30,70,0.95)';
      ctx.font = `800 ${Math.round(18 * k)}px system-ui, sans-serif`;
      ctx.fillText('A', A.x, A.y + 6 * k);
    }
    // DONE and RESET, side by side in the middle, clear of both corners.
    const bw = fs * 6, bh = fs * 2.2, gap = fs * 0.8;
    const y = vh / 2 - bh / 2;
    this.placeDone = { x: vw / 2 + gap / 2, y, w: bw, h: bh };
    this.placeReset = { x: vw / 2 - gap / 2 - bw, y, w: bw, h: bh };
    for (const [r, label, gold] of [[this.placeReset, 'ui.reset', false], [this.placeDone, 'ui.done', true]]) {
      ctx.fillStyle = gold ? 'rgba(92,74,34,0.98)' : 'rgba(52,44,82,0.98)';
      roundRect(ctx, r.x, r.y, r.w, r.h, fs * 0.6);
      ctx.fill();
      ctx.fillStyle = gold ? P.uiGold : P.white;
      ctx.font = `700 ${Math.round(fs)}px system-ui, sans-serif`;
      ctx.fillText(say(label), r.x + r.w / 2, r.y + r.h / 2 + fs * 0.36);
    }
    ctx.restore();
    ctx.textAlign = 'left';
  }

  hitSettings(p) {
    if (!this.settingsOpen) return null;
    for (let i = 0; i < this.rows.length; i++) {
      const r = this.rows[i];
      if (inside(p, r.less)) { this.pick = i; return { row: r.key, dir: -1 }; }
      if (inside(p, r.more)) { this.pick = i; return { row: r.key, dir: 1 }; }
      if (inside(p, r.box)) { this.pick = i; return { row: r.key, dir: 1 }; }
    }
    // Anywhere else inside the card swallows the tap; outside it closes.
    return inside(p, this.cardRect) ? { row: null, dir: 0 } : { row: 'back', dir: 0 };
  }

  update(dt) {
    this.t += dt;
    this.bugX -= dt * 0.035;
    if (this.bugX < -0.12) this.bugX = 1.12;
  }

  draw(ctx, vw, vh, safe, now) {
    const S = this.sprites;
    const ts = vh / 9;
    const groundY = vh - ts * 2;

    const P = this.pal;
    const sky = ctx.createLinearGradient(0, 0, 0, vh);
    sky.addColorStop(0, P.skyTop);
    sky.addColorStop(0.62, P.cloud);
    sky.addColorStop(1, P.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, vw, vh);

    if (S) {
      const cloud = S.tile('cloud');
      if (cloud) {
        const h = ts * 1.15, w = h * (cloud[2] / cloud[3]);
        const off = -(this.t * 9) % (w * 2.1);
        for (let i = -1; off + i * w * 2.1 < vw + w; i++) {
          ctx.globalAlpha = 0.9;
          ctx.drawImage(S.img, cloud[0], cloud[1], cloud[2], cloud[3],
                        off + i * w * 2.1, ts * (0.5 + 0.55 * ((i % 3 + 3) % 3) / 3), w, h);
        }
        ctx.globalAlpha = 1;
      }
      const hill = S.tile('hill');
      if (hill) {
        const h = ts * 3.6, w = h * (hill[2] / hill[3]);
        const off = -(this.t * 14) % w;
        for (let i = -1; off + i * w < vw + w; i++) {
          ctx.drawImage(S.img, hill[0], hill[1], hill[2], hill[3],
                        off + i * w, groundY - h + ts * 0.5, w, h);
        }
      }

      // ground, with the grass row on top and dirt beneath it
      for (let x = -ts; x < vw + ts; x += ts) {
        const r = ((x / ts) | 0) % 5;
        const name = r === 0 ? 'ground_flower' : r === 2 ? 'ground_alt' : 'ground';
        S.blit(ctx, name, x, groundY, ts + 1, ts + 1);
        S.blit(ctx, 'dirt', x, groundY + ts, ts + 1, ts + 1);
      }
      // trees are foreground, standing on the ground like everything else
      S.blitStanding(ctx, 'tree', vw * 0.12, groundY + 3, ts * 3.4);
      S.blitStanding(ctx, 'tree', vw * 0.68, groundY + 3, ts * 3.0);
      // The plants lean in the wind. Each one gets its own phase AND its own
      // rate from its seed: a shared phase is a chorus line, and a shared rate
      // is a metronome -- they drift apart and back together, which is what a
      // few plants in the same breeze actually do.
      sway(ctx, S, 'cattail', vw * 0.08, groundY + 2, ts * 1.6, 0.055, now, 1);
      sway(ctx, S, 'cattail', vw * 0.93, groundY + 2, ts * 1.4, 0.055, now, 2);
      sway(ctx, S, 'flower', vw * 0.20, groundY + 2, ts * 0.8, 0.035, now, 3);
      sway(ctx, S, 'mushroom', vw * 0.55, groundY + 2, ts * 1.2, 0.018, now, 4);
      S.blitStanding(ctx, 'shrine', vw * 0.80, groundY + 3, ts * 3.1);

      // a Mudbug patrolling the title, because a still screen looks broken
      const bug = S.row('enemy', 'mudbug');
      if (bug.length) {
        const i = Math.floor(this.t * 8) % Math.max(1, bug.length - 2);
        S.draw(ctx, 'enemy', 'mudbug', i, this.bugX * vw, groundY + 2, ts, S.bugScale, -1);
      }

      // Maisie, idling, a little larger than she runs
      const idle = S.row('axi', 'idle');
      if (idle.length) {
        const i = Math.floor(this.t * 6) % idle.length;
        S.draw(ctx, 'axi', 'idle', i, vw * 0.30, groundY + 3, ts, S.axiScale * 1.9, 1);
      }
    }

    // floating Dewdrops
    for (let i = 0; i < 6; i++) {
      const x = vw * (0.1 + 0.16 * i) + Math.sin(this.t * 0.6 + i) * 14;
      const y = vh * (0.30 + 0.07 * ((i * 3) % 4)) + Math.sin(this.t * 1.3 + i * 2) * 10;
      const r = ts * 0.15;
      ctx.fillStyle = P.dewShadow;
      ctx.beginPath(); ctx.arc(x, y + r * 0.2, r * 1.05, 0, 7); ctx.fill();
      const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
      g.addColorStop(0, P.dewCore); g.addColorStop(0.45, P.dew); g.addColorStop(1, P.water);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }

    // the wordmark, such as it is
    const size = Math.min(vw * 0.19, vh * 0.34);
    const cx = vw / 2, cy = vh * 0.30;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${size}px system-ui, sans-serif`;
    ctx.save();
    ctx.shadowColor = 'rgba(20,10,50,0.35)';
    ctx.shadowBlur = size * 0.16;
    ctx.shadowOffsetY = size * 0.07;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = P.ink;
    ctx.lineWidth = size * 0.16;
    ctx.strokeText('AXI', cx, cy);
    ctx.restore();
    const fill = ctx.createLinearGradient(0, cy - size * 0.5, 0, cy + size * 0.5);
    fill.addColorStop(0, P.white);
    fill.addColorStop(0.5, P.bloom);
    fill.addColorStop(1, P.bloomDeep);
    ctx.fillStyle = fill;
    ctx.fillText('AXI', cx, cy);

    ctx.font = `700 ${Math.max(11, size * 0.115)}px system-ui, sans-serif`;
    ctx.lineWidth = Math.max(3, size * 0.05);
    ctx.strokeStyle = P.ink;
    ctx.lineJoin = 'round';
    ctx.strokeText(say('title.sub'), cx, cy + size * 0.62);
    ctx.fillStyle = P.white;
    ctx.fillText(say('title.sub'), cx, cy + size * 0.62);

    // What this is. Said plainly, because somebody arriving from a store page
    // should learn it is three stages before they learn anything else, rather
    // than discover it when the game stops.
    //
    // Above the wordmark, not below it. Below is where the subtitle, the
    // start prompt and the controls legend all already are, and on a short
    // window the legend grows upwards into whatever is above it -- which is
    // how the first version of this ended up printed across the key list.
    const ds = Math.max(9, size * 0.085);
    const dlabel = say('title.demo');
    ctx.font = `800 ${ds}px system-ui, sans-serif`;
    const dw = ctx.measureText(dlabel).width + ds * 2.2, dh = ds * 2.1;
    const dx = cx - dw / 2, dy = safe.top + ts * 0.3;
    ctx.fillStyle = 'rgba(24, 18, 38, 0.62)';
    roundRect(ctx, dx, dy, dw, dh, dh / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 214, 120, 0.55)';
    ctx.lineWidth = Math.max(1, ds * 0.12);
    roundRect(ctx, dx, dy, dw, dh, dh / 2);
    ctx.stroke();
    ctx.fillStyle = P.uiGold;
    ctx.textBaseline = 'middle';
    ctx.fillText(dlabel, cx, dy + dh / 2 + ds * 0.06);

    // With a keyboard, the start prompt is the legend's heading rather than a
    // line of its own. They were fighting for the same strip of screen between
    // the subtitle and the grass, and one block of text that says how to start
    // and how to play beats two that overlap.
    const rows = this.controls;
    if (rows.length) {
      const ks = Math.max(9, ts * 0.155), lh = ks * 1.62, pad = ks * 1.25;
      const hs = Math.max(12, ts * 0.24);
      ctx.font = `600 ${ks}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = 'left';
      const labelW = Math.max(...rows.map(r => ctx.measureText(say(r[0])).width));
      const keyW = Math.max(...rows.map(r => ctx.measureText(r[1]).width));
      const gap = ks * 1.8;
      ctx.font = `800 ${hs}px system-ui, sans-serif`;
      const headW = ctx.measureText(this.prompt).width;
      const bw = Math.max(labelW + gap + keyW, headW) + pad * 2;
      const bh = hs * 1.9 + rows.length * lh + pad * 1.2;
      // centred in whatever is left between the subtitle and the ground
      const top = cy + size * 0.72, bottom = groundY - ts * 0.4;
      const by = Math.max(top, (top + bottom - bh) / 2), bx = cx - bw / 2;
      ctx.fillStyle = 'rgba(24, 18, 38, 0.70)';
      roundRect(ctx, bx, by, bw, bh, ks);
      ctx.fill();

      if (Math.floor(now / 520) % 2 === 0) {
        ctx.textAlign = 'center';
        ctx.fillStyle = P.uiGold;
        ctx.fillText(this.prompt, cx, by + pad * 0.5 + hs);
      }
      ctx.textAlign = 'left';
      ctx.font = `600 ${ks}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      rows.forEach(([label, keys], i) => {
        const y = by + pad * 0.5 + hs * 1.9 + lh * (i + 0.78);
        ctx.globalAlpha = 0.74;
        ctx.fillStyle = P.white;
        ctx.fillText(say(label), bx + pad, y);
        ctx.globalAlpha = 1;
        ctx.fillStyle = P.uiGold;
        ctx.fillText(keys, bx + pad + labelW + gap, y);
      });
      ctx.textAlign = 'center';
    } else if (Math.floor(now / 520) % 2 === 0) {
      const ps = Math.max(13, ts * 0.30), py = groundY - ts * 1.6;
      ctx.font = `800 ${ps}px system-ui, sans-serif`;
      ctx.lineWidth = Math.max(3, ps * 0.32);
      ctx.strokeStyle = P.ink;
      ctx.strokeText(this.prompt, cx, py);
      ctx.fillStyle = P.uiGold;
      ctx.fillText(this.prompt, cx, py);   // clear of the Mudbug's path
    }
    // The language row, bottom left, out of the way of everything. It is a
    // button on a touch screen and the L key everywhere else, and it says its
    // own name in its own language -- a list of languages written in English
    // is a list for people who already read English.
    // Sized for a thumb, not for the text: 44px is the smallest target a
    // phone's own buttons use, and at 10px type these were half that.
    const ls = Math.max(15, ts * 0.28);
    ctx.font = `700 ${ls}px system-ui, sans-serif`;
    const label = `\u25c2  ${NATIVE[this.lang] || this.lang}  \u25b8`;
    const lw = ctx.measureText(label).width + ls * 2.2;
    const lh2 = Math.max(44, ls * 2.6);
    const lx = safe.left + ts * 0.35, ly = vh - safe.bottom - ts * 0.35 - lh2;
    this.langRect = { x: lx, y: ly, w: lw, h: lh2 };
    ctx.fillStyle = 'rgba(24, 18, 38, 0.55)';
    roundRect(ctx, lx, ly, lw, lh2, ls * 0.8);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = P.white;
    ctx.globalAlpha = 0.9;
    ctx.fillText(label, lx + lw / 2, ly + lh2 * 0.5 + ls * 0.36);
    ctx.globalAlpha = 1;

    // The settings button, bottom right: the other corner from the language
    // row, because those are the two things on this screen that are not
    // "start" and they should not be next to each other.
    const gs = lh2;
    const gx = vw - safe.right - ts * 0.35 - gs, gy = vh - safe.bottom - ts * 0.35 - gs;
    this.gearRect = { x: gx, y: gy, w: gs, h: gs };
    ctx.fillStyle = 'rgba(24, 18, 38, 0.55)';
    roundRect(ctx, gx, gy, gs, gs, ls * 0.8);
    ctx.fill();
    cog(ctx, gx + gs / 2, gy + gs / 2, gs * 0.30, P.white, 0.9);

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';

    if (this.settingsOpen) this.drawSettings(ctx, vw, vh, safe, now);
    if (this.placing) this.drawPlacing(ctx, vw, vh, safe);
  }

  /** The settings panel.
   *
   * A row per choice. Each is drawn and
   * measured in the same pass, and the rectangles are kept for the tap test,
   * so a control cannot drift away from the place you have to press.
   */
  drawSettings(ctx, vw, vh, safe, now) {
    const P = this.pal, S = this.settings;
    if (!S) return;
    const ts = vh / 9;
    ctx.save();
    // The title goes back behind glass rather than away: this is a pause, and
    // a panel over nothing would read as a different screen.
    ctx.fillStyle = 'rgba(12, 9, 26, 0.72)';
    ctx.fillRect(0, 0, vw, vh);

    const fs = Math.max(13, ts * 0.22);
    const rowH = fs * 2.5;
    const cw = Math.min(vw - safe.left - safe.right - ts * 0.6, fs * 26);
    const ROWS = PANEL_ROWS;
    const ch = fs * 2.6 + rowH * ROWS + fs * 3.2;
    const cx0 = (vw - cw) / 2, cy0 = (vh - ch) / 2;
    this.cardRect = { x: cx0, y: cy0, w: cw, h: ch };
    ctx.fillStyle = 'rgba(28, 22, 48, 0.96)';
    roundRect(ctx, cx0, cy0, cw, ch, fs * 0.9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = Math.max(1, fs * 0.08);
    roundRect(ctx, cx0, cy0, cw, ch, fs * 0.9);
    ctx.stroke();

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'center';
    ctx.font = `800 ${Math.round(fs * 1.15)}px system-ui, sans-serif`;
    ctx.fillStyle = P.uiGold;
    ctx.fillText(say(this.pausing ? 'ui.paused' : 'ui.settings'), vw / 2, cy0 + fs * 1.9);

    const bars = 10;
    const fps = S.fps === 0 ? say('ui.auto') : String(S.fps);
    const spec = [
      { key: 'sound', label: say('ui.sound'), value: S.muted ? say('ui.off') : say('ui.on') },
      { key: 'volume', label: say('ui.volume'), value: null, fill: S.volume, bars },
      { key: 'fps', label: say('ui.frameRate'), value: fps },
      { key: 'stick', label: say('ui.stick'), value: say(S.stick === 'fixed' ? 'ui.fixed' : 'ui.anywhere') },
      { key: 'jump', label: say('ui.jump'),
        value: say(S.jump === 'big' ? 'ui.bigButton' : S.jump === 'button' ? 'ui.button' : 'ui.rightSide') },
      { key: 'aspot', label: say('ui.aButton'), value: say('ui.move') },
      { key: 'tilt', label: say('ui.tilt'), value: S.tilt ? say('ui.on') : say('ui.off') },
    ];

    this.rows = [];
    const padX = fs * 1.4;
    spec.forEach((r, i) => {
      const y = cy0 + fs * 2.9 + rowH * i;
      const on = i === this.pick;
      if (on) {
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        roundRect(ctx, cx0 + fs * 0.6, y, cw - fs * 1.2, rowH, fs * 0.5);
        ctx.fill();
      }
      ctx.textAlign = 'left';
      ctx.font = `700 ${Math.round(fs)}px system-ui, sans-serif`;
      ctx.fillStyle = on ? P.white : 'rgba(255,255,255,0.72)';
      ctx.fillText(r.label, cx0 + padX, y + rowH * 0.5 + fs * 0.36);

      // The value sits right, between two arrows you can press.
      const aW = fs * 1.6;
      const right = cx0 + cw - padX;
      const vW = fs * 7.2;
      const less = { x: right - vW - aW, y, w: aW, h: rowH };
      const more = { x: right - aW * 0.2, y, w: aW, h: rowH };
      const box = { x: less.x + aW, y, w: vW - aW * 0.2, h: rowH };
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillText('\u25c2', less.x + aW / 2, y + rowH * 0.5 + fs * 0.36);
      ctx.fillText('\u25b8', more.x + aW / 2, y + rowH * 0.5 + fs * 0.36);

      if (r.value !== null) {
        ctx.fillStyle = on ? P.uiGold : P.white;
        // Shrunk to fit: "BIG BUTTON" is two words in English and longer in
        // most of the other twelve.
        let vf = fs * 0.95;
        ctx.font = `700 ${Math.round(vf)}px system-ui, sans-serif`;
        const wid = ctx.measureText(r.value).width;
        if (wid > box.w * 0.96) {
          vf *= (box.w * 0.96) / wid;
          ctx.font = `700 ${Math.max(9, Math.round(vf))}px system-ui, sans-serif`;
        }
        ctx.fillText(r.value, box.x + box.w / 2, y + rowH * 0.5 + fs * 0.36);
      } else {
        // A meter, not a number: nobody wants to know that it is at 0.6.
        const bw = box.w / (r.bars * 1.7), gap = bw * 0.7;
        const total = r.bars * bw + (r.bars - 1) * gap;
        const bx = box.x + (box.w - total) / 2, bh = fs * 0.95;
        for (let k = 0; k < r.bars; k++) {
          const lit = (k + 0.5) / r.bars <= r.fill;
          ctx.fillStyle = lit ? (on ? P.uiGold : P.white) : 'rgba(255,255,255,0.18)';
          const kh = bh * (0.45 + 0.55 * ((k + 1) / r.bars));
          ctx.fillRect(bx + k * (bw + gap), y + rowH * 0.5 + bh * 0.5 - kh, bw, kh);
        }
      }
      this.rows.push({ key: r.key, box, less, more });
    });

    // BACK is a row too, so the keyboard can reach it the same way. Paused,
    // it is RESUME, with QUIT beside it for the way out to the title.
    const by = cy0 + fs * 2.9 + rowH * ROWS + fs * 0.2;
    const bw2 = fs * 7, bh2 = fs * 2, gap2 = fs * 0.8;
    const buttons = this.pausing ? [['back', 'ui.resume'], ['quit', 'ui.quit']] : [['back', 'ui.back']];
    const left = (vw - (bw2 * buttons.length + gap2 * (buttons.length - 1))) / 2;
    buttons.forEach(([key, label], i) => {
      const on = this.pick === ROWS + i;
      const bx2 = left + i * (bw2 + gap2);
      ctx.fillStyle = on ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.08)';
      roundRect(ctx, bx2, by, bw2, bh2, fs * 0.6);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.font = `700 ${Math.round(fs * 0.95)}px system-ui, sans-serif`;
      ctx.fillStyle = on ? P.uiGold : P.white;
      ctx.fillText(say(label), bx2 + bw2 / 2, by + bh2 * 0.5 + fs * 0.34);
      const box = { x: bx2, y: by, w: bw2, h: bh2 };
      this.rows.push({ key, box, less: box, more: box });
    });

    ctx.restore();
    ctx.textAlign = 'left';
  }
}

/** A rectangle made bigger on every side, for a tap test more forgiving than the drawing. */
function grow(r, k) {
  return r && { x: r.x - k, y: r.y - k, w: r.w + 2 * k, h: r.h + 2 * k };
}

/** Is that point inside that rectangle? Both may be missing. */
function inside(p, r) {
  return !!(r && p && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
}

/** A cog, drawn rather than typed: the glyph is in some fonts and not others,
 *  and a settings button that renders as a box on one phone is not one. */
function cog(ctx, cx, cy, r, colour, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = colour;
  const teeth = 8, tw = r * 0.34, th = r * 0.42;
  for (let i = 0; i < teeth; i++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((i / teeth) * Math.PI * 2);
    ctx.fillRect(-tw / 2, -r - th * 0.55, tw, th);
    ctx.restore();
  }
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.42, 0, 7); ctx.fill();
  ctx.restore();
}
