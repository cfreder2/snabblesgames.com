// The Red Kiln look test, on the real simulation: you drive a HECTOR in first person with
// Avara's controls, bots play the round, everyone else walks on Avara's legs, and the HUD
// is Avara's (hud.js). The renderer only reads the simulation; it runs at 60 ticks a
// second, a tick ahead of the clock, and the picture is drawn between the last two ticks
// at the present moment.
//
// ?bots=N (default 6) &skill=0-3 (default 1) &team=1|2 &hull=light|medium|heavy (default
// light, as Avara's) &seed=N &sens=X (mouse sensitivity multiplier) &fov=DEG (vertical,
// default 50, as Avara's)
// ?q=low|high (default high), ?still=SECONDS plays that much of the round with no one at
// the controls, then freezes (for screenshots); ?cam=x,y,z,yawDeg,pitchDeg places a free
// camera; ?chase watches your own HECTOR from behind (the scout view, Tab, does it in play).
// ?photo hides every overlay (HUD, visor, feed, hints) for stills, with ?still and ?cam.
// ?debug (or ?fps) shows the frame-time readout (?bench and ?gpu show it too).
// For measuring: ?off=ao,bloom,glass,refl,shadows,steam,rain,embers,cones,traa,bridge,grade
// turns features off; ?gpu=1 adds the GPU's own time for the frame to the readout
// (WebGPU timestamp queries); ?gl=1 forces the WebGL2 fallback; ?px=N sets the pixel
// ratio; ?exp=N the exposure; ?bench=N times N frames back to back.
// The page opens on the start screen (menu.js: Quick Join, Host, Browse) with
// the match held until it starts; ?play skips it (so do ?still, ?bench and ?cam). Esc
// opens the menu (Resume, Settings, Leave match), which pauses the match: one played here,
// or one over the relay with nobody else in it (only bots); with other people it goes on.
// Sensitivity, invert, FOV, volumes, quality, fps, chatter and the keys are set there and
// kept in localStorage; the URL's ?sens ?invert ?fov ?vol ?fxvol ?musicvol ?q ?fps ?chatter win.
import * as THREE from "three/webgpu";
import { color, uv, float, smoothstep, positionView, vec3, uniform, abs, dot, normalize, normalView, positionViewDirection, positionWorld, sin } from "three/tsl";
import { buildLevel, groundFn } from "./level.js";
import { surfaceMaterial, checkLevelShaders, shaderFailures, plainShaders } from "./extras.js";
import { startRenderer, watchDevice, simStopped, gpuName, showFatal, reloadActions } from "./guard.js";
import { buildResults, resultsOf } from "./results.js";
import { medalTimes, medalView, recordTime } from "./medals.js";
import { FIRST_MATCH, TRAINING, missionsAfter } from "./catalog.js";
import { sitePage, canSignInHere, framed } from "../site.js";
import { buildAtmosphere } from "./atmosphere.js";
import { farPlane } from "./extent.js";
import { SEA_DEATH } from "./ocean.js";
import { buildPost } from "./post.js";
import { T, on, look as levelLook, FLASH, MAX_FLASHES } from "./shared.js";
import { addZone, landed, updateZones } from "./danger.js";
import { Gait } from "../gait.js";
import { createWalker, walkerDims, LOOK, TEAMS } from "./walker.js";
import { buildMissiles } from "./missile.js";
import * as actors from "./actors.js";
import { buildHud, buildInfoPanel } from "./hud.js";
import { buildScoutView } from "./scoutview.js";
import { buildObjective } from "./objective.js";
import { buildCtfWorld } from "./ctf.js";
import { buildHoldFlag } from "./holdflag.js";
import { buildCombat } from "./combat.js";
import { buildFlight } from "./flight.js";
import { buildModernHud, prompts } from "./modernhud.js";
import { buildVisor } from "./visor.js";
import { buildOverlay } from "./overlay.js";
import { loadSim, packInput, BTN, KIND, RENDER_STRIDE, EVENT_STRIDE, BLOCK_STRIDE, ANG, STANCE, stanceByte, SCOUT_MODE, SCOUT_ORDER, AWAY } from "../sim.js";
import { createSound } from "../sound.js";
import { createShatter, meshSource, SLIVERS, FRAME } from "./shatter.js";
import { createImpacts } from "./impact.js";
import { createSettings, buildMenu, bindingText, modeName, LEVELS } from "./menu.js";
import { buildHowTo } from "./howto.js";
import { buildTutorial, buildPrompts, levelPrompts, fillKeys, tipsDone } from "./tutorial.js";
import { lineupOf, seatMatch, modeOf } from "./lineup.js";
import { openNet, relayUrl, newMatchId, lobby, gameLink, ownerId, heartbeat } from "../net.js";
import { linkToken, linkBase, connectLevel } from "../levellink.js";
import { levelSource, isCommunity } from "../levelsrc.js";
import { hotSnapshot, localGames } from "./games.js";
import { createModernControls } from "./controls.js";
import { buildCountdown } from "./countdown.js";

const q = new URLSearchParams(location.search);
// The player's settings (menu.js): stored, with the URL's on top.
const settings = createSettings(q);
const quality = settings.get("quality");
const still = q.has("still") ? Number(q.get("still")) : null;
const chase = q.has("chase");
// ?photo: for stills, nothing over the picture: no HUD, visor, feed, hints or readouts
// (index.html's body.photo hides every overlay; the visor, drawn in the view, is told).
const photo = q.has("photo");
if (photo) document.body.classList.add("photo");
// For agents playing in their own browser (see agentFrame): a level's private link, or ?status.
const AGENT = !!linkToken || q.has("status");
let frozen = q.has("pause");
const TICK = 1 / 60;
const DEG = Math.PI / 180;

// No reversed depth buffer: with it, three r187's cascaded shadows land in the wrong place.
const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: q.has("gl"), trackTimestamp: q.has("gpu") });
// The budget is 60 fps at 1080p, so high renders at most about 1080p's worth of pixels
// (2.4 million) however dense the display; low renders at most 720p's worth.
const pixelRatio = () => (q.has("px") ? Number(q.get("px")) : Math.min(devicePixelRatio, Math.sqrt((quality === "low" ? 1.0e6 : 2.4e6) / (innerWidth * innerHeight))));
renderer.setPixelRatio(pixelRatio());
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = on("shadows");
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping; // post.js tone-maps, so it can grade afterwards
renderer.domElement.id = "view";
document.body.appendChild(renderer.domElement);
window.avaraLoading?.to(0.12, "Starting the renderer", 0.25);
// Never a hang on "Starting the renderer": a reload on WebGL2, else a card (guard.js). A lost
// view offers a reload, with or without the level's shaders.
await startRenderer(renderer, { webgl: q.has("gl") });
watchDevice(renderer, () => { try { net?.close(); } catch { /* not connected yet */ } renderer.setAnimationLoop(null); });
window.avaraLoading?.to(0.25, "Loading the level", 0.6);
const backend = renderer.backend.isWebGPUBackend ? "WebGPU" : "WebGL2";

const scene = new THREE.Scene();
// Avara's view is about 50° top to bottom (Avara_C: 35° each side of a 4:3 view). A wider
// one makes every turn and step look slower on screen.
// Near at 0.1 m, where Avara drew from (CWalkerActor.c:56-57): the cockpit's parts are
// farther, and the depth buffer then keeps about 9 cm of precision at 385 m (at 0.05 it was
// 18 cm, and the far scenery's trim shimmered). The far plane is set once the scenery is
// built, from how far it and play reach (extent.js farPlane).
const camera = new THREE.PerspectiveCamera(settings.get("fov"), innerWidth / innerHeight, 0.1, 900);
camera.layers.enable(1); // layer 1: weather and the cockpit, which the floor's mirror skips
scene.add(camera);
addEventListener("resize", () => {
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// ?level=NAME plays levels/NAME.json (?level=kiln: Red Kiln); the default is Cold Storage.
// ?level=c-<id> plays a published community level, ?level=s-<id>-<secret> one hosted for
// friends before it's published (../levelsrc.js): frozen copies on the relay, so everyone
// in a match loads the same level.
// ?link=TOKEN plays a community level being built, on its private link (../levellink.js):
// alone with bots, never over the relay; its own files ("assets/…") come from the link too.
const source = levelSource(q.get("level"));
const levelUrl = linkToken ? new URL(`${linkBase}/level.json`) : source.url;
if (linkToken || source.kind !== "bundled") {
  if (linkToken) for (const k of ["match", "game", "level"]) q.delete(k);
  const r = await fetch(source.kind === "community" && !linkToken ? `${levelUrl.href}?play` : levelUrl, { cache: "no-store" }).catch(() => null);
  if (!r?.ok) {
    const why = r ? (await r.json().catch(() => ({}))).error ?? `the level didn't load (${r.status})` : "couldn't reach the level server";
    document.body.innerHTML = `<p id="status" style="font:16px system-ui;color:#fff;padding:2rem">${why.replace(/[<>&]/g, "")}</p><p style="font:16px system-ui;padding:0 2rem"><a style="color:#ffe9a6" href="${sitePage("levels.html")}">Levels</a> · <a style="color:#ffe9a6" href="./">Play Avara Next</a></p>`;
    await new Promise(() => {});
  }
}
const [world, sim, levelText] = await Promise.all([
  buildLevel(scene, levelUrl.href, { reflections: true }),
  loadSim(new URL("../sim.wasm", import.meta.url)),
  fetch(levelUrl).then((r) => r.text()),
]);
window.avaraLoading?.to(0.6, "Building the world", 0.85);
const ground = groundFn(world.solids);
const atmos = buildAtmosphere(scene, renderer, world.bounds, { quality, camera });
camera.far = farPlane(levelLook.extent, atmos.reach);
camera.updateProjectionMatrix();
// What glossy things mirror: the storm sky and the kilns, captured once at startup. The
// walkers' ceramic is dead black without it.
if (on("env")) {
  scene.environment = atmos.captureEnvironment(renderer);
  scene.environmentIntensity = Number(q.get("env") ?? 2.2);
}
// The layer over the view (overlay.js), laid over the world by post.js: the Visor and,
// while you're dead, the seconds until you're back in the logo's 3D letterforms
// (countdown.js).
const overlay = buildOverlay();
const visor = buildVisor({ overlay });
const flight = buildFlight(overlay);
const countdown = buildCountdown(overlay, flight);
const post = buildPost(renderer, scene, camera, { quality, overlay });
const hud = await buildHud(flight);
window.avaraLoading?.to(0.85, "Warming up", 0.97);
// The level's own shaders, compiled before play: one this GPU rejects is drawn plain, and
// reported with the GPU and the compiler's words (extras.js; lookDebug.shaderFailures).
if (!plainShaders()) await checkLevelShaders(renderer, scene, camera).catch((e) => console.error("checking the level's shaders:", e));
for (const f of shaderFailures) console.error(`level shader "${f.shader}" failed (${f.why}) on ${gpuName(renderer) || "this GPU"}; drawn plain.\n${f.log}`);
window.avaraShaderFailures = shaderFailures.map((f) => ({ ...f, gpu: gpuName(renderer), backend: renderer.backend.isWebGPUBackend ? "WebGPU" : "WebGL2" }));
const scoutView = buildScoutView(flight);
const TEAM_RGB = { 1: "95,180,255", 2: "255,106,77" };
const panel = buildInfoPanel(flight);

// ----- the match: you in slot 0, then the bots -----
// ?match=ROOM: a match with other people over the relay (net.js, relay/room.js). The first
// in starts it as below; anyone after is handed it by someone in it and takes a seat.
// ?game=NAME is the game it belongs to in the lobby (relay/lobby.js: Quick Join, Browse and
// links); ?private keeps it out of Browse. The playtest hooks (?god, ?joinAt) are off:
// every page must run the same game.
const matchId = q.has("match") ? (q.get("match") || "").replace(/[^\w.-]/g, "").slice(0, 48) : null;
const gameName = matchId && q.get("game") ? q.get("game").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 24) : null;
if (matchId !== null) for (const k of ["god", "joinAt", "ff"]) q.delete(k);
const seed = BigInt(q.get("seed") ?? 1);
// ?god: a playtest rule in the level itself (so every peer simulates it): your walker takes no damage.
const simLevel = q.has("god") ? (() => { const d = JSON.parse(levelText); d.set = { ...(d.set ?? {}), godMode: 1 }; return JSON.stringify(d); })() : levelText;
const match = sim.start(simLevel, seed);
// Seated by lineup.js (as Browse's games are): you in seat 0, then ?bots bots at ?skill,
// cobalt and ember taking turns (?team=2 puts you in ember). A deathmatch with everyone for
// themselves is played as a free-for-all here (a team of one each, you in cobalt); with
// teams, as a mode. objective.js reads the real mode.
// ?joinAt=S (a dev hook for matchmaking, seats.rs): a bot holds your seat and you watch
// until S seconds in, then join as a person would and take a bot's seat. Your seat is the
// next one, as nobody has left yet. lookDebug.join() and lookDebug.leave(slot) do the rest.
// ?joinAt=S&ff is a hot-drop (Browse): the match is S seconds in when the page
// opens (the snapshot Browse left, games.js hotSnapshot, else played up to then here) and
// you join at once.
const HULLS = { light: 0, medium: 1, heavy: 2 };
// A mission is played alone (its allies are the level's own): no bots unless ?bots asks.
const levelKind = JSON.parse(levelText).kind ?? "multiplayer";
if (levelKind === "mission" && !q.has("bots")) q.set("bots", "0");
const lineup = lineupOf(q);
const { joinAt } = lineup;
let MY_PEER = 1; // who you are to the relay (a pretend one when local)
let net = null, netNote = null;
const startHull = HULLS[q.get("hull")] ?? 0; // Avara's default HECTOR is the light one
if (matchId) {
  window.avaraLoading?.to(0.9, "Joining the match", 0.95);
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(levelText)))].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
  const levelKey = `${source.name}:${hash}`;
  let callsign = "Player";
  try { callsign = localStorage.getItem("avaraNext.callsign") || callsign; } catch { /* private mode */ }
  // What the lobby shows of the match, if we're the first in: its seats are you and the bots
  // (people take bots' seats), or 8 without bots.
  const nBots = Math.max(0, Math.min(lineup.bots, modeOf(match) ? 2 * match.maxTeam() - 1 : 63));
  const meta = gameName ? { level: levelKey.split(":")[0], title: match.levelName, mode: modeName(JSON.parse(levelText).game), teams: modeOf(match) ? 2 : 0, seats: nBots ? 1 + nBots : 8, shown: !q.has("private") && source.kind !== "shared", owner: ownerId() } : null;
  // ?team=1|2 (the join page, ../link.html): the team to join; left out, the one with fewer people.
  const team = [1, 2].includes(Number(q.get("team"))) ? Number(q.get("team")) : undefined;
  net = await openNet(relayUrl(matchId), {
    build: sim.build, level: levelKey, name: callsign.slice(0, 16), hull: startHull, team, meta,
    onLine: (s) => { netNote = s; },
    // Dropped (a hidden tab) or left alone mid-handoff: come back in from the start.
    onLost: (why) => { if (why !== "lost") location.reload(); else netNote = "lost the connection to the match"; },
  }).catch((e) => { netNote = e.message; return null; });
  if (net?.mismatch) {
    const lv = String(net.mismatch.level ?? "").split(":")[0];
    // The match is on another level: go to it. Another build: this page is out of date.
    if (lv && lv !== levelKey.split(":")[0]) { const u = new URL(location.href); u.searchParams.set("level", lv); location.replace(u.href); await new Promise(() => {}); }
    netNote = "this match runs a newer version: reload the page"; net.close(); net = null;
  }
  if (net) MY_PEER = net.id;
}
// A hidden or covered tab stops drawing, but the match goes on: a heartbeat plays it on
// meanwhile (netBeat, below the frame loop) and the relay is told we're away. If the
// connection went while hidden, come back in when shown.
if (net) {
  document.addEventListener("visibilitychange", () => { if (!document.hidden && net.closed) location.reload(); });
}
let joined = null;
if (net && !net.first) {
  joined = await net.join(match, { zero: packInput({}) });
}
const { mode, me } = joined !== null ? { mode: modeOf(match), me: joined } : seatMatch(match, lineup, startHull);
// Your callsign on your seat, so those who join see it (the menu isn't built yet).
if (net?.first) net.start(match, me, (() => { try { return localStorage.getItem("avaraNext.callsign") || ""; } catch { return ""; } })());
if (net && q.has("netdebug")) match.netKeepStates(40); // ?netdebug: states kept to compare after a desync
if (lineup.hot) {
  const J = Math.round(joinAt * 60), snap = source.kind === "bundled" ? hotSnapshot({ level: source.name, seed: seed, bots: lineup.bots, skill: lineup.skill }, J) : null;
  if (snap) match.restore(snap);
  else while (match.tick < J - 1) match.step(Math.min(600, J - 1 - match.tick));
}
const TEAM_COLOR = { 1: "#5fb4ff", 2: "#ff6a4d" };
const teamColor = (t) => TEAM_COLOR[t] ?? `hsl(${(t * 67) % 360},70%,62%)`;
// The walkers come in two liveries: cobalt (team 1) and ember (team 2). Without teams,
// you're cobalt and everyone else ember.
const livery = (h) => (mode ? (h.team === 2 ? 2 : 1) : h.slot === me ? 1 : 2);
// Ours, over Avara's HUD: the mode's bar, card and markers (objective.js), and hit
// markers, hit directions, the kill feed and the card while you're dead (combat.js).
const objective = buildObjective(flight, { match, me, teamColor });
// The roam hint names the keys as bound now (menu.js).
const combat = buildCombat(flight, { match, me, teamColor, roamKeys: () => (NEWCOMER ? ["forward", "left", "back", "right", "jump", "down"].map((id) => bindingText(settings, id).split(" / ")[0]).join(" ") : "") });
// Two HUDs, a setting (menu.js "hud", ?hud=visor|classic): Visor (visor.js, ours), with the
// messages and scoreboard (modernhud.js); and Classic, Avara's info panel (hud.js). Both word
// panels hear every console line, so switching keeps the recent ones; only the one shown is
// updated each frame. hud.js's sights, legs' dial and ground arrow, objective.js, combat.js
// and scoutview.js are shared by both.
const modern = buildModernHud(flight, { match, me, teamColor, settings, kind: levelKind });
let hudKind = settings.get("hud");
let classicHud = hudKind === "classic";
// ?hudfake=low|armed|locked|boost, or lookDebug.hudFake(name) (development: the HUD
// before-and-after pictures): draws the HUDs as if in that state; play is untouched.
const HUD_FAKES = {
  low: { shields: 0.22, energy: 0.2 },
  armed: { armed: 1 },
  locked: { armed: 2, lock: 1 },
  boost: { boostLeft: 1 },
};
let HUD_FAKE = HUD_FAKES[q.get("hudfake")] ?? null;
const hudShown = (h) => {
  if (!HUD_FAKE || !h.alive) return h;
  const f = { ...h, ...HUD_FAKE };
  if (HUD_FAKE.shields !== undefined) f.shields = HUD_FAKE.shields * h.maxShields;
  if (HUD_FAKE.energy !== undefined) f.energy = HUD_FAKE.energy * h.maxEnergy;
  return f;
};

const ui = {
  line: (s) => { panel.line(s); modern.line(s); },
  brighten: (slot) => { panel.brighten(slot); modern.brighten(slot); },
};
ui.line(`${match.levelName}`);
// Where the scores and the keys are: for your first five matches (as NEWCOMER, below; read
// here before it counts this one).
if ((() => { try { return (Number(localStorage.getItem("avaraNext.matches")) || 0) < 5; } catch { return true; } })())
  modern.line(`hold ${bindingText(settings, "scores").split(" / ")[0]} for the scores, ${bindingText(settings, "help").split(" / ")[0]} for the keys`);

// ----- input: Avara's KeyboardControl -----
// Mouse x turns the head against the legs (1/16 degree a pixel, held within 120 degrees),
// mouse y pitches it (1/32 degree a pixel, within 30). With shift held the mouse's y
// raises and lowers the legs' stance instead. F or the middle button pulls the view back
// to straight ahead. A pixel is the pointer lock's movementX/Y (CSS pixels, with the
// system's pointer acceleration), at the default sensitivity. The head's turn is
// drawn the frame it arrives; the legs see it on the next tick. The keys are the player's
// (menu.js ACTIONS, set in the menu); the defaults are Avara's: Q arms the smart missile,
// E the grenade (Avara's FMAP 8000); the right button arming the grenade is ours.
// The key card (H), with each action's keys as bound now.
const CONTROLS = () => {
  const b = (id) => bindingText(settings, id);
  return [
    [`${b("forward")} · ${b("back")}`, "walk forward / back"],
    ...(shooterOn()
      ? [[`${b("left")} · ${b("right")}`, "step left / right of where the camera looks (Shooter controls: the legs turn to walk where the keys say; Modern and Classic in Settings)"], [b("shoulder"), "swap shoulders"]]
      : modernKeys()
      ? [[`${b("left")} · ${b("right")}`, "step left / right of where you look (Modern controls: the legs face where you look; Classic and Shooter in Settings)"]]
      : [[`${b("left")} · ${b("right")}`, "turn the legs left / right (Classic controls; Modern and Shooter in Settings)"], [`${b("strafeLeft")} · ${b("strafeRight")}`, "step left / right"]]),
    ["mouse", "look (click to capture the mouse)"],
    [b("fire"), "fire (hold to fire as the guns charge)"],
    [b("jump"), "hold to gather, release to jump"],
    [`${b("stance")} + mouse`, "raise / lower your stance"],
    [b("grenade"), "arm a grenade (again to put it away)"],
    [b("missile"), "arm a smart missile (again to put it away)"],
    [b("aim"), "look straight ahead"],
    [b("scoutView"), "scout view: send your scout to follow and watch your walker from it (third person); again for your own eyes"],
    [b("scout"), "fly the scout by hand (your walker stands); again to go back to your walker, the scout staying put"],
    [`hold ${b("scout")} + ${b("forward")} · ${b("back")}`, "order the scout: lead ahead / follow behind"],
    [`hold ${b("scout")} + ${b("left")} · ${b("right")}`, "order the scout: keep to your left / right"],
    [`hold ${b("scout")} + ${b("aim")} · ${b("down")}`, "order the scout: stay where it is / come home and dock"],
    ["flying it: mouse", "look and steer, all the way round (it has no guns)"],
    ["flying it: walk / turn keys", "fly forward / back, slide left / right; let go to park it"],
    [`flying it: ${b("jump")} · ${b("down")}`, "climb / sink; fly it into your walker to dock it"],
    [b("boost"), "boost shields and energy"],
    [`hold ${b("scores")}`, "the scoreboard"],
    [b("mute"), "mute sound"],
    [settings.codes("menu").length ? `Esc · ${b("menu")}` : "Esc", "the menu: settings and keys"],
  ];
};
const look = { yaw: 0, pitch: 0, stance: STANCE.best }; // degrees, degrees, metres
// The control scheme (Settings): Classic is Avara's (A and D turn the legs, the head turns
// against them); Modern (controls.js) keeps the view where the mouse put it and steers the
// legs to walk where the keys say, relative to the view. Both send the same input.
const modernWalk = createModernControls();
const modernKeys = () => settings.get("controls") !== "classic";
// Shooter (controls.js, and the camera over the shoulder below): Modern's keys, the legs
// turning to walk where the keys say, the view from behind the walker's shoulder.
const shooterOn = () => settings.get("controls") === "shooter";
settings.on((k) => { if (k === "controls") modernWalk.reset(); });
// The scout (crates/sim/src/scout.rs). Flying it, the mouse turns the scout's own look, the
// whole way round and 80 degrees up or down (radians here: a world heading, pitch + up),
// sent as absolute values with BTN.SCOUT_LOOK; the walker stands, holding its head where
// it was. `flying` is what the last tick said: whether this tick's input flies the scout.
const scoutLook = { yaw: 0, pitch: 0 };
const SCOUT_PITCH = 80 * (Math.PI / 180);
let flying = false;
// Avara's scout view and orders (CAbstractPlayer: kfuScoutView, kfuScoutControl). `third`:
// the view is from the scout, looking back at your walker, which you drive and fight with
// as ever; only the camera moves (the simulation doesn't know about it). The scout view key
// sends a scout out to follow if none is out. The scout key tapped flies it by hand (the
// walker stands); held, with a walk or turn key, look-ahead, jump or down, it orders it:
// lead, follow, keep left or right, stay, come home. The order goes on the key with it,
// as Avara's did on the scout key's release; a scout key let go with no order given is
// the tap. While the scout key is held, those keys don't move the walker.
let third = false;
let scoutHold = null; // { ordered } while the scout key is down
const ORDER_KEYS = [["forward", SCOUT_MODE.LEAD], ["back", SCOUT_MODE.FOLLOW], ["left", SCOUT_MODE.LEFT], ["right", SCOUT_MODE.RIGHT], ["aim", SCOUT_MODE.STAY], ["jump", SCOUT_MODE.STAY], ["down", SCOUT_MODE.HOME]];
const ORDERED_BY = new Set(ORDER_KEYS.map(([id]) => id));
// While you're dead: a free camera to roam the battlefield (WASD, mouse, Space up, C down,
// Shift faster). It starts as the death camera (`deathCam`: you see yourself shatter, from
// outside), which a roam key or the mouse takes over; it is dropped when you come back.
let ghost = null;
let diedAt = 0; // hudTime when you were destroyed
// After this long dead (the shatter has played), the scoreboard comes up until you're back.
const DEAD_BOARD_AFTER = 1.1;
// Out for the rest of a round (a round mode, no lives left, or come in mid-round): the board
// doesn't open by itself, as it would cover the view until the next round (combat.js says
// when that is; the scores key still shows it).
const sittingOut = () => !!mode && match.player(me).lives === 0;
// The bots' radio chatter (lines on the panel and over the roster): a setting, off by default.
let chatter = settings.get("chatter");
// Held now: key codes, and Mouse0 to Mouse4 for the buttons (menu.js binds both kinds).
const keys = new Set();
let mouseFire = false, mouseAim = false; // lookDebug's fire and aim
// Presses since the last tick, so a click or a tap shorter than a tick still counts.
const tapped = new Set();
const held = (id) => settings.codes(id).some((c) => keys.has(c));
const pressed = (id) => settings.codes(id).some((c) => keys.has(c) || tapped.has(c));
const shift = () => held("stance");
const tappedId = (id) => settings.codes(id).some((c) => tapped.has(c));
/** This tick's scout keys: an order to send (a SCOUT_MODE, or -1) and whether the scout
 *  button goes (the tap); the scout view key switches `third` here. */
function scoutKeys() {
  let order = -1, button = false;
  const down = held("scout");
  if (down || tappedId("scout")) {
    scoutHold ??= { ordered: false };
    for (const [id, m] of ORDER_KEYS) if (tappedId(id)) { order = m; scoutHold.ordered = true; }
  }
  if (scoutHold && !down) { button = !scoutHold.ordered; scoutHold = null; }
  if (tappedId("scoutView") && cur.hud.alive) {
    if (flying) { order = SCOUT_MODE.FOLLOW; third = true; } // out of your hands, to follow
    else if (cur.scout.out) third = !third;
    else if (cur.scout.left > 0) { order = SCOUT_MODE.FOLLOW; third = true; } // launch one
    else announce("NO SCOUT", 1.2);
  }
  return { order, button };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function mouseMove(dx, dy) {
  const sens = settings.get("sens");
  const py = settings.get("invertY") ? -dy : dy; // invert turns the look over, not the stance
  // Dead, the mouse turns the roaming camera (see `ghost`), not the walker you'll come back in.
  if (ghost?.auto) {
    // The death camera holds until the mouse really moves (not a twitch), then it's yours.
    ghost.auto.moved += Math.abs(dx) + Math.abs(dy);
    if (ghost.auto.moved < 40) return;
    ghost.auto = null;
  }
  if (ghost) { ghost.yaw -= (dx / 16) * sens * DEG; ghost.pitch = clamp(ghost.pitch - (py / 16) * sens * DEG, -1.5, 1.5); return; }
  if (flying) { scoutLook.yaw -= (dx / 16) * sens * DEG; scoutLook.pitch = clamp(scoutLook.pitch - (py / 16) * sens * DEG, -SCOUT_PITCH, SCOUT_PITCH); return; }
  if (modernKeys() && cur.hud.alive) {
    // Modern: the view turns in the world; the head is what it is against the legs now.
    modernWalk.start(cur.hud.heading, look.yaw);
    modernWalk.mouse(-(dx / 16) * sens, cur.hud.heading);
    look.yaw = modernWalk.rel(cur.hud.heading);
  } else look.yaw = clamp(look.yaw - (dx / 16) * sens, -120, 120);
  if (shift()) look.stance = clamp(look.stance - 0.002 * dy * sens, STANCE.min, STANCE.max);
  else { const most = shooterOn() ? SHOULDER.pitch : 30; look.pitch = clamp(look.pitch - (py / 32) * sens, -most, most); }
}
// The browser keeps nothing bound for itself while you play (Space scrolls, Tab moves focus).
let tips = null, stations = null; // the first-run tips and the level's own prompts (set below)
let finishTick = null; // the tick a mission was won on: its finish time (medals.js)
const GAME_KEYS = { has: (code) => code === "Tab" || settings.isBound(code) };
/** A key or mouse button, down or up. The help and mute actions act on the press; the
 *  rest are read each tick (readInput). While the menu is open the game gets nothing. */
function key(code, down) {
  if (!down) { keys.delete(code); return; }
  if (menu.open || keys.has(code)) return;
  if (tips?.key(code)) return; // Enter: the next tip, Backspace: no more tips
  if (stations?.key(code)) return; // Enter: shrink the level's prompt to its strip
  keys.add(code); tapped.add(code);
  for (const a of settings.actionsOf(code)) tips?.act(a);
  if (ghost && /^Digit[123]$/.test(code)) chooseHull(Number(code[5]) - 1); // dead: the hull you come back in
  for (const a of settings.actionsOf(code)) {
    if (a === "help") helpStage = (helpStage + 1) % 3; // the picture, the full list, off
    if (a === "mute") sound.mute(!sound.muted);
  }
}
addEventListener("keydown", (e) => {
  // Esc: the menu (with the mouse captured, the browser takes Esc to let it go, and the
  // menu opens on pointerlockchange instead).
  if (e.code === "Escape") { if (!e.repeat) menu.escape(); return; }
  if (AGENT && e.code === "KeyP" && !e.repeat && !menu.open) { frozen = !frozen; return; }
  // The menu key (P): as Esc, but in full screen Safari and Firefox don't take it to leave
  // full screen (menu.js toggleFullscreen). Not while typing (the callsign page, a field).
  if (!AGENT && settings.actionsOf(e.code).includes("menu") && !(menu.open && menu.page === "callsign") && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? "")) { e.preventDefault(); if (!e.repeat) menu.escape(); return; }
  if (menu.open) return;
  if (publishBar && e.code === "KeyU" && !e.repeat) { publishBar.publish(); return; }
  if (GAME_KEYS.has(e.code)) e.preventDefault();
  if (!e.repeat) key(e.code, true);
});
addEventListener("keyup", (e) => key(e.code, false));
addEventListener("blur", () => { keys.clear(); mouseFire = mouseAim = false; });
const locked = () => document.pointerLockElement === renderer.domElement;
const captureMouse = () => { try { renderer.domElement.requestPointerLock?.()?.catch?.(lockRefused); } catch { lockRefused(); } };
// In another page's frame (itch.io) the browser may refuse to capture the mouse: say so, and
// offer the game in a window of its own. (At the top level a refusal is the browser's
// cool-down after Esc; the next click captures it.)
let lockHint = null;
function lockRefused() {
  if (!framed() || lockHint) return;
  lockHint = document.createElement("div");
  lockHint.id = "lock-hint";
  lockHint.innerHTML = `<span>This frame can't capture the mouse, so the mouse can't turn your head here.</span><button type="button">Open the game in its own window</button>`;
  lockHint.querySelector("button").addEventListener("click", () => window.open(location.href, "_blank"));
  document.body.appendChild(lockHint);
}
document.addEventListener("pointerlockerror", lockRefused);
renderer.domElement.addEventListener("mousedown", (e) => {
  if (menu.open || results.open) return;
  if (!locked()) { captureMouse(); helpStage = 0; arrived = true; return; }
  if (e.button === 1) e.preventDefault(); // no autoscroll
  key(`Mouse${e.button}`, true);
});
addEventListener("mouseup", (e) => { key(`Mouse${e.button}`, false); if (e.button > 2 && locked()) e.preventDefault(); });
renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault()); // the right button is a game button
addEventListener("mousemove", (e) => { if (locked() && !menu.open) { mouseMove(e.movementX, e.movementY); tips?.look(Math.abs(e.movementX) + Math.abs(e.movementY)); } });
// The mouse let go while playing (Esc, or another window): the menu opens and the match waits.
// The mouse captured: you're in (a match held for you, alone with bots, starts now).
document.addEventListener("pointerlockchange", () => { if (locked()) arrived = true; else if (!results.open) menu.pause(); });

/** One tick's input, packed by the caller; also runs the aim-forward pull. */
function readInput() {
  const sk = scoutKeys();
  // Held with the scout key, the order keys only give orders.
  const k = scoutHold ? (id) => !ORDERED_BY.has(id) && pressed(id) : pressed;
  if (flying) return scoutInput(k, sk);
  const centre = held("aim") || mouseAim;
  if (centre) { look.yaw *= 0.8348; look.pitch *= 0.8348; }
  // Modern: the keys are a way to walk, relative to the view (in the scout view, the
  // camera's), and the legs are steered there (controls.js); the head holds the view.
  let walk = null;
  if (modernKeys() && cur.hud.alive) {
    const legs = [...cur.hectors.values()].find((x) => x.slot === me);
    // In the Tab view the walk follows the head's aim, not the camera: the scout trails the
    // legs, so steering by the camera fed back on itself and A/D walked in circles.
    const camAt = null;
    modernWalk.start(cur.hud.heading, look.yaw);
    walk = modernWalk.tick({
      fwd: (k("forward") ? 1 : 0) - (k("back") ? 1 : 0), left: (k("left") || k("strafeLeft") ? 1 : 0) - (k("right") || k("strafeRight") ? 1 : 0),
      heading: cur.hud.heading, elevation: legs?.elevation ?? 1.7, ref: camAt, centre, shooter: shooterOn(),
    });
    look.yaw = walk.rel;
  } else modernWalk.reset();
  if (tappedId("shoulder")) shoulder.side = -shoulder.side;
  // Shooter: the head aims from the walker's eye at what is under the crosshair, so the
  // shots leave the guns for it (not the camera's line, which sees round the walker).
  let headYaw = look.yaw, headPitch = look.pitch;
  const aimed = walk && shoulderOn() ? shooterHead(walk.next) : null;
  if (aimed) { headYaw = aimed.rel; headPitch = aimed.pitch; }
  let buttons = 0;
  if (k("fire") || mouseFire) buttons |= BTN.FIRE;
  if (k("grenade")) buttons |= BTN.ARM_GRENADE;
  if (k("missile")) buttons |= BTN.ARM_MISSILE;
  if (k("jump")) buttons |= BTN.JUMP;
  if (k("down")) buttons |= BTN.DOWN;
  if (k("boost")) buttons |= BTN.BOOST;
  if (sk.button) buttons |= BTN.SCOUT;
  return {
    forward: walk ? walk.forward : (k("forward") ? 127 : 0) - (k("back") ? 127 : 0),
    // + turns the heading toward +x; facing +z that's to your left.
    turn: walk ? walk.turn : (k("left") ? 127 : 0) - (k("right") ? 127 : 0),
    // + steps left, as + turns (Classic: the strafe keys; Modern and Shooter: controls.js).
    strafe: walk ? walk.strafe : (k("strafeLeft") ? 1 : 0) - (k("strafeRight") ? 1 : 0),
    yaw: clamp(Math.round((headYaw * ANG) / 360), -21845, 21845),
    pitch: clamp(Math.round((headPitch * ANG) / 360), -5461, 5461),
    stance: sk.order >= 0 ? SCOUT_ORDER + sk.order : stanceByte(look.stance),
    buttons,
  };
}
/** Flying the scout: the walk and turn keys fly and slide it along its look, jump climbs,
 *  down sinks, the look goes as a world heading (the whole turn); look-ahead levels it. */
function scoutInput(k, sk) {
  if (held("aim") || mouseAim) scoutLook.pitch *= 0.8348;
  const turn = (x) => { const u = Math.round((x / (2 * Math.PI)) * ANG) % ANG; return ((u + ANG + 32768) % ANG) - 32768; };
  let buttons = BTN.SCOUT_LOOK;
  if (k("jump")) buttons |= BTN.JUMP;
  if (k("down")) buttons |= BTN.DOWN;
  if (sk.button) buttons |= BTN.SCOUT;
  return {
    forward: (k("forward") ? 127 : 0) - (k("back") ? 127 : 0),
    turn: (k("left") ? 127 : 0) - (k("right") ? 127 : 0),
    yaw: turn(scoutLook.yaw),
    pitch: clamp(Math.round((scoutLook.pitch / (2 * Math.PI)) * ANG), -14564, 14564),
    stance: sk.order >= 0 ? SCOUT_ORDER + sk.order : stanceByte(look.stance),
    buttons,
  };
}
function clearTaps() { tapped.clear(); }

// ----- the help and the middle of the screen -----
// The key card: a quick reference, shown with the help key (H). The start screen comes
// first now, so it starts hidden; it's redrawn when a key is rebound.
let helpStage = 0, announcement = "", warningActive = false; // help: 0 off, 1 the picture (howto.js), 2 the full list
// The controls as a picture on the way in, for a browser's first few matches (howto.js).
const howTo = buildHowTo(settings);
// Whether you've clicked into play yet (or captured the mouse). Alone with bots the match
// waits for it, so the clock and the bots don't start while the controls card is up.
let arrived = AGENT || still !== null || q.has("bench") || q.has("cam");
const NEWCOMER = (() => {
  if (AGENT || q.has("bench") || q.has("cam") || q.has("still")) return false;
  try {
    const n = Number(localStorage.getItem("avaraNext.matches")) || 0;
    if (q.has("play") || matchId !== null) localStorage.setItem("avaraNext.matches", String(n + 1));
    return n < 5;
  } catch { return false; }
})();
// The player's own key for an action, as the cards name it.
const keyName = (id) => bindingText(settings, id).split(" / ")[0];
// A level's own prompts (tutorial.js levelPrompts: its titled `text` lines, the tutorial
// missions' stations) take the card whenever it has any. Otherwise the first-run tips: a
// card per action, each waiting until it's done, in a Training mission without prompts of its
// own (catalog.js TRAINING), in Juri's Training Grounds course and in a browser's first
// match, until seen or skipped once.
const playing = !AGENT && !photo && still === null && !q.has("bench") && !q.has("cam");
stations = playing && levelPrompts(JSON.parse(levelText)).length ? buildPrompts({ level: JSON.parse(levelText), keys: keyName }) : null;
tips = !stations && playing && !tipsDone()
  && (TRAINING.includes(source.name) || source.name === "training1" || (NEWCOMER && levelKind === "multiplayer"))
  ? buildTutorial({ keys: keyName, scheme: () => settings.get("controls") }) : null;
let centreUntil = 0;
// On the frames' own clock (advanced in frame()), so a stepped test sees what a player does.
let hudTime = 0;
function announce(s, seconds = 2.5, warning = false) { announcement = s; warningActive = warning; centreUntil = hudTime + seconds; }
/** A warning in the middle of the view, red and blinking, at once (a newer one replaces it). */
function warn(text, seconds) { announce(text, seconds, true); }

// ----- what the renderer keeps of each tick -----
// Floodlights whose fixture can be shot out: the simulation names a fixture's piece past
// the level's own solids (solid count + the lamp's place).
const lampFixtures = (world.level.lamps ?? []).some((l) => l.hp > 0);
const lampOf = (solid) => solid - (world.level.solids?.length ?? 0);
function snapshot() {
  const hectors = new Map();
  for (const h of match.hectors()) hectors.set(h.id, h);
  const ents = match.render(), idx = new Map();
  for (let i = 0; i < ents.length; i += RENDER_STRIDE) idx.set(ents[i], i);
  return { hectors, ents, idx, blocks: match.blocks(), hud: match.hud(me), tick: match.tick, scout: match.scout(me), spotted: match.spotted(match.player(me).team), radar: match.radar(match.player(me).team), broken: world.breakables.size || lampFixtures ? match.broken() : null, lights: world.level.lamps?.length ? match.lights() : null, lamps: (anySwitch ??= (world.level.objects ?? []).some((o) => o.type === "door" && o.hit)) ? match.lamps() : null };
}

// ----- events -----
function onEvents() {
  const ev = match.events();
  let heard = 0, seated = 0;
  // A blast that is a thing's destruction is drawn as the thing shattering (17), not as a blast.
  const destroyedAt = [];
  for (let i = 0; i < ev.length; i += EVENT_STRIDE) if (ev[i] === 4) destroyedAt.push([ev[i + 3], ev[i + 4], ev[i + 5]]);
  for (let i = 0; i < ev.length; i += EVENT_STRIDE) {
    const t = ev[i], a = ev[i + 1], b = ev[i + 2], x = ev[i + 3], y = ev[i + 4], z = ev[i + 5];
    // 14, 15: the direction comes in the next record (18, 16).
    const next = (n) => (ev[i + EVENT_STRIDE] === n ? [ev[i + EVENT_STRIDE + 3], ev[i + EVENT_STRIDE + 4], ev[i + EVENT_STRIDE + 5]] : [0, 0, 0]);
    if (t === 1) shotFired(a, b, x, y, z);
    if (t === 2 && !destroyedAt.some((d) => Math.abs(d[0] - x) + Math.abs(d[1] - y) + Math.abs(d[2] - z) < 0.03) && !unseen([x, y, z], 2)) blastFx([x, y, z], b, a);
    if (t === 3 && b > 0) hitGlow(a, b);
    if (t === 14 && !unseen([x, y, z])) plasmaImpact([x, y, z], next(18), a === 1);
    if (t === 15) struck(a, b, [x, y, z], next(16));
    if (t === 17 && !(b === 1 && (walkers.get(a)?.fade ?? 1) < 0.5)) destroyedFx(a, b);
    if (t === 4) atmos.destroyed([x, y, z], sound); // the scenery may answer (the Gullet's throat gulps)
    if (t === 6) { const line = match.text(a); ui.line(fillKeys(line, keyName)); stations?.say(line); }
    if (t === 8 && a === me) { look.yaw = 0; look.pitch = 0; look.stance = STANCE.best; modernWalk.reset(); }
    if (t === 9) finishTick ??= match.tick; // the mission's finish time (medals.js)
    if (t === 9 && !mode) announce("MISSION COMPLETE", 6); // a mode says who won itself
    if (t === 10) announce("MISSION FAILED", 6);
    if (t === 12 && chatter) {
      const words = match.said(heard++);
      panel.message(a, words);
      if (b === match.player(me).team) ui.line(`${match.playerName(a)}: ${words}`);
    }
    if (t === 13) gameEvent(a, Math.floor(b / 256), b % 256);
    // A barrage (logic::Barrage): a sub surfacing, a volley coming, where each will land.
    if (t === 20 && a === 1) warn("WARNING: NUCLEAR SUBMARINE DETECTED", 1.4);
    if (t === 20 && a === 2) warn("WARNING: MISSILE VOLLEY DETECTED\nCALCULATING IMPACT", 3); // while the zones close in
    if (t === 20 && a === 3) addZone([x, y, z], b, hudTime);
    if (t === 20 && a === 4) landed([x, y, z]);
    if (t === 21 && a > 0 && lampOf(a - 1) >= 0) blastFx([x, y, z], 0, 1.2); // a floodlight shot out
    else if (t === 21) breakFx(a, b, [x, y, z]);
    if (t === 22 && a > 0) world.breakables.get(a - 1)?.show(true);
    if (t === 23) quakeFx(a, b, [x, y, z]);
    if (t === 24) wornFx(a, b, x);
    if (t === 25 && lamps.has(a)) lamps.get(a).flash = 1;
    if (t === 19) { const who = match.rosterName(seated++); ui.line(`${a === me && (!b || match.peerOf(me) === MY_PEER) ? "You" : who} ${b ? "joined" : "left"}`); }
  }
  // Hit markers, hit directions, the kill feed (combat.js): `cur` is still the last tick's.
  combat.events(ev, EVENT_STRIDE, { hectors: cur.hectors, myId: myHectorId(), team: (id) => { const j = cur.idx.get(id); return j === undefined ? 0 : cur.ents[j + 2]; } });
}
function gameEvent(what, tm, slot) {
  const gs = match.game();
  // "You have", "Quill has": a name and a verb agree; a team is one thing ("attacks").
  const mine = match.player(me).team;
  const who = slot < 255 ? (slot === me ? "You" : match.playerName(slot)) : "Someone";
  const has = slot === me ? "have" : "has";
  const thing = mode === 1 ? "the flag" : "the bomb";
  const side = (t) => (t === mine ? "Your team" : "The enemy");
  const site = objective.siteOf(gs.item);
  if (mode === 4) return ctfEvent(what, tm, slot, gs, mine, who, has);
  const msg = {
    1: `Round ${gs.round}: ${side(tm).toLowerCase()} attacks`,
    2: `${who} ${has} ${thing}`,
    3: `${who} dropped ${thing}`,
    4: `${mode === 1 ? "The flag" : "The bomb"} is back`,
    5: `${who} planted the bomb${site ? ` at ${site.letter}` : ""}`,
    6: `${who} defused the bomb`,
    7: "The bomb went off",
    8: `${side(tm)} won the round (${gs.wins[mine]}-${gs.wins[3 - mine]})`,
    9: tm ? `${side(tm)} won the match` : "The match is a draw",
    10: "Half time: sides change",
    11: "Time is up",
  }[what];
  if (!msg) return;
  ui.line(msg);
  // A round's start and the side change are on the round's card (objective.js).
  if (what === 8 || what === 9) announce(msg, what === 9 ? 8 : 2.5);
}

// Capture the flag's lines. TAKEN, DROPPED, THROWN and CAPTURED name the team that did it;
// RETURNED names the flag's own team.
function ctfEvent(what, tm, slot, gs, mine, who, has) {
  const ours = tm === mine;
  const flag = ours ? "the enemy flag" : "your flag";
  const score = `${gs.wins[mine]}-${gs.wins[3 - mine]}`;
  const msg = {
    2: `${who} ${has} ${flag}`,
    3: `${who} dropped ${flag}`,
    4: slot < 255 ? `${who} returned ${ours ? "your flag" : "the enemy flag"}` : `${ours ? "Your flag" : "The enemy flag"} is back`,
    9: tm ? `${ours ? "Your team" : "The enemy"} won the match (${score})` : `The match is a draw (${score})`,
    11: "Time is up",
    14: `${who} captured ${flag} (${score})`,
    15: `${who} threw ${flag}`,
  }[what];
  if (!msg) return;
  ui.line(msg);
  if (what === 14) announce(msg, 2.5);
}

// ----- the things the simulation moves -----
// Shots and the small things: one pool of meshes per kind, keyed by entity id.
const glow = (hex, k) => { const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = color(hex).mul(k); m.userData.hex = hex; return m; };
// The plasma bolt: Juri Munkki's missile.dxf (Avara_C/dxf, MIT; CPlayerMissile's part 203,
// actors.js), three fins 1.25 m long, drawn from both sides in one red-orange, and spun
// 17° a frame (CPlayerMissile: MISSILESPIN), one gun's shots one way and the other's the
// other. It shines with the shot's energy as extra ambient (CAbstractMissile::MoveForward:
// extraAmbient = energy).
// The colours of the shot and of a blast's slivers, as the reference build shows them
// (brand/look/look-test/fx/avara-*).
const BOLT = new THREE.Color("rgb(255,57,0)");
// Within a few metres of the eye a bolt is its plain colour, too dim to bloom: one just out
// of your own gun would otherwise bloom into a sheet across the view.
const nearDim = smoothstep(1.5, 10, positionView.length());
// Five levels of the shot's energy (Avara units, 0 to 0.8): 1 + energy × 1.5 times the
// sliver glow.
const boltMats = [0, 1, 2, 3, 4].map((n) => {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  m.colorNode = color(BOLT).mul(nearDim.mix(0.9, (1 + (n / 4) * 0.8 * 1.5) * 1.6));
  return m;
});
const boltMat = (power) => boltMats[Math.max(0, Math.min(4, Math.round((power * 0.3 / 0.8) * 4)))];
// Ours: your own bolts in your team's colour (they were the enemy's ember red), see-through
// for their first few metres, so a shot just out of your gun doesn't hide what it's
// fired at. drawThings also draws them smaller that close.
const ownFade = smoothstep(1.2, 9, positionView.length());
const ownBoltMats = [0, 1, 2, 3, 4].map((n) => {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false });
  m.colorNode = color(new THREE.Color(teamColor(match.player(me).team))).mul(nearDim.mix(0.9, (1 + (n / 4) * 0.8 * 1.5) * 1.6));
  m.opacityNode = ownFade.mix(0.3, 1);
  return m;
});
const ownBoltMat = (power) => ownBoltMats[Math.max(0, Math.min(4, Math.round((power * 0.3 / 0.8) * 4)))];
const SPIN = (17 * Math.PI) / 180 / FRAME; // radians a second (MISSILESPIN)
// A soft round glow, for the muzzle flash.
const softGlow = (hex, k) => {
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const r = float(1).sub(uv().sub(0.5).length().mul(2)).clamp(0, 1);
  m.colorNode = color(hex).mul(k);
  m.opacityNode = r.mul(r);
  return m;
};
// The smart missile: Juri's guido.dxf in matt paint, with a flame and a smoke trail as it
// flies (missile.js).
const missiles = buildMissiles(scene, { quality });
const GOODY = ["#6fd3ff", "#ffe26f", "#c6ff6a", "#ffb04d", "#ff7ad9", "#b48cff"].map((c) => glow(c, 3));
const DRONE_SHAPE = new THREE.TetrahedronGeometry(0.6), droneGlow = new Map();
const makers = {
  // Juri's models, each the shape its Avara actor loads (actors.js).
  plasma: actors.plasma,
  grenade: actors.grenade,
  missile: () => missiles.make(),
  goody: () => actors.goody(GOODY),
  // One shape and one material a team for every drone: a drone gone frees nothing.
  drone: (tm) => new THREE.Mesh(DRONE_SHAPE, droneGlow.get(tm) ?? droneGlow.set(tm, glow(teamColor(tm), 1.5)).get(tm)),
  scout: (tm) => actors.scout(tm, teamColor(tm)),
  ufo: (tm) => actors.ufo(tm, teamColor(tm)),
  turret: (tm) => actors.guard(tm, teamColor(tm)),
};
const things = new Map(); // id -> { kind, obj }

// Doors (none on the kiln, but any level may have them): a box each, from the blocks.
// Doors and structures are the level's objects in order (entity id = index + 1), so each
// takes its own colour, and its material and shader if it names them (extras.js).
const doorMat = new THREE.MeshStandardNodeMaterial({ color: 0x5b6670, roughness: 0.5, metalness: 0.4 });
const doors = new Map();
const doorLooks = new Map(); // look key -> material
function doorMaterial(id, rgb) {
  const o = world.level.objects?.[id - 1];
  const styled = o && (o.type === "door" || o.type === "structure") && (o.material || o.shader);
  const key = styled ? JSON.stringify([o.material, o.shader, rgb]) : `plain ${rgb}`;
  if (!doorLooks.has(key)) {
    const c = new THREE.Color(rgb >>> 0);
    let m;
    if (styled) m = surfaceMaterial({ material: o.material, shader: o.shader, base: vec3(c.r, c.g, c.b), assets: new URL("./", levelUrl).href });
    else { m = doorMat.clone(); m.color = c; }
    doorLooks.set(key, m);
  }
  return doorLooks.get(key);
}
// Switches (a door with a hit signal, unstyled): the box is its lamp. Lit, its colour
// glowing, while what it drives is on (a lift running, a gate open); dark when off; a low
// steady glow when what it drives keeps no state. A white flash when shot. From the
// simulation's lamps (an_lamps) and its switch events (25).
const lamps = new Map(); // door id -> { mat, c, want, glow, flash }
let anySwitch = null;
const LAMP_WHITE = new THREE.Color(1, 1, 1);
function isSwitch(id) {
  const o = world.level.objects?.[id - 1];
  return o?.type === "door" && !!o.hit && !o.material && !o.shader;
}
function switchMaterial(id, rgb) {
  const c = new THREE.Color(rgb >>> 0), m = doorMat.clone();
  m.color = c.clone(); m.emissive = c.clone(); m.emissiveIntensity = 0;
  const old = lamps.get(id);
  lamps.set(id, { mat: m, c, want: old?.want ?? 0.4, glow: old?.glow ?? -1, flash: 0 });
  return m;
}
function updateLamps(now, dt) {
  if (!lamps.size) return;
  for (let i = 0; now && i < now.length; i += 2) {
    const L = lamps.get(now[i]);
    if (L) L.want = now[i + 1] > 0 ? 1 : now[i + 1] === 0 ? 0 : 0.4;
  }
  for (const L of lamps.values()) {
    L.glow = L.glow < 0 ? L.want : L.glow + (L.want - L.glow) * Math.min(1, dt * 10);
    L.flash = Math.max(0, L.flash - dt * 2.5);
    L.mat.color.copy(L.c).multiplyScalar(0.25 + 0.75 * L.glow).lerp(LAMP_WHITE, L.flash * 0.6);
    L.mat.emissive.copy(L.c).lerp(LAMP_WHITE, L.flash);
    L.mat.emissiveIntensity = L.glow * 1.5 + L.flash * 3;
  }
}

// Sites and the bomb, for the mode. A site is a band of yellow paint on the floor round
// its edge, lit like the floor (it was a wireframe box, whose top edges hung in the air as
// thin lines across the view).
if (mode) {
  const gs = match.game();
  const paint = new THREE.MeshStandardNodeMaterial({ color: 0xd9a632, roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const BAND = 0.35;
  for (const s of gs.sites) {
    const w = s.max[0] - s.min[0], d = s.max[2] - s.min[2];
    const rect = (hw, hd) => [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, y]) => new THREE.Vector2(x, y));
    const shape = new THREE.Shape(rect(w / 2, d / 2));
    shape.holes.push(new THREE.Path(rect(w / 2 - BAND, d / 2 - BAND).reverse()));
    const band = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), paint);
    band.position.set((s.min[0] + s.max[0]) / 2, s.min[1] + 0.012, (s.min[2] + s.max[2]) / 2);
    band.receiveShadow = true;
    band.layers.set(1); // paint on the floor: the floor's mirror skips it
    scene.add(band);
  }
}
// The bomb: a steel case with a yellow band and a lamp on top, lit like everything else
// (it was one flat dark box, which read as a hole in the picture). The lamp is dim until
// the bomb is planted, then blinks.
const bombLampOn = glow("#ff3b2f", 6), bombLampOff = glow("#5a1a12", 1);
const bomb = new THREE.Group();
{
  const steel = new THREE.MeshStandardNodeMaterial({ color: 0x59626c, roughness: 0.45, metalness: 0.5 });
  const stripe = new THREE.MeshStandardNodeMaterial({ color: 0xd9a632, roughness: 0.6, metalness: 0 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.42, 0.6).translate(0, 0.21, 0), steel);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.1, 0.62).translate(0, 0.21, 0), stripe);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.1, 10).translate(0, 0.47, 0), bombLampOff);
  for (const m of [body, belt, lamp]) { m.castShadow = m.receiveShadow = true; bomb.add(m); }
  bomb.userData.lamp = lamp;
}
bomb.visible = false;
scene.add(bomb);
// Capture the flag: both flags and both goals (ctf.js).
const ctfWorld = mode === 4 ? buildCtfWorld(scene, match.game(), teamColor) : null;
// Hold the flag: the one flag, and its beam while it lies loose (holdflag.js).
const holdFlag = mode === 1 ? buildHoldFlag(scene) : null;

// Your own head and armed weapon, in view, where Avara's head part carries them: the guns
// at (±0.25, 0, 0.75), the grenade at (0, -0.2, 0.95) and the missile at (0, 0.45, 0.6) in
// the head's frame, which sits 0.25 below the eye (Avara's viewOffset).
const cockpit = new THREE.Group();
camera.add(cockpit);
// The head is your walker's own: Avara's hull at its own size (walker.js, only the head
// drawn, from Avara's 0.1 m), turned to face down -z. The eye is inside the canopy, and
// what shows from there is what Avara shows: the hull's pods in the bottom corners of the
// view with the ends of the gun tubes inside them; the middle is open. They turn and
// pitch with the view.
// The hull you are in (`myHull`, what the cockpit and the visor show), and the one you
// come back in: while you're dead, 1, 2 and 3 choose light, medium or heavy (chooseHull).
let myHull = HULLS[q.get("hull")] ?? 0;
// The hulls this level lets you pick (its game.hulls, default all three; the sim keeps to
// them too, GameDef::allowed_hull).
const allowedHulls = (() => { const n = JSON.parse(levelText).game?.hulls; return Array.isArray(n) ? [0, 1, 2].filter((i) => n.includes(["light", "medium", "heavy"][i])) : [0, 1, 2]; })();
if (!allowedHulls.includes(myHull)) myHull = allowedHulls[0];
let nextHull = myHull;
let gunWalker = createWalker({ team: mode ? (match.player(me).team === 2 ? 2 : 1) : 1, hull: myHull, cockpit: true });
const gunRig = new THREE.Group();
let eyeUp = gunWalker.mounts.eye.y;
gunRig.position.set(0, -eyeUp, 0);
gunRig.rotation.y = Math.PI;
gunRig.add(gunWalker.object);
cockpit.add(gunRig);
/** The hull your next walker gets (Match.setHull: from the next spawn). */
function chooseHull(hull) {
  if (hull === nextHull || !allowedHulls.includes(hull)) return;
  nextHull = hull;
  // Over the relay it's a command, stamped and sent like the inputs: every peer must agree.
  if (net) net.hull(match, hull); else match.setHull(me, hull);
}
/** You came back in another hull: its head, guns and pods in view, and their muzzles. */
function cockpitHull(hull) {
  if (hull === myHull) return;
  myHull = hull;
  gunRig.remove(gunWalker.object);
  gunWalker.dispose?.();
  gunWalker = createWalker({ team: mode ? (match.player(me).team === 2 ? 2 : 1) : 1, hull, cockpit: true });
  eyeUp = gunWalker.mounts.eye.y;
  gunRig.position.set(0, -eyeUp, 0);
  gunRig.add(gunWalker.object);
  gunWalker.mounts.muzzles.forEach((m, i) => {
    if (!muzzleAt[i]) return;
    muzzleAt[i].set(-m.x, m.y - eyeUp, -m.z);
    muzzleFlashes[i].position.copy(muzzleAt[i]).add(new THREE.Vector3(0, 0, -0.03));
  });
}
const restLegs = { head: [0, 0, 0], planted: [true, true], hips: [[0.2, -0.5, 0], [-0.2, -0.5, 0]], knees: [[0.2, -1, 0.3], [-0.2, -1, 0.3]], feet: [[0.2, -1.6, 0], [-0.2, -1.6, 0]] };
// The ends of the tubes in the camera's frame, and a flash at one when you fire.
const muzzleAt = gunWalker.mounts.muzzles.map((m) => new THREE.Vector3(-m.x, m.y - eyeUp, -m.z));
const flashMat = softGlow("#cfe9ff", 6), flashCoreMat = softGlow("#ffffff", 10);
const muzzleFlashes = muzzleAt.map((p) => {
  const g = new THREE.Group();
  g.add(new THREE.Sprite(flashMat), new THREE.Sprite(flashCoreMat));
  g.children[1].scale.setScalar(0.45);
  g.position.copy(p).add(new THREE.Vector3(0, 0, -0.03));
  g.visible = false;
  g.userData.age = 1;
  cockpit.add(g);
  return g;
});
const FLASH_LIFE = 0.09;
const births = []; // where this tick's shots left their guns: [x, y, z, yours]
const _ev = new THREE.Vector3();
function shotFired(owner, weapon, x, y, z) {
  if (weapon === 0) births.push([x, y, z, owner === match.player(me).hector]);
  if (weapon !== 0 || owner !== match.player(me).hector || chase || freeCam) return;
  // Which gun: the one on the shot's side of the view.
  _ev.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  const f = muzzleFlashes[(_ev.x < 0) === (muzzleAt[0].x < 0) ? 0 : 1];
  f.userData.age = 0;
}
function ageMuzzleFlashes(dt) {
  for (const f of muzzleFlashes) {
    f.userData.age += dt;
    const k = f.userData.age / FLASH_LIFE;
    f.visible = k < 1 && gunRig.visible;
    if (f.visible) f.scale.setScalar(0.07 + 0.08 * k).multiplyScalar(1 - k * 0.5);
  }
}
// The armed missile in view is the one the walkers carry (guido.dxf, matt, its thrusters
// dark: no flame or smoke until it flies), over Avara's mount but at a quarter of its size,
// a little further out and higher: at its own size its wings came within 0.3 m of the eye
// and filled the top of the view. Now its nose and wings show at the top edge.
const myGrenade = makers.grenade(), myMissile = missiles.cockpit();
myMissile.scale.setScalar(0.25);
myGrenade.scale.setScalar(0.25); // grenade.dxf at its own size filled the view
myGrenade.position.set(0, -0.2 - 0.25, -0.95);
myMissile.position.set(0, 0.45 - 0.25 + 0.1, -0.8);
myMissile.rotation.y = Math.PI; // its nose forward
cockpit.add(myGrenade, myMissile);
cockpit.traverse((o) => { o.layers.set(1); o.castShadow = false; });
myGrenade.visible = myMissile.visible = false;

// ----- the HECTORs -----
const walkers = new Map(); // HECTOR id -> { walker, gait, drawn }
const lerp = (a, b, k) => a + (b - a) * k;
const lerpAngle = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const lerpTurns = (a, b, k) => { let d = b - a; d -= Math.round(d); return a + d * k; };
// What is drawn of a HECTOR's head and height follows the simulation's, but no faster
// than these, a second: the head's turn, its pitch, and the hips' rise or fall. A hand
// is slower than all three (Avara's mouse turns the head 1/16 of a degree a pixel, so 540
// degrees is 8,640 pixels), so a person's walker is drawn as it is. A bot sets its head and
// its stance outright: its dance moves are square waves (70 degrees of turn, or 0.64 m of
// stance, from one tick to the next), and a late packet will do the same. Those are drawn
// as quick moves, not as jumps from one pose to another.
const DRAW_TURN = 540 * DEG, DRAW_NOD = 240 * DEG, DRAW_LIFT = 8;
const toward = (a, b, most) => a + clamp(b - a, -most, most);

// Hull limits are constant. Read them once per hull to avoid running the HUD's
// sight rays for every remote player. The lightweight roster carries live charge.
const gunLimits = new Map();
// Another player's hull that a rollback moved (their real input came late and wasn't the
// guess) is eased to where it is rather than jumped there: the jump is kept as an offset
// that fades by half every EASE_HALF seconds. A jump past EASE_SNAP metres (a respawn) is shown.
const EASE_HALF = 0.06, EASE_SNAP = 6;
function easeCorrections(dt) {
  const fade = Math.pow(0.5, dt / EASE_HALF);
  for (const w of walkers.values()) if (w.off) { w.off[0] *= fade; w.off[1] *= fade; w.off[2] *= fade; }
  if (!match.net) return;
  for (const [id, dx, dy, dz] of match.netCorrections()) {
    const w = walkers.get(id);
    if (!w) continue;
    const o = (w.off ??= [0, 0, 0]);
    o[0] -= dx; o[1] -= dy; o[2] -= dz;
    if (Math.hypot(o[0], o[1], o[2]) > EASE_SNAP) o.fill(0);
  }
}
// Spawn protection, seen from outside: a shell of light round a walker weapons can't hurt
// yet (the owner: it should be obvious who can't be hurt). Brightest at its rim, with bands
// running up it, in its livery's glow; it flickers through its last second, then is gone.
// It fades with the walker where the walker is faded out (fairFade), never giving it away.
const SHIELD_GEO = new THREE.SphereGeometry(1, 32, 20);
const SHIELD_FLICKER = 60; // ticks: the last second
function shieldOf(w, team) {
  if (w.shield) return w.shield;
  const strength = uniform(0);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const rim = float(1).sub(abs(dot(normalize(normalView), positionViewDirection))).pow(2.2);
  const bands = smoothstep(0.75, 1, sin(positionWorld.y.mul(10).sub(T.mul(5))));
  m.colorNode = color(TEAMS[team]?.glow ?? TEAMS[1].glow).mul(rim.mul(1.5).add(bands.mul(rim.add(0.2)).mul(0.6)).add(0.05)).mul(strength);
  const mesh = new THREE.Mesh(SHIELD_GEO, m);
  mesh.renderOrder = 7;
  mesh.visible = false;
  scene.add(mesh);
  return (w.shield = { mesh, strength, dispose: () => { scene.remove(mesh); m.dispose(); } });
}
function drawShield(w, h, g, at) {
  const on = h.protect > 0;
  if (!on && !w.shield) return;
  const s = shieldOf(w, livery(h));
  const flicker = h.protect < SHIELD_FLICKER ? (Math.floor(hudTime * 14) % 2 ? 0.25 : 1) : 1;
  const k = on ? flicker * (w.fade ?? 1) : 0;
  s.strength.value = k;
  s.mesh.visible = k > 0.01;
  if (!s.mesh.visible) return;
  const top = g.head[1] + 0.5, bottom = Number.isFinite(g.groundY) ? Math.min(g.groundY, top - 1.5) : top - 2.6; // in the air: no ground under it
  const ry = Math.max(1.2, (top - bottom) / 2 + 0.25);
  s.mesh.position.set(at[0], (top + bottom) / 2, at[1]);
  s.mesh.scale.set(Math.max(1.3, ry * 0.85), ry, Math.max(1.3, ry * 0.85));
}
function drawHectors(prev, cur, k, dt) {
  easeCorrections(dt);
  const seen = new Set();
  for (const h of cur.hectors.values()) {
    if (h.slot === me && !chase && !freeCam && !viewingThird() && !shoulderOn() && !outView()) continue;
    seen.add(h.id);
    let w = walkers.get(h.id);
    if (!w) {
      w = { walker: createWalker({ team: livery(h), hull: h.hull }), gait: new Gait(walkerDims(h.hull)), drawn: null };
      scene.add(w.walker.object);
      walkers.set(h.id, w);
    }
    const p = prev.hectors.get(h.id) ?? h;
    const heading = lerpAngle(p.heading, h.heading, k);
    // The head's turn is relative to the legs and within 120 degrees either way, so it is
    // blended as a plain number: the short way round from one stop to the other would
    // carry the head through the back, where the neck never goes.
    const yaw = lerp(p.headYaw, h.headYaw, k), pitch = lerp(p.pitch, h.pitch, k);
    const elevation = lerp(p.elevation, h.elevation, k), headHeight = lerp(p.headHeight, h.headHeight, k);
    const d = (w.drawn ??= { yaw, pitch, elevation });
    d.yaw = toward(d.yaw, yaw, DRAW_TURN * dt);
    d.pitch = toward(d.pitch, pitch, DRAW_NOD * dt);
    d.elevation = toward(d.elevation, elevation, DRAW_LIFT * dt);
    // Our own hull isn't eased: what we see from it must be where it is.
    const o = h.slot === me || !w.off ? [0, 0, 0] : w.off;
    const g = w.gait.step({
      x: lerp(p.x, h.x, k) + o[0], y: lerp(p.ly, h.ly, k) + o[1], z: lerp(p.z, h.z, k) + o[2], heading, pitch: d.pitch,
      // The hips' height is the elevation plus a centimetre a degree the head looks down (gait.js).
      stance: h.stance, elevation: d.elevation, headHeight: headHeight + (d.elevation - elevation) - ((d.pitch - pitch) / DEG) * 0.01,
      distance: h.distance, headChange: h.headChange, phase: lerpTurns(p.phase, h.phase, k), dt,
      // The sim's feet, between ticks.
      legs: h.legs?.map((l, i) => ({ at: l.at.map((v, j) => lerp(p.legs?.[i]?.at[j] ?? v, v, k) + o[j]), planted: l.planted })),
    }, ground);
    w.slot = h.slot;
    if (w.chargeTick !== cur.tick) {
      w.chargeTick = cur.tick;
      w.charge = null;
      if (h.slot === me) w.charge = cur.hud;
      else if (Math.hypot(h.x - camera.position.x, h.z - camera.position.z) < LOOK.EDGE_FAR[1] + 1) {
        if (!gunLimits.has(h.hull)) {
          const { activeGun, fullGun } = match.hud(h.slot);
          if (activeGun > 0) gunLimits.set(h.hull, { activeGun, fullGun });
        }
        w.charge = { ...gunLimits.get(h.hull), guns: match.player(h.slot).guns };
      }
    }
    w.walker.update(g, heading, dt, { charge: w.charge, armed: { grenade: h.armed === 1, missile: h.armed === 2 }, look: { yaw: d.yaw, pitch: d.pitch } });
    fairFade(w, h, dt);
    drawShield(w, h, g, [lerp(p.x, h.x, k) + o[0], lerp(p.z, h.z, k) + o[2]]);
  }
  for (const [id, w] of walkers) if (!seen.has(id)) { w.walker.dispose(); w.shield?.dispose(); walkers.delete(id); }
}

function drawThings(prev, cur, k, t) {
  const e = cur.ents, pe = prev.ents, seen = new Set();
  for (let i = 0; i < e.length; i += RENDER_STRIDE) {
    const kind = KIND[e[i + 1]];
    if (!makers[kind]) continue;
    const id = e[i], tm = e[i + 2];
    if (kind === "goody" && !e[i + 13]) continue;
    seen.add(id);
    let th = things.get(id);
    // Rolled back and played again (a networked match), an id can come back as another thing.
    if (th && th.kind !== kind) { th.obj.removeFromParent(); things.delete(id); th = null; }
    if (!th) {
      th = { kind, obj: makers[kind](tm) };
      scene.add(th.obj);
      things.set(id, th);
      if (kind === "plasma") {
        // Where it left the gun: this tick's nearest shot.
        let best = null, bd = 16;
        for (const b of births) { const d = (b[0] - e[i + 3]) ** 2 + (b[1] - e[i + 4]) ** 2 + (b[2] - e[i + 5]) ** 2; if (d < bd) { bd = d; best = b; } }
        th.birth = new THREE.Vector3(...(best ?? [e[i + 3], e[i + 4], e[i + 5]]));
        th.mine = !!best?.[3];
        th.born = t;
        th.spin = id % 2 ? SPIN : -SPIN;
      }
    }
    const j = prev.idx.get(id);
    const a = j !== undefined ? j : i, src = j !== undefined ? pe : e;
    // A shot new this tick is drawn from where it left the gun.
    const x0 = j === undefined && th.birth ? th.birth.x : src[a + 3], y0 = j === undefined && th.birth ? th.birth.y : src[a + 4], z0 = j === undefined && th.birth ? th.birth.z : src[a + 5];
    const x = lerp(x0, e[i + 3], k), y = lerp(y0, e[i + 4], k), z = lerp(z0, e[i + 5], k);
    th.obj.position.set(x, y, z);
    // Your own scout, while you look out of it, isn't drawn round the camera.
    if (kind === "scout") th.obj.visible = !((flying || viewingThird()) && id === cur.scout.id);
    if (kind === "goody") {
      th.obj.material = GOODY[e[i + 12]] ?? GOODY[0];
      th.obj.position.y += 0.9 + Math.sin(t * 2 + id) * 0.12;
      th.obj.rotation.set(0, t * 1.4 + id, 0);
    } else {
      th.obj.rotation.set(-lerp(src[a + 7], e[i + 7], k), lerpAngle(src[a + 6], e[i + 6], k), kind === "plasma" ? (t - th.born) * th.spin : 0, "YXZ");
    }
    if (kind === "plasma") {
      th.obj.material = th.mine ? ownBoltMat(e[i + 12]) : boltMat(e[i + 12]);
      th.power = e[i + 12];
      // The bolt never reaches back past the muzzle it left.
      const flown = th.birth.distanceTo(th.obj.position);
      // Your own is drawn small for its first metres (a quarter its size at the muzzle):
      // a metre from the eye, full size, it covered a quarter of the view.
      const near = th.mine ? clamp((th.obj.position.distanceTo(camera.position) - 1) / 8, 0.25, 1) : 1;
      th.obj.scale.set(near, near, Math.max(0.05, Math.min(1, (2 * flown) / 1.25)) * near);
    }
    if (kind === "plasma" || kind === "grenade" || kind === "missile") fairThing(th, id, tm);
  }
  births.length = 0;
  for (const [id, th] of things) if (!seen.has(id)) { th.obj.removeFromParent(); things.delete(id); }
}

// Crates by their entity id: each takes the next of level.js's crates (built in the level's
// order, as their ids were given) the first time it's seen. A crate that's gone (eaten by a
// kill zone) is hidden, and shown again when it comes back with the same id.
const crateOf = new Map();
let crateNext = 0;
const moverById = new Map(world.movers.map((m) => [m.id, m]));
const crateById = new Map(world.crates.map((c) => [c.id, c]));

// ----- things with hit points (the simulation's `breakable`) -----
// A solid, crate, door or mover that breaks shatters into its own triangles (as an actor
// does) and is gone; with a respawn it comes back. What is drawn follows the simulation's
// list of broken solids every tick (`brokenNow`), so a rollback or a late join shows the
// truth; the shatter itself comes from the event.
function brokenNow(list) {
  const now = new Set(list);
  for (const [si, b] of world.breakables) b.show(!now.has(si));
}
// A block breaks into more pieces than an actor (CAbstractActor's 12), as it is bigger.
const BLOCK_SLIVERS = { counts: [18, 10, 3], lives: [14, 16, 18] };
// A quake (the sim's quake object: a drilling rig's shock) went off at `at` with `power`
// (m/s) for `seconds`: the camera shakes, the whole structure judders a few centimetres
// (the level and the rig under it; the walkers are thrown by the simulation itself), a
// deep rumble, and its derrick slams down.
let quakeShake = null;
function quakeFx(power, seconds, at) {
  const eye = camera.position;
  const d = Math.hypot(at[0] - eye.x, at[1] - eye.y, at[2] - eye.z);
  impacts.rumble(Math.min(1, 0.4 + power / 8) / (1 + (d / 70) ** 2), seconds);
  quakeShake = { end: performance.now() / 1000 + seconds, amp: 0.025 + 0.01 * Math.min(power, 6) };
  sound.play("rumble", { def: { id: "name:synth:rumble" }, pos: at, vol: 60, why: "a quake" });
  atmos.quake(at, match.tick * TICK);
}
function quakeJitter() {
  if (!quakeShake) return;
  const left = quakeShake.end - performance.now() / 1000;
  if (left <= 0 || photo) { world.group.position.set(0, 0, 0); atmos.rig.position.set(0, 0, 0); quakeShake = null; return; }
  const a = quakeShake.amp * Math.min(1, left / 0.4);
  const j = () => (Math.random() - 0.5) * 2 * a;
  world.group.position.set(j(), j() * 0.6, j());
  atmos.rig.position.copy(world.group.position);
}
// A thing with hit points that is hit and holds (event 24) flashes: an additive copy of its
// own surface laid over it, white while it is sound, turning orange and then red as it
// wears down, gone in under a third of a second. A small pool, reused; the oldest goes first.
const WORN_LIFE = 0.3;
const wornPool = Array.from({ length: 12 }, () => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  return { m, meshes: [], born: -1, k: 0 };
});
let wornNext = 0;
const _wornHot = new THREE.Color(1, 0.95, 0.85), _wornWarm = new THREE.Color(1, 0.55, 0.15), _wornRed = new THREE.Color(1, 0.12, 0.05);
function wornFx(solid, id, left) {
  const b = solid > 0 ? world.breakables.get(solid - 1) : null;
  const obj = b ? b.mesh : (doors.get(id) ?? moverById.get(id)?.mesh ?? crateOf.get(id)?.mesh ?? crateById.get(id)?.mesh);
  if (!obj?.visible) return;
  const f = wornPool[wornNext++ % wornPool.length];
  for (const o of f.meshes) o.removeFromParent();
  f.meshes = [];
  obj.traverse((c) => {
    if (!c.isMesh || c.userData.wornFlash) return;
    const o = new THREE.Mesh(c.geometry, f.m);
    o.userData.wornFlash = true;
    o.renderOrder = 5;
    c.add(o);
    f.meshes.push(o);
  });
  const k = Math.max(0, Math.min(1, left));
  f.m.color.copy(k > 0.5 ? _wornWarm.clone().lerp(_wornHot, (k - 0.5) * 2) : _wornRed.clone().lerp(_wornWarm, k * 2)).multiplyScalar(1.15 + 0.75 * (1 - k)); // brighter the nearer it is to breaking
  f.k = 1;
  f.born = performance.now() / 1000;
}
function wornUpdate() {
  const now = performance.now() / 1000;
  for (const f of wornPool) {
    if (f.born < 0) continue;
    const a = (now - f.born) / WORN_LIFE;
    if (a >= 1) { for (const o of f.meshes) o.removeFromParent(); f.meshes = []; f.born = -1; continue; }
    f.m.opacity = f.k * (1 - a) ** 1.5;
  }
}
function breakFx(solid, id, at) {
  const b = solid > 0 ? world.breakables.get(solid - 1) : null;
  const obj = b ? b.mesh : (doors.get(id) ?? moverById.get(id)?.mesh ?? crateOf.get(id)?.mesh ?? crateById.get(id)?.mesh);
  if (obj?.visible && !unseen(at, 8)) {
    // The pieces are the thing's own colour: a level's boxes carry theirs per vertex.
    const tint = b?.src.color ?? obj.material?.userData?.hex;
    const look = (m) => {
      const c = tint ? new THREE.Color(tint) : m.material.color ?? new THREE.Color(0.5, 0.5, 0.5);
      return { color: c.toArray(), emissive: [c.r * 0.15, c.g * 0.15, c.b * 0.15] };
    };
    fx.shatter(meshSource(obj, look), { ...BLOCK_SLIVERS, camera });
  }
  if (b) b.show(false);
  else if (obj) obj.visible = false;
}
function drawBlocks(prev, cur, k) {
  const b = cur.blocks, pb = prev.blocks.length === b.length ? prev.blocks : b;
  const order = { 1: [], 2: [] };
  const firsts = new Map(), doorsSeen = new Set();
  for (let i = 0; i < b.length; i += BLOCK_STRIDE) {
    const kind = b[i + 7], id = b[i + 8];
    const min = [lerp(pb[i], b[i], k), lerp(pb[i + 1], b[i + 1], k), lerp(pb[i + 2], b[i + 2], k)];
    const max = [lerp(pb[i + 3], b[i + 3], k), lerp(pb[i + 4], b[i + 4], k), lerp(pb[i + 5], b[i + 5], k)];
    if (kind === 0) {
      let d = doors.get(id);
      if (!d) { d = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), isSwitch(id) ? switchMaterial(id, b[i + 6]) : doorMaterial(id, b[i + 6])); d.castShadow = d.receiveShadow = !d.material.transparent; scene.add(d); doors.set(id, d); }
      doorsSeen.add(id);
      d.position.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
      d.scale.set(Math.max(0.01, max[0] - min[0]), Math.max(0.01, max[1] - min[1]), Math.max(0.01, max[2] - min[2]));
      continue;
    }
    if (firsts.has(id) || !order[kind]) continue; // a mover's first box places it
    firsts.set(id, true);
    order[kind].push({ min, max, id });
  }
  // A box gone from the blocks (a structure shot down) goes from the scene.
  for (const [id, d] of doors) if (!doorsSeen.has(id)) { d.removeFromParent(); doors.delete(id); }
  // Movers and crates by their ids (a level's object has its place + 1); one that is gone
  // (broken: the simulation's `breakable`) is hidden until it is back.
  const moversSeen = new Set();
  order[1].forEach(({ min, id }, n) => {
    const mv = moverById.get(id) ?? world.movers[n];
    if (!mv) return;
    moversSeen.add(mv);
    mv.show?.(true);
    const f = mv.first;
    mv.place([min[0] - (f.x - f.w / 2), min[1] - (f.y ?? 0), min[2] - (f.z - f.d / 2)]);
  });
  for (const mv of world.movers) if (!moversSeen.has(mv)) mv.show?.(false);
  const cratesSeen = new Set();
  for (const { min, max, id } of order[2]) {
    let c = crateOf.get(id);
    if (!c) { c = crateById.get(id) ?? world.crates[crateNext++]; if (!c) continue; crateOf.set(id, c); }
    cratesSeen.add(id);
    c.show(true);
    c.place((min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2);
  }
  for (const [id, c] of crateOf) if (!cratesSeen.has(id)) c.show(false);
}

// ----- effects: Avara's, from its C (shatter.js; docs/DESIGN.md "Shatter") -----
// Original slivers and shattering accompany the renderer's blast effects.
const fx = createShatter(scene, { ground: (x, z, y) => ground(x, z, y + 0.3, 1e6) ?? 0 });
const impacts = createImpacts(scene, { frozen: levelLook.scenery === "frozen" }); // fireball, ring, smoke, scorch, shake
// Slivers shine in their own colour: this much emission for Avara's +0.5 extra ambient.
const SLIVER_GLOW = 1.6;
const lin = (hex, k = SLIVER_GLOW) => { const c = new THREE.Color(hex); return { color: [0, 0, 0], emissive: [c.r * k, c.g * k, c.b * k] }; };
// The bolt's colour, and a blast's: CWeapon::Explode colours its 15 slivers from the
// smart sight, which shows red-orange and yellow.
const BOLT_SLIVERS = [lin(BOLT)];
const BLAST_SLIVERS = [lin(BOLT), lin("rgb(255,255,0)")];
// The weapons' sizes (their bigRadius), for CWeapon::Explode's spread: the grenade's from
// Juri's grenade.dxf and guido.dxf (the smart missile, CSmart's part 802: the furthest
// corner from its origin is the nose's tip).
const WEAPON_RADIUS = { 3: 0.224, 4: 0.529 };
const UP = [0, 1, 0];

/** CWeapon::Explode, or any blast: the weapon breaks (Blast, its own 4 slivers), then 15
 *  slivers in the blast's colours fly every way at twice the blast's power. `size` is the
 *  event's (half the blast's reach, 2√power). */
function blastFx(at, by, size) {
  const power = Math.min(16, (size * size) / 4);
  const want = by === 3 ? "grenade" : by === 4 ? "missile" : null;
  let best = null, bd = 9;
  if (want) for (const th of things.values()) {
    if (th.kind !== want) continue;
    const d = th.obj.position.distanceToSquared(_fxv.set(...at));
    if (d < bd) { bd = d; best = th; }
  }
  if (best) fx.shatter(meshSource(best.obj, piecesLook), { ...SLIVERS.weapon, camera });
  fx.burst(at, UP, { n: 15, scale: (WEAPON_RADIUS[by] ?? 0.3) / 4, speed: 2 * power, spread: 160, life: 20, size: 0, palette: BLAST_SLIVERS, camera });
  const floor = ground(at[0], at[2], at[1] + 0.5, 1e6) ?? 0;
  impacts.blast(at, power, floor, camera.position, want);
  if (levelLook.scenery === "frozen") {
    // On the ice: the blast lights the ice round it, and near the ground throws up ice:
    // shards, a few big chunks, and a spray of chips (from just above the ice, so none
    // start under it).
    iceBlasts.push({ at, age: 0, life: 0.35 + power * 0.03, reach: 30 + power * 30 });
    if (at[1] - floor < 2.5) {
      const from = [at[0], Math.max(at[1], floor + 0.15), at[2]];
      fx.burst(from, UP, { n: 18 + Math.round(power * 4), scale: 0.6, speed: 3 + power * 0.9, spread: 75, life: 60, size: 1, palette: ICE_SLIVERS, camera });
      fx.burst(from, UP, { n: 4 + Math.round(power * 1.5), scale: 1.1, speed: 2 + power * 0.6, spread: 60, life: 70, size: 2, palette: ICE_SLIVERS, camera });
      fx.burst(from, UP, { n: 14 + Math.round(power * 2), scale: 0.25, speed: 5 + power * 1.3, spread: 35, life: 45, size: 0, palette: ICE_SLIVERS, camera });
    }
  }
}
// ----- a frozen lake ("scenery": "frozen"): ice that takes the light of missiles and blasts -----
const ICE_SLIVERS = [{ color: [0.78, 0.9, 0.98], emissive: [0.12, 0.17, 0.22] }, { color: [0.95, 0.98, 1], emissive: [0.2, 0.22, 0.25] }, { color: [0.45, 0.7, 0.88], emissive: [0.06, 0.12, 0.18] }];
const iceBlasts = [];
let iceSub, iceSubWas = null;
const BLAST_LIGHT = new THREE.Color(1, 0.62, 0.28), MOTOR_LIGHT = new THREE.Color(1, 0.5, 0.18);
/** Each frame on a frozen level: the blasts and missile motors the ice shows (FLASH), and
 *  the ice thrown up where the lake's sub breaks through. */
function iceFrame(dt) {
  let n = 0;
  for (let i = iceBlasts.length - 1; i >= 0; i--) {
    const b = iceBlasts[i];
    b.age += dt;
    if (b.age >= b.life) { iceBlasts.splice(i, 1); continue; }
    if (n >= MAX_FLASHES) continue;
    const k = 1 - b.age / b.life;
    FLASH.at[n].value.set(b.at[0], b.at[1] + 1, b.at[2], b.reach * k * k);
    FLASH.color[n].value.copy(BLAST_LIGHT).multiplyScalar(1.6);
    n++;
  }
  for (const th of things.values()) {
    if (n >= MAX_FLASHES) break;
    if (th.kind !== "missile" || !th.obj.visible) continue;
    const p = th.obj.position;
    FLASH.at[n].value.set(p.x, p.y, p.z, 14);
    FLASH.color[n].value.copy(MOTOR_LIGHT);
    n++;
  }
  for (; n < MAX_FLASHES; n++) FLASH.at[n].value.w = 0;
  // The sub: when its deck comes up through the ice, ice flies off it all along the hull.
  if (iceSub === undefined) { iceSub = null; scene.traverse((o) => { if (o.userData.mover?.name === "sub") iceSub = o; }); }
  if (iceSub && still === null) {
    const spec = iceSub.userData.mover, hull = spec.boxes[0];
    const top = iceSub.position.y + (hull.y ?? 0) + hull.h;
    if (iceSubWas !== null && iceSubWas < 0 && top >= 0) {
      for (let i = -2; i <= 2; i++) {
        const at = [iceSub.position.x + hull.x + (i * hull.w) / 5, 0.3, iceSub.position.z + hull.z];
        fx.burst(at, UP, { n: 14, scale: 0.45, speed: 5, spread: 55, life: 60, size: 0, palette: ICE_SLIVERS, camera });
      }
    }
    iceSubWas = top;
  }
}
const _fxv = new THREE.Vector3();
// A thing's pieces: its dark shell lit, its glowing parts in their own colours.
const piecesLook = (m) => (m.material.userData.hex ? lin(m.material.userData.hex) : { color: [0.03, 0.03, 0.035], emissive: [0, 0, 0] });

/** CAbstractMissile::FireSlivers: a bolt that strikes something throws 8 slivers back the
 *  way it came, within 100°; one that strikes the ground skims 3 on, within 15°. */
function plasmaImpact(at, dir, onGround) {
  if (onGround) fx.burst(at, [dir[0], -dir[1], dir[2]], { n: 3, scale: 0.2, speed: 3, spread: 15, life: 15, palette: BOLT_SLIVERS, camera });
  else fx.burst(at, [-dir[0], -dir[1], -dir[2]], { n: 8, scale: 0.2, speed: 3, spread: 100, life: 15, palette: BOLT_SLIVERS, camera });
}
/** A weapon reached a target: a bolt's slivers (a blast's were thrown at its centre). The
 *  last 64 hits on you are kept, for tests (lookDebug.hitLog). */
const hitLog = [];
function struck(target, weapon, at, dir) {
  if (weapon === 0 && !unseen(at)) plasmaImpact(at, dir, false);
  if (target === myHectorId()) { hitLog.push({ tick: match.tick, weapon, at, dir }); if (hitLog.length > 64) hitLog.shift(); }
}
/** The other HECTOR nearest world point p, within `within` metres, or null. */
function hectorNear(p, within) {
  let best = null, bestD = within;
  for (const o of cur.hectors.values()) {
    if (o.slot === me) continue;
    const d = Math.hypot(o.x - p.x, o.y + o.eye * 0.6 - p.y, o.z - p.z);
    if (d < bestD) { bestD = d; best = o; }
  }
  return best;
}
const myHectorId = () => { for (const h of cur.hectors.values()) if (h.slot === me) return h.id; return -1; };

// CGlowActors: a hit adds twice its energy (Avara units) to the actor's glow, at most 1.8;
// each frame the glow loses half; the parts shine with twice the glow as extra ambient.
const glows = new Map(); // HECTOR id -> glow
function hitGlow(target, amount) {
  if (!cur.hectors.has(target)) return;
  glows.set(target, Math.min(1.8, (glows.get(target) ?? 0) + 2 * amount * 0.3));
}
// Avara's own hull parts fill the bottom corners of its view, and glow when you're hit
// (they're drawn from 0.1 m: CWalkerActor.c:56-57). So do ours: the head in the cockpit
// is your walker's, and glows by the same rule as everyone's.
function ageGlows(dt) {
  const k = Math.pow(0.5, dt / FRAME), mine = myHectorId();
  let myGlow = 0;
  for (const [id, g] of glows) {
    const w = walkers.get(id);
    if (id === mine) myGlow = g;
    if (w) w.walker.setGlow(2 * g);
    if (g * k < 0.004) { glows.delete(id); w?.walker.setGlow(0); }
    else glows.set(id, g * k);
  }
  // Your own: the head and guns in view are your walker's parts, and glow with it.
  gunWalker.setGlow(2 * myGlow);
}

/** Something was destroyed (CAbstractActor::WasDestroyed -> Blast): it shatters. */
function destroyedFx(id, kind) {
  if (kind === 1) {
    // Lost to the sea (the ocean scenery's kill zone): no blast and no pieces, just gone
    // under; the sea's splash is the effect (atmosphere.js).
    const lost = cur.hectors.get(id);
    if (levelLook.scenery === "ocean" && lost && lost.ly < SEA_DEATH) {
      const w = walkers.get(id);
      if (w) w.walker.object.visible = false;
      glows.delete(id);
      return;
    }
    let src = null;
    const w = walkers.get(id);
    if (w) {
      src = w.walker.shatterSource();
      w.walker.object.visible = false;
    } else {
      // Your own, unseen from inside: stand one up where you were, break it, let it go.
      const h = cur.hectors.get(id);
      if (!h) return;
      const tmp = createWalker({ team: livery(h), hull: h.hull });
      const g = new Gait(walkerDims(h.hull)).step({ x: h.x, y: h.ly, z: h.z, heading: h.heading, pitch: h.pitch, stance: h.stance, elevation: h.elevation, headHeight: h.headHeight, distance: h.distance, headChange: h.headChange, phase: h.phase, legs: h.legs, dt: 0 }, ground);
      tmp.update(g, h.heading, 0, { look: { yaw: h.headYaw, pitch: h.pitch } });
      src = tmp.shatterSource();
      tmp.dispose();
    }
    glows.delete(id);
    fx.shatter(src, { ...SLIVERS.hector, camera });
    return;
  }
  const th = things.get(id);
  if (!th) return;
  const counts = kind === 5 ? SLIVERS.ufo : kind === 6 ? SLIVERS.guard : SLIVERS.actor;
  fx.shatter(meshSource(th.obj, piecesLook), { ...counts, camera });
  th.obj.visible = false;
}

// ----- sound (sound.js) -----
// Avara's own samples, played the way Avara played them (web/sound.js). sound.tick reads
// each tick's events and entities; sound.frame hears from the camera and takes footsteps
// from the legs drawn this frame; the level's "ambience" and "sounds" play from the level
// file. Starts on the first click; the mute key (M) mutes; the menu sets the volumes
// (&vol=0..1 overrides the master); &nosound.
const sound = createSound({ match, me, walkers, ground, dims: walkerDims, level: JSON.parse(levelText), assets: new URL("./", levelUrl), q: still === null ? q : new URLSearchParams("nosound") });
atmos.hear(sound); // the drill's whine and the flares' roar (atmosphere.js)
sound.setVolume(settings.get("master"), settings.get("effects"), settings.get("music"));
window.soundDebug = sound;
// ----- end sound -----

// ----- the menu (menu.js): the start screen, Esc, settings and keys -----
// The match is local, against bots, so the menu holds it: no ticks run (and no sound
// plays) while it's open, from the start screen until a match starts and from Esc until Resume.
// ?play, ?still, ?bench and ?cam start without it.
// Every match from the menu is played over the relay, with the lobby (relay/lobby.js)
// knowing where it is:
//  - Quick Join: a game shown in Browse with a free seat, else a new one (shown) on one of
//    the levels, with bots, that the next to Quick Join or Browse comes into.
//  - Browse: the lobby's list of shown games.
//  - Host: a game named after your callsign (the lobby makes it yours: name-2 if another
//    browser's game has it), shown in Browse or not; its link is the site/<name>.
// Each loads ?level&match=ROOM&game=NAME[&private][&bots=0]&play. Leave match reloads the
// start screen on the same level. (Without the lobby, Quick Join plays here with bots.)
const levelId = source.name;
const friendsKey = /^s-[0-9a-f]{64}-([\w-]+)$/.exec(levelId)?.[1]; // a friends level's secret (the invite carries it)
const HOT_KEYS = ["seed", "bots", "skill", "skills", "joinAt", "ff"];
const matchUrl = (m, play = true) => {
  const u = new URL(location.href);
  for (const k of ["play", "bots", "skill", "seed", "private", "match", "game", "host", ...(m?.joinAt !== undefined || q.has("ff") ? HOT_KEYS : [])]) u.searchParams.delete(k);
  if (m) {
    u.searchParams.set("level", m.level);
    if (m.bots === false) u.searchParams.set("bots", "0");
    else if (Number.isFinite(m.bots)) u.searchParams.set("bots", m.bots);
    if (m.skill !== undefined && m.skill !== null) u.searchParams.set("skill", m.skill);
    if (m.room) {
      u.searchParams.set("match", m.room);
      if (m.game) u.searchParams.set("game", m.game);
      if (m.shown === false || levelSource(m.level).kind === "shared") u.searchParams.set("private", "");
    }
    if (m.joinAt !== undefined) {
      for (const k of ["seed", "bots", "skill"]) u.searchParams.set(k, m[k]);
      u.searchParams.set("joinAt", m.joinAt); u.searchParams.set("ff", "");
    }
  }
  if (play) u.searchParams.set("play", "");
  return u.href.replace(/=(?=&|$)/g, "");
};
const startMatch = (m) => { if (!m.room && m.local && m.level === levelId && !matchId && joinAt === null && m.skill === undefined && !Number.isFinite(m.bots)) menu.play(); else location.href = matchUrl(m); };
/** Matches this browser has played (counted as each starts; the controls card shows for the first five). */
const matchesPlayed = () => { try { return Number(localStorage.getItem("avaraNext.matches")) || 0; } catch { return 1; } };
const cancelled = () => new DOMException("cancelled", "AbortError");
async function quickJoin(signal) {
  // The very first: an easy one, alone with gentle bots, before anyone else's match.
  if (matchesPlayed() === 0) return { ...FIRST_MATCH, local: true };
  try {
    const { game } = await lobby("/lobby/quick");
    if (signal.aborted) throw cancelled();
    if (game) return { level: game.level, room: game.room, game: game.name };
    const name = newMatchId();
    const { room } = await lobby("/lobby/next", { name });
    if (signal.aborted) throw cancelled();
    return { level: LEVELS[Math.floor(Math.random() * LEVELS.length)], room, game: name };
  } catch (e) {
    if (signal.aborted) throw e;
    return { level: LEVELS.includes(levelId) ? levelId : LEVELS[0], bots: true, local: true }; // no lobby: here, with bots
  }
}
async function hostGame(cfg) {
  try {
    const { name } = await lobby("/lobby/claim", { name: menu.callsign, owner: ownerId() });
    const { room } = await lobby("/lobby/next", { name });
    location.href = matchUrl({ level: cfg.level, bots: cfg.bots, skill: cfg.bots ? cfg.skill : undefined, room, game: name, shown: cfg.access !== "private" });
  } catch {
    ui.line("couldn't reach the game server");
    menu.show("host");
  }
}
// What Browse shows of a game others host: plain, short text only (the lobby cleans it too,
// relay/room.js safeText; the menu escapes it): the level's title and the host's callsign,
// no dots, slashes or @, so nothing in it is a link.
const plainText = (s, max) => String(s ?? "").normalize("NFKC").replace(/[^\p{L}\p{N} '!?&()+-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();
const browseName = (g) => { const title = plainText(g.title, 32) || "A match", host = plainText(g.host, 16); return host ? `${title} · ${host}` : title; };
// Browse's list: the lobby's shown games, asked every 3 s while Browse is open.
const lobbyGames = () => {
  const provider = (onRows) => {
    let stop = false, timer = 0;
    const poll = async () => {
      try {
        const { games } = await lobby("/lobby");
        if (!stop) onRows(games.map((g) => ({ id: g.name, level: g.level, name: browseName(g), mode: isCommunity(g.level) ? `${plainText(g.mode, 30)} · community` : plainText(g.mode, 30), seats: { filled: g.people, total: g.seats }, left: g.left })));
      } catch { /* try again */ }
      if (!stop) timer = setTimeout(poll, 3000);
    };
    poll();
    return () => { stop = true; clearTimeout(timer); };
  };
  provider.join = async (row) => {
    const { game } = await lobby(`/lobby/game/${encodeURIComponent(row.id)}`);
    if (!game || game.done) throw new Error("gone");
    return { level: game.level, room: game.room, game: game.name };
  };
  provider.warm = () => {};
  return provider;
};
/** The most games Browse lists: real ones from the lobby first, then bot matches (games.js) to fill it. */
const BROWSE_ROWS = 6;
/**
 * Browse's list: the lobby's real games, and bot matches already under way that you drop
 * into (localGames), so the list is never empty when nobody else is on.
 */
const browseGames = () => {
  const real = lobbyGames(), bots = localGames();
  const provider = (onRows) => {
    let r = [], b = [];
    const tell = () => onRows([...r, ...b.slice(0, Math.max(0, BROWSE_ROWS - r.length))]);
    const stopReal = real((rows) => { r = rows.map((x) => ({ ...x, from: "lobby" })); tell(); });
    const stopBots = bots((rows) => { b = rows.map((x) => ({ ...x, bots: true })); tell(); });
    return () => { stopReal(); stopBots(); };
  };
  provider.join = (row) => (row.from === "lobby" ? real.join(row) : bots.join(row));
  provider.warm = () => bots.warm?.();
  return provider;
};
// A level on a private link isn't in the lobby: Browse lists nothing, Host plays here.
const noLobby = Object.assign((onRows) => { onRows([]); return () => {}; }, { join: async () => { throw new Error("gone"); }, warm: () => {} });

const menu = buildMenu(document.getElementById("menu"), {
  settings,
  subtitle: match.levelName,
  startPlaying: still !== null || ["play", "bench", "cam"].some((k) => q.has(k)),
  level: levelId,
  matchmaker: quickJoin,
  games: linkToken ? noLobby : browseGames(),
  onMatch: startMatch,
  onHost: linkToken ? null : hostGame,
  // Missions are played here, alone (catalog.js TRAINING, MISSIONS and CLASSIC).
  onMission: (id) => { location.href = matchUrl({ level: id, bots: false }); },
  hasMusic: !!JSON.parse(levelText).music,
  hostLink: (callsign) => gameLink(String(callsign).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24)),
  // The invite: the game's link (its name), or this page's address for a match with no name.
  // A level hosted for friends (s-<id>-<secret>) adds its secret after #: the lobby never
  // gives it out (relay/lobby.js hideSecret), so the link is what lets friends in.
  invite: net ? (gameName ? gameLink(gameName) + (friendsKey ? `#${friendsKey}` : "") : (() => { const u = new URL(location.pathname, location.origin); u.searchParams.set("level", levelId); u.searchParams.set("match", matchId); u.searchParams.set("play", ""); return u.href.replace(/=(?=&|$)/g, ""); })()) : null,
  // A level on a private link is a playtest: the menu restarts it instead of leaving for the start screen.
  // Leaving a match of your own that has gone a while shows where it stood first (results.js),
  // with Play again and Menu; a match over the relay, or just begun, goes straight back.
  onLeave: linkToken ? () => location.reload() : () => {
    if (!net && !resultsShown && still === null && match.tick > 30 * 60) {
      resultsShown = true;
      showResults(match.game(), rosterNow(), true);
      return;
    }
    location.href = matchUrl(null, false);
  },
  leaveLabel: linkToken ? "Restart" : "Leave match",
  onPlay: () => { keys.clear(); tapped.clear(); mouseFire = mouseAim = false; sound.hold(false); if (!locked()) captureMouse(); },
  // Levels: community levels, your own, connecting your agent (../levels.html).
  // On a host where signing in doesn't work (itch.io, the app shells) it opens the sign-in site.
  onLevels: () => {
    const u = new URL(sitePage("levels.html"));
    if (q.get("api")) u.searchParams.set("api", q.get("api"));
    if (canSignInHere()) location.href = u.href; else window.open(u.href, "_blank", "noopener");
  },
  onPause: () => { keys.clear(); tapped.clear(); mouseFire = mouseAim = false; sound.hold(true); helpStage = 0; if (locked()) document.exitPointerLock(); },
});
sound.hold(menu.open);
// #missions (the results' Missions button): the start screen opens on the missions.
if (location.hash === "#missions" && menu.state === "title" && menu.page === "main") menu.show("missions");
for (const f of shaderFailures) ui.line(`level shader "${f.shader}" didn't work on this GPU: drawn plain`);

// ?host (the levels page's Host and Host for friends, share_level's link): a match on this
// level at once, hidden from Browse; Esc has the invite.
if (q.has("host") && matchId === null && !linkToken) {
  lobby("/lobby/claim", { name: menu.callsign, owner: ownerId() })
    .then(({ name }) => lobby("/lobby/next", { name }).then(({ room }) => { location.replace(matchUrl({ level: levelId, room, game: name, shown: false, skill: q.get("skill") ?? undefined })); }))
    .catch(() => ui.line("couldn't reach the game server to host; reload to try again"));
}

settings.on((k, v) => {
  if (k === "fov") { camera.fov = v; camera.updateProjectionMatrix(); }
  if (k === "master" || k === "effects" || k === "music") sound.setVolume(settings.get("master"), settings.get("effects"), settings.get("music"));

  if (k === "chatter") chatter = v;
  if (k === "hud") { hudKind = v; classicHud = v === "classic"; }
  if (k === "quality" && v !== quality) location.reload(); // the renderer is built for one
});

// ----- for agents playing in their own browser (a level's private link, or ?status) -----
// Keyboard only (?controls=classic turns with A/D). ?pause starts held and P holds or goes
// on; ?view=third|scout starts in the scout view or flying the scout (after the walker is
// up). The status line (#status, and window.__avaraStatus) says in words what's going on.
let pendingView = ["third", "scout"].includes(q.get("view")) ? q.get("view") : null;
let statusText = "", agentStatusAt = 0, levelVersion = null, levelChanged = null;
const HULL_NAMES = ["light", "medium", "heavy"];
const tapAction = (id) => { const c = settings.codes(id).find(Boolean); if (c) tapped.add(c); };
// Not over a still picture (the editor's Game look, ?still) unless ?status asks for it.
const showStatus = AGENT && !photo && (still === null || q.has("status"));
if (linkToken) {
  connectLevel((event, data) => {
    if (event === "hello") levelVersion ??= data.version;
    if (event === "change") levelChanged = data;
  });
}

// ----- publishing: publish_level's page (the game on the level's edit link, &publish) -----
// A bar at the top: title, one line, the builder name to show, and Publish (or U). The
// next frame is drawn without any HUD and becomes the picture (a JPEG); the relay
// publishes the level as it is now (relay/levels.js publish). Publishing takes the
// person's own sign-in from the levels page as well as this page's link (relay/hosted.js
// /me/publish): the link alone, which an agent may hold, doesn't publish.
var shooting = null; // set: the next frame is the picture, handed to this function
function grabPicture() {
  const src = renderer.domElement, W = 1280, H = 720;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const sw = src.width, sh = src.height, scale = Math.max(W / sw, H / sh);
  const cw = W / scale, ch = H / scale;
  c.getContext("2d").drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, H);
  for (const quality of [0.85, 0.75, 0.62, 0.5]) {
    const url = c.toDataURL("image/jpeg", quality);
    if (url.length * 0.75 < 380 * 1024) return url;
  }
  return c.toDataURL("image/jpeg", 0.4);
}
var publishBar = linkToken && q.has("publish") ? buildPublishBar() : null;
function buildPublishBar() {
  const bar = document.createElement("form");
  bar.id = "publish";
  bar.setAttribute("autocomplete", "off");
  bar.innerHTML = `<style>
    #publish { position: fixed; z-index: 30; top: 12px; left: 50%; transform: translateX(-50%); display: flex; flex-wrap: wrap; gap: 8px; align-items: center; max-width: calc(100vw - 24px); padding: 10px 12px; background: #070b10e6; border: 1px solid #ffe9a680; font: 14px/1.3 system-ui, sans-serif; color: #efece4; }
    #publish b { color: #ffe9a6; letter-spacing: .12em; text-transform: uppercase; font-size: 12px; }
    #publish input { font: inherit; color: inherit; background: #0b131a; border: 1px solid #d6dfe055; padding: 6px 8px; }
    #publish input:focus { outline: 2px solid #ffe9a6; outline-offset: -1px; }
    #publish button { font: 700 12px/1 system-ui, sans-serif; letter-spacing: .1em; text-transform: uppercase; padding: 9px 12px; border: 0; background: #ffe9a6; color: #070a0e; cursor: pointer; }
    #publish button:disabled { opacity: .5; cursor: default; }
    #publish .note { flex-basis: 100%; color: #a8b2b6; }
    #publish .note a { color: #ffe9a6; }
  </style>
  <b>Publish</b>
  <input name="title" maxlength="40" placeholder="Title" aria-label="Title" size="18">
  <input name="line" maxlength="120" placeholder="One line about it" aria-label="One line about it" size="30">
  <input name="by" maxlength="24" placeholder="Builder name to show" aria-label="Builder name to show" size="16">
  <button type="submit">Publish this view (U)</button>
  <span class="note" role="status">Walk or fly the scout (Tab, T) to a view that shows the level well; that view becomes its picture.</span>
  <span class="note">Publishing means you agree to the <a href="../terms.html" target="_blank">terms</a> and the <a href="../rules.html" target="_blank">community rules</a>.</span>`;
  document.body.appendChild(bar);
  const f = bar.elements, noteEl = bar.querySelector(".note"), go = bar.querySelector("button");
  // Typing here isn't playing.
  for (const t of ["keydown", "keyup"]) bar.addEventListener(t, (e) => { if (e.code !== "Escape") e.stopPropagation(); });
  let builder = "";
  try { builder = localStorage.getItem("avaraNext.builderName") || localStorage.getItem("avaraNext.callsign") || ""; } catch { /* private mode */ }
  f.by.value = builder;
  let state = "ready", note = noteEl.textContent;
  const say = (text, html = null) => { note = text; if (html) noteEl.innerHTML = html; else noteEl.textContent = text; };
  fetch(`${linkBase}/publishing`, { cache: "no-store" }).then((r) => r.json()).then((st) => {
    f.title.value ||= st.published?.title ?? st.title ?? "";
    f.line.value ||= st.published?.line ?? "";
    if (st.published?.by) f.by.value = st.published.by;
    if (st.taken_down) { state = "down"; go.disabled = true; say("This level was taken down and can't be published again."); }
    else if (st.published) say(`Published ${new Date(st.published.at).toLocaleString()}${st.published.changed_since ? "; changed since: publishing again replaces it" : ""}. Find a view, then Publish this view (U).`);
  }).catch(() => {});
  async function publish() {
    if (state !== "ready") return;
    const body = { title: f.title.value.trim(), line: f.line.value.trim(), by: f.by.value.trim() };
    if (!body.title) { say("Give it a title first."); f.title.focus(); return; }
    if (!body.by) { say("Give the builder name to show first (your sign-in name isn't shown)."); f.by.focus(); return; }
    const person = await import("../account.js").catch(() => null);
    if (!person?.account()) {
      const levels = sitePage("levels.html");
      const attr = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
      say(`Sign in on the levels page in this browser first (${levels}), then press Publish again.`, `Sign in on the <a href="${attr(levels)}" target="_blank">levels page</a> in this browser first, then press Publish again.`);
      return;
    }
    state = "busy"; go.disabled = true;
    document.activeElement?.blur?.();
    say("Taking the picture…");
    try {
      const picture = await new Promise((resolve) => { shooting = resolve; });
      say("Publishing…");
      const r = await person.me("POST", `/publish/${linkToken}`, { ...body, picture });
      if (!r.ok) throw new Error(r.error ?? "it didn't publish");
      try { localStorage.setItem("avaraNext.builderName", body.by); } catch { /* private mode */ }
      const here = (href) => { try { const u = new URL(href); return new URL(u.pathname.slice(u.pathname.indexOf("/web/") + 5) + u.search + u.hash, new URL("../", import.meta.url)).href; } catch { return href; } };
      const attr = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
      if (r.held) say(r.message ?? "Sent for review: it appears in Community Levels once a person has checked it.");
      else say(`Published: it's in Community Levels now. Page: ${r.page}`, `Published: it's in Community Levels now. <a href="${attr(here(r.page))}">See it</a> · <a href="${attr(here(r.play))}">Play it</a>`);
      state = "ready";
    } catch (e) {
      say(`Not published: ${e.message}`);
      state = "ready";
    }
    go.disabled = state !== "ready";
  }
  bar.addEventListener("submit", (e) => { e.preventDefault(); publish(); });
  return { publish, note: () => note };
}
const _dir = new THREE.Vector3();
function agentFrame() {
  if (pendingView && cur.hud.alive && cur.tick > 60) {
    tapAction(pendingView === "third" ? "scoutView" : "scout");
    pendingView = null;
  }
  const nowMs = performance.now();
  if (nowMs - agentStatusAt < 250) return;
  agentStatusAt = nowMs;
  const h = cur.hud, pl = match.player(me);
  const mine = [...cur.hectors.values()].find((x) => x.slot === me);
  const r1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
  const deg = (rad) => Math.round((((rad * 180) / Math.PI) % 360 + 360) % 360);
  camera.getWorldDirection(_dir);
  const eye = camera.position;
  const clear = match.viewRay([eye.x, eye.y, eye.z], [eye.x + _dir.x * 80, eye.y + _dir.y * 80, eye.z + _dir.z * 80]);
  const view = freeCam ? "fixed camera (cam=)" : flying ? "scout (flying it: W/S/A/D fly, Space up, C down, T back)" : viewingThird() ? "third (from the scout; Tab back to your eyes)" : chase ? "chase" : "eyes";
  const scout = cur.scout.out ? `out ${r1(cur.scout.dist)} m away, at x ${r1(cur.scout.pos[0])} y ${r1(cur.scout.pos[1])} z ${r1(cur.scout.pos[2])}` : `docked (${cur.scout.left} left)`;
  const st = {
    level: match.levelName, tick: cur.tick, seconds: Math.round(cur.tick / 6) / 10, paused: frozen || menu.open, menu: menu.open,
    view, hull: HULL_NAMES[myHull], alive: h.alive, shields: Math.round(h.shields), maxShields: Math.round(h.maxShields), energy: Math.round(h.energy),
    at: mine ? [mine.x, mine.ly, mine.z].map((v) => Math.round(v * 100) / 100) : null, heading: Math.round((((h.heading * 180) / Math.PI) % 360 + 360) % 360),
    looking: { heading: deg(Math.atan2(_dir.x, _dir.z)), pitch: Math.round((Math.asin(Math.max(-1, Math.min(1, _dir.y))) * 180) / Math.PI), clear: Math.round(Math.min(clear, 80) * 10) / 10 },
    scout, lives: pl.lives, score: Math.round(pl.score), kills: pl.kills, deaths: pl.deaths, mission: match.mission,
    levelChanged: levelChanged ? { version: levelChanged.version, by: levelChanged.author, summary: levelChanged.summary } : null,
    publish: publishBar ? publishBar.note() : undefined,
  };
  window.__avaraStatus = st;
  if (!showStatus) return;
  statusText = [
    `${st.level} · ${st.seconds.toFixed(1)} s${st.paused ? " · PAUSED (P goes on)" : ""}${st.menu ? " · menu open (Esc closes it)" : ""}`,
    `${st.hull} HECTOR · ${st.alive ? `shields ${st.shields}/${st.maxShields} · energy ${st.energy}` : `down${pl.respawnIn ? `, back in ${Math.ceil(pl.respawnIn / 60)} s` : ""}`} · lives ${st.lives < 0 ? "∞" : st.lives} · score ${st.score} · kills ${st.kills} · mission ${st.mission}`,
    st.at ? `at x ${st.at[0]} y ${st.at[1]} z ${st.at[2]} · legs heading ${st.heading}° (0 = +z, 90 = +x)` : "no walker",
    `view ${st.view} · looking ${st.looking.heading}°, pitch ${st.looking.pitch}° · clear ahead ${st.looking.clear >= 80 ? "80+ m" : `${st.looking.clear} m`}`,
    `scout ${st.scout}`,
    ...(levelChanged ? [`the level has changed since this page loaded (${levelChanged.author}: ${levelChanged.summary}): reload to play the new version`] : []),
    ...(publishBar ? [`publish: ${publishBar.note()}`] : []),
  ].join("\n");
}

// ----- the loop -----
let statsText = "";
// liftedAt: when the loading screen began to lift (it fades for 0.5 s, index.html); the
// controls card and the centre lines wait for it, so nothing shows through them.
let liftedAt = Infinity;
let frames = 0, acc = 0, worst = 0, shown = 0, cpu = 0, gpuMs = null, lastNow = performance.now();
let freeCam = null;
if (q.get("cam")) {
  const [x, y, z, yaw, pitch] = q.get("cam").split(",").map(Number);
  freeCam = { x, y, z, yaw: yaw * DEG, pitch: pitch * DEG };
  // For pictures (tools/look-pictures.mjs): the fixed camera moved without a reload.
  window.__avaraSetCam = (cx, cy, cz, cyaw, cpitch) => { freeCam = { x: cx, y: cy, z: cz, yaw: cyaw * DEG, pitch: cpitch * DEG }; };
}

function tick() {
  if (joinAt !== null && match.tick + 1 === Math.round(joinAt * 60)) {
    const s = match.join({ peer: MY_PEER, name: menu.callsign || "Player", hull: startHull });
    if (s !== me) console.warn(`joined in seat ${s}, not ${me}`);
  }
  if (net) {
    // Over the relay: your input goes in for the coming tick and out to the others; the
    // window may make it wait for theirs (false), with whatever came rolled in meanwhile.
    // Not in yet (not clicked in, or in the menu or the results): the walker is held out of
    // play, standing and protected (input.rs AWAY), so a hosted match can't kill you on the
    // start screen.
    const moved = net.tick(match, () => packInput(menu.open || results.open || !arrived ? AWAY_INPUT : readInput()));
    clearTaps();
    onEvents();
    if (!moved) return false;
  } else {
    match.setInput(me, readInput());
    clearTaps();
    match.step(1);
    onEvents();
  }
  prev = cur;
  cur = snapshot();
  scoutTick();
  sound.tick(cur); // sound (sound.js)
  return true;
}
const ZERO_INPUT = { forward: 0, turn: 0, yaw: 0, pitch: 0, stance: 0, buttons: 0 };
const AWAY_INPUT = { ...ZERO_INPUT, stance: AWAY };
// After each tick: into the scout, its look starts as the scout's own; out of it, say why
// if it went (docked or shot down).
function scoutTick() {
  const was = flying;
  flying = cur.hud.alive && cur.hud.scouting && cur.scout.out === 2;
  if (flying && !was) { scoutLook.yaw = cur.scout.yaw; scoutLook.pitch = cur.scout.pitch; }
  if (prev.scout.out && !cur.scout.out && cur.hud.alive) announce(cur.scout.left > prev.scout.left ? "SCOUT DOCKED" : "SCOUT LOST", 1.5);
  // The scout gone (shot down or docked), or you: back to your own eyes at once.
  if (third && (!cur.hud.alive || !cur.scout.out)) third = false;
}
let cur = snapshot(), prev = cur;
if (still !== null) {
  const n = Math.round(still * 60);
  const zero = { forward: 0, turn: 0, yaw: 0, pitch: 0, stance: 0, buttons: 0 };
  for (let k = 0; k < n; k++) { match.setInput(me, zero); match.step(1); onEvents(); prev = cur; cur = snapshot(); }
  prev = cur;
}
let simAcc = 0, t = still ?? 0, shownInvite = false;
/** Whether this tab has already been told where a game's invite is (and notes that it now has). */
const inviteShown = () => { try { const k = `avaraNext.invited.${gameName ?? matchId}`, was = !!sessionStorage.getItem(k); sessionStorage.setItem(k, "1"); return was; } catch { return false; } };

// ----- the results (results.js): who won, the table, what next -----
// Up 3 s after the match ends (the game's phase 2, or a mission won or lost; the
// simulation's own match.over when it has one). Alone, the match stops under it; with
// others it runs on, and the next match comes 12 s after the end (netStatus).
const results = buildResults(document.createElement("div"));
let overSince = null, resultsShown = false, nextMission = undefined;
const matchOver = (gs) => {
  if (gs?.phase === 2) return true;
  const own = typeof match.over === "function" ? match.over() : match.over;
  if (own === true) return true;
  return (levelKind === "mission" || !gs) && match.mission !== "running";
};
const leaveForMenu = (hash = "") => { location.href = matchUrl(null, false) + hash; };
function playAgain() {
  const u = new URL(location.href);
  u.searchParams.set("seed", String(1 + Math.floor(Math.random() * 2147483646)));
  for (const k of ["joinAt", "ff", "match", "game", "private"]) u.searchParams.delete(k);
  u.searchParams.set("play", "");
  location.href = u.href.replace(/=(?=&|$)/g, "");
}
/** The mission after this one in its section that's there (catalog.js missionsAfter), or null. */
async function findNextMission() {
  for (const id of missionsAfter(levelId)) {
    const r = await fetch(new URL(`../../levels/${id}.json`, import.meta.url), { method: "HEAD" }).catch(() => null);
    if (r?.ok) return id;
  }
  return null;
}
function showResults(gs, roster, left = false) {
  const view = { ...resultsOf({ gs, mode, mission: match.mission, kind: levelKind, roster, me, myTeam: match.player(me).team }), level: match.levelName };
  let actions;
  if (net) {
    view.note = gameName ? "The next match starts in a few seconds." : "";
    actions = [{ label: gameName ? "Next match" : "Keep watching", primary: true, go: () => results.hide() }, { label: "Menu", go: () => leaveForMenu() }];
  } else if (levelKind === "mission") {
    const won = match.mission === "won";
    if (!won) view.tip = "Tip: keep walls between you and the guns, and boost (B) your shields when they run low.";
    // A finish against the level's medal times, and the best time this browser has made.
    const times = medalTimes(JSON.parse(levelText));
    if (won && times && finishTick !== null) {
      const seconds = finishTick / 60;
      view.medal = medalView(seconds, times, recordTime(levelId, seconds));
    }
    actions = [
      ...(won && nextMission ? [{ label: "Next mission", primary: true, go: () => { location.href = matchUrl({ level: nextMission, bots: false }); } }] : []),
      { label: won ? "Play again" : "Retry", primary: !(won && nextMission), go: playAgain },
      { label: "Missions", go: () => leaveForMenu("#missions") },
      { label: "Menu", go: () => leaveForMenu() },
    ];
  } else actions = [{ label: "Play again", primary: true, go: playAgain }, { label: "Menu", go: () => leaveForMenu() }];
  if (left) { view.title = "You left"; view.tone = "draw"; view.why = "The standings as you left"; }
  results.show(view, actions);
  if (locked()) document.exitPointerLock();
  keys.clear(); tapped.clear(); mouseFire = mouseAim = false;
}
/** Everyone seated, for the scoreboard and the results. */
function rosterNow() {
  const roster = [];
  for (let s = 0; s < match.playerCount; s++) { const pl = match.player(s); if (!pl.seated) continue; roster.push({ slot: s, name: s === me ? menu.callsign : match.playerName(s), team: pl.team, color: teamColor(pl.team), score: Math.round(pl.score), kills: pl.kills, deaths: pl.deaths, frags: pl.frags, down: !pl.hector }); }
  return roster;
}
/** Each frame: is it over, and is it time to say so. */
function resultsFrame(gs, roster) {
  if (resultsShown || still !== null || AGENT || q.has("bench")) return;
  if (!matchOver(gs)) { overSince = null; return; }
  if (overSince === null) {
    overSince = hudTime;
    if (levelKind === "mission" && match.mission === "won" && nextMission === undefined) { nextMission = null; findNextMission().then((id) => { nextMission = id; }); }
  }
  if (hudTime - overSince > 3) { resultsShown = true; showResults(gs, roster); }
}
/**
 * Spawn protection left on your walker, in seconds (0: none; true: on, for how long
 * unknown). From the simulation's HUD when it says: hud(slot).protect in ticks (as
 * hector.rs keeps it), or protectSeconds, or protected (on or off).
 */
const protectLeft = (h) => {
  if (!h?.alive) return 0;
  if (typeof h.protect === "number") return h.protect > 0 ? h.protect / 60 : 0;
  if (typeof h.protectSeconds === "number") return Math.max(0, h.protectSeconds);
  return h.protected === true || h.protect === true ? true : 0;
};
// For the lobby, once a second: the match's time left (levels with a clock) and whether it's
// over. Over, everyone moves on 12 s later to the next match under the same name.
const HAS_CLOCK = !!JSON.parse(levelText).game?.time;
let statusAt = 0, overAt = null;
function netStatus(now) {
  if (now - statusAt < 1000) return;
  statusAt = now;
  const gs = match.game(), done = gs.phase === 2;
  net.status(HAS_CLOCK ? gs.left : null, done);
  if (done && overAt === null) { overAt = now; announce("NEXT MATCH IN 12 SECONDS", 4); }
  if (overAt !== null && overAt !== Infinity && results.open && gameName) results.note(`The next match starts in ${Math.max(0, Math.ceil(12 - (now - overAt) / 1000))} s.`);
  if (overAt !== null && now - overAt > 12_000) {
    overAt = Infinity;
    lobby("/lobby/next", { name: gameName }).then(({ room }) => {
      location.href = matchUrl({ level: levelId, room, game: gameName, shown: !q.has("private"), bots: q.get("bots") === "0" ? false : undefined, skill: q.get("skill") ?? undefined });
    }, () => ui.line("couldn't reach the game server"));
  }
}
const lastCam = { eye: [70, 2, 104], head: [70, 1.75, 104], yaw: Math.PI, pitch: 0 };
// Before you're in (the start screen behind the menu, or watching before a join) the view
// is from a spawn, looking toward the level's middle: the spawn with the longest clear
// sight line that way, so no level starts with a wall in the face. A level can name its
// own instead ("view": [x, y, z, yaw, pitch] in degrees, as ?cam; docs/LEVELS.md).
if (levelLook.view) {
  const [x, y, z, yaw = 0, pitch = 0] = levelLook.view;
  lastCam.head = lastCam.eye = [x, y - 1.5, z];
  lastCam.yaw = yaw * DEG + Math.PI;
  lastCam.pitch = pitch * DEG;
} else {
  const b = world.bounds, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  let best = -1;
  for (const o of JSON.parse(levelText).objects ?? []) {
    if (o.type !== "spawn" && o.type !== "incarnator") continue;
    const y = o.y ?? 0, dx = cx - o.x, dz = cz - o.z, d = Math.hypot(dx, dz);
    if (d < 1) continue;
    const eye = [o.x, y + 1.75 + 1.5, o.z]; // the watching camera sits 1.5 m above the head
    const clear = Math.min(match.viewRay(eye, [o.x + (dx / d) * 40, eye[1], o.z + (dz / d) * 40]), d);
    if (clear > best) { best = clear; lastCam.head = lastCam.eye = [o.x, y + 1.75, o.z]; lastCam.yaw = Math.atan2(dx, dz); }
  }
}
// The start screen's shot: held on that view (it used to orbit from it as the death camera
// does, and swung props and blocks in behind the logo), panning a few degrees to and fro;
// turned and tilted, once, until nothing near stands behind the title's logo at either end
// of the pan (keepLogoClear). Lasts until you're first in.
const titleView = { head: [...lastCam.head], yaw: lastCam.yaw, pitch: lastCam.pitch, dyaw: 0, dpitch: 0, checked: false };
const TITLE_SWAY = 3 * DEG;
let everAlive = false;
/** Whether the start camera at yaw/pitch offsets (dy, dp) would show something within 200 m
 *  behind the logo (h1.logo's box on screen): the level's solids (the simulation's own ray),
 *  its props and movers (three.js), not the floor or the far scenery. */
function logoBlocked(rect, dy, dp) {
  const cam = new THREE.PerspectiveCamera(camera.fov, innerWidth / innerHeight, 0.1, 1000);
  const ray = new THREE.Raycaster();
  ray.far = 200;
  const small = [];
  world.group.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.visible && o !== world.floor && (o.geometry?.index?.count ?? o.geometry?.attributes?.position?.count ?? 0) / 3 < 20000) small.push(o); });
  const eye = [titleView.head[0], titleView.head[1] + 0.25, titleView.head[2]];
  for (const sway of [-TITLE_SWAY, TITLE_SWAY]) {
    cam.position.set(...eye);
    cam.rotation.set(titleView.pitch + dp, titleView.yaw + dy + sway + Math.PI, 0, "YXZ");
    cam.updateMatrixWorld();
    // The logo's box and a margin round it (a crane just beside the letters still reads as
    // behind them), sampled finely enough to catch a mast or a cable.
    const mx = rect.width * 0.15, my = rect.height * 0.2;
    for (let i = 0; i <= 9; i++) for (let j = 0; j <= 5; j++) {
      const sx = rect.left - mx + ((rect.width + 2 * mx) * i) / 9, sy = rect.top - my + ((rect.height + 2 * my) * j) / 5;
      const p = new THREE.Vector3((sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1, 0.5).unproject(cam);
      const d = p.sub(cam.position).normalize();
      const far = [eye[0] + d.x * 200, eye[1] + d.y * 200, eye[2] + d.z * 200];
      const clear = match.viewRay(eye, far);
      if (clear < 199 && eye[1] + d.y * clear > 0.5) return true;
      ray.set(cam.position, d);
      if (ray.intersectObjects(small, false).some((h) => h.point.y > 0.5)) return true;
    }
  }
  return false;
}
/** Once the title's logo is laid out: the smallest turn and tilt of the start view that keeps it clear. */
function keepLogoClear() {
  const logo = document.querySelector("h1.logo");
  const r = logo?.getBoundingClientRect();
  if (!r || r.width < 10 || r.height < 10) return false;
  const rect = { left: r.left, top: r.top, width: r.width, height: r.height };
  for (const dp of [0, 4, 8]) for (const dy of [0, 6, -6, 12, -12, 18, -18, 24, -24, 30, -30]) {
    if (!logoBlocked(rect, dy * DEG, dp * DEG)) { titleView.dyaw = dy * DEG; titleView.dpitch = dp * DEG; return true; }
  }
  return true; // nothing clear: keep the level's own view
}
function titleCam(t) {
  if (!titleView.checked && document.querySelector("h1.logo")) titleView.checked = keepLogoClear();
  camera.rotation.set(titleView.pitch + titleView.dpitch, titleView.yaw + titleView.dyaw + TITLE_SWAY * Math.sin(t * 0.08) + Math.PI, 0, "YXZ");
  camera.position.set(titleView.head[0], titleView.head[1] + 0.25, titleView.head[2]);
}
window.__avaraTitleView = titleView;
const _up = new THREE.Vector3();
let lastTime = null;
// The last 600 frames, for measuring: [rAF time, dt ms, ticks run, main-thread ms].
const frameLog = [];

// The scout view's camera (CScout::ControlViewPoint): at the scout (0.1 m aside, as
// Avara's), looking at your walker's head. Drawn between ticks as everything is, and eased
// a little more, so the scout's small corrections don't shake the picture; a wall between
// the head and the scout brings the camera in along the line, to just short of the wall.
const tpCam = { on: false, pos: new THREE.Vector3(), at: new THREE.Vector3() };
const _tp = new THREE.Vector3();
const viewingThird = () => third && !flying && cur.hud.alive && cur.scout.out > 0 && !freeCam;
/** Where the camera can be on the line from the head `at` toward `p` (a Vector3, moved in). */
function clearOf(at, p) {
  const full = Math.hypot(p.x - at[0], p.y - at[1], p.z - at[2]);
  if (full < 0.01) return p;
  const clear = match.viewRay(at, [p.x, p.y, p.z]);
  if (clear >= full - 0.001) return p;
  const f = Math.max(0, clear - 0.35) / full;
  return p.set(at[0] + (p.x - at[0]) * f, at[1] + (p.y - at[1]) * f, at[2] + (p.z - at[2]) * f);
}
// The death camera: the moment you're destroyed the view cuts out to third person, behind
// and above where you stood and looking at it, so you see yourself shatter (Avara's slivers
// last under a second, so it cuts, it doesn't fly out); then it drifts back and slowly round.
// The roaming camera (`ghost`) is kept where it is, so taking it over doesn't jump.
const DEATH_CAM = { from: 6, to: 9.5, up: 0.5, ease: 1.2, turn: 0.12 };
/** Seconds after you're destroyed that the camera stays on your wreck whatever you press. */
const DEATH_HOLD = 2;
const _dc = new THREE.Vector3();
/** Where round `at` the death camera sits: behind (`behind`) if it can stand back that far
 *  there, else the nearest side round that can, else the one with the most room. */
function deathCamSide(at, behind) {
  const ce = Math.cos(DEATH_CAM.up) * DEATH_CAM.to, up = Math.sin(DEATH_CAM.up) * DEATH_CAM.to;
  let best = behind, room = -1;
  for (const step of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const az = behind + (step * Math.PI) / 4;
    const clear = match.viewRay(at, [at[0] + Math.sin(az) * ce, at[1] + up, at[2] + Math.cos(az) * ce]);
    if (clear >= DEATH_CAM.to * 0.8) return az;
    if (clear > room) { room = clear; best = az; }
  }
  return best;
}
function deathCam(g, dt) {
  const a = g.auto;
  a.t += dt;
  const r = DEATH_CAM.from + (DEATH_CAM.to - DEATH_CAM.from) * (1 - Math.exp(-a.t / DEATH_CAM.ease));
  const az = a.az + DEATH_CAM.turn * a.t, ce = Math.cos(DEATH_CAM.up) * r;
  _dc.set(a.at[0] + Math.sin(az) * ce, a.at[1] + Math.sin(DEATH_CAM.up) * r, a.at[2] + Math.cos(az) * ce);
  clearOf(a.at, _dc);
  camera.position.copy(_dc);
  camera.lookAt(a.at[0], a.at[1], a.at[2]);
  const fx = a.at[0] - _dc.x, fy = a.at[1] - _dc.y, fz = a.at[2] - _dc.z, len = Math.hypot(fx, fy, fz) || 1;
  g.x = _dc.x; g.y = _dc.y; g.z = _dc.z;
  g.pitch = Math.asin(fy / len); g.yaw = Math.atan2(-fx, -fz);
}
// Out of the arena (arena.rs): the walker has five seconds to get back in. The view cuts out
// to a chase camera, behind and above, that follows it, and the screen says so: "OUT OF
// BOUNDS", then "SELF DESTRUCT IN 3 ... 2 ... 1" over the last three seconds. Back inside,
// the first-person view returns.
const OUT_CAM = { back: 8, up: 3.2, ease: 4 };
const outCam = { on: false, pos: new THREE.Vector3() };
const _oc = new THREE.Vector3();
const outView = () => !!cur.hud.alive && cur.hud.outLeft > 0 && !flying && !freeCam;
function outChase(dt) {
  const at = lastCam.head, yaw = lastCam.yaw;
  _oc.set(at[0] - Math.sin(yaw) * OUT_CAM.back, at[1] + OUT_CAM.up, at[2] - Math.cos(yaw) * OUT_CAM.back);
  clearOf(at, _oc);
  if (!outCam.on) outCam.pos.copy(_oc);
  else outCam.pos.lerp(_oc, 1 - Math.exp(-dt * OUT_CAM.ease));
  clearOf(at, outCam.pos);
  outCam.on = true;
  camera.position.copy(outCam.pos);
  camera.lookAt(at[0], at[1], at[2]);
}
function thirdPerson(k, dt) {
  const ps = prev.scout.out ? prev.scout.pos : cur.scout.pos, s = cur.scout.pos, at = lastCam.head;
  clearOf(at, _tp.set(lerp(ps[0], s[0], k) + 0.1, lerp(ps[1], s[1], k), lerp(ps[2], s[2], k)));
  if (!tpCam.on || tpCam.pos.distanceTo(_tp) > 12) tpCam.pos.copy(_tp);
  else tpCam.pos.lerp(_tp, 1 - Math.exp(-dt * 12));
  clearOf(at, tpCam.pos); // eased into a wall's way: in at once
  tpCam.at.set(at[0], at[1], at[2]);
  tpCam.on = true;
  camera.position.copy(tpCam.pos);
  camera.lookAt(tpCam.at);
}

// ----- the Shooter scheme's camera, over the shoulder (Settings: controls) -----
// Behind the head and off to one side (the shoulder key swaps sides), turned by the mouse
// as Modern's view is (the legs follow it as they follow the view), and brought in along
// the line from the head when a wall stands behind you (the scout view's ray, `clearOf`).
// It must not see more than first-person players do, so two rules hold (docs/DESIGN.md):
// - What your walker's own eyes can't see is not shown: other walkers (not teammates),
//   shots and thrown weapons with no clear line from the sim's eye fade out (fairFade,
//   fairThing), and bolt strikes and blasts there aren't drawn (unseen). Peeking over cover
//   you hide behind shows the wall, not who is behind it.
// - The head aims from the eye at what is under the crosshair (shooterHead), not along the
//   camera's line, so the shots leave the guns for that point, as they would in first person.
const SHOULDER = { back: 4.3, side: 1.25, up: 0.8, pitch: 40, ease: 14, fade: 0.15 };
const shoulder = { on: false, side: 1, eased: 1, pos: new THREE.Vector3(), yaw: 0, pitch: 0 };
function shoulderOn() { return shooterOn() && !!cur.hud.alive && !flying && !cur.hud.scouting && !viewingThird() && !freeCam && !chase && !outView(); }
let frameDt = TICK;
// The crosshair: a dot in the middle of the view, over the shoulder only.

const _sh = new THREE.Vector3();
function shoulderCam(dt) {
  shoulder.eased += (shoulder.side - shoulder.eased) * (1 - Math.exp(-dt * 10));
  const yaw = lastCam.yaw, pitch = lastCam.pitch, at = lastCam.head;
  const cp = Math.cos(pitch), fx = Math.sin(yaw) * cp, fy = Math.sin(pitch), fz = Math.cos(yaw) * cp;
  // The walker's right, facing `yaw` (heading 0 faces +z, and +x is to its left).
  const rx = -Math.cos(yaw), rz = Math.sin(yaw);
  const pivot = [at[0], at[1] + SHOULDER.up, at[2]];
  const side = SHOULDER.side * shoulder.eased;
  _sh.set(pivot[0] - fx * SHOULDER.back + rx * side, pivot[1] - fy * SHOULDER.back, pivot[2] - fz * SHOULDER.back + rz * side);
  clearOf(pivot, _sh);
  shoulder.pos.copy(_sh);
  shoulder.yaw = yaw; shoulder.pitch = pitch; shoulder.on = true;
  camera.position.copy(_sh);
  camera.rotation.set(pitch, yaw + Math.PI, 0, "YXZ");
}
/** What is under the crosshair: where the camera's line, from abreast of the eye on (so
 *  nothing between the camera and your walker catches it), first meets the level or a
 *  walker your eyes can see. [x, y, z]. */
function crosshairPoint(eye) {
  const cp = Math.cos(shoulder.pitch), d = [Math.sin(shoulder.yaw) * cp, Math.sin(shoulder.pitch), Math.cos(shoulder.yaw) * cp];
  const c = shoulder.pos;
  const t0 = Math.max(0, (eye[0] - c.x) * d[0] + (eye[1] - c.y) * d[1] + (eye[2] - c.z) * d[2]);
  const from = [c.x + d[0] * t0, c.y + d[1] * t0, c.z + d[2] * t0];
  const FAR = 250;
  let t = match.viewRay(from, [from[0] + d[0] * FAR, from[1] + d[1] * FAR, from[2] + d[2] * FAR]);
  for (const o of cur.hectors.values()) {
    if (o.slot === me || (walkers.get(o.id)?.fade ?? 1) < 0.5) continue;
    const cy = o.y + o.eye * 0.6, ox = o.x - from[0], oy = cy - from[1], oz = o.z - from[2];
    const along = ox * d[0] + oy * d[1] + oz * d[2];
    const miss = ox * ox + oy * oy + oz * oz - along * along, r = 1.1;
    if (along > 0 && miss < r * r) t = Math.min(t, along - Math.sqrt(r * r - miss));
  }
  return [from[0] + d[0] * t, from[1] + d[1] * t, from[2] + d[2] * t];
}
/** The head's yaw (relative to the legs at `next`, degrees, within the neck) and pitch
 *  (degrees, within 30) that look from the eye at the crosshair's point; null before the
 *  camera has been placed or when the point is on top of you. */
function shooterHead(next) {
  if (!shoulder.on || !cur.hud.alive) return null;
  const e = cur.hud.eye, p = crosshairPoint(e);
  const dx = p[0] - e[0], dy = p[1] - e[1], dz = p[2] - e[2], flat = Math.hypot(dx, dz);
  if (flat < 1.5) return null;
  const rel = Math.atan2(Math.sin(Math.atan2(dx, dz) - next), Math.cos(Math.atan2(dx, dz) - next));
  return { rel: clamp(rel / DEG, -120, 120), pitch: clamp(Math.atan2(dy, flat) / DEG, -30, 30) };
}
// What the eye sees, asked once a tick for each thing: a clear line from the sim's eye.
const sight = new Map(); // id -> [tick, seen]
function eyeSees(p) {
  const e = cur.hud.eye, d = Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]);
  return d < 0.5 || match.viewRay(e, p) >= d - 0.05;
}
function seenOnce(id, points) {
  const s = sight.get(id);
  if (s && s[0] === cur.tick) return s[1];
  const seen = points().some(eyeSees);
  sight.set(id, [cur.tick, seen]);
  if (sight.size > 512) for (const [k, v] of sight) if (v[0] !== cur.tick) sight.delete(k);
  return seen;
}
/** A walker your eyes can see: its head, middle, feet, or either side of its middle. */
function walkerSeen(h) {
  return seenOnce(h.id, () => {
    const e = cur.hud.eye, dx = h.x - e[0], dz = h.z - e[2], l = Math.hypot(dx, dz) || 1;
    const sx = (-dz / l) * 0.8, sz = (dx / l) * 0.8, cy = h.y + h.eye * 0.6;
    return [[h.x, h.y + h.eye + 0.2, h.z], [h.x, cy, h.z], [h.x, h.y + 0.3, h.z], [h.x + sx, cy, h.z + sz], [h.x - sx, cy, h.z - sz]];
  });
}
const friendly = (team) => team === match.player(me).team;
/** Over the shoulder, another walker (not a teammate) fades out while your eyes can't see it. */
function fairFade(w, h, dt) {
  const hide = shoulderOn() && h.slot !== me && !friendly(h.team) && !walkerSeen(h);
  w.fade = w.fade === undefined ? (hide ? 0 : 1) : toward(w.fade, hide ? 0 : 1, dt / SHOULDER.fade);
  w.walker.setFade(w.fade);
}
/** Over the shoulder, a shot or a thrown weapon not your side's fades out (shrinks away)
 *  while your eyes can't see it. */
function fairThing(th, id, team) {
  const hide = shoulderOn() && !th.mine && !friendly(team) && !seenOnce(id, () => [th.obj.position.toArray()]);
  th.fade = th.fade === undefined ? (hide ? 0 : 1) : toward(th.fade, hide ? 0 : 1, frameDt / (SHOULDER.fade * 0.6));
  if (th.fade < 1) {
    if (th.kind === "plasma") th.obj.scale.multiplyScalar(th.fade);
    else th.obj.scale.copy(th.base ??= th.obj.scale.clone()).multiplyScalar(th.fade);
    th.obj.visible = th.fade > 0.01;
    th.faded = true;
  } else if (th.faded) {
    if (th.base) th.obj.scale.copy(th.base);
    th.obj.visible = true;
    th.faded = false;
  }
}
/** Over the shoulder, an effect at `p` your eyes can't see (nor `up` metres above it). */
function unseen(p, up = 0) {
  if (!shoulderOn()) return false;
  return !eyeSees(p) && !(up > 0 && eyeSees([p[0], p[1] + up, p[2]]));
}

function frame(time) {
  const frameStart = performance.now(), real = (frameStart - lastNow) / 1000;
  lastNow = frameStart;
  // The refresh's own time (rAF's timestamp), not when this callback got to run: it
  // doesn't jitter, so the ticks keep step with the display.
  const now = typeof time === "number" && time > 0 ? time : frameStart;
  const dt = still !== null ? TICK : lastTime === null ? TICK : Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  t = still !== null ? still : t + dt;
  T.value = t;
  // The HUD's own clock (announcements, the round card, markers): held while the menu is.
  const hudDt = menu.open ? 0 : dt;
  hudTime += hudDt;

  // The simulation runs a tick ahead of the clock: every tick whose start has come is
  // run (its input read now), and the picture is drawn `k` of the way from the last tick
  // but one to the last, which is the present moment. Drawing between the last two ticks
  // as they were (a tick behind the clock) would show everything, your own walking and
  // turning included, 1/60 s late.
  // While the menu is open (the start screen, or Esc) the match is held: no ticks run
  // and the picture stays where it was.
  let ran = 0;
  if (netNote) { ui.line(netNote); netNote = null; }
  frameAt = performance.now();
  if (net && still === null && menu.open && netAlone()) {
    // Over the relay but nobody else in it, only bots: the menu holds the match as it does
    // a match played here (netHold).
    netHold();
  } else if (net && still === null) {
    // With other people the match never waits for the menu (netDrive). Ticks the heartbeat
    // played since the last frame aren't counted again.
    ran = netDrive(beatAt === null ? dt : Math.min(dt, (frameAt - beatAt) / 1000), false);
    beatAt = null;
    // Once for a game you host, not again each match under its name (each match reloads the page).
    if (ran && net.first && !shownInvite) { shownInvite = true; if (!inviteShown()) announce("PRESS ESC FOR THE INVITE LINK", 4); }
  } else if (still === null && !menu.open && !frozen && (arrived || match.tick < 1) && !results.open) {
    simAcc = Math.min(simAcc + dt, 0.25);
    while (simAcc > 0) { tick(); simAcc -= TICK; ran++; }
    // On a 60 Hz display, ease the ticks' phase to the middle of the refresh, so jitter
    // never runs two ticks in one frame and none in the next.
    if (Math.abs(dt - TICK) < 0.002) simAcc += (-TICK / 2 - simAcc) * 0.05;
  }
  const k = still === null ? 1 + simAcc / TICK : 1;
  const ph = prev.hud, h = cur.hud;

  // Your view: the eye from the simulation; the head's turn and pitch your own (what you
  // sent this tick), on the legs' heading. Flying the scout, the view is the scout's.
  if (h.alive) {
    const pe = ph.alive ? ph.eye : h.eye;
    lastCam.head = [lerp(pe[0], h.eye[0], k), lerp(pe[1], h.eye[1], k), lerp(pe[2], h.eye[2], k)];
    lastCam.eye = lastCam.head;
    if (flying) {
      // From the scout: where it flies, looking where you turn it (drawn the frame the
      // mouse moves, as the head is).
      const ps = prev.scout.out ? prev.scout.pos : cur.scout.pos, s = cur.scout.pos;
      lastCam.head = [lerp(ps[0], s[0], k), lerp(ps[1], s[1], k), lerp(ps[2], s[2], k)];
      lastCam.eye = lastCam.head;
      lastCam.yaw = scoutLook.yaw;
      lastCam.pitch = scoutLook.pitch;
    } else {
      // Modern: the view is where the mouse put it, whatever the legs do under it.
      lastCam.yaw = modernKeys() && modernWalk.valid ? modernWalk.aim : lerpAngle(ph.alive ? ph.heading : h.heading, h.heading, k) + look.yaw * DEG;
      lastCam.pitch = look.pitch * DEG;
    }
  }
  if (h.alive || still !== null) ghost = null;
  if (h.alive) everAlive = true;
  // The start screen's view, until you're in (a late joiner sitting out the round then roams).
  const titleShot = !everAlive && !h.alive && !freeCam && still === null && (menu.open || !arrived);
  if (h.alive) { const mh = [...cur.hectors.values()].find((x) => x.slot === me); if (mh) cockpitHull(mh.hull); }
  else if (!freeCam && !ghost && !titleShot) {
    const hd = lastCam.head;
    // Behind where you stood: the walker faced (sin yaw, cos yaw).
    const at = [hd[0], hd[1] - 0.7, hd[2]];
    ghost = { x: hd[0], y: hd[1] + 1.5, z: hd[2], yaw: lastCam.yaw + Math.PI, pitch: lastCam.pitch, auto: { t: 0, moved: 0, az: deathCamSide(at, lastCam.yaw + Math.PI), at } };
    diedAt = hudTime;
  }
  if (ghost) {
    const fwd = (held("forward") ? 1 : 0) - (held("back") ? 1 : 0);
    const side = (held("right") ? 1 : 0) - (held("left") ? 1 : 0);
    const up = (held("jump") ? 1 : 0) - (held("down") ? 1 : 0);
    // The camera stays on your wreck: a key held as you died, or pressed in the first
    // DEATH_HOLD seconds, doesn't take you off it. After that, once every key is up, a
    // fresh press lets you fly about freely.
    if (ghost.auto) {
      const moving = fwd || side || up;
      if (!moving && hudTime - diedAt > DEATH_HOLD) ghost.auto.armed = true;
      if (moving && ghost.auto.armed) ghost.auto = null;
    }
  }
  if (titleShot && !ghost) titleCam(t);
  else if (ghost?.auto) deathCam(ghost, dt);
  else if (ghost) {
    const sp = (shift() ? 30 : 12) * dt, cy = Math.cos(ghost.yaw), sy = Math.sin(ghost.yaw), cp = Math.cos(ghost.pitch), spp = Math.sin(ghost.pitch);
    const fwd = (held("forward") ? 1 : 0) - (held("back") ? 1 : 0);
    const side = (held("right") ? 1 : 0) - (held("left") ? 1 : 0);
    const up = (held("jump") ? 1 : 0) - (held("down") ? 1 : 0);
    ghost.x += sp * (-sy * cp * fwd + cy * side);
    ghost.y = Math.max(0.5, ghost.y + sp * (spp * fwd + up));
    ghost.z += sp * (-cy * cp * fwd - sy * side);
    camera.position.set(ghost.x, ghost.y, ghost.z);
    camera.rotation.set(ghost.pitch, ghost.yaw, 0, "YXZ");
  } else if (freeCam) {
    camera.position.set(freeCam.x, freeCam.y, freeCam.z);
    camera.rotation.set(freeCam.pitch, freeCam.yaw, 0, "YXZ");
  } else if (outView()) {
    outChase(dt);
  } else if (viewingThird()) {
    thirdPerson(k, dt);
  } else if (shoulderOn()) {
    shoulderCam(dt);
  } else if (chase) {
    const back = 7, upBy = 2.4, yaw = lastCam.yaw;
    camera.position.set(lastCam.eye[0] - Math.sin(yaw) * back, lastCam.eye[1] + upBy, lastCam.eye[2] - Math.cos(yaw) * back);
    camera.rotation.set(-0.18 + lastCam.pitch * 0.5, yaw + Math.PI, 0, "YXZ");
  } else {
    // The simulation's eye is the head part's origin; Avara's camera sits 0.25 above it
    // along the head's up (CAbstractPlayer viewOffset), so the guns are below the view.
    camera.rotation.set(lastCam.pitch, lastCam.yaw + Math.PI, 0, "YXZ");
    camera.position.set(...lastCam.head);
    if (!h.scouting) camera.position.addScaledVector(_up.set(0, 1, 0).applyQuaternion(camera.quaternion), 0.25);
  }
  if (!viewingThird()) tpCam.on = false;
  if (!outView()) outCam.on = false;

  if (!shoulderOn()) shoulder.on = false;
  frameDt = dt;

  camera.updateMatrixWorld();
  gunRig.visible = !chase && !outView() && !freeCam && h.alive && !h.scouting && !viewingThird() && !shoulderOn();
  if (gunRig.visible) gunWalker.update(restLegs, 0, dt, { only: "cockpit", charge: h });
  ageMuzzleFlashes(dt);
  myGrenade.visible = !chase && !outView() && !freeCam && h.alive && !h.scouting && !viewingThird() && !shoulderOn() && h.armed === 1;
  myMissile.visible = !chase && !outView() && !freeCam && h.alive && !h.scouting && !viewingThird() && !shoulderOn() && h.armed === 2;
  myGrenade.rotation.y = t * 0.9;

  drawBlocks(prev, cur, k);
  updateLamps(cur.lamps, dt);
  if (cur.broken) brokenNow(cur.broken);
  drawHectors(prev, cur, k, dt);
  sound.frame(camera, dt); // sound (sound.js): after the legs, so steps match them
  drawThings(prev, cur, k, t);
  missiles.update(things, camera, dt);
  if (levelLook.scenery === "frozen") iceFrame(dt);
  if (levelLook.barrages?.length) updateZones(hudTime);
  fx.update(dt);
  impacts.update(dt);
  ageGlows(dt);
  const game = match.game();
  const gs = game.mode ? game : null;
  const carrierObject = (slot) => { for (const w of walkers.values()) if (w.slot === slot) return w.walker.object; return null; };
  if (ctfWorld) ctfWorld.update(gs, carrierObject, t);
  if (holdFlag) holdFlag.update(gs, carrierObject, t);
  bomb.visible = mode === 2 && !!gs && gs.carrier >= 255;
  if (bomb.visible) {
    bomb.position.set(gs.item[0], gs.item[1], gs.item[2]);
    bomb.userData.lamp.material = gs.planted && Math.floor(cur.tick / (gs.left < 10 ? 8 : 20)) % 2 === 0 ? bombLampOn : bombLampOff;
  }

  world.update(camera);
  atmos.update(t, camera, still !== null ? still : match.tick * TICK);
  if (cur.lights) atmos.setLamps(cur.lights, new Set((cur.broken ?? []).map(lampOf).filter((k) => k >= 0)), dt, t);
  quakeJitter();
  wornUpdate();
  {
    // The Visor: hidden under the menu, when the Classic HUD is chosen, in scout view,
    // flying, third person, a free or chase camera, and while you're dead.
    const me2 = [...cur.hectors.values()].find((x) => x.slot === me), pm2 = me2 ? prev.hectors.get(me2.id) ?? me2 : null;
    const noHud = photo || !!shooting || menu.open || !!freeCam || chase || flying || h.scouting || viewingThird() || outView();
    overlay.follow(camera);
    visor.update({
      hud: hudShown(h), dt: hudDt, camera, hull: myHull, hidden: noHud || hudKind !== "visor", mySlot: me, radar: cur.radar, spotted: cur.spotted,
      hectors: cur.hectors, walkerSeen,
      me: me2 ? { team: me2.team, x: lerp(pm2.x, me2.x, k), z: lerp(pm2.z, me2.z, k), heading: lerpAngle(pm2.heading, me2.heading, k) } : null,
    });
  }

  // Submit markers and words before the post pass, with the unshaken camera.
  flight.begin(camera, !photo && !shooting && !menu.open, classicHud, hudKind === "visor");
  const panelH = flight.bottom;
  const edgeBottom = classicHud ? panelH : 4;
  const mine = [...cur.hectors.values()].find((x) => x.slot === me);
  const pm = mine ? prev.hectors.get(mine.id) ?? mine : null;
  // The grenade sight is asked for each frame, from the head as drawn now and the walker's
  // speed between the same two ticks (CGrenade::ShowTarget).
  const pv = ph.alive ? ph.vel : h.vel;
  // (Over the shoulder the head isn't the camera: it looks where the sim has it.)
  const sh = shoulderOn() && mine ? { yaw: lerpAngle(pm.heading + pm.headYaw, mine.heading + mine.headYaw, k), pitch: lerp(pm.pitch, mine.pitch, k) } : null;
  const grenade = h.alive && h.armed === 1 && !h.scouting ? match.grenadeSight(me, lastCam.head, sh ? sh.yaw : lastCam.yaw, sh ? sh.pitch : lastCam.pitch, [lerp(pv[0], h.vel[0], k), lerp(pv[1], h.vel[1], k), lerp(pv[2], h.vel[2], k)]) : null;
  // Flying the scout, the walker's sights stay with the walker (it can't fire). In the
  // scout view they are drawn where they are in the world, on the guns' lines out of the
  // walker's head, so they show from behind where the shots will go; the legs' arrow is
  // hidden, as Avara hid it in scout view.
  const legsHeading = mine ? lerpAngle(pm.heading, mine.heading, k) : h.heading;
  const legsFeet = mine ? [lerp(pm.x, mine.x, k), lerp(pm.ly, mine.ly, k), lerp(pm.z, mine.z, k)] : h.eye;
  hud.update(photo || shooting || flying || outView() ? null : h, { // out of bounds: no sights over the countdown
    camera, head: lastCam.head, yaw: sh ? sh.yaw : lastCam.yaw, pitch: sh ? sh.pitch : lastCam.pitch, scouting: h.scouting || viewingThird(), third: !!sh, grenade, bottom: classicHud ? panelH : 4, dial: hudKind !== "visor",
    heading: legsHeading,
    feet: legsFeet,
    legsArrow: settings.get("arrow"),
    // Along the ground ahead, a metre at a time, not one level line: up a ramp a level line
    // runs into the ramp, and near a ramp's top the ground 7 m ahead is over the edge (no
    // ground to aim at), so the line ran into the ramp again and the arrow went with it. A
    // rise of more than a step in a metre is a wall: the line to the floor under it is cut.
    legsClear: (() => {
      const sx = Math.sin(legsHeading), sz = Math.cos(legsHeading);
      let px = legsFeet[0], py = legsFeet[1], pz = legsFeet[2];
      for (let d = 1; d <= 7; d++) {
        const x = legsFeet[0] + sx * d, z = legsFeet[2] + sz * d;
        const y = ground(x, z, py + 1.2, 8) ?? py;
        const len = Math.hypot(1, y - py), c = match.viewRay([px, py + 0.5, pz], [x, y + 0.5, z]);
        if (c < len - 0.05) return d - 1 + c / len;
        px = x; py = y; pz = z;
      }
      return Infinity;
    })(),
    groundAt: (x, z, top) => ground(x, z, top, 8),
    friendAt: (p) => { const o = hectorNear(p, 3); return !!o && o.team === match.player(me).team; },
  });
  hud.render();
  scoutView.update({ camera, alive: h.alive && !freeCam, third: viewingThird(), scout: cur.scout, prev: prev.scout, k, spotted: cur.spotted, hectors: cur.hectors, walkerHit: ph.alive && h.shields < ph.shields - 0.01, color: TEAM_RGB[match.player(me).team] ?? "230,238,250", bottom: edgeBottom });
  const roster = rosterNow();
  objective.update({ camera, gs, roster, dt: hudDt, hectors: cur.hectors, tick: cur.tick, bottom: edgeBottom, hidden: !!freeCam });
  combat.update({ camera, dt: hudDt, alive: h.alive, player: match.player(me), mode, roundLeft: gs?.left, hidden: !!freeCam || flying, holdDeathCard: objective.cardShowing() });
  // BrightBox: the armed missile's sight, or the armed grenade's throw, on someone lights
  // their box on the roster (CSmart::ShowTarget, CGrenade::ShowTarget).
  const brightId = h.alive ? (h.armed === 2 ? h.smartOn : h.armed === 1 ? (grenade ? grenade.hits : h.grenadeHits) : 0) : 0;
  if (brightId) {
    const o = cur.hectors.get(brightId);
    if (o && o.slot !== me) ui.brighten(o.slot);
  }
  // BrightBox: a gun's line of fire on someone lights their box on the roster.
  if (h.alive && !h.armed && !flying) {
    for (let i = 0; i < 2; i++) {
      if (!h.gunHit[i].target) continue;
      const best = hectorNear(hud.gunPoint(i, h.gunHit[i].dist), 3);
      if (best) ui.brighten(best.slot);
    }
  }
  // In a mode, TIME is the round's clock, counting down (the bar's, objective.js).
  if (classicHud) panel.update(hudShown(h), roster, dt, gs && gs.phase === 0 ? { time: gs.left } : {});
  resultsFrame(gs, roster);
  const board = modern.update({ classic: classicHud, hud: hudShown(h), dt: hudDt, hidden: !!freeCam, roster, gs, over: !gs && match.mission !== "running", scoresHeld: held("scores") || (!!ghost && hudTime - diedAt > DEAD_BOARD_AFTER && !sittingOut()) });
  {
    // Dead and coming back: the seconds left, big, in the logo's letters (countdown.js).
    const pl = match.player(me);
    const back = !h.alive && !!ghost && !menu.open && still === null && pl.lives !== 0;
    countdown.update({ dt: hudDt, seconds: back ? Math.max(1, Math.ceil(pl.respawnIn / 60)) : null, view: camera, hull: !h.alive && !!ghost && !menu.open && still === null && allowedHulls.length > 1 ? nextHull : null, hulls: allowedHulls });
  }
  const lifted = performance.now() - liftedAt > 550;
  const card = !menu.open && (helpStage === 1 || (NEWCOMER && lifted && !arrived && !locked() && !board && still === null));
  howTo.update(card, { clickToPlay: !locked() });
  const cardFree = arrived && !card && !board && !menu.open && !results.open && h.alive && !freeCam && helpStage === 0;
  tips?.update(hudDt, cardFree);
  stations?.update(hudDt, cardFree);
  prompts(flight, {
    help: helpStage === 2, controls: CONTROLS, shoulder: shoulderOn(),
    grab: !card && !board && !locked() && still === null && !q.has("bench"),
    message: hudTime < centreUntil ? announcement : "", warning: warningActive, clock: hudTime,
    out: outView() ? h.outLeft : 0, stats: settings.get("fps") ? statsText : "", status: statusText,
    protect: menu.open || results.open || photo || !lifted ? 0 : protectLeft(h), protectHint: NEWCOMER,
  });
  flight.finish();
  if (!photo) impacts.shake(camera, true);
  post.render();
  impacts.shake(camera, false);
  if (shooting) { const done = shooting; shooting = null; done(grabPicture()); }

  // The readout, averaged each half second: real frame time (not the frozen clock's),
  // the main thread's share of it, the GPU's own time when ?gpu=1, and what was drawn:
  // every draw call and triangle of the frame, counting the shadow and mirror passes.
  frames++; acc += real; worst = Math.max(worst, real); cpu += performance.now() - frameStart;
  if (acc > 0.5 && !document.title.includes("bench done")) {
    const info = renderer.info.render;
    if (q.has("gpu")) renderer.resolveTimestampsAsync("render").then((ms) => { if (typeof ms === "number") gpuMs = ms; });
    statsText = `${backend}  ${quality}  ${(frames / acc).toFixed(0)} fps  ${((acc / frames) * 1000).toFixed(1)} ms  worst ${(worst * 1000).toFixed(1)} ms  cpu ${(cpu / frames).toFixed(1)} ms${gpuMs !== null ? `  gpu ${gpuMs.toFixed(1)} ms` : ""}  ${info.drawCalls} draws  ${(info.triangles / 1000).toFixed(0)}k tris  ${renderer.domElement.width}×${renderer.domElement.height}  tick ${cur.tick}`;
    frames = 0; acc = 0; worst = 0; cpu = 0;
  }
  if (AGENT) agentFrame();
  frameLog.push([now, dt * 1000, ran, performance.now() - frameStart]);
  if (frameLog.length > 600) frameLog.shift();
  shown++;
  // Start-up cost, once, to the console: when the first frame finished (from page
  // load) and how long that frame took on the main thread (shader compiles land here).
  if (shown === 2) { window.avaraLoading?.done(); liftedAt = performance.now(); } // after the first frame's shader compiles
  if (shown === 1) console.info(`first frame done ${performance.now().toFixed(0)} ms after load; it took ${(performance.now() - frameStart).toFixed(0)} ms`);
  if (still !== null && shown === 30) document.title += " (ready)";
}
// A frame that throws (the simulation's WASM trapping on a bug, or anything else) stops the
// game with a card that says so and offers a reload, instead of a frozen picture; so does
// the simulation saying it failed (sim.failed / match.failed, when it has them).
let crashed = false;
function guardedFrame(time) {
  if (crashed) return;
  try {
    { const f = sim.failed || match.failed; if (f) throw f instanceof Error ? f : new Error("the simulation reported a failure"); }
    frame(time);
  } catch (e) {
    stopOnCrash(e);
  }
}
function stopOnCrash(e) {
  crashed = true;
  renderer.setAnimationLoop(null);
  try { net?.close(); } catch { /* gone already */ }
  sound.hold(true);
  simStopped(e, { renderer, level: levelId });
}
renderer.setAnimationLoop(guardedFrame);

// ----- the networked match, frame or no frame -----
// With other people the match runs a little faster or slower to keep step with theirs
// (net.js rate); a stall waits for the network. Each frame plays it on (frame), and so
// does a heartbeat from a Worker (net.js heartbeat) whenever no frame has come for a while:
// a hidden or covered tab draws nothing, but its inputs, ticks and checksums keep going, so
// the others never wait on it and the relay never drops it. Played from the heartbeat, a
// tick is only the simulation (your input standing still): no sound or effects.
let frameAt = performance.now(), beatAt = null, heldSaid = 0;
// No other person in the match (only you and bots): the relay has heard of no other peer
// and no other seat is a person's. Then the Esc menu or Settings can hold the match: the
// relay's clock is the newest tick anyone plays, so it waits too. Someone joining makes a
// peer (net.js: their join, as the relay stamps it), and the match goes on at once.
function netAlone() {
  if (net.latest?.size) return false;
  for (let s = 0; s < match.playerCount; s++) {
    if (s === me) continue;
    const p = match.player(s);
    if (p.seated && !p.bot) return false;
  }
  return true;
}
// While held, a word to the relay now and then, so it never takes the quiet for a frozen
// page (it drops a seated player silent for 6 s): {wait} is what a page waiting says.
function netHold() {
  const now = performance.now();
  if (now - heldSaid < 1000) return;
  heldSaid = now;
  net.flush();
  net.send({ t: "wait" });
}
function netDrive(dt, background) {
  simAcc = Math.min(simAcc + dt * net.rate(match.tick), background ? 2 : 0.5);
  let ran = 0;
  const most = background ? 240 : 40;
  while (simAcc > 0 && ran < most) {
    const moved = background ? quietTick() : tick();
    if (!moved) { simAcc = Math.min(simAcc, TICK); break; }
    simAcc -= TICK; ran++;
  }
  net.flush();
  if (background && ran) { prev = cur; cur = snapshot(); prev = cur; }
  if (ran && gameName) netStatus(performance.now());
  return ran;
}
function quietTick() {
  const moved = net.tick(match, () => packInput(AWAY_INPUT));
  clearTaps();
  return moved;
}
function netBeat() {
  if (crashed || !net || net.closed || still !== null || stepClock !== null) return;
  try {
    { const f = sim.failed || match.failed; if (f) throw f instanceof Error ? f : new Error("the simulation reported a failure"); }
    const now = performance.now(), away = document.hidden || now - frameAt > 200;
    net.away(away);
    if (!away) return;
    // Held by the menu with nobody else in the match: still held with the tab hidden.
    if (menu.open && netAlone()) { netHold(); beatAt = now; return; }
    netDrive(Math.min(2, (now - (beatAt ?? frameAt)) / 1000), true);
    beatAt = now;
  } catch (e) {
    // The same card as a frame that throws (guardedFrame), even with the tab hidden.
    stopOnCrash(e);
  }
}
if (net) heartbeat(netBeat, 16);

// For scripted tests (headless Chrome can't capture the mouse): lookDebug.move(dx, dy)
// is a mouse move, key(code, down) a key, fire(down) the left button, aim(down) the
// middle one; state() is what the HUD shows. A script that drives the game from the start
// screen starts the match (as Play would); the Esc menu still holds it. menu and settings
// are menu.js's (menu.play(), menu.pause(), settings.set(k, v), settings.bind(...)).
let stepClock = null;
let guests = 0;
const autoPlay = () => { if (menu.state === "title") menu.play(); arrived = true; };
window.lookDebug = {
  scene, match, me, look, scoutLook, flight, hud, modern, modernWalk, camera, frameLog, cockpit, things, fx, hitLog, renderer, menu, settings, sound, walkers, shoulder, net,
  hudFake: (name) => { HUD_FAKE = HUD_FAKES[name] ?? null; },
  results, shaderFailures, arrived: () => arrived,
  move: (dx, dy) => { autoPlay(); if (!menu.open) { mouseMove(dx, dy); tips?.look(Math.abs(dx) + Math.abs(dy)); } },
  key: (code, down = true) => { autoPlay(); key(code, down); },
  fire: (down = true) => { autoPlay(); mouseFire = down; },
  aim: (down = true) => { autoPlay(); mouseAim = down; },
  chatter: () => chatter,
  // Matchmaking (seats.rs): someone joins and takes a bot's seat; whoever sits in `slot` leaves.
  join: (name) => { const n = ++guests; return match.join({ peer: 1000 + n, name: name ?? `Guest ${n}` }); },
  leave: (slot) => match.leaveSlot(slot),
  // Stops the display's loop and draws `n` frames `ms` apart on a clock of its own, so a
  // test sees the same frames however slow the machine is.
  step: (n = 1, ms = 1000 / 60) => {
    autoPlay();
    renderer.setAnimationLoop(null);
    stepClock ??= lastTime ?? performance.now();
    for (let i = 0; i < n; i++) frame((stepClock += ms));
  },
  run: (n) => { for (let i = 0; i < n; i++) tick(); prev = cur; },
  // A heavy moment, for measuring: three grenade blasts and two walkers breaking at once.
  stress: () => {
    const c = camera.position, f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    for (let i = 0; i < 3; i++) { const p = c.clone().addScaledVector(f, 10 + i * 4).add(new THREE.Vector3(i * 2 - 2, 0, 0)); blastFx(p.toArray(), 3, 3); }
    [...walkers.values()].slice(0, 2).forEach((w) => fx.shatter(w.walker.shatterSource(), { ...SLIVERS.hector, camera }));
  },
  state: () => ({ hud: cur.hud, mine: [...cur.hectors.values()].find((x) => x.slot === me), hectors: [...cur.hectors.values()], tick: cur.tick, look: { ...look }, flying, third, viewingThird: viewingThird(), scoutLook: { ...scoutLook }, scout: cur.scout, spotted: cur.spotted }),
  scoutView,
};

// ?bench=N: an honest frame cost. A browser's frame rate is capped by the display (and
// headless Chrome paces frames oddly), so after a warm-up this stops the loop and
// renders N frames back to back, then waits for the GPU to finish them all. The result
// is the whole frame's work in milliseconds, main thread plus GPU, with nothing hidden
// behind vsync. 16.7 ms is 60 fps.
if (q.has("bench")) {
  setTimeout(async () => {
    renderer.setAnimationLoop(null);
    const n = Number(q.get("bench")) || 1000;
    const device = renderer.backend.device, gl = renderer.backend.gl;
    const done = () => (device ? device.queue.onSubmittedWorkDone() : Promise.resolve(gl.finish()));
    await done();
    const t0 = performance.now();
    let draws = 0, tris = 0, encode = 0;
    for (let i = 0; i < n; i++) {
      renderer.info.reset();
      renderer._nodes.nodeFrame.update(); // what the animation loop does before each frame
      const e0 = performance.now();
      frame();
      encode += performance.now() - e0;
      draws = renderer.info.render.drawCalls; tris = renderer.info.render.triangles;
      if (i % 250 === 249) await done(); // don't queue more than 250 frames on the GPU
    }
    await done();
    const ms = (performance.now() - t0) / n;
    statsText = `${backend}  ${quality}  bench ${ms.toFixed(2)} ms a frame (${(1000 / ms).toFixed(0)} fps), main thread ${(encode / n).toFixed(2)} ms  ${draws} draws  ${(tris / 1000).toFixed(0)}k tris  ${renderer.domElement.width}×${renderer.domElement.height}`;
    window.__avaraBench = { backend, quality, ms, main: encode / n, draws, tris, w: renderer.domElement.width, h: renderer.domElement.height };
    document.title += " (bench done)";
  }, Number(q.get("warm") ?? 9000));
}
