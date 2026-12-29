/* AXI - World 1-1 playable prototype.
 *
 * The player character is Maisie, an axolotl, and her sister is Junie. The code
 * and the asset filenames still say "axi": that is the game's title and the name
 * of the sprite sheet, not the character, and renaming those would churn the
 * atlas keys and every asset path for nothing.
 *
 * Input and camera follow docs/GAME_DESIGN.md: a Roblox-style dynamic
 * thumbstick, A and B, a fixed 9-tile vertical field, and the forgiveness
 * windows touch requires. Art comes from atlas.png, packed by tools/pack_atlas.py.
 */
import { Sheet } from './sprite.js?v=7ce8ad8feb';

import { Sound, Music } from './sound.js?v=7ce8ad8feb';
import { Dialog } from './dialog.js?v=7ce8ad8feb';
import { Title, PANEL_ROWS } from './title.js?v=7ce8ad8feb';
import { load as loadSettings, save as saveSettings, FPS_CHOICES, JUMP_CHOICES } from './settings.js?v=7ce8ad8feb';
import { paletteFor } from './palette.js?v=7ce8ad8feb';
import { Telemetry, levelHash } from './telemetry.js?v=7ce8ad8feb';
import { t as say, detect, setLocale, locale, LOCALES } from './i18n.js?v=7ce8ad8feb';

// The world, in order. Clearing a stage's shrine moves to the next one; after
// the last, the game returns to the title rather than pretending there is more.
const STAGES = [
  { world: 1, stage: 1, name: 'stage.1', url: 'levels/1-1_first_hops.txt' },
  { world: 1, stage: 2, name: 'stage.2', url: 'levels/1-2_under_the_roots.txt' },
  { world: 1, stage: 3, name: 'stage.3', url: 'levels/1-3_treetop_pond.txt' },
];
// Every key the game listens to, in one place, so that what the title screen
// prints and what the game responds to cannot drift apart.
//
// Up is movement and nothing else. It used to be a third way to jump, which
// made vines unclimbable on a keyboard: the press that grabbed the vine also
// buffered a jump, and the jump fired on the next frame and flung her off it
// sideways. Hold up at a vine, and she simply never got on.
const KEYS = {
  left:    ['ArrowLeft', 'KeyA'],
  right:   ['ArrowRight', 'KeyD'],
  up:      ['ArrowUp', 'KeyW'],
  down:    ['ArrowDown', 'KeyS'],
  jump:    ['Space', 'KeyZ', 'KeyK'],
  // The B button, which nothing reads yet: there is no run and no second
  // ability. It stays bound so the hook is there, and stays off the title
  // screen's legend, because a key listed as doing something had better.
  run:     ['KeyX', 'KeyJ'],
  restart: ['KeyR'],
  pause:   ['Escape', 'KeyP'],
};
const OWNED = new Set(Object.values(KEYS).flat());

// The game's own clock: the page's, less every millisecond spent paused. Every
// timer in the game is a timestamp compared with "now" -- the stage card, the
// star, a boss's rest, a buffered jump -- so stopping time is one subtraction
// here rather than a pause flag in forty places.
let pausedMs = 0;
const clock = () => performance.now() - pausedMs;

// A gamepad, in the standard mapping every browser reports for anything that
// looks like an Xbox or PlayStation pad. Indices rather than names, because
// that is what the API gives: 0 and 3 are the bottom and top face buttons, 1
// and 2 the right and left, 8 is Back/Select, 9 is Start, 12-15 the d-pad.
const PAD = {
  jump: [0, 3], run: [1, 2], start: [9], restart: [8],
  langPrev: [4], langNext: [5],      // shoulders, for the title screen only
  up: 12, down: 13, left: 14, right: 15,
  dead: 0.28,           // sticks rest off centre; this is a generous floor
};

/** The stage to start on, which ?lvl=1-3 can move for testing. */
function startStage() {
  const want = new URLSearchParams(location.search).get('lvl');
  if (!want) return STAGES[0];
  const m = /^(\d+)[-_ ]?(\d+)$/.exec(want.trim());
  const hit = m && STAGES.find(s => s.world === +m[1] && s.stage === +m[2]);
  if (hit) return hit;
  console.warn(`?lvl=${want} is not a stage; starting at 1-1. ` +
               `Try: ${STAGES.map(s => `${s.world}-${s.stage}`).join(', ')}`);
  return STAGES[0];
}
/** Where to drop Maisie, for testing: ?x=113 puts her at column 113.
 *
 * `y` is the row her feet stand on and defaults to the burrow's, which is
 * usually what you want -- naming a column is the tedious part. It moves the
 * stage's SPAWN rather than her position, so dying puts her back where you
 * dropped her instead of at the front door two hundred tiles away.
 */
function startDrop() {
  const q = new URLSearchParams(location.search);
  if (!q.has('x')) return null;
  const x = parseFloat(q.get('x')), y = parseFloat(q.get('y'));
  if (!isFinite(x)) { console.warn(`?x=${q.get('x')} is not a number; ignoring it.`); return null; }
  return { x, y: isFinite(y) ? y : null };
}
const DROP = startDrop();
// `?debug` puts the frame counter and the input latency back on screen.
const DEBUG = new URLSearchParams(location.search).has('debug');

const START = startStage();
// The boot line says which stage it is loading, which `?lvl=` can change --
// it was hard-coded to World 1-1 and said so whatever you asked for.
if (typeof document !== 'undefined') {
  const boot = document.getElementById('boot');
  if (boot) boot.textContent = `Loading World ${START.world}-${START.stage}\u2026`;
}
let STAGE = START;
const CARD_MS = 2300;
const CLAY_BREAK_MS = 260;      // how long a smashed cell spends coming apart

// Mr Frog, at the portal at the end of 1-1. He is the first friend, and the
// shape the rest of them follow: met at the end of one stage, walked home at
// the start of the next, and then Maisie goes on.
const MEET_FROG = [
  { s: 'meet.1', who: 'frog', art: 'npc/frog_idle' },
  { s: 'meet.2' },
  { s: 'meet.3', who: 'frog', art: 'npc/frog_idle' },
  { s: 'meet.4' },
  { s: 'meet.5' },
  { s: 'meet.6', who: 'frog', art: 'npc/frog_idle' },
];

// His son arrives, and what he shouts depends on where Maisie is when he gets
// there: standing in the arena, or inside his father.
// The moment he goes down, before his son is anywhere near. He had one line
// before this and it was the challenge, which the fight had already answered
// -- being stomped twice and then announcing lunch again reads as a boss who
// did not notice he lost.
const KING_OUCH = [
  { s: 'ouch.1', who: 'king', art: 'boss/sir_croaks_idle/0' },
];
// The last stomp, once the stars have gone and he has sat with it a moment.
const KING_MAD = [
  { s: 'king.mad', who: 'king', art: 'boss/sir_croaks_idle/0' },
];
const KING_STOP = [
  { s: 'stop.1', who: 'frog', art: 'npc/frog_idle' },
  { s: 'stop.2', who: 'frog', art: 'npc/frog_idle' },
];
const KING_SPIT = [
  { s: 'spit.1', who: 'frog', art: 'npc/frog_idle' },
  { s: 'spit.2', who: 'frog', art: 'npc/frog_idle' },
];

// What he says when she walks into his arena. One line, because the fight is
// what she came for and a boss who makes a speech first is a boss you are
// waiting out.
const KING_CHALLENGE = [
  { s: 'king.challenge', who: 'king', art: 'boss/sir_croaks_idle/0' },
];

// The Frog King, once his son has run in and stopped the fight. This is where
// the game says what it is about.
const KING_TALK = [
  { s: 'king.1', who: 'king', art: 'boss/sir_croaks_idle/0' },
  { s: 'king.2', who: 'king', art: 'boss/sir_croaks_idle/0' },
  { s: 'king.3' },
  { s: 'king.4', who: 'king', art: 'boss/sir_croaks_idle/0' },
  { s: 'king.5' },
  { s: 'king.6', who: 'king', art: 'boss/sir_croaks_idle/0' },
  { s: 'king.7' },
  { s: 'king.8', who: 'frog', art: 'npc/frog_idle' },
  { s: 'king.9', who: 'king', art: 'boss/sir_croaks_idle/0' },
];

const FROG_HOME = [
  { s: 'home.1', who: 'frog', art: 'npc/frog_idle' },
  { s: 'home.2', who: 'frog', art: 'npc/frog_idle' },
  { s: 'home.3' },
];

// Maisie opens the game by noticing her sister is gone. Short lines: this is a
// platformer, and the player came to run.
const OPENING = [
  { s: 'open.1', who: 'maisie' },
  { s: 'open.2', who: 'maisie' },
  { s: 'open.3', who: 'maisie' },
  { s: 'open.4', who: 'maisie' },
];
// Two, not three. Three is what phones and tablets report, and it is 2.25x
// the pixels of two for a difference nobody can see on a screen dense enough
// to claim it -- paid every frame, on the hardware least able to pay it. The
// art is soft-edged and the tiles are pre-scaled, so there is no pixel grid
// here for a third sample to land on.
const MAX_DPR = 2;
// Under this many device pixels per tile, the small sheet has everything
// the screen can show. A phone in landscape is 89; a fullscreen laptop 240.
const SMALL_ATLAS_PER_TILE = 140;
const ROWS = 9;              // fixed vertical field
const MAX_COLS = 18;         // horizontal cap

// ---------------------------------------------------------------- tuning ---
// Units are tiles and seconds.
const T = {
  dewPerLife: 50,           // what a Dewdrop is actually for
  runSpeed: 7.5, deadZone: 0.18,
  accel: 34, decel: 30, airAccel: 22,
  gravity: 52, maxFall: 26,
  jumpV: 18.3, jumpCut: 0.42, vineReach: 2.33, vineGroundGrab: 1.3, starRun: 1.25, starJump: 1.08,
  minJumpMs: 90, maxHoldMs: 300,
  bufferMs: 133, coyoteMs: 100,
  swimSpeed: 5.2, swimAccel: 26, swimDrag: 4.0, buoyancy: 7.0, burstV: 9.5,
  burstOut: 14.5,           // the same stroke, aimed up and near the surface
  waterLaunchDepth: 1.6,    // how near the surface that counts as "near"
  waterLeap: 0.95,          // a leap off the surface, as a share of a full jump
  waterCoyoteMs: 140,       // and it still counts just after her feet leave it
  vineRegrabMs: 320,        // after letting go, she cannot grab the same vine
  climbSpeed: 4.2,
  // Mario's rule: a stomp bounces you, and holding the button bounces you as
  // high as a jump. Letting go gives you roughly three quarters of it. A single
  // fixed bounce, which is what this was, gives the player no say in where they
  // land and makes a chain of enemies something that happens to you rather than
  // something you steer.
  stompBounce: 13.7, stompBounceHeld: 18.3,
  enemyH: 0.85,             // how tall a bug is, for touching one
  walkSpeed: 1.7, shellSpeed: 11.0, flySpeed: 3.4, flyRange: 6, swimEnemySpeed: 2.6, swimRange: 7,
  // How long a plug stands with nothing left that can open it before the stage
  // grows a new Glowgrub, and how far behind its own starting point a ball is
  // still counted as that plug's key rather than as one that has been lost.
  keyRegrowMs: 2200, keyReach: 8,
  shellBounces: 4,          // rebounds a kicked ball gets before it is spent
  // The King. He does not have hit points: the fight ends after two of
  // anything -- two stomps landed, or two swallowings survived -- because what
  // ends it is his son arriving, not his health running out.
  kingHits: 2, kingEats: 2,
  kingTellMs: 420, kingStunMs: 1500,
  kingRestMs: 1100, kingSink: 0.1, kingMadPauseMs: 650, kingMarkApart: 3, kingW: 1.5, kingH: 2.4, kingLandMs: 300,
  kingTongueMs: 560, kingTongueOut: [0.22, 0.62], kingTongueReach: 3.2,
  // Being swallowed: the chomp, the struggle, and the way out. The hold has an
  // end of its own, because a player who does not understand the prompt must
  // not be stuck inside a frog for ever.
  kingChompMs: 300, kingSpitMs: 460, kingHoldMaxMs: 9000,
  kingMashes: 9, kingMashDecay: 1.5, kingSpitV: 13.5, kingSpitX: 4.5,
  squashMs: 950,            // a flattened enemy lingers, then fades out
  invulnMs: 1300,
  respawnGraceMs: 2600,     // the blink after a respawn: time to look before anything can hurt
  dyingMs: 2100,            // the pause a death is owed before the stage resets
  bodyW: 0.72, bodyH: 0.86, bigH: 1.30,
  // How much bigger she is drawn when big. The sprite and her footprint
  // both read from this, so they cannot disagree about how wide she is.
  bigScale: 1.42,
  duckH: 0.72,              // a big Maisie folded down fits where a small one walks
  slideDecel: 7.5,          // a slide keeps its momentum and gives it up slowly
  slideMin: 3.0,            // below this she is simply crouching, not sliding
  crouchFactor: 0.40,       // a crouch-walk, so a duck is never a dead end
  // How far above its first water row a pond with pads is painted: to where
  // the bank's grass fringe gives way to earth, so the surface meets the edge
  // of the land instead of standing level with the tips of the grass.
  waterBrim: 0.6,
  grassBite: 0.06,          // how far a planted thing sinks into the turf
  // The pond, painted a second time over whatever is swimming in it. Thin
  // enough to read a pink axolotl straight through, thick enough that she is
  // plainly under something.
  waterFilm: 0.2,
  shimmer: 0.045,           // how far each band of depth slides, in tiles
  shimmerMs: 620,           // how fast it breathes
  shimmerRows: 1.15,        // and how far the phase turns per row of depth
};

const C = {
  zoneW: 0.5,                     // left of this is the stick, right of it is jump
  tiltDead: 4, tiltFull: 20,      // degrees of roll: nothing under, full speed at
  baseR: 52, knobR: 26, maxDefl: 44, dead: 8, edgeClamp: 64,
  aR: 38, bR: 34, aRight: 88, aBottom: 76, bDx: -96, bDy: -20,
  aRBig: 60, aRightBig: 104, aBottomBig: 96,
  hitPad: 10, margin: 18, idleFadeMs: 3000,
};

// Every colour in the game comes from the world's palette, which is measured
// off that world's tile sheet. See web/palette.js.
const PAL = paletteFor(STAGE.world);

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// A lily pad is drawn a little wider than its cell, so the run of them
// reads as overlapping leaves rather than as a row of tiles. Both the pad
// and the water that has to meet it are measured through this, or they
// disagree about where its underside is.
const PAD_TILES = 1.1;
// The flag. The pole reaches a little above the top of the stalk so the
// finial clears the highest point she can grab, and the pennant is sized
// against a tile rather than against the pole.
const POLE_OVERSHOOT = 0.45;
// How thick the pole is, in tiles. A design choice, not a measurement: there
// is no pole art left to measure. The old drawing's shaft came to 0.085 of a
// tile once its leafy box was stretched, which is a wire.
const POLE_TILES = 0.17;
const BANNER_TILES = 1.05;
const FLAG_EASE = 5.0;      // how fast the pennant slides to meet her
// Which standing things lean in the wind, and how far: [radians, hz]. A reed
// is tall and light and moves most; a flower is low and moves a little. Each
// one is given its own phase from where it stands, or a bank of reeds sways
// in lockstep like a chorus line.
// The surface, as three rolling lines. Amplitude and wavelength are in tiles,
// speed is radians a second, and the last two are how strong and how thick.
// The foam line sits on the waterline; the two glints ride just under it.
// Her breath. A burst when she goes under, then one every few seconds for as
// long as she stays down -- irregular, because a breath on a metronome is a
// machine and not a small animal holding one.
const BUBBLE = {
  minMs: 5000, maxMs: 7000,   // how long between breaths
  each: [4, 7],               // how many go up at once
  rise: 2.1,                  // tiles a second, before the size bonus
  life: 2600,                 // and how long one lasts if it never surfaces
};
// How far down the light goes, in tiles. Below this the pond is one colour.
const WATER_LIT = 2.2;
const CREST = [
  [0.030, 2.6, 0.9, 0.85, 0.055, 0],
  [0.022, 1.5, 1.5, 0.30, 0.030, 1],
  [0.042, 4.1, 0.6, 0.22, 0.026, 1],
];
const SWAY = {
  cattail: [0.055, 0.28],
  flower: [0.035, 0.36],
};
// The sky is not a photograph. Clouds travel, and they do not travel
// together: each row goes at its own rate because it is at its own depth,
// and within a row each cloud carries a slow wander of its own, so
// neighbours pull apart and close up again instead of sliding along like a
// printed strip.
//
// The wander is a bounded drift and not a speed of its own, because a row of
// clouds with genuinely different speeds is a row that eventually bunches
// into one clump with a hole behind it. Tiles a second, and tiles either
// side, at the far row; the near row scales both by its parallax.
const CLOUD_DRIFT = 0.055;
const CLOUD_WANDER = 0.42;
// Where the portal sits in the shrine's own box, and how big it is, as
// fractions of that box. Found by masking the shrine for pale desaturated
// stone and taking the carved panel out of the middle of it -- so it is a
// measurement, but of a piece of art that could be redrawn. If the shrine
// changes and the panel moves, these move with it.
// The game over. Not a panel with a word on it: the screen falls away into
// space, she races through the stars, and a star with a wand gives her another
// go. The beats are named so the timing can be read rather than counted.
const OVER = {
  fade: 520,        // the world goes out
  arrive: 1000,     // a light comes out of the distance
  lift: 1850,       // ...and raises its wand
  line: 2100,       // "one more try, little one"
  grant: 2800,      // the wand comes down, and the spark goes out to her
  end: 4600,        // and she is back at the start of the stage
};
// The star's bonus, between one stage and the next. Find all three gems in a
// stage and the star takes them and lets you spin its pictures, the way the
// card game in Super Mario Bros. 3 does: three rows sliding past, one tap to
// stop each, and the picture they make is the prize. Miss a gem and it comes
// out anyway, to say you will find them next time.
const BONUS = {
  fade: 480,        // the shrine goes out
  arrive: 350,      // the star starts to come in
  gems: 1150,       // the gems she found fly up to it, one after another
  gemGap: 220,
  gemFly: 560,
  line: 1900,       // "all three! let's spin the stars!"
  spin: 1900,       // ...and the reels start turning
  listen: 2250,     // a press still held from the stage cannot stop a reel
  autoStop: 8000,   // a reel left alone this long (since the last press) stops itself
  pressGap: 220,    // one press stops one reel, however it arrives
  settle: 260,      // a stopped reel eases onto the picture nearest the frame
  prize: 350,       // the beat between the last reel landing and the prize
  leaveMin: 1300,   // after the result, a tap moves on...
  leaveMax: 3800,   // ...and so does waiting
  missLine: 1500,   // with fewer than three, the line comes a little sooner
  missMin: 2300,
  missMax: 4800,
  starMs: 10000,    // how long star power lasts at the start of the next stage
};
// The pictures, in the order they slide past. All three are art the game
// already has: the bloom that makes her big, the star, and the gem.
const BONUS_PICS = ['flower', 'star', 'gem'];
// Pictures per second, one per reel, left to right. All three roll the same
// way, as a machine's do, and each is quicker than the one before it, so the
// last stop is the hard one.
const BONUS_SPEED = [2.2, 2.8, 3.4];
const BONUS_PRIZE = { flower: 'big', star: 'star', gem: 'life' };

// The star's sky, in layers. Near dots are bigger, brighter and travel
// faster; far ones are barely there. Depth on a flat screen is parallax and
// almost nothing else, which is why this is three passes and not one field
// of evenly scattered points.
//
//   n      how many
//   r      radius, as a fraction of the short side of the screen
//   drift  screen widths a second, before the arrival easing
//   alpha  at its brightest, before the twinkle
const SKY_LAYERS = [
  { n: 70, r: 0.0015, drift: 0.012, alpha: 0.38 },
  { n: 44, r: 0.0026, drift: 0.030, alpha: 0.62 },
  { n: 22, r: 0.0042, drift: 0.058, alpha: 0.92 },
];
const STUN_STARS = 5;   // round a stunned boss's head
const CARD_MOTES = 34;  // Dewdrops drifting up through the stage card
const ARENA_SLIDE_MS = 700;  // the least the view spends crossing into the King's arena
// A Glowgrub growing back digs its way out of the ground: `ms` in all, the
// first `rise` of it (as a fraction) the dirt going before he shows, and
// `clods` bits of earth thrown up.
// The bloom a seed pod gives -- a drawn flower (see drawBloom): a flower, since
// it comes out of a flower pod, and a full round one, where the flat lily it
// replaced was too slight to notice. How long it sits on the pod once it has come up
// (seconds), how fast it walks off (tiles a second, a little quicker than a
// bug, so it is a chase), and how wide it is drawn.
const BLOOM = { wait: 0.45, speed: 2.3, size: 1.25 };
// The star a star pod gives: how fast it travels sideways and how high it
// bounces (tiles a second), which is about a tile -- so in a low room it is
// catchable, and in the open it is a chase.
const STAR_ITEM = { speed: 2.4, bounce: 7.2 };
// How long a Dewdrop shaken off the goal stalk is in the air.
const FLAG_DROP_MS = 750;
const EMERGE = { ms: 1500, rise: 0.4, clods: 22 };
// The King's landings shake the world. A fall shorter than minFall (tiles) is
// a hop and does nothing; at fullFall and beyond the shake is at its largest,
// `tiles` of a tile each way, gone in `ms`.
const QUAKE = { minFall: 1.5, fullFall: 4.5, tiles: 0.26, ms: 420 };
// ...and kick up dust: puffs rolling out from under his feet either side,
// bigger and further the harder he came down, gone in `ms`.
const DUST = { ms: 560, puffs: 7 };
// The view locking onto the arena: it keeps the speed it had, never slower
// than this, and brakes this hard (tiles per second squared) as it arrives.
const CAM_LOCK = { minSpeed: 3.0, brake: 7.0 };
const SIGN_SPIN_MS = 2500;   // a checkpoint sign turning to its tick
const SIGN_TURNS = 5;        // whole turns before the half that swaps the face

const PORTAL_AT = [0.505, 0.705];
const PORTAL_R = [0.165, 0.125];
const hash = n => ((Math.sin(n * 127.1) * 43758.5453) % 1 + 1) % 1;

// ------------------------------------------------------------------ level ---
class Level {
  constructor(text) {
    this.hash = levelHash(text);     // which version of the stage this is, for the telemetry
    const lines = text.split('\n').filter(l => l && !l.startsWith(';'));
    this.rows = lines.map(l => l.replace(/\s+$/, ''));
    this.h = this.rows.length;
    this.w = Math.max(...this.rows.map(r => r.length));
    this.rows = this.rows.map(r => r.padEnd(this.w, '.'));
    this.opened = new Set();
    this.taken = new Set();
    this.pearlsTaken = new Set();   // Moon Pearls found this run: a death leaves them found
    this.bossAt = null;             // where a boss stands, if this stage has one
    this.bossArena = [0, 0];        // and how far along the ground he may hop
    this.friendAt = null;           // where a friend is waiting, if one is
    this.friendHome = null;         // and where a friend they gained belongs
    this.broken = new Set();        // clay that has been knocked through
    this.brokenAt = new Map();      // and when each cell of it went
    this.spawn = { x: 2.5, y: 7 };
    this.enemies = [];
    this.totalPearls = 0;

    // A column holding any water is a pond and has a floor. A column with none
    // is a pit, open all the way down.
    //
    // waterTop is where the pond's surface is, which is what lets the renderer
    // fill a cell that holds something. A Moon Pearl on the pond floor replaces
    // the 'w' in the map, so drawing water only where the map says 'w' punches a
    // hole in the pond exactly where the pearl is.
    this.closedBelow = new Array(this.w).fill(false);
    this.waterTop = new Array(this.w).fill(Infinity);
    this.waterBottom = new Array(this.w).fill(Infinity);
    for (let x = 0; x < this.w; x++) {
      for (let y = 0; y < this.h; y++) {
        const c = this.rows[y][x];
        if (c === '~' || c === 'w') { this.closedBelow[x] = true; this.waterTop[x] = y; break; }
      }
      if (this.waterTop[x] === Infinity) continue;
      let y = this.waterTop[x];
      while (y < this.h && this.rows[y][x] !== '#') y++;
      this.waterBottom[x] = y;          // the pond floor, or the world's
    }
    // Columns where the water is *painted* a little higher than it is.
    //
    // A lily pad occupies the row above the surface -- it has to, because its
    // leaf is what Maisie stands on and she must stand above the water, not in
    // it. That left every pad hanging a full tile over the pond with a stripe
    // of sky underneath: a lily pad floating in the air.
    //
    // The pond is painted up to meet the pad instead. Not a whole row, which
    // turns every pad into a blue pedestal sticking out of the pond: exactly as
    // far as the leaf is thick, so the water reaches the pad's underside and
    // the pad covers the join. Only the painting changes; isSubmerged still
    // reads waterTop, so standing on a pad is still standing on something.
    // A whole pond at a time, not a column at a time. Lifting only the columns
    // under a pad notches the surface: every pad gets a little blue plinth and
    // the water between them drops away. A pond has one surface.
    this.waterLift = new Array(this.w).fill(0);
    for (let x = 0; x < this.w; x++) {
      if (!isFinite(this.waterTop[x])) continue;
      let end = x;
      while (end + 1 < this.w && isFinite(this.waterTop[end + 1])) end++;
      let pads = false;
      for (let i = x; i <= end; i++) {
        const t = this.waterTop[i];
        if (t > 0 && this.rows[t - 1][i] === '=') pads = true;
      }
      if (pads) for (let i = x; i <= end; i++) this.waterLift[i] = 1;
      // ...but not under the bank. A column whose waterline already runs
      // beneath a solid tile has no pad above it and nothing to reach up to:
      // lifting it paints the pond three quarters of a tile UP OVER the
      // ground, which is what "water in front of the land" was -- 81 columns
      // of it along 1-3's shore. There the water meets the underside of the
      // land, which is where a pond ends, and needs no help to do it.
      // ...but only ONE column into the bank on each side.
      //
      // Dropping every such column was right about 1-3 and wrong about a small
      // pond: the frog's pool in 1-2 is five wide with pads over the middle
      // three, so the middle rose to meet the pads and the two bank columns
      // stayed a tile lower. One pond with its surface at two heights, and the
      // step between them standing in open air -- a plus sign of water.
      //
      // Lifting them all is what 1-3 forbids: eighty-one columns of its shore
      // run under land, and lifting those paints the pond up over the beach.
      // So the water laps against the bank it actually touches and no further.
      // One column is a waterline meeting a wall; eighty-one is a flood.
      const open = [];
      for (let i = x; i <= end; i++) {
        const t = this.waterTop[i];
        open[i] = !(t > 0 && this.isSolid(i, t - 1));
      }
      for (let i = x; i <= end; i++) {
        if (open[i]) continue;
        const laps = (open[i - 1] && this.waterLift[i - 1]) ||
                     (open[i + 1] && this.waterLift[i + 1]);
        if (!laps) this.waterLift[i] = 0;
      }
      x = end;
    }
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const c = this.rows[y][x];
        if (c === 'E') this.spawn = { x: x + 0.5, y: y + 1 };
        if (c === 'm') this.enemies.push({ kind: 'mudbug', x: x + 0.5, y: y + 1 });
        if (c === 'g') this.enemies.push({ kind: 'glowgrub', x: x + 0.5, y: y + 1 });
        // A Dragonfly keeps the row it was placed on and patrols it between the
        // walls either side, which is what makes its lane readable from a
        // distance: you can see where it will be before you commit to a jump.
        if (c === 'y') this.enemies.push({ kind: 'dragonfly', x: x + 0.5, y: y + 1, flies: true, home: x + 0.5 });
        // A Nibbler holds its depth and turns at the edge of its own water, so
        // it cannot wander out of the pond or up to the surface she swims along.
        if (c === 'n') this.enemies.push({
          kind: 'nibbler', x: x + 0.5, y: y + 1, swims: true, home: x + 0.5 });
        if (c === 'P') this.totalPearls++;
        // 'F' is a friend waiting in this stage; 'L' is a home a friend keeps.
        if (c === 'K') this.bossAt = { x: x + 0.5, y: y + 1 };
        if (c === 'F') this.friendAt = { x: x + 0.5, y: y + 1 };
        if (c === 'L') this.friendHome = { x: x + 0.5, y: y + 1 };
      }
    }

    // Every connected plug of clay, and the Glowgrub whose ball is meant to
    // open it -- the last one standing before the plug.
    //
    // A plug is a lock, and a lock needs a key that exists. Knowing which key
    // belongs to which lock is what lets the stage tell, later, that the key
    // has been lost: see Game.regrowKeys.
    this.clayRuns = [];
    const seenClay = new Set();
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.rows[y][x] !== 'x' || seenClay.has(this.key(x, y))) continue;
        const cells = [], stack = [[x, y]];
        let x0 = x;
        while (stack.length) {
          const [cx, cy] = stack.pop();
          if (cx < 0 || cy < 0 || cx >= this.w || cy >= this.h) continue;
          const k = this.key(cx, cy);
          if (seenClay.has(k) || this.rows[cy][cx] !== 'x') continue;
          seenClay.add(k); cells.push(k); x0 = Math.min(x0, cx);
          stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
        }
        let key = null;
        for (const e of this.enemies) {
          if (e.kind === 'glowgrub' && e.x < x0 && (!key || e.x > key.x)) key = e;
        }
        this.clayRuns.push({ x0, cells, key, lostAt: 0 });
      }
    }

    // The world's horizon: the terrain row the level stands on most often.
    //
    // The far background band is painted against this, not against the bottom of
    // the viewport. Tying it to the viewport was what made everything in it
    // hang in the air: the band's own ground came out above the ground the
    // player walks on, so its lily canopies, stumps and logs floated. A backdrop
    // belongs to the world, so it is measured from the world.
    // Found from the bottom upwards. Scanning down from the top finds the first
    // solid cell, which in a stage with a roof is the roof: 1-2 reported its
    // horizon as row 0 and would have painted the backdrop above the ceiling.
    // Water counts as the world's floor as well as terrain does. 1-3 stands on a
    // pond rather than on ground, and with terrain alone it had no horizon at
    // all and fell back to the bottom of the map, which would have sunk the
    // backdrop under the water the stage is played above.
    const tally = new Map();
    for (let x = 0; x < this.w; x++) {
      let y = this.h - 1;
      const floorish = c => c === '#' || c === 'w' || c === '~';
      if (!floorish(this.rows[y][x])) continue;
      while (y >= 0 && floorish(this.rows[y][x])) y--;
      tally.set(y + 1, (tally.get(y + 1) || 0) + 1);
    }
    this.horizon = this.h - 2;
    let best = 0;
    for (const [row, n] of tally) if (n > best) { best = n; this.horizon = row; }

    // Mossy banks are the one piece of decor you can stand on, so they carry
    // real collision: a one-way run across the two cells their mound covers,
    // two tiles above the ground they sit on. One-way and not solid, because
    // the point is that you can either walk past one at ground level or hop up
    // onto it, and a solid block would stop you doing the first.
    //
    // The cells are derived here rather than authored, so the map stays a map
    // of the world and the platform can never drift away from the art.
    this.perches = new Set();
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.rows[y][x] !== 'k') continue;
        let b = y + 1;
        while (b < this.h && this.rows[b][x] !== '#' && this.rows[b][x] !== '=') b++;
        if (b >= this.h) continue;
        for (let i = 0; i < BANK_CELLS; i++) this.perches.add(`${x + i},${b - 1}`);
      }
    }

    // Mushrooms and boulders, the same way: authored as one letter standing
    // on the ground, and the cells they fill derived from that.
    //   u  a small mushroom, its cap one tile up and one cell wide
    //   U  a big one, its cap two tiles up and two cells wide
    //   R  a boulder, one cell and a tile high, and solid -- the one piece
    //      of scenery you have to go over rather than past
    // The caps are one-way like the banks: walk under, or hop up.
    this.boulders = new Set();
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const c = this.rows[y][x];
        if (c !== 'u' && c !== 'U' && c !== 'R') continue;
        let b = y + 1;
        while (b < this.h && this.rows[b][x] !== '#' && this.rows[b][x] !== '=') b++;
        if (b >= this.h) continue;
        if (c === 'u') this.perches.add(`${x},${b - 1}`);
        else if (c === 'U') { this.perches.add(`${x},${b - 2}`); this.perches.add(`${x + 1},${b - 2}`); }
        else this.boulders.add(`${x},${b - 1}`);
      }
    }

    // The King's arena runs from wherever he stands out to the gate that holds
    // him in, so the bounds come from the map rather than from a constant that
    // could drift away from it.
    if (this.bossAt) {
      let right = this.w - 2;
      for (let x = Math.floor(this.bossAt.x); x < this.w; x++) {
        if (this.rows.some(r => r[x] === 'G')) { right = x - 1.5; break; }
      }
      // ONE SCREEN, ending at the gate. It used to run left until the ground
      // ran out, which on a stage whose bank reaches the far wall meant the
      // whole back half of the level: he could hop eighty tiles away from her
      // and the camera would follow him out of his own fight. The arena is
      // what the game can show at once, and no more.
      const left = Math.max(1.5, right - (MAX_COLS - 2));
      this.bossArena = [left, right];
      // Where she has to cross to start it, and where the view sits once she
      // has. Both come off the arena, so moving the gate moves the fight.
      this.arenaAt = left;
    }

    // The first cherry tree in the stage -- leftmost, which is the one the
    // player meets first, not the first the row scan happens to reach.
    // Something is hidden in it.
    this.secretTree = null;
    for (let x = 0; x < this.w && !this.secretTree; x++) {
      for (let y = 0; y < this.h; y++) {
        if (this.rows[y][x] === 't') { this.secretTree = { x, y }; break; }
      }
    }

    // The goal stalk: the column Maisie grabs, and how far up and down it runs.
    this.stalk = null;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.rows[y][x] !== 'p') continue;
        if (!this.stalk) this.stalk = { x, top: y, bottom: y };
        else { this.stalk.top = Math.min(this.stalk.top, y); this.stalk.bottom = Math.max(this.stalk.bottom, y); }
      }
    }

    // Runs of one-way platform, so a long run can be drawn as the log it is
    // rather than as six lily pads in a line.
    this.runs = [];
    for (let y = 0; y < this.h; y++) {
      let x = 0;
      while (x < this.w) {
        if (this.rows[y][x] === '=') {
          const x0 = x;
          while (x < this.w && this.rows[y][x] === '=') x++;
          this.runs.push({ y, x0, x1: x - 1 });
        } else x++;
      }
    }
  }
  at(x, y) {
    if (y >= this.h) {
      if (x < 0 || x >= this.w) return '.';
      return this.closedBelow[x] ? '#' : '.';
    }
    // Above the level is open sky. A ceiling here is what stopped Maisie jumping
    // on the upper route; the level carries its own headroom instead.
    if (y < 0) return '.';
    if (x < 0 || x >= this.w) return '#';
    return this.rows[y][x];
  }
  isSolid(x, y) {
    const c = this.at(x | 0, y | 0);
    // 'x' is clay and 'G' is the arena gate. Both are solid until something
    // opens them, and both remember that in the same place.
    if (c === 'x' || c === 'G') return !this.broken.has(this.key(x | 0, y | 0));
    if (this.boulders && this.boulders.has(`${x | 0},${y | 0}`)) return true;
    return c === '#' || c === 'o' || c === 'O' || c === 'q';
  }
  /** Dried clay: solid, and the only thing a kicked shell can open. */
  isClay(x, y) {
    return this.at(x | 0, y | 0) === 'x' && !this.broken.has(this.key(x | 0, y | 0));
  }
  /** Smash the whole plug a shell just hit, not the one cell it touched.
   *
   * A plug is as tall as the corridor it fills, and a rolling shell only ever
   * meets the bottom of it. Breaking a single cell left the wall standing with
   * a notch in it and the way still shut, which is not a puzzle, it is a bug
   * that looks like one. The connected run goes together.
   */
  breakClay(x, y, now = 0) {
    if (!this.isClay(x, y)) return 0;
    const hx = x | 0, hy = y | 0;
    const stack = [[hx, hy]];
    let n = 0;
    while (stack.length) {
      const [cx, cy] = stack.pop();
      if (!this.isClay(cx, cy)) continue;
      this.broken.add(this.key(cx, cy));
      // Each cell remembers when it went, staggered by how far it is from the
      // hit. The whole plug still opens at once as far as walking through it
      // goes -- it has to, or the way stays shut -- but it comes apart from the
      // point of impact outwards instead of the wall simply ceasing to exist.
      const away = Math.abs(cx - hx) + Math.abs(cy - hy);
      this.brokenAt.set(this.key(cx, cy), now + away * 55);
      n++;
      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
    return n;
  }
  isOneWay(x, y) {
    if (this.perches.has(`${x | 0},${y | 0}`)) return true;
    const c = this.at(x | 0, y | 0);
    // The stump is a one-way, not a solid: Maisie climbs out of it at the start
    // of the stage, and a solid cell would spawn her inside her own front door.
    return c === '=' || c === 'E';
  }
  isWater(x, y) { const c = this.at(x | 0, y | 0); return c === '~' || c === 'w'; }
  isVine(x, y) { return this.at(x | 0, y | 0) === '|'; }
  /** The hollow stump: scenery you can also stand on top of. */
  isStump(x, y) { return this.at(x | 0, y | 0) === 'E'; }
  /** The vine column overlapping a point, and how far it runs. */
  vineAt(x, y) {
    const cx = Math.floor(x);
    let found = null;
    for (let yy = Math.floor(y); yy <= Math.floor(y) + 1; yy++) {
      if (this.isVine(cx, yy)) { found = yy; break; }
    }
    if (found === null) return null;
    // Measured from the vine cell that was actually found. It started from
    // the row probed, which could be the empty row just above the vine -- so
    // the vine's "top" was a row too high, she climbed off the end of it into
    // the air, lost it, fell, grabbed it again with up still held, and
    // stuttered between climbing and falling at the top of every vine.
    let top = found, bottom = found;
    while (this.isVine(cx, top - 1)) top--;
    while (this.isVine(cx, bottom + 1)) bottom++;
    return { x: cx, top, bottom };
  }
  /** Under the surface of a pond, whatever the cell happens to contain. */
  isSubmerged(x, y) {
    if (x < 0 || x >= this.w || y >= this.h) return false;
    return y >= this.waterTop[x] && !this.isSolid(x, y);
  }
  /** The lowest ground line under a sprite standing at column cx, w tiles wide.
   *
   * Decor is authored one column at a time but drawn two to four tiles wide, so
   * a tree beside a step would plant on the high side and hang over the low one.
   * Taking the lowest surface under its own footprint puts its feet on ground
   * the player can actually see beneath it. Columns with no floor at all are
   * pits, and are ignored: a tree should not fall down a hole it overhangs.
   */
  groundUnder(cx, wTiles, from) {
    const half = wTiles * 0.3;          // the visible base, not the whole canopy
    let row = from;
    for (let x = Math.floor(cx + 0.5 - half); x <= Math.ceil(cx + 0.5 + half); x++) {
      if (x < 0 || x >= this.w) continue;
      let y = from;
      while (y < this.h && this.rows[y][x] !== '#' && this.rows[y][x] !== '=') y++;
      if (y < this.h && y > row) row = y;
    }
    return row;
  }

  key(x, y) { return y * this.w + x; }
  runAt(x, y) { return this.runs.find(r => r.y === y && x >= r.x0 && x <= r.x1); }
}

// ------------------------------------------------------------------ input ---
class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.pointers = new Map();
    this.stick = { active: false, ox: 0, oy: 0, px: 0, py: 0, pulse: 0, lastUse: -1e9, releaseAt: -1e9 };
    this.a = { down: false, pressedAt: -1e9, consumed: true, lastUse: -1e9 };
    this.b = { down: false, pressedAt: -1e9, consumed: true, lastUse: -1e9 };
    this.keys = new Set();
    this.latency = null;
    this.pendingLatency = null;
    this.pad = { on: false, x: 0, y: 0, jump: false, run: false, start: false, restart: false };
    this.padRestart = false;
    this.padLang = 0;
    // Only for the title screen's legend: a pad that has ever announced itself
    // is a pad this player has, even while it is idle enough to vanish from
    // getGamepads between presses.
    this.padSeen = false;
    window.addEventListener('gamepadconnected', () => { this.padSeen = true; });
    // Whether there is a thumb on this screen. A phone starts with the pad up
    // because the pad is the only way to play; a desktop starts without it and
    // never sees it, which is what it asked for by having a keyboard. A hybrid
    // gets it the moment a finger arrives and loses it again on the next key,
    // because the answer is not what the device IS, it is what is being used.
    this.touch = typeof matchMedia === 'function'
      && matchMedia('(pointer: coarse)').matches;

    const opts = { passive: false };
    canvas.addEventListener('pointerdown', e => this.onDown(e), opts);
    canvas.addEventListener('pointermove', e => this.onMove(e), opts);
    canvas.addEventListener('pointerup', e => this.onUp(e), opts);
    canvas.addEventListener('pointercancel', e => this.onUp(e), opts);
    // Tilt, when the player has asked for it. iOS will only ask for motion
    // permission from inside a touch the page is handling -- the end of one,
    // in practice -- so that is where the asking happens: the first touch
    // after tilt is switched on, which is usually the tap that switched it.
    this.tiltOn = false; this.tiltX = 0; this.tiltAsk = false; this.tiltHeard = false;
    const ask = () => {
      if (!this.tiltOn || !this.tiltAsk) return;
      this.tiltAsk = false;
      DeviceOrientationEvent.requestPermission()
        .then(r => { if (r === 'granted') this.listenTilt(); })
        .catch(() => { /* refused, or not a touch it would accept: stays off */ });
    };
    canvas.addEventListener('touchend', ask, opts);
    canvas.addEventListener('click', ask);
    window.addEventListener('keydown', e => {
      // Space scrolls the page and the arrows scroll it too. A game that owns
      // a key has to say so, or the window jumps about under the player.
      if (OWNED.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.touch = false;              // a keyboard needs no thumb pad
      this.keys.add(e.code);
      if (KEYS.jump.includes(e.code)) this.pressA(clock(), e.timeStamp);
      if (KEYS.run.includes(e.code)) this.pressB(clock());
    });
    window.addEventListener('keyup', e => {
      if (OWNED.has(e.code)) e.preventDefault();
      this.keys.delete(e.code);
      if (KEYS.jump.includes(e.code)) this.releaseA();
      if (KEYS.run.includes(e.code)) this.b.down = false;
    });
  }
  /** Put the A button at a point on the screen, while it is being moved. */
  moveA(p) {
    this.aSpot = { x: p.x / this.w, y: p.y / this.h };
    this.layout(this.w, this.h, this.safe);
  }

  /** How the jump is pressed: 'side' (anywhere on the right half), 'big' (a
   * big A button) or 'button' (the A button at its old size). */
  setJump(mode) {
    this.jumpMode = mode || 'side';
    this.aR = this.jumpMode === 'big' ? C.aRBig : C.aR;
    if (this.w) this.layout(this.w, this.h, this.safe);
  }
  layout(w, h, safe) {
    this.w = w; this.h = h; this.safe = safe;
    // A big button sits further in from the corner, so all of it is on
    // the screen and under the thumb.
    const big = this.jumpMode === 'big';
    this.aPos = { x: w - safe.right - (big ? C.aRightBig : C.aRight),
                  y: h - safe.bottom - (big ? C.aBottomBig : C.aBottom) };
    // ...unless the player has put it somewhere else. Kept as a share of the
    // screen, so it lands in the same place after a rotate or on another
    // phone, and held on the screen whatever size the button is.
    if (this.aSpot) {
      const r = (this.aR || C.aR) + 8;
      this.aPos = { x: clamp(this.aSpot.x * w, safe.left + r, w - safe.right - r),
                    y: clamp(this.aSpot.y * h, safe.top + r, h - safe.bottom - r) };
    }
    this.bPos = { x: this.aPos.x + C.bDx, y: this.aPos.y + C.bDy };
    this.hint = { x: safe.left + C.margin + C.baseR + 20, y: h - safe.bottom - C.margin - C.baseR - 20 };
  }
  hit(p, pos, r) { return Math.hypot(p.x - pos.x, p.y - pos.y) <= r + C.hitPad; }
  /** The same, for a rectangle: padded, because a corner button is small. */
  hit2(p, r) {
    const k = C.hitPad;
    return p.x >= r.x - k && p.x <= r.x + r.w + k && p.y >= r.y - k && p.y <= r.y + r.h + k;
  }

  /** Switch tilt assist on or off. On, it listens for the phone's roll --
   * after asking, where the browser insists on being asked. */
  setTilt(on) {
    this.tiltOn = !!on;
    if (!on) { this.tiltX = 0; return; }
    if (this.tiltHeard) return;
    const D = typeof DeviceOrientationEvent !== 'undefined' ? DeviceOrientationEvent : null;
    if (!D) return;
    if (typeof D.requestPermission === 'function') this.tiltAsk = true;
    else this.listenTilt();
  }
  listenTilt() {
    if (this.tiltHeard) return;
    this.tiltHeard = true;
    window.addEventListener('deviceorientation', e => this.onTilt(e));
  }
  /** The phone held sideways, turned like a steering wheel. Which of the
   * sensor's angles that is depends on which way round it is held: beta is
   * the roll of a phone on its side, and it flips sign with the side. */
  onTilt(e) {
    if (!this.tiltOn || e.beta == null) return;
    const ang = (screen.orientation && typeof screen.orientation.angle === 'number')
      ? screen.orientation.angle : (window.orientation || 0);
    const roll = ang === 90 ? e.beta : (ang === 270 || ang === -90) ? -e.beta : (e.gamma || 0);
    const d = Math.abs(roll);
    this.tiltX = d < C.tiltDead ? 0 : Math.sign(roll) * Math.min(1, (d - C.tiltDead) / (C.tiltFull - C.tiltDead));
  }
  onDown(e) {
    e.preventDefault();
    // Taking focus is one of the default actions that preventDefault just
    // cancelled. On a page of our own that costs nothing, because the document
    // already has focus and `window` hears every key. In an IFRAME it costs
    // the keyboard entirely: itch.io serves the game in one, focus starts in
    // the page around us, and cancelling the focus a click would have moved
    // means it stays there. The click still lands and this handler still runs
    // -- so the game reacts to the mouse and is deaf to the keys, which is a
    // long way from looking like a focus problem.
    if (!document.hasFocus()) window.focus();
    this.tapped = true;
    const p = this.local(e), now = clock();
    this.lastTap = p;          // the title screen has one thing worth aiming at
    if (e.pointerType === 'touch' || e.pointerType === 'pen') this.touch = true;
    // A mouse still taps -- that is how a dialogue advances and how the title
    // screen starts -- but it does not work a pad that is not being drawn.
    // An invisible stick that walks her when you click the window is worse
    // than a visible one nobody wants.
    // Moving the A button: a touch on it drags it, and a touch anywhere else
    // (that is not DONE or RESET) puts it there and drags it from there.
    // The pause button, before anything else can claim the touch. Paused,
    // every touch is for the menu: none of it is a stick or a jump.
    if (!this.menu && this.pauseRect && this.hit2(p, this.pauseRect)) {
      this.pauseAsked = true; this.tapped = false;
      return;
    }
    if (this.placeMode) {
      if (this.placeGuard && this.placeGuard(p)) return;
      this.pointers.set(e.pointerId, 'place');
      this.moveA(p);
      return;
    }
    if (!this.touch || this.menu) return;
    // The right half of the screen is the jump button, all of it. A small
    // round button in a corner is a target, and a thumb that is watching the
    // game misses targets; a half of the screen it cannot miss.
    const side = (this.jumpMode || 'side') === 'side';
    if (side ? p.x >= this.w * C.zoneW : this.hit(p, this.aPos, this.aR || C.aR)) {
      this.pointers.set(e.pointerId, 'a'); this.pressA(now, e.timeStamp);
    }
    // With a button, the rest of the right half is not the stick either.
    else if (!side && p.x >= this.w * C.zoneW) { /* a tap, and nothing more */ }
    // The left half is the stick. Anywhere: it is centred wherever the thumb
    // lands. Fixed: it lives in the corner and a touch anywhere on the left
    // pushes it from there.
    else if (!this.stick.active) {
      this.pointers.set(e.pointerId, 'stick');
      const fixed = this.stickMode === 'fixed';
      this.stick = {
        active: true, fixed,
        ox: fixed ? this.hint.x : clamp(p.x, C.edgeClamp, this.w - C.edgeClamp),
        oy: fixed ? this.hint.y : clamp(p.y, C.edgeClamp, this.h - C.edgeClamp),
        px: p.x, py: p.y, pulse: now, lastUse: now, releaseAt: -1e9,
      };
    }
  }
  onMove(e) {
    const role = this.pointers.get(e.pointerId);
    if (!role) return;
    e.preventDefault();
    if (role === 'place') { this.moveA(this.local(e)); return; }
    if (role !== 'stick') return;
    const p = this.local(e);
    this.stick.px = p.x; this.stick.py = p.y;
    const dx = p.x - this.stick.ox, dy = p.y - this.stick.oy, d = Math.hypot(dx, dy);
    if (d > C.maxDefl && !this.stick.fixed) {  // origin follows a long drag
      const k = (d - C.maxDefl) / d;
      this.stick.ox += dx * k; this.stick.oy += dy * k;
    }
    this.stick.lastUse = clock();
  }
  onUp(e) {
    const role = this.pointers.get(e.pointerId);
    if (!role) return;
    e.preventDefault();
    this.pointers.delete(e.pointerId);
    if (role === 'stick') { this.stick.active = false; this.stick.releaseAt = clock(); }
    if (role === 'a') this.releaseA();
    if (role === 'b') this.b.down = false;
  }
  takeTap() { const t = this.tapped; this.tapped = false; return t; }
  takePause() { const p = this.pauseAsked; this.pauseAsked = false; return p; }

  pressA(now, ts) {
    this.a.down = true; this.a.pressedAt = now; this.a.consumed = false; this.a.lastUse = now;
    this.pendingLatency = ts ? ts - pausedMs : now;
  }
  releaseA() { this.a.down = false; }
  pressB(now) { this.b.down = true; this.b.pressedAt = now; this.b.consumed = false; this.b.lastUse = now; }
  local(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  vector() {
    let vx = 0, vy = 0;
    if (this.stick.active) {
      const dx = this.stick.px - this.stick.ox, dy = this.stick.py - this.stick.oy;
      const d = Math.hypot(dx, dy);
      if (d > C.dead) {
        const m = Math.min(1, (d - C.dead) / (C.maxDefl - C.dead));
        vx = (dx / d) * m; vy = (dy / d) * m;
      }
    }
    // Tilt assist, when it is on: under the stick, so a thumb on the stick
    // always overrides the phone's angle.
    if (!vx && !vy && this.tiltOn && this.touch) vx = this.tiltX;
    // A pad under the touch stick and under the keys: whichever is actually
    // being used wins, and nothing has to be chosen in a menu first.
    if (!vx && !vy && this.pad.on) { vx = this.pad.x; vy = this.pad.y; }
    const held = list => list.some(k => this.keys.has(k));
    if (held(KEYS.left)) vx = -1;
    if (held(KEYS.right)) vx = 1;
    if (held(KEYS.up)) vy = -1;
    if (held(KEYS.down)) vy = 1;
    return { x: vx, y: vy };
  }
  frame(now) {
    this.pollPad(now);
    if (this.pendingLatency !== null) {
      this.latency = Math.max(0, now - this.pendingLatency);
      this.pendingLatency = null;
    }
  }

  /** Read the gamepad, and turn its buttons into the presses the game already
   * understands.
   *
   * Polled rather than evented, because that is the whole API: a gamepad has no
   * events beyond connect and disconnect, and its state is a snapshot you read
   * once a frame. The snapshot is also a fresh object every time in Chrome, so
   * "was this button down last frame" has to be remembered here.
   *
   * It feeds pressA and releaseA rather than a channel of its own. Everything
   * downstream -- the jump buffer, the held-jump height, mashing out of the
   * King's mouth, the title screen -- then works on a pad without knowing a
   * pad exists.
   */
  pollPad(now) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = null;
    for (const p of pads) if (p && p.connected && p.buttons && p.buttons.length) { pad = p; break; }
    const was = this.pad;
    if (!pad) {
      if (was.on && was.jump) this.releaseA();
      this.pad = { on: false, x: 0, y: 0, jump: false, run: false, start: false, restart: false };
      return;
    }
    const down = i => !!(pad.buttons[i] && pad.buttons[i].pressed);
    const any = list => list.some(down);
    const axis = i => {
      const v = pad.axes && pad.axes.length > i ? pad.axes[i] : 0;
      return Math.abs(v) > PAD.dead ? (Math.abs(v) - PAD.dead) / (1 - PAD.dead) * Math.sign(v) : 0;
    };
    let x = axis(0), y = axis(1);
    if (down(PAD.left)) x = -1;
    if (down(PAD.right)) x = 1;
    if (down(PAD.up)) y = -1;
    if (down(PAD.down)) y = 1;
    const jump = any(PAD.jump), run = any(PAD.run);
    const start = any(PAD.start), restart = any(PAD.restart);
    const lp = any(PAD.langPrev), ln = any(PAD.langNext);
    this.pad = { on: true, x, y, jump, run, start, restart, lp, ln };

    if (jump && !was.jump) this.pressA(now);
    if (!jump && was.jump) this.releaseA();
    if (run && !was.run) this.pressB(now);
    if (!run && was.run) this.b.down = false;
    // Start opens the game from the title, so it goes through the same tap the
    // touch screen sends rather than through a path of its own.
    if (start && !was.start) { this.tapped = true; this.pauseAsked = this.startPauses; }
    if (restart && !was.restart) this.padRestart = true;
    if (lp && !was.lp) this.padLang = -1;
    if (ln && !was.ln) this.padLang = 1;
  }

  takePadRestart() { const r = this.padRestart; this.padRestart = false; return r; }
  takePadLang() { const d = this.padLang; this.padLang = 0; return d; }
}

// ---------------------------------------------------------------- sprites ---
/**
 * AXI's sprite policy: how big each kind of character reads, and the tile
 * helpers the world drawing needs.
 *
 * The frame MATH -- scales, anchor, lift, effects -- is not here. It lives in
 * sprite.js, which `art runtime` emits from the packer's own source, so it
 * cannot drift from the format the atlas is written in. It drifted once: this
 * file grew its own copy, the emitted one flipped before rotating and reversed
 * every sway on a left-facing sprite, and neither was wrong in a way anyone
 * could see until the two were compared.
 *
 * What stays here is the part that is AXI's business and no library's: how
 * many tiles tall a Mudbug stands, and what `flat` means for a squashed one.
 */
class Sprites {
  constructor(atlas, img) {
    this.sheet = new Sheet(atlas, img);
    this.a = atlas; this.img = img;
    // Measured off her RUN, not her idle. The idle is the one pose of hers
    // that stands upright, and a pose that changes shape cannot also be the
    // yardstick the whole character is sized by -- anchoring to it would have
    // shrunk her everywhere the day she stood up. Her run is the pose the
    // player sees most and it is not going to change its silhouette.
    // `art.yaml` names the same row in `scale_ref`, and the two must agree:
    // the packer writes 1.0 for whichever row it thinks this line reads.
    this.axiScale = 1.15 / atlas.axi.run[0][3];
    // The checkpoint sign, in the same currency: tiles per atlas pixel,
    // measured off the first frame of its spin so every frame of the turn
    // is drawn at one size and only the board narrows.
    // 1.64 tiles tall, which is exactly what the old `marker` came out at:
    // it was sized by WIDTH (1.1 tiles) and took its height from the art's
    // aspect. Matching the height keeps the sign the size players already
    // know, rather than the size its own bounding box happens to be.
    this.signScale = atlas.checkpoint && atlas.checkpoint.spin
      ? 1.640 / atlas.checkpoint.spin[0][3] : 0;
    this.bugScale = 0.95 / atlas.enemy.mudbug[0][3];
    // A frog stands about as tall as a Mudbug and reads at the same size.
    this.npcScale = atlas.npc && atlas.npc.frog_idle
      ? 1.05 / atlas.npc.frog_idle[0][3] : this.bugScale;
    // The King stands two and a half tiles: big enough that being level with
    // him is a mistake, small enough to fit under the platforms you drop from.
    this.kingScale = atlas.boss && atlas.boss.sir_croaks_idle
      ? 2.5 / atlas.boss.sir_croaks_idle[0][3] : this.bugScale;
  }
  row(group, name) { return this.sheet.row(group, name); }
  tile(name) { return this.sheet.tile(name); }
  /** How far a frame reaches either side of where she stands, in pixels. */
  extent(group, name, i, scale, flip) {
    return this.sheet.extent(group, name, i, { scale, flip });
  }
  draw(ctx, group, name, i, px, py, ts, scale, flip, flat = false) {
    // px,py IS the groundline, which is what drawFrame anchors effects to.
    return this.sheet.drawFrame(ctx, group, name, i, {
      x: px, y: py, tile: ts, scale, flip, flat, now: clock(),
    });
  }
  /** How far down a tile its art becomes solid, as a fraction of its height. */
  inset(name) { const f = this.tile(name); return f ? (f[4] || 0) : 0; }

  /** Stretch a tile into a rectangle. */
  /** One atlas tile on a canvas of its own, optionally tinted.
   *
   * Two jobs need a tile away from its atlas. A repeating field needs it so a
   * PATTERN can be made of it -- drawImage stretches a fixed source rectangle
   * into whatever destination it is handed, so a field tiled cell by cell
   * resamples every cell by a different fraction of a pixel as the camera
   * moves, and the pond buzzed whenever Maisie turned around. A pattern fixes
   * the texture's scale in its own transform, so the destination can be any
   * size and the texture does not move with it.
   *
   * And a tint needs it because the pennant is drawn white and the flag is
   * meant to be pink. Multiplied, not painted over: the dark outline and the
   * folds stay where the art put them, and only the colour changes. It shares
   * a sheet with six other pieces, so re-rolling the art to change one of them
   * would have redrawn the lot -- including the star the game over now uses.
   *
   * Built once and kept. Nothing here is per frame.
   */
  tileCanvas(name, tint) {
    const key = name + (tint || '');
    this._canvases = this._canvases || new Map();
    if (this._canvases.has(key)) return this._canvases.get(key);
    const f = this.tile(name);
    let out = null;
    if (f && typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = f[2]; c.height = f[3];
      const g = c.getContext('2d');
      g.drawImage(this.img, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
      if (tint) {
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = tint;
        g.fillRect(0, 0, f[2], f[3]);
        // Multiply ignores alpha, so the transparent surround came back tinted
        // as a rectangle. This puts the art's own silhouette back.
        g.globalCompositeOperation = 'destination-in';
        g.drawImage(this.img, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
      }
      out = c;
    }
    this._canvases.set(key, out);
    return out;
  }

  /** A tile, already resampled to the size it is drawn at.
   *
   * The atlas holds the art big -- `dirt` is 381 square, drawn at about 112.
   * Scaling that down is not free, and at `imageSmoothingQuality = 'high'`,
   * which the character art needs, it is a wide-kernel resample of a third of
   * a megapixel. A cave fills the screen with about 250 tiles, so the same
   * handful of pictures were being resampled 250 times a frame, every frame,
   * to exactly the same size each time. Measured in a solid stretch of 1-2:
   * 8.6ms a frame at dpr 3, which is a whole frame at 120Hz spent on dirt.
   *
   * So the resample happens ONCE per size, into a small canvas, and the frame
   * copies that. Same picture, same quality -- the scaling is done at the same
   * setting, just not 250 times over. Keyed on device pixels, so a window
   * resize or a move to another display builds new ones rather than blowing up
   * the old.
   */
  scaled(name, w, h) {
    const f = this.tile(name);
    if (!f) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const kw = Math.max(1, Math.round(w * dpr)), kh = Math.max(1, Math.round(h * dpr));
    // Only downscales are worth caching. An upscale gains nothing by being
    // baked -- and a cached copy bigger than the source is memory spent to
    // store the same picture. Those go straight from the atlas instead, at
    // the cheap filter, because no filter invents detail on the way up.
    if (kw >= f[2] || kh >= f[3]) return null;
    // ...and nothing enormous. A few pieces of scenery are drawn wider than
    // they are stored; they are rare, and one of them at 4K is worth more
    // than the whole rest of the cache.
    if (kw > 2048 || kh > 2048) return null;
    const key = `${name}@${kw}x${kh}`;
    this._scaled = this._scaled || new Map();
    let c = this._scaled.get(key);
    if (c === undefined) {
      c = document.createElement('canvas');
      c.width = kw; c.height = kh;
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(this.img, f[0], f[1], f[2], f[3], 0, 0, kw, kh);
      // A cache that grows with every pixel of a drag-resize is a leak. The
      // sizes in play are one per tile per window size, so a few dozen; past
      // that the oldest go.
      if (this._scaled.size > 240) this._scaled.clear();
      this._scaled.set(key, c);
    }
    return c;
  }

  /** Copy a pre-scaled tile, at the cheap filter setting.
   *
   * This is the other half of `scaled`, and without it that one buys nothing.
   * The source is already the right size, so the only thing left for the
   * filter to do is the fraction of a pixel the camera is offset by -- and
   * bilinear is both the right answer for that and about four times cheaper
   * than the high-quality resampler the character art is set to. Measured in
   * the same stretch of 1-2 at dpr 3: 11.1ms with 'high', 2.2ms with this.
   */
  copy(ctx, c, x, y, w, h, f) {
    const q = ctx.imageSmoothingQuality;
    ctx.imageSmoothingQuality = 'low';
    if (f) ctx.drawImage(c, f[0], f[1], f[2], f[3], x, y, w, h);
    else ctx.drawImage(c, x, y, w, h);
    ctx.imageSmoothingQuality = q;
  }

  blit(ctx, name, x, y, w, h) {
    const c = this.scaled(name, w, h);
    if (c) { this.copy(ctx, c, x, y, w, h); return true; }
    const f = this.tile(name);
    if (!f) return false;
    this.copy(ctx, this.img, x, y, w, h, f);
    return true;
  }
  /** Draw a tile at its own aspect, sitting on the bottom of a cell. */
  blitStanding(ctx, name, cx, baseY, ts, tilesWide = 1) {
    const f = this.tile(name);
    if (!f) return false;
    const w = ts * tilesWide, h = w * (f[3] / f[2]);
    const c = this.scaled(name, w, h);
    if (c) { this.copy(ctx, c, cx - w / 2, baseY - h, w, h); return true; }
    this.copy(ctx, this.img, cx - w / 2, baseY - h, w, h, f);
    return true;
  }
}

// ----------------------------------------------------------------- player ---
class Maisie {
  constructor(level) {
    this.level = level;
    this.big = false;
    this.reset(level.spawn);
    this.checkpoint = { ...level.spawn };
    this.dew = 0; this.pearls = 0; this.deaths = 0;
    this.lives = 3;          // survives reset(): only a full restart refills them
    this.won = false;
  }
  reset(at) {
    this.x = at.x; this.y = at.y;
    this.vx = 0; this.vy = 0;
    this.face = 1;
    this.onGround = false; this.inWater = false; this.feetWet = false; this.climbing = false;
    this.ducking = false; this.sliding = false;
    this.lastGroundAt = -1e9; this.jumpStart = -1e9; this.jumping = false;
    this.hurtAt = -1e9; this.landedAt = -1e9; this.invulnUntil = -1e9;
    this.starUntil = 0;      // star power, from the star's bonus
    this.big = false;
  }
  get bodyH() { return this.ducking ? T.duckH : this.big ? T.bigH : T.bodyH; }
  /** The height she would take up standing, which is what a ceiling is tested against. */
  get standH() { return this.big ? T.bigH : T.bodyH; }
  get left() { return this.x - T.bodyW / 2; }
  get right() { return this.x + T.bodyW / 2; }
  get top() { return this.y - this.bodyH; }
}

// ------------------------------------------------------------------- game ---
class Game {
  constructor(canvas, level, sprites, sound) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.level = level;
    this.sprites = sprites;
    this.sound = sound;
    this.input = new Input(canvas);
    this.dialog = new Dialog(sound, PAL);
    this.title = new Title(sprites, PAL);
    this.settings = loadSettings();
    this.tel = new Telemetry({ build: BUILD });
    this.applyControls();
    this.drawnAt = 0;               // when the last frame was actually painted
    this.applyAudio();
    this.phase = 'title';
    this.carriedFriend = null;      // a friend travelling with her between stages
    this.restart();
    this.acc = 0;
    this.camLook = 0;
    this.camX = undefined;
    this.camY = undefined;
    this.last = performance.now();
    this.fps = 60;
    this.resize();
    this.updateCamera(1, true);
    window.addEventListener('resize', () => this.resize());
    requestAnimationFrame(t => this.loop(t));
  }

  /** Move to the next stage, keeping what the player has earned.
   *
   * Lives and Dewdrops belong to the run, not the stage: Dewdrops buy lives at
   * fifty and resetting them every stage would make that unreachable. Moon
   * Pearls are per stage, because there are three in each and the count is a
   * statement about the stage you are in.
   */
  async advance(now) {
    const next = STAGES.indexOf(STAGE) + 1;
    // The end of what there is. Rather than dropping back to the title with
    // no explanation -- which reads as the game having broken at the exact
    // moment it should feel finished -- the star comes back and says so.
    if (next >= STAGES.length) { this.endDemo(now); return; }
    const target = STAGES[next];
    let text = null;
    try {
      const r = await fetch(target.url);
      if (r.ok) text = await r.text();
    } catch (e) { /* fall through: a stage that will not load must not hang */ }
    if (text === null) { this.phase = 'title'; STAGE = START; return; }
    // Size carries too. Being big is something the player went and got, and
    // taking it away at a stage boundary is taking it back for no reason they
    // can see. Losing it is what getting hit is for.
    const carry = { lives: this.axi.lives, dew: this.axi.dew, big: this.axi.big };
    // A friend she agreed to bring comes along; one still waiting does not.
    if (this.friendMet && this.friend) this.carriedFriend = this.friend.kind;
    STAGE = target;
    this.level = new Level(text);
    this.camX = undefined; this.camY = undefined;
    this.seenOpening = true;          // the opening belongs to 1-1
    this.restart();
    this.axi.lives = carry.lives;
    this.axi.dew = carry.dew;
    this.axi.big = carry.big;
    // What the star's bonus gave. The 1 UP was added while it was on screen;
    // being big starts now, and star power waits for the card to lift -- ten
    // seconds spent behind a curtain would be ten seconds taken back.
    if (this.bonusPrize === 'big') this.axi.big = true;
    if (this.bonusPrize === 'star') this.starPending = true;
    this.bonusPrize = null;
    this.updateCamera(1, true);
    this.sound?.levelStart?.();
  }

  /** Put the stage back the way it was found.
   *
   * A death resets the level, not just Maisie: every Dewdrop back in place,
   * every enemy back on its feet, every seed pod shut and every clay plug
   * whole. Only what she has earned -- her lives, her Dewdrop total -- belongs
   * to her rather than to the stage, and survives.
   *
   * This lives in one place because a restart and a death are the same event
   * as far as the stage is concerned, and the last time two paths cleared up
   * after themselves separately, one of them forgot and the next level opened
   * mid-cutscene.
   */
  resetWorld() {
    this.level.taken.clear();
    // ...except the Moon Pearls she has found, which a death does not put back.
    for (const k of this.level.pearlsTaken) this.level.taken.add(k);
    this.level.opened.clear();
    this.level.broken.clear();
    this.level.brokenAt.clear();
    this.enemies = this.level.enemies.map(e => ({
      ...e, dir: -1, t: Math.random(), state: 'walk', dead: false, squashAt: 0, vy: 0,
    }));
    this.items = [];
    this.bubbles = [];
    this.arena = null;
    this.camHold = null;
    this.boss = this.level.bossAt ? {
      x: this.level.bossAt.x, y: this.level.bossAt.y, vx: 0, vy: 0, dir: -1, face: -1,
      state: 'idle', t: 0, animAt: 0, nextAt: 0, stunUntil: 0, hitAt: 0,
      rest: T.kingRestMs,
      hits: 0,          // stomps landed on him
      eats: 0,          // and times he has got her in his mouth
      mash: 0,          // how loose she has worked herself, 0..1
      heldAt: 0,        // when this swallowing began
      tx: this.level.bossAt.x,   // the spot his leap was aimed at
      ty: this.level.bossAt.y,
      dropping: false,  // coming down through a log rather than onto one
    } : null;
    this.axi.eaten = false;
    this.kingScene = null;
    this.kingShown = false;
    this.pleaShown = false;
    this.bossDone = false;   // the fight has happened; do not start it again
    this.lock = null;        // and the screen is nobody's until it does
    this.shake = null;       // nor is anything still shaking from the last try
    this.dust = null;
    this.shookAt = 0;        // when the secret tree was last knocked
    this.shaken = false;     // and whether it has already given up its prize
    this.chain = 0; this.chainAt = 0; this.chainShown = 0;
    this.dewRun = 0; this.lastDew = 0;
    this.note = ''; this.noteAt = 0;
    for (const run of this.level.clayRuns) run.lostAt = 0;
  }

  restart() {
    this.gameOverAt = 0;
    // The star screen, whichever star screen it is. It comes up when she is
    // out of lives and says "one more try", and it comes up at the end of the
    // demo and says the rest is coming. Same star, same sky, same wand: what
    // differs is the line, whether it grants anything, and where it goes
    // afterwards.
    this.starLine = 'ui.oneMoreTry';
    this.starGrant = true;
    this.starThen = 'restart';
    this.overCue = 0;
    this.arena = null;
    this.wonAt = 0;
    this.advancing = false;
    this.bonus = null;
    this.dying = null;
    this.cardUntil = this.phase === 'title' ? 0 : clock() + CARD_MS;
    this.music?.setTune('world');
    this.music?.setLevel(0.5);
    this.axi = new Maisie(this.level);
    // A fresh run through the stage -- a new one, or a new try after the
    // star -- and every Moon Pearl is back where it was.
    this.level.pearlsTaken = new Set();
    this.resetWorld();
    this.animState = null; this.animT = 0; this.animLast = 0;

    // Everything below belongs to one run through one stage, and every one of
    // these used to be cleared only when Maisie died. Reaching the shrine and
    // moving on is the other way a run ends, and it left all of it standing:
    // this.goal in particular, which meant the next stage opened part-way
    // through the previous one's ending -- walking her forward on her own and
    // ignoring every input, because that is what the ending does.
    this.goal = null;
    this.flagDrops = [];
    this.flagY = this.level.stalk ? this.level.stalk.top : 0;
    // A friend either waits in this stage, or arrived with her from the last.
    this.friend = null;
    this.friendMet = false; this.metShown = false; this.meeting = false;
    this.friendHomeShown = false; this.friendSettled = false;
    if (this.level.friendAt) {
      this.friend = { kind: 'frog', x: this.level.friendAt.x, y: this.level.friendAt.y,
                      vy: 0, face: -1, state: 'wait', t: 0, hopAt: 0 };
    } else if (this.carriedFriend && this.level.friendHome) {
      const sp = this.level.spawn;
      this.friend = { kind: this.carriedFriend, x: sp.x - 1.2, y: sp.y,
                      vy: 0, face: 1, state: 'home', t: 0, hopAt: 0 };
    }
    this.chain = 0; this.chainAt = 0; this.chainShown = 0;
    this.dewRun = 0; this.lastDew = 0;
    this.oneUpAt = 0;
    this.stepDist = 0; this.stepAlt = false; this.lastSkid = 0;
    this.camLook = 0;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
    // Canvas defaults to 'low', a cheap filter that aliases below about half
    // scale. That never mattered while the art was SMALLER than it is drawn --
    // Maisie's idle was 90px shown at 95, an upscale. Redrawn at 248px she is
    // shown at 0.38 of source on a phone, and on the default filter the
    // sharper art would look worse than the art it replaced.
    this.ctx.imageSmoothingQuality = 'high';
    this.vw = w; this.vh = h;
    const cs = getComputedStyle(document.documentElement);
    const sa = k => parseFloat(cs.getPropertyValue(k)) || 0;
    this.safe = { left: sa('--sal'), right: sa('--sar'), top: sa('--sat'), bottom: sa('--sab') };
    this.input.layout(w, h, this.safe);
    this.tile = h / ROWS;
    // The interface scales with the tile rather than with the pixel. The HUD
    // and the stage card were laid out for a viewport of about nine 84px
    // tiles, so that viewport is 1 and a bigger window is proportionally
    // more. Clamped at both ends: a small screen must not shrink it below
    // legible, and a tall one must not turn it into a billboard.
    this.ui = clamp(this.tile / 84, 1, 2);
    this.viewW = Math.min(w, MAX_COLS * this.tile);
    this.viewX = (w - this.viewW) / 2;
    this.portrait = h > w;
  }

  loop(real) {
    requestAnimationFrame(t => this.loop(t));
    // Paused, the page's time keeps going and the game's does not: the gap
    // goes into pausedMs, so every timestamp the game holds is still exactly
    // as far away when it resumes as when it stopped.
    // Held upright, the stage waits behind the "turn it sideways" screen the
    // same way: time stops without a menu, and starts again by itself when
    // the phone goes back on its side.
    const upright = this.portrait && this.phase === 'play';
    if (upright !== !!this.upright) {
      this.upright = upright;
      if (upright) this.music?.s?.engine?.setMusicGain(0.0001);
      else if (!this.paused) this.music?.setLevel(this.music.level);
    }
    if (this.paused || upright) pausedMs += Math.max(0, real - this.last);
    let dt = (real - this.last) / 1000;
    this.last = real;
    const now = real - pausedMs;
    dt = Math.min(dt, 1 / 30);
    this.input.menu = this.paused;
    this.input.startPauses = this.phase === 'play';
    this.input.frame(now);
    this.onFrame?.();
    // The button, the pad's Start, Escape and P all come through here.
    if (this.input.takePause()) {
      if (this.paused) this.resume();
      else if (this.canPause()) this.pause();
    }
    if (this.paused) {
      this.updatePause();
      this.acc = 0;
    } else if (upright) {
      // Nothing on the rotate screen is a control; a touch there is not a jump.
      this.input.takeTap();
      this.input.a.consumed = true;
      this.acc = 0;
    } else {
      this.acc += dt;
      const step = 1 / 120;
      let guard = 0;
      while (this.acc >= step && guard++ < 8) { this.update(step, now); this.acc -= step; }
    }
    // A cap skips the DRAWING and never the simulation. The physics keep
    // their fixed step and a button keeps its latency; the only thing given
    // up is the repaint, which is the part that costs. A millisecond of
    // slack, because a 60 cap against a 60Hz screen that is a hair early
    // would otherwise drop every other frame and run at 30.
    const cap = this.settings.fps;
    if (cap && now - this.drawnAt < 1000 / cap - 1) return;
    const since = (now - this.drawnAt) / 1000;
    this.drawnAt = now;
    // Counted on frames PAINTED, so the readout answers the question the
    // player is asking rather than how often the browser called us.
    if (since > 0) this.fps += (1 / since - this.fps) * 0.1;
    this.draw(now);
  }

  // ------------------------------------------------------------ simulation --
  /** Leave the title and start the stage. Also the gesture audio needs. */
  begin(now) {
    this.phase = 'play';
    this.cardUntil = now + CARD_MS;
    this.sound?.start();
    this.music?.start();
    this.music?.setTune('world');
    this.sound?.levelStart?.();
  }

  update(dt, now) {
    const a = this.axi, lv = this.level, inp = this.input;
    if (this.phase === 'title') {
      this.title.update(dt);
      this.title.lang = locale();
      this.title.settings = this.settings;
      const tap = this.input.takeTap();
      // With the panel up, nothing on this screen starts the game. A press
      // buffered before it opened is thrown away rather than fired at the
      // moment it closes.
      if (this.updatePanel(tap)) return;
      const padLang = this.input.takePadLang();
      if (padLang) { this.cycleLanguage(padLang); return; }
      // Two things on this screen are not "start": the language row and the
      // settings button.
      if (tap && this.title.hitGear(this.input.lastTap)) {
        this.title.settingsOpen = true; this.title.pick = 0;
        this.input.a.consumed = true;
      } else if (tap && this.title.hitLanguage(this.input.lastTap)) {
        this.cycleLanguage(1);
      } else if (tap || this.takeJump(now)) {
        this.begin(now); this.input.a.down = false;
      }
      return;
    }
    this.telemetry(dt, now);
    if (a.won) {
      // A beat to see the shrine light up, then the star's bonus -- or, after
      // the last stage, where there is nothing to spend a prize on, the next
      // stage loads itself and the star says the rest is coming.
      if (!this.wonAt) this.wonAt = now;
      else if (this.bonus) this.updateBonus(dt, now);
      else if (!this.advancing && this.bonusDue() && now - this.wonAt > 1100) {
        this.startBonus(now);
      } else if (!this.advancing && !this.bonusDue() && now - this.wonAt > 2600) {
        this.advancing = true;
        this.advance(now).finally(() => { this.advancing = false; });
      }
      return;
    }
    if (this.cardUntil && now < this.cardUntil) return;   // the stage has not started yet

    // Star power from the bonus starts the moment the stage does, and runs out
    // on its own. The music goes with it.
    if (this.starPending) { this.starPending = false; this.startStar(now); }
    if (a.starUntil && now >= a.starUntil) {
      a.starUntil = 0;
      if (this.music?.tune === 'bonus') this.music.setTune('world');
    }

    // The opening plays once, after the card. A restart drops the player
    // straight back into the stage rather than making them read it again.
    // The opening is Maisie's and Junie's, and it belongs to the first stage.
    // Starting anywhere else -- which ?lvl=1-3 does -- skips it.
    if (!this.seenOpening) {
      this.seenOpening = true;
      if (STAGE !== STAGES[0]) return;
      this.dialog.show(OPENING, now);
    }
    if (this.dialog.active) {
      this.dialog.update(dt, now);
      if (this.input.takeTap() || this.takeJump(now)) this.dialog.press(now);
      this.input.a.down = false;        // the advancing tap must not also jump
      this.listen(dt, now);
      return;
    }
    this.input.takeTap();

    // Nothing simulates behind the game-over card. Without this, Maisie is still
    // where the death fall left her, below the world, and the out-of-bounds
    // check kills her again on the next frame.
    if (this.gameOverAt) {
      // Skippable once the star has said its piece -- a player who has seen it
      // twenty times should not have to watch it again, and one who has seen
      // it once should not be able to cut it off before the line lands.
      const t = now - this.gameOverAt;
      // The star arrives, and then it gives her the try. Two cues, each fired
      // once -- the drawing runs every frame and cannot be trusted with a
      // sound, so the beats are marked here where time only moves forward.
      if (t > OVER.arrive && !this.overCue) { this.overCue = 1; this.sound?.pod?.(); }
      if (t > OVER.lift && this.overCue < 2) { this.overCue = 2; this.sound?.wand?.(); }
      if (t > OVER.grant && this.overCue < 3 && this.starGrant) {
        this.overCue = 3; this.sound?.granted?.();
      }
      const asked = this.input.takeTap() || this.takeJump(now);
      if (t > OVER.end || (t > OVER.line + 400 && asked)) {
        if (this.starThen === 'title') this.toTitle();
        else this.restart();
      }
      return;
    }
    if (this.dying) { this.updateDying(dt, now); return; }
    if (this.goal) { this.updateGoal(dt, now); return; }
    if (a.eaten) { this.updateSwallowed(dt, now); return; }

    // Mr Frog waits before the stalk, with the portal in view behind him, and
    // meeting him is the end of the level as much as the stalk is. So it
    // happens in play rather than in the ending sequence: you walk up to him,
    // not past him.
    //
    // Reaching him is the game's moment and not the player's. It used to need
    // her feet on the ground, which meant a player who jumped the last stretch
    // sailed clean over him and took hold of the stalk with him never having
    // spoken -- and then the ending started and the meeting fired in the
    // middle of it, stopping her dead at the foot of the pole while six lines
    // played over the top of her own ending. With the jump button still held
    // down that reads as the game having locked up one step short of the
    // portal. Two things fix it, and both are needed: this now sits AFTER the
    // ending's early return, where every other in-play trigger lives, so it
    // can no longer interrupt a scene; and arriving is enough on its own, so
    // there is nothing left to jump over.
    const fr = this.friend;
    if (fr && fr.state === 'wait' && !this.friendMet) {
      // Four and a half tiles, not the 2.2 it was. He is the one friend in
      // the stage and you had to be almost standing on him before he said
      // anything, which made the meeting feel like bumping into furniture
      // rather than being greeted. At this range he speaks up while she is
      // still approaching, which is what a greeting is.
      if (!this.metShown && Math.abs(a.x - fr.x) < 4.5) this.meeting = true;
      if (this.meeting && !this.metShown) {
        // The takeover. She is not driving: she bleeds off whatever speed she
        // arrived with and finishes whatever fall she was in, which is the
        // same beat the game already uses while somebody is talking.
        this.listen(dt, now);
        // ...unless the floor is not where she thought it was. A takeover
        // waiting for a landing that never comes is the lock-up it exists to
        // prevent.
        if (a.y - a.bodyH > lv.h + 1) { this.meeting = false; this.die(now, 'pit'); return; }
        // A line delivered to somebody sailing past in mid-air is not a
        // meeting, so he waits for her to pull up.
        if (a.onGround && Math.abs(a.vx) < 0.6) {
          a.vx = 0;
          fr.face = a.x < fr.x ? -1 : 1;
          this.dialog.show(MEET_FROG, now);
          this.metShown = true;
        }
        this.updateCamera(dt);
        return;
      }
      if (this.metShown && !this.dialog.active) {
        this.friendMet = true;
        fr.state = 'follow';
        this.meeting = false;
      }
    }

    const v = inp.vector();
    // The King's ending is a scene. She still falls, and lands, and is drawn
    // doing it -- but she does not walk out of her own cutscene.
    if (this.kingScene && this.kingScene !== 'done') { v.x = 0; v.y = 0; }
    // ...except to walk her to her mark before he loses his temper: at a
    // walk, not a run, and turned to face him once she is there.
    if (this.kingScene === 'places' && this.marks) {
      const d = this.marks.her - a.x;
      if (Math.abs(d) > 0.15) v.x = Math.sign(d) * 0.62;
      else { a.vx = 0; a.face = Math.sign(this.marks.him - a.x) || 1; }
    }

    // Walking into his arena starts the fight: the camera stops following her,
    // the way back closes behind her, and he has something to say about it.
    //
    // `bossDone` and not `!this.arena` alone. Ending the fight used to release
    // the camera by clearing `arena`, and she is still standing past arenaAt
    // when it does -- so on the very next frame this fired again, played the
    // challenge sting, put the boss music back on, said "Lunch!" a second time
    // and re-locked the view she had just been given back. The fight happening
    // and the screen being locked are two different facts and are now two
    // different variables.
    if (this.boss && !this.bossDone && !this.arena && lv.arenaAt && a.x >= lv.arenaAt) {
      // Locking in. The camera leaves her and slides across to the arena, and
      // she is not driving during it -- the fight is announced before it is a
      // fight, which is the whole difference between a boss and a big enemy.
      this.arena = { at: now, fighting: false, spoke: false };
      this.lock = { left: lv.bossArena[0], right: lv.bossArena[1] };
      this.boss.face = -1;
      this.music?.setTune('boss');
      this.sound?.challenge?.();
    }
    // He speaks once the view has arrived, not while it is still travelling.
    // The slide now takes as long as it takes at her pace, so "arrived" is
    // the camera being there, not a fixed time having passed.
    if (this.arena && !this.arena.spoke && now - this.arena.at > ARENA_SLIDE_MS &&
        this.camHold != null && this.camHold === this.camWant) {
      this.arena.spoke = true;
      this.dialog.show(KING_CHALLENGE, now);
    }
    // ...and it is a fight when he has finished saying so.
    if (this.arena && this.arena.spoke && !this.arena.fighting && !this.dialog.active) {
      this.arena.fighting = true;
      this.boss.nextAt = now + T.kingRestMs;
    }
    // She is a passenger from the moment she crosses the line until he stops
    // talking. Walking on during his entrance is how a cut scene turns into a
    // thing that happened while you were somewhere else.
    //
    // Slowing her was not enough on its own. The rest of the frame still read
    // the stick, so a player holding right walked on across the arena and
    // into him while he was still clearing his throat -- hidden while the
    // slide was a fixed 0.7 s, plain once it ran at her own pace. The stick
    // and the jump button are hers again when he has said his piece.
    if (this.arena && !this.arena.fighting) {
      this.listen(dt, now);
      v.x = 0; v.y = 0;
      this.input.a.consumed = true;
    }
    // Once it has started she cannot walk back out of frame. Not a wall she
    // can see -- the camera has already stopped, so the edge of the screen IS
    // the edge of the fight, and being held at it reads as being cornered
    // rather than as hitting something invisible.
    this.applyLock();

    // Grabbing the stalk ends the stage: slide down it, then walk into the
    // shrine. Grabbing higher is worth more, which is the whole reason to run
    // at it rather than stroll.
    const st = lv.stalk;
    if (st && Math.abs(a.x - (st.x + 0.5)) < 0.62 && a.y - a.bodyH < st.bottom + 1 && a.y > st.top) {
      const height = clamp((st.bottom + 1 - a.y) / (st.bottom + 1 - st.top), 0, 1);
      // Five for the top fifth of the stalk, down to one at the foot. They
      // are not added here: she shakes them loose on the way down, one at a
      // time, and each counts as it flies off.
      const award = clamp(Math.ceil(height * 5), 1, 5);
      this.goal = { phase: 'slide', grabbedAt: now, award, given: 0, fromY: a.y };
      a.x = st.x + 0.5; a.vx = 0; a.vy = 0; a.climbing = true;
      this.sound?.grab();
      this.sound?.flagSlide?.();
      return;
    }

    const wasWet = a.feetWet;
    // Hysteresis, not one probe. A single sample at 40% of her height sits
    // exactly where the waterline is when she swims at the surface, so a bob
    // of a few pixels crossed it every frame and the state alternated between
    // `swim` and `fall` -- which is two different drawings, flickering.
    // Getting IN asks for more of her to be under than getting OUT does, so
    // the line she has to cross to leave is not the one she crossed to enter.
    const wasIn = a.inWater;
    a.inWater = lv.isWater(a.x, a.y - a.bodyH * (a.inWater ? 0.2 : 0.55));
    a.feetWet = lv.isWater(a.x, a.y - 0.1);
    if (a.feetWet && !wasWet) this.sound?.splash();
    // Breaking the surface is a splash; going under is the world going quiet
    // around you, and they are two different moments however close together.
    if (a.inWater && !wasIn) {
      this.sound?.dunk?.();
      // The breath comes a moment after she goes under, not on the frame she
      // crosses. At the crossing her mouth IS the waterline, and a bubble
      // made there pops before anyone sees it -- which is true, and also
      // means the one breath you most want to watch never happens.
      a.nextBubbleAt = now + 200;
    }
    // ...and she keeps breathing for as long as she is down there.
    else if (a.inWater && now > (a.nextBubbleAt || 0)) this.blowBubbles(now);

    // The vine holds on to you. Leaning left or right used to slide Maisie off the
    // column, which detached her in mid-air and dropped her, and at the top it
    // reattached and detached every frame, which is what made the animation
    // stutter. Now only a jump lets go, or stepping onto something solid.
    // Once she is on a vine, her FEET will do to stay on it. Probing only at
    // half her height meant that at the top of a vine the probe cleared the
    // last tile while she was still holding it: she let go, fell a pixel,
    // grabbed again, and flickered between climb, jump and fall.
    const vine = lv.vineAt(a.x, a.y - a.bodyH * 0.5)
              || (a.climbing ? lv.vineAt(a.x, a.y - 0.1) : null);
    // A moment after letting go, she cannot grab again. Without it, jumping off
    // a vine while still holding up put her straight back on it, which is not a
    // jump, it is a twitch -- and it is why leaving a vine felt like fighting it.
    // From the ground, only a push that is mostly UP takes hold. Walking
    // past a vine with the stick tipped up at forty-five degrees counted as
    // up, grabbed it -- and the sideways half of the same push stepped her
    // straight off it onto the ground on the next frame, so she flicked on
    // and off every vine she walked by. In the air, where a vine is caught
    // on the way past, any clear up or down still grabs.
    const wantsVine = a.onGround ? v.y < -0.3 && -v.y > Math.abs(v.x) * T.vineGroundGrab
                                 : Math.abs(v.y) > 0.3;
    if (vine && wantsVine && !a.inWater && !a.climbing &&
        now - (a.vineOffAt || -1e9) > T.vineRegrabMs) {
      a.climbing = true; a.vine = vine;
      this.sound?.rustle?.();
    }
    if (!vine && a.climbing) { a.climbing = false; a.vine = null; }

    if (a.climbing) {
      const V = a.vine = vine;
      a.vy = v.y * T.climbSpeed;
      a.vx = 0;
      // hold to the column, so she cannot drift off it by accident
      a.x += ((V.x + 0.5) - a.x) * Math.min(1, 14 * dt);
      // The top of the climb is her HANDS at the top of the vine, not her
      // feet: stopping with her feet on its last leaf left all of her above
      // it, climbing nothing. The climbing pose reaches well over her head --
      // her raised hands are two tiles above her feet -- so her feet stop
      // that far down the vine, measured off her own height so a big Maisie
      // stops lower still.
      a.y = clamp(a.y + a.vy * dt, V.top + a.bodyH * T.vineReach, V.bottom + 1);
      a.onGround = false;

      // Sideways only counts as sideways when it is mostly sideways. Taking
      // hold from the ground needs a push that is mostly up (vineGroundGrab),
      // and the two must not overlap: a stick at sixty degrees both grabbed
      // and stepped off, one after the other, every frame it passed a vine.
      const dir = Math.abs(v.x) * T.vineGroundGrab >= Math.abs(v.y) ? Math.sign(v.x) : 0;
      // Stepping off onto something beside her: a log, a leaf, the top of a
      // wall. It has to be under her feet -- the cell her feet are in, with
      // room above it -- and she is set down ON it. She used to be moved
      // sideways wherever her feet happened to be, which put her inside the
      // log whenever she was a little below its top: a log only holds what
      // lands on it from above, so she fell through it, past the vine,
      // grabbed the vine again with up still held, and did it all again --
      // the climb-fall-climb stutter at the top of every vine.
      // The row whose top she can step onto: the one her feet are in, or the
      // one just below them, if its top is within a short reach.
      const standOn = r => dir && (lv.isSolid(a.x + dir, r) || lv.isOneWay(a.x + dir, r)) &&
                           !lv.isSolid(a.x + dir, r - 1) && a.y - r > -0.2 && a.y - r < 0.75;
      const f = Math.floor(a.y);
      const stepRow = standOn(f) ? f : standOn(f + 1) ? f + 1 : null;
      if (stepRow !== null && Math.abs(v.x) > 0.5) {
        // step off onto something, never into nothing
        a.climbing = false; a.vine = null; a.vineOffAt = now;
        a.x += dir * 0.6; a.face = dir;
        a.y = stepRow; a.vy = 0; a.onGround = true;
      } else if (dir && Math.abs(v.x) > 0.5 && (() => {
        // Up in the air above something: pushing towards it lets go and drops
        // her onto it. The vine goes on past the log it leads to, and a child
        // at the top pressing towards the log should get the log, not a vine
        // that will not let go.
        for (let r = f + 1; r <= f + 4; r++) {
          if (lv.isSolid(a.x + dir, r - 1)) return false;
          if (lv.isSolid(a.x + dir, r) || lv.isOneWay(a.x + dir, r)) return true;
        }
        return false;
      })()) {
        a.climbing = false; a.vine = null; a.vineOffAt = now;
        a.x += dir * 0.45; a.face = dir;
        a.vx = dir * T.runSpeed * 0.45; a.vy = 0;
      } else if (this.takeJump(now)) {
        // A full jump, and a real shove sideways. At 85% height and 45% of a
        // run it was a hop that went nowhere, off a thing you were stuck to.
        a.climbing = false; a.vine = null; a.vineOffAt = now;
        a.vy = -T.jumpV;
        a.vx = (Math.abs(v.x) > 0.25 ? Math.sign(v.x) : a.face) * T.runSpeed * 0.8;
        a.jumping = true; a.jumpStart = now;
        this.sound?.jump(a.big);
      } else if (a.y >= V.bottom + 1 && v.y > 0.3 &&
                 (lv.isSolid(a.x, V.bottom + 1) || lv.isOneWay(a.x, V.bottom + 1))) {
        a.climbing = false; a.vine = null;      // climbed down onto the ground
      }
      this.collect(now);
      this.updateEnemies(dt, now);
      this.knockTree(now);
      this.updateBoss(dt, now);
      this.updateFriend(dt, now);
      this.updateItems(dt, now);
      this.updateCamera(dt);
      return;
    }

    if (a.inWater) {
      let tx = v.x, ty = v.y;
      const m = Math.hypot(tx, ty);
      if (m > 0.05) {
        let ang = Math.atan2(ty, tx);
        const snapped = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
        if (Math.abs(ang - snapped) < 0.14) ang = snapped;     // ~8 degrees
        tx = Math.cos(ang) * m; ty = Math.sin(ang) * m;
      }
      a.vx += (tx * T.swimSpeed - a.vx) * Math.min(1, T.swimAccel * dt);
      a.vy += (ty * T.swimSpeed - a.vy) * Math.min(1, T.swimDrag * dt);
      // Buoyancy that knows where the surface is.
      //
      // A constant lift has no equilibrium. It pushed her up until the
      // `inWater` probe cleared the waterline, at which point she was not
      // swimming any more: gravity took her, she fell back in, and the
      // re-entry played the splash. Floating idle in 1-1's pond she
      // oscillated between y 12.17 and 13.67 -- a tile and a half of drop --
      // about once every four seconds, for as long as you left her there.
      // From the player's seat that is a splash out of nowhere and a shove
      // downwards, with nothing on screen to explain either.
      //
      // Scaling the lift by how deep she is gives it the equilibrium it was
      // missing: full lift a tile under, none at the waterline. She rises and
      // SETTLES there instead of launching out of it.
      const surf = lv.waterTop[Math.floor(a.x)];
      const under = isFinite(surf) ? (a.y - a.bodyH * 0.2) - surf : 1;
      a.vy -= (T.buoyancy * 0.18) * clamp(under, 0, 1) * dt;
      if (this.takeJump(now)) {
        const d = Math.hypot(v.x, v.y) > 0.2 ? { x: v.x, y: v.y } : { x: 0, y: -1 };
        const n = Math.hypot(d.x, d.y);
        // Near the surface and heading up, the burst is a launch rather than a
        // stroke. Climbing out used to need her to break the surface first and
        // then find a second press in the half-tile where her feet were still
        // wet, which is a window, not a control.
        const surf = lv.waterTop[Math.floor(a.x)];
        const shallow = isFinite(surf) && a.y - surf < T.waterLaunchDepth;
        const power = (shallow && d.y < -0.2) ? T.burstOut : T.burstV;
        a.vx = d.x / n * power; a.vy = d.y / n * power;
        this.sound?.swimBurst();
      }
    } else {
      // Ducking. Only a big Maisie gains anything: folded down she is shorter
      // than she is standing, which is the whole point of the low tunnel. She
      // also cannot stand back up with a ceiling on her head, so the duck holds
      // itself until there is room, the way it does in every game that has one.
      const wantDuck = a.big && a.onGround && !a.climbing && v.y > 0.45;
      // No headroom means no standing up, whatever she is doing and whether or
      // not she is still holding down. Tying this to being grounded let her
      // stand up mid-hop inside the tunnel, at which point the collision
      // resolver shoved her out of the ceiling and she was stuck at the mouth
      // of it with no way back in. A duck she cannot leave must be a duck she
      // cannot accidentally drop.
      const noHeadroom = a.big && this.ceilingOver(a);
      const wasDucking = a.ducking;
      a.ducking = !a.climbing && !a.inWater && (wantDuck || noHeadroom);
      if (a.ducking && !wasDucking) {
        // Entering it with speed is a slide: she keeps what she had.
        a.sliding = Math.abs(a.vx) > T.slideMin;
        if (a.sliding) this.sound?.land?.();
      }
      if (!a.ducking) a.sliding = false;
      if (a.sliding && Math.abs(a.vx) < T.slideMin * 0.45) a.sliding = false;

      const ax = Math.abs(v.x);
      let target = 0;
      // Star power runs a quarter faster, the way the star does in the game
      // it is borrowed from: it is ten seconds of charging through things.
      const starred = now < a.starUntil;
      if (ax > T.deadZone) target = Math.sign(v.x) * ((ax - T.deadZone) / (1 - T.deadZone)) *
                                    T.runSpeed * (starred ? T.starRun : 1);
      if (a.ducking) {
        // A fast entry is a slide: she coasts and bleeds speed off. Once it has
        // decayed to a crawl she crouch-walks instead, which is slower than the
        // slide and much slower than running, so the slide is still worth
        // setting up. She is never left without a way to move, because a duck
        // that stalls under a ceiling she cannot stand up through is a trap,
        // and that is not a mechanic, it is a soft-lock.
        const crouch = target * T.crouchFactor;
        if (a.sliding && Math.abs(a.vx) > Math.abs(crouch)) {
          a.vx += clamp(-a.vx, -T.slideDecel * dt, T.slideDecel * dt);
        } else {
          a.sliding = false;
          a.vx += clamp(crouch - a.vx, -T.decel * dt, T.accel * dt);
        }
      } else {
        const rate = (target === 0 ? T.decel : T.accel) * (a.onGround ? 1 : T.airAccel / T.accel);
        a.vx += clamp(target - a.vx, -rate * dt, rate * dt);
      }
      a.vy += T.gravity * dt;
      if (a.vy > T.maxFall) a.vy = T.maxFall;

      if (a.onGround) a.lastGroundAt = now;
      const coyote = now - a.lastGroundAt < T.coyoteMs;
      // Breaking the surface counts as a launch point, or ponds are traps -- and
      // for a moment afterwards too, because the frame her feet leave the water
      // is not a frame anyone can aim at.
      if (a.feetWet) a.lastWetAt = now;
      const fromWater = !a.onGround &&
                        (a.feetWet || now - (a.lastWetAt || -1e9) < T.waterCoyoteMs);
      if (!noHeadroom && (a.onGround || coyote || fromWater) && this.takeJump(now)) {
        // ...and jumps a little higher. A little: a tile and a half more
        // than she can normally reach would walk her past half the stage.
        a.vy = -T.jumpV * (fromWater ? T.waterLeap : 1) * (now < a.starUntil ? T.starJump : 1);
        a.jumping = true; a.jumpStart = now; a.onGround = false; a.lastGroundAt = -1e9;
        this.sound?.jump(a.big);
      }
      if (a.jumping && a.vy < 0) {
        const held = now - a.jumpStart;
        if ((!inp.a.down && held > T.minJumpMs) || held > T.maxHoldMs) {
          if (!inp.a.down) a.vy *= T.jumpCut;
          a.jumping = false;
        }
      }
    }

    // Leaves, paced off distance climbed -- the same rule as footsteps, because
    // it is the same thing: a body moving against something.
    if (a.climbing && Math.abs(a.vy) > 0.4) {
      this.climbDist = (this.climbDist || 0) + Math.abs(a.vy) * dt;
      if (this.climbDist > 0.55) { this.climbDist = 0; this.sound?.rustle?.(); }
    } else this.climbDist = 0;

    // A step every third of a tile travelled, so the cadence tracks her speed.
    if (a.onGround && !a.inWater && Math.abs(a.vx) > 2.2) {
      this.stepDist = (this.stepDist || 0) + Math.abs(a.vx) * dt;
      if (this.stepDist > 0.95) {
        this.stepDist = 0;
        this.stepAlt = !this.stepAlt;
        this.sound?.step(this.stepAlt);
      }
    } else this.stepDist = 0;
    // Skid: still moving one way while the stick asks for the other.
    if (a.onGround && Math.abs(a.vx) > 4 && v.x !== 0 && Math.sign(v.x) !== Math.sign(a.vx)) {
      if (now - (this.lastSkid || 0) > 260) { this.lastSkid = now; this.sound?.skid(); }
    }
    if (Math.abs(a.vx) > 0.1) a.face = Math.sign(a.vx);
    this.moveAndCollide(a, dt, true);
    this.collect(now);
    this.updateEnemies(dt, now);
    this.knockTree(now);
    this.updateBoss(dt, now);
    this.updateFriend(dt, now);
    this.updateItems(dt, now);
    this.updateBubbles(dt, now);
    if (a.y - a.bodyH > lv.h + 1) this.die(now, 'pit');
    this.updateCamera(dt);
  }

  /** Inside the King. The stick does nothing; the button does everything.
   *
   * This is the one place in the game where mashing is the verb, and it earns
   * it: being swallowed is not damage, it is being held, and being held is
   * something you get out of by struggling. She loses no life and no size for
   * it -- what it costs is the time she spends in there, and the position she
   * had before he took her.
   *
   * The hold has an end of its own. A player who does not read the prompt, or
   * who hands the phone to someone smaller, must not be inside a frog for ever.
   */
  updateSwallowed(dt, now) {
    const a = this.axi, b = this.boss;
    if (!b) { a.eaten = false; return; }
    // She rides in his mouth, so the camera stays on the fight.
    const m = this.kingMouth();
    a.x = m.x; a.y = m.y;
    a.vx = 0; a.vy = 0;

    // He has to land before she can get out of him. Mashing free of a frog in
    // mid-air would drop her out of the sky, and it is also the wrong picture:
    // he caught her, and he comes down with her before anything else happens.
    const settled = this.bossGrounded();
    if (!this.kingScene) {
      if (settled) {
        if (this.takeJump(now)) {
          b.mash += 1 / T.kingMashes;
          b.mashAt = now;               // ...and he feels it, once, per press
          this.sound?.stomp();
        }
        b.mash = Math.max(0, b.mash - T.kingMashDecay / T.kingMashes * dt);
        if (b.mash >= 1) this.spitAxi(now);
      }
      // The way out on a timer runs whether he has landed or not: it is the
      // promise that nobody is inside a frog for ever, and it must not depend
      // on him managing to find the floor.
      if (now - b.heldAt > T.kingHoldMaxMs) this.spitAxi(now);
    }
    this.input.a.down = false;

    this.updateEnemies(dt, now);
    this.updateBoss(dt, now);
    this.updateFriend(dt, now);
    this.updateItems(dt, now);
    this.updateCamera(dt);
  }

  /** She stops to listen.
   *
   * The world does not tick while somebody is talking, so whatever she was
   * doing she went on doing -- frozen at a dead run, legs out, mid-stride,
   * while Mr Frog tells her how happy he is. That is not listening, it is a
   * photograph of her not listening.
   *
   * So she keeps exactly enough physics to come to rest: she bleeds off her
   * speed and she falls if she is in the air. Nothing else runs -- no input,
   * no enemies, no collecting, no hazards -- because stopping is the only
   * thing that should still be happening while someone else is speaking.
   *
   * She is not snapped to a halt either. A skid into stillness is a character
   * pulling up short because she has been spoken to; vx = 0 on the frame the
   * box opens is a bug in a cutscene.
   */
  listen(dt, now) {
    const a = this.axi;
    // Anything that is already driving her keeps her. This branch runs before
    // the goal slide, the death fall, the King's ending and being swallowed,
    // so without this it would be a second hand on the wheel during every one
    // of the scenes that has dialogue in it.
    if (a.eaten || a.won || this.dying || this.goal || this.gameOverAt
        || this.kingScene) return;
    a.vx += clamp(-a.vx, -T.decel * dt, T.decel * dt);
    if (Math.abs(a.vx) < 0.05) a.vx = 0;
    // On a vine she stays on it and simply stops climbing; everywhere else she
    // finishes whatever fall she was in the middle of.
    if (a.climbing) {
      a.vy = 0;
      return;
    }
    a.vy += T.gravity * dt;
    if (a.vy > T.maxFall) a.vy = T.maxFall;
    this.moveAndCollide(a, dt, true);
  }

  /** The end-of-stage sequence. Maisie is not driveable during it. */
  updateGoal(dt, now) {
    const a = this.axi, lv = this.level, st = lv.stalk;
    // The pennant is at the top of the pole until she takes hold of it, then
    // it comes down to where she is and rides the rest of the way with her.
    // Chased rather than snapped, so grabbing low brings it visibly DOWN the
    // pole to meet her instead of teleporting it to her hands -- and grabbing
    // high leaves it with hardly anywhere to go, which is the reward.
    if (st) {
      const want = clamp(a.y, st.top, st.bottom + 1);
      this.flagY += (want - this.flagY) * Math.min(1, FLAG_EASE * dt);
    }
    if (this.goal.phase === 'slide') {
      const g = this.goal;
      a.y += 7.5 * dt;
      a.face = 1;
      // The Dewdrops come off her as she goes, spread evenly down the slide.
      // A short slide from a low grab still pays all of its own before the
      // bottom, because the last of them is due before she gets there.
      const span = Math.max(0.01, st.bottom + 1 - g.fromY);
      const done = clamp((a.y - g.fromY) / span, 0, 1);
      while (g.given < g.award && done >= g.given / g.award) this.shakeDew(now, g.given++);
      if (a.y >= st.bottom + 1) {
        a.y = st.bottom + 1;
        a.climbing = false;
        while (g.given < g.award) this.shakeDew(now, g.given++);
        this.goal.phase = 'walk';
        this.sound?.step();
      }
    } else {
      a.vx = 4.2; a.face = 1;
      a.vy += T.gravity * dt;
      this.moveAndCollide(a, dt, true);
      this.updateFriend(dt, now);

      let shrineX = null;
      for (let y = 0; y < lv.h && shrineX === null; y++) {
        for (let x = st.x; x < lv.w; x++) if (lv.at(x, y) === 'S') { shrineX = x; break; }
      }
      if (shrineX !== null && a.x >= shrineX + 0.5) {
        a.won = true; a.vx = 0;
        this.sound?.shrine(); this.music?.setLevel(0);
      }
    }
    this.updateCamera(dt);
  }

  /** Dewdrops out of a pod: counted, and tossed up out of it. */
  podDew(x, y, n) {
    const now = clock();
    for (let i = 0; i < n; i++) {
      this.gainDew(now);
      (this.flagDrops ||= []).push({
        at: now + i * 90, x: x + 0.5 + (i - (n - 1) / 2) * 0.25, y: y - 0.2,
        vx: (i - (n - 1) / 2) * 1.4, vy: -(7 + hash(i + 3) * 1.5),
      });
    }
  }

  /** One Dewdrop shaken off her on the way down the stalk: counted now, and
   * sent flying off the pole as a particle. Alternate sides, so five of them
   * fan out rather than stacking up. */
  shakeDew(now, i) {
    const a = this.axi;
    this.gainDew(now);
    const side = i % 2 ? -1 : 1;
    (this.flagDrops ||= []).push({
      at: now, x: a.x + side * 0.35, y: a.y - 0.7,
      vx: side * (2.2 + hash(i + 7) * 1.4), vy: -(5.5 + hash(i + 19) * 2.0),
    });
  }

  /** Hand the touch choices to the input. */
  applyControls() {
    this.input.stickMode = this.settings.stick;
    this.input.aSpot = Number.isFinite(this.settings.aX) ? { x: this.settings.aX, y: this.settings.aY } : null;
    this.input.setJump(this.settings.jump);
    this.input.setTilt(this.settings.tilt);
  }

  /** The settings panel and the screen for moving the A button, which the
   * title and the pause menu share. True if either is up and took the frame.
   */
  updatePanel(tap) {
    const t = this.title, inp = this.input;
    // Moving the A button: DONE keeps it there, RESET puts it back in the
    // corner. Either way, back to the settings after DONE.
    if (t.placing) {
      t.placeA = { x: inp.aPos.x, y: inp.aPos.y, r: inp.aR || C.aR };
      if (tap) {
        const h = t.hitPlacing(inp.lastTap);
        if (h === 'reset') { inp.aSpot = null; inp.layout(this.vw, this.vh, this.safe); }
        else if (h === 'done') {
          const sp = inp.aSpot;
          this.settings.aX = sp ? sp.x : null; this.settings.aY = sp ? sp.y : null;
          saveSettings(this.settings);
          t.placing = false; inp.placeMode = false;
          t.settingsOpen = true;
        }
      }
    } else if (t.settingsOpen) {
      if (tap) this.applySetting(t.hitSettings(inp.lastTap));
    } else return false;
    inp.a.consumed = true; inp.a.down = false;
    return true;
  }

  // ----------------------------------------------------------------- pause --
  /** Only a stage in progress pauses. The title has nothing running, and the
   * bonus game and the walk to the shrine are over in seconds. */
  canPause() {
    return this.phase === 'play' && !this.axi.won && !this.toTitling;
  }

  /** Stop the world and put the settings up over it. */
  pause() {
    this.paused = true;
    const t = this.title;
    t.settings = this.settings;
    t.pausing = true;
    t.settingsOpen = true;
    t.pick = PANEL_ROWS;               // on RESUME, so a second press undoes the first
    this.input.takeTap();
    this.input.a.consumed = true;
    // The music stops where it is rather than playing on under a menu.
    this.music?.s?.engine?.setMusicGain(0.0001);
    this.sound?.cue?.('pause');
  }

  resume() {
    const t = this.title;
    this.paused = false;
    t.pausing = false; t.settingsOpen = false;
    if (t.placing) { t.placing = false; this.input.placeMode = false; }
    this.input.takeTap();
    this.input.a.consumed = true; this.input.a.down = false;
    if (!this.upright) this.music?.setLevel(this.music.level);
    saveSettings(this.settings);
  }

  updatePause() {
    const tap = this.input.takeTap();
    this.input.takePadRestart();
    this.input.takePadLang();
    this.title.settings = this.settings;
    this.title.lang = locale();
    // Only the panel is up while paused; if it has somehow closed, so has the pause.
    if (!this.updatePanel(tap)) this.resume();
  }

  // ------------------------------------------------------------ telemetry --
  /** Where she is and what she has: the shape every attempt row ends with. */
  telSnap() {
    const a = this.axi;
    return { x: +a.x.toFixed(2), y: +a.y.toFixed(2), lives: a.lives, dew: a.dew,
             pearls: a.pearls, big: !!a.big };
  }

  stageId() { return `${STAGE.world}-${STAGE.stage}`; }

  /** Once a step while a stage is on: counts the time actually played,
   * starts an attempt when a life begins and ends it when the shrine is
   * reached. Deaths end theirs in die(), where the cause is known. */
  telemetry(dt, now) {
    const t = this.tel, a = this.axi, inp = this.input, s = this.settings;
    if (!t.enabled) return;
    t.input = inp.touch ? 'touch' : inp.pad?.on ? 'pad' : 'keys';
    t.lang = locale();
    t.settings = { jump: s.jump, stick: s.stick, tilt: !!s.tilt, fps: s.fps, muted: !!s.muted, volume: s.volume };
    const live = !this.dying && !a.won && !this.gameOverAt && !(this.cardUntil && now < this.cardUntil);
    if (live) t.play += dt;
    if (!t.cur && live) t.begin(this.stageId(), this.level.hash, +a.x.toFixed(2));
    if (!t.cur) return;
    if (a.won) t.end('cleared', this.telSnap());
    else if ((this.telTick = (this.telTick || 0) + 1) % 60 === 0) t.note(this.telSnap());
  }

  /** Push the chosen volume and mute at the mixer. */
  applyAudio() {
    this.sound?.setVolume(this.settings.volume);
    this.sound?.setMuted(this.settings.muted);
  }

  /** One press on the settings panel, from a tap or from a key.
   *
   * Everything is saved the moment it changes rather than on the way out,
   * because the way out of this panel on a phone is sometimes the back
   * gesture and there is no moment to hook.
   */
  applySetting(hit) {
    if (!hit || !hit.row) return;
    const s = this.settings;
    if (hit.row === 'back') {
      this.title.settingsOpen = false;
      saveSettings(s);
      if (this.paused) this.resume();
      return;
    }
    if (hit.row === 'quit') {
      // Out to the title, which is where Escape used to go on its own.
      this.tel.end('quit', this.telSnap());
      this.resume();
      this.toTitling = true;
      this.toTitle().finally(() => { this.toTitling = false; });
      return;
    }
    if (hit.row === 'sound') s.muted = !s.muted;
    else if (hit.row === 'volume') s.volume = clamp(Math.round((s.volume + hit.dir * 0.1) * 10) / 10, 0, 1);
    else if (hit.row === 'fps') {
      const i = Math.max(0, FPS_CHOICES.indexOf(s.fps));
      s.fps = FPS_CHOICES[(i + (hit.dir < 0 ? FPS_CHOICES.length - 1 : 1)) % FPS_CHOICES.length];
    }
    else if (hit.row === 'stick') s.stick = s.stick === 'fixed' ? 'anywhere' : 'fixed';
    else if (hit.row === 'jump') {
      const i = Math.max(0, JUMP_CHOICES.indexOf(s.jump));
      s.jump = JUMP_CHOICES[(i + (hit.dir < 0 ? JUMP_CHOICES.length - 1 : 1)) % JUMP_CHOICES.length];
    }
    else if (hit.row === 'tilt') s.tilt = !s.tilt;
    else if (hit.row === 'aspot') {
      // Off to the screen for moving it; the settings come back after.
      this.title.settingsOpen = false;
      this.title.placing = true;
      this.input.placeMode = true;
      this.input.placeGuard = p => this.title.hitPlacing(p) !== null;
      this.input.a.consumed = true;
      return;
    }
    this.applyControls();
    this.applyAudio();
    saveSettings(s);
    // So a change to the sound can be heard as a sound, which is the only
    // honest way to show a volume.
    if (hit.row === 'sound' || hit.row === 'volume') this.sound?.dew?.(0);
  }

  /** The settings panel, from the keyboard.
   *
   * Arrows only for moving about, because W and S are climb keys everywhere
   * else and S is what opens this. Left and right change a row; the jump key
   * and Enter both work it, since both are "yes" in this game.
   */
  settingsKey(code) {
    const t = this.title;
    if (code === 'Escape' || code === 'KeyS' || code === 'KeyP') {
      if (t.placing) return;
      this.applySetting({ row: 'back', dir: 0 }); return;
    }
    const n = t.rows.length;
    if (!n) return;                    // it has not been drawn yet
    if (code === 'ArrowUp') { t.pick = (t.pick + n - 1) % n; return; }
    if (code === 'ArrowDown') { t.pick = (t.pick + 1) % n; return; }
    const row = t.rows[Math.min(t.pick, n - 1)];
    if (code === 'ArrowLeft') this.applySetting({ row: row.key, dir: -1 });
    else if (code === 'ArrowRight' || code === 'Enter'
             || KEYS.jump.includes(code)) this.applySetting({ row: row.key, dir: 1 });
  }

  takeJump(now) {
    const a = this.input.a;
    if (!a.consumed && now - a.pressedAt < T.bufferMs) { a.consumed = true; return true; }
    return false;
  }

  updateCamera(dt, snap = false) {
    const a = this.axi, lv = this.level;
    const half = this.viewW / this.tile / 2;
    const wasX = this.camX;
    // The look-ahead has to travel. Flipping it with a.face teleports the view.
    this.camLook += (a.face * 1.6 - this.camLook) * (1 - Math.exp(-dt * 4));
    this.camX = clamp(a.x - half + this.camLook, 0, Math.max(0, lv.w - half * 2));
    // Inside the arena the view is nailed to it. A boss fight you can scroll
    // away from is a boss fight you can decline. Driven by the lock, so the
    // frame the lock comes off is the frame the camera starts handing back.
    if (this.lock && lv.arenaAt) {
      // It SLIDES in. Snapping the view a screen sideways the instant she
      // crosses a line is a cut, and a cut says the game changed scene; a
      // slide says she walked into somewhere. Same easing as the release, so
      // entering and leaving the arena feel like the same door.
      //
      // At the speed the world was ALREADY moving. This used to be an ease
      // from wherever the view happened to be, and the arena's resting place
      // is six tiles on from there -- so on the frame of the lock the world
      // jumped from her walking pace to twenty-five tiles a second and then
      // braked. Now the view carries on at the pace it had, and brakes only
      // as it arrives, the way a camera operator would.
      const want = clamp(lv.arenaAt - 1, 0, Math.max(0, lv.w - half * 2));
      if (this.camHold == null) {
        this.camHold = wasX ?? this.camX;
        // From more than a screen away (she was put there, not walked there)
        // there is no pace to keep, and crossing the gap at walking speed
        // would be a long pan over nothing.
        if (Math.abs(want - this.camHold) > half * 2) this.camHold = want - Math.sign(want - this.camHold) * half;
        this.camCruise = clamp(Math.abs(this.camV || 0), CAM_LOCK.minSpeed, T.runSpeed);
      }
      this.camWant = want;
      const rem = want - this.camHold;
      const v = Math.min(this.camCruise, Math.sqrt(2 * CAM_LOCK.brake * Math.abs(rem)));
      const step = v * dt;
      this.camHold = Math.abs(rem) <= step ? want : this.camHold + Math.sign(rem) * step;
      this.camX = this.camHold;
    } else if (this.camHold != null) {
      // Handed back rather than dropped. The fight ends with the view pinned a
      // screen away from where she is standing, so releasing it on one frame
      // would cut across the whole arena and read as a scene change.
      this.camHold += (this.camX - this.camHold) * (1 - Math.exp(-dt * 2.5));
      if (Math.abs(this.camX - this.camHold) < 0.04) this.camHold = null;
      else this.camX = this.camHold;
    }
    // How fast the view is travelling, so the lock can take over at that pace.
    if (!snap && wasX !== undefined && dt > 0) this.camV = (this.camX - wasX) / dt;
    // Vertical: the view is still 9 rows, but a level taller than that scrolls,
    // which is what lets the vine lead somewhere the camera can follow.
    const wantY = clamp(a.y - ROWS * 0.68, 0, Math.max(0, lv.h - ROWS));
    if (snap || this.camY === undefined) this.camY = wantY;
    else this.camY += (wantY - this.camY) * (1 - Math.exp(-dt * 5));
  }

  /** Which frame of the spin a checkpoint sign is showing.
   *
   * Frame 0 is the green tick and frame 4 is the axolotl, so an untaken sign
   * rests on 4 and a taken one on 0. Between them it SPINS, and the spin is
   * the whole point: fast enough to blur the two faces together, slowing into
   * the tick so it lands rather than stops.
   *
   * Five and a half turns in two and a half seconds, eased out hard. The
   * half-turn matters -- it starts on the axolotl and has to finish on the
   * tick, so the distance travelled is a whole number of turns PLUS the half
   * that separates the faces. Anything else lands on the wrong face and the
   * animation reads as having broken rather than finished.
   */
  signFrame(postX, now) {
    const taken = postX <= this.axi.checkpoint.x;
    if (!taken) return 4;                       // the axolotl, waiting
    const live = Math.abs(postX - this.axi.checkpoint.x) < 0.01;
    const age = now - (this.checkAt || -1e9);
    if (!live || age >= SIGN_SPIN_MS) return 0; // the tick, at rest
    const u = age / SIGN_SPIN_MS;
    const eased = 1 - Math.pow(1 - u, 3);       // quick, then settling
    const turns = SIGN_TURNS + 0.5;             // axolotl -> ...  -> tick
    const from = 4 / 8;                         // where it starts, in turns
    const at = from + eased * turns;
    return Math.floor(at * 8) % 8;
  }

  /** Walk anything that reset on top of the respawn point off it.
   *
   * Sideways, the way it was already going, so it reads as a bug that had
   * wandered on rather than one that teleported. Far enough that she has the
   * beat she is owed to see it and decide.
   */
  clearSpawn(at) {
    if (!at) return;
    // Three tiles was not enough: a bug put down three tiles off, or one that
    // started five tiles off walking in, reached her before the blink ran out.
    // Anything within CLEAR is moved out past it, and anything within WATCH
    // is turned to face away, so the first few seconds are hers.
    const CLEAR = 5, WATCH = 9;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.x - at.x;
      if (Math.abs(dx) >= WATCH || Math.abs(e.y - at.y) > 3) continue;
      const away = dx === 0 ? (e.dir || 1) : Math.sign(dx);
      if (Math.abs(dx) < CLEAR) {
        const spot = this.clearSpot(e, at.x, away, CLEAR);
        // Nowhere for it to stand -- a wall, a drop -- and it sits this life
        // out. The next reset brings it back.
        if (spot === null) { e.dead = true; continue; }
        const moved = spot - e.x;
        e.x = spot;
        if (e.home !== undefined) e.home += moved;
      }
      e.dir = away;                 // and heading out, not straight back in
    }
  }

  /** Where an enemy moved off the respawn point can go: at least `clear`
   * tiles from it, on the side it was already on if there is room, somewhere
   * it can stand -- open at its body, ground under a walker's feet, water
   * round a swimmer. Null if neither side has anywhere within a few tiles. */
  clearSpot(e, x0, away, clear) {
    const lv = this.level;
    const body = Math.floor(e.y - 0.5), feet = Math.round(e.y);
    const fits = x => {
      const cx = Math.floor(x);
      if (cx < 0 || cx >= lv.w || lv.isSolid(cx, body)) return false;
      if (e.swims) return lv.isSubmerged(cx, body);
      if (e.flies) return true;
      return lv.isSolid(cx, feet) || lv.at(cx, feet) === '=';
    };
    for (const side of [away, -away]) {
      for (let d = clear; d <= clear + 5; d += 0.5) {
        const x = x0 + side * d;
        if (fits(x)) return x;
      }
    }
    return null;
  }

  /** The screen lock: on or off, switchable at any moment.
   *
   * `this.lock = { left, right }` holds every character inside those walls;
   * `this.lock = null` lets them all go. Nothing else about the fight is
   * encoded in it, which is the point -- it used to be implied by the arena
   * object existing, so turning the lock off meant destroying the fight state
   * and turning it back on meant starting the fight again.
   *
   * Everyone, not just Maisie. A boss who can hop out of the arena the player
   * is being held inside is worse than no lock at all.
   */
  applyLock() {
    const L = this.lock;
    if (!L) return;
    const hold = (c, w) => {
      if (!c) return;
      const lo = L.left + w / 2, hi = L.right - w / 2;
      if (c.x < lo) { c.x = lo; if (c.vx < 0) c.vx = 0; }
      if (c.x > hi) { c.x = hi; if (c.vx > 0) c.vx = 0; }
    };
    hold(this.axi, T.bodyW);
    hold(this.boss, T.kingW);
    hold(this.friend, 0.8);
    // Enemies ALREADY in the arena stay in it; everything outside stays out.
    // This used to hold every enemy in the stage, wherever it was, so on the
    // frame the lock came on each dragonfly in the level -- some of them a
    // hundred tiles away -- was put down at the arena's edge at once, and the
    // player saw a flock appear from nowhere.
    for (const e of this.enemies) {
      if (e.dead) continue;
      const w = 0.8;
      if (e.x < L.left) {
        if (e.x > L.left - w / 2) { e.x = L.left - w / 2; if (e.dir > 0) e.dir = -1; }
      } else if (e.x > L.right) {
        if (e.x < L.right + w / 2) { e.x = L.right + w / 2; if (e.dir < 0) e.dir = 1; }
      } else hold(e, w);
    }
  }

  moveAndCollide(e, dt, isAxi) {
    const lv = this.level;
    const w = T.bodyW, h = isAxi ? e.bodyH : 0.8;
    e.x += e.vx * dt;
    let l = e.x - w / 2, r = e.x + w / 2;
    for (let y = Math.floor(e.y - h); y <= Math.floor(e.y - 0.02); y++) {
      if (lv.isSolid(Math.floor(l), y)) { e.x = Math.floor(l) + 1 + w / 2; e.vx = 0; e.bumped = true; }
      if (lv.isSolid(Math.floor(r), y)) { e.x = Math.floor(r) - w / 2; e.vx = 0; e.bumped = true; }
      l = e.x - w / 2; r = e.x + w / 2;
    }
    const prevFeet = e.y;
    e.y += e.vy * dt;
    // Her FEET are as wide as she is drawn; her SIDES are not.
    //
    // Big Masie is drawn 1.42x and collides at the same 0.72 tiles wide she
    // always did, so she looks half a tile wider than she lands. You aim the
    // jump with the body you can see, touch down with the edge of it over the
    // log, and drop straight past -- which reads as the platform having a
    // hitbox that is wrong, because it does.
    //
    // Only the footprint grows. Widening the whole box would stop her fitting
    // down the one-tile corridors the stages are built around, and a wider
    // body pressed against a wall is a worse bug than a narrow one.
    const fw = isAxi && e.big ? w * T.bigScale : w;
    l = e.x - fw / 2 + 0.02; r = e.x + fw / 2 - 0.02;
    if (e.vy >= 0) {
      const feet = Math.floor(e.y);
      let landed = false;
      for (let x = Math.floor(l); x <= Math.floor(r); x++) {
        if (lv.isSolid(x, feet)) landed = true;
        if (lv.isOneWay(x, feet) && prevFeet <= feet + 0.001) landed = true;
      }
      if (landed) {
        if (isAxi) this.chain = 0;                 // the chain ends on the ground
        if (!e.onGround && isAxi) {
          e.landedAt = clock();
          // What she landed ON. A pad dips and the water slaps back round it;
          // stone does neither, and using one sound for both was the reason
          // the pond platforms felt like masonry.
          const floating = lv.isOneWay(e.x, Math.floor(e.y)) && !lv.isSolid(e.x, Math.floor(e.y));
          if (floating) this.sound?.padHop?.();
        }
        e.y = Math.floor(e.y); e.vy = 0; e.onGround = true;
      } else e.onGround = false;
    } else {
      const head = Math.floor(e.y - h);
      const hl = e.x - w / 2 + 0.02, hr = e.x + w / 2 - 0.02;
      for (let x = Math.floor(hl); x <= Math.floor(hr); x++) {
        if (lv.isSolid(x, head)) {
          e.y = head + 1 + h; e.vy = 0;
          if (isAxi && 'oOq'.includes(lv.at(x, head))) this.openPod(x, head);
        }
      }
      e.onGround = false;
    }
  }

  openPod(x, y) {
    const k = this.level.key(x, y);
    if (this.level.opened.has(k)) return;
    this.level.opened.add(k);
    this.sound?.pod();
    // A star pod ('O') gives star power, big or small, and the star does what
    // the one in the game it is borrowed from does: it bounces off, so it is
    // something to chase and not something to walk into.
    if (this.level.at(x, y) === 'O') {
      this.items.push({ kind: 'star', x: x + 0.5, y: y - 0.05, vy: -6.5,
                        vx: (this.axi.x <= x + 0.5 ? 1 : -1) * STAR_ITEM.speed, t: 0 });
      return;
    }
    // A Dewdrop pod ('q') is only ever Dewdrops: three, popped up out of it.
    // It looks like any pod, which is the point -- the power-up is in the
    // first one, and the second is a treat rather than a second chance.
    if (this.level.at(x, y) === 'q') { this.podDew(x, y, 3); return; }
    // A pod gives growth once; after that it is Dewdrops.
    if (!this.axi.big && !this.items.length) {
      // The bloom comes up, sits on the pod a beat, and sets off to the
      // right -- the way the mushroom from a Mario block does: turning at walls,
      // falling off edges, a thing to chase. Sitting still on top of the pod
      // it was a thing to jump for, and a small child does not jump for a
      // lily pad on a box.
      this.items.push({ kind: 'bloom', x: x + 0.5, y: y - 0.05, vy: -3.4, vx: 0,
                        go: BLOOM.speed, t: 0 });
    } else {
      this.podDew(x, y, 3);
    }
  }

  /** Knock the first cherry tree and it gives up a hidden life.
   *
   * Nothing marks it. A player who jumps into a tree because trees look like
   * they should do something is the player this is for, and one tree in the
   * stage rewards that. It pays out once: the item is the reward, not the tree.
   */
  knockTree(now) {
    const t = this.level.secretTree;
    if (!t || this.shaken) return;
    const a = this.axi;
    // The canopy, in tiles, measured off how the tree is actually drawn: 3.6
    // wide and 4.89 tall (its crop is 189x257), standing on the ground below it.
    const base = this.level.groundUnder(t.x, 3.6, t.y + 1);
    const cx = t.x + 0.5, head = a.y - a.bodyH;
    const top = base - 4.89, bottom = base - 2.2;
    if (a.vy >= 0) return;                       // only on the way up
    if (Math.abs(a.x - cx) > 1.1) return;
    if (head > bottom || head < top) return;
    this.shaken = true;
    this.shookAt = now;
    this.sound?.stomp();
    this.items.push({ kind: 'life', x: cx, y: base - 5.0, vy: -2.2, t: 0 });
  }

  updateItems(dt, now) {
    const a = this.axi;
    for (const it of this.items) {
      it.t += dt;
      it.vy += 26 * dt;
      it.y += it.vy * dt;
      if (it.vx) {
        const nx = it.x + it.vx * dt;
        // A star turns round at a wall; a bloom stops and waits against it.
        if (this.level.isSolid(nx + Math.sign(it.vx) * 0.3, it.y - 0.3)) it.vx = -it.vx;
        else it.x = nx;
      }
      // ...and a star bounces off ceilings, where a bloom never reaches one.
      if (it.kind === 'star' && it.vy < 0 && this.level.isSolid(it.x, Math.floor(it.y - 0.7))) {
        it.y = Math.floor(it.y - 0.7) + 1.7; it.vy = 0;
      }
      const floor = Math.floor(it.y);
      if (it.vy >= 0 && (this.level.isSolid(it.x, floor) || this.level.isOneWay(it.x, floor))) {
        it.y = floor;
        it.vy = it.kind === 'star' ? -STAR_ITEM.bounce : 0;
        // A bloom sets off once it has landed on the pod it came out of.
        if (it.go && !it.vx && it.t > BLOOM.wait) { it.vx = it.go; it.go = 0; }
      }
      // Off the bottom of the world, it is gone -- and the pod it came from
      // has given what it had.
      if (it.y > this.level.h + 2) it.taken = true;
      if (!it.taken && Math.abs(a.x - it.x) < 0.7 && a.y > it.y - 1.1 && a.y - a.bodyH < it.y + 0.2) {
        it.taken = true;
        if (it.kind === 'life') {
          a.lives++;
          this.oneUpAt = now;
          this.sound?.oneUp();
        } else if (it.kind === 'star') this.startStar(now);
        else this.grow(now);
      }
    }
    this.items = this.items.filter(i => !i.taken);
  }

  grow(now) {
    const a = this.axi;
    if (a.big) { a.dew += 3; return; }
    a.big = true;
    a.invulnUntil = now + 400;
    this.sound?.grow();
  }

  /** Damage. Big Maisie shrinks and is briefly safe; small Maisie dies. */
  hurt(now, cause = null) {
    const a = this.axi;
    if (now < a.invulnUntil) return;
    if (a.big) {
      a.big = false;
      a.invulnUntil = now + T.invulnMs;
      a.hurtAt = now;
      this.sound?.shrink();
    } else {
      this.die(now, cause);
    }
  }

  /** Whether there is a stage after this one to carry a prize into. */
  hasNextStage() { return STAGES.indexOf(STAGE) + 1 < STAGES.length; }

  /** Whether she found every Moon Pearl in this stage. */
  allPearls() {
    const lv = this.level;
    return lv.totalPearls > 0 && this.axi.pearls >= lv.totalPearls;
  }

  /** Whether the star comes out at the end of this stage. Always between
   * stages. After the last one only for a player who found all three --
   * there is no next stage for a consolation to point at, but finding every
   * Pearl in the hardest stage still deserves its spin. */
  bonusDue() { return this.hasNextStage() || this.allPearls(); }

  /** The star's bonus: the end of every stage but the last.
   *
   * All three gems and it is a game -- three reels of pictures, one press to
   * stop each. Fewer, and the star still comes, takes what she found, and
   * tells her she will find the rest next time. It always comes, because the
   * alternative is that missing a gem is punished with a plainer ending, and
   * this is a game for somebody small.
   */
  startBonus(now) {
    const a = this.axi, lv = this.level;
    const found = Math.min(3, a.pearls);
    const all = this.allPearls();
    this.bonus = {
      at: now, mode: all ? 'spin' : 'miss', found,
      line: all ? 'bonus.ask' : 'bonus.next',
      gemCue: 0, arrived: false,
      // Each reel starts on a different picture, so the frame never opens on
      // a match the player did nothing to earn.
      reels: BONUS_SPEED.map((v, k) => ({ o: k, v, stopped: false, target: 0 })),
      next: 0,             // the reel the next press stops
      stoppedAt: 0,
      doneAt: 0,           // when the last reel landed
      pic: null,           // the picture all three made, if they made one
      paid: false,
    };
    // Up-tempo: the star's own theme is for being consoled, and this is not.
    this.music?.setTune('bonus');
    this.music?.setLevel(0.5);
    // Anything pressed during the stage's ending belongs to the ending.
    this.input.takeTap();
    this.input.a.consumed = true;
  }

  updateBonus(dt, now) {
    const b = this.bonus, t = now - b.at;
    // Both taken, every step. A tap on the A button is a tap on the screen
    // AND a press of A, and `||` stopped at the first: the press sat in its
    // buffer and fired on the next step, so one tap stopped two reels and it
    // felt like the game was pressing for you.
    const tapped = this.input.takeTap(), jumped = this.takeJump(now);
    const asked = tapped || jumped;
    this.input.a.down = false;
    if (b.leaving) return;

    if (t > BONUS.arrive && !b.arrived) { b.arrived = true; this.sound?.pod?.(); }
    // The gems go up into the star one at a time, each with its own chime.
    while (b.gemCue < b.found && t > BONUS.gems + b.gemCue * BONUS.gemGap + BONUS.gemFly) {
      b.gemCue++;
      this.sound?.pearl();
    }

    if (b.mode === 'miss') {
      if (t > BONUS.missMax || (t > BONUS.missMin && asked)) this.finishBonus(now);
      return;
    }

    if (t < BONUS.spin) return;
    b.reels.forEach((r, k) => {
      if (!r.stopped) {
        // A click each time a picture crosses the middle of the window.
        const was = Math.round(r.o);
        r.o += r.v * dt;
        if (Math.round(r.o) !== was) this.sound?.reelTick(k);
      } else r.o += (r.target - r.o) * Math.min(1, dt * 1000 / BONUS.settle * 3);
    });
    const stopOne = () => {
      const r = b.reels[b.next++];
      r.stopped = true;
      // The picture nearest the middle of the frame when the press came.
      // Nearest, not next: a press on time lands on what the player saw.
      r.target = Math.round(r.o);
      b.stoppedAt = now;
      this.sound?.reelStop();
    };
    if (b.next < 3) {
      // Nor can one press arrive as two by a different road: nothing stops
      // a reel within a beat of the last one stopping.
      if (asked && t > BONUS.listen && now - b.stoppedAt > BONUS.pressGap) stopOne();
      // The machine only stops a reel for you when you have left it alone:
      // counted from your last press, not from when it started, so a player
      // who is timing it is never beaten to it.
      else if (now - Math.max(b.at + BONUS.spin, b.stoppedAt, b.pressedAt || 0) > BONUS.autoStop) stopOne();
      if (asked) b.pressedAt = now;
      return;
    }
    if (!b.doneAt) {
      if (now - b.stoppedAt < BONUS.settle) return;
      for (const r of b.reels) r.o = r.target;
      b.doneAt = now;
      const pics = b.reels.map(r => BONUS_PICS[((r.target % 3) + 3) % 3]);
      b.pic = pics.every(p => p === pics[0]) ? pics[0] : null;
      b.line = b.pic ? `bonus.${b.pic}` : 'bonus.miss';
      return;
    }
    const since = now - b.doneAt;
    if (!b.paid && since > BONUS.prize) {
      b.paid = true;
      const prize = b.pic && BONUS_PRIZE[b.pic];
      if (prize === 'life') { this.axi.lives++; this.sound?.oneUp(); }
      else if (prize === 'big') this.sound?.grow();
      else if (prize === 'star') { this.sound?.wand?.(); this.sound?.granted?.(); }
      else this.sound?.shrink();
      this.bonusPrize = prize || null;
      this.tel.event('bonus', this.stageId(), { pic: b.pic || null, prize: prize || null });
    }
    if (since > BONUS.leaveMax || (since > BONUS.leaveMin && asked)) this.finishBonus(now);
  }

  finishBonus(now) {
    this.bonus.leaving = true;
    this.advancing = true;
    this.advance(now).finally(() => { this.advancing = false; });
  }

  /** Ten seconds of the star's light: nothing can hurt her, and whatever she
   * touches is beaten. Its own music while it lasts, like the star in the
   * game this is borrowed from. */
  startStar(now) {
    const a = this.axi;
    a.starUntil = now + BONUS.starMs;
    a.invulnUntil = Math.max(a.invulnUntil, a.starUntil);
    this.sound?.granted?.();
    this.music?.setTune('bonus');
  }

  /** The last stage is over and there is no next one.
   *
   * The same star that gives her another life when she runs out, saying the
   * other thing it has to say. It grants nothing and it goes to the title
   * rather than back into the stage.
   */
  endDemo(now) {
    this.axi.won = false;          // or the won branch keeps this from running
    this.wonAt = 0;
    this.gameOverAt = now;
    this.overCue = 0;
    this.starLine = 'demo.1';
    this.starGrant = false;
    this.starThen = 'title';
    this.music?.setTune('star');
    this.music?.setLevel(0.5);
  }

  /** Back to the title, and back to the beginning.
   *
   * Loading 1-1 again matters: the title used to be reached with the last
   * stage still in memory, so pressing start after finishing played 1-3 for
   * a second time rather than starting the game.
   */
  async toTitle() {
    this.gameOverAt = 0;
    this.starLine = 'ui.oneMoreTry';
    this.starGrant = true;
    this.starThen = 'restart';
    this.phase = 'title';
    STAGE = START;
    this.carriedFriend = null;
    this.bonusPrize = null; this.starPending = false;
    this.seenOpening = false;      // the opening belongs to 1-1, and this is 1-1
    try {
      const r = await fetch(START.url + V);
      if (r.ok) this.level = new Level(await r.text());
    } catch { /* the title still draws; starting will use what is loaded */ }
    this.camX = undefined; this.camY = undefined;
    this.restart();
    this.cardUntil = 0;            // the card belongs to starting, not to this
    this.music?.setTune('world');
    this.music?.setLevel(0.5);
    this.updateCamera(1, true);
  }

  /** A death is a beat, not a teleport: the music stops, Maisie drops, then reset. */
  die(now, cause = null) {
    if (this.dying) return;
    const a = this.axi;
    a.deaths++;
    a.lives--;
    this.dying = { at: now, gameOver: a.lives <= 0 };
    this.tel.end(this.dying.gameOver ? 'gameover' : 'died', { ...this.telSnap(), cause });
    a.vx = 0; a.vy = -11.5;
    a.climbing = false; a.inWater = false; a.onGround = false;
    this.goal = null;
    // The pennant sits at the top of the pole until she takes hold of it.
    this.flagY = this.level.stalk ? this.level.stalk.top : 0;
    this.music?.setLevel(0);
    this.sound?.death();
  }

  updateDying(dt, now) {
    const a = this.axi;
    // She hangs, then falls out of the world. No collision: the floor is not
    // part of this any more.
    a.vy += T.gravity * 0.62 * dt;
    a.y += a.vy * dt;
    if (now - this.dying.at > T.dyingMs) {
      const over = this.dying.gameOver;
      this.dying = null;
      if (over) {
        this.gameOverAt = now;
        this.overCue = 0;
        // The star has a tune of its own, and it is the only one with no
        // drums under it. Losing the last life should not sound like the walk
        // that got you there, still going.
        this.music?.setTune('star');
        this.music?.setLevel(0.5);
      }
      else {
        this.resetWorld();
        a.reset(a.checkpoint);
        // The Moon Pearls she found are hers too, now. They used to go back
        // with the stage -- a count of what it still held -- which meant a
        // death after the hard one sent her back to fetch it again, and that
        // is the difference between a collectible and a chore. They stay found
        // (resetWorld keeps them taken) until the run through this stage ends:
        // out of lives, or on to the next one.
        a.big = false;
        a.invulnUntil = now + T.respawnGraceMs;
        // Nobody is standing on the checkpoint when she arrives back at it.
        // resetWorld puts every enemy back where it started, and a Mudbug
        // whose patrol starts near the flag started ON her -- so the grace ran
        // out with it still there and the respawn cost the life it had just
        // given back. Invulnerability cannot fix being inside something; the
        // only fix is for it not to be there.
        this.clearSpawn(a.checkpoint);
        this.camLook = 0;
        // Whoever is TRAVELLING with her comes back with her, rather than
        // being left standing wherever she died. A friend who has already
        // reached his lily pad is not travelling with her: he lives there
        // now, he said so, and dying at a checkpoint two hundred tiles later
        // should not summon him off his own doorstep. `state` cannot answer
        // this on its own -- a frog who has settled is still 'home', because
        // 'home' is where he was going and he is there.
        if (this.friend && this.friend.state !== 'wait' && !this.friendSettled) {
          this.friend.x = a.x - 1.2; this.friend.y = a.y; this.friend.vy = 0;
        }
        this.music?.setLevel(0.5);
        this.updateCamera(1, true);
      }
    }
    this.updateCamera(dt);
  }

  /** One Dewdrop more: the chime that climbs with a run of them, and a life
   * at fifty. Every way of getting one comes through here. */
  gainDew(now) {
    const a = this.axi;
    a.dew++;
    // Consecutive pickups climb, then reset: the run is the reward.
    if (now - (this.lastDew || 0) > 1100) this.dewRun = 0; else this.dewRun = Math.min(7, (this.dewRun || 0) + 1);
    this.lastDew = now;
    this.sound?.dew(this.dewRun);
    if (a.dew >= T.dewPerLife) {
      a.dew -= T.dewPerLife;
      a.lives++;
      this.oneUpAt = now;
      this.sound?.oneUp();
    }
  }

  collect(now) {
    const a = this.axi, lv = this.level;
    const x0 = Math.floor(a.left), x1 = Math.floor(a.right);
    const y0 = Math.floor(a.top), y1 = Math.floor(a.y - 0.01);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const c = lv.at(x, y), k = lv.key(x, y);
      if (lv.taken.has(k)) continue;
      if (c === 'd') {
        lv.taken.add(k);
        this.gainDew(now);
      }
      else if (c === 'P') { lv.taken.add(k); lv.pearlsTaken.add(k); a.pearls++; this.sound?.pearl(); }
      else if (c === 'C') {
        // Forward only. Walking back to an earlier marker used to move the
        // respawn backwards with her, so exploring behind you cost you ground
        // you had already won.
        if (x + 0.5 > a.checkpoint.x) {
          a.checkpoint = { x: x + 0.5, y: y + 1 };
          this.sound?.checkpoint();
          // What the badge pops off. Claiming one is a small win and it
          // deserves to be seen happening, not to be true the next time you
          // happen to look at the post.
          this.checkAt = now;
        }
      } else if (c === 'S' && !a.won) { a.won = true; this.sound?.shrine(); this.music?.setLevel(0); }
    }
  }

  /** The Frog King. Three stomps, and between them he hops at you.
   *
   * He telegraphs before every hop, because a boss you cannot read is a boss
   * you beat by luck. The crouch is the tell, the leap is the consequence, and
   * the moment he lands is the window: he sits still for a beat, and that beat
   * is what the platforms are for. Drop on him from one and you hit him on the
   * way down without ever being level with him.
   *
   * Each hit stuns him, stars and all, and he gets faster afterwards, so the
   * fight tightens rather than repeating.
   */
  updateBoss(dt, now) {
    const b = this.boss;
    if (!b) return;
    const a = this.axi, lv = this.level;
    b.t += dt;

    // He falls in EVERY state, before anything else gets a chance to return.
    //
    // The state machine used to return before the physics ran, so a King who
    // was hit in mid-air, or who caught her with his tongue on the way down,
    // simply stopped where he was: gravity never reached him again and he hung
    // in the sky for the rest of the fight, with her inside him. Whatever he is
    // doing -- stunned, chewing, waiting, or being talked to by his son -- he
    // is still a very heavy frog, and heavy frogs come down.
    this.fallBoss(dt, now);

    // Nothing else he does matters once his son has him: the scene drives him.
    // This comes BEFORE the waiting check, because by then the arena has been
    // handed back and he would otherwise be forced to idle in the middle of
    // spitting her out.
    // The last stomp: stars, a pause, and then the temper.
    if (this.kingScene === 'stars') {
      b.face = Math.sign(this.axi.x - b.x) || b.face;
      if (b.state === 'stunned' && now > b.stunUntil) {
        // The stars are gone. Before he says anything, the two of them go to
        // their marks: her a little left of the middle of the arena, him the
        // same distance right of it, facing each other across the open
        // ground -- so the argument and his son's arrival are a scene with
        // everybody in it, not a line of dialogue over wherever they fell.
        const [L, R] = lv.bossArena, mid = (L + R) / 2;
        const ground = this.surfaceY(mid, b.y, true);
        const kx = this.bossClearX(mid + T.kingMarkApart, ground, true);
        this.marks = { her: mid - T.kingMarkApart, him: kx, readyAt: 0 };
        this.kingScene = 'places';
        b.dropping = ground > b.y + 0.5;
        if (Math.abs(b.x - kx) > 0.2 || b.dropping) this.bossLeapTo(kx, ground);
        else this.setBossState('idle', now);
      }
      return;
    }
    if (this.kingScene === 'places') {
      const m = this.marks;
      if (b.state === 'leap') {
        const step = Math.abs(b.vx) * dt;
        if (Math.abs(b.tx - b.x) <= step) b.x = b.tx;
        else b.x += Math.sign(b.tx - b.x) * step;
      } else if (b.state === 'land' && now - b.animAt > T.kingLandMs) this.setBossState('idle', now);
      const herThere = Math.abs(a.x - m.her) < 0.15 && a.onGround;
      const himThere = b.state === 'idle' && this.bossGrounded();
      if (herThere && himThere) {
        b.face = Math.sign(a.x - b.x) || -1;
        if (!m.readyAt) m.readyAt = now;
        if (now - m.readyAt > T.kingMadPauseMs && !this.dialog.active) {
          this.kingScene = 'mad';
          this.sound?.challenge?.();
          this.dialog.show(KING_MAD, now);
        }
      }
      return;
    }
    if (this.kingScene === 'mad') {
      if (!this.dialog.active) this.endFight(now, true);
      return;
    }
    if (this.kingScene && this.kingScene !== 'fighting') {
      if (b.state !== 'spit' && b.state !== 'eating') b.state = 'idle';
      if (b.state === 'spit' && now - b.animAt > T.kingSpitMs) this.setBossState('idle', now);
      return;
    }

    // He is not fighting until she has walked in and he has had his say.
    //
    // His state machine used to run from the moment the level loaded, so he
    // spent the whole stage hopping at a Maisie who was eighty tiles away, and
    // was standing at the arena's entrance, in her face, by the time she
    // arrived. There was no walking into his arena: he met her at the door.
    if (!this.arena || !this.arena.fighting) {
      if (b.state !== 'idle') this.setBossState('idle', now);
      if (this.arena) b.face = Math.sign(a.x - b.x) || b.face;
      b.nextAt = now + b.rest;          // and he does not open with a leap
      return;
    }

    // She is in his mouth. He shakes, and the struggle is run from her side of
    // it, in updateSwallowed -- but only once his feet are back on the ground.
    if (b.state === 'eating') return;

    if (b.state === 'spit') {
      if (now - b.animAt > T.kingSpitMs) { this.setBossState('idle', now); b.nextAt = now + b.rest; }
      return;
    }

    if (b.state === 'stunned') {
      if (now > b.stunUntil) { this.setBossState('idle', now); b.nextAt = now + b.rest; }
      return;
    }

    const grounded = this.bossGrounded();
    if (b.state === 'leap') {
      // The rise and the fall are in fallBoss; steering the leap is his.
      //
      // He aims at where she WAS when he crouched, and stops when he gets
      // there. Before, he simply travelled at leap speed for as long as he was
      // airborne, which meant the length of his jump was decided by how long
      // he happened to stay up rather than by where she stood -- so he sailed
      // over her whenever she was close and fell short whenever she was not.
      // Landing on the spot she just left is what makes him read as chasing
      // her, and it is what gives her the beat to be somewhere else.
      //
      // His sideways speed is worked out for this leap alone (see the crouch),
      // so the arc comes down exactly where he called it: a short hop when she
      // is near, a great royal bound across the arena when she is not.
      const step = Math.abs(b.vx) * dt;
      if (Math.abs(b.tx - b.x) <= step) b.x = b.tx;
      else b.x = clamp(b.x + Math.sign(b.tx - b.x) * step, lv.bossArena[0], lv.bossArena[1]);
    } else if (b.state === 'land') {
      if (now - b.animAt > T.kingLandMs) { this.setBossState('idle', now); b.nextAt = now + b.rest; }
    } else if (b.state === 'tongue') {
      // The tongue is only out for the middle of the flick, which is what
      // makes standing in front of him a choice rather than a punishment.
      const p = (now - b.animAt) / T.kingTongueMs;
      if (p > T.kingTongueOut[0] && p < T.kingTongueOut[1]) {
        const reach = b.x + b.face * T.kingTongueReach;
        const near = b.face > 0 ? (a.x > b.x && a.x < reach) : (a.x < b.x && a.x > reach);
        if (near && a.y > b.y - T.kingH && a.y - a.bodyH < b.y + 0.2) this.eatAxi(now);
      }
      if (p >= 1) { this.setBossState('idle', now); b.nextAt = now + b.rest; }
    } else if (b.state === 'crouch') {
      if (now >= b.nextAt) {
        this.setBossState('leap', now);
        // Where she is at the tell, not where she is mid-flight. The crouch is
        // the warning, and a warning that does not commit him to anything is
        // not a warning -- she has to be able to leave the spot he called.
        //
        // And WHERE she is includes how high: the ground, or a log. He used to
        // leap at her x with one fixed jump, which never got him onto a log,
        // so a log was somewhere to wait forever. Now the spot is the surface
        // under her feet, and a log is where he lands if she stays on it.
        let ty = this.surfaceY(a.x, a.y, false);
        // Coming DOWN off a log means dropping through it, which is the whole
        // reason the logs and the ground are two places rather than one.
        b.dropping = ty > b.y + 0.5;
        // Somewhere all of him fits. He is two and a half tiles tall and a
        // tile and a half wide, and a spot picked by her x alone could stand
        // him against the end of a log with it through his middle.
        const tx = this.bossClearX(clamp(a.x, lv.bossArena[0] + T.kingW, lv.bossArena[1] - T.kingW),
                                   ty, b.dropping);
        this.bossLeapTo(tx, this.surfaceY(tx, ty, b.dropping));
      }
    } else {                                  // idle
      b.face = Math.sign(a.x - b.x) || b.face;
      if (grounded && now >= b.nextAt) {
        // Close enough to lick, and he licks; otherwise he jumps at her. Two
        // attacks with one rule between them, and the rule is where she stands.
        const close = Math.abs(a.x - b.x) < T.kingTongueReach && a.y > b.y - 1.2;
        if (close) { this.setBossState('tongue', now); this.sound?.tongue?.(); }
        else { this.setBossState('crouch', now); b.nextAt = now + T.kingTellMs; }
      }
    }

    // Contact. From above and falling it is a stomp; anything else and he has
    // her. It costs her nothing but time, which is why this fight can be as
    // rough as it likes.
    const dx = Math.abs(a.x - b.x), dy = a.y - b.y;
    if (dx < T.kingW / 2 + T.bodyW / 2 && dy > -T.kingH - a.bodyH && dy < 0.6) {
      // WHERE she is decides this, not how fast she happens to be going.
      //
      // It used to need a.vy > 0 -- strictly falling -- and his contact box
      // starts a body's height above him, so a jump that PEAKED on his head
      // entered the box at the apex with vy passing through zero and he ate
      // her for it. Measured on a grid of drops: from a tile up or more it was
      // a stomp every time, from half a tile it was eaten every time, and the
      // difference was nothing the player can see. That is the inconsistency.
      //
      // Her feet in his upper half is a stomp. The velocity test survives only
      // to rule out a genuine launch upward THROUGH him from below, which is
      // not landing on anybody.
      const onTop = a.y - 0.3 < b.y - T.kingH * 0.5;
      if (onTop && a.vy > -T.stompBounce * 0.5) this.hitBoss(now);
      else this.eatAxi(now);
    }
  }

  /** Launch him at (tx, ty): the arc for this leap alone.
   *
   * Its top is a little over the higher of the two ends, and higher the
   * further he is going -- a hop next door, a bound across the room -- and a
   * drop is only a small hop off the edge. From the top and both ends come
   * the launch speed and the time in the air, and from the time in the air,
   * how fast he has to travel sideways to come down on the spot and nowhere
   * else. `b.dropping` must already say whether he is going down through a
   * log to get there.
   */
  bossLeapTo(tx, ty) {
    const b = this.boss;
    b.tx = tx; b.ty = ty;
    b.dir = Math.sign(tx - b.x) || 1;
    b.face = b.dir;
    const dx = Math.abs(tx - b.x);
    const apex = b.dropping ? b.y - 0.8
      : Math.min(b.y, ty) - clamp(1.1 + dx * 0.3, 1.3, 4.2);
    const g = T.gravity;
    b.vy = -Math.sqrt(2 * g * (b.y - apex));
    const air = -b.vy / g + Math.sqrt(2 * (ty - apex) / g);
    b.vx = dx / Math.max(0.2, air);
    b.state = 'leap'; b.animAt = clock();
  }

  /** The first thing at or below `from` that holds a body standing at x:
   * solid ground, or a log unless he is dropping through the logs. */
  surfaceY(x, from, dropping) {
    const lv = this.level, col = Math.floor(x);
    for (let y = Math.max(0, Math.ceil(from - 0.05)); y < lv.h; y++) {
      if (lv.isSolid(col, y) || (!dropping && lv.isOneWay(col, y))) return y;
    }
    return lv.h;
  }

  /** Whether all of him fits standing at x with his feet on row y: nothing
   * solid or one-way anywhere in the box his body takes up. */
  bossFits(x, y) {
    const lv = this.level;
    const half = T.kingW / 2 - 0.05;
    for (let r = Math.floor(y - T.kingH); r < y; r++) {
      for (const cx of [x - half, x, x + half]) {
        const c = Math.floor(cx);
        if (lv.isSolid(c, r) || lv.isOneWay(c, r)) return false;
      }
    }
    return true;
  }

  /** The nearest x to the one he wants where he would land fitting, on
   * whatever surface is under it at the height he is aiming for. */
  bossClearX(want, ty, dropping) {
    const lo = this.level.bossArena[0] + T.kingW, hi = this.level.bossArena[1] - T.kingW;
    for (let d = 0; d <= hi - lo; d += 0.25) {
      for (const x of d ? [want - d, want + d] : [want]) {
        if (x < lo || x > hi) continue;
        if (this.bossFits(x, this.surfaceY(x, ty, dropping))) return x;
      }
    }
    return want;
  }

  /** Is he standing on something? */
  bossGrounded() {
    const b = this.boss, lv = this.level;
    // Standing means his feet are ON the top of a cell, not anywhere inside
    // one. This used to test only which cell his feet were in, so a leap
    // whose top happened to fall inside a log counted as landing on it: his
    // speed was zeroed right there and he stayed, half in the log, until
    // something else moved him. Landing always sets his feet to a whole row,
    // so on something is exactly that.
    const row = Math.round(b.y);
    if (Math.abs(b.y - row) > 0.02) return false;
    return lv.isSolid(b.x, row) || lv.isOneWay(b.x, row);
  }

  /** Gravity, for whatever state he is in.
   *
   * Landing out of a leap is also here, so that a leap interrupted by a stomp
   * or by swallowing her still ends on the floor rather than in the air.
   */
  fallBoss(dt, now) {
    const b = this.boss, lv = this.level;
    if (this.bossGrounded() && b.vy >= 0 && !b.dropping) {
      b.vy = 0; b.y = Math.round(b.y); b.peakY = b.y;
      // Standing, but still in a leap: the landing below never saw him come
      // down (he was set on the floor by something else, or was a hair over
      // it) and he would stay 'leap' for ever, frozen with his arms out.
      // Standing is landing.
      if (b.state === 'leap') { this.setBossState('land', now); this.sound?.bossLand?.(0.55); }
      return;
    }
    b.vy += T.gravity * dt;
    if (b.vy > T.maxFall) b.vy = T.maxFall;
    const wasY = b.y;
    b.y += b.vy * dt;
    // The top of this jump, which is what the landing is measured from.
    b.peakY = Math.min(b.peakY ?? wasY, b.y);
    const floor = Math.floor(b.y);
    // A one-way only holds him if he came down onto it from above -- the test
    // Maisie's own collision has always had and his never did. Without it a log
    // caught him wherever he touched it, including on the way up through one,
    // so he could climb onto the logs and never get off them again.
    const onOneWay = lv.isOneWay(b.x, floor) && wasY <= floor + 0.001 && !b.dropping;
    if (b.vy > 0 && (lv.isSolid(b.x, floor) || onOneWay)) {
      b.y = floor; b.vy = 0;
      b.dropping = false;
      b.landedAt = now;
      // How hard he comes down is how far he fell, not how far he went:
      // a hop next door is a frog, a bound across the arena is a king.
      const hit = this.quake(now, b.y - (b.peakY ?? b.y));
      b.peakY = b.y;
      // Dust on every real landing, even a hop's, just less of it.
      if (b.state === 'leap' || hit > 0) this.dust = { at: now, x: b.x, y: b.y, k: Math.max(0.3, hit) };
      if (b.state === 'leap') { this.setBossState('land', now); this.sound?.bossLand?.(0.55 + 0.45 * hit); }
    }
  }

  /** A Glowgrub digging its way up.
   *
   * First the ground at the spot shivers and throws clods -- the warning --
   * and then he comes up through it, clipped at the turf line so the part
   * still underground is not drawn over the grass. The clods are seeded off
   * their index and worked out from the time, so nothing is stored per clod.
   */
  drawEmerge(ctx, e, px, py, ts, now) {
    const S = this.sprites;
    const t = clamp((now - e.emergeAt) / EMERGE.ms, 0, 1);
    const ground = py + this.grassSink(Math.floor(e.x), Math.floor(e.y), ts);

    // The mound, swelling, then flattening as he comes out of it.
    const mound = Math.sin(Math.min(1, t / EMERGE.rise) * Math.PI * 0.5) * (1 - Math.max(0, t - 0.7) / 0.3);
    if (mound > 0) {
      ctx.fillStyle = PAL.dirt;
      ctx.beginPath();
      ctx.ellipse(px, ground, ts * 0.7, ts * 0.32 * mound, 0, Math.PI, 0);
      ctx.fill();
    }

    // Clods, in bursts: a few early as it starts to dig, the rest as it breaks
    // the surface. Each flies up and out and falls back under gravity.
    for (let i = 0; i < EMERGE.clods; i++) {
      // A third while it digs, the rest as it breaks the surface and climbs.
      const start = i < 7 ? hash(i + 3) * EMERGE.rise
                          : EMERGE.rise - 0.05 + hash(i + 17) * 0.45;
      const s = (t - start) * EMERGE.ms / 1000;          // seconds in flight
      if (s <= 0 || s > 0.6) continue;
      const dir = hash(i + 41) < 0.5 ? -1 : 1;
      const vx = dir * (0.6 + hash(i + 59) * 1.8);       // tiles a second
      const vy = 3.2 + hash(i + 77) * 3.4;
      const cx = px + vx * s * ts;
      const cy = ground - (vy * s - 11 * s * s) * ts;
      if (cy > ground + ts * 0.05) continue;
      const u = s / 0.6;
      const r = ts * (0.05 + hash(i + 93) * 0.07);
      ctx.globalAlpha = 1 - u * u;
      ctx.fillStyle = i % 3 ? PAL.dirt : PAL.dirtLight;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Him, rising. Before the rise he is all underground and not drawn.
    const up = clamp((t - EMERGE.rise) / (1 - EMERGE.rise), 0, 1);
    if (up <= 0 || !S) return;
    const ease = 1 - (1 - up) * (1 - up);
    const h = ts * 1.0;
    ctx.save();
    ctx.beginPath(); ctx.rect(px - ts * 2, ground - ts * 3, ts * 4, ts * 3); ctx.clip();
    // A wriggle on the way up: digging, not an elevator.
    const wig = Math.sin(now / 45) * ts * 0.04 * (1 - up);
    S.draw(ctx, 'enemy', e.kind, Math.floor(now / 90) % 4, px + wig, ground + (1 - ease) * h,
           ts, S.bugScale, e.dir);
    ctx.restore();
  }

  /** The dust a heavy landing kicks up: puffs rolling out along the ground
   * from under his feet, swelling and thinning as they go. Seeded off their
   * index, so nothing is stored per puff. */
  drawDust(ctx, X, Y, ts, now) {
    const d = this.dust;
    if (!d) return;
    const t = (now - d.at) / DUST.ms;
    if (t >= 1) { this.dust = null; return; }
    const ease = 1 - (1 - t) * (1 - t);
    const gx = X(d.x), gy = Y(d.y) + this.grassSink(Math.floor(d.x), Math.floor(d.y), ts);
    ctx.save();
    for (let i = 0; i < DUST.puffs * 2; i++) {
      const side = i % 2 ? 1 : -1;
      const j = i >> 1;
      const reach = (0.7 + j * 0.28 + hash(i + 5) * 0.3) * (0.6 + d.k * 0.8);
      const x = gx + side * reach * ease * ts;
      const y = gy - (0.08 + hash(i + 23) * 0.3 + j * 0.03) * ease * ts * (0.6 + d.k);
      const r = ts * (0.14 + hash(i + 41) * 0.12) * (0.5 + ease) * (0.7 + d.k * 0.5);
      ctx.globalAlpha = (1 - t) * (0.55 - j * 0.04);
      ctx.fillStyle = i % 3 ? '#e8d6b4' : '#d4bc92';
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  /** The bloom out of a seed pod, drawn rather than blitted.
   *
   * The sheet's flowers are either the flat lily -- too slight to notice,
   * which is why it went -- or low-resolution sketches that turn to mush at
   * this size next to the crisp art round them. So it is drawn: a round pink
   * head of six petals with the art's dark outline and a warm centre, on a
   * stem with two leaves, swaying as it walks. It stays sharp at any size.
   */
  drawBloom(ctx, x, y, ts, now, it) {
    const s = ts * BLOOM.size;
    const walk = it && it.vx ? Math.sin(now / 90) : 0;
    const sway = Math.sin(now / 260) * 0.08 + walk * 0.1;
    const outline = '#6e2c4c';
    ctx.save();
    ctx.translate(x, y);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // Stem and leaves.
    const hx = Math.sin(sway) * s * 0.55, hy = -s * 0.62;
    ctx.strokeStyle = '#2f6b2a'; ctx.lineWidth = s * 0.11;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(s * 0.04, hy * 0.5, hx, hy); ctx.stroke();
    ctx.strokeStyle = '#5bb04a'; ctx.lineWidth = s * 0.06;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(s * 0.04, hy * 0.5, hx, hy); ctx.stroke();
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * s * 0.03, -s * 0.18);
      ctx.rotate(side * 0.9 + sway * 0.5);
      ctx.fillStyle = '#5bb04a'; ctx.strokeStyle = '#2f6b2a'; ctx.lineWidth = s * 0.035;
      ctx.beginPath(); ctx.ellipse(0, -s * 0.13, s * 0.08, s * 0.16, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    // The head.
    ctx.translate(hx, hy);
    ctx.rotate(sway * 0.6);
    const pr = s * 0.2;
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3 + now / 4000;
      const px = Math.cos(a) * pr * 0.95, py = Math.sin(a) * pr * 0.95;
      const g = ctx.createRadialGradient(px * 0.6, py * 0.6, pr * 0.1, px, py, pr);
      g.addColorStop(0, '#ffe3ef');
      g.addColorStop(1, '#f28bb6');
      ctx.fillStyle = g; ctx.strokeStyle = outline; ctx.lineWidth = s * 0.035;
      ctx.beginPath(); ctx.ellipse(px, py, pr * 0.72, pr * 0.58, a, 0, 7); ctx.fill(); ctx.stroke();
    }
    const cg = ctx.createRadialGradient(-pr * 0.15, -pr * 0.18, pr * 0.05, 0, 0, pr * 0.55);
    cg.addColorStop(0, '#fff3b0'); cg.addColorStop(1, '#f5b53a');
    ctx.fillStyle = cg; ctx.strokeStyle = '#8a5a14'; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); ctx.arc(0, 0, pr * 0.5, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(-pr * 0.17, -pr * 0.18, pr * 0.12, 0, 7); ctx.fill();
    ctx.restore();
  }

  /** The star from a star pod: spinning, glowing, and never still. */
  drawStarItem(ctx, x, y, ts, now) {
    const S = this.sprites;
    const cy = y - ts * 0.4;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, cy, 0, x, cy, ts * 0.8);
    g.addColorStop(0, 'rgba(255,240,170,0.55)');
    g.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, cy, ts * 0.8, 0, 7); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(x, cy);
    ctx.rotate(Math.sin(now / 120) * 0.25);
    if (!S || !S.blitStanding(ctx, 'star', 0, ts * 0.4, ts * 0.8)) {
      ctx.fillStyle = PAL.uiGold;
      ctx.beginPath(); ctx.arc(0, 0, ts * 0.3, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  /** Shake the world for a heavy landing, scaled by the fall in tiles.
   * Returns the strength, 0..1, so the thud can match it. */
  quake(now, fall) {
    const k = clamp((fall - QUAKE.minFall) / (QUAKE.fullFall - QUAKE.minFall), 0, 1);
    // A smaller shake never cuts short a bigger one still going.
    if (k > 0 && k >= this.quakeLeft(now)) this.shake = { at: now, k };
    return k;
  }

  /** How much of the current shake is left, 0..1. */
  quakeLeft(now) {
    const q = this.shake;
    if (!q) return 0;
    const t = (now - q.at) / QUAKE.ms;
    return t >= 1 ? 0 : q.k * (1 - t) * (1 - t);
  }

  /** Change what he is doing, and restart whatever animation goes with it. */
  setBossState(state, now) {
    const b = this.boss;
    b.state = state;
    b.animAt = now;
  }

  /** Step through the languages. The choice is remembered, so a child who
   * finds it by accident does not have to find it again. */
  cycleLanguage(dir) {
    const i = LOCALES.indexOf(locale());
    setLocale(LOCALES[(i + dir + LOCALES.length) % LOCALES.length]);
    this.title.lang = locale();
    this.sound?.dew?.();
  }

  /** What the mash prompt should name: whatever this player is actually
   * holding. A phone is told to press A because A is drawn under its thumb; a
   * keyboard has no A, and telling it to press one is how a prompt becomes a
   * thing the player has to decode. */
  mashLabel() {
    if (this.input.pad.on || this.input.padSeen) return 'A';
    if (this.input.keys.size || this.input.a.lastUse) return 'SPACE';
    return 'A';
  }

  /** Where his mouth is, which is where she is while he has her. */
  kingMouth() {
    const b = this.boss;
    return { x: b.x + b.face * 0.30, y: b.y - T.kingH * 0.46 };
  }

  /** He gets her. She is not hurt and she does not lose a life: she is stuck. */
  eatAxi(now) {
    const b = this.boss, a = this.axi;
    if (!b || a.eaten || this.kingScene) return;
    if (b.state === 'stunned' || b.state === 'eating' || b.state === 'spit') return;
    if (now < a.invulnUntil) return;
    b.eats++;
    a.eaten = true;
    this.tel.event('boss_eaten', this.stageId(), { eats: b.eats });
    a.vx = 0; a.vy = 0; a.climbing = false; a.jumping = false;
    a.face = -b.face;
    b.face = Math.sign(b.x - a.x) || b.face;   // he turns to take her
    b.mash = 0;
    b.heldAt = now;
    this.setBossState('eating', now);
    this.sound?.gulp?.();
    // Two of anything ends it. If the second is this one, his son arrives to
    // find her inside his father, and that is the version of the scene where
    // somebody has to be asked to spit her out.
    // No toast: the big prompt and the struggle bar are already on screen, and
    // two pieces of text saying the same thing read as a glitch.
    if (b.eats >= T.kingEats) this.endFight(now);
  }

  /** Out she comes, in an arc, away from him. */
  spitAxi(now) {
    const b = this.boss, a = this.axi;
    const m = this.kingMouth();
    a.eaten = false;
    a.x = m.x + b.face * 0.6; a.y = m.y + 0.5;
    a.vx = b.face * T.kingSpitX;
    a.vy = -T.kingSpitV;
    a.onGround = false; a.jumping = false;
    a.invulnUntil = now + T.invulnMs;
    this.setBossState('spit', now);
    this.sound?.kick?.();
  }

  /** A stomp lands. He is stunned and he gets angrier; two of them end it. */
  hitBoss(now) {
    const b = this.boss, a = this.axi;
    if (!b || b.state === 'stunned' || b.state === 'eating' || this.kingScene) return;
    a.vy = -T.stompBounce; a.jumping = true; a.jumpStart = now;
    b.hits++;
    b.hitAt = now;
    this.tel.event('boss_hit', this.stageId(), { hits: b.hits });
    this.sound?.stomp();
    this.setBossState('stunned', now);
    b.stunUntil = now + T.kingStunMs;
    // The last stomp does not end it on the spot. He sees stars like any
    // other hit, the stars go, there is a beat of him sitting with it -- and
    // then he loses his temper, which is what brings his son running.
    if (b.hits >= T.kingHits) {
      this.kingScene = 'stars';
      return;
    }
    b.rest = Math.max(420, b.rest - 260);   // angrier each time
  }

  /** Two stomps, or twice swallowed. Either way, his son comes running. */
  endFight(now, mad = false) {
    const lv = this.level, b = this.boss, a = this.axi;
    this.tel.event('boss_won', this.stageId(), { hits: b?.hits || 0, eats: b?.eats || 0 });
    this.music?.setTune('world');
    // The knockout sting is for a king who goes down. One who has just
    // shouted that he is mad has not gone anywhere.
    if (!mad) this.sound?.bossDown?.();
    this.music?.setLevel(0);
    // He only says "ouch" if he was actually HIT.
    //
    // Two stomps ends the fight and so does being swallowed twice, and this is
    // the one place both endings pass through -- so the line he says about
    // being stomped was playing over a scene where he has her in his mouth and
    // has not been touched. On that path he says nothing at all: she is inside
    // him, there is nothing for him to complain about, and his son arrives to
    // find him mid-swallow and tells him to spit her out. The shouting is what
    // brings the boy running either way.
    //
    // Stomped twice, he has already said his piece -- he is mad -- and the
    // shouting is what brings the boy.
    if (a.eaten || mad) {
      this.kingScene = 'coming';
    } else {
      this.kingScene = 'ouch';
      this.dialog.show(KING_OUCH, now);
    }
    // The fight is over and stays over: `bossDone` is what stops walking back
    // across arenaAt from starting the whole thing again.
    this.bossDone = true;
    // ...and the camera goes with it. The lock was added long after this
    // comment and quietly undid it: the gate opened onto a view that still
    // could not follow her through it, and a wall she could not walk back
    // past, which is the same shut-in this block exists to prevent.
    //
    // The lock comes off HERE and the arena state stays, so the scene that
    // follows can still ask whether there was a fight. She can walk right to
    // the portal the moment the talking stops.
    this.lock = null;
    this.arena = null;
    // The gate he was keeping shut opens now rather than at the end of the
    // conversation: the fight is over, and nothing after this point should be
    // able to leave the player shut in with him.
    let opened = false;
    for (let x = 0; x < lv.w; x++) {
      for (let y = 0; y < lv.h; y++) {
        if (lv.at(x, y) === 'G') { lv.broken.add(lv.key(x, y)); opened = true; }
      }
    }
    if (opened) this.sound?.gate?.();
    this.friend = { kind: 'frog', x: Math.min(lv.w - 2, b.x + 7), y: b.y,
                    vy: 0, face: -1, state: 'toboss', t: 0, hopAt: 0 };
  }

  /** A friend. Frogs hop, which is the whole of their movement model.
   *
   * 'wait' stands still and turns to face Maisie when she is close, which is
   * what makes the meeting read as a meeting rather than as walking past
   * scenery. 'follow' hops after her. 'home' hops toward the lily pad this
   * stage keeps for them, says its piece, and then sits on it for good.
   */
  updateFriend(dt, now) {
    const f = this.friend;
    if (!f) return;
    const lv = this.level, a = this.axi;
    f.t += dt;

    let target = null;
    if (f.state === 'follow') target = a.x - 1.4 * (a.face || 1);
    else if (f.state === 'home' && !this.friendSettled) target = lv.friendHome.x;

    if (f.state === 'wait' && Math.abs(a.x - f.x) < 6) f.face = a.x < f.x ? -1 : 1;

    const grounded = lv.isSolid(f.x, f.y) || lv.isOneWay(f.x, f.y);
    if (target !== null) {
      const dx = target - f.x;
      if (Math.abs(dx) > 0.5) {
        f.face = Math.sign(dx);
        // Hops, not steps: a launch every third of a second and no steering
        // once he has left the ground.
        if (grounded && f.vy === 0 && now - f.hopAt > 320) {
          f.vy = -9.5; f.hopAt = now;
        }
        if (f.vy !== 0) f.x += f.face * 4.6 * dt;
      }
    }

    if (f.vy !== 0 || !grounded) {
      f.vy += T.gravity * 0.8 * dt;
      f.y += f.vy * dt;
      const floor = Math.floor(f.y);
      if (f.vy > 0 && (lv.isSolid(f.x, floor) || lv.isOneWay(f.x, floor))) {
        f.y = floor; f.vy = 0;
      }
      if (f.y > lv.h + 2) { f.y = a.y; f.x = a.x - 1.2; f.vy = 0; }
    }

    // The reunion. It runs in three beats, because the middle one is a thing
    // that has to happen on screen rather than in a speech bubble: he shouts,
    // his father lets her go, and then they talk.
    if (f.state === 'toboss' && this.boss) {
      const b = this.boss;
      const goal = b.x + 1.6;
      // He shouts first, and only then does anything else move.
      if (this.kingScene === 'ouch') {
        if (!this.dialog.active) this.kingScene = 'coming';
      } else if (Math.abs(f.x - goal) > 0.5 && this.kingScene === 'coming') {
        f.face = Math.sign(goal - f.x);
        if ((lv.isSolid(f.x, f.y) || lv.isOneWay(f.x, f.y)) && f.vy === 0 &&
            now - f.hopAt > 260) { f.vy = -9.5; f.hopAt = now; }
        if (f.vy !== 0) f.x += f.face * 5.2 * dt;
      } else if (!this.pleaShown) {
        // "Spit her out" only makes sense if she is in there. She usually is:
        // the second swallowing is one of the two ways this fight ends.
        this.dialog.show(a.eaten ? KING_SPIT : KING_STOP, now);
        this.pleaShown = true;
        this.kingScene = 'plea';
      } else if (this.kingScene === 'plea' && !this.dialog.active) {
        if (a.eaten) { this.spitAxi(now); this.kingScene = 'spitting'; }
        else this.kingScene = 'talking';
      } else if (this.kingScene === 'spitting') {
        // She has to land before anybody says anything else.
        if (a.onGround) this.kingScene = 'talking';
      } else if (this.kingScene === 'talking' && !this.kingShown) {
        this.dialog.show(KING_TALK, now);
        this.kingShown = true;
      } else if (this.kingShown && !this.dialog.active) {
        f.state = 'follow';
        this.friendMet = true;
        this.kingScene = 'done';
      }
    }

    // arriving home: he says his piece once, then he is staying
    if (f.state === 'home' && !this.friendSettled && lv.friendHome &&
        Math.abs(f.x - lv.friendHome.x) < 0.7 && f.vy === 0) {
      if (!this.friendHomeShown) {
        this.dialog.show(FROG_HOME, now);
        this.friendHomeShown = true;
      } else if (!this.dialog.active) {
        this.friendSettled = true;
        this.carriedFriend = null;        // he lives here now
        f.face = -1;
      }
    }
  }

  updateEnemies(dt, now) {
    const lv = this.level, a = this.axi;
    for (const e of this.enemies) {
      if (e.dead) continue;
      // A flattened enemy stays put for a moment and then is gone, the way a
      // stomped Goomba does: the squash is the feedback, not the removal.
      if (e.squashAt) {
        // Flattened, then fading. Vanishing on the frame of contact read as a
        // glitch rather than as a defeat.
        if (now - e.squashAt > T.squashMs) e.dead = true;
        continue;
      }
      // Still digging out. Nothing touches it and it touches nothing until it
      // is all the way up: a grub half out of the ground is a warning, not a
      // hazard.
      if (e.state === 'emerge') {
        if (now - e.emergeAt >= EMERGE.ms) { e.state = 'walk'; this.sound?.pod?.(); }
        continue;
      }
      e.t += dt;

      if (e.swims) {
        // Same shape as a flier, bounded by water instead of by walls. It keeps
        // to the depths: the recovery pads and the surface stay its own, which
        // is what keeps a fall costing the climb rather than a life.
        e.x += e.dir * T.swimEnemySpeed * dt;
        const ahead = e.x + e.dir * 0.6;
        // It patrols a stretch rather than the whole pond. Left to run, six
        // fish in open water simply drift off in the same direction and end up
        // in a shoal at one end, which is neither a lane nor a pond.
        // Submerged, not "is the map character water": the cell a fish spawned
        // on holds its own marker, so reading the map turned every one of them
        // back at its own doorstep and they hovered there instead of patrolling.
        const wet = lv.isSubmerged(Math.floor(ahead), Math.floor(e.y - 0.5));
        const strayed = Math.abs(e.x - e.home) > T.swimRange;
        if (strayed || !wet) {
          e.dir = strayed ? Math.sign(e.home - e.x) : -e.dir;
        }
        e.y += Math.sin(e.t * 2.1) * 0.5 * dt;
        const dxS = Math.abs(a.x - e.x), dyS = a.y - e.y;
        if (dxS < 0.62 && dyS > -T.enemyH && dyS < 0.7) this.touchEnemy(e, now);
        continue;
      }

      if (e.flies) {
        // A flier holds its lane. It turns at a wall and nothing else: no
        // gravity, no ledges, so the lane it patrols is exactly the row it was
        // drawn on and the player can read it before they jump.
        e.x += e.dir * T.flySpeed * dt;
        const ahead = e.x + e.dir * 0.5;
        if (lv.isSolid(ahead, e.y - 0.5) || ahead < 1 || ahead > lv.w - 1) e.dir *= -1;
        // ...and a stretch of it, like a Nibbler's. In open sky there is no
        // wall to turn at, so every dragonfly used to cross the whole stage:
        // they arrived in the King's arena mid-fight from a hundred tiles
        // away, and appeared out of nowhere as the view locked onto it. A
        // lane is something you can learn; a dragonfly from the far end of
        // the level is not.
        if (Math.abs(e.x - e.home) > T.flyRange) e.dir = Math.sign(e.home - e.x);
        if (lv.arenaAt && e.x > lv.arenaAt - 2 && e.dir > 0) e.dir = -1;
        e.y += Math.sin(e.t * 3.2) * 0.9 * dt;     // a little wing-wobble
        const dxF = Math.abs(a.x - e.x), dyF = a.y - e.y;
        if (dxF < 0.66 && dyF > -T.enemyH && dyF < 0.7) this.touchEnemy(e, now);
        continue;
      }

      if (e.state !== 'shell') {
        const speed = e.state === 'kicked' ? T.shellSpeed : T.walkSpeed;
        e.x += e.dir * speed * dt;
        const ahead = e.x + e.dir * 0.4;
        // A checkpoint post is not a wall. A rolling shell used to rebound off
        // it, which sent the ball back at her from a sign she had every reason
        // to think was scenery -- and spent one of its four bounces doing it.
        // Only terrain turns a ball now.
        //
        // Clay is the other way round, and used to be wrong. A KICKED shell
        // passes through it -- that is the entire mechanism for opening a plug
        // -- but that exemption was written for every state, so a walking
        // Glowgrub strolled into the plug and stood inside the wall that
        // Maisie, correctly, could not pass. A barrier that only stops the
        // player is not a barrier, it is a bug with a sprite in it.
        const solid = lv.isSolid(ahead, e.y - 0.5);
        const clay = lv.isClay(ahead, e.y - 0.5);
        const blocked = solid && !(e.state === 'kicked' && clay);
        if (blocked) {
          e.dir *= -1;
          if (e.state === 'kicked') {
            this.sound?.shell();
            // A ball between two walls has nowhere to go and rebounds for
            // ever, which turns a corridor into a permanent hazard and hands
            // the player a puzzle piece they can no longer reach. It is spent
            // after four, and a spent ball goes the way a squashed one does --
            // so the Glowgrub it was regrows on its usual timer and the plug
            // it was meant for is still openable.
            e.bounces = (e.bounces || 0) + 1;
            if (e.bounces >= T.shellBounces) {
              e.squashAt = now; e.state = 'squashed';
              this.sound?.splat?.(e.kind);
            }
          }
        }
        const floor = lv.isSolid(ahead, e.y) || lv.isOneWay(ahead, e.y);
        // A walker turns at a ledge; a kicked shell keeps going and falls.
        if (!floor) {
          if (e.state === 'kicked') { e.vy += T.gravity * dt; e.y += e.vy * dt; }
          else e.dir *= -1;
        } else e.vy = 0;
        if (e.y > lv.h + 2) e.dead = true;
      }

      // and it opens dried clay, which is the only thing that will. The shell
      // carries on through: a ball that stopped at the first wall could only
      // ever be spent once, and half the point of having one is using it again.
      if (e.state === 'kicked') {
        // Ahead of it, and under it. A plug set into the floor is exactly as
        // much a plug as one across the corridor, and a shell that only ever
        // looked forward rolled straight over the one hiding the Moon Pearl.
        for (const [dx, dy] of [[0.5, -1.2], [0.5, -0.5], [0.2, 0.2]]) {
          const cx = e.x + e.dir * dx, cy = e.y + dy;
          if (lv.isClay(cx, cy) && lv.breakClay(cx, cy, now) > 0) {
            this.sound?.clay?.();
            break;
          }
        }
      }

      // a kicked shell clears everything it meets
      if (e.state === 'kicked') {
        for (const o of this.enemies) {
          if (o === e || o.dead || o.squashAt || o.state === 'emerge') continue;
          if (Math.abs(o.x - e.x) < 0.8 && Math.abs(o.y - e.y) < 1.0) {
            o.squashAt = now; o.state = 'squashed'; this.sound?.splat(o.kind);
          }
        }
      }

      const dx = Math.abs(a.x - e.x), dy = a.y - e.y;
      // Touching means overlapping HIM, and he is under a tile tall. This used
      // to reach a whole Maisie-height above his feet, so standing on a
      // one-tile ledge with a bug walking along underneath counted as walking
      // into it -- and she was standing still, so it was not a stomp either,
      // and it cost her. Her feet have to be down inside his height.
      if (dx < 0.66 && dy > -T.enemyH && dy < 0.7) this.touchEnemy(e, now);
    }
    this.enemies = this.enemies.filter(e => !e.dead);
    this.regrowKeys(now);
  }

  /** Hand the key back when the stage has lost it.
   *
   * A Glowgrub is the only thing that opens clay, and a Glowgrub can be lost.
   * A rolling shell flattens everything it meets, the next Glowgrub along
   * included; a ball that rebounds off a stone post rolls back the way it came
   * and drops into the first water it finds. Either way the plug is left
   * standing with nothing in the stage that can open it, and the run is over
   * with no way to tell and nothing to do about it. That is what happened at
   * the wall at 147 in 1-2.
   *
   * So: a plug that is still shut, with no Glowgrub left anywhere between its
   * key's starting point and the plug itself, grows a new one where the old one
   * began. It can only fire when the stage is already unwinnable, which is why
   * it can be this blunt -- and it waits a moment first, so a ball that is
   * merely in mid-air over a gap is not mistaken for a ball that is gone.
   */
  regrowKeys(now) {
    const lv = this.level;
    for (const run of lv.clayRuns) {
      if (!run.key) continue;
      if (run.cells.every(k => lv.broken.has(k))) { run.lostAt = 0; continue; }
      // Its own key, not any Glowgrub in the stage: one penned behind an
      // earlier plug, or one left far back at a stomp chain, is not a key this
      // player is ever going to walk all the way here.
      const held = this.enemies.some(e => e.kind === 'glowgrub' && !e.squashAt &&
        e.x > run.key.x - T.keyReach && e.x < run.x0 + 1);
      if (held) { run.lostAt = 0; continue; }
      if (!run.lostAt) { run.lostAt = now; continue; }
      if (now - run.lostAt < T.keyRegrowMs) continue;
      // Where it comes back. Not simply where it started: a player who has lost
      // the ball is standing at the wall wondering what to do, which is exactly
      // where its Glowgrub began, and one appearing in her lap reads as a cheap
      // hit. So walk outwards from home for the first spot with ground under
      // it, room above it, still on this side of the plug, and not on top of
      // her. Refusing to place it at all was the first version of this, and it
      // meant the regrow never fired in the one case it was written for.
      const at = this.keySpot(run);
      if (at === null) continue;
      run.lostAt = 0;
      // It digs its way out: a shiver of dirt, then the Glowgrub coming up
      // through it. Appearing whole out of thin air read as a glitch, and it
      // gave no warning to somebody standing a step away.
      this.enemies.push({ ...run.key, x: at, dir: -1, t: 0, state: 'emerge', emergeAt: now,
                          dead: false, squashAt: 0, vy: 0 });
      this.sound?.rustle?.();
      // The sound is the whole notice. A line of text every time one comes
      // back is a lot of text: it regrows on a timer, so a player who is
      // working at a plug triggers it again and again, and it says nothing
      // they cannot see by looking at the Glowgrub that just appeared.
      this.sound?.pod?.();
    }
  }

  /** A place to put a regrown Glowgrub, or null if there is nowhere sensible. */
  keySpot(run) {
    const lv = this.level, y = run.key.y, home = run.key.x;
    for (let d = 0; d <= 7; d += 0.5) {
      for (const x of d === 0 ? [home] : [home - d, home + d]) {
        if (x < 1 || x > run.x0 - 0.5) continue;
        if (Math.abs(this.axi.x - x) < 2.2) continue;
        if (!lv.isSolid(x, y) && !lv.isOneWay(x, y)) continue;   // ground under
        if (lv.isSolid(x, y - 0.5) || lv.isSolid(x, y - 1.5)) continue;  // room
        return x;
      }
    }
    return null;
  }

  touchEnemy(e, now) {
    const a = this.axi;
    // Nothing reaches her inside the King, and nothing she is carried into
    // counts as her walking into it.
    if (a.eaten) return;
    // Star power: whatever she touches is beaten, from any side. A Glowgrub
    // too -- one that was holding a plug shut grows back like any lost key.
    if (now < a.starUntil) {
      if (e.squashAt) return;
      e.squashAt = now; e.state = 'squashed';
      a.dew += 1;
      this.sound?.splat(e.kind);
      this.sound?.chain(1);
      return;
    }
    // Above him, and on the way down. The second half is what makes a stomp a
    // stomp on land: you have to commit to the fall.
    //
    // A Nibbler is in water, where there is no falling. Buoyancy holds her up
    // and a swim stroke goes wherever it is pointed, so she almost never
    // arrives with downward speed -- which meant the one enemy you meet by
    // swimming at him could hardly be beaten at all, and nearly every meeting
    // cost her. For a swimmer the question is which of them is on top, not
    // which way she happens to be moving: over him and he is beaten, under
    // him and she is.
    const over = a.y - 0.35 < e.y - 0.4;
    // ...or she stomped something a moment ago and is still on the way up from
    // it. Landing on two enemies at once used to cost her a life on the second
    // one: the first stomp sets vy NEGATIVE for the bounce, the loop reaches
    // the next enemy in the same frame, `a.vy > 0` is false by then and a
    // stomp she was plainly in the middle of got scored as walking into it.
    // The chain is the game's own idea; it should not punish the player for
    // pulling one off.
    const justStomped = now - (this.lastStompAt || -1e9) < 140;
    const stomping = over && (e.swims || a.vy > 0 || justStomped);
    if (stomping) {
      // Held at the moment of contact, not afterwards: the existing jump-cut
      // then shortens it if the player lets go on the way up, exactly as it
      // does for an ordinary jump.
      a.vy = -(this.input.a.down ? T.stompBounceHeld : T.stompBounce);
      a.jumping = true; a.jumpStart = now;
      this.lastStompAt = now;
      if (e.state === 'kicked') { e.state = 'shell'; this.sound?.stomp(); return; }
      if (e.kind === 'glowgrub' && e.state === 'walk') {
        // Glowgrub curls into a ball instead of dying: now it is a thing to kick.
        e.state = 'shell'; e.restAt = now; this.sound?.stomp(); return;
      }
      if (e.state === 'shell') {
        // Landing on a resting ball fires it off the way walking into it does,
        // so a stomp is enough to start the chain without lining up a nudge.
        e.state = 'kicked';
        e.bounces = 0;
        e.dir = a.face || 1;
        e.x += e.dir * 0.25;
        this.sound?.kick();
        return;
      }
      // Each stomp before touching the ground is worth more than the last.
      this.chain = (this.chain || 0) + 1;
      a.dew += this.chain;
      e.squashAt = now; e.state = 'squashed';
      this.sound?.splat(e.kind);
      this.sound?.chain(this.chain);
      if (this.chain > 1) { this.chainAt = now; this.chainShown = this.chain; }
      return;
    }
    if (e.state === 'shell') {
      // Walking into a resting shell kicks it away from Maisie.
      e.state = 'kicked';
      e.dir = a.x < e.x ? 1 : -1;
      e.x += e.dir * 0.25;
      this.sound?.kick();
      return;
    }
    this.hurt(now, e.state === 'kicked' ? 'shell' : e.kind);
  }

  // --------------------------------------------------------------- drawing --
  draw(now) {
    const ctx = this.ctx, a = this.axi, lv = this.level, ts = this.tile, S = this.sprites;
    ctx.clearRect(0, 0, this.vw, this.vh);
    if (this.phase === 'title') {
      this.title.draw(ctx, this.vw, this.vh, this.safe, now);
      return;
    }
    if (this.portrait) { this.input.pauseRect = null; this.drawRotate(ctx, now); return; }

    const camX = this.camX;
    ctx.save();
    ctx.beginPath(); ctx.rect(this.viewX, 0, this.viewW, this.vh); ctx.clip();
    ctx.translate(this.viewX, 0);

    const g = ctx.createLinearGradient(0, 0, 0, this.vh);
    g.addColorStop(0, PAL.skyTop); g.addColorStop(1, PAL.skyLow);
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.viewW, this.vh);

    // The King landing. The world jolts, the sky behind it does not -- so
    // nothing opens up at the edges -- and the HUD and the buttons are drawn
    // after this is undone, so they stay put where her thumbs are. Mostly
    // up and down, which is the ground taking the weight; a little sideways
    // so it reads as a shake and not as the camera bobbing.
    const quake = this.quakeLeft(now);
    if (quake > 0) {
      const t = (now - this.shake.at) / 1000;
      const amp = quake * QUAKE.tiles * ts;
      ctx.translate(Math.sin(t * 71) * amp * 0.35, Math.sin(t * 97 + 1.3) * amp);
    }

    const X = x => (x - camX) * ts, Y = y => (y - this.camY) * ts;

    if (S) this.drawParallax(ctx, camX, ts, now);

    const x0 = Math.max(0, Math.floor(camX) - 1);
    const x1 = Math.min(lv.w - 1, Math.ceil(camX + this.viewW / ts) + 1);

    this.drawTerrain(ctx, x0, x1, X, Y, ts, now);
    // Logs in the air are scenery like the ground is, and go down with it:
    // everything that stands on one or flies past one is in front of it. They
    // used to wait with the lily pads for the pond to be painted, which put
    // every log in the treetops over Maisie's feet, over the King standing on
    // it, and over the dragonflies flying past it.
    const afloat = this._afloat || [];
    for (const [run, py] of afloat) if (!this.runWet(run)) this.drawAfloat(ctx, run, py, X, ts);
    this.drawCollectibles(ctx, x0, x1, X, Y, ts, now);

    for (const it of this.items) {
      if (it.kind === 'star') { this.drawStarItem(ctx, X(it.x), Y(it.y), ts, now); continue; }
      if (it.kind === 'bloom') { this.drawBloom(ctx, X(it.x), Y(it.y), ts, now, it); continue; }
      const bob = it.kind === 'bloom' ? 0 : Math.sin(now / 220) * ts * 0.06;
      const art = it.kind === 'life' ? 'star' : 'lotus';
      const size = it.kind === 'life' ? 0.9 : BLOOM.size;
      if (!S || !S.blitStanding(ctx, art, X(it.x), Y(it.y) + bob, ts * size)) {
        ctx.fillStyle = it.kind === 'life' ? PAL.uiGold : PAL.bloom;
        ctx.beginPath(); ctx.arc(X(it.x), Y(it.y) - ts * 0.3, ts * 0.22, 0, 7); ctx.fill();
      }
    }

    for (const e of this.enemies) if (!e.flies) this.drawEnemy(ctx, e, X(e.x), Y(e.y) + this.onPad(e.x, e.y, ts), ts, now);
    this.drawBoss(ctx, X, Y, ts, now);
    this.drawDust(ctx, X, Y, ts, now);
    this.drawFriend(ctx, X, Y, ts, now);
    this.drawAxi(ctx, X(a.x), Y(a.y) + this.onPad(a.x, a.y, ts), ts, now);
    this.drawFlagDrops(ctx, X, Y, ts, now);
    // Under the film, like everything else that is in the water.
    this.drawBubbles(ctx, X, Y, ts);
    // Last, so that anything in the pond is under it rather than on it.
    this.drawWaterFilm(ctx, x0, x1, X, Y, ts, now);
    // ...and the things floating on it.
    for (const [run, py] of afloat) if (this.runWet(run)) this.drawAfloat(ctx, run, py, X, ts);
    // Last of all, anything in the air. A dragonfly is nearer the camera than
    // the canopy it patrols, and one that went behind a log or behind the
    // King looked like it had flown into a wall.
    for (const e of this.enemies) if (e.flies) this.drawEnemy(ctx, e, X(e.x), Y(e.y), ts, now);
    ctx.restore();

    this.drawControls(ctx, now);
    this.drawHud(ctx, now);
    this.dialog.draw(ctx, this.vw, this.vh, this.safe, this.sprites, now);
    if (this.cardUntil && now < this.cardUntil) this.drawCard(ctx, now);
    if (this.paused) {
      this.title.drawSettings(ctx, this.vw, this.vh, this.safe, now);
      if (this.title.placing) this.title.drawPlacing(ctx, this.vw, this.vh, this.safe);
    }
  }

  drawParallax(ctx, camX, ts, now = 0) {
    const S = this.sprites;
    // Three depths. The band is the far one and barely moves; the clouds sit
    // between it and the world; the plants and trees are foreground and live in
    // the level itself, not here.
    const maxCamY = Math.max(0, this.level.h - ROWS);
    const dropCloud = (maxCamY - this.camY) * ts * 0.34;

    // The band's feet are the world's horizon, sunk far enough that the terrain
    // covers where its plants meet their own ground. Vertical parallax is
    // damped rather than absent, so looking up still opens the sky, but the
    // band can never rise off the ground the way a screen-space offset let it.
    const hill = S.tile('hill');
    if (hill) {
      // The band's WIDTH is what decides how big a hill READS, so that is the
      // number tied to the world -- 13.4 tiles per repeat, whatever aspect the
      // art came back at. Fixing the HEIGHT instead made hill size a function
      // of the drawing: a band redrawn at 6.8:1 where the old one was 4:1
      // stretched every crest half again as wide at the same height, and the
      // whole skyline went flat and distant. 13.4 is what `ts * 3.4` produced
      // from the original art, so the horizon keeps the scale it always had.
      const w = ts * 13.4, h = w * (hill[3] / hill[2]);
      const off = -(camX * ts * 0.35) % w;
      const base = (this.level.horizon - this.camY * 0.62) * ts + ts * 0.22;
      for (let i = -1; i * w + off < this.viewW + w; i++) {
        ctx.drawImage(S.img, hill[0], hill[1], hill[2], hill[3],
                      off + i * w, base - h, w, h);
      }
    }

    for (const [name, alpha, mul] of [['cloud', 0.95, 1], ['cloud_face', 0.95, 1.7]]) {
      const c = S.tile(name);
      if (!c) continue;
      const h = ts * 1.05, w = h * (c[2] / c[3]);
      const span = w * 3.4 * mul;
      // How far this row has slid: the camera, plus its own steady drift.
      const slid = camX * ts * 0.15 * mul + (now / 1000) * ts * CLOUD_DRIFT * mul;
      const off = -slid % span;
      // Which repeat of the row the leftmost one is, counted in world terms
      // rather than in screen ones -- a cloud has to keep its own wander as
      // the row scrolls past it, or it would change character every time the
      // strip wrapped.
      const first = Math.floor(slid / span);
      const wanderPx = ts * CLOUD_WANDER * mul;
      ctx.globalAlpha = alpha;
      // Two extra either side: a cloud near the edge can wander into view,
      // and one that is not drawn because its cell is just off screen pops in.
      for (let i = -2; i * span + off < this.viewW + w + wanderPx; i++) {
        const id = first + i + (mul > 1 ? 977 : 0);       // its own identity
        const phase = hash(id * 7.3);
        const rate = 0.05 + hash(id * 13.7 + 5) * 0.06;   // its own slow rate
        const wander = Math.sin((now / 1000) * rate * 6.2832 + phase * 6.2832) * wanderPx;
        ctx.drawImage(S.img, c[0], c[1], c[2], c[3],
                      off + i * span + wander, ts * (0.5 + 0.7 * mul) + dropCloud, w, h);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawTerrain(ctx, x0, x1, X, Y, ts, now) {
    const lv = this.level, S = this.sprites;
    const drawn = new Set();
    // Pads and logs float ON the pond, so they are held back until after BOTH
    // coats of water -- the body under them and the film that goes over
    // whatever is swimming in it. Painted between the two, a pad came out
    // tinted like something underneath it.
    const afloat = this._afloat = [];
    // A pod, a plug of clay and the arena gate are things you HIT. They are
    // held back and painted after the scenery, because the scenery is drawn
    // much larger than the cell it stands in -- a tree is 3.6 tiles wide and
    // nearly five tall -- and in one row-major pass a tree three cells later
    // paints straight over a block three cells earlier. In 1-1 that is
    // exactly what happened: the pod at column 65 sits inside the canopy of
    // the tree at 66, so the only sign of it was Maisie's head stopping in
    // mid-air against nothing. Scenery may hide scenery; it may not hide
    // something the player is meant to aim at.
    const blocks = [];
    for (let y = 0; y < lv.h; y++) {
      for (let x = x0; x <= x1; x++) {
        const c = lv.at(x, y), px = X(x), py = Y(y), k = lv.key(x, y);
        if (c === '#') {
          // The grass belongs on the surface tile only; below it is dirt.
          const top = lv.at(x, y - 1) !== '#';
          const name = top ? grassTileAt(x, y) : 'dirt';
          if (!S || !S.blit(ctx, name, px, py, ts + 1, ts + 1)) {
            ctx.fillStyle = top ? PAL.fallbackGrass : PAL.fallbackDirt;
            ctx.fillRect(px, py, ts + 1, ts + 1);
          }
        } else if (c === 'G') {
          if (!lv.broken.has(k)) blocks.push(() => {
            if (!S || !S.blit(ctx, 'ruins', px, py, ts + 1,
                              ts + 1 + this.turfBelow(x, y, ts))) {
              ctx.fillStyle = PAL.stone;
              ctx.fillRect(px + 1, py + 1, ts - 2, ts - 2);
            }
          });
        } else if (c === 'x') {
          // Dried clay, drawn as ruined stone. A cell that has just gone spends
          // a moment shrinking and fading where it stood, so a smashed plug
          // reads as smashed rather than as a wall that was never there.
          const wentAt = lv.brokenAt.get(k);
          const age = wentAt === undefined ? -1 : now - wentAt;
          if (!lv.broken.has(k) || (age >= 0 && age < CLAY_BREAK_MS)) blocks.push(() => {
            let dx = 0, dy = 0, sc = 1;
            if (age >= 0) {
              const t = clamp(age / CLAY_BREAK_MS, 0, 1);
              ctx.save();
              ctx.globalAlpha = 1 - t;
              sc = 1 - t * 0.55;
              dy = t * ts * 0.5;                    // and it drops as it goes
              dx = (1 - sc) * ts * 0.5;
            }
            if (!S || !S.blit(ctx, 'ruins', px + dx, py + dy, ts * sc + 1,
                              ts * sc + 1 + this.turfBelow(x, y, ts))) {
              ctx.fillStyle = PAL.stone;
              ctx.fillRect(px + dx + 1, py + dy + 1, ts * sc - 2, ts * sc - 2);
            }
            if (age >= 0) ctx.restore();
          });
        } else if (c === '=') {
          // Held back until the water has been painted, because a pad floats
          // on a pond and a pond is painted last.
          const run = lv.runAt(x, y);
          if (run && !drawn.has(run)) { drawn.add(run); afloat.push([run, py]); }
        } else if (c === '|') {
          const foot = this.turfBelow(x, y, ts);
          if (!S || !S.blit(ctx, 'vine', px + ts * 0.18, py, ts * 0.64, ts + 1 + foot)) {
            ctx.strokeStyle = PAL.vine; ctx.lineWidth = ts * 0.16;
            ctx.beginPath(); ctx.moveTo(px + ts / 2, py); ctx.lineTo(px + ts / 2, py + ts); ctx.stroke();
          }
        } else if (c === 'o' || c === 'O' || c === 'q') {
          blocks.push(() => {
            const open = lv.opened.has(k);
            if (!S || !S.blit(ctx, open ? 'pod_open' : 'pod', px, py, ts, ts)) {
              ctx.fillStyle = open ? PAL.dirtLight : PAL.grass;
              ctx.fillRect(px + 2, py + 2, ts - 4, ts - 4);
            }
            // A star pod glints. Same pod, so it reads as something to bump,
            // with a twinkle on it that says this one is different.
            if (c === 'O' && !open) {
              const tw = 0.5 + 0.5 * Math.sin(now / 180);
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              ctx.globalAlpha = 0.35 + 0.45 * tw;
              ctx.fillStyle = 'rgba(255,240,170,1)';
              const sx = px + ts * 0.5, sy = py + ts * 0.42, r = ts * (0.16 + 0.06 * tw);
              ctx.beginPath();
              for (let j = 0; j < 8; j++) {
                const q = j * Math.PI / 4 + now / 900, d = j % 2 ? r * 0.3 : r;
                const qx = sx + Math.cos(q) * d, qy = sy + Math.sin(q) * d;
                if (j === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy);
              }
              ctx.closePath(); ctx.fill();
              ctx.restore();
            }
          });
        } else if (c === 'u' || c === 'U' || c === 'R') {
          this.drawStandable(ctx, c, x, y, X, Y, ts);
        } else if (c === 'c' || c === 'f' || c === 'r' || c === 't' || c === 'k') {
          const name = c === 'c' ? 'cattail' : c === 'f' ? 'flower'
                     : c === 'r' ? 'rock' : c === 't' ? 'tree' : 'bank';
          const size = c === 't' ? 3.6 : c === 'k' ? BANK_W : c === 'c' ? 1.5 : 0.8;
          // a bank straddles its own cell and the next, so its perch has two
          // cells to stand on rather than one and a half
          const cx = px + (c === 'k' ? ts * BANK_CELLS / 2 : ts / 2);
          // the knocked tree rocks for a moment, so the secret announces itself
          let sway = 0;
          if (c === 't' && lv.secretTree && lv.secretTree.x === x && lv.secretTree.y === y) {
            const age = now - this.shookAt;
            if (this.shookAt && age < 420) {
              sway = Math.sin(age / 26) * ts * 0.09 * (1 - age / 420);
            }
          }
          if (S) {
            const row = lv.groundUnder(x, size, y + 1);
            const baseY = Y(row) + this.grassSink(x, row, ts);
            // Reeds and flowers stand in the wind, so they lean in it. The
            // same sway the sprites get from the packer, except that a tile
            // has no animation to hang an effect on -- so it is applied here,
            // pivoting on the base, which is where a plant is held.
            const lean = SWAY[name];
            if (lean) {
              // Its own phase AND its own rate, both off where it stands. One
              // phase and a bank of reeds is a chorus line; one rate and it is
              // a metronome. Apart, they drift out of step and back into it,
              // which is what a few plants in the same breeze actually do.
              const seed = hash(x * 7 + y);
              const hz = lean[1] * (0.75 + hash(x * 13 + y * 5) * 0.55);
              ctx.save();
              ctx.translate(cx + sway, baseY);
              ctx.rotate(lean[0] * Math.sin(now / 1000 * hz * 6.2832
                                            + seed * 6.2832));
              S.blitStanding(ctx, name, 0, 0, ts * size);
              ctx.restore();
            } else {
              S.blitStanding(ctx, name, cx + sway, baseY, ts * size);
            }
          }
        } else if (c === 'E') {
          if (S) {
            // Her home. Drawn three tiles wide, not 2.2: at 2.2 the mound came
            // out shorter than Maisie is tall, so the one building in the level
            // she is supposed to live in read as a bump she could trip over.
            const row = lv.groundUnder(x + 0.5, 3, y + 1);
            S.blitStanding(ctx, 'burrow', px + ts * 1.5,
                           Y(row) + this.grassSink(x, row, ts), ts * 3);
          }
        } else if (c === 'C') {
          if (S) {
            const row = lv.groundUnder(x, 1.1, y + 1);
            const base = Y(row) + this.grassSink(x, row, ts);
            // The sign IS the state. Axolotl face until you take it, a spin
            // when you do, the green tick from then on -- one drawing that
            // says which, instead of a badge bolted on beside it.
            const drew = S.signScale && S.draw(ctx, 'checkpoint', 'spin',
              this.signFrame(x + 0.5, now),
              px + ts / 2, base, ts, S.signScale, 1, true);
            if (!drew) S.blitStanding(ctx, 'marker', px + ts / 2, base, ts * 1.1);
          }
        } else if (c === 'S') {
          // No bob. A goal that hovers reads as floating scenery.
          if (S) {
            const row = lv.groundUnder(x + 0.5, 3, y + 1);
            const baseY = Y(row) + this.grassSink(x, row, ts) + 1;
            S.blitStanding(ctx, 'shrine', px + ts, baseY, ts * 3);
            // ...and the portal turning in its face. The shrine is a stone
            // frame; the thing inside it has to move, and a tile cannot.
            const f = S.tile('shrine');
            if (f) {
              const w = ts * 3, h = w * (f[3] / f[2]);
              this.drawPortal(ctx, px + ts + w * (PORTAL_AT[0] - 0.5),
                              baseY - h + h * PORTAL_AT[1],
                              w * PORTAL_R[0], h * PORTAL_R[1], now);
            }
          }
        } else if (c === 'p') {
          // The goal pole and its pennant, both DRAWN.
          //
          // They were generated art, and both of them were the wrong shape for
          // the job. The pole came back as a short decorative stake with leaves
          // wound round it, 107px wide of which only 31px was actually pole --
          // so stretching it to six tiles made a needle with two smeared leaf
          // blobs on it. And the pennant came back white twice, having been
          // asked for pink in plain words both times, the second time pointing
          // downwards as well.
          //
          // A pole is a shaft with a ball on top and a flag is a triangle.
          // Neither is a drawing anyone needs to roll dice for, and drawing
          // them gets what the art could not: an exact colour, an exact width,
          // a finial that stays round however tall the pole is, and cloth that
          // can move.
          const st = lv.stalk;
          if (st && y === st.top) {
            const foot = this.turfBelow(st.x, st.bottom, ts);
            const topY = Y(st.top) - ts * POLE_OVERSHOOT;
            const baseY = Y(st.bottom + 1) + foot;
            this.drawPole(ctx, X(st.x + 0.5), topY, baseY, ts);
            this.drawPennant(ctx, X(st.x + 0.5), Y((this.flagY ?? st.top) - 0.5),
                             ts, now);
          } else if (!st) {
            ctx.fillStyle = PAL.vine; ctx.fillRect(px + ts * 0.4, py, ts * 0.2, ts);
          }
        }
      }
    }
    // ...and now the things you can hit, over whatever scenery stands in
    // front of them.
    for (const draw of blocks) draw();

    // Water last, so it sits over the bank it laps against. Two tiles, not
    // one: `water_surface` carries the crest and is laid along the waterline,
    // and `water_body` is the material below it, tiled to the pond floor.
    //
    // It is tiled on the WORLD grid, not from each column's own surface. A
    // pond is one body of water and its columns are neighbours; anchoring
    // every column to its own waterline puts them out of step with each other
    // by whatever their depths differ by, and draws a line down every column
    // boundary. `water_body` wraps in both directions precisely so that the
    // grid can be shared.
    //
    // The old art was ONE tall tile stretched from surface to floor, so a deep
    // pond and a shallow one were the same picture pulled to different heights
    // and neighbouring columns never lined up at all.
    this.eachWaterColumn(ctx, x0, x1, X, Y, ts, now, (px, pxEnd, line, floor) => {
      this.paintWater(ctx, px, pxEnd, line, floor, ts, now);
    });

  }

  /** Walk the water columns on screen, handing each its rectangle.
   *
   * The pond is painted twice -- once as terrain, once over everything that is
   * in it -- and the two passes have to agree about where the water is to the
   * pixel. Two copies of this arithmetic would not stay agreed: the lift that
   * raises a pond to meet a lily pad, the swell, and the rounding that closes
   * the seams are three chances to drift apart, and a disagreement shows up as
   * a bright line along the waterline.
   */
  eachWaterColumn(ctx, x0, x1, X, Y, ts, now, paint) {
    const lv = this.level;
    const bob = Math.sin(now / 900) * ts * 0.02;    // one pond, one swell
    // Neighbours that agree about where the water is are one band, not two. A
    // pond is usually flat, so the twenty columns on screen collapse to a
    // single rectangle -- and the cost of a pond was never the water, it was
    // doing everything to it twenty times over. A shelf, or a column a lily
    // pad has lifted, still breaks the run and gets a band of its own.
    const runs = [];
    let run = null;
    for (let x = x0; x <= x1; x++) {
      const top = lv.waterTop[x];
      if (!isFinite(top)) { run = null; continue; }
      const bottom = isFinite(lv.waterBottom[x]) ? lv.waterBottom[x] : lv.h;
      const lift = lv.waterLift[x] ? this.padDepth() * ts : 0;
      if (run && run.top === top && run.bottom === bottom && run.lift === lift) run.x1 = x;
      else runs.push(run = { x0: x, x1: x, top, bottom, lift });
    }
    for (const r of runs) {
      const { top, bottom, lift } = r;
      const line = Y(top) + bob - lift;             // where the water starts
      const floor = Y(bottom);
      if (floor <= line) continue;
      // Whole pixels, and each tile ENDING where the next begins. Everything
      // else here is drawn a pixel oversize so a rounding error cannot leave a
      // hairline, but that pixel is an overlap: the tile drawn next covers it,
      // and the sliver of art under it is never shown. On a field that has to
      // be continuous, those dropped slivers are the seam -- measured on a
      // frame, a tile boundary stepped twice as far as the water does anywhere
      // else. Sharing the boundary pixel exactly costs nothing and drops it.
      const px = Math.round(X(r.x0)), pxEnd = Math.round(X(r.x1) + ts);
      ctx.save();
      ctx.beginPath(); ctx.rect(px, line, pxEnd - px, floor - line); ctx.clip();
      paint(px, pxEnd, line, floor, top, bottom);
      ctx.restore();
    }
  }

  /** A breath, let go. Bubbles from her mouth and the sound of them.
   *
   * Seeded at the mouth rather than at her centre, because a bubble that
   * comes out of an axolotl's middle is a leak.
   */
  blowBubbles(now) {
    const a = this.axi;
    const n = BUBBLE.each[0] + Math.floor(Math.random() * (BUBBLE.each[1] - BUBBLE.each[0] + 1));
    const mx = a.x + (a.face || 1) * 0.34;
    // Under the surface, wherever her mouth actually is. Going IN is the one
    // breath you most want to see, and it is also the one moment her mouth is
    // level with the waterline -- so the burst would spawn where a bubble has
    // nowhere to rise to and pop in the same frame it was made.
    const top = this.level.waterTop[Math.floor(mx)];
    const my = Math.max(a.y - a.bodyH * 0.72, isFinite(top) ? top + 0.5 : -Infinity);
    for (let i = 0; i < n; i++) {
      this.bubbles.push({
        x: mx + (Math.random() - 0.5) * 0.16,
        y: my + (Math.random() - 0.5) * 0.10,
        r: 0.04 + Math.random() * 0.06,      // in tiles
        phase: Math.random() * 6.2832,
        rate: 1.4 + Math.random() * 1.6,     // its own wobble
        born: now,
        // A big bubble rises faster than a small one, which is the one bit of
        // physics anybody watching a bubble actually knows.
        up: BUBBLE.rise * (0.7 + Math.random() * 0.8),
      });
    }
    this.sound?.bubbles?.();
    a.nextBubbleAt = now + BUBBLE.minMs + Math.random() * (BUBBLE.maxMs - BUBBLE.minMs);
  }

  /** Bubbles rise, wander, and pop at the surface. */
  updateBubbles(dt, now) {
    const lv = this.level;
    if (!this.bubbles.length) return;
    this.bubbles = this.bubbles.filter((b) => {
      b.y -= b.up * (0.6 + b.r * 6) * dt;
      b.x += Math.sin((now - b.born) / 1000 * b.rate + b.phase) * 0.35 * dt;
      if (now - b.born > BUBBLE.life) return false;
      // Gone at the surface, which is where a bubble goes.
      const top = lv.waterTop[Math.floor(b.x)];
      return isFinite(top) && b.y > top + 0.05;
    });
  }

  /** Drawn, not blitted: a bubble is a ring with a highlight and no atlas
   *  entry is going to beat two arcs. */
  drawBubbles(ctx, X, Y, ts) {
    if (!this.bubbles.length) return;
    ctx.save();
    for (const b of this.bubbles) {
      const r = b.r * ts, cx = X(b.x), cy = Y(b.y);
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = 'rgba(236,250,255,0.55)';
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = Math.max(1, r * 0.28);
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx - r * 0.33, cy - r * 0.35, r * 0.24, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  /** The pond: a gradient, and a surface drawn rather than tiled.
   *
   * It used to be two tiles from the atlas laid down as repeating patterns.
   * That was expensive in a way only a phone could tell you about: every
   * square pixel of pond was a sample of a 602px texture through a transform,
   * and on a software rasteriser the pond alone measured 16.6ms of a 20.7ms
   * frame -- the difference between thirty frames a second and eight.
   *
   * It was also invisible. The pattern matrix scaled the texture by the TILE
   * SIZE rather than by the tile size over the source width, so one source
   * pixel covered about a hundred and eleven of them: the pond was two or
   * three pixels of the art smeared across it, which is a flat colour with a
   * texture sample's price tag.
   *
   * So it is a flat colour on purpose now. A vertical gradient, light under
   * the surface and deep below, translucent so what is in it still shows
   * through -- and the surface is three rolling lines instead of a tile.
   */
  paintWater(ctx, px, pxEnd, line, floor, ts, now, film = false) {
    const h = floor - line, w = pxEnd - px;
    if (h <= 0 || w <= 0) return;
    if (film) {
      // A tint, not a second pond. What is underneath is already a gradient,
      // and a gradient laid over a gradient says nothing a flat wash does not
      // -- for twice the work, over the whole pond, every frame.
      ctx.fillStyle = PAL.water;
      ctx.fillRect(px, line, w, h);
    } else {
      // Light only reaches the first couple of tiles, so that is the only part
      // that needs a gradient; below it the pond is one deep colour. Filling
      // the whole depth with a gradient cost about as much again as the rest
      // of the frame, to shade water nobody can see into.
      const lit = Math.min(h, ts * WATER_LIT);
      // The deep starts a pixel early and the lit band is drawn over it. Two
      // rectangles meeting exactly on a fractional boundary leave a hairline
      // of whatever is behind them, and on a pond that hairline runs the
      // whole width of the screen.
      ctx.fillStyle = PAL.waterDeep;
      ctx.fillRect(px, line + lit - 1, w, h - lit + 1);
      const g = ctx.createLinearGradient(0, line, 0, line + lit);
      g.addColorStop(0, PAL.waterTop);
      g.addColorStop(1, PAL.waterDeep);
      ctx.fillStyle = g;
      ctx.fillRect(px, line, w, lit);
    }
    this.drawCrest(ctx, px, pxEnd, line, ts, now);
  }

  /** The surface: rolling lines at their own rates.
   *
   * Drawn rather than tiled, because a crest IS a moving line and a tile of
   * one is a picture of a moving line that has to be slid past a window to
   * pretend it is moving. Three at different wavelengths and speeds never
   * quite line up again, which is the whole trick -- the same one the clouds
   * use, and the same one the reeds use.
   */
  drawCrest(ctx, px, pxEnd, line, ts, now) {
    const t = now / 1000, w = pxEnd - px;
    const step = Math.max(5, ts * 0.22);
    ctx.save();
    ctx.lineCap = 'round';
    for (let k = 0; k < CREST.length; k++) {
      const [amp, wave, speed, alpha, thick, colour] = CREST[k];
      const a = amp * ts, wl = wave * ts;
      ctx.beginPath();
      for (let x = 0; x <= w; x += step) {
        const wx = px + Math.min(x, w);
        const y = line + Math.sin(wx / wl + t * speed + k * 1.7) * a;
        if (x === 0) ctx.moveTo(wx, y); else ctx.lineTo(wx, y);
      }
      ctx.strokeStyle = colour === 0 ? PAL.waterCrest : PAL.waterGlint;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = Math.max(1, ts * thick);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** The rows of one water column that are actually on screen. */
  eachWaterRow(Y, ts, from, to, paint) {
    const yFrom = Math.floor(this.camY) - 1, yTo = Math.ceil(this.camY) + ROWS + 1;
    for (let y = Math.max(from, yFrom); y < Math.min(to, yTo); y++) {
      paint(Math.round(Y(y)), Math.round(Y(y + 1)), y);
    }
  }

  /** The water again, over everything that is in it.
   *
   * A pond is terrain, so it is painted before the characters -- which drew
   * Maisie ON the water rather than in it: a fully opaque axolotl laid over the
   * pond with nothing of it between her and the player. She was in front of
   * the thing she was supposed to be under.
   *
   * So it is painted a second time, over whatever has since been drawn into
   * it, thin enough to see straight through. Clipped to the water exactly as
   * the first pass was, so nothing above the line is touched: a pad floats on
   * top of it, and Maisie at the surface is covered to the waterline and no
   * further.
   *
   * Each band of depth is slid sideways on its own phase, which is the
   * shimmer. It costs nothing -- the tile already wraps horizontally, so
   * sliding it is the same two draws the crest uses -- and it is the part that
   * makes something underneath look like it is underwater, rather than like it
   * has been tinted blue.
   */
  drawWaterFilm(ctx, x0, x1, X, Y, ts, now) {
    ctx.save();
    ctx.globalAlpha = T.waterFilm;
    this.eachWaterColumn(ctx, x0, x1, X, Y, ts, now, (px, pxEnd, line, floor) => {
      // The same water again, over whatever has since been drawn into it, thin
      // enough to see straight through. Without this pass Maisie swims in FRONT
      // of the pond she is in, which is the bug it exists for.
      this.paintWater(ctx, px, pxEnd, line, floor, ts, now, true);
    });
    ctx.restore();
  }

  /** One cell of a wrapping tile, slid sideways by `drift` pixels.
   *
   * The crest is what makes the water look alive, and it cannot be animated by
   * moving each column up and down: neighbouring columns would be drawn at
   * different heights and the crest would be chopped into steps at every
   * boundary. Sliding it instead keeps it one unbroken line, and the tile
   * wraps horizontally, so sliding it is two draws out of the same tile --
   * the part that has not run off the right edge yet, and the part that has
   * come back round on the left. Every column uses the same offset, so the
   * crest carries straight across the whole pond. */
  /** How far the water has to be painted up to meet a lily pad, in tiles.
   *
   * Measured to the pad's UNDERSIDE, which is not the same as the pad's
   * height: a pad is drawn hanging off the top of its row by its own inset,
   * so its underside sits `height x (1 - inset)` below that row's top line
   * while the water was being lifted by the full height. The quarter of a
   * tile between the two was the gap the pads were floating over.
   *
   * Every term comes off the art, so a redrawn pad moves the water with it --
   * the last three times a number here was measured once and written down,
   * the redraw broke it.
   */
  padDepth() {
    return T.waterBrim;
  }

  /** Pixels to draw someone standing at (x, y) lower by: a pad's sink when
   * their feet are on one, so they stand on the leaf and not above it. */
  onPad(x, y, ts) {
    const row = Math.round(y);
    const lv = this.level, cx = Math.floor(x);
    if (Math.abs(y - row) > 0.02 || lv.at(cx, row) !== '=') return 0;
    const run = lv.runAt(cx, row);            // a log shares the marker, and does not sink
    return run && this.runWet(run) ? this.padSink() * ts : 0;
  }

  /** How far a lily pad is drawn below its row so it floats ON that surface
   * rather than above it: its underside, plus a hair so the crest laps over
   * the rim, down to the water. Painting the pond up to the pads put it level
   * with the tips of the bank's grass -- a pond fuller than its own banks. */
  padSink() {
    const f = this.sprites && this.sprites.tile('pad');
    if (!f) return 0;
    const h = (f[3] / f[2]) * PAD_TILES;        // the pad's drawn height
    const under = h * (1 - (f[4] || 0));        // ...and how far it hangs down
    // A hair further, so the crest laps over the pad's rim rather than
    // stopping exactly level with it. A wave that only ever kisses the edge
    // reads as two things next to each other, not one floating on the other.
    return Math.max(0, 1 - under + h * 0.25 - T.waterBrim);
  }

  /** Lily pads, and the mossy logs that share their marker. Drawn after the
   * water so that whichever they are sitting on is behind them. */
  /** A mushroom or a boulder: scenery with collision, so the art is placed
   * off the collision and not the other way round. Each is sized so the line
   * its art turns solid at (the atlas's inset) is exactly the top of the
   * cells it fills -- the cap Maisie stands on, the top of the stone she
   * jumps -- and its foot is on the ground. */
  drawStandable(ctx, c, x, y, X, Y, ts) {
    const S = this.sprites, lv = this.level;
    const row = lv.groundUnder(x, 1, y + 1);
    const name = c === 'R' ? 'rock' : c === 'U' ? 'mushroom_big' : 'mushroom';
    const up = c === 'U' ? 2 : 1;                   // tiles from ground to top
    const cx = X(x) + (c === 'U' ? ts : ts * 0.5);  // one cell, or straddling two
    const f = S && S.tile(name);
    if (!f) {
      ctx.fillStyle = c === 'R' ? PAL.stone : PAL.bloom;
      ctx.fillRect(cx - ts * (c === 'U' ? 1 : 0.5), Y(row - up), ts * (c === 'U' ? 2 : 1), ts * 0.3);
      return;
    }
    const inset = f[4] || 0;
    let h, w;
    // The boulder's inset is where its moss gives way to stone, not where it
    // stops being air -- the dome is solid to the eye from nearly the top --
    // so it is sized by its whole height instead: the top of the stone is the
    // top of its cell, give or take the few pixels of outline, and it is as
    // wide as that makes it, a little over its cell each side.
    let top;
    if (c === 'R') { h = ts * 1.08; w = h * (f[2] / f[3]); top = Y(row - up) - ts * 0.06; }
    else { h = ts * up / (1 - inset); w = h * (f[2] / f[3]); top = Y(row - up) - h * inset; }
    // Down into the turf by the same bite everything else takes, so it grows
    // out of the grass rather than standing on the tips of it.
    const sink = this.grassSink(x, row, ts);
    ctx.drawImage(S.img, f[0], f[1], f[2], f[3], cx - w / 2, top, w, Y(row) + sink - top);
  }

  /** Whether a platform run sits on the pond (lily pads) or in the air (a log). */
  runWet(run) {
    const lv = this.level;
    for (let i = run.x0; i <= run.x1; i++) if (lv.isWater(i, run.y + 1)) return true;
    return false;
  }

  drawAfloat(ctx, run, py, X, ts) {
    const S = this.sprites, lv = this.level;
    const w = (run.x1 - run.x0 + 1) * ts;
    // Which art depends on what the platform is standing on, not on how long
    // it is. Length was the old rule -- four tiles or more was a log, less was
    // lily pads -- and it put lily pads in the sky: on 1-1's upper route, and
    // on nine of the branches Maisie climbs through the canopy of 1-3. A lily
    // pad floating in mid-air is the most obviously broken thing a platformer
    // can draw. A pad needs a pond; everything else is a mossy log.
    if (!this.runWet(run)) {
      const f = S && S.tile('log');
      if (f) {
        // Lifted by the log's own inset, exactly as a lily pad is: that puts
        // the top of the BARK on the line she walks along, instead of the top
        // of the tile. A hand-picked 0.08 sat here before and left her
        // standing a tenth of a tile above the log, among the moss stubs that
        // poke up over the bark -- which is what the art has above its inset,
        // and what she was balancing on.
        const h = ts * 0.95, y = py - (f[4] || 0) * h, x0 = X(run.x0);
        // A platform run is any number of tiles long, so stretching ONE
        // drawing across it smeared the bark wider the longer the platform
        // got -- a five-tile run pulled a 2.3:1 log out to better than 5:1.
        // The two sawn ends keep their own proportion and the barked middle
        // repeats between them, which is what a longer log actually looks
        // like. Drawn a half-pixel wide so rounding cannot leave a hairline.
        const natural = h * (f[2] / f[3]);
        const capFrac = 0.3;
        const capSrc = f[2] * capFrac, capW = natural * capFrac;
        if (w <= natural || capW * 2 >= w) {
          ctx.drawImage(S.img, f[0], f[1], f[2], f[3], x0, y, w, h);
        } else {
          const midSrcX = f[0] + capSrc, midSrcW = f[2] - 2 * capSrc;
          const midW = natural - 2 * capW, endX = x0 + w - capW;
          for (let x = x0 + capW; x < endX; x += midW) {
            const drawW = Math.min(midW, endX - x);
            ctx.drawImage(S.img, midSrcX, f[1], midSrcW * (drawW / midW), f[3],
                          x, y, drawW + 0.5, h);
          }
          ctx.drawImage(S.img, f[0], f[1], capSrc, f[3], x0, y, capW + 0.5, h);
          ctx.drawImage(S.img, f[0] + f[2] - capSrc, f[1], capSrc, f[3],
                        endX, y, capW, h);
        }
      } else { ctx.fillStyle = PAL.wood; ctx.fillRect(X(run.x0), py, w, ts * 0.5); }
      return;
    }
    for (let i = run.x0; i <= run.x1; i++) {
      const name = (i === run.x0 && hash(i) > 0.6) ? 'pad_flower' : 'pad';
      const f = S && S.tile(name);
      if (f) {
        // the pad's own leaf edge is what Maisie stands on, so line that up
        // with the cell rather than the crop's top row
        const ph = ts * (f[3] / f[2]) * PAD_TILES;
        const lift = (f[4] || 0) * ph;
        ctx.drawImage(S.img, f[0], f[1], f[2], f[3],
                      X(i) - ts * (PAD_TILES - 1) / 2, py - lift + this.padSink() * ts,
                      ts * PAD_TILES, ph);
      } else { ctx.fillStyle = PAL.grassDark; ctx.fillRect(X(i), py, ts, ts * 0.35); }
    }
  }

  /** One Dewdrop at (cx, cy), radius r. Cyan on a blue sky disappears; a
   * warm core and a dark rim carry it. */
  drawDewdrop(ctx, cx, cy, r, ts) {
    ctx.fillStyle = PAL.dewShadow;
    ctx.beginPath(); ctx.arc(cx, cy + r * 0.16, r * 1.06, 0, 7); ctx.fill();
    const grd = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
    grd.addColorStop(0, PAL.dewCore);
    grd.addColorStop(0.45, PAL.dew);
    grd.addColorStop(1, PAL.water);
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    ctx.strokeStyle = PAL.dewRim; ctx.lineWidth = Math.max(1.5, ts * 0.035);
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(cx - r * 0.32, cy - r * 0.36, r * 0.2, 0, 7); ctx.fill();
  }

  /** The Dewdrops shaken off the goal stalk: tossed up and out, falling,
   * shrinking and fading. Worked out from the time since each was thrown, so
   * nothing steps them. */
  drawFlagDrops(ctx, X, Y, ts, now) {
    const list = this.flagDrops;
    if (!list || !list.length) return;
    this.flagDrops = list.filter(d => now - d.at < FLAG_DROP_MS);
    for (const d of this.flagDrops) {
      const s = (now - d.at) / 1000, u = (now - d.at) / FLAG_DROP_MS;
      const x = X(d.x + d.vx * s), y = Y(d.y + d.vy * s + 0.5 * 18 * s * s);
      ctx.globalAlpha = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3;
      this.drawDewdrop(ctx, x, y, ts * 0.24 * (1 - 0.35 * u), ts);
    }
    ctx.globalAlpha = 1;
  }

  drawCollectibles(ctx, x0, x1, X, Y, ts, now) {
    const lv = this.level, S = this.sprites;
    for (let y = 0; y < lv.h; y++) {
      for (let x = x0; x <= x1; x++) {
        const c = lv.at(x, y), k = lv.key(x, y);
        if (lv.taken.has(k)) continue;
        if (c === 'd') {
          this.drawDewdrop(ctx, X(x) + ts / 2, Y(y) + ts / 2 + Math.sin(now / 320 + x) * ts * 0.06, ts * 0.24, ts);
        } else if (c === 'P') {
          const cx = X(x) + ts / 2, cy = Y(y) + ts / 2 + Math.sin(now / 420) * ts * 0.05;
          ctx.fillStyle = 'rgba(248,176,208,0.30)';
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.42, 0, 7); ctx.fill();
          const g = S && S.tile('gem');
          if (g) {
            const h = ts * 0.78, w = h * (g[2] / g[3]);
            ctx.drawImage(S.img, g[0], g[1], g[2], g[3], cx - w / 2, cy - h / 2, w, h);
          } else {
            ctx.fillStyle = PAL.pearl;
            ctx.beginPath(); ctx.arc(cx, cy, ts * 0.2, 0, 7); ctx.fill();
          }
        }
      }
    }
  }

  /** How far to sink something planted at the top of a grass cell.
   *
   * A grass tile's top rows are the gaps between its blade tips; the solid turf
   * begins lower, by as much as an eighth of a tile, and by different amounts
   * in each of the three variants. Standing decor on the cell's top edge left a
   * band of blade-gaps under every tree and cattail that you could see the
   * background through -- which is exactly what it looked like.
   *
   * So it sinks by that column's own inset and its base ends up in the turf
   * rather than above it. Measured off the tile at pack time, per variant, so
   * it stays right if the art changes.
   */
  grassSink(x, row, ts) {
    const S = this.sprites;
    if (!S || !this.level.isSolid(x, row)) return 0;
    // The inset closes the blade-gap band; the bite on top of it is measured
    // the same way -- with the inset alone the two sets of blade tips still
    // met at their thinnest point and left about a sixteenth of a tile you
    // could see the backdrop through. A base should end inside the turf, not
    // level with the top of it.
    return S.inset(grassTileAt(x, row)) * ts + ts * T.grassBite;
  }

  /** Out of lives.
   *
   * The old one was a black rectangle with OUT OF LIVES on it, which is a
   * scoreboard telling a five-year-old she has failed. This is the same
   * moment told the other way round: the stage falls away into space, she
   * races out through the stars, and a star with a wand gives her another go.
   * Nothing is taken from her on screen -- something is handed back.
   *
   * It is the SAME star the world uses for a spare life, so the thing that
   * grants one more try is the thing that has been granting them all along.
   */
  /** Held upright, the game cannot be played -- so the star says so, on the
   * same night sky it comes out on everywhere else. A plain line of text on
   * a dark panel read as an error; this is somebody asking nicely. */
  drawRotate(ctx, now) {
    const w = this.vw, h = this.vh, cx = w / 2;
    const bg = ctx.createRadialGradient(cx, h * 0.4, 0, cx, h * 0.4, h * 0.7);
    bg.addColorStop(0, PAL.cardNear);
    bg.addColorStop(1, PAL.cardFar);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    this.drawStarfield(ctx, now, 1);
    const size = Math.min(w * 0.42, h * 0.22);
    const y = h * 0.38 + Math.sin(now / 430) * h * 0.008;
    // It leans, the way you would tip the phone.
    ctx.save();
    ctx.translate(cx, y);
    ctx.rotate(Math.sin(now / 700) * 0.18);
    ctx.translate(-cx, -y);
    this.drawStarFriend(ctx, cx, y, size, now, 1);
    ctx.restore();
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = PAL.uiText;
    const px = Math.max(18, Math.min(28, w * 0.06));
    ctx.font = `700 ${Math.round(px)}px system-ui, sans-serif`;
    ctx.shadowColor = 'rgba(255,226,140,0.75)';
    ctx.shadowBlur = px * 0.7;
    const textH = this.drawLines(ctx, say('ui.rotate'), cx, y + size * 1.35 + px, w * 0.8, px);
    ctx.restore();
    // A phone, turning, so the line has a picture to go with it.
    const pw = size * 0.34, ph = size * 0.6;
    const turn = (Math.sin(now / 600) + 1) / 2;           // 0 upright .. 1 sideways
    ctx.save();
    ctx.translate(cx, y + size * 1.35 + px + textH + ph * 0.75);
    ctx.rotate(-turn * Math.PI / 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = Math.max(2, size * 0.025);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-pw / 2, -ph / 2, pw, ph, pw * 0.18);
    else ctx.rect(-pw / 2, -ph / 2, pw, ph);
    ctx.stroke();
    ctx.restore();
  }

  /** The star itself: its light, the art, and its face. Shared by every
   * scene it appears in, so it cannot be one star in one and another in the
   * next. `ease` is how far it has arrived, 0..1. */
  drawStarFriend(ctx, cx, y, size, t, ease) {
    const glow = ctx.createRadialGradient(cx, y, size * 0.1, cx, y, size * 1.9);
    glow.addColorStop(0, `rgba(255,248,196,${0.55 * ease})`);
    glow.addColorStop(0.45, `rgba(255,226,120,${0.20 * ease})`);
    glow.addColorStop(1, 'rgba(255,214,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, y, size * 1.9, 0, 7); ctx.fill();

    const S = this.sprites;
    ctx.save();
    ctx.translate(cx, y);
    ctx.rotate(Math.sin(t / 620) * 0.09);
    ctx.globalAlpha = ease;
    if (!S || !S.blitStanding(ctx, 'star', 0, size * 0.52, size * 1.15)) {
      ctx.fillStyle = PAL.uiGold;
      ctx.beginPath(); ctx.arc(0, 0, size * 0.5, 0, 7); ctx.fill();
    }
    ctx.restore();
    if (ease > 0.6) this.drawStarFace(ctx, cx, y, size, t);
  }

  /** Words, wrapped to a width and centred on x. Returns the height used. */
  drawLines(ctx, text, cx, y, maxW, px) {
    const words = text.split(' ');
    const lines = [];
    let cur = '';
    for (const word of words) {
      const test = cur ? cur + ' ' + word : word;
      if (ctx.measureText(test).width <= maxW || !cur) cur = test;
      else { lines.push(cur); cur = word; }
    }
    if (cur) lines.push(cur);
    lines.forEach((l, i) => ctx.fillText(l, cx, y + px * i * 1.25));
    return px * lines.length * 1.25;
  }

  /** The star's bonus, drawn: the same night and the same star as the
   * game-over card, the gems she found going up into it, and the frame of
   * three sliding rows under it. */
  drawBonus(ctx, now) {
    const b = this.bonus, t = now - b.at;
    const S = this.sprites;
    const w = this.vw, h = this.vh, cx = w / 2;

    const fade = clamp(t / BONUS.fade, 0, 1);
    const bg = ctx.createRadialGradient(cx, h * 0.42, 0, cx, h * 0.42, w * 0.7);
    bg.addColorStop(0, PAL.cardNear);
    bg.addColorStop(1, PAL.cardFar);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    this.drawStarfield(ctx, t, fade);

    // With a game to play the star moves up out of the way of the frame;
    // with only something to say it sits in the middle, the way it does when
    // she has run out of lives.
    const spin = b.mode === 'spin';
    const inT = clamp((t - BONUS.arrive) / 750, 0, 1);
    const ease = 1 - Math.pow(1 - inT, 3);
    const full = spin ? h * 0.12 : h * 0.28;
    const size = full * (0.07 + 0.93 * ease);
    // A hop of joy when the prize lands.
    const joy = b.paid && b.pic ? Math.abs(Math.sin((now - b.doneAt) / 150)) * h * 0.025 : 0;
    const sy = (spin ? h * 0.13 : h * 0.36) + Math.sin(t / 430) * h * 0.012 - joy;
    if (inT > 0) this.drawStarFriend(ctx, cx, sy, size, t, ease);

    // The gems, from where she was standing up into the star.
    const gem = S && S.tile('gem');
    const gh = h * 0.085, gw = gem ? gh * (gem[2] / gem[3]) : gh;
    for (let i = 0; i < b.found; i++) {
      const start = BONUS.gems + i * BONUS.gemGap;
      const p = clamp((t - start) / BONUS.gemFly, 0, 1);
      if (p >= 1) continue;
      const q = p * p * (3 - 2 * p);
      const x0 = cx + (i - (b.found - 1) / 2) * gh * 1.6, y0 = h * 0.86;
      const x = x0 + (cx - x0) * q;
      const y = y0 + (sy - y0) * q - Math.sin(q * Math.PI) * h * 0.12;
      const k = 1 - 0.6 * q;
      ctx.save();
      ctx.globalAlpha = fade * (1 - Math.max(0, (p - 0.85) / 0.15));
      if (!gem || !S.blit(ctx, 'gem', x - gw * k / 2, y - gh * k / 2, gw * k, gh * k)) {
        ctx.fillStyle = PAL.dew;
        ctx.beginPath(); ctx.arc(x, y, gh * k * 0.4, 0, 7); ctx.fill();
      }
      ctx.restore();
    }

    // What the star says.
    const lineAt = spin ? BONUS.line : BONUS.missLine;
    const lineT = clamp((t - lineAt) / 380, 0, 1);
    const px = Math.max(16, Math.min(30, h * 0.046));
    if (lineT > 0) {
      ctx.save();
      ctx.globalAlpha = lineT;
      ctx.textAlign = 'center';
      ctx.fillStyle = PAL.uiText;
      ctx.font = `700 ${Math.round(px)}px system-ui, sans-serif`;
      ctx.shadowColor = 'rgba(255,226,140,0.75)';
      ctx.shadowBlur = px * 0.7;
      const ly = spin ? sy + full * 0.95 + px * 0.9 : sy + size * 1.25 + px;
      this.drawLines(ctx, say(b.line), cx, ly, w * 0.82, px);
      ctx.restore();
    }
    if (spin && t > BONUS.spin - 250) this.drawReels(ctx, now, px);
  }

  /** The frame: three reels side by side, each rolling down past a window
   * across the middle -- a slot machine. Stop all three with the same picture
   * in the window and that picture is the prize.
   *
   * It was three rows sliding sideways, which read as a strip of film and not
   * as a machine; a reel that turns towards you is what a slot machine is.
   * Whole pictures, not thirds of one: these are the game's own art -- a lily
   * far wider than tall, a gem the other way round -- and sliced, most of the
   * frame was empty sky. */
  drawReels(ctx, now, px) {
    const b = this.bonus, S = this.sprites, t = now - b.at;
    const w = this.vw, h = this.vh, cx = w / 2;
    const cell = Math.min(h * 0.15, w * 0.11);    // one picture and the gap after it
    const col = cell * 1.12;                      // one reel's width
    const W = col * 3, H = cell * 2.6;            // the window shows one and a half each side
    // Clear of the bottom edge with room to spare. A phone held sideways in
    // a browser loses the bottom of the page to the toolbar and the home
    // bar, and the reels used to sit right down on it.
    const top = h * 0.9 - (this.safe?.bottom || 0) - H;
    const left = cx - W / 2;
    const my = top + H / 2;                       // the line the pictures stop on
    const appear = clamp((t - (BONUS.spin - 250)) / 250, 0, 1);
    const won = b.doneAt && b.pic;
    const r = cell * 0.2;

    ctx.save();
    ctx.globalAlpha = appear;
    ctx.save();
    ctx.fillStyle = 'rgba(14,10,40,0.82)';
    ctx.strokeStyle = 'rgba(255,226,140,0.55)';
    ctx.lineWidth = Math.max(2, cell * 0.03);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(left - r * 0.5, top - r * 0.5, W + r, H + r, r);
    else ctx.rect(left - r * 0.5, top - r * 0.5, W + r, H + r);
    ctx.fill(); ctx.stroke();
    ctx.restore();

    const icon = cell * 0.8;
    for (let k = 0; k < 3; k++) {
      const reel = b.reels[k];
      const x = left + col * (k + 0.5);
      ctx.save();
      ctx.beginPath(); ctx.rect(left + col * k, top, col, H); ctx.clip();
      // Rolling DOWN, the way a reel turns towards you: the next picture
      // comes in from the top.
      const base = Math.round(reel.o);
      for (let i = base - 2; i <= base + 2; i++) {
        const name = BONUS_PICS[((i % 3) + 3) % 3];
        const y = my - (i - reel.o) * cell;
        // The curve of the drum: pictures leaving the window dim and flatten,
        // so the eye stays on the middle and it reads as turning.
        const off = Math.min(1, Math.abs(y - my) / (H / 2));
        ctx.globalAlpha = appear * clamp(1.1 - off * 0.85, 0.2, 1);
        const squash = 1 - off * 0.35;
        const f = S && S.tile(name);
        const aspect = f ? f[2] / f[3] : 1;
        const pw = aspect >= 1 ? icon : icon * aspect;
        const ph = (aspect >= 1 ? icon / aspect : icon) * squash;
        if (!f || !S.blit(ctx, name, x - pw / 2, y - ph / 2, pw, ph)) {
          ctx.fillStyle = name === 'flower' ? PAL.bloom : name === 'star' ? PAL.uiGold : PAL.dew;
          ctx.beginPath(); ctx.arc(x, y, icon * 0.4 * squash, 0, 7); ctx.fill();
        }
      }
      // Shade at the top and bottom of the drum.
      ctx.globalAlpha = appear;
      const shade = ctx.createLinearGradient(0, top, 0, top + H);
      shade.addColorStop(0, 'rgba(14,10,40,0.85)');
      shade.addColorStop(0.28, 'rgba(14,10,40,0)');
      shade.addColorStop(0.72, 'rgba(14,10,40,0)');
      shade.addColorStop(1, 'rgba(14,10,40,0.85)');
      ctx.fillStyle = shade;
      ctx.fillRect(left + col * k, top, col, H);
      ctx.restore();
      if (k) {
        ctx.fillStyle = 'rgba(255,226,140,0.22)';
        ctx.fillRect(left + col * k - 1, top, 2, H);
      }
    }

    // The window: the line across all three reels. It glows once three
    // pictures agree in it.
    ctx.save();
    if (won) {
      ctx.shadowColor = 'rgba(255,226,120,0.95)';
      ctx.shadowBlur = cell * (0.5 + 0.3 * Math.sin((now - b.doneAt) / 120));
    }
    ctx.strokeStyle = PAL.uiGold;
    ctx.lineWidth = Math.max(3, cell * 0.05);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(left - r * 0.2, my - cell / 2, W + r * 0.4, cell, r * 0.7);
    else ctx.rect(left - r * 0.2, my - cell / 2, W + r * 0.4, cell);
    ctx.stroke();
    ctx.restore();

    // Which reel the next press stops: an arrow over it, bouncing, and the
    // word beside the machine.
    if (b.next < 3 && t > BONUS.listen - 200) {
      const ax = left + col * (b.next + 0.5);
      const bob = Math.sin(now / 110) * cell * 0.06;
      const s = cell * 0.16;
      const ay = top - r * 0.5 - s * 0.6 + bob;
      ctx.fillStyle = PAL.uiGold;
      ctx.beginPath();
      ctx.moveTo(ax, ay + s * 0.2);
      ctx.lineTo(ax - s, ay - s);
      ctx.lineTo(ax + s, ay - s);
      ctx.closePath(); ctx.fill();
      ctx.save();
      ctx.textAlign = 'left';
      ctx.font = `800 ${Math.round(px * 1.05)}px system-ui, sans-serif`;
      ctx.fillStyle = PAL.uiText;
      ctx.globalAlpha *= 0.7 + 0.3 * Math.sin(now / 140);
      ctx.fillText(say('bonus.stop'), left + W + r + s * 1.5, my + px * 0.36);
      ctx.restore();
    }

    // A life is the one prize with nothing to show for it until the next
    // stage, so it gets the same "1 UP" the game already floats for one.
    if (won && b.paid && b.pic === 'gem') {
      const u = clamp((now - b.doneAt - BONUS.prize) / 1400, 0, 1);
      ctx.save();
      ctx.globalAlpha = appear * (1 - u);
      ctx.textAlign = 'center';
      ctx.fillStyle = PAL.uiGold;
      ctx.font = `800 ${Math.round(px * 1.6)}px system-ui, sans-serif`;
      ctx.fillText(say('ui.oneUp'), left + W + r + cell * 0.9, top + H * 0.35 - u * H * 0.3);
      ctx.restore();
    }
    ctx.restore();
  }

  /** Star power: a warm light round her and a few sparks turning about her,
   * fading out through the last two seconds so the end is not a surprise. */
  drawStarGlow(ctx, x, y, ts, now, left) {
    const out = clamp(left / 2000, 0, 1);
    const flick = left < 2000 ? (Math.floor(now / 90) % 2 ? 0.45 : 1) : 1;
    const a = out * flick;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const R = ts * 1.1;
    const g = ctx.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, `rgba(255,240,170,${0.45 * a})`);
    g.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill();
    for (let k = 0; k < 5; k++) {
      const ang = now / 260 + k * (Math.PI * 2 / 5);
      const sx = x + Math.cos(ang) * ts * 0.62, sy = y + Math.sin(ang) * ts * 0.7;
      const rr = ts * (0.06 + 0.03 * Math.sin(now / 80 + k));
      ctx.fillStyle = `rgba(255,250,210,${0.9 * a})`;
      ctx.beginPath();
      for (let j = 0; j < 8; j++) {
        const q = j * Math.PI / 4, d = j % 2 ? rr * 0.3 : rr;
        const qx = sx + Math.cos(q) * d, qy = sy + Math.sin(q) * d;
        if (j === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy);
      }
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  drawGameOver(ctx, now) {
    const t = now - this.gameOverAt;
    const w = this.vw, h = this.vh, cx = w / 2;

    // The world goes out first, and not instantly: the last thing she did is
    // allowed to finish before the lights go down. It goes out to the same
    // night the stage card comes up on, because this is the same place --
    // whatever is behind the game is the same thing between the stages and
    // after a life, and two different darks would say they were two places.
    const fade = clamp(t / OVER.fade, 0, 1);
    const bg = ctx.createRadialGradient(cx, h * 0.42, 0, cx, h * 0.42, w * 0.7);
    bg.addColorStop(0, PAL.cardNear);
    bg.addColorStop(1, PAL.cardFar);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    if (t < OVER.fade * 0.45) return;

    this.drawStarfield(ctx, t, fade);

    // The star comes out of the distance, slowing as it arrives.
    const inT = clamp((t - OVER.arrive) / 750, 0, 1);
    if (inT <= 0) return;
    const ease = 1 - Math.pow(1 - inT, 3);
    const size = h * (0.02 + 0.30 * ease);
    const y = h * 0.40 + Math.sin(t / 430) * h * 0.012;

    // Its own light comes first, so it reads as glowing rather than as a
    // yellow shape with a ring drawn round it.
    this.drawStarFriend(ctx, cx, y, size, t, ease);
    this.drawWand(ctx, cx, y, size, t);

    // What it says. Placed against the star rather than the screen, so it sits
    // under the star on a phone as well as on a desktop.
    const lineT = clamp((t - OVER.line) / 420, 0, 1);
    if (lineT > 0) {
      ctx.save();
      ctx.globalAlpha = lineT;
      ctx.textAlign = 'center';
      ctx.fillStyle = PAL.uiText;
      const px = Math.max(18, Math.min(34, h * 0.052));
      ctx.font = `700 ${Math.round(px)}px system-ui, sans-serif`;
      ctx.shadowColor = 'rgba(255,226,140,0.75)';
      ctx.shadowBlur = px * 0.7;
      // A demo's last line is longer than "one more try", so it wraps rather
      // than running off both edges of a phone.
      const line = say(this.starLine || 'ui.oneMoreTry');
      const maxW = w * 0.82;
      const words = line.split(' ');
      const lines = [];
      let cur = '';
      for (const word of words) {
        const test = cur ? cur + ' ' + word : word;
        if (ctx.measureText(test).width <= maxW || !cur) cur = test;
        else { lines.push(cur); cur = word; }
      }
      if (cur) lines.push(cur);
      lines.forEach((l, i) => ctx.fillText(l, cx, y + size * 1.25 + px * (1 + i * 1.25)));
      ctx.restore();
      ctx.textAlign = 'left';
    }
  }

  /** Stars racing past, which is what it looks like to fall out of a place.
   *
   * Stateless. Every star is a seed and a phase, and where it is at time t is
   * arithmetic -- so nothing is allocated at the moment she dies, and the
   * field cannot drift out of step with the scene it belongs to.
   */
  /** Layers of stars, sliding past at their own speeds.
   *
   * This was a warp: streaks flying out of the middle of the screen, which is
   * arrival rather than space, and it only reads once. Somewhere you are is
   * quieter than somewhere you are going -- so the field drifts sideways
   * instead, three depths of it, and the depth is entirely in the rates. It
   * does still come in faster than it settles, because the star is arriving
   * while this is the first thing you see.
   */
  drawStarfield(ctx, t, fade = 1) {
    const w = this.vw, h = this.vh;
    const unit = Math.min(w, h);
    // Eases off, so the opening moment still moves and the rest is a drift.
    const travel = (t / 1000) * (1 + 2.8 / (1 + t / 700));
    ctx.save();
    ctx.globalAlpha = fade;
    SKY_LAYERS.forEach((L, li) => {
      const rad = Math.max(0.6, unit * L.r);
      const span = w + rad * 4;
      for (let i = 0; i < L.n; i++) {
        const id = i + li * 1009;
        const y = hash(id * 3.1) * h;
        // Wrapped, so a layer is endless without being a repeating strip.
        let x = (hash(id * 7.7) * span - travel * L.drift * w) % span;
        if (x < 0) x += span;
        // Its own rate and its own phase, the same way the reeds sway: one
        // rate and the whole sky blinks together, which is a fault light.
        const tw = 0.72 + 0.28 * Math.sin((t / 1000) * (0.35 + hash(id * 11.3) * 0.5) * 6.2832
                                          + hash(id * 5.9) * 6.2832);
        ctx.fillStyle = `rgba(226,238,255,${L.alpha * tw})`;
        ctx.beginPath();
        ctx.arc(x - rad * 2, y, rad, 0, 7);
        ctx.fill();
      }
    });
    ctx.restore();
  }

  /** Two eyes and a smile. The star art has no face, and a face is the whole
   * difference between a prop and somebody being kind to you. */
  drawStarFace(ctx, cx, cy, size, t) {
    const blink = (t % 3400) < 130 ? 0.12 : 1;      // a blink, not a stare
    ctx.save();
    ctx.fillStyle = 'rgba(58,40,10,0.92)';
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + sx * size * 0.17, cy - size * 0.02,
                  size * 0.055, size * 0.075 * blink, 0, 0, 7);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(58,40,10,0.92)';
    ctx.lineWidth = size * 0.035;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + size * 0.04, size * 0.13, 0.30 * Math.PI, 0.70 * Math.PI);
    ctx.stroke();
    // A cheek each side, because it is pleased to see her.
    ctx.fillStyle = 'rgba(244,138,150,0.34)';
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + sx * size * 0.30, cy + size * 0.06,
                  size * 0.065, size * 0.042, 0, 0, 7);
      ctx.fill();
    }
    ctx.restore();
  }

  /** The wand, and what comes off the end of it.
   *
   * It lifts, holds, and comes down on `grant` -- and the spark it throws
   * goes DOWNWARD, out of the scene toward where she will be standing when
   * the stage comes back. The gesture has a direction and the direction is
   * her.
   */
  drawWand(ctx, cx, cy, size, t) {
    const lift = clamp((t - OVER.lift) / 420, 0, 1);
    const swing = clamp((t - OVER.grant) / 260, 0, 1);
    if (lift <= 0) return;
    // Up as it lifts, then down through the grant.
    const ang = -0.35 - 1.05 * lift + 1.45 * swing;
    const ox = cx + size * 0.46, oy = cy + size * 0.20;
    const len = size * 0.62;
    const tx = ox + Math.cos(ang) * len, ty = oy + Math.sin(ang) * len;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(226,214,255,0.92)';
    ctx.lineWidth = size * 0.045;
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(tx, ty); ctx.stroke();

    // The four-point sparkle on the tip, turning and breathing.
    const twinkle = size * (0.13 + 0.03 * Math.sin(t / 150));
    ctx.translate(tx, ty);
    ctx.rotate(t / 700);
    ctx.fillStyle = 'rgba(255,252,222,0.95)';
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      const rr = k % 2 ? twinkle * 0.26 : twinkle;
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();

    // ...and the spark it sends her, once the wand comes down.
    // Nothing is being given here: at the end of the demo the star waves, it
    // does not hand anything over. Checked BEFORE the save, or the return
    // would leave 'lighter' on the context for everything drawn after it.
    if (swing <= 0 || !this.starGrant) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const spread = clamp((t - OVER.grant) / 900, 0, 1);
    for (let k = 0; k < 14; k++) {
      const a = Math.PI * (0.10 + 0.80 * hash(k + 7));
      const d = spread * this.vh * (0.35 + 0.55 * hash(k + 91));
      const px = tx + Math.cos(a) * d, py = ty + Math.sin(a) * d * 0.9;
      const r = size * 0.05 * (1 - spread);
      if (r <= 0) continue;
      ctx.fillStyle = `rgba(255,240,180,${0.85 * (1 - spread)})`;
      ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  /** The goal pole: a shaft, a collar at the foot, and a ball on top.
   *
   * Drawn rather than blitted because a pole is as tall as its stalk and no
   * single drawing survives being pulled to an arbitrary height. Here the
   * shaft stretches, which is all a shaft is, and the finial and the collar
   * are drawn round at a size taken from the pole's THICKNESS -- so they stay
   * the same shape whether the stalk is three tiles or twelve.
   */
  drawPole(ctx, cx, topY, baseY, ts) {
    const w = ts * POLE_TILES;
    const x = cx - w / 2;
    ctx.save();
    // Round: a lit edge, a bright line just off centre, and a dark side.
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, PAL.poleDark);
    g.addColorStop(0.32, PAL.poleLit);
    g.addColorStop(0.52, PAL.pole);
    g.addColorStop(1, PAL.poleDark);
    ctx.fillStyle = g;
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = Math.max(1, w * 0.14);
    ctx.beginPath();
    ctx.roundRect(x, topY, w, baseY - topY, w * 0.5);
    ctx.fill(); ctx.stroke();

    // A collar where it enters the ground, so it is planted rather than stuck.
    const cw = w * 2.0, ch = w * 0.7;
    ctx.beginPath();
    ctx.roundRect(cx - cw / 2, baseY - ch * 1.6, cw, ch, ch * 0.35);
    ctx.fill(); ctx.stroke();

    // The finial. Its radius comes off the shaft, never off the height.
    const r = w * 0.95;
    const fy = topY + r * 0.55;
    const fg = ctx.createRadialGradient(cx - r * 0.35, fy - r * 0.4, r * 0.08,
                                        cx, fy, r);
    fg.addColorStop(0, PAL.poleShine);
    fg.addColorStop(0.45, PAL.poleLit);
    fg.addColorStop(1, PAL.poleDark);
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc(cx, fy, r, 0, 7); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  /** The pennant. A triangle, and cloth moves, so it is drawn with the wind
   * already in it: the two long edges bow and the point lifts and falls.
   *
   * It was generated art twice, and came back white both times against a
   * prompt that asked for pink in capital letters -- the second time hanging
   * point-down as well. A flag is a triangle; nothing about it needed a model.
   */
  drawPennant(ctx, poleX, y, ts, now) {
    const w = ts * BANNER_TILES;
    const h = w * 0.62;
    const x0 = poleX + ts * POLE_TILES * 0.30;      // just clear of the shaft
    const t = now / 1000;
    const wave = Math.sin(t * 2.3) * h * 0.13;      // the tip lifts and falls
    const belly = Math.sin(t * 2.3 + 1.1) * h * 0.10;   // and the cloth bows

    ctx.save();
    // A triangle first, then the wind. The control points sit on the straight
    // edge and are nudged off it by `belly` -- put anywhere else they bow the
    // cloth into a leaf and the point stops being a point.
    const tipY = y + wave;
    ctx.beginPath();
    ctx.moveTo(x0, y - h / 2);
    ctx.quadraticCurveTo(x0 + w * 0.5, (y - h / 2 + tipY) / 2 - belly,
                         x0 + w, tipY);
    ctx.quadraticCurveTo(x0 + w * 0.5, (tipY + y + h / 2) / 2 + belly * 0.6,
                         x0, y + h / 2);
    ctx.closePath();

    const g = ctx.createLinearGradient(x0, y - h / 2, x0 + w, y + h / 2);
    g.addColorStop(0, PAL.flagLit);
    g.addColorStop(0.55, PAL.flagPink);
    g.addColorStop(1, PAL.flagDeep);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = Math.max(1.2, w * 0.035);
    ctx.lineJoin = 'round';
    ctx.stroke();

    // A fold running out toward the point, which is what tells the eye it is
    // cloth and not a paper triangle.
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = PAL.flagFold;
    ctx.lineWidth = h * 0.13;
    ctx.beginPath();
    ctx.moveTo(x0 + w * 0.05, y + h * 0.05);
    ctx.quadraticCurveTo(x0 + w * 0.5, y + h * 0.10 + belly * 0.8,
                         x0 + w * 0.92, tipY * 0.98 + y * 0.02);
    ctx.stroke();
    ctx.restore();

    // The sleeve it hangs from, against the pole.
    ctx.fillStyle = PAL.flagDeep;
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = Math.max(1, w * 0.028);
    ctx.beginPath();
    ctx.roundRect(x0 - w * 0.045, y - h / 2, w * 0.09, h, w * 0.02);
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  /** The portal turning in the shrine's face.
   *
   * Drawn, not painted. The shrine is carved stone and the thing inside it is
   * supposed to move, which is not something a tile in an atlas can do -- so
   * the stone comes from the art and the portal comes from here.
   *
   * Clipped to its own ellipse, so nothing it draws can escape onto the
   * carving around it, and the arms are laid down with `lighter` so they read
   * as light coming out rather than paint going on.
   */
  drawPortal(ctx, x, y, rx, ry, now) {
    const t = now / 1000;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);           // an ellipse, drawn as a circle
    ctx.beginPath(); ctx.arc(0, 0, rx, 0, 7); ctx.clip();

    // The depth of it: bright at the throat, dark at the rim.
    const g = ctx.createRadialGradient(0, 0, rx * 0.04, 0, 0, rx);
    g.addColorStop(0, PAL.portalCore);
    g.addColorStop(0.45, PAL.portal);
    g.addColorStop(1, PAL.portalRim);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, rx, 0, 7); ctx.fill();

    // Arms wound into the middle, turning. Two speeds, because one rate of
    // rotation reads as a wheel and two read as something being pulled in.
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = PAL.portalArm;
    ctx.lineCap = 'round';
    for (const [arms, spin, wind, wide] of [[3, 1.5, 3.6, 0.17], [3, -0.9, -2.6, 0.10]]) {
      ctx.lineWidth = rx * wide;
      for (let k = 0; k < arms; k++) {
        ctx.beginPath();
        for (let u = 0; u <= 1.0001; u += 0.04) {
          const ang = k * (Math.PI * 2 / arms) + t * spin + u * wind;
          const r = rx * (0.06 + 0.92 * u);
          const ax = Math.cos(ang) * r, ay = Math.sin(ang) * r;
          if (u === 0) ctx.moveTo(ax, ay); else ctx.lineTo(ax, ay);
        }
        ctx.stroke();
      }
    }
    // A throat that breathes, so it is never quite still even head-on.
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.1);
    const c = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * (0.16 + 0.08 * pulse));
    c.addColorStop(0, PAL.portalCore);
    c.addColorStop(1, 'rgba(223,244,255,0)');
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(0, 0, rx * 0.26, 0, 7); ctx.fill();
    ctx.restore();
  }

  /** How far a thing standing IN this cell must reach past its own bottom
   * edge to finish inside the turf below, instead of on the blade tips.
   *
   * The same measurement grassSink makes, asked about the cell underneath.
   * Anything drawn to its own cell boundary stops where the grass tile's
   * blades begin, not where the turf does, and leaves a band of sky under
   * itself: the vine hung above the ground it grows out of, and the stone
   * columns stood on a hairline of nothing.
   *
   * Only over GROUND. A stack of stone blocks would otherwise have every
   * block in it reaching down into the block below.
   */
  turfBelow(x, row, ts) {
    return this.level.at(x, row + 1) === '#' ? this.grassSink(x, row + 1, ts) : 0;
  }

  /** Where to DRAW her, so her head is not left lying inside a wall.
   *
   * Her collision box is 0.72 tiles wide. Her art is 1.8 to 2.1 -- she is a
   * salamander, drawn long and low -- and it is not centred on the box: her
   * snout reaches 0.96 tiles in front of where she stands and her tail 1.14
   * behind. So the box stops her 0.36 tiles from a wall while her head is
   * drawn 0.6 tiles inside it, which is what swimming into the pond's edge
   * looked like.
   *
   * Neither number can move. Widening the box changes what fits through a gap;
   * narrowing the art is not a thing you can ask of a drawing of an axolotl.
   * So the DRAWING is held at the wall's face, and her box goes on being her
   * box. The pull is continuous and never more than her overhang, so there is
   * no step to see, and it releases the moment she is clear.
   *
   * Her LEADING edge only. Holding the tail too sounds more correct and is
   * worse: a pond is walled on both sides and she is longer than some of it is
   * wide, so the tail's clamp fought the nose's and shoved her a whole tile
   * forward -- into the wall the nose clamp had just held her off. A tail
   * overlapping a bank is also nothing anyone looks at. A face is.
   *
   * The reach comes out of the atlas, through the one reader that decodes it,
   * because every number in this file that was measured against the art by
   * hand broke the day the art was redrawn.
   */
  wallHold(a, reach) {
    const lv = this.level;
    const y0 = Math.floor(a.y - a.bodyH), y1 = Math.floor(a.y - 0.02);
    const dir = a.face < 0 ? -1 : 1;
    const nose = dir > 0 ? reach.right : reach.left;
    const blocked = c => {
      for (let y = y0; y <= y1; y++) if (lv.isSolid(c, y)) return true;
      return false;
    };
    const here = Math.floor(a.x);
    for (let n = 1; n <= Math.ceil(nose) + 1; n++) {
      const c = here + dir * n;
      if (!blocked(c)) continue;
      const face = dir > 0 ? c : c + 1;        // the side of it she is facing
      return dir > 0 ? Math.min(a.x, face - nose) : Math.max(a.x, face + nose);
    }
    return a.x;
  }

  /** Is there something over her head that would stop her standing up? */
  ceilingOver(a) {
    const lv = this.level, top = a.y - a.standH - 0.02;
    return lv.isSolid(a.x - T.bodyW / 2 + 0.04, top) ||
           lv.isSolid(a.x + T.bodyW / 2 - 0.04, top);
  }

  axiState(now) {
    const a = this.axi;
    if (this.dying) return 'defeat';
    if (a.won) return 'idle';
    if (now - a.hurtAt < 500) return 'hurt';
    if (a.climbing) return 'climb';
    if (a.inWater) return 'swim';
    // Her own row now, and not the landing crouch standing in for one: a
    // belly-crawl that stays under one line for the whole cycle, which is the
    // whole point of a pose that exists to fit under a ceiling.
    if (a.ducking) return 'duck';
    if (!a.onGround) return a.vy < 0 ? 'jump' : 'fall';
    if (now - a.landedAt < 110) return 'land';
    return Math.abs(a.vx) > 0.4 ? 'run' : 'idle';
  }

  drawAxi(ctx, px, py, ts, now) {
    // Inside the King there is nothing of her to see, and a Maisie drawn over
    // his chin would look like she was standing on his face.
    if (this.axi.eaten) return;
    const a = this.axi, S = this.sprites;
    // invulnerable Maisie blinks, so being hit is legible without a health bar
    const starred = !this.dying && now < a.starUntil;
    if (!starred && !this.dying && now < a.invulnUntil && Math.floor(now / 70) % 2 === 0) return;
    if (starred) this.drawStarGlow(ctx, px, py - a.bodyH * ts * 0.5, ts, now, a.starUntil - now);
    if (S) {
      const state = this.axiState(now);
      if (state !== this.animState) { this.animState = state; this.animT = 0; }
      const cfg = ANIM[state];
      const list = S.row('axi', cfg.row);
      let rate = cfg.fps;
      if (state === 'run') rate = cfg.fps * clamp(Math.abs(a.vx) / T.runSpeed, 0.45, 1.3);
      // A still Maisie on a vine holds her pose instead of cycling on the spot.
      if (state === 'climb') rate = Math.abs(a.vy) > 0.2 ? cfg.fps : 0;
      // Ducking is the same: crawling is a cycle, but a crouch held under a
      // ledge is a pose. Legs pulling her along while she sits still is a
      // treadmill, and a crouch-walk is slow, so the cycle tracks her speed.
      if (state === 'duck') {
        rate = Math.abs(a.vx) > 0.2
          ? cfg.fps * clamp(Math.abs(a.vx) / (T.runSpeed * T.crouchFactor), 0.5, 1.4)
          : 0;
      }
      this.animT += (now - (this.animLast || now)) / 1000 * rate;
      this.animLast = now;
      const i = cfg.loop ? Math.floor(this.animT) % Math.max(1, list.length)
                         : Math.min(Math.floor(this.animT), list.length - 1);
      const scale = S.axiScale * (a.big ? T.bigScale : 1);
      // She plants on the same grass line as everything else: the turf begins
      // below the blade tips, so her feet belong there and not on the cell edge.
      const sink = a.onGround ? this.grassSink(Math.floor(a.x), Math.floor(a.y), ts)
                              : ts * T.grassBite;
      // ...and she is held off the walls her collision box lets her nose into.
      const reach = S.extent('axi', cfg.row, i, scale, a.face);
      const dx = reach ? (this.wallHold(a, reach) - a.x) * ts : 0;
      if (S.draw(ctx, 'axi', cfg.row, i, px + dx, py + sink, ts, scale, a.face)) {
        // Star power flashes her: the same frame again, added over itself, so
        // she brightens and dims without any art that is not already hers.
        if (starred) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.28 + 0.28 * Math.sin(now / 55);
          S.draw(ctx, 'axi', cfg.row, i, px + dx, py + sink, ts, scale, a.face);
          ctx.restore();
        }
        return;
      }
    }
    ctx.fillStyle = PAL.fallbackAxi;
    ctx.fillRect(px - T.bodyW * ts / 2, py - a.bodyH * ts, T.bodyW * ts, a.bodyH * ts);
  }

  /** The Frog King, and the stars that mean he cannot be hit again yet.
   *
   * The stars are not decoration: a stunned boss ignores you, and without
   * something on screen saying so, the seconds after a good hit read as the
   * hit not having worked.
   */
  /** Which of his seven animations is playing, over how long, and whether it
   * loops. `null` for the duration means "free-running", paced off his own
   * clock rather than off how long the state lasts.
   *
   * The eat row is nine frames covering a whole swallowing -- the chomp, three
   * of him working her around his mouth, the spit, and three of him recovering
   * -- so it is the one row that is cut up rather than played straight.
   */
  bossAnim(b, now) {
    switch (b.state) {
      case 'crouch': return ['crouch', T.kingTellMs, false];
      case 'leap':   return [b.vy < 0 ? 'jump' : 'jump_tongue', 420, false];
      case 'land':   return ['land', T.kingLandMs, false];
      case 'tongue': return ['tongue', T.kingTongueMs, false];
      case 'stunned': return ['hit', 620, false];
      // The chomp is the first half of the spit row played forwards -- his
      // mouth opening round her -- and the hold is the hit row, because a frog
      // straining with his mouth shut is the same frog either way.
      case 'eating': return [now - b.animAt < T.kingChompMs ? 'spit' : 'hit',
                             T.kingChompMs, false];
      case 'spit':   return ['spit', T.kingSpitMs, false];
      default:       return ['idle', null, true];
    }
  }

  drawBoss(ctx, X, Y, ts, now) {
    const b = this.boss, S = this.sprites;
    if (!b || !S) return;
    // Which animation, and how far into it. Everything he does is one of the
    // eight rows on his sheet, played once or looped, so the fight and the art
    // agree by construction rather than by a table of frame numbers.
    const [row, ms, loop] = this.bossAnim(b, now);
    const list = S.row('boss', `sir_croaks_${row}`);
    if (!list.length) return;
    const p = ms === null ? b.t * 6 : (now - b.animAt) / ms * list.length;
    let i = loop ? (Math.floor(p) % list.length)
                 : Math.max(0, Math.min(list.length - 1, Math.floor(p)));
    // The two halves of the eat row are picked by hand, because neither of
    // them is a fixed-length animation: the hold lasts as long as she takes to
    // get out of it, and the recovery follows the spit rather than the chomp.
    if (b.state === 'eating') {
      const held = now - b.animAt;
      i = held < T.kingChompMs ? (held < T.kingChompMs * 0.5 ? 0 : 1)
        : 1 + Math.floor(now / (170 - 80 * b.mash)) % 2;  // straining, faster as she works loose
    } else if (b.state === 'stunned') {
      i = Math.min(2, i);                     // he stays screwed up until it wears off
    }

    // On the same turf line as everyone else. He had none, so he sat a fifth
    // of a tile above the ground he was standing on.
    const px = X(b.x);
    // Into the turf, and then a little further. Everybody else's feet are
    // small enough for the blades to swallow them; his are a row of big yellow
    // toes, and planted on the turf line they sat on top of the grass and he
    // looked like he was hovering over it. A tenth of a tile buries them.
    const py = Y(b.y) + this.grassSink(Math.floor(b.x), Math.floor(b.y), ts) + ts * T.kingSink;
    // He breathes rather than floats: the sprite is anchored at his feet, so a
    // small pulse in scale swells him upwards and leaves him planted. A bob
    // would lift the whole frog off the ground he is sitting on.
    const scale = S.kingScale * (b.state === 'idle' ? 1 + Math.sin(b.t * 3.2) * 0.018 : 1);
    // A hit flashes him white for a moment, so the stomp reads as a hit.
    const flash = now - b.hitAt < 140;
    if (flash) { ctx.save(); ctx.globalAlpha = 0.75; }
    // He shakes while she is fighting her way out of him, harder the closer
    // she is to loose. It is her only feedback that the mashing is working
    // besides the bar, and it is the one that reads without being read.
    // Every mash kicks him, and the kick rings down. It used to be a constant
    // `sin(now / 24)` -- a 42 Hz wobble sampled 60 times a second, which is
    // past what the frame rate can show, so it aliased into a different jitter
    // every frame. It did not read as a frog being struggled with; it read as
    // the sprite having a fit.
    const since = now - (b.mashAt || 0);
    const shake = b.state === 'eating' && !this.kingScene && since < 260
      ? ts * 0.11 * (0.35 + 0.65 * b.mash)
        * Math.exp(-since / 90) * Math.sin(since * 0.055) : 0;
    S.draw(ctx, 'boss', `sir_croaks_${row}`, i, px + shake, py, ts, scale, b.face);
    if (flash) ctx.restore();

    // Stars round his head while he is stunned. Not decoration: a stunned boss
    // ignores you, and without something on screen saying so, the seconds after
    // a good hit read as the hit not having worked.
    //
    // Round his HEAD, measured off the frame being drawn. They used to orbit
    // `T.kingH`, which is his collision box at 2.4 tiles while he is drawn at
    // 2.5 and up to 2.85 in the very frames this plays over -- so they circled
    // his chin, and in the tallest frames his chest.
    if (b.state === 'stunned') {
      // extent answers in TILES -- it is handed no tile size -- so the height
      // has to be brought into pixels here, the same as everything else drawn.
      const ext = S.extent('boss', `sir_croaks_${row}`, i, scale, b.face);
      const head = py - (ext ? ext.top : T.kingH) * ts * 0.86;
      const rx = ts * 0.78, ry = ts * 0.24;
      for (let k = 0; k < STUN_STARS; k++) {
        const ang = now / 300 + k * (Math.PI * 2 / STUN_STARS);
        const sx = px + shake + Math.cos(ang) * rx;
        const sy = head + Math.sin(ang) * ry;
        // Depth: the far half of the ring is smaller and dimmer, so the stars
        // read as going ROUND him rather than sliding side to side across him.
        const depth = 0.5 + 0.5 * Math.sin(ang);
        const size = ts * (0.30 + 0.26 * depth);
        ctx.save();
        ctx.globalAlpha = 0.55 + 0.45 * depth;
        ctx.translate(sx, sy);
        ctx.rotate(now / 420 + k);          // and each one spins on its own
        if (!S.blitStanding(ctx, 'star', 0, size * 0.5, size)) {
          ctx.fillStyle = PAL.uiGold;
          ctx.beginPath(); ctx.arc(0, 0, size * 0.28, 0, 7); ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  /** Draw whichever friend is with her, in whichever pose fits what he is doing. */
  drawFriend(ctx, X, Y, ts, now) {
    const f = this.friend, S = this.sprites;
    if (!f || !S) return;
    // He has one resting pose. `sit` was a second row for years, but it was
    // the same drawing as `idle` -- the silhouettes overlap 96% -- so the two
    // never read as different states, only cost a row of every sheet. That he
    // has settled is told by where he is standing and which way he faces.
    const row = f.vy !== 0 ? 'jump' : 'idle';
    const list = S.row('npc', `${f.kind}_${row}`);
    if (!list.length) return;
    // A hop runs its jump row once, start to finish, rather than looping.
    const i = row === 'jump'
      ? Math.min(list.length - 1, Math.floor((now - f.hopAt) / 70))
      : Math.floor(f.t * 5) % list.length;
    S.draw(ctx, 'npc', `${f.kind}_${row}`, i,
           X(f.x), Y(f.y) + this.grassSink(Math.floor(f.x), Math.floor(f.y), ts) + this.onPad(f.x, f.y, ts),
           ts, S.npcScale, f.face);
  }

  drawEnemy(ctx, e, px, py, ts, now) {
    const S = this.sprites;
    if (e.state === 'emerge') { this.drawEmerge(ctx, e, px, py, ts, now); return; }
    if (e.squashAt) {
      // squash down and fade out over the last third of the linger
      const t = clamp((now - e.squashAt) / T.squashMs, 0, 1);
      ctx.save();
      ctx.globalAlpha = t < 0.66 ? 1 : 1 - (t - 0.66) / 0.34;
      ctx.translate(px, py);
      ctx.scale(1 + t * 0.12, Math.max(0.35, 1 - t * 0.35));
      ctx.translate(-px, -py);
      if (S) S.draw(ctx, 'enemy', e.kind, S.row('enemy', e.kind).length - 1,
                    px, py + this.grassSink(Math.floor(e.x), Math.floor(e.y), ts),
                    ts, S.bugScale, e.dir, true);
      ctx.restore();
      return;
    }
    if (S) {
      const list = S.row('enemy', e.kind);
      let i;
      if (e.squashAt) i = list.length - 1;                  // the flattened pose
      else if (e.state === 'shell' || e.state === 'kicked') i = Math.max(0, list.length - 2);
      else i = Math.floor(e.t * 8) % Math.max(1, list.length - 2);
      const spin = e.state === 'kicked' ? (e.t * 12) % (Math.PI * 2) : 0;
      if (spin) {
        ctx.save();
        ctx.translate(px, py - ts * 0.45);
        ctx.rotate(spin * e.dir);
        ctx.translate(-px, -(py - ts * 0.45));
      }
      // The same turf line Maisie stands on. A hand-picked 0.05 of a tile was
      // here instead, and the three grass variants bury their blade tips by
      // different amounts -- so an enemy beside her stood a little above the
      // ground she was standing in.
      const sink = this.grassSink(Math.floor(e.x), Math.floor(e.y), ts);
      // The ball is borrowed from the walk row, and its frame carries that
      // row's lift -- the bob of a stride. A curled-up grub is not striding,
      // so drawn with it the resting ball hovered off the turf
      // (the spin hid it once kicked). Flat: sat on the ground.
      const ball = e.state === 'shell' || e.state === 'kicked';
      const ok = S.draw(ctx, 'enemy', e.kind, i, px, py + sink, ts, S.bugScale, e.dir, ball);
      if (spin) ctx.restore();
      if (ok) return;
    }
    ctx.fillStyle = PAL.fallbackBug;
    ctx.fillRect(px - ts * 0.35, py - ts * 0.6, ts * 0.7, ts * 0.6);
  }

  drawControls(ctx, now) {
    const inp = this.input, s = inp.stick;
    if (!inp.touch) return;
    const fade = last => clamp(1 - (now - last - C.idleFadeMs) / 800, 0.64, 1);
    if (s.active) {
      const dx = s.px - s.ox, dy = s.py - s.oy;
      const d = Math.min(Math.hypot(dx, dy), C.maxDefl);
      const ang = Math.atan2(dy, dx);
      const kx = s.ox + Math.cos(ang) * d, ky = s.oy + Math.sin(ang) * d;
      const pulse = clamp((now - s.pulse) / 120, 0, 1);
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = PAL.uiText; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(s.ox, s.oy, C.baseR * (0.82 + 0.18 * pulse), 0, 7); ctx.stroke();
      const n = 5;
      for (let i = 1; i <= n; i++) {
        const t = i / (n + 1);
        ctx.globalAlpha = 0.25 + 0.4 * t;
        ctx.fillStyle = PAL.dew;
        ctx.beginPath();
        ctx.arc(s.ox + (kx - s.ox) * t, s.oy + (ky - s.oy) * t, 3 + 5 * t, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 0.75; ctx.fillStyle = PAL.uiText;
      ctx.beginPath(); ctx.arc(kx, ky, C.knobR, 0, 7); ctx.fill();
    } else {
      const since = now - s.releaseAt;
      ctx.globalAlpha = since < 150 ? 0.55 - 0.3 * (since / 150) : 0.25;
      ctx.strokeStyle = PAL.uiText; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(inp.hint.x, inp.hint.y, C.baseR * 0.8, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(inp.hint.x, inp.hint.y, C.knobR * 0.7, 0, 7); ctx.stroke();
    }

    // The A button, at whichever size was chosen; its markings scale with it.
    const aR = inp.aR || C.aR, k = aR / C.aR;
    ctx.globalAlpha = (inp.a.down ? 0.85 : 0.55) * fade(inp.a.lastUse);
    ctx.fillStyle = PAL.uiText;
    ctx.beginPath(); ctx.arc(inp.aPos.x, inp.aPos.y, aR * (inp.a.down ? 0.94 : 1), 0, 7); ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = PAL.uiOnLight; ctx.lineWidth = 4 * k; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(inp.aPos.x, inp.aPos.y + 8 * k, 14 * k, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    ctx.fillStyle = PAL.uiOnLight; ctx.font = `600 ${Math.round(12 * k)}px system-ui, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText('A', inp.aPos.x, inp.aPos.y + 24 * k);

    // No B on a touch screen. It is kept for the magic the later stages will
    // grant (X and J, and a pad's other buttons, still press it), and until
    // there is magic a button that does nothing is a button to press by
    // mistake -- and the right half of the screen is the jump now anyway.
    ctx.globalAlpha = 1;
  }

  /** The stage announces itself before it starts, the way a stage should. */
  /** The card between stages.
   *
   * It was a flat panel, two lines of small type and a still frame of Maisie:
   * correct, and dull, and on a desktop most of a second of nothing to look
   * at. The stage name is the only thing the player learns here, so it is the
   * thing that should be worth reading -- everything else on the card is there
   * to make the pause feel like a curtain going up rather than a load screen.
   */
  drawCard(ctx, now) {
    const a = this.axi, S = this.sprites;
    const u = this.ui;
    const t = clamp((this.cardUntil - now) / CARD_MS, 0, 1);     // 1 -> 0
    // Clamped, and not as a tidy-up. `now` here is the frame's timestamp,
    // which is a little BEHIND performance.now() -- and the card is armed
    // from performance.now() inside update(), earlier in the same frame. So
    // the first frame of a new card can be a couple of milliseconds before
    // the card began, age goes negative, and a negative index into her idle
    // cycle is `undefined[2]`: a throw inside draw, which takes the rest of
    // the frame down with it exactly the way the missing `ui` scale did.
    const age = Math.max(0, CARD_MS * (1 - t));
    const vw = this.vw, vh = this.vh;

    // Night, not black. A flat fill is a dialog box; a gradient is a place.
    const bg = ctx.createRadialGradient(vw / 2, vh * 0.42, 0, vw / 2, vh * 0.42, vw * 0.7);
    bg.addColorStop(0, PAL.cardNear);
    bg.addColorStop(1, PAL.cardFar);
    ctx.save();
    ctx.globalAlpha = t < 0.16 ? t / 0.16 : 1;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, vw, vh);

    // Dewdrops drifting up through it. Seeded off their index, so the field is
    // the same every time without anything having to be stored between cards.
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < CARD_MOTES; k++) {
      const sx = hash(k) * vw;
      const speed = 0.035 + hash(k + 71) * 0.05;
      const sy = ((1 - ((age / 1000) * speed + hash(k + 133)) % 1)) * vh;
      const r = u * (1.3 + hash(k + 211) * 2.6);
      ctx.globalAlpha = (t < 0.16 ? t / 0.16 : 1) * (0.14 + hash(k + 307) * 0.3);
      ctx.fillStyle = PAL.dew;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = t < 0.16 ? t / 0.16 : 1;
    ctx.textAlign = 'center';

    // One column: the title, its rule, the stage name, and Maisie standing
    // under them. It used to be placed by fractions of the screen -- title at
    // 36%, her feet at 68% -- with her 170 units tall, which only fits on a
    // screen taller than a phone held sideways. There she stood up through
    // the words and the stage name ran into her lives. So the column is
    // measured, and on a short screen the whole of it shrinks to fit rather
    // than any part of it landing on another.
    const COL = 44 + 52 + 34 + 170;               // title cap, name, gap, her
    const k = Math.min(1, (vh * 0.9) / (COL * u));
    const uk = u * k;
    const top = (vh - COL * uk) / 2;

    // The title slides the last few pixels into place rather than appearing,
    // which is the difference between a card and a caption.
    const settle = clamp((CARD_MS * 0.35 - age) / (CARD_MS * 0.35), 0, 1);
    const titleY = top + 44 * uk + settle * 18 * uk;
    ctx.save();
    ctx.globalAlpha *= 1 - settle * 0.6;
    ctx.fillStyle = PAL.uiGold;
    ctx.shadowColor = PAL.cardGlow;
    ctx.shadowBlur = 26 * uk;
    ctx.font = `800 ${Math.round(58 * uk)}px system-ui, sans-serif`;
    ctx.fillText(`${say('ui.world')} ${STAGE.world}-${STAGE.stage}`, vw / 2, titleY);
    ctx.restore();

    // A rule under it, drawn out from the middle.
    const ruleW = Math.min(vw * 0.6, 420 * uk) * (1 - settle);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(vw / 2 - ruleW / 2, titleY + 14 * uk, ruleW, Math.max(1, u));

    ctx.font = `600 ${Math.round(24 * uk)}px system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.fillText(say(STAGE.name), vw / 2, titleY + 52 * uk);

    // Maisie, breathing rather than frozen: the card holds for two seconds and
    // a still sprite for two seconds is a crash.
    const cy = top + COL * uk;           // her feet, at the foot of the column
    const ih = 170 * uk;   // she is the picture, not a footnote
    const row = S && S.row('axi', 'idle');
    let iw = 0;
    if (row && row.length) {
      const i = Math.floor(age / 160) % row.length;
      const f = row[i];
      iw = ih * (f[2] / f[3]);
      const rise = clamp((CARD_MS * 0.5 - age) / (CARD_MS * 0.5), 0, 1);
      ctx.save();
      ctx.globalAlpha *= 1 - rise * 0.7;
      ctx.drawImage(S.img, f[0], f[1], f[2], f[3],
                    vw / 2 - iw / 2 - 34 * uk, cy - ih + rise * 14 * uk, iw, ih);
      ctx.restore();
    }
    ctx.font = `800 ${Math.round(38 * uk)}px system-ui, sans-serif`;
    ctx.fillStyle = a.lives <= 1 ? PAL.uiWarn : PAL.uiText;
    ctx.textAlign = 'left';
    ctx.fillText('\u00d7 ' + a.lives, vw / 2 + iw / 2 - 22 * uk, cy - ih * 0.30);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  drawHud(ctx, now) {
    const a = this.axi, lv = this.level, S = this.sprites;
    const u = this.ui;
    const x = this.safe.left + C.margin, y = this.safe.top + C.margin;
    const H = 38 * u;
    ctx.textAlign = 'left';
    ctx.fillStyle = PAL.uiPanel;
    ctx.beginPath(); ctx.roundRect(x - 10 * u, y - 8 * u, 268 * u, H, H / 2); ctx.fill();

    // Lives, as Maisie herself. A number beside a face is readable at arm's length
    // in sunlight in a way a bare digit is not.
    let cx = x + 4 * u;
    if (S) {
      const f = S.row('axi', 'idle')[0];
      if (f) {
        const ih = 26 * u, iw = ih * (f[2] / f[3]);
        ctx.drawImage(S.img, f[0], f[1], f[2], f[3], cx - 2 * u, y - 2 * u, iw, ih);
        cx += iw + u;
      }
    }
    ctx.font = `800 ${19 * u}px system-ui, sans-serif`;
    ctx.fillStyle = a.lives <= 1 ? PAL.uiWarn : PAL.uiText;
    ctx.fillText('\u00d7' + a.lives, cx, y + 20 * u);
    cx += 34 * u;

    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(cx - 6 * u, y + 2 * u, 1.5 * u, 18 * u);

    const dewR = 8 * u;
    const grd = ctx.createRadialGradient(cx + 4 * u, y + 8 * u, u, cx + 6 * u, y + 11 * u, dewR);
    grd.addColorStop(0, PAL.dewCore); grd.addColorStop(0.45, PAL.dew); grd.addColorStop(1, PAL.water);
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(cx + 6 * u, y + 11 * u, dewR, 0, 7); ctx.fill();
    ctx.strokeStyle = PAL.dewRim; ctx.lineWidth = 1.6 * u;
    ctx.beginPath(); ctx.arc(cx + 6 * u, y + 11 * u, dewR, 0, 7); ctx.stroke();
    ctx.fillStyle = PAL.uiText;
    ctx.font = `700 ${17 * u}px system-ui, sans-serif`;
    ctx.fillText(String(a.dew).padStart(2, '0'), cx + 19 * u, y + 18 * u);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = `600 ${11 * u}px system-ui, sans-serif`;
    ctx.fillText('/' + T.dewPerLife, cx + 42 * u, y + 18 * u);
    cx += 66 * u;

    // The Moon Pearl, drawn as the Moon Pearl. The counter used to be a pale
    // circle while the thing it counts has been the crystal from the atlas
    // for some time, so the one number on the HUD nobody could name was the
    // one whose icon was of something that is not in the game.
    const gem = S && S.tile('gem');
    if (gem) {
      const gh = 23 * u, gw = gh * (gem[2] / gem[3]);
      S.blit(ctx, 'gem', cx + 6 * u - gw / 2, y + 11 * u - gh / 2, gw, gh);
    } else {
      ctx.fillStyle = PAL.pearl;
      ctx.beginPath(); ctx.arc(cx + 6 * u, y + 11 * u, 8 * u, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(90,70,10,0.5)'; ctx.lineWidth = 1.4 * u;
      ctx.beginPath(); ctx.arc(cx + 6 * u, y + 11 * u, 8 * u, 0, 7); ctx.stroke();
    }
    ctx.fillStyle = PAL.uiText;
    ctx.fillText(`${a.pearls}/${lv.totalPearls}`, cx + 19 * u, y + 18 * u);

    // The frame counter is a tool, and it was on screen in every screenshot
    // anyone has ever taken of this game. `?debug` brings it back.
    if (DEBUG) {
      ctx.fillStyle = PAL.uiDim;
      ctx.font = `500 ${11 * u}px system-ui, sans-serif`;
      const lat = this.input.latency;
      ctx.fillText(`${Math.round(this.fps)}fps ${lat === null ? '' : lat.toFixed(0) + 'ms'}`,
                   x - 4 * u, y + H + 6 * u);
    }

    // The pause button, in the empty end of the counters' own pill: part of
    // the HUD rather than one more thing floating over the stage, and up in
    // the corner where no thumb is working the stick or the jump.
    this.input.pauseRect = null;
    if (!a.won && !this.paused) {
      const ps = H;
      const px = x - 10 * u + 268 * u - ps - 4 * u, py = y - 8 * u;
      this.input.pauseRect = { x: px, y: py, w: ps, h: ps };
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(px - 2 * u, y + 2 * u, 1.5 * u, 18 * u);
      ctx.fillStyle = PAL.uiText;
      const bw = ps * 0.13, bh = ps * 0.42, gap = ps * 0.11;
      ctx.beginPath();
      ctx.roundRect(px + ps / 2 - gap / 2 - bw, py + (ps - bh) / 2, bw, bh, bw * 0.35);
      ctx.roundRect(px + ps / 2 + gap / 2, py + (ps - bh) / 2, bw, bh, bw * 0.35);
      ctx.fill();
    }

    if (this.chainAt && now - this.chainAt < 900) {
      const t = (now - this.chainAt) / 900;
      ctx.globalAlpha = 1 - t;
      ctx.textAlign = 'center';
      ctx.fillStyle = PAL.uiGold;
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.fillText(say('ui.chain') + ' \u00d7' + this.chainShown, this.vw / 2, this.vh * 0.38 - t * 24);
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }

    // In his mouth: the one prompt in the game that asks for something the
    // player would not work out on their own. It is big, it pulses, and it
    // carries a bar, because a bar is the only way to tell a child that the
    // mashing is doing something before it has finished doing it.
    const kb = this.boss;
    if (kb && this.axi.eaten && !this.kingScene) {
      const beat = 1 + Math.sin(now / 90) * 0.06;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = PAL.uiGold;
      ctx.font = `800 ${Math.round(26 * beat)}px system-ui, sans-serif`;
      ctx.fillText(say('ui.mash', { a: this.mashLabel() }), this.vw / 2, this.vh * 0.26);
      const bw = Math.min(260, this.vw * 0.5), bh = 14;
      const bx = (this.vw - bw) / 2, by = this.vh * 0.26 + 14;
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = PAL.uiGold;
      ctx.fillRect(bx + 2, by + 2, (bw - 4) * Math.min(1, kb.mash), bh - 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.restore();
      ctx.textAlign = 'left';
    }

    // A short line for something the stage did on its own. The player did not
    // ask for it and would otherwise only see an enemy appear out of nowhere.
    if (this.noteAt && now - this.noteAt < 1600) {
      const t = (now - this.noteAt) / 1600;
      ctx.globalAlpha = Math.min(1, 2.2 * (1 - t));
      ctx.textAlign = 'center';
      ctx.fillStyle = PAL.uiGold;
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.fillText(this.note, this.vw / 2, this.vh * 0.30 - t * 10);
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }

    if (this.oneUpAt && now - this.oneUpAt < 1400) {
      const t = (now - this.oneUpAt) / 1400;
      ctx.globalAlpha = 1 - t;
      ctx.textAlign = 'center';
      ctx.fillStyle = PAL.uiGold;
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.fillText(say('ui.oneUp'), this.vw / 2, this.vh * 0.32 - t * 30);
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }

    if (this.gameOverAt) this.drawGameOver(ctx, now);

    if (a.won && this.bonus) this.drawBonus(ctx, now);
    else if (a.won && !this.bonusDue()) {
      ctx.fillStyle = PAL.uiPanelSolid;
      ctx.fillRect(0, 0, this.vw, this.vh);
      ctx.textAlign = 'center'; ctx.fillStyle = PAL.uiText;
      ctx.font = '700 34px system-ui, sans-serif';
      ctx.fillText(say('ui.shrine'), this.vw / 2, this.vh / 2 - 10);
      ctx.font = '500 17px system-ui, sans-serif';
      ctx.fillText(`${a.dew} ${say('ui.dewdrops')}   ${a.pearls}/${lv.totalPearls} ` +
                   `${say('ui.pearls')}   ${a.deaths} ${say('ui.deaths')}`,
                   this.vw / 2, this.vh / 2 + 24);
      ctx.fillText(say('ui.again'), this.vw / 2, this.vh / 2 + 52);
    }
  }
}

/** Which grass tile a surface cell draws.
 *
 * One place, so the renderer and anything that needs to know where the grass
 * actually begins in that column cannot drift apart.
 *
 * The three variants this used to pick from did not agree about where their
 * grass starts: 'ground' is solid almost from its top row, the other two only
 * an eighth of a tile down. Sprinkling them along a surface therefore drew a
 * grass line that jumped up and down by a tenth of a tile from column to
 * column, and anything standing on it -- Maisie included -- appeared to bob as
 * it ran, because the ground under it was moving rather than she was.
 *
 * These three agree to within about a pixel, so the surface is level and
 * everything planted on it can sink by one measurement.
 */
function grassTileAt(x, y) {
  const r = hash(x * 3 + y);
  return r < 0.2 ? 'ground_flower' : r < 0.6 ? 'ground_alt' : 'ground_grass';
}

// A mossy bank is the one piece of decor you can stand on, so its art and its
// collision have to agree about where its top is.
//
// Only the bottom of the sprite is mound; the flower and its leaves are the
// rest. Measured off the tile by colour -- the flower is the only pink in it --
// the earth and moss start about 31% of the way up from the bottom. So the
// whole sprite is scaled until that 31% is exactly one tile, the perch goes one
// tile above the ground, and Maisie lands on the moss rather than on the flower.
// Sized any other way she stands on air above the petals, which is exactly what
// the first version did.
//
// MEASURED FROM THE ART at load, not written down once. The first version
// hardcoded 0.306 and "its crop is 178x196"; the bank was later redrawn with
// half of it mound instead of a third, the game went on scaling it for the old
// proportions, and Maisie stood buried to her knees in it. `inset` is how far
// DOWN the tile its art becomes solid, so the mound is whatever is left below.
let BANK_MOUND = 0.306;                         // of the sprite's height
let BANK_TILES = 1 / BANK_MOUND;                // so the mound is one tile
let BANK_W = BANK_TILES * 178 / 196;
let BANK_CELLS = Math.round(BANK_W);

function measureBank(sprites) {
  const f = sprites && sprites.tile('bank');
  if (!f || !f[3]) return;
  BANK_MOUND = Math.min(0.9, Math.max(0.1, 1 - (f[4] || 0)));
  BANK_TILES = 1 / BANK_MOUND;
  BANK_W = BANK_TILES * (f[2] / f[3]);
  BANK_CELLS = Math.max(1, Math.round(BANK_W));
}

// The goal flag, as fractions of its own 159x242 crop, measured off the art.
//
// It is one picture of a pole with a pennant near the top, which is why the
// flag used to hang up there for ever: there was nothing to bring down. Cutting
// it into parts at draw time gives Mario's flag without re-cutting the atlas --
// the pennant hangs to the right of the pole, so a rectangle separates them.
const ANIM = {
  idle:   { row: 'idle',   fps: 6,  loop: true },
  // Maisie's run is ten frames now, so the rate rises with the count to
  // keep her legs moving at the pace they did at six.
  run:    { row: 'run',    fps: 23, loop: true },
  jump:   { row: 'jump',   fps: 12, loop: false },
  fall:   { row: 'fall',   fps: 8,  loop: false },
  land:   { row: 'land',   fps: 18, loop: false },
  hurt:   { row: 'hurt',   fps: 10, loop: false },
  defeat: { row: 'defeat', fps: 8,  loop: false },
  swim:   { row: 'swim',   fps: 10, loop: true },
  climb:  { row: 'climb',  fps: 8,  loop: true },
  // A crawl, so it loops -- and slowly, because she is dragging herself. It
  // is frozen on frame one when she is ducking on the spot, in drawAxi:
  // legs cycling under a body that is not going anywhere is a treadmill.
  duck:   { row: 'duck',   fps: 8,  loop: true },
};

/** Which atlas this screen can actually use.
 *
 * The camera shows nine tiles of height whatever the screen is, so how much
 * detail a tile needs is decided by the viewport and nothing else: about 89
 * device pixels on a phone in landscape, 240 on a fullscreen laptop, 640 on a
 * 5K desktop. Seven times the range, and the desktop sheet is 5500x10210 --
 * 56 megapixels, a QUARTER OF A GIGABYTE once a browser decodes it to RGBA.
 * A phone holds all of that to sample a fraction of it, and iOS answers by
 * subsampling or by decoding it again and again under memory pressure. The
 * game ran at eight frames a second on an iPhone 17 Pro, and was smooth in
 * the one place on 1-3 where the ground is off screen and few regions of the
 * sheet are touched per frame.
 *
 * So: measure what this screen will draw at, and take the sheet that suits it.
 * The small one is the same art at 0.4, which still leaves every row with more
 * detail than a phone can show -- and it downloads 1.9MB instead of 4.9MB,
 * which is the other thing a phone wanted.
 *
 * MEASURED, not sniffed for a user agent. An iPad and a small laptop window
 * want the same answer and say completely different things about themselves.
 * Decided once, at boot: swapping sheets on a rotate means loading a second
 * image mid-game, and a hitch is worse than a sharper sheet than you need.
 */
function atlasForThisScreen() {
  try {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    // The SHORT side, not the current height. The game is played in landscape
    // and the nine tiles are its height, so the short side is what they will
    // be measured against -- and a phone loaded upright reports a tall window
    // and would otherwise be handed the desktop sheet on the strength of a
    // rotation the player is about to undo.
    const shortSide = Math.min(window.innerWidth || 0, window.innerHeight || 0)
                      || window.innerHeight || 0;
    const perTile = (shortSide * dpr) / ROWS;
    return perTile <= SMALL_ATLAS_PER_TILE ? 'atlas-sm.json' : 'atlas.json';
  } catch { return 'atlas.json'; }
}

function loadImage(src) {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('could not load ' + src));
    i.src = src;
  });
}

// iOS ignores user-scalable=no, and a long press raises the selection loupe over
// anything it thinks is text. Blocking these is what makes the canvas behave
// like a game surface rather than a web page.
for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick',
                    'selectstart', 'contextmenu']) {
  document.addEventListener(type, e => e.preventDefault(), { passive: false });
}
document.addEventListener('touchmove', e => {
  if (e.touches.length > 1) e.preventDefault();
}, { passive: false });
window.addEventListener('touchstart', e => {
  if (e.target && e.target.id === 'game') e.preventDefault();
}, { passive: false });

// ------------------------------------------------------------------- boot ---
// Stamped by tools/build_web.py. The scripts are versioned through their own
// URLs, but the atlas is fetched BY NAME from in here, so without this it is
// the one thing a reload keeps serving from cache -- which is how a redrawn
// Sir Croaks turned up in the game still wearing his old art.
const BUILD = '7ce8ad8feb';
const V = BUILD ? '?v=' + BUILD : '';

Promise.all([
  fetch(START.url + V).then(r => { if (!r.ok) throw new Error(`level ${r.status}`); return r.text(); }),
  // Art is optional: a missing atlas leaves the game running on flat shapes
  // rather than showing nothing at all.
  // The atlas names its own image, because the format is the packer's choice:
  // WebP is four to five times smaller than PNG for art this painterly, and
  // drawImage does not care what decoded it.
  fetch(atlasForThisScreen() + V)
    .then(r => r.ok ? r.json() : null)
    .then(atlas => atlas
      ? loadImage((atlas.image || 'atlas.png') + V).then(img => new Sprites(atlas, img))
      : null)
    .catch(e => { console.warn('atlas unavailable:', e.message); return null; }),
])
  .then(([text, sprites]) => {
    const canvas = document.getElementById('game');
    // Before the level is parsed: the bank's collision cells are derived from
    // its art, and Level's constructor is what lays them down.
    measureBank(sprites);
    const level = new Level(text);
    if (DROP) {
      level.spawn = { x: clamp(DROP.x, 0.5, level.w - 0.5),
                      y: DROP.y === null ? level.spawn.y : clamp(DROP.y, 1, level.h) };
      console.info(`?x -- dropping in at ${level.spawn.x}, ${level.spawn.y}`);
    }
    const sound = new Sound();
    const music = new Music(sound);
    setLocale(detect());
    const game = new Game(canvas, level, sprites, sound);
    game.music = music;
    window.__axi = game;

    // Audio can only start inside a gesture, and the music needs the context to
    // exist before it can schedule anything, so both wake on the same touch.
    // Audio starts on the tap that leaves the title, which is the gesture the
    // browser wants anyway. These keep it alive if the page is resumed later.
    const wake = () => { if (game.phase !== 'title') { sound.start(); music.start(); } };
    for (const ev of ['pointerdown', 'keydown', 'touchend']) {
      window.addEventListener(ev, wake, { passive: true });
    }
    // No tap-to-restart. It dates from when there was one level and reaching
    // the shrine was the end of everything; now the shrine loads the next
    // stage, and a tap in the couple of seconds before it does -- the same tap
    // that closes the last line of dialogue -- restarted the stage you had just
    // finished. R still reloads, for building levels.
    window.addEventListener('keydown', e => {
      // While the panel is up it owns the keyboard, or R would restart a
      // stage behind it and space would start the game underneath it.
      if ((game.phase === 'title' || game.paused) && game.title.settingsOpen) {
        e.preventDefault();
        game.settingsKey(e.code);
        return;
      }
      if (e.code === 'KeyS' && game.phase === 'title') {
        game.title.settingsOpen = true; game.title.pick = 0;
        return;
      }
      // Escape and P pause, which puts the settings up over the stage; QUIT
      // on that menu is the way back to the title. The panel owns both keys
      // ahead of this and returned above, so the same key resumes.
      if (KEYS.pause.includes(e.code) && game.phase === 'play') {
        game.input.pauseAsked = true;
        return;
      }
      if (game.paused) return;
      if (KEYS.restart.includes(e.code) && !game.axi.won && !game.paused) game.restart();
      if (e.code === 'KeyL' && game.phase === 'title') game.cycleLanguage(e.shiftKey ? -1 : 1);
    });
    // Back/Select does the same on a pad, checked on the frame rather than on
    // an event because that is the only way a pad reports anything.
    // A phone call, a notification pulled down, the app switcher: the stage
    // should be waiting where it was, not a death later.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && !game.paused && game.canPause()) game.pause();
    });
    game.onFrame = () => { if (game.input.takePadRestart() && !game.axi.won) game.restart(); };
    document.getElementById('boot')?.remove();
  })
  .catch(err => {
    const boot = document.getElementById('boot');
    if (boot) boot.textContent = 'Could not load: ' + err.message;
  });
