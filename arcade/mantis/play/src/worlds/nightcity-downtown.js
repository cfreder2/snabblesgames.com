/*
 * Into town: the first act of THE NIGHT CITY (nightcity.js). Off the last ferry, up the hill,
 * down it by taxi, past the picture house and the jazz, to the alley where the story starts.
 * World x -8,400 to -480. Heights are over the alley's street (H, up): everything is at -H.
 *
 *   1  the ferry slip    -8,400 to -6,500. LOW the pier and the quay's steps; MIDDLE the crane's
 *                        load, up over the quay and down on the warehouse; HIGH its jib. The box
 *                        on the pier's lamp lights the string of bulbs, one by one, and the
 *                        moths come along it: the world's rule, in a row
 *   2  the hill          -6,500 to -3,960. LOW the street, over the top; MIDDLE the car wash's
 *                        roof and the diner's, then a taxi: stand on it and it is hired, down
 *                        the hill, and it stops short; HIGH the diner's sign, a saucer, going
 *                        round its pole for anyone who will step on it
 *   3  the picture house -3,960 to -2,100. LOW the subway: down, along the platform, up; MIDDLE
 *                        the pavement over it, and its grating: when the express goes through
 *                        below, the wind comes up, and so do you; HIGH the marquee, and up its
 *                        sign with what its bulbs draw
 *   4  the jazz          -2,100 to -480. LOW through the club, past the band; MIDDLE the fire
 *                        escape and the roof; HIGH the tune: it goes out by the skylight, a note
 *                        at a time, and each can be struck
 */
import { makeMover } from '../traps.js';
import { makeBug } from '../bugs.js';
import { glow, poly } from '../draw.js';
import { drawFigure } from '../figure.js';
import { strataUnder } from '../strata.js';
import { neon } from './nightcity.js';   // (used only inside functions: a cycle)
const { sin, cos, abs, max, min, floor, PI, hypot } = Math;
const hash = n => { const s = sin(n * 127.1 + 5.3) * 43758.5453; return s - floor(s); };
const ss = u => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
const mix = (a, b, u) => a + (b - a) * u, mod = (a, n) => ((a % n) + n) % n;
const PINK = '#ff3fa4', PINKC = '#ffd0ea', CYAN = '#3fe8ff', CYANC = '#e0fbff', SOD = '#ffb347', SODC = '#fff0d8', GRN = '#7dffb8', RED = '#ff5a5a', IRONL = 'rgba(140,160,230,0.55)', INK = '#0c0b1c';
const seg = (p, ...q) => { p.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) p.lineTo(q[i], q[i + 1]); };

export const TOWN0 = -8400;
const stairs = (x, h, n, tread, rise) => { const o = []; for (let i = 0; i < n; i++) o.push([x + tread * i, h + rise * i], [x + tread * i, h + rise * (i + 1)]); return o; };
const LINE = [[-9600, 26], ...stairs(-7640, 26, 2, 70, 62), [-7500, 150], [-6960, 154], [-6720, 236], [-6460, 300], [-5930, 312], [-5640, 420], [-5340, 452], [-5060, 452], [-4720, 340], [-4240, 214], [-3960, 200],
  ...stairs(-3960, 200, 10, 32, -43), [-3640, -230], [-2500, -230], ...stairs(-2500, -230, 10, 29, 43), [-2210, 200], [-2060, 206], [-1060, 206], ...stairs(-1000, 206, 2, 60, -58), [-880, 90], [-700, 34], [-560, 0], [-480, 0]];
export const TOWN = LINE.map(([x, h]) => [x, -h]);
const lineH = x => { if (x <= LINE[0][0]) return LINE[0][1]; for (let i = 1; i < LINE.length; i++) if (x < LINE[i][0]) { const [ax, ah] = LINE[i - 1], [bx, bh] = LINE[i]; return ah + (bh - ah) * (x - ax) / (bx - ax); } return 0; };
// the pavement over the station, and the club's roof: slabs, stood on, solid from under
const SLAB = { x0: -3800, x1: -2360, h: 200, d: 104 }, CLUB = { x0: -1880, x1: -1090, h: 548, d: 92, floor: 206 };
const GR = { x: -3060, w: 74, T: 8, up: 505 };
const CRANE = { x: -7430, h: 812, a: -8060, b: -6900 }, LOAD = { x0: -7930, h0: 84, top: 640, x1: -7010, h1: 506, T: 17 };
const WARE = { x0: -7190, x1: -6540, h: 480 }, WASH = { x0: -6430, x1: -5960, h: 500 }, DINER = { x0: -5760, x1: -5240, h: 640 }, SAUCER = { x: -5500, h: 792, R: 330, T: 9 }, POLE = 905;
const TAXI = { x0: -5170, x1: -4090, v: 640, roof: 66 };
const HOUSE = { x0: -2990, x1: -2180, mar0: -2992, mar1: -2590, h: 560, roof0: -2440, roof1: -2130, roofH: 800, blade: -2540 };
const TANKS = [[-1770, -1660, 716], [-1400, -1290, 852]], SAX = { x: -1650, h: 296 }, NOTES = 7, PHRASE = 6.4;
const LOST = { x: -2600, h: -34 };

export function buildDowntown() {
  const polys = [], D = (a, b, h, o) => { const p = Object.assign([[a, -h + 4], [a + 8, -h], [b - 8, -h], [b, -h + 4]], { cloud: true, paved: true, low: true, under: 14 }, o); polys.push(p); return p; };
  D(WARE.x0, WARE.x1, WARE.h); D(CRANE.a, CRANE.b, CRANE.h); D(WASH.x0, WASH.x1, WASH.h); D(-5900, -5796, 566); D(DINER.x0, DINER.x1, DINER.h);
  D(SLAB.x0, SLAB.x1, SLAB.h, { low: false, under: SLAB.d }); D(-2890, -2800, -142); D(-2768, -2520, LOST.h - 50);
  D(HOUSE.mar0, HOUSE.mar1, HOUSE.h); D(-2520, -2446, 684); D(HOUSE.roof0, HOUSE.roof1, HOUSE.roofH);
  D(-2090, -2000, 336); D(-1990, -1900, 450); D(CLUB.x0, CLUB.x1, CLUB.h, { under: CLUB.d }); for (const [a, b, h] of TANKS) D(a, b, h);

  return {
    polys, load: { x: LOAD.x0, h: LOAD.h0, u: 0 }, saucer: { x: SAUCER.x, z: 0 }, taxi: { x: TAXI.x0, v: 0, st: 'rank', t: 0, on: 0 }, wind: { k: 0, u: 9, warn: 0 }, notes: [], beamT: 0, thrown: 0, now: 0,
    checkpoints: [[-8200, -26], [-6480, -296], [-4960, -418], [-2060, -206]].map(([x, y]) => ({ x, y })),
    hints: [
      { x: -8010, y: -350, title: 'THE LAST FERRY', line: 'light draws prey · {act} strike the box on the lamp post' },
      { x: -5560, y: -960, title: 'THE HILL', line: 'the sign goes round for anyone · a taxi is hired by standing on it' },
      { x: -3480, y: -450, title: 'THE EXPRESS', line: 'it does not stop here · stand on the grating when it goes through' },
      { x: -2010, y: -640, title: 'THE BLUE NOTE HOUR', line: 'the tune goes out by the skylight · {act} a note, and the next' },
    ],
    secrets: [
      { id: 'windup', x: SAUCER.x, y: -POLE - 34, r: 62, title: 'THE PILOT', line: 'a wind-up toy, green, bolted to the top of the sign · the key is still warm' },
      { id: 'lost', x: LOST.x, y: -LOST.h - 24, r: 60, title: 'LOST PROPERTY', line: 'one pair of gloves, evening, green · tag: "left by the tall one. Hooks, not fingers"' },
    ],
    hang(b) {
      const { add, bugs, lamp } = b;
      const L0 = LOAD, legs = [[2, 0], [3.3, 1], [3.6, 2], [1.4, 3], [1.4, 4], [5.3, 5]];
      this.loadPl = add(makeMover(52, t => {
        let q = mod(t, L0.T), k = 0; while (k < 5 && q > legs[k][0]) q -= legs[k++][0]; const u = ss(q / legs[k][0]), S = this.load;
        [S.x, S.h] = k === 0 ? [L0.x0, L0.h0] : k === 1 ? [L0.x0, mix(L0.h0, L0.top, u)] : k === 2 ? [mix(L0.x0, L0.x1, u), L0.top] : k === 3 ? [L0.x1, mix(L0.top, L0.h1, u)] : k === 4 ? [L0.x1, L0.h1] : [mix(L0.x1, L0.x0, u), u < 0.5 ? mix(L0.h1, L0.top, ss(u * 4)) : mix(L0.top, L0.h0, ss(u * 2 - 1))];
        S.k = k; return { x: S.x, y: -S.h, a: 0 };
      }, { r: 6, n: 3 })); this.loadPl.noDraw = true;
      this.saucerPl = add(makeMover(66, t => { const a = t / SAUCER.T * PI * 2; this.saucer.x = SAUCER.x - SAUCER.R * cos(a); this.saucer.z = sin(a); return { x: this.saucer.x, y: -SAUCER.h, a: 0 }; }, { r: 6, n: 3 })); this.saucerPl.noDraw = true;
      const tx = () => { const T = this.taxi, h = (lineH(T.x - 40) + lineH(T.x + 40)) / 2, a = Math.atan2(lineH(T.x - 40) - lineH(T.x + 40), 80); T.h = h; T.a = a; return { x: T.x, y: -h - TAXI.roof, a }; };
      this.taxiPl = add(makeMover(44, tx, { r: 6, n: 3 })); this.taxiPl.noDraw = true;
      // the pier's string of bulbs, and the picture house's: two lamps of the world's own kind
      this.fest = lamp(-8060, -300, { foot: [-8110, -26], box: [-8110, -96], dur: 40, at: [[-7960, -346], [-7830, -420], [-7700, -502], [-7580, -590], [-7450, -680], [-7300, -752], [-7130, -776]] });
      this.sign = lamp(-2640, -690, { box: [-2950, -620], head: false, wallX: -2600, at: [[-2700, -700], [-2606, -800], [-2590, -910], [-2560, -1016], [-2430, -1080], [-2270, -1076], [-2110, -1030], [-1950, -950]] });
      const moth = (x, h) => bugs.push(makeBug('moth', x, -h, { calm: true }));
      for (const [x, h] of [[-5010, 900], [-4840, 850], [-4660, 790], [-4480, 726], [-4290, 660], [-4100, 600], [-3900, 540], [-1080, 830], [-920, 720], [-760, 590], [-610, 450]]) moth(x, h);
      // the tune: a note at a time, from the horn, by the skylight, over the roofs
      for (let i = 0; i < NOTES; i++) { const n = makeBug('moth', SAX.x, -SAX.h, { calm: true, bounce: 440, respawn: 2.5, draw: drawNote }); n.i = i; n.note = [0, 3, 5, 7, 5, 10, 12][i]; n.was = true; bugs.push(n); this.notes.push(n); }
    },
    // a slab's underside and its ends stop you; the grating does not
    confine(m, px, py) {
      const x = m.pos.x, y = m.pos.y; if (m.state === 'dead') return;
      for (const S of [SLAB, CLUB]) {
        if (x < S.x0 || x > S.x1 || (S === SLAB && abs(x - GR.x) < GR.w) || (S === CLUB && abs(x + 1550) < 60)) continue;
        const lo = -S.h + S.d + 26, hi = -S.h - 4; if (y >= lo || y <= hi) return;
        if (m.state === 'lunge') { m.state = 'air'; m.lungeBug = null; }
        if (px < S.x0 || px > S.x1) { m.pos.x = px; m.vel.x = 0; if (m.state === 'ground') m.leaveSurface(); return; }
        if (py >= lo - 3) { m.pos.y = lo; if (m.vel.y < 0) m.vel.y = 0; } else { m.pos.y = -S.h - 20; m.vel.y = min(0, m.vel.y); }
        return;
      }
    },
    frame(m) {
      const { x, y } = m.pos; if (x > -480) return null;
      if (x > -3960 && x < -2220 && y > -80) return { zoom: 0.78, ax: x + 60, ay: y - 90, k: 0.5 };
      if (x > CLUB.x0 - 40 && x < CLUB.x1 && y > -430) return { zoom: 0.84 };
      if (x < -7640) return { zoom: 0.62, ax: x + 90, ay: y - 190, k: 0.55 };
      if (x < -3960) return { zoom: y < -760 ? 0.58 : 0.66, ax: x + 80, ay: y - (y > -500 ? 120 : 0), k: 0.6 };
      return { zoom: 0.66 };
    },
    update(dt, t, m, fx, inp) {
      this.now = t; const alive = m.state !== 'dead', x = m.pos.x, y = m.pos.y, onG = () => alive && m.state === 'ground' && !!m.surf, on = pl => onG() && m.surf.ch.plant === pl;
      // ---- the taxi: hired by standing on it; down the hill; it stops short, and you do not
      const T = this.taxi; T.t += dt;
      if (T.st === 'rank') { T.x = TAXI.x0; T.v = 0; T.on = on(this.taxiPl) ? T.on + dt : 0; if (T.on > 0.3) { T.st = 'go'; T.t = 0; if (fx) { fx.sfx('buzz'); fx.sfx('grab'); fx.text(T.x, -T.h - 130, 'WHERE TO?', SOD, 18); } } }
      else if (T.st === 'go') {
        T.v = min(TAXI.v, T.v + 620 * dt); T.x += T.v * dt;
        if (T.x >= TAXI.x1 - 60) { T.st = 'stop'; T.t = 0; if (on(this.taxiPl)) { m.leaveSurface(); m.leftT = 0.2; m.vel.x = 560; m.vel.y = -620; if (fx) { fx.sfx('screech'); fx.shake(4); } } }
      } else if (T.st === 'stop') { T.v = max(0, T.v - 3600 * dt); T.x = min(TAXI.x1, T.x + T.v * dt); if (T.t > 2.2) { T.st = 'back'; T.t = 0; } }
      else { T.v = -min(420, T.t * 300, max(30, (T.x - TAXI.x0) * 2)); T.x += T.v * dt; if (T.x <= TAXI.x0 + 1) { T.st = 'rank'; T.on = 0; } }
      if (x > 200) return;
      // ---- the load, set down on the warehouse: lean off it, and you are off it
      if (this.load.k === 4 && on(this.loadPl) && inp && inp.stick.x > 0.3) { m.leaveSurface(); m.leftT = 0.15; m.vel.x = 220; m.vel.y = -240; }
      // ---- the express, and the wind it pushes up the grating
      const W = this.wind, was = W.u; W.u = mod(t, GR.T); W.k = W.u > 5.4 && W.u < 7.3 ? min(1, (W.u - 5.4) / 0.15) * (1 - ss((W.u - 6.9) / 0.4)) : 0; W.warn = ss((W.u - 4) / 1.2) * (W.u < 7.3 ? 1 : 0);
      if (fx && abs(x - GR.x) < 1300) { if (was < 4.4 && W.u >= 4.4) fx.sfx('boom', 0.2); if (was < 5.4 && W.u >= 5.4) { fx.sfx('whistle'); fx.sfx('boom', 0.5); fx.shake(3); } }
      if (alive && W.k > 0.4 && abs(x - GR.x) < GR.w + 8 && y > -GR.up) {
        if (m.state === 'ground') m.leaveSurface(); else if (m.state !== 'air') { m.grab = null; m.lungeBug = null; m.state = 'air'; }
        m.leftT = 0.1; m.pos.x += (GR.x - x) * min(1, 6 * dt); m.vel.x *= 0.9; m.vel.y = min(m.vel.y, -980); m.glideT = 1; if (!this.thrown && fx) fx.sfx('release', 700); this.thrown = 1;
      } else if (this.thrown && alive && y <= -GR.up) { this.thrown = 0; m.vel.x = max(m.vel.x, 190); m.vel.y = -820; if (fx) fx.burst(x, y, 14, ['#fff6e0', CYANC], 260); }
      else if (W.k <= 0) this.thrown = 0;
      // ---- the tune
      for (const n of this.notes) {
        const q = mod(t - n.i * 0.42, PHRASE) / PHRASE, u = min(1, q / 0.9); [n.hx, n.hy] = noteAt(u); n.u = u; const live = u > 0.02 && u < 0.97; n.noTarget = !live;
        if (n.was && !n.alive && fx) fx.sfx('rebound', 420 * 2 ** (n.note / 12)); n.was = n.alive;
        if (n.alive) { const [ax, ay] = noteAt(min(1, u + 0.01)); n.vx = (ax - n.hx) / (0.009 * PHRASE); n.vy = (ay - n.hy) / (0.009 * PHRASE); n.x = n.hx; n.y = n.hy; }
      }
    },
  };
}
const noteAt = u => u < 0.22 ? [mix(SAX.x + 40, -1552, ss(u / 0.22)), -mix(SAX.h, 500, u / 0.22)] : [mix(-1552, -880, (u - 0.22) / 0.78) + 26 * sin(u * 14), -mix(500, 930, ss((u - 0.22) / 0.78)) - 18 * sin(u * 17)];
export const TOWN_SECTIONS = [['the ferry slip', -8200, -6480], ['the hill', -6480, -4960, [-6470, -340]], ['the picture house', -4960, -2060, [-4950, -460]], ['the jazz', -2060, 80, [-2050, -250]]];

/* ================================================================ drawn */
const inV = (v, a, b) => b > v.x0 && a < v.x1;
const lamp0 = (ctx, x, y, r, c, a) => { if (a < 0.005) return; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
const light = (ctx, f) => { ctx.globalCompositeOperation = 'lighter'; f(); ctx.globalCompositeOperation = 'source-over'; };
const RGB = { [PINK]: '255,63,164', [CYAN]: '63,232,255', [SOD]: '255,179,71', [GRN]: '125,255,184', [RED]: '255,90,90' };

// someone, in a coat: k 0 a man in a hat, 1 a woman in a full skirt; u: an umbrella; sk: how far her skirt is blown out
function person(p, x, y, s, f, ph, k = 0, u = 0, sk = 0) {
  const X = a => x + a * s * f, Yy = b => y - b * s, w = 7 * sin(ph), b = abs(cos(ph)) * 1.5;
  p.moveTo(X(-3), Yy(34)); p.lineTo(X(-4 - w), Yy(0)); p.lineTo(X(1 - w), Yy(0)); p.lineTo(X(1), Yy(30)); p.lineTo(X(1 + w), Yy(0)); p.lineTo(X(6 + w), Yy(0)); p.lineTo(X(5), Yy(34)); p.closePath();
  if (k) { p.moveTo(X(-5), Yy(50 + b)); p.lineTo(X(-15 - 16 * sk), Yy(22 + 22 * sk)); p.quadraticCurveTo(X(0), Yy(16 + 12 * sk), X(16 + 16 * sk), Yy(22 + 24 * sk)); p.lineTo(X(5), Yy(50 + b)); p.closePath(); }
  p.moveTo(X(-8), Yy(k ? 46 : 26)); p.lineTo(X(-8), Yy(64 + b)); p.quadraticCurveTo(X(0), Yy(72 + b), X(8), Yy(64 + b)); p.lineTo(X(8), Yy(k ? 46 : 26)); p.closePath();
  p.moveTo(X(6), Yy(77 + b)); p.arc(X(0.5), Yy(77 + b), 5.6 * s, 0, PI * 2);
  if (k) { p.moveTo(X(-8), Yy(76 + b)); p.quadraticCurveTo(X(-4), Yy(88 + b), X(5), Yy(83 + b)); p.quadraticCurveTo(X(-2), Yy(80 + b), X(-7), Yy(70 + b)); p.closePath(); }
  else { p.moveTo(X(-11), Yy(80 + b)); p.lineTo(X(-6), Yy(82 + b)); p.lineTo(X(-5), Yy(89 + b)); p.lineTo(X(6), Yy(89 + b)); p.lineTo(X(7), Yy(82 + b)); p.lineTo(X(13), Yy(80 + b)); p.closePath(); }
  if (u) { p.moveTo(X(6), Yy(56 + b)); p.lineTo(X(9), Yy(104)); p.lineTo(X(11), Yy(104)); p.lineTo(X(8), Yy(56 + b)); p.closePath(); p.moveTo(X(-24), Yy(98)); p.quadraticCurveTo(X(10), Yy(136), X(44), Yy(98)); p.quadraticCurveTo(X(33), Yy(104), X(27), Yy(98)); p.quadraticCurveTo(X(10), Yy(105), X(-7), Yy(98)); p.quadraticCurveTo(X(-14), Yy(104), X(-24), Yy(98)); p.closePath(); }
}
const crowd = (ctx, p, edge = 'rgba(180,170,255,0.6)', fill = '#1d1938') => { ctx.fillStyle = fill; ctx.fill(p); glow(ctx, p, edge, '#ffffff', 0.8, 0.55); };
// a car of the year: long, low, finned; f the way it goes
function car(ctx, x, y, f, a, body, edge, t, o = {}) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(f, 1); const p = new Path2D(), g = new Path2D(), ch = new Path2D(), w = new Path2D(), r = (o.v || 0) * t * 0.02;
  p.moveTo(-78, -14); p.lineTo(-82, -30); p.lineTo(-74, -46); p.lineTo(-54, -36); p.quadraticCurveTo(-46, -62, -28, -64); p.lineTo(16, -64); p.quadraticCurveTo(30, -62, 40, -40); p.quadraticCurveTo(70, -39, 80, -30); p.lineTo(82, -14); p.closePath();
  g.moveTo(-46, -39); g.quadraticCurveTo(-41, -57, -27, -58); g.lineTo(-8, -58); g.lineTo(-8, -39); g.closePath(); g.moveTo(-3, -39); g.lineTo(-3, -58); g.lineTo(14, -58); g.quadraticCurveTo(24, -56, 32, -39); g.closePath();
  seg(ch, -80, -24, 80, -22); seg(ch, -72, -44, -56, -36); ch.moveTo(74, -18); ch.lineTo(86, -18); for (const q of [-48, 50]) { w.moveTo(q + 14, -12); w.arc(q, -12, 14, 0, PI * 2); ch.moveTo(q + 6, -12); ch.arc(q, -12, 6, 0, PI * 2); seg(ch, q - 6 * cos(r), -12 - 6 * sin(r), q + 6 * cos(r), -12 + 6 * sin(r)); }
  ctx.fillStyle = body; ctx.fill(p); ctx.fillStyle = 'rgba(190,225,255,0.34)'; ctx.fill(g); ctx.fillStyle = '#05050c'; ctx.fill(w); glow(ctx, p, edge, '#fff', 1.1, 0.8); glow(ctx, g, edge, '#fff', 0.8, 0.5); ctx.strokeStyle = 'rgba(230,240,255,0.75)'; ctx.lineWidth = 1.5; ctx.stroke(ch);
  if (o.taxi) { ctx.fillStyle = '#101010'; for (let i = 0; i < 18; i++) ctx.fillRect(-72 + i * 8, i % 2 ? -34 : -30, 4, 4); const s = new Path2D(); s.rect(-22, -76, 34, 12); ctx.fillStyle = o.free ? '#fff2c0' : '#5a4820'; ctx.fill(s); if (o.free) light(ctx, () => lamp0(ctx, -5, -70, 60, '255,214,120', 0.55)); glow(ctx, s, SOD, SODC, 0.9, o.free ? 1 : 0.4); ctx.fillStyle = '#2a1a00'; ctx.font = '700 10px ui-monospace, Menlo, monospace'; ctx.textAlign = 'center'; if (f < 0) ctx.scale(-1, 1); ctx.fillText('TAXI', f < 0 ? 5 : -5, -66.5); if (f < 0) ctx.scale(-1, 1); ctx.textAlign = 'left'; }
  light(ctx, () => { ctx.fillStyle = 'rgba(255,240,200,0.10)'; ctx.beginPath(); ctx.moveTo(82, -28); ctx.lineTo(290, -62); ctx.lineTo(290, 4); ctx.closePath(); ctx.fill(); lamp0(ctx, 82, -28, 40, '255,240,200', 0.8); lamp0(ctx, -82, -30, 26, '255,60,60', 0.8); }); ctx.restore();
}
function drawNote(ctx, b, t) {
  const u = b.u ?? 0.5, k = min(1, u * 14) * (1 - ss((u - 0.86) / 0.12)), c = b.i % 2 ? PINK : CYAN, p = new Path2D(), h = new Path2D(); if (k < 0.02) return; ctx.save(); ctx.rotate(0.16 * sin(t * 3 + b.i)); ctx.globalAlpha *= k;
  h.ellipse(-5, 9, 8.5, 6.2, -0.4, 0, PI * 2); if (b.i % 3 === 2) { h.moveTo(23, 5); h.ellipse(15, 5, 8.5, 6.2, -0.4, 0, PI * 2); seg(p, 2.5, 7, 2.5, -20, 22.5, -24, 22.5, 3); seg(p, 2.5, -14, 22.5, -18); } else { p.moveTo(2.5, 7); p.lineTo(2.5, -21); p.quadraticCurveTo(6, -11, 14, -7); }
  light(ctx, () => lamp0(ctx, 0, -2, 56, RGB[c], 0.5)); ctx.fillStyle = '#fff'; ctx.fill(h); glow(ctx, h, c, '#fff', 1.8, 1); glow(ctx, p, c, '#fff', 2.4, 1); ctx.restore();
}

/* The fronts along the way: built once, a chunk at a time. Each stands on the street behind
   the walk, shoulder to shoulder; what is lit in it, and what it sells, in tube. */
const FRONTS = [
  // x0, width, height, kind, sign, colour
  [-5215, 230, 420, 'HATS', CYAN, 0], [-4985, 250, 520, 'HOTEL ADA', PINK, 1], [-4735, 210, 440, 'BOWL', SOD, 0], [-4525, 250, 560, 'DANCE', CYAN, 1], [-4275, 200, 480, 'PAWN', SOD, 0], [-4075, 260, 620, 'LIQUOR', PINK, 0], [-3815, 230, 540, 'SHOES', CYAN, 0], [-3585, 290, 690, 'THE ARCADE', PINK, 1], [-3295, 296, 470, 'EATS', SOD, 0], [-2170, 116, 390, 'TAILOR', SOD, 0], [-1086, 200, 420, 'RECORDS', CYAN, 0], [-886, 220, 500, 'LODGE', PINK, 1], [-666, 150, 560, '', SOD, 0],
];
let STAT = null;
function statics() {
  if (STAT) return STAT; STAT = [];
  FRONTS.forEach(([x, w, h, sign, col, tall], k) => {
    const q = { x0: x - 30, x1: x + w + 30, sign, col, tall, k, f: new Path2D(), e: new Path2D(), warm: new Path2D(), cool: new Path2D(), dim: new Path2D(), shop: new Path2D(), sh: new Path2D() }, gh = x > SLAB.x0 && x < SLAB.x1 ? SLAB.h : 0, base = X => -(gh || lineH(X)), b = base(x + w / 2), top = b - h, low = max(base(x), base(x + w)) + 12;
    q.b = b; q.top = top; q.x = x; q.w = w; q.f.rect(x, top, w, low - top); seg(q.e, x, low, x, top, x + w, top, x + w, low); seg(q.e, x - 7, top - 9, x + w + 7, top - 9); seg(q.e, x - 4, top + 14, x + w + 4, top + 14); seg(q.e, x, b - 128, x + w, b - 128);
    for (let i = 0; i < floor((w - 24) / 46); i++) for (let r = 0; r < floor((h - 190) / 66); r++) { const u = hash(k * 7 + i * 3.1 + r * 11), W = u < 0.36 ? q.warm : u < 0.48 ? q.cool : q.dim, X = x + 18 + i * 46, Yy = top + 34 + r * 66; W.rect(X, Yy, 24, 38); if (u < 0.48) seg(q.sh, X + 12, Yy, X + 12, Yy + 38), seg(q.sh, X, Yy + 14, X + 24, Yy + 14); }
    q.shop.rect(x + 16, b - 96, w * 0.55, 72); q.shop.rect(x + w * 0.55 + 34, b - 100, 40, 98); seg(q.e, x + 8, b - 20, x + w * 0.55 + 24, b - 20); for (let i = 0; i < 6; i++) { const X = x + 30 + i * w * 0.085; q.sh.moveTo(X, b - 28); q.sh.lineTo(X + 3, b - 44 - 12 * hash(i + k)); q.sh.lineTo(X + 12, b - 44 - 12 * hash(i + k)); q.sh.lineTo(X + 14, b - 28); }
    // on top: a tank on its legs, or an aerial, or a chimney with its smoke
    const u = hash(k + 0.7); if (u < 0.5) { const X = x + w * 0.24; q.f.rect(X, top - 100, 66, 58); q.f.moveTo(X - 7, top - 100); q.f.lineTo(X + 33, top - 130); q.f.lineTo(X + 73, top - 100); seg(q.e, X - 7, top - 100, X + 33, top - 130, X + 73, top - 100, X - 7, top - 100); seg(q.e, X, top - 100, X, top - 42, X + 66, top - 42, X + 66, top - 100); seg(q.e, X + 6, top - 42, X, top - 9); seg(q.e, X + 60, top - 42, X + 66, top - 9); seg(q.e, X, top - 80, X + 66, top - 80); }
    else { const X = x + w * 0.7; seg(q.e, X, top, X, top - 86); for (const [d, r] of [[78, 24], [62, 17], [48, 11]]) seg(q.e, X - r, top - d, X + r, top - d); }
    STAT.push(q);
  }); return STAT;
}
function front(ctx, q, t) {
  const g = ctx.createLinearGradient(0, q.top, 0, q.b); g.addColorStop(0, '#12102a'); g.addColorStop(1, '#241a40'); ctx.fillStyle = g; ctx.fill(q.f); ctx.fillStyle = '#1c1938'; ctx.fill(q.dim); ctx.fillStyle = 'rgba(255,196,110,0.62)'; ctx.fill(q.warm); ctx.fillStyle = 'rgba(110,214,255,0.46)'; ctx.fill(q.cool);
  light(ctx, () => lamp0(ctx, q.x + q.w * 0.35, q.b - 60, 190, RGB[q.col], 0.34)); ctx.fillStyle = `rgba(${RGB[q.col]},0.30)`; ctx.fill(q.shop); ctx.strokeStyle = 'rgba(12,8,24,0.75)'; ctx.lineWidth = 1.6; ctx.stroke(q.sh); glow(ctx, q.e, 'rgba(150,150,240,0.5)', '#e8eaff', 0.9, 0.5); glow(ctx, q.shop, q.col, '#fff', 0.9, 0.6);
  if (!q.sign) return; const f = sin(t * 0.8 + q.k * 3) + sin(t * 14 + q.k) < -1.7 ? 0.3 : 1; if (!q.tall) { neon(ctx, q.sign, q.x + q.w / 2, q.b - 150, min(40, q.w * 1.25 / q.sign.length), q.col, f); return; }
  // one that hangs out over the street, down the building's edge
  const s = q.sign.split(' ').pop(), X = q.x + q.w - 26, n = s.length, Y0 = q.top + 60, bx = new Path2D(); bx.rect(X - 24, Y0 - 26, 48, n * 40 + 12); ctx.fillStyle = '#0a0918'; ctx.fill(bx); glow(ctx, bx, q.col, '#fff', 1.2, 0.8 * f); for (let i = 0; i < n; i++) neon(ctx, s[i], X, Y0 + i * 40, 32, q.col, f);
}
const bulbs = (ctx, pts, on, r = 3) => { const a = new Path2D(), b = new Path2D(); pts.forEach(([x, y], i) => { const p = on(i) ? a : b; p.moveTo(x + r, y); p.arc(x, y, r, 0, PI * 2); }); ctx.fillStyle = 'rgba(120,90,60,0.8)'; ctx.fill(b); light(ctx, () => { ctx.strokeStyle = 'rgba(255,190,90,0.28)'; ctx.lineWidth = r * 3; ctx.stroke(a); }); ctx.fillStyle = '#fff4d0'; ctx.fill(a); };
const FEST = (() => { const o = [], P = [[-8060, 322], [-7900, 360], [-7740, 470], [-7560, 590], [-7400, 700], [-7180, 770]]; for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < 8; k++) { const u = k / 8; o.push([mix(P[i][0], P[i + 1][0], u), -(mix(P[i][1], P[i + 1][1], u) - 70 * u * (1 - u))]); } return o; })();
const MARQ = (() => { const o = []; for (let x = HOUSE.mar0 + 10; x <= HOUSE.mar1 - 8; x += 17) o.push([x, -HOUSE.h + 14]); for (let y = -HOUSE.h + 28; y < -HOUSE.h + 96; y += 17) o.push([HOUSE.mar1 - 9, y]); for (let x = HOUSE.mar1 - 10; x >= HOUSE.mar0 + 10; x -= 17) o.push([x, -HOUSE.h + 104]); return o; })();
const BLADE = (() => { const o = []; for (let h = 610; h < 1090; h += 19) o.push([HOUSE.blade - 41, -h]); for (let x = HOUSE.blade - 30; x < HOUSE.blade + 36; x += 17) o.push([x, -1100]); for (let h = 1090; h > 610; h -= 19) o.push([HOUSE.blade + 41, -h]); return o; })();

/* The far bank: the town you have come to, all its lights on. Built once, and drawn at two depths */
let FAR = null;
function farBank(ctx, R, v, t) {
  if (!FAR) FAR = [0, 1].map(L => { const f = new Path2D(), e = new Path2D(), w = new Path2D(), c = new Path2D(); let x = 0, k = L * 40; while (x < 2600) { const W = 70 + 90 * hash(k), H = (L ? 150 : 250) + (L ? 210 : 330) * hash(k + 0.4) ** 1.5, s = hash(k + 0.8); f.rect(x, -H, W + 1, H); seg(e, x, -H * 0.6, x, -H, x + W, -H, x + W, -H * 0.6); if (s < 0.45) { f.rect(x + W * 0.2, -H - 46, W * 0.6, 47); f.rect(x + W * 0.36, -H - 82, W * 0.28, 37); seg(e, x + W * 0.2, -H, x + W * 0.2, -H - 46, x + W * 0.36, -H - 46, x + W * 0.36, -H - 82, x + W * 0.5, -H - 150, x + W * 0.64, -H - 82, x + W * 0.64, -H - 46, x + W * 0.8, -H - 46, x + W * 0.8, -H); } for (let i = 0; i < floor((W - 12) / 13); i++) for (let j = 0; j < floor((H - 14) / 17); j++) { const u = hash(k * 3 + i * 7.7 + j * 1.9); if (u < 0.33) (u < 0.27 ? w : c).rect(x + 9 + i * 13, -H + 10 + j * 17, 5, 8); } x += W + (hash(k + 0.2) < 0.2 ? 26 : 0); k++; } return { f, e, w, c, W: x }; });
  for (const L of [0, 1]) { const q = FAR[L], par = [0.62, 0.42][L], off = R.cam.x * par; for (let n = floor((v.x0 - off) / q.W); n * q.W + off < min(v.x1, -7000); n++) { ctx.save(); ctx.translate(n * q.W + off, -34); ctx.fillStyle = L ? '#17123a' : '#110e2c'; ctx.fill(q.f); ctx.globalAlpha = L ? 0.8 : 0.55; ctx.fillStyle = '#ffc878'; ctx.fill(q.w); ctx.fillStyle = '#7fe0ff'; ctx.fill(q.c); ctx.globalAlpha = 1; ctx.strokeStyle = L ? 'rgba(190,150,255,0.5)' : 'rgba(150,130,240,0.32)'; ctx.lineWidth = 1.3; ctx.stroke(q.e); ctx.restore(); } }
}
export function drawTownBack(R, v, C, mark) {
  if (v.x0 > -200) return; const { ctx } = R, t = R.t;
  // ---- the river: the far side's lights in it, a tug going by; the ferry, in; its people coming off
  if (inV(v, -9800, -6700)) { light(ctx, () => { const g = ctx.createLinearGradient(0, -620, 0, -30); g.addColorStop(0, 'rgba(255,80,160,0)'); g.addColorStop(1, 'rgba(255,110,140,0.30)'); ctx.fillStyle = g; ctx.fillRect(v.x0, -620, min(v.x1, -6540) - v.x0, 590); }); farBank(ctx, R, v, t); }
  if (inV(v, -9800, -7400)) {
    const x0 = v.x0, x1 = min(v.x1, -7560), g = ctx.createLinearGradient(0, -34, 0, 240); g.addColorStop(0, '#3a1c50'); g.addColorStop(0.4, '#141436'); g.addColorStop(1, '#070818'); ctx.fillStyle = g; ctx.fillRect(x0, -40, x1 - x0, 400);
    light(ctx, () => { for (let i = floor(x0 / 84); i * 84 < x1; i++) { const c = [SOD, PINK, CYAN, SOD][mod(i, 4)], X = i * 84 + 40 * hash(i); if (X > x1 - 20) continue; ctx.fillStyle = c; for (let k = 0; k < 6; k++) { ctx.globalAlpha = 0.26 - 0.035 * k; ctx.fillRect(X - 11 + 6 * sin(t * 1.4 + k * 1.7 + i), -32 + k * 10, 22 - k * 1.5, 3); } } ctx.globalAlpha = 1; });
    const tx = -9500 + mod(t * 46, 2600); if (tx < -7760) { const b = poly([[tx - 70, -40], [tx - 78, -60], [tx + 84, -66], [tx + 70, -40]]), c = new Path2D(); c.rect(tx - 20, -98, 56, 36); c.rect(tx - 48, -112, 18, 50); ctx.fillStyle = '#1a1430'; ctx.fill(b); ctx.fill(c); ctx.fillStyle = 'rgba(255,206,130,0.9)'; ctx.fillRect(tx - 10, -88, 12, 12); ctx.fillRect(tx + 12, -88, 12, 12); glow(ctx, b, RED, '#fff', 1, 0.7); glow(ctx, c, 'rgba(160,170,240,0.6)', '#fff', 0.9, 0.6); }
  }
  if (inV(v, -9700, -8330)) ferry(ctx, t);
  if (inV(v, -7700, -6480)) warehouse(ctx, t);
  if (inV(v, -8120, -6860)) crane(ctx, C, t);
  // ---- the pier's string of bulbs
  if (inV(v, -8120, -7100)) { const p = new Path2D(); FEST.forEach(([x, y], i) => i ? p.lineTo(x, y - 6) : p.moveTo(x, y - 6)); ctx.strokeStyle = 'rgba(190,180,230,0.5)'; ctx.lineWidth = 1.1; ctx.stroke(p); const L = C.fest, n = L.on ? min(FEST.length, floor(L.t * 26)) : 0; bulbs(ctx, FEST, i => i < n, 3.6); }
  // ---- the fronts
  for (const q of statics()) if (inV(v, q.x0, q.x1)) front(ctx, q, t);
  if (inV(v, WASH.x0 - 40, WASH.x1 + 60)) carwash(ctx, t);
  if (inV(v, -5920, -5150)) diner(ctx, C, t);
  // ---- the traffic: up the hill and down it; and over the station
  for (let i = 0; i < 3; i++) { const f = i & 1 ? -1 : 1, u = mod(t * (250 + 40 * i) + i * 1300, 3100), x = f > 0 ? -6900 + u : -3990 - u; if (x > -6640 && x < -4060 && inV(v, x - 300, x + 300)) { const a = Math.atan2(lineH(x - 60) - lineH(x + 60), 120) * 1; ctx.globalAlpha = min(1, (x + 6640) / 130, (-4060 - x) / 90); car(ctx, x, -lineH(x) - 13, f, a, ['#5a1a3c', '#16495a', '#3a2a6a'][i], [PINK, CYAN, '#b49cff'][i], t, { v: 250 }); ctx.globalAlpha = 1; } }
  if (inV(v, SLAB.x0 - 400, SLAB.x1 + 100)) station(ctx, C, v, t, mark);
  if (inV(v, HOUSE.x0 - 60, HOUSE.x1 + 60)) house(ctx, C, t, mark);
  if (inV(v, CLUB.x0 - 260, CLUB.x1 + 60)) club(ctx, C, t);
  // ---- the people: home from the ferry, out for the evening
  const p = new Path2D(), walk = (x, s, f, ph, k, u, h) => { if (inV(v, x - 60, x + 60)) person(p, x, -h - 1, s, f, ph, k, u); };
  for (let i = 0; i < 7; i++) { const x = -8500 + mod(t * (34 + 7 * i) + i * 290, 2300); walk(x, 0.92, 1, t * 5 + i, i % 3 === 1 ? 1 : 0, i % 3 !== 2, lineH(x)); }
  for (let i = 0; i < 7; i++) { const f = i & 1 ? -1 : 1, q = mod(t * (30 + 5 * i) + i * 420, 2450), x = f > 0 ? -6420 + q : -3980 - q; if (x > -6420 && x < -4000) walk(x, 0.92, f, t * 5 + i * 2, i % 2, i % 3 === 0, lineH(x)); }
  for (let i = 0; i < 4; i++) { const f = i & 1 ? -1 : 1, q = mod(t * (28 + 5 * i) + i * 380, 1360), x = f > 0 ? SLAB.x0 + 40 + q : SLAB.x1 - 40 - q; walk(x, 0.92, f, t * 5 + i * 2, i % 2, i === 0, SLAB.h); }
  crowd(ctx, p);
  // ---- the last corner: what the alley's bins and its BAR are round the back of
  if (inV(v, -520, 0)) { const q = new Path2D(), e = new Path2D(); q.rect(-516, -470, 330, 470); seg(e, -516, 0, -516, -470, -186, -470); ctx.fillStyle = '#141029'; ctx.fill(q); glow(ctx, e, 'rgba(150,150,240,0.5)', '#fff', 0.9, 0.5); }
}
function ferry(ctx, t) {
  const y = 6 + 4 * sin(t * 0.7), x0 = -9560, x1 = -8370, h = poly([[x0, y - 46], [x1 - 40, y - 46], [x1, y - 70], [x1 - 16, y + 20], [x0, y + 20]]), up = new Path2D(), e = new Path2D(), w = new Path2D(), fn = new Path2D();
  up.rect(x0, y - 176, x1 - x0 - 70, 130); up.rect(x0, y - 268, x1 - x0 - 190, 92); up.rect(-8800, y - 330, 150, 62); fn.moveTo(-9010, y - 268); fn.lineTo(-9000, y - 420); fn.lineTo(-8930, y - 420); fn.lineTo(-8920, y - 268); fn.closePath();
  for (let x = x0 + 14; x < x1 - 100; x += 38) w.rect(x, y - 154, 25, 40); for (let x = x0 + 14; x < x1 - 230; x += 38) w.rect(x, y - 246, 25, 30); w.rect(-8790, y - 318, 130, 26); seg(e, x0, y - 176, x1 - 60, y - 176); seg(e, x0, y - 268, x1 - 178, y - 268); for (let x = x0; x < x1 - 200; x += 26) seg(e, x, y - 268, x, y - 290); seg(e, x0, y - 290, x1 - 190, y - 290);
  ctx.fillStyle = '#191636'; ctx.fill(up); ctx.fillStyle = '#5a1236'; ctx.fill(h); ctx.fillStyle = '#7a1c48'; ctx.fill(fn); ctx.fillStyle = '#0c0a18'; ctx.fillRect(-9002, y - 420, 74, 30); light(ctx, () => { lamp0(ctx, -8560, y - 130, 330, '255,190,100', 0.26); lamp0(ctx, -8900, y - 130, 330, '255,190,100', 0.26); }); ctx.fillStyle = 'rgba(255,206,130,0.78)'; ctx.fill(w); glow(ctx, up, 'rgba(180,180,250,0.6)', '#fff', 1, 0.6); glow(ctx, e, SOD, SODC, 1, 0.7); glow(ctx, h, PINK, PINKC, 1.4, 0.9); glow(ctx, fn, PINK, PINKC, 1.1, 0.7); neon(ctx, 'NIGHT BOAT', -8620, y - 22, 24, SOD, 1);
  ctx.fillStyle = 'rgba(200,180,240,0.06)'; for (let i = 0; i < 7; i++) { const u = mod(t * 0.09 + i / 7, 1); ctx.beginPath(); ctx.arc(-8965 - 190 * u, y - 440 - 210 * u, 16 + 56 * u, 0, PI * 2); ctx.fill(); }
  const p = new Path2D(); for (let i = 0; i < 6; i++) person(p, -8500 - i * 74, y - 176, 0.72, i & 1 ? -1 : 1, 0, i & 1); crowd(ctx, p); const g = poly([[-8400, y - 60], [-8396, y - 48], [-8290, -24], [-8290, -34]]); ctx.fillStyle = '#2a2046'; ctx.fill(g); glow(ctx, g, SOD, SODC, 1, 0.8);
}
function warehouse(ctx, t) {
  const { x0, x1, h } = WARE, f = new Path2D(), d = new Path2D(), e = new Path2D(), b = -150; f.rect(x0, -h, x1 - x0, h - 130); ctx.fillStyle = '#231732'; ctx.fill(f); for (let i = 0; i < 13; i++) for (let k = 0; k < 7; k++) if (hash(i * 7 + k) < 0.5) d.rect(x0 + 12 + i * 49 + 20 * (k & 1), -h + 28 + k * 36, 24, 9); ctx.fillStyle = 'rgba(255,120,150,0.08)'; ctx.fill(d);
  for (let i = 0; i < 4; i++) { const X = x0 + 40 + i * 160, a = new Path2D(); a.moveTo(X, b - 40); a.lineTo(X, b - 150); a.quadraticCurveTo(X + 46, b - 198, X + 92, b - 150); a.lineTo(X + 92, b - 40); a.closePath(); ctx.fillStyle = i === 2 ? 'rgba(255,190,100,0.55)' : '#130f26'; ctx.fill(a); glow(ctx, a, i === 2 ? SOD : 'rgba(190,150,220,0.5)', '#fff', 0.9, 0.6); if (i === 2) light(ctx, () => lamp0(ctx, X + 46, b - 100, 170, '255,180,90', 0.35)); }
  seg(e, x0, 0 - 140, x0, -h, x1, -h, x1, -250); seg(e, x0, -h + 16, x1, -h + 16); glow(ctx, e, 'rgba(210,150,220,0.6)', '#fff', 1, 0.6); neon(ctx, 'PIER 14 · BANANAS', (x0 + x1) / 2, -h + 60, 38, SOD, sin(t * 9) + sin(t * 0.6) < -1.7 ? 0.3 : 1);
  // the men on the quay, and what they are shifting
  const p = new Path2D(), c = new Path2D(), ce = new Path2D(); for (const [x, y, w, q] of [[-7270, 0, 60, 44], [-7262, 44, 44, 34], [-6930, 0, 70, 40], [-6842, 0, 50, 50]]) { const Y0 = -lineH(x + w / 2) - y; c.rect(x, Y0 - q, w, q); seg(ce, x + 4, Y0 - q + 4, x + w - 4, Y0 - 4); seg(ce, x + w - 4, Y0 - q + 4, x + 4, Y0 - 4); } ctx.fillStyle = '#3a2440'; ctx.fill(c); ctx.strokeStyle = 'rgba(255,190,130,0.35)'; ctx.lineWidth = 1.2; ctx.stroke(ce); glow(ctx, c, SOD, SODC, 0.9, 0.6);
  for (const [x, f] of [[-7310, 1], [-7140, -1], [-6990, 1]]) person(p, x + 26 * sin(t * 0.4 + x), -lineH(x) - 1, 0.95, f, t * 3 + x); crowd(ctx, p, SOD);
}
function crane(ctx, C, t) {
  const { x, h, a, b } = CRANE, g = new Path2D(), k = new Path2D(), L = C.load, q = -150; for (const s of [-1, 1]) { seg(k, x + s * 96, q, x + s * 40, -h + 60); } for (let i = 0; i < 6; i++) { const u0 = i / 6, u1 = (i + 1) / 6, W = u => mix(96, 40, u), Yy = u => mix(q, -h + 60, u); seg(k, x - W(u0), Yy(u0), x + W(u1), Yy(u1)); seg(k, x + W(u0), Yy(u0), x - W(u1), Yy(u1)); seg(k, x - W(u1), Yy(u1), x + W(u1), Yy(u1)); }
  seg(g, a, -h + 8, b, -h + 8); seg(g, a, -h + 46, b, -h + 46); for (let X = a; X < b - 20; X += 46) seg(g, X, -h + 46, X + 23, -h + 8, X + 46, -h + 46); seg(g, x, -h, x, -h - 130, a + 60, -h); seg(g, x, -h - 130, b - 60, -h); glow(ctx, k, SOD, SODC, 1.7, 0.62); glow(ctx, g, SOD, SODC, 1.2, 0.62);
  const cb = new Path2D(); cb.rect(x - 34, -h + 48, 68, 56); ctx.fillStyle = '#2c1c3c'; ctx.fill(cb); ctx.fillStyle = 'rgba(255,214,140,0.85)'; ctx.fillRect(x - 26, -h + 56, 52, 26); glow(ctx, cb, SOD, SODC, 1, 0.8); const dr = new Path2D(); person(dr, x + 2, -h + 104, 0.62, 1, 0); ctx.save(); ctx.beginPath(); ctx.rect(x - 26, -h + 50, 52, 32); ctx.clip(); ctx.fillStyle = INK; ctx.fill(dr); ctx.restore(); light(ctx, () => lamp0(ctx, x, -h - 134, 50, '255,70,70', 0.5 + 0.5 * sin(t * 3))); ctx.fillStyle = '#ff8080'; ctx.fillRect(x - 3, -h - 137, 6, 6);
  // the trolley, the fall, the hook, the net and what is in it
  const y = -L.h, r = new Path2D(), n = new Path2D(), cr = poly([[L.x - 54, y], [L.x + 54, y], [L.x + 46, y + 48], [L.x - 46, y + 48]]), bn = new Path2D(); seg(r, L.x - 7, -h + 46, L.x - 7, y - 60); seg(r, L.x + 7, -h + 46, L.x + 7, y - 60); seg(r, L.x, y - 60, L.x - 50, y); seg(r, L.x, y - 60, L.x + 50, y); r.rect(L.x - 20, -h + 40, 40, 12); ctx.fillStyle = '#4a2c1c'; ctx.fill(cr); for (let i = -2; i <= 2; i++) for (let j = 0; j < 3; j++) { bn.moveTo(L.x + i * 19 - 6, y + 14 + j * 12); bn.quadraticCurveTo(L.x + i * 19 + 1, y + 21 + j * 12, L.x + i * 19 + 8, y + 12 + j * 12); } for (let i = -3; i <= 3; i++) seg(n, L.x + i * 15, y, L.x + i * 13, y + 48); glow(ctx, r, SOD, SODC, 1.2, 0.8); ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 3; ctx.stroke(bn); ctx.strokeStyle = 'rgba(20,10,20,0.6)'; ctx.lineWidth = 1.4; ctx.stroke(n); glow(ctx, cr, SOD, '#fff', 1.5, 0.95);
}
function carwash(ctx, t) {
  const { x0, x1, h } = WASH, b = -306, f = new Path2D(), e = new Path2D(), fr = new Path2D(); fr.rect(x0, -h, x1 - x0, 62); f.rect(x0 + 14, -h + 62, x1 - x0 - 28, 140); const g = ctx.createLinearGradient(0, -h, 0, b); g.addColorStop(0, '#123a58'); g.addColorStop(1, '#2a1c5a'); ctx.fillStyle = g; ctx.fill(f); ctx.fillStyle = '#1a1230'; ctx.fill(fr);
  // through it goes a car, on the chain; three brushes; the wet
  const u = mod(t * 0.09, 1), cx = mix(x0 - 60, x1 + 60, u); ctx.save(); ctx.beginPath(); ctx.rect(x0 + 14, -h + 62, x1 - x0 - 28, 160); ctx.clip(); car(ctx, cx, b - 8, 1, 0, '#7a1c48', PINK, t, { v: 90 });
  light(ctx, () => { const p = new Path2D(); for (let i = 0; i < 46; i++) { const X = x0 + 30 + (x1 - x0 - 60) * hash(i), q = mod(t * (1.3 + hash(i + 2)) + hash(i + 5), 1); seg(p, X, -h + 66 + 130 * q, X - 4, -h + 78 + 130 * q); } ctx.strokeStyle = 'rgba(150,235,255,0.55)'; ctx.lineWidth = 1.5; ctx.stroke(p); lamp0(ctx, (x0 + x1) / 2, -h + 120, 260, '63,232,255', 0.28); }); ctx.restore();
  for (const [i, X, c] of [[0, x0 + 100, PINK], [1, x0 + 235, CYAN], [2, x0 + 370, PINK]]) { const p = new Path2D(), w = 30; for (let k = 0; k < 11; k++) { const Yy = -h + 70 + k * 12.5, a = t * 7 + k * 0.7 + i; seg(p, X - w * abs(cos(a)) - 6, Yy, X + w * abs(sin(a)) + 6, Yy + 6); } glow(ctx, p, c, '#fff', 3.2, 0.6); }
  const s = new Path2D(); for (let i = 0; i < 20; i++) { const X = x1 - 40 + 130 * hash(i) - 30, q = mod(t * 0.3 + hash(i + 4), 1), r = 3 + 7 * hash(i + 7); s.moveTo(X + r + 30 * q, b - 14 - 100 * q); s.arc(X + 30 * q, b - 14 - 100 * q, r, 0, PI * 2); } ctx.strokeStyle = 'rgba(210,245,255,0.6)'; ctx.lineWidth = 1.2; ctx.stroke(s);
  seg(e, x0 + 14, b, x0 + 14, -h + 62); seg(e, x1 - 14, b, x1 - 14, -h + 62); glow(ctx, e, CYAN, '#fff', 1.6, 0.8); glow(ctx, fr, CYAN, '#fff', 1.2, 0.8); neon(ctx, 'CAR WASH', (x0 + x1) / 2, -h + 34, 42, CYAN, 1);
}
function diner(ctx, C, t) {
  const { x0, x1, h } = DINER, b = -430, r = new Path2D(), w = new Path2D(), e = new Path2D(), mx = (x0 + x1) / 2; r.moveTo(x0, b + 26); r.lineTo(x0, -h + 26); r.quadraticCurveTo(x0, -h, x0 + 26, -h); r.lineTo(x1 - 26, -h); r.quadraticCurveTo(x1, -h, x1, -h + 26); r.lineTo(x1, b + 10); r.closePath(); const g = ctx.createLinearGradient(0, -h, 0, b); g.addColorStop(0, '#3a3a78'); g.addColorStop(0.5, '#6a3a78'); g.addColorStop(1, '#241a44'); ctx.fillStyle = g; ctx.fill(r); w.rect(x0 + 22, -h + 62, x1 - x0 - 44, 84); light(ctx, () => lamp0(ctx, mx, -h + 110, 400, '255,190,100', 0.4)); ctx.fillStyle = 'rgba(255,214,150,0.88)'; ctx.fill(w);
  // the counter, the stools, who is on them; the cook; an urn; pie
  const p = new Path2D(), c = new Path2D(); ctx.save(); ctx.clip(w); person(p, mx + 90 + 50 * sin(t * 0.5), -h + 158, 0.9, sin(t * 0.5 + 1.6) > 0 ? 1 : -1, t * 4); for (const [i, X] of [[0, -200], [1, -140], [2, -66], [3, 20]]) person(p, mx + X, -h + 172 + (i === 2 ? 2 * sin(t) : 0), 0.95, i & 1 ? -1 : 1, 0, i & 1); ctx.fillStyle = '#3a1a3c'; ctx.fill(p); c.rect(x0, -h + 128, x1 - x0, 30); c.rect(mx + 170, -h + 88, 26, 40); c.rect(mx - 24, -h + 118, 26, 9); ctx.fillStyle = '#7a2a50'; ctx.fill(c); ctx.restore(); for (let X = x0 + 22; X <= x1 - 22; X += (x1 - x0 - 44) / 7) seg(e, X, -h + 62, X, -h + 146); ctx.strokeStyle = 'rgba(30,14,40,0.8)'; ctx.lineWidth = 3.4; ctx.stroke(e); glow(ctx, w, SOD, SODC, 1, 0.8);
  const st = new Path2D(); for (const d of [24, 34, 44]) seg(st, x0 + 4, -h + d, x1 - 4, -h + d); for (const d of [160, 172]) seg(st, x0, -h + d, x1, -h + d); glow(ctx, st, PINK, PINKC, 1.6, 0.85); glow(ctx, r, 'rgba(210,215,255,0.8)', '#fff', 1.3, 0.8);
  const aw = poly([[-5900, -566], [-5796, -566], [-5760, -540], [-5760, -528], [-5900, -546]]); ctx.fillStyle = '#5a1840'; ctx.fill(aw); glow(ctx, aw, PINK, PINKC, 1, 0.7); const po = new Path2D(); seg(po, -5894, -546, -5894, -lineH(-5894)); glow(ctx, po, IRONL, '#fff', 1.4, 0.6);
  // the pole, the ring it goes round on, its name; the toy on the top
  const S = SAUCER, pl = new Path2D(), ring = new Path2D(); seg(pl, S.x - 9, -h, S.x - 4, -POLE); seg(pl, S.x + 9, -h, S.x + 4, -POLE); for (let y = h + 20; y < POLE; y += 24) seg(pl, S.x - 7, -y, S.x + 7, -y - 12); ring.ellipse(S.x, -S.h + 22, S.R, 26, 0, 0, PI * 2); glow(ctx, pl, 'rgba(200,210,255,0.8)', '#fff', 1.5, 0.8); glow(ctx, ring, CYAN, '#fff', 1, 0.45); neon(ctx, 'THE SAUCER', mx, -h - 40, 44, PINK, 1); neon(ctx, 'EATS · ALL NIGHT', mx, -h + 13, 15, CYAN, 1);
  const tick = floor(t * 3) % 8; drawFigure(ctx, { x: S.x, y: -POLE - 1, s: 0.5, f: cos(floor(t * 3) / 3 * 0.8) > 0 ? 1 : -1, dye: GRN, pose: 'stand', look: tick < 4 ? 0.5 : -0.5 }, 1); light(ctx, () => lamp0(ctx, S.x, -POLE - 26, 66, '125,255,184', 0.4)); const key = new Path2D(), kx = S.x - 22, kw = 8 * abs(cos(t * 2)) + 1; seg(key, kx, -POLE - 24, kx + 8, -POLE - 22); key.moveTo(kx, -POLE - 24); key.ellipse(kx - 3, -POLE - 24, 3, kw, 0, 0, PI * 2); glow(ctx, key, SOD, SODC, 1.2, 0.9); if (C.saucer.z < 0) saucer(ctx, C, t);
}
function saucer(ctx, C, t) {
  const { x, z } = C.saucer, y = -SAUCER.h, b = new Path2D(), d = new Path2D(), arm = new Path2D(); seg(arm, SAUCER.x, y + 26, x, y + 24); glow(ctx, arm, 'rgba(200,210,255,0.6)', '#fff', 2, 0.6); b.moveTo(x - 74, y + 12); b.quadraticCurveTo(x - 40, y, x - 20, y); b.lineTo(x + 20, y); b.quadraticCurveTo(x + 40, y, x + 74, y + 12); b.quadraticCurveTo(x, y + 44, x - 74, y + 12); d.moveTo(x - 30, y + 29); d.quadraticCurveTo(x, y + 56, x + 30, y + 29); light(ctx, () => lamp0(ctx, x, y + 20, 170, '63,232,255', 0.34 + 0.1 * z)); const g = ctx.createLinearGradient(0, y, 0, y + 44); g.addColorStop(0, '#2a86a8'); g.addColorStop(1, '#2a1458'); ctx.fillStyle = g; ctx.fill(b); ctx.fillStyle = 'rgba(255,214,130,0.9)'; ctx.fill(d); glow(ctx, b, CYAN, '#fff', 1.6, 1); glow(ctx, d, SOD, SODC, 1.1, 0.8);
  const L = []; for (let i = 0; i < 11; i++) { const a = i / 10 * PI; L.push([x - cos(a) * 62, y + 13 + 8 * sin(a)]); } const n = floor(t * 9); bulbs(ctx, L, i => mod(i - n, 3) === 0, 3.4); const tp = new Path2D(); seg(tp, x - 66, y, x + 66, y); glow(ctx, tp, '#fff', '#fff', 2, 1);
}
function station(ctx, C, v, t, mark) {
  const a = SLAB.x0 - 150, b = SLAB.x1 + 140, top = -SLAB.h + SLAB.d, w = new Path2D(); w.moveTo(-3964, -204); for (const [x, h] of LINE) if (x >= -3960 && x <= -2210) w.lineTo(x, -h + 2); w.lineTo(-2210, top); w.lineTo(-2210, -204); w.lineTo(SLAB.x1, -204); w.lineTo(SLAB.x1, top); w.lineTo(SLAB.x0, top); w.lineTo(SLAB.x0, -204); w.closePath(); ctx.save(); ctx.clip(w);
  const g = ctx.createLinearGradient(0, top, 0, 230); g.addColorStop(0, '#1c2a4c'); g.addColorStop(0.5, '#2c4a68'); g.addColorStop(1, '#182238'); ctx.fillStyle = g; ctx.fillRect(a, -210, b - a, 460);
  // the tunnel, through the arches; and what comes down it
  const N = 7, W = 150, ax = i => -3560 + i * 156, ar = new Path2D(); for (let i = 0; i < N; i++) { const X = ax(i); ar.moveTo(X, 214); ar.lineTo(X, 40); ar.quadraticCurveTo(X + W / 2 - 8, -34, X + W - 16, 40); ar.lineTo(X + W - 16, 214); ar.closePath(); } ctx.fillStyle = '#05060f'; ctx.fill(ar); ctx.save(); ctx.clip(ar); const W1 = C.wind, hx = -4300 + (W1.u - 5) * 1500; light(ctx, () => { const hl = W1.u > 3.4 && W1.u < 5.4 ? ss((W1.u - 3.4) / 2) : 0; if (hl) { const q = ctx.createLinearGradient(-3600, 0, -2500, 0); q.addColorStop(0, `rgba(255,236,190,${0.7 * hl})`); q.addColorStop(1, 'rgba(255,236,190,0)'); ctx.fillStyle = q; ctx.fillRect(-3600, 0, 1100, 220); } });
  if (W1.u > 5) for (let i = 0; i < 4; i++) { const X = hx - i * 440; if (X < -3700 || X - 430 > -2400) continue; const bd = new Path2D(), wi = new Path2D(), pp = new Path2D(); bd.rect(X - 426, 14, 420, 176); for (let k = 0; k < 7; k++) { wi.rect(X - 414 + k * 58, 44, 44, 58); if (hash(i * 9 + k) < 0.7) person(pp, X - 392 + k * 58, 150, 0.95, 1, 0, k & 1); } ctx.fillStyle = '#5a1a44'; ctx.fill(bd); ctx.fillStyle = 'rgba(255,220,150,0.95)'; ctx.fill(wi); ctx.save(); ctx.clip(wi); ctx.fillStyle = '#2a1430'; ctx.fill(pp); ctx.restore(); glow(ctx, bd, PINK, PINKC, 1.5, 0.9); ctx.fillStyle = SOD; ctx.fillRect(X - 426, 118, 420, 6); } ctx.restore(); glow(ctx, ar, 'rgba(150,220,240,0.7)', '#fff', 1.2, 0.7);
  const tl = new Path2D(), bd = new Path2D(); for (let y = top + 18; y < 220; y += 17) seg(tl, a, y, b, y); for (let x = a; x < b; x += 26) seg(tl, x, top, x, 230); ctx.strokeStyle = 'rgba(180,220,255,0.07)'; ctx.lineWidth = 1; ctx.stroke(tl); bd.rect(-3700, top + 26, 1300, 20); ctx.fillStyle = 'rgba(40,190,170,0.30)'; ctx.fill(bd); neon(ctx, 'GARDEN ST', -3280, top + 62, 26, CYAN, 1); neon(ctx, 'GARDEN ST', -2700 - 220, top + 62, 26, CYAN, 1); light(ctx, () => { for (let x = -3600; x < -2400; x += 240) { lamp0(ctx, x, top + 14, 200, '190,240,255', 0.32); ctx.fillStyle = 'rgba(235,252,255,0.95)'; ctx.fillRect(x - 34, top + 4, 68, 6); } });
  // posters, between the arches' feet; a bench; those who wait for the one that does stop
  for (const [x, k] of [[-3668, 0], [-2452, 1]]) { const q = new Path2D(); q.rect(x, 60, 58, 84); ctx.fillStyle = k ? '#40184a' : '#1c4a3c'; ctx.fill(q); glow(ctx, q, k ? PINK : GRN, '#fff', 1, 0.8); if (k) { neon(ctx, 'GUM', x + 29, 100, 20, PINK, 1); } else { const mp = new Path2D(); mark(mp, x + 26, 136, 0.62, 1, 0.4); glow(ctx, mp, '#9dffb0', '#fff', 1, 0.9); } }
  const p = new Path2D(); for (const [x, f, k] of [[-3470, 1, 0], [-3180, -1, 1], [-3146, 1, 0], [-2980, 1, 0], [-2940, -1, 1]]) person(p, x, 230, 0.96, f, 0, k); crowd(ctx, p, 'rgba(160,220,255,0.7)');
  // the paper stand; over it, the window where lost things go
  const ks = new Path2D(), pg = new Path2D(); ks.rect(-2884, 142, 78, 88); for (let i = 0; i < 6; i++) pg.rect(-2878 + (i % 3) * 25, 160 + floor(i / 3) * 24, 19, 17); ctx.fillStyle = '#1a3a4a'; ctx.fill(ks); ctx.fillStyle = 'rgba(255,240,210,0.7)'; ctx.fill(pg); glow(ctx, ks, CYAN, '#fff', 1, 0.7); const ls = new Path2D(), gv = new Path2D(); ls.rect(-2660, 0, 116, 82); light(ctx, () => lamp0(ctx, -2602, 46, 130, '125,255,184', 0.35)); ctx.fillStyle = 'rgba(255,220,150,0.8)'; ctx.fill(ls); glow(ctx, ls, SOD, SODC, 1.2, 0.9); neon(ctx, 'LOST', -2602, -14, 20, SOD, 1); for (const s of [0, 26]) { gv.moveTo(-2616 + s, 80); gv.lineTo(-2618 + s, 46); gv.quadraticCurveTo(-2616 + s, 26, -2602 + s, 30); gv.quadraticCurveTo(-2596 + s, 38, -2604 + s, 42); gv.lineTo(-2606 + s, 80); gv.closePath(); } ctx.fillStyle = '#1f9a5a'; ctx.fill(gv); glow(ctx, gv, GRN, '#fff', 1, 0.8);
  ctx.restore();
  // paper, on the wind
  if (C.wind.warn > 0.02) { const q = new Path2D(), k = C.wind; for (let i = 0; i < 9; i++) { const u = mod(t * (0.7 + 0.3 * hash(i)) + hash(i + 3), 1), x = GR.x - 360 + 760 * u + 20 * sin(t * 5 + i), y = 200 - 150 * u * hash(i + 5) - 14 * sin(t * 7 + i), s = 6 * cos(t * 6 + i); q.moveTo(x - 8, y - s); q.lineTo(x + 8, y + s); q.lineTo(x + 10, y + s + 9); q.lineTo(x - 6, y - s + 9); q.closePath(); } ctx.fillStyle = `rgba(255,246,224,${0.8 * max(k.k, k.warn * 0.4)})`; ctx.fill(q); }
}
function house(ctx, C, t, mark) {
  const H = HOUSE, b = -SLAB.h, L = C.sign, k = L.lit, f = new Path2D(), e = new Path2D(), lob = new Path2D(); f.rect(H.mar0 + 30, -760, H.mar1 - H.mar0 - 20, 760 + b); f.moveTo(H.mar1, b); f.lineTo(H.mar1, -H.roofH); f.lineTo(H.roof1, -H.roofH); f.lineTo(H.roof1, b); f.closePath(); const g = ctx.createLinearGradient(0, -800, 0, b); g.addColorStop(0, '#2a1640'); g.addColorStop(1, '#4a2050'); ctx.fillStyle = g; ctx.fill(f);
  for (let i = 0; i < 7; i++) { const X = H.mar1 + 66 + i * 58; if (X > H.roof1 - 30) break; seg(e, X, b, X, -H.roofH + 70); e.moveTo(X, -H.roofH + 70); e.quadraticCurveTo(X + 29, -H.roofH + 20, X + 58, -H.roofH + 70); } for (const d of [16, 90, 330]) seg(e, H.mar1, -H.roofH + d, H.roof1, -H.roofH + d); seg(e, H.mar1, b, H.mar1, -H.roofH, H.roof1, -H.roofH, H.roof1, b); glow(ctx, e, 'rgba(255,170,220,0.55)', '#fff', 1, 0.6);
  // the lobby, the box office, the queue
  lob.rect(H.mar0 + 50, b - 170, H.mar1 - H.mar0 - 70, 170); light(ctx, () => lamp0(ctx, -2790, b - 90, 330, '255,190,100', 0.45)); ctx.fillStyle = 'rgba(255,196,110,0.66)'; ctx.fill(lob); const dr = new Path2D(); for (let i = 0; i < 5; i++) dr.rect(H.mar0 + 70 + i * 62, b - 150, 46, 150); ctx.strokeStyle = 'rgba(70,20,40,0.8)'; ctx.lineWidth = 3; ctx.stroke(dr); const bo = new Path2D(); bo.rect(-2660, b - 128, 54, 128); ctx.fillStyle = '#7a1c48'; ctx.fill(bo); ctx.fillStyle = '#fff0c8'; ctx.fillRect(-2652, b - 112, 38, 42); glow(ctx, bo, PINK, PINKC, 1.2, 0.9); const p = new Path2D(); for (let i = 0; i < 6; i++) person(p, -2690 - i * 38 + 3 * sin(t * 0.7 + i), b, 0.94, 1, 0, i % 2); crowd(ctx, p, SOD);
  // over the grating: a full skirt, and the wind
  const w = C.wind, q = new Path2D(); person(q, GR.x - 116, b, 0.98, 1, 0, 0); ctx.fillStyle = '#1d1938'; ctx.fill(q); glow(ctx, q, 'rgba(180,170,255,0.6)', '#fff', 0.8, 0.6); const wh = new Path2D(); person(wh, GR.x - 78, b, 1, -1, 0, 1, 0, max(w.k, 0.25 * w.warn) * (0.85 + 0.15 * sin(t * 30))); ctx.fillStyle = '#efeaff'; ctx.fill(wh); glow(ctx, wh, '#fff', '#fff', 1, 0.8);
  // the marquee; the bulbs run round it when it is lit
  const m = new Path2D(); m.rect(H.mar0, -H.h, H.mar1 - H.mar0, 118); ctx.fillStyle = '#1a0c26'; ctx.fill(m); light(ctx, () => lamp0(ctx, (H.mar0 + H.mar1) / 2, -H.h + 120, 420, '255,120,170', 0.12 + 0.25 * k)); glow(ctx, m, PINK, PINKC, 1.6, 0.5 + 0.5 * k); ctx.fillStyle = `rgba(255,244,220,${0.35 + 0.6 * k})`; ctx.fillRect(H.mar0 + 22, -H.h + 26, H.mar1 - H.mar0 - 48, 66); ctx.fillStyle = '#2a0c1c'; ctx.font = '700 25px ui-monospace, Menlo, monospace'; ctx.textAlign = 'center'; ctx.fillText('THE THING ON THE STEM', (H.mar0 + H.mar1) / 2, -H.h + 54); ctx.font = '700 18px ui-monospace, Menlo, monospace'; ctx.fillText('4TH WEEK · AND A CARTOON', (H.mar0 + H.mar1) / 2, -H.h + 80); ctx.textAlign = 'left';
  const n = floor(t * 14), run = i => k > 0.3 ? mod(i - n, 4) < 2 : i % 9 === 0; bulbs(ctx, MARQ, run, 4);
  const bl = new Path2D(), x = H.blade; bl.moveTo(x - 50, -600); bl.lineTo(x - 50, -1090); bl.quadraticCurveTo(x, -1140, x + 50, -1090); bl.lineTo(x + 50, -600); bl.closePath(); ctx.fillStyle = '#160a24'; ctx.fill(bl); light(ctx, () => { if (k > 0.05) lamp0(ctx, x, -860, 420, '63,232,255', 0.3 * k); }); glow(ctx, bl, CYAN, CYANC, 1.6, 0.35 + 0.65 * k); 'ORPHEUM'.split('').forEach((c, i) => neon(ctx, c, x, -1044 + i * 66, 54, CYAN, k > 0.05 ? (L.t < 1.2 && L.t < 0.12 * (7 - i) ? 0.1 : 1) : 0.12)); bulbs(ctx, BLADE, run, 4);
}
function club(ctx, C, t) {
  const { x0, x1, h, d, floor: fl } = CLUB, top = -h + d, b = -fl, w = new Path2D(); w.rect(x0 - 180, -450, 180, 246); ctx.fillStyle = '#1a1432'; ctx.fill(w);
  // the fire escape beside it
  const fe = new Path2D(); for (const [a, c, q] of [[-2090, -2000, 336], [-1990, -1900, 450]]) { seg(fe, a, -q + 6, c, -q + 6); seg(fe, a, -q, a, -q - 34, c, -q - 34); for (let X = a + 15; X < c; X += 15) seg(fe, X, -q, X, -q - 34); } for (let y = 216; y < 330; y += 14) seg(fe, -2030, -y, -2008, -y); seg(fe, -2030, -206, -2030, -330); seg(fe, -2008, -206, -2008, -330); for (let y = 346; y < 446; y += 14) seg(fe, -1950, -y, -1928, -y); seg(fe, -1950, -336, -1950, -446); seg(fe, -1928, -336, -1928, -446); glow(ctx, fe, IRONL, '#fff', 1, 0.7);
  // the room: smoke, and warm light, and the wall's long mirror
  const g = ctx.createLinearGradient(0, top, 0, b); g.addColorStop(0, '#2a0f38'); g.addColorStop(0.6, '#5c1c4c'); g.addColorStop(1, '#2c1030'); ctx.fillStyle = g; ctx.fillRect(x0, top, x1 - x0, b - top); ctx.save(); ctx.beginPath(); ctx.rect(x0, top, x1 - x0, b - top); ctx.clip();
  const cu = new Path2D(); for (let i = 0; i < 17; i++) { const X = x0 + 130 + i * 24; cu.moveTo(X, top); cu.quadraticCurveTo(X + 7 + 3 * sin(t * 0.8 + i), (top + b) / 2, X, b); } ctx.strokeStyle = 'rgba(255,70,130,0.30)'; ctx.lineWidth = 9; ctx.stroke(cu); neon(ctx, 'THE BLUE HOUR', -1660, top + 38, 34, CYAN, 1);
  light(ctx, () => { for (const [X, c] of [[-1700, '255,80,170'], [-1560, '80,220,255'], [-1430, '255,190,90']]) { const q = ctx.createLinearGradient(0, top, 0, b); q.addColorStop(0, `rgba(${c},0.40)`); q.addColorStop(1, `rgba(${c},0.05)`); ctx.fillStyle = q; ctx.beginPath(); ctx.moveTo(X - 8, top); ctx.lineTo(X + 8, top); ctx.lineTo(X + 74, b); ctx.lineTo(X - 74, b); ctx.fill(); } });
  // the stand, and the band on it: horn, drums, bass, piano
  const st = new Path2D(); st.rect(-1790, b - 34, 420, 34); ctx.fillStyle = '#3a1040'; ctx.fill(st); glow(ctx, st, PINK, PINKC, 1.3, 0.8); const s0 = b - 34, p = new Path2D(), sw = sin(t * 3.4), br = new Path2D(); person(p, SAX.x, s0, 1.12, 1, sw * 0.4); person(p, -1486, s0, 1.1, -1, 0); person(p, -1562, s0 - 16, 0.98, 1, 0); person(p, -1752, s0 - 10, 1, 1, 0); crowd(ctx, p, PINK, '#170a24');
  br.moveTo(SAX.x + 4, s0 - 78); br.quadraticCurveTo(SAX.x + 14, s0 - 76, SAX.x + 14, s0 - 60); br.lineTo(SAX.x + 17 + 2 * sw, s0 - 34); br.quadraticCurveTo(SAX.x + 25, s0 - 22, SAX.x + 33, s0 - 34); br.lineTo(SAX.x + 41 + 2 * sw, s0 - 52); glow(ctx, br, '#ffc94a', '#fff', 4, 1); const dm = new Path2D(); dm.arc(-1530, s0 - 22, 22, 0, PI * 2); dm.moveTo(-1492, s0 - 40); dm.ellipse(-1510, s0 - 42 - 2 * abs(sin(t * 6.8)), 18, 4, -0.1, 0, PI * 2); seg(dm, -1590, s0 - 58, -1562, s0 - 62); seg(dm, -1576, s0 - 60, -1576, s0); ctx.fillStyle = '#5a1c50'; ctx.fill(dm); glow(ctx, dm, SOD, SODC, 1.3, 0.9); const bs = new Path2D(); bs.ellipse(-1466, s0 - 34, 17, 32, 0.12, 0, PI * 2); seg(bs, -1470, s0 - 64, -1478, s0 - 118); ctx.fillStyle = '#7a3a1c'; ctx.fill(bs); glow(ctx, bs, SOD, SODC, 1.2, 0.8); const pn = poly([[-1786, s0], [-1786, s0 - 62], [-1752 - 12, s0 - 62], [-1764, s0 - 42], [-1738, s0 - 40], [-1738, s0]]); ctx.fillStyle = '#1a0a24'; ctx.fill(pn); glow(ctx, pn, CYAN, '#fff', 1.1, 0.7);
  // the floor: two couples; tables, a lamp on each; the bar, and one at it who keeps its hat on
  const q = new Path2D(); for (const [X, i] of [[-1330, 0], [-1240, 1]]) { const o = 8 * sin(t * 1.7 + i * 2); person(q, X - 9 + o, b, 1, 1, t * 3.4 + i, 0); person(q, X + 10 + o, b, 0.96, -1, t * 3.4 + i + 1, 1, 0, 0.2 + 0.2 * sin(t * 3.4 + i)); } crowd(ctx, q, 'rgba(255,170,220,0.8)', '#200f30'); for (const X of [-1856, -1200]) { const tb = new Path2D(); seg(tb, X - 24, b - 40, X + 24, b - 40); seg(tb, X, b - 40, X, b); glow(ctx, tb, SOD, SODC, 2, 0.8); light(ctx, () => lamp0(ctx, X, b - 52, 80, '255,170,80', 0.6)); ctx.fillStyle = '#fff0c8'; ctx.fillRect(X - 4, b - 56, 8, 14); }
  const ba = new Path2D(), bo = new Path2D(); ba.rect(-1168, b - 54, 78, 54); for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) bo.rect(-1164 + i * 12, b - 170 + r * 30, 6, 17); ctx.fillStyle = '#4a1c3c'; ctx.fill(ba); glow(ctx, ba, SOD, SODC, 1.2, 0.8); ctx.fillStyle = 'rgba(120,240,220,0.75)'; ctx.fill(bo); const fx = -1186; drawFigure(ctx, { x: fx, y: b - 30, s: 0.78, f: 1, dye: '#7fae8a', pose: 'stand', look: 0.3 + 0.2 * sin(t * 0.6) }, 1); const stl = new Path2D(); seg(stl, fx, b, fx, b - 28); seg(stl, fx - 12, b - 28, fx + 12, b - 28); glow(ctx, stl, IRONL, '#fff', 1.6, 0.8);
  light(ctx, () => { ctx.fillStyle = 'rgba(210,170,255,0.045)'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(x0 + 90 + i * 140 + 40 * sin(t * 0.2 + i), top + 60 + 26 * sin(t * 0.3 + i * 2), 130, 20, 0, 0, PI * 2); ctx.fill(); } }); ctx.restore();
  const fr = new Path2D(); seg(fr, x0, b - 130, x0, top, x1, top, x1, b - 130); glow(ctx, fr, PINK, PINKC, 1.5, 0.8);
  // on its roof: the tanks, on their legs; a line of washing; pigeons' loft
  for (const [a, c, H] of TANKS) { const k = new Path2D(), l = new Path2D(), m = (a + c) / 2; k.rect(a + 6, -H + 4, c - a - 12, 92); for (const y of [26, 50, 74]) seg(l, a + 6, -H + y, c - 6, -H + y); for (const s of [-1, 1]) { seg(l, m + s * 42, -H + 96, m + s * 50, -h); } seg(l, m - 42, -H + 96, m + 50, -h); seg(l, m + 42, -H + 96, m - 50, -h); const g2 = ctx.createLinearGradient(a, 0, c, 0); g2.addColorStop(0, '#2a1c38'); g2.addColorStop(0.6, '#5a3650'); g2.addColorStop(1, '#2a1c38'); ctx.fillStyle = g2; ctx.fill(k); glow(ctx, l, 'rgba(255,190,140,0.6)', '#fff', 1, 0.6); glow(ctx, k, SOD, SODC, 1.1, 0.7); }
  const cl = new Path2D(), wa = new Path2D(); cl.moveTo(-1650, -h - 96); cl.quadraticCurveTo(-1530, -h - 70, -1410, -h - 100); for (let i = 0; i < 6; i++) { const X = -1620 + i * 34, Yy = -h - 82, s = 5 * sin(t * 1.6 + i); wa.moveTo(X, Yy); wa.lineTo(X + 24, Yy); wa.lineTo(X + 22 + s, Yy + 38); wa.lineTo(X + 2 + s, Yy + 38); wa.closePath(); } ctx.strokeStyle = 'rgba(200,200,240,0.6)'; ctx.lineWidth = 1.1; ctx.stroke(cl); ctx.fillStyle = 'rgba(200,190,255,0.35)'; ctx.fill(wa); glow(ctx, wa, 'rgba(210,205,255,0.7)', '#fff', 0.9, 0.6);
}

export function drawTownMid(R, v, C) {
  if (v.x0 > -200) return; const { ctx } = R, t = R.t;
  // ---- the pavement over the station: brick, a main in it, the grating; and the club's roof, its skylight
  for (const S of [SLAB, CLUB]) if (inV(v, S.x0 - 20, S.x1 + 20)) { const p = new Path2D(), e = new Path2D(), y = -S.h; p.rect(S.x0, y, S.x1 - S.x0, S.d); ctx.fillStyle = '#15102a'; ctx.fill(p); ctx.save(); ctx.clip(p); strataUnder(R, [[S.x0, y], [S.x1, y]], v); ctx.restore(); seg(e, S.x0, y, S.x0, y + S.d, S.x1, y + S.d, S.x1, y); glow(ctx, e, S === SLAB ? CYAN : PINK, '#fff', 1.2, 0.6); }
  if (inV(v, GR.x - 120, GR.x + 120)) { const w = C.wind, p = new Path2D(); ctx.fillStyle = '#081420'; ctx.fillRect(GR.x - GR.w, -SLAB.h, GR.w * 2, SLAB.d); light(ctx, () => { const g = ctx.createLinearGradient(0, -SLAB.h, 0, -SLAB.h + SLAB.d); g.addColorStop(0, `rgba(255,226,170,${0.12 + 0.5 * w.warn})`); g.addColorStop(1, `rgba(150,230,255,${0.25 + 0.4 * w.warn})`); ctx.fillStyle = g; ctx.fillRect(GR.x - GR.w, -SLAB.h, GR.w * 2, SLAB.d); }); for (let x = GR.x - GR.w; x <= GR.x + GR.w; x += 12) seg(p, x, -SLAB.h, x, -SLAB.h + 12); seg(p, GR.x - GR.w, -SLAB.h + 12, GR.x + GR.w, -SLAB.h + 12); seg(p, GR.x - GR.w, -SLAB.h, GR.x - GR.w, -SLAB.h + SLAB.d); seg(p, GR.x + GR.w, -SLAB.h, GR.x + GR.w, -SLAB.h + SLAB.d); glow(ctx, p, SOD, SODC, 1.3, 0.9); }
  if (inV(v, -1620, -1480)) { const p = new Path2D(); ctx.fillStyle = 'rgba(255,180,220,0.5)'; ctx.fillRect(-1610, -CLUB.h, 120, CLUB.d); seg(p, -1610, -CLUB.h, -1610, -CLUB.h + CLUB.d); seg(p, -1490, -CLUB.h, -1490, -CLUB.h + CLUB.d); for (let x = -1580; x < -1490; x += 30) seg(p, x, -CLUB.h, x, -CLUB.h + 10); light(ctx, () => { const g = ctx.createLinearGradient(0, -CLUB.h - 150, 0, -CLUB.h); g.addColorStop(0, 'rgba(255,120,200,0)'); g.addColorStop(1, 'rgba(255,150,210,0.32)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-1610, -CLUB.h); ctx.lineTo(-1650, -CLUB.h - 150); ctx.lineTo(-1450, -CLUB.h - 150); ctx.lineTo(-1490, -CLUB.h); ctx.fill(); }); glow(ctx, p, PINK, PINKC, 1.2, 0.8); }
  // ---- what is stood on: the brightest lines
  const d = new Path2D(); for (const p of C.polys) { if (!inV(v, p[0][0], p[3][0])) continue; seg(d, p[0][0], p[0][1], p[1][0], p[1][1], p[2][0], p[2][1], p[3][0], p[3][1]); } ctx.strokeStyle = 'rgba(255,179,71,0.14)'; ctx.lineWidth = 14; ctx.stroke(d); glow(ctx, d, SOD, '#fffaf0', 2.2, 1);
  if (C.saucer.z >= 0 && inV(v, C.saucer.x - 420, C.saucer.x + 420)) saucer(ctx, C, t);
  const T = C.taxi; if (inV(v, T.x - 320, T.x + 320)) { car(ctx, T.x, -T.h - 2, 1, T.a, '#c98a14', SOD, t, { taxi: true, free: T.st === 'rank' || T.st === 'back', v: T.v }); }
}

export function drawTownFront(R, v, C) {
  if (v.x0 > -200) return; const { ctx } = R, t = R.t;
  // ---- under the pier: piles, and the river, and the lights in it
  if (inV(v, -9700, -7630)) {
    const x0 = v.x0 - 10, x1 = min(v.x1, -7640), y1 = max(v.y1, 60) + 20, g = ctx.createLinearGradient(0, -6, 0, 260); g.addColorStop(0, '#2a1a46'); g.addColorStop(0.3, '#121434'); g.addColorStop(1, '#05060f'); ctx.fillStyle = g; ctx.fillRect(x0, -4, x1 - x0, y1 + 4);
    light(ctx, () => { for (let i = floor(x0 / 60); i * 60 < x1; i++) { const X = i * 60 + 34 * hash(i), c = [SOD, SOD, PINK, CYAN][mod(i * 7, 4)]; if (X > x1 - 14) continue; ctx.fillStyle = c; for (let k = 0; k < 8; k++) { ctx.globalAlpha = (0.24 - 0.026 * k) * (0.6 + 0.4 * sin(t * 1.9 + i + k)); ctx.fillRect(X - 12 + 7 * sin(t * 1.2 + k * 1.3 + i), 22 + k * 15, 24, 3.4); } } const L = C.fest; if (L.lit > 0.05) lamp0(ctx, -7980, 40, 300, '255,190,90', 0.3 * L.lit); ctx.globalAlpha = 1; });
    const p = new Path2D(), e = new Path2D(), w = new Path2D(); for (let i = floor(x0 / 118); i * 118 < x1 - 30; i++) { const X = i * 118 + 40; p.rect(X, -6, 20, 170); seg(e, X, -6, X, 130); seg(e, X + 20, -6, X + 20, 130); w.moveTo(X - 12, 24 + 2 * sin(t * 2 + i)); w.quadraticCurveTo(X + 10, 32, X + 32, 24 + 2 * sin(t * 2 + i + 1)); } p.rect(x0, -20, x1 - x0, 18); seg(e, x0, -3, x1, -3); ctx.fillStyle = '#120c20'; ctx.fill(p); glow(ctx, e, 'rgba(255,170,110,0.5)', SODC, 1, 0.5); glow(ctx, w, CYAN, '#fff', 1.2, 0.5);
    const bd = new Path2D(); for (let X = floor(x0 / 24) * 24; X < x1; X += 24) seg(bd, X, -24, X, -8); ctx.strokeStyle = 'rgba(255,190,120,0.28)'; ctx.lineWidth = 1; ctx.stroke(bd); const wl = poly([[-7646, -26], [-7640, -26], [-7640, y1], [-7646, y1]]); glow(ctx, wl, SOD, SODC, 1.1, 0.6);
  }
  // ---- the wet street: what is over it lies in it; and cellar lights in the wall under the walk
  light(ctx, () => { const st = (X, c, w, a) => { if (!inV(v, X - 60, X + 60)) return; const y = X > SLAB.x0 && X < SLAB.x1 ? -SLAB.h : -lineH(X); ctx.fillStyle = c; for (let k = 0; k < 5; k++) { ctx.globalAlpha = a * (1 - k * 0.18); ctx.fillRect(X - w / 2 + k * 3 + 4 * sin(t * 1.6 + k + X), y + 5 + k * 11, w - k * 6, 4.5); } }; for (const q of FRONTS) { st(q[0] + q[1] * 0.35, q[4], q[1] * 0.4, 0.22); } st(-6195, CYAN, 260, 0.24); st(-5500, SOD, 330, 0.24); st(-2790, SOD, 260, 0.22); st(-1660, PINK, 200, 0.2); st(-1250, SOD, 150, 0.18); st(C.taxi.x + 100, SOD, 110, 0.26); ctx.globalAlpha = 1; });
  const cw = new Path2D(), cb = new Path2D(); for (let i = floor(max(v.x0, -7480) / 150); i * 150 < min(v.x1, -520); i++) { const X = i * 150 + 40; if (X > -4000 && X < -2180 || X < -7480) continue; const y = -min(lineH(X), lineH(X + 40)) + 78; (hash(i) < 0.4 ? cw : cb).rect(X, y, 34, 22); (hash(i) < 0.4 ? cw : cb).rect(X, y + 74, 34, 22); } ctx.fillStyle = 'rgba(255,190,110,0.45)'; ctx.fill(cw); ctx.fillStyle = 'rgba(90,80,150,0.22)'; ctx.fill(cb);
  // the station's edge: a yellow line, and drips from the stair
  if (inV(v, -3640, -2500)) { const p = new Path2D(); for (let x = -3636; x < -2510; x += 26) p.rect(x, 234, 15, 5); ctx.fillStyle = 'rgba(255,214,80,0.75)'; ctx.fill(p); }
  if (inV(v, -3980, -2190)) { const p = new Path2D(); seg(p, -3960, -262, -3650, 170); seg(p, -2510, 170, -2216, -262); for (const [a, b, c, d] of [[-3960, -200, -3650, 230], [-2510, 230, -2216, -200]]) for (let k = 0; k <= 6; k++) { const x = mix(a, c, k / 6), y = mix(b, d, k / 6); seg(p, x, y - 62, x, y); } glow(ctx, p, CYAN, '#fff', 1.4, 0.6); }
  // ---- the wind out of the grating
  const w = C.wind; if (w.k > 0.02 && inV(v, GR.x - 160, GR.x + 160)) light(ctx, () => { const g = ctx.createLinearGradient(GR.x - 80, 0, GR.x + 80, 0); g.addColorStop(0, 'rgba(255,240,210,0)'); g.addColorStop(0.5, `rgba(255,240,215,${0.26 * w.k})`); g.addColorStop(1, 'rgba(255,240,210,0)'); ctx.fillStyle = g; ctx.fillRect(GR.x - 80, -GR.up - 130, 160, GR.up + 330); const p = new Path2D(); for (let i = 0; i < 26; i++) { const u = mod(t * (1.5 + hash(i)) + hash(i + 7), 1), x = GR.x + (hash(i * 3) - 0.5) * 130, y = 200 - u * (GR.up + 340); seg(p, x, y, x + 3 * sin(t * 4 + i), y - 54); } ctx.strokeStyle = `rgba(255,248,230,${0.6 * w.k})`; ctx.lineWidth = 1.8; ctx.stroke(p); });
  if (inV(v, GR.x - 100, GR.x + 100)) { ctx.fillStyle = 'rgba(220,210,255,0.05)'; for (let i = 0; i < 5; i++) { const u = mod(t * 0.25 + i / 5, 1); ctx.beginPath(); ctx.arc(GR.x + 20 * sin(t + i), -SLAB.h - 10 - 120 * u, 16 + 40 * u, 0, PI * 2); ctx.fill(); } }
}
