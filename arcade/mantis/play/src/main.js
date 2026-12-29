/*
 * Loop, camera, juice, and the test handle.
 *
 * The simulation runs at a fixed 120 Hz, so the feel does not change with the display:
 * a 60 Hz phone and a 144 Hz monitor run the same physics. A kill freezes the world for
 * a few frames (hit-stop): the strike lands, and you feel it land.
 */
import { LEVELS, MAIN } from './levels.js';
import { WORLDS } from './worlds/index.js';
import { Mantis, TUNE } from './mantis.js';
import { stepPlants, PLANT } from './plants.js';
import { updateBugs } from './bugs.js';
import { Input } from './input.js';
import { registerWorlds, makeRenderer, render, drawHUD, drawTitle, drawWin, drawPause, pauseMenu, setTheme, titleArrows, titleModes, titleRate, drawAsk, askLayout, drawHyperspace, boardPanel, drawBanner, entryLayout } from './draw.js';
import { unlockAudio, sfx, setMuted, audio, setAmbience } from './audio.js';
import { registerMoods, updateMusic, setMusic, music, prepareMusic } from './music.js';
import { Recorder, GHOST_COLORS } from './ghost.js';
import { Score } from './score.js';
import { addWayBugs } from './waybugs.js';
import { markPetal } from './petals.js';
import { startEnding, endingCamera, endingLook, endingMusic, endingBlur, endingHold, endingTick, drawEndingOverlay } from './ending.js';
import { board, ghostFor, submitRun, boardFor } from './board.js';
import { BUILD } from './build.js';
import { Telemetry, levelHash } from './telemetry.js';
import { desktop } from './desktop.js';
import { DEMO } from './demo.js';
import { loadPitch } from './pitch.js';
registerWorlds(WORLDS); registerMoods(WORLDS);   // the later worlds' looks and music (worlds/index.js)

const SIM = 1 / 120;
const CAM_MIN = 0.38;   // the widest a big move opens the view, against the normal zoom
// On a small screen (a phone) the view never opens so wide that the mantis is smaller than
// this, in CSS px from her feet to her raised forelegs (she is ~64 units tall): at 0.39 she
// was 25 px and the prey specks
const CAM_FLOOR_PX = 58, MANTIS_H = 64;
const canvas = document.getElementById('game');
const R = makeRenderer(canvas);
const input = new Input(canvas);
const params = new URLSearchParams(location.search);
const TEST = params.has('test');
const tel = new Telemetry({ build: BUILD });
board.tel = tel;   // the leaderboards use telemetry's sign-in and wire

/* Calm or race. The game is calm: no clock, no ghost, nothing to beat. Racing (the clock,
   a ghost to race, initials and the leaderboard at the goal) is for after: it opens once
   the game has been finished, and is chosen on the title screen, and remembered. */
const LAST = 'mantis.level';
const RACE = 'mantis.race', BEATEN = DEMO ? 'mantis.demoBeaten' : 'mantis.beaten';   // (the full game takes the demo's save: it is not beaten yet)
const RATE_URL = 'https://cfreder2.itch.io/mantis/rate';
const keep = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* not kept */ } return null; };
function raceOpen() {
  if (keep(BEATEN) === '1') return true;
  // a device that has raced already (when racing was all there was) keeps it
  try { for (let i = 0; i < localStorage.length; i++) if ((localStorage.key(i) || '').startsWith('mantis.best.')) return true; } catch (e) { /* none */ }
  return false;
}
// ?aim=0 jumps from undersides as before (straight off the surface); ?aim=0.5 halfway
if (params.has('aim')) TUNE.aimJump = Math.max(0, Math.min(1, +params.get('aim') || 0));
// ?jump=rules: the case-by-case jump from before the formula (with ?aim as it was)
if (params.get('jump') === 'rules') TUNE.jumpModel = 'rules';

const G = {
  world: null, mantis: null, time: 0, fx: [], trail: [], started: false, titleA: 1,
  hitstop: 0, shake: 0, flash: 0, comboPop: 1, debug: params.has('debug'), won: false, winT: 0,
  runTime: 0, build: `mantis 5.5 · ${BUILD}`, fps: 60, simMs: 0, drawMs: 0, manual: TEST,
  isTouch: matchMedia('(pointer: coarse)').matches, touchUI: matchMedia('(pointer: coarse)').matches,
  paused: false, focused: document.hasFocus(),
  glideTime: TUNE.glideTime, retryT: 0, playT: 0, ask: false, asked: false, askAfter: false, retryHold: 0.6, retryLock: false, mouseSeen: false, muted: false, glyphs: null,
  camZ: 1, zW: 1, frameK: 0, frameX: 0, frameY: 0,
  arc: null, arcT: 0, arcZ: 1, arcX: 0, arcY: 0, arcK: 0, arcHold: 0, zA: 1,
  raceOpen: false, race: false, boardScroll: 0,
  // which level: ?level=2 starts on the marsh
  level: Math.max(0, Math.min(LEVELS.length - 1, (parseInt(params.get('level'), 10) || 1) - 1)),
  bannerT: 0,
};

// the level after this one: in order, the last back to the first; world -1 (the meadow's
// secret, see levels.js) goes on to the marsh, as the meadow would have
function nextLevel(level) { return LEVELS[level].secret ? 1 : (level + 1) % MAIN; }

function newGame(level = G.level) {
  if (G.mantis) tel.end('quit', telSnap());   // a life left for another level was walked out of
  G.level = level;
  if (desktop && level < MAIN) keep(LAST, String(level));   // the title opens there next time
  G.world = LEVELS[level].build();
  addWayBugs(G.world);   // a few prey over the way across (waybugs.js)
  // the level's own sound, and its key moments' music rendered ahead of them
  setAmbience(LEVELS[level].ambience); prepareMusic([LEVELS[level].calm, ...(LEVELS[level].tracks || [])].filter(Boolean));
  G.levelHash = levelHash(G.world);
  const gl = G.world.goal, gn = gl ? gl.chain.nodes : null;
  G.goalX = gn ? gl.chain.plant.nodes[gn[gn.length - 1]].x : G.world.bounds.x1;
  G.levelName = LEVELS[level].name;
  G.nextLevelName = DEMO && level === MAIN - 1 ? 'WHAT LIES PAST THE ISLAND' : LEVELS[nextLevel(level)].name;
  setTheme(R, G.world.theme || 'meadow');
  G.bannerT = 2.6;
  const s = G.world.spawn;
  G.mantis = new Mantis(G.world, s.x, s.y);
  G.mantis.rig.legs.forEach(l => l.onFootfall = null);
  G.mantis.onFootfall = leg => { if (leg.d.near && Math.random() < 0.6) sfx('step'); };
  G.fx = []; G.trail = []; G.won = false; G.winT = 0; G.runTime = 0;
  // the race: this run recorded, a ghost to race (fetched; none until it comes), the gap
  G.rec = new Recorder(); G.ghost = null; G.gap = null; G.result = null; G.entry = null;
  // racing, the score (score.js); calm, none
  G.score = G.race ? new Score(LEVELS[level].par) : null;
  loadGhost();
  R.cam.x = s.x; R.cam.y = s.y - 60;
  // let the plants and the animal settle before anyone sees them
  G.world.fx = null;
  for (let i = 0; i < 90; i++) tick(SIM, true);
  G.world.fx = worldFX;   // from now on what the level does is seen and heard
}

/* Initials, the arcade way: up and down change the letter, left and right (or a press of
   jump or strike) move along, the third press keeps them. A keyboard can type them; a
   finger taps the top or bottom of a letter, and OK. */
function entryStep(dt) {
  // a keyboard types (see keydown): the stick is a pad's, and a typed W or D is not a move
  if (input.lastDevice !== 'pad') { input.consume('jump', 0.2); input.consume('act', 0.2); return; }
  const E = G.entry, sx = input.stick.x, sy = input.stick.y;
  const dir = Math.abs(sy) > 0.6 ? Math.sign(sy) : 0, side = Math.abs(sx) > 0.6 ? Math.sign(sx) : 0;
  E.hold -= dt;
  if (dir && (E.lastDir !== dir || E.hold <= 0)) { bumpLetter(-dir); E.hold = E.lastDir === dir ? 0.09 : 0.35; }
  if (side && E.lastSide !== side) E.i = Math.max(0, Math.min(3, E.i + side));
  E.lastDir = dir; E.lastSide = side;
  if (input.consume('jump', 0.2) || input.consume('act', 0.2)) { if (E.i < 3) E.i++; else keepEntry(); }
}
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
function bumpLetter(d, i = G.entry.i) {
  // the fourth stop is the ghost's colour
  if (i === 3) { G.entry.color = (G.entry.color + d + GHOST_COLORS.length) % GHOST_COLORS.length; sfx('grab'); return; }
  const L = G.entry.letters, k = ABC.indexOf(L[i]);
  L[i] = ABC[((k < 0 ? 0 : k) + d + ABC.length) % ABC.length];
  sfx('grab');
}
function keepEntry() {
  const E = G.entry; if (E.done) return;
  E.done = true; E.doneT = G.winT;
  // nothing pressed while typing carries on to the board (J is a jump, X a strike)
  input.pressT.jump = input.pressT.act = -1;
  const ini = E.letters.join(''), R0 = G.result, lv = G.level, hash = G.levelHash, lid = LEVELS[lv].id;
  board.initials = ini; board.color = E.color; R0.color = E.color;
  sfx('checkpoint');
  submitRun(lid, lv + 1, hash, R0.ms, ini, R0.ghost, E.color, R0.score || 0)
    .then(best => { R0.best = best; return boardFor(lid, lv + 1, hash); })
    .then(b => { R0.board = b; })
    .catch(() => { R0.board = { rows: [], online: false }; });
}

function resize() {
  const d = Math.min(2, window.devicePixelRatio || 1);
  R.dpr = d;
  canvas.width = Math.round(canvas.clientWidth * d);
  canvas.height = Math.round(canvas.clientHeight * d);
}
window.addEventListener('resize', resize);
resize();

/* ---------------------------------------------------------------- simulation tick */
function tick(dt, quiet) {
  // through hyperspace: 1.4 s of streaking stars, then the other world, its arrival flash
  if (G.warp && !quiet) {
    G.warp.t += dt;
    if (!G.warp.out && G.warp.t > 1.4) { newGame(G.warp.to); G.started = true; G.titleA = 0; G.warp = { t: 0, out: true }; return; }
    if (G.warp.out && G.warp.t > 0.9) G.warp = null;
  }
  G.time += dt;
  input.poll(G.time);
  // the title: keys and the pad choose a level with left/right (see keydown), and start
  // with anything else; a pad's A starts
  if (!G.started && !quiet && !TEST) {
    if (input.lastDevice === 'pad') {
      const sx = input.stick.x, edge = Math.abs(sx) > 0.6 && Math.abs(G.padNav || 0) <= 0.6;
      G.padNav = sx;
      if (edge) chooseLevel(Math.sign(sx));
      const sy = input.stick.y, edgeY = Math.abs(sy) > 0.6 && Math.abs(G.padNavY || 0) <= 0.6;
      G.padNavY = sy;
      if (edgeY) setRace(sy > 0);
      if (input.consume('jump', 0.3) || input.consume('act', 0.3)) start();
    }
    if (desktop && input.pausePressed) { setPaused(true); return; }
  }
  // finished: your initials first (see entryStep), then jump goes on to the next level
  // (after the last, back to the first) and strike races this one again
  if (G.ending) {
    G.ending.t += dt;
    if (!G.ending.api) G.ending.api = filmApi();
    endingTick(G.ending, G, dt);
    // set down from a flower to the ground under it, in the dark (ending.js)
    if (G.ending.drop && G.ending.t >= 0.8) { const E = G.ending, mm = G.mantis; E.drop = false; if (mm.state === 'ground') mm.leaveSurface(); mm.grab = null; mm.state = 'air'; mm.pos.y = E.y; mm.vel.x = mm.vel.y = 0; }
    // no press cuts it short: only once the four have come and racing has opened does one
    // go on to the title
    if (G.ending.t > G.ending.skip && (input.consume('jump', 0.2) || input.consume('act', 0.2))) { finishEnding(); return; }
  } else if (G.won && G.entry && !G.entry.done && G.winT > 0.6) entryStep(dt);
  else if (G.won && G.winT > 1 && (!G.entry || (G.entry.done && G.winT - G.entry.doneT > 0.6))) {
    // the board scrolls with the stick (keys, wheel and a finger: see the handlers)
    if (G.result && G.result.board && input.lastDevice === 'pad') {
      const sy = input.stick.y, edge = Math.abs(sy) > 0.6 && Math.abs(G.padNavY || 0) <= 0.6;
      G.padNavY = sy;
      if (edge) scrollBoard(Math.sign(sy));
    }
    // the demo's last: calm, what lies past it comes by itself; racing, after the board
    if (DEMO && G.level === MAIN - 1 && ((!G.race && G.winT > 5) || input.consume('jump', 0.2))) { openPitch(); return; }
    if (input.consume('jump', 0.2)) { newGame(nextLevel(G.level)); G.started = true; return; }
    if (input.consume('act', 0.2)) { newGame(G.level); G.started = true; return; }
  }

  const m = G.mantis;
  // retry from the checkpoint: HOLD R (or the pad's Back), so a stray tap does nothing
  if (G.started && !G.won && input.retryHeld && !G.retryLock) {
    G.retryT += dt;
    if (G.retryT >= G.retryHold) { G.retryT = 0; G.retryLock = true; m.die('reset'); }
  } else { G.retryT = 0; if (!input.retryHeld) G.retryLock = false; }
  if (input.pausePressed && G.started && !G.won) { setPaused(true); return; }
  if (G.hitstop > 0) { G.hitstop -= dt; updateFX(dt * 0.25); return; }

  // the title screen runs the world with nobody at the controls
  const live = G.started && !G.won;
  const inp = live ? input : (G.ending && G.ending.inp) || IDLE;   // (a film can hold the stick)
  m.inputStick = inp.stick;
  m.update(dt, inp, G.time);
  // the ending looks where it is told (at you, then up at the sky; at the door), and the
  // garden's films move the mantis themselves: down to stand by the door, then into it
  if (G.ending) {
    m.lookAt = endingLook(G.ending, m);
    const p = endingHold(G.ending, m);
    if (p) { if (m.state === 'ground') m.leaveSurface(); m.grab = null; m.state = 'air'; m.pos.x = p.x; m.pos.y = p.y; m.vel.x = m.vel.y = 0; if (p.f) m.facing = p.f; }
  }
  updateBugs(G.world.bugs, dt, m, G.world);
  // what the level itself does: a volcano's eruptions, say
  if (G.world.update) G.world.update(dt, G.time, m, quiet ? null : worldFX, inp);
  // a level that sends you elsewhere (the meadow's saucer): through hyperspace, then there
  if (G.world.warp && !G.warp && !quiet) {
    const to = LEVELS.findIndex(L => L.id === G.world.warp);
    G.warp = { t: 0, to, out: false }; G.world.warp = null;
    sfx('rebound', 900); sfx('checkpoint');
    tel.event('secret', G.level + 1, { to: LEVELS[to].id, runSecs: Math.round(G.runTime) });
  }
  stepPlants(G.world.plants, dt, G.time, wakeBox(m), G.world.windAt, G.world.gravity || 1);
  m.post(dt);
  if (!quiet) { handleEvents(m); telemetry(dt, live); }
  else m.events.length = 0;
  if (live) {
    G.runTime += dt;
    G.rec.add(G.runTime, m);
    // the gap: your time here against the time the ghost got here
    if (G.ghost && (G.gapT = (G.gapT || 0) - dt) <= 0) { G.gapT = 0.1; const tg = G.ghost.timeAt(m.pos.x); G.gap = tg === null ? null : G.runTime - tg; }
    // the souls flocking in, and the multiplier they raise
    if (G.score && G.score.update(dt, m)) G.multPop = 0.25;
  }
  if (live && G.bannerT > 0) G.bannerT -= dt;

  // a respawn after a death, once you have played a while: ask, at most twice ever, for a
  // rating (after a death, the moment the game has stopped anyway)
  if (live && !quiet) G.playT += dt;
  if (G.askAfter && m.state !== 'dead') { G.askAfter = false; if (live && !quiet && !TEST && wantAsk()) openAsk(); }

  // checkpoints: pass one however you like. Touching it on the ground only meant a run
  // chained through the air skipped every one, and a death sent you back to the start.
  if (m.state !== 'dead') {
    for (const cp of G.world.checkpoints) {
      // (a checkpoint with `below: n` is not passed from more than n under it: the top of a
      // climb is not reached by walking past underneath)
      if (!cp.reached && m.pos.x > cp.x - 20 && !(cp.below != null && m.pos.y > cp.y + cp.below)) {
        cp.reached = true;
        if (G.world.checkpoints.indexOf(cp) >= G.world.checkpoints.indexOf(G.world.checkpoint)) G.world.checkpoint = cp;
        if (!quiet && cp !== G.world.checkpoints[0]) {
          sfx('checkpoint'); text(cp.x, cp.y - 40, 'SAVED', '#7dffb8', 14);
          if (live) tel.event('checkpoint', G.level + 1, { i: G.world.checkpoints.indexOf(cp), x: cp.x, runSecs: Math.round(G.runTime) });
        }
      }
    }
  }
  // a world's secrets: come to one and it is found (once a visit; told to the telemetry)
  if (G.world.secrets && live) for (const s of G.world.secrets) {
    if (s.found || m.state === 'dead' || Math.hypot(m.pos.x - s.x, m.pos.y - s.y) > s.r) continue;
    s.found = true; sfx('win');
    if (s.id === 'petal') markPetal(LEVELS[G.level].id);
    text(s.x, s.y - 150, s.title, '#ffe680', 26); text(s.x, s.y - 118, s.line, '#fff6d0', 14);
    burst(s.x, s.y - 40, 40, ['#ffe680', '#ff7ae0', '#ffffff'], 380); ring(s.x, s.y - 40, '#ffe680', 160);
    tel.event('secret', G.level + 1, { id: s.id, runSecs: Math.round(G.runTime) });
  }
  // the goal
  const gl = G.world.goal;
  if (gl && !G.won && live) {
    const N = gl.chain.nodes, tip = gl.chain.plant.nodes[N[N.length - 1]];
    const h = m.headPos();
    if (Math.hypot(h.x - tip.x, h.y - tip.y) < 80 || Math.hypot(m.pos.x - tip.x, m.pos.y - tip.y) < 80) {
      G.won = true; G.winT = 0; sfx('win');
      G.result = { ms: Math.round(G.runTime * 1000), ghost: G.rec.encode(), vs: G.ghost ? { initials: G.ghost.initials, ms: G.ghost.ms, score: G.ghost.score } : null, board: null, best: null };
      if (G.score) { const S = G.score; Object.assign(G.result, { pts: S.pts, mult: S.mult, bonus: S.timeBonus(G.runTime), score: S.total(G.runTime), par: S.par }); }
      // racing, your initials for the board; calm, nothing to fill in
      G.entry = G.race ? { letters: board.initials.split(''), color: board.color, i: 0, done: false, hold: 0 } : null;
      G.boardScroll = 0;
      // the last level finished: racing opens
      G.unlocked = false;
      const seen = keep(BEATEN) === '1';   // the ending watched before: a press skips it
      if (G.level === MAIN - 1 && keep(BEATEN) !== '1') { keep(BEATEN, '1'); G.unlocked = !G.raceOpen; G.raceOpen = true; }
      // the last level, played calm: the ending (ending.js), and racing after it
      if (!DEMO && !G.race && G.level === MAIN - 1) { G.ending = startEnding(m, { x: R.cam.x, y: R.cam.y, z: R.z }, G.world, WAY_NAMES); G.ending.api = filmApi(seen); G.raceOpen = true; }
      tel.end('finished', { ...telSnap(), runSecs: Math.round(G.runTime * 10) / 10, bestChain: m.bestCombo });
      burst(tip.x, tip.y, 60, ['#ff7ae0', '#ffe680', '#7dff8a'], 500);
    }
  }
  if (G.won) G.winT += dt;

  // trail
  const sp = Math.hypot(m.vel.x, m.vel.y);
  G.trail.push({ x: m.pos.x, y: m.pos.y, s: m.state === 'ground' ? 0 : sp });
  if (G.trail.length > 16) G.trail.shift();
  worldAnswers(dt, m, sp);
  updateFX(dt);
  updateCamera(dt);
}

/* The world answers the animal, in small ways that cost nothing and are never in the way:
   gliding, its wing tips draw two soft lines on the air; low over water at speed, the
   surface rings under it; and where it has walked on open ground, small flowers come up
   and stay, so the way you came is written on the level behind you. */
function worldAnswers(dt, m, sp) {
  const w = G.world, alive = m.state !== 'dead';
  G.wake = G.wake || [];
  if (alive && m.flutter && (G.wakeT = (G.wakeT || 0) - dt) <= 0) {
    G.wakeT = 0.03;
    const d = sp || 1, nx = -m.vel.y / d, ny = m.vel.x / d;
    G.wake.push({ x: m.pos.x, y: m.pos.y - 6, nx, ny, t: G.time });
  }
  while (G.wake.length && (G.time - G.wake[0].t > 0.7 || G.wake.length > 30)) G.wake.shift();
  const wy = w.waterAt(m.pos.x);
  if (alive && wy !== null && m.state !== 'ground' && wy - m.pos.y > 0 && wy - m.pos.y < 110 && sp > 200 && (G.skimT = (G.skimT || 0) - dt) <= 0) {
    G.skimT = 0.09;
    const near = 1 - (wy - m.pos.y) / 110;
    spawn({ kind: 'ripple', x: m.pos.x, y: wy + 1, vx: m.vel.x * 0.08, vy: 0, life: 0.8, max: 0.8, col: `rgba(${R.T.glint || '160,230,255'},1)`, size: 26 + 50 * near });
  }
  const ch = m.surf && m.surf.ch, f = m.sf;
  if (alive && m.state === 'ground' && ch && ch.kind === 'ground' && ch.poly && !ch.poly.paved && !ch.slick && !ch.poly.cloud && f && Math.abs(f.ny) > 0.8) {
    const B = w.blooms = w.blooms || [];
    if (Math.abs(m.pos.x - (G.bloomX ?? 1e9)) > 20) {
      G.bloomX = m.pos.x;
      const r = Math.random;
      B.push({ x: f.x + (r() - 0.5) * 36, y: f.y, t: G.time, c: (r() * 3) | 0, s: 0.8 + r() * 0.9, p: r() * 6 });
      if (B.length > 700) B.shift();
    }
  }
}

const IDLE = { stick: { x: 0, y: 0 }, jump: false, act: false, consume: () => false };

/* ---------------------------------------------------------------- telemetry */
// how far through the level a point is: 0 at the spawn, 1 at the goal
function progressAt(x) {
  const x0 = G.world.spawn.x, span = G.goalX - x0;
  return span > 0 ? Math.round(Math.max(0, Math.min(1, (x - x0) / span)) * 1000) / 1000 : null;
}
// where the mantis is and what it has: the shape every life's row ends with
function telSnap() {
  const m = G.mantis;
  return { x: Math.round(m.pos.x), y: Math.round(m.pos.y), progress: progressAt(m.pos.x), kills: m.kills };
}
function deathCause(e) {
  if (e.why === 'water') return G.world.liquid || 'water';
  if (e.why === 'hp') return e.by || 'hit';
  return e.why;   // fall, rex
}
// once a tick while the world is seen: counts the time actually played, and starts a
// life when one begins (the level opening, a respawn). Lives end where the game knows
// how: a death in handleEvents, the goal in tick, another level in newGame.
function telemetry(dt, live) {
  if (!tel.enabled) return;
  const m = G.mantis;
  tel.input = input.lastDevice === 'pad' ? 'pad' : input.lastDevice === 'touch' ? 'touch' : 'keys';
  tel.settings = { muted: !!audio.muted, music: music.on };
  if (!live) return;
  tel.play += dt;
  if (!tel.cur && m.state !== 'dead') {
    tel.begin({
      level: G.level + 1, levelId: LEVELS[G.level].id, hash: G.levelHash,
      fromX: Math.round(m.pos.x), fromProgress: progressAt(m.pos.x),
      checkpoint: Math.max(0, G.world.checkpoints.indexOf(G.world.checkpoint)), kills0: m.kills,
    });
  }
  if (tel.cur && (G.telTick = (G.telTick || 0) + 1) % 60 === 0) tel.note(telSnap());
}

// the ghost to race on this level, when racing (none until it comes)
function loadGhost() {
  const req = G.ghostReq = {}, lv = G.level;
  G.ghost = null; G.gap = null;
  if (!G.race) return;
  ghostFor(LEVELS[lv].id, lv + 1, G.levelHash).then(g => { if (G.ghostReq === req) G.ghost = g; }).catch(() => {});
}
function setRace(v) {
  v = !!v && G.raceOpen;
  if (v === G.race) return;
  G.race = v; keep(RACE, v ? '1' : '0'); loadGhost(); sfx('grab');
  G.score = v ? new Score(LEVELS[G.level].par) : null;
}

function chooseLevel(d) {
  newGame(LEVELS[G.level].secret ? 0 : (G.level + d + MAIN) % MAIN);
  sfx('wrap');
}

/* What the ending's films borrow of the game (ending.js): a scene of their own to play in, and a
   look into any world. */
const WAY_NAMES = LEVELS.slice(0, MAIN).map(L => L.name);
function filmApi(seen = false) {
  return {
    seen, mantis: () => G.mantis,
    // the film goes on in another level: its world, its look and its air, the mantis put where
    // `at` says (given its goal's flower)
    scene(id, at) {
      const L = LEVELS.find(L => L.id === id), w = L.build(), N = w.goal.chain.nodes, tip = w.goal.chain.plant.nodes[N[N.length - 1]];
      w.checkpoints = []; w.hints = []; w.secrets = null;
      for (const b of w.bugs) if (b.threat) b.alive = false;
      G.world = w; G.goalX = tip.x; setTheme(R, w.theme || 'meadow'); setAmbience(L.ambience);
      const p = at(tip); G.mantis = new Mantis(w, p.x, p.y);
      G.fx = []; G.trail = []; G.wake = []; G.flash = 0; R.jWorld = null; R.cam.x = p.x; R.cam.y = p.y;
      for (let i = 0; i < 90; i++) stepPlants(w.plants, SIM, G.time, wakeBox(G.mantis), w.windAt, w.gravity || 1);
      return w;
    },
    // a picture of a world, from (x, y), at `k` of the normal view: drawn by a renderer of its own
    peek(id, x, y, k) {
      const L = LEVELS.find(L => L.id === id), w = L.build(), c = document.createElement('canvas');
      const f = Math.min(1, 1100 / Math.max(canvas.width, canvas.height)); c.width = Math.round(canvas.width * f); c.height = Math.round(canvas.height * f);
      const R2 = makeRenderer(c); R2.dpr = 1; setTheme(R2, w.theme || 'meadow');
      const m = new Mantis(w, x, y); w.checkpoints = []; w.hints = [];
      const gt = w.goal && w.goal.chain, G2 = Object.assign(Object.create(G), { world: w, mantis: m, goalX: gt ? gt.plant.nodes[gt.nodes[gt.nodes.length - 1]].x : w.bounds.x1, ending: null, started: false, won: false, race: false, ghost: null, score: null, fx: [], trail: [], wake: [], flash: 0, noMantis: true });
      for (let i = 0; i < 24; i++) stepPlants(w.plants, SIM * 2, G.time, wakeBox(m), w.windAt, w.gravity || 1);
      R2.z = k * Math.sqrt(c.width * c.height / (720 * 410)); R2.cam.x = x; R2.cam.y = y; R2.plain = true;
      try { render(R2, G2); } catch (e) { console.warn(`the way: ${id} could not be looked into: ${e.message}`); }
      return c;
    },
  };
}

// the ending over: to the title, racing chosen, from the first level
function finishEnding() {
  G.ending = null; G.won = false;
  G.raceOpen = true; setRace(true);
  newGame(0); G.started = false; G.titleA = 1;
  input.pressT.jump = input.pressT.act = -1;
}

function scrollBoard(d) {
  const B = G.result && G.result.board;
  if (!B) return;
  G.boardScroll = Math.max(0, Math.min(Math.max(0, B.rows.length - 5), G.boardScroll + d));
}

function start() {
  G.started = true;
  G.bannerT = 2.6;
  // the press that started the game is not also a jump
  input.pressT.jump = input.pressT.act = -1;
  unlockAudio();
}

/* The plants that move: those in a fixed box round the mantis, the same on every screen (the
   rest sleep, plants.js; a world's pinned plants and driven ones always move). It was the view,
   padded: a phone sees less than a monitor, so the same inputs woke different plants and played
   a different game (the garden's column held a phone player that a monitor let by), and a ghost
   or a time on the board depended on the screen. The box is wider than the widest view any
   screen is given (a 21:9 monitor with the camera opened all the way, CAM_MIN, and panned to
   the edge of where it keeps you), so a plant on screen is a plant awake. */
const WAKE = { x: 2200, y: 1500 };
function wakeBox(m) {
  return { x0: m.pos.x - WAKE.x, x1: m.pos.x + WAKE.x, y0: m.pos.y - WAKE.y, y1: m.pos.y + WAKE.y };
}

/* ---------------------------------------------------------------- camera */
function updateCamera(dt) {
  const m = G.mantis;
  const d = R.dpr;
  const base = Math.sqrt((canvas.width / d) * (canvas.height / d) / (720 * 410));
  // the ending has the camera
  if (G.ending) { const c = endingCamera(G.ending, m, base * d, canvas.width, canvas.height); R.cam.x = c.x; R.cam.y = c.y; R.z = G.camZ = c.z; G.shake = 0; return; }
  const sp = Math.hypot(m.vel.x, m.vel.y);
  // a level can ask for a wider view around a set piece (a dinosaur is big), and where to
  // frame it; eased in and out so it never jumps
  let fr = G.world.frame && !G.closeup ? G.world.frame(m) : null;
  // a threat winding up or coming at you is kept on screen: frame between it and you
  if (!fr && !G.closeup) {
    for (const b of G.world.bugs) {
      if (!b.alive || !b.threat || b.noTarget || (b.state !== 'wind' && b.state !== 'charge')) continue;
      if (Math.hypot(b.x - m.pos.x, b.y - m.pos.y) > 700) continue;
      fr = { zoom: 0.85, ax: (b.x + m.pos.x) / 2, ay: (b.y + m.pos.y) / 2, k: 0.6 };
      break;
    }
  }
  /* A big move shows where it comes down. The flight (or a jump being charged) is run
     forward to its landing; if that, the top of the arc and you do not fit the normal
     view, the camera widens until they do, framed between them. It opens quickly, holds a
     moment after you land so a rebound does not pump it, and closes slowly. */
  const live = G.started && !G.won;
  G.arcT -= dt;
  if (G.arcT <= 0) { G.arcT = 0.05; G.arc = live && !G.closeup && !G.noArc ? m.predictArc(input) : null; }
  const zN = base * d;
  // the floor: a phone's view stops opening where the mantis would get too small to read
  const small = Math.min(canvas.width, canvas.height) / d < 500;
  const zFloor = small ? CAM_FLOOR_PX / MANTIS_H * d : 0, relFloor = zFloor / zN;
  let wide = false;
  if (G.arc) {
    // you and where you come down, each with room round it, and the top of the arc: if
    // the camera, panned to between them, still cannot hold them all, it widens by the
    // shortfall and no more. A jump that already fits leaves the camera alone.
    const a = G.arc;
    const x0 = Math.min(m.pos.x, a.land.x) - 100, x1 = Math.max(m.pos.x, a.land.x) + 100;
    const y0 = Math.min(m.pos.y, a.apex.y) - 90, y1 = Math.max(m.pos.y, a.land.y) + 80;
    const fit = Math.min(canvas.width / (x1 - x0), canvas.height / (y1 - y0)) / zN;
    wide = fit < 0.97;
    if (wide) { G.arcZ = Math.max(CAM_MIN, relFloor, fit * 0.97); G.arcX = (x0 + x1) / 2; G.arcY = (y0 + y1) / 2; G.arcHold = 0.4; }
  }
  // the hold runs down once there is nothing wide to show; slower in the air
  if (!wide) G.arcHold = Math.max(0, G.arcHold - dt * (m.state === 'ground' ? 1 : 0.5));
  const arcWant = G.arcHold > 0 ? G.arcZ : 1;
  G.zA += (arcWant - G.zA) * Math.min(1, dt * (arcWant < G.zA ? 5 : 1.1));
  G.arcK += ((G.arcHold > 0 ? 0.8 : 0) - G.arcK) * Math.min(1, dt * 3);
  G.zW += ((fr ? fr.zoom : 1) - G.zW) * Math.min(1, dt * (fr && fr.ease || 0.9));
  G.frameK += ((fr && fr.ax !== undefined ? fr.k : 0) - G.frameK) * Math.min(1, dt * 0.9);
  if (fr && fr.ax !== undefined) { G.frameX = fr.ax; G.frameY = fr.ay; }
  let zT = (G.closeup || 1) * Math.min(G.zW, G.zA) * base * d * (1 - Math.min(0.2, Math.max(0, sp - 500) / 4000)) * (G.won ? 1.15 : 1);
  if (!G.closeup) zT = Math.max(zT, zFloor);
  G.camZ += (zT - G.camZ) * Math.min(1, dt * (zT < G.camZ ? 4 : 1.5));
  R.z = G.camZ;
  const lx = Math.max(-260, Math.min(260, m.vel.x * 0.28));
  const ly = Math.max(-140, Math.min(160, m.vel.y * 0.18));
  let tx = m.pos.x + lx, ty = m.pos.y + ly - (G.closeup ? 0 : 50);
  if (G.frameK > 0.001) {
    tx += (G.frameX - tx) * G.frameK; ty += (G.frameY - ty) * G.frameK;
    // however a set piece is framed, the mantis stays well inside the view (on a phone the
    // view cannot open wide enough to hold a set piece and her both: she comes first)
    const hw1 = canvas.width / 2 / R.z, hh1 = canvas.height / 2 / R.z;
    tx = Math.max(m.pos.x - hw1 * 0.62, Math.min(m.pos.x + hw1 * 0.62, tx));
    ty = Math.max(m.pos.y - hh1 * 0.55, Math.min(m.pos.y + hh1 * 0.5, ty));
  }
  if (G.arcK > 0.001) {
    tx += (G.arcX - tx) * G.arcK; ty += (G.arcY - ty) * G.arcK;
    // an arc wider than the widest view: the landing side gets the room, but you stay on
    const hw0 = canvas.width / 2 / R.z * 0.72, hh0 = canvas.height / 2 / R.z * 0.7;
    tx = Math.max(m.pos.x - hw0, Math.min(m.pos.x + hw0, tx)); ty = Math.max(m.pos.y - hh0, Math.min(m.pos.y + hh0, ty));
  }
  // a set piece that must stay in sight (the jaws behind you), whatever the arc wants; you first
  if (fr && fr.keep) {
    const hw = canvas.width / 2 / R.z;
    tx = Math.max(m.pos.x - hw * 0.8, Math.min(tx, fr.keep.x - 60 + hw));
  }
  // by touch, the jump and strike buttons cover the lower right: the mantis, where a big
  // move comes down, and the goal's flower are kept up out from under them (the view goes
  // down a little, so they rise; eased like the rest)
  const lift = live && !G.closeup && (input.lastDevice === 'touch' || G.touchUI) ? touchLift(m, tx, ty) : 0;
  G.camLift = (G.camLift || 0) + (lift - (G.camLift || 0)) * Math.min(1, dt * (lift > (G.camLift || 0) ? 6 : 2));
  ty += G.camLift;
  const k = 1 - Math.exp(-dt * (3.5 + sp / 350));
  R.cam.x += (tx - R.cam.x) * k;
  R.cam.y += (ty - R.cam.y) * k * 0.8;
  // never show much below the water (a level can show more: a ship at sea, her waterline;
  // and by touch as much more as the buttons' lift needs)
  const hh = canvas.height / 2 / R.z;
  if (!G.closeup) R.cam.y = Math.min(R.cam.y, (G.world.viewFloor ?? 240) + G.camLift - hh);
  const b = G.world.bounds, hw = canvas.width / 2 / R.z;
  R.cam.x = Math.max(b.x0 + hw * 0.6, Math.min(b.x1 - hw * 0.6, R.cam.x));
  if (G.shake > 0) { G.shake = Math.max(0, G.shake - dt * 40); }
  G.flash = Math.max(0, G.flash - dt * 3);
  G.comboPop += dt;
}

// How far down the view must go (world units) so that the mantis, the landing of the move
// she is making and the goal's flower all sit above the touch buttons, as the camera would
// frame them at (tx, ty). The mantis is never lifted into the HUD's top row.
function touchLift(m, tx, ty) {
  const d = R.dpr, zc = R.z / d, w = canvas.width / d, h = canvas.height / d, L = input.layout();
  const zx = L.act.x - L.act.r - 10, zy = Math.min(L.jump.y - L.jump.r, L.act.y - L.act.r) - 10;
  const sx = x => (x - tx) * zc + w / 2, sy = y => (y - ty) * zc + h / 2;
  let need = 0;
  // a box [x0, y0, x1, y1] in the world: how far up it must go to clear the buttons
  const clear = (x0, y0, x1, y1) => { if (sx(x1) > zx && sx(x0) < w && sy(y0) < h + 40) need = Math.max(need, sy(y1) - zy); };
  // (her box reaches where she will be in half a second, so the view moves before she is under them)
  const ax = Math.max(-300, Math.min(300, m.vel.x * 0.5)), ay = Math.max(0, Math.min(200, m.vel.y * 0.3));
  clear(m.pos.x - 70 + Math.min(0, ax), m.pos.y - 40, m.pos.x + 70 + Math.max(0, ax), m.pos.y + 26 + ay);
  if (G.arc && G.arcHold > 0) clear(G.arc.land.x - 40, G.arc.land.y - 40, G.arc.land.x + 40, G.arc.land.y + 20);
  const gl = G.world.goal;
  if (gl) { const N = gl.chain.nodes, tip = gl.chain.plant.nodes[N[N.length - 1]]; if (Math.abs(tip.x - m.pos.x) < w / zc) clear(tip.x - 60, tip.y - 60, tip.x + 60, tip.y + 70); }
  // (no higher than leaves the mantis's head below the HUD's top row)
  const room = sy(m.pos.y - 40) - 70;
  return Math.max(0, Math.min(need, room)) / zc;
}

/* ---------------------------------------------------------------- juice */
function handleEvents(m) {
  for (const e of m.events) {
    switch (e.type) {
      case 'jump': sfx('jump'); dust(m, 6); break;
      case 'rebound':
        sfx('rebound', e.power); dust(m, 10);
        ring(m.pos.x, m.pos.y + 14, '#7dffb0', 60);
        if (e.power > 180) text(m.pos.x, m.pos.y - 40, 'REBOUND', '#b6ff8a', 16);
        G.shake = Math.min(8, 2 + e.power / 150);
        break;
      case 'bounce':
        sfx('rebound', e.power * 0.7); sfx('puff');
        burst(e.x, e.y, 14, [G.world.capSpark || '#ffb0f0', '#ffffff'], 260);
        ring(e.x, e.y, G.world.capSpark || '#ffb0f0', 70);
        G.shake = 4;
        break;
      case 'land':
        sfx('land', e.power);
        if (e.power > 420) dust(m, Math.min(14, e.power / 80));
        if (e.power > 1000) G.shake = Math.min(10, e.power / 200);
        break;
      case 'kill': {
        const col = { fly: '#ff6a5a', gnat: '#9fffd2', aphid: '#c8ff5a', moth: '#ffb0a0', hornet: '#ffb020', jelly: '#c890ff', ptero: '#ff9a50', dragonfly: '#5fd8ff', fish: '#ffb050' }[e.bug] || '#fff';
        sfx('kill', e.combo); sfx('strike');
        tel.chain(e.combo);
        burst(e.bx, e.by, e.bug === 'hornet' || e.bug === 'ptero' ? 26 : 14, [col, '#ffffff', '#7dff8a'], 420);
        ring(e.bx, e.by, col, 46);
        G.hitstop = e.air ? 0.055 : 0.035;
        G.shake = e.bug === 'hornet' || e.bug === 'ptero' ? 9 : 4;
        if (e.combo >= 2) { text(e.bx, e.by - 26, `×${e.combo}`, '#b6ff5a', 18 + Math.min(10, e.combo * 2)); G.comboPop = 0; }
        // racing: its points (none for one caught before), and its souls let go
        if (G.score && e.b && G.started && !G.won) { const p = G.score.kill(e.b, e.combo, e.bx, e.by); if (p) text(e.bx, e.by - 50, `+${p}`, '#e8fff4', 13); }
        break;
      }
      case 'lunge': sfx('lunge'); break;
      case 'whiff': sfx('whiff'); break;
      case 'miss': break;
      case 'grab': sfx('grab'); if (m.grabPt) burst(m.grabPt.x, m.grabPt.y, 5, ['#7dffb0'], 120); break;
      case 'release': sfx('release', e.power); break;
      case 'pop': sfx('puff'); sfx('rebound', 300); burst(m.pos.x, m.pos.y, 24, ['#dff4ff', '#9fd8ff', '#ffffff'], 380); ring(m.pos.x, m.pos.y, '#bfe8ff', 90); text(m.pos.x, m.pos.y - 70, 'POP!', '#dff4ff', 20); G.shake = 5; break;
      case 'hurt': sfx('hurt'); G.flash = 1; G.shake = 10; G.hitstop = 0.07; burst(m.pos.x, m.pos.y, 12, ['#ff4a4a', '#ffb020'], 300); break;
      case 'die':
        if (e.why === 'water') { sfx(G.world.liquid === 'lava' ? 'sizzle' : 'splash'); splash(m.pos.x, G.world.waterAt(m.pos.x) ?? m.pos.y); }
        else sfx('hurt');
        if (e.why !== 'reset') G.askAfter = true;
        tel.end(e.why === 'reset' ? 'retry' : 'died', { ...telSnap(), cause: e.why === 'reset' ? null : deathCause(e) });
        break;
      case 'wrap': sfx('wrap'); break;
      // back on your feet: a ring of light where you stand, so the eye finds you at once
      case 'respawn': ring(m.pos.x, m.pos.y, '#b6ffd8', 110); ring(m.pos.x, m.pos.y, '#7dffb8', 60); break;
    }
  }
  m.events.length = 0;
}

function spawn(p) { G.fx.push(p); if (G.fx.length > 500) G.fx.shift(); }
function burst(x, y, n, cols, sp) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = sp * (0.3 + Math.random() * 0.7);
    spawn({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35 + Math.random() * 0.3, max: 0.65, col: cols[i % cols.length], size: 1.5 + Math.random() * 1.5, g: 300 });
  }
}
function ring(x, y, col, size) { spawn({ kind: 'ring', x, y, vx: 0, vy: 0, life: 0.35, max: 0.35, col, size }); }
function text(x, y, t, col, size) { spawn({ kind: 'text', x, y, vx: 0, vy: -40, life: 0.9, max: 0.9, col, size, text: t }); }
function dust(m, n) {
  const f = m.sf || { nx: 0, ny: -1, x: m.pos.x, y: m.pos.y + 18 };
  for (let i = 0; i < n; i++) {
    const a = Math.atan2(f.ny, f.nx) + (Math.random() - 0.5) * 2.4, v = 60 + Math.random() * 140;
    spawn({ kind: 'dot', x: f.x + (Math.random() - 0.5) * 30, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5, max: 0.5, col: 'rgba(120,255,190,0.6)', size: 1.4, g: 200 });
  }
}
function splash(x, y) {
  const [dot, rim] = { lava: ['rgba(255,170,60,0.9)', '#ff7a2a'], acid: ['rgba(170,255,120,0.85)', '#9aff5a'] }[G.world.liquid] || ['rgba(120,220,255,0.8)', '#5fd0ff'];
  for (let i = 0; i < 26; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6, v = 150 + Math.random() * 380;
    spawn({ kind: 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.8, max: 0.8, col: dot, size: 2, g: 1200 });
  }
  ring(x, y, rim, 70);
}
// what a level can make happen on screen from its own update
const worldFX = {
  burst, ring, text, splash,
  shake(k) { G.shake = Math.max(G.shake, k); },
  sfx,
};
function updateFX(dt) {
  if (G.multPop > 0) G.multPop -= dt;
  for (const p of G.fx) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.g) p.vy += p.g * dt;
    if (p.kind === 'spark') { p.vx *= 1 - 3 * dt; p.vy *= 1 - 3 * dt; }
  }
  G.fx = G.fx.filter(p => p.life > 0);
}

/* ---------------------------------------------------------------- loop */
let acc = 0, last = performance.now(), fpsT = 0, fpsN = 0;
function loop(now) {
  const el = Math.min(0.1, (now - last) / 1000);
  last = now;
  fpsT += el; fpsN++;
  if (fpsT > 0.5) {
    G.fps = fpsN / fpsT; fpsT = 0; fpsN = 0;
    // a device that cannot hold its frame rate does without the mist, the shafts of light
    // and the earth's layers (draw.js, atmos.js: R.lean)
    if (!G.manual && !G.paused && G.focused) {
      G.slowT = Math.max(0, (G.slowT || 0) + (G.fps < 42 ? 0.5 : G.fps > 55 ? -0.1 : 0));
      if (G.slowT > 4) R.lean = true;   // and stays so: going back would only bring the stutter back
    }
  }
  G.focused = document.hasFocus();
  if (G.paused && !G.manual) {
    input.poll(G.time);
    if (desktop) menuPad();
    else if (G.ask && input.consume('act', 0.3)) rateIt('pad');
    else if (input.pausePressed || input.consume('jump', 0.3)) { if (G.ask) G.askHow = 'button'; setPaused(false); }
  }
  if (!G.manual && !G.paused) {
    acc += el;
    const t0 = performance.now();
    let n = 0;
    while (acc >= SIM && n < 8) { tick(SIM); acc -= SIM; n++; }
    if (n === 8) acc = 0;
    G.simMs = G.simMs * 0.9 + (performance.now() - t0) * 0.1;
  } else acc = 0;
  // the music for where you are and what is happening (the level's own mood if it names none)
  const w = G.world;
  // a key moment's music when the level has one going, otherwise its calm music, softer
  const key = typeof w.music === 'function' ? w.music(G.mantis) : null;
  if (G.ending) updateMusic(endingMusic(G.ending), G.paused);
  else updateMusic(key || LEVELS[G.level].calm || null, G.paused && !G.pitch, !key);
  draw();
  requestAnimationFrame(loop);
}

function draw() {
  const t0 = performance.now();
  G.glyphs = input.glyphs();
  G.muted = audio.muted; G.music = music.on;
  const sx = (Math.random() - 0.5) * G.shake, sy = (Math.random() - 0.5) * G.shake;
  R.cam.x += sx / R.z; R.cam.y += sy / R.z;
  // the ending up close: the world out of focus, coming into it
  const blur = G.ending ? endingBlur(G.ending) : 0;
  if (blur > 0.2) R.ctx.filter = `blur(${blur.toFixed(1)}px)`;
  render(R, G);
  if (blur > 0.2) R.ctx.filter = 'none';
  R.cam.x -= sx / R.z; R.cam.y -= sy / R.z;
  if (G.ending) { drawEndingOverlay(R, G.ending, G.glyphs.device); G.drawMs = G.drawMs * 0.9 + (performance.now() - t0) * 0.1; return; }
  drawHUD(R, G, input);
  if (G.started) G.titleA = Math.max(0, G.titleA - (performance.now() - (G.lastDraw || performance.now())) / 600);
  G.lastDraw = performance.now();
  drawBanner(R, G);
  drawTitle(R, G);
  if (G.warp) drawHyperspace(R, G.warp.out ? G.warp.t / 0.9 : Math.min(1, G.warp.t / 1.4), G.warp.out);
  if (G.won) drawWin(R, G);
  if (G.paused) { if (G.ask) drawAsk(R, G); else drawPause(R, G); }
  G.drawMs = G.drawMs * 0.9 + (performance.now() - t0) * 0.1;
}

// All keyboard. A key press is a user gesture, so it is where sound gets switched on;
// starting sound only from a click left a keyboard player in silence.
function setPaused(p) {
  if (p === G.paused) return;
  G.paused = p; G.menuI = 0; G.pitch = null;
  // the rating asked for, and waved away: counted, so it is asked once more at most
  if (!p && G.ask) { rateEvent('dismiss', 'death', G.askHow || 'resume'); G.askHow = null; G.ask = false; keep(ASK_NO, String((+keep(ASK_NO) || 0) + 1)); }
  // nothing held across a pause carries over: not a key, not a thumb, not a buffered press
  input.releaseTouches();
  input.pressT.jump = input.pressT.act = -1;
  G.retryT = 0;
}
// The rating, asked for: after a death, a few minutes in, once a visit and twice at most,
// never again once given. It rides on the pause: anything that resumes dismisses it.
const ASK_AFTER = 240, ASK_NO = 'mantis.askNo', RATED = 'mantis.rated';
function wantAsk() { return G.onItch && G.playT >= ASK_AFTER && !G.asked && keep(RATED) !== '1' && (+keep(ASK_NO) || 0) < 2; }
// each ask, and what came of it, goes to the telemetry as a `rate` event
function rateEvent(act, from, how) {
  tel.event('rate', G.level + 1, { act, from, how, playSecs: Math.round(G.playT), asked: +keep(ASK_NO) || 0, device: input.lastDevice || 'keys' });
}
function openAsk() { G.asked = true; setPaused(true); G.ask = true; rateEvent('shown', 'death'); }
function rateIt(how) {
  rateEvent('rate', G.ask ? 'death' : 'title', how);
  keep(RATED, '1'); G.ask = false;
  window.open(RATE_URL, '_blank', 'noopener');
  setPaused(false);
}
// What each of the pause screen's choices does (draw.js pauseMenu); the rest are
// the desktop build's, and its demo's.
function menuDo(id) {
  if (id === 'resume') { if (G.pitch === 'end') toTitle(); else setPaused(false); }
  if (id === 'pitch') openPitch();
  if (id === 'store') desktop.store();
  if (id === 'retry') { setPaused(false); G.mantis.die('reset'); }
  if (id === 'sound') setMuted(!audio.muted);
  if (id === 'music') setMusic(!music.on);
  if (id === 'full') desktop.toggleFullscreen();
  if (id === 'title') toTitle();
  if (id === 'quit') desktop.quit();
}
// the demo's last screen (pitch.js): after its last level, or from the menu
function openPitch() {
  loadPitch(); setPaused(true);
  G.pitch = G.won ? 'end' : 'pitch'; G.pitchAt = performance.now(); G.menuI = 0;
  input.pressT.jump = input.pressT.act = -1;
}
function toTitle() {
  setPaused(false);
  G.won = false; G.warp = null; newGame(LEVELS[G.level].secret ? 0 : G.level); G.started = false; G.titleA = 1;
}
/* The desktop menu, by keys and by pad: up and down choose, jump (or Enter) does it, Escape
   or Start or the strike goes back. */
const menuNow = () => pauseMenu(canvas.clientWidth, canvas.clientHeight, G.pitch || (G.started ? '' : 'title'));
function menuMove(d) { const n = menuNow().length; G.menuI = (G.menuI + d + n) % n; sfx('grab'); }
function menuKey(e) {
  input.pressT.jump = input.pressT.act = -1;   // the menu's press, not the mantis's
  e.preventDefault();
  if (e.code === 'ArrowUp' || e.code === 'KeyW') menuMove(-1);
  else if (e.code === 'ArrowDown' || e.code === 'KeyS') menuMove(1);
  else if (e.repeat) return;
  else if (['Enter', 'NumpadEnter', 'Space', 'KeyZ', 'KeyJ'].includes(e.code)) menuDo(menuNow()[G.menuI].id);
  else if (['Escape', 'KeyP', 'KeyX', 'KeyK'].includes(e.code)) menuDo('resume');
  else if (e.code === 'KeyM') menuDo('sound');
  else if (e.code === 'KeyN') menuDo('music');
}
function menuPad() {
  if (input.lastDevice !== 'pad') return;
  const sy = input.stick.y, edge = Math.abs(sy) > 0.6 && Math.abs(G.padNavY || 0) <= 0.6;
  G.padNavY = sy;
  if (edge) menuMove(Math.sign(sy));
  if (input.consume('jump', 0.3)) menuDo(menuNow()[G.menuI].id);
  else if (input.pausePressed || input.consume('act', 0.3)) menuDo('resume');
}
window.addEventListener('keydown', e => {
  unlockAudio();
  if (G.ask && (e.code === 'Enter' || e.code === 'NumpadEnter')) { rateIt('key'); e.preventDefault(); return; }
  if (G.ask) G.askHow = 'key';
  // initials: type them
  if (G.won && G.entry && !G.entry.done && G.winT > 0.6) {
    const ch = /^Key([A-Z])$/.exec(e.code) || /^Digit([0-9])$/.exec(e.code);
    const E = G.entry;
    if (ch) { if (E.i < 3) { E.letters[E.i] = ch[1]; E.i++; sfx('grab'); } e.preventDefault(); return; }
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown') { bumpLetter(e.code === 'ArrowUp' ? 1 : -1); e.preventDefault(); return; }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { E.i = Math.max(0, Math.min(3, E.i + (e.code === 'ArrowLeft' ? -1 : 1))); e.preventDefault(); return; }
    if (e.code === 'Enter' || e.code === 'Space') { if (E.i < 3 && e.code === 'Space') E.i++; else keepEntry(); e.preventDefault(); return; }
    if (e.code === 'Backspace') { E.i = Math.max(0, E.i - 1); e.preventDefault(); return; }
    return;   // nothing else does anything here (M, N, P ...)
  }
  if (desktop && G.paused) { menuKey(e); return; }
  if (desktop && !G.started && e.code === 'Escape') { setPaused(true); e.preventDefault(); return; }
  if (!G.started && !TEST && !e.repeat) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { chooseLevel(-1); e.preventDefault(); return; }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') { chooseLevel(1); e.preventDefault(); return; }
    if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'ArrowDown' || e.code === 'KeyS') { setRace(e.code === 'ArrowDown' || e.code === 'KeyS'); e.preventDefault(); return; }
    if (e.code !== 'Backquote' && e.code !== 'KeyM') { start(); return; }
  }
  if (G.won && (e.code === 'ArrowUp' || e.code === 'ArrowDown')) { scrollBoard(e.code === 'ArrowDown' ? 1 : -1); e.preventDefault(); return; }
  if (e.code === 'Backquote') G.debug = !G.debug;
  if (e.code === 'KeyM') setMuted(!audio.muted);
  if (e.code === 'KeyN') setMusic(!music.on);
  if ((e.code === 'Escape' || e.code === 'KeyP') && G.started && !G.won) { setPaused(!G.paused); e.preventDefault(); return; }
  if (G.paused && e.code !== 'KeyR' && e.code !== 'KeyM') setPaused(false);
});
// sound can only start inside a gesture, and on a phone that is the finger LIFTING
for (const ev of ['touchend', 'pointerup', 'click']) window.addEventListener(ev, unlockAudio, { passive: true });
// out of focus, the game cannot hear the keyboard: pause rather than play on deaf
window.addEventListener('blur', () => { if (G.started && !G.won && !TEST) setPaused(true); });
canvas.addEventListener('pointerdown', e => {
  unlockAudio();
  // a click on the desktop menu is the menu's (input.js, first): not also a start
  if (G.menuTap) { G.menuTap = false; return; }
  if (e.pointerType === 'mouse') G.mouseSeen = true;
  // initials on a touch screen: the top or bottom of a letter turns it, OK keeps them
  if (G.won && G.entry && !G.entry.done && G.winT > 0.6) {
    const L = entryLayout(canvas.clientWidth, canvas.clientHeight);
    for (let i = 0; i < 3; i++) { const b = L.boxes[i]; if (e.offsetX > b.x && e.offsetX < b.x + b.w && e.offsetY > b.y - 30 && e.offsetY < b.y + b.h + 30) { G.entry.i = i; bumpLetter(e.offsetY < b.y + b.h / 2 ? 1 : -1, i); return; } }
    for (let k = 0; k < L.swatches.length; k++) { const c = L.swatches[k]; if (Math.hypot(e.offsetX - c.x, e.offsetY - c.y) < c.r + 6) { G.entry.color = k; G.entry.i = 3; sfx('grab'); return; } }
    if (e.offsetX > L.ok.x && e.offsetX < L.ok.x + L.ok.w && e.offsetY > L.ok.y && e.offsetY < L.ok.y + L.ok.h) { keepEntry(); return; }
  }
  if (G.ending) { if (G.ending.t > G.ending.skip) finishEnding(); return; }
  const ML = input.layout().music;
  if (Math.hypot(e.offsetX - ML.x, e.offsetY - ML.y) < ML.r * 1.5) return;   // the music button, not a start
  if (!G.started && !TEST) {
    // only the arrows choose; a tap anywhere else (the JUMP button included) begins
    const A = titleArrows(canvas.clientWidth, canvas.clientHeight);
    const Mo = G.raceOpen ? titleModes(canvas.clientWidth, canvas.clientHeight) : null;
    const Rb = G.raceOpen && G.onItch ? titleRate(canvas.clientWidth, canvas.clientHeight) : null;
    // the rating is on the game's itch page, in a tab of its own (signed in there, not here)
    if (Rb && Math.abs(e.offsetX - Rb.x) < Rb.w / 2 && Math.abs(e.offsetY - Rb.y) < Rb.h / 2 + 6) { rateEvent('rate', 'title', 'tap'); keep(RATED, '1'); window.open(RATE_URL, '_blank', 'noopener'); return; }
    if (Math.hypot(e.offsetX - A.lx, e.offsetY - A.y) < A.r * 1.4) chooseLevel(-1);
    else if (Math.hypot(e.offsetX - A.rx, e.offsetY - A.y) < A.r * 1.4) chooseLevel(1);
    else if (Mo && Math.abs(e.offsetY - Mo.y) < 24 && Math.abs(e.offsetX - Mo.calm) < 60) setRace(false);
    else if (Mo && Math.abs(e.offsetY - Mo.y) < 24 && Math.abs(e.offsetX - Mo.race) < 60) setRace(true);
    else start();
    return;
  }
  // the board at the goal: a finger drags it up and down
  if (G.won && G.result && G.result.board) {
    const P = boardPanel(canvas.clientWidth, canvas.clientHeight);
    if (e.offsetX > P.x && e.offsetX < P.x + P.w && e.offsetY > P.y && e.offsetY < P.y + P.h) G.drag = { y: e.offsetY, s: G.boardScroll };
  }
});
canvas.addEventListener('pointermove', e => {
  if (desktop && G.paused) { const i = menuNow().findIndex(b => e.offsetX > b.x && e.offsetX < b.x + b.w && e.offsetY > b.y && e.offsetY < b.y + b.h); if (i >= 0) G.menuI = i; }
  if (!G.drag) return;
  const B = G.result && G.result.board;
  if (!B) { G.drag = null; return; }
  G.boardScroll = Math.max(0, Math.min(Math.max(0, B.rows.length - 5), G.drag.s + Math.round((G.drag.y - e.offsetY) / 32)));
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { G.drag = null; });
canvas.addEventListener('wheel', e => { if (G.won) { scrollBoard(Math.sign(e.deltaY)); e.preventDefault(); } }, { passive: false });
// touch: the pause button, and the menu while paused
input.paused = () => G.paused;
input.onPauseTap = () => { if (G.started && !G.won) setPaused(true); };
input.onMusicTap = () => setMusic(!music.on);
// the finish screen's choices, for a finger (not on the board, which a finger scrolls)
input.choosing = (x, y) => {
  if (!G.won || G.ending || (G.entry && !G.entry.done)) return false;
  if (G.result && G.result.board) { const P = boardPanel(canvas.clientWidth, canvas.clientHeight); if (x > P.x && x < P.x + P.w && y > P.y && y < P.y + P.h) return false; }
  return true;
};
input.onMenuTap = (x, y) => {
  G.menuTap = !!desktop && input.lastDevice !== 'touch';
  const w = canvas.clientWidth, h = canvas.clientHeight;
  // the rating: its button rates, a tap anywhere else is "not now"
  if (G.ask) { const b = askLayout(w, h).rate; if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) rateIt('tap'); else { G.askHow = 'tap'; setPaused(false); } return; }
  for (const b of menuNow()) {
    if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) continue;
    menuDo(b.id);
  }
};
// take the keyboard on load, which works whenever the browser allows it (a normal tab)
try { window.focus(); canvas.focus({ preventScroll: true }); } catch (e) { /* embedded: a click will do it */ }

// the rating is asked for only where it can be given: the itch build (`?itch` to try it)
G.onItch = tel.host === 'itch' || new URLSearchParams(location.search).has('itch');
if (desktop && !params.has('level')) G.level = Math.max(0, Math.min(MAIN - 1, parseInt(keep(LAST), 10) || 0));
G.raceOpen = raceOpen(); G.race = G.raceOpen && keep(RACE) === '1';
newGame();
requestAnimationFrame(loop);

/* ---------------------------------------------------------------- test handle */
// Reaching for the handle is what every harness and press tool does and no player ever
// does, so it marks this page's telemetry as not a person's (see src/telemetry.js).
const handle = {
  audio,
  renderWorld() { render(R, G); },   // the world alone, no HUD or title (press images)
  G, R, TUNE, PLANT, input, LEVELS, WAKE,
  renderWorld() { render(R, G); },   // the world alone, as the camera is set: no HUD (tools: overview)
  level(i) { newGame(typeof i === 'string' ? LEVELS.findIndex(L => L.id === i) : i); },
  race(v = true) { G.raceOpen = true; setRace(v); },
  // the ending, from t seconds in (tests and screenshots): the level's own (the garden: the door
  // its goal is now; onward=true for the way on, when the world has one)
  ending(t = 0, onward) { const w = G.world; if (onward !== undefined && w.onwardGoal) w.goal = onward ? w.onwardGoal : w.doorGoal || w.goal; G.won = true; G.ending = startEnding(G.mantis, null, w, WAY_NAMES); G.ending.t = t; },
  pauseMenu: () => menuNow(),
  start() { G.started = true; },
  setInput(o) { input.override = o; },
  step(n = 1) { for (let i = 0; i < n; i++) tick(SIM); draw(); },
  stepNoDraw(n = 1) { for (let i = 0; i < n; i++) tick(SIM); },
  draw,
  newGame,
  get m() { return G.mantis; },
  teleport(x, y) { const m = G.mantis; m.spawn(x, y); R.cam.x = x; R.cam.y = y; },
  snap() {
    const m = G.mantis;
    return {
      state: m.state, x: m.pos.x, y: m.pos.y, vx: m.vel.x, vy: m.vel.y, gs: m.gs, facing: m.facing,
      surf: m.surf ? { kind: m.surf.ch.kind, plant: m.surf.ch.plant.kind, k: m.surf.k, t: m.surf.t, side: m.surf.side } : null,
      kills: m.kills, combo: m.combo, hp: m.hp, upA: m.upA,
      feet: m.rig.legs.map(l => ({ planted: l.planted, x: l.foot.x, y: l.foot.y, kind: l.grip ? l.grip.ch.kind : null })),
    };
  },
};
Object.defineProperty(window, '__mantis', {
  configurable: true,
  get() { tel.handleTouched = true; return handle; },
});
