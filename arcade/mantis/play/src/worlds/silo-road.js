/*
 * The road to THE SILO (silo.js): the prairie, that same October night, and what stands along it.
 * World x -9,500 to -2,100; the wire and the tower go on from there. Heights in this file are
 * from the prairie (S), up being less.
 *
 *   1  the drive-in     -9,500 to -8,000, on its hill. A picture with a very large insect in it.
 *                       LOW between the cars; MIDDLE their roofs, the projection room, the
 *                       screen's apron; HIGH its stair and its top edge, and the moths in the beam
 *   2  main street      -8,000 to -5,900. THE HOIST in the garage goes up and down on the beat.
 *                       Every sixteenth beat is a drill: the siren blows for four, and the town
 *                       gets down on the floor. LOW the pavement; MIDDLE awnings; HIGH the roofs,
 *                       and THE SIREN, which throws whoever is standing by it when it starts
 *   3  the crossing     -5,900 to -4,900. A lift bridge, sixteen beats: six down, four up, and
 *                       three each way. LOW the weir, under it; MIDDLE over, or up, on the span;
 *                       HIGH the heads of the towers
 *   4  the pumps        -4,900 to -3,450. Three PUMP JACKS that nod, four beats each. On at the
 *                       tail when it dips; at the head, at the top of its nod, you are thrown to
 *                       the next. LOW the road, on foot or on the convoy
 *   5  the radar        -3,450 to -2,100. THE DISH goes round, eight beats: on at one side of it,
 *                       off at the other. The convoy goes in at its door, and you go on
 *
 * Everything here moves on the world's one beat, and nothing here has teeth: the countdown is
 * not started by any of it (silo.js starts it at the hatch). Nothing here can kill you.
 */
import { makeMover } from '../traps.js';
import { strataUnder } from '../strata.js';
import { glow } from '../draw.js';
import { drawFigure } from '../figure.js';
const { sin, cos, abs, max, min, floor, ceil, PI, atan2 } = Math;
const hash = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };
const mod = (a, n) => ((a % n) + n) % n;
const ss = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export const ROAD0 = -9500, ROAD1 = -2100;
const HILL = -120;                                       // the drive-in's
const LAND = [[-10700, -160], [-9560, -132], [-9400, HILL], [-8080, HILL], [-7860, -16], [-7790, 0], [-5712, 0], [-5570, 150], [-5470, 212], [-5170, 216], [-5050, 150], [-4916, 2], [-4760, -14], [-4420, -84], [-4040, -150], [-3640, -210],
  [-3430, -330], [-3300, -360], [-2850, -360], [-2700, -300], [-2400, -36], [-2320, 0], [ROAD1, 0]];
const landY = x => { for (let i = 1; i < LAND.length; i++) if (x <= LAND[i][0]) { const [ax, ay] = LAND[i - 1], [bx, by] = LAND[i]; return ay + (by - ay) * max(0, x - ax) / (bx - ax); } return 0; };
const BOOTH = { x0: -9350, x1: -9170, y: HILL - 150, lens: [-9226, HILL - 190] };
const SCREEN = { x0: -8900, x1: -8220, y0: HILL - 640, y1: HILL - 236 };
const CARS = [-9060, -8905, -8750, -8595, -8440, -8285];
const GAS = { hoist: -7660, sign: -7240 }, DINER = [-7150, -6790], TV = [-6730, -6530], SCHOOL = [-6470, -5990], SIREN = { x: -6034, y: -548 };
const SPAN = { x0: -5722, x1: -4902, up: 330 }, TOWERS = [-5690, -4934];
const PUMPS = [-4560, -4100, -3640].map((x, i) => ({ i, x, y: landY(x) - 190 })), ARM = 138;
const RADAR = { x0: -3270, x1: -2890, axis: -3080, y: -812, R: 262 };
// a lorry at x: the middle of its tarpaulin, and its slope
const tarp = x => { const y0 = landY(x - 100), y1 = landY(x + 100), a = atan2(y1 - y0, 200); return { x: x + 104 * sin(a), y: (y0 + y1) / 2 - 104 * cos(a), a }; };
const YARD = [-4736, -2300], RUN = [-4960, -2160];       // where the convoy is seen: from the hut's mouth to the station's door

export function buildRoad(S) {
  const decks = [], D = (pts, o) => { const p = Object.assign(pts.map(([x, y]) => [x, y + S]), { cloud: true, paved: true, low: true, under: 12 }, o); decks.push(p); return p; };
  const flat = (x0, x1, y) => D([[x0, y], [x1, y]]);
  // the drive-in: car roofs, the projection room, the screen's apron, its stair, its top
  for (const x of CARS) flat(x - 40, x + 40, HILL - 78);
  const booth = flat(BOOTH.x0 - 10, BOOTH.x1 + 10, BOOTH.y);
  flat(SCREEN.x0 - 20, SCREEN.x1 + 24, SCREEN.y1 + 14); flat(SCREEN.x1 + 14, SCREEN.x1 + 96, HILL - 356); flat(SCREEN.x1 + 14, SCREEN.x1 + 96, HILL - 500);
  const top = flat(SCREEN.x0 - 14, SCREEN.x1 + 20, SCREEN.y0 - 10);
  // main street
  flat(-7790, -7560, -178); flat(-7530, -7290, -214); flat(GAS.sign - 58, GAS.sign + 58, -420);
  flat(DINER[0] - 8, DINER[1] + 8, -172); flat(-7050, -6880, -306);
  flat(TV[0] - 12, TV[1] + 12, -150); flat(TV[0] - 8, TV[1] + 8, -290);
  flat(-6300, -6160, -142); flat(SCHOOL[0] - 10, SCHOOL[1] + 10, -272); const school = flat(SCHOOL[0] - 8, SCHOOL[1] + 8, -410); const horn = flat(SIREN.x - 56, SIREN.x + 56, SIREN.y);
  // the bridge's towers
  for (const x of TOWERS) { flat(x - 34, x + 34, -470); flat(x - 52, x + 52, -612); }
  // the station
  flat(RADAR.x0, RADAR.x1, -530); flat(RADAR.x0 + 80, RADAR.x1 - 80, -676); flat(YARD[1] - 6, -2140, -168);

  const F = {
    S, decks, land: LAND.map(([x, y]) => [x, y + S]), t: 0, me: { x: 0, y: 0, f: 1, on: false }, blown: 9, trucks: [], pumps: [], thrown: 9,
    checkpoints: [[-9360, HILL + S], [-7850, landY(-7850) + S], [-5830, S], [-4840, landY(-4840) + S], [-3420, landY(-3420) + S]],
    hints: [
      { x: -9110, y: S - 520, title: 'THE DRIVE-IN', line: 'get up in the light · see who is in the picture' },
      { x: -7660, y: S - 400, title: 'MAIN STREET', line: 'the hoist goes up on the beat · the siren throws whoever is next to it' },
      { x: -5800, y: S - 330, title: 'THE LIFT BRIDGE', line: 'walk over while it is down · ride it while it is not · or go under, by the weir' },
      { x: -4720, y: S - 420, title: 'PUMP JACKS', line: 'on at the tail, as it dips · off at the head, at the top of its nod' },
      { x: -3330, y: S - 740, title: 'THE DISH', line: 'it goes round · on at the near side, off at the far' },
    ],
    secrets: [{ id: 'star', x: BOOTH.lens[0] + 30, y: S + BOOTH.lens[1] + 14, r: 0, title: 'THE STAR', line: 'you, forty feet high · nobody in the cars looked round' }],
    // the beat: the drill (four in sixteen), the hoist, the bridge
    drill: t => mod(t, 16) >= 12,
    hoist: t => { const p = mod(t, 8); return p < 2 ? 0 : p < 4 ? ss(2, 4, p) : p < 6.5 ? 1 : 1 - ss(6.5, 8, p); },
    span: t => { const p = mod(t + 6, 16); return p < 6 ? 0 : p < 9 ? ss(6, 9, p) : p < 13 ? 1 : 1 - ss(13, 16, p); },
    nod: (i, t) => 0.36 * cos(2 * PI * (t / 4 - i * 0.3)),               // (above nought: the tail is down, the head up)
    dish: (k, t) => { const a = 2 * PI * (t / 8 + k / 2); return { x: RADAR.axis - RADAR.R * cos(a), y: RADAR.y + 26 * sin(a), z: sin(a) }; },
    truck: (k, t) => { const p = mod(t + k * 8, 24) / 10; const x = RUN[0] + (RUN[1] - RUN[0]) * p; return { x, p, on: p < 1 && x > YARD[0] + 40 && x < YARD[1] - 60 }; },
    // its way down off the wire's side, for the bot and the tests
    hang({ add, calm }) {
      const mv = (half, at, o) => { const p = add(makeMover(half, at, { r: 5, ...o })); p.noDraw = true; return p; };
      F.hoistPl = mv(66, t => ({ x: GAS.hoist, y: S - 14 - 176 * F.hoist(t), a: 0 }), { n: 3 });
      F.spanPl = mv((SPAN.x1 - SPAN.x0) / 2, t => ({ x: (SPAN.x0 + SPAN.x1) / 2, y: S - 4 - SPAN.up * F.span(t), a: 0 }), { n: 7 });
      for (const P of PUMPS) F.pumps.push({ ...P, pl: mv(ARM, t => ({ x: P.x, y: S + P.y, a: -F.nod(P.i, t) }), { n: 5 }) });
      F.dishPl = [0, 1].map(k => mv(58, t => { const q = F.dish(k, t); return { x: q.x, y: S + q.y, a: 0 }; }, { n: 3 }));
      for (let k = 0; k < 3; k++) F.trucks.push(mv(104, t => { const q = F.truck(k, t), p = tarp(q.x); return q.on ? { x: p.x, y: S + p.y, a: p.a } : { x: q.x, y: 9000, a: 0 }; }, { n: 3 }));
      const moths = L => { for (const [x, y] of L) calm('moth', x, S + y); };
      moths([[-9080, HILL - 250], [-8990, HILL - 330], [-8160, HILL - 640], [-8010, HILL - 560], [-7880, HILL - 480], [-7740, HILL - 420], [-7610, HILL - 390], [-7470, HILL - 370]]);
      moths([[-7110, -440], [-6960, -430], [-6800, -430], [-6640, -440], [-6250, -520], [-5880, -800]]);
      moths([[-5560, -730], [-5430, -770], [-5290, -780], [-5150, -760], [-4790, -590], [-4700, -510]]);
      moths([[-4330, -470], [-3870, -540], [-3400, -600], [-3330, -690], [-2730, -800], [-2580, -740], [-2430, -670], [-2280, -590], [-2130, -500], [-1980, -420], [-1840, -370]]);
    },
    update(dt, t, m, fx, inp, way) {
      F.t = t; F.blown += dt; F.thrown += dt; const alive = m.state !== 'dead', x = m.pos.x, y = m.pos.y - S, on = alive && m.state === 'ground' && m.surf ? m.surf.ch : null; F.me = { x, y, f: m.vel.x < -20 || m.face < 0 ? -1 : 1, on: alive };
      // stood in the projector's light, not just gone by in it: that is the secret
      F.lit = on && y < BOOTH.y && y > BOOTH.y - 40 && x > BOOTH.lens[0] + 8 && x < BOOTH.x1 + 14 ? (F.lit || 0) + dt : 0; if (F.lit > 0.6) F.secrets[0].r = 70;
      // the siren starts: it throws you, out over the river
      const d = F.drill(t); if (d && !F.dWas && F.dWas !== undefined) { if (fx && x > -7900 && x < -5000) { fx.sfx('whistle', 0.5); fx.ring(SIREN.x, S + SIREN.y - 40, '#ffb02e', 260); }
        if (on && on.poly === horn) { m.leaveSurface(); m.leftT = 0.2; m.vel.x = 330; m.vel.y = -1060; F.blown = 0; if (fx) { fx.sfx('rebound', 700); fx.shake(6); fx.text(x, m.pos.y - 90, 'THIS IS ONLY A TEST', '#ffd27a', 17); } F.dWas = d; return; } }
      F.dWas = d;
      // a pump's head, at the top of its nod
      if (on) for (const P of F.pumps) if (on.plant === P.pl && (x - P.x) > ARM * 0.38 && F.nod(P.i, t) > 0.33 && F.thrown > 0.5) {
        m.leaveSurface(); m.leftT = 0.2; m.vel.x = 330; m.vel.y = -1010; F.thrown = 0; P.hit = t; if (fx) { fx.sfx('rebound', 500); fx.sfx('knock', 0.6); fx.burst(x, m.pos.y + 16, 12, ['#ffe27a', '#fff8c8', '#ff9a4a'], 300); } return;
      }
      // onto the bridge from the road, while it is down; and at the station's door the lorry goes in and you do not
      if (on && on === way && inp && inp.stick.x > 0.3 && x > SPAN.x0 + 6 && x < SPAN.x0 + 44 && F.span(t) < 0.01 && y > -40) { m.leaveSurface(); m.pos.x = max(m.pos.x, SPAN.x0 + 16); m.pos.y = S - 36; m.vel.x = 180; m.vel.y = 40; return; }
      if (on && on === way && inp && inp.stick.x < -0.3 && x < SPAN.x1 - 4 && x > SPAN.x1 - 40 && F.span(t) < 0.01 && y > -40) { m.leaveSurface(); m.pos.x = min(m.pos.x, SPAN.x1 - 16); m.pos.y = S - 36; m.vel.x = -180; m.vel.y = 40; return; }
      if (on && F.trucks.some((p, k) => on.plant === p && F.truck(k, t).x > YARD[1] - 130)) { m.leaveSurface(); m.leftT = 0.3; m.vel.x = 240; m.vel.y = -520; if (fx) fx.sfx('release', 500); }
    },
    seams: t => [{ x: SPAN.x1, y: S - 4, l: () => false, r: () => F.span(t()) < 0.01 }, { x: SPAN.x0, y: S - 4, l: () => F.span(t()) < 0.01, r: () => false }],
    frame(m) {
      const x = m.pos.x, y = m.pos.y - S;
      if (F.lit) return { zoom: 0.62, ax: x + 420, ay: S + HILL - 330, k: 0.8 };
      if (x < -8060) return { zoom: 0.66, ax: x + 190, ay: S + min(HILL - 250, y - 60), k: 0.65 };
      if (x < -5900) return { zoom: 0.78, ax: x + 150, ay: S + min(-170, y - 40), k: 0.6 };
      if (x < -4880) return { zoom: 0.62, ax: x + (-5312 - x) * 0.45, ay: S + min(-150, y + 60), k: 0.6 };
      if (x < -3480) return { zoom: 0.7, ax: x + 190, ay: S + min(landY(x) - 170, y - 10), k: 0.6 };
      return { zoom: 0.7, ax: x + 150, ay: S + min(landY(x) - 160, y + 60), k: 0.6 };
    },
  };
  return F;
}

/* ================================================================ drawn */
const PINK = '#ff5fa8', CYAN = '#5fe8ff', AMB = '#ffb84a', LAMP = '#ffe2a0', STEEL = '#9fb6c8', RED = '#ff3b30', GRN = '#5dffa0', BONE = '#e8f0f4';
const inV = (v, a, b) => b > v.x0 && a < v.x1;
// edges of one look are gathered and stroked together: pen() gives the path, spill() lays them down
let bag = new Map();
const pen = (c = STEEL, w = 1, a = 0.7) => { const k = c + w + '|' + a; let e = bag.get(k); if (!e) bag.set(k, e = { c, w, a, p: new Path2D() }); return e.p; };
const spill = ctx => { const b = bag; bag = new Map(); for (const e of b.values()) if (e.w < 0) { ctx.strokeStyle = e.c; ctx.lineWidth = -e.w; ctx.globalAlpha = e.a; ctx.stroke(e.p); ctx.globalAlpha = 1; } else glow(ctx, e.p, e.c, '#ffffff', e.w, e.a); };
const go = (p, pts, close) => { p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); if (close) p.closePath(); };
const ln = (p, a, b, c, d) => { p.moveTo(a, b); p.lineTo(c, d); };
const ring = (p, x, y, r) => { p.moveTo(x + r, y); p.arc(x, y, r, 0, PI * 2); };
const fill = (ctx, col, pts) => { ctx.fillStyle = col; ctx.beginPath(); go(ctx, pts, true); ctx.fill(); };
const face = (ctx, col, p, pts) => { fill(ctx, col, pts); go(p, pts, true); };
const R4 = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const lights = new Map();
const halo = (ctx, x, y, r, c, a) => {
  if (a <= 0.005) return; let im = lights.get(c); if (!im) { im = document.createElement('canvas'); im.width = im.height = 64; const g = im.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, c + 'ff'); q.addColorStop(0.25, c + '70'); q.addColorStop(1, c + '00'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); lights.set(c, im); }
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = min(1, a); ctx.drawImage(im, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
};
const say = (ctx, s, x, y, px, col, w = 800, font = 'Futura, "Trebuchet MS", sans-serif') => { ctx.font = `${w} ${px}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(s, x, y); };
// neon: letters in a tube, and their light on the wall
const neon = (ctx, s, x, y, px, col, on = 1) => { if (on > 0.3) halo(ctx, x, y, px * s.length * 0.5, col, 0.4 * on); ctx.font = `700 ${px}px Futura, "Trebuchet MS", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = 0.25 + 0.75 * on; ctx.lineWidth = px * 0.16; ctx.strokeStyle = on > 0.3 ? col : '#4a3a48'; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); ctx.fillStyle = on > 0.3 ? '#ffffff' : '#6a5a68'; ctx.fillText(s, x, y); ctx.globalAlpha = 1; };

// someone. o: { c: cloth, d: a dress, hat: 0 none 1 felt 2 a helmet 3 scarf, arm: 0 down 1 out 2 up, duck: down on the floor, hands on the head }
function person(ctx, x, y, s, f, step, o) {
  ctx.save(); ctx.translate(x, y); ctx.scale(f * s, s); const skin = '#9a6a4c', e = new Path2D(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (o.duck) {
    fill(ctx, o.c, [[-20, -2], [-24, -22], [-10, -38], [8, -36], [16, -20], [12, -2]]); go(e, [[-20, -2], [-24, -22], [-10, -38], [8, -36], [16, -20]]); ctx.fillStyle = '#241812'; ctx.beginPath(); ctx.arc(16, -20, 8.5, 0, PI * 2); ctx.fill(); ctx.strokeStyle = o.c; ctx.lineWidth = 5; ctx.beginPath(); go(ctx, [[2, -32], [10, -36], [21, -27]]); ctx.stroke();
  } else {
    ctx.translate(0, -2 * abs(sin(step))); const a = 10 * sin(step); ctx.strokeStyle = o.d ? skin : '#1c222c'; ctx.lineWidth = o.d ? 4.5 : 7; ctx.beginPath(); ln(ctx, -3, o.d ? -28 : -46, -3 - a, -2); ln(ctx, 3, o.d ? -28 : -46, 4 + a, -2); ctx.stroke();
    const b = o.d ? [[-8, -78], [8, -78], [6, -58], [19, -28], [-18, -28], [-6, -58]] : [[-10, -80], [10, -80], [9, -42], [-9, -42]]; fill(ctx, o.c, b); go(e, b, true);
    const h = o.arm === 2 ? [[8, -74], [16, -88], [14, -106]] : o.arm === 1 ? [[8, -74], [18, -62], [31, -68]] : [[7, -74], [11 - a * 0.5, -58], [9 - a, -44]]; ctx.strokeStyle = o.c; ctx.lineWidth = 5.5; ctx.beginPath(); go(ctx, h); go(ctx, [[-7, -74], [-11 + a * 0.5, -58], [-8 + a, -45]]); ctx.stroke();
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(1, -90, 8.5, 0, PI * 2); ctx.fill(); ctx.fillStyle = '#241812'; ctx.beginPath(); ctx.arc(0, -93, 8.8, PI * 0.9, PI * 2.05); ctx.fill();
    if (o.hat) { const p = o.hat === 2 ? [[-13, -91], [-10, -102], [0, -107], [10, -102], [13, -91]] : o.hat === 3 ? [[-10, -84], [-11, -96], [0, -102], [9, -95], [3, -92], [-3, -82]] : [[-14, -94], [-8, -95], [-7, -106], [7, -106], [8, -95], [15, -93]]; fill(ctx, o.hat === 2 ? '#e8ecf0' : o.hat === 3 ? '#d85a7a' : '#3a3f4a', p); go(e, p, true); }
  }
  ctx.strokeStyle = 'rgba(200,225,255,0.65)'; ctx.lineWidth = 1.1; ctx.stroke(e); ctx.restore();
}
// a saloon of that year, from the side: long, low, with fins
function saloon(ctx, x, y, f, col, lamps, roll = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(f, 1); const e = new Path2D(), b = [[-112, -22], [-116, -50], [-104, -66], [-62, -54], [92, -52], [110, -44], [112, -22]], c = [[-58, -54], [-36, -84], [24, -84], [50, -52]], w = [[-46, -56], [-30, -78], [-6, -78], [-6, -56]], w2 = [[0, -56], [0, -78], [20, -78], [38, -56]];
  fill(ctx, col, c); fill(ctx, col, b); fill(ctx, '#141c28', w); fill(ctx, '#141c28', w2); go(e, b, true); go(e, c); go(e, w, true); go(e, w2, true); ln(e, -108, -40, 106, -38); ctx.fillStyle = '#05070a'; for (const X of [-68, 66]) { ctx.beginPath(); ctx.arc(X, -16, 16, 0, PI * 2); ctx.fill(); ring(e, X, -16, 16); ring(e, X, -16, 8); }
  ctx.strokeStyle = 'rgba(205,230,255,0.72)'; ctx.lineWidth = 1.2; ctx.stroke(e); ctx.fillStyle = RED; ctx.fillRect(-116, -58, 6, 10); ctx.fillStyle = '#fff2cc'; ctx.beginPath(); ctx.arc(109, -40, 5, 0, PI * 2); ctx.fill(); ctx.restore();
  halo(ctx, x - 114 * f, y - 52, 34, RED, 0.5); if (lamps) { halo(ctx, x + 110 * f, y - 40, 70, '#ffeab0', 0.7); beam(ctx, x + 110 * f, y - 40, f, 330); }
}
const beam = (ctx, x, y, f, len, a = 0.26) => { ctx.globalCompositeOperation = 'lighter'; const g = ctx.createLinearGradient(x, 0, x + f * len, 0); g.addColorStop(0, `rgba(255,236,180,${a})`); g.addColorStop(1, 'rgba(255,236,180,0)'); ctx.fillStyle = g; ctx.beginPath(); go(ctx, [[x, y - 5], [x + f * len, y - 46], [x + f * len, y + 44], [x, y + 5]], true); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; };
// and from behind, at the drive-in, two heads in the back window
function tail(ctx, x, y, col, i, flick) {
  const e = pen('#cfe2f4', 1, 0.75), roof = [[x - 40, y - 78], [x + 40, y - 78], [x + 48, y - 50], [x - 48, y - 50]], body = [[x - 60, y - 14], [x - 62, y - 42], [x - 58, y - 64], [x - 46, y - 48], [x + 46, y - 48], [x + 58, y - 64], [x + 62, y - 42], [x + 60, y - 14]];
  ctx.fillStyle = '#05070a'; ctx.fillRect(x - 54, y - 16, 20, 16); ctx.fillRect(x + 34, y - 16, 20, 16); face(ctx, col, e, roof); fill(ctx, `rgba(150,190,220,${0.24 + 0.3 * flick})`, [[x - 33, y - 73], [x + 33, y - 73], [x + 39, y - 52], [x - 39, y - 52]]);
  ctx.fillStyle = '#0a0e16'; for (const [d, r] of i % 3 === 1 ? [[-3, 8], [9, 7.5]] : [[-15, 8], [13, 7.5]]) { ctx.beginPath(); ctx.arc(x + d, y - 61, r, 0, PI * 2); ctx.fill(); ctx.fillRect(x + d - 10, y - 54, 20, 6); }
  face(ctx, col, e, body); go(e, [[x - 60, y - 24], [x + 60, y - 24]]); ctx.fillStyle = '#c8d4dc'; ctx.fillRect(x - 13, y - 38, 26, 10); for (const s of [-1, 1]) { ctx.fillStyle = '#ff4a38'; ctx.beginPath(); ctx.arc(x + s * 52, y - 38, 6, 0, PI * 2); ctx.fill(); halo(ctx, x + s * 52, y - 38, 30, RED, 0.45); }
  // the speaker on its post
  ln(e, x + 76, y, x + 76, y - 58); face(ctx, '#2a3340', e, R4(x + 69, y - 72, 14, 16));
}

export function drawRoadBack(R, v0, F) {
  const { ctx } = R, t = R.t; if (v0.x0 > ROAD1 + 60) return;
  ctx.save(); ctx.translate(0, F.S); const v = { ...v0, y0: v0.y0 - F.S, y1: v0.y1 - F.S };
  behind(ctx, R, v, t);
  // ---- the land, and what it is made of
  if (v.y1 > -420) {
    const a = max(v.x0 - 20, LAND[0][0]), b = min(v.x1 + 20, ROAD1), p = [[a, landY(a)], ...LAND.filter(q => q[0] > a && q[0] < b), [b, landY(b)]], bot = min(v.y1, 1200) + 10;
    if (b > a) { fill(ctx, '#06080b', [...p, [b, bot], [a, bot]]); strataUnder(R, Object.assign(p, { body: 'rock' }), v); }
  }
  if (inV(v, -10700, -7900)) driveIn(ctx, R, v, F, t);
  if (inV(v, -8000, -5900)) street(ctx, R, v, F, t);
  if (inV(v, -6000, -4700)) crossing(ctx, v, F, t);
  if (inV(v, -5000, -3300)) field(ctx, v, F, t);
  if (inV(v, -3700, -2000)) radar(ctx, R, v, F, t);
  spill(ctx); ctx.restore();
}

// far off, and slower than you: the plain, a farm or two with a light on, the elevator with her on it, the last train out; then the poles by the road
function behind(ctx, R, v, t) {
  const cx = (v.x0 + v.x1) / 2, far = (x, k) => x + (cx - x) * k, p = pen('#8fa8d0', -1.1, 0.3), hz = -34 + (v.y0 + v.y1) * 0.06;
  ctx.fillStyle = '#0a111e'; ctx.beginPath(); ctx.moveTo(v.x0, 400); for (let i = 0; i <= 14; i++) { const x = v.x0 + (v.x1 - v.x0) * i / 14, u = x - cx * 0.6, y = hz - 70 - 26 * sin(u * 0.0016) - 12 * sin(u * 0.0043 + 1); ctx.lineTo(x, y); i ? p.lineTo(x, y) : p.moveTo(x, y); } ctx.lineTo(v.x1, 400); ctx.fill();
  for (let i = 0; i < 26; i++) { const x = far(-9900 + i * 420 + 380 * hash(i), 0.6), y = hz - 74 + 34 * hash(i + 5); if (!inV(v, x - 80, x + 80)) continue; const w = 26 + 22 * hash(i + 2); fill(ctx, '#0d1524', [[x - w, y + 14], [x - w, y - 12], [x, y - 32], [x + w, y - 12], [x + w, y + 14]]); go(p, [[x - w, y - 12], [x, y - 32], [x + w, y - 12]]); if (i % 3) { fill(ctx, '#0d1524', R4(x + w + 8, y - 54, 16, 68)); go(p, [[x + w + 8, y], [x + w + 8, y - 54], [x + w + 24, y - 54], [x + w + 24, y]]); } ctx.fillStyle = 'rgba(255,206,120,0.85)'; ctx.fillRect(x - 5, y - 8, 7, 8); halo(ctx, x - 2, y - 4, 22, AMB, 0.5); }
  { const x = far(-7300, 0.35), y = hz - 50; if (inV(v, x - 120, x + 120)) { fill(ctx, '#0e1626', [[x - 70, y + 60], [x - 70, y - 330], [x - 34, y - 330], [x - 34, y - 386], [x + 34, y - 386], [x + 34, y - 330], [x + 70, y - 330], [x + 70, y + 60]]); go(p, [[x - 70, y], [x - 70, y - 330], [x - 34, y - 330], [x - 34, y - 386], [x + 34, y - 386], [x + 34, y - 330], [x + 70, y - 330], [x + 70, y]]); fill(ctx, '#16382c', R4(x - 56, y - 306, 112, 120)); say(ctx, 'GREEN LADY', x, y - 294, 14, 'rgba(255,233,160,0.75)', 700); say(ctx, 'SEED CO.', x, y - 197, 14, 'rgba(255,233,160,0.75)', 700); drawFigure(ctx, { x: x - 2, y: y - 208, s: 0.62, f: 1, dye: null, pose: 'stand', phase: 0, look: 0.8, alpha: 0.6 }, R.z); for (const i of [0, 1, 3, 6]) { ctx.fillStyle = '#ffe9b0'; ctx.fillRect(x - 54 + i * 17, y - 312, 3, 3); } } }
  { const X = far(-9500 + mod(t * 150, 9000), 0.45), y = hz - 58; for (let i = 0; i < 16; i++) { const x = X - i * 46; if (!inV(v, x - 30, x + 30)) continue; ctx.fillStyle = '#131c2e'; ctx.fillRect(x - 21, y - (i ? 19 : 24), 42, i ? 19 : 24); ctx.fillStyle = i ? 'rgba(255,214,140,0.7)' : '#fff6da'; if (i) for (let k = 0; k < 4; k++) ctx.fillRect(x - 17 + k * 9, y - 14, 5, 5); else halo(ctx, x + 22, y - 14, 46, '#ffeab0', 0.9); } }
  spill(ctx); const q = pen('#93a8c4', -2.2, 0.42), w = pen('#93a8c4', -1, 0.36), Y = x => landY(x) - 250;
  for (let x = floor(v.x0 / 380) * 380; x < v.x1; x += 380) { const x2 = x + 380, no = a => a > -5760 && a < -4900 || a > -3440 && a < -2740 || a > -8960 && a < -8100 || a > -2300; if (no(x)) continue; ln(q, x, landY(x), x, Y(x) - 14); ln(q, x - 26, Y(x), x + 26, Y(x)); if (no(x2)) continue; for (const d of [-22, 22]) { w.moveTo(x + d, Y(x)); w.quadraticCurveTo((x + x2) / 2 + d, (Y(x) + Y(x2)) / 2 + 38, x2 + d, Y(x2)); } }
}
function driveIn(ctx, R, v, F, t) {
  const flick = 0.5 + 0.5 * sin(t * 9) * sin(t * 5.3), lamp = pen(STEEL, 1.2, 0.6);
  // ---- the highway sign, where you come in
  if (inV(v, -9640, -9380)) { const x = -9450, y = landY(x); for (const d of [-50, 50]) ln(lamp, x + d, y, x + d, y - 150); face(ctx, '#123a2c', pen('#a8ffd0', 1, 0.8), R4(x - 76, y - 156, 152, 74)); say(ctx, 'HOPE', x, y - 128, 30, '#eafff4'); say(ctx, 'POP. 388', x, y - 98, 14, '#bfe8d4'); }
  // ---- the screen: on its trestle, and the picture on it
  const { x0, x1, y0, y1 } = SCREEN, w = x1 - x0, h = y1 - y0, mx = (x0 + x1) / 2;
  if (inV(v, x0 - 400, x1 + 200)) {
    const k = pen('#8fa6ba', -1.8, 0.4); for (let i = 0; i <= 7; i++) { const x = x0 + w * i / 7; ln(k, x, y1 + 10, x, HILL); if (i < 7) { ln(k, x, y1 + 30, x + w / 7, HILL); ln(k, x + w / 7, y1 + 30, x, HILL); } }
    fill(ctx, '#0c121c', R4(x0 - 14, y0 - 10, w + 28, h + 24)); film(ctx, R, F, x0, y0, w, h, t); go(pen('#bcd6ec', 1.2, 0.8), R4(x0 - 14, y0 - 10, w + 28, h + 24), true);
    halo(ctx, mx, (y0 + y1) / 2, 640, '#9fc4e8', 0.2 + 0.07 * flick);
    const s0 = x1 + 14, s1 = x1 + 96; for (const x of [s0 + 4, s1 - 4]) ln(k, x, HILL, x, y0 - 10); for (const [a, b] of [[y1 + 14, HILL - 356], [HILL - 356, HILL - 500], [HILL - 500, y0 - 10]]) { ln(k, s0 + 8, a, s1 - 8, b); ln(k, s0 + 18, a, s1 - 1, b + 6); }
    face(ctx, '#2a1420', pen(PINK, 1.2, 0.9), R4(mx - 190, y1 + 22, 380, 52)); say(ctx, 'STARLITE · TWO FEATURES', mx, y1 + 49, 26, '#ffe2f0');
  }
  // ---- the projection room, and its beam, with the moths' dust in it
  if (inV(v, BOOTH.x0 - 60, x0 + 60)) {
    const [lx, ly] = BOOTH.lens, B = R4(BOOTH.x0, BOOTH.y, BOOTH.x1 - BOOTH.x0, HILL - BOOTH.y); face(ctx, '#1a2230', pen(), B); const q = pen(AMB, 1, 0.8); ctx.fillStyle = 'rgba(255,200,110,0.75)'; ctx.fillRect(BOOTH.x0 + 18, HILL - 104, 92, 46); go(q, R4(BOOTH.x0 + 18, HILL - 104, 92, 46), true); halo(ctx, BOOTH.x0 + 64, HILL - 82, 120, AMB, 0.4); person(ctx, BOOTH.x0 + 46, HILL - 42, 0.6, 1, 0, { c: '#d8dee4', hat: 1 }); say(ctx, 'HOT CORN', BOOTH.x0 + 72, HILL - 126, 17, '#ffd890');
    for (let i = 0; i < 3; i++) person(ctx, BOOTH.x0 + 124 + i * 30, HILL, i === 1 ? 0.62 : 0.92, -1, 0, { c: ['#5a7a9a', '#c85a6a', '#6a8a5a'][i], d: i === 1 });
    face(ctx, '#232c3c', pen(), R4(lx - 84, ly - 34, 82, 74)); fill(ctx, '#eaf6ff', R4(lx - 6, ly - 8, 10, 16)); for (const s of [0, 1]) { const X = lx - 60 + s * 34, r = pen(STEEL, 1, 0.6); ring(r, X, ly - 48, 15); for (let k = 0; k < 3; k++) { const a = t * 2 + k * PI / 1.5; ln(r, X, ly - 48, X + cos(a) * 14, ly - 48 + sin(a) * 14); } }
    halo(ctx, lx + 4, ly, 90, '#d8ecff', 0.8); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createLinearGradient(lx, 0, x0 + 90, 0); g.addColorStop(0, `rgba(200,226,255,${0.42 + 0.1 * flick})`); g.addColorStop(0.75, 'rgba(180,212,250,0.1)'); g.addColorStop(1, 'rgba(180,212,250,0)'); ctx.fillStyle = g; ctx.beginPath(); go(ctx, [[lx, ly - 5], [x0 + 90, y0 + 20], [x0 + 90, y1 - 10], [lx, ly + 5]], true); ctx.fill(); ctx.fillStyle = 'rgba(230,242,255,0.5)';
    for (let i = 0; i < 26; i++) { const u = mod(hash(i) + t * 0.012 * (1 + hash(i + 9)), 1), X = lx + (x0 - lx) * u, c = 2 * hash(i + 4) - 1; ctx.fillRect(X, ly + (((y0 + y1) / 2 - ly) + c * h / 2) * u * 0.9, 2, 2); } ctx.globalCompositeOperation = 'source-over';
  }
  spill(ctx); CARS.forEach((x, i) => { if (inV(v, x - 90, x + 90)) tail(ctx, x, HILL, ['#26455a', '#6a2a34', '#3a4a2e', '#5a4a24', '#33305a', '#5c5c64'][i], i, flick); });
  if (inV(v, -8190, -7960)) { const x = -8130; face(ctx, '#20283a', pen(PINK, 1, 0.8), R4(x - 30, HILL - 96, 60, 96)); ctx.fillStyle = 'rgba(255,214,140,0.8)'; ctx.fillRect(x - 20, HILL - 82, 40, 34); person(ctx, x, HILL - 46, 0.55, 1, 0, { c: '#c85a6a', d: 1 }); say(ctx, '50¢ A CAR', x, HILL - 110, 14, '#ffd8ea'); }
}
// the picture: sixteen beats of it, then again. A leader that counts down, the title, and the insect
function film(ctx, R, F, x, y, w, h, t) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); const p = mod(t, 24), gr = ctx.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#7f97ad'); gr.addColorStop(1, '#c8d8e4'); ctx.fillStyle = gr; ctx.fillRect(x, y, w, h); const cx = x + w / 2, cy = y + h / 2, b = y + h, ink = '#121a26';
  if (p < 5) {
    ctx.fillStyle = '#a9bccb'; ctx.fillRect(x, y, w, h); ctx.fillStyle = 'rgba(40,56,74,0.45)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, 500, -PI / 2, -PI / 2 + 2 * PI * (p % 1)); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.beginPath(); ln(ctx, x, cy, x + w, cy); ln(ctx, cx, y, cx, b); ring(ctx, cx, cy, 130); ring(ctx, cx, cy, 148); ctx.stroke(); say(ctx, String(5 - floor(p)), cx, cy + 8, 200, ink);
  } else if (p < 9) { ctx.fillStyle = '#0e1520'; ctx.fillRect(x, y, w, h); const k = 1 + 0.03 * (p - 5); ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k); say(ctx, 'IT CAME FROM', 0, -70, 54, '#dce8f0'); say(ctx, 'THE WHEAT', 0, 22, 100, '#ffffff'); say(ctx, 'IN HORROR-SCOPE', 0, 112, 24, '#a8bccc'); ctx.restore();
  } else {
    // a city; searchlights; and over it, her
    const q = p - 9, lookd = sin(t * 0.9); ctx.fillStyle = '#54687c'; for (let i = 0; i < 13; i++) { const bw = 40 + 34 * hash(i), bh = 90 + 130 * hash(i + 20); ctx.fillRect(x + i * 56 - 8, b - bh, bw, bh); }
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; for (const [X, s] of [[x + 90, 1], [x + w - 70, -1]]) { const a = -PI / 2 + s * (0.42 + 0.25 * sin(t * 0.8 + s)); ctx.beginPath(); ctx.moveTo(X, b); ctx.lineTo(X + cos(a - 0.07) * 700, b + sin(a - 0.07) * 700); ctx.lineTo(X + cos(a + 0.07) * 700, b + sin(a + 0.07) * 700); ctx.fill(); }
    const X = cx - 150 + 26 * q, stamp = 6 * abs(sin(t * PI / 2)); drawFigure(ctx, { x: X, y: b + 14 - stamp, s: 3.5, f: lookd > -0.75 ? 1 : -1, dye: '#3a4a5c', pose: 'stand', phase: 0, look: lookd, alpha: 1 }, R.z);
    ctx.fillStyle = ink; for (let i = 0; i < 15; i++) { const bw = 34 + 30 * hash(i + 50), bh = 34 + 66 * hash(i + 70); ctx.fillRect(x + i * 48 - 10, b - bh, bw, bh); } ctx.fillStyle = 'rgba(255,255,255,0.75)'; for (let i = 0; i < 44; i++) if (hash(i + 3) > 0.35) ctx.fillRect(x + 6 + hash(i) * (w - 12), b - 8 - 50 * hash(i + 9), 4, 5);
    for (let i = 0; i < 3; i++) { const u = mod(t * 0.23 + i / 3, 1), X2 = x + w * (1.1 - 1.2 * u), Y2 = y + 70 + 40 * i + 20 * sin(t + i); fill(ctx, ink, [[X2 - 20, Y2], [X2 + 12, Y2 - 3], [X2 + 20, Y2 - 12], [X2 + 18, Y2 + 3], [X2 - 4, Y2 + 5]]); if (mod(t * 3 + i, 1) < 0.4) { ctx.fillStyle = '#ffffff'; ctx.fillRect(X2 - 40, Y2 + 1, 16, 2); } }
    if (q > 7 && q < 11) { fill(ctx, 'rgba(8,12,20,0.75)', R4(cx - 210, b - 52, 420, 36)); say(ctx, '"IT IS LOOKING FOR SOMEONE."', cx, b - 33, 22, '#ffffff', 700); }
    if (q > 14) { ctx.fillStyle = `rgba(10,14,20,${ss(14, 15, q)})`; ctx.fillRect(x, y, w, h); }
  }
  // whoever stands in the light is in the picture
  const m = F.me, [lx, ly] = BOOTH.lens, d = m.x - lx, mid = (y + b) / 2, c = d > 0 ? (m.y - ly) / d : 9, lim = (h / 2 + 90) / (x - lx); F.star = false;
  if (m.on && d > 8 && d < x - lx && abs(c - (mid - ly) / (x - lx) * min(1, d / 200)) < lim + 24 / d) { F.star = true; const s = max(1.6, min(3.3, 400 / (d + 30))); drawFigure(ctx, { x: x + w * 0.44 + d * 0.4, y: b + 30 + (m.y - ly) * 0.8, s, f: m.f, dye: '#060a12', pose: 'stand', phase: 0, look: sin(t * 1.4), alpha: 0.88 }, R.z); }
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; for (let i = 0; i < 2; i++) { const s = floor(t * 12) * 7 + i; if (hash(s) > 0.55) ctx.fillRect(x + w * hash(s + 1), y, 1.4, h); } ctx.fillStyle = `rgba(0,0,0,${0.07 * hash(floor(t * 14))})`; ctx.fillRect(x, y, w, h);
  ctx.restore();
}

// a wall of brick with a lit cornice
function brick(ctx, x0, x1, top, col, edge = STEEL) { fill(ctx, col, R4(x0, top, x1 - x0, -top)); const p = pen('#b8c8d8', -1, 0.1); for (let y = top + 24; y < -4; y += 13) ln(p, x0 + 2, y, x1 - 2, y); go(pen(edge, 1, 0.65), [[x0, 0], [x0, top], [x1, top], [x1, 0]]); }
const pane = (ctx, x, y, w, h, c, a, g = 0.3) => { ctx.globalAlpha = a; ctx.fillStyle = c; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1; if (g) halo(ctx, x + w / 2, y + h / 2, max(w, h), c, g); go(pen('#dce8f4', 1, 0.55), R4(x, y, w, h), true); };
function street(ctx, R, v, F, t) {
  const drill = F.drill(t), on = drill ? 0.12 : 1, P = 0.88 + 0.12 * sin(t * 23) * sin(t * 7);
  // ---- behind: houses, porch lights, the water tower that has the name on it still
  for (const [x, w, h] of [[-7900, 130, 120], [-7480, 150, 150], [-6860, 140, 250], [-6560, 130, 390], [-6020, 150, 180], [-5860, 130, 130]]) if (inV(v, x, x + w)) { fill(ctx, '#101623', [[x, 0], [x, -h * 0.7], [x + w / 2, -h], [x + w, -h * 0.7], [x + w, 0]]); go(pen('#9fb6d8', -1.1, 0.28), [[x, 0], [x, -h * 0.7], [x + w / 2, -h], [x + w, -h * 0.7], [x + w, 0]]); if (!drill) { ctx.fillStyle = 'rgba(255,206,120,0.6)'; ctx.fillRect(x + w * 0.6, -h * 0.6, 16, 20); } }
  if (inV(v, -7350, -7050)) { const x = -7200, k = pen('#9fb6d8', -1.4, 0.34); for (const s of [-1, 1]) { ln(k, x + s * 40, -460, x + s * 62, 0); ln(k, x + s * 50, -230, x - s * 45, -460); } fill(ctx, '#141c2a', [[x - 58, -470], [x - 58, -570], [x, -612], [x + 58, -570], [x + 58, -470], [x, -440]]); go(k, [[x - 58, -470], [x - 58, -570], [x, -612], [x + 58, -570], [x + 58, -470], [x, -440]], true); say(ctx, 'HOPE', x, -520, 30, 'rgba(210,226,245,0.55)'); if (mod(t, 2) < 1) halo(ctx, x, -616, 30, RED, 0.8); }
  // ---- the garage: its hoist, going up and down with nothing on it; pumps; the sign that turns
  if (inV(v, -7860, -7150)) {
    const e = pen(CYAN, 1, 0.75); brick(ctx, -7782, -7568, -178, '#1e2a34', CYAN); fill(ctx, '#0a0f16', R4(-7736, -152, 152, 152)); halo(ctx, -7660, -110, 150, '#ffe0a0', 0.34); go(e, R4(-7736, -152, 152, 152), true); { const y = -14 - 176 * F.hoist(t); fill(ctx, '#7f94a4', R4(GAS.hoist - 9, y, 18, -y)); go(pen(BONE, 1, 0.8), R4(GAS.hoist - 9, y, 18, -y), true); }
    person(ctx, -7752, 0, 1, 1, 0, { c: '#3a6a9a', hat: 1, arm: 1, duck: drill }); { const tyre = pen(STEEL, 1, 0.6); for (let k = 0; k < 4; k++) face(ctx, '#0a0d12', tyre, R4(-7566, -17 - k * 17, 34, 15)); } neon(ctx, "MEL'S", -7675, -165, 17, PINK, on);
    face(ctx, '#e8eef2', pen(CYAN, 1.2, 0.9), [[-7530, -214], [-7290, -214], [-7296, -194], [-7524, -194]]); fill(ctx, '#d83a3a', R4(-7526, -204, 232, 7)); for (const x of [-7510, -7310]) ln(pen(BONE, 1.6, 0.75), x, 0, x, -196); if (!drill) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(200,240,255,0.1)'; ctx.beginPath(); go(ctx, [[-7520, -194], [-7300, -194], [-7250, 0], [-7570, 0]], true); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
    for (const x of [-7460, -7356]) { face(ctx, '#c83a3a', pen('#ffd8d0', 1, 0.8), [[x - 17, 0], [x - 17, -84], [x - 11, -92], [x + 11, -92], [x + 17, -84], [x + 17, 0]]); fill(ctx, '#f4f8fa', R4(x - 11, -80, 22, 20)); ctx.fillStyle = '#fff8e0'; ctx.beginPath(); ctx.arc(x, -104, 12, 0, PI * 2); ctx.fill(); if (!drill) halo(ctx, x, -104, 48, '#fff0c0', 0.6); }
    const x = GAS.sign, c = cos(t * PI / 4), W = 70 * max(0.12, abs(c)); ln(pen(STEEL, 2, 0.7), x, 0, x, -420); ctx.fillStyle = '#c8342c'; ctx.beginPath(); ctx.ellipse(x, -352, W, 58, 0, 0, PI * 2); ctx.fill(); const q = pen('#ffd8a0', 1.4, 0.95); q.moveTo(x + W, -352); q.ellipse(x, -352, W, 58, 0, 0, PI * 2); ctx.save(); ctx.translate(x, -352); ctx.scale(max(0.12, abs(c)), 1); say(ctx, 'GAS', 0, -10, 42, '#fff8e8'); say(ctx, '30.9', 0, 27, 24, '#ffe2a0'); ctx.restore(); if (!drill) halo(ctx, x, -352, 150, '#ff7a4a', 0.4);
  }
  // ---- the diner: a railway car that stayed
  if (inV(v, DINER[0] - 60, DINER[1] + 60)) {
    const [a, b] = DINER, e = pen(BONE, 1.1, 0.85), g = ctx.createLinearGradient(0, -172, 0, 0); g.addColorStop(0, '#93a6b4'); g.addColorStop(0.18, '#46586a'); g.addColorStop(0.62, '#2a3644'); g.addColorStop(1, '#6a7c8c'); const B = [[a, 0], [a, -146], [a + 16, -170], [b - 16, -170], [b, -146], [b, 0]]; ctx.fillStyle = g; ctx.beginPath(); go(ctx, B, true); ctx.fill(); go(e, B, true); const st = pen('#ffffff', -1, 0.25); for (let y = -50; y < -6; y += 8) ln(st, a + 2, y, b - 2, y);
    for (let k = 0; k < 5; k++) { const x = a + 20 + k * 66 + (k > 2 ? 0 : 0); pane(ctx, x, -138, 56, 68, '#ffd89a', drill ? 0.12 : 0.9, drill ? 0 : 0.35); if (!drill) { person(ctx, x + 20, -46, 0.62, k & 1 ? -1 : 1, 0, { c: ['#5a7a9a', '#c85a6a', '#6a8a5a', '#8a6a9a', '#d8dee4'][k], d: k === 1, hat: k === 2 ? 1 : 0, arm: k === 4 ? 1 : 0 }); ctx.fillStyle = '#7a3a34'; ctx.fillRect(x + 1, -82, 54, 11); } else { ctx.fillStyle = 'rgba(180,210,240,0.5)'; ctx.beginPath(); ctx.arc(x + 20, -76, 7, PI, 0); ctx.fill(); } }
    ctx.fillStyle = '#ff5fa8'; ctx.globalAlpha = 0.25 + 0.75 * on; ctx.fillRect(a + 6, -64, b - a - 12, 4); ctx.fillStyle = '#5fe8ff'; ctx.fillRect(a + 6, -152, b - a - 12, 4); ctx.globalAlpha = 1; if (!drill) halo(ctx, (a + b) / 2, -60, 260, PINK, 0.2);
    const k = pen(STEEL, 1.2, 0.6); for (const x of [-7040, -6890]) ln(k, x, -172, x, -300); face(ctx, '#1c1424', pen(PINK, 1.3, 0.4 + 0.5 * on), R4(-7050, -306, 170, 84)); neon(ctx, 'DINER', -6965, -274, 44, PINK, on * P); neon(ctx, 'NEVER CLOSED', -6965, -237, 15, CYAN, on);
    // the arrow round it, running
    for (let i = 0; i < 9; i++) { const q = drill ? 0.1 : mod(floor(t * 6) - i, 9) < 3 ? 1 : 0.3; ctx.globalAlpha = q; ctx.fillStyle = '#ffe2a0'; ctx.beginPath(); ctx.arc(-7072 + (i < 6 ? 0 : (i - 5) * 14), -300 + min(i, 5) * 24, 4, 0, PI * 2); ctx.fill(); } ctx.globalAlpha = 1;
  }
  // ---- the television shop: nine of them, one man on all of them
  if (inV(v, TV[0] - 40, TV[1] + 40)) {
    const [a, b] = TV; brick(ctx, a, b, -290, '#2a1e2c', '#d8a8d8'); for (let k = 0; k < 2; k++) pane(ctx, a + 26 + k * 96, -262, 50, 72, '#ffd08a', k ? (drill ? 0.1 : 0.7) : 0.08, k && !drill ? 0.3 : 0); fill(ctx, '#0a0e16', R4(a + 10, -132, 150, 114)); go(pen(BONE, 1, 0.7), R4(a + 10, -132, 150, 114), true);
    for (let i = 0; i < 9; i++) { const x = a + 18 + (i % 3) * 47, y = -126 + floor(i / 3) * 36, tw = 41, th = 30; ctx.fillStyle = drill ? '#c8d0d4' : `rgb(${118 + 14 * sin(t * 17 + i)},158,190)`; ctx.fillRect(x, y, tw, th); if (drill) { ctx.fillStyle = '#1a2230'; ctx.beginPath(); ctx.arc(x + 20, y + 15, 11, 0, PI * 2); ctx.fill(); fill(ctx, '#e8d85a', [[x + 20, y + 24], [x + 11, y + 9], [x + 29, y + 9]]); } else { ctx.fillStyle = '#16202e'; ctx.fillRect(x + 8, y + 18, 26, 12); ctx.beginPath(); ctx.arc(x + 21 + sin(t * 0.8), y + 12, 6.5, 0, PI * 2); ctx.fill(); ctx.fillStyle = '#f0f6fa'; ctx.fillRect(x + 19, y + 19, 4, 8); ctx.fillStyle = '#2c3a4c'; ctx.fillRect(x, y + 27, tw, 3); } go(pen('#c8a078', 1, 0.7), R4(x - 2, y - 2, tw + 4, th + 4), true); }
    halo(ctx, a + 85, -74, 190, '#8fc0f0', 0.42); fill(ctx, '#3a2a40', [[a - 12, -150], [b + 12, -150], [b + 18, -136], [a - 18, -136]]); say(ctx, 'TELEVISION', (a + b) / 2, -172, 21, '#ffe2f4'); face(ctx, '#160e18', pen(BONE, 1, 0.6), R4(b - 30, -112, 26, 112));
    [[a + 40, 1, '#4a5a78', 1], [a + 78, 0.6, '#c8a04a', 0], [a + 112, 1, '#a84a5a', 3], [a + 146, 0.96, '#5a6a4a', 1]].forEach(([x, s, c, hat], i) => person(ctx, x, 0, s, i & 1 ? -1 : 1, 0, { c, hat, d: hat === 3, duck: drill }));
  }
  // ---- the school, at night lessons: every sixteenth beat, under the desks
  if (inV(v, SCHOOL[0] - 60, SCHOOL[1] + 60)) {
    const [a, b] = SCHOOL; brick(ctx, a, b, -410, '#3a2424', '#ffb8a0'); fill(ctx, '#5a4a40', R4(a - 6, -272, b - a + 12, 10)); say(ctx, 'HOPE CONSOLIDATED SCHOOL', (a + b) / 2, -390, 21, '#ffe2d0');
    for (const y of [-366, -240]) for (let k = 0; k < 3; k++) { const x = a + 18 + k * 154, W = 136, H = 86; pane(ctx, x, y, W, H, '#f4e8b0', 0.86, 0.3); ctx.save(); ctx.beginPath(); ctx.rect(x, y, W, H); ctx.clip(); if (k === 1) { ctx.fillStyle = '#244a3a'; ctx.fillRect(x + 38, y + 8, 62, 30); ctx.fillStyle = '#e8f4ec'; ctx.font = '700 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('DUCK', x + 69, y + 20); ctx.fillText('& COVER', x + 69, y + 32); }
        for (let i = 0; i < 3; i++) { const X = x + 24 + i * 42; if (!drill) { ctx.fillStyle = ['#a84a4a', '#3a5a8a', '#4a7a4a'][(i + k) % 3]; ctx.fillRect(X - 10, y + 48, 20, 22); ctx.fillStyle = '#8a5a3c'; ctx.beginPath(); ctx.arc(X, y + 40, 8, 0, PI * 2); ctx.fill(); ctx.fillStyle = '#2a1a12'; ctx.beginPath(); ctx.arc(X, y + 38, 8.5, PI, 0); ctx.fill(); } else { ctx.fillStyle = ['#a84a4a', '#3a5a8a', '#4a7a4a'][(i + k) % 3]; ctx.beginPath(); ctx.ellipse(X, y + 81, 13, 9, 0, 0, PI * 2); ctx.fill(); } ctx.fillStyle = '#6a4a2c'; ctx.fillRect(X - 17, y + 62, 34, 5); ctx.fillRect(X - 16, y + 66, 3, 20); ctx.fillRect(X + 13, y + 66, 3, 20); } ctx.restore(); }
    face(ctx, '#241412', pen('#ffd8c0', 1, 0.8), R4(-6262, -124, 64, 124)); face(ctx, '#e0d0b0', pen(BONE, 1, 0.8), [[-6300, -142], [-6160, -142], [-6168, -128], [-6292, -128]]); for (const x of [-6290, -6172]) ln(pen(BONE, 2, 0.75), x, 0, x, -128); face(ctx, '#e8c81c', pen('#fff0a0', 1, 0.8), R4(-6150, -112, 46, 46)); say(ctx, '▲', -6127, -92, 22, '#14120a'); say(ctx, 'SHELTER', -6127, -72, 9, '#14120a');
    // the siren, on its mast: a horn each way
    const { x, y } = SIREN, k = pen(STEEL, 1.3, 0.75); for (const s of [-1, 1]) { ln(k, x + s * 30, -410, x + s * 14, y); ln(k, x + s * 26, -455, x - s * 18, y + 46); } ln(k, x, y, x, y - 34); const ho = [[-52, -62], [-14, -46], [14, -46], [52, -62], [52, -18], [14, -32], [-14, -32], [-52, -18]].map(([X, Y]) => [x + X, y + Y]); face(ctx, '#a8781c', pen(drill ? '#fff0b0' : AMB, 1.4, 0.95), ho); const soon = mod(t, 16) > 10.5 && !drill;
    ctx.fillStyle = drill || (soon && sin(t * 16) > 0) ? '#ff5a48' : '#4a1814'; ctx.beginPath(); ctx.arc(x, y - 58, 9, 0, PI * 2); ctx.fill(); if (drill) { halo(ctx, x, y - 50, 200, RED, 0.5 + 0.3 * sin(t * 12)); ctx.strokeStyle = 'rgba(255,190,90,0.55)'; ctx.lineWidth = 3; ctx.beginPath(); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const r = 70 + 60 * mod(t * 2 + i / 4 * 4, 4); ctx.moveTo(x + s * r * cos(-0.5), y - 40 + r * sin(-0.5)); ctx.arc(x, y - 40, r, s > 0 ? -0.5 : PI + 0.5, s > 0 ? 0.5 : PI - 0.5, s < 0); } ctx.stroke(); }
  }
  // ---- cars at the kerb; one that goes by; those out for the evening; lamps
  for (const x of [-7820, -7210, -6500, -5950]) if (inV(v, x - 160, x + 160)) { const p = pen(STEEL, 1.4, 0.7); p.moveTo(x, 0); p.lineTo(x, -170); p.quadraticCurveTo(x, -196, x + 34, -194); if (!drill) { halo(ctx, x + 40, -188, 120, '#cfe8ff', 0.5); ctx.fillStyle = '#f0f8ff'; ctx.beginPath(); ctx.ellipse(x + 40, -190, 13, 5, 0, 0, PI * 2); ctx.fill(); } }
  spill(ctx); { const x = -7900 + mod(t * 210, 3400); if (x < -5900 && inV(v, x - 400, x + 400) && !drill) saloon(ctx, x, landY(x), 1, '#5a2a3c', true); }
  if (inV(v, -7180, -6760)) { saloon(ctx, -7010, 0, 1, '#2a6a7a', false); person(ctx, -6850, 0, 1, -1, 0, { c: '#a83a4a', d: 1, hat: 3, duck: drill }); person(ctx, -6826, 0, 1, -1, 0, { c: '#3a4a6a', hat: 1, duck: drill }); }
  if (inV(v, -5980, -5800)) { person(ctx, -5914, 0, 1, -1, 0, { c: '#5a6a4a', hat: 2, arm: 2, duck: false }); }
}

function crossing(ctx, v, F, t) {
  const u = F.span(t), up = SPAN.up * u, e = pen(STEEL, 1.5, 0.8), k = pen('#8fb0c8', -1.6, 0.45);
  // ---- the river, coming from a long way back, with the town's light and the red lamps in it
  const g = ctx.createLinearGradient(0, 60, 0, 230); g.addColorStop(0, '#0e1a2c'); g.addColorStop(1, '#1c3450'); fill(ctx, '#0c1422', [[-5712, -30], [-5400, -52], [-5240, -52], [-4916, -30], [-4916, 100], [-5712, 100]]); ctx.fillStyle = g; ctx.beginPath(); go(ctx, [[-5360, -40], [-5280, -40], [-5060, 160], [-5170, 220], [-5470, 220], [-5560, 158]], true); ctx.fill();
  ctx.fillStyle = 'rgba(190,220,255,0.3)'; for (let i = 0; i < 40; i++) { const d = hash(i), y = -34 + 240 * d * d, W = 40 + 200 * d * d, X = -5316 + (2 * hash(i + 7) - 1) * W * 0.9 + 6 * sin(t * 1.3 + i); ctx.fillRect(X, y, 8 + 34 * d, 1.6); }
  for (const [X, c] of [[-5405, RED], [-5230, AMB], [-5330, '#cfe8ff']]) for (let i = 0; i < 7; i++) { ctx.globalAlpha = 0.5 - i * 0.05; ctx.fillStyle = c; ctx.fillRect(X - 9 - i * 2 + 4 * sin(t * 2 + i), 60 + i * 20, 18 + i * 4, 2.4); } ctx.globalAlpha = 1;
  // a tow with its lamps, coming down to the bridge while the bridge is up
  { const p = mod(t + 6, 16), q = ss(3, 15, p); if (q > 0 && q < 1) { const s = 0.16 + 0.5 * q, X = -5318 + 10 * q, Y = -30 + 170 * q * q; ctx.save(); ctx.translate(X, Y); ctx.scale(s, s); ctx.globalAlpha = min(1, q * 8, (1 - q) * 8); const b = new Path2D(); fill(ctx, '#151d2a', [[-80, 0], [-96, -40], [96, -40], [80, 0]]); fill(ctx, '#e0e8ee', R4(-46, -98, 92, 58)); fill(ctx, '#ffd890', R4(-38, -90, 76, 24)); fill(ctx, '#c83a34', R4(-14, -146, 28, 48)); go(b, [[-80, 0], [-96, -40], [96, -40], [80, 0]], true); go(b, R4(-46, -98, 92, 58), true); ctx.strokeStyle = '#cfe8ff'; ctx.lineWidth = 3; ctx.stroke(b); ctx.globalAlpha = 1; ctx.restore(); halo(ctx, X - 78 * s, Y - 44 * s, 30, GRN, 0.8 * min(1, (1 - q) * 6)); halo(ctx, X + 78 * s, Y - 44 * s, 30, RED, 0.8 * min(1, (1 - q) * 6)); halo(ctx, X, Y - 110 * s, 130 * s + 30, '#fff0c0', 0.7 * min(1, (1 - q) * 6)); } }
  // ---- the towers, their sheaves and weights
  for (const x of TOWERS) { const s = x < -5300 ? 1 : -1, base = landY(x) + 4; for (const d of [-34, 34]) ln(e, x + d, max(base, 60), x + d, -612); for (let y = 0; y > -600; y -= 78) { ln(k, x - 34, y, x + 34, y - 78); ln(k, x + 34, y, x - 34, y - 78); ln(k, x - 34, y, x + 34, y); } face(ctx, '#1c2836', e, R4(x - 46, -640, 92, 26)); ring(e, x + s * 22, -654, 17); ln(k, x + s * 38, -650, x + s * 38, -40 - up); const cw = -150 - (330 - up) * 1; face(ctx, '#2a3644', pen('#c8d8e8', 1, 0.7), R4(x - 26, cw - 60, 40, 92)); ln(k, x - 6, cw - 60, x - 6, -654); halo(ctx, x, -690, 60, RED, 0.45 + 0.45 * (mod(t, 2) < 1)); ctx.fillStyle = '#ff6a5a'; ctx.beginPath(); ctx.arc(x, -690, 6, 0, PI * 2); ctx.fill(); ln(e, x, -640, x, -686); }
  // the operator's hut on the near one, a man in it
  face(ctx, '#1a2432', e, R4(-5656, -300, 60, 60)); pane(ctx, -5648, -292, 44, 30, '#ffd890', 0.8, 0.3); person(ctx, -5628, -242, 0.52, 1, 0, { c: '#4a5a78', hat: 1 });
  // ---- the gates and their bells; a lorry that is waiting
  for (const [x, s] of [[-5768, 1], [-4860, -1]]) { const a = u > 0.005 || mod(t + 6, 16) > 5 ? 0 : 1.25, y = landY(x), b = floor(t * 3) & 1; ln(e, x, y, x, y - 92); for (const q of [0, 1]) { const lit = a === 0 && b === q; ctx.fillStyle = lit ? '#ff5a48' : '#3a1412'; ctx.beginPath(); ctx.arc(x - 14 + 28 * q, y - 78, 8, 0, PI * 2); ctx.fill(); if (lit) halo(ctx, x - 14 + 28 * q, y - 78, 50, RED, 0.8); } ctx.strokeStyle = '#e8eef2'; ctx.lineWidth = 6; ctx.beginPath(); ln(ctx, x, y - 48, x - s * cos(a) * -36, y - 48 - sin(a) * 90); ctx.stroke(); }
  // ---- the weir: water over its lip, and one who fishes there at night
  { const w = pen('#bfe4ff', -1.6, 0.5); for (let i = 0; i < 26; i++) { const X = -5464 + i * 11.6, q = mod(t * 1.4 + hash(i), 1); ln(w, X, 224 + q * 60, X, 240 + q * 60); } spill(ctx); if (inV(v, -5620, -5480)) { person(ctx, -5536, 172, 0.95, 1, 0, { c: '#5a5a3a', hat: 1, arm: 1 }); const r = pen('#e8d0a0', 1, 0.7); r.moveTo(-5508, 108); r.quadraticCurveTo(-5450, 40, -5420, 60); ln(r, -5420, 60, -5418 + 3 * sin(t), 200); halo(ctx, -5562, 140, 70, AMB, 0.7); ctx.fillStyle = '#fff0c0'; ctx.fillRect(-5567, 132, 10, 14); } }
}

function field(ctx, v, F, t) {
  // ---- the flare, burning off what nobody wants: it lights the wheat
  if (inV(v, -4760, -3800)) { const x = -4300, y = landY(x) - 470, f = 1 + 0.16 * sin(t * 13) * sin(t * 7.7), k = pen(STEEL, 1.3, 0.55); ln(k, x - 4, landY(x), x - 4, y); ln(k, x + 4, landY(x), x + 4, y); ln(k, x, y + 130, x - 90, landY(x - 90)); ln(k, x, y + 130, x + 90, landY(x + 90)); halo(ctx, x + 14, y - 40, 420, '#ff8a2a', 0.34 * f); halo(ctx, x + 14, y - 44, 130, '#ffc05a', 0.7); ctx.globalCompositeOperation = 'lighter'; for (const [w, h, c] of [[24, 120, 'rgba(255,110,30,0.55)'], [15, 84, 'rgba(255,180,70,0.7)'], [8, 48, 'rgba(255,250,210,0.9)']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - w * 0.4, y); ctx.quadraticCurveTo(x - w, y - h * 0.4, x + 20 + 12 * sin(t * 6 + w), y - h * f); ctx.quadraticCurveTo(x + w * 1.5, y - h * 0.4, x + w * 0.4, y); ctx.fill(); } ctx.globalCompositeOperation = 'source-over'; }
  // ---- the hut the convoy comes out of
  if (inV(v, -4900, -4600)) { const x = -4822, y = landY(x) + 8, e = pen(STEEL, 1.1, 0.7), p = [[-100, 0]]; for (let i = 0; i <= 10; i++) p.push([-92 * cos(i * PI / 10), -40 - 128 * sin(i * PI / 10)]); p.push([92, 0]); face(ctx, '#1c2630', e, p.map(([X, Y]) => [x + X, y + Y])); for (let i = 1; i < 10; i += 1) ln(pen('#c8d8e8', -1, 0.2), x - 92 * cos(i * PI / 10), y - 40 - 128 * sin(i * PI / 10), x - 92 * cos(i * PI / 10), y); say(ctx, 'U.S. AIR FORCE', x, y - 96, 14, '#dce8f0'); halo(ctx, YARD[0], y - 70, 90, '#ffe2a0', 0.4); }
  wheat(ctx, v, t, 0);
  // ---- the pump jacks: legs, crank, the rod down
  for (const P of PUMPS) if (inV(v, P.x - 220, P.x + 260)) {
    const a = F.nod(P.i, t), y = P.y, g = landY(P.x), e = pen('#ffcf6a', 1.4, 0.8), k = pen(STEEL, 1.2, 0.6); ln(e, P.x, y + 12, P.x - 46, g); ln(e, P.x, y + 12, P.x + 46, g); ln(e, P.x - 25, y + 100, P.x + 25, y + 100); const cx = P.x - 112, cy = g - 52, th = 2 * PI * (t / 4 - P.i * 0.3) + PI / 2, bx = cx + 28 * cos(th), by = cy + 28 * sin(th); face(ctx, '#28313c', k, R4(cx - 34, g - 60, 68, 58)); ring(k, cx, cy, 30); fill(ctx, '#8a5a20', [[bx - 13, by - 13], [bx + 13, by - 13], [bx + 13, by + 13], [bx - 13, by + 13]]); ln(k, bx, by, P.x - cos(a) * 112, y + 10 + sin(a) * 112);
    const hx = P.x + cos(a) * 134, hy = y - sin(a) * 134; ln(k, hx + 14, hy + 40, P.x + 146, landY(P.x + 146)); face(ctx, '#2c3642', k, R4(P.x + 134, landY(P.x + 146) - 34, 24, 34));
  }
}
function wheat(ctx, v, t, k) {
  const a = max(v.x0, k ? -4660 : -4640), b = min(v.x1, -3440); if (b < a) return; const d = pen(k ? '#ffd27a' : '#c89a4a', k ? -1.7 : -1.4, k ? 0.62 : 0.42); const st = k ? 17 : 13;
  for (let x = ceil(a / st) * st; x < b; x += st) { const h = (k ? 26 : 48) + 16 * hash(x), w = 7 * sin(t * 1.4 + x * 0.012) + 3 * sin(t * 3 + x * 0.05), y = landY(x) + (k ? 26 : 2); d.moveTo(x, y); d.quadraticCurveTo(x, y - h * 0.6, x + w, y - h); d.lineTo(x + w * 1.3 + 2, y - h - 9); }
}
function lorry(ctx, x, k, t) {
  const { a } = tarp(x); ctx.save(); ctx.translate(x, (landY(x - 100) + landY(x + 100)) / 2); ctx.rotate(a); const e = new Path2D(), roll = x / 20;
  const sheet = [[-108, -56], [-104, -92], [-88, -104], [92, -104], [106, -88], [108, -56]]; fill(ctx, '#3a4430', sheet); go(e, sheet, true); for (const X of [-60, -10, 44]) { e.moveTo(X, -104); e.quadraticCurveTo(X + 6, -80, X - 3, -56); } fill(ctx, '#2a3324', [[-108, -88], [-124, -112], [-112, -112], [-92, -100]]); go(e, [[-108, -88], [-124, -112], [-112, -112], [-92, -100]]); fill(ctx, '#1a2018', R4(-116, -56, 236, 14)); go(e, R4(-116, -56, 236, 14), true);
  const cab = [[122, -30], [122, -112], [158, -112], [172, -76], [204, -72], [208, -30]]; fill(ctx, '#46523a', cab); go(e, cab, true); fill(ctx, 'rgba(255,220,150,0.5)', [[134, -104], [154, -104], [164, -78], [134, -78]]); go(e, [[134, -104], [154, -104], [164, -78], [134, -78]], true); ctx.fillStyle = '#e8eef0'; ctx.font = '700 15px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('★', 146, -48);
  ctx.fillStyle = '#05070a'; for (const X of [-84, -44, 40, 80, 146, 188]) { ctx.beginPath(); ctx.arc(X, -19, 19, 0, PI * 2); ctx.fill(); ring(e, X, -19, 19); for (let j = 0; j < 3; j++) ln(e, X + 8 * cos(roll + j * 2.1), -19 + 8 * sin(roll + j * 2.1), X + 17 * cos(roll + j * 2.1), -19 + 17 * sin(roll + j * 2.1)); }
  ctx.strokeStyle = 'rgba(214,232,190,0.75)'; ctx.lineWidth = 1.3; ctx.stroke(e); ctx.fillStyle = RED; ctx.fillRect(-118, -50, 5, 8); halo(ctx, -118, -46, 34, RED, 0.6); ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.arc(207, -54, 6, 0, PI * 2); ctx.fill(); halo(ctx, 207, -54, 70, '#ffeab0', 0.8); beam(ctx, 207, -54, 1, 360); ctx.restore();
}

function radar(ctx, R, v, F, t) {
  const e = pen(STEEL, 1.2, 0.8), G = -360;
  // ---- behind: a radome, and the height-finder, which nods
  if (inV(v, -2900, -2600)) { const x = -2790, y = G - 92, r = 104, g = ctx.createRadialGradient(x - 34, y - 40, 10, x, y, r); g.addColorStop(0, '#8fa4b8'); g.addColorStop(0.6, '#3a4a5e'); g.addColorStop(1, '#141c28'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, PI * 2); ctx.fill(); const k = pen('#dcecff', -1.1, 0.4); ring(k, x, y, r); for (let i = 0; i < 5; i++) { const a = i * PI / 5; k.moveTo(x + r * cos(a), y + r * sin(a)); k.quadraticCurveTo(x + 40 * cos(a + 1.6), y + 40 * sin(a + 1.6), x - r * cos(a), y - r * sin(a)); } }
  if (inV(v, -3520, -3260)) { const x = -3390, y = landY(x), a = 0.35 * sin(t * PI / 2); face(ctx, '#1a2430', e, [[x - 30, y], [x - 16, y - 120], [x + 16, y - 120], [x + 30, y]]); ctx.save(); ctx.translate(x, y - 140); ctx.rotate(a); const p = new Path2D(); p.ellipse(0, 0, 18, 74, 0, 0, PI * 2); for (let i = -3; i <= 3; i++) ln(p, -16 * Math.sqrt(1 - i * i / 16), i * 18, 16 * Math.sqrt(1 - i * i / 16), i * 18); ctx.fillStyle = '#1c2836'; ctx.fill(p); ctx.strokeStyle = '#bfd4e8'; ctx.lineWidth = 1.6; ctx.stroke(p); ctx.restore(); }
  // ---- the station: concrete; the scopes in its window, the line going round
  if (inV(v, RADAR.x0 - 80, RADAR.x1 + 80)) {
    const { x0, x1, axis } = RADAR; face(ctx, '#18212c', e, R4(x0, -530, x1 - x0, 170)); face(ctx, '#1e2936', e, R4(x0 + 80, -676, x1 - x0 - 160, 146)); const j = pen('#c8d8e8', -1, 0.16); for (let x = x0 + 42; x < x1; x += 42) ln(j, x, -528, x, G); ln(j, x0, -444, x1, -444); ctx.fillStyle = '#04120c'; ctx.fillRect(x0 + 22, -506, 216, 84); go(pen(GRN, 1.1, 0.85), R4(x0 + 22, -506, 216, 84), true);
    for (let i = 0; i < 3; i++) { const cx = x0 + 60 + i * 70, cy = -462, a = t * PI / 4 + i; ctx.fillStyle = '#0a3a24'; ctx.beginPath(); ctx.arc(cx, cy, 27, 0, PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(93,255,160,0.35)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, 27, a - 0.7, a); ctx.fill(); const s = pen(GRN, 1, 0.9); ln(s, cx, cy, cx + 27 * cos(a), cy + 27 * sin(a)); ring(s, cx, cy, 27); const f = max(0, 1 - mod(a - 0.9, 2 * PI) / 4); ctx.globalAlpha = f; ctx.fillStyle = '#eafff4'; ctx.beginPath(); ctx.arc(cx + 15 * cos(0.9), cy + 15 * sin(0.9), i === 1 ? 4 : 2.4, 0, PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
    halo(ctx, x0 + 130, -464, 190, GRN, 0.3); spill(ctx); for (const [d, f] of [[34, 1], [104, 1], [180, -1]]) person(ctx, x0 + d + 20, -404, 0.6, f, 0, { c: '#26384e', hat: 0 }); ctx.fillStyle = '#18212c'; ctx.fillRect(x0 + 2, -421, 250, 30); face(ctx, '#0a0e14', e, R4(x1 - 84, -470, 50, 110)); ctx.fillStyle = RED; ctx.fillRect(x1 - 72, -486, 26, 7); halo(ctx, x1 - 59, -482, 46, RED, 0.6);
    pane(ctx, x0 + 104, -640, 54, 46, '#ffd890', 0.7, 0.3); say(ctx, 'AN/FPS-20', x1 - 140, -616, 14, '#c8d8e8'); face(ctx, '#2a3644', e, [[axis - 34, -676], [axis - 18, -770], [axis + 18, -770], [axis + 34, -676]]);
  }
  // ---- wire; the door the convoy goes in at is drawn over it (drawRoadMid)
  if (inV(v, -2700, -2300)) { const k = pen('#b8c8d8', -1.3, 0.35); for (let x = -2660; x < -2360; x += 44) { const y = landY(x); ln(k, x, y, x, y - 78); for (const h of [26, 52, 76]) ln(k, x, y - h, x + 44, landY(x + 44) - h); } }
}
// the dish: seen from the side it is wide, then narrow, then wide again. half: the far half, or the near
function dish(ctx, F, t, near) {
  const q = F.dish(0, t), c = (q.x - RADAR.axis) / RADAR.R, z = q.z, y = RADAR.y, W = RADAR.R * abs(c), e = pen(near ? '#ffd8a0' : '#9fb6c8', near ? 1.4 : 1, near ? 0.95 : 0.55);
  if (near) { const s = -Math.sign(z || 1), A = []; const face_ = z < 0; for (let i = 0; i <= 14; i++) { const u = i / 14 * 2 - 1; A.push([RADAR.axis + u * RADAR.R * c, y + 20 + 26 * -z * u * 0.2 + 22]); }
    const top = A.map(([X, Y], i) => { const u = i / 14 * 2 - 1; return [X, y + 26 * z * -u * -1 * 0 - 0]; }); const bow = A.map(([X], i) => { const u = i / 14 * 2 - 1; return [X + 34 * (1 - u * u) * s, y + 14 + 66 * (1 - u * u) + 18]; }); const P = [...A.map(([X]) => [X, y + 6]), ...bow.reverse()]; fill(ctx, face_ ? 'rgba(60,78,98,0.94)' : 'rgba(34,46,60,0.94)', P); go(e, P, true); const k = pen('#bcd0e4', -1.2, 0.45); for (let i = 1; i < 14; i++) ln(k, P[i][0], P[i][1], bow[14 - i][0], bow[14 - i][1]);
    if (W > 0) { ln(pen(STEEL, 1.4, 0.7), RADAR.axis, y + 74, RADAR.axis + s * 78, y + 40); fill(ctx, '#c83a34', R4(RADAR.axis + s * 78 - 9, y + 30, 18, 16)); } }
}

export function drawRoadMid(R, v0, F) {
  if (v0.x0 > ROAD1 + 60) return; const { ctx } = R, t = R.t; ctx.save(); ctx.translate(0, F.S); const v = { ...v0, y0: v0.y0 - F.S, y1: v0.y1 - F.S }, top = pen('#ffe9a0', 1.9, 0.98);
  if (inV(v, RADAR.axis - 340, RADAR.axis + 340)) { dish(ctx, F, t, true); for (const k of [0, 1]) { const q = F.dish(k, t); fill(ctx, '#2a3644', R4(q.x - 58, q.y, 116, 12)); ln(top, q.x - 58, q.y, q.x + 58, q.y); } }
  // ---- the bridge's span: a truss, its deck
  if (inV(v, SPAN.x0, SPAN.x1)) { const u = F.span(t), y = -4 - SPAN.up * u, e = pen('#d86a4a', 1.6, 0.85), k = pen('#c86a50', -2, 0.6), n = 10, a = SPAN.x0 + 60, W = SPAN.x1 - SPAN.x0 - 120, H = 84; fill(ctx, '#2a2024', R4(SPAN.x0, y, SPAN.x1 - SPAN.x0, 16)); go(e, [[SPAN.x0, y + 16], [SPAN.x1, y + 16]]); go(e, [[SPAN.x0 + 20, y], [a + 40, y - H], [a + W - 40, y - H], [SPAN.x1 - 20, y]]); for (let i = 1; i < n; i++) { const x = a + W * i / n; ln(k, x, y, x, y - H); ln(k, x, y, x + (i < n / 2 ? W / n : -W / n), y - H * (i === n - 1 || i === 0 ? 0.6 : 1)); } for (let i = 0; i < 5; i++) { const x = a + W * (i + 0.5) / 5; halo(ctx, x, y - H, 44, AMB, 0.6); ctx.fillStyle = '#fff0c0'; ctx.fillRect(x - 3, y - H - 3, 6, 6); } say(ctx, 'CLEARANCE 14 FT', (SPAN.x0 + SPAN.x1) / 2, y + 30, 13, '#ffd8c0'); ln(top, SPAN.x0, y, SPAN.x1, y); }
  // ---- the hoist's plate, the beams that nod
  if (inV(v, GAS.hoist - 80, GAS.hoist + 80)) { const y = -14 - 176 * F.hoist(t); fill(ctx, '#d8a020', R4(GAS.hoist - 66, y, 132, 9)); ln(top, GAS.hoist - 66, y, GAS.hoist + 66, y); }
  for (const P of PUMPS) if (inV(v, P.x - 200, P.x + 200)) { const a = F.nod(P.i, t); ctx.save(); ctx.translate(P.x, P.y); ctx.rotate(-a); const e = new Path2D(), b = [[-ARM, 0], [ARM, 0], [ARM, 16], [-ARM, 20]]; fill(ctx, '#7a4a14', b); go(e, b, true); const h = [[ARM - 10, -2], [ARM + 14, 10], [ARM + 20, 42], [ARM + 6, 66], [ARM - 14, 44], [ARM - 18, 16]]; fill(ctx, '#c07a1c', h); go(e, h, true); ctx.fillStyle = '#0a0a0c'; ctx.beginPath(); ctx.arc(ARM + 4, 26, 4, 0, PI * 2); ctx.fill(); ring(e, 0, 10, 12); glow(ctx, e, '#ffc85a', '#ffffff', 1.3, 0.85); const d = new Path2D(); ln(d, -ARM, 0, ARM, 0); glow(ctx, d, '#ffe9a0', '#ffffff', 2, 1); ctx.fillStyle = a > 0.24 ? '#fff6c8' : 'rgba(255,160,60,0.7)'; for (let i = 0; i < 3; i++) { ctx.beginPath(); go(ctx, [[50 + i * 26, 13], [62 + i * 26, 8], [50 + i * 26, 3]]); ctx.fill(); } ctx.restore(); }
  spill(ctx);
  // ---- the convoy, on the road up the hill: what is under the tarpaulin is long, and has fins
  ctx.save(); ctx.beginPath(); ctx.rect(YARD[0], -1200, YARD[1] - YARD[0], 2000); ctx.clip(); for (let k = 0; k < 3; k++) { const q = F.truck(k, t); if (q.p < 1.12 && inV(v, q.x - 260, q.x + 500)) lorry(ctx, q.x, k, t); } ctx.restore();
  // ---- the tarpaulins, where they are stood on; the decks
  for (let k = 0; k < 3; k++) { const q = F.truck(k, t); if (q.on) { const { x, y, a } = tarp(q.x); ln(top, x - 104 * cos(a), y - 104 * sin(a), x + 104 * cos(a), y + 104 * sin(a)); } }
  for (const p of F.decks) if (inV(v, p[0][0], p[1][0])) ln(top, p[0][0], p[0][1] - F.S, p[1][0], p[1][1] - F.S);
  // ---- the way itself: the road's edge, brighter than anything under it; its white line
  { const a = max(v.x0 - 10, LAND[0][0]), b = min(v.x1 + 10, ROAD1), q = pen('#c8dcf0', 1.6, 0.92); if (b > a) { go(q, [[a, landY(a)], ...LAND.filter(p => p[0] > a && p[0] < b), [b, landY(b)]]); const d = pen('#ffe9a0', -3, 0.5); for (let x = ceil(a / 90) * 90; x < b - 40; x += 90) if (x < -5760 || x > -4900) ln(d, x, landY(x) + 11, x + 40, landY(x + 40) + 11); } }
  wheat(ctx, v, t, 1);
  // ---- the station's door: the lorry goes in behind it
  if (inV(v, YARD[1] - 80, -2080)) { const x = YARD[1], e = pen(STEEL, 1.2, 0.85); face(ctx, '#18212c', e, [[x, 0], [x, -168], [-2146, -168], [-2146, 0]]); fill(ctx, '#0a0e14', R4(x, -146, 14, 146)); say(ctx, 'VEHICLES', x + 86, -136, 16, '#ffd890'); say(ctx, 'NO WALKING', x + 86, -112, 12, '#ff9a88'); ctx.fillStyle = 'rgba(255,214,140,0.7)'; ctx.fillRect(x + 62, -88, 48, 34); go(e, R4(x + 62, -88, 48, 34), true); halo(ctx, x + 86, -72, 80, '#ffd890', 0.4); person(ctx, x + 84, -46, 0.5, -1, 0, { c: '#4a5a48', hat: 2 }); }
  spill(ctx); ctx.restore();
}
