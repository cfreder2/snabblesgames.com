import { t as say } from './i18n.js?v=7ce8ad8feb';
// Typed-out dialogue, the way an 8-bit game does it: one character at a time,
// a blip per character, and a tap that either finishes the line or moves on.
//
// The typing is not decoration. It sets the pace of a scene, and letting a tap
// skip to the end of the line means it never costs a player who already read it.

const CPS = 30;                 // characters a second
const GRACE_MS = 260;           // a tap this soon after a line starts is ignored,
                                // so the tap that opened the box cannot skip it

/** Break a line to fit, in a language that may not use spaces.
 *
 * Breaking on spaces alone is correct for every language this game speaks
 * except the two that matter most for it: Chinese and Japanese put no spaces
 * between words, so the whole line arrives as one "word" and runs off the box.
 * So: break between words where there are words, and between characters where
 * a single word is already too wide -- which for those two is every line, and
 * for German is the occasional compound noun.
 */
function wrap(ctx, text, maxW) {
  const rows = [];
  let out = '';
  const push = () => { if (out) rows.push(out); out = ''; };
  for (const word of text.split(' ')) {
    const test = out ? out + ' ' + word : word;
    if (ctx.measureText(test).width <= maxW) { out = test; continue; }
    push();
    if (ctx.measureText(word).width <= maxW) { out = word; continue; }
    for (const ch of word) {
      if (ctx.measureText(out + ch).width > maxW) push();
      out += ch;
    }
  }
  push();
  return rows;
}

export class Dialog {
  constructor(sound, pal) {
    this.sound = sound;
    this.pal = pal;
    this.lines = [];
    this.i = 0;
    this.shown = 0;             // characters revealed of the current line
    this.startedAt = 0;
    this.done = true;
  }

  get active() { return !this.done; }

  show(lines, now) {
    this.lines = lines;
    this.i = 0;
    this.shown = 0;
    this.startedAt = now;
    this.done = false;
  }

  get line() { return this.lines[this.i]; }
  /** The line's words, in the language being played. */
  get text() { return say(this.line.s); }

  update(dt, now) {
    if (this.done) return;
    const full = this.text.length;
    if (this.shown >= full) return;
    const before = Math.floor(this.shown);
    this.shown = Math.min(full, this.shown + CPS * dt);
    const after = Math.floor(this.shown);
    // One blip every other character, and never on a space: a blip per letter
    // at thirty a second is a buzz, not a voice.
    for (let c = before; c < after; c++) {
      const ch = this.text[c];
      // ...and in WHOSE voice. A frog answering in the same blip the axolotl
      // asked in is two characters sharing one mouth.
      if (ch !== ' ' && c % 2 === 0) this.sound?.talk(c, this.line.who || 'maisie');
    }
  }

  /** A tap: finish the line if it is still typing, otherwise move on. */
  press(now) {
    if (this.done || now - this.startedAt < GRACE_MS) return;
    if (this.shown < this.text.length) {
      this.shown = this.text.length;
      return;
    }
    this.i++;
    this.shown = 0;
    this.startedAt = now;
    if (this.i >= this.lines.length) { this.done = true; this.i = 0; }
  }

  draw(ctx, vw, vh, safe, sprites, now) {
    if (this.done) return;

    // Everything here is measured in tiles, like the world it sits over.
    //
    // It used to be measured in pixels -- a 620x132 box with 17px type, whatever
    // the screen. On a phone that is most of the width and a third of the
    // height, which is right. On a 1080p monitor it is a postage stamp in the
    // middle of a large picture, with type too small to read from a sofa. The
    // game's one unit of length is the tile, and a thing that does not use it
    // is a thing that only looks right on the screen it was written on.
    const ts = vh / 9;
    const m = Math.max(safe.left, safe.right) + ts * 0.6;
    const w = Math.min(vw - m * 2, ts * 13);
    const h = ts * 2.6;
    const pad = ts * 0.32;
    const x = (vw - w) / 2;
    // Above the middle, not on it. The characters talking stand on the ground,
    // and a box centred on the screen covers whoever is being spoken to.
    const y = vh * 0.42 - h / 2;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = ts * 0.4;
    ctx.shadowOffsetY = ts * 0.11;
    ctx.fillStyle = this.pal.uiPanelSolid;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, ts * 0.36); ctx.fill();
    ctx.restore();

    ctx.strokeStyle = this.pal.uiEdge;
    ctx.lineWidth = Math.max(2, ts * 0.045);
    ctx.beginPath();
    ctx.roundRect(x + 2.5, y + 2.5, w - 5, h - 5, ts * 0.32);
    ctx.stroke();

    // The portrait is whoever is speaking. A line carries its own art as
    // "group/row", or "group/row/frame" when the first frame of a row is not
    // the one to show a face with. Without one it is Maisie, because most lines
    // are hers.
    let textX = x + pad * 1.3;
    const art = (this.line.art || 'axi/idle').split('/');
    const row = sprites ? sprites.row(art[0], art[1]) : [];
    const f = row[Math.min(+art[2] || 0, row.length - 1)];
    if (f) {
      const ih = h - pad * 2.4, iw = ih * (f[2] / f[3]);
      ctx.drawImage(sprites.img, f[0], f[1], f[2], f[3],
                    x + pad, y + h - pad * 1.2 - ih, iw, ih);
      textX = x + pad * 2 + iw;
    }

    const nameSize = Math.max(10, ts * 0.27);
    const textSize = Math.max(13, ts * 0.39);
    const lead = textSize * 1.3;

    ctx.textAlign = 'left';
    ctx.fillStyle = this.pal.uiAccent;
    ctx.font = `700 ${nameSize}px system-ui, sans-serif`;
    ctx.fillText(say('who.' + (this.line.who || 'maisie')), textX, y + pad + nameSize);

    ctx.fillStyle = this.pal.uiText;
    ctx.font = `600 ${textSize}px system-ui, sans-serif`;
    const text = this.text.slice(0, Math.floor(this.shown));
    const maxW = x + w - textX - pad * 1.6;
    let ty = y + pad * 1.3 + nameSize + textSize;
    for (const line of wrap(ctx, text, maxW)) {
      ctx.fillText(line, textX, ty);
      ty += lead;
    }

    // the chevron only appears once the line has finished typing
    if (this.shown >= this.text.length && Math.floor(now / 380) % 2 === 0) {
      const cx = x + w - pad * 1.3, cy = y + h - pad * 1.1;
      const r = ts * 0.15;
      ctx.fillStyle = this.pal.uiAccent;
      ctx.beginPath();
      ctx.moveTo(cx - r, cy - r * 0.55); ctx.lineTo(cx + r, cy - r * 0.55);
      ctx.lineTo(cx, cy + r * 0.7);
      ctx.closePath(); ctx.fill();
    }
  }
}
