/*
 * The town below THE BELL TOWER (belltower.js): the way in, from the broken bridge to the
 * cathedral square. World x -8,450 to -420; the square and the towers go on from 0.
 *
 *   1  the bridge    -8,450 to -6,500, over the river. LOW the barges; MIDDLE the ferry
 *                    bell on the old pier, by its rope; HIGH the bats it strikes, to the
 *                    warehouse roof
 *   2  the gate      -6,500 to -5,000. The town is shut for the night: ring the gate bell
 *                    and the portcullis goes up. Or go over: its lip throws you to the wall
 *   3  the market    -5,000 to -3,200, climbing. LOW the wet street; MIDDLE the stalls'
 *                    awnings, which throw you up between the houses; HIGH the roofs, eave
 *                    to ridge to eave
 *   4  the chapel    -3,200 to -420, up 520 and down again. Its bell strikes seven bats
 *                    still, in a line, all the way down the hill to the square
 *
 * The rule (your weight rings things) is met here for the first time, once at each place.
 * Heights are written up; y is down. The street is the first part of the tower's own way up
 * (one line of ground, so walking on is always enough, but for the river and the gate).
 */
import { makeMover } from '../traps.js';
import { glow, poly } from '../draw.js';
import { strataUnder } from '../strata.js';
const { sin, cos, abs, max, min, floor, PI } = Math;
const hash = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };
const line = (p, x0, y0, x1, y1) => { p.moveTo(x0, y0); p.lineTo(x1, y1); };
const GOLD = '#e8b35a', GOLDC = '#fff3d0', SLATE = '#8fb0ff', SLATEC = '#e4ecff', WOOD = '#d9a05a';
const CLOTH = [['#c8324a', '#ff9aa8'], ['#3a5fd0', '#a8c0ff'], ['#c88a2a', '#ffe0a0']];

export const TOWN0 = -8450, RIVER = [-7420, -6500, -400];
// the street, to where the tower's own way begins; the bridge, up to where it is broken
export const STREET = [[-6500, -200], [-5960, -200], [-5560, 0], [-4720, 0], [-4560, 50], [-4180, 50], [-4040, 110], [-3660, 110], [-3520, 180], [-3260, 180], [-2660, 520], [-1960, 520], [-1240, 180], [-1020, 180], [-640, 0]];
const BRIDGE = [[TOWN0, -190], [-8100, -190], [-7800, -130], [RIVER[0], -112]];
const ROOFS = [   // x0, x1, eave, ridge, the street at its foot
  [-6200, -5820, 60, 240, -200], [-4990, -4710, 330, 480, 0], [-4480, -4120, 390, 570, 40], [-3910, -3560, 440, 640, 100], [-3350, -3050, 530, 700, 180],
];
const AWN = [[-4670, -4520, 150], [-4085, -3945, 215], [-3525, -3385, 300]];
const GATE = { x0: -5300, x1: -5080, top: 420, arch: 250 };
const CHAPEL = [-2500, -2170, 520];

// what it adds to the build. First its ground, made with the tower's `ledge`; then `hang`, once
// there are bells to hang: b = { add, bell, rope, bat }
export function buildTown(ledge) {
  const bridge = Object.assign(BRIDGE.map(([x, h]) => [x, -h]), { cloud: true, paved: true, under: 40 });
  const pier = ledge([[-6992, -176], [-6916, -176]], 'town');
  const wallwalk = ledge([[GATE.x0 - 26, GATE.top], [GATE.x1 + 26, GATE.top]], 'town'), turret = ledge([[-5150, 570], [-5070, 570]], 'town');
  const roofs = ROOFS.map(([x0, x1, e, r]) => ledge([[x0 - 16, e - 14], [(x0 + x1) / 2, r], [x1 + 16, e - 14]], 'roof', { low: false }));
  const awn = AWN.map(([x0, x1, h], i) => ({ x0, x1, h, i, u: 0, v: 0, p: ledge([[x0, h], [x1, h - 12]], 'town') }));
  const crates = [[-5760, -5690, -44], [-5690, -5640, 40]].map(([x0, x1, h]) => ledge([[x0, h], [x1, h]], 'crate'));
  const nave = ledge([[CHAPEL[0] - 16, 736], [(CHAPEL[0] + CHAPEL[1]) / 2, 930], [CHAPEL[1] + 16, 736]], 'roof', { low: false });
  let GB = null;

  const T = {
    bridge, barges: [], pier, wallwalk, turret, roofs, awn, crates, nave, gate: { open: false, u: 0 }, scene: null,
    checkpoints: [[-8260, -190], [-6420, -200], [-5000, 0], [-3440, 180], [-2620, 520]],
    hints: [
      { x: -7340, y: -150, title: 'THE BELL TOWER', line: 'fly into a rope: it is caught · swing on it, and its bell rings' },
      { x: -5640, y: -330, title: 'THE GATE BELL', line: 'shut for the night · ring its bell and the gate goes up' },
      { x: -4800, y: -250, title: 'THE MARKET', line: 'an awning throws you up to the roofs' },
      { x: -2240, y: -790, title: 'THE CHAPEL BELL', line: 'ring it: the bats hang still, all the way down the hill · {act}' },
    ],
    secret: { id: 'watch', x: -5110, y: -616, r: 62, title: "THE WATCHMAN'S SEAT", line: 'scratched in the stone: something green went by, and tipped its head to me' },
    hang(b) {
      // the river: two barges at their moorings; the ferry bell on what is left of the pier
      this.barges = [[-7130, 0], [-6775, 2]].map(([x, ph]) => ({ x, ph, pl: b.add(makeMover(125, t => ({ x: x + 10 * sin(t * 0.5 + ph), y: 236 + 7 * sin(t * 1.1 + ph), a: 0.02 * sin(t * 0.8 + ph) }), { r: 8, kind: 'barge', n: 5 })) }));
      for (const q of this.barges) q.pl.noDraw = true;
      b.rope(-7080, 60, 165, b.bell('ferry', -6954, 40, { L: 110, hw: 42, A: 1.0, T: 1.7, note: 4 }), 21);
      GB = b.bell('gate', -5430, 300, { L: 110, hw: 42, A: 1.05, T: 1.8, note: 2 });
      b.rope(-5560, 250, 165, GB, 22);
      b.rope(-2040, 800, 190, b.bell('chapel', -1900, 830, { L: 140, hw: 48, A: 1.1, T: 2, note: 3 }), 23);
      // bats: over the river to the warehouse; over the roofs; and the seven down the hill
      for (const [x, h] of [[-6840, 90], [-6700, 160], [-6560, 210], [-6400, 270], [-5240, 560], [-4960, 640], [-1740, 700], [-1585, 650], [-1430, 590], [-1275, 520], [-1120, 445], [-965, 370], [-810, 300]]) b.bat(x, h);
    },
    // the ground's top at x (y), or null over the river
    top(x) {
      const L = x <= RIVER[0] ? BRIDGE : x >= RIVER[1] ? STREET : null; if (!L) return null;
      for (let i = 1; i < L.length; i++) if (x <= L[i][0]) { const [ax, ah] = L[i - 1], [bx, bh] = L[i]; return -(ah + (bh - ah) * max(0, x - ax) / (bx - ax)); }
      return 0;
    },
    update(dt, t, m, fx, alive) {
      const g = this.gate;
      if (!g.open && GB && GB.amp > 0.24) { g.open = true; if (fx) { fx.sfx('release', 160); fx.shake(4); fx.text(GATE.x0, -300, 'THE GATE GOES UP', GOLDC, 18); } }
      if (!g.open && alive && m.pos.x > GATE.x1) g.open = true;            // (over the wall: it is let up behind you)
      g.u = min(1, g.u + (g.open ? dt * 0.8 : 0));
      // shut: you stop at its foot, and in the air against it
      if (g.u < 0.7 && alive && m.pos.y > -GATE.top + 12 && m.pos.x > GATE.x0 - 24 && m.pos.x < GATE.x0 + 60) {
        if (m.state === 'swing') m.release(false);
        const sf = m.surf, P = m.state === 'ground' && sf && sf.ch.poly;
        if (P && P[sf.k + 1] && P[sf.k + 1][0] > GATE.x0) { sf.t = (GATE.x0 - 24 - P[sf.k][0]) / (P[sf.k + 1][0] - P[sf.k][0]); m.gs = min(0, m.gs); }
        else { m.pos.x = GATE.x0 - 24; m.vel.x = min(0, m.vel.x); }
      }
      // the awnings: come down on one, and it throws you
      for (const a of this.awn) {
        a.v += (-a.u * 260 - a.v * 9) * dt; a.u += a.v * dt;
        if (alive && m.state === 'ground' && m.surf && m.surf.ch.poly === a.p) {
          const hard = inpJump(m) ? 1 : 0.9; m.leaveSurface(); m.leftT = 0.12; m.vel.y = -1080 * hard; m.vel.x = m.vel.x * 0.55 + 60 * (m.facing || 1); a.v = 9; a.u = 0.5;
          if (fx) { fx.sfx('rebound', 700); fx.ring(m.pos.x, -a.h, CLOTH[a.i % 3][1], 70); fx.burst(m.pos.x, -a.h - 6, 10, [CLOTH[a.i % 3][1], '#dfe8ff'], 220); }
        }
      }
    },
  };
  return T;
}
const inpJump = m => m.inputJump || m.glideHeld;

/* ================================================================ its drawing.
   The still parts (houses, stalls, the wall) are paths made once, the first time they are
   seen; each frame fills them and lights what flickers. */
function house(x0, x1, base, eave, ridge, seed, o = {}) {
  const w = x1 - x0, mid = (x0 + x1) / 2, H = { x0, x1, base, ridge, dim: o.dim, win: [], body: new Path2D(), beam: new Path2D(), roof: new Path2D(), tile: new Path2D(), stack: new Path2D() };
  const y = h => -h, foot = base - 60, jet = o.dim ? 6 : 12, J = base + 120 + 20 * hash(seed);                     // (the upper floors stand out over the street)
  H.body.moveTo(x0 + jet, y(foot)); H.body.lineTo(x0 + jet, y(J)); H.body.lineTo(x0, y(J + 14)); H.body.lineTo(x0, y(eave)); H.body.lineTo(mid, y(ridge)); H.body.lineTo(x1, y(eave)); H.body.lineTo(x1, y(J + 14)); H.body.lineTo(x1 - jet, y(J)); H.body.lineTo(x1 - jet, y(foot)); H.body.closePath();
  // the frame: posts, rails, braces
  const n = max(2, Math.round(w / 95)), cw = w / n, B = H.beam;
  line(B, x0, y(J + 14), x1, y(J + 14)); line(B, x0 + jet, y(J), x1 - jet, y(J)); line(B, x0, y(eave), x1, y(eave));
  const rows = []; for (let h = J + 14; h < eave - 60; h += 112) rows.push([h, min(eave, h + 112)]);
  rows.forEach(([a, b], r) => {
    if (r) line(B, x0, y(a), x1, y(a));
    for (let i = 0; i <= n; i++) line(B, x0 + i * cw, y(a), x0 + i * cw, y(b));
    for (let i = 0; i < n; i++) {
      const q = hash(seed * 7 + r * 5 + i), cx = x0 + (i + 0.5) * cw;
      if (q < 0.62 && b - a > 80) H.win.push({ x: cx - 17, y: y(a + 82), w: 34, h: 48, lit: hash(seed + r * 3 + i * 1.7) < (o.lit ?? 0.7), ph: q * 20 });
      else if (q < 0.82) { line(B, x0 + i * cw, y(a), x0 + (i + 1) * cw, y(b)); line(B, x0 + (i + 1) * cw, y(a), x0 + i * cw, y(b)); } else { line(B, x0 + i * cw, y(a), cx, y(b)); line(B, cx, y(b), x0 + (i + 1) * cw, y(a)); }
    }
  });
  // the street floor: a door, a shop's window
  const dx = x0 + w * (0.24 + 0.1 * hash(seed + 2)); H.door = [dx, y(base)];
  if (!o.dim && !o.shut) H.win.push({ x: x0 + w * 0.56, y: y(base + 88), w: 76, h: 46, lit: true, ph: seed, shop: true });
  if (ridge - eave > 120) H.win.push({ x: mid - 13, y: y(eave + 62), w: 26, h: 34, lit: hash(seed + 9) < 0.6, ph: seed * 2 });                                            // the gable's
  // the roof's edge, thick, its tiles in courses either side
  const s = (ridge - eave) / (w / 2), R = H.roof, th = 30;
  R.moveTo(x0 - 16, y(eave - 14)); R.lineTo(mid, y(ridge)); R.lineTo(x1 + 16, y(eave - 14)); R.lineTo(x1 + 16, y(eave - 14 - th)); R.lineTo(mid, y(ridge - th * 1.25)); R.lineTo(x0 - 16, y(eave - 14 - th)); R.closePath();
  for (let x = x0 - 6; x < x1 + 10; x += 13) { const h = ridge - abs(x - mid) * (ridge - eave + 14) / (w / 2 + 16); line(H.tile, x, y(h), x, y(h - th * 0.62)); }
  // a chimney, behind the ridge
  const kx = mid + (hash(seed + 4) < 0.5 ? -1 : 1) * w * 0.27, kh = ridge - abs(kx - mid) * s; H.smoke = [kx, y(kh + 62)];
  H.stack.rect(kx - 15, y(kh + 52), 30, 70); H.stack.rect(kx - 20, y(kh + 60), 40, 10);
  return H;
}
function drawHouse(ctx, H, t, v) {
  const k = H.dim ? 0.42 : 1;
  ctx.fillStyle = H.dim ? '#0a0f20' : '#10101e'; ctx.fill(H.stack); ctx.strokeStyle = `rgba(200,150,110,${0.4 * k})`; ctx.lineWidth = 1.2; ctx.stroke(H.stack);
  // its smoke, leaning with the rain's wind
  ctx.fillStyle = `rgba(150,170,220,${0.05 * k})`; for (let i = 0; i < 6; i++) { const u = (t * 0.12 + i / 6 + hash(H.x0)) % 1; ctx.beginPath(); ctx.arc(H.smoke[0] - 60 * u * u, H.smoke[1] - 150 * u, 8 + 26 * u, 0, PI * 2); ctx.fill(); }
  ctx.fillStyle = H.dim ? '#0b1122' : '#161224'; ctx.fill(H.body);
  ctx.strokeStyle = H.dim ? 'rgba(150,170,230,0.09)' : 'rgba(70,40,18,0.9)'; ctx.lineWidth = H.dim ? 3 : 7; ctx.stroke(H.beam);
  ctx.strokeStyle = H.dim ? 'rgba(150,170,230,0.12)' : 'rgba(217,160,90,0.34)'; ctx.lineWidth = 1.1; ctx.stroke(H.beam);
  for (const w of H.win) {
    const f = w.lit ? (0.82 + 0.1 * sin(t * 1.7 + w.ph) + 0.06 * sin(t * 7 + w.ph * 3)) * (H.dim ? 0.5 : 1) : 0;
    ctx.fillStyle = w.lit ? `rgba(255,${186 + 14 * f | 0},100,${0.72 * f})` : 'rgba(40,58,110,0.5)'; ctx.fillRect(w.x, w.y, w.w, w.h);
    if (w.lit && !H.dim) { ctx.globalCompositeOperation = 'lighter'; const cx = w.x + w.w / 2, cy = w.y + w.h / 2, r = w.shop ? 120 : 74, g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(255,176,80,${0.24 * f})`); g.addColorStop(1, 'rgba(255,176,80,0)'); ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over'; }
    // leaded panes
    ctx.strokeStyle = H.dim ? 'rgba(10,12,24,0.8)' : 'rgba(40,22,10,0.92)'; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let x = w.x + 11; x < w.x + w.w - 2; x += 12) { ctx.moveTo(x, w.y); ctx.lineTo(x, w.y + w.h); } for (let y = w.y + 15; y < w.y + w.h - 2; y += 16) { ctx.moveTo(w.x, y); ctx.lineTo(w.x + w.w, y); } ctx.stroke();
    ctx.strokeStyle = H.dim ? 'rgba(150,170,230,0.16)' : 'rgba(255,214,150,0.6)'; ctx.lineWidth = 1.2; ctx.strokeRect(w.x, w.y, w.w, w.h);
  }
  if (!H.dim) {   // the door, and a step
    const [x, y] = H.door; ctx.fillStyle = '#2a170c'; ctx.beginPath(); ctx.moveTo(x - 24, y); ctx.lineTo(x - 24, y - 72); ctx.quadraticCurveTo(x, y - 96, x + 24, y - 72); ctx.lineTo(x + 24, y); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(217,160,90,0.55)'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.beginPath(); for (const o of [-8, 8]) { ctx.moveTo(x + o, y); ctx.lineTo(x + o, y - 82); } ctx.strokeStyle = 'rgba(217,160,90,0.22)'; ctx.stroke();
  }
  ctx.fillStyle = H.dim ? '#0d1428' : '#241a34'; ctx.fill(H.roof); ctx.strokeStyle = H.dim ? 'rgba(150,170,230,0.14)' : 'rgba(170,140,220,0.4)'; ctx.lineWidth = 1.1; ctx.stroke(H.tile); if (H.dim) ctx.stroke(H.roof);
}
function lampPost(ctx, x, y, t, h = 150) {
  const p = new Path2D(); line(p, x, y, x, y - h); line(p, x, y - h, x + 22, y - h); line(p, x + 22, y - h, x + 22, y - h + 8); line(p, x, y - h + 24, x + 14, y - h); line(p, x - 9, y, x + 9, y);
  glow(ctx, p, '#8a90b8', '#dfe6ff', 1.3, 0.6);
  const lx = x + 22, ly = y - h + 22, f = 0.86 + 0.14 * sin(t * 8 + x) * sin(t * 3.1 + x);
  ctx.globalCompositeOperation = 'lighter'; let g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 170); g.addColorStop(0, `rgba(255,196,104,${0.5 * f})`); g.addColorStop(0.25, `rgba(255,180,90,${0.15 * f})`); g.addColorStop(1, 'rgba(255,170,80,0)'); ctx.fillStyle = g; ctx.fillRect(lx - 170, ly - 170, 340, 340);
  g = ctx.createLinearGradient(0, ly, 0, y); g.addColorStop(0, `rgba(255,200,120,${0.14 * f})`); g.addColorStop(1, 'rgba(255,200,120,0.02)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(lx - 5, ly); ctx.lineTo(lx - 78, y); ctx.lineTo(lx + 78, y); ctx.lineTo(lx + 5, ly); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
  const b = poly([[lx - 7, ly - 12], [lx + 7, ly - 12], [lx + 10, ly + 8], [lx - 10, ly + 8]]); ctx.fillStyle = `rgba(255,220,150,${0.9 * f})`; ctx.fill(b); glow(ctx, b, GOLD, GOLDC, 0.9, 0.9);
}
// one of the town's people, cloaked: s its height over 100; a watchman has a lantern and a bill
function person(ctx, x, y, s, f, col, step, watch, t) {
  ctx.save(); ctx.translate(x, y - 3 * abs(sin(step))); ctx.scale(f * s, s);
  const k = 5 * sin(step), c = new Path2D(); c.moveTo(-17 - k, 0); c.lineTo(-13, -46); c.lineTo(-7, -72); c.lineTo(8, -72); c.lineTo(15, -44); c.lineTo(17 + k, 0); c.lineTo(5, -5); c.lineTo(-3, 0); c.lineTo(-10, -5); c.closePath();
  const hd = poly([[-10, -74], [-6, -92], [4, -96], [12, -84], [8, -73]]);
  ctx.fillStyle = '#0c0a16'; ctx.fill(c); ctx.fill(hd); ctx.fillStyle = 'rgba(255,214,170,0.75)'; ctx.fillRect(4, -86, 5, 8);
  glow(ctx, c, col, '#ffffff', 0.9, 0.5); glow(ctx, hd, col, '#ffffff', 0.9, 0.5);
  const fd = new Path2D(); line(fd, -3, -68, -5, -6); line(fd, 6, -66, 9, -8); ctx.strokeStyle = col; ctx.globalAlpha = 0.25; ctx.stroke(fd); ctx.globalAlpha = 1;
  if (watch) {
    const p = new Path2D(); line(p, -20, 0, -20, -128); p.moveTo(-20, -128); p.lineTo(-10, -114); p.lineTo(-20, -104); line(p, 10, -56, 28, -50); line(p, 28, -50, 28, -42); glow(ctx, p, WOOD, GOLDC, 1, 0.7);
    ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(28, -34, 0, 28, -34, 110); g.addColorStop(0, 'rgba(255,206,120,0.6)'); g.addColorStop(1, 'rgba(255,190,100,0)'); ctx.fillStyle = g; ctx.fillRect(-82, -144, 220, 220); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#ffe6b0'; ctx.fillRect(23, -42, 10, 14);
  }
  ctx.restore();
}
function cat(ctx, x, y, t, f = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(f, 1); const w = 9 * sin(t * 1.3), p = poly([[-16, 0], [-15, -14], [-6, -25], [3, -30], [4, -42], [8, -36], [13, -36], [17, -42], [18, -30], [13, -23], [11, 0]]), tl = new Path2D(); tl.moveTo(-14, -3); tl.quadraticCurveTo(-34, 2, -36, -16 + w);
  ctx.fillStyle = '#07060e'; ctx.fill(p); glow(ctx, p, '#9aa6d8', '#fff', 0.8, 0.5); glow(ctx, tl, '#9aa6d8', '#fff', 1.6, 0.5);
  if ((t % 4.3) > 0.16) { ctx.fillStyle = '#ffd86a'; ctx.fillRect(8, -33, 2.4, 2.4); ctx.fillRect(13, -33, 2.4, 2.4); } ctx.restore();
}
function sign(ctx, x, y, k, t) {   // hung out over the street: a fish, a boot, a key, a loaf
  const a = 0.09 * sin(t * 1.4 + x), arm = new Path2D(); line(arm, x - 40, y, x + 6, y); glow(ctx, arm, '#8a90b8', '#dfe6ff', 1.2, 0.6);
  ctx.save(); ctx.translate(x - 10, y); ctx.rotate(a); const b = new Path2D(); b.rect(-24, 9, 48, 36); line(b, -16, 0, -16, 9); line(b, 16, 0, 16, 9); ctx.fillStyle = '#1c120c'; ctx.fillRect(-24, 9, 48, 36); glow(ctx, b, WOOD, GOLDC, 1, 0.7);
  const p = new Path2D();
  if (k === 0) { p.moveTo(-16, 27); p.quadraticCurveTo(-2, 14, 10, 27); p.quadraticCurveTo(-2, 40, -16, 27); p.moveTo(10, 27); p.lineTo(18, 20); p.lineTo(18, 34); p.closePath(); }
  else if (k === 1) { p.moveTo(-6, 14); p.lineTo(4, 14); p.lineTo(4, 30); p.lineTo(15, 34); p.lineTo(15, 40); p.lineTo(-6, 40); p.closePath(); }
  else if (k === 2) { p.arc(-9, 27, 6, 0, PI * 2); line(p, -3, 27, 16, 27); line(p, 10, 27, 10, 34); line(p, 15, 27, 15, 34); } else { p.ellipse(0, 28, 16, 9, 0, 0, PI * 2); line(p, -6, 22, -3, 33); line(p, 2, 21, 5, 33); }
  glow(ctx, p, GOLD, GOLDC, 1.1, 0.95); ctx.restore();
}
const inV = (v, a, b) => b > v.x0 && a < v.x1;

function scene(T) {
  const back = [], front = [];
  for (let x = -6480, i = 0; x < -560; i++) {
    const w = 190 + 120 * hash(i + 1), base = -T.top(max(-6500, x + w / 2)) - 40, e = base + 330 + 200 * hash(i + 5);
    if (!(x + w > -5420 && x < -4990) && !(x + w > -2760 && x < -1700)) back.push(house(x, x + w, base, e, e + w * (0.55 + 0.3 * hash(i + 8)), i + 40, { dim: true, lit: 0.45 }));
    x += w * (0.86 + 0.5 * hash(i + 3));
  }
  ROOFS.forEach(([x0, x1, e, r, b], i) => front.push(house(x0, x1, b, e, r, i + 3, { shut: i === 4 })));
  // the far bank's trees and the town wall's length, behind it all
  return { back, front };
}

export function drawTownBack(R, w, v, T) {
  if (v.x0 > -300) return;
  const { ctx } = R, t = R.t, S = T.scene || (T.scene = scene(T));
  // ---- the river: the far bank, lights on the water, the mist on it
  if (inV(v, TOWN0, RIVER[1] + 200)) {
    const y = -RIVER[2]; const g = ctx.createLinearGradient(0, y - 260, 0, y + 20); g.addColorStop(0, 'rgba(120,150,230,0)'); g.addColorStop(1, 'rgba(120,150,230,0.16)'); ctx.fillStyle = g; ctx.fillRect(max(v.x0, TOWN0 - 600), y - 260, min(v.x1, RIVER[1]) - max(v.x0, TOWN0 - 600), 280);
    // bare willows along the near bank
    for (const [x, h, s] of [[-8380, 330, 1], [-8010, 420, 2], [-7640, 360, 3]]) if (inV(v, x - 220, x + 220)) {
      const b0 = T.top(x) + 10, p = new Path2D(), q = new Path2D(); p.moveTo(x - 13, b0); p.quadraticCurveTo(x - 4, b0 - h * 0.5, x - 8 + 26 * hash(s), b0 - h); p.quadraticCurveTo(x + 14, b0 - h * 0.5, x + 15, b0); p.closePath();
      for (let k = 0; k < 13; k++) { const d = k % 2 ? 1 : -1, a = 0.35 + 0.65 * k / 13, L = 60 + 110 * hash(k + s * 9), ox = x + 8, oy = b0 - h * a, sw = 7 * sin(t * 0.9 + k + s); q.moveTo(ox, oy); q.quadraticCurveTo(ox + d * L * 0.6, oy - 60, ox + d * L + sw, oy + 40 + 80 * hash(k + s)); }
      ctx.fillStyle = '#0a0d18'; ctx.fill(p); glow(ctx, p, '#7a86b8', '#dfe6ff', 0.8, 0.35); ctx.strokeStyle = 'rgba(150,170,230,0.28)'; ctx.lineWidth = 1.6; ctx.stroke(q);
    }
    // the bridge as it was: its broken end, the pier in the stream
    const p = new Path2D(), q = new Path2D(); p.rect(-6996, 176, 84, 330); p.moveTo(-7010, 470); p.lineTo(-6954, 410); p.lineTo(-6898, 470); ctx.fillStyle = '#0d1326'; ctx.fill(p); glow(ctx, p, SLATE, SLATEC, 1, 0.4); for (let yy = 200; yy < 420; yy += 30) line(q, -6996, yy, -6912, yy); ctx.strokeStyle = 'rgba(143,176,255,0.2)'; ctx.lineWidth = 1.1; ctx.stroke(q);
    const f = new Path2D(); f.rect(-6966, -150, 8, 326); line(f, -7090, -72, -6890, -72); line(f, -6962, -20, -7030, -72); line(f, -6962, -20, -6900, -72); ctx.fillStyle = '#1a120a'; ctx.fill(f); glow(ctx, f, WOOD, '#ffe6c0', 0.9, 0.55);
  }
  for (const H of S.back) if (inV(v, H.x0 - 40, H.x1 + 40)) drawHouse(ctx, H, t, v);
  // ---- the town wall and its gate
  if (inV(v, GATE.x0 - 320, GATE.x1 + 200)) {
    const body = new Path2D(), cr = new Path2D(), { x0, x1, top, arch } = GATE, mx = (x0 + x1) / 2;
    body.rect(x0, -top, x1 - x0, top + 40); ctx.fillStyle = '#10172c'; ctx.fill(body);
    ctx.save(); ctx.clip(body); ctx.strokeStyle = 'rgba(143,176,255,0.14)'; ctx.lineWidth = 1.2; ctx.beginPath(); for (let r = 0; r < 14; r++) { ctx.moveTo(x0, -r * 34); ctx.lineTo(x1, -r * 34); for (let c = 0; c < 5; c++) { const xx = x0 + c * 58 + (r % 2) * 29; ctx.moveTo(xx, -r * 34); ctx.lineTo(xx, -r * 34 - 34); } } ctx.stroke(); ctx.restore();
    // the arch through it, lit from inside
    const a = new Path2D(); a.moveTo(x0 + 18, 4); a.lineTo(x0 + 18, -arch * 0.6); a.quadraticCurveTo(mx, -arch * 1.35, x1 - 18, -arch * 0.6); a.lineTo(x1 - 18, 4); a.closePath(); const g = ctx.createRadialGradient(mx, -90, 10, mx, -90, 220); g.addColorStop(0, '#5a3516'); g.addColorStop(1, '#0a0d18'); ctx.fillStyle = g; ctx.fill(a); glow(ctx, a, SLATE, SLATEC, 1.1, 0.5);
    for (let x = x0 - 26; x < x1 + 20; x += 46) cr.rect(x, -top - 34, 26, 34); cr.rect(x0 - 26, -top, x1 - x0 + 52, 20); ctx.fillStyle = '#141d38'; ctx.fill(cr); glow(ctx, cr, SLATE, SLATEC, 1, 0.4);
    // the turret, with its cone; a banner either side: three corners, two arms folded
    const tu = new Path2D(); tu.rect(-5146, -570, 72, 150); ctx.fillStyle = '#121a32'; ctx.fill(tu); glow(ctx, tu, SLATE, SLATEC, 1, 0.45); const po = new Path2D(); line(po, -5140, -570, -5140, -690); line(po, -5080, -570, -5080, -690); const co = poly([[-5166, -688], [-5110, -800], [-5054, -688]]); ctx.fillStyle = '#241a34'; ctx.fill(co); glow(ctx, po, WOOD, GOLDC, 1, 0.6); glow(ctx, co, '#b49ae8', '#f0e8ff', 1.1, 0.7);
    for (const bx of [x0 + 34, x1 - 34]) { const sw = 3 * sin(t * 1.2 + bx), b = poly([[bx - 20, -385], [bx + 20, -385], [bx + 20 + sw, -290], [bx + sw, -272], [bx - 20 + sw, -290]]); ctx.fillStyle = '#5a1424'; ctx.fill(b); glow(ctx, b, '#ff6a7e', '#ffe0e4', 0.9, 0.5); const e = new Path2D(); e.moveTo(bx - 9, -362); e.lineTo(bx + 9, -362); e.lineTo(bx, -346); e.closePath(); line(e, bx - 11, -330, bx + 3, -318); line(e, bx + 11, -330, bx - 3, -318); line(e, bx, -346, bx + sw * 0.6, -300); glow(ctx, e, GOLD, GOLDC, 0.9, 0.8); }
    // the portcullis
    const gy = -190 * (T.gate.u * T.gate.u * (3 - 2 * T.gate.u)), pc = new Path2D(); ctx.save(); ctx.clip(a); for (let i = 0; i < 6; i++) { const x = x0 + 8 + i * 9; line(pc, x, gy + 2, x, gy - 270); } for (let k = 0; k < 9; k++) line(pc, x0 + 4, gy - 16 - k * 30, x0 + 58, gy - 16 - k * 30); glow(ctx, pc, '#aab6e0', '#ffffff', 1.8, 0.9); ctx.restore();
    // the bell's bracket
    const br = new Path2D(); line(br, x0, -404, -5600, -404); line(br, -5480, -404, x0, -330); line(br, -5560, -404, -5560, -250); ctx.lineWidth = 6; ctx.strokeStyle = '#1a120a'; ctx.stroke(br); glow(ctx, br, WOOD, '#ffe6c0', 1.1, 0.7);
  }
  // ---- the chapel
  if (inV(v, CHAPEL[0] - 200, -1700)) {
    const [x0, x1, b] = CHAPEL, mx = (x0 + x1) / 2, y = -b, body = poly([[x0, y + 8], [x0, -750], [mx, -930], [x1, -750], [x1, y + 8]]); ctx.fillStyle = '#121a32'; ctx.fill(body); glow(ctx, body, SLATE, SLATEC, 1, 0.45);
    // its west window: jewels, lit from within
    ctx.save(); const ro = new Path2D(); ro.arc(mx, -760, 46, 0, PI * 2); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; ctx.fillStyle = ['#ff3b5c', '#3b7bff', '#ffb52e', '#b45cff'][i % 4]; ctx.globalAlpha = 0.5 + 0.12 * sin(t * 1.3 + i); ctx.beginPath(); ctx.moveTo(mx, -760); ctx.arc(mx, -760, 46, a, a + PI / 6); ctx.fill(); } ctx.globalAlpha = 1; for (let i = 0; i < 12; i++) line(ro, mx, -760, mx + 46 * cos(i / 6 * PI), -760 + 46 * sin(i / 6 * PI)); glow(ctx, ro, '#c8d6ff', '#fff', 0.9, 0.8); ctx.restore();
    for (const x of [x0 + 54, x1 - 54]) { ctx.fillStyle = `rgba(255,190,100,${0.5 + 0.08 * sin(t * 2 + x)})`; const l = new Path2D(); l.moveTo(x - 15, y - 60); l.lineTo(x - 15, y - 130); l.quadraticCurveTo(x, y - 168, x + 15, y - 130); l.lineTo(x + 15, y - 60); l.closePath(); ctx.fill(l); glow(ctx, l, GOLD, GOLDC, 0.9, 0.7); }
    const dr = new Path2D(); dr.moveTo(mx - 32, y); dr.lineTo(mx - 32, y - 80); dr.quadraticCurveTo(mx, y - 132, mx + 32, y - 80); dr.lineTo(mx + 32, y); ctx.fillStyle = '#2a170c'; ctx.fill(dr); glow(ctx, dr, WOOD, GOLDC, 1, 0.7);
    const rf = poly([[x0 - 16, -736], [mx, -930], [x1 + 16, -736], [x1 + 16, -706], [mx, -892], [x0 - 16, -706]]); ctx.fillStyle = '#241a34'; ctx.fill(rf); const cx = new Path2D(); line(cx, mx, -930, mx, -990); line(cx, mx - 16, -970, mx + 16, -970); glow(ctx, cx, GOLD, GOLDC, 1.3, 0.8);
    // the yard's stones, and the bell's frame
    const gs = new Path2D(); for (const [x, h] of [[-2640, 40], [-2585, 52], [-2110, 46], [-2065, 36]]) { gs.moveTo(x - 13, y); gs.lineTo(x - 13, y - h + 10); gs.quadraticCurveTo(x, y - h - 8, x + 13, y - h + 10); gs.lineTo(x + 13, y); } ctx.fillStyle = '#0e1428'; ctx.fill(gs); glow(ctx, gs, '#7a86b8', '#dfe6ff', 0.9, 0.4);
    const fr = new Path2D(); fr.rect(-2062, -970, 11, 450); fr.rect(-1770, -970, 11, 540); line(fr, -2090, -930, -1740, -930); line(fr, -2056, -850, -1990, -930); line(fr, -1765, -850, -1830, -930); line(fr, -2110, -960, -1915, -1030); line(fr, -1915, -1030, -1720, -960); line(fr, -2110, -960, -1720, -960); line(fr, -2040, -930, -2040, -800); ctx.fillStyle = '#1a120a'; ctx.fill(fr); glow(ctx, fr, WOOD, '#ffe6c0', 1, 0.6);
  }
  for (const H of S.front) if (inV(v, H.x0 - 60, H.x1 + 60)) drawHouse(ctx, H, t, v);
  // ---- strung across the street, eave to eave: lanterns, washing left out in the rain
  const ro = new Path2D();
  for (const [ax, ah, bx, bh, k] of [[-4695, 300, -4495, 345, 0], [-4105, 355, -3925, 400, 1], [-3545, 395, -3365, 480, 0]]) if (inV(v, ax, bx)) {
    const mid = u => [ax + (bx - ax) * u, -(ah + (bh - ah) * u) + 46 * 4 * u * (1 - u) + 2 * sin(t * 1.2 + ax)]; ro.moveTo(ax, -ah); for (let i = 1; i <= 10; i++) ro.lineTo(...mid(i / 10));
    for (let i = 1; i < 6; i++) { const [x, y] = mid(i / 6); if (k) { const sw = 4 * sin(t * 1.6 + i); const c = poly([[x - 13, y], [x + 13, y], [x + 12 + sw, y + 34], [x - 12 + sw, y + 38]]); ctx.fillStyle = 'rgba(170,185,230,0.5)'; ctx.fill(c); glow(ctx, c, '#c8d4ff', '#fff', 0.8, 0.5); } else { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,170,70,0.13)'; ctx.beginPath(); ctx.arc(x, y + 13, 32, 0, PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = ['#ff9a4a', '#ffd070', '#ff7a5a'][i % 3]; ctx.beginPath(); ctx.ellipse(x, y + 13, 7, 10, 0, 0, PI * 2); ctx.fill(); } }
  }
  ctx.strokeStyle = 'rgba(200,210,250,0.5)'; ctx.lineWidth = 1.3; ctx.stroke(ro);
  for (const [x, h, k] of [[-6225, 20, 0], [-4668, 205, 1], [-4080, 262, 2], [-3520, 345, 3]]) if (inV(v, x - 60, x + 60)) sign(ctx, x, -h, k, t);
  for (const x of [-8200, -7560, -6300, -5650, -4300, -3780, -2700, -1330, -930, -480]) if (inV(v, x - 200, x + 200)) lampPost(ctx, x, T.top(x), t);
  // ---- its people, those still out
  const walk = (x0, x1, sp, ph) => { const L = x1 - x0, u = ((t * sp + ph) % (2 * L) + 2 * L) % (2 * L); return u < L ? [x0 + u, 1, t * sp / 9] : [x1 - (u - L), -1, t * sp / 9]; };
  for (const [a, b2, sp, ph, col, watch] of [[-6400, -5980, 34, 0, '#8fb0ff', true], [-4900, -4300, 46, 200, '#ff9aa8', false], [-3880, -3600, 26, 90, '#ffd08a', false], [-1200, -1040, 18, 30, '#c0a8ff', true]]) { const [x, f, st] = walk(a, b2, sp, ph); if (inV(v, x - 140, x + 140)) person(ctx, x, T.top(x), 1.08, f, col, st, watch, t); }
  if (inV(v, -3300, -3100)) cat(ctx, -3205, -701, t, -1);
}

export function drawTownMid(R, w, v, T) {
  if (v.x0 > -300) return;
  const { ctx } = R, t = R.t;
  // ---- the ground, as what it is: the bridge on its arches, the street on its stone
  const fillUnder = (pts, d) => { const p = new Path2D(); p.moveTo(pts[0][0], -pts[0][1]); for (const [x, h] of pts) p.lineTo(x, -h); p.lineTo(pts[pts.length - 1][0], d); p.lineTo(pts[0][0], d); p.closePath(); return p; };
  if (inV(v, TOWN0, RIVER[0] + 40)) {
    const road = [[TOWN0 - 1200, -190], ...BRIDGE], p = fillUnder(road, 760), x = RIVER[0];   // (the road goes on, back the way you came)
    for (const [cx, r] of [[-7640, 130], [-8010, 120]]) { p.moveTo(cx + r, 760); p.lineTo(cx + r, 330); p.arc(cx, 330, r, 0, PI, true); p.lineTo(cx - r, 760); p.closePath(); }
    ctx.save(); ctx.fillStyle = '#0c1224'; ctx.fill(p, 'evenodd'); ctx.clip(p, 'evenodd'); strataUnder(R, road.map(([a, h]) => [a, -h]), v); ctx.restore();
    const a = new Path2D(); for (const [cx, r] of [[-7640, 130], [-8010, 120]]) { a.moveTo(cx + r, 520); a.lineTo(cx + r, 330); a.arc(cx, 330, r, 0, PI, true); a.lineTo(cx - r, 520); } glow(ctx, a, SLATE, SLATEC, 1.2, 0.5);
    const b = new Path2D(); b.moveTo(x, 112); b.lineTo(x + 14, 136); b.lineTo(x - 8, 160); b.lineTo(x + 10, 196); b.lineTo(x - 14, 240); b.lineTo(x - 4, 420); glow(ctx, b, SLATE, SLATEC, 1.4, 0.7);
  }
  if (inV(v, RIVER[1], -378)) {
    const S = [...STREET, [-378, 0]]; ctx.fillStyle = '#0b1020'; ctx.fill(fillUnder(S, 760)); strataUnder(R, S.map(([x, h]) => [x, -h]), v);
    const q = new Path2D(); line(q, RIVER[1], 200, RIVER[1], 470); for (let y = 240; y < 400; y += 44) line(q, RIVER[1], y, RIVER[1] + 24, y); glow(ctx, q, SLATE, SLATEC, 1.2, 0.5);
    // the hill's steps, cut into its slope
    const st = new Path2D(); for (const [ax, ah, bx, bh] of [[-3260, 180, -2660, 520], [-1960, 520, -1240, 180], [-1020, 180, -640, 0]]) { const n = Math.round(abs(bh - ah) / 17), dx = (bx - ax) / n, dh = (bh - ah) / n; for (let i = 0; i < n; i++) { const x = ax + i * dx, h = ah + i * dh; if (x < v.x0 - 40 || x > v.x1 + 40) continue; if (dh > 0) { st.moveTo(x, -h); st.lineTo(x + dx, -h); st.lineTo(x + dx, -h - dh); } else { st.moveTo(x, -h); st.lineTo(x, -h - dh); st.lineTo(x + dx, -h - dh); } } } ctx.strokeStyle = 'rgba(143,176,255,0.45)'; ctx.lineWidth = 1.4; ctx.stroke(st);
    // the wet street gives back its lights
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const [x, w2, a] of [...[-6300, -5650, -4300, -3780, -2700, -1330, -930, -480].map(x => [x + 22, 26, 0.2]), ...ROOFS.map(([x0, x1]) => [x0 + (x1 - x0) * 0.7, 60, 0.14]), [-5190, 90, 0.16]]) { if (!inV(v, x - 80, x + 80)) continue; const y = T.top(x), sh = 5 * sin(t * 2.3 + x), g = ctx.createLinearGradient(0, y, 0, y + 90); g.addColorStop(0, `rgba(255,186,96,${a * 1.5})`); g.addColorStop(1, 'rgba(255,170,80,0)'); ctx.fillStyle = g; for (let k = 0; k < 5; k++) ctx.fillRect(x - w2 / 2 + k * w2 / 5 + sh * (k % 2 ? 1 : -1) * 0.4, y + 3, w2 / 5 - 2, 40 + 46 * hash(k + x)); } ctx.restore();
  }
  const way = new Path2D(); [[TOWN0 - 1200, -190], ...BRIDGE].forEach(([x, h], i) => i ? way.lineTo(x, -h) : way.moveTo(x, -h)); [...STREET, [-378, 0]].forEach(([x, h], i) => i ? way.lineTo(x, -h) : way.moveTo(x, -h));
  way.moveTo(-6996, 176); way.lineTo(-6912, 176); way.moveTo(GATE.x0 - 26, -GATE.top); way.lineTo(GATE.x1 + 26, -GATE.top); way.moveTo(-5150, -570); way.lineTo(-5070, -570);
  glow(ctx, way, SLATE, SLATEC, 2.4, 1);
  const rf = new Path2D(); for (const r of [...T.roofs, T.nave]) r.forEach(([x, y], i) => i ? rf.lineTo(x, y) : rf.moveTo(x, y)); glow(ctx, rf, '#b49ae8', '#f4eeff', 2.4, 1);
  if (R.lit) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = R.lit.style; ctx.lineWidth = 3; ctx.stroke(way); ctx.stroke(rf); ctx.globalCompositeOperation = 'source-over'; }
  // ---- barges
  for (const b of T.barges) if (inV(v, b.x - 200, b.x + 200)) {
    const N = b.pl.chains[0].nodes, a = b.pl.nodes[N[0]], c = b.pl.nodes[N[N.length - 1]], X = u => a.x + (c.x - a.x) * u, Y = u => a.y + (c.y - a.y) * u;
    const h = poly([[a.x - 26, a.y - 16], [a.x, a.y], [c.x, c.y], [c.x + 26, c.y - 16], [c.x - 8, c.y + 74], [a.x + 8, a.y + 74]]), pl = new Path2D(); ctx.fillStyle = '#1c120a'; ctx.fill(h); glow(ctx, h, WOOD, '#ffe6c0', 1, 0.6); for (const d of [24, 46]) line(pl, a.x + 2, a.y + d, c.x - 2, c.y + d); ctx.strokeStyle = 'rgba(217,160,90,0.3)'; ctx.lineWidth = 1.2; ctx.stroke(pl);
    const top = new Path2D(); line(top, a.x, a.y, c.x, c.y); glow(ctx, top, GOLD, GOLDC, 2.4, 1);
    // sacks aboard behind, and a lantern at the stern
    for (let k = 0; k < 3; k++) { const s = new Path2D(); s.ellipse(X(0.22 + k * 0.1), Y(0.3) - 13, 17, 13, 0, 0, PI * 2); ctx.fillStyle = '#231a14'; ctx.fill(s); glow(ctx, s, '#b8a078', '#fff', 0.8, 0.4); }
    lampPost(ctx, X(0.93), Y(0.93), t + b.ph, 74);
  }
  // ---- the awnings: striped, sagging where they are pushed
  for (const a of T.awn) if (inV(v, a.x0 - 40, a.x1 + 40)) {
    const [c, l] = CLOTH[a.i % 3], n = 7, y = u => -a.h + 12 * u + (5 + 60 * a.u) * 4 * u * (1 - u), st = new Path2D(); const base = T.top((a.x0 + a.x1) / 2);
    line(st, a.x0 + 4, y(0), a.x0 + 4, base); line(st, a.x1 - 4, y(1), a.x1 - 4, base); glow(ctx, st, WOOD, GOLDC, 1.1, 0.6);
    const tb = new Path2D(); tb.rect(a.x0 + 4, base - 52, a.x1 - a.x0 - 8, 52); ctx.fillStyle = '#1a110b'; ctx.fill(tb); glow(ctx, tb, WOOD, GOLDC, 1, 0.45); for (let k = 0; k < 8; k++) { ctx.fillStyle = ['#ff8a4a', '#ffc85a', '#d8506a', '#b88aff'][(k + a.i) % 4]; ctx.beginPath(); ctx.arc(a.x0 + 20 + k * 15, base - 58 - 3 * (k % 2), 7, 0, PI * 2); ctx.globalAlpha = 0.75; ctx.fill(); ctx.globalAlpha = 1; }
    for (let k = 0; k < n; k++) { const u0 = k / n, u1 = (k + 1) / n, xa = a.x0 + (a.x1 - a.x0) * u0, xb = a.x0 + (a.x1 - a.x0) * u1, p = new Path2D(); p.moveTo(xa, y(u0)); p.lineTo(xb, y(u1)); p.lineTo(xb, y(u1) + 26); p.quadraticCurveTo((xa + xb) / 2, y(u1) + 40, xa, y(u0) + 26); p.closePath(); ctx.fillStyle = k % 2 ? '#e8dcc8' : c; ctx.globalAlpha = 0.85; ctx.fill(p); ctx.globalAlpha = 1; }
    const e = new Path2D(); e.moveTo(a.x0, y(0)); for (let k = 1; k <= 12; k++) e.lineTo(a.x0 + (a.x1 - a.x0) * k / 12, y(k / 12)); glow(ctx, e, l, '#ffffff', 2.4, 1);
  }
  for (const c of T.crates) { const [[x0, y], [x1]] = c; if (!inV(v, x0, x1)) continue; const b = T.top((x0 + x1) / 2), p = new Path2D(); p.rect(x0, y, x1 - x0, b - y); line(p, x0, y, x1, b); line(p, x1, y, x0, b); ctx.fillStyle = '#1c120a'; ctx.fillRect(x0, y, x1 - x0, b - y); glow(ctx, p, WOOD, GOLDC, 1.2, 0.7); }
}
