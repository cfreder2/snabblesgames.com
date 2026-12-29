/*
 * Keyboard, gamepad and touch, merged into one stick and two buttons.
 *
 * Presses are timestamped rather than flagged, so the controller can ask "was jump
 * pressed in the last 140 ms?" -- that buffer is what makes a jump pressed a hair before
 * landing still count, which is most of what makes a platformer feel fair.
 *
 * Keyboard layout: arrows + Z (jump) / X (strike), or WASD + Space or J (jump) / K
 * (strike). Jump sits left of strike in both, as it does on a pad. Shift is deliberately
 * not used: tapped five times on Windows it opens the Sticky Keys dialog mid-game.
 */
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.stick = { x: 0, y: 0 };
    this.jump = false; this.act = false;
    this.pressT = { jump: -1, act: -1 };
    this.now = 0;
    this.override = null;          // tests drive the game through this
    this.touch = { stickId: null, ox: 0, oy: 0, sx: 0, sy: 0, buttons: new Map(), active: false };
    this.lastDevice = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.any = false;
    this.retryHeld = false;        // R, or the pad's Back, held
    this.pausePressed = false;     // the pad's Start, pressed this frame
    this.paused = () => false;     // set by the game: while paused, touches go to the menu
    this.onMenuTap = null;
    this.onPauseTap = null;
    this.onMusicTap = null;
    this.bind();
  }

  bind() {
    const down = e => {
      if (e.repeat) return;
      const k = e.code;
      this.keys.add(k);
      this.any = true; this.lastDevice = 'keys';
      if (JUMP.includes(k)) this.pressT.jump = this.now;
      if (ACT.includes(k)) this.pressT.act = this.now;
      if (GAME_KEYS.includes(k)) e.preventDefault();
    };
    const up = e => { this.keys.delete(e.code); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', () => this.keys.clear());

    const c = this.canvas;
    // The mouse (and a pen) through pointer events; fingers through touch events. Pointer
    // events cannot stop iOS's own handling of a touch: a held thumb brought up the text
    // magnifier, a drag scrolled or bounced the page, and a system gesture could take a
    // finger without ever saying it had lifted, so the stick stayed held. Touch events
    // can be refused (preventDefault), and every one lists the fingers really down.
    c.addEventListener('pointerdown', e => this.pdown(e));
    c.addEventListener('contextmenu', e => e.preventDefault());
    const opt = { passive: false };
    c.addEventListener('touchstart', e => this.tstart(e), opt);
    c.addEventListener('touchmove', e => this.tmove(e), opt);
    c.addEventListener('touchend', e => this.tend(e), opt);
    c.addEventListener('touchcancel', e => this.tend(e), opt);
    for (const ev of ['selectstart', 'gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(ev, e => e.preventDefault(), opt);
    // gone from the screen (another app, a notification pulled down, the tab hidden): no
    // finger is still on it
    const drop = () => this.releaseTouches();
    window.addEventListener('blur', drop);
    window.addEventListener('pagehide', drop);
    document.addEventListener('visibilitychange', drop);
  }

  // touch layout, in CSS pixels
  layout() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const s = Math.min(1.25, Math.max(0.8, Math.min(w, h) / 420));
    return {
      jump: { x: w - 78 * s, y: h - 92 * s, r: 50 * s },
      act: { x: w - 190 * s, y: h - 64 * s, r: 44 * s },
      pause: { x: w - 30 * s, y: 30 * s, r: 22 * s },
      // the music: one button, on for every device, beside the pause button
      music: { x: w - 82 * s, y: 30 * s, r: 18 * s },
      stickR: 72 * s,
    };
  }

  pdown(e) {
    if (e.pointerType === 'touch') return;          // fingers: see tstart
    this.any = true;
    const x = e.offsetX, y = e.offsetY;
    // the mouse plays no part: a click only gives the game the keyboard (an embedded
    // page gets no keys until it has been clicked once, which no page can get round)
    this.canvas.focus({ preventScroll: true });
    this.lastDevice = 'keys';
    const L = this.layout();
    if (Math.hypot(x - L.music.x, y - L.music.y) < L.music.r * 1.5) { if (this.onMusicTap) this.onMusicTap(); return; }
    if (this.paused() && this.onMenuTap) this.onMenuTap(x, y);
  }

  tstart(e) {
    e.preventDefault();
    this.any = true; this.lastDevice = 'touch'; this.touch.active = true;
    const r = this.canvas.getBoundingClientRect();
    for (const t of e.changedTouches) this.fingerDown(t.identifier, t.clientX - r.left, t.clientY - r.top);
    this.reconcile(e.touches);
  }
  tmove(e) {
    e.preventDefault();
    const r = this.canvas.getBoundingClientRect();
    for (const t of e.changedTouches) if (t.identifier === this.touch.stickId) this.stickTo(t.clientX - r.left, t.clientY - r.top);
    this.reconcile(e.touches);
  }
  tend(e) {
    e.preventDefault();
    for (const t of e.changedTouches) this.fingerUp(t.identifier);
    this.reconcile(e.touches);
  }
  // Anything held by a finger that is no longer on the glass is let go. An interrupted
  // touch that never sent its end is caught by the very next touch of any kind.
  reconcile(list) {
    const live = new Set(Array.from(list, t => t.identifier));
    if (this.touch.stickId !== null && !live.has(this.touch.stickId)) this.fingerUp(this.touch.stickId);
    for (const id of [...this.touch.buttons.keys()]) if (!live.has(id)) this.touch.buttons.delete(id);
  }

  fingerDown(id, x, y) {
    const L = this.layout();
    if (Math.hypot(x - L.music.x, y - L.music.y) < L.music.r * 1.5) { if (this.onMusicTap) this.onMusicTap(); return; }
    if (this.paused()) { if (this.onMenuTap) this.onMenuTap(x, y); return; }
    if (Math.hypot(x - L.pause.x, y - L.pause.y) < L.pause.r * 1.4) { if (this.onPauseTap) this.onPauseTap(); return; }
    const w = this.canvas.clientWidth;
    const dj = Math.hypot(x - L.jump.x, y - L.jump.y), da = Math.hypot(x - L.act.x, y - L.act.y);
    // a screen of choices (a level finished): a tap anywhere means go on; only the strike
    // button itself means its choice (play it again). Nearest-button, a tap in the middle
    // of the screen played the level again.
    if (this.choosing && this.choosing(x, y)) {
      const b = da < L.act.r * 1.15 ? 'act' : 'jump';
      this.touch.buttons.set(id, b); this.pressT[b] = this.now;
      return;
    }
    if (x > w * 0.45) {
      // right side: whichever button is nearer
      const b = dj / L.jump.r < da / L.act.r ? 'jump' : 'act';
      this.touch.buttons.set(id, b);
      this.pressT[b] = this.now;
    } else if (this.touch.stickId === null) {
      this.touch.stickId = id;
      this.touch.ox = x; this.touch.oy = y; this.touch.sx = 0; this.touch.sy = 0;
    }
  }
  stickTo(x, y) {
    const L = this.layout();
    let dx = x - this.touch.ox, dy = y - this.touch.oy;
    const d = Math.hypot(dx, dy);
    // a floating stick: the origin follows a thumb that drifts past the rim
    if (d > L.stickR) {
      const over = d - L.stickR;
      this.touch.ox += dx / d * over; this.touch.oy += dy / d * over;
      dx = x - this.touch.ox; dy = y - this.touch.oy;
    }
    this.touch.sx = dx / L.stickR; this.touch.sy = dy / L.stickR;
  }
  fingerUp(id) {
    if (id === this.touch.stickId) { this.touch.stickId = null; this.touch.sx = this.touch.sy = 0; }
    this.touch.buttons.delete(id);
  }
  // forget every held touch (pausing, resuming): a thumb that lifted while paused is not
  // still holding the stick
  releaseTouches() {
    this.touch.stickId = null; this.touch.sx = this.touch.sy = 0; this.touch.buttons.clear();
  }

  poll(now) {
    this.now = now;
    this.pausePressed = false;
    if (this.override) {
      const o = this.override;
      this.stick.x = o.stick ? o.stick.x : 0; this.stick.y = o.stick ? o.stick.y : 0;
      if (o.jump && !this.jump) this.pressT.jump = now;
      if (o.act && !this.act) this.pressT.act = now;
      this.jump = !!o.jump; this.act = !!o.act;
      return;
    }
    let x = 0, y = 0;
    const k = this.keys;
    if (k.has('ArrowLeft') || k.has('KeyA')) x -= 1;
    if (k.has('ArrowRight') || k.has('KeyD')) x += 1;
    if (k.has('ArrowUp') || k.has('KeyW')) y -= 1;
    if (k.has('ArrowDown') || k.has('KeyS')) y += 1;
    let jump = JUMP.some(c => k.has(c));
    let act = ACT.some(c => k.has(c));
    let retry = k.has('KeyR');

    // gamepad (standard mapping): A jump; X, B or a right shoulder strike; Start pauses;
    // Back held retries from the checkpoint
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      if (Math.hypot(ax, ay) > 0.2) { x = ax; y = ay; this.lastDevice = 'pad'; this.any = true; }
      const b = i => p.buttons[i] && p.buttons[i].pressed;
      if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = -1; if (b(13)) y = 1;
      const pj = b(0), pa = b(2) || b(1) || b(5) || b(7), ps = b(9);
      if (pj && !this.padJ) { this.pressT.jump = now; this.any = true; this.lastDevice = 'pad'; }
      if (pa && !this.padA) { this.pressT.act = now; this.any = true; this.lastDevice = 'pad'; }
      if (ps && !this.padS) { this.pausePressed = true; this.any = true; this.lastDevice = 'pad'; }
      this.padJ = pj; this.padA = pa; this.padS = ps;
      jump = jump || pj; act = act || pa; retry = retry || b(8);
    }

    // touch
    if (this.touch.stickId !== null) { x = this.touch.sx; y = this.touch.sy; }
    for (const b of this.touch.buttons.values()) { if (b === 'jump') jump = true; if (b === 'act') act = true; }

    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    this.stick.x = x; this.stick.y = y;
    this.jump = jump; this.act = act; this.retryHeld = retry;
  }

  // Was this pressed within the last `window` seconds? Consumes it if so.
  consume(name, window) {
    const t = this.pressT[name];
    if (t >= 0 && this.now - t <= window) { this.pressT[name] = -1; return true; }
    return false;
  }

  // What each control is called on the device in use, for the help on screen.
  glyphs() {
    return GLYPHS[this.lastDevice] || GLYPHS.keys;
  }
}

const JUMP = ['Space', 'KeyZ', 'KeyJ'];
const ACT = ['KeyX', 'KeyK'];
const GAME_KEYS = [...JUMP, ...ACT, 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

export const GLYPHS = {
  keys:  { device: 'keys',  move: '← →', up: '↑', down: '↓', jump: 'SPACE', act: 'X', pause: 'P', retry: 'R', mute: 'M', music: 'N' },
  pad:   { device: 'pad',   move: 'STICK', up: '↑', down: '↓', jump: 'A', act: 'X', pause: 'START', retry: 'BACK' },
  touch: { device: 'touch', move: 'THUMB', up: 'THUMB ↑', down: 'THUMB ↓', jump: 'JUMP', act: '⚔', pause: 'II', retry: 'II' },
};
