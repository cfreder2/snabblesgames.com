// The start screen, the Esc menu, settings and key bindings.
//
// Settings live in localStorage ("avaraNext.settings"); the URL still overrides them for
// the one visit (?sens, ?invert, ?fov, ?vol, ?fxvol, ?musicvol, ?q, ?fps / ?debug, ?chatter, ?hud, ?arrow, ?controls), and an
// overridden one is shown greyed out in the menu. Key bindings are KeyboardEvent.code
// values, or Mouse0 to Mouse4 for the buttons (0 left, 1 middle, 2 right); each action
// has two slots. The defaults are Avara's (FMAP 8000 in Avara's resources: Q arms the
// smart missile, E the grenade, Shift is vertical motion, Tab the scout view) with ours on
// top (T flies or orders the scout, B or R boost, F look ahead, ` held shows the scores), and the right button arms the
// grenade. An action added since the bindings were saved gets its
// default keys, taken from whatever action had them.

/** The game's name, on the start screen. It isn't final: change it here. */
export const GAME_TITLE = "Avara Next";

/** Every action that can be bound: id, what the menu calls it, the default bindings. */
export const ACTIONS = [
  { id: "forward", label: "walk forward", keys: ["KeyW", "ArrowUp"] },
  { id: "back", label: "walk back", keys: ["KeyS", "ArrowDown"] },
  { id: "left", label: "left (Modern, Shooter: step left · Classic: turn left)", keys: ["KeyA", "ArrowLeft"] },
  { id: "right", label: "right (Modern, Shooter: step right · Classic: turn right)", keys: ["KeyD", "ArrowRight"] },
  { id: "strafeLeft", label: "step left (strafe)", keys: ["KeyZ"] },
  { id: "strafeRight", label: "step right (strafe)", keys: ["KeyX"] },
  { id: "jump", label: "jump (hold to gather)", keys: ["Space"] },
  { id: "down", label: "down (scout: sink)", keys: ["KeyC"] },
  { id: "stance", label: "stance (hold + mouse)", keys: ["ShiftLeft", "ShiftRight"] },
  { id: "fire", label: "fire", keys: ["Mouse0"] },
  { id: "grenade", label: "arm grenade", keys: ["KeyE", "Mouse2"] },
  { id: "missile", label: "arm smart missile", keys: ["KeyQ"] },
  { id: "boost", label: "boost shields and energy", keys: ["KeyB", "KeyR"] },
  { id: "scoutView", label: "scout view (third person)", keys: ["Tab"] },
  { id: "scout", label: "scout: fly (tap) / order (hold + a key)", keys: ["KeyT"] },
  { id: "aim", label: "look straight ahead", keys: ["KeyF", "Mouse1"] },
  { id: "shoulder", label: "Shooter: swap shoulders", keys: ["KeyV"] },
  { id: "scores", label: "scoreboard (hold)", keys: ["Backquote"] },
  { id: "help", label: "key card", keys: ["KeyH"] },
  { id: "mute", label: "mute", keys: ["KeyM"] },
  { id: "menu", label: "menu (as Esc; in Safari and Firefox, Esc also leaves full screen)", keys: ["KeyP"] },
];
const SLOTS = 2;

// hud: "visor" (ours: instruments on the upper glass, visor.js, with modernhud.js's messages
// and scoreboard) or "classic" (Avara's info panel, hud.js). A stored "modern" (the
// dashboard HUD, since removed) reads as "visor".
// controls: "modern" (the keys walk and step sideways relative to the view, controls.js),
// "classic" (Avara's: A and D turn the legs; Z and X step sideways) or "shooter" (Modern's
// keys with an over-the-shoulder camera: controls.js, main.js).
const DEFAULTS = { sens: 1, invertY: false, fov: 50, master: 1, effects: 1, music: 0.8, quality: "high", fps: false, chatter: false, hud: "visor", arrow: "ground", controls: "modern" };
const STORE = "avaraNext.settings";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (s, d) => (Number.isFinite(Number(s)) && s !== "" ? Number(s) : d);
const flag = (q, k) => q.get(k) !== "0" && q.get(k) !== "false";

/** What the URL says, for the settings it can set. */
function fromUrl(q) {
  const u = {};
  if (q.has("sens")) u.sens = num(q.get("sens"), 1) || 1;
  if (q.has("invert")) u.invertY = flag(q, "invert");
  if (q.has("fov")) u.fov = num(q.get("fov"), 50) || 50;
  if (q.has("vol")) u.master = clamp(num(q.get("vol"), 1), 0, 1);
  if (q.has("fxvol")) u.effects = clamp(num(q.get("fxvol"), 1), 0, 1);
  if (q.has("musicvol")) u.music = clamp(num(q.get("musicvol"), 0.8), 0, 1);
  if (q.has("q")) u.quality = q.get("q") === "low" ? "low" : "high";
  if (["debug", "fps", "bench", "gpu"].some((k) => q.has(k))) u.fps = true;
  if (q.has("chatter")) u.chatter = flag(q, "chatter");
  if (q.has("hud")) u.hud = q.get("hud") === "classic" ? "classic" : "visor";
  if (q.has("arrow")) u.arrow = q.get("arrow") === "overhead" ? "overhead" : "ground";
  if (q.has("controls")) u.controls = ["classic", "shooter"].includes(q.get("controls")) ? q.get("controls") : "modern";
  return u;
}

const defaultKeys = () => Object.fromEntries(ACTIONS.map((a) => [a.id, [...a.keys, ...Array(SLOTS).fill(null)].slice(0, SLOTS)]));

/**
 * The settings: get(k) is what's in force (the URL's, else the stored, else the default);
 * set(k, v) stores one and tells the listeners; codes(action) are its bindings.
 */
export function createSettings(q, storage = globalThis.localStorage) {
  let saved = {};
  try { saved = JSON.parse(storage?.getItem(STORE) ?? "{}") ?? {}; } catch { saved = {}; }
  const url = fromUrl(q);
  const stored = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS)) if (k in saved && typeof saved[k] === typeof DEFAULTS[k]) stored[k] = saved[k];
  // A choice saved that the menu no longer offers (the dashboard HUD, "modern") is the default.
  for (const [k, opts] of Object.entries(SET_CHOICES)) if (!opts.some(([v]) => v === stored[k])) stored[k] = DEFAULTS[k];
  const keys = defaultKeys();
  for (const [id, codes] of Object.entries(saved.keys ?? {})) if (keys[id] && Array.isArray(codes)) keys[id] = [...codes, null, null].slice(0, SLOTS).map((c) => (typeof c === "string" ? c : null));
  // New actions keep their defaults (Tab went from the scout to the scout view).
  if (saved.keys) {
    for (const a of ACTIONS) {
      if (a.id in saved.keys) continue;
      for (const [id, codes] of Object.entries(keys)) if (id !== a.id) for (let i = 0; i < SLOTS; i++) if (a.keys.includes(codes[i])) codes[i] = null;
    }
  }
  const listeners = [];
  // code -> the actions it's bound to, rebuilt on each change.
  let byCode = new Map();
  const index = () => {
    byCode = new Map();
    for (const [id, codes] of Object.entries(keys)) for (const c of codes) if (c) byCode.set(c, [...(byCode.get(c) ?? []), id]);
  };
  index();
  const save = () => { try { storage?.setItem(STORE, JSON.stringify({ ...stored, keys })); } catch { /* private mode */ } };
  const tell = (k) => { for (const f of listeners) f(k, s.get(k)); };
  const s = {
    get: (k) => (k in url ? url[k] : stored[k]),
    fromUrl: (k) => k in url,
    set(k, v) { stored[k] = v; save(); tell(k); },
    reset() { Object.assign(stored, DEFAULTS); save(); for (const k of Object.keys(DEFAULTS)) tell(k); },
    on(f) { listeners.push(f); },
    codes: (id) => keys[id].filter(Boolean),
    slot: (id, n) => keys[id][n],
    actionsOf: (code) => byCode.get(code) ?? [],
    isBound: (code) => byCode.has(code),
    /** Binds `code` to slot `n` of action `id` (null clears it); a code takes one action. */
    bind(id, n, code) {
      if (code) for (const codes of Object.values(keys)) for (let i = 0; i < SLOTS; i++) if (codes[i] === code) codes[i] = null;
      keys[id][n] = code;
      index(); save(); tell("keys");
    },
    resetKeys() { Object.assign(keys, defaultKeys()); index(); save(); tell("keys"); },
  };
  return s;
}

// ----- names for the keys -----
let layout = null; // the keyboard's own labels, where the browser tells them (Chrome)
navigator.keyboard?.getLayoutMap?.().then((m) => { layout = m; }).catch(() => {});
const NAMES = {
  Mouse0: "left click", Mouse1: "middle click", Mouse2: "right click", Mouse3: "mouse 4", Mouse4: "mouse 5",
  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Space: "Space", Tab: "Tab", Enter: "Return",
  ShiftLeft: "left Shift", ShiftRight: "right Shift", ControlLeft: "left Ctrl", ControlRight: "right Ctrl",
  AltLeft: "left Alt", AltRight: "right Alt", MetaLeft: "left Cmd", MetaRight: "right Cmd", CapsLock: "Caps Lock",
  Backquote: "`", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\", Semicolon: ";",
  Quote: "'", Comma: ",", Period: ".", Slash: "/", Backspace: "Backspace", Delete: "Delete",
};
/** A binding as the player reads it. */
export function keyName(code) {
  if (!code) return "";
  if (NAMES[code]) return NAMES[code];
  const l = layout?.get(code);
  if (l && l.trim()) return l.length === 1 ? l.toUpperCase() : l;
  let m;
  if ((m = /^Key([A-Z])$/.exec(code))) return m[1];
  if ((m = /^Digit(\d)$/.exec(code))) return m[1];
  if ((m = /^Numpad(.+)$/.exec(code))) return `num ${m[1]}`;
  return code;
}
/** An action's bindings, joined: "W / ↑". */
export const bindingText = (settings, id) => settings.codes(id).map(keyName).join(" / ") || "unbound";

// ----- the menu -----
import { localGames } from "./games.js";
import { LEVELS, MISSIONS, ALL_MISSIONS, SKILLS, hostName } from "./catalog.js";
import { missionsHtml } from "./missionlist.js";
import { tipsDone, resetTips } from "./tutorial.js";
import { HOME } from "../config.js";
import "./titlelogo.js"; // the 3D logo over the title's h1.logo (it stays as the text and the fallback)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** The desktop build (Electron) shows Quit; the browser has its own close button. */
export const isDesktop = () => typeof navigator !== "undefined" && navigator.userAgent.includes("Electron");

/** The levels and missions the game ships with (catalog.js). */
export { LEVELS, MISSIONS };
/** A mission's name, designer and briefing (its "message"), from its file; rejects when it isn't there. */
async function missionInfo(id) {
  const r = await fetch(new URL(`../../levels/${id}.json`, import.meta.url));
  if (!r.ok) throw new Error(`no ${id}`);
  const d = await r.json();
  return { id, name: d.name ?? id, by: d.designer ?? "", brief: d.message ?? "" };
}
/**
 * Who made the game, as the title and Credits say it (the owner's words: keep them as
 * they are). NOTICES.md has the rest.
 */
export const MADE_BY = "Code and levels built with AI agents (Claude) directed by Snabbles Games; the HECTOR models and sounds are Juri Munkki's originals from Avara (MIT).";
/** NOTICES.md as Credits shows it: headings, paragraphs, lists, bold and code; nothing else. */
export function noticesHtml(md) {
  const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>");
  const out = [];
  let para = [], item = null, inList = false;
  const flush = () => {
    if (item !== null) { out.push(`<li>${inline(item)}</li>`); item = null; }
    if (para.length) { out.push(`<p>${inline(para.join(" "))}</p>`); para = []; }
  };
  const endList = () => { flush(); if (inList) { out.push("</ul>"); inList = false; } };
  for (const raw of String(md).split(/\r?\n/)) {
    const line = raw.trimEnd(), h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) { endList(); const n = h[1].length + 1; out.push(`<h${n}>${inline(h[2])}</h${n}>`); continue; }
    if (!line.trim()) { endList(); continue; }
    const li = /^[-*]\s+(.*)$/.exec(line);
    if (li) { if (!inList) { endList(); out.push("<ul>"); inList = true; } else flush(); item = li[1]; continue; }
    if (item !== null && /^\s+/.test(raw)) { item += " " + line.trim(); continue; }
    if (inList) endList();
    para.push(line.trim());
  }
  endList();
  return out.join("");
}
const MODE_NAMES = { deathmatch: "Deathmatch", flag: "Hold the flag", demolition: "Demolition", ctf: "Capture the flag" };
/** A level's mode as players read it, from its file's `game`. A level has one mode, or none (free-for-all). */
export const modeName = (g) => (!g ? "Free-for-all" : g.mode === "deathmatch" && g.teams ? "Team deathmatch" : MODE_NAMES[g.mode] ?? String(g.mode));
/** A level's name, its name in Host's Level choice and its mode, from its file. */
async function levelInfo(id) {
  const d = await (await fetch(new URL(`../../levels/${id}.json`, import.meta.url))).json();
  return { id, name: d.name ?? id, label: hostName(d.name ?? id, d.game), mode: modeName(d.game) };
}

/**
 * Quick Join's queue for now: a match with bots on `level`, found in about a second. A
 * real queue has the same shape, (signal) => a promise of a match ({ level, bots, ... }),
 * rejecting when `signal` aborts (Cancel), and may take up to 20 s; pass it to buildMenu
 * as `matchmaker`.
 */
export const localQueue = (level, ms = 1000) => (signal) => new Promise((resolve, reject) => {
  const t = setTimeout(() => resolve({ level, bots: true, local: true }), ms);
  signal.addEventListener("abort", () => { clearTimeout(t); reject(new DOMException("cancelled", "AbortError")); }, { once: true });
});

// The callsign has a key of its own, so resetting the settings keeps it. Asked for once:
// on the first start screen there's none stored.
const CALLSIGN = "avaraNext.callsign";
const MAX_CALLSIGN = 16;
const cleanCallsign = (s) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, MAX_CALLSIGN);

// A gear (eight teeth round a hole) and a pencil, drawn here.
const GEAR = (() => {
  const p = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * Math.PI;
    for (const [da, r] of [[-0.24, 7.6], [-0.13, 10.6], [0.13, 10.6], [0.24, 7.6], [0.3927, 7.2]]) p.push(`${(12 + r * Math.cos(a + da)).toFixed(2)},${(12 + r * Math.sin(a + da)).toFixed(2)}`);
  }
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M${p.join("L")}Z M15.2,12a3.2,3.2 0 1,0 -6.4,0a3.2,3.2 0 1,0 6.4,0Z"/></svg>`;
})();
// Full screen: four corners pointing out (go full screen) or in (leave it).
const corners = (out) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" d="${out ? "M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5" : "M9 4v5H4 M20 9h-5V4 M15 20v-5h5 M4 15h5v5"}"/></svg>`;
const doc = () => globalThis.document;
/** Whether this page may go full screen: not in a frame that doesn't allow it, nor on an iPhone (no full screen for a page there). */
export const canFullscreen = () => !!(doc()?.fullscreenEnabled || doc()?.webkitFullscreenEnabled);
export const isFullscreen = () => !!(doc()?.fullscreenElement ?? doc()?.webkitFullscreenElement);
/**
 * Into full screen (the whole page: the game and the menu over it), or out of it. In full
 * screen the page asks for Esc (the Keyboard Lock API: Chrome and Edge), so Esc opens the
 * menu and you stay in full screen; holding Esc leaves it (the browser says so). Safari and
 * Firefox keep Esc to leave full screen: the menu key (P) opens the menu there without.
 */
export function toggleFullscreen() {
  const d = doc(), el = d?.documentElement;
  if (!el) return;
  const kb = globalThis.navigator?.keyboard;
  if (isFullscreen()) { try { kb?.unlock?.(); } catch { /* none */ } (d.exitFullscreen ?? d.webkitExitFullscreen)?.call(d)?.catch?.(() => {}); return; }
  const p = (el.requestFullscreen ?? el.webkitRequestFullscreen)?.call(el, { navigationUI: "hide" });
  // Refused (no click behind it, or the frame doesn't allow it): nothing happens.
  Promise.resolve(p).then(() => kb?.lock?.(["Escape"])).catch(() => {});
}
const fsLabel = () => (isFullscreen() ? "Exit full screen" : "Full screen");

const PENCIL = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M4 20l1-5L16 4l4 4L9 19z M13.5 6.5l4 4"/></svg>`;

// The settings that are a choice of a few: what each is called, and a line on what it means.
const SET_CHOICES = {
  controls: [["modern", "Modern", "first-person camera; the keys walk and step sideways where you look"], ["classic", "Classic", "first-person camera; Avara's tank controls: A and D turn the legs"], ["shooter", "Shooter", "third-person camera over your shoulder; the keys walk where it looks"]],
  invertY: [[false, "Off"], [true, "On"]],
  hud: [["visor", "Visor", "upper instruments and 30 m radar"], ["classic", "Classic", "Avara's info panel"]],
  arrow: [["ground", "On the ground", "a chevron ahead of your legs"], ["overhead", "Overhead V", "Avara's, floating ahead of you"]],
  quality: [["high", "High"], ["low", "Low"]],
  fps: [[false, "Off"], [true, "On"]],
  chatter: [[false, "Off"], [true, "On"]],
};
const FMT = { fov: (v) => `${v}°`, master: (v) => `${Math.round(v * 100)}%`, effects: (v) => `${Math.round(v * 100)}%`, music: (v) => `${Math.round(v * 100)}%` };
const FOCUSABLE = "button:not(:disabled), a.btn, input:not(:disabled), select:not(:disabled)";
const mmss = (s) => { if (s === null || s === undefined) return "—"; s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

/**
 * The menu in `root`. state: "title" (the start screen), "paused" (Esc in a match) or
 * "play" (hidden). opts:
 *  - settings, subtitle (the level being shown), startPlaying (no start screen);
 *  - onPlay() (the menu closes into play, from a click when there was one), onPause();
 *  - level (the level loaded now), matchmaker (Quick Join's queue: (signal) => promise of
 *    a match; default localQueue(level)), onMatch(match) (Quick Join and Browse;
 *    default: play), onHost({ level, bots, access }) (default: play), onLeave() (Leave
 *    match; leaveLabel names the button), onQuit() (desktop only; default window.close);
 *  - games (Browse's provider, games.js; default localGames());
 *  - onLevels() (the Levels button: community levels, your own; none without it);
 *  - onMission(id) (Missions' Start: played here, alone; default onHost with no bots);
 *  - hasMusic (the level has music: Settings shows its volume only then).
 */
export function buildMenu(root, { settings, subtitle = "", startPlaying = false, onPlay, onPause, level = LEVELS[0], matchmaker = null, onMatch = null, onHost = null, onMission = null, onLeave = null, leaveLabel = "Leave match", onQuit = null, games = null, invite = null, hostLink = null, onLevels = null, hasMusic = true }) {
  let state = startPlaying ? "play" : "title", page = "main", listening = null, swallowUntil = 0, openedAt = 0;
  let tab = "game", firstAsk = false, finding = null, status = "", padUsed = false;
  let callsign = "", copied = false;
  try { callsign = cleanCallsign(globalThis.localStorage?.getItem(CALLSIGN)); } catch { /* private mode */ }
  const suggestion = `Pilot ${10 + Math.floor(Math.random() * 90)}`;
  const host = { level: LEVELS.includes(level) ? level : LEVELS[0], bots: true, skill: 1, access: "public" };
  let credits = null, creditsFrom = "main", creditsAsked = false; // NOTICES.md, rendered
  const extras = { terms: false, rules: false }; // the site's terms and rules pages, when they're there
  const info = new Map(); // level id -> { name, mode }, read when Host first opens
  let infoAsked = false;
  const missions = new Map(); // mission id -> { name, brief }, read when Missions first opens
  let missionsAsked = false, missionsLoaded = false, mission = null; // the one whose briefing is up
  const desktop = isDesktop();
  games ??= localGames();
  let rows = [], stopRows = null, joining = null, gone = "", heard = false;
  const noGames = () => `<p class="note">${heard ? "No games on right now. Quick Join starts one that others can join." : "Looking for games…"}</p>`;

  const box = document.createElement("div");
  box.className = "screen";
  root.appendChild(box);

  // ----- pieces -----
  const btn = (go, label, { primary = false, def = false, disabled = false, cls = "" } = {}) =>
    `<button class="btn${primary ? " primary" : ""}${cls ? ` ${cls}` : ""}" data-go="${go}"${def ? " data-default" : ""}${disabled ? " disabled" : ""}><span>${label}</span></button>`;
  const hostChoices = (key) => key === "level" ? LEVELS.map((id) => [id, info.get(id)?.label ?? id])
    : key === "bots" ? [[true, "Fill seats"], [false, "None"]] : key === "skill" ? SKILLS : [["public", "Shown"], ["private", "Hidden"]];
  const choicesOf = (scope, key) => (scope === "set" ? SET_CHOICES[key] : hostChoices(key));
  const valueOf = (scope, key) => (scope === "set" ? settings.get(key) : host[key]);
  const choice = (scope, key, label, disabled = false) => {
    const opts = choicesOf(scope, key), i = Math.max(0, opts.findIndex(([v]) => v === valueOf(scope, key)));
    return `<button class="ctl choice" data-scope="${scope}" data-key="${key}" aria-label="${esc(label)}"${disabled ? " disabled" : ""}><i>‹</i><span>${esc(opts[i][1])}</span><i>›</i></button>`;
  };
  const desc = (key) => `<span class="desc" data-desc="${key}">${esc(SET_CHOICES[key]?.find(([v]) => v === settings.get(key))?.[2] ?? "")}</span>`;
  const urlTag = (k) => (settings.fromUrl(k) ? `<span class="url" title="set by the page's address">url</span>` : "");
  const off = (k) => settings.fromUrl(k);
  const slider = (k, min, max, step, label) => `<input type="range" aria-label="${label}" min="${min}" max="${max}" step="${step}" data-set="${k}" value="${settings.get(k)}"${off(k) ? " disabled" : ""}>`;
  const row = (label, control, extra = "") => `<div class="row"><span class="k">${label}</span><span class="v">${control}${extra}</span></div>`;
  const hints = () => (padUsed
    ? `<span><kbd>A</kbd> select</span><span><kbd>B</kbd> back</span>${page === "settings" ? `<span><kbd>LB</kbd><kbd>RB</kbd> tabs</span>` : ""}`
    : `<span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> select</span>${state === "title" && page === "main" ? "" : `<span><kbd>Esc</kbd> back</span>`}`);

  // One line a game: the level, the mode, the seats, the time left; the row joins it.
  // A bot match (games.js: played on this computer, nobody else in it) says so.
  const gameHtml = (r) => `<button class="btn gamebtn${r.bots ? " botgame" : ""}" data-go="join-game" data-id="${esc(r.id)}" aria-label="Join ${esc(r.name)}, ${esc(r.mode)}${r.bots ? ", bots only" : ""}">
      <span class="gname">${esc(r.name)}${r.bots ? `<em class="gtag">bots</em>` : ""}</span><span class="gmode">${esc(r.mode)}</span>
      <span class="gseats" data-f="seats">${r.seats.filled}/${r.seats.total}</span><span class="gclock" data-f="clock">${mmss(r.left)}</span>
    </button>`;

  // ----- pages -----
  function titlePage() {
    let col;
    if (page === "callsign") {
      col = `<section class="panel ask">
        <label class="lbl" for="callsign-in">${firstAsk ? "Pick a callsign" : "Callsign"}</label>
        <input id="callsign-in" class="field" type="text" maxlength="${MAX_CALLSIGN}" value="${esc(callsign)}" placeholder="${esc(suggestion)}" spellcheck="false" autocomplete="off" data-default>
        <nav class="pair">${btn("callsign-ok", "Done", { primary: true })}${firstAsk ? "" : btn("main", "Cancel")}</nav>
      </section>`;
    } else if (page === "finding" || page === "status" || page === "joining") {
      col = `<section class="panel wait" role="status">
        <p class="big">${esc(page === "finding" ? "Finding a match…" : status)}</p>
        <div class="bar"><i></i></div>
        <p class="note"><span class="clock">${page === "finding" ? "0:00" : ""}</span></p>
        ${page === "finding" ? `<nav class="pair">${btn("cancel", "Cancel", { def: true })}</nav>` : page === "joining" ? `<nav class="pair">${btn("back", "Cancel", { def: true })}</nav>` : ""}
      </section>`;
    } else if (page === "host") {
      const i = info.get(host.level);
      col = `<section class="panel host">
        <h2>Host</h2>
        ${row("Level", choice("host", "level", "level"))}
        ${row("Mode", `<span class="fixed" data-mode>${esc(i?.mode ?? "…")}</span>`)}
        ${row("Bots", choice("host", "bots", "bots: fill the empty seats"))}
        ${row("Bot skill", choice("host", "skill", "how well the bots play", !host.bots))}
        ${row("In Browse", choice("host", "access", "shown in Browse, or only for those with the link"))}
        <p class="note">Your link: ${esc(hostLink ? hostLink(callsign || suggestion) : "")}</p>
        <nav class="pair">${btn("host-start", "Start", { primary: true, def: true })}${btn("main", "Back")}</nav>
      </section>`;
    } else if (page === "missions") {
      col = `<section class="panel browse missions">
        <h2>Missions</h2>
        ${missionsLoaded ? "" : `<p class="note">Loading…</p>`}
        <nav class="main">${missionsHtml(missions)}</nav>
        <p class="note">On your own against the level's guns and machines.</p>
        <nav class="pair">${btn("main", "Back")}</nav>
      </section>`;
    } else if (page === "brief") {
      const m = missions.get(mission);
      col = `<section class="panel host">
        <h2>${esc(m?.name ?? mission)}</h2>
        <p class="note">${esc(m?.brief ?? "").replace(/\n/g, "<br>")}</p>
        <nav class="pair">${btn("mission-start", "Start", { primary: true, def: true })}${btn("missions", "Back")}</nav>
      </section>`;
    } else if (page === "browse") {
      col = `<section class="panel browse">
        <h2>Browse</h2>
        <div class="ghead" aria-hidden="true"><span>Level</span><span>Mode</span><span>Players</span><span>Time left</span></div>
        <div class="games">${rows.length ? rows.map((r, i) => gameHtml(r).replace("<button ", i ? "<button " : "<button data-default ")).join("") : noGames()}</div>
        <p class="note botnote"${rows.some((r) => r.bots) ? "" : " hidden"}>Games marked <em class="gtag">bots</em> are bot matches on this computer: nobody else is in them.</p>
        ${gone ? `<p class="note">${esc(gone)}</p>` : ""}
        <nav class="pair">${btn("main", "Back")}</nav>
      </section>`;
    } else {
      col = `<nav class="main">
        ${btn("quick-join", "Quick Join", { primary: true, def: true })}
        ${btn("missions", "Missions")}
        ${btn("host", "Host")}
        ${btn("browse", "Browse")}
        ${onLevels ? btn("levels", "Levels") : ""}
        ${desktop ? `<button class="quit" data-go="quit">Quit</button>` : HOME ? `<button class="quit" data-go="home">${esc(HOME.label)}</button>` : ""}
      </nav>`;
    }
    return `<div class="col"><h1 class="logo">${esc(GAME_TITLE)}</h1>${col}</div>
      ${page === "main" ? `<footer class="madeby"><p>${esc(MADE_BY)}</p><button class="quit" data-go="credits">Credits</button></footer>` : ""}
      <div class="top">
        <button class="ctl callsign" data-go="callsign" aria-label="Callsign: ${esc(callsign || suggestion)}. Change it"${page === "main" ? "" : " disabled"}><span class="lbl">Callsign</span><b>${esc(callsign || suggestion)}</b>${PENCIL}</button>
        ${canFullscreen() ? `<button class="ctl gear fs" data-go="fullscreen" aria-label="${fsLabel()}" title="${fsLabel()}">${corners(!isFullscreen())}</button>` : ""}
        <button class="ctl gear" data-go="settings" aria-label="Settings" title="Settings"${page === "main" ? "" : " disabled"}>${GEAR}</button>
      </div>`;
  }

  function pausePage() {
    return `<div class="center"><section class="panel pause">
      <h2>${invite ? "Menu" : "Paused"}</h2><p class="sub">${esc(subtitle)}</p>
      ${invite ? `<p class="note">The match goes on while this is open. Send this link to bring people in:</p><p class="note invite"><input class="field" style="width:100%;box-sizing:border-box" type="text" readonly value="${esc(invite)}"></p>` : ""}
      <nav class="main">${btn("resume", "Resume", { primary: true, def: true })}${invite ? btn("copy-invite", copied ? "Copied" : "Copy invite link") : ""}${btn("settings", "Settings")}${canFullscreen() ? btn("fullscreen", fsLabel()) : ""}${btn("leave", leaveLabel)}${desktop ? btn("quit", "Quit to desktop") : ""}</nav>
    </section></div>`;
  }

  function settingsPage() {
    let body;
    if (tab === "keys") {
      const rows = ACTIONS.map((a) => `<div class="krow"><span class="k">${esc(a.label)}</span>${[0, 1].map((n) => {
        const c = settings.slot(a.id, n), on = listening && listening.id === a.id && listening.n === n;
        return `<button class="ctl key${on ? " listen" : ""}${c ? "" : " empty"}" data-bind="${a.id}" data-n="${n}">${on ? "press a key" : c ? esc(keyName(c)) : "·"}</button>`;
      }).join("")}</div>`).join("");
      const scheme = settings.get("controls");
      body = `<p class="note">${listening ? "Press a key or mouse button · Esc cancels · Backspace clears" : "Choose a key to change it."} ${scheme === "classic"
        ? "Classic controls: W/S walk the legs forward and back, A/D turn them, Z/X step sideways, the mouse turns the head (120° either way)."
        : scheme === "shooter"
          ? "Shooter controls: the camera is over your shoulder; W/A/S/D walk toward, left of, away from and right of where it looks, stepping sideways at once while the legs turn that way; you aim at what is under the crosshair."
          : "Modern controls: W/S walk toward and away from where you look, A/D step left and right of it; the legs face where you look."}</p>
        <div class="keys">${rows}</div>
        <p class="note">Cameras: your own view is set by Controls and camera (Settings, Game) · Tab: the scout camera, watching yourself from your scout · T: fly the scout · F: look straight ahead. The label at the top of the view says which camera you're in.</p>
        <p class="note">Mouse: look · Esc: menu · flying the scout: walk keys fly it, turn keys slide it, jump climbs · hold the scout key + W/S/A/D, F or C: lead / follow / left / right, stay, come home.</p>`;
    } else {
      body = `<h3>Controls</h3>
        ${row("Controls and camera", choice("set", "controls", "controls", off("controls")), desc("controls") + urlTag("controls"))}
        ${row("Mouse sensitivity", slider("sens", 0.1, 5, 0.05, "mouse sensitivity"), `<input class="field num" type="number" aria-label="mouse sensitivity" min="0.05" max="20" step="0.05" data-set="sens" value="${settings.get("sens")}"${off("sens") ? " disabled" : ""}>${urlTag("sens")}`)}
        ${row("Invert mouse Y", choice("set", "invertY", "invert mouse Y", off("invertY")), urlTag("invertY"))}
        <h3>View</h3>
        ${row("HUD", choice("set", "hud", "HUD", off("hud")), desc("hud") + urlTag("hud"))}
        ${row("Legs arrow", choice("set", "arrow", "legs arrow", off("arrow")), desc("arrow") + urlTag("arrow"))}
        ${row("Field of view", slider("fov", 40, 100, 1, "field of view"), `<output data-for="fov">${FMT.fov(settings.get("fov"))}</output>${urlTag("fov")}`)}
        ${row("Graphics", choice("set", "quality", "graphics", off("quality")), off("quality") ? urlTag("quality") : `<span class="desc">reloads</span>`)}
        ${row("Show fps", choice("set", "fps", "show fps", off("fps")), urlTag("fps"))}
        ${row("First-run tips", tipsDone() ? btn("reset-tips", "Show again", { cls: "small" }) : `<span class="desc">shown in your next match</span>`)}
        <h3>Sound</h3>
        ${row("Master volume", slider("master", 0, 1, 0.05, "master volume"), `<output data-for="master">${FMT.master(settings.get("master"))}</output>${urlTag("master")}`)}
        ${row("Effects volume", slider("effects", 0, 1, 0.05, "effects volume"), `<output data-for="effects">${FMT.effects(settings.get("effects"))}</output>${urlTag("effects")}`)}
        ${hasMusic ? row("Music volume", slider("music", 0, 1, 0.05, "music volume"), `<output data-for="music">${FMT.music(settings.get("music"))}</output>${urlTag("music")}`) : ""}
        ${row("Bot chatter", choice("set", "chatter", "bot chatter", off("chatter")), urlTag("chatter"))}`;
    }
    return `<div class="center"><section class="panel settings">
      <header><h2>Settings</h2><div class="tabs" role="tablist">
        <button class="tab" role="tab" data-tab="game" aria-selected="${tab === "game"}"${tab === "game" ? " data-default" : ""}>Game</button>
        <button class="tab" role="tab" data-tab="keys" aria-selected="${tab === "keys"}"${tab === "keys" ? " data-default" : ""}>Keys</button>
      </div></header>
      <div class="body">${body}</div>
      <footer>${btn(tab === "keys" ? "reset-keys" : "reset-settings", tab === "keys" ? "Reset keys" : "Reset to defaults", { cls: "small" })}<span class="grow"></span>${btn("credits", "Credits", { cls: "small" })}${btn("back", "Back", { cls: "small" })}</footer>
    </section></div>`;
  }

  // Credits: who made it, then NOTICES.md (every part that came from others, and the licenses).
  function creditsPage() {
    const site = (f) => new URL(`../${f}.html`, import.meta.url).href;
    return `<div class="center"><section class="panel settings credits">
      <header><h2>Credits</h2></header>
      <div class="body">
        <p class="lead"><b>${esc(GAME_TITLE)}</b> is made by Snabbles Games, LLC.</p>
        <p class="lead">${esc(MADE_BY)}</p>
        <p>Avara was created by Juri Munkki and published by Ambrosia Software in 1996. He later released its source, models and sounds under the MIT License, with Ambrosia's permission; the notices below say what Avara Next takes from it.</p>
        <div class="notices">${credits ?? `<p class="note">Loading the notices…</p>`}</div>
      </div>
      <footer>${extras.terms ? `<a class="btn small" href="${esc(site("terms"))}" target="_blank" rel="noopener"><span>Terms</span></a>` : ""}${extras.rules ? `<a class="btn small" href="${esc(site("rules"))}" target="_blank" rel="noopener"><span>Rules</span></a>` : ""}<span class="grow"></span>${btn("back", "Back", { cls: "small", def: true })}</footer>
    </section></div>`;
  }
  function askCredits() {
    if (creditsAsked) return;
    creditsAsked = true;
    const redraw = () => { if (page === "credits") { const b = box.querySelector(".credits .body"), y = b?.scrollTop ?? 0; render(focusKey()); const nb = box.querySelector(".credits .body"); if (nb) nb.scrollTop = y; } };
    fetch(new URL("../../NOTICES.md", import.meta.url)).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      // Its heading and first lines are the ones above: shown once.
      .then((md) => { credits = `<h3>Notices</h3>${noticesHtml(md.replace(/^# Notices\s*\n+Avara Next is made by[\s\S]*?\n\n/, ""))}`; }, () => { credits = `<p class="note">The notices (NOTICES.md) didn't load. They ship with the game.</p>`; })
      .then(redraw);
    for (const k of ["terms", "rules"]) fetch(new URL(`../${k}.html`, import.meta.url), { method: "HEAD" }).then((r) => { if (r.ok) { extras[k] = true; redraw(); } }, () => {});
  }

  /** Draws the menu; focus goes to `focus` (a selector), else the page's default. */
  function render(focus) {
    root.style.display = state === "play" ? "none" : "block";
    root.className = state === "play" ? "" : `${state} page-${page}`;
    document.body.classList.toggle("menu-open", state !== "play"); // index.html hides the centre line under it
    if (state === "play") return;
    const inner = page === "settings" ? settingsPage() : page === "credits" ? creditsPage() : state === "paused" ? pausePage() : titlePage();
    const foot = `<div class="hints">${hints()}</div>${state === "title" && subtitle ? `<div class="scene">${esc(subtitle)}</div>` : ""}`;
    box.innerHTML = inner + foot;
    const el = (focus && box.querySelector(focus)) || box.querySelector("[data-default]") || box.querySelector(FOCUSABLE);
    el?.focus({ preventScroll: true });
    if (el) mark(el);
    el?.scrollIntoView?.({ block: "nearest" });
  }
  // The highlight follows the focus, and stays while the window itself is in the background.
  const mark = (el) => { for (const o of box.querySelectorAll(".cur")) if (o !== el) o.classList.remove("cur"); el.classList.add("cur"); };
  box.addEventListener("focusin", (e) => mark(e.target));
  box.addEventListener("focusout", (e) => { if (!e.relatedTarget && document.hasFocus()) e.target.classList.remove("cur"); });
  const refreshHints = () => { const h = box.querySelector(".hints"); if (h) h.innerHTML = hints(); };

  // ----- doing things -----
  function go(to, el) {
    switch (to) {
      case "join-game": {
        const r = rows.find((x) => x.id === el.dataset.id);
        if (r) joinGame(r);
        return;
      }
      case "resume": menu.play(); return;
      case "fullscreen": toggleFullscreen(); return;
      case "copy-invite":
        navigator.clipboard?.writeText(invite).then(() => { copied = true; render('[data-go="copy-invite"]'); setTimeout(() => { copied = false; if (state === "paused") render('[data-go="copy-invite"]'); }, 2000); }, () => box.querySelector(".invite input")?.select());
        return;
      case "quick-join": findMatch(); return;
      case "browse": gone = ""; page = "browse"; render(); watchRows(); return;
      case "levels": onLevels?.(); return;
      case "missions":
        page = "missions"; render(mission ? `[data-id="${mission}"]` : null);
        if (!missionsAsked) {
          missionsAsked = true;
          Promise.all(ALL_MISSIONS.map((id) => missionInfo(id).then((x) => missions.set(id, x), () => {}))).then(() => {
            missionsLoaded = true;
            if (page !== "missions") return;
            const f = document.activeElement?.dataset?.id;
            render(f ? `[data-id="${f}"]` : null);
          });
        }
        return;
      case "mission": mission = el.dataset.id; page = "brief"; render(); return;
      case "mission-start": {
        const id = mission;
        status = `Starting ${missions.get(id)?.name ?? id}…`;
        page = "status"; render();
        if (onMission) onMission(id); else if (onHost) onHost({ level: id, bots: false, access: "public" }); else menu.play();
        return;
      }
      case "cancel": cancelFinding(); return;
      case "host":
        page = "host"; render();
        if (!infoAsked) {
          infoAsked = true;
          Promise.all(LEVELS.map((id) => levelInfo(id).then((x) => info.set(id, x), () => {}))).then(() => {
            if (page !== "host") return;
            const f = document.activeElement?.dataset?.key;
            render(f ? `[data-key="${f}"]` : null);
          });
        }
        return;
      case "host-start": {
        const cfg = { ...host };
        status = `Starting ${info.get(cfg.level)?.label ?? cfg.level}…`;
        page = "status"; render();
        if (onHost) onHost(cfg); else menu.play();
        return;
      }
      case "callsign": firstAsk = false; page = "callsign"; render(); return;
      case "callsign-ok": {
        const v = cleanCallsign(box.querySelector("#callsign-in")?.value) || callsign || suggestion;
        callsign = v;
        try { globalThis.localStorage?.setItem(CALLSIGN, v); } catch { /* private mode */ }
        firstAsk = false; page = "main"; render('[data-go="quick-join"]');
        return;
      }
      case "leave": onLeave?.(); return;
      case "quit": (onQuit ?? (() => window.close()))(); return;
      case "home": if (HOME) location.href = HOME.url; return; // the host's page around the game (config.js)
      case "settings": page = "settings"; tab = "game"; render(); return;
      case "credits": creditsFrom = page; page = "credits"; askCredits(); render(); return;
      case "back": back(); return;
      case "reset-keys": listening = null; settings.resetKeys(); render('[data-go="reset-keys"]'); return;
      case "reset-settings": settings.reset(); render('[data-go="reset-settings"]'); return;
      case "reset-tips": resetTips(); render('[data-go="reset-settings"]'); return;
      case "main": { const was = page; stopWatching(); page = "main"; render(["host", "callsign", "browse", "missions"].includes(was) ? `[data-go="${was}"]` : null); return; }
    }
  }
  /** Back out of a page: the one it came from. */
  function back() {
    if (page === "settings") { listening = null; page = "main"; render('[data-go="settings"]'); return true; }
    if (page === "credits") { page = creditsFrom; render('[data-go="credits"]'); return true; }
    if (page === "finding") { cancelFinding(); return true; }
    if (page === "joining") { joining = null; page = "browse"; render(); watchRows(); return true; }
    if (page === "callsign" && firstAsk) { go("callsign-ok"); return true; }
    if (page === "brief") { go("missions"); return true; }
    if (["host", "callsign", "browse", "missions"].includes(page)) { go("main"); return true; }
    return false;
  }

  // ----- Browse -----
  function watchRows() {
    if (!stopRows) stopRows = games((r) => { const was = heard; heard = true; rows = r; if (page === "browse") { if (!was && !r.length) render(); else updateRows(); } });
  }
  function stopWatching() { stopRows?.(); stopRows = null; }
  /** The focused control, as a selector that finds it again after a redraw. */
  function focusKey() {
    const a = document.activeElement;
    if (!a || !box.contains(a) || !a.dataset.go) return null;
    const { go: g, id } = a.dataset;
    return `[data-go="${g}"]${id ? `[data-id="${CSS.escape(id)}"]` : ""}`;
  }
  /** New rows: the numbers change in place; a game that came or went redraws the list. */
  function updateRows() {
    const list = box.querySelector(".games");
    if (!list) return;
    const note = box.querySelector(".botnote");
    if (note) note.hidden = !rows.some((r) => r.bots);
    const btns = [...list.querySelectorAll(".gamebtn")];
    if (btns.map((e) => e.dataset.id).join("|") !== rows.map((r) => r.id).join("|")) {
      const f = focusKey(), idx = btns.indexOf(document.activeElement);
      list.innerHTML = rows.length ? rows.map(gameHtml).join("") : noGames();
      // The focus stays on its game, or the one in its place; the first games to come in take it.
      const el = (f && list.querySelector(f)) || ((idx >= 0 || !btns.length) && list.querySelectorAll(".gamebtn")[Math.max(0, Math.min(idx, rows.length - 1))]);
      if (el) { el.focus({ preventScroll: true }); mark(el); }
      return;
    }
    rows.forEach((r, i) => {
      const set = (k, v) => { const e = btns[i].querySelector(`[data-f="${k}"]`); if (e.textContent !== v) e.textContent = v; };
      set("seats", `${r.seats.filled}/${r.seats.total}`);
      set("clock", mmss(r.left));
    });
  }
  /** Into a Browse row's match, under way. */
  function joinGame(r) {
    const token = {};
    joining = token;
    stopWatching();
    status = `Joining ${r.name}…`; page = "joining"; render();
    games.join(r).then((m) => {
      if (joining !== token) return;
      joining = null; status = "Joining…"; page = "status"; render();
      if (onMatch) onMatch(m); else menu.play();
    }, () => {
      if (joining !== token) return;
      joining = null; gone = "That game just finished.";
      page = "browse"; render(); watchRows();
    });
  }

  function findMatch() {
    const ctrl = new AbortController(), t0 = performance.now();
    finding = { ctrl, timer: setInterval(() => {
      const s = Math.floor((performance.now() - t0) / 1000), c = box.querySelector(".clock");
      if (c) c.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    }, 250) };
    page = "finding"; render();
    (matchmaker ?? localQueue(LEVELS.includes(level) ? level : LEVELS[0]))(ctrl.signal).then((m) => {
      if (finding?.ctrl !== ctrl) return;
      stopFinding();
      status = "Match found"; page = "status"; render();
      if (onMatch) onMatch(m); else menu.play();
    }, () => {
      if (finding?.ctrl !== ctrl) return;
      stopFinding(); page = "main"; render('[data-go="quick-join"]');
    });
  }
  const stopFinding = () => { if (finding) clearInterval(finding.timer); finding = null; };
  function cancelFinding() { const f = finding; stopFinding(); f?.ctrl.abort(); page = "main"; render('[data-go="quick-join"]'); }

  /** Steps a choice to the next (d = 1) or previous (-1) of its values. */
  function step(el, d) {
    const { scope, key } = el.dataset, opts = choicesOf(scope, key);
    const i = Math.max(0, opts.findIndex(([v]) => v === valueOf(scope, key)));
    const [v, label] = opts[(i + d + opts.length) % opts.length];
    if (scope === "set") settings.set(key, v); else host[key] = v;
    el.querySelector("span").textContent = label;
    const dd = box.querySelector(`[data-desc="${key}"]`);
    if (dd) dd.textContent = SET_CHOICES[key]?.find(([x]) => x === v)?.[2] ?? "";
    if (scope === "host" && key === "level") { const m = box.querySelector("[data-mode]"); if (m) m.textContent = info.get(v)?.mode ?? "…"; }
    if (scope === "host" && key === "bots") { const sk = box.querySelector('[data-key="skill"]'); if (sk) sk.disabled = !v; }
    if (key === "controls" && tab === "keys") render(`[data-key="controls"]`);
  }

  /** Moves the focus to the nearest control that way: "up", "down", "left" or "right". */
  function moveFocus(dir) {
    const all = [...box.querySelectorAll(FOCUSABLE)].filter((e) => e.getClientRects().length);
    const cur = all.includes(document.activeElement) ? document.activeElement : box.querySelector(".cur");
    if (!all.includes(cur)) { const d = box.querySelector("[data-default]") ?? all[0]; d?.focus({ preventScroll: true }); if (d) mark(d); return; }
    const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const gap = (a0, a1, b0, b1) => Math.max(0, a0 - b1, b0 - a1);
    let best = null, bestScore = Infinity;
    for (const e of all) {
      if (e === cur) continue;
      const o = e.getBoundingClientRect(), ox = o.left + o.width / 2, oy = o.top + o.height / 2;
      let main, side;
      if (dir === "down") { if (oy <= cy + 2) continue; main = Math.max(0, o.top - r.bottom); side = gap(o.left, o.right, r.left, r.right); }
      else if (dir === "up") { if (oy >= cy - 2) continue; main = Math.max(0, r.top - o.bottom); side = gap(o.left, o.right, r.left, r.right); }
      else if (dir === "right") { if (ox <= cx + 2) continue; main = Math.max(0, o.left - r.right); side = gap(o.top, o.bottom, r.top, r.bottom); }
      else { if (ox >= cx - 2) continue; main = Math.max(0, r.left - o.right); side = gap(o.top, o.bottom, r.top, r.bottom); }
      const score = main + 3 * side + 0.01 * (dir === "up" || dir === "down" ? Math.abs(ox - cx) : Math.abs(oy - cy));
      if (score < bestScore) { bestScore = score; best = e; }
    }
    if (best) { best.focus({ preventScroll: true }); mark(best); best.scrollIntoView({ block: "nearest" }); }
  }
  /** An arrow (key, d-pad or stick) on the focused control. */
  function arrow(dir, fromPad = false) {
    const t = document.activeElement, side = dir === "left" || dir === "right";
    if (t?.classList?.contains("choice") && side) { step(t, dir === "left" ? -1 : 1); return true; }
    if (t?.type === "range" && side) {
      if (!fromPad) return false; // the slider's own keys
      dir === "left" ? t.stepDown() : t.stepUp();
      t.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }
    if (t?.matches?.("input.field") && side) return false; // the caret
    moveFocus(dir);
    return true;
  }

  box.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled || performance.now() < swallowUntil) return;
    if (b.classList.contains("choice")) { step(b, e.target.closest("i") === b.querySelector("i") ? -1 : 1); return; }
    if (b.dataset.tab) { if (tab !== b.dataset.tab) { listening = null; tab = b.dataset.tab; render(`[data-tab="${tab}"]`); } return; }
    if (b.dataset.bind) { listening = { id: b.dataset.bind, n: Number(b.dataset.n) }; render(`[data-bind="${b.dataset.bind}"][data-n="${b.dataset.n}"]`); return; }
    if (b.dataset.go) go(b.dataset.go, b);
  });
  // The pointer moves the focus too, so there's one highlight, wherever it came from.
  box.addEventListener("pointermove", (e) => {
    const t = e.target.closest?.(FOCUSABLE);
    if (!t || t === document.activeElement || document.activeElement?.matches?.("input.field")) return;
    t.focus({ preventScroll: true });
  });
  const input = (e) => {
    const k = e.target.dataset.set;
    if (!k) return;
    const t = e.target, v = Number(t.value);
    if (!Number.isFinite(v) || (k === "sens" && !(v > 0))) return;
    settings.set(k, v);
    // Keep the pair (slider and number) and the readouts in step.
    for (const o of box.querySelectorAll(`[data-set="${k}"]`)) if (o !== t) o.value = v;
    const out = box.querySelector(`output[data-for="${k}"]`);
    if (out) out.textContent = FMT[k](v);
  };
  box.addEventListener("input", input);
  box.addEventListener("change", input);

  // Arrows move the focus (Tab and Shift+Tab do too, as ever); Enter and Space press.
  addEventListener("keydown", (e) => {
    if (state === "play" || listening || e.defaultPrevented) return;
    if (padUsed) { padUsed = false; refreshHints(); }
    if (e.key === "Enter" && e.target?.id === "callsign-in") { e.preventDefault(); go("callsign-ok"); return; }
    const dir = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }[e.key];
    if (dir && arrow(dir)) e.preventDefault();
  });

  // Listening for a binding: the next key or mouse button, before the game sees it.
  const bindTo = (code) => { const l = listening; settings.bind(l.id, l.n, code); listening = null; render(`[data-bind="${l.id}"][data-n="${l.n}"]`); };
  addEventListener("keydown", (e) => {
    if (!listening) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.code === "Escape") { const l = listening; listening = null; render(`[data-bind="${l.id}"][data-n="${l.n}"]`); return; }
    if (e.code === "Backspace" || e.code === "Delete") { bindTo(null); return; }
    bindTo(e.code);
  }, true);
  // The button that was bound mustn't also click whatever is under the pointer (the page
  // is redrawn under it, so there may be no click at all): swallow until just after it's up.
  addEventListener("mousedown", (e) => {
    if (!listening) return;
    e.preventDefault(); e.stopImmediatePropagation();
    swallowUntil = Infinity;
    bindTo(`Mouse${e.button}`);
  }, true);
  addEventListener("mouseup", (e) => { if (swallowUntil === Infinity) { swallowUntil = performance.now() + 150; e.stopImmediatePropagation(); } }, true);
  const swallow = (e) => { if (performance.now() < swallowUntil) { e.stopImmediatePropagation(); e.preventDefault(); } };
  addEventListener("click", swallow, true);
  addEventListener("auxclick", swallow, true);
  root.addEventListener("contextmenu", (e) => e.preventDefault());
  // In or out of full screen (the button, the browser's Esc or F11): the buttons say which.
  const fsChanged = () => {
    for (const b of box.querySelectorAll('[data-go="fullscreen"]')) {
      b.setAttribute("aria-label", fsLabel());
      if (b.classList.contains("ctl")) { b.title = fsLabel(); b.innerHTML = corners(!isFullscreen()); } else b.querySelector("span").textContent = fsLabel();
    }
  };
  doc()?.addEventListener("fullscreenchange", fsChanged);
  doc()?.addEventListener("webkitfullscreenchange", fsChanged);

  // A gamepad (standard mapping): d-pad or left stick move, A presses, B backs out, LB/RB
  // switch the settings tabs, Start opens and closes the menu in a match. Polled only once
  // the browser has seen one.
  let padPrev = [], held = { dir: null, next: 0 }, polling = false;
  function pollPad(now) {
    requestAnimationFrame(pollPad);
    const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g && g.connected);
    if (!p) return;
    const down = (i) => !!p.buttons[i]?.pressed, pressed = (i) => down(i) && !padPrev[i];
    const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0;
    const dir = down(12) || ay < -0.5 ? "up" : down(13) || ay > 0.5 ? "down" : down(14) || ax < -0.5 ? "left" : down(15) || ax > 0.5 ? "right" : null;
    const prevHeld = held.dir;
    if (dir !== held.dir) held = { dir, next: now + 380 };
    if (state === "play") { if (pressed(9)) menu.pause(); }
    else if (!listening) {
      if ((dir && dir !== prevHeld) || p.buttons.some((b, i) => b.pressed && !padPrev[i])) { if (!padUsed) { padUsed = true; refreshHints(); } }
      if (dir && dir !== prevHeld) arrow(dir, true);
      else if (dir && now >= held.next) { held.next = now + 110; arrow(dir, true); }
      const t = document.activeElement;
      if (pressed(0) && box.contains(t)) { if (t.id === "callsign-in") go("callsign-ok"); else if (t.tagName === "BUTTON" || t.tagName === "A") t.click(); }
      if (pressed(1)) menu.escape();
      if (pressed(9) && state === "paused") menu.play();
      if (page === "settings" && (pressed(4) || pressed(5))) { tab = tab === "game" ? "keys" : "game"; render(`[data-tab="${tab}"]`); }
    }
    padPrev = p.buttons.map((b) => b.pressed);
  }
  addEventListener("gamepadconnected", () => { if (!polling) { polling = true; requestAnimationFrame(pollPad); } });

  const menu = {
    get state() { return state; },
    get open() { return state !== "play"; },
    get listening() { return !!listening; },
    get page() { return page; },
    /** The player's callsign (asked for on the first start screen). */
    get callsign() { return callsign || suggestion; },
    /** Into play: from the start screen, or Resume. */
    play() {
      if (state === "play") return;
      stopFinding(); stopWatching();
      state = "play"; page = "main"; listening = null;
      render();
      onPlay?.();
    },
    /** Opens the menu over play (Esc, or the mouse let go). */
    pause() {
      if (state !== "play") return;
      state = "paused"; page = "main"; openedAt = performance.now();
      render();
      onPause?.();
    },
    /** Esc: back out of a page, else close the menu over play, else open it. */
    escape() {
      if (listening) return;
      if (state === "play") { menu.pause(); return; }
      if (back()) return;
      // The Esc that let the mouse go opened the menu; don't let it close it again.
      if (state === "paused" && page === "main" && performance.now() - openedAt > 300) menu.play();
    },
    /** Shows a page: "main", "settings" (or "controls", the Keys tab), "host", "callsign", "browse", "missions", "credits". */
    show(p) {
      if (["browse", "missions", "credits"].includes(p)) { go(p); return; }
      if (p === "controls") { tab = "keys"; p = "settings"; } else if (p === "settings") tab = "game";
      page = p; render();
    },
    render,
    games,
  };
  if (state === "title" && !callsign) { firstAsk = true; page = "callsign"; }
  render();
  // Browse's list, ready before it's asked for.
  if (state === "title") setTimeout(() => games.warm?.(), 1500);
  return menu;
}
