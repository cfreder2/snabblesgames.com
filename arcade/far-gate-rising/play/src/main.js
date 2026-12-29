import { newGame, step, act, serialize, deserialize, offlineProgress, fmt, jumpPoints, useLore } from './sim.js';
import * as lore from './lore.js';
import { Renderer, Assets, useTale } from './render.js';
import { UI } from './ui.js';
import { SHIPS, SYSTEM_RADIUS } from './data.js';
import { audio, renderCheck, SFX_NAMES } from './audio.js';
import { telemetry } from './telemetry.js';

useLore(lore);   // callouts, saga and hail text come from the writer's library (docs/STORY.md)
const SAVE = 'ev-idle-save-1';
const assets = new Assets();
// Sprites are optional. art/sprites/manifest.json lists the ones that exist (regenerate it with
// `node art/manifest.mjs` after adding art), so a missing painting is never requested; without a
// manifest each key is tried and a 404 falls back to the procedural stand-in. Ships are loaded
// up front; planets (planet_<type>_0..2), stars (star_0..3), stations and asteroids are asked
// for by the renderer as each system needs them.
const SPRITES = [
  ...Object.keys(SHIPS).map(k => 'ship_' + k),
  'station', 'station_1', 'station_2', 'asteroid_0', 'asteroid_1', 'asteroid_2',
];
assets.init(SPRITES);

let S = null, hadSave = false, offline = null;
try {
  const raw = localStorage.getItem(SAVE);
  if (raw) {
    const data = JSON.parse(raw);
    S = deserialize(data); hadSave = true;
    const away = (Date.now() - data.saved) / 1000;
    if (away > 60) {
      S.manual = false;   // the time away is Teller's: never reckoned with the captain at the helm
      const r = offlineProgress(S, away);
      if (r.gain > 0) offline = { ...r, away };
    }
  }
} catch (e) { console.warn('save failed to load', e); S = null; }
if (!S) S = newGame();

const canvas = document.getElementById('view');
const R = new Renderer(canvas, assets); useTale((s) => act.tale(s));   // not through window.__ev: that would switch telemetry off
const ui = new UI(S, {
  R, save, reset() { localStorage.removeItem(SAVE); location.reload(); },
  onAscend() { R.starSys = -1; R.cam.x = S.ship.x; R.cam.y = S.ship.y; },
  zoom(d) { R.userZoom = Math.max(0.5, Math.min(2.2, R.userZoom * (d > 0 ? 1.15 : 1 / 1.15))); },
  cinema() { ui.toggleCinema(); },
  // save export and import (Help): the autosave's own serialiser, a check that the save loads, and a load that replaces this captain
  saveData() { return serialize(S); },
  checkSave(data) {
    if (!data || typeof data !== 'object' || data.seed == null || !data.ship || !SHIPS[data.ship.type] || !Number.isFinite(+data.credits)) return { ok: false, why: 'That is not a Far Gate Rising save.' };
    let T = null; try { T = deserialize(JSON.parse(JSON.stringify(data))); } catch (e) { return { ok: false, why: 'That save is damaged and does not load.' }; }
    return { ok: true, ship: SHIPS[T.ship.type].name, name: T.shipName || '', credits: Math.round(T.credits || 0), day: Math.floor(T.day || 0), galaxy: (T.galIndex || 0) + 1, saved: data.saved || null };
  },
  loadSave(data) { frozen = true; localStorage.setItem(SAVE, JSON.stringify(data)); location.reload(); },
});
R.tagOf = (e) => ui.shipTag(ui.S, e);   // what a ship is, in words, from its role and flags (for labels; see ui.shipTag)
ui.boot({ hadSave, offline });   // title screen, or straight in; the welcome-back panel follows
telemetry.start(S, { act, audio, hadSave, offline });   // anonymous play statistics (src/telemetry.js); silent on localhost and under test
addEventListener('resize', () => R.resize());
canvas.addEventListener('wheel', e => { e.preventDefault(); ui.hooks.zoom(-e.deltaY); }, { passive: false });

let frozen = false;   // a save just imported: nothing writes over it before the reload
function save() { if (frozen) return; try { localStorage.setItem(SAVE, JSON.stringify(serialize(S))); } catch (e) { /* private mode */ } }
setInterval(save, 8000);
addEventListener('beforeunload', save);
// itch deletes a build's files the moment a newer one is pushed. A tab still open on the old build keeps
// running, but every picture it has not loaded yet fails: grey faces, broken bay icons, plain turret discs.
// So when a picture fails (and on coming back to the tab, and every 10 minutes) ask whether our own
// index.html is still there; a 404 means this build is gone, and the player is offered a reload.
// The save lives in the browser, not the build, so nothing is lost.
let staleAt = 0, staleShown = false;
function staleCheck() {
  if (staleShown || Date.now() - staleAt < 30000 || !/^https?:$/.test(location.protocol) || /^(localhost|127\.|\[::1\])/.test(location.hostname)) return;
  staleAt = Date.now();
  fetch(new URL('index.html', location.href), { cache: 'no-store' }).then(r => { if (r.status === 404 || r.status === 410) staleBanner(); }).catch(() => { /* offline: say nothing */ });
}
function staleBanner() {
  if (staleShown) return; staleShown = true; save();
  const el = document.createElement('div'); el.id = 'stale';
  el.innerHTML = '<span>A new version of the game is out, so this page can no longer load pictures. Your game is saved.</span><button class="gold" type="button">Reload</button>';
  el.querySelector('button').addEventListener('click', () => {
    save();
    // inside itch's frame a reload would ask for the deleted build again: reload the itch page, which serves the new one
    if (/\.itch\.zone$/.test(location.hostname) && top !== self) { const ref = /^https:\/\/[^/]+\.itch\.io\/[^/?#]+/.test(document.referrer) ? document.referrer : 'https://cfreder2.itch.io/far-gate-rising'; try { top.location.href = ref; return; } catch (e) { /* the frame may not move the page */ } }
    location.reload();
  });
  document.body.appendChild(el);
}
addEventListener('error', (ev) => { const t = ev.target; if (t && t.tagName === 'IMG' && /\/art\//.test(t.src || '')) staleCheck(); }, true);
addEventListener('artmiss', staleCheck);
setInterval(staleCheck, 600000);
// A hidden tab stops the frame loop, so the time it spends hidden is reckoned like time away: on coming
// back after more than a minute, offline progress for that span and the welcome-back report, as on a
// fresh load. A short hide just resumes. (The UI hands the helm to Teller as the tab hides.)
let hiddenAt = null;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { save(); hiddenAt = Date.now(); return; }
  staleCheck();
  if (hiddenAt == null) return;
  const away = (Date.now() - hiddenAt) / 1000; hiddenAt = null;
  last = performance.now();   // the frame loop resumes from now, not from when it stopped
  if (away <= 60 || S.paused || ui.titleOn || R.death || R.cross) return;
  try {
    S.manual = false;
    const r = offlineProgress(S, away);
    if (r.gain > 0) { ui.offline = { ...r, away }; ui.showWelcome(ui.offline); }
    save();
  } catch (e) { console.warn('catch-up failed', e); }
});

// ----- keyboard (never the F-keys)
const K = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down', ' ': 'fire', Shift: 'boost', l: 'land', j: 'jump' };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (ui.key(e, k)) return;   // title, help (?), chart, cinema, port, and why L or J refused
  if (S.manual && K[k]) { S.keys[K[k]] = true; e.preventDefault(); const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); return; }   // (a button keeps focus after a click: Space must not press it again)
  if (e.repeat) return;
  if (k === 'h') S.manual ? act.release(S) : act.takeHelm(S);
  else if (k === 'm') document.getElementById('mapm').classList.contains('show') ? document.querySelectorAll('.modal').forEach(m => m.classList.remove('show')) : ui.openMap();
  else if (k === 'p') S.paused = !S.paused;
  else if (k === 'c') ui.hooks.cinema();
  else if (k === 'n') audio.toggleMute();
  else if (k === 'Escape') document.querySelectorAll('.modal').forEach(m => m.classList.remove('show'));
  else if (['1', '2', '3', '4', '5'].includes(k)) { const sp = [1, 2, 4, 8, 16][+k - 1]; if (sp <= act.maxSpeed(S)) { S.speed = sp; S.paused = false; } }
  else if (k === '=' || k === '+') ui.hooks.zoom(1); else if (k === '-') ui.hooks.zoom(-1);
});
addEventListener('keyup', e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (K[k]) S.keys[K[k]] = false; });
// itch.io serves the game in a cross-origin iframe where focus starts outside it: any press takes it, so the keyboard works
addEventListener('pointerdown', () => { if (!document.hasFocus()) window.focus(); }, { capture: true, passive: true });
// a click on a hostile selects it
canvas.addEventListener('pointerdown', e => {
  if (S.mode !== 'space') return;
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, z = (R.cam && R.cam.z) || 1;
  // the ship whose hull is under the click (a titan or a capital is hundreds of pixels across: its centre is not where you click),
  // the one most squarely under it when hulls overlap; else the nearest centre within 60 px, as before
  let best = null, bd = 60, hit = null, hk = 1;
  for (const en of S.ents) {
    if (en.dead) continue; const d = Math.hypot(R.wx(en.x) - x, R.wy(en.y) - y), hull = ((SHIPS[en.type] || {}).len || 0) * z * (en.titan ? 0.4 : 0.45);
    if (hull > 30 && d < hull && d / hull < hk) { hk = d / hull; hit = en; }
    if (d < bd) { bd = d; best = en; }
  }
  if (best && bd < 18) hit = best;   // a small ship clicked dead centre, even over a big hull
  if (hit || best) S.sel = hit || best;
});

// ----- radar
const radar = document.getElementById('radar');
function drawRadar() {
  const dpr = Math.min(2, devicePixelRatio || 1), w = radar.clientWidth; if (!w) return;
  if (radar.width !== w * dpr) { radar.width = radar.height = w * dpr; }
  const g = radar.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, w);
  const c = w / 2, sc = c / 3300;
  g.strokeStyle = 'rgba(120,170,255,.2)'; for (let r = 1; r <= 3; r++) { g.beginPath(); g.arc(c, c, c * r / 3.1, 0, 6.3); g.stroke(); }
  g.beginPath(); g.moveTo(c, 0); g.lineTo(c, w); g.moveTo(0, c); g.lineTo(w, c); g.stroke();
  if (R.death) return;   // the loss is still playing: the scope is dark, not "docked"
  if (S.mode !== 'space') { g.fillStyle = 'rgba(190,210,255,.6)'; g.font = '11px Rajdhani'; g.textAlign = 'center'; g.fillText('DOCKED', c, c + 4); return; }
  const sh = S.ship, sys = S.gal.systems[S.sysId];
  const P = (x, y) => [c + (x - sh.x) * sc, c + (y - sh.y) * sc];
  const sun = P(0, 0); g.fillStyle = sys.star; g.beginPath(); g.arc(sun[0], sun[1], 4, 0, 6.3); g.fill();
  for (const p of sys.planets) { const [x, y] = P(p.x, p.y); g.fillStyle = p.inhabited ? '#8fc4ff' : '#667'; g.beginPath(); g.arc(x, y, p.inhabited ? 3.5 : 2.5, 0, 6.3); g.fill(); }
  for (const j of jumpPoints(S)) { const [x, y] = P(j.x, j.y); g.strokeStyle = '#9fd0ff'; g.strokeRect(x - 3, y - 3, 6, 6); }
  if (S.rocks && S.rocks.length) { g.fillStyle = 'rgba(176,160,138,.8)'; for (const k of S.rocks) { const [x, y] = P(k.x, k.y); if (x < -4 || x > w + 4 || y < -4 || y > w + 4) continue; g.beginPath(); g.arc(x, y, Math.max(1.1, k.r * sc), 0, 6.3); g.fill(); } }   // asteroid fields: the rocks that stop shots
  for (const e of S.ents) { const [x, y] = P(e.x, e.y); g.fillStyle = e.team === 'pirate' ? '#ff6a5a' : e.team === 'trader' ? '#bbb08a' : '#6aa8ff'; g.fillRect(x - 1.5, y - 1.5, 3, 3); }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(c, c, 2.5, 0, 6.3); g.fill();
}

// ----- loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  // the new-ship card holds the clock while it is up, and the world stops for the Far Gate's crossing and the page after it
  // (body.crossing), so nothing is bought or fought behind the scene (the harness's __ev.step still runs)
  if (!ui.clockHeld && !(R && R.cross) && !document.body.classList.contains('crossing')) step(S, dt);
  telemetry.frame(S);      // reads S.fx and diffs the state; never empties or changes either
  audio.frame(S, R, dt);   // before the renderer empties S.fx
  ui.fx(S);                // comms chatter, read before the renderer empties S.fx
  // a throw while drawing must not stop the game or freeze the HUD: log it once and carry on
  try { R.draw(S, dt); } catch (e) { if (!frame.warned) { frame.warned = true; console.error('render', e); telemetry.error('render', e); } S.fx.length = 0; }
  try { ui.update(dt); } catch (e) { if (!frame.warnedUi) { frame.warnedUi = true; console.error('ui', e); telemetry.error('ui', e); } }
  drawRadar();
  requestAnimationFrame(frame);
}
audio.init();
requestAnimationFrame(frame);
setTimeout(() => document.getElementById('veil').classList.add('gone'), 600);

// test & debug hooks (see docs/DESIGN.md → Testing)
// Reaching for the hook is what every harness does and no player ever does, so it stops this
// page's telemetry (see src/telemetry.js).
const hook = { get S() { return S; }, R, ui, act, step: (secs) => step(S, secs), fmt, audio, renderCheck, SFX_NAMES, telemetry };
Object.defineProperty(window, '__ev', { configurable: true, get() { telemetry.harness(); return hook; } });
