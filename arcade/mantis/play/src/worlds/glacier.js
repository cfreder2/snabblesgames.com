/*
 * The glacier. World 7: the ice age. A blue-white night, an aurora, a low moon; ice lit
 * from inside in cyan; mammoths. Built by height (tools: map):
 *
 *   0  the steppe      x -8,400 to -380 (glacier-steppe.js): a camp of mammoth bone, and its hide;
 *                      a forest bent under its snow; a painted hall under the hill; a river that
 *                      froze as it fell, the slide down it, and the reindeer going over the flat
 *   1  the lake        a snow bank, then a frozen lake: the first ice, and a drift to stop
 *                      on. Out on the flat one patch is cracked: thin ice, over a hollow
 *   2  the floes       tabular bergs in black water, stepping up 340. Each is ice with snow
 *                      at its far end. LOW berg to berg, stopping on the snow; MIDDLE never
 *                      stopping: a jump from the ice keeps its speed; HIGH the snow moths
 *   3  the herd        mammoths walk right in file, behind a crevasse field that climbs
 *                      560. MIDDLE their backs; LOW the field under them, its crevasses
 *                      bridged by cracked ice; HIGH the icicles hanging from the cornice
 *   4  the run         700 down a long ice slope that takes you with it, three lips over
 *                      three gullies, prey over each. Miss a lip and the gully's snow is
 *                      the slow way
 *   5  the leads       sea ice at the run's foot, open water across it. LOW stop on a floe's
 *                      snow and hop the two floes drifting in the wide lead; MIDDLE keep the
 *                      run's speed and fly it; HIGH the buntings. A skin of thin ice last
 *   6  the shelf       you walk out on it. It cracks behind you: the slab, 900 long, dips,
 *                      then rears up on end as it drifts to the cliff, ice coming down on it
 *                      off the cliff top. Up it as it rises; from its top, the leap
 *   7  the cornice     a stair of snow plates over a crevasse, that goes from below as the
 *                      cliff goes: up it without stopping
 *   8  the stones      the crest: the flower in a ring of standing stones
 *
 * THE RULE: ICE. Nothing to push on, nothing to stop on. On ice you keep the speed you
 * land with, you leave its edge at the speed you reach it, and a slope of it takes you
 * down. Snow grips. THIN ICE (cracked) breaks a second after it is first stood on.
 *
 * What it says: in a cave under the first ice face, paintings: hunters, mammoths, and one
 * tall thin figure holding a flower. And under the lake, frozen in, a saucer.
 */
import { makeStem, makeVine, makeGround, makeDriven } from '../plants.js';
import { makeBug } from '../bugs.js';
import { makeMover } from '../traps.js';
import { glow, poly } from '../draw.js';   // (used only inside functions)
import { drawOther } from '../figure.js';
import { buildSteppe, STEPPE, STEPPE0, STEPPE_SECTIONS, drawSteppeBack, drawSteppeMid, drawSteppeFront } from './glacier-steppe.js';

const { sin, cos, min, max, abs, atan2, hypot, PI, floor, sign } = Math;
const smooth = u => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
const hash = n => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };
const lerp = (a, b, u) => a + (b - a) * u;

// ------------------------------------------------------------------ the lie of the land
const W0 = 40;                                   // the lake
const LAKE0 = 450, LAKE1 = 1300, HOLE0 = 990, HOLE1 = 1120, DEEP = 300;   // the frozen lake, its thin patch, the hollow's floor
const FLOES = [[1640, 1900, -30], [2480, 2670, -130], [3240, 3430, -235], [3570, 3720, -290]];
// between them, two loose floes riding the swell to and fro, out of step, snow on their backs (bare ice slid out from
// under whoever stood on it as it moved): the gaps either side open and close. Centre, half its length, height, phase
const BOBS = [[2190, 118, -80, 0], [2955, 108, -185, 2.4]], BOBA = 60, BOBW = 1.3;
const bobAt = ([cx, , y, ph], t) => ({ x: cx + BOBA * sin(t * BOBW + ph), y: y + 4 * sin(t * 1.9 + ph), a: 0.035 * sin(t * 1.1 + ph) });
const FACE = -340, ROOF0 = 3830, ROOF1 = 4130, CAVE = -110;   // the first ice face: its top, and the cave's floor under it
// the crevasse field: its floor climbs from F0 to F1
const F0 = 4440, F1 = 5940, FY0 = -20, FY1 = -560;
const fieldY = x => x <= F0 ? FY0 : x >= F1 ? FY1 : lerp(FY0, FY1, (x - F0) / (F1 - F0));
const CREV = [[4660, 4900], [5180, 5420], [5700, 5940]];
const TOP1 = -900, PLAT = 6280;                  // the head of the run
// the run: a line from RUN0 down to RUN1
const RUN0 = 6500, RUN1 = 8600, SHELF = -200;
const runY = x => lerp(TOP1, SHELF, (x - RUN0) / (RUN1 - RUN0));
const GULLY = [[6860, 7240], [7560, 7940], [8200, 8560]], LIP = 60, KICK = 22, SLIDE = 290;
// the leads: sea ice at the foot of the run, open water across it. A sheet, a lead, a floe
// (snow at its end), the wide lead with two floes drifting in it, and the shelf beyond
const LEAD = -120, SHEET1 = 9120, FLOEB = [9370, 9700], WIDE = [9700, 10300], DRIFT = [[9880, 80, 0], [10140, 80, 0.6]];
// the shelf and the bay
const SLAB0 = 10800, SLABL = 900, BAY = -110, CLIFFX = 12100, LEDGE = -900, SUMMIT = -1820;
// the cornice: thin plates of snow up from the ledge over a crevasse, that go as the cliff goes
const CORN0 = CLIFFX + 220, CPL = 84, CGAP = 22, CN = 14, CRISE = (LEDGE - SUMMIT) / CN, CORN1 = CORN0 + CN * (CPL + CGAP) - CGAP, CREVY = -470;
const XEND = CORN1 + 780;
// the thin lead: a skin of new ice over open water, in the shelf before the slab
const SKIN = [10420, 10620];
// the mammoths: four in file, and when you stand waiting for one they come on faster
const MX0 = 4060, MSP = 600, MLOOP = MSP * 4, MV = 115;
const MBACK = [[-240, -215], [-195, -262], [-110, -290], [-20, -316], [60, -350], [125, -338], [178, -372], [228, -352]];
const BREAK = 1.0, HEAL = 3.5;
const ICY = 820;   // the cornice over the herd's field: how far over it

const THEME = {
  sky: [[0, '#01030c'], [0.4, '#04112e'], [0.74, '#0a2c52'], [0.92, '#1f5f86'], [1, '#4f9cbc']],
  body: 'moon', stars: true, clouds: false, particles: 'fluff', layerVPar: 0.3, starCol: '200,235,255',
  layerCol: ['#071630', '#081c3a', '#0a2444'], layerEdge: ['rgba(130,205,255,0.13)', 'rgba(140,215,255,0.16)', 'rgba(170,230,255,0.2)'], haze: '6,24,50',
  layerGlow: 'rgba(20,80,130,',
  stemFill: '#0a2238', stemEdge: '#a8ecff', stemCore: '#f2fdff',
  leafFill: '#0b2a3a', leafEdge: '#7de8ff', leafCore: '#eaffff', vein: 'rgba(125,232,255,0.35)',
  bladeEdge: '#9fe8ff', bladeCore: '#f0ffff', vineEdge: '#bff4ff',
  padFill: '#0c2a3c', padEdge: '#7de8ff', padCore: '#e0ffff',
  ground: 'ice', groundFill: '#06162c', groundEdge: '#cfeeff', groundCore: '#ffffff', tuft: 'rgba(215,242,255,0.5)',
  water: 'rgba(1,3,9,0.96)', waterEdge: '#2f8fc4', waterCore: '#bfeaff', glint: '120,200,255',
  facet: 'rgba(125,232,255,0.2)', cattail: '#12304a', cattailEdge: '#9fe8ff',
  banner: '#bff4ff', island: '#06162c', islandEdge: 'rgba(125,232,255,0.5)',
};

// ------------------------------------------------------------------ what it draws of its own
const ICE = '#3df5ff', ICEC = '#eaffff', SNOW = '#f4fbff', WARM = '#ffb35a', HIDE = '#d08a52', IVORY = '#fff2cf';

function line(p, pts) { p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); }

// a mammoth, in its own space: feet at 0, facing right
function mammothPose(cx, t, k) {
  const y0 = fieldY(cx - 150), y1 = fieldY(cx + 150), a = atan2(y1 - y0, 300), by = (y0 + y1) / 2;
  return { cx, by, c: cos(a), s: sin(a), bob: 3 * sin(t * 2.6 + k * 2.1) };
}
const mw = (P, lx, ly) => [P.cx + lx * P.c - ly * P.s, P.by + lx * P.s + ly * P.c + P.bob];
// the herd's own clock (seconds of walking): it runs faster while you wait at the stair for them
const herd = { t: 0 };
const mamX = (k, ht = herd.t) => MX0 + ((MV * ht + k * MSP) % MLOOP + MLOOP) % MLOOP;
// (each goes off into the dark at the field's head, short of the stair up to the run: walked on to the loop's end
// it went into the stair, the steps cut through its body and its back lay over the top one. Its rider is
// thrown up onto the head of the run as it goes, as it was set down there before)
const MEND = 5850;
const mamA = cx => min(smooth((cx - MX0) / 110), 1 - smooth((cx - (MEND - 130)) / 130));
const mamHere = cx => cx > ROOF1 + 250 && cx < MEND;

function drawMammoth(R, cx, t, k, alpha) {
  const { ctx } = R, P = mammothPose(cx, t, k), ph = t * 2.6 + k * 2.1;
  ctx.save(); ctx.globalAlpha = alpha;
  // the far legs, then the near ones: pillars, lifted and set down in turn
  const leg = (lx, phase, far) => {
    const sw = sin(ph + phase), lift = max(0, cos(ph + phase)) * 16, fx = lx + sw * 26, w = far ? 19 : 23;
    const hip = mw(P, lx, -150), knee = mw(P, lx + sw * 10, -70 - lift * 0.5), foot = mw(P, fx, -lift);
    const p = new Path2D();
    line(p, [[hip[0] - w, hip[1]], [knee[0] - w * 0.86, knee[1]], [foot[0] - w * 0.9, foot[1]], [foot[0] + w * 1.05, foot[1]], [knee[0] + w * 0.86, knee[1]], [hip[0] + w, hip[1]]]); p.closePath();
    ctx.fillStyle = far ? '#070f1c' : '#0b1626'; ctx.fill(p);
    glow(ctx, p, HIDE, '#ffe6c8', 0.9, (far ? 0.3 : 0.6) * alpha);
  };
  leg(-170, 0, true); leg(95, PI, true);
  // the body: the dome of the head, the hump, the long slope down to the tail; its coat
  // hangs in a ragged skirt
  const out = [];
  for (const [x, y] of MBACK) out.push(mw(P, x, y));
  out.push(mw(P, 250, -292));
  // the trunk, swinging
  const tw = sin(ph * 0.5) * 14;
  out.push(mw(P, 268, -205), mw(P, 262 + tw * 0.5, -120), mw(P, 250 + tw, -52), mw(P, 266 + tw * 1.3, -22), mw(P, 240 + tw, -40), mw(P, 234 + tw * 0.5, -120), mw(P, 222, -196));
  out.push(mw(P, 196, -206), mw(P, 170, -150));
  for (let i = 0; i <= 12; i++) { const u = i / 12, lx = 160 - 345 * u; out.push(mw(P, lx, -108 + (i % 2 ? 16 : 0) + 6 * sin(ph + i))); }
  out.push(mw(P, -232, -140), mw(P, -252, -196));
  const body = poly(out);
  ctx.fillStyle = '#0b1626'; ctx.fill(body);
  // the shag: strokes down its side
  ctx.strokeStyle = 'rgba(208,138,82,0.22)'; ctx.lineWidth = 1.2; ctx.beginPath();
  for (let i = 0; i < 16; i++) { const lx = -210 + i * 27, a = mw(P, lx, -250 + 20 * hash(i + k * 9)), b = mw(P, lx - 8, -135 + 14 * hash(i * 3)); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  ctx.stroke();
  glow(ctx, body, HIDE, '#ffe6c8', 1.1, 0.7 * alpha);
  // the back you ride: the ridge of snow along it
  const back = new Path2D(); line(back, MBACK.map(([x, y]) => mw(P, x, y)));
  ctx.lineJoin = 'round'; ctx.strokeStyle = `rgba(234,251,255,${0.5 * alpha})`; ctx.lineWidth = 6; ctx.stroke(back);
  glow(ctx, back, '#9fe8ff', '#ffffff', 1.6, alpha);
  leg(-205, PI, false); leg(128, 0, false);
  // the tusks, long and curled; the ear; the eye
  const tusk = new Path2D(), a0 = mw(P, 212, -214), a1 = mw(P, 300, -100), a2 = mw(P, 352, -188), a3 = mw(P, 330, -246);
  tusk.moveTo(a0[0], a0[1]); tusk.bezierCurveTo(a1[0], a1[1], a2[0], a2[1], a3[0], a3[1]);
  glow(ctx, tusk, IVORY, '#ffffff', 2.2, alpha);
  const ear = poly([mw(P, 150, -318), mw(P, 128, -292), mw(P, 136, -250), mw(P, 160, -262), mw(P, 168, -300)]);
  ctx.fillStyle = '#0e1c30'; ctx.fill(ear); glow(ctx, ear, HIDE, '#ffe6c8', 0.7, 0.5 * alpha);
  const e = mw(P, 204, -300); ctx.fillStyle = `rgba(255,236,190,${0.9 * alpha})`; ctx.beginPath(); ctx.arc(e[0], e[1], 2.6, 0, PI * 2); ctx.fill();
  ctx.restore();
}

function drawFlower(ctx, x, y, r, open, t, alpha) {
  if (alpha <= 0.01) return;
  ctx.save(); ctx.globalAlpha = alpha;
  const stem = new Path2D(); stem.moveTo(x, y + r * 3.2); stem.quadraticCurveTo(x - r * 0.4, y + r * 1.6, x, y);
  glow(ctx, stem, '#7dffb8', '#eafff2', 0.9, 0.7);
  const p = new Path2D();
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * PI * 2 + t * 0.3, rr = r * (0.25 + 0.75 * open);
    p.moveTo(x, y); p.quadraticCurveTo(x + cos(a - 0.5) * rr, y + sin(a - 0.5) * rr, x + cos(a) * rr * 1.25, y + sin(a) * rr * 1.25);
    p.quadraticCurveTo(x + cos(a + 0.5) * rr, y + sin(a + 0.5) * rr, x, y);
  }
  ctx.fillStyle = `rgba(255,90,220,${0.25 + 0.3 * open})`; ctx.fill(p);
  glow(ctx, p, '#ff7ae0', '#fff0fb', 1, 0.5 + 0.5 * open);
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,150,235,${0.10 * open})`;
  ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, PI * 2); ctx.fill();
  ctx.restore();
}

// a standing stone
function stone(ctx, x, y, w, h, lean, seed, k) {
  const p = poly([[x - w / 2, y + 6], [x - w * 0.46 + lean * h * 0.3, y - h * 0.55], [x - w * 0.2 + lean * h, y - h], [x + w * 0.28 + lean * h, y - h * 0.94], [x + w * 0.5 + lean * h * 0.4, y - h * 0.4], [x + w / 2, y + 6]]);
  ctx.fillStyle = '#081a30'; ctx.fill(p);
  glow(ctx, p, '#9fdcff', '#ffffff', 1.1, k);
  // what is cut in it: a ring, and a stroke down
  ctx.strokeStyle = `rgba(255,122,224,${0.35 * k})`; ctx.lineWidth = 1.4; ctx.beginPath();
  const cx = x + lean * h * 0.6, cy = y - h * 0.62;
  ctx.arc(cx, cy, w * 0.16, 0, PI * 2); ctx.moveTo(cx, cy + w * 0.16); ctx.lineTo(cx - (seed % 2 ? 3 : -3), cy + w * 0.6); ctx.stroke();
}

// a snow bunting, the prey here: a round white bird, black wingtips and a tawny cap, in a
// quick flutter (drawn at the origin, facing the way it goes)
function bunting(ctx, b, t) {
  const f = b.vx < -4 ? -1 : 1, fl = sin(t * 24 + b.hx);
  ctx.scale(f * 1.2, 1.2);
  // the body: a round white bird with a short tail
  const body = new Path2D();
  body.ellipse(0, 0, 9, 6.5, -0.12, 0, PI * 2);
  body.moveTo(-7, 1); body.lineTo(-16, -1); body.lineTo(-15, 4); body.closePath();
  ctx.fillStyle = '#dceefa'; ctx.fill(body);
  glow(ctx, body, '#ffffff', '#ffffff', 0.8, 0.8);
  // the head, a tawny cap and cheek, an eye, a small beak
  const head = new Path2D(); head.arc(8, -5, 4.6, 0, PI * 2);
  ctx.fillStyle = '#f2f8ff'; ctx.fill(head);
  ctx.fillStyle = '#d89050'; ctx.beginPath(); ctx.ellipse(7.4, -8.2, 3.6, 1.8, -0.2, 0, PI * 2); ctx.fill();
  ctx.fillStyle = '#05080c'; ctx.beginPath(); ctx.arc(9.6, -5.4, 1.1, 0, PI * 2); ctx.fill();
  ctx.fillStyle = '#ffb860'; ctx.beginPath(); ctx.moveTo(12, -5.6); ctx.lineTo(15.6, -4.4); ctx.lineTo(12, -3.4); ctx.fill();
  // the wing, beating: white, its tip black
  const wy = -3 - 9 * fl, wing = new Path2D();
  wing.moveTo(-4, -2); wing.quadraticCurveTo(-6, wy - 2, -12, wy); wing.quadraticCurveTo(-2, wy + 2, 4, -2); wing.closePath();
  ctx.fillStyle = '#ffffff'; ctx.fill(wing);
  ctx.fillStyle = '#0a1018'; ctx.beginPath(); ctx.arc(-11, wy + 0.5, 2.6, 0, PI * 2); ctx.fill();
  glow(ctx, wing, '#bfe6ff', '#ffffff', 0.7, 0.6);
}

export default {
  id: 'glacier', name: 'THE GLACIER',
  par: 67,                       // the steppe 20 s (glaciersteppe: right held, jump tapped); from the bank, glacierrun, as a race: 43.3 to 56.7 s over four runs (the loose floes take a fall now and then)
  calm: 'glacier', ambience: 'marsh',
  theme: THEME,
  air: { mist: '150,225,255', mistA: 0.07, lantern: '215,245,255' },
  bloom: ['#eaffff', '#9fe8ff', '#ffb8f0'],
  // far off: ice mountains; nearer, seracs and a herd going the same way; nearest, drifts
  layerItem(L, rnd, x) {
    const r = rnd();
    if (L === 0) return r < 0.45 ? { kind: 'icepeak', x, h: 260 + rnd() * 420, w: 700 + rnd() * 700, ph: rnd() * 6, n: 6 + floor(rnd() * 4) } : { kind: 'drift', x, w: 500 + rnd() * 500, h: 30 + rnd() * 40, ph: rnd() * 6 };
    if (L === 1) return r < 0.16 ? { kind: 'farmam', x, s: 0.3 + rnd() * 0.16, ph: rnd() * 6 } : r < 0.6 ? { kind: 'serac', x, h: 80 + rnd() * 170, w: 60 + rnd() * 110, ph: rnd() * 6, lean: (rnd() - 0.5) * 0.3 } : { kind: 'drift', x, w: 300 + rnd() * 400, h: 24 + rnd() * 40, ph: rnd() * 6 };
    return r < 0.7 ? { kind: 'drift', x, w: 240 + rnd() * 360, h: 22 + rnd() * 40, ph: rnd() * 6 } : { kind: 'shard', x, h: 40 + rnd() * 100, w: 14 + rnd() * 24, lean: (rnd() - 0.5) * 0.7, ph: rnd() * 6 };
  },
  layerPath(fill, edge, glowP, it, x, t) {
    switch (it.kind) {
      case 'icepeak': {
        const pts = [];
        for (let k = 0; k <= it.n; k++) { const u = k / it.n, ridge = 1 - abs(u - 0.5) * 2; pts.push([x - it.w / 2 + it.w * u, k === 0 || k === it.n ? 0 : -it.h * ridge ** 1.2 * (0.62 + 0.38 * sin(k * 4.1 + it.ph))]); }
        fill.moveTo(pts[0][0], 0); for (const [px, py] of pts) fill.lineTo(px, py); fill.closePath();
        line(edge, pts);
        // facets: a line down from each ridge point, and light caught in one face
        for (let k = 1; k < it.n; k++) { const [px, py] = pts[k]; edge.moveTo(px, py); edge.lineTo(px + (k % 2 ? 26 : -18), py * 0.35); }
        const [gx, gy] = pts[it.n >> 1], [hx, hy] = pts[(it.n >> 1) + 1];
        glowP.moveTo(gx, gy); glowP.lineTo(hx, hy); glowP.lineTo(gx + 26, gy * 0.35); glowP.closePath();
        return true;
      }
      case 'serac': {
        // a tower of ice, square-cut and leaning, a smaller one beside it
        const w = it.w, h = it.h, l = it.lean * h;
        const pts = [[x - w / 2, 0], [x - w * 0.42 + l * 0.6, -h * 0.7], [x - w * 0.2 + l, -h], [x + w * 0.22 + l, -h * 0.92], [x + w * 0.4 + l * 0.5, -h * 0.5], [x + w * 0.5, -h * 0.46], [x + w * 0.86, -h * 0.5], [x + w * 0.94, 0]];
        fill.moveTo(pts[0][0], 0); for (const [px, py] of pts) fill.lineTo(px, py); fill.closePath();
        line(edge, pts); edge.moveTo(pts[2][0], pts[2][1]); edge.lineTo(x + l * 0.3, -h * 0.2);
        glowP.moveTo(pts[2][0], pts[2][1]); glowP.lineTo(pts[3][0], pts[3][1]); glowP.lineTo(pts[4][0], pts[4][1]); glowP.lineTo(x + l * 0.3, -h * 0.2); glowP.closePath();
        return true;
      }
      case 'farmam': {
        // one of a far herd, walking right
        const s = it.s, X = x + (t * 9) % 60, st = sin(t * 1.6 + it.ph) * 8 * s, P = (a, b) => [X + a * s, b * s];
        const pts = [P(-240, -215), P(-195, -262), P(-110, -290), P(-20, -316), P(60, -350), P(125, -338), P(178, -372), P(228, -352), P(250, -292), P(266, -200), P(256, -60), P(236, -60), P(224, -196), P(170, -150), P(160, -108), P(-190, -108), P(-250, -196)];
        fill.moveTo(pts[0][0], pts[0][1]); for (const [px, py] of pts) fill.lineTo(px, py); fill.closePath();
        for (const [lx, d] of [[-190, st], [-130, -st], [80, -st], [135, st]]) fill.rect(X + lx * s - 20 * s + d, -150 * s, 40 * s, 150 * s);
        line(edge, pts.slice(0, 9));
        edge.moveTo(X + 212 * s, -214 * s); edge.quadraticCurveTo(X + 330 * s, -120 * s, X + 334 * s, -240 * s);
        return true;
      }
      case 'drift': {
        fill.moveTo(x - it.w / 2, 0); fill.quadraticCurveTo(x - it.w * 0.1, -it.h * 2, x + it.w / 2, 0); fill.closePath();
        edge.moveTo(x - it.w / 2, 0); edge.quadraticCurveTo(x - it.w * 0.1, -it.h * 2, x + it.w / 2, 0);
        return true;
      }
      case 'shard': {
        const l = it.lean * it.h;
        fill.moveTo(x - it.w / 2, 0); fill.lineTo(x + l, -it.h); fill.lineTo(x + it.w / 2, 0); fill.closePath();
        edge.moveTo(x - it.w / 2, 0); edge.lineTo(x + l, -it.h); edge.lineTo(x + it.w / 2, 0); edge.moveTo(x + l, -it.h); edge.lineTo(x + it.w * 0.1, 0);
        glowP.moveTo(x + l, -it.h); glowP.lineTo(x + it.w / 2, 0); glowP.lineTo(x + it.w * 0.1, 0); glowP.closePath();
        return true;
      }
    }
    return false;
  },
  /* A minor, all three: the glacier at night (bells and a choir in a very long echo, almost
     no pulse); the herd (the same, given feet: a heavy walking bass and toms); the calving
     (twice the pace, in on a crash). */
  moods: {
    glacier: { bpm: 60, steps: 16, root: 57, mode: 'minor', prog: [0, 5, 3, 0, 0, 5, 6, 4],
      lead: { inst: 'bell', oct: 1, rhythm: 'x.......x.....x.', vol: 0.3 },
      bass: { inst: 'tri', pat: 'R...............', vol: 0.5 },
      comp: { inst: 'bell', kind: 'arp', pat: '....x.....x.....', vol: 0.11, oct: 2 },
      pad: { inst: 'choir', vol: 0.24 },
      drums: { shaker: '........x.......' }, echo: 0.6 },
    herd: { bpm: 84, steps: 16, root: 57, mode: 'minor', prog: [0, 0, 5, 6, 0, 0, 3, 4],
      lead: { inst: 'brass', oct: 0, rhythm: 'x.....x...x.....', vol: 0.3 },
      bass: { inst: 'bass', pat: 'R...R..5R...R.5.', vol: 0.62 },
      comp: { inst: 'bell', kind: 'arp', pat: '..x...x...x...x.', vol: 0.1, oct: 2 },
      pad: { inst: 'choir', vol: 0.18 },
      drums: { kick: 'x.......x.......', tom: 'x...x..xx...x.x.', timp: 'x...............' }, echo: 0.38 },
    calving: { bpm: 160, steps: 16, root: 57, mode: 'harmonic', prog: [0, 5, 3, 4, 0, 5, 6, 4], enter: 'crash',
      lead: { inst: 'pulse', oct: 1, rhythm: 'x.xx.x.xx.x.x.xx', vol: 0.33 },
      bass: { inst: 'bass', pat: 'RORORORORORORORO', vol: 0.5 },
      comp: { inst: 'brass', kind: 'chord', pat: 'x.....x...x.....', vol: 0.2 },
      pad: { inst: 'choir', vol: 0.12 },
      drums: { kick: 'x.x.x.x.x.x.x.x.', snare: '....X.......X...', hat: 'xxxxxxxxxxxxxxxx', timp: 'x.......x.......', tom: '..........x..x.x' }, echo: 0.16 },
  },
  // for `beatable` (the generic player): the shelf is its own scenario (tools/worlds/glacier.mjs)
  sections: [
    ...STEPPE_SECTIONS,
    ['the lake', 80, 1340],
    ['the floes', 1340, 3900],
    ['the herd, under it', 3900, 6360, [3910, FACE - 40]],
    ['the run', 6360, 8700, [6370, TOP1 - 40]],
    ['the leads', 8700, 10700, [8710, SHELF - 40]],
    ['the shelf', 10700, CLIFFX + 100, [10710, SHELF - 40]],
    ['the cornice', CLIFFX + 100, CORN1 + 120, [CLIFFX + 110, LEDGE - 40]],
    ['the stones', CORN1 + 120, XEND - 400, [CORN1 + 130, SUMMIT - 40]],
  ],

  build() {
    const plants = [], bugs = [], steppe = buildSteppe();
    const add = p => (plants.push(p), p);
    const calm = (type, x, y) => { const b = makeBug(type, x, y, { calm: true }); b.draw = bunting; bugs.push(b); return b; };
    herd.t = 0;
    const icy = p => Object.assign(p, { ice: true, icy: true, paved: true });
    const berg = (x0, x1, y) => icy([[x0 - 16, 34], [x0, y], [x1, y], [x1 + 16, 34]]);
    const shelf = (x0, x1, y, d, o) => Object.assign([[x0, y], [x1, y]], { under: d, block: true }, o);
    const wall = (x, y0, y1) => Object.assign([[x, y0], [x, y1]], { slick: true });
    // where the snow lies on ice: [x0, x1]. On it you grip
    const snow = [[LAKE0 - 40, LAKE0 + 30], ...FLOES.map(([x0, x1], i) => [x1 - (i % 2 ? 100 : 86), x1 + 20])];
    const snowAt = (x, p) => snow.some(s => x >= s[0] && x <= s[1] && (!s[2] || s[2] === p));

    // -------------------------------------------------------------- ground and water
    // the run: the plateau and the first slope; then each gully's snow, the ramp out of it,
    // and the slope beyond, to a lip
    const lipOf = xn => [[xn - LIP, runY(xn - LIP)], [xn, runY(xn) - KICK]];
    const runs = [];
    {
      let p = [[F1, FY1], [6100, FY1], [6100, FY1 - 113], [6190, FY1 - 113], [6190, FY1 - 226], [PLAT, FY1 - 226], [PLAT, TOP1], [RUN0, TOP1]];
      for (const [xn, xf] of GULLY) {
        p.push(...lipOf(xn)); runs.push(icy(p));
        const yn = runY(xn), yf = runY(xf);
        p = [[xn - 26, yn + 150], [xn - 8, yn + 190], [xf - 120, yf + 96], [xf, yf]];
      }
      // the run's foot: snow to stop on, then the first sheet of sea ice to the first lead
      p.push([8560, runY(8560)], [8620, SHELF], [SHEET1, SHELF], [SHEET1 + 16, 34]); runs.push(icy(p));
    }
    // where the run is a slide: the slopes and their lips (not the gullies, not the ends)
    const slides = [[RUN0 - 20, GULLY[0][0]], [GULLY[0][1], GULLY[1][0]], [GULLY[1][1], GULLY[2][0]], [GULLY[2][1], 8540]];
    const slideAt = x => slides.some(s => x >= s[0] && x <= s[1] + 2);
    // the shelf: ice out from the wide lead, snow the last of it before the slab
    const shelfPoly = icy([[WIDE[1] - 16, 34], [WIDE[1], SHELF], [SKIN[0], SHELF]]), shelf2 = icy([[SKIN[1], SHELF], [SLAB0, SHELF]]);
    snow.push([F1, RUN0 - 20], ...GULLY.map(([xn, xf], i) => [xn - 30, xf - 2, runs[i + 1]]), [8540, 8800], [FLOEB[1] - 80, FLOEB[1] + 20], [SLAB0 - 170, SLAB0 + 4]);

    const ground = add(makeGround([
      // 1: the bank; the lake's ice, in two sheets, the thin patch between them; the far shore and its drift
      Object.assign([...STEPPE.map(q => q.slice()), [LAKE0, 0]], { paved: true }), ...steppe.polys,
      icy(shelf(LAKE0, HOLE0, 0, 30)), icy(shelf(HOLE1, LAKE1, 0, 30)),
      Object.assign([[LAKE0, DEEP], [880, DEEP], [960, 120], [1150, 120], [1215, DEEP], [LAKE1, DEEP]], { paved: true, low: true, hollow: true }),
      [[LAKE1, 0], [1385, 0], [1425, -30], [1470, -6], [1500, 0], [1512, 34]],
      // 2: the floes
      ...FLOES.map(([x0, x1, y]) => berg(x0, x1, y)),
      // the first ice face: the cave's floor, a ledge in it, and its roof (the way on)
      Object.assign([[3735, 34], [3748, CAVE], [ROOF1, CAVE]], { paved: true, low: true }),
      shelf(4020, 4120, CAVE - 95, 22, { paved: true, low: true }),
      shelf(ROOF0, ROOF1, FACE, 60),
      // 3: the stair down to the field, and the field: four slabs, three crevasses
      [[ROOF1, FACE], [4260, FACE], [4260, FACE + 107], [4350, FACE + 107], [4350, FACE + 214], [F0, FACE + 214], [F0, FY0], [CREV[0][0], fieldY(CREV[0][0])]],
      [[CREV[0][1], fieldY(CREV[0][1])], [CREV[1][0], fieldY(CREV[1][0])]],
      [[CREV[1][1], fieldY(CREV[1][1])], [CREV[2][0], fieldY(CREV[2][0])]],
      // 4: the stair up, the plateau, the run
      ...runs,
      // 5: the leads: a floe between them, and the shelf
      berg(FLOEB[0], FLOEB[1], SHELF - 10),
      shelfPoly, shelf2,
      // 6, 7: the cliff: the ledge you leap to, the crevasse the cornice hangs over, the summit's crest
      wall(CLIFFX, 40, LEDGE + 6),
      [[CLIFFX, LEDGE], [CORN0 - 20, LEDGE], [CORN0 - 6, CREVY + 60]],
      // (the summit's face over the crevasse: a fall from the cornice is caught on it, and it is the slow way up, a
      // long cling and climb lit from the water below)
      [[CORN1 + 6, CREVY + 60], [CORN1 + 20, SUMMIT], [CORN1 + 200, SUMMIT], [CORN1 + 340, SUMMIT - 40], [XEND - 120, SUMMIT - 40], [XEND - 60, SUMMIT - 120], [XEND, SUMMIT - 120], [XEND, SUMMIT - 760]],
    ]));
    const water = [
      { x0: 1500, x1: 3742, y: W0 },
      ...CREV.map(([x0, x1]) => ({ x0: x0 - 2, x1: x1 + 2, y: fieldY(x0) + 330 })),
      { x0: SHEET1, x1: FLOEB[0], y: LEAD }, { x0: FLOEB[1], x1: WIDE[1], y: LEAD },
      { x0: SKIN[0], x1: SKIN[1], y: LEAD },
      { x0: SLAB0 - 6, x1: CLIFFX + 6, y: BAY },
      { x0: CORN0 - 20, x1: CORN1 + 20, y: CREVY },
    ];

    // -------------------------------------------------------------- thin ice
    // a plate of cracked ice: a deck that is there until a second after it is first stood on
    const plates = [];
    const plate = (x0, y0, x1, y1, o = {}) => {
      const p = { x0, y0, x1, y1, st: 0, T: 0, ...o }, a = atan2(y1 - y0, x1 - x0), half = hypot(x1 - x0, y1 - y0) / 2;
      p.pl = add(makeMover(half, t => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 + 7 + (p.st === 2 ? 6000 : p.st === 1 ? p.T * 5 + sin(t * 70) * 1.2 : 0), a }), { r: 7, kind: 'thinice' }));
      if (!o.snow) p.pl.chains[0].ice = true;
      p.pl.thin = p;
      plates.push(p); return p;
    };
    const lakePlate = plate(HOLE0, 0, HOLE1, 0, { lake: true });
    for (const [x0, x1] of CREV) { const xm = (x0 + x1) / 2; plate(x0, fieldY(x0), xm, fieldY(xm)); plate(xm, fieldY(xm), x1, fieldY(x1)); }
    { const xm = (SKIN[0] + SKIN[1]) / 2; plate(SKIN[0], SHELF, xm, SHELF); plate(xm, SHELF, SKIN[1], SHELF); }
    // the cornice: a stair of snow plates hung over the crevasse, each a little higher. They
    // hold a second, as thin ice does; and once you are on them the cliff goes behind you,
    // plate after plate (cornice.w: seconds since it started to go)
    const cornice = { w: -1, plates: [] };
    for (let i = 0; i < CN; i++) {
      const x0 = CORN0 + i * (CPL + CGAP), y = LEDGE - CRISE * (i + 1) + 10;
      const p = plate(x0, y + 6, x0 + CPL, y - 6, { snow: true, cornice: i });
      p.pl.noDraw = true; cornice.plates.push(p);
    }
    const CWAVE = 1.8, CPITCH = 0.74;   // the first goes this long after you step on; then one each CPITCH
    // where two surfaces meet flush, and are walked across as one: x, y, and whether each side is there
    const yes = () => true, has = p => () => p.st !== 2;
    const seams = [{ x: LAKE0, y: 0, l: yes, r: yes }, { x: LAKE1, y: 0, l: yes, r: yes }, { x: ROOF1, y: FACE, l: yes, r: yes }];
    for (let i = 0; i < plates.length; i++) {
      const p = plates[i], q = plates[i - 1], joined = q && q.x1 === p.x0;
      if (p.cornice !== undefined) continue;   // (stepped, not flush: each is jumped to)
      if (!joined) seams.push({ x: p.x0, y: p.y0, l: yes, r: has(p) });
      const n = plates[i + 1], next = n && n.x0 === p.x1;
      seams.push({ x: p.x1, y: p.y1, l: has(p), r: next ? has(n) : yes });
    }

    // -------------------------------------------------------------- 0: the steppe
    steppe.hang({ add, calm });

    // -------------------------------------------------------------- 1: the lake
    // (nothing grows here but what the walk leaves)

    // -------------------------------------------------------------- 2: the floes
    // one over the first berg, high: taken from a jump on it, not from the shore (a way-bug low over
    // its near end was struck from the bank, and threw you clean over the berg into the next one's side)
    calm('moth', 1800, -200);
    // the snow moths: a line over the bergs, from a jump off the second to the top of the face
    // (it ends short of the face: run on to the top it was the whole crossing, and the bergs were scenery)
    // the buntings: apart, one high over each fixed berg past the first, taken from a jump on it (a line of them
    // over the bergs was a fling over the whole crossing, loose floes and all)
    calm('moth', 2575, -400); calm('gnat', 3335, -500); calm('moth', 3650, -560);
    // the loose floes
    const bobs = BOBS.map((B, k) => { const pl = add(makeMover(B[1], t => bobAt(B, t), { r: 9, kind: 'floe' })); pl.noDraw = true; pl.bob = k; return pl; });
    // (it ends over the third berg: on to the face it was the whole crossing, and the bergs were scenery)

    // -------------------------------------------------------------- 3: the herd
    const mammoths = [0, 1, 2, 3].map(k => {
      const pts = MBACK.map(([x, y]) => [MX0 + x, FY0 + y + 6000]);
      const pl = add(makeDriven('mammoth', pts, pts.map(() => 5), (pl, t) => {
        const cx = mamX(k), here = mamHere(cx), P = mammothPose(cx, t, k), N = pl.chains[0].nodes;
        for (let i = 0; i < N.length; i++) { const q = mw(P, MBACK[i][0], MBACK[i][1]), n = pl.nodes[N[i]]; n.x = q[0]; n.y = q[1] + (here ? 0 : 6000); }
      }));
      pl.mammoth = k; pl.noDraw = true;   // (its back is drawn with it, fading as it fades: drawn by the engine it stayed bright)
      return pl;
    });
    // the icicles: long ropes of ice from the cornice, over the backs
    const ICI = [4520, 4830, 5140, 5450, 5760, 6060];
    // (the cornice hangs 820 over the field, not 960 (its icicles end where they did): at 960 it was never on screen, and the icicles were white
    // lines down from the top edge of it)
    for (const [i, x] of ICI.entries()) add(makeVine(x, fieldY(x) - ICY, { len: 170, r: 3.4, seed: 40 + i, leaves: false }));
    // prey between the backs, and one over each crevasse
    // (few, and apart: a line of them was a way past the whole herd in three seconds)
    calm('moth', 4780, fieldY(4780) - 150); calm('moth', 5820, fieldY(5820) - 150);

    // -------------------------------------------------------------- 4: the run
    for (const [xn] of GULLY) { calm('moth', xn + 170, runY(xn) - 150); calm('gnat', xn + 330, runY(xn) - 70); }

    // -------------------------------------------------------------- 5: the leads
    /* Two floes drift in the wide lead, to and fro on the swell, snow on their backs (they
       grip: somewhere to land). LOW: stop on the snow at the near floe's end and hop floe to
       floe. MIDDLE: never stop: the run's speed, kept on the ice, carries a jump and a glide
       over the whole lead. HIGH: the buntings over it. */
    const drift = DRIFT.map(([cx, a, ph], k) => {
      const at = t => ({ x: cx + a * sin(t * 0.95 + ph), y: SHELF - 6 + 3 * sin(t * 1.7 + k), a: 0.025 * sin(t * 1.3 + ph) });
      const pl = add(makeMover(66, at, { r: 9, kind: 'floe' }));
      pl.noDraw = true; pl.floe = k; pl.at = at;
      return pl;
    });
    // (one over each lead, high, and apart: a line of them was the whole crossing in two seconds)
    calm('moth', 9260, SHELF - 300); calm('moth', 10010, SHELF - 330);

    // -------------------------------------------------------------- 6: the shelf
    /* The slab. At rest it is the end of the shelf. Walk out on it and it goes:
       T counts from the crack. It dips its far end (dip), then rears: the far end comes up
       as the near end goes under, and it drifts to the cliff (up), stands there, and sinks.
       While it rears, ice breaks off the cliff top and comes down on it. */
    const slab = { st: 'rest', T: 0, deaths: 0 };
    const TIP = 7.6, HOLD = 14.5, SINK = 19.5;
    const falls = [];   // ice off the cliff: {x, y, vy, tx, ty, warn, st: 'warn'|'fall'|'gone', s}
    const FALLT = [2.3, 3.7, 5.1];
    const slabAt = () => {
      const T = slab.st === 'rest' ? 0 : slab.T;
      const dip = smooth(T / 0.9) * (1 - smooth((T - 1.1) / 1.6)), up = smooth((T - 1.2) / (TIP - 1.2)), dn = smooth((T - HOLD) / (SINK - HOLD));
      return { x: SLAB0 + SLABL / 2 + 535 * up, y: SHELF + 10 + 24 * dip + (-470 - SHELF) * up + 760 * dn, a: 0.11 * dip - 1.08 * up - 0.3 * dn };
    };
    const slabPl = add(makeMover(SLABL / 2, slabAt, { r: 10, kind: 'slab' }));
    seams.push({ x: SLAB0, y: SHELF, l: yes, r: () => slab.st === 'rest' });
    slabPl.slab = slab; slabPl.noDraw = true;
    calm('moth', SLAB0 + 760, SHELF - 130);   // out at its end: what you walk out for
    // up the slab as it rears, and from its top up the cornice: the high way
    for (const [x, y] of [[SLAB0 + 520, SHELF - 330], [SLAB0 + 760, SHELF - 560]]) calm('moth', x, y);
    calm('moth', CORN0 + 520, LEDGE - 420);   // (one, out over the crevasse: a chain of them was a lift past the climb)

    // -------------------------------------------------------------- 7: the stones
    // the crest: up from the cornice's top to the ring, the buntings feeding along it
    const FLOWX = XEND - 160;
    const door = add(makeStem(FLOWX, SUMMIT - 40, { height: 520, seed: 71, flower: 300, goal: true, branches: [
      { at: 0.35, ang: -1.0, len: 130 }, { at: 0.6, ang: 1.0, len: 140 }, { at: 0.82, ang: -1.0, len: 110 }] }));
    // (the first is past a strike's reach from the cornice's plates: struck from them, at 260 in, it pulled you short
    // into the summit's sheer face and down into the crevasse)
    for (const [x, y] of [[CORN1 + 420, SUMMIT - 100], [FLOWX - 120, SUMMIT - 170]]) calm('moth', x, y);
    // an avenue of them up the crest, and the ring round the flower (all behind the way: [x, w, h, lean])
    const crestY = x => x < CORN1 + 200 ? SUMMIT : x < CORN1 + 340 ? lerp(SUMMIT, SUMMIT - 40, (x - CORN1 - 200) / 140) : SUMMIT - 40;
    const STONES = [[CORN1 + 120, 46, 170, 0.06], [CORN1 + 260, 50, 210, -0.05], [FLOWX - 360, 64, 280, 0.04], [FLOWX - 250, 60, 320, -0.04], [FLOWX - 130, 52, 360, 0.05], [FLOWX + 90, 56, 380, -0.05]];

    // (two on the field: its slabs slope, and sloping ground is not footing to be put back on)
    const checkpoints = [...steppe.checkpoints, ...[[80, 0], [1340, 0], [2575, -130], [3900, FACE], [4540, fieldY(4540)], [5040, fieldY(5040)], [5560, fieldY(5560)], [6360, TOP1], [8700, SHELF], [10700, SHELF], [CLIFFX + 100, LEDGE], [CORN1 + 120, SUMMIT]].map(([x, y]) => ({ x, y }))];
    const hints = [
      ...steppe.hints,
      { x: 330, y: -250, title: 'THE GLACIER', line: 'ice: nothing to push on, nothing to stop on · snow grips' },
      { x: 1760, y: -330, title: 'THE FLOES', line: 'ice keeps the speed you land with · stop on the snow, or never stop · the loose floes come and go' },
      { x: 4010, y: FACE - 330, title: 'THE HERD', line: 'step onto a back as it passes · below them, keep moving: cracked ice breaks' },
      { x: 6400, y: TOP1 - 300, title: 'THE RUN', line: 'it takes you with it · jump from the lips' },
      { x: 8740, y: SHELF - 330, title: 'THE LEADS', line: 'keep the run\'s speed and fly the lead · or stop on the snow and take the floes' },
      { x: 10560, y: SHELF - 360, title: 'THE SHELF', line: 'walk out on it' },
      { x: CORN0 - 60, y: LEDGE - 300, title: 'THE CORNICE', line: 'the cliff is going too · do not stop' },
      { x: FLOWX - 360, y: SUMMIT - 470, title: 'THE STONES', line: 'a flower is a door · {up} the stem' },
    ];
    const inHollow = (x, y) => x > LAKE0 && x < LAKE1 && y > 24;
    const other = { t: -1 };   // the other mantis: -1 not yet, then seconds since it was seen
    const shards = [];         // broken ice, falling: {x, y, vx, vy, a, va, s, life}
    let gsWas = 0, vxWas = 0, vyWas = 0, stateWas = 'air', plWas = null, leapt = false, hopT = 0, hopV = 0, wasDead = false, hollowA = 0, crackT = 0;

    const world = {
      plants, bugs, water, checkpoints, hints, ground, goal: door.flowers[0],
      theme: 'glacier', name: 'THE GLACIER', goalName: 'THE STONES', subtitle: 'ten thousand winters ago',
      checkpoint: checkpoints[0], spawn: { x: STEPPE0 + 170, y: -150 }, killY: 700,
      bounds: { x0: STEPPE0, x1: XEND }, steppe,
      confine(m, px, py) { if (m.pos.x < 0) steppe.confine(m, px, py); },
      inCave: () => false,   // (goes with confine: the test player asks)
      secrets: [
        { id: 'cave', x: 3950, y: CAVE - 30, r: 120, title: 'THE PAINTED CAVE', line: 'they drew what they saw: the herd, themselves, and the one with the flower' },
        { id: 'petal', x: 700, y: DEEP - 40, r: 120, title: 'A PETAL', line: 'under the lake, in the ice: it was here before the ice was' },
        ...steppe.secrets,
      ],
      waterAt(x) { for (const w of water) if (x >= w.x0 && x <= w.x1) return w.y; return null; },
      // for the tests, and for whoever draws it
      plates, lakePlate, slab, slabPl, mammoths, other, mamX, fieldY, runY, snowAt, herd, drift, bobs, FLOES, cornice, falls,
      SLAB0, CLIFFX, LEDGE, CORN0, CORN1, SUMMIT,
      slabTop() { const N = slabPl.chains[0].nodes, n = slabPl.nodes[N[N.length - 1]]; return { x: n.x, y: n.y }; },
      // on the shelf's slab a fall goes back to the shelf's checkpoint, and the slab with it
      noFoot: x => x > SLAB0 - 80 && x < CLIFFX,

      update(dt, t, m, fx, inp) {
        steppe.update(dt, t, m, fx, inp);
        const alive = m.state !== 'dead', on = m.state === 'ground' && m.surf ? m.surf.ch : null, pl = on && on.plant;
        // ---- the other mantis: once, as you first come along the bank
        if (other.t < 0) { if (alive && inp && m.pos.x > 360) other.t = 0; } else other.t += dt;

        // ---- ice. What is underfoot: snow grips; ice does not; the run's ice goes downhill
        let ice = false;
        if (on) {
          if (on.poly && on.poly.icy) {
            const x = m.pos.x, sl = slideAt(x) && on.poly === runs.find(r => x >= r[0][0] && x <= r[r.length - 1][0]);
            ice = !snowAt(x, on.poly);
            // (it gives a little to push on, and less than that to stop on)
            const braking = !inp || inp.stick.x * m.gs <= 0.2 * abs(m.gs);
            on.ice = ice ? (sl ? 0.5 : braking ? 0.05 : 0.12) : false; on.belt = ice && sl ? SLIDE : 0;
          } else if (on.ice) ice = true;
          // landed on it: you keep the speed you came down with (the ground takes two thirds of it)
          if (stateWas !== 'ground' && m.sf && (ice || hopT > 0)) {
            const f = m.sf, vt = hopT > 0 ? hopV : (vxWas - (f.vx || 0)) * f.tx + (vyWas - (f.vy || 0)) * f.ty;
            if (abs(vt) > abs(m.gs)) m.gs = max(-460, min(460, vt));
          }
          // at an end of what you stand on
          if (m.blockDir && alive) {
            const dir = m.blockDir > 0 ? 1 : -1, fy = m.pos.y + 22;
            const s = seams.find(s => abs(s.x - m.pos.x) < 40 && abs(s.y - fy) < 46);
            const push = inp ? inp.stick.x * dir > 0.3 : false, sliding = ice && gsWas * dir > 150;
            if (s && (dir > 0 ? s.r() : s.l()) && (push || sliding)) {
              // a seam: walked straight across, at the pace you had
              hopV = dir * max(abs(gsWas), 70); hopT = 0.25;
              m.leaveSurface(); m.blockDir = 0; m.pos.x = s.x + dir * 12; m.vel.x = hopV; m.vel.y = 0;
            } else if (sliding) {
              // an edge of ice, met at speed: there is nothing to stop on. You go off it
              const f = m.sf || { tx: 1, ty: 0 }, v = gsWas;
              m.leaveSurface(); m.blockDir = 0; m.coyote = 0.1; m.vel.x = f.tx * v; m.vel.y = f.ty * v;
              if (fx && abs(v) > 320) fx.sfx('release', abs(v));
            }
          }
        }
        if (hopT > 0) hopT -= dt;

        // ---- the cornice: it starts to go when you first set foot on it, and is whole again
        // once you are back on the ledge
        if (cornice.w < 0) { if (alive && pl && pl.thin && pl.thin.cornice !== undefined) { cornice.w = 0; if (fx) { fx.sfx('boom', 0.4); fx.shake(6); } } }
        else {
          cornice.w += dt;
          if (alive && m.state === 'ground' && m.pos.x < CORN0 - 40 && m.pos.y > LEDGE - 60) { cornice.w = -1; for (const p of cornice.plates) { p.st = 0; p.T = 0; } }
        }

        // ---- thin ice
        for (const p of plates) {
          const here = pl === p.pl, cor = p.cornice !== undefined;
          if (p.st === 0) {
            if (here && alive) { p.st = 1; p.T = 0; if (fx) { fx.sfx('knock'); fx.sfx('strike'); } }
            // the cornice going, from the ledge up: a moment's shiver, then it breaks
            else if (cor && cornice.w >= CWAVE + p.cornice * CPITCH) { p.st = 1; p.T = BREAK - 0.3; }
          }
          else if (p.st === 1) {
            p.T += dt;
            if (fx && here && Math.random() < dt * 14) fx.shake(1.6);
            if (p.T >= BREAK) {
              p.st = 2; p.T = 0;
              if (here) { m.leaveSurface(); m.vel.y = max(m.vel.y, 40); }
              const n = 9, cx = (p.x0 + p.x1) / 2;
              for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; shards.push({ x: lerp(p.x0, p.x1, u), y: lerp(p.y0, p.y1, u), vx: (hash(i + cx) - 0.5) * 120, vy: -40 - 90 * hash(i * 3 + cx), a: hash(i) * 6, va: (hash(i * 7) - 0.5) * 9, s: 9 + 12 * hash(i * 5), life: 1.4, snow: cor }); }
              if (fx) { fx.sfx('impact'); fx.sfx('strike'); fx.shake(cor ? 3 : 5); fx.burst(cx, (p.y0 + p.y1) / 2, 16, cor ? [SNOW, '#ffffff', '#cfeeff'] : [ICE, '#ffffff', '#9fe8ff'], 260); }
            }
          } else if (!cor) {
            p.T += dt;
            // it freezes over again, when nobody is near to see (and never over someone below)
            if (p.T > HEAL && abs(m.pos.x - (p.x0 + p.x1) / 2) > 140 && !(p.lake && inHollow(m.pos.x, m.pos.y))) { p.st = 0; p.T = 0; }
          }
        }
        for (let i = shards.length - 1; i >= 0; i--) { const s = shards[i]; s.life -= dt; s.vy += 1500 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.a += s.va * dt; if (s.life <= 0) shards.splice(i, 1); }

        // ---- the herd. Its clock runs on, faster while you stand at the stair's foot of the
        // face waiting for a back (they come on at a trot rather than keep you there)
        const waiting = alive && m.state === 'ground' && m.pos.x > ROOF1 - 40 && m.pos.x < 4262 && abs(m.pos.y - (FACE - 24)) < 30 && abs(m.gs) < 40;
        const near = [0, 1, 2, 3].some(k => { const cx = mamX(k); return cx > 4300 && cx < 4480; });
        herd.t += dt * (waiting && !near ? 3.2 : 1);
        // a back that is leaving sets you down
        if (pl && pl.mammoth !== undefined) {
          const cx = mamX(pl.mammoth, herd.t + dt * 2);
          if (!mamHere(cx) && cx > MEND - 200) {
            // going: it tosses its head and you up onto the head of the run
            m.leaveSurface(); m.vel.x = max(150, min(900, (PLAT + 240 - m.pos.x) / 0.9)); m.vel.y = -820;
            if (fx) { fx.sfx('rebound', 500); fx.burst(m.pos.x, m.pos.y + 20, 10, [SNOW, '#ffffff'], 220); }
          } else if (!mamHere(cx) || (m.pos.x > PLAT + 6 && m.pos.y > TOP1 - 20)) {
            m.leaveSurface(); m.vel.x = MV; m.vel.y = 0;
            if (m.pos.x > PLAT) m.pos.y = min(m.pos.y, TOP1 - 26);
          }
        }

        // ---- the shelf
        // (and each time it is gone again after a fall it rears a little slower, up to a fifth: a player who keeps
        // missing the top gets longer at it, and a hold-right player's hops are not in the same step with it every
        // time: they were, and it fell the same way for ever)
        if (alive && wasDead && slab.st !== 'rest' && m.pos.x < CLIFFX) { slab.st = 'rest'; slab.T = 0; falls.length = 0; slab.tries = min(4, (slab.tries || 0) + 1); }
        wasDead = !alive;
        const onSlab = pl === slabPl;
        if (slab.st === 'rest') {
          crackT = onSlab ? crackT + dt : 0;
          // out past its first third, on it or over it: it goes (it cannot be hopped across)
          const over = m.state === 'air' && m.pos.x < SLAB0 + SLABL && m.pos.y > SHELF - 320;
          if ((onSlab || over) && alive && m.pos.x > SLAB0 + 300) {
            slab.st = 'go'; slab.T = 0; falls.length = 0;
            if (fx) { fx.sfx('boom', 0.9); fx.sfx('impact'); fx.shake(16); fx.text(m.pos.x, m.pos.y - 120, 'IT IS GOING', '#bff4ff', 26); fx.burst(SLAB0, SHELF, 30, [ICE, '#ffffff'], 420); }
          }
        } else {
          const T0 = slab.T;
          slab.T += dt * (slab.T < TIP ? 1 - 0.05 * (slab.tries || 0) : 1);
          const top = world.slabTop();
          if (fx && slab.T < TIP && Math.random() < dt * 5) fx.shake(2.5);
          if (fx && slab.T < TIP && Math.random() < dt * 3) { const q = slabAt(); fx.splash(q.x - cos(q.a) * 430, BAY); }
          if (fx && slab.T >= TIP && T0 < TIP) { fx.sfx('boom', 0.5); fx.shake(9); }
          // until it stands, the sea it drags up pours off its top end: there is no leaving it
          // that way (you are thrown back onto it); and nothing falls into the gap at the cliff
          // foot: what comes down past its top end is put back over it
          if (m.state === 'ground') leapt = false;
          if (alive && slab.T < SINK && m.state === 'air' && m.pos.x > top.x - 40 && m.pos.x < CLIFFX) {
            const back = -max(110, (m.pos.x - top.x + 50) / 0.35);   // back over its deck within a third of a second
            if (slab.T < TIP - 0.5 && m.pos.y > top.y - 280) m.vel.x = min(m.vel.x, back);
            else if (m.vel.y > 0 && m.pos.y > top.y - 30) m.vel.x = min(m.vel.x, back);
          }
          // stood up: a jump from its top is a leap for the ledge
          // (a jump from the deck just short of the top counts: within 120 of it, a hop that took off a body's
          // length lower went up short of the ledge, and a hold-right player did that same hop every time)
          const fromTop = (stateWas === 'ground' && plWas === slabPl) || (m.pos.x > top.x - 90 && m.pos.y < top.y + 40);
          if (alive && !leapt && slab.T > TIP - 0.9 && slab.T < SINK && fromTop && m.state === 'air' && m.vel.y < -150 && hypot(top.x - m.pos.x, top.y - m.pos.y) < 175) {
            leapt = true; m.vel.x = max(m.vel.x, 330); m.vel.y = min(m.vel.y, -640);
            if (fx) { fx.sfx('release', 600); fx.burst(top.x, top.y, 14, [ICE, '#ffffff'], 300); }
          }
          // ice off the cliff top, aimed where you will be on the slab
          for (const ft of FALLT) if (T0 < ft && slab.T >= ft && alive && onSlab) {
            const q = slabAt(), c = cos(q.a), sn = sin(q.a), u0 = -SLABL / 2 * 0.2, u1 = SLABL / 2 - 90;
            const u = max(u0, min(u1, (m.pos.x + m.vel.x * 0.9 + 50 - q.x) / max(0.3, c)));
            falls.push({ x: q.x + c * u, y: LEDGE - 420, vy: 0, u, st: 'warn', T: 0, s: 18 + 6 * hash(ft), a: hash(ft * 3) * 6 });
            if (fx) fx.sfx('knock');
          }
          for (const f of falls) {
            if (f.st === 'gone') continue;
            f.T += dt;
            if (f.st === 'warn') { if (f.T > 0.7) { f.st = 'fall'; f.vy = 300; if (fx) fx.sfx('release', 300); } continue; }
            f.vy += 1900 * dt; f.y += f.vy * dt; f.a += dt * 5;
            const q = slabAt(), deckY = q.y + sin(q.a) * f.u - 12;
            const struck = m.strikeT > 0 && m.strikeAt && hypot(m.strikeAt.x - f.x, m.strikeAt.y - f.y) < 70;
            const hit = alive && hypot(m.pos.x - f.x, m.pos.y - 6 - f.y) < f.s + 22;
            if (struck || hit || f.y > deckY) {
              f.st = 'gone';
              if (fx) { fx.sfx(struck ? 'strike' : 'impact'); fx.shake(hit ? 8 : 4); fx.burst(f.x, f.y, 18, [ICE, '#ffffff', '#9fe8ff'], 320); }
              if (hit && !struck) { if (m.state === 'ground') m.leaveSurface(); m.vel.x = -240; m.vel.y = -300; }
            }
          }
          // gone under: if you are back on the shelf (or never left it), it is there again
          if (slab.T > SINK + 1.5 && m.pos.x < SLAB0 - 20 && alive) { slab.st = 'rest'; slab.T = 0; falls.length = 0; }
        }

        stateWas = m.state; plWas = pl; gsWas = m.state === 'ground' ? m.gs : 0; vxWas = m.vel.x; vyWas = m.vel.y;
      },
      music(m) {
        if ((slab.st !== 'rest' && slab.T < SINK && m.pos.x < CLIFFX) || (cornice.w >= 0 && m.pos.x < CORN1 + 200 && m.pos.x > CLIFFX - 40)) return 'calving';
        if (m.pos.x > ROOF0 + 60 && m.pos.x < PLAT + 120) return 'herd';
        return null;
      },
      frame(m) {
        const { x, y } = m.pos;
        if (x < -400) return steppe.frame(m);
        if (x > SLAB0 - 260 && x < CLIFFX + 60 && y > LEDGE - 260) return slab.st === 'rest' ? { zoom: 0.72, ax: x + 120, ay: SHELF - 190, k: 0.5 } : { zoom: 0.5, ax: SLAB0 + 760, ay: -560, k: 0.8, ease: 2 };
        // the cornice: ahead and up, to see the plates you are going for (and the summit)
        if (x > CLIFFX - 60 && x < CORN1 + 100 && y < LEDGE + 200) return { zoom: 0.6, ax: x + 220, ay: y - 150, k: 0.6 };
        // the leads: the far side of the wide one in view
        if (x > 8700 && x < SLAB0 - 260) return { zoom: 0.64, ax: x + 200, ay: SHELF - 140, k: 0.5 };
        if (x > ROOF0 + 40 && x < PLAT + 60) return { zoom: 0.62, ax: x + 90, ay: min(y - 120, fieldY(x) - 330), k: 0.6 };
        if (x > RUN0 - 100 && x < 8560) return { zoom: 0.66 };
        if (inHollow(x, y)) return { zoom: 0.9, ax: 880, ay: 150, k: 0.8 };
        return null;
      },

      // ---------------------------------------------------------------- its own drawing
      drawSky(R, G, Wd, Ht) {
        const { ctx } = R, t = R.t, px = R.cam.x * R.z;
        // the moon is the engine's (theme.body), brought low: it reads how far the night has gone from R.dawn
        R.dawn = 0.5;
        /* The aurora: three curtains of light, each a row of rays that sway and breathe.
           Painted small (an eighth of the screen each way) every other frame and laid over the
           sky enlarged: soft, as it is, and a twentieth of the work of painting it full size. */
        const A = world.aur || (world.aur = { c: document.createElement('canvas'), n: 0 });
        const aw = 176, ah = 100;
        if (A.c.width !== aw) { A.c.width = aw; A.c.height = ah; }
        if (A.n++ % 2 === 0) {
          const g = A.c.getContext('2d');
          g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, aw, ah); g.globalCompositeOperation = 'lighter';
          for (let c = 0; c < 3; c++) {
            const col = ['70,255,170', '80,235,255', '190,120,255'][c];
            for (let i = 0; i < aw; i++) {
              const x = i / aw * Wd, u = x + px * 0.02 * (c + 1);
              const y = ah * (0.3 + 0.08 * c + 0.07 * sin(u * 0.004 + t * 0.13 + c * 2.1) + 0.025 * sin(u * 0.013 - t * 0.09 + c));
              const h = ah * (0.2 + 0.08 * sin(u * 0.011 + t * 0.4 + c * 1.3) + 0.04 * sin(u * 0.037 - t * 0.6) + 0.03 * sin(u * 0.11 + t * 1.1 + c));
              const a = (0.05 + 0.08 * sin(u * 0.009 + t * 0.31 + c * 1.7) ** 2) * (0.75 + 0.25 * sin(t * 0.2 + c)) * (0.7 + 0.3 * sin(u * 0.19 + c * 3));
              g.fillStyle = `rgba(${col},${a * 0.6})`; g.fillRect(i, y - h, 1, h);
              g.fillStyle = `rgba(${col},${a})`; g.fillRect(i, y - h * 0.55, 1, h * 0.55);
              g.fillStyle = `rgba(${col},${a * 1.5})`; g.fillRect(i, y - h * 0.2, 1, h * 0.2);
            }
          }
        }
        ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = true;
        ctx.drawImage(A.c, 0, 0, Wd, Ht);
        ctx.globalCompositeOperation = 'source-over';
      },

      drawBack(R, G, v) {
        const { ctx } = R, t = R.t;
        drawSteppeBack(R, v, steppe);
        // ---- the other mantis, on a far spur of ice over the lake, by a flower
        if (v.x0 < 1150 && v.x1 > 560) {
          // (low: at the start the view is only some 200 high above you)
          const sx = 800, sy = -158;
          const spur = poly([[610, 30], [660, -70], [730, -140], [790, -158], [860, -156], [905, -120], [960, -50], [1010, 30]]);
          ctx.fillStyle = '#081a34'; ctx.fill(spur);
          const rim = new Path2D(); line(rim, [[660, -70], [730, -140], [790, -158], [860, -156], [905, -120], [960, -50]]); rim.moveTo(790, -158); rim.lineTo(812, -40); rim.moveTo(905, -120); rim.lineTo(880, -20);
          glow(ctx, rim, '#6fc8f0', '#dff6ff', 1, 0.45);
          const T = other.t, seen = T >= 0;
          const open = !seen ? 1 : 1 - smooth((T - 4.2) / 1.2), go = seen ? smooth((T - 2.2) / 1.8) : 0;
          drawFlower(ctx, sx + 34, sy - 40, 13, open, t, open > 0.02 ? 1 : 0);
          // it turns its head to you; then it steps into the flower, and is gone
          const look = !seen ? 1 : T < 0.6 ? 1 - 2 * smooth(T / 0.6) : -1 + 2 * smooth((T - 1.6) / 0.6);
          drawOther(ctx, sx - 34 + 60 * go, sy - 26 * go, 0.8 * (1 - 0.75 * go), look, smooth((T - 3.1) / 0.9));
        }
        // ---- the cornice over the herd's field: the icicles hang from it
        if (v.x1 > 4300 && v.x0 < 6300) {
          const p = new Path2D(), e = new Path2D(), yb = x => fieldY(x) - ICY;
          p.moveTo(4380, yb(4380) - 700); p.lineTo(4380, yb(4380) - 60);
          const low = [[4380, yb(4380) - 60]];
          for (let x = 4420; x <= 6180; x += 40) { const k = (x - 4420) / 40, tooth = k % 2 ? 0 : 24 + 60 * hash(k * 1.7); low.push([x, yb(x) - 6 + tooth * 0.2], [x + 14, yb(x) + tooth], [x + 28, yb(x) - 6]); }
          low.push([6240, yb(6240) - 120]);
          for (const [x, y] of low) p.lineTo(x, y);
          p.lineTo(6240, yb(6240) - 700); p.closePath();
          line(e, low);
          ctx.fillStyle = 'rgba(8,30,58,0.9)'; ctx.fill(p);
          glow(ctx, e, ICE, ICEC, 1.1, 0.55);
          ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(61,245,255,0.07)'; ctx.lineWidth = 60; ctx.stroke(e); ctx.globalCompositeOperation = 'source-over';
          // each icicle's root: a cone of ice it grows from, so it reads as ice and not a line
          const cone = new Path2D();
          for (const x of [4520, 4830, 5140, 5450, 5760, 6060]) { const y = yb(x) - 4; cone.moveTo(x - 15, y); cone.lineTo(x + 15, y); cone.lineTo(x + 3, y + 70); cone.lineTo(x - 3, y + 70); cone.closePath(); }
          ctx.fillStyle = 'rgba(40,150,200,0.55)'; ctx.fill(cone); glow(ctx, cone, ICE, ICEC, 0.9, 0.6);
        }
        // ---- the herd, walking behind the field
        if (v.x1 > MX0 - 300 && v.x0 < MEND + 400) for (let k = 0; k < 4; k++) {
          const cx = mamX(k), a = mamA(cx);
          if (a > 0.01 && cx + 380 > v.x0 && cx - 280 < v.x1) drawMammoth(R, cx, t, k, a);
        }
        // ---- the crevasses: blue walls going down into the dark
        for (const [x0, x1] of CREV) {
          if (x1 < v.x0 || x0 > v.x1) continue;
          const y0 = fieldY(x0), y1 = fieldY(x1);
          ctx.fillStyle = '#030b18'; ctx.fill(poly([[x0, y0 - 4], [x1, y1 - 4], [x1, y0 + 500], [x0, y0 + 500]]));
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 5; i++) { ctx.fillStyle = `rgba(40,190,255,${0.05 - i * 0.008})`; ctx.fillRect(x0, y0 + i * 60, x1 - x0, 60); }
          ctx.strokeStyle = 'rgba(61,245,255,0.16)'; ctx.lineWidth = 1.2; ctx.beginPath();
          for (let i = 1; i < 6; i++) { const x = lerp(x0, x1, i / 6) + 10 * sin(i * 3.3); ctx.moveTo(x, lerp(y0, y1, i / 6) + 10); ctx.lineTo(x + 14 * sin(i * 5.1), y0 + 300); }
          ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
        }
        // ---- the cave under the first face: its dark, and what is painted there
        if (v.x1 > 3700 && v.x0 < 4200) {
          const x0 = 3748, x1 = ROOF1, y0 = FACE + 58, y1 = CAVE;
          ctx.fillStyle = '#060b14'; ctx.fillRect(x0, y0, x1 - x0 + 2, y1 - y0 + 2);
          // firelight that is not there any more: the wall still holds its colour
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 4; i++) { ctx.fillStyle = `rgba(255,150,60,${0.045 + 0.01 * sin(t * 2.3 + i)})`; ctx.beginPath(); ctx.ellipse(3930, y1 - 70, 190 - i * 38, 84 - i * 14, 0, 0, PI * 2); ctx.fill(); }
          ctx.globalCompositeOperation = 'source-over';
          const p = new Path2D(), by = y1 - 22;
          // two mammoths
          for (const [mx, s] of [[3805, 0.19], [3878, 0.14]]) {
            const P = (a, b) => [mx + a * s, by + b * s];
            line(p, [P(-240, -150), P(-200, -262), P(-20, -316), P(60, -350), P(125, -338), P(178, -372), P(238, -340), P(262, -200), P(250, -40)]);
            for (const lx of [-200, -120, 90, 150]) { p.moveTo(mx + lx * s, by - 150 * s); p.lineTo(mx + lx * s, by); }
            p.moveTo(mx + 212 * s, by - 214 * s); p.quadraticCurveTo(mx + 320 * s, by - 110 * s, mx + 330 * s, by - 236 * s);
          }
          // three hunters, spears up
          for (const [hx, k] of [[3928, 0], [3948, 1], [3968, 0]]) {
            const hy = by - 2;
            p.moveTo(hx, hy - 34); p.lineTo(hx, hy - 14); p.moveTo(hx, hy - 14); p.lineTo(hx - 6, hy); p.moveTo(hx, hy - 14); p.lineTo(hx + 6, hy);
            p.moveTo(hx - 8, hy - 26 - k * 3); p.lineTo(hx + 9, hy - 30); p.moveTo(hx + 9, hy - 8); p.lineTo(hx + 9, hy - 54);
            p.moveTo(hx + 3, hy - 38); p.arc(hx, hy - 38, 3, 0, PI * 2);
          }
          glow(ctx, p, '#c8642a', WARM, 1.5, 0.85);
          // and one tall thin figure, apart from them, holding a flower
          const q = new Path2D(), fx0 = 4004, fy0 = by;
          line(q, [[fx0 - 5, fy0], [fx0 - 1, fy0 - 40], [fx0 + 2, fy0 - 84]]); q.moveTo(fx0 + 4, fy0); q.lineTo(fx0 - 1, fy0 - 40);
          q.moveTo(fx0 - 5, fy0 - 88); q.lineTo(fx0 + 9, fy0 - 88); q.lineTo(fx0 + 2, fy0 - 76); q.closePath();
          q.moveTo(fx0 - 2, fy0 - 90); q.lineTo(fx0 - 9, fy0 - 106); q.moveTo(fx0 + 6, fy0 - 90); q.lineTo(fx0 + 13, fy0 - 106);
          line(q, [[fx0 + 1, fy0 - 70], [fx0 - 12, fy0 - 58], [fx0 - 20, fy0 - 70]]);
          glow(ctx, q, '#e8a05a', '#fff0d0', 1.5, 0.95);
          drawFlower(ctx, fx0 - 22, fy0 - 76, 6.5, 1, 0, 0.95);
          // hand prints
          ctx.fillStyle = 'rgba(232,120,60,0.5)';
          for (let i = 0; i < 5; i++) { const hx = 3790 + i * 13 + (i % 2) * 5, hy = y0 + 34 + (i % 3) * 13; ctx.beginPath(); ctx.arc(hx, hy, 3.6, 0, PI * 2); ctx.fill(); for (let f = 0; f < 4; f++) ctx.fillRect(hx - 4 + f * 2.4, hy - 9, 1.4, 6); }
        }
        // ---- the hollow under the lake: blue ice all round, and what is frozen into it
        if (v.x1 > LAKE0 && v.x0 < LAKE1 && v.y1 > 0) {
          ctx.fillStyle = '#041226'; ctx.fillRect(LAKE0 - 2, 26, LAKE1 - LAKE0 + 4, DEEP - 20);
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 5; i++) { ctx.fillStyle = `rgba(40,150,255,${0.05 + 0.012 * sin(t * 0.9 + i)})`; ctx.beginPath(); ctx.ellipse(700, 170, 300 - i * 50, 150 - i * 22, 0, 0, PI * 2); ctx.fill(); }
          ctx.globalCompositeOperation = 'source-over';
          // the saucer, canted, in the back wall: rim, dome, a row of lights that still go round
          ctx.save(); ctx.translate(690, 168); ctx.rotate(-0.16);
          const disc = new Path2D(); disc.ellipse(0, 0, 170, 30, 0, 0, PI * 2);
          const dome = new Path2D(); dome.moveTo(-64, -14); dome.bezierCurveTo(-50, -74, 50, -74, 64, -14); dome.closePath();
          const belly = new Path2D(); belly.moveTo(-90, 18); belly.bezierCurveTo(-50, 52, 50, 52, 90, 18);
          ctx.fillStyle = '#0a2440'; ctx.fill(disc); ctx.fillStyle = '#0c2e52'; ctx.fill(dome);
          glow(ctx, disc, '#7fd0ff', '#ffffff', 1.3, 0.8); glow(ctx, dome, '#9fe0ff', '#ffffff', 1, 0.6); glow(ctx, belly, '#5fb0e8', '#dff4ff', 1, 0.5);
          for (let i = 0; i < 9; i++) { const a = (i / 9 + t * 0.05) % 1 * PI * 2, lx = cos(a) * 150, ly = sin(a) * 24; if (ly < -2) continue; ctx.fillStyle = `rgba(255,140,235,${0.35 + 0.5 * max(0, sin(t * 1.6 - i * 0.7))})`; ctx.beginPath(); ctx.arc(lx, ly, 3.4, 0, PI * 2); ctx.fill(); }
          ctx.restore();
          // the ice it is in: cracks across it, frost
          ctx.strokeStyle = 'rgba(150,230,255,0.2)'; ctx.lineWidth = 1.1; ctx.beginPath();
          for (let i = 0; i < 9; i++) { const x = LAKE0 + 40 + i * 96; ctx.moveTo(x, 34); ctx.lineTo(x + 30 * sin(i * 2.3), 150); ctx.lineTo(x + 60 * sin(i * 1.3) + 10, DEEP); }
          ctx.stroke();
          // the petal, until it is taken
          const s = world.secrets[1];
          if (!s.found) drawFlower(ctx, s.x, s.y - 30 + 5 * sin(t * 1.8), 11, 1, t, 1);
        }
        // ---- the slab: its body hangs from the line you walk on (the engine does not draw it)
        if (v.x1 > SLAB0 - 50 && v.x0 < CLIFFX + 100) {
          const N = slabPl.chains[0].nodes, a0 = slabPl.nodes[N[0]], b0 = slabPl.nodes[N[N.length - 1]];
          if (a0.y < 3000) {
            const L = hypot(b0.x - a0.x, b0.y - a0.y) || 1, tx = (b0.x - a0.x) / L, ty = (b0.y - a0.y) / L, nx = -ty, ny = tx, D = 190, r = 10;
            const a = { x: a0.x - nx * r, y: a0.y - ny * r }, b = { x: b0.x - nx * r, y: b0.y - ny * r };
            const body = poly([[a.x, a.y], [b.x, b.y], [b.x + nx * D * 0.8 - tx * 30, b.y + ny * D * 0.8 - ty * 30], [a.x + tx * L * 0.55 + nx * D * 1.15, a.y + ty * L * 0.55 + ny * D * 1.15], [a.x + nx * D + tx * 24, a.y + ny * D + ty * 24]]);
            ctx.fillStyle = '#07203c'; ctx.fill(body);
            // lit from inside
            ctx.save(); ctx.clip(body); ctx.globalCompositeOperation = 'lighter';
            const deck = new Path2D(); deck.moveTo(a.x, a.y); deck.lineTo(b.x, b.y);
            ctx.strokeStyle = 'rgba(61,245,255,0.10)'; ctx.lineWidth = 150; ctx.stroke(deck); ctx.lineWidth = 60; ctx.stroke(deck);
            ctx.strokeStyle = 'rgba(160,245,255,0.22)'; ctx.lineWidth = 1.2; ctx.beginPath();
            for (let i = 1; i < 9; i++) { const u = i / 9, x = a.x + tx * L * u, y = a.y + ty * L * u, w = 30 * sin(i * 2.9); ctx.moveTo(x, y); ctx.lineTo(x + nx * D * 0.6 + tx * w, y + ny * D * 0.6 + ty * w); }
            ctx.stroke(); ctx.restore();
            glow(ctx, body, ICE, ICEC, 1.2, 0.55);
            // the deck: the brightest line here, where you stand
            glow(ctx, deck, ICE, '#ffffff', 2.2, 1);
            // rearing, the sea it dragged up pours off its top end
            if (slab.st !== 'rest' && slab.T > 1 && slab.T < TIP - 0.3) {
              const k = min(1, (slab.T - 1) / 1.2) * min(1, (TIP - 0.3 - slab.T) / 0.8);
              ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(200,245,255,${0.5 * k})`; ctx.lineWidth = 1.4; ctx.beginPath();
              for (let i = 0; i < 14; i++) { const ph = (t * 1.6 + i * 0.37) % 1, x = b.x + 6 + 18 * hash(i) + ph * 26, y = b.y - 30 + ph * ph * 260 + 10 * hash(i * 5); ctx.moveTo(x, y); ctx.lineTo(x + 3, y + 22); }
              ctx.stroke();
              ctx.fillStyle = `rgba(220,250,255,${0.18 * k})`;
              for (let i = 0; i < 6; i++) { const ph = (t * 0.9 + i / 6) % 1; ctx.beginPath(); ctx.arc(b.x + 10 + 30 * sin(i * 2.1 + t), b.y - 20 - ph * 90, 8 + 14 * ph, 0, PI * 2); ctx.fill(); }
              ctx.globalCompositeOperation = 'source-over';
            }
          }
        }
        // ---- ice coming off the cliff top: a glint where it is breaking, then the block
        for (const f of falls) {
          if (f.st === 'gone') continue;
          if (f.st === 'warn') {
            const k = 0.5 + 0.5 * sin(f.T * 40);
            ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(200,250,255,${0.35 * k})`;
            ctx.beginPath(); ctx.arc(f.x, f.y, 26 + 10 * f.T, 0, PI * 2); ctx.fill();
            ctx.strokeStyle = `rgba(200,250,255,${0.25 * k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(f.x, f.y + 30); ctx.lineTo(f.x, f.y + 380); ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
          }
          const c = cos(f.a), sn = sin(f.a), s = f.s;
          const blk = poly([[f.x + c * s, f.y + sn * s], [f.x - sn * s * 0.9, f.y + c * s * 0.9], [f.x - c * s * 1.1, f.y - sn * s * 1.1], [f.x + sn * s * 0.7, f.y - c * s * 0.7]]);
          ctx.fillStyle = '#0c3050'; ctx.fill(blk); glow(ctx, blk, ICE, ICEC, 1.4, 1);
        }
        // ---- the loose floes among the bergs: snow on their backs, riding the swell
        if (v.x1 > 1900 && v.x0 < 3300) for (const fl of bobs) {
          const N = fl.chains[0].nodes, a0 = fl.nodes[N[0]], b0 = fl.nodes[N[N.length - 1]], r = 9;
          const a = [a0.x, a0.y - r], b = [b0.x, b0.y - r];
          const body = poly([a, b, [b[0] - 4, W0 + 2], [b[0] - 26, W0 + 46], [a[0] + 22, W0 + 46], [a[0] + 4, W0 + 2]]);
          ctx.fillStyle = 'rgba(30,120,180,0.34)'; ctx.fill(body); glow(ctx, body, ICE, ICEC, 1.2, 0.85);
          const top = new Path2D(); top.moveTo(a[0], a[1]);
          for (let x = 0; x < 216; x += 24) top.quadraticCurveTo(lerp(a[0], b[0], (x + 12) / 216), lerp(a[1], b[1], (x + 12) / 216) - 6 - 3 * hash(x + fl.bob * 7), lerp(a[0], b[0], (x + 24) / 216), lerp(a[1], b[1], (x + 24) / 216));
          ctx.strokeStyle = 'rgba(244,251,255,0.95)'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke(top); glow(ctx, top, '#dff3ff', SNOW, 1.2, 0.7);
          // the swell against its sides
          ctx.strokeStyle = 'rgba(190,240,255,0.35)'; ctx.lineWidth = 1.5; ctx.beginPath();
          for (const x of [a[0], b[0]]) { ctx.moveTo(x - 18, W0 + 2 + 2 * sin(t * 3 + x)); ctx.quadraticCurveTo(x, W0 - 4, x + 18, W0 + 2 + 2 * sin(t * 3 + x + 1)); }
          ctx.stroke();
        }
        // ---- the floes in the wide lead: tabular, snow on their backs
        if (v.x1 > WIDE[0] && v.x0 < WIDE[1]) for (const fl of drift) {
          const N = fl.chains[0].nodes, a0 = fl.nodes[N[0]], b0 = fl.nodes[N[N.length - 1]], r = 9;
          const a = [a0.x, a0.y - r], b = [b0.x, b0.y - r];
          const body = poly([a, b, [b[0] - 4, LEAD + 6], [b[0] - 22, LEAD + 40], [a[0] + 20, LEAD + 40], [a[0] + 4, LEAD + 6]]);
          ctx.fillStyle = '#082440'; ctx.fill(body);
          glow(ctx, body, ICE, ICEC, 1.1, 0.55);
          const top = new Path2D(); top.moveTo(a[0], a[1]);
          for (let x = 0; x < 132; x += 22) top.quadraticCurveTo(lerp(a[0], b[0], (x + 11) / 132), lerp(a[1], b[1], (x + 11) / 132) - 6 - 3 * hash(x + fl.floe), lerp(a[0], b[0], (x + 22) / 132), lerp(a[1], b[1], (x + 22) / 132));
          ctx.strokeStyle = 'rgba(244,251,255,0.95)'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke(top);
          glow(ctx, top, '#dff3ff', SNOW, 1.2, 0.7);
        }
        // ---- the crevasse the cornice hangs over: its far wall, sheer, dark, well under the plates
        if (v.x1 > CORN0 - 40 && v.x0 < CORN1 + 40) {
          const wy = x => LEDGE + 90 - (LEDGE - SUMMIT) * max(0, min(1, (x - CORN0) / (CORN1 - CORN0)));
          const wall = new Path2D(); wall.moveTo(CORN0 - 20, CREVY + 40);
          for (let i = 0; i <= 16; i++) { const x = lerp(CORN0 - 20, CORN1 + 20, i / 16); wall.lineTo(x, wy(x) + (i % 2 ? 18 : 0) + 14 * hash(i * 3.1)); }
          wall.lineTo(CORN1 + 20, CREVY + 40); wall.closePath();
          ctx.fillStyle = '#041024'; ctx.fill(wall);
          ctx.save(); ctx.clip(wall); ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(61,245,255,0.10)'; ctx.lineWidth = 1.2; ctx.beginPath();
          for (let i = 0; i < 22; i++) { const x = lerp(CORN0, CORN1, i / 22) + 10 * sin(i * 3.3); ctx.moveTo(x, wy(x) + 30); ctx.lineTo(x + 10 * sin(i * 5.1), CREVY); }
          ctx.stroke();
          for (let i = 0; i < 4; i++) { ctx.fillStyle = `rgba(40,190,255,${0.035 - i * 0.007})`; ctx.fillRect(CORN0 - 20, CREVY - 60 - i * 90, CORN1 - CORN0 + 40, 90); }
          ctx.restore();
          // under the plates, the crevasse's depths: light coming up off the water, and ice hanging in it (a fall
          // from the cornice was three seconds of a dark screen and one grey line)
          const deep = ctx.createLinearGradient(0, CREVY, 0, CREVY - 900);
          deep.addColorStop(0, 'rgba(40,190,255,0.22)'); deep.addColorStop(0.5, 'rgba(30,120,200,0.07)'); deep.addColorStop(1, 'rgba(30,120,200,0)');
          ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = deep; ctx.fillRect(CORN0 + 300, CREVY - 900, CORN1 - CORN0 - 280, 900);
          const sp = new Path2D();
          for (let i = 0; i < 14; i++) {
            const x = lerp(CORN0 + 420, CORN1 - 30, i / 13) + 18 * sin(i * 2.7), top = wy(x) + 40, h = 140 + 160 * hash(i * 1.9);
            sp.moveTo(x - 8, top); sp.lineTo(x + 8, top); sp.lineTo(x + 1, top + h); sp.closePath();
            if (i % 2) { const y = CREVY - 120 - 260 * hash(i * 4.3); sp.moveTo(x + 40, y); sp.lineTo(x + 46, y - 6); sp.lineTo(x + 52, y); sp.lineTo(x + 46, y + 6); sp.closePath(); }
          }
          ctx.fillStyle = 'rgba(40,160,220,0.18)'; ctx.fill(sp); ctx.strokeStyle = 'rgba(120,230,255,0.35)'; ctx.lineWidth = 1.2; ctx.stroke(sp);
          ctx.globalCompositeOperation = 'source-over';
        }
        // ---- the standing stones, behind the flower
        if (v.x1 > CORN1 && v.x0 < XEND + 100) for (const [x, w, h, lean] of STONES) stone(ctx, x, crestY(x) + 2, w, h, lean, x, 0.75);
      },

      drawMid(R, G, v) {
        const { ctx } = R, t = R.t;
        drawSteppeMid(R, v, steppe);
        // ---- thin ice: cracked plates; the cracks run as it goes
        for (const p of plates) {
          if (p.x1 < v.x0 || p.x0 > v.x1 || p.st === 2 || p.cornice !== undefined) continue;
          const N = p.pl.chains[0].nodes, a = p.pl.nodes[N[0]], b = p.pl.nodes[N[N.length - 1]], L = p.x1 - p.x0;
          const c = new Path2D(), Y = u => lerp(a.y, b.y, u) - 7, X = u => lerp(a.x, b.x, u), going = p.st === 1 ? p.T / BREAK : 0;
          for (let i = 0; i < 5; i++) {
            const u = (i + 0.5) / 5 + 0.05 * sin(i * 7 + p.x0);
            c.moveTo(X(u) - 9, Y(u) - 1); c.lineTo(X(u) + 3, Y(u) + 6); c.lineTo(X(u) - 4, Y(u) + 13);
            if (i % 2 || going > 0.3) { c.moveTo(X(u) + 3, Y(u) + 6); c.lineTo(X(u) + 16, Y(u) + 10); }
            if (going > 0.5) { c.moveTo(X(u) - 9, Y(u) - 1); c.lineTo(X(u) - L * 0.09, Y(u) + 12); }
          }
          glow(ctx, c, going > 0 ? '#ffffff' : '#bff4ff', '#ffffff', 0.9 + going, 0.7 + 0.3 * going);
          if (going > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,255,255,${0.25 * going * (0.6 + 0.4 * sin(t * 40))})`; ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(a.x, a.y - 7); ctx.lineTo(b.x, b.y - 7); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; }
        }
        if (shards.length) {
          const sp = new Path2D();
          for (const s of shards) { if (s.x < v.x0 || s.x > v.x1) continue; const c = cos(s.a), sn = sin(s.a); sp.moveTo(s.x + c * s.s, s.y + sn * s.s); sp.lineTo(s.x - sn * s.s * 0.5, s.y + c * s.s * 0.5); sp.lineTo(s.x - c * s.s * 0.8, s.y - sn * s.s * 0.8); sp.closePath(); }
          ctx.fillStyle = 'rgba(20,70,110,0.7)'; ctx.fill(sp); glow(ctx, sp, ICE, ICEC, 0.9, 0.9);
        }
        // ---- the cornice: snow plates, a blue shadow under each, cracking as they go
        if (v.x1 > CORN0 - 20 && v.x0 < CORN1 + 20) {
          const top = new Path2D(), und = new Path2D(), cr = new Path2D();
          for (const p of cornice.plates) {
            if (p.st === 2 || p.x1 < v.x0 || p.x0 > v.x1) continue;
            const N = p.pl.chains[0].nodes, a0 = p.pl.nodes[N[0]], b0 = p.pl.nodes[N[N.length - 1]], r = 7;
            const ax = a0.x, ay = a0.y - r, bx = b0.x, by = b0.y - r, going = p.st === 1 ? p.T / BREAK : 0;
            und.moveTo(ax - 4, ay); und.lineTo(bx + 4, by); und.lineTo(bx - 6, by + 22); und.lineTo(lerp(ax, bx, 0.5), lerp(ay, by, 0.5) + 34); und.lineTo(ax + 4, ay + 20); und.closePath();
            top.moveTo(ax - 4, ay);
            for (let x = 0; x < CPL; x += 21) top.quadraticCurveTo(lerp(ax, bx, (x + 10) / CPL), lerp(ay, by, (x + 10) / CPL) - 6 - 3 * hash(x + p.x0), lerp(ax, bx, min(1, (x + 21) / CPL)) + (x + 21 >= CPL ? 4 : 0), lerp(ay, by, min(1, (x + 21) / CPL)));
            if (going > 0 || p.cornice % 3 === 1) for (let i = 0; i < 3; i++) { const u = 0.2 + 0.3 * i, x = lerp(ax, bx, u), y = lerp(ay, by, u); cr.moveTo(x, y); cr.lineTo(x + 5, y + 10); cr.lineTo(x - 2, y + 20 + 10 * going); }
          }
          ctx.fillStyle = '#0d2c4a'; ctx.fill(und); glow(ctx, und, '#7fc8f0', '#dff6ff', 0.9, 0.5);
          ctx.strokeStyle = 'rgba(244,251,255,0.95)'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke(top);
          glow(ctx, top, '#dff3ff', SNOW, 1.4, 0.8);
          glow(ctx, cr, '#9fe0ff', '#ffffff', 0.9, 0.8);
        }
        // ---- the crack across the shelf: hairlines while you stand out on it, then the break
        if (v.x1 > SLAB0 - 100 && v.x0 < SLAB0 + 200) {
          const k = slab.st === 'rest' ? min(1, crackT / 2.2) : 1;
          if (k > 0.02) {
            const c = new Path2D(); c.moveTo(SLAB0 - 2, SHELF - 2);
            for (let i = 1; i <= 7 * k; i++) c.lineTo(SLAB0 + (i % 2 ? 9 : -7) + 4 * sin(i * 3.1), SHELF - 2 + i * 22);
            glow(ctx, c, '#ffffff', '#ffffff', 1.3, 0.6 + 0.4 * k);
          }
        }
      },

      drawFront(R, G, v) {
        const { ctx } = R, t = R.t;
        drawSteppeFront(R, v, steppe);
        // ---- the summit's sheer face over the crevasse: strata and cracks in the ice, lit from the water
        if (v.x1 > CORN1 && v.x0 < CORN1 + 260 && v.y1 > SUMMIT) {
          const x0 = CORN1 + 18, f = new Path2D();
          for (let y = SUMMIT + 60, i = 0; y < CREVY + 40; y += 72, i++) { f.moveTo(x0, y); f.lineTo(x0 + 60 + 90 * hash(i * 2.3), y + 8 * sin(i)); }
          for (let i = 0; i < 6; i++) { const y = SUMMIT + 120 + i * 190, x = x0 + 14 + 40 * hash(i * 5.1); f.moveTo(x, y); f.lineTo(x + 12, y + 50); f.lineTo(x + 4, y + 110); }
          ctx.strokeStyle = 'rgba(61,245,255,0.28)'; ctx.lineWidth = 1.3; ctx.stroke(f);
          const lit = ctx.createLinearGradient(0, CREVY, 0, CREVY - 600);
          lit.addColorStop(0, 'rgba(40,190,255,0.16)'); lit.addColorStop(1, 'rgba(40,190,255,0)');
          ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = lit; ctx.fillRect(x0, CREVY - 600, 220, 640); ctx.globalCompositeOperation = 'source-over';
        }
        // ---- ice, lit from inside in cyan; and the snow lying on it
        const ip = new Path2D(); let any = false;
        for (const ch of ground.chains) {
          const p = ch.poly; if (!p || !p.icy || p[p.length - 1][0] < v.x0 || p[0][0] > v.x1) continue;
          line(ip, p); any = true;
        }
        if (any) {
          // the light inside the ice: bands under its top, kept inside the ground's own shape
          // (unclipped, their round ends showed as pale discs past every floe's end)
          ctx.save(); if (R.stone) ctx.clip(R.stone);
          ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = ICE; ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
          ctx.translate(0, 26); ctx.globalAlpha = 0.07; ctx.lineWidth = 62; ctx.stroke(ip);
          ctx.translate(0, -16); ctx.globalAlpha = 0.11; ctx.lineWidth = 24; ctx.stroke(ip);
          ctx.restore();
          glow(ctx, ip, ICE, ICEC, 1.5, 0.9);
        }
        // the slide: streaks running down it, so you see it go
        if (v.x1 > RUN0 && v.x0 < 8560) {
          ctx.strokeStyle = 'rgba(210,250,255,0.5)'; ctx.lineWidth = 1.3; ctx.beginPath();
          for (const [x0, x1] of slides) {
            if (x1 < v.x0 || x0 > v.x1) continue;
            for (let i = 0; i < 7; i++) { const u = ((i / 7 + t * 0.9 + x0 * 0.01) % 1), x = lerp(max(x0, RUN0), x1 - LIP, u), y = runY(x) + 8 + (i % 3) * 7; ctx.moveTo(x, y); ctx.lineTo(x + 34, y + 34 / 3); }
          }
          ctx.stroke();
        }
        // snow: a soft white lip along the top
        const sn = new Path2D(); let anyS = false;
        const lay = (x0, x1, yAt) => { if (x1 < v.x0 || x0 > v.x1) return; anyS = true; sn.moveTo(x0, yAt(x0) + 1); for (let x = x0; x < x1; x += 22) { const xe = min(x1, x + 22); sn.quadraticCurveTo((x + xe) / 2, yAt((x + xe) / 2) - 7 - 3 * hash(x), xe, yAt(xe) + 1); } };
        lay(LAKE0 - 40, LAKE0 + 30, () => 0);
        FLOES.forEach(([, x1, y], i) => lay(x1 - (i % 2 ? 100 : 86), x1, () => y));
        for (const [xn, xf] of GULLY) { const yn = runY(xn), yf = runY(xf); lay(xn - 8, xf - 120, x => lerp(yn + 190, yf + 96, (x - xn + 8) / (xf - 112 - xn))); }
        lay(8560, 8620, x => lerp(runY(8560), SHELF, (x - 8560) / 60)); lay(8620, 8800, () => SHELF); lay(PLAT, RUN0 - 20, () => TOP1);
        lay(FLOEB[1] - 80, FLOEB[1], () => SHELF - 10); lay(SLAB0 - 170, SLAB0, () => SHELF);
        if (anyS) { ctx.strokeStyle = 'rgba(244,251,255,0.9)'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke(sn); glow(ctx, sn, '#dff3ff', SNOW, 1.2, 0.6); }

        // ---- the lake's ice hides what is under it, until you are under it too; a light shows through the thin patch
        if (v.x1 > LAKE0 && v.x0 < LAKE1 && v.y1 > 0) {
          const m = G.mantis, inn = m.state !== 'dead' && inHollow(m.pos.x, m.pos.y);
          hollowA = max(0, min(1, hollowA + (inn ? 0.05 : -0.05)));
          const k = 1 - smooth(hollowA);
          if (k > 0.01) {
            ctx.globalAlpha = k; ctx.fillStyle = THEME.groundFill; ctx.fillRect(LAKE0 - 2, 28, LAKE1 - LAKE0 + 4, 900);
            ctx.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 4; i++) { ctx.fillStyle = `rgba(255,110,230,${(0.05 + 0.02 * sin(t * 1.4)) * k})`; ctx.beginPath(); ctx.ellipse((HOLE0 + HOLE1) / 2, 60, 120 - i * 24, 46 - i * 9, 0, 0, PI * 2); ctx.fill(); }
            ctx.strokeStyle = `rgba(61,245,255,${0.10 * k})`; ctx.lineWidth = 1.2; ctx.beginPath();
            for (const d of [40, 90, 150, 230]) { ctx.moveTo(LAKE0, 28 + d); for (let x = LAKE0; x <= LAKE1; x += 50) ctx.lineTo(x, 28 + d + 8 * sin(x * 0.02 + d)); }
            ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
          }
        }
        // ---- the cliff over the bay: its face is ice too
        if (v.x1 > CLIFFX - 20 && v.x0 < CLIFFX + 400) {
          const f = new Path2D(); f.moveTo(CLIFFX, BAY); f.lineTo(CLIFFX, LEDGE);
          for (let i = 0; i < 7; i++) { const y = LEDGE + 60 + i * 110; f.moveTo(CLIFFX, y); f.lineTo(CLIFFX + 70 + 50 * hash(i), y + 50 + 40 * hash(i + 3)); }
          ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(61,245,255,0.08)'; ctx.lineWidth = 70; ctx.beginPath(); ctx.moveTo(CLIFFX + 34, BAY); ctx.lineTo(CLIFFX + 34, LEDGE + 30); ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
          glow(ctx, f, ICE, ICEC, 1.2, 0.6);
        }
        // ---- snow, falling slantwise through everything
        ctx.fillStyle = 'rgba(235,248,255,0.75)';
        const TW = 1500, TH = 1100;
        for (let i = 0; i < 80; i++) {
          const sp = 60 + 70 * hash(i + 9), sz = 1 + 1.8 * hash(i * 3);
          let x = hash(i) * TW - t * (30 + sp * 0.4), y = hash(i + 50) * TH + t * sp;
          x = ((x - v.x0) % TW + TW) % TW + v.x0; y = ((y - v.y0) % TH + TH) % TH + v.y0;
          if (x > v.x1 || y > v.y1) continue;
          ctx.fillRect(x + 6 * sin(t * 1.3 + i), y, sz, sz);
        }
      },
    };
    return world;
  },
};
