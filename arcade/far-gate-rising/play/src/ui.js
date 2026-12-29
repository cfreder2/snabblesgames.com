// HUD, title and first-flight cards, dock, galaxy chart, the Rift, touch helm. DOM only; talks to
// the sim through `act`. Anything the sim may not export yet is read through the namespaces, so a
// missing name degrades a panel instead of breaking the module.
import * as D from './data.js';
import * as G from './galaxy.js';
import * as SIM from './sim.js';
import * as LORE from './lore.js';
import * as TALE from './story.js';
import * as GATE from './gate.js';
import { telemetry } from './telemetry.js';

const { SHIPS, OUTFITS, COMMODITIES, GOVS, LEGACY, PLAYER_SHIPS, ratingName, JUMP_FUEL } = D;
const RATINGS = D.RATINGS || [], ECON = D.ECON || {}, SHIP_TECH = D.SHIP_TECH || {}, OUTFIT_TECH = D.OUTFIT_TECH || {};
const { act, fmt, explored, cargoUsed, priceAt, derive, fits, safeLimit, planetById, jumpPoints } = SIM;
const STORY = SIM.STORY || [];   // a live binding: always the current galaxy's arc
const PIRACY = D.PIRACY || {}, LAW_GOVS = D.LAW_GOVS || [], HOME_K = D.HOME || {};   // round thirteen (docs/PIRACY.md): canisters, plunder, the pirate path
const WORLD = D.WORLD || {}, BAY_FAMILIES = D.BAY_FAMILIES || { turret: [], module: [] }, EVENTS = D.EVENTS || {}, STRINGS = D.STRINGS || {};
const hullRank = (t) => { try { if (act.hullRank) return act.hullRank(t); } catch (e) { /* older sim */ } return PLAYER_SHIPS.indexOf(t); };
const pips = (n, max) => `<span class="pips lv">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'f' : ''}"></i>`).join('')}</span>`;
const FACE0 = { 'mr. pell': 'cast_pell', 'bartender.fed': 'cast_pell', 'ma hobbs': 'cast_hobbs', 'bartender.reb': 'cast_hobbs', 'bartender.aur': 'cast_ilvane', 'bartender.pir': 'cast_cass', 'bartender.none': 'cast_dunmore', fence: 'cast_tallow', 'chief imber': 'cast_imber', engineer: 'cast_imber', lowry: 'cast_lowry', mate: 'cast_lowry', 'commander ysolde marr': 'cast_marr', handler: 'cast_marr', 'inspector odo prynne': 'cast_prynne', inspector: 'cast_prynne',
  'rival.sport': 'cast_rival_sport', 'rival.ledger': 'cast_rival_ledger', 'rival.showman': 'cast_rival_showman', 'rival.veteran': 'cast_rival_veteran', 'rival.friend': 'cast_rival_friend', 'rival.fatalist': 'cast_rival_fatalist' };
const FACE_CAST = 'cass corrow dray dunmore fallow hesk hobbs hythe ilvane imber lowry marr marrow mother_ash oriel orme orrin pell prynne quill rusk solenne sorn stang tallow vantis vask veyl voss wick'.split(' ');
const FACE_POOL = 'aur_courtier_1 aur_courtier_2 aur_officer_1 aur_officer_2 aur_officer_3 fed_customs_1 fed_customs_2 fed_patrol_1 fed_patrol_2 fed_patrol_3 none_merc_1 none_merc_2 none_trader_1 none_trader_2 none_trader_3 pir_captain_1 pir_captain_2 pir_captain_3 pir_low_1 pir_low_2 pir_low_3 pir_warlord_1 pir_warlord_2 reb_militia_1 reb_militia_2 reb_militia_3 reb_trader_1 reb_trader_2'.split(' ');
// Articles and possessives for any name put into a sentence: "an Aurelian Wasp", "a Kestrel",
// "the Colonies' anger", "Elaros the Jackal" (a name with an epithet takes no "the").
const VOWEL_SOUND = (w) => /^[aeiou]/i.test(w) ? !/^(one\b|once|uni|use|usu|uti|ure|eu|ewe|ubiq)/i.test(w) : /^(hour|honest|honou?r|heir)/i.test(w);
const an = (name) => (VOWEL_SOUND(String(name)) ? 'an ' : 'a ') + name;
const An = (name) => { const s = an(name); return s[0].toUpperCase() + s.slice(1); };
const poss = (name) => { const s = String(name); return /s$/i.test(s) ? s + '\'' : s + '\'s'; };
const theName = (name) => { const s = String(name || ''); return /^(the|a|an) /i.test(s) || / the [A-Z]/.test(s) ? s : 'the ' + s; };
const TheName = (name) => { const s = theName(name); return s[0].toUpperCase() + s.slice(1); };
// The same rules applied to text the sim, the story and the lore hand us, at the point it is shown
// (their templates put a bare "a" or "'s" before whatever name comes up). Also the game's own name
// for the gate: "the Rift" in old strings is the Far Gate on screen.
function gram(t) {
  let s = String(t == null ? '' : t);
  if (!s) return s;
  s = s.replace(/(^|[^\w'’<-])([Aa])(n?) ([A-Za-z][\w-]*)/g, (m, pre, a, n, w, off) => {
    if (w.length < 2) return m;
    if (a === 'A' && !n && off > 0 && !/(^|[.!?:"“(]\s*)$/.test(s.slice(Math.max(0, off - 3), off + pre.length))) return m;   // "Plan A is": only a sentence's own "A"
    const want = VOWEL_SOUND(w) ? 'an' : 'a', had = n ? 'an' : 'a';
    if (want === had || (had === 'an' && !/^[A-Z][a-z]/.test(w))) return m;   // towards "a" only before a name
    return pre + (a === 'A' ? want[0].toUpperCase() + want.slice(1) : want) + ' ' + w;
  });
  s = s.replace(/\b([A-Z]\w*s)(['’])s\b/g, '$1$2');                     // the Colonies's → the Colonies'
  s = s.replace(/\b([A-Z][a-z]{2,}) \1\b/g, '$1');                      // Aurelian Aurelian Wasp
  s = s.replace(/^([^:"“]{2,48}): \1: /, '$1: ');                       // Name: Name: "…"
  s = s.replace(/\b[Tt]he (?=[A-Z][a-z]+ the [A-Z][a-z]+)/g, '');       // the Elaros the Jackal → Elaros the Jackal
  s = s.replace(/\b([Tt])he the\b/g, '$1he');
  s = s.replace(/\b([Tt])he Rift\b/g, '$1he Far Gate').replace(/\bRifts crossed\b/g, 'Gates crossed');
  return s;
}
const ROLE_NAME = { defence: 'Defence wing', patrol: 'Patrol', militia: 'Militia', raider: 'Raider', hunter: 'Bounty hunter', convoy: 'Convoy', escort: 'Escort' };
const SPECIES_NAME = { insect: 'Insect', jelly: 'Jelly', lizard: 'Lizard', raptor: 'Raptor', avian: 'Avian', crust: 'Crust' };
// The player is the captain. When the captain is not at the controls, this flies the ship, within the standing orders.
const AI = 'Teller', AI_CAP = 'Teller';   // the ship's AI has a name
const MKN = ['', 'I', 'II', 'III'], bayThumb = (id) => `art/sprites/${id}.webp`;      // (.webp first; a page-wide handler in render.js falls back to the .png)

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (v, m) => Math.max(0, Math.min(100, (v / Math.max(1, m)) * 100));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const tkey = (t) => Math.round(t * 50);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const sprite = (k) => `art/sprites/ship_${k}.webp`;
const PREFS = 'ev-idle-ui-1', NEWFLAG = 'ev-idle-new';
const HELM_IDLE_MS = 50000;
// The card budget (until the sim sends fewer): a card of a kind already shown within CARD_REPEAT game
// seconds is not shown; Teller answers it by the standing orders and the log gets one quiet line for
// the run of them. Informational kinds are shown once in CARD_INFO. Story cards, choices only the
// captain can make, and anything while the captain has the helm are never held back.
const CARD_REPEAT = 8 * 60, CARD_INFO = 60 * 60;
const CARD_GATE = { rumour: 'info', fuel: 'info', tribute: 'repeat', inspect: 'repeat', surrender: 'repeat', side: 'repeat', favour: 'repeat', taunt: 'repeat', buyoff: 'repeat', raise: 'repeat', thanks: 'info', haggle: 'repeat', offer: 'repeat' };
const CARD_WORD = { rumour: 'couriers selling news', fuel: 'requests for fuel', tribute: 'toll demands', inspect: 'customs inspections', surrender: 'offers to surrender', side: 'calls to take a side', favour: 'favours asked', taunt: 'taunts', buyoff: 'offers to buy us off', raise: 'raised stakes', thanks: 'thanks from ships we helped', haggle: 'buyers to haggle with', offer: 'upgrade offers' };   // real milliseconds at the helm with no input before Teller takes it back

const I = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const IC = {
  chart: I('<circle cx="6" cy="7" r="2"/><circle cx="17" cy="5" r="2"/><circle cx="12" cy="18" r="2"/><path d="M8 7l7-1.6M7 8.8l4 7.4M16.2 6.9l-3.3 9.2"/>'),
  star: I('<path d="M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8z"/>'),
  sound: I('<path d="M4 9v6h4l5 4V5L8 9z"/><path class="wave" d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/>'),
  help: I('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 115 0c0 1.7-2.5 2-2.5 4"/><path d="M12 17v.2"/>'),
  cinema: I('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18M3 15h18" opacity=".55"/>'),
  full: I('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  menu: I('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  pause: I('<path d="M8 5v14M16 5v14"/>'),
  helm: I('<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.6"/><path d="M12 2.5v7.9M12 13.6v7.9M2.5 12h7.9M13.6 12h7.9"/>'),
  left: I('<path d="M15 5l-8 7 8 7"/>'), right: I('<path d="M9 5l8 7-8 7"/>'),
  thrust: I('<path d="M12 3l6.5 13h-13z"/><path d="M9.5 19l2.5 2.5 2.5-2.5"/>'),
  fire: I('<circle cx="12" cy="12" r="6"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>'),
  record: I('<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.500-7-10V6z"/><path d="M9 12l2.200 2.200L15.500 10"/>'),
  home: I('<path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/><path d="M10 19v-5h4v5"/>'),
  up: I('<path d="M12 20V6M6 11l6-6 6 6"/><path d="M5 20h14" opacity=".6"/>'),
  goal: I('<path d="M6 21V4"/><path d="M6 4h11l-2.5 4L17 12H6"/>'),
  anchor: I('<circle cx="12" cy="5" r="2"/><path d="M12 7v13M5 13a7 7 0 0014 0M8.5 10.5h7"/>'),
};

// ---------------------------------------------------------------- flavour (seeded, so it never changes)
const pick = (rng, a) => a[(rng() * a.length) | 0];
const KIND_GROUP = { weapon: 'Weapons', shield: 'Defence', armor: 'Defence', engine: 'Engines', cargo: 'Systems', fuel: 'Systems', util: 'Systems' };
const TEAM_NAME = { pirate: 'Pirate', trader: 'Merchant', fed: 'Federation patrol', aur: 'Aurelian patrol', reb: 'Colonies patrol' };
const DANGER_WORD = (d) => d < 0.15 ? 'Quiet' : d < 0.3 ? 'Patrolled' : d < 0.5 ? 'Risky' : d < 0.7 ? 'Dangerous' : 'Lawless';

const CARDS = {
  welcome: { t: 'The ship earns by itself', p: 'Teller, the ship\'s AI, flies and trades for you, and spends the profit on bigger ships and better guns. Each sale\'s profit shows under your credits. It keeps earning, more slowly, while you are away.' },
  upgrades: { t: 'You spend what it earns', p: 'Press <b>Upgrades</b> at the top to see what your credits can buy: a bigger ship, turrets, equipment. The number on the button is how many you can afford now. Each one says what it adds and where it is fitted.', spot: 'menubtns' },
  cards: { t: 'Cards with a timer are optional', p: 'Now and then a card appears here with a choice and a small timer: another ship hailing you, an upgrade you can afford. Press a button to choose. If you let the timer run out, Teller answers by your standing orders and nothing is lost.' },
};
// ---- progression stand-ins (?progpreview only; the sim's act.armoury / act.book replace them): docs/PROGRESSION.md §2-§4
const P_LINES = [['kinetic', 'Kinetic', 'hull-breakers, no ammo'], ['energy', 'Energy', 'shields, systems, accuracy'], ['ordnance', 'Ordnance', 'range, burst, ammo'], ['defence', 'Defence', 'point defence and denial'], ['support', 'Support', 'modules for any line']];
const P_MOUNT = { S: 'Small', M: 'Medium', H: 'Heavy', C: 'Capital' }, MOUNT_ORD = 'SMHC';
const SI_MOUNT = { wren: 'S', kestrel: 'S', mule: 'M', falcon: 'M', sentinel: 'H', bulwark: 'H', aegis: 'C', leviathan: 'C' };
const SI_ARM = [
  ['blaster', 'Blaster', 'kinetic', 'S', null, 'Federation', ['skiffs', 'darts'], [3000, 7500, 19000], [17, 26, 38], 'cheap, quick to track'],
  ['heavy', 'Heavy', 'kinetic', 'M', 'blaster', 'Federation', ['gunboats', 'marauders', 'haulers'], [20000, 50000, 125000], [45, 68, 101], 'the hull-breaker'],
  ['plasma', 'Plasma', 'kinetic', 'H', 'heavy', 'Kessin', ['cruisers', 'Tolm claws', 'packs bunched up'], [150000, 375000, 940000], [115, 173, 259], 'splash on the hit'],
  ['nova', 'Nova', 'kinetic', 'C', 'plasma', 'Aurelian', ['tyrants', 'warlords', 'the white hull'], [1.2e6, 3e6, 7.5e6], [300, 450, 675], 'the last word'],
  ['ion', 'Ion', 'energy', 'M', null, 'Oolan', ['Oolan shockers', 'jammers', 'fast runners'], [25000, 62000, 156000], [35, 53, 79], 'strips shields, knocks systems out'],
  ['beam', 'Beam', 'energy', 'M', 'ion', 'Aurelian', ['darts', 'gnats', 'Rhask hunters'], [70000, 175000, 440000], [75, 113, 169], 'never misses, short reach'],
  ['seeker', 'Seeker', 'ordnance', 'M', null, 'Rhask', ['minelayers', 'snipers', 'boarders'], [30000, 75000, 190000], [40, 60, 90], 'homing, outranges everything'],
  ['torpedo', 'Torpedo', 'ordnance', 'H', 'seeker', 'Tolm', ['carriers', 'cruisers', 'tyrants'], [200000, 500000, 1.25e6], [140, 210, 315], 'slow, splash, breaks big hulls'],
  ['flak', 'Flak', 'defence', 'S', null, 'Tolm', ['bombers', 'missile boats', 'gnat swarms'], [12000, 30000, 75000], [30, 45, 68], 'shoots down missiles and mines'],
  ['emp', 'EMP', 'defence', 'M', 'flak', 'Oolan', ['jammers', 'carrier waves', 'missile salvos'], [45000, 112500, 281000], null, 'strips shields in a ring'],
  ['drones', 'Drones', 'defence', 'H', 'emp', 'Kessin', ['bombers', 'missile boats', 'boarders'], [120000, 300000, 750000], null, 'a wing that intercepts missiles'],
  ['shield', 'Shield bay', 'support', 'S', null, 'Federation', [], [12000, 30000, 75000], null, 'sized to the mount it sits in'],
  ['cargo', 'Cargo bay', 'support', 'S', null, 'Independent', [], [9000, 22500, 56000], null, 'more hold'],
];
const SI_BOOK0 = [
  ['trader', 'Trader', [['ledger', 'Ledger', 1, 'Teller remembers every price seen and plans three-leg loops'], ['readBuyer', 'Read the Buyer', 1, 'Haggle cards show the buyer\'s true odds'], ['contracts', 'Contracts', 2, 'Each Known nation offers a standing contract at 1.3x'], ['bulk', 'Bulk Broker', 2, 'Big lots move prices half as much'], ['factor', 'Factor', 3, 'Hangar trade runs pay 2x'], ['prince', 'Merchant Prince', 4, 'Best price at Trusted ports, no haggle', 'freeTrader'], ['freeTrader', 'Free Trader', 4, 'Contraband is legal at Independent and pirate ports', 'prince']]],
  ['explorer', 'Explorer', [['longSight', 'Long Sight', 1, 'See crews in the next system before jumping'], ['pathfinder', 'Pathfinder', 1, 'Jumps burn a quarter less fuel'], ['deepCharts', 'Deep Charts', 2, 'Survey data never spoils'], ['surveyWing', 'Survey Wing', 2, 'Survey two bodies at once'], ['salvor', 'Salvor', 3, 'Twice the finds'], ['cartographer', 'Cartographer', 4, 'A first discovery pays 3x', 'wreckDiver'], ['wreckDiver', 'Wreck Diver', 4, 'One find in four is a Mk II fitting', 'cartographer']]],
  ['hunter', 'Hunter', [['proving', 'Proving Ground', 1, 'Proof counts double'], ['killOrder', 'Kill Order', 1, 'Teller shoots the counter first'], ['markedPrey', 'Marked Prey', 2, 'Named killers pay 1.5x'], ['boarding', 'Boarding Master', 2, '+15% capture, boarding in half the time'], ['pursuit', 'Pursuit', 3, 'A crew\'s breakaway is halved'], ['privateer', 'Privateer', 4, 'Pirate kills count double toward standing', 'duellist'], ['duellist', 'Duellist', 4, 'Duels pay 2x', 'privateer']]],
  ['command', 'Command', [['second', 'Second in Command', 1, '+1 escort slot'], ['hangarMaster', 'Hangar Master', 1, '+1 berth; stored ships keep their fittings'], ['wing', 'Wing Doctrine', 2, 'Escorts take your target'], ['quartermaster', 'Quartermaster', 2, 'Escort wages and refits -30%'], ['convoy', 'Convoy Captain', 3, 'Convoys pay 1.5x'], ['admiral', 'Admiral', 4, 'A fleet of five', 'loneWolf'], ['loneWolf', 'Lone Wolf', 4, 'No escorts; the flagship fights as if 25% bigger', 'admiral']]],
  ['teller', 'Teller', [['allowance', 'Allowance', 1, 'Teller may fit the plan up to a share of income'], ['counsel', 'Standing Counsel', 1, 'After three identical answers Teller offers an order'], ['nightWatch', 'Night Watch', 2, 'Away pays 60% instead of 50%'], ['loadouts', 'Loadouts', 2, 'Two saved bay loadouts'], ['tactician', 'Tactician', 3, 'Teller fights to its counters'], ['trustedHand', 'Trusted Hand', 4, 'Helm bonuses at half strength always', 'captainsHand'], ['captainsHand', 'Captain\'s Hand', 4, 'Helm bonuses doubled', 'trustedHand']]],
];
// (round 28) the Book's nodes come from data.js, so their words and stats cannot drift from the sim's
const SI_BOOK = D.BOOK && D.BOOK.nodes && D.BOOK.branches ? Object.entries(D.BOOK.branches).map(([bid, name]) => [bid, name, Object.entries(D.BOOK.nodes).filter(([, N]) => N.branch === bid).map(([id, N]) => [id, N.name, N.tier, N.desc, N.pair])]) : SI_BOOK0;
const STAT_WORDS = { cargo: 'cargo', shield: 'shield', hull: 'hull', speed: 'speed', dmg: 'damage', turn: 'turning', fuel: 'fuel' };
const bookStat = (id) => { const N = D.BOOK && D.BOOK.nodes && D.BOOK.nodes[id]; return N && N.stat ? Object.entries(N.stat).map(([k, v]) => `+${Math.round(v * 100)}% ${STAT_WORDS[k] || k}`).join(', ') : ''; };
const TOUCH_KEYS = ['left', 'right', 'up', 'down', 'fire', 'boost', 'land', 'jump'];

function loadPrefs() { try { return JSON.parse(localStorage.getItem(PREFS)) || {}; } catch (e) { return {}; } }

export class UI {
  constructor(S, hooks) {
    this.S = S; this.hooks = hooks; this.cache = {}; this.tab = 'trade'; this.last = 1;
    this.map = { hover: null, sel: null }; this.prefs = loadPrefs(); this.prefs.intro = this.prefs.intro || {};
    this.dockKey = null; this.dockOpen = false; this.dockNames = {}; this.manualAt = -1e9; this.dockAt = -1e9; this.pre = null;
    this.comms = []; this.commId = 0; this.recTab = 'standing'; this.toasts = []; this.coachQ = []; this.coachCur = null; this.tkeys = {}; this.titleOn = true; this.msgAt = 0; this.hintAt = -1e9; this.helmInputAt = performance.now(); this.helmIdleMs = HELM_IDLE_MS;
    this.uiLog = []; this.logShow = new WeakSet(); this.logNote = new WeakMap();   // notes on the ship's log (canisters, fittings): the sim's log stays the record
    this.touch = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches); this.lastPointer = this.touch ? 'touch' : 'mouse';
    this.layout(); this.bind(); this.buildTouch(); this.snapMilestones(); this.faces = null; this.loadFaces();
  }
  get R() { return this.hooks.R || (window.__ev && window.__ev.R) || null; }
  setState(S) { this.S = S; this.cache = {}; this.snapMilestones(); this.mapSig = null; }
  savePrefs() { try { localStorage.setItem(PREFS, JSON.stringify(this.prefs)); } catch (e) { /* private mode */ } }

  // Replace a panel's markup only when it changed, never under a finger or a pressed mouse button
  // (the click would be lost), and give keyboard focus back to the same control afterwards.
  put(id, html) {
    if (this.cache[id] === html) return;
    const el = $(id); if (!el) return;
    if (this.press && el.contains(this.press)) return;
    const f = document.activeElement, had = f && f !== document.body && el.contains(f) ? [f.dataset.act, f.dataset.v] : null;
    this.cache[id] = html; el.innerHTML = html;
    if (had && had[0]) { const n = [...el.querySelectorAll(`[data-act="${had[0]}"]`)].find(x => x.dataset.v === had[1]); if (n) n.focus({ preventScroll: true }); }
  }
  show(id, on) { const el = $(id); if (el.hidden === on) el.hidden = !on; }
  modalOpen() { return !!document.querySelector('.modal.show'); }
  closeModals() { this.clockHeld = false;
    this.progOpen = false; this.upOpen = false; this.homeOpen = false; this.sellAsk = null; this.renameId = null; this.shipInfo = null; document.querySelectorAll('.modal').forEach(m => m.classList.remove('show')); this.mapOpen = false; this.eraseAsk = false; $('tip').style.display = 'none'; document.body.classList.remove('legend'); }
  layout() {
    const w = innerWidth, h = innerHeight, b = document.body.classList;
    this.small = w <= 760 || h <= 500; this.wide = this.small && w > h; this.short = !this.small && h < 800; b.toggle('short', this.short);
    b.toggle('small', this.small); b.toggle('wide', this.wide);
    if (!this.small) b.remove('drawer');
    this.mapSig = null; this.cache = {};
  }

  // ------------------------------------------------------------ input
  bind() {
    addEventListener('resize', () => this.layout());
    document.addEventListener('pointerdown', (e) => { this.press = e.target; this.lastPointer = e.pointerType || 'mouse'; if (e.pointerType === 'touch') this.touch = true; $('tip').style.display = 'none'; }, true);
    const up = () => { this.press = null; };
    addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true); addEventListener('blur', () => { up(); this.clearTouchKeys(); });
    document.addEventListener('click', (ev) => {
      const el = ev.target.closest('[data-act]'); if (!el) return;
      if (el.tagName === 'A') ev.preventDefault();
      this.doAct(el.dataset.act, el.dataset.v, el);
    });
    document.querySelectorAll('.modal').forEach(m => {
      let downOn = null;
      m.addEventListener('pointerdown', e => { downOn = e.target; });
      m.addEventListener('click', e => { if (e.target === m && downOn === m && m.id !== 'welcomem') this.closeModals(); });
    });
    // tooltips for anything with data-tip (mouse only)
    document.addEventListener('mouseover', (e) => {
      if (this.lastPointer === 'touch') return;
      const el = e.target.closest && e.target.closest('[data-tip]'); if (!el) return;
      const tip = $('tip'); tip.innerHTML = el.dataset.tip; tip.style.display = 'block';
      const r = el.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = clamp(r.left + r.width / 2 - tw / 2, 8, innerWidth - tw - 8) + 'px';
      tip.style.top = (r.bottom + 8 + th > innerHeight ? r.top - th - 8 : r.bottom + 8) + 'px';
    });
    document.addEventListener('mouseout', (e) => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el && !el.contains(e.relatedTarget)) $('tip').style.display = 'none'; });
    // chart
    const cv = $('mapcv');
    cv.addEventListener('mousemove', e => { if (this.lastPointer === 'touch') return; this.map.hover = this.mapHit(e); this.mapTip(e); });
    cv.addEventListener('mouseleave', () => { this.map.hover = null; $('tip').style.display = 'none'; });
    cv.addEventListener('click', e => {
      const s = this.mapHit(e), S = this.S;
      if (this.lastPointer === 'touch') { this.map.sel = s; this.map.hover = s; this.cache.mapinfo = null; return; }
      this.map.sel = s;
      if (s != null && s !== S.sysId && S.gal.systems[s].known) { act.plotCourse(S, s); this.cache.mapside = null; }
    });
    // hold to confirm: a press that has to be meant (the Rift)
    let hold = null;
    const endHold = () => { if (!hold) return; clearTimeout(hold.t); hold.el.classList.remove('holding'); hold = null; };
    const startHold = (el) => { endHold(); if (el.disabled) return; el.classList.add('holding'); hold = { el, t: setTimeout(() => { const a = el.dataset.hold; endHold(); if (a === 'ascend') this.ascend(); }, 1500) }; };
    document.addEventListener('pointerdown', (e) => { const el = e.target.closest && e.target.closest('[data-hold]'); if (el) startHold(el); });
    for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, endHold, true);
    document.addEventListener('pointerout', (e) => { if (hold && e.target === hold.el) endHold(); });
    document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && document.activeElement && document.activeElement.dataset && document.activeElement.dataset.hold) { e.preventDefault(); startHold(document.activeElement); } });
    document.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') endHold(); });
    document.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('[data-hold]')) e.preventDefault(); });
    // cinema: any movement offers the way out
    const wake = () => { if (!document.body.classList.contains('cinema')) return; const c = $('cineexit'); c.classList.add('show'); clearTimeout(this.cineT); this.cineT = setTimeout(() => c.classList.remove('show'), 2000); };
    addEventListener('mousemove', wake, { passive: true }); addEventListener('touchstart', wake, { passive: true }); addEventListener('pointerdown', wake, { passive: true });
    // fullscreen: hidden where the document cannot go fullscreen (iPhone Safari) or already fills the screen (a home-screen app)
    document.body.classList.toggle('nofs', !this.fsOk()); { const fb = document.querySelector('#cineexit [data-act="fullscreen"]'); if (fb) fb.innerHTML = IC.full; }
    for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => document.body.classList.toggle('isfs', this.fsOn()));
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.clearTouchKeys(); this.helmAway('hidden'); } else if (this.helmBack && this.helmBack.why === 'hidden' && !this.helmBack.told) { this.helmBack.told = true; this.helmMsg(`You've stepped away. ${AI_CAP} has the helm.`, 'info'); this.msgAt = performance.now() + 7000; } });
    const touched = () => { this.helmInputAt = performance.now(); };
    for (const ev of ['keydown', 'pointerdown', 'touchstart', 'wheel']) addEventListener(ev, touched, { capture: true, passive: true });
  }
  // Nobody at the controls: the helm goes back to Teller, so a captain who walks away still earns.
  // After HELM_IDLE_MS without a key, a click or a touch, at once when the tab is hidden, and on a welcome back.
  helmAway(why) {
    const S = this.S; if (!S || !S.manual) return false;
    act.release(S); this.clearTouchKeys(); if (S.keys) for (const k of Object.keys(S.keys)) S.keys[k] = false;
    this.helmMsg(`You've stepped away. ${AI_CAP} has the helm.`, 'info'); this.msgAt = performance.now() + 7000; this.helmBack = { why, at: performance.now() };
    return true;
  }
  helmIdleTick(S) {
    const now = performance.now();
    if (!S.manual) { this.helmWas = false; return; }
    if (!this.helmWas) { this.helmWas = true; this.helmInputAt = now; if (now - (this.dockedAt || -1e9) < 2500 && !this.titleOn) this.helmMsg('Launched. You have the helm, Captain.', 'info'); }   // the clock starts when the helm is taken (round 28: the helm comes back at launch after a landing by hand)
    if (this.anyTouchKey) this.helmInputAt = now;                       // a thumb held on a touch key is input
    if (this.titleOn || (this.R && (this.R.death || this.R.cross))) { this.helmInputAt = now; return; }
    if (now - this.helmInputAt > this.helmIdleMs) this.helmAway('idle');
  }

  doAct(a, v, el) {
    const S = this.S;
    switch (a) {
      case 'speed': S.speed = +v; S.paused = false; break;
      case 'speedCycle': { const sp = [1, 2, 4, 8, 16].filter(x => x <= act.maxSpeed(S)); S.speed = sp[(sp.indexOf(S.speed) + 1) % sp.length] || 1; S.paused = false; break; }
      case 'pause': S.paused = !S.paused; break;
      case 'policy': this.setOrder('order', v); break;
      case 'nerve': if (act.setNerve && act.setNerve(S, v)) { if (!this.prefs.nerveSeen) { this.prefs.nerveSeen = 1; this.savePrefs(); this.helmMsg('This sets how much risk Teller takes in a fight. Bolder earns more and loses ships more often.', 'info'); } } break;
      case 'orders': this.openOrders(); break;
      case 'home': this.openHome(); break;
      case 'homeCourse': case 'homeMove': case 'homeUp': case 'shipTake': case 'shipJob': case 'shipSell': case 'shipRename': case 'shipRenameOk': this.homeAct(a, v, el ? el.dataset.x : ''); break;
      case 'upBuyKeep': case 'upBuyTrade': if (this.upgradeBuy(v, { tradeIn: a === 'upBuyTrade' })) this.offerNo = v; if (this.upOpen) this.renderUpgrades(); break;
      case 'whTake': case 'whSell': case 'whStore': this.homeAct(a, v, el ? el.dataset.x : ''); break;
      case 'so': this.setOrder(v, el ? el.dataset.x : ''); this.renderOrders(); break;
      case 'gear': this.useGear(v); break;
      case 'demand': this.demandSel(); break;
      case 'yardNext': { let ok = false; try { ok = act.buyYardWork(S, v); } catch (e) { ok = false; } if (!ok) this.helmMsg(S.mode === 'docked' && S.dockedAt && S.dockedAt.services && S.dockedAt.services.ship ? 'That shipyard upgrade cannot be done just now.' : 'The next level of a shipyard upgrade is done at a shipyard: dock at one.'); this.upMemo = null; this.cache.upbox = null; if (this.upOpen) this.renderUpgrades(); break; }
      case 'standingGo': { const h = this.pcall('standingHow', v || 'aur'); let sys = null; if (h && h.sys) sys = S.gal.systems.find(x => x.name === h.sys); if (sys) { act.plotCourse(S, sys.id); this.helmMsg(`Course set for ${esc(sys.name)}${h.port ? `, for ${esc(h.port)}` : ''}.`, 'info'); this.closeModals(); } else this.helmMsg('No charted port of theirs to set a course for yet.'); break; }
      case 'saveExport': this.saveExport(); break;
      case 'saveImport': this.saveBox = { mode: 'import' }; this.renderHelp(); break;
      case 'saveCheck': this.saveCheck((($('savecode') || {}).value) || ''); break;
      case 'saveLoad': this.saveLoad(); break;
      case 'saveCancel': this.saveBox = null; this.renderHelp(); break;
      case 'saveCopy': this.saveCopy(); break;
      case 'soRaidOk': this.prefs.raidOk = 1; this.savePrefs(); this.raidAsk = false; this.setOrder('raid', 'traders'); this.renderOrders(); break;
      case 'soRaidNo': this.raidAsk = false; this.renderOrders(); break;
      case 'peoples': this.recTab = 'peoples'; this.openRecord(); break;
      case 'soPreset': this.setPreset(v); this.renderOrders(); break;
      case 'taleGo': { let ok = false; try { ok = act.taleGo(S); } catch (e) { ok = false; } this.closeModals(); this.helmMsg(ok !== false ? 'Course set for the Far Gate.' : 'No route to the Far Gate from here.', ok !== false ? 'info' : ''); break; }
      case 'shipLift': case 'shipCarry': case 'shipFit': case 'fitMove': case 'flagRename': case 'flagRenameOk': this.homeAct(a, v, el ? el.dataset.x : ''); break;
      case 'prog': this.prefs.goalAsk = 1; this.savePrefs(); this.show('goalask', false); this.openProg(v || null); break;
      case 'progTab': this.progTab = v; this.cache.prog = null; this.renderProg(); break;
      case 'goalAdd': this.goalAdd(v); this.show('goalask', false); this.cache.prog = null; this.renderProg(); if (this.upOpen) { this.cache.upbox = null; this.renderUpgrades(); } break;
      case 'goalAskNo': this.prefs.goalAsk = 1; this.savePrefs(); this.show('goalask', false); break;
      case 'goalUp': case 'goalDown': this.goalMove(v, a === 'goalUp' ? -1 : 1); this.renderProg(); break;
      case 'goalDel': this.goalRemove(v); this.renderProg(); break;
      case 'bookLearn': case 'bookInk': this.bookCall(a === 'bookLearn' ? 'learn' : 'ink', v); this.renderProg(); if ($('riftm').classList.contains('show')) this.renderRift(); break;
      case 'bookRespec': this.bookCall('respec'); this.renderProg(); break;
      case 'bookUndo': this.bookCall('unlearn', v); this.renderProg(); break;
      case 'taleFine': { let ok = false; try { ok = act.taleFine ? act.taleFine(S, isNaN(+v) ? v : +v) : false; } catch (e) { ok = false; } if (!ok) this.helmMsg(esc(this.refusal('taleFine') || 'The fine could not be paid.')); this.cache.dockbody = null; this.cache.mapside = null; this.cache.mapinfo = null; this.mapSig = null; break; }
      case 'helm': if (S.manual) { act.release(S); this.clearTouchKeys(); this.helmMsg(`${AI_CAP} has the helm. It follows your standing orders.`, 'info'); } else if (S.mode === 'space') { act.takeHelm(S); this.closeDrawer(); this.helmMsg('You have the helm, Captain.', 'info'); } else this.helmMsg('Launch first: the helm is for open space.', 'info'); break;
      case 'launch': act.launchNow(S); this.dockOpen = false; break;
      case 'hold': act.toggleHold(S); if (S.auto.hold && S.mode === 'docked') S.hold = true; this.cache.dockhead = null; break;
      case 'striphold': S.hold = !S.hold; break;
      case 'openport': this.openPort(); break;
      case 'closeport': this.closePort(); break;
      case 'toggle': S.auto[v] = !S.auto[v]; if (SIM.updateGoal) try { SIM.updateGoal(S); } catch (e) { /* older sim */ } break;
      case 'tab': this.tab = v; this.cache.dockbody = null; $('dockbody').scrollTop = 0; break;
      case 'buyOutfit': act.buyOutfit(S, v); this.cache.dockbody = null; break;
      case 'sellOutfit': act.sellOutfit(S, v); this.cache.dockbody = null; break;
      case 'buyShip': { const lic = this.licence(S, v); if (lic) { this.helmMsg(`Not yet: the ${esc((SHIPS[v] || {}).name || 'ship')} needs ${esc(lic)}.`); break; } act.buyShip(S, v); this.cache.dockbody = null; break; }
      case 'baySlot': this.baySlot = +v; this.bayKind = null; this.cache.dockbody = null; break;
      case 'bayKind': this.bayKind = v; this.cache.dockbody = null; break;
      case 'fitBay': if (act.fitBay(S, this.baySlot, v)) { const nx = S.ship.bays.find(b => !b.id); if (nx && S.ship.bays[this.baySlot].id) { /* stay on the slot just filled */ } } this.cache.dockbody = null; break;
      case 'clearBay': act.clearBay(S, +v); this.cache.dockbody = null; break;
      case 'escortUp': if (act.upgradeEscort) act.upgradeEscort(S, +v); this.cache.dockbody = null; this.refreshRecord(); break;
      case 'haggle': { const pl0 = S.dockedAt, r = act.haggle ? act.haggle(S, v || 'press') : false; if (v === 'take') break; if (r !== false && pl0 && pl0.sourT > S.t && r < 0) { this.helmMsg(`He walks, and tells the exchange why: <b>−${fmt(-r)}</b>, and ${esc(pl0.name)} pays a tenth less for a while.`); this.cache.dockhead = null; break; } if (r !== false) this.helmMsg(r >= 0 ? `The buyer comes up: <b class="gold">+${fmt(r)}</b>` : `He walks away from the price: <b>−${fmt(-r)}</b>`, r >= 0 ? 'info' : ''); break; }
      case 'haggleNo': this.haggleHide = +v; break;
      case 'bribe': act.bribePort(S, +v); this.cache.dockbody = null; this.cache.dockhead = null; break;
      case 'pardon': if (!act.buyPardon(S, v)) this.flash(el, 'Not here'); this.cache.dockbody = null; this.refreshRecord(); break;
      case 'buyRound': act.buyRound(S); this.cache.dockbody = null; break;
      case 'hire': act.hire(S, v); this.cache.dockbody = null; break;
      case 'dismiss': act.dismiss(S, +v); this.cache.dockbody = null; this.refreshRecord(); break;
      case 'flagship': act.flagship(S, +v); this.cache.dockbody = null; this.refreshRecord(); break;
      case 'fleetOrder': act.fleetOrder(S, v); this.cache.dockbody = null; this.refreshRecord(); break;
      case 'fleetAttack': act.fleetAttack(S); break;
      case 'hail': { const h = S.hail; if (h) { const sp = this.speaker(S, h.ent, h.kind), nm = (h.speaker && h.speaker.name) || (h.ent && h.ent.name) || (h.kind === 'duel' && S.rival ? 'Your rival' : ''); const o = (h.options || []).find(x => String(x.id) === v); if (nm) this.meet(S, { id: sp.id || nm, name: nm, role: h.from && h.from !== nm ? h.from : '', gov: h.gov, key: this.faceKey(sp) }, `Hailed you; you answered: ${o ? o.label : v}`); } act.answerHail(S, v); break; }
      case 'distress': act.answerDistress(S); break;
      case 'distressNo': this.distressHide = +v; break;
      case 'auto': act.setAuto ? act.setAuto(S, v, !S.auto[v]) : (S.auto[v] = !S.auto[v]); break;
      case 'record': this.openRecord(); break;
      case 'upgrades': this.upOpen ? this.closeModals() : this.openUpgrades(); break;
      case 'upBuy': if (this.upgradeBuy(v)) { this.prefs.offerSeen = 1; this.savePrefs(); this.offerNo = v; } if (this.upOpen) this.renderUpgrades(); if ($('welcomem').classList.contains('show')) this.showWelcome(this.offline || { gain: 0, seconds: 0 }); break;
      case 'upCancel': try { if (act.cancelOrder(S, v) === false) this.helmMsg('That order cannot be cancelled just now.'); } catch (e) { /* ignore */ } this.upMemo = null; this.renderUpgrades(); break;
      case 'upAuto': this.setOrder('spend', this.aiBuys(S) ? 'upkeep' : 'upgrades'); this.renderUpgrades(); break;
      case 'offerLater': if (S.offer) this.offerNo = S.offer.key; this.show('offer', false); if (!this.prefs.offerSeen) { this.prefs.offerSeen = 1; this.savePrefs(); this.helmMsg('Nothing was bought. It waits in Upgrades.', 'info'); } break;
      case 'portTab': this.tab = v; this.openPort(); this.cache.dockbody = null; break;
      case 'autoOpen': this.autoOpen = !this.autoOpen; break;
      case 'jobsOpen': this.jobsOpen = !this.jobsOpen; break;
      case 'jobsAuto': { const on = v === '1'; this.pcall('setStanding', 'jobs', on); this.helmMsg(on ? `${AI_CAP} takes jobs again.` : `${AI_CAP} finishes the jobs it has and takes no new ones. Pick jobs at a bar yourself.`, 'info'); this.cache.missions = null; this.cache.orders = null; break; }
      case 'tribute': act.demandTribute(S, +v); this.closeModals(); break;
      case 'release': act.releaseTribute(S, +v); this.refreshRecord(); break;
      case 'blind': if (act.shortcut(S, +v)) this.closeModals(); break;
      case 'buyCargo': act.buyCargo(S, v, +el.dataset.n); this.cache.dockbody = null; break;
      case 'sellAll': act.sellAll(S); this.cache.dockbody = null; break;
      case 'accept': { const m = this.findMission(v); if (m) act.accept(S, m); this.cache.dockbody = null; break; }
      case 'abandon': { const m = S.missions.find(m => String(m.id) === v); if (m && !m.story) act.abandon(S, m); break; }
      case 'map': this.mapOpen ? this.closeModals() : this.openMap(); break;
      case 'legend': document.body.classList.toggle('legend'); break;
      case 'clearCourse': if (act.clearCourse) act.clearCourse(S); else S.course = null; this.cache.mapside = null; break;
      case 'plot': act.plotCourse(S, +v); this.map.sel = null; this.cache.mapinfo = null; this.cache.mapside = null; break;
      case 'unsel': this.map.sel = null; this.map.hover = null; this.cache.mapinfo = null; break;
      case 'rift': this.openRift(); break;
      case 'help': this.openHelp(); break;
      case 'audio': this.closeDrawer(); break;       // audio.js opens its own panel
      case 'close': this.closeModals(); break;
      case 'legacy': act.buyLegacy(S, v); this.renderRift(); break;
      case 'gatePick': if (this.gateCan(S, v)) (this.gatePicks || (this.gatePicks = [])).push(v); this.renderRift(); break;
      case 'gateUnpick': { const P = this.gatePicks || [], i = P.lastIndexOf(v); if (i >= 0) P.splice(i, 1); this.renderRift(); break; }
      case 'ascend': break;                       // held, not clicked: see bindHold
      case 'decide': this.answerDecision(v === '' ? null : v); break;
      case 'save': this.hooks.save(); if (el) { el.textContent = 'Saved'; setTimeout(() => { if (el.isConnected) el.textContent = 'Save now'; }, 1200); } break;
      case 'eraseAsk': this.eraseAsk = true; this.rerenderOpen(); break;
      case 'eraseNo': this.eraseAsk = false; this.rerenderOpen(); break;
      case 'reset': this.prefs.started = false; this.savePrefs(); try { sessionStorage.setItem(NEWFLAG, '1'); } catch (e) { /* ignore */ } this.hooks.reset(); break;
      case 'zoom': this.hooks.zoom(+v); break;
      case 'fullscreen': this.toggleFullscreen(); this.closeDrawer(); break;
      case 'cinema': this.toggleCinema(); break;
      case 'drawer': document.body.classList.toggle('drawer'); break;
      case 'titleGo': this.enter(v === 'new'); break;
      case 'titleAsk': this.titleAsk = v === '1'; this.renderTitle(); break;
      case 'titleErase': try { sessionStorage.setItem(NEWFLAG, '1'); } catch (e) { /* ignore */ } this.prefs.started = false; this.savePrefs(); this.hooks.reset(); break;
      case 'coachOk': this.coachDone(); break;
      case 'coachSkip': this.prefs.introOff = true; this.savePrefs(); this.coachQ = []; this.coachDone(); break;
      case 'telemetry': try { telemetry.setEnabled(!telemetry.enabled); } catch (e) { /* unavailable */ } this.renderHelp(); break;
      case 'replayIntro': this.prefs.introOff = false; this.prefs.intro = {}; this.savePrefs(); this.closeModals(); this.coach('welcome'); break;
      case 'toast': { const t = this.toasts.find(t => String(t.id) === v); if (t) { t.until = 0; if (t.act) this.doAct(t.act, t.v); } break; }
      case 'scene': this.openSceneFor(v); break;
      case 'sceneRead': this.openSceneFor(v); break;
      case 'sceneTold': this.openScene({ mode: 'told', act: +v }); break;
      case 'sceneText': { let o = {}; try { o = JSON.parse(v); } catch (e) { o = {}; } this.openScene({ mode: 'result', kick: o.kick, title: o.title, text: o.text }); break; }
      case 'sceneAccept': this.sceneAccept(v); break;
      case 'sceneDecline': this.sceneDecline(v); break;
      case 'recTab': this.recTab = v; this.renderRecord(); break;
      case 'epilogue': this.closeModals(); document.body.classList.add('crossing'); this.quiet(this.epilogueText(+v), `After the ${['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'][+v] || v + 'th'} crossing`, 60000, true, true); break;
      case 'quiet': this.quiet(''); break;
      case 'coachLater': this.coachLater(); break;
      case 'letterOk': this.show('letter', false); break;
    }
  }
  flash(el, text) { if (!el) return; const was = el.textContent; el.textContent = text; setTimeout(() => { if (el.isConnected) el.textContent = was; }, 1300); }
  refreshRecord() { if ($('recm') && $('recm').classList.contains('show')) this.renderRecord(); }
  // The sim's measured figures for this order, said plainly. They will be retuned; nothing here is fixed.
  nerveWords(n) {
    const x = n && n.expect; if (!x || !x.measured) return '';
    const inc = x.income, pay = inc == null ? '' : Math.abs(inc - 1) < 0.03 ? 'about the same income as Steady' : inc < 1 ? `about ${Math.round((1 - inc) * 100)}% less income than Steady` : `about ${Math.round((inc - 1) * 100)}% more income than Steady`;
    const loss = x.lossEveryH > 0 ? `a ship lost roughly every ${x.lossEveryH >= 10 ? Math.round(x.lossEveryH) : x.lossEveryH} hours` : 'no ship lost in the hours measured';
    const beat = x.beatingsPerH >= 0.15 ? `beaten about once every ${Math.max(1, Math.round(1 / x.beatingsPerH))} hours` : x.beatingsPerH > 0 ? 'seldom beaten' : '';
    const ord = { trader: 'trading', explorer: 'exploring', hunter: 'hunting' }[x.order] || 'these orders';
    return `<br><span style="color:#c5d3ea">Measured while ${ord}, for now: ${[n.id === 'steady' ? '' : pay, loss, beat].filter(Boolean).join(', ')}.</span>`;
  }
  shipName(S) { try { return (act.shipName && act.shipName(S)) || SHIPS[S.ship.type].name; } catch (e) { return SHIPS[S.ship.type].name; } }
  rerenderOpen() { if ($('riftm').classList.contains('show')) this.renderRift(); if ($('helpm').classList.contains('show')) this.renderHelp(); }
  closeDrawer() { document.body.classList.remove('drawer'); }
  findMission(id) { for (const k of Object.keys(this.S.boards)) { const m = this.S.boards[k].find(m => String(m.id) === id); if (m) return m; } return null; }
  toggleCinema() {
    const on = document.body.classList.toggle('cinema'); this.closeDrawer(); this.closeModals();
    const c = $('cineexit'); c.classList.toggle('show', on); clearTimeout(this.cineT); if (on) this.cineT = setTimeout(() => c.classList.remove('show'), 3200);
    this.capSig = null; if (!on) { const k = $('cinecap'); k.classList.remove('show'); }
  }
  // Fullscreen, where the browser can do it for the whole document (not iPhone Safari; not a home-screen app, which already fills the screen).
  fsOk() { if (this.fsOk_ == null) { const d = document, el = d.documentElement; let standalone = false; try { standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { /* old browser */ } this.fsOk_ = !standalone && !!(d.fullscreenEnabled || d.webkitFullscreenEnabled) && !!(el.requestFullscreen || el.webkitRequestFullscreen); } return this.fsOk_; }
  fsOn() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  toggleFullscreen() {
    if (!this.fsOk()) return false; const d = document, el = d.documentElement;
    try { const r = this.fsOn() ? (d.exitFullscreen || d.webkitExitFullscreen).call(d) : (el.requestFullscreen || el.webkitRequestFullscreen).call(el); if (r && r.catch) r.catch(() => { /* refused: not from a gesture */ }); } catch (e) { return false; }
    return true;
  }
  // Cinema hides every panel; while something is happening to the ship (a fight, a boarding, a tow, a backup call) one quiet line says what it is.
  cineCaption(S) {
    if (S.mode !== 'space' || !S.ship) return '';
    const nm = (e) => theName(e.name || ((e.rank || '') + ((SHIPS[e.type] || {}).name || 'ship'))), byId = (id) => S.ents.find(e => e.id === id);
    if (S.towed) return `In tow: ${S.towed.name || 'a Sirren flock'} is hauling her off`;
    if (S.boarding) { const t = byId(S.boarding.id); if (t && !t.dead) return `Boarding ${nm(t)} · ${Math.round(clamp(S.boarding.t / Math.max(0.1, S.boarding.total), 0, 1) * 100)}%`; }
    if (S.backup && S.backup.eta > S.t) { const c = S.backup.e; return `${c && !c.dead ? TheName(nm(c)) : 'They'} ${c && !c.dead ? 'is' : 'are'} calling for backup · ${Math.max(0, Math.round(S.backup.eta - S.t))} s`; }
    if (S.fight) {
      const foes = S.ents.filter(e => !e.dead && !e.disabled && !e.truce && (e.hostileP || e.team === 'pirate') && Math.hypot(e.x - S.ship.x, e.y - S.ship.y) < 3000); if (!foes.length) return '';
      const t = S.sel && foes.includes(S.sel) ? S.sel : foes.slice().sort((a, b) => (b.bounty || 0) - (a.bounty || 0))[0];
      return `Fighting ${nm(t)}${foes.length > 1 ? ` and ${plural(foes.length - 1, 'more')}` : ''}${t.bounty ? ` · bounty ${fmt(t.bounty)}` : ''}`;
    }
    return '';
  }
  cineTick(S) {
    const k = $('cinecap'); if (!k) return;
    const on = document.body.classList.contains('cinema') && !this.titleOn, txt = on ? this.cineCaption(S) : '';
    if (txt) { if (this.capSig !== txt) { this.capSig = txt; k.textContent = gram(txt); } k.hidden = false; k.classList.add('show'); }
    else if (k.classList.contains('show')) { k.classList.remove('show'); this.capSig = null; }
  }
  // The stats strip with real numbers (R4-20, R5-16): a big purse, a reserve, Stars and a long rating must not clip. Measured each time the strip or
  // the menu changes: first the menu's labels go (icons keep their tips), then the reserve (it is in the Credits tip), then the rating (in the ship card's
  // rank tip). On the phone the income moves under the credits instead of a column of its own.
  fitStrip() {
    const b = document.body, st = $('money'); if (!st) return; const C = ['snug1', 'snug2', 'snug3'];
    b.classList.remove(...C);
    const over = () => { const r = st.getBoundingClientRect(), edge = r.right - (parseFloat(getComputedStyle(st).paddingRight) || 0) + 1; return st.scrollWidth > st.clientWidth + 1 || [...st.querySelectorAll('.stat')].some(x => x.offsetWidth > 0 && (x.scrollWidth > x.clientWidth + 1 || x.getBoundingClientRect().right > edge)); };
    for (const c of (this.small ? C.slice(0, 1) : C)) { if (!over()) break; b.classList.add(c); }
  }
  // Called first by main's keydown. True means the key is spent.
  key(e, k) {
    const S = this.S;
    if (this.titleOn) {
      const help = $('helpm').classList.contains('show');
      if (k === '?') { if (!e.repeat) help ? this.closeModals() : this.openHelp(); return true; }
      if (k === 'Escape' && help) { this.closeModals(); return true; }
      if (k === 'Enter' && !e.repeat && !this.titleAsk && !help) this.enter(!this.returning);
      if (k === 'f' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { this.toggleFullscreen(); return true; }
      return k !== 'n' && k !== 'c';
    }
    if (k === 'Enter' && !e.repeat) { if ($('quiet').classList.contains('show') && $('quiet').classList.contains('click')) { this.quiet(''); return true; } if ($('welcomem').classList.contains('show')) { this.closeModals(); return true; } }
    if (k === '?') { if (!e.repeat) $('helpm').classList.contains('show') ? this.closeModals() : this.openHelp(); return true; }
    if (k === 'Escape') {
      this.closeDrawer();
      if (document.body.classList.contains('cinema')) { this.toggleCinema(); return true; }
      if (this.modalOpen()) { this.closeModals(); return true; }
      if (this.dockOpen) { this.closePort(); return true; }
      return false;
    }
    // 1 2 3: while a card with choices is on screen they answer it (and never change the speed); otherwise main.js sets the speed
    if (['1', '2', '3'].includes(k)) { const c = this.cardOnScreen(S); if (c) { const o = (c.h.options || [])[+k - 1]; if (o && !o.disabled && !e.repeat) this.doAct(c.kind === 'hail' ? 'hail' : 'decide', String(o.id)); return true; } }
    if (k === 'm' && !e.repeat) { this.doAct('map'); return true; }
    if (k === 'g' && !e.repeat && this.progOn()) { this.progOpen ? this.closeModals() : this.openProg('goals'); return true; }
    if (k === 'u' && !e.repeat && !S.manual) { this.doAct('upgrades'); return true; }
    if (k === 'r' && !e.repeat && !S.manual) { $('recm').classList.contains('show') ? this.closeModals() : this.openRecord(); return true; }
    if (k === 'c' && !e.repeat) { this.toggleCinema(); return true; }
    if (k === 'f' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { this.toggleFullscreen(); return true; }   // the letter F (the F1-F12 keys are never bound)
    if (this.modalOpen()) return false;
    if (e.repeat) return false;
    if (k === 'o' && S.mode === 'docked') { this.dockOpen ? this.closePort() : this.openPort(); return true; }
    if (k === 'h' && S.mode === 'space') { this.doAct('helm'); return true; }   // handing over is said aloud, whichever way it is done
    if (k === 'h' && S.mode !== 'space') { this.helmMsg('Launch first: the helm is for open space.', 'info'); return true; }
    if (S.mode === 'space') {
      if (S.manual) { if (k === 'l') this.helmCheck('land'); else if (k === 'j') this.helmCheck('jump'); else if ({ e: 1, x: 1, q: 1 }[k]) { this.useGear({ e: 'emp', x: 'mine', q: 'drones' }[k]); return true; } else if (k === 't') { this.demandSel(); return true; } }
      else if (k === 't' && this.markOf(S, S.sel)) { this.demandSel(); return true; }
      else if (['w', 'a', 's', 'd', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown', ' ', 'l', 'j'].includes(k) && performance.now() - this.hintAt > 4000) { this.hintAt = performance.now(); this.helmMsg('Teller has the helm. Press <kbd>H</kbd> to take it.', 'info'); }
    }
    return false;
  }

  // ---- The card budget (see CARD_GATE). 'show' or 'quiet'; a quiet card is counted, and the first of a
  // run writes one line to the log. key: the same thing offered again (an upgrade), for the hour rule.
  cardGate(S, kind, key, answer) {
    const Q = this.quietCards || (this.quietCards = { n: 0, by: {}, at: {}, keyAt: {}, line: {}, times: [] });
    if (act.cardBudget) {   // the sim budgets its cards now: only the same card again within two minutes is held back here
      if (key == null) return 'show'; const k = kind + ':' + key, last = Q.keyAt[k]; Q.keyAt[k] = S.t;
      if (last != null && S.t >= last && S.t - last < 120) { Q.n++; Q.by[kind] = (Q.by[kind] || 0) + 1; if (kind !== 'offer') Q.times.push(S.t); return 'quiet'; } return 'show';
    }
    const how = CARD_GATE[kind], t = S.t, ago = (x) => x == null || t < x ? Infinity : t - x;
    if (!how || S.manual) { Q.at[kind] = t; if (key != null) Q.keyAt[kind + ':' + key] = t; return 'show'; }
    // once the sim budgets its own cards (PROGRESSION.md §6.2) this is only a safety net: exact repeats within two minutes
    const simBudget = !!(act.cardBudget || D.CARD_BUDGET || WORLD.cardBudget), rep = simBudget ? 120 : CARD_REPEAT, info = simBudget ? 15 * 60 : CARD_INFO;
    const quiet = ago(Q.at[kind]) < (how === 'info' ? info : rep) || (key != null && ago(Q.keyAt[kind + ':' + key]) < info);
    if (!quiet) { Q.at[kind] = t; if (key != null) Q.keyAt[kind + ':' + key] = t; return 'show'; }
    Q.n++; Q.by[kind] = (Q.by[kind] || 0) + 1; if (kind !== 'offer') Q.times.push(t);
    if (ago(Q.line[kind]) >= CARD_REPEAT) { Q.line[kind] = t; const w = CARD_WORD[kind] || 'calls like that';
      const line = kind === 'offer' ? `Upgrades within reach wait in the store. ${AI_CAP} will not keep asking.` : `${AI_CAP} is answering ${w} by your standing orders for a while${answer ? ` ("${answer}")` : ''}.`;
      try { if (SIM.logMsg) SIM.logMsg(S, line, 'info'); } catch (e) { /* older sim */ } }
    return 'quiet';
  }
  // How many cards Teller answered by the standing orders in the last game hour (for the status line).
  quietCount(S) { if (act.cardBudget) { let b = null; try { b = act.cardBudget(S); } catch (e) { b = null; } return (b && b.held) || 0; }
    const Q = this.quietCards; if (!Q || !Q.times.length) return 0; while (Q.times.length && (S.t - Q.times[0] > CARD_INFO || S.t < Q.times[0])) Q.times.shift(); return Q.times.length; }
  gateHail(S, h) {
    if (h.raid && S.manual) return false;   // the captain's own demand: always in front of her
    if (act.cardBudget) { if (h.tale || h.wait) return false; if (this.cardGate(S, 'hail.' + (h.kind || ''), String(h.text || h.from || '')) !== 'quiet') return false; h.left = 0; return true; }
    if (h.tale || !CARD_GATE[h.kind]) { this.cardGate(S, h.kind || 'hail'); return false; }
    const auto = (h.options || []).find(o => o.id === h.auto);
    if (this.cardGate(S, h.kind, null, auto ? auto.label : '') !== 'quiet') return false;
    h.left = 0;   // the sim's own timeout answers it next tick, by the standing orders (hailAnswer), as when nobody looks
    return true;
  }
  // The hail or decision the player can see now: the slot's winner, shown, and not under a modal.
  cardOnScreen(S) {
    if (this.titleOn || (this.modalOpen() && !document.body.classList.contains('talefront'))) return null;
    const id = this.slotNow; if (id !== 'hail' && id !== 'decision') return null;
    const el = $(id); if (!el || el.hidden || el.classList.contains('wait')) return null;
    const h = id === 'hail' ? S.hail : this.decisionOf(S); return h && (h.options || []).length ? { kind: id, h } : null;
  }
  // ------------------------------------------------------------ title, intro, toasts
  boot({ hadSave = false, offline = null } = {}) {
    const S = this.S; this.offline = offline;
    let fresh = false; try { fresh = sessionStorage.getItem(NEWFLAG) === '1'; sessionStorage.removeItem(NEWFLAG); } catch (e) { /* ignore */ }
    this.returning = hadSave && (this.prefs.started || S.landings > 1 || S.t > 30);
    if (this.returning && !this.prefs.started) { this.prefs.started = true; if (this.prefs.introOff == null) this.prefs.introOff = true; this.savePrefs(); } // a captain from before the intro existed
    const skip = fresh || /[?&]play\b/.test(location.search);
    if (skip) { this.titleOn = true; this.enter(!this.returning, true); return; }
    S.hold = true; this.epi = '';
    $('title').classList.add('show'); this.renderTitle();
  }
  renderTitle() {
    const S = this.S, sh = S.ship;
    const cont = `<button class="gold" data-act="titleGo" data-v="continue">Continue<small>${esc(SHIPS[sh.type].name)} · ${fmt(S.credits)} credits · ${esc(S.gal.name)}</small></button>`;
    const fresh = `<button class="gold" data-act="titleGo" data-v="new">New captain</button>`;
    const btns = this.titleAsk
      ? `<div class="confirm" style="width:min(360px,100%)"><span>Erase this captain, the ${esc(SHIPS[sh.type].name)} and every Legacy Star?</span><span><button class="sm danger" data-act="titleErase">Erase and begin again</button> <button class="sm" data-act="titleAsk" data-v="0">Keep</button></span></div>`
      : this.returning ? cont + `<button data-act="titleAsk" data-v="1">New captain</button>` : fresh;
    $('titlein').innerHTML = `${this.fsOk() ? `<button class="tfs" data-act="fullscreen" aria-label="Fullscreen" title="Fullscreen (F)">${IC.full}</button>` : ''}<h1>FAR GATE<br>RISING</h1><div class="idle"><span>IDLE</span></div>
      <div class="tbtns">${btns}</div>
      <div class="foot">${this.small ? '' : '<kbd>Enter</kbd> begin · <kbd>?</kbd> help · <kbd>N</kbd> mute · <kbd>C</kbd> cinema' + (this.fsOk() ? ' · <kbd>F</kbd> fullscreen' : '')}${(() => { try { return telemetry && telemetry.enabled ? '<br><span style="opacity:.8">Anonymous play statistics are collected; turn off in Help.</span>' : ''; } catch (e) { return ''; } })()}</div>`;
  }
  enter(isNew, instant) {
    if (!this.titleOn) return;
    const S = this.S, t = $('title');
    this.titleOn = false; S.hold = false;
    if (instant) { document.body.classList.remove('title'); t.classList.remove('show'); }
    else { t.classList.add('out'); setTimeout(() => { document.body.classList.remove('title'); t.classList.remove('show', 'out'); }, 950); }   // the renderer holds its system card while body.title is set
    this.dockKey = null; this.snapMilestones();
    if (isNew) {
      // A new captain starts the way the players who stayed chose to play (itch telemetry, Dec 2026): at 4x, with Teller
      // buying bigger ships and upgrades. Without a goal nothing was ever bought, and most never found the speed buttons.
      S.speed = 4; S.paused = false;
      if (!this.goalsNow(S).length) this.goalAdd('ladder');
      // Smart defaults: Teller spends on upgrades and escorts, takes the work that brings fights and pay, answers distress
      // calls when safe, presses only eager buyers and judges a pirate's toll instead of always paying. In the sim this
      // gives more fights and kills and faster ships with fewer beatings (an hour, six seeds). Choices that are yours keep their timer.
      if (act.setStanding) for (const [k, v] of [['spend', 'upgrades'], ['fleet.hire', true], ['fleet.refit', true], ['fleet.dismiss', true], ['jobs.bounty', true], ['jobs.convoy', true], ['jobs.rescue', true], ['jobs.string', true], ['jobs.story', true], ['distress', 'safe'], ['haggle', 'eager'], ['hails.toll', 'judge']]) act.setStanding(S, k, v);
      if (S.mode === 'docked') { const hold = 4 * S.speed; S.ap.timer = Math.max(S.ap.timer, hold); S.portStay = { t0: S.t, secs: hold, work: 0, repair: 0 }; }   // about 4 real seconds at the first port
      this.prefs.started = true; this.savePrefs(); this.coach('welcome');
    }
    else if (this.offline) this.showWelcome(this.offline);
  }
  coach(id) {
    if (this.prefs.introOff || this.prefs.intro[id] || this.coachCur === id || this.coachQ.includes(id) || !CARDS[id]) return;
    this.coachQ.push(id);
  }
  coachDone() {
    if (this.coachCur) { this.prefs.intro[this.coachCur] = 1; this.savePrefs(); const c = CARDS[this.coachCur]; if (c && c.spot && $(c.spot)) $(c.spot).classList.remove('spot'); }
    this.coachCur = null; this.show('coach', false);
  }
  coachLater() { if (!this.coachCur) return; const c = CARDS[this.coachCur]; if (c && c.spot && $(c.spot)) $(c.spot).classList.remove('spot'); this.coachCur = null; this.show('coach', false); }
  coachTick(S) {
    if (this.coachCur && performance.now() - this.coachAt > 40000) this.coachDone();   // read or not, it has had its minute; Help replays them
    if (this.titleOn || this.prefs.introOff) return;
    if ((this.upCount || 0) > 0 || S.t > 240) this.coach('upgrades');
    if (this.prefs.intro.upgrades && (S.hail || this.offerUp || S.t > 420)) this.coach('cards');
    if (!this.coachCur && this.coachQ.length && !this.modalOpen()) {
      // a card about the dock or a fight is only worth showing while it is happening
      let id = this.coachQ.shift();
      this.coachAt = performance.now(); this.coachCur = id; const c = CARDS[id], n = Object.keys(this.prefs.intro).length + 1, N = Object.keys(CARDS).length;
      $('coach').innerHTML = `<small>First flight · ${Math.min(n, N)} of ${N}</small><b class="t">${c.t}</b><p>${c.p}</p>
        <div class="row"><button class="link" data-act="coachSkip">Skip the introduction</button><button class="sm gold" data-act="coachOk">Got it</button></div>`;
      this.show('coach', true);
      if (c.spot && $(c.spot) && !this.small) $(c.spot).classList.add('spot');
    }
  }
  toast(t) {
    if (this.titleOn) return;
    if (this.toasts.length >= 4) this.toasts.splice(0, 1);
    t.id = (this.toastId = (this.toastId || 0) + 1); t.until = performance.now() + (t.life || 6500);
    if (t.soon && this.toasts.length > 1) this.toasts.splice(1, 0, t); else this.toasts.push(t);   // a result does not wait behind old milestones
    this.renderToasts();
  }
  renderToasts() {
    if (this.press && $('toasts').contains(this.press)) { this.toastsDirty = true; return; }   // not under a finger
    $('toasts').innerHTML = this.toasts.slice(0, 1).map(t => `<div class="toast panel ${t.cls || ''} ${t.out ? 'out' : ''}" data-act="toast" data-v="${t.id}" role="status">
      <div class="em">${t.img ? `<img src="${t.img}" alt="">` : (t.em || '★')}</div><div><small>${esc(gram(t.small))}</small><b>${esc(gram(t.title))}</b>${t.sub ? `<span>${gram(t.sub)}</span>` : ''}${t.line ? `<span class="lore">${esc(gram(t.line))}</span>` : ''}</div>${this.toasts.length > 1 ? `<i class="more">+${this.toasts.length - 1}</i>` : ''}</div>`).join('');
  }
  // One banner at a time, oldest first; the rest wait their turn, and none of them counts down unseen.
  toastTick() {
    const now = performance.now(), dt = now - (this.toastAt || now); this.toastAt = now; let ch = false;
    this.toasts.forEach((t, i) => { if (i > 0 || this.slotNow !== 'toasts') t.until += dt; });
    const t0 = this.toasts[0]; if (t0 && !t0.out && now > t0.until) { t0.out = true; t0.gone = now + 380; ch = true; }
    const n = this.toasts.length; this.toasts = this.toasts.filter(t => !(t.out && now > t.gone));
    if (ch || n !== this.toasts.length || (this.toastsDirty && !this.press)) { this.toastsDirty = false; this.renderToasts(); }
  }
  snapMilestones() {
    const S = this.S;
    this.ms = { ship: S.ship.type, rating: ratingName(S.stats.kills), act: S.story.act, visited: S.gal.systems.filter(s => s.visited).length, canAsc: act.canAscend(S), gal: S.galIndex, tier: Math.floor(Math.log10(Math.max(1, S.credits))), deaths: S.stats.deaths };
  }
  milestones(S) {
    const m = this.ms, n = S.gal.systems.length;
    if (m.gal !== S.galIndex) { this.snapMilestones(); this.toast({ cls: 'violet', ms: 'galaxy', small: `Galaxy ${S.galIndex + 1}`, title: S.gal.name, sub: `${n} systems. Richer ports, harder pirates.`, em: '✦', life: 9000 }); return; }
    if (m.ship !== S.ship.type) {
      m.ship = S.ship.type;
    }
    const r = ratingName(S.stats.kills);
    if (m.rating !== r) { m.rating = r; if (S.stats.kills > 0) this.toast({ ms: 'rating', small: 'Combat rating', title: r, sub: `${fmt(S.stats.kills)} confirmed kills`, em: '⚔' }); }
    if (m.act !== S.story.act) {
      if (S.story.act > m.act) { const t = this.storyScene(S, S.story.act - 1); this.toast({ cls: 'violet', small: S.story.done ? `${t.arc} · finished` : `${t.arc} · act ${S.story.act} of ${t.N} done`, title: t.title, sub: (t.done ? esc(this.firstSentence(t.done)) : S.story.done ? 'The Far Gate is open. +★ 3' : 'The next story job is waiting in a bar.') + ' <u>Read</u>', em: '❖', act: 'sceneTold', v: String(S.story.act - 1), life: 11000 }); }
      m.act = S.story.act;
    }
    const v = S.gal.systems.filter(s => s.visited).length;
    if (v !== m.visited) {
      const marks = [10, Math.ceil(n * 0.25), Math.ceil(n * 0.5), Math.ceil(n * 0.8), n].filter((x, i, a) => a.indexOf(x) === i);
      const hit = marks.filter(x => m.visited < x && v >= x).pop();
      if (hit) this.toast({ ms: 'chart', small: hit === n ? 'Galaxy charted' : 'Explorer', title: `${v} of ${n} systems charted`, sub: hit === n ? `Every star in ${esc(S.gal.name)} is on your chart.` : `${Math.round(v / n * 100)}% of ${esc(S.gal.name)}`, em: '✧' });
      m.visited = v;
    }
    const tier = Math.floor(Math.log10(Math.max(1, S.credits)));
    if (tier > m.tier) { if (tier >= 5) this.toast({ ms: 'fortune', small: 'Fortune', title: `${fmt(Math.pow(10, tier))} credits`, sub: 'in hand for the first time', em: '◈' }); m.tier = tier; }
    const fitted = (S.ship.bays || []).filter(b => b.id && OUTFITS[b.id]);
    if (!m.bay) { m.bay = { n: fitted.length }; for (const b of fitted) { const o = OUTFITS[b.id]; m.bay[o.bay + o.family] = Math.max(m.bay[o.bay + o.family] || 0, o.mk); } }
    else {
      m.bay.n = fitted.length;
      for (const b of fitted) { const o = OUTFITS[b.id], key = o.bay + o.family; if ((m.bay[key] || 0) < o.mk) { if (o.mk >= 2) this.toast({ ms: 'bay', small: `Mark ${MKN[o.mk]} fitted`, title: o.name, sub: esc(o.desc || ''), img: bayThumb(o.sprite || b.id), bayId: b.id, life: 5500 }); m.bay[key] = o.mk; } }
    }
    const can = act.canAscend(S);
    if (can && !m.canAsc) this.toast({ cls: 'violet', ms: 'rift', small: 'The way is open', title: 'The Far Gate', sub: `Cross for +★ ${act.starsForAscent(S)} Legacy Stars. Tap to look.`, em: '✺', act: 'rift', life: 14000 });
    m.canAsc = can;
  }

  // ------------------------------------------------------------ frame
  update(realDt) {
    const S = this.S;
    this.fast(S);
    this.last += realDt;
    if (this.last < 0.2) return; this.last = 0;
    const dying = !!(this.R && this.R.death);
    if (!dying) this.hud(S);                    // while she burns, the panels stay on the ship that was lost
    if (this.dockOpen && S.mode === 'docked') this.dock(S);
    if (this.launchGo && performance.now() > this.launchGo && !S.decision && !S.hail) { this.launchGo = 0; this.ascend(); }
    if (!this.titleOn) { this.wantedTick(S); this.shipWatch(S); this.milestones(S); this.storyTick(S); this.offerTick(S); this.coachTick(S); this.goalAskTick(S); }
    if (this.progOpen) this.renderProg();
    this.toastTick(); this.cineTick(S);
    if (this.mapOpen) { this.mapSide(); this.mapInfo(); }
  }
  // Every frame: what cannot be allowed to lag or lie.
  fast(S) {
    const now = performance.now(), b = document.body.classList, R = this.R, dying = !!(R && R.death);
    const docked = S.mode === 'docked' && !!S.dockedAt && !dying;   // the port waits until the death scene has played
    this.helmIdleTick(S); this.holdCards(S);
    if (S.manual) this.manualAt = now;
    if (docked) {
      if (this.dockKey !== S.lastDock) {
        this.dockCargo = this.preCargo || {}; this.preCargo = {}; this.dockPir = this.prePir || null; this.prePir = null; if (!this.titleOn && S.dockedAt.inhabited && (this.prefs.dockHelp || 0) < 4) { this.prefs.dockHelp = (this.prefs.dockHelp || 0) + 1; this.savePrefs(); }
        this.dockKey = S.lastDock; this.dockAt = now; this.dockPl = S.dockedAt; this.dockNames[tkey(S.lastDock)] = S.dockedAt.name;
        if (this.msgHelm) { this.msgHelm = false; this.msgAt = 0; this.show('helmmsg', false); }   // a refusal from the helm (too far to land) is over once she is down
        this.dockPre = this.pre && this.pre.landings === S.landings - 1 ? this.pre.credits : null;
        const helm = now - this.manualAt < 4000 && !this.titleOn;
        if (helm) S.hold = true;
        this.dockOpen = !this.titleOn && (helm || !!S.auto.hold);
        this.cache.dockbody = null; this.last = 1;
      }
      this.dockNet = this.dockPre == null ? null : S.credits - this.dockPre;
    } else {
      if (this.dockOpen) this.dockOpen = false;
      // a docking nobody saw (it fell inside the death scene, or between two frames at high speed): still report it
      const rp = S.lastDockReport;
      if (!dying && this.dockKey != null && S.lastDock !== this.dockKey && rp && Math.abs(rp.t - S.lastDock) < 0.05 && !this.titleOn) {
        let pl = null; try { pl = planetById(S, rp.planet); } catch (e) { pl = null; }
        if (pl) { this.dockKey = S.lastDock; this.dockAt = now; this.dockPl = pl; this.dockNames[tkey(S.lastDock)] = pl.name; this.dockPre = null; this.dockNet = null; }
      }
      this.pre = { credits: S.credits, landings: S.landings }; if (S.mode === 'space') { const c = {}; for (const k of Object.keys(S.ship.cargo)) if (!S.ship.cargo[k].mission) c[k] = S.ship.cargo[k].tons; this.preCargo = c; this.prePir = this.pirSnap(S); }
    }
    if (docked) this.dockedAt = now;
    b.toggle('docked', docked); b.toggle('dockopen', docked && this.dockOpen);
    const helm = S.manual && S.mode === 'space';
    b.toggle('helmon', helm); b.toggle('touchhelm', helm && this.touch && !this.titleOn);
    if (!helm && this.anyTouchKey) this.clearTouchKeys();
    // status banner
    const st = dying ? { cls: 'warn', main: 'The ship is lost', sub: 'The insurers are finding you another.' } : this.status(S);
    this.show('note', !docked && !this.titleOn);
    if (!docked) { const n = $('note'); if (n.className !== 'panel ' + (st.cls || '')) n.className = 'panel ' + (st.cls || ''); const EN = { ambush: 'Ambush', convoyraid: 'Convoy raid', duel: 'Duel', runfight: 'Running fight', havendefence: 'Haven defence', laststand: 'Last stand', nemesis: 'Nemesis', hunter: 'Bounty hunter', feint: 'A feint', siege: 'Siege', boss: 'Their leader', reinforce: 'Reinforcements' };
      const en = !dying && ((this.encTag && now < this.encTag.until && EN[this.encTag.kind]) || (S.encounter && EN[S.encounter.kind])), F = !dying && S.mode === 'space' ? S.fight : null, tape = F && (F.min < 0.7 || F.odds < 0.72 || F.lowHull);
      const cn = !dying && S.cornered && S.cornered.until > S.t ? `${{ ion: 'Ion hit', ambush: 'Ambushed', caught: 'Caught', jam: 'Drive jammed', shock: 'Shocked by an Oolan ship' }[S.cornered.why] || 'Cornered'}: drive locked ${Math.ceil(S.cornered.until - S.t)} s` : '';
      const ch = !dying && !cn && S.chase ? (() => { const g0 = this.chaseGap, g1 = S.chase.gap; if (g0 == null || Math.abs(g1 - g0.g) > 40) this.chaseGap = { g: g1, was: g0 ? g0.g : g1 }; const d = this.chaseGap ? g1 - this.chaseGap.was : 0; return `Pursued by ${S.chase.name || 'a hunter'} · ${d < -20 ? 'closing' : d > 20 ? 'opening' : 'holding'} ${fmt(g1)}`; })() : (this.chaseGap = null, '');
      const dg = cn || ch ? cn || ch : !dying && S.encounter && S.encounter.kind === 'danger' ? `Danger: ${S.encounter.name || 'a deadly crew'}` : '';
      const sk = !dying && S.skirmish && !S.fight ? 'Swatting raiders' : '';
      const plight = dying ? '' : this.plightTag(S);
      const dy = dying ? null : this.dayNow(S), dyl = dy && dy.hull ? (dy.fight === 'answering' || dy.fight === 'breaking' ? `The white hull · ${this.whiteHp(S, dy.hull)}` : `The white hull · ${this.mmss(dy.hull.eta != null ? dy.hull.eta : dy.left || 0)}`) : dy && dy.phase === 'eve' ? `The day · ${this.mmss(dy.countdown || 0)}` : '';
      const sgl = plight ? plight : dyl ? dyl : dg ? dg : !dying && S.siege ? `Siege · wave ${Math.max(1, S.siege.wave || 1)} of ${S.siege.waves}` : '';
      this.put('note', `${sgl || en || sk ? `<small class="enc">${sgl || en || sk}</small>` : ''}<b>${esc(st.main)}</b>${st.sub ? `<span>${st.sub}</span>` : ''}${(() => { const q = dying ? 0 : this.quietCount(S); return q ? `<span class="quietn" data-tip="Repeats of a card already shown in the last few minutes are not put in front of you: ${AI} answers them by your standing orders, and the log says so once.">${AI} answered ${plural(q, 'call')} by your orders${act.cardBudget ? '' : ' this hour'}</span>` : ''; })()}${S.contest && !dying ? (() => { const c = S.contest, mine = +c.mine || 0, theirs = +c.theirs || 0, tot = c.kind === 'race' ? Math.max(1, mine + theirs, 2) : Math.max(1, mine + theirs); const left = c.left != null ? c.left : c.until ? c.until - S.t : null; return `<div class="tape"><span>${esc(c.kind === 'race' ? 'Race' : 'Wager')} with ${esc(c.with || 'your rival')}${c.destName ? ` to ${esc(c.destName)}` : ''}</span><div class="bar"><i style="width:${clamp(mine / tot * 100, 3, 97)}%"></i></div><span>${c.kind === 'race' ? `${Math.round(mine)}% v ${Math.round(theirs)}%` : `${fmt(mine)} v ${fmt(theirs)}`}${c.stake ? ` · ${fmt(c.stake)}` : ''}${left != null && left > 0 ? ` · ${this.mmss(left)}` : ''}</span></div>`; })() : ''}${tape && !S.skirmish ? `<div class="tape"><span class="${F.lead === 'us' ? 'good' : F.lead === 'them' ? 'bad' : ''}">${F.lead === 'us' ? 'Ahead' : F.lead === 'them' ? 'Behind' : 'Even'}</span><div class="bar"><i id="tapebar"></i></div><span>${F.allies ? `you +${F.allies}` : 'you'} v ${F.foes}</span></div>` : ''}`);
      const tb = $('tapebar'); if (tb && F) { tb.style.width = clamp(F.odds * 100, 3, 97) + '%'; } }
    // docking strip: lingers a moment after launch so a fast docking can still be read
    const strip = !this.titleOn && !dying && !this.dockOpen && this.dockPl && (docked || (now - this.dockAt < 5200 && !S.manual)) && this.dockKey != null;
    this.show('strip', !!strip);
    if (strip) { this.put('strip', this.stripHTML(S, docked)); const cnt = $('stripcount'), ps = S.portStay, rp = S.repair && S.dockedAt && S.repair.planet === S.dockedAt.id && S.t < S.repair.t0 + S.repair.secs, dr = S.lastDockReport || {}; if (cnt && docked && !(S.hold || S.auto.hold)) { const left = Math.max(0, Math.ceil(S.ap.timer)), what = S.decision ? 'Waiting on your decision' : rp ? 'Repairing the hull' : ps && ps.work > 1 && S.t - ps.t0 < ps.work ? (dr.tons ? `Unloading and loading ${fmt(dr.tons)} t of cargo` : 'Unloading and loading cargo') : 'Launching'; const t = S.decision ? what : what === 'Launching' ? `Launching in ${left} s` : `${what} · launching in ${left} s`; if (cnt.textContent !== t) cnt.textContent = t; }
      const bar = $('stripbar'); if (bar) { const tot = (S.portStay && S.portStay.secs) || 3.2; this.cache.strip = this.cache.strip; bar.style.width = (docked ? (S.hold || S.auto.hold ? 0 : pct(tot - S.ap.timer, tot)) : 100) + '%'; } }
    // helm hint and messages
    this.show('helm', helm && !this.touch);
    if (helm && !this.touch) this.put('helm', `<span><kbd>W</kbd> thrust</span><span><kbd>A</kbd> <kbd>D</kbd> turn</span><span><kbd>S</kbd> brake</span><span><kbd>Space</kbd> fire</span>${S.ship.d.burst ? '<span><kbd>Shift</kbd> afterburner</span>' : ''}<span><kbd>L</kbd> land</span><span><kbd>J</kbd> jump</span>${(() => { const G = this.hasGear(S); return (G.emp ? '<span><kbd>E</kbd> EMP</span>' : '') + (G.mine ? '<span><kbd>X</kbd> mine</span>' : '') + (G.drones ? '<span><kbd>Q</kbd> drones</span>' : ''); })()}${(() => { const mk = this.markOf(S, S.sel); return mk && !mk.why ? '<span><kbd>T</kbd> demand cargo</span>' : ''; })()}<span><kbd>H</kbd> autopilot</span>`);
    if (this.shipInfo && now - (this.shipDraw || 0) < 6000) this.drawShipCard();
    this.backupMark(S, dying); this.overlays(S); this.commsTick(); this.slot(S, dying); b.toggle('dying', dying);
    if (this.sysSeen !== S.sysId + ':' + S.galIndex) { const first = this.sysSeen == null; this.sysSeen = S.sysId + ':' + S.galIndex; const sy = S.gal.systems[S.sysId];
      if (!first && R && R.kicker && R.card && !R.card.kicker && !dying) { const l = this.lore('system.card', { gov: sy.gov, trait: sy.nebula ? 'nebula' : (S.gal.traitIds || [])[0] }, ((sy.nebSeed || sy.id * 977) ^ S.gal.seed) >>> 0); if (l && l.length < 90) R.kicker(l); } }
    if (this.deathsSeen == null) this.deathsSeen = S.stats.deaths || 0;
    if ((S.stats.deaths || 0) > this.deathsSeen) { this.deathsSeen = S.stats.deaths; this.letterDue = { cost: this.pre ? this.pre.credits - S.credits : 0, at: now + 600 }; }
    if (this.letterDue && !dying && now > this.letterDue.at && !this.titleOn) { const d = this.letterDue; this.letterDue = null; this.letter(S, d.cost); }   // after the death scene, if one played
    if (this.crossing && (R && 'crossingDone' in R ? R.crossingDone && now > this.crossing.t0 + 600 : now > this.crossing.min)) { const n = this.crossing.n; this.crossing = null; clearTimeout(this.crossT); const ep = this.epilogueText(n);
      const arr = this.arrival; this.arrival = null;
      if (ep) this.quiet(ep, `${arr ? arr.from : S.gal.name} · Teller's log`, 60000, true, true); else b.remove('crossing');
      if (arr) this.quiet(arr.text, `Day 1 · ${S.gal.name}`, 16000, true, false, true); }   // (queued behind the ending page, shown when it is read; holds later banners until it is read)
    if (this.msgAt && now > this.msgAt) { this.msgAt = 0; this.show('helmmsg', false); }
    if (this.mapOpen) this.drawMap();
  }
  clean(t) { return String(t || '').replace(/^Mission: Story: /, 'Story: ').replace(/^Mission: /, 'Job: '); }
  // What the ship is doing right now, read from the state rather than from a remembered sentence.
  status(S) {
    const ap = S.ap, sh = S.ship, sys = S.gal.systems;
    if (S.mode === 'docked') return { main: `Docked at ${S.dockedAt ? S.dockedAt.name : 'port'}` };
    const intent = this.clean(ap.plan || '');
    const gp = ap.goal && ap.goal.planet != null ? planetById(S, ap.goal.planet) : null;
    const route = ap.route || [], hops = route.length ? `${plural(route.length, 'jump')} to go` : '';
    const why = (() => { const w = this.planWhy(S, ap.plan || '', this.namesOf(Object.keys(sh.cargo).filter(k => !sh.cargo[k].mission))); return w ? w.replace(/^./, c => c.toUpperCase()) : ''; })();
    let out;
    if (ap.phase === 'jumping') out = { main: `Jumping to ${sys[route[0]] ? sys[route[0]].name : 'the next system'}`, sub: why || intent };
    else if (ap.phase === 'landing' && ap.pl) out = { main: `Landing on ${ap.pl.name}`, sub: ap.pl.inhabited ? 'To refuel, repair and trade' : 'To refuel' };
    else if (S.manual) {
      const pl = this.nearPort(S), jp = this.nearJump(S);
      const bits = [];
      const kc = (k) => this.touch ? '' : `<kbd>${k}</kbd> `;
      if (pl && dist(sh, pl) < pl.size + 300) bits.push(`${kc('L')}${this.touch ? 'Land on' : 'land on'} ${esc(pl.name)}`); else if (pl) bits.push(`${esc(pl.name)} ${fmt(dist(sh, pl))} away`);
      if (jp && dist(sh, jp) < 500) bits.push(`${kc('J')}${this.touch ? 'Jump to' : 'jump to'} ${esc(jp.name)}`);
      const he = S.helmEdge; if (he && (he.dealt > 0.5 || he.spared > 0.5)) bits.push(`<span class="good">your hand: +${fmt(he.dealt)} damage dealt, ${fmt(he.spared)} avoided</span>`);
      { const cn = this.cansNear(S); if (cn) bits.push(cn); }
      if (S.encounter && S.encounter.kind === 'danger') bits.unshift('<span class="bad">a deadly crew: fight, or run for a port or the jump point</span>');
      out = { cls: 'helm', main: 'You have the helm', sub: bits.join(' · '), raw: true };
    }
    else if (ap.flee) out = { cls: 'warn', main: 'Outgunned: running from the fight', sub: gp && gp.sys === S.sysId ? `Making for ${gp.name}` : '' };
    else if (S.sel && S.sel.team === 'pirate' && !S.sel.dead && /^(Engaging|Boarding)/.test(ap.note || '')) { const f = S.sel, nm = f.name || (f.rank || '') + SHIPS[f.type].name; out = { cls: 'warn', main: f.disabled ? `Boarding ${theName(nm)} to take its cargo` : `Fighting ${nm}`, sub: [f.disabled || S.manual ? '' : this.flyWords(S), f.team === 'pirate' && f.bounty ? `${f.disabled || S.manual ? 'Bounty' : 'bounty'} ${fmt(f.bounty)} if destroyed` : ''].filter(Boolean).join(' · ') }; }
    else if (gp && gp.sys === S.sysId) out = { main: `Flying to ${gp.name}`, sub: why || intent };
    else if (route.length) { const dest = gp ? gp.name : sys[route[route.length - 1]].name; out = { main: `Flying to ${dest}`, sub: [why || intent, hops].filter(Boolean).join(' · ') }; }
    else if (ap.goal && ap.goal.patrol) out = { main: S.ents.some(e => e.mission && !e.dead) ? 'Closing on the bounty target' : 'Waiting here for pirates to hunt', sub: '' };
    else out = { main: this.clean(ap.note) || 'Plotting a course', sub: '' };
    if (!S.manual && !ap.flee && ap.phase === 'fly' && /^Surveying /.test(ap.note || '') && !(S.sel && S.sel.team === 'pirate' && /^(Engaging|Boarding)/.test(ap.note || ''))) out = { main: ap.note, sub: 'Scanning it for survey data to sell' };
    if (!out.raw && !S.manual && ap.loop && ap.loop.name && S.policy === 'trader' && route.length && !/then /.test(out.sub || '')) out.sub = [out.sub, `then ${ap.loop.name}`].filter(Boolean).join(' · ');
    if (!out.raw) { const same = (out.sub || '').toLowerCase() === out.main.toLowerCase() || /^Docked/.test(out.sub || ''); out.sub = same ? '' : esc(out.sub || ''); }
    if (S.paused) return { cls: 'paused', main: 'Paused', sub: `${esc(out.main)}${this.touch ? '' : ' · <kbd>P</kbd> resumes'}`, raw: true };
    return out;
  }
  // What a ship is, from its role and flags, never from its team alone (a pirate holding fire is no
  // merchant, and the Owner's white hull flies as team 'trader'). The renderer may use it too: R.tagOf.
  // ---- captain's rank (act.rank), licences (act.licence), nations' titles and renown (act.titles, act.renown)
  rankNow(S) { try { return act.rank ? act.rank(S) : null; } catch (e) { return null; } }
  licence(S, k) { try { return act.licence ? act.licence(S, k) : null; } catch (e) { return null; } }
  rankHTML(S) {
    const r = this.rankNow(S); if (!r) return '';
    const tip = `Captain's rank ${r.n}: ${r.name}. ${r.next != null ? `${fmt(r.toNext)} more experience to ${r.nextName}${(r.opens || []).length ? `, which opens ${r.opens.map(o => typeof o === 'string' ? o : o.name || o.what || '').filter(Boolean).join(', ')}` : ''}.` : 'You fly the biggest ship.'}`;
    return `<div class="rankrow" data-tip="${esc(tip)}"><span class="rk">${esc(r.name)}</span><div class="bar thin"><i style="width:${clamp(r.p || 0, 0, 1) * 100}%"></i></div><span class="faint">${r.next != null ? `${fmt(r.xp)} / ${fmt(r.next)}` : 'top'}</span></div>`;
  }
  // A crew calling for backup (act.backup): a ring with a countdown over the caller, and a tag.
  backupMark(S, dying) {
    const el = $('backupmark'); if (!el) return; const B = !dying && S.mode === 'space' && !this.titleOn ? this.backupNow(S) : null, R = this.R;
    if (!B || !B.e || B.e.dead || !R || !R.wx) { if (!el.hidden) el.hidden = true; return; }
    const x = R.wx(B.e.x), y = R.wy(B.e.y), tot = this.bkTot && this.bkTot.e === B.e ? this.bkTot.t : (this.bkTot = { e: B.e, t: Math.max(1, B.left) }).t, f = clamp(B.left / tot, 0, 1);
    el.hidden = false; el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; el.style.setProperty('--f', (f * 360).toFixed(0) + 'deg');
    const t = `Calling for backup · ${B.left} s`; if (el.dataset.t !== t) { el.dataset.t = t; el.innerHTML = `<i></i><span>${esc(t)}</span>`; }
  }
  revengeNow(S) { try { return act.revenge ? act.revenge(S) : null; } catch (e) { return null; } }
  backupNow(S) { try { return act.backup ? act.backup(S) : null; } catch (e) { return null; } }
  titleOf(S, gov) { try { const T = act.titles ? act.titles(S) : null; return T ? T.find(t => t.gov === gov) || null : null; } catch (e) { return null; } }
  renownOf(S, gov) { try { return act.renown ? act.renown(S, gov) : null; } catch (e) { return null; } }
  shipTag(S, e) {
    if (!e) return 'Ship';
    if (e.owner === true) return 'White hull · no answer';
    const gv = GOVS[e.gov] && e.gov !== 'none' && e.gov !== 'pir' && e.gov !== 'player' ? GOVS[e.gov].short : '', pir = e.team === 'pirate' || e.gov === 'pir', role = e.role || '';
    const R = (w) => gv ? `${gv} ${w.toLowerCase()}` : w;
    if (e.drone || role === 'drone') return e.mine ? 'Your drone' : 'Drone';
    if (e.escort || role === 'escort' && e.gov === 'player') return 'Your escort';
    if (e.picket) return 'Holds the Far Gate';
    if (e.nem) return 'Nemesis';
    if (e.hunter || role === 'hunter') return 'Bounty hunter';
    if (e.boss) return pir ? 'Pirate leader' : 'Their leader';
    if (role === 'target') return 'Bounty target';
    if (role === 'rival' || e.duel) return 'Rival captain';
    if (e.taleRole === 'militia' || role === 'militia') return R('Militia');
    if (e.arrival || e.taleRole === 'arrival' || e.taleRole === 'penhale' || e.taleRole === 'thatcher') return 'Through the Far Gate';
    if (pir) return e.name ? 'Pirate captain' : role === 'raider' ? 'Pirate raider' : 'Pirate';
    if (role === 'patrol' || role === 'defence' || role === 'raider') return R(ROLE_NAME[role]);
    if (e.convoy || role === 'convoy') return 'Convoy';
    if (role === 'escort') return R('Escort');
    if (role === 'friend' || e.friend) return 'Friend';
    if (role === 'trader' || e.team === 'trader') return R('Merchant');
    if (TEAM_NAME[e.team]) return TEAM_NAME[e.team];
    return gv ? `${gv} ship` : 'Ship';
  }
  pilotLine(S, e) {
    const A = { interceptor: 'Interceptor', brawler: 'Brawler', sniper: 'Sniper', capital: 'Ship of the line', gunner: 'Gunner', ace: 'Ace', coward: 'Nervous', fanatic: 'Fanatic', raider: 'Raider', ambusher: 'Ambusher', wolf: 'Pack hunter', duellist: 'Duellist', nemesis: 'Nemesis', hunter: 'Bounty hunter', boss: 'Their leader' };
    const I = { cruise: 'cruising', flee: 'running', breakoff: 'breaking off', regroup: 'regrouping', evade: 'evading', lurk: 'lying in wait', haul: 'hauling', 'form-up': 'forming up', hunt: 'hunting you', shadow: 'shadowing you', inspect: 'closing to inspect', scavenge: 'scavenging', prowl: 'prowling', 'stand-off': 'standing off', command: 'directing the fight', leave: 'leaving', retire: 'retiring', adrift: 'adrift', extend: 'extending', strafe: 'strafing', circle: 'circling', charge: 'charging', joust: 'making a pass', flank: 'flanking', cover: 'covering a friend', 'take-cover': 'taking cover behind a rock', ram: 'on a ramming course' };
    if (e.feign || e.disabled) return '<div class="sub">Adrift, drive cold</div>';
    const p = e.pilot || {}, bits = [];
    if (e.arch && e.arch !== 'feint' && A[e.arch]) bits.push(A[e.arch]);
    const temper = p.cow > 0.65 ? 'skittish' : p.agg > 0.7 ? 'reckless' : p.disc > 0.7 ? 'disciplined' : p.greed > 0.7 ? 'greedy' : p.skill > 0.75 ? 'sharp' : '';
    if (temper) bits.push(temper);
    if (e.intent && e.intent !== 'feign') bits.push(I[e.intent] || String(e.intent).replace(/-/g, ' '));
    const ion = e.ionT > S.t ? `<span class="tag" style="color:#c6a0ff;border-color:#c6a0ff88">ion: ${esc(e.ionSys || 'systems')} down</span>` : '', boss = e.boss && e.boss.phase ? `<span class="tag warn">phase ${e.boss.phase}</span>` : '', hot = e.hot ? '<span class="tag warn">overheated</span>' : '';
    return bits.length || ion || boss || hot ? `<div class="sub">${esc(bits.join(' · '))} ${ion}${boss}${hot}</div>` : '';
  }
  nearPort(S) { const sys = S.gal.systems[S.sysId]; let best = null, bd = Infinity; for (const p of sys.planets) if (p.inhabited) { const d = dist(S.ship, p); if (d < bd) { bd = d; best = p; } } return best || sys.planets[0]; }
  nearJump(S) { const j = jumpPoints(S).sort((a, b) => dist(S.ship, a) - dist(S.ship, b)); return j[0] || null; }
  helmMsg(html, cls) { this.msgHelm = !!this.helmCheckOn; const el = $('helmmsg'); el.className = 'panel ' + (cls || ''); el.innerHTML = gram(html); el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; this.msgAt = performance.now() + 3200; }
  // The same tests the sim makes for L and J, so a refusal can say why.
  helmCheck(kind) { this.helmCheckOn = true; try { return this.helmCheck0(kind); } finally { this.helmCheckOn = false; } }
  helmCheck0(kind) {
    const S = this.S, sh = S.ship;
    if (!S.manual || S.mode !== 'space') return;
    if (kind === 'land') {
      const pl = this.nearPort(S); if (!pl) return this.helmMsg('Nothing to land on in this system.');
      const d = dist(sh, pl), need = pl.size + 300;
      if (d >= need) this.helmMsg(`Too far to land. <b>${esc(pl.name)}</b> is ${fmt(d)} away; close to within ${fmt(need)}.`);
    } else {
      if (S.cornered && S.cornered.until > S.t) return this.helmMsg(`Cornered: the drive is locked for ${Math.ceil(S.cornered.until - S.t)} s (${{ ion: 'an ion hit', ambush: 'they sprang it at the jump point', caught: 'the breakaway failed and they have you', jam: 'a fast crew is holding the hyperdrive at close range' }[S.cornered.why] || 'cornered'}). No jump.`);
      const jp = this.nearJump(S); if (!jp) return this.helmMsg('No jump points in this system.');
      const d = dist(sh, jp);
      if (d >= 500) this.helmMsg(`No jump point in range. Nearest leads to <b>${esc(jp.name)}</b>, ${fmt(d)} away (need under 500).`);
      else if (sh.fuel < sh.d.jumpCost) this.helmMsg(`Not enough fuel to jump: ${Math.round(sh.fuel)} of ${Math.round(sh.d.jumpCost)}. Land at a port to refuel.`);
    }
  }

  // ------------------------------------------------------------ touch helm
  buildTouch() {
    const el = $('touch');
    el.innerHTML = `<div class="grp l"><button class="tb pill wide dem" data-act="demand" id="tgdemand" hidden>Demand cargo</button><button class="tb pill wide" data-act="helm">${IC.helm} Autopilot</button><button class="tb" data-key="left" aria-label="Turn left">${IC.left}</button><button class="tb" data-key="right" aria-label="Turn right">${IC.right}</button><button class="tb pill wide" data-key="down">Brake</button></div>
      <div class="grp r"><button class="tb pill" data-act="gear" data-v="emp" id="tgemp" hidden>EMP</button><button class="tb pill" data-act="gear" data-v="mine" id="tgmine" hidden>Mine</button><button class="tb pill wide" data-act="gear" data-v="drones" id="tgdrones" hidden>Drones</button><button class="tb pill wide" data-key="boost" id="tboost" hidden>Afterburner</button><button class="tb pill" data-key="land">Land</button><button class="tb pill" data-key="jump">Jump</button><button class="tb fire" data-key="fire">${IC.fire}Fire</button><button class="tb go" data-key="up">${IC.thrust}Thrust</button></div>`;
    const sync = (e) => {
      const held = {};
      for (const t of e.touches) { const k = t.target && t.target.closest ? t.target.closest('[data-key]') : null; if (k && el.contains(k)) held[k.dataset.key] = true; }
      this.anyTouchKey = false;
      for (const k of TOUCH_KEYS) { const on = !!held[k]; if (on) this.anyTouchKey = true; if (!!this.tkeys[k] !== on) { this.tkeys[k] = on; this.S.keys[k] = on; if (on && (k === 'land' || k === 'jump')) this.helmCheck(k); } }
      el.querySelectorAll('[data-key]').forEach(b => b.classList.toggle('down', !!held[b.dataset.key]));
    };
    this.touchSync = sync;
    el.addEventListener('touchstart', (e) => { this.touch = true; sync(e); }, { passive: true });
    document.addEventListener('touchend', sync, { passive: true }); document.addEventListener('touchcancel', sync, { passive: true });
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  clearTouchKeys() {
    for (const k of TOUCH_KEYS) if (this.tkeys[k]) { this.tkeys[k] = false; this.S.keys[k] = false; }
    this.anyTouchKey = false; document.querySelectorAll('#touch .down').forEach(b => b.classList.remove('down'));
  }

  // ------------------------------------------------------------ HUD
  goalInfo(S) {
    const sh = S.ship, here = hullRank(sh.type);
    const okShip = (k) => SHIPS[k] && PLAYER_SHIPS.indexOf(k) > here;
    let g = S.goal || null;
    if (g && g.kind === 'ship' && !okShip(g.id)) g = null;
    if (g && (g.kind === 'baylevel' || g.kind === 'refit')) g = null;                       // stale: left over from a hull we have since passed
    if (!g && S.auto.ships && SIM.nextHull) { try { const k = SIM.nextHull(S); if (k && okShip(k)) g = { kind: 'ship', id: k, name: SHIPS[k].name, cost: act.shipPrice ? act.shipPrice(S, k) : Math.round(SHIPS[k].cost - SHIPS[sh.type].cost * 0.7) }; } catch (e) { /* older sim */ } }
    // (numbered refits are retired: yard work replaced them)
    if (!g) { for (const b of sh.bays || []) { const o = b.id && OUTFITS[b.id], nx = o && o.mk < 3 ? OUTFITS[b.id.replace(/_\d$/, '_' + (o.mk + 1))] : !b.id ? OUTFITS.turret_blaster_1 : null; if (nx) { const c = nx.cost - (o ? Math.round(o.cost * 0.6) : 0); if (!g || c < g.cost) g = { kind: 'bay', id: nx.sprite, name: nx.name, cost: c, tech: OUTFIT_TECH[nx.sprite] }; } } }
    if (!g || !(g.cost > 0)) return null;
    const p = clamp(S.credits / g.cost, 0, 1), rate = S.income.rate || 0, left = g.cost - S.credits;
    const eta = left > 0 && rate > 1 ? left / rate : null;
    return { ...g, p, eta, tech: g.kind === 'ship' ? SHIP_TECH[g.id] : g.tech || null };
  }
  // The sim's estimates are in game seconds; shown as real time at the speed being played. (Step I: new captains start at 4x,
  // so a Kestrel about two real minutes off read "about 21 min" on the Goals panel in a new player's first seconds.)
  etaText(s) { s = s / Math.max(1, (this.S && this.S.speed) || 1); return s < 90 ? 'about a minute' : s < 5400 ? `about ${Math.round(s / 60)} min` : `about ${(s / 3600).toFixed(1)} h`; }
  // A sale's profit under the credits for a few seconds. The counter alone shows only the net change, which falls
  // whenever the next cargo costs more than the sale paid.
  salePop(S) {
    const r = S.lastDockReport, now = performance.now();
    if (r !== this.saleRep) { this.saleRep = r; this.saleAt = r && S.t - r.t < 3 * Math.max(1, S.speed || 1) ? now : -1e9; }   // a report loaded with a save is old news
    const age = (now - this.saleAt) / 1000; if (!r || age > 7) return '';
    const gain = (r.profit || 0) + (r.jobs || []).filter(j => !j.accepted).reduce((a, j) => a + (j.pay || 0), 0); if (gain <= 0) return '';
    return `<span class="salepop" style="opacity:${age < 5 ? 1 : Math.round((7 - age) * 5) / 10}">+${fmt(gain)} profit${r.bought > 0 ? ` · −${fmt(r.bought)} new cargo` : ''}</span>`;
  }
  hud(S) {
    const sh = S.ship, sys = S.gal.systems[S.sysId], d = sh.d, kills = S.stats.kills, small = this.small;
    const where = `${esc(sys.name)} <span style="color:${GOVS[sys.gov].color}">◆ ${GOVS[sys.gov].short}</span>`;
    this.put('where', `<span data-tip="${esc((S.gal.traits || []).map(t => `<b>${t.name}</b>: ${t.desc}`).join('<br>') || 'Settled space')}">${esc(S.gal.name)}</span> · ${where}`);
    const nextR = RATINGS.find(([k]) => k > kills);
    this.put('money', `
      <div class="stat crst" data-tip="Credits you have${S.reserved > 0 ? `. ${fmt(S.reserved)} more are set aside for things on order` : ''}"><small><span class="lb">Credits</span><span class="incs">+${fmt(S.income.rate)} /s</span></small><b class="gold">${fmt(S.credits)}</b>${this.salePop(S)}</div>${S.reserved > 0 ? `<div class="stat rsv" data-tip="Set aside for things on order. Cancelling an order in Upgrades returns it."><small>Reserved</small><b>${fmt(S.reserved)}</b></div>` : ''}
      <div class="stat incst" data-tip="${esc('Profit per second, averaged over the last minute or two.' + this.incomeTip(S))}"><small><span class="lng">Income / s</span><span class="sht">Per sec</span></small><b class="cyan">${fmt(S.income.rate)}</b></div>
      ${small && this.wide ? (() => { const g = this.goalInfo(S); return g ? `<div class="stat goalstat"><small>Saving · ${esc(g.name.split(' ')[0])}</small><b class="gold">${Math.floor(g.p * 100)}%</b></div>` : ''; })() : ''}
      <div class="stat opt" data-tip="Combat rating: ${fmt(kills)} kills${nextR ? `. ${esc(nextR[1])} at ${fmt(nextR[0])}` : ''}${(() => { const r = this.rankNow(S); return r ? `<br>Captain's rank: ${esc(r.name)}${r.next != null ? ` (${fmt(r.xp)} of ${fmt(r.next)})` : ''}` : ''; })()}"><small>Rating</small><b>${ratingName(kills)}</b></div>
      <div class="stat opt2 opt3" data-tip="${S.gal.systems.filter(s => s.visited).length} of ${S.gal.systems.length} systems visited"><small>Charted</small><b>${Math.round(explored(S) * 100)}%</b></div>
      <div class="stat opt2" data-tip="Legacy Stars: earned by crossing the Far Gate, spent on permanent upgrades"><small>Stars</small><b class="violet">★ ${fmt(S.stars)}</b></div>`);
    const sp = [1, 2, 4, 8, 16].filter(x => x <= act.maxSpeed(S));
    this.put('speedbtns', `<button data-act="pause" class="${S.paused ? 'on' : ''}" data-tip="Pause <kbd>P</kbd>" aria-label="Pause">${IC.pause}</button>` +
      (small ? `<button data-act="speedCycle" class="${S.paused ? '' : 'on'}" aria-label="Game speed">${S.speed}×</button>`
        : sp.map((x, i) => `<button data-act="speed" data-v="${x}" class="${!S.paused && S.speed === x ? 'on' : ''}" data-tip="Speed ${x}× <kbd>${i + 1}</kbd>">${x}×</button>`).join('')));
    const canAsc = act.canAscend(S);
    const rift = `<button data-act="rift" class="${canAsc ? 'gold' : ''}" data-tip="${canAsc ? 'The Far Gate is open: the way to the next, larger galaxy' : 'Legacy: upgrades you keep for good. They are bought with Legacy Stars, earned by crossing the Far Gate to the next galaxy. It opens when this chapter of the story is finished.'}">${IC.star}<span class="lbl">${canAsc ? 'Far Gate' : 'Legacy'}</span></button>`;
    const upN = this.upCount || 0, upBtn = `<button data-act="upgrades" class="upbtn ${upN ? 'gold' : ''}" data-tip="Upgrades: spend credits on a bigger ship, turrets and equipment <kbd>U</kbd>" aria-label="Upgrades">${IC.up}<span class="ul">Upgrades</span>${upN ? `<i class="badge">${upN}</i>` : ''}</button>`;
    const homeBtn = this.homeOf(S) ? `<button data-act="home" data-tip="Your home port and the ships you keep there" aria-label="Home port">${IC.home}<span class="lbl">Home</span></button>` : '';
    const pOn = this.progOn(), bkM = pOn ? ((this.bookNow(S) || {}).marks || 0) : 0, goalBtn = pOn ? `<button data-act="prog" data-v="goals" class="upbtn" data-tip="Goals, the Armoury and the Captain's Book <kbd>G</kbd>" aria-label="Goals">${IC.goal}<span class="lbl">Goals</span>${bkM ? `<i class="badge">${bkM}</i>` : ''}${pOn && this.armSugNow(S).length ? `<i class="badge sug${bkM ? ' l' : ''}" title="Guns you have unlocked, suggested as goals">+${this.armSugNow(S).length}</i>` : ''}</button>` : '';
    const menu = `${upBtn}${goalBtn}${homeBtn}<button data-act="map" data-tip="Galaxy chart <kbd>M</kbd>">${IC.chart}<span class="lbl">Chart</span></button>${rift}
      <button data-act="record" data-tip="Record: how each government regards you (your standing), your escort ships, the story so far <kbd>R</kbd>" aria-label="Record">${IC.record}${pOn ? '' : '<span class="lbl">Record</span>'}</button><button data-act="audio" id="audiobtn" data-tip="Sound (<kbd>N</kbd> mutes)" aria-label="Sound">${IC.sound}</button><button data-act="help" data-tip="Help and controls <kbd>?</kbd>" aria-label="Help">${IC.help}</button>
      <button data-act="cinema" data-tip="Cinema: hide the interface <kbd>C</kbd>" aria-label="Cinema">${IC.cinema}</button><button data-act="fullscreen" data-tip="Fullscreen <kbd>F</kbd>" aria-label="Fullscreen">${IC.full}</button>`;
    this.put('menubtns', small ? `${upBtn}<button data-act="helm" class="${S.manual ? 'on' : ''}" aria-label="Helm">${IC.helm}</button><button data-act="map" aria-label="Galaxy chart">${IC.chart}</button><button data-act="drawer" class="${canAsc ? 'gold' : ''}" aria-label="Ship and orders">${IC.menu}</button>` : menu);
    { const sig = `${this.cache.money}|${this.cache.menubtns}|${innerWidth}`; if (sig !== this.stripSig) { this.stripSig = sig; this.fitStrip(); } }
    if (small) this.put('drawerhead', `${goalBtn.replace('class="lbl"', 'class="lbl" hidden')}${homeBtn}${rift.replace('class="lbl"', '')}<button data-act="record" aria-label="Record">${IC.record}</button><button data-act="audio" aria-label="Sound">${IC.sound}</button><button data-act="help" aria-label="Help">${IC.help}</button><button data-act="cinema" aria-label="Cinema">${IC.cinema}</button><button data-act="fullscreen" aria-label="Fullscreen">${IC.full}</button><span class="sp"></span><button data-act="drawer" aria-label="Close">✕</button>`);

    const fuelJ = Math.floor(sh.fuel / d.jumpCost);
    const meter = (lab, val, p, grad) => `<div class="meter"><span>${lab}</span><div class="bar"><i style="width:${p}%;background:${grad}"></i></div><b>${val}</b></div>`;
    this.put('shipcard', `
      <div class="row" style="align-items:center;margin-bottom:3px"><h3 style="margin:0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" >${esc(this.shipName(S))}</h3><img src="${sprite(sh.type)}" alt="" style="width:28px;height:28px;object-fit:contain;margin:-4px 0 -2px"></div>
      ${this.shipName(S) !== SHIPS[sh.type].name ? `<div class="sub" style="margin:-3px 0 2px">${esc(SHIPS[sh.type].name)}</div>` : ''}${(() => { const gr = act.grace ? this.pcall('grace') : null; return gr ? `<div class="sub grace" data-tip="A new hull's first minutes: ${AI} flies her cautiously and keeps out of serious fights until every bay is fitted, or the time is up">New ship · ${AI} flies carefully · ${this.mmss(gr.left)}</div>` : ''; })()}${(this.taleOf(S) || {}).stripe ? `<div class="sub" style="margin:-1px 0 3px;color:#fff" data-tip="You took the Owners' stripe. Held and cleared ground is open to you, and no white hull comes for you or your home."><span style="display:inline-block;width:4px;height:11px;background:#fff;vertical-align:-1px;margin-right:6px"></span>Owners' stripe</div>` : ''}${meter('Hull', `${fmt(sh.hull)} / ${fmt(sh.hullMax)}`, pct(sh.hull, sh.hullMax), 'linear-gradient(90deg,#ff6a5a,#ffb070)')}${meter('Shield', `${fmt(sh.shield)} / ${fmt(sh.shieldMax)}`, pct(sh.shield, sh.shieldMax), 'linear-gradient(90deg,#3a8dff,#7fe3ff)')}${meter('Fuel', plural(fuelJ, 'jump'), pct(sh.fuel, d.fuel), 'linear-gradient(90deg,#c08a2a,#ffd98a)')}
      ${this.rankHTML(S)}<div class="kv"><div class="row"><span>Cargo</span><span>${cargoUsed(sh)} / ${d.cargo} t</span></div><div class="row"><span>Firepower</span><span>${fmt(d.dps)} /s</span></div>
        <div class="row"><span>Outfits</span><span>${d.mass} / ${d.space} t</span></div><div class="row"><span>Guns</span><span>${d.weapons.length} / ${SHIPS[sh.type].guns}</span></div>
        ${sh.data > 0 || S.policy === 'explorer' ? `<div class="row" style="grid-column:span 2" data-tip="Unsold survey data, paid out at the next port. Scanner strength ${fmt(d.scan)}."><span>Survey data</span><span class="cyan">${fmt(sh.data || 0)} cr · ${plural(sh.dataN || 0, 'system')}</span></div>` : ''}
</div>${this.shipExtras(S)}`);

    // next goal: one bar for what is being saved for, one line each for the story and the Rift
    const g = this.goalInfo(S), story = this.storyLine(S), rs = act.riftStatus ? act.riftStatus(S) : { open: canAsc, story: S.story.act, storyActs: STORY.length || 4, charted: explored(S), chartedNeeded: 0.8 };
    const KIND = { ship: 'a new ship', bay: 'a bay upgrade', yard: 'a shipyard upgrade' };
    const gNote = !g ? '' : g.p >= 1 ? (g.tech ? `ready: a tech ${g.tech} ${g.kind === 'ship' ? 'shipyard' : 'port'} sells it` : 'ready at the next port that sells it') : g.eta ? this.etaText(g.eta) : '';
    const progOn = this.progOn(), pg = progOn ? this.goalsNow(S)[0] || null : null;
    let goalHtml = progOn ? this.goalsStripHTML(S) : g ? `<div class="goal" data-tip="${esc(`Saving for ${KIND[g.kind] || 'the next purchase'}: ${fmt(Math.min(S.credits, g.cost))} of ${fmt(g.cost)}${gNote ? '<br>' + gNote : ''}`)}"><div class="row"><b>${esc(g.name)}</b><span class="gold">${Math.floor(g.p * 100)}%</span></div>
      <div class="bar thin"><i style="width:${g.p * 100}%;background:linear-gradient(90deg,#c08a2a,#ffd98a)"></i></div></div>`
      : `<div class="goal"><div class="row"><b>${S.auto.ships || S.auto.shop ? 'Nothing left to save for' : 'Auto-buy is off'}</b></div></div>`;
    goalHtml += `<div class="goal one" data-tip="${esc(story.sub || '')}"><span class="dim">Story</span><b>${story.main}</b>${story.right ? `<span class="violet">${story.right}</span>` : ''}</div>`;
    goalHtml += rs.open
      ? `<div class="goal one"><span class="dim">Gate</span><b class="violet">Open</b><button class="sm gold" data-act="rift" style="padding:1px 8px">+★ ${act.starsForAscent(S)}</button></div>`
      : story.old ? `<div class="goal one" data-tip="${esc(story.sub || '')}"><span class="dim">Gate</span><b>Sealed</b><span class="dim">chart ${Math.round((rs.charted || 0) * 100)}%</span></div>`
      : `<div class="goal one" data-tip="The Far Gate opens when this chapter of the story is finished"><span class="dim">Gate</span><b>Sealed</b><span class="dim">${story.total != null ? `${story.done}/${story.total}` : `story ${rs.story}/${rs.storyActs}`}</span></div>`;
    { const nn = this.noticeNow(S); if (nn) goalHtml += `<button class="goal notice" data-act="map" data-tip="A Notice gives a world's people a number of days to leave. Open the chart to see where."><div class="row"><b class="bad">Notice: ${esc(nn.world)}</b><span class="bad">${nn.days > 0 ? plural(nn.days, 'day') : 'today'}</span></div><div class="sub">${fmt(nn.lifted || 0)} of ${fmt(nn.n || 0)} people lifted out</div></button>`; }
    goalHtml += this.taleGoals(S);
    goalHtml += this.wantedGoal(S);
    goalHtml += this.storyWaitGoal(S);
    this.put('goals', `<div class="row"><h3>${progOn ? 'Goals' : 'Next goal'}</h3><span class="sub">${progOn ? this.goalsEta(S) : g && g.p < 1 && g.eta ? this.etaText(g.eta) : g && g.p >= 1 ? 'ready' : ''}</span></div>${goalHtml}`);
    if (small) {
      const dy0 = this.dayNow(S), hn0 = this.homeNoticeNow(S), pk0 = this.picketNow(S), nn = this.noticeNow(S), line = dy0 && this.dayLine(S, dy0) ? this.dayLine(S, dy0) : hn0 ? `<span class="bad">Notice on your home port: ${hn0.days > 0 ? plural(hn0.days, 'day') + ' left' : 'today'}</span>` : pk0 ? `<span class="violet">${esc(pk0.speaker.name)} is on the Far Gate</span>` : nn ? `<span class="bad">${esc(this.noticeWords(nn, true))} · ${fmt(nn.lifted || 0)}/${fmt(nn.n || 0)}</span>` : progOn ? `<span data-act="prog" data-v="goals" class="goalline">${pg ? (() => { const G = this.goalGates(S, pg); const nm = pg.ladder ? (pg.ladder.nextName ? `Next ship: ${esc(pg.ladder.nextName.split(' ')[0])}` : esc(pg.name)) : `Goal: ${esc(pg.name)}`; return G ? `${nm} <b class="gold">${G.standing ? 'standing' : 'licence'} ${Math.floor(G.lp * 100)}%${G.pp != null ? ` · credits ${Math.floor(G.pp * 100)}%` : ''}</b>` : `${nm} <b class="gold">${Math.floor(clamp(+pg.p || 0, 0, 1) * 100)}%</b>`; })() : 'Goal: <b class="gold">pick one</b>'}</span>` : g ? `Saving: ${esc(g.name)} <b class="gold">${Math.floor(g.p * 100)}%</b>` : rs.open ? '<b class="violet">The Far Gate is open</b>' : esc(story.plain);
      const wn = this.wantedNow(S);
      this.put('goalbar', `<div class="row"><span>${where}${wn ? ` <b class="wantd" data-act="peoples">Wanted ${fmt(wn.total)}</b>` : ''}</span><span>${line}</span></div><div class="bar thin"><i style="width:${pg ? clamp(+pg.p || 0, 0, 1) * 100 : g && !progOn ? g.p * 100 : pct(rs.story, rs.storyActs)}%;background:${pg || (g && !progOn) ? 'linear-gradient(90deg,#c08a2a,#ffd98a)' : 'linear-gradient(90deg,#8a5cd0,#e0b4ff)'}"></i></div>`);
    }

    const pol = S.policy, POL = [['trader', 'Trade', 'Haul cargo between ports for profit'], ['explorer', 'Explore', 'Chart new systems and sell the survey data'], ['hunter', 'Hunt', 'Seek out pirates for bounties and plunder']];
    this.put('orders', `
      <div class="row"><h3>Standing orders</h3><button class="link" data-act="orders" style="font-size:12px" data-tip="Everything ${AI} may and may not do while you are not at the controls">change</button></div>
      <div class="seg">${POL.map(([k, n, tip]) => `<button data-act="policy" data-v="${k}" class="${pol === k ? 'on' : ''}" data-tip="${tip}">${n}</button>`).join('')}</div>
      <button class="link autoline" data-act="orders" data-tip="Click to change the standing orders"><span>${this.ordersLine(S)}</span><span>▸</span></button>
      <div class="seg" style="margin-top:6px"><button data-act="helm" class="${S.manual ? 'on' : ''}" ${S.mode !== 'space' ? 'disabled' : ''} data-tip="${S.manual ? `Hand the ship back to ${AI}` : 'Fly the ship yourself'} <kbd>H</kbd>">${IC.helm} ${S.manual ? 'Give the helm to Teller' : 'Take the helm'}</button></div>
      <div class="sub" style="margin-top:4px;text-align:center">${S.manual ? 'You have the helm, Captain' : `${AI_CAP} has the helm`}</div>`);
    const lim = safeLimit(S), jobsAll = S.missions.slice().sort((x, y) => ((y.destSys === S.sysId) - (x.destSys === S.sysId)) || ((x.deadline ?? 1e12) - (y.deadline ?? 1e12)) || (!!y.story - !!x.story));
    const cap = small || this.jobsOpen ? 99 : this.short ? 1 : 2, jobs = jobsAll.slice(0, cap), more = jobsAll.length - jobs.length;
    this.put('missions', `
      <div class="row"><h3>Jobs ${S.missions.length}/4</h3><span class="row" style="gap:10px">${(() => { const on = !!(S.auto && S.auto.missions); return `<button class="link" data-act="jobsAuto" data-v="${on ? 0 : 1}" style="font-size:12px" data-tip="${on ? `${AI_CAP} finishes the jobs it has and takes no new ones, so there is room for jobs you pick at a bar` : `${AI_CAP} takes jobs again, the same kinds as before`}">${on ? 'Stop new jobs' : 'Take new jobs'}</button>`; })()}${more > 0 || (this.jobsOpen && !small && jobsAll.length > (this.short ? 1 : 2)) ? `<button class="link" data-act="jobsOpen" style="font-size:12px">${this.jobsOpen ? 'show fewer' : `${more} more`}</button>` : ''}</span></div>
      ${S.auto && !S.auto.missions ? `<div class="sub" style="margin:-2px 0 4px">${AI_CAP} takes no new jobs. Pick them at a bar.</div>` : ''}
      ${jobs.length ? jobs.map(m => { const here = m.destSys === S.sysId, hot = S.gal.systems[m.destSys].danger > lim + 0.05;
        return `<div class="mis"><div class="row"><b>${esc(m.title.replace(/^Story: /, '').replace(/^Rush: /, ''))}</b><span class="gold">${fmt(m.pay)}</span></div>
        <div class="row dim"><span>→ ${m.dest != null ? esc(planetById(S, m.dest).name) : esc(S.gal.systems[m.destSys].name)}${here ? ' <span class="tag goldt">here</span>' : ''}${hot ? ' <span class="tag warn">danger</span>' : ''} ${this.jobTags(S, m, true)}</span>${m.story || m.string ? '' : `<button class="link" data-act="abandon" data-v="${m.id}">drop</button>`}</div></div>`; }).join('') : '<div class="faint">Nothing on the books. Bars post jobs.</div>'}`);

    // log: oldest at the top fading out, newest at the bottom and brightest; a docking reads as one block
    const groups = this.logGroups(small ? 14 : 5);
    const logHtml = groups.map((gr, i) => { const nm = this.dockNames[tkey(gr.t)] || this.guessPort(gr), newest = i === groups.length - 1;
      return `<div class="lg ${gr.lines.length > 1 || nm ? 'multi' : ''} ${nm ? 'dockg' : ''} ${newest ? 'newest' : ''}">${nm ? `<div class="gh">${esc(nm)} · day ${this.reachDay(gr.day)}</div>` : ''}${gr.lines.slice(-4).map(l => this.logLine(l)).join('')}</div>`; }).join('');
    if (small) {
      const lastG = groups[groups.length - 1];
      this.put('ticker', lastG ? lastG.lines.slice(-2).map(l => `<div>${esc(l.text)}</div>`).join('') : '');
      this.put('drawerlog', `<h3>Ship's log</h3>${logHtml}`);
    } else this.put('log', logHtml);

    // target
    const t = S.sel && !S.sel.dead && S.mode === 'space' && dist(S.sel, sh) < 3000 ? S.sel : null;
    this.show('target', !!t); this.teach(S, t || S.foe);
    if (this.touch && $('tgemp')) { const G = this.hasGear(S); for (const k of ['emp', 'mine', 'drones']) $('tg' + k).hidden = !G[k]; document.body.classList.toggle('gearrow', !!(G.emp || G.mine || G.drones)); }
    { const mk = S.manual ? this.markOf(S, t || null) : null, dm = $('tgdemand'), on = !!(mk && !mk.why) && this.touch; if (dm && dm.hidden === on) dm.hidden = !on; document.body.classList.toggle('demandrow', on); }
    if (t) {
      const r = dist(t, sh), reach = Math.max(0, ...d.weapons.map(k => OUTFITS[k].range || 0)), inR = reach && r <= reach;
      this.put('target', `<h3>Target</h3>${t.owner === true ? `<div class="nm">${esc(this.shipTag(S, t))}</div>` : `<div class="nm">${esc(t.name || (t.rank || '') + SHIPS[t.type].name)}</div><div class="dim">${esc(this.shipTag(S, t))}${t.dread ? ' · <span class="bad">deadly</span>' : ''} · ${esc(SHIPS[t.type].name)}</div>${this.classLines(S, t)}${this.pilotLine(S, t)}`}
        <div class="bar" style="margin-top:6px"><i style="width:${pct(t.hull, t.hullMax)}%;background:#ff6a5a"></i></div><div class="bar"><i style="width:${pct(t.shield, t.shieldMax)}%;background:#7fe3ff"></i></div>
        <div class="row"><span class="dim">Range</span><span class="${inR ? 'good' : ''}">${fmt(r)}${reach ? (inR ? ' · in range' : ` · guns reach ${fmt(reach)}`) : ''}</span></div>
        <div class="row"><span class="dim">${t.disabled || t.feign ? 'Status' : t.dreadPay ? '<span class="gold">Deadly bounty</span>' : t.team === 'pirate' ? 'Bounty' : 'Hull'}</span><span>${t.disabled || t.feign ? '<span class="gold">Disabled: board it</span>' : t.team === 'pirate' ? fmt(t.bounty) : `${fmt(t.hull)} / ${fmt(t.hullMax)}`}</span></div>
        ${t.disabled && act.captureChance ? (() => { let c = 0; try { c = act.captureChance(S, t); } catch (e) { c = 0; } return `<div class="row"><span class="dim">Capture</span><span>${c > 0 ? `<span class="gold">${Math.round(c * 100)}% chance</span>${S.manual ? '' : ' · higher if you fly'}` : 'needs Boarding Pods'}</span></div>`; })() : ''}
        ${S.boarding && S.boarding.id === t.id ? `<div class="row sub"><span>Boarding</span><span>${Math.round(pct(S.boarding.t, S.boarding.total || 1))}%</span></div><div class="bar thin"><i style="width:${pct(S.boarding.t, S.boarding.total || 1)}%;background:var(--gold)"></i></div>` : ''}
        ${this.titanOddsHTML(S, t)}${S.manual ? this.demandHTML(S, t) : ''}
        ${(S.fleet || []).length && !t.escort && !t.disabled ? `<button class="sm" style="margin-top:6px;width:100%" data-act="fleetAttack" data-tip="Send the escorts after this ship">${S.fleetTarget === t ? 'Escorts attacking' : 'Escorts: attack this'}</button>` : ''}`);
    }
    if ($('tboost').hidden !== !d.burst && !this.anyTouchKey) $('tboost').hidden = !d.burst;
  }
  // Where the money has come from, lifetime: one thin stacked bar, numbers on hover.
  incomeBar(S) {
    const by = S.stats.by || {}, SRC = [['trade', 'Trade', '#ffd98a'], ['mission', 'Jobs', '#ffb070'], ['bounty', 'Bounties', '#ff7a6a'], ['survey', 'Surveys', '#7fe3ff'], ['find', 'Finds', '#e0b4ff'], ['tribute', 'Tribute', '#c9a0ff'], ['rescue', 'Rescues', '#9ff0b8'], ['duel', 'Duels', '#ff9ad0'], ['piracy', 'Piracy', '#d06a5a']];
    const tot = SRC.reduce((a, [k]) => a + Math.max(0, by[k] || 0), 0); if (tot <= 0) return '';
    const COST = [['upkeep', 'Escort upkeep'], ['fines', 'Fines, bribes and bar rounds'], ['fees', 'Port fees']];
    const tip = SRC.filter(([k]) => by[k] > 0).map(([k, n, c]) => `<span style="color:${c}">■</span> ${n} ${fmt(by[k])} · ${Math.round(by[k] / tot * 100)}%`).join('<br>') +
      COST.filter(([k]) => by[k] < 0).map(([k, n]) => `<br><span class="bad">■ ${n} −${fmt(-by[k])}</span>`).join('');
    const up = by.upkeep < 0 ? ` <span class="bad" style="font-size:11px">upkeep −${fmt(-by.upkeep)}</span>` : '';
    return `<div data-tip="${esc('Earned so far<br>' + tip)}" style="margin-top:7px"><div class="row sub"><span>Earnings by source${up}</span><span>${fmt(tot)}</span></div><div class="bar thin" style="display:flex">${SRC.map(([k, , c]) => by[k] > 0 ? `<i style="width:${by[k] / tot * 100}%;background:${c};border-radius:0"></i>` : '').join('')}</div></div>`;
  }
  storyLine(S) {
    const tl = this.taleLine(S); if (tl) return tl;
    const N = STORY.length || 4, st = S.story, m = S.missions.find(m => m.story);
    let paused = false; try { paused = !!(act.riftStatus && act.riftStatus(S).storyPaused); } catch (e) { paused = false; }
    if (paused) return { main: 'On hold', right: `${st.act}/${N}`, sub: 'The story waits while you ride with the pirates: its next act hunts one of theirs.', plain: 'Story on hold (pirate friend)' };
    if (st.done) return { main: 'Complete', right: `${N}/${N}`, sub: 'The Rim is quiet.', plain: 'Story complete' };
    if (m) { const to = m.dest != null ? planetById(S, m.dest).name : S.gal.systems[m.destSys].name; const t = m.title.replace(/^Story: /, ''); return { main: esc(t), right: `act ${m.story}/${N}`, sub: `${m.type === 'bounty' ? 'Hunt in' : 'Deliver to'} ${esc(to)}`, plain: `Story: ${t}` }; }
    const start = ECON.storyStart || 0;
    if (!st.offered && S.landings < start) { const n = start - S.landings; return { main: 'Not yet begun', right: `0/${N}`, sub: `Word reaches the bars after ${plural(n, 'more landing')}.`, plain: `Story in ${plural(n, 'landing')}` }; }
    const next = STORY[st.act];
    return { main: next ? esc(next.title) : 'The next act', right: `act ${st.act + 1}/${N}`, sub: 'Waiting at the next bar the ship visits.', plain: 'Story: next act waits at a bar' };
  }
  // Whose words these are, for a quotation the log gives without a name.
  logSpeaker(l) {
    if (l.who) return l.who; if (!/^["“]/.test(l.text)) return '';
    const S = this.S, m = S.missions.find(x => x.story) || S.missions.find(x => x.string);
    if (l.kind === 'crew') return 'Crew'; if (l.kind === 'muse') return 'You'; if (l.kind === 'hail' || l.kind === 'combat') return 'Comms';
    if ((l.kind === 'mission' || l.kind === 'story') && m) { const t = this.sceneFor(S, m); if (t && t.client) return t.client.split(',')[0]; }
    return l.kind === 'mission' || l.kind === 'story' ? 'Client' : l.kind === 'rep' ? 'Harbour office' : 'Voice';
  }
  logLine(l) { const who = this.logSpeaker(l); let t = gram(l.text).replace(/^the (?=[A-Z])/, 'The '); if (who && t.startsWith(who + ': ')) t = t.slice(who.length + 2); const nt = this.logNote.get(l); return `<div class="${l.kind}${l.ui ? ' uil' : ''}">${who ? `<b class="who">${esc(who)}</b> ` : ''}${esc(t)}${nt ? `<span class="lgn"> · ${esc(nt)}</span>` : ''}</div>`; }
  logGroups(max) {
    // routine buying and selling is in the docking strip; the log keeps what a person would tell someone
    const S = this.S; if (this.uiLog.length) this.uiLog = this.uiLog.filter(l => l.t <= S.t + 1).slice(0, 30);
    const src = this.uiLog.length ? [...S.log, ...this.uiLog].sort((a, b) => b.t - a.t) : S.log;
    const L = src.filter(l => this.logShow.has(l) || l.ui || (!((l.kind === 'trade' || l.kind === 'buy') && !/^(Bought a |You press)/.test(l.text)) && !/^(Course plotted|Captain's orders)/.test(l.text))), groups = [];
    for (let i = 0; i < L.length; i++) {
      const l = L[i], g = groups[groups.length - 1];
      if (g && Math.abs(g.t - l.t) < 0.03) g.lines.unshift(l);
      else { if (groups.length >= max) break; groups.push({ t: l.t, day: l.day, lines: [l] }); }
    }
    return groups.reverse();
  }
  guessPort(gr) { if (gr.lines.length < 2) return null; for (const l of gr.lines) { const m = l.text.match(/ at ([A-Z][A-Za-z' ]+?) for /) || l.text.match(/ delivered to ([A-Z][A-Za-z' ]+?)\. /); if (m) return m[1]; } return null; }

  // ------------------------------------------------------------ docking strip and the port
  openPort() { const S = this.S; if (S.mode !== 'docked') return; S.hold = true; this.dockOpen = true; this.closeDrawer(); this.cache.dockbody = null; this.last = 1; if (this.coachCur === 'dock') this.coachDone(); }
  closePort() { this.dockOpen = false; if (!this.S.auto.hold) this.S.hold = false; }
  // What kind of place a port is, in a few plain words.
  placeWords(pl, sys) {
    const T = { terran: 'temperate world', ocean: 'ocean world', desert: 'desert world', ice: 'ice world', volcanic: 'volcanic world', gas: 'gas-giant port', barren: 'airless mining world', station: 'space station' };
    const g = GOVS[pl.gov] || GOVS[sys.gov] || GOVS.none, who = (pl.gov || sys.gov) === 'none' ? 'independent, no government' : (pl.gov || sys.gov) === 'pir' ? 'a pirate haven' : `run by the ${g.name}`;
    if (!pl.inhabited) return 'Nobody lives here. The ship refuels and moves on.';
    return `${(T[pl.type] || pl.type + ' world').replace(/^./, c => c.toUpperCase())}, ${who}${sys.capital && sys.planets[0] === pl ? ', a capital' : ''}`;
  }
  namesOf(ids) { const n = ids.map(id => (COMMODITIES.find(c => c.id === id) || {}).name).filter(Boolean); return n.length > 2 ? `${n.slice(0, 2).join(', ')} and more` : n.join(' and '); }
  // Everything the captain did on this landing, in the order it happened: [text, figure, class].
  dockSteps(S, pl, docked) {
    const r = S.lastDockReport && S.lastDockReport.planet === pl.id && Math.abs(S.lastDockReport.t - this.dockKey) < 0.05 ? S.lastDockReport : null, out = [], sh = S.ship;
    const lines = S.log.filter(l => l.t >= this.dockKey - 0.02 && l.t <= this.dockKey + 0.02).reverse();
    const money = (n) => `${n >= 0 ? '+' : '−'}${fmt(Math.abs(n))}`;
    if (!pl.inhabited) { out.push(['Refuelled and cooled the drive', '', '']); return out; }
    if (r && !r.open) { out.push(['This port is closed to you. Fuel only: no trading, shops or jobs', '', 'bad']); return out; }
    if (r && r.fees) out.push(['Paid a landing fee', money(-r.fees), 'bad']);
    if (r && r.sold) { const was = this.dockCargo || {}, sold = Object.keys(was).filter(k => !sh.cargo[k] || sh.cargo[k].tons < was[k]), tons = sold.reduce((a, k) => a + was[k], 0) || r.tons;
      out.push([`Sold ${tons ? fmt(tons) + ' t of ' : ''}${this.namesOf(sold) || 'cargo'}`, r.profit ? `${money(r.profit)} profit` : fmt(r.sold), r.profit < 0 ? 'bad' : 'good']); }
    out.push(...this.pirDockSteps(S, pl, money));
    for (const l of lines) if (l.kind === 'explore') out.push([String(l.text).replace(` at ${pl.name}`, '').replace(/ for [\d.,kMB]+\.$/, '').replace(/ — surveyors pay [\d.,kMB]+\.$/, ': first visit, surveyors pay').replace(/\.$/, ''), (String(l.text).match(/([\d.,]+[kMB]?)\.$/) || [])[1] ? '+' + String(l.text).match(/([\d.,]+[kMB]?)\.$/)[1] : '', 'good']);
    if (r) for (const jb of r.jobs) if (!jb.accepted) out.push([`Finished a job: ${String(jb.title).replace(/^Story: /, '')}`, money(jb.pay || 0), 'good']);
    out.push([r && r.repair ? 'Refuelled and repaired the hull' : 'Refuelled', r && r.repair && r.repair.cost ? money(-r.repair.cost) : '', '']);
    if (r) for (const q of r.purchases) out.push([`${q.kind === 'bay' ? 'Fitted a' : q.kind === 'ship' ? 'Bought a bigger ship: the' : q.kind === 'escort' ? 'Hired an escort: the' : q.kind === 'refit' ? 'Shipyard refit:' : q.kind === 'baylevel' ? 'Improved a fitting:' : q.kind === 'escortRefit' ? 'Refitted the escort' : 'Installed a'} ${q.name}`, q.cost ? money(-q.cost) : '', '']);
    if (r && r.bought) { const mine = Object.keys(sh.cargo).filter(k => !sh.cargo[k].mission), tons = mine.reduce((a, k) => a + sh.cargo[k].tons, 0);
      let dest = null; const g = S.ap.goal && S.ap.goal.planet != null ? S.ap.goal.planet : null, m = /^Trading to (.+)$/.exec(S.ap.plan || '');
      try { if (g != null) dest = planetById(S, g); } catch (e) { dest = null; }
      let exp = 0; if (dest && dest.inhabited && dest.visitedOnce) for (const k of mine) { try { exp += (priceAt(S, dest, k) - (sh.cargo[k].cost || 0)) * sh.cargo[k].tons; } catch (e) { /* unknown good */ } }
      const where = dest ? dest.name : m ? m[1] : '';
      out.push([`Bought ${fmt(tons)} t of ${this.namesOf(mine) || 'cargo'}${where ? ` to sell at ${where}` : ''}${exp > 0 ? ` (expect about +${fmt(exp)})` : ''}`, money(-r.bought), '']); }
    if (r) for (const jb of r.jobs) if (jb.accepted) out.push([`Took a job: ${String(jb.title).replace(/^Story: /, '')}`, jb.pay ? `pays ${fmt(jb.pay)}` : '', '']);
    for (const l of lines) if (['rep', 'story', 'death', 'fleet'].includes(l.kind)) out.push([String(l.text).replace(/\.$/, ''), '', l.kind === 'death' ? 'bad' : '']);
    return out;
  }
  stripHTML(S, docked) {
    const pl = this.dockPl, sys = S.gal.systems[pl.sys], gov = GOVS[pl.gov] || GOVS[sys.gov] || GOVS.none;
    const steps = this.dockSteps(S, pl, docked), held = S.hold || S.auto.hold, ps = S.portStay, max = this.small ? 5 : 7;
    // the steps come up one at a time across the stay, so a person can follow them
    const span = ps && ps.secs ? Math.max(2, ps.secs * 0.75) : 2.4, el = docked && !held ? Math.max(0, S.t - (ps && ps.t0 != null ? ps.t0 : this.dockKey)) : 1e9;
    const shown = Math.min(steps.length, Math.max(1, Math.ceil((el / span) * steps.length)));
    let rows = steps.slice(0, shown); const extra = rows.length > max ? rows.length - (max - 1) : 0; if (extra) rows = [...rows.slice(0, max - 1), [`and ${extra} more`, '', 'dim']];
    const list = rows.map(([t, n, c], i) => `<div class="st ${c || ''} ${i === shown - 1 && shown < steps.length ? 'new' : ''}"><i>✓</i><span>${esc(t)}</span>${n ? `<b>${esc(n)}</b>` : ''}</div>`).join('');
    const net = this.dockNet != null && Math.abs(this.dockNet) >= 1 && shown >= steps.length ? `<div class="st net ${this.dockNet >= 0 ? 'good' : 'bad'}"><i></i><span>This visit, in all</span><b>${this.dockNet >= 0 ? '+' : '−'}${fmt(Math.abs(this.dockNet))} credits</b></div>` : '';
    const first = docked && pl.inhabited && (this.prefs.dockHelp || 0) < 4 && !this.prefs.introOff;
    const help = first ? `<div class="sthelp">Teller trades here for you, then launches. Press <b>Open port</b> to buy and sell yourself, or <b>Stay docked</b> to keep the ship here.</div>` : '';
    const plan = this.plainPlan(S), hag = this.hagOn && docked ? (() => { const h = this.hagOn, H = h.hard; return `<div class="hag"><span><b class="hagk">Haggle?</b> The buyer offers ${fmt(h.profit || 0)} profit${h.moodName ? `, and he is <b>${esc(String(h.moodName).toLowerCase())}</b>` : ''}. You can ask for more.${h.patience != null ? ` <span class="faint" data-tip="This port's patience: each press lowers it for a while">${pips(h.patience, 2)}</span>` : ''}</span><span class="hagb"><button class="sm" data-act="haggle" data-v="take" data-tip="Take the price as it stands">Take it</button><button class="sm gold" data-act="haggle" data-v="press" data-tip="${h.read === false ? `The buyer is ${esc(String(h.moodName || 'steady').toLowerCase())}. The Captain's Book skill Read the Buyer shows his odds.` : `${Math.round(h.odds * 100)}% he comes up ${fmt(h.gain)}; otherwise he lowers his offer by ${fmt(h.loss)}`}">${h.read === false ? 'Ask for more' : `Ask for more · ${Math.round(h.odds * 100)}% chance of +${fmt(h.gain)}, else −${fmt(h.loss)}`}</button>${H ? `<button class="sm danger" data-act="haggle" data-v="hard" data-tip="${h.read === false ? 'He may walk.' : `${Math.round(H.odds * 100)}% he comes up ${fmt(H.gain)}.`} If he walks you lose ${fmt(H.loss)} and this port pays ${Math.round((1 - (H.sour || 0.9)) * 100)}% less for ${Math.round((H.sourSecs || 1500) / 60)} minutes">${h.read === false ? 'Demand more, and risk worse prices here' : `Demand more · ${Math.round(H.odds * 100)}% chance of +${fmt(H.gain)}, else −${fmt(H.loss)} and worse prices here`}</button>` : ''}</span></div>`; })() : '';
    const ft = !docked ? `<span>Launched${plan ? `. ${esc(plan)}` : ''}</span><div class="bar"><i id="stripbar"></i></div>`
      : `<span id="stripcount">${held ? 'Holding in port until you press Launch' : 'Launching'}</span><div class="bar"><i id="stripbar"></i></div>
         <span class="stbtns">${held ? `<button class="gold" data-act="launch">Launch</button>` : `<button class="${S.hold ? 'on' : ''}" data-act="striphold" data-tip="Keep the ship docked until you press Launch">Stay docked</button>`}${pl.inhabited ? `<button class="gold" data-act="openport" data-tip="Open the port: market, shipyard, outfitter and bar <kbd>O</kbd>">Open port</button>` : ''}</span>`;
    return `<div class="hd">${IC.anchor}<div><b>${docked ? 'Docked at' : 'Left'} ${esc(pl.name)}</b><span class="sub"><span style="color:${gov.color}">◆</span> ${esc(this.placeWords(pl, sys))}</span></div></div>
      ${docked && pl.inhabited && pl.services && !(S.lastDockReport && S.lastDockReport.open === false) ? `<div class="svc"><span class="faint">Here:</span>${[['trade', 'Market', pl.services.trade], ['bays', 'Outfitter', pl.services.outfit], ['ship', 'Shipyard', pl.services.ship], ['bar', 'Bar and jobs', pl.services.bar]].filter(x => x[2]).map(([k, n]) => `<button class="sm ${k === 'bar' && this.barWaiting(S, pl) ? 'gold' : ''}" data-act="portTab" data-v="${k}">${n}${k === 'bar' && this.barWaiting(S, pl) ? ` <span class="dot">${this.barWaiting(S, pl)}</span>` : ''}</button>`).join('')}</div>` : ''}
      ${help}<div class="steps">${list}${net}</div>${hag}<div class="ft">${ft}</div>`;
  }
  // The captain's intention as a plain sentence: where next, and what for.
  plainPlan(S) {
    const ap = S.ap, plan = ap.plan || '', sh = S.ship, gp = ap.goal && ap.goal.planet != null ? (() => { try { return planetById(S, ap.goal.planet); } catch (e) { return null; } })() : null;
    const route = ap.route || [], dest = gp ? gp.name : route.length ? S.gal.systems[route[route.length - 1]].name : '';
    const cargo = this.namesOf(Object.keys(sh.cargo).filter(k => !sh.cargo[k].mission)), why = this.planWhy(S, plan, cargo);
    return dest ? `Next: ${dest}${why ? ', ' + why : ''}` : why ? why.replace(/^./, c => c.toUpperCase()) : '';
  }
  planWhy(S, plan, cargo) {
    let m;
    if ((m = /^Trading to /.exec(plan))) return cargo ? `to sell ${cargo}` : 'to trade';
    if ((m = /^(?:Mission|Job): (?:Story: )?(.+)$/.exec(plan))) return `for the job "${m[1]}"`;
    if (/^Delivering to /.test(plan)) return 'to deliver a job';
    if (/^Hunting: /.test(plan)) return `to hunt ${plan.replace(/^Hunting: /, '')} for the bounty`;
    if (/^Hunting pirates/.test(plan)) return 'to hunt pirates for their bounties';
    if (/^Patrolling/.test(plan)) return 'waiting for pirates to hunt';
    if (/^Closing on the target/.test(plan)) return 'closing on the bounty target';
    if (/^Shopping at /.test(plan)) return 'to buy the next upgrade';
    if (/^Scouting for markets/.test(plan)) return 'to find a port to trade with';
    if (/^Exploring uncharted/.test(plan)) return 'to chart a system nobody has visited';
    if (/^Surveying toward/.test(plan)) return 'to survey it and sell the data';
    if (/^Surveying /.test(plan)) return 'scanning it for survey data to sell';
    if (/^Following your course|^Plotted course/.test(plan)) return 'on the course you plotted';
    if (/^Putting in at|^Making for port/.test(plan)) return 'to refuel, repair and trade';
    if (/^Out of fuel/.test(plan)) return 'out of fuel: landing to refill';
    if (/^Blind jump/.test(plan)) return 'by a blind jump, off the lanes';
    if (/^Drifting on/.test(plan)) return 'looking for work';
    return '';
  }
  planetDesc(pl, sys) {
    const S = this.S, ev = this.eventsOn(S, pl)[0];
    const state = pl.closed ? 'closed' : pl.tribute ? 'tribute' : pl.plague ? 'plague' : ev ? ev.kind : pl.black ? 'black' : undefined;
    try { const t = LORE.describePlanet({ type: pl.type, gov: pl.gov || sys.gov, tech: pl.tech, pop: pl.pop, capital: !!sys.capital && sys.planets[0] === pl, inhabited: pl.inhabited, state }, LORE.rngFrom(((pl.seed ^ 0x51ed) >>> 0))); if (t) return t; } catch (e) { /* no library */ }
    return pl.inhabited ? `${An(pl.type)} world of ${fmt(pl.pop)} million.` : 'Nobody lives here.';
  }
  marketNote(pl) {
    const rs = COMMODITIES.map(c => [c.name, pl.prices[c.id]]).sort((a, b) => a[1] - b[1]);
    const out = []; if (rs[0][1] < 0.86) out.push(`exports ${rs[0][0]}`); if (rs[rs.length - 1][1] > 1.2) out.push(`imports ${rs[rs.length - 1][0]}`);
    return out.join(' · ');
  }
  hopsFrom(S) { const hops = new Map([[S.sysId, 0]]), q = [S.sysId], sys = S.gal.systems; while (q.length) { const c = q.shift(); for (const l of sys[c].links) if (!hops.has(l)) { hops.set(l, hops.get(c) + 1); q.push(l); } } return hops; }
  reasonBtn(label, a, v, why, cls = '', extra = '') { return `<button class="sm ${cls}" data-act="${a}" data-v="${v}" ${extra} ${why ? 'disabled' : ''}>${label}</button>${why ? `<span class="why">${why}</span>` : ''}`; }
  dock(S) {
    const pl = S.dockedAt; if (!pl) return;
    const sh = S.ship, sys = S.gal.systems[pl.sys], sv = pl.services || {}, gov = GOVS[pl.gov] || GOVS[sys.gov] || GOVS.none;
    const acc = this.access(S, pl), open = acc.open !== false, bays = sh.bays || [];
    const tabs = !open ? [] : [['trade', 'Commodities'], ['bays', 'Bays'], ['outfit', 'Outfitter'], ['ship', 'Shipyard'], ['bar', 'Bar & Crew']]
      .filter(([k]) => k === 'trade' ? sv.trade : k === 'outfit' ? sv.outfit : k === 'bays' ? sv.outfit && act.bayInfo && bays.length : k === 'ship' ? sv.ship : sv.bar);
    if (!tabs.find(t => t[0] === this.tab)) this.tab = tabs[0] ? tabs[0][0] : 'trade';
    const mk = pl.inhabited ? this.marketNote(pl) : '', evs = this.eventsOn(S, pl);
    const sour = pl.sourT > S.t;
    const tags = [sour ? `<span class="tag warn" data-tip="A buyer walked away from you here: prices are a tenth worse for ${this.mmss(pl.sourT - S.t)}">sour · ${this.mmss(pl.sourT - S.t)}</span>` : '', sys.capital ? '<span class="tag goldt">capital</span>' : '', pl.black ? '<span class="tag" data-tip="Contraband is bought and sold here">black market</span>' : '',
      pl.plague ? '<span class="tag warn" data-tip="Quarantine fees to land">grey fever</span>' : '', pl.tribute ? '<span class="tag goldt">pays you tribute</span>' : '',
      ...evs.map(e => `<span class="tag goldt" data-tip="${esc(e.desc || '')}">${esc((EVENTS[e.kind] || {}).name || e.kind)}</span>`)].join('');
    const hotHere = !!(S.hot && S.hot[pl.gov]);
    const notes = [hotHere ? '<span class="bad">Contraband in the hold is illegal here: customs may seize it</span>' : '', !open ? `<span class="bad">${esc(acc.why || 'This port is closed to you')}</span>` : '', acc.fee ? `<span class="bad">Landing fee ${fmt(acc.fee)}: ${esc(acc.why)}</span>` : '',
      acc.discount ? `<span class="good">${esc(acc.statusName || 'In good standing')}: ${Math.round(acc.discount * 100)}% back on outfits, ships and shipyard upgrades</span>` : ''].filter(Boolean).join(' · ');
    this.put('dockhead', `<div class="t"><b>${esc(pl.name)}</b><span class="tag" style="color:${gov.color};border-color:${gov.color}88">${gov.name}</span>${tags}
        <span class="ctl"><button class="chk ${S.auto.hold ? 'on' : ''}" data-act="hold" data-tip="Stop at every port until you launch"><i></i>Wait at every port</button><button class="sm gold" data-act="launch">Launch</button><button class="sm" data-act="closeport" aria-label="Close" data-tip="Back to the view <kbd>O</kbd>">✕</button></span></div>
      <div class="meta">${pl.inhabited ? `${esc(pl.type)} ${pl.type === 'station' ? '' : 'world'} · tech <span class="pips">${[1, 2, 3, 4, 5, 6].map(i => `<i class="${i <= pl.tech ? 'f' : ''}"></i>`).join('')}</span> ${pl.tech} · ${fmt(pl.pop)}M people${mk ? ' · ' + mk : ''}` : 'Uninhabited. The drive cools and the tanks refill.'}</div>
      ${notes ? `<div class="meta">${notes}</div>` : ''}${pl.inhabited ? `<p class="desc">${esc(this.planetDesc(pl, sys))}</p>` : ''}`);
    this.put('tabs', tabs.map(([k, n]) => `<button data-act="tab" data-v="${k}" class="${this.tab === k ? 'on' : ''}">${n}${k === 'bays' && bays.some(b => !b.id) ? ' <span class="gold">•</span>' : ''}</button>`).join(''));
    this.put('dockfoot', `<span><span class="dim">Credits</span> <b class="gold">${fmt(S.credits)}</b> &nbsp; <span class="dim">Hold</span> ${cargoUsed(sh)}/${sh.d.cargo} t &nbsp; <span class="dim hide-s">Outfits</span> <span class="hide-s">${sh.d.mass}/${sh.d.space} t</span></span><span class="dim">${S.hold || S.auto.hold ? 'Holding until you launch' : ''}</span>`);
    const sig = [this.tab, pl.id, Math.round(S.credits / 20), sh.type, sh.outfits.length, cargoUsed(sh), S.missions.length, Math.floor(S.day / 2), Object.values(S.refit || {}).join('.'), this.small,
      bays.map(b => (b.id || '-') + (b.lvl || '')).join(','), (S.fleet || []).map(r => r.tier || 0).join(''), this.baySlot, this.bayKind, (S.fleet || []).length, S.fleetOrder, (S.leads || []).length, S.barRumour && S.barRumour.bought, open, evs.length, Math.round((S.rep && S.rep[pl.gov]) || 0)].join('|');
    if (this.cache.dockbody !== sig && !(this.press && $('dockbody').contains(this.press))) {
      this.cache.dockbody = sig;
      let html = '';
      if (!open) html = this.closedPort(S, pl, acc);
      else if (!tabs.length) html = '<p class="dim">There is nothing here but rock and quiet. Launch when you are ready.</p>';
      else if (this.tab === 'trade') html = this.tradeTab(S, pl);
      else if (this.tab === 'bays') html = this.baysTab(S, pl);
      else if (this.tab === 'outfit') html = this.outfitTab(S, pl);
      else if (this.tab === 'ship') html = this.shipTab(S, pl);
      else html = gram(this.barTab(S, pl));
      $('dockbody').innerHTML = html;
    }
    if (this.tab === 'bays') this.drawBayPortrait();
  }
  tradeTab(S, pl) {
    const sh = S.ship, free = sh.d.cargo - cargoUsed(sh), rows = act.market(S, pl);
    let sellable = 0;
    const html = rows.map(r => {
      const held = sh.cargo[r.id], have = held ? held.tons : 0, p = r.price; sellable += have;
      const why = !r.trades ? 'Not traded here' : free <= 0 ? 'Hold is full' : S.credits < p ? `Need ${fmt(p - S.credits)} more` : '';
      const gain = have && held.cost ? (p - held.cost) / held.cost : null, b = r.best;
      const tags = `${r.illegalHere ? ' <span class="tag warn" data-tip="Contraband under this government: customs will fine you for it">illegal here</span>' : r.contraband ? ' <span class="tag" data-tip="Contraband under some governments">contraband</span>' : ''}${r.event ? ` <span class="tag goldt">${esc((EVENTS[r.event] || {}).name || r.event)}</span>` : ''}`;
      return `<tr class="${r.trades ? '' : 'locked'}"><td><span ${this.blurb('comm:' + r.id) ? `data-tip="${esc(this.blurb('comm:' + r.id))}"` : ''}>${esc(r.name)}</span>${tags}</td>
        <td class="n">${r.trades ? `<span class="${r.ratio < 0.85 ? 'good' : r.ratio > 1.2 ? 'bad' : ''}">${fmt(p)}</span><br><small class="hide-s">${r.ratio < 0.85 ? 'cheap' : r.ratio > 1.2 ? 'dear' : 'fair'} · ${Math.round(r.ratio * 100)}% of usual</small>` : '<span class="faint">–</span>'}</td>
        <td class="n">${have ? `${have} t` : '<span class="faint">–</span>'}${have && held.hot ? `<br><small class="bad" data-tip="Stolen: ${esc(this.hotSaleWords(S, pl))}">${fmt(Math.min(held.hot, have))} t stolen</small>` : ''}${gain != null && r.trades ? `<br><small class="${gain >= 0 ? 'good' : 'bad'}">${gain >= 0 ? '+' : ''}${Math.round(gain * 100)}% here</small>` : ''}</td>
        <td>${b && (b.margin > 0 || !r.trades) ? `${esc(b.name)}<br><small><span class="good">${fmt(b.price)}${r.trades ? ` · +${Math.round(b.pct * 100)}%` : ''}</span><span class="hide-s"> · ${plural(b.jumps, 'jump')}</span></small>` : b ? '<small>No better price charted</small>' : '<small>No other market charted</small>'}</td>
        <td class="act">${r.trades ? `<button class="sm hide-btn-s" data-act="buyCargo" data-v="${r.id}" data-n="1" ${why ? 'disabled' : ''}>+1</button> <button class="sm" data-act="buyCargo" data-v="${r.id}" data-n="999" ${why ? 'disabled' : ''}>Fill</button>${why ? `<span class="why">${why}</span>` : ''}` : '<span class="why" style="color:var(--faint)">Not traded here</span>'}</td></tr>`;
    }).join('');
    const mt = Object.values(sh.cargo).filter(c => c.mission).reduce((a, c) => a + c.tons, 0);
    return `<table><tr><th>Commodity</th><th class="n">Price here</th><th class="n">In hold</th><th>Best known sale</th><th class="n">Buy</th></tr>${html}</table>
      <div style="margin-top:12px;gap:14px;align-items:center" class="row"><span class="dim">Hold ${cargoUsed(sh)}/${sh.d.cargo} t${mt ? ` (${mt} t is job cargo)` : ''}. Teller trades for you; buy and sell by hand if you prefer.${this.hotTons(S) ? `<br><span class="bad">${fmt(this.hotTons(S))} t stolen, without papers:</span> ${esc(this.hotSaleWords(S, pl))}.` : ''}</span>
      <span style="text-align:right;flex:none">${this.reasonBtn('Sell everything', 'sellAll', '', sellable ? '' : 'Nothing to sell')}</span></div>`;
  }
  deltas(S, type, outfits, base) {
    const d = derive(type, outfits, S), out = [];
    const add = (name, a, b, unit = '') => { if (Math.round(a * 10) !== Math.round(b * 10)) out.push(`<span class="delta ${b > a ? 'good' : 'bad'}">${name} ${fmt(a)} → ${fmt(b)}${unit}</span>`); };
    add('Firepower', base.dps, d.dps, '/s'); add('Shield', base.shield, d.shield); add('Hull', base.hull, d.hull); add('Speed', base.speed, d.speed);
    add('Turn', base.turn * 10, d.turn * 10); add('Cargo', base.cargo, d.cargo, ' t'); add('Range', Math.floor(base.fuel / base.jumpCost), Math.floor(d.fuel / d.jumpCost), ' jumps'); add('Survey', base.scan, d.scan); add('Bunks', base.bunks, d.bunks);
    return out.join('');
  }
  outfitWhy(S, k) {
    const sh = S.ship, o = OUTFITS[k], d = sh.d;
    try { const lock = act.outfitLock ? act.outfitLock(S, k) : ''; if (lock) return lock; } catch (e) { /* older sim */ }
    if (o.max && (d.cnt[k] || 0) >= o.max) return `Limit of ${o.max} fitted`;
    if (o.kind === 'weapon' && d.weapons.length >= SHIPS[sh.type].guns) return `No free gun mount (${d.weapons.length}/${SHIPS[sh.type].guns})`;
    if (d.mass + o.mass > SHIPS[sh.type].space) return `No space: needs ${o.mass} t, ${SHIPS[sh.type].space - d.mass} t free`;
    if (!fits(sh.type, sh.outfits, k)) return 'Will not fit';
    if (S.credits < o.cost) return `Need ${fmt(o.cost - S.credits)} more`;
    return '';
  }
  outfitTab(S, pl) {
    const sh = S.ship, list = G.stocks(pl, 'outfit').filter(k => OUTFITS[k] && !OUTFITS[k].bay), order = ['Weapons', 'Defence', 'Engines', 'Systems'];
    const row = (k, locked) => { const o = OUTFITS[k], own = sh.d.cnt[k] || 0, why = locked ? '' : this.outfitWhy(S, k);
      const cmp = locked ? '' : this.deltas(S, sh.type, [...sh.outfits, k], sh.d);
      return `<tr class="${locked ? 'locked' : ''}"><td><b>${o.name}</b>${own ? ` <span class="tag">×${own}</span>` : ''}<br><small>${this.outfitText(o)}</small>${this.blurb(k) ? `<br><small class="lore">${esc(this.blurb(k))}</small>` : ''}${cmp ? `<div style="margin-top:2px">${cmp}</div>` : ''}</td>
        <td class="n">${o.mass} t</td><td class="n ${!locked && S.credits < o.cost ? 'bad' : ''}">${fmt(o.cost)}</td>
        <td class="act">${locked ? `<span class="why" style="color:var(--dim)">Tech ${OUTFIT_TECH[k]} port</span>` : `<button class="sm" data-act="buyOutfit" data-v="${k}" ${why ? 'disabled' : ''}>Buy</button>${own ? ` <button class="sm" data-act="sellOutfit" data-v="${k}" data-tip="Sells for ${fmt(o.cost * 0.6)}">Sell</button>` : ''}${why ? `<span class="why">${why}</span>` : ''}`}</td></tr>`; };
    let html = `<div class="dim" style="margin-bottom:6px">Outfit space <b style="color:var(--ink)">${sh.d.mass}/${sh.d.space} t</b> · Gun mounts <b style="color:var(--ink)">${sh.d.weapons.length}/${SHIPS[sh.type].guns}</b><br>Fitted: ${Object.entries(sh.d.cnt).map(([k, n]) => `${OUTFITS[k].name}${n > 1 ? ' ×' + n : ''}`).join(', ') || 'nothing'}</div><table><tr><th>Outfit</th><th class="n">Mass</th><th class="n">Price</th><th></th></tr>`;
    for (const grp of order) { const ks = list.filter(k => OUTFITS[k] && KIND_GROUP[OUTFITS[k].kind] === grp); if (!ks.length) continue; html += `<tr class="grp"><td colspan="4">${grp}</td></tr>` + ks.map(k => row(k, false)).join(''); }
    // owned outfits this port does not stock can still be sold
    const stray = Object.keys(sh.d.cnt).filter(k => !list.includes(k) && !OUTFITS[k].bay);
    if (stray.length) html += `<tr class="grp"><td colspan="4">Fitted, not sold here</td></tr>` + stray.map(k => { const o = OUTFITS[k]; return `<tr><td><b>${o.name}</b> <span class="tag">×${sh.d.cnt[k]}</span><br><small>${this.outfitText(o)}</small></td><td class="n">${o.mass} t</td><td class="n">${fmt(o.cost * 0.6)}</td><td class="act"><button class="sm" data-act="sellOutfit" data-v="${k}">Sell</button></td></tr>`; }).join('');
    const locked = Object.keys(OUTFIT_TECH).filter(k => OUTFITS[k] && !OUTFITS[k].bay && OUTFIT_TECH[k] > pl.tech).sort((a, b) => OUTFIT_TECH[a] - OUTFIT_TECH[b] || OUTFITS[a].cost - OUTFITS[b].cost);
    if (locked.length) html += `<tr class="grp"><td colspan="4">Not stocked here: this port's tech is too low</td></tr>` + locked.map(k => row(k, true)).join('');
    return html + '</table>';
  }
  outfitText(o) {
    if (o.kind === 'weapon') return `${o.dmg} damage · ${(o.dmg / o.reload).toFixed(0)}/s · range ${o.range}${o.turret ? ' · turret' : ''}${o.shot === 'missile' ? ' · homing' : ''}${o.shot === 'beam' ? ' · beam' : ''}${o.shieldBonus ? ' · strips shields' : ''}`;
    if (o.shield) return `+${fmt(o.shield)} shield`; if (o.hull) return `+${fmt(o.hull)} hull`;
    if (o.cargo) return `+${o.cargo} t cargo`; if (o.fuel) return `+${o.fuel / JUMP_FUEL} jump of fuel`;
    if (o.speed) return `+${Math.round(o.speed * 100)}% speed, +${Math.round(o.accel * 100)}% thrust`; if (o.turn) return `+${Math.round(o.turn * 100)}% turning`;
    return o.desc || '';
  }
  // The same deal the sim makes: outfits that fit move across, the rest are sold at half price.
  shipDeal(S, k) {
    const sh = S.ship, kept = [], sold = [];
    for (const x of sh.outfits.slice().sort((a, b) => OUTFITS[b].cost - OUTFITS[a].cost)) (fits(k, kept, x) ? kept : sold).push(x);
    const trade = SHIPS[sh.type].cost * 0.7, refund = sold.reduce((a, x) => a + OUTFITS[x].cost * 0.5, 0);
    return { kept, sold, trade, refund, net: Math.round(SHIPS[k].cost - trade - refund) };
  }
  shipTab(S, pl) {
    const sh = S.ship, stock = G.stocks(pl, 'ship').filter(k => PLAYER_SHIPS.includes(k)), hops = this.hopsFrom(S), cur = sh.d;
    const stat = (name, a, b, unit = '') => { const df = Math.round(b - a); return `<div><small>${name}</small><b>${fmt(b)}${unit} ${df ? `<em class="${df > 0 ? 'good' : 'bad'}">${df > 0 ? '▲' : '▼'}${fmt(Math.abs(df))}</em>` : ''}</b></div>`; };
    const card = (k) => {
      const b = SHIPS[k], mine = k === sh.type, locked = !stock.includes(k), deal = mine ? null : this.shipDeal(S, k), d = mine ? cur : derive(k, deal.kept, S);
      let foot;
      if (mine) foot = `<span class="dim">This is your ship.</span>`;
      else if (locked) {
        let near = null; for (const s of S.gal.systems) for (const p of s.planets) if (p.visitedOnce && p.services && p.services.ship && p.tech >= SHIP_TECH[k]) { const h = hops.get(s.id); if (h != null && (!near || h < near.h)) near = { p, h }; }
        foot = `<span class="dim">Sold at tech ${SHIP_TECH[k]} shipyards. ${near ? `Nearest charted: <b style="color:var(--ink)">${esc(near.p.name)}</b>, ${plural(near.h, 'jump')}.` : 'None charted yet.'}</span>`;
      } else {
        const net = act.shipPrice ? act.shipPrice(S, k) : deal.net, list = SIM.hullPrice ? SIM.hullPrice(S, k) : b.cost; deal.net = net;
        const lic = this.licence(S, k), why = lic ? `Needs ${lic}` : S.credits < deal.net ? `Need ${fmt(deal.net - S.credits)} more` : '';
        foot = `<span><b class="${why ? 'bad' : 'gold'}">${fmt(Math.max(0, deal.net))}</b> <small>after ${fmt(deal.trade)} trade-in${deal.sold.length ? ` and ${plural(deal.sold.length, 'outfit')} sold that will not fit` : ''} · list ${fmt(list)}</small></span>
          <span style="text-align:right">${this.reasonBtn('Buy', 'buyShip', k, why, 'gold')}</span>`;
      }
      return `<div class="card shipc ${mine ? 'cur' : ''} ${locked && !mine ? 'lock' : ''}"><div class="pic"><img src="${sprite(k)}" alt="${esc(b.name)}" loading="lazy"></div>
        <div><h4>${b.name}${mine ? ' <span class="tag" style="color:var(--cyan);border-color:var(--cyan)">yours</span>' : ''}${locked && !mine ? ` <span class="tag">tech ${SHIP_TECH[k]}</span>` : ''}</h4><p>${esc(this.blurb(k))}</p>
          <div class="cmp">${stat('Hull', cur.hull, d.hull)}${stat('Shield', cur.shield, d.shield)}${stat('Cargo', cur.cargo, d.cargo, ' t')}${stat('Guns', SHIPS[sh.type].guns, b.guns)}${stat('Outfits', cur.space, d.space, ' t')}${stat('Speed', cur.speed, d.speed)}${stat('Bays', SHIPS[sh.type].turrets || 0, b.turrets || 0)}${stat('Range', Math.floor(cur.fuel / cur.jumpCost), Math.floor(d.fuel / d.jumpCost), ' j')}</div></div>
        <div class="buy">${foot}</div></div>`;
    };
    const idx = hullRank(sh.type);
    const order = [...PLAYER_SHIPS].sort((a, b) => (a === sh.type ? -1 : b === sh.type ? 1 : 0) || (stock.includes(b) - stock.includes(a)) || (PLAYER_SHIPS.indexOf(a) - PLAYER_SHIPS.indexOf(b)))
      .filter(k => k === sh.type || PLAYER_SHIPS.indexOf(k) > idx);
    let html = `<p class="dim" style="margin-bottom:10px">Figures are what you would fly away in, with the outfits that carry over, against your ship today.</p>` + order.map(card).join('');
    // (numbered refits are retired: yard work is in Upgrades)
    return html;
  }
  boardJobs(S, pl) {
    try { if (act.board) return act.board(S, pl) || []; if (SIM.boardFor) return SIM.boardFor(S, pl) || []; } catch (e) { /* fall through */ }
    const k = Object.keys(S.boards).filter(k => k.startsWith(pl.id + ':')); return k.length ? S.boards[k[k.length - 1]] : [];
  }
  barTab(S, pl) {
    const jobs = this.boardJobs(S, pl), sh = S.ship, lim = safeLimit(S), free = sh.d.cargo - cargoUsed(sh);
    const pax = S.missions.filter(m => m.type === 'pass').reduce((a, m) => a + (m.pax || 0), 0);
    const whyOf = (m) => S.missions.length >= 4 ? 'Books are full (4/4)' : m.type === 'cargo' && m.tons > free ? `Needs ${m.tons} t free in the hold` : m.type === 'pass' && pax + m.pax > sh.d.bunks ? `Needs ${plural(m.pax, 'bunk')}; ${sh.d.bunks - pax} free` : '';
    let rum = null; try { rum = act.rumour ? act.rumour(S, pl) : null; } catch (e) { rum = null; }
    const rc = act.roundCost ? act.roundCost(S) : 0, rwhy = !rum ? 'Nobody is talking' : rum.bought ? 'They have said their piece' : (S.leads || []).length ? 'You are already chasing a lead' : S.credits < rc ? `Need ${fmt(rc - S.credits)} more` : '';
    const bar = this.barScene(S, pl);
    const tf = bar.sp ? { html: this.face(this.fromSpeaker(bar.sp), 'br'), name: bar.sp.name } : this.tenderFace(pl, 'br', bar.tender);
    let html = `<h3 style="margin-bottom:6px">${esc(bar.name)}</h3><div class="flav"><div class="tender">${tf.html}${tf.name ? `<small>${esc(tf.name)}</small>` : ''}</div>${bar.parts.map(x => `<p class="scene sm">${esc(x)}</p>`).join('')}${rum ? `<p class="scene sm">Someone at the counter leans in: <i>${esc(rum.text)}</i></p>` : ''}
      ${act.buyRound ? `<div class="row" style="margin-top:8px;align-items:center"><small>Stand the bar a round and somebody will remember a lead worth following.</small><span style="text-align:right;flex:none">${this.reasonBtn(`Buy a round · ${fmt(rc)}`, 'buyRound', '', rwhy)}</span></div>` : ''}</div>`;
    // the story and the powers' contracts: somebody in a booth, with something to say
    const forked = new Set(), told = jobs.filter(m => m.story || m.string), doneFork = {};
    for (const m of told) {
      forked.add(m);
      const fk = m.string && m.branch ? m.string + m.step : null; if (fk) { if (doneFork[fk]) continue; doneFork[fk] = 1; }
      const t = this.sceneFor(S, m), g = m.string ? (GOVS[m.string] || GOVS.none) : null, fork = fk && told.filter(x => x.string === m.string && x.step === m.step && x.branch).length > 1;
      html += `<div class="card scenecard" style="${g ? `border-color:${g.color}88` : 'border-color:rgba(224,180,255,.55)'}"><small class="kick" style="${g ? `color:${g.color}` : ''}">${esc(t.arc)} · ${t.kind === 'story' ? 'act' : 'job'} ${t.n} of ${t.N}${t.client ? ` · ${esc(t.client)}` : ''}</small>
        <div class="scenehead sm">${t.client ? this.clientFace(S, t, 'md') : ''}<div><h4>${esc(fork ? 'A choice to make' : t.title)}</h4><p class="scene sm">${esc(this.firstSentence(fork ? (t.dilemma || t.offer) : t.offer))}</p></div></div>
        <div class="row" style="align-items:center"><span class="sub">${fork ? 'Two roads. Only you can take the second.' : `→ ${esc(this.jobWhere(S, m))}${m.jumps ? ` · ${plural(m.jumps, 'jump')}` : ''} · <b class="gold">${fmt(m.pay)}</b>`}</span><button class="sm gold" data-act="scene" data-v="${m.id}">Hear ${t.client ? 'them' : 'it'} out</button></div></div>`;
    }
    const rest = jobs.filter(m => !forked.has(m));
    if (!rest.length && !forked.size) html += '<p class="dim">Nobody is hiring today.</p>';
    else if (rest.length) html += `<table><tr><th>Job</th><th>Where</th><th class="n">Pay</th><th></th></tr>` + rest.map(m => {
      const ds = S.gal.systems[m.destSys], hot = ds.danger > lim + 0.05, tg = this.jobTags(S, m);
      return `<tr><td><b>${esc(m.title.replace(/^Story: /, ''))}</b>${tg ? ' ' + tg : ''}${m.blurb ? `<br><small>${esc(m.blurb)}</small>` : ''}</td>
        <td>${esc(this.jobWhere(S, m))}<br><small>${m.jumps ? plural(m.jumps, 'jump') : 'here'}${hot ? ' · <span class="bad">dangerous space</span>' : ''}</small></td>
        <td class="n gold">${fmt(m.pay)}</td><td class="act">${this.reasonBtn('Accept', 'accept', m.id, whyOf(m))}</td></tr>`; }).join('') + '</table>';
    // captains for hire, and the fleet
    const offers = act.hireOffers ? act.hireOffers(S, pl) : [], max = WORLD.fleetMax || 3, fl = S.fleet || [];
    if (offers.length || fl.length) {
      html += `<h3 style="margin:18px 0 4px">Escorts ${fl.length}/${max}</h3>` + this.fleetHTML(S);
      if (offers.length) html += `<table><tr><th>For hire</th><th class="n">Strength</th><th class="n">Per day</th><th></th></tr>` + offers.map(o => {
        const why = fl.length >= max ? `Fleet is full (${max})` : S.credits < o.cost ? `Need ${fmt(o.cost - S.credits)} more` : '';
        return `<tr><td><div style="display:flex;gap:10px;align-items:center"><img src="${sprite(o.type)}" alt="" style="width:38px;height:38px;object-fit:contain"><span><b>${esc(o.name)}</b>${o.volunteer ? ' <span class="tag goldt" data-tip="A captain who loves your name: no signing fee, a day\'s pay to start">Volunteer</span>' : ''}<br><small>${esc((o.rank ? o.rank + ' ' : '') + o.hull)}</small>${(() => { let l = ''; const ctx = { name: LORE.the(o.name), hull: o.hull, amount: o.fee }, seed = G.hashStr(o.key); try { if (o.volunteer) l = this.lore(`renown.${pl.people || 'human'}.volunteer.love`, ctx, seed); if (!l) l = this.lore('bar.hire', ctx, seed); } catch (e) { l = ''; } return l ? `<br><small class="lore">${esc(l)}</small>` : ''; })()}${o.volunteer ? '<br><small class="good">They love the name: no signing fee, just a day\'s pay</small>' : ''}</span></div></td>
          <td class="n">${Math.round(o.frac * 100)}%<br><small>of your ship</small></td><td class="n gold">${fmt(o.fee)}</td><td class="act">${this.reasonBtn(`Hire · ${fmt(o.cost)}`, 'hire', o.key, why)}</td></tr>`; }).join('') + '</table>';
    }
    return html;
  }
  // ------------------------------------------------------------ galaxy chart
  openMap() { this.closeModals(); this.closeDrawer(); this.mapOpen = true; this.map.sel = null; this.map.hover = null; this.cache.mapside = this.cache.mapinfo = null; $('mapm').classList.add('show'); this.mapSide(); this.mapInfo(); requestAnimationFrame(() => this.drawMap()); }
  mapGeom() {
    const cv = $('mapcv'), g = this.S.gal, W = cv.clientWidth, H = cv.clientHeight, rot = H > W * 1.15;
    const px = this.small ? 30 : 44, pt = 26, pb = 36;
    return { W, H, rot, px, pt, sx: (W - px * 2) / (rot ? g.H : g.W), sy: (H - pt - pb) / (rot ? g.W : g.H) };
  }
  mapXY(s, m) { const g = this.S.gal; return m.rot ? [m.px + (g.H - s.y) * m.sx, m.pt + s.x * m.sy] : [m.px + s.x * m.sx, m.pt + s.y * m.sy]; }
  mapHit(e) {
    const cv = $('mapcv'), r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, m = this.mapGeom();
    let best = null, bd = this.lastPointer === 'touch' ? 28 : 18;
    for (const s of this.S.gal.systems) { if (!s.known) continue; const [sx, sy] = this.mapXY(s, m); const d = Math.hypot(sx - x, sy - y); if (d < bd) { bd = d; best = s.id; } }
    return best;
  }
  sysCard(id, forTouch) {
    const S = this.S, s = S.gal.systems[id], gov = GOVS[s.gov], lim = safeLimit(S);
    const path = G.bfsPath(S.gal, S.sysId, id), jumps = path ? path.length - 1 : null;
    let h = `<b class="h">${esc(s.name)}</b> <span style="color:${gov.color}">◆ ${gov.name}</span>${s.capital ? ' <span class="tag goldt">capital</span>' : ''}${s.haven ? ' <span class="tag warn">pirate haven</span>' : ''}${s.nebula ? ' <span class="tag" style="color:#c9a0ff;border-color:#c9a0ff88">nebula</span>' : ''}${this.fieldAt(S, s) ? ' <span class="tag" style="color:#d6c4a8;border-color:#d6c4a888" data-tip="Rocks here stop shots and beams. Ships can hide behind them.">asteroid field</span>' : ''}<br>`;
    if (s.visited) {
      const ports = s.planets.filter(p => p.inhabited);
      h += ports.length ? ports.slice(0, 4).map(p => `<span class="dim">${esc(p.name)}</span> · tech ${p.tech}${p.services && p.services.ship ? ' · <span class="gold">shipyard</span>' : ''}${p.black ? ' · black market' : ''}${this.regOf(this.S, p) ? ` · <span class="bad">closed by regulation</span> ${this.fineBtn(this.S, this.regOf(this.S, p), p.id)}` : p.closed ? ' · <span class="bad">closed to you</span>' : ''}${p.tribute ? ' · <span class="gold">pays you tribute</span>' : ''}`).join('<br>') + '<br>' : `<span class="dim">No ports. ${plural(s.planets.length, 'empty world')}.</span><br>`;
      h += `<span class="${s.danger > lim + 0.05 ? 'bad' : 'dim'}">${DANGER_WORD(s.danger)} · pirate danger ${Math.round(s.danger * 100)}%${s.danger > lim + 0.05 ? ' · more than your ship can handle' : ''}</span><br>`;
    } else h += `<span class="dim">On the chart, never visited. ${s.yard ? `Its shipyard is known for tech ${s.yard} hulls.` : 'Danger unknown.'}</span><br>`;
    const occ = (S.control || {})[id]; if (occ && GOVS[occ.gov]) h += `<span style="color:${GOVS[occ.gov].color}">Held by ${GOVS[occ.gov].short} raiders${occ.until ? ` · ${this.mmss(occ.until - S.t)} until it is retaken` : ''}</span><br>`;
    let evs = []; try { evs = act.eventsAt ? act.eventsAt(S, id) : []; } catch (e) { evs = []; }
    for (const e of evs) h += `<span class="gold">! ${esc(e.name)}</span> <span class="dim">${esc(e.desc || '')} · ${this.mmss(e.until - S.t)} left</span><br>`;
    for (const l of (S.leads || []).filter(l => l.sys === id)) h += `<span class="cyan">◎ A lead: a derelict cache, about ${fmt(l.pay)} · ${this.mmss(l.until - S.t)} left</span><br>`;
    if (S.distress && S.distress.sys === id && S.distress.answered) h += `<span style="color:#ffb0d8">✚ ${esc(TheName(S.distress.ship))} is calling for help here</span><br>`;
    const jobs = S.missions.filter(m => m.destSys === id);
    if (jobs.length) h += jobs.map(m => `<span class="${m.story ? 'violet' : 'gold'}">${m.story ? '❖' : '⚑'} ${esc(m.title)}</span>`).join('<br>') + '<br>';
    { const hm = this.homeOf(S); if (hm && hm.sys === id) h += `<span class="good">⌂ Your home port: ${esc(hm.name || '')}</span><br>`; }
    h += this.taleSys(id); { const q = S.gal.systems[id]; if (q && q.nest) h += `<span class="gold">${esc(this.nestWords(q.nest))}</span><br>`; }
    if (id === S.sysId) h += '<span class="cyan">You are here.</span>';
    else if (jumps != null) h += `<span class="dim">${plural(jumps, 'jump')} from here${forTouch ? '' : ' · click to plot a course'}</span>`;
    return h;
  }
  mapTip(e) {
    const tip = $('tip'), id = this.map.hover; if (id == null) { tip.style.display = 'none'; return; }
    tip.innerHTML = this.sysCard(id); tip.style.display = 'block';
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = clamp(e.clientX + 16, 8, innerWidth - tw - 8) + 'px'; tip.style.top = clamp(e.clientY + 14, 8, innerHeight - th - 8) + 'px';
  }
  mapSide() {
    const S = this.S, sys = S.gal.systems, govs = [...new Set(sys.filter(s => s.visited || (s.known && s.capital)).map(s => s.gov))];
    const sw = (c, extra = '') => `<i class="sw" style="background:${c};${extra}"></i>`;
    const svg = (d) => `<i><svg width="16" height="14" viewBox="0 0 16 14">${d}</svg></i>`;
    let course = '';
    if (S.course && S.course.length) course = `<div><h3>Your course</h3><div class="row" style="align-items:center"><span>→ <b>${esc(sys[S.course[S.course.length - 1]].name)}</b> · ${plural(S.course.length, 'jump')}</span><button class="sm" data-act="clearCourse">Clear</button></div></div>`;
    else if (S.ap.route && S.ap.route.length) course = `<div><h3>Teller's route</h3><div>→ <b>${esc(sys[S.ap.route[S.ap.route.length - 1]].name)}</b> · ${plural(S.ap.route.length, 'jump')}</div></div>`;
    const sel = this.map.sel, any = (f) => sys.some(s => s.known && f(s));
    const hasEv = (S.events || []).some(e => e.known), hasLead = (S.leads || []).length, hasTr = (S.tribute || []).length;
    this.put('mapside', `${course}${this.small ? '' : this.blindHTML(S, sel)}${this.regSide(S)}${this.tributeHTML(S)}<div><h3>Territory</h3><div class="lgd">${govs.map(k => `${sw(GOVS[k].color, `box-shadow:0 0 10px ${GOVS[k].color}`)}<span>${GOVS[k].name}</span>`).join('')}${sw('transparent', 'border:1px solid #7788aa')}<span>On the chart, unvisited</span>
        ${svg('<path d="M3 11L13 3" stroke="#8fa4c4" stroke-width="1"/><path d="M5.500 4.500l3 3.700" stroke="#5aa7ff" stroke-width="2"/><path d="M7.700 6.200l3 3.700" stroke="#ffb347" stroke-width="2"/>')}<span>Border between powers</span>
        ${any(s => s.nebula) ? `${sw('rgba(170,110,255,.45)', 'box-shadow:0 0 8px rgba(170,110,255,.8)')}<span>Nebula: ambushes, richer surveys</span>` : ''}</div></div>
      <div><h3>Systems</h3><div class="lgd">
        ${svg('<circle cx="8" cy="7" r="4" fill="none" stroke="#fff" stroke-width="1.5"/><circle cx="8" cy="7" r="1.5" fill="#fff"/>')}<span>You are here</span>
        ${svg('<circle cx="8" cy="7" r="3" fill="#ffe8a8"/><circle cx="8" cy="7" r="5.5" fill="none" stroke="#ffd98a"/>')}<span>Capital</span>
        ${svg('<path d="M8 3l4 4-4 4-4-4z" fill="none" stroke="#7fe3ff" stroke-width="1.3"/>')}<span>Port: trade, outfitter, bar</span>
        ${svg('<path d="M8 2.5l4.5 9h-9z" fill="#ffd98a"/>')}<span>Shipyard</span>
        ${sys.some(s => this.fieldAt(S, s)) ? `${svg('<circle cx="4.5" cy="9.5" r="2.2" fill="#b8a68c"/><circle cx="9.5" cy="5" r="1.6" fill="#b8a68c"/><circle cx="11.5" cy="10.5" r="1.3" fill="#b8a68c"/>')}<span>Asteroid field: rocks stop shots</span>` : ''}
        ${svg('<text x="8" y="11" text-anchor="middle" font-size="11" font-weight="700" fill="#7fe3ff" font-family="Rajdhani">4</text>')}<span>Best tech level (1–6)</span>
        ${svg('<path d="M5 12V2l7 2.5L5 7" fill="#ffd98a" stroke="#ffd98a" stroke-width="1"/>')}<span>Job destination</span>
        ${svg('<path d="M8 1.5l1.8 3.7 4 .6-2.9 2.8.7 4L8 10.7 4.4 12.6l.7-4L2.2 5.8l4-.6z" fill="#e0b4ff"/>')}<span>Story destination</span>
        ${hasEv ? `${svg('<circle cx="8" cy="7" r="5" fill="#ffb347"/><path d="M8 4v3.600M8 9.600v.400" stroke="#1a0e00" stroke-width="1.600"/>')}<span>Event at a port: prices move</span>` : ''}
        ${hasLead ? `${svg('<circle cx="8" cy="7" r="4.500" fill="none" stroke="#7fe3ff" stroke-width="1.300"/><circle cx="8" cy="7" r="1.500" fill="#7fe3ff"/>')}<span>A lead to follow</span>` : ''}
        ${hasTr ? `${svg('<path d="M3 11V5l2.500 2.500L8 3l2.500 4.500L13 5v6z" fill="#ffd98a"/>')}<span>Pays you tribute</span>` : ''}
        ${any(s => s.haven) ? `${svg('<path d="M4 3l8 8M12 3l-8 8" stroke="#ff5a5a" stroke-width="2"/>')}<span>Pirate haven</span>` : ''}
        ${svg('<circle cx="8" cy="7" r="5" fill="rgba(255,90,80,.35)" stroke="#ff7a6a"/>')}<span>Too dangerous for this ship</span>
        ${svg('<text x="8" y="11" text-anchor="middle" font-size="12" fill="#8fa4c4" font-family="Rajdhani">?</text>')}<span>Lane into the unknown</span>
      </div></div>
      <div><h3>Routes</h3><div class="lgd"><i class="ln" style="border-color:#ffd98a"></i><span>Course you plotted</span><i class="ln" style="border-color:#7fe3ff"></i><span>Teller's own route</span></div></div>
      <div class="faint hint">${this.touch ? 'Tap a system for details, then plot a course.' : 'Hover a system for details. Click one to plot a course; the ship follows it.'}</div>`);
    const tr = (S.gal.traits || []).map(t => `<span class="tag" data-tip="${esc(t.desc)}" style="letter-spacing:.1em">${esc(t.name)}</span>`).join(' ');
    this.put('maptitle', `· ${esc(S.gal.name)} · ${sys.filter(s => s.visited).length}/${sys.length} charted ${tr}`);
  }
  mapInfo() {
    const S = this.S, sel = this.map.sel;
    if (this.small && sel != null && S.gal.systems[sel]) { const s = S.gal.systems[sel];
      let b = null; try { b = sel !== S.sysId && act.shortcutInfo ? act.shortcutInfo(S, sel) : null; } catch (e) { b = null; }
      const blind = b && b.ok ? `<button class="danger" data-act="blind" data-v="${sel}" data-tip="No lane: double fuel and a risk of hull damage">Blind jump · ${Math.round(b.risk * 100)}% risk</button>` : '';
      this.put('mapinfo', `<div class="row" style="align-items:flex-end;gap:8px 12px;flex-wrap:wrap"><div style="flex:1 1 240px">${this.sysCard(sel, true)}</div><div style="flex:1 1 auto;display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${blind}${sel !== S.sysId && s.known ? `<button class="gold" data-act="plot" data-v="${sel}">Plot course</button>` : ''}<button data-act="unsel" aria-label="Deselect">✕</button></div></div>`);
    } else this.put('mapinfo', this.small ? `<div class="row" style="align-items:center"><span>Tap a system for details.</span><button class="sm ${this.tributeHTML(S) ? 'gold' : ''}" data-act="legend">${this.tributeHTML(S) ? 'Tribute and legend' : 'Legend'}</button></div>` : `<span class="faint">Scroll wheel zooms the flight view, not the chart. <kbd>M</kbd> or <kbd>Esc</kbd> closes.</span>`);
  }
  // Territory, danger and fog change rarely: painted once per change into a layer.
  mapLayer(m, dpr, u) {
    const S = this.S, sys = S.gal.systems, lim = safeLimit(S), { W, H } = m;
    const c = this.mapCv || (this.mapCv = document.createElement('canvas')); c.width = W * dpr; c.height = H * dpr;
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const rng = G.mulberry(S.gal.seed >>> 0);
    for (let i = 0; i < 220; i++) { g.fillStyle = `rgba(190,210,255,${0.12 + rng() * 0.4})`; const s = rng() < 0.12 ? 1.6 : 1; g.fillRect(rng() * W, rng() * H, s, s); }
    g.globalCompositeOperation = 'lighter';
    for (const s of sys) {
      if (!(s.visited || (s.known && s.capital)) || s.gov === 'none') continue;
      const [x, y] = this.mapXY(s, m), r = (s.capital ? 120 : 92) * u, col = GOVS[s.gov].color;
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col + '30'); gr.addColorStop(0.55, col + '18'); gr.addColorStop(1, col + '00');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    for (const s of sys) {
      if (!s.visited || s.danger < 0.3) continue;
      const [x, y] = this.mapXY(s, m), r = 58 * u, a = clamp((s.danger - 0.2) * 0.5, 0.06, 0.34) * (s.danger > lim + 0.05 ? 1.25 : 0.7);
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,70,60,${a})`); gr.addColorStop(1, 'rgba(255,70,60,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill();
    }
    g.globalCompositeOperation = 'lighter';
    for (const s of sys) {
      if (s.known && this.fieldAt(S, s)) { const [x, y] = this.mapXY(s, m); g.fillStyle = 'rgba(206,188,160,.95)'; for (const [dx, dy, r] of [[16, -13, 3.2], [23, -5, 2.2], [9, -20, 2], [25, -16, 1.6]]) { g.beginPath(); g.arc(x + dx * u, y + dy * u, r * u, 0, 6.3); g.fill(); } } // asteroid field: a scatter of rocks beside the star
      if (!s.nebula || !s.known) continue;
      const [x, y] = this.mapXY(s, m), r = 66 * u, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(170,110,255,.30)'); gr.addColorStop(0.6, 'rgba(150,90,230,.14)'); gr.addColorStop(1, 'rgba(150,90,230,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    // fog: everything not yet on the chart
    const f = this.fogCv || (this.fogCv = document.createElement('canvas')); f.width = W * dpr; f.height = H * dpr;
    const fg = f.getContext('2d'); fg.setTransform(dpr, 0, 0, dpr, 0, 0); fg.globalCompositeOperation = 'source-over';
    fg.fillStyle = 'rgba(3,6,16,.8)'; fg.fillRect(0, 0, W, H);
    fg.strokeStyle = 'rgba(130,160,220,.055)'; fg.lineWidth = 1; fg.beginPath(); for (let i = -H; i < W; i += 9) { fg.moveTo(i, 0); fg.lineTo(i + H, H); } fg.stroke();
    fg.globalCompositeOperation = 'destination-out';
    for (const s of sys) { if (!s.known) continue; const [x, y] = this.mapXY(s, m), r = (s.visited ? 135 : 85) * u; const gr = fg.createRadialGradient(x, y, r * 0.3, x, y, r); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); fg.fillStyle = gr; fg.beginPath(); fg.arc(x, y, r, 0, 6.3); fg.fill(); }
    g.drawImage(f, 0, 0, W, H);
    return c;
  }
  // Put each name where it crosses the fewest lanes, stars and other names; drop it if nothing is clear.
  mapLabels(m, g, pos, R) {
    const S = this.S, sys = S.gal.systems, known = sys.filter(s => s.known), segs = [], placed = [], out = {};
    for (const s of known) for (const l of s.links) if (l > s.id && sys[l].known) segs.push([...pos[s.id], ...pos[l]]);
    const segRect = (x1, y1, x2, y2, rx, ry, rw, rh) => {
      if (Math.max(x1, x2) < rx || Math.min(x1, x2) > rx + rw || Math.max(y1, y2) < ry || Math.min(y1, y2) > ry + rh) return false;
      let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
      const clip = (p, q) => { if (p === 0) return q >= 0; const r = q / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } return true; };
      return clip(-dx, x1 - rx) && clip(dx, rx + rw - x1) && clip(-dy, y1 - ry) && clip(dy, ry + rh - y1);
    };
    const jobSys = new Set(S.missions.filter(mi => !mi.story).map(mi => mi.destSys)), storySys = new Set(S.missions.filter(mi => mi.story).map(mi => mi.destSys));
    const evSys = new Set((S.events || []).filter(e => e.known).map(e => e.sys)), leadSys = new Set((S.leads || []).map(l => l.sys)), trSys = new Set((S.tribute || []).map(id => Math.floor(id / 10))), obst = [];
    for (const s of known) { const [x, y] = pos[s.id], r = R[s.id];
      if (jobSys.has(s.id)) obst.push([x + r, y - r - 15, 14, 15]); if (storySys.has(s.id)) obst.push([x - r - 14, y - r - 14, 13, 13]);
      if (evSys.has(s.id)) obst.push([x - r - 12, y + r - 1, 11, 11]); if (leadSys.has(s.id)) obst.push([x + r, y + r - 1, 12, 12]); if (trSys.has(s.id)) obst.push([x - 6, y - r - 14, 12, 9]); }
    const must = new Set([S.sysId, ...S.missions.map(mi => mi.destSys), ...(S.course || []).slice(-1)]);
    const order = known.slice().sort((a, b) => (must.has(b.id) - must.has(a.id)) || (b.capital - a.capital) || (b.visited - a.visited) || a.id - b.id);
    g.font = `600 ${this.small ? 11 : 12}px Rajdhani, sans-serif`;
    for (const s of order) {
      const [cx, cy] = pos[s.id], r = R[s.id] + (s.id === S.sysId ? 8 : 0), info = this.sysInfo(s), h = 13;
      const w = g.measureText(s.name).width + (info.port ? 11 : 0) + (info.yard ? 11 : 0) + (info.tech ? 9 : 0) + 2;
      const cands = [[cx - w / 2, cy + r + 4, 0], [cx + r + 5, cy - h / 2, 1], [cx - r - 5 - w, cy - h / 2, 1.5], [cx - w / 2, cy - r - 4 - h, 2], [cx + r * 0.7, cy + r * 0.7, 2.5], [cx - r * 0.7 - w, cy + r * 0.7, 3], [cx + r * 0.7, cy - r * 0.7 - h, 3], [cx - r * 0.7 - w, cy - r * 0.7 - h, 3.5]];
      let best = null;
      for (const [x, y, pref] of cands) {
        let cost = pref;
        if (x < 2 || y < 2 || x + w > m.W - 2 || y + h > m.H - 2) cost += 300;
        for (const p of placed) if (x < p.x + p.w + 3 && x + w + 3 > p.x && y < p.y + p.h + 1 && y + h + 1 > p.y) cost += 120;
        for (const o of known) { if (o === s) continue; const [ox, oy] = pos[o.id], or = R[o.id] + 3; if (ox + or > x && ox - or < x + w && oy + or > y && oy - or < y + h) cost += 45; }
        for (const sg of segs) if (segRect(sg[0], sg[1], sg[2], sg[3], x, y, w, h)) cost += 14;
        for (const o of obst) if (x < o[0] + o[2] && x + w > o[0] && y < o[1] + o[3] && y + h > o[1]) cost += 60;   // a flag, star, event or lead marker sits there
        if (!best || cost < best.cost) best = { x, y, w, h, cost };
      }
      if (best.cost >= 100 && !must.has(s.id)) continue;
      placed.push(best); out[s.id] = { ...best, info };
    }
    return out;
  }
  sysInfo(s) {
    if (!s.visited) return { port: false, yard: !!s.yard && s.known, tech: s.yard || 0 };
    const ports = s.planets.filter(p => p.inhabited);
    return { port: ports.length > 0, yard: ports.some(p => p.services && p.services.ship), tech: ports.reduce((a, p) => Math.max(a, p.tech), 0) };
  }
  drawMap() {
    const cv = $('mapcv'), S = this.S, g = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
    const m = this.mapGeom(), { W, H } = m; if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); this.mapSig = null; }
    const sys = S.gal.systems, lim = safeLimit(S), u = Math.sqrt(m.sx * m.sy), now = performance.now();
    const pos = sys.map(s => this.mapXY(s, m)), R = sys.map(s => ((s.visited ? 4 : 2.8) + (s.capital ? 2 : 0) + s.starSize * 0.9) * (this.small ? 0.9 : 1.1));
    const sig = [S.gal.seed, W, H, dpr, S.sysId, sys.reduce((a, s) => a + (s.known ? 1 : 0) + (s.visited ? 7 : 0), 0), Math.round(lim * 20), S.missions.map(x => x.destSys).join(','), sys.reduce((a, s) => a + (s.nebula && s.known ? 1 : 0), 0), (S.events || []).filter(e => e.known).map(e => e.sys).join(','), (S.leads || []).map(l => l.sys).join(','), (S.tribute || []).join(',')].join('|');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.mapSig !== sig) { this.mapSig = sig; this.mapBg = this.mapLayer(m, dpr, u); this.mapLab = this.mapLabels(m, g, pos, R); }
    g.clearRect(0, 0, W, H); g.drawImage(this.mapBg, 0, 0, W, H);
    // lanes, and stubs toward what is not yet charted
    g.lineWidth = 1; g.lineCap = 'round';
    for (const s of sys) {
      if (!s.known) continue; const [x1, y1] = pos[s.id];
      for (const l of s.links) {
        const [x2, y2] = pos[l];
        if (!sys[l].known) {
          if (!s.visited) continue;
          const ex = x1 + (x2 - x1) * 0.42, ey = y1 + (y2 - y1) * 0.42, gr = g.createLinearGradient(x1, y1, ex, ey);
          gr.addColorStop(0, 'rgba(150,180,240,.4)'); gr.addColorStop(1, 'rgba(150,180,240,0)');
          g.strokeStyle = gr; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(x1, y1); g.lineTo(ex, ey); g.stroke(); g.setLineDash([]);
          g.fillStyle = 'rgba(160,185,235,.6)'; g.font = '600 11px Rajdhani, sans-serif'; g.textAlign = 'center'; g.fillText('?', x1 + (x2 - x1) * 0.5, y1 + (y2 - y1) * 0.5 + 4);
        } else if (l > s.id) {
          g.strokeStyle = s.visited && sys[l].visited ? 'rgba(140,180,255,.42)' : 'rgba(140,180,255,.18)'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
          const o = sys[l];
          if (s.gov !== o.gov && (s.visited || s.capital) && (o.visited || o.capital)) {       // a border crossing: one tick in each power's colour
            const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
            g.lineWidth = 2;
            for (const [k, col] of [[-2, GOVS[s.gov].color], [2, GOVS[o.gov].color]]) { g.strokeStyle = col; g.beginPath(); g.moveTo(mx + ux * k - uy * 5, my + uy * k + ux * 5); g.lineTo(mx + ux * k + uy * 5, my + uy * k - ux * 5); g.stroke(); }
            g.lineWidth = 1;
          }
        }
      }
    }
    const path = (ids, col, dash, w) => { if (!ids || !ids.length) return; g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash); g.lineDashOffset = -now / 60; g.shadowColor = col; g.shadowBlur = 6; g.beginPath(); g.moveTo(...pos[S.sysId]); for (const id of ids) if (pos[id]) g.lineTo(...pos[id]); g.stroke(); g.setLineDash([]); g.shadowBlur = 0; };
    if (S.course && S.course.length) path(S.course, '#ffd98a', [7, 5], 2.2); else path(S.ap.route, 'rgba(127,227,255,.9)', [4, 5], 2);
    const hov = this.map.hover != null ? this.map.hover : this.map.sel;
    if (hov != null && hov !== S.sysId && sys[hov] && sys[hov].known) { const p = G.bfsPath(S.gal, S.sysId, hov); if (p) path(p.slice(1), 'rgba(255,255,255,.55)', [2, 4], 1.4); }
    // systems
    for (const s of sys) {
      if (!s.known) continue;
      const [x, y] = pos[s.id], r = R[s.id], col = s.visited || s.capital ? GOVS[s.gov].color : '#7788aa';
      if (s.visited) { const gr = g.createRadialGradient(x, y, 0, x, y, r * 2.8); gr.addColorStop(0, col + '99'); gr.addColorStop(1, col + '00'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 2.8, 0, 6.3); g.fill(); }
      g.lineWidth = s.visited ? 1.5 : 1; g.strokeStyle = col; g.fillStyle = s.visited ? s.star : 'rgba(8,12,26,.9)';
      g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); g.stroke();
      if (s.capital) { g.strokeStyle = '#ffd98a'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r + 3, 0, 6.3); g.stroke(); }
      if (s.visited && s.danger > lim + 0.05) { g.strokeStyle = 'rgba(255,110,96,.9)'; g.lineWidth = 1.2; g.setLineDash([3, 3]); g.beginPath(); g.arc(x, y, r + 6.5, 0, 6.3); g.stroke(); g.setLineDash([]); }
      if (s.id === hov) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, r + 5, 0, 6.3); g.stroke(); }
    }
    // job and story markers
    const marks = {}; for (const mi of S.missions) (marks[mi.destSys] = marks[mi.destSys] || []).push(mi);
    for (const id of Object.keys(marks)) {
      if (!sys[id] || !sys[id].known) continue;
      const [x, y] = pos[id], r = R[id], ms = marks[id], story = ms.some(q => q.story), jobs = ms.filter(q => !q.story).length;
      const bob = Math.sin(now / 400 + +id) * 1.5;
      if (jobs) { const fx = x + r + 2, fy = y - r - 13 + bob; g.strokeStyle = '#ffd98a'; g.fillStyle = '#ffd98a'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(fx, fy + 12); g.lineTo(fx, fy); g.stroke(); g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + 8, fy + 3); g.lineTo(fx, fy + 6); g.fill(); if (jobs > 1) { g.font = '700 10px Rajdhani, sans-serif'; g.textAlign = 'left'; g.fillText(jobs, fx + 10, fy + 7); } }
      if (story) { const sx = x - r - 7, sy = y - r - 7 + bob; g.fillStyle = '#e0b4ff'; g.shadowColor = '#e0b4ff'; g.shadowBlur = 8; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 2.6 : 6; g.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr); } g.fill(); g.shadowBlur = 0; }
    }
    // what is known to be going on: events, leads, tribute, havens
    g.lineWidth = 1.3;
    const evSys = new Set((S.events || []).filter(e => e.known).map(e => e.sys)), leadSys = new Set((S.leads || []).map(l => l.sys)), trSys = new Set((S.tribute || []).map(id => Math.floor(id / 10)));
    for (const s of sys) {
      if (!s.known) continue; const [x, y] = pos[s.id], r = R[s.id];
      if (evSys.has(s.id)) { const ex = x - r - 6, ey = y + r + 5; g.fillStyle = '#ffb347'; g.beginPath(); g.arc(ex, ey, 5, 0, 6.3); g.fill(); g.strokeStyle = '#1a0e00'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(ex, ey - 3); g.lineTo(ex, ey + 0.5); g.moveTo(ex, ey + 2.4); g.lineTo(ex, ey + 2.8); g.stroke(); g.lineWidth = 1.3; }
      if (leadSys.has(s.id)) { const lx = x + r + 6, ly = y + r + 5, pr = 4.5 + Math.sin(now / 300) * 0.8; g.strokeStyle = '#7fe3ff'; g.beginPath(); g.arc(lx, ly, pr, 0, 6.3); g.stroke(); g.fillStyle = '#7fe3ff'; g.beginPath(); g.arc(lx, ly, 1.6, 0, 6.3); g.fill(); }
      if (trSys.has(s.id)) { const cx2 = x, cy2 = y - r - 9; g.fillStyle = '#ffd98a'; g.beginPath(); g.moveTo(cx2 - 5, cy2 + 4); g.lineTo(cx2 - 5, cy2 - 2); g.lineTo(cx2 - 2.5, cy2 + 0.5); g.lineTo(cx2, cy2 - 4); g.lineTo(cx2 + 2.5, cy2 + 0.5); g.lineTo(cx2 + 5, cy2 - 2); g.lineTo(cx2 + 5, cy2 + 4); g.closePath(); g.fill(); }
      if (s.haven && (s.visited || s.known)) { g.strokeStyle = '#ff5a5a'; g.lineWidth = 1.8; const hx = x, hy = y; g.beginPath(); g.moveTo(hx - 3, hy - 3); g.lineTo(hx + 3, hy + 3); g.moveTo(hx + 3, hy - 3); g.lineTo(hx - 3, hy + 3); g.stroke(); g.lineWidth = 1.3; }
    }
    for (const k of Object.keys(S.control || {})) { const c = S.control[k], sy = sys[k]; if (!sy || !sy.known || !GOVS[c.gov]) continue; const [x, y] = pos[k], r = R[k] + 4.5; g.strokeStyle = GOVS[c.gov].color; g.lineWidth = 2; g.setLineDash([2, 3]); g.beginPath(); g.arc(x, y, r, 0, 6.3); g.stroke(); g.setLineDash([]); }
    { const hm = this.homeOf(S); if (hm && hm.sys != null && pos[hm.sys] && sys[hm.sys].known) { const [x, y] = pos[hm.sys], r = R[hm.sys]; g.strokeStyle = '#9ff0b8'; g.fillStyle = '#9ff0b8'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - 6, y - r - 6); g.lineTo(x, y - r - 12); g.lineTo(x + 6, y - r - 6); g.stroke(); g.fillRect(x - 4, y - r - 6, 8, 5); } }
    this.taleMap(g, pos, R, sys);
    // you are here
    { const [x, y] = pos[S.sysId], r = R[S.sysId] + 7 + Math.sin(now / 260) * 1.6; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.stroke(); }
    // names and what each system offers
    g.textBaseline = 'middle'; g.lineJoin = 'round';
    const drawLabel = (s, L, bright) => {
      g.font = `600 ${this.small ? 11 : 12}px Rajdhani, sans-serif`; g.textAlign = 'left';
      const ty = L.y + L.h / 2 + 0.5; g.lineWidth = 3; g.strokeStyle = 'rgba(2,5,14,.9)'; g.strokeText(s.name, L.x, ty);
      g.fillStyle = bright ? '#fff' : s.visited ? 'rgba(214,228,255,.92)' : 'rgba(150,168,200,.8)'; g.fillText(s.name, L.x, ty);
      let ix = L.x + g.measureText(s.name).width + 4; const I2 = L.info;
      if (I2.port) { g.strokeStyle = '#7fe3ff'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(ix + 3.5, ty - 4); g.lineTo(ix + 7, ty); g.lineTo(ix + 3.5, ty + 4); g.lineTo(ix, ty); g.closePath(); g.stroke(); ix += 11; }
      if (I2.yard) { g.fillStyle = '#ffd98a'; g.beginPath(); g.moveTo(ix + 4, ty - 4.5); g.lineTo(ix + 8, ty + 4); g.lineTo(ix, ty + 4); g.closePath(); g.fill(); ix += 11; }
      if (I2.tech) { g.font = '700 11px Rajdhani, sans-serif'; g.lineWidth = 3; g.strokeStyle = 'rgba(2,5,14,.9)'; g.strokeText(I2.tech, ix, ty); g.fillStyle = '#7fe3ff'; g.fillText(I2.tech, ix, ty); }
    };
    for (const s of sys) { const L = this.mapLab[s.id]; if (L && s.id !== hov) drawLabel(s, L, s.id === S.sysId); }
    if (hov != null && sys[hov] && sys[hov].known) { const s = sys[hov]; let L = this.mapLab[hov]; if (!L) { const w = g.measureText(s.name).width + 30; L = { x: clamp(pos[hov][0] - w / 2, 2, W - w - 2), y: pos[hov][1] + R[hov] + 6, w, h: 13, info: this.sysInfo(s) }; } drawLabel(s, L, true); }
    g.textBaseline = 'alphabetic';
  }

  // ------------------------------------------------------------ the Rift
  openRift() { this.closeModals(); this.closeDrawer(); $('riftm').classList.add('show'); this.renderRift(); }
  nextGalaxy(S) {
    const idx = S.galIndex + 1;
    if (!this.nextGal || this.nextGal.index !== idx || this.nextGal.from !== S.seed) { try { this.nextGal = G.buildGalaxy(idx, (S.seed + idx * 7919) | 0); this.nextGal.from = S.seed; } catch (e) { this.nextGal = { index: idx, from: S.seed, name: (D.GALAXY_NAMES || ['the next galaxy'])[idx % (D.GALAXY_NAMES || [1]).length], systems: [] }; } }
    return this.nextGal;
  }
  ascend() {
    const S = this.S, gain = act.ascend(S, this.gatePicks || []);
    if (!gain) { const d = S.decision; if (d && d.kind === 'tale' && d.tale && d.tale.noTimer) { this.closeModals(); this.helmMsg('Before you cross: choose what to take across. Nothing happens until you answer.', 'info'); this.msgAt = performance.now() + 8000; } return; }
    this.launchGo = 0; this.gatePicks = [];
    { const rec = S.crossing; if (rec) { for (const m of rec.met || []) m.face = this.faceKey({ name: m.name, gov: m.gov, role: m.role, id: m.id, key: m.portrait || undefined }); // (before the renderer's next frame starts the scene)
        S.epilogue = { n: S.stats.galaxies, text: GATE.endingText(rec) }; this.arrival = { text: GATE.arrivalText(rec), from: rec.from }; } }
    this.closeModals(); this.dockOpen = false; this.dockKey = null; this.nextGal = null; this.mapSig = null;
    this.toasts = []; this.renderToasts(); this.coachLater(); this.comms = []; this.show('letter', false);   // what was queued belongs to the galaxy left behind
    this.hooks.onAscend();
    document.body.classList.add('crossing'); clearTimeout(this.crossT);       // out of the way of the crossing itself
    const secs = (this.R && this.R.constructor && this.R.constructor.CROSSING_SECONDS) || 5.2;
    this.crossing = { n: S.stats.galaxies, t0: performance.now(), min: performance.now() + secs * 1000 };          // fast() ends it, with the epilogue, when the renderer is done
    // backstop only: the scene runs on frame time, so slow frames lengthen it. If it has not finished long after it should, end it.
    this.crossT = setTimeout(() => { if (this.crossing && this.R && this.R.cross) this.R.cross = null; else if (!this.crossing && !this.quietPage) document.body.classList.remove('crossing'); }, secs * 4000);
    this.ms.gal = -1; this.ms.ship = S.ship.type; this.ms.canAsc = false; this.ms.act = 0; this.ms.visited = 1; this.ms.tier = 99;
    setTimeout(() => { this.ms.tier = Math.floor(Math.log10(Math.max(1, this.S.credits))); }, 6000);
  }
  legacyNow(S, k, lv) {
    switch (k) {
      case 'purse': return `Starting credits ×${fmt(Math.pow(3, lv))}`;
      case 'trade': return `+${lv * 12}% income`;
      case 'gunnery': return `+${lv * 10}% damage`;
      case 'plating': return `+${lv * 10}% hull and shield`;
      case 'pathfind': return `−${Math.min(70, lv * 8)}% jump fuel`;
      case 'drift': return lv >= 1 ? `Speeds to 16× · +${lv * 2}% offline` : 'Speeds to 4×';
      default: return `Level ${lv}`;
    }
  }
  // The day as this Reach counts it: Day 1 is the day she came through the Gate (S.reach.day0). Older saves keep the long count.
  reachDay(d) { const r = this.S && this.S.reach; return Math.floor(r && r.day0 != null && d >= r.day0 ? d - r.day0 + 1 : d); }
  // ---- spending at the Gate: Legacy upgrades chosen from the stars this crossing brings, bought as she crosses (act.ascend picks)
  gateBudget(S) { return (S.stars || 0) + act.starsForAscent(S); }
  gatePickCost(S, k, n) { const L = LEGACY[k]; return Math.ceil(L.base * Math.pow(L.mult, SIM.legacyLv(S, k) + n)); }   // the n-th more level of k (as act.legacyCost)
  gateSpent(S) { const P = this.gatePicks || [], seen = {}; let s = 0; for (const k of P) { s += this.gatePickCost(S, k, seen[k] || 0); seen[k] = (seen[k] || 0) + 1; } return s; }
  gateCan(S, k) { const L = LEGACY[k]; if (!L || !act.canAscend(S)) return false; const n = (this.gatePicks || []).filter(x => x === k).length; return SIM.legacyLv(S, k) + n < L.max && this.gateSpent(S) + this.gatePickCost(S, k, n) <= this.gateBudget(S); }
  gateHas(S, k) { return SIM.legacyLv(S, k) > 0 || (this.gatePicks || []).includes(k); }
  // What this Reach came to: the report at the top of an open Gate.
  gateReport(S) {
    let r = null; try { r = act.gateRecord(S); } catch (e) { return ''; } if (!r) return '';
    const cell = (k, v) => `<span class="dim">${k}</span><b style="color:var(--ink)">${v}</b>`;
    const hulls = r.hulls.map(k => `<img src="art/sprites/ship_${esc(k)}.webp" alt="" title="${esc(SHIPS[k].name)}" style="width:${k === r.flagship ? 58 : 40}px;height:${k === r.flagship ? 58 : 40}px;object-fit:contain;filter:drop-shadow(0 3px 6px rgba(0,0,0,.6))">`).join('<span class="faint" style="margin:0 2px">›</span>');
    const faces = (r.met || []).slice(0, 8).map(m => this.face({ name: m.name, gov: m.gov, role: m.role, id: m.id, key: m.portrait || undefined }, 'cm')).join('');
    return `<div class="rcard" style="margin-bottom:14px"><h4>${esc(r.from)}: what it came to</h4>
      <div class="proj">${r.days ? cell('Days', fmt(r.days)) : ''}${cell('Credits earned', fmt(r.earned))}${cell('Ships that did not get past you', fmt(r.kills))}${cell('Systems charted', `${r.visited} of ${r.systems}`)}</div>
      <div style="display:flex;align-items:center;flex-wrap:wrap;gap:2px;margin:10px 0 4px">${hulls}</div>
      ${faces ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">${faces}</div>` : ''}
      <p class="dim" style="margin:6px 0 0">${esc(GATE.flagName(r).replace(/^the /, 'The '))} stays in the Gate: her drive holds it open while the launch goes through. What you choose below comes through with you.</p></div>`;
  }
  // What comes through, in things, with the choices made at the Gate.
  gateKeeps(S) {
    const out = []; let best = null; for (const b of S.ship.bays || []) if (b.id && OUTFITS[b.id].kind === 'turret' && (!best || OUTFITS[b.id].cost > OUTFITS[best].cost)) best = b.id;
    if (this.gateHas(S, 'heirloom') && best) out.push(`The ${OUTFITS[best].name}, on the launch`);
    if (this.gateHas(S, 'tender') && (S.hangar || []).length) out.push('One ship from your hangar');
    if (this.gateHas(S, 'wingman')) out.push('An old comrade, flying escort');
    if (this.gateHas(S, 'letters')) out.push('Letters of standing to the seven nations');
    const P = (this.gatePicks || []).filter(k => k === 'purse').length; if (P) out.push(`Old Money: ${P > 1 ? P + ' levels' : 'a level'} more of starting credits`);
    return out;
  }
  renderRift() {
    const S = this.S, can = act.canAscend(S), gain = act.starsForAscent(S), N = STORY.length || 4;
    const rs = act.riftStatus ? act.riftStatus(S) : { open: can, story: S.story.act, storyActs: N, charted: explored(S), chartedNeeded: 0.8, flagship: false, flagshipName: SHIPS[PLAYER_SHIPS[PLAYER_SHIPS.length - 1]].name };
    const proj = (o) => { try { return act.starsForAscent({ ...S, ...o }); } catch (e) { return null; } };
    const idx = hullRank(S.ship.type), top = PLAYER_SHIPS[PLAYER_SHIPS.length - 1], rows = [];
    const nextK = PLAYER_SHIPS[idx + 1];
    if (nextK && nextK !== top) { const v = proj({ ship: { ...S.ship, type: nextK } }); if (v > gain) rows.push([`In ${an(SHIPS[nextK].name)}`, v]); }
    if (S.ship.type !== top) { const v = proj({ ship: { ...S.ship, type: top } }); if (v > gain) rows.push([`In the ${SHIPS[top].name}`, v]); }
    // (refit projections retired with the refits)
    { const v = proj({ stats: { ...S.stats, kills: S.stats.kills + 100 } }); if (v > gain) rows.push([`After 100 more kills`, v]); }
    rows.sort((a, b) => a[1] - b[1]);
    const ng = this.nextGalaxy(S), nIdx = S.galIndex + 1, rich = ECON.richPerGalaxy || 0, foe = ECON.enemyPerGalaxy || 0;
    const purse = act.pursePreview ? act.pursePreview(S) : Math.round(2000 * Math.pow(3, (S.legacy && S.legacy.purse) || 0) * (1 + nIdx * 0.4));
    // the story's launch (M7): the strongbox multiplies the arrival purse by ten (story.js arrive(); the arrival pad buys nothing, so it is exactly ten times)
    const tl0 = this.taleOf(S), ln = tl0 && tl0.launch, box = !!(ln && ln.carry === 'strongbox'), boxMay = !box && !!(ln && !ln.ready && (ln.options || []).includes('strongbox')), arrive = box ? purse * 10 : purse;
    const purseWords = `${fmt(arrive)}${box ? ' (×10 from the strongbox)' : ''}`;
    const nt = rs.nextTraits || ng.traits || [], ct = S.gal.traits || [];
    const traitList = (list) => list.length ? list.map(t => `<div style="margin-top:5px"><b>${esc(t.name)}</b><div class="sub">${esc(t.desc)}</div></div>`).join('') : '<div class="sub">Nothing out of the ordinary.</div>';
    const req = (ok, label, right, p) => `<div class="req"><span class="${ok ? 'good' : 'faint'}">${ok ? '✓' : '○'}</span><span>${label}</span><span class="dim">${right}</span>${p != null ? `<div class="bar thin"><i style="width:${p * 100}%;background:linear-gradient(90deg,#8a5cd0,#e0b4ff)"></i></div>` : ''}</div>`;
    const status = can
      ? `<div class="rcard open"><h4>The Far Gate is open</h4><div class="row" style="align-items:center;gap:16px;flex-wrap:wrap"><div><div class="stars">+★ ${fmt(gain)}</div><div class="dim">Legacy Stars if you cross now</div></div>
          <button class="gold holdbtn" data-act="ascend" data-hold="ascend" style="padding:12px 20px;font:500 15px var(--head);letter-spacing:.16em"><i></i><span>HOLD TO CROSS</span></button></div>
          <p class="bad" style="margin:10px 0 0;font-size:13px">There is no way back. You leave the ${esc(SHIPS[S.ship.type].name)}, ${fmt(S.credits)} credits, ${plural((S.fleet || []).length, 'escort')}, your charts and standing, and arrive in a Wren with ${purseWords}${boxMay ? `, or ${fmt(purse * 10)} if you take the strongbox across` : ''}. Press and hold for a second and a half to go.</p>
          ${rows.length ? `<h4 style="margin-top:14px">Or cross later, for more stars</h4><div class="proj">${rows.map(([l, v]) => `<span class="dim">${l}</span><b>+★ ${fmt(v)}</b>`).join('')}</div>` : '<p class="dim" style="margin:10px 0 0">This is about as much as this galaxy will pay. Kills add a little more.</p>'}</div>`
      : `<div class="rcard"><h4>The Far Gate is sealed</h4>${rs.storyPaused ? '<p class="bad">The story is on hold while the pirates count you a friend: its next act hunts one of theirs.</p>' : ''}<p class="dim">${(this.taleLine(S) || {}).old ? this.taleLine(S).sub : this.taleLine(S) ? 'It opens when this chapter of the story is finished. The last part is yours to do: the ship does not open the Gate while you are away.' : `It opens when this galaxy's story${rs.storyName ? `, <b style="color:var(--ink)">${esc(rs.storyName)}</b>,` : ''} is finished. A captain who never finishes it can still force the way.`}</p>
          ${this.talePicket(S)}${(() => { const tl = this.taleLine(S); if (tl && tl.old) return ''; return tl ? req(tl.open, `Finish chapter ${tl.main.replace(/^Chapter /, '')}`, `${tl.done}/${tl.total} parts`, tl.p) : req(rs.story >= rs.storyActs, `Finish the story`, `${rs.story}/${rs.storyActs} acts`, rs.story / rs.storyActs); })()}
          ${(this.taleLine(S) || {}).old ? '' : '<div class="faint" style="margin:6px 0 2px;font-size:11px;letter-spacing:.14em">OR BOTH OF THESE</div>'}
          ${req(rs.charted >= rs.chartedNeeded, `Chart ${Math.round(rs.chartedNeeded * 100)}% of ${esc(S.gal.name)}`, `${Math.round(rs.charted * 100)}%`, Math.min(1, rs.charted / rs.chartedNeeded))}
          ${req(rs.flagship, `Fly the ${esc(rs.flagshipName || 'flagship')}`, rs.flagship ? 'yes' : esc(SHIPS[S.ship.type].name))}
          <h4 style="margin-top:14px">What crossing would pay</h4><div class="proj"><span class="dim">Today, in the ${esc(SHIPS[S.ship.type].name)}</span><b>+★ ${fmt(gain)}</b>${rows.map(([l, v]) => `<span class="dim">${l}</span><b>+★ ${fmt(v)}</b>`).join('')}${S.story.done || (this.taleLine(S) || {}).old ? '' : `<span class="dim">Finishing the story, once</span><b>+★ 3</b>`}</div></div>`;
    const beyond = `<div class="rcard"><h4>Beyond: galaxy ${nIdx + 1}</h4><div style="font:500 20px var(--head);letter-spacing:.12em;margin-bottom:6px">${esc(ng.name)}</div>
        <div class="proj"><span class="dim">Systems to chart</span><b style="color:var(--ink)">${ng.systems.length || '?'} <small>(here ${S.gal.systems.length})</small></b>
          <span class="dim">Everything pays</span><b class="good" style="color:var(--green)">+${Math.round(rich * nIdx * 100)}% <small>(here +${Math.round(rich * S.galIndex * 100)}%)</small></b>
          <span class="dim">Pirate hulls and shields</span><b style="color:var(--red)">+${Math.round(foe * nIdx * 100)}% <small>(here +${Math.round(foe * S.galIndex * 100)}%)</small></b>
          <span class="dim">You arrive with</span><b style="color:var(--gold)" class="arrpurse">a Wren and ${fmt(arrive)}${box ? ' <small class="boxx">×10 from the strongbox</small>' : boxMay ? ` <small>(×10 with the strongbox: ${fmt(purse * 10)})</small>` : ''}</b></div>
        <h4 style="margin-top:14px">What is different there</h4>${traitList(nt)}
        <h4 style="margin-top:14px">Across the Far Gate</h4><div class="keep"><ul>${can ? this.gateKeeps(S).map(x => `<li class="good" style="color:var(--gold)">${esc(x)}</li>`).join('') : ''}<li>Legacy Stars and every upgrade below</li><li>Captain's Book skills kept forever</li><li>Combat rating and lifetime record</li><li>Game speeds you have unlocked</li><li>The story: it goes on to the next chapter</li></ul>
          <ul class="lose"><li>Ship, outfits and shipyard upgrades</li><li>Credits and cargo</li><li>Captain's rank, gun levels and the Book (except skills kept forever)</li><li>Standing and nations' titles</li><li>Charts and jobs</li></ul></div></div>`;
    const erase = this.eraseAsk
      ? `<div class="confirm" style="margin-top:14px"><span>Erase this captain, the ship and all <b class="violet">★ ${fmt(S.stars)}</b> Legacy Stars? This cannot be undone.</span><span><button class="sm danger" data-act="reset">Erase forever</button> <button class="sm" data-act="eraseNo">Keep my captain</button></span></div>`
      : `<div style="margin-top:14px" class="row"><span class="faint">Saved in this browser every few seconds.</span><span><button class="sm" data-act="save">Save now</button> <button class="sm" data-act="eraseAsk">Erase captain…</button></span></div>`;
    $('riftbox').innerHTML = gram(`<button class="x sm" data-act="close" aria-label="Close">✕</button>
      <h2>The Far Gate <span class="dim" style="font-size:13px;letter-spacing:.1em">· ${esc(S.gal.name)}, galaxy ${S.galIndex + 1} · ${plural(S.stats.galaxies, 'crossing')} so far</span></h2>
      ${can ? this.gateReport(S) : ''}<div class="rifthero">${status}${beyond}</div>${this.legacyPartsHTML(S)}
      ${this.inkHTML(S)}${ct.length ? `<div class="rcard" style="margin-bottom:14px"><h4>This galaxy: ${esc(S.gal.name)}</h4><div class="keep">${ct.map(t => `<div><b>${esc(t.name)}</b><div class="sub">${esc(t.desc)}</div></div>`).join('')}</div></div>` : ''}
      ${can ? (() => { const B = this.gateBudget(S), left = B - this.gateSpent(S); return `<div class="row" style="align-items:center;margin-bottom:8px"><h3 style="margin:0">Legacy · choose what comes through</h3><span>On the far side you hold <b class="violet" style="font-size:18px">★ ${fmt(B)}</b>${left !== B ? ` · <b class="violet">★ ${fmt(left)}</b> left after your choices` : ''}</span></div><p class="dim" style="margin:-2px 0 10px">Choices are bought as you cross, from the stars this crossing brings. Nothing is spent until then.</p>`; })()
        : `<div class="row" style="align-items:center;margin-bottom:8px"><h3 style="margin:0">Legacy · permanent upgrades</h3><span>You hold <b class="violet" style="font-size:18px">★ ${fmt(S.stars)}</b></span></div>`}
      <div class="grid">${Object.entries(LEGACY).filter(([, L]) => L.kind !== 'unlock').map(([k, L]) => { const n = can ? (this.gatePicks || []).filter(x => x === k).length : 0, lv = SIM.legacyLv(S, k) + n, max = lv >= L.max;
        let btn; if (can) { const cost = this.gatePickCost(S, k, n), left = this.gateBudget(S) - this.gateSpent(S), why = max ? '' : left < cost ? `Need ★ ${fmt(cost - left)} more` : ''; btn = `${n ? `<button class="sm" data-act="gateUnpick" data-v="${k}">Undo</button> ` : ''}${max ? '<span class="tag goldt">maxed</span>' : this.reasonBtn(`Choose · ★ ${fmt(cost)}`, 'gatePick', k, why, 'gold')}`; }
        else { const cost = act.legacyCost(S, k), why = max ? '' : S.stars < cost ? `Need ★ ${fmt(cost - S.stars)} more` : ''; btn = max ? '<span class="tag goldt">maxed</span>' : this.reasonBtn(`★ ${fmt(cost)}`, 'legacy', k, why); }
        return `<div class="card" style="${n ? 'border-color:rgba(255,217,138,.65)' : ''}"><h4>${L.name} <span class="tag">${lv}/${L.max}</span>${n ? ' <span class="tag goldt">chosen</span>' : ''}</h4><p>${L.desc}${this.blurb('legacy:' + k) ? `<br><span class="lore">${esc(this.blurb('legacy:' + k))}</span>` : ''}</p><div class="row" style="align-items:center"><span class="sub">${this.legacyNow(S, k, lv)}${max ? '' : ` → <span class="violet">${this.legacyNow(S, k, lv + 1)}</span>`}</span><span style="text-align:right">${btn}</span></div></div>`; }).join('')}</div>
      ${Object.values(LEGACY).some(L => L.kind === 'unlock') ? `<h3 style="margin:16px 0 8px">Capabilities · bought once, kept for good</h3><div class="grid">${Object.entries(LEGACY).filter(([, L]) => L.kind === 'unlock').map(([k, L]) => { const has = SIM.legacyLv(S, k) >= 1, chosen = can && !has && (this.gatePicks || []).includes(k);
        let btn = ''; if (!has) { if (can) { const cost = this.gatePickCost(S, k, 0), left = this.gateBudget(S) - this.gateSpent(S), why = chosen ? '' : left < cost ? `Need ★ ${fmt(cost - left)} more` : ''; btn = chosen ? `<span class="tag goldt">chosen</span> <button class="sm" data-act="gateUnpick" data-v="${k}">Undo</button>` : this.reasonBtn(`Choose · ★ ${fmt(cost)}`, 'gatePick', k, why, 'gold'); }
          else { const cost = act.legacyCost(S, k), why = S.stars < cost ? `Need ★ ${fmt(cost - S.stars)} more` : ''; btn = this.reasonBtn(`Unlock · ★ ${fmt(cost)}`, 'legacy', k, why, 'gold'); } }
        return `<div class="card" style="${has ? 'border-color:rgba(224,180,255,.6)' : chosen ? 'border-color:rgba(255,217,138,.65)' : ''}"><h4>${L.name} ${has ? '<span class="tag story">yours</span>' : ''}</h4><p>${L.desc}</p>${btn ? `<div style="text-align:right">${btn}</div>` : ''}</div>`; }).join('')}</div>` : ''}
      ${erase}`);
  }

  // ------------------------------------------------------------ help, welcome back
  openHelp() { this.closeModals(); this.closeDrawer(); this.saveBox = null; $('helpm').classList.add('show'); this.renderHelp(); }
  renderHelp() {
    const k = (keys, what) => `<span class="k">${keys.split(' ').map(x => `<kbd>${x}</kbd>`).join(' ')}</span><span>${what}</span>`;
    $('helpbox').innerHTML = `<button class="x sm" data-act="close" aria-label="Close">✕</button><h2>How to play</h2>
      <div class="helpcols" style="margin-top:14px">
        <div><h3>The idea</h3>
          <p>You are the captain. When you are not at the controls, Teller, the ship's AI, flies, trades, takes jobs and fights for you, and does only what your standing orders allow. Leave it running and the ship grows from a shuttle to a dreadnought.</p>
          <p><b>Standing orders</b> set what Teller does: <b>Trade</b> hauls cargo, <b>Explore</b> charts systems and sells survey data, <b>Hunt</b> looks for pirate bounties. They also say what it may spend, which jobs it takes, how it answers hails, whom it may attack and whether it collects floating cargo.</p>
          <p><b>Goals</b> are what Teller buys toward. It buys only toward the goals you choose, in order, or what your spending orders allow. <b>Keep buying bigger ships</b> is a goal that never ends: Teller buys each bigger ship as soon as you have the licence and the credits, and buys fittings while it waits. <b>Upgrades</b> lists everything you can buy, from anywhere.</p>
          <p><b>Bays</b> hold self-aiming turrets and modules. The <b>Armoury</b> lists every gun and its levels, Mk I to Mk III: kills with a gun unlock its next level. <b>Shipyard upgrades</b> improve the ship itself and stay with it; bigger ships take higher levels. On a Leviathan, <b>Masterwork</b> makes a Mk III fitting a quarter better.</p>
          <p><b>Captain's rank</b> rises with what you do. Each bigger ship needs a licence, given at a rank; the Leviathan also needs the Aurelians to know you. Each rank gives a skill point for the <b>Captain's Book</b>, a tree of skills that change how the ship works, some adding to its stats. Teller spends skill points only if your standing orders allow it.</p>
          <p><b>The peoples.</b> Seven nations, each its own people. Standing with each opens or closes its ports, prices and work, and earns titles that pay a stipend. Your name there grows with what they have seen: whether they love you or fear you. Record has it all. Each nation sends a <b>titan</b> through its space, and big warships fight its battles: the target panel says when you are outmatched.</p>
          <p><b>Fights.</b> The panel at the bottom says how Teller is flying this fight (firing passes, circling for her tail, standing off) and who is ahead. The target panel says what the other ship is and what it is doing. Teller's tactics depend on your ship and the enemy's, so two fights rarely go the same way. Press H to fly one yourself.</p>
          <p><b>Asteroid fields.</b> Some systems have big rocks in the lanes. They are solid: they stop shots and beams, and ships fly round them. A ship with its shields down hides behind one to recharge, yours included, and the radar shows them as grey dots. Touching a rock does no damage. The small dim rocks in the background are scenery.</p>
          <p><b>Cargo and plunder.</b> Wrecks spill cargo canisters: fly over one to scoop it, and others will race you for it. Board a disabled ship to take her hold, her strongbox and now and then a fitting.</p>
          <p><b>The pirate path.</b> Teller attacks only pirates and hostiles unless you choose otherwise. At the helm, or with the order Rob merchants too, you can demand a merchant's cargo. It is a crime: her nation thinks less of you, a bounty goes on your head, hunters and patrols come for it, and ports can close. The pirates' Table thinks better of you, and their havens buy stolen goods without customs.</p>
          <p><b>While you are away.</b> While the game is closed, Teller earns about half of what the ship earns with you watching, for up to eight hours, and spends under your orders. The story waits for you.</p>
          <p><b>The story</b> is told in chapters, and some choices are yours alone. <b>The Far Gate</b> opens when the chapter is finished. Crossing trades this ship and galaxy for Legacy Stars, counted from the run: the galaxy, the flagship, the Book and shipyard upgrades, kills, credits earned, ships owned and titans brought down. Stars buy Legacy upgrades and can make Book skills permanent, kept in every galaxy.</p>
          <h3 style="margin-top:14px">The helm</h3>
          <p>${(() => { const h = act.helmBonus ? act.helmBonus() : null; return h ? `At the helm the ship hits <b>${Math.round(h.dmg * 100)}% harder</b>, takes <b>${Math.round(h.evade * 100)}% less</b> damage, and you have <b>+${Math.round(h.board * 100)}%</b> chance to capture a disabled ship.` : 'Flying yourself lets you do things Teller will not.'; })()} You can also land on any world, jump down any lane, and stand and fight when Teller would run.</p><p><b>Only you</b> can take the second path when a job splits in two, make blind jumps off the lanes, buy leads in bars, demand tribute from a nation's worlds, make a captured ship your flagship, or buy your way into the pirate brotherhood. Haggling after a big sale, answering distress calls and demanding a merchant's cargo are yours too, unless your standing orders hand them to Teller.</p></div>
        <div><h3>Keys</h3><div class="keys">
          ${k('H', 'Take or release the helm')}${k('W A S D', 'Thrust, turn, brake (arrows work too)')}${k('Space', 'Fire at the target')}${k('L', 'Land on the nearest world')}${k('J', 'Jump from the nearest jump point')}${k('Shift', 'Afterburner, if fitted')}${k('E', 'At the helm: fire the EMP, if fitted')}${k('X', 'At the helm: lay a mine, if fitted')}${k('Q', 'At the helm: launch or recall the drones, if fitted')}${k('T', 'At the helm: demand the selected merchant\'s cargo (a crime)')}
          ${k('1 2 3', 'While a card with choices is on screen, answer it. Otherwise, game speed (4 and 5 with Time Dilation)')}${k('G', 'Goals, the Armoury and the Captain\'s Book')}${k('U', 'Upgrades (when Teller has the helm)')}${k('O', 'Open or close the port while docked')}${k('R', 'Standing, escorts and record')}${k('M', 'Galaxy chart')}${k('P', 'Pause')}${k('+ −', 'Zoom the view (or the mouse wheel)')}
          ${k('C', 'Cinema: hide the interface')}${this.fsOk() ? k('F', 'Fullscreen') : ''}${k('N', 'Mute')}${k('?', 'This help')}${k('Esc', 'Close whatever is open')}</div>
          <h3 style="margin-top:16px">Touch</h3><p>Tap the helm button in the top bar to fly: turn and brake under your left thumb, thrust and fire under your right. The menu button opens the ship, orders and jobs.</p>
          <p>Click a ship in space to target it.</p>
          ${this.saveHTML()}</div>
      </div>
      ${(() => { try { const on = !!telemetry.enabled, d = telemetry.describe ? telemetry.describe() : '', why = telemetry.why, st = on && !telemetry.active && why && why !== 'off' ? `Not sending here: ${why}.` : ''; return `<div class="tele"><button class="chk ${on ? 'on' : ''}" data-act="telemetry" role="checkbox" aria-checked="${on}"><i></i>Share anonymous play statistics</button><span class="sub">${esc(d)}${st ? ` <span class="faint">${esc(st)}</span>` : ''}</span></div>`; } catch (e) { return ''; } })()}
      ${this.eraseAsk ? `<div class="confirm" style="margin-top:8px"><span>Erase this captain and all Legacy Stars? This cannot be undone.</span><span><button class="sm danger" data-act="reset">Erase forever</button> <button class="sm" data-act="eraseNo">Keep my captain</button></span></div>`
        : `<div class="row" style="margin-top:8px;align-items:center"><button class="sm" data-act="replayIntro">Replay the introduction</button><span class="faint" style="font-size:12px">Inspired by Escape Velocity (Ambrosia Software, 1996)</span><span><button class="sm" data-act="save">Save now</button> <button class="sm" data-act="eraseAsk">Erase captain…</button></span></div>`}`;
    this.saveBind();
  }
  showWelcome(r) {
    this.helmAway('welcome');
    const S = this.S, a = S.away || {}, secs = r.seconds || a.seconds || 0, away = r.away || secs;
    const mins = Math.round(secs / 60), t = mins >= 90 ? (mins / 60).toFixed(1) + ' hours' : plural(mins, 'minute');
    const sum = r.summary || (a.jumps != null ? a : null), share = a.share || ECON.offline || 0.45, g = this.goalInfo(S);
    const cell = (label, v) => `<div><small>${label}</small><b>${v}</b></div>`;
    const wl = '', sg = sum && Array.isArray(sum.log) ? sum.log.slice(0, 4) : (S.saga || []).slice(0, 3), lrn = (sum && sum.learned) || [];   // (round 28) the log of the time away, each line once
    $('welcome').innerHTML = `<h2>Welcome back, Captain</h2><p class="dim" style="margin:6px 0 0">Report from ${AI}:</p><p style="font-size:15px;margin:4px 0 0">While you were away I kept the ${esc(this.shipName(S))} flying for <b>${t}</b>${away > secs + 120 ? ' (my log only runs that long)' : ''}, within your standing orders${sum ? `. I made ${plural(sum.jumps || 0, 'jump')}, finished ${plural(sum.jobs || 0, 'job')} and destroyed ${plural(sum.kills || 0, 'pirate')}` : ''}.${sum && (sum.fleet || sum.hangar) ? ` Your stored ships brought in ${fmt(sum.fleet || sum.hangar)} credits.` : ''}</p>
      <div class="wb"><div class="big"><small>Credits brought home</small><b>+${fmt(r.gain)}</b></div>
        ${cell('Credits now', `<span class="gold">${fmt(S.credits)}</span>`)}${sum && sum.rank && sum.rank.to > sum.rank.from ? cell('Captain\'s rank', `<span class="cyan">${sum.rank.from} → ${sum.rank.to}</span>`) : ''}</div>
      ${sum && sum.rank && sum.rank.to > sum.rank.from ? `<p class="rankaway">Rank ${sum.rank.to}: <b>${esc(sum.rank.name || '')}</b>. ${plural(sum.rank.to - sum.rank.from, 'rank')} gained while you were away${sum.rank.xp > 0 ? ` (+${fmt(sum.rank.xp)} XP)` : ''}.</p>` : sum && sum.rank && sum.rank.xp > 0 ? `<p class="sub">+${fmt(sum.rank.xp)} XP toward the next rank.</p>` : ''}
      ${(() => { const B = (sum && sum.bought) || []; if (!B.length) return ''; const gn = (id) => { const x = (this.goalsNow(S).find(g => String(g.id) === String(id)) || {}); return x.name || ''; };
        return `<div class="awaybuy" style="text-align:left;margin:4px 0 10px"><small class="faint" style="letter-spacing:.14em;text-transform:uppercase;font-size:10px">What I bought</small>${B.map(b => `<div class="row" style="align-items:center;padding:4px 0;border-top:1px solid var(--line2)"><span><b>${esc(b.name)}</b>${b.n > 1 ? ` ×${b.n}` : ''}${b.goal != null && gn(b.goal) ? `<div class="sub">Toward ${esc(gn(b.goal))}</div>` : ''}</span><span class="gold">${fmt(b.cost || 0)}</span></div>`).join('')}</div>`; })()}
      ${(() => { const lg = this.progOn() ? this.goalsNow(S)[0] : null; if (lg && lg.ladder) return `<p>${esc(this.ladderLine(S, lg))}.</p>`; return g && g.p < 1 ? `<p><b>${Math.floor(g.p * 100)}%</b> of the way to the <b>${esc(g.name)}</b>.</p>` : ''; })()}
      ${lrn.length ? `<p class="learned">In the Captain's Book I learned ${esc(this.listWords(lrn.map(x => x.name)))}${lrn.some(x => x.by === 'order' || x.by === 'ai') ? ', under your Book order' : ''}.</p>` : ''}
      ${sg.length ? `<div class="sagal" style="text-align:left;margin-bottom:10px"><small>From the log</small>${sg.map(e => `<div>${esc(gram(e.text))}</div>`).join('')}</div>` : ''}
      ${(() => { const L = this.upgradeList(S), keys = (sum && sum.canAfford) || null, can = (keys ? keys.map(k => L.find(u => u.key === k)).filter(Boolean) : L).filter(u => u.affordable && !u.lock && !u.ordered).slice(0, 3); const dec = ((sum && sum.declined) || []).slice(0, 2);
        const none = !sum || sum.boughtNothing === true || (sum.boughtNothing == null && !(sum.bought || []).length);
        return (can.length && (none || !(sum.bought || []).length) ? `<div style="text-align:left;margin:4px 0 10px"><small class="faint" style="letter-spacing:.14em;text-transform:uppercase;font-size:10px">${sum && sum.boughtNothing === true ? 'I bought nothing. You can afford' : 'You can afford'}</small>${can.map(u => `<div class="row" style="align-items:center;padding:4px 0;border-top:1px solid var(--line2)"><span><b>${esc(u.name)}</b><div class="sub">${this.whereWords(u)}</div></span>${u.kind === 'hull' ? `<button class="sm gold" data-act="upgrades">Choose · ${fmt(u.cost)}</button>` : `<button class="sm gold" data-act="upBuy" data-v="${esc(u.key)}">Buy · ${fmt(u.cost)}</button>`}</div>`).join('')}</div>` : '')
          + (dec.length ? `<p class="sub" style="text-align:left">${dec.map(d => `I did not ${esc(d.what)}: ${esc(d.why)}.`).join(' ')} <button class="link" data-act="orders">Change orders</button></p>` : ''); })()}
      ${this.storyWaitHTML(S, r, a, sum)}<p class="faint" style="font-size:12px">While you are away, Teller earns ${Math.round(share * 100)}% of what the ship averages with you watching.</p>
      <button data-act="close" class="gold" style="padding:9px 22px">Back to the bridge</button>`;
    $('welcomem').classList.add('show');
  }
  access(S, pl) { try { if (act.portAccess) return act.portAccess(S, pl); } catch (e) { /* older sim */ } return { open: true, fee: 0, discount: 0, why: '', statusName: '' }; }
  eventsOn(S, pl) { return (S.events || []).filter(e => e.known && e.planet === pl.id); }
  closedPort(S, pl, acc) {
    { const r = this.regOf(S, pl); if (r) return `<p class="flav">${esc(this.regWhy(r))}. The Concord's clerks have shut this port to us; the ship may set down for fuel, and nothing else.</p><div class="grid"><div class="card"><h4>The fine</h4><p>Paid to the Concord, it reopens this one port.</p>${this.fineBtn(S, r, pl.id)}</div></div>`; }
    const g = pl.gov || 'none', bc = act.bribeCost ? act.bribeCost(S) : 0, pc = act.pardonCost ? act.pardonCost(S, g) : 0;
    return `<p class="flav">${esc(acc.why || 'This port is closed to you')}. The ship may set down for fuel; the markets, yards and bars are shut to you.</p>
      <div class="grid"><div class="card"><h4>A word with the harbourmaster</h4><p>Pay, and this one port looks the other way for a while.</p>${this.reasonBtn(`Bribe · ${fmt(bc)}`, 'bribe', pl.id, S.credits < bc ? `Need ${fmt(bc - S.credits)} more` : '', 'gold')}</div>
      ${pc ? `<div class="card"><h4>A pardon</h4><p>Wipe the record with the ${esc((GOVS[g] || GOVS.none).name)} and every port of theirs opens again.</p>${this.reasonBtn(`Pardon · ${fmt(pc)}`, 'pardon', g, S.credits < pc ? `Need ${fmt(pc - S.credits)} more` : '', 'gold')}</div>` : ''}</div>`;
  }
  // What swapping one bay would change, in a few words.
  bayDelta(S, curId, id) {
    const sh = S.ship, list = sh.outfits.slice(); if (curId) { const i = list.indexOf(curId); if (i >= 0) list.splice(i, 1); } list.push(id);
    const a = sh.d, b = derive(sh.type, list, S), out = [];
    const add = (lab, x, y, unit = '') => { const df = Math.round(y - x); if (df) out.push(`<em class="${df > 0 ? 'good' : 'bad'}">${df > 0 ? '+' : '−'}${fmt(Math.abs(df))}${unit} ${lab}</em>`); };
    add('dps', a.dps, b.dps); add('shield', a.shield, b.shield); add('hull', a.hull, b.hull); add('hold', a.cargo, b.cargo, ' t'); add('jumps', Math.floor(a.fuel / a.jumpCost), Math.floor(b.fuel / b.jumpCost)); add('speed', a.speed, b.speed); add('survey', a.scan, b.scan);
    return out.slice(0, 2).join(' ');
  }
  slotXY(type, i, n) { const R = this.R; let m = null; try { m = R && R.mount ? R.mount(type, i, n) : null; } catch (e) { m = null; } m = m || { x: 0, y: n > 1 ? -0.16 + 0.38 * i / (n - 1) : 0.02 }; return [50 + (+m.x || 0) * 90, 50 + (+m.y || 0) * 90]; }
  // The loadout: the ship with its bays drawn, a slot to pick, and what could go in it.
  baysTab(S, pl) {
    const info = act.bayInfo(S), sh = S.ship, n = info.length;
    if (!n) return '<p class="dim">This hull has no bays.</p>';
    if (this.baySlot == null || !info[this.baySlot]) this.baySlot = (info.find(b => !b.id) || info[0]).slot;
    const cur = info[this.baySlot], kind = this.bayKind || cur.kind || 'turret', pre = kind === 'turret' ? 'turret' : 'bay', empty = info.filter(b => !b.id).length;
    const slots = info.map(b => { const [x, y] = this.slotXY(sh.type, b.slot, n); return `<button class="bslot ${b.id ? '' : 'empty'} ${(sh.bays[b.slot] || {}).blown ? 'blown' : ''} ${b.lvl ? 'lv' : ''} ${b.slot === this.baySlot ? 'on' : ''}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%" data-act="baySlot" data-v="${b.slot}" aria-label="Bay ${b.slot + 1}: ${esc(b.name)}">${b.id ? b.slot + 1 : '+'}</button>`; }).join('');
    const list = info.map(b => `<button data-act="baySlot" data-v="${b.slot}" class="${b.slot === this.baySlot ? 'on' : ''}"><span class="faint">${b.slot + 1}</span>${b.id ? `<img src="${bayThumb(b.sprite)}" alt="">` : '<span class="e">+</span>'}<span>${b.id ? esc(b.name) : '<span class="gold">Empty bay</span>'}${b.ammo != null ? ` <small>${b.ammo} shots</small>` : ''}</span></button>`).join('');
    const cell = (id) => {
      const o = OUTFITS[id]; if (!o) return '<span></span>';
      const fitted = cur.id === id, tech = OUTFIT_TECH[id] || 1, net = o.cost - cur.sell;
      const why = fitted ? '' : tech > pl.tech ? `Tech ${tech} port` : S.credits < net ? `Need ${fmt(net - S.credits)} more` : '';
      const stat = o.bay === 'turret' ? `${Math.round(o.dmg / o.reload)}/s · reach ${o.range}` : esc(o.desc || '');
      return `<button class="mk ${fitted ? 'on' : ''} ${why ? 'no' : ''}" data-act="fitBay" data-v="${id}" ${fitted || why ? 'disabled' : ''}><img src="${bayThumb(o.sprite)}" alt="" loading="lazy"><b>Mk ${MKN[o.mk]}${fitted ? ' · fitted' : ''}</b><span class="dim">${stat}</span>
        ${fitted ? '' : `<span>${this.bayDelta(S, cur.id, id)}</span><span class="pr">${fmt(o.cost)}</span>`}${why ? `<span class="why">${why}</span>` : ''}</button>`;
    };
    const fams = (BAY_FAMILIES[kind] || []).map(f => { const o1 = OUTFITS[`${pre}_${f}_1`]; if (!o1) return '';
      return `<div class="fam"><div class="fh"><b>${esc(o1.name.replace(/ Mk I$/, ''))}</b><small>${kind === 'turret' ? esc(o1.desc || '') : ''}</small></div>${this.blurb(`${pre}_${f}_1`) ? `<div class="lore" style="margin:-3px 0 6px">${esc(this.blurb(cur.family === f && cur.kind === kind && cur.id ? cur.id : `${pre}_${f}_1`))}</div>` : ''}<div class="mks">${[1, 2, 3].map(m => cell(`${pre}_${f}_${m}`)).join('')}</div></div>`; }).join('');
    return `<div class="bays"><div><div class="bayport"><canvas id="baycv"></canvas>${slots}</div>
        <div class="sub" style="margin:6px 0 2px">${esc(SHIPS[sh.type].name)} · ${plural(n, 'bay')}${empty ? ` · <span class="gold">${empty} empty</span>` : ''}</div><div class="baylist">${list}</div></div>
      <div><div class="row" style="align-items:center;gap:10px;flex-wrap:wrap"><div><h3 style="margin:0">Bay ${cur.slot + 1}</h3><b>${cur.id ? esc(cur.name) : '<span class="gold">Empty: fit a turret or a module</span>'}</b></div>
          ${cur.id ? `<button class="sm" data-act="clearBay" data-v="${cur.slot}" data-tip="Remove it and take ${fmt(cur.sell)} back">Remove · +${fmt(cur.sell)}</button>` : ''}</div>
        
        <p class="dim" style="margin:6px 0 8px">Turrets aim themselves all the way round. Modules add hold, fuel, speed, shields, sensors or repairs. A bay weighs nothing; the slot is the limit. Swapping gives ${fmt(cur.sell)} back for what is there.</p>
        <div class="seg"><button data-act="bayKind" data-v="turret" class="${kind === 'turret' ? 'on' : ''}">Turrets</button><button data-act="bayKind" data-v="module" class="${kind === 'module' ? 'on' : ''}">Modules</button></div>
        ${fams}</div></div>`;
  }
  drawBayPortrait() {
    const cv = $('baycv'), R = this.R, S = this.S; if (!cv || !R || !R.drawShipPortrait) return;
    const size = cv.clientWidth; if (!size) return; const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(size * dpr)) cv.width = cv.height = Math.round(size * dpr);
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, size, size);
    try { R.drawShipPortrait(g, S.ship.type, (S.ship.bays || []).map(b => b.id || null), size, { dpr, animate: true, fill: 0.9 }); } catch (e) { /* art still loading */ }
  }
  mmss(s) { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
  jobTags(S, m, held) {
    const t = [];
    if (m.story) t.push('<span class="tag story">story</span>');
    if (m.string) t.push(`<span class="tag" style="color:${(GOVS[m.string] || GOVS.none).color};border-color:${(GOVS[m.string] || GOVS.none).color}88">${esc((STRINGS[m.string] || {}).name || 'contract')}</span>`);
    if (m.rush) { const left = held && m.deadline != null ? m.deadline - S.t : m.due; t.push(`<span class="tag ${held && left < 30 ? 'warn' : 'goldt'}" data-tip="${m.soft ? 'A quarter more if delivered in time' : 'The fee is cut if it arrives late'}">rush · ${held && left <= 0 ? 'late' : this.mmss(left)}</span>`); }
    if (m.type === 'convoy') t.push('<span class="tag" data-tip="Bring the freighters through alive">convoy</span>');
    if (m.type === 'rescue') t.push('<span class="tag" data-tip="Find the wreck, bring the crew back">rescue</span>');
    if (m.contraband) t.push('<span class="tag warn" data-tip="Customs will fine you if they find it">contraband</span>');
    if (m.type === 'raid') { const vs = m.vs && m.vs !== 'any' && GOVS[m.vs] ? GOVS[m.vs].short : 'any nation\'s', left = m.left != null ? m.left : m.n; t.push(`<span class="tag warn" data-tip="${esc(`The Table pays to see ${vs} merchants robbed: demand their cargo at the helm (T), or set the standing orders to Rob merchants too. Each one is a crime with them.`)}">raid · ${held ? `${left} of ${m.n} left` : `rob ${m.n}`}</span>`); }
    return t.join(' ');
  }
  jobWhere(S, m) { return m.dest != null ? planetById(S, m.dest).name : S.gal.systems[m.destSys].name; }
  fleetHTML(S, compact) {
    const fl = act.fleetInfo ? act.fleetInfo(S) : []; if (!fl.length) return compact ? '' : '<p class="dim">No escorts. Captains for hire wait in the bars; a disabled ship taken as a prize can join you too.</p>';
    const docked = S.mode === 'docked', ord = S.fleetOrder || 'defend';
    const ORD = [['formation', 'Formation', 'Stay close, fire only when fired on'], ['defend', 'Defend', 'Protect the flagship'], ['attack', 'Attack', 'Go for whatever the flagship fights'], ['hold', 'Hold', 'Stay out of the fight']];
    return `<div class="seg" style="margin-bottom:6px">${ORD.map(([k, n, tip]) => `<button class="sm ${ord === k ? 'on' : ''}" data-act="fleetOrder" data-v="${k}" data-tip="${tip}">${n}</button>`).join('')}</div>` +
      fl.map(r => `<div class="esc" style="flex-wrap:wrap"><img src="${sprite(r.type)}" alt=""><div style="flex:1;min-width:0"><b>${esc(r.name)}</b>${(() => { const rec = (S.fleet || []).find(x => x.id === r.id) || {}; return rec.epithet ? ` <span class="gold" style="font-size:12px">${esc(rec.epithet)}</span>` : ''; })()} <small>${(() => { const rec = (S.fleet || []).find(x => x.id === r.id) || {}; return rec.kills ? `${rec.kills} kills · ` : ''; })()}${esc((r.rank ? r.rank + ' ' : '') + r.hull)} · ${r.kind === 'prize' ? 'prize' : 'hired'} · ${fmt(r.fee)} a day${r.tierMax ? ` ${pips(r.tier || 0, r.tierMax)}` : ''}</small>
        <div class="bar thin" style="max-width:160px"><i style="width:${pct(r.hp, 1)}%;background:linear-gradient(90deg,#ff6a5a,#ffb070)"></i></div></div>
        ${docked && r.upCost != null ? `<button class="sm" data-act="escortUp" data-v="${r.id}" ${S.credits < r.upCost ? 'disabled' : ''} data-tip="Refit her: a stronger ship for a little more pay${r.tierMax ? ` (tier ${(r.tier || 0) + 1} of ${r.tierMax})` : ''}">Refit · ${fmt(r.upCost)}</button>` : ''}${docked ? `<button class="sm" data-act="flagship" data-v="${r.id}" data-tip="Move your flag to her. Your ship joins the fleet.">Make flagship</button>` : ''}<button class="sm" data-act="dismiss" data-v="${r.id}">Pay off</button></div>`).join('');
  }
  // Hails, distress calls and sieges: small prompts in the stack. The game never waits for them.
  // Hails, decisions, distress calls and haggling: prompts that want the one slot. The game never waits on the UI.
  overlays(S) {
    const h = S.hail; if (h && this.hailId !== h.id && !this.titleOn && S.mode === 'space') { this.hailId = h.id; this.hailQuiet = this.gateHail(S, h) ? h.id : null; }
    const on = !!h && !h.quiet && !this.titleOn && S.mode === 'space' && this.hailQuiet !== h.id;
    this.show('hail', on);
    if (on) {
      this.put('hail', gram(this.promptHTML(S, h, 'hail')));
      const bar = $('hailbar'); if (bar) bar.style.width = pct(h.left, h.total || 1) + '%';
    }
    const dc = this.decisionOf(S), dcOn = !!dc && !this.titleOn;
    this.show('decision', dcOn);
    if (dcOn) { this.put('decision', gram(this.promptHTML(S, dc, 'decision'))); const bar = $('decbar'); if (bar) bar.style.width = pct(dc.left != null ? dc.left : (dc.until || 0) - S.t, dc.total || 60) + '%'; }
    const d0 = S.distress; if (d0 && !d0.answered && this.distressHide !== d0.id) { if (this.distressSeen !== d0.id) { this.distressSeen = d0.id; this.distressAt = performance.now(); } else if (this.slotNow === 'distress' && performance.now() - this.distressAt > 25000) this.distressHide = d0.id; }   // asked once, for a while; it is on the chart after that
    const d = S.distress, dOn = !!d && !d.answered && !this.titleOn && this.distressHide !== d.id;
    this.show('distress', dOn);
    if (dOn) this.put('distress', `<span><b class="hailk">Distress call</b> ${esc(TheName(d.ship))}, ${plural(d.jumps || 0, 'jump')} out. About ${fmt(d.pay)} for the rescue. The ship will not go unless you say so.</span><span style="flex:none"><button class="sm gold" data-act="distress">Answer</button> <button class="sm" data-act="distressNo" data-v="${d.id}">Ignore</button></span>`);
    // the buyer is on the pad, not in the next system: the offer goes when the ship does
    { const g0 = S.haggle; if (g0 && this.haggleSeen !== g0.id && !this.titleOn && S.mode === 'docked') { this.haggleSeen = g0.id; if (g0.card === false || this.cardGate(S, 'haggle') === 'quiet') this.haggleHide = g0.id; } }   // (the sim says when a sale is worth a card: S.haggle.card)
    const hg = S.haggle, hOn = !!hg && !this.titleOn && this.haggleHide !== hg.id && S.t <= hg.until && S.mode === 'docked' && !!S.dockedAt && (hg.planet == null || S.dockedAt.id === hg.planet);
    this.show('haggle', false); this.hagOn = hOn ? hg : null;
  }
  openRecord() { this.closeModals(); this.closeDrawer(); $('recm').classList.add('show'); this.renderRecord(); }
  knownCaptains(S) {
    const nem = (S.nemeses || []).filter(n => n && n.name), fr = (S.friends || []).filter(f => f && f.name); if (!nem.length && !fr.length) return '';
    return `<h3 style="margin-top:16px">Known captains</h3><div class="castl">${nem.map(n => `<div class="castrow">${this.face({ name: n.name, gov: 'pir', role: 'captain', id: 'nem:' + n.name }, 'md')}<div><b>${esc(n.name)}</b> <span class="tag warn">nemesis</span><div class="sub">${esc((SHIPS[n.type] || {}).name || 'A raider')} · got away ${plural(n.escapes || 1, 'time')}${n.kills ? ` · has taken ${plural(n.kills, 'ship')} from you` : ''}</div></div></div>`).join('')}
      ${fr.map(f => `<div class="castrow">${this.face({ name: f.name, gov: GOVS[f.gov] ? f.gov : 'none', role: 'trader', id: 'fr:' + f.name }, 'md')}<div><b>${esc(f.name)}</b> <span class="tag goldt">friend</span><div class="sub">${esc((SHIPS[f.type] || {}).name || 'A merchant')}${f.sys != null && S.gal.systems[f.sys] ? ` · saved in ${esc(S.gal.systems[f.sys].name)}` : ' · you saved her once'}</div></div></div>`).join('')}</div>`;
  }
  recTabs() { return `<div class="seg" style="margin:10px 0 2px;max-width:620px">${[['standing', 'Standing and fleet'], ['story', 'Story and choices'], ['saga', 'History'], ['peoples', 'Peoples']].map(([k, n]) => `<button data-act="recTab" data-v="${k}" class="${this.recTab === k ? 'on' : ''}">${n}</button>`).join('')}</div>`; }
  recordPage(S) {
    if (this.recTab === 'peoples') return this.peoplesPage(S);
    if (this.recTab === 'saga') { const sg = S.saga || [];
      return `<h3 style="margin-top:14px">Your saga</h3><p class="dim">Notable events in this galaxy, newest first.</p>${sg.length ? `<div class="sagal">${sg.map(e => `<div><small>Day ${e.day}</small>${esc(e.text)}</div>`).join('')}</div>` : '<p class="faint">Nothing worth the telling yet. It will come.</p>'}${this.knownCaptains(S)}${this.deedsExtra(S)}${this.metList(S)}`; }
    { const tl = this.taleOf(S); if (tl && tl.active) return this.filePage(S); }
    const a = this.storyInfo(S) || { name: 'The story', acts: STORY }, N = a.acts.length, cur = S.story.act, held = S.missions.find(m => m.story);
    const acts = a.acts.map((x, i) => { const t = this.storyScene(S, i, held && held.story === i + 1 ? held : null), over = i < cur, now = i === cur && !S.story.done;
      if (i > cur) return `<div class="act later"><small>Act ${i + 1}</small><b>Not yet told</b></div>`;
      return `<div class="act ${over ? 'over' : 'now'}"><small>Act ${i + 1}${over ? ' · done' : held ? ' · in hand' : ' · waiting at a bar'}</small><div class="row" style="align-items:center"><b>${esc(t.title)}</b>${over || held ? `<button class="link" data-act="${over ? 'sceneTold' : 'sceneRead'}" data-v="${over ? i : held.id}">read the scene</button>` : ''}</div>${over ? `<p class="scene sm">${esc(t.recap || this.firstSentence(t.done) || x.blurb || '')}</p>` : now && held ? `<p class="scene sm">${esc(this.firstSentence(t.offer))}</p>` : ''}</div>`; }).join('');
    const strs = Object.keys(S.strings || {}).filter(g => STRINGS[g] && ((S.strings[g].step || 0) > 0 || S.strings[g].done)).map(g => { const st = S.strings[g], def = STRINGS[g], hm = S.missions.find(m => m.string === g);
      return `<div class="act ${st.done ? 'over' : 'now'}"><small style="color:${(GOVS[g] || GOVS.none).color}">${esc((GOVS[g] || GOVS.none).name)}</small><div class="row" style="align-items:center"><b>${esc(def.name)}</b>${hm ? `<button class="link" data-act="sceneRead" data-v="${hm.id}">read the scene</button>` : ''}</div><div class="sub">${st.done ? `Finished. ${esc(def.perk)} granted.` : `Job ${Math.min(def.steps.length, st.step + 1)} of ${def.steps.length}${st.branch ? ` · you took the ${st.branch === 'a' ? 'loyal' : 'other'} road` : ''}`}</div></div>`; }).join('');
    const n = S.stats.galaxies || 0, ord = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
    const eps = Array.from({ length: n }, (_, i) => i + 1).reverse().map(i => `<div class="act over"><small>After the ${ord[i] || i + 'th'} crossing</small><p class="scene sm">${esc(this.firstSentence(this.epilogueText(i)))}</p><button class="link" data-act="epilogue" data-v="${i}">read the entry</button></div>`).join('');
    let rv = ''; try { const r = S.rival ? LORE.rival(S.seed, S.rival.name) : null; rv = r && r.label ? `<p class="dim" style="margin-top:10px">Your rival, ${esc(S.rival.name)}, is ${esc(r.label)}. ${esc(r.intro || '')}</p>` : ''; } catch (e) { rv = ''; }
    return `<div class="helpcols" style="margin-top:12px"><div><h3>${esc(a.name)} <span class="faint">· act ${Math.min(N, cur + (S.story.done ? 0 : 1))} of ${N}${S.story.done ? ' · told' : ''}</span></h3>${acts}${strs ? `<h3 style="margin-top:16px">Contracts</h3>${strs}` : ''}${this.castList(S)}</div>
      <div><h3>Across the Far Gate</h3>${eps || `<p class="dim">Nothing yet. ${esc(this.lore('rift.open', {}, S.seed) || 'They say there is a way out at the edge of the chart, when the story is done.')}</p>`}${rv}</div></div>`;
  }
  renderRecord() {
    if (this.recTab !== 'standing') { const S = this.S; $('recbox').innerHTML = gram(`<button class="x sm" data-act="close" aria-label="Close">✕</button><h2>Captain's record</h2>${this.recTabs()}${this.recordPage(S)}`); return; }
    const S = this.S, st = act.standing ? act.standing(S) : [], rec = act.record ? act.record(S) : {}, docked = S.mode === 'docked', max = WORLD.fleetMax || 3;
    const govs = st.map(s => {
      const g = GOVS[s.gov] || GOVS.none, def = STRINGS[s.gov], sr = s.string, steps = def ? def.steps.length : 0;
      const line = !def ? '' : sr && sr.done ? `<span class="good">${esc(def.name)}: finished. ${esc(def.perk)} granted.</span>` : sr && (sr.step > 0 || s.rep >= 10) ? `${esc(def.name)}: job ${Math.min(steps, sr.step + 1)} of ${steps}${sr.branch ? ` · you took the ${sr.branch === 'a' ? 'loyal' : 'other'} road` : ''}. Look for it in their bars.` : `${esc(def.name)}: their contracts open to a captain who is Known.`;
      const why = !s.pardon ? '' : !docked ? 'In port only' : S.credits < s.pardon ? `Need ${fmt(s.pardon - S.credits)} more` : '';
      return `<div class="gov"><div><b style="color:${g.color}">${esc(s.name)}</b> <span class="tag ${s.rep <= -25 ? 'warn' : s.rep >= 25 ? 'goldt' : ''}">${esc(s.status)}</span>${s.perk && def ? ` <span class="tag goldt">${esc(def.perk)}</span>` : ''}<div class="sub">${esc(s.desc || '')}</div></div>
        <div style="text-align:right"><b>${s.rep > 0 ? '+' : ''}${Math.round(s.rep)}</b>${s.pardon ? `<div>${this.reasonBtn(`${s.gov === 'pir' ? 'Buy in' : 'Pardon'} · ${fmt(s.pardon)}`, 'pardon', s.gov, why)}</div>` : ''}</div>
        <div class="repbar"><i style="left:${clamp((s.rep + 100) / 2, 0, 100)}%"></i></div>${line ? `<div class="sub" style="grid-column:span 2">${line}</div>` : ''}</div>`; }).join('');
    const tl = act.tributeList ? act.tributeList(S) : [], rv = S.rival, leads = S.leads || [];
    const cell = (k, v) => `<div><small>${k}</small><b>${v}</b></div>`;
    const tr = (S.gal.traits || []).map(t => `<span class="tag" data-tip="${esc(t.desc)}">${esc(t.name)}</span>`).join(' ');
    $('recbox').innerHTML = `<button class="x sm" data-act="close" aria-label="Close">✕</button><h2>Captain's record</h2>
      <p class="dim" style="margin-top:4px">${esc(S.gal.name)}, galaxy ${S.galIndex + 1} ${tr}</p>
      ${this.recTabs()}<div class="helpcols" style="margin-top:10px"><div>
        <h3>Standing</h3>${govs || '<p class="dim">Nobody knows your name.</p>'}
        <p class="faint" style="font-size:12px;margin-top:8px">Standing moves with what you do in a government's space: pirates killed, jobs done, ships fired on, contraband found. A bad name fades slowly, or can be bought off at their ports and at independent brokers.</p>
      </div><div>
        <h3>Escorts ${(S.fleet || []).length}/${max}</h3>${this.fleetHTML(S)}
        <h3 style="margin-top:16px">Tribute</h3>${tl.length ? tl.map(t => `<div class="row" style="align-items:center;padding:3px 0"><span><b>${esc(t.name)}</b> <small>${esc(S.gal.systems[t.sys].name)}</small></span><span><span class="gold">${fmt(t.pay)} a day</span> <button class="sm" data-act="release" data-v="${t.planet}" data-tip="Let the world go; its government thinks better of you">Release</button></span></div>`).join('') : '<p class="dim">No world pays you tribute. A small, weakly defended world can be made to: open the chart while you are in its system.</p>'}
        ${leads.length ? `<h3 style="margin-top:16px">Leads</h3>${leads.map(l => `<div class="row"><span>A derelict cache in <b>${esc(S.gal.systems[l.sys].name)}</b></span><span><span class="gold">about ${fmt(l.pay)}</span> · ${this.mmss(l.until - S.t)} left</span></div>`).join('')}` : ''}
        ${rv ? `<h3 style="margin-top:16px">Rival</h3><p>${esc(rv.name)}${rv.meets ? `: met ${plural(rv.meets, 'time')}. They have won ${rv.won}, you ${rv.lost}.` : ' has heard of you. You have not met yet.'}${rv.cWon || rv.cLost ? ` At races and wagers: you ${rv.cLost || 0}, they ${rv.cWon || 0}.` : ''}${rv.declined ? ` You have declined ${plural(rv.declined, 'challenge')}.` : ''}${rv.edge != null && rv.meets ? (rv.edge > 1.05 ? ' They come heavier each time you win.' : rv.edge < 0.8 ? ' They are coming with less, to tempt you.' : '') : ''}</p>` : ''}
        ${this.incomeBar(S) ? `<h3 style="margin-top:16px">Earnings</h3>${this.incomeList(S)}` : ''}
        ${(() => { const f = S.stats.fights; if (!f || !f.n) return ''; return `<h3 style="margin-top:16px">Fights</h3><div class="wb" style="grid-template-columns:repeat(3,1fr);margin:0">${cell('Fought', fmt(f.n))}${cell('Won', fmt(f.won))}${cell('Lost', fmt((f.lost || 0) + (f.died || 0)))}${cell('Ran from', fmt(f.fled || 0))}${cell('Hard fights', `${fmt(f.serious || 0)} <small class="sub">${f.seriousLost || 0} lost</small>`)}${cell('Closest win', f.won && f.closest < 1 ? Math.round(f.closest * 100) + '% odds' : 'none yet')}${cell('Comebacks', fmt(f.swings || 0))}${cell('Longest', this.mmss(f.longest || 0))}${cell('Beaten', fmt(S.stats.defeats || 0))}</div>`; })()}
        <h3 style="margin-top:16px">Deeds</h3><div class="wb" style="grid-template-columns:repeat(3,1fr);margin:0">${cell('Rating', esc(rec.rating || ratingName(S.stats.kills)))}${cell('Kills', fmt(S.stats.kills))}${cell('Prizes taken', fmt(rec.captures || 0))}${cell('Rescues', fmt(rec.rescues || 0))}${cell('Smuggled', fmt(rec.smuggled || 0) + ' t')}${cell('Fines paid', fmt(rec.fines || 0))}${S.stats.cornered ? cell('Cornered', fmt(S.stats.cornered)) : ''}${S.stats.escaped ? cell('Chases escaped', fmt(S.stats.escaped)) : ''}${S.stats.fuelPlanned ? cell('Fuel stops planned', fmt(S.stats.fuelPlanned)) : ''}${S.stats.seized ? cell('Cargo seized', fmt(S.stats.seized) + ' t') : ''}${S.stats.haggles ? cell('Haggles', fmt(S.stats.haggles)) : ''}${cell('Crimes', fmt(rec.crimes || 0))}${cell('Ships lost', fmt(S.stats.deaths || 0))}${cell('Gates crossed', fmt(S.stats.galaxies || 0))}</div>
      </div></div>`;
  }
  incomeSrc() { return [['trade', 'Trade', '#ffd98a'], ['mission', 'Jobs', '#ffb070'], ['bounty', 'Bounties', '#ff7a6a'], ['survey', 'Surveys', '#7fe3ff'], ['find', 'Finds', '#e0b4ff'], ['tribute', 'Tribute', '#c9a0ff'], ['rescue', 'Rescues', '#9ff0b8'], ['duel', 'Duels', '#ff9ad0'], ['piracy', 'Piracy', '#d06a5a']]; }
  incomeTip(S) {
    const by = S.stats.by || {}, SRC = this.incomeSrc(), tot = SRC.reduce((a, [k]) => a + Math.max(0, by[k] || 0), 0); if (tot <= 0) return '';
    return '<br>Earned so far: ' + SRC.filter(([k]) => by[k] > 0).map(([k, n, c]) => `<span style="color:${c}">${n} ${Math.round(by[k] / tot * 100)}%</span>`).join(' · ') + (by.upkeep < 0 ? `<br><span class="bad">Escort upkeep −${fmt(-by.upkeep)}</span>` : '');
  }
  incomeList(S) {
    const by = S.stats.by || {}, SRC = this.incomeSrc(), tot = SRC.reduce((a, [k]) => a + Math.max(0, by[k] || 0), 0) || 1;
    const COST = [['upkeep', 'Escort upkeep'], ['fines', 'Fines, bribes and bar rounds'], ['fees', 'Port fees']];
    return SRC.filter(([k]) => by[k] > 0).map(([k, n, c]) => `<div class="row sub" style="align-items:center;gap:10px"><span style="width:70px;color:var(--ink)">${n}</span><div class="bar thin" style="flex:1;margin:0"><i style="width:${by[k] / tot * 100}%;background:${c}"></i></div><span style="width:64px;text-align:right">${fmt(by[k])}</span></div>`).join('') +
      COST.filter(([k]) => by[k] < 0).map(([k, n]) => `<div class="row sub"><span class="bad">${n}</span><span class="bad">−${fmt(-by[k])}</span></div>`).join('');
  }
  // The bay row and the escorts, for the ship card.
  shipExtras(S) {
    const sh = S.ship, bays = sh.bays || []; let out = '';
    if (bays.length) out += `<div class="row" style="align-items:center;margin-top:5px"><span class="dim" data-tip="Bays are slots on the outside of the ship. Each holds a self-aiming turret or a module. Fit them in port, on the Bays tab.">Bays</span><span class="bayicons">${bays.map(b => b.id && OUTFITS[b.id] ? `<img src="${bayThumb(OUTFITS[b.id].sprite || b.id)}" alt="" data-tip="${esc(OUTFITS[b.id].name)}">` : (b.blown ? '<i class="blown" data-tip="Shot away in a beating: the mount is scorched and empty. Refit it in port."></i>' : '<i data-tip="Empty bay: fit a turret or module in port"></i>')).join('')}</span></div>`;
    out += this.gearLine(S);
    const warn = [sh.hot ? '<span class="tag warn" data-tip="The afterburner has overheated and will relight when it cools">afterburner overheated</span>' : sh.heat > 0.55 ? `<span class="tag goldt">burner heat ${Math.round(sh.heat * 100)}%</span>` : '', sh.ionT > S.t ? `<span class="tag" style="color:#c6a0ff;border-color:#c6a0ff88" data-tip="An ion hit has knocked a system out for a few seconds">ion: ${esc(sh.ionSys || 'systems')} down</span>` : ''].filter(Boolean);
    if (warn.length) out += `<div style="margin-top:5px;display:flex;gap:4px;flex-wrap:wrap">${warn.join('')}</div>`;
    const hot = Object.keys(S.hot || {}).filter(g => S.hot[g] && GOVS[g]);
    if (hot.length) out += `<div class="row" style="margin-top:4px" data-tip="Their patrols will stop you and their customs will seize it and fine you"><span class="bad">Contraband</span><span class="bad" style="font-size:12px">illegal: ${hot.map(g => GOVS[g].short).join(', ')}</span></div>`;
    out += this.pirShipRows(S);
    const fl = act.fleetInfo && (S.fleet || []).length ? act.fleetInfo(S) : [];
    if (fl.length && fl.some(r => hullRank(r.type) > hullRank(sh.type))) { const big = true; out += `<div class="row" style="margin-top:5px" data-tip="${big ? 'An escort outclasses your flagship. In port, Record lets you move your flag to her.' : 'Your flag flies here; the escorts follow.'}"><span class="gold">⚑ Flagship</span><span class="${big ? 'gold' : 'dim'}" style="font-size:12px">${esc(SHIPS[sh.type].name)}${big ? ' · an escort is the bigger ship' : ''}</span></div>`; }
    if (fl.length) out += `<div class="row" style="align-items:center;margin-top:5px"><span class="dim">Escorts</span><span class="escs">${fl.map(r => `<span data-tip="${esc(r.name + ' · ' + (r.rank ? r.rank + ' ' : '') + r.hull)}"><img src="${sprite(r.type)}" alt=""><i><b style="width:${pct(r.hp, 1)}%"></b></i></span>`).join('')}<button class="link" data-act="record" style="margin-left:4px">${esc(S.fleetOrder || 'defend')}</button></span></div>`;
    return out;
  }
  // The blind jump to the selected system, with what it costs and risks, or why not.
  blindHTML(S, id) {
    if (id == null || id === S.sysId || !act.shortcutInfo) return '';
    let b; try { b = act.shortcutInfo(S, id); } catch (e) { return ''; }
    if (!b || /lane/.test(b.why || '') || /chart/.test(b.why || '')) return '';
    const nm = esc(S.gal.systems[id].name);
    return `<div><h3>Blind jump</h3><div class="sub">Straight to ${nm} with no lane${b.saves > 0 ? `: saves ${plural(b.saves, 'jump')}` : ''}. Burns ${Math.round(b.fuel)} fuel (you have ${Math.round(S.ship.fuel)}) and risks hull damage ${Math.round(b.risk * 100)}% of the time. Only you make this call.</div>
      <div style="margin-top:6px">${this.reasonBtn('Blind jump', 'blind', id, b.ok ? '' : esc(b.why), 'danger')}</div></div>`;
  }
  tributeHTML(S) {
    if (!act.tributeInfo) return '';
    const here = S.gal.systems[S.sysId].planets.filter(p => p.inhabited); let out = '';
    for (const p of here) {
      let t; try { t = act.tributeInfo(S, p.id); } catch (e) { continue; }
      if (!t || (!t.ok && /defended|populous|lives/.test(t.why))) continue;
      const why = !t.ok ? esc(t.why) : S.mode !== 'space' ? 'Launch first' : '';
      out += `<div style="margin-bottom:6px"><b>${esc(p.name)}</b><div class="sub">${p.tribute ? `Pays you ${fmt(p.tribute.pay)} a day.` : `${plural(t.waves, 'wave')} of defenders · your odds ×${t.odds} · would pay ${fmt(t.pay)} a day · costs standing with the ${(GOVS[t.gov] || GOVS.none).short}`}</div>
        ${p.tribute ? '' : `<div style="margin-top:4px">${this.reasonBtn('Demand tribute', 'tribute', p.id, why, t.odds >= 1.2 ? 'gold' : 'danger')}</div>`}</div>`;
    }
    return out ? `<div><h3>Tribute here</h3>${out}</div>` : '';
  }
  // One line from the writer's library. `seed` makes it stable (a planet, a visit); without one it
  // is drawn fresh. Never the sim's own generator. '' if the library has nothing.
  lore(kind, ctx, seed) { try { return LORE.line ? LORE.line(kind, ctx || {}, seed != null ? LORE.rngFrom(seed >>> 0) : Math.random) || '' : ''; } catch (e) { return ''; } }
  blurb(id) { try { return LORE.blurb ? LORE.blurb(id) || '' : ''; } catch (e) { return ''; } }
  firstSentence(t) { const parts = String(t || '').match(/[^.!?]*[.!?]+["”']?(\s|$)/g); if (!parts) return String(t || ''); let out = ''; for (const x of parts) { out += x; if (out.length >= 48) break; } return out.trim(); }
  // Tonight's bar: a name that belongs to the place, and a scene that holds for the visit.
  barScene(S, pl) {
    const gov = pl.gov || 'none', visit = ((pl.seed ^ Math.round((S.lastDock || 0) * 7)) >>> 0), r = LORE.rngFrom ? LORE.rngFrom(visit ^ 0xb00) : Math.random;
    let name = ''; try { name = LORE.barName(gov, LORE.rngFrom((pl.seed ^ 0xba5) >>> 0)); } catch (e) { name = ''; }
    const ship = SHIPS[S.ship.type].name;
    let ts = null; try { if (LORE.lineWithSpeaker) ts = LORE.lineWithSpeaker('bar.tender', { gov, ship, seed: 'bar:' + pl.id }, LORE.rngFrom((visit ^ 0x7e4d) >>> 0)); } catch (e) { ts = null; }
    const parts = [this.lore('bar.scene', { gov, ptype: pl.type }, visit), ts && ts.text ? ts.text : this.lore('bar.tender', { gov, ship }, visit ^ 0x7e4d)];
    if (pl.black && r() < 0.6) parts.push(this.lore('cast.fence', { gov, ship }, visit ^ 0xfe9c)); else if (r() < 0.5) parts.push(this.lore('bar.patron', { gov }, visit ^ 0x9a70));
    let cast = null; try { cast = LORE.CAST.bartender[gov]; } catch (e) { cast = null; }
    const named = !!(cast && parts[1] && parts[1].includes(cast.name.split(' ').pop()));
    const sp = ts && ts.text && ts.speaker ? ts.speaker : null, own = sp && cast && sp.name && cast.name.includes(sp.name.split(' ').pop());
    if (sp) { this.meet(S, sp, 'Keeps the bar on ' + pl.name); return { name: (own && cast.bar) || name || 'The bar', parts: parts.filter(Boolean), tender: sp.name || '', sp }; }
    return { name: (named && cast.bar) || name || 'The bar', parts: parts.filter(Boolean), tender: named ? cast.name : '' };
  }
  // ---- story and contract scenes. The sim keeps the facts; the telling comes from the library.
  storyInfo(S) { try { return act.storyArc ? act.storyArc(S) : null; } catch (e) { return null; } }
  storyScene(S, i, m) {
    const a = this.storyInfo(S) || { name: 'The story', acts: STORY, index: 0 }, base = a.acts[i] || {};
    const ctx = m ? { planet: m.dest != null ? planetById(S, m.dest).name : undefined, system: S.gal.systems[m.destSys] ? S.gal.systems[m.destSys].name : undefined, name: m.bossName } : {};
    const own = S.story && S.story.scene && S.story.scene.act === i && !ctx.planet ? S.story.scene : null;
    let t = null; try { t = own || LORE.storyText(a.name, i, ctx); if (t && t.title !== base.title && base.title) t = LORE.storyText(S.galIndex, i, ctx); if (t && base.title && t.title !== base.title) t = null; } catch (e) { t = null; }
    return { kind: 'story', arc: a.name, n: i + 1, N: a.acts.length, title: (t && t.title) || base.title || 'The next act', client: (t && t.client) || '', offer: (t && t.offer) || base.blurb || '', accept: (t && t.accept) || '', decline: (t && t.decline) || '', done: (t && t.done) || '', recap: (t && t.recap) || '', previously: (t && t.previously) || [] };
  }
  stringScene(S, m) {
    const gov = m.string, def = STRINGS[gov] || {}, h = G.hashStr('s' + S.gal.seed + gov), swap = Number.isInteger(m.si) ? m.si : (h & 1) && m.step < 2 ? 1 - m.step : m.step, bit = m.si != null && typeof m.alt === 'number' ? m.alt : m.telling != null ? +m.telling : (h >> (2 + m.step)) & 1;
    const branch = m.step === 2 ? m.branch : m.step === 3 ? ((S.strings[gov] || {}).branch || m.need || null) : null;
    const ctx = { planet: m.dest != null ? planetById(S, m.dest).name : undefined, system: S.gal.systems[m.destSys] ? S.gal.systems[m.destSys].name : undefined, name: m.bossName, to: m.to, foe: m.foe };
    let t = null, meta = null; try { t = LORE.stringText(gov, swap, branch, bit, ctx); meta = LORE.stringMeta(gov); } catch (e) { t = null; }
    const found = t && t.found;
    return { kind: 'string', gov, arc: def.name || 'A contract', n: m.step + 1, N: (def.steps || []).length || 4, title: (found && t.title) || m.title.replace(/^.*?: /, ''), client: meta ? meta.contact || '' : '', intro: meta && m.step === 0 ? meta.intro || '' : '',
      offer: (found && t.offer) || m.blurb || '', accept: found ? t.accept : '', decline: found ? t.decline : '', done: found ? t.done : '', dilemma: t ? t.dilemma : '', stakes: t ? t.stakes : '' };
  }
  sceneFor(S, m) { return m.story ? this.storyScene(S, m.story - 1, m) : m.string ? this.stringScene(S, m) : null; }
  // What to show: an offer on the board (with its fork, if any), a job in hand, or a chapter already told.
  openScene(sc) { this.scene = sc; try { const S = this.S, m = sc.ids ? (S.missions.find(x => String(x.id) === String(sc.ids[0])) || this.findMission(String(sc.ids[0]))) : null, t = m ? this.sceneFor(S, m) : null; if (t && t.client) this.meet(S, { id: 'client:' + t.client, name: t.client.split(',')[0], role: t.client.split(',').slice(1).join(',').trim() || t.arc, gov: t.gov, key: this.faceKey({ name: t.client.split(',')[0], cast: t.kind === 'string' ? 'string.' + t.gov : undefined }) }, `${sc.mode === 'offer' ? 'Offered' : 'Gave'} you: ${t.title}`); } catch (e) { /* no scene */ } this.closeDrawer(); $('scenem').classList.add('show'); this.renderScene(); }
  openSceneFor(id) {
    const S = this.S, held = S.missions.find(m => String(m.id) === String(id));
    if (held) return this.openScene({ mode: 'read', ids: [held.id] });
    const m = this.findMission(String(id)); if (!m) return;
    const pair = m.string && m.branch ? this.boardJobs(S, S.dockedAt).filter(x => x.string === m.string && x.step === m.step && x.branch) : [m];
    this.openScene({ mode: 'offer', ids: pair.map(x => x.id) });
  }
  renderScene() {
    const S = this.S, sc = this.scene, box = $('scenebox'); if (!sc) return;
    const find = (id) => S.missions.find(m => String(m.id) === String(id)) || this.findMission(String(id));
    const close = `<button class="x sm" data-act="close" aria-label="Close">✕</button>`;
    const P = (t, cls = 'scene') => t ? `<p class="${cls}">${esc(t)}</p>` : '';
    if (sc.mode === 'told') {          // from the Story page: an act of the arc, with everything that was said
      const t = this.storyScene(S, sc.act, S.missions.find(m => m.story === sc.act + 1)), over = S.story.act > sc.act;
      box.innerHTML = `${close}<div class="scenehead">${t.client ? this.clientFace(S, t, 'lg') : ''}<div><small class="kick">${esc(t.arc)} · act ${t.n} of ${t.N}</small><h2>${esc(t.title)}</h2>${t.client ? `<div class="client">${esc(t.client)}</div>` : ''}</div></div>${P(t.offer)}${P(t.accept, 'scene said')}${over ? P(t.done) : '<p class="dim">This act is not finished yet.</p>'}
        <div class="row" style="margin-top:12px"><span></span><button data-act="close">Close</button></div>`; return;
    }
    if (sc.mode === 'result') { box.innerHTML = `${close}<small class="kick">${esc(sc.kick || '')}</small><h2>${esc(sc.title || '')}</h2>${P(sc.text)}<div class="row" style="margin-top:12px"><span></span><button class="gold" data-act="close">${esc(sc.btn || 'Close')}</button></div>`; return; }
    const ms = sc.ids.map(find).filter(Boolean); if (!ms.length) { this.closeModals(); return; }
    const m0 = ms[0], t0 = this.sceneFor(S, m0), free = S.ship.d.cargo - cargoUsed(S.ship);
    const why = (m) => sc.mode !== 'offer' ? '' : S.mode !== 'docked' ? 'In port only' : S.missions.length >= 4 ? 'Books are full (4/4)' : m.type === 'cargo' && m.tons > free ? `Needs ${m.tons} t free in the hold` : '';
    const where = (m) => `→ ${esc(this.jobWhere(S, m))}${m.jumps ? ` · ${plural(m.jumps, 'jump')}` : ''} · <b class="gold">${fmt(m.pay)}</b>`;
    const prev = t0.previously && t0.previously.length ? `<details class="prev"><summary>Previously</summary>${t0.previously.map(x => `<p>${esc(x)}</p>`).join('')}</details>` : '';
    let body;
    if (ms.length > 1) {               // the fork: the dilemma once, then each road with what it costs
      const roads = ms.slice().sort((a, b) => (a.branch > b.branch ? 1 : -1)).map(m => { const t = this.stringScene(S, m), rep = m.rep ? Object.entries(m.rep).map(([k, n]) => `<span class="${n > 0 ? 'good' : 'bad'}">${(GOVS[k] || {}).short || k} ${n > 0 ? '+' : ''}${n}</span>`).join(' · ') : '';
        return `<div class="card" style="${m.alt ? 'border-color:rgba(255,217,138,.5)' : ''}"><h4>${esc(t.title)}</h4>${P(t.offer, 'scene sm')}${t.stakes ? `<p class="stakes">${esc(t.stakes)}</p>` : ''}<div class="sub">${where(m)}${rep ? ` · ${rep}` : ''}</div>
          <div style="margin-top:8px;text-align:right">${this.reasonBtn(m.alt ? 'Take the other road' : 'Take the loyal road', 'sceneAccept', m.id, why(m), m.alt ? 'gold' : '')}</div></div>`; }).join('');
      body = `${P(t0.dilemma || 'There are two ways to do this, and only you can choose the second.')}<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">${roads}</div><div class="row" style="margin-top:12px"><span class="faint">If you do not choose, Teller takes the loyal road after a few landings.</span><button data-act="close">Not now</button></div>`;
    } else {
      const w = why(m0);
      body = `${t0.intro ? P(t0.intro, 'scene said') : ''}${P(t0.offer)}<div class="sub" style="margin:8px 0">${where(m0)} ${this.jobTags(S, m0, sc.mode !== 'offer')}</div>` + (sc.mode === 'offer'
        ? `<div class="row" style="margin-top:12px;align-items:center"><button data-act="sceneDecline" data-v="${m0.id}">Not now</button><span style="text-align:right">${this.reasonBtn('Accept', 'sceneAccept', m0.id, w, 'gold')}</span></div>`
        : `${P(t0.accept, 'scene said')}<div class="row" style="margin-top:12px"><span class="faint">On the books.</span><button data-act="close">Close</button></div>`);
    }
    box.innerHTML = `${close}<div class="scenehead">${t0.client ? this.clientFace(S, t0, 'lg') : ''}<div><small class="kick">${esc(t0.arc)} · ${t0.kind === 'story' ? 'act' : 'job'} ${t0.n} of ${t0.N}</small><h2>${esc(ms.length > 1 ? 'A choice' : t0.title)}</h2>${t0.client ? `<div class="client">${esc(t0.client)}</div>` : ''}</div></div>${prev}${body}`;
  }
  sceneAccept(id) {
    const S = this.S, m = this.findMission(String(id)); if (!m) return;
    const t = this.sceneFor(S, m); (this.seenMis || (this.seenMis = {}))[String(m.id)] = 1;
    if (!act.accept(S, m)) return this.renderScene();
    this.cache.dockbody = null;
    this.openScene({ mode: 'result', kick: `${t.arc} · accepted`, title: t.title, text: t.accept || 'It is on the books.', btn: 'Back to the bar' });
  }
  sceneDecline(id) { const m = this.findMission(String(id)), t = m ? this.sceneFor(this.S, m) : null; if (t && t.decline) this.openScene({ mode: 'result', kick: `${t.arc} · not now`, title: t.title, text: t.decline, btn: 'Back to the bar' }); else this.closeModals(); }
  // New chapters and finished ones, noticed whoever took them: a card to open, never a wall in the way.
  barWaiting(S, pl) {
    const m = this.barMemo; if (m && m.key === S.lastDock && performance.now() - m.at < 1500) return m.n;
    let n = 0; try { n = this.boardJobs(S, pl).filter(j => j.story || j.string).length; } catch (e) { n = 0; }
    this.barMemo = { key: S.lastDock, at: performance.now(), n }; return n;
  }
  storyTick(S) {
    if (S.mode === 'docked' && S.dockedAt && S.dockedAt.inhabited && this.barTold !== S.lastDock && performance.now() - (this.dockAt || 0) > 1500) { this.barTold = S.lastDock; const n = this.barWaiting(S, S.dockedAt);
      if (n) this.toast({ small: `At the bar · ${S.dockedAt.name}`, title: n > 1 ? `${n} jobs are waiting for you at the bar on ${S.dockedAt.name}` : `A job is waiting for you at the bar on ${S.dockedAt.name}`, sub: `${AI} leaves story and government work for you to accept. <u>Open the bar</u>`, em: '❖', act: 'portTab', v: 'bar', port: S.dockedAt.id, life: 12000 }); }
    if (S.mode !== 'docked' && this.toasts.some(t => t.port != null)) { this.toasts = this.toasts.filter(t => t.port == null); this.renderToasts(); }   // the bar's job is for this port: it goes when the ship does
    if (!this.strStep) { this.seenMis = this.seenMis || {}; for (const m of S.missions) if (m.story || m.string) this.seenMis[String(m.id)] = 1; this.strStep = {}; for (const g of Object.keys(S.strings || {})) this.strStep[g] = (S.strings[g].step || 0) + (S.strings[g].done ? 10 : 0); return; }
    for (const m of S.missions) if ((m.story || m.string) && !this.seenMis[String(m.id)]) {
      this.seenMis[String(m.id)] = 1; const t = this.sceneFor(S, m);
      this.toast({ cls: m.story ? 'violet' : '', small: `New chapter · ${t.arc}`, title: t.title, sub: esc(this.firstSentence(t.offer || t.accept)) + ' <u>Read</u>', em: '❖', act: 'sceneRead', v: String(m.id), life: 11000 });
    }
    for (const g of Object.keys(S.strings || {})) { const now = (S.strings[g].step || 0) + (S.strings[g].done ? 10 : 0), was = this.strStep[g] ?? now;
      if (now > was) { const step = Math.min((S.strings[g].step || 1) - (S.strings[g].done ? 0 : 1), 3), def = STRINGS[g] || {}; let t = null; try { t = this.stringScene(S, { string: g, step: S.strings[g].done ? ((def.steps || []).length || 4) - 1 : step, branch: S.strings[g].branch, title: '', destSys: S.sysId }); } catch (e) { t = null; }
        let fin = ''; try { fin = S.strings[g].done ? (LORE.stringMeta(g) || {}).finale || '' : ''; } catch (e) { fin = ''; }
        const text = [t && t.done, fin].filter(Boolean).join(' ');
        if (text) this.toast({ small: S.strings[g].done ? `${def.name || 'Contract'} · finished` : `${def.name || 'Contract'} · job done`, title: (t && t.title) || def.name || '', sub: esc(this.firstSentence(text)) + ' <u>Read</u>', em: '❖', act: 'sceneText', v: JSON.stringify({ kick: def.name, title: (t && t.title) || def.name, text }), life: 10000 }); }
      this.strStep[g] = now; }
  }
  // Called by main before the renderer empties S.fx: ship-to-ship chatter for the comms line.
  // Was the stake of a lost race handed back? The story (Reyk's first race) refunds a lost purse in the
  // same step that raises contestEnd and clears R.purse, so the UI remembers whether a purse was held,
  // and reads the story's log line as a second witness. f.refunded wins if the story ever sets it.
  stakeRefunded(S, f) {
    const line = (S.log || []).slice(0, 4).find(l => Math.abs(l.t - S.t) < 2 && /costs nothing this once|waves it off/i.test(l.text || ''));
    if (f.refunded != null) { if (f.refunded && line) this.refundLine = line; return !!f.refunded; }   // the story says so (story.js sets refunded and refund)
    if (!line || line === this.refundLine) return false; this.refundLine = line; return true;          // an older story: its log line, used once
  }
  fx(S) {
    if (!S.fx || !S.fx.length) return;
    for (const f of S.fx) {
      if (!this.titleOn || f.type === 'newShip') this.storeFx(S, f);
      this.r8Fx(S, f);
      this.taleFx(S, f); this.taleFx2(S, f); this.progFx(S, f);
      if (f.type === 'encounter' && f.kind === 'reinforce') this.encTag = { kind: 'reinforce', until: performance.now() + 6000 };
      else if (f.type === 'fightEnd') { const r = f.result, close = f.closest != null && f.closest < 0.35;
        const line = r === 'lost' ? '' : r === 'won' && f.swings >= 2 ? `A comeback: the fight turned ${f.swings} times before it was won.` : r === 'won' && close ? `A near thing. Won from ${Math.round(f.closest * 100)}% odds${f.loot > 0 ? `, and ${fmt(f.loot)} for it` : ''}.` : r === 'fled' && close ? 'Got clear, and only just.' : '';
        const he = S.helmEdge, hd = he ? he.dealt - (this.heAt ? this.heAt.dealt : 0) : 0, hs = he ? he.spared - (this.heAt ? this.heAt.spared : 0) : 0; this.heAt = he ? { dealt: he.dealt, spared: he.spared } : null;
        const hl = S.manual && (hd > 1 || hs > 1) ? `At the helm that fight: +${fmt(hd)} damage dealt, ${fmt(hs)} avoided.` : '';
        if ((line || hl) && !this.titleOn) this.helmMsg(esc([line, hl].filter(Boolean).join(' ')), 'info'); }
      else if (f.type === 'refused' && f.what === 'bay') this.helmMsg(f.why === 'cargo' ? 'The hold is too full to lose that pod. Sell some cargo first.' : 'That fitting cannot come out just now.');
      else if ((f.type === 'bayblown' || f.type === 'bayLost') && (f.e == null || f.e === S.ship) && this.blownAt !== S.t && (this.blownAt = S.t) && !this.titleOn && OUTFITS[f.id]) this.helmMsg(`Bay ${f.slot + 1} is shot away: the ${esc(OUTFITS[f.id].name)} is gone.`);
      else if (f.type === 'beaten' && !this.titleOn) this.beatenCard(S, f);
      else if (f.type === 'contestEnd' && !this.titleOn) { const back = !f.won && this.stakeRefunded(S, f), net = f.won ? f.stake || 0 : back ? 0 : -(f.stake || 0);   // a stake handed back is not a loss
        this.toast({ small: f.kind === 'race' ? 'The race' : 'The wager', title: f.won ? `Won from ${f.with || 'your rival'}` : `Lost to ${f.with || 'your rival'}`, sub: `${f.kind === 'race' ? (f.won ? 'First keel on the pad.' : 'They were down first.') : `${fmt(f.mine || 0)} against ${fmt(f.theirs || 0)}.`} ${back ? `The purse was not yours to lose${f.refund ? `: the ${fmt(f.refund)} came back` : ''}. It cost you nothing.` : net ? (net > 0 ? '+' : '−') + fmt(Math.abs(net)) : ''}`, em: '⚑', cls: f.won ? '' : 'violet', life: 9000, soon: true }); }
      else if (f.type === 'duelEnd' && !this.titleOn) this.toast({ small: 'The duel', title: f.won ? `${f.with || 'Your rival'} surrendered` : `You surrendered to ${f.with || 'your rival'}`, sub: f.stake ? `${f.won ? '+' : '−'}${fmt(f.stake)}` : '', em: '⚔', cls: f.won ? '' : 'violet', soon: true });
      else if (f.type === 'convoyAbandoned' && !this.titleOn) this.helmMsg(`Ran, and left the convoy: the job is lost, and the ${esc((GOVS[f.gov] || GOVS.none).short)} will remember it.`);
    }
    this.pirFx(S); this.r14Fx(S);
    for (const f of S.fx) if (f.type === 'callout' && f.text) {
      const e = f.e || {}, now = performance.now();
      if (now - (this.commAt || 0) < 1400 && this.comms.length >= 2) continue;
      this.commAt = now; const mine = !!e.escort || e === S.ship, g = GOVS[e.gov] || (e.team === 'pirate' ? GOVS.pir : null);
      this.comms.push({ id: ++this.commId, face: this.face({ ...(f.speaker && f.speaker.name ? this.fromSpeaker(f.speaker) : this.speaker(S, e, f.key === 'mayday' ? 'distress' : undefined)), ...(mine ? { color: '#9ff0b8' } : {}) }, 'cm', true), ...(() => { const sp = (f.speaker && f.speaker.name) || (e.speaker && e.speaker.name) || '', ship = e.name || (f.params && f.params.name) || (SHIPS[e.type] ? (e.rank || '') + SHIPS[e.type].name : ''), named = !!e.name && !(SHIPS[e.type] && e.name === SHIPS[e.type].name);
        return sp ? { who: sp, ship: ship && ship !== sp ? ship : '' } : named ? { who: e.name, ship: SHIPS[e.type] ? SHIPS[e.type].name : '' } : { who: e === S.ship ? AI_CAP : mine ? 'Your escort' : 'Their crew', ship }; })(), col: mine ? '#9ff0b8' : g ? g.color : '#b9c2d6', text: f.text, until: now + clamp(2600 + f.text.length * 55, 3500, 8000) });
      if (this.comms.length > 3) this.comms.shift();
      this.commDirty = true;
    }
  }
  // Struck, not sunk: what the victors took, and how long the ship will limp.
  beatenCard(S, f) {
    const by = f.by ? (f.by.name || (f.by.rank || '') + (SHIPS[f.by.type] || {}).name || 'them') : 'them', limp = Math.max(0, Math.round((S.ship.limpT || 0) - S.t));
    const lb = S.lastBeating || {}, bayLost = f.bay || lb.bay;
    const bayName = bayLost && (bayLost.name || (OUTFITS[bayLost.id || bayLost] || {}).name);
    const lost = [bayName ? `the ${bayName}, shot off its mount` : '', f.cargo ? `${fmt(f.cargo)} t of cargo` : '', f.credits ? `${fmt(f.credits)} credits` : '', f.escort ? `${esc(theName(f.escort))}, lost covering you` : ''].filter(Boolean);
    $('letter').innerHTML = `<div class="hailtop">${this.face(this.speaker(S, f.by || {}), 'md', true)}<div><small style="color:var(--red)">Beaten</small><p style="font-style:normal;font-family:var(--body)">The ${esc(this.shipName(S))} struck her colours to ${esc(by)}. ${lost.length ? `They took ${lost.join(', ')}.` : 'They took nothing worth the name.'} ${f.towed ? 'A patrol has her under tow: the drive will be back in moments.' : `She is limping${limp ? ` for about ${limp} s` : ''}: slow, shields down, no fight left in her.`}</p></div></div><div class="row"><span class="faint">The ship survives. No insurance claim.</span><button class="sm" data-act="letterOk">Carry on</button></div>`;
    this.show('letter', true); clearTimeout(this.letterT); this.letterT = setTimeout(() => this.show('letter', false), 14000);
  }
  commsTick() {
    if (this.small && this.comms.length) { const t = $('target'), c = $('comms'), want = !this.wide && t && !t.hidden ? Math.round(t.getBoundingClientRect().bottom + 6) + 'px' : ''; if (c.style.top !== want) c.style.top = want; if (this.wide && t && !t.hidden) { const l = Math.round(t.getBoundingClientRect().right + 8) + 'px'; if (c.style.left !== l) c.style.left = l; } else if (c.style.left) c.style.left = ''; }
    if (!this.small && this.comms.length) { const t = $('target'), lg = $('log'), c = $('comms'); const tb = t && !t.hidden ? t.getBoundingClientRect().bottom : $('radar').getBoundingClientRect().bottom, room = lg.getBoundingClientRect().top - 8 - tb - 6; const mh = Math.max(0, Math.floor(room)) + 'px'; if (c.style.maxHeight !== mh) c.style.maxHeight = mh; const n = clamp(Math.floor(room / 62), 0, 3); if (n !== this.commMax) { this.commMax = n; this.commDirty = true; } }
    const now = performance.now(), n = this.comms.length; this.comms = this.comms.filter(c => now < c.until);
    if (n !== this.comms.length || this.commDirty) { this.commDirty = false; this.show('comms', this.comms.length > 0 && !this.titleOn); $('comms').innerHTML = (this.small ? this.comms.slice(-1) : this.commMax === 0 ? [] : this.comms.slice(-(this.commMax || 3))).map(c => { let t = gram(c.text); if (t.startsWith(c.who + ': ')) t = t.slice(c.who.length + 2); return `<div>${c.face || ''}<b style="color:${c.col}">${esc(c.who)}</b>${c.ship ? `<small class="cship">${esc(c.ship)}</small>` : ''} ${esc(t)}</div>`; }).join(''); }
  }
  // A line alone on the screen: the crossing, and what the captain writes on the far side.
  // A line alone on the screen. `page` gives it the whole screen and a dark ground (the captain's
  // log after a crossing): nothing shows through, and the HUD stays away until it is read.
  // `hold` (the arrival card) makes later banners wait for it in the same way.
  quiet(text, kick, ms, clickable, page, hold) {
    const el = $('quiet');
    // a banner never covers the page (the captain's log after a crossing) or a held card: it waits until that is read
    const busy = (this.quietPage && el.classList.contains('show')) || this.quietHold;
    if (text && !page && busy && !(hold && !this.quietPage)) { (this.quietQ || (this.quietQ = [])).push([text, kick, ms, clickable, false, hold]); return; }
    clearTimeout(this.quietT);
    const off = () => { el.classList.remove('show'); if (this.quietPage || this.quietHold) { if (this.quietPage) document.body.classList.remove('crossing'); this.quietPage = false;
        const q = this.quietQ || []; this.quietQ = []; this.quietHold = !!(q[0] && q[0][5]);   // a held card next keeps the rest waiting through the fade
        q.forEach((a, i) => setTimeout(() => this.quiet(...a), 500 + i * 7000)); } };
    if (!text) { off(); return; }
    el.innerHTML = `<div>${kick ? `<small>${esc(gram(kick))}</small>` : ''}<p>${esc(gram(text))}</p>${clickable ? `<span class="faint">${this.touch ? 'tap' : 'click, or Enter,'} to go on</span>` : ''}</div>`;
    el.classList.toggle('click', !!clickable); el.classList.toggle('page', !!page); el.classList.add('show'); this.quietPage = !!page; this.quietHold = !!hold;
    this.quietT = setTimeout(off, ms || 6000);
  }
  epilogueText(n) { const S = this.S; if (S.epilogue && (S.epilogue.n == null ? n === S.stats.galaxies : S.epilogue.n === n)) return typeof S.epilogue === 'string' ? S.epilogue : S.epilogue.text || ''; try { return LORE.epilogue(n) || ''; } catch (e) { return ''; } }
  // The insurer's letter, once the death scene has played.
  letter(S, cost) {
    const pl = S.dockedAt || this.dockPl, last = (S.deathLog || [])[((S.deathLog || []).length - 1)] || {};
    const text = (S.letter && S.letter.text) || this.lore('letter.insurance', { ship: SHIPS[last.ship] ? SHIPS[last.ship].name : undefined, hull: SHIPS[S.ship.type].name, planet: pl ? pl.name : undefined, amount: cost > 0 ? Math.round(cost) : undefined });
    if (!text) return;
    $('letter').innerHTML = `<div class="hailtop">${this.face({ role: 'official', gov: 'none', id: 'underwriter', color: '#ffd98a' }, 'md')}<div><small>From the underwriters</small><p>${esc(text)}</p></div></div><div class="row"><span class="faint">${cost > 0 ? `Premium paid: ${fmt(cost)}` : ''}</span><button class="sm" data-act="letterOk">File it</button></div>`;
    this.show('letter', true); clearTimeout(this.letterT); this.letterT = setTimeout(() => this.show('letter', false), 16000);
  }
  // ---- talking heads. art/portraits/manifest.json names a painting for each character and gives
  // pools by government and role; everything here works without it (a silhouette in the speaker's colour).
  // The paintings in art/portraits. manifest.json says whose face is which (cast, castIds, rival,
  // strings, clients, bosses, pools); the list bundled here stands in until it loads, or if it never does.
  loadFaces() {
    const pools = {}; for (const k of FACE_POOL) { const [g, role] = k.split('_'); ((pools[g] = pools[g] || {})[role === 'merc' ? 'mercenary' : role] = pools[g][role === 'merc' ? 'mercenary' : role] || []).push(k); }
    this.faces = { named: { ...FACE0 }, pools, have: new Set(FACE_CAST) }; this.faceMemo = {};
    fetch('art/portraits/manifest.json').then(r => (r.ok ? r.json() : null)).then(m => { if (!m) return;
      const N = this.faces.named;
      for (const part of [m.cast, m.clients, m.bosses, m.castIds]) for (const k of Object.keys(part || {})) N[this.normName(k)] = part[k];
      for (const k of Object.keys(m.rival || {})) N['rival.' + k] = m.rival[k];
      for (const k of Object.keys(m.strings || {})) N['string.' + k] = m.strings[k];
      if (m.people) this.faces.people = m.people; if (m.species) this.faces.species = m.species;
      try { if (LORE.useManifest) LORE.useManifest(m); } catch (e) { /* older lore */ }
      if (m.pools) this.faces.pools = m.pools; this.faces.have = null; this.faceMemo = {}; this.cache = {};
    }).catch(() => { /* the bundled list stands */ });
  }
  normName(n) { return String(n || '').toLowerCase().replace(/[^a-z0-9. ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  // who: { name, gov, role, id, cast }. The same speaker always gets the same face.
  faceKey(who) {
    const F = this.faces; if (!F || !who) return null;
    const memoK = [who.cast, who.name, who.gov, who.role, who.id].join('|'), memo = this.faceMemo || (this.faceMemo = {});
    if (memoK in memo) return memo[memoK];
    let key = who.key || null; const n = this.normName(who.name);
    if (!key) for (const c of [who.cast, n, n.replace(/^(the|captain|commander|inspector|admiral|warlord|envoy|archon|regent|mother|toll king|dr|mr|ma|steward|sub registrar|major|chief) /, '')]) if (c && F.named[this.normName(c)]) { key = F.named[this.normName(c)]; break; }
    if (!key && n && F.have) { const w = n.replace(/\./g, '').split(' '), last = w[w.length - 1], two = w.slice(-2).join('_'); key = F.have.has(two) ? 'cast_' + two : F.have.has(last) ? 'cast_' + last : null; }
    if (!key && n) for (const k of Object.keys(F.named)) if (k.length > 4 && (n.includes(k) || (n.length > 4 && k.includes(n)))) { key = F.named[k]; break; }
    if (!key) {
      const P = F.pools || {}, g = P[who.gov] || {}, want = String(who.role || '').toLowerCase();
      let list = g[want] || (P.any || {})[want] || (want ? Object.keys(g).filter(r => r.includes(want) || want.includes(r)).map(r => g[r])[0] : null);
      if (!list || !list.length) list = [].concat(...Object.values(g)); if (!list.length) list = (P.any || {}).official || [].concat(...Object.values(P.any || {}));
      if (list.length) key = list[G.hashStr(String(who.id != null ? who.id : who.name || 'x')) % list.length];
    }
    return (memo[memoK] = key || null);
  }
  face(who, size = 'md', comm = false) {
    who = who || {}; const g = GOVS[who.gov], col = who.color || (g ? g.color : '#b9c2d6'), key = this.faceKey(who);
    return `<span class="face ${size} ${comm ? 'comm' : ''}" style="--fc:${col}" ${who.name && !who.anon ? `data-tip="${esc(who.name)}${g ? ' · ' + g.name : ''}"` : ''}><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="24" r="11" fill="currentColor"/><path d="M10 64c2-17 11-24 22-24s20 7 22 24z" fill="currentColor"/></svg>${key ? `<img src="art/portraits/${esc(key)}.webp" alt="" loading="lazy" onerror="if(this.dataset.png)this.remove();else{this.dataset.png=1;this.src=this.src.replace(/\\.webp$/,'.png')}">` : ''}</span>`;
  }
  // Who is on the other end of a ship-to-ship channel.
  // A speaker the sim or the library names outright ({ id, name, gov, role, portrait }) wins over our own casting.
  fromSpeaker(sp) { let k = (this.faces && this.faces.people && this.faces.people[sp.id]) || sp.portrait || null; if (!k) try { k = LORE.portraitFor ? LORE.portraitFor(sp.id) : null; } catch (e) { k = null; } return { name: sp.name, key: k, gov: GOVS[sp.gov] ? sp.gov : undefined, color: sp.gov === 'crew' ? '#9ff0b8' : undefined, role: sp.role, id: sp.id || sp.name }; }
  // What kind of being a face is, where the art manifest says (species: portrait key -> kind). Names until a writer has better ones.
  speciesOf(who) { const F = this.faces, k = who && F && F.species ? F.species[this.faceKey(who)] : null; return k && k !== 'human' ? (SPECIES_NAME[k] || k.charAt(0).toUpperCase() + k.slice(1)) : ''; }
  // People met, for Record: kept for this captain in this galaxy.
  meet(S, sp, how) {
    if (!sp || !sp.name) return; const k = `${S.seed}:${S.galIndex}`; if (!this.metAll) { try { this.metAll = JSON.parse(localStorage.getItem('ev-idle-met-1')) || {}; } catch (e) { this.metAll = {}; } }
    if (this.metAll.k !== k) this.metAll = { k, list: [] };
    const L = this.metAll.list, id = sp.id || sp.name; let m = L.find(x => x.id === id); if (!m) { m = { id, n: 0 }; L.push(m); if (L.length > 40) L.shift(); }
    const day = Math.floor(S.day); if (m.day === day && m.how === how) return;
    Object.assign(m, { name: sp.name, key: sp.portrait || sp.key || null, gov: sp.gov || null, role: sp.role || '', day, how, n: m.n + 1 });
    try { localStorage.setItem('ev-idle-met-1', JSON.stringify(this.metAll)); } catch (e) { /* private mode */ }
  }
  metList(S) {
    const sm = S.met && typeof S.met === 'object' ? Object.entries(S.met).filter(([, r]) => r && r.name) : [];
    if (sm.length) { const gone = S.gone || {};
      return `<h3 style="margin-top:16px">People you have met</h3><div class="castl">${sm.sort((a, b) => (b[1].last || 0) - (a[1].last || 0)).slice(0, 30).map(([id, r]) => { const who = this.fromSpeaker({ id, name: r.name, gov: r.gov, role: r.role, portrait: r.portrait }), sp = this.speciesOf(who), sys = r.sys != null && S.gal.systems[r.sys] ? S.gal.systems[r.sys].name : '';
        return `<div class="castrow">${this.face(who, 'md')}<div><b>${esc(r.name)}</b>${r.role ? ` <span class="faint" style="font-size:12px">${esc(r.role)}${sp ? ' · ' + esc(sp) : ''}</span>` : ''}${gone[id] ? ' <span class="tag warn">gone</span>' : ''}<div class="sub">${r.n > 1 ? `Met ${r.n} times · ` : ''}${r.last ? `last ${this.mmss(Math.max(0, S.t - r.last))} ago` : ''}${sys ? ` in ${esc(sys)}` : ''}${r.how ? ` · ${esc(String(r.how))}` : ''}</div></div></div>`; }).join('')}</div>`; }
    const k = `${S.seed}:${S.galIndex}`; if (!this.metAll) { try { this.metAll = JSON.parse(localStorage.getItem('ev-idle-met-1')) || {}; } catch (e) { this.metAll = {}; } }
    const L = this.metAll.k === k ? (this.metAll.list || []).slice().sort((a, b) => b.day - a.day) : []; if (!L.length) return '';
    return `<h3 style="margin-top:16px">People you have met</h3><div class="castl">${L.map(m => `<div class="castrow">${this.face({ name: m.name, key: m.key, gov: GOVS[m.gov] ? m.gov : undefined, role: m.role, id: m.id }, 'md')}<div><b>${esc(m.name)}</b>${m.role ? ` <span class="faint" style="font-size:12px">${esc(m.role)}</span>` : ''}<div class="sub">Day ${m.day}${m.n > 1 ? ` · met ${m.n} times` : ''} · ${esc(m.how || '')}</div></div></div>`).join('')}</div>`;
  }
  speaker(S, e, kind) {
    const given = (kind && S.hail && S.hail.kind === kind && S.hail.ent === e && S.hail.speaker) || (e && e.speaker); if (given && given.name) return this.fromSpeaker(given);
    e = e || {}; const rv = S.rival;
    if (kind === 'duel' && rv) return { cast: this.rivalCast(S), anon: true, gov: 'none', role: 'mercenary', id: 'rival:' + rv.name };   // the face goes with the persona; no name beside it
    const gov = e.team === 'pirate' || e.gov === 'pir' ? 'pir' : GOVS[e.gov] ? e.gov : 'none', tier = e.tier || (SHIPS[e.type] && SHIPS[e.type].tier) || 1;
    const id = e.nem ? 'nem:' + e.nem.name : e.escort ? 'esc:' + (e.escort.id != null ? e.escort.id : e.escort.name) : e.name ? 'n:' + e.name : 'e:' + (e.id != null ? e.id : e.type);
    const name = e.name || (e.nem && e.nem.name) || null;
    if (kind === 'fuel' || kind === 'rumour' || kind === 'distress') return { name, gov: 'any', color: (GOVS[gov] || GOVS.none).color, role: 'merchant', id };
    if (kind === 'planet') return { name, gov: 'any', color: (GOVS[gov] || GOVS.none).color, role: 'official', id };
    if ((kind === 'inspect' || kind === 'fine') && gov === 'fed') return { name, cast: /Prynne/.test((S.hail && S.hail.text) || '') ? 'inspector' : undefined, gov: 'fed', role: 'customs', id };
    const role = gov === 'pir' ? (tier >= 5 ? 'warlord' : tier >= 3 ? 'captain' : 'low') : e.escort ? 'mercenary' : e.role === 'trader' || e.team === 'trader' ? (gov === 'reb' || gov === 'none' ? 'trader' : 'merchant') : gov === 'fed' ? 'patrol' : gov === 'reb' ? 'militia' : gov === 'aur' ? 'officer' : 'mercenary';
    return { name, gov: role === 'merchant' ? 'any' : gov, color: (GOVS[gov] || GOVS.none).color, role, id };
  }
  rivalCast(S) { let p = S.rival && S.rival.persona; if (!p) try { p = LORE.rival(S.seed).persona; } catch (e) { p = ''; } return p ? 'rival.' + p : undefined; }
  clientFace(S, t, size) {
    const gov = t.kind === 'string' ? t.gov : 'fed', name = String(t.client || '').split(',')[0];
    return this.face({ name, cast: t.kind === 'string' ? 'string.' + gov : undefined, gov: t.kind === 'string' ? gov : undefined, role: gov === 'pir' ? 'captain' : gov === 'aur' ? 'courtier' : gov === 'none' ? 'trader' : 'official', id: 'client:' + (name || t.arc), color: t.kind === 'string' ? (GOVS[gov] || GOVS.none).color : '#e0b4ff' }, size);
  }
  tenderFace(pl, size, nm) { const gov = pl.gov || 'none'; nm = nm || ''; return { html: this.face({ name: nm, cast: nm ? 'bartender.' + gov : undefined, gov, role: 'trader', id: 'tender:' + gov + (nm ? '' : ':' + pl.id) }, size), name: nm }; }
  // Everyone the story has put a name to so far, for the Story page.
  castList(S) {
    const out = [], seen = {}, add = (who, note) => { const k = who.name || who.cast; if (!k || seen[k]) return; seen[k] = 1; out.push(`<div class="castrow">${this.face(who, 'md')}<div><b>${esc(who.name)}</b><div class="sub">${esc(note || '')}</div></div></div>`); };
    const a = this.storyInfo(S) || { acts: STORY, name: '' };
    a.acts.forEach((x, i) => { if (i > S.story.act) return; const t = this.storyScene(S, i); if (t.client) add({ name: t.client.split(',')[0], role: 'official', id: 'client:' + t.client.split(',')[0], color: '#e0b4ff' }, t.client.split(',').slice(1).join(',').trim() || t.arc);
      let boss = null; try { boss = (LORE.storyText(a.name, i) || {}).boss; } catch (e) { boss = null; } if (boss && i < S.story.act + (S.missions.some(m => m.story === i + 1) ? 1 : 0)) add({ name: boss, gov: 'pir', role: 'warlord', id: 'boss:' + boss }, i < S.story.act ? 'Dealt with.' : 'Still out there.'); });
    for (const g of Object.keys(S.strings || {})) if ((S.strings[g].step || 0) > 0 || S.strings[g].done) { let m = null; try { m = LORE.stringMeta(g); } catch (e) { m = null; } if (m && m.contact) add({ name: m.contact.split(',')[0], gov: g, role: 'official', id: 'client:' + m.contact.split(',')[0] }, m.contact.split(',').slice(1).join(',').trim() || (GOVS[g] || {}).name); }
    if (S.rival && S.rival.meets) { let r = S.rival.label ? S.rival : null; try { r = r || LORE.rival(S.seed, S.rival.name); } catch (e) { r = null; } add({ name: 'Your rival', cast: this.rivalCast(S), anon: true, gov: 'none', role: 'mercenary', id: 'rival:' + S.rival.name }, r && r.label ? `Your rival, ${r.label}.` : 'Your rival.'); }
    for (const n of S.nemeses || []) if (n && n.name) add({ name: n.name, gov: 'pir', role: 'captain', id: 'nem:' + n.name }, 'Holds a grudge.');
    try { for (const k of ['mate', 'engineer']) { const c = LORE.CAST[k]; if (c) add({ name: c.name, cast: k, role: 'merchant', id: 'crew:' + k, color: '#9ff0b8' }, this.firstSentence(c.note)); } } catch (e) { /* no cast */ }
    return out.length ? `<h3 style="margin-top:16px">Cast</h3><div class="castl">${out.join('')}</div>` : '';
  }
  // The one place at the bottom of the view. Whatever matters most has it; the rest wait. The
  // status line stays under it, and the renderer keeps the ship above the lot (R.safe).
  slot(S, dying) {
    const want = (id) => { const el = $(id); return !!el && !el.hidden && el.innerHTML !== ''; };
    const storyToast = this.toasts[0] && /^scene/.test(this.toasts[0].act || '');
    const helmFight = S.manual && S.fight && !storyToast;   // (R5-11) at the helm in a fight the bottom of the view is the fight's: milestone toasts wait (their timers held) until it ends
    const phoneHelm = this.small && this.touch && S.manual && S.mode === 'space';   // (ISS-13) the middle of a phone's view is the ship's while she is flown
    const order = ['hail', 'decision', 'distress', 'letter', phoneHelm ? null : 'offer', storyToast ? 'toasts' : null, 'strip', phoneHelm ? null : 'goalask', helmFight ? null : 'toasts', phoneHelm ? null : 'coach'].filter(Boolean);
    let win = null;
    if (!dying) for (const id of order) if (id === 'toasts' ? this.toasts.length > 0 : want(id)) { win = id; break; }
    for (const id of ['hail', 'decision', 'distress', 'goalask', 'haggle', 'letter', 'offer', 'strip', 'toasts', 'coach']) { const el = $(id); if (el) el.classList.toggle('wait', id !== win); }
    if (this.slotNow !== win) { this.slotNow = win; }
    document.body.classList.toggle('prompting', win === 'hail' || win === 'decision');
    document.body.classList.toggle('talefront', !dying && (win === 'hail' || win === 'decision') && this.taleCardUp(S) && this.modalOpen());
  }
  // A choice that waits for the player. The shape is the hail's ({ id, title, from, gov, text,
  // options: [{ id, label, hint, cost, disabled }], auto, left, total }); read from wherever the sim puts it.
  decisionOf(S) { const d = S.decision || S.choice || null; return d && Array.isArray(d.options) && d.options.length ? d : null; }
  answerDecision(optId) {
    const S = this.S, d = this.decisionOf(S); if (!d) return;
    const fn = act.answerDecision || act.decide || act.answerChoice; try { if (fn) fn(S, optId == null ? d.auto : optId); } catch (e) { /* not landed yet */ }
  }
  promptHTML(S, h, kind) {
    if (h.tale) return this.taleHTML(S, h, kind);
    const g = GOVS[h.gov], dec = kind === 'decision', sp = !dec && h.speaker && h.speaker.name ? (() => { try { return { ...this.fromSpeaker(h.speaker), species: h.speaker.species }; } catch (e) { return this.speaker(S, h.ent, h.kind); } })() : this.speaker(S, h.ent, h.kind), facts = dec ? '' : this.hailFacts(S, h);
    const who = dec && h.string ? { cast: 'string.' + h.string, gov: h.string, role: 'official', id: 'client:' + h.string } : dec ? { ...sp, name: (h.ent && h.ent.name) || h.from, cast: /lowry/i.test(h.from || '') ? 'mate' : /imber/i.test(h.from || '') ? 'engineer' : sp.cast } : sp;
    return `<div class="hailtop">${this.face(who, 'hl', !dec)}<div style="flex:1;min-width:0"><div class="row"><small>${dec ? esc(h.title || 'A decision') : 'Hail'}${h.from ? ' · ' + esc(h.from) : ''}</small>${g ? `<span class="tag" style="color:${g.color};border-color:${g.color}88">${g.short}</span>` : ''}</div>${!dec && h.odds != null && (h.kind === 'duel' || h.kind === 'contest') ? `<div class="sub" style="margin-top:2px">Teller reckons it ${h.odds > 0.58 ? 'in our favour' : h.odds >= 0.45 ? 'about even' : h.odds >= 0.3 ? 'against us' : 'a poor bet'}${h.kind === 'contest' && h.destName ? ` · ${plural(h.jumps || 0, 'jump')} to ${esc(h.destName)}` : ''}.</div>` : ''}${this.speciesFor(who, h) ? `<div class="sub">${esc(this.speciesFor(who, h))}</div>` : ''}<p>${esc(h.text || (dec && h.kind === 'fork' ? 'Choose one of these two jobs; the other is withdrawn. The ship waits in port for your answer.' : ''))}</p></div></div>
      ${facts ? `<div class="gift">${esc(facts)}</div>` : ''}${h.gift && h.gift.kind !== 'job' ? `<div class="gift">${esc(typeof h.gift === 'string' ? h.gift : h.gift.text || [h.gift.credits ? `+${fmt(h.gift.credits)} credits` : '', h.gift.fuel ? 'fuel for a jump' : '', h.gift.tip || '', h.gift.job ? 'a job offer' : ''].filter(Boolean).join(' · '))}</div>` : ''}
      <div class="opts ${(h.options || []).length === 1 ? 'one' : ''}">${(h.options || []).map((o, i) => `<button data-act="${dec ? 'decide' : 'hail'}" data-v="${esc(o.id)}" class="${o.id === h.auto ? 'auto' : ''}" ${o.disabled ? 'disabled' : ''}><span>${this.touch ? '' : `<kbd>${i + 1}</kbd> `}<b>${esc(o.label)}</b>${o.cost && !/\d/.test(o.label) ? ` <span class="gold">${fmt(o.cost)}</span>` : ''}</span><small>${[o.hint || o.consequence || o.blurb ? esc(o.hint || o.consequence || o.blurb) : '', o.id === h.auto ? (dec ? 'if you do not answer' : 'Teller\'s answer if you do not') : ''].filter(Boolean).join(' · ')}</small></button>`).join('')}</div>
      <div class="bar thin"><i id="${dec ? 'decbar' : 'hailbar'}"></i></div>
      ${dec ? `<div class="sub" style="margin-top:6px">If you do not answer: ${S.auto && S.auto.decide ? `${AI} chooses` : 'the ship waits in port until the timer ends, then'} “${esc(((h.options || []).find(o => o.id === h.auto) || {}).label || 'the marked option')}”.</div>` : ''}
      ${dec ? `<div class="row" style="margin-top:6px;font-size:12px"><button class="link" data-act="decide" data-v="">Let the ship decide</button>${S.auto && 'decide' in S.auto ? `<button class="chk ${S.auto.decide ? 'on' : ''}" data-act="auto" data-v="decide" data-tip="Teller answers these without waiting for you"><i></i>Always let the ship decide</button>` : ''}</div>` : ''}`;
  }
  // ---- Upgrades: what the player can spend on, from anywhere. The sim's own list when it has one
  // (act.upgrades / act.order); until then, built here from what the ports stock and bought through
  // the existing calls when the ship is docked where the thing is sold.
  // ---- Upgrades: the sim's own list (act.upgrades), bought with act.order. An order placed away from
  // a port that sells the thing sets the money aside (S.reserved) and the ship flies there to have it fitted.
  upgradeList(S) {
    const sig = [Math.floor(performance.now() / 700), Math.round(S.credits), S.ship.type, S.ship.outfits.length, S.mode, S.dockedAt ? S.dockedAt.id : -1, (S.orders || []).length, (S.hangar || []).length].join('|');
    if (this.upMemo && this.upMemo.sig === sig) return this.upMemo.list;
    let list = []; try { list = (act.upgrades(S) || []).map(u => ({ ...u, what: u.desc || this.upWhat(S, u) })); } catch (e) { list = []; }
    this.upMemo = { sig, list }; return list;
  }
  upWhat(S, u) {
    const o = OUTFITS[u.id], up = (t) => t.replace(/^./, c => c.toUpperCase());
    switch (u.kind) {
      case 'hull': { const b = SHIPS[u.id]; return b ? `A bigger ship: ${b.cargo} t hold, ${b.guns} gun mounts, ${plural(b.turrets || 0, 'bay')}.` : ''; }
      case 'bay': return `${u.replaces ? `Replaces the ${u.replaces} in bay ${(u.slot || 0) + 1}` : `Goes in empty bay ${(u.slot || 0) + 1}`}. ${o && o.bay === 'turret' ? 'A gun that aims itself.' : o ? up(this.outfitText(o)) + '.' : ''}`;
            case 'outfit': return o ? up(this.outfitText(o)) + '. Fitted inside the hull.' : '';
      case 'escort': return `An escort ship that flies and fights beside you. Costs ${fmt(u.fee || 0)} a day after that.`;
      case 'escortRefit': return 'Better guns and armour for one of your escorts.';
      default: return '';
    }
  }
  gainHTML(g, max = 4) {
    if (!g || typeof g !== 'object') return '';
    const N = { dps: ['', 'damage per second'], hp: ['', 'hull'], shield: ['', 'shield'], cargo: [' t', 'cargo'], bays: ['', 'bays'], speed: ['', 'speed'], range: ['', 'jumps of fuel'] };
    return Object.keys(N).filter(k => Math.round(g[k] || 0)).slice(0, max).map(k => { const d = Math.round(g[k]), nm = Math.abs(d) === 1 ? N[k][1].replace(/^bays$/, 'bay').replace(/^jumps /, 'jump ') : N[k][1]; return `<span class="${d > 0 ? 'good' : 'bad'}">${d > 0 ? '+' : '−'}${fmt(Math.abs(d))}${N[k][0]} ${nm}</span>`; }).join(' · ');
  }
  whereWords(u) {
    if (u.lock) return `<span class="bad">${esc(u.lock)}</span>`;
    if (u.where === 'here') return '<span class="good">Fitted here, now</span>';
    if (!u.where) return 'No charted port sells this yet';
    return `The ship will fly to ${esc(u.where.name)}${u.where.home ? ' (your home port)' : ''}, ${u.where.jumps ? plural(u.where.jumps, 'jump') + ' away' : 'in this system'}, to have it fitted`;
  }
  refusal(what) { const f = (this.S.fx || []).slice().reverse().find(f => f.type === 'refused' && (!what || f.what === what)); return f && f.why ? String(f.why) : ''; }
  upgradeBuy(key, opt) {
    const S = this.S, u = this.upgradeList(S).find(x => x.key === key); if (!u) return false;
    let o = false; try { o = act.order(S, key, opt || {}); } catch (e) { o = false; }
    this.upMemo = null; this.cache.dockbody = null;
    if (!o) { const why = this.refusal('order'); this.helmMsg(esc(why ? `Not ordered: ${why}.` : 'That cannot be ordered just now.')); return false; }
    this.upFlash = { key, t: performance.now() };
    if (u.where !== 'here' && u.where) this.helmMsg(`Ordered: ${esc(u.name)}. ${fmt(o.cost)} credits are set aside; the ship will fly to ${esc(u.where.name)} to have it fitted.`, 'info');
    return true;
  }
  openUpgrades() { this.closeModals(); this.closeDrawer(); $('upm').classList.add('show'); this.upOpen = true; this.renderUpgrades(); }
  upPic(u) { if (u.kind === 'master') { const b = (this.S.ship.bays || [])[+String(u.key || '').split(':')[1]], o = b && b.id && OUTFITS[b.id]; if (o) return `<img src="${bayThumb(o.spriteKey || b.id)}" alt="" onerror="this.onerror=null;this.src='${bayThumb(o.sprite || b.id)}'">`; }
    return u.kind === 'hull' || u.kind === 'escort' ? `<img src="${sprite(u.id)}" alt="">` : (u.kind === 'bay' || u.kind === 'baylevel') && OUTFITS[u.id] ? `<img src="${bayThumb(OUTFITS[u.id].spriteKey || u.id)}" alt="" onerror="this.onerror=null;this.src='${bayThumb(OUTFITS[u.id].sprite || u.id)}'">` : `<span>${{ refit: '⚙', outfit: '◈', escortRefit: '⚙' }[u.kind] || '◆'}</span>`; }
  hullBtns(S, u) {
    const old = SHIPS[S.ship.type].name, hm = this.homeOf(S), keepOk = u.canKeep && S.credits >= u.costKeep, tradeOk = S.credits >= u.cost;
    if (u.keepChoice === false) return `<button class="gold upbuy" data-act="upBuyTrade" data-v="${esc(u.key)}" ${tradeOk ? '' : 'disabled'}>Buy: ${fmt(u.cost)}${u.tradeInValue ? ` (the ${esc(old)} is traded in for ${fmt(u.tradeInValue)})` : ''}</button>`;
    return `<span class="two"><button class="gold upbuy" data-act="upBuyKeep" data-v="${esc(u.key)}" ${keepOk ? '' : 'disabled'}>${u.canKeep ? `Keep the ${esc(old)} in your hangar${hm ? ` at ${esc(hm.name)}` : ''}: ${fmt(u.costKeep)}` : 'Your hangar is full: the old ship cannot be kept'}</button><button class="upbuy" data-act="upBuyTrade" data-v="${esc(u.key)}" ${tradeOk ? '' : 'disabled'}>Trade in the ${esc(old)}${u.tradeInValue ? ` for ${fmt(u.tradeInValue)}` : ''}: ${fmt(u.cost)}</button></span>`;
  }
  upCard(S, u) {
    const flash = this.upFlash && this.upFlash.key === u.key && performance.now() - this.upFlash.t < 1200, can = u.affordable && !u.lock;
    const ord = u.ordered ? this.ordersNow(S).find(o => o.key === u.key) : null;
    const btn = u.ordered ? `<span class="onorder">On order${ord ? ': ' + esc(ord.status) : ''}</span><button class="sm" data-act="upCancel" data-v="${esc(u.key)}">Cancel${ord ? `, ${fmt(ord.cost)} back` : ''}</button>`
      : u.lock ? '' : !can ? `<span class="need">${fmt(Math.max(0, u.cost - S.credits))} more needed</span>`
        : u.kind === 'hull' ? this.hullBtns(S, u) : `<button class="gold upbuy" data-act="upBuy" data-v="${esc(u.key)}">${u.kind === 'escort' ? 'Hire' : 'Buy'} · ${fmt(u.cost)}</button>`;
    const gain = this.gainHTML(u.gain);
    return `<div class="upc ${can ? 'can' : ''} ${flash ? 'flash' : ''}"><div class="pic">${this.upPic(u)}</div><div class="bd"><div class="row"><b>${esc(u.name)}</b><span class="tg">${u.fresh ? '<span class="tag goldt">new</span>' : ''}${u.ordered ? '' : this.goalBtn(S, this.goalKeyOf(u))}${u.allowance ? `<span class="tag allow" data-tip="The Allowance skill will buy this from its share of what comes in">Allowance</span>` : ''}${u.starred ? '<span class="tag goldt">★ buying next</span>' : u.recommended ? `<span class="tag goldt">${u.kind === 'hull' ? 'next ship' : 'good value'}</span>` : ''}</span></div>
      <div class="what">${esc(u.what || '')}</div>${gain ? `<div class="gain">${gain}</div>` : ''}${u.kind === 'hull' && (u.opens || []).length ? `<div class="sub opens">Unlocks: ${u.opens.map(o => esc(o.name)).join(' · ')}${u.mount ? ` (${P_MOUNT[u.mount] || u.mount} mounts)` : ''}</div>` : ''}${(u.worse || []).length ? `<div class="worse">${u.worse.map(w => `<span class="chip bad">${esc(w.axis || '')} ${fmt(w.from || 0)} → ${fmt(w.to || 0)}</span>`).join('')}</div>` : ''}${u.why || u.eta ? `<div class="sub why">${[u.why ? esc(u.why) : '', u.eta ? `${u.eta > 0 ? 'delays' : 'brings'} ${esc((() => { const g0 = this.goalsNow(S)[0]; return g0 && g0.ladder ? (g0.ladder.nextName ? 'the ' + g0.ladder.nextName : 'the next ship') : ((g0 || (act.saving ? this.pcall('saving') : null) || {}).name) || 'the goal'; })())} ${Math.abs(Math.round(u.eta))} min${u.eta > 0 ? '' : ' sooner'}` : ''].filter(Boolean).join(' · ')}</div>` : ''}${u.kind === 'hull' && (u.yardFit || []).length ? `<div class="sub">Comes with: ${esc(u.yardFit.map(id => (OUTFITS[id] || {}).name || id).join(', '))}</div>` : ''}
      ${can || u.lock || u.ordered ? '' : `<div class="bar thin"><i style="width:${clamp(u.pct || 0, 0, 1) * 100}%;background:linear-gradient(90deg,#c08a2a,#ffd98a)"></i></div>`}
      <div class="row ft"><span class="sub">${this.whereWords(u)}${can || u.lock || u.ordered ? '' : ` · price ${fmt(u.cost)}`}</span><span class="act">${btn}</span></div></div></div>`;
  }
  ordersNow(S) { try { return act.orders(S) || []; } catch (e) { return []; } }
  aiBuys(S) { const sp = (S.standing || {}).spend; return sp === 'upgrades' || sp === 'anything'; }
  renderUpgrades() {
    const S = this.S, L = this.upgradeList(S), G2 = [[['hull'], 'A bigger ship'], [['bay'], 'Bays: turrets and modules on the hull'], [['yard'], 'Shipyard upgrades to this ship'], [['master'], 'Masterwork on Mk III fittings'], [['outfit'], 'Outfits inside the hull'], [['escort', 'escortRefit'], 'Escort ships']];
    const ords = this.ordersNow(S), auto = this.aiBuys(S);
    const html = `<button class="x sm" data-act="close" aria-label="Close">✕</button><h2>Upgrades</h2>
      <p class="dim" style="margin:4px 0 10px">The ship earns credits by itself. Spend them here. Buy from anywhere: the price is set aside and the ship flies to a port that sells the thing and has it fitted. You have <b class="gold">${fmt(S.credits)}</b> credits${S.reserved > 0 ? `, and <b>${fmt(S.reserved)}</b> reserved for orders` : ''}.</p>${(() => { if (!this.progOn()) return ''; const g = this.goalsNow(S)[0]; const sv = !g && act.saving ? this.pcall('saving') : null; return `<button class="savehead" data-act="prog" data-v="goals">${!g && sv && sv.name ? `<span>Saving for: <b>${esc(sv.name)}</b> · ${Math.floor(clamp(+sv.p || 0, 0, 1) * 100)}%${sv.eta && (sv.p || 0) < 1 ? ` · ${this.etaText(sv.eta)}` : ''} · <span class="gold">set a goal</span></span><div class="bar thin"><i style="width:${clamp(+sv.p || 0, 0, 1) * 100}%"></i></div>` : g ? (() => { const G = this.goalGates(S, g); return G ? `<span>Working toward: <b>${esc(g.name)}</b>${g.ladder ? ` · ${esc(this.ladderLine(S, g))}` : ''}</span>${this.gatesHTML(S, G)}` : `<span>Working toward: <b>${esc(g.name)}</b>${g.ladder ? ` · ${esc(this.ladderLine(S, g))}` : ''} · ${Math.floor(clamp(+g.p || 0, 0, 1) * 100)}%${g.eta && (g.p || 0) < 1 ? ` · ${g.step && g.step.kind === 'earn' ? 'rank' : 'credits'}: ${this.etaText(g.eta)}` : ''}</span><div class="bar thin"><i style="width:${clamp(+g.p || 0, 0, 1) * 100}%"></i></div>`; })() : `<span>No goal set. ${AI_CAP} buys toward the goals you choose: <b class="gold">pick one</b></span>`}</button>`; })()}
      ${ords.length ? `<h3 style="margin:14px 0 8px">On order</h3><div class="upl">${ords.map(o => `<div class="upc can"><div class="pic">${this.upPic(o.kind === 'escort' ? { kind: 'x' } : o)}</div><div class="bd"><div class="row"><b>${esc(o.name)}</b><span class="tag">${fmt(o.cost)} reserved</span></div><div class="what">${esc(o.status || '')}.</div><div class="row ft"><span class="sub">Cancelling returns the money.</span><span class="act"><button class="sm" data-act="upCancel" data-v="${esc(o.key)}">Cancel order</button></span></div></div></div>`).join('')}</div>` : ''}
      ${G2.map(([ks, title]) => { const it = L.filter(u => ks.includes(u.kind) && !u.ordered), mk = ks[0] === 'yard' ? this.yardMarksHTML(S) : ''; return it.length || mk ? `<h3 style="margin:14px 0 8px">${title}</h3><div class="upl">${it.map(u => this.upCard(S, u)).join('')}${mk}</div>` : ''; }).join('') || '<p class="dim">Nothing to buy just now.</p>'}
      <div class="tele" style="margin-top:16px"><button class="chk ${auto ? 'on' : ''}" data-act="upAuto" role="checkbox" aria-checked="${!!auto}"><i></i>Let Teller buy upgrades for me</button><span class="sub">When this is on, Teller spends the credits on ships and equipment without asking. When it is off, nothing is bought until you buy it here. The same switch is in Standing Orders.</span></div>`;
    if (this.cache.upbox !== html && !(this.press && $('upbox').contains(this.press))) { this.cache.upbox = html; const top = $('upbox').scrollTop; $('upbox').innerHTML = html; $('upbox').scrollTop = top; }
  }
  // The sim offers one thing at a time (S.offer), for 30 s. Nothing is lost by letting it pass.
  offerTick(S) {
    const L = this.upgradeList(S), can = L.filter(u => u.affordable && !u.lock && !u.ordered);
    const n = can.length; if (this.upCount !== n) { this.upCount = n; this.cache.menubtns = null; }
    if (this.upOpen) this.renderUpgrades(); if (this.homeOpen) this.renderHome();
    const o = S.offer, shown = this.offShown || (this.offShown = {});
    if (o && this.offT0 !== o.t0 && !this.titleOn) { this.offT0 = o.t0; shown[o.key] = (shown[o.key] || 0) + 1; this.offQuiet = this.cardGate(S, 'offer', o.key) === 'quiet' ? o.t0 : null; }
    const u = o && S.t < o.until && this.offerNo !== o.key && shown[o.key] <= 2 && this.offQuiet !== o.t0 ? can.find(x => x.key === o.key) : null;
    const busy = !!S.haggle || (S.mode === 'docked' && (this.prefs.dockHelp || 0) < 4) || this.titleOn || this.modalOpen() || this.dockOpen || !!this.dayNow(S);   // (and no shopping offers on the day itself)   // the docking strip has something to say first
    this.offerUp = !!u && !busy;
    if (!this.offerUp) { this.show('offer', false); return; }
    const here = u.where === 'here', gain = this.gainHTML(u.gain);
    this.put('offer', `<div class="hailtop"><div class="pic">${this.upPic(u)}</div><div style="flex:1;min-width:0"><small>Captain, we can afford an upgrade</small><b class="nm">${esc(u.name)}. ${here ? 'Fit it?' : 'Order it?'}</b><div class="what">${esc(u.what || '')}</div>${gain ? `<div class="gain">${gain}</div>` : ''}</div></div>
      <div class="row" style="align-items:center;margin-top:8px"><span class="sub">${this.whereWords(u)}. If you do not answer: nothing is bought, and it waits in Upgrades.</span></div>
      <div class="row" style="align-items:center;margin-top:8px;justify-content:flex-end;gap:6px;flex-wrap:wrap"><button class="sm" data-act="offerLater">Later</button>${u.kind === 'hull' ? this.hullBtns(S, u) : `<button class="gold" data-act="upBuy" data-v="${esc(u.key)}">Buy · ${fmt(u.cost)}</button>`}</div><div class="bar thin"><i id="offerbar"></i></div>`);
    this.show('offer', true); const bar = $('offerbar'); if (bar) bar.style.width = pct(o.until - S.t, Math.max(1, o.until - o.t0)) + '%';
  }
  // A new ship is never silent: old and new side by side, what changed, in plain numbers (fx newShip).
  shipCard(S, f) {
    const a = f.before || {}, b = f.after || {}, A = (SHIPS[f.from] || {}).name || 'old ship', B = (SHIPS[f.to] || {}).name || 'new ship', hm = this.homeOf(S), by = f.by || 'captain';
    const row = (name, x, y, unit = '') => { x = Math.round(x || 0); y = Math.round(y || 0); const d = y - x; return `<div><small>${name}</small><b>${fmt(x)}${unit} → ${fmt(y)}${unit}</b>${d ? `<em class="${d > 0 ? 'good' : 'bad'}">${d > 0 ? '+' : '−'}${fmt(Math.abs(d))}</em>` : ''}</div>`; };
    const kick = { insurance: 'Ship lost', prize: 'Prize taken', hangar: 'Change of ship' }[by] || 'New ship';
    const title = by === 'insurance' ? `The insurers have replaced her with ${an(B)}` : by === 'prize' ? `You took ${an(B)} as a prize` : by === 'hangar' ? `You are now flying the ${B}` : by === 'ai' ? `${AI_CAP} bought ${an(B)}` : `You bought ${an(B)}`;
    const stored = f.stored != null && by !== 'insurance', rec = stored ? this.hangarOf(S).find(x => x.id === f.stored) : null;   // (hangar records carry their own name)
    const line = (by === 'insurance' ? `Your ${A} was destroyed. ${f.cost > 0 ? `The insurance premium was ${fmt(f.cost)} credits. ` : ''}` : f.cost > 0 ? `It cost ${fmt(f.cost)} credits. ` : '')
      + (stored ? `Your ${A}${rec && rec.name ? `, ${theName(rec.name)},` : ''} ${rec && rec.job && rec.job.kind === 'delivery' ? `is on her way to your hangar${hm ? ` at ${hm.name}` : ''}${rec.job.days ? ` (${plural(rec.job.days, 'day')})` : ''}` : `is in your hangar${hm ? ` at ${hm.name}` : ''}`}. ` : f.tradeIn ? `The ${A} was traded in. ` : '')
      + (f.name ? (stored ? `Your new ${B} is called ${f.name}.` : `She is called ${f.name}.`) : '');
    const kept = +f.kept || 0, lost = +f.lost || 0;
    this.closeModals(); this.shipInfo = { from: f.from, to: f.to, baysA: [], baysB: (S.ship.bays || []).map(x => x.id || null) };
    $('shipbox').innerHTML = `<small class="kick" style="color:var(--gold)">${esc(kick)}</small><h2>${esc(title)}</h2><p class="dim" style="margin:4px 0 12px">${esc(line)}</p>
      <div class="swap"><div><canvas id="shipA" width="10" height="10"></canvas><span>${esc(A)}</span></div><i>→</i><div><canvas id="shipB" width="10" height="10"></canvas><span class="gold">${esc(B)}</span></div></div>
      <div class="cmp big">${row('Hull', a.hp, b.hp)}${row('Shield', a.shield, b.shield)}${row('Cargo hold', a.cargo, b.cargo, ' t')}${row('Bays', a.bays, b.bays)}${row('Damage per second', a.dps, b.dps)}${row('Speed', a.speed, b.speed)}</div>
      <p class="sub">${kept ? `${plural(kept, 'fitting')} moved across. ` : ''}${lost ? `${plural(lost, 'fitting')} did not fit and ${by === 'insurance' ? 'were not replaced' : 'were sold'}.` : ''}</p>
      <div class="row" style="margin-top:14px;align-items:center"><span class="faint">${by === 'ai' ? `Bought under your standing orders. <button class="link" data-act="orders">Change orders</button>` : ''}</span><button class="gold" data-act="close" style="padding:9px 22px">Continue</button></div>`;
    $('shipm').classList.add('show'); this.shipDraw = performance.now();
    this.clockHeld = false;   // (round five's review, R5-1: never hold the sim. holdCards keeps any timed card's timer while this card is up, and shipWatch waits for timed cards to clear first)
  }
  drawShipCard() {
    const info = this.shipInfo, R = this.R; if (!info || !$('shipm').classList.contains('show') || !R || !R.drawShipPortrait) return;
    for (const [id, type, bays] of [['shipA', info.from, info.baysA || []], ['shipB', info.to, info.baysB || []]]) { const cv = $(id); if (!cv) continue; const size = cv.clientWidth; if (!size) continue; const dpr = Math.min(2, devicePixelRatio || 1);
      if (cv.width !== Math.round(size * dpr)) cv.width = cv.height = Math.round(size * dpr); const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, size, size);
      try { R.drawShipPortrait(g, type, bays, size, { dpr, animate: true, fill: 0.9 }); } catch (e) { /* art loading */ } }
  }
  // A new-ship card waits for the death scene to finish, and for the title to go.
  // A modal over the centre slot must not let a card run out unseen: its timer is held while any modal is up.
  holdCards(S) {
    if (!(this.modalOpen() || (this.R && this.R.death)) || this.titleOn) { this.held = null; return; }   // a modal, or the loss still playing: no timed card counts down unseen
    const h = S.hail && !S.hail.quiet ? S.hail : null, d = this.decisionOf(S), H = this.held || (this.held = {});
    if (h && h.left != null) { if (H.hid !== h.id) { H.hid = h.id; H.hl = h.left; } else h.left = Math.max(h.left, H.hl); }
    if (d) { const k = d.id ?? d.beat ?? d.title; if (d.left != null) { if (H.did !== k) { H.did = k; H.dl = d.left; } else d.left = Math.max(d.left, H.dl); } else if (d.until != null) { if (H.did !== k) { H.did = k; H.du = d.until - S.t; } else d.until = Math.max(d.until, S.t + H.du); } }
  }
  timedCard(S) { return !!((S.hail && !S.hail.quiet && (S.mode === 'space' || S.hail.tale)) || this.decisionOf(S)); }
  // A story card (the chapter's choices) up while a modal is open: it comes in front of the modal, so its click and its 1 2 3 are never lost.
  taleCardUp(S) { const h = S.hail && S.hail.tale && !S.hail.quiet ? S.hail : null, d = this.decisionOf(S); return !!(h || (d && d.tale)); }
  shipWatch(S) { if (!this.shipNext || this.titleOn || (this.R && this.R.death) || this.timedCard(S)) return; const f = this.shipNext; this.shipNext = null; this.shipCard(S, f); }
  // Two ships of one name: the flagship takes a fresh one from the lore's pool (the stored ship keeps
  // hers, which is the name the captain knows her by). Run on every new hull and when the hangar opens.
  uniqueFlagName(S, f) {
    const taken = new Set(this.hangarOf(S).map(r => String(r.name || '').toLowerCase()).concat((S.fleet || []).map(r => String(r.name || '').toLowerCase())));
    const cur = this.shipName(S); if (!cur || !taken.has(String(cur).toLowerCase())) return false;
    let name = null;
    try { for (let i = 0; i < 60 && !name; i++) { const gov = ['none', 'fed', 'reb', 'aur', 'pir'][i % 5], n = LORE.shipName(gov, LORE.rngFrom(((S.seed || 1) * 131 + i * 7919 + (S.hangar || []).length * 31) >>> 0)); if (n && !taken.has(n.toLowerCase()) && n !== cur) name = n; } } catch (e) { name = null; }
    if (!name) { const base = SHIPS[S.ship.type] ? SHIPS[S.ship.type].name : 'Wayfarer'; for (let i = 2; i < 20 && !name; i++) if (!taken.has(`${base} ${MKN[i] || i}`.toLowerCase())) name = `${base} ${MKN[i] || i}`; }
    let ok = false; try { ok = name && act.renameShip ? act.renameShip(S, 'flagship', name) : false; } catch (e) { ok = false; }
    if (!ok) return false;
    if (f) { f.renamedFrom = cur; f.name = name; } this.cache.ship = null; this.homeMemo = null; return true;
  }
  // What the sim reports about orders, the hangar and the things the AI was not allowed to do.
  storeFx(S, f) {
    const t = f.type;
    if (t === 'newShip') { this.uniqueFlagName(S, f); this.shipNext = f; }
    else if (t === 'orderFitted' && f.kind !== 'hull') { const g = {}, a = f.before || {}, b = f.after || {}; for (const k of ['dps', 'hp', 'shield', 'cargo', 'speed', 'range', 'bays']) g[k] = (b[k] || 0) - (a[k] || 0);
      this.upMemo = null; this.toast({ small: f.by === 'ai' ? `Bought by ${AI}` : 'Fitted', title: f.name || 'Upgrade', sub: `${f.planetName ? `At ${f.planetName} · ` : ''}${(f.cost || 0) < 0 ? `+${fmt(-f.cost)} credits back (the old fitting was sold)` : `−${fmt(f.cost || 0)} credits`}${this.gainHTML(g, 2) ? ' · ' + this.gainHTML(g, 2).replace(/<[^>]+>/g, '') : ''}`, life: 7000, soon: true }); }
    else if (t === 'orderFailed') this.helmMsg(`${esc(f.name || 'The order')} could not be fitted. The ${fmt(f.refund || 0)} credits set aside are refunded.`);
    else if (t === 'orderCancelled') this.helmMsg(`Order cancelled: ${esc(f.name || '')}. ${fmt(f.refund || 0)} credits are refunded.`, 'info');
    else if (t === 'declined' && (S.manual || (f.kind === 'upgrade' && this.progOn() && this.goalsNow(S).length))) { /* (R5-11) the captain has the helm, or a goal is what Teller buys toward: Teller's "did not" stays in the Record, not on screen */ }
    else if (t === 'declined') { const what = String(f.what || '').replace(/\.$/, ''), why = String(f.why || '').replace(/\.$/, ''); this.helmMsg(`${AI_CAP} did not ${esc(what)}${why ? ': ' + esc(why) : ''}. <button class="link" data-act="orders">Change orders</button>`, 'info'); this.msgAt = performance.now() + 9000; }
    else if (t === 'fleetReport') { const n = f.name || 'A stored ship', K = { trade: 'a trade run', patrol: 'patrol', escort: 'escort duty', delivery: 'her way to the hangar', idle: 'the hangar', lift: 'the lift' }, k = K[f.kind] || f.kind || 'work', e = f.earned ? `${f.earned > 0 ? '+' : '−'}${fmt(Math.abs(f.earned))} credits` : '';
      const R = { sent: [`${n} sent on ${k}`, f.by === 'ai' ? `Sent by ${AI}` : ''], recalled: [`${n} recalled to the hangar`, ''], arrived: [`${n} has arrived at your hangar`, ''], incident: [`${n} met trouble on ${k}`, f.hp != null ? `Hull at ${Math.round(f.hp * 100)}%` : ''], damaged: [`${n} came back damaged`, f.hp != null ? `Hull at ${Math.round(f.hp * 100)}%; she is laid up for repair` : ''], back: [`${n} is back from ${k}`, e], run: [`${n} flew an evacuation run`, [f.lifted ? `${fmt(f.lifted)} people lifted out` : '', e].filter(Boolean).join(' · ')], lost: [`${n} was lost on ${k}`, 'She will not be back'], summary: [`Your stored ships earned ${fmt(f.earned || 0)} credits`, `${plural(f.ships || 0, 'ship')} working, over ${plural(f.days || 0, 'day')}`] }[f.result] || [f.text || `${n}: ${f.result || ''}`, e];
      if (f.result === 'sent' || f.result === 'recalled') this.helmMsg(esc(R[0]) + '.', 'info'); else this.toast({ small: 'From the hangar', title: R[0], sub: R[1], life: 8000, act: 'home' }); this.homeMemo = null; }
    else if (t === 'shipSold') { this.helmMsg(`Sold ${esc(theName(f.name || 'ship'))} for ${fmt(f.amount || 0)} credits.`, 'info'); this.homeMemo = null; }
    else if (t === 'homeMoved') { this.helmMsg(`${esc(f.name || 'This port')} is your home port now${f.fee ? `: the move cost ${fmt(f.fee)} credits` : ''}.`, 'info'); this.homeMemo = null; }
    else if (t === 'homeUpgrade' || t === 'fittingMoved' || t === 'standing') { this.homeMemo = null; this.upMemo = null; this.cache.orders = null; }
    else if (t === 'refused' && (f.what === 'shipJob' || f.what === 'hangar' || f.what === 'home') && f.why) this.helmMsg(esc(f.why) + '.');
  }
  // ---- Standing orders: every instruction the ship's AI follows, built from the sim's own list
  // (act.standingInfo) so the page cannot drift from what the sim obeys.
  setOrder(path, x) {
    const S = this.S;
    if (path === 'hold') { if (!!S.auto.hold !== (x === 'true')) act.toggleHold(S); return; }
    if (path === 'raid') { if (x === 'traders' && !this.prefs.raidOk && (S.standing || {}).raid !== 'traders') { this.raidAsk = true; return; } this.raidAsk = false; }   // the owner's rule: Teller robs no innocent until the captain has read what it costs
    const v = x === 'true' ? true : x === 'false' ? false : path === 'spendCap' ? +x : x; let ok = false;
    try { ok = /^tale:/.test(path) ? act.taleOrder(S, path.slice(5), v) : act.setStanding(S, path, v); } catch (e) { ok = false; }
    this.taleMemo = null;
    if (ok === false) this.helmMsg('That order cannot be changed just now.');
    this.upMemo = null; this.cache.orders = null;
  }
  ordersLine(S) {
    const st = S.standing || {}, nv = (() => { try { return (act.nerveInfo ? act.nerveInfo(S) : []).find(n => n.on); } catch (e) { return null; } })();
    const jobs = Object.values(st.jobs || {}).filter(Boolean).length;
    return `${st.raid === 'traders' ? '<span class="bad">robs merchants</span> · ' : st.raid === 'none' ? 'fires only in defence · ' : ''}${nv ? esc(nv.name) + ' risk · ' : ''}${st.spend === 'upkeep' && this.progOn() && this.goalsNow(this.S).length ? 'buys toward your goals only' : { none: 'spends nothing', upkeep: 'buys no upgrades', upgrades: 'buys upgrades', anything: 'buys anything' }[st.spend] || ''} · ${jobs ? `takes ${plural(jobs, 'kind')} of job` : 'takes no jobs'}`;
  }
  openOrders() { this.closeModals(); this.closeDrawer(); $('ordm').classList.add('show'); this.renderOrders(); }
  renderOrders() {
    const S = this.S; let L = []; try { L = act.standingInfo(S) || []; } catch (e) { L = []; }
    let nv = null; try { nv = (act.nerveInfo ? act.nerveInfo(S) : []).find(n => n.on); } catch (e) { nv = null; }
    const CAPS = [[0, 'No limit'], [5000, '5k'], [25000, '25k'], [100000, '100k'], [1000000, '1M']];
    const seg = (it, opts) => `<div class="seg so">${opts.map(([v, n]) => `<button data-act="so" data-v="${esc(it.path)}" data-x="${esc(String(v))}" class="${String(it.value) === String(v) ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>`;
    const ctl = (it) => {
      const opts = it.options || [], cur = opts.find(o => o.value === it.value), desc = esc((cur && cur.desc) || it.desc || '');
      if (it.path === 'raid') return this.raidRow(it, seg);
      if (it.path === 'spendCap') return `<div class="solab">${esc(it.label)}</div>${seg(it, CAPS.some(c => c[0] === it.value) ? CAPS : [...CAPS, [it.value, fmt(it.value)]])}<p>${it.value ? `It never spends more than ${fmt(it.value)} credits on one purchase.` : desc || 'No limit on one purchase.'}</p>`;
      if (opts.length === 2 && opts.every(o => typeof o.value === 'boolean')) return `<div class="sorow"><button class="chk ${it.value ? 'on' : ''}" data-act="so" data-v="${esc(it.path)}" data-x="${!it.value}" role="switch" aria-checked="${!!it.value}"><i></i>${it.value ? 'Yes' : 'No'}</button><span><b>${esc(it.label)}.</b> ${desc}</span></div>`;
      return `<div class="solab">${esc(it.label)}</div>${seg(it, opts.map(o => [o.value, o.label]))}<p>${desc}${it.path === 'nerve' && nv ? this.nerveWords(nv).replace('<br>', ' ') : ''}</p>`;
    };
    const groups = [...new Set(L.map(x => x.group))], dec = (() => { try { return (act.declined(S) || []).slice(0, 5); } catch (e) { return []; } })();
    const html = `<button class="x sm" data-act="close" aria-label="Close">✕</button><h2>Standing orders</h2>
      <p class="dim" style="margin:4px 0 6px">You are the captain. When you are not at the controls, ${AI} flies the ship and does only what is set here. Anything it is not allowed to do, it leaves for you.</p>
      <div class="row" style="gap:8px;margin:8px 0 4px;align-items:center;justify-content:flex-start;flex-wrap:wrap"><span class="sub">Set everything at once:</span><button class="sm ${S.standing && S.standing.preset === 'captain' ? 'on' : ''}" data-act="soPreset" data-v="captain" data-tip="Teller buys only cargo and repairs, takes only cargo and passenger jobs, and leaves everything else to you">Ask me first</button><button class="sm ${S.standing && S.standing.preset === 'permissive' ? 'on' : ''}" data-act="soPreset" data-v="permissive" data-tip="${AI} buys, takes any lawful work, hires escorts and answers for you">Free hand</button></div>
      <div class="sogrid">${groups.map(gname => `<div class="sosec"><h3>${esc(gname)}</h3>${L.filter(x => x.group === gname).map(ctl).join('')}</div>`).join('')}
      ${this.bookOrderHTML(S, seg)}${(() => { let rows = []; try { rows = (act.taleRows ? act.taleRows(S) || [] : []).filter(r => r.met); } catch (e) { rows = []; } return rows.length ? `<div class="sosec"><h3>The story</h3>${rows.map(r => ctl({ ...r, path: r.via === 'taleOrder' ? 'tale:' + r.path : r.path })).join('')}</div>` : ''; })()}<div class="sosec"><h3>In port</h3><div class="sorow"><button class="chk ${S.auto.hold ? 'on' : ''}" data-act="so" data-v="hold" data-x="${!S.auto.hold}" role="switch" aria-checked="${!!S.auto.hold}"><i></i>${S.auto.hold ? 'Yes' : 'No'}</button><span><b>Hold in port.</b> ${S.auto.hold ? 'It stays docked at every port until you press Launch.' : 'It launches by itself when the work in port is done.'}</span></div></div>
      ${dec.length ? `<div class="sosec"><h3>Recently declined</h3>${dec.map(d => `<p style="margin:3px 0"><b>${esc(String(d.what || '').replace(/^./, c => c.toUpperCase()))}</b><span class="dim">: ${esc(d.why || '')} · day ${d.day}</span></p>`).join('')}</div>` : ''}
      </div>`;
    const box = $('ordbox'); if (this.cache.ordbox !== html) { this.cache.ordbox = html; const top = box.scrollTop; box.innerHTML = html; box.scrollTop = top; }
  }
  // ---- Home port and hangar (act.homeInfo, act.hangar and friends).
  homeOf(S) {
    const now = performance.now(), m = this.homeMemo; if (m && now - m.at < 600 && m.S === S) return m.h;
    let h = null; try { h = act.homeInfo(S); } catch (e) { h = null; }
    h = h && h.planet != null ? h : null; this.homeMemo = { at: now, h, S }; return h;
  }
  hangarOf(S) { try { return act.hangar(S) || []; } catch (e) { return []; } }
  openHome() { this.closeModals(); this.closeDrawer(); $('homem').classList.add('show'); this.homeOpen = true; this.homeMemo = null; this.uniqueFlagName(this.S); this.renderHome(); }
  renderHome() {
    const S = this.S, h = this.homeOf(S); if (!h) { $('homebox').innerHTML = `<button class="x sm" data-act="close">✕</button><h2>Home port</h2><p class="dim">You have no home port yet.</p>`; return; }
    const ships = this.hangarOf(S), here = !!h.here, docked = S.mode === 'docked' && S.dockedAt;
    let pl = null; try { pl = planetById(S, h.planet); } catch (e) { pl = null; }
    let ups = []; try { ups = act.homeUpgrades(S) || []; } catch (e) { ups = []; }
    let wh = null; try { wh = act.warehouse(S); } catch (e) { wh = null; }
    const pc = (x) => Math.round((x || 0) * 100) + '%';
    const jobBtn = (sh, k, n, extra) => { const no = { trade: sh.canTrade === false, patrol: sh.canPatrol === false, escort: sh.canEscort === false }[k], busy = (sh.job && (sh.job.kind === 'delivery' || sh.job.laidUp)) || no; if (no) extra = sh.armed === false && k !== 'trade' ? 'No guns fitted' : (sh.jobWhy || 'Not fit for this'); return `<button class="sm ${sh.job && sh.job.kind === k ? 'on' : ''}" data-act="shipJob" data-v="${esc(sh.id)}" data-x="${k}" ${busy ? 'disabled' : ''}>${n}${extra ? `<small>${extra}</small>` : ''}</button>`; };
    const moveBtn = docked && !here && S.dockedAt.inhabited ? `<button data-act="homeMove" ${h.canMove ? '' : 'disabled'} data-tip="The hangar and the warehouse move with you">Make ${esc(S.dockedAt.name)} your home port${h.moveFee ? `: ${fmt(h.moveFee)}` : ''}</button>${!h.canMove && h.moveWhy ? `<span class="sub" style="align-self:center">${esc(h.moveWhy)}</span>` : ''}` : '';
    const html = `<button class="x sm" data-act="close" aria-label="Close">✕</button><h2>Home port: ${esc(h.name || '')}</h2>
      <p class="dim" style="margin:4px 0 6px">${pl ? esc(this.placeWords(pl, S.gal.systems[pl.sys])) + '. ' : ''}${here ? 'You are docked here.' : h.jumps != null ? (h.jumps ? `${plural(h.jumps, 'jump')} from here.` : 'In this system.') : 'No charted route from here.'} Ships you are not flying are kept here.</p>
      <p class="sub" style="margin:0 0 10px">At home: ${esc((h.perks || []).join(', ').toLowerCase())}.${h.danger != null ? ` Trouble for ships working from here: ${h.danger < 0.2 ? 'low' : h.danger < 0.45 ? 'moderate' : 'high'}.` : ''}${h.open === false ? ' <span class="bad">The port is closed to you just now.</span>' : ''}</p>
      ${this.homeTroubles(S, h, ships, wh)}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">${!here ? `<button data-act="homeCourse">Set course for home</button>` : ''}${moveBtn}<button data-act="flagRename">Rename your ship</button></div>
      ${this.renameId === 'flagship' ? `<div class="row" style="margin:0 0 8px;gap:6px"><input id="shipname" maxlength="24" value="${esc(this.shipName(S))}" style="flex:1;font:inherit;color:var(--ink);background:rgba(10,20,44,.8);border:1px solid var(--line);border-radius:6px;padding:5px 8px"><button class="sm gold" data-act="flagRenameOk">Save</button></div>` : ''}
      <h3 style="margin:12px 0 8px">Hangar · ${plural(ships.length, 'ship')}${h.slots ? `, room for ${h.slots}` : ''}</h3>
      ${ships.length ? `<div class="upl">${ships.map(sh => { const sid = String(sh.id), j = sh.job || {}, away = j.kind === 'trade' || j.kind === 'patrol'; return `<div class="upc"><div class="pic"><canvas data-ship="${esc(sh.type)}" data-bays="${esc(JSON.stringify((sh.bays || []).map(b => (b && b.id) || null)))}" width="10" height="10"></canvas></div><div class="bd"><div class="row"><b>${esc(sh.name || sh.hull || 'Ship')}</b><span class="sub">${esc(sh.hull || '')}</span></div>
          <div class="what">${esc(sh.status || '')}${away && j.earned ? ` · earned ${fmt(j.earned)} so far` : ''}</div>
          <div class="sub">${plural((sh.outfits || []).length, 'fitting')} · hull ${pc(sh.hp)} · ${fmt(sh.cargo || 0)} t hold · ${fmt(sh.dps || 0)} damage per second</div>
          <div class="jobs">${jobBtn(sh, 'trade', 'Trade run', sh.earns ? `about ${fmt(sh.earns.trade)} a day · ${sh.riskPerRun ? pc(sh.riskPerRun.trade != null ? sh.riskPerRun.trade : sh.riskPerRun) + ' chance of loss per run' : pc(sh.risk && sh.risk.trade) + ' risk'}${sh.runDays ? ` · ${plural(sh.runDays.trade != null ? sh.runDays.trade : sh.runDays, 'day')} a run` : ''}` : '')}${jobBtn(sh, 'patrol', 'Patrol', sh.earns ? `about ${fmt(sh.earns.patrol)} a day · ${sh.riskPerRun ? pc(sh.riskPerRun.patrol != null ? sh.riskPerRun.patrol : sh.riskPerRun) + ' chance of loss per run' : pc(sh.risk && sh.risk.patrol) + ' risk'}` : '')}${jobBtn(sh, 'escort', 'Escort me', 'flies with you')}${jobBtn(sh, 'idle', 'Stay in the hangar', '')}</div>
          ${this.hangarExtras(S, sh, here)}
          <div class="row ft"><span class="sub">${sh.canTake ? '' : here ? '' : 'Dock at home to fly her'}</span><span class="act">${sh.canTake ? `<button class="sm gold" data-act="shipTake" data-v="${esc(sid)}">Fly this ship</button>` : ''}<button class="sm" data-act="shipRename" data-v="${esc(sid)}">Rename</button>${sh.canSell ? `<button class="sm ${this.sellAsk === sid ? 'danger' : ''}" data-act="shipSell" data-v="${esc(sid)}">${this.sellAsk === sid ? `Really sell for ${fmt(sh.value || 0)}?` : `Sell · ${fmt(sh.value || 0)}`}</button>` : ''}</span></div>
          ${this.renameId === sid ? `<div class="row" style="margin-top:6px;gap:6px"><input id="shipname" maxlength="24" value="${esc(sh.name || '')}" style="flex:1;font:inherit;color:var(--ink);background:rgba(10,20,44,.8);border:1px solid var(--line);border-radius:6px;padding:5px 8px"><button class="sm gold" data-act="shipRenameOk" data-v="${esc(sid)}">Save</button></div>` : ''}</div></div>`; }).join('')}</div>` : '<p class="dim">The hangar is empty. When you buy a new ship and keep the old one, the old one is stored here. Stored ships can be sent on trade runs and patrols to earn for you.</p>'}
      ${wh && wh.cap > 0 ? `<h3 style="margin:16px 0 8px">Warehouse · ${fmt(wh.used)} of ${fmt(wh.cap)} t</h3>${wh.goods && wh.goods.length ? wh.goods.map(g => `<div class="row" style="align-items:center;padding:4px 0;border-top:1px solid var(--line2)"><span><b>${esc(g.name)}</b> <span class="sub">${fmt(g.tons)} t · paid ${fmt(g.cost || 0)}${g.price != null ? ` · sells here for ${fmt(g.price)}` : ''}</span></span><span class="act">${wh.here ? `<button class="sm" data-act="whTake" data-v="${esc(g.id)}" data-x="${g.tons}">Load</button><button class="sm gold" data-act="whSell" data-v="${esc(g.id)}" data-x="${g.tons}">Sell</button>` : ''}</span></div>`).join('') : '<p class="dim">Nothing stored.</p>'}
        ${wh.here ? Object.keys(S.ship.cargo).filter(k => !S.ship.cargo[k].mission && S.ship.cargo[k].tons > 0).map(k => `<div class="row" style="align-items:center;padding:4px 0;border-top:1px solid var(--line2)"><span>In your hold: <b>${esc((COMMODITIES.find(c => c.id === k) || {}).name || k)}</b> <span class="sub">${fmt(S.ship.cargo[k].tons)} t</span></span><button class="sm" data-act="whStore" data-v="${esc(k)}" data-x="${S.ship.cargo[k].tons}">Store</button></div>`).join('') : '<p class="sub">Dock at home to load, store or sell.</p>'}` : ''}
      ${ups.length ? `<h3 style="margin:16px 0 8px">Improve the port</h3><div class="upl">${ups.map(u => { const why = u.lock || (u.cost == null ? 'Fully built' : S.credits < u.cost ? `${fmt(u.cost - S.credits)} more needed` : ''); return `<div class="upc ${why ? '' : 'can'}"><div class="pic"><span>⌂</span></div><div class="bd"><div class="row"><b>${esc(u.name)}</b><span class="tag">level ${u.level} of ${u.max}</span></div><div class="what">${esc(u.desc || '')}.</div><div class="row ft"><span class="sub">${esc(why)}${why && u.cost != null && !u.lock ? ` · price ${fmt(u.cost)}` : ''}</span><span class="act">${why ? '' : `<button class="gold upbuy" data-act="homeUp" data-v="${esc(u.key)}">Build · ${fmt(u.cost)}</button>`}</span></div></div></div>`; }).join('')}</div>` : ''}`;
    if (this.cache.homebox !== html && !(this.press && $('homebox').contains(this.press)) && document.activeElement !== $('shipname')) { this.cache.homebox = html; const top = $('homebox').scrollTop; $('homebox').innerHTML = html; $('homebox').scrollTop = top; }
    const R = this.R; if (R && R.drawShipPortrait) for (const cv of $('homebox').querySelectorAll('canvas[data-ship]')) { const size = cv.clientWidth; if (!size) continue; const dpr = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(size * dpr)) cv.width = cv.height = Math.round(size * dpr); const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, size, size); let bays = []; try { bays = JSON.parse(cv.dataset.bays); } catch (e) { bays = []; } try { R.drawShipPortrait(g, cv.dataset.ship, bays, size, { dpr, fill: 0.92 }); } catch (e) { /* art loading */ } }
  }
  homeAct(a, v, x) {
    const S = this.S, id = (this.hangarOf(S).find(sh => String(sh.id) === v) || {}).id, n0 = (S.fx || []).length;
    const call = (name, ...args) => { let r = false; try { r = act[name](S, ...args); } catch (e) { r = false; } if (r === false && (S.fx || []).length === n0) this.helmMsg('That cannot be done just now.'); return r; };
    if (a === 'homeCourse') { const h = this.homeOf(S); if (h) { act.plotCourse(S, h.sys); this.helmMsg(`Course set for home: ${esc(h.name || '')}.`, 'info'); this.closeModals(); } return; }
    if (a === 'homeMove') call('setHome', S.dockedAt.id); else if (a === 'homeUp') call('buyHomeUpgrade', v);
    else if (a === 'shipTake') { if (call('takeShip', id) !== false) this.closeModals(); } else if (a === 'shipJob') call('shipJob', id, x);
    else if (a === 'shipSell') { if (this.sellAsk === v) { this.sellAsk = null; call('sellShip', id); } else this.sellAsk = v; }
    else if (a === 'shipRename') this.renameId = this.renameId === v ? null : v;
    else if (a === 'shipRenameOk') { const el = $('shipname'); if (el && el.value.trim()) call('renameShip', id, el.value.trim().slice(0, 24)); this.renameId = null; }
    else if (a === 'shipLift') { let r = false; try { r = act.taleShip(S, id, x === '1'); } catch (e) { r = false; } if (r === false) this.helmMsg(esc(this.refusal('shipLift') || 'She cannot fly the lift just now') + '.'); }
    else if (a === 'shipCarry') { if (S.carryId === id) S.carryId = null; else call('carryShip', id); }
    else if (a === 'shipFit') this.fitOpen = this.fitOpen === v ? null : v;
    else if (a === 'fitMove') { const [from, to] = v.split('>'), hid = (q) => q === 'flagship' ? 'flagship' : (this.hangarOf(S).find(sh => String(sh.id) === q) || {}).id; let r = false; try { r = act.moveFitting(S, hid(from), hid(to), x); } catch (e) { r = false; } if (r === false) this.helmMsg(esc(this.refusal() || 'That fitting cannot be moved just now') + '.'); }
    else if (a === 'flagRename') this.renameId = this.renameId === 'flagship' ? null : 'flagship';
    else if (a === 'flagRenameOk') { const el = $('shipname'); if (el && el.value.trim()) call('renameShip', 'flagship', el.value.trim().slice(0, 24)); this.renameId = null; this.cache.ship = null; }
    else if (a === 'whTake') call('takeCargo', v, +x); else if (a === 'whSell') call('sellStored', v, +x); else if (a === 'whStore') call('storeCargo', v, +x);
    this.homeMemo = null; this.upMemo = null; this.cache.homebox = null; this.renderHome();
  }
  // ---- The story (src/story.js through act.tale): cards with one or several speakers, the Notice,
  // the Far Gate on the chart, the customs file, and the chapter in the goal panel.
  taleOf(S) {
    const now = performance.now(), m = this.taleMemo; if (m && now - m.at < 300 && m.S === S) return m.t;
    let t = null; try { t = act.tale ? act.tale(S) : null; } catch (e) { t = null; }
    this.taleMemo = { at: now, t, S }; return t;
  }
  noticeNow(S) { const t = this.taleOf(S), n = t && t.notice; return n && (n.state === 'served' || n.state === 'due') ? n : null; }
  noticeWords(n, short) { const d = n.days > 0 ? plural(n.days, 'day') + ' left' : 'today'; return short ? `Notice on ${n.world}: ${d}` : `Notice on ${n.world} · ${d} · ${fmt(n.lifted || 0)} of ${fmt(n.n || 0)} lifted`; }
  taleHTML(S, h, kind) {
    const dec = kind === 'decision', t = h.tale, g = GOVS[h.gov];
    const lines = t.speakers && t.speakers.length ? t.speakers : [{ speaker: h.speaker || { name: h.from }, text: String(h.text || '').replace(/^"|"$/g, '') }];
    const many = lines.length > 1, auto = (h.options || []).find(o => o.id === h.auto), only = t.captainOnly || [];
    const whoOf = (sp) => { try { return this.fromSpeaker(sp); } catch (e) { return { name: sp.name }; } };
    return `${t.noTimer ? '<div class="kick" style="color:var(--violet);font:700 10px var(--head);letter-spacing:.3em;margin-bottom:6px">BEFORE YOU CROSS THE GATE</div>' : ''}<div class="row talehd"><small>${esc(h.title || 'Story')}${many ? '' : h.from ? ' · ' + esc(h.from) : ''}</small><span class="talert">${g ? `<span class="tag" style="color:${g.color};border-color:${g.color}88">${g.short}</span>` : ''}${t.slip ? `<span class="slip" data-tip="The number on the customs slip">${esc(t.slip)}</span>` : ''}</span></div>
      <div class="tale ${many ? 'many' : ''}">${lines.map(l => `<div class="tl">${this.face(whoOf(l.speaker), 'hl', !dec)}<div>${many ? `<b>${esc(l.speaker.name || '')}</b>` : ''}<p>${many ? '' : '“'}${esc(l.text)}${many ? '' : '”'}</p></div></div>`).join('')}</div>
      <div class="opts ${(h.options || []).length === 1 ? 'one' : ''}">${(h.options || []).map((o, i) => `<button data-act="${dec ? 'decide' : 'hail'}" data-v="${esc(o.id)}" class="${o.id === h.auto && !t.noTimer ? 'auto' : ''}" ${o.disabled ? 'disabled' : ''}><span>${this.touch ? '' : `<kbd>${i + 1}</kbd> `}<b>${esc(o.label)}</b></span><small>${[o.hint || o.blurb ? esc(o.hint || o.blurb) : '', only.includes(o.id) ? 'only you can choose this' : '', o.id === h.auto && (h.options || []).length > 1 && !t.noTimer ? 'if you do not answer' : ''].filter(Boolean).join(' · ')}</small></button>`).join('')}</div>
      <div class="bar thin" ${t.noTimer ? 'style="display:none"' : ''}><i id="${dec ? 'decbar' : 'hailbar'}"></i></div>
      ${t.noTimer ? `<div class="sub" style="margin-top:8px">No timer: this waits for you. ${t.beat === '1.13' ? 'After this, one more question; then the ship crosses.' : 'When you answer, the ship crosses.'}</div>` : (h.options || []).length > 1 ? `<div class="sub" style="margin-top:6px">If you don't answer: ${t.waits ? (dec ? 'the ship waits in port until the timer ends, then' : `${AI} waits until the timer ends, then`) : `${AI} answers`} “${esc((auto || {}).label || 'the marked option')}”.${t.order ? ` Standing order: ${esc(t.order)}.` : ''}</div>` : ''}`;
  }
  // Facts, said once, across the screen.
  taleFx(S, f) {
    const t = f.type, tl = () => { this.taleMemo = null; return this.taleOf(S); };
    const nk = f.ch === 2 ? 'Notice · chapter two' : 'Notice';
    if (t === 'dayEve' && !this.titleOn) this.quiet(`The last day on ${f.world}. When the Notice runs out, a white hull comes through the Far Gate for it. The militia is forming up.`, nk, 9000);
    else if (t === 'militia' && !this.titleOn) this.helmMsg(`Militia over ${esc(f.world || 'the world')}: ${f.boats || 0} of ${f.of || 0} boats.`, 'info');
    else if (t === 'gateFlare' && !this.titleOn) this.helmMsg('The Far Gate flares.', 'info');
    else if (t === 'ownerCross' && !this.titleOn) this.quiet(`One white hull has come through the Far Gate. It is making for ${f.world}. No running lights, no answer.`, 'The day', 8000);
    else if (t === 'dayPhase' && !this.titleOn) { const W = { in: 'You are in it.', clear: 'You stand clear.', crossing: 'The white hull is crossing.', answering: 'It answers fire.', breaking: 'It is breaking up.', pike: 'Pike goes in alone.' }[f.phase]; if (W) this.helmMsg(`${W}${f.left && f.phase === 'crossing' ? ` ${this.mmss(f.left)} to ${esc(f.world || 'the world')}.` : ''}`, f.phase === 'answering' || f.phase === 'breaking' ? '' : 'info'); }
    else if (t === 'dayOutcome' && !this.titleOn) this.toast({ small: 'The day', title: { won: `${f.world} is free`, lost: `${f.world} is cleared`, clear: `You stood clear of ${f.world}` }[f.outcome] || `The day on ${f.world}`, sub: `${f.n ? `${fmt(f.lifted || 0)} of ${fmt(f.n)} people lifted out. ` : ''}${f.stars ? `+★ ${fmt(f.stars)} Legacy Stars. ` : ''}${f.mark && f.mark.name ? `In the Book: ${esc(f.mark.name)}.` : ''}`, em: '★', cls: 'violet', life: 12000, soon: true });
    else if (t === 'markEarned' && !this.titleOn && f.name) this.toast({ small: 'Captain\'s Book', title: f.name, sub: esc(f.desc || f.blurb || 'A skill from the day, kept in the Book.'), em: '✦', act: this.progOn() ? 'prog' : undefined, v: 'book', life: 9000 });
    else if (t === 'regulation' && !this.titleOn) { this.mapSig = null; this.cache.dockbody = null; if (f.on === false) this.helmMsg('Paid. The port is open to us again.', 'info'); }
    if (t === 'notice' && !f.pad) { const n = (tl() || {}).notice; this.quiet(`${f.world} has been served a Notice. ${fmt(f.n || 0)} people are to leave${n && n.days ? ` within ${plural(n.days, 'day')}` : ''}. The Federation holds the system until then.`, nk, 9000); }
    else if (t === 'noticeDay' && f.days === 0) { if (this.noticeToday !== f.planet) { this.noticeToday = f.planet; this.quiet(`The Notice on ${f.pad ? 'your home port, ' + f.world + ',' : f.world} runs out today.`, 'Notice', 7000); } }
    else if (t === 'noticeDay' && f.days > 0 && !this.titleOn) this.helmMsg(`Notice on ${esc(f.world)}: ${plural(f.days, 'day')} left.`, 'info');
    else if (t === 'cleared' && !f.pad) { const n = ((tl() || {}).notices || []).find(x => x.planet === f.planet); this.quiet(`${f.world} has been cleared.${n ? ` ${fmt(n.lifted || 0)} of ${fmt(n.n || 0)} people were lifted out before the day.` : ''}`, nk, 9000); }
    else if (t === 'noticeBroken') this.quiet(`The Notice on ${f.world} has been broken. The Federation squadron has withdrawn.`, nk, 9000);
    else if (t === 'noticeLifted' && f.ch === 2 && !this.titleOn) this.toast({ small: nk, title: `The Notice on ${f.world} is lifted`, sub: f.n ? `${fmt(f.lifted || 0)} of ${fmt(f.n)} people were lifted out.` : '', em: '◇', life: 9000 });
    // chapter two's held worlds: the story's own card (beat R5h), never left under a modal; the plan chosen; the word running ahead
    else if (t === 'heldAsk' && !this.titleOn) { if (this.modalOpen() && !$('welcomem').classList.contains('show')) this.closeModals(); this.taleMemo = null; }
    else if (t === 'heldPlan' && !this.titleOn) this.toast({ small: `${f.world} · the plan`, title: String(f.plan || '').replace(/[-_]/g, ' ').replace(/^./, c => c.toUpperCase()) || 'A plan', sub: 'Chosen for the held world.', em: '◇', life: 8000 });
    else if (t === 'rumour' && f.text && !this.titleOn) this.toast({ small: f.arrival ? 'Word got here first' : 'Word gets round', title: f.word ? `They say you are ${f.word}` : 'They talk about you', sub: esc(f.text), em: '❝', life: 9000 });
    else if (t === 'gateArrivals' && !this.titleOn) { const s = S.gal.systems[f.sys], n = Array.isArray(f.ships) ? f.ships.filter(Boolean).length : Math.max(0, Math.round(+f.ships || +f.n || 0)), at = s ? ' at ' + esc(s.name) : '';   // f.ships is the ships themselves, and empty when we are elsewhere
      this.helmMsg(n ? `${plural(n, 'ship')} came in through the Far Gate${at}.` : `${f.first ? 'Ships' : 'More ships'} came in through the Far Gate${at}.`, 'info'); }
    if (t === 'notice' || t === 'noticeDay' || t === 'noticeLifted' || t === 'cleared' || t === 'noticeBroken' || t === 'slip' || t === 'storyBeat') { this.taleMemo = null; this.mapSig = null; }
  }
  // The chart: the Gate (ships only come in) and a standing Notice, each beside its system.
  taleMap(g, pos, R, sys) {
    const t = this.taleOf(this.S);
    const tag = (id, text, col, dy) => { if (id == null || !pos[id] || !sys[id] || !sys[id].known) return; const [x, y] = pos[id], r = R[id] || 6; g.save(); g.font = '600 10px Rajdhani, sans-serif'; g.textAlign = 'center'; const w = g.measureText(text).width + 10, ty = y - r - dy;
      g.fillStyle = 'rgba(4,8,20,.86)'; g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); g.rect(x - w / 2, ty - 8, w, 14); g.fill(); g.stroke(); g.fillStyle = col; g.fillText(text, x, ty + 3); g.restore(); };
    for (const q of sys) if (q.nest && q.known) tag(q.id, q.nest.hulks ? `NEST · ${plural(q.nest.hulks, 'hulk')}` : 'NEST', '#ffcf8a', 58);
    if (!t) return;
    if (t.gate && t.gate.sys != null && pos[t.gate.sys] && sys[t.gate.sys].known) { const [x, y] = pos[t.gate.sys], r = (R[t.gate.sys] || 6) + 5; g.save(); g.strokeStyle = '#c9a6ff'; g.lineWidth = 1.4; g.setLineDash([3, 3]); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); g.restore(); tag(t.gate.sys, t.gate.arrivals ? 'FAR GATE · ships arriving' : 'FAR GATE · inbound only', '#c9a6ff', 26); }
    for (const id of (t.revolt && t.revolt.systems) || []) tag(id, 'HELD · Federation', '#7fb0ff', 26);
    for (const n of t.notices || []) tag(n.sys, n.state === 'served' ? `NOTICE · ${n.days > 0 ? plural(n.days, 'day') : 'today'}` : n.state === 'due' ? 'NOTICE · today' : n.state === 'cleared' ? 'CLEARED' : 'NOTICE BROKEN', n.state === 'served' || n.state === 'due' ? '#ff9a8a' : '#9aa7c0', 42);
  }
  taleSys(id) {
    const t = this.taleOf(this.S); if (!t) return ''; let h = '';
    if (t.gate && t.gate.sys === id) h += `<span class="violet">The Far Gate is here. Ships come in through it; nothing goes out.${t.gate.arrivals ? ' Ships are arriving now.' : ''}</span><br>`;
    for (const n of t.notices || []) if (n.sys === id) h += n.state === 'served' || n.state === 'due' ? `<span class="bad">${esc(this.noticeWords(n))}. Held by the Federation.</span><br>` : `<span class="dim">${esc(n.world)}: ${n.state === 'cleared' ? 'cleared under a Notice' : 'the Notice was broken'}.</span><br>`;
    return h;
  }
  // The chapter, for the goal panel and the Gate.
  taleLine(S) {
    const t = this.taleOf(S); if (!t) return null;
    if (!t.active) { // (R5-8) a Reach whose chapter is only begun (chapter two) or not written: its own chapter, never the retired v1 arc; the Gate keeps the old road, said plainly
      if (!t.chapter || !t.chapter.n) return null; const g = t.gateRule || {}, held = t.held && t.held.systems ? t.held.systems.length : 0;
      return { main: `Chapter ${t.chapter.n}: ${esc(t.chapter.title)}`, right: held ? plural(held, 'held system') : '', sub: esc(g.text || ''), plain: `Chapter ${t.chapter.n}: ${t.chapter.title}`, p: 0, done: null, total: null, open: false, old: true }; }
    const N = t.chapter.beats.length, d = t.beatsDone.length, n = this.noticeNow(S);
    return { main: `Chapter ${t.chapter.n}: ${esc(t.chapter.title)}`, right: N ? `${d}/${N}` : '', sub: (N ? (t.gateOpen ? 'This chapter is finished. The Gate is open.' : `${plural(N - d, 'part')} of this chapter still to come. They arrive as you fly and trade.`) : 'This chapter is not written yet.') + (n ? `<br>${esc(this.noticeWords(n))}` : ''), plain: `Chapter ${t.chapter.n}: ${t.chapter.title}`, p: N ? d / N : 0, done: d, total: N, open: !!t.gateOpen };
  }
  // The customs file: every slip and what was answered, by whom.
  filePage(S) {
    const t = this.taleOf(S); if (!t) return '<p class="dim" style="margin-top:14px">Nothing on file.</p>';
    const f = t.file || {}, E = [], seen = new Map(), title = (id) => { try { return (TALE.CARDS[id] || {}).title || id; } catch (e) { return id; } };
    for (const e of (f.entries || []).slice().reverse()) { const k = [e.id, e.option, e.by, e.order, e.note].join('|'), g = seen.get(k); if (g) g.n++; else { const x = { ...e, n: 1 }; seen.set(k, x); E.push(x); } }   // (R5-12) the same answer again and again is one line with a count
    const ch = t.chapter, beats = ch.beats.map((b, i) => `<span class="tag ${t.beats[b] ? 'goldt' : ''}" data-tip="${t.beats[b] ? 'Done' : 'Still to come'}">Part ${i + 1}${t.beats[b] ? ' ✓' : ''}</span>`).join(' ');
    return `<div class="helpcols" style="margin-top:12px"><div><h3>Chapter ${ch.n}: ${esc(ch.title)} <span class="faint">· ${t.beatsDone.length} of ${ch.beats.length}</span></h3><p style="display:flex;gap:5px;flex-wrap:wrap">${beats}</p>
        ${(t.notices || []).map(n => `<p class="${n.state === 'served' || n.state === 'due' ? 'bad' : 'dim'}">${n.state === 'served' || n.state === 'due' ? esc(this.noticeWords(n)) : `${esc(n.world)}: ${n.state === 'cleared' ? 'cleared' : 'Notice broken'}. ${fmt(n.lifted || 0)} of ${fmt(n.n || 0)} lifted.`}</p>`).join('')}
        ${t.advance ? `<p class="dim">Advance: ${fmt(t.advance.owed || 0)} credits still owed.</p>` : ''}</div>
      <div><h3>File ${esc(f.number || '')} <span class="faint">· ${f.open ? `${plural(f.slip || 0, 'slip')}` : 'not opened'}</span></h3>
        ${E.length ? `<div class="filel">${E.map(e => `<div><small>${e.slip ? esc(e.slip) : 'no slip'} · ${esc(title(e.id))}</small><b>${esc(e.option || '')}</b>${e.n > 1 ? ` <span class="tag">×${e.n}</span>` : ''} <span class="dim">answered by ${e.by === 'captain' ? 'you' : AI}${e.order ? ` under “${esc(e.order)}”` : ''}</span>${e.note ? `<p class="scene sm">${esc(e.note)}</p>` : ''}</div>`).join('')}</div>` : '<p class="dim">Nothing on file yet.</p>'}</div></div>`;
  }
  // One press sets every standing order to the sim's own preset.
  setPreset(name) {
    const S = this.S; let P = null; try { P = act.standing0(name); } catch (e) { P = null; } if (!P) return;
    const put = (path, v) => { try { act.setStanding(S, path, v); } catch (e) { /* a line this sim does not have */ } };
    put('spend', P.spend); put('spendCap', P.spendCap || 0); put('decide', P.decide); put('distress', P.distress); put('haggle', P.haggle); put('tribute', !!P.tribute);
    for (const k of Object.keys(P.jobs || {})) put('jobs.' + k, !!P.jobs[k]); for (const k of Object.keys(P.hails || {})) put('hails.' + k, P.hails[k]); for (const k of Object.keys(P.fleet || {})) put('fleet.' + k, !!P.fleet[k]);
    if (S.standing) S.standing.preset = P.preset;
    this.upMemo = null; this.cache.orders = null; this.helmMsg(name === 'permissive' ? `${AI} has a free hand: it buys, takes work and answers for you.` : `${AI} asks you first: upkeep only, cargo and passengers, the rest waits for you.`, 'info');
  }
  homeNoticeNow(S) { const t = this.taleOf(S), n = t && t.homeNotice; return n && (n.state === 'served' || n.state === 'due') ? n : null; }
  picketNow(S) { const t = this.taleOf(S), p = t && t.picket; return p && p.state !== 'gone' ? p : null; }
  atStake(S) { const ships = this.hangarOf(S).length; let wh = 0; try { wh = (act.warehouse(S) || {}).used || 0; } catch (e) { wh = 0; } return [ships ? plural(ships, 'ship') + ' in the hangar' : '', wh ? `${fmt(wh)} t in the warehouse` : ''].filter(Boolean).join(' and ') || 'the port itself'; }
  // Goal-panel rows for the things only the captain can settle.
  // The day (beat 1.9), from act.tale(S).day: the eve's countdown and the militia forming, then the
  // white hull's crossing (its own clock) and, once the fight is on, its hull.
  heldHTML(S, t) { return (t.notices || []).filter(n => n.ch === 2 && (n.state === 'served' || n.state === 'due')).slice(0, 2).map(n => `<button class="goal notice" data-act="map" data-tip="A world the Federation holds under a Notice (chapter two)"><div class="row"><b class="bad">Held: ${esc(n.world)}</b><span class="bad">${n.days > 0 ? plural(n.days, 'day') : n.left != null ? this.mmss(n.left) : 'today'}</span></div>${n.n ? `<div class="sub">${fmt(n.lifted || 0)} of ${fmt(n.n)} people lifted out</div>` : ''}</button>`).join(''); }
  dayNow(S) { const t = this.taleOf(S), d = t && t.day; return d && d.phase && !d.outcome ? d : null; }
  dayHTML(S, d) {
    if (!d) return '';
    const mil = d.militia && d.militia.of ? ` · militia ${d.militia.boats || 0} of ${d.militia.of}` : '', pike = d.pikeAlone ? ' · Pike goes in alone' : '';
    if (d.phase === 'eve') return `<button class="goal notice day" data-act="map" data-tip="The last day of the Notice. When it runs out, the white hull comes through the Far Gate."><div class="row"><b class="bad">The day</b><span class="bad">${this.mmss(d.countdown || 0)}</span></div><div class="sub">The eve of the Notice${mil}${pike}</div></button>`;
    const H = d.hull; if (!H) return '';
    const fight = d.fight === 'answering' || d.fight === 'breaking';
    return `<button class="goal notice day" data-act="map" data-tip="One white hull, from the Far Gate to the world under Notice. Eight minutes."><div class="row"><b class="bad">The white hull</b><span class="bad">${fight ? (d.fight === 'breaking' ? 'breaking' : 'answering') : this.mmss(H.eta != null ? H.eta : d.left || 0)}</span></div>
      ${fight ? `<div class="bar thin"><i style="width:${clamp(H.hp ?? 1, 0, 1) * 100}%;background:#e8eef8"></i></div>${this.whiteSh(S) != null ? `<div class="bar thin"><i style="width:${this.whiteSh(S) * 100}%;background:linear-gradient(90deg,#3a8dff,#7fe3ff)"></i></div>` : ''}<div class="sub">${this.whiteHp(S, H, true)}${mil}</div>` : `<div class="bar thin"><i style="width:${clamp(H.p || 0, 0, 1) * 100}%;background:linear-gradient(90deg,#9aa6ba,#ffffff)"></i></div><div class="sub">${H.moving === false ? 'Holding' : 'Crossing'} to ${esc((S.gal.systems[H.to] || {}).name || 'the world')}${mil}${pike}</div>`}</button>`;
  }
  // (R5-19) the white hull's shield beside its hull: in the fight it is the shield that moves, and regenerates
  whiteSh(S) { const e = (S.ents || []).find(x => x.owner === true && !x.dead); return e && e.shieldMax > 0 ? clamp(e.shield / e.shieldMax, 0, 1) : null; }
  whiteHp(S, H, cap) { const sh = this.whiteSh(S), h = Math.round(clamp(H.hp ?? 1, 0, 1) * 100); return `${sh != null ? `${cap ? 'Shield' : 'shield'} ${Math.round(sh * 100)}% · hull` : cap ? 'Hull' : 'hull'} ${h}%`; }
  dayLine(S, d) { if (!d) return ''; if (d.phase === 'eve') return `<span class="bad">The day: ${this.mmss(d.countdown || 0)}</span>`; const H = d.hull; if (!H) return ''; const fight = d.fight === 'answering' || d.fight === 'breaking'; return `<span class="bad">White hull: ${fight ? this.whiteHp(S, H) : this.mmss(H.eta != null ? H.eta : d.left || 0)}</span>`; }
  regNow(S) { const t = this.taleOf(S), r = t && t.regulation; return r && (r.planets || []).length ? r : null; }
  regOf(S, pl) { const r = this.regNow(S); return r && pl && r.planets.some(x => String(x) === String(pl.id)) ? r : null; }
  regWhy(r) { const w = (r.why || []).filter(Boolean); return `${r.label || 'Closed by regulation'}${w.length ? `: ${w.join(' and ')}` : ''}`; }
  // the chart's side panel: every port closed by regulation, the reason, and the fine for each
  regSide(S) { const r = this.regNow(S); if (!r) return ''; const ps = r.planets.map(id => { try { return planetById(S, id); } catch (e) { return null; } }).filter(Boolean);
    return `<div class="regside"><h3>Closed by regulation</h3><div class="sub">${esc(this.regWhy(r))}. A fine reopens one port.</div>${ps.slice(0, 8).map(p => `<div class="row" style="align-items:center;margin-top:4px"><span><b>${esc(p.name)}</b> <span class="dim">· ${esc((S.gal.systems[p.sys] || {}).name || '')}</span></span>${this.fineBtn(S, r, p.id)}</div>`).join('')}${ps.length > 8 ? `<div class="sub">and ${plural(ps.length - 8, 'more port')}</div>` : ''}</div>`; }
  regGoal(S) { const r = this.regNow(S); if (!r) return ''; return `<button class="goal notice" data-act="map" data-tip="${esc(this.regWhy(r))}. A fine reopens one port; pay it from the chart or the port."><div class="row"><b class="bad">Closed by regulation</b><span class="bad">${plural(r.planets.length, 'port')}</span></div><div class="sub">Fine to reopen one: ${fmt(r.fine || 0)}</div></button>`; }
  fineBtn(S, r, id) { return this.reasonBtn(`Pay the fine (${fmt(r.fine || 0)})`, 'taleFine', id, S.credits < (r.fine || 0) ? `Need ${fmt((r.fine || 0) - S.credits)} more` : '', 'gold'); }
  taleGoals(S) {
    const rv = this.revengeNow(S), rvh = rv && rv.name ? `<button class="goal notice" data-act="map" data-tip="Win the name back: find them and beat them."><div class="row"><b class="violet">Revenge: ${esc(rv.name)}</b></div><div class="sub">Last seen in ${esc(rv.sysName || (S.gal.systems[rv.sys] || {}).name || 'the Reach')}</div></button>` : '';
    const t = this.taleOf(S); if (!t || !t.active) return rvh; let h = rvh + this.dayHTML(S, this.dayNow(S)) + this.regGoal(S) + this.heldHTML(S, t);
    const hn = this.homeNoticeNow(S), pk = this.picketNow(S);
    if (hn) h += `<button class="goal notice" data-act="home" data-tip="A Notice on your own home pad. If the day comes and the pad is cleared, what is kept there is lost. Moving your home port before the date loses nothing."><div class="row"><b class="bad">Notice on your home port</b><span class="bad">${hn.days > 0 ? plural(hn.days, 'day') : 'today'}</span></div><div class="sub">At stake: ${esc(this.atStake(S))}. Move home before the date and nothing is lost.</div></button>`;
    if (pk) h += `<div class="goal notice" style="cursor:default"><div class="row"><b class="violet">${esc(pk.speaker.name)} is on the Far Gate</b></div><div class="sub">The Gate is yours to open: ${AI} will not fight a picket. Go there yourself${pk.toll ? `, and pay ${fmt(pk.toll)} or fight` : ' and deal with it'}.</div><button class="sm gold" data-act="taleGo" style="margin-top:4px">Set course for the Gate</button></div>`;
    else if (t.gateOpen && t.launch && !t.launch.ready) h += `<div class="goal notice" style="cursor:default"><div class="row"><b class="violet">The Far Gate is open to you</b></div><div class="sub">Cross when you are ready. You will be asked what to take across first.</div><button class="sm gold" data-act="rift" style="margin-top:4px">Open the Far Gate panel</button></div>`;
    return h;
  }
  talePicket(S) {
    const pk = this.picketNow(S); if (!pk) return ''; const s = S.gal.systems[pk.sys];
    return `<p class="violet" style="margin:0 0 8px"><b>${esc(pk.speaker.name)} is on the Far Gate${s ? ' at ' + esc(s.name) : ''}.</b> ${pk.state === 'fight' ? 'The fight is on.' : `The Gate is yours to open: ${AI} will not fight a picket, so this does not happen while you are away.`}${pk.toll ? ` The toll is ${fmt(pk.toll)} credits.` : ''} <button class="sm gold" data-act="taleGo">Set course for the Gate</button></p>`;
  }
  // What is wrong at home, at the top of the Home page.
  homeTroubles(S, h, ships, wh) {
    const t = this.taleOf(S); if (!t) return ''; const hn = this.homeNoticeNow(S), hm = t.home || {}; let o = '';
    if (hn) o += `<p class="bad" style="margin:0 0 8px;padding:8px 10px;border:1px solid rgba(255,122,106,.5);border-radius:8px"><b>A Notice has been served on this pad: ${hn.days > 0 ? plural(hn.days, 'day') + ' left' : 'it runs out today'}.</b> If the pad is cleared, what is kept here is lost: ${esc(this.atStake(S))}. Make another port your home before the date and everything moves with you. Standing over the pad on the day is the other way.</p>`;
    if (hm.lentTo) o += `<p class="sub" style="margin:0 0 8px">This port is lent to ${hm.lentTo === 'militia' ? 'the militia' : esc(hm.lentTo)}: they hold the keys while you are in this Reach.</p>`;
    if (hm.licence && hm.licence !== 'good') o += `<p class="bad" style="margin:0 0 8px">Your licence here is ${esc(hm.licence)}. That is why docking at home now costs a fee; the berth, fuel and repairs are no longer free.</p>`;
    return o;
  }
  // Per stored ship: the lift, the Second Keel, and moving fittings to and from the ship you fly.
  hangarExtras(S, sh, here) {
    const t = this.taleOf(S), sid = String(sh.id), L = t && t.lift, n = this.noticeNow(S); let o = '';
    const onLift = !!(L && (L.ships || []).includes(sh.id));
    if ((L && ['kit', 'fares', 'stores'].includes(L.kind) && n) || onLift) o += `<button class="sm ${onLift ? 'on' : ''}" data-act="shipLift" data-v="${esc(sid)}" data-x="${onLift ? '0' : '1'}">${onLift ? 'Evacuating: call back' : `Help evacuate ${esc((n || {}).world || 'the world')}`}</button>`;
    let keel = false; try { keel = !!SIM.legacyLv(S, 'tender'); } catch (e) { keel = false; }
    if (keel) o += `<button class="sm ${S.carryId === sh.id ? 'on' : ''}" data-act="shipCarry" data-v="${esc(sid)}" data-tip="Second Keel: one stored ship comes through the Gate with you">${S.carryId === sh.id ? 'Comes through the Gate with you' : 'Bring through the Gate'}</button>`;
    o += `<button class="sm ${this.fitOpen === sid ? 'on' : ''}" data-act="shipFit" data-v="${esc(sid)}">Fittings</button>`;
    let list = '';
    if (this.fitOpen === sid) { const nm = (k) => esc((OUTFITS[k] || {}).name || k), mine = S.ship.outfits.filter(k => k !== 'pod'), hers = (sh.outfits || []).filter(k => k !== 'pod');
      list = `<div class="fitl"><div><small>On the ${esc(sh.name || 'stored ship')}</small>${hers.length ? hers.map(k => `<button class="sm" data-act="fitMove" data-v="${esc(sid)}>flagship" data-x="${esc(k)}">${nm(k)} → your ship</button>`).join('') : '<span class="sub">Nothing fitted.</span>'}</div><div><small>On the ship you fly</small>${mine.length ? mine.map(k => `<button class="sm" data-act="fitMove" data-v="flagship>${esc(sid)}" data-x="${esc(k)}">${nm(k)} → ${esc(sh.name || 'her')}</button>`).join('') : '<span class="sub">Nothing fitted.</span>'}</div>${here ? '' : '<span class="sub">Fittings can be moved when you are docked at home.</span>'}</div>`; }
    return `<div class="jobs">${o}</div>${list}`;
  }
  taleFx2(S, f) {
    const t = f.type, name = (id) => (S.gal.systems[id] || {}).name || '';
    if (t === 'notice' && f.pad) this.quiet(`A Notice has been served on your home port, ${f.world}. If the pad is cleared, the ships and cargo kept there are lost. Moving your home before the date loses nothing.`, 'Notice on your home', 11000);
    else if (t === 'homeLost') { const lost = f.lost || []; this.quiet(`Your home port has been cleared.${lost.length ? ` Lost with it: ${lost.join(', ')}.` : ' No ships were lost.'}${f.toName ? ` Your home is now ${f.toName}.` : ''}`, 'Home port lost', 12000); if (!this.titleOn) this.toast({ small: 'Home port lost', title: lost.length ? `${plural(lost.length, 'ship')} lost with the pad` : 'The pad was cleared', sub: `${lost.length ? esc(lost.join(', ')) + '. ' : ''}${f.toName ? `Your home is now ${esc(f.toName)}.` : ''}`, life: 20000, act: 'home' }); this.homeMemo = null; }
    else if (t === 'revolt') this.quiet(`The Colonies have risen. The Federation holds ${(f.systems || []).map(name).filter(Boolean).join(' and ') || 'two border systems'}.`, 'News', 9000);
    else if (t === 'stripe' && f.on) this.quiet('You have taken the Owners\' stripe. Held and cleared ground is open to you, and no white hull comes for you or your home.', 'The stripe', 9000);
    else if (t === 'noticeWithdrawn') this.quiet(`The Notice on ${f.pad ? 'your home port' : f.world} has been withdrawn.`, 'Notice', 8000);
    else if (t === 'picket') this.quiet(`${(f.speaker && f.speaker.name) || 'A picket'} has taken station on the Far Gate at ${name(f.sys)}. Nothing goes up until that is settled, and ${AI} will not settle it for you.`, 'The Far Gate', 10000);
    else if (t === 'picketEnd') this.quiet(`The picket on the Far Gate is gone${f.how === 'paid' || f.how === 'pay' ? ': the toll was paid' : f.how ? ': ' + String(f.how) : ''}. The Gate is open to you. When you are ready, open the Far Gate panel and press and hold Cross.`, 'The Far Gate', 10000);
    else if (t === 'launchReady') { this.helmMsg('The launch is packed. Crossing the Gate.', 'info'); this.launchGo = performance.now() + 1500; }
    if (t === 'revolt' || t === 'stripe' || t === 'picket' || t === 'picketEnd' || t === 'homeLost' || t === 'noticeWithdrawn' || t === 'launchReady') { this.taleMemo = null; this.mapSig = null; this.cache.ship = null; }
  }
  // ---- Round eight: the peoples, pirate classes, gear that is not guns, nests.
  peopleName(sp) { const d = sp && LORE.SPECIES ? LORE.SPECIES[sp] : null; return d ? d.name : ''; }
  // The people a speaker belongs to: the sim's word first, then the painting's.
  speciesFor(who, h) { const sp = (h && ((h.speaker && h.speaker.species) || h.species)) || (who && who.species) || null; return sp && sp !== 'human' ? this.peopleName(sp) || this.speciesOf(who) : sp === 'human' ? '' : this.speciesOf(who); }
  // What a hail is offering, in one plain line under the words.
  hailFacts(S, h) {
    const g = h.gift, pl = (id) => { try { return id != null ? planetById(S, id).name : ''; } catch (e) { return ''; } };
    if (h.kind === 'thanks' && g && g.kind === 'job') return `A job in thanks: ${g.job === 'escort' ? 'fly escort for them' : 'carry their cargo'}${g.planet != null ? ' to ' + pl(g.planet) : ''}${g.pay ? `, pays ${fmt(g.pay)} credits` : ''}. Declining costs nothing.`;
    if (h.kind === 'thanks' && h.thanks === 'friend') return 'They will remember this, and owe you a favour.';
    if (h.kind === 'buyoff') return { leave: `For ${fmt(h.cost || 0)} credits they break off and leave you alone.`, turn: `For ${fmt(h.cost || 0)} credits this ship changes sides and fights for you until the fight is over.`, sellout: `For ${fmt(h.cost || 0)} credits their crew gives up their own captain: the lead ship is left without support.` }[h.deal] || '';
    if (h.kind === 'surrender' && h.raid) { const gs = Object.entries(h.offer || {}).filter(([, n]) => n > 0).map(([k, n]) => `${fmt(n)} t of ${this.commName(k)}`).join(', '), g = GOVS[h.gov] || GOVS.none; return `On offer: ${gs || fmt(h.tons || 0) + ' t'}${h.cash ? `, and ${fmt(h.cash)} credits from her strongbox` : ''}. Taking it is a crime with the ${g.short}: your standing there falls and a bounty goes on your head.`; }
    if (h.kind === 'raise') return `Pay and your escort stays, at a higher daily fee. Refuse and they may leave before the fight.`;
    if (h.kind === 'taunt') return { pack: 'A pack is hunting you. They run down anything that flees: stand, or reach a port.', strip: 'They strip plating and bay fittings from a beaten ship, not cargo.', nest: 'They disable the biggest ship and tow it to a nest. Break free before it gets there.', shock: 'A startled Oolan ship shocks yours dead in space for a few seconds.', swarm: 'Many small ships. Each dies to a touch: flak, drones or an EMP clear them.' }[h.what] || '';
    return '';
  }
  // The target panel: what kind of ship this is and what it is about to do.
  classLines(S, t) {
    let c = null; try { c = t.cls && act.classInfo ? act.classInfo(t.cls) : null; } catch (e) { c = null; }
    const sp = this.peopleName(t.species), g = this.grap && this.grap.by === t && this.grap.until > S.t ? Math.ceil(this.grap.until - S.t) : 0;
    const flags = [t.mean ? '<span class="tag warn" data-tip="A crew with a name for cruelty: no quarter given">mean</span>' : '', t.jam ? '<span class="tag warn">holds your drive: kill it first</span>' : '', t.boarder ? `<span class="tag warn">boarder${g ? `: grapples in ${g} s` : ': keep your distance'}</span>` : '',
      t.carrier ? '<span class="tag goldt">carrier: launches small craft</span>' : '', t.scout ? '<span class="tag warn">scout: its pack is coming</span>' : '', t.moult ? '<span class="tag">moulting: soft, and avoids a fight</span>' : '', t.hive ? '<span class="tag goldt">hive ship: the swarm follows it</span>' : ''].filter(Boolean);
    return `${c || sp ? `<div class="sub" style="margin-top:3px">${c ? `<b style="color:var(--ink)">${esc(t.clsName || c.name)}</b>${sp && sp !== 'Human' ? ' · ' + esc(sp) : ''}: ${esc(c.tell || '')}` : esc(sp)}</div>` : ''}${flags.length ? `<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px">${flags.join('')}</div>` : ''}`;
  }
  // Once ever per class and per people: what it does and the counter.
  teach(S, t) {
    if (!t || this.titleOn || t.team !== 'pirate' && !t.species) return; const T = this.prefs.taught || (this.prefs.taught = {});
    if (t.cls && !T['c:' + t.cls]) { let c = null; try { c = act.classInfo(t.cls); } catch (e) { c = null; } if (c && c.tell && c.power != null) { T['c:' + t.cls] = 1; this.savePrefs(); this.toast({ small: 'A new kind of pirate ship', title: t.clsName || c.name, sub: esc(c.tell), life: 12000 }); return; } }
    const sp = t.species; if (sp && sp !== 'human' && t.team === 'pirate' && !T['s:' + sp] && LORE.SPECIES && LORE.SPECIES[sp]) { T['s:' + sp] = 1; this.savePrefs(); this.toast({ small: `The ${LORE.SPECIES[sp].name}`, title: `${LORE.SPECIES[sp].name} pirates`, sub: esc(LORE.SPECIES[sp].blurb) + ' <u>Peoples</u>', life: 14000, act: 'peoples' }); }
  }
  // What is being done to us, with what to do about it.
  plightTag(S) {
    const sh = S.ship, now = S.t;
    if (S.towed) return 'Under tow to a nest: break free or lose a fitting';
    if (S.deadSpace && S.deadSpace.until > now) return `Dead in space for ${Math.ceil(S.deadSpace.until - now)} s: engines out`;
    if (this.grap && this.grap.target === sh && this.grap.until > now && this.grap.by && !this.grap.by.dead) return `Being boarded in ${Math.ceil(this.grap.until - now)} s: pull away or kill the boarder`;
    if (S.boarding) { const b = S.boarding; return `Boarding: ${Math.round(clamp(b.t / Math.max(1, b.total), 0, 1) * 100)}%: stay alongside`; }
    if (S.packDue && S.packDue.sys === S.sysId && S.packDue.t > now) return `A scout has seen you: its pack arrives in about ${Math.ceil(S.packDue.t - now)} s`;
    if (this.minesAt && this.minesAt.sys === S.sysId && this.minesAt.until > performance.now()) return `Minefield at the jump point: ${plural(this.minesAt.n || 0, 'mine')}`;
    return '';
  }
  // Gear that is not guns: counts and cooldowns on the ship card, with the helm keys.
  gearLine(S) {
    let g = null; try { g = act.gearInfo ? act.gearInfo(S) : null; } catch (e) { g = null; } if (!g) return '';
    const k = (key) => (this.touch ? '' : ` <kbd>${key}</kbd>`), parts = [];
    if (g.emp) parts.push(`<span class="${g.emp.ready ? 'good' : 'dim'}" data-tip="An EMP burst knocks out small craft and stuns ships near you. At the helm: E">EMP ${g.emp.ready ? 'ready' : Math.ceil(g.emp.left) + ' s'}${k('E')}</span>`);
    if (g.mines) parts.push(`<span data-tip="Mines are laid behind the ship and hit whoever follows. At the helm: X">Mines ${g.mines.ammo}/${g.mines.max}${k('X')}</span>`);
    if (g.drones) parts.push(`<span data-tip="Drones fly out and fight beside you. At the helm: Q launches or recalls them">Drones ${g.drones.out} out, ${g.drones.aboard} aboard${k('Q')}</span>`);
    if (g.torpedoes) parts.push(`<span data-tip="Torpedoes are fired by their own mount; they reload in port">Torpedoes ${g.torpedoes.ammo}/${g.torpedoes.max}</span>`);
    if (g.plate > 0) parts.push(`<span class="bad" data-tip="Salvagers stripped hull plating. The hull holds less until it is replaced, which any port does.">Plating: ${Math.round(g.plate * 100)}% missing, replaced at any port</span>`);
    return parts.length ? `<div class="gear">${parts.join('')}</div>` : '';
  }
  useGear(what) {
    const S = this.S; let ok = false, why = '';
    try { if (what === 'emp') { ok = act.fireEmp(S); why = 'The EMP is not ready'; } else if (what === 'mine') { ok = act.layMine(S); why = 'No mines left'; } else if (what === 'drones') { const out = S.ents.some(e => e.drone && e.owner === S.ship && !e.dead && !e.recall); ok = act.drones(S, !out); why = out ? '' : 'No drones aboard'; if (ok) this.helmMsg(out ? 'Drones recalled.' : 'Drones away.', 'info'); } } catch (e) { ok = false; }
    if (!ok && why) this.helmMsg(why + '.');
  }
  hasGear(S) { try { const g = act.gearInfo ? act.gearInfo(S) : null; return g ? { emp: !!g.emp, mine: !!g.mines, drones: !!g.drones } : {}; } catch (e) { return {}; } }
  r8Fx(S, f) {
    if (f.type === 'grapple') this.grap = { by: f.by, target: f.target, until: S.t + (f.t || 6) };
    else if (f.type === 'minefield') { this.minesAt = { sys: S.sysId, n: f.n, until: performance.now() + 45000 }; if (!this.titleOn && f.team !== 'player') this.helmMsg(`Minefield at the jump point: ${plural(f.n || 0, 'mine')}. Go round, or let it clear.`); }
    else if (f.type === 'field') { this.mapSig = null; if (!this.titleOn && (this.prefs.fieldSeen || 0) < 2) { this.prefs.fieldSeen = (this.prefs.fieldSeen || 0) + 1; this.savePrefs(); this.helmMsg('Asteroid field. The big rocks are solid: they stop shots and beams, and ships fly round them. A ship with its shields down can hide behind one. So can the ship hunting you.', 'info'); } }
    else if (f.type === 'nest') { this.mapSig = null; if (f.found && !this.titleOn) this.helmMsg(`A Sirren nest is in this system. It is on the chart.`, 'info'); }
  }
  // how Teller is flying this fight, in a few words (the flagship's style and what it is doing this moment)
  flyWords(S) { const sh = S.ship, now = { 'take-cover': 'Taking cover behind a rock', breakoff: 'Breaking off to recharge', evade: 'Dodging a missile' }[sh.intent]; return now || { interceptor: 'Making firing passes', brawler: 'Circling for her tail', ace: 'Passing, then turning to fire', sniper: 'Standing off at range', gunner: 'Holding her nose on', capital: 'Bearing, then broadsides' }[sh.style] || ''; }
  fieldAt(S, sys) { try { return !!(sys && sys.known && act.fieldInfo && act.fieldInfo(S, sys.id).field); } catch (e) { return false; } }
  nestWords(n) { if (!n) return ''; return `A Sirren nest: ${plural(n.hulks || 0, 'hulk')}${n.hoard ? `, a hoard worth about ${fmt(n.hoard)} credits` : ''}${n.raided ? ', already raided' : n.hulks || n.hoard ? ': it can be raided' : ''}.`; }
  // Record: who owes you, who thanked you, and the pirates met by class and people.
  deedsExtra(S) {
    const st = S.stats || {}, fr = (S.friends || []).filter(f => f && f.owes), th = st.thanks || {}, nTh = Object.values(th).reduce((a, b) => a + (+b || 0), 0);
    const cname = (id) => { try { const c = act.classInfo(id); return c ? c.name : id; } catch (e) { return id; } }, list = (o, nm) => Object.entries(o || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${esc(nm(k))} ${fmt(n)}`).join(' · ');
    const pn = (k) => this.peopleName(k) || k, rows = [];
    if (fr.length) rows.push(`<p><b>Owe you a favour:</b> ${fr.slice(0, 8).map(f => esc(f.name || 'a captain') + (f.owes > 1 ? ` (${f.owes})` : '')).join(', ')}.</p>`);
    if (nTh) rows.push(`<p><b>Thanked you:</b> ${plural(nTh, 'time')}${Object.keys(th).length ? ` (${Object.entries(th).filter(([, n]) => n > 0).map(([k, n]) => `${esc({ gift: 'a gift', job: 'a job', friend: 'a friend made', tip: 'a tip' }[k] || k)} ${n}`).join(', ')})` : ''}.</p>`);
    if (list(st.cls, cname)) rows.push(`<p><b>Pirates beaten, by class:</b> ${list(st.cls, cname)}.</p>`);
    if (list(st.beatCls, cname)) rows.push(`<p><b>Beaten by, by class:</b> ${list(st.beatCls, cname)}.</p>`);
    if (list(st.beatBy, pn)) rows.push(`<p><b>Beaten by, by people:</b> ${list(st.beatBy, pn)}.</p>`);
    if (list(st.metBy, pn)) rows.push(`<p><b>Met, by people:</b> ${list(st.metBy, pn)}.</p>`);
    return rows.length ? `<h3 style="margin-top:16px">Friends and enemies</h3><div class="dim" style="font-size:13.5px">${rows.join('')}</div>` : '';
  }
  // The seven peoples: a face, what they want, how they fight.
  peoplesPage(S) {
    const SP = LORE.SPECIES || {}, F = this.faces || {}, pick = (sp) => { const m = F.species || {}; return Object.keys(m).find(k => m[k] === sp && /pir|pirate/.test(k)) || Object.keys(m).find(k => m[k] === sp) || null; };
    return `${this.tableHTML(S)}<h3 style="margin-top:14px">The peoples of the Reach</h3><div class="castl">${Object.keys(SP).map(sp => { let info = null; try { info = act.speciesInfo ? act.speciesInfo(sp) : null; } catch (e) { info = null; } const key = pick(sp);
      return `<div class="castrow">${key ? `<span class="face md"><img src="art/portraits/${key}.webp" alt="" loading="lazy" onerror="if(this.dataset.png)this.remove();else{this.dataset.png=1;this.src=this.src.replace(/\\.webp$/,'.png')}"></span>` : this.face({ name: SP[sp].name }, 'md')}<div><b>${esc(SP[sp].name)}</b> <span class="faint" style="font-size:12px">${esc(SP[sp].others || '')}</span><div class="sub">${esc(SP[sp].blurb || '')}</div>${(() => { const g = Object.keys(GOVS).find(k => GOVS[k].people === sp); if (!g) return ''; const t = this.titleOf(S, g), rn = this.renownOf(S, g); const bits = [t && t.title ? `${esc(GOVS[g].short)} call you <b>${esc(t.title)}</b>${t.stipend ? ` (${fmt(t.stipend)} a day)` : ''}` : t && t.names ? `${esc(GOVS[g].short)}: no title yet (first: ${esc(t.names[0])})` : '', rn ? `your name there: ${esc(rn.word || '')}${rn.mood ? `, ${esc(rn.mood)}` : ''}` : ''].filter(Boolean); return bits.length ? `<div class="sub nat">${bits.join(' · ')}</div>` : ''; })()}</div></div>`; }).join('')}</div>`;
  }
  // ------------------------------------------------------------ the save: export and import (itch's iframe keeps it only in this browser)
  // The same serialiser as the autosave (hooks.saveData / checkSave / loadSave in main.js). A file to download, and a compact code
  // (FGR1. + deflate + base64url; FGR0. plain base64 where the browser cannot compress); import takes either, or the raw JSON.
  saveHTML() {
    const B = this.saveBox || {}, st = B.status ? `<p class="sub savest ${B.bad ? 'bad' : ''}">${esc(B.status)}</p>` : '';
    const head = `<h3 style="margin-top:16px">Your save</h3><p class="sub">Saved in this browser every few seconds. <b>Clearing site data erases your captain</b>: export a copy to keep it safe, or to move it to another browser.</p>`;
    if (B.mode === 'export') return `${head}<p class="sub">${B.file ? 'A save file was downloaded. ' : ''}Your save code${B.copied ? ' is on the clipboard' : ''}: keep it somewhere safe.</p><textarea id="savecode" class="savecode" readonly rows="3">${esc(B.code || '')}</textarea>${st}<div class="row" style="justify-content:flex-end;gap:6px"><button class="sm" data-act="saveCopy">Copy the code</button><button class="sm" data-act="saveCancel">Done</button></div>`;
    if (B.mode === 'import') return `${head}<p class="sub">Choose a save file, or paste a save code below.</p><input type="file" id="savefile" accept=".json,.txt,application/json,text/plain" class="savefile"><textarea id="savecode" class="savecode" rows="3" placeholder="Paste a save code here">${esc(B.code || '')}</textarea>${st}
      ${B.ok ? `<div class="confirm" style="margin-top:6px"><span>${esc(B.ok)} <b>It replaces the captain you have now.</b></span><span><button class="sm danger" data-act="saveLoad">Replace my captain</button> <button class="sm" data-act="saveCancel">Keep mine</button></span></div>` : `<div class="row" style="justify-content:flex-end;gap:6px"><button class="sm" data-act="saveCancel">Cancel</button><button class="sm gold" data-act="saveCheck">Check the save</button></div>`}`;
    return `${head}${st}<div class="row" style="justify-content:flex-start;gap:6px;flex-wrap:wrap"><button class="sm gold" data-act="saveExport">Export save</button><button class="sm" data-act="saveImport">Import save</button></div>`;
  }
  async saveEncode(json) {
    const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
    const raw = new TextEncoder().encode(json);
    try { if (typeof CompressionStream === 'function') { const cs = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw')); return 'FGR1.' + b64(new Uint8Array(await new Response(cs).arrayBuffer())); } } catch (e) { /* no compression here */ }
    return 'FGR0.' + b64(raw);
  }
  async saveDecode(text) {
    const bad = (m) => Object.assign(new Error(m), { mine: true }), t = String(text || '').trim(); if (!t) throw bad('Nothing to read: paste a save code, or choose a save file.');
    if (t[0] === '{') return JSON.parse(t);
    const m = /^FGR([01])\.([A-Za-z0-9_-]+)$/.exec(t.replace(/\s+/g, '')); if (!m) throw bad('That is not a Far Gate Rising save code or file.');
    const bin = atob(m[2].replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((m[2].length + 3) % 4)), bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    let out = bytes; if (m[1] === '1') { if (typeof DecompressionStream !== 'function') throw bad('This browser cannot read a compressed save code; use the save file instead.'); out = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }
    return JSON.parse(new TextDecoder().decode(out));
  }
  async saveExport() {
    const h = this.hooks; if (!h.saveData) return; let data = null; try { if (h.save) h.save(); data = h.saveData(); } catch (e) { data = null; }
    if (!data) { this.saveBox = { status: 'The save could not be read just now.', bad: true }; this.renderHelp(); return; }
    const json = JSON.stringify(data), code = await this.saveEncode(json), S = this.S, B = this.saveBox = { mode: 'export', code };
    try { const a = document.createElement('a'), url = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.href = url; a.download = `far-gate-rising-${(this.shipName(S) || 'captain').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}-day${Math.floor(S.day || 0)}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); B.file = true; } catch (e) { B.file = false; }
    try { await navigator.clipboard.writeText(code); B.copied = true; } catch (e) { B.copied = false; }
    B.status = `${fmt(code.length)} characters${B.copied ? '' : '. Select it and copy it by hand'}.`; this.renderHelp();
  }
  async saveCopy() { const B = this.saveBox; if (!B || !B.code) return; try { await navigator.clipboard.writeText(B.code); B.copied = true; B.status = 'Copied.'; } catch (e) { const el = $('savecode'); if (el) { el.focus(); el.select(); } B.status = 'Selected: copy it with your keyboard or the menu.'; } this.renderHelp(); }
  async saveCheck(text) {
    const B = this.saveBox = { mode: 'import', code: text }; let data = null;
    try { data = await this.saveDecode(text); } catch (e) { B.status = e && e.mine ? e.message : 'That save could not be read: it may be cut short. Copy the whole code.'; B.bad = true; this.renderHelp(); return; }
    let r = null; try { r = this.hooks.checkSave ? this.hooks.checkSave(data) : null; } catch (e) { r = null; }
    if (!r || !r.ok) { B.status = (r && r.why) || 'That save does not load.'; B.bad = true; this.renderHelp(); return; }
    B.data = data; B.ok = `This save: ${r.ship}${r.name ? `, the ${r.name}` : ''}, ${fmt(r.credits)} credits, day ${r.day}, galaxy ${r.galaxy}${r.saved ? `, saved ${new Date(r.saved).toLocaleString()}` : ''}.`; B.status = ''; this.renderHelp();
  }
  saveLoad() { const B = this.saveBox; if (!B || !B.data || !this.hooks.loadSave) return; try { this.hooks.loadSave(B.data); } catch (e) { B.status = 'The save could not be written.'; B.bad = true; B.ok = null; this.renderHelp(); } }
  saveBind() {
    const f = $('savefile'); if (!f || f.dataset.bound) return; f.dataset.bound = '1';
    f.addEventListener('change', () => { const file = f.files && f.files[0]; if (!file) return; if (file.size > 4e6) { this.saveBox = { mode: 'import', status: 'That file is too big to be a save.', bad: true }; this.renderHelp(); return; } file.text().then(t => this.saveCheck(t)).catch(() => { this.saveBox = { mode: 'import', status: 'That file could not be read.', bad: true }; this.renderHelp(); }); });
  }
  // The welcome report: the chapter waits while the captain is away (the sim's word when it gives one).
  storyWaitHTML(S, r, a, sum) {
    const w = [sum && sum.storyWaits, a && a.storyWaits, r && r.storyWaits].find(x => x !== undefined && x !== null);
    if (w === false) return '';
    const said = typeof w === 'string' ? w : w && typeof w === 'object' ? (w.text || w.reason || '') : '';
    if (said) return `<p class="storyw">${esc(said)}</p>`;
    const tl = this.taleOf(S), sl = (() => { try { return this.storyLine(S); } catch (e) { return null; } })();
    if (w == null && !(tl && tl.active)) return '';
    const ch = sl && sl.plain ? sl.plain : sl && sl.main ? String(sl.main).replace(/<[^>]+>/g, '') : 'The chapter';
    return `<p class="storyw"><b>${esc(ch)} waits for you.</b> The story moves only while the game is open.</p>`;
  }
  // ------------------------------------------------------------ round 28: sim round fourteen (offline, prestige, sinks, the Book, titans' odds, new fx)
  listWords(a) { a = (a || []).filter(Boolean); return a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  legacyPartsHTML(S) {
    let L = null; try { L = act.legacyPreview ? act.legacyPreview(S) : null; } catch (e) { L = null; } if (!L || !L.parts) return '';
    const amt = (p) => p.id === 'credits' || p.id === 'ships' ? fmt(p.amount) : p.id === 'flagship' ? '' : p.id === 'galaxy' ? `galaxy ${p.amount}` : fmt(p.amount);
    const rows = L.parts.map(p => `<span class="${p.stars > 0 ? '' : 'faint'}">${esc(p.label)}${amt(p) ? ` <small class="faint">${esc(amt(p))}</small>` : ''}</span><b class="${p.stars > 0 ? 'violet' : 'faint'}">${p.stars > 0 ? '+★ ' + (Math.round(p.stars * 10) / 10) : '–'}</b>`).join('');
    return `<div class="rcard lparts"><h4>What the stars are made of</h4><div class="proj">${rows}<span><b>Crossing now</b> <small class="faint">${L.sum} counted, whole stars only</small></span><b class="violet">+★ ${fmt(L.total)}</b></div>
      ${L.next && L.next.credits > 0 ? `<p class="sub" style="margin:8px 0 0">The next star at <b class="gold">${fmt(L.next.credits)}</b> more credits earned in this galaxy.</p>` : ''}</div>`;
  }
  bookOrderHTML(S, seg) {
    const B = D.BOOK && D.BOOK.branches; if (!B) return '';
    const v = (S.standing && S.standing.book) || 'none', opts = [['none', 'Nothing'], ...Object.entries(B), ['ship', 'Ship stats']];
    const desc = v === 'none' ? `${AI} learns nothing on its own: skill points wait for you.` : v === 'ship' ? `${AI} spends skill points on the skills that add to the ship's stats (cargo, shield, hull, speed, damage), never a keystone.` : `${AI} spends skill points down the ${B[v]} branch as they come, never a keystone: those stay yours.`;
    return `<div class="sosec"><h3>The Captain's Book</h3><div class="solab">Captain's Book: ${AI} learns …</div>${seg({ path: 'book', value: v }, opts)}<p>${esc(desc)}</p></div>`;
  }
  yardMarksHTML(S) {
    let Y = null; try { Y = act.yardWork ? act.yardWork(S) : null; } catch (e) { Y = null; } if (!Y || !Y.works) return '';
    const yard = S.mode === 'docked' && S.dockedAt && S.dockedAt.services && S.dockedAt.services.ship;
    return Y.works.filter(w => w.done && w.next).map(w => { const nx = w.next, short = S.credits < nx.cost, why = !yard ? 'Only at a shipyard' : short ? `${fmt(nx.cost - S.credits)} more needed` : '';
      return `<div class="upc ${why ? '' : 'can'} yardmk"><div class="pic"><span>⚒</span></div><div class="bd"><div class="row"><b>${esc(nx.name)}</b><span class="tag">Mk ${w.mk} → ${w.mk + 1}</span></div><div class="what">${esc(w.name)}, next level: ${esc(nx.desc || '')}. Replaces the current level and stays with this ship.</div>
        <div class="row ft"><span class="sub">${esc(why)}${why ? ` · price ${fmt(nx.cost)}` : ''}</span><span class="act">${why ? '' : `<button class="gold upbuy" data-act="yardNext" data-v="${esc(nx.id)}">Buy · ${fmt(nx.cost)}</button>`}</span></div></div></div>`; }).join('');
  }
  // the ladder held by a nation's standing (sim round fourteen: doing 'standing', or 'sink' while it buys work meanwhile). (g.standing means a standing goal, not this.)
  atWall(g) { return !!(g && ((g.ladder && (g.ladder.doing === 'standing' || g.ladder.doing === 'sink')) || (g.step && /^rep:/.test(g.step.key || '')))); }
  wallWords(S, g) { const st = (g && g.step) || {}, need = st.need != null ? st.need : (D.GOALS || {}).leviathanRep || 10, have = st.have != null ? st.have : Math.round((S.rep && S.rep.aur) || 0); return `Aurelian standing (you ${Math.round(have)} / ${need})`; }
  standingHowHTML(S, g) {
    if (!this.atWall(g)) return '';
    const h = (g.step && g.step.how) || this.pcall('standingHow', 'aur'); if (!h || !h.text) return '';
    return `<div class="sub howst" data-tip="${esc(h.text)}">How: ${esc(h.port ? `work in ${(GOVS[h.gov] || {}).short || 'their'} space; nearest ${h.port}, ${plural(h.jumps || 0, 'jump')}` : h.text)}${h.rate ? ` · lately +${h.rate} an hour` : ''}</div>`;
  }
  storyWaitGoal(S) {
    const w = this.pcall('storyWaits'); if (!w || w.reason !== 'card') return '';
    return `<div class="goal one storyw" data-tip="${esc(w.text || '')}"><span class="dim">Story</span><b class="violet">A story choice is waiting</b></div>`;
  }
  titanOddsHTML(S, t) {
    if (!t || !(t.titan || t.titanRec)) return ''; let T = null; try { T = (act.titans ? act.titans(S) : []).find(x => x.ent === t.id); } catch (e) { T = null; } if (!T || T.odds == null) return '';
    const w = T.odds >= 1.25 ? ['favoured', 'good'] : T.odds <= 0.8 ? ['outmatched', 'bad'] : ['even', 'gold'];
    return `<div class="row" data-tip="Above 1 favours you; 1 is an even fight. Exact: ${T.oddsRaw}"><span class="dim">Odds</span><span class="${w[1]}">${w[0]} · ${Math.round((T.win || 0) * 100)}% to win</span></div>`;
  }
  r14Fx(S) {
    if (this.titleOn) return;
    for (const f of S.fx) {
      if (f.type === 'firstBlood' && f.phase === 'arrive') { const nm = f.e ? (f.e.name || this.entName(f.e)) : 'A fast crew'; this.toast({ small: 'Danger', title: `${nm} is coming for you`, sub: 'A fast crew that holds the drive and hits hard. Fight her near a port, or run for one: she breaks off when she is hurt.', em: '⚠', cls: 'violet', life: 9000, soon: true }); }
      else if (f.type === 'firstBlood' && f.phase === 'killed') this.helmMsg(`${esc(TheName(f.e ? (f.e.name || this.entName(f.e)) : 'the fast crew'))} is destroyed: double her bounty.`, 'info');
      else if (f.type === 'hailReopened') this.helmMsg('The call comes back now you are aboard. Answer it when you are ready.', 'info');
      else if (f.type === 'canFull' && S.manual && performance.now() - (this.canFullAt || 0) > 8000) { this.canFullAt = performance.now(); const c = f.can || {}; this.helmMsg(`Hold full: ${c.tons ? fmt(c.tons) + ' t of ' : ''}${esc(c.goods ? this.commName(c.goods) : 'cargo')} drifts past. Sell or jettison to make room.`); }
      else if (f.type === 'job' && f.what === 'failed' && f.taken) this.helmMsg('Another ship made the kill first: the warrant is closed, and its money is theirs.', 'info');
    }
  }
  // ------------------------------------------------------------ the pirate path, canisters, plunder (docs/PIRACY.md)
  // All read through act.pirate / act.cans / act.kit / act.demand and the fx; no new cards: toasts, log lines, HUD rows.
  pirOf(S) { try { return act.pirate ? act.pirate(S) : null; } catch (e) { return null; } }
  commName(id) { return (COMMODITIES.find(c => c.id === id) || {}).name || id; }
  entName(e) { return (e && (e.name || ((e.rank || '') + ((SHIPS[e.type] || {}).name || '')))) || 'the ship'; }
  // A merchant the captain could hail with a demand (the sim's isPrey has the last word): { t, why } or null.
  markOf(S, t) {
    if (!act.demand || !t || t.dead || t.disabled || S.mode !== 'space' || t === S.ship) return null;
    if (t.role !== 'trader' || t.team === 'pirate' || t.team === 'owner' || t.owner || t.escort || t.convoy || t.mine || t.hulk || t.captured || t.drone) return null;
    const seek = PIRACY.seek || 2600;
    const why = t.raidV || t.yielded || t.robbedBy || t.dumped ? 'already hailed' : t.mission || t.friend || t.saved || t.distress || t.rescue || t.stranded ? 'she is under your protection' : dist(t, S.ship) > seek ? `close to ${fmt(seek)}` : '';
    return { t, why };
  }
  demandHTML(S, t) {
    const mk = this.markOf(S, t); if (!mk) return '';
    const g = GOVS[t.gov] || GOVS.none;
    return `${this.touch ? '' : `<button class="sm ${mk.why ? '' : 'danger'}" style="margin-top:6px;width:100%" data-act="demand" ${mk.why ? 'disabled' : ''}>Demand cargo${mk.why ? ` · ${esc(mk.why)}` : ' <kbd>T</kbd>'}</button>`}${mk.why ? '' : `<div class="sub dmw" style="margin-top:3px">A crime with the ${esc(g.short)}: your standing falls and a bounty goes on your head.</div>`}`;
  }
  demandSel() {
    const S = this.S, t = S.sel && !S.sel.dead ? S.sel : null, mk = this.markOf(S, t);
    if (S.mode !== 'space') return;
    if (!mk) { this.helmMsg('Select a merchant first: click or tap her ship.', 'info'); return; }
    if (!S.manual) { this.helmMsg(`${AI_CAP} robs nobody on its own unless the standing orders say so. Take the helm (<kbd>H</kbd>) to demand her cargo yourself.`, 'info'); return; }
    const nm = esc(TheName(this.entName(t))), g = GOVS[t.gov] || GOVS.none;
    if (mk.why) { this.helmMsg(`${nm}: ${esc(mk.why)}.`, 'info'); return; }
    let r = null; try { r = act.demand(S, t.id); } catch (e) { r = null; }
    if (r === 'yield') { const h = S.hail && S.hail.raid && S.hail.ent === t ? S.hail : null; this.helmMsg(h ? `${nm} heaves to and offers ${fmt(h.tons || 0)} t${h.cash ? ` and ${fmt(h.cash)} credits` : ''}. Answer her hail.` : `${nm} yields. Your standing orders answered for you: the log has it.`, 'info'); }
    else if (r === 'run') this.helmMsg(`${nm} refuses and runs, with a mayday out. She is fair game now, and it is a crime with the ${esc(g.short)}.`);
    else if (r === 'fight') this.helmMsg(`${nm} refuses and answers with her guns. A crime with the ${esc(g.short)}: fight her or break off.`);
    else this.helmMsg(`${nm} will not hear a demand just now: she is not a mark.`, 'info');
    this.last = 1;
  }
  // At the helm: canisters in reach, as one line under "You have the helm".
  cansNear(S) {
    const sh = S.ship, L = (S.cans || []).filter(c => !c.gone && ((c.tons || 0) > 0 || c.fitting) && dist(c, sh) < 3500); if (!L.length) return '';
    const tons = L.reduce((a, c) => a + (c.fitting ? 0 : c.tons || 0), 0), fits = L.filter(c => c.fitting).length, free = sh.d.cargo - cargoUsed(sh);
    const what = [tons ? `${fmt(tons)} t` : '', fits ? (fits === 1 ? 'a fitting' : plural(fits, 'fitting')) : ''].filter(Boolean).join(' and ');
    return `<span class="cans">${plural(L.length, 'canister')} · ${what} · ${free < 1 && !fits ? 'the hold is full' : this.touch ? 'fly over them to scoop' : 'scoop by flying over them'}</span>`;
  }
  wantedNow(S) {
    const W = S.wanted || {}, ks = Object.keys(W).filter(g => W[g] > 0).sort((a, b) => W[b] - W[a]); if (!ks.length) return null;
    return { total: ks.reduce((a, g) => a + W[g], 0), top: ks[0], govs: ks, by: W, half: Math.round((PIRACY.bountyHalf || 2400) / 60) };
  }
  wantedTip(w) { return `${w.govs.map(g => `${esc((GOVS[g] || GOVS.none).name)}: ${fmt(w.by[g])}`).join('<br>')}<br>Bounty hunters come for it, and the nation's patrols come looking in its own space. It halves every ${w.half} minutes. Click for Peoples.`; }
  wantedGoal(S) {
    const w = this.wantedNow(S); if (!w) return '';
    const g = GOVS[w.top] || GOVS.none, more = w.govs.length - 1;
    return `<button class="goal notice wanted" data-act="peoples" data-tip="${esc(this.wantedTip(w))}"><div class="row"><b class="bad">Wanted by the ${esc(g.short)}${more ? ` and ${more} more` : ''}</b><span class="bad">${fmt(w.total)}</span></div><div class="sub">on your head · half that in ${w.half} min</div></button>`;
  }
  // Peoples: the Table, before the seven peoples.
  tableHTML(S) {
    const P = this.pirOf(S); if (!P) return '';
    const names = P.titles || [], bands = P.bands || [], tier = P.tier != null ? P.tier : -1, nx = tier + 1 < names.length ? tier + 1 : -1;
    const nt = P.notoriety || 0, ntw = nt < 0.1 ? 'unknown' : nt < 0.35 ? 'talked about' : nt < 0.65 ? 'feared' : 'a byword';
    const ord = { none: `${AI} fires only in defence`, pirates: `${AI} hunts pirates, never an innocent`, traders: `${AI} robs merchants too` }[P.raid] || '';
    const w = this.wantedNow(S);
    const bits = [
      `Standing <b>${P.pirStanding}</b>`,
      P.title ? `they call you <b>${esc(P.title)}</b>` : `no title yet (first: ${esc(names[0] || 'a name at the Table')}${bands[0] != null ? ` at ${bands[0]}` : ''})`,
      P.title && nx >= 0 ? `next: ${esc(names[nx])} at ${bands[nx]}` : '',
    ].filter(Boolean).join(' · ');
    const deeds = [`Notoriety: ${ntw} (${Math.round(nt * 100)}%)`, `${plural(P.crimes || 0, 'crime')} on the books`, `${plural(P.robbed || 0, 'merchant')} robbed`].join(' · ');
    return `<h3 style="margin-top:14px">The Table</h3><div class="castl"><div class="castrow tablerow">${this.face({ name: 'The Table', gov: 'pir', role: 'captain', id: 'table' }, 'md')}<div><b>The Table</b> <span class="faint" style="font-size:12px">the pirates' council, at the havens</span>
      <div class="sub nat">${bits}</div><div class="sub">${deeds}${ord ? ` · ${esc(ord)} <button class="link" data-act="orders">orders</button>` : ''}</div>
      ${w ? `<div class="sub"><span class="bad">Bounty on your head: ${fmt(w.total)}</span> (${w.govs.map(g => `${esc((GOVS[g] || GOVS.none).short)} ${fmt(w.by[g])}`).join(', ')}) · it halves every ${w.half} minutes</div>` : ''}</div></div></div>`;
  }
  hotTons(S) { let n = 0; for (const c of Object.values(S.ship.cargo || {})) if (c && !c.mission && c.hot) n += Math.min(c.hot, c.tons || 0); return n; }
  hotSaleWords(S, pl) {
    const C = PIRACY.customs != null ? PIRACY.customs : 0.3, CN = PIRACY.customsNone != null ? PIRACY.customsNone : 0.15;
    if (!pl) return `customs take ${Math.round(C * 100)}% of their sale at a lawful port (${Math.round(CN * 100)}% at an independent one); a haven's fence takes them free`;
    if (pl.gov === 'pir') { const P = this.pirOf(S), t = P ? P.tier : -1, k = t >= 0 && PIRACY.fence ? PIRACY.fence[t] || 0 : 0; return k ? `the fence here takes them free, and pays ${Math.round(k * 100)}% over the odds for your name` : 'the fence here takes them free: no customs at a haven'; }
    return `customs here take ${Math.round((LAW_GOVS.includes(pl.gov) ? C : CN) * 100)}% of their sale; a haven's fence takes them free`;
  }
  pirShipRows(S) {
    let out = ''; const hot = this.hotTons(S);
    if (hot) out += `<div class="row" style="margin-top:4px" data-tip="${esc('Goods taken by force carry no papers: ' + this.hotSaleWords(S, null) + '.')}"><span class="bad">Stolen</span><span class="bad" style="font-size:12px">${fmt(hot)} t without papers</span></div>`;
    let kit = []; try { kit = act.kit ? act.kit(S) || [] : []; } catch (e) { kit = []; }
    if (kit.length) out += `<div class="row kitrow" style="margin-top:4px" data-tip="Fittings taken at sea with no empty bay to put them in. They sell for half their price at the next port with a market${kit.some(k => k.hot) ? '; customs take a cut of stolen ones at a lawful port, a haven pays more' : ''}."><span class="gold">Held</span><span style="font-size:12px">${esc(kit.map(k => k.name).join(', '))} · sells at the next port</span></div>`;
    return out;
  }
  pirSnap(S) { const P = S.stats.pir || {}; let t = -1; if (P.customs != null || P.fenced != null || (S.kit || []).length) { const pp = this.pirOf(S); t = pp ? pp.tier : -1; } return { customs: P.customs || 0, fenced: P.fenced || 0, kit: (S.kit || []).map(k => ({ key: k.key, name: k.name, hot: !!k.hot })), tier: t }; }
  pirDockSteps(S, pl, money) {
    const P0 = this.dockPir, P1 = S.stats.pir || {}, out = []; if (!P0 || !pl.inhabited) return out;
    const cu = (P1.customs || 0) - P0.customs, fe = (P1.fenced || 0) - P0.fenced, fk = P0.tier >= 0 && PIRACY.fence ? PIRACY.fence[P0.tier] || 0 : 0;
    if (cu > 0) out.push(['Customs took their cut of the goods without papers', money(-cu), 'bad']);
    if (fe > 0) out.push([fk ? 'The fence took the stolen goods, and paid over the odds' : 'The fence took the stolen goods: no customs here', fk ? money(Math.round(fe * fk)) : '', 'good']);
    const now = (S.kit || []).length, sold = P0.kit.length && now < P0.kit.length ? P0.kit : [];
    if (sold.length) { const C = PIRACY.customs != null ? PIRACY.customs : 0.3, v = sold.reduce((a, k) => a + Math.round(((OUTFITS[k.key] || {}).cost || 0) * (HOME_K.sellFit || 0.5) * (k.hot && LAW_GOVS.includes(pl.gov) ? 1 - C : pl.gov === 'pir' ? 1 + fk : 1)), 0);
      out.push([`Sold ${sold.length === 1 ? 'the ' + sold[0].name : plural(sold.length, 'fitting')} taken at sea`, v ? money(v) : '', 'good']); }
    return out;
  }
  // A log line of our own (kind info), when the sim's is silent or hidden.
  uiLine(S, text, kind) { this.uiLog.unshift({ t: S.t, day: S.day, text, kind: kind || 'info', ui: true }); if (this.uiLog.length > 30) this.uiLog.length = 30; }
  // The sim's own line for this, said just now: shown (even if routine trade), with a note after it; else ours.
  noteLog(S, test, note, fallback) {
    const l = (S.log || []).slice(0, 12).find(x => Math.abs(x.t - S.t) < 1.5 && !this.logShow.has(x) && test(x));
    if (l) { this.logShow.add(l); if (note) this.logNote.set(l, note); return l; }
    if (fallback) this.uiLine(S, fallback);
    return null;
  }
  pirFx(S) {
    const L = S.fx; let kit = null, had = false;
    for (const f of L) { if (f.type === 'kitTaken') kit = f; if (f.type === 'canTaken' || f.type === 'plunder' || f.type === 'kitTaken' || f.type === 'raid') had = true; }
    const P = S.stats.pir || {}, cash0 = this.pirCash == null ? P.cash || 0 : this.pirCash; this.pirCash = P.cash || 0;
    if (!had || this.titleOn) return;
    const where = (k) => !k ? '' : k.where === 'bay' ? 'into an empty bay' : k.where === 'hangar' ? 'sent home for a hangar ship\'s empty bay' : 'held, to sell at the next port';
    for (const f of L) {
      if (f.type === 'canTaken' && f.by === 'us') {
        if (f.fitting) { const nm = (OUTFITS[f.fitting] || {}).name || 'a fitting', kw = kit && kit.key === f.fitting ? where(kit) : '';
          this.noteLog(S, x => (x.kind === 'buy' || x.kind === 'trade') && x.text.includes(nm), '', `Scooped the ${nm} from a canister${kw ? ': ' + kw : ''}.`);
          if (S.manual) this.helmMsg(`Scooped the ${esc(nm)}${kw ? `: ${esc(kw)}` : ''}.`, 'info'); }
        else if (f.returned) { const g = this.commName(f.goods), tons = (f.can && f.can.tons) || 0;
          this.noteLog(S, x => x.kind === 'combat' && (x.text.includes(fmt(f.amount || 0)) || /return/i.test(x.text)), `returned for the finder's fee · +${fmt(f.amount || 0)}`, `${tons ? fmt(tons) + ' t of ' : ''}${g} from a canister: returned for the finder's fee · +${fmt(f.amount || 0)}.`); }
        else if (f.tons > 0) { const g = this.commName(f.goods), hot = f.can && f.can.hot;
          this.noteLog(S, x => x.kind === 'trade' && x.text.toLowerCase().includes(g.toLowerCase()) && !/full|no room|leave|left/i.test(x.text), `${fmt(f.tons)} t${hot ? ' · stolen goods' : ''}`, `Scooped ${fmt(f.tons)} t of ${g} from a canister${hot ? ' (stolen goods)' : ''}.`);
          if (S.manual) this.helmMsg(`Scooped ${fmt(f.tons)} t of ${esc(g)}${hot ? ' <span class="bad">(stolen)</span>' : ''}.`, 'info'); }
      } else if (f.type === 'canTaken' && f.by && f.by !== 'us' && S.mode === 'space' && f.can && dist(f.can, S.ship) < 2600) {
        const g = f.goods ? this.commName(f.goods) : f.fitting ? (OUTFITS[f.fitting] || {}).name || 'a fitting' : 'cargo';
        this.noteLog(S, x => x.kind === 'info' && Math.abs(x.t - S.t) < 0.6, '', `${TheName(this.entName(f.by))} picked up a canister of ${g}.`);
      } else if (f.type === 'plunder' && f.target) {
        const got = Object.entries(f.goods || {}).filter(([, n]) => n > 0), tons = f.tons || got.reduce((a, [, n]) => a + n, 0), box = Math.max(0, (P.cash || 0) - cash0);
        const goods = got.length ? `${fmt(tons)} t into the hold: ${got.map(([g, n]) => `${this.commName(g)} ${fmt(n)}`).join(', ')}` : '';
        const fit = f.fitting ? `her ${(OUTFITS[f.fitting] || {}).name || 'fitting'} cut free${kit && kit.key === f.fitting ? ', ' + where(kit) : ''}` : '';
        const over = L.filter(x => x.type === 'canSpill' && x.why === 'overflow' && x.e === f.target).reduce((a, x) => a + (x.cans || []).reduce((q, c) => q + (c.tons || 0), 0), 0);
        const parts = [goods, over ? `${fmt(over)} t more over the side` : '', box ? `her strongbox ${fmt(box)}` : '', fit, f.amount ? `bounty ${fmt(f.amount)}` : ''].filter(Boolean);
        const lawful = f.target.team !== 'pirate' && f.target.role === 'trader';
        this.toast({ small: 'Boarded', title: TheName(this.entName(f.target)), sub: esc(parts.length ? parts.join(' · ') : 'Nothing aboard worth taking') + (lawful && tons ? ' · <span class="bad">stolen goods</span>' : ''), em: '⚓', life: 8000, soon: true });
      } else if (f.type === 'kitTaken' && !L.some(x => x.type === 'plunder' || (x.type === 'canTaken' && x.fitting))) {
        this.noteLog(S, x => (x.kind === 'buy' || x.kind === 'trade') && x.text.includes(f.name || '\u0000'), '', `The ${f.name || 'fitting'}: ${where(f)}.`);
      } else if (f.type === 'raid' && f.kind === 'patrol') {
        const g = GOVS[f.gov] || GOVS.none, w = this.wantedNow(S);
        this.helmMsg(`A ${esc(g.short)} patrol has jumped in, hunting you${w && w.by[f.gov] ? ` for the ${fmt(w.by[f.gov])} on your head` : ''}.`);
      }
    }
  }
  // The raid row in the standing orders: plain names, and what "Rob merchants too" costs, read before it takes effect.
  raidRow(it, seg) {
    const NAMES = { none: 'None', pirates: 'Pirates only', traders: 'Rob merchants too' }, opts = (it.options || []).map(o => [o.value, NAMES[o.value] || o.label]);
    const cur = (it.options || []).find(o => o.value === it.value), desc = esc((cur && cur.desc) || it.desc || '');
    const ask = this.raidAsk && it.value !== 'traders';
    return `<div class="solab">${esc(it.label)}</div>${seg(it, opts)}<p>${desc}</p>${ask ? `<div class="soask" role="alertdialog"><b>Rob merchants: what it costs</b><p>${AI} would stop innocent merchant ships and demand their cargo. Every robbery is a crime: standing with her nation falls, and with her kin. Push a nation far enough and it names you an outlaw: its ports close to you and its patrols shoot on sight. A bounty goes on your head, and bounty hunters and that nation's patrols come for it. The pirates think better of you.</p><div class="row" style="justify-content:flex-end;gap:6px;flex-wrap:wrap"><button class="sm" data-act="soRaidNo">${it.value === 'none' ? 'Keep None' : 'Keep Pirates only'}</button><button class="sm danger" data-act="soRaidOk">Rob merchants too</button></div></div>` : ''}`;
  }
  // The first time a bounty goes on the captain's head (and each time after it has lapsed): one toast.
  wantedTick(S) {
    const w = this.wantedNow(S), on = !!w;
    if (on && !this.wantedOn && !this.titleOn && this.wantedOn != null) { const g = GOVS[w.top] || GOVS.none; this.toast({ small: 'Wanted', title: 'A bounty on your head', sub: `${esc(g.name)}: ${fmt(w.by[w.top])}. Bounty hunters will come for it. It halves every ${w.half} minutes. <u>Peoples</u>`, em: '⚠', cls: 'violet', life: 10000, act: 'peoples' }); }
    this.wantedOn = on;
  }
  // ------------------------------------------------------------ progression (docs/PROGRESSION.md)
  // The goal queue, the Armoury and the Captain's Book. Everything is read through this adapter: the
  // sim's own calls when they exist (act.goals, act.addGoal, act.removeGoal, act.moveGoal,
  // act.suggestGoal, act.armoury, act.book, act.learn, act.respec, act.ink), and until then nothing
  // shows, unless ?progpreview (or prefs.progPreview) asks for stand-in data built from the doc, for
  // tests and screenshots. Goal keys: hull:<ship>, arm:<family>:<mk>, book:<node>.
  progOn() { return !!act.goals || this.progPreview(); }
  progPreview() { if (this.progPv == null) this.progPv = /[?&]progpreview\b/.test(location.search) || !!this.prefs.progPreview; return this.progPv; }
  pcall(name, ...a) { try { return act[name] ? act[name](this.S, ...a) : undefined; } catch (e) { console.warn(name, e); return undefined; } }
  goalsNow(S) {
    if (act.goals) { try { return (act.goals(S) || []).filter(g => g && g.state !== 'done').map(g => (!(g.cost > 0) && !(g.step && g.step.kind === 'earn') && g.p >= 1 && g.kind === 'book' ? { ...g, p: 0, nobar: true } : g)); } catch (e) { return []; } }
    const q = (this.si || this.siInit()).goals; return q.map((g, i) => ({ ...this.siItem(S, g.key), id: g.id, state: i === 0 ? 'active' : 'queued' })).filter(g => g.name);
  }
  goalHas(S, key) { return this.goalsNow(S).findIndex(g => g.key === key); }
  goalAdd(key) {
    const S = this.S; if (!key || this.goalHas(S, key) >= 0) return false;
    let r; if (act.addGoal) r = this.pcall('addGoal', key); else { const si = this.si || this.siInit(); si.goals.push({ id: ++si.gid, key }); r = si.gid; }
    if (r === false || r == null) { const why = this.refusal('goal'); this.helmMsg(why || 'That cannot be a goal just now.'); return false; }
    const n = this.goalsNow(S), it = n.find(g => g.key === key);
    this.helmMsg(n.length <= 1 ? `Goal set: <b>${esc(it ? it.name : key)}</b>. ${AI_CAP} buys toward it.` : `Added to your goals: <b>${esc(it ? it.name : key)}</b>, number ${n.length}.`, 'info');
    if (this.armSug) delete this.armSug[key]; this.sugMemo = null;
    this.prefs.goalAsk = 1; this.savePrefs(); this.cache.goals = null; this.upMemo = null; return true;
  }
  goalRemove(id) { if (act.removeGoal) this.pcall('removeGoal', isNaN(+id) ? id : +id); else { const si = this.si || this.siInit(); si.goals = si.goals.filter(g => String(g.id) !== String(id)); } this.cache.goals = null; }
  goalMove(id, dir) {
    if (act.moveGoal) { this.pcall('moveGoal', isNaN(+id) ? id : +id, dir); this.cache.goals = null; return; }
    const q = (this.si || this.siInit()).goals, i = q.findIndex(g => String(g.id) === String(id)), j = i + dir; if (i < 0 || j < 0 || j >= q.length) return; [q[i], q[j]] = [q[j], q[i]]; this.cache.goals = null;
  }
  goalSuggest(S) {
    if (this.goalSug && this.goalSug.key && this.goalHas(S, this.goalSug.key) < 0) return this.goalSug;
    if (act.suggestGoal) { const r = this.pcall('suggestGoal'); if (r && r.key) return r; }
    const k = PLAYER_SHIPS.find(k => hullRank(k) > hullRank(S.ship.type)); return k ? { key: 'hull:' + k, name: SHIPS[k].name, why: 'The next ship: more hold, more bays, and the guns her mounts open.' } : null;
  }
  // Everything Teller would suggest as a goal now (act.suggestions, then act.armSuggestions), none of it queued: [{ key, kind, name, why, cost }]. Memoised for a second.
  suggestList(S) {
    const now = performance.now(), m = this.sugMemo; if (m && now - m.t < 1000 && m.n === this.goalsNow(S).length) return m.L;
    const seen = new Set(this.goalsNow(S).map(g => g.key)), L = [];
    for (const x of [...(this.pcall('suggestions') || []), ...(this.pcall('armSuggestions') || [])]) if (x && x.key && !seen.has(x.key)) { seen.add(x.key); L.push(x); }
    this.sugMemo = { t: now, n: this.goalsNow(S).length, L }; return L;
  }
  // "Keep climbing" in plain words: what the standing goal is doing now (the row's ladder.doing, with her next hull and its gates).
  ladderLine(S, g) {
    const L = g && g.ladder; if (!L) return '';
    const nm = L.nextName ? L.nextName.split(' ')[0] : null, st = g.step || {}, rk = g.licenceRank ? ` · licence at rank ${g.licenceRank}` : '', item = st.name && st.kind === 'buy' && !/^hull:/.test(st.key || '') ? `: ${st.name}` : '';
    if (L.doing === 'sink') return `Until you have the ${this.wallWords(S, g)} the ${nm || 'next ship'} needs: ${st.name || 'improving this ship'}`;
    if (L.doing === 'standing') return `The ${nm || 'next ship'} needs more ${this.wallWords(S, g)}`;
    if (L.doing === 'licence') return nm ? `${(g.purseP || 0) >= 1 ? `The ${nm} is paid for` : `Saving for the ${nm}`}${rk}` : 'Waiting on the licence';
    if (L.doing === 'store') return (g.licenceP != null && g.licenceP < 1) ? `Fitting the ship while the licence comes${item}` : `Fitting the ship while I save for the ${nm || 'next ship'}${item}`;
    if (L.doing === 'top') return 'You have the biggest ship. Teller buys the best fittings when they are worth it; next is the Far Gate';   // (R5-6: say plainly what comes after the last hull)
    return nm ? ((g.purseP || 0) >= 1 ? `Buying the ${nm}` : `Saving for the ${nm}${g.licenceP != null && g.licenceP < 1 ? rk : ''}`) : 'Buying bigger ships';
  }
  // fx goalSuggest kind 'arm' (about three an hour): never a card. The Armoury's own unlock toast for the same mark takes the button; else a small toast of its own.
  armSuggestFx(S, f) {
    if (this.goalHas(S, f.key) >= 0) return;
    (this.armSug || (this.armSug = {}))[f.key] = { name: f.name, t: S.t }; this.cache.prog = null;
    const sub = `<u class="tbtn">☆ Add to goals</u>`, t = this.toasts.find(x => x.unlock && x.unlock === f.name && !x.out);
    if (t) { t.title = `Unlocked: ${f.name}`; t.sub = sub; t.act = 'goalAdd'; t.v = f.key; t.life = Math.max(t.life || 0, 9000); t.until = Math.max(t.until, performance.now() + 9000); this.renderToasts(); }
    else this.toast({ small: 'Armoury', title: `Unlocked: ${f.name}`, sub, em: '⚙', act: 'goalAdd', v: f.key, life: 9000 });
  }
  altLabel(a) { return a.label || (/^Just /.test(a.name || '') ? a.name : `Just the ${a.name}`); }
  // A proven Armoury mark offered as a goal (fx goalSuggest, kind 'arm'): a toast with its button, and a badge on Goals and the Armoury until it is seen or added.
  armSugNow(S) { const A = this.armSug || {}; return Object.keys(A).filter(k => this.goalHas(S, k) < 0); }
  armouryNow(S) { if (act.armoury) { try { return act.armoury(S) || []; } catch (e) { return []; } } return this.siArmoury(S); }
  bookNow(S) { if (act.book) { try { return act.book(S) || null; } catch (e) { return null; } } return this.siBook(S); }
  bookCall(name, id) {
    const S = this.S; let r;
    if (act[name]) r = this.pcall(name, id); else r = this.siBookCall(name, id);
    const ok = r === true || (r && r.ok), why = r && r.why ? r.why : this.refusal(name);
    if (!ok) this.helmMsg(esc(why || { learn: 'Not yet: the skill is locked or you have too few skill points.', respec: 'You can only retrain at a nation\'s capital.', ink: 'Skills are kept forever at the Far Gate, with Legacy Stars.' }[name] || 'Not now.'));
    this.cache.prog = null; return ok;
  }
  hullMount(S, k) { k = k || S.ship.type; return (SHIPS[k] && SHIPS[k].mount) || (act.hullMount ? this.pcall('hullMount', k) : null) || SI_MOUNT[k] || 'S'; }
  // a store card's goal key: hulls as they are, a bay fitting as its Armoury node
  goalKeyOf(u) { if (!u) return null; if (u.goalKey) return u.goalKey; if (u.kind === 'hull' || u.kind === 'yard') return u.key; const m = String(u.id || u.key || '').match(/turret_([a-z]+)_(\d)/); return m && (u.kind === 'bay') ? `arm:${m[1]}:${m[2]}` : null; }
  goalBtn(S, key, small = true) {
    if (!key || !this.progOn()) return '';
    const i = this.goalHas(S, key); if (i >= 0) return `<span class="goalin" title="Goal ${i + 1} in the queue">★ Goal ${i + 1}</span>`;
    const first = !this.goalsNow(S).length;
    return `<button class="${small ? 'sm ' : ''}goalbtn" data-act="goalAdd" data-v="${esc(key)}">☆ ${first ? 'Set as goal' : 'Add to goals'}</button>`;
  }
  // ---- the goals strip (the left column's first panel, and the phone's top line)
  goalsStripHTML(S) {
    const G = this.goalsNow(S), g = G[0];
    if (!g) return `<button class="goal goalnone" data-act="prog" data-v="goals"><div class="row"><b>No goal set</b><span class="gold">Pick one</span></div><div class="sub">${AI_CAP} buys toward the goals you choose, and nothing else.</div></button>`;
    const p = clamp(+g.p || 0, 0, 1), st = g.step && g.step.name ? g.step : null, GT = this.goalGates(S, g);
    return `<button class="goal goalnow" data-act="prog" data-v="goals" data-tip="Open the goals: reorder, remove, add from the store, the Armoury or the Book"><div class="row"><b>${esc(g.name)}</b>${GT ? '' : `<span class="gold">${Math.floor(p * 100)}%</span>`}</div>
      ${GT ? this.gatesHTML(S, GT) : `<div class="bar thin"><i style="width:${p * 100}%;background:linear-gradient(90deg,#c08a2a,#ffd98a)"></i></div>`}
      ${this.standingHowHTML(S, g)}<div class="sub">${g.ladder ? `${AI_CAP}: ${esc(this.ladderLine(S, g))}` : st ? `${AI_CAP}: ${esc(st.name)}` : g.lock ? esc(g.lock) : p >= 1 ? 'Ready: buying at the next port that sells it' : 'Saving credits'}${!GT && g.eta && p < 1 ? ` · ${g.step && g.step.kind === 'earn' ? 'rank' : 'credits'}: ${this.etaText(g.eta)}` : ''}</div>
      ${G.length > 1 ? `<div class="sub then">Then: ${G.slice(1, 3).map(x => esc(x.name)).join(' · ')}${G.length > 3 ? ` · +${G.length - 3}` : ''}</div>` : ''}</button>`;
  }
  // Two gates on a hull above your rank: the licence (captain's rank) and the purse. From the sim's
  // licenceP / purseP / licenceEta / purseEta when it sends them; until then from the step and the lock.
  goalGates(S, g) {
    if (!g) return null; let lp = g.licenceP, pp = g.purseP, le = g.licenceEta, pe = g.purseEta;
    if (g.purseP !== undefined && (lp == null || lp >= 1)) return null;   // the sim's own row: no licence to wait for   // the sim's own row, with no licence to wait for
    if (lp == null) { const st = g.step || {}, txt = `${st.key || ''} ${st.name || ''} ${st.why || ''} ${g.lock || ''}`; if (!/rank|licen/i.test(txt) || g.kind !== 'hull') return null; lp = st.kind === 'earn' && st.p != null ? st.p : null; le = st.kind === 'earn' ? g.eta : null; if (lp == null) { const r = this.rankNow(S); if (r) lp = r.p; } }
    if (pp == null) pp = g.cost > 0 ? clamp(S.credits / g.cost, 0, 1) : null;
    if (pe == null && pp != null && pp < 1) { const rate = S.income.rate || 0; pe = rate > 1 ? Math.max(0, g.cost - S.credits) / rate : null; }
    return lp == null ? null : { lp: clamp(lp, 0, 1), pp: pp == null ? null : clamp(pp, 0, 1), le, pe, rank: g.licenceRank || null, standing: this.atWall(g), wall: this.atWall(g) ? this.wallWords(S, g) : '' };
  }
  gatesHTML(S, G) {
    const bar = (p, c) => `<div class="bar thin"><i style="width:${clamp(p || 0, 0, 1) * 100}%;background:${c}"></i></div>`;
    return `<div class="gates"><span class="gl">${G.standing ? esc(G.wall.replace(/^./, c => c.toUpperCase())) : `Licence${G.rank ? ` (rank ${G.rank})` : ''}`} ${Math.floor(G.lp * 100)}%${G.le && G.lp < 1 ? ` · ${this.etaText(G.le)}` : ''}</span>${bar(G.lp, 'linear-gradient(90deg,#5c7fd0,#a8c4ff)')}${G.pp != null ? `<span class="gl">Credits ${Math.floor(G.pp * 100)}%${G.pe && G.pp < 1 ? ` · ${this.etaText(G.pe)}` : ''}</span>${bar(G.pp, 'linear-gradient(90deg,#c08a2a,#ffd98a)')}` : ''}</div>`;
  }
  goalsEta(S) { const g = this.goalsNow(S)[0]; if (!g) return ''; const G = this.goalGates(S, g); if (G) return G.lp < 1 ? (G.standing ? 'needs standing' : 'needs rank') : G.pp != null && G.pp < 1 ? 'saving' : 'ready'; return g.eta && (g.p || 0) < 1 ? this.etaText(g.eta) : (g.p || 0) >= 1 ? 'ready' : ''; }
  // ---- the planner: Goals, Armoury and Book as tabs of one page
  openProg(tab) { this.closeModals(); this.closeDrawer(); this.progTab = tab || this.progTab || 'goals'; $('progm').classList.add('show'); this.progOpen = true; this.cache.prog = null; this.renderProg(); }
  renderProg() {
    if (!this.progOpen || !$('progm').classList.contains('show')) return;
    const S = this.S, tab = this.progTab || 'goals', bk = this.bookNow(S), marks = bk ? bk.marks || 0 : 0;
    if (tab === 'armoury' && this.armSug) this.armSug = null;   // seen: the Armoury's badge (and the Goals button's) goes; the marks stay "Suggested" in the planner
    const asN = this.armSugNow(S).length, tabs = [['goals', 'Goals'], ['armoury', `Armoury${asN ? ` <i class="badge" title="Guns you have unlocked, suggested as goals">${asN}</i>` : ''}`], ['book', `Captain's Book${marks ? ` <i class="badge">${marks}</i>` : ''}`]];
    const body = tab === 'armoury' ? this.armouryHTML(S) : tab === 'book' ? this.bookHTML(S, bk) : this.plannerHTML(S);
    const html = `<button class="x sm" data-act="close" aria-label="Close">✕</button><h2>${tab === 'armoury' ? 'Armoury' : tab === 'book' ? 'Captain\'s Book' : 'Goals'}${!act.goals ? ' <span class="tag">preview</span>' : ''}</h2>
      <div class="seg progtabs">${tabs.map(([k, l]) => `<button data-act="progTab" data-v="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>${body}`;
    if (this.cache.prog !== html && !(this.press && $('progbox').contains(this.press))) { this.cache.prog = html; const top = $('progbox').scrollTop; $('progbox').innerHTML = gram(html); $('progbox').scrollTop = top; }
  }
  plannerHTML(S) {
    const G = this.goalsNow(S), sug = !G.length ? this.goalSuggest(S) : null, KIND = { hull: 'ship', arm: 'Armoury', book: 'Book', yard: 'shipyard', ladder: 'never ends' };
    const row = (g, i) => { const p = clamp(+g.p || 0, 0, 1), st = g.ladder ? this.ladderLine(S, g) : g.step && g.step.name ? g.step.name + (g.step.why && g.step.why !== g.step.name ? ` (${g.step.why})` : '') : g.lock || '';
      return `<div class="gq ${i === 0 ? 'now' : ''}"><span class="n">${i + 1}</span><div class="bd"><div class="row"><b>${esc(g.name)}</b><span class="tag">${g.standing || g.kind === 'ladder' ? 'never ends' : KIND[g.kind] || esc(g.kind || '')}</span></div>
        ${g.nobar ? '' : this.goalGates(S, g) ? this.gatesHTML(S, this.goalGates(S, g)) : `<div class="bar thin"><i style="width:${p * 100}%"></i></div>`}<div class="sub">${i === 0 ? (g.ladder ? `${AI_CAP}: ${esc(st)}` : `${AI_CAP} is working on this${st ? ': ' + esc(st) : ''}`) : st ? esc(st) : 'Waits its turn'}${g.cost && !g.ladder ? ` · ${g.kind === 'book' ? plural(g.cost, 'skill point') : fmt(g.cost) + ' credits'}` : ''}${g.eta && p < 1 && !this.goalGates(S, g) ? ` · ${g.step && g.step.kind === 'earn' ? 'rank' : 'credits'}: ${this.etaText(g.eta)}` : ''}${g.ladder ? ' · stays until you take it off' : ''}</div></div>
        <span class="gqb"><button class="sm" data-act="goalUp" data-v="${esc(g.id)}" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button><button class="sm" data-act="goalDown" data-v="${esc(g.id)}" ${i === G.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button><button class="sm" data-act="goalDel" data-v="${esc(g.id)}" aria-label="Remove">✕</button></span></div>`; };
    const here = hullRank(S.ship.type), hulls = PLAYER_SHIPS.filter(k => hullRank(k) > here);
    return `<p class="dim" style="margin:6px 0 10px">${AI_CAP} buys only toward these goals, in this order, and only what your standing orders allow. When one is reached it starts on the next. Everything else is yours to buy.</p>
      ${sug ? `<div class="gsug"><small>${AI_CAP} suggests</small><b>${esc(sug.name)}</b><div class="sub">${esc(sug.why || '')}</div><span class="gsb">${sug.alt && sug.alt.key ? `<button data-act="goalAdd" data-v="${esc(sug.alt.key)}">${esc(this.altLabel(sug.alt))}</button>` : ''}<button class="gold" data-act="goalAdd" data-v="${esc(sug.key)}">${sug.key === 'ladder' ? esc(sug.name) : 'Set as goal'}</button></span></div>` : ''}
      <h3 style="margin:12px 0 6px">The queue</h3>${G.length ? `<div class="gql">${G.map(row).join('')}</div>` : '<p class="faint">Nothing queued. Pick a ship below, or something in the Armoury or the Book.</p>'}
      ${(() => { const L = this.suggestList(S).filter(x => x.key !== 'ladder' && (!sug || x.key !== sug.key)).slice(0, 5); /* the ladder has its own row under Ships, always */ return L.length ? `<h3 style="margin:16px 0 6px">Suggested</h3><div class="gsl">${L.map(x => `<div class="gs"><div class="bd"><div class="row"><b>${esc(x.name)}</b><span class="tag">${esc(KIND[x.kind] || x.kind || '')}</span></div><div class="sub">${esc(x.why || '')}${x.cost && x.kind !== 'ladder' ? ` · ${fmt(x.cost)} credits` : ''}</div></div>${this.goalBtn(S, x.key)}</div>`).join('')}</div>` : ''; })()}
      <h3 style="margin:16px 0 6px">Ships</h3>${(() => { const i = this.goalHas(S, 'ladder'); return `<div class="ladrow"><div class="bd"><b>${esc((D.GOALS && D.GOALS.ladderName) || 'Keep buying bigger ships')}</b> <span class="tag">never ends</span><div class="sub">Each bigger ship as soon as you have the licence and the credits, and the fitting the store recommends while you wait. It stays on your list until you remove it.</div></div>${i >= 0 ? `<span class="goalin">★ Goal ${i + 1}</span>` : `<button class="sm goalbtn" data-act="goalAdd" data-v="ladder">☆ ${G.length ? 'Add to goals' : 'Set as goal'}</button>`}</div>`; })()}<div class="hullrow">${hulls.map(k => { const m = this.hullMount(S, k), price = act.shipPrice ? act.shipPrice(S, k) : SHIPS[k].cost;
        return `<div class="hc"><img src="${sprite(k)}" alt=""><b>${esc(SHIPS[k].name)}</b><span class="sub">${fmt(price)} · ${P_MOUNT[m] || m} mounts${SHIPS[k].turrets ? ` · ${plural(SHIPS[k].turrets, 'bay')}` : ''}</span>${this.goalBtn(S, 'hull:' + k)}</div>`; }).join('') || '<p class="faint">You fly the biggest ship there is.</p>'}</div>
      <p class="sub" style="margin-top:12px">Weapons and modules are goals in the <button class="link" data-act="progTab" data-v="armoury">Armoury</button>; skills in the <button class="link" data-act="progTab" data-v="book">Captain's Book</button>. Every ship card in Upgrades has the same button.</p>`;
  }
  armouryHTML(S) {
    const sugK = new Set(this.suggestList(S).filter(x => x.kind === 'arm').map(x => x.key)), A = this.armouryNow(S), m = this.hullMount(S), lines = P_LINES.filter(([id]) => A.some(f => f.line === id));
    const mk = (f, x) => { const key = `arm:${f.family}:${x.mk}`, prog = (x.progress || []).map(p => `${esc(p.what)} ${fmt(p.have || 0)} / ${fmt(p.need || 0)}`).join(', or ');
      const st = x.owned ? 'owned' : x.open ? 'open' : 'locked';
      return `<div class="mk ${st} ${x.fresh ? 'fresh' : ''}"><span class="pip">${MKN[x.mk] || x.mk}</span><span class="t">${x.owned ? 'Fitted' : x.open ? `${x.fresh ? '<b class="gold">New</b> · ' : ''}${sugK.has(key) ? '<b class="cyan">Suggested</b> · ' : ''}Open${x.cost ? ' · ' + fmt(x.cost) : ''}${x.dps ? ` · ${fmt(x.dps)} dps` : ''}${x.lock ? ` · <span class="faint">${esc(x.lock)}</span>` : ''}` : esc(x.lock || 'Locked')}${!x.open && prog && !/\d+ \/ \d+/.test(x.lock || '') ? `<span class="prog"> (${prog})</span>` : ''}</span>${x.owned ? '' : this.goalBtn(S, key)}</div>`; };
    const node = (f) => `<div class="fam ${f.marks && f.marks.some(x => x.open) ? 'open' : 'locked'}" id="fam-${esc(f.family)}"><div class="row"><b>${esc(f.name)}</b><span class="tag" title="Mount size">${f.mount ? P_MOUNT[f.mount] || f.mount : ''}</span></div>
      <div class="sub">${esc([f.makerName || f.maker, f.desc].filter(Boolean).join(' · '))}</div>${(f.counterNames || f.counters || []).length ? `<div class="vs">vs ${esc((f.counterNames || f.counters).join(', '))}</div>` : ''}
      <div class="mks">${(f.marks || []).map(x => mk(f, x)).join('')}</div></div>`;
    return `<p class="dim" style="margin:6px 0 4px">Four kinds of gun and a row of modules. In each row, one gun unlocks the next. A bay fits guns of its mount size or smaller: your ${esc(SHIPS[S.ship.type].name)} has <b>${P_MOUNT[m] || m}</b> mounts. Each locked level says what unlocks it.</p>
      ${lines.map(([id, name, role]) => { const fs = A.filter(f => f.line === id); return `<h3 class="aline">${name} <span class="faint">· ${role}</span></h3><div class="famrow">${fs.map((f, i) => (i && f.needs ? '<i class="arr">→</i>' : '') + node(f)).join('')}</div>`; }).join('') || '<p class="faint">The Armoury is not open in this build yet.</p>'}`;
  }
  bookHTML(S, bk) {
    if (!bk) return '<p class="faint">The Captain\'s Book is not open in this build yet.</p>';
    const ink = bk.ink || {}, rs = bk.respec || {}, names = {}; for (const b of bk.branches || []) for (const n of b.nodes || []) names[n.id] = n.name;
    const node = (n) => { const st = n.state || 'locked', key = 'book:' + n.id;
      const undo = n.undo && act.unlearn ? `<button class="sm" data-act="bookUndo" data-v="${esc(n.id)}">Undo</button>` : '';
      const btn = st === 'open' ? `<button class="sm gold" data-act="bookLearn" data-v="${esc(n.id)}" ${(bk.marks || 0) < (n.cost || 1) ? 'disabled' : ''}>Learn · ${plural(n.cost || 1, 'skill point')}</button>` : '';
      const inkBtn = ink.can && (st === 'learned') && !n.inked ? `<button class="sm" data-act="bookInk" data-v="${esc(n.id)}">Keep forever · ★ ${fmt(n.inkCost || (ink.cost && typeof ink.cost === 'object' ? ink.cost[n.tier] : 0) || (n.tier >= 4 ? 8 : n.tier >= 3 ? 4 : 2))}</button>` : '';
      return `<div class="bn ${st} ${n.keystone || n.tier >= 4 ? 'key' : ''} ${n.inked ? 'inked' : ''}"><div class="row"><b>${esc(n.name)}</b><span class="tier"${n.keystone || n.tier >= 4 ? ' data-tip="A top skill. You can take two a galaxy, and each one locks out its partner."' : ''}>${n.keystone || n.tier >= 4 ? 'Keystone' : 'Tier ' + (n.tier || 1)}</span></div><div class="sub">${esc(n.desc || '')}</div>${bookStat(n.id) ? `<div class="bstat" data-tip="Added to the ship's stats while the skill is learned">${esc(bookStat(n.id))}</div>` : ''}
        ${n.pair ? `<div class="excl">${n.state === 'excluded' ? 'Closed: you chose ' : 'Excludes '}${esc(names[n.pair] || n.pair)}</div>` : ''}${st === 'locked' && n.lock ? `<div class="lk">${esc(n.lock)}</div>` : ''}
        <div class="row ft">${n.inked ? '<span class="inkd">Kept forever</span>' : st === 'learned' ? '<span class="good">Learned</span>' : '<span></span>'}<span>${undo}${btn}${inkBtn}${st !== 'learned' && st !== 'excluded' ? this.goalBtn(S, key) : ''}</span></div></div>`; };
    return `<div class="bookhead"><span><b class="gold" style="font-size:18px">${plural(bk.marks || 0, 'skill point')}</b> to spend</span><span>Keystones: ${bk.keystonesUsed || 0} of ${bk.keystonesMax || 2}</span>
        <span>${rs.can ? `<button class="sm" data-act="bookRespec">Retrain${rs.cost ? ` · ${fmt(rs.cost)}` : ''}</button>` : `<span class="faint">${esc(rs.why || (rs.where ? 'Retrain at ' + rs.where : 'Retrain at a nation\'s capital'))}</span>`}</span>
        <span class="${ink.can ? 'violet' : 'faint'}">${ink.can ? `At the Far Gate: keep skills forever with Legacy Stars (★ ${fmt(ink.stars ?? S.stars)})` : 'Keep skills forever: at the Far Gate, with Legacy Stars'}</span></div>
      <p class="dim" style="margin:4px 0 10px">You earn skill points from each captain's rank, steps in the story, your first Known, Trusted and Honoured standing with a nation, each quarter of the galaxy charted, a titan brought down and a revenge won. They cannot be bought. The Book resets at the Far Gate, but a skill you keep forever with Legacy Stars is yours in every galaxy. You can take two keystones a galaxy, and each one locks out its partner.</p>
      <div class="branches">${(bk.branches || []).map(b => `<div class="br"><h4>${esc(b.name)}</h4>${(b.nodes || []).slice().sort((x, y) => (x.tier || 1) - (y.tier || 1)).map(node).join('')}</div>`).join('')}</div>`;
  }
  // The Captain's Book at the Far Gate: learned nodes can be inked with Legacy Stars here, without opening the Book.
  inkHTML(S) {
    const bk = this.bookNow(S); if (!bk || !bk.branches) return '';
    const ink = bk.ink || {}, nodes = []; for (const b of bk.branches) for (const n of b.nodes || []) if (n.state === 'learned' || n.inked) nodes.push({ ...n, branch: b.name });
    const cost = (n) => n.inkCost || (ink.cost && typeof ink.cost === 'object' ? ink.cost[n.tier] : 0) || (n.tier >= 4 ? 8 : n.tier >= 3 ? 4 : 2);
    const rows = nodes.map(n => `<div class="row" style="align-items:center;padding:4px 0;border-top:1px solid var(--line2)"><span><b>${esc(n.name)}</b> <span class="dim">· ${esc(n.branch)}${n.tier >= 4 ? ' · keystone' : ''}</span></span>${n.inked ? '<span class="violet">Kept forever</span>' : ink.can ? this.reasonBtn(`Keep forever · ★ ${fmt(cost(n))}`, 'bookInk', n.id, (S.stars || 0) < cost(n) ? `Need ★ ${fmt(cost(n) - (S.stars || 0))} more` : '', 'gold') : ''}</div>`).join('');
    return `<div class="rcard" style="margin-bottom:14px"><h4>The Captain's Book · skills to keep</h4><p class="dim" style="margin:2px 0 6px">${ink.can ? 'The Gate is open: a learned skill you keep with Legacy Stars is yours in every galaxy after this one. The rest of the Book starts again on the far side.' : 'When the Gate is open, you can keep learned skills forever here, with Legacy Stars.'}</p>${rows || '<p class="faint">Nothing learned in the Book yet.</p>'}<div style="margin-top:6px"><button class="link" data-act="prog" data-v="book">Open the Captain's Book</button></div></div>`;
  }
  // ---- the first-run invitation, once: pick a first goal
  goalAskTick(S) {
    const el = $('goalask'); if (!el) return;
    const want = this.progOn() && !this.prefs.goalAsk && !this.titleOn && S.t > 25 && (S.landings || 0) > 1 && S.mode === 'space' && !S.hail && !S.decision && !this.coachCur && !this.goalsNow(S).length && !this.modalOpen();      // after the first sale, not over another card
    if (!want) { if (!el.hidden) this.show('goalask', false); return; }
    const sug = this.goalSuggest(S); if (!sug) return;
    const html = `<div class="hailtop"><div class="tpic" aria-hidden="true">${IC.goal}</div><div style="flex:1;min-width:0"><small>${AI_CAP} · your first goal</small><b class="nm">What are we working toward, Captain?</b>
      <div class="what">I'll buy only toward the goals you set, in the order you set them. Everything else stays yours to order. ${sug.key === 'ladder' ? `I'd say <b>${esc(sug.name.toLowerCase())}</b>: ${esc(sug.why || '')}` : `I'd start with the <b>${esc(sug.name)}</b>. ${esc(sug.why || '')}`}</div></div></div>
      <div class="row" style="justify-content:flex-end;gap:6px;flex-wrap:wrap;margin-top:8px"><button class="sm" data-act="goalAskNo">Later</button><button class="sm" data-act="prog" data-v="goals">Open Goals</button>${sug.alt && sug.alt.key ? `<button class="sm" data-act="goalAdd" data-v="${esc(sug.alt.key)}">${esc(this.altLabel(sug.alt))}</button>` : ''}<button class="gold" data-act="goalAdd" data-v="${esc(sug.key)}">${esc(sug.label || (sug.key === 'ladder' ? sug.name : 'Set as goal: ' + sug.name))}</button></div>`;
    this.put('goalask', html); this.show('goalask', true);
  }
  progFx(S, f) {
    if (this.titleOn) return;
    if (f.type === 'goalDone') { const gk = `${f.id}:${f.key}`; if ((this.goalToasted || (this.goalToasted = new Set())).has(gk) || [...this.goalToasted].some(x => x.endsWith(':' + f.key) && this.goalDoneAt && performance.now() - this.goalDoneAt < 20000)) return; this.goalToasted.add(gk); this.goalDoneAt = performance.now(); this.toast({ small: 'Goal reached', title: f.name || 'A goal', sub: (() => { const n = this.goalsNow(S)[0]; return n ? `${AI_CAP} starts on the next: ${esc(n.name)}.` : 'The queue is empty. <u>Pick the next goal</u>'; })(), em: '★', act: 'prog', v: 'goals', life: 9000, soon: true }); this.cache.prog = null; }
    else if (f.type === 'goalStep' && (f.key === 'ladder' || (this.goalsNow(S).find(g => g.id === f.id) || {}).kind === 'ladder')) this.cache.prog = null;   // the standing goal's steps (about ten an hour): the sim's log line, never a card or a banner
    else if (f.type === 'goalStep' && f.step && f.step.name) { this.helmMsg(`Working toward <b>${esc(f.goal || f.name || (this.goalsNow(S)[0] || {}).name || 'your goal')}</b>: now ${esc(f.step.name)}.`, 'info'); this.cache.prog = null; }
    else if (f.type === 'unlock' && f.family) { this.toast({ small: 'Armoury', title: `${f.name || `${f.familyName || f.family} Mk ${MKN[f.mk] || f.mk}`} unlocked`, sub: f.by === 'proof' ? 'Unlocked by kills with this gun.' : f.by === 'standing' ? 'Unlocked by your standing.' : f.by === 'mount' ? 'Your ship can mount it now.' : '', em: '⚙', act: 'prog', v: 'armoury', life: 8000, unlock: f.name || null, by: f.by || null }); this.cache.prog = null; }
    else if (f.type === 'mark') { this.toast({ small: 'Captain\'s Book', title: `${plural(f.n || 1, 'skill point')} earned`, sub: `${f.reason ? esc(String(f.reason)) + '. ' : ''}${plural(f.marks || 0, 'skill point')} to spend. <u>Open the Book</u>`, em: '✦', act: 'prog', v: 'book', life: 8000 }); this.cache.prog = null; }
    else if (f.type === 'goalAdded') this.cache.prog = null;
    else if (f.type === 'learned' || f.type === 'inked' || f.type === 'retrained' || f.type === 'unlearned') { this.cache.prog = null; if (f.type === 'inked') this.toast({ small: 'Captain\'s Book', title: `Kept forever: ${f.name || 'a skill'}`, sub: `Yours in every galaxy from now on.${f.cost ? ` ★ ${fmt(f.cost)}` : ''}`, em: '✦', life: 8000 }); else if (f.type === 'retrained') this.helmMsg(`Retrained: every skill point is back except the keystones'${f.cost ? `, for ${fmt(f.cost)}` : ''}.`, 'info'); else if (f.type === 'unlearned') this.helmMsg(`Undone: ${esc(f.name || 'the skill')}. The skill point is back.`, 'info'); }
    else if (f.type === 'rankUp') { const op = (f.opened || []).map(o => typeof o === 'string' ? o : o.name || o.what || '').filter(Boolean); this.toast({ small: 'Captain\'s rank', title: `Rank ${f.n}: ${f.name}`, sub: op.length ? `Unlocks: ${esc(op.join(' · '))}` : 'The yards know your name a little better.', em: '▲', life: 10000, soon: true }); this.cache.shipcard = null; }
    else if (f.type === 'rankGained' && f.gov === 'pir') this.toast({ small: 'The Table', title: `They call you ${f.title}`, sub: 'The pirates\' name for you: a stipend while you hold it, and the haven fences pay more. <u>Peoples</u>', em: '◆', cls: 'violet', life: 9000, act: 'peoples' });
    else if (f.type === 'rankLost' && f.gov === 'pir') this.helmMsg(`The Table no longer calls you ${esc(f.title || 'by your title')}.`);
    else if (f.type === 'rankGained') this.toast({ small: (GOVS[f.gov] || {}).name || 'A nation', title: `They call you ${f.title}`, sub: 'A title, and a stipend while you hold it.', em: '◆', life: 9000 });
    else if (f.type === 'rankLost') this.helmMsg(`${esc((GOVS[f.gov] || {}).short || 'They')} no longer call you ${esc(f.title || 'by your title')}: your standing has fallen.`);
    else if (f.type === 'renownArrive' && f.word && f.word !== 'unknown') this.helmMsg(`They know your name here: ${esc(f.word)}${f.mood ? `, and ${esc(f.mood)}` : ''}.`, 'info');
    else if (f.type === 'renownAct') { const who = f.people && f.people !== 'human' && LORE.SPECIES && LORE.SPECIES[f.people] ? An(LORE.SPECIES[f.people].name) + ' crew' : 'A crew', W = { flee: `${who} turns away at your name.`, seek: `${who} comes looking for you: they have heard the name.`, salvage: `${who} leaves the salvage to you.`, fuel: `${who} passes fuel across, for the name.`, sting: `${who} takes a shot at your name.`, warn: `${who} warns you off their ground.`, greet: `${who} hails you by name.`, scatter: 'The pack scatters at your name.', yield: `${who} strikes its colours at your name.`, cold: `${who} lies cold across your course, waiting: they know the name.`, shadow: `${f.gov && GOVS[f.gov] ? An(GOVS[f.gov].short) : 'A'} patrol has come in behind you: they know the name.` }[f.kind]; if (W && !this.titleOn) this.helmMsg(esc(W), 'info'); }
    else if (f.type === 'backupCall' && !this.titleOn) { this.helmMsg(`${esc(theName((f.e && (f.e.name || (SHIPS[f.e.type] || {}).name)) || 'A ship'))} is calling for backup: ${plural(f.n || 1, 'ship')} in about ${f.eta || 0} s. Cut the call: disable or destroy it.`); }
    else if (f.type === 'backupCut' && !this.titleOn) this.helmMsg('Call cut.', 'info');
    else if (f.type === 'backupArrive' && !this.titleOn) this.helmMsg(`${plural(f.n || (f.ships || []).length || 1, 'ship')} drop in to back them up.`);
    else if (f.type === 'nemesisRisen' && !this.titleOn) this.toast({ small: 'A nemesis rises', title: f.nem || 'Your nemesis', sub: 'They will dine out on this: a bigger crew, and a bigger price on them.', em: '☠', cls: 'violet', life: 9000 });
    else if (f.type === 'revenge' && !this.titleOn) { const r = this.revengeNow(this.S); this.toast(f.result === 'won' ? { small: 'Revenge', title: `${f.nem} is settled`, sub: 'The name is yours again.', em: '⚔', life: 9000 } : { small: 'Revenge', title: `${f.nem} is out there`, sub: r && r.sysName ? `Last seen in ${esc(r.sysName)}.` : 'Teller will watch for them.', em: '⚔', cls: 'violet', life: 9000 }); }
    else if (f.type === 'yardFit' && (f.ids || []).length) this.helmMsg(`The new ship came fitted with: ${esc(f.ids.map(id => (OUTFITS[id] || {}).name || id).join(', '))}.`, 'info');
    else if (f.type === 'counsel') this.helmMsg(`${AI_CAP}: you have answered ${esc(f.kind || 'these')} the same way three times. From now on I answer “${esc(f.label || f.opt || '')}” by your orders. <button class="link" data-act="orders">Change orders</button>`, 'info');
    else if (f.type === 'goalSuggest' && f.key && f.kind === 'arm') this.armSuggestFx(S, f);
    else if (f.type === 'goalSuggest' && f.key) { const { type, ...sg } = f; this.goalSug = sg; this.cache.prog = null; }
  }

  // ---- stand-in data (?progpreview only), from docs/PROGRESSION.md §2-§4, until the sim's calls land
  siInit() { this.si = { goals: [], gid: 0, marks: 4, learned: {}, inked: {}, keys: 0 }; return this.si; }
  siItem(S, key) {
    const [kind, a, b] = String(key).split(':'), rate = S.income.rate || 0, eta = (left) => left > 0 && rate > 1 ? left / rate : null;
    if (kind === 'hull' && SHIPS[a]) { const cost = act.shipPrice ? act.shipPrice(S, a) : SHIPS[a].cost, p = clamp(S.credits / cost, 0, 1); return { key, kind, name: SHIPS[a].name, cost, p, eta: eta(cost - S.credits), step: { name: p >= 1 ? 'flying to a yard that sells her' : `saving credits (${fmt(Math.min(S.credits, cost))} of ${fmt(cost)})` } }; }
    if (kind === 'arm') { const f = this.siArmoury(S).find(x => x.family === a), x = f && f.marks[(+b || 1) - 1]; if (!x) return { key }; const p = x.open ? clamp(S.credits / x.cost, 0, 1) : 0;
      return { key, kind, name: `${f.name} Mk ${MKN[x.mk]}`, cost: x.cost, p, eta: x.open ? eta(x.cost - S.credits) : null, step: x.open ? { name: `saving credits (${fmt(Math.min(S.credits, x.cost))} of ${fmt(x.cost)})` } : { name: x.lock } }; }
    if (kind === 'book') { const bk = this.siBook(S); let n = null; for (const br of bk.branches) n = n || br.nodes.find(x => x.id === a); if (!n) return { key }; return { key, kind, name: n.name, cost: n.cost, p: clamp(bk.marks / n.cost, 0, 1), eta: null, step: { name: n.state === 'locked' ? n.lock : `${plural(bk.marks, 'skill point')} of ${n.cost}` } }; }
    return { key };
  }
  siArmoury(S) {
    const m = MOUNT_ORD.indexOf(this.hullMount(S)), fitted = new Set((S.ship.bays || []).map(x => x.id).concat(S.ship.outfits || []));
    const out = []; for (const [family, name, line, mount, needs, maker, counters, cost, dps, desc] of SI_ARM) {
      const parent = needs ? out.find(f => f.family === needs) : null, mountOk = MOUNT_ORD.indexOf(mount) <= m;
      const marks = [1, 2, 3].map(mk => { const owned = fitted.has(`turret_${family}_${mk}`) || (family === 'blaster' && mk === 1 && fitted.has('blaster'));
        let open = true, lock = null, progress = [];
        if (mk === 1) { if (parent && !parent.marks[1].open) { open = false; lock = `Needs ${parent.name} Mk II open`; } else if (!mountOk) { open = false; lock = `Needs a ${P_MOUNT[mount]} mount (${PLAYER_SHIPS.filter(k => SI_MOUNT[k] === mount).map(k => SHIPS[k].name).join(', ')})`; } }
        else if (mk === 2) { open = family === 'blaster' || family === 'flak'; if (!open) { lock = `Unlocks at 15 kills with ${name}, or Known standing with the ${maker}`; progress = [{ what: 'kills', have: 0, need: 15 }, { what: `${maker} standing`, have: 0, need: 10 }]; } }
        else { open = false; lock = `${maker} Trusted, or 50 kills with ${name}`; progress = [{ what: `${maker} standing`, have: 0, need: 25 }]; }
        if (owned) open = true;
        return { mk, open, owned, cost: cost[mk - 1], dps: dps ? dps[mk - 1] : 0, lock: open ? null : lock, progress: open ? [] : progress }; });
      out.push({ family, name, line, mount, needs, maker, counters, desc, marks }); }
    return out;
  }
  siBook(S) {
    const si = this.si || this.siInit(), learned = si.learned, branches = SI_BOOK.map(([id, name, nodes]) => ({ id, name, nodes: nodes.map(([nid, nname, tier, desc, pair]) => {
      const inBranch = nodes.filter(x => learned[x[0]]).length, t1 = nodes.filter(x => x[2] === 1 && learned[x[0]]).length, cost = pair ? 3 : tier === 3 ? 2 : 1;
      let state = learned[nid] || si.inked[nid] ? 'learned' : 'open', lock = null;
      if (state === 'open') { if (tier === 2 && !t1) { state = 'locked'; lock = 'Needs a tier 1 skill in this branch'; } else if (tier === 3 && inBranch < 3) { state = 'locked'; lock = `Needs three skills in this branch (${inBranch} of 3)`; } else if (pair) { if (learned[pair]) state = 'excluded'; else if (!nodes.some(x => x[2] === 3 && learned[x[0]])) { state = 'locked'; lock = 'Needs this branch\'s tier 3 skill'; } else if (si.keys >= 2) { state = 'locked'; lock = 'Two keystones a galaxy: both are taken'; } } }
      return { id: nid, name: nname, tier, cost, desc, pair: pair || null, keystone: !!pair, state, lock, inked: !!si.inked[nid] }; }) }));
    return { marks: si.marks, keystonesMax: 2, keystonesUsed: si.keys, branches, respec: { can: true, cost: Math.round((S.income.rate || 10) * 600), where: '' }, ink: { can: !!(act.canAscend && act.canAscend(S)), stars: S.stars } };
  }
  siBookCall(name, id) {
    const si = this.si || this.siInit(), bk = this.siBook(this.S); let n = null; for (const b of bk.branches) n = n || b.nodes.find(x => x.id === id);
    if (name === 'learn') { if (!n || n.state !== 'open' || si.marks < n.cost) return false; si.marks -= n.cost; si.learned[id] = true; if (n.keystone) si.keys++; return true; }
    if (name === 'respec') { for (const b of bk.branches) for (const x of b.nodes) if (si.learned[x.id] && !x.keystone) { si.marks += x.cost; delete si.learned[x.id]; } return true; }
    if (name === 'ink') { if (!n || !bk.ink.can) return { ok: false, why: 'Skills are kept forever at the Far Gate, when it is open.' }; si.inked[id] = true; return true; }
    return false;
  }
}

// text helpers, for tests and for any module that puts names into sentences
export { gram, an, An, poss, theName, TheName };
