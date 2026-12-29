/*
 * The way to the farm in THE STORM (storm.js): the last evening of the county fair, and the
 * road home from it. World x -8,950 to -640; the storm cellar and the yard go on from there.
 *
 *   1  the fair         -8,950 to -5,950. THE HIGH STRIKER: stand on its plate and you are
 *                       what goes up to the bell, and over to the big top. LOW the midway;
 *                       MIDDLE the canvas, the big top's and the carousel's; HIGH the great
 *                       wheel, whose cars carry you over the top (or hop them, car to car)
 *   2  main street      -5,950 to -4,310, a rise of 210. LOW the street; MIDDLE its porches
 *                       and the picture house's marquee; HIGH the false fronts, roof to roof
 *   3  the depot        -4,310 to -2,880. The elevator, 700 up by its man-lift (a belt with
 *                       steps on it, always going); the freight that stands under the water
 *                       tower; the creek, which is dry. LOW through it; MIDDLE the trestle;
 *                       HIGH off the elevator's roof, on the locusts
 *   4  the section road -2,880 to -640. THE WIND WAGON: a wagon with a sail. It goes the way
 *                       the wind goes, and comes back with it
 *
 * The wind (storm.js: sixteen seconds of it) is light here, and only shown: by the strings of
 * bulbs, the flags, the smoke. By the road it is all there. Nothing here can kill you.
 */
import { makeMover } from '../traps.js';
import { makeBlade } from '../plants.js';
import { glow } from '../draw.js';
import { drawFigure } from '../figure.js';
const { sin, cos, abs, max, min, floor, PI } = Math;
const hash = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };
const ss = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export const FAIR0 = -8950;
const ST = -210;                                        // main street, and the rails
export const FAIRG = [[-10400, -120], [-9500, -90], [-8950, -70], [-8760, -58], [-8400, 0], [-5980, 0], [-5760, -70], [-5520, ST], [-3650, ST], [-3420, 20], [-3320, 90], [-3170, 96], [-2960, -80], [-2860, -146],
  [-2500, -168], [-2140, -96], [-1760, -150], [-1360, -40], [-1100, 0], [-640, 0]];
export const fairY = x => { for (let i = 1; i < FAIRG.length; i++) if (x <= FAIRG[i][0]) { const [ax, ay] = FAIRG[i - 1], [bx, by] = FAIRG[i]; return ay + (by - ay) * max(0, x - ax) / (bx - ax); } return 0; };
const STRIKE = { x: -8120, bell: -610 };
const TOP = [[-7830, -192], [-7650, -386], [-7490, -352], [-7330, -386], [-7150, -192]];           // the big top
const RIDE = { x: -6900, w: 176, eave: -214, peak: -318 };                                          // the carousel
const WHEEL = { x: -6230, y: -540, R: 420, n: 10, T: 27, h: 44 };
const HOTEL = [-5400, -5120, 630], CAFE = [-5080, -4900, 460], RIALTO = [-4850, -4560, 590], BANK = [-4520, -4350, 470];
const ELEV = { x0: -4236, x1: -3990, roof: -915, head: [-4176, -4050, -1058] }, LIFT = { x: -4272, y0: -190, y1: -935, n: 5, T: 7.6, h: 30 };
const CARS = [[-4190, -3966], [-3936, -3712]], TENDER = [-3684, -3570], LOCO = [-3552, -3220], TANK = { x: -3830, y: ST - 420, w: 78 };
const TRESTLE = [-3660, -2868];
const ROAD = { x0: -2720, x1: -860, up: 62, half: 92 }, MILLS = [[-2420, 330], [-1560, 350]];

/* W: the storm's own wind: { clk(), gale(), drift() }. ground(poly) is given its decks. */
export function buildFair(W) {
  const decks = [], D = (pts, o) => { const p = Object.assign(pts, { cloud: true, paved: true, low: true, under: 12 }, o); decks.push(p); return p; };
  D(TOP.map(q => q.slice()), { low: false });
  D([[RIDE.x - RIDE.w, RIDE.eave], [RIDE.x, RIDE.peak], [RIDE.x + RIDE.w, RIDE.eave]]);
  const flat = (x0, x1, y) => D([[x0, y], [x1, y]]);
  flat(HOTEL[0] - 10, HOTEL[1] + 10, -HOTEL[2]); flat(HOTEL[0] - 24, HOTEL[1] + 14, -480); flat(HOTEL[0] - 34, HOTEL[1] + 20, -338);
  flat(CAFE[0] - 8, CAFE[1] + 8, -CAFE[2]); flat(RIALTO[0] - 26, RIALTO[1] + 26, -345); flat(RIALTO[0] - 8, RIALTO[1] + 8, -RIALTO[2]); flat(BANK[0] - 8, BANK[1] + 8, -BANK[2]);
  const roof = flat(ELEV.x0 - 6, ELEV.x1 + 12, ELEV.roof); flat(ELEV.head[0] - 8, ELEV.head[1] + 8, ELEV.head[2]);
  for (const [a, b] of CARS) flat(a, b, ST - 136);
  D([[TENDER[0], ST - 106], [TENDER[1], ST - 106]]); D([[LOCO[0], ST - 160], [LOCO[0] + 92, ST - 160]]); D([[LOCO[0] + 92, ST - 118], [LOCO[1], ST - 118]]);
  flat(TANK.x - TANK.w - 26, TANK.x + TANK.w + 26, ST - 276); D([[TANK.x - TANK.w - 8, TANK.y + 40], [TANK.x, TANK.y], [TANK.x + TANK.w + 8, TANK.y + 40]]);
  flat(TRESTLE[0], TRESTLE[1], ST + 2);
  for (const [x, h] of MILLS) flat(x - 54, x + 54, fairY(x) - h);

  const F = {
    decks, roof, cars: [], steps: [], wagon: null, scene: null,
    strike: { st: 'idle', t: 0, stood: 0, puck: 0, has: false, ring: 9 },
    checkpoints: [[-8800, -60], [-6600, 0], [-5440, ST], [-4300, ST], [-2850, -146]],
    hints: [
      { x: -8420, y: -330, title: 'THE COUNTY FAIR', line: 'ring the bell · stand on the plate, and let him swing' },
      { x: -6700, y: -420, title: 'THE GREAT WHEEL', line: 'over the top, sitting still · or car to car, sooner' },
      { x: -4420, y: -620, title: 'THE MAN-LIFT', line: 'a belt with steps · stand on one: it goes to the roof' },
      { x: -2700, y: -420, title: 'THE WIND WAGON', line: 'no horse · it goes when the wind goes, and where' },
    ],
    secrets: [{ id: 'seed', x: (ELEV.head[0] + ELEV.head[1]) / 2, y: ELEV.head[2] - 34, r: 70, title: 'GREEN LADY SEED CO.', line: 'the sign painter had it from life, he said · nobody asked him where' }],
    // how much of the wind there is, at x, y
    air(x, y) { return (0.4 + 0.6 * ss(-5200, -2900, x)) * (x > -3640 && x < -2920 && y > ST + 60 ? 0.12 : 1); },
    hang(b) {
      const { add, calm, band } = b;
      for (let i = 0; i < WHEEL.n; i++) {
        const at = () => { const a = 2 * PI * (W.clk() / WHEEL.T + i / WHEEL.n); return { x: WHEEL.x + sin(a) * WHEEL.R, y: WHEEL.y - cos(a) * WHEEL.R, a: 0.05 * W.gale() * sin(W.clk() * 1.7 + i) }; };
        const pl = add(makeMover(WHEEL.h, at, { r: 4, n: 3 })); pl.noDraw = true; this.cars.push({ i, at, pl });
      }
      for (let i = 0; i < LIFT.n; i++) {
        const s = { i, u: 0 }, at = () => { s.u = ((W.clk() / LIFT.T + i / LIFT.n) % 1 + 1) % 1; return { x: LIFT.x, y: LIFT.y0 + (LIFT.y1 - LIFT.y0) * s.u, a: 0 }; };
        s.at = at; s.pl = add(makeMover(LIFT.h, at, { r: 4, n: 3 })); s.pl.noDraw = true; this.steps.push(s);
      }
      const at = () => { const x = ROAD.x0 + (ROAD.x1 - ROAD.x0) * W.drift(), y0 = fairY(x - 60), y1 = fairY(x + 60); return { x, y: (y0 + y1) / 2 - ROAD.up + 1.5 * W.gale() * sin(W.clk() * 21), a: Math.atan2(y1 - y0, 120) }; };
      this.wagon = { at, pl: add(makeMover(ROAD.half, at, { r: 5, n: 5 })) }; this.wagon.pl.noDraw = true;
      const say = (k, L) => { for (const [x, y] of L) calm(k, x, y); };
      say('moth', [[-8060, -430], [-8010, -560], [-7650, -500], [-7330, -500], [-6900, -440], [-6720, -480]]);
      say('fly', [[-6080, -1040], [-5920, -960], [-5770, -880], [-5620, -790], [-4960, -600], [-4700, -720], [-4440, -610]]);
      say('fly', [[-3860, -1000], [-3700, -950], [-3540, -890], [-3380, -820], [-3220, -750], [-3060, -680], [-2900, -620], [-2740, -580]]);
      band(-2560, -560, 7, 130, 12, 900);
      for (const [x, h, s] of [[-2990, 230, 92], [-2060, 280, 93], [-1220, 260, 94]]) { const q = add(makeBlade(x, fairY(x), { height: h, lean: 0.06, seed: s, r: 4 })); q.decor = true; }
    },
    update(dt, m, fx) {
      const alive = m.state !== 'dead', S = this.strike; S.t += dt; S.ring += dt;
      const near = alive && abs(m.pos.x - STRIKE.x) < 56 && m.pos.y > -60 && m.state === 'ground';
      if (S.st === 'idle') { S.stood = near && abs(m.pos.x - STRIKE.x) < 46 ? S.stood + dt : 0; S.puck = max(0, S.puck - dt * 1.4); if (S.stood > 0.16) { S.st = 'swing'; S.t = 0; } }
      else if (S.st === 'swing' && S.t > 0.3) {
        S.st = 'up'; S.t = 0; S.has = near; if (fx) { fx.sfx('impact'); fx.shake(5); fx.burst(STRIKE.x, -14, 14, ['#ffd27a', '#fff0c0', '#ff8a5a'], 300); }
        if (near) { m.leaveSurface(); m.leftT = 0.2; m.vel.x = 0; m.vel.y = -1590; if (fx) fx.sfx('rebound', 900); }
      } else if (S.st === 'up') {
        if (S.has && (!alive || m.state !== 'air')) S.has = false;
        if (S.has) {
          // you are the puck: up the board, to the bell, and over
          m.pos.x += (STRIKE.x + 24 - m.pos.x) * min(1, dt * 9); m.vel.x = 0; S.puck = min(1, (-16 - m.pos.y) / (-16 - STRIKE.bell));
          if (m.pos.y < STRIKE.bell + 24 || m.vel.y > -60) { S.has = false; S.st = 'down'; S.t = 0; S.ring = 0; m.vel.x = 420; m.vel.y = -430; if (fx) { fx.sfx('win'); fx.ring(STRIKE.x, STRIKE.bell, '#ffe08a', 150); fx.burst(STRIKE.x, STRIKE.bell, 22, ['#ffe08a', '#ffffff', '#ff9a5a'], 420); fx.text(STRIKE.x, STRIKE.bell - 70, 'DING', '#ffe08a', 26); } }
        } else { S.puck = min(0.62, S.t * 1.6); if (S.t > 0.5) { S.st = 'down'; S.t = 0; } }
      } else if (S.st === 'down') { S.puck = max(0, S.puck - dt * 0.9); if (S.t > 1.3) { S.st = 'idle'; S.stood = 0; } }
      // the man-lift: at the top its step goes over, and you are let off onto the roof
      if (alive && m.state === 'ground' && m.surf) for (const s of this.steps) if (m.surf.ch.plant === s.pl && s.u > 0.972) { m.leaveSurface(); m.leftT = 0.2; m.vel.x = 250; m.vel.y = -330; if (fx) fx.sfx('release', 400); break; }
    },
  };
  return F;
}
export const fairFrame = m => {
  const { x, y } = m.pos;
  if (x > WHEEL.x - 620 && x < WHEEL.x + 560 && y < -150) return { zoom: 0.6, ax: WHEEL.x + (x - WHEEL.x) * 0.55, ay: (y + WHEEL.y) / 2, k: 0.6 };
  if (x > LIFT.x - 60 && x < -2800 && y < -520) return { zoom: 0.68, ax: x + 160, ay: y + 90, k: 0.5 };
  if (x > ROAD.x0 - 100 && x < -800 && y > -520) return { zoom: 0.78, ax: x + 120, ay: y - 90, k: 0.35 };
  return null;
};

/* ================================================================ drawn */
const GOLD = '#ffc760', CREAM = '#ffe9c4', RED = '#ff7a4a', WOOD = '#e0a050', IRON = '#8fc8dc', ROSE = '#ff9a8a';
const inV = (v, a, b) => b > v.x0 && a < v.x1;
// edges of one look are gathered and stroked together: pen() gives the path, spill() lays them down
let bag = new Map();
const pen = (c = WOOD, w = 1, a = 0.7) => { const k = c + w + '|' + a; let e = bag.get(k); if (!e) bag.set(k, e = { c, w, a, p: new Path2D() }); return e.p; };
const spill = ctx => { const b = bag; bag = new Map(); for (const e of b.values()) if (e.w < 0) { ctx.strokeStyle = e.c; ctx.lineWidth = -e.w; ctx.globalAlpha = e.a; ctx.stroke(e.p); ctx.globalAlpha = 1; } else glow(ctx, e.p, e.c, '#fff8e8', e.w, e.a); };
const go = (p, pts, close) => { p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); if (close) p.closePath(); };
const ln = (p, a, b, c, d) => { p.moveTo(a, b); p.lineTo(c, d); };
const fill = (ctx, col, pts) => { ctx.fillStyle = col; ctx.beginPath(); go(ctx, pts, true); ctx.fill(); };
const face = (ctx, col, p, pts) => { fill(ctx, col, pts); go(p, pts, true); };
const R4 = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
// a soft light, from a picture of one made once for each colour
const lights = new Map();
const halo = (ctx, x, y, r, c, a) => {
  let im = lights.get(c); if (!im) { im = document.createElement('canvas'); im.width = im.height = 64; const g = im.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, c + 'ff'); q.addColorStop(0.25, c + '70'); q.addColorStop(1, c + '00'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); lights.set(c, im); }
  ctx.globalAlpha = a; ctx.drawImage(im, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1;
};
const say = (ctx, s, x, y, px, col, w = 800, font = 'Georgia, serif') => { ctx.font = `${w} ${px}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(s, x, y); };
const lit = L => ctx => { ctx.globalCompositeOperation = 'lighter'; for (const [x, y, r, c, a] of L) halo(ctx, x, y, r, c, a); ctx.globalCompositeOperation = 'source-over'; };

// someone at the fair. o: { d: a dress, hat: 0 none 1 felt 2 straw 3 cloche, c: cloth, arm: 0 down 1 out 2 up, kid }
function person(ctx, x, y, s, f, step, o) {
  ctx.save(); ctx.translate(x, y - 2 * abs(sin(step)) * s); ctx.scale(f * s, s);
  const a = 10 * sin(step), rim = new Path2D(), skin = '#a8683c';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = o.d ? skin : '#3a2a20'; ctx.lineWidth = o.d ? 4.5 : 7; ctx.beginPath(); ln(ctx, -2, o.d ? -26 : -46, -3 - a, -2); ln(ctx, 3, o.d ? -26 : -46, 4 + a, -2); ctx.stroke();
  ctx.strokeStyle = '#1a100a'; ctx.lineWidth = 5; ctx.beginPath(); ln(ctx, -4 - a, -2, 2 - a, -2); ln(ctx, 3 + a, -2, 9 + a, -2); ctx.stroke();
  const body = o.d ? [[-8, -78], [8, -78], [7, -56], [15 + a * 0.3, -24], [-14 + a * 0.3, -24], [-7, -56]] : [[-10, -80], [10, -80], [9, -42], [-9, -42]];
  fill(ctx, o.c, body); go(rim, body, true);
  ctx.strokeStyle = o.c; ctx.lineWidth = 5.5; ctx.beginPath(); const h = o.arm === 2 ? [[8, -74], [16, -88], [14, -106]] : o.arm === 1 ? [[8, -74], [18, -62], [31, -68]] : [[7, -74], [11 - a * 0.5, -58], [9 - a, -44]]; go(ctx, h); go(ctx, [[-7, -74], [-11 + a * 0.5, -58], [-8 + a, -45]]); ctx.stroke();
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(1, -90, 8.5, 0, PI * 2); ctx.arc(h[2][0], h[2][1], 3, 0, PI * 2); ctx.fill();
  const H = o.hat; if (H) { const c = ['', '#4a3420', '#d8b070', o.c][H]; const p = H === 3 ? [[-9, -88], [-9, -98], [0, -104], [9, -98], [10, -92]] : [[H === 2 ? -17 : -13, -94], [-8, -95], [-7, -105], [7, -105], [8, -95], [H === 2 ? 18 : 15, -93]]; fill(ctx, c, p); go(rim, p, true); } else { ctx.fillStyle = '#2a1408'; ctx.beginPath(); ctx.arc(0, -93, 8.5, PI * 0.9, PI * 2.05); ctx.fill(); }
  ctx.strokeStyle = 'rgba(255,214,150,0.7)'; ctx.lineWidth = 1.1; ctx.stroke(rim);
  ctx.restore();
}
// a flivver; load: what a family takes with it
function car(ctx, x, y, f, col, load, roll, lamps) {
  ctx.save(); ctx.translate(x, y); ctx.scale(f, 1); const e = new Path2D(), w = new Path2D();
  if (load) { for (const [c, p] of [['#8a6a48', R4(-86, -128, 96, 18)], ['#c8b088', [[-90, -146], [14, -142], [12, -128], [-88, -128]]], ['#5a3820', R4(-74, -182, 34, 36)], ['#7a3a2a', R4(-34, -170, 40, 26)]]) { fill(ctx, c, p); go(e, p, true); } go(e, [[-70, -182], [-70, -208], [-50, -208], [-50, -182]]); ln(e, -92, -112, -76, -146); ln(e, 14, -112, 4, -170); }
  const cab = [[-84, -34], [-88, -108], [-8, -112], [10, -76], [70, -72], [78, -36]], win = [[-14, -104], [2, -74], [-26, -74], [-26, -104]], w2 = R4(-74, -102, 36, 28);
  fill(ctx, col, cab); go(e, cab, true); ctx.fillStyle = load || lamps ? 'rgba(255,214,140,0.45)' : 'rgba(20,14,16,0.8)'; for (const q of [win, w2]) { ctx.beginPath(); go(ctx, q, true); ctx.fill(); go(e, q, true); } ln(e, 10, -76, 12, -36); ln(e, -32, -104, -32, -36); for (let k = 0; k < 4; k++) ln(e, 26 + k * 9, -66, 26 + k * 9, -48);
  const fen = [[34, -30], [40, -46], [66, -48], [84, -28]], f2 = [[-88, -30], [-80, -48], [-52, -48], [-42, -28], [34, -26]]; ctx.strokeStyle = '#0e0806'; ctx.lineWidth = 7; ctx.beginPath(); go(ctx, fen); go(ctx, f2); ctx.stroke(); go(e, fen); go(e, f2);
  ctx.fillStyle = '#0e0806'; for (const X of [-64, 58]) { ctx.beginPath(); ctx.arc(X, -19, 19, 0, PI * 2); ctx.fill(); w.moveTo(X + 19, -19); w.arc(X, -19, 19, 0, PI * 2); w.moveTo(X + 5, -19); w.arc(X, -19, 5, 0, PI * 2); for (let k = 0; k < 4; k++) { const a = roll + k * PI / 4; ln(w, X - cos(a) * 17, -19 - sin(a) * 17, X + cos(a) * 17, -19 + sin(a) * 17); } }
  ctx.strokeStyle = 'rgba(255,220,160,0.72)'; ctx.lineWidth = 1.2; ctx.stroke(e); ctx.strokeStyle = 'rgba(230,180,120,0.6)'; ctx.stroke(w);
  ctx.fillStyle = '#ffe9b0'; ctx.beginPath(); ctx.arc(81, -58, 6, 0, PI * 2); ctx.fill();
  if (lamps) { ctx.globalCompositeOperation = 'lighter'; halo(ctx, 82, -58, 70, '#ffd890', 0.6); const g = ctx.createLinearGradient(84, 0, 330, 0); g.addColorStop(0, 'rgba(255,220,150,0.28)'); g.addColorStop(1, 'rgba(255,220,150,0)'); ctx.fillStyle = g; ctx.beginPath(); go(ctx, [[84, -62], [330, -100], [330, -4], [84, -52]], true); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
  ctx.restore();
}
function horse(ctx, x, y, s, col, a, sad) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, abs(s)); ctx.globalAlpha = a; const p = new Path2D();
  p.moveTo(-34, -8); p.quadraticCurveTo(-36, -26, -18, -26); p.quadraticCurveTo(0, -20, 14, -28); p.quadraticCurveTo(18, -50, 34, -56); p.lineTo(38, -62); p.lineTo(41, -54); p.lineTo(54, -40); p.lineTo(49, -34); p.lineTo(37, -41); p.quadraticCurveTo(34, -22, 28, -10); p.lineTo(44, 2); p.lineTo(34, 14); p.lineTo(31, 11); p.lineTo(37, 3); p.lineTo(18, -4); p.lineTo(-14, -3); p.lineTo(-26, 12); p.lineTo(-40, 16); p.lineTo(-40, 11); p.lineTo(-30, 6); p.closePath(); p.moveTo(-34, -18); p.quadraticCurveTo(-54, -22, -52, 2); p.quadraticCurveTo(-46, -8, -35, -8);
  ctx.fillStyle = col; ctx.fill(p); ctx.strokeStyle = 'rgba(255,244,214,0.85)'; ctx.lineWidth = 1.3; ctx.stroke(p); fill(ctx, sad, [[-12, -27], [8, -26], [10, -12], [-12, -12]]); const m = new Path2D(); for (let k = 0; k < 5; k++) ln(m, 16 + k * 4, -33 - k * 5, 10 + k * 4, -36 - k * 5); ctx.strokeStyle = sad; ctx.lineWidth = 3; ctx.stroke(m); ctx.globalAlpha = 1; ctx.restore();
}

// a string of lamps from a to b, blown the way the wind blows; and pennants on some
function strand(ctx, a, b, sag, g, t, L, pen0, flags) {
  const n = max(4, floor(abs(b[0] - a[0]) / 42)), P = []; for (let i = 0; i <= n; i++) { const u = i / n, k = 4 * u * (1 - u); P.push([a[0] + (b[0] - a[0]) * u + (34 * g + 5 * sin(t * 2.3 + i)) * k, a[1] + (b[1] - a[1]) * u + sag * k - 12 * abs(g) * k]); }
  go(pen0, P); const cols = ['#ffd27a', '#ff8a6a', '#ffe9b0', '#8ad8e0'];
  for (let i = 1; i < n; i++) { const [x, y] = P[i]; if (flags) { const s = 12 * g + 2 * sin(t * 7 + i), q = [[x - 9, y], [x + 9, y], [x + s, y + 20 - 5 * abs(g)]]; fill(ctx, ['#b83424', '#d8b070', '#2f6a78'][i % 3], q); } else L.push([x + 3 * g, y + 6, 3, cols[i & 3], i]); }
}
function bulbs(ctx, L, t) {
  ctx.globalCompositeOperation = 'lighter'; const by = new Map();
  for (const [x, y, r, c, i] of L) { const f = 0.75 + 0.25 * sin(t * 5 + i * 2.4); halo(ctx, x, y, r * 7, c, 0.42 * f); let p = by.get(c); if (!p) by.set(c, p = new Path2D()); p.moveTo(x + r, y); p.arc(x, y, r, 0, PI * 2); }
  ctx.globalCompositeOperation = 'source-over'; for (const p of by.values()) { ctx.fillStyle = '#fff6dc'; ctx.fill(p); }
}
const flag = (ctx, x, y, g, t, c, k = 1) => { const p = pen(CREAM, 1.2, 0.6), s = 5 * sin(t * 6 + x), d = abs(g) < 0.12 ? 0.12 * (g < 0 ? -1 : 1) : g; ln(p, x, y, x, y - 46 * k); fill(ctx, c, [[x, y - 46 * k], [x + 46 * k * d, y - 38 * k + s * abs(d) + 26 * (1 - abs(d))], [x, y - 24 * k]]); };

export function drawFairBack(R, v, F, W) {
  if (v.x0 > -500) return;
  const { ctx } = R, t = R.t, g = W.gale(), B = [];
  if (inV(v, -5460, -1300)) grade(ctx, v, t);
  if (inV(v, -9000, -5700)) fair(ctx, R, v, F, W, t, g, B);
  if (inV(v, -5600, -4300)) street(ctx, v, t, g, B);
  if (inV(v, -4500, -2800)) depot(ctx, R, v, F, W, t, g, B);
  if (inV(v, -3000, -640)) road(ctx, v, t, g, W);
  spill(ctx); bulbs(ctx, B, t);
}

// behind the town, the railway's other line on its bank, and a long freight going by on it with its lamp lit
function grade(ctx, v, t) {
  const y = x => -248 + 250 * ss(-3300, -1350, x), a = max(v.x0, -5450), b = min(v.x1, -1350), p = pen('#ffb870', -1.1, 0.3); ctx.fillStyle = '#2a150c'; ctx.beginPath(); ctx.moveTo(a, 140); for (let x = a; ; x = min(b, x + 60)) { ctx.lineTo(x, y(x)); x === a ? p.moveTo(x, y(x)) : p.lineTo(x, y(x)); if (x >= b) break; } ctx.lineTo(b, 140); ctx.fill();
  const X = -5300 + (t * 170) % 7200; for (let i = 0; i < 22; i++) { const x = X - i * 88; if (x < -5440 || x > -1500 || !inV(v, x - 90, x + 90)) continue; const Y = y(x), h = i ? [40, 40, 22, 40, 34][i % 5] : 46; ctx.fillStyle = i ? '#3a1c10' : '#180c08'; ctx.fillRect(x - 40, Y - h - 5, 80, h); ln(p, x - 40, Y - h - 5, x + 40, Y - h - 5); ctx.fillStyle = '#120806'; ctx.fillRect(x - 32, Y - 6, 14, 6); ctx.fillRect(x + 18, Y - 6, 14, 6); if (!i) { ctx.globalCompositeOperation = 'lighter'; halo(ctx, x + 42, Y - 30, 70, '#ffe0a0', 0.7); ctx.globalCompositeOperation = 'source-over'; for (let k = 0; k < 9; k++) { const u = (k + (t * 1.6) % 1) / 9; ctx.fillStyle = `rgba(190,140,100,${0.2 * (1 - u)})`; ctx.beginPath(); ctx.arc(x + 20 - 420 * u, Y - 60 - 70 * u, 12 + 34 * u, 0, PI * 2); ctx.fill(); } } }
}

function fair(ctx, R, v, F, W, t, g, B) {
  // ---- behind it: more canvas, dim, and the field of parked cars
  for (const [x, w, h] of [[-8620, 300, 210], [-7980, 260, 250], [-7020, 300, 230], [-6560, 260, 260], [-5960, 220, 180]]) if (inV(v, x - w, x + w)) {
    fill(ctx, '#2a160e', [[x - w / 2, 4], [x - w / 2, -h * 0.45], [x, -h], [x + w / 2, -h * 0.45], [x + w / 2, 4]]); const p = pen('#ffb870', -1.1, 0.22); go(p, [[x - w / 2, 4], [x - w / 2, -h * 0.45], [x, -h], [x + w / 2, -h * 0.45], [x + w / 2, 4]]); for (let k = -2; k <= 2; k++) ln(p, x, -h, x + k * w * 0.2, -h * 0.4);
    ctx.globalCompositeOperation = 'lighter'; halo(ctx, x, -h * 0.25, w * 0.6, '#ff9a4a', 0.16); ctx.globalCompositeOperation = 'source-over';
  }
  if (inV(v, -9000, -8560)) { car(ctx, -8880, fairY(-8880), 1, '#3a2a22', 0, 0, false); person(ctx, -8640, fairY(-8640), 1, 1, t * 5, { c: '#6a3a30', d: 1, hat: 3 }); person(ctx, -8672, fairY(-8672), 0.62, 1, t * 7, { c: '#38606a', hat: 0 }); }
  // ---- the way in: an arch of lamps
  if (inV(v, -8620, -8260)) {
    const x0 = -8560, x1 = -8320, p = pen(WOOD, 1.1, 0.8); for (const x of [x0, x1]) face(ctx, '#3a1c10', p, R4(x - 9, -262, 18, 266 + (x === x0 ? -20 : 0)));
    const b = []; for (let k = 0; k <= 12; k++) { const u = k / 12; b.push([x0 - 26 + (x1 - x0 + 52) * u, -262 - 74 * sin(u * PI)]); } const c = b.map(([x, y]) => [x, y + 62]).reverse(); face(ctx, '#6a1e14', pen(GOLD, 1.3, 0.9), [...b, ...c]);
    ctx.save(); ctx.translate((x0 + x1) / 2, -294); say(ctx, 'COUNTY FAIR', 0, 0, 33, '#ffe9b8'); ctx.restore(); for (let k = 0; k <= 12; k++) B.push([b[k][0], b[k][1], 3.4, k & 1 ? '#ffd27a' : '#ffe9b0', k - floor(t * 6)]); say(ctx, 'LAST NIGHT', (x0 + x1) / 2, -212, 15, '#ffb870');
    // the ticket box
    face(ctx, '#4a2416', pen(WOOD, 1, 0.7), R4(-8534, -112, 62, 100)); ctx.fillStyle = 'rgba(255,206,120,0.75)'; ctx.fillRect(-8526, -98, 46, 38); person(ctx, -8504, -50, 0.62, 1, 0, { c: '#8a5a4a', d: 1 }); face(ctx, '#5a2c1a', pen(WOOD, 1, 0.7), R4(-8536, -58, 66, 50)); say(ctx, '5¢', -8503, -34, 20, '#ffe0a0');
  }
  // ---- the photographer: a man on a hopper as big as a horse, ten cents
  if (inV(v, -6720, -6560)) {
    ctx.save(); ctx.translate(1618, 0); const q0 = bag; bag = new Map(); const pp = pen(WOOD, 1, 0.75); face(ctx, '#2c4a52', pp, R4(-8318, -140, 116, 118)); fill(ctx, '#8a6a30', [[-8318, -22], [-8318, -52], [-8260, -64], [-8202, -50], [-8202, -22]]); ln(pp, -8318, -22, -8322, 0); ln(pp, -8202, -22, -8198, 0);
    drawFigure(ctx, { x: -8262, y: -34, s: 1.05, f: 1, dye: '#a8c860', pose: 'stand', phase: 0, look: 0, alpha: 0.95 }, R.z); person(ctx, -8270, -62, 0.6, 1, 0, { c: '#4a5a80', hat: 2, arm: 2 }); say(ctx, 'YOUR PICTURE · 10¢', -8260, -154, 12, '#ffe0a0'); spill(ctx); bag = q0; ctx.restore();
  }
  // ---- the high striker: the board, its marks, the bell, and the man with the mallet
  if (inV(v, STRIKE.x - 200, STRIKE.x + 120)) {
    const { x, bell } = STRIKE, S = F.strike, p = pen(GOLD, 1.2, 0.85); face(ctx, '#5a1c12', p, [[x - 20, 0], [x - 14, bell + 20], [x + 14, bell + 20], [x + 20, 0]]); face(ctx, '#e8d0a0', pen(CREAM, 0.9, 0.7), [[x - 5, -30], [x - 4, bell + 40], [x + 4, bell + 40], [x + 5, -30]]);
    const mk = ['TRY AGAIN', 'WEAKLING', 'FARM HAND', 'STRONG MAN', 'OX', 'TORNADO']; for (let k = 0; k < 6; k++) { const y = -90 - k * 86; ln(p, x - 16, y, x + 16, y); ctx.textAlign = 'left'; ctx.font = '700 13px Georgia, serif'; ctx.textBaseline = 'middle'; ctx.fillStyle = S.puck > (k + 0.6) / 6.6 ? '#fff4c8' : 'rgba(255,206,140,0.6)'; ctx.fillText(mk[k], x + 24, y); }
    const ry = -26 + (bell + 60) * S.puck; face(ctx, '#c83a24', pen(ROSE, 1.2, 0.9), R4(x - 11, ry - 8, 22, 15));
    const sw = S.ring < 1.5 ? 0.35 * sin(S.ring * 34) * (1 - S.ring / 1.5) : 0; ctx.save(); ctx.translate(x, bell - 6); ctx.rotate(sw); ctx.fillStyle = '#e8a838'; ctx.beginPath(); ctx.moveTo(-32, 22); ctx.quadraticCurveTo(-26, -24, 0, -26); ctx.quadraticCurveTo(26, -24, 32, 22); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#fff4d0'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    ctx.globalCompositeOperation = 'lighter'; halo(ctx, x, bell, 130 + (S.ring < 1.5 ? 90 * (1.5 - S.ring) : 0), '#ffd27a', 0.4); ctx.globalCompositeOperation = 'source-over'; for (let k = 0; k < 13; k++) for (const s of [-1, 1]) B.push([x + s * 21, -40 - k * 43, 2.4, '#ffd27a', k - floor(t * 8)]);
    // the plate he hits; the man himself, stripes and moustache
    face(ctx, '#3a2010', pen(WOOD, 1.2, 0.9), [[x - 58, 2], [x - 48, -14], [x + 48, -14], [x + 58, 2]]); go(pen('#fff0c0', 2, 1), [[x - 48, -14], [x + 48, -14]]);
    const X = x - 96, u = S.st === 'swing' ? ss(0.06, 0.3, S.t) : S.st === 'up' ? 1 : S.st === 'down' ? 1 - ss(0.4, 1.2, S.t) : 0, A = -2.35 + 2.5 * u + 0.05 * sin(t * 1.6) * (1 - u); ctx.save(); ctx.translate(X, 0); const e = new Path2D();
    ctx.strokeStyle = '#1c1210'; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath(); ln(ctx, -6, -48, -16, -3); ln(ctx, 8, -48, 20, -3); ctx.stroke(); const tor = [[-22, -100], [22, -100], [14, -44], [-14, -44]]; fill(ctx, '#d8c090', tor); ctx.save(); ctx.beginPath(); go(ctx, tor, true); ctx.clip(); ctx.fillStyle = '#a82a20'; for (let y = -98; y < -44; y += 13) ctx.fillRect(-24, y, 48, 6); ctx.restore(); go(e, tor, true); ctx.fillStyle = '#a8683c'; ctx.beginPath(); ctx.arc(4, -115, 12, 0, PI * 2); ctx.fill(); e.moveTo(16, -115); e.arc(4, -115, 12, 0, PI * 2); ctx.strokeStyle = '#1a0c06'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(4, -110); ctx.quadraticCurveTo(12, -106, 19, -112); ctx.stroke();
    const hx = 4 + cos(A) * 46, hy = -88 + sin(A) * 46, tx = 4 + cos(A) * 98, ty = -88 + sin(A) * 98; ctx.strokeStyle = '#a8683c'; ctx.lineWidth = 8; ctx.beginPath(); ln(ctx, -12, -94, hx, hy); ln(ctx, 16, -94, hx, hy); ctx.stroke(); ctx.strokeStyle = '#c89050'; ctx.lineWidth = 5; ctx.beginPath(); ln(ctx, hx - cos(A) * 12, hy - sin(A) * 12, tx, ty); ctx.stroke(); ctx.save(); ctx.translate(tx, ty); ctx.rotate(A); fill(ctx, '#7a4a24', R4(-10, -20, 22, 40)); ctx.strokeStyle = '#ffd8a0'; ctx.lineWidth = 1.3; ctx.strokeRect(-10, -20, 22, 40); ctx.restore(); ctx.strokeStyle = 'rgba(255,220,160,0.75)'; ctx.lineWidth = 1.2; ctx.stroke(e); ctx.restore();
    for (const [dx, f, o] of [[-168, 1, { c: '#7a3a4a', d: 1, hat: 3 }], [-206, 1, { c: '#4a5a40', hat: 1 }], [86, -1, { c: '#6a5a78', hat: 2, arm: S.ring < 2 ? 2 : 0 }]]) person(ctx, x + dx, 0, 1, f, 0, o);
  }
  // ---- the big top: striped canvas, lit from inside, and what is inside thrown on it
  if (inV(v, -7920, -7060)) {
    const [a, k1, m, k2, b] = TOP, wall = [[a[0] + 26, 4], [a[0] + 14, a[1] + 10], [b[0] - 14, b[1] + 10], [b[0] - 26, 4]], roof = TOP, gr = ctx.createLinearGradient(0, -200, 0, 0); gr.addColorStop(0, '#c8843c'); gr.addColorStop(1, '#8a4a20'); ctx.fillStyle = gr; ctx.beginPath(); go(ctx, wall, true); ctx.fill();
    ctx.save(); ctx.beginPath(); go(ctx, wall, true); ctx.clip(); ctx.fillStyle = 'rgba(150,30,18,0.5)'; for (let x = a[0]; x < b[0]; x += 68) ctx.fillRect(x, -200, 34, 210);
    ctx.globalCompositeOperation = 'lighter'; halo(ctx, -7490, -90, 330, '#ffb04a', 0.55); ctx.globalCompositeOperation = 'source-over';
    // shadows: an elephant on a drum, one on a rope, the ring's crowd
    ctx.fillStyle = 'rgba(40,12,8,0.82)'; const ex = -7560 + 26 * sin(t * 0.4), n = 0.14 * sin(t * 1.1), q = new Path2D(); q.ellipse(ex, -92, 58, 40, 0, 0, PI * 2); q.ellipse(ex + 60, -112, 27, 28, 0, 0, PI * 2); q.rect(ex - 46, -80, 21, 74); q.rect(ex - 14, -76, 19, 70); q.rect(ex + 20, -80, 21, 74); ctx.fill(q); ctx.beginPath(); ctx.ellipse(ex + 44, -112, 21, 27, n, 0, PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(40,12,8,0.82)'; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(ex + 84, -108); ctx.quadraticCurveTo(ex + 104, -84, ex + 100 + 14 * sin(t * 1.4), -56 - 34 * max(0, sin(t * 0.7))); ctx.stroke(); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(ex - 56, -100); ctx.lineTo(ex - 72, -70 + 6 * sin(t * 2)); ctx.stroke();
    const rx = -7380 + 60 * sin(t * 0.5); ctx.lineWidth = 1.5; ctx.beginPath(); ln(ctx, -7470, -128, -7200, -128); ctx.stroke(); ctx.lineWidth = 5; ctx.beginPath(); ln(ctx, rx, -160, rx, -140); ln(ctx, rx, -140, rx - 5, -128); ln(ctx, rx, -140, rx + 5, -128); ln(ctx, rx - 22, -156 + 4 * sin(t * 3), rx + 22, -156 - 4 * sin(t * 3)); ctx.arc(rx, -169, 6, 0, PI * 2); ctx.stroke(); ctx.beginPath(); for (let x = -7790; x < -7180; x += 25) { ctx.moveTo(x + 10, -18); ctx.arc(x, -18 - 5 * hash(x), 10, 0, PI * 2); } ctx.fill(); ctx.restore();
    fill(ctx, '#7a2014', [...roof, [b[0], b[1] + 26], [a[0], a[1] + 26]]); ctx.save(); ctx.beginPath(); go(ctx, [...roof, [b[0], b[1] + 26], [a[0], a[1] + 26]], true); ctx.clip(); ctx.fillStyle = '#c89a60'; const st = (kx, ky, x0, x1) => { for (let k = 0, n = 8; k < n; k += 2) { const u = k / n, w = (k + 1) / n; ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(x0 + (x1 - x0) * u, -160); ctx.lineTo(x0 + (x1 - x0) * w, -160); ctx.fill(); } }; st(k1[0], k1[1], a[0], m[0]); st(k2[0], k2[1], m[0], b[0]); const sh = ctx.createLinearGradient(0, -390, 0, -170); sh.addColorStop(0, 'rgba(30,8,4,0.55)'); sh.addColorStop(1, 'rgba(255,170,80,0.12)'); ctx.fillStyle = sh; ctx.fillRect(a[0], -400, b[0] - a[0], 240); ctx.restore();
    const sc = pen(CREAM, 1, 0.75); for (let x = a[0]; x < b[0] - 4; x += 34) { sc.moveTo(x, a[1] + 14); sc.quadraticCurveTo(x + 17, a[1] + 40, x + 34, a[1] + 14); } for (const [x, y] of [k1, k2]) flag(ctx, x, y, g, t, '#c83a24', 1.3); const dr = [[-7520, 4], [-7506, -118], [-7490, -140], [-7474, -118], [-7460, 4]]; go(pen(CREAM, 1, 0.7), dr); go(pen('#ffc890', -1.4, 0.5), [[a[0] + 6, a[1] + 12], [a[0] - 60, 0]]); go(pen('#ffc890', -1.4, 0.5), [[b[0] - 6, b[1] + 12], [b[0] + 60, 0]]);
    for (let i = 0; i <= 4; i++) { const [x, y] = roof[i]; B.push([x, y - 4, 3.6, '#ffd27a', i]); } face(ctx, '#3a0e0a', pen(GOLD, 1.1, 0.9), R4(-7600, -268, 220, 34)); say(ctx, 'ONE SHOW · THE LAST', -7490, -250, 17, '#fff0c8');
  }
  // ---- strings of lamps down the midway
  const line = pen('#ffdca0', -1.3, 0.6); for (const [a, b, sag, f] of [[[-8320, -240], [-8140, -330], 40, 0], [[-8100, -330], [-7830, -200], 60, 1], [[-7150, -200], [-7076, -214], 12, 0], [[-6724, -214], [-6560, -250], 34, 0], [[-6560, -250], [-6300, -210], 44, 1], [[-6160, -210], [-5930, -250], 40, 0], [[-5930, -250], [-5700, -300], 40, 1]]) if (inV(v, a[0] - 40, b[0] + 40)) strand(ctx, a, b, sag, g, t, B, line, f);
  for (const x of [-6560, -5930]) if (inV(v, x - 60, x + 60)) { ln(pen(WOOD, 1.6, 0.7), x, fairY(x), x, -262); flag(ctx, x, -258, g, t, '#2f6a78'); }
  // ---- the carousel: it turns; the far horses behind the pole, the near before it
  if (inV(v, RIDE.x - 240, RIDE.x + 240)) {
    const { x, w, eave, peak } = RIDE; fill(ctx, '#3c1a14', R4(x - w + 16, eave, w * 2 - 32, -eave)); ctx.globalCompositeOperation = 'lighter'; halo(ctx, x, -120, 260, '#ffb860', 0.5); ctx.globalCompositeOperation = 'source-over';
    face(ctx, '#8a5a2a', pen(GOLD, 1, 0.7), R4(x - 30, eave, 60, -eave - 14)); for (let k = 0; k < 3; k++) { ctx.fillStyle = ['#9ae0e8', '#ffd8a0', '#e8a0a0'][k]; ctx.globalAlpha = 0.5 + 0.3 * sin(t * 2 + k * 2); ctx.fillRect(x - 22 + k * 16, eave + 24, 12, 120); ctx.globalAlpha = 1; }
    const H = []; for (let i = 0; i < 10; i++) { const a = t * 0.62 + i * PI / 5; H.push([cos(a), i, a]); } H.sort((p, q) => p[0] - q[0]);
    for (const [c, i, a] of H) { const X = x + sin(a) * (w - 38), y = -44 + 10 * c + 13 * sin(t * 2.2 + i * 1.9), k = 0.72 + 0.16 * c, near = c > 0; const po = pen(near ? GOLD : '#b08040', near ? 1.3 : -1.2, near ? 0.9 : 0.6); ln(po, X, eave + 10, X, -10 + 8 * c); horse(ctx, X, y, c >= 0 ? k : -k, near ? ['#e8dcc0', '#7a3a24', '#3a4a5a', '#d8a850', '#a8a0a8'][i % 5] : '#5a3826', near ? 1 : 0.8, ['#c83a24', '#2f8a98', '#e8b040'][i % 3]); if (near && i % 3 === 0) person(ctx, X, y - 0, 0.5, 1, 0, { c: ['#c86a5a', '#5a7a9a', '#d8b060'][i % 3 ? 1 : (i / 3 | 0) % 3], d: 1, hat: 0, arm: 1 }); }
    face(ctx, '#5a2818', pen(GOLD, 1.1, 0.85), [[x - w + 4, 2], [x - w + 14, -18], [x + w - 14, -18], [x + w - 4, 2]]);
    const cp = [[x - w, eave], [x, peak], [x + w, eave]]; for (let k = 0; k < 12; k++) { fill(ctx, k & 1 ? '#d0a468' : '#8a2a1c', [[x, peak], [x - w + k * w / 6, eave], [x - w + (k + 1) * w / 6, eave]]); } const e = pen(CREAM, 1.1, 0.85); for (let k = 0; k < 12; k++) { const X = x - w + k * w / 6; fill(ctx, k & 1 ? '#8a2a1c' : '#d0a468', [[X, eave], [X + w / 6, eave], [X + w / 12, eave + 27]]); e.moveTo(X, eave); e.lineTo(X + w / 12, eave + 27); e.lineTo(X + w / 6, eave); B.push([X + w / 12, eave + 30, 2.8, k & 1 ? '#ff9a6a' : '#ffd27a', k + floor(t * 5)]); } flag(ctx, x, peak, g, t, '#e8b040', 1.1); go(e, cp);
  }
  // ---- the great wheel
  if (inV(v, WHEEL.x - 560, WHEEL.x + 560)) {
    const { x, y, R: r, n } = WHEEL, a0 = 2 * PI * W.clk() / WHEEL.T, p = pen('#ffb880', -1.3, 0.55), q = pen(GOLD, 1.4, 0.85);
    ctx.globalCompositeOperation = 'lighter'; halo(ctx, x, y, 620, '#ff9a4a', 0.2); ctx.globalCompositeOperation = 'source-over';
    for (const k of [r - 12, r - 58]) { q.moveTo(x + k, y); q.arc(x, y, k, 0, PI * 2); }
    for (let i = 0; i < n * 2; i++) { const a = a0 + i * PI / n, s = sin(a), c = -cos(a); ln(p, x + s * 26, y + c * 26, x + s * (r - 12), y + c * (r - 12)); const b = a + PI / n; ln(p, x + s * (r - 58), y + c * (r - 58), x + sin(b) * (r - 12), y - cos(b) * (r - 12)); B.push([x + s * (r - 12), y + c * (r - 12), 3.6, i & 1 ? '#ff9a6a' : '#ffe08a', i + floor(t * 6)]); if (!(i & 1)) for (const f of [0.4, 0.66]) B.push([x + s * r * f, y + c * r * f, 2.8, '#ffd27a', i + f * 30 - floor(t * 8)]); }
    const A = pen(WOOD, 2.2, 0.85); for (const s of [-1, 1]) { ln(A, x, y, x + s * 210, 2); ln(A, x + s * 104, -270, x, -200); ln(A, x + s * 156, -135, x - s * 52 * 0, -200); } ln(A, x - 104, -270, x + 104, -270); face(ctx, '#6a1e14', pen(GOLD, 1.4, 0.9), Array.from({ length: 12 }, (_, i) => [x + 34 * sin(i * PI / 6), y + 34 * cos(i * PI / 6)]));
    // its foot: the gate, the man at the lever, those waiting
    face(ctx, '#4a2416', pen(WOOD, 1, 0.8), R4(x - 46, -58, 92, 60)); say(ctx, 'RIDE 5¢', x, -30, 19, '#ffe0a0'); person(ctx, x + 84, 0, 1, -1, 0, { c: '#5a4a3a', hat: 1, arm: 1 }); [[-250, { c: '#8a3a40', d: 1, hat: 3 }], [-286, { c: '#3a5060', hat: 1 }], [-318, { c: '#c89a50', d: 1 }]].forEach(([d, o], i) => person(ctx, x + d, 0, i === 2 ? 0.66 : 1, 1, 0, o));
  }
  if (inV(v, -6800, -6500)) { person(ctx, -6566, 0, 1, -1, 0, { c: '#6a7a4a', hat: 2, arm: 1 }); const e = pen(CREAM, 1, 0.8); face(ctx, '#2a1a14', e, R4(-6612, -84, 24, 18)); go(e, [[-6614, 0], [-6600, -66], [-6586, 0]]); }
  // a child on the way out, and a balloon that has got away
  if (inV(v, -6000, -5600)) { person(ctx, -5860, fairY(-5860), 0.66, 1, 0, { c: '#c85a4a', d: 1, arm: 2 }); person(ctx, -5826, fairY(-5826), 1, -1, 0, { c: '#4a4a60', hat: 1 }); const u = (t % 14) / 14, bx = -5850 + 120 * sin(t * 0.5) * u + 60 * g * u, by = -200 - 620 * u; ctx.globalAlpha = min(1, 6 * (1 - u)); ctx.fillStyle = '#d83a2a'; ctx.beginPath(); ctx.ellipse(bx, by, 15, 19, 0, 0, PI * 2); ctx.fill(); ctx.strokeStyle = '#ffd0b0'; ctx.lineWidth = 1.3; ctx.stroke(); ctx.beginPath(); ctx.moveTo(bx, by + 19); ctx.quadraticCurveTo(bx + 6 * sin(t * 2), by + 40, bx - 3, by + 62); ctx.stroke(); ctx.globalAlpha = 1; }
}

// a shop: its body in boards, its false front, its windows. k: what the windows are
function shop(ctx, x0, x1, top, col, t, o = {}) {
  const w = x1 - x0, e = pen(CREAM, 1, 0.7), b = pen('#ffc890', -1, 0.2); fill(ctx, col, R4(x0, top, w, ST - top)); go(e, [[x0, ST], [x0, top], [x1, top], [x1, ST]]); for (let y = top + 34; y < ST - 6; y += 15) ln(b, x0 + 2, y, x1 - 2, y);
  face(ctx, o.trim || '#5a3420', e, [[x0 - 8, top], [x1 + 8, top], [x1 + 4, top + 22], [x0 - 4, top + 22]]); for (let x = x0 + 8; x < x1 - 8; x += 20) { ctx.fillStyle = 'rgba(255,214,150,0.28)'; ctx.fillRect(x, top + 6, 8, 12); }
  for (const [x, y, W, h, on] of o.win || []) { ctx.fillStyle = on ? `rgba(255,196,104,${0.74 + 0.07 * sin(t * 2 + x)})` : '#1a1010'; ctx.fillRect(x, y, W, h); if (on) { ctx.globalCompositeOperation = 'lighter'; halo(ctx, x + W / 2, y + h / 2, max(W, h) * 1.2, '#ffb050', 0.34); ctx.globalCompositeOperation = 'source-over'; } go(e, R4(x, y, W, h), true); ln(e, x + W / 2, y, x + W / 2, y + h); ln(e, x, y + h / 2, x + W, y + h / 2); }
}
function street(ctx, v, t, g, B) {
  // ---- behind: the roofs of the rest of the town, its one steeple
  for (const [x, w, h] of [[-5560, 150, 210], [-5250, 200, 560], [-4900, 150, 330], [-4420, 160, 360]]) if (inV(v, x, x + w)) { fill(ctx, '#20110b', [[x, ST], [x, ST - h * 0.7], [x + w / 2, ST - h], [x + w, ST - h * 0.7], [x + w, ST]]); go(pen('#ffb870', -1.1, 0.25), [[x, ST - h * 0.7], [x + w / 2, ST - h], [x + w, ST - h * 0.7]]); }
  if (inV(v, HOTEL[0] - 60, HOTEL[1] + 60)) {
    const [x0, x1, h] = HOTEL, win = []; for (const y of [-600, -455]) for (let k = 0; k < 4; k++) win.push([x0 + 24 + k * 64, y + (y === -600 ? 26 : 14), 36, 66, hash(k + y) > 0.35]); win.push([x0 + 20, -304, 62, 66, 1], [x1 - 84, -304, 62, 66, 1]);
    shop(ctx, x0, x1, -h, '#5a3a28', t, { win, trim: '#7a4428' }); const p = pen(WOOD, 1.1, 0.8); for (const y of [-480, -338]) { face(ctx, '#3a2014', p, R4(x0 - (y === -338 ? 34 : 24), y, x1 - x0 + 54, 12)); } for (let x = x0 - 18; x < x1 + 12; x += 98) { ln(p, x, -326, x, ST); ln(p, x, -468, x, -338); } for (let x = x0 - 20; x < x1 + 10; x += 14) ln(pen('#ffd8a0', -1, 0.4), x, -372, x, -338); ln(p, x0 - 22, -372, x1 + 12, -372);
    face(ctx, '#2a1410', p, R4(x0 + 118, -314, 48, 104)); say(ctx, 'PRAIRIE HOTEL', (x0 + x1) / 2, -h + 38, 25, '#ffe6b4'); for (const [x, o] of [[x0 + 100, { c: '#4a3a50', hat: 1 }], [x0 + 196, { c: '#7a5a3a', hat: 2 }]]) person(ctx, x, ST, 1, x > x0 + 150 ? -1 : 1, 0, o);
  }
  if (inV(v, CAFE[0] - 40, CAFE[1] + 40)) { const [x0, x1, h] = CAFE; shop(ctx, x0, x1, -h, '#3e4a48', t, { win: [[x0 + 16, -310, 92, 62, 1]], trim: '#8a5a30' }); face(ctx, '#2a1410', pen(WOOD, 1, 0.8), R4(x1 - 54, -300, 36, 90)); say(ctx, 'EATS', (x0 + x1) / 2, -408, 36, '#ffd890'); const p = pen(CREAM, 1, 0.8); for (let k = 0; k < 6; k++) { const X = x0 + 8 + k * 19, s = 4 * g; fill(ctx, k & 1 ? '#c8a878' : '#8a2a1c', [[X, -342], [X + 19, -342], [X + 19 + s, -316], [X + s, -316]]); } go(p, [[x0 + 8, -342], [x0 + 122, -342]]); }
  if (inV(v, RIALTO[0] - 60, RIALTO[1] + 60)) {
    const [x0, x1, h] = RIALTO, m = (x0 + x1) / 2; shop(ctx, x0, x1, -h, '#4a2030', t, { win: [[x0 + 24, -470, 40, 76, 0], [x1 - 64, -470, 40, 76, 0]], trim: '#a06a2a' });
    face(ctx, '#6a1a1c', pen(GOLD, 1.4, 0.95), [[m - 34, -396], [m - 34, -h - 40], [m, -h - 66], [m + 34, -h - 40], [m + 34, -396]]); 'RIALTO'.split('').forEach((c, i) => { const y = -h - 22 + i * 32, on = (floor(t * 2.2) % 9) > i || floor(t * 2.2) % 9 > 6; say(ctx, c, m, y, 32, on ? '#fff0b8' : '#a8603a'); }); for (let k = 0; k < 7; k++) for (const s of [-1, 1]) B.push([m + s * 34, -h - 30 + k * 34, 2.8, '#ffd27a', k - floor(t * 7)]);
    const y = -345; face(ctx, '#2a1210', pen(GOLD, 1.3, 0.9), [[x0 - 26, y], [x1 + 26, y], [x1 + 14, y + 52], [x0 - 14, y + 52]]); ctx.fillStyle = 'rgba(255,232,180,0.9)'; ctx.fillRect(x0 + 2, y + 10, x1 - x0 - 4, 32); say(ctx, 'LAST PICTURE SHOW', m, y + 27, 24, '#3a1410', 800); for (let k = 0; k <= 16; k++) B.push([x0 - 20 + k * (x1 - x0 + 40) / 16, y + 54, 2.8, k & 1 ? '#ffe9b0' : '#ffb060', k + floor(t * 9)]);
    ctx.globalCompositeOperation = 'lighter'; halo(ctx, m, -270, 230, '#ffc070', 0.4); ctx.globalCompositeOperation = 'source-over'; face(ctx, '#5a2c1a', pen(WOOD, 1, 0.8), R4(m - 26, -286, 52, 76)); ctx.fillStyle = 'rgba(255,214,140,0.8)'; ctx.fillRect(m - 18, -278, 36, 28); for (const x of [x0 + 26, x1 - 62]) { face(ctx, '#1c2a34', pen(CREAM, 1, 0.7), R4(x, -286, 38, 56)); }
    spill(ctx); drawFigure(ctx, { x: x0 + 44, y: -236, s: 0.32, f: 1, dye: '#c8e070', pose: 'stand', phase: 0, look: 1, alpha: 0.9 }, 1.2); fill(ctx, '#c83a24', [[x1 - 58, -240], [x1 - 42, -276], [x1 - 28, -240]]); person(ctx, x1 - 8, ST, 1, -1, 0, { c: '#8a6a40', d: 1, hat: 3 }); person(ctx, x1 + 22, ST, 1, -1, 0, { c: '#38404a', hat: 1 });
  }
  if (inV(v, BANK[0] - 40, BANK[1] + 40)) { const [x0, x1, h] = BANK; shop(ctx, x0, x1, -h, '#5a5048', t, { win: [[x0 + 20, -330, 42, 80, 0], [x1 - 62, -330, 42, 80, 0]], trim: '#6a6058' }); const p = pen(WOOD, 1.4, 0.8); for (const x of [x0 + 41, x1 - 41]) { ln(p, x - 30, -322, x + 30, -262); ln(p, x - 30, -262, x + 30, -322); ln(p, x - 30, -292, x + 30, -290); } face(ctx, '#2a2420', pen(CREAM, 1, 0.6), R4((x0 + x1) / 2 - 17, -306, 34, 96)); say(ctx, 'BANK', (x0 + x1) / 2, -416, 31, '#c8b8a0'); say(ctx, 'CLOSED', (x0 + x1) / 2, -262, 10, '#ffb890'); }
  // ---- street lamps, wires, cars at the kerb; a family with all it has on a truck
  for (const x of [-5470, -5100, -4540, -4300]) if (inV(v, x - 160, x + 160)) { const p = pen(IRON, 1.3, 0.75); ln(p, x, ST, x, ST - 168); ln(p, x - 8, ST, x + 8, ST); ctx.globalCompositeOperation = 'lighter'; halo(ctx, x, ST - 178, 130, '#ffd08a', 0.5); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#fff2cc'; ctx.beginPath(); ctx.arc(x, ST - 178, 10, 0, PI * 2); ctx.fill(); }
  spill(ctx);
  if (inV(v, -5400, -5100)) { car(ctx, -5250 - 0, ST, 1, '#2c3a40', 0, 0, false); }
  if (inV(v, -4700, -4300)) { car(ctx, -4395, ST, 1, '#4a3a28', 1, 0, true); person(ctx, -4512, ST, 1, 1, 0, { c: '#7a5a48', d: 1, arm: 1 }); person(ctx, -4540, ST, 0.6, 1, 0, { c: '#5a6a50' }); }
}

function boxcar(ctx, x0, x1, name, t) {
  const y = ST - 136, e = pen(ROSE, 1, 0.75), k = pen('#ffb890', -1, 0.28), w = x1 - x0; fill(ctx, '#5a2418', R4(x0, y, w, 106)); go(e, R4(x0, y, w, 106), true); for (let x = x0 + 14; x < x1; x += 14) ln(k, x, y + 8, x, y + 104); go(e, [[x0 - 6, y], [x1 + 6, y], [x1, y + 8], [x0, y + 8]], true);
  const m = (x0 + x1) / 2; ctx.fillStyle = '#120806'; ctx.fillRect(m - 34, y + 14, 58, 88); go(e, R4(m - 34, y + 14, 58, 88), true); go(e, R4(m + 24, y + 14, 34, 88), true); say(ctx, name, x0 + 38, y + 42, 13, '#ffd8b0');
  wheels(ctx, [x0 + 26, x0 + 58, x1 - 58, x1 - 26], 15);
}
const wheels = (ctx, X, r) => { const p = pen(IRON, 1, 0.7); ctx.fillStyle = '#0c0a0c'; ctx.beginPath(); for (const x of X) { ctx.moveTo(x + r, ST - r); ctx.arc(x, ST - r, r, 0, PI * 2); p.moveTo(x + r, ST - r); p.arc(x, ST - r, r, 0, PI * 2); p.moveTo(x + 4, ST - r); p.arc(x, ST - r, 4, 0, PI * 2); } ctx.fill(); };
function depot(ctx, R, v, F, W, t, g, B) {
  // ---- the elevator: tin over cribbing, 700 up. Her sign is on the side of it
  if (inV(v, ELEV.x0 - 160, ELEV.x1 + 60)) {
    const { x0, x1, roof, head } = ELEV, e = pen(CREAM, 1.1, 0.75), k = pen('#ffdcb0', -1, 0.2), m = (x0 + x1) / 2; const gr = ctx.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, '#6a4a34'); gr.addColorStop(0.5, '#4a3226'); gr.addColorStop(1, '#2a1a14'); ctx.fillStyle = gr; ctx.fillRect(x0, roof, x1 - x0, ST - roof); go(e, R4(x0, roof, x1 - x0, ST - roof), true); for (let y = roof + 22; y < ST; y += 22) ln(k, x0, y, x1, y); for (let x = x0 + 41; x < x1; x += 41) ln(k, x, roof, x, ST);
    ctx.fillStyle = gr; ctx.fillRect(head[0], head[2], head[1] - head[0], roof - head[2]); go(e, R4(head[0], head[2], head[1] - head[0], roof - head[2]), true); go(e, [[head[0] - 8, head[2]], [head[1] + 8, head[2]]]); ctx.fillStyle = 'rgba(255,206,120,0.8)'; for (const X of [head[0] + 20, head[1] - 46]) ctx.fillRect(X, head[2] + 44, 26, 34);
    // the sign: painted, five of its lamps gone
    face(ctx, '#1c4a34', pen('#8affa8', 1.3, 0.85), R4(x0 + 18, -850, x1 - x0 - 36, 250)); fill(ctx, '#e8c050', [[m - 70, -650], [m, -790], [m + 70, -650]]); ctx.fillStyle = '#f0d880'; ctx.beginPath(); ctx.arc(m, -724, 62, 0, PI * 2); ctx.fill(); drawFigure(ctx, { x: m - 6, y: -672, s: 1.12, f: 1, dye: null, pose: 'stand', phase: 0, look: 0.8, alpha: 1 }, R.z); say(ctx, 'GREEN LADY', m, -826, 27, '#ffe9a0'); say(ctx, 'SEED CO.', m, -630, 27, '#ffe9a0');
    for (let i = 0; i < 12; i++) if (hash(i + 3) > 0.32) { const u = i / 11; B.push([x0 + 20 + u * (x1 - x0 - 40), -858, 3, '#ffe9b0', i * 0.1]); }
    say(ctx, 'FARMERS CO-OP', m, -540, 24, 'rgba(255,226,180,0.75)'); face(ctx, '#160c0a', e, R4(x0 + 60, -330, 116, 120)); person(ctx, x0 + 104, ST, 1, 1, 0, { c: '#5a6078', hat: 2 }); const sk = [[x0 + 142, ST], [x0 + 142, -240], [x0 + 168, -244], [x0 + 172, ST]]; face(ctx, '#b89868', pen(CREAM, 1, 0.8), sk);
    // the man-lift's belt and frame
    const L = pen(IRON, 1.2, 0.8); fill(ctx, 'rgba(20,12,10,0.75)', R4(LIFT.x - 36, LIFT.y1 - 26, 72, ST - LIFT.y1 + 26)); for (const X of [LIFT.x - 36, LIFT.x + 36]) ln(L, X, LIFT.y1 - 26, X, ST); for (let y = LIFT.y1 - 26; y < ST; y += 118) ln(L, LIFT.x - 36, y, LIFT.x + 36, y); ctx.fillStyle = '#3a2418'; ctx.fillRect(LIFT.x - 9, LIFT.y1 - 20, 18, ST - LIFT.y1 + 20); const o = (W.clk() * (LIFT.y0 - LIFT.y1) / LIFT.T) % 28, d = pen('#ffc890', -1.4, 0.5); for (let y = ST - o; y > LIFT.y1 - 16; y -= 28) { ln(d, LIFT.x - 8, y, LIFT.x, y - 8); ln(d, LIFT.x, y - 8, LIFT.x + 8, y); }
  }
  // ---- the water tower, and the freight under it
  if (inV(v, TANK.x - 160, TANK.x + 260)) { const { x, y, w } = TANK, e = pen(WOOD, 1.2, 0.8), cat = ST - 276; for (const s of [-1, 1]) { ln(e, x + s * 58, cat, x + s * 86, ST); ln(e, x + s * 74, ST - 130, x - s * 74, ST - 130); ln(e, x + s * 60, cat, x - s * 74, ST - 130); } face(ctx, '#4a2c18', e, R4(x - w, y + 40, w * 2, cat - y - 40)); const k = pen('#ffc890', -1, 0.3); for (let X = x - w + 13; X < x + w; X += 13) ln(k, X, y + 42, X, cat - 2); const h = pen(IRON, 1.1, 0.7); for (const f of [0.2, 0.5, 0.8]) ln(h, x - w, y + 40 + (cat - y - 40) * f, x + w, y + 40 + (cat - y - 40) * f); fill(ctx, '#5a3018', [[x - w - 8, y + 40], [x, y], [x + w + 8, y + 40]]); say(ctx, 'HOPE', x, y + 88, 34, '#ffe0a8'); say(ctx, 'POP. 412', x, y + 118, 14, '#e8b880'); go(h, [[x + w, cat - 20], [x + w + 66, cat + 16], [x + w + 74, cat + 60]]); const rx = x - w - 16; for (let Y = cat; Y < ST - 4; Y += 16) ln(k, rx - 6, Y, rx + 6, Y); ln(k, rx - 6, cat, rx - 6, ST); ln(k, rx + 6, cat, rx + 6, ST); }
  CARS.forEach(([a, b], i) => { if (inV(v, a - 20, b + 20)) { boxcar(ctx, a, b, ['A.T.S.F.', 'M.K.T.'][i], t); if (i) { person(ctx, (a + b) / 2 - 14, ST - 34, 0.62, 1, 0, { c: '#4a4038', hat: 1 }); person(ctx, (a + b) / 2 + 8, ST - 34, 0.62, -1, 0, { c: '#5a4a30', hat: 1 }); } else { ctx.globalCompositeOperation = 'lighter'; halo(ctx, a + 100, ST - 60, 60, '#ffb050', 0.3); ctx.globalCompositeOperation = 'source-over'; } } });
  if (inV(v, TENDER[0] - 40, LOCO[1] + 90)) {
    const e = pen(IRON, 1.2, 0.85), [a, b] = LOCO; face(ctx, '#171214', e, R4(TENDER[0], ST - 106, TENDER[1] - TENDER[0], 78)); ctx.fillStyle = '#0a0708'; ctx.beginPath(); for (let x = TENDER[0] + 10; x < TENDER[1] - 8; x += 13) ctx.arc(x, ST - 106, 9, PI, 0); ctx.fill(); say(ctx, '1910', (TENDER[0] + TENDER[1]) / 2, ST - 66, 20, '#ffd8a0'); wheels(ctx, [TENDER[0] + 24, TENDER[1] - 24], 16);
    face(ctx, '#1c1618', e, [[a, ST - 160], [a + 92, ST - 160], [a + 88, ST - 40], [a + 4, ST - 40]]); ctx.fillStyle = 'rgba(255,180,90,0.75)'; ctx.fillRect(a + 26, ST - 142, 40, 40); go(e, R4(a + 26, ST - 142, 40, 40), true); person(ctx, a + 46, ST - 64, 0.62, 1, 0, { c: '#38485a', hat: 1 }); face(ctx, '#171214', e, [[a + 88, ST - 118], [b - 8, ST - 118], [b, ST - 106], [b, ST - 52], [b - 8, ST - 42], [a + 88, ST - 42]]); for (let x = a + 130; x < b - 20; x += 44) ln(e, x, ST - 118, x, ST - 42);
    face(ctx, '#171214', e, [[b - 58, ST - 118], [b - 64, ST - 164], [b - 22, ST - 164], [b - 28, ST - 118]]); face(ctx, '#8a6428', pen(GOLD, 1, 0.8), [[a + 150, ST - 118], [a + 154, ST - 138], [a + 186, ST - 138], [a + 190, ST - 118]]); go(e, [[b, ST - 40], [b + 46, ST - 2], [b - 10, ST - 2]], true); wheels(ctx, [a + 40, a + 116, a + 170, a + 224], 25); wheels(ctx, [b - 40, b - 8], 13); const c = pen(CREAM, 1.6, 0.8); go(c, [[a + 40, ST - 18], [a + 224, ST - 18], [b - 40, ST - 34]]);
    ctx.globalCompositeOperation = 'lighter'; halo(ctx, b + 4, ST - 96, 100, '#ffe8b0', 0.75); const q = ctx.createLinearGradient(b, 0, b + 420, 0); q.addColorStop(0, 'rgba(255,228,170,0.3)'); q.addColorStop(1, 'rgba(255,228,170,0)'); ctx.fillStyle = q; ctx.beginPath(); go(ctx, [[b + 4, ST - 102], [b + 420, ST - 160], [b + 420, ST + 10], [b + 4, ST - 90]], true); ctx.fill(); halo(ctx, a + 46, ST - 116, 90, '#ff8a3a', 0.4); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#fff6da'; ctx.beginPath(); ctx.arc(b + 2, ST - 96, 9, 0, PI * 2); ctx.fill();
    for (let i = 0; i < 11; i++) { const u = (t * 0.16 + i / 11) % 1; ctx.fillStyle = `rgba(214,172,130,${0.22 * (1 - u)})`; ctx.beginPath(); ctx.arc(b - 43 + g * 260 * u * u, ST - 174 - 300 * u, 14 + 54 * u, 0, PI * 2); ctx.fill(); }
  }
  // ---- the depot, a platform with a trunk on it, one who is leaving
  if (inV(v, -3760, -3600)) { person(ctx, -3700, ST, 1, 1, 0, { c: '#6a4a58', d: 1, hat: 3 }); face(ctx, '#4a2a18', pen(WOOD, 1, 0.8), R4(-3682, ST - 28, 40, 28)); }
  // ---- the creek, dry: its cracks, a boat, a dock; the trestle over it
  if (inV(v, -3700, -2820)) {
    const e = pen(WOOD, 1.2, 0.8), k = pen('#e8b070', -1.1, 0.45); for (let x = -3580; x < -2920; x += 92) { const y = fairY(x) + 10, y2 = ST + 22; face(ctx, '#2c180e', e, [[x - 8, y2], [x + 8, y2], [x + 16, y], [x + 4, y]]); if (x < -2960) { ln(k, x + 8, y2 + 14, x + 92, fairY(x + 92) - 6); ln(k, x + 88, y2 + 14, x + 8, y - 8); } }
    face(ctx, '#34200f', e, R4(TRESTLE[0], ST + 6, TRESTLE[1] - TRESTLE[0], 18)); const tk = pen('#ffd8a0', -1, 0.4); for (let x = TRESTLE[0] + 6; x < TRESTLE[1]; x += 20) ln(tk, x, ST + 6, x, ST + 14);
    ctx.save(); ctx.translate(-3240, 88); ctx.rotate(-0.16); const bo = [[-62, -24], [-50, -4], [42, -4], [62, -28], [40, -18], [-44, -16]]; fill(ctx, '#6a4a30', bo); ctx.strokeStyle = 'rgba(255,224,180,0.8)'; ctx.lineWidth = 1.4; ctx.beginPath(); go(ctx, bo, true); ctx.stroke(); ctx.restore(); say(ctx, 'NO FISHING', -3380, 14, 11, '#ffe0a8'); go(k, R4(-3420, 4, 80, 20), true); ln(k, -3380, 24, -3380, 50);
  }
}

function mill(ctx, x, y, h, W, t, vane) {   // a farm's wind pump: lattice, wheel, vane
  const p = pen(IRON, 1.1, 0.75), k = pen('#a8d8e8', -1, 0.4), T = y - h; for (const s of [-1, 1]) ln(p, x + s * 46, y, x + s * 14, T); for (let i = 0; i < 5; i++) { const a = 46 - 32 * i / 5, b = 46 - 32 * (i + 1) / 5, y0 = y - h * i / 5, y1 = y - h * (i + 1) / 5; ln(k, x - a, y0, x + b, y1); ln(k, x + a, y0, x - b, y1); ln(k, x - b, y1, x + b, y1); }
  const hy = T - 76, a = 24 * W.drift(); ln(p, x, T, x, hy); fill(ctx, '#7a2418', [[x - vane * 12, hy - 4], [x - vane * 84, hy - 26], [x - vane * 84, hy + 18], [x - vane * 12, hy + 4]]); const q = pen(CREAM, 1.1, 0.8); q.moveTo(x + 54, hy); q.arc(x, hy, 54, 0, PI * 2); q.moveTo(x + 18, hy); q.arc(x, hy, 18, 0, PI * 2);
  ctx.fillStyle = 'rgba(190,170,150,0.42)'; for (let i = 0; i < 12; i++) { const c = a + i * PI / 6; ctx.beginPath(); ctx.moveTo(x + cos(c) * 18, hy + sin(c) * 18); ctx.lineTo(x + cos(c) * 54, hy + sin(c) * 54); ctx.lineTo(x + cos(c + 0.32) * 54, hy + sin(c + 0.32) * 54); ctx.fill(); }
}
function road(ctx, v, t, g, W) {
  // ---- telephone poles, their wires; the fence, drifted half under
  const y = x => fairY(x), w = pen('#ffd8a0', -1.1, 0.42), p = pen(WOOD, 1.2, 0.6); for (let i = 0; i < 6; i++) { const x = -2800 + i * 400, x2 = x + 400; if (!inV(v, x - 40, x2 + 40)) continue; const a = 5 * sin(i * 3); ln(p, x, y(x), x + a, y(x) - 300); ln(p, x - 34 + a, y(x) - 282, x + 34 + a, y(x) - 282); if (i < 5) for (const d of [-28, 28]) { w.moveTo(x + d, y(x) - 286); w.quadraticCurveTo((x + x2) / 2 + 26 * g, (y(x) + y(x2)) / 2 - 236, x2 + d, y(x2) - 286); } }
  const f = pen(WOOD, 1, 0.5); for (let x = -2800; x < -960; x += 78) if (inV(v, x, x + 80)) { const l = 8 * (hash(x) - 0.5), h = 54 - 22 * hash(x * 0.7); ln(f, x, y(x), x + l, y(x) - h); for (const k of [0.5, 0.85]) ln(w, x + l * k, y(x) - h * k, x + 78, y(x + 78) - 46 * k); }
  for (const [x, h] of MILLS) if (inV(v, x - 120, x + 120)) mill(ctx, x, y(x), h, W, t, g >= 0 ? max(0.2, g) : min(-0.2, g));
  // ---- drifts against things: a plough, a mailbox, a house with its door open, nobody in it
  if (inV(v, -2280, -1900)) { const x = -2100, b = y(x) + 6, e = pen('#d8a878', 1, 0.5); fill(ctx, '#2c1a12', [[x - 90, b], [x - 90, b - 100], [x, b - 158], [x + 96, b - 96], [x + 96, b]]); go(e, [[x - 90, b], [x - 90, b - 100], [x, b - 158], [x + 96, b - 96], [x + 96, b]]); ctx.fillStyle = '#0c0606'; ctx.fillRect(x - 24, b - 76, 34, 76); ctx.fillRect(x - 70, b - 80, 28, 30); go(e, R4(x - 70, b - 80, 28, 30), true); fill(ctx, '#7a5226', [[x - 150, b + 6], [x - 70, b - 46], [x + 10, b - 10], [x + 60, b + 6]]); }
  if (inV(v, -1800, -1560)) { const x = -1700, b = y(x), e = pen(IRON, 1.2, 0.7); go(e, [[x - 50, b - 46], [x - 10, b - 20], [x + 34, b - 16], [x + 46, b]]); e.moveTo(x + 20, b - 12); e.arc(x + 4, b - 12, 16, 0, PI * 2); fill(ctx, '#7a5226', [[x - 70, b + 5], [x - 10, b - 20], [x + 60, b + 5]]); }
  if (inV(v, -1000, -860)) { const x = -940, e = pen(CREAM, 1.1, 0.8); ln(e, x, 0, x, -56); face(ctx, '#7a5a44', e, [[x - 22, -56], [x - 22, -76], [x - 14, -84], [x + 22, -84], [x + 22, -56]]); fill(ctx, '#c83a24', R4(x + 12, -100, 12, 9)); }
  // ---- those who are going: a car with all of it tied on, a cart, on foot; all one way, and not yours
  { const X = -900 - (t * 62) % 2300; if (inV(v, X - 200, X + 200)) { ctx.save(); ctx.translate(X, y(X)); ctx.rotate(Math.atan2(y(X + 50) - y(X - 50), 100)); car(ctx, 0, 0, -1, '#3a3028', 1, -t * 3, true); ctx.restore(); } }
  { const X = -1100 - (t * 24) % 1700; [[0, 1, { c: '#5a4a3a', hat: 1 }], [46, 0.98, { c: '#7a4a48', d: 1, hat: 3 }], [84, 0.6, { c: '#4a6070' }]].forEach(([d, s, o], i) => { if (inV(v, X + d - 60, X + d + 60)) person(ctx, X + d, y(X + d), s, -1, t * 3.4 + i, o); }); }
}

export function drawFairMid(R, v, F, W) {
  if (v.x0 > -500) return;
  const { ctx } = R, t = R.t, g = W.gale(), top = pen('#fff0c0', 1.7, 0.95);
  // ---- what you stand on: the brightest line there is
  for (const p of F.decks) if (inV(v, p[0][0], p[p.length - 1][0])) go(top, p);
  // ---- the wheel's cars: a bench under a canopy, two to a car
  if (inV(v, WHEEL.x - 520, WHEEL.x + 520)) for (const q of F.cars) {
    const { x, y, a } = q.at(); if (!inV(v, x - 60, x + 60)) continue; ctx.save(); ctx.translate(x, y); ctx.rotate(a); const c = ['#a82c1e', '#2f7a88', '#c8902c'][q.i % 3];
    fill(ctx, '#120a08', [[-38, 40], [38, 40], [30, 74], [-30, 74]]); if (q.i % 4 !== 1) { person(ctx, -13, 78, 0.62, 1, 0, { c: '#8a4a40', d: 1, hat: 3 }); person(ctx, 14, 78, 0.62, -1, 0, { c: '#3a4a5a', hat: 1, arm: q.i % 3 === 0 ? 2 : 0 }); } fill(ctx, c, [[-40, 48], [40, 48], [30, 78], [-30, 78]]);
    const e = new Path2D(); go(e, [[-40, 48], [40, 48], [30, 78], [-30, 78]], true); ln(e, -36, 12, -36, 48); ln(e, 36, 12, 36, 48); for (let k = 0; k < 4; k++) { const X = -46 + k * 23; fill(ctx, k & 1 ? '#e0c08a' : c, [[X, 0], [X + 23, 0], [X + 23, 11], [X + 11.5, 19], [X, 11]]); } ctx.strokeStyle = 'rgba(255,226,170,0.85)'; ctx.lineWidth = 1.4; ctx.stroke(e); ctx.restore(); const s = cos(a) * 46, z = sin(a) * 46; ln(top, x - s, y - z, x + s, y + z);
  }
  // ---- the man-lift's steps
  if (inV(v, LIFT.x - 60, LIFT.x + 60)) for (const s of F.steps) { const { y } = s.at(); if (y > ST - 6) continue; fill(ctx, '#5a3820', R4(LIFT.x - 30, y, 60, 9)); ln(top, LIFT.x - 30, y, LIFT.x + 30, y); }
  // ---- the wind wagon: a farm cart, a mast, a sail made of flour sacks
  { const { x, y, a } = F.wagon.at(); if (inV(v, x - 260, x + 260)) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); const e = new Path2D(), r = x / 27, G = max(-1, min(1, g)), bl = 74 * G + 5 * sin(t * 5) * (0.3 + abs(G));
    ctx.strokeStyle = '#7a4a24'; ctx.lineWidth = 9; ctx.beginPath(); ln(ctx, 0, 0, 0, -262); ctx.stroke(); ln(e, -4, 0, -4, -262); ln(e, 4, 0, 4, -262);
    const sl = new Path2D(); sl.moveTo(-74, -240); sl.lineTo(74, -240); sl.quadraticCurveTo(74 + bl, -146, 82 + bl * 0.3, -58); sl.quadraticCurveTo(bl * 0.9, -40, -82 + bl * 0.3, -58); sl.quadraticCurveTo(-74 + bl, -146, -74, -240); ctx.fillStyle = 'rgba(214,176,120,0.93)'; ctx.fill(sl); ctx.save(); ctx.clip(sl); ctx.strokeStyle = 'rgba(110,60,30,0.6)'; ctx.lineWidth = 1.6; ctx.beginPath(); for (let k = 0; k < 4; k++) { ctx.moveTo(-90, -200 + k * 48); ctx.quadraticCurveTo(bl, -190 + k * 48, 160, -200 + k * 48); } for (const X of [-38, 6, 46]) { ctx.moveTo(X, -244); ctx.quadraticCurveTo(X + bl, -146, X + bl * 0.4, -40); } ctx.stroke(); say(ctx, 'FLOUR', -20 + bl * 0.6, -178, 24, 'rgba(150,40,24,0.75)'); say(ctx, '98 LBS', 34 + bl * 0.6, -106, 15, 'rgba(40,60,110,0.7)'); fill(ctx, '#7a8a5a', R4(-56 + bl * 0.6, -138, 34, 34)); ctx.restore(); glow(ctx, sl, CREAM, '#fff', 1.2, 0.8);
    ln(e, -78, -240, 78, -240); ln(e, -92, -4, -78, -240); ln(e, 92, -4, 78, -240); const bed = [[-92, 0], [92, 0], [84, 24], [-84, 24]]; fill(ctx, '#4a2a16', bed); go(e, bed, true); ln(e, -88, 12, 88, 12); ctx.strokeStyle = '#4a2a16'; ctx.lineWidth = 6; ctx.beginPath(); ln(ctx, 92, 16, 128, 30); ctx.stroke(); ln(e, 92, 14, 128, 28);
    ctx.fillStyle = '#0e0806'; for (const X of [-58, 58]) { ctx.beginPath(); ctx.arc(X, 35, 27, 0, PI * 2); ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1; e.moveTo(X + 27, 35); e.arc(X, 35, 27, 0, PI * 2); e.moveTo(X + 6, 35); e.arc(X, 35, 6, 0, PI * 2); for (let k = 0; k < 5; k++) { const b = r + k * PI / 5; ln(e, X - cos(b) * 26, 35 - sin(b) * 26, X + cos(b) * 26, 35 + sin(b) * 26); } }
    glow(ctx, e, WOOD, CREAM, 1.2, 0.85); const d = new Path2D(); ln(d, -92, 0, 92, 0); glow(ctx, d, '#fff0c0', '#fff', 2.2, 1); ctx.fillStyle = '#ffe0a0'; ctx.fillRect(-88, -24, 12, 16); ctx.globalCompositeOperation = 'lighter'; halo(ctx, -82, -16, 70, '#ffc070', 0.5); ctx.globalCompositeOperation = 'source-over'; ctx.restore();
    // the dust it throws up
    if (abs(g) > 0.2) for (let k = 0; k < 7; k++) { const u = (t * 1.3 + k / 7) % 1, X = x - Math.sign(g) * (70 + 170 * u); ctx.fillStyle = `rgba(210,160,100,${0.2 * (1 - u) * abs(g)})`; ctx.beginPath(); ctx.arc(X, fairY(X) - 8 - 26 * u, 9 + 24 * u, 0, PI * 2); ctx.fill(); }
  } }
  spill(ctx);
}
// the evening over the fair: rose and plum, going to the storm's ochre by the road
export function drawFairSky(R, Wd, Ht) {
  const k = 1 - ss(-6200, -2600, R.cam.x); if (k < 0.02) return;
  const { ctx } = R, g = ctx.createLinearGradient(0, 0, 0, Ht); g.addColorStop(0, `rgba(26,16,58,${0.85 * k})`); g.addColorStop(0.45, `rgba(92,30,64,${0.5 * k})`); g.addColorStop(0.75, `rgba(220,84,50,${0.28 * k})`); g.addColorStop(1, 'rgba(255,150,70,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, Wd, Ht);
  ctx.fillStyle = '#ffeccf'; for (const s of R.stars) { const x = ((s.x - R.cam.x * 0.03) % 4000 + 4000) % 4000 / 4000 * Wd, y = s.y / 900 * Ht * 0.6; ctx.globalAlpha = k * (0.2 + 0.3 * sin(R.t * 1.2 + s.p) ** 2) * (1 - y / (Ht * 0.6)); ctx.fillRect(x, y, s.s * R.dpr, s.s * R.dpr); } ctx.globalAlpha = 1;
}
