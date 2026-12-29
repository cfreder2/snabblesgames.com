// Far Gate Rising — the simulation. No DOM, no canvas: runs in Node for tests.
// A captain AI plays the game; the player can nudge it, override it, or take the helm.
import {
  SHIPS, OUTFITS, COMMODITIES, GOVS, JUMP_FUEL, SYSTEM_RADIUS, PIRATE_SHIPS, PLAYER_SHIPS,
  OUTFIT_TECH, SHIP_TECH, ratingName, LEGACY, ECON, REFITS, HULL_PATH, VALUE_W, JOBS,
  WORLD, LAW_GOVS, LEGAL, LEGAL_PIR, COMM, NPC_LOADOUT, GOV_FLEET, OUTFIT_GOV, BAY_PLAN, EVENTS, STORIES, STRINGS, RIVAL_NAMES, TRAITS, STRING_ALT,
  COMBAT, ARCH, DOCTRINE, EPITHETS, WARRANT_EPITHETS, AWAY, PRESTIGE, FIRSTBLOOD, MASTER, NEMESIS_NAMES, SPECIES_MIX, SPECIES_PACK,
} from './data.js';
import { FLIGHT, HOME } from './data.js';
import { SPECIES_DOCTRINE, PIRATE_CLASS } from './data.js';
import { NATION, PEOPLES, GOV_ORDER, RELATIONS, SPECIES_LOCAL, STATIONS } from './data.js'; // seven nations, great stations
import { MOUNTS, ARMOURY, ARMOURY_RULE, COVER, YARDWORK, YARD, GOALS, BOOK, COUNSEL, CARDS, HAGGLE, LEDGER, LEGACY_GONE, RATINGS, RANK, NATION_TITLES, RENOWN } from './data.js'; // round ten: progression
import { FLEETS, FLEET_CLASS, TITANS, TITAN_OF } from './data.js'; // round twelve: nation fleets and titans
import { PIRACY } from './data.js'; // round thirteen: cargo, plunder, the pirate path
import { ROCKS } from './data.js'; // asteroid fields: rocks that stop shots and give cover
import * as LORE_MOD from './lore.js';
import { buildGalaxy, bfsPath, planetPrice, mulberry, makeName, stocks, trades, illegalAt, hashStr, traitsFor } from './galaxy.js';
import * as TALE_MOD from './story.js'; // [story hook] the v2 story engine (docs/STORY_V2.md): world state, chapter beats, the Notice

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
let UID = 1;
const safe = (f, dflt = null) => { try { const v = f(); return v == null ? dflt : v; } catch (err) { return dflt; } };
// [story hook] STORY_V1: the five four-act arcs, retired (switched off, not deleted). TALE is the v2 engine in src/story.js; useTale(false) runs the sim without it.
const STORY_V1 = false; let TALE = TALE_MOD && typeof TALE_MOD.tick === 'function' ? TALE_MOD : null;
export function useTale(on) { TALE = on && TALE_MOD && typeof TALE_MOD.tick === 'function' ? TALE_MOD : null; return !!TALE; }

// ---------------------------------------------------------------- stats
export function legacyLv(S, id) { if (LEGACY_GONE[id]) return 0; return (S && S.legacy && S.legacy[id]) || 0; } // (round ten: the four percentage doctrines read 0; their stars are refunded on load)
export function refitLv(S, id) { return (S && S.refit && S.refit[id]) || 0; }

// Everything a ship can do, derived from hull + outfits + legacy + refits. Pure, so the
// shopping AI can ask "what if" without touching the real ship.
export function derive(type, outfits, S, enemyScale = 1, npc) {
  const b = SHIPS[type];
  // `npc` says outright; otherwise a player hull is the player's, and so is whatever the flagship is
  const player = npc != null ? !npc : (b.role === 'player' || !!(S && S.ship && S.ship.type === type && S.ship.team === 'player'));
  // for NPCs the scale is a number (hull and shield; damage at half the excess) or { hp, dmg }
  const eHp = typeof enemyScale === 'object' ? enemyScale.hp : enemyScale;
  const eDmg = typeof enemyScale === 'object' ? enemyScale.dmg : (enemyScale > 1 ? 1 + (enemyScale - 1) * 0.5 : 1);
  // (round ten: yard work belongs to the hull, so it counts only for the flagship's own type; Lone Wolf is a Book keystone)
  const yd = player && S && S.ship && S.ship.type === type && S.ship.yard && S.ship.yard.length ? S.ship.yard : null, yk = k => (yd ? yd.reduce((a, id) => a + ((YARDWORK[id] || {})[k] || 0), 0) : 0), lw = player ? nodeK(S, 'loneWolf', 1) : 1;
  const bs = player && S ? bookStats(S) : null; // round fourteen: the Captain's Book on the ship's own numbers
  const gM = player ? (1 + 0.1 * legacyLv(S, 'gunnery')) * (1 + REFITS.arms.per * refitLv(S, 'arms')) * (1 + yk('dmg')) * lw * (1 + (bs ? bs.dmg : 0)) : 1;
  const pM = player ? (1 + 0.1 * legacyLv(S, 'plating')) * (1 + REFITS.hull.per * refitLv(S, 'hull')) * (1 + yk('hp')) * lw : eHp;
  const d = {
    hull: b.hull, shield: b.shield, speed: b.speed, accel: b.accel, turn: b.turn, cargo: b.cargo, fuel: b.fuel,
    mass: 0, space: b.space, guns: b.guns, regen: 1, dps: 0, shieldDps: 0, weapons: [], bunks: 2 + Math.floor(b.cargo / 12),
    scoop: 0, mapper: 0, pod: 0, autodoc: 0, board: 0, burst: 0, scan: player ? 1 : 0,
    bayN: 0, bays: b.turrets || 1, turretDps: 0, mend: 0, marines: 0, conceal: 0, mines: 0, emp: 0, drones: 0, droneLv: 0, droneDps: 0,
  };
  const cnt = {};
  let spd = 0, acc = 0, trn = 0;
  for (const k of outfits) {
    const o = OUTFITS[k]; if (!o) continue;
    cnt[k] = (cnt[k] || 0) + 1;
    d.mass += o.mass;
    if (o.kind === 'weapon') {
      d.weapons.push(k);
      const dmg = o.dmg * gM * (player ? 1 : eDmg);
      d.dps += dmg / o.reload; d.shieldDps += dmg * (o.shieldBonus || 1) / o.reload;
    }
    if (o.bay) d.bayN++;
    if (o.mines) d.mines += o.mines; if (o.emp) d.emp = Math.max(d.emp, o.emp);
    if (o.drones) { const W = COMBAT.weapons.drone, add = W.dps[(o.mk || 1) - 1] * o.drones * W.weight * gM * (player ? 1 : eDmg); d.drones += o.drones; d.droneLv = Math.max(d.droneLv, o.mk || 1); d.dps += add; d.droneDps += add; d.shieldDps += add; } // (a drone bay's guns count in the ship's paper strength, at a discount: they die)
    if (o.kind === 'turret') {
      const dmg = (player || o.dmg0 == null ? o.dmg : o.dmg0) * gM * (player ? 1 : eDmg); // (NPC loadouts keep the old turret figures: dmg0)
      d.dps += dmg / o.reload; d.turretDps += dmg / o.reload; d.shieldDps += dmg * (o.shieldBonus || 1) / o.reload;
    }
    if (o.mend) d.mend += o.mend; if (o.marines) d.marines += o.marines; if (o.conceal) d.conceal += o.conceal;
    if (o.cold) d.cold = Math.max(d.cold || 0, o.cold); if (o.salvage) d.salvage = Math.max(d.salvage || 0, o.salvage); if (o.hive) d.hive = 1; // (round ten: three signature modules)
    if (o.shield) d.shield += o.shield;
    if (o.hull) d.hull += o.hull;
    // engines only: a weapon's `speed` is its projectile's
    if (o.kind !== 'weapon' && o.kind !== 'turret') { if (o.speed) spd += o.speed; if (o.accel) acc += o.accel; if (o.turn) trn += o.turn; }
    if (o.cargo) d.cargo += o.cargo;
    if (o.fuel) d.fuel += o.fuel;
    if (o.regen) d.regen += o.regen;
    if (o.bunks) d.bunks += o.bunks;
    if (o.scan) d.scan += o.scan;
    if (o.scoop) d.scoop = 1; if (o.mapper) d.mapper = 1; if (o.pod) d.pod = 1;
    if (o.autodoc) { d.autodoc = 1; d.mend += 0.01; } if (o.board) d.board = 1; if (o.burst) d.burst = 1;
  }
  d.hull = Math.round(d.hull * pM * (1 + (bs ? bs.hull : 0))); d.shield = Math.round(d.shield * pM * (1 + (bs ? bs.shield : 0)));
  const drive = player ? (1 + REFITS.drive.per * refitLv(S, 'drive')) * (1 + yk('speed')) * (1 + (bs ? bs.speed : 0)) : 1;
  d.speed *= (1 + spd) * drive; d.accel *= (1 + acc) * drive; d.turn *= (1 + trn) * drive;
  if (player) {
    d.cargo = Math.round(d.cargo * (1 + REFITS.holds.per * refitLv(S, 'holds')) * (1 + yk('cargo')) * (1 + (bs ? bs.cargo : 0)));
    d.scan *= (1 + REFITS.sensors.per * refitLv(S, 'sensors')) * (1 + yk('scan'));
  }
  d.cnt = cnt; d.dmgMult = player ? gM : eDmg;
  d.jumpCost = JUMP_FUEL * (player ? Math.max(0.3, 1 - 0.08 * legacyLv(S, 'pathfind')) * nodeK(S, 'pathfinder', 1) : 1) * (S && S.gal && S.gal.traitIds && S.gal.traitIds.includes('sparse') ? 1.35 : 1);
  return d;
}

export function fits(type, outfits, key) {
  const b = SHIPS[type], o = OUTFITS[key];
  if (o.bay && o.mount && b.mount && mountIx(o.mount) > mountIx(b.mount)) return false; // round ten: a bay takes a family of its hull's mount class or smaller
  const d = derive(type, outfits, null);
  if (o.bay && d.bayN >= (b.turrets || 1)) return false;
  if (d.mass + o.mass > b.space) return false;
  if (o.kind === 'weapon' && d.weapons.length >= b.guns) return false;
  if (o.max && (d.cnt[key] || 0) >= o.max) return false;
  return true;
}

// Combat power: the one number danger, pirate sizing and fight-or-flight all read.
export const powerOf = d => Math.sqrt(Math.max(d.dps, 1.5) * (d.hull + d.shield));

// One number for "how good is this build", used by the shopping AI. A product of powers, so
// log(value) differences compare fairly across outfits, hulls and refits.
export function valueOf(type, outfits, S, policy = 'trader') {
  const d = derive(type, outfits, S);
  const w = VALUE_W[policy] || VALUE_W.trader;
  const P = Math.sqrt(Math.max(d.dps, 1.5) * (d.hull + d.shield * 1.1));
  const spd = d.speed + d.accel * 0.4 + d.turn * 12;
  let v = Math.pow(P, w.power) * Math.pow(12 + d.cargo, w.cargo) * Math.pow(spd, w.speed) * Math.pow(d.scan, w.scan) * Math.pow(d.fuel, w.fuel);
  v *= 1 + 0.03 * ((d.regen - 1) / 0.6) + 8 * d.mend + w.board * d.board + (w.marines || 0) * d.marines * d.board + w.scoop * d.scoop + 0.02 * d.mapper + 0.04 * d.burst + 0.01 * d.pod + VALUE_W.gear.emp[0] * Math.min(1, d.emp) + VALUE_W.gear.emp[1] * d.emp + VALUE_W.gear.mines[0] * Math.min(1, d.mines) + VALUE_W.gear.mines[1] * d.mines;
  return v;
}
// In a galaxy at war the yards are on a war footing: new hulls and refits cost more.
export const yardLevy = S => { const t = S && S.gal && S.gal.traitIds; return t ? 1 + (t.includes('war') ? WORLD.warLevy : 0) + (t.includes('plague') ? WORLD.plagueLevy : 0) : 1; };
export const hullPrice = (S, k) => Math.round(SHIPS[k].cost * yardLevy(S));
export function refitCost(S, id) { const R = REFITS[id]; return Math.round(R.base * Math.pow(R.growth, refitLv(S, id)) * yardLevy(S)); }
const refitSpent = S => Object.keys(REFITS).reduce((a, id) => { const R = REFITS[id]; return a + R.base * (Math.pow(R.growth, refitLv(S, id)) - 1) / (R.growth - 1); }, 0);
export const shipValue = (S) => { const sh = S.ship; return SHIPS[sh.type].cost * 0.65 + sh.outfits.reduce((a, k) => a + OUTFITS[k].cost * (OUTFITS[k].bay ? ECON.bayWorth : 0.6), 0) + bayLvSpent(sh) * ECON.bayWorth + refitSpent(S) * 0.3; };

// ---------------------------------------------------------------- economy
export const rich = S => 1 + ECON.richPerGalaxy * S.galIndex;
const bigHull = type => clamp((SHIPS[type].len - 100) / 220, 0, 1);
// A big hull makes a stately passage: in transit she cruises at this share of her speed (fights and flight are flown flat out).
export const cruiseK = S => 1 - COMBAT.cruise * bigHull(S.ship.type);
const tradeMult = S => (1 + 0.12 * legacyLv(S, 'trade')) * (COMBAT.orderPay[S.policy] || 1) * (1 + (COMBAT.bigShip + (COMBAT.restPay[S.policy] || 0)) * bigHull(S.ship.type));
const payMult = S => tradeMult(S) * rich(S);
// Credits per second a ship of this worth is meant to earn; jobs are priced from it.
export function stageRate(S) { return ECON.rate0 * Math.pow(Math.max(shipValue(S), 7000) / 7000, ECON.rateExp) * rich(S); }
// Seconds for a run of `jumps` hyperjumps and a landing, for this ship.
const jumpSpoolT = S => (1.5 + Math.min(COMBAT.jumpSpool[1], COMBAT.jumpSpool[0] * Math.pow(SHIPS[S.ship.type].len / 100, 2))) * (hasTrait(S, 'sparse') ? 1.6 : 1) * (1 + (COMBAT.ladenSpool || 0) * bigHull(S.ship.type) * clamp(cargoUsed(S.ship) / Math.max(1, S.ship.d.cargo), 0, 1));
const portWork = (S, tons, buys = 0) => COMBAT.portBase + Math.min(COMBAT.portSecs[1] + (COMBAT.portBig || 0) * bigHull(S.ship.type), tons / COMBAT.portSecs[0] + buys * 1.5);
// ... the passage at cruise, a spool per jump, the run in, and the stay in port at the far end (`tons` across the dock there)
// (a laden big hull is slower still in transit: COMBAT.laden, by how full the hold is; the run is planned at that speed and the cargo pays for it, COMBAT.ladenPay)
const ladenK = S => 1 - (COMBAT.laden || 0) * bigHull(S.ship.type) * clamp(cargoUsed(S.ship) / Math.max(1, S.ship.d.cargo), 0, 1);
const tripTime = (S, jumps, tons = 0) => { const v = S.ship.d.speed * cruiseK(S) * (tons > 0 ? 1 - (COMBAT.laden || 0) * bigHull(S.ship.type) * clamp(tons / 2 / Math.max(1, S.ship.d.cargo), 0, 1) : 1); return jumps * (4200 / v + jumpSpoolT(S) + 2) + 2600 / v + 4 + portWork(S, tons); };

// ---------------------------------------------------------------- creation
export function makeShip(type, outfits, team, S, scale = 1, npc) {
  if (npc == null) npc = team !== 'player';
  const d = derive(type, outfits, S, scale, npc);
  return syncBays({ npc, scale,
    id: UID++, type, team, outfits: outfits.slice(), x: 0, y: 0, vx: 0, vy: 0, ang: -Math.PI / 2,
    hull: d.hull, hullMax: d.hull, shield: d.shield, shieldMax: d.shield,
    fuel: d.fuel, cargo: {}, ammo: {}, cd: d.weapons.map(() => Math.random() * 0.3), d,
    thrust: 0, disabled: false, dead: false, flash: 0, target: null, ai: { evade: 0, strafe: 1 }, name: null, bounty: 0,
  });
}
// Bays: `ship.bays` is one entry per slot, in slot order, `{ slot, id, ang, cd, ammo }` (id null =
// empty). The ids are also in ship.outfits (that list is what derive, the shops and the insurers
// read); this keeps the two in step and remembers which slot each sits in. `ship.turrets` is the same array.
export function syncBays(ship, order) {
  const n = SHIPS[ship.type].turrets || 1, old = ship.bays || [], left = ship.outfits.filter(k => OUTFITS[k] && OUTFITS[k].bay);
  const bays = [];
  for (let i = 0; i < n; i++) {
    const b = old[i] && old[i].slot === i ? old[i] : { slot: i, id: null, ang: ship.ang || 0, cd: 0, ammo: 0, lvl: 0 };
    const keep = order ? order[i] : b.id, j = keep ? left.indexOf(keep) : -1;
    if (j >= 0) { left.splice(j, 1); if (b.id !== keep) { b.id = keep; b.cd = 0; b.lvl = 0; b.mw = 0; b.ammo = OUTFITS[keep].ammoMax || 0; } } else { b.id = null; b.lvl = 0; b.mw = 0; }
    bays.push(b);
  }
  for (const b of bays) if (!b.id && left.length) { b.id = left.shift(); b.cd = 0; b.lvl = 0; b.mw = 0; b.ammo = OUTFITS[b.id].ammoMax || 0; }
  for (const k of left) ship.outfits.splice(ship.outfits.lastIndexOf(k), 1); // more than the hull has bays for: cannot happen through the shops
  for (const b of bays) if (b.id) b.blown = false; // (a mount shot away stays `blown` until something is fitted there again)
  ship.bays = ship.turrets = bays;
  return ship;
}
// Bay refit levels: a Mk III fitting worked on in its bay (bay.lvl, 0..ECON.bayLevels). Each level
// adds ECON.bayLvStat of the fitting's own figures. Applied on top of derive(), for the real ship only.
function bayLevels(ship) {
  const d = ship.d;
  for (const b of ship.bays) {
    if (!b.id || !(b.lvl || b.mw)) continue;
    const o = OUTFITS[b.id], k = bayK(b);
    if (o.kind === 'turret') { const add = o.dmg * (d.dmgMult || 1) / o.reload * k; d.dps += add; d.turretDps += add; d.shieldDps += add * (o.shieldBonus || 1); continue; }
    if (o.cargo) d.cargo += Math.round(o.cargo * k); if (o.fuel) d.fuel += o.fuel * k; if (o.shield) d.shield += Math.round(o.shield * k); if (o.hull) d.hull += Math.round(o.hull * k);
    if (o.regen) d.regen += o.regen * k; if (o.mend) d.mend += o.mend * k; if (o.scan) d.scan += o.scan * k;
    if (o.speed) { d.speed *= 1 + o.speed * k; d.accel *= 1 + (o.accel || 0) * k; }
  }
}
export function bayLevelCost(S, slot) {
  if (!S._oldRefits) return null; // round ten: bay levels are retired (refunded on load); yard work replaces them
  const b = S.ship.bays[slot], o = b && b.id ? OUTFITS[b.id] : null;
  if (!o || o.mk !== 3 || (b.lvl || 0) >= ECON.bayLevels) return null;
  return Math.round(Math.max(o.cost * ECON.bayLvCost, stageRate(S) * ECON.bayLvSecs) * Math.pow(ECON.bayLvGrowth, b.lvl || 0));
}
// (what the levels are worth is reckoned from the fitting's price alone, so a ship's worth does not feed on itself)
const bayLvSpent = ship => ship.bays.reduce((a, b) => { if (!b.id || !b.lvl) return a; const c = OUTFITS[b.id].cost * ECON.bayLvCost; return a + c * (Math.pow(ECON.bayLvGrowth, b.lvl) - 1) / (ECON.bayLvGrowth - 1); }, 0);
function upgradeBay(S, slot) {
  const cost = bayLevelCost(S, slot); if (cost == null || S.credits < cost) return false;
  const sh = S.ship, b = sh.bays[slot]; spend(S, cost); rebate(S, cost, { bay: true }); b.lvl = (b.lvl || 0) + 1; refreshShip(sh, S);
  S.stats.buys = (S.stats.buys || 0) + 1; S.stats.bayBuys = (S.stats.bayBuys || 0) + 1; S.stats.bayLevels = (S.stats.bayLevels || 0) + 1;
  tell(S, 'log.bay', { name: OUTFITS[b.id].name, n: b.lvl }, `Bay refit: ${OUTFITS[b.id].name}, level ${b.lvl}.`, 'buy'); S.fx.push({ type: 'purchase', what: 'baylevel', id: b.id, slot, lvl: b.lvl }); dockNote(S, 'purchases', { kind: 'baylevel', id: b.id, name: `${OUTFITS[b.id].name} level ${b.lvl}`, cost });
  return true;
}
// A new hull keeps the work done on fittings that came across with it.
function carryLevels(from, to) {
  for (const o of from.bays) if (o.id && o.lvl) { const n = to.bays.find(x => x.id === o.id && !x.lvl); if (n) n.lvl = o.lvl; }
}
const refreshShip = (ship, S, keepFrac = true) => {
  const hf = ship.hull / ship.hullMax, sf = ship.shield / Math.max(1, ship.shieldMax);
  syncBays(ship);
  ship.d = derive(ship.type, ship.outfits, S, ship.scale || 1, ship.npc); bayLevels(ship);
  ship.hullMax = ship.d.hull; ship.shieldMax = ship.d.shield;
  if (ship.plate) ship.hullMax = Math.round(ship.hullMax * (1 - ship.plate)); // hull plate cut away by salvagers, until a yard replaces it
  ship.hull = keepFrac ? ship.d.hull * hf : ship.d.hull; ship.shield = keepFrac ? ship.d.shield * sf : ship.d.shield;
  ship.cd = ship.d.weapons.map(() => 0);
  for (const k of ship.d.weapons) if (OUTFITS[k].ammoMax && ship.ammo[k] == null) ship.ammo[k] = OUTFITS[k].ammoMax;
  ship.fuel = Math.min(ship.fuel, ship.d.fuel);
};
export const cargoUsed = ship => Object.values(ship.cargo).reduce((a, c) => a + c.tons, 0);

export function newGame(opts = {}) {
  const S = {
    version: 1, t: 0, day: 1, speed: 1, seed: opts.seed ?? ((Math.random() * 1e9) | 0),
    legacy: {}, stars: 0, galIndex: 0, credits: 2000, policy: 'trader', paused: false, refit: {},
    auto: { shop: true, ships: true, missions: true, hold: false, fleet: true, tribute: true, smuggle: false, decide: false, upgrades: false }, nerve: 'steady',
    record: { crimes: 0, fines: 0, smuggled: 0, captures: 0, tributePaid: 0, rescues: 0, lawKilled: 0, tradersKilled: 0 }, fleetOrder: 'defend', dayN: 1,
    helmBonus: { dmg: WORLD.helmDmg, evade: WORLD.helmEvade, board: WORLD.helmBoard },
    stats: { kills: 0, jobs: 0, jumps: 0, earned: 0, spent: 0, deaths: 0, discovered: 0, tonsMoved: 0, bountyEarned: 0, galaxies: 0, buys: 0, finds: 0, by: {} },
    log: [], missions: [], boards: {}, story: { act: 0, done: false, offered: false }, landings: 0,
    ents: [], shots: [], fx: [], mode: 'space', ap: { phase: 'start', timer: 0, route: [], goal: null, note: 'Plotting a course' },
    manual: false, keys: {}, income: { rate: 0, slow: 0, acc: 0, win: 0 }, sel: null, hold: false, dockedAt: null, spawnT: 10, followPrompt: null,
    sysId: 0, gal: null, lastDock: 0,
  };
  S.rng = mulberry(S.seed ^ 0x9e3779b9);
  S.standing = standingPreset(opts.standing || envStanding(), 'trader', 'steady'); S.declined = []; orders(S);
  S.goals = []; S.saving = { on: true }; S.retired = {}; S.counselLog = {}; S.realT = 0; // round ten: the goal queue, the store's star, Standing Counsel
  S.shipName = safe(() => LORE.shipName('none', LORE.rngFrom(hash2(S.seed, 77)))) || 'Wayfarer'; // the flagship has a name of her own, whatever hull she is
  startGalaxy(S, 0, true);
  return S;
}

export function startGalaxy(S, index, first = false) {
  const seed = (S.seed + index * 7919) | 0;
  S.gal = buildGalaxy(index, seed);
  S.galIndex = index; S.sysId = S.gal.start; S.missions = []; S.boards = {};
  S.story = { act: 0, done: false, offered: false }; setStoryArc(S);
  // the world: standing, fleet, hails, events, strings, the rival. All of it is left behind at the Rift.
  S.rep = { ...WORLD.repStart }; S.perks = {}; S.fleet = []; S.hail = null; S.lastHail = null; S.events = []; S.leads = []; S.tribute = []; S.siege = null; S.duel = null; S.distress = null;
  S.strings = {}; for (const g of LAW_GOVS) if (STRINGS[g]) S.strings[g] = { step: 0, branch: null, done: false };
  for (const g of ['none', 'pir']) if (STRINGS[g]) S.strings[g] = { step: 0, branch: null, done: false };
  S.rival = { name: 'Captain ' + RIVAL_NAMES[hashStr('r' + S.seed + ':' + index) % RIVAL_NAMES.length], won: 0, lost: 0, meets: 0, nextT: S.t + 900 };
  { const rv = safe(() => LORE.rival(hashStr('r' + S.seed + ':' + index), S.rival.name)); if (rv) { S.rival.persona = rv.persona; S.rival.label = rv.label; S.rival.intro = rv.intro; } }
  S.gone = {}; S.met = S.met || {};
  S.mines = []; S.towed = null; S.packDue = null; S.fight = null; S.lastFight = null; S.contest = null; S.lastContest = null; S.tm = null; S.beatenT = -1e9; S.decision = null; S.skirmish = null; S.repair = null; S.helmEdge = { on: false, dmg: WORLD.helmDmg, evade: WORLD.helmEvade, dealt: 0, spared: 0 };
  S.nemeses = []; S.friends = []; S.control = {}; S.cans = S.pods = []; S.encounter = null; S.boarding = null; S.huntT = S.t + 600; S.saga = S.saga || []; S.emgT = {};
  S.hailCd = 0; S.eventT = S.t + 90; S.distressT = S.t + 500; S.rumourT = S.t + 240; S.foe = null; S.fleetTarget = null; S.pool = null; S.lastDockReport = null; S.barRumour = null; S.haggle = null; S.aloneT = 0; S.hot = {};
  refreshAccess(S);
  S.armoury = { proof: {}, open: {}, threats: {}, t0: S.t }; S.book = { marks: 0, earned: 0, spent: {}, keys: [], undo: null, got: {} }; S.ledger = { t: 0, ports: {} }; S.allowance = 0; S.rank = { xp: 0, n: 0, got: {} }; S.titles = {}; if (!first) S.goals = (S.goals || []).filter(g => g.key === 'ladder' && !g.done); /* (R5-2: a standing goal crosses the Gate with the captain) */ // round ten: per galaxy (inked nodes are kept in S.legacy.ink)
  S.refit = {}; S.huntDry = {}; S.course = null; S.lastDock = S.t; S.landings = 0; S.killsAtStart = S.stats.kills; S.runStart = { earned: S.stats.earned || 0, felled: ((S.stats.f12 || {}).felled) || 0, t: S.t || 0 }; S.goal = null;
  S.credits = first ? Math.round(2000 * Math.pow(3, legacyLv(S, 'purse'))) : purseFor(S, index);
  S.ship = makeShip('wren', ['blaster', 'turret_blaster_1'], 'player', S);
  S.ship.outfits.push('pod'); refreshShip(S.ship, S, false);
  S.reach = { day0: S.day || 0, hulls: ['wren'] }; // this Reach's own clock (Day 1 is its first day) and the hulls flown in it, oldest first: the Far Gate plays them back
  S.ship.ammo = {};
  if (legacyLv(S, 'letters')) for (const g of LAW_GOVS) S.rep[g] = Math.max(S.rep[g], 12);
  if (legacyLv(S, 'heirloom') && S.heirloom && OUTFITS[S.heirloom] && OUTFITS[S.heirloom].kind === 'turret') { const i = S.ship.outfits.indexOf('turret_blaster_1'); if (i >= 0) { S.ship.outfits[i] = S.heirloom; syncBays(S.ship, [S.heirloom]); refreshShip(S.ship, S, false); } }
  if (legacyLv(S, 'wingman') && !first) { const z = sized(S, GOV_FLEET.none, 0.6), day = stageRate(S) * 90; S.fleet.push({ id: UID++, key: 'old-comrade', type: z.type, outfits: npcOutfits(z.type), scale: z.scale, name: 'Old Comrade', kind: 'hired', fee: Math.max(10, Math.round(day * WORLD.escortFee * 0.3)), hf: 1, power: Math.round(z.power), rank: z.rank.trim() }); }
  S.ent = null; S.ents = []; S.shots = [];
  const sys = S.gal.systems[S.sysId];
  const pl = sys.planets.find(p => p.inhabited && p.services && p.services.ship) || sys.planets.find(p => p.inhabited);
  S.ship.x = pl.x; S.ship.y = pl.y;
  S.home = { planet: pl.id, sys: pl.sys, name: pl.name, since: S.day || 1 }; S.hangar = []; S.warehouse = {}; S.homeUp = {}; S.orders = []; S.reserved = 0; S.offer = null; S.offerSeen = {}; S.handover = null; S.fleetLedger = null; S._hd = null; S._up = null;
  S.mode = 'docked'; S.dockedAt = pl; S.ap = { phase: 'docked', timer: 3, route: [], goal: null, note: 'Docked' };
  S.ship.yard = []; armInit(S);
  tell(S, 'log.welcome', { galaxy: S.gal.name, ship: SHIPS.wren.name }, `Welcome to ${S.gal.name}. The ${SHIPS.wren.name} is fuelled and the stars are open.`, 'info');
  if (!first) { S.arrivalHold = true; pl.visitedOnce = true; } // round eleven (R4-10): the captain arrives with the purse the Far Gate panel promised: no cargo and no survey fee on the arrival pad; trade starts at the first launch
  dockActions(S, pl, true);
  if (TALE) TALE.init(S, first); // [story hook] the tale's part of this Reach (its world state W is kept across the crossing)
  gateLight(S);
}

// A lighthouse by the Far Gate (a landmark, not a port: sys.landmarks, as the capitals' jump points have). Reads where the story put the Gate; touches nothing of the story's.
function gateLight(S) {
  const g = S.story2 && S.story2.R && S.story2.R.gate; if (!g || g.sys == null || !S.gal.systems[g.sys]) return;
  const s = S.gal.systems[g.sys], L = s.landmarks || (s.landmarks = []); if (L.some(l => l.gate)) return;
  const a = Math.atan2(g.y, g.x) + 0.11; L.push({ kind: 'relay', gate: true, big: STATIONS.relay, diameter: STATIONS.kinds[STATIONS.relay].diameter, to: null, x: Math.cos(a) * Math.hypot(g.x, g.y), y: Math.sin(a) * Math.hypot(g.x, g.y) });
}
export function logMsg(S, text, kind = 'info') {
  text = tidyText(text); // round ten: articles before a vowel, a name not said twice
  S.log.unshift({ t: S.t, day: S.day, text, kind });
  if (S.log.length > 80) S.log.length = 80;
}
// `basis` is what the thing sold cost us: income and lifetime earnings count profit, not turnover.
const earn = (S, n, kind, basis = 0) => {
  S.credits += n; const net = n - basis;
  if (net > 0) { S.stats.gross = (S.stats.gross || 0) + net; S.earnT = S.t; }
  S.stats.earned += net; S.income.acc += net; if (kind === 'bounty') S.stats.bountyEarned += net;
  if (net > 0 && S.ship && S.gal) xpGain(S, net / Math.max(1, stageRate(S)), kind); // round ten: XP is seconds of what the ship is meant to earn
  const by = S.stats.by || (S.stats.by = {}); by[kind] = (by[kind] || 0) + net;
  if (net > 0 && S.book && hasNode(S, 'allowance')) S.allowance = (S.allowance || 0) + net * BKN.allowance.k; // round eleven: the Allowance node's share of what comes in (it was never paid in before)
};
const spend = (S, n) => { S.credits -= n; S.stats.spent += n; };
export const purseFor = (S, index) => Math.round(2000 * Math.pow(3, legacyLv(S, 'purse')) * (index === 0 ? 1 : 1 + index * 0.4));
const sysOf = S => S.gal.systems[S.sysId];

// ---------------------------------------------------------------- markets
// A port's market depth: populous worlds absorb a big hold, outposts do not.
const satK = pl => ECON.satK / (0.6 + (pl.pop || 3) / 18);
const satF = (sat, k) => 1 - clamp(sat * k, -0.35, 0.5);
export function priceAt(S, pl, comm) {
  const base = basePrice(S, pl, comm);
  const sat = (pl.sat && pl.sat[comm]) || 0;
  return Math.max(8, Math.round(base * satF(sat, satK(pl))));
}
const LOT = 4; // tons per transaction: prices move as a hold is bought or sold
function sellCargo(S, pl) {
  let total = 0, tons = 0, basis = 0; const soldIds = [];
  for (const [id, c] of Object.entries(S.ship.cargo)) {
    if (c.mission != null || !trades(pl, id)) continue;
    pl.sat = pl.sat || {};
    if (COMM[id].illegal) { S.record.smuggled += c.tons; repAdd(S, 'pir', 0.4); }
    let left = c.tons, gain = 0;
    while (left > 0) { const n = Math.min(LOT, left); gain += priceAt(S, pl, id) * n; pl.sat[id] = (pl.sat[id] || 0) + n * nodeK(S, 'bulk', 1); left -= n; }
    const cost = (c.cost || 0) * c.tons;
    gain = Math.round((gain + Math.max(0, gain - cost) * (payMult(S) * (1 + (COMBAT.ladenPay || 0) * bigHull(S.ship.type)) * (1 + ledgerK(S)) - 1)) * (pl.sourT > S.t ? COMBAT.haggleHard.sour : 1) * (hasNode(S, 'merchantPrince') && (S.rep[pl.gov] ?? 0) >= 25 ? BOOK.nodes.merchantPrince.k : 1) * (1 + RENOWN.premium * ((pl.people || 'human') === 'human' ? loved(S, pl.gov) : 0))); // (round ten: Teller's ledger on the margin; merchants who love you pay to be seen with you)
    gain = hotSale(S, pl, id, c, gain);
    total += gain; tons += c.tons; basis += Math.min(cost, gain); soldIds.push(id);
    delete S.ship.cargo[id];
  }
  if (total) {
    const profit = total - basis, big = stageRate(S) * WORLD.haggleMin;
    S.haggle = profit >= big && (NATION[pl.gov] || {}).haggle !== false ? { id: UID++, planet: pl.id, name: pl.name, profit: Math.round(profit), gain: Math.round(profit * WORLD.haggleShare), loss: Math.round(profit * WORLD.haggleLoss), odds: WORLD.haggleLuck, until: S.t + WORLD.haggleT, hard: { gain: Math.round(profit * COMBAT.haggleHard.share), loss: Math.round(profit * COMBAT.haggleHard.loss), odds: COMBAT.haggleHard.luck, sour: COMBAT.haggleHard.sour, sourSecs: COMBAT.haggleHard.sourT }, options: ['take', 'press', 'hard'] } : null;
    if (S.haggle) { haggleMood(S, pl, S.haggle, soldIds); if (S.haggle.card) S.fx.push({ type: 'haggle', planet: pl.id, mood: S.haggle.mood }); } // (round ten: a card only when the mood makes it a choice; S.haggle stays for the dock strip)
  }
  if (total) { earn(S, total, 'trade', basis); S.stats.tonsMoved += tons; if (S.lastDockReport) { S.lastDockReport.sold += total; S.lastDockReport.profit += total - basis; S.lastDockReport.tons = (S.lastDockReport.tons || 0) + tons; } if (S.t < 3600) logMsg(S, `Sold ${tons}t of cargo at ${pl.name} for ${fmt(total)}.`, 'trade'); }
  return total;
}
function buyCargo(S, pl, id, tons) {
  if (!trades(pl, id) || S.loading) return 0; // (a save being loaded plans its trip but buys nothing: the purse it wakes with is the purse it saved)
  tons = Math.min(tons, S.ship.d.cargo - cargoUsed(S.ship));
  let got = 0, paid = 0;
  pl.sat = pl.sat || {};
  while (got < tons) {
    const n = Math.min(LOT, tons - got), p = priceAt(S, pl, id);
    const m = Math.min(n, Math.floor(S.credits / p)); if (m <= 0) break;
    spend(S, p * m); paid += p * m; got += m; pl.sat[id] = (pl.sat[id] || 0) - m * 0.6;
    if (m < n) break;
  }
  if (got <= 0) return 0;
  if (S.lastDockReport) S.lastDockReport.bought += paid;
  const cur = S.ship.cargo[id] || { tons: 0, cost: 0 };
  S.ship.cargo[id] = { tons: cur.tons + got, cost: (cur.cost * cur.tons + paid) / (cur.tons + got) };
  return got;
}
// What a hold of `free` tons would carry from `pl` to `dest`: best goods first, each less
// worth carrying as its two markets move.
function tradePlan(S, pl, dest, free, budget) {
  const known = dest.visitedOnce, kh = satK(pl), kd = satK(dest);
  const st = COMMODITIES.filter(c => (!c.illegal || S.auto.smuggle) && trades(pl, c.id) && trades(dest, c.id)).map(c => ({
    id: c.id, tons: 0, bh: basePrice(S, pl, c.id), sh: (pl.sat && pl.sat[c.id]) || 0,
    bd: (known ? planetPrice(dest, c.id, S.day) : c.base * 0.95) * eventMultAt(S, dest, c.id, true), sd: known ? ((dest.sat && dest.sat[c.id]) || 0) : 0,
  }));
  let profit = 0, cost = 0, left = free; const step = Math.max(1, Math.ceil(free / 12));
  while (left > 0) {
    let best = null, bs = 0, bn = 0, bb = 0, bm = 0;
    for (const c of st) {
      const buy = c.bh * satF(c.sh - 0.3 * step, kh);
      const n = Math.min(step, left, Math.floor((budget - cost) / buy)); if (n <= 0) continue;
      const m = c.bd * satF(c.sd + 0.5 * n, kd) - buy;
      if (m * n > bs) { bs = m * n; best = c; bn = n; bb = buy; bm = m; }
    }
    if (!best || bm < 2) break;
    best.tons += bn; best.sh -= 0.6 * bn; best.sd += bn; profit += bs; cost += bb * bn; left -= bn;
  }
  return { profit, cost, lots: st.filter(c => c.tons > 0).map(c => [c.id, c.tons]) };
}
function loadLots(S, pl, lots, dest) {
  if (S.arrivalHold) return 0;
  if (S.policy === 'hunter' && raidOn(S)) return 0; // round thirteen: a raider keeps her hold for what she takes
  if (lots.length && !maySpend(S, 'upkeep')) { declineNote(S, 'cargo', 'buy cargo to trade', 'your Spending order is "Nothing"'); return 0; }
  let tons = 0; const names = [];
  for (const [id, n] of lots) { const got = buyCargo(S, pl, id, n); if (got > 0) { tons += got; names.push(COMM[id].name); } }
  if (tons > 0 && S.lastDockReport) S.lastDockReport.tons = (S.lastDockReport.tons || 0) + tons;
  if (tons > 0 && S.t < 3600) logMsg(S, `Bought ${tons}t of ${names.slice(0, 2).join(' and ')}${names.length > 2 ? ' and more' : ''} for ${dest.name}.`, 'trade');
  return tons;
}

// ---------------------------------------------------------------- combat odds
// What a ship nobody buys carries: the table's fit, cut to the hull's hardpoints and bays.
export function npcOutfits(type) {
  let g = 0, b = 0; const sh = SHIPS[type];
  return (NPC_LOADOUT[type] || ['blaster']).filter(k => { const o = OUTFITS[k]; if (!o) return false; if (o.kind === 'weapon') return g++ < sh.guns; if (o.bay) return b++ < (sh.turrets || 1); return true; });
}
const pirateOutfits = npcOutfits;
const pirateMatch = S => ECON.pirateMatch * clamp(powerOf(S.ship.d) / ECON.greenP, 0.6, 1);
const PIRATE_POWER = PIRATE_SHIPS.map(t => powerOf(derive(t, pirateOutfits(t), null, 1)));
export function enemyScale(S) { return 1 + ECON.enemyPerGalaxy * S.galIndex; }
// Lanchester-style: my damage x my staying power against theirs, all of them at once. Above 1 I
// should win. `aim` discounts my guns: the captain's fixed mounts miss more than the sums allow.
function fightOdds(S, foes) {
  if (!foes.length) return 99;
  const m = fleetSums(S); let fd = 0, fe = 0, big = 0;
  // (round twelve: a titan is its own term, dps x hull x oddsK, so a few small ships beside it are not multiplied by its hull)
  for (const f of foes) { if (f.oddsK) { big += f.d.dps * (f.hull + f.shield) * f.oddsK; continue; } fd += f.d.dps; fe += f.hull + f.shield; }
  return (m.dps * ECON.aim * m.hp) / Math.max(1, fd * fe + big);
}
// The same sum against one pirate hull we have not met yet (a bounty, a boss).
export function oddsVs(S, type, hullMult = 1) {
  const e = derive(type, pirateOutfits(type), S, enemyScale(S)), d = S.ship.d;
  return (Math.max(d.dps, 1.5) * ECON.aim * (d.hull + d.shield)) / Math.max(1, e.dps * (e.hull * hullMult + e.shield));
}
// A boss has a flagship's hull: ECON.bossHull times the class (the last act's more than the second's).
const bossHull = m => m.boss ? ECON.bossHull[m.tier >= 5 ? 1 : 0] : 1.2;
const bossFit = (S, m) => !!m.boss && m.tier >= 5 && hullRank(S.ship.type) >= PLAYER_SHIPS.indexOf('aegis') && shipValue(S) >= SHIPS.aegis.cost * COMBAT.bossFitValue * (COMBAT.bossFitOrder[S.policy] || 1);
const bountyOdds = (S, m) => { const o = bountyOddsRaw(S, m); return bossFit(S, m) ? Math.max(o, 1.4) : o; };
const bountyOddsRaw = (S, m) => oddsVs(S, PIRATE_SHIPS[clamp(m.tier - 1, 0, PIRATE_SHIPS.length - 1)], bossHull(m));

// ---------------------------------------------------------------- missions
function bfsSys(S, from, maxJ, safeOnly) {
  const g = S.gal, lim = safeLimit(S), seen = new Map([[from, 0]]), q = [from];
  while (q.length) {
    const c = q.shift(), dd = seen.get(c); if (dd >= maxJ) continue;
    for (const l of g.systems[c].links) if (!seen.has(l) && (!safeOnly || (g.systems[l].danger <= lim && !outlawIn(S, g.systems[l]) && !(S.avoid && S.avoid[l] > S.t)))) { seen.set(l, dd + 1); q.push(l); }
  }
  return seen;
}
const jobKind = m => m.contraband ? 'smuggle' : m.rush ? 'rush' : m.type;
const jobTime = (S, jumps) => (18 * jumps + 14) * (hasTrait(S, 'sparse') ? 1.2 : 1);
export function boardFor(S, pl) {
  const period = Math.floor(S.day / 6), key = pl.id + ':' + period;
  let jobs = S.boards[key];
  if (!jobs) {
    for (const k of Object.keys(S.boards)) if (+k.split(':')[1] < period - 1) delete S.boards[k];
    const rng = mulberry(hash2(S.seed, pl.id * 31 + period));
    jobs = [];
    const g = S.gal, seen = bfsSys(S, pl.sys, 4, false), reach = [];
    for (const [sid, jumps] of seen) if (jumps > 0) for (const p of g.systems[sid].planets) if (p.inhabited) reach.push([p, jumps]);
    const n = 3 + ((rng() * 3) | 0) + (pl.big ? stationK(pl).jobs ?? STATIONS.jobs : 0), rate = stageRate(S), cap = S.ship.d.cargo; // (a great station's board is longer)
    for (let i = 0; i < n && reach.length; i++) {
      const [dest, jumps] = reach[(rng() * reach.length) | 0];
      const r = rng(), time = jobTime(S, jumps);
      if (r < 0.4) {
        const tons = 1 + Math.floor(rng() * cap * 0.4); const c = COMMODITIES[(rng() * 6) | 0];
        jobs.push({ id: UID++, type: 'cargo', title: `Deliver ${tons}t of ${c.name}`, tons, goods: c.id, dest: dest.id, destSys: dest.sys, jumps,
          pay: Math.round(rate * time * ECON.jobK * (0.75 + 0.5 * rng())), from: pl.id, gov: pl.gov });
      } else if (r < 0.66) {
        const pax = 1 + Math.floor(rng() * 4);
        jobs.push({ id: UID++, type: 'pass', title: `Carry ${pax} passenger${pax > 1 ? 's' : ''}`, pax, dest: dest.id, destSys: dest.sys, jumps,
          pay: Math.round(rate * time * ECON.jobK * (0.7 + pax * 0.12) * (0.9 + 0.3 * rng()) * (pl.plague ? 1.4 : 1)), from: pl.id, gov: pl.gov });
      } else {
        // a named pirate in a dangerous nearby system, sized to what this ship can take
        const cand = [...seen.keys()].filter(s => s !== pl.sys && g.systems[s].danger > 0.25);
        if (!cand.length) continue;
        const sid = cand[(rng() * cand.length) | 0];
        const maxTier = Math.min(PIRATE_SHIPS.length, 4 + S.galIndex);
        let tier = 1; for (let t = 1; t <= maxTier; t++) if (oddsVs(S, PIRATE_SHIPS[t - 1], 1.2) >= 1.7) tier = t;
        if (tier > 1 && rng() < 0.35) tier--;
        jobs.push({ id: UID++, type: 'bounty', title: `Bounty: ${warrantName(S, rng)}`, tier, destSys: sid, jumps: seen.get(sid),
          pay: Math.round(SHIPS[PIRATE_SHIPS[tier - 1]].bounty * ECON.bountyJob * rich(S) * (0.9 + rng() * 0.3)), from: pl.id, hunted: false, gov: pl.gov });
      }
    }
    extraJobs(S, pl, jobs, seen, reach, period);
    raidJobs(S, pl, jobs, seen, period);
    // a port that pays for patience (the Oolan): the longer the contract the better the price, and a late rush is never cut
    { const N = NATION[pl.gov]; if (N && N.patience) for (const m of jobs) if (m.jumps && m.pay && m.type !== 'bounty') { m.pay = Math.round(m.pay * (1 + Math.min(N.patienceMax, N.patience * m.jumps))); m.patient = true; if (m.rush) m.soft = true; } }
    S.boards[key] = jobs;
  }
  // the long story: one thread, always on the board of whatever bar we are in
  for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].story && (jobs[i].story !== S.story.act + 1 || S.story.done)) jobs.splice(i, 1);
  if (!S.story.done && S.landings >= ECON.storyStart && pl.services && pl.services.bar && !jobs.some(m => m.story)) {
    const st = storyMission(S, pl);
    if (st) jobs.unshift(st);
  }
  stringJobs(S, pl, jobs);
  return S.rep.pir >= PIRACY.workRep ? jobs : jobs.filter(j => j.type !== 'raid');
}
const hash2 = (a, b) => { let h = (a ^ 0x85ebca6b) >>> 0; h = Math.imul(h ^ (b + 0x7f4a7c15), 0xc2b2ae35) >>> 0; return h ^ (h >>> 13); };
// The jobs with more to them than a delivery: rush runs, convoys, rescues, smuggling. Drawn from
// their own generator, after the old ones, so the ordinary board is what it always was.
function extraJobs(S, pl, jobs, seen, reach, period) {
  const g = S.gal, rng = mulberry(hash2(S.seed ^ 0xa11ce, pl.id * 57 + period)), rate = stageRate(S), cap = S.ship.d.cargo, war = hasTrait(S, 'war');
  const pick = () => reach[(rng() * reach.length) | 0], base = { from: pl.id, gov: pl.gov };
  if (reach.length && rng() < 0.3) {
    const [dest, jumps] = pick(), tons = 1 + Math.floor(rng() * Math.min(cap * 0.25, 12)), c = COMMODITIES[(rng() * 9) | 0];
    jobs.push({ ...base, id: UID++, type: 'cargo', rush: true, title: `Rush: ${tons}t of ${c.name}`, tons, goods: c.id, dest: dest.id, destSys: dest.sys, jumps, due: Math.round(tripTime(S, jumps) * WORLD.rushSlack + 25),
      pay: Math.round(rate * jobTime(S, jumps) * ECON.jobK * WORLD.rushPay * (0.9 + 0.3 * rng())) });
  }
  if (reach.length && rng() < (war ? 0.5 : 0.25)) {
    const [dest, jumps] = pick();
    jobs.push({ ...base, id: UID++, type: 'convoy', title: `Escort two freighters to ${dest.name}`, ships: 2, dest: dest.id, destSys: dest.sys, jumps,
      pay: Math.round(rate * jobTime(S, jumps) * ECON.jobK * WORLD.convoyPay * (war ? 1.4 : 1) * (0.9 + 0.3 * rng())) });
  }
  if (rng() < 0.2) {
    const cand = [...seen].filter(([s, j]) => j >= 1 && j <= 3);
    if (cand.length) {
      const [sid, jumps] = cand[(rng() * cand.length) | 0], name = `${makeName(rng)} ${['Dawn', 'Pilgrim', 'Halcyon', 'Wayfarer'][(rng() * 4) | 0]}`;
      jobs.push({ ...base, id: UID++, type: 'rescue', title: `Rescue the crew of the ${name}`, shipName: name, destSys: sid, sys0: sid, jumps,
        pay: Math.round(rate * (jobTime(S, jumps) * 2 + 20) * ECON.jobK * WORLD.rescuePay * (0.9 + 0.3 * rng())) });
    }
  }
  if (pl.black && rng() < 0.6) {
    const cand = reach.filter(([p]) => p.black && p.gov !== pl.gov);
    if (cand.length) {
      const [dest, jumps] = cand[(rng() * cand.length) | 0], c = rng() < 0.5 ? 'arms' : 'stims', tons = 2 + Math.floor(rng() * Math.min(cap * 0.2, 8));
      jobs.push({ ...base, id: UID++, type: 'cargo', contraband: c, title: `Smuggle ${tons}t of ${COMM[c].name}`, tons, goods: c, dest: dest.id, destSys: dest.sys, jumps,
        pay: Math.round(rate * jobTime(S, jumps) * ECON.jobK * WORLD.smugglePay * (0.9 + 0.3 * rng())) });
    }
  }
}

// The story in force: one arc per galaxy. STORY (exported for the UI) is kept pointing at its acts.
// (the writer's module carries five arcs in the same shape, with their scenes; without it, the three in data.js)
const ARCS = (() => { const a = safe(() => LORE_MOD.STORY_ARCS); return Array.isArray(a) && a.length >= STORIES.length && a.every(x => x && Array.isArray(x.acts) && x.acts.length === 4) ? a : STORIES; })();
// ... and two more mission strings: the Independents' and, for a friend of the Rim, the pirates' own.
{ const x = safe(() => LORE_MOD.STRINGS_EXTRA), y = safe(() => LORE_MOD.STRING_ALT_EXTRA); if (x) for (const g of ['none', 'pir', 'kes', 'ool', 'rha', 'tol']) if (x[g] && Array.isArray(x[g].steps) && x[g].steps.length === 4 && (!STRINGS[g] || STRINGS[g].ph)) { /* (the four new nations' strings are placeholders until the writer's arrive) */ STRINGS[g] = x[g]; STRING_ALT[g] = (y && y[g]) || []; } }
const STORY = STORIES[0].acts.slice();
export const storyArc = S => ARCS[S.galIndex % ARCS.length];
function setStoryArc(S) { const a = storyArc(S); STORY.length = 0; STORY.push(...a.acts); S.story.arc = S.galIndex % ARCS.length; S.story.name = a.name; storyScene(S); }
// The scenes of the act in hand, for the UI: S.story.scene = { act, title, client, offer, accept, decline, done, recap, beats } (null without the text module).
const storyTxt = (S, act) => safe(() => LORE.storyText(S.galIndex % ARCS.length, act, { ship: SHIPS[S.ship.type].name, galaxy: S.gal.name }));
function storyScene(S) {
  const act = Math.min(S.story.act, 3), t = S.story.done ? storyTxt(S, 3) : storyTxt(S, act);
  S.story.scene = t ? { act, title: t.title, client: t.client || null, boss: t.boss || null, offer: t.offer || '', accept: t.accept || '', decline: t.decline || '', done: t.done || '', recap: t.recap || '', beats: t.beats || [], previously: t.previously || [] } : null;
  return S.story.scene;
}
// The story pays in the ship's own league: a flat fee, or so many seconds of what this ship earns.
const storyPay = (S, flat) => Math.round(Math.max(flat * rich(S), stageRate(S) * ECON.storyPay[S.story.act]));
function storyMission(S, pl) {
  if (!STORY_V1) return null; // [story hook] the old arcs offer nothing while they are retired
  if (S.missions.some(m => m.story)) return null;
  const act = storyArc(S).acts[S.story.act]; if (!act) return null;
  const g = S.gal;
  storyScene(S);
  const m = { id: 'story' + S.story.act, story: S.story.act + 1, type: act.kind, title: 'Story: ' + act.title, blurb: act.blurb, from: pl.id, gov: pl.gov };
  if (act.kind !== 'bounty') {
    // the safest port two or three jumps out (anywhere at all, if this is a dead end)
    let opts = [...bfsSys(S, pl.sys, 3, false)].filter(([s, j]) => j >= 2 && g.systems[s].planets.some(openPort));
    if (!opts.length) opts = [...bfsSys(S, pl.sys, 8, false)].filter(([s, j]) => j >= 1 && g.systems[s].planets.some(openPort));
    if (!opts.length) return null;
    opts.sort((a, b) => g.systems[a[0]].danger - g.systems[b[0]].danger);
    const [sid, j] = opts[S.story.act % Math.min(3, opts.length)]; const dest = g.systems[sid].planets.find(openPort);
    Object.assign(m, { dest: dest.id, destSys: sid, jumps: j, tons: act.kind === 'cargo' ? 1 : 0, pax: act.kind === 'pass' ? 1 : 0, pay: storyPay(S, 2000 * Math.pow(4, S.story.act)) });
    if (act.kind === 'rescue') { m.dest = null; m.sys0 = sid; m.shipName = act.wreck || (ARCS === STORIES ? 'envoy\'s liner' : 'wreck'); }
    if (act.kind === 'convoy') m.ships = 2;
    if (act.rush) { m.rush = true; m.soft = true; m.due = Math.round(tripTime(S, j) * 1.6 + 40); }
  } else {
    const dang = g.systems.slice().sort((a, b) => b.danger - a.danger);
    const sys = S.story.act === 3 ? dang[0] : dang[Math.min(dang.length - 1, 3)];
    Object.assign(m, { destSys: sys.id, tier: S.story.act === 3 ? 5 : 3, pay: storyPay(S, 20000 * Math.pow(5, S.story.act - 1)), jumps: bfsPath(g, pl.sys, sys.id)?.length - 1 || 0, boss: true,
      bossName: act.boss, hull: act.hull || null });
  }
  return m;
}
// ---- faction strings: S.strings[gov] = { step, branch, done }
function stringJobs(S, pl, jobs) {
  for (let i = jobs.length - 1; i >= 0; i--) { const j = jobs[i]; if (j.string && (S.strings[j.string].done || j.step !== S.strings[j.string].step || S.missions.some(m => m.string === j.string))) jobs.splice(i, 1); }
  const gov = pl.gov, def = STRINGS[gov]; if (!def || !pl.services || !pl.services.bar) return;
  const st = S.strings[gov]; if (!st || st.done || S.missions.some(m => m.string === gov) || jobs.some(j => j.string === gov)) return;
  if (gov === 'pir' && !pirFriend(S)) return; // the Brethren's table is for the Brethren
  if (S.rep[gov] < WORLD.stringRep[st.step]) return;
  for (const o of stringStep(S, gov, st.step).filter(o => !o.need || o.need === st.branch)) { const m = stringMission(S, pl, gov, st.step, o); if (m) jobs.unshift(m); }
}
// This galaxy's version of a string step: which telling, whether the first two jobs trade places,
// and which rival power a branch favours or strikes. All from the galaxy's seed, so it holds for a run.
export function stringStep(S, gov, step) {
  const h = hashStr('s' + S.gal.seed + gov), def = STRINGS[gov], swap = (h & 1) && step < 2 ? 1 - step : step;
  const others = LAW_GOVS.filter(g => g !== gov);
  return def.steps[swap].map((o, i) => {
    const bit = (h >> (2 + step)) & 1, alt = bit ? ((STRING_ALT[gov] || [])[swap] || [])[i] : null, out = { ...o, ...(alt || {}), telling: alt ? 1 : 0, si: swap };
    for (const key of ['to', 'foe']) if (o[key] && ((h >> 8) & 1)) {
      const other = others.find(g => g !== o[key]) || o[key]; out[key] = other;
      if (o.rep) { out.rep = { ...o.rep }; if (o.rep[o[key]] != null) { out.rep[other] = o.rep[o[key]]; delete out.rep[o[key]]; } }
    }
    return out;
  });
}
function stringMission(S, pl, gov, step, spec) {
  const g = S.gal, alt = spec.id === 'b' || spec.need === 'b';
  const m = { id: `str-${gov}-${step}-${spec.id || spec.need || 'x'}`, string: gov, step, branch: spec.id || null, need: spec.need || null, telling: spec.telling || 0, si: spec.si ?? step, alt, type: spec.kind, title: `${STRINGS[gov].name}: ${spec.title}`, blurb: spec.blurb, from: pl.id, gov, rep: spec.rep || null,
    pay: Math.round(stageRate(S) * WORLD.stringPay[step] * (alt ? WORLD.branchBonus : 1)) };
  const near = [...bfsSys(S, pl.sys, 5, false)].filter(([, j]) => j >= 1);
  if (spec.kind === 'bounty') {
    const cand = near.filter(([s]) => g.systems[s].danger > 0.2).sort((a, b) => a[1] - b[1]); if (!cand.length) return null;
    const [sid, j] = cand[Math.min(cand.length - 1, step)], maxTier = Math.min(PIRATE_SHIPS.length, 4 + S.galIndex);
    let tier = 1; for (let t = 1; t <= maxTier; t++) if (oddsVs(S, PIRATE_SHIPS[t - 1], 1.2) >= 1.7) tier = t;
    const rng = mulberry(hash2(S.seed, pl.id + step * 977 + gov.length));
    Object.assign(m, { destSys: sid, jumps: j, tier, foe: spec.foe || null, bossName: spec.foe ? `the ${GOVS[spec.foe].short} warship ${makeName(rng)}` : `${makeName(rng)} ${['the Tithe-taker', 'Longknife', 'the Pale', 'Grin'][(rng() * 4) | 0]}` });
    return m;
  }
  if (spec.kind === 'rescue') { const [sid, j] = near[Math.min(near.length - 1, 1 + step)] || []; if (sid == null) return null; return Object.assign(m, { destSys: sid, sys0: sid, jumps: j, shipName: 'transport' }); }
  let ports = [];
  const wantGov = spec.to || gov;
  for (const [sid, j] of (spec.to ? [...bfsSys(S, pl.sys, 12, false)] : near)) for (const p of g.systems[sid].planets) if (openPort(p) && p !== pl && (spec.contraband ? p.black || p.gov !== gov : true)) ports.push([p, j, p.gov === wantGov ? 0 : 1]);
  if (!ports.length) return null;
  ports.sort((a, b) => a[2] - b[2] || a[1] - b[1]);
  const [dest, j] = ports[Math.min(ports.length - 1, spec.to ? 0 : step)];
  Object.assign(m, { dest: dest.id, destSys: dest.sys, jumps: j, tons: spec.kind === 'cargo' ? (spec.contraband ? 3 : 1) : 0, pax: spec.kind === 'pass' ? 1 : 0 });
  if (spec.contraband) { m.contraband = spec.contraband; m.goods = spec.contraband; }
  if (spec.kind === 'convoy') m.ships = 2;
  if (spec.rush) { m.rush = true; m.due = Math.round(tripTime(S, j) * 1.5 + 30); }
  return m;
}
function advanceString(S, m) {
  const gov = m.string, st = S.strings[gov], def = STRINGS[gov];
  if (m.branch) st.branch = m.branch;
  st.step++; st.seen = 0;
  if (st.step >= def.steps.length) {
    st.done = true; S.perks[gov] = true; S.stats.strings = (S.stats.strings || 0) + 1;
    tell(S, 'log.charter', { gov, name: def.name, perk: def.perk }, `${def.name} is finished. ${GOVS[gov].name} grants you its ${def.perk}: better terms in its ports, and its restricted gear.`, 'story');
    S.fx.push({ type: 'string', gov, done: true });
  } else logMsg(S, `${GOVS[gov].short}: there will be more work when your standing allows.`, 'mission');
}
export function acceptMission(S, m) {
  if (S.missions.length >= 4 || S.missions.includes(m)) return false;
  if (m.type === 'cargo' && cargoUsed(S.ship) + m.tons > S.ship.d.cargo) return false;
  if (m.type === 'pass' && missionPax(S) + m.pax > S.ship.d.bunks) return false;
  if (m.string && S.missions.some(x => x.string === m.string)) return false;
  m.t0 = S.t;
  S.missions.push(m);
  for (const k of Object.keys(S.boards)) S.boards[k] = S.boards[k].filter(x => x !== m && !(m.string && x.string === m.string));
  if (m.type === 'cargo') S.ship.cargo['m' + m.id] = { tons: m.tons, mission: m.id, cost: 0, goods: m.contraband || undefined };
  if (m.type === 'convoy') m.left = m.ships;
  if (m.rush) m.deadline = S.t + m.due;
  logMsg(S, `Accepted: ${m.title}.`, 'mission'); TXT = S;
  if (m.story) { const t = storyTxt(S, m.story - 1); if (t && t.accept) logMsg(S, t.accept, 'story'); m.beat = 0; }
  else if (m.string) { const t = safe(() => LORE.stringText(m.string, m.si ?? m.step, m.branch || m.need || null, m.telling || 0, { planet: (planetById(S, m.from) || {}).name, system: m.destSys != null ? S.gal.systems[m.destSys].name : '' })); if (t && t.accept) logMsg(S, t.accept, 'story'); }
  S.fx.push({ type: 'job', what: 'accepted', mission: m.id }); dockNote(S, 'jobs', { title: m.title, accepted: true, pay: m.pay });
  return true;
}
const missionPax = S => S.missions.filter(m => m.type === 'pass').reduce((a, m) => a + m.pax, 0);
function missionTick(S, pl) {
  for (const m of S.missions.slice()) {
    if (m.dest !== pl.id || !(m.type === 'cargo' || m.type === 'pass' || m.type === 'convoy' || (m.type === 'rescue' && m.stage === 1))) continue;
    let k = tradeMult(S) * jobBonus(S, m), note = '';
    if (m.rush) { const late = S.t > m.deadline; if (m.soft) { if (!late) { k *= 1.25; note = ' In good time: a quarter more.'; } } else if (late) { k *= WORLD.rushLate / WORLD.rushPay; note = ' Late: the fee is cut.'; } }
    if (m.type === 'convoy') { k *= m.left / m.ships; if (m.left < m.ships) note = ` ${m.left} of ${m.ships} came through.`; }
    const pay = Math.round(m.pay * k);
    earn(S, pay, 'mission'); S.stats.jobs++;
    logMsg(S, pay > 0 && !m.unpaid ? `${m.title} delivered to ${pl.name}. Paid ${fmt(pay)}.${note}` : `${m.title} delivered to ${pl.name}.${m.type === 'convoy' ? note : ''}`, 'mission'); // round eleven (R4-16): an unpaid job has no fee and no bonus to report
    if (m.contraband) { repAdd(S, 'pir', 2); S.record.smuggled += m.tons; }
    delete S.ship.cargo['m' + m.id];
    dockNote(S, 'jobs', { title: m.title, pay, unpaid: !(pay > 0) || !!m.unpaid });
    completeMission(S, m);
  }
}
function completeMission(S, m) {
  S.missions = S.missions.filter(x => x !== m);
  S.fx.push({ type: 'job', what: 'completed', mission: m.id, story: !!m.story });
  if (m.gov && !m.contraband) repAdd(S, m.gov, m.string ? WORLD.repString : m.type === 'bounty' ? WORLD.repBounty : WORLD.repJob);
  if (m.rep) for (const [g, n] of Object.entries(m.rep)) repAdd(S, g, n);
  if (m.string) advanceString(S, m);
  if (m.string && !m.story) { const t = safe(() => LORE.stringText(m.string, m.si ?? m.step, m.branch || m.need || null, m.telling || 0, {})); if (t && t.done) logMsg(S, t.done, 'story'); }
  if (m.story) {
    { const t = storyTxt(S, m.story - 1); if (t && t.done) logMsg(S, t.done, 'story'); }
    S.story.act = m.story; storyScene(S);
    if (m.story >= STORY.length) { S.story.done = true; S.stars += 3; logMsg(S, `${loreLine('log.story.end', { name: storyArc(S).name }, S.galIndex % ARCS.length === 0 ? 'The Rim is quiet.' : `${storyArc(S).name} is over.`)} The Far Gate is open: cross when you are ready. (+3 Legacy Stars)`, 'story'); }
    else tell(S, 'log.story.next', {}, `The next story job is waiting in a bar.`, 'story');
  }
}
function failMission(S, m, why) {
  S.missions = S.missions.filter(x => x !== m); delete S.ship.cargo['m' + m.id];
  for (const e of S.ents) if (e.convoy === m) { e.convoy = null; e.ai.leave = true; } else if (e.rescue === m) e.rescue = null;
  logMsg(S, `${m.title}: ${why}. Job lost.`, 'mission'); S.fx.push({ type: 'job', what: 'failed', mission: m.id });
}
// Ships a mission puts in the sky: the wreck to search for, the freighters to shepherd.
function spawnMissionEnts(S) {
  const sh = S.ship;
  for (const m of S.missions) {
    if (m.type === 'rescue' && !m.stage && m.destSys === S.sysId && !S.ents.some(e => e.rescue === m && !e.dead)) {
      const a = S.rng() * TAU, R = 1300 + S.rng() * 900;
      const e = spawnNpc(S, 'liner', { gov: 'none', role: 'trader', team: 'trader', at: { x: Math.cos(a) * R, y: Math.sin(a) * R }, name: m.shipName || 'wreck' });
      e.stricken = true; e.rescue = m; e.vx = e.vy = 0; e.shield = 0; e.hull = e.hullMax * 0.3;
    }
    if (m.type === 'convoy' && m.left > 0 && !S.ents.some(e => e.convoy === m && !e.dead)) {
      const k = sized(S, ['freighter'], 0.3).scale.hp;
      for (let i = 0; i < m.left; i++) {
        const ct = m.shipType && NPC_LOADOUT[m.shipType] ? m.shipType : 'freighter', e = makeShip(ct, npcOutfits(ct), 'trader', S, { hp: Math.max(1, k), dmg: 1 }, true);
        e.convoy = m; e.gov = 'none'; e.role = 'trader'; e.slotN = i + S.fleet.length; e.name = m.shipName || 'Convoy freighter';
        e.x = sh.x - 150 - 90 * i; e.y = sh.y + 120 * (i % 2 ? 1 : -1); e.ang = sh.ang; S.ents.push(e);
      }
    }
  }
  spawnDistress(S);
}
// Running from a fight with the convoy still in the system is abandoning it: the job is lost, and whoever hired us hears of it.
function abandonConvoy(S) {
  for (const m of S.missions.filter(m => m.type === 'convoy' && m.left > 0)) {
    if (!S.ents.some(e => e.convoy === m && !e.dead)) continue;
    const gov = m.gov && S.rep[m.gov] != null ? m.gov : sysOf(S).gov;
    failMission(S, m, 'you ran and left the convoy'); if (S.rep[gov] != null && gov !== 'pir') repAdd(S, gov, WORLD.repRun);
    S.stats.convoysAbandoned = (S.stats.convoysAbandoned || 0) + 1; S.fx.push({ type: 'convoyAbandoned', mission: m.id, gov });
  }
}
function convoyLoss(S, e) {
  const m = e.convoy; m.left--;
  tell(S, 'log.convoy.lost', {}, `A convoy freighter is lost.`, 'combat');
  if (m.left <= 0) failMission(S, m, 'the convoy was destroyed');
}
function rescuePickup(S, e) {
  const m = e.rescue, from = planetById(S, m.from); e.rescue = null;
  m.stage = 1; m.dest = from.id; m.destSys = from.sys;
  tell(S, 'log.rescued', { name: THE(m.shipName || 'wreck'), planet: from.name }, `Survivors of the ${m.shipName || 'wreck'} are aboard. Taking them to ${from.name}.`, 'mission'); S.fx.push({ type: 'job', what: 'progress', mission: m.id });
  if (!S.manual) { S.ap.wp = null; if (m.destSys === S.sysId) { S.ap.route = []; S.ap.goal = { planet: m.dest }; } else setRouteToSystem(S, m.destSys, m.dest); S.ap.plan = S.ap.note = `Mission: ${m.title}`; }
}
// A line for the docking report the UI shows (S.lastDockReport).
function dockNote(S, key, entry) { const r = S.lastDockReport; if (r && S.mode === 'docked') r[key].push(entry); }

// ---------------------------------------------------------------- docking & shopping
export function dockActions(S, pl, silent) {
  const sh = S.ship;
  S.landings++; S.lastDock = S.t; S.ap.patrolT = 0; S.ap.needPort = false; S.ap.flee = false; S.ap.killMark = S.stats.kills;
  sh.fuel = sh.d.fuel; // fuel is cheap in EV, cheap here (and any rock will do to cool the drive)
  sh.shield = sh.shieldMax;
  const acc = portAccess(S, pl);
  S.lastDockReport = { planet: pl.id, name: pl.name, t: S.t, open: acc.open, sold: 0, bought: 0, profit: 0, fees: 0, purchases: [], jobs: [] };
  if (pl.inhabited && acc.open && !silent && S.landings % 5 === 0) tell(S, 'log.dock', { gov: pl.gov, planet: pl.name }, '', 'info');
  if (pl.inhabited && !acc.open && !silent) tell(S, 'log.closed', { planet: pl.name, gov: pl.gov }, `${pl.name} turns you away at the pad: ${acc.why}. Fuel only.`, 'rep');
  if (pl.inhabited && acc.open) {
    const isHome = !!S.home && pl.id === S.home.planet; // the home port: no fee on the pad, and the yard mends her for nothing
    if (acc.fee && !isHome && !(pl.gov === 'kes' && loved(S, 'kes'))) { const fee = Math.min(S.credits, acc.fee); if (fee > 0) { earn(S, -fee, 'fees'); S.lastDockReport.fees = fee; logMsg(S, `${acc.why}: ${fmt(fee)} to land at ${pl.name}.`, 'rep'); } } // (round ten: the hive that loves you waives the fee)
    for (const b of sh.bays) if (b.id && OUTFITS[b.id].ammoMax) b.ammo = OUTFITS[b.id].ammoMax;
    dock8(S, pl); renownDock(S, pl);
    // customs on the pad: a lawful port looks in the hold (a black-market dock mostly looks away)
    if (LAW_GOVS.includes(pl.gov) && !silent) { const hot = contraband(S, pl.gov); if (hot.length && S.rng() < (pl.black ? WORLD.customsBlack : WORLD.customs) * customsK(pl.gov) * (1 - Math.min(0.9, sh.d.conceal))) seizeCargo(S, pl.gov, hot, customsFine(S, hot), `Customs at ${pl.name}`); }
    if (!pl.visitedOnce) {
      pl.visitedOnce = true;
      const fee = Math.round((60 + pl.tech * 30) * payMult(S));
      earn(S, fee, 'survey'); S.stats.discovered++;
      logMsg(S, `Charted ${pl.name} — surveyors pay ${fmt(fee)}.`, 'explore');
    }
    if (sh.data > 0) {
      const pay = Math.round(sh.data * tradeMult(S) * nodeK(S, 'deepCharts', 1));
      earn(S, pay, 'survey'); logMsg(S, `Sold survey data on ${sh.dataN || 1} system${sh.dataN > 1 ? 's' : ''} at ${pl.name} for ${fmt(pay)}.`, 'explore');
      sh.data = 0; sh.dataN = 0; repAdd(S, pl.gov, WORLD.repSurvey);
    }
    const dmg = Math.ceil(sh.hullMax - sh.hull);
    if (dmg > 0 && !isHome && !maySpend(S, 'upkeep')) declineNote(S, 'repair', `have the hull repaired at ${pl.name}`, 'your Spending order is "Nothing"');
    else if (dmg > 0) { const cost = isHome ? 0 : Math.min(S.credits, Math.round(dmg * (0.4 + pl.tech * 0.15))), frac = dmg / sh.hullMax; spend(S, cost); sh.hull = sh.hullMax;
      if (frac > COMBAT.repairMin && !silent) { const secs = Math.round(COMBAT.repairSecs * Math.min(1, frac / 0.8) * (isHome ? Math.pow(0.5, homeLv(S, 'yard')) : 1) * (pl.big ? stationK(pl).repair ?? STATIONS.repair : 1)); S.repair = { t0: S.t, secs, cost, planet: pl.id }; S.lastDockReport.repair = { cost, secs }; S.fx.push({ type: 'repair', secs, cost, planet: pl.id }); } } // (pl.big: a great station's docks mend her in half the time)
    for (const k of sh.d.weapons) if (OUTFITS[k].ammoMax) sh.ammo[k] = OUTFITS[k].ammoMax;
    sellCargo(S, pl); kitSell(S, pl);
    missionTick(S, pl);
    fleetManage(S, pl);
    if (S.auto.shop) for (const g of [...LAW_GOVS, 'none']) if (S.rep[g] <= -25 && pardonCost(S, g) <= S.credits * 0.3) { if (maySpend(S, 'anything')) buyPardon(S, g); else declineNote(S, 'pardon', `buy a pardon from the ${GOVS[g].short}`, 'buying pardons needs Spending set to "Anything"'); }
    for (const m of S.missions.slice()) if (!m.story && !m.string && S.t - (m.t0 ?? S.t) > ECON.jobExpiry) {
      S.missions = S.missions.filter(x => x !== m); delete S.ship.cargo['m' + m.id];
      for (const e of S.ents) if (e.convoy === m) { e.convoy = null; e.ai.leave = true; }
      logMsg(S, `${m.title}: the client gave up waiting. Job dropped.`, 'mission');
    }
    // (the hook is heard before anybody takes the job: the log reads in the order it happened)
    if (STORY_V1 && !S.story.offered && S.landings >= ECON.storyStart) { S.story.offered = true; logMsg(S, `${loreLine('log.story.hook', {}, 'Someone in the bar is asking about a missing crate…')} (Story missions appear at bars.)`, 'story'); }
    if (!silent && (S.orders || []).length) fitOrdersHere(S, pl); // what the captain ordered is fitted first
    if (!S.handoff && !silent && (S.goals || []).length) goalTick(S); // round ten: then what the captain's goals call for
    if (!S.handoff && aiBuys(S)) autoShop(S, pl); else if (!S.handoff && !silent && !maySpend(S, 'upgrades')) dockOffer(S, pl);
    if (!S.handoff && (orders(S), S.auto.missions)) autoAccept(S, pl);
  }
  planNext(S, pl); updateGoal(S);
  // story offer toast
  if (false && !S.story.offered && S.landings >= ECON.storyStart) { S.story.offered = true; logMsg(S, 'Someone in the bar is asking about a missing crate… (Story missions appear at bars.)', 'story'); }
}

function autoAccept(S, pl) {
  if (!pl.services || !pl.services.bar) return;
  const pref = JOBS[S.policy] || JOBS.trader;
  const board = boardFor(S, pl).slice();
  const gw = S.goalWork && S.goalWork.kind === 'rep' ? S.goalWork.gov : null, jw = m => (gw && m.gov === gw ? 2 : 1); // (round ten: jobs for the nation a goal needs come first)
  board.sort((a, b) => (b.story ? 1e12 : 0) + b.pay * jw(b) / (1 + (b.jumps || 1)) - ((a.story ? 1e12 : 0) + a.pay * jw(a) / (1 + (a.jumps || 1))));
  for (const m of board) {
    if (m.story) { if (jobAllowed(S, 'story', pref)) acceptMission(S, m); continue; } // the boss fights wait until the ship is up to them
    if (m.string) {
      if (!jobAllowed(S, 'string', pref)) continue;
      // a choice is the player's to make: the captain waits two landings, says so, then takes the loyal road
      if (m.branch) {
        // a fork is the player's: the ship waits in port on S.decision, and only when its clock runs out does the captain take the loyal road
        const st = S.strings[m.string];
        if (S.auto.decide || S.t < (st.forkT || 0)) { if (!m.alt) acceptMission(S, m); continue; } // (asked once already and nobody answered: the captain keeps trying the loyal road without asking again)
        if (!S.decision && !m.alt) { st.forkT = S.t + 3600; const pair = board.filter(x => x.string === m.string && x.branch); S.decision = { id: UID++, kind: 'fork', string: m.string, title: STRINGS[m.string].name, total: COMBAT.decideT, left: COMBAT.decideT, auto: m.branch, options: pair.map(x => ({ id: x.branch, label: x.title, blurb: x.blurb, mission: x })) }; S.fx.push({ type: 'decision', kind: 'fork', string: m.string }); logMsg(S, `A choice at the bar (${STRINGS[m.string].name}): Teller will decide if you don't.`, 'mission'); }
        continue;
      }
      acceptMission(S, m); continue;
    }
    if (S.missions.filter(x => !x.story && !x.string).length >= pref.max) break;
    if (m.type === 'raid') { if (raidTake(S, m)) acceptMission(S, m); continue; }
    const kind = jobKind(m);
    if (!jobAllowed(S, kind, pref)) continue;
    if (m.dest != null && planetById(S, m.dest).closed) continue;
    if (m.rush && (m.due < tripTime(S, m.jumps) * 1.15 || m.pay < stageRate(S) * tripTime(S, m.jumps) * 0.55)) continue;
    if (m.type === 'rescue' && m.pay < stageRate(S) * tripTime(S, m.jumps * 2) * 0.55) continue;
    if (m.type === 'convoy' && (oddsVs(S, PIRATE_SHIPS[0]) < 3 || nerveOf(S).noConvoy)) continue; // a captain who runs from a real crew on sight takes no job that is lost by running
    if (m.type === 'bounty' && (oddsVs(S, PIRATE_SHIPS[m.tier - 1], 1.2) < 1.4 * bountyNerve(S) || (pirFriend(S) && !m.foe))) { if (orders(S).preset !== 'permissive' && !(pirFriend(S) && !m.foe)) declineNote(S, 'job:bounty-odds', `take the bounty on ${m.bossName || m.title.replace('Bounty: ', '')}`, `the ${SHIPS[S.ship.type].name} is not armed well enough to win that fight yet`); continue; } // a friend of the Rim takes no pirate bounties
    if (S.gal.systems[m.destSys].danger > safeLimit(S) + (m.type === 'bounty' ? 0.2 : 0.03)) continue;
    if (m.type === 'cargo' && m.tons > S.ship.d.cargo * 0.5) continue;
    if ((kind === 'cargo' || kind === 'pass') && tripTime(S, m.jumps || 1, S.ship.d.cargo) > COMBAT.jobMaxT) continue; // a slow, laden hull takes no errand that is minutes of nothing
    acceptMission(S, m);
  }
}

// Where any hull stands on the player's ladder (an index into PLAYER_SHIPS): a captured Warlord or
// Dreadnought counts as a Leviathan, a Reaver or Frigate as an Aegis, and so on down.
export function hullRank(type) {
  const i = PLAYER_SHIPS.indexOf(type); if (i >= 0) return i;
  const c = SHIPS[type].cost * 2.2; let r = 0;
  PLAYER_SHIPS.forEach((k, j) => { if ((SHIPS[k].rankCost || SHIPS[k].cost) <= c) r = j; }); // (rankCost: the Leviathan's old 13M, so a captured Warlord still ranks with her)
  return r;
}
// The next hull this kind of captain is saving for.
export function nextHull(S) {
  // (a hull must cost more and rank higher: a captured Warlord or Dreadnought already counts as a Leviathan)
  const path = HULL_PATH[S.policy] || HULL_PATH.trader, cur = SHIPS[S.ship.type].cost, rank = hullRank(S.ship.type);
  return path.find(k => SHIPS[k].cost > cur && hullRank(k) > rank) || null;
}
function hullDeal(S, k) {
  const sh = S.ship, keep = transferOutfits(k, sh.outfits);
  const cost = Math.round(hullPrice(S, k) - SHIPS[sh.type].cost * 0.7 - keep.sold.reduce((a, x) => a + OUTFITS[x].cost * 0.5, 0));
  // a bigger hull is worth more than its bare stats: it has room to grow
  const v = valueOf(k, keep.kept, S, S.policy) * Math.pow(SHIPS[k].space / SHIPS[sh.type].space, 0.5);
  // `need` is the purse to have before buying: the price, plus enough back for insurance and a basic fit
  return { kind: 'ship', k, cost: Math.max(1, cost), need: Math.max(1, cost) + Math.round(SHIPS[k].cost * ECON.hullReserve), v };
}
// The best single purchase a port of this tech could sell us within `budget`.
// Restricted gear: the right government's port, and the standing (or its charter).
export function outfitLock(S, k, gov) {
  const g = OUTFIT_GOV[k]; if (!g) return '';
  if (gov !== g.gov) return NATION[gov] && NATION[gov].any ? '' : `Sold only in ${GOVS[g.gov].short} ports`; // (a human port sells anything, to anybody, at a markup: dealAt)
  return S.rep[g.gov] >= g.rep || S.perks[g.gov] ? '' : `Needs better standing with the ${GOVS[g.gov].short}`;
}
// The captain's taste in bays: enough of them armed, and only the modules that suit the trade.
function bayPlanOk(S, type, list, k) {
  const o = OUTFITS[k]; if (!o.bay) return true;
  const plan = BAY_PLAN[S.policy] || BAY_PLAN.trader, slots = SHIPS[type].turrets || 1;
  if (o.bay === 'module' && !plan.modules.includes(o.family)) return false;
  let t = 0, n = 0; for (const x of list) { const q = OUTFITS[x]; if (q.bay) { n++; if (q.bay === 'turret') t++; } }
  return t + (slots - n) >= Math.max(1, Math.ceil(plan.turrets * slots));
}
function bestBuy(S, tech, hasOutfit, hasYard, budget, gov) {
  const sh = S.ship, pol = S.policy, base = valueOf(sh.type, sh.outfits, S, pol);
  let best = null;
  const top = !(S.auto.ships && nextHull(S)); // in the last hull, refits are the game: take even thin gains
  const consider = (c, v) => { c.gain = v / base; if (c.gain <= (c.kind === 'refit' && top ? 1.0003 : 1.004)) return; c.score = Math.log(c.gain) / Math.max(c.cost, 1); if (!best || c.score > best.score) best = c; };
  if (hasOutfit && S.auto.shop) for (const k of Object.keys(OUTFIT_TECH)) {
    if (OUTFIT_TECH[k] > tech || (OUTFIT_GOV[k] && outfitLock(S, k, gov)) || !armOk(S, k)) continue;
    const o = OUTFITS[k];
    if (k === 'pod') { if (!sh.d.pod && o.cost <= S.credits && fits(sh.type, sh.outfits, k)) return { kind: 'outfit', k, cost: o.cost, gain: 2, score: 1 }; continue; }
    if (fits(sh.type, sh.outfits, k)) { if (o.cost <= budget && bayPlanOk(S, sh.type, [...sh.outfits, k], k)) consider({ kind: 'outfit', k, cost: o.cost }, valueOf(sh.type, [...sh.outfits, k], S, pol)); continue; }
    // no room, no hardpoint, or at the cap: would it be worth pulling something out for?
    const tried = new Set();
    for (const x of sh.outfits) {
      if (x === k || x === 'pod' || tried.has(x) || !!OUTFITS[x].bay !== !!o.bay) continue; tried.add(x);
      const net = o.cost - OUTFITS[x].cost * 0.6; if (net > budget) continue;
      const without = sh.outfits.slice(); without.splice(without.indexOf(x), 1);
      if (!fits(sh.type, without, k) || !bayPlanOk(S, sh.type, [...without, k], k)) continue;
      consider({ kind: 'outfit', k, swap: x, cost: Math.max(net, o.cost * 0.25) }, valueOf(sh.type, [...without, k], S, pol));
    }
  }
  if (hasYard && S.auto.shop) for (const id of yardOffers(sh)) { // round ten: yard work (round fourteen: and its marks)
    const y = sh.yard || (sh.yard = []), cost = yardCost(S, sh.type, id); if (cost > budget) continue;
    const v = yardTry(S, sh, id, () => valueOf(sh.type, sh.outfits, S, pol)); consider({ kind: 'yard', k: id, cost }, v);
  }
  if (hasOutfit && S.auto.shop) for (const m of masterOffers(S)) if (m.cost <= budget) consider({ kind: 'master', k: m.id, slot: m.slot, cost: m.cost }, base * m.gainV);
  if (hasYard && S.auto.shop && S._oldRefits) for (const id of Object.keys(REFITS)) {
    const R = REFITS[id], lv = refitLv(S, id), cost = refitCost(S, id);
    if (cost > budget || (R.max && lv >= R.max)) continue;
    S.refit[id] = lv + 1; const v = valueOf(sh.type, sh.outfits, S, pol); S.refit[id] = lv;
    consider({ kind: 'refit', k: id, cost }, v);
  }
  return best;
}
const portOf = pl => ({ tech: pl.tech, outfit: !!(pl.services && pl.services.outfit), yard: !!(pl.services && pl.services.ship), gov: pl.gov });
// What to buy, from the outfitter and shipyard. One rule: buy whatever adds the most value per
// credit. If that is the next hull and we cannot have it yet, save, and only pick up bargains.
export function autoShop(S, pl) {
  if (pl.services) {
    const port = portOf(pl);
    for (let guard = 0; guard < 40; guard++) {
      const b = chooseBuy(S, port), lv = port.outfit && S.auto.shop ? bayLevelPick(S) : null, b4 = statsOf(S.ship), c0 = S.credits;
      const bought = (kind, id, name, slot) => S.fx.push({ type: 'orderFitted', key: kind === 'hull' ? 'hull:' + id : kind === 'baylevel' || kind === 'master' ? kind + ':' + slot : kind + ':' + id, kind, id, name, cost: c0 - S.credits, by: 'ai', before: b4, after: statsOf(S.ship), planet: pl.id ?? null, planetName: pl.name || null });
      if (lv && (!b || lv.cost < b.cost) && capOk(S, lv.cost)) { const bid = S.ship.bays[lv.slot].id; if (upgradeBay(S, lv.slot)) { bought('baylevel', bid, `${OUTFITS[bid].name} level ${S.ship.bays[lv.slot].lvl}`, lv.slot); continue; } }
      let b2 = b; if (b && !capOk(S, b.cost)) { declineNote(S, 'cap', `spend ${fmt(b.cost)} on one purchase`, `the standing orders cap a purchase at ${fmt(S.standing.spendCap)}`); b2 = S.auto.shop ? bestBuy(S, port.tech, port.outfit, port.yard, Math.min(S.credits, S.standing.spendCap), port.gov) : null; } // (round ten: the best thing under the cap, not nothing)
      if (!b2 || !capOk(S, b2.kind === 'ship' ? b2.cost : Math.max(b2.cost, (OUTFITS[b2.k] || {}).cost || 0) * Math.max(1, dealAt(pl.gov || 'none', { k: b2.k, bay: !!(OUTFITS[b2.k] || {}).bay }))) || !applyBuy(S, b2)) break; // (the cap is on what is paid, a port's markup included)
      { const b = b2; bought(b.kind === 'ship' ? 'hull' : b.kind === 'refit' ? 'refit' : b.kind === 'yard' ? 'yard' : b.kind === 'master' ? 'master' : OUTFITS[b.k].bay ? 'bay' : 'outfit', b.k, b.kind === 'ship' ? SHIPS[b.k].name : b.kind === 'refit' ? `${REFITS[b.k].name} ${refitLv(S, b.k)}` : b.kind === 'yard' ? YARDWORK[b.k].name : b.kind === 'master' ? `Masterwork: ${OUTFITS[b.k].name}` : OUTFITS[b.k].name, b.slot); }
    }
  }
  updateGoal(S);
}
// The cheapest bay refit the purse allows: small change while saving for a hull, half the purse once in the last one.
function bayLevelPick(S) {
  const cap = S.credits * (S.auto.ships && nextHull(S) ? ECON.pocket * 0.5 : 0.5); let best = null;
  for (const b of S.ship.bays) { const c = bayLevelCost(S, b.slot); if (c != null && c <= cap && (!best || c < best.cost)) best = { slot: b.slot, cost: c }; }
  return best;
}
// What the captain is saving for, for the HUD: S.goal = { kind, id, name, cost, pct } or null.
export function updateGoal(S) {
  S.goalFor = S.ship;
  { const g = (S.goals || []).find(x => !x.done), P = g && goalParse(g.key); if (P) { const step = goalStep(S, P), cost = goalCost(S, P, step); S.goal = { kind: P.kind === 'hull' ? 'ship' : P.kind, id: P.id, key: g.key, name: P.name, cost, pct: step.kind === 'earn' ? step.p : clamp(S.credits / Math.max(1, cost), 0, 1), step: step.name, goal: g.id }; return S.goal; } } // round ten: the goal queue
  const nxt = S.auto.ships ? nextHull(S) : null;
  if (nxt) { const d = hullDeal(S, nxt); S.goal = { kind: 'ship', id: nxt, name: SHIPS[nxt].name, cost: d.need, pct: clamp(S.credits / d.need, 0, 1) }; return S.goal; }
  let best = null;
  if (S.auto.shop) { const sg = suggestGoal(S); if (sg) { S.goal = { kind: 'suggest', id: sg.key, key: sg.key, name: sg.name, cost: sg.cost || 0, pct: clamp(S.credits / Math.max(1, sg.cost || 1), 0, 1) }; return S.goal; } } // round ten: in the last hull, the next mark
  if (S.auto.shop && S._oldRefits) for (const id of Object.keys(REFITS)) { const R = REFITS[id]; if (R.max && refitLv(S, id) >= R.max) continue; const c = refitCost(S, id); if (!best || c < best.cost) best = { kind: 'refit', id, name: `${R.name} ${refitLv(S, id) + 1}`, cost: c }; }
  if (S.auto.shop) for (const b of S.ship.bays) { const c = bayLevelCost(S, b.slot); if (c != null && (!best || c < best.cost)) best = { kind: 'baylevel', id: b.id, slot: b.slot, name: `${OUTFITS[b.id].name} level ${(b.lvl || 0) + 1}`, cost: c }; }
  if (best) best.pct = clamp(S.credits / best.cost, 0, 1);
  S.goal = best; return best;
}
// The purchase the captain would make first at a port like this, or null.
function chooseBuy(S, port) {
  if ((S.goals || []).some(g => !g.done)) return S.auto.shop ? bestBuy(S, port.tech, port.outfit, port.yard, S.credits * ECON.pocket * ECON.bayPocket, port.gov) : null; // round ten: the captain's goals come first; only small change besides
  const sh = S.ship, base = valueOf(sh.type, sh.outfits, S, S.policy);
  const nxt = S.auto.ships ? nextHull(S) : null;
  const hull = nxt ? hullDeal(S, nxt) : null;
  const reserve = Math.min(S.credits * 0.1, 400 + sh.d.cargo * 60);
  if (hull && port.yard && SHIP_TECH[nxt] <= port.tech && hull.need <= S.credits && !hullLicence(S, nxt) && !(nxt === 'leviathan' && levAur(S))) return hull; // (round ten: the Leviathan wants Aurelian Known)
  if (!S.auto.shop) return null;
  const b = bestBuy(S, port.tech, port.outfit, port.yard, S.credits - reserve, port.gov);
  if (!b || !hull) return b;
  // saving for a hull: only things that beat it per credit, or cost small change
  const hullScore = Math.log(Math.max(1.01, hull.v / base)) / hull.cost;
  // (bay fittings are the small change of the trade: while saving, only the cheap ones)
  const pocket = ECON.pocket * (OUTFITS[b.k] && OUTFITS[b.k].bay ? ECON.bayPocket : 1);
  if (b.score < hullScore * ECON.hullBias && b.cost > S.credits * pocket) return bestBuy(S, port.tech, port.outfit, port.yard, S.credits * ECON.pocket * ECON.bayPocket, port.gov);
  return b;
}
function applyBuy(S, b) {
  if (b.kind === 'ship') return buyHull(S, b.k, { tradeIn: true, by: 'ai' });
  if (b.kind === 'yard') return buyYardWork(S, b.k);
  if (b.kind === 'refit') return buyRefit(S, b.k);
  if (b.kind === 'master') return buyMaster(S, b.slot);
  if (b.swap) sellOutfit(S, b.swap);
  return buyOutfit(S, b.k);
}
function transferOutfits(type, outfits) {
  const kept = [], sold = [];
  const order = outfits.slice().sort((a, b) => OUTFITS[b].cost - OUTFITS[a].cost);
  for (const k of order) { if (fits(type, kept, k)) kept.push(k); else sold.push(k); }
  return { kept, sold };
}
export function buyOutfit(S, k) {
  const o = OUTFITS[k], sh = S.ship;
  if (!o || S.credits < o.cost || !fits(sh.type, sh.outfits, k)) return false;
  if (OUTFIT_GOV[k] && S.mode === 'docked' && outfitLock(S, k, S.dockedAt.gov)) return false;
  spend(S, o.cost); rebate(S, o.cost, { k, bay: !!o.bay }); sh.outfits.push(k); refreshShip(sh, S); S.stats.buys = (S.stats.buys || 0) + 1;
  if (o.bay) S.stats.bayBuys = (S.stats.bayBuys || 0) + 1;
  if (o.ammoMax && !o.bay) sh.ammo[k] = o.ammoMax;
  S.fx.push({ type: 'purchase', what: o.bay ? 'bay' : 'outfit', id: k }); dockNote(S, 'purchases', { kind: o.bay ? 'bay' : 'outfit', id: k, name: o.name, cost: o.cost });
  tell(S, o.bay ? 'log.bay' : 'log.outfit', { name: o.name }, `Installed ${o.name}.`, 'buy'); return true;
}
export function sellOutfit(S, k) {
  const sh = S.ship, i = sh.outfits.indexOf(k); if (i < 0) return false;
  const back = Math.round(OUTFITS[k].cost * 0.6);
  sh.outfits.splice(i, 1); earn(S, back, 'sale', back);
  refreshShip(sh, S); return true;
}
export function buyRefit(S, id) {
  if (!S._oldRefits) { S.fx.push({ type: 'refused', what: 'refit', id, why: 'Numbered refits are retired: shipyard upgrades replaced them' }); return false; } // round ten (a stub: refitCost and REFITS stay for readers)
  const R = REFITS[id]; if (!R) return false;
  const lv = refitLv(S, id), cost = refitCost(S, id);
  if (S.credits < cost || (R.max && lv >= R.max)) return false;
  spend(S, cost); rebate(S, cost, { refit: true }); S.refit = S.refit || {}; S.refit[id] = lv + 1; refreshShip(S.ship, S); S.stats.buys = (S.stats.buys || 0) + 1;
  S.fx.push({ type: 'purchase', what: 'refit', id }); dockNote(S, 'purchases', { kind: 'refit', id, name: `${R.name} ${lv + 1}`, cost });
  logMsg(S, `Refit: ${R.name} ${lv + 1}.`, 'buy'); return true;
}
export function buyShip(S, k) {
  const old = S.ship, b = SHIPS[k];
  const net = hullPrice(S, k) - SHIPS[old.type].cost * 0.7;
  const keep = transferOutfits(k, old.outfits);
  const refund = keep.sold.reduce((a, x) => a + OUTFITS[x].cost * 0.5, 0);
  if (S.credits < net - refund) return false;
  spend(S, Math.round(net - refund)); rebate(S, Math.max(0, Math.round(net - refund)), { hull: k });
  const sh = makeShip(k, keep.kept, 'player', S);
  sh.x = old.x; sh.y = old.y; sh.ang = old.ang; sh.cargo = {}; sh.data = old.data || 0; sh.dataN = old.dataN || 0;
  for (const [id, c] of Object.entries(old.cargo)) sh.cargo[id] = c;
  for (const x of sh.d.weapons) if (OUTFITS[x].ammoMax) sh.ammo[x] = OUTFITS[x].ammoMax;
  S.ship = sh; carryLevels(old, sh); refreshShip(sh, S, false); S.stats.buys = (S.stats.buys || 0) + 1;
  { const fit = applyYardFit(S, sh); if (fit.length) { S.fx.push({ type: 'yardFit', ids: fit }); logMsg(S, `The shipyard fits the new ship at no charge: ${fit.map(x => OUTFITS[x].name).join(', ')}.`, 'buy'); } } // round ten
  S.fx.push({ type: 'purchase', what: 'ship', id: k }); dockNote(S, 'purchases', { kind: 'ship', id: k, name: b.name, cost: Math.round(net - refund) });
  logMsg(S, `Bought a ${b.name}${keep.sold.length ? ` (sold ${keep.sold.length} outfit${keep.sold.length > 1 ? 's' : ''} that didn't fit)` : ''}.`, 'buy');
  S.fx.push({ type: 'upgrade', x: sh.x, y: sh.y });
  return true;
}

// ---------------------------------------------------------------- planning (the captain)
// S.ap.plan is what the captain intends next; S.ap.note is what the ship is doing right now.
function planNext(S, pl) {
  planCourse(S, pl);
  S.ap.plan = S.ap.note;
  if (S.mode === 'docked' && S.dockedAt) S.ap.note = `Docked at ${S.dockedAt.name}`;
}
function planCourse(S, pl) {
  const g = S.gal, here = pl.sys, ap = S.ap;
  ap.route = []; ap.goal = null; ap.wp = null; ap.stuckT = 0;
  // 1. a manual course the player plotted wins
  if (S.course && S.course.length && S.course[0] === here) S.course.shift();
  if (S.course && S.course.length) { setRouteToSystem(S, S.course[S.course.length - 1]); ap.note = 'Following your course'; return; }
  if (raceCourse(S)) return;
  if (S.distress && S.distress.answered && !S.distress.spawned && S.distress.sys !== here) { setRouteToSystem(S, S.distress.sys); ap.note = 'Answering a distress call'; return; }
  // 2. the story, then a shopping trip when the purse has outgrown this port, then other jobs
  { const ot = orderTrip(S); if (ot) { const dest = planetById(S, ot.w.planet);
      if (pl.inhabited && openPort(pl)) loadLots(S, pl, tradePlan(S, pl, dest, S.ship.d.cargo - cargoUsed(S.ship), S.credits * 0.25).lots, dest);
      if (dest.sys === here) ap.goal = { planet: dest.id }; else setRouteToSystem(S, dest.sys, dest.id);
      ap.note = `Heading to ${dest.name} to fit ${ot.o.name}`; return; } }
  if (planMissions(S, pl, true)) return;
  const trip = shoppingTrip(S, pl);
  if (trip) {
    if (pl.inhabited) loadLots(S, pl, tradePlan(S, pl, trip, S.ship.d.cargo - cargoUsed(S.ship), S.credits * 0.25).lots, trip);
    if (trip.sys === here) ap.goal = { planet: trip.id }; else setRouteToSystem(S, trip.sys, trip.id);
    ap.note = `Shopping at ${trip.name}`; return;
  }
  if (planMissions(S, pl, false)) return;
  if (planLead(S, here)) return;
  // 4. the captain's trade
  if (S.policy === 'explorer' && planSurvey(S, here)) return;
  if (raidOn(S) && S.policy === 'hunter' && planRaid(S, here)) return;
  if (S.policy === 'hunter' && planHunt(S, here)) return;
  // trader (default, and what everyone does when out of other ideas)
  if (planTrade(S, pl)) return;
  const t = nearestUnvisited(S, here);
  if (t != null) { setRouteToSystem(S, t); ap.note = 'Scouting for markets'; return; }
  const links = g.systems[here].links, safe = links.filter(l => g.systems[l].danger <= safeLimit(S)), pool = safe.length ? safe : links;
  setRouteToSystem(S, pool[(S.rng() * pool.length) | 0]); ap.note = 'Drifting on';
}
function planMissions(S, pl, storyOnly) {
  const ap = S.ap, here = pl.sys, trader = S.policy === 'trader';
  const hops = m => m.destSys === here ? 0 : (bfsPath(S.gal, here, m.destSys) || { length: 99 }).length;
  // deliveries: a trader folds them into the trade route unless they have waited too long
  const mine = S.missions.filter(m => !storyOnly || m.story);
  const direct = m => m.story || m.string || m.rush || m.type === 'convoy' || m.type === 'rescue';
  // (round ten: a government's bounty held half an hour goes ahead of the deliveries, or a trader with a steady stream of them never gets to it)
  const owed = trader && mine.find(m => m.type === 'bounty' && m.string && !m.dead && S.t - (m.t0 || 0) > 1800 && !(pirFriend(S) && !m.foe) && bountyOdds(S, m) >= (m.boss ? 1.35 : 1.25) * bountyNerve(S) && S.gal.systems[m.destSys].danger <= safeLimit(S) + 0.2);
  if (owed) { ap.patrolT = 0; if (owed.destSys === here) ap.goal = { patrol: true }; else setRouteToSystem(S, owed.destSys); ap.note = `Hunting: ${owed.bossName || owed.title.replace('Bounty: ', '')}`; return true; }
  const del = mine.filter(m => m.dest != null && !planetById(S, m.dest).closed && (!trader || direct(m) || S.t - (m.t0 || 0) > ECON.jobPatience));
  if (del.length) {
    const m = del.sort((a, b) => (a.rush ? -50 : 0) + hops(a) - (b.rush ? -50 : 0) - hops(b))[0], dest = planetById(S, m.dest);
    if (openPort(pl) && dest !== pl) loadLots(S, pl, tradePlan(S, pl, dest, S.ship.d.cargo - cargoUsed(S.ship), S.credits * 0.9).lots, dest);
    if (m.destSys === here) { ap.goal = { planet: m.dest }; ap.note = `Delivering to ${dest.name}`; return true; }
    setRouteToSystem(S, m.destSys, m.dest); ap.note = `Mission: ${m.title}`; return true;
  }
  // someone to pull off a wreck
  const res = mine.find(m => m.type === 'rescue' && !m.stage && (m.story || S.gal.systems[m.destSys].danger <= safeLimit(S) + 0.3));
  if (res) {
    if (res.destSys === here) ap.goal = { rescue: res.id }; else setRouteToSystem(S, res.destSys);
    ap.note = `Mission: ${res.title}`; return true;
  }
  { const rc = raidOn(S) && mine.find(m => m.type === 'raid' && m.left > 0) && shipFree(S) >= S.ship.d.cargo * PIRACY.freeMin ? mine.find(m => m.type === 'raid' && m.left > 0) : null;
    if (rc) { ap.patrolT = 0; if (rc.destSys === here) ap.goal = { patrol: true }; else setRouteToSystem(S, rc.destSys); ap.note = `Raiding ${GOVS[rc.vs] ? GOVS[rc.vs].short : ''} traffic in ${S.gal.systems[rc.destSys].name}`; return true; } }
  // bounties, once the ship is up to them
  // (a target we went for and never got a shot at is left alone for a while: the shipyard may be the better errand)
  const hunts = mine.filter(m => m.type === 'bounty' && !m.dead && !(pirFriend(S) && !m.foe) && bountyOdds(S, m) >= (m.boss ? 1.35 : 1.25) * bountyNerve(S) && !(m.destSys !== here && (m.hp ?? 1) >= 1 && S.t - (m.seenT ?? -1e9) < 900));
  if (hunts.length) {
    const m = hunts.sort((a, b) => hops(a) - hops(b))[0];
    ap.patrolT = 0;
    if (m.destSys === here) ap.goal = { patrol: true }; else setRouteToSystem(S, m.destSys);
    ap.note = `Hunting: ${m.bossName || m.title.replace('Bounty: ', '')}`; return true;
  }
  return false;
}
// Where the thing we want is sold, if not here.
function shoppingTrip(S, pl) {
  if ((!S.auto.ships && !S.auto.shop) || !maySpend(S, 'upgrades')) return null;
  const g = S.gal, here = pl.services ? portOf(pl) : { tech: 0, outfit: false, yard: false }, lim = safeLimit(S) + 0.1;
  const ports = [];
  for (const [sid, j] of bfsSys(S, pl.sys, 14, false)) {
    const s = g.systems[sid]; if (!(s.visited || s.yard) || (s.danger > lim && sid !== pl.sys)) continue;
    for (const p of s.planets) if (p !== pl && openPort(p) && p.services && (p.visitedOnce || (s.yard && p === s.planets[0]))) ports.push([p, j]);
  }
  ports.sort((a, b) => a[1] - b[1]);
  const nxt = S.auto.ships ? nextHull(S) : null;
  if (nxt && !(here.yard && here.tech >= SHIP_TECH[nxt]) && hullDeal(S, nxt).need <= S.credits) {
    const hit = ports.find(([p]) => p.services.ship && p.tech >= SHIP_TECH[nxt]);
    if (hit) return hit[0];
  }
  if (S.auto.shop && S.t - (S.lastTrip ?? -1e9) > 240) {
    const techs = [...new Set(ports.filter(([p]) => p.services.outfit && p.tech > here.tech).map(([p]) => p.tech))].sort();
    for (const tech of techs) {
      const c = chooseBuy(S, { tech, outfit: true, yard: false });
      if (!c || c.kind !== 'outfit' || OUTFIT_TECH[c.k] <= here.tech || c.gain < 1.05) continue;
      const hit = ports.find(([p]) => p.services.outfit && p.tech >= OUTFIT_TECH[c.k]);
      if (hit) { S.lastTrip = S.t; return hit[0]; }
    }
    // a refit we can afford, and no yard here to do it
    if (!here.yard) {
      const c = chooseBuy(S, { tech: here.tech, outfit: false, yard: true });
      const hit = c && c.kind === 'refit' && (c.gain >= 1.01 || c.cost <= S.credits * 0.5) ? ports.find(([p]) => p.services.ship) : null;
      if (hit) { S.lastTrip = S.t; return hit[0]; }
    }
  }
  return null;
}
function planLead(S, here) {
  const lim = safeLimit(S); let best = null;
  for (const l of S.leads) { if (S.t > l.until || S.gal.systems[l.sys].danger > lim + 0.1) continue; const p = bfsPath(S.gal, here, l.sys); if (p && p.length <= 6 && (!best || p.length < best[1])) best = [l, p.length]; }
  if (!best) return false;
  setRouteToSystem(S, best[0].sys); S.ap.note = `Following a lead to ${S.gal.systems[best[0].sys].name}`; return true;
}
export const planetById = (S, id) => S.gal.systems[Math.floor(id / 10)].planets[id % 10];
export function safeLimit(S) {
  return clamp((Math.log10(powerOf(S.ship.d)) - 1.5) / 1.6 * (nerveOf(S).reach || 1), 0.14, 1.2);
}
function setRouteToSystem(S, sid, planetId) {
  const g = S.gal, ap = S.ap;
  const lim = safeLimit(S);
  const p = bfsPath(g, S.sysId, sid, l => l === sid || (g.systems[l].danger <= lim && !outlawIn(S, g.systems[l]))) || bfsPath(g, S.sysId, sid, l => l === sid || g.systems[l].danger <= lim) || bfsPath(g, S.sysId, sid);
  if (!p) { ap.route = []; return; }
  ap.route = p.slice(1);
  ap.goal = planetId != null ? { planet: planetId } : { sys: sid };
}
function nearestUnvisited(S, from) {
  const g = S.gal; const seen = new Map([[from, 0]]), q = [from], lim = safeLimit(S);
  while (q.length) {
    const c = q.shift();
    for (const l of g.systems[c].links) if (!seen.has(l) && g.systems[l].danger <= lim) { seen.set(l, seen.get(c) + 1); q.push(l); if (!g.systems[l].visited) return l; }
  }
  return null;
}
function nearestPortSystem(S, from) {
  const g = S.gal;
  for (const safe of [true, false]) for (const [sid] of bfsSys(S, from, 8, safe)) if (sid !== from && g.systems[sid].planets.some(openPort)) return sid;
  return null;
}
// ---- trader: the destination whose hold of goods (plus any jobs due there) pays best per second
function planTrade(S, pl) {
  if (!openPort(pl) || !portAccess(S, pl).open) return false;
  const sh = S.ship, g = S.gal, free = sh.d.cargo - cargoUsed(sh), mult = payMult(S);
  const fuelJ = Math.floor(sh.d.fuel / sh.d.jumpCost);
  let best = null;
  const reach = bfsSys(S, pl.sys, Math.min(COMBAT.tradeReach, fuelJ), true);
  // news travels: a port with something going on is worth a longer haul
  if (S.events.length) { let far = null; for (const ev of S.events) if (ev.known && !reach.has(ev.sys)) { far = far || bfsSys(S, pl.sys, Math.min(7, fuelJ), true); if (far.has(ev.sys)) reach.set(ev.sys, far.get(ev.sys)); } }
  // Every port in reach, scored by what the run clears per second of the whole trip: the passage, the spools, the run in and the
  // stay at the far end. A full hold for a far, hungry market beats a hop to the neighbour, because the port time is the same.
  const cands = [];
  for (const [sid, j] of reach) for (const dest of g.systems[sid].planets) {
    if (!openPort(dest) || dest === pl) continue;
    if (sid === pl.sys && !S.missions.some(m => m.dest === dest.id)) continue; // a world and its station are one stop: no trade hop inside a system (only a job due there)
    const tp = free > 0 ? tradePlan(S, pl, dest, free, S.credits * 0.92) : { profit: 0, lots: [] };
    let mp = 0; for (const m of S.missions) if (m.dest === dest.id) mp += m.pay * tradeMult(S);
    const tons = tp.lots.reduce((a, l) => a + l[1], 0), gain = tp.profit * mult * (dest.visitedOnce ? 1 : 0.7) + mp, t = tripTime(S, j, tons * 2);
    const wk = S.goalWork && S.goalWork.kind === 'rep' && dest.gov === S.goalWork.gov ? 1.6 : 1; // (round ten: a goal that wants this nation's standing: Teller trades at its ports)
    if (gain > 0) cands.push({ score: gain / t * wk, gain, t, dest, tp, j, wk });
  }
  // ... and then as a loop: the best few are judged with the best onward leg from there, so he does not sail a full hold into a
  // port with nothing to carry out (S.ap.loop = { next, name } is the leg he means to make after this one)
  cands.sort((a, b) => b.score - a.score);
  for (const c of cands.slice(0, COMBAT.loopLook)) {
    let on = null; const r2 = bfsSys(S, c.dest.sys, Math.min(3, fuelJ), true);
    for (const [sid, j] of r2) for (const d2 of g.systems[sid].planets) {
      if (!openPort(d2) || d2.sys === c.dest.sys) continue; // (the onward leg leaves the system too)
      const tp2 = tradePlan(S, c.dest, d2, sh.d.cargo, (S.credits + c.tp.profit) * 0.92), t2 = tripTime(S, j, tp2.lots.reduce((a, l) => a + l[1], 0) * 2);
      if (tp2.profit > 0 && (!on || tp2.profit / t2 > on.profit / on.t)) on = { profit: tp2.profit, t: t2, dest: d2 };
    }
    c.loop = (on ? (c.gain + on.profit * mult * COMBAT.loopTrust) / (c.t + on.t) : c.gain / (c.t + 30)) * (c.wk || 1); c.on = on;
    if (!best || c.loop > best.loop) best = c;
  }
  if (!best) return false;
  loadLots(S, pl, best.tp.lots, best.dest); S.ap.loop = best.on ? { next: best.on.dest.id, name: best.on.dest.name } : null;
  if (best.dest.sys === pl.sys) S.ap.goal = { planet: best.dest.id }; else setRouteToSystem(S, best.dest.sys, best.dest.id);
  S.ap.note = `Trading to ${best.dest.name}`;
  return true;
}
// ---- explorer: survey data. Every system entered is scanned; its value grows back over time.
const surveyWorth = (S, s) => {
  const first = !s.visited, stale = first ? 1 : clamp((S.t - (s.surveyT ?? -1e9)) / ECON.surveyStale, 0, 1);
  return stale * (1 + ECON.surveyDanger * s.danger) * (first ? ECON.discoveryMult : 1);
};
function surveySystem(S, sys, first) {
  const sh = S.ship, worth = surveyWorth(S, first ? { ...sys, visited: false } : sys);
  sys.surveyT = S.t;
  if (worth < 0.03) return;
  const y = ECON.surveyBase * (S.policy === 'explorer' ? COMBAT.surveyPay : 1) * sh.d.scan * worth * rich(S) * (sys.nebula ? 1.2 : 1) * nodeK(S, 'surveyWing', 1) * (first && hasNode(S, 'cartographer') ? BOOK.nodes.cartographer.k / ECON.discoveryMult : 1);
  sh.data = (sh.data || 0) + y; sh.dataN = (sh.dataN || 0) + 1;
  // finds: derelicts and stranger things turn up in systems nobody has looked at lately
  if (S.rng() < ECON.findChance * (legacyLv(S, 'salvor') ? 2 : 1) * nodeK(S, 'salvor', 1) * Math.min(1, worth) * (1 + sys.danger)) {
    const big = S.rng() < 0.2, pay = Math.round(y / Math.max(1, first ? ECON.discoveryMult : 1) * (big ? 24 : 7) * tradeMult(S) * nodeK(S, 'wreckDiver', 1));
    earn(S, pay, 'find'); S.stats.finds = (S.stats.finds || 0) + 1;
    tell(S, big ? 'log.find.artifact' : 'log.find.derelict', { system: sys.name, amount: pay }, big ? `An artifact, adrift in ${sys.name}. The Academy pays ${fmt(pay)}.` : `Found a derelict in ${sys.name}. Salvage worth ${fmt(pay)}.`, 'explore');
    S.fx.push({ type: 'find', name: sys.name, big });
  }
}
function planSurvey(S, from) {
  const g = S.gal, sh = S.ship, lim = safeLimit(S);
  const maxJ = clamp(Math.floor(sh.fuel / sh.d.jumpCost), 1, 5);
  const seen = new Map([[from, { j: 0, cum: 0 }]]), q = [from]; let best = null;
  while (q.length) {
    const c = q.shift(), n = seen.get(c);
    if (n.j >= maxJ) continue;
    for (const l of g.systems[c].links) {
      if (seen.has(l) || g.systems[l].danger > lim) continue;
      const m = { j: n.j + 1, cum: n.cum + surveyWorth(S, g.systems[l]) }; seen.set(l, m); q.push(l);
      const score = m.cum / (m.j + 0.3);
      if (!best || score > best[0]) best = [score, l];
    }
  }
  if (!best || best[0] < 0.12) return false;
  setRouteToSystem(S, best[1]);
  S.ap.note = g.systems[best[1]].visited ? `Surveying toward ${g.systems[best[1]].name}` : 'Exploring uncharted space';
  return true;
}
// ---- hunter: the liveliest ground the ship can hold
function planHunt(S, from) {
  if (oddsVs(S, PIRATE_SHIPS[0]) < 3 || pirFriend(S)) return false; // not yet a match for a skiff (earn a better ship first), or on terms with the pirates
  const g = S.gal, lim = safeLimit(S) + 0.15, dry = S.huntDry || {}; let best = null;
  for (const reach of [3, 7]) {
    for (const [sid, j] of bfsSys(S, from, reach, false)) {
      const s = g.systems[sid]; if (s.danger < 0.2 || s.danger > lim || dry[sid] > S.t) continue;
      const score = s.danger - 0.05 * j + (s.planets.some(p => p.inhabited) ? 0.06 : 0);
      if (!best || score > best[0]) best = [score, sid];
    }
    if (best) break;
  }
  if (!best) return false;
  S.ap.patrolT = 0;
  if (best[1] === from) { S.ap.goal = { patrol: true }; S.ap.note = 'Patrolling for pirates'; }
  else { setRouteToSystem(S, best[1]); S.ap.note = `Hunting pirates in ${g.systems[best[1]].name}`; }
  return true;
}
// In space with the route flown and nothing queued: what now?
function arriveIdle(S) { idlePlan(S); S.ap.plan = S.ap.note; }
function idlePlan(S) {
  const ap = S.ap, sys = sysOf(S), sh = S.ship;
  ap.route = []; ap.goal = null; ap.wp = null;
  if (S.course && S.course.length) { setRouteToSystem(S, S.course[S.course.length - 1]); ap.note = 'Following your course'; return; }
  if (raceCourse(S)) return;
  const port = sys.planets.some(openPort);
  const dz = S.distress;
  if (dz && dz.answered) {
    if (dz.spawned && dz.sys === S.sysId) { ap.goal = { distress: dz.id }; ap.note = `Going to the aid of the ${dz.ship}`; return; }
    if (!dz.spawned && dz.sys !== S.sysId && sh.fuel >= sh.d.jumpCost) { setRouteToSystem(S, dz.sys); ap.note = 'Answering a distress call'; return; }
  }
  if (S.siege) { ap.goal = { patrol: true, siege: true }; ap.note = `Fighting for tribute from ${planetById(S, S.siege.planet).name}`; return; }
  const rm = S.missions.find(m => m.type === 'rescue' && !m.stage && m.destSys === S.sysId);
  if (rm) { ap.goal = { rescue: rm.id }; ap.note = 'Searching for survivors'; return; }
  const dm = S.missions.find(m => m.dest != null && (m.story || m.string || m.rush || m.type === 'convoy' || m.type === 'rescue') && !planetById(S, m.dest).closed);
  if (dm && sh.hull >= sh.hullMax * 0.55) {
    if (dm.destSys === S.sysId) { ap.goal = { planet: dm.dest }; ap.note = `Delivering to ${planetById(S, dm.dest).name}`; return; }
    if (sh.fuel >= sh.d.jumpCost * 2) { setRouteToSystem(S, dm.destSys, dm.dest); ap.note = `Mission: ${dm.title}`; return; }
  }
  if (S.ents.some(e => e.mission && !e.dead)) { ap.goal = { patrol: true }; ap.note = 'Closing on the target'; return; }
  { const ot = orderTrip(S); if (ot) { const dest = planetById(S, ot.w.planet); // something on order: make for the port that fits it
      if (dest.sys === S.sysId) { ap.goal = { planet: dest.id }; ap.note = `Heading to ${dest.name} to fit ${ot.o.name}`; return; }
      if (sh.fuel >= sh.d.jumpCost) { setRouteToSystem(S, dest.sys, dest.id); ap.note = `Heading to ${dest.name} to fit ${ot.o.name}`; return; } } }
  const hurt = sh.hull < sh.hullMax * 0.55;
  if (!hurt && !ap.needPort) {
    if (raidOn(S) && S.policy === 'hunter' && raidGround(S, sys) && (ap.patrolT || 0) < ECON.patrolT && shipFree(S) >= S.ship.d.cargo * PIRACY.freeMin) { ap.goal = { patrol: true }; ap.note = 'Lying in wait for merchant traffic'; return; }
    if (S.policy === 'hunter' && sys.danger >= 0.2 && (ap.patrolT || 0) < ECON.patrolT) { ap.goal = { patrol: true }; ap.note = 'Patrolling for pirates'; return; }
    if (S.policy === 'explorer') {
      const sell = (sh.data || 0) >= stageRate(S) * ECON.dataHold || S.t - (S.lastDock || 0) > ECON.explorerDock || sh.fuel < sh.d.jumpCost * 2;
      if (!(sell && port) && planSurvey(S, S.sysId)) return;
    }
  }
  if (port) { const pl = nearestInhabited(S); ap.goal = { planet: pl.id }; ap.note = `Putting in at ${pl.name}`; return; }
  const t = sh.fuel >= sh.d.jumpCost ? nearestPortSystem(S, S.sysId) : null;
  if (t != null) { setRouteToSystem(S, t); ap.note = 'Making for port'; return; }
  ap.goal = { planet: sys.planets[0].id }; ap.note = 'Setting down to cool the drive';
}

// ---------------------------------------------------------------- entering a system
function jumpPoint(S, sid, toward) {
  const a = sysOf(S), b = S.gal.systems[toward];
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  return { x: Math.cos(ang) * SYSTEM_RADIUS, y: Math.sin(ang) * SYSTEM_RADIUS, ang, to: toward };
}
export function jumpPoints(S) { return sysOf(S).links.map(l => ({ ...jumpPoint(S, S.sysId, l), name: S.gal.systems[l].name })); }

function enterSystem(S, fromId) {
  const sys = sysOf(S), first = !sys.visited;
  if (first) { sys.visited = true; S.stats.discovered++; tell(S, 'log.discover', { system: sys.name }, `Discovered the ${sys.name} system.`, 'explore'); S.fx.push({ type: 'discover', name: sys.name }); }
  surveySystem(S, sys, first);
  sys.known = true; for (const l of sys.links) S.gal.systems[l].known = true;
  if (S.ship.d.mapper || legacyLv(S, 'drone')) for (const l of sys.links) for (const l2 of S.gal.systems[l].links) S.gal.systems[l2].known = true;
  { const r = S.duel && S.ents.find(e => e.duel && !e.dead); if (r) duelOver(S, r, false); }
  stowDrones(S); stowEscorts(S); if (S.siege) siegeFail(S); S.duel = null; if (S.hail) resolveHail(S, S.hail.auto, false);
  fightOver(S, S.fight && S.stats.kills > S.fight.kills0 && !S.ap.flee ? 'won' : 'fled');
  S.ents = []; S.shots = []; S.foe = null; S.fleetTarget = null; S.pool = null; S.cans = S.pods = []; S.encounter = null; S.boarding = null; chaseOver(S); S.skirmish = null;
  const sh = S.ship; sh.target = null;
  const back = fromId != null ? jumpPoint(S, S.sysId, fromId) : { x: SYSTEM_RADIUS, y: 0, ang: 0 };
  sh.x = back.x * 0.94; sh.y = back.y * 0.94; sh.vx = sh.vy = 0;
  // heading in toward the system
  sh.ang = Math.atan2(-back.y, -back.x); sh.vx = Math.cos(sh.ang) * 500; sh.vy = Math.sin(sh.ang) * 500;
  S.mode = 'space'; S.ap.phase = 'fly'; S.ap.timer = 0; S.ap.stuckT = 0; S.ap.flee = false; S.fx.push({ type: 'arrive', x: sh.x, y: sh.y }); S.arriveT = S.t; S.cornered = null; S.ap.surveyed = false; S.ap.scanT = 0; S.ap.surveyDone = [];
  if (sys.capital && !sys.hailedCap) { sys.hailedCap = true; const cp = sys.planets.find(p => p.inhabited); tell(S, 'log.capital', { gov: sys.gov, planet: cp ? cp.name : sys.name, system: sys.name }, '', 'explore'); }
  else if (!first && S.stats.jumps % 3 === 0) tell(S, 'log.arrive', { system: sys.name, gov: sys.gov, trait: sys.nebula ? 'nebula' : (S.gal.traitIds || [])[S.stats.jumps % Math.max(1, (S.gal.traitIds || []).length)] }, '', 'info');
  // inhabitants
  const rng = S.rng;
  enter8(S);
  fieldArrive(S); // asteroid fields
  populate(S, true);
  for (const r of S.titans || []) if (r.sys === S.sysId && !r.gone && !r.leaving && S.titanGal === S.galIndex) titanSpawn(S, r, null); // round twelve: a titan already here
  if (S.mode === 'space' && S.t > (S.crossingT || 0)) renownArrive(S); // round ten: your name arrives before you
  spawnEscorts(S); spawnMissionEnts(S); checkLeads(S);
  if (S.missions.some(m => m.type === 'convoy' && m.left > 0) && rng() < 0.5) spawnPirate(S, null, null, { raid: true });
  S.ambT = WORLD.ambientEvery[0]; S.encT = 1;
  spawnBounties(S);
  S.spawnT = 14 + rng() * 20;
}
// Named targets wait in their system until the ship that took the job is up to the fight.
function spawnBounties(S) {
  if (S.ents.some(e => e.mission && !e.dead)) return; // one at a time
  const m = S.missions.find(m => m.type === 'bounty' && m.destSys === S.sysId && !m.dead && !(pirFriend(S) && !m.foe) && bountyOdds(S, m) >= 1.2 * bountyNerve(S));
  if (!m) return;
  m.seenT = S.t; m.tries = (m.tries || 0) + 1; // (round ten: tries, for the cold-trail rule in planMissions)
  const name = m.bossName || m.title.replace('Bounty: ', '');
  let p;
  if (m.foe) { // a warship of another power, of the same weight as the pirate the fee was set for
    const type = GOV_FLEET[m.foe][clamp(m.tier - 2, 0, 2)], k = PIRATE_POWER[clamp(m.tier - 1, 0, 4)] * enemyScale(S) / npcPower(type), a = S.rng() * TAU;
    p = spawnNpc(S, type, { gov: m.foe, role: 'target', team: teamOf(m.foe), scale: { hp: k, dmg: 1 + (k - 1) * 0.5 }, name, at: { x: Math.cos(a) * SYSTEM_RADIUS * 0.8, y: Math.sin(a) * SYSTEM_RADIUS * 0.8 } });
    p.hostileP = true; p.provoked = true; p.tier = m.tier;
  } else p = spawnPirate(S, m.tier, name, { hull: m.hull });
  p.mission = m; p.hullMax = p.hull * bossHull(m) * (bossFit(S, m) ? clamp(bountyOddsRaw(S, m) / 1.3, 0.3, 1) : 1); p.hull = p.hullMax * (m.hp ?? 1);
  if (bossFit(S, m) && bountyOddsRaw(S, m) < 1.3) { const k = clamp(Math.sqrt(bountyOddsRaw(S, m) / 1.3), 0.55, 1); p.shieldMax *= k; p.shield *= k; p.d = { ...p.d, dps: p.d.dps * k, dmgMult: (p.d.dmgMult || 1) * k }; } // m.hp: what we left of them last time
  // they wait for a fair fight too: not while their friends already have us busy
  if (fightOdds(S, S.ents.filter(x => (x.team === 'pirate' || x.hostileP) && !x.dead && !x.disabled)) < 1.05) { S.ents.splice(S.ents.indexOf(p), 1); m.busy = (m.busy || 0) + 1;
    // (round ten: a target that will not show while the system is this busy is not waited on for ever: after the second time, the job is dropped; a string's step is offered again at the bar)
    if (m.busy >= 2 && !m.story) { S.missions = S.missions.filter(x => x !== m); S.fx.push({ type: 'job', what: 'dropped', mission: m.id }); logMsg(S, `${name} will not show while ${sysOf(S).name} is this busy. The job is dropped${m.string ? ': the office will post it again' : ''}.`, 'mission'); }
    return; }
  m.spawned = (m.spawned || 0) + 1;
  if (m.boss && !m.foe && p.team === 'pirate') bossSetup(S, p, m);
  tell(S, 'log.bounty.here', { name, system: sysOf(S).name }, `${name} is somewhere in this system.`, 'mission');
}

// Pirates come sized to the ship in front of them: mostly a little under its weight, with smaller
// escorts. What makes bad space bad is how many of them there are (see spawnPirate).
function pirateTier(S) {
  const P = powerOf(S.ship.d), r = S.rng();
  let c = 0; for (let i = 0; i < PIRATE_SHIPS.length; i++) if (PIRATE_POWER[i] <= P * pirateMatch(S)) c = i;
  const live = S.ents.some(e => e.team === 'pirate' && !e.dead);
  const c0 = c;
  if (live) c -= 1 + (r < 0.3 ? 1 : 0);
  else if (r < 0.3) c -= 1;
  return clamp(c, Math.max(0, c0 - 2), Math.min(PIRATE_SHIPS.length - 1, 3 + S.galIndex));
}
function spawnPirate(S, tierOverride, name, opt = {}) {
  const named = tierOverride != null;
  if (!named && !opt.force && S.t < (S.graceT || 0)) return null;
  let idx = named ? clamp(tierOverride - 1, 0, PIRATE_SHIPS.length - 1) : pirateTier(S);
  let type = PIRATE_SHIPS[idx];
  let sp0 = opt.species || null; if (!sp0 && !named) { if (S.nextSp) { sp0 = S.nextSp; S.nextSp = null; } else sp0 = speciesFor(S, { team: 'pirate', id: UID }); } // the people aboard, known before the ship is built: some come as packs
  // Between hull classes, crews make the difference: a pirate is tuned up toward a share of the
  // player's power (veterans and elites), so a refitted flagship still meets something worth a shot.
  let vet = 1;
  if (!named) {
    const escort = S.ents.some(x => x.team === 'pirate' && !x.dead);
    // a real fight or a quick one: the old spread (half to all of the match) left almost nothing near parity
    const r0 = S.rng(), roll = Math.random(), lone = !escort && !opt.raid && opt.big == null, wary = S.t < (S.cautionT || 0) || graceOn(S), ease = Math.max(0.5, 1 - COMBAT.beatEase * (S.beats || []).filter(t => S.t - t < COMBAT.beatWindow).length) * (wary ? COMBAT.cautionSize : 1),
      dK = nerveOf(S).dreadK || 1, dread = lone && !wary && roll < COMBAT.deadlyShare * dK && powerOf(S.ship.d) > COMBAT.shyPower && S.t > (S.dreadT || 0) && S.t > (sysOf(S).dreadT || 0);
    const big = opt.big != null ? opt.big : dread || (lone && roll < (COMBAT.deadlyShare * dK + COMBAT.seriousShare) * (graceOn(S) ? 0 : wary ? 0.3 : 1)), band = dread ? COMBAT.deadly : big ? COMBAT.serious : COMBAT.trash;
    if (dread) { opt.dread = true; S.dreadT = S.t + COMBAT.dreadCd / dK; sysOf(S).dreadT = S.t + 3600; }
    // A real fight is sized against everything we bring (the escorts fight too), and exactly: the crew is tuned to
    // the power asked for, whatever hull that takes (measured: the old caps left a "deadly" crew at 0.9-1.3 of the
    // flagship and about half of a hunter's fleet). A quick one is sized as it always was.
    const exact = ((big || dread) && !opt.frac) || opt.want != null;
    const want = opt.want != null ? opt.want : (exact ? (COMBAT.crewTrim || 1) * fleetRef(S) * (1 + COMBAT.galCrew * Math.min(4, S.galIndex)) * ((COMBAT.crewOrder && COMBAT.crewOrder[S.policy]) || 1) * (COMBAT.greenCrew + (1 - COMBAT.greenCrew) * clamp(powerOf(S.ship.d) / COMBAT.seriousBountyP, 0, 1)) : powerOf(S.ship.d)) * (opt.frac || pirateMatch(S) * (band[0] + (band[1] - band[0]) * r0) * (escort || opt.raid ? 1.2 : 1) * (opt.frac ? 1 : ease));
    if (big || dread) opt.serious = true;
    if (!opt.pack && !opt.nem && !opt.raid && !opt.frac && opt.idx == null && !opt.hull && !opt.single) { const alt = speciesSpawn(S, opt, { want, big, dread, lone, sp0 }); if (alt !== undefined) return alt; }
    const cap = Math.min(PIRATE_SHIPS.length - 1, 3 + S.galIndex);
    if (exact) {
      const gk = Math.sqrt(enemyScale(S) * (1 + (enemyScale(S) - 1) * 0.5)); // the galaxy's own scale is already in the hull: take it out of the tuning
      let i2 = 0; for (let i = 0; i <= (dread ? PIRATE_SHIPS.length - 1 : cap); i++) if (PIRATE_POWER[i] * gk <= want) i2 = i;
      opt.idx = i2; vet = Math.max(0.5, want / (PIRATE_POWER[i2] * gk));
    } else {
      const top = idx === cap;
      vet = clamp(want / PIRATE_POWER[idx], opt.frac ? 0.4 : 1, top ? ECON.vetTop : ECON.vetMax);
    }
  }
  if (opt.idx != null) { idx = opt.idx; type = PIRATE_SHIPS[idx]; }
  const gs = enemyScale(S);
  // another hull of the same weight: a raider among the marauders, a stolen warship for a boss
  if (!opt.hull && !opt.frac) opt.hull = opt.nem && opt.nem.type && String(opt.nem.type).startsWith('p_') ? opt.nem.type : opt.raid ? (idx >= 1 && Math.random() < 0.4 ? 'p_boarder' : null) : named ? null : classFor(S, idx + 1, sp0 || 'human', false); // (a named target keeps the hull its tier always flew)
  const hull = opt.hull && NPC_LOADOUT[opt.hull] ? opt.hull : opt.raid && (idx === 1 || idx === 2) ? 'raider' : type;
  const k = (hull === type ? 1 : PIRATE_POWER[idx] / npcPower(hull)) * ((PIRATE_CLASS[hull] || {}).power || 1);
  const e = makeShip(hull, pirateOutfits(hull), 'pirate', S, { hp: gs * vet * k, dmg: (1 + (gs - 1) * 0.5) * vet * k });
  e.gov = 'pir'; e.role = 'pirate'; e.raid = !!opt.raid; e.cls = hull; e.clsName = (PIRATE_CLASS[hull] || {}).name || SHIPS[hull].name;
  if (opt.nem) e.nem = opt.nem;
  if (opt.serious) { e.serious = true; e.form = rollForm(); }
  if (opt.dread) { e.dreadPay = true; e.fast = true; }
  else if (opt.serious && !named && !opt.frac && Math.random() < (typeof COMBAT.fastShare === 'number' ? COMBAT.fastShare : COMBAT.fastShare[S.policy] ?? 0.4)) e.fast = true; // some crews that mean it have the legs to run us down
  if (opt.dread) { e.dread = true; name = name || `${makeName(S.rng)} ${NEMESIS_NAMES[(S.rng() * NEMESIS_NAMES.length) | 0]}`; }
  e.vet = vet; e.rank = opt.nem ? '' : vet >= 2.2 ? 'Elite ' : vet >= 1.4 ? 'Veteran ' : '';
  if (!named && !opt.force && !opt.dread && !(opt.serious && sysOf(S).danger > 0.3)) { // (a deadly crew, and a serious one in rough space, come whatever the odds: that is the point of them)
    // a pack is only as big as the system is lawless: in quiet space they do not gang up past a fair fight
    const pack = S.ents.filter(x => x.team === 'pirate' && !x.dead && !x.disabled && !x.truce);
    if (fightOdds(S, [...pack, e]) < ECON.packOdds - ECON.packDanger * sysOf(S).danger) return null;
  }
  const ang = S.rng() * TAU;
  const R = SYSTEM_RADIUS * 0.9;
  e.x = Math.cos(ang) * R; e.y = Math.sin(ang) * R; e.ang = ang + Math.PI;
  if (opt.ambush) { const r = 1500 + S.rng() * 400; e.x = S.ship.x + Math.cos(ang) * r; e.y = S.ship.y + Math.sin(ang) * r; e.ambush = true; } // out of the murk, close in
  // a fast crew does not come in from the rim to chase a ship in transit: it is waiting on the lane, ahead of her (e.intercept)
  if (e.fast && !opt.ambush && S.mode === 'space' && !S.manual && !(S.ap.goal && S.ap.goal.patrol)) {
    const sh = S.ship, gp = S.ap.goal && S.ap.goal.planet != null ? planetById(S, S.ap.goal.planet) : null, to = gp && gp.sys === S.sysId ? gp : S.ap.route.length ? nextJumpPoint(S) : null;
    if (to) { const d = dist(sh, to), a = Math.atan2(to.y - sh.y, to.x - sh.x), r = Math.min(1700, d * 0.75), side = (S.rng() - 0.5) * 500;
      if (d > 900) { e.x = sh.x + Math.cos(a) * r - Math.sin(a) * side; e.y = sh.y + Math.sin(a) * r + Math.cos(a) * side; e.ang = a + Math.PI; e.intercept = true; e.target = sh; emg(S, 'intercepted', 30); } }
  }
  e.name = name || (opt.nem ? opt.nem.name : null); e.bounty = Math.round(SHIPS[type].bounty * ECON.bountyK * (S.policy === 'hunter' ? 1 : COMBAT.bountyOther) * (1 + COMBAT.bountyGal * S.galIndex) * Math.pow(1 / tough(e), COMBAT.toughBounty) * Math.pow(vet, ECON.vetBounty) * payMult(S) * (0.75 + S.rng() * 0.5));
  e.tier = idx + 1; if (e.dreadPay) e.bounty = Math.round(e.bounty * (typeof COMBAT.dreadBounty === 'number' ? COMBAT.dreadBounty : COMBAT.dreadBounty[S.policy] ?? 10) / (S.policy === 'hunter' ? 1 : COMBAT.bountyOther)); else if (e.serious && !named && !opt.frac) e.bounty = Math.round(e.bounty * (1 + (COMBAT.seriousBounty - 1) * clamp(powerOf(S.ship.d) / COMBAT.seriousBountyP, 0.25, 1)));
  e.bounty = Math.round(e.bounty * ((PIRATE_CLASS[hull] || {}).bounty || 1) * (e.serious && !named && !opt.dread && !opt.frac ? COMBAT.crewPay ?? 1 : 1));
  for (const k2 of e.d.weapons) if (OUTFITS[k2].ammoMax) e.ammo[k2] = OUTFITS[k2].ammoMax;
  if (sp0) { e.species = sp0; const c = S.stats.species || (S.stats.species = {}); c[sp0] = (c[sp0] || 0) + 1; } { const cc = S.stats.cls || (S.stats.cls = {}); cc[hull] = (cc[hull] || 0) + 1; }
  pilotFor(S, e); doctrineFit(S, e, { ...opt, named });
  if (opt.serious && !opt.pack && !named) { const k = e.species + '/solo' + (opt.dread ? '!' : ''), b = S.stats.metBy || (S.stats.metBy = {}); b[k] = (b[k] || 0) + 1; }
  // a pirate that turns up while a pack is already here joins it: the first one in leads
  const lead = named || opt.nem || opt.frac || opt.dread || opt.pack ? null : openSquad(S, o => o.team === 'pirate' && !o.mission && !o.forDistress && !o.truce && !o.ai.lurk && !o.bossGuard && !!o.raid === !!e.raid, 4);
  joinSquad(S, opt.dread ? e : e, opt.dread ? null : lead);
  S.ents.push(e);
  if (opt.dread) { // telegraphed: the captain can see what this is before it is on him
    S.fx.push({ type: 'encounter', kind: 'danger', e, x: e.x, y: e.y, name: e.name }); S.encounter = { kind: 'danger', t0: S.t, id: e.id, name: e.name };
    tell(S, 'log.danger', { name: e.name, hull: SHIPS[e.type].name, system: sysOf(S).name }, `${e.name} is in this system, in a ${SHIPS[e.type].name} that is more than a match for us.`, 'combat'); emg(S, 'dread');
  }
  return e;
}
function pickWaypoint(S, e) {
  const sys = sysOf(S); const rng = S.rng;
  if (rng() < 0.65) { const pls = sys.planets.filter(p => p.inhabited); if (pls.length) return pls[(rng() * pls.length) | 0]; }
  return jumpPoint(S, S.sysId, sys.links[(rng() * sys.links.length) | 0]);
}

// ================================================================ standing
// S.rep[gov] runs -100..100 for the seven nations (LAW_GOVS: fed, reb, aur, kes, ool, rha, tol), none (independent worlds) and pir (the pirates).
export const hasTrait = (S, id) => !!(S.gal && S.gal.traitIds && S.gal.traitIds.includes(id));
export function legalStatus(S, gov) {
  const r = S.rep[gov] ?? 0, T = gov === 'pir' ? LEGAL_PIR : LEGAL; let out = T[0];
  for (const l of T) if (r >= l.min) out = l;
  return { id: out.id, name: out.name, desc: out.desc, rep: r, gov };
}
function repAdd(S, gov, n) {
  if (n > 0 && gov !== 'pir' && S.rank) xpGain(S, n * RANK.repSecs, 'rep'); // round ten: standing gained is XP
  if (!gov || S.rep[gov] == null || !n) return 0;
  const was = legalStatus(S, gov).id, r0 = S.rep[gov];
  if (n > 0 && r0 > 0) n *= 1 - r0 / 115;                       // a good name is slower to polish
  if (n < 0 && S.perks[gov] && n > -8) n *= 0.5;                // a charter forgives small things
  if (gov === 'pir' && n > 0 && n < 5 && r0 + n > WORLD.pirTributeCap && r0 < WORLD.pirFriend && !S._raidRep) n = Math.max(0, WORLD.pirTributeCap - r0);
  S.rep[gov] = clamp(r0 + n, -100, 100);
  if (n > 0 && gov !== 'pir' && !S._awayRep) { const a = S._repAcc || (S._repAcc = {}); a[gov] = (a[gov] || 0) + S.rep[gov] - r0; } // (round fourteen: the slow average of standing earned, for time away)
  const now = legalStatus(S, gov);
  if (now.id !== was) {
    tell(S, S.rep[gov] > r0 ? 'log.rep.up' : 'log.rep.down', { gov, rank: now.name }, `${GOVS[gov].name}: your standing is now ${now.name}.`, 'rep');
    S.fx.push({ type: 'standing', gov, status: now.id, up: S.rep[gov] > r0 });
    refreshAccess(S);
  }
  return S.rep[gov] - r0;
}
// Ports of a government that has outlawed us are closed (pirate havens never are).
function refreshAccess(S) {
  for (const s of S.gal.systems) for (const p of s.planets) p.closed = !!p.inhabited && closedTo(S, s.gov);
}
// (a nation with closeWanted, the Concord, shuts its pads to the Wanted too: by regulation)
const closedTo = (S, gov) => gov !== 'pir' && (S.rep[gov] <= -60 || (!!(NATION[gov] && NATION[gov].closeWanted) && S.rep[gov] < -25));
const customsK = gov => (NATION[gov] && NATION[gov].customs) ?? 1;
// What a nation's ports give back (below 1) or add (above 1) on a purchase: item = { k: outfit id, bay: a bay fitting or bay refit, hull: hull id }.
export function dealAt(gov, item) {
  const N = NATION[gov]; if (!N) return 1; const D = N.deal || {}; let k = D.all || 1;
  if (item) { if (item.bay && D.bay) k *= D.bay; if (item.hull && D.hull && D.hull[item.hull]) k *= D.hull[item.hull]; if (item.k && D.outfit && D.outfit[item.k]) k *= D.outfit[item.k];
    if (item.k && N.any && OUTFIT_GOV[item.k] && OUTFIT_GOV[item.k].gov !== gov) k *= N.any; }
  return k;
}
// A great station's own terms (STATIONS.kinds[pl.big]): repair, jobs, deal { hull, refit, bay, outfit }. item as dealAt's, plus { refit: true }.
const stationK = pl => (pl && pl.big && STATIONS.kinds[pl.big]) || {};
export function stationDeal(pl, item) {
  const D = stationK(pl).deal; if (!D || !item) return 1;
  return item.hull ? D.hull ?? 1 : item.refit ? D.refit ?? 1 : item.bay ? D.bay ?? 1 : item.k ? D.outfit ?? 1 : 1;
}
const stationInfo = key => { const K = STATIONS.kinds[key]; return K ? { key, label: K.label, kind: K.kind, diameter: K.diameter, dock: key !== STATIONS.relay && key !== STATIONS.nest, repair: K.repair ?? STATIONS.repair, jobs: K.jobs ?? STATIONS.jobs, deal: { ...(K.deal || {}) }, perk: K.perk || '', hangar: STATIONS.hangar, move: STATIONS.move } : null; };
// How two nations stand in this galaxy: 'allied' | 'wary' | 'war' ('same' for one nation, 'none' where either is not a nation).
export const relation = (S, a, b) => a === b ? 'same' : (S.gal.relations && S.gal.relations[a] && S.gal.relations[a][b]) || 'none';
const alliedTo = (S, a, b) => relation(S, a, b) === 'allied';
// Standing with a people follows its individuals: what is done to or for a ship's crew is heard of by their own nation, under whatever flag they fly.
// Outlaws are nobody's: a pirate crew of any people costs and earns nothing with its nation. `flag` is the government already credited (no double count).
const nationOf = e => { const p = e && e.species && PEOPLES[e.species]; return p ? p.nation : null; };
function kinRep(S, e, n, flag) { const g = nationOf(e); if (!g || g === flag || !e || e.team === 'pirate' || e.gov === 'pir' || e.drone) return 0; return repAdd(S, g, n); }
const openPort = p => p.inhabited && !p.closed;
// space where the patrols shoot on sight: the captain routes round it
const outlawIn = (S, s) => s.gov !== 'pir' && S.rep[s.gov] <= -60;
const discountAt = (S, gov) => { if (gov === 'pir') return S.rep.pir >= 50 ? 0.06 : 0; const r = S.rep[gov] ?? 0, rk = (NATION[gov] && NATION[gov].rank) ?? 1; for (const [min, d] of WORLD.discount) if (r >= min) return (d + (S.perks[gov] ? 0.01 : 0)) * rk; return S.perks[gov] ? 0.01 * rk : 0; }; // (rank: the Court counts standing double, the Concord's prices are exact)
// What a port makes of us: { open, status, fee, discount, why }.
export function portAccess(S, pl) {
  const gov = pl.gov || 'none', st = legalStatus(S, gov), rate = stageRate(S);
  const out = { open: true, gov, status: st.id, statusName: st.name, fee: 0, discount: 0, why: '' };
  if (!pl.inhabited) return out;
  if (gov === 'pir') { if (S.rep.pir < WORLD.pirFriend) { out.fee = Math.round(rate * WORLD.havenCut); out.why = 'The haven takes its cut from strangers'; } out.discount = discountAt(S, gov); }
  else {
    if (pl.closed && !(pl.bribedT > S.t)) { out.open = false; out.why = `${GOVS[gov].name} has closed its ports to you`; }
    else if (S.rep[gov] <= -25) { out.fee = Math.round(rate * WORLD.portFee); out.why = 'A wanted captain pays to land'; }
    out.discount = discountAt(S, gov);
  }
  if (pl.plague) { out.fee += Math.round(rate * 4); out.why = out.why || 'Quarantine fees'; }
  return out;
}
// Money back on a purchase made where we are well thought of.
function rebate(S, cost, item) {
  const pl = S.mode === 'docked' ? S.dockedAt : null; if (!pl) return 0;
  // ... and the nation's own terms (dealAt): salvaged bays cheap in a Tolm yard, a markup on everything in a human port (a surcharge is taken, never past the purse)
  let back = Math.round(cost * (discountAt(S, pl.gov || 'none') + renownDeal(S, pl.gov) + 1 - dealAt(pl.gov || 'none', item) * stationDeal(pl, item))); // (round ten: renownDeal, loved or hated)
  if (back < 0) back = -Math.min(Math.max(0, S.credits), -back);
  if (back) { S.credits += back; S.stats.spent -= back; }
  return back;
}
const jobBonus = (S, m) => (1 + (m.gov ? discountAt(S, m.gov) : 0)) * (m.gov && (S.rep[m.gov] ?? 0) >= 10 ? nodeK(S, 'contracts', 1) : 1) * (m.type === 'convoy' ? nodeK(S, 'convoyCaptain', 1) : 1); // (round ten: two Book nodes)
export function pardonCost(S, gov) {
  const r = S.rep[gov] ?? 0;
  if (gov === 'pir') return r >= WORLD.pirFriend ? 0 : Math.round(stageRate(S) * WORLD.pardon * (WORLD.pirFriend + 5 - r) / 10);
  return r >= -5 ? 0 : Math.round(stageRate(S) * WORLD.pardon * (-5 - r) / 10);
}
function buyPardon(S, gov) {
  const pl = S.mode === 'docked' ? S.dockedAt : null, cost = pardonCost(S, gov);
  if (!pl || !pl.inhabited || !cost || S.credits < cost) return false;
  // a government's own office, or a broker on an independent world; the pirates only deal at a haven
  if (gov === 'pir' ? pl.gov !== 'pir' : !(pl.gov === gov || pl.gov === 'none' || pl.gov === 'pir')) return false;
  earn(S, -cost, 'fines'); S.record.fines += cost;
  if (gov === 'pir') {
    S.rep.pir = WORLD.pirFriend + 5; for (const g of LAW_GOVS) repAdd(S, g, -12); refreshAccess(S);
    const dropped = S.missions.filter(m => m.type === 'bounty' && !m.foe && !m.story); S.missions = S.missions.filter(m => !dropped.includes(m));
    for (const e of S.ents) if (e.team === 'pirate') { e.hostileP = false; e.target = null; if (e.mission) { e.mission = null; e.ai.leave = true; } }
    logMsg(S, `You buy into the Rim brotherhood for ${fmt(cost)}. The lawful powers hear of it${dropped.length ? `; ${dropped.length} pirate bount${dropped.length > 1 ? 'ies are' : 'y is'} torn up` : ''}. The story's pirate quarry will keep until you fall out with them.`, 'rep');
  }
  else { S.rep[gov] = -5; if (S.wanted) delete S.wanted[gov]; refreshAccess(S); tell(S, 'log.pardon', { gov, amount: cost }, `${GOVS[gov].name} wipes your record for ${fmt(cost)}.`, 'rep'); }
  S.fx.push({ type: 'standing', gov, status: legalStatus(S, gov).id, up: true });
  return true;
}
function repDecay(S, secs) {
  // (an outlaw's name mends three times as fast until the ports reopen: nobody stays shut out for long)
  for (const g of [...LAW_GOVS, 'none']) if (S.rep[g] < -5) repAdd(S, g, Math.min(-5 - S.rep[g], secs / WORLD.repDecay * (S.rep[g] <= -60 ? 3 : 1)));
  if (S.rep.pir < WORLD.repStart.pir) S.rep.pir = Math.min(WORLD.repStart.pir, S.rep.pir + secs / WORLD.repDecay);
}
const atWar = (S, a, b) => relation(S, a, b) === 'war';
// Warships of two nations: at war they fight on sight; allies never; a raider or an occupier (e.against: whose ground it came onto) fights that nation and its allies; wary neighbours otherwise leave each other be.
function warHostile(S, a, b) {
  if (!a.war || !b.war || a.gov === b.gov) return false;
  const r = relation(S, a.gov, b.gov); if (r === 'war') return true; if (r === 'allied') return false;
  return (!!a.against && (a.against === b.gov || alliedTo(S, a.against, b.gov))) || (!!b.against && (b.against === a.gov || alliedTo(S, b.against, a.gov)));
}

// ================================================================ the living galaxy
const NPC_POWER = {};
const npcPower = t => NPC_POWER[t] || (NPC_POWER[t] = powerOf(derive(t, npcOutfits(t), null, 1, true)));
const teamOf = gov => gov === 'none' ? 'trader' : gov === 'pir' ? 'pirate' : gov;
// The hull from `list` (light to heavy) and the crew quality that make a ship of `frac` of the
// flagship's combat power: the galaxy's navies grow with the captain, as its pirates do.
function sized(S, list, frac) {
  const want = Math.max(45, powerOf(S.ship.d) * frac);
  let type = list[0]; for (const t of list) if (npcPower(t) <= want) type = t;
  const k = clamp(want / npcPower(type), 0.7, 7);
  return { type, scale: { hp: k, dmg: k }, power: npcPower(type) * k, rank: k >= 2.2 ? 'Elite ' : k >= 1.4 ? 'Veteran ' : '' };
}
function spawnNpc(S, type, o) {
  const e = makeShip(type, npcOutfits(type), o.team, S, o.scale || 1, true);
  if (FLEET_CLASS[type] && FLEET_CLASS[type].gov === o.gov && o.team !== 'pirate') e.species = GOVS[o.gov].people; // round twelve: a nation's own line is crewed by its own people
  e.gov = o.gov; e.role = o.role === 'own' ? 'owner' : o.role; e.war = !!o.war; e.law = !!o.law; if (o.name) e.name = o.name; if (o.rank) e.rank = o.rank; if (o.role === 'own') e.team = 'owner'; // (round ten: the white hull is nobody's merchant)
  const sys = sysOf(S), rng = S.rng, pls = sys.planets.filter(p => p.inhabited);
  if (o.at) { e.x = o.at.x + (rng() - 0.5) * 180; e.y = o.at.y + (rng() - 0.5) * 180; e.ang = rng() * TAU; e.spawn = o.at.size ? 'launch' : 'present'; if (o.at.size) S.fx.push({ type: 'npclaunch', x: e.x, y: e.y, e }); }
  else if (o.byJump || !pls.length || rng() >= 0.7) {
    const jp = jumpPoint(S, S.sysId, o.from ?? sys.links[(rng() * sys.links.length) | 0]);
    e.x = jp.x * 0.96 + (rng() - 0.5) * 160; e.y = jp.y * 0.96 + (rng() - 0.5) * 160; e.ang = Math.atan2(-jp.y, -jp.x);
    e.spawn = o.byJump ? 'jump' : 'present';
    if (o.byJump) { e.vx = Math.cos(e.ang) * e.d.speed; e.vy = Math.sin(e.ang) * e.d.speed; S.fx.push({ type: 'npcjump', dir: 'in', x: e.x, y: e.y, ang: e.ang, e }); }
  } else { const p = pls[(rng() * pls.length) | 0]; e.x = p.x + (rng() - 0.5) * 100; e.y = p.y + (rng() - 0.5) * 100; e.ang = rng() * TAU; e.spawn = 'present'; }
  e.ai.dest = pickWaypoint(S, e); e.ai.mode = 'travel';
  pilotFor(S, e);
  S.ents.push(e); return e;
}
function spawnTrader(S, byJump) {
  const sys = sysOf(S), rng = S.rng, r = rng();
  const tf = (NATION[sys.gov] && NATION[sys.gov].traffic) || [0.45, 0.22, 0.18]; // (what a nation's merchants fly: Colonial farm haulers, Sirren couriers and liners, Kessin freight, Oolan liners, Rhask couriers, Tolm salvage haulers)
  const type = r < tf[0] ? 'hauler' : r < tf[0] + tf[1] ? 'freighter' : r < tf[0] + tf[1] + tf[2] ? 'courier' : (sys.planets.some(p => p.inhabited) ? 'liner' : 'hauler');
  const e = spawnNpc(S, type, { gov: sys.gov === 'pir' ? 'none' : sys.gov, role: 'trader', team: 'trader', byJump });
  if (!byJump && type !== 'courier' && rng() < WORLD.strandChance) { const a = rng() * TAU, R = 1200 + rng() * 1300; e.stranded = true; e.x = Math.cos(a) * R; e.y = Math.sin(a) * R; e.vx = e.vy = 0; }
  // now and then it is a ship we have met: one we once pulled out of a fight
  else if (S.friends && S.friends.length && Math.random() < 0.14) { const f = S.friends[(Math.random() * S.friends.length) | 0]; if (f.type === type && !S.ents.some(x => x.friend === f)) { e.friend = f; e.name = f.name; e.saved = true; } }
  return e;
}
function spawnPatrol(S, gov, role, o = {}) {
  // whose ground a nation's warship has come onto, if not its own: the owner's (a raid, an occupation) or, for the owner in a system held against it, the holder's
  const sys0 = sysOf(S), c0 = S.control && S.control[sys0.id];
  if (o.against === undefined && LAW_GOVS.includes(gov)) o = { ...o, against: gov !== sys0.gov ? (LAW_GOVS.includes(sys0.gov) ? sys0.gov : null) : c0 && c0.gov !== gov && LAW_GOVS.includes(c0.gov) ? c0.gov : null };
  const NP = NATION[gov] && NATION[gov].patrol;
  if (NP && S.ents.length < WORLD.maxAmbient + 12) return patrolPack(S, gov, role, o, NP);
  const z = sizedLine(S, GOV_FLEET[gov] || GOV_FLEET.none, o.frac || (role === 'patrol' ? 0.34 : 0.3));
  const e = spawnNpc(S, z.type, { gov, role, team: teamOf(gov), scale: z.scale, rank: z.rank, war: LAW_GOVS.includes(gov), law: true, ...o });
  if (o.against) e.against = o.against;
  doctrineFit(S, e, {});
  // warships of one power on one errand fly as a squadron
  if (!o.solo) { const lead = openSquad(S, x => x !== e && x.gov === gov && x.role === role && !x.siege && !x.cavalry && dist(x, e) < 1500, 3); joinSquad(S, e, lead); if (lead) e.ai.dest = lead.ai.dest; }
  return e;
}
// A nation whose patrols are groups (NATION[gov].patrol): a Rhask pack, a Kessin wing behind its screen. Sized as ONE ship of the usual strength
// (the lead `lead` times a member, the others counting `split` each, as a pirate pack is), all of one people, one squad. Returns the lead.
function patrolPack(S, gov, role, o, NP) {
  const frac = o.frac || (role === 'patrol' ? 0.34 : 0.3), w = NP.w || 1, unit = frac / (NP.lead + NP.split * (NP.n - 1) * w); let L = null;
  for (let i = 0; i < NP.n; i++) {
    const z = i && NP.screen ? sized(S, [NP.screen], unit * w) : sizedLine(S, GOV_FLEET[gov], unit * (i ? w : NP.lead));
    const e = spawnNpc(S, z.type, { gov, role, team: teamOf(gov), scale: z.scale, rank: z.rank, war: true, law: true, ...o, ...(L ? { at: { x: L.x, y: L.y }, byJump: false } : {}) });
    if (o.against) e.against = o.against;
    if (L) { e.species = L.species; e.ang = L.ang; e.vx = L.vx; e.vy = L.vy; e.spawn = L.spawn; e.ai.dest = L.ai.dest; }
    doctrineFit(S, e, {});
    if (L) joinSquad(S, e, L); else { L = e; joinSquad(S, e, null); }
    e.packW = i ? w : NP.lead;
  }
  L.packN = NP.n; return L;
}
function spawnConvoy(S) {
  const sys = sysOf(S), rng = S.rng, from = sys.links[(rng() * sys.links.length) | 0];
  const lead = spawnNpc(S, 'freighter', { gov: sys.gov, role: 'trader', team: 'trader', byJump: true, from });
  const two = spawnNpc(S, 'freighter', { gov: sys.gov, role: 'trader', team: 'trader', byJump: true, from }); two.ai.dest = lead.ai.dest;
  const g = spawnPatrol(S, sys.gov, 'patrol', { byJump: true, from, frac: 0.28 }); g.ai.dest = lead.ai.dest;
}
// Which rival power might send a raid into this system: its neighbour across a border, or (in a
// galaxy at war) the other side, anywhere.
// (seven nations: a nation at war with this one raids across a shared border, and from anywhere in a galaxy with the `war` trait; a wary neighbour
// raids RELATIONS.raidWary as often; an ally never.)
function raidGov(S, sys) {
  const R = S.gal.relations && S.gal.relations[sys.gov]; if (!R) return null;
  const war = hasTrait(S, 'war'), c = [];
  for (const g of LAW_GOVS) { if (g === sys.gov) continue; const near = !!(sys.border && sys.border.includes(g)), w = R[g] === 'war' ? (near || war ? 1 : 0) : R[g] === 'wary' && near ? RELATIONS.raidWary : 0; if (w > 0) c.push([g, w]); }
  if (!c.length) return null;
  let x = S.rng() * c.reduce((a, q) => a + q[1], 0), i = 0; while (i < c.length - 1 && (x -= c[i][1]) > 0) i++;
  return S.rng() < c[i][1] ? c[i][0] : null;
}
function spawnRaid(S, gov) {
  if (Math.random() < FLEETS.action.share && fleetAction(S, gov)) return; // round twelve: two lines meet
  const sys = sysOf(S), n = 1 + (S.rng() < 0.5 ? 1 : 0), from = sys.links.find(l => S.gal.systems[l].gov === gov) ?? sys.links[0];
  for (let i = 0; i < n; i++) spawnPatrol(S, gov, 'raid', { byJump: true, from, frac: NATION[gov] && NATION[gov].patrol ? 0.3 * (n > 1 ? 1.6 : 1) : 0.3 }); // (a nation of packs sends one pack, as strong as the two ships)
  if (!S.ents.some(e => e.role === 'patrol' && e.gov === sys.gov)) spawnPatrol(S, sys.gov, 'patrol', {});
  sys.alarmT = S.t; S.stats.battles = (S.stats.battles || 0) + 1;
  tell(S, 'log.raid', { gov, system: sys.name }, `${GOVS[gov].short} raiders have jumped into ${sys.name}. The ${GOVS[sys.gov].short} patrol turns to meet them.`, 'event');
  S.fx.push({ type: 'battle', gov, vs: sys.gov });
}
// A port under threat launches what it has.
function defenceResponse(S) {
  const sys = sysOf(S); if (sys.gov === 'pir' || S.t < (sys.defT || 0)) return;
  const pls = sys.planets.filter(p => p.inhabited); if (!pls.length) return;
  let def = 0, raid = false; for (const e of S.ents) { if (e.dead) continue; if (e.role === 'defence') def++; if (e.role === 'raid') raid = true; }
  if (def >= 2 || !(raid || S.t - (sys.alarmT ?? -99) < 30 || (S.rep[sys.gov] <= -60 && S.mode === 'space' && pls.some(p => dist(p, S.ship) < 1500)))) return;
  sys.defT = S.t + WORLD.defenceCd;
  const pl = pls[(S.rng() * pls.length) | 0], n = sys.capital ? 2 : 1;
  for (let i = 0; i < n && def + i < 2; i++) spawnPatrol(S, sys.gov, 'defence', { at: pl });
  tell(S, 'log.defence', { planet: pl.name }, `${pl.name} launches its defence wing.`, 'event');
}
function populate(S, arriving) {
  const sys = sysOf(S), rng = S.rng, law = LAW_GOVS.includes(sys.gov);
  const nT = sys.gov === 'pir' ? (rng() < 0.5 ? 1 : 0) : 1 + ((rng() * 3) | 0);
  for (let i = 0; i < nT; i++) spawnTrader(S, false);
  if (law && (!arriving || rng() < (hasTrait(S, 'lawless') ? 0.5 : 0.8))) { spawnPatrol(S, patrolGov(S, sys), 'patrol'); if (sys.capital && rng() < 0.5) spawnPatrol(S, patrolGov(S, sys), 'patrol'); }
  if (law && arriving) capitalOn(S, sys); // round twelve: a capital on station
  if (law && rng() < 0.14) spawnConvoy(S);
  const rival = law ? raidGov(S, sys) : null;
  if (rival && rng() < WORLD.raidChance * (hasTrait(S, 'war') ? 1.8 : 1)) spawnRaid(S, rival);
  const block = S.events.some(x => x.kind === 'blockade' && x.sys === sys.id) ? EVENTS.blockade.danger : 0;
  const pirates = Math.round((sys.danger + block) * (arriving ? (0.4 + 1.8 * rng()) * 1.5 : (1 + 2 * rng()) * 1.2) * COMBAT.popK);
  for (let i = 0; i < pirates; i++) spawnPirate(S);
  if (sys.danger > 0.15 && nT && rng() < 0.12) convoyRaid(S, spawnPirate(S, null, null, { raid: true }));
  if (arriving) layAmbush(S);
}
// A raid already under way when we arrive: the raider is on a merchant in the middle of the system, and she is calling for help.
function convoyRaid(S, p) {
  if (!p) return;
  const v = S.ents.find(e => e.role === 'trader' && !e.stranded && !e.dead && !e.convoy && (e.type === 'freighter' || e.type === 'hauler')); if (!v) return;
  const a = S.rng() * TAU, R = 900 + S.rng() * 1100; v.x = Math.cos(a) * R; v.y = Math.sin(a) * R;
  p.x = v.x + (S.rng() - 0.5) * 900; p.y = v.y + (S.rng() - 0.5) * 900; p.target = v; v.lastHitT = S.t; p.ai.scanT = 6;
  S.encounter = { kind: 'convoyraid', t0: S.t, victim: v.id }; S.fx.push({ type: 'encounter', kind: 'convoyraid', e: p, x: v.x, y: v.y }); emg(S, 'raid-in-progress');
}
// The pirates already here may be waiting where we come in: cold, unseen, off to either side of the jump point.
function layAmbush(S) {
  const sys = sysOf(S), sh = S.ship; if (S.t < (S.graceT || 0) || pirFriend(S)) return;
  const ps = S.ents.filter(e => e.team === 'pirate' && !e.raid && !e.mission && !e.dead && !e.nem); if (!ps.length) return;
  if (S.rng() > COMBAT.ambush * (sys.nebula ? 1.8 : 1) * (0.5 + sys.danger)) return;
  const back = Math.atan2(sh.y, sh.x); let L = null;
  ps.slice(0, 3).forEach((e, i) => {
    const a = back + Math.PI + (i % 2 ? 1 : -1) * (0.9 + 0.3 * (i >> 1)), r = 1100 + 250 * i;
    e.x = sh.x + Math.cos(a) * r + sh.vx * 2.2; e.y = sh.y + Math.sin(a) * r + sh.vy * 2.2; e.vx = e.vy = 0; e.ang = Math.atan2(sh.y - e.y, sh.x - e.x);
    e.ai.lurk = true; e.ai.lurkT = S.t + (9 + i) * (e.species === 'lizard' ? SPECIES_DOCTRINE.lizard.lurkK : 1); e.ambush = true; e.holdFire = true; if (!e.quirk) e.arch = 'ambusher';
    if (L) joinSquad(S, e, L); else { L = e; if (!e.squad || e.squad.lead !== e) joinSquad(S, e, null); }
  });
}
// Arrivals and departures: the sky keeps changing while the ship crosses it.
function ambientTick(S) {
  const sys = sysOf(S), rng = S.rng, law = LAW_GOVS.includes(sys.gov);
  let amb = 0, traders = 0, patrol = 0, raid = 0;
  for (const e of S.ents) { if (e.dead || e.team === 'pirate' || isMine(S, e) || e.siege) continue; amb++; if (e.role === 'trader') traders++; else if (e.role === 'patrol') patrol++; else if (e.role === 'raid') raid++; }
  borderTick(S); scavTick(S);
  if (amb >= WORLD.maxAmbient) return;
  const held = S.control && S.control[sys.id];
  if (traders < (sys.gov === 'pir' ? 1 : sys.capital ? 3 : 2) && rng() < 0.6) spawnTrader(S, true);
  else if (law && !patrol && rng() < 0.3) spawnPatrol(S, patrolGov(S, sys), 'patrol', { byJump: true });
  else if (law && !raid && !held && rng() < (hasTrait(S, 'war') ? 0.1 : 0.035)) { const g = raidGov(S, sys); if (g) spawnRaid(S, g); }
  if (!held) defenceResponse(S);
}

// ================================================================ escorts and the fleet
// S.fleet holds the records ({ id, type, outfits, scale, name, kind, fee, hf, power }); in space
// each has a ship in S.ents with `escort` pointing back at its record.
const fleetEnts = S => S.ents.filter(e => e.escort && !e.dead);
function escortEnt(S, rec, i) {
  const e = makeShip(rec.type, rec.outfits, 'player', S, rec.scale || 1, true), sh = S.ship;
  e.escort = rec; e.gov = 'player'; e.role = 'escort'; e.name = rec.name; e.slotN = i;
  e.hull = e.hullMax * clamp(rec.hf ?? 1, 0.05, 1);
  const a = sh.ang + Math.PI + (i % 2 ? 0.7 : -0.7), r = 170 + 70 * (i >> 1);
  e.x = sh.x + Math.cos(a) * r; e.y = sh.y + Math.sin(a) * r; e.ang = sh.ang; e.vx = sh.vx; e.vy = sh.vy;
  S.ents.push(e); return e;
}
function spawnEscorts(S) { S.fleet.forEach((rec, i) => { if (!S.ents.some(e => e.escort === rec && !e.dead)) escortEnt(S, rec, i); }); }
function stowEscorts(S) { for (const e of S.ents) if (e.escort && !e.dead) e.escort.hf = e.hull / e.hullMax; }
function escortAI(S, e, dt) {
  const sh = S.ship, order = e.convoy ? 'formation' : (S.fleetOrder || 'defend');
  e.holdFire = order === 'hold' || !!(S.duel && S.duel.honour); // a duel is between two captains
  e.lead = sh; if (!e.wing) e.wing = [];
  let tgt = null;
  if (!e.convoy && e.hull > e.hullMax * 0.22 && !(S.duel && S.duel.honour)) {
    if (order === 'attack') {
      const t = S.fleetTarget && !S.fleetTarget.dead ? S.fleetTarget : S.foe;
      if (t && !t.dead && !t.disabled && !isMine(S, t) && (t === S.fleetTarget || hostile(S, e, t))) tgt = t;
    }
    if (!tgt && (order === 'attack' || order === 'defend')) {
      e.ai.scanT = (e.ai.scanT || 0) - dt;
      if (e.ai.scanT <= 0) { e.ai.scanT = 0.4 + Math.random() * 0.3; e.ai.pick = escortPick(S, e); }
      const t = e.ai.pick; if (t && !t.dead && !t.disabled && hostile(S, e, t)) tgt = t;
    }
  }
  e.target = tgt;
  if (tgt) return fly(S, e, tgt, dt);
  setIntent(S, e, e.hull <= e.hullMax * 0.22 && !e.convoy ? 'retire' : 'formation');
  if (e.escort && e.hull < e.hullMax * 0.4 && !e.ai.cried) { e.ai.cried = true; callout(S, e, 'hurt', { lore: 'escort.damage', name: THE(e.name) }); }
  const i = e.slotN || 0, a = slotCourse(e, sh, dt) + Math.PI + (i % 2 ? 0.7 : -0.7), r = 170 + 70 * (i >> 1) + (e.convoy ? 110 : 0);
  const fx = sh.x + Math.cos(a) * r, fy = sh.y + Math.sin(a) * r, far = Math.hypot(fx - e.x, fy - e.y);
  if (far > 500) e.ai.catchUp = true; else if (far < 300) e.ai.catchUp = false;
  e.burst = e.ai.catchUp ? 1 : 0; // escorts keep station whatever their drives are rated for
  // a slot is held, not chased: closing speed by the distance out, velocity matched to the flagship's, nose with the flagship's once there
  steerTo(e, fx, fy, dt, { stop: 20, max: Math.max(e.d.speed, sh.d.speed * 1.15), tvx: sh.vx, tvy: sh.vy, fwd: sh.ang });
  moveShip(e, dt);
}
// An escort on "defend" goes first for whatever is on the flagship or on a hurt friend, then for the leader's own target, then the nearest.
function escortPick(S, e) {
  const sh = S.ship; let best = null, bs = Infinity;
  for (const o of S.ents) {
    if (o.dead || o.disabled || !hostile(S, e, o) || dist(o, sh) > 1900) continue;
    let d = dist(e, o); if (d > 1500) continue;
    if (o.target && isMine(S, o.target)) d *= o.target === sh ? 0.6 : 0.75;
    if (o === S.foe) d *= 0.8; if (o === e.target) d *= 0.8;
    if (d < bs) { bs = d; best = o; }
  }
  return best;
}
function loseEscort(S, e) {
  S.fleet = S.fleet.filter(r => r !== e.escort);
  if (e.escort.hangar != null) { const h = hangarById(S, e.escort.hangar); if (h) { S.hangar = S.hangar.filter(x => x !== h); h.hp = 0; S.stats.fleetLost = (S.stats.fleetLost || 0) + 1; hangarReport(S, h, 'lost'); } } S.stats.escortsLost = (S.stats.escortsLost || 0) + 1;
  tell(S, 'escort.loss', { name: THE(e.escort.name) }, `The ${e.escort.name} is lost with all hands.`, 'combat'); S.fx.push({ type: 'escortLost', name: e.escort.name });
}
// What a crew that means to win is sized against: the flagship and every escort flying with her, at full strength.
function fleetRef(S) {
  const sh = S.ship; let dps = Math.max(sh.d.dps, 1.5), hp = sh.hullMax + sh.shieldMax;
  for (const r of S.fleet || []) { if (r.hf != null && r.hf <= 0) continue; const d = derive(r.type, r.outfits, null, r.scale || 1, true); dps += d.dps * COMBAT.escortWeight; hp += (d.hull + d.shield) * COMBAT.escortWeight; }
  return Math.sqrt(dps * hp);
}
export const fleetPower = S => powerOf(S.ship.d) + S.fleet.reduce((a, r) => a + (r.power || 0) * (r.hf > 0.2 ? 1 : 0.5), 0);
// Who is for hire in this bar: two or three captains, each a set share of the flagship's strength.
export function hireOffers(S, pl) {
  if (!pl || !pl.inhabited || !pl.services || !pl.services.bar) return [];
  const period = Math.floor(S.day / 6), rng = mulberry(hash2(S.seed ^ 0x5eed, pl.id * 131 + period + S.galIndex * 7));
  const list = GOV_FLEET[pl.gov] || GOV_FLEET.none, out = [], n = 2 + (rng() < 0.4 ? 1 : 0), day = stageRate(S) * 90;
  for (let i = 0; i < n; i++) {
    const frac = [0.3, 0.45, 0.65][i] * (0.9 + rng() * 0.2), z = sized(S, list, frac), fee = Math.max(20, Math.round(day * WORLD.escortFee * frac * (1 - RENOWN.hireCut * loved(S, pl.gov))));
    const name = `${makeName(rng)} ${['Star', 'Lance', 'Wake', 'Oath', 'Kite', 'Vane'][(rng() * 6) | 0]}`;
    const nm = safe(() => LORE.shipName(pl.gov, LORE.rngFrom(hash2(S.seed ^ 0x5a1e, pl.id * 131 + period * 7 + i))));
    const dps = derive(z.type, npcOutfits(z.type), null, z.scale, true).dps, floor = Math.round(0.5 * dps * ESCORT_PER_DPS * rich(S)); // (round ten: a hire costs at least half what fittings of the same guns would)
    const vol = i === 0 && loved(S, pl.gov) > 0 && mulberry(hash2(S.seed ^ 0x7011, pl.id * 131 + period))() < RENOWN.volunteer * loved(S, pl.gov); // round eleven: where you are loved, a captain volunteers (no signing fee beyond a day's pay)
    out.push({ key: `${pl.id}:${period}:${i}`, type: z.type, hull: SHIPS[z.type].name, rank: z.rank.trim(), scale: z.scale, frac, name: nm || name, fee, cost: vol ? fee : Math.max(fee * WORLD.hireDays, floor), power: Math.round(z.power), volunteer: vol });
  }
  return out.filter(o => !S.fleet.some(r => r.key === o.key));
}
function hire(S, key) {
  const pl = S.mode === 'docked' ? S.dockedAt : null, o = hireOffers(S, pl).find(x => x.key === (key && key.key || key));
  if (!o || S.fleet.length >= fleetMaxOf(S) || S.credits < o.cost) return false;
  earn(S, -o.cost, 'upkeep');
  S.fleet.push({ id: UID++, key: o.key, type: o.type, outfits: npcOutfits(o.type), scale: o.scale, name: o.name, kind: 'hired', fee: o.fee, hf: 1, power: o.power, rank: o.rank });
  S.stats.escortsHired = (S.stats.escortsHired || 0) + 1;
  tell(S, 'escort.hired', { name: THE(o.name), hull: o.hull, amount: o.fee }, `Hired the ${o.name} (${o.rank ? o.rank + ' ' : ''}${o.hull}) as escort: ${fmt(o.fee)} a day.`, 'fleet');
  S.fx.push({ type: 'purchase', what: 'escort', id: o.type }); dockNote(S, 'purchases', { kind: 'escort', id: o.type, name: o.name, cost: o.cost });
  return true;
}
function dismiss(S, id) {
  const rec = S.fleet.find(r => r.id === id); if (!rec) return false;
  if (rec.hangar != null) { const h = hangarById(S, rec.hangar); if (h) return shipJob(S, h.id, 'idle'); } // one of our own: she goes back to the hangar
  S.fleet = S.fleet.filter(r => r !== rec);
  const e = S.ents.find(x => x.escort === rec); if (e) { e.escort = null; e.role = 'trader'; e.gov = 'none'; e.team = 'trader'; e.ai.leave = true; }
  logMsg(S, `The ${rec.name} is paid off and leaves the fleet.`, 'fleet'); return true;
}
function fleetUpkeep(S) {
  for (const rec of S.fleet.slice()) {
    const fee = Math.round(rec.fee * nodeK(S, 'quartermaster', 1)); if (S.credits >= fee) { earn(S, -fee, 'upkeep'); continue; }
    if (rec.hangar != null) { const h = hangarById(S, rec.hangar); if (h) { shipJob(S, h.id, 'idle', 'ai'); logMsg(S, `Unpaid, the ${rec.name}'s crew take her back to the hangar.`, 'fleet'); continue; } }
    S.fleet = S.fleet.filter(r => r !== rec);
    const e = S.ents.find(x => x.escort === rec); if (e) { e.escort = null; e.role = 'trader'; e.gov = 'none'; e.team = 'trader'; e.ai.leave = true; }
    tell(S, 'escort.unpaid', { name: THE(rec.name) }, `Unpaid, the ${rec.name} parts company.`, 'fleet');
  }
}
// In port: patch the escorts up, and (if the captain runs the fleet) hire or let go.
function fleetManage(S, pl) {
  for (const rec of S.fleet) if (rec.hf < 1) { const cost = Math.min(S.credits, Math.round((1 - rec.hf) * rec.fee * 1.5)); earn(S, -cost, 'upkeep'); rec.hf = 1; }
  const st = orders(S); if (!S.auto.fleet) return;
  const day = Math.max(S.income.slow || 0, stageRate(S) * 0.5) * 90, budget = day * WORLD.fleetBudget, P = powerOf(S.ship.d);
  let fees = S.fleet.reduce((a, r) => a + r.fee, 0);
  const want = Math.min(fleetMaxOf(S), WORLD.fleetWant[S.policy] ?? 0);
  // outgrown or unaffordable escorts go first
  if (st.fleet.dismiss) for (const rec of S.fleet.slice().sort((a, b) => a.power - b.power)) if (rec.kind !== 'hangar' && (rec.power < P * 0.12 || fees > budget * 1.5 || S.fleet.length > Math.max(want, 1) + 1)) { fees -= rec.fee; dismiss(S, rec.id); }
  if (st.fleet.refit && maySpend(S, 'upgrades')) for (const rec of S.fleet) { const c = act.escortUpgradeCost(S, rec.id); if (c != null && capOk(S, c) && c <= S.credits * 0.04 && fees + rec.fee * (WORLD.escortTierFee - 1) <= budget) { fees += rec.fee * (WORLD.escortTierFee - 1); act.upgradeEscort(S, rec.id); } }
  if (S.landings < 14 || S.fleet.length >= want || SHIPS[S.ship.type].cost < WORLD.fleetHull) return;
  for (const o of hireOffers(S, pl).sort((a, b) => b.frac - a.frac)) {
    if (S.fleet.length >= want) break;
    if (fees + o.fee > budget || o.cost > S.credits * 0.12 || !capOk(S, o.cost)) continue;
    if (!st.fleet.hire || !maySpend(S, 'upgrades')) { declineNote(S, 'hire', `hire the ${o.name} as escort`, st.fleet.hire ? 'hiring is an upgrade, and Spending is set to "Upkeep and goals"' : 'hiring escorts is not in the standing orders'); break; }
    if (hire(S, o.key)) fees += o.fee;
  }
}

// ================================================================ boarding and prizes
export function captureChance(S, tgt) {
  const d = S.ship.d; if (!d.board) return 0;
  const c = (WORLD.captureBase + WORLD.captureMarine * d.marines + (helmOn(S) ? WORLD.helmBoard : 0) + (hasNode(S, 'boardingMaster') ? BOOK.nodes.boardingMaster.k : 0)) * clamp(1.5 * S.ship.hullMax / (S.ship.hullMax + tgt.hullMax), 0.35, 1.15);
  return clamp(c, 0, WORLD.captureMax);
}
// (plunder: round thirteen, at the end of the file: what is actually aboard)
// Alongside a disabled ship: the boarders either take her whole (a prize) or strip her (plunder).
function boardShip(S, tgt) {
  if (tgt.captured || tgt.dead) return;
  if (tgt.team !== 'pirate' && !tgt.bounty) tgt.bounty = Math.round(SHIPS[tgt.type].cost * 0.05 * rich(S));
  if (S.rng() >= captureChance(S, tgt)) return plunder(S, tgt);
  tgt.captured = true; tgt.adrift = 0; tgt.hostileP = false;
  S.stats.kills++; S.record.captures++; if (tgt.team === 'pirate') killStanding(S, tgt); bountyPaid(S, tgt);
  if (tgt.team !== 'pirate' && tgt.role === 'trader') robbed(S, tgt, 'prize', SHIPS[tgt.type].cost * 0.05);
  const value = Math.round(tgt.bounty * WORLD.prize * eventBounty(S)), name = shipName(tgt);
  crewPay(S, tgt, value);
  tell(S, 'log.capture', { name: THE(name) }, `Boarders take the ${name}. She is yours.`, 'combat'); S.fx.push({ type: 'capture', x: tgt.x, y: tgt.y, target: tgt, value });
  const room = S.fleet.length < fleetMaxOf(S);
  const h = { kind: 'prize', wait: true, ent: tgt, from: name, value, text: (TXT = S, loreLine('hail.prize', { name: THE(name), hull: SHIPS[tgt.type].name, amount: value }, `The ${name} is taken. What becomes of her?`)),
    options: [{ id: 'sell', label: `Scrap her (${fmt(value)})` }, { id: 'escort', label: 'Keep her as an escort', disabled: !room, hint: room ? '' : 'The fleet is full' }, { id: 'home', label: `Send her home to the hangar${S.home ? ' at ' + S.home.name : ''}`, disabled: !hangarRoom(S), hint: hangarRoom(S) ? '' : 'The hangar is full' }, { id: 'flagship', label: 'Make her the flagship' }] };
  if (!openHail(S, h)) { h.auto = HAILS.prize.choose(S, h); HAILS.prize.resolve(S, h, h.auto); }
}
function prizeRec(S, e, kind) {
  const power = powerOf(e.d), frac = power / Math.max(1, powerOf(S.ship.d));
  return { id: UID++, type: e.type, outfits: e.outfits.filter(k => k !== 'pod'), scale: e.npc ? e.scale : 1, name: e.name || `${makeName(S.rng)} (prize)`, kind, hf: clamp(e.hull / e.hullMax, 0.3, 1),
    power: Math.round(power), fee: Math.max(10, Math.round(stageRate(S) * 90 * WORLD.escortFee * WORLD.prizeFee * clamp(frac, 0.1, 1.2))), rank: e.rank ? e.rank.trim() : '' };
}
// The captain moves aboard a captured hull. The old flagship joins the fleet if there is room, and is sold if not.
function takeFlagship(S, tgt) {
  const old = S.ship, outs = tgt.outfits.filter(k => OUTFITS[k]), before0 = statsOf(old);
  if (old.d.pod && !outs.includes('pod')) outs.push('pod');
  const sh = makeShip(tgt.type, outs, 'player', S);
  S.ship = sh; refreshShip(sh, S, false);
  Object.assign(sh, { x: tgt.x, y: tgt.y, ang: tgt.ang, vx: 0, vy: 0, data: old.data || 0, dataN: old.dataN || 0, fuel: Math.min(sh.d.fuel, old.fuel) });
  sh.hull = sh.hullMax * 0.6;
  let used = 0; for (const [id, c] of Object.entries(old.cargo)) if (c.mission || used + c.tons <= sh.d.cargo) { sh.cargo[id] = c; used += c.tons; }
  old.npc = true; old.scale = 1; old.d = derive(old.type, old.outfits, S, 1, true);
  if (S.fleet.length < fleetMaxOf(S)) { const rec = prizeRec(S, old, 'flag'); rec.name = `${SHIPS[old.type].name} (old flagship)`; S.fleet.push(rec); const e = escortEnt(S, rec, S.fleet.length - 1); e.x = old.x; e.y = old.y; }
  else { const back = Math.round(SHIPS[old.type].cost * 0.5 + old.outfits.reduce((a, k) => a + OUTFITS[k].cost * 0.5, 0)); earn(S, back, 'sale', back); logMsg(S, `The old ${SHIPS[old.type].name} is sold for ${fmt(back)}.`, 'buy'); }
  tell(S, 'reply.prize.flagship', { hull: SHIPS[sh.type].name }, `The ${SHIPS[sh.type].name} is your flagship now.`, 'buy'); S.fx.push({ type: 'upgrade', x: sh.x, y: sh.y });
  S.fx.push({ type: 'newShip', from: old.type, to: sh.type, name: S.shipName, cost: 0, by: 'prize', before: before0, after: statsOf(sh), kept: sh.outfits.length, lost: 0, stored: null, tradeIn: false, planet: S.dockedAt ? S.dockedAt.id : null });
  updateGoal(S);
}

// ================================================================ hails
// One hail at a time: S.hail = { id, kind, from, gov, text, options: [{ id, label, cost, hint, disabled }],
// auto (what the captain will answer), left / total (real seconds), ... }. Answer with
// act.answerHail(S, optionId); when the clock runs out the captain answers by temperament.
function openHail(S, h) {
  if (S.hail || S.mode !== 'space') return false;
  if (!h.speaker) { const sp = spoke(S); if (sp) { h.speaker = sp; if (h.ent && !h.ent.speaker) h.ent.speaker = sp; } }
  if (h.speaker && h.ent && h.ent.nem && h.ent.nem.name) h.speaker = { ...h.speaker, name: h.ent.nem.name }; // round eleven: a nemesis speaks under her own name (one name on the card, not a crowd name and hers)
  if (h.speaker) { TXT = S; spSpecies(h.speaker, h.ent); meet(S, h.speaker, h.kind === 'duel' || h.kind === 'contest' ? 'rival' : 'hail'); if (h.ent) keepSpk(h.ent, h.speaker); }
  h.id = UID++; h.total = h.wait && !S.auto.decide ? COMBAT.decideT : WORLD.hailT; h.left = h.total; h.t0 = S.t; // a decision that is the player's waits for the player
  for (const o of h.options) if (o.cost && o.cost > S.credits) { o.disabled = true; o.hint = 'Not enough credits'; }
  h.auto = hailAnswer(S, h);
  if ((h.options.find(o => o.id === h.auto) || {}).disabled) h.auto = h.options[h.options.length - 1].id;
  { const q = cardQuiet(S, h); if (q) { if (typeof q === 'string' && h.options.some(o => o.id === q && !o.disabled)) h.auto = q; S.hail = h; S.hailCd = S.t + WORLD.hailCd; S.stats.hails = (S.stats.hails || 0) + 1; S.stats.quietHails = (S.stats.quietHails || 0) + 1; S.fx.push({ type: 'cardQuiet', kind: h.kind, from: h.from, opt: h.auto, retired: typeof q === 'string' }); h.quiet = true; h.left = 0; S.cards.held = (S.cards.held || 0) + 1; return true; } } // round ten: the card budget (h.quiet: answered by tickHail on the next tick, never shown)
  S.hail = h; S.hailCd = S.t + WORLD.hailCd; S.stats.hails = (S.stats.hails || 0) + 1;
  S.fx.push({ type: 'hail', kind: h.kind, from: h.from });
  return true;
}
function resolveHail(S, optId, byPlayer) {
  const h = S.hail; if (!h) return false;
  let opt = h.options.find(o => o.id === optId);
  if (!opt || opt.disabled || (opt.cost && opt.cost > S.credits)) { if (byPlayer) return false; opt = h.options[h.options.length - 1]; }
  S.hail = null;
  if (byPlayer) { S.lastHandRT = S.realT || 0; S.stats.hailsAnswered = (S.stats.hailsAnswered || 0) + 1; counselNote(S, h, opt.id); if (hasNode(S, 'captainsHand')) earn(S, Math.round(stageRate(S) * BOOK.nodes.captainsHand.k), 'tip'); } // (round ten)
  WHO = h.speaker ? h.speaker.id : null; try { HAILS[h.kind].resolve(S, h, opt.id, byPlayer); } finally { WHO = null; }
  S.lastHail = { kind: h.kind, opt: opt.id, byPlayer: !!byPlayer, t: S.t, from: h.from };
  S.fx.push({ type: 'hailEnd', kind: h.kind, opt: opt.id, byPlayer: !!byPlayer });
  return true;
}
function tickHail(S, dt) {
  const h = S.hail; if (!h) return;
  if (h.ent && h.ent.dead && h.kind !== 'prize') { S.hail = null; return; }
  h.left -= dt / clamp(S.speed || 1, 1, 4);
  if (h.left <= 0) resolveHail(S, h.auto, false);
}
const canRun = (S, foes) => !!S.ship.d.burst || foes.every(e => e.d.speed < S.ship.d.speed * 0.97);
const HAILS = {
  tribute: {
    choose(S, h) {
      const odds = fightOdds(S, h.pack), run = canRun(S, h.pack), afford = h.cost <= S.credits;
      if (S.policy === 'hunter') return odds >= ECON.fleeOdds ? 'fight' : run ? 'refuse' : afford ? 'pay' : 'refuse';
      if (S.policy === 'explorer') return odds >= ECON.engageOdds ? 'fight' : run ? 'refuse' : afford ? 'pay' : 'refuse';
      return odds >= ECON.engageOdds ? 'fight' : afford ? 'pay' : 'refuse';
    },
    resolve(S, h, opt) {
      if (opt === 'pay') {
        earn(S, -h.cost, 'tribute'); S.record.tributePaid += h.cost; repAdd(S, 'pir', 0.5);
        for (const e of h.pack) { e.truce = true; e.target = null; }
        tell(S, 'reply.tribute.pay', { name: THE(h.from), amount: h.cost }, `Paid ${h.from} ${fmt(h.cost)} to pass.`, 'hail');
      } else if (opt === 'refuse') { if (!S.manual) { S.ap.flee = true; S.ap.needPort = true; } tell(S, 'reply.tribute.refuse', { name: THE(h.from) }, `Refused ${h.from}'s demand. Running for it.`, 'hail'); }
      else { S.ap.flee = false; S.ap.standT = S.t + 15; tell(S, 'reply.tribute.fight', { name: THE(h.from), amount: h.cost }, `Answered ${h.from}'s demand with the guns.`, 'hail'); }
    },
  },
  inspect: {
    choose(S, h) { return S.policy === 'trader' && h.hot.length && (h.options[1].cost || 0) <= S.credits * 0.3 ? 'bribe' : 'submit'; },
    resolve(S, h, opt) {
      const gov = h.gov, seize = () => seizeCargo(S, gov, h.hot, h.fine, h.from);
      if (opt === 'submit') seize();
      else if (opt === 'bribe') {
        const cost = h.options[1].cost; earn(S, -cost, 'fines');
        if (S.rng() < Math.min(0.97, WORLD.bribeLuck * (SD(h.ent).bribe || 1))) tell(S, 'reply.inspect.bribe.ok', { name: h.from, amount: cost }, `${fmt(cost)} changes hands, and ${h.from} finds nothing to report.`, 'hail');
        else { tell(S, 'reply.inspect.bribe.fail', { name: h.from, amount: cost }, `${h.from} pockets ${fmt(cost)} and books you anyway.`, 'hail'); seize(); }
      } else {
        repAdd(S, gov, WORLD.repRun); S.record.crimes++;
        for (const e of S.ents) if (e.law && e.gov === gov) e.hostileP = true;
        if (!S.manual) { S.ap.flee = true; S.ap.needPort = true; }
        tell(S, 'reply.inspect.run', { name: h.from, gov }, `Ran from ${h.from}'s inspection. ${GOVS[gov].name} will not forget.`, 'hail');
      }
    },
  },
  fuel: {
    choose(S) { const sh = S.ship; return sh.fuel - sh.d.jumpCost >= sh.d.jumpCost * Math.max(2, S.ap.route.length + 1) ? 'give' : 'refuse'; },
    resolve(S, h, opt) {
      const e = h.ent;
      if (opt !== 'give' || S.ship.fuel < S.ship.d.jumpCost) { tell(S, 'reply.fuel.refuse', { name: h.from }, `Left ${h.from} adrift.`, 'hail'); return; }
      S.ship.fuel -= S.ship.d.jumpCost; e.stranded = false; e.ai.dest = pickWaypoint(S, e);
      const tip = Math.round(stageRate(S) * WORLD.fuelTip * tradeMult(S)); earn(S, tip, 'rescue'); repAdd(S, e.gov, 2); kinRep(S, e, RELATIONS.kinHelp, e.gov); S.record.rescues++;
      tell(S, 'reply.fuel.give', { name: h.from, amount: tip }, `Passed fuel to ${h.from}. Her master wires ${fmt(tip)} and his thanks.`, 'hail');
    },
  },
  rumour: {
    choose() { return 'listen'; },
    resolve(S, h, opt) {
      if (opt === 'ignore') return;
      const r = h.rumour; if (r.apply) r.apply();
      logMsg(S, `${h.from}: ${r.text}`, 'hail');
      if (opt === 'pay') { earn(S, -h.options[1].cost, 'fines'); addLead(S); }
    },
  },
  rescue: {
    choose() { return 'on'; },
    resolve(S, h, opt) { if (opt === 'answer' && S.distress && !S.distress.answered) { act.answerDistress(S); S.stats.rescuesChosen = (S.stats.rescuesChosen || 0) + 1; } else logMsg(S, `Flew on past the ${S.distress ? S.distress.ship : 'call'}'s call. The cargo is promised.`, 'hail'); },
  },
  side: {
    choose(S, h) { return S.policy === 'hunter' && S.rep[h.a] >= S.rep[h.b] && fightOdds(S, S.ents.filter(e => e.role === 'raid' && e.gov === h.b && !e.dead)) > 1.3 ? 'defend' : 'out'; },
    resolve(S, h, opt) {
      if (opt === 'out') { logMsg(S, `Stayed out of the ${GOVS[h.a].short}'s quarrel with the ${GOVS[h.b].short}.`, 'hail'); return; }
      const friend = opt === 'defend' ? h.a : h.b, foe = opt === 'defend' ? h.b : h.a;
      repAdd(S, friend, 6); repAdd(S, foe, -8); S.stats.sided = (S.stats.sided || 0) + 1;
      for (const e of S.ents) if (e.war && e.gov === foe && !e.dead) { e.hostileP = true; e.provoked = true; e.sidedFoe = true; e.bounty = h.pay; }
      logMsg(S, `Sided with the ${GOVS[friend].short} against the ${GOVS[foe].short}: ${fmt(h.pay)} for each of theirs that falls.`, 'hail'); S.fx.push({ type: 'encounter', kind: 'side', x: S.ship.x, y: S.ship.y, gov: friend, vs: foe }); emg(S, 'took-sides');
    },
  },
  favour: {
    choose() { return 'no'; },
    resolve(S, h, opt) {
      if (opt === 'take') { repAdd(S, h.gov, -8); earn(S, h.pay, 'mission'); logMsg(S, `Called in a favour with the ${GOVS[h.gov].short}: ${fmt(h.pay)}, and a little less welcome.`, 'hail'); S.stats.favours = (S.stats.favours || 0) + 1; }
      else if (opt === 'escort') { repAdd(S, h.gov, -5); const e = h.ent; if (e && !e.dead) { e.convoyGuard = true; e.cavalry = true; e.ai.dest = S.ap.goal && S.ap.goal.planet != null ? planetById(S, S.ap.goal.planet) : e.ai.dest; } logMsg(S, `The ${GOVS[h.gov].short} patrol falls in beside us as far as the next port.`, 'hail'); S.stats.favours = (S.stats.favours || 0) + 1; }
    },
  },
  surrender: {
    choose(S, h) { if (h && h.raid) return raidChoose(S, h); return S.ship.d.board && S.policy === 'hunter' ? 'board' : 'accept'; },
    resolve(S, h, opt) {
      if (h.raid) return raidResolve(S, h, opt);
      const e = h.ent; if (e.dead) return;
      if (opt === 'accept') {
        const pay = Math.round(e.bounty * COMBAT.surrender * eventBounty(S)); earn(S, pay, 'bounty'); S.stats.kills++; S.stats.surrenders = (S.stats.surrenders || 0) + 1;
        e.yielded = true; e.target = null; e.bounty = 0; e.ai.exit = null;
        tell(S, 'reply.surrender.accept', { name: THE(h.from), amount: pay }, `${h.from} strikes. Her cargo comes across: ${fmt(pay)}. You let her go.`, 'combat'); S.fx.push({ type: 'plunder', x: e.x, y: e.y, amount: pay, target: e, surrender: true });
        emg(S, 'surrender'); saga(S, 'surrender', { name: h.ent.name || THE(h.from) });
      } else if (opt === 'board') {
        e.disabled = true; e.hull = Math.max(1, e.hull); S.stats.surrenders = (S.stats.surrenders || 0) + 1; emg(S, 'surrender');
        tell(S, 'reply.surrender.board', { name: THE(h.from) }, `${h.from} strikes and heaves to — boarding.`, 'combat'); S.fx.push({ type: 'disabled', x: e.x, y: e.y, target: e });
      } else { e.ai.cornered = true; e.rage = 1.15; callout(S, e, 'noquarter', {}, true); tell(S, 'reply.surrender.refuse', { name: THE(h.from) }, `Fought on against ${h.from}.`, 'combat'); }
    },
  },
  duel: {
    choose(S, h) { return duelOdds(S, h.ent) >= (nerveOf(S).duel ?? COMBAT.duelAccept) && S.ship.hull >= S.ship.hullMax * 0.7 && h.stake <= S.credits ? 'duel' : 'decline'; },
    resolve(S, h, opt) {
      const e = h.ent, rv = S.rival; rv.nextT = S.t + WORLD.rivalEvery[0] + S.rng() * (WORLD.rivalEvery[1] - WORLD.rivalEvery[0]);
      if (opt !== 'duel') { rv.declined = (rv.declined || 0) + 1; rv.edge = clamp((rv.edge ?? 0.85) * 0.94, 0.5, 2.6); /* he comes back with less, to tempt us */ tell(S, 'reply.duel.decline', { rival: rv.name, persona: rv.persona }, `Declined ${rv.name}'s challenge. "Another day, then."`, 'hail'); return; }
      e.duel = true; e.hostileP = true; S.duel = { stake: h.stake, id: e.id, honour: true }; // single combat: the escorts stand off
      S.encounter = { kind: 'duel', t0: S.t, id: e.id }; S.fx.push({ type: 'encounter', kind: 'duel', e, x: e.x, y: e.y }); callout(S, e, 'honour', {}, true);
      tell(S, 'reply.duel.accept', { rival: rv.name, persona: rv.persona, amount: h.stake }, `Accepted ${rv.name}'s challenge: ${fmt(h.stake)} each, until one ship surrenders.`, 'hail');
    },
  },
  prize: {
    choose(S, h) {
      const want = Math.min(fleetMaxOf(S), WORLD.fleetWant[S.policy] ?? 0);
      return S.auto.fleet && S.fleet.length < want && powerOf(h.ent.d) > powerOf(S.ship.d) * 0.2 ? 'escort' : 'sell';
    },
    resolve(S, h, opt) {
      const e = h.ent; if (e.dead) return;
      if (opt === 'flagship') { e.dead = true; e.silent = true; S.stats.flagshipsTaken = (S.stats.flagshipsTaken || 0) + 1; return takeFlagship(S, e); }
      if (opt === 'escort' && S.fleet.length < fleetMaxOf(S)) {
        const rec = prizeRec(S, e, 'prize'); S.fleet.push(rec); e.dead = true; e.silent = true;
        const n = escortEnt(S, rec, S.fleet.length - 1); n.x = e.x; n.y = e.y; n.ang = e.ang;
        tell(S, 'reply.prize.escort', { name: THE(rec.name), amount: rec.fee }, `The ${rec.name} joins the fleet under a prize crew: ${fmt(rec.fee)} a day.`, 'fleet'); return;
      }
      if (opt === 'home' && hangarRoom(S)) { const rec = storeShip(S, e.type, e.name || shipName(e), e.outfits.filter(k => OUTFITS[k] && k !== 'pod'), null, clamp(e.hull / e.hullMax, 0.3, 1), true); e.dead = true; e.silent = true; S.fx.push({ type: 'npcjump', dir: 'out', x: e.x, y: e.y, ang: e.ang, e }, { type: 'depart', kind: 'jump', x: e.x, y: e.y, ang: e.ang, e }, { type: 'fleetReport', id: rec.id, name: rec.name, kind: 'delivery', result: 'sent', by: 'captain' }); logMsg(S, `A prize crew takes the ${rec.name} home to the hangar at ${S.home.name}.`, 'fleet'); return; }
      earn(S, h.value, 'bounty'); e.dead = true; e.silent = true; S.fx.push({ type: 'npcjump', dir: 'out', x: e.x, y: e.y, ang: e.ang, e }, { type: 'depart', kind: 'jump', x: e.x, y: e.y, ang: e.ang, e });
      tell(S, 'reply.prize.sell', { name: THE(h.from), amount: h.value }, `A crew takes the ${h.from} away for scrap: ${fmt(h.value)}.`, 'combat');
    },
  },
};
// Decisions that cut both ways, a few an hour, and that wait for the player (hails with `wait`).
// ---- thanks: a ship we got a pirate off hails when the fight is over. S.thanksQ = { id, t, hurt, foe, bounty } until it does (or the moment passes, and
// a merchant just wires a tip as before). What it says is the pilot's (and its species'): h.thanks is one of
//   gift (credits; take them, or wave them off for standing)   fuel (a tank across)   repair (a repair crew)   tip (a real rumour or a lead, on the chart)
//   commend (a patrol: standing, and a warrant eased)   proud ("I had that under control": nothing, and a grudging friend)   bill (the greedy: pay for the damage, or do not)
// fx `thanks { e, kind, gift }`, S.stats.thanks[kind], S.lastThanks, saga `thanked` for the first of each kind and every bill.
function thanksQuiet(S, v) {
  const tip = Math.round(stageRate(S) * 8 * tradeMult(S)); earn(S, tip, 'rescue'); repAdd(S, v.gov, 1); kinRep(S, v, RELATIONS.kinHelp * 0.5, v.gov);
  logMsg(S, `The ${SHIPS[v.type].name} you saved wires ${fmt(tip)} with her thanks.`, 'rep'); befriend(S, v);
}
function thanksTick(S) {
  const q = S.thanksQ; if (!q || S.t < q.t) return;
  const v = S.ents.find(e => e.id === q.id && !e.dead);
  if (!v || S.t > q.t + COMBAT.thanks.wait) { S.thanksQ = null; if (v && v.role === 'trader') thanksQuiet(S, v); return; }
  if (S.hail || S.fight || S.duel || S.mode !== 'space' || S.ents.some(e => !e.dead && !e.disabled && hostileToPlayer(S, e) && dist(e, S.ship) < 1800)) return;
  S.thanksQ = null; S.thanksT = S.t + COMBAT.thanks.every; TXT = S;
  const T = COMBAT.thanks, sh = S.ship, P = v.pilot || pilotFor(S, v), greedy = (v.species || 'human') === 'human' && P.greed > T.greed, r = S.rng(), name = v.name || THE(shipName(v));
  let kind, gift = null;
  if (v.law) kind = 'commend';
  else if (greedy && r < T.bill) kind = 'bill';
  else if (P.agg > T.proudAgg || r > 1 - T.proud) kind = 'proud';
  else if (sh.hull < sh.hullMax * 0.7 && r < 0.5) kind = 'repair';
  else if (sh.fuel < sh.d.fuel * 0.6 && r < 0.6) kind = 'fuel';
  else if (r < T.tip) kind = 'tip';
  else kind = 'gift';
  const amount = Math.round(stageRate(S) * (T.gift[0] + S.rng() * (T.gift[1] - T.gift[0])) * tradeMult(S) * (0.6 + 0.8 * q.hurt));
  const ctx = { ...spk(S, v), name, ship: SHIPS[sh.type].name, gov: v.gov, foe: q.foe, amount, system: sysOf(S).name, species: v.species };
  let text, options = [{ id: 'ok', label: 'Acknowledge' }];
  if (kind === 'commend') { gift = { kind: 'standing', gov: v.gov, n: T.commendRep }; text = loreLine('hail.thanks.commend', ctx, `"${GOVS[v.gov] ? GOVS[v.gov].short : 'Militia'} patrol to the ${ctx.ship}: that was well done, Captain. It goes in the log under your name."`); }
  else if (kind === 'bill') { const bill = Math.round(stageRate(S) * T.billSecs); gift = { kind: 'bill', amount: bill }; ctx.amount = bill; text = loreLine('hail.thanks.bill', ctx, `"Obliged, I am sure. Now: your gunnery holed my number two hold. ${fmt(bill)} covers it, and we say no more."`); options = [{ id: 'refuse', label: 'Refuse' }, { id: 'pay', label: `Pay ${fmt(bill)}`, cost: bill }]; }
  else if (kind === 'proud') text = loreLine('hail.thanks.proud', ctx, `"I had that under control, Captain. But I saw what you did."`);
  else if (kind === 'repair') { gift = { kind: 'repair', n: T.repair }; text = loreLine('hail.thanks.repair', ctx, `"You took hits meant for us. My repair crew is suiting up: hold her steady and they will patch what they can."`); }
  else if (kind === 'fuel') { gift = { kind: 'fuel', n: sh.d.jumpCost * T.fuelJumps }; text = loreLine('hail.thanks.fuel', ctx, `"We owe you the ship, Captain. Your tanks look light: we are passing a line across."`); }
  else if (kind === 'tip') { gift = { kind: 'tip' }; text = loreLine('hail.thanks.tip', ctx, `"We owe you the ship. I cannot pay what that is worth, but I can tell you something worth knowing."`); }
  else { gift = { kind: 'credits', amount }; text = loreLine('hail.thanks.gift', ctx, `"We owe you the ship, Captain. ${fmt(amount)}, and it is not enough."`); options = [{ id: 'take', label: `Accept ${fmt(amount)}` }, { id: 'waive', label: 'Turn down the money (+standing)' }]; }
  const h = { kind: 'thanks', thanks: kind, gift, ent: v, from: name, gov: v.gov, text, options, hurt: q.hurt };
  if (!openHail(S, h)) { if (v.role === 'trader') thanksQuiet(S, v); return; }
  S.fx.push({ type: 'thanks', e: v, kind, gift, x: v.x, y: v.y });
}
function dilemmaTick(S) {
  if (S.hail || S.t < (S.dilemmaT || 0) || S.t < (S.hailCd || 0) || S.landings < 10 || S.fight || S.siege || S.duel) return;
  const sys = sysOf(S), sh = S.ship, rate = stageRate(S);
  // a border battle in front of us: whose side?
  const raid = S.ents.find(e => e.role === 'raid' && e.war && !e.dead && !e.hostileP && dist(e, sh) < 2600), home = raid && S.ents.find(e => e.war && e.gov === sys.gov && !e.dead && !e.hostileP);
  if (raid && home && raid.gov !== sys.gov) {
    S.dilemmaT = S.t + 500; const a = sys.gov, b = raid.gov, pay = Math.round(rate * 45);
    openHail(S, { kind: 'side', wait: true, ent: home, from: `${GOVS[a].short} patrol`, gov: a, a, b, pay, text: (TXT = S, loreLine('hail.side', { ...spk(S, home), gov: a, foe: b, amount: pay, system: sys.name }, `"${GOVS[b].short} raiders in ${sys.name}, Captain. Stand with us and the ${GOVS[a].short} will remember it. So will they."`)),
      options: [{ id: 'defend', label: `Stand with the ${GOVS[a].short} (${fmt(pay)} a raider, their thanks, ${possessive(GOVS[b].short)} anger)` }, { id: 'raid', label: `Side with the ${GOVS[b].short} raiders (the reverse)` }, { id: 'out', label: 'Stay out of it' }] });
    return;
  }
  // a government that honours us offers a favour, for a little of that honour
  const g = LAW_GOVS.includes(sys.gov) ? sys.gov : null, pat = g && S.rep[g] >= 50 && S.ents.find(e => e.law && e.gov === g && !e.dead && !e.hostileP && dist(e, sh) < 1200);
  if (pat) {
    S.dilemmaT = S.t + 900; const pay = Math.round(rate * 150);
    openHail(S, { kind: 'favour', wait: true, ent: pat, from: SHIPS[pat.type].name.includes(GOVS[g].short) ? SHIPS[pat.type].name : `${GOVS[g].short} ${SHIPS[pat.type].name}`, gov: g, pay, text: (TXT = S, loreLine('hail.favour', { ...spk(S, pat), gov: g, amount: pay }, `"Your name opens doors here, Captain. The sector office would settle an old prize claim in your favour, ${fmt(pay)}, if you care to lean on it. People notice who leans."`)),
      options: [{ id: 'take', label: `Call in the favour (${fmt(pay)}, and 8 standing spent)` }, { id: 'escort', label: 'Ask for an escort to the next port instead (5 standing)' }, { id: 'no', label: 'Keep your standing with them' }] });
  }
}
// The flagship alone against one ship (a duel is single combat: the escorts stand off).
// Our chance in single combat, from the measured curve (tests/fights.mjs ratio): even at COMBAT.duelEven times our power, steep either side.
export function duelOdds(S, f) { const sh = S.ship, r = Math.sqrt(Math.max(f.d.dps, 1.5) * (f.hull + f.shield)) / Math.max(1, Math.sqrt(Math.max(sh.d.dps, 1.5) * (sh.hull + sh.shield))); return 1 / (1 + Math.pow(r / duelEven(S), COMBAT.duelSteep)); }
const duelEven = S => (COMBAT.duelEvenBy && COMBAT.duelEvenBy[S.policy]) || COMBAT.duelEven;
function soloOdds(S, f) { const sh = S.ship; return (Math.max(sh.d.dps, 1.5) * ECON.aim * (sh.hull + sh.shield)) / Math.max(1, f.d.dps * (f.hull + f.shield)); }
function surrenderHail(S, e) {
  const pay = Math.round(e.bounty * COMBAT.surrender * eventBounty(S)), name = shipName(e), board = !!S.ship.d.board;
  const ctx = { ...spk(S, e), name, pay: fmt(pay), amount: pay, gov: e.gov }; TXT = S;
  const ok = openHail(S, { kind: 'surrender', ent: e, pack: [e], from: name, gov: 'pir', value: pay,
    text: loreLine('hail.surrender', ctx, `"We strike, Captain! Drive is shot and half the crew with it. Take the cargo and let us limp home."`),
    options: [{ id: 'accept', label: `Take the cargo and let them go (${fmt(pay)})` }, { id: 'board', label: 'Board them', disabled: !board, hint: board ? 'Capture the ship, if the boarders are lucky' : 'Needs Boarding Pods' }, { id: 'fight', label: 'Destroy them' }] });
  if (ok) { e.target = null; callout(S, e, 'surrender', {}, true); }
  return ok;
}
function tributeHail(S, e) {
  const pack = S.ents.filter(x => x.team === 'pirate' && !x.dead && !x.disabled && !x.mission && !x.truce && dist(x, S.ship) < 2600);
  for (const x of pack) x.hailed = true;
  const cost = Math.round(Math.min(S.credits * WORLD.tributeShare, stageRate(S) * WORLD.tributeSecs));
  if (cost < 40) return false;
  return openHail(S, { kind: 'tribute', ent: e, pack, from: shipName(e), gov: 'pir', cost,
    text: (TXT = S, loreLine('hail.tribute', { ...spk(S, e), ship: SHIPS[S.ship.type].name, amount: cost, system: sysOf(S).name, tier: e.tier, gov: 'pir', mood: e.mean ? 'mean' : e.pilot ? (e.pilot.cow > 0.55 ? 'wary' : e.pilot.agg > 0.7 ? 'cocky' : fightOdds(S, pack) > 2 ? 'desperate' : 'polite') : undefined }, `"Heave to, ${SHIPS[S.ship.type].name}. ${fmt(cost)} credits and you fly on. Otherwise we take it all."`)),
    options: [{ id: 'pay', label: `Pay ${fmt(cost)}`, cost }, { id: 'fight', label: 'Open fire' }, { id: 'refuse', label: 'Refuse and run' }] });
}
// Contraband aboard, as [cargoKey, cargoEntry] pairs, by this government's law.
function contraband(S, gov) { return Object.entries(S.ship.cargo).filter(([key, c]) => illegalAt(gov, c.goods || key)); }
// Contraband found: it is gone, there is a fine, and the government thinks less of you.
function seizeCargo(S, gov, hot, fine, from) {
  let tons = 0;
  for (const [key, c] of hot) { tons += c.tons; delete S.ship.cargo[key]; if (c.mission != null) { const m = S.missions.find(x => x.id === c.mission); if (m) failMission(S, m, 'the cargo was seized'); } }
  fine = Math.min(S.credits, fine); earn(S, -fine, 'fines'); S.record.fines += fine; S.stats.seized = (S.stats.seized || 0) + tons;
  repAdd(S, gov, hot.length ? WORLD.repCaught : 6);
  logMsg(S, `${from}: ${tons ? `${tons}t of contraband seized, and a` : 'A'} fine of ${fmt(fine)}.`, 'hail');
}
const customsFine = (S, hot) => Math.round(stageRate(S) * WORLD.fineSecs + hot.reduce((a, [key, c]) => a + c.tons * COMM[c.goods || key].base, 0) * WORLD.fineShare);
function inspectHail(S, e, hot) {
  const fine = customsFine(S, hot), name = `${GOVS[e.gov].short} ${SHIPS[e.type].name}`;
  return openHail(S, { kind: 'inspect', ent: e, from: name, gov: e.gov, hot, fine,
    text: (TXT = S, hot.length ? loreLine('hail.inspect', { ...spk(S, e), gov: e.gov, ship: SHIPS[S.ship.type].name }, `"Cut your drive and stand by for inspection." They have seen what is in the hold.`) : loreLine('hail.fine', { ...spk(S, e), gov: e.gov, amount: fine, ship: SHIPS[S.ship.type].name }, `"You have fines outstanding, Captain. Settle them now."`)),
    options: [{ id: 'submit', label: hot.length ? `Submit (cargo seized, ${fmt(fine)} fine)` : `Pay the fine (${fmt(fine)})` }, { id: 'bribe', label: `Bribe the officer (${fmt(Math.round(fine * WORLD.bribeMult))})`, cost: Math.round(fine * WORLD.bribeMult) }, { id: 'run', label: 'Run for it' }] });
}
// Something true, heard second-hand: an event the chart does not show yet, a haven, the rival, a price.
function makeRumour(S, by = {}) {
  const g = S.gal, here = sysOf(S), ev = S.events.find(x => !x.known);
  if (ev) return { kind: 'event', sys: ev.sys, planet: ev.planet, text: (TXT = S, loreLine('rumour.event', { ...by, event: ev.kind, planet: planetById(S, ev.planet).name, system: g.systems[ev.sys].name }, `"${EVENTS[ev.kind].name} on ${planetById(S, ev.planet).name}, out in ${g.systems[ev.sys].name}. ${EVENTS[ev.kind].desc}."`)), apply() { ev.known = true; g.systems[ev.sys].known = true; } };
  const hv = g.systems.find(s => s.haven && !s.known);
  if (hv && S.rng() < 0.6) return { kind: 'haven', sys: hv.id, text: (TXT = S, loreLine('rumour.haven', { ...by, system: hv.name }, `"Steer wide of ${hv.name}. The Rim crews winter there, and they sell what nobody else will."`)), apply() { hv.known = true; } };
  const tr = tributeTarget(S, 6);
  if (tr && S.rng() < 0.4) return { kind: 'weak', sys: tr.sys, planet: tr.id, text: (TXT = S, loreLine('rumour.weak', { ...by, planet: tr.name }, `"${tr.name} has let its militia go to seed. A hard captain could make that world pay."`)), apply() { g.systems[tr.sys].known = true; } };
  if (S.rival && S.rival.meets && S.rng() < 0.4) return { kind: 'rival', text: (TXT = S, loreLine('rumour.rival', { ...by, rival: S.rival.name, won: S.rival.won, lost: S.rival.lost, persona: S.rival.persona }, `"${S.rival.name} was asking after you. Says the score stands at ${S.rival.won} to ${S.rival.lost}."`)) };
  let best = null; const c = COMMODITIES[(S.rng() * 9) | 0];
  for (const [sid, j] of bfsSys(S, here.id, 5, false)) for (const p of g.systems[sid].planets) if (openPort(p) && j > 0) { const pr = priceAt(S, p, c.id); if (!best || pr > best.pr) best = { p, pr, j }; }
  if (best) return { kind: 'price', sys: best.p.sys, planet: best.p.id, comm: c.id, text: (TXT = S, loreLine('rumour.price', { ...by, cargo: c.name, amount: best.pr, planet: best.p.name, n: best.j }, `"${c.name} is fetching ${fmt(best.pr)} on ${best.p.name}, ${best.j} jump${best.j > 1 ? 's' : ''} off."`)), apply() { g.systems[best.p.sys].known = true; } };
  return { kind: 'talk', text: (TXT = S, loreLine('rumour.talk', { ...by }, '"Quiet lanes. Enjoy them while they last."')) };
}
function addLead(S) {
  const g = S.gal, lim = safeLimit(S) + 0.1; if (S.leads.length >= 2) return null;
  const opts = [...bfsSys(S, S.sysId, 3, false)].filter(([s, j]) => j >= 2 && g.systems[s].danger <= lim && !S.leads.some(l => l.sys === s));
  if (!opts.length) return null;
  const [sid] = opts[(S.rng() * opts.length) | 0], [lo, hi] = WORLD.leadPay;
  const lead = { id: UID++, kind: 'cache', sys: sid, pay: Math.round(stageRate(S) * (lo + S.rng() * (hi - lo))), until: S.t + 1200 };
  S.leads.push(lead); g.systems[sid].known = true;
  tell(S, 'log.lead', { system: g.systems[sid].name }, `A lead worth following: a derelict cache in ${g.systems[sid].name}.`, 'hail');
  return lead;
}
function checkLeads(S) {
  for (const l of S.leads.slice()) {
    if (S.t > l.until) { S.leads = S.leads.filter(x => x !== l); continue; }
    if (l.sys !== S.sysId) continue;
    S.leads = S.leads.filter(x => x !== l);
    const pay = Math.round(l.pay * tradeMult(S)); earn(S, pay, 'find'); S.stats.finds = (S.stats.finds || 0) + 1;
    tell(S, 'log.find.cache', { amount: pay }, `The cache was where they said. Salvage worth ${fmt(pay)}.`, 'explore'); S.fx.push({ type: 'find', name: sysOf(S).name, big: false });
  }
}
// Once a second in space: who is close enough to speak to, and what is ripe.
function encounterTick(S) {
  const sh = S.ship, sys = sysOf(S), rng = S.rng, quiet = !S.hail && S.t > (S.hailCd || 0);
  for (const g of LAW_GOVS) S.hot[g] = false;
  for (const key in sh.cargo) { const il = COMM[sh.cargo[key].goods || key]; if (il && il.illegal) for (const g of il.illegal) S.hot[g] = true; }
  company(S); raidTick(S);
  for (const e of S.ents) {
    // a merchant hulk the raiders left: close enough, and we take her people off
    if (e.hulk && e.disabled && !e.dead && !e.rescued && dist(e, sh) < 420 && !S.ents.some(x => x.hostile && !x.dead && !x.disabled && dist(x, sh) < 900)) {
      e.rescued = true; const tip = Math.round(stageRate(S) * 12 * tradeMult(S)); earn(S, tip, 'rescue'); S.record.rescues++; repAdd(S, e.gov, 1.5); kinRep(S, e, RELATIONS.kinHelp, e.gov);
      logMsg(S, `Took the crew off the gutted ${SHIPS[e.type].name}. Her owners wire ${fmt(tip)}.`, 'rep'); S.fx.push({ type: 'rescue', e, x: e.x, y: e.y, amount: tip }); if (emg(S, 'hulk-rescue')) saga(S, 'hulk-rescue', { name: SHIPS[e.type].name });
    }
    if (e.dead || e.disabled) continue;
    const d = dist(e, sh);
    if (e.team === 'pirate') {
      if (!e.hailed && !e.mission && !e.truce && e.target === sh && d < 1500) {
        e.hailed = true;
        if (quiet && S.t > (S.graceT || 0) && !pirFriend(S) && rng() < WORLD.tributeChance * (hasTrait(S, 'lawless') ? 1.6 : 1) * tollK(e)) tributeHail(S, e);
      }
      continue;
    }
    if (e.stricken && e.rescue && d < 150) { rescuePickup(S, e); continue; }
    if (e.hailed || isMine(S, e) || d > 900 || e.hostileP) continue;
    if (e.friend && !S.hail) { e.hailed = true; friendMeets(S, e); continue; }
    if (e.law && LAW_GOVS.includes(e.gov) && d < 900 && !e.scanned) {
      e.scanned = true;
      const hot = contraband(S, e.gov), r = S.rep[e.gov];
      if (hot.length && rng() < WORLD.scan * customsK(e.gov) * (1 - Math.min(0.9, sh.d.conceal)) * (r < -5 ? 1.3 : 1)) { e.hailed = true; if (!S.hail) inspectHail(S, e, hot); else seizeCargo(S, e.gov, hot, customsFine(S, hot), `${GOVS[e.gov].short} ${SHIPS[e.type].name}`); }
      else if (r <= -25 && r > -60 && quiet && rng() < 0.5) { e.hailed = true; inspectHail(S, e, []); }
    } else if (e.stranded && quiet) {
      e.hailed = true;
      openHail(S, { kind: 'fuel', ent: e, from: `the ${SHIPS[e.type].name}`, gov: e.gov, text: (TXT = S, loreLine('hail.fuel', { ...spk(S, e), ship: SHIPS[sh.type].name, system: sys.name, gov: e.gov }, `"Dry tanks and a long way from anywhere. Can you spare a jump's worth of fuel?"`)),
        options: [{ id: 'give', label: 'Pass them fuel (one jump)', disabled: sh.fuel < sh.d.jumpCost * 2, hint: sh.fuel < sh.d.jumpCost * 2 ? 'Not enough fuel to share' : '' }, { id: 'refuse', label: 'Fly on' }] });
    } else if (e.rival && quiet && !e.duel) { e.hailed = true; duelHail(S, e); }
    else if (e.role === 'trader' && (e.type === 'courier' || e.type === 'liner') && quiet && S.t > (S.rumourT || 0) && d < 800) {
      e.hailed = true; S.rumourT = S.t + WORLD.rumourEvery * (0.7 + 0.6 * rng());
      const fee = Math.round(stageRate(S) * WORLD.rumourFee), r = makeRumour(S, { gov: e.gov });
      openHail(S, { kind: 'rumour', ent: e, from: `the ${SHIPS[e.type].name}`, gov: e.gov, rumour: r, text: (TXT = S, loreLine('hail.rumour', { ...spk(S, e), amount: fee, ship: SHIPS[sh.type].name, system: sys.name, gov: e.gov }, `"Captain! News, if you want it. And for ${fmt(fee)}, something better than news."`)),
        options: [{ id: 'listen', label: 'Hear the news' }, { id: 'pay', label: `Pay ${fmt(fee)} for the lead`, cost: fee }, { id: 'ignore', label: 'No time' }] });
    }
  }
  siegeTick(S); distressTick(S); rivalTick(S); contestTick(S); hunterTick(S); emergentTick(S); dilemmaTick(S); speciesTick(S); fleetTick(S);
  { const en = S.encounter; if (en && en.kind === 'ambush' && S.t - en.t0 > 6 && !S.ents.some(e => e.team === 'pirate' && !e.dead && !e.disabled && hostileToPlayer(S, e) && dist(e, sh) < 2600)) { if (!S.ap.flee && en.n >= 2) saga(S, 'ambush', { n: en.n }); S.encounter = null; } else if (en && en.kind !== 'ambush' && en.kind !== 'boss' && S.t - en.t0 > 60) S.encounter = null; }
  if (S.duel && !S.ents.some(e => e.duel && !e.dead)) S.duel = null;
  if (!S.manual && !S.siege && S.t > (S.domT || 0)) { S.domT = S.t + 12; maybeDominate(S); }
}

// Nobody should cruise alone for long. S.aloneT counts seconds with no ship and no world near the
// flagship; past WORLD.aloneT a ship on some errand of its own crosses our track (within the traffic cap).
function company(S) {
  const sh = S.ship, R2 = 1500 * 1500;
  let near = false;
  for (const e of S.ents) if (!e.dead && (e.x - sh.x) ** 2 + (e.y - sh.y) ** 2 < R2) { near = true; break; }
  if (!near) for (const p of sysOf(S).planets) if ((p.x - sh.x) ** 2 + (p.y - sh.y) ** 2 < R2) { near = true; break; }
  if (!near && sh.x * sh.x + sh.y * sh.y < 900 * 900) near = true; // the star itself
  S.aloneT = near ? 0 : (S.aloneT || 0) + 1; S.stats.aloneMax = Math.max(S.stats.aloneMax || 0, S.aloneT);
  if (S.aloneT < WORLD.aloneT || S.ap.phase === 'jumping') return;
  let amb = 0; for (const e of S.ents) if (!e.dead && e.team !== 'pirate' && !isMine(S, e)) amb++;
  if (amb >= WORLD.maxAmbient + 2) return;
  // ahead of us and off to one side, far enough out to arrive rather than appear, heading back the way we came
  const sp = Math.hypot(sh.vx, sh.vy), a = (sp > 20 ? Math.atan2(sh.vy, sh.vx) : sh.ang) + (S.rng() - 0.5) * 0.9, r = 1900 + sp * 2;
  const sys = sysOf(S), law = LAW_GOVS.includes(sys.gov), at = { x: sh.x + Math.cos(a) * r, y: sh.y + Math.sin(a) * r };
  const e = law && S.rng() < 0.3 ? spawnPatrol(S, sys.gov, 'patrol', { at }) : spawnNpc(S, ['hauler', 'freighter', 'courier', 'liner'][(S.rng() * 4) | 0], { gov: sys.gov === 'pir' ? 'none' : sys.gov, role: 'trader', team: 'trader', at });
  // bound for whichever port or jump point lies most nearly behind us, so its course crosses ours
  let best = null, bs = -Infinity;
  for (const w of [...sys.planets.filter(p => p.inhabited), ...sys.links.map(l => jumpPoint(S, S.sysId, l))]) { const dx = w.x - sh.x, dy = w.y - sh.y, sc = -(dx * Math.cos(a) + dy * Math.sin(a)) / (Math.hypot(dx, dy) + 1); if (sc > bs) { bs = sc; best = w; } }
  e.ai.dest = best;
  e.ang = Math.atan2(e.ai.dest.y - e.y, e.ai.dest.x - e.x); e.vx = Math.cos(e.ang) * e.d.speed * 0.7; e.vy = Math.sin(e.ang) * e.d.speed * 0.7; e.spawn = 'passing';
  S.aloneT = 0; S.stats.company = (S.stats.company || 0) + 1;
}

// ================================================================ the rival
function rivalTick(S) {
  const rv = S.rival; if (!rv || S.t < rv.nextT || S.hail || S.siege || S.landings < 16 || S.t < (S.graceT || 0)) return;
  if (S.ents.some(e => e.rival || (hostileToPlayer(S, e) && !e.dead && !e.disabled))) return;
  rv.nextT = S.t + WORLD.rivalEvery[0] + S.rng() * (WORLD.rivalEvery[1] - WORLD.rivalEvery[0]); rv.meets++;
  // he is sized against the whole fleet, and learns: every loss brings him back stronger, every win easier
  rv.edge = clamp((rv.edge ?? (COMBAT.duelEdge0[S.policy] || 0.85)), 0.5, 2.6);
  const want = rv.edge * (S.policy === 'hunter' ? 1 : WORLD.rivalOther) * duelEven(S); // single combat: sized against the flagship, not the fleet (and smaller for a captain who is no fighter)
  const z = sized(S, ['kestrel', 'falcon', 'sentinel', 'aegis'], want);
  const e = spawnNpc(S, z.type, { gov: 'none', role: 'rival', team: 'trader', scale: z.scale, byJump: true, name: rv.name });
  e.rival = true; e.form = rollForm(); // he has his days too
}
function duelHail(S, e) {
  const rv = S.rival, stake = Math.round(Math.min(S.credits * 0.15, stageRate(S) * WORLD.rivalStake));
  if (stake < 50) { e.ai.leave = true; return; }
  const line = rv.meets <= 1 ? `"So you are the one they talk about. ${rv.name}. I fly for the same purse you do."` : rv.won > rv.lost ? `"${rv.won} to ${rv.lost}, Captain. Care to make it worse?"` : rv.lost > rv.won ? `"You have had the better of me ${rv.lost} time${rv.lost > 1 ? 's' : ''}. Not today."` : `"Even again. Let us settle it."`;
  const rs = rivalSpeaker(S); if (rs) e.speaker = rs;
  TXT = S; const dctx = { ...(rs ? { who: rs.id } : {}), rival: rv.name, won: rv.won, lost: rv.lost, meets: rv.meets, persona: rv.persona, ship: SHIPS[S.ship.type].name, galaxy: S.gal.name, amount: stake };
  if (S.policy !== 'hunter' && S.rng() < COMBAT.contest.share && contestHail(S, e, stake)) return;
  openHail(S, { kind: 'duel', ent: e, from: rv.name, gov: 'none', speaker: rs || undefined, stake, odds: +duelOdds(S, e).toFixed(2), text: `${loreLine('hail.duel', dctx, line)} ${loreLine('hail.duel.stake', dctx, `${fmt(stake)} a side, to the first struck colours?`)}`,
    options: [{ id: 'duel', label: `Accept the duel (${fmt(stake)})`, cost: stake }, { id: 'decline', label: 'Decline' }] });
}
function duelOver(S, e, won) {
  const rv = S.rival, stake = S.duel ? S.duel.stake : 0;
  e.duel = false; e.hostileP = false; e.yielded = true; e.target = null; S.duel = null;
  rv.edge = clamp((rv.edge ?? 0.85) * (won ? WORLD.rivalWin : WORLD.rivalLose), 0.5, 2.6);
  if (S.encounter && S.encounter.kind === 'duel') S.encounter = null;
  if (S.fleet.length && emg(S, 'duel-honour')) saga(S, 'duel-honour', { name: rv.name, won });
  if (won) { rv.lost++; earn(S, stake, 'duel'); if (hasNode(S, 'duellist')) earn(S, Math.round(stake * (BOOK.nodes.duellist.k - 1)), 'duel'); S.stats.kills++; tell(S, 'reply.duel.won', { ...rivalWho(S), rival: rv.name, persona: rv.persona, amount: stake }, `${rv.name} strikes his colours. The stake is yours: ${fmt(stake)}.`, 'combat'); }
  else { rv.won++; const pay = Math.min(S.credits, stake); earn(S, -pay, 'duel'); tell(S, 'reply.duel.lost', { ...rivalWho(S), rival: rv.name, persona: rv.persona, amount: pay }, `You strike your colours to ${rv.name}. ${fmt(pay)} lost.`, 'combat'); }
  S.fx.push({ type: 'duel', won }, { type: 'duelEnd', won, stake, with: rv.name });
}
// ---- the rival's other challenge, for captains who are not fighters: a race to a named port (explorer) or a trade wager (trader).
// S.contest = { kind: 'race' | 'wager', with, stake, t0, until, mine, theirs, ... } while it runs; fx `contest` when it starts and
// `contestEnd { won, kind, stake, mine, theirs, with }` when it is settled; S.lastContest keeps the last; rv.cWon / rv.cLost the score.
const tradeNet = S => ((S.stats.by || {}).trade || 0) + ((S.stats.by || {}).mission || 0);
const contestOdds = rv => 1 / (1 + Math.pow(rv.cEdge ?? 1, COMBAT.contest.steep));
function contestHail(S, e, stake) {
  const rv = S.rival, C = COMBAT.contest, kind = S.policy === 'explorer' ? 'race' : 'wager', g = S.gal; rv.cEdge = clamp(rv.cEdge ?? (C.edge0By && C.edge0By[S.policy]) ?? C.edge0, 0.5, 2);
  const rs = rivalSpeaker(S), rw = rs ? { who: rs.id } : {}; if (rs) e.speaker = rs;
  const h = { kind: 'contest', wait: true, ent: e, from: rv.name, gov: 'none', speaker: rs || undefined, stake, contest: kind, odds: +contestOdds(rv).toFixed(2) }; TXT = S;
  if (kind === 'race') {
    let pick = null;
    for (const [sid, j] of bfsSys(S, S.sysId, C.raceJumps[1], true)) { if (j < 2) continue; const pl = g.systems[sid].planets.find(p => openPort(p) && portAccess(S, p).open); if (!pl) continue; const sc = -Math.abs(j - C.raceJumps[0]) + S.rng() * 0.6; if (!pick || sc > pick.sc) pick = { sc, pl, j }; }
    if (!pick || S.ship.fuel < S.ship.d.jumpCost * 2) return false;
    Object.assign(h, { dest: pick.pl.id, destName: pick.pl.name, jumps: pick.j, par: tripTime(S, pick.j) * C.raceK });
    h.text = loreLine('hail.contest.race', { ...rw, rival: rv.name, planet: pick.pl.name, system: g.systems[pick.pl.sys].name, n: pick.j, amount: stake }, `"${rv.name}. You chart, I chart. First keel on the pad at ${pick.pl.name}, ${pick.j} jumps from here, takes ${fmt(stake)}. Unless the long way round is more your pace?"`);
    h.options = [{ id: 'accept', label: `Race him to ${pick.pl.name} (${fmt(stake)})`, cost: stake }, { id: 'decline', label: 'Decline' }];
  } else {
    h.secs = C.wagerSecs;
    h.text = loreLine('hail.contest.wager', { ...rw, rival: rv.name, n: Math.round(C.wagerSecs / 60), amount: stake }, `"${rv.name}. A merchant's wager: ${Math.round(C.wagerSecs / 60)} minutes, and whoever has cleared more on the books takes ${fmt(stake)} from the other. Jobs count. Are your margins as good as your reputation?"`);
    h.options = [{ id: 'accept', label: `Take the wager (${fmt(stake)})`, cost: stake }, { id: 'decline', label: 'Decline' }];
  }
  return openHail(S, h);
}
HAILS.thanks = {
  choose(S, h) { return h.options[0].id; },
  resolve(S, h, opt) {
    const v = h.ent, g = h.gift || {}, kind = h.thanks, sh = S.ship, T = COMBAT.thanks, st = S.stats.thanks || (S.stats.thanks = {}), first = !st[kind]; st[kind] = (st[kind] || 0) + 1;
    const ctx = { name: h.from, amount: g.amount || 0, gov: h.gov }; let got = kind, fb = '';
    if (kind === 'commend') { if (S.rep[g.gov] != null) repAdd(S, g.gov, g.n + (S.rep[g.gov] < 0 ? T.forgive : 0)); fb = `Commended by ${h.from}. It is on the record.`; }
    else if (kind === 'bill') { if (opt === 'pay' && S.credits >= g.amount) { earn(S, -g.amount, 'fees'); repAdd(S, h.gov, 1); got = 'bill.paid'; fb = `Paid ${h.from} ${fmt(g.amount)} for the damage. A strange sort of thanks.`; } else { got = 'bill.refused'; fb = `Refused ${h.from}'s bill for the damage.`; } }
    else if (kind === 'proud') { if (v && !v.dead && v.role === 'trader' && !v.friend) { befriend(S, v); if (v.friend) v.friend.proud = true; } fb = `${h.from} did not need the help, and says so.`; }
    else if (kind === 'repair') { const n = Math.round(sh.hullMax * g.n); sh.hull = Math.min(sh.hullMax, sh.hull + n); ctx.amount = n; fb = `A repair crew from ${h.from} patches the hull.`; }
    else if (kind === 'fuel') { sh.fuel = Math.min(sh.d.fuel, sh.fuel + g.n); fb = `${h.from} passes fuel across with her thanks.`; }
    else if (kind === 'tip') { const r = S.rng() < 0.5 && addLead(S) ? null : makeRumour(S, { gov: h.gov }); if (r && r.apply) r.apply(); if (r) logMsg(S, r.text, 'hail'); h.gift = { kind: 'tip', what: r ? r.kind : 'lead', sys: r ? r.sys ?? null : null }; fb = ''; }
    else if (opt === 'waive') { repAdd(S, h.gov, T.waiveRep); got = 'gift.waived'; fb = `Turned down ${h.from}'s reward. It will be remembered.`; }
    else { earn(S, g.amount, 'rescue'); fb = `${h.from} wires ${fmt(g.amount)} with her thanks.`; }
    if (kind !== 'bill' && kind !== 'proud' && kind !== 'commend') { repAdd(S, h.gov, 1); kinRep(S, v, RELATIONS.kinHelp, h.gov); if (v && !v.dead && v.role === 'trader') befriend(S, v); }
    if (kind !== 'bill') S.record.rescues++;
    tell(S, 'reply.thanks.' + got, ctx, fb, 'hail');
    S.lastThanks = { t: S.t, kind, from: h.from, gift: h.gift, opt, sys: S.sysId };
    if ((first || kind === 'bill') && emg(S, 'thanked')) saga(S, 'thanked', { name: h.from, kind });
  },
};
HAILS.contest = {
  choose(S, h) { return !S.contest && contestOdds(S.rival) >= COMBAT.contest.accept && h.stake <= S.credits && S.ship.hull >= S.ship.hullMax * 0.5 && !S.missions.some(m => m.rush) ? 'accept' : 'decline'; },
  resolve(S, h, opt) {
    const rv = S.rival, C = COMBAT.contest, e = h.ent; if (e && !e.dead) e.ai.leave = true;
    rv.nextT = S.t + WORLD.rivalEvery[0] + S.rng() * (WORLD.rivalEvery[1] - WORLD.rivalEvery[0]);
    if (opt !== 'accept' || S.contest) { rv.declined = (rv.declined || 0) + 1; rv.cEdge = clamp((rv.cEdge ?? (C.edge0By && C.edge0By[S.policy]) ?? C.edge0) * C.decline, 0.5, 2); tell(S, 'reply.contest.decline', { rival: rv.name }, `Declined ${rv.name}'s wager. "Another day, then."`, 'hail'); return; }
    const luck = Math.exp((S.rng() + S.rng() + S.rng() - 1.5) * 2 * C.sigma); // his day: about a normal draw, sigma C.sigma
    if (h.contest === 'race') {
      const rivalT = h.par / rv.cEdge * luck;
      S.contest = { kind: 'race', with: rv.name, stake: h.stake, t0: S.t, until: S.t + rivalT, rivalT, dest: h.dest, destName: h.destName, jumps: h.jumps, mine: 0, theirs: 0 };
      tell(S, 'reply.contest.race', { rival: rv.name, planet: h.destName, amount: h.stake }, `Racing ${rv.name} to ${h.destName} for ${fmt(h.stake)}.`, 'hail');
      if (S.mode === 'space' && !S.manual && !S.ap.flee) arriveIdle(S);
    } else {
      const tm = S.tm || {}, expect = Math.max(tm.rate || 0, stageRate(S) * C.wagerFloor) * C.wagerSecs, total = expect * rv.cEdge * luck, n = 3 + ((S.rng() * 3) | 0), plan = []; let left = total;
      for (let i = 0; i < n; i++) { const a = i === n - 1 ? left : left * (0.25 + 0.5 * S.rng()); left -= a; plan.push([S.t + C.wagerSecs * (i + 0.35 + 0.6 * S.rng()) / n, Math.round(a)]); } // he sells in lumps, as we do
      S.contest = { kind: 'wager', with: rv.name, stake: h.stake, t0: S.t, until: S.t + C.wagerSecs, base: tradeNet(S), plan, mine: 0, theirs: 0 };
      tell(S, 'reply.contest.wager', { rival: rv.name, n: Math.round(C.wagerSecs / 60), amount: h.stake }, `A wager with ${rv.name}: whoever earns more in ${Math.round(C.wagerSecs / 60)} minutes takes ${fmt(h.stake)}.`, 'hail');
    }
    S.fx.push({ type: 'contest', kind: S.contest.kind, with: rv.name, stake: h.stake, until: S.contest.until, dest: S.contest.dest });
  },
};
function contestTick(S) {
  const tm = S.tm || (S.tm = { t: S.t, v: tradeNet(S), rate: 0 });
  if (S.t - tm.t >= 240) { const v = tradeNet(S), r = Math.max(0, (v - tm.v) / (S.t - tm.t)); tm.rate = tm.rate ? tm.rate * 0.6 + r * 0.4 : r; tm.t = S.t; tm.v = v; }
  const c = S.contest; if (!c) return;
  if (c.kind === 'wager') { c.mine = Math.round(tradeNet(S) - c.base); let th = 0; for (const [t, a] of c.plan) if (S.t >= t) th += a; c.theirs = th; if (S.t >= c.until) contestOver(S, c.mine > c.theirs); }
  else {
    const pl = planetById(S, c.dest), left = pl.sys === S.sysId ? 0 : Math.max(1, S.ap.route.length);
    c.theirs = Math.round(100 * clamp((S.t - c.t0) / c.rivalT, 0, 1)); c.mine = Math.round(100 * clamp(1 - (left + (S.mode === 'docked' ? 0 : 0.4)) / (c.jumps + 0.4), 0, 0.99)); c.left = left; // (a race is scored in hundredths of the way there)
    if (S.t >= c.until) contestOver(S, false);
  }
}
function contestOver(S, won) {
  const c = S.contest, rv = S.rival, C = COMBAT.contest; if (!c) return; S.contest = null;
  if (c.kind === 'race') { c.mine = won ? 100 : c.mine; c.theirs = won ? c.theirs : 100; }
  if (rv) { rv.cEdge = clamp((rv.cEdge ?? (C.edge0By && C.edge0By[S.policy]) ?? C.edge0) * (won ? C.win : C.lose), 0.5, 2); if (won) rv.cLost = (rv.cLost || 0) + 1; else rv.cWon = (rv.cWon || 0) + 1; }
  const st = S.stats.contests || (S.stats.contests = { n: 0, won: 0 }); st.n++; if (won) st.won++;
  const pay = won ? c.stake : Math.min(S.credits, c.stake); earn(S, won ? pay : -pay, 'duel');
  const what = c.kind === 'race' ? `the race to ${c.destName}` : 'the wager';
  tell(S, won ? 'log.contest.won' : 'log.contest.lost', { ...rivalWho(S), rival: c.with, kind: c.kind, planet: c.destName, amount: pay, mine: c.mine, theirs: c.theirs },
    won ? `Won ${what} against ${c.with}: ${fmt(pay)}${c.kind === 'wager' ? ` (you earned ${fmt(c.mine)}, he earned ${fmt(c.theirs)})` : ''}.` : `Lost ${what} to ${c.with}: ${fmt(pay)}${c.kind === 'wager' ? ` (you earned ${fmt(c.mine)}, he earned ${fmt(c.theirs)})` : ', he was on the pad first'}.`, 'hail');
  S.lastContest = { kind: c.kind, with: c.with, stake: c.stake, won, mine: c.mine, theirs: c.theirs, t: S.t };
  S.fx.push({ type: 'contestEnd', won, kind: c.kind, stake: c.stake, mine: c.mine, theirs: c.theirs, with: c.with });
  if (c.kind === 'race' && S.mode === 'space' && !S.manual && !S.ap.flee && !won) arriveIdle(S);
}
function raceCourse(S) {
  const c = S.contest; if (!c || c.kind !== 'race') return false;
  const pl = planetById(S, c.dest); if (pl.sys === S.sysId) { S.ap.route = []; S.ap.goal = { planet: pl.id }; } else setRouteToSystem(S, pl.sys, pl.id);
  S.ap.note = `Racing ${c.with} to ${pl.name}`; return true;
}

// ================================================================ distress calls (for the player to answer)
function distressTick(S) {
  const d = S.distress;
  if (!d) {
    if (S.t < (S.distressT || 0)) return;
    const [lo, hi] = WORLD.distressEvery; S.distressT = S.t + (lo + S.rng() * (hi - lo)) * CARDS.distressK; // (round ten: rarer, by the card budget)
    if (S.landings < 10) return;
    const g = S.gal, lim = safeLimit(S) + 0.12, opts = [...bfsSys(S, S.sysId, 2, false)].filter(([s, j]) => j >= 1 && g.systems[s].danger <= lim && g.systems[s].gov !== 'pir');
    if (!opts.length) return;
    const [sid, jumps] = opts[(S.rng() * opts.length) | 0], [plo, phi] = WORLD.distressPay;
    S.distress = { id: UID++, sys: sid, jumps, ship: `${makeName(S.rng)} ${['Dawn', 'Pilgrim', 'Meridian', 'Halcyon'][(S.rng() * 4) | 0]}`, pay: Math.round(stageRate(S) * (plo + S.rng() * (phi - plo))), until: S.t + WORLD.distressLife, answered: false, spawned: false };
    tell(S, 'log.distress.call', { name: THE(S.distress.ship), system: g.systems[sid].name, n: jumps }, `Distress call: the liner ${S.distress.ship} is under attack in ${g.systems[sid].name}, ${jumps} jump${jumps > 1 ? 's' : ''} away.`, 'distress');
    S.fx.push({ type: 'distress', sys: sid });
    { const st = orders(S), d = S.distress, safeD = g.systems[sid].danger <= safeLimit(S) && !S.missions.some(m => m.rush); // the standing orders may answer for the captain
      if (!S.manual && (st.distress === 'always' || (st.distress === 'safe' && safeD))) act.answerDistress(S); else if (st.distress !== 'always') declineNote(S, 'distress', `answer the ${d.ship}'s distress call`, st.distress === 'safe' ? 'it did not look safe enough for the standing orders' : 'the standing orders are to leave distress calls to you'); }
    // a call for help while a rush job is aboard: the captain cannot do both, and it is the player's to say
    { const rush = S.missions.find(m => m.rush && m.deadline > S.t); if (rush && S.mode === 'space' && !S.hail) openHail(S, { kind: 'rescue', wait: true, from: `the ${S.distress.ship}`, gov: g.systems[sid].gov, rush: rush.title, pay: S.distress.pay,
        text: (TXT = S, loreLine('hail.rescue', { name: THE(S.distress.ship), system: g.systems[sid].name, amount: S.distress.pay }, `"Mayday, any ship: the ${S.distress.ship}, under attack in ${g.systems[sid].name}." It is ${jumps} jump${jumps > 1 ? 's' : ''} off our course, and the clock on "${rush.title}" is running.`)),
        options: [{ id: 'answer', label: `Go to her (about ${fmt(S.distress.pay)}; the rush job will be late)` }, { id: 'on', label: 'Fly on: the cargo is promised' }] }); }
    return;
  }
  if (!d.spawned) { if (S.t > d.until) { if (d.answered) tell(S, 'log.distress.late', { name: THE(d.ship) }, `Too late for the ${d.ship}.`, 'distress'); S.distress = null; S.ap.distress = false; } return; }
  const v = S.ents.find(e => e.distress === d.id && !e.dead), foes = S.ents.some(e => e.forDistress === d.id && !e.dead && !e.disabled);
  if (!v) { tell(S, 'log.distress.late', { name: THE(d.ship) }, `The ${d.ship} is gone. Nothing left to save.`, 'distress'); S.distress = null; return; }
  if (foes) return;
  const pay = Math.round(d.pay * tradeMult(S)); earn(S, pay, 'rescue'); S.record.rescues++; repAdd(S, v.gov, WORLD.repRescue); kinRep(S, v, RELATIONS.kinHelp, v.gov); S.stats.distress = (S.stats.distress || 0) + 1;
  tell(S, 'log.distress.saved', { name: THE(d.ship), amount: pay }, `The ${d.ship} is safe. Her owners pay ${fmt(pay)}.`, 'distress'); S.fx.push({ type: 'job', what: 'completed' });
  v.distress = null; S.distress = null; if (!S.manual) arriveIdle(S);
}
function spawnDistress(S) {
  const d = S.distress; if (!d || !d.answered || d.spawned || d.sys !== S.sysId) return;
  d.spawned = true; d.until = Infinity;
  const sys = sysOf(S), a = S.rng() * TAU, R = 1500 + S.rng() * 700;
  const v = spawnNpc(S, 'liner', { gov: LAW_GOVS.includes(sys.gov) ? sys.gov : 'none', role: 'trader', team: 'trader', at: { x: Math.cos(a) * R, y: Math.sin(a) * R }, name: d.ship });
  v.distress = d.id; v.vx = v.vy = 0; let dps = 0;
  for (let i = 0; i < 2; i++) { const p = spawnPirate(S, null, null, { raid: true, force: true, frac: 0.42 }); if (p) { p.forDistress = d.id; p.x = v.x + (S.rng() - 0.5) * 700; p.y = v.y + (S.rng() - 0.5) * 700; p.target = v; dps += p.d.dps; } }
  v.hullMax = v.hull = Math.max(v.hull, dps * 45); // drive shot out, hull holding: she can take about three quarters of a minute of this
}

// ================================================================ domination
// A weak world can be made to pay: beat its defence fleet, wave by wave, and it sends tribute every
// day until it finds the nerve to stop.
function siegeWave(S, pl, wave) {
  const k = 2 + (pl.pop > 15 ? 1 : 0), frac = (0.38 + pl.pop / 90 + 0.08 * wave) / k, out = [];
  for (let i = 0; i < k; i++) out.push(sized(S, GOV_FLEET[pl.gov] || GOV_FLEET.none, frac));
  return out;
}
const siegeWaves = pl => 1 + (pl.pop > 12 ? 1 : 0) + (pl.tech >= 4 ? 1 : 0) + (pl.people === 'lizard' ? NATION.reb.tribute || 0 : 0); // (a Mesket world does not yield its rock: one more wave)
export function tributeInfo(S, pl) {
  const sys = S.gal.systems[pl.sys], waves = siegeWaves(pl);
  const why = !pl.inhabited ? 'Nobody lives there' : pl.tribute ? 'Already pays you tribute' : sys.capital || sys.yard ? 'Too well defended' : pl.pop > WORLD.domPop ? 'Too big to bully'
    : S.tribute.length >= WORLD.tributeMax ? `You hold ${WORLD.tributeMax} worlds already` : S.siege ? 'One world at a time' : '';
  // the hardest wave, against everything we have
  const z = siegeWave(S, pl, waves - 1); let fd = 0, fe = 0;
  for (const s of z) { const d = derive(s.type, npcOutfits(s.type), null, s.scale, true); fd += d.dps; fe += d.hull + d.shield; }
  const mine = fleetSums(S);
  return { ok: !why, why, waves, odds: +(mine.dps * ECON.aim * mine.hp / Math.max(1, fd * fe)).toFixed(2), pay: Math.round(stageRate(S) * 90 * WORLD.tributeRate * (0.6 + pl.pop / 40)), gov: pl.gov, repHit: pl.gov === 'none' || pl.gov === 'pir' ? WORLD.domRepNone : WORLD.domRep };
}
function fleetSums(S) {
  const sh = S.ship; let dps = Math.max(sh.d.dps, 1.5), hp = sh.hull + sh.shield;
  // (an escort counts for escortWeight of its paper strength: a split force is picked off a ship at a time. Measured in tests/fights.mjs ratio ... escort.)
  const w = COMBAT.escortWeight;
  if (S.mode === 'space') { for (const e of S.ents) if (e.escort && !e.dead) { dps += e.d.dps * w; hp += (e.hull + e.shield) * w; } }
  else for (const r of S.fleet) { const d = derive(r.type, r.outfits, null, r.scale, true); dps += d.dps * w; hp += (d.hull + d.shield) * (r.hf ?? 1) * w; }
  return { dps, hp };
}
function demandTribute(S, plId) {
  const pl = planetById(S, plId); if (!pl || S.mode !== 'space' || pl.sys !== S.sysId) return false;
  const info = tributeInfo(S, pl); if (!info.ok) return false;
  S.siege = { planet: pl.id, sys: pl.sys, wave: 0, waves: info.waves, nextT: 0, pay: info.pay };
  if (!S.manual) { S.course = null; S.ap.goal = { patrol: true, siege: true }; S.ap.route = []; S.ap.flee = false; S.ap.patrolT = 0; if (S.ap.phase === 'jumping') S.ap.phase = 'fly'; S.ap.plan = S.ap.note = `Demanding tribute of ${pl.name}`; } // the captain stays for a siege he was told to start
  repAdd(S, pl.gov === 'pir' ? 'pir' : pl.gov, info.repHit); S.record.crimes++;
  tell(S, 'log.siege.start', { planet: pl.name }, `You demand tribute of ${pl.name}. Its defence fleet is launching.`, 'siege'); S.fx.push({ type: 'siege', planet: pl.id });
  tell(S, 'hail.planet', { planet: pl.name, amount: info.pay, mood: info.odds < 1 ? 'defiant' : pl.pop < 8 ? 'frightened' : 'bargaining' }, '', 'siege');
  siegeSpawn(S, pl); return true;
}
function siegeSpawn(S, pl) {
  for (const z of siegeWave(S, pl, S.siege.wave)) {
    const e = spawnNpc(S, z.type, { gov: pl.gov, role: 'defence', team: teamOf(pl.gov === 'pir' ? 'none' : pl.gov), scale: z.scale, rank: z.rank, law: true, at: pl });
    e.siege = true; e.hostileP = true; e.provoked = true;
    const lead = openSquad(S, x => x !== e && x.siege, 4); joinSquad(S, e, lead);
  }
  S.encounter = { kind: 'siege', t0: S.t, planet: pl.id };
}

function siegeTick(S) {
  const s = S.siege; if (!s) return;
  if (S.ents.some(e => e.siege && !e.dead && !e.disabled)) return;
  const pl = planetById(S, s.planet);
  if (s.wave + 1 >= s.waves) {
    pl.tribute = { pay: s.pay, t0: S.t }; S.tribute.push(pl.id); S.siege = null; S.stats.conquests = (S.stats.conquests || 0) + 1;
    tell(S, 'log.siege.yield', { planet: pl.name, amount: s.pay }, `${pl.name} yields. It will pay ${fmt(s.pay)} a day in tribute.`, 'siege'); S.fx.push({ type: 'tribute', planet: pl.id });
    if (!S.manual) arriveIdle(S);
    return;
  }
  if (!s.nextT) { s.nextT = S.t + 5; return; }
  if (S.t < s.nextT) return;
  s.wave++; s.nextT = 0; tell(S, 'log.siege.wave', { planet: pl.name }, `${pl.name} sends up its reserve.`, 'siege'); siegeSpawn(S, pl);
}
function siegeFail(S) {
  const s = S.siege; if (!s) return;
  const pl = planetById(S, s.planet); S.siege = null; pl.domT = S.t + 1800;
  tell(S, 'log.siege.hold', { planet: pl.name }, `${pl.name}'s defenders hold. No tribute.`, 'siege');
}
function tributeDay(S) {
  let sum = 0;
  for (const id of S.tribute.slice()) {
    const pl = planetById(S, id); if (!pl.tribute) { S.tribute = S.tribute.filter(x => x !== id); continue; }
    if (S.rng() < WORLD.revolt) { pl.tribute = null; pl.domT = S.t + 900; S.tribute = S.tribute.filter(x => x !== id); tell(S, 'log.siege.revolt', { planet: pl.name }, `${pl.name} has thrown off your tribute.`, 'siege'); continue; }
    sum += pl.tribute.pay;
  }
  if (sum) { earn(S, sum, 'tribute'); S.stats.tributeEarned = (S.stats.tributeEarned || 0) + sum; }
}
// A world in reach that could be made to pay (independent or pirate: no government to answer to).
function tributeTarget(S, maxJ) {
  for (const [sid] of bfsSys(S, S.sysId, maxJ, false)) { const s = S.gal.systems[sid]; if (s.gov !== 'none' && s.gov !== 'pir') continue; for (const p of s.planets) if (p.inhabited && !p.tribute && !s.capital && !s.yard && p.pop <= WORLD.domPop) return p; }
  return null;
}
// The captain's own ambition, late on: only lawless worlds, only at good odds, and never so many
// that the independents close their ports.
function maybeDominate(S) {
  if (S.mode !== 'space' || S.hail || S.duel || S.tribute.length >= WORLD.tributeMax || S.rep.none < -20 || S.ap.flee) return;
  if (SHIPS[S.ship.type].cost < SHIPS.aegis.cost || S.ship.hull < S.ship.hullMax * 0.8) return;
  const sys = sysOf(S); if (sys.gov !== 'none' && sys.gov !== 'pir') return;
  if (S.ents.some(e => !e.dead && !e.disabled && hostileToPlayer(S, e))) return;
  for (const p of sys.planets) {
    if (!p.inhabited || S.t < (p.domT || 0)) continue;
    const info = tributeInfo(S, p); if (!info.ok) continue;
    if (info.odds < WORLD.domOdds) { p.domT = S.t + 600; continue; }
    if (!orders(S).tribute) { declineNote(S, 'tribute', `demand tribute of ${p.name}`, 'demanding tribute is not in the standing orders'); return; }
    if (demandTribute(S, p.id)) { S.ap.goal = { patrol: true, siege: true }; S.ap.route = []; S.ap.plan = S.ap.note = `Demanding tribute of ${p.name}`; }
    return;
  }
}

// ================================================================ trade events
const eventMultAt = (S, pl, id, knownOnly) => {
  let m = 1;
  for (const ev of S.events) if (ev.planet === pl.id && (ev.known || !knownOnly)) { const t = EVENTS[ev.kind].mult; m *= t[id] ?? t['*'] ?? 1; }
  if (S.gal.traitIds.length > 1) {
    if (id === 'med' && hasTrait(S, 'plague')) m *= pl.plague ? 1.7 : 1.2;
    if ((id === 'arms' || id === 'fuelc') && hasTrait(S, 'war') && warring(S, pl.gov)) m *= 1.1;
  }
  return m;
};
const warring = (S, gov) => { const g = S.gal, W = g._war || (g._war = Object.fromEntries(LAW_GOVS.map(a => [a, LAW_GOVS.some(b => relation(S, a, b) === 'war')]))); return !!W[gov]; };
const basePrice = (S, pl, id, knownOnly) => planetPrice(pl, id, S.day) * eventMultAt(S, pl, id, knownOnly);
function addEvent(S) {
  const g = S.gal, rng = S.rng, pool = [];
  for (const s of g.systems) if (s.known) for (const p of s.planets) if (p.inhabited && !S.events.some(e => e.planet === p.id)) pool.push(p);
  if (!pool.length) return null;
  const pl = pool[(rng() * pool.length) | 0], sys = g.systems[pl.sys];
  const kinds = ['famine', 'boom', 'festival', 'outbreak', 'glut', 'shortage'];
  if (!sys.capital && sys.danger > 0.12 && sys.gov !== 'pir') kinds.push('blockade');
  if (hasTrait(S, 'plague')) kinds.push('outbreak', 'outbreak'); if (hasTrait(S, 'lawless') && kinds.includes('blockade')) kinds.push('blockade');
  if (hasTrait(S, 'war')) kinds.push('shortage', 'boom');
  const kind = kinds[(rng() * kinds.length) | 0], [lo, hi] = WORLD.eventLife;
  const ev = { id: UID++, kind, planet: pl.id, sys: pl.sys, name: `${EVENTS[kind].name} on ${pl.name}`, desc: EVENTS[kind].desc, t0: S.t, until: S.t + lo + rng() * (hi - lo), known: false, left: 3 };
  S.events.push(ev); return ev;
}
function eventTick(S) {
  const before = S.events.length;
  S.events = S.events.filter(ev => S.t < ev.until);
  if (S.control) for (const k of Object.keys(S.control)) if (S.t > S.control[k].until) borderBack(S, S.gal.systems[k], false);
  if (S.events.length < WORLD.eventsMax + (S.gal.traitIds.length > 1 ? 1 : 0) && S.t >= (S.eventT || 0)) { S.eventT = S.t + WORLD.eventEvery * (0.6 + 0.8 * S.rng()); addEvent(S); }
  let hops = null;
  for (const ev of S.events) if (!ev.known) {
    hops = hops || bfsSys(S, S.sysId, 4, false);
    if (!hops.has(ev.sys)) continue;
    ev.known = true; tell(S, 'log.event', { event: ev.kind, planet: planetById(S, ev.planet).name, system: S.gal.systems[ev.sys].name }, `News: ${ev.name} (${S.gal.systems[ev.sys].name}). ${ev.desc}.`, 'event'); S.fx.push({ type: 'event', kind: ev.kind, sys: ev.sys, planet: ev.planet });
  }
}
// What the dock's commodity screen needs: price, how it compares, whether this port deals in it,
// and the best known place to sell it. One row per commodity.
export function market(S, pl) {
  const g = S.gal, hops = bfsSys(S, pl.sys, 6, false), known = [];
  for (const [sid, j] of hops) for (const p of g.systems[sid].planets) if (p !== pl && p.inhabited && p.visitedOnce && !p.closed) known.push([p, j]);
  return COMMODITIES.map(c => {
    const price = priceAt(S, pl, c.id), row = { id: c.id, name: c.name, base: c.base, price, ratio: +(price / c.base).toFixed(2), trades: trades(pl, c.id), contraband: !!c.illegal, illegalHere: illegalAt(pl.gov, c.id),
      event: (S.events.find(e => e.planet === pl.id && (EVENTS[e.kind].mult[c.id] || EVENTS[e.kind].mult['*'])) || {}).kind || null, held: (S.ship.cargo[c.id] || {}).tons || 0, best: null };
    for (const [p, j] of known) { if (!trades(p, c.id)) continue; const pr = priceAt(S, p, c.id); if (!row.best || pr > row.best.price) row.best = { planet: p.id, name: p.name, sys: p.sys, jumps: j, price: pr, margin: pr - price, pct: +((pr - price) / price).toFixed(2) }; }
    return row;
  });
}

// ---------------------------------------------------------------- flight & combat
// Fly to a point and stop there (opts.stop short of it), fly through it (opts.thru), or keep station on one that is itself moving
// (opts.tvx, tvy: its velocity; opts.fwd: the heading to hold once there). The nose stays on the course while the speed error is small,
// a stop is one committed flip-and-burn begun early enough to finish the turn first (e.fl.brake), and the throttle is proportional
// rather than on or off. Constants: FLIGHT (src/data.js). Measured by tests/flight.mjs.
const spinT = e => { const F = FLIGHT; return F.spinUp[0] + (F.spinUp[1] - F.spinUp[0]) * clamp((SHIPS[e.type].len - F.lenSpan[0]) / (F.lenSpan[1] - F.lenSpan[0]), 0, 1); };
// (asteroid fields: with a rock on the straight line to the mark, the ship is flown at a point clear of the rock's edge instead; the distance
//  handed back is still the distance to the mark, which is what callers judge an arrival by)
function steerTo(e, tx, ty, dt, opts = {}) {
  if (ROCKS_NOW && ROCKS_NOW.length && !e.disabled) { const w = rockDetour(e, tx, ty); if (w) { steerTo0(e, w.x, w.y, dt, { max: opts.max, thru: true }); return Math.hypot(tx - e.x, ty - e.y); } }
  return steerTo0(e, tx, ty, dt, opts);
}
function steerTo0(e, tx, ty, dt, opts = {}) {
  const F = FLIGHT, dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
  const maxV = (opts.max || e.d.speed) * (e.burst ? 1.8 : 1);
  const stopDist = opts.stop || 0, room = Math.max(0, d - stopDist), acc = e.d.accel * (opts.thru ? 0.55 : FLIGHT.approach); // (a stop is planned on a gentle curve the thrusters can fly: FLIGHT.approach)
  const tvx = opts.tvx || 0, tvy = opts.tvy || 0, moving = tvx !== 0 || tvy !== 0 || opts.fwd != null;
  const rvx = e.vx - tvx, rvy = e.vy - tvy, rpar = rvx * ux + rvy * uy, rperp = rvy * ux - rvx * uy; // velocity against the target's: along the line to it, and across
  const capV = moving ? Math.max(0, maxV - (tvx * ux + tvy * uy)) : maxV;
  const curve = r => Math.min(capV, Math.sqrt(2 * acc * r), F.kp * r); // the speed to be making with r still to run
  const want = opts.thru ? capV : curve(room);
  // a ship with way on does not stop to turn: when the destination lies well off its track, the velocity wanted is swung only
  // FLIGHT.arc ahead of the velocity it has, so the course comes round in a curve at speed (g: the direction steered by)
  let gx = ux, gy = uy; const rs = Math.hypot(rvx, rvy); let cruising = opts.fwd == null && !opts.orbit && rs > F.arcMin * maxV && want > rs * 0.5 && d > F.arcClear * rs * rs / e.d.accel;
  if (cruising) { /* (not when the point is inside the turn: that would be an orbit) */ const va = Math.atan2(rvy, rvx), off = angDiff(va, Math.atan2(uy, ux)); if (Math.abs(off) > F.arc) { cruising = false; /* (in the arc the drift is taken out in full: the lead cap is for small changes of course) */ const fl = e.fl || (e.fl = { brake: false }), side = Math.abs(off) > 2.4 && fl.side ? fl.side : Math.sign(off) || 1; fl.side = side; /* (dead astern, the way round already chosen is kept) */ gx = Math.cos(va + side * F.arc); gy = Math.sin(va + side * F.arc); } else if (e.fl) e.fl.side = 0; }
  const ex = gx * want - rvx, ey = gy * want - rvy;
  const el = Math.hypot(ex, ey);
  if (!moving && el < 6 && want < 12) { e.thrust = 0; return d; }
  // the stop: judged where the ship will be once it has turned end for end, and held to until it is plainly not needed
  const fl = e.fl || (e.fl = { brake: false });
  if (opts.thru || opts.fwd != null) fl.brake = false;
  else {
    const ahead = curve(Math.max(0, room - Math.max(0, rpar) * (Math.PI / e.d.turn + spinT(e)))), over = rpar - ahead;
    // the flip is for an emergency only: a stop the thrusters (FLIGHT.retro, with the drag) cannot make in the room left, by FLIGHT.flipAt
    const need = rpar > 0 ? rpar * rpar / (2 * Math.max(1, room)) : 0, can = F.retro * e.d.accel + F.drag * Math.max(0, rpar);
    if (!fl.brake) fl.brake = over > F.brakeIn * maxV && ahead < capV * 0.98 && need > can * F.flipAt;
    else if (over < -F.brakeOut * maxV || ahead >= capV || rpar < -0.15 * maxV || need < can * 0.8) fl.brake = false;
  }
  if (!fl.brake && !opts.thru && opts.fwd == null && (want < capV * 0.98 || rpar > want)) {
    // the approach: nose first along the track, the speed shed and the drift taken out by the thrusters (e.rcx, rcy: up to FLIGHT.retro of the drive), no turning about.
    // The nose is held within FLIGHT.slip of the way she is moving, toward the mark.
    const A = e.d.accel, cap = F.retro * A, va = Math.atan2(rvy, rvx), ua = Math.atan2(uy, ux);
    turnToward(e, rs > F.slipSpeed ? va + clamp(angDiff(va, ua), -F.slip, F.slip) : ua, dt);
    const fb = want < capV && rpar > 0 ? acc * clamp(rpar / Math.max(want, 1), 0, 2) : 0; // the curve's own slowing, fed forward
    let qx = ex * F.kv - ux * fb + F.drag * e.vx, qy = ey * F.kv - uy * fb + F.drag * e.vy; // (the drag of coasting does some of it)
    const ca = Math.cos(e.ang), sa = Math.sin(e.ang);
    e.thrust = clamp((qx * ca + qy * sa) / A, 0, 1);
    qx -= ca * A * e.thrust; qy -= sa * A * e.thrust; const m = Math.hypot(qx, qy); if (m > cap) { qx *= cap / m; qy *= cap / m; }
    e.rcx = qx; e.rcy = qy; return d;
  }
  let ax, ay; // where the nose should be: along the velocity wanted, leaning into whatever error there is
  if (fl.brake) { const par = Math.min(want - rpar, 0) - F.bias * maxV; ax = ux * par + uy * rperp; ay = uy * par - ux * rperp; }
  else if (opts.fwd != null) { ax = ex + Math.cos(opts.fwd) * F.bias * maxV; ay = ey + Math.sin(opts.fwd) * F.bias * maxV; }
  else { const gp = rvx * gx + rvy * gy, par = Math.max(want - gp, -0.5 * F.bias * maxV) + F.bias * maxV, q0 = rvy * gx - rvx * gy, ql = par * F.lead, gq = cruising ? clamp(q0, -ql, ql) : q0; ax = gx * par + gy * gq; ay = gy * par - gx * gq; } // (cruising, the nose leads the course by at most atan(FLIGHT.lead): a bank, not a swing past it and back)
  const hd = Math.atan2(ay, ax);
  turnToward(e, hd, dt);
  const err = Math.abs(angDiff(e.ang, hd)), align = 1 - clamp((err - F.alignFull) / (F.alignNone - F.alignFull), 0, 1);
  const ca = Math.cos(e.ang), sa = Math.sin(e.ang), a = e.d.accel, sp = Math.hypot(e.vx, e.vy);
  const c = Math.max(0, F.drag * (e.vx * ca + e.vy * sa) / a); // the throttle that holds this speed against the drag of coasting
  let ff = c / (1 + c);
  if (fl.brake) { const need = want < capV ? (want - curve(Math.max(0, room - Math.max(0, rpar) * dt))) / dt : 0; ff = clamp((need - F.drag * sp) / Math.max(1, a - F.drag * sp), 0, 1); }
  e.thrust = clamp(ff + (ex * ca + ey * sa) / (F.band * maxV), 0, 1) * align;
  return d;
}
// Ask for a heading. Nothing turns here: moveShip turns the ship, with angular inertia (e.av, rad/s), so every ship swings into a
// turn and out of it and none can snap round. `rate` scales the turn rate allowed. A heading that moves a little each tick is a
// target being tracked, and its rate (e.aimW) is led; one that jumps is a new order.
function turnToward(e, ang, dt, rate = 1) {
  if (!e.aimOn) { const j = e.aimHad ? angDiff(e.aimAng, ang) : 9; e.aimW = Math.abs(j) < FLIGHT.aimJump ? (e.aimW || 0) * 0.6 + 0.4 * j / dt : 0; }
  e.aimAng = ang; e.aimOn = 1; e.aimK = (e.burst && !e.hot ? 1.3 : 1) * rate;
}
// The formation's course: its leader's, swung round no faster than FLIGHT.slotTurn, so that a leader's turn (or its flip to brake)
// does not throw the slots about. Kept in e.ai.formA.
function slotCourse(e, L, dt) {
  const ai = e.ai, sp = Math.hypot(L.vx, L.vy);
  if (ai.formL !== L || ai.formA == null) { ai.formL = L; ai.formA = sp > FLIGHT.slotSpeed ? Math.atan2(L.vy, L.vx) : L.ang; }
  else if (sp > FLIGHT.slotSpeed) ai.formA += clamp(angDiff(ai.formA, Math.atan2(L.vy, L.vx)), -FLIGHT.slotTurn * dt, FLIGHT.slotTurn * dt);
  return ai.formA;
}
function moveShip(e, dt) {
  if (e.burst && (e.hot || e.limp)) e.burst = 0; // the afterburner has overheated, or the drive is hurt
  const a = e.d.accel * (e.burst ? 2 : 1) * (e.limp ? COMBAT.limpSpeed : 1), maxV = e.d.speed * (e.burst ? 1.8 : 1) * (e.limp ? COMBAT.limpSpeed : 1);
  if (e.disabled || e.ionEng) e.thrust = 0;
  { // attitude: the turn rate (e.av) is brought toward what the order needs at the hull's turn acceleration (its turn rate over spinT),
    // and a turn onto a heading plans its stop: full rate, then braking along a square-root curve that ends in a straight line, so it arrives without overshoot.
    // The order is a heading (turnToward: e.aimAng), or from the manual helm a rate (e.spin, -1..1, quicker: e.helm).
    const F = FLIGHT, ion = e.ionEng ? 0.3 : 1, A = e.d.turn / spinT(e) * (e.helm ? (e.spin ? 1 : F.helmStop) / F.helmSpin : 1) * (e.disabled ? F.hulkSpin : 1);
    let w = 0;
    if (e.disabled) w = 0;
    else if (e.spin) w = e.spin * e.d.turn * ion;
    else if (e.aimOn) {
      const W = e.d.turn * (e.aimK || 1) * ion, off = angDiff(e.ang, e.aimAng), m = Math.abs(off), Ab = A * F.turnBrake, k = F.turnSettle * Math.sqrt(A), m1 = Ab / (k * k);
      w = clamp((e.aimW || 0) + Math.sign(off) * (m <= m1 ? k * m : Math.sqrt(2 * Ab * (m - m1 / 2))), -W, W);
    }
    const av = (e.av || 0) + clamp(w - (e.av || 0), -A * dt, A * dt);
    e.ang += av * dt; e.av = av; e.aimHad = e.aimOn && !e.spin ? 1 : 0; e.aimOn = 0; e.spin = 0; e.helm = 0;
  }
  // the drive comes up and cuts over a moment (FLIGHT.thrUp, thrDown); e.thrust is left holding what it is actually giving
  { const was = e.thr == null ? e.thrust : e.thr; e.thrust = e.thr = was + clamp(e.thrust - was, -dt / FLIGHT.thrDown, dt / FLIGHT.thrUp); }
  e.vx += Math.cos(e.ang) * a * e.thrust * dt; e.vy += Math.sin(e.ang) * a * e.thrust * dt;
  if (e.rcx || e.rcy) { if (!e.disabled && !e.ionEng) { e.vx += e.rcx * dt; e.vy += e.rcy * dt; } e.rcx = e.rcy = 0; } // the manoeuvring thrusters (steerTo's approach), one tick at a time
  const sp = Math.hypot(e.vx, e.vy);
  if (sp > maxV) { const k = maxV / sp; e.vx *= Math.pow(k, Math.min(1, dt * 6)); e.vy *= Math.pow(k, Math.min(1, dt * 6)); }
  if (e.thrust < 1) { const dmp = Math.exp(-FLIGHT.drag * dt * (1 - e.thrust)); e.vx *= dmp; e.vy *= dmp; } // coasting drags; a part-open throttle drags for the part that is shut
  e.x += e.vx * dt; e.y += e.vy * dt;
  if (ROCKS_NOW && ROCKS_NOW.length) rockShip(e, dt); // asteroid fields: steered round, slid along, never through
  if (e.flash > 0) e.flash -= dt;
}

// ---------------------------------------------------------------- sides
// Who shoots whom. The player's side is the flagship, its escorts and any convoy in its care.
const isMine = (S, e) => e === S.ship || !!e.escort || !!e.convoy || !!e.mine; // (e.mine: the flagship's drones)
export const pirFriend = S => S.rep.pir >= WORLD.pirFriend;
function hostileToPlayer(S, o) {
  if (o.yielded || o.captured || o.stricken || o.feign) return false;
  if (S.hail && S.hail.pack && S.hail.pack.includes(o)) return false; // guns stay cold while the demand stands
  if (o.hostileP) return true;
  if (o.team === 'pirate') return !o.truce && !pirFriend(S);
  return !!o.law && S.rep[o.gov] <= -60; // an outlaw is fair game for that government's warships, and for the independents' militia
}
export function hostile(S, a, b) {
  if (a === b) return false;
  const ma = isMine(S, a), mb = isMine(S, b);
  if (ma || mb) return ma && mb ? false : hostileToPlayer(S, ma ? b : a);
  if (a.feud === b || b.feud === a) return true; // a stray shot, and now it is personal
  const pa = a.team === 'pirate', pb = b.team === 'pirate';
  if (pa || pb) return pa !== pb && !a.stricken && !b.stricken && !a.captured && !b.captured && !a.yielded && !b.yielded && !a.feign && !b.feign;
  return warHostile(S, a, b); // warships of rival powers
}
const shipName = e => tidyText(e.name || (e.rank || '') + SHIPS[e.type].name);
const helmOn = S => !!S.manual && S.mode === 'space';

// `raw` (tests, and set pieces that have done their own sums) skips the pace and the stern bonus.
function damage(S, tgt, amount, shieldBonus = 1, from = null, at = null, raw = false) {
  if (tgt.dead || tgt.yielded || tgt.captured || (tgt === S.ship && S.mode !== 'space')) return;
  const mine = !!from && isMine(S, from);
  // (NPC gunnery is eased off against small ships, so the first hulls are no more dangerous to fly than they were)
  if (!raw) amount *= COMBAT.pace * (from && from.npc ? 1 + (COMBAT.npcGun - 1) * clamp((tgt.hullMax + tgt.shieldMax - COMBAT.greenHp[0]) / (COMBAT.greenHp[1] - COMBAT.greenHp[0]), 0, 1) : 1);
  if (!raw) amount *= from && nowPower(from) > COMBAT.overkill * nowPower(tgt) ? Math.max(1, tough(tgt) * 1.6) : tough(tgt);
  // the same paper ratio is the same fight in every hull (COMBAT.even, measured: tests/fights.mjs curve), and a crew has its day (e.form)
  if (!raw && from && from.npc && tgt === S.ship) amount *= evenK(S);
  if (!raw && from && from.form) amount *= from.form; if (!raw && tgt.form) amount /= tgt.form;
  if (!raw) amount = speciesDmg(S, tgt, from, amount);
  if (helmOn(S)) { const hk = hasNode(S, 'captainsHand') ? 2 : 1, he = S.helmEdge || (S.helmEdge = { on: true, dmg: WORLD.helmDmg, evade: WORLD.helmEvade, dealt: 0, spared: 0 }); if (from === S.ship) { he.dealt += amount * WORLD.helmDmg * hk; amount *= 1 + WORLD.helmDmg * hk; } if (tgt === S.ship) { he.spared += amount * WORLD.helmEvade * hk; amount *= 1 - Math.min(0.8, WORLD.helmEvade * hk); } }
  else if (hasNode(S, 'trustedHand')) { if (from === S.ship) amount *= 1 + WORLD.helmDmg * BOOK.nodes.trustedHand.k; if (tgt === S.ship) amount *= 1 - WORLD.helmEvade * BOOK.nodes.trustedHand.k; }
  if (from === S.ship) { tgt.lastW = (at && at.w) || S.ship._w || tgt.lastW; if (!raw) { if (S.ship.d.cold && S.fight && S.t - S.fight.t0 < 3) amount *= S.ship.d.cold; if (KILL_ORDER[tgt.cls] && hasNode(S, 'killOrder')) amount *= BOOK.nodes.killOrder.k; } } // round ten
  if (!raw && S.fight && (tgt === S.ship || tgt.serious || tgt.escort)) amount *= COMBAT.seriousTough;
  if (tgt === S.ship && S.t < (tgt.spareT || 0)) return; // struck colours: nobody fires on a beaten ship for a moment
  if (from && from.firstBlood && tgt === S.ship && !raw) amount = firstBloodDmg(S, amount); // round fourteen: the first real fight hurts, and is survived
  // a shot that comes in from astern finds the drive, not the armour
  let rear = false;
  if (from && from !== tgt && !raw) { const dir = at && at.vx != null ? Math.atan2(at.vy, at.vx) : Math.atan2(tgt.y - from.y, tgt.x - from.x); if (Math.abs(angDiff(tgt.ang, dir)) < COMBAT.rearArc) { rear = true; amount *= COMBAT.rear; } }
  if (mine && S.hail && S.hail.pack && S.hail.pack.includes(tgt)) resolveHail(S, 'fight', true);
  if (from && !mine && from !== tgt && isMine(S, tgt)) from.hitUsT = S.t;
  if (mine) { tgt.pdmg = (tgt.pdmg || 0) + amount; if (!tgt.provoked && !isMine(S, tgt)) provoke(S, tgt); }
  tgt.flash = 0.18; tgt.lastHitT = S.t; if (from) tgt.lastHit = from;
  if (from && from !== tgt) { assistNote(S, tgt, from, mine); if (tgt.species === 'jelly' && tgt !== S.ship && tgt.shield > 0 && S.t > (tgt.shockT || 0) && (from.x - tgt.x) ** 2 + (from.y - tgt.y) ** 2 < 260 * 260) shock(S, tgt, from, 0.8); }
  if (tgt.ai && tgt.ai.playDead) { tgt.ai.playDead = Math.min(tgt.ai.playDead, S.t); }
  if (tgt.shield > 0) {
    const eff = amount * shieldBonus;
    if (tgt.shield >= eff) { tgt.shield -= eff; S.fx.push({ type: 'shield', x: tgt.x, y: tgt.y, e: tgt, hx: at ? at.x : tgt.x, hy: at ? at.y : tgt.y }); return; }
    amount = (eff - tgt.shield) / shieldBonus; tgt.shield = 0;
    tgt.breakT = S.t + COMBAT.breakT; S.fx.push({ type: 'shieldbreak', e: tgt, x: tgt.x, y: tgt.y, own: tgt === S.ship }); fightWhy(S, tgt, 'shieldbreak');
  }
  tgt.hull -= amount;
  if (tgt === S.ship && tgt.hull <= 0 && S.mode === 'space' && S.duel) { const r = S.ents.find(e => e.duel && !e.dead); tgt.hull = Math.max(1, tgt.hullMax * 0.05); if (r) return duelOver(S, r, false); }
  // the flagship beaten to nothing usually strikes rather than dies
  if (tgt === S.ship && tgt.hull <= 0 && S.mode === 'space' && !S.duel && Math.random() >= (S.t - (S.beatenT ?? -1e9) < 90 ? COMBAT.finishChance : COMBAT.deathChance)) return beaten(S, from);
  // ion fire on a bare hull gets into the systems: engines or weapons drop out for a moment
  if (shieldBonus > 1 && tgt.hull > 0 && S.t > (tgt.ionImmuneT || 0)) {
    tgt.ionC = (tgt.ionC || 0) + amount / tgt.hullMax;
    if (tgt.ionC >= COMBAT.ionNeed) { tgt.ionC = 0; tgt.ionT = S.t + COMBAT.ionT; tgt.ionImmuneT = S.t + COMBAT.ionT + COMBAT.ionImmune; tgt.ionSys = Math.random() < 0.5 ? 'engines' : 'weapons'; fightWhy(S, tgt, 'ion');
      if (tgt === S.ship && tgt.ionSys === 'engines' && (S.ap.flee || S.ap.phase === 'jumping') && !S.manual) corner(S, 'ion'); S.fx.push({ type: 'ion', e: tgt, sys: tgt.ionSys, t: COMBAT.ionT, x: tgt.x, y: tgt.y, own: tgt === S.ship }); }
  }
  S.fx.push({ type: 'hit', x: tgt.x, y: tgt.y, own: tgt === S.ship, target: tgt, hx: at ? at.x : tgt.x, hy: at ? at.y : tgt.y, rear });
  if (tgt.duel && tgt.hull < tgt.hullMax * WORLD.rivalYield) { tgt.hull = Math.max(tgt.hull, 1); return duelOver(S, tgt, true); }
  if (tgt === S.ship && S.duel && tgt.hull < tgt.hullMax * WORLD.rivalYield && tgt.hull > 0) { const r = S.ents.find(e => e.duel); if (r && from === r) return duelOver(S, r, false); }
  if (!isMine(S, tgt) && !tgt.disabled && tgt.hull < tgt.hullMax * 0.14 && tgt.hull > 0 && S.ship.d.board && !tgt.rival && !tgt.drone && !tgt.titan && (tgt.team === 'pirate' || mine)) {
    tgt.disabled = true; tgt.hull = Math.max(tgt.hull, 1);
    tell(S, 'log.disabled', { name: THE(shipName(tgt)) }, `${shipName(tgt)} is disabled — boarding.`, 'combat');
    S.fx.push({ type: 'disabled', x: tgt.x, y: tgt.y, target: tgt });
  }
  // a merchant beaten down by pirates is left a drifting hulk, not a cloud
  if (!tgt.disabled && tgt.hull > 0 && tgt.hull < tgt.hullMax * 0.2 && tgt.role === 'trader' && !isMine(S, tgt) && from && from.team === 'pirate' && !tgt.distress && !tgt.stricken && !tgt.rescue && !tgt.friend) {
    tgt.disabled = true; tgt.hulk = true; tgt.adrift = 0; S.fx.push({ type: 'disabled', x: tgt.x, y: tgt.y, target: tgt }); emg(S, 'merchant-hulked');
  }
  // a crippled pirate with more greed than nerve may strike its colours
  if (mine && tgt.team === 'pirate' && tgt.hull > 0 && !tgt.disabled && tgt.hull < tgt.hullMax * 0.3 && !tgt.offered && !tgt.mission && !tgt.nem && !tgt.forDistress && !tgt.forBoss && S.mode === 'space') {
    tgt.offered = true;
    if (!S.hail && S.t > (S.hailCd || 0) && tgt.pilot && tgt.quirk !== 'fanatic' && Math.random() < COMBAT.surrenderChance * (0.5 + tgt.pilot.cow + tgt.pilot.greed * 0.5)) surrenderHail(S, tgt);
  }
  // the Sirren disable; they do not destroy: what they beat is left a hulk, for the nest
  if (tgt.hull <= 0 && from && from.species === 'crust' && from.doc8 && from.team === 'pirate' && tgt !== S.ship && !isMine(S, tgt) && !tgt.drone && !tgt.mission && !tgt.disabled && !tgt.rival && tgt.team !== 'pirate' && !tgt.titan && Math.random() < SPECIES_DOCTRINE.crust.hulk) { tgt.hull = Math.max(1, tgt.hullMax * 0.04); tgt.shield = 0; tgt.disabled = true; tgt.hulk = true; tgt.adrift = 0; S.fx.push({ type: 'disabled', x: tgt.x, y: tgt.y, target: tgt, by: from }); emg(S, 'sp-crust-kill', 5); return; }
  if (tgt.hull <= 0 && from && from.species === 'avian' && from.doc8 && tgt !== S.ship && !tgt.escort && !tgt.convoy && !tgt.drone && !tgt.mission && !tgt.disabled && !tgt.rival && !tgt.titan) { tgt.hull = Math.max(1, tgt.hullMax * 0.04); tgt.shield = 0; tgt.disabled = true; tgt.hulk = true; tgt.adrift = 0; S.fx.push({ type: 'disabled', x: tgt.x, y: tgt.y, target: tgt, by: from }); emg(S, 'sp-avian-disable', 5); return; }
  if (tgt.hull <= 0) killShip(S, tgt, from);
}
// Firing on someone who was not an enemy makes them one, and their government hears of it.
function provoke(S, o) {
  o.provoked = true;
  if (o.feign) { o.ai.playDead = S.t; return; } // not as dead as she looked
  if (hostileToPlayer(S, o) && !o.truce) return;
  if (o.team === 'pirate') { o.truce = false; o.hostileP = true; repAdd(S, 'pir', -6); for (const e of S.ents) if (e.team === 'pirate') { e.truce = false; e.hostileP = true; } return; }
  o.hostileP = true;
  const gov = o.gov || 'none';
  S.record.crimes++;
  repAdd(S, gov, WORLD.repAttack); kinRep(S, o, WORLD.repAttack * RELATIONS.kin, gov);
  if (o.role === 'trader') repAdd(S, 'pir', 1.5);
  for (const e of S.ents) if (e.law && e.gov === gov && !e.dead) e.hostileP = true; // the patrol saw that
  logMsg(S, `You have fired on ${o.role === 'trader' ? 'a merchant' : `${aAn(GOVS[gov].adj)} ${GOVS[gov].adj} ship`}. ${GOVS[gov].name} will remember.`, 'rep');
}
// what the crews that meant it were worth (S.stats.dreadKills / dreadPay / seriousPay: kills, plunder and prizes)
function crewPay(S, tgt, b) { if (tgt.dread) { S.stats.dreadKills = (S.stats.dreadKills || 0) + 1; S.stats.dreadPay = (S.stats.dreadPay || 0) + b; } else if (tgt.serious) S.stats.seriousPay = (S.stats.seriousPay || 0) + b; }
// round fourteen: a warrant pays for the work done on it. Her own kill (or an escort's, a drone's, her mines') pays in full; a real
// assist (ECON.assistMin of the target's hull and shield dealt by her side) pays a share; somebody else's kill pays her nothing.
function bountyCredit(S, tgt, from) {
  if (from && isMine(S, from)) return 1;
  const f = (tgt.pdmg || 0) / Math.max(1, tgt.hullMax + tgt.shieldMax);
  if (!from && f >= 0.5) return 1;
  return f >= ECON.assistMin ? clamp(ECON.assistBase + f, ECON.assistBase, ECON.assistMax) : 0;
}
function bountyPaid(S, tgt, credit = 1, from = null) {
  const m = tgt.mission; if (!m || m.dead) return;
  m.dead = true;
  if (!(credit > 0)) { // another ship made the kill: the warrant is closed and its money goes to them
    S.missions = S.missions.filter(x => x !== m); S.stats.bountiesLost = (S.stats.bountiesLost || 0) + 1; S.fx.push({ type: 'job', what: 'failed', mission: m.id, taken: true });
    const by = from && from.gov && GOVS[from.gov] ? `${cap(aAn(GOVS[from.gov].adj))} ${GOVS[from.gov].adj} ship` : 'Another ship';
    tell(S, 'log.bounty.taken', { name: m.bossName || m.title.replace('Bounty: ', ''), by }, `${by} took ${m.bossName || m.title.replace('Bounty: ', '')} before we did. The warrant is closed, and the money is theirs.`, 'mission');
    return;
  }
  const pay = Math.round(m.pay * tradeMult(S) * jobBonus(S, m) * Math.min(1, credit));
  earn(S, pay, 'bounty'); S.stats.jobs++;
  if (credit < 1) tell(S, 'log.bounty.share', { title: m.title, amount: pay, pct: Math.round(credit * 100) }, `${m.title}: another ship made the kill. Our share for the work, ${Math.round(credit * 100)}%: ${fmt(pay)}.`, 'mission');
  else logMsg(S, `${m.title} complete — ${fmt(pay)}.`, 'mission');
  completeMission(S, m);
}
function killShip(S, tgt, from) {
  if (tgt.speaker && tgt.team === 'pirate' && tgt.name && !tgt.escort) (S.gone || (S.gone = {}))[tgt.speaker.id] = true; // a named pirate killed stays gone for this galaxy
  tgt.dead = true; tgt.hull = 0;
  S.fx.push({ type: 'explode', x: tgt.x, y: tgt.y, size: SHIPS[tgt.type].len, vx: tgt.vx, vy: tgt.vy, target: tgt });
  if (tgt.drone) return droneLost(S, tgt, from);
  if (tgt.titan) return titanFelled(S, tgt, from); // round twelve
  if (tgt.tow) releaseTow(S, tgt, 'rescued'); if (tgt.salvage && tgt !== S.ship) { dropPod(S, tgt, tgt.salvage, 'pir'); tgt.salvage = 0; } assistDone(S, tgt);
  if (tgt === S.ship) { if (from && from.nem) { from.nem.kills++; from.nem.nextT = S.t + 900; saga(S, 'nemesis-kill', { name: from.nem.name, ship: SHIPS[tgt.type].name }); } return; }
  if (tgt.escort) { fightWhy(S, S.ship, 'wingman'); return loseEscort(S, tgt); }
  if (tgt.convoy) return convoyLoss(S, tgt);
  if (hostileToPlayer(S, tgt)) fightWhy(S, tgt, 'kill');
  // plunder goes overboard with the ship that was carrying it
  if (tgt.loot) { dropPod(S, tgt, tgt.loot, tgt.lootFrom && tgt.lootFrom.gov, tgt.lootHold); tgt.loot = 0; tgt.lootHold = null; }
  { const v = wreckSpill(S, tgt); tgt.spiltV = v || 0; }
  if (from && from.escort && tgt.team === 'pirate') escortKill(S, from.escort);
  if (tgt.team === 'pirate' && from && from.law && !isMine(S, from) && tgt.target && tgt.target.cried && !tgt.target.dead && emg(S, 'patrol-rescue', 30) && S.mode === 'space') saga(S, 'patrol-rescue', { gov: GOVS[from.gov] ? GOVS[from.gov].short : 'militia' });
  // a pirate we hit, or one that was after us when the patrol got it: the bounty office pays the ship it was hunting
  const credit = bountyCredit(S, tgt, from), mine = tgt.team === 'pirate' ? credit > 0 : tgt.pdmg > 0, sys = sysOf(S);
  if (tgt.team === 'pirate') {
    if (mine) {
      const b = Math.round(tgt.bounty * eventBounty(S) * credit); if (credit < 1) S.stats.assistPaid = (S.stats.assistPaid || 0) + 1;
      S.stats.kills++; earn(S, b, 'bounty');
      xpGain(S, RANK.killSecs * Math.sqrt(tgt.tier || 1) * ((PIRATE_CLASS[tgt.cls] && PIRATE_CLASS[tgt.cls].power) || 1), 'kill'); armKill(S, tgt, from); if (S.ship.d.salvage) earn(S, Math.round(b * S.ship.d.salvage), 'salvage'); if ((tgt.name || tgt.nem) && hasNode(S, 'markedPrey')) earn(S, Math.round(b * (BOOK.nodes.markedPrey.k - 1)), 'bounty'); if (tgt.ai && (tgt.ai.broken || tgt.ai.leave) && hasNode(S, 'pursuit')) earn(S, Math.round(b * (BOOK.nodes.pursuit.k - 1)), 'bounty'); if (loved(S, 'tol') && (sysOf(S).gov === 'tol' || tgt.species === 'crust')) { earn(S, Math.round(b * RENOWN.salvage * loved(S, 'tol')), 'salvage'); rAct(S, 'salvage', tgt, { people: 'crust', gov: 'tol' }); } // round ten
      { const k = (tgt.dread ? 'dread' : tgt.serious ? 'serious' : 'quick') + (tgt.packW ? '-crew' : '-solo'), m = S.stats.bountyBy || (S.stats.bountyBy = {}), r = m[k] || (m[k] = { n: 0, sum: 0 }); r.n++; r.sum += b; } // (S.stats.bountyBy: what each kind of kill has paid)
      crewPay(S, tgt, b);
      tell(S, S.stats.kills % 3 === 0 ? 'log.kill' : '', { name: THE(shipName(tgt)), amount: b }, `Destroyed ${shipName(tgt)}. Bounty ${fmt(b)}.`, 'combat');
      killStanding(S, tgt);
      if (tgt.nem) nemesisRisenDead(S, tgt);
      if (tgt.nem) { const extra = Math.round(b * (COMBAT.nemesisBounty - 1)); earn(S, extra, 'bounty'); S.nemeses = (S.nemeses || []).filter(n => n !== tgt.nem); emg(S, 'nemesis-dead'); saga(S, 'nemesis-dead', { name: tgt.nem.name }); }
      if (tgt.ai.feintSaga) saga(S, 'feint', { name: tgt.name || THE(shipName(tgt)) });
      if (tgt.name || (tgt.vet || 1) >= 1.4) callout(S, tgt, 'lastwords', { lore: 'combat.lastwords', name: THE(shipName(tgt)) });
      havenDefence(S, tgt);
    }
    else if (tgt.bounty && S.mode === 'space' && !tgt.mission && tgt.target && isMine(S, tgt.target) && dist(S.ship, tgt) < ECON.spotterNear) {
      // somebody else's kill of a pirate that was on us, close by: the bounty office pays a spotter's share (round fourteen: never from across the system, never on a warrant)
      const b = Math.round(tgt.bounty * ECON.spotter); earn(S, b, 'bounty'); S.stats.spotterPaid = (S.stats.spotterPaid || 0) + 1;
      logMsg(S, `${from && from.gov && GOVS[from.gov] ? `${cap(aAn(GOVS[from.gov].adj))} ${GOVS[from.gov].adj} ship` : 'Someone'} destroyed ${shipName(tgt)}. Spotter's share ${fmt(b)}.`, 'combat');
    }
    if (tgt.mission) bountyPaid(S, tgt, credit, from);
    return;
  }
  if (tgt.mission) bountyPaid(S, tgt, credit, from);
  if (!mine) return;
  // a lawful ship, and we did it
  const gov = tgt.gov || 'none';
  S.stats.kills++; S.record.crimes++;
  if (tgt.role === 'trader') { S.record.tradersKilled++; repAdd(S, gov, WORLD.repKillTrader); kinRep(S, tgt, WORLD.repKillTrader * RELATIONS.kin, gov); robbed(S, tgt, 'kill', tgt.spiltV || 0); const loot = Math.round(tgt.spiltV || 0); tell(S, 'log.piracy', { name: THE(shipName(tgt)), amount: loot }, `Destroyed the ${shipName(tgt)}. Her cargo is worth ${fmt(loot)}; her flag will not forget.`, 'combat'); }
  else if (tgt.sidedFoe) { const b = tgt.bounty || 0; if (b) earn(S, b, 'bounty'); logMsg(S, `Destroyed ${shipName(tgt)} for our allies: ${fmt(b)}.`, 'combat'); }
  else if (tgt.hunter) { const b = tgt.bounty || 0; if (b) earn(S, b, 'bounty'); logMsg(S, `Destroyed the bounty hunter ${shipName(tgt)}${b ? `. There was ${fmt(b)} aboard` : ''}.`, 'combat'); emg(S, 'hunter-dead'); saga(S, 'hunter-dead', { name: shipName(tgt) }); }
  else if (tgt.siege || tgt.duel || tgt.mission) logMsg(S, `Destroyed ${shipName(tgt)}.`, 'combat');
  else { S.record.lawKilled++; repAdd(S, gov, WORLD.repKillLaw); kinRep(S, tgt, WORLD.repKillLaw * RELATIONS.kin, gov); repAdd(S, 'pir', 2); for (const g of LAW_GOVS) if (g !== gov) { if (atWar(S, g, gov)) repAdd(S, g, 3); else if (alliedTo(S, g, gov)) repAdd(S, g, WORLD.repKillLaw * RELATIONS.allyKill); } tell(S, 'log.enemy', { name: THE(shipName(tgt)), gov }, `Destroyed ${shipName(tgt)}. ${GOVS[gov].name} names you an enemy.`, 'combat'); }
  if (tgt.cap) capitalFelled(S, tgt); // round twelve
}
// A pirate killed: the local government thinks better of us, the pirates worse, and any merchant
// it was chasing says thanks.
function killStanding(S, tgt) {
  const sys = sysOf(S), w = Math.sqrt(tgt.tier || 1);
  if (LAW_GOVS.includes(sys.gov)) repAdd(S, sys.gov, WORLD.repKill * w * nodeK(S, 'privateer', 1)); else for (const g of LAW_GOVS) repAdd(S, g, WORLD.repKill * w * 0.25);
  if (S.rep.pir > -100) S.rep.pir = Math.max(-100, S.rep.pir - (pirFriend(S) ? 6 : 0.25));
  const v = tgt.target;
  // whoever that pirate was on has something to say about it once the shooting stops (hail kind `thanks`: thanksTick)
  if (v && !v.dead && !v.disabled && !isMine(S, v) && !hostileToPlayer(S, v) && !v.thanked && (v.role === 'trader' || v.law) && S.t - (v.lastHitT || -99) < 20 && S.mode === 'space') {
    v.thanked = true; const hurt = 1 - (v.hull + v.shield) / Math.max(1, v.hullMax + v.shieldMax);
    if (hurt >= COMBAT.thanks.hurt && !S.thanksQ && S.t > (S.thanksT || 0)) S.thanksQ = { id: v.id, t: S.t + COMBAT.thanks.delay, hurt, foe: shipName(tgt), bounty: tgt.bounty || 0 };
    else if (v.role === 'trader') thanksQuiet(S, v);
  }
  const ev = S.events.find(x => x.kind === 'blockade' && x.sys === S.sysId);
  if (ev && --ev.left <= 0) { ev.until = S.t; tell(S, 'log.blockade.broken', { planet: planetById(S, ev.planet).name }, `The blockade of ${planetById(S, ev.planet).name} is broken.`, 'event'); }
}
// Escorts make their own names: S.fleet[i].kills, and an epithet at five.
function escortKill(S, rec) {
  rec.kills = (rec.kills || 0) + 1;
  if (rec.kills === 5 && !rec.epithet) {
    rec.epithet = EPITHETS[(S.rng() * EPITHETS.length) | 0]; const was = rec.name; rec.name = `${rec.name} "${rec.epithet.replace(/^the /, '')}"`;
    for (const e of S.ents) if (e.escort === rec) { e.name = rec.name; callout(S, e, 'escortkill', { name: rec.name }, true); }
    emg(S, 'escort-ace'); saga(S, 'escort-ace', { name: was, kills: rec.kills, epithet: rec.epithet });
  } else for (const e of S.ents) if (e.escort === rec) callout(S, e, 'escortkill', { name: rec.name });
}
const eventBounty = S => S.events.some(x => x.kind === 'blockade' && x.sys === S.sysId) ? EVENTS.blockade.bounty : (hasTrait(S, 'lawless') ? 1.12 : 1);

// At the helm the trigger fires even with nothing lined up: each forward gun that did not fire at a target this tick fires
// straight off the nose. (A player once pressed it and nothing happened: guns only fired at a ship in range and in the arc.)
// Seekers still need a lock. Shots from our ship pass over bystanders and hit only the hostile (stepShots).
function freeFire(S, e, dt, ticked) {
  const d = e.d; if (ionOut(S, e, 'weapons')) return;
  const len = SHIPS[e.type].len, side = e.ang + Math.PI / 2;
  for (let i = 0; i < d.weapons.length; i++) {
    const k = d.weapons[i], o = OUTFITS[k]; if (!o) continue;
    if (!ticked) e.cd[i] -= dt; if (e.cd[i] > 0) continue;
    if (o.shot === 'missile' || o.shot === 'torpedo' || o.shot === 'mine') continue;
    if (o.ammoMax && (e.ammo[k] || 0) <= 0) continue;
    if (o.ammoMax) e.ammo[k]--;
    e.cd[i] = o.reload * (0.9 + Math.random() * 0.2);
    const hardpoint = d.weapons.length > 1 ? (i - (d.weapons.length - 1) / 2) * 0.35 * len * 0.18 : 0;
    const mx = e.x + Math.cos(e.ang) * len * 0.35 + Math.cos(side) * hardpoint, my = e.y + Math.sin(e.ang) * len * 0.35 + Math.sin(side) * hardpoint;
    const dmg = o.dmg * (e.d.dmgMult || 1), ang = e.ang + (Math.random() - 0.5) * 0.04, ca = Math.cos(ang), sa = Math.sin(ang);
    if (o.shot === 'beam') {      // a beam runs to its range, or to the first hostile hull or rock across its line
      let best = null, bd = o.range;
      for (const t of S.ents) { if (t.dead || !hostile(S, e, t)) continue; const rx = t.x - mx, ry = t.y - my, along = rx * ca + ry * sa; if (along <= 0 || along >= bd) continue; const r = Math.max(20, SHIPS[t.type].len * 0.4); if (Math.abs(rx * sa - ry * ca) < r) { best = t; bd = along; } }
      const x2 = mx + ca * bd, y2 = my + sa * bd, rb = rockBlock(mx, my, x2, y2);
      if (rb) { S.fx.push({ type: 'beam', x1: mx, y1: my, x2: rb.x, y2: rb.y, color: o.color, owner: e, w: k, gun: i, blocked: true }); rockHit(S, rb.k, rb.x, rb.y, 'beam', o.color, e); continue; }
      if (best) { e._w = k; damage(S, best, dmg, o.shieldBonus || 1, e); }
      S.fx.push({ type: 'beam', x1: mx, y1: my, x2, y2, color: o.color, owner: e, w: k, gun: i });
    } else S.shots.push({ x: mx, y: my, vx: ca * o.speed + e.vx * 0.6, vy: sa * o.speed + e.vy * 0.6, life: o.range / o.speed + 0.1, dmg, team: e.team, color: o.color, kind: o.shot, bonus: o.shieldBonus || 1, ang, target: null, tgt: null, owner: e, w: k, gun: i });
  }
}
function fireWeapons(S, e, tgt, dt) {
  const d = e.d, rate = dt * (e.rage || 1), out = ionOut(S, e, 'weapons');
  for (let i = 0; i < d.weapons.length; i++) {
    const k = d.weapons[i], o = OUTFITS[k];
    e.cd[i] -= rate; if (e.cd[i] > 0 || !tgt || tgt.dead || out) continue;
    const dd = dist(e, tgt);
    if (dd > o.range) continue;
    const lead = o.speed ? dd / o.speed : 0;
    const ax = tgt.x + tgt.vx * lead, ay = tgt.y + tgt.vy * lead;
    const want = Math.atan2(ay - e.y, ax - e.x);
    const err = Math.abs(angDiff(e.ang, want));
    const len = SHIPS[e.type].len;
    const hardpoint = d.weapons.length > 1 ? (i - (d.weapons.length - 1) / 2) * 0.35 * len * 0.18 : 0;
    const side = e.ang + Math.PI / 2;
    const mx = e.x + Math.cos(e.ang) * len * 0.35 + Math.cos(side) * hardpoint, my = e.y + Math.sin(e.ang) * len * 0.35 + Math.sin(side) * hardpoint;
    if (err > (o.shot === 'missile' ? 0.45 : 0.1 + Math.min(0.15, SHIPS[tgt.type].len / dd))) { if (o.shot === 'missile') e.lockOn = null; continue; }
    if (o.ammoMax && (e.ammo[k] || 0) <= 0) continue;
    // a seeker wants a moment with the target in its arc before the first one goes
    if (o.shot === 'missile' && e.lockOn !== tgt) { if (e.lockTgt !== tgt) { e.lockTgt = tgt; e.lockT = S.t + COMBAT.lockT * (e === S.ship ? nodeK(S, 'tactician', 1) : 1); S.fx.push({ type: 'lock', e, target: tgt, x: tgt.x, y: tgt.y, t: COMBAT.lockT }); } if (S.t < e.lockT) continue; e.lockOn = tgt; }
    if (o.ammoMax) e.ammo[k]--;
    e.cd[i] = o.reload * (0.9 + Math.random() * 0.2);
    const dmg = o.dmg * (e.d.dmgMult || 1);
    const ang = e.ang + (Math.random() - 0.5) * (e.npc && e.pilot ? 2 * (COMBAT.spread[1] - (COMBAT.spread[1] - COMBAT.spread[0]) * e.pilot.skill) : 0.04);
    if (o.shot === 'beam') {
      const rb = rockBlock(mx, my, tgt.x, tgt.y); // asteroid fields: a beam ends on the first rock in its way
      if (rb) { S.fx.push({ type: 'beam', x1: mx, y1: my, x2: rb.x, y2: rb.y, color: o.color, owner: e, w: k, gun: i, blocked: true }); rockHit(S, rb.k, rb.x, rb.y, 'beam', o.color, e); continue; }
      e._w = k; damage(S, tgt, dmg, o.shieldBonus || 1, e);
      S.fx.push({ type: 'beam', x1: mx, y1: my, x2: tgt.x, y2: tgt.y, color: o.color, owner: e, w: k, gun: i });
    } else {
      S.shots.push({ x: mx, y: my, vx: Math.cos(ang) * o.speed + e.vx * 0.6, vy: Math.sin(ang) * o.speed + e.vy * 0.6, life: o.range / o.speed + 0.1, dmg, team: e.team, color: o.color,
        kind: o.shot, bonus: o.shieldBonus || 1, ang, target: o.shot === 'missile' ? tgt : null, tgt, owner: e, w: k, gun: i });
    }
  }
}
// Turrets: every bay that holds one tracks by itself and fires when it bears. Runs for every ship
// every tick, so `bay.ang` is always current for the renderer (it swings back to the bow when idle).
function stepBays(S, e, dt) {
  const bays = e.bays; if (!bays || !e.d.turretDps) return;
  let tgt = null;
  if (!e.disabled && !e.captured && !e.holdFire && !e.yielded && !e.stricken) {
    const t = e.target;
    if (t && !t.dead && !t.disabled && (e === S.ship || hostile(S, e, t)) && dist(e, t) < 1300) tgt = t;
    else {
      e.tscan = (e.tscan || 0) - dt;
      if (e.tscan <= 0) { e.tscan = 0.3 + Math.random() * 0.25; e.ttgt = nearestHostile(S, e, 1200, o => !o.disabled); }
      const u = e.ttgt; if (u && !u.dead && !u.disabled && hostile(S, e, u)) tgt = u;
    }
  }
  const dd = tgt ? dist(e, tgt) : 0, len = SHIPS[e.type].len, n = bays.length, ionOff = ionOut(S, e, 'weapons');
  for (let i = 0; i < n; i++) {
    const b = bays[i], o = b.id && OUTFITS[b.id]; if (!o || o.kind !== 'turret') continue;
    b.cd -= dt * (e.rage || 1);
    // point defence: a flak turret with a missile coming in deals with that first
    if (b.cd <= 0 && (S.missiles > 0 || S.minesN > 0) && (o.pd || (!tgt && S.minesN > 0)) && pd8(S, e, b, o, i, tgt)) continue; // (round eight: missiles, torpedoes and mines)
    if (false) {
      let hit = null;
      for (const s of S.shots) if (s.kind === 'missile' && s.life > 0 && s.target && (s.target === e || (isMine(S, e) && isMine(S, s.target))) && (s.x - e.x) ** 2 + (s.y - e.y) ** 2 < o.range * o.range) { hit = s; break; }
      if (hit) { b.ang = Math.atan2(hit.y - e.y, hit.x - e.x); b.cd = o.reload * 5; hit.life = 0; S.fx.push({ type: 'blast', x: hit.x, y: hit.y, color: o.color, slot: i, owner: e, pd: true }); continue; }
    }
    let want = e.ang, bears = false;
    if (tgt && dd < o.range * 1.2) {
      const lead = o.speed ? dd / o.speed : 0;
      want = Math.atan2(tgt.y + tgt.vy * lead - e.y, tgt.x + tgt.vx * lead - e.x); bears = dd <= o.range;
    }
    const da = angDiff(b.ang, want), mt = o.trn * dt;
    b.ang += clamp(da, -mt, mt);
    if (!bears || b.cd > 0 || Math.abs(da) > mt + 0.1 || ionOff) continue;
    if (o.ammoMax && b.ammo <= 0) continue;
    if (o.shot === 'torpedo' && (SHIPS[tgt.type].len < COMBAT.weapons.torp.minLen || tgt.drone)) continue; // a torpedo is for something big
    if ((o.shot === 'missile' || o.shot === 'torpedo') && b.lock !== tgt) { if (b.lockTgt !== tgt) { b.lockTgt = tgt; b.lockT = S.t + COMBAT.lockT * (e === S.ship ? nodeK(S, 'tactician', 1) : 1); S.fx.push({ type: 'lock', e, target: tgt, x: tgt.x, y: tgt.y, t: COMBAT.lockT, slot: i }); } if (S.t < b.lockT) continue; b.lock = tgt; }
    if (o.ammoMax) b.ammo--;
    b.cd = o.reload * (0.9 + Math.random() * 0.2);
    const along = n > 1 ? (0.5 - i / (n - 1)) * len * 0.55 : 0;
    const mx = e.x + Math.cos(e.ang) * along, my = e.y + Math.sin(e.ang) * along;
    const dmg = (e.npc && o.dmg0 != null ? o.dmg0 : o.dmg) * (e.d.dmgMult || 1) * (tgt.drone && o.pd ? COMBAT.weapons.drone.flak : o.small && SHIPS[tgt.type].len < 100 ? o.small : 1) * (1 + bayK(b));
    if (o.shot === 'beam') {
      const rb = rockBlock(mx, my, tgt.x, tgt.y);
      if (rb) { S.fx.push({ type: 'beam', x1: mx, y1: my, x2: rb.x, y2: rb.y, color: o.color, owner: e, w: b.id, slot: i, blocked: true }); rockHit(S, rb.k, rb.x, rb.y, 'beam', o.color, e); continue; }
      e._w = b.id; damage(S, tgt, dmg, o.shieldBonus || 1, e);
      S.fx.push({ type: 'beam', x1: mx, y1: my, x2: tgt.x, y2: tgt.y, color: o.color, owner: e, w: b.id, slot: i });
    } else {
      S.shots.push({ x: mx, y: my, vx: Math.cos(b.ang) * o.speed + e.vx * 0.6, vy: Math.sin(b.ang) * o.speed + e.vy * 0.6, life: o.range / o.speed + 0.1, dmg, team: e.team, color: o.color,
        kind: o.shot, family: o.shot, hp: o.shot === 'torpedo' ? COMBAT.weapons.torp.hp : 1, bonus: o.shieldBonus || 1, ang: b.ang, target: o.shot === 'missile' || o.shot === 'torpedo' ? tgt : null, tgt, owner: e, w: b.id, slot: i });
      if (o.shot === 'torpedo') emg(S, e === S.ship || isMine(S, e) ? 'w-torp-fired' : 'w-torp-fired-them', 1);
    }
  }
}
function stepShots(S, dt) {
  const pool = S.pool || (S.pool = [S.ship, ...S.ents]); let missiles = 0; const rocks = ROCKS_NOW && ROCKS_NOW.length ? ROCKS_NOW : null;
  for (const s of S.shots) {
    s.life -= dt;
    if (s.kind === 'torpedo') { missiles++; if (s.target && !s.target.dead) { const W = COMBAT.weapons.torp; s.ang += clamp(angDiff(s.ang, Math.atan2(s.target.y - s.y, s.target.x - s.x)), -W.turn * dt, W.turn * dt); const sp = Math.min(Math.hypot(s.vx, s.vy) + W.accel * dt, W.top); s.vx = Math.cos(s.ang) * sp; s.vy = Math.sin(s.ang) * sp; } }
    else if (s.kind === 'missile') {
      missiles++;
      if (s.target && !s.target.dead) {
        const want = Math.atan2(s.target.y - s.y, s.target.x - s.x);
        let d = angDiff(s.ang, want); s.ang += clamp(d, -COMBAT.missileTurn * dt, COMBAT.missileTurn * dt);
        // overshot: a target well off the nose and this close is not coming back into the seeker's eye
        if (Math.abs(d) > 1.35 && (s.target.x - s.x) ** 2 + (s.target.y - s.y) ** 2 < COMBAT.missileLose ** 2) { S.fx.push({ type: 'evaded', e: s.target, x: s.x, y: s.y }); if (s.target === S.ship) emg(S, 'missile-evaded'); s.target = null; }
        const sp = Math.min(Math.hypot(s.vx, s.vy) + 380 * dt, 720);
        s.vx = Math.cos(s.ang) * sp; s.vy = Math.sin(s.ang) * sp;
      }
    }
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (rocks) { const k = rockAt(rocks, s.x, s.y); if (k) { s.life = 0; rockHit(S, k, s.x, s.y, s.kind, s.color, s.owner); continue; } } // asteroid fields: rock stops it
    for (const e of pool) {
      if (e.dead || e === s.owner) continue;
      const r = Math.max(20, SHIPS[e.type].len * 0.4); // (a gnat is 24 long: nothing is too small to hit)
      if ((e.x - s.x) ** 2 + (e.y - s.y) ** 2 >= r * r) continue;
      if (e !== s.tgt && !hostile(S, s.owner, e)) {
        // a stray: mostly it passes over or under a bystander. Now and then it does not, and a warship remembers who fired it.
        if (s.stray === e || e === S.ship || isMine(S, s.owner) || isMine(S, e) || s.owner.team === e.team || e.disabled || e.captured || e.stricken || e.yielded) continue;
        s.stray = e; if (Math.random() > COMBAT.stray) continue;
        if (e.role !== 'trader' && e.d.dps > 0 && !e.feud && !s.owner.dead && !e.ai.broken) { e.feud = s.owner; e.feudT = S.t + 45; e.target = s.owner; callout(S, e, 'stray'); if (emg(S, 'stray-feud', 20) && S.mode === 'space' && dist(e, S.ship) < 2500) saga(S, 'stray-feud', { a: aShip(e), b: aShip(s.owner) }); }
      }
      damage(S, e, s.dmg, s.bonus, s.owner, s); s.life = 0; if (s.kind === 'torpedo') torpBlast(S, s, e);
      S.fx.push({ type: s.kind === 'missile' || s.kind === 'torpedo' ? 'blast' : 'spark', x: s.x, y: s.y, color: s.color });
      break;
    }
  }
  S.missiles = missiles;
  S.shots = S.shots.filter(s => s.life > 0);
}
function nearestHostile(S, e, range, filter) {
  let best = null, bd = range;
  const mine = isMine(S, e), pir = e.team === 'pirate', pool = S.pool || [S.ship, ...S.ents];
  for (const o of pool) {
    if (o.dead || o === e || !hostile(S, e, o) || (o === S.ship && S.mode !== 'space')) continue;
    if (o.disabled && !(e === S.ship && S.ship.d.board)) continue;
    if (filter && !filter(o)) continue;
    let d = dist(e, o);
    // raiders would rather have a merchant than the flagship
    if (pir && e.raid && o === S.ship) d *= 1.6;
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

// Make for the nearest way out of the system and take it.
function leaveSystem(S, e, dt) {
  if (!e.ai.exit) { let b = null, bd = Infinity; for (const l of sysOf(S).links) { const jp = jumpPoint(S, S.sysId, l), d = dist(e, jp); if (d < bd) { bd = d; b = jp; } } e.ai.exit = b || { x: e.x * 3, y: e.y * 3 }; }
  const d = steerTo(e, e.ai.exit.x, e.ai.exit.y, dt, { thru: true }); moveShip(e, dt);
  if (d < 220 || Math.hypot(e.x, e.y) > SYSTEM_RADIUS * 1.5) { e.dead = true; e.silent = true; S.fx.push({ type: 'npcjump', dir: 'out', x: e.x, y: e.y, ang: e.ang, e }, { type: 'depart', kind: 'jump', x: e.x, y: e.y, ang: e.ang, e }); }
}


function aiShip(S, e, dt) {
  e.burst = 0;
  if (e.drone) return droneAI(S, e, dt);
  if (e.titan) return titanAI(S, e, dt); // round twelve
  const ai = e.ai; if (!e.pilot) pilotFor(S, e);
  if (e.disabled) { setIntent(S, e, 'adrift'); moveShip(e, dt); e.adrift = (e.adrift || 0) + dt; if (e.adrift > 150 && !(S.hail && S.hail.ent === e)) { e.dead = true; e.silent = true; if (e.mission) e.mission.hp = 0.05; } return; } // a hulk nobody boards breaks up
  if (e.escort || e.convoy) return escortAI(S, e, dt);
  if (e.fleetCls) fleetStep(S, e, dt); // round twelve: the nation's own way in a fight
  if (S.cans && S.cans.length && canAI(S, e, dt)) return;
  if (doctrineAI(S, e, dt)) return; // round eight: what its people or its class would do instead
  if (e.stricken || e.stranded || e.distress) { e.thrust = 0; moveShip(e, dt); if (e.stranded && (e.adrift = (e.adrift || 0) + dt) > 240 && !(S.hail && S.hail.ent === e)) { e.dead = true; e.silent = true; } return; }
  if (e.yielded || ai.leave) { setIntent(S, e, 'leave'); return leaveSystem(S, e, dt); }
  if (ai.playDead) return feignAI(S, e, dt);
  if (ai.broken) return routAI(S, e, dt);
  if (ai.haul) return haulAI(S, e, dt);
  if (e.feud && (e.feud.dead || S.t > e.feudT)) e.feud = null;
  const q = e.squad;
  if (q && S.t >= q.t && (q.lead === e || q.lead.dead || q.lead.ai.broken || q.lead.disabled)) squadTick(S, q);
  if (e.boss) bossTick(S, e);
  const L = e.lead && !e.lead.dead && !e.lead.ai.broken && !e.lead.disabled ? e.lead : null;
  if (e.team === 'pirate') {
    if (S.hail && S.hail.pack && S.hail.pack.includes(e)) { // guns run out, circling, waiting for an answer
      const t = S.ship, a = Math.atan2(e.y - t.y, e.x - t.x) + 0.5; e.target = null; setIntent(S, e, 'stand-off'); steerTo(e, t.x + Math.cos(a) * 520, t.y + Math.sin(a) * 520, dt, { thru: true, orbit: true }); moveShip(e, dt); return;
    }
    if (ai.lurk) return lurkAI(S, e, dt);
    let tgt = e.target && !e.target.dead && !e.target.disabled && hostile(S, e, e.target) ? e.target : null;
    ai.scanT = (ai.scanT || 0) - dt;
    if (!tgt || ai.scanT <= 0) { ai.scanT = 0.5 + Math.random() * 0.5; tgt = pickTarget(S, e, 3000); }
    e.target = tgt;
    const er = Math.hypot(e.x, e.y);
    if (er > SYSTEM_RADIUS * 1.6 && !e.mission) { e.dead = true; e.silent = true; if (e.pdmg > 0) grudge(S, e); return; } // ran for it, and got away
    if (er > SYSTEM_RADIUS * 1.25 && !(e.hull < e.hullMax * 0.2)) tgt = e.target = null;      // nobody fights out in the dark
    if (!tgt) {
      if (e.truce) return leaveSystem(S, e, dt);
      if (L && dist(e, L) < 3500) return formOn(S, e, L, dt);
      setIntent(S, e, 'prowl'); steerTo(e, 0, 0, dt, { stop: 600 }); moveShip(e, dt); return;
    }
    // a crew far under our strength shadows a healthy ship and waits for friends rather than start something
    if (isMine(S, tgt) && !e.raid && !e.mission && !e.nem && !e.dread && !e.forDistress && !e.forBoss && !ai.lurk && S.mode === 'space' && S.t - (e.lastHitT ?? -99) > 6 && powerOf(S.ship.d) > COMBAT.shyPower && S.ship.hull > S.ship.hullMax * 0.6) {
      const mine = e.squad ? e.squad.m.reduce((a, m) => a + nowPower(m), 0) : nowPower(e);
      if (mine < COMBAT.shy * nowPower(S.ship) * (1 + 0.5 * S.fleet.length)) {
        const sh = S.ship, a = Math.atan2(e.y - sh.y, e.x - sh.x) + 0.25; setIntent(S, e, 'shadow'); e.target = null; e.shy = true; if (!S.fight) e.trash = true;
        steerTo(e, sh.x + Math.cos(a) * 1700, sh.y + Math.sin(a) * 1700, dt, { max: e.d.speed * 0.8, thru: true, orbit: true }); moveShip(e, dt); return;
      }
    }
    e.shy = false;
    // a boss stands off behind its escorts until they are dealt with
    if (e.boss && e.boss.phase === 1) { const d = dist(e, tgt); setIntent(S, e, 'command'); e.ai.R || ranges(e); if (d < FLIGHT.bossIn) ai.backOff = true; else if (d > FLIGHT.bossOut) ai.backOff = false; if (ai.backOff) { turnToward(e, Math.atan2(e.y - tgt.y, e.x - tgt.x), dt); e.thrust = 0.8; } else if (d > 1500) { turnToward(e, Math.atan2(tgt.y - e.y, tgt.x - e.x), dt); e.thrust = 0.6; } else { turnToward(e, Math.atan2(tgt.y - e.y, tgt.x - e.x), dt); e.thrust = 0; } moveShip(e, dt); fireWeapons(S, e, tgt, dt); return; }
    // a raider alongside a merchant that has had enough takes the cargo and goes
    if (e.raid && !e.loot && tgt.role === 'trader' && !tgt.dumped && !isMine(S, tgt) && tgt.hull < tgt.hullMax * 0.6 && dist(e, tgt) < 420) { raidGrab(S, e, tgt); return haulAI(S, e, dt); }
    fly(S, e, tgt, dt);
    return;
  }
  if (e.role !== 'trader') {
    // patrols, militia, raiders, the rival, bounty hunters
    ai.scanT = (ai.scanT || 0) - dt;
    if (ai.scanT <= 0) {
      ai.scanT = 0.35 + Math.random() * 0.3;
      // a friend in trouble brings a patrol from across the system
      const friend = e.war && S.rep[e.gov] >= 25 && S.t - (S.ship.lastHitT || -99) < 6;
      e.target = pickTarget(S, e, e.role === 'defence' || e.role === 'raid' || e.hostileP || e.cavalry || e.feud ? 3200 : friend ? 2800 : L ? 1700 : 1300);
    }
    const t = e.target;
    if (t && !t.dead && !t.disabled && hostile(S, e, t)) { if (e.law && t.target === S.ship && !ai.assisted && S.mode === 'space') { ai.assisted = true; callout(S, e, 'assist', { lore: 'combat.assist', gov: e.gov, ship: SHIPS[S.ship.type].name }); } return fly(S, e, t, dt); }
    e.target = null;
    if (e.rival && !e.duel) { // shadow the flagship until he has said his piece
      if (e.hailed && !(S.hail && S.hail.ent === e)) return leaveSystem(S, e, dt);
      setIntent(S, e, 'shadow'); steerTo(e, S.ship.x, S.ship.y, dt, { stop: 380, tvx: S.ship.vx, tvy: S.ship.vy }); moveShip(e, dt); return;
    }
    if (e.hunter) { if (S.mode !== 'space') return leaveSystem(S, e, dt); setIntent(S, e, 'hunt'); steerTo(e, S.ship.x, S.ship.y, dt, { stop: 300, tvx: S.ship.vx, tvy: S.ship.vy }); moveShip(e, dt); return; }
    if (e.role === 'raid' && (ai.raidT = (ai.raidT || 0) + dt) > 70) return leaveSystem(S, e, dt);
    if (e.role === 'patrol' && !e.scanned && S.hot[e.gov] && S.mode === 'space' && dist(e, S.ship) < 2000) { setIntent(S, e, 'inspect'); steerTo(e, S.ship.x, S.ship.y, dt, { stop: 300, tvx: S.ship.vx, tvy: S.ship.vy }); moveShip(e, dt); return; } // something in that hold wants a closer look
    // a mayday anywhere in the system brings whoever keeps the peace here
    const md = sysOf(S).mayday;
    if (md && e.law && S.t - md.t < 35 && !md.e.dead && !e.cavalry && (e.role === 'patrol' || e.role === 'defence')) { if (!ai.answered || ai.answered !== md) { ai.answered = md; callout(S, e, 'respond'); emg(S, 'mayday-answered', 20); } setIntent(S, e, 'respond'); if (e.canBoost || dist(e, md.e) > 1500) e.burst = 1; steerTo(e, md.e.x, md.e.y, dt, { stop: 350 }); moveShip(e, dt); return; }
    if (L && dist(e, L) < 4000) return formOn(S, e, L, dt);
  } else if (S.t - (e.lastHitT ?? -99) < 14) {
    // a merchant under fire runs for the nearest port or jump point
    if (!ai.haven) {
      let b = null, bd = Infinity;
      for (const p of sysOf(S).planets) if (p.inhabited) { const d = dist(e, p); if (d < bd) { bd = d; b = p; } }
      for (const l of sysOf(S).links) { const jp = jumpPoint(S, S.sysId, l), d = dist(e, jp); if (d < bd) { bd = d; b = jp; } }
      ai.haven = b; ai.scav = null; if (!e.cried) { e.cried = true; S.fx.push({ type: 'mayday', x: e.x, y: e.y, e }); sysOf(S).alarmT = S.t; sysOf(S).mayday = { t: S.t, e }; callout(S, e, 'mayday', { lore: 'combat.mayday', name: THE(shipName(e)), system: sysOf(S).name, ship: SHIPS[S.ship.type].name }); }
    }
    setIntent(S, e, 'flee');
    const h = ai.haven, d = steerTo(e, h.x, h.y, dt, { stop: h.size ? h.size * 0.3 : 0, thru: !h.size }); moveShip(e, dt);
    if (d < (h.size ? h.size * 0.5 + 40 : 220)) { e.dead = true; e.silent = true; if (h.size) reliefLands(S, e, h); else S.fx.push({ type: 'npcjump', dir: 'out', x: e.x, y: e.y, ang: e.ang, e }, { type: 'depart', kind: 'jump', x: e.x, y: e.y, ang: e.ang, e }); }
    return;
  } else if (ai.scav) {
    // a hulk nobody has claimed: go alongside, strip it, move on
    const hk = ai.scav; if (hk.dead || hk.captured || !hk.disabled) { ai.scav = null; return; }
    setIntent(S, e, 'scavenge'); const d = steerTo(e, hk.x, hk.y, dt, { stop: 60 }); moveShip(e, dt);
    if (d < 140 && (ai.scavT += dt) > 5) {
      hk.dead = true; hk.silent = true; ai.scav = null; S.fx.push({ type: 'salvage', e, target: hk, x: hk.x, y: hk.y }, { type: 'explode', x: hk.x, y: hk.y, size: SHIPS[hk.type].len * 0.5, vx: 0, vy: 0, target: hk });
      callout(S, e, 'scavenge'); if (emg(S, 'scavenger', 30) && S.mode === 'space' && dist(e, S.ship) < 2500) saga(S, 'scavenger');
    }
    return;
  } else if (S.pods && S.pods.length) {
    // loose cargo on a merchant's track is a merchant's cargo
    for (const p of S.pods) if ((p.x - e.x) ** 2 + (p.y - e.y) ** 2 < 150 * 150) { /* (round thirteen: a merchant takes a canister through canAI, now and then) */ }
  }
  setIntent(S, e, e.role === 'trader' ? 'cruise' : 'patrol');
  const d = ai.dest;
  if (!d) { ai.dest = pickWaypoint(S, e); return; }
  const dd = steerTo(e, d.x, d.y, dt, { stop: d.size ? d.size * 0.4 : 0, max: e.d.speed * 0.8, thru: !d.size });
  moveShip(e, dt);
  if (dd < (d.size ? d.size * 0.5 : 160) && Math.hypot(e.vx, e.vy) < 40 || (!d.size && dd < 200)) {
    if (d.to != null && !e.occupier) { e.dead = true; e.silent = true; S.fx.push({ type: 'npcjump', dir: 'out', x: e.x, y: e.y, ang: e.ang, e }, { type: 'depart', kind: 'jump', x: e.x, y: e.y, ang: e.ang, e }); }
    else if (e.role === 'trader' && Math.random() < 0.45) { e.dead = true; e.silent = true; S.fx.push({ type: 'depart', kind: 'land', x: e.x, y: e.y, ang: e.ang, e, planet: d.id }); reliefLands(S, e, d); } // landed
    else ai.dest = pickWaypoint(S, e);
  }
}

// ================================================================ pilots, squads and doctrine
// Every armed ship has a flying style (ARCH, by hull), a pilot (five traits drawn round its
// government's DOCTRINE from a seed) and sometimes a quirk. What the renderer, the UI and the
// audio can read on any ship:
//   e.arch    the archetype: the quirk if there is one (ace, wolf, coward, fanatic, raider, ambusher,
//             feint, duellist, hunter, nemesis, boss), else the style (interceptor, brawler, sniper, capital, gunner)
//   e.style   the flying style alone      e.pilot  { agg, disc, greed, cow, skill, breakAt }
//   e.intent  what it is doing this moment (attack-run, peel-off, circle-left, kite, broadside-right,
//             flank-left, screen, form-up, breakoff, regroup, ram, lurk, feign, haul, respond, ...)
//   e.lead    its squadron leader (null for a leader or a loner)    e.wing  a leader's wingmen
//   e.heat 0..1 and e.hot (afterburner), e.ionT / e.ionSys (systems knocked out until S.t passes ionT),
//   e.breakT (shield down until), e.rage (a boss past half hull), e.feign (playing dead), e.loot (carrying plunder)
// Every change of intent is an fx { type: 'maneuver', e, kind }.
// The writer's text table (src/lore.js): lore.line(kind, ctx, rng). A missing key, an empty answer
// or a throw all fall back to the plain text given at the call. useLore(null) switches it off.
// Text never draws from S.rng or Math.random: it has its own generator, seeded from the game's seed
// and a counter kept in the save (S.stats.textN), so words cannot move the sim.
let LORE = LORE_MOD && typeof LORE_MOD.line === 'function' ? LORE_MOD : null, TXT = null;
export function useLore(mod) { LORE = mod && typeof mod.line === 'function' ? mod : null; return !!LORE; }
const textRng = () => { const S = TXT; if (!S || !LORE || !LORE.rngFrom) return Math.random; S.stats.textN = (S.stats.textN || 0) + 1; return LORE.rngFrom(hash2((S.seed ^ 0x7e87) | 0, S.stats.textN)); };
// Who said the last lore line (if the lore module names speakers: lastSpeaker()), and when: a hail or callout built in the same
// tick carries them as `speaker` = { id, name, gov, role, portrait }. S.met remembers who we have spoken with; S.gone who is dead.
let SPK = null, SPKT = -1, WHO = null;
function loreLine(key, ctx, fallback) {
  SPK = null;
  if (WHO && key && key.startsWith('reply.') && ctx && typeof ctx === 'object' && !ctx.who) ctx = { ...ctx, who: WHO };
  if (LORE && key) { try { const c = TXT && TXT.gone && ctx && typeof ctx === 'object' && !ctx.dead ? { ...ctx, dead: Object.keys(TXT.gone) } : ctx; const s = LORE.line(key, c, textRng()); if (typeof s === 'string' && s) { try { const sp = typeof LORE.lastSpeaker === 'function' ? LORE.lastSpeaker() : null; if (sp && sp.id != null) { SPK = { id: sp.id, name: sp.name, gov: sp.gov, role: sp.role, portrait: sp.portrait }; SPKT = TXT ? TXT.t : -1; } } catch (err) { SPK = null; } return s; } } catch (err) { /* fall through to our own words */ } }
  return typeof fallback === 'function' ? fallback(ctx) : fallback;
}
const spoke = S => (SPK && SPKT === S.t ? SPK : null);
// A ship keeps its person: the record that outlives the ship (an escort's fleet record, a nemesis, a friend) holds the speaker's id (`spk`),
// a ship that has spoken holds `e.speaker`, and one that has not is seeded by its name, so every line it ever says is the same voice.
const keepOf = e => (e && (e.escort || e.nem || (e.friend && typeof e.friend === 'object' ? e.friend : null))) || null;
const shipSeed = (S, e) => `ship:${S.seed}:${S.galIndex}:${e.name || e.id}`;
const spk = (S, e) => { if (!e) return {}; const k = keepOf(e), sp = e.species ? { species: e.species, ...(e.mean ? { mood: 'mean', trade: e.trade } : {}) } : {}; return k && k.spk != null ? { ...sp, who: k.spk } : e.speaker && e.speaker.id != null ? { ...sp, who: e.speaker.id } : { ...sp, seed: shipSeed(S, e) }; };
// The speaker's species: the cast's own when lore knows it (and then the ship takes it, so face, words and behaviour agree), else the ship's.
const spSpecies = (sp, e) => { if (!sp) return; const own = safe(() => LORE.PEOPLE && LORE.PEOPLE[sp.id] && LORE.PEOPLE[sp.id].species); if (own && !(e && e.spLock)) { sp.species = own; if (e && e !== TXT.ship) e.species = own; } else if (e && e.species) sp.species = e.species; else { const g = safe(() => LORE.speciesOf(sp.id)); if (g) sp.species = g; } };
const keepSpk = (e, sp) => { const k = keepOf(e); if (k && k.spk == null && sp && sp.id != null) k.spk = sp.id; };
// The rival is one of the cast: the persona, face and voice that go with his name (lore.rival), under the name the sim gave him.
const rivalSpeaker = S => { const rv = S.rival; if (!rv) return null; const r = safe(() => LORE.rival(hashStr('r' + S.seed + ':' + S.galIndex), rv.name)); return r && r.id ? { id: r.id, name: rv.name, gov: 'none', role: 'rival', portrait: r.portrait } : null; };
const rivalWho = S => { const r = rivalSpeaker(S); return r ? { who: r.id } : {}; };
function meet(S, sp, how) {
  if (!sp || sp.id == null) return; const m = S.met || (S.met = {}), r = m[sp.id] || (m[sp.id] = { n: 0, last: 0, how, name: sp.name, gov: sp.gov, role: sp.role });
  r.n++; r.last = S.t; r.how = how; r.name = sp.name || r.name; r.species = sp.species || r.species || null; r.portrait = sp.portrait ?? r.portrait ?? null; r.sys = S.sysId; r.sysName = safe(() => sysOf(S).name, ''); r.gal = S.galIndex; if (r.first == null) { r.first = S.t; r.firstSys = r.sysName; } (r.hows || (r.hows = {}))[how] = (r.hows[how] || 0) + 1;
  const ks = Object.keys(m); if (ks.length > COMBAT.metMax) { let old = ks[0]; for (const k of ks) if (m[k].last < m[old].last) old = k; delete m[old]; }
}
const THE = n => { try { if (LORE && LORE.the) return LORE.the(n); } catch (err) { /* ours will do */ } return /^(the|a|an) /i.test(n || '') ? n : `the ${n}`; };
// A log line through the table: tell(S, kind, ctx, the text as it always was, log kind).
function tell(S, kind, ctx, fallback, logKind = 'info') {
  TXT = S; const amb = logKind === 'info' || logKind === 'crew' || kind === 'log.capital' || kind === 'log.kill'; let text;
  if (amb && LORE && kind && S.logSeen) {
    const seenNow = Object.keys(S.logSeen).filter(k => S.t - S.logSeen[k] < COMBAT.flavourGap);
    text = loreLine(kind, { ...(ctx && typeof ctx === 'object' ? ctx : {}), not: seenNow, strict: true }, '');
    if (!text) { if (loreLine(kind, ctx, '')) return ''; text = typeof fallback === 'function' ? fallback(ctx) : fallback; } // the table has lines for this and all are said: nothing, rather than a repeat
  } else text = loreLine(kind, ctx, fallback);
  if (!text) return '';
  // ambient lines do not repeat: the same words inside flavourGap seconds are simply not said
  if (amb) {
    const seen = S.logSeen || (S.logSeen = {}), last = seen[text]; if (last != null && S.t - last < COMBAT.flavourGap) return '';
    seen[text] = S.t; const keys = Object.keys(seen); if (keys.length > 160) for (const k of keys.slice(0, 60)) delete seen[k];
  }
  logMsg(S, text, logKind); return text;
}
// "a Federation Cutter", "an Aurelian Wasp", "a Colonies Falcon Corvette": a ship nobody has named, as it reads mid-sentence.
function aShip(e) {
  if (e.name) return e.name;
  const hull = SHIPS[e.type].name, g = GOVS[e.gov] && e.team !== 'pirate' && e.gov !== 'none' ? GOVS[e.gov].short : '', full = g && !hull.includes(g) ? `${g} ${hull}` : hull;
  return `${/^[AEIOU]/.test(full) ? 'an' : 'a'} ${full}`;
}
const CALLS = {
  taunt: p => p.gov === 'pir' ? 'Cut your drive and we might leave you the hull.' : p.gov === 'aur' ? 'You. The large one. Face me.' : p.gov === 'fed' ? 'Federation patrol: weapons free.' : 'Guns hot. Going in.',
  ambush: () => 'Now! Take them!', flank: p => `Spread out. All guns on the ${p.target}.`, target: p => `Target the ${p.target}.`, cover: p => `Hold on, ${p.friend}. I have him.`,
  retire: () => 'I am hit. Pulling back.', break: p => p.why === 'leaderless' ? 'The boss is gone. Run!' : p.why === 'outnumbered' ? 'Too many of them. Break, break!' : 'Not worth dying for. I am out.',
  regroup: () => 'Shields are back. Going in again.', leaderdown: p => `${p.lead} is down. Form on me.`, backup: () => 'Taking fire. Requesting support at this position.', backuphere: () => 'Support on station. Engaging.',
  ram: () => 'Then we go together!', feign: () => 'Fooled you.', surrender: () => 'We strike! Take the cargo, leave us the air.', noquarter: () => 'Then come and take it.',
  loot: () => 'Got the cargo. Running for home.', dumped: () => 'Take it! Just take it and go!', respond: () => 'Mayday received. On our way.', boss1: p => `${p.name}: "Deal with them."`, boss2: p => `${p.name}: "Enough. I will do it myself."`, boss3: p => `${p.name}: "You will not live to collect."`,
  nemesis: p => `${p.name}: "Remember me? I brought friends."`, hunter: p => `There is a price on you, Captain. ${p.gov} is paying.`, cavalry: p => `${p.gov} patrol to the ${p.ship}: hold on. We are coming in.`,
  stray: () => 'Watch your fire! That was a mistake.', breakoff: () => 'Shields are gone. Breaking off to recharge.', reengage: () => 'Shields up. Taking her back in.', thanks: () => 'We owe you our lives, Captain.',
  friend: p => `${p.name}: "Captain! I never forgot what you did. Word for you, free."`, scavenge: () => 'Nobody wants this one? Then she is salvage.', honour: () => 'Single combat. Keep your escorts out of it.', escortkill: p => `${p.name}: splash one.`, relief: () => 'Supplies coming in.',
};
// Combat chatter: fx { type: 'callout', e, key, params, text, x, y }. One a second at most, and no
// ship says the same thing twice inside eight seconds; `force` is for the lines that must be heard.
function callout(S, e, key, params = {}, force) {
  if (!e || S.mode !== 'space') return;
  TXT = S;
  if (!force && (S.t < (S.callT || 0) || S.t < ((e.said || (e.said = {}))[key] || 0))) return;
  S.callT = S.t + 1.1; (e.said || (e.said = {}))[key] = S.t + 8;
  const ctx = { ...params, name: params.name || shipName(e), gov: params.gov || (GOVS[e.gov] ? GOVS[e.gov].short : ''), arch: e.arch || '', type: e.type };
  if (!params.say && e !== S.ship) Object.assign(ctx, e.rival ? rivalWho(S) : spk(S, e)); // the same ship is the same person every time
  const text = params.say || loreLine(params.lore || 'call.' + key, ctx, CALLS[key] || ''); if (!text) return;
  const sp = params.say ? null : spoke(S), fx = { type: 'callout', e, key, params: ctx, text, x: e.x, y: e.y };
  if (sp) { spSpecies(sp, e); fx.speaker = sp; e.speaker = sp; keepSpk(e, sp); meet(S, sp, e.escort ? 'escort' : e.nem ? 'nemesis' : e.friend ? 'friend' : 'comms'); }
  S.fx.push(fx);
}
// The captain's saga: the things nobody scripted. S.saga = [{ t, day, kind, key, params, text }], newest first.
const cap = t => t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
const SAGA = {
  thanked: p => p.kind === 'bill' ? `Saved ${p.name} in ${p.sys}, and was sent a bill for it.` : p.kind === 'proud' ? `${p.name} had it under control in ${p.sys}, or said so.` : `${p.name} will remember what we did in ${p.sys}.`,
  beaten: p => `Beaten in ${p.sys} by ${p.name}. They took ${p.n ? p.n + 't of cargo and ' : ''}${p.amount} and left us the ship.`, comeback: p => `Had it lost in ${p.sys}, and turned it round${p.n > 1 ? ' more than once' : ''}.`,
  'nemesis-born': p => `${p.name} got away from us in ${p.sys}, hurt and holding a grudge.`, 'nemesis-return': p => `${p.name} came back for us in ${p.sys}${p.escapes > 1 ? `, the ${['', '', 'second', 'third', 'fourth', 'fifth'][p.escapes] || 'umpteenth'} time` : ''}, and brought friends.`,
  'nemesis-dead': p => `${p.name} will not be coming back. It ended in ${p.sys}.`, 'nemesis-kill': p => `${p.name} finished what was started. The ${p.ship} was lost in ${p.sys}.`,
  'loot-intercepted': p => `Caught a raider running with a merchant's cargo in ${p.sys}, and brought it back.`, 'raid-escaped': p => `Raiders got clear of ${p.sys} with a merchant's cargo${p.port ? `; ${p.port} will go short` : ''}.`,
  'merchant-saved': p => `Saved the ${p.name} from pirates in ${p.sys}. Her master will remember.`, 'friend-returns': p => `Met the ${p.name} again in ${p.sys}. A debt repaid with ${p.gift}.`,
  relief: p => `The freighter we saved made ${p.port}. The ${p.event} there is easing.`, 'border-falls': p => `${p.gov} raiders drove the ${p.from} patrol out of ${p.sys}. They hold it now, and its ports go short.`,
  'border-retaken': p => `${p.sys} is back in ${p.from} hands${p.helped ? ', with our guns in the line' : ''}.`, 'bounty-hunter': p => `${p.name} came hunting us in ${p.sys}: ${p.gov} has put a price on the ship.`, 'hunter-dead': p => `${p.name} will collect no bounty. ${p.sys}.`,
  'three-way': p => `A three-cornered fight in ${p.sys}: ${p.sides}.`, 'ally-joins': p => `${p.name.charAt(0).toUpperCase() + p.name.slice(1)} waded into our fight in ${p.sys}, on our side, unasked.`, 'escort-ace': p => `The ${p.name} made ${p.kills} kills. The crews call her captain ${p.epithet}.`,
  'last-stand': p => `Beaten to the bone in ${p.sys}, and then a ${p.gov} patrol jumped in.`, 'boss-phase': p => `${p.name} came on in person, in a fury.`, surrender: p => `${cap(p.name)} struck to us in ${p.sys}. We took the cargo and let them go.`,
  feint: p => `${cap(p.name)} played dead in ${p.sys}, and very nearly got away with it.`, rammed: p => `${cap(p.name)} tried to take us with them. We are still here.`, ambush: p => `Jumped at the ${p.sys} jump point by ${p.n > 1 ? p.n + ' waiting pirates' : 'a waiting pirate'}. We came through.`,
  'hulk-rescue': p => `Took the crew off a gutted ${p.name} in ${p.sys} before the hulk broke up.`, scavenger: p => `A scavenger stripped a hulk in ${p.sys} while the guns were still warm.`, 'stray-feud': p => `A stray shot set ${p.a} and ${p.b} at each other in ${p.sys}.`,
  'patrol-rescue': p => `A ${p.gov} patrol answered a merchant's mayday in ${p.sys}.`, gauntlet: p => `Ran from ${p.n} pirates in ${p.sys} with the guns firing astern, and made ${p.port}.`, 'duel-honour': p => `Single combat with ${p.name}, escorts standing off. ${p.won ? 'His colours came down.' : 'Ours came down.'}`,
};
// Some things are worth writing down every time; others only when they have not just happened.
const SAGA_CD = { 'ally-joins': 1200, ambush: 900, 'raid-escaped': 900, feint: 900, 'hulk-rescue': 900, 'stray-feud': 1200, surrender: 900, rammed: 900, 'three-way': 600, scavenger: 1200, 'patrol-rescue': 1200, 'nemesis-born': 600, gauntlet: 600, 'last-stand': 300, 'loot-intercepted': 600 };
function saga(S, kind, params = {}) {
  TXT = S; const cd = S.sagaT || (S.sagaT = {}); if (S.t < (cd[kind] || 0)) return null; cd[kind] = S.t + (SAGA_CD[kind] || 0);
  const p = { sys: sysOf(S).name, ...params }, e = { t: Math.round(S.t), day: Math.floor(S.day), kind, key: 'saga.' + kind, params: p };
  e.text = loreLine(e.key, p, SAGA[kind] || kind);
  (S.saga || (S.saga = [])).unshift(e); if (S.saga.length > COMBAT.sagaMax) S.saga.length = COMBAT.sagaMax;
  S.stats.sagaN = (S.stats.sagaN || 0) + 1;
  logMsg(S, e.text, 'saga'); S.fx.push({ type: 'saga', entry: e, kind });
  return e;
}
// A tally of the unscripted: S.stats.emg[kind]. `every` seconds must pass before the same kind counts again.
function emg(S, kind, every = 0) {
  const T = S.emgT || (S.emgT = {}); if (every && S.t < (T[kind] || 0)) return false;
  T[kind] = S.t + every; const m = S.stats.emg || (S.stats.emg = {}); m[kind] = (m[kind] || 0) + 1; return true;
}

function speciesFor(S, e) {
  const local = e.role === 'trader' && !!NATION[e.gov] && (hashStr(`sl:${S.seed}:${S.galIndex}:${e.name || e.id}`) % 100) < SPECIES_LOCAL * 100; // (a merchant under a nation's flag is mostly one of its own)
  const key = e.escort ? 'escort' : e.team === 'pirate' || e.gov === 'pir' ? 'pir' : e.role === 'trader' && !local ? 'trader' : SPECIES_MIX[e.gov] ? e.gov : 'none', mix = SPECIES_MIX[key] || SPECIES_MIX.none;
  let r = (hashStr(`sp:${S.seed}:${S.galIndex}:${e.name || e.id}`) % 10000) / 10000, last = 'human';
  for (const [sp, w] of Object.entries(mix)) { last = sp; if ((r -= w) < 0) return sp; }
  return last;
}
function pilotFor(S, e) {
  if (!e.species && e !== S.ship) { e.species = e.escort && e.escort.species ? e.escort.species : speciesFor(S, e); if (e.escort) e.escort.species = e.species; if (e.team === 'pirate') { const c = S.stats.species || (S.stats.species = {}); c[e.species] = (c[e.species] || 0) + 1; } }
  const r = mulberry(hash2(S.seed ^ 0x51ed, (e.id * 2654435761) >>> 0)), D = DOCTRINE[e.escort ? 'player' : e.gov] || DOCTRINE.none, j = () => (r() - 0.5) * 0.5;
  const p = { agg: clamp(D.agg + j(), 0, 1), disc: clamp(D.disc + j(), 0, 1), greed: clamp(D.greed + j(), 0, 1), cow: clamp(D.cow + j(), 0, 1), skill: clamp(D.skill + j() + ((e.vet || 1) - 1) * 0.12, 0.1, 1) };
  const roll = r(), tier = e.tier || 1; let quirk = null, style = ARCH[e.type] || 'brawler';
  if (e.mission || e.rival || e.nem || e.hunter) { quirk = e.mission && e.mission.boss ? 'boss' : e.nem ? 'nemesis' : e.hunter ? 'hunter' : 'ace'; p.skill = Math.max(p.skill, 0.8); p.cow = Math.min(p.cow, 0.15); if (style === 'brawler' || style === 'interceptor' || style === 'gunner') style = 'ace'; }
  else if (e.team === 'pirate') {
    if (e.raid) quirk = 'raider';
    else if (roll < 0.1) { quirk = 'coward'; p.cow = 0.9; }
    else if (roll < 0.18 && tier >= 2) { quirk = 'fanatic'; p.cow = 0.02; p.agg = 0.95; }
    else if (roll < 0.26 && tier >= 2 && tier <= 4) quirk = 'feint';
  } else if (e.gov === 'aur' && e.role !== 'trader') quirk = roll < 0.2 ? 'fanatic' : 'duellist';
  if (e.role === 'trader' && !e.escort) style = 'gunner';
  p.breakAt = quirk === 'coward' ? 0.97 : quirk === 'fanatic' ? 0 : 0.06 + 0.4 * p.cow;
  e.pilot = p; e.style = style; e.quirk = quirk; e.arch = quirk || style;
  e.canBoost = !!e.fast || style === 'interceptor' || style === 'ace' || quirk === 'raider' || quirk === 'fanatic' || !!e.d.burst || !!e.escort;
  if (e.intent == null) e.intent = 'cruise';
  if (e.lead === undefined) { e.lead = null; e.wing = []; }
  return p;
}
function setIntent(S, e, kind) {
  if (e.intent === kind) return;
  e.intent = kind; S.fx.push({ type: 'maneuver', e, kind, x: e.x, y: e.y });
}
const evenK = S => { const t = COMBAT.even && COMBAT.even[S.policy]; return (t && t[S.ship.type]) || 1; };
// A crew's form on the day: what it really brings against its paper strength (log-normal, COMBAT.form wide, cut off at formMax sigmas). Hidden from the captain's sums.
const rollForm = () => { if (!COMBAT.form) return 1; let g = 0; for (let i = 0; i < 6; i++) g += Math.random(); g = (g - 3) / Math.sqrt(0.5); return Math.exp(COMBAT.form * clamp(g, -COMBAT.formMax, COMBAT.formMax)); };
const nerveOf = S => (graceOn(S) ? COMBAT.NERVE.cautious : COMBAT.NERVE[S.nerve]) || COMBAT.NERVE.steady;
const tough = e => clamp(Math.pow((e.hullMax + e.shieldMax) / COMBAT.toughHp, COMBAT.toughExp), COMBAT.toughMin, 1);
const nowPower = e => Math.sqrt(Math.max(e.d.dps, 1.5) * (Math.max(0, e.hull) + Math.max(0, e.shield)));
// Squadrons: a shared record { id, lead, m: [members], call (the target the leader has named),
// engT, ratio0, ratio }. Wingmen have e.lead; the leader has e.wing.
function joinSquad(S, e, lead) {
  if (!e.pilot) pilotFor(S, e);
  if (lead && lead !== e && !lead.dead) {
    if (lead.species && !e.escort && !e.speaker && hashStr(`pk:${S.seed}:${e.id}`) % 100 < SPECIES_PACK * 100) e.species = lead.species; // a pack is mostly one people
    if (!lead.squad) joinSquad(S, lead, null);
    const q = lead.squad; if (!q.m.includes(e)) q.m.push(e);
    e.squad = q; e.lead = q.lead; e.wing = []; q.lead.wing = q.m.filter(x => x !== q.lead);
    if (e.team === 'pirate' && !e.quirk) e.arch = 'wolf'; if (q.lead.team === 'pirate' && !q.lead.quirk) q.lead.arch = 'wolf';
    return q;
  }
  e.squad = { id: UID++, lead: e, m: [e], call: null, t: 0, engT: 0, ratio0: null, ratio: null }; e.lead = null; e.wing = [];
  return e.squad;
}
const openSquad = (S, f, max = 3) => { for (const o of S.ents) if (!o.dead && !o.disabled && o.squad && o.squad.lead === o && o.squad.m.length < max && !o.ai.broken && !o.ai.leave && f(o)) return o; return null; };
// Who may lose heart: not the named, the hired or the cornered.
const canBreak = e => !e.mission && !e.siege && !e.duel && !e.rival && !e.forDistress && !e.escort && !e.convoy && !e.ai.broken && !e.ai.cornered && e.quirk !== 'fanatic' && !(e.species === 'insect' && e.doc8 && e.squad && !e.squad.hiveBroke); // (the hive does not break while its lead lives)
function breakNow(S, e, why) {
  if (e.quirk === 'fanatic') return;
  e.ai.broken = true; e.ai.exit = null; e.ai.threat = null; e.ai.scanT = 0; e.target = null; e.ai.mv = null; e.ai.flank = 0;
  S.fx.push({ type: 'morale', e, broke: true, why, x: e.x, y: e.y }); callout(S, e, 'break', { why }); setIntent(S, e, 'breakoff');
  if (S.fight && hostileToPlayer(S, e)) { S.fight.routed = (S.fight.routed || 0) + 1; fightWhy(S, e, 'rout'); }
  assistDone(S, e); if (e.tow) releaseTow(S, e, 'driven');
}
function squadTick(S, q) {
  q.t = S.t + 0.45 + Math.random() * 0.2;
  const pool = S.pool || [S.ship, ...S.ents];
  q.m = q.m.filter(m => !m.dead && !m.ai.broken && !m.disabled && !m.yielded && !m.ai.leave && !m.captured && !m.ai.playDead);
  if (!q.m.length) return;
  if (!q.m.includes(q.lead)) {
    // the leader is gone: the biggest ship left takes over, and the rest decide whether to stay
    const old = q.lead, lost = (old.dead && !old.silent) || old.disabled || old.ai.broken;
    q.lead = q.m.reduce((a, b) => b.hullMax > a.hullMax ? b : a, q.m[0]);
    for (const m of q.m) { m.lead = m === q.lead ? null : q.lead; m.wing = []; }
    if (lost && q.engT) {
      callout(S, q.lead, 'leaderdown', { lead: shipName(old) }); S.fx.push({ type: 'morale', e: q.lead, broke: false, why: 'leaderless', x: q.lead.x, y: q.lead.y });
      if (old.species === 'insect') q.hiveBroke = true;
      for (const m of q.m.slice()) if (canBreak(m) && (q.hiveBroke || Math.random() > m.pilot.disc)) breakNow(S, m, 'leaderless');
      q.m = q.m.filter(m => !m.ai.broken); if (!q.m.length) return;
      if (!q.m.includes(q.lead)) { q.lead = q.m[0]; for (const m of q.m) m.lead = m === q.lead ? null : q.lead; }
    }
  }
  const L = q.lead; L.wing = q.m.filter(x => x !== L); L.lead = null;
  let own = 0, foe = 0, nf = 0;
  for (const m of q.m) own += nowPower(m);
  for (const o of pool) { if (o.dead || o.disabled || (o === S.ship && S.mode !== 'space') || !hostile(S, L, o)) continue; if ((o.x - L.x) ** 2 + (o.y - L.y) ** 2 > 2200 * 2200) continue; foe += nowPower(o); nf++; }
  const tgt = L.target && !L.target.dead ? L.target : null;
  if (!tgt || !foe) { q.engT = 0; q.ratio0 = null; q.call = null; return; }
  const ratio = own / foe, D = DOCTRINE[L.gov] || DOCTRINE.none;
  q.ratio = ratio; q.call = tgt;
  if (!q.engT) {
    if (dist(L, tgt) > 1500) return;
    q.engT = S.t; q.ratio0 = ratio; q.hopeless = ratio < COMBAT.hopeless && !L.mission && !L.siege;
    callout(S, L, L.wing.length ? 'flank' : 'taunt', { target: shipName(tgt), gov: L.gov });
    // wingmen come in off the leader's line: wolves wide on either beam, a disciplined wing closer abreast, a capital's wing out in front as a screen
    L.wing.forEach((m, i) => {
      if ((L.style === 'capital' && m.style !== 'capital') || (L.species === 'insect' && L.doc8)) { m.ai.screen = true; return; }
      m.ai.flank = i % 2 ? -1 : 1; m.ai.flankA = (L.species === 'raptor' ? 1.9 : L.team === 'pirate' ? 1.5 : 0.75) + 0.35 * (i >> 1); m.ai.flankT = S.t + 4 + i; m.ai.mvT = 0;
    });
    return;
  }
  // a pack that is losing may have a friend still on the way
  if (L.team === 'pirate' && !q.late && !L.mission && !L.forDistress && S.t - q.engT > 5 && ratio < q.ratio0 * 0.75 && isMine(S, tgt)) {
    q.late = true;
    if (Math.random() < (q.m.some(m => m.serious) ? COMBAT.lateSerious : COMBAT.lateChance) * (0.5 + sysOf(S).danger) && S.ents.length < WORLD.maxAmbient + 6 && S.t > (S.graceT || 0)) {
      const n = spawnPirate(S); if (n) { const a = Math.atan2(L.y - tgt.y, L.x - tgt.x) + (Math.random() - 0.5), r = 1700; n.x = tgt.x + Math.cos(a) * r; n.y = tgt.y + Math.sin(a) * r; n.ang = a + Math.PI; n.ambush = false; if (n.squad !== q) joinSquad(S, n, L); n.target = tgt; n.ai.springT = S.t + 4; n.canBoost = true;
        S.fx.push({ type: 'encounter', kind: 'reinforce', e: n, x: n.x, y: n.y, side: 'them' }); callout(S, n, 'late', { say: loreLine('call.backuphere', { gov: 'pir' }, 'Started without us?') }, true); fightWhy(S, S.ship, 'reinforce'); emg(S, 'pack-late'); }
    }
  }
  // morale: the fight has turned this far against us since it began
  if (q.m.length > 1 && S.t - q.engT > 3 && ratio < q.ratio0 * D.breakK * (1.2 - 0.4 * L.pilot.agg)) {
    const why = nf > q.m.length ? 'outnumbered' : 'losing';
    for (const m of q.m.slice()) if (canBreak(m) && Math.random() > m.pilot.disc * 0.7) breakNow(S, m, why);
    q.m = q.m.filter(m => !m.ai.broken); q.ratio0 = ratio; // those who stay have made their minds up
    return;
  }
  // a hurt wingman pulls back, and a steady one goes for whoever is on him
  for (const m of q.m) {
    if (m.shield > 0 || m.hull > m.hullMax * 0.45 || S.t - (m.lastHitT || -99) > 2 || S.t < (m.ai.helpT || 0)) continue;
    const foeOn = m.lastHit; if (!foeOn || foeOn.dead || !hostile(S, m, foeOn)) continue;
    const helper = q.m.find(x => x !== m && x.pilot.disc > 0.45 && x.hull > x.hullMax * 0.5 && !(S.t < (x.ai.coverT || 0)));
    m.ai.helpT = S.t + 12; if (!helper) continue;
    helper.ai.cover = foeOn; helper.ai.coverT = S.t + 7; helper.target = foeOn; helper.ai.mvT = 0; callout(S, helper, 'cover', { friend: shipName(m) });
    if (m.pilot.disc > 0.4 && m !== L) { m.ai.mv = 'extend'; m.ai.ang = Math.atan2(m.y - foeOn.y, m.x - foeOn.x); m.ai.mvT = 2.5; setIntent(S, m, 'retire'); callout(S, m, 'retire'); }
    break;
  }
  // the Federation calls for help rather than run
  if (NATION[L.gov] && NATION[L.gov].backup && L.law && !L.siege && ratio < 0.8 && S.t - q.engT > 4 && !q.called) {
    const sys = sysOf(S); q.called = true;
    if (S.t > (sys.backupT || 0) && S.ents.length < WORLD.maxAmbient + 6) { sys.backupT = S.t + COMBAT.backupCd; q.backupT = S.t + 7; callout(S, L, 'backup'); }
  }
  if (q.backupT && S.t > q.backupT) {
    q.backupT = 0; let jp = null, bd = Infinity; for (const l of sysOf(S).links) { const p = jumpPoint(S, S.sysId, l), d = dist(L, p); if (d < bd) { bd = d; jp = p; } }
    if (jp) { const n = spawnPatrol(S, L.gov, 'patrol', { byJump: true, from: jp.to, frac: 0.3, solo: true, against: L.against || null }); joinSquad(S, n, L); n.target = tgt; if (hostileToPlayer(S, L)) n.hostileP = L.hostileP; callout(S, n, 'backuphere'); emg(S, 'backup-arrives'); }
  }
}
// Who to shoot: the leader's call for a wingman; otherwise by doctrine.
function pickTarget(S, e, range) {
  const q = e.squad, ai = e.ai, pir = e.team === 'pirate', pool = S.pool || [S.ship, ...S.ents];
  if (ai.cover && S.t < ai.coverT && !ai.cover.dead && !ai.cover.disabled && hostile(S, e, ai.cover)) return ai.cover;
  if (q && q.lead !== e && q.call && !q.call.dead && !q.call.disabled && (pir || e.pilot.disc > 0.4) && hostile(S, e, q.call) && dist(e, q.call) < range * 1.2) return q.call;
  const pick = (DOCTRINE[e.gov] || DOCTRINE.none).pick;
  let best = null, bs = Infinity;
  for (const o of pool) {
    if (o.dead || o === e || o.disabled || (o === S.ship && S.mode !== 'space') || !hostile(S, e, o)) continue;
    if (o.mission && o.team === 'pirate' && !isMine(S, e) && o.target !== e && e.lastHit !== o) continue; // (round fourteen: a posted warrant is the captain's; others leave her quarry be unless it comes for them)
    let d = dist(e, o); if (d > range) continue;
    if (pir && e.raid) d *= o === S.ship ? 1.6 : o.role === 'trader' && !o.dumped ? 0.6 : 1; // raiders would rather have a merchant than the flagship
    else if (pick === 'weakest') d *= 0.6 + 0.4 * (o.hull + o.shield) / (o.hullMax + o.shieldMax + 1);
    else if (pick === 'flagship') d *= 1.4 - 0.9 * clamp(o.hullMax / 6000, 0, 1) - (o === S.ship ? 0.3 : 0);
    else if (pick === 'threat') d *= o.target === e || (o.target && o.target.squad === q && q) ? 0.75 : 1;
    if (o === e.target) d *= 0.8;
    if (o.dumped) d *= 2;
    if (o.scoopT && S.t - o.scoopT < 12) d *= 0.7;
    if (e.doc8) d *= speciesPick(S, e, o);
    if (d < bs) { bs = d; best = o; }
  }
  return best;
}
function ranges(e) {
  const ai = e.ai; if (ai.R && ai.Rn === e.outfits.length) return ai.R;
  let gun = 0, far = 0, mis = false;
  for (const k of e.outfits) { const o = OUTFITS[k]; if (!o || !o.range) continue; if (o.shot === 'missile') mis = true; else if (o.kind === 'weapon') gun = Math.max(gun, o.range); far = Math.max(far, o.range); }
  if (!gun) gun = far || 500;
  ai.Rn = e.outfits.length;
  return ai.R = { gun, far, mis, ideal: gun * 0.5, orbit: gun * 0.5, keep: mis ? far * 0.7 : gun * 0.85, pass: 120 + SHIPS[e.type].len };
}
// What next: called when the last move has run its time. Sets ai.mv (the move), ai.mvT (how long) and e.intent.
function brain(S, e, tgt, dd) {
  const ai = e.ai, P = e.pilot, R = ranges(e), rnd = Math.random, prev = ai.mv, npc = e !== S.ship;
  const quick = 1.3 - 0.6 * P.skill; // a slower hand holds each move longer
  const go = (mv, t, intent) => { ai.mv = mv; ai.mvT = t * quick * (FLIGHT.hold[mv] ? FLIGHT.hold[mv] * (1 + FLIGHT.wide.hold * bigK(e)) : mv === 'extend' ? 1 + FLIGHT.wide.hold * bigK(e) : 1); setIntent(S, e, intent || mv); };
  const side = () => ai.dir > 0 ? 'right' : 'left';
  if (ai.dir == null) ai.dir = rnd() < 0.5 ? 1 : -1;
  const bearing = Math.atan2(tgt.y - e.y, tgt.x - e.x);
  if (ai.ram) return go('ram', 1, 'ram');
  if (ai.flank && S.t < ai.flankT && dd > R.gun * 0.5) return go('flank', 0.4, ai.flank > 0 ? 'flank-right' : 'flank-left');
  ai.flank = 0;
  if (ai.screen) { const L = e.lead; if (L && !L.dead && dist(L, tgt) > 800 && dd > 650) return go('screen', 0.5, 'screen'); }
  let style = e.style;
  // a brawler has nothing to circle if the other ship turns as fast as it does: it jousts instead
  if (style === 'brawler' && tgt.d.turn > e.d.turn * 1.25 && tgt.d.speed > e.d.speed) style = 'interceptor';
  // nor does a hull much bigger than a dart circle-strafe: it makes a pass, peels off in a wide turn, and comes round for another (FLIGHT.wide.joust)
  if (style === 'brawler' && bigK(e) >= FLIGHT.wide.joust) style = 'interceptor';
  switch (style) {
    case 'interceptor':
      if (prev === 'attack' && dd < R.gun * 0.8) {
        // what follows a pass is not always the same: mostly she peels off and comes round, a good hand may turn on the spot and fire while still flying away, and some stay in close and circle
        const u = npc ? rnd() : 1, V = COMBAT.passNext;
        if (u < V.reversal * (0.4 + P.skill)) return go('drift', 1.0 + rnd() * 0.6, 'reversal');
        if (u < V.reversal * (0.4 + P.skill) + V.circle) { if (rnd() < 0.5) ai.dir = -ai.dir; return go('slide', 0.7 + rnd() * 0.5, 'circle-' + side()); }
        ai.ang = bearing + ai.dir * (0.5 + rnd() * 0.35); if (rnd() < 0.35) ai.dir = -ai.dir; return go('extend', 0.9 + rnd() * 0.5, 'peel-off');
      }
      if (prev === 'extend' && dd < R.gun * 1.2 && rnd() < 0.5) { ai.ang += ai.dir * 0.5; return go('extend', 0.6 + rnd() * 0.4, 'extend'); }
      return go('attack', dd > R.gun ? 0.5 : 1.5 + rnd() * 0.9 + P.agg * 0.6, 'attack-run');
    case 'brawler':
      if (dd > R.orbit * 2.6) return go('attack', 0.6, 'close');
      if (prev === 'slide') return go('drift', 1.2 + rnd() * 0.9 + P.agg * 0.5, 'circle-' + side());
      if (rnd() < 0.22) ai.dir = -ai.dir;
      return go('slide', 0.65 + rnd() * 0.45, 'circle-' + side());
    case 'sniper':
      if (dd < R.keep * 0.45 && tgt.d.speed > e.d.speed * 0.9 && prev !== 'extend') { ai.ang = bearing + Math.PI + ai.dir * 0.3; return go('extend', 1.6 + rnd(), 'run'); }
      return go('kite', 0.8, dd < R.keep * 0.75 ? 'kite' : 'standoff');
    case 'capital':
      if (dd > R.far * 1.05) return go('attack', 0.8, 'close');
      if (prev === 'bear') { if (rnd() < 0.5) ai.dir = -ai.dir; return go('broadside', 3 + rnd() * 2.5, 'broadside-' + side()); }
      return go('bear', 2.8 + rnd() * 2 + P.agg, 'bear');
    case 'ace': {
      // the signature: a firing pass, straight on through under boost, then round on the spot and shoot while still flying away
      const s = ai.seq = ((ai.seq || 0) + 1) % 4;
      if (dd > R.gun * 1.3) { ai.seq = 0; return go('attack', 0.5, 'attack-run'); }
      if (s === 1) { ai.ang = bearing + ai.dir * 0.3; return go('extend', 0.8 + rnd() * 0.4, 'blow-through'); }
      if (s === 2) return go('drift', 1.3 + rnd() * 0.6, 'reversal');
      if (s === 3) { if (rnd() < 0.5) ai.dir = -ai.dir; return go('slide', 0.7 + rnd() * 0.4, 'circle-' + side()); }
      return go('attack', 1.4 + rnd() * 0.8, 'attack-run');
    }
    default: // gunner
      if (prev === 'attack' && rnd() < 0.3 && dd < R.ideal * 1.2) { return go('slide', 0.5 + rnd() * 0.3, 'sidestep'); }
      return go('attack', 1.5 + rnd(), 'attack');
  }
}
// 0 below a range, 1 above it, a ramp FLIGHT.rangeBand either side: a throttle (or an angle) that changes with the range instead of switching at it
const rampAt = (x, at) => clamp((x / at - 1) / (2 * FLIGHT.rangeBand) + 0.5, 0, 1);
// How much more than a dart a hull is, 0..1 (FLIGHT.wide.len). A bigger ship flies its manoeuvring turns wider (a share of its turn rate: wideTurn)
// and holds each leg of a circle longer, so a fight between frigates reads as passes and wide turns; it still tracks its target at its full rate.
const bigK = e => clamp((SHIPS[e.type].len - FLIGHT.wide.len[0]) / (FLIGHT.wide.len[1] - FLIGHT.wide.len[0]), 0, 1);
const wideTurn = e => 1 - (1 - FLIGHT.wide.rate) * bigK(e);
// Coming round onto a target well off the nose is a manoeuvring turn too (wide.aim: rad off, from full rate to wideTurn); inside that, it tracks at the full rate.
// (Not for the flagship, whose aim is the player's: eased, a big flagship lost fights it should win. Its circling moves still turn wide.)
const aimTurn = (e, aim) => { const k = clamp((Math.abs(angDiff(e.ang, aim)) - FLIGHT.wide.aim[0]) / (FLIGHT.wide.aim[1] - FLIGHT.wide.aim[0]), 0, 1); return 1 - (1 - wideTurn(e)) * k; };
// A hull bigger than a dart does not pivot (fully from wide.loopLen[1] long): a heading wanted more than wide.loop[0] rad off the nose is come round to at no more than wide.loopRate rad/s
// (in full beyond wide.loop[1]), with the drive kept at wide.loopThr or more, so a reversal is a loop over a few seconds (a jink from a missile too: a big hull rolls off it). A ram is left alone.
function loopTurn(e) {
  const W = FLIGHT.wide, k = clamp((SHIPS[e.type].len - W.loopLen[0]) / (W.loopLen[1] - W.loopLen[0]), 0, 1); if (!k || !e.aimOn || e.ai.mv === 'ram') return;
  const off = Math.abs(angDiff(e.ang, e.aimAng)), j = clamp((off - W.loop[0]) / (W.loop[1] - W.loop[0]), 0, 1); if (!j) return;
  e.aimK = Math.min(e.aimK || 1, 1 - (1 - Math.min(1, W.loopRate / e.d.turn)) * k * j); e.thrust = Math.max(e.thrust || 0, W.loopThr * k * j);
}
function execMove(S, e, tgt, dd, dt) {
  const ai = e.ai, R = ai.R || ranges(e), bearing = Math.atan2(tgt.y - e.y, tgt.x - e.x);
  const w = e.d.weapons.length ? OUTFITS[e.d.weapons[0]] : null, lead = w && w.speed ? dd / w.speed : 0;
  const aim = Math.atan2(tgt.y + tgt.vy * lead - e.y, tgt.x + tgt.vx * lead - e.x);
  switch (ai.mv) {
    case 'bear': turnToward(e, aim, dt, (e === S.ship ? 1 : aimTurn(e, aim))); e.thrust = 0.7 * rampAt(dd, R.gun * 0.7); break;
    case 'slide': turnToward(e, bearing + ai.dir * (1.75 - 0.75 * clamp((dd / R.orbit - 0.7) / 0.6, 0, 1)), dt, wideTurn(e)); e.thrust = 1; break; // across the beam: opening the circle when inside the orbit, closing it when outside, by degrees
    case 'drift': turnToward(e, aim, dt, (e === S.ship ? 1 : aimTurn(e, aim))); e.thrust = 0.7 * rampAt(dd, R.gun * 0.95); break;
    case 'extend': turnToward(e, ai.ang, dt, wideTurn(e)); e.thrust = 1; if (e.canBoost) e.burst = 1; break;
    case 'evade': turnToward(e, ai.ang, dt); e.thrust = 1; if (e.canBoost) e.burst = 1; break;
    case 'kite':
      if (dd < R.keep * 0.7) ai.kiteRun = true; else if (dd > R.keep * FLIGHT.kiteOut) ai.kiteRun = false; // once backing off, it backs off properly: no turning about at the line
      if (ai.kiteRun) { turnToward(e, bearing + Math.PI + ai.dir * 0.35, dt, wideTurn(e)); e.thrust = 1; if (dd < R.keep * 0.4 && e.canBoost) e.burst = 1; }
      else { turnToward(e, aim, dt, (e === S.ship ? 1 : aimTurn(e, aim))); e.thrust = rampAt(dd, R.keep); }
      break;
    case 'broadside': turnToward(e, bearing + ai.dir * (Math.PI / 2 + clamp(0.45 - (dd / R.keep - 0.65) / 0.45, -0.55, 0.45)), dt, wideTurn(e)); e.thrust = 0.6; break; // beam on, edging out when close and in when far, by degrees
    case 'flank': {
      const L = e.lead && !e.lead.dead ? e.lead : e, base = Math.atan2(L.y - tgt.y, L.x - tgt.x) + ai.flank * ai.flankA, r = R.orbit * 1.5;
      const px = tgt.x + Math.cos(base) * r, py = tgt.y + Math.sin(base) * r, d = steerTo(e, px + tgt.vx * 0.5, py + tgt.vy * 0.5, dt, { thru: true, orbit: true });
      if (d > 500 && e.canBoost) e.burst = 1; if (d < 160) { ai.flankT = 0; ai.mvT = 0; }
      break;
    }
    case 'screen': {
      const L = e.lead; if (!L || L.dead) { ai.screen = false; ai.mvT = 0; turnToward(e, aim, dt); e.thrust = 1; break; }
      const a = Math.atan2(tgt.y - L.y, tgt.x - L.x) + (ai.dir || 1) * 0.35;
      steerTo(e, L.x + Math.cos(a) * 380, L.y + Math.sin(a) * 380, dt, { stop: 30, tvx: L.vx, tvy: L.vy, fwd: bearing }); break;
    }
    case 'cover': { const k = ai.rock; if (!k) { ai.mvT = 0; turnToward(e, aim, dt); e.thrust = 0.5; break; } const p = coverPoint(e, k, tgt.x, tgt.y), d = steerTo(e, p.x, p.y, dt, { stop: 16 }); if (d > 320 && e.canBoost) e.burst = 1; break; } // the rock kept between us and the guns: as they come round, so do we
    case 'ram': { const t = dd / Math.max(200, Math.hypot(e.vx, e.vy)); turnToward(e, Math.atan2(tgt.y + tgt.vy * t * 0.6 - e.y, tgt.x + tgt.vx * t * 0.6 - e.x), dt); e.thrust = 1; e.burst = 1; break; }
    default: // attack: nose on, close to half gun range
      turnToward(e, aim, dt, (e === S.ship ? 1 : aimTurn(e, aim))); e.thrust = rampAt(dd, R.ideal);
      if (e.canBoost && dd > 800 && (e.style === 'interceptor' || e.style === 'ace' || S.t < (ai.springT || 0) || e === S.ship)) e.burst = 1;
  }
}
// How every armed ship fights: reflexes first (systems out, a missile coming in, a broken nerve),
// then the move its style calls for.
function fly(S, e, tgt, dt) {
  const ai = e.ai, P = e.pilot || pilotFor(S, e), dd = dist(e, tgt), npc = e !== S.ship;
  ai.mvT = (ai.mvT || 0) - dt;
  if (npc && !e.escort && !ai.broken) {
    const hf = e.hull / e.hullMax;
    if (e.shield <= 0 && hf < 0.3 && (e.quirk === 'fanatic' || ai.cornered) && !ai.ram) { ai.ram = true; ai.mvT = 0; callout(S, e, 'ram', {}, true); }
    else if (e.quirk === 'feint' && !ai.feigned && e.shield <= 0 && hf < 0.42 && hf > 0.2 && S.mode === 'space') { ai.feigned = true; ai.playDead = S.t + 7 + Math.random() * 5; e.feign = true; e.target = null; return feignAI(S, e, dt); }
    else if (e.shield <= 0 && (hf < P.breakAt || (e.squad && e.squad.hopeless && hf < 0.85)) && canBreak(e) && S.t - (e.lastHitT || -99) < 3) { breakNow(S, e, e.squad && e.squad.hopeless ? 'outmatched' : 'hurt'); return routAI(S, e, dt); }
    // a second wind, once, for the ones with a name
    else if (!ai.wind && e.shield <= 0 && hf < 0.4 && e.shieldMax > 0 && (e.serious || e.quirk === 'ace' || e.quirk === 'boss' || e.quirk === 'nemesis' || e.quirk === 'hunter')) { ai.wind = true; e.shield = e.shieldMax * COMBAT.npcWind; e.breakT = 0; e.heat = 0; e.hot = false; S.fx.push({ type: 'secondwind', e, kind: 'shields', x: e.x, y: e.y, own: false }); fightWhy(S, S.ship, 'secondwind'); }
  }
  if (npc && ROCKS_NOW && ROCKS_NOW.length && ai.mv !== 'cover' && !ai.ram && !ai.broken) takeCover(S, e, tgt); // asteroid fields: shield gone, a rock near: get behind it
  if (ai.mv === 'cover' && (e.shield > e.shieldMax * 0.5 || !ai.rock)) ai.mvT = 0;
  // a seeker coming in: a good pilot turns across it and burns
  if (S.missiles > 0 && ai.mv !== 'evade' && ai.mv !== 'ram' && S.t > (ai.evadeT || 0)) {
    ai.evadeT = S.t + 0.35;
    if (Math.random() < P.skill) for (const s of S.shots) {
      if (s.kind !== 'missile' || s.target !== e || s.life <= 0) continue;
      const md = Math.hypot(s.x - e.x, s.y - e.y); if (md > 420 || md < 60) continue;
      const side = angDiff(Math.atan2(e.y - s.y, e.x - s.x), s.ang) > 0 ? -1 : 1;
      ai.mv = 'evade'; ai.ang = s.ang + side * 1.5; ai.mvT = 0.55 + 0.3 * Math.random(); ai.evadeT = S.t + ai.mvT + FLIGHT.evadeRest; setIntent(S, e, 'evade'); break; // a jink is a sidestep and then a recovery
    }
  }
  if (ai.mvT <= 0 || !ai.mv) brain(S, e, tgt, dd);
  execMove(S, e, tgt, dd, dt); loopTurn(e);
  if (ai.ram && dd < SHIPS[e.type].len * 0.4 + SHIPS[tgt.type].len * 0.4) return ramHit(S, e, tgt);
  moveShip(e, dt); if (!e.holdFire) fireWeapons(S, e, tgt, dt);
  if (npc && e.doc8) speciesFly(S, e, tgt, dd);
}
const dogfight = fly;
function ramHit(S, e, tgt) {
  S.fx.push({ type: 'ram', e, target: tgt, x: e.x, y: e.y }, { type: 'blast', x: e.x, y: e.y, color: '#ffb060' });
  damage(S, tgt, e.hullMax * COMBAT.ramDmg, 1, e, null, true); if (isMine(S, tgt) && !tgt.dead) { emg(S, 'rammed'); if (tgt === S.ship) saga(S, 'rammed', { name: e.name || THE(shipName(e)) }); }
  if (!e.dead) killShip(S, e, e.pdmg > 0 || isMine(S, tgt) ? S.ship : null);
}
// Playing dead: drive cold, guns cold, and nothing aboard this ship looks hostile until it moves.
function feignAI(S, e, dt) {
  const ai = e.ai; e.thrust = 0; e.holdFire = true; e.feign = true; setIntent(S, e, 'feign'); moveShip(e, dt);
  const near = S.mode === 'space' && dist(e, S.ship) < 240, turned = S.mode === 'space' && dist(e, S.ship) > 700 && S.t > ai.playDead - 6;
  if (S.t < ai.playDead && !near && !(turned && S.t > ai.playDead - 3)) return;
  ai.playDead = 0; e.feign = false; e.holdFire = false; ai.mv = null; ai.mvT = 0; ai.springT = S.t + 3; e.canBoost = true; e.cd = e.cd.map(() => 0);
  callout(S, e, 'feign', {}, true); S.fx.push({ type: 'encounter', kind: 'feint', e, x: e.x, y: e.y });
  if (emg(S, 'feint')) e.ai.feintSaga = true;
}
// Broken: run for the way out that is furthest from whoever is shooting. A disciplined pilot whose
// shields come back, and who still has friends in the fight, turns round once.
function routAI(S, e, dt) {
  const ai = e.ai; setIntent(S, e, 'breakoff');
  ai.scanT = (ai.scanT || 0) - dt;
  if (ai.scanT <= 0) { ai.scanT = 0.7; ai.threat = nearestHostile(S, e, 2600); }
  const th = ai.threat && !ai.threat.dead ? ai.threat : null;
  if (!ai.rallied && e.shieldMax > 0 && e.shield > e.shieldMax * 0.6 && (!th || dist(e, th) > 800)) {
    ai.rallied = true; const q = e.squad;
    if (q && q.m.length && !q.lead.dead && Math.random() < e.pilot.disc + 0.15) {
      ai.broken = false; ai.exit = null; q.m.push(e); e.lead = q.lead; ai.mv = null; ai.mvT = 0;
      callout(S, e, 'regroup'); S.fx.push({ type: 'morale', e, broke: false, why: 'regroup', x: e.x, y: e.y }); setIntent(S, e, 'regroup'); emg(S, 'regroup'); return;
    }
  }
  if (!ai.exit) {
    let b = null, bs = -Infinity;
    for (const l of sysOf(S).links) { const jp = jumpPoint(S, S.sysId, l), sc = (th ? dist(th, jp) * 0.6 : 0) - dist(e, jp); if (sc > bs) { bs = sc; b = jp; } }
    ai.exit = b || { x: e.x * 3, y: e.y * 3 };
  }
  if (e.canBoost) e.burst = 1;
  const d = steerTo(e, ai.exit.x, ai.exit.y, dt, { thru: true }); moveShip(e, dt);
  if (d < 220 || Math.hypot(e.x, e.y) > SYSTEM_RADIUS * 1.5) gotAway(S, e);
}
function gotAway(S, e) {
  e.dead = true; e.silent = true; S.fx.push({ type: 'npcjump', dir: 'out', x: e.x, y: e.y, ang: e.ang, e }, { type: 'depart', kind: 'jump', x: e.x, y: e.y, ang: e.ang, e });
  if (e.loot && !(e.lootFrom && e.lootFrom.own)) raidEscaped(S, e);
  if (e.team === 'pirate' && e.pdmg > 0) grudge(S, e);
  if (e.ai.feintSaga) saga(S, 'feint', { name: e.name || THE(shipName(e)) });
}
// Lying in wait by the jump point: cold and unseen until the quarry is close, hit, or overdue.
function lurkAI(S, e, dt) {
  const ai = e.ai; e.thrust = 0; e.holdFire = true; e.ambush = true; setIntent(S, e, 'lurk'); moveShip(e, dt);
  const sh = S.ship, near = S.mode === 'space' && !pirFriend(S) && dist(e, sh) < 900;
  if (!near && S.t - (e.lastHitT || -99) > 1 && S.t < ai.lurkT) return;
  ai.lurk = false; e.ambush = false; e.holdFire = false; ai.springT = S.t + 3; ai.mv = null; ai.mvT = 0; e.canBoost = true;
  if (e.species === 'lizard' && e.doc8 && near) { e.firstT = S.t + SPECIES_DOCTRINE.lizard.firstT; emg(S, 'sp-lizard-ambush', 5); }
  if (near) { e.target = sh; if (S.t - (S.arriveT ?? -99) < 25) corner(S, 'ambush'); callout(S, e, 'ambush', {}, true); if (!S.encounter || S.encounter.kind !== 'ambush') { S.encounter = { kind: 'ambush', t0: S.t, n: 1, hull0: sh.hull / sh.hullMax }; S.fx.push({ type: 'encounter', kind: 'ambush', e, x: e.x, y: e.y }); emg(S, 'ambush'); } else S.encounter.n++; }
}
// A raider that has its cargo runs for the haven if there is one here, else the nearest way out.
function haulAI(S, e, dt) {
  const ai = e.ai; setIntent(S, e, 'haul');
  if (!ai.exit) {
    const hv = sysOf(S).gov === 'pir' ? sysOf(S).planets.find(p => p.inhabited) : null;
    if (hv) ai.exit = hv; else { let b = null, bd = Infinity; for (const l of sysOf(S).links) { const jp = jumpPoint(S, S.sysId, l), d = dist(e, jp); if (d < bd) { bd = d; b = jp; } } ai.exit = b || { x: e.x * 3, y: e.y * 3 }; }
  }
  if (e.canBoost && S.t - (e.lastHitT || -99) < 4) e.burst = 1;
  const d = steerTo(e, ai.exit.x, ai.exit.y, dt, { stop: ai.exit.size ? ai.exit.size * 0.3 : 0, thru: !ai.exit.size }); moveShip(e, dt);
  if (d < (ai.exit.size ? ai.exit.size * 0.5 + 40 : 220) || Math.hypot(e.x, e.y) > SYSTEM_RADIUS * 1.5) gotAway(S, e);
}
// Wingmen with nothing to shoot keep station on the leader.
function formOn(S, e, L, dt) {
  const i = Math.max(0, (L.wing || []).indexOf(e)), a = slotCourse(e, L, dt) + Math.PI + (i % 2 ? 0.65 : -0.65), r = 150 + 70 * (i >> 1) + SHIPS[L.type].len * 0.4;
  const fx = L.x + Math.cos(a) * r, fy = L.y + Math.sin(a) * r, far = Math.hypot(fx - e.x, fy - e.y);
  setIntent(S, e, 'form-up');
  // a slot is held, not chased: closing speed by the distance out, velocity matched to the leader's, nose with the leader's once there
  steerTo(e, fx, fy, dt, { stop: 20, max: Math.max(e.d.speed, Math.hypot(L.vx, L.vy) * 1.15), tvx: L.vx, tvy: L.vy, fwd: L.ang });
  moveShip(e, dt);
}

// ================================================================ the world acts on itself
// (cargo cut loose in space, dropPod / stepPods: round thirteen's canisters, at the end of the file)
// A raider alongside a merchant it has beaten down: she cuts her cargo loose, he takes it and runs.
function raidGrab(S, e, tgt) {
  e.loot = Math.round(stageRate(S) * (COMBAT.lootSecs[0] + Math.random() * (COMBAT.lootSecs[1] - COMBAT.lootSecs[0])));
  e.lootFrom = { gov: tgt.gov, dest: tgt.ai.dest && tgt.ai.dest.id != null ? tgt.ai.dest.id : null, name: shipName(tgt) };
  e.lootHold = holdTake(holdOf(S, tgt), 0.5); // round thirteen: her goods, in the raider's hold (they spill as hers when he dies)
  tgt.dumped = true; e.ai.haul = true; e.ai.exit = null; e.target = null;
  callout(S, tgt, 'dumped'); callout(S, e, 'loot'); S.fx.push({ type: 'loot', x: tgt.x, y: tgt.y, from: tgt, to: e, amount: e.loot }); emg(S, 'cargo-raided');
}
function raidEscaped(S, e) {
  const from = e.lootFrom || {}, pl = from.dest != null ? planetById(S, from.dest) : null; let port = null;
  // the port that cargo was bound for goes short of something
  if (pl && pl.inhabited && !S.events.some(x => x.planet === pl.id) && S.events.length < WORLD.eventsMax + 2 && Math.random() < 0.5) {
    const kind = Math.random() < 0.5 ? 'shortage' : 'famine', [lo, hi] = WORLD.eventLife;
    S.events.push({ id: UID++, kind, planet: pl.id, sys: pl.sys, name: `${EVENTS[kind].name} on ${pl.name}`, desc: EVENTS[kind].desc, t0: S.t, until: S.t + lo * 0.6 + Math.random() * (hi - lo) * 0.5, known: true, left: 3, cause: 'raid' });
    logMsg(S, `News: with its convoy plundered, ${pl.name} is short. ${EVENTS[kind].name}: ${EVENTS[kind].desc.toLowerCase()}.`, 'event'); S.fx.push({ type: 'event', kind, sys: pl.sys, planet: pl.id }); port = pl.name; emg(S, 'raid-shortage');
  }
  if (emg(S, 'raid-escaped') && S.mode === 'space') saga(S, 'raid-escaped', { port });
}
// A pirate we hurt that got away remembers. S.nemeses = [{ id, name, type, tier, escapes, kills, nextT }].
function grudge(S, e) {
  const list = S.nemeses || (S.nemeses = []);
  if (e.nem) { e.nem.escapes++; e.nem.nextT = S.t + 600 + Math.random() * 600; return; }
  if (e.mission || e.forDistress || e.pdmg < e.hullMax * 0.25 || list.length >= COMBAT.nemesisMax || (S.t < (S.nemT || 0) && e.species !== 'avian') || Math.random() > (e.species === 'avian' ? SPECIES_DOCTRINE.avian.grudge : 0.5)) return;
  S.nemT = S.t + 900;
  const nem = { id: UID++, name: `${makeName(S.rng)} ${NEMESIS_NAMES[(S.rng() * NEMESIS_NAMES.length) | 0]}`, type: e.type, tier: e.tier || 1, escapes: 1, kills: 0, nextT: S.t + 400 + Math.random() * 600 };
  nem.spk = e.speaker && e.speaker.id != null ? e.speaker.id : null; // round eleven: the one who spoke for her is who speaks when she comes back
  list.push(nem); emg(S, 'nemesis-born'); saga(S, 'nemesis-born', { name: nem.name });
}
function nemesisReturn(S) {
  const list = S.nemeses || []; const nem = list.find(n => S.t > n.nextT); if (!nem || S.ents.some(e => e.nem)) return null;
  const e = spawnPirate(S, null, null, { nem }); if (!e) return null;
  nem.nextT = S.t + 1200; nem.seen = (nem.seen || 0) + 1;
  const f = spawnPirate(S); if (f) { f.x = e.x + 120; f.y = e.y + 90; joinSquad(S, f, e); }
  nemesisRisenSpawn(S, e); // round ten: a nemesis who beat a famous captain comes back bigger and richer
  callout(S, e, 'nemesis', { name: nem.name }, true); S.fx.push({ type: 'encounter', kind: 'nemesis', e, x: e.x, y: e.y }); emg(S, 'nemesis-return'); saga(S, 'nemesis-return', { name: nem.name, escapes: nem.escapes });
  return e;
}
// A merchant we saved remembers too. S.friends = [{ name, type, gov, tips }].
function befriend(S, v) {
  const list = S.friends || (S.friends = []); if (v.friend) return;
  if (!v.name) v.name = `${makeName(S.rng)} ${['Dawn', 'Gull', 'Promise', 'Larkspur', 'Tally', 'Homeward'][(S.rng() * 6) | 0]}`;
  if (list.length >= COMBAT.friendsMax) list.shift();
  const f = { name: v.name, type: v.type, gov: v.gov, tips: 0 }; list.push(f); v.friend = f; v.saved = true;
  callout(S, v, 'thanks'); emg(S, 'merchant-saved'); saga(S, 'merchant-saved', { name: v.name });
}
function friendMeets(S, e) {
  const f = e.friend; f.tips++; let gift = 'news';
  const ev = S.events.find(x => !x.known);
  if (ev) { ev.known = true; S.gal.systems[ev.sys].known = true; gift = `word of the ${EVENTS[ev.kind].name.toLowerCase()} on ${planetById(S, ev.planet).name}`; }
  else if (addLead(S)) gift = 'a lead on a cache';
  else { const tip = Math.round(stageRate(S) * 10 * tradeMult(S)); earn(S, tip, 'rescue'); gift = `${fmt(tip)} credits`; }
  repAdd(S, e.gov, 1); callout(S, e, 'friend', { name: f.name }, true); emg(S, 'friend-returns'); saga(S, 'friend-returns', { name: f.name, gift });
  if (f.tips >= 2) S.friends = S.friends.filter(x => x !== f);
}
// Bounty hunters come for a captain a government wants badly enough.
function hunterTick(S) {
  if (S.t < (S.huntT || 0)) return;
  const [lo, hi] = COMBAT.huntEvery; S.huntT = S.t + (lo + S.rng() * (hi - lo)) * huntSooner(S) * (1 - RENOWN.hunter * Math.max(0, ...LAW_GOVS.map(g => hated(S, g)))); // (round ten: notoriety brings hunters oftener)
  if (S.hail || S.siege || S.duel || S.landings < 12 || S.t < (S.graceT || 0) || S.ents.some(e => e.hunter && !e.dead)) return;
  const gov = huntGov(S); if (!gov) return;
  const z = sized(S, ['kestrel', 'falcon', 'sentinel', 'aegis'], COMBAT.huntFrac * huntSize(S, gov) * fleetPower(S) / Math.max(1, powerOf(S.ship.d)));
  const e = spawnNpc(S, z.type, { gov: 'none', role: 'hunter', team: 'trader', scale: z.scale, byJump: true, name: `${makeName(S.rng)} ${['Vane', 'Krask', 'Morrow', 'Dray', 'Sable'][(S.rng() * 5) | 0]}` });
  e.hunter = gov; PIR(S).hunters++; e.hostileP = true; e.provoked = true; e.bounty = Math.round(stageRate(S) * 40); pilotFor(S, e); joinSquad(S, e, null);
  callout(S, e, 'hunter', { gov: GOVS[gov].short }, true); S.fx.push({ type: 'encounter', kind: 'hunter', e, x: e.x, y: e.y }); emg(S, 'bounty-hunter'); saga(S, 'bounty-hunter', { name: e.name, gov: GOVS[gov].name });
}
// Border systems change hands. S.control[sysId] = { gov, from, until }: the raiders who cleared it
// keep a patrol there, and its ports go short, until the owner comes back or the raiders tire.
const patrolGov = (S, sys) => { const c = S.control && S.control[sys.id]; return c ? c.gov : sys.gov; };
function borderTick(S) {
  const sys = sysOf(S), c = S.control && S.control[sys.id]; let home = 0, away = 0, awayGov = null;
  for (const e of S.ents) { if (e.dead || e.disabled || !e.war || e.ai.broken) continue; if (e.gov === sys.gov) home++; else if (c ? e.gov === c.gov : e.role === 'raid') { away++; awayGov = e.gov; } }
  if (!c) {
    if (!away || home || !LAW_GOVS.includes(sys.gov)) { sys.lostN = 0; return; }
    if ((sys.lostN = (sys.lostN || 0) + 1) < 2) return;
    sys.lostN = 0; const ctl = S.control || (S.control = {}), keys = Object.keys(ctl);
    if (keys.length >= COMBAT.controlMax) delete ctl[keys[0]];
    const [lo, hi] = COMBAT.controlT; ctl[sys.id] = { gov: awayGov, from: sys.gov, until: S.t + lo + S.rng() * (hi - lo) };
    for (const e of S.ents) if (e.role === 'raid' && e.gov === awayGov) { e.role = 'patrol'; e.occupier = true; e.ai.dest = pickWaypoint(S, e); }
    logMsg(S, `${GOVS[awayGov].short} raiders have driven the ${GOVS[sys.gov].short} patrol out of ${sys.name}. They hold the system.`, 'event'); S.fx.push({ type: 'control', sys: sys.id, gov: awayGov, from: sys.gov, taken: true });
    const pl = sys.planets.find(p => p.inhabited && !S.events.some(x => x.planet === p.id));
    if (pl && S.events.length < WORLD.eventsMax + 2) {
      const [el, eh] = WORLD.eventLife, kind = 'shortage';
      S.events.push({ id: UID++, kind, planet: pl.id, sys: sys.id, name: `${EVENTS[kind].name} on ${pl.name}`, desc: EVENTS[kind].desc, t0: S.t, until: S.t + el * 0.6 + S.rng() * (eh - el) * 0.4, known: true, left: 3, cause: 'occupation' });
      logMsg(S, `News: cut off, ${pl.name} is rationing. ${EVENTS[kind].desc}.`, 'event'); S.fx.push({ type: 'event', kind, sys: sys.id, planet: pl.id });
    }
    emg(S, 'border-falls'); saga(S, 'border-falls', { gov: GOVS[awayGov].short, from: GOVS[sys.gov].short });
    return;
  }
  // held: the owner tries to take it back, now and then; with no occupier left in the sky and the owner's ships in it, it is theirs again
  if (!away && home) return borderBack(S, sys, true);
  if (!home && S.rng() < 0.3 && S.ents.length < WORLD.maxAmbient + 6) { const n = 1 + (S.rng() < 0.5 ? 1 : 0); let L = null; for (let i = 0; i < n; i++) { const e = spawnPatrol(S, sys.gov, 'raid', { byJump: true, frac: 0.32, solo: true }); if (L) joinSquad(S, e, L); else { L = e; joinSquad(S, e, null); } } S.fx.push({ type: 'battle', gov: sys.gov, vs: c.gov }); }
  if (!away && S.rng() < 0.5) spawnPatrol(S, c.gov, 'patrol', { byJump: true });
}
function borderBack(S, sys, fought) {
  const c = S.control[sys.id]; if (!c) return; delete S.control[sys.id];
  for (const ev of S.events) if (ev.sys === sys.id && ev.cause === 'occupation') ev.until = Math.min(ev.until, S.t + 20);
  const here = sys.id === S.sysId, helped = here && fought && S.ents.some(e => e.dead && e.gov === c.gov && e.pdmg > 0);
  logMsg(S, `${sys.name} is back in ${GOVS[c.from].short} hands${fought ? '' : ': the raiders have gone home'}. The rationing will end.`, 'event'); S.fx.push({ type: 'control', sys: sys.id, gov: c.from, from: c.gov, taken: false });
  if (fought) { emg(S, 'border-retaken'); if (here) saga(S, 'border-retaken', { from: GOVS[c.from].short, helped }); }
  for (const e of S.ents) if (e.occupier && sys.id === S.sysId) { e.occupier = false; e.role = 'raid'; e.ai.raidT = 60; }
}
// A merchant that makes port where something is short eases it; one we saved is noticed doing it.
function reliefLands(S, e, pl) {
  const ev = S.events.find(x => x.planet === pl.id && (x.kind === 'famine' || x.kind === 'shortage' || x.kind === 'outbreak')); if (!ev) return;
  ev.relief = (ev.relief || 0) + (e.saved ? 2 : 1); if (ev.relief < 2 || ev.eased) return;
  ev.eased = true; ev.until = Math.min(ev.until, S.t + 40); emg(S, 'relief');
  logMsg(S, `${e.saved ? `The ${shipName(e)} you saved` : 'A supply ship'} makes ${pl.name}: the ${EVENTS[ev.kind].name.toLowerCase()} there is easing, and prices with it.`, 'event'); S.fx.push({ type: 'event', kind: ev.kind, sys: ev.sys, planet: ev.planet, eased: true });
  if (e.saved) { repAdd(S, pl.gov, 1); saga(S, 'relief', { port: pl.name, event: EVENTS[ev.kind].name.toLowerCase() }); }
}
// Hulks draw scavengers: a passing hauler turns aside for one that nobody has claimed.
function scavTick(S) {
  const hulk = S.ents.find(e => e.disabled && !e.dead && !e.captured && !e.mission && !e.claimed && (e.adrift || 0) > 18 && !(S.hail && S.hail.ent === e) && (S.mode !== 'space' || !S.ship.d.board || dist(e, S.ship) > 700 || e.hulk));
  if (!hulk) return;
  let best = null, bd = 3200;
  for (const e of S.ents) { if (e.dead || e.disabled || e.role !== 'trader' || e.convoy || e.escort || e.stranded || e.stricken || e.distress || e.friend || e.ai.scav || !(e.type === 'hauler' || e.type === 'freighter')) continue; if (S.t - (e.lastHitT ?? -99) < 14) continue; const d = dist(e, hulk); if (d < bd) { bd = d; best = e; } }
  if (best) { best.ai.scav = hulk; best.ai.scavT = 0; hulk.claimed = true; }
}
// Once a second: fights nobody arranged.
function emergentTick(S) {
  const sh = S.ship, inFight = S.t - (sh.lastHitT || -99) < 4 || (S.foe && !S.foe.disabled && S.t - (S.foe.lastHitT || -99) < 4);
  if (!inFight) return;
  // somebody else is shooting at what is shooting at us; or two of our enemies are shooting each other
  let ally = null, cross = null;
  for (const e of S.ents) {
    if (e.dead || isMine(S, e) || S.t - (e.lastHitT || -99) > 4 || (e.x - sh.x) ** 2 + (e.y - sh.y) ** 2 > 2200 * 2200) continue;
    const by = e.lastHit; if (!by || by.dead || isMine(S, by) || by === e) continue;
    const eh = hostileToPlayer(S, e), bh = hostileToPlayer(S, by);
    if (eh && !bh && !ally && by.role !== 'trader') ally = by; if (eh && bh && !cross) cross = [e, by];
  }
  if (ally && emg(S, 'ally-joins', 45)) saga(S, 'ally-joins', { name: aShip(ally) });
  if (cross && emg(S, 'three-way', 60)) { const nm = e => e.team === 'pirate' ? 'pirates' : e.hunter ? 'a bounty hunter' : GOVS[e.gov] ? `the ${GOVS[e.gov].short} patrol` : 'strangers'; saga(S, 'three-way', { sides: `us, ${nm(cross[0])} and ${nm(cross[1])}, every side shooting at the other two` }); }
}
// A story boss does not come alone, and does not fight the same way twice: escorts first while it
// stands off, in person and enraged below half hull, and a last throw when it is nearly gone.
function bossSetup(S, p, m) {
  p.boss = { phase: 1, t0: S.t }; p.hullMax *= COMBAT.bossHullCut; p.hull *= COMBAT.bossHullCut; joinSquad(S, p, null);
  for (let i = 0; i < 2; i++) { const f = spawnPirate(S, null, null, { force: true, frac: COMBAT.bossEscort }); if (!f) continue; f.x = p.x + (i ? 160 : -160); f.y = p.y + 120; f.bossGuard = true; f.forBoss = true; joinSquad(S, f, p); f.ai.screen = false; }
  S.fx.push({ type: 'phase', boss: p, n: 1, name: shipName(p) }); S.encounter = { kind: 'boss', t0: S.t, id: p.id, phase: 1 };
}
function bossTick(S, e) {
  const b = e.boss, hf = e.hull / e.hullMax, guards = S.ents.some(x => x.bossGuard && !x.dead && !x.disabled && !x.ai.broken);
  const st = e.mission && e.mission.story ? storyTxt(S, e.mission.story - 1) : null, own = n => st ? (n === 1 ? st.taunt : (st.phases || [])[n - 1]) || '' : '';
  const to = n => { b.phase = n; S.fx.push({ type: 'phase', boss: e, n, name: shipName(e) }); callout(S, e, 'boss' + n, { name: shipName(e), say: own(n) }, true); if (S.encounter && S.encounter.kind === 'boss') S.encounter.phase = n; e.ai.mvT = 0; };
  if (b.phase === 1) {
    if (!b.said && e.target) { b.said = true; callout(S, e, 'boss1', { name: shipName(e), say: own(1) }, true); }
    if (!guards || hf < 0.8 || (e.target && S.t - (b.engT || (b.engT = S.t)) > 30)) { to(2); if (hf < 0.5) { e.rage = COMBAT.bossRage; e.canBoost = true; } }
    return;
  }
  if (b.phase === 2 && hf < 0.5 && !e.rage) { e.rage = COMBAT.bossRage; e.canBoost = true; if (e.style !== 'capital') e.style = 'ace'; callout(S, e, 'boss2', { name: shipName(e), say: own(2) }, true); S.fx.push({ type: 'phase', boss: e, n: 2, name: shipName(e), enraged: true }); saga(S, 'boss-phase', { name: shipName(e) }); }
  if (b.phase === 2 && hf < 0.2) { to(3); if (e.style !== 'capital') { e.ai.cornered = true; } e.rage = COMBAT.bossRage * 1.1; }
}
// Killing pirates on a haven's doorstep brings out what the haven has (in place of the next crew that would have wandered in).
function havenDefence(S, tgt) {
  const sys = sysOf(S); if (sys.gov !== 'pir' || S.t < (sys.havenT || 0) || S.mode !== 'space') return;
  const pl = sys.planets.find(p => p.inhabited && dist(p, tgt) < 2000); if (!pl) return;
  sys.havenT = S.t + 90; let L = null, n = 0;
  for (let i = 0; i < 2; i++) { const e = spawnPirate(S); if (!e) break; e.x = pl.x + (S.rng() - 0.5) * 160; e.y = pl.y + (S.rng() - 0.5) * 160; e.spawn = 'launch'; S.fx.push({ type: 'npclaunch', x: e.x, y: e.y, e }); e.target = S.ship; if (L) joinSquad(S, e, L); else { L = e; joinSquad(S, e, null); } n++; }
  if (!n) return;
  S.spawnT = Math.max(S.spawnT, 30); S.encounter = { kind: 'havendefence', t0: S.t, planet: pl.id }; S.fx.push({ type: 'encounter', kind: 'havendefence', e: L, x: pl.x, y: pl.y, planet: pl.id });
  logMsg(S, `${pl.name} sends out its own to answer for that.`, 'combat'); emg(S, 'haven-defence');
}
// The flagship is losing, in the space of a government that knows it: the patrol comes in.
function lastStand(S, active) {
  const sys = sysOf(S), sh = S.ship; if (!LAW_GOVS.includes(sys.gov) || S.rep[sys.gov] < COMBAT.lastStandRep || S.t < (sys.standT || 0) || S.duel || S.siege) return false;
  if (S.control && S.control[sys.id]) return false;
  sys.standT = S.t + COMBAT.lastStandCd; if (S.rng() > COMBAT.lastStand * (1 + RENOWN.aid * loved(S, sys.gov)) || S.ents.length > WORLD.maxAmbient + 6) return false;
  let jp = null, bd = Infinity; for (const l of sys.links) { const p = jumpPoint(S, S.sysId, l), d = dist(sh, p); if (d < bd) { bd = d; jp = p; } }
  const n = active.length > 2 ? 2 : 1; let L = null;
  for (let i = 0; i < n; i++) {
    const e = spawnPatrol(S, sys.gov, 'patrol', { at: { x: sh.x + (jp.x - sh.x) * 0.45, y: sh.y + (jp.y - sh.y) * 0.45 }, frac: 0.36, solo: true });
    e.spawn = 'jump'; e.ang = Math.atan2(sh.y - e.y, sh.x - e.x); e.vx = Math.cos(e.ang) * e.d.speed; e.vy = Math.sin(e.ang) * e.d.speed; S.fx.push({ type: 'npcjump', dir: 'in', x: e.x, y: e.y, ang: e.ang, e });
    e.cavalry = true; e.target = active[i % active.length]; e.ai.scanT = 3; if (L) joinSquad(S, e, L); else { L = e; joinSquad(S, e, null); }
  }
  callout(S, L, 'cavalry', { gov: GOVS[sys.gov].short, ship: SHIPS[sh.type].name }, true); S.fx.push({ type: 'encounter', kind: 'laststand', e: L, x: L.x, y: L.y });
  S.encounter = { kind: 'laststand', t0: S.t }; emg(S, 'last-stand'); saga(S, 'last-stand', { gov: GOVS[sys.gov].short });
  return true;
}
// A quiet stretch: the engineer, the mate, or the captain's own thoughts. Never when time is being
// hurried, never more than once in five minutes, and only when the log has been silent a while.
function quietTalk(S) {
  if (S.mode !== 'space' || (S.speed || 1) > 2 || S.t < (S.museT || 0) || S.hail || S.foe || S.t - ((S.log[0] || {}).t || 0) < 150) return;
  S.museT = S.t + 300; const n = S.stats.museN = (S.stats.museN || 0) + 1, kind = ['crew.engineer', 'muse', 'crew.mate'][n % 3];
  const text = tell(S, kind, { order: S.policy, ship: SHIPS[S.ship.type].name, system: sysOf(S).name, galaxy: S.gal.name }, '', 'crew'); if (text) S.fx.push({ type: 'banter', kind, text });
}
// Afterburner heat, shield recharge, ion charge: every ship, every tick.
function systemsStep(S, e, dt) {
  gearStep(S, e, dt);
  e.ionEng = S.t < (e.ionT || 0) && e.ionSys === 'engines'; e.limp = S.t < (e.limpT || 0);
  e.heatOn = e === S.ship ? !!(S.foe && !S.foe.disabled) || !!S.ap.flee || S.t - (e.lastHitT ?? -99) < 6 : e.escort ? !!e.target : true;
  if (e.burst && e.heatOn) { e.heat = (e.heat || 0) + COMBAT.heatUp * dt; if (e.heat >= 1) { e.heat = 1; e.hot = true; } }
  else if (e.heat > 0) { e.heat = Math.max(0, e.heat - COMBAT.heatDown * dt); if (e.hot && e.heat < COMBAT.heatResume) e.hot = false; }
  if (e.ionC > 0) e.ionC = Math.max(0, e.ionC - 0.012 * dt);
  if (e === S.ship) return;
  if (e.shield < e.shieldMax && !e.disabled && S.t - (e.lastHitT ?? -99) > COMBAT.restT && S.t > (e.breakT || 0)) e.shield = Math.min(e.shieldMax, e.shield + e.shieldMax * COMBAT.npcRegen * (e.regenK || 1) * dt);
}
const ionOut = (S, e, sys) => S.t < (e.ionT || 0) && e.ionSys === sys;

// ---------------------------------------------------------------- the player's captain
// The captain flies by the order given: a hunter gets on the tail of anything that turns slower
// and jousts with what does not; a trader keeps the range open and lets the turrets work; an
// explorer makes passes and never sits still.
// How the captain flies this fight: by the hull under him and the ship in front of him, not by his standing order, and not the same way twice running.
// A trader's capital ship bears and broadsides if her guns are in turrets (otherwise nose on). Anything else gets on the tail of a ship that turns slower
// than she does; a long-gunned hull stands off from a shorter-ranged one; and against a ship as nimble as herself she takes one of the ways her hull
// can fly (COMBAT.captainStyles: firing passes, a circle, or a pass and a reversal), drawn once per opponent so it holds for the fight.
function captainStyle(S, foe) {
  const sh = S.ship, d = sh.d, base = ARCH[sh.type] || 'brawler', turrets = d.turretDps > d.dps * 0.5;
  if (base === 'capital') return S.policy === 'trader' && turrets ? 'capital' : 'gunner'; // (as it was: the big hulls' fights were measured that way)
  const slow = foe.d.turn < d.turn * 0.85;
  if (base === 'gunner') return turrets ? 'capital' : slow && S.policy === 'hunter' ? 'brawler' : 'gunner'; // a hauler is a hauler
  if (slow) return 'brawler';
  if (base === 'sniper') { const R = ranges(sh), Rf = ranges(foe); if (R.gun > Rf.far * 1.15 && foe.d.speed < d.speed * 1.25) return 'sniper'; }
  const menu = COMBAT.captainStyles[base] || COMBAT.captainStyles.brawler; let u = (hashStr('cs:' + S.seed + ':' + foe.id) % 1000) / 1000;
  for (const [style, w] of menu) { if (u < w) return style; u -= w; }
  return base;
}
// Which enemy first: the nearest, but a missile boat, a cripple or whoever is on an escort counts as nearer,
// the one already engaged is kept unless something is clearly better, and a hulk waits until the shooting stops.
function pickFoe(S, seek, live) {
  const sh = S.ship, board = !!sh.d.board, cur = S.foe; let best = null, bs = seek;
  for (const o of S.ents) {
    if (o.dead || o.drone || !hostile(S, sh, o)) continue;
    if (o.disabled) { if (!board) continue; }
    else if (o.ignoreT > S.t || !(o.mission || Math.hypot(o.x, o.y) < SYSTEM_RADIUS * 1.3)) continue;
    let d = dist(sh, o);
    // something we are already fighting is not dropped because it has opened the range for a moment
    if (d >= (o === cur && !o.disabled && (S.t - (o.lastHitT ?? -99) < 6 || S.t - (S.ap.foeIn ?? -99) < FLIGHT.foeHold) ? Math.max(seek, 1900) : seek)) continue; // (nor for the few seconds a pass carries her out past it: FLIGHT.foeHold)
    if (o.disabled) d *= live ? 2.2 : 1;
    else {
      if (ranges(o).mis) d *= 0.75;
      if (o.caller) d *= 0.4; // (round ten: the one calling for backup, first)
      if (o.jam) d *= 0.6; else if (o.torp || o.carrier) d *= 0.8; // the ship that holds the drive, the bomber, the carrier: first
      if (o.hull + o.shield < (o.hullMax + o.shieldMax) * 0.35) d *= 0.7;
      if (o.target && o.target !== sh && isMine(S, o.target)) d *= 0.8;
      if (o.ai.broken) d *= 1.3;
    }
    if (o === cur) d *= 0.7;
    if (d < bs || !best) { bs = d; best = o; }
  }
  return best;
}
function captainFight(S, sh, foe, dt, active) {
  const ap = S.ap, ai = sh.ai;
  if (!sh.pilot) { sh.pilot = { ...DOCTRINE.player, breakAt: 0 }; sh.lead = null; sh.wing = []; }
  sh.arch = 'captain'; sh.canBoost = !!sh.d.burst; sh.style = captainStyle(S, foe);
  if (ai.styleWas !== sh.style) { ai.styleWas = sh.style; ai.mv = null; ai.mvT = 0; }
  // break off to recharge when the shield is gone and the hull is going, if we can open the range; then come back
  if (S.t < (ai.restT || 0)) {
    let cx = 0, cy = 0, n = 0, nearD = Infinity; for (const e of active) { const d = dist(sh, e); if (d < 1800) { cx += e.x; cy += e.y; n++; nearD = Math.min(nearD, d); } }
    if (!n || sh.shield > sh.shieldMax * 0.6 || S.t > ai.restT - 0.05) { ai.restT = 0; ai.restRock = null; ai.restCd = S.t + 22; ai.mv = null; ai.mvT = 0; if (n) callout(S, sh, 'reengage'); }
    else {
      if (ai.restRock) { // asteroid fields: behind the rock, with the rock between us and them, until the shield is back
        setIntent(S, sh, 'take-cover'); ap.note = 'Taking cover behind an asteroid to recharge shields';
        const p = coverPoint(sh, ai.restRock, cx / n, cy / n), d = steerTo(sh, p.x, p.y, dt, { stop: 16 }); if (d > 320 && sh.d.burst) sh.burst = 1;
        moveShip(sh, dt); const near = nearestHostile(S, sh, 800); if (near && !near.disabled) fireWeapons(S, sh, near, dt);
        return;
      }
      setIntent(S, sh, 'breakoff'); ap.note = 'Breaking off to recharge shields';
      turnToward(sh, Math.atan2(sh.y - cy / n, sh.x - cx / n), dt); sh.thrust = 1; if (sh.d.burst) sh.burst = 1;
      moveShip(sh, dt); const near = nearestHostile(S, sh, 800); if (near && !near.disabled) fireWeapons(S, sh, near, dt);
      return;
    }
  } else if (sh.shieldMax > 0 && sh.shield <= sh.shieldMax * 0.04 && sh.hull < sh.hullMax * 0.62 && S.t > (ai.restCd || 0) && !S.duel
    && active.length && active.every(e => e.d.speed * (e.canBoost ? 1.2 : 1) < sh.d.speed * (sh.d.burst ? 1.5 : 0.95) || dist(sh, e) > 900)) {
    ai.restT = S.t + 9; ai.restRock = null; callout(S, sh, 'breakoff'); emg(S, 'captain-breakoff');
  } else if (ROCKS_NOW && ROCKS_NOW.length && sh.shieldMax > 0 && sh.shield <= sh.shieldMax * 0.04 && sh.hull < sh.hullMax * ROCKS.cover.hull && S.t > (ai.restCd || 0) && !S.duel && active.length) {
    // asteroid fields: no room to open the range, but a rock is near: that will do as well
    const k = coverRock(sh, ROCKS.cover.captainNear);
    if (k) { ai.restT = S.t + 9; ai.restRock = k; callout(S, sh, 'cover', { say: 'Putting that rock between us and them.' }); emg(S, 'captain-cover'); S.fx.push({ type: 'rockcover', e: sh, rock: k.id, x: k.x, y: k.y, own: true }); S.stats.covers = (S.stats.covers || 0) + 1; }
  }
  // second wind, once a fight: emergency power to the shields, and the afterburner cold again for one more run through them
  const F = S.fight;
  if (F && !F.wind && sh.shieldMax > 0 && sh.shield <= 0 && sh.hull < sh.hullMax * COMBAT.windHull && F.odds < 0.55) {
    F.wind = true; sh.shield = sh.shieldMax * COMBAT.windShield; sh.breakT = 0; sh.heat = 0; sh.hot = false; ai.restT = 0;
    S.fx.push({ type: 'secondwind', e: sh, kind: 'shields', x: sh.x, y: sh.y, own: true }); callout(S, sh, 'wind', { say: loreLine('call.reengage', {}, 'Emergency power to the shields!') }, true); fightWhy(S, foe, 'secondwind'); S.stats.winds = (S.stats.winds || 0) + 1;
  }
  fly(S, sh, foe, dt);
}
// ================================================================ the fight as a whole
// S.fight while the flagship is engaged: { t0, odds (0..1, our chance by the sums), lead ('us' | 'them' | 'even'),
// swings, phase ('opening' | 'trading' | 'turning' | 'closing'), foes, allies, min, max, wind }. Refreshed five
// times a second. fx `swing { to, why, odds }` when the lead changes hands, `fightEnd { result, t, swings, loot, closest }`
// when it is over; S.lastFight keeps the last one, S.stats.fights the tallies.
// What each nerve measured out at, per order: income against steady, hours per ship lost (0 = none lost in the 36 hours measured), beatings an hour.
// Measured, not targets: tests/ledger.mjs, galaxy 1, the first six hours, six seeds a cell (steady trader and explorer: twelve).
const NERVE_EXPECT = {
  // (round nine, seven nations: tests/ledger.mjs, galaxy 1, six hours, four seeds a cell = 24 h; steady and bold r9/c2_ledger_*.txt, cautious r9/c4_ledger_cautious.txt.
  //  lossEveryH = 1 / ((beatings + losses) an hour x COMBAT.deathChance). Noisy: a second bold run moved bold income by a fifth.)
  cautious: { trader: { income: 0.8, lossEveryH: 20, beatingsPerH: 0.21 }, explorer: { income: 0.76, lossEveryH: 31, beatingsPerH: 0.08 }, hunter: { income: 0.65, lossEveryH: 15, beatingsPerH: 0.25 } },
  steady:   { trader: { income: 1, lossEveryH: 7.5, beatingsPerH: 0.54 }, explorer: { income: 1, lossEveryH: 8.6, beatingsPerH: 0.54 }, hunter: { income: 1, lossEveryH: 5.5, beatingsPerH: 0.79 } },
  bold:     { trader: { income: 1.03, lossEveryH: 4.8, beatingsPerH: 0.92 }, explorer: { income: 1.62, lossEveryH: 7.4, beatingsPerH: 0.63 }, hunter: { income: 1.23, lossEveryH: 4.3, beatingsPerH: 0.96 } },
};
// Cornered: the drive is locked for a few seconds (S.cornered = { until, why: 'ion' | 'ambush' }), so there is no jump and no running.
function corner(S, why) {
  if (S.cornered && S.t < S.cornered.until) return;
  const ct = why === 'caught' ? (COMBAT.caughtT[S.policy] ?? COMBAT.corneredT) : COMBAT.corneredT;
  S.cornered = { until: S.t + ct, why, t0: S.t }; if (S.ap.phase === 'jumping') { S.ap.phase = 'fly'; S.ap.timer = 0; }
  S.fx.push({ type: 'cornered', why, t: ct, x: S.ship.x, y: S.ship.y }); emg(S, 'cornered', 30); S.stats.cornered = (S.stats.cornered || 0) + 1;
}
function fightWhy(S, who, why) { const F = S.fight; if (F) { F.why = why; F.whyT = S.t; F.whyUs = who === S.ship || (who && isMine(S, who)); } }
function fightTick(S, dt) {
  S.fightT = (S.fightT || 0) - dt; if (S.fightT > 0) return; S.fightT = 0.2;
  const sh = S.ship; let F = S.fight, td = 0, th = 0, tt = 0, nf = 0, hot = false;
  for (const e of S.ents) {
    if (e.dead || e.disabled || e.ai.broken || !hostileToPlayer(S, e) || isMine(S, e)) continue;
    if ((e.x - sh.x) ** 2 + (e.y - sh.y) ** 2 > 2300 * 2300) continue;
    const on = (e.target && isMine(S, e.target)) || e === S.foe || S.t - (e.lastHitT ?? -99) < 5; if (!on) continue;
    if (e.oddsK) { tt += e.d.dps * (1 + (COMBAT.npcGun - 1) * 0.5) * (e.hull + e.shield) * e.oddsK * TITANS.even; nf++; if (S.t - (e.lastHitT ?? -99) < 5 && e.pdmg > 0) hot = true; continue; } td += e.d.dps * (1 + (COMBAT.npcGun - 1) * 0.5); th += e.hull + e.shield; nf++; if (S.t - (e.lastHitT ?? -99) < 5 && e.pdmg > 0) hot = true;
  }
  if (S.t - (sh.lastHitT ?? -99) < 5) hot = true;
  if (!F) {
    if (!nf || S.mode !== 'space') { if (S.skirmish) { S.stats.skirmishes = (S.stats.skirmishes || 0) + 1; S.fx.push({ type: 'skirmishEnd', t: S.t - S.skirmish.t0 }); S.skirmish = null; } return; }
    if (!hot) return;
    // something we are sure of beating is a skirmish: the turrets deal with it and nobody calls it a fight
    { const m0 = fleetSums(S), o0 = m0.dps * m0.hp / (m0.dps * m0.hp + td * th + tt + 1);
      if (o0 > COMBAT.skirmishOdds) { for (const e of S.ents) if (!e.dead && hostileToPlayer(S, e)) e.trash = true; if (!S.skirmish) { S.skirmish = { t0: S.t, foes: nf, odds: o0 }; S.fx.push({ type: 'skirmish', foes: nf, x: sh.x, y: sh.y }); } else { S.skirmish.foes = nf; S.skirmish.odds = o0; } return; } }
    S.skirmish = null; for (const e of S.ents) e.trash = false;
    F = S.fight = { t0: S.t, odds: 0.5, lead: 'even', swings: 0, phase: 'opening', foes: nf, allies: 0, min: 1, max: 0, wind: false, quiet: 0, kills0: S.stats.kills, loot0: (S.stats.by.bounty || 0), foes0: nf, why: null };
    S.fx.push({ type: 'fightStart', foes: nf, x: sh.x, y: sh.y });
  }
  if (!nf) { F.quiet += 0.2; if (F.quiet > 3.5) fightOver(S, S.stats.kills > F.kills0 || F.routed || S.ents.some(e => e.disabled && e.pdmg > 0 && !e.hulk) ? 'won' : S.ap.flee ? 'fled' : 'drawn'); return; }
  F.quiet = 0;
  const m = fleetSums(S), U = m.dps * m.hp, T = td * th + tt, odds = U / (U + T + 1);
  F.odds = odds; F.foes = nf; F.foesMax = Math.max(F.foesMax || 0, nf); F.allies = S.ents.reduce((a, e) => a + (e.escort && !e.dead ? 1 : 0), 0); F.min = Math.min(F.min, odds); F.max = Math.max(F.max, odds);
  const lead = odds > (F.lead === 'us' ? 0.5 : COMBAT.leadBand[1]) ? 'us' : odds < (F.lead === 'them' ? 0.5 : COMBAT.leadBand[0]) ? 'them' : F.lead === 'even' ? 'even' : F.lead;
  if (lead !== F.lead) {
    if (F.lead !== 'even') { F.swings++; F.swingT = S.t; S.fx.push({ type: 'swing', to: lead, why: F.why && S.t - F.whyT < 6 ? F.why : (lead === 'us' ? 'guns' : 'hits'), odds, x: sh.x, y: sh.y }); }
    F.lead = lead;
  }
  if (lead === 'them' && !F.cav && S.t - F.t0 > 8 * (1 - RENOWN.aidSooner * loved(S, sysOf(S).gov))) { F.cav = true; const act0 = S.ents.filter(e => !e.dead && !e.disabled && hostileToPlayer(S, e) && dist(e, sh) < 2300); if (act0.length && lastStand(S, act0)) fightWhy(S, S.ship, 'cavalry'); }
  if (lead === 'them' && S.t - F.t0 > 6) friendFavour(S);
  const t = S.t - F.t0;
  F.phase = odds > 0.85 || odds < 0.15 ? 'closing' : S.t - (F.swingT ?? -99) < 6 ? 'turning' : t < 4 && !F.swings ? 'opening' : 'trading';
}
function fightOver(S, result) {
  const F = S.fight; if (!F) return; S.fight = null;
  const t = S.t - F.t0 - (result === 'won' || result === 'drawn' ? Math.min(3.5, F.quiet) : 0), loot = Math.round((S.stats.by.bounty || 0) - F.loot0), serious = F.min < 0.7;
  const st = S.stats.fights || (S.stats.fights = { n: 0, won: 0, lost: 0, drawn: 0, fled: 0, died: 0, serious: 0, seriousLost: 0, swings: 0, longest: 0, closest: 1, secs: 0, low: 0 });
  st.n++; st[result] = (st[result] || 0) + 1; st.swings += F.swings; st.secs += t; st.longest = Math.max(st.longest, Math.round(t));
  if (serious && t > 20) { st.long = (st.long || 0) + 1; if (F.swings) st.longSwung = (st.longSwung || 0) + 1; }
  if (serious) { st.serious++; st.seriousSecs = (st.seriousSecs || 0) + t; if (F.swings) st.seriousSwung = (st.seriousSwung || 0) + 1; if (result !== 'won') st.seriousLost++; } if (result === 'won') st.closest = Math.min(st.closest, +F.min.toFixed(2)); if (F.lowHull) st.low++;
  S.lastFight = { result, t: Math.round(t * 10) / 10, swings: F.swings, loot, closest: +F.min.toFixed(2), foes: F.foesMax || F.foes0, sys: S.sysId, at: S.t };
  S.fx.push({ type: 'fightEnd', result, t: S.lastFight.t, swings: F.swings, loot, closest: S.lastFight.closest, foes: S.lastFight.foes });
  if (result === 'won' && F.min < 0.3 && F.swings && emg(S, 'comeback', 120)) saga(S, 'comeback', { n: F.swings });
  if (F.swarm >= 2 && result !== 'lost' && result !== 'died' && emg(S, 'sp-insect-held')) saga(S, 'swarm-held', { n: F.swarm });
}
// Beaten: the flagship strikes. The victors take what they want and go; we limp for port.
function beaten(S, by) {
  const sh = S.ship; sh.hull = sh.hullMax * COMBAT.beatenHull; sh.shield = 0; sh.spareT = S.t + 8; sh.limpT = S.t + COMBAT.limpT; sh.heat = 0; S.beatenT = S.t;
  S.stats.defeats = (S.stats.defeats || 0) + 1; if (S.hail && (S.hail.tale || S.hail.kind === 'tale')) S.hailHeld = { hail: S.hail, t: S.t, why: 'beaten' }; S.hail = null; // (round fourteen: a story card is held over a beating too)
  const crab = !!by && by.species === 'crust' && !!by.doc8 && !by.mission; // salvagers want the ship, not what is in her
  let tons = 0; for (const [k, c] of Object.entries(sh.cargo)) if (c.mission == null && !crab) { tons += c.tons; delete sh.cargo[k]; }
  const purse = crab ? 0 : Math.round(Math.min(S.credits * COMBAT.beatenPurse, stageRate(S) * COMBAT.beatenSecs)); if (purse > 0) earn(S, -purse, 'tribute');
  const data = sh.data || 0; if (data) { sh.data = Math.round(data * 0.5); }
  let lostEscort = null; const esc = S.ents.filter(e => e.escort && !e.dead);
  if (esc.length && Math.random() < COMBAT.beatenEscort) { lostEscort = esc.reduce((a, b) => b.hull < a.hull ? b : a, esc[0]); const nm = lostEscort.escort.name; killShip(S, lostEscort, by); lostEscort = nm; }
  // a fitting blown off its bay (the renderer shows the empty mount: fx `bayLost { slot, id }`)
  let bayLost = null;
  if (crab || Math.random() < COMBAT.bayLoss) { const full = sh.bays.filter(b => b.id); if (full.length > 1) { const b = full[(Math.random() * full.length) | 0], id = b.id, order = sh.bays.map(x => x.id); order[b.slot] = null; sh.outfits.splice(sh.outfits.indexOf(id), 1); syncBays(sh, order); refreshShip(sh, S); sh.hull = sh.hullMax * COMBAT.beatenHull; sh.shield = 0; bayLost = { slot: b.slot, id, name: OUTFITS[id].name }; sh.bays[b.slot].blown = true; S.fx.push({ type: 'bayLost', slot: b.slot, id, x: sh.x, y: sh.y }, { type: 'bayblown', e: sh, slot: b.slot, id, x: sh.x, y: sh.y }); S.stats.baysLost = (S.stats.baysLost || 0) + 1; } }
  { const g = sysOf(S).gov; if (LAW_GOVS.includes(g)) repAdd(S, g, COMBAT.beatenRep); }
  // the victor remembers, and will say so next time
  if (by && by.team === 'pirate' && !by.nem && !by.mission && !by.dead) { const list = S.nemeses || (S.nemeses = []); if (list.length >= COMBAT.nemesisMax) list.shift(); if (!by.name) by.name = `${makeName(S.rng)} ${NEMESIS_NAMES[(S.rng() * NEMESIS_NAMES.length) | 0]}`; const nem = { id: UID++, name: by.name, type: by.type, tier: by.tier || 1, escapes: 0, kills: 0, beatUs: 1, nextT: S.t + 500 + Math.random() * 500, spk: by.speaker && by.speaker.id != null ? by.speaker.id : null }; list.push(nem); by.nem = nem; }
  else if (by && by.nem) by.nem.beatUs = (by.nem.beatUs || 0) + 1;
  const who = by ? (by.name && !classNamed(by.name) ? by.name : THE(by.name || shipName(by))) : 'them', law = !!by && by.team !== 'pirate'; // (round fourteen: a class for a name takes its article: "to the Oolan Drifter")
  for (const e of S.ents) { if (e.dead || !hostileToPlayer(S, e)) continue; e.target = null; if (e.team === 'pirate') { e.truce = true; e.hostileP = false; } else { e.hostileP = false; e.yielded = !e.mission && !e.siege; if (e.siege) e.ai.leave = true; } }
  if (S.siege) siegeFail(S);
  const towed = !law && LAW_GOVS.includes(sysOf(S).gov) && S.rep[sysOf(S).gov] >= COMBAT.lastStandRep && S.ents.some(e => e.law && e.gov === sysOf(S).gov && !e.dead && dist(e, sh) < 3500);
  if (towed) sh.limpT = S.t + 8;
  tell(S, 'log.beaten', { name: who, n: tons, amount: purse, ship: SHIPS[sh.type].name }, `Beaten. The ${SHIPS[sh.type].name} surrenders to ${who}${tons ? `: ${tons}t of cargo` : ''}${purse ? `${tons ? ' and' : ':'} ${fmt(purse)}` : ''}${tons || purse ? ' go across' : ''}${lostEscort ? `, and the ${lostEscort} is lost covering us` : ''}${bayLost ? `. The ${bayLost.name} is shot off its mount` : ''}. ${towed ? 'A patrol takes us in tow.' : 'Drive damaged; limping for port.'}`, 'combat');
  S.fx.push({ type: 'beaten', by, x: sh.x, y: sh.y, cargo: tons, credits: purse, escort: lostEscort, towed, bay: bayLost });
  if (S.chase) { S.fx.push({ type: 'chaseEnd', result: 'caught', t: S.t - S.chase.t0 }); S.chase = null; }
  S.lastBeating = { t: S.t, by: who, cargo: tons, credits: purse, escort: lostEscort, bay: bayLost, sys: S.sysId };
  if (S.fight) S.fight.lowHull = true; fightOver(S, 'lost'); emg(S, 'beaten'); saga(S, 'beaten', { name: who, n: tons, amount: fmt(purse) });
  S.graceT = Math.max(S.graceT || 0, S.t + 75); S.spawnT = Math.max(S.spawnT, 75); S.cautionT = S.t + COMBAT.cautionT * (nerveOf(S).cautionK ?? 1);
  (S.avoid || (S.avoid = {}))[S.sysId] = S.t + COMBAT.avoidT; S.beats = (S.beats || []).filter(t => S.t - t < COMBAT.beatWindow).concat(S.t).slice(-6); // he will route round this place for a while, and what he meets next is eased
  if (!S.manual) { S.ap.flee = true; S.ap.needPort = true; S.ap.standT = 0; if (S.policy === 'hunter') (S.huntDry || (S.huntDry = {}))[S.sysId] = S.t + 600; }
  if (by && by.shellClaim && sh.bays.filter(b => b.id).length > 1) stripBay(S); // (round ten: a Tolm crew that claimed a famous hull as its shell strips her harder)
  renownDefeat(S, by);
  beatenBy(S, by, bayLost);
}
function stepPlayer(S, dt) {
  const sh = S.ship, ap = S.ap;
  sh.burst = 0;
  if (sh.dead) return;
  // regen
  // (under fire the recharge is slowed by as much as the guns are: COMBAT.pace. Out of it for restT seconds, it is the old rate.)
  const rk = S.t - (sh.lastHitT ?? -99) > COMBAT.restT ? 1 : COMBAT.pace * tough(sh);
  if (sh.shield < sh.shieldMax && S.t > (sh.breakT || 0)) sh.shield = Math.min(sh.shieldMax, sh.shield + sh.shieldMax * 0.035 * sh.d.regen * rk * dt);
  if (sh.d.mend && sh.hull < sh.hullMax) sh.hull = Math.min(sh.hullMax, sh.hull + sh.hullMax * sh.d.mend * rk * dt);
  if (sh.d.scoop && S.mode === 'space') { const sd = Math.hypot(sh.x, sh.y); if (sd < 900) sh.fuel = Math.min(sh.d.fuel, sh.fuel + 12 * dt); }
  if (S.towed) { towedStep(S, dt); return; }
  // who is out there, and can we take them?
  const patrol = !!(ap.goal && ap.goal.patrol);
  const active = [];
  for (const e of S.ents) if (!e.dead && !e.disabled && !e.escort && !e.convoy && !e.drone && hostileToPlayer(S, e) && dist(sh, e) < 2600) active.push(e);
  const odds = fightOdds(S, active);
  // a bold captain goes after a named killer wherever in the system it is (S.ap.hunting = its id while he does): that bounty is what his nerve is for
  let quarry = null; if (nerveOf(S).hunt && !S.manual && !sh.limp && sh.hull > sh.hullMax * 0.6 && !S.contest) for (const e of S.ents) if (e.dread && !e.dead && !e.disabled && !e.truce && hostileToPlayer(S, e) && !((e.titan || e.cap) && fullOdds(S, e) < TITANS.huntOdds)) { quarry = e; break; }
  ap.hunting = quarry ? quarry.id : null;
  const seek = patrol || quarry || S.duel ? 9000 : S.policy === 'hunter' && odds >= ECON.engageOdds ? 2400 : S.policy === 'explorer' ? 800 : 1300;
  // never chase out of the system, nor after something we have already failed to catch
  let foe = pickFoe(S, seek, active.length > 0);
  if (foe && !S.manual && orders(S).raid === 'none' && !defending(S, foe)) foe = null;
  if (foe && !foe.disabled && !foe.titan) {
    const hp = foe.hull + foe.shield, ch = ap.chase && ap.chase.id === foe.id ? ap.chase : (ap.chase = { id: foe.id, t: S.t, hp });
    if (hp < ch.hp - 0.5) { ch.hp = hp; ch.t = S.t; }
    else if (S.t - ch.t > ECON.chaseT * (dist(sh, foe) < 500 ? 2.5 : 1)) { foe.ignoreT = S.t + 60; ap.chase = null; foe = null; }
  }
  S.sel = foe || S.sel; S.foe = foe; sh.target = foe && !foe.disabled ? foe : null; if (foe && dist(sh, foe) < seek) ap.foeIn = S.t;
  ap.seek = seek; // how far the captain is looking for a fight (for the camera)
  if (S.manual && ap.phase !== 'jumping' && ap.phase !== 'landing') return stepManual(S, dt, foe); // (her own jump and landing run their course below with the helm still hers)
  if (ap.phase === 'jumping' && S.duel && !ap.flee && S.ents.some(e => e.duel && !e.dead)) { ap.phase = 'fly'; ap.timer = 0; }
  if (ap.phase === 'jumping') {
    // a fast crew that has closed on us holds the drive: no jump with one of them this near (S.cornered why 'jam'), so it is fight or run for a port
    const j = jammer(S); if (j) { ap.phase = 'fly'; ap.timer = 0; if (!S.cornered) { corner(S, 'jam'); S.cornered.by = j.id; ap.standT = S.cornered.until; S.stats.jams = (S.stats.jams || 0) + 1; } }
    else { ap.timer -= dt; moveShip(sh, dt); if (ap.timer <= 0) doJump(S); return; }
  }
  if (ap.phase === 'landing') { ap.timer -= dt; sh.vx *= 0.9; sh.vy *= 0.9; sh.x += (ap.pl.x - sh.x) * dt * 2; sh.y += (ap.pl.y - sh.y) * dt * 2; if (ap.timer <= 0) land(S, ap.pl); return; }
  // fight or flight
  const NV = COMBAT.NERVE[S.nerve] || COMBAT.NERVE.steady, hA0 = COMBAT.hurtAt[S.policy] || [0.3, 3], hA = [hA0[0] * NV.hurtK, hA0[1]], hurt = sh.hull < sh.hullMax * hA[0];
  if (S.cornered && S.t > S.cornered.until) S.cornered = null;
  // what he will not face at all: by nerve, a serious crew or a deadly one coming for us is run from on sight
  let shun = false; if (!S.cornered) for (const e of active) { if (e.dread ? NV.dread && odds < NV.dread : e.serious && NV.serious && odds < NV.serious) { shun = true; break; } }
  if (active.length && sh.hull < sh.hullMax * 0.45 && odds < 1.2 && S.t - (sh.lastHitT ?? -99) < 3) lastStand(S, active);
  // a duel is to struck colours: a captain who would otherwise run strikes instead
  if (S.duel && active.length && (hurt || odds < WORLD.rivalStrike)) { const r = S.ents.find(e => e.duel && !e.dead); if (r) { duelOver(S, r, false); return; } }
  if (ap.flee) { if ((!active.length && !sh.limp) || (odds > 2.5 && !hurt)) ap.flee = false; }
  else if (active.length && S.t > (ap.standT || 0) && !sh.limp && !S.cornered && (shun || odds < (COMBAT.fleeAt[S.policy] ?? ECON.fleeOdds) * NV.fleeK * (S.t < (S.cautionT || 0) || graceOn(S) ? COMBAT.caution : 1) || (hurt && odds < hA[1]))) {
    // running from something faster only gets us shot in the back: stand, unless it is hopeless or the door is close
    const canRun = !!sh.d.burst || active.every(e => e.d.speed < sh.d.speed * 0.97);
    if (canRun || odds < 0.5) {
      // breaking away from a crew that is already on us is not a given: a failed break leaves the drive locked and them on our stern
      const on = S.t - (sh.lastHitT ?? -99) < 3 ? active.filter(e => dist(sh, e) < 1000) : [];
      if (on.length && Math.random() > breakChance(S, on)) { caught(S, on[0]); return; }
      ap.flee = true; ap.needPort = true; S.stats.runs = (S.stats.runs || 0) + 1; abandonConvoy(S);
      if (S.policy === 'hunter') (S.huntDry || (S.huntDry = {}))[S.sysId] = S.t + 600; // too hot: hunt somewhere calmer for a while
    }
  }
  if (ap.flee && S.cornered) { ap.flee = false; ap.standT = S.cornered.until; } // drive locked: nowhere to run, so he turns and fights
  if (ap.flee) return fleeStep(S, dt);
  if (foe) {
    const d = dist(sh, foe), w = OUTFITS[sh.d.weapons[0]] || { range: 500, speed: 800 };
    ap.note = foe.disabled ? 'Boarding a disabled ship' : `Engaging ${foe.name || (foe.rank || '') + SHIPS[foe.type].name}`;
    if (foe.disabled) {
      setIntent(S, sh, 'board'); steerTo(sh, foe.x, foe.y, dt, { stop: 40, tvx: foe.vx, tvy: foe.vy }); moveShip(sh, dt); // alongside: her drift matched, not chased
      boardStep(S, foe, dt, 100);
      return;
    }
    captainFight(S, sh, foe, dt, active);
    return;
  }
  if (S.boarding) S.boarding = null;
  setIntent(S, sh, 'cruise');
  // normal travel
  if (ap.phase === 'start') { ap.phase = 'fly'; }
  if (ap.plan) ap.note = ap.plan;
  // a watchdog: nothing should take this long between a jump and a landing
  ap.stuckT = (ap.stuckT || 0) + dt;
  if (ap.stuckT > 400 && !patrol) { ap.stuckT = 0; ap.needPort = true; arriveIdle(S); }
  // nobody flies for minutes past open ports with survey data to sell: after putInT without income, a ship on a long route puts in at a port on the way
  if (ap.route.length && !active.length && S.t - (S.earnT ?? S.t) > COMBAT.putInT && (sh.data || 0) > stageRate(S) * COMBAT.putInData && S.t > (ap.putInT || 0) && !(S.contest && S.contest.kind === 'race') && !S.missions.some(m => m.rush) && !S.course) {
    ap.putInT = S.t + 120; let pl = null, bd = Infinity; for (const p of sysOf(S).planets) if (openPort(p) && portAccess(S, p).open) { const d = dist(sh, p); if (d < bd) { bd = d; pl = p; } }
    if (pl) { ap.route = []; ap.goal = { planet: pl.id }; ap.plan = ap.note = `Putting in at ${pl.name} to sell survey data`; S.stats.putIns = (S.stats.putIns || 0) + 1; }
  }
  let target = null, onArrive = null;
  const gp = ap.goal && ap.goal.planet != null ? planetById(S, ap.goal.planet) : null;
  if (gp && gp.sys === S.sysId) {
    target = gp; onArrive = () => beginLanding(S, gp);
  } else if (ap.route.length) {
    const jp = nextJumpPoint(S); target = jp; onArrive = () => { if (sh.fuel >= sh.d.jumpCost) startJump(S); else { ap.plan = ap.note = 'Tanks low — putting in for fuel'; S.stats.fuelStops = (S.stats.fuelStops || 0) + 1; ap.goal = { planet: nearestInhabited(S).id }; } };
  } else if (patrol) {
    ap.patrolT = (ap.patrolT || 0) + dt;
    const quarry = S.ents.find(e => (e.mission || e.siege) && !e.dead && !e.disabled);
    ap.emptyT = S.ents.some(e => (e.team === 'pirate' || (raidOn(S) && isPrey(S, e))) && !e.dead) || S.siege ? 0 : (ap.emptyT || 0) + dt;
    if (!quarry && S.policy === 'hunter' && ap.emptyT > COMBAT.emptyT && !ap.goal.siege) { ap.emptyT = 0; (S.huntDry || (S.huntDry = {}))[S.sysId] = S.t + 300; arriveIdle(S); return; }
    if (!quarry && (ap.patrolT > ECON.patrolT || sh.hull < sh.hullMax * 0.55 || S.policy !== 'hunter')) {
      if (ap.patrolT > ECON.patrolT && S.stats.kills === ap.killMark) (S.huntDry || (S.huntDry = {}))[S.sysId] = S.t + 420; // nothing here: try elsewhere
      ap.needPort = true; arriveIdle(S); return;
    }
    if (quarry) ap.wp = { x: quarry.x, y: quarry.y, q: quarry };
    else if (!ap.wp || ap.wp.q || dist(sh, ap.wp) < 300) { // the next waypoint is the one most nearly ahead of several: a patrol sweeps on, it does not double back
      const sp = Math.hypot(sh.vx, sh.vy), hd = sp > 40 ? Math.atan2(sh.vy, sh.vx) : sh.ang; let bs = 9; ap.wp = null;
      // a leg straight on if that stays on the patrol ground, else the least turn (FLIGHT.wpStep at a time, either hand) that does: at the edge she comes round in a few legs, not about
      { const sg = ap.wpHand || (ap.wpHand = S.rng() < 0.5 ? 1 : -1), L = FLIGHT.wpLeg + S.rng() * 600, jit = (S.rng() - 0.5) * 0.3; // (one hand for the patrol: she works round the ground, not back and forth)
        for (let j = 0; j <= FLIGHT.wpSteps && !ap.wp; j++) for (const h of j ? [sg, -sg] : [1]) { const a = hd + jit + h * j * FLIGHT.wpStep, c = { x: sh.x + Math.cos(a) * L, y: sh.y + Math.sin(a) * L }; if (Math.hypot(c.x, c.y) <= FLIGHT.wpGround) { ap.wp = c; break; } } }
      if (!ap.wp) for (let k = 0; k < FLIGHT.wpTries; k++) { const a = S.rng() * TAU, r = 500 + S.rng() * 1800, c = { x: Math.cos(a) * r, y: Math.sin(a) * r }, off = (dist(sh, c) < FLIGHT.wpLeg ? 4 : 0) + Math.abs(angDiff(hd, Math.atan2(c.y - sh.y, c.x - sh.x))); if (off < bs || !ap.wp) { bs = off; ap.wp = c; } } // (off the ground: the one most nearly ahead of several)
    }
    target = ap.wp; onArrive = () => { ap.wp = null; };
  } else if (ap.goal && (ap.goal.rescue != null || ap.goal.distress != null)) {
    const t = S.ents.find(e => !e.dead && (ap.goal.rescue != null ? e.rescue && e.rescue.id === ap.goal.rescue : e.distress === ap.goal.distress));
    if (!t) { ap.goal = null; arriveIdle(S); return; }
    target = { x: t.x, y: t.y }; onArrive = () => {};
  } else { arriveIdle(S); return; }
  if (!target) return;
  // an explorer does not just pass through: a pass at the nearest body, a few seconds on station, then on
  if (S.policy === 'explorer' && ap.route.length && !ap.surveyed && !patrol && target.to != null && !(S.contest && S.contest.kind === 'race')) {
    const done = ap.surveyDone || (ap.surveyDone = []), want = bigHull(sh.type) >= COMBAT.surveyTwo ? 2 : 1, secs = COMBAT.surveySecs + COMBAT.surveyBig * bigHull(sh.type);
    // a survey once begun is flown through (ap.surveyAt): hostiles that are neither fought nor run from do not turn her back and forth between the body and the jump point.
    // One is begun only with the sky clear, at the body least out of the way, and not at one that is by then behind her.
    let body = ap.surveyAt != null && done.length < want ? sysOf(S).planets.find(p => p.id === ap.surveyAt && !done.includes(p.id)) || null : null;
    if (!body && done.length < want && !active.length) {
      let bd = Infinity; for (const p of sysOf(S).planets) { if (done.includes(p.id)) continue; const d = dist(sh, p) + dist(p, target); if (d < bd) { bd = d; body = p; } }
      const sp = Math.hypot(sh.vx, sh.vy); if (body && sp > 100 && S.t - (S.arriveT ?? -99) > 8 && Math.abs(angDiff(Math.atan2(sh.vy, sh.vx), Math.atan2(body.y - sh.y, body.x - sh.x))) > FLIGHT.astern) body = null;
      if (!body) { ap.surveyed = true; ap.surveyAt = null; }
    }
    if (done.length >= want) { ap.surveyed = true; ap.surveyAt = null; }
    else if (body) { ap.surveyAt = body.id; target = body; ap.note = `Surveying ${body.name}`; onArrive = () => { ap.scanT = (ap.scanT || 0) + dt; if (ap.scanT >= secs) { ap.scanT = 0; ap.surveyAt = null; done.push(body.id); S.fx.push({ type: 'survey', planet: body.id, x: body.x, y: body.y }); } }; }
  }
  // jettisoned cargo close to our track is worth the detour
  { const ns = sysOf(S).nest; if (ns && ns.hoard > stageRate(S) * 15 && !active.length && S.policy !== 'trader' && dist(sh, ns) < 3200 && !S.ents.some(e => e.species === 'avian' && e.role !== 'trader' && !e.dead && !e.disabled && !e.drone)) { target = ns; onArrive = () => {}; ap.note = 'Raiding a Sirren nest'; } }
  { const c = canDetour(S, active); if (c) { target = c; onArrive = () => {}; ap.note = 'Recovering cargo canisters'; } }
  ap.tgt = target; // what the autopilot is flying to this tick (read by tests/flight.mjs and free to the camera)
  const stop = target.size ? target.size * 0.35 : 0;
  const ck = cruiseK(S) * ladenK(S), stately = ck < 0.95; // a big hull does not light the afterburner to cross a quiet system
  const q = target === ap.wp && target.q; // closing on a named ship: come up on it and hold off, matched to its drift, not through it and back
  const d = steerTo(sh, target.x, target.y, dt, q ? { stop: FLIGHT.quarryStop, max: sh.d.speed * ck, tvx: q.vx, tvy: q.vy } : { stop, max: sh.d.speed * ck * (!stately && sh.d.burst && dist(sh, target) > 1800 ? 1.4 : 1), thru: target.to != null || target === ap.wp }); // a jump point or a patrol waypoint is flown through, not stopped at
  if (!stately && sh.d.burst && d > 2200) sh.burst = 1;
  moveShip(sh, dt);
  if (d < (target.size ? target.size * 0.5 + 30 : 220) && Math.hypot(sh.vx, sh.vy) < (target.size ? 90 : 9999)) onArrive();
}
// Boarding takes time alongside: COMBAT.boardT seconds within reach (less with marines), and the
// count runs back if the ship drifts off. S.boarding = { id, t, total } while it lasts.
function boardStep(S, tgt, dt, reach) {
  const sh = S.ship, b = S.boarding && S.boarding.id === tgt.id ? S.boarding : null;
  if (tgt.captured || tgt.dead) { S.boarding = null; return false; }
  if (dist(sh, tgt) > reach) { if (b) { b.t = Math.max(0, b.t - dt * 2); if (b.t <= 0) S.boarding = null; } return false; }
  const cur = b || (S.boarding = { id: tgt.id, t: 0, total: COMBAT.boardT / (1 + COMBAT.boardMarine * (sh.d.marines || 0)) });
  if (!b) S.fx.push({ type: 'boarding', target: tgt, x: tgt.x, y: tgt.y, total: cur.total });
  cur.t += dt; if (cur.t < cur.total) return false;
  S.boarding = null; boardShip(S, tgt); return true;
}
// A fast crew (e.fast: every deadly one, and COMBAT.fastShare of the serious) inside jamRange holds the hyperdrive.
function jammer(S) {
  const sh = S.ship, r2 = COMBAT.jamRange * COMBAT.jamRange;
  // (no crew holds a drive for ever: jamT seconds after it first did, the navigator has a solution round it)
  for (const e of S.ents) if ((e.fast || e.jam) && !e.dead && !e.disabled && !e.ai.broken && !e.truce && hostileToPlayer(S, e) && (e.x - sh.x) ** 2 + (e.y - sh.y) ** 2 < r2) { if (e.jamT0 == null) e.jamT0 = S.t; if (S.t - e.jamT0 < COMBAT.jamT) return e; }
  return null;
}
function chaseOver(S) { if (S.chase) { S.fx.push({ type: 'chaseEnd', result: 'escaped', t: S.t - S.chase.t0 }); S.stats.escaped = (S.stats.escaped || 0) + 1; S.chase = null; } }
// Can we break away from ships that are on us? By speed, an afterburner that is not cooked, and how many of them there are.
function breakChance(S, on) {
  const sh = S.ship, B = COMBAT.breakaway; let p = B.base;
  if (sh.d.burst && !sh.hot) p += B.burst;
  const top = on.reduce((a, e) => Math.max(a, e.d.speed * (e.canBoost ? 1.2 : 1)), 0); p += B.speed * clamp(sh.d.speed / Math.max(1, top) - 1, -1, 1);
  if (sh.limp || S.t < (sh.limpT || 0)) p -= 0.2;
  p += nerveOf(S).breakK || 0;
  p += (B.order && B.order[S.policy]) || 0;
  if (on.some(e => e.fast)) p -= B.fast || 0; // a crew with the legs for it
  if (on.some(e => e.species === 'raptor' && e.doc8)) p -= SPECIES_DOCTRINE.raptor.breakaway;
  return clamp(p - B.each * (on.length - 1), B.min, B.max);
}
// Caught: the break failed. A salvo into the stern, the drive locked for COMBAT.corneredT, and nothing for it but to turn and fight.
function caught(S, by) {
  const sh = S.ship; S.stats.caught = (S.stats.caught || 0) + 1; S.ap.flee = false;
  S.fx.push({ type: 'chaseEnd', result: 'caught', t: S.chase ? S.t - S.chase.t0 : 0, by, x: sh.x, y: sh.y }); S.chase = null;
  corner(S, 'caught'); S.ap.standT = S.cornered ? S.cornered.until : S.t + COMBAT.corneredT;
  tell(S, 'log.caught', { name: by.name || THE(shipName(by)) }, `Cannot shake ${by.name || THE(shipName(by))}: drive locked, turning to fight.`, 'combat'); emg(S, 'caught', 30);
  if (by.species === 'raptor' && by.doc8) { emg(S, 'sp-raptor-rundown'); saga(S, 'pack-ran-us-down', { name: by.name || THE(shipName(by)) }); }
  damage(S, sh, (sh.hullMax + sh.shieldMax) * COMBAT.breakaway.hit, 1, by, null, true);
}
// Outmatched: make for whichever way out is nearest — the port we were bound for, the jump point, any rock.
function fleeStep(S, dt) {
  const sh = S.ship, ap = S.ap;
  sh.burst = sh.d.burst;
  const opts = [];
  const gp = ap.goal && ap.goal.planet != null ? planetById(S, ap.goal.planet) : null;
  if (gp && gp.sys === S.sysId) opts.push({ t: gp, land: gp });
  if (ap.route.length && sh.fuel >= sh.d.jumpCost && !jammer(S)) opts.push({ t: nextJumpPoint(S) });
  const pl = nearestInhabited(S); if (pl) opts.push({ t: pl, land: pl });
  { const np = ap.noPort; if (np && S.t < np.until && opts.some(x => !x.land)) for (let i = opts.length - 1; i >= 0; i--) if (opts[i].land && opts[i].land.id === np.pl) opts.splice(i, 1); }
  if (!opts.length) return;
  let o = opts[0]; for (const x of opts) if (dist(sh, x.t) < dist(sh, o.t)) o = x;
  ap.note = 'Outgunned — running for it'; setIntent(S, sh, 'flee');
  const d = steerTo(sh, o.t.x, o.t.y, dt, { stop: o.land ? o.land.size * 0.35 : 120, thru: !o.land });
  moveShip(sh, dt);
  const near = nearestHostile(S, sh, 900); if (near && !near.disabled) fireWeapons(S, sh, near, dt);
  // a running fight: pursuers close behind for a good while, and we make the door anyway
  let chasers = 0; for (const e of S.ents) if (!e.dead && !e.disabled && e.target === sh && hostileToPlayer(S, e) && dist(sh, e) < 1300) chasers++;
  { let by = null, gap = Infinity; for (const e of S.ents) if (!e.dead && !e.disabled && !e.drone && e.target === sh && hostileToPlayer(S, e)) { const d = dist(sh, e); if (d < 1800 && d < gap && e.d.speed * (e.canBoost ? 1.2 : 1) > sh.d.speed * 0.9) { gap = d; by = e; } }
    if (by) { if (!S.chase || S.chase.by !== by) { S.chase = { by, t0: S.t, gap, name: shipName(by) }; S.fx.push({ type: 'chase', by, x: sh.x, y: sh.y, gap }); emg(S, 'chased', 60); } else S.chase.gap = gap;
      if (S.chase && S.chase.by === by && !S.chase.rolled && gap < 620 && S.t - (sh.lastHitT ?? -99) < 2) { S.chase.rolled = true; if (Math.random() > breakChance(S, [by])) { caught(S, by); return; } } }
    else chaseOver(S); }
  if (chasers) { ap.runT = (ap.runT || 0) + dt; ap.runN = Math.max(ap.runN || 0, chasers); if (ap.runT > 6 && (!S.encounter || S.encounter.kind !== 'runfight')) { S.encounter = { kind: 'runfight', t0: S.t }; S.fx.push({ type: 'encounter', kind: 'runfight', x: sh.x, y: sh.y }); } }
  const made = () => { if (sh.hull < sh.hullMax * 0.3) tell(S, 'log.escape', { n: Math.round(100 * sh.hull / sh.hullMax) }, '', 'combat'); if ((ap.runT || 0) > 8 && emg(S, 'gauntlet', 60)) saga(S, 'gauntlet', { n: ap.runN, port: o.land ? o.land.name : 'the jump point' }); ap.runT = 0; ap.runN = 0; };
  if (o.land) { if (d < o.land.size * 0.5 + 60) { made(); beginLanding(S, o.land); } }
  else if (d < 240) { made(); startJump(S); }
}
const d0 = (a, b) => dist(a, b);
function nearestInhabited(S) {
  const sys = sysOf(S); let best = null, bd = Infinity;
  for (const p of sys.planets) if (openPort(p)) { const d = dist(S.ship, p); if (d < bd) { bd = d; best = p; } }
  return best || sys.planets.find(p => !p.inhabited) || sys.planets[0];
}
function nextJumpPoint(S) {
  const to = S.ap.route[0]; if (to == null) return null;
  return jumpPoint(S, S.sysId, to);
}
// Teller ran into this port. Launching while what it ran from is still outside only meets it again, and the
// nearest way out of that is this same port: landing, launching and landing every few seconds (seen on itch,
// a crew Teller runs from on sight waiting by the port). So the stay lasts while a hostile ship is near the port,
// up to SHELTER_MAX; after that it leaves by the jump point, and for a while does not run back to this port.
const SHELTER_MAX = 150, SHELTER_R = 2600;
function shelterHold(S) {
  const sh = S.shelter, pl = S.dockedAt; if (!sh || !pl || sh.pl !== pl.id || S.manual) { S.shelter = null; return false; }
  let near = null; for (const e of S.ents) if (!e.dead && !e.disabled && !e.escort && !e.convoy && !e.drone && hostileToPlayer(S, e) && dist(pl, e) < SHELTER_R) { near = e; break; }
  if (!near) { S.shelter = null; return false; }
  const who = near.name || THE(shipName(near));
  if (S.t - sh.t0 < SHELTER_MAX) { S.ap.timer = 2; S.ap.note = `Waiting in port: ${who} is outside`; return true; }
  S.shelter = null; S.ap.noPort = { pl: pl.id, until: S.t + 120 };
  if (!S.ap.route.length) { const g = S.gal, links = g.systems[pl.sys].links, safe = links.filter(l => g.systems[l].danger <= safeLimit(S)), pool = safe.length ? safe : links; if (pool.length) { setRouteToSystem(S, pool.slice().sort((a, b) => g.systems[a].danger - g.systems[b].danger)[0]); S.ap.plan = `Leaving: ${who} is still outside`; } }
  return false;
}
function beginLanding(S, pl) { S.ap.phase = 'landing'; S.ap.timer = 1.1; S.ap.pl = pl; S.ap.note = `Landing on ${pl.name}`; S.fx.push({ type: 'landing', planet: pl.id, x: pl.x, y: pl.y }); }
function land(S, pl) {
  const ran = !!S.ap.flee && !S.manual; // (read before fightOver and dockActions clear it)
  fightOver(S, S.fight && S.stats.kills > S.fight.kills0 && !S.ap.flee ? 'won' : 'fled'); S.ship.limpT = 0; S.ship.spareT = 0;
  S.mode = 'docked'; S.dockedAt = pl; S.ap.phase = 'docked'; S.ap.timer = S.auto.hold ? 1e9 : 3.2; S.ap.note = `Docked at ${pl.name}`; S.repair = null;
  S.ship.vx = S.ship.vy = 0; S.ship.x = pl.x; S.ship.y = pl.y;
  for (const e of S.ents) if (e.mission && !e.dead) e.mission.hp = clamp(e.hull / e.hullMax, 0.05, 1);
  if (S.hail) resolveHail(S, S.hail.auto, false);
  { const r = S.duel && S.ents.find(e => e.duel && !e.dead); if (r) duelOver(S, r, false); } // putting in to port mid-duel is striking
  stowDrones(S); stowEscorts(S); if (S.siege) siegeFail(S); S.duel = null; S.foe = null; S.fleetTarget = null; S.ship.target = null; S.manual = false;
  S.ents = S.ents.filter(e => e.team !== 'pirate' && !e.escort && !e.convoy && !e.siege && !e.rival && !e.hostileP && !e.distress && !e.captured); S.shots = [];
  chaseOver(S); S.fx.push({ type: 'docked', planet: pl.id, x: pl.x, y: pl.y });
  S.shelter = ran ? { pl: pl.id, t0: S.t } : null; // ran in here: the stay lasts while what we ran from is outside (see shelterHold)
  if (S.contest && S.contest.kind === 'race' && S.contest.dest === pl.id) contestOver(S, true);
  dockActions(S, pl);
  // the stay is as long as the work: cargo across the dock, purchases fitted, the hull mended
  if (!S.auto.hold) { const r = S.lastDockReport || {}, base = COMBAT.portBase, work = portWork(S, r.tons || 0, (r.purchases || []).length) - base, fix = S.repair ? S.repair.secs : 0; S.ap.timer = base + work + fix; S.portStay = { t0: S.t, secs: +(base + work + fix).toFixed(1), work: +work.toFixed(1), repair: fix }; if (S.repair) S.ap.note = `Docked at ${pl.name}: repairs`; }
}
function startJump(S) {
  const sh = S.ship; const to = S.ap.route[0];
  if (to == null || sh.fuel < sh.d.jumpCost || (S.cornered && S.t < S.cornered.until)) return;
  { const j = !S.manual && jammer(S); if (j) { corner(S, 'jam'); S.cornered.by = j.id; S.ap.standT = S.cornered.until; S.stats.jams = (S.stats.jams || 0) + 1; return; } }
  S.ap.phase = 'jumping'; S.ap.timer = jumpSpoolT(S); S.ap.note = `Jumping to ${S.gal.systems[to].name}`;
  S.fx.push({ type: 'jump', x: sh.x, y: sh.y, ang: sh.ang });
}
function doJump(S) {
  const sh = S.ship, to = S.ap.route.shift(), from = S.sysId;
  if (to == null) { S.ap.phase = 'fly'; return; }
  const blind = S.ap.blind; S.ap.blind = false;
  sh.fuel = Math.max(0, sh.fuel - sh.d.jumpCost * (blind ? WORLD.blindFuel : 1)); S.stats.jumps++;
  S.sysId = to; enterSystem(S, from);
  // fuel: if the tanks will not see the route out and no port lies inside what they will reach, put in here
  { const need = S.ap.route.length, can = Math.floor(sh.fuel / sh.d.jumpCost); if (need > can && !S.manual) { let portAhead = false; for (let i = 0; i < can; i++) if (S.gal.systems[S.ap.route[i]].planets.some(openPort)) portAhead = true; const here = sysOf(S).planets.filter(openPort).sort((a, b) => dist(sh, a) - dist(sh, b))[0]; if (!portAhead && here) { S.ap.goal = { planet: here.id }; S.ap.route = []; S.ap.plan = S.ap.note = `Putting in at ${here.name} for fuel`; S.stats.fuelPlanned = (S.stats.fuelPlanned || 0) + 1; } } }
  // the story speaks while it is being flown: one beat a jump
  { const m = S.missions.find(x => x.story); if (m) { const t = storyTxt(S, m.story - 1), i = m.beat || 0; if (t && t.beats && t.beats[i]) { logMsg(S, t.beats[i], 'story'); S.fx.push({ type: 'storybeat', act: m.story - 1, n: i, text: t.beats[i] }); m.beat = i + 1; } } }
  if (blind) {
    S.stats.blindJumps = (S.stats.blindJumps || 0) + 1;
    if (S.rng() < WORLD.blindRisk && !hasNode(S, 'pathfinder')) { sh.shield = 0; sh.hull = Math.max(sh.hullMax * 0.05, sh.hull - sh.hullMax * (0.15 + 0.25 * S.rng())); logMsg(S, 'A rough transit: the hull took the strain of an uncharted jump.', 'combat'); S.fx.push({ type: 'hit', x: sh.x, y: sh.y, own: true, target: sh }); }
    else tell(S, 'log.blind.ok', { system: sysOf(S).name }, `The blind jump holds. ${sysOf(S).name}, by the short way.`, 'info');
  }
  if (S.manual) S.ap.note = 'You have the helm'; else if (S.ap.plan) S.ap.note = S.ap.plan; // arrived: back to what we were about
  if (S.course && S.course[0] === to) S.course.shift();
  const gp = S.ap.goal && S.ap.goal.planet != null ? planetById(S, S.ap.goal.planet) : null;
  if (!S.manual && !S.ap.route.length && !(gp && gp.sys === S.sysId)) arriveIdle(S);
}
function launch(S) {
  const sh = S.ship, pl = S.dockedAt;
  S.mode = 'space'; S.ap.phase = 'fly'; S.dockedAt = null; S.ap.stuckT = 0; if (S.ap.plan) S.ap.note = S.ap.plan;
  let a = Math.random() * TAU;
  { // she comes up already pointed where she is going: the world she is bound for here, or the jump point on her route
    const ap = S.ap, gp = ap.goal && ap.goal.planet != null ? planetById(S, ap.goal.planet) : null, to = gp && gp.sys === S.sysId && gp !== pl ? gp : ap.route && ap.route.length ? nextJumpPoint(S) : null;
    if (to) a = Math.atan2(to.y - pl.y, to.x - pl.x); }
  sh.x = pl.x + Math.cos(a) * pl.size * 0.6; sh.y = pl.y + Math.sin(a) * pl.size * 0.6; sh.ang = a; sh.vx = Math.cos(a) * 60; sh.vy = Math.sin(a) * 60; sh.av = 0; if (sh.fl) sh.fl.brake = false; S.ap.tgt = null;
  { const done = S.ap.surveyDone || (S.ap.surveyDone = []); if (!done.includes(pl.id)) done.push(pl.id); } // a world she has just lain at is surveyed: an explorer does not launch and turn straight back to scan it
  S.fx.push({ type: 'launch', x: sh.x, y: sh.y });
  // refill the sky
  if (!S.ents.length) populate(S, false);
  spawnEscorts(S); spawnMissionEnts(S);
  spawnBounties(S); S.pool = null;
  helmRelaunch(S);
}
// ---------------------------------------------------------------- manual helm
function stepManual(S, dt, foe) {
  const sh = S.ship, k = S.keys;
  if (S.mode !== 'space') return;
  sh.spin = (k.right ? 1 : 0) - (k.left ? 1 : 0); sh.helm = 1; // the keys ask for a turn rate; moveShip brings the ship to it (quickly: FLIGHT.helmSpin) and stops it on release
  sh.thrust = k.up ? 1 : 0; sh.burst = k.boost && sh.d.burst ? 1 : 0;
  if (k.down) { sh.vx *= Math.pow(0.2, dt); sh.vy *= Math.pow(0.2, dt); }
  moveShip(sh, dt);
  const tgt = S.sel && !S.sel.dead && S.sel.team && S.sel !== sh && !isMine(S, S.sel) ? S.sel : foe;
  // turrets look after themselves against anything hostile; the trigger adds the fixed guns, and turns them on whatever is selected
  sh.target = tgt && !tgt.disabled && (k.fire || hostileToPlayer(S, tgt)) ? tgt : null;
  // boarding: hold her alongside until the count runs out
  { let hulk = null; for (const e of S.ents) if (e.disabled && !e.captured && !e.dead && !e.hulk && sh.d.board && hostile(S, sh, e) && dist(sh, e) < 130) { hulk = e; break; } if (hulk) boardStep(S, hulk, dt, 130); else if (S.boarding) { S.boarding.t -= dt * 2; if (S.boarding.t <= 0) S.boarding = null; } }
  setIntent(S, sh, 'helm');
  // the gunner helps: with the trigger down and the target near the nose, the last few degrees are his
  if (k.fire && tgt && !tgt.disabled && !k.left && !k.right) { const dd = dist(sh, tgt), w = OUTFITS[sh.d.weapons[0]], lead = w && w.speed ? dd / w.speed : 0, want = Math.atan2(tgt.y + tgt.vy * lead - sh.y, tgt.x + tgt.vx * lead - sh.x), off = angDiff(sh.ang, want); if (Math.abs(off) < 0.3) turnToward(sh, want, dt, 0.5); }
  if (k.fire) { const aim = tgt || nearestHostile(S, sh, 2000); if (aim) fireWeapons(S, sh, aim, dt); freeFire(S, sh, dt, !!aim); }      // the trigger always fires: at a target near the nose, else straight ahead
  // the captain's own landing and jump keep the helm hers (round fourteen): the ship is hers again on arrival and on launch
  if (k.land) { const pl = nearestInhabited(S); if (pl && dist(sh, pl) < pl.size + 300) { S.helmLanded = true; beginLanding(S, pl); S.ap.note = `Landing on ${pl.name}`; } }
  if (k.jump && S.ap.phase === 'fly') { const jps = jumpPoints(S).sort((a, b) => dist(sh, a) - dist(sh, b)); if (jps[0] && dist(sh, jps[0]) < 500 && sh.fuel >= sh.d.jumpCost) { S.ap.route = [jps[0].to]; startJump(S); } }
}
// the helm comes back to the captain at launch when she put in by hand (land() hands port business to Teller)
function helmRelaunch(S) {
  if (!S.helmLanded) return; S.helmLanded = false;
  if (S.mode !== 'space') return;
  S.manual = true; if (S.helmEdge) S.helmEdge.on = true; S.ap.note = 'You have the helm';
}

// ---------------------------------------------------------------- dying
// Insurance puts the captain back in the same ship at the nearest quiet port. The premium is a
// share of the hull and of every outfit (half that with an escape pod); what the purse cannot
// cover is left off the new ship, dearest first, and then the hull steps down. Cargo, unsold
// survey data and ordinary jobs are gone. Refits stay with the captain. It cannot go below zero.
function playerDied(S) {
  const sh = S.ship; S.stats.deaths++; fightOver(S, 'died');
  S.fx.push({ type: 'explode', x: sh.x, y: sh.y, size: SHIPS[sh.type].len * 1.4, vx: 0, vy: 0, target: sh });
  const pod = sh.d.pod, sys = sysOf(S);
  if (S.hail && (S.hail.tale || S.hail.kind === 'tale')) S.hailHeld = { hail: S.hail, t: S.t, why: 'lost' }; // round fourteen: a story card open when the ship is lost is held, never answered for her (hailHeldTick re-opens it)
  S.hail = null; if (S.siege) siegeFail(S); S.duel = null; stowEscorts(S); S.distress = null;
  // the law counts a lost ship as a debt paid: an outlaw wakes merely wanted
  { let any = false; for (const g of [...LAW_GOVS, 'none']) if (S.rep[g] <= -60) { S.rep[g] = -55; any = true; } if (any) { refreshAccess(S); logMsg(S, 'With the ship gone, your worst crimes are forgiven: you are still wanted, but no longer outlawed.', 'rep'); } }
  S.deathLog = (S.deathLog || []); S.deathLog.push({ t: Math.round(S.t), ship: sh.type, sys: sys.name, danger: +sys.danger.toFixed(2), by: sh.lastHit ? (sh.lastHit.name || sh.lastHit.type) + ':' + (sh.lastHit.role || sh.lastHit.team) : '?', foes: S.ents.filter(e => e.team === 'pirate').length, outs: sh.outfits.length, pol: S.policy });
  if (S.deathLog.length > 40) S.deathLog.shift();
  const before = S.credits;
  if (!pod) spend(S, Math.round(S.credits * ECON.noPodLoss));
  let type = sh.type;
  // step down through hulls this captain would fly, not through every hull there is
  const path = HULL_PATH[S.policy] || HULL_PATH.trader;
  // never more than one class down: what the purse cannot cover of that, the insurers carry
  if (type !== 'wren' && SHIPS[type].cost * ECON.insureHull > S.credits) type = path.slice().reverse().find(k => SHIPS[k].cost < SHIPS[type].cost) || type;
  spend(S, Math.min(S.credits, Math.round(SHIPS[type].cost * ECON.insureHull)));
  const rate = pod ? ECON.insureOutfitPod : ECON.insureOutfit;
  let outs = transferOutfits(type, sh.outfits.filter(k => k !== 'pod')).kept.sort((a, b) => OUTFITS[a].cost - OUTFITS[b].cost);
  const kept = [];
  outs.forEach((k, i) => { const fee = Math.round(OUTFITS[k].cost * rate); if (fee <= S.credits || i < outs.length * 0.6) { spend(S, Math.min(S.credits, fee)); kept.push(k); } }); // (the cheaper three in five are replaced whatever the purse)
  if (!kept.some(k => OUTFITS[k].kind === 'weapon')) { if (fits(type, kept, 'blaster')) kept.push('blaster'); if (!kept.some(k => OUTFITS[k].kind === 'turret') && fits(type, kept, 'turret_blaster_1')) kept.push('turret_blaster_1'); }
  if (fits(type, kept, 'pod')) kept.push('pod');
  const lost = sh.outfits.length - kept.length;
  S.stats.insurance = (S.stats.insurance || 0) + (before - S.credits);
  logMsg(S, `The ${SHIPS[sh.type].name} is lost${pod ? '; your escape pod is recovered' : '; the crew got off'}. Insurance: ${fmt(before - S.credits)}${type !== sh.type ? `, and only a ${SHIPS[type].name} this time` : ''}${lost > 0 ? `, ${lost} outfit${lost > 1 ? 's' : ''} not replaced` : ''}.`, 'death');
  // wake up somewhere quiet, not where it happened
  const g = S.gal; let home = null;
  for (const [sid] of bfsSys(S, S.sysId, 10, false)) { const s = g.systems[sid]; if (s.danger <= 0.25 && s.planets.some(openPort)) { home = s; break; } }
  const hp = homePort(S), wake = hp && openPort(hp) ? hp : null; if (wake) home = g.systems[wake.sys]; // the insurers deliver to the home port when it will have us
  if (!home) home = g.systems[g.start];
  S.sysId = home.id;
  if (!home.visited) { home.visited = true; S.stats.discovered++; } home.known = true;
  const pl = (wake && wake.sys === home.id ? wake : null) || home.planets.find(p => openPort(p) && p.services && p.services.ship) || home.planets.find(openPort) || home.planets.find(p => p.inhabited) || home.planets[0];
  const before0 = statsOf(sh);
  S.ship = makeShip(type, kept, 'player', S); carryLevels(sh, S.ship); refreshShip(S.ship, S, false);
  TXT = S; S.letter = { t: S.t, text: loreLine('letter.insurance', { ship: SHIPS[sh.type].name, hull: SHIPS[type].name, planet: pl.name, amount: before - S.credits, n: lost }, '') };
  tell(S, 'log.death', { ship: SHIPS[sh.type].name, hull: SHIPS[type].name, planet: pl.name, amount: before - S.credits, n: lost }, '', 'death');
  S.fx.push({ type: 'death', pod: !!pod, planet: pl.id, sys: home.id, lost: sh.type, letter: S.letter.text });
  S.fx.push({ type: 'newShip', from: sh.type, to: type, name: S.shipName, cost: before - S.credits, by: 'insurance', before: before0, after: statsOf(S.ship), kept: kept.length, lost, stored: null, tradeIn: false, planet: pl.id });
  for (const k of S.ship.d.weapons) if (OUTFITS[k].ammoMax) S.ship.ammo[k] = OUTFITS[k].ammoMax;
  S.ship.x = pl.x; S.ship.y = pl.y;
  S.missions = S.missions.filter(m => (m.story || m.string) && m.type !== 'cargo');
  for (const m of S.missions) { if (m.type === 'convoy') m.left = m.ships; if (m.type === 'rescue') { m.stage = 0; m.dest = null; m.destSys = m.sys0; } }
  for (const k of Object.keys(sh.cargo)) if (sh.cargo[k].mission != null && S.missions.some(m => m.id === sh.cargo[k].mission)) S.ship.cargo[k] = sh.cargo[k];
  S.ents = []; S.shots = []; S.course = null; S.graceT = S.t + ECON.grace;
  S.mode = 'docked'; S.dockedAt = pl; S.ap = { phase: 'docked', timer: 8, route: [], goal: null, note: 'Recovering' };
  S.encounter = null; S.skirmish = null; S.boarding = null; S.handoff = true; S.handoffT = S.t + 7; // nothing new is taken on while the loss is being watched
  dockActions(S, pl, true); S.handoff = false;
}

// ================================================================ standing orders (round seven)
// The player is the captain. The ship's AI flies whenever the captain is not at the helm, and does only what
// S.standing authorises. S.policy and S.nerve stay the store for order and nerve; the old S.auto switches stay
// too, as mirrors (upgrades, smuggle, decide, tribute, fleet, missions) or as sub-switches (shop, ships, hold):
// a flag written directly is carried into the orders the next time anything asks (orders(S)).
const SPEND = ['none', 'upkeep', 'ship', 'upgrades', 'anything']; // (round ten: 'ship' = upkeep, the captain's goals, and with no goal set the next hull on the ladder)
const STAND_ENUM = { spend: SPEND, decide: ['wait', 'cautious', 'nerve'], distress: ['ignore', 'safe', 'always'], haggle: ['take', 'eager', 'press', 'hard'],
  'hails.toll': ['pay', 'refuse', 'fight', 'judge'], 'hails.inspect': ['submit', 'bribe', 'run', 'judge'], 'hails.surrender': ['accept', 'board', 'fight', 'judge'], 'hails.fuel': ['give', 'refuse', 'judge'], raid: ['none', 'pirates', 'traders'], book: ['none', 'trader', 'explorer', 'hunter', 'command', 'teller', 'ship'] }; // (round fourteen: book, the Book order)
const JOB_KEYS = ['cargo', 'passenger', 'bounty', 'convoy', 'rescue', 'smuggle', 'string', 'story'];
const FLEET_KEYS = ['hire', 'dismiss', 'refit', 'runs'];
const envStanding = () => { try { return (typeof process !== 'undefined' && process.env && process.env.EV_STANDING) || 'captain'; } catch (err) { return 'captain'; } };
// 'captain' is what a new game starts with. 'permissive' is the old captain AI (buys, hires, takes every job its order likes,
// answers hails by its own judgement): the pacing harnesses run on it (EV_STANDING=permissive, their default).
export function standingPreset(preset, policy = 'trader', nerve = 'steady') {
  const P = preset === 'permissive';
  return { preset: P ? 'permissive' : 'captain', order: policy, nerve, spend: P ? 'anything' : 'upkeep', spendCap: 0,
    jobs: { cargo: true, passenger: true, bounty: P, convoy: P, rescue: P, smuggle: false, string: P, story: P },
    hails: P ? { toll: 'judge', inspect: 'judge', surrender: 'judge', fuel: 'judge' } : { toll: 'pay', inspect: 'submit', surrender: 'accept', fuel: 'give' },
    decide: 'wait', distress: 'ignore', fleet: { hire: P, dismiss: P, refit: P, runs: P }, tribute: P, haggle: 'take', raid: 'pirates', cans: true, book: 'none' };
}
function orders(S) {
  const st = S.standing || (S.standing = standingPreset(envStanding(), S.policy, S.nerve)), a = S.auto, w = S.autoWas;
  if (w) {
    if (!!a.upgrades !== w.upgrades) st.spend = a.upgrades ? (SPEND.indexOf(st.spend) >= SPEND.indexOf('upgrades') ? st.spend : 'upgrades') : (SPEND.indexOf(st.spend) >= SPEND.indexOf('upgrades') ? 'upkeep' : st.spend);
    if (!!a.smuggle !== w.smuggle) st.jobs.smuggle = !!a.smuggle;
    if (!!a.decide !== w.decide) st.decide = a.decide ? 'nerve' : 'wait';
    if (!!a.tribute !== w.tribute) st.tribute = !!a.tribute;
    if (!!a.fleet !== w.fleet) st.fleet.hire = st.fleet.dismiss = st.fleet.refit = !!a.fleet;
    if (!!a.missions !== w.missions) { if (a.missions) { Object.assign(st.jobs, st.jobsWas || { cargo: true, passenger: true }); st.jobsWas = null; } else { st.jobsWas = { ...st.jobs }; for (const k of JOB_KEYS) st.jobs[k] = false; } }
  }
  st.order = S.policy; st.nerve = S.nerve || 'steady';
  if (!STAND_ENUM.raid.includes(st.raid)) st.raid = 'pirates'; if (st.cans == null) st.cans = true; if (!STAND_ENUM.book.includes(st.book)) st.book = 'none';
  const m = S.autoWas || (S.autoWas = {});
  m.upgrades = a.upgrades = SPEND.indexOf(st.spend) >= SPEND.indexOf('upgrades'); m.smuggle = a.smuggle = !!st.jobs.smuggle; m.decide = a.decide = st.decide !== 'wait'; m.tribute = a.tribute = !!st.tribute;
  m.fleet = a.fleet = !!(st.fleet.hire || st.fleet.dismiss || st.fleet.refit); m.missions = a.missions = JOB_KEYS.some(k => st.jobs[k]);
  return st;
}
const maySpend = (S, level) => SPEND.indexOf(orders(S).spend) >= SPEND.indexOf(level);
const capOk = (S, cost) => { const c = orders(S).spendCap; return !c || cost <= c; };
// Something the AI passed up for want of permission: S.declined (newest first, 30 kept) and fx `declined`, once per kind an hour.
function declineNote(S, kind, what, why) {
  const T = S.declT || (S.declT = {}); if (S.t < (T[kind] || 0)) return false; T[kind] = S.t + 3600;
  const d = S.declined || (S.declined = []); d.unshift({ t: S.t, day: Math.floor(S.day), kind, what, why, sig: ordersSig(S) }); if (d.length > 30) d.length = 30; // (round fourteen: sig, the orders it was true under)
  S.fx.push({ type: 'declined', kind, what, why }); S.stats.declined = (S.stats.declined || 0) + 1; return true;
}
// (a captain who has ordered bounties taken has them judged by the risk setting: the old gate was the permissive AI's own caution, and a ship that may not buy guns never passed it)
const bountyNerve = S => orders(S).preset === 'permissive' ? 1 : ({ cautious: 0.9, steady: 0.65, bold: 0.5 })[S.nerve || 'steady'] || 1;
const jobKey = kind => kind === 'pass' ? 'passenger' : kind === 'rush' ? 'cargo' : kind;
// May the AI take a bar job of this kind? (under the permissive preset its order's own taste, JOBS, still applies)
function jobAllowed(S, kind, pref) {
  const st = orders(S), key = jobKey(kind);
  if (!st.jobs[key]) { if (pref[kind] || key === 'story' || key === 'string') declineNote(S, 'job:' + key, key === 'story' ? 'take the story mission on offer' : key === 'string' ? 'take the government work on offer' : `take a ${key} job`, `${key === 'string' ? 'government' : key} jobs are not in the standing orders`); return false; }
  return st.preset !== 'permissive' || kind === 'smuggle' || kind === 'story' || kind === 'string' || !!pref[kind];
}
// The AI's answer to a hail: what the orders say, or (where they say 'judge', and for everything they do not cover) its own judgement.
function hailAnswer(S, h) {
  const st = orders(S), judge = HAILS[h.kind].choose(S, h), H = st.hails; let a = judge;
  const open = id => { const o = h.options.find(x => x.id === id); return !!o && !o.disabled && !(o.cost && o.cost > S.credits); };
  if (h.kind === 'tribute' && H.toll !== 'judge') a = H.toll;
  else if (h.kind === 'inspect' && H.inspect !== 'judge') a = H.inspect;
  else if (h.kind === 'surrender' && H.surrender !== 'judge') a = H.surrender;
  else if (h.kind === 'fuel' && H.fuel !== 'judge') a = H.fuel;
  else if (h.kind === 'buyoff' && H.toll !== 'judge') a = H.toll === 'pay' ? 'pay' : 'refuse';
  if (h.kind === 'raise' && a === 'pay' && !(maySpend(S, 'upgrades') && st.fleet.hire)) a = 'refuse';
  else if (h.kind === 'rescue') a = st.distress === 'always' ? 'answer' : 'on';
  else if (h.wait && st.decide === 'cautious') a = h.kind === 'prize' ? 'sell' : h.options[h.options.length - 1].id;
  if ((h.kind === 'duel' || h.kind === 'contest') && a !== 'decline' && !maySpend(S, 'anything')) { a = 'decline'; declineNote(S, 'wager', `take ${h.from}'s wager`, 'staking credits needs Spending set to "Anything"'); }
  if (h.kind === 'rumour' && a === 'pay' && !maySpend(S, 'anything')) a = 'listen';
  if (h.kind === 'prize' && a === 'escort' && !st.fleet.hire) a = 'sell';
  if (h.kind === 'thanks' && a === 'pay' && !maySpend(S, 'anything')) a = 'refuse';
  if (!open(a)) a = open(judge) ? judge : a;
  if (a !== judge) {
    const nm = /^(the|a|an) /i.test(h.from || '') ? h.from : `the ${h.from}`;
    if (h.kind === 'tribute' && judge === 'fight') declineNote(S, 'hail:tribute', `fight ${nm} over the toll it demanded`, a === 'pay' ? 'the standing orders are to pay tolls' : 'the standing orders are to refuse tolls and run');
    else if (h.kind === 'inspect' && judge === 'bribe') declineNote(S, 'hail:inspect', `offer ${nm} a bribe`, a === 'run' ? 'the standing orders are to run from inspections' : 'the standing orders are to submit to inspections');
    else if (h.kind === 'surrender' && judge === 'board') declineNote(S, 'hail:surrender', `board ${nm} when it surrendered`, a === 'accept' ? 'the standing orders are to take the cargo and let them go' : 'the standing orders are to destroy them');
    else if (h.kind === 'fuel' && judge === 'give') declineNote(S, 'hail:fuel', `pass fuel to ${nm}`, 'the standing orders are to refuse fuel');
  }
  return a;
}
function setStanding(S, path, value) {
  S.declT = {}; // round fourteen: new orders, new reasons: what was declined under the old ones may be noted again at once
  const st = orders(S), bool = v => v === true || v === 1 || v === '1' || v === 'true' || v === 'on' || v === 'yes';
  const flag = v => typeof v === 'boolean' || v === '0' || v === '1' || v === 0 || v === 1;
  path = { policy: 'order', smuggle: 'jobs.smuggle', runs: 'fleet.runs' }[path] || path;
  if (path === 'order') { if (!HULL_PATH[value]) return false; if (S.policy !== value) act.setPolicy(S, value); }
  else if (path === 'nerve') { if (!COMBAT.NERVE[value]) return false; if (S.nerve !== value) act.setNerve(S, value); }
  else if (path === 'spend' && flag(value)) st.spend = bool(value) ? 'upgrades' : 'upkeep';
  else if (path === 'decide' && flag(value)) st.decide = bool(value) ? 'nerve' : 'wait';
  else if (STAND_ENUM[path]) { if (!STAND_ENUM[path].includes(value)) return false; if (path.startsWith('hails.')) st.hails[path.slice(6)] = value; else st[path] = value; }
  else if (path === 'spendCap') st.spendCap = Math.max(0, Math.round(+value || 0));
  else if (path === 'jobs') { if (bool(value)) { if (!JOB_KEYS.some(k => st.jobs[k])) Object.assign(st.jobs, st.jobsWas || { cargo: true, passenger: true }); st.jobsWas = null; } else { if (JOB_KEYS.some(k => st.jobs[k])) st.jobsWas = { ...st.jobs }; for (const k of JOB_KEYS) st.jobs[k] = false; } }
  else if (path === 'fleet') st.fleet.hire = st.fleet.dismiss = st.fleet.refit = bool(value);
  else if (path === 'tribute') st.tribute = bool(value);
  else if (path === 'cans') st.cans = bool(value);
  else if (path.startsWith('jobs.') && JOB_KEYS.includes(path.slice(5))) st.jobs[path.slice(5)] = bool(value);
  else if (path.startsWith('fleet.') && FLEET_KEYS.includes(path.slice(6))) st.fleet[path.slice(6)] = bool(value);
  // the story's own order lines live here too once they are set (src/story.js reads S.standing.arrivals / sided / defend before its own copy)
  else if (path === 'sided' || path === 'defend') { st[path] = bool(value); safe(() => act.taleOrder(S, path, st[path])); }
  else if (path === 'arrivals' && typeof value === 'string' && value) { st.arrivals = value; safe(() => act.taleOrder(S, 'arrivals', value)); }
  else return false;
  S.autoWas = null; orders(S); updateGoal(S);
  S.fx.push({ type: 'standing', path, value: path.split('.').reduce((o, k) => (o == null ? o : o[k]), st) });
  return true;
}
// Every setting, with what the AI will do under it in plain words: [{ path, label, group, value, options: [{ value, label, desc }], desc }].
function standingInfo(S) {
  const st = orders(S), out = [];
  const row = (group, path, label, value, opts) => out.push({ group, path, label, value, options: opts.map(([v, l, d]) => ({ value: v, label: l, desc: d })), desc: (opts.find(o => o[0] === value) || [0, 0, ''])[2] });
  const yn = (group, path, label, value, yes, no) => row(group, path, label, !!value, [[true, 'Yes', yes], [false, 'No', no]]);
  row('What to do', 'order', 'Order', st.order, [['trader', 'Trade', 'It buys goods where they are cheap and sells them where they are dear.'], ['explorer', 'Explore', 'It visits star systems nobody has charted and sells the survey data.'], ['hunter', 'Hunt', 'It looks for pirates and destroys them for the bounty on each.']]);
  row('What to do', 'nerve', 'Risk', st.nerve, Object.entries(COMBAT.NERVE).map(([id, n]) => [id, n.name, n.desc]));
  row('What to do', 'raid', 'Whom it may attack', st.raid, [['none', 'Only in defence', 'It fires only on ships that are fighting it, its escorts or a convoy it guards, and on a job\'s own target.'], ['pirates', 'Pirates and hostiles', 'It attacks pirates and anyone hostile. It never touches an innocent ship.'], ['traders', 'Merchants too', 'It may stop merchant traffic and demand the cargo: a crime with their nation, a name with the pirates, a bounty on your head.']]);
  yn('What to do', 'cans', 'Collect cargo canisters', st.cans, 'It turns aside for drifting canisters when no fight is near (on Bold risk, even then), as much as the hold takes.', 'It flies past drifting canisters; at the helm you can still scoop them.');
  row('Spending', 'spend', 'What it may spend on', st.spend, [['none', 'Nothing', 'It spends nothing by choice: no cargo, no repairs away from home. It can still fly jobs.'], ['upkeep', 'Upkeep and goals', 'It buys cargo to trade, pays for repairs, and buys toward the goals you set, in order. Nothing else: with no goal set it saves.'], ['ship', 'Save for the next ship', 'As Upkeep and goals; with no goal set it saves for the next bigger ship and buys it when you can afford it.'],
    ['upgrades', 'Upgrades too', 'It also buys ships, turrets, equipment and refits when it judges them worth the price, and hires escorts if Hire escorts is on.'], ['anything', 'Anything', 'As Upgrades, and it may also buy pardons and stake credits on wagers and duels.']]);
  out.push({ group: 'Spending', path: 'spendCap', label: 'Most it may spend on one purchase', value: st.spendCap || 0, options: [], desc: st.spendCap ? `It never spends more than ${fmt(st.spendCap)} on a single upgrade.` : 'No limit on a single purchase.' });
  const J = { cargo: ['Cargo jobs', 'It takes cargo deliveries from the bars.', 'It takes no cargo jobs.'], passenger: ['Passengers', 'It carries passengers.', 'It carries no passengers.'], bounty: ['Bounties', 'It takes bounties on pirates it thinks it can beat.', 'It takes no bounty jobs.'],
    convoy: ['Convoys', 'It takes convoy escort jobs.', 'It takes no convoy jobs.'], rescue: ['Rescues', 'It takes rescue jobs.', 'It takes no rescue jobs.'], smuggle: ['Smuggling', 'It may carry contraband. Customs fine and seize it if they find it.', 'It carries no contraband.'],
    string: ['Government work', 'It takes the job chains the nations offer.', 'It leaves the nations\' job chains to you.'], story: ['The story', 'It takes the story missions as they come up.', 'It leaves the story missions for you to accept.'] };
  for (const k of JOB_KEYS) yn('Work it may take', 'jobs.' + k, J[k][0], st.jobs[k], J[k][1], J[k][2]);
  const judged = 'It answers by its own judgement of the odds.';
  row('Hails', 'hails.toll', 'A pirate demands a toll', st.hails.toll, [['pay', 'Pay', 'It pays, and runs if it cannot.'], ['refuse', 'Refuse', 'It refuses and runs.'], ['fight', 'Fight', 'It opens fire.'], ['judge', 'Teller decides', judged]]);
  row('Hails', 'hails.inspect', 'A patrol wants to inspect', st.hails.inspect, [['submit', 'Submit', 'It submits: contraband is seized and the fine paid.'], ['bribe', 'Bribe', 'It offers a bribe, and submits if it cannot pay one.'], ['run', 'Run', 'It runs. That is a crime.'], ['judge', 'Teller decides', judged]]);
  row('Hails', 'hails.surrender', 'A beaten ship surrenders', st.hails.surrender, [['accept', 'Accept', 'It takes the cargo and lets them go.'], ['board', 'Board', 'It boards, if the ship carries boarding pods.'], ['fight', 'Destroy them', 'It fights on until the ship is destroyed.'], ['judge', 'Teller decides', judged]]);
  row('Hails', 'hails.fuel', 'A stranded ship asks for fuel', st.hails.fuel, [['give', 'Give', 'It passes fuel across when it has enough.'], ['refuse', 'Refuse', 'It flies on.'], ['judge', 'Teller decides', 'It gives fuel only when the tanks can spare it for the trip ahead.']]);
  row('Decisions', 'decide', 'A choice that is yours to make', st.decide, [['wait', 'Wait for me', 'It waits for your answer until the timer runs out, then takes the highlighted option.'], ['cautious', 'Careful', 'It answers at once and takes the careful option.'], ['nerve', 'Teller decides', 'It answers at once, by your Risk setting.']]);
  row('Decisions', 'distress', 'A distress call', st.distress, [['ignore', 'Ignore', 'It never answers distress calls without you.'], ['safe', 'If safe', 'It answers when the system is within your Risk setting and no rush job is aboard.'], ['always', 'Always', 'It always answers.']]);
  row('Decisions', 'haggle', 'After a big sale', st.haggle, [['take', 'Take the price', 'It takes the price offered.'], ['eager', 'Press eager buyers only', 'It presses only a buyer who is eager (short of what you sell, or where you are Trusted).'], ['press', 'Press', 'It presses the buyer a little: a modest gain or a modest loss.'], ['hard', 'Press hard', 'It presses hard: more to win, more to lose, and a buyer who walks away makes that port harder to deal with.']]);
  yn('Fleet', 'fleet.hire', 'Hire escorts', st.fleet.hire, 'It may hire escorts (when Spending is Upgrades too or Anything) and keep captured ships as escorts.', 'It hires no escorts.');
  yn('Fleet', 'fleet.dismiss', 'Pay off escorts', st.fleet.dismiss, 'It may pay off hired escorts that are outgrown or too dear.', 'It never dismisses an escort.');
  yn('Fleet', 'fleet.refit', 'Refit escorts', st.fleet.refit, 'It may refit hired escorts (when Spending is Upgrades too or Anything).', 'It never refits escorts.');
  yn('Fleet', 'fleet.runs', 'Send stored ships on runs', st.fleet.runs, 'It may send idle ships from your hangar on trade runs and patrols.', 'Ships in your hangar stay where you put them.');
  yn('Fleet', 'tribute', 'Demand tribute', st.tribute, 'Late on, it may demand tribute from weakly defended lawless worlds.', 'It never demands tribute.');
  return out;
}

// ================================================================ the upgrade store (round seven)
// Upgrades are the captain's clicks. act.upgrades(S) is what the ship would buy, ranked by the AI's own valuation;
// act.order(S, key, opts) sets the credits aside (S.reserved: they leave S.credits until the thing is fitted or the order
// is cancelled) and queues it in S.orders; the AI flies to the nearest port that sells it and has it fitted there.
const statsOf = sh => ({ type: sh.type, hull: SHIPS[sh.type].name, dps: +sh.d.dps.toFixed(1), hp: sh.hullMax, shield: sh.shieldMax, cargo: sh.d.cargo, speed: Math.round(sh.d.speed), range: Math.floor(sh.d.fuel / sh.d.jumpCost), bays: sh.bays.length, fittings: sh.outfits.length, power: Math.round(powerOf(sh.d)) });
const dStats = d => ({ dps: +d.dps.toFixed(1), hp: d.hull, shield: d.shield, cargo: d.cargo, speed: Math.round(d.speed), range: Math.floor(d.fuel / d.jumpCost), bays: d.bays });
function whatIf(S, type, outfits, bays) { const d = derive(type, outfits, S, 1, false); if (bays) bayLevels({ d, bays }); return d; }
// What a port must have to sell (and fit) a thing: { yard | outfit | any, tech, gov }.
function needOf(kind, id) {
  if (kind === 'hull') return { yard: true, tech: SHIP_TECH[id] || 1 };
  if (kind === 'refit' || kind === 'yard') return { yard: true, tech: 0 };
  if (kind === 'baylevel' || kind === 'master') return { outfit: true, tech: 0 };
  if (kind === 'escort' || kind === 'escortRefit') return { any: true, tech: 0 };
  return { outfit: true, tech: OUTFIT_TECH[id] || 1, gov: OUTFIT_GOV[id] ? OUTFIT_GOV[id].gov : null };
}
const sellsIt = (S, p, need) => openPort(p) && !!p.services && (need.any || (need.yard ? !!p.services.ship : !!p.services.outfit)) && p.tech >= (need.tech || 0) && (!need.gov || p.gov === need.gov) && portAccess(S, p).open;
// The nearest charted port that sells it: 'here' when docked at one, { planet, name, sys, jumps }, or null.
function whereSold(S, need) {
  const here = S.mode === 'docked' ? S.dockedAt : null; if (here && sellsIt(S, here, need)) return 'here';
  let best = null;
  for (const [sid, j] of bfsSys(S, S.sysId, 40, false)) {
    if (best && j > best.jumps) break;
    const s = S.gal.systems[sid]; if (!(s.visited || s.yard)) continue;
    for (const p of s.planets) if (p !== here && (p.visitedOnce || (s.yard && p === s.planets[0])) && sellsIt(S, p, need)) { best = { planet: p.id, name: p.name, sys: sid, jumps: j }; break; }
  }
  return best;
}
// Everything the AI would consider buying for this ship as she stands, valued as it values them (memoised on the build).
// (round ten: the Armoury's open marks gate it; yard work in place of numbered refits; no bay levels)
function upCands(S) {
  const sh = S.ship, pol = S.policy, sig = [sh.type, sh.outfits.join(','), pol, JSON.stringify(armState(S).open), (sh.yard || []).join(','), sh.bays.map(b => b.mw ? 1 : 0).join(''), Object.keys((S.book && S.book.spent) || {}).join(','), JSON.stringify(S.legacy || {}), openThreats(S).map(t => t.cls).join(','), (S.beats || []).filter(t => S.t - t < 3600).length].join('|');
  if (S._up && S._up.sig === sig) return S._up.list;
  const base = valueOf(sh.type, sh.outfits, S, pol), list = [], d0 = sh.d, hp0 = Math.max(1, d0.hull + d0.shield), beat = Math.min(3, (S.beats || []).filter(t => S.t - t < 3600).length), cov = pol !== 'hunter';
  // round eleven (coordinator): a counter to a threat met three times lately with none fitted (COVER) gets GOALS.coverW a class; after a beating in the last hour,
  // what adds hull or shield gets its share of hull and shield x GOALS.lossW a beating (at most three)
  const rate = (c, v, outs) => { c.gainV = v / base;
    if (c.kind !== 'yard' && cov) { const a = answers(S, c.k).length; if (a) c.gainV *= 1 + GOALS.coverW * Math.min(3, a); }
    if (beat && outs) { const d1 = Array.isArray(outs) ? derive(sh.type, outs, S) : outs, up = (d1.hull + d1.shield) / hp0 - 1; if (up > 0.002) c.gainV *= 1 + GOALS.lossW * beat * up; }
    c.score = Math.log(Math.max(c.gainV, 1e-9)) / Math.max(c.cost, 1); return c; };
  for (const k of Object.keys(OUTFIT_TECH)) {
    const o = OUTFITS[k]; if (!o || !armOk(S, k)) continue;
    if (k === 'pod') { if (!sh.d.pod && fits(sh.type, sh.outfits, k)) list.push({ kind: 'outfit', k, cost: o.cost, gainV: 2, score: 1 }); continue; }
    if (fits(sh.type, sh.outfits, k)) { if (bayPlanOk(S, sh.type, [...sh.outfits, k], k)) { const c = rate({ kind: o.bay ? 'bay' : 'outfit', k, cost: o.cost }, valueOf(sh.type, [...sh.outfits, k], S, pol), [...sh.outfits, k]); repeatK(S, c, k); if (c.gainV > 1.004) list.push(c); } continue; }
    let best = null; const tried = new Set();
    for (const x of sh.outfits) {
      if (x === k || x === 'pod' || tried.has(x) || !!OUTFITS[x].bay !== !!o.bay) continue; tried.add(x);
      const without = sh.outfits.slice(); without.splice(without.indexOf(x), 1);
      if (!fits(sh.type, without, k) || !bayPlanOk(S, sh.type, [...without, k], k)) continue;
      const c = rate({ kind: o.bay ? 'bay' : 'outfit', k, swap: x, cost: Math.max(o.cost - Math.round(OUTFITS[x].cost * 0.6), Math.round(o.cost * 0.25)) }, valueOf(sh.type, [...without, k], S, pol), [...without, k]);
      if (c.gainV > 1.004 && (!best || c.score > best.score)) best = c;
    }
    if (best) list.push(best);
  }
  const y = sh.yard || (sh.yard = []);
  for (const id of yardOffers(sh)) { // (round fourteen: the marks of the works she has, in their own slots)
    let v, d, dy; yardTry(S, sh, id, () => { v = valueOf(sh.type, sh.outfits, S, pol); d = derive(sh.type, sh.outfits, S, 1, false); dy = derive(sh.type, sh.outfits, S); });
    list.push(rate({ kind: 'yard', k: id, cost: yardCost(S, sh.type, id), d }, v, dy));
  }
  for (const m of masterOffers(S)) list.push(rate({ kind: 'master', k: m.id, slot: m.slot, cost: m.cost }, base * m.gainV, null)); // round fourteen: Masterwork
  S._up = { sig, list }; return list;
}
// (round eleven) A repeat outfit is worth less: each copy already carried cuts the next one's gain by GOALS.repeatFall, and once the copies would take more than
// GOALS.repeatShare of the hull's space the item is `capped` (still on sale, never starred). Bay fittings are not repeats: a ship is meant to carry four turrets.
function repeatK(S, c, k) {
  const o = OUTFITS[k], sh = S.ship; if (o.bay) return; const n = sh.outfits.filter(x => x === k).length;
  if (n) { c.gainV = 1 + (c.gainV - 1) * Math.pow(GOALS.repeatFall, n); c.score = Math.log(Math.max(c.gainV, 1e-9)) / Math.max(c.cost, 1); }
  c.capped = (n + 1) * (o.mass || 0) > GOALS.repeatShare * (SHIPS[sh.type].space || 1); c.copies = n;
}
// What a new mount opens: the families of that mount the captain has open (for the hull card's "opens: ...").
function mountOpens(S, k) { const m = hullMount(k), was = hullMount(S.ship.type); if (!m || mountIx(m) <= mountIx(was)) return []; return Object.entries(ARMOURY).filter(([, A]) => A.mount === m).map(([f, A]) => ({ family: f, name: A.name, open: armMk(S, f) >= 1 })); }
// The store: [{ key, kind, id, slot?, name, cost, affordable, pct, gain: { dps, hp, shield, cargo, speed, range, bays }, replaces?, where, lock, starred, why, worse, eta, recommended (= starred), ordered, score }].
// A hull also carries costKeep (the full price, the old ship kept), canKeep, keepChoice, sold, yardFit (the stock fit she comes with), mount and opens.
export function upgradeList(S) {
  const sh = S.ship, out = [], cur = dStats(whatIf(S, sh.type, sh.outfits)), docked = S.mode === 'docked' ? S.dockedAt : null, base = valueOf(sh.type, sh.outfits, S, S.policy);
  const gainOf = d => { const s = dStats(d), g = {}; for (const k in s) g[k] = +(s[k] - cur[k]).toFixed(1); return g; };
  const zero = () => ({ dps: 0, hp: 0, shield: 0, cargo: 0, speed: 0, range: 0, bays: 0 });
  const wmemo = {}, where = need => { const key = JSON.stringify(need); return key in wmemo ? wmemo[key] : (wmemo[key] = whereSold(S, need)); };
  const fresh = armState(S).fresh || {};
  const push = u => {
    u.ordered = (S.orders || []).some(o => o.key === u.key);
    if (!u.lock && !u.where) u.lock = 'No charted port sells this yet';
    if (u.ordered) u.lock = 'Already ordered';
    u.desc = u.desc || upDesc(S, u); u.lock = u.lock || null; u.affordable = !u.lock && S.credits >= u.cost; u.pct = clamp(S.credits / Math.max(1, u.cost), 0, 1);
    { const f = u.id && OUTFITS[u.id] && OUTFITS[u.id].family; u.fresh = !!(f && fresh[f] && S.t - fresh[f] < 600 && OUTFITS[u.id].mk === armMk(S, f)); }
    out.push(u);
  };
  // hulls: the next two on this order's ladder, with the yard's stock fit counted in what she does
  const path = HULL_PATH[S.policy] || HULL_PATH.trader, rank = hullRank(sh.type), hullOnOrder = (S.orders || []).some(o => o.kind === 'hull');
  path.filter(k => SHIPS[k].cost > SHIPS[sh.type].cost && hullRank(k) > rank).slice(0, 2).forEach(k => {
    const deal = hullDeal(S, k), tr = transferOutfits(k, sh.outfits), fit = yardFitList(S, k, tr.kept), d = whatIf(S, k, [...tr.kept, ...fit]);
    push({ key: 'hull:' + k, kind: 'hull', id: k, name: SHIPS[k].name, cost: deal.cost, need: deal.need, costKeep: hullPrice(S, k), canKeep: hangarRoom(S), tradeInValue: Math.max(0, hullPrice(S, k) - deal.cost), keepChoice: hangarRoom(S), sold: tr.sold.length, gain: gainOf(d), replaces: SHIPS[sh.type].name,
      yardFit: fit, mount: SHIPS[k].mount, opens: mountOpens(S, k), where: where(needOf('hull', k)), lock: hullOnOrder ? 'A hull is already on order' : hullLicence(S, k) ? hullLicence(S, k) : k === 'leviathan' && levAur(S) ? `Needs Known standing with the Aurelians (you: ${Math.round(S.rep.aur ?? 0)} / ${GOALS.leviathanRep})` : null, score: Math.log(Math.max(1.01, deal.v / base)) / deal.cost, gainV: deal.v / base });
  });
  const cands = upCands(S).slice().sort((a, b) => b.score - a.score), took = { bay: 0, outfit: 0, yard: 0, master: 0 };
  for (const c of cands) {
    if (took[c.kind] >= (c.kind === 'yard' ? 3 : c.kind === 'master' ? 2 : 4)) continue; took[c.kind]++;
    if (c.kind === 'master') { const b = sh.bays[c.slot], o = OUTFITS[b.id], list = sh.outfits.slice(); push({ key: `master:${c.slot}`, kind: 'master', id: b.id, slot: c.slot, name: `Masterwork: ${o.name}`, cost: c.cost, gain: gainOf(whatIf(S, sh.type, list, sh.bays.map(x => x === b ? { ...x, mw: 1 } : x))), where: where(needOf('master', b.id)), score: c.score, gainV: c.gainV, desc: `Masterwork on the ${o.name} in bay ${c.slot + 1}: ${Math.round(MASTER.k * 100)}% more of what it does. One to a bay, on a Leviathan; it goes with the fitting while it stays in that bay.` }); continue; }
    if (c.kind === 'yard') { const W = YARDWORK[c.k]; push({ key: 'yard:' + c.k, kind: 'yard', id: c.k, name: W.name, cost: c.cost, gain: gainOf(c.d), where: where(needOf('yard', c.k)), score: c.score, gainV: c.gainV, desc: `Shipyard upgrade to the ${SHIPS[sh.type].name}: ${W.desc}. It stays with this ship, in the hangar too (${(sh.yard || []).length} of ${yardSlots(sh.type)} slots used).` }); continue; }
    const o = OUTFITS[c.k], list = sh.outfits.slice(); if (c.swap) list.splice(list.indexOf(c.swap), 1); list.push(c.k);
    const g = OUTFIT_GOV[c.k], lock = g && !(S.rep[g.gov] >= g.rep || S.perks[g.gov]) ? `Needs better standing with ${theGov(g.gov)}` : null;
    const u = { kind: c.kind, id: c.k, name: o.name, cost: c.cost, gain: gainOf(whatIf(S, sh.type, list)), where: where(needOf(c.kind, c.k)), lock, score: c.score, gainV: c.gainV, capped: !!c.capped, copies: c.copies || 0 };
    if (c.swap) { u.replaces = OUTFITS[c.swap].name; u.swap = c.swap; }
    if (c.kind === 'bay') { const b = c.swap ? sh.bays.find(x => x.id === c.swap) : sh.bays.find(x => !x.id); if (!b) { took.bay--; continue; } u.slot = b.slot; u.key = `bay:${b.slot}:${c.k}`; } else u.key = 'outfit:' + c.k;
    push(u);
  }
  // escorts: who is for hire in this bar (priced against fittings of the same guns), and the refits the escorts we have could take; never starred
  if (docked) for (const o of hireOffers(S, docked)) { const d = derive(o.type, npcOutfits(o.type), null, o.scale, true);
    push({ key: 'escort:' + o.key, kind: 'escort', id: o.type, hire: o.key, name: `${o.name} (${o.rank ? o.rank + ' ' : ''}${o.hull})`, cost: o.cost, fee: o.fee, gain: { ...zero(), dps: +d.dps.toFixed(1), hp: d.hull, shield: d.shield }, where: 'here', lock: S.fleet.length >= fleetMaxOf(S) ? 'Your fleet is full' : null, score: 0 }); }
  for (const r of S.fleet) { const c = act.escortUpgradeCost(S, r.id); if (c == null) continue; const d = derive(r.type, r.outfits, null, r.scale || 1, true), k = WORLD.escortTierScale - 1;
    push({ key: 'escortRefit:' + r.id, kind: 'escortRefit', id: r.id, name: `Refit the ${r.name}`, cost: c, fee: Math.round(r.fee * WORLD.escortTierFee), gain: { ...zero(), dps: +(d.dps * k * 0.5).toFixed(1), hp: Math.round(d.hull * k), shield: Math.round(d.shield * k) }, where: docked ? 'here' : where(needOf('escortRefit')), score: 0 }); }
  starStore(S, out, cur);
  return out;
}
// One plain line on what a store entry does.
function upDesc(S, u) {
  const o = OUTFITS[u.id], g = u.gain || {}, n = v => fmt(Math.abs(Math.round(v)));
  if (u.kind === 'hull') { const b = SHIPS[u.id], op = (u.opens || []).map(x => x.name.replace(/ Turret| Tube| Bay| Projector/, '')); return `A new ship: ${b.turrets} bays (${{ S: 'Small', M: 'Medium', H: 'Heavy', C: 'Capital' }[b.mount] || ''} mount), ${b.guns} fixed guns, ${b.cargo} t of hold. Fittings that fit go across with you${(u.yardFit || []).length ? `, and the yard adds ${u.yardFit.map(k => OUTFITS[k].name).join(', ')}` : ''}.${op.length ? ` Unlocks: ${op.join(', ')}.` : ''}`; }
  if (u.kind === 'refit') return (REFITS[u.id] && REFITS[u.id].desc) || `Shipyard upgrade to the ship itself: it stays with the ship whatever is fitted.`;
  if (u.kind === 'yard') return YARDWORK[u.id] ? `Shipyard upgrade: ${YARDWORK[u.id].desc}. It stays with this ship.` : '';
  if (u.kind === 'baylevel') return `Shipyard upgrade to the ${o ? o.name : 'fitting'} in bay ${(u.slot ?? 0) + 1}: ${Math.round(ECON.bayLvStat * 100)}% more of what it already does, each level.`;
  if (u.kind === 'escort') return `Hires this captain to fly with you and fight beside you. Costs ${fmt(u.fee || 0)} a day after the signing fee.`;
  if (u.kind === 'escortRefit') return `Refits your escort: about ${Math.round((WORLD.escortTierScale - 1) * 100)}% more hull and shield and harder-hitting guns. Her daily fee rises to ${fmt(u.fee || 0)}.`;
  if (!o) return '';
  if (o.kind === 'turret') return `${typeof o.desc === 'string' ? o.desc + '. ' : ''}A turret for one bay: aims by itself, ${o.range} range${o.ammoMax ? `, ${o.ammoMax} shots reloaded in port` : ''}.`;
  if (o.kind === 'weapon') return `A fixed gun that fires ahead: ${o.dmg} damage a shot, ${o.range} range${o.shieldBonus ? ', strong against shields' : ''}${o.ammoMax ? `, ${o.ammoMax} shots reloaded in port` : ''}.`;
  if (typeof o.desc === 'string' && o.desc) return o.bay ? `${o.desc}. Takes one bay.` : o.desc + '.';
  if (o.shield) return `Adds ${n(o.shield)} shield.`; if (o.hull) return `Adds ${n(o.hull)} armour.`; if (o.cargo) return `Adds ${n(o.cargo)} t of hold.`; if (o.fuel) return `Adds ${Math.round(o.fuel / JUMP_FUEL)} jump${o.fuel > JUMP_FUEL ? 's' : ''} of fuel.`;
  if (o.speed || o.turn) return 'Makes the ship faster or quicker to turn.';
  return '';
}
const orderNeed = o => needOf(o.kind, o.id);
// Where an order will be fitted: the nearest port that sells it, or (when none will have us) the home port.
function orderWhere(S, o) {
  const w = whereSold(S, orderNeed(o)); if (w) return w;
  const hp = homePort(S); if (!hp || !openPort(hp)) return null;
  if (atHome(S)) return 'here';
  const p = bfsPath(S.gal, S.sysId, hp.sys); return p ? { planet: hp.id, name: hp.name, sys: hp.sys, jumps: p.length - 1, home: true } : null;
}
function placeOrder(S, key, opts = {}) {
  const refuse = why => { S.fx.push({ type: 'refused', what: 'order', key, why }); return false; };
  const u = upgradeList(S).find(x => x.key === key); if (!u) return refuse('Not on offer');
  if (u.lock) return refuse(u.lock);
  let cost = u.cost, tradeIn = true;
  if (u.kind === 'hull') { tradeIn = opts.tradeIn != null ? !!opts.tradeIn : !(u.canKeep && S.credits >= u.costKeep); if (!tradeIn && !u.canKeep) return refuse('The hangar is full'); if (!tradeIn) cost = u.costKeep; }
  if (S.credits < cost) return refuse('Not enough credits');
  if ((u.kind === 'escort') && u.where !== 'here') return refuse('Dock at her port to hire her');
  const o = { key, kind: u.kind, id: u.kind === 'escort' ? u.hire : u.id, slot: u.slot ?? null, swap: u.swap || null, name: u.name, cost, tradeIn, move: opts.move !== false, where: u.where, t: S.t, by: opts.by || 'captain', starred: !!u.starred, goal: opts.goal ?? null };
  S.credits -= cost; S.reserved = (S.reserved || 0) + cost; (S.orders || (S.orders = [])).push(o); if (S.offer && S.offer.key === key) S.offer = null;
  S.fx.push({ type: 'orderPlaced', key, kind: o.kind, id: o.id, name: o.name, cost, where: o.where, tradeIn: o.kind === 'hull' ? tradeIn : undefined });
  if (o.where !== 'here') logMsg(S, `Ordered: ${o.name}, ${fmt(cost)} set aside. To be fitted at ${o.where.name}.`, 'buy');
  if (o.where === 'here') fitOrder(S, o, S.dockedAt);
  else if (S._away) o.away = true;
  else if (S.mode === 'docked') planNext(S, S.dockedAt);
  else if (!S.manual && !S.ap.route.length && !S.siege && !S.fight && !S.ap.flee && !(S.ap.goal && S.ap.goal.planet != null)) arriveIdle(S);
  return o;
}
function cancelOrder(S, key) {
  const o = (S.orders || []).find(x => x.key === key); if (!o) return false;
  S.orders = S.orders.filter(x => x !== o); S.reserved = Math.max(0, (S.reserved || 0) - o.cost); S.credits += o.cost;
  S.fx.push({ type: 'orderCancelled', key, name: o.name, refund: o.cost }); logMsg(S, `Order cancelled: ${o.name}. ${fmt(o.cost)} refunded.`, 'buy');
  if (S.mode === 'docked') planNext(S, S.dockedAt); else if (!S.manual && /^Heading to .* to fit /.test(S.ap.note || '')) arriveIdle(S);
  return true;
}
// Docked where it is sold: the reserve is released and the thing is bought and fitted through the ordinary shop calls.
function fitOrder(S, o, pl) {
  const before = statsOf(S.ship), sh = S.ship, c0 = S.credits + o.cost; let ok = false;
  S.reserved = Math.max(0, (S.reserved || 0) - o.cost); S.credits += o.cost; S.orders = S.orders.filter(x => x !== o);
  if (o.kind === 'hull') ok = buyHull(S, o.id, { tradeIn: o.tradeIn, move: o.move, by: 'captain' });
  else if (o.kind === 'bay') ok = !!sh.bays[o.slot] && act.fitBay(S, o.slot, o.id);
  else if (o.kind === 'baylevel') ok = upgradeBay(S, o.slot);
  else if (o.kind === 'master') ok = buyMaster(S, o.slot);
  else if (o.kind === 'refit') ok = buyRefit(S, o.id);
  else if (o.kind === 'yard') ok = buyYardWork(S, o.id);
  else if (o.kind === 'outfit') { if (o.swap && sh.outfits.includes(o.swap) && !fits(sh.type, sh.outfits, o.id)) sellOutfit(S, o.swap); ok = buyOutfit(S, o.id); }
  else if (o.kind === 'escort') ok = hire(S, o.id);
  else if (o.kind === 'escortRefit') ok = act.upgradeEscort(S, o.id);
  if (!ok) { S.fx.push({ type: 'orderFailed', key: o.key, name: o.name, refund: o.cost, planet: pl ? pl.id : null }); logMsg(S, `${o.name} could not be fitted${pl ? ' at ' + pl.name : ''}. The ${fmt(o.cost)} set aside is refunded.`, 'buy'); return false; }
  S.fx.push({ type: 'orderFitted', key: o.key, kind: o.kind, id: o.id, name: o.name, cost: c0 - S.credits, by: o.by || 'captain', goal: o.goal || null, starred: !!o.starred, choice: o.kind === 'bay' || o.kind === 'yard' || (o.goal && /^(arm|yard|book):/.test(((S.goals || []).find(g => g.id === o.goal) || {}).key || '')), before, after: statsOf(S.ship), planet: pl ? pl.id : null, planetName: pl ? pl.name : null });
  S.stats.ordersFitted = (S.stats.ordersFitted || 0) + 1; updateGoal(S); return true;
}
function fitOrdersHere(S, pl) {
  for (const o of (S.orders || []).slice()) { if (!S.orders.includes(o)) continue; const need = orderNeed(o); if (sellsIt(S, pl, need) || (S.home && pl.id === S.home.planet && !whereSold(S, need))) fitOrder(S, o, pl); }
}
// The first order that needs a trip: { o, w } with w the port to make for.
function orderTrip(S) {
  for (const o of S.orders || []) { const w = orderWhere(S, o); o.where = w; if (w && w !== 'here') return { o, w }; }
  return null;
}
// An offer: fx `upgradeOffer { ...the store's entry }` and S.offer = { key, until }. At most one every HOME.offerEvery seconds; hulls first.
function makeOffer(S, u) { const seen = S.offerSeen || (S.offerSeen = {}); seen[u.key] = (seen[u.key] || 0) + 1; S.offerT = S.t + Math.max(HOME.offerEvery, GOALS.offerEvery); S.offer = { key: u.key, t0: S.t, until: S.t + HOME.offerT }; S.fx.push({ type: 'upgradeOffer', ...u }); S.stats.offers = (S.stats.offers || 0) + 1; }
const aiBuys = S => maySpend(S, 'upgrades') && (S.auto.shop || S.auto.ships);
function offerTick(S) {
  if (S.offer && S.t > S.offer.until) S.offer = null;
  if (S.handover && S.t > S.handover.until + 60) S.handover = null;
  if (S.offer || S.t < (S.offerT || 0) || S.handoff || aiBuys(S) || (S.goals || []).some(g => !g.done)) return; // (round ten: with a goal set Teller buys toward it; no offers)
  const L = upgradeList(S), seen = S.offerSeen || (S.offerSeen = {});
  for (const k in seen) { const u = L.find(x => x.key === k); if (!u || S.credits < u.cost * 0.6) delete seen[k]; } // (it may be offered again once it has gone out of reach and come back)
  const can = L.filter(u => u.affordable && !seen[u.key] && u.kind !== 'escort' && u.kind !== 'escortRefit'), u = can.find(x => x.starred);
  if (u) makeOffer(S, u);
}
// In port with upgrades not authorised: say what could be had here (an offer, if one is due) and note that it was passed up.
function dockOffer(S, pl) {
  if ((S.goals || []).some(g => !g.done)) return; // round ten
  const L = upgradeList(S), here = L.filter(u => u.where === 'here' && u.affordable), u = here.find(x => x.starred);
  if (!u) return;
  if (hasNode(S, 'allowance') && L.some(x => x.allowance)) return; // round eleven: the Allowance buys (progressTick): nothing is passed up
  declineNote(S, 'upgrade', `buy ${u.kind === 'hull' ? 'a ' : ''}${u.name} at ${pl.name}`, 'Spending is set to "Upkeep and goals", so upgrades are yours to order');
  if (!S.offer && S.t >= (S.offerT || 0) && ((S.offerSeen || {})[u.key] || 0) < HOME.offerMax) makeOffer(S, u);
}
// A new hull, however it is paid for. Trade-in is the old deal (buyShip: the old hull and what will not fit are sold to the yard).
// Keep (opt.tradeIn === false, and a berth free at home) costs the full price: the old ship goes to the hangar with whatever stays
// aboard her (opt.move === false: everything, and the new hull comes with a yard's bare fit; otherwise the fittings that fit follow the captain).
function buyHull(S, k, opt = {}) {
  const old = S.ship, before = statsOf(old), c0 = S.credits, by = opt.by || 'captain', keep = opt.tradeIn === false && hangarRoom(S);
  if (!SHIPS[k]) return false;
  let rec = null, lost = 0;
  if (!keep) { lost = transferOutfits(k, old.outfits).sold.length; if (!buyShip(S, k)) return false; }
  else {
    const full = hullPrice(S, k); if (S.credits < full) return false;
    const move = opt.move !== false, stock = []; for (const x of ['blaster', 'turret_blaster_1', 'pod']) if (fits(k, stock, x)) stock.push(x);
    const tr = move ? transferOutfits(k, old.outfits) : { kept: stock, sold: old.outfits.slice() };
    spend(S, full); rebate(S, full, { hull: k });
    const sh = makeShip(k, tr.kept, 'player', S);
    Object.assign(sh, { x: old.x, y: old.y, ang: old.ang, data: old.data || 0, dataN: old.dataN || 0 }); sh.cargo = {};
    for (const [id, c] of Object.entries(old.cargo)) sh.cargo[id] = c;
    S.ship = sh; if (move) carryLevels(old, sh); refreshShip(sh, S, false); S.stats.buys = (S.stats.buys || 0) + 1;
    { const fit = applyYardFit(S, sh); if (fit.length) { S.fx.push({ type: 'yardFit', ids: fit }); logMsg(S, `The shipyard fits the new ship at no charge: ${fit.map(x => OUTFITS[x].name).join(', ')}.`, 'buy'); } } // round ten
    const pool = tr.sold.slice(), bays = old.bays.map(b => { const i = b.id ? pool.indexOf(b.id) : -1; if (i < 0) return { id: null, lvl: 0 }; pool.splice(i, 1); return { id: b.id, lvl: b.lvl || 0 }; });
    if (!tr.sold.some(x => OUTFITS[x] && OUTFITS[x].dmg)) for (const x of HOME.stockFit) if (fits(old.type, tr.sold, x)) { tr.sold.push(x); if (OUTFITS[x].bay) { const b = bays.find(y => !y.id); if (b) b.id = x; } } // (the yard leaves her a basic fit: a stored ship with no guns can do no work)
    rec = storeShip(S, old.type, S.shipName || SHIPS[old.type].name, tr.sold, bays, old.hull / old.hullMax, true);
    rec.yard = (old.yard || []).slice(); S.shipName = freshName(S, 77 + rec.id * 31); // round ten: a name no ship of ours has
    S.fx.push({ type: 'purchase', what: 'ship', id: k }, { type: 'upgrade', x: sh.x, y: sh.y }); dockNote(S, 'purchases', { kind: 'ship', id: k, name: SHIPS[k].name, cost: full });
    logMsg(S, `Bought a ${SHIPS[k].name}. The ${rec.name} (${SHIPS[old.type].name}) ${rec.job.kind === 'delivery' ? 'is on her way to the hangar at ' + S.home.name : 'is in the hangar'}. Your new ${SHIPS[k].name.split(' ')[0]} is called the ${S.shipName}.`, 'buy');
  }
  S.handover = { t0: S.t, until: S.t + HOME.handoverT, from: old.type, to: k, by };
  S.newHull = { t0: S.t, until: S.t + GOALS.grace, type: k }; // round eleven (R4-9): her first minutes are flown cautiously and out of serious fights, until her bays are fitted
  S.fx.push({ type: 'newShip', from: old.type, to: k, name: S.shipName, cost: c0 - S.credits, by, before, after: statsOf(S.ship), kept: S.ship.outfits.length, lost, stored: rec ? rec.id : null, tradeIn: !keep, planet: S.dockedAt ? S.dockedAt.id : null });
  updateGoal(S); return true;
}

// ================================================================ the home starport and the hangar (round seven)
// S.home = { planet, sys, name, since }: the start port until the captain moves it. Free berth, fuel and repairs there; the insurers
// deliver there; orders nobody else will fill are fitted there. S.hangar holds the ships not being flown:
// { id, type, name, outfits, bays: [{ id, lvl }], hp (0..1), job: { kind: 'idle' | 'escort' | 'trade' | 'patrol' | 'delivery', ... } }.
const homePort = S => (S.home && S.gal.systems[S.home.sys] ? planetById(S, S.home.planet) || null : null);
const atHome = S => S.mode === 'docked' && !!S.home && !!S.dockedAt && S.dockedAt.id === S.home.planet;
const homeLv = (S, k) => (S.homeUp && S.homeUp[k]) || 0;
const hangarSlots = S => HOME.slots + homeLv(S, 'slots') + (hasNode(S, 'hangarMaster') ? 1 : 0) + rankBerths(S) + (S.home && (planetById(S, S.home.planet) || {}).big ? STATIONS.hangar : 0); // (a berth more while home is a great station)
const hangarRoom = S => !!S.home && (S.hangar || []).length < hangarSlots(S);
const hangarById = (S, id) => (S.hangar || []).find(r => r.id === id || String(r.id) === String(id)) || null;
const recDerive = r => derive(r.type, r.outfits, null, 1, true);
const recWorth = r => SHIPS[r.type].cost * 0.65 + r.outfits.reduce((a, k) => a + OUTFITS[k].cost * (OUTFITS[k].bay ? ECON.bayWorth : 0.6), 0);
const recSale = r => Math.round(SHIPS[r.type].cost * HOME.sellHull + r.outfits.reduce((a, k) => a + OUTFITS[k].cost * HOME.sellFit, 0));
const recRate = (S, r) => ECON.rate0 * Math.pow(Math.max(recWorth(r), HOME.worthMin) / 7000, ECON.rateExp) * rich(S);
const refPower = type => powerOf(derive(type, npcOutfits(type), null, 1, true));
function baysFor(type, outfits, bays) {
  const n = SHIPS[type].turrets || 1, pool = outfits.filter(k => OUTFITS[k] && OUTFITS[k].bay), out = [];
  for (let i = 0; i < n; i++) { const b = bays && bays[i], j = b && b.id ? pool.indexOf(b.id) : -1; if (j >= 0) { pool.splice(j, 1); out.push({ id: b.id, lvl: b.lvl || 0, mw: b.mw || 0 }); } else out.push({ id: null, lvl: 0 }); }
  for (const b of out) if (!b.id && pool.length) b.id = pool.shift();
  return out;
}
// A ship into the hangar. Away from home she is delivered: job 'delivery' for a day or two a jump.
function storeShip(S, type, name, outfits, bays, hp, deliver) {
  const outs = outfits.filter(k => OUTFITS[k]), rec = { id: UID++, type, name: name || SHIPS[type].name, outfits: outs, bays: baysFor(type, outs, bays), hp: clamp(hp ?? 1, 0.05, 1), job: { kind: 'idle' }, t: S.t };
  if (deliver && !atHome(S)) { const p = S.home ? bfsPath(S.gal, S.sysId, S.home.sys) : null; rec.job = { kind: 'delivery', days: Math.max(1, HOME.deliverDays * (p ? p.length - 1 : 3)) }; }
  (S.hangar || (S.hangar = [])).push(rec); return rec;
}
// What a day of a run brings home, and the chance a day of trouble.
function runPay(S, r, kind) {
  // a stored ship earns as the flagship does, less by as much as she is the lesser ship: the flagship's own income (the runs' share taken out), by the two ships' worth on the stage curve
  const d = recDerive(r), own = Math.max(stageRate(S), (S.income.slow || 0) - (S.fleetRate || 0)), day = own * 90 * Math.min(1, Math.pow(Math.max(recWorth(r), HOME.worthMin) / Math.max(shipValue(S), 7000), ECON.rateExp));
  if (kind === 'trade') return Math.round(day * HOME.run.trade * nodeK(S, 'factor', 1) * clamp(0.5 + 0.5 * d.cargo / Math.max(8, SHIPS[r.type].cargo), 0.5, 1.8));
  return Math.round(day * HOME.run.patrol * clamp(powerOf(d) / Math.max(1, refPower(r.type)), 0.15, 1.5));
}
function homeDanger(S) {
  const hs = S.home ? S.home.sys : S.gal.start, key = S.galIndex + ':' + hs; if (S._hd && S._hd.key === key) return S._hd.v;
  let sum = 0, n = 0; for (const [sid] of bfsSys(S, hs, HOME.reach, false)) { sum += S.gal.systems[sid].danger; n++; }
  S._hd = { key, v: n ? sum / n : 0 }; return S._hd.v;
}
function runRisk(S, r, kind) {
  let p = HOME.risk[kind] * (HOME.riskBase + homeDanger(S)) * (1 - HOME.up.battery.cut * homeLv(S, 'battery'));
  if (kind === 'patrol') p *= clamp(refPower(r.type) / Math.max(1, powerOf(recDerive(r))), 0.7, 2.5); // a ship short of guns has no business on patrol
  else if (!recArmed(r)) p *= HOME.unarmedRisk; // an unarmed ship on a trade run is easy meat
  return clamp(p, 0, 0.5);
}
const recArmed = r => recDerive(r).dps > 0;
const fleetRecOf = (S, r) => S.fleet.find(f => f.hangar === r.id) || null;
function leaveFleet(S, r) {
  const f = fleetRecOf(S, r); if (!f) return;
  const e = S.ents.find(x => x.escort === f && !x.dead); r.hp = clamp(e ? e.hull / e.hullMax : f.hf ?? 1, 0.05, 1);
  S.fleet = S.fleet.filter(x => x !== f); if (e) { e.escort = null; e.role = 'trader'; e.gov = 'none'; e.team = 'trader'; e.ai.leave = true; }
}
// Give a stored ship a job: 'idle' (recalled), 'trade', 'patrol' or 'escort'. The captain can from anywhere; the AI only with standing.fleet.runs.
function shipJob(S, id, kind, by = 'captain') {
  const r = hangarById(S, id); if (!r || !['idle', 'trade', 'patrol', 'escort'].includes(kind) || r.job.kind === 'delivery') return false;
  if (r.job.kind === kind) return true;
  if ((kind === 'escort' || kind === 'patrol') && !recArmed(r)) { S.fx.push({ type: 'refused', what: 'shipJob', why: 'No guns fitted' }); return false; }
  if (kind === 'escort') {
    if (S.fleet.length >= fleetMaxOf(S) || r.hp < 0.3) { S.fx.push({ type: 'refused', what: 'shipJob', why: r.hp < 0.3 ? 'She is not fit to fly' : 'Your fleet is full' }); return false; }
    const d = recDerive(r), frac = powerOf(d) / Math.max(1, powerOf(S.ship.d));
    const f = { id: UID++, key: 'hangar:' + r.id, hangar: r.id, type: r.type, outfits: r.outfits.slice(), scale: 1, name: r.name, kind: 'hangar', fee: Math.max(5, Math.round(stageRate(S) * 90 * WORLD.escortFee * HOME.wage * clamp(frac, 0.1, 1.2))), hf: r.hp, power: Math.round(powerOf(d)), rank: '' };
    S.fleet.push(f); if (S.mode === 'space') escortEnt(S, f, S.fleet.length - 1);
    r.job = { kind, by, since: S.day, wage: f.fee };
  } else {
    if (r.job.kind === 'escort') leaveFleet(S, r);
    r.job = { kind, by, since: S.day, earned: 0, days: 0 };
    if (kind !== 'idle') { r.job.rate = runPay(S, r, kind); r.job.risk = r.job.riskPerRun = +runRisk(S, r, kind).toFixed(4); r.job.runDays = 1; if (r.hp < HOME.layUp) r.job.laidUp = true; }
  }
  S.fx.push({ type: 'fleetReport', id: r.id, name: r.name, kind, result: kind === 'idle' ? 'recalled' : 'sent', by });
  return true;
}
function hangarReport(S, r, result, extra = {}) { S.fx.push({ type: 'fleetReport', id: r.id, name: r.name, kind: r.job.kind, result, hp: +r.hp.toFixed(2), ...extra }); }
// Once a day: deliveries arrive, ships on runs earn (income kind `fleet`) and meet trouble, ships at home are mended.
function hangarDay(S) {
  const st = orders(S), mend = HOME.mend + HOME.up.yard.mend * homeLv(S, 'yard'), L = S.fleetLedger || (S.fleetLedger = { days: 0, earned: 0 });
  let any = false;
  // all the runs together never bring home more than HOME.cap of what the flagship is making: the hangar helps, it does not carry her
  const want = (S.hangar || []).reduce((a, r) => a + ((r.job.kind === 'trade' || r.job.kind === 'patrol') && !r.job.laidUp ? runPay(S, r, r.job.kind) : 0), 0), capK = Math.min(1, HOME.cap * Math.max((S.income.slow || 0) - (S.fleetRate || 0), stageRate(S)) * 90 / Math.max(1, want));
  let paid = 0;
  for (const r of (S.hangar || []).slice()) {
    const j = r.job;
    if (j.kind === 'delivery') { j.days -= 1; if (j.days <= 0) { r.job = { kind: 'idle' }; hangarReport(S, r, 'arrived'); logMsg(S, `The ${r.name} has reached the hangar at ${S.home ? S.home.name : 'home'}.`, 'fleet'); } continue; }
    if (j.kind === 'escort') { if (!fleetRecOf(S, r)) r.job = { kind: 'idle' }; continue; }
    if (j.kind === 'idle') {
      if (r.hp < 1) r.hp = Math.min(1, r.hp + mend);
      if (j.by === 'captain' || r.hp < 0.95) continue;
      const best = !recArmed(r) || runPay(S, r, 'trade') * (1 - 3 * runRisk(S, r, 'trade')) >= runPay(S, r, 'patrol') * (1 - 3 * runRisk(S, r, 'patrol')) ? 'trade' : 'patrol';
      if (st.fleet.runs) shipJob(S, r.id, best, 'ai'); else declineNote(S, 'runs', `send the ${r.name} on a ${best} run`, 'stored ships stay put unless fleet runs are authorised');
      continue;
    }
    if (j.laidUp) { r.hp = Math.min(1, r.hp + mend); if (r.hp >= 0.95) { j.laidUp = false; hangarReport(S, r, 'back'); } continue; }
    j.rate = Math.round(runPay(S, r, j.kind) * capK); j.risk = j.riskPerRun = +runRisk(S, r, j.kind).toFixed(4); j.runDays = 1;
    earn(S, j.rate, 'fleet'); paid += j.rate; j.earned = (j.earned || 0) + j.rate; j.days = (j.days || 0) + 1; L.earned += j.rate; any = true; S.stats.fleetEarned = (S.stats.fleetEarned || 0) + j.rate;
    if (S.rng() < j.risk) {
      const [lo, hi] = HOME.hit; r.hp -= lo + S.rng() * (hi - lo); S.stats.fleetIncidents = (S.stats.fleetIncidents || 0) + 1;
      if (r.hp <= 0 || S.rng() < HOME.lost) { S.hangar = S.hangar.filter(x => x !== r); r.hp = 0; S.stats.fleetLost = (S.stats.fleetLost || 0) + 1; hangarReport(S, r, 'lost', { earned: j.earned }); logMsg(S, `The ${r.name} is overdue from her ${j.kind} run. She will not be coming home.`, 'fleet'); continue; }
      if (r.hp < HOME.layUp) { j.laidUp = true; hangarReport(S, r, 'damaged', { earned: j.earned }); logMsg(S, `The ${r.name} limps home from her ${j.kind} run and is laid up for repairs.`, 'fleet'); }
      else hangarReport(S, r, 'incident', { earned: j.earned });
    }
  }
  if (any) L.days++;
  S.fleetRate = (S.fleetRate || 0) * 0.5 + (paid / 90) * 0.5; // what the runs bring a second, on the same slow clock as the income average
  if (L.days >= HOME.reportDays) { S.fx.push({ type: 'fleetReport', result: 'summary', days: L.days, earned: L.earned, ships: S.hangar.filter(r => r.job.kind === 'trade' || r.job.kind === 'patrol').length }); L.days = 0; L.earned = 0; }
}
// The captain moves aboard a stored ship (docked at home; she must be idle). The ship he leaves takes her berth.
function takeShip(S, id) {
  const r = hangarById(S, id); if (!r || !atHome(S) || r.job.kind !== 'idle') return false;
  const old = S.ship, before = statsOf(old), sh = makeShip(r.type, r.outfits.filter(k => OUTFITS[k]), 'player', S);
  syncBays(sh, r.bays.map(b => b.id)); r.bays.forEach((b, i) => { if (sh.bays[i] && sh.bays[i].id && sh.bays[i].id === b.id) { sh.bays[i].lvl = b.lvl || 0; sh.bays[i].mw = b.mw || 0; } });
  sh.yard = (r.yard || []).slice(); S.ship = sh; refreshShip(sh, S, false); // (round ten: her yard work came with her)
  Object.assign(sh, { x: old.x, y: old.y, ang: old.ang, vx: 0, vy: 0, data: old.data || 0, dataN: old.dataN || 0, fuel: sh.d.fuel });
  let used = 0; const wh = S.warehouse || (S.warehouse = {});
  for (const [cid, c] of Object.entries(old.cargo)) { if (c.mission != null || used + c.tons <= sh.d.cargo) { sh.cargo[cid] = c; used += c.tons; } else { const w = wh[cid] || { tons: 0, cost: 0 }; wh[cid] = { tons: w.tons + c.tons, cost: (w.cost * w.tons + (c.cost || 0) * c.tons) / (w.tons + c.tons) }; } } // (what the new hold cannot take waits in the warehouse)
  const rec = { id: UID++, type: old.type, name: S.shipName || SHIPS[old.type].name, outfits: old.outfits.slice(), bays: old.bays.map(b => ({ id: b.id, lvl: b.lvl || 0, mw: b.mw || 0 })), hp: 1, job: { kind: 'idle', by: 'captain' }, t: S.t, yard: (old.yard || []).slice() };
  S.hangar[S.hangar.indexOf(r)] = rec; S.shipName = r.name;
  S.handover = { t0: S.t, until: S.t + HOME.handoverT, from: old.type, to: sh.type, by: 'hangar' };
  S.fx.push({ type: 'newShip', from: old.type, to: sh.type, name: S.shipName, cost: 0, by: 'hangar', before, after: statsOf(sh), kept: sh.outfits.length, lost: 0, stored: rec.id, tradeIn: false, planet: S.dockedAt.id }, { type: 'upgrade', x: sh.x, y: sh.y });
  logMsg(S, `You move your flag to the ${S.shipName} (${SHIPS[sh.type].name}). The ${rec.name} takes her berth.`, 'buy');
  S.stats.swaps = (S.stats.swaps || 0) + 1; updateGoal(S); planNext(S, S.dockedAt); return true;
}
function sellShip(S, id) {
  const r = hangarById(S, id); if (!r || !atHome(S) || r.job.kind !== 'idle') return false;
  const v = recSale(r); S.hangar = S.hangar.filter(x => x !== r); earn(S, v, 'sale', v);
  S.fx.push({ type: 'shipSold', id: r.id, name: r.name, hull: r.type, amount: v }); logMsg(S, `Sold the ${r.name} (${SHIPS[r.type].name}) for ${fmt(v)}.`, 'buy'); return v;
}
// Move one fitting between two ships at home: `from` / `to` are a hangar id or 'flagship'.
function moveFitting(S, from, to, key) {
  if (!atHome(S) || from === to || !OUTFITS[key]) return false;
  const side = x => { if (x === 'flagship') return { flag: true, type: S.ship.type, outfits: S.ship.outfits }; const r = hangarById(S, x); return r && r.job.kind === 'idle' ? { rec: r, type: r.type, outfits: r.outfits } : null; };
  const A = side(from), B = side(to), o = OUTFITS[key]; if (!A || !B || !A.outfits.includes(key) || !fits(B.type, B.outfits, key)) return false;
  let lvl = 0;
  if (A.flag) {
    const sh = S.ship, without = sh.outfits.slice(); without.splice(without.indexOf(key), 1);
    if (cargoUsed(sh) > whatIf(S, sh.type, without).cargo) { S.fx.push({ type: 'refused', what: 'moveFitting', why: 'cargo' }); return false; }
    if (o.bay) { const b = sh.bays.find(x => x.id === key), order = sh.bays.map(x => x.id); lvl = b.lvl || 0; order[b.slot] = null; sh.outfits.splice(sh.outfits.indexOf(key), 1); syncBays(sh, order); } else sh.outfits.splice(sh.outfits.indexOf(key), 1);
    refreshShip(sh, S);
  } else { const r = A.rec; r.outfits.splice(r.outfits.indexOf(key), 1); if (o.bay) { const b = r.bays.find(x => x.id === key); if (b) { lvl = b.lvl || 0; b.id = null; b.lvl = 0; } } }
  if (B.flag) { const sh = S.ship; sh.outfits.push(key); refreshShip(sh, S); if (lvl) { const b = sh.bays.find(x => x.id === key && !x.lvl); if (b) { b.lvl = lvl; refreshShip(sh, S); } } if (o.ammoMax && !o.bay) sh.ammo[key] = o.ammoMax; }
  else { const r = B.rec; r.outfits.push(key); if (o.bay) { let b = r.bays.find(x => !x.id); if (!b) { b = { id: null, lvl: 0 }; r.bays.push(b); } b.id = key; b.lvl = lvl; } }
  S._up = null; S.fx.push({ type: 'fittingMoved', id: key, from, to }); updateGoal(S); return true;
}
function renameShip(S, id, name) {
  name = String(name || '').trim().slice(0, 24); if (!name) return false;
  if (id === 'flagship') { S.shipName = name; return true; }
  const r = hangarById(S, id); if (!r) return false; r.name = name; const f = fleetRecOf(S, r); if (f) f.name = name; return true;
}
function hangarInfo(S) {
  const here = atHome(S);
  return (S.hangar || []).map(r => { const d = recDerive(r), f = fleetRecOf(S, r), run = r.job.kind === 'trade' || r.job.kind === 'patrol';
    return { id: r.id, type: r.type, name: r.name, hull: SHIPS[r.type].name, outfits: r.outfits.slice(), bays: r.bays.map(b => ({ ...b })), hp: f ? clamp(f.hf ?? 1, 0, 1) : r.hp, job: { ...r.job }, power: Math.round(powerOf(d)), cargo: d.cargo, dps: +d.dps.toFixed(1), value: recSale(r),
      earns: { trade: runPay(S, r, 'trade'), patrol: runPay(S, r, 'patrol') }, risk: { trade: +runRisk(S, r, 'trade').toFixed(4), patrol: +runRisk(S, r, 'patrol').toFixed(4) },
      riskPerRun: { trade: +runRisk(S, r, 'trade').toFixed(4), patrol: +runRisk(S, r, 'patrol').toFixed(4) }, runDays: 1, armed: recArmed(r), canTrade: true, canPatrol: recArmed(r), canEscort: recArmed(r) && r.hp >= 0.3, jobWhy: recArmed(r) ? null : 'No guns fitted: she can carry cargo, at more risk, but cannot patrol or fly escort',
      canTake: here && r.job.kind === 'idle', canSell: here && r.job.kind === 'idle', status: r.job.kind === 'delivery' ? `On her way to the hangar (${Math.ceil(r.job.days)} day${r.job.days > 1 ? 's' : ''})` : run ? (r.job.laidUp ? 'Laid up for repairs' : `On a ${r.job.kind} run: about ${fmt(r.job.rate || 0)} a day`) : r.job.kind === 'escort' ? 'Flying with you as an escort' : r.hp < 0.95 ? 'In the hangar, under repair' : 'In the hangar' }; });
}
function homeMove(S, pl) {
  const h = S.home, why = !pl || !pl.inhabited ? 'Nobody lives here' : h && pl.id === h.planet ? 'This is your home port' : !portAccess(S, pl).open ? 'This port is closed to you'
    : LAW_GOVS.includes(pl.gov) && S.rep[pl.gov] < 0 ? `Needs better standing with the ${GOVS[pl.gov].short}` : pl.gov === 'pir' && !pirFriend(S) ? 'The Rim does not know you well enough' : '';
  // (S.home.freeMove, set by the story while a Notice stands on the home pad: the move costs nothing and cannot fail for want of credits)
  const free = !!(h && h.freeMove), fee = free ? 0 : Math.round((stageRate(S) * HOME.moveSecs + (S.hangar || []).reduce((a, r) => a + recWorth(r), 0) * HOME.moveShip) * (pl && pl.big ? STATIONS.move : 1));
  return { ok: !why && (free || S.credits >= fee), why: why || (!free && S.credits < fee ? 'Not enough credits' : ''), fee, free };
}
function setHome(S, planetId) {
  const pl = S.mode === 'docked' ? S.dockedAt : null; if (!pl || (planetId != null && planetId !== pl.id)) { S.fx.push({ type: 'refused', what: 'setHome', why: 'Dock there first' }); return false; }
  const m = homeMove(S, pl); if (!m.ok) { S.fx.push({ type: 'refused', what: 'setHome', why: m.why }); return false; }
  if (m.fee) earn(S, -m.fee, 'fees'); { const old = S.home || {}; S.home = { planet: pl.id, sys: pl.sys, name: pl.name, since: S.day, ...(old.lentTo ? { lentTo: old.lentTo } : {}), ...(old.kind ? { kind: old.kind } : {}) }; } S._hd = null; // (the story's flags that belong to the captain go with the home; licence and freeMove belong to the old pad)
  S.fx.push({ type: 'homeMoved', planet: pl.id, sys: pl.sys, name: pl.name, fee: m.fee }); logMsg(S, `${pl.name} is your home port now. The hangar and the warehouse came with you: ${fmt(m.fee)}.`, 'info'); return true;
}
function homeInfo(S) {
  const h = S.home; if (!h) return null;
  const p = S.sysId === h.sys ? [0] : bfsPath(S.gal, S.sysId, h.sys), pl = S.mode === 'docked' ? S.dockedAt : null, m = pl && pl.id !== h.planet ? homeMove(S, pl) : null, hp = homePort(S);
  return { planet: h.planet, sys: h.sys, name: h.name, since: h.since, jumps: p ? p.length - 1 : null, here: atHome(S), open: !!hp && openPort(hp), slots: hangarSlots(S), used: (S.hangar || []).length, upgrades: { ...(S.homeUp || {}) },
    warehouse: { cap: whCap(S), used: whUsed(S) }, danger: +homeDanger(S).toFixed(2), moveFee: m ? m.fee : null, canMove: !!(m && m.ok), moveWhy: m ? m.why : '', perks: [h.licence === 'revoked' ? 'Berth licence revoked: a docking fee' : 'Free berth', 'Free fuel', 'Free repairs', 'The insurers deliver here', ...(hp && hp.big ? ['A great station: one more berth, repairs in half the time'] : [])],
    kind: h.kind || null, licence: h.licence || null, freeMove: h.freeMove || null, lentTo: h.lentTo || null, big: hp ? hp.big || null : null, dockFee: h.licence === 'revoked' ? Math.round(stageRate(S) * 20) : 0 }; // kind / licence / freeMove / lentTo: the story's flags on S.home (the revoked-licence fee itself is charged by story.js on fx docked: 20 s of stage income)
}
const homeUpCost = (S, k) => Math.round(HOME.up[k].base * Math.pow(HOME.up[k].growth, homeLv(S, k)) * rich(S));
function homeUpgrades(S) { return Object.entries(HOME.up).map(([key, U]) => { const level = homeLv(S, key); return { key, name: U.name, desc: U.desc, level, max: U.max, cost: level >= U.max ? null : homeUpCost(S, key), lock: !S.home ? 'No home port' : level >= U.max ? 'Fully built' : null }; }); }
function buyHomeUpgrade(S, key) {
  const U = HOME.up[key]; if (!U || !S.home || homeLv(S, key) >= U.max) return false;
  const cost = homeUpCost(S, key); if (S.credits < cost) { S.fx.push({ type: 'refused', what: 'homeUpgrade', why: 'Not enough credits' }); return false; }
  spend(S, cost); S.homeUp = S.homeUp || {}; S.homeUp[key] = homeLv(S, key) + 1; S._hd = S._hd; S.stats.homeBuys = (S.stats.homeBuys || 0) + 1;
  S.fx.push({ type: 'homeUpgrade', key, level: S.homeUp[key], cost }); logMsg(S, `${U.name} built at ${S.home.name} (level ${S.homeUp[key]}).`, 'buy'); return true;
}
// ---- the warehouse at home: cargo set down to sell when the price is right
const whCap = S => HOME.up.warehouse.tons * homeLv(S, 'warehouse');
const whUsed = S => Object.values(S.warehouse || {}).reduce((a, c) => a + c.tons, 0);
function storeCargo(S, id, tons) {
  const c = S.ship.cargo[id]; if (!atHome(S) || !c || c.mission != null) return 0;
  const n = Math.floor(Math.min(tons ?? c.tons, c.tons, whCap(S) - whUsed(S)) + 1e-6); if (n <= 0) return 0;
  const wh = S.warehouse || (S.warehouse = {}), w = wh[id] || { tons: 0, cost: 0 };
  wh[id] = { tons: w.tons + n, cost: (w.cost * w.tons + (c.cost || 0) * n) / (w.tons + n) }; c.tons -= n; if (c.tons <= 0) delete S.ship.cargo[id]; return n;
}
function takeCargo(S, id, tons) {
  const w = (S.warehouse || {})[id]; if (!atHome(S) || !w) return 0;
  const room = S.ship.d.cargo - cargoUsed(S.ship), want = Math.min(tons ?? w.tons, w.tons, room), n = want >= w.tons - 1e-6 ? w.tons : Math.floor(want + 1e-6); if (n <= 0) return 0; // (round ten: whole tons, and nothing left behind by a rounding)
  const c = S.ship.cargo[id] || { tons: 0, cost: 0 }; S.ship.cargo[id] = { tons: c.tons + n, cost: ((c.cost || 0) * c.tons + w.cost * n) / (c.tons + n) }; w.tons -= n; if (w.tons <= 1e-6) delete S.warehouse[id]; return n;
}
function warehouseInfo(S) { const hp = homePort(S); return { cap: whCap(S), used: whUsed(S), here: atHome(S), goods: Object.entries(S.warehouse || {}).map(([id, c]) => ({ id, name: COMM[id] ? COMM[id].name : id, tons: c.tons, cost: Math.round(c.cost || 0), price: hp && COMM[id] && trades(hp, id) ? Math.round(priceAt(S, hp, id)) : null })) }; }
// Sell from the warehouse into the home market without loading it (docked at home).
function sellStored(S, id, tons) {
  const w = (S.warehouse || {})[id], pl = S.dockedAt; if (!atHome(S) || !w || !COMM[id] || !trades(pl, id)) return 0;
  let left = Math.floor(Math.min(tons ?? w.tons, w.tons)), gain = 0; const n0 = left; if (left <= 0) return 0; pl.sat = pl.sat || {};
  while (left > 0) { const n = Math.min(LOT, left); gain += priceAt(S, pl, id) * n; pl.sat[id] = (pl.sat[id] || 0) + n * nodeK(S, 'bulk', 1); left -= n; }
  gain = Math.round(gain); const basis = Math.min(gain, Math.round((w.cost || 0) * n0)); earn(S, gain, 'trade', basis); w.tons -= n0; if (w.tons <= 0) delete S.warehouse[id];
  logMsg(S, `Sold ${n0}t of ${COMM[id].name} from the warehouse for ${fmt(gain)}.`, 'trade'); return gain;
}
// The one hangar ship that crosses the Far Gate (the Second Keel legacy): the captain's pick (S.carryId), else the most valuable.
function carryPick(S) {
  const list = (S.hangar || []).filter(r => r.job.kind !== 'delivery'); if (!list.length) return null;
  const r = list.find(x => x.id === S.carryId) || list.slice().sort((a, b) => recWorth(b) - recWorth(a))[0];
  return { ...r, hp: 1, job: { kind: 'idle' } };
}

// ================================================================ round eight: thanks, species doctrine, weapons variety
// Three things layered over what was there (docs/DESIGN.md "Round eight"; numbers in COMBAT.thanks, SPECIES_DOCTRINE, COMBAT.weapons):
//   thanks     anyone the flagship or her escorts materially helped against an attacker hails afterwards (assistNote / assistDone / thanksTick2)
//   doctrine   each people flies its own way over the archetypes and squads (speciesSpawn, doctrineFit, doctrineAI, speciesFly, speciesTick)
//   weapons    mines (S.mines), torpedoes (shots of kind 'torpedo'), EMP (fireEmp), drones (ents with e.drone and e.owner)
// What a watcher can read: e.species, e.scout, e.moult, e.tow (the hulk in tow) / e.towedBy, e.hive, e.warm (a lizard's speed factor), e.shockT, e.mean + e.trade,
// e.drone + e.owner + e.stunT, e.torp, e.carrier, e.mineN, S.towed { by, t0, to }, sys.nest { sys, x, y, hulks, hoard }, S.mines [{ id, x, y, kind: 'mine', armed, team, mine }],
// S.packDue { t, sys }, S.deadSpace { until }, S.ship.plate. Tallies: S.stats.emg['sp-<people>-<what>'] and ['w-<weapon>-<what>'], S.stats.thanks[kind], S.stats.assists.
const SD = e => (e && SPECIES_DOCTRINE[e.species]) || {};
const W8 = COMBAT.weapons;
const third = (S, v) => !!v && !v.dead && v !== S.ship && !isMine(S, v) && !hostileToPlayer(S, v);
const lore2 = (keys, ctx, fb) => { for (const k of keys) { const s = loreLine(k, ctx, ''); if (s) return s; } return typeof fb === 'function' ? fb(ctx) : fb; };
Object.assign(CALLS, {
  demand: () => 'Strike your colours and we stop firing.', board: () => 'Boarders away.', pack: () => 'Pack, on me.', salvage: () => 'Ours. Cut her open.', strip: () => 'Take the mounts. Leave the rest.',
  tow: () => 'Line is on. Hauling her home.', nest: () => 'For the nest.', shock: () => 'Too close.', swarm: () => 'More of us. Always more.', buyoff: () => 'Everything has a price, Captain.',
  betray: () => 'Nothing personal.', bribe: () => 'Perhaps we can settle this here.', favour: p => `${p.name}: "We owe you one, Captain. Coming in."`,
});
Object.assign(SAGA, {
  'towed-to-nest': p => `Beaten by ${p.name} in ${p.sys} and towed to their nest. They took ${p.what} and let the rest of us go.`, 'nest-raided': p => `Raided a Sirren nest in ${p.sys}: ${p.amount} of other people's ships.`,
  'stripped-by-crabs': p => `${p.name} stripped the ship in ${p.sys}: ${p.what} cut away, the cargo left where it lay.`, 'pack-ran-us-down': p => `Ran from a Rhask pack in ${p.sys}. ${p.name} ran us down.`,
  'swarm-held': p => `Held against a Kessin hive in ${p.sys} through ${p.n} waves.`, 'bought-off': p => `Paid ${p.name} ${p.amount} in ${p.sys} ${p.deal === 'turn' ? 'to turn on their own captain' : p.deal === 'sellout' ? 'to sell their captain out' : 'to let us go'}.`,
  betrayed: p => p.how === 'desert' ? `${p.name} left the fleet in ${p.sys} when the price was not met.` : `${p.name} took our money in ${p.sys} and came on anyway.`,
  'friend-favour': p => `${p.name} came in on our side in ${p.sys}: a debt repaid.`,
});
Object.assign(SAGA_CD, { 'pack-ran-us-down': 600, 'swarm-held': 900, 'nest-raided': 300, 'bought-off': 300, betrayed: 300, 'friend-favour': 300 });

// ---------------------------------------------------------------- thanks
// Every hit is looked at twice: an attacker's quarry (the last third party it shot) is remembered on it, and so is our share of what was done to it (e.pdmg, as before).
function assistNote(S, tgt, from, mine) {
  if (mine || tgt === S.ship || from === S.ship || isMine(S, tgt) || isMine(S, from) || from.drone) return;
  if (hostileToPlayer(S, from) && !hostileToPlayer(S, tgt)) { from.victim = tgt; from.victimT = S.t; }
}
// An attacker is dead, broken or struck: if we did enough of it, whoever it was on has something to say.
function assistDone(S, x) {
  const T = COMBAT.thanks; if (S.mode !== 'space' || !x || x === S.ship || isMine(S, x) || x.drone || x.assisted) return;
  if ((x.pdmg || 0) < T.share * (x.hullMax + x.shieldMax)) return;
  const v = x.victim && S.t - (x.victimT ?? -99) < T.recent ? x.victim : x.target;
  if (!third(S, v) || v.disabled || v.thanked || v.drone || v.stranded || v.stricken || !(v.role === 'trader' || v.law || v.role === 'friend')) return;
  if (v !== x.victim && S.t - (v.lastHitT ?? -99) > T.recent) return;
  x.assisted = true; v.thanked = true; S.stats.assists = (S.stats.assists || 0) + 1;
  if (v.role === 'trader') { v.waitT = S.t + T.delay + T.wait * 0.5; v.ai.haven = null; v.lastHitT = Math.min(v.lastHitT ?? -99, S.t - 3.1); } // she heaves to: there is something to say
  const hurt = 1 - (v.hull + v.shield) / Math.max(1, v.hullMax + v.shieldMax);
  if (v.law && S.t < (S.commendT || 0)) return; // (a patrol does not commend every kill)
  const q = { id: v.id, t: S.t + T.delay, hurt, foe: shipName(x), bounty: x.bounty || 0, law: !!v.law };
  if (S.t > (S.thanksT || 0) && (!S.thanksQ || (S.thanksQ.law && !v.law))) S.thanksQ = q; // a merchant's word outranks a patrol's
  else if (v.role === 'trader' && S.t > (S.thanksT || 0) - T.every * 0.5 && !S.thanksQ2) S.thanksQ2 = q; // and one more may wait its turn
  else if (v.role === 'trader') thanksQuiet(S, v);
}
// A job from a grateful master: escort me to the next port, or carry this there. A mission like any other (m.thanks), offered by hail instead of at a bar.
function thanksJob(S, v) {
  if (S.missions.length >= 3) return null;
  const sh = S.ship; let dest = null, jumps = 0;
  for (const [sid, j] of bfsSys(S, S.sysId, 3, false)) { if (j < 1) continue; const s = S.gal.systems[sid]; if (s.danger > safeLimit(S) + 0.1) continue; const p = s.planets.find(q => openPort(q) && portAccess(S, q).open); if (p) { dest = p; jumps = j; break; } }
  if (!dest) return null;
  const pay = Math.round(stageRate(S) * jobTime(S, jumps) * ECON.jobK * COMBAT.thanks.jobPay), free = sh.d.cargo - cargoUsed(sh), pref = JOBS[S.policy] || JOBS.trader, nm = v.name || shipName(v);
  const escort = v.type !== 'courier' && !S.missions.some(m => m.type === 'convoy'), carry = free >= 2;
  const kind = escort && (pref.convoy || !carry) ? 'escort' : carry ? 'carry' : null; if (!kind) return null;
  if (kind === 'escort') return { id: UID++, type: 'convoy', title: `Escort ${THE(nm)} to ${dest.name}`, ships: 1, dest: dest.id, destSys: dest.sys, jumps, pay: Math.round(pay * 1.2), from: null, gov: v.gov, thanks: 'escort', shipType: v.type, shipName: nm };
  const tons = clamp(Math.round(free * 0.25), 1, 12), c = COMMODITIES[(S.rng() * 6) | 0];
  return { id: UID++, type: 'cargo', title: `Deliver ${tons}t of ${c.name} for ${THE(nm)}`, tons, goods: c.id, dest: dest.id, destSys: dest.sys, jumps, pay, from: null, gov: v.gov, thanks: 'carry' };
}
function thanksTick2(S) {
  if (!S.thanksQ && S.thanksQ2 && S.t > (S.thanksT || 0)) { S.thanksQ = S.thanksQ2; S.thanksQ2 = null; S.thanksQ.t = Math.max(S.thanksQ.t, S.t); }
  const q = S.thanksQ; if (!q || S.t < q.t) return;
  const v = S.ents.find(e => e.id === q.id && !e.dead), T = COMBAT.thanks;
  if (!v || S.t > q.t + T.wait + (q.law ? 0 : T.every)) { S.thanksQ = null; if (v && v.role === 'trader') thanksQuiet(S, v); return; }
  if (S.hail || S.duel || S.towed || S.mode !== 'space' || S.ents.some(e => !e.dead && !e.disabled && !e.ai.broken && !e.drone && hostileToPlayer(S, e) && e.target && isMine(S, e.target) && dist(e, S.ship) < 1500)) return;
  S.thanksQ = null; S.thanksT = S.t + T.every; TXT = S; if (v.law) S.commendT = S.t + T.commendEvery;
  if (v.role === 'trader') { v.ai.haven = null; v.waitT = S.t + 14; }
  const sh = S.ship, P = v.pilot || pilotFor(S, v), sp = v.species || 'human', name = v.name || THE(shipName(v));
  const tbl = { ...(T.kinds[v.law ? 'law' : sp] || T.kinds.human) };
  if (!v.law) { if (P.agg > T.proudAgg) tbl.proud = (tbl.proud || 0) + 0.3; if (sp === 'human' && P.greed > T.greed) tbl.bill = (tbl.bill || 0) + 0.2; }
  if (sh.hull > sh.hullMax * 0.75) delete tbl.repair; if (sh.fuel > sh.d.fuel * 0.6) delete tbl.fuel;
  const job = tbl.job ? thanksJob(S, v) : null; if (!job) delete tbl.job;
  if (v.friend || v.role !== 'trader') delete tbl.friend;
  let kind = 'gift', tot = 0, r = S.rng(); for (const k in tbl) tot += tbl[k]; r *= tot || 1; for (const k in tbl) { if ((r -= tbl[k]) < 0) { kind = k; break; } }
  const amount = Math.round(stageRate(S) * (T.gift[0] + S.rng() * (T.gift[1] - T.gift[0])) * tradeMult(S) * (0.6 + 0.8 * q.hurt));
  const manner = P.agg > 0.7 ? 'proud' : P.greed > 0.55 ? 'grasping' : P.cow > 0.5 ? 'shaken' : 'warm', role = v.law ? (v.role === 'defence' ? 'militia' : 'patrol') : v.type === 'liner' ? 'liner' : 'merchant';
  const ctx = { ...spk(S, v), name, ship: SHIPS[sh.type].name, gov: v.gov, foe: q.foe, amount, system: sysOf(S).name, species: sp, role, manner };
  let text, gift = null, options = [{ id: 'ok', label: 'Acknowledge' }];
  if (kind === 'commend') { gift = { kind: 'standing', gov: v.gov, n: T.commendRep }; text = lore2(['hail.thanks.standing', 'hail.thanks.commend'], ctx, `"${GOVS[v.gov] ? GOVS[v.gov].short : 'Militia'} ${v.law ? 'patrol' : 'registry'} to the ${ctx.ship}: that was well done, Captain. It goes in the log under your name."`); }
  else if (kind === 'bill') { const bill = Math.round(stageRate(S) * T.billSecs); gift = { kind: 'bill', amount: bill }; ctx.amount = bill; text = loreLine('hail.thanks.bill', ctx, `"Obliged, I am sure. Now: your gunnery holed my number two hold. ${fmt(bill)} covers it, and we say no more."`); options = [{ id: 'refuse', label: 'Refuse' }, { id: 'pay', label: `Pay ${fmt(bill)}`, cost: bill }]; }
  else if (kind === 'proud') text = loreLine('hail.thanks.proud', ctx, `"I did not need your help, Captain. I had that under control. But I saw what you did."`);
  else if (kind === 'repair') { gift = { kind: 'repair', n: T.repair }; text = loreLine('hail.thanks.repair', ctx, `"You took hits meant for us. My repair crew is suiting up: hold her steady and they will patch what they can."`); }
  else if (kind === 'fuel') { gift = { kind: 'fuel', n: sh.d.jumpCost * T.fuelJumps }; text = loreLine('hail.thanks.fuel', ctx, `"We owe you the ship, Captain. Your tanks look light: we are passing a line across."`); }
  else if (kind === 'tip') { gift = { kind: 'tip' }; text = loreLine('hail.thanks.tip', ctx, `"We owe you the ship. I cannot pay what that is worth, but I can tell you something worth knowing."`); }
  else if (kind === 'friend') { gift = { kind: 'friend' }; text = loreLine('hail.thanks.friend', ctx, `"We do not forget, Captain. The day you are the one in trouble, look for us."`); }
  else if (kind === 'job') { const dp = planetById(S, job.dest); gift = { kind: 'job', job: job.thanks, mission: job, pay: job.pay, planet: dp.name }; ctx.amount = job.pay; ctx.planet = dp.name; ctx.job = job.thanks; ctx.n = job.jumps;
    text = loreLine('hail.thanks.job', ctx, job.thanks === 'escort' ? `"You fight better than anything I can hire, Captain. See us safe to ${dp.name} and there is ${fmt(job.pay)} in it."` : `"You can be trusted, which is rarer than guns. Take ${job.tons}t to ${dp.name} for me: ${fmt(job.pay)} on delivery."`);
    options = [{ id: 'accept', label: job.thanks === 'escort' ? `Escort them to ${dp.name} (${fmt(job.pay)})` : `Carry it to ${dp.name} (${fmt(job.pay)})` }, { id: 'decline', label: 'Decline' }]; }
  else { gift = { kind: 'credits', amount }; text = loreLine('hail.thanks.gift', ctx, `"We owe you the ship, Captain. ${fmt(amount)}, and it is not enough."`); options = [{ id: 'take', label: `Accept ${fmt(amount)}` }, { id: 'waive', label: 'Turn down the money (+standing)' }]; }
  const h = { kind: 'thanks', thanks: kind, gift, ent: v, from: name, gov: v.gov, text, options, hurt: q.hurt, species: sp, role, manner };
  if (!openHail(S, h)) { if (v.role === 'trader') thanksQuiet(S, v); return; }
  S.fx.push({ type: 'thanks', e: v, kind, gift, x: v.x, y: v.y });
}
// (the round six resolver, kept whole, with the job and the friend added in front of it)
const thanksOld = HAILS.thanks;
HAILS.thanks = {
  choose(S, h) {
    if (h.thanks !== 'job') return h.options[0].id;
    const m = h.gift && h.gift.mission; if (!m) return 'decline'; const pref = JOBS[S.policy] || JOBS.trader, kind = m.type === 'convoy' ? 'convoy' : 'cargo';
    return jobAllowed(S, kind, pref) && !(kind === 'convoy' && nerveOf(S).noConvoy) ? 'accept' : 'decline';
  },
  resolve(S, h, opt) {
    const v = h.ent, kind = h.thanks, st = S.stats.thanks || (S.stats.thanks = {});
    if (kind !== 'job' && kind !== 'friend') { thanksOld.resolve(S, h, opt); const k = opt === 'waive' ? 'waive' : opt === 'refuse' ? 'decline' : kind === 'gift' || kind === 'bill' ? 'accept' : null; if (k) loreLine('reply.thanks.' + k, { name: h.from, amount: (h.gift || {}).amount || 0 }, ''); return; }
    const first = !st[kind]; st[kind] = (st[kind] || 0) + 1; S.record.rescues++; repAdd(S, h.gov, 1); kinRep(S, v, RELATIONS.kinHelp, h.gov);
    if (kind === 'friend') {
      if (v && !v.dead && !v.friend) befriend(S, v); const f = v && v.friend; if (f && typeof f === 'object') f.owes = true; else { const fr = (S.friends || [])[S.friends.length - 1]; if (fr) fr.owes = true; }
      tell(S, 'reply.thanks.accept', { name: h.from, amount: 0 }, `${h.from} will come if we call.`, 'hail');
    } else {
      const m = h.gift && h.gift.mission; let took = false;
      if (opt === 'accept' && m) {
        took = acceptMission(S, m);
        if (took && m.type === 'convoy' && v && !v.dead && !v.disabled) { v.convoy = m; v.name = v.name || m.shipName; v.slotN = S.fleet.length; v.ai.haven = null; if (!S.manual && !S.fight && !S.ap.flee) { if (m.destSys === S.sysId) { S.ap.route = []; S.ap.goal = { planet: m.dest }; } else setRouteToSystem(S, m.destSys, m.dest); S.ap.plan = S.ap.note = `Mission: ${m.title}`; } }
        if (!took) { const tip = Math.round(m.pay * 0.25); earn(S, tip, 'rescue'); logMsg(S, `No room for ${h.from}'s job. Her master wires ${fmt(tip)} instead.`, 'hail'); }
      }
      h.gift = { kind: 'job', job: m.thanks, pay: m.pay, planet: h.gift.planet, taken: took };
      if (took) { S.stats.thanksJobs = (S.stats.thanksJobs || 0) + 1; tell(S, 'reply.thanks.accept', { name: h.from, amount: m.pay }, `Took ${h.from}'s job: ${m.title}.`, 'hail'); }
      else if (opt !== 'accept') tell(S, 'reply.thanks.decline', { name: h.from }, `Declined ${h.from}'s offer of work.`, 'hail');
    }
    S.lastThanks = { t: S.t, kind, from: h.from, gift: h.gift, opt, sys: S.sysId };
    if (first && emg(S, 'thanked')) saga(S, 'thanked', { name: h.from, kind });
  },
};
// A friend who owes us one (S.friends[i].owes) comes in when a fight has turned against us.
function friendFavour(S) {
  const F = S.fight, f = (S.friends || []).find(x => x.owes && SHIPS[x.type]); if (!f || !F || F.friendCame || S.duel || S.towed || S.ents.length > WORLD.maxAmbient + 10) return false;
  F.friendCame = true; f.owes = false;
  const sh = S.ship, k = clamp(COMBAT.thanks.friendFrac * powerOf(sh.d) / npcPower(f.type), 1, 7); let jp = null, bd = Infinity;
  for (const l of sysOf(S).links) { const p = jumpPoint(S, S.sysId, l), d = dist(sh, p); if (d < bd) { bd = d; jp = p; } }
  const e = spawnNpc(S, f.type, { gov: f.gov, role: 'friend', team: 'trader', scale: { hp: k, dmg: k }, name: f.name, at: { x: sh.x + (jp.x - sh.x) * 0.4, y: sh.y + (jp.y - sh.y) * 0.4 } });
  e.spawn = 'jump'; e.ang = Math.atan2(sh.y - e.y, sh.x - e.x); e.vx = Math.cos(e.ang) * e.d.speed; e.vy = Math.sin(e.ang) * e.d.speed; S.fx.push({ type: 'npcjump', dir: 'in', x: e.x, y: e.y, ang: e.ang, e });
  e.friend = f; e.saved = true; e.hailed = true; e.thanked = true; e.cavalry = true; e.target = S.foe && !S.foe.dead ? S.foe : null; e.ai.scanT = 2; e.style = 'brawler'; e.canBoost = true; joinSquad(S, e, null);
  callout(S, e, 'favour', { name: f.name }, true); S.fx.push({ type: 'encounter', kind: 'friend', e, x: e.x, y: e.y }); S.encounter = { kind: 'friend', t0: S.t, id: e.id };
  fightWhy(S, S.ship, 'cavalry'); emg(S, 'friend-favour'); saga(S, 'friend-favour', { name: THE(f.name) }); return true;
}

// ---------------------------------------------------------------- species doctrine: spawning
// A serious or deadly crew of some peoples is not one ship. Called from spawnPirate with the crew's whole strength (`want`); a pack built here IS that crew.
function speciesSpawn(S, opt, c) {
  const sp = c.sp0, D = SPECIES_DOCTRINE[sp] || {};
  if (sp === 'raptor' && c.lone) {
    if (c.big && !c.dread && !opt.ambush && !S.packDue && S.mode === 'space' && Math.random() < D.scout) {
      // a scout first: it shadows us and calls; the pack is on its way
      const s = spawnPirate(S, null, null, { pack: true, species: 'raptor', want: Math.max(40, c.want * 0.12), big: false, force: true }); if (!s) return undefined;
      s.scout = true; s.arch = 'scout'; S.packDue = { t: S.t + D.scoutT[0] + Math.random() * (D.scoutT[1] - D.scoutT[0]), want: c.want, scout: s.id, sys: S.sysId, gal: S.galIndex };
      S.fx.push({ type: 'packcall', lead: s, n: 0, scout: true, t: S.packDue.t - S.t, x: s.x, y: s.y }); emg(S, 'sp-raptor-scout'); return s;
    }
    return crewPack(S, 'raptor', c.want, c.big, c.dread, c.big ? D.pack[0] + ((Math.random() * (D.pack[1] - D.pack[0] + 1)) | 0) : D.pack[0], opt);
  }
  const C = COMBAT.crews, band = crewBand(S, c.want);
  if (sp === 'insect' && c.lone) {
    // a hive: the lead and its screen of gnats; the waves come later (speciesTick)
    const comp = c.big ? [[classFor(S, band, 'insect', true), 2.2], ...Array.from({ length: D.squad + (band >= 4 ? 1 : 0) }, () => ['p_gnat', 0.5])] : [['p_gnat', 1], ['p_gnat', 1], ['p_gnat', 1]];
    const L = crewPack(S, 'insect', c.want * (c.big ? D.start : 1), c.big, c.dread, comp.length, opt, comp); if (L && c.big) L.hive = { want: c.want, waves: 0, t: 0 }; return L;
  }
  if (!c.lone) return undefined;
  if (!c.big) { if (band <= 3 && Math.random() < C.swarm) return crewPack(S, sp, c.want, false, false, 4, opt, [['p_gnat', 1], ['p_gnat', 1], ['p_gnat', 1], ['p_gnat', 1]]); return undefined; }
  if (band < C.minTier || Math.random() > C.mix) return undefined;
  // a crew that means it, of mixed classes: sized as one crew
  const list = C.comps[band] || [], comp = (list[(Math.random() * list.length) | 0] || []).map(x => x.slice()); if (comp.length < 2) return undefined;
  const own = C.species[sp]; if (own && Math.random() < C.own && comp[0][0] !== 'p_gnat') comp[0][0] = own;
  return crewPack(S, sp, c.want, c.big, c.dread, comp.length, opt, comp);
}
// Which of the five strengths a crew of this power is (1 skiff .. 5 warlord), and a hull for one ship of a tier.
function crewBand(S, want) { const gk = Math.sqrt(enemyScale(S) * (1 + (enemyScale(S) - 1) * 0.5)); let b = 1; for (let i = 0; i < PIRATE_SHIPS.length; i++) if (PIRATE_POWER[i] * gk <= want) b = i + 1; return b; }
function classFor(S, tier, sp, lead) {
  const C = COMBAT.crews, own = C.species[sp]; if (own && tier >= 2 && Math.random() < C.own) return own;
  const list = (C.solo[clamp(tier, 1, 5)] || []).filter(k => !lead || !['p_dart', 'p_bomber', 'p_boarder', 'p_hauler'].includes(k)); return list[(Math.random() * list.length) | 0] || PIRATE_SHIPS[clamp(tier, 1, 5) - 1];
}
// n ships that together are one crew of strength `want`: a lead (leadK of a member) and its wing. The bounties are cut so the pack pays what the one ship would have.
function crewPack(S, sp, want, big, dread, n, opt = {}, comp = null) {
  const D = SPECIES_DOCTRINE[sp] || {}, split = D.split ?? (comp ? COMBAT.crews.split : COMBAT.escortWeight), leadK = comp ? comp[0][1] : D.leadK || 1.25;
  n = clamp(Math.min(n, WORLD.maxAmbient + 14 - S.ents.length), 2, 8); if (comp) comp = comp.slice(0, n);
  const wsum = comp ? comp.reduce((a, x, i) => a + (i ? x[1] : 0), 0) : n - 1, unit = Math.max(20, want / (leadK + split * wsum)), pack = []; let L = null;
  const own = sp === 'raptor' ? 'p_rhask' : null;
  for (let i = 0; i < n; i++) {
    const w = comp ? comp[i][1] : i ? 1 : leadK, hull = comp ? comp[i][0] : own;
    const e = spawnPirate(S, null, null, { pack: true, species: sp, want: Math.max(18, unit * w), big, dread: dread && !i, force: true, ambush: opt.ambush && !i, lead: !i, hull }); if (!e) continue;
    if (L) { const a = L.ang + Math.PI / 2, o = (i % 2 ? 1 : -1) * (130 + 60 * (i >> 1)); e.x = L.x + Math.cos(a) * o - Math.cos(L.ang) * 60 * i; e.y = L.y + Math.sin(a) * o - Math.sin(L.ang) * 60 * i; e.ang = L.ang; e.target = L.target; e.intercept = L.intercept; e.ambush = L.ambush; joinSquad(S, e, L); if (sp === 'raptor' && big) { e.fast = true; e.canBoost = true; } }
    else { L = e; joinSquad(S, e, null); }
    e.packW = w; pack.push(e);
  }
  if (!L) return null;
  // the pack pays what the one crew would have: a bounty goes roughly as strength, and theirs add up to more than the crew's
  { const core = e => SHIPS[PIRATE_SHIPS[clamp((e.tier || 1) - 1, 0, PIRATE_SHIPS.length - 1)]].bounty * Math.pow(1 / tough(e), COMBAT.toughBounty) * Math.pow(e.vet || 1, ECON.vetBounty);
    const gs = enemyScale(S), gk = Math.sqrt(gs * (1 + (gs - 1) * 0.5)); let i2 = 0; for (let i = 0; i < PIRATE_SHIPS.length; i++) if (PIRATE_POWER[i] * gk <= want) i2 = i;
    const v0 = Math.max(0.5, want / (PIRATE_POWER[i2] * gk)), one = makeShip(PIRATE_SHIPS[i2], pirateOutfits(PIRATE_SHIPS[i2]), 'pirate', S, { hp: gs * v0, dmg: 1 }); one.tier = i2 + 1; one.vet = v0;
    const c0 = core(one), sum = pack.reduce((a, e) => a + core(e), 0) || 1;
    for (const e of pack) e.bounty = Math.round((e.bounty || 0) * (dread && e === L ? c0 / core(e) : c0 / sum)); }
  L.packN = pack.length; S.stats.packs = (S.stats.packs || 0) + 1; if (big) { const k = sp + '/crew' + (dread ? '!' : ''), b = S.stats.metBy || (S.stats.metBy = {}); b[k] = (b[k] || 0) + 1; }
  if (comp && sp !== 'insect' && sp !== 'raptor') { emg(S, 'crew-mixed'); if (big) S.fx.push({ type: 'encounter', kind: 'crew', e: L, x: L.x, y: L.y, n: pack.length, classes: pack.map(e => e.cls) }); }
  if (sp === 'raptor') { S.fx.push({ type: 'packcall', lead: L, n: pack.length, x: L.x, y: L.y }); if (big) callout(S, L, 'pack', {}); emg(S, big ? 'sp-raptor-pack' : 'sp-raptor-pups'); }
  else if (sp === 'insect') emg(S, big ? 'sp-insect-hive' : 'sp-insect-pair');
  return L;
}
// The extra gear some crews carry (seeded by ship, so the same ship is armed the same way), then the people's own cut of hull, guns and speed.
function doctrineFit(S, e, opt = {}) {
  const sp = e.species; if (!sp || e.escort || e.doc8 || e.drone) return; e.doc8 = true; e.spLock = true;
  if (e.role === 'trader') return;
  sirrenTurrets(S, e); fleetDoc(S, e); // round twelve
  const D = SD(e), W = W8, g = mulberry(hash2((S.seed ^ 0xa77e) | 0, (e.id * 40503) >>> 0)), tier = e.tier || (e.hullMax > 4000 ? 5 : e.hullMax > 1500 ? 4 : e.hullMax > 500 ? 3 : 2), pir = e.team === 'pirate';
  const r1 = g(), r2 = g(), r3 = g(), r4 = g(), r5 = g();
  if (!e.type.startsWith('p_') && tier >= W.torp.npcTier && (e.style === 'capital' || e.style === 'sniper') && r1 < W.torp.npcShare) {
    const i = e.outfits.findIndex(k => OUTFITS[k].kind === 'turret' && OUTFITS[k].family !== 'missile' && OUTFITS[k].family !== 'flak');
    if (i >= 0) { const dps0 = e.d.dps; e.outfits[i] = `turret_torpedo_${tier >= 5 ? 2 : 1}`; e.bays = null; syncBays(e); const d = derive(e.type, e.outfits, S, e.scale || 1, true), k = dps0 / Math.max(1, d.dps); d.dps *= k; d.turretDps *= k; d.shieldDps *= k; d.dmgMult = (d.dmgMult || 1) * k; e.d = d; e.cd = d.weapons.map(() => Math.random() * 0.3); e.torp = true; }
  }
  const C = COMBAT.crews, cls = e.type;
  if (cls === 'p_minelayer') e.mineN = C.mines; else if (cls === 'p_bomber' || cls === 'p_tyrant') e.torp = true;
  if (cls === 'p_jammer') { e.emp8 = C.jamEmp; e.jam = true; }
  if (cls === 'p_carrier') { e.carrier = C.carrierN[0] + ((r5 * (C.carrierN[1] - C.carrierN[0] + 1)) | 0); e.d = { ...e.d, dps: e.d.dps * (1 - W.drone.carrierPower), dmgMult: (e.d.dmgMult || 1) * (1 - W.drone.carrierPower) }; }
  if (cls === 'p_boarder') e.boarder = true;
  if (cls === 'p_hauler') { e.salvage = Math.round(stageRate(S) * C.haulSecs); e.hauler = true; }
  if (cls.startsWith('p_')) { /* a class ship carries its own gear, not the odd extras */ }
  else if (pir && tier >= 2 && r2 < W.mine.npcShare) e.mineN = W.mine.npcStock[0] + ((r5 * (W.mine.npcStock[1] - W.mine.npcStock[0] + 1)) | 0);
  if (sp === 'jelly') e.emp8 = Math.max(e.emp8 || 0, clamp(Math.ceil(tier / 2), 1, 3)); else if (pir && !cls.startsWith('p_') && tier >= W.emp.npcTier && r3 < W.emp.npcShare) e.emp8 = 1;
  if (pir && !cls.startsWith('p_') && sp !== 'insect' && tier >= W.drone.carrierTier && !opt.pack && r4 < W.drone.carrierShare) { e.carrier = W.drone.carrierN[0] + ((r5 * (W.drone.carrierN[1] - W.drone.carrierN[0] + 1)) | 0); e.d = { ...e.d, dps: e.d.dps * (1 - W.drone.carrierPower), dmgMult: (e.d.dmgMult || 1) * (1 - W.drone.carrierPower) }; }
  const hp = D.hp || 1, dmg = D.dmg || 1, spd = D.speed || 1;
  if (sp === 'jelly') { e.shieldMax = Math.round(Math.max(e.shieldMax, e.hullMax * 0.3) * D.shield); e.shield = e.shieldMax; }
  if (hp !== 1) { e.hullMax = Math.round(e.hullMax * hp); e.hull = e.hullMax; }
  e.d = { ...e.d, dps: e.d.dps * dmg, turretDps: e.d.turretDps * dmg, dmgMult: (e.d.dmgMult || 1) * dmg, speed: e.d.speed * spd, accel: e.d.accel * spd };
  if (pir && e.pilot && e.pilot.agg > 0.7) { e.mean = true; e.trade = e.quirk === 'fanatic' ? 'fanatic' : e.quirk === 'boss' ? 'warlord' : e.raid ? 'boarder' : sp === 'crust' ? 'scavenger' : opt.lead || opt.dread ? 'captain' : ['gunner', 'pilot', 'engineer', 'surgeon', 'quartermaster', 'navigator', 'boarder'][hashStr('tr' + S.seed + ':' + e.id) % 7]; }
  if (sp === 'crust') { if (e.style === 'interceptor' || e.style === 'sniper') e.style = 'brawler'; if (!e.quirk) e.arch = 'salvager'; if (pir && !opt.serious && !opt.named && !opt.nem && !opt.pack && hashStr('mo' + S.seed + ':' + e.id) % 100 < D.moult * 100) { e.moult = true; e.arch = 'moulting'; } }
  if (sp === 'insect' && e.pilot) { e.pilot.disc = 1; e.pilot.breakAt = 0; }
  if (sp === 'raptor') e.canBoost = true;
  if (sp === 'lizard') {
    e.dBase = { speed: e.d.speed, accel: e.d.accel, turn: e.d.turn };
    if (pir && !opt.named && !opt.nem && !opt.raid && !opt.pack && S.mode === 'space' && !S.manual && Math.random() < D.lurk) {
      // patient: cold on our lane, ahead of us, until we are close
      const sh = S.ship, gp = S.ap.goal && S.ap.goal.planet != null ? planetById(S, S.ap.goal.planet) : null, to = gp && gp.sys === S.sysId ? gp : S.ap.route.length ? nextJumpPoint(S) : null;
      if (to && !e.intercept && !opt.ambush) { const d = dist(sh, to), a = Math.atan2(to.y - sh.y, to.x - sh.x), r = Math.min(1900, d * 0.7), side = (Math.random() - 0.5) * 600; if (d > 1300) { e.x = sh.x + Math.cos(a) * r - Math.sin(a) * side; e.y = sh.y + Math.sin(a) * r + Math.cos(a) * side; e.ang = a + Math.PI; e.vx = e.vy = 0; } }
      e.ai.lurk = true; e.ai.lurkT = S.t + D.lurkT[0] + Math.random() * (D.lurkT[1] - D.lurkT[0]); e.ambush = true; e.holdFire = true; e.target = null; e.intercept = false; if (!e.quirk) e.arch = 'ambusher';
    }
  }
}

// ---------------------------------------------------------------- species doctrine: what a ship does instead of the ordinary thing (true = this tick is spent)
const wreckFree = (S, o) => o.disabled && !o.dead && !o.captured && !o.mission && !o.rescue && !o.drone && !(o.towedBy && !o.towedBy.dead && o.towedBy.tow === o) && !(S.hail && S.hail.ent === o) && !(S.boarding && S.boarding.id === o.id);
function nearestWreck(S, e, range = 2800) { let b = null, bd = range; for (const o of S.ents) { if (!wreckFree(S, o)) continue; const d = dist(e, o); if (d < bd) { bd = d; b = o; } } return b; }
function nestOf(S, make) {
  const sys = sysOf(S);
  if (!sys.nest && make) { const D = SPECIES_DOCTRINE.avian, h = hashStr(`nest:${S.seed}:${S.galIndex}:${sys.id}`), a = (h % 6283) / 1000, r = D.nestR[0] + ((h >>> 8) % (D.nestR[1] - D.nestR[0])); sys.nest = { sys: sys.id, x: Math.cos(a) * r, y: Math.sin(a) * r, hulks: 0, hoard: 0, t: S.t, big: STATIONS.nest, diameter: STATIONS.kinds[STATIONS.nest].diameter }; S.fx.push({ type: 'nest', ...sys.nest, found: true }); }
  return sys.nest || null;
}
function doctrineAI(S, e, dt) {
  const ai = e.ai, sp = e.species, D = SD(e), sh = S.ship;
  if (S.towed && S.towed.by === e.id) return flagTow(S, e, dt);
  if (e.waitT && S.t < e.waitT && S.t - (e.lastHitT ?? -99) > 3 && S.mode === 'space') { setIntent(S, e, 'hail'); turnToward(e, Math.atan2(sh.y - e.y, sh.x - e.x), dt); e.thrust = 0; moveShip(e, dt); return true; } // hove to, to thank us
  if (e.role === 'trader' || e.siege || e.rival || e.duel || e.boss || ai.broken || ai.playDead || e.yielded || ai.leave || e.stricken || e.stranded || e.distress || e.hunter) return false;
  if (e.boarder && !e.loot && !ai.haul && S.mode === 'space' && !S.towed && hostileToPlayer(S, e) && e.target && isMine(S, e.target)) {
    // the boarder waits for a ship that cannot stop it, then comes alongside
    const C = COMBAT.crews, weak = sh.shield <= sh.shieldMax * C.boardShield && sh.hull < sh.hullMax * C.boardHull && S.t > (sh.spareT || 0), d0 = dist(e, sh);
    if (weak && d0 < 1400) {
      setIntent(S, e, 'grapple'); e.target = sh; e.burst = d0 > 400 ? 1 : 0; const d = steerTo(e, sh.x, sh.y, dt, { stop: 50, tvx: sh.vx, tvy: sh.vy }); moveShip(e, dt);
      if (d < 190) { if (!ai.grapT) { ai.grapT = 0; S.fx.push({ type: 'grapple', by: e, target: sh, t: C.boardT, x: sh.x, y: sh.y, point: 'ring' }); callout(S, e, 'board', {}, true); } ai.grapT += dt;
        if (ai.grapT >= C.boardT) { const purse = Math.round(Math.min(S.credits * C.boardPurse, stageRate(S) * C.boardSecs)); if (purse > 0) earn(S, -purse, 'tribute'); e.loot = Math.max(1, purse); e.lootFrom = { gov: 'none', own: true }; ai.haul = true; ai.exit = null; e.target = null; ai.grapT = 0;
          S.fx.push({ type: 'boarded', by: e, target: sh, amount: purse, x: sh.x, y: sh.y }); logMsg(S, `Boarders from ${e.name || THE(shipName(e))} are through the lock and gone again with ${fmt(purse)}. Stop her before she jumps and it comes back.`, 'combat'); S.stats.boarded = (S.stats.boarded || 0) + 1; emg(S, 'cls-boarded'); fightWhy(S, sh, 'boarded'); } }
      else ai.grapT = 0;
      return true;
    }
    ai.grapT = 0;
  }
  if (e.hauler && !ai.haul && e.hull < e.hullMax * COMBAT.crews.haulRun && canBreak(e)) { ai.haul = true; ai.exit = null; e.target = null; callout(S, e, 'loot', {}); emg(S, 'cls-hauler-runs'); }
  if (e.mission) return false;
  if (sp === 'raptor' && e.scout) {
    // the scout keeps us in sight and stays out of reach until the pack is in
    if (!S.packDue || S.packDue.scout !== e.id || S.mode !== 'space') { e.scout = false; return false; }
    const a = Math.atan2(e.y - sh.y, e.x - sh.x) + 0.3; setIntent(S, e, 'shadow'); e.target = null; e.burst = dist(e, sh) < 1000 ? 1 : 0;
    steerTo(e, sh.x + Math.cos(a) * 1500, sh.y + Math.sin(a) * 1500, dt, { thru: true }); moveShip(e, dt); return true;
  }
  if (sp === 'crust' && e.team === 'pirate') {
    if (e.moult) {
      // soft-shelled: no fight is worth it
      const th = nearestHostile(S, e, 1500); setIntent(S, e, 'moult'); e.target = null; e.holdFire = true;
      if (th) { turnToward(e, Math.atan2(e.y - th.y, e.x - th.x), dt); e.thrust = 1; } else steerTo(e, 0, 0, dt, { stop: 2400, max: e.d.speed * 0.5 });
      moveShip(e, dt); if (!e.moultSeen && S.mode === 'space' && dist(e, sh) < 1800) { e.moultSeen = true; emg(S, 'sp-crust-moult'); } return true;
    }
    if (ai.haul || S.t - (e.lastHitT ?? -99) < 4) return false;
    ai.salvT = (ai.salvT || 0) - dt; if (ai.salvT <= 0) { ai.salvT = 1; ai.wreck = nearestWreck(S, e); }
    const hk = ai.wreck;
    if (hk && wreckFree(S, hk)) {
      // somebody else on the same wreck is a rival, and the wreck is worth a fight
      if (S.t > (ai.feudCd || 0)) for (const o of S.ents) { if (o === e || o.dead || o.disabled || (o.squad && o.squad === e.squad) || !(o.ai.scav === hk || o.ai.wreck === hk || o.tow === hk) || dist(o, hk) > 700) continue; ai.feudCd = S.t + 40; e.feud = o; e.feudT = S.t + 25; e.target = o; if (o.team === 'pirate') { o.feud = e; o.feudT = S.t + 25; o.target = e; } callout(S, e, 'salvage', {}); emg(S, 'sp-crust-feud', 30); return false; }
      setIntent(S, e, 'salvage'); e.target = null; const d = steerTo(e, hk.x, hk.y, dt, { stop: 60, tvx: hk.vx, tvy: hk.vy }); moveShip(e, dt);
      if (d < 150) { ai.stripT = (ai.stripT || 0) + dt; if (ai.stripT > D.stripT) {
        ai.stripT = 0; ai.wreck = null; e.salvage = (e.salvage || 0) + Math.round(stageRate(S) * D.salvage); hk.dead = true; hk.silent = true; ai.haul = true; ai.exit = null;
        S.fx.push({ type: 'strip', e, target: hk, hulk: true, x: hk.x, y: hk.y }, { type: 'salvage', e, target: hk, x: hk.x, y: hk.y }, { type: 'explode', x: hk.x, y: hk.y, size: SHIPS[hk.type].len * 0.5, vx: 0, vy: 0, target: hk });
        callout(S, e, 'strip', {}); emg(S, 'sp-crust-salvage'); } }
      else ai.stripT = 0;
      return true;
    }
    if (!e.target) { // nothing to cut up yet: circle wherever the shooting is
      let f = null, bd = 3200; for (const o of S.pool || []) { if (o === e || o.dead || S.t - (o.lastHitT ?? -99) > 6 || (o === sh && S.mode !== 'space')) continue; const d = dist(e, o); if (d < bd) { bd = d; f = o; } }
      if (f && bd > 800 && !hostile(S, e, f)) { setIntent(S, e, 'circle'); steerTo(e, f.x, f.y, dt, { stop: 700 }); moveShip(e, dt); if (emg(S, 'sp-crust-circle', 60)) callout(S, e, 'salvage', {}); return true; }
    }
    return false;
  }
  if (sp === 'avian') {
    if (e.tow) return towAI(S, e, dt);
    if (e.hostileP && S.mode === 'space') return false;
    if (S.t - (e.lastHitT ?? -99) < 5 || (e.target && !e.target.dead && !e.target.disabled && dist(e, e.target) < 1100)) return false;
    ai.salvT = (ai.salvT || 0) - dt; if (ai.salvT <= 0) { ai.salvT = 1.2; ai.wreck = nearestWreck(S, e, 2400); }
    const hk = ai.wreck;
    if (hk && wreckFree(S, hk)) {
      setIntent(S, e, 'tow-approach'); e.target = null; const d = steerTo(e, hk.x, hk.y, dt, { stop: 70, tvx: hk.vx, tvy: hk.vy }); moveShip(e, dt);
      if (d < 150) { const n = nestOf(S, true); e.tow = hk; hk.towedBy = e; ai.wreck = null; S.fx.push({ type: 'tow', by: e, target: hk, to: { x: n.x, y: n.y }, x: e.x, y: e.y, point: 'tow' }); callout(S, e, 'tow', {}); emg(S, 'sp-avian-tow'); }
      return true;
    }
    const n = e.team === 'pirate' ? sysOf(S).nest : null;
    if (n && n.hulks > 0 && !e.target && !(e.lead && !e.lead.dead)) { setIntent(S, e, 'nest'); steerTo(e, n.x, n.y, dt, { stop: 320, max: e.d.speed * 0.7 }); moveShip(e, dt); return true; }
  }
  return false;
}
function towAI(S, e, dt) {
  const hk = e.tow, D = SPECIES_DOCTRINE.avian, n = nestOf(S, true);
  if (!hk || hk.dead || hk.captured || !hk.disabled) { e.tow = null; return false; }
  if (S.t - (e.lastHitT ?? -99) < 2 && e.hull < e.hullMax * 0.7) { releaseTow(S, e, 'driven'); return false; }
  setIntent(S, e, 'tow'); e.target = null;
  const d = steerTo(e, n.x, n.y, dt, { stop: 120, max: e.d.speed * D.towSpeed }); moveShip(e, dt);
  const back = SHIPS[e.type].len * 0.5 + SHIPS[hk.type].len * 0.5 + 25; hk.x = e.x - Math.cos(e.ang) * back; hk.y = e.y - Math.sin(e.ang) * back; hk.vx = e.vx; hk.vy = e.vy; hk.adrift = Math.min(hk.adrift || 0, 90);
  if (d < 200) {
    n.hulks++; n.hoard += Math.round(stageRate(S) * D.hoard); n.t = S.t; hk.dead = true; hk.silent = true; hk.towedBy = null; e.tow = null;
    S.fx.push({ type: 'nest', sys: n.sys, x: n.x, y: n.y, hulks: n.hulks, hoard: n.hoard, by: e, target: hk }); callout(S, e, 'nest', {}); emg(S, 'sp-avian-nested');
  }
  return true;
}
function releaseTow(S, e, how) {
  const hk = e.tow; e.tow = null; if (!hk) return; hk.towedBy = null; hk.vx *= 0.3; hk.vy *= 0.3;
  S.fx.push({ type: 'tow', by: e, target: hk, end: how, x: hk.x, y: hk.y }); if (e.pdmg > 0) emg(S, 'sp-avian-rescue');
}
// The flagship in tow: S.towed = { by, t0, to }. She breaks free by the second (more with escorts alive or the law near), is cut loose if the bird is killed, or arrives.
function startTow(S, by) {
  const n = nestOf(S, true), sh = S.ship; S.towed = { by: by.id, t0: S.t, to: { x: n.x, y: n.y }, name: by.name || THE(shipName(by)) };
  by.yielded = false; by.hostileP = false; by.ai.leave = false; by.target = null; if (by.team === 'pirate') by.truce = true; S.ap.phase = 'fly'; S.ap.timer = 0;
  S.fx.push({ type: 'tow', by, target: sh, to: S.towed.to, x: sh.x, y: sh.y, own: true, point: 'tow' }); callout(S, by, 'tow', {}, true); emg(S, 'sp-avian-tow-us');
  logMsg(S, `${cap(S.towed.name)} puts a line aboard. We are being towed to their nest.`, 'combat'); S.tauntQ = { what: 'nest', id: by.id, t: S.t + 2 };
}
function endTow(S, how, by) {
  const sh = S.ship, T = S.towed; if (!T) return; S.towed = null; sh.limpT = Math.max(sh.limpT || 0, S.t + 20); sh.spareT = S.t + 6;
  if (by && !by.dead) { if (by.team !== 'pirate') by.yielded = true; else by.ai.leave = true; }
  S.fx.push({ type: 'tow', by: by || null, target: sh, end: how, x: sh.x, y: sh.y, own: true, t: S.t - T.t0 }); emg(S, 'sp-avian-tow-' + how);
  logMsg(S, how === 'escaped' ? 'The tow line parts. We are free, and limping for port.' : how === 'rescued' ? 'The ship towing us is gone. We are free.' : 'They have what they wanted and cast us off.', 'combat');
}
function flagTow(S, e, dt) {
  const T = S.towed, sh = S.ship, D = SPECIES_DOCTRINE.avian; setIntent(S, e, 'tow'); e.target = null; e.holdFire = true;
  const d = steerTo(e, T.to.x, T.to.y, dt, { stop: 120, max: e.d.speed * D.towSpeed }); moveShip(e, dt);
  const back = SHIPS[e.type].len * 0.5 + SHIPS[sh.type].len * 0.5 + 25; sh.x = e.x - Math.cos(e.ang) * back; sh.y = e.y - Math.sin(e.ang) * back; sh.vx = e.vx; sh.vy = e.vy; sh.ang += angDiff(sh.ang, e.ang) * Math.min(1, dt * 2);
  if (d < 220) { // at the nest: they take a fitting and a purse, and the rest is not worth their while
    const bay = stripBay(S), purse = Math.round(Math.min(S.credits * COMBAT.beatenPurse, stageRate(S) * COMBAT.beatenSecs * 0.5)); if (purse > 0) earn(S, -purse, 'tribute');
    const n = nestOf(S, true); n.hoard += purse + (bay ? Math.round(OUTFITS[bay.id].cost * 0.3) : 0); n.t = S.t; S.fx.push({ type: 'nest', sys: n.sys, x: n.x, y: n.y, hulks: n.hulks, hoard: n.hoard, by: e, target: sh });
    saga(S, 'towed-to-nest', { name: T.name, what: bay ? `the ${bay.name}${purse ? ' and ' + fmt(purse) : ''}` : purse ? fmt(purse) : 'nothing worth the tow' }); e.holdFire = false; endTow(S, 'nest', e);
  }
  return true;
}
function towedStep(S, dt) {
  const T = S.towed, sh = S.ship, D = SPECIES_DOCTRINE.avian, e = S.ents.find(x => x.id === T.by && !x.dead && !x.disabled);
  S.ap.note = 'In tow'; setIntent(S, sh, 'towed'); sh.thrust = 0;
  if (!e) return endTow(S, 'rescued', null);
  let p = D.escape; for (const o of S.ents) { if (o.dead || o.disabled) continue; if (o.escort) p += D.escapeEscort; else if ((o.law || o.role === 'friend') && !hostileToPlayer(S, o) && o.species !== 'avian' && dist(o, sh) < 2500) p += D.escapeLaw / 2; }
  if (Math.random() < p * dt) { e.holdFire = false; endTow(S, 'escaped', e); }
}
// A fitting cut off its bay (the blown-bay mechanism a beating uses): fx bayLost, bayblown and strip { target, slot }.
function stripBay(S) {
  const sh = S.ship, full = sh.bays.filter(b => b.id); if (full.length <= 1) return null;
  const b = full[(Math.random() * full.length) | 0], id = b.id, order = sh.bays.map(x => x.id); order[b.slot] = null; sh.outfits.splice(sh.outfits.indexOf(id), 1); syncBays(sh, order); refreshShip(sh, S); sh.shield = 0; sh.bays[b.slot].blown = true;
  S.fx.push({ type: 'bayLost', slot: b.slot, id, x: sh.x, y: sh.y }, { type: 'bayblown', e: sh, slot: b.slot, id, x: sh.x, y: sh.y }, { type: 'strip', target: sh, slot: b.slot, id, x: sh.x, y: sh.y }); S.stats.baysLost = (S.stats.baysLost || 0) + 1; S._up = null;
  return { slot: b.slot, id, name: OUTFITS[id].name };
}
// Beaten: what the victors' people do about it. Called at the end of beaten() (crabs have already been spared the cargo there and made sure of a fitting).
function beatenBy(S, by, bayLost) {
  { const k = (by ? (by.species || '?') + (by.packN || (by.lead && by.lead.packN) ? '/crew' : '/solo') + (by.dread || (by.lead && by.lead.dread) ? '!' : '') : 'none'), b = S.stats.beatBy || (S.stats.beatBy = {}); b[k] = (b[k] || 0) + 1; const c = S.stats.beatCls || (S.stats.beatCls = {}), ck = by ? (by.drone ? 'drone' : by.cls || by.type) : S.stats.lastHurt || 'none'; c[ck] = (c[ck] || 0) + 1; } // who beats us (S.stats.beatBy, beatCls), against who came meaning to (S.stats.metBy)
  if (!by || by.dead) return; const sh = S.ship, D = SD(by);
  if (by.team === 'pirate') { callout(S, by, 'demand', {}, true); if (by.trade === 'boarder' || by.species === 'crust' || by.raid) callout(S, by, 'board', {}, true); }
  if (by.species === 'crust' && by.doc8) {
    sh.plate = Math.min(D.plateMax, (sh.plate || 0) + D.plate); refreshShip(sh, S); sh.hull = sh.hullMax * COMBAT.beatenHull; sh.shield = 0;
    if (bayLost) S.fx.push({ type: 'strip', target: sh, slot: bayLost.slot, id: bayLost.id, e: by, x: sh.x, y: sh.y });
    S.fx.push({ type: 'strip', target: sh, plate: D.plate, e: by, x: sh.x, y: sh.y }); S.stats.plateLost = (S.stats.plateLost || 0) + 1;
    logMsg(S, `${cap(by.name || THE(shipName(by)))} cuts ${bayLost ? `the ${bayLost.name} and ` : ''}hull plate off the ship and leaves the cargo. Max hull is ${Math.round(sh.plate * 100)}% lower until a shipyard replaces the plating.`, 'combat');
    emg(S, 'sp-crust-strip-us'); saga(S, 'stripped-by-crabs', { name: by.name || THE(shipName(by)), what: bayLost ? `the ${bayLost.name} and hull plate` : 'hull plate' }); S.tauntQ = { what: 'strip', id: by.id, t: S.t + 2 };
  } else if (by.species === 'avian' && by.doc8 && !S.siege && !by.mission && Math.random() < D.towShip * (1 + RENOWN.nest * fameNow(S))) startTow(S, by);
}

// ---------------------------------------------------------------- species doctrine: in a fight
// A discharge: engines, guns or shields out for a moment (the ion mechanics, with fx `shock` and an `ion` fx tagged why 'shock'), chaining to whatever is near.
function shock(S, e, tgt, k = 1, chain = 0) {
  const D = SPECIES_DOCTRINE.jelly; if (!tgt || tgt.dead || tgt.titan || tgt.species === 'jelly' || tgt.disabled || S.t < (tgt.shockImm || 0) || (tgt === S.ship && S.mode !== 'space')) return false;
  if (tgt.drone) { tgt.stunT = S.t + W8.emp.stun; return true; }
  const t = D.t[0] + (D.t[1] - D.t[0]) * clamp(k, 0, 1), r = Math.random(), sys = tgt.shield > tgt.shieldMax * 0.3 && r < 0.4 ? 'shields' : r < 0.72 ? 'engines' : 'weapons';
  if (sys === 'shields') { tgt.shield *= 0.4; tgt.breakT = Math.max(tgt.breakT || 0, S.t + t); } else { tgt.ionT = S.t + t; tgt.ionSys = sys; tgt.ionImmuneT = S.t + t + 3; }
  tgt.shockImm = S.t + t + 2.5; if (!chain) e.shockT = S.t + D.cd;
  S.fx.push({ type: 'shock', e, target: tgt, sys, t, chain, x: tgt.x, y: tgt.y, own: tgt === S.ship, point: 'emitters' }, { type: 'ion', e: tgt, sys, t, x: tgt.x, y: tgt.y, own: tgt === S.ship, why: 'shock' });
  if (tgt === S.ship) { fightWhy(S, tgt, 'shock'); emg(S, 'sp-jelly-shock-us'); if (sys === 'engines' && !S.manual && (S.ap.flee || S.ap.phase === 'jumping')) corner(S, 'shock'); } else emg(S, 'sp-jelly-shock', 3);
  if (!chain) { callout(S, e, 'shock', {}); if (hostile(S, e, tgt)) { e.ai.stings = (e.ai.stung === tgt ? e.ai.stings || 0 : 0) + 1; e.ai.stung = tgt; } }
  if (chain < D.chain) for (const o of S.pool || []) { if (o === tgt || o === e || o.dead || o.species === 'jelly' || (o === S.ship && S.mode !== 'space') || (o.x - tgt.x) ** 2 + (o.y - tgt.y) ** 2 > D.chainR * D.chainR || S.t < (o.shockImm || 0)) continue; shock(S, e, o, k * 0.6, chain + 1); emg(S, 'sp-jelly-chain', 3); break; }
  return true;
}
// After the guns: what a people does in a fight that the archetypes do not.
function speciesFly(S, e, tgt, dd) {
  const sp = e.species, D = SD(e), ai = e.ai; if (!e.doc8 || e.drone || e.escort) return;
  if (sp === 'jelly') {
    if (dd < D.arc && e.shield > 0 && S.t > (e.shockT || 0)) shock(S, e, tgt, 1 - dd / D.arc);
    // enough: the quarry is left dead in space, and the crew drifts off
    if (e.team === 'pirate' && (ai.stings || 0) >= D.stings && ai.stung && !ai.stung.dead && !e.nem && canBreak(e)) {
      const v = ai.stung, q = e.squad ? e.squad.m.slice() : [e];
      if (v === S.ship) { v.ionT = S.t + D.dead; v.ionSys = 'engines'; v.ionImmuneT = S.t + D.dead + 4; S.cornered = null; corner(S, 'shock'); if (S.cornered) S.cornered.until = S.t + D.dead; S.deadSpace = { t0: S.t, until: S.t + D.dead, by: e.id }; let r = Math.random(); for (const [k, w] of Object.entries(D.next)) { if ((r -= w) < 0) { S.nextSp = k; break; } } S.spawnT = Math.min(S.spawnT, 5);
        S.fx.push({ type: 'shock', e, target: v, sys: 'engines', t: D.dead, chain: 0, dead: true, x: v.x, y: v.y, own: true }, { type: 'ion', e: v, sys: 'engines', t: D.dead, x: v.x, y: v.y, own: true, why: 'shock' }); logMsg(S, `${cap(e.name || THE(shipName(e)))} leaves us dead in space and drifts off.`, 'combat'); emg(S, 'sp-jelly-dead-us'); S.tauntQ = { what: 'shock', id: e.id, t: S.t + 1 }; }
      else if (!isMine(S, v)) { v.disabled = true; v.hulk = true; v.adrift = 0; v.shield = 0; S.fx.push({ type: 'disabled', x: v.x, y: v.y, target: v }, { type: 'shock', e, target: v, sys: 'engines', t: D.dead, chain: 0, dead: true, x: v.x, y: v.y }); emg(S, 'sp-jelly-dead'); }
      for (const m of q) if (m.species === 'jelly' && !m.dead) { m.ai.leave = true; m.truce = true; m.hostileP = false; m.target = null; setIntent(S, m, 'drift-off'); }
      ai.stings = 0; emg(S, 'sp-jelly-drift');
    }
  } else if (sp === 'lizard') {
    if (e.team === 'pirate' && !ai.tail && e.shield <= 0 && e.hull < e.hullMax * D.tailAt && canBreak(e) && !e.nem && S.t - (e.lastHitT ?? -99) < 3) {
      ai.tail = true; dropPod(S, e, Math.round((e.bounty || stageRate(S) * 8) * D.tailPod), 'pir'); e.dumped = true; callout(S, e, 'dumped', {}); emg(S, 'sp-lizard-tail');
      if (Math.random() < D.tail) { e.yielded = true; e.target = null; e.ai.exit = null; e.bounty = 0; emg(S, 'sp-lizard-away'); } else breakNow(S, e, 'hurt');
    }
  } else if (sp === 'human') {
    const q = e.squad;
    if (e.team === 'pirate' && !e.nem && !e.dread && !e.bought && q && q.engT && S.t - q.engT > D.quitT && e.shield <= 0 && e.hull < e.hullMax * 0.8 && tgt.hull + tgt.shield > (tgt.hullMax + tgt.shieldMax) * D.quitHp && !tgt.dumped && canBreak(e)) { breakNow(S, e, 'unpaid'); emg(S, 'sp-human-quit', 5); }
  }
}
// Who a people would rather shoot (a factor on the distance, as the doctrines do it).
function speciesPick(S, e, o) {
  switch (e.species) {
    case 'raptor': return o.intent === 'flee' || o.intent === 'breakoff' || (o === S.ship && S.ap.flee) ? 0.6 : 1;
    case 'crust': return 0.35 + 0.65 * (o.hull + o.shield) / (o.hullMax + o.shieldMax + 1);
    case 'avian': return e.team === 'pirate' ? 1.4 - 0.9 * clamp(o.hullMax / 6000, 0, 1) : 1;
    case 'human': return e.team !== 'pirate' ? 1 : o.role === 'trader' && !o.dumped ? (o.type === 'freighter' ? 0.6 : 0.75) : o === S.ship && cargoUsed(o) > o.d.cargo * 0.5 ? 0.75 : 1;
    default: return 1;
  }
}
const tollK = e => (e.drone || e.scout || e.moult ? 0 : e.nem && e.nem.paid ? 99 : SD(e).toll ?? 1);
// What the people do to the damage sum (called inside damage(), before the shield takes it).
function speciesDmg(S, tgt, from, amount) {
  if (from && S.t < (from.firstT || 0)) amount *= from.coldK || SPECIES_DOCTRINE.lizard.first;
  if (tgt.species === 'jelly' && tgt.doc8 && tgt.shield <= 0 && tgt.role !== 'trader') amount *= SPECIES_DOCTRINE.jelly.bare;
  if (tgt.moult) amount *= SPECIES_DOCTRINE.crust.soft;
  if (from && from.drone && tgt.drone) amount *= 2;
  return amount;
}

// ---------------------------------------------------------------- hails only some peoples make
function tauntHail(S, e, what, ctx = {}) {
  const T = S.tauntT || (S.tauntT = {}); if (S.hail || S.mode !== 'space' || !e || e.dead || S.t < (T[what] || 0)) return false; T[what] = S.t + 1200; TXT = S;
  const fb = { pack: `"We have your scent. Run, if you like. We like it when you run."`, strip: `"Good mounts. Poor welds. We will be back when you have fitted more."`, nest: `"Do not struggle. The young are hungry, and you are a large ship."`, shock: `"We did ask you to keep your distance."`, swarm: `"One of us falls. Three of us rise. Count again, Captain."` }[what] || '';
  const text = loreLine('hail.' + what, { ...spk(S, e), name: shipName(e), ship: SHIPS[S.ship.type].name, system: sysOf(S).name, species: e.species, ...ctx }, fb); if (!text) return false;
  return openHail(S, { kind: 'taunt', what, ent: e, from: shipName(e), gov: e.gov, text, options: [{ id: 'ok', label: 'Close the channel' }] });
}
HAILS.taunt = { choose() { return 'ok'; }, resolve() {} };
// A human crew names its price in the middle of a fight we are not winning: to let us go, to turn on its own captain, or to sell him out.
function buyoffHail(S, e) {
  const D = SPECIES_DOCTRINE.human, q = e.squad, lead = q && q.lead !== e && !q.lead.dead && !q.lead.disabled ? q.lead : null, sh = S.ship;
  const pack = S.ents.filter(x => x.team === 'pirate' && !x.dead && !x.disabled && !x.mission && !x.truce && !x.drone && dist(x, sh) < 2600);
  const deal = lead ? (Math.random() < 0.5 ? 'turn' : 'sellout') : 'leave';
  const price = Math.round(stageRate(S) * (D.price[0] + Math.random() * (D.price[1] - D.price[0])) * (deal === 'leave' ? 1 + 0.25 * (pack.length - 1) : 0.7)); if (price < 40) return false;
  const name = shipName(e), ctx = { ...spk(S, e), name, ship: SHIPS[sh.type].name, amount: price, deal, lead: lead ? shipName(lead) : '', system: sysOf(S).name, gov: 'pir' }; TXT = S;
  const fb = deal === 'leave' ? `"This is costing us both, Captain. ${fmt(price)} and we were never here."` : deal === 'turn' ? `"${fmt(price)} and my guns are yours. I never liked ${ctx.lead} anyway."` : `"${fmt(price)} buys you ${ctx.lead}'s shield codes. Quick, before he notices."`;
  const ok = openHail(S, { kind: 'buyoff', ent: e, pack: deal === 'leave' ? pack : [e], from: name, gov: 'pir', cost: price, deal, lead, text: loreLine('hail.buyoff', ctx, fb),
    options: [{ id: 'pay', label: deal === 'leave' ? `Pay ${fmt(price)} to be let go` : deal === 'turn' ? `Pay ${fmt(price)}: they change sides` : `Pay ${fmt(price)}: their captain is sold out`, cost: price }, { id: 'refuse', label: 'Refuse' }] });
  if (ok) { e.offeredBuy = true; S.fx.push({ type: 'buyoff', e, price, deal, x: e.x, y: e.y }); callout(S, e, 'buyoff', {}, true); emg(S, 'sp-human-offer'); }
  return ok;
}
HAILS.buyoff = {
  choose(S, h) { const F = S.fight; return h.cost <= S.credits * 0.35 && (!F || F.odds < 0.42 || S.ship.hull < S.ship.hullMax * 0.4) ? 'pay' : 'refuse'; },
  resolve(S, h, opt) {
    const e = h.ent, D = SPECIES_DOCTRINE.human; if (!e || e.dead) return;
    if (opt !== 'pay' || S.credits < h.cost) { tell(S, 'reply.buyoff.refuse', { name: THE(h.from), amount: h.cost }, `Refused ${h.from}'s price.`, 'hail'); return; }
    earn(S, -h.cost, 'tribute'); S.record.tributePaid += h.cost; e.bought = true; S.stats.buyoffs = (S.stats.buyoffs || 0) + 1;
    tell(S, 'reply.buyoff.pay', { name: THE(h.from), amount: h.cost, deal: h.deal }, `Paid ${h.from} ${fmt(h.cost)}.`, 'hail'); S.fx.push({ type: 'buyoff', e, price: h.cost, deal: h.deal, paid: true, x: e.x, y: e.y }); emg(S, 'sp-human-buyoff'); saga(S, 'bought-off', { name: h.from, amount: fmt(h.cost), deal: h.deal });
    const lead = h.lead && !h.lead.dead ? h.lead : null;
    if (h.deal === 'leave' || !lead) {
      for (const x of h.pack) if (!x.dead) { x.truce = true; x.hostileP = false; x.target = null; x.ai.leave = true; }
      if (Math.random() < D.betray) S.betrayQ = { id: e.id, t: S.t + 6 + Math.random() * 6, name: h.from };
      // paid once, he knows where the money is
      else if (!e.nem && !e.mission) { const list = S.nemeses || (S.nemeses = []); if (list.length < COMBAT.nemesisMax) { if (!e.name) e.name = `${makeName(S.rng)} ${NEMESIS_NAMES[(S.rng() * NEMESIS_NAMES.length) | 0]}`; list.push({ id: UID++, name: e.name, type: e.type, tier: e.tier || 1, escapes: 0, kills: 0, paid: h.cost, nextT: S.t + 500 + Math.random() * 500, spk: e.speaker && e.speaker.id != null ? e.speaker.id : null }); } }
    } else if (h.deal === 'turn') {
      const q = e.squad; if (q) q.m = q.m.filter(x => x !== e); joinSquad(S, e, null); e.turned = true; e.truce = true; e.hostileP = false; e.feud = lead; e.feudT = S.t + 120; e.target = lead; lead.feud = e; lead.feudT = S.t + 120;
      callout(S, e, 'betray', {}, true); S.fx.push({ type: 'betrayal', e, of: lead, side: 'ours', x: e.x, y: e.y }); fightWhy(S, lead, 'betrayal');
    } else {
      lead.shield = 0; lead.breakT = S.t + 12; lead.form = (lead.form || 1) * 0.75; lead.soldOut = true; e.truce = true; e.hostileP = false; e.target = null; e.ai.leave = true;
      callout(S, e, 'betray', {}, true); S.fx.push({ type: 'betrayal', e, of: lead, side: 'ours', x: lead.x, y: lead.y }, { type: 'shieldbreak', e: lead, x: lead.x, y: lead.y, own: false }); fightWhy(S, lead, 'betrayal');
    }
  },
};
// A hired human escort, with a dangerous fight opening: a raise now, or he may go.
function raiseHail(S, e, r) {
  const D = SPECIES_DOCTRINE.human, cost = Math.max(20, Math.round((r.fee || 0) * D.raise)), name = THE(r.name); TXT = S;
  const ok = openHail(S, { kind: 'raise', ent: e, rec: r, from: r.name, gov: 'none', cost, deal: 'raise',
    text: loreLine('hail.betray', { ...spk(S, e), name: r.name, ship: SHIPS[S.ship.type].name, amount: cost, deal: 'raise', system: sysOf(S).name }, `"${cap(name)} to flag. That one out there pays its people better than you pay me. ${fmt(cost)} now says I stay."`),
    options: [{ id: 'pay', label: `Pay ${fmt(cost)} (and ${Math.round((D.raiseFee - 1) * 100)}% more a day)`, cost }, { id: 'refuse', label: 'Refuse' }] });
  if (ok) emg(S, 'sp-human-raise'); return ok;
}
HAILS.raise = {
  choose(S, h) { return h.cost <= S.credits * 0.2 ? 'pay' : 'refuse'; },
  resolve(S, h, opt) {
    const r = h.rec, e = h.ent, D = SPECIES_DOCTRINE.human; if (!S.fleet.includes(r)) return;
    if (opt === 'pay' && S.credits >= h.cost) { earn(S, -h.cost, 'upkeep'); r.fee = Math.round((r.fee || 0) * D.raiseFee); logMsg(S, `Paid the ${r.name} ${fmt(h.cost)} to stand with us. Her fee is ${fmt(r.fee)} a day now.`, 'fleet'); return; }
    if (Math.random() >= D.desert) { logMsg(S, `The ${r.name} stays, and says what she thinks of it.`, 'fleet'); return; }
    S.fleet = S.fleet.filter(x => x !== r); S.stats.deserted = (S.stats.deserted || 0) + 1;
    if (e && !e.dead) { stowEscortLeft(e); callout(S, e, 'betray', {}, true); S.fx.push({ type: 'betrayal', e, side: 'theirs', x: e.x, y: e.y }); }
    logMsg(S, `The ${r.name} breaks formation and leaves the fleet.`, 'fleet'); emg(S, 'sp-human-desert'); saga(S, 'betrayed', { name: THE(r.name), how: 'desert' }); fightWhy(S, S.ship, 'betrayal');
  },
};
const stowEscortLeft = e => { e.escort = null; e.role = 'trader'; e.gov = 'none'; e.team = 'trader'; e.ai.leave = true; e.target = null; };

// ---------------------------------------------------------------- once a second, in space: the slow parts of all of it
function speciesTick(S) {
  const sh = S.ship, sys = sysOf(S), F = S.fight;
  // the pack a scout called
  if (S.packDue && S.t >= S.packDue.t) {
    const p = S.packDue; S.packDue = null;
    if (p.sys === S.sysId && p.gal === S.galIndex && S.mode === 'space' && !S.towed && !pirFriend(S)) {
      const D = SPECIES_DOCTRINE.raptor, sc = S.ents.find(e => e.id === p.scout && !e.dead), L = crewPack(S, 'raptor', p.want, true, false, D.pack[0] + ((Math.random() * (D.pack[1] - D.pack[0] + 1)) | 0), {});
      if (L) { for (const m of L.squad.m) { m.target = sh; m.fast = true; m.canBoost = true; m.ai.springT = S.t + 4; } if (sc) { sc.scout = false; sc.arch = 'wolf'; joinSquad(S, sc, L); sc.target = sh; }
        S.fx.push({ type: 'encounter', kind: 'pack', e: L, x: L.x, y: L.y, n: L.squad.m.length }); S.encounter = { kind: 'pack', t0: S.t, id: L.id, n: L.squad.m.length }; emg(S, 'sp-raptor-packcall'); tauntHail(S, L, 'pack', { n: L.squad.m.length }); }
    }
  }
  if (S.tauntQ && S.t >= S.tauntQ.t) { const q = S.tauntQ; S.tauntQ = null; tauntHail(S, S.ents.find(e => e.id === q.id && !e.dead), q.what); }
  if (S.betrayQ && S.t >= S.betrayQ.t) {
    const b = S.betrayQ, e = S.ents.find(x => x.id === b.id && !x.dead && !x.disabled); S.betrayQ = null;
    if (e && S.mode === 'space') { for (const x of S.ents) if (x.team === 'pirate' && !x.dead && x.truce && !x.drone && (x === e || (x.squad && x.squad === e.squad))) { x.truce = false; x.hostileP = true; x.ai.leave = false; x.target = sh; }
      callout(S, e, 'betray', {}, true); S.fx.push({ type: 'betrayal', e, side: 'theirs', x: e.x, y: e.y }); logMsg(S, `${cap(THE(b.name))} has the money and comes on anyway.`, 'combat'); emg(S, 'sp-human-betrayal'); saga(S, 'betrayed', { name: THE(b.name), how: 'paid' }); }
  }
  if (S.deadSpace && S.t > S.deadSpace.until) S.deadSpace = null;
  // the nest: what is in it is eaten, and what is left can be carried off by anyone who gets there with no bird near
  const n = sys.nest;
  if (n) {
    if (n.hulks > 0 && S.t - n.t > SPECIES_DOCTRINE.avian.consumeT) { n.hulks--; n.t = S.t; S.fx.push({ type: 'nest', sys: n.sys, x: n.x, y: n.y, hulks: n.hulks, hoard: n.hoard, eaten: true }); }
    if (n.hoard > 0 && S.mode === 'space' && !S.towed && (n.x - sh.x) ** 2 + (n.y - sh.y) ** 2 < 280 * 280 && !S.ents.some(e => e.species === 'avian' && e.role !== 'trader' && !e.dead && !e.disabled && !e.drone && dist(e, n) < 1100)) {
      const pay = Math.round(n.hoard * SPECIES_DOCTRINE.avian.raid); earn(S, pay, 'find'); n.hoard = 0; n.hulks = 0; n.t = S.t; S.stats.nestsRaided = (S.stats.nestsRaided || 0) + 1;
      S.fx.push({ type: 'nest', sys: n.sys, x: n.x, y: n.y, hulks: 0, hoard: 0, raided: true, amount: pay }, { type: 'loot', x: n.x, y: n.y, amount: pay }); logMsg(S, `Raided the nest: ${fmt(pay)} in salvage out of other people's ships.`, 'combat');
      if (sys.gov === 'aur') repAdd(S, 'aur', -2); S.nextSp = 'avian'; emg(S, 'sp-avian-raid'); saga(S, 'nest-raided', { amount: fmt(pay) });
    }
  }
  // the hive: more of them the longer it lasts
  for (const L of S.ents) {
    const H = L.hive; if (!H || L.dead || L.disabled || L.ai.broken) continue;
    const q = L.squad, D = SPECIES_DOCTRINE.insect; if (!q || !q.engT || !L.target || !isMine(S, L.target)) continue;
    if (!H.t) H.t = q.engT; if (H.waves >= D.waves || S.t - H.t < D.waveT * (1 - RENOWN.hive * fameNow(S))) continue;
    H.t = S.t; H.waves++; const sp = droneSpec(L, D.wavePower * H.want, D.waveN), k = spawnDrones(S, L, D.waveN, sp.dps, sp.hull); if (!k) continue;
    S.fx.push({ type: 'swarm', e: L, n: k, wave: H.waves, x: L.x, y: L.y }); callout(S, L, 'swarm', {}); emg(S, 'sp-insect-wave'); if (F) { F.swarm = (F.swarm || 0) + 1; fightWhy(S, sh, 'reinforce'); } if (H.waves === 2) tauntHail(S, L, 'swarm', { n: H.waves });
  }
  // greed: an offer in a fight we are not winning; an escort who wants more before a bad one
  if (F && !S.hail && S.t > (S.hailCd || 0) && S.t - F.t0 > 6 && !S.duel && !S.towed) {
    const D = SPECIES_DOCTRINE.human;
    if (S.t > (S.buyT || 0) && (F.odds < 0.5 || sh.hull < sh.hullMax * 0.5)) {
      const e = S.ents.find(x => x.team === 'pirate' && x.species === 'human' && x.doc8 && !x.dead && !x.disabled && !x.ai.broken && !x.mission && !x.nem && !x.dread && !x.offeredBuy && !x.truce && !x.drone && x.target && isMine(S, x.target) && dist(x, sh) < 2000 && (x.pilot || {}).greed > 0.5);
      if (e) { S.buyT = S.t + 240; if (Math.random() < D.buyoff) buyoffHail(S, e); else e.offeredBuy = true; }
    }
    if (!S.hail && !F.raiseAsked && (F.odds < 0.45 || S.ents.some(x => x.dread && !x.dead && hostileToPlayer(S, x)))) {
      F.raiseAsked = true; const r = S.fleet.find(x => x.kind === 'hired' && (x.species || 'human') === 'human' && S.t > (x.raiseT || 0)), e = r && S.ents.find(x => x.escort === r && !x.dead);
      if (e && Math.random() < 0.5) { r.raiseT = S.t + 3600; raiseHail(S, e, r); }
    }
  }
  thanksTick2(S);
}

// ---------------------------------------------------------------- weapons: mines
const mineHostile = (S, m, o) => {
  const ours = o === S.ship || isMine(S, o);
  if (m.mine) return !ours && hostileToPlayer(S, o);
  if (m.team === 'pirate') return ours ? !pirFriend(S) && !(o === S.ship && S.mode !== 'space') : o.team !== 'pirate';
  return o.team === 'pirate' || (ours && S.rep[m.gov] != null && S.rep[m.gov] <= -60) || (!ours && !!o.hostileP && false);
};
function layMine(S, e, dmg, opt = {}) {
  const W = W8.mine, M = S.mines || (S.mines = []); if (M.length >= W.max) M.shift();
  const len = SHIPS[e.type].len, m = { id: UID++, kind: 'mine', family: 'mine', x: e.x - Math.cos(e.ang) * len * 0.55, y: e.y - Math.sin(e.ang) * len * 0.55, vx: e.vx * 0.12, vy: e.vy * 0.12, team: e.team, gov: e.gov, owner: e, mine: e === S.ship || isMine(S, e), armT: S.t + W.armT, armed: false, dmg, until: S.t + W.life, ...opt };
  M.push(m); S.fx.push({ type: 'mineLaid', mine: m, x: m.x, y: m.y, by: e, point: 'drop' }); emg(S, m.mine ? 'w-mine-laid' : 'w-mine-laid-them'); return m;
}
// A field by a jump point in a system rough enough: the pirates' against everyone, or (in lawful space) the patrol's against pirates and outlaws.
function seedMines(S) {
  const sys = sysOf(S), W = W8.mine; S.mines = [];
  if (sys.danger < W.seedDanger || !sys.links.length || Math.random() > W.seedChance || S.t < (S.graceT || 0)) return;
  const law = LAW_GOVS.includes(sys.gov) && Math.random() < 0.35, jp = jumpPoint(S, S.sysId, sys.links[(Math.random() * sys.links.length) | 0]), n = W.seedN[0] + ((Math.random() * (W.seedN[1] - W.seedN[0] + 1)) | 0), a = Math.atan2(jp.y, jp.x);
  for (let i = 0; i < n; i++) { const r = 0.8 + Math.random() * 0.1, side = (Math.random() - 0.5) * 560; S.mines.push({ id: UID++, kind: 'mine', family: 'mine', x: jp.x * r - Math.sin(a) * side, y: jp.y * r + Math.cos(a) * side, vx: 0, vy: 0, team: law ? sys.gov : 'pirate', gov: law ? sys.gov : 'pir', owner: null, mine: false, armT: S.t, armed: true, frac: W.seedHit, seeded: true, until: S.t + W.seedLife }); }
  S.fx.push({ type: 'minefield', x: jp.x * 0.85, y: jp.y * 0.85, n, team: law ? sys.gov : 'pirate', to: jp.to }); emg(S, 'w-minefield');
}
function stepMines(S, dt) {
  const M = S.mines; if (!M || !M.length) { S.minesN = 0; return; }
  const W = W8.mine, pool = S.pool || [S.ship, ...S.ents]; let gone = false;
  for (const m of M) {
    if (m.dead) { gone = true; continue; }
    m.x += m.vx * dt; m.y += m.vy * dt; m.vx *= 0.97; m.vy *= 0.97;
    if (!m.armed && S.t >= m.armT) { m.armed = true; S.fx.push({ type: 'mineArmed', mine: m, x: m.x, y: m.y }); }
    if (S.t > m.until) { m.dead = true; gone = true; continue; }
    if (!m.armed) continue;
    if (m.fuseT) {
      if (S.t < m.fuseT) continue;
      m.dead = true; gone = true; let hitUs = false, hitAny = false;
      for (const o of pool) {
        if (o.dead || (o === S.ship && S.mode !== 'space') || !mineHostile(S, m, o)) continue;
        const d = Math.hypot(o.x - m.x, o.y - m.y) - SHIPS[o.type].len * 0.3; if (d >= W.blast) continue;
        const k = clamp(1 - d / W.blast, 0.1, 1), src = m.owner && !m.owner.dead ? m.owner : null; hitAny = true; if (o === S.ship) hitUs = true;
        if (m.frac) damage(S, o, m.frac * (o.hullMax + o.shieldMax) * k, 1, null, null, true); else damage(S, o, m.dmg * k, 1, src, null);
        if (m.mine && !src && !o.dead) o.pdmg = (o.pdmg || 0) + m.dmg * k * COMBAT.pace;
      }
      S.fx.push({ type: 'blast', x: m.x, y: m.y, color: '#ffb060', mine: true, r: W.blast }); if (hitAny) emg(S, hitUs ? 'w-mine-hit-us' : m.mine ? 'w-mine-hit' : 'w-mine-hit-other'); if (hitUs) fightWhy(S, S.ship, 'mine');
      continue;
    }
    for (const o of pool) { if (o.dead || (o === S.ship && S.mode !== 'space') || (o.x - m.x) ** 2 + (o.y - m.y) ** 2 > (W.trip + SHIPS[o.type].len * 0.3) ** 2 || !mineHostile(S, m, o)) continue; m.fuseT = S.t + W.fuse; S.fx.push({ type: 'mineTrip', mine: m, x: m.x, y: m.y, target: o }); break; }
  }
  if (gone) S.mines = M.filter(m => !m.dead); S.minesN = S.mines.length;
}
// Point defence (a flak turret) and sweeping: true when this turret has spent its shot on a missile, a torpedo or a mine.
function pd8(S, e, b, o, i, tgt) {
  const ours = e === S.ship || isMine(S, e);
  if (o.pd && S.missiles > 0) {
    for (const s of S.shots) {
      if ((s.kind !== 'missile' && s.kind !== 'torpedo') || s.life <= 0 || !s.target || !(s.target === e || (ours && isMine(S, s.target)) || (ours && s.target === S.ship)) || (s.x - e.x) ** 2 + (s.y - e.y) ** 2 >= o.range * o.range) continue;
      b.ang = Math.atan2(s.y - e.y, s.x - e.x); b.cd = o.reload * 5; if (s.hp > 1) s.hp--; else { s.life = 0; if (s.kind === 'torpedo') emg(S, ours ? 'w-torp-down' : 'w-torp-down-them', 1); }
      S.fx.push({ type: 'blast', x: s.x, y: s.y, color: o.color, slot: i, owner: e, pd: true }); return true;
    }
  }
  if (S.minesN > 0 && (o.pd || (!tgt && ours))) {
    const R = o.pd ? o.range : Math.min(o.range, W8.mine.sweepRange);
    for (const m of S.mines) {
      if (m.dead || !mineHostile(S, m, e) || (m.x - e.x) ** 2 + (m.y - e.y) ** 2 >= R * R) continue;
      b.ang = Math.atan2(m.y - e.y, m.x - e.x); b.cd = o.reload * (o.pd ? 5 : 2.5);
      if (o.pd || Math.random() < W8.mine.sweep) { m.dead = true; S.fx.push({ type: 'blast', x: m.x, y: m.y, color: o.color, slot: i, owner: e, pd: true, mine: true }); emg(S, ours ? 'w-mine-swept' : 'w-mine-swept-them', 1); }
      else S.fx.push({ type: 'spark', x: m.x, y: m.y, color: o.color });
      return true;
    }
  }
  return false;
}
// A torpedo goes off: whatever else hostile is inside the blast takes a share.
function torpBlast(S, s, hit) {
  const W = W8.torp, pool = S.pool || [S.ship, ...S.ents];
  for (const o of pool) { if (o === hit || o.dead || o === s.owner || (o === S.ship && S.mode !== 'space') || !hostile(S, s.owner, o)) continue; if ((o.x - s.x) ** 2 + (o.y - s.y) ** 2 < W.blast * W.blast) damage(S, o, s.dmg * W.blastK, 1, s.owner, s); }
  emg(S, hit === S.ship || isMine(S, hit) ? 'w-torp-hit-us' : isMine(S, s.owner) || s.owner === S.ship ? 'w-torp-hit' : 'w-torp-hit-other', 1); if (hit === S.ship) fightWhy(S, S.ship, 'torpedo');
}

// ---------------------------------------------------------------- weapons: EMP
function fireEmp(S, e, lv) {
  const W = W8.emp, i = clamp(lv, 1, 3) - 1, r = W.r[i], ours = e === S.ship || isMine(S, e), pool = S.pool || [S.ship, ...S.ents]; let n = 0, us = false;
  e.empT = S.t + W.cd[i];
  for (const o of pool) {
    if (o === e || o.dead || (o === S.ship && S.mode !== 'space') || !hostile(S, e, o) || (o.x - e.x) ** 2 + (o.y - e.y) ** 2 > r * r) continue;
    if (o.drone) { o.stunT = S.t + W.stun; n++; continue; }
    if (o.shield > 0) { const k = (o === S.ship || isMine(S, o) ? W.npcStrip + 0.1 * i : W.strip[i]) * (o.titan ? 0.1 : 1); o.shield *= 1 - k; if (o.shield < o.shieldMax * 0.06) { o.shield = 0; o.breakT = Math.max(o.breakT || 0, S.t + COMBAT.breakT); } o.lastHitT = S.t; n++; if (o === S.ship) us = true; if (ours) o.pdmg = (o.pdmg || 0) + 1; }
    o.lockOn = null; o.lockTgt = null; if (o.bays) for (const b of o.bays) { b.lock = null; b.lockTgt = null; }
  }
  for (const s of S.shots) if ((s.kind === 'missile' || s.kind === 'torpedo') && s.target && s.owner && hostile(S, e, s.owner) && (s.x - e.x) ** 2 + (s.y - e.y) ** 2 < r * r) { s.target = null; n++; }
  S.fx.push({ type: 'emp', x: e.x, y: e.y, r, by: e, lv, hits: n, point: 'ring' }); emg(S, ours ? 'w-emp' : us ? 'w-emp-us' : 'w-emp-other'); if (us) fightWhy(S, S.ship, 'emp'); if (!ours) callout(S, e, 'shock', {});
  return n;
}
function empWanted(S, e, lv) {
  const W = W8.emp, r = W.r[clamp(lv, 1, 3) - 1] * 0.85, pool = S.pool || [S.ship, ...S.ents]; let dr = 0, ms = 0;
  for (const o of pool) { if (o === e || o.dead || o.disabled || (o === S.ship && S.mode !== 'space') || (o.x - e.x) ** 2 + (o.y - e.y) ** 2 > r * r || !hostile(S, e, o)) continue; if (o.drone) { if (++dr >= 3) return true; } else if (o.shield > o.shieldMax * W.minShield && o.shieldMax > 0) return true; }
  if (S.missiles > 0) for (const s of S.shots) if ((s.kind === 'missile' || s.kind === 'torpedo') && s.target === e && (s.x - e.x) ** 2 + (s.y - e.y) ** 2 < r * r && (s.kind === 'torpedo' || ++ms >= 2)) return true;
  return false;
}

// ---------------------------------------------------------------- weapons: drones
// Drones are ships (S.ents) with e.drone, e.owner and a hull of almost nothing. The flagship's are hers (isMine); a carrier's or a hive's are its side's.
const droneSpec = (L, power, n) => { const p = Math.sqrt(Math.max(L.d.dps, 1.5) * (L.hullMax + L.shieldMax)), k = power / Math.max(1, p); return { dps: Math.max(1.5, k * L.d.dps / n), hull: Math.max(10, k * (L.hullMax + L.shieldMax) / n) }; };
function spawnDrones(S, owner, n, dps, hull) {
  const W = W8.drone; let have = 0; for (const e of S.ents) if (e.drone && !e.dead) have++;
  n = Math.min(n, W.max - have); if (n <= 0) return 0;
  const ours = owner === S.ship || isMine(S, owner);
  for (let i = 0; i < n; i++) {
    const e = makeShip('skiff', ['blaster'], owner.team, S, { hp: hull / 63, dmg: dps / 26.5 }, true);
    e.drone = true; e.role = 'drone'; e.owner = owner; e.gov = owner.gov; e.species = owner.species; e.mine = ours; e.bounty = 0; e.tier = 0; e.slotN = i; e.slotOf = n; e.offered = true; e.hailed = true; e.doc8 = true;
    e.pilot = { agg: 0.9, disc: 1, greed: 0, cow: 0, skill: 0.5, breakAt: 0 }; e.style = 'interceptor'; e.arch = 'drone'; e.quirk = null; e.canBoost = false; e.lead = null; e.wing = []; e.intent = 'screen';
    e.d = { ...e.d, speed: W.speed, accel: W.speed * 1.3, turn: 5 };
    const a = owner.ang + Math.PI + (i - (n - 1) / 2) * 0.45; e.x = owner.x + Math.cos(a) * 40; e.y = owner.y + Math.sin(a) * 40; e.vx = owner.vx + Math.cos(a) * 140; e.vy = owner.vy + Math.sin(a) * 140; e.ang = a;
    if (owner.hostileP) e.hostileP = true; if (owner.truce) e.truce = true;
    S.ents.push(e);
  }
  S.fx.push({ type: 'droneLaunch', e: owner, n, x: owner.x, y: owner.y, point: 'bays' }); emg(S, ours ? 'w-drones-launched' : 'w-swarm'); return n;
}
const droneBay = (S, f) => S.ship.bays.find(b => b.id && OUTFITS[b.id].drones && f(b));
function stowOne(S) { const b = droneBay(S, x => (x.out || 0) > 0); if (b) { b.out--; b.ammo = Math.min(OUTFITS[b.id].ammoMax, (b.ammo || 0) + 1); } }
function stowDrones(S) { S.towed = null; for (const e of S.ents) if (e.drone && e.owner === S.ship && !e.dead) { e.dead = true; e.silent = true; stowOne(S); } for (const b of S.ship.bays) b.out = 0; }
function launchDrones(S) {
  const sh = S.ship, W = W8.drone; let n = 0;
  for (const b of sh.bays) { const o = b.id && OUTFITS[b.id]; if (!o || !o.drones || !(b.ammo > 0)) continue; const k = spawnDrones(S, sh, b.ammo, W.dps[o.mk - 1] * (sh.d.dmgMult || 1) * (1 + ECON.bayLvStat * (b.lvl || 0)), W.hull[o.mk - 1] * (1 + ECON.bayLvStat * (b.lvl || 0))); b.out = (b.out || 0) + k; b.ammo -= k; n += k; }
  return n;
}
function droneLost(S, e, from) {
  if (e.owner === S.ship) { const b = droneBay(S, x => (x.out || 0) > 0); if (b) b.out--; emg(S, 'w-drone-lost', 1); } else if (from && (from === S.ship || isMine(S, from))) emg(S, 'w-drone-killed', 1);
}
function droneAI(S, e, dt) {
  const o = e.owner, W = W8.drone, ai = e.ai; e.burst = 0;
  if (!o || o.dead || o.disabled || o.yielded || o.captured || (o === S.ship ? S.mode !== 'space' : o.ai.leave || o.ai.broken && false)) { e.dead = true; e.silent = !(o && o.dead); if (o && o.dead) S.fx.push({ type: 'explode', x: e.x, y: e.y, size: 20, vx: e.vx, vy: e.vy, target: e }); if (o === S.ship) stowOne(S); return; }
  if (o.truce !== e.truce) e.truce = !!o.truce; if (o.hostileP && !e.hostileP) e.hostileP = true;
  if (S.t < (e.stunT || 0)) { e.thrust = 0; setIntent(S, e, 'stunned'); moveShip(e, dt); return; }
  if (e.recall) { setIntent(S, e, 'recall'); const d = steerTo(e, o.x, o.y, dt, { thru: true }); moveShip(e, dt); if (d < 100) { e.dead = true; e.silent = true; stowOne(S); } return; }
  ai.scanT = (ai.scanT || 0) - dt;
  if (ai.scanT <= 0) {
    ai.scanT = 0.45 + Math.random() * 0.3; ai.msl = null; e.target = null;
    if (S.missiles > 0) for (const s of S.shots) { if ((s.kind !== 'missile' && s.kind !== 'torpedo') || s.life <= 0 || !s.target || (s.droneOn && !s.droneOn.dead && s.droneOn !== e)) continue; if (!(s.target === o || (e.mine && (s.target === S.ship || isMine(S, s.target))))) continue; if ((s.x - o.x) ** 2 + (s.y - o.y) ** 2 > 800 * 800) continue; ai.msl = s; s.droneOn = e; break; }
    if (!ai.msl) { const t = o.target && !o.target.dead && !o.target.disabled && hostile(S, e, o.target) ? o.target : nearestHostile(S, o, W.reach, x => !x.disabled); e.target = t && dist(o, t) < W.reach * 1.25 ? t : null; }
  }
  const m = ai.msl;
  if (m && m.life > 0) {
    setIntent(S, e, 'intercept'); const d = steerTo(e, m.x + m.vx * 0.25, m.y + m.vy * 0.25, dt, { thru: true }); moveShip(e, dt);
    if (d < 75) { if (m.hp > 1) m.hp--; else m.life = 0; S.fx.push({ type: 'blast', x: m.x, y: m.y, color: '#ffd1f0', pd: true, owner: e }); emg(S, e.mine ? 'w-drone-intercept' : 'w-drone-intercept-them', 1); ai.msl = null; if (Math.random() < 0.5) killShip(S, e, null); }
    return;
  }
  const t = e.target;
  if (t && !t.dead && !t.disabled && hostile(S, e, t)) { setIntent(S, e, 'harry'); return fly(S, e, t, dt); }
  setIntent(S, e, 'screen'); const a = S.t * 0.9 + (e.slotN || 0) * TAU / Math.max(1, e.slotOf || 1), r = 120 + SHIPS[o.type].len * 0.5;
  steerTo(e, o.x + Math.cos(a) * r, o.y + Math.sin(a) * r, dt, { stop: 10, tvx: o.vx, tvy: o.vy, max: Math.max(e.d.speed, Math.hypot(o.vx, o.vy) * 1.2) }); moveShip(e, dt);
}

// ---------------------------------------------------------------- every ship, every tick: cold blood, the contact ring, and the gear that fires itself
function gearStep(S, e, dt) {
  if (e.dead || e.disabled || e.drone) return;
  const ship = e === S.ship; if (ship && S.mode !== 'space') return;
  if (e.dBase) { const D = SPECIES_DOCTRINE.lizard, w = 1 - clamp(Math.hypot(e.x, e.y) / SYSTEM_RADIUS, 0, 1), k = D.cold + (D.hot - D.cold) * w; e.warm = k; e.d.speed = e.dBase.speed * k; e.d.accel = e.dBase.accel * k; e.d.turn = e.dBase.turn * k; if (!e.boss && !e.ai.cornered) e.rage = Math.max(1, k); }
  if (e.species === 'jelly' && !ship && e.shield > 0 && S.t > (e.shockT || 0) && S.t > (e.ringT || 0) && !e.truce && !e.yielded) {
    e.ringT = S.t + 0.4; const D = SPECIES_DOCTRINE.jelly, R = SHIPS[e.type].len * 0.5 + D.ring;
    for (const o of S.pool || []) { if (o === e || o.dead || o.species === 'jelly' || (o === S.ship && S.mode !== 'space') || (o.x - e.x) ** 2 + (o.y - e.y) ** 2 > (R + SHIPS[o.type].len * 0.4) ** 2) continue; if (!(hostile(S, e, o) || (o.lastHit === e ? false : e.lastHit === o && S.t - (e.lastHitT ?? -99) < 4))) continue; if (shock(S, e, o, 1)) { emg(S, 'sp-jelly-reflex', 3); break; } }
  }
  if (ship && S.towed) return;
  const lv = e.d.emp || e.emp8 || 0;
  if (lv && S.t > (e.empT || 0) && S.t > (e.empScanT || 0) && !e.holdFire && !e.truce && !e.yielded && !(S.t < (e.ionT || 0) && e.ionSys === 'weapons')) { e.empScanT = S.t + 0.5; if ((!ship || !S.manual || S.auto.gear !== false) && empWanted(S, e, lv)) fireEmp(S, e, lv); }
  if (ship) {
    const sh = e, W = W8;
    if (sh.d.mines) {
      for (const b of sh.bays) { const o = b.id && OUTFITS[b.id]; if (!o || !o.mines) continue; b.cd = (b.cd || 0) - dt; if (b.cd > 0 || !(b.ammo > 0)) continue; b.cd = 0.4;
        let near = null; for (const x of S.ents) { if (x.dead || x.disabled || x.drone || !hostileToPlayer(S, x) || isMine(S, x)) continue; const d = dist(sh, x); if (d > W.mine.layRange) continue; if (S.ap.flee || Math.abs(angDiff(sh.ang, Math.atan2(x.y - sh.y, x.x - sh.x))) > 1.9) { near = x; break; } }
        if (!near) continue; b.ammo--; b.cd = W.mine.layEvery[o.mk - 1]; layMine(S, sh, W.mine.dmg[o.mk - 1] * (sh.d.dmgMult || 1) * (1 + ECON.bayLvStat * (b.lvl || 0)), { slot: b.slot }); }
    }
    if (sh.d.drones && S.t > (sh.droneScanT || 0)) {
      sh.droneScanT = S.t + 0.5; let hot = false, out = false;
      for (const x of S.ents) { if (x.dead) continue; if (x.drone && x.owner === sh) { out = true; continue; } if (!hot && !x.disabled && !x.drone && hostileToPlayer(S, x) && !isMine(S, x) && dist(sh, x) < 1300) hot = true; }
      if (hot) { sh.droneQuietT = S.t; if (out) { for (const x of S.ents) if (x.drone && x.owner === sh) x.recall = false; } if (sh.bays.some(b => b.id && OUTFITS[b.id].drones && b.ammo > 0)) launchDrones(S); }
      else if (out && S.t - (sh.droneQuietT || 0) > W.drone.recall) for (const x of S.ents) if (x.drone && x.owner === sh) x.recall = true;
    }
    return;
  }
  // NPC gear: a carrier's drones go out when it closes; a crew running with mines aboard drops them behind it
  if (e.carrier && e.target && !e.target.dead && hostile(S, e, e.target) && dist(e, e.target) < 1100 && !e.truce) { const n = e.carrier, sp = droneSpec(e, W8.drone.carrierPower * Math.sqrt(Math.max(e.d.dps, 1.5) * (e.hullMax + e.shieldMax)) / (1 - W8.drone.carrierPower), n); e.carrier = 0; const k = spawnDrones(S, e, n, sp.dps, sp.hull); if (k) S.fx.push({ type: 'swarm', e, n: k, x: e.x, y: e.y }); }
  if (e.mineN > 0 && S.t > (e.mineT || 0) && (e.ai.broken || e.ai.haul || e.intent === 'breakoff' || e.intent === 'run' || e.intent === 'kite')) {
    e.mineT = S.t + 0.5; const th = nearestHostile(S, e, W8.mine.layRange, x => !x.drone);
    if (th && Math.abs(angDiff(e.ang, Math.atan2(th.y - e.y, th.x - e.x))) > 1.7) { e.mineN--; e.mineT = S.t + 2.2; layMine(S, e, e.d.dps * W8.mine.npcSecs); }
  }
}
// In port: a yard puts back the plate the salvagers cut away (upkeep, like any repair).
function dock8(S, pl) {
  const sh = S.ship; for (const b of sh.bays) b.out = 0;
  if (!sh.plate) return;
  const cost = Math.round(stageRate(S) * COMBAT.plateSecs * sh.plate / SPECIES_DOCTRINE.crust.plate), home = !!S.home && pl.id === S.home.planet;
  if (!home && (!maySpend(S, 'upkeep') || S.credits < cost)) { if (!maySpend(S, 'upkeep')) declineNote(S, 'plate', `have the hull plate replaced at ${pl.name}`, 'your Spending order is "Nothing"'); return; }
  if (!home) { earn(S, -cost, 'repair'); } sh.plate = 0; refreshShip(sh, S); sh.hull = sh.hullMax; S._up = null;
  logMsg(S, `New hull plate fitted at ${pl.name}${home ? '' : ': ' + fmt(cost)}.`, 'buy'); S.fx.push({ type: 'plateFitted', planet: pl.id, cost: home ? 0 : cost });
}
// Arriving in a system: nothing of ours is left flying, the mines here are this system's, and a nest that has something in it shows.
function enter8(S) {
  S.packDue = null; S.towed = null; S.betrayQ = null; S.tauntQ = null; S.deadSpace = null; for (const b of S.ship.bays) { if (b.out) { b.ammo = Math.min(OUTFITS[b.id] ? OUTFITS[b.id].ammoMax || 0 : 0, (b.ammo || 0) + b.out); b.out = 0; } }
  seedMines(S); const n = sysOf(S).nest; if (n && (n.hulks || n.hoard)) S.fx.push({ type: 'nest', sys: n.sys, x: n.x, y: n.y, hulks: n.hulks, hoard: n.hoard });
}

// ================================================================ round ten: progression (docs/PROGRESSION.md, built as recorded there)
// The Armoury (S.armoury: proof, open marks, threats met), the goal queue (S.goals: what the captain has Teller buy toward), the store's one starred
// item (S.saving), yard work (ship.yard), the Captain's Book (S.book; Legacy ink in S.legacy.ink), haggle moods (S.haggle.mood, pl.press),
// the card budget (S.cards), Standing Counsel (S.counsel, S.retired) and Teller's ledger (S.ledger).
const BKN = BOOK.nodes;
// A Book node is owned when it was learned this galaxy or inked with Legacy Stars.
export function hasNode(S, id) { return !!(S && ((S.book && S.book.spent && S.book.spent[id]) || (S.legacy && S.legacy.ink && S.legacy.ink[id]))); }
const nodeK = (S, id, dflt = 1) => (hasNode(S, id) ? (BKN[id].k ?? dflt) : dflt);
const mountIx = m => MOUNTS.indexOf(m || 'S');
export const hullMount = type => (SHIPS[type] && SHIPS[type].mount) || null;
const MOUNT_HULLS = m => PLAYER_SHIPS.filter(k => SHIPS[k].mount === m).map(k => SHIPS[k].name.split(' ')[0]).join(', ');
const FIXED_FAM = { blaster: 'blaster', heavyblast: 'heavy', ion: 'ion', beam: 'beam', missile: 'missile', plasma: 'plasma', nova: 'nova', fedrail: 'rail' };
const famOf = id => (OUTFITS[id] && OUTFITS[id].family) || FIXED_FAM[id] || null;
const famItem = (fam, mk) => { const A = ARMOURY[fam]; return A ? `${A.kind === 'turret' ? 'turret' : 'bay'}_${fam}_${mk}` : null; };
const govWord = g => (GOVS[g] ? GOVS[g].short : g);
const theGov = g => (g === 'aur' ? 'the Aurelians' : `the ${govWord(g)}`);
const bandName = n => (n >= 50 ? 'Honoured' : n >= 25 ? 'Trusted' : 'Known');
const aAn = w => (/^[AEIO]/i.test(w || '') ? 'an' : 'a');

// ---------------------------------------------------------------- the Armoury
function armState(S) { return S.armoury || (S.armoury = { proof: {}, open: {}, threats: {}, t0: S.t }); }
// The highest mark of a family the captain may buy, worked out now (0 = none): its parent's Mk II, its nation for a signature, then proof or standing.
function armLive(S, fam, depth = 0) {
  const A = ARMOURY[fam]; if (!A) return 3; const st = armState(S), R = ARMOURY_RULE;
  if (depth > 6) return st.open[fam] || 0;
  if (A.needs && Math.max(st.open[A.needs] || 0, armLive(S, A.needs, depth + 1)) < 2) return st.open[fam] || 0;
  if (A.sig && !((S.rep[A.sig] ?? 0) >= R.sigRep || (S.perks && S.perks[A.sig]))) return st.open[fam] || 0;
  const p = st.proof[fam] || 0, r = S.rep[A.maker] ?? 0;
  let mk = 1; if (p >= R.proof[1] || r >= R.rep[1]) { mk = 2; if (p >= R.proof[2] || r >= R.rep[2]) mk = 3; }
  return Math.max(mk, st.open[fam] || 0);
}
// what the store, the shops and Teller read: the marks opened so far (kept for the galaxy once opened)
const armMk = (S, fam) => (ARMOURY[fam] ? (armState(S).open[fam] || 0) : 3);
export function armOk(S, id) { const o = OUTFITS[id]; if (!o || !o.bay || !ARMOURY[o.family]) return true; return armMk(S, o.family) >= (o.mk || 1); }
// Proof: kills by the family of the killing shot (fixed guns count for their family), module deeds, minutes fitted for the support modules.
function armProof(S, fam, n = 1) { if (!fam || !ARMOURY[fam]) return; const st = armState(S); st.proof[fam] = (st.proof[fam] || 0) + n * nodeK(S, 'provingGround', 1); }
function armKill(S, tgt, from) {
  if (!tgt || tgt === S.ship) return;
  if (from === S.ship) { const w = tgt.lastW; armProof(S, famOf(w)); }
  else if (from && from.drone && from.owner === S.ship) { const b = S.ship.bays.find(x => x.id && OUTFITS[x.id].drones); armProof(S, b ? OUTFITS[b.id].family : 'drones'); }
}
// Every five seconds: newly opened marks (fx unlock, a log line, a badge for the UI), threats met, minutes fitted.
function armTick(S, dt) {
  const st = armState(S);
  for (const fam of Object.keys(ARMOURY)) {
    const was = st.open[fam] || 0, now = armLive(S, fam);
    if (now > was) {
      st.open[fam] = now;
      if (S.t > 1 && !S.loading) {
        const A = ARMOURY[fam], p = st.proof[fam] || 0, by = now === 1 ? (A.sig ? 'standing' : 'parent') : p >= ARMOURY_RULE.proof[now - 1] ? 'proof' : 'standing';
        const name = (OUTFITS[famItem(fam, now)] || {}).name || A.name;
        st.fresh = st.fresh || {}; st.fresh[fam] = S.t;
        S.fx.push({ type: 'unlock', family: fam, familyName: A.name, mk: now, by, name, id: famItem(fam, now) }); // (name already carries the mark: 'Heavy Turret Mk II'; familyName does not)
        armSuggestFx(S, fam);
        logMsg(S, by === 'proof' ? `Unlocked by kills: ${name}.` : by === 'parent' ? `The Armoury unlocks the ${A.name}: Mk I is on sale at shipyards with the tech.` : `${GOVS[A.maker] ? GOVS[A.maker].name : 'A nation'} now sells you the ${name}.`, 'buy');
      }
    }
  }
  // support modules prove themselves by being carried: a minute fitted is one point
  st.fitT = (st.fitT || 0) + dt;
  if (st.fitT >= 60) { st.fitT -= 60; if (S.mode === 'space' || S.mode === 'docked') for (const b of S.ship.bays) if (b.id && OUTFITS[b.id].line === 'support') armProof(S, OUTFITS[b.id].family, 1 / nodeK(S, 'provingGround', 1)); }
  // threats met: a hostile pirate of a class within reach, once a ship (S.armoury.threats[cls] = [t, ...] over the last hour)
  if (S.mode === 'space') for (const e of S.ents) if (e.cls && !e._met && !e.dead && e.team === 'pirate' && hostileToPlayer(S, e) && dist(e, S.ship) < 2600) { e._met = 1; (st.threats[e.cls] || (st.threats[e.cls] = [])).push(S.t); }
  for (const k in st.threats) st.threats[k] = st.threats[k].filter(t => S.t - t < 3600);
}
const metRecent = (S, cls, secs = 1800) => ((armState(S).threats[cls] || []).filter(t => S.t - t < secs)).length;
// The classes met at least `n` times lately that nothing fitted answers: [{ cls, n, name }]
function openThreats(S, n = 3) {
  const fitted = new Set(S.ship.bays.filter(b => b.id).map(b => OUTFITS[b.id].family)); for (const k of S.ship.d.weapons) fitted.add(famOf(k));
  return Object.keys(COVER).map(cls => ({ cls, n: metRecent(S, cls), name: (PIRATE_CLASS[cls] && PIRATE_CLASS[cls].short) || cls })).filter(x => x.n >= n && !COVER[x.cls].some(f => fitted.has(f)));
}
const answers = (S, id, n = 3) => { const f = famOf(id); return f ? openThreats(S, n).filter(t => COVER[t.cls].includes(f)) : []; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// The tree for the interface: one row a family, three marks each, with the exact words of what opens a locked one.
function armouryInfo(S) {
  const st = armState(S), sh = S.ship, hm = hullMount(sh.type), R = ARMOURY_RULE;
  const fitted = {}; for (const b of sh.bays) if (b.id) { const o = OUTFITS[b.id]; fitted[o.family] = Math.max(fitted[o.family] || 0, o.mk); }
  return Object.entries(ARMOURY).map(([fam, A]) => {
    const open = armMk(S, fam), p = Math.floor(st.proof[fam] || 0), r = Math.round(S.rep[A.maker] ?? 0), proofWord = A.kind === 'turret' ? `kills with ${A.name.replace(/ Turret| Tube/, '')} fittings` : A.line === 'support' ? `minutes with a ${A.name} fitted` : `${A.name} deeds (${fam === 'emp' ? 'shields stripped' : fam === 'mines' ? 'mine hits' : 'drone kills'})`;
    const marks = [1, 2, 3].map(mk => {
      const id = famItem(fam, mk), o = OUTFITS[id] || {}, isOpen = open >= mk, progress = [];
      let lock = null;
      if (!isOpen) {
        if (mk === 1 && A.needs && armMk(S, A.needs) < 2) { lock = `Unlocks with ${ARMOURY[A.needs].name} Mk II`; progress.push({ what: `${ARMOURY[A.needs].name} Mk II`, have: 0, need: 1 }); }
        else if (A.sig && !((S.rep[A.sig] ?? 0) >= R.sigRep || (S.perks && S.perks[A.sig]))) { lock = `Honoured standing with the ${GOVS[A.sig].short} (you: ${Math.round(S.rep[A.sig] ?? 0)} / ${R.sigRep}), or finish their job chain`; progress.push({ what: `${GOVS[A.sig].short} standing`, have: Math.round(S.rep[A.sig] ?? 0), need: R.sigRep }); }
        else { const need = R.proof[mk - 1], rn = R.rep[mk - 1]; lock = `Mk ${['I', 'II', 'III'][mk - 1]} · unlocks at ${Math.min(p, need)} / ${need} ${proofWord}, or ${bandName(rn)} standing with the ${GOVS[A.maker].short} (you: ${r} / ${rn})`;
          progress.push({ what: proofWord, have: Math.min(p, need), need }, { what: `${GOVS[A.maker].short} standing`, have: r, need: rn }); }
      } else if (mountIx(A.mount) > mountIx(hm)) lock = `Needs a ${{ S: 'Small', M: 'Medium', H: 'Heavy', C: 'Capital' }[A.mount]} mount (${MOUNT_HULLS(A.mount)})`;
      return { mk, id, open: isOpen, owned: (fitted[fam] || 0) >= mk, cost: o.cost || 0, dps: o.kind === 'turret' ? +(o.dmg / o.reload).toFixed(1) : null, lock, progress, fresh: !!(st.fresh && st.fresh[fam] && S.t - st.fresh[fam] < 600 && open === mk) };
    });
    return { family: fam, name: A.name, kind: A.kind, line: A.line, mount: A.mount, maker: A.maker, makerName: GOVS[A.maker] ? GOVS[A.maker].short : A.maker, sig: A.sig, counters: A.counters.slice(), counterNames: A.counters.map(c => (PIRATE_CLASS[c] && (PIRATE_CLASS[c].short || PIRATE_CLASS[c].name)) || c), desc: A.desc, needs: A.needs, open, proof: p, marks, fits: mountIx(A.mount) <= mountIx(hm) };
  });
}

// ---------------------------------------------------------------- yard work (replaces numbered refits and bay levels)
const yardSlots = type => YARD.slots[type] ?? 0;
const yardCost = (S, type, id) => Math.round(hullPrice(S, type) * YARD.price * YARD.mkCost[((YARDWORK[id] || {}).mk || 1) - 1]);
// The stock fit a yard gives a new hull at no charge (§4.1): Mk I of the families the captain has open that her mount takes, in up to half her bays,
// worth at most YARD.fit of her price; and one module of the order's taste if that leaves room.
function yardFitList(S, type, kept) {
  const slots = SHIPS[type].turrets || 1, hm = hullMount(type), list = kept.slice(); let budget = Math.max(YARD.fitMin, SHIPS[type].cost * YARD.fit), added = [];
  const bayN = () => list.filter(k => OUTFITS[k] && OUTFITS[k].bay).length, turN = () => list.filter(k => OUTFITS[k] && OUTFITS[k].bay === 'turret').length;
  const fams = ['nova', 'plasma', 'heavy', 'blaster'].filter(f => mountIx(ARMOURY[f].mount) <= mountIx(hm) && armMk(S, f) >= 1);
  while (turN() < Math.ceil(slots / 2) && bayN() < slots) { const f = fams.find(x => OUTFITS[famItem(x, 1)].cost <= budget); if (!f) break; const id = famItem(f, 1); list.push(id); added.push(id); budget -= OUTFITS[id].cost; }
  const mod = { trader: 'bay_cargo_1', explorer: 'bay_scanner_1', hunter: 'bay_shield_1' }[S.policy] || 'bay_cargo_1';
  if (bayN() < slots && OUTFITS[mod].cost <= budget) { list.push(mod); added.push(mod); }
  if (!list.some(k => OUTFITS[k] && (OUTFITS[k].kind === 'turret' || OUTFITS[k].kind === 'weapon')) && bayN() < slots) { list.push('turret_blaster_1'); added.push('turret_blaster_1'); }
  return added;
}
function applyYardFit(S, sh) {
  const add = yardFitList(S, sh.type, sh.outfits); if (!add.length) return [];
  for (const k of add) sh.outfits.push(k); refreshShip(sh, S, false); for (const b of sh.bays) if (b.id && OUTFITS[b.id].ammoMax && !b.ammo) b.ammo = OUTFITS[b.id].ammoMax;
  return add;
}
function buyYardWork(S, id) {
  const W = YARDWORK[id], sh = S.ship; if (!W) return false; const y = sh.yard || (sh.yard = []), cost = yardCost(S, sh.type, id);
  const was = yardPrev(sh, id); // round fourteen: a Mk II or III replaces the work below it, in the same slot
  if (y.includes(id) || S.credits < cost || (W.mk > 1 ? was < 0 || !yardMkOk(sh.type, W.mk) : y.length >= yardSlots(sh.type))) return false;
  spend(S, cost); rebate(S, cost, { refit: true }); if (W.mk > 1) y[was] = id; else y.push(id); refreshShip(sh, S); S.stats.buys = (S.stats.buys || 0) + 1; S.stats.yardWork = (S.stats.yardWork || 0) + 1;
  S.fx.push({ type: 'purchase', what: 'yard', id }); dockNote(S, 'purchases', { kind: 'yard', id, name: W.name, cost }); logMsg(S, `Shipyard upgrade to the ${SHIPS[sh.type].name}: ${W.name} (${W.desc}).`, 'buy'); return true;
}

// ---------------------------------------------------------------- names
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
// A name for a new flagship that no ship of ours already has (flagship, hangar, fleet).
function freshName(S, salt) {
  const taken = new Set([S.shipName, ...(S.hangar || []).map(r => r.name), ...(S.fleet || []).map(r => r.name)].filter(Boolean));
  for (let i = 0; i < 48; i++) { const g = i < 24 ? 'none' : LAW_GOVS[i % LAW_GOVS.length]; const n = safe(() => LORE.shipName(g, LORE.rngFrom(hash2(S.seed, salt + i * 7919)))); if (n && !taken.has(n)) return n; }
  const base = S.shipName || 'Wayfarer'; let k = 2; while (taken.has(`${base} ${ROMAN[k] || k}`)) k++; return `${base} ${ROMAN[k] || k}`;
}

// ---------------------------------------------------------------- the goal queue (the owner's rule: Teller buys toward what the captain picks, in order)
// S.goals = [{ id, key, kind: 'hull' | 'arm' | 'book' | 'yard', name, set, by, opts }]. Keys: hull:<ship>, arm:<family>:<mk>, book:<node>, yard:<work>.
// Under default orders Teller spends only on upkeep and the first goal; with no goal it saves.
function goalParse(key) {
  const [kind, a, b] = String(key || '').split(':');
  if (kind === 'hull' && SHIPS[a] && SHIPS[a].role === 'player') return { kind, id: a, name: SHIPS[a].name };
  if (kind === 'arm' && ARMOURY[a] && [1, 2, 3].includes(+b)) return { kind, id: a, mk: +b, name: (OUTFITS[famItem(a, +b)] || {}).name || ARMOURY[a].name };
  if (kind === 'book' && BKN[a]) return { kind, id: a, name: BKN[a].name };
  if (kind === 'yard' && YARDWORK[a]) return { kind, id: a, name: YARDWORK[a].name };
  if (kind === 'ladder') return { kind, id: 'ladder', name: GOALS.ladderName }; // round eleven: the standing goal "Keep climbing", never done
  return null;
}
const goalDoneNow = (S, P) => {
  if (P.kind === 'hull') return hullRank(S.ship.type) >= hullRank(P.id) && (S.ship.type === P.id || SHIPS[S.ship.type].cost >= SHIPS[P.id].cost);
  if (P.kind === 'arm') return S.ship.bays.some(b => b.id && OUTFITS[b.id].family === P.id && OUTFITS[b.id].mk >= P.mk);
  if (P.kind === 'book') return hasNode(S, P.id);
  if (P.kind === 'yard') return (S.ship.yard || []).includes(P.id);
  return false;
};
// Where a bay item should go: an empty bay first, else the weakest fitting of the same kind (turret for a turret) that is not itself better.
function goalSlot(S, id) {
  const o = OUTFITS[id], sh = S.ship; const empty = sh.bays.find(b => !b.id); if (empty) return { slot: empty.slot, swap: null };
  const same = sh.bays.filter(b => b.id && OUTFITS[b.id].bay === o.bay && b.id !== id).sort((a, b) => OUTFITS[a.id].cost - OUTFITS[b.id].cost);
  const pick = same.find(b => OUTFITS[b.id].family === o.family) || same[0] || sh.bays.filter(b => b.id).sort((a, b) => OUTFITS[a.id].cost - OUTFITS[b.id].cost)[0];
  return pick ? { slot: pick.slot, swap: pick.id } : null;
}
const hullNeed = (S, k) => hullDeal(S, k).need;
const ladder = S => (HULL_PATH[S.policy] || HULL_PATH.trader);
// The step Teller is on for a goal: { kind: 'buy' | 'earn' | 'blocked', key, name, why, cost?, buy?: {kind, id, slot, swap}, have?, need?, p }
function goalStep(S, P, depth = 0) {
  if (depth > 5) return { kind: 'blocked', key: 'loop', name: P.name, why: 'Too many steps to plan', p: 0 };
  if (P.kind === 'ladder') return ladderStep(S, depth);
  if (P.kind === 'hull') {
    const k = P.id, rank = hullRank(S.ship.type), need = hullNeed(S, k);
    if (hullLicence(S, k)) { const R = rankState(S), need2 = rankNeed(S, RANK.hulls[k]); return { kind: 'earn', key: 'rank:' + RANK.hulls[k], name: `Captain rank ${RANK.hulls[k]}`, why: `The ${SHIPS[k].name} needs a captain's licence: ${hullLicence(S, k)}. ${S.credits >= need ? 'The credits are in hand' : `Saving ${fmt(need)} meanwhile`}`, have: Math.floor(R.xp), need: need2, p: clamp(R.xp / Math.max(1, need2), 0, 1), cost: need }; }
    if (k === 'leviathan' && levAur(S)) { const have = Math.round(S.rep.aur ?? 0); return { kind: 'earn', key: 'rep:aur', gov: 'aur', name: 'Aurelian standing', why: `The Leviathan is sold only to those the Aurelians know (Known: you ${have} / ${GOALS.leviathanRep}); ${S.credits >= need ? 'the credits are in hand' : `and ${fmt(need)} saved`}`, have, need: GOALS.leviathanRep, p: clamp(have / GOALS.leviathanRep, 0, 1), cost: need }; }
    if (S.credits >= need || !GOALS.stones) return { kind: 'buy', key: 'hull:' + k, name: SHIPS[k].name, why: S.credits >= need ? 'You can afford it' : 'Saving credits', cost: need, buy: { kind: 'hull', id: k }, p: clamp(S.credits / need, 0, 1) };
    const stone = ladder(S).find(x => hullRank(x) > rank && hullRank(x) < hullRank(k) && SHIPS[x].cost > SHIPS[S.ship.type].cost);
    if (stone) { const ns = hullNeed(S, stone); return { kind: 'buy', key: 'hull:' + stone, name: SHIPS[stone].name, why: `A step on the way to the ${SHIPS[k].name}: she earns more, and her trade-in pays toward the next`, cost: ns, buy: { kind: 'hull', id: stone }, p: clamp(S.credits / ns, 0, 1) }; }
    return { kind: 'buy', key: 'hull:' + k, name: SHIPS[k].name, why: 'Saving credits', cost: need, buy: { kind: 'hull', id: k }, p: clamp(S.credits / need, 0, 1) };
  }
  if (P.kind === 'arm') {
    const A = ARMOURY[P.id], hm = hullMount(S.ship.type);
    if (mountIx(A.mount) > mountIx(hm)) { const h = ladder(S).find(x => mountIx(SHIPS[x].mount) >= mountIx(A.mount)) || PLAYER_SHIPS.find(x => mountIx(SHIPS[x].mount) >= mountIx(A.mount)); const s = goalStep(S, goalParse('hull:' + h), depth + 1); return { ...s, why: `${A.name} needs a ${{ M: 'Medium', H: 'Heavy', C: 'Capital' }[A.mount]} mount: the ${SHIPS[h].name}. ${s.why}` }; }
    if (A.needs && armMk(S, A.needs) < 2) { const s = goalStep(S, goalParse(`arm:${A.needs}:2`), depth + 1); return { ...s, why: `${A.name} opens with ${ARMOURY[A.needs].name} Mk II. ${s.why}` }; }
    if (A.sig && !((S.rep[A.sig] ?? 0) >= ARMOURY_RULE.sigRep || (S.perks && S.perks[A.sig]))) { const have = Math.round(S.rep[A.sig] ?? 0); return { kind: 'earn', key: 'rep:' + A.sig, gov: A.sig, name: `${GOVS[A.sig].short} standing`, why: `${A.name} needs Honoured standing with the ${GOVS[A.sig].short}: work for ${theGov(A.sig)}`, have, need: ARMOURY_RULE.sigRep, p: clamp(have / ARMOURY_RULE.sigRep, 0, 1) }; }
    const open = armMk(S, P.id);
    if (open < P.mk) {
      const mk = open + 1, st = armState(S), p = Math.floor(st.proof[P.id] || 0), need = ARMOURY_RULE.proof[mk - 1], r = Math.round(S.rep[A.maker] ?? 0), rn = ARMOURY_RULE.rep[mk - 1];
      const carried = S.ship.bays.some(b => b.id && OUTFITS[b.id].family === P.id) || S.ship.d.weapons.some(k => famOf(k) === P.id);
      const closed = closedTo(S, A.maker) || r <= -25;
      if (!carried && open >= 1 && (closed || p / need >= r / rn || A.kind === 'turret')) { const s = goalStep(S, goalParse(`arm:${P.id}:${open}`), depth + 1); return { ...s, why: `Fit it to prove it: ${A.name} Mk ${ROMAN[mk]} opens at ${need} ${A.kind === 'turret' ? 'kills with it' : 'uses'}, or ${GOVS[A.maker].short} ${bandName(rn)}. ${s.why}` }; }
      if (!closed && r / rn > p / need) return { kind: 'earn', key: 'rep:' + A.maker, gov: A.maker, name: `${GOVS[A.maker].short} standing`, why: `${A.name} Mk ${ROMAN[mk]}: ${GOVS[A.maker].short} ${bandName(rn)} opens it (you: ${r} / ${rn}); trading at their ports and taking their jobs`, have: r, need: rn, p: clamp(r / rn, 0, 1) };
      return { kind: 'earn', key: 'proof:' + P.id, fam: P.id, name: `Unlock: ${A.name}`, why: `${A.name} Mk ${ROMAN[mk]}: unlocks at ${need} (you: ${p}); fight with it fitted`, have: p, need, p: clamp(p / need, 0, 1) };
    }
    const id = famItem(P.id, P.mk), cost = OUTFITS[id].cost, slot = goalSlot(S, id);
    if (!slot) return { kind: 'blocked', key: 'bay', name: OUTFITS[id].name, why: 'No bay to put it in', p: 0 };
    return { kind: 'buy', key: `bay:${slot.slot}:${id}`, name: OUTFITS[id].name, why: S.credits >= cost ? 'You can afford it' : 'Saving credits', cost, buy: { kind: 'bay', id, slot: slot.slot, swap: slot.swap }, p: clamp(S.credits / cost, 0, 1) };
  }
  if (P.kind === 'book') {
    const N = BKN[P.id], B = bookState(S), why = bookLock(S, P.id);
    if (why && why.parent) { const s = goalStep(S, goalParse('book:' + why.parent), depth + 1); return { ...s, why: `${N.name} needs ${BKN[why.parent].name} first. ${s.why}` }; }
    if (why && why.block) return { kind: 'blocked', key: 'book', name: N.name, why: why.block, p: 0 };
    const cost = BOOK.cost[N.tier];
    if (B.marks < cost) return { kind: 'earn', key: 'marks', name: 'Skill points', why: `${N.name} costs ${plural(cost, 'skill point')}: you earn them from captain's rank, the story, new standing and charting the galaxy`, have: B.marks, need: cost, p: clamp(B.marks / cost, 0, 1) };
    return { kind: 'buy', key: 'book:' + P.id, name: N.name, why: 'You have the skill points', cost: 0, buy: { kind: 'book', id: P.id }, p: 1 };
  }
  if (P.kind === 'yard') {
    const sh = S.ship, cost = yardCost(S, sh.type, P.id);
    if (YARDWORK[P.id].mk > 1 ? yardPrev(sh, P.id) < 0 || !yardMkOk(sh.type, YARDWORK[P.id].mk) : (sh.yard || []).length >= yardSlots(sh.type)) return { kind: 'blocked', key: 'yard', name: YARDWORK[P.id].name, why: YARDWORK[P.id].mk > 1 ? `The ${SHIPS[sh.type].name} cannot take that level of shipyard upgrade` : `The ${SHIPS[sh.type].name} has no shipyard upgrade slot free`, p: 0 };
    return { kind: 'buy', key: 'yard:' + P.id, name: YARDWORK[P.id].name, why: S.credits >= cost ? 'You can afford it' : 'Saving credits', cost, buy: { kind: 'yard', id: P.id }, p: clamp(S.credits / cost, 0, 1) };
  }
  return { kind: 'blocked', key: '?', name: '?', why: 'Unknown goal', p: 0 };
}
// What the whole goal still costs in credits (the step in hand and the goal itself), for the bar and the ETA.
function goalCost(S, P, step) {
  if (P.kind === 'hull') return hullNeed(S, P.id);
  if (P.kind === 'arm') { const id = famItem(P.id, P.mk); let c = OUTFITS[id].cost; if (step && step.cost && step.key !== `bay:${(step.buy || {}).slot}:${id}`) c += step.cost; return c; }
  if (P.kind === 'yard') return yardCost(S, S.ship.type, P.id);
  return step && step.cost || 0;
}
const incomeRate = S => Math.max(S.income.rate || 0, stageRate(S) * 0.5, 1);
function goalRow(S, g, i) {
  const P = goalParse(g.key); if (!P) return null;
  if (g.done) return { id: g.id, key: g.key, kind: P.kind, name: P.name, cost: 0, p: 1, eta: 0, state: 'done', step: null, lock: null };
  const step = goalStep(S, P), cost = goalCost(S, P, step), need = P.kind === 'book' ? BOOK.cost[BKN[P.id].tier] : 0, p = P.kind === 'book' ? clamp(bookState(S).marks / need, 0, 1) : step.kind === 'earn' ? step.p : clamp(S.credits / Math.max(1, cost), 0, 1); // (a Book goal: Marks held against Marks needed)
  let eta = null;
  if (step.kind === 'buy') eta = Math.max(0, cost - S.credits) / incomeRate(S);
  else if (step.kind === 'earn' && step.key.startsWith('proof:')) { const st = armState(S), rate = S.stats.kills / Math.max(600, S.t - (st.t0 || 0)); eta = rate > 0 ? Math.max(0, step.need - step.have) / rate : null; }
  let gates = {}; const hk = P.kind === 'hull' ? P.id : P.kind === 'ladder' ? nextHull(S) : null; if (hk) { const R = rankState(S), r = RANK.hulls[hk], need0 = hullNeed(S, hk), xpNeed = r ? rankNeed(S, r) : 0, xpRate = Math.max(R.xp / Math.max(600, S.t - ((S.armoury && S.armoury.t0) || 0)), incomeRate(S) / Math.max(1, stageRate(S)) * 0.8);
    gates = { purseP: clamp(S.credits / Math.max(1, need0), 0, 1), purseEta: Math.round(Math.max(0, need0 - S.credits) / incomeRate(S)), licenceP: r ? clamp(R.xp / Math.max(1, xpNeed), 0, 1) : 1, licenceEta: !r || R.n >= r ? 0 : xpRate > 0 ? Math.round(Math.max(0, xpNeed - R.xp) / xpRate) : null, licenceRank: r || 0 }; } // (R4-12: which gate an ETA is for)
  if (P.kind === 'ladder') { gates.ladder = { next: hk, nextName: hk ? SHIPS[hk].name : null, doing: step.ladder || null }; gates.standing = true; }
  return { ...gates, id: g.id, key: g.key, kind: P.kind, name: P.name, cost, p, eta: eta == null ? null : Math.round(eta), marks: P.kind === 'book' ? { have: bookState(S).marks, need } : null, state: i === 0 ? (step.kind === 'blocked' ? 'blocked' : 'active') : 'queued', step: { key: step.key, kind: step.kind, name: step.name, why: step.why, p: step.p, cost: step.cost || 0, have: step.have, need: step.need }, lock: step.kind === 'blocked' ? step.why : null, by: g.by, set: g.set };
}
function goalsInfo(S) { const live = (S.goals || []).filter(g => !g.done); return [...live.map((g, i) => goalRow(S, g, i)), ...(S.goals || []).filter(g => g.done).map(g => goalRow(S, g, -1))].filter(Boolean); }
function addGoal(S, key, opts = {}) {
  if (key && typeof key === 'object') key = key.key || [key.kind, key.id, key.mk].filter(x => x != null).join(':'); // (also { kind: 'hull', id } or { kind: 'arm', id, mk })
  const P = goalParse(key); if (!P) return false; const G = S.goals || (S.goals = []);
  if (G.some(g => g.key === key && !g.done) || G.filter(g => !g.done).length >= GOALS.max || goalDoneNow(S, P)) return false;
  if (P.kind === 'book') { const L = bookLock(S, P.id); if (L && L.block && !L.parent) return false; }
  const g = { id: UID++, key, kind: P.kind, name: P.name, set: S.t, by: opts.by || 'captain', opts: { keep: !!opts.keep } }; G.push(g);
  S.fx.push({ type: 'goalAdded', id: g.id, key, name: P.name }); goalTick(S, true); return g.id;
}
function removeGoal(S, id) { const G = S.goals || []; const g = G.find(x => x.id === id || String(x.id) === String(id)); if (!g) return false; S.goals = G.filter(x => x !== g);
  for (const o of (S.orders || []).slice()) if (o.goal === g.id) cancelOrder(S, o.key); goalTick(S, true); return true; }
function moveGoal(S, id, dir) {
  const G = (S.goals || []).filter(g => !g.done), i = G.findIndex(x => x.id === id || String(x.id) === String(id)), j = i + (dir < 0 ? -1 : 1); if (i < 0 || j < 0 || j >= G.length) return false;
  [G[i], G[j]] = [G[j], G[i]]; S.goals = [...G, ...(S.goals || []).filter(g => g.done)]; S.goalStepKey = null; goalTick(S, true); return true;
}
// The goal a first-run card offers (UI): the next hull on the ladder; in the last hull, the next mark of the family she carries most of.
function suggestOne(S) {
  const n = nextHull(S); if (n) { const m = hullMount(n), up = mountIx(m) > mountIx(hullMount(S.ship.type));
    return { key: 'hull:' + n, name: SHIPS[n].name, why: `${SHIPS[n].turrets} bays, ${SHIPS[n].cargo} t of hold${up ? `, and a ${{ M: 'Medium', H: 'Heavy', C: 'Capital' }[m]} mount for bigger guns` : ''}. About ${fmtMin(Math.max(0, hullNeed(S, n) - S.credits) / incomeRate(S))} at today's income.`, cost: hullNeed(S, n) }; }
  const fams = {}; for (const b of S.ship.bays) if (b.id && OUTFITS[b.id].bay === 'turret') fams[OUTFITS[b.id].family] = Math.max(fams[OUTFITS[b.id].family] || 0, OUTFITS[b.id].mk);
  const f = Object.entries(fams).sort((a, b) => a[1] - b[1]).find(([, mk]) => mk < 3); if (f) return { key: `arm:${f[0]}:${f[1] + 1}`, name: OUTFITS[famItem(f[0], f[1] + 1)].name, why: 'The next mark of the gun she carries.', cost: OUTFITS[famItem(f[0], f[1] + 1)].cost };
  const hm = hullMount(S.ship.type), nf = Object.keys(ARMOURY).filter(x => ARMOURY[x].kind === 'turret' && ARMOURY[x].mount === hm && !fams[x]).sort((a, b) => OUTFITS[famItem(b, 1)].cost - OUTFITS[famItem(a, 1)].cost)[0];
  if (nf) { const mk = Math.max(1, Math.min(3, armMk(S, nf))); return { key: `arm:${nf}:${mk}`, name: OUTFITS[famItem(nf, mk)].name, why: `A gun for her ${hm} mount she does not carry yet.`, cost: OUTFITS[famItem(nf, mk)].cost }; }
  const y = Object.keys(YARDWORK).find(id => !YARDWORK[id].mk && !(S.ship.yard || []).includes(id)); if (y && (S.ship.yard || []).length < yardSlots(S.ship.type)) return { key: 'yard:' + y, name: YARDWORK[y].name, why: YARDWORK[y].desc, cost: yardCost(S, S.ship.type, y) };
  { const have = {}; for (const b of S.ship.bays) if (b.id) have[OUTFITS[b.id].family] = Math.max(have[OUTFITS[b.id].family] || 0, OUTFITS[b.id].mk); const f = Object.keys(ARMOURY).filter(x => mountIx(ARMOURY[x].mount) <= mountIx(hm) && (have[x] || 0) < 3 && armMk(S, x) > (have[x] || 0)).sort((a, b) => OUTFITS[famItem(b, 3)].cost - OUTFITS[famItem(a, 3)].cost)[0]; if (f) { const mk = armMk(S, f); return { key: `arm:${f}:${mk}`, name: OUTFITS[famItem(f, mk)].name, why: 'A mark her bays do not carry yet.', cost: OUTFITS[famItem(f, mk)].cost }; } }
  return null;
}
// ---------------------------------------------------------------- round eleven: "Keep climbing" (the standing goal 'ladder': the captain picks it, it is never done)
// The next hull on the order's ladder and what holds her back: { k, need, lic, rep, wait (seconds until the licence or the standing is expected) }.
function ladderHull(S) {
  const k = nextHull(S); if (!k) return null;
  const lic = hullLicence(S, k), rep = k === 'leviathan' && levAur(S);
  return { k, need: hullNeed(S, k), lic, rep, wait: lic || rep ? licenceWait(S, k) : 0 };
}
// Seconds until the captain's rank opens this hull's licence, at this galaxy's XP rate so far (half an hour when only Aurelian standing is missing).
function licenceWait(S, k) {
  const r = RANK.hulls[k], R = rankState(S);
  if (!r || R.n >= r) return k === 'leviathan' && levAur(S) ? repWait(S, 'aur', GOALS.leviathanRep) : 0; // (round fourteen: at the rate she has been earning Aurelian standing)
  const need = rankNeed(S, r), rate = Math.max(R.xp / Math.max(600, S.t - ((S.armoury && S.armoury.t0) || 0)), incomeRate(S) / Math.max(1, stageRate(S)) * 0.8);
  return rate > 0 ? Math.max(0, need - R.xp) / rate : 3600;
}
// The store's starred item (never a hull, an escort or an escort refit), looked up at most every GOALS.ladderCache seconds for the same ship and purse.
function ladderStar(S) {
  const sig = [S.ship.type, S.ship.outfits.join(','), (S.ship.yard || []).join(','), Math.floor(Math.log2(Math.max(1, S.credits)) * 4), S.mode, S.dockedAt ? S.dockedAt.id : '', (S.orders || []).length].join('|'), c = S._ladStar;
  if (c && c.sig === sig && S.t - c.t < GOALS.ladderCache) return c.u;
  const u = upgradeList(S).find(x => x.starred && x.affordable && !x.lock && !x.ordered && x.kind !== 'hull' && x.kind !== 'escort' && x.kind !== 'escortRefit') || null;
  S._ladStar = { sig, t: S.t, u: u ? { key: u.key, kind: u.kind, id: u.id, name: u.name, cost: u.cost, why: u.why } : null }; return S._ladStar.u;
}
// The ladder's step: the next hull when it is licensed and the purse covers it; in a plateau (the licence to come, or the purse far from her) the store's star,
// paid only from what the hull will not need; otherwise saving for her. At the top of the ladder: the star, whenever there is one.
function ladderStep(S, depth) {
  const H = ladderHull(S), rate = incomeRate(S), more = { ladder: 'hull', next: H ? H.k : null };
  if (H && !H.lic && !H.rep && S.credits >= H.need) return { kind: 'buy', key: 'hull:' + H.k, name: SHIPS[H.k].name, why: 'The next bigger ship, and you can afford it', cost: H.need, buy: { kind: 'hull', id: H.k }, p: 1, ...more };
  const held = !!(H && (H.lic || H.rep)), purseT = H ? Math.max(0, H.need - S.credits) / rate : Infinity;
  const spendable = !H ? S.credits : held ? S.credits - Math.max(0, H.need - rate * H.wait * GOALS.ladderTrust) : purseT > GOALS.ladderFar ? S.credits * GOALS.ladderShare : 0;
  const fill = spendable > 0 ? ladderFill(S, Math.min(spendable, S.credits)) : null; // round eleven (coordinator): an empty bay is fitted with the best open turret for her mount before anything else is starred
  if (fill) return { kind: 'buy', key: `bay:${fill.slot}:${fill.id}`, name: OUTFITS[fill.id].name, why: `An empty bay on the ${SHIPS[S.ship.type].name}: the best open turret for her mount`, cost: OUTFITS[fill.id].cost, buy: { kind: 'bay', id: fill.id, slot: fill.slot, swap: null }, p: 1, ladder: 'fill', next: H ? H.k : null };
  const sink = spendable > 0 && held && H.rep ? ladderSink(S, Math.min(spendable, S.credits)) : null; // round fourteen: waiting on standing, the money goes into the ship herself
  if (sink) return { kind: 'buy', key: sink.key, name: sink.name, why: `Until you have the Aurelian standing the ${SHIPS[H.k].name} needs (you ${Math.round(S.rep.aur ?? 0)} / ${GOALS.leviathanRep}): ${sink.name}, an upgrade that stays with the ship`, cost: sink.cost, buy: { kind: 'store', key: sink.key, id: sink.id }, p: 1, ladder: 'sink', next: H.k, how: standingHow(S, 'aur') };
  const u = spendable > 0 ? ladderStar(S) : null, star = u && (u.why || 'the store\'s top pick');
  if (u && u.cost <= spendable) return { kind: 'buy', key: u.key, name: u.name, why: held ? `Until you have the ${SHIPS[H.k].name}'s ${H.lic ? 'licence' : 'standing'}: ${star}` : H ? `The ${SHIPS[H.k].name} is a long way off: ${star}` : `You fly the biggest ship: ${star}`, cost: u.cost, buy: { kind: 'store', key: u.key, id: u.id }, p: 1, ladder: 'store', next: H ? H.k : null };
  if (held) { const s = goalStep(S, goalParse('hull:' + H.k), depth + 1); return { ...s, ladder: H.lic ? 'licence' : 'standing', next: H.k, how: H.rep && !H.lic ? standingHow(S, 'aur') : null }; }
  if (H) return { kind: 'buy', key: 'hull:' + H.k, name: SHIPS[H.k].name, why: 'The next bigger ship: saving credits', cost: H.need, buy: { kind: 'hull', id: H.k }, p: clamp(S.credits / H.need, 0, 1), ...more };
  return { kind: 'earn', key: 'ladder:top', name: 'The next good fitting', why: 'You fly the biggest ship: I buy the store\'s top pick when one is worth it', have: 0, need: 0, p: 0, ladder: 'top', next: null };
}
// The best open turret for an empty bay within `budget` (dps; the highest open mark that can be paid for, any family her mount takes): { slot, id } or null.
function ladderFill(S, budget) {
  const sh = S.ship, b = sh.bays.find(x => !x.id && !x.blown); if (!b || (S.orders || []).some(o => o.kind === 'bay' && o.slot === b.slot)) return null; const hm = hullMount(sh.type); let best = null;
  for (const f of Object.keys(ARMOURY)) { const A = ARMOURY[f]; if (A.kind !== 'turret' || mountIx(A.mount) > mountIx(hm)) continue;
    for (let mk = Math.min(3, armMk(S, f)); mk >= 1; mk--) { const id = famItem(f, mk), o = OUTFITS[id]; if (!o || o.cost > budget || !armOk(S, id) || !fits(sh.type, sh.outfits, id) || (OUTFIT_GOV[id] && outfitLock(S, id, OUTFIT_GOV[id].gov))) continue;
      const dps = (o.dmg || 0) / Math.max(0.05, o.reload || 1); if (!best || dps > best.dps) best = { slot: b.slot, id, dps }; break; } }
  return best;
}
// Armoury marks open (proven, or sold by standing) and better than what her bays carry of that family: [{ key: 'arm:<family>:<mk>', kind: 'arm', name, why, cost, family, mk }].
function armSuggestions(S) {
  const hm = hullMount(S.ship.type), have = {}, out = [];
  for (const b of S.ship.bays) if (b.id) { const o = OUTFITS[b.id]; if (o.family) have[o.family] = Math.max(have[o.family] || 0, o.mk || 1); }
  for (const f of Object.keys(have)) {
    const A = ARMOURY[f]; if (!A || mountIx(A.mount) > mountIx(hm)) continue; const mk = Math.min(3, armMk(S, f)); if (mk <= have[f]) continue;
    const id = famItem(f, mk); if (OUTFITS[id]) out.push({ key: `arm:${f}:${mk}`, kind: 'arm', name: OUTFITS[id].name, why: `Unlocked: the ${OUTFITS[id].name}, and your bays carry the Mk ${ROMAN[have[f]] || have[f]}.`, cost: OUTFITS[id].cost, family: f, mk });
  }
  return out.sort((a, b) => b.cost - a.cost);
}
// A newly opened mark of a family she carries is offered as a goal, once (fx goalSuggest, kind 'arm').
function armSuggestFx(S, fam) {
  if (!GOALS.armSuggest || S.loading) return; const a = armSuggestions(S).find(x => x.family === fam); if (!a || (S.goals || []).some(g => !g.done && g.key === a.key)) return;
  const seen = S.armSeen || (S.armSeen = {}); if (seen[a.key]) return; seen[a.key] = S.t; S.fx.push({ type: 'goalSuggest', ...a });
}
// What Teller offers when the queue is empty: "Keep climbing" first (unless it is queued), the single next hull beside it, a hull between this one and the
// next (the trader's Sentinel), and up to two proven Armoury marks. Every entry: { key, kind, name, why, cost }.
function suggestions(S) {
  const out = [], have = new Set((S.goals || []).filter(g => !g.done).map(g => g.key)), add = x => { if (x && !have.has(x.key) && !out.some(y => y.key === x.key)) out.push({ kind: (goalParse(x.key) || {}).kind, ...x }); };
  const n = nextHull(S), one = suggestOne(S);
  if (!have.has('ladder') && (n || one)) add({ key: 'ladder', kind: 'ladder', name: GOALS.ladderName, why: `I buy each bigger ship as soon as you have the licence and the credits${n ? `, starting with the ${SHIPS[n].name}` : ''}, and the fitting the store recommends while we wait. It stays on the list until you take it off.`, cost: n ? hullNeed(S, n) : 0, next: n });
  add(one);
  if (n) { const cur = SHIPS[S.ship.type].cost, path = HULL_PATH[S.policy] || HULL_PATH.trader;
    for (const k of PLAYER_SHIPS) { const b = SHIPS[k]; if (k === n || path.includes(k) || b.cost <= cur || b.cost >= SHIPS[n].cost || hullRank(k) <= hullRank(S.ship.type)) continue;
      add({ key: 'hull:' + k, name: b.name, why: `A step between: ${b.turrets} bays and a ${{ S: 'Small', M: 'Medium', H: 'Heavy', C: 'Capital' }[b.mount] || b.mount} mount for ${fmt(hullNeed(S, k))}, ${b.cargo} t of hold${hullLicence(S, k) ? `; needs ${hullLicence(S, k)}` : ''}.`, cost: hullNeed(S, k) }); } }
  for (const a of armSuggestions(S).slice(0, 2)) add(a);
  return out;
}
function suggestGoal(S) { const L = suggestions(S); if (!L.length) return null; const h = L[0].key === 'ladder' ? L.find(x => x.kind === 'hull') : null; return { ...L[0], alts: L.slice(1), alt: h ? { key: h.key, kind: 'hull', name: `Just the ${SHIPS[goalParse(h.key).id].name.split(' ')[0]}`, why: h.why, cost: h.cost } : null }; } // (alt: the first-run card's second button)
// A new hull's first minutes (R4-9): flown at cautious nerve and out of serious fights until every bay is fitted, at most GOALS.grace seconds (S.newHull).
const graceOn = S => !!(S.newHull && S.t < S.newHull.until && S.ship && S.ship.type === S.newHull.type && S.ship.bays.some(b => !b.id));
// The time away (R4-2): Teller works the goal queue as in port, and every order in hand is fitted at once (she has had the time to fly to it).
function awayBuy(S) {
  S._away = true;
  try {
    for (let guard = 0; guard < 8; guard++) {
      const n0 = (S.orders || []).length, ty = S.ship.type, cr = S.credits;
      goalTick(S, true);
      for (const o of (S.orders || []).slice()) if (o.kind !== 'escort' && S.orders.includes(o)) fitOrder(S, o, S.mode === 'docked' ? S.dockedAt : null);
      S.bookOrderT = 0; bookOrderTick(S); // round fourteen: the Book order learns away too, when the captain set it
      if (aiBuys(S)) { const pl = awayPort(S); if (pl) autoShop(S, pl); } // round fourteen: the spending order holds away too ("upgrades" and "anything"), at the best port she knows
      if (S.ship.type === ty && S.credits === cr && (S.orders || []).length === n0) break;
    }
  } finally { S._away = false; }
}
const fmtMin = s => (s < 90 ? 'a minute' : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);
// Teller at work on the first goal: called on docking and every five seconds. Places the order for a buy step it can pay for (the order system flies to
// where it is sold), learns a Book node when the Marks are there, notes the step it is on (fx goalStep) and finishes goals (fx goalDone).
function goalTick(S, quiet) {
  const G = S.goals || (S.goals = []);
  for (const g of G) if (!g.done) { const P = goalParse(g.key); if (!P) { g.done = S.t; continue; } if (goalDoneNow(S, P)) { g.done = S.t; S.stats.goalsDone = (S.stats.goalsDone || 0) + 1; S.fx.push({ type: 'goalDone', id: g.id, key: g.key, name: P.name, by: g.lastBy || 'captain' }); logMsg(S, `Teller: ${P.name} — done.${G.some(x => !x.done && x !== g) ? '' : ' Nothing else on the list: I\'ll save until you set another goal.'}`, 'buy'); } }
  S.goals = G.filter(g => !g.done || S.t - g.done < GOALS.doneShow);
  let g = S.goals.find(x => !x.done); S.goalWork = null;
  if (!g && orders(S).spend === 'ship' && rankState(S).n >= RANK.orders.ship) { const n = nextHull(S); if (n) g = { id: 0, key: 'hull:' + n, kind: 'hull', name: SHIPS[n].name, set: S.t, by: 'ship', opts: {}, virtual: true }; } // (the 'ship' order: the next hull when no goal is set)
  if (!g) { S.goalStepKey = null; if ((S.goalSuggested == null || S.t - S.goalSuggested > GOALS.suggestEvery) && S.t > 60 && !S.loading) { const sg = suggestGoal(S); S.goalSuggested = S.t; if (sg) S.fx.push({ type: 'goalSuggest', ...sg }); } return; }
  S.goalSuggested = null;
  const P = goalParse(g.key), step = goalStep(S, P);
  if (step.kind === 'earn') S.goalWork = { kind: step.key.split(':')[0], gov: step.gov || null, fam: step.fam || null, goal: g.id };
  if (S.goalStepKey !== g.id + '|' + step.key) {
    S.goalStepKey = g.id + '|' + step.key;
    S.fx.push({ type: 'goalStep', id: g.id, key: g.key, goal: P.name, step: { key: step.key, kind: step.kind, name: step.name, why: step.why } });
    if (!quiet && step.key !== g.key && step.kind !== 'blocked' && !(P.kind === 'ladder' && step.ladder === 'store')) logMsg(S, P.kind === 'ladder' ? `Teller, toward a bigger ship: ${step.name}. ${step.why}.` : `Teller: working toward the ${P.name}. ${step.kind === 'earn' ? 'Next' : 'First'}: ${step.name}. ${step.why}.`, 'info');
  }
  if (step.kind !== 'buy' || S.handoff || !maySpend(S, 'upkeep')) return;
  if (step.buy.kind === 'book') { if (learnNode(S, step.buy.id, 'ai')) g.lastBy = 'ai'; return; }
  if (step.buy.kind === 'store') { if ((S.orders || []).length || S.credits < step.cost) return; const o = placeOrder(S, step.buy.key, { by: 'ai', goal: g.id }); if (o) { g.lastBy = 'ai'; S._ladStar = null; } return; } // round eleven: the ladder's plateau buys the store's star
  if ((S.orders || []).some(o => o.goal === g.id || o.key === step.key)) return;
  if (step.buy.kind === 'hull' && (S.orders || []).some(o => o.kind === 'hull')) return;
  const cost = step.buy.kind === 'hull' ? (g.opts.keep && hangarRoom(S) ? hullPrice(S, step.buy.id) : hullDeal(S, step.buy.id).cost) : step.cost;
  if (S.credits < (step.buy.kind === 'hull' ? Math.max(cost, step.cost) : cost)) return;
  if (step.buy.kind === 'bay' && !armOk(S, step.buy.id)) return;
  const o = goalOrder(S, g, step, cost); if (o) g.lastBy = 'ai';
}
// An order Teller places for a goal step (the same escrow as act.order: S.reserved, flown to and fitted where it is sold).
function goalOrder(S, g, step, cost) {
  const b = step.buy, kind = b.kind === 'hull' ? 'hull' : b.kind === 'yard' ? 'yard' : 'bay', key = kind === 'hull' ? 'hull:' + b.id : kind === 'yard' ? 'yard:' + b.id : `bay:${b.slot}:${b.id}`;
  const tradeIn = kind === 'hull' ? !(g.opts.keep && hangarRoom(S)) : true;
  const o = { key, kind, id: b.id, slot: b.slot ?? null, swap: b.swap || null, name: step.name, cost, tradeIn, move: true, where: null, t: S.t, by: 'ai', goal: g.id };
  o.where = orderWhere(S, o); if (!o.where) return null;
  const before = statsOf(S.ship), after = kind === 'hull' ? dStats(whatIf(S, b.id, [...transferOutfits(b.id, S.ship.outfits).kept, ...yardFitList(S, b.id, transferOutfits(b.id, S.ship.outfits).kept)])) : null;
  const worse = after ? worseOf({ dps: before.dps, hp: before.hp, shield: before.shield, cargo: before.cargo, speed: before.speed }, after) : [];
  S.credits -= cost; S.reserved = (S.reserved || 0) + cost; (S.orders || (S.orders = [])).push(o);
  S.fx.push({ type: 'orderPlaced', key, kind, id: b.id, name: o.name, cost, where: o.where, by: 'ai', goal: g.id, worse });
  logMsg(S, `Teller: ordered the ${o.name} for ${fmt(cost)}${o.where === 'here' ? '' : `, to be fitted at ${o.where.name}`}.${worse.length ? ' Trade-off: ' + worse.map(w => `${w.axis} ${fmt(w.from)} → ${fmt(w.to)}`).join(', ') + '.' : ''}`, 'buy');
  if (o.where === 'here') fitOrder(S, o, S.dockedAt); else if (S._away) o.away = true; else if (S.mode === 'docked') planNext(S, S.dockedAt); else if (!S.manual && !S.ap.route.length && !S.siege && !S.fight && !S.ap.flee && !(S.ap.goal && S.ap.goal.planet != null)) arriveIdle(S);
  return o;
}
// Axes a change cuts by more than 3%: [{ axis, from, to }] (the store's red chips; never on a starred item unasked).
const AXES = ['dps', 'hp', 'shield', 'cargo', 'speed'];
function worseOf(cur, d) { const out = []; for (const k of AXES) { const a = cur[k] || 0, b = d[k] || 0; if (a > 0 && b < a * 0.97) out.push({ axis: k, from: Math.round(a), to: Math.round(b) }); } return out; }

// ---------------------------------------------------------------- the store's star (S.saving): exactly one item, by §4.2 with the goal queue in place of "the next hull"
function savingTarget(S) {
  const g = (S.goals || []).find(x => !x.done);
  if (g && g.key === 'ladder') { const H = ladderHull(S); return H ? { key: H.lic || H.rep ? null : 'hull:' + H.k, name: SHIPS[H.k].name, cost: H.need, goal: g.id, wait: H.wait } : null; } // round eleven: the ladder saves for its next hull (no goalStep here: the ladder's step asks the store)
  if (g) { const P = goalParse(g.key), step = goalStep(S, P); return { key: step.kind === 'buy' ? step.key : null, name: P.name, cost: goalCost(S, P, step), goal: g.id, step, wait: P.kind === 'hull' && /^(rank|rep):/.test(step.key) ? licenceWait(S, P.id) : 0 }; }
  if (S.saving && S.saving.on === false) return null;
  const n = nextHull(S); return n ? { key: 'hull:' + n, name: SHIPS[n].name, cost: hullNeed(S, n), goal: null } : null;
}
function starStore(S, out, cur) {
  const T = savingTarget(S), rate = incomeRate(S), left = T ? Math.max(Math.max(0, T.cost - S.credits) / rate, T.wait || 0) : 0, bays = S.ship.bays, halfEmpty = bays.filter(b => b.id).length < bays.length / 2;
  for (const u of out) {
    u.worse = u.kind === 'escort' || u.kind === 'escortRefit' ? [] : worseOf(cur, { ...cur, ...Object.fromEntries(Object.entries(u.gain || {}).map(([k, v]) => [k, (cur[k] || 0) + v])) });
    u.eta = T && u.key !== T.key && u.cost ? Math.round(u.cost / rate / 60) : 0;
    u.starred = false;
  }
  let star = null, why = '';
  if (T && T.key) { const u = out.find(x => x.key === T.key); if (u && u.affordable) { star = u; why = T.goal ? `Your goal: ${T.name}` : `Saving for the ${T.name}: you can afford it`; } }
  if (!star) {
    const ok = out.filter(u => (u.kind === 'bay' || u.kind === 'outfit' || u.kind === 'yard') && u.affordable && !u.lock && !u.worse.length && !(u.capped && !(u.why = `Enough aboard: ${u.copies} already`)));
    let best = null, bw = '';
    for (const u of ok) {
      const gv = u.gainV || 1, add = rate * Math.max(0, Math.log(gv)), pay = add > 0 ? u.cost / add : Infinity, ans = answers(S, u.id);
      const fills = halfEmpty && u.kind === 'bay' && !u.replaces, payOk = !T || pay <= left;
      if (!(payOk || fills || ans.length)) { u.why = T ? `Delays the ${T.name} by ${fmtMin(u.cost / rate)}` : ''; continue; }
      if (Math.log(gv) < ARMOURY_RULE.starMin * (T && T.wait > 0 && u.kind === 'bay' ? GOALS.plateauStarK : 1) && !fills && !ans.length) { u.why = 'Too small a change to recommend'; continue; } // (round eleven: waiting on a licence, a smaller bay step is worth a star)
      const sc = Math.log(gv) * (ans.length ? 2 : 1) * (fills ? 1.5 : 1); // (the biggest step that pays for itself before the goal: fewer, larger purchases)
      if (!best || sc > best.sc) { best = { u, sc }; bw = ans.length ? `Answers ${ans.map(t => `${t.name.toLowerCase()}s (met ${t.n} lately)`).join(', ')}` : fills ? 'Fills an empty bay on the ship you just bought' : T ? `Pays for itself in ${fmtMin(pay)}; the ${T.name} ${u.eta ? `${u.eta} min later` : 'no later'}` : 'Best value for money'; }
    }
    if (best) { star = best.u; why = bw; }
  }
  if (star) { star.starred = true; star.why = why; }
  for (const u of out) u.allowance = false; // round eleven: what the Allowance would buy (the best gain per credit among fittings it can pay for; the hull's savings are not its money)
  if (hasNode(S, 'allowance')) { let ab = null; for (const u of out) if ((u.kind === 'bay' || u.kind === 'outfit' || u.kind === 'yard') && u.affordable && !u.lock && !u.worse.length && !u.capped && u.cost <= (S.allowance || 0)) { const g = Math.log(u.gainV || 1); if (g >= ARMOURY_RULE.starMin && (!ab || g / u.cost > ab.s)) ab = { u, s: g / u.cost }; } if (ab) ab.u.allowance = true; }
  for (const u of out) { u.recommended = u.starred; if (!u.why) u.why = u.worse.length ? `Weaker: ${u.worse.map(w => `${w.axis} ${fmt(w.from)} → ${fmt(w.to)}`).join(', ')}` : u.kind === 'escort' || u.kind === 'escortRefit' ? 'Escorts: never recommended' : T && u.key === T.key ? `Saving for it: ${Math.round(clamp(S.credits / Math.max(1, T.cost), 0, 1) * 100)}%` : ''; }
  S.savingInfo = T ? { name: T.name, key: T.key, goal: T.goal, cost: T.cost, p: clamp(S.credits / Math.max(1, T.cost), 0, 1), eta: Math.round(left), on: !(S.saving && S.saving.on === false) } : null;
  return star;
}

// ---------------------------------------------------------------- the Captain's Book
function bookState(S) { return S.book || (S.book = { marks: 0, earned: 0, spent: {}, keys: [], undo: null, got: {} }); }
// Why a node cannot be learned now: null, or { parent: id } (learn that first) or { block: words }
function bookLock(S, id) {
  const N = BKN[id]; if (!N) return { block: 'No such node' }; if (hasNode(S, id)) return { block: 'Already learned' };
  const B = bookState(S), inBranch = Object.keys(BKN).filter(k => BKN[k].branch === N.branch && hasNode(S, k));
  for (const p of N.needs || []) if (!hasNode(S, p)) return { parent: p, block: `Needs ${BKN[p].name}` };
  if (N.tier === 3 && inBranch.length < BOOK.t3Needs) { const p = Object.keys(BKN).find(k => BKN[k].branch === N.branch && BKN[k].tier < 3 && !hasNode(S, k) && !(BKN[k].needs || []).some(x => !hasNode(S, x))); return p ? { parent: p, block: `Needs ${BOOK.t3Needs} ${BOOK.branches[N.branch]} skills (you: ${inBranch.length})` } : { block: `Needs ${BOOK.t3Needs} ${BOOK.branches[N.branch]} skills` }; }
  if (N.tier === 4) {
    const t3 = Object.keys(BKN).find(k => BKN[k].branch === N.branch && BKN[k].tier === 3); if (!hasNode(S, t3)) return { parent: t3, block: `Needs ${BKN[t3].name}` };
    if (hasNode(S, N.pair)) return { block: `You took ${BKN[N.pair].name}: one of the two` };
    const keys = Object.keys(BKN).filter(k => BKN[k].tier === 4 && hasNode(S, k)).length; if (keys >= BOOK.keystonesMax) return { block: `Two keystones already (the most a galaxy)` };
  }
  return null;
}
function learnNode(S, id, by = 'captain') {
  const N = BKN[id], B = bookState(S); if (!N || bookLock(S, id)) return false; const cost = BOOK.cost[N.tier]; if (B.marks < cost) return false;
  B.marks -= cost; B.spent[id] = { t: S.t, cost }; B.undo = { id, t: S.t, cost }; if (N.tier === 4) B.keys.push(id);
  refreshShip(S.ship, S); S.fx.push({ type: 'learned', id, name: N.name, branch: N.branch, by }); logMsg(S, `${by === 'ai' ? 'Teller' : 'Captain\'s Book'}: ${N.name} — ${N.desc}`, 'info'); return true;
}
function unlearnNode(S, id) {
  const B = bookState(S), u = B.undo; if (!u || u.id !== id || S.t - u.t > BOOK.undoSecs || !B.spent[id]) return false;
  const dep = Object.keys(B.spent).find(k => k !== id && ((BKN[k].needs || []).includes(id) || (BKN[k].tier > BKN[id].tier && BKN[k].branch === BKN[id].branch))); if (dep) return false;
  delete B.spent[id]; B.marks += u.cost; B.keys = B.keys.filter(k => k !== id); B.undo = null; refreshShip(S.ship, S); S.fx.push({ type: 'unlearned', id }); return true;
}
const atCapital = S => S.mode === 'docked' && !!S.dockedAt && !!S.gal.capitals && Object.values(S.gal.capitals).includes(S.dockedAt.sys);
const retrainCost = S => { const B = bookState(S), n = Object.entries(B.spent).filter(([k]) => BKN[k].tier < 4).reduce((a, [, v]) => a + (v.cost || 1), 0); return Math.round(stageRate(S) * BOOK.retrainSecs * n); };
// Retrain at any nation's capital: every Mark back but the keystones', for ten minutes of stage income a Mark.
function retrain(S) {
  const B = bookState(S), c = retrainCost(S); if (!atCapital(S)) return { ok: false, why: 'Retrain at a nation\'s capital' }; if (!c) return { ok: false, why: 'Nothing to retrain' }; if (S.credits < c) return { ok: false, why: 'Not enough credits' };
  spend(S, c); for (const [k, v] of Object.entries(B.spent)) if (BKN[k].tier < 4) { B.marks += v.cost || 1; delete B.spent[k]; } B.undo = null; refreshShip(S.ship, S);
  S.fx.push({ type: 'retrained', cost: c }); logMsg(S, `Captain's Book: retrained at ${S.dockedAt.name} for ${fmt(c)}. Every skill point is back except the keystones'.`, 'info'); return { ok: true, cost: c };
}
function markEarn(S, reason, n = 1, key = reason) { const B = bookState(S); if (B.got[key] != null) return false; B.got[key] = S.t; B.marks += n; B.earned += n; S.fx.push({ type: 'mark', reason, n, marks: B.marks }); logMsg(S, `A skill point for the Captain's Book: ${reason}.`, 'info'); return true; }
// Deeds that earn Marks, once each a galaxy (bookState(S).got): a new hull rank, the ratings, four story beats (and whatever the story adds: W.marks
// or fx markEarned), the first Known / Trusted / Honoured with any nation, and the chart.
function markTick(S) {
  const r = hullRank(S.ship.type);
  // (round ten, second slice: a captain's rank-up is the main Mark source; new hull ranks and combat ratings no longer give Marks)
  for (const band of BOOK.marks.bands) if (LAW_GOVS.some(g => (S.rep[g] ?? 0) >= band)) markEarn(S, `first ${bandName(band)} with a nation`, 1, 'band' + band);
  const ch = explored(S); for (const c of BOOK.marks.charted) if (ch >= c - 1e-9) markEarn(S, `${Math.round(c * 100)}% of the galaxy charted`, 1, 'chart' + c);
  const W = S.story2 && S.story2.W; if (W && W.beats) for (const b of BOOK.marks.beats) { const v = W.beats[b]; if (v && v !== 'absent' && v !== 'open' && markEarn(S, `the story: ${({ '1.3': 'Reyk\'s race', '1.5': 'the three offers', '1.6': 'the Notice served', '1.9': 'the day' })[b] || b}`, 1, 'beat' + b)) xpGain(S, RANK.beatSecs, 'beat'); }
  if (W && Array.isArray(W.marks)) W.marks.forEach((m, i) => { if (!m || m.honoured) return; m.honoured = true; markEarn(S, m.label || m.reason || 'the story', 1, 'story:' + (m.id || i)); xpGain(S, RANK.beatSecs, 'beat'); }); // (the story's Marks: W.marks records { id, branch, node, reason, label, ... }, each credited once as one Mark; kitsBoats / officeEndorsement are not nodes of their own yet)
  for (const f of S.fx) if (f.type === 'markEarned' && !f._m) { f._m = 1; if (!(W && Array.isArray(W.marks))) markEarn(S, f.label || f.reason || 'the story', 1, 'story:' + (f.id || S.t)); }
}
function bookInfo(S) {
  const B = bookState(S), ink = (S.legacy && S.legacy.ink) || {}, keysUsed = Object.keys(BKN).filter(k => BKN[k].tier === 4 && hasNode(S, k)).length, gate = canInk(S);
  return { marks: B.marks, earned: B.earned, keystonesMax: BOOK.keystonesMax, keystonesUsed: keysUsed,
    branches: Object.entries(BOOK.branches).map(([bid, name]) => ({ id: bid, name, nodes: Object.entries(BKN).filter(([, N]) => N.branch === bid).map(([id, N]) => { const L = bookLock(S, id), learned = hasNode(S, id);
      return { id, name: N.name, tier: N.tier, cost: BOOK.cost[N.tier], needs: N.tier === 4 ? [Object.keys(BKN).find(k => BKN[k].branch === bid && BKN[k].tier === 3)] : N.tier === 3 ? [] : (N.needs || []).slice(), pair: N.pair || null,
        state: learned ? 'learned' : N.pair && hasNode(S, N.pair) ? 'excluded' : !L ? 'open' : 'locked', inked: !!ink[id], desc: N.desc, lock: learned ? null : L ? L.block : B.marks < BOOK.cost[N.tier] ? `${plural(BOOK.cost[N.tier], 'skill point')} (you have ${B.marks})` : null,
        undo: !!(B.undo && B.undo.id === id && S.t - B.undo.t <= BOOK.undoSecs), inkCost: BOOK.ink[N.tier] }; }) })),
    respec: { can: atCapital(S) && retrainCost(S) > 0, cost: retrainCost(S), where: 'any nation\'s capital', why: atCapital(S) ? null : 'Retrain at a nation\'s capital' },
    ink: { can: gate, stars: S.stars || 0, cost: { ...BOOK.ink }, inked: Object.keys(ink) } };
}
// Legacy ink: at the Far Gate (while it is open to you), Legacy Stars make a learned node yours in every later galaxy.
const canInk = S => { try { return !!act.canAscend(S); } catch (err) { return false; } };
function inkNode(S, id) {
  const N = BKN[id]; if (!N) return { ok: false, why: 'No such node' }; const L = S.legacy || (S.legacy = {}), ink = L.ink || (L.ink = {});
  if (ink[id]) return { ok: false, why: 'Already kept forever' }; if (!canInk(S)) return { ok: false, why: 'Keep skills forever at the Far Gate, when it is open to you' };
  if (!(S.book && S.book.spent[id])) return { ok: false, why: 'Learn it first' };
  if (N.tier === 4 && Object.keys(ink).filter(k => BKN[k] && BKN[k].tier === 4).length >= BOOK.keystonesMax) return { ok: false, why: 'Both keystone places are already kept' };
  const c = BOOK.ink[N.tier]; if ((S.stars || 0) < c) return { ok: false, why: `${c} Legacy Stars` };
  S.stars -= c; ink[id] = { t: Date.now(), galaxy: S.galIndex }; S.fx.push({ type: 'inked', id, name: N.name, cost: c }); logMsg(S, `Kept forever in the Captain's Book: ${N.name}. It is yours in every galaxy after this one.`, 'story'); return { ok: true, cost: c };
}
// The four old Legacy percentages are gone: their stars come back (and a save keeps none of their levels).
function legacyRefund(S) {
  let back = 0; for (const [id, L] of Object.entries(LEGACY_GONE)) { const lv = (S.legacy && S.legacy[id]) || 0; for (let i = 0; i < lv; i++) back += Math.ceil(L.base * Math.pow(L.mult, i)); if (S.legacy) delete S.legacy[id]; }
  if (back) { S.stars = (S.stars || 0) + back; logMsg(S, `The old doctrines are retired: ${back} Legacy Stars back, to keep Book skills forever at the Far Gate.`, 'story'); }
  return back;
}

// ---------------------------------------------------------------- haggle moods (§6.3)
// A port's patience: pl.press = [t, ...] of the presses there in the last HAGGLE.patienceT seconds; each moves its next buyer one mood down.
function haggleMood(S, pl, h, ids) {
  const press = (pl.press || []).filter(t => S.t - t < HAGGLE.patienceT); pl.press = press;
  const eager = (S.rep[pl.gov] ?? 0) >= 25 || ids.some(id => eventMultAt(S, pl, id, true) > 1.15), glut = ids.some(id => ((pl.sat || {})[id] || 0) * satK(pl) > HAGGLE.glut);
  let i = 1 - (eager ? 1 : 0) + (glut ? 1 : 0) + press.length; i = clamp(i, 0, 2);
  const id = HAGGLE.order[i], M = HAGGLE.moods[id], p = h.profit;
  Object.assign(h, { mood: id, moodName: M.name, odds: M.press[0], gain: Math.round(p * M.press[1]), loss: Math.round(p * M.press[2]), patience: Math.max(0, 2 - press.length), read: hasNode(S, 'readBuyer') });
  h.hard = { ...h.hard, gain: Math.round(p * M.hard[1]), loss: Math.round(p * M.hard[2]), odds: M.hard[0] };
  h.ev = { take: 0, press: Math.round(p * (M.press[0] * M.press[1] - (1 - M.press[0]) * M.press[2])), hard: Math.round(p * (M.hard[0] * M.hard[1] - (1 - M.hard[0]) * M.hard[2])) };
  h.card = id === 'steady' && p >= stageRate(S) * HAGGLE.minSecs && !(hasNode(S, 'merchantPrince') && (S.rep[pl.gov] ?? 0) >= 25);
  return h;
}

// ---------------------------------------------------------------- the card budget and Standing Counsel (§6.2)
// A non-story hail is held back (answered at once by the orders, quietly: fx cardQuiet) when another card was shown in the last CARDS.gap real seconds,
// when one of its kind was shown in the last CARDS.every[kind], or when the captain has retired the kind (S.retired[kind] = answer).
function cardQuiet(S, h) {
  if (CARDS.story.includes(h.kind) || h.tale || S.cards === false) return false;
  const C = S.cards || (S.cards = { last: -1e9, kind: {}, shown: 0, quiet: 0 }), rt = S.realT || 0;
  const retired = S.retired && S.retired[h.kind];
  if (retired || rt - C.last < CARDS.gap || rt - (C.kind[h.kind] ?? -1e9) < (CARDS.every[h.kind] || 0)) return retired || true;
  C.last = rt; C.kind[h.kind] = rt; C.shown++; return false;
}
// Three identical answers in person (two for news and fuel, or with the Standing Counsel node) and Teller asks to make it an order.
function counselNote(S, h, opt) {
  if (!COUNSEL.kinds.includes(h.kind) || (S.retired && S.retired[h.kind])) return;
  const c = S.counselLog || (S.counselLog = {}), r = c[h.kind] || (c[h.kind] = { opt: null, n: 0 });
  if (r.opt === opt) r.n++; else { r.opt = opt; r.n = 1; }
  const need = Math.min(COUNSEL.retireAfter[h.kind] || COUNSEL.after, hasNode(S, 'counsel') ? BKN.counsel.k : 99);
  if (r.n >= need && !S.counsel) { const label = (h.options.find(o => o.id === opt) || {}).label || opt; S.counsel = { kind: h.kind, opt, label, t: S.t }; S.fx.push({ type: 'counsel', kind: h.kind, opt, label }); logMsg(S, `Teller: that's ${r.n} times you've answered "${label}". Shall I always do that? (Orders)`, 'info'); }
}
function counsel(S, yes) {
  const c = S.counsel; if (!c) return false; S.counsel = null; const st = orders(S);
  if (yes) { const map = { tribute: 'toll', inspect: 'inspect', surrender: 'surrender', fuel: 'fuel' }; if (map[c.kind] && STAND_ENUM['hails.' + map[c.kind]] && STAND_ENUM['hails.' + map[c.kind]].includes(c.opt)) st.hails[map[c.kind]] = c.opt;
    (S.retired || (S.retired = {}))[c.kind] = c.opt; logMsg(S, `Standing order: ${c.label}, every time. (You can change it in the orders.)`, 'info'); }
  else if (S.counselLog && S.counselLog[c.kind]) S.counselLog[c.kind].n = -99;
  return true;
}

// ---------------------------------------------------------------- the five-second tick of all of it, and what the save keeps
function progressTick(S, dt) {
  armTick(S, dt); markTick(S); titleTick(S); goalTick(S); renownTick(S); fleetWorld(S, dt);
  // Teller's ledger: it learns the markets as the galaxy goes on (S.ledger.t: seconds of it, flown or away at the offline share)
  const L = S.ledger || (S.ledger = { t: 0, ports: {} }); L.t += dt * nodeK(S, 'ledger', 1);
  if (hasNode(S, 'allowance')) S.allowance = Math.min(S.allowance || 0, stageRate(S) * 3600);
  // the allowance: Teller may buy the starred item out of its share of what came in
  if (hasNode(S, 'allowance') && S.mode === 'docked' && (S.allowance || 0) > 0 && !(S.orders || []).length) { const u = upgradeList(S).find(x => x.allowance && x.affordable && x.cost <= S.allowance); if (u && placeOrder(S, u.key, { by: 'ai' })) S.allowance -= u.cost; }
}
export const ledgerK = S => { const L = S.ledger; if (!L) return 0; const cap = hasNode(S, 'ledger') ? 0.3 : LEDGER.cap; return cap * (1 - Math.exp(-L.t / LEDGER.tau)); };
const progressSave = S => ({ goals: (S.goals || []).filter(g => !g.done).map(g => ({ ...g })), saving: S.saving || { on: true }, armoury: S.armoury ? JSON.parse(JSON.stringify(S.armoury)) : null, book: S.book ? JSON.parse(JSON.stringify(S.book)) : null,
  ledger: S.ledger || null, rank: S.rank || null, fameLoss: S.fameLoss ? { ...S.fameLoss, t: S.fameLoss.t - S.t } : null, revenge: S.revenge ? { ...S.revenge, t: S.revenge.t - S.t } : null, titles: S.titles || {}, retired: S.retired || {}, counselLog: S.counselLog || {}, allowance: S.allowance || 0, yard: S.ship.yard || [], round10: 1 });
function progressLoad(S, d) {
  S.goals = Array.isArray(d.goals) ? d.goals.filter(g => g && goalParse(g.key)).map(g => ({ ...g, name: goalParse(g.key).name, opts: g.opts || {} })) : []; S.saving = d.saving || { on: true };
  if (d.armoury) S.armoury = { proof: {}, open: {}, threats: {}, ...d.armoury }; if (d.book) S.book = { ...bookState(S), ...d.book }; if (d.ledger) S.ledger = d.ledger;
  S.retired = d.retired || {}; S.counselLog = d.counselLog || {}; S.allowance = d.allowance || 0; if (d.rank) S.rank = { xp: 0, n: 0, got: {}, ...d.rank }; S.titles = d.titles || {}; S.fameLoss = d.fameLoss ? { ...d.fameLoss, t: (S.t || 0) + d.fameLoss.t } : null; S.revenge = d.revenge ? { ...d.revenge, t: (S.t || 0) + d.revenge.t } : null;
  for (const g of S.goals) if (typeof g.id === 'number' && g.id >= UID) UID = g.id + 1;
}
// small things the hooks in the older code read
const KILL_ORDER = { p_jammer: 1, p_bomber: 1, p_carrier: 1, p_missileboat: 1 };
const ESCORT_PER_DPS = OUTFITS.turret_blaster_1.cost / (OUTFITS.turret_blaster_1.dmg / OUTFITS.turret_blaster_1.reload); // credits a point of turret dps costs at the cheapest
const fleetMaxOf = S => (hasNode(S, 'loneWolf') ? 0 : WORLD.fleetMax + rankFleet(S) + homeLv(S, 'office') + (hasNode(S, 'secondInCommand') ? BOOK.nodes.secondInCommand.k : 0) + (hasNode(S, 'admiral') ? BOOK.nodes.admiral.k : 0));
const possessive = w => (w === 'Aurelian' ? 'the Aurelians\'' : /s$/.test(w) ? `the ${w}'` : `the ${w}'s`);
// Player text at source: "an" before a vowel-sounding proper name, a word not doubled ("Aurelian Aurelian Wasp"), a speaker not named twice.
function tidyText(t) { if (typeof t !== 'string') return t; return t.replace(/\b([Aa]) (?=[AEIO][a-z])/g, (m, a) => a + 'n ').replace(/\b([A-Z][a-z]+) \1\b/g, '$1').replace(/\b([Tt]he) the\b/g, '$1').replace(/\b[Tt]he ([A-Z][a-z]+ the [A-Z])/g, '$1').replace(/(?<=[a-z,:] )(?<![Tt]he |[Aa] )((?:First|Second|Third|Fourth|Fifth|Sixth|Seventh|Eighth|Ninth|Tenth) (?:Squadron|Wing|Fleet|Flotilla|Picket|Division))\b/g, 'the $1').replace(/^([^:"]{3,48}): \1: /, '$1: '); }
function armInit(S) { const st = armState(S); for (const fam of Object.keys(ARMOURY)) st.open[fam] = Math.max(st.open[fam] || 0, armLive(S, fam)); }

// ================================================================ round ten, second slice: the captain's rank (XP), hull licences, nation titles, renown
// S.rank = { xp, n, got: { n: t } }: one XP track. A point of XP is a second of what the ship is meant to earn (stageRate), so a trader, a hunter and an
// explorer climb at the pace of their own trade; one event counts for at most RANK.capSecs. Kills add their class's threat, standing gains and story
// beats add a fixed amount. Ranks reset at the Far Gate and come faster in later galaxies (RANK.galaxyK). Every rank-up opens something: a Book Mark,
// and at set ranks a hull licence, an escort slot, a hangar berth or a Teller order.
function rankState(S) { return S.rank || (S.rank = { xp: 0, n: 0, got: {} }); }
const rankNeed = (S, n) => (n <= 0 ? 0 : n > RANK.xp.length ? Infinity : Math.round(RANK.xp[n - 1] * Math.pow(RANK.galaxyK, S.galIndex || 0)));
export function rankOf(S) { return rankState(S).n; }
function xpGain(S, secs, why) {
  if (!(secs > 0) || !Number.isFinite(secs)) return; const R = rankState(S); R.xp += Math.min(secs, RANK.capSecs);
  while (R.n < RANK.xp.length && R.xp >= rankNeed(S, R.n + 1)) rankUp(S);
}
// what a rank opens, in words the interface can list ([{ kind, id, name }])
function rankOpens(n) {
  const out = [{ kind: 'mark', id: 'mark', name: 'a skill point for the Captain\'s Book' }];
  for (const [k, r] of Object.entries(RANK.hulls)) if (r === n) out.push({ kind: 'hull', id: k, name: `licence: the ${SHIPS[k].name}` });
  if (RANK.escort.includes(n)) out.push({ kind: 'escort', id: 'escort', name: 'one more escort in the fleet' });
  if (RANK.berth.includes(n)) out.push({ kind: 'berth', id: 'berth', name: 'one more berth in the hangar' });
  for (const [k, r] of Object.entries(RANK.orders)) if (r === n) out.push({ kind: 'order', id: k, name: RANK.orderNames[k] || k });
  return out;
}
function rankUp(S) {
  const R = rankState(S); R.n++; R.got[R.n] = S.t; const name = RANK.names[R.n], opened = rankOpens(R.n);
  bookState(S).marks += 1; bookState(S).earned += 1;
  S.fx.push({ type: 'rankUp', n: R.n, name, opened }); S.stats.rankUps = (S.stats.rankUps || 0) + 1;
  { const L = opened.map(o => o.kind === 'hull' ? `the licence for the ${SHIPS[o.id].name}` : o.name), list = L.length > 1 ? `${L.slice(0, -1).join(', ')} and ${L[L.length - 1]}` : L[0] || ''; logMsg(S, list ? `Captain's rank: ${name}. It brings ${list}.` : `Captain's rank: ${name}.`, 'info'); } // (round fourteen: one sentence)
}
// a hull's licence: null when the captain may buy her, else the words of what she waits for
function hullLicence(S, k) { const r = RANK.hulls[k]; return r && rankState(S).n < r ? `Captain rank ${r} (${RANK.names[r]}; you: ${rankState(S).n})` : null; }
const rankFleet = S => RANK.escort.filter(n => rankState(S).got[n] != null).length; // (capacity from ranks risen to, not a rank set by hand)
const rankBerths = S => RANK.berth.filter(n => rankState(S).got[n] != null).length;
function rankInfo(S) {
  const R = rankState(S), n = R.n, next = n < RANK.xp.length ? rankNeed(S, n + 1) : null;
  return { n, name: RANK.names[n], xp: Math.floor(R.xp), next, toNext: next == null ? 0 : Math.max(0, Math.ceil(next - R.xp)), from: rankNeed(S, n), p: next == null ? 1 : clamp((R.xp - rankNeed(S, n)) / Math.max(1, next - rankNeed(S, n)), 0, 1), opens: next == null ? [] : rankOpens(n + 1), nextName: RANK.names[n + 1] || null,
    ladder: RANK.names.map((nm, i) => ({ n: i, name: nm, xp: rankNeed(S, i), opens: i ? rankOpens(i) : [] })) };
}
// ---- nation titles: each nation's own words for Known / Trusted / Honoured, a stipend a day while held; lost (fx rankLost) when standing falls below the band
function titleOf(S, gov) { const T = NATION_TITLES[gov]; if (!T) return null; const r = S.rep[gov] ?? 0; let i = -1; RANK.bands.forEach((b, j) => { if (r >= b) i = j; }); return i >= 0 ? { gov, tier: i, band: RANK.bands[i], title: T[i] } : null; }
function titleTick(S) {
  const held = S.titles || (S.titles = {});
  for (const g of LAW_GOVS) { const t = titleOf(S, g), was = held[g]; const now = t ? t.tier : -1;
    if (now > (was ?? -1)) { held[g] = now; if (S.t > 1) { S.fx.push({ type: 'rankGained', gov: g, tier: now, title: t.title }); logMsg(S, `${GOVS[g].name} names you ${t.title}. A stipend of ${fmt(titleStipend(S, now))} a day comes with it.`, 'rep'); } }
    else if (was != null && now < was) { S.fx.push({ type: 'rankLost', gov: g, tier: was, title: NATION_TITLES[g][was] }); logMsg(S, `${GOVS[g].name} takes back the title ${NATION_TITLES[g][was]}.`, 'rep'); if (now < 0) delete held[g]; else held[g] = now; } }
}
const titleStipend = (S, tier) => Math.round(stageRate(S) * RANK.stipend[tier]);
function titleDay(S) { let pay = 0; for (const [g, tier] of Object.entries(S.titles || {})) pay += titleStipend(S, tier); if (pay > 0) earn(S, pay, 'stipend'); }
// ---- renown: how far your name reaches (fame, from rank) and how a people feel about it (regard, from standing; for pirates, kills against mercy)
function renownOf(S, gov) {
  const fame = fameNow(S), word = wordOf(fame); // (fame less what a defeat cost: fameNow)
  let regard;
  if (gov === 'pir') { const k = (S.stats.kills || 0), mercy = (S.record.captures || 0) + (S.record.tributePaid ? 5 : 0); regard = clamp((S.rep.pir ?? -30) / 60 - Math.log10(1 + k) * 0.25 + Math.min(0.3, mercy * 0.01), -1, 1); }
  else regard = clamp((S.rep[gov] ?? 0) / 50, -1, 1);
  const mood = regard >= 0.6 ? 'love' : regard >= 0.2 ? 'respect' : regard > -0.2 ? 'wary' : regard > -0.6 ? (gov === 'pir' ? 'fear' : 'wary') : (gov === 'pir' ? 'fear' : 'hate');
  return { gov, fame: +fame.toFixed(2), regard: +regard.toFixed(2), word, mood };
}
// On entering a system: past 'known', its people react (fx renownArrive, once a system entry); pirates who fear you may break off (fx renownAct flee).
function renownArrive(S) {
  renownSpace(S);
  const sys = sysOf(S), gov = sys.gov, R = renownOf(S, gov); if (R.word === 'unknown') return;
  S.fx.push({ type: 'renownArrive', sys: sys.id, gov, mood: R.mood, word: R.word, people: sys.people || null });
  const P = renownOf(S, 'pir'); if (P.mood !== 'fear') return;
  const fled = []; for (const e of S.ents) if (e.team === 'pirate' && !e.dead && !e.mission && !e.nem && !e.rival && (e.species === 'raptor' ? false : S.rng() < RANK.flee * P.fame)) {
    e.ai.leave = true; e.hostileP = false; e.truce = true; rAct(S, 'flee', e, { quiet: true }); fled.push(e); emg(S, 'renown-flee', 30);
  }
  if (fled.length) ractLine(S, 'flee', fled[0], fled[0].species || 'human', fled.length, ''); // (one line for all who break off on arrival)
}

// ================================================================ round ten, renown (docs/PROGRESSION.md §10): how far the name reaches and what each people does about it
// Fame is the captain's rank share less what a defeat cost (S.fameLoss, decaying over RENOWN.lossT, given back at once by beating that crew).
// Regard is per people (renownOf). The effects are modest and scaled by fame; each people's own effect follows its doctrine's echo.
function fameNow(S) {
  const base = clamp(rankState(S).n / RANK.xp.length, 0, 1), L = S.fameLoss;
  const lost = L ? L.amount * Math.max(0, 1 - (S.t - L.t) / RENOWN.lossT) : 0; if (L && lost <= 0) S.fameLoss = null;
  return clamp(base - lost, 0, 1);
}
const wordOf = f => (f >= RANK.fame[2] ? 'legend' : f >= RANK.fame[1] ? 'famed' : f >= RANK.fame[0] ? 'known' : 'unknown');
const loved = (S, gov) => { const R = renownOf(S, gov); return R.word !== 'unknown' && R.mood === 'love' ? R.fame : 0; };
const hated = (S, gov) => { const R = renownOf(S, gov); return R.word !== 'unknown' && R.mood === 'hate' ? R.fame : 0; };
const feared = S => { const R = renownOf(S, 'pir'); return R.word !== 'unknown' && R.mood === 'fear' ? R.fame : 0; };
const nationOfPeople = sp => (sp && PEOPLES[sp] ? PEOPLES[sp].nation : null);
// (round eleven: the people is the one acting, extra.people before the ship's own; and the writer's line renown.<people>.<kind>.<mood>, with `fallback` when it has none)
const RACT_MOOD = { flee: 'fear', salvage: 'love', fuel: 'love', sting: 'love', warn: 'love', scatter: 'hate', yield: 'fear', cold: 'fear', shadow: 'hate' };
function rAct(S, kind, e, extra = {}) {
  const { fallback, quiet, ...rest } = extra, people = extra.people || (e && e.species) || 'human';
  S.fx.push({ type: 'renownAct', kind, ...rest, people, e: e || null }); S.stats.renownActs = (S.stats.renownActs || 0) + 1;
  if (!quiet) ractLine(S, kind, e, people, extra.n, fallback);
}
function ractLine(S, kind, e, people, n, fallback) { if (kind === 'greet') return; const mood = kind === 'seek' ? renownOf(S, 'pir').mood : RACT_MOOD[kind]; if (mood) tell(S, `renown.${people || 'human'}.${kind}.${mood}`, { name: e ? shipName(e) : '', n: n ?? 1, system: sysOf(S).name }, fallback || '', 'info'); }
// a port's price for a captain it loves (money back) or hates (a surcharge): a share of the cost, read inside rebate()
function renownDeal(S, gov) { if (!gov || gov === 'pir' || gov === 'none') return 0; const l = loved(S, gov), h = hated(S, gov); return l ? RENOWN.deal[0] * l : h ? -RENOWN.deal[1] * h : 0; }
// raids on a feared captain come less often; the Oolan drift toward a bright name
function renownSpawnK(S) { const f = feared(S), sys = sysOf(S); return (1 + RENOWN.fearRaid * f) * (sys.people === 'jelly' ? 1 - RENOWN.drift * fameNow(S) : 1); }
// On arrival (with renownArrive): love greets nothing in space; notoriety scatters the merchants; the Mesket who love you show where their kin lie cold
function renownSpace(S) {
  const sys = sysOf(S), gov = sys.gov, h = hated(S, gov);
  if (h) { let n = 0; for (const e of S.ents) if (e.role === 'trader' && !e.dead && !e.mission && !e.convoy && S.rng() < RENOWN.scatter * h) { e.ai.leave = true; n++; } if (n) rAct(S, 'scatter', null, { gov, n, people: sys.people || null }); }
  renownShadow(S);
  if (loved(S, 'reb')) for (const e of S.ents) if (e.species === 'lizard' && e.team === 'pirate' && e.ai && e.ai.lurk && !e.scanned) { e.scanned = true; rAct(S, 'warn', e, { gov: 'reb' }); }
  const a = loved(S, 'aur'); if (a && (sys.gov === 'aur' || sys.people === 'avian') && S.ship.fuel < S.ship.d.fuel * 0.4) { S.ship.fuel = S.ship.d.fuel; rAct(S, 'fuel', null, { gov: 'aur', people: 'avian', fallback: 'A Sirren courier comes alongside and tops up the tanks. It will not take payment.' }); }
}
// In port: a people who love you greet you (once an hour a port), and a Kessin port that loves you waives its fee (dockActions reads it)
function renownDock(S, pl) {
  const l = loved(S, pl.gov), G = S.greeted || (S.greeted = {});
  if (l && S.t - (G[pl.id] ?? -1e9) > RENOWN.greetEvery) { G[pl.id] = S.t; rAct(S, 'greet', null, { gov: pl.gov, planet: pl.id, people: pl.people || null }); tell(S, `renown.greet.${pl.people || 'human'}`, { planet: pl.name, gov: pl.gov, word: renownOf(S, pl.gov).word }, `There are people on the pad at ${pl.name}. They have heard of you.`, 'rep'); }
}
// Every five seconds in space: the Rhask come looking for a famous captain; Tolm crews mark a famous hull as their shell; the Oolan who love you sting your pursuers.
function renownTick(S) {
  if (S.mode !== 'space' || S.t < (S.graceT || 0) || S.t < (S.crossingT || 0)) return;
  const f = fameNow(S), w = wordOf(f), sh = S.ship;
  for (const e of S.ents) if (!e._rn && e.team === 'pirate' && !e.dead) { e._rn = 1;
    if (e.species === 'crust' && (w === 'famed' || w === 'legend') && S.rng() < RENOWN.shell * f) { e.shellClaim = true; e.target = sh; e.hostileP = true; rAct(S, 'seek', e, { why: 'shell' }); }
    if (e.glory && !e._gl) { e._gl = 1; e.bounty = Math.round(e.bounty * (1 + RENOWN.glory * f)); } }
  if ((w === 'famed' || w === 'legend') && S.t > (S.rhaskT || 0) && !S.ents.some(e => e.species === 'raptor' && e.team === 'pirate' && !e.dead) && S.rng() < RENOWN.rhaskHunt * f * 5 / 60) {
    S.rhaskT = S.t + RENOWN.rhaskCd; S.nextSp = 'raptor'; const n0 = S.ents.length, e = spawnPirate(S, null, null, {}); S.nextSp = null;
    const pack = S.ents.slice(n0).filter(x => x.team === 'pirate'); for (const x of pack) { x.glory = true; x.target = sh; x.hostileP = true; } if (pack.length || e) rAct(S, 'seek', pack[0] || e, { why: 'glory', n: pack.length || 1 });
  }
  renownFear(S); renownCold(S);
  const o = loved(S, 'ool'); if (o && S.ap.flee && S.t > (S.oolT || 0)) { const c = S.ents.find(x => !x.dead && hostileToPlayer(S, x) && dist(x, sh) < 1500 && !x.drone); if (c) { S.oolT = S.t + RENOWN.oolanCd; c.ionT = S.t + 4; c.ionSys = 'engines'; S.fx.push({ type: 'ion', e: c, sys: 'engines', t: 4, x: c.x, y: c.y, own: false, why: 'renown' }); rAct(S, 'sting', c, { people: 'jelly', gov: 'ool' }); } }
}
// ---- round eleven, renown (PROGRESSION §10, the unbuilt part; modest numbers, every one scaled by fame through loved / hated / feared)
// Fear: a beaten-up pirate crew strikes its colours unasked (the ordinary surrender hail). The Mesket set a cold ambush for a captain the outlaws fear.
function renownFear(S) {
  const f = feared(S); if (!f || !S.fight || S.hail) return;
  for (const e of S.ents) if (e.team === 'pirate' && !e.dead && !e.disabled && !e._yield && !e.nem && !e.dread && !e.mission && !e.boss && !e.siege && !e.duel && e.species !== 'raptor' && e.hull < e.hullMax * 0.35 && hostileToPlayer(S, e)) {
    e._yield = 1; if (S.rng() < RENOWN.yield * f && surrenderHail(S, e)) { rAct(S, 'yield', e); return; } }
}
function renownCold(S) {
  const f = feared(S), sys = sysOf(S), sh = S.ship; if (!f || sys.people !== 'lizard' || S.t < (S.coldT || 0) || S.fight || S.ents.some(e => e.team === 'pirate' && !e.dead && e.species === 'lizard')) return;
  if (S.rng() > RENOWN.cold * f * 5 / 60) return;
  S.coldT = S.t + RENOWN.coldCd; S.nextSp = 'lizard'; const n0 = S.ents.length, e0 = spawnPirate(S, null, null, {}); S.nextSp = null;
  const crew = S.ents.slice(n0).filter(x => x.team === 'pirate'); if (!crew.length && e0) crew.push(e0); if (!crew.length) return;
  const sp = Math.hypot(sh.vx || 0, sh.vy || 0), a = sp > 20 ? Math.atan2(sh.vy, sh.vx) : sh.ang || 0;
  crew.slice(0, 4).forEach((e, i) => { const off = (i % 2 ? 1 : -1) * (250 + 200 * (i >> 1)); e.x = sh.x + Math.cos(a) * 1600 - Math.sin(a) * off; e.y = sh.y + Math.sin(a) * 1600 + Math.cos(a) * off; e.vx = e.vy = 0; e.ang = a + Math.PI;
    e.ai.lurk = true; e.ai.lurkT = S.t + 12 * SPECIES_DOCTRINE.lizard.lurkK; e.ambush = true; e.holdFire = true; e.target = sh; e.coldSet = true; });
  rAct(S, 'cold', crew[0], { people: 'lizard', n: crew.length });
}
// Notoriety: a nation that hates you sends a patrol in behind you, making for where you are going.
function renownShadow(S) {
  const sys = sysOf(S), gov = sys.gov, h = hated(S, gov); if (!h || !LAW_GOVS.includes(gov) || S.t < (S.shadowT || 0) || S.rng() > RENOWN.shadow * h) return;
  S.shadowT = S.t + RENOWN.shadowCd; const e = spawnPatrol(S, gov, 'patrol', { solo: true }); if (!e) return;
  const g = S.ap.goal && S.ap.goal.planet != null ? planetById(S, S.ap.goal.planet) : null; e.shadow = true; e.ai.dest = g ? { x: g.x, y: g.y } : { x: S.ship.x, y: S.ship.y };
  rAct(S, 'shadow', e, { gov, people: sys.people || null, fallback: `A ${GOVS[gov].short} patrol has come in behind us, and it is making for where we are going.` });
}
// ---- backup calls: an outclassed crew radios for help against a famous captain. One call a fight; the caller is marked (e.caller) with S.backup.eta;
// killing or disabling it, an ion hit on it, or an EMP from the flagship with it in reach cuts the call (fx backupCut). The Oolan never call; they drift.
function backupTick(S) {
  const B = S.backup, sh = S.ship;
  if (B) {
    const e = B.e, emp = (sh.empT || 0) !== B.emp0 && dist(sh, e) < (COMBAT.weapons.emp.r[Math.max(0, (sh.d.emp || 1) - 1)] || 0);
    const by = e.dead ? 'kill' : e.disabled || e.captured || e.yielded ? 'disabled' : S.t < (e.ionT || 0) ? 'ion' : emp ? 'emp' : S.mode !== 'space' || S.sysId !== B.sys ? 'left' : null;
    if (by) { S.backup = null; e.caller = false; S.fx.push({ type: 'backupCut', e, by, people: B.people }); if (by !== 'left') { tell(S, `renown.${B.people || 'human'}.cut`, { name: shipName(e) }, `The ${shipName(e)}'s call is cut off.`, 'combat'); xpGain(S, RANK.killSecs, 'cut'); } return; }
    if (S.t >= B.eta) {
      S.backup = null; e.caller = false; const n0 = S.ents.length, ships = [];
      for (let i = 0; i < B.n; i++) { S.nextSp = B.people === 'human' ? null : B.people; const p = spawnPirate(S, B.people === 'human' && i === 0 ? clamp(pirateTier(S) + 1, 1, 5) : null, null, { single: B.people !== 'raptor' }); S.nextSp = null; if (p) ships.push(p); }
      for (const p of S.ents.slice(n0)) if (p.team === 'pirate' && !ships.includes(p)) ships.push(p);
      for (const p of ships) { p.backup = true; p.target = sh; p.hostileP = true; }
      S.fx.push({ type: 'backupArrive', ships, people: B.people, n: ships.length }); tell(S, `renown.${B.people || 'human'}.arrive`, { name: shipName(e), n: ships.length }, `${ships.length} more come in on the ${shipName(e)}'s call.`, 'combat');
    }
    return;
  }
  const F = S.fight; if (!F || F.callRolled || S.t < (S.backupCd || 0) || S.mode !== 'space') return; F.callRolled = true;
  const f = fameNow(S), w = wordOf(f); if (w === 'unknown' || w === 'known') return;
  const p0 = powerOf(sh.d), e = S.ents.find(x => x.team === 'pirate' && !x.dead && !x.disabled && !x.drone && !x.mission && !x.nem && hostileToPlayer(S, x) && dist(x, sh) < 1800 && x.species !== 'jelly' && powerOf(x.d) < p0 * RENOWN.outclassed);
  if (!e || S.rng() > RENOWN.call * f) return;
  const n = w === 'legend' ? 2 + (S.rng() < 0.5 ? 1 : 0) : 1, eta = S.t + RENOWN.callEta[0] + S.rng() * (RENOWN.callEta[1] - RENOWN.callEta[0]);
  S.backup = { e, n, eta, people: e.species || 'human', sys: S.sysId, emp0: sh.empT || 0 }; e.caller = true; S.backupCd = S.t + RENOWN.callCd;
  S.fx.push({ type: 'backupCall', e, people: e.species || 'human', n, eta: Math.round(eta - S.t) }); tell(S, `renown.${e.species || 'human'}.call`, { name: shipName(e), n }, `The ${shipName(e)} is calling for help. Kill it, or knock its signal out, before they come.`, 'combat');
}
// ---- defeat through renown: a loss costs fame and regard with the people who saw it; the victor becomes a name; a rival or nemesis who beats a famous captain opens a revenge thread
function renownDefeat(S, by) {
  const f = fameNow(S), w = wordOf(f); if (w === 'unknown' || !by) return;
  const away = !S.manual && (S.realT || 0) - (S.lastHandRT ?? -1e9) > RENOWN.awayHalf, k = clamp(powerOf(S.ship.d) / Math.max(1, powerOf(by.d)), 1, 3);
  const amount = Math.min(RENOWN.lossMax, RENOWN.loss * f * k * (away ? 0.5 : 1)), prev = S.fameLoss ? S.fameLoss.amount * Math.max(0, 1 - (S.t - S.fameLoss.t) / RENOWN.lossT) : 0;
  S.fameLoss = { amount: Math.min(RENOWN.lossMax, prev + amount), t: S.t, by: shipName(by), id: by.id };
  const gov = nationOfPeople(by.species) || (by.gov !== 'pir' ? by.gov : null), sg = sysOf(S).gov;
  for (const g of new Set([gov, sg].filter(x => x && LAW_GOVS.includes(x)))) repAdd(S, g, -RENOWN.repLoss * f);
  S.fx.push({ type: 'renownLost', gov: gov || sg, amount: +amount.toFixed(3), by: shipName(by), people: by.species || null, mood: renownOf(S, gov || sg).mood });
  tell(S, `renown.lost.${renownOf(S, gov || sg).mood}`, { name: shipName(by), word: w }, `Word of it will go round: the ${SHIPS[S.ship.type].name} struck to the ${shipName(by)}.`, 'rep');
  const nem = by.nem || (S.nemeses || []).find(n => n.name === by.name);
  if (nem) { nem.fame = Math.max(nem.fame || 0, f); nem.bountyK = 1 + RENOWN.nemBounty * f; nem.extra = w === 'legend' ? 2 : w === 'famed' ? 1 : 0; S.fx.push({ type: 'nemesisRisen', nem: nem.name, fame: +f.toFixed(2), bounty: +nem.bountyK.toFixed(2) }); tell(S, 'nemesis.risen', { name: nem.name }, `${nem.name} will dine out on this. Their crew will grow, and so will the price on them.`, 'combat'); }
  if ((nem || by.rival || by.duel) && (w === 'famed' || w === 'legend')) { S.revenge = { name: nem ? nem.name : shipName(by), nem: nem ? nem.id : null, rival: !!(by.rival || by.duel), sys: S.sysId, sysName: sysOf(S).name, t: S.t }; S.fx.push({ type: 'revenge', nem: S.revenge.name, result: 'open', sys: S.sysId }); logMsg(S, `Teller: the ${S.revenge.name} was last seen in ${S.revenge.sysName}. I'll keep an eye out.`, 'combat'); }
}
// a risen nemesis comes back bigger and richer, and taunts a captain who owes it a beating
function nemesisRisenSpawn(S, e) {
  const nem = e.nem; if (!nem || !nem.fame) return;
  if (nem.bountyK) e.bounty = Math.round(e.bounty * nem.bountyK);
  for (let i = 0; i < (nem.extra || 0); i++) { const f = spawnPirate(S, clamp(nem.tier || 1, 1, 5), null, { single: true, force: true }); if (f) { f.name = null; f.x = e.x + 140 * (i + 2); f.y = e.y - 80; joinSquad(S, f, e); } }
  if (S.revenge && S.revenge.nem === nem.id) { S.revenge.sys = S.sysId; S.revenge.sysName = sysOf(S).name; S.revenge.seenT = S.t; TXT = S; const text = loreLine('nemesis.taunt.famous', { ...spk(S, e), name: nem.name, ship: SHIPS[S.ship.type].name, system: sysOf(S).name }, `"Still flying that ${SHIPS[S.ship.type].name}? They're still telling it in every bar from here to the Gate."`);
    if (text && !S.hail) openHail(S, { kind: 'taunt', what: 'famous', ent: e, from: shipName(e), gov: e.gov, text, options: [{ id: 'ok', label: 'Close the channel' }] }); }
}
function nemesisRisenDead(S, tgt) {
  const nem = tgt.nem; if (!nem || !nem.fame) return;
  if (S.fameLoss) S.fameLoss = null; xpGain(S, RANK.beatSecs, 'revenge'); markEarn(S, `revenge on ${nem.name}`, 1, 'revenge:' + nem.id);
  S.fx.push({ type: 'revenge', nem: nem.name, result: 'won' }); if (S.revenge && S.revenge.nem === nem.id) S.revenge = null;
}

// ---------------------------------------------------------------- main step
export function step(S, realDt) {
  if (S.paused) return;
  let remaining = realDt * S.speed;
  while (remaining > 1e-6) {
    const dt = Math.min(remaining, 1 / 30); remaining -= dt;
    tick(S, dt);
  }
  if (TALE) TALE.flush(S); // [story hook] the story reads this step's last fx before the renderer empties them
}
function tick(S, dt) {
  S.t += dt; S.day += dt / 90; // a day is 90 s; markets drift with it
  S.realT = (S.realT || 0) + dt / Math.max(1, S.speed || 1); // (round ten: the card budget counts real seconds)
  S.income.win += dt;
  if (S.income.win >= 20) {
    const r = S.income.acc / S.income.win;
    S.income.rate = S.income.rate ? S.income.rate * 0.8 + r * 0.2 : r;
    // a slow average (about ten minutes) for offline earnings: one fat bounty should not set the rate
    S.income.slow = S.income.slow ? S.income.slow + (r - S.income.slow) * (S.income.win / 600) : r * 0.5;
    // and the same slow average of what the ship gets up to, for the "while you were away" list
    const st = S.stats, ev = S.income.ev || (S.income.ev = { jumps: 0, jobs: 0, kills: 0 }), last = S.income.last || (S.income.last = { jumps: st.jumps, jobs: st.jobs, kills: st.kills });
    for (const k of ['jumps', 'jobs', 'kills']) { ev[k] += ((st[k] - last[k]) / S.income.win - ev[k]) * (S.income.win / 600); last[k] = st[k]; }
    repAvg(S, S.income.win); hullK(S, r);
    S.income.acc = 0; S.income.win = 0;
  }
  // market recovery
  if (S.t % 5 < dt) for (const s of S.gal.systems) for (const p of s.planets) if (p.sat) for (const k in p.sat) p.sat[k] *= 0.97;
  // the world's slow clocks run whether we are in port or not
  const day = Math.floor(S.day);
  if (day !== S.dayN) { S.dayN = day; fleetUpkeep(S); tributeDay(S); hangarDay(S); titleDay(S); }
  S.worldT = (S.worldT || 0) + dt;
  if (S.worldT >= 5) { repDecay(S, S.worldT); progressTick(S, S.worldT); pirateWorld(S, S.worldT); S.worldT = 0; eventTick(S); quietTalk(S); if (S.haggle && S.t > S.haggle.until) S.haggle = null; offerTick(S); if (S.haggle && !S.manual && orders(S).haggle !== 'take') act.haggle(S, S.standing.haggle === 'eager' ? (S.haggle.mood === 'eager' ? 'press' : 'take') : S.standing.haggle); }
  if (S.mode === 'space' && !(S.firstBlood && S.firstBlood.done)) firstBloodTick(S, dt); // round fourteen: one real danger in the first half hour
  if (S.t >= (S.bookOrderT || 0)) bookOrderTick(S); // round fourteen: the Book order spends Marks only when the captain set it
  if (S.hailHeld) hailHeldTick(S); // round fourteen: a story card held over the loss of a ship comes back once she is in a ship again
  if (TALE) TALE.tick(S, dt); // [story hook] beat triggers, the Notice clock, cards that answer themselves
  if (S.goalFor !== S.ship) { updateGoal(S); const rh = S.reach && S.reach.hulls; if (rh && !rh.includes(S.ship.type)) rh.push(S.ship.type); } // a new ship under us, however it came: what we are saving for has changed
  const pool = S.pool = [S.ship, ...S.ents];
  ROCKS_NOW = rocksFor(S); // asteroid fields: this system's rocks, for moveShip and the guns
  if (ROCKS_NOW.length && (S.rockT = (S.rockT || 0) - dt) <= 0) { S.rockT = 0.4; rockSweep(S); }
  if (S.mode === 'docked') {
    S.ap.timer -= dt;
    // the sky goes on without us: traffic comes and goes, patrols and raiders have it out
    for (const e of S.ents) { systemsStep(S, e, dt); aiShip(S, e, dt); stepBays(S, e, dt); }
    stepShots(S, dt); stepMines(S, dt); stepPods(S, dt);
    S.ambT = (S.ambT ?? 10) - dt; if (S.ambT <= 0) { const [lo, hi] = WORLD.ambientEvery; S.ambT = lo + S.rng() * (hi - lo); ambientTick(S); }
    for (const e of S.ents) { e.hostile = hostileToPlayer(S, e); e.ally = false; }
    S.ents = S.ents.filter(e => !e.dead);
    if (S.fx.length > 600) S.fx.splice(0, S.fx.length - 300);
    if (S.decision) { const d = S.decision; d.left -= dt / clamp(S.speed || 1, 1, 4); if (d.left <= 0) act.decide(S, d.auto, false); }
    if (S.arrivalHold && S.ap.timer <= 0) { S.arrivalHold = false; if (S.dockedAt) planNext(S, S.dockedAt); }
    if (S.ap.timer <= 0 && !S.hold && !S.auto.hold && !S.decision && !(S.handover && S.t < S.handover.until) && !shelterHold(S)) launch(S);
    return;
  }
  // ships
  tickHail(S, dt);
  for (const e of S.ents) { systemsStep(S, e, dt); aiShip(S, e, dt); stepBays(S, e, dt); }
  systemsStep(S, S.ship, dt); stepPlayer(S, dt);
  if (S.mode === 'space') stepBays(S, S.ship, dt);
  stepShots(S, dt); stepMines(S, dt); stepPods(S, dt); fightTick(S, dt); if (S.backup || S.fight) backupTick(S); // (round ten: backup calls)
  if (S.fight && S.ship.hull < S.ship.hullMax * 0.5) S.fight.lowHull = true;
  S.encT = (S.encT ?? 1) - dt; if (S.encT <= 0 && S.mode === 'space') { S.encT = 1; encounterTick(S); }
  S.ambT = (S.ambT ?? 10) - dt; if (S.ambT <= 0 && S.mode === 'space') { const [lo, hi] = WORLD.ambientEvery; S.ambT = lo + S.rng() * (hi - lo); ambientTick(S); }
  for (const e of pool) { e.hostile = e !== S.ship && !isMine(S, e) && hostileToPlayer(S, e); e.ally = !!e.escort || !!e.convoy || !!e.mine; }
  const rn = ratingName(S.stats.kills); if (rn !== S.ratingNow) { if (S.ratingNow) { S.fx.push({ type: 'rating', name: rn }); tell(S, 'log.rating', { rank: rn }, '', 'combat'); } S.ratingNow = rn; }
  // pirate reinforcements: steady for a ship passing through, brisk for a hunter working the system
  S.spawnT -= dt;
  if (S.spawnT <= 0 && S.mode === 'space') {
    const sys = sysOf(S), patrol = !!(S.ap.goal && S.ap.goal.patrol) && !S.manual;
    S.spawnT = (patrol ? (12 + S.rng() * 12) * COMBAT.patrolSpawnK : 20 + S.rng() * 30) * COMBAT.spawnK * (patrol ? 1 : nodeK(S, 'longSight', 1)) * renownSpawnK(S);
    const live = S.ents.filter(e => e.team === 'pirate' && !e.dead).length;
    // (thin lanes: fewer raiders make the long crossing)
    if (sys.danger > 0.15 && live < (patrol ? 2 : 1) + sys.danger * 2.5 && S.rng() < ((patrol ? 0.6 : 0.35) + sys.danger * 0.6) * (hasTrait(S, 'sparse') ? WORLD.sparsePirates : 1)) {
      // the next pirate to turn up may be one that has met us before
      if (!(S.nemeses && S.nemeses.length && S.t > (S.graceT || 0) && !pirFriend(S) && S.rng() < COMBAT.nemesisChance && nemesisReturn(S))) spawnPirate(S, null, null, { ambush: !!sys.nebula && S.rng() < 0.35 });
    }
    spawnBounties(S);
  }
  if (S.fx.length > 600) S.fx.splice(0, S.fx.length - 300); // nothing is drawing (headless, or a hidden tab)
  S.ents = S.ents.filter(e => !e.dead);
  if (S.ship.hull <= 0 && S.mode === 'space') playerDied(S);
  if (S.ap.phase === 'jumping' && S.mode !== 'space') S.ap.phase = 'docked';
}

// ---------------------------------------------------------------- the player's hand
export const act = {
  // asteroid fields: { field, n } for a system (this one by default); n is the rocks in the system we are in, 0 elsewhere
  fieldInfo(S, sysId = S.sysId) { const sys = S.gal.systems[sysId]; return { field: !!sys && fieldOf(S, sys), n: sysId === S.sysId ? rocksFor(S).length : 0 }; },
  setPolicy(S, p) { S.policy = p; S.course = null; S.ap.patrolT = 0; if (S.mode === 'docked') planNext(S, S.dockedAt); else replan(S); tell(S, 'log.orders', { order: p }, `Captain's orders: ${p}.`, 'info'); },
  plotCourse(S, sid) {
    const p = bfsPath(S.gal, S.sysId, sid); if (!p) return false;
    S.course = p.slice(1); S.manual = false;
    if (S.mode === 'docked') planNext(S, S.dockedAt); else { S.ap.route = p.slice(1); S.ap.goal = { sys: sid }; S.ap.plan = S.ap.note = `Plotted course for ${S.gal.systems[sid].name}`; }
    tell(S, 'log.course', { system: S.gal.systems[sid].name, n: p.length - 1 }, `Course plotted for ${S.gal.systems[sid].name} (${p.length - 1} jump${p.length > 2 ? 's' : ''}).`, 'info'); return true;
  },
  clearCourse(S) { S.course = null; if (S.mode === 'docked') planNext(S, S.dockedAt); },
  takeHelm(S) { if (S.mode !== 'space') return; S.helmEdge = { on: true, dmg: WORLD.helmDmg, evade: WORLD.helmEvade, dealt: (S.helmEdge || {}).dealt || 0, spared: (S.helmEdge || {}).spared || 0 }; S.manual = true; S.ap.phase = 'fly'; S.ap.note = 'You have the helm'; },
  release(S) { if (S.helmEdge) S.helmEdge.on = false; S.manual = false; S.helmLanded = false; S.ap.note = 'Autopilot engaged'; replan(S); },
  launchNow(S) { if (S.mode === 'docked') { S.hold = false; S.ap.timer = 0; } },
  toggleHold(S) { S.auto.hold = !S.auto.hold; if (!S.auto.hold && S.mode === 'docked') S.ap.timer = 1; },
  buyOutfit, sellOutfit, buyShip(S, k, opt) { if (hullLicence(S, k)) { S.fx.push({ type: 'refused', what: 'hull', id: k, why: hullLicence(S, k) }); return false; } return buyHull(S, k, { tradeIn: true, by: 'captain', ...(opt || {}) }); }, buyRefit, refitCost, // (round ten: the captain's licence holds on every player path; tests and harnesses stage hulls with _t.buyHull)
  // refits are shipyard work
  canRefit(S) { return S.mode === 'docked' && !!(S.dockedAt && S.dockedAt.services && S.dockedAt.services.ship); },
  buyCargo(S, id, tons) { return S.mode === 'docked' ? buyCargo(S, S.dockedAt, id, tons) : 0; },
  sellAll(S) { if (S.mode === 'docked') sellCargo(S, S.dockedAt); },
  accept(S, m) { return acceptMission(S, m); },
  abandon(S, m) { S.missions = S.missions.filter(x => x !== m); delete S.ship.cargo['m' + m.id]; for (const e of S.ents) if (e.convoy === m) { e.convoy = null; e.ai.leave = true; } },
  // The Rift opens when the story is finished, or (for captains who never finish it) when the
  // galaxy is charted and the flagship is the biggest hull there is.
  canAscend(S) { return S.story.done || (TALE && TALE.storyGate(S) ? TALE.gateOpen(S) : (explored(S) >= 0.8 && hullRank(S.ship.type) >= PLAYER_SHIPS.length - 1)); }, // [story hook] where a chapter has beats the story alone opens the Far Gate; the old road is the rule only in a Reach with none yet
  tale(S) { return TALE ? TALE.state(S) : null; }, taleAnswer(S, beat, opt) { return TALE ? TALE.answer(S, beat, opt, true) : false; }, taleOrder(S, key, v) { return TALE ? TALE.setOrder(S, key, v) : false; }, // [story hook] for the interface
  taleRows(S) { return TALE ? TALE.orderRows(S) : []; }, taleShip(S, id, on) { return TALE ? TALE.shipLift(S, id, on) : false; }, taleGo(S) { return TALE ? TALE.goGate(S) : false; }, taleMove(S) { return TALE ? TALE.moveHome(S) : false; }, taleFine(S, id) { return TALE && TALE.payFine ? TALE.payFine(S, id) : false; }, // [story hook] the story's order lines; a hangar ship on the lift; a course for the Far Gate; a fine that reopens a port closed by regulation (chapter two)
  riftStatus(S) {
    return { open: act.canAscend(S), story: S.story.act, storyActs: STORY.length, storyName: storyArc(S).name, nextTraits: buildTraits(S), charted: explored(S), chartedNeeded: 0.8,
      flagship: hullRank(S.ship.type) >= PLAYER_SHIPS.length - 1, flagshipRank: hullRank(S.ship.type), storyPaused: !S.story.done && pirFriend(S) && !!(storyArc(S).acts[S.story.act] || {}).boss, flagshipName: SHIPS[PLAYER_SHIPS[PLAYER_SHIPS.length - 1]].name };
  },
  // Legacy Stars for crossing now. Depth is what pays: the flagship flown, the refits put into it,
  // the galaxy's number, and (slowly) the kills. Finishing the story pays its 3 separately.
  // (round fourteen: and the run's own depth, on a diminishing curve: credits earned this galaxy, the ships owned, titans felled. legacyParts.)
  starsForAscent(S) { return legacyParts(S).total; },
  gateRecord(S) { return crossingRecord(S); }, // the run as it stands, for the Gate screen's report
  legacyPreview(S) { return legacyParts(S); },
  // picks: Legacy upgrades chosen at the Gate, paid from the stars this crossing brings (bought in order, before anything is left behind).
  ascend(S, picks) {
    if (!act.canAscend(S)) return false;
    if (TALE && !TALE.launch(S)) return false; // [story hook] what goes in the launch (M7) is asked first, as a decision; fx `launchReady` says to call this again
    const rec = crossingRecord(S); // the run as it stands, for the Gate's scene, the ending and the arrival (S.crossing; not saved)
    const gain = act.starsForAscent(S);
    S.stars += gain; S.stats.galaxies++;
    const bought = []; for (const k of Array.isArray(picks) ? picks : []) if (LEGACY[k] && act.buyLegacy(S, k)) bought.push(k);
    { let best = null; for (const b of S.ship.bays) if (b.id && OUTFITS[b.id].kind === 'turret' && (!best || OUTFITS[b.id].cost > OUTFITS[best].cost)) best = b.id; S.heirloom = best; }
    const carried = legacyLv(S, 'tender') ? carryPick(S) : null; // home and hangar stay behind; the Second Keel brings one ship through
    logMsg(S, `You go up through the Far Gate, carrying ${gain} Legacy Stars into a new galaxy.`, 'story');
    S.handoff = true; startGalaxy(S, S.galIndex + 1); S.handoff = false; S.income = { rate: 0, slow: 0, acc: 0, win: 0 };
    if (carried) { carried.id = UID++; S.hangar.push(carried); S.carryId = null; logMsg(S, `The ${carried.name} came through the Far Gate behind you. She is in the hangar at ${S.home.name}.`, 'story'); }
    S.crossingT = S.t + COMBAT.crossingQuiet; S.ap.timer = Math.max(S.ap.timer, COMBAT.crossingQuiet); S.graceT = S.t + COMBAT.crossingQuiet + ECON.grace * 0.3; S.hailCd = S.t + COMBAT.crossingQuiet + 10; S.dilemmaT = S.t + 300; // the crossing is a set piece: no jobs, hails or pirates until it is over
    { const text = STORY_V1 ? safe(() => LORE.epilogue(S.stats.galaxies)) : null; /* [story hook] the old epilogues go with the old arcs */ if (text) { S.epilogue = { n: S.stats.galaxies, text }; logMsg(S, text, 'story'); S.fx.push({ type: 'epilogue', n: S.stats.galaxies, text }); } }
    crossingDone(S, rec, { gain, bought, carried }); S.crossing = rec;
    return gain;
  },
  legacyCost(S, id) { const L = LEGACY[id]; return Math.ceil(L.base * Math.pow(L.mult, legacyLv(S, id))); },
  buyLegacy(S, id) {
    const L = LEGACY[id], lv = legacyLv(S, id), c = act.legacyCost(S, id);
    if (lv >= L.max || S.stars < c) return false;
    S.stars -= c; S.legacy[id] = lv + 1; refreshShip(S.ship, S); return true;
  },
  maxSpeed(S) { return legacyLv(S, 'drift') >= 1 ? 16 : 4; },
  // what the yard would charge for this hull, trade-in and misfit outfits counted
  shipPrice(S, k) { const keep = transferOutfits(k, S.ship.outfits); return Math.round(hullPrice(S, k) - SHIPS[S.ship.type].cost * 0.7 - keep.sold.reduce((a, x) => a + OUTFITS[x].cost * 0.5, 0)); },
  pursePreview(S) { return purseFor(S, S.galIndex + 1); },
  setAuto(S, key, on) { if (!(key in S.auto)) return false; orders(S); S.auto[key] = !!on; orders(S); updateGoal(S); return true; },
  // ---- the bar
  board(S, pl) { pl = pl || S.dockedAt; return pl && pl.inhabited ? boardFor(S, pl) : []; },
  // What they are saying in this bar: { text, kind, sys, planet }. It is true, and hearing it marks the chart.
  rumour(S, pl) {
    pl = pl || S.dockedAt; if (!pl || !pl.inhabited) return null;
    const key = pl.id + ':' + Math.floor(S.day / 6);
    if (!S.barRumour || S.barRumour.key !== key) { const r = makeRumour(S, { gov: S.gal.systems[pl.sys].gov }); if (r.apply) r.apply(); S.barRumour = { key, text: r.text, kind: r.kind, sys: r.sys ?? null, planet: r.planet ?? null, bought: false }; }
    return S.barRumour;
  },
  roundCost(S) { return Math.round(stageRate(S) * WORLD.rumourFee); },
  // Stand the bar a round: once per visit, it buys a lead worth following.
  buyRound(S) {
    const r = S.mode === 'docked' ? act.rumour(S) : null, cost = act.roundCost(S);
    if (!r || r.bought || S.credits < cost || S.leads.length) return false; // one lead at a time
    const lead = addLead(S); if (!lead) return false;
    earn(S, -cost, 'fines'); r.bought = true; return lead;
  },
  // ---- standing
  legal: legalStatus,
  // nine rows: the seven nations, the independents, the pirates (GOV_ORDER). people / peopleName: whose nation it is (null for the last two); capital: its capital system here; relations: how it stands with each other nation
  standing(S) { return GOV_ORDER.map(g => ({ ...legalStatus(S, g), name: GOVS[g].name, short: GOVS[g].short, color: GOVS[g].color, people: GOVS[g].people || null, peopleName: GOVS[g].people ? PEOPLES[GOVS[g].people].name : null, status: legalStatus(S, g).name, perk: !!S.perks[g], pardon: pardonCost(S, g), string: S.strings[g] || null,
    capital: S.gal.capitals && S.gal.capitals[g] != null ? S.gal.capitals[g] : null, closed: closedTo(S, g), relations: S.gal.relations && S.gal.relations[g] ? { ...S.gal.relations[g] } : null })); },
  // the nations as this galaxy has them: [{ gov, name, short, color, people, peopleName, capital (system id), systems (ids), note, relations: { gov: 'allied' | 'wary' | 'war' } }]
  nations(S) { return LAW_GOVS.map(g => ({ gov: g, name: GOVS[g].name, short: GOVS[g].short, adj: GOVS[g].adj, color: GOVS[g].color, people: GOVS[g].people, peopleName: PEOPLES[GOVS[g].people].name, seat: GOVS[g].seat, capital: S.gal.capitals ? S.gal.capitals[g] : null,
    systems: S.gal.systems.filter(s => s.gov === g).map(s => s.id), desc: NATION[g].desc, sells: NATION[g].sells, patrols: NATION[g].patrols, note: NATION[g].note, relations: { ...(S.gal.relations[g] || {}) }, rep: S.rep[g], status: legalStatus(S, g).id })); },
  relation(S, a, b) { return relation(S, a, b); },
  // what a port's nation does to a deal there: { gov, note, customs, haggle, bribe, patience, closeWanted, rank, deal(item) } (dealAt: below 1 money back, above 1 a surcharge)
  portTerms(S, plId) { const pl = plId == null ? S.dockedAt : planetById(S, plId), gov = pl ? pl.gov || 'none' : 'none', N = NATION[gov] || {}; return { gov, people: pl ? pl.people || null : null, note: N.note || '', customs: customsK(gov), haggle: N.haggle !== false, bribe: N.bribe ?? 1, patience: N.patience || 0, closeWanted: !!N.closeWanted, rank: N.rank ?? 1, any: N.any || 0, deal: { ...(N.deal || {}) }, station: pl && pl.big ? stationInfo(pl.big) : null }; }, // station: a great station's own terms (null at a plain port)
  stationInfo(key) { return stationInfo(key); },
  dealAt(S, item, plId) { const pl = plId == null ? S.dockedAt : planetById(S, plId); return dealAt(pl ? pl.gov || 'none' : 'none', item); },
  record(S) { return { rating: ratingName(S.stats.kills), kills: S.stats.kills, ...S.record, standing: act.standing(S) }; },
  portAccess, pardonCost, buyPardon, outfitLock(S, k, pl) { pl = pl || S.dockedAt; return outfitLock(S, k, pl ? pl.gov : null); },
  // (plId: the port asked; a human official is cheap, a Kessin one cannot be bought: bribeCost is then 0 and bribePort refuses)
  bribeCost(S, plId) { const pl = plId == null ? null : planetById(S, plId), N = pl && NATION[pl.gov]; return Math.round(stageRate(S) * WORLD.bribePort * (N && N.bribe != null ? N.bribe : 1)); },
  bribePort(S, plId) { const pl = planetById(S, plId), c = act.bribeCost(S, plId); if (!pl || !pl.closed || !c || S.credits < c) return false; earn(S, -c, 'fines'); pl.bribedT = S.t + 900; tell(S, 'log.bribe.port', { amount: c, planet: pl.name }, `${fmt(c)} to the harbourmaster: ${pl.name} will look the other way, this once.`, 'rep'); return true; },
  // ---- trade
  market(S, pl) { pl = pl || S.dockedAt; return pl && pl.inhabited ? market(S, pl) : []; },
  eventsAt(S, sysId) { return S.events.filter(e => e.known && e.sys === sysId); },
  // ---- fleet
  hireOffers(S, pl) { return hireOffers(S, pl || S.dockedAt); },
  hire, dismiss,
  fleetOrder(S, order) { if (!['formation', 'defend', 'attack', 'hold'].includes(order)) return false; S.fleetOrder = order; if (order !== 'attack') S.fleetTarget = null; { const e = S.ents.find(x => x.escort && !x.dead); if (e) callout(S, e, 'ack', { lore: 'escort.ack', order, name: THE(e.name) }, true); } return true; },
  // "attack my target": the escorts go for this ship (or the selected one), friend or foe
  fleetAttack(S, ent) { ent = ent || S.sel; if (!ent || ent.dead || ent === S.ship || ent.escort) return false; S.fleetOrder = 'attack'; S.fleetTarget = ent; return true; },
  fleetInfo(S) { return S.fleet.map(r => { const e = S.ents.find(x => x.escort === r); return { id: r.id, name: r.name, type: r.type, hull: SHIPS[r.type].name, rank: r.rank || '', kind: r.kind, fee: r.fee, power: r.power, tier: r.tier || 0, tierMax: WORLD.escortTiers.length - 1, upCost: act.escortUpgradeCost(S, r.id), hp: e ? e.hull / e.hullMax : r.hf, shield: e ? e.shield / Math.max(1, e.shieldMax) : 1 }; }); },
  // move the flag to an escort (in port)
  flagship(S, id) { const rec = S.fleet.find(r => r.id === id); if (!rec || S.mode !== 'docked' || rec.hangar != null) return false; S.fleet = S.fleet.filter(r => r !== rec); const sh = S.ship; takeFlagship(S, { type: rec.type, outfits: rec.outfits, x: sh.x, y: sh.y, ang: sh.ang }); S.ents = S.ents.filter(e => !e.escort); return true; },
  captureChance,
  // ---- hails, distress, tribute
  answerHail(S, optId) { return resolveHail(S, optId, true); },
  answerDistress(S) { const d = S.distress; if (!d || d.answered) return false; d.answered = true; d.until = S.t + 420; S.stats.distressAnswered = (S.stats.distressAnswered || 0) + 1; tell(S, 'log.distress.answer', { name: THE(d.ship) }, `Answering the ${d.ship}'s call.`, 'distress'); if (!S.manual) replan(S); return true; },
  demandTribute, tributeInfo(S, plId) { return tributeInfo(S, planetById(S, plId)); },
  tributeList(S) { return S.tribute.map(id => { const p = planetById(S, id); return { planet: id, name: p.name, sys: p.sys, pay: p.tribute ? p.tribute.pay : 0 }; }); },
  releaseTribute(S, plId) { const p = planetById(S, plId); if (!p || !p.tribute) return false; p.tribute = null; S.tribute = S.tribute.filter(x => x !== plId); repAdd(S, p.gov === 'pir' ? 'pir' : p.gov, 4); return true; },
  // ---- the risky shortcut: a blind jump to a charted system that no lane reaches from here
  shortcutInfo(S, sid) {
    const a = sysOf(S), b = S.gal.systems[sid], sh = S.ship, path = b ? bfsPath(S.gal, S.sysId, sid) : null, fuel = sh.d.jumpCost * WORLD.blindFuel;
    const why = !b || sid === S.sysId ? 'Nowhere to go' : S.mode !== 'space' ? 'Launch first' : !b.known ? 'Not on the chart' : a.links.includes(sid) ? 'There is a lane: use it' : Math.hypot(a.x - b.x, a.y - b.y) > WORLD.blindRange ? 'Too far for a blind jump'
      : sh.fuel < fuel ? 'Not enough fuel' : S.ap.phase === 'jumping' ? 'Already jumping' : '';
    return { ok: !why, why, saves: path ? path.length - 2 : 0, fuel, risk: WORLD.blindRisk };
  },
  shortcut(S, sid) {
    if (!act.shortcutInfo(S, sid).ok) return false;
    S.manual = false; S.course = null; S.ap.route = [sid]; S.ap.goal = { sys: sid }; S.ap.blind = true; S.ap.flee = false;
    S.ap.phase = 'jumping'; S.ap.timer = WORLD.blindSpool; S.ap.plan = S.ap.note = `Blind jump to ${S.gal.systems[sid].name}`;
    S.fx.push({ type: 'jump', x: S.ship.x, y: S.ship.y, ang: S.ship.ang, blind: true });
    tell(S, 'log.blind.spool', { system: S.gal.systems[sid].name }, `Spooling for a blind jump to ${S.gal.systems[sid].name}. No lane, no promises.`, 'info'); return true;
  },
  // ---- bays: turrets and modules
  bayInfo(S) { return S.ship.bays.map(b => { const o = b.id ? OUTFITS[b.id] : null; return { slot: b.slot, id: b.id, name: o ? o.name : 'Empty bay', kind: o ? o.bay : null, family: o ? o.family : null, mk: o ? o.mk : 0, sprite: o ? o.sprite : null, sell: o ? Math.round(o.cost * 0.6) : 0, ammo: o && o.ammoMax ? b.ammo : null, lvl: b.lvl || 0, lvlMax: S._oldRefits ? ECON.bayLevels : 0, upCost: bayLevelCost(S, b.slot) }; }); }, // (round ten: lvlMax 0, bay levels are retired)
  fitBay(S, slot, id) {
    const sh = S.ship, o = OUTFITS[id], b = sh.bays[slot];
    if (!o || !o.bay || !b || b.id === id) return false;
    if (S.credits + (b.id ? Math.round(OUTFITS[b.id].cost * 0.6) : 0) < o.cost) return false;
    if (b.id) act.clearBay(S, slot);
    const order = sh.bays.map(x => x.id); order[slot] = id;
    spend(S, o.cost); rebate(S, o.cost, { k: id, bay: true }); sh.outfits.push(id); syncBays(sh, order); refreshShip(sh, S);
    S.stats.buys = (S.stats.buys || 0) + 1; S.stats.bayBuys = (S.stats.bayBuys || 0) + 1;
    tell(S, o.bay ? 'log.bay' : 'log.outfit', { name: o.name }, `Installed ${o.name}.`, 'buy'); S.fx.push({ type: 'purchase', what: 'bay', id, slot }); dockNote(S, 'purchases', { kind: 'bay', id, name: o.name, cost: o.cost });
    return true;
  },
  clearBay(S, slot) {
    const sh = S.ship, b = sh.bays[slot]; if (!b || !b.id) return false;
    { const o = OUTFITS[b.id]; if (o.cargo && cargoUsed(sh) > sh.d.cargo - Math.round(o.cargo * (1 + ECON.bayLvStat * (b.lvl || 0)) * (1 + REFITS.holds.per * refitLv(S, 'holds'))) - 1) { S.fx.push({ type: 'refused', what: 'bay', why: 'cargo', slot }); return false; } } // the hold is too full to lose that pod
    const id = b.id, back = Math.round(OUTFITS[id].cost * (hasNode(S, 'spares') ? BOOK.nodes.spares.k : 0.6)), order = sh.bays.map(x => x.id); order[slot] = null;
    sh.outfits.splice(sh.outfits.indexOf(id), 1); earn(S, back, 'sale', back); syncBays(sh, order); refreshShip(sh, S); return true;
  },
  // a Mk III fitting can be refitted in its bay: bay.lvl, up to ECON.bayLevels
  bayLevelCost, upgradeBay,
  hullRank,
  // press the buyer after a big sale (S.haggle says what is at stake, and until when)
  // 'press' (or nothing) is the old modest push; 'hard' wins and loses more, and a buyer who walks sours that port for a while; 'take' leaves it
  haggle(S, how = 'press') {
    const h = S.haggle; if (!h || S.t > h.until) return false; S.haggle = null; if (how === 'take') return 0; S.stats.haggles = (S.stats.haggles || 0) + 1;
    { const pl0 = planetById(S, h.planet); if (pl0) (pl0.press || (pl0.press = [])).push(S.t); } // round ten: each press tries the port's patience
    if (how === 'hard') {
      const H = COMBAT.haggleHard, gain = h.hard && h.hard.gain != null ? h.hard.gain : Math.round(h.profit * H.share), pl = planetById(S, h.planet);
      if (S.rng() < (h.hard && h.hard.odds != null ? h.hard.odds : H.luck)) { earn(S, gain, 'trade'); tell(S, 'log.haggle.won', { cargo: h.name, amount: gain }, `You press the buyer on ${h.name} hard, and he gives: ${fmt(gain)} more.`, 'trade'); S.fx.push({ type: 'haggleEnd', won: true, amount: gain, hard: true }); return gain; }
      const loss = Math.min(S.credits, h.hard && h.hard.loss != null ? h.hard.loss : Math.round(h.profit * H.loss)); earn(S, -loss, 'trade'); if (pl) pl.sourT = S.t + H.sourT;
      tell(S, 'log.haggle.lost', { cargo: h.name, amount: loss }, `You press the buyer on ${h.name} too hard. He walks: ${fmt(loss)} back, and ${h.name} will remember it.`, 'trade'); S.fx.push({ type: 'haggleEnd', won: false, amount: -loss, hard: true, sour: true }); return -loss;
    }
    if (S.rng() < h.odds) { earn(S, h.gain, 'trade'); tell(S, 'log.haggle.won', { cargo: h.name, amount: h.gain }, `You press the buyer on ${h.name}, and he comes up: ${fmt(h.gain)} more.`, 'trade'); S.fx.push({ type: 'haggleEnd', won: true, amount: h.gain }); return h.gain; }
    const loss = Math.min(S.credits, h.loss); earn(S, -loss, 'trade'); tell(S, 'log.haggle.lost', { cargo: h.name, amount: loss }, `You press the buyer on ${h.name} too hard. He reopens the contract: ${fmt(loss)} back.`, 'trade'); S.fx.push({ type: 'haggleEnd', won: false, amount: -loss }); return -loss;
  },
  // escorts can be refitted in port, up to three times: more ship for a little more pay
  escortUpgradeCost(S, id) { const r = S.fleet.find(x => x.id === id); return r && r.kind !== 'hangar' && (r.tier || 0) < WORLD.escortTiers.length - 1 ? Math.round(r.fee * WORLD.escortTierCost * ((r.tier || 0) + 1)) : null; },
  upgradeEscort(S, id) {
    const r = S.fleet.find(x => x.id === id), cost = act.escortUpgradeCost(S, id);
    if (!r || cost == null || S.mode !== 'docked' || S.credits < cost) return false;
    const k = WORLD.escortTierScale, sc = typeof r.scale === 'object' ? r.scale : { hp: r.scale || 1, dmg: r.scale || 1 };
    earn(S, -cost, 'upkeep'); r.tier = (r.tier || 0) + 1; r.scale = { hp: sc.hp * k, dmg: sc.dmg * k }; r.power = Math.round(r.power * k); r.fee = Math.round(r.fee * WORLD.escortTierFee); r.rank = WORLD.escortTiers[r.tier];
    S.stats.escortRefits = (S.stats.escortRefits || 0) + 1;
    logMsg(S, `The ${r.name} is refitted: ${r.rank} now, ${fmt(r.fee)} a day.`, 'fleet'); S.fx.push({ type: 'purchase', what: 'escortRefit', id: r.type }); dockNote(S, 'purchases', { kind: 'escortRefit', id: r.type, name: r.name, cost });
    return true;
  },
  buyTurret(S, id, slot) { if (slot == null) { const free = S.ship.bays.find(b => !b.id); if (!free) return false; slot = free.slot; } return act.fitBay(S, slot, id); },
  sellTurret(S, slot) { return act.clearBay(S, slot); },
  storyArc(S) { const a = storyArc(S); return { name: a.name, index: S.galIndex % ARCS.length, act: S.story.act, done: S.story.done, acts: a.acts.map(x => ({ title: x.title, blurb: x.blurb, kind: x.kind })) }; },
  helmBonus() { return { dmg: WORLD.helmDmg, evade: WORLD.helmEvade, board: WORLD.helmBoard }; },
  // the scenes of the story act in hand (offer, accept, decline, done, recap, beats), or null without the text module
  storyScene(S) { return storyScene(S); },
  saga(S) { return S.saga || []; },
  // answer the decision the ship is waiting on in port (S.decision: { kind, title, options: [{ id, label, blurb }], left, total, auto })
  decide(S, optId, byPlayer = true) {
    const d = S.decision; if (!d) return false; const o = d.options.find(x => x.id === optId) || d.options.find(x => x.id === d.auto); S.decision = null;
    if (byPlayer) { S.stats.decisions = (S.stats.decisions || 0) + 1; S.lastHandRT = S.realT || 0; }
    if (d.kind === 'fork' && o && o.mission) acceptMission(S, o.mission);
    if (TALE && d.kind === 'tale') TALE.answer(S, d.beat, o ? o.id : d.auto, byPlayer); // [story hook] a story card answered (hails of kind 'tale' are routed by HAILS.tale)
    S.fx.push({ type: 'decisionEnd', kind: d.kind, opt: o ? o.id : null, byPlayer: !!byPlayer });
    if (S.mode === 'docked') planNext(S, S.dockedAt); return true;
  },
  shipName(S) { return S.shipName || SHIPS[S.ship.type].name; },
  // the captain's nerve: 'cautious' | 'steady' | 'bold'
  setNerve(S, v) { if (!COMBAT.NERVE[v]) return false; S.nerve = v; logMsg(S, `Captain's nerve: ${COMBAT.NERVE[v].name.toLowerCase()}.`, 'info'); S.fx.push({ type: 'nerve', nerve: v }); return true; },
  nerveInfo(S) { return Object.entries(COMBAT.NERVE).map(([id, n]) => ({ id, name: n.name, desc: n.desc, on: (S.nerve || 'steady') === id, expect: { ...(NERVE_EXPECT[id][S.policy] || NERVE_EXPECT[id].trader), order: S.policy, measured: true, hours: 36 }, byOrder: NERVE_EXPECT[id] })); },
  // the helm's worth, live: { on, dmg, evade, dealt (extra damage done at the helm this galaxy), spared (damage not taken) }
  helmEdge(S) { return S.helmEdge; },
  // ---- standing orders: what the ship's AI may do when the captain is not at the helm
  setStanding, standingInfo, standing0(preset) { return standingPreset(preset); }, declined(S) { return S.declined || []; },
  // ---- the upgrade store: upgrades are the captain's clicks
  upgrades(S) { return upgradeList(S); }, order: placeOrder, cancelOrder,
  orders(S) { return (S.orders || []).map(o => ({ ...o, status: o.where === 'here' ? 'Being fitted' : o.where ? `Heading to ${o.where.name} to fit ${o.name}` : 'No port will fit this yet' })); },
  // ---- the home starport, the hangar, the warehouse
  homeInfo, setHome, hangar(S) { return hangarInfo(S); }, takeShip, sellShip, moveFitting, renameShip, shipJob, homeUpgrades, buyHomeUpgrade,
  carryShip(S, id) { const r = hangarById(S, id); if (!r) return false; S.carryId = r.id; return true; },
  warehouse(S) { return warehouseInfo(S); }, storeCargo, takeCargo, sellStored,
  // ---- round ten: progression (docs/PROGRESSION.md)
  // the goal queue: rows in order { id, key, kind, name, cost, p, eta (game s), state: active | queued | done | blocked, step: { key, kind, name, why, p, cost, have, need }, lock }
  goals(S) { return goalsInfo(S); }, addGoal(S, key, opts) { return addGoal(S, key, opts || {}); }, removeGoal, moveGoal, suggestGoal, suggestions, armSuggestions, grace(S) { return graceOn(S) ? { type: S.newHull.type, until: S.newHull.until, left: Math.max(0, Math.round(S.newHull.until - S.t)) } : null; },
  goalOptions(S) { return { hulls: PLAYER_SHIPS.filter(k => hullRank(k) > hullRank(S.ship.type)).map(k => ({ key: 'hull:' + k, name: SHIPS[k].name, cost: hullNeed(S, k), mount: SHIPS[k].mount })), arms: armouryInfo(S).flatMap(r => r.marks.filter(m => !m.owned).map(m => ({ key: `arm:${r.family}:${m.mk}`, name: (OUTFITS[m.id] || {}).name, cost: m.cost, open: m.open, lock: m.lock }))), book: Object.keys(BOOK.nodes).filter(id => !hasNode(S, id)).map(id => ({ key: 'book:' + id, name: BOOK.nodes[id].name, cost: BOOK.cost[BOOK.nodes[id].tier] })), yard: Object.keys(YARDWORK).filter(id => !(S.ship.yard || []).includes(id)).map(id => ({ key: 'yard:' + id, name: YARDWORK[id].name, cost: yardCost(S, S.ship.type, id) })) }; },
  // the store's "Saving for" header: { name, key, goal, cost, p, eta, on } or null; and its switch (the goal queue, when set, is what it saves for)
  saving(S) { upgradeList(S); return S.savingInfo || null; }, setSaving(S, on) { S.saving = { on: !!on }; S._up = null; updateGoal(S); return true; },
  // the Armoury: [{ family, name, kind, line, mount, maker, makerName, sig, counters, counterNames, desc, needs, open, proof, fits, marks: [{ mk, id, open, owned, cost, dps, lock, progress: [{ what, have, need }], fresh }] }]
  armoury(S) { return armouryInfo(S); }, hullMount(S, k) { return hullMount(k || S.ship.type); }, threats(S) { return openThreats(S, 1); },
  // yard work on the flagship: [{ id, name, desc, cost, done }] and its slots; bought through act.order(S, 'yard:<id>') or here when docked at a yard
  yardWork(S) { const sh = S.ship; return { slots: yardSlots(sh.type), used: (sh.yard || []).length, works: Object.entries(YARDWORK).filter(([, Y]) => !Y.mk).map(([id, Y]) => { const have = (sh.yard || []).find(x => x === id || (YARDWORK[x] || {}).base === id), nx = have ? yardNext(sh.type, have) : null; return { id, name: Y.name, desc: Y.desc, cost: yardCost(S, sh.type, id), done: !!have, mk: have ? (YARDWORK[have].mk || 1) : 0, next: nx ? { id: nx, name: YARDWORK[nx].name, desc: YARDWORK[nx].desc, cost: yardCost(S, sh.type, nx) } : null }; }) }; }, // (round fourteen: mk, and the next mark of a work she has)
  buyYardWork(S, id) { return S.mode === 'docked' && S.dockedAt && S.dockedAt.services && S.dockedAt.services.ship ? buyYardWork(S, id) : false; },
  // the Captain's Book
  book(S) { return bookInfo(S); }, learn(S, id) { return learnNode(S, id, 'captain'); }, unlearn(S, id) { return unlearnNode(S, id); }, respec(S) { return retrain(S); }, ink(S, id) { return inkNode(S, id); }, hasNode(S, id) { return hasNode(S, id); },
  // Standing Counsel: S.counsel = { kind, opt, label } when Teller asks "Always do this?"; answer it here (yes: the kind retires into the orders)
  counsel(S, yes) { return counsel(S, yes); }, retired(S) { return { ...(S.retired || {}) }; }, unretire(S, kind) { if (!S.retired || !S.retired[kind]) return false; delete S.retired[kind]; if (S.counselLog) delete S.counselLog[kind]; return true; },
  // Teller's ledger: { k (trade margin share), ports, cap }
  ledger(S) { return { k: ledgerK(S), cap: hasNode(S, 'ledger') ? 0.3 : LEDGER.cap, minutes: Math.round(((S.ledger && S.ledger.t) || 0) / 60) }; },
  cardsInfo(S) { return { ...(S.cards || {}), retired: { ...(S.retired || {}) } }; },
  // the card budget: { gap (real s between two non-story cards), left (real s until the next may show), held (cards answered quietly so far), shown, every: { kind: real s }, retired, story: [kinds never held] }
  cardBudget(S) { const C = S.cards || {}, rt = S.realT || 0; return { gap: CARDS.gap, left: Math.max(0, Math.round(CARDS.gap - (rt - (C.last ?? -1e9)))), held: C.held || 0, shown: C.shown || 0, every: { ...CARDS.every }, retired: { ...(S.retired || {}) }, story: CARDS.story.slice(), off: S.cards === false }; },
  // the captain's rank: { n, name, xp, next, toNext, from, p, opens: [{ kind, id, name }], nextName, ladder }; a hull's licence words or null; nation titles; renown
  rank(S) { return rankInfo(S); }, licence(S, k) { return hullLicence(S, k); }, titles(S) { return LAW_GOVS.map(g => ({ gov: g, ...(titleOf(S, g) || { tier: -1, title: null }), names: NATION_TITLES[g].slice(), stipend: titleOf(S, g) ? titleStipend(S, titleOf(S, g).tier) : 0 })); },
  renown(S, gov) { return renownOf(S, gov || sysOf(S).gov); },
  // a backup call in hand: { name, n, people, left (s) } or null; the revenge thread: { name, sys, sysName, t, rival } or null; fame lost to a defeat: { amount (now), by } or null
  backup(S) { const B = S.backup; return B ? { name: shipName(B.e), n: B.n, people: B.people, left: Math.max(0, Math.round(B.eta - S.t)), e: B.e } : null; }, revenge(S) { return S.revenge ? { ...S.revenge } : null; },
  fameLost(S) { const L = S.fameLoss; if (!L) return null; const now = L.amount * Math.max(0, 1 - (S.t - L.t) / RENOWN.lossT); return now > 0 ? { amount: +now.toFixed(3), by: L.by, back: Math.round(L.t + RENOWN.lossT - S.t) } : null; },
};
// round eight: the gear by hand (for the helm), and what a panel may want to show
Object.assign(act, {
  fireEmp(S) { const sh = S.ship; if (S.mode !== 'space' || !sh.d.emp || S.t < (sh.empT || 0)) return false; fireEmp(S, sh, sh.d.emp); return true; },
  layMine(S) { const sh = S.ship, b = S.mode === 'space' ? sh.bays.find(x => x.id && OUTFITS[x.id].mines && x.ammo > 0) : null; if (!b) return false; const o = OUTFITS[b.id]; b.ammo--; b.cd = COMBAT.weapons.mine.layEvery[o.mk - 1]; layMine(S, sh, COMBAT.weapons.mine.dmg[o.mk - 1] * (sh.d.dmgMult || 1) * (1 + ECON.bayLvStat * (b.lvl || 0)), { slot: b.slot }); return true; },
  drones(S, on) { if (S.mode !== 'space') return false; if (on === false) { for (const e of S.ents) if (e.drone && e.owner === S.ship) e.recall = true; return true; } S.ship.droneQuietT = S.t; for (const e of S.ents) if (e.drone && e.owner === S.ship) e.recall = false; return launchDrones(S) > 0; },
  // { mines: { ammo, max }, emp: { level, ready, left, r }, drones: { out, aboard, max }, torpedoes: { ammo, max }, plate } for the flagship
  gearInfo(S) {
    const sh = S.ship, W = COMBAT.weapons, sum = f => sh.bays.reduce((a, b) => a + (b.id && f(OUTFITS[b.id]) ? 1 : 0), 0), tot = (f, g) => sh.bays.reduce((a, b) => a + (b.id && f(OUTFITS[b.id]) ? g(b, OUTFITS[b.id]) : 0), 0);
    let out = 0; for (const e of S.ents) if (e.drone && e.owner === sh && !e.dead) out++;
    return { mines: sum(o => o.mines) ? { ammo: tot(o => o.mines, b => b.ammo || 0), max: tot(o => o.mines, (b, o) => o.ammoMax) } : null,
      emp: sh.d.emp ? { level: sh.d.emp, ready: S.t >= (sh.empT || 0), left: Math.max(0, (sh.empT || 0) - S.t), r: W.emp.r[sh.d.emp - 1], cd: W.emp.cd[sh.d.emp - 1] } : null,
      drones: sh.d.drones ? { out, aboard: tot(o => o.drones, b => b.ammo || 0), max: sh.d.drones } : null,
      torpedoes: sum(o => o.shot === 'torpedo') ? { ammo: tot(o => o.shot === 'torpedo', b => b.ammo || 0), max: tot(o => o.shot === 'torpedo', (b, o) => o.ammoMax) } : null, plate: sh.plate || 0 };
  },
  nestInfo(S) { const n = sysOf(S).nest; return n ? { ...n } : null; },
  classInfo(id) { const c = PIRATE_CLASS[id]; return c ? { id, ...c, hull: SHIPS[id] ? SHIPS[id].name : id, mounts: SHIPS[id] ? SHIPS[id].turrets : 0, style: ARCH[id] || 'brawler' } : null; },
  speciesInfo(sp) { const d = SPECIES_DOCTRINE[sp]; return d ? { species: sp, name: PEOPLES[sp] ? PEOPLES[sp].name : sp, nation: PEOPLES[sp] ? PEOPLES[sp].nation : null, echo: d.echo, fights: d.fights || '', note: d.note } : null; }, // fights: for the player (how they fight, and the counter); note: for developers
});
function buildTraits(S) { return traitsFor(S.galIndex + 1, (S.seed + (S.galIndex + 1) * 7919) | 0).map(id => ({ id, name: TRAITS[id].name, desc: TRAITS[id].desc })); }
function replan(S) {
  if (S.mode === 'docked') return planNext(S, S.dockedAt);
  S.ap.patrolT = 0;
  arriveIdle(S);
}

// ---------------------------------------------------------------- save / load
export function serialize(S) {
  const sysState = S.gal.systems.map(s => ({ v: s.visited ? 1 : 0, k: s.known ? 1 : 0, sv: s.surveyT == null ? null : Math.round(S.t - s.surveyT), ne: s.nest && (s.nest.hulks || s.nest.hoard) ? { x: s.nest.x, y: s.nest.y, h: s.nest.hulks, v: s.nest.hoard } : undefined, p: s.planets.map(p => ({ v: p.visitedOnce ? 1 : 0, sat: p.sat || null, tr: p.tribute ? p.tribute.pay : undefined })) }));
  const rel = (o, keys) => { const c = { ...o }; for (const k of keys) if (c[k] != null && Number.isFinite(c[k])) c[k] -= S.t; return c; };
  const { ship } = S;
  return {
    version: 1, saved: Date.now(), seed: S.seed, galIndex: S.galIndex, legacy: S.legacy, stars: S.stars, credits: S.credits, day: S.day, t: S.t,
    policy: S.policy, auto: S.auto, stats: S.stats, story: S.story, landings: S.landings, speed: S.speed, income: { rate: S.income.rate, slow: S.income.slow, ev: S.income.ev || null, rep: S.income.rep || null, kh: S.income.kh || null },
    ship: { type: ship.type, outfits: ship.outfits, fuel: ship.fuel, cargo: ship.cargo, ammo: ship.ammo, hf: ship.hull / ship.hullMax, data: ship.data || 0, dataN: ship.dataN || 0, plate: ship.plate || 0, bays: ship.bays.map(b => b.id), bayLv: ship.bays.map(b => b.lvl || 0), yard: ship.yard || [] },
    rep: S.rep, perks: S.perks, record: S.record, fleet: S.fleet.map(r => ({ ...r })), fleetOrder: S.fleetOrder, strings: S.strings, rival: rel(S.rival, ['nextT']),
    events: S.events.map(e => rel(e, ['t0', 'until'])), leads: S.leads.map(l => rel(l, ['until'])), world: 1,
    met: S.met || {}, gone: S.gone || {},
    contest: S.contest ? JSON.parse(JSON.stringify(S.contest)) : null, lastContest: S.lastContest || null, tm: S.tm || null,
    reach: S.reach || null, epilogue: S.epilogue || null, nerve: S.nerve || 'steady', shipName: S.shipName, heirloom: S.heirloom || null, saga: (S.saga || []).slice(0, COMBAT.sagaMax), nemeses: (S.nemeses || []).map(n => rel(n, ['nextT'])), friends: (S.friends || []).map(f => ({ ...f })), huntT: (S.huntT || 0) - S.t,
    control: Object.fromEntries(Object.entries(S.control || {}).map(([k, c]) => [k, rel(c, ['until'])])), combat: 1,
    refit: S.refit || {}, killsAtStart: S.killsAtStart || 0, runStart: S.runStart || null, lastDock: S.lastDock, lastTrip: S.lastTrip ?? null,
    standing: JSON.parse(JSON.stringify(orders(S))), declined: (S.declined || []).slice(0, 30), orders: (S.orders || []).map(o => ({ ...o })), home: S.home ? { ...S.home } : null, homeUp: { ...(S.homeUp || {}) },
    hangar: JSON.parse(JSON.stringify(S.hangar || [])), warehouse: JSON.parse(JSON.stringify(S.warehouse || {})), carryId: S.carryId ?? null, round7: 1,
    sysId: S.sysId, sysState,
    missions: S.missions.map(m => ({ ...m })), log: S.log.slice(0, 30),
    story2: TALE ? TALE.serialize(S) : null, // [story hook]
    progress: progressSave(S), // round ten
    fleets12: fleetSave(S), // round twelve: the titans
    piracy13: pirateSave(S), // round thirteen: the bounty on the head, fittings held to sell
    round14: r14Save(S), // round fourteen: Masterwork bays, the first fight, warrant names, the Book's order
  };
}
// Saves from before refits, survey data and the income ledger load with those at their defaults.
export function deserialize(data) {
  const S = newGame({ seed: data.seed });
  S.legacy = data.legacy || {}; S.log = []; startGalaxy(S, data.galIndex || 0);
  Object.assign(S, { stars: data.stars || 0, credits: data.credits, day: data.day, t: data.t, policy: data.policy || 'trader', auto: { ...S.auto, ...(data.auto || {}) }, story: data.story || S.story, landings: data.landings || 0, speed: data.speed || 1 });
  S.stats = { ...S.stats, ...(data.stats || {}) }; S.stats.by = S.stats.by || {};
  legacyRefund(S); // round ten: the four Legacy percentages are gone, their stars back
  { let back = 0; for (const [id, lv] of Object.entries(data.refit || {})) { const R = REFITS[id]; if (R && lv > 0) back += R.base * (Math.pow(R.growth, lv) - 1) / (R.growth - 1); } S._refitBack = Math.round(back * 0.6); } // round ten: numbered refits are retired, 60% back
  S.refit = {}; S.killsAtStart = data.killsAtStart || 0; S.runStart = data.runStart && typeof data.runStart === 'object' ? data.runStart : { earned: (data.galIndex || 0) ? Math.round(((data.stats || {}).earned || 0) * 0.5) : 0, felled: 0, t: 0 }; S.lastDock = data.lastDock ?? data.t; S.lastTrip = data.lastTrip ?? null; // (runStart: a save from before round fourteen counts half its lifetime earnings past the first galaxy)
  S.income.rate = (data.income && data.income.rate) || 0; S.income.slow = (data.income && data.income.slow) || S.income.rate;
  if (data.income && data.income.ev) S.income.ev = data.income.ev; if (data.income && data.income.rep) S.income.rep = data.income.rep; if (data.income && data.income.kh) S.income.kh = data.income.kh;
  S.income.last = { jumps: S.stats.jumps, jobs: S.stats.jobs, kills: S.stats.kills };
  // the world systems: everything defaults for a save written before them
  S.rep = { ...WORLD.repStart, ...(data.rep || {}) }; S.perks = data.perks || {}; S.record = { ...S.record, ...(data.record || {}) };
  S.fleet = (data.fleet || []).filter(r => SHIPS[r.type]).map(r => ({ ...r, outfits: (r.outfits || []).filter(k => OUTFITS[k]) })); S.fleetOrder = data.fleetOrder || 'defend';
  for (const g of Object.keys(S.strings)) if (data.strings && data.strings[g]) S.strings[g] = { ...S.strings[g], ...data.strings[g] };
  if (data.rival) S.rival = { ...S.rival, ...data.rival, nextT: data.t + (data.rival.nextT ?? 900) };
  S.events = (data.events || []).filter(e => EVENTS[e.kind]).map(e => ({ ...e, t0: data.t + e.t0, until: data.t + e.until }));
  S.leads = (data.leads || []).map(l => ({ ...l, until: data.t + l.until }));
  // the combat pass: sagas, grudges, debts and borders default to empty for an older save
  S.met = data.met && typeof data.met === 'object' ? data.met : {}; S.gone = data.gone && typeof data.gone === 'object' ? data.gone : {};
  S.contest = data.contest && data.contest.kind ? data.contest : null; S.lastContest = data.lastContest || null; S.tm = data.tm || null; S.chase = null;
  S.nerve = COMBAT.NERVE[data.nerve] ? data.nerve : 'steady'; if (data.shipName) S.shipName = data.shipName; S.heirloom = data.heirloom || null; S.decision = null; S.skirmish = null; S.repair = null;
  S.saga = Array.isArray(data.saga) ? data.saga.slice(0, COMBAT.sagaMax) : []; S.epilogue = data.epilogue || null; storyScene(S);
  S.reach = data.reach && Array.isArray(data.reach.hulls) ? { day0: data.reach.day0 ?? null, hulls: data.reach.hulls.filter(k => SHIPS[k]) } : { day0: null, hulls: null }; // (a save from before: the day it began is not known, the hulls are the ladder climbed)
  S.nemeses = (data.nemeses || []).filter(n => n && n.name).slice(-COMBAT.nemesisMax).map(n => ({ ...n, nextT: data.t + (n.nextT ?? 300) }));
  S.friends = (data.friends || []).filter(f => f && f.name && SHIPS[f.type]).slice(-COMBAT.friendsMax);
  S.control = {}; for (const [k, c] of Object.entries(data.control || {})) if (S.gal.systems[k] && c && GOVS[c.gov]) S.control[k] = { ...c, until: data.t + (c.until ?? 0) };
  S.fight = null; S.lastFight = null; S.beatenT = -1e9;
  S.huntT = data.t + (data.huntT ?? 600); S.cans = S.pods = []; S.encounter = null; S.boarding = null; S.emgT = {};
  S.eventT = data.t + 60; S.distressT = data.t + 400; S.rumourT = data.t + 200; S.dayN = Math.floor(data.day); S.tribute = [];
  // round seven: standing orders (a save from before them is read from its old switches), orders in hand, the home port and the hangar
  { const a = data.auto || {}, base = standingPreset('captain', S.policy, S.nerve);
    if (data.standing && typeof data.standing === 'object') { const d = data.standing; S.standing = { ...base, ...d, jobs: { ...base.jobs, ...(d.jobs || {}) }, hails: { ...base.hails, ...(d.hails || {}) }, fleet: { ...base.fleet, ...(d.fleet || {}) } }; for (const k of Object.keys(STAND_ENUM)) { const [x, y] = k.split('.'), v = y ? S.standing[x][y] : S.standing[x]; if (!STAND_ENUM[k].includes(v)) { if (y) S.standing[x][y] = base[x][y]; else S.standing[x] = base[x]; } } }
    else { const J = JOBS[S.policy] || JOBS.trader, on = a.missions !== false, fl = a.fleet !== false; // the old captain: jobs by his order, hails by his own judgement, the fleet as its switch said; upgrades are the player's now
      S.standing = { ...base, spend: a.upgrades ? 'upgrades' : 'upkeep', jobs: { cargo: on && !!(J.cargo || J.rush), passenger: on && !!J.pass, bounty: on && !!J.bounty, convoy: on && !!J.convoy, rescue: on && !!J.rescue, smuggle: !!a.smuggle, string: on, story: on },
        hails: { toll: 'judge', inspect: 'judge', surrender: 'judge', fuel: 'judge' }, decide: a.decide ? 'nerve' : 'wait', fleet: { hire: fl, dismiss: fl, refit: fl, runs: false }, tribute: a.tribute !== false, migrated: true }; }
    S.autoWas = null; orders(S); S.declined = Array.isArray(data.declined) ? data.declined.slice(0, 30) : [];
    S.orders = (data.orders || []).filter(o => o && o.key && o.cost >= 0); S.reserved = S.orders.reduce((s, o) => s + o.cost, 0);
    if (data.home && S.gal.systems[data.home.sys] && S.gal.systems[data.home.sys].planets.some(p => p.id === data.home.planet)) S.home = { ...data.home };
    S.homeUp = { ...(data.homeUp || {}) }; S.warehouse = data.warehouse && typeof data.warehouse === 'object' ? data.warehouse : {}; S.carryId = data.carryId ?? null;
    S.hangar = (data.hangar || []).filter(r => r && SHIPS[r.type]).map(r => { const outs = (r.outfits || []).filter(k => OUTFITS[k]); return { ...r, outfits: outs, bays: baysFor(r.type, outs, r.bays), hp: clamp(r.hp ?? 1, 0.05, 1), job: r.job && r.job.kind ? { ...r.job } : { kind: 'idle' } }; });
    for (const f of S.fleet) if (f.hangar != null && !hangarById(S, f.hangar)) { f.hangar = null; f.kind = 'prize'; }
    for (const x of [...S.hangar, ...S.fleet]) if (typeof x.id === 'number' && x.id >= UID) UID = x.id + 1; }
  setStoryArc(S);
  (data.sysState || []).forEach((st, i) => {
    const s = S.gal.systems[i]; if (!s) return;
    s.visited = !!st.v; s.known = !!st.k || s.known; if (st.sv != null) s.surveyT = data.t - st.sv;
    if (st.ne) s.nest = { sys: s.id, x: st.ne.x, y: st.ne.y, hulks: st.ne.h || 0, hoard: st.ne.v || 0, t: data.t, big: STATIONS.nest, diameter: STATIONS.kinds[STATIONS.nest].diameter };
    (st.p || []).forEach((ps, j) => { const p = s.planets[j]; if (!p) return; p.visitedOnce = !!ps.v; if (ps.sat) p.sat = ps.sat; if (ps.tr) { p.tribute = { pay: ps.tr, t0: data.t }; S.tribute.push(p.id); } });
  });
  refreshAccess(S);
  // outfits: the old fixed Flak Turret is a bay turret now; a save from before bays gets the starter turret
  const type = SHIPS[data.ship.type] ? data.ship.type : 'wren', slots = SHIPS[type].turrets || 1;
  let outfits = (data.ship.outfits || []).map(k => k === 'flak' ? 'turret_flak_1' : k).filter(k => OUTFITS[k]), refund = 0, nb = 0;
  outfits = outfits.filter(k => { if (!OUTFITS[k].bay || nb < slots) { if (OUTFITS[k].bay) nb++; return true; } refund += Math.round(OUTFITS[k].cost * 0.6); return false; });
  if (!data.world && !nb) outfits.push('turret_blaster_1');
  S.ship = makeShip(type, outfits, 'player', S);
  if (data.ship.bays) syncBays(S.ship, data.ship.bays);
  S._bayBack = 0; if (data.ship.bayLv) { S.ship.bays.forEach((b, i) => { const lv = b.id && OUTFITS[b.id].mk === 3 ? clamp(data.ship.bayLv[i] || 0, 0, ECON.bayLevels) : 0; if (lv) S._bayBack += Math.round(0.6 * OUTFITS[b.id].cost * ECON.bayLvCost * (Math.pow(ECON.bayLvGrowth, lv) - 1) / (ECON.bayLvGrowth - 1)); b.lvl = 0; }); } // round ten: bay levels retired, 60% back
  S.ship.yard = (data.ship.yard || []).filter(id => YARDWORK[id]).slice(0, yardSlots(type)); refreshShip(S.ship, S, false);
  Object.assign(S.ship, { fuel: data.ship.fuel, cargo: data.ship.cargo || {}, ammo: data.ship.ammo || {}, data: data.ship.data || 0, dataN: data.ship.dataN || 0 });
  if (data.ship.plate) { S.ship.plate = clamp(data.ship.plate, 0, 0.5); refreshShip(S.ship, S, false); } S.mines = []; S.towed = null; S.packDue = null;
  S.ship.hull = S.ship.hullMax * clamp(data.ship.hf ?? 1, 0.05, 1);
  S.missions = data.missions || []; S.log = data.log || [];
  for (const m of S.missions) if (typeof m.id === 'number' && m.id >= UID) UID = m.id + 1;
  S.sysId = S.gal.systems[data.sysId] ? data.sysId : S.gal.start; S.credits = data.credits + refund + (S._refitBack || 0) + (S._bayBack || 0);
  if (S._refitBack || S._bayBack) logMsg(S, `The yards have retired numbered refits and bay levels: ${fmt((S._refitBack || 0) + (S._bayBack || 0))} back (60% of what they cost). Shipyard upgrades take their place.`, 'buy'); S._refitBack = S._bayBack = 0;
  if (data.progress) progressLoad(S, data.progress); armInit(S);
  if (data.fleets12) fleetLoad(S, data.fleets12, data.t); // round twelve
  if (data.piracy13) pirateLoad(S, data.piracy13, data.t); // round thirteen
  if (data.round14) r14Load(S, data.round14); // round fourteen
  const sys = sysOf(S); const pl = sys.planets.find(openPort) || sys.planets.find(p => p.inhabited) || sys.planets[0];
  S.ship.x = pl.x; S.ship.y = pl.y; S.mode = 'docked'; S.dockedAt = pl; S.ap = { phase: 'docked', timer: 2, route: [], goal: null, note: 'Docked' };
  S.loading = true; planNext(S, pl); S.loading = false; updateGoal(S);
  if (TALE) TALE.deserialize(S, data); // [story hook]
  gateLight(S);
  return S;
}
// What the ship earned while the tab was closed: a share of its recent average income (profit,
// not turnover). Honest and a bit pessimistic.
export function offlineProgress(S, seconds) {
  const cap = 8 * 3600 + legacyLv(S, 'drift') * 1800;
  const t = Math.min(seconds, cap);
  const eff = (hasNode(S, 'nightWatch') ? BOOK.nodes.nightWatch.k : ECON.offline) + 0.02 * legacyLv(S, 'drift');
  const rate0 = Math.max(0, S.income.slow || S.income.rate || 0), t0 = S.t, fx0 = S.fx.length, R0 = { n: rankState(S).n, xp: rankState(S).xp }; let gain = 0; // round eleven: earned piece by piece below
  const ev = S.income.ev || {}, summary = {};
  for (const k of ['jumps', 'jobs', 'kills']) { summary[k] = Math.round((ev[k] || 0) * t * eff); S.stats[k] += summary[k]; if (S.income.last) S.income.last[k] = S.stats[k]; }
  // the clock moves on, but nothing that waits on a timer should fire because of it
  S.day += t / 90;
  if (S.lastTrip != null) S.lastTrip += t;
  for (const s of S.gal.systems) if (s.surveyT != null) s.surveyT += t;
  for (const m of S.missions) { if (m.t0 != null) m.t0 += t; if (m.deadline != null) m.deadline += t; }
  for (const e of S.events) { e.t0 += t; e.until += t; } for (const l of S.leads) l.until += t;
  S.huntT = (S.huntT || 0) + t; for (const n of S.nemeses || []) n.nextT += t; for (const c of Object.values(S.control || {})) c.until += t;
  S.rival.nextT += t; S.eventT = (S.eventT || 0) + t; S.distressT = (S.distressT || 0) + t; S.rumourT = (S.rumourT || 0) + t; S.hailCd = (S.hailCd || 0) + t; S.dayN = Math.floor(S.day + t / 90);
  // S.away is the same record, kept for the UI's welcome-back panel
  // the same standing orders hold while away: nothing is bought that they do not allow (round eleven: the goal queue is worked, below)
  S.offerT = 0; S.offer = null; S.handover = null;
  // round eleven (R4-2): the time away in five-minute pieces: income at the away share, rank XP from it (a point a second of stage income, as in flight),
  // and after each piece Teller works the goal queue as she would in port; an order is fitted at once (she has had the time to fly to it)
  // round fourteen (I-01): the rate follows the ship. Each piece is paid at the away share of what the ship she is NOW earns attended: her stage rate
  // (which grows with every hull, fitting and yard job she buys in the piece before) times awayK, the measured ratio of attended income to stage
  // rate for that hull (S.income.kh, learned while the captain watches; AWAY.kHull until she has flown it). XP comes at AWAY.xp of the attended
  // rate (she flies the whole time), and standing with the nations she works for at AWAY.rep of the attended average (awayRep).
  const dep = { type: S.ship.type, k: clamp(rate0 / Math.max(1, stageRate(S)), AWAY.kMin, AWAY.kMax) }; // (the hull she left in: her own rate at departure counts for AWAY.depW; the learned ratio lags a rising income)
  { const n = Math.max(1, Math.min(AWAY.pieces, Math.ceil(t / AWAY.piece))), dtc = t / n;
    for (let i = 0; i < n; i++) {
      S.t += dtc; const st = Math.max(1, stageRate(S)), K = S.ship.type === dep.type ? AWAY.depW * dep.k + (1 - AWAY.depW) * awayK(S) : awayK(S), gi = Math.round(K * st * dtc * eff);
      if (gi > 0) { S.credits += gi; S.stats.earned += gi; gain += gi; if (hasNode(S, 'allowance')) S.allowance = (S.allowance || 0) + gi * BKN.allowance.k; let x = K * dtc * AWAY.xp; for (let j = 0; j < 200 && x > 0; j++) { xpGain(S, Math.min(x, RANK.capSecs), 'away'); x -= RANK.capSecs; } }
      awayRep(S, dtc);
      awayBuy(S);
    } }
  S.t = t0 + t; S.lastDock = S.t;
  for (const r of S.hangar || []) if (r.job.kind === 'delivery') { r.job.days -= t / 90; if (r.job.days <= 0) r.job = { kind: 'idle' }; }
  const by = S.stats.by || {}, total = Math.max(1, Object.values(by).reduce((a, v) => a + Math.max(0, v), 0)), fleetGain = Math.round(gain * clamp((by.fleet || 0) / total, 0, 1)); // (the hangar's runs are in the income average already)
  const canAfford = upgradeList(S).filter(u => u.affordable).map(u => u.key), declined = [];
  const bought = []; for (const f of S.fx.slice(fx0)) if (f.type === 'orderFitted') { const b = bought.find(x => x.name === f.name && x.kind === f.kind); if (b) { b.n++; b.cost += Math.round(f.cost || 0); } else bought.push({ kind: f.kind, key: f.key, id: f.id, name: f.name, cost: Math.round(f.cost || 0), n: 1, goal: f.goal || null }); } // (round eleven: what Teller bought away, the same thing counted once with n)
  if (canAfford.length && !aiBuys(S) && !bought.length) declined.push({ what: 'buy upgrades', why: 'upgrades are yours to order: Spending is set to "Upkeep and goals"', keys: canAfford });
  for (const d of awayDeclined(S, t0)) declined.push({ what: d.what, why: d.why }); // (round fourteen: only what the orders as they stand now would still decline)
  Object.assign(summary, { fleet: fleetGain, bought, boughtNothing: !bought.length, canAfford: bought.length ? [] : canAfford, declined, rank: { from: R0.n, to: rankState(S).n, xp: Math.round(rankState(S).xp - R0.xp), name: RANK.names[rankState(S).n] } });
  if (S.ledger) S.ledger.t += t * eff * nodeK(S, 'ledger', 1); // round ten: Teller goes on learning the markets, at the offline share
  if (hasNode(S, 'nightWatch') && summary.kills > 0) { const fams = S.ship.bays.filter(b => b.id && OUTFITS[b.id].kind === 'turret').map(b => OUTFITS[b.id].family); for (const f of fams) armProof(S, f, summary.kills / fams.length); }
  summary.goals = goalsInfo(S).filter(g => g.state !== 'done').slice(0, 3); summary.suggest = summary.goals.length ? null : suggestGoal(S); summary.marks = (S.book && S.book.marks) || 0; summary.ledger = Math.round(ledgerK(S) * 100); // (round ten: with no goal set, the welcome card offers the next one)
  summary.learned = S.fx.slice(fx0).filter(f => f.type === 'learned').map(f => ({ id: f.id, name: f.name, branch: f.branch, by: f.by }));
  summary.log = awayLog(S, t0); summary.storyWaits = storyWaits(S); summary.rateK = +awayK(S).toFixed(2); // round fourteen: the log of the time away only; why the story did not move
  S.helmLanded = false;
  S.away = { seconds: t, gain, ...summary, rate: S.income.slow || S.income.rate || 0, share: eff };
  updateGoal(S);
  return { seconds: t, gain, summary, canAfford };
}

export function fmt(n) {
  n = Math.round(n);
  const a = Math.abs(n);
  if (a >= 1e12) return (n / 1e12).toFixed(2) + 'T';
  if (a >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (a >= 1e4) return (n / 1e3).toFixed(1) + 'k';
  return n.toLocaleString('en-US');
}
export { ratingName, GOVS, STORY, WORLD, COMBAT };
// For tests only: the insides a check needs to stage a scene.
export const _t = { fameNow, backupTick, renownTick, renownDefeat, renownSpace, xpGain, rankState, renownArrive, titleTick, buyYard: (S, id) => buyYardWork(S, id), armAll(S) { const st = armState(S); for (const f of Object.keys(ARMOURY)) st.open[f] = 3; S._up = null; }, armState, armLive, armTick, armKill, goalStep, goalParse, goalTick, starStore, savingTarget, bookState, markEarn, markTick, legacyRefund, haggleMood, cardQuiet, tidyText, freshName, yardFitList, crewPack, speciesSpawn, doctrineFit, doctrineAI, shock, fireEmp, layMine, seedMines, stepMines, spawnDrones, launchDrones, stowDrones, startTow, endTow, nestOf, assistDone, thanksTick2, speciesTick, buyoffHail, raiseHail, tauntHail, beatenBy, stripBay, friendFavour, classFor, beaten, mineHostile, orders, hangarDay, storeShip, buyHull, offerTick, hailAnswer, declineNote, whereSold, spawnEscorts, fleetRef, pilotFor, joinSquad, squadTick, breakNow, fly, saga, emg, grudge, nemesisReturn, befriend, hunterTick, borderTick, lastStand, bossSetup, dropPod, surrenderHail, layAmbush, convoyRaid, raidGrab, scavTick, spawnBounties, repAdd, spawnPirate, spawnNpc, spawnPatrol, spawnTrader, damage: (S, tgt, amount, bonus, from, at) => damage(S, tgt, amount, bonus, from, at, true), damageLive: damage, killShip, boardShip, openHail, tributeHail, encounterTick, ambientTick, addEvent, eventTick, refreshShip, enterSystem, launch, fleetUpkeep, tributeDay, addLead, takeFlagship, stringJobs, completeMission, fightOdds, npcOutfits, HAILS };
Object.assign(_t, { rocksFor, buildRocks, fieldOf, rockBlock, rockAt, coverRock, coverPoint, setRocks(S, rocks) { S.rocksKey = fieldSeed(S) + ':' + S.sysId; S.rocks = rocks; ROCKS_NOW = rocks; return rocks; } }); // asteroid fields (setRocks: a test's own rocks for the system we are in)
Object.assign(_t, { refreshAccess, land, kinRep, nationOf, patrolPack, raidGov, spawnRaid, closedTo, customsK, warHostile, rebate, repAdd, speciesFor, killStanding, spawnTrader, bountyOdds, bountyNerve }); // seven nations (bountyOdds / bountyNerve: what planMissions asks before it goes after a bounty)
export const explored = S => S.gal.systems.filter(s => s.visited).length / S.gal.systems.length;
// [story hook] what the story engine may reach: existing functions only, handed over once.
if (TALE_MOD && typeof TALE_MOD.bind === 'function') TALE_MOD.bind({ openHail, resolveHail, HAILS, spawnNpc, spawnPatrol, npcPower, fleetRef, repAdd, earn, logMsg, befriend, killShip, acceptMission, planNext, bfsSys, tripTime, contestHail, hostileToPlayer, pilotFor, sysOf, stageRate, priceAt, planetById, fmt, hullRank, act, uid: () => UID++, orders: typeof orders === 'function' ? orders : null, shipJob: typeof shipJob === 'function' ? shipJob : null, sized, npcOutfits });

// ================================================================ round twelve: nation fleets and titans (docs/FLEETS.md; numbers in FLEETS and TITANS, src/data.js)
// Every nation flies its own line of four (FLEETS.lines; FLEET_CLASS[type] = { gov, cls, short, tell }), crewed by its own people and fighting their way (fleetDoc, fleetStep).
// Patrols are sized to the captain as before (sizedLine: a heavier class at a greener crew in rough space); a capital is flown at its own strength (spawnCapital) and is
// dread when it is hostile and outclasses the fleet (fleetDread). Nations at war meet in fleet actions at their borders (fleetAction; the old side hail asks whose side).
// Titans (TITANS) are galaxy records (S.titans) that tour their nation's territory (fleetWorld) and are ships only in the captain's system (titanSpawn, titanAI).
// What a watcher can read:
//   e.fleetCls ('light' | 'line' | 'heavy' | 'capital'), e.cap (a capital at its own strength), e.tEsc (launched by the titan with this id)
//   e.titan (sovereign | ark | sleeper | hive | bloom | packmother | shell), e.titanRec (its record), e.mood ('hostile' | 'ally' | 'sight'), e.dormant / e.wakeT (the Long Sleeper),
//   e.tl (the titan's targets now), e.towing { id, until } (a Sirren tow beam), S.titans [{ id, kind, gov, sys, until, hopT, hf, sf, seen, leaving, next }], S.titanT (next arrival).
// fx: titanSighted { kind, gov, sys }, titanArrive { e, gov, kind, sys, mood }, titanDepart { e, gov, kind, sys, galaxy }, titanMood { e, kind, mood, was },
//   titanLaunch { e, n, types }, titanSig { e, kind, sig } with one of titanBarrage { e, n } / titanTow { e, target, t, wreck } / titanStrike { e, target, amount } /
//   titanSwarm { e, n, wave } / titanPulse { e, r, n } / titanPack { e, n, target } / titanStrip { e, target, what } / titanSalvage { e, target } / titanWake { e, t },
//   titanFelled { e, kind, gov, by, bounty }; capitalArrive { e, gov, cls, hostile }, capitalFelled { e, gov, bounty }, fleetAction { gov, vs, sys, n, cap },
//   volley { e, n }, coldStrike { e, target }, siphon { e, n, r }, grapple { e, target, t }, fleetTow { e, target, t }. Tallies: S.stats.f12.
const f12 = S => S.stats.f12 || (S.stats.f12 = { capitals: 0, actions: 0, sighted: 0, seen: 0, hostile: 0, allied: 0, fights: 0, felled: 0, fallen: 0, capFelled: 0, launches: 0, sigs: {}, dread: 0 });
const fleetLineOf = gov => FLEETS.lines[gov] || null;
const titanPaper = e => Math.sqrt(Math.max(e.d.dps, 1.5) * (e.hullMax + e.shieldMax));
// A patrol's hull: sized to the captain as ever; in rough space the next class up at a greener crew (the same strength).
function sizedLine(S, list, frac) {
  const z = sized(S, list, frac), sys = sysOf(S), i = list.indexOf(z.type);
  if (!sys || sys.danger < FLEETS.heavyDanger || i < 0 || i >= list.length - 1) return z;
  const up = list[i + 1], k = z.power / npcPower(up);
  return k < FLEETS.heavyMin ? z : { type: up, scale: { hp: k, dmg: k }, power: z.power, rank: '' };
}
// The people's ways on a nation's own hull (flags only: the cuts to hull and guns are the species doctrine's).
function fleetDoc(S, e) {
  const C = FLEET_CLASS[e.type]; if (!C || e.team === 'pirate' || e.titan) return;
  e.fleetCls = C.cls; const cap = C.cls === 'capital', big = cap || C.cls === 'heavy';
  if (C.gov === 'fed') e.volley12 = true;
  else if (C.gov === 'kes') { if (C.cls === 'heavy') e.carrier = Math.max(e.carrier || 0, FLEETS.ways.kes.hive.n); if (cap) e.hive12 = { waves: 0, t: 0 }; }
  else if (C.gov === 'reb') e.coldFirst = cap ? FLEETS.ways.reb.cold.capFirst : FLEETS.ways.reb.cold.first;
  else if (C.gov === 'aur' && big) e.tow12 = { t: 0 };
  else if (C.gov === 'tol' && big) e.grip12 = { t: 0 };
  else if (C.gov === 'ool' && cap) e.field12 = { t: 0 };
  else if (C.gov === 'rha' && cap) e.pack12 = { called: false };
}
// A Sirren crew carries no fixed guns: what the hull would have fired forward goes to its turrets (the same paper damage).
function sirrenTurrets(S, e) {
  if (e.species !== 'avian' || e.role === 'trader' || e.titan || !e.outfits.some(k => OUTFITS[k] && OUTFITS[k].kind === 'weapon')) return;
  if (!e.outfits.some(k => OUTFITS[k] && OUTFITS[k].kind === 'turret')) return;
  const dps0 = e.d.dps; e.outfits = e.outfits.filter(k => !(OUTFITS[k] && OUTFITS[k].kind === 'weapon')); e.bays = null; syncBays(e);
  const d = derive(e.type, e.outfits, S, e.scale || 1, true), k = dps0 / Math.max(1, d.dps);
  d.dps *= k; d.turretDps *= k; d.shieldDps *= k; d.dmgMult = (d.dmgMult || 1) * k; e.d = d; e.cd = []; e.noGuns = true;
}
// n ships of a nation's line in one squadron: comp = [[class, weight], ...] with the lead first, the whole sized as ONE crew of frac of the flagship.
function lineSquad(S, gov, role, comp, frac, o = {}) {
  const L0 = fleetLineOf(gov); if (!L0) return 0;
  const split = COMBAT.crews.split, unit = frac / (comp[0][1] + split * comp.slice(1).reduce((a, x) => a + x[1], 0)), P = Math.max(60, powerOf(S.ship.d)); let L = null, n = 0;
  for (const [cls, w] of comp) {
    const type = L0[FLEETS.classes.indexOf(cls)] || L0[0], k = clamp(P * unit * w / npcPower(type), 0.5, 7);
    const e = spawnNpc(S, type, { gov, role, team: teamOf(gov), scale: { hp: k, dmg: k }, war: true, law: true, ...o, ...(L ? { at: { x: L.x, y: L.y }, byJump: false } : {}) });
    if (o.against) e.against = o.against;
    if (L) { e.ang = L.ang; e.vx = L.vx; e.vy = L.vy; e.spawn = L.spawn; e.ai.dest = L.ai.dest; }
    doctrineFit(S, e, {});
    if (L) joinSquad(S, e, L); else { L = e; joinSquad(S, e, null); }
    n++;
  }
  return n;
}
// A capital at its own strength (the galaxy's scale and FLEETS.capital.capK on its paper, never sized to the captain), with a line ship on its wing.
function spawnCapital(S, gov, o = {}) {
  const L = fleetLineOf(gov); if (!L) return null;
  const gs = enemyScale(S), K = FLEETS.capital.capK, sys = sysOf(S);
  const e = spawnNpc(S, L[3], { gov, role: 'patrol', team: teamOf(gov), scale: { hp: gs * K, dmg: (1 + (gs - 1) * 0.5) * K }, war: true, law: true, ...o });
  e.cap = true; e.scanned = true; e.rank = ''; if (o.against) e.against = o.against;
  doctrineFit(S, e, {}); joinSquad(S, e, null);
  if (!o.alone && S.ents.length < WORLD.maxAmbient + 8) { const w = spawnPatrol(S, gov, e.role, { at: { x: e.x, y: e.y }, byJump: false, frac: 0.3, solo: true, ...(o.against ? { against: o.against } : {}) }); if (w) { w.ang = e.ang; joinSquad(S, w, e); } }
  sys.capT = S.t + FLEETS.capital.cd; f12(S).capitals++;
  const hostile = hostileToPlayer(S, e); S.fx.push({ type: 'capitalArrive', e, gov, cls: e.type, hostile, x: e.x, y: e.y });
  if (!hostile && S.mode === 'space' && S.t > (S.capHailT || 0)) { S.capHailT = S.t + FLEETS.capital.hailCd; tell(S, `fleet.${gov}.capital.hail`, { name: shipName(e), ship: SHIPS[S.ship.type].name, gov, system: sys.name }, `${cap(aShip(e))} is on station in ${sys.name}, her line around her.`, 'event'); }
  return e;
}
// On arrival: a capital may be on station in its own space (its capital, a border at war, anywhere else at a lower chance).
function capitalOn(S, sys) {
  if (!LAW_GOVS.includes(sys.gov) || (S.control && S.control[sys.id]) || S.t < (sys.capT || 0) || S.t < (S.graceT || 0) || S.ents.length > WORLD.maxAmbient + 4) return;
  const C = FLEETS.capital.on, war = !!(sys.border && sys.border.some(g => atWar(S, g, sys.gov)));
  if (Math.random() < (sys.capital ? C.home : war ? C.war : C.any)) spawnCapital(S, sys.gov, {});
}
// A fleet action: two nations at war meet at their border, each with a line squadron (a heavy each later; a capital on one side late in the game).
function fleetAction(S, gov) {
  const sys = sysOf(S), home = sys.gov, A = FLEETS.action, P = powerOf(S.ship.d);
  if (!atWar(S, gov, home) || S.t < (S.actionT || 0) || S.ents.length > WORLD.maxAmbient + 4 || !fleetLineOf(gov) || !fleetLineOf(home)) return false;
  S.actionT = S.t + A.cd;
  const from = sys.links.find(l => S.gal.systems[l].gov === gov) ?? sys.links[0], comp = A.comp.map(x => x.slice()); if (P >= A.heavyAt) comp.unshift(['heavy', 1.6]);
  const capSide = P >= A.capAt && Math.random() < A.capShare ? (Math.random() < 0.5 ? gov : home) : null;
  let n = lineSquad(S, gov, 'raid', comp, A.frac, { byJump: true, from, against: home });
  n += lineSquad(S, home, 'patrol', comp, A.frac, {});
  if (capSide) { const c = spawnCapital(S, capSide, capSide === gov ? { role: 'raid', byJump: true, from, against: home, alone: true } : { alone: true }); if (c) n++; }
  sys.alarmT = S.t; S.stats.battles = (S.stats.battles || 0) + 1; f12(S).actions++;
  tell(S, `fleet.${gov}.battle`, { gov, foe: home, system: sys.name }, `A ${GOVS[gov].short} battle line has jumped into ${sys.name}. The ${GOVS[home].short} line forms to meet it.`, 'event');
  S.fx.push({ type: 'battle', gov, vs: home, fleet: true, n }, { type: 'fleetAction', gov, vs: home, sys: sys.id, n, cap: capSide });
  emg(S, 'f12-action'); return true;
}
// Every tick, on a nation's own hull (from aiShip): the volley, the cold first pass, the tow beam, the grapple, the field, the pack call, the drone waves.
function fleetStep(S, e, dt) {
  if (e.dead || e.disabled || e.yielded || e.ai.broken || e.truce || e.drone) return;
  const t = e.target, on = !!t && !t.dead && !t.disabled && hostile(S, e, t), sh = S.ship, W = FLEETS.ways, d = on ? dist(e, t) : 0;
  if (e.volleyEnd && S.t > e.volleyEnd) { e.volleyEnd = 0; e.rage = 1; }
  if (e.volley12 && on && !(e.lead && !e.lead.dead)) {
    const V = W.fed.volley; if (!e.vT) e.vT = S.t + 3;
    if (S.t >= e.vT) { e.vT = S.t + V.every; let n = 0; for (const m of (e.squad ? e.squad.m : [e])) if (!m.dead && !m.disabled) { m.rage = V.k; m.volleyEnd = S.t + V.t; n++; } S.fx.push({ type: 'volley', e, n, x: e.x, y: e.y }); emg(S, 'f12-volley', 5); }
  }
  if (e.coldFirst) {
    const C = W.reb.cold;
    if (!e.coldSprung && hostileToPlayer(S, e) && S.mode === 'space') e.holdFire = dist(e, sh) > C.r;
    if (on && !e.coldSprung && d < C.r) { e.coldSprung = true; e.holdFire = false; e.firstT = S.t + C.t; e.coldK = e.coldFirst; S.fx.push({ type: 'coldStrike', e, target: t, x: e.x, y: e.y }); emg(S, 'f12-cold', 5); }
  }
  if (e.tow12) {
    const T = W.aur.tow, w = e.towing;
    if (w) { const o = S.ents.find(x => x.id === w.id) || (sh.id === w.id ? sh : null); if (!o || o.dead || S.t > w.until || dist(e, o) > T.r * 1.4 || (o === sh && S.mode !== 'space')) e.towing = null; else towPull(S, e, o, T.pull, dt); }
    else if (on && d < T.r && S.t > e.tow12.t && !t.titan && !t.drone) { e.tow12.t = S.t + T.every; e.towing = { id: t.id, until: S.t + T.t }; S.fx.push({ type: 'fleetTow', e, target: t, t: T.t, x: t.x, y: t.y, point: 'tow' }); if (t === sh) { corner(S, 'tow'); fightWhy(S, e, 'tow'); } emg(S, 'f12-tow', 5); }
  }
  if (e.grip12 && on && S.t > e.grip12.t && d < W.tol.grapple.r + SHIPS[e.type].len * 0.5 + SHIPS[t.type].len * 0.4 && !t.titan) {
    const G = W.tol.grapple; e.grip12.t = S.t + G.every; damage(S, t, (t.hullMax + t.shieldMax) * G.hit, 1, e, null, true);
    S.fx.push({ type: 'grapple', e, target: t, t: G.t, x: t.x, y: t.y, point: 'ring' }); emg(S, 'f12-grapple', 5);
    if (t === sh && e.cap && !e.gripped) { e.gripped = true; const s0 = sh.shield, b = stripBay(S); sh.shield = Math.min(sh.shieldMax, s0); if (b) logMsg(S, `${cap(shipName(e))}'s grapple tears the ${b.name} off its mount.`, 'combat'); }
  }
  if (e.field12 && on && S.t > e.field12.t) {
    const Fd = W.ool.field, r = Fd.r + SHIPS[e.type].len * 0.5; e.field12.t = S.t + Fd.every; let n = 0;
    for (const o of S.pool || []) { if (o === e || o.dead || o.drone || (o === sh && S.mode !== 'space') || !hostile(S, e, o) || (o.x - e.x) ** 2 + (o.y - e.y) ** 2 > r * r) continue; shock(S, e, o, 0.8); if (o.shield > 0) o.shield *= 1 - Fd.drain; n++; }
    if (n) { S.fx.push({ type: 'siphon', e, n, r, x: e.x, y: e.y, point: 'emitters' }); emg(S, 'f12-siphon', 5); }
  }
  if (e.pack12 && on && !e.pack12.called && S.ents.length < WORLD.maxAmbient + 12) {
    const Pk = W.rha.pack, L0 = fleetLineOf('rha'); e.pack12.called = true; const unit = Pk.power * titanPaper(e) / Pk.n; let L = null, n = 0;
    for (let i = 0; i < Pk.n; i++) { const type = i ? L0[0] : L0[1], k = clamp(unit / npcPower(type), 0.5, 7), a = e.ang + Math.PI + (i - Pk.n / 2) * 0.5;
      const m = spawnNpc(S, type, { gov: e.gov, role: e.role, team: e.team, scale: { hp: k, dmg: k }, war: true, law: true, at: { x: e.x + Math.cos(a) * 1800, y: e.y + Math.sin(a) * 1800 } });
      m.spawn = 'jump'; m.species = 'raptor'; m.against = e.against; m.hostileP = e.hostileP; m.target = t; m.fast = true; m.canBoost = true; doctrineFit(S, m, {}); if (L) joinSquad(S, m, L); else { L = m; joinSquad(S, m, null); } n++; }
    if (L) { L.packN = n; S.fx.push({ type: 'packcall', lead: L, n, x: L.x, y: L.y }); callout(S, e, 'pack', {}); if (t === sh) fightWhy(S, e, 'reinforce'); emg(S, 'f12-pack'); }
  }
  if (e.hive12 && on && e.hive12.waves < W.kes.hive.waves && S.t > e.hive12.t) {
    const H = W.kes.hive; if (!e.hive12.t) { e.hive12.t = S.t + H.waveT * 0.5; return; }
    e.hive12.t = S.t + H.waveT; e.hive12.waves++; const sp = droneSpec(e, H.wavePower * titanPaper(e), H.waveN), k = spawnDrones(S, e, H.waveN, sp.dps, sp.hull);
    if (k) { S.fx.push({ type: 'swarm', e, n: k, wave: e.hive12.waves, x: e.x, y: e.y }); callout(S, e, 'swarm', {}); if (t === sh) fightWhy(S, e, 'reinforce'); }
  }
}
// A tow beam: the held ship is drawn toward the one holding it (a Sirren line ship, the Ark), its drive held while it lasts.
function towPull(S, e, o, pull, dt) {
  const a = Math.atan2(e.y - o.y, e.x - o.x), dd = dist(e, o), stop = SHIPS[e.type].len * 0.5 + SHIPS[o.type].len * 0.5 + 60; if (dd < stop) return;
  o.vx += Math.cos(a) * pull * dt * 2; o.vy += Math.sin(a) * pull * dt * 2; const v = Math.hypot(o.vx, o.vy), cap0 = Math.max(pull, o.d.speed * 0.5); if (v > cap0) { o.vx *= cap0 / v; o.vy *= cap0 / v; }
  if (o === S.ship && !S.manual && (!S.cornered || S.t > S.cornered.until - 1)) corner(S, 'tow');
}
// Our odds against one ship with the fleet at full strength (what the dread mark reads: a fleet that has taken hits is still the fleet it was, and runs by the ordinary rules).
function fullOdds(S, e) { const P = fleetRef(S); return P * P * ECON.aim / Math.max(1, e.d.dps * (e.hull + e.shield) * (e.oddsK || 1)); }
// Once a second in space: who is dread now (a hostile capital or titan that outclasses the fleet), titans' moods.
function fleetTick(S) {
  const sh = S.ship;
  for (const e of S.ents) {
    if (e.dead || e.disabled || !(e.cap || e.titan)) continue;
    if (e.titan) titanMoodTick(S, e);
    const now = hostileToPlayer(S, e) && fullOdds(S, e) < FLEETS.dreadOdds; e.dread = now;
    if (now && !e.dreadShown && S.mode === 'space') {
      e.dreadShown = true; const R = e.titanRec; if (R && S.t - (R.dreadT ?? -1e9) < TITANS.againT) { S.encounter = { kind: 'danger', t0: S.t, id: e.id, name: shipName(e) }; continue; } if (R) R.dreadT = S.t;
      f12(S).dread++; S.fx.push({ type: 'encounter', kind: 'danger', e, x: e.x, y: e.y, name: shipName(e) }); S.encounter = { kind: 'danger', t0: S.t, id: e.id, name: shipName(e) }; emg(S, 'dread');
      if (e.titan) tell(S, `titan.${e.titan}.hostile`, { name: shipName(e), ship: SHIPS[sh.type].name, system: sysOf(S).name, gov: e.gov }, `${cap(shipName(e))} has turned toward us. Nothing we have can stand against that.`, 'combat');
      else tell(S, `fleet.${e.gov}.capital.dread`, { name: shipName(e), hull: SHIPS[e.type].name, system: sysOf(S).name, gov: e.gov }, `${cap(aShip(e))} has us on her plot, and she is more than a match for us.`, 'combat');
    }
  }
}

// ---------------------------------------------------------------- titans: the galaxy's records
function titanMood(S, r) {
  if (!r || S.t < (r.calmT || 0)) return 'sight';
  const rep = S.rep[r.gov] ?? 0;
  if ((S.titanWar && S.titanWar[r.gov]) || r.provoked || rep <= TITANS.hateRep) return 'hostile';
  if (rep >= TITANS.loveRep) return 'ally';
  if (rep >= TITANS.respectRep) return r.allyRoll || (r.allyRoll = Math.random() < TITANS.allyShare ? 'ally' : 'sight');
  return 'sight';
}
function titanMoodTick(S, e) {
  const r = e.titanRec; if (!r) return;
  if (e.hostileP && e.mood !== 'hostile' && e.provoked) r.provoked = true;
  const m = titanMood(S, r), was = e.mood; if (m === was) return;
  e.mood = m; e.hostileP = m === 'hostile'; e.yielded = false;
  for (const x of S.ents) if (x.tEsc === e.id && !x.dead) { x.hostileP = e.hostileP; x.yielded = false; }
  S.fx.push({ type: 'titanMood', e, kind: e.titan, mood: m, was, x: e.x, y: e.y });
  if (m === 'hostile') f12(S).hostile++;
}
function titanCome(S) {
  const own = {}; for (const s of S.gal.systems) if (LAW_GOVS.includes(s.gov) && TITAN_OF[s.gov]) (own[s.gov] || (own[s.gov] = [])).push(s);
  const gs = Object.keys(own).filter(g => own[g].length >= 3 && g !== S.titanLast); if (!gs.length) { S.titanT = S.t + TITANS.every[0]; return null; }
  const gov = gs[(Math.random() * gs.length) | 0], kind = TITAN_OF[gov], K = TITANS.kinds[kind], cap0 = S.gal.capitals && S.gal.capitals[gov];
  const start = cap0 != null && S.gal.systems[cap0] && S.gal.systems[cap0].gov === gov ? cap0 : own[gov][(Math.random() * own[gov].length) | 0].id;
  const [s0, s1] = TITANS.stay, [h0, h1] = TITANS.hop;
  const r = { id: UID++, kind, gov, sys: start, t0: S.t, until: S.t + s0 + Math.random() * (s1 - s0), hopT: S.t + h0 + Math.random() * (h1 - h0), hf: 1, sf: 1, seen: false, leaving: false, next: null, prev: null, visits: 0 };
  S.titans.push(r); S.titanLast = gov; f12(S).sighted++;
  S.fx.push({ type: 'titanSighted', kind, gov, sys: start, name: K.name });
  tell(S, `titan.${kind}.rumour`, { name: K.name, gov, system: S.gal.systems[start].name }, `Word on the lanes: ${K.name} has been seen in ${S.gal.systems[start].name}, in ${GOVS[gov].short} space.`, 'event');
  if (start === S.sysId) titanSpawn(S, r, null);
  return r;
}
// The next system on its tour: a neighbour in its own territory (now and then the one nearest the captain), not the one it came from if it can help it.
function titanNext(S, r) {
  const sys = S.gal.systems[r.sys], c = sys.links.filter(l => S.gal.systems[l].gov === r.gov); if (!c.length) return r.sys;
  const pick = c.length > 1 ? c.filter(l => l !== r.prev) : c;
  if (Math.random() < TITANS.nearK) { const D = bfsSys(S, S.sysId, 30, false); let b = pick[0], bd = Infinity; for (const l of pick) { const v = D.get(l) ?? 99; if (v < bd) { bd = v; b = l; } } return b; }
  return pick[(Math.random() * pick.length) | 0];
}
function titanJump(S, r, nx) {
  r.leaving = false; const was = r.sys;
  if (nx == null) {
    r.gone = true; S.titanT = S.t + TITANS.every[0] + Math.random() * (TITANS.every[1] - TITANS.every[0]);
    S.fx.push({ type: 'titanDepart', e: null, gov: r.gov, kind: r.kind, sys: was, galaxy: true });
    if (r.seen) tell(S, `titan.${r.kind}.depart`, { name: TITANS.kinds[r.kind].name, gov: r.gov }, `${cap(TITANS.kinds[r.kind].name)} has gone out of the Reach again.`, 'event');
    return;
  }
  r.prev = was; r.sys = nx; r.hopT = S.t + TITANS.hop[0] + Math.random() * (TITANS.hop[1] - TITANS.hop[0]); r.hf = Math.min(1, r.hf + TITANS.hopMend); r.sf = 1;
  if (nx === S.sysId && nx !== was) titanSpawn(S, r, was);
}
// Every five seconds (progressTick): titans come, move on and go; a hostile one that would be dread makes its system one Teller routes round.
function fleetWorld(S, dt) {
  if (S.titanGal !== S.galIndex || !Array.isArray(S.titans)) { S.titanGal = S.galIndex; S.titans = []; S.titanT = S.t + TITANS.first * (0.8 + 0.4 * Math.random()); }
  if (!S.titans.some(r => !r.gone) && S.t >= S.titanT && S.t > (S.crossingT || 0)) titanCome(S);
  for (const r of S.titans) {
    if (r.gone) continue;
    const here = r.sys === S.sysId, e = here ? S.ents.find(x => x.titanRec === r && !x.dead) : null;
    if (!e) { r.hf = Math.min(1, r.hf + TITANS.regen * dt); r.sf = Math.min(1, r.sf + TITANS.regen * 4 * dt); }
    if (here && !e && !r.leaving && S.mode === 'space' && S.t > (S.crossingT || 0)) { titanSpawn(S, r, null); continue; }
    if (e && S.t - (e.lastHitT ?? -99) < 30) { r.hopT = Math.max(r.hopT, S.t + 30); r.until = Math.max(r.until, S.t + 30); }
    if (r.leaving) { if (!e || S.t > (r.leaveT || 0)) { if (e) { e.dead = true; e.silent = true; S.fx.push({ type: 'npcjump', dir: 'out', x: e.x, y: e.y, ang: e.ang, e }, { type: 'titanDepart', e, gov: r.gov, kind: r.kind, sys: r.sys, galaxy: r.next == null }); } titanJump(S, r, r.next); } continue; }
    if (S.t >= r.hopT) { r.next = S.t >= r.until ? null : titanNext(S, r); if (r.next === r.sys) { r.hopT = S.t + TITANS.hop[0]; continue; } if (e) { r.leaving = true; r.leaveT = S.t + 120; } else titanJump(S, r, r.next); }
    if (titanMood(S, r) === 'hostile' && titanOddsEst(S, r) < FLEETS.dreadOdds) (S.avoid || (S.avoid = {}))[r.sys] = S.t + 400;
  }
  S.titans = S.titans.filter(r => !r.gone);
}
// Our odds against a titan we have not met yet (its record, the galaxy's scale, oddsK): what the router reads.
function titanOddsEst(S, r) {
  const K = TITANS.kinds[r.kind], B = SHIPS[K.type], gs = enemyScale(S), m = fleetSums(S);
  return (m.dps * ECON.aim * m.hp) / Math.max(1, K.dps * TITANS.dpsK * (1 + (gs - 1) * 0.5) * (B.hull * r.hf + B.shield * r.sf) * gs * TITANS.hpK * TITANS.oddsK);
}

// ---------------------------------------------------------------- titans: the ship in the captain's system
function titanSpawn(S, r, from) {
  if (S.ents.some(x => x.titanRec === r && !x.dead)) return null;
  const K = TITANS.kinds[r.kind], B = SHIPS[K.type], gs = enemyScale(S), dk = 1 + (gs - 1) * 0.5, sys = sysOf(S);
  const o = { gov: r.gov, role: 'titan', team: teamOf(r.gov), war: true, law: true, name: K.name };
  if (from != null && sys.links.includes(from)) { o.byJump = true; o.from = from; }
  else { const a = Math.random() * TAU, R0 = r.kind === 'sleeper' ? 1100 + Math.random() * 500 : 1200 + Math.random() * 1000; o.at = { x: Math.cos(a) * R0, y: Math.sin(a) * R0 }; }
  const e = spawnNpc(S, K.type, o);
  e.titan = r.kind; e.titanRec = r; e.scanned = true; e.hailed = true; e.offered = true; e.thanked = true; e.doc8 = false; e.rank = '';
  e.hullMax = Math.round(B.hull * gs * TITANS.hpK); e.shieldMax = Math.round(B.shield * gs * TITANS.hpK); e.hull = e.hullMax * clamp(r.hf, 0.05, 1); e.shield = e.shieldMax * clamp(r.sf, 0, 1);
  e.d = { ...e.d, dps: K.dps * dk * TITANS.dpsK, turretDps: 0, shieldDps: K.dps * dk * TITANS.dpsK, weapons: [], speed: B.speed, accel: B.accel, turn: B.turn, dmgMult: 1 };
  e.cd = []; e.bays = e.turrets = []; e.dmgK = dk; e.oddsK = TITANS.oddsK; e.regenK = 0.03; e.species = GOVS[r.gov].people; e.spLock = true;
  e.quirk = null; e.style = 'capital'; e.arch = 'titan'; e.canBoost = false; e.pilot = { agg: 0.6, disc: 1, greed: 0, cow: 0, skill: 0.8, breakAt: 0 };
  e.hp12 = Array.from({ length: K.hp }, (_, i) => ({ i, cd: Math.random() * 2 })); e.launchN = 0; e.launchT = 0; e.sigT = S.t + 6; e.sigN = 0;
  e.bounty = Math.round(TITANS.bounty * rich(S) * (1 + COMBAT.bountyGal * S.galIndex));
  if (r.kind === 'sleeper' && !r.woke) { e.dormant = true; e.vx = e.vy = 0; }
  e.mood = titanMood(S, r); e.hostileP = e.mood === 'hostile';
  // (seen here inside againT: the same ship back in sight after a landing or a short hop; fx `again`, no line, and the renderer need not make a moment of it)
  const again = r.shownSys === S.sysId && S.t - (r.shownT ?? -1e9) < TITANS.againT; r.shownSys = S.sysId; r.shownT = S.t;
  r.seen = true; r.visits = (r.visits || 0) + 1; if (!again) f12(S).seen++; if (e.hostileP && !again) f12(S).hostile++;
  S.fx.push({ type: 'titanArrive', e, gov: r.gov, kind: r.kind, sys: S.sysId, mood: e.mood, x: e.x, y: e.y, jump: !!o.byJump, again });
  if (!again) tell(S, `titan.${r.kind}.arrive`, { name: K.name, gov: r.gov, system: sys.name, mood: e.mood, ship: SHIPS[S.ship.type].name, dormant: !!e.dormant }, r.kind === 'sleeper' && e.dormant ? `${cap(K.name)} lies by the star in ${sys.name}, cold and still, the size of a moon's shadow.` : `${cap(K.name)} ${o.byJump ? 'comes out of the jump' : 'is here'} in ${sys.name}. Everything else in the sky looks small.`, 'event');
  emg(S, 'titan-' + r.kind);
  return e;
}
// Who the titan's hardpoints are on: up to three, the flagship first when it is the enemy, then whoever hit it last, then the nearest.
function titanTargets(S, e, K) {
  const reach = K.range + SHIPS[e.type].len * 0.5, sh = S.ship, out = [];
  for (const o of S.pool || []) {
    if (o === e || o.dead || o.disabled || (o === sh && S.mode !== 'space') || !hostile(S, e, o)) continue;
    const d = dist(e, o); if (d > reach + (e.mood !== 'sight' ? 600 : 0)) continue;
    out.push([o, d * (o === sh ? 0.5 : 1) * (e.lastHit === o ? 0.6 : 1) * (o.drone ? 2 : 1)]);
  }
  out.sort((a, b) => a[1] - b[1]); e.tl = out.slice(0, 3).map(x => x[0]); e.target = e.tl[0] || null;
}
function titanAI(S, e, dt) {
  const r = e.titanRec, K = TITANS.kinds[e.titan], sh = S.ship, ai = e.ai, len = SHIPS[e.type].len;
  if (r) { r.hf = e.hull / Math.max(1, e.hullMax); r.sf = e.shield / Math.max(1, e.shieldMax); }
  if (e.yielded) { e.yielded = false; e.hostileP = false; if (r) { r.calmT = S.t + 150; r.provoked = false; } e.mood = 'sight'; }
  ai.scanT = (ai.scanT || 0) - dt; if (ai.scanT <= 0) { ai.scanT = 0.6; titanTargets(S, e, K); }
  const tl = (e.tl || []).filter(o => !o.dead && !o.disabled); e.tl = tl;
  if (e.dormant) {
    setIntent(S, e, 'dormant'); e.thrust = 0; e.vx *= 0.97; e.vy *= 0.97; moveShip(e, dt);
    const near = S.mode === 'space' && dist(e, sh) < K.sig.wakeR;
    if ((e.mood === 'hostile' && near) || S.t - (e.lastHitT ?? -99) < 2 || (e.mood === 'ally' && S.fight && near)) { e.dormant = false; e.wakeT = S.t + K.sig.wakeT; if (r) r.woke = true; S.fx.push({ type: 'titanWake', e, t: K.sig.wakeT, x: e.x, y: e.y }); tell(S, 'titan.sleeper.wake', { name: K.name, system: sysOf(S).name }, `${cap(K.name)} is waking. Light is moving under the stone.`, 'combat'); emg(S, 'titan-wake'); }
    return;
  }
  if (S.t < (e.wakeT || 0)) { setIntent(S, e, 'waking'); e.thrust = 0; moveShip(e, dt); return; }
  if (r && r.leaving) {
    const links = sysOf(S).links, jp = r.next != null && links.includes(r.next) ? jumpPoint(S, S.sysId, r.next) : jumpPoint(S, S.sysId, links[0]);
    setIntent(S, e, 'depart'); const d = steerTo(e, jp.x, jp.y, dt, { thru: true, max: e.d.speed }); moveShip(e, dt);
    if (d < 300 + len * 0.3) r.leaveT = 0;
  } else {
    const fight = e.mood === 'ally' && S.fight && S.mode === 'space' && S.fight.foes > 0, main = tl[0];
    if (fight) { setIntent(S, e, 'ally'); steerTo(e, sh.x, sh.y, dt, { stop: len * 0.5 + 700, max: e.d.speed * 0.8 }); if (!e.allySaid) { e.allySaid = true; f12(S).allied++; S.fx.push({ type: 'titanAlly', e, kind: e.titan, gov: e.gov, x: e.x, y: e.y }); tell(S, `titan.${e.titan}.ally`, { name: K.name, gov: e.gov, ship: SHIPS[sh.type].name }, `${cap(K.name)} turns toward our fight. Whoever we are fighting has a very bad minute coming.`, 'combat'); } }
    else if (main && e.mood === 'hostile') { setIntent(S, e, 'engage'); steerTo(e, main.x, main.y, dt, { stop: len * 0.5 + 650, max: e.d.speed * 0.7 }); }
    else { const d0 = ai.dest || (ai.dest = pickWaypoint(S, e)); setIntent(S, e, 'cruise'); const d = steerTo(e, d0.x, d0.y, dt, { stop: (d0.size ? d0.size * 0.5 : 0) + len * 0.5 + 500, max: e.d.speed * 0.5 }); if (d < len * 0.5 + 700) { ai.holdT = (ai.holdT || 0) + dt; if (ai.holdT > 60) { ai.holdT = 0; const p = pickWaypoint(S, e); ai.dest = p.to != null ? d0 : p; } } }
    moveShip(e, dt);
  }
  if (tl.length && S.t > (e.wakeT || 0)) titanGuns(S, e, K, tl, dt);
  const engaged = tl.length > 0 && (S.t - (e.lastHitT ?? -99) < 20 || e.mood !== 'sight');
  if (engaged) { if (!e.fought) { e.fought = true; if (tl.some(o => o === sh || isMine(S, o))) f12(S).fights++; } titanLaunch(S, e, K, tl); titanSig(S, e, K, tl, dt); }
  if (e.towing) { const T = K.sig, o = S.ents.find(x => x.id === e.towing.id) || (sh.id === e.towing.id ? sh : null); if (!o || o.dead || S.t > e.towing.until || (o === sh && S.mode !== 'space')) e.towing = null; else towPull(S, e, o, T.pull || 160, dt); }
}
// The hardpoints: beams down the hull's length, each on its own target of the three (the flagship's share is the first).
function titanGuns(S, e, K, tl, dt) {
  const len = SHIPS[e.type].len, n = e.hp12.length, per = e.d.dps / n, reload = 1.2, col = (GOVS[e.gov] || {}).color || '#ffffff';
  for (const h of e.hp12) {
    h.cd -= dt * (e.rage || 1); if (h.cd > 0) continue;
    const tgt = tl[h.i % tl.length]; if (!tgt || tgt.dead) continue;
    const along = n > 1 ? (0.5 - h.i / (n - 1)) * len * 0.8 : 0, x = e.x + Math.cos(e.ang) * along, y = e.y + Math.sin(e.ang) * along;
    if ((tgt.x - x) ** 2 + (tgt.y - y) ** 2 > (K.range + SHIPS[tgt.type].len * 0.5) ** 2) { h.cd = 0.3; continue; }
    h.cd = reload * (0.85 + Math.random() * 0.3);
    S.fx.push({ type: 'beam', x1: x, y1: y, x2: tgt.x, y2: tgt.y, color: col, owner: e, w: 'turret_beam_1', slot: h.i, point: 'hp' + h.i });
    if (Math.random() < 0.85) { e._w = 'turret_beam_1'; damage(S, tgt, per * reload, 1, e); }
  }
}
// What it launches once engaged: ships of its own line (a Kessin hive also pours out drones: titanSig), sized as shares of the titan's paper.
function titanLaunch(S, e, K, tl) {
  const L = K.launch; if (e.launchN >= L.waves || S.t < (e.launchT || 0)) return;
  let alive = 0; for (const x of S.ents) if (x.tEsc === e.id && !x.dead) alive++;
  if (alive >= TITANS.escortMax || S.ents.length > WORLD.maxAmbient + 20) { e.launchT = S.t + 8; return; }
  if (!e.launchT) { e.launchT = S.t + 5; return; }
  e.launchT = S.t + L.every; e.launchN++;
  const line = fleetLineOf(e.gov), want = L.power * titanPaper(e), types = []; let lead = null;
  for (let i = 0; i < L.n && alive + i < TITANS.escortMax; i++) {
    const type = line[FLEETS.classes.indexOf(L.cls[i % L.cls.length])] || line[0], k = clamp(want / npcPower(type), 0.5, 7), a = e.ang + Math.PI / 2 * (i % 2 ? 1 : -1);
    const m = spawnNpc(S, type, { gov: e.gov, role: 'patrol', team: e.team, scale: { hp: k, dmg: k }, war: true, law: true, at: { x: e.x + Math.cos(a) * SHIPS[e.type].len * 0.3, y: e.y + Math.sin(a) * SHIPS[e.type].len * 0.3, size: 1 } });
    m.tEsc = e.id; m.species = GOVS[e.gov].people; m.hostileP = e.hostileP; m.target = tl[i % tl.length]; m.scanned = true; m.hailed = true; m.ai.scanT = 2;
    if (e.titan === 'packmother') { m.fast = true; m.canBoost = true; }
    doctrineFit(S, m, {}); if (lead) joinSquad(S, m, lead); else { lead = m; joinSquad(S, m, null); }
    types.push(type);
  }
  if (types.length) { f12(S).launches += types.length; S.fx.push({ type: 'titanLaunch', e, n: types.length, types, wave: e.launchN, x: e.x, y: e.y, point: 'bays' }); if (lead && e.titan === 'packmother') { lead.packN = types.length; S.fx.push({ type: 'packcall', lead, n: types.length, x: lead.x, y: lead.y }); } }
}
// Its people's signature, every K.sig.every seconds of a fight.
function titanSig(S, e, K, tl, dt) {
  const G = K.sig, sh = S.ship; if (S.t < (e.sigT || 0)) return;
  e.sigT = S.t + G.every; const main = tl[0]; let fx = null;
  if (G.kind === 'barrage') {
    const n = G.n, dmg = e.d.dps * G.k / n;
    for (let i = 0; i < n; i++) { const t = tl[i % tl.length], a = e.ang + (i % 2 ? 1 : -1) * Math.PI / 2 + (Math.random() - 0.5) * 0.6, len = SHIPS[e.type].len, along = (0.5 - i / Math.max(1, n - 1)) * len * 0.7;
      S.shots.push({ x: e.x + Math.cos(e.ang) * along, y: e.y + Math.sin(e.ang) * along, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, life: 6, dmg, team: e.team, color: '#ffd27a', kind: 'missile', family: 'missile', hp: 1, bonus: 1, ang: a, target: t, tgt: t, owner: e, w: 'turret_missile_2', slot: i }); }
    fx = { type: 'titanBarrage', e, n, x: e.x, y: e.y, point: 'bays' };
  } else if (G.kind === 'tow') {
    const wreck = S.ents.find(o => o.disabled && !o.dead && !o.captured && !o.mission && dist(o, e) < 2200);
    if (wreck) { wreck.dead = true; wreck.silent = true; e.hull = Math.min(e.hullMax, e.hull + e.hullMax * 0.01); fx = { type: 'titanTow', e, target: wreck, t: 0, wreck: true, x: wreck.x, y: wreck.y, point: 'tow' }; }
    else { const t = tl.find(o => !o.drone && dist(o, e) < G.r + SHIPS[e.type].len * 0.5); if (t) { e.towing = { id: t.id, until: S.t + G.t }; fx = { type: 'titanTow', e, target: t, t: G.t, wreck: false, x: t.x, y: t.y, point: 'tow' }; if (t === sh) { corner(S, 'tow'); fightWhy(S, e, 'tow'); } } }
  } else if (G.kind === 'strike') {
    if (main && !main.drone) { const amount = Math.min(G.amount * (e.dmgK || 1), (main.hullMax + main.shieldMax) * 0.6); damage(S, main, amount, 1, e, null, true); fx = { type: 'titanStrike', e, target: main, amount: Math.round(amount), x: main.x, y: main.y, x1: e.x, y1: e.y, point: 'emitters' }; S.fx.push({ type: 'beam', x1: e.x, y1: e.y, x2: main.x, y2: main.y, color: '#fff0b0', owner: e, w: 'beam', big: true }); if (main === sh) fightWhy(S, e, 'strike'); }
  } else if (G.kind === 'swarm') {
    if ((e.sigN || 0) < G.waves) { const sp = droneSpec(e, G.power * titanPaper(e), G.n), k = spawnDrones(S, e, G.n, sp.dps, sp.hull); if (k) { e.sigN = (e.sigN || 0) + 1; fx = { type: 'titanSwarm', e, n: k, wave: e.sigN, x: e.x, y: e.y, point: 'bays' }; S.fx.push({ type: 'swarm', e, n: k, wave: e.sigN, x: e.x, y: e.y }); } }
  } else if (G.kind === 'pulse') {
    let n = 0; const R = G.r + SHIPS[e.type].len * 0.5;
    for (const o of S.pool || []) { if (o === e || o.dead || (o === sh && S.mode !== 'space') || !hostile(S, e, o) || (o.x - e.x) ** 2 + (o.y - e.y) ** 2 > R * R) continue; if (o.drone) { o.stunT = S.t + 4; n++; continue; } shock(S, e, o, 0.7); damage(S, o, (o.hullMax + o.shieldMax) * G.hit, 1, e, null, true); n++; }
    fx = { type: 'titanPulse', e, r: R, n, x: e.x, y: e.y, point: 'emitters' }; if (n && tl.includes(sh)) fightWhy(S, e, 'shock');
  } else if (G.kind === 'pack') {
    let n = 0; for (const x of S.ents) if (x.tEsc === e.id && !x.dead && !x.disabled && main) { x.target = main; x.ai.springT = S.t + 4; x.ai.scanT = 4; n++; }
    if (n) fx = { type: 'titanPack', e, n, target: main, x: e.x, y: e.y };
  } else if (G.kind === 'strip') {
    const wreck = S.ents.find(o => o.disabled && !o.dead && !o.captured && !o.mission && dist(o, e) < 1600);
    if (wreck) { wreck.dead = true; wreck.silent = true; e.hull = Math.min(e.hullMax, e.hull + e.hullMax * G.salvage); S.fx.push({ type: 'titanSalvage', e, target: wreck, x: wreck.x, y: wreck.y }); }
    const t = tl.find(o => !o.drone && dist(o, e) < G.r + SHIPS[e.type].len * 0.5);
    if (t) { damage(S, t, (t.hullMax + t.shieldMax) * G.hit, 1, e, null, true); let what = 'plate'; if (t === sh && !e.stripped12) { e.stripped12 = true; const s0 = sh.shield, b = stripBay(S); sh.shield = Math.min(sh.shieldMax, s0); if (b) { what = b.name; logMsg(S, `${cap(K.name)} closes a claw on us and tears the ${b.name} away.`, 'combat'); } } fx = { type: 'titanStrip', e, target: t, what, x: t.x, y: t.y, point: 'ring' }; }
  }
  if (!fx) return;
  S.fx.push(fx, { type: 'titanSig', e, kind: e.titan, sig: G.kind, x: e.x, y: e.y }); const st = f12(S).sigs; st[G.kind] = (st[G.kind] || 0) + 1;
  if (!e.sigSaid && tl.some(o => o === sh || isMine(S, o))) { e.sigSaid = true; tell(S, `titan.${e.titan}.sig`, { name: K.name, ship: SHIPS[sh.type].name, sig: G.kind }, TITAN_SIG_TEXT[G.kind] ? TITAN_SIG_TEXT[G.kind](cap(K.name)) : '', 'combat'); }
}
const TITAN_SIG_TEXT = { barrage: n => `${n} opens a broadside: every tube at once.`, tow: n => `${n} puts a line on us and hauls.`, strike: n => `${n} fires. One shot, and the sky goes white.`, swarm: n => `${n} opens its flanks and the drones pour out.`, pulse: n => `${n}'s field crackles out across the system.`, pack: n => `${n} calls; its pack turns as one.`, strip: n => `${n} reaches for us with a claw the size of a frigate.` };
// A titan is down: its nation's grief and its enemies' thanks, the biggest bounty in the galaxy, and a Mark.
function titanFelled(S, tgt, from) {
  const r = tgt.titanRec, K = TITANS.kinds[tgt.titan], gov = tgt.gov, mine = (tgt.pdmg || 0) > 0, sys = sysOf(S);
  if (r) { r.gone = true; r.dead = true; } S.titanT = S.t + TITANS.every[0] + Math.random() * (TITANS.every[1] - TITANS.every[0]);
  for (const x of S.ents) if (x.tEsc === tgt.id && !x.dead) { x.ai.leave = true; x.target = null; }
  S.fx.push({ type: 'explode', x: tgt.x, y: tgt.y, size: SHIPS[tgt.type].len * 1.5, vx: 0, vy: 0, target: tgt, titan: true });
  if (!mine) { f12(S).fallen++; S.fx.push({ type: 'titanFelled', e: tgt, kind: tgt.titan, gov, by: from && from.gov ? from.gov : null, bounty: 0, x: tgt.x, y: tgt.y }); tell(S, `titan.${tgt.titan}.fallen`, { name: K.name, gov, by: from && from.gov, system: sys.name }, `${cap(K.name)} has fallen in ${sys.name}.`, 'event'); return; }
  const b = tgt.bounty || 0; earn(S, b, 'bounty'); S.stats.kills++; crewPay(S, tgt, b); f12(S).felled++;
  repAdd(S, gov, TITANS.rep.own); for (const g of LAW_GOVS) if (g !== gov) { if (atWar(S, g, gov)) repAdd(S, g, TITANS.rep.foe); else if (alliedTo(S, g, gov)) repAdd(S, g, TITANS.rep.ally); }
  xpGain(S, TITANS.xp, 'titan'); markEarn(S, `${K.name} brought down`, 1, `titan:${tgt.titan}:${S.galIndex}`);
  S.fx.push({ type: 'titanFelled', e: tgt, kind: tgt.titan, gov, by: 'us', bounty: b, x: tgt.x, y: tgt.y });
  tell(S, `titan.${tgt.titan}.felled`, { name: K.name, gov, amount: b, system: sys.name }, `${cap(K.name)} breaks up over ${sys.name}. Every nation at war with the ${GOVS[gov].short} pays for it: ${fmt(b)}. Nobody will forget who did this.`, 'combat');
  emg(S, 'titan-felled'); saga(S, 'titan-felled', { name: K.name });
}
// A capital destroyed by us: its nation's enemies pay for it.
function capitalFelled(S, tgt) {
  const gov = tgt.gov, foes = LAW_GOVS.filter(g => g !== gov && atWar(S, g, gov)); f12(S).capFelled++;
  const b = foes.length ? Math.round(FLEETS.capital.bounty * rich(S) * (1 + COMBAT.bountyGal * S.galIndex)) : 0; if (b) earn(S, b, 'bounty'); xpGain(S, RANK.beatSecs, 'capital');
  for (const g of foes) repAdd(S, g, 5);
  S.fx.push({ type: 'capitalFelled', e: tgt, gov, bounty: b, x: tgt.x, y: tgt.y });
  tell(S, `fleet.${gov}.capital.felled`, { name: shipName(tgt), gov, amount: b }, `${cap(shipName(tgt))} is gone${b ? `. Her enemies pay ${fmt(b)} for it` : ''}.`, 'combat');
}
Object.assign(SAGA, { 'titan-felled': p => `Brought down ${p.name} in ${p.sys}.` });
Object.assign(SAGA_CD, { 'titan-felled': 60 });
const fleetSave = S => ({ titans: (S.titans || []).filter(r => !r.gone).map(r => ({ ...r, until: r.until - S.t, hopT: r.hopT - S.t, t0: r.t0 - S.t, leaving: false, leaveT: 0, calmT: 0 })), titanT: (S.titanT ?? S.t) - S.t, titanGal: S.titanGal ?? null, titanLast: S.titanLast || null, titanWar: { ...(S.titanWar || {}) } });
function fleetLoad(S, d, t0) {
  if (!d || typeof d !== 'object') return;
  S.titanGal = d.titanGal; S.titanLast = d.titanLast || null; S.titanWar = d.titanWar || {}; S.titanT = t0 + (d.titanT ?? TITANS.first);
  S.titans = (d.titans || []).filter(r => r && TITANS.kinds[r.kind] && S.gal.systems[r.sys]).map(r => ({ ...r, until: t0 + r.until, hopT: t0 + r.hopT, t0: t0 + (r.t0 || 0) }));
  for (const r of S.titans) if (typeof r.id === 'number' && r.id >= UID) UID = r.id + 1;
}
Object.assign(act, {
  // where the titans are: [{ id, kind, gov, name, type, sys, sysName, here, mood, hf, sf, leaving, next, seen, odds, dread, bounty }]
  titans(S) { return (S.titans || []).filter(r => !r.gone).map(r => { const K = TITANS.kinds[r.kind], e = S.ents.find(x => x.titanRec === r && !x.dead), raw = titanOddsEst(S, r), odds = raw / TITANS.even, mood = titanMood(S, r); // (round fourteen: odds as shown, 1 = an even fight; oddsRaw is the router's sum)
    return { id: r.id, kind: r.kind, gov: r.gov, name: K.name, type: K.type, sys: r.sys, sysName: S.gal.systems[r.sys].name, here: !!e, ent: e ? e.id : null, mood, hf: +r.hf.toFixed(3), sf: +r.sf.toFixed(3), leaving: !!r.leaving, next: r.leaving ? r.next : null, until: Math.round(r.until - S.t), seen: !!r.seen, odds: +odds.toFixed(2), oddsRaw: +raw.toFixed(2), win: +clamp(1 / (1 + Math.exp(-3 * Math.log(Math.max(odds, 1e-3)) / Math.log(2))), 0, 1).toFixed(2), dread: mood === 'hostile' && raw < FLEETS.dreadOdds, bounty: Math.round(TITANS.bounty * rich(S) * (1 + COMBAT.bountyGal * S.galIndex)), dormant: !!(e && e.dormant) }; }); },
  // the story's switch: a nation's titan hostile to the captain (on) or as standing says (off)
  titanHostile(S, gov, on = true) { const W = S.titanWar || (S.titanWar = {}); if (on) W[gov] = true; else delete W[gov]; return true; },
  // a nation's line: [{ type, name, cls, short, tell }]
  fleetLine(S, gov) { return (fleetLineOf(gov) || []).map(k => ({ type: k, name: SHIPS[k].name, cls: FLEET_CLASS[k].cls, short: FLEET_CLASS[k].short, tell: FLEET_CLASS[k].tell })); },
});
Object.assign(_t, { sizedLine, fleetDoc, sirrenTurrets, lineSquad, spawnCapital, capitalOn, fleetAction, fleetStep, fleetTick, titanMood, titanCome, titanNext, titanJump, fleetWorld, titanSpawn, titanAI, titanFelled, titanOddsEst, f12,
  // a titan here and now (tests, the story): its record in this system and the ship
  spawnTitan(S, kind, o = {}) { const K = TITANS.kinds[kind]; if (!K) return null; if (!Array.isArray(S.titans) || S.titanGal !== S.galIndex) { S.titanGal = S.galIndex; S.titans = []; S.titanT = S.t + 1e9; }
    const r = { id: UID++, kind, gov: K.gov, sys: S.sysId, t0: S.t, until: S.t + (o.stay ?? 1e6), hopT: S.t + (o.stay ?? 1e6), hf: 1, sf: 1, seen: false, leaving: false, next: null, prev: null, visits: 0, ...(o.rec || {}) }; S.titans.push(r); return titanSpawn(S, r, o.from ?? null); } });

// ================================================================ round thirteen: floating cargo, real plunder, the pirate path (docs/PIRACY.md)
// Holds: e.hold = { commodity: tons } on any NPC, rolled the first time anyone asks (holdOf). Canisters: S.cans (S.pods is the same array,
// so the old crate drawing still shows them): { id, x, y, vx, vy, goods, tons, fitting, kind ('goods' | 'fitting'), born, life, until, owner, hot, from }.
// fx canSpill { cans, x, y, e, why }, canTaken { by ('us' | the ship), can, tons, goods, fitting }, canLost { can }.
// The raid order (standing.raid 'none' | 'pirates' | 'traders'), the bounty on the head (S.wanted[gov], credits), the Table's titles (S.titles.pir),
// haven raid contracts (mission type 'raid'), fences (stolen goods sell without customs at a haven). act.pirate(S) is the story's view.
const PR = PIRACY;
const rnd = ([a, b]) => a + Math.random() * (b - a);
const PIR = S => S.stats.pir || (S.stats.pir = { demands: 0, yields: 0, refusals: 0, robbed: 0, robbedValue: 0, plunders: 0, plunderValue: 0, plunderCash: 0, plunderOld: 0, plunderFits: 0, spilled: 0, spilledTons: 0, taken: 0, takenTons: 0, takenValue: 0, others: 0, lost: 0, customs: 0, fenced: 0, contracts: 0, hunters: 0, lawHunts: 0, kits: 0 });
const holdTons = h => Object.values(h || {}).reduce((a, n) => a + n, 0);
const goodsValue = h => Object.entries(h || {}).reduce((a, [k, n]) => a + n * ((COMM[k] && COMM[k].base) || 0), 0);
const LEGAL_GOODS = COMMODITIES.filter(c => !c.illegal).map(c => c.id), HOT_GOODS = COMMODITIES.filter(c => c.illegal).map(c => c.id);
// What a ship is carrying: merchants a good part of their hold, pirates a little of what they took (some of it contraband), haulers more. Warships, drones, titans: nothing.
function holdOf(S, e) {
  if (e.hold) return e.hold;
  const h = e.hold = {}; if (!e || e === S.ship || isMine(S, e) || e.drone || e.titan || e.law || e.war) return h;
  const cap = SHIPS[e.type].cargo || 0; if (!cap) return h;
  if (e.role === 'trader' && e.team !== 'pirate') e.purse = Math.round(stageRate(S) * rnd(PR.purse) * (PR.purseHull[e.type] || 1));
  const pir = e.team === 'pirate', fill = e.role === 'trader' ? PR.fill.trader : pir ? (e.hauler || e.type === 'p_hauler' ? PR.fill.hauler : PR.fill.pirate) : null; if (!fill) return h;
  let tons = Math.round(cap * rnd(fill)); if (tons < 1) return h;
  const kinds = Math.min(tons, 1 + ((Math.random() * (tons > 20 ? 3 : 2)) | 0));
  for (let i = 0; i < kinds; i++) {
    const hot = pir ? Math.random() < PR.hotShare : e.gov === 'none' && Math.random() < 0.08, pool = hot ? HOT_GOODS : LEGAL_GOODS, g = pool[(Math.random() * pool.length) | 0];
    const n = i === kinds - 1 ? tons : Math.max(1, Math.round(tons * (0.3 + Math.random() * 0.4))); tons -= n; h[g] = (h[g] || 0) + n; if (tons <= 0) break;
  }
  return h;
}
const holdFree = (S, e) => (SHIPS[e.type].cargo || 0) - holdTons(holdOf(S, e));
function holdTake(h, share) { const out = {}; for (const [k, n] of Object.entries(h)) { const m = Math.min(n, Math.max(1, Math.round(n * share))); if (m > 0) { out[k] = m; h[k] = n - m; if (h[k] <= 0) delete h[k]; } } return out; }
// Goods into the flagship's hold, at no cost; stolen goods (hot) keep a count, for customs and fences.
function cargoAdd(S, id, n, hot, gov) {
  if (n <= 0) return 0; const sh = S.ship, c = sh.cargo[id] || { tons: 0, cost: 0 };
  sh.cargo[id] = { ...c, tons: c.tons + n, cost: ((c.cost || 0) * c.tons) / (c.tons + n) };
  if (hot) { sh.cargo[id].hot = (c.hot || 0) + n; sh.cargo[id].hotGov = gov || c.hotGov || null; }
  return n;
}
const shipFree = S => Math.max(0, Math.floor(S.ship.d.cargo - cargoUsed(S.ship)));
// ---- canisters
function canPush(S, can) {
  const cans = S.cans || (S.cans = S.pods = []);
  // merge a small spill into a canister of the same goods close by; past the cap the oldest goes
  if (can.kind === 'goods') { const m = cans.find(c => c.kind === 'goods' && c.goods === can.goods && c.hot === can.hot && (c.x - can.x) ** 2 + (c.y - can.y) ** 2 < 260 * 260); if (m && can.tons < 8) { m.tons += can.tons; m.until = Math.max(m.until, can.until); return m; } }
  while (cans.length >= PR.canMax) { const old = cans.shift(); S.fx.push({ type: 'canLost', can: old, x: old.x, y: old.y, why: 'cap' }); PIR(S).lost++; }
  cans.push(can); return can;
}
function makeCan(S, e, o) {
  const a = Math.random() * TAU, sp = rnd(PR.scatter), tw = o.toward, k = PR.keep;
  let vx = (e.vx || 0) * k + Math.cos(a) * sp, vy = (e.vy || 0) * k + Math.sin(a) * sp;
  if (tw) { const d = Math.max(1, dist(e, tw)); vx = (e.vx || 0) * 0.5 + (tw.x - e.x) / d * 60 + Math.cos(a) * 15; vy = (e.vy || 0) * 0.5 + (tw.y - e.y) / d * 60 + Math.sin(a) * 15; }
  return { id: UID++, x: e.x + Math.cos(a) * 30, y: e.y + Math.sin(a) * 30, vx, vy, goods: o.goods || null, tons: o.tons || 0, fitting: o.fitting || null, kind: o.fitting ? 'fitting' : 'goods',
    born: S.t, life: PR.canLife, until: S.t + PR.canLife, owner: o.owner || null, hot: !!o.hot, from: shipName(e), why: o.why || 'wreck' };
}
// Goods over the side: one canister a kind of goods (merged when small), and a fitting in its own.
function spillGoods(S, e, goods, o = {}) {
  const out = [];
  for (const [g, n0] of Object.entries(goods || {})) { const n = Math.round(n0); if (!COMM[g] || n < (o.keepAll ? 1 : PR.canMin)) continue; out.push(canPush(S, makeCan(S, e, { ...o, fitting: null, goods: g, tons: n }))); }
  if (o.fitting && OUTFITS[o.fitting]) out.push(canPush(S, makeCan(S, e, { ...o, fitting: o.fitting })));
  if (out.length) { const P = PIR(S); P.spilled += out.length; P.spilledTons += out.reduce((a, c) => a + c.tons, 0); S.fx.push({ type: 'canSpill', cans: out, e, x: e.x, y: e.y, why: o.why || 'wreck' }); }
  return out;
}
// A ship destroyed: what survives of her hold spills, and now and then a fitting. A lawful merchant we did this to spills stolen goods.
function wreckSpill(S, tgt) {
  if (tgt === S.ship || isMine(S, tgt) || tgt.drone || tgt.titan || tgt.law || tgt.war) return null;
  const h = holdOf(S, tgt), mine = tgt.pdmg > 0, lawful = tgt.team !== 'pirate' && tgt.role === 'trader', hot = lawful && mine;
  const goods = {}; for (const [g, n] of Object.entries(h)) goods[g] = Math.floor(n * PR.spill); tgt.hold = {};
  const bays = tgt.outfits.filter(k => OUTFITS[k] && OUTFITS[k].bay), fit = bays.length && Math.random() < PR.canFit ? bays[(Math.random() * bays.length) | 0] : null;
  const value = goodsValue(goods); spillGoods(S, tgt, goods, { owner: lawful ? tgt.gov : null, hot, why: 'wreck', fitting: fit });
  return value;
}
// (the old cargo pods: value in credits, turned into goods: `goods` when given (a raider's loot), else from her own hold first, the rest a cargo of common goods.
//  A lawful owner's canister carries `fee`: a law-abiding Teller returns it to the owners for the finder's share, as the old pods paid.)
function dropPod(S, e, value, gov, goods) {
  const h = goods || holdOf(S, e), out = {}; let left = value;
  for (const [g, n] of Object.entries(h)) { if (left <= 0) break; const m = Math.min(n, Math.ceil(left / COMM[g].base)); if (m > 0) { out[g] = m; h[g] = n - m; if (!h[g]) delete h[g]; left -= m * COMM[g].base; } }
  if (left > COMM.food.base * PR.canMin) { const g = ['indust', 'metal', 'equip', 'food'][(Math.random() * 4) | 0]; out[g] = (out[g] || 0) + Math.max(PR.canMin, Math.round(left / COMM[g].base)); }
  const cans = spillGoods(S, e, out, { owner: gov && gov !== 'pir' ? gov : null, why: 'pod', keepAll: true }); for (const c of cans) c.fee = Math.round(value / cans.length);
  return cans[0] || null;
}
function stepPods(S, dt) {
  const cans = S.cans; if (!cans || !cans.length) { if (S.pods !== S.cans) S.pods = S.cans = S.cans || []; return; }
  const sh = S.ship, k = Math.exp(-PR.canDrag * dt), r = PR.scoop + SHIPS[sh.type].len * 0.5;
  for (const c of cans) {
    c.x += c.vx * dt; c.y += c.vy * dt; c.vx *= k; c.vy *= k;
    if (S.mode === 'space' && c.tons + (c.fitting ? 1 : 0) > 0 && (c.x - sh.x) ** 2 + (c.y - sh.y) ** 2 < r * r) scoopCan(S, c);
  }
  const keep = []; for (const c of cans) { if (c.gone) continue; if (S.t >= c.until) { S.fx.push({ type: 'canLost', can: c, x: c.x, y: c.y, why: 'drift' }); PIR(S).lost++; continue; } keep.push(c); }
  S.cans = S.pods = keep;
}
const canReturn = (S, c) => !!c.fee && !c.hot && !S.manual && orders(S).raid !== 'traders'; // (the old pods' finder's share, for what they would have paid: a law-abiding Teller takes the fee, the helm and a raider the goods)
const canMayTake = (S, c) => c.fitting || S.manual || !COMM[c.goods].illegal || orders(S).jobs.smuggle;
function scoopCan(S, c) {
  const P = PIR(S);
  if (c.fitting) { c.gone = true; P.taken++; S.fx.push({ type: 'canTaken', by: 'us', can: c, tons: 0, fitting: c.fitting, x: c.x, y: c.y }); kitTake(S, c.fitting, 'can', c.hot); return; }
  if (!canMayTake(S, c)) return;
  if (canReturn(S, c)) { // a merchant's goods, recovered: the owners pay the finder's share
    c.gone = true; const pay = Math.round((c.fee || c.tons * COMM[c.goods].base) * COMBAT.podShare * tradeMult(S)); earn(S, pay, 'find'); if (c.owner && GOVS[c.owner] && c.owner !== 'pir') repAdd(S, c.owner, 1); P.taken++; P.returned = (P.returned || 0) + 1; P.returnedPay = (P.returnedPay || 0) + pay;
    S.fx.push({ type: 'canTaken', by: 'us', can: c, tons: 0, goods: c.goods, returned: true, amount: pay, x: c.x, y: c.y });
    tell(S, 'can.returned', { goods: COMM[c.goods].name, n: c.tons, amount: pay, gov: c.owner }, `Recovered a merchant's jettisoned cargo. The owners pay ${fmt(pay)} for its return.`, 'combat'); return;
  }
  const n = Math.min(c.tons, shipFree(S));
  if (n <= 0) { if (S.t > (S.canFullT || 0)) { S.canFullT = S.t + 8; S.fx.push({ type: 'canFull', can: c, x: c.x, y: c.y }); } if (!c.full) { c.full = true; tell(S, 'can.full', { goods: COMM[c.goods].name, n: c.tons }, `The hold is full: ${c.tons}t of ${COMM[c.goods].name} drifts past.`, 'trade'); } return; }
  cargoAdd(S, c.goods, n, c.hot, c.owner); c.tons -= n; if (c.tons <= 0) c.gone = true;
  P.taken++; P.takenTons += n; P.takenValue += n * COMM[c.goods].base;
  S.fx.push({ type: 'canTaken', by: 'us', can: c, tons: n, goods: c.goods, x: c.x, y: c.y });
  tell(S, 'can.taken', { goods: COMM[c.goods].name, n, name: c.from }, `Scooped ${n}t of ${COMM[c.goods].name} from a drifting canister.`, 'trade');
}
// Teller's detour: the nearest canister worth taking, when no live fight is near (bold: even then)
function canDetour(S, active) {
  const cans = S.cans; if (!cans || !cans.length || !orders(S).cans) return null;
  const bold = S.nerve === 'bold', sh = S.ship; if (!bold && active.some(e => dist(e, sh) < PR.fightNear || (e.target && isMine(S, e.target) && dist(e, sh) < 2200))) return null; // (a hostile far off and not on us: an outlaw raider is never without one)
  const free = shipFree(S), reach = bold ? PR.detourBold : PR.detour; let best = null, bd = reach;
  if (!bold && sh.hull < sh.hullMax * 0.6) return null;
  const worth = stageRate(S) * PR.detourSecs; // (worth the detour: a few seconds of what the ship earns)
  for (const c of cans) {
    if (c.gone) continue;
    const keep = !!c.goods && free > 0 && canMayTake(S, c) && (c.why === 'yield' || Math.min(free, c.tons) * COMM[c.goods].base >= worth), back = !!c.goods && canReturn(S, c) && (c.fee || c.tons * COMM[c.goods].base) * COMBAT.podShare >= worth;
    if (!(c.fitting || keep || back)) continue; const d = dist(sh, c); if (d >= bd) continue;
    if (!bold && S.ents.some(e => !e.dead && !e.disabled && hostileToPlayer(S, e) && (e.ai.can === c || dist(e, c) < PR.fightNear))) continue; // somebody hostile is there, or on the way
    bd = d; best = c;
  }
  return best;
}
// Others come for them: Tolm crews drop what they are doing, pirates out of a fight go for them, a merchant now and then stops for one (and is a mark while she does).
function canAI(S, e, dt) {
  if (e.dead || e.disabled || e.escort || e.convoy || e.law || e.war || e.drone || e.mission || e.rival || e.hunter || e.duel || e.nem || e.boss || e.yielded || e.stricken || e.stranded || e.distress || e.truce || e.moult || e.heave || (e.waitT && S.t < e.waitT)) return false;
  const ai = e.ai, crust = e.species === 'crust', pir = e.team === 'pirate', tr = e.role === 'trader';
  if (!(crust && (pir || tr)) && !pir && !tr) return false;
  if (ai.lurk || ai.leave || ai.broken || ai.playDead || ai.haul || (S.hail && S.hail.pack && S.hail.pack.includes(e))) return false;
  if (S.t - (e.lastHitT ?? -99) < (crust ? 3 : tr ? 14 : 5)) return false;
  if (pir && !crust && e.target && !e.target.dead && dist(e, e.target) < 900) return false; // a pirate in a fight finishes it first
  ai.canT = (ai.canT || 0) - dt;
  let c = ai.can && !ai.can.gone && S.cans.includes(ai.can) ? ai.can : null;
  if (ai.canT <= 0) {
    ai.canT = 1; c = null; if (holdFree(S, e) <= 0) { ai.can = null; return false; }
    const reach = crust ? PR.tolmReach : pir ? PR.pirReach : PR.traderReach; let bd = reach;
    for (const x of S.cans) { if (x.gone || (tr && !crust && COMM[x.goods] && COMM[x.goods].illegal)) continue; const d = dist(e, x); if (d < bd) { bd = d; c = x; } }
    if (c && tr && !crust && (ai.canNo || {})[c.id] === undefined) { (ai.canNo || (ai.canNo = {}))[c.id] = Math.random() < PR.traderStop; }
    if (c && tr && !crust && !ai.canNo[c.id]) c = null;
    ai.can = c;
  }
  if (!c) return false;
  setIntent(S, e, 'salvage'); const d = steerTo(e, c.x, c.y, dt, { stop: 20, tvx: c.vx, tvy: c.vy, max: e.d.speed * (tr ? 0.7 : 1) }); moveShip(e, dt);
  if (tr) e.scoopT = S.t;
  if (d < PR.take) {
    const h = holdOf(S, e); c.gone = true; ai.can = null; PIR(S).others++;
    if (c.goods) h[c.goods] = (h[c.goods] || 0) + Math.min(c.tons, Math.max(0, holdFree(S, e)) || c.tons);
    S.fx.push({ type: 'canTaken', by: e, can: c, tons: c.tons, goods: c.goods, fitting: c.fitting, x: c.x, y: c.y });
    if (crust && pir) callout(S, e, 'salvage', {}); if (S.mode === 'space' && dist(e, S.ship) < 2500) tell(S, 'can.others', { name: THE(shipName(e)), goods: c.goods ? COMM[c.goods].name : 'a fitting', people: e.species || 'human' }, '', 'info');
    S.cans = S.pods = S.cans.filter(x => !x.gone);
  }
  return true;
}
// ---- a fitting taken (plunder, a canister): an empty bay it fits, else a hangar ship's empty bay, else held and sold at the next port
function kitTake(S, key, how, hot) {
  const o = OUTFITS[key]; if (!o) return null; const sh = S.ship, P = PIR(S); P.kits++;
  const slot = sh.bays.findIndex(b => !b.id);
  if (o.bay && slot >= 0 && fits(sh.type, sh.outfits, key)) {
    const order = sh.bays.map(b => b.id); order[slot] = key; sh.outfits.push(key); syncBays(sh, order); refreshShip(sh, S); S._up = null;
    S.fx.push({ type: 'kitTaken', key, name: o.name, where: 'bay', slot, how });
    tell(S, 'kit.bay', { name: o.name }, `The ${o.name} goes into an empty bay.`, 'buy'); return 'bay';
  }
  const rec = (S.hangar || []).find(r => r.job && r.job.kind === 'idle' && o.bay && r.bays.some(b => !b.id) && fits(r.type, r.outfits, key));
  if (rec) {
    rec.outfits.push(key); rec.bays = baysFor(rec.type, rec.outfits, rec.bays);
    S.fx.push({ type: 'kitTaken', key, name: o.name, where: 'hangar', rec: rec.id, how });
    tell(S, 'kit.hangar', { name: o.name, ship: rec.name }, `The ${o.name} is sent home for the ${rec.name}'s empty bay.`, 'buy'); return 'hangar';
  }
  (S.kit || (S.kit = [])).push({ key, name: o.name, hot: !!hot, t: S.t });
  S.fx.push({ type: 'kitTaken', key, name: o.name, where: 'held', how });
  tell(S, 'kit.held', { name: o.name }, `The ${o.name} is stowed, to sell at the next port.`, 'buy'); return 'held';
}
function kitSell(S, pl) {
  if (!S.kit || !S.kit.length || !pl.inhabited) return 0;
  const tier = pirTier(S), fence = pl.gov === 'pir' ? 1 + (tier >= 0 ? PR.fence[tier] : 0) : 1; let sum = 0, n = 0;
  for (const k of S.kit) { const v = Math.round(OUTFITS[k.key].cost * HOME.sellFit * (k.hot && LAW_GOVS.includes(pl.gov) ? 1 - PR.customs : fence)); sum += v; n++; }
  S.kit = []; earn(S, sum, 'sale', sum);
  tell(S, 'kit.sold', { n, amount: sum, planet: pl.name }, `Sold ${n === 1 ? 'a fitting' : n + ' fittings'} taken at sea for ${fmt(sum)}.`, 'trade'); return sum;
}
// ---- plunder: what is actually aboard
function plunderFit(S, tgt) {
  const bays = tgt.outfits.filter(k => OUTFITS[k] && OUTFITS[k].bay && k !== 'pod'); if (!bays.length || Math.random() >= PR.fitChance) return null;
  const k = bays[(Math.random() * bays.length) | 0];
  if (mountIx(OUTFITS[k].mount) >= mountIx(PR.fitMarines) && !(S.ship.d.marines > 0)) { tell(S, 'plunder.marines', { name: OUTFITS[k].name }, `The ${OUTFITS[k].name} is too big to cut free without marines.`, 'combat'); return null; }
  return k;
}
function plunder(S, tgt) {
  const P = PIR(S), h = holdOf(S, tgt), lawful = tgt.team !== 'pirate', hot = lawful && tgt.role === 'trader', name = shipName(tgt);
  const old = Math.round(tgt.bounty * ECON.plunder * eventBounty(S));
  let took = 0, tookV = 0; const over = {}, got = {};
  for (const [g, n] of Object.entries(h)) { const k = Math.min(n, shipFree(S)); if (k > 0) { cargoAdd(S, g, k, hot, tgt.gov); took += k; tookV += k * COMM[g].base; got[g] = k; } if (n - k > 0) over[g] = n - k; }
  tgt.hold = {};
  const fit = plunderFit(S, tgt), fitV = fit ? Math.round(OUTFITS[fit].cost * HOME.sellFit) : 0, overV = goodsValue(over);
  const box = lawful ? Math.round(tgt.purse || 0) : 0; tgt.purse = 0; if (box) { earn(S, box, 'piracy'); P.cash = (P.cash || 0) + box; }
  const empty = !took && !fit && !overV && !box;
  // the bounty office pays for a pirate taken out; a ship with nothing aboard pays what boarders always found (the old cash)
  const b = empty ? old : tgt.team === 'pirate' ? Math.round(tgt.bounty * PR.board * eventBounty(S)) : 0;
  if (b) earn(S, b, 'bounty'); S.stats.kills++; crewPay(S, tgt, b + tookV + fitV);
  P.plunders++; P.plunderValue += tookV + fitV + b + box; P.plunderCash += b; P.plunderOld += old; if (fit) P.plunderFits++;
  const list = Object.entries(got).map(([g, n]) => `${n}t of ${COMM[g].name}`).join(', ');
  if (empty) tell(S, 'plunder.empty', { name: THE(name), amount: b }, `Boarded and plundered ${name}: her hold is empty, her strongbox ${fmt(b)}.`, 'combat');
  else tell(S, 'plunder.cargo', { name: THE(name), goods: list, n: took, amount: b + box, fitting: fit ? OUTFITS[fit].name : '' }, `Boarded ${name}${took ? `: ${list} into the hold` : ''}${fit ? `${took ? ', and' : ':'} her ${OUTFITS[fit].name} cut free` : ''}${box ? `. Her strongbox: ${fmt(box)}` : ''}${b ? `. Bounty ${fmt(b)}` : ''}.`, 'combat');
  tgt.dead = true; S.fx.push({ type: 'explode', x: tgt.x, y: tgt.y, size: SHIPS[tgt.type].len * 0.7, vx: 0, vy: 0, target: tgt });
  if (overV) { spillGoods(S, tgt, over, { owner: hot ? tgt.gov : null, hot, why: 'overflow', keepAll: true }); tell(S, 'plunder.overflow', { n: holdTons(over) }, `${holdTons(over)}t more than the hold takes goes over the side.`, 'combat'); }
  if (fit) kitTake(S, fit, 'plunder', hot);
  S.fx.push({ type: 'plunder', x: tgt.x, y: tgt.y, amount: b, target: tgt, tons: took, goods: got, value: tookV + fitV, fitting: fit, old });
  if (tgt.team === 'pirate') killStanding(S, tgt);
  else if (hot) robbed(S, tgt, 'plunder', tookV + overV + fitV + box);
  bountyPaid(S, tgt);
}
// ---- the raid order and the crime that goes with it
const raidOn = S => orders(S).raid === 'traders';
const isPrey = (S, v) => v.role === 'trader' && v.team !== 'pirate' && !v.dead && !v.disabled && !v.escort && !v.convoy && !v.mine && !v.mission && !v.friend && !v.saved && !v.stranded && !v.distress && !v.rescue && !v.raidV && !v.yielded && !v.hulk && !v.captured && !v.dumped && !v.owner && v.team !== 'owner' && !isMine(S, v) && Math.hypot(v.x, v.y) < SYSTEM_RADIUS * 1.2;
// fear of the captain among a people: notoriety (how they regard you) times fame, and the Table's name for you
function raidFear(S, gov) { const R = renownOf(S, gov || 'none'); return clamp(Math.max(0, -R.regard) * Math.max(0.3, R.fame) + 0.15 * (pirTier(S) + 1), 0, 1); }
// The Table's standing, past the tribute cap (raids are the real thing)
function pirRep(S, n) { S._raidRep = true; try { return repAdd(S, 'pir', n); } finally { S._raidRep = false; } }
const headOf = (S, gov) => (S.wanted && S.wanted[gov]) || 0;
const headAll = S => Object.values(S.wanted || {}).reduce((a, n) => a + n, 0);
function wantedAdd(S, gov, secs, value = 0) { if (!LAW_GOVS.includes(gov) && gov !== 'none') return; const W = S.wanted || (S.wanted = {}); W[gov] = Math.round((W[gov] || 0) + stageRate(S) * secs + value * PR.bountyRob); }
// A merchant robbed (how: 'yield' her offered goods, 'plunder', 'kill', 'prize'): standing with her nation and kin, the Table's, the bounty on the head, witnesses, a contract's count.
function robbed(S, v, how, value) {
  const gov = v.gov || 'none', P = PIR(S); if (v.robbedBy) return; v.robbedBy = how;
  P.robbed++; P.robbedValue += Math.round(value || 0); S.record.robbed = (S.record.robbed || 0) + 1;
  if (!v.provoked && how !== 'kill') { S.record.crimes++; repAdd(S, gov, PR.repRob); kinRep(S, v, PR.repRob * RELATIONS.kin, gov); }
  pirRep(S, how === 'kill' ? PR.pirKill : PR.pirRob);
  wantedAdd(S, gov, PR.bountySecs[how === 'yield' ? 'rob' : how] || PR.bountySecs.rob, value);
  if (how === 'yield') for (const w of S.ents) if (w.law && !w.dead && !w.disabled && (w.gov === gov || alliedTo(S, w.gov, gov)) && dist(w, v) < PR.witness) w.hostileP = true; // a patrol saw it
  S.fx.push({ type: 'raid', kind: 'robbed', how, e: v, gov, people: v.species || 'human', value: Math.round(value || 0) });
  const m = S.missions.find(x => x.type === 'raid' && x.left > 0 && (x.vs === gov || x.vs === 'any'));
  if (m && --m.left <= 0) raidContractDone(S, m);
}
// Teller, under raid 'traders': the best merchant in reach, on its terms (odds, room in the hold, nobody's patrol looking, a good name it was not told to spend)
function raidTick(S) {
  if (S.manual || S.mode !== 'space' || !raidOn(S) || S.hail || S.duel || S.siege || S.towed || S.ap.flee || S.t < (S.raidCd || 0) || S.ap.phase !== 'fly') return;
  const sh = S.ship, bold = S.nerve === 'bold'; if (sh.hull < sh.hullMax * 0.6 || sh.limp) return;
  const free = shipFree(S), contract = S.missions.find(m => m.type === 'raid' && m.left > 0);
  if (free < Math.max(3, sh.d.cargo * PR.freeMin)) { if (cargoUsed(sh) >= sh.d.cargo * PR.sellAt && S.ap.goal && S.ap.goal.patrol && !S.ap.needPort) { S.ap.needPort = true; arriveIdle(S); } if (!contract) return; }
  if (!bold && S.ents.some(e => !e.dead && !e.disabled && hostileToPlayer(S, e) && !e.raidV && dist(e, sh) < 2600)) return; // a real fight first
  let best = null, bs = 0;
  for (const v of S.ents) {
    if (!isPrey(S, v)) continue; const d = dist(sh, v); if (d > PR.seek) continue;
    const g = v.gov || 'none', r = S.rep[g] ?? 0; if (!bold && ((LAW_GOVS.includes(g) && r >= PR.spareRep) || r <= PR.outlawGuard)) continue; // (a good name it was not told to spend; nor one pushed past outlaw)
    if (!bold && S.ents.some(w => w.law && !w.dead && !w.disabled && (w.gov === g || alliedTo(S, w.gov, g)) && !hostileToPlayer(S, w) && dist(w, v) < PR.witness)) continue;
    if (fightOdds(S, [v]) < PR.odds) continue;
    const val = goodsValue(holdOf(S, v)) * (contract && (contract.vs === g || contract.vs === 'any') ? 2 : 1) / (1 + d / 1500);
    if (val > bs) { bs = val; best = v; }
  }
  if (best) raidDemand(S, best, 'teller');
}
// The demand: a hail across to her. She gives up part of her hold (the surrender card, kind 'surrender', h.raid), or runs (and her guns, if she has any, answer).
function raidDemand(S, v, by = 'teller') {
  if (!v || !isPrey(S, v) || S.mode !== 'space') return null;
  const P = PIR(S), people = v.species || 'human', g = v.gov || 'none', name = shipName(v);
  S.raidCd = S.t + PR.cd; v.raidV = true; v.raidT = S.t; P.demands++;
  tell(S, `raid.demand.${people}`, { name: THE(name), gov: g, ship: SHIPS[S.ship.type].name }, `You hail the ${name}: heave to and give up the cargo.`, 'combat');
  S.fx.push({ type: 'raid', kind: 'demand', e: v, gov: g, people, by, x: v.x, y: v.y });
  const h0 = holdOf(S, v), tons = holdTons(h0), fear = raidFear(S, g), odds = fightOdds(S, [v]);
  const p = clamp(PR.yield[0] + PR.yield[1] * fear + PR.yield[2] * clamp((odds - PR.odds) / 2, 0, 1), 0.05, PR.yieldMax);
  if (tons > 0 && !S.hail && Math.random() < p) {
    P.yields++;
    const share = PR.yieldShare[0] + (PR.yieldShare[1] - PR.yieldShare[0]) * fear, offer = {}; let n = 0;
    for (const [k, t] of Object.entries(h0)) { const m = Math.min(t, Math.max(1, Math.round(t * share))); offer[k] = m; n += m; }
    const cash = Math.round((v.purse || 0) * share), value = goodsValue(offer) + cash; v.waitT = S.t + 30; v.heave = true; v.target = null;
    const pods = !!S.ship.d.board, txt = (TXT = S, loreLine(`raid.surrender.${people}`, { name: THE(name), n, amount: value, gov: g }, `"All right. ${n} tons, and you let us go."`));
    const h = { kind: 'surrender', raid: true, ent: v, from: name, gov: g, offer, tons: n, cash, value, text: txt,
      options: [{ id: 'accept', label: `Take the ${n}t${cash ? ` and ${fmt(cash)}` : ''} and let her go` }, { id: 'board', label: 'Board her for the rest', disabled: !pods, hint: pods ? '' : 'Needs boarding pods' }, { id: 'fight', label: 'Destroy them' }] };
    callout(S, v, 'dumped', {}, true);
    // (the card budget, §6.2: Teller's own small demands are answered by the orders without a card; the captain's, and a big one, are shown)
    const small = by === 'teller' && value < stageRate(S) * PR.cardSecs;
    if (small || !openHail(S, h)) { const st = orders(S).hails.surrender; h.auto = st === 'judge' ? HAILS.surrender.choose(S, h) : st; if (h.auto === 'board' && !pods) h.auto = 'accept'; WHO = null; HAILS.surrender.resolve(S, h, h.auto); }
    return 'yield';
  }
  P.refusals++;
  const guns = v.d.dps > 0;
  tell(S, `raid.refuse.${people}`, { name: THE(name), gov: g, guns }, guns ? `The ${name} answers with her guns and runs.` : `The ${name} runs for it.`, 'combat');
  S.fx.push({ type: 'raid', kind: 'refuse', e: v, gov: g, people, guns, x: v.x, y: v.y });
  raidAttack(S, v);
  return guns ? 'fight' : 'run';
}
// Fair game now: the crime of the attack (provoke), and she runs for a port or the jump with a mayday out.
function raidAttack(S, v) {
  if (!v.provoked) provoke(S, v); v.hostileP = true; v.raidV = true; v.lastHitT = S.t; v.heave = false; v.waitT = 0;
  wantedAdd(S, v.gov || 'none', PR.bountySecs.attack);
}
const raidChoose = (S, h) => S.ship.d.board && shipFree(S) > h.tons * 1.5 && fightOdds(S, [h.ent]) >= 2 && S.policy === 'hunter' ? 'board' : 'accept';
function raidResolve(S, h, opt) {
  const v = h.ent; if (!v || v.dead) return;
  const people = v.species || 'human';
  if (opt === 'accept') {
    const h0 = holdOf(S, v); for (const [k, n] of Object.entries(h.offer)) { h0[k] = (h0[k] || 0) - n; if (h0[k] <= 0) delete h0[k]; }
    spillGoods(S, v, h.offer, { owner: v.gov, hot: true, why: 'yield', toward: S.ship, keepAll: true });
    v.yielded = true; v.heave = false; v.waitT = 0; v.target = null; v.ai.exit = null; v.dumped = true;
    if (h.cash) { earn(S, h.cash, 'piracy'); v.purse = Math.max(0, (v.purse || 0) - h.cash); PIR(S).cash = (PIR(S).cash || 0) + h.cash; }
    robbed(S, v, 'yield', h.value);
    tell(S, 'reply.raid.accept', { name: THE(h.from), n: h.tons, amount: h.cash || 0, people }, `${h.from} cuts ${h.tons}t loose${h.cash ? `, wires ${fmt(h.cash)}` : ''} and makes for the jump.`, 'combat'); S.fx.push({ type: 'raid', kind: 'yield', e: v, gov: v.gov, people, tons: h.tons, value: h.value, x: v.x, y: v.y });
  } else if (opt === 'board' && S.ship.d.board) {
    v.disabled = true; v.hull = Math.max(1, v.hull); v.hostileP = true; v.provoked = true; v.heave = false; S.record.crimes++; repAdd(S, v.gov || 'none', PR.repRob); kinRep(S, v, PR.repRob * RELATIONS.kin, v.gov || 'none');
    tell(S, 'reply.raid.board', { name: THE(h.from), people }, `${h.from} heaves to. Boarders away.`, 'combat'); S.fx.push({ type: 'disabled', x: v.x, y: v.y, target: v });
  } else {
    tell(S, 'reply.raid.fight', { name: THE(h.from), people }, `Fought on against ${h.from}.`, 'combat'); raidAttack(S, v);
  }
}
// At the helm: the captain hails a merchant with the same demand.
function demandAt(S, id) {
  const v = S.ents.find(e => e.id === id || String(e.id) === String(id)); if (!v || S.mode !== 'space' || dist(v, S.ship) > PR.seek || !isPrey(S, v)) return null;
  return raidDemand(S, v, 'captain');
}
// ---- the raider's ground: busy lanes where the patrols do not already shoot on sight
const raidTraffic = (S, s) => s.planets.filter(p => p.inhabited).length + (s.capital ? 1.5 : 0) + (s.gov === 'pir' ? -1 : 0);
function raidGround(S, s) { const g = s.gov; return raidTraffic(S, s) >= 1 && !(LAW_GOVS.includes(g) && ((S.rep[g] ?? 0) <= -60 || (S.rep[g] ?? 0) >= PR.spareRep) && S.nerve !== 'bold'); }
function planRaid(S, from) {
  if (shipFree(S) < S.ship.d.cargo * PR.freeMin) return false;
  const g = S.gal, dry = S.huntDry || {}, lim = safeLimit(S) + 0.15, m = S.missions.find(x => x.type === 'raid' && x.left > 0); let best = null;
  for (const [sid, j] of bfsSys(S, from, 5, false)) {
    const s = g.systems[sid]; if (dry[sid] > S.t || s.danger > lim || !raidGround(S, s)) continue;
    const score = raidTraffic(S, s) * 0.2 - 0.12 * j + (m && sid === m.destSys ? 1 : 0) - 0.02 * Math.max(0, -(S.rep[s.gov] ?? 0));
    if (!best || score > best[0]) best = [score, sid];
  }
  if (!best) return false;
  S.ap.patrolT = 0;
  if (best[1] === from) { S.ap.goal = { patrol: true }; S.ap.note = 'Lying in wait for merchant traffic'; }
  else { setRouteToSystem(S, best[1]); S.ap.note = `Raiding the lanes in ${g.systems[best[1]].name}`; }
  return true;
}
// ---- haven work: raid contracts at a haven's bar
function raidJobs(S, pl, jobs, seen, period) {
  if (pl.gov !== 'pir') return;
  const g = S.gal, rng = mulberry(hash2(S.seed ^ 0x7ab1e, pl.id * 41 + period)), rate = stageRate(S);
  for (let i = 0; i < 2; i++) {
    const cand = [...seen].filter(([s, j]) => j >= 1 && j <= 4 && LAW_GOVS.includes(g.systems[s].gov) && raidTraffic(S, g.systems[s]) >= 1); if (!cand.length || rng() < 0.3) continue;
    const [sid, jumps] = cand[(rng() * cand.length) | 0], vs = g.systems[sid].gov, n = PR.contractN[0] + ((rng() * (PR.contractN[1] - PR.contractN[0] + 1)) | 0);
    const title = (TXT = S, loreLine('haven.work.title', { n, gov: vs, system: g.systems[sid].name }, `Raid: take ${n} cargoes off ${GOVS[vs].short} merchants`));
    jobs.push({ id: UID++, type: 'raid', title, vs, n, left: n, destSys: sid, jumps, pay: Math.round(rate * (jobTime(S, jumps) + 40 * n) * ECON.jobK * PR.contractPay * (0.9 + 0.3 * rng())), from: pl.id, gov: 'pir', haven: true });
  }
}
const raidTake = (S, m) => raidOn(S) && !S.missions.some(x => x.type === 'raid') && S.rep.pir >= PR.workRep;
function raidContractDone(S, m) {
  const pay = Math.round(m.pay * tradeMult(S)); earn(S, pay, 'mission'); S.stats.jobs++; PIR(S).contracts++;
  pirRep(S, PR.contractRep);
  tell(S, 'haven.work.done', { title: m.title, amount: pay, gov: m.vs }, `${m.title}: done. The Table pays ${fmt(pay)}.`, 'mission');
  dockNote(S, 'jobs', { title: m.title, pay }); completeMission(S, m);
}
// ---- the Table's titles, the bounty on the head, the patrols that come looking
// (the Leviathan wants Aurelian Known; First Cut of the Table will do instead: the Table vouches for you at any yard that will sell to you)
const levAur = S => (S.rep.aur ?? 0) < GOALS.leviathanRep && pirTier(S) < 2;
function pirTier(S) { const r = S.rep.pir ?? -30; let i = -1; PR.titleBands.forEach((b, j) => { if (r >= b) i = j; }); return i; }
function pirTitleTick(S) {
  const held = S.titles || (S.titles = {}), was = held.pir, now = pirTier(S);
  if (now > (was ?? -1)) { held.pir = now; const title = NATION_TITLES.pir[now]; S.fx.push({ type: 'rankGained', gov: 'pir', tier: now, title }); tell(S, `pirate.title.${now}`, { title }, `The Table names you ${title}.`, 'rep'); }
  else if (was != null && now < was) { const title = NATION_TITLES.pir[was]; S.fx.push({ type: 'rankLost', gov: 'pir', tier: was, title }); tell(S, 'pirate.title.lost', { title }, `The Table no longer calls you ${title}.`, 'rep'); if (now < 0) delete held.pir; else held.pir = now; }
}
function pirateWorld(S, secs) {
  pirTitleTick(S);
  if (S.wanted) { const k = Math.pow(0.5, secs / PR.bountyHalf); for (const g of Object.keys(S.wanted)) { S.wanted[g] = Math.round(S.wanted[g] * k); if (S.wanted[g] < stageRate(S)) delete S.wanted[g]; } }
  // a nation that wants you badly enough sends its own patrols looking, in its own space
  const sys = sysOf(S), g = sys.gov;
  if (S.mode !== 'space' || !LAW_GOVS.includes(g) || S.t < (S.lawHuntT || 0) || S.siege || S.duel) return;
  const head = headOf(S, g) / Math.max(1, stageRate(S)); if (head < PR.lawHuntAt || (S.rep[g] ?? 0) > PR.lawHuntRep) return;
  S.lawHuntT = S.t + rnd(PR.lawHuntEvery);
  if (S.ents.some(e => e.lawHunt && !e.dead) || Math.random() > clamp(head / (PR.lawHuntAt * 4), 0.25, 1)) return;
  const before = new Set(S.ents); spawnPatrol(S, g, 'patrol', { byJump: true, frac: 0.34 * (1 + Math.min(1, head / PR.huntK)) });
  const got = S.ents.filter(e => !before.has(e)); for (const e of got) { e.lawHunt = true; e.hostileP = true; e.provoked = true; e.target = S.ship; }
  if (got.length) { PIR(S).lawHunts++; S.fx.push({ type: 'raid', kind: 'patrol', gov: g, people: GOVS[g].people, n: got.length, e: got[0], x: got[0].x, y: got[0].y }); tell(S, `raid.patrol.${GOVS[g].people || 'human'}`, { gov: g, n: got.length, amount: headOf(S, g) }, `A ${GOVS[g].short} patrol jumps in, and it is looking for you.`, 'combat'); }
}
// hunters: the nation that most wants the captain, by its standing or the bounty on the head; bigger and oftener for a bigger head
function huntGov(S) {
  const by = g => S.rep[g] <= COMBAT.huntRep || headOf(S, g) >= stageRate(S) * PR.huntAt;
  return LAW_GOVS.filter(by).sort((a, b) => headOf(S, b) - headOf(S, a) || S.rep[a] - S.rep[b])[0] || null;
}
const huntSize = (S, gov) => 1 + PR.huntBig * clamp(headOf(S, gov) / Math.max(1, stageRate(S) * PR.huntK), 0, 1);
const huntSooner = S => 1 / (1 + 0.35 * clamp(headAll(S) / Math.max(1, stageRate(S) * PR.huntK), 0, 1));
// ---- stolen goods at the market: customs at a lawful port, a fence at a haven
function hotSale(S, pl, id, c, gain) {
  if (!c.hot || !c.tons) return gain;
  const share = clamp(c.hot / c.tons, 0, 1), P = PIR(S);
  if (pl.gov === 'pir') { const t = pirTier(S), k = t >= 0 ? PR.fence[t] : 0, add = Math.round(gain * share * k); P.fenced += Math.round(gain * share); if (add) tell(S, 'raid.fence', { amount: add, planet: pl.name }, `The fence at ${pl.name} asks no questions and pays ${fmt(add)} over the odds.`, 'trade'); return gain + add; }
  const cut = Math.round(gain * share * (LAW_GOVS.includes(pl.gov) ? PR.customs : PR.customsNone)); if (!cut) return gain;
  P.customs += cut; tell(S, 'raid.customs', { amount: cut, planet: pl.name, goods: COMM[id] ? COMM[id].name : id }, `Customs at ${pl.name} take ${fmt(cut)} on goods without papers.`, 'trade');
  return gain - cut;
}
// ---- 'none': Teller fires only on what is fighting us (or the job's own target)
const defending = (S, o) => !!(o.mission || o.siege || o.duel || o.lawHunt || (o.target && isMine(S, o.target)) || S.t - (o.hitUsT ?? -99) < 30);
// ---- save
const pirateSave = S => ({ wanted: { ...(S.wanted || {}) }, kit: (S.kit || []).map(k => ({ key: k.key, name: k.name, hot: !!k.hot })), lawHuntT: Math.max(0, (S.lawHuntT || 0) - S.t) });
function pirateLoad(S, d, t0) { if (!d || typeof d !== 'object') return; S.wanted = { ...(d.wanted || {}) }; S.kit = (d.kit || []).filter(k => k && OUTFITS[k.key]); S.lawHuntT = t0 + (d.lawHuntT || 0); }
Object.assign(act, {
  // the story's view of the pirate path: { raid, notoriety, pirStanding, bountyOnHead, title, crimes, robbed, wanted: { gov: credits }, tier }
  pirate(S) { const st = orders(S), P = renownOf(S, 'pir'), worst = LAW_GOVS.map(g => renownOf(S, g)).reduce((a, r) => Math.min(a, r.regard), 0), t = pirTier(S);
    return { raid: st.raid, notoriety: +clamp(-worst * Math.max(0.3, P.fame), 0, 1).toFixed(2), pirStanding: Math.round(S.rep.pir ?? -30), bountyOnHead: headAll(S), wanted: { ...(S.wanted || {}) }, title: t >= 0 ? NATION_TITLES.pir[t] : null, tier: t, crimes: S.record.crimes || 0, robbed: S.record.robbed || 0, titles: NATION_TITLES.pir.slice(), bands: PR.titleBands.slice() }; },
  // the canisters in the system (the renderer's list is S.cans itself)
  cans(S) { return (S.cans || []).map(c => ({ id: c.id, x: c.x, y: c.y, vx: c.vx, vy: c.vy, goods: c.goods, name: c.goods ? COMM[c.goods].name : OUTFITS[c.fitting].name, tons: c.tons, fitting: c.fitting, kind: c.kind, born: c.born, life: c.life, left: Math.max(0, c.until - S.t), hot: c.hot })); },
  // at the helm: demand a merchant's cargo (returns 'yield' | 'run' | 'fight', or null when she is not a mark)
  demand(S, id) { return demandAt(S, id); },
  kit(S) { return (S.kit || []).map(k => ({ ...k })); },
});
Object.assign(_t, { holdOf, spillGoods, wreckSpill, scoopCan, canAI, canDetour, kitTake, plunder, raidTick, raidDemand, raidResolve, robbed, pirRep, pirTier, pirateWorld, huntGov, huntSize, planRaid, raidJobs, hotSale, isPrey, raidFear, PIR, cargoAdd, boardShip: (S, t) => boardShip(S, t) });

// ---------------------------------------------------------------- round fourteen: the helm, bounties, offline that compounds, prestige, sinks, the Book
Object.assign(_t, { pickTarget, bountyCredit, helmRelaunch });
// A posted warrant's name (round fourteen): the given name is new to this galaxy, and the epithet is the least worn of WARRANT_EPITHETS
// (S.warrants { g, names, epi }, reset at each galaxy). Two rng draws, as before.
function warrantName(S, rng) {
  const W = S.warrants && S.warrants.g === S.galIndex ? S.warrants : (S.warrants = { g: S.galIndex, names: {}, epi: {} });
  let given = makeName(rng); for (let i = 0; W.names[given] && i < 26; i++) given = given.slice(0, -1) + String.fromCharCode(97 + ((given.charCodeAt(given.length - 1) - 96 + i) % 26));
  const P = WARRANT_EPITHETS, i0 = (rng() * P.length) | 0; let best = i0;
  for (let k = 0; k < P.length; k++) { const i = (i0 + k) % P.length; if ((W.epi[P[i]] || 0) < (W.epi[P[best]] || 0)) best = i; }
  W.names[given] = 1; W.epi[P[best]] = (W.epi[P[best]] || 0) + 1;
  return `${given} ${P[best]}`;
}
Object.assign(_t, { warrantName });
// The slow average of standing earned with each nation, a second (S.income.rep, about ten minutes, as S.income.slow), and its share away.
function repAvg(S, win) {
  const R = S.income.rep || (S.income.rep = {}), A = S._repAcc || {};
  for (const g of new Set([...Object.keys(R), ...Object.keys(A)])) { R[g] = (R[g] || 0) + ((A[g] || 0) / win - (R[g] || 0)) * (win / 600); if (R[g] < 1e-6) delete R[g]; }
  S._repAcc = {};
}
function awayRep(S, dt) {
  const R = S.income.rep; if (!R) return;
  S._awayRep = true; try { for (const [g, r] of Object.entries(R)) if (r > 0 && S.rep[g] != null) repAdd(S, g, r * dt * AWAY.rep); } finally { S._awayRep = false; }
}
// What a hull earns attended, as a ratio to its stage rate: a slow average per hull type (S.income.kh[type] = { k, n }: n windows seen),
// learned only while the captain is here (the income window does not run away), and blended with AWAY.kHull until AWAY.learnN windows are in.
function hullK(S, r) {
  if (S._away || S.mode === 'docked' && S.t - (S.lastDock || 0) > 600) return;
  const st = Math.max(1, stageRate(S)), H = S.income.kh || (S.income.kh = {}), h = H[S.ship.type] || (H[S.ship.type] = { k: AWAY.kHull[S.ship.type] || AWAY.kHull.other, n: 0 });
  h.k += (clamp(r / st, 0, 5) - h.k) * Math.min(1, S.income.win / 1200); h.n++;
}
function awayK(S) {
  const prior = AWAY.kHull[S.ship.type] || AWAY.kHull.other, h = S.income.kh && S.income.kh[S.ship.type], w = h ? clamp(h.n / AWAY.learnN, 0, 1) : 0;
  return clamp(prior + (h ? (h.k - prior) * w : 0), AWAY.kMin, AWAY.kMax);
}
Object.assign(_t, { awayK, hullK });
// ---- the welcome report, true to the orders (round fourteen)
// A short signature of the standing orders: a declined note is true only while the orders it was made under stand.
function ordersSig(S) { const o = orders(S); return hashStr(JSON.stringify([o.spend, o.spendCap, o.jobs, o.hails, o.decide, o.distress, o.fleet, o.tribute, o.haggle, o.raid, o.cans, o.book, S.policy, S.nerve])); }
// What the report says she declined: notes made in the time away, or in the hour before it, under the orders as they stand now; one line a thing.
function awayDeclined(S, t0) {
  const sig = ordersSig(S), seen = new Set(), out = [];
  for (const d of S.declined || []) { if (d.t < t0 - 3600 || (d.sig != null && d.sig !== sig) || d.sig == null && d.t < t0) continue; const k = d.kind + '|' + d.what; if (seen.has(k)) continue; seen.add(k); out.push(d); if (out.length >= 4) break; }
  return out;
}
// The log of the time away: lines written after t0 (purchases are listed on their own), each once.
function awayLog(S, t0) {
  const seen = new Set(), out = [];
  for (const e of S.log || []) { if (e.t <= t0) break; if (e.kind === 'buy') continue; const k = e.text; if (seen.has(k)) continue; seen.add(k); out.push({ t: e.t, text: e.text, kind: e.kind }); if (out.length >= 4) break; }
  return out;
}
// The best port she knows for the away shopping the spending order allows: a visited open port with an outfitter, shipyards first, then tech.
function awayPort(S) {
  let best = null, bs = -1;
  for (const s of S.gal.systems) { if (!s.visited) continue; for (const p of s.planets) { if (!p.visitedOnce || !openPort(p) || !p.services || !(p.services.outfit || p.services.ship)) continue; const sc = (p.tech || 0) * 2 + (p.services.ship ? 1 : 0) + (p.services.outfit ? 1 : 0); if (sc > bs) { bs = sc; best = p; } } }
  return best;
}
// Why the chapter did not move while she was away (the story's timed beats wait for the captain, by design): null when no chapter is running,
// else { text, reason: 'card' | 'notice' | 'beats', chapter, left } for the welcome report and the goals panel (act.storyWaits).
function storyWaits(S) {
  let st = null; try { st = TALE ? TALE.state(S) : null; } catch (err) { st = null; }
  if (!st || !st.active || st.gateOpen) return null;
  const ch = st.chapter && st.chapter.title ? `Chapter ${st.chapter.n}, "${st.chapter.title}"` : 'The chapter', left = (st.beatsLeft || []).length;
  if (!left && !st.card && !st.notice) return null;
  const reason = st.card ? 'card' : st.notice ? 'notice' : 'beats', world = st.notice && st.notice.world ? st.notice.world : '';
  const text = reason === 'card' ? loreLine('away.story.card', { chapter: ch }, `${ch} waits for you: a story choice is waiting, and only you can answer it. The story moves only while the game is open.`)
    : reason === 'notice' ? loreLine('away.story.notice', { chapter: ch, world }, `${ch} waits for you. The Notice${world ? ' on ' + world : ''} has not moved while you were away: the story moves only while the game is open.`)
    : loreLine('away.story.beats', { chapter: ch, n: left }, `${ch} waits for you: ${left} beat${left === 1 ? '' : 's'} to go, and the story moves only while the game is open.`);
  return { text, reason, chapter: st.chapter ? st.chapter.n : null, left };
}
act.storyWaits = S => storyWaits(S);
Object.assign(_t, { ordersSig, awayDeclined, awayLog, awayPort, storyWaits });
// ---- the Far Gate pays for the run (round fourteen, idle review #2)
// Legacy Stars for crossing now, in parts: the old depth terms (the galaxy's number, the flagship, the Book and yard work, kills) and the run's
// own depth on a diminishing curve (PRESTIGE): credits earned this galaxy, the worth of the ships she owns (flagship, hangar, fleet), titans felled.
// Each run term is k x (amount / unit)^pow, the money in this galaxy's own terms (/ rich). The total is floored once, so fractions add up.
// Returns { total, base, run, parts: [{ id, label, amount, stars }], next: { id, credits, label } } (next: the credits that would add the next star).
// ---- the Far Gate, as the captain lives it: what the run was, and what came through
// The run as it stands at the Gate (read before startGalaxy throws it away).
function crossingRecord(S) {
  const R = S.reach || {}, lp = legacyParts(S), part = id => (lp.parts.find(p => p.id === id) || {}).amount || 0;
  const hulls = (R.hulls && R.hulls.length ? R.hulls.slice() : PLAYER_SHIPS.slice(0, Math.max(0, PLAYER_SHIPS.indexOf(S.ship.type)) + 1)).filter(k => SHIPS[k]);
  if (!hulls.includes(S.ship.type)) hulls.push(S.ship.type);
  const met = Object.entries(S.met || {}).filter(([, r]) => r && r.name && (r.gal == null || r.gal === S.galIndex)).sort((a, b) => (b[1].n || 0) - (a[1].n || 0) || (b[1].last || 0) - (a[1].last || 0)).slice(0, 8)
    .map(([id, r]) => ({ id, name: r.name, gov: r.gov || null, role: r.role || '', portrait: r.portrait || null, species: r.species || null }));
  const ports = []; let visited = 0; for (const s of S.gal.systems) if (s.visited) { visited++; for (const p of s.planets) if (p.visitedOnce && p.inhabited) ports.push(p.name); }
  return { from: S.gal.name, fromIndex: S.galIndex, flagship: S.ship.type, flagName: S.shipName || null, bays: (S.ship.bays || []).map(b => (b && b.id) || null), hulls,
    fleet: (S.fleet || []).map(r => r.type).filter(k => SHIPS[k]), hangar: (S.hangar || []).map(r => r.type).filter(k => SHIPS[k]),
    days: R.day0 != null ? Math.max(1, Math.floor(S.day - R.day0) + 1) : null, earned: Math.round(part('credits')), kills: part('kills'), credits: Math.round(S.credits),
    home: S.home ? S.home.name : null, met, ports: ports.slice(0, 14), visited, systems: S.gal.systems.length, charted: Math.round(explored(S) * 100) };
}
// After the crossing: what came through with the captain, and how the story left the Reach behind.
function crossingDone(S, rec, o) {
  rec.n = S.stats.galaxies; rec.to = S.gal.name; rec.toIndex = S.galIndex; rec.gain = o.gain; rec.stars = S.stars; rec.bought = o.bought; rec.purse = Math.round(S.credits);
  rec.traits = (S.gal.traits || []).map(t => ({ name: t.name, desc: t.desc }));
  const kept = [{ kind: 'stars', label: `★ ${o.gain} Legacy Stars` }];
  if (legacyLv(S, 'heirloom') && S.heirloom && OUTFITS[S.heirloom]) kept.push({ kind: 'turret', id: S.heirloom, label: OUTFITS[S.heirloom].name });
  if (o.carried) kept.push({ kind: 'ship', id: o.carried.type, label: o.carried.name || SHIPS[o.carried.type].name });
  for (const r of S.fleet || []) if (SHIPS[r.type]) kept.push({ kind: 'ship', id: r.type, label: r.name || SHIPS[r.type].name, escort: true });
  if (legacyLv(S, 'letters')) kept.push({ kind: 'letters', label: 'Standing letters to the seven nations' });
  rec.kept = kept;
  const W = S.story2 && S.story2.W; if (W && W.rear && W.rear.length) { rec.rear = { ...W.rear[W.rear.length - 1] }; const c = W.carry && W.carry[W.carry.length - 1]; rec.carry = c ? c.what : null; }
}
function legacyParts(S) {
  const P = PRESTIGE, tier = hullRank(S.ship.type), top = PLAYER_SHIPS.length - 1, rk = rich(S);
  const hullT = tier >= top ? 4 : tier === top - 1 ? 2 : tier >= top - 3 ? 1 : 0;
  const refits = Object.keys((S.book && S.book.spent) || {}).length * 2 + ((S.ship && S.ship.yard) || []).length * 2;
  const kills = Math.max(0, S.stats.kills - (S.killsAtStart || 0)), rs = S.runStart || { earned: 0, felled: 0 };
  const earned = Math.max(0, (S.stats.earned || 0) - (rs.earned || 0));
  const owned = [S.ship.type, ...(S.hangar || []).map(r => r.type), ...(S.fleet || []).map(r => r.type)].filter(k => SHIPS[k]).reduce((a, k) => a + SHIPS[k].cost, 0);
  const felled = Math.max(0, ((S.stats.f12 || {}).felled || 0) - (rs.felled || 0));
  const curve = (x, k, unit, pow) => x > 0 ? k * Math.pow(x / unit, pow) : 0;
  const parts = [
    { id: 'galaxy', label: 'The galaxy you cross from', amount: S.galIndex + 1, stars: 1 + 2 * S.galIndex },
    { id: 'flagship', label: `The ${SHIPS[S.ship.type].name}`, amount: tier, stars: hullT },
    { id: 'book', label: 'Book skills and shipyard upgrades', amount: refits / 2, stars: Math.sqrt(refits) * 0.9 },
    { id: 'kills', label: 'Kills this galaxy', amount: kills, stars: Math.log10(1 + kills) },
    { id: 'credits', label: 'Credits earned this galaxy', amount: Math.round(earned), stars: curve(earned / rk, P.creditK, P.creditUnit, P.creditPow), run: true },
    { id: 'ships', label: 'The ships you own', amount: owned, stars: curve(owned / rk, P.shipK, P.shipUnit, P.shipPow), run: true },
    { id: 'titans', label: 'Titans brought down', amount: felled, stars: felled > 0 ? P.titanK * Math.pow(felled, P.titanPow) : 0, run: true },
  ];
  for (const p of parts) p.stars = +p.stars.toFixed(2);
  const sum = parts.reduce((a, p) => a + p.stars, 0), total = Math.max(1, Math.floor(sum)), base = Math.floor(parts.filter(p => !p.run).reduce((a, p) => a + p.stars, 0)), run = +(sum - parts.filter(p => !p.run).reduce((a, p) => a + p.stars, 0)).toFixed(2);
  // what one more star costs in credits earned: solve the credit curve for the stars short of the next whole one
  const cp = parts.find(p => p.id === 'credits'), short = total + 1 - sum, wantC = cp.stars + short, needE = Math.pow(wantC / P.creditK, 1 / P.creditPow) * P.creditUnit * rk;
  return { total, base, run, sum: +sum.toFixed(2), parts, next: { id: 'credits', credits: Math.max(0, Math.round(needE - earned)), label: 'credits more earned in this galaxy for the next star' }, curve: { ...P } };
}
Object.assign(_t, { legacyParts });
// A story card held when the ship was lost (S.hailHeld { hail, t, why }): re-opened, with its full time again, once the captain is in a ship
// (docked or in space), nothing else is on the card stand, and a moment has passed. The story's card watch reads S.hailHeld and waits for it.
function hailHeldTick(S) {
  const H = S.hailHeld; if (!H || !H.hail) { S.hailHeld = null; return; }
  if (S.hail || S.decision || !(S.mode === 'docked' || S.mode === 'space') || S.t < H.t + 3) return;
  const h = H.hail; S.hailHeld = null; h.left = Math.max(h.left || 0, Math.min(15, h.total || 15)); S.hail = h; // (its remaining time, and never less than a moment to read it)
  h.t0 = S.t; for (const o of h.options || []) if (o.cost) { o.disabled = o.cost > S.credits; o.hint = o.disabled ? 'Not enough credits' : o.hint; }
  S.fx.push({ type: 'hail', kind: h.kind, from: h.from, reopened: true }, { type: 'hailReopened', id: h.id, beat: h.tale ? h.tale.beat : null });
}
Object.assign(_t, { hailHeldTick });
// ---- the first real fight (round fourteen, active review ISS-03): once, in the first galaxy, between FIRSTBLOOD.from and .to minutes, a named crew
// that ignores the danger-aware routing comes out of the dark for a Wren, Kestrel or Mule. Her guns are not eased for a small ship (x FIRSTBLOOD.dmgK),
// but she never takes the hull below FIRSTBLOOD.floor, and she breaks off once she has had her blood (the hull under .leave) or is hurt herself.
// S.firstBlood = { due, done, id, outcome }; fx firstBlood { e, phase: 'arrive' | 'leave' | 'killed' }. Lore: combat.firstblood.arrive / .leave.
function firstBloodTick(S, dt) {
  const F = S.firstBlood || (S.firstBlood = { due: FIRSTBLOOD.from * 60 + Math.random() * (FIRSTBLOOD.to - FIRSTBLOOD.from) * 60, done: false });
  if (F.id != null) { const e = S.ents.find(x => x.id === F.id);
    if ((!e || e.dead) && !F.outcome && (F.tries || 0) < 3 && !(e && e.dead && !e.silent)) { F.id = null; F.due = S.t + 90; return; } // (she made port, or the crew lost her: it comes again, at most three times)
    if (!e || e.dead) { F.done = true; F.outcome = e && e.dead && !e.silent ? 'killed' : F.outcome || 'gone'; if (e && e.dead && !e.silent) S.fx.push({ type: 'firstBlood', e, phase: 'killed' }); return; }
    const sh = S.ship; if (!e.ai.leave && (sh.hull < sh.hullMax * FIRSTBLOOD.leave || e.hull < e.hullMax * 0.45 || S.t - F.t0 > 150)) { e.ai.leave = true; e.hostileP = false; e.target = null; F.outcome = sh.hull < sh.hullMax * FIRSTBLOOD.leave ? 'bloodied' : 'driven off';
      tell(S, F.outcome === 'bloodied' ? 'combat.firstblood.leave' : 'combat.firstblood.driven', { name: shipName(e), hull: Math.round(100 * sh.hull / sh.hullMax) }, F.outcome === 'bloodied' ? `The ${shipName(e)} breaks off, laughing on the open channel. She only wanted to see what we would do.` : `The ${shipName(e)} breaks off with smoke behind her. She will remember the ${SHIPS[sh.type].name}.`, 'combat'); S.fx.push({ type: 'firstBlood', e, phase: 'leave', outcome: F.outcome }); }
    return; }
  if (S.galIndex !== 0 || S.t < F.due) return;
  if (S.t > FIRSTBLOOD.to * 60 + 600 || !FIRSTBLOOD.hulls.includes(S.ship.type)) { F.done = true; F.outcome = 'none'; return; }
  if (S.ap.phase !== 'fly' || S.fight || S.hail || S.decision || S.siege || S.duel || S.t < (S.crossingT || 0) || (S.newHull && S.t < S.newHull.until) || S.ents.some(x => x.taleRole && !x.dead) || S.ship.hull < S.ship.hullMax * 0.9) return;
  const tier = clamp(hullRank(S.ship.type) + 1, 1, 2), name = `${makeName(S.rng)} ${FIRSTBLOOD.names[(S.rng() * FIRSTBLOOD.names.length) | 0]}`;
  const e = spawnPirate(S, tier, name, { force: true }); if (!e) return;
  const sp = Math.hypot(S.ship.vx, S.ship.vy), a = sp > 20 ? Math.atan2(S.ship.vy, S.ship.vx) + (S.rng() - 0.5) * 0.8 : S.rng() * TAU; e.x = S.ship.x + Math.cos(a) * FIRSTBLOOD.range; e.y = S.ship.y + Math.sin(a) * FIRSTBLOOD.range; e.vx = e.vy = 0; // (out of the dark ahead of her)
  e.d.speed *= FIRSTBLOOD.speed; e.d.accel *= FIRSTBLOOD.speed; e.fast = true; F.tries = (F.tries || 0) + 1;
  e.firstBlood = true; e.hostileP = true; e.target = S.ship; e.bounty = Math.round((e.bounty || 0) * FIRSTBLOOD.bounty); e.wary = false;
  F.id = e.id; F.t0 = S.t;
  tell(S, 'combat.firstblood.arrive', { name, ship: SHIPS[S.ship.type].name }, `${name} comes out of the dark with her running lights off. This one is not here to talk.`, 'combat');
  S.fx.push({ type: 'firstBlood', e, phase: 'arrive', x: e.x, y: e.y }); emg(S, 'first-blood', 1);
}
function firstBloodDmg(S, amount) {
  const sh = S.ship, room = sh.shield + sh.hull - sh.hullMax * FIRSTBLOOD.floor;
  return clamp(amount * FIRSTBLOOD.dmgK, 0, Math.max(0, room));
}
Object.assign(_t, { firstBloodTick, firstBloodDmg });
// A ship's "name" that is only her class (a hull's display name, or a nation's adjective and a class): it takes "the" in a sentence.
const CLASS_NAMES = new Set(Object.values(SHIPS).map(s => s.name));
function classNamed(n) { return CLASS_NAMES.has(n) || new RegExp(`^(${Object.values(GOVS).map(g => g.adj).join('|')}) [A-Z][a-z]+$`).test(n); }
// ---- sinks (round fourteen): yard work at Mk II and Mk III, and Masterwork
// A bay's own work on top of its fitting: the retired bay levels (old saves) and Masterwork (b.mw: MASTER.k of the fitting's figures).
function bayK(b) { return ECON.bayLvStat * (b.lvl || 0) + (b.mw ? MASTER.k : 0); }
// The slot index of the work a mark would replace (its base, or the mark below it), or -1.
function yardPrev(sh, id) { const W = YARDWORK[id]; if (!W || !W.mk) return -1; const y = sh.yard || [], below = W.mk === 2 ? W.base : W.base + 2; return y.indexOf(below); }
const yardMkOk = (type, mk) => mk <= 1 || (YARD.mkHulls[mk] || []).includes(type);
// The next mark of a work she has (frame -> frame2 -> frame3), where her hull takes it, or null.
function yardNext(type, id) { const W = YARDWORK[id]; if (!W) return null; const base = W.base || id, mk = (W.mk || 1) + 1, nx = base + mk; return YARDWORK[nx] && yardMkOk(type, mk) ? nx : null; }
// What the yard offers her: base works into free slots, and the next mark of each work she has.
function yardOffers(sh) {
  const y = sh.yard || [], out = [];
  if (y.length < yardSlots(sh.type)) for (const id of Object.keys(YARDWORK)) if (!YARDWORK[id].mk && !y.some(x => x === id || (YARDWORK[x] || {}).base === id)) out.push(id);
  for (const id of y) { const nx = yardNext(sh.type, id); if (nx) out.push(nx); }
  return out;
}
// Value a yard offer as if done: the work in place (a mark in its own slot), f(), then put back.
function yardTry(S, sh, id, f) {
  const y = sh.yard || (sh.yard = []), was = yardPrev(sh, id), old = was >= 0 ? y[was] : null;
  if (YARDWORK[id].mk > 1 && was >= 0) y[was] = id; else y.push(id);
  try { return f(); } finally { if (old != null) y[was] = old; else y.pop(); }
}
// Masterwork (PROGRESSION 4.4): one to a bay, on a hull in MASTER.hulls, MASTER.k of the fitting's own figures at MASTER.price x its price.
// [{ slot, id, cost, gainV }]; gainV is valued as MASTER.k of what the fitting adds to the ship (valueOf with and without it).
function masterOffers(S) {
  const sh = S.ship; if (!MASTER.hulls.includes(sh.type)) return [];
  const base = valueOf(sh.type, sh.outfits, S, S.policy), out = [];
  for (const b of sh.bays) { if (!b.id || b.mw || b.blown) continue; const o = OUTFITS[b.id]; if (!o || (o.mk || 1) < MASTER.minMk) continue;
    const without = sh.outfits.slice(); without.splice(without.indexOf(b.id), 1); const v0 = valueOf(sh.type, without, S, S.policy);
    out.push({ slot: b.slot, id: b.id, cost: Math.round(o.cost * MASTER.price * rich(S)), gainV: 1 + MASTER.k * Math.max(0, base / Math.max(1, v0) - 1) }); }
  return out;
}
function buyMaster(S, slot) {
  const sh = S.ship, b = sh.bays[slot]; if (!b || !b.id || b.mw || !MASTER.hulls.includes(sh.type) || (OUTFITS[b.id].mk || 1) < MASTER.minMk) return false;
  const o = OUTFITS[b.id], cost = Math.round(o.cost * MASTER.price * rich(S)); if (S.credits < cost) return false;
  spend(S, cost); rebate(S, cost, { bay: true }); b.mw = 1; refreshShip(sh, S); S.stats.buys = (S.stats.buys || 0) + 1; S.stats.masterwork = (S.stats.masterwork || 0) + 1;
  S.fx.push({ type: 'purchase', what: 'master', id: b.id, slot }); dockNote(S, 'purchases', { kind: 'master', id: b.id, name: `Masterwork: ${o.name}`, cost });
  tell(S, 'log.masterwork', { name: o.name, n: slot + 1, pct: Math.round(MASTER.k * 100) }, `Masterwork on the ${o.name} in bay ${slot + 1}: the yard's best hands, ${Math.round(MASTER.k * 100)}% more from her.`, 'buy');
  return true;
}
Object.assign(_t, { bayK, yardPrev, yardNext, yardOffers, masterOffers, buyMaster });
// ---- the Leviathan's standing wall (round fourteen, I-07)
// Seconds until standing with `gov` reaches `need`, at the slow average she has been earning it (S.income.rep), between 30 min and 6 h.
function repWait(S, gov, need) {
  const have = S.rep[gov] ?? 0; if (have >= need) return 0;
  const r = (S.income.rep && S.income.rep[gov]) || 0; return clamp(r > 0 ? (need - have) / r : 6 * 3600, 1800, 6 * 3600);
}
// While the ladder waits on standing: the best sink in the store she can pay for from what the hull will not need (yard marks, yard work, Masterwork), or null.
function ladderSink(S, budget) {
  const L = upgradeList(S).filter(u => (u.kind === 'yard' || u.kind === 'master') && !u.lock && !u.ordered && u.cost <= budget && S.credits >= u.cost);
  L.sort((a, b) => (b.score || 0) - (a.score || 0)); const u = L[0]; return u ? { key: u.key, kind: u.kind, id: u.id, name: u.name, cost: u.cost } : null;
}
// How to earn a nation's standing, in a line, with the nearest port of theirs: { gov, text, port, sys, jumps, rate } (rate: points an hour lately).
function standingHow(S, gov) {
  let best = null; for (const [sid, j] of bfsSys(S, S.sysId, 30, false)) { const s = S.gal.systems[sid]; if (s.gov !== gov) continue; const p = s.planets.find(openPort); if (p && (!best || j < best.jumps)) best = { port: p.name, sys: s.name, jumps: j }; }
  const G = GOVS[gov] || { short: gov, name: gov }, rate = +((((S.income.rep || {})[gov]) || 0) * 3600).toFixed(1);
  const where = best ? ` The nearest is ${best.port} in ${best.sys}, ${best.jumps} jump${best.jumps === 1 ? '' : 's'} away.` : '';
  const text = loreLine(`ladder.standing.${gov}`, { gov: G.short, port: best ? best.port : '', system: best ? best.sys : '', jumps: best ? best.jumps : 0 }, `${G.short} standing comes from jobs taken in ${G.short} ports, pirates killed in their space and trade at their markets.${where} Working there is how it is earned: set a course for their space, or move home into it.`);
  return { gov, text, rate, ...(best || {}) };
}
Object.assign(_t, { repWait, ladderSink, standingHow });
act.standingHow = (S, gov) => standingHow(S, gov || 'aur');
function r14Save(S) { return { mw: S.ship.bays.map(b => (b.mw ? 1 : 0)), fb: S.firstBlood ? { due: S.firstBlood.due, done: S.firstBlood.done || S.firstBlood.id != null, outcome: S.firstBlood.outcome || null, tries: S.firstBlood.tries || 0 } : null, warrants: S.warrants || null, bookOrder: S.bookOrder || null }; }
function r14Load(S, d) {
  if (Array.isArray(d.mw)) { d.mw.forEach((m, i) => { const b = S.ship.bays[i]; if (b && b.id && m && MASTER.hulls.includes(S.ship.type)) b.mw = 1; }); refreshShip(S.ship, S, false); }
  if (d.fb) S.firstBlood = { ...d.fb, id: null }; if (d.warrants) S.warrants = d.warrants; if (d.bookOrder) S.bookOrder = d.bookOrder;
}
// ---- the Captain's Book on the ship (round fourteen, R5-3)
// The shares the Book's learned (and inked) nodes add to the flagship's numbers: { hull, shield, dmg, speed, cargo }, each capped at BOOK.statMax.
// Cached on the nodes owned (S._bkS).
function bookStats(S) {
  const sp = (S.book && S.book.spent) || {}, ink = (S.legacy && S.legacy.ink) || {}, sig = Object.keys(sp).join(',') + '|' + Object.keys(ink).join(',');
  if (S._bkS && S._bkS.sig === sig) return S._bkS.v;
  const v = { hull: 0, shield: 0, dmg: 0, speed: 0, cargo: 0 };
  for (const [id, N] of Object.entries(BKN)) if (N.stat && (sp[id] || ink[id])) for (const [k, x] of Object.entries(N.stat)) v[k] = Math.min(BOOK.statMax, (v[k] || 0) + x);
  S._bkS = { sig, v }; return v;
}
Object.assign(_t, { bookStats });
// The Book order (standing order `book`, round fourteen): 'none' (the default: Marks wait for the captain), a branch ('trader' .. 'teller': Teller learns
// that branch's nodes, lowest tier first, stat nodes first within a tier), or 'ship' (the nodes that change the ship's numbers, any branch, cheapest first).
// Never a keystone (tier 4): the pair is the captain's choice, and Teller says so once. Checked every 5 s. fx learned { by: 'ai', order }.
function bookOrderTick(S) {
  S.bookOrderT = S.t + 5; const o = orders(S).book; if (!o || o === 'none') return; const B = bookState(S); if (B.marks < 1) return;
  const pick = Object.keys(BKN).filter(id => BKN[id].tier < 4 && (o === 'ship' ? !!BKN[id].stat : BKN[id].branch === o) && !bookLock(S, id) && BOOK.cost[BKN[id].tier] <= B.marks)
    .sort((a, b) => BKN[a].tier - BKN[b].tier || (BKN[b].stat ? 1 : 0) - (BKN[a].stat ? 1 : 0))[0];
  if (pick) { learnNode(S, pick, 'ai'); S.stats.bookByOrder = (S.stats.bookByOrder || 0) + 1; return; }
  if (o !== 'ship' && !S.bookOrderSaid) { const ks = Object.keys(BKN).filter(id => BKN[id].branch === o && BKN[id].tier === 4 && !bookLock(S, id)); if (ks.length) { S.bookOrderSaid = true; tell(S, 'log.book.keystone', { branch: BOOK.branches[o], a: BKN[ks[0]].name, b: BKN[ks[1] || ks[0]].name }, `The ${BOOK.branches[o]} branch is learned to its keystones. ${BKN[ks[0]].name} or ${BKN[ks[1] || ks[0]].name} is yours to choose, Captain: I will not choose it for you.`, 'info'); } }
}
Object.assign(_t, { bookOrderTick });

// ================================================================ asteroid fields
// Rocks in the plane the ships fly in (tuning: ROCKS in data.js). S.rocks is this system's, built from the galaxy's seed by its own generator, so a
// seed keeps its stars, lanes and prices; it is never saved. Each is { id, x, y, r, rot, spin, v (which picture), seed }. A rock
//   - stops bolts, missiles and torpedoes (stepShots) and ends a beam (rockBlock): fx `rockhit { x, y, rock, kind, color, own }`;
//   - is steered round and slid along by every hull but a titan (rockShip, from moveShip): touching one does no damage;
//   - is cover: an NPC with its shield gone gets behind one (takeCover: move 'cover', intent 'take-cover', fx `rockcover { e, rock }`), and so does the
//     captain when he would break off to recharge (captainFight: ai.restRock).
// fx `field { n, system, first }` on arriving in a system that has one. act.fieldInfo(S, sysId) is what the chart reads.
let ROCKS_NOW = null; // this tick's rocks: moveShip is not handed S
const fieldSeed = S => (S.gal && S.gal.seed != null ? S.gal.seed : S.seed) + ':' + (S.galIndex || 0);
function fieldOf(S, sys) { return sys.id !== S.gal.start && hashStr('field:' + fieldSeed(S) + ':' + sys.id) % 1000 < ROCKS.share * 1000; }
function rocksFor(S) {
  const key = fieldSeed(S) + ':' + S.sysId;
  if (S.rocksKey !== key || !S.rocks) { S.rocksKey = key; S.rocks = buildRocks(S); }
  return S.rocks;
}
function buildRocks(S) {
  const sys = sysOf(S), R = ROCKS, out = []; if (!sys || !fieldOf(S, sys)) return out;
  const rng = mulberry(hashStr('rocks:' + fieldSeed(S) + ':' + sys.id)), between = ([a, b]) => a + rng() * (b - a), whole = ([a, b]) => a + Math.floor(rng() * (b - a + 1));
  const jps = sys.links.map(l => { const b = S.gal.systems[l], a = Math.atan2(b.y - sys.y, b.x - sys.x); return { x: Math.cos(a) * SYSTEM_RADIUS, y: Math.sin(a) * SYSTEM_RADIUS, a }; });
  const keep = [...sys.planets.map(p => ({ x: p.x, y: p.y, r: (p.diameter || p.size || 120) * 0.5 + R.clear.planet })), ...jps.map(j => ({ x: j.x, y: j.y, r: R.clear.jump })), { x: 0, y: 0, r: R.clear.sun }];
  if (sys.nest) keep.push({ x: sys.nest.x, y: sys.nest.y, r: 380 });
  for (const m of sys.landmarks || []) keep.push({ x: m.x, y: m.y, r: (m.diameter || 200) * 0.5 + R.clear.planet });
  const place = (x, y, r) => {
    if (Math.hypot(x, y) > SYSTEM_RADIUS * 1.02) return false;
    for (const k of keep) if ((x - k.x) ** 2 + (y - k.y) ** 2 < (k.r + r) ** 2) return false;
    for (const k of out) if ((x - k.x) ** 2 + (y - k.y) ** 2 < (k.r + r + R.clear.rock) ** 2) return false;
    out.push({ id: 'k' + out.length, x, y, r, rot: rng() * TAU, spin: (rng() - 0.5) * 0.1, v: Math.floor(rng() * 6), seed: Math.floor(rng() * 1e9) }); return true;
  };
  const size = () => { const u = rng(); return R.r[0] + (R.r[1] - R.r[0]) * u * u; }; // mostly small, a few big ones worth hiding behind
  if (rng() < R.belt.share) { // a ring between the worlds
    let orbit = between(R.belt.orbit);
    for (let i = 0; i < 8 && sys.planets.some(p => Math.abs((p.orbit ?? Math.hypot(p.x, p.y)) - orbit) < 260); i++) orbit = between(R.belt.orbit);
    const n = whole(R.belt.n), a0 = rng() * TAU;
    for (let i = 0; i < n; i++) { const a = a0 + (i + rng() * 0.8) / n * TAU, d = orbit + (rng() - 0.5) * R.belt.width; place(Math.cos(a) * d, Math.sin(a) * d, size()); }
  }
  const nc = Math.min(whole(R.clumps.n), Math.max(1, jps.length * 2)); // clumps beside the way in from a jump point: where an ambush is sprung
  for (let c = 0; c < nc && jps.length; c++) {
    const j = jps[c % jps.length], inn = between(R.clumps.jpIn), side = between(R.clumps.jpSide) * (rng() < 0.5 ? -1 : 1);
    const cx = j.x - Math.cos(j.a) * inn - Math.sin(j.a) * side, cy = j.y - Math.sin(j.a) * inn + Math.cos(j.a) * side, n = whole(R.clumps.rocks);
    for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) { const a = rng() * TAU, d = Math.sqrt(rng()) * R.clumps.spread; if (place(cx + Math.cos(a) * d, cy + Math.sin(a) * d, i === 0 ? R.r[1] * (0.8 + rng() * 0.2) : size())) i++; }
  }
  return out;
}
function fieldArrive(S) {
  const rocks = rocksFor(S); ROCKS_NOW = rocks; if (!rocks.length) return;
  const sys = sysOf(S), first = !S.stats.fieldSeen; S.stats.fieldSeen = (S.stats.fieldSeen || 0) + 1;
  S.fx.push({ type: 'field', n: rocks.length, system: sys.name, first });
  if (first) logMsg(S, `Asteroid field in the ${sys.name} system. Rock stops shots and beams: a ship with its shields down can hide behind one, and so can whoever is hunting it.`, 'info');
}
const hullR = e => SHIPS[e.type].len * 0.5; // (ships are drawn about half as long again as their length: this keeps a hull passing beam-on clear of the rock as drawn)
function rockAt(rocks, x, y) { for (const k of rocks) { const dx = x - k.x, dy = y - k.y; if (dx * dx + dy * dy < k.r * k.r) return k; } return null; }
// The first rock on the line from (x1, y1) to (x2, y2), and where the line meets it; null if the way is clear.
function rockBlock(x1, y1, x2, y2) {
  const rocks = ROCKS_NOW; if (!rocks || !rocks.length) return null;
  const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy; if (L2 < 1) return null; let best = null, bt = 1;
  for (const k of rocks) {
    const fx = x1 - k.x, fy = y1 - k.y, b = fx * dx + fy * dy, c = fx * fx + fy * fy - k.r * k.r; if (c <= 0) continue; // (a muzzle inside a rock: the hull is being held off it, let it shoot)
    const disc = b * b - L2 * c; if (disc <= 0) continue;
    const t = (-b - Math.sqrt(disc)) / L2; if (t > 0 && t < bt) { bt = t; best = k; }
  }
  return best ? { k: best, x: x1 + dx * bt, y: y1 + dy * bt } : null;
}
function rockHit(S, k, x, y, kind, color, owner) {
  S.fx.push({ type: 'rockhit', x, y, rock: k.id, kind, color, own: !!owner && isMine(S, owner) });
  if (kind === 'missile' || kind === 'torpedo') S.fx.push({ type: 'blast', x, y, color });
  S.stats.rockHits = (S.stats.rockHits || 0) + 1;
}
// Every hull but a titan: a rock on the track ahead is cleared with a sideways push (the way round once chosen is kept), and a hull that
// reaches one is held off its surface and loses only the speed it had into it. No damage: a rock is somewhere to hide, not something to die on.
function rockShip(e, dt) {
  const len = SHIPS[e.type].len; if (len > ROCKS.maxLen || e.dead) return;
  const hr = len * 0.5, sp = Math.hypot(e.vx, e.vy), reach0 = sp * ROCKS.look, free = !e.disabled && !e.ionEng; let seen = false;
  for (const k of ROCKS_NOW) {
    const px = k.x - e.x, py = k.y - e.y, rr = k.r + hr + ROCKS.skin, reach = rr + reach0;
    if (px > reach || px < -reach || py > reach || py < -reach) continue;
    const d2 = px * px + py * py;
    if (d2 < rr * rr) {
      const d = Math.sqrt(d2) || 1, nx = -px / d, ny = -py / d, vn = e.vx * nx + e.vy * ny;
      e.x = k.x + nx * rr; e.y = k.y + ny * rr;
      if (vn < 0) { e.vx -= vn * nx; e.vy -= vn * ny; }
      if (free && e.thrust > 0.2) { const ts = e.vx * -ny + e.vy * nx, side = Math.abs(ts) > 6 ? Math.sign(ts) : e.detRock === k ? -e.detSide : e.rockSide ? -e.rockSide : 1, a = e.d.accel * 0.6 * dt; e.vx += -ny * side * a; e.vy += nx * side * a; } // pressed against it under drive: slide along it, the way already going
      // held against it and going nowhere: the other way round
      if (free && sp < 14 && e.thrust > 0.5) { e.rockStuck = (e.rockStuck || 0) + dt; if (e.rockStuck > 1.2) { e.rockStuck = 0; if (e.detRock === k) e.detSide = -e.detSide; e.rockSide = -(e.rockSide || 1); e.vx += -ny * -e.rockSide * 30; e.vy += nx * -e.rockSide * 30; } } else e.rockStuck = 0;
      seen = true; continue;
    }
    if (sp < 40 || !free) continue;
    const ux = e.vx / sp, uy = e.vy / sp, along = px * ux + py * uy; if (along <= 0 || along > reach) continue;
    const lat = py * ux - px * uy; if (Math.abs(lat) >= rr) continue; // the rock's distance off the track, to the left of it
    const side = e.detRock === k ? e.detSide : e.rockSide || (e.rockSide = lat > 0 ? -1 : 1), a = e.d.accel * ROCKS.push * (1 - Math.abs(lat) / rr * 0.6) * clamp(1.3 - along / reach, 0.3, 1) * dt;
    e.vx += -uy * side * a; e.vy += ux * side * a; seen = true;
  }
  if (!seen) e.rockSide = 0;
}
// The nearest rock big enough to hide this hull, within `near`; null if there is none.
function coverRock(e, near) {
  const rocks = ROCKS_NOW; if (!rocks || !rocks.length) return null; const hr = hullR(e); let best = null, bd = near;
  for (const k of rocks) { if (k.r < hr * 0.9) continue; const d = Math.hypot(k.x - e.x, k.y - e.y) - k.r; if (d < bd) { bd = d; best = k; } }
  return best;
}
// Where a hull sits to have rock k between it and (fx, fy).
function coverPoint(e, k, fx, fy) { const a = Math.atan2(k.y - fy, k.x - fx), d = k.r + hullR(e) + ROCKS.cover.behind; return { x: k.x + Math.cos(a) * d, y: k.y + Math.sin(a) * d }; }
// An armed NPC with its shield beaten down and its hull going gets behind a rock for a few seconds, if one is near (not a capital: nothing hides one).
function takeCover(S, e, tgt) {
  const C = ROCKS.cover, ai = e.ai;
  if (!e.shieldMax || e.shield > 0 || e.hull > e.hullMax * C.hull || S.t < (ai.coverCd || 0) || SHIPS[e.type].len > C.maxLen || e.drone || e.titan || e.boss) return;
  ai.coverCd = S.t + C.cd; const k = coverRock(e, C.near); if (!k) return;
  ai.mv = 'cover'; ai.rock = k; ai.mvT = C.hold[0] + Math.random() * (C.hold[1] - C.hold[0]); setIntent(S, e, 'take-cover');
  S.fx.push({ type: 'rockcover', e, rock: k.id, x: k.x, y: k.y, own: isMine(S, e) }); emg(S, 'npc-cover');
}
// The way round: if a rock lies on the straight line from this hull to (tx, ty), a point just past the rock's edge to steer at instead (null if the
// way is clear). The side is chosen once per rock (the shorter way round) and kept (e.detRock, e.detSide: +1 leaves the rock to starboard).
function rockDetour(e, tx, ty) {
  const len = SHIPS[e.type].len; if (len > ROCKS.maxLen) return null;
  const pad = len * 0.5 + ROCKS.skin + 26, dx = tx - e.x, dy = ty - e.y, L2 = dx * dx + dy * dy; if (L2 < 1) return null;
  let best = null, bt = 1;
  for (const k of ROCKS_NOW) {
    const rr = k.r + pad, fx = e.x - k.x, fy = e.y - k.y, c = fx * fx + fy * fy - rr * rr;
    if ((tx - k.x) ** 2 + (ty - k.y) ** 2 < rr * rr) continue; // the mark is at the rock itself (a place in its lee): fly at it
    if (c <= 0) { if (fx * dx + fy * dy < 0) { best = k; bt = 0; } continue; } // already at its surface, with the mark on the far side
    const b = fx * dx + fy * dy, disc = b * b - L2 * c; if (b >= 0 || disc <= 0) continue;
    const t = (-b - Math.sqrt(disc)) / L2; if (t > 0 && t < bt) { bt = t; best = k; }
  }
  if (!best) { e.detRock = null; return null; }
  const k = best, cx = k.x - e.x, cy = k.y - e.y, d = Math.hypot(cx, cy) || 1, rr = k.r + pad;
  if (e.detRock !== k) { e.detRock = k; e.detSide = cx * dy - cy * dx >= 0 ? 1 : -1; }
  const phi = Math.atan2(cy, cx);
  if (d <= rr * 1.02) { const a = phi + e.detSide * (Math.PI / 2 + 0.25); return { x: e.x + Math.cos(a) * 240, y: e.y + Math.sin(a) * 240 }; } // at the surface: along it, edging out
  const th = Math.asin(Math.min(1, rr / d)), a = phi + e.detSide * (th + 0.06), run = Math.sqrt(Math.max(0, d * d - rr * rr)) + 120;
  return { x: e.x + Math.cos(a) * run, y: e.y + Math.sin(a) * run };
}
// Anything that came to be inside a rock without flying there (it arrived, or was launched, or is being held where it lies) is put at its surface.
function rockSweep(S) {
  for (const e of S.ents) {
    if (e.dead) continue; const len = SHIPS[e.type].len; if (len > ROCKS.maxLen) continue;
    for (const k of ROCKS_NOW) { const dx = e.x - k.x, dy = e.y - k.y, rr = k.r + len * 0.5 + ROCKS.skin, d2 = dx * dx + dy * dy; if (d2 >= rr * rr) continue; const d = Math.sqrt(d2) || 1; e.x = k.x + dx / d * rr; e.y = k.y + dy / d * rr; }
  }
}
