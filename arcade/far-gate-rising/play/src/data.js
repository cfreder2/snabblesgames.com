// Far Gate Rising — static game data.
// Everything a designer would tune lives here; sim.js only reads it.

export const JUMP_FUEL = 100;      // fuel units per hyperjump (EV: one "jump" = 100 units)
export const SYSTEM_RADIUS = 3400; // distance from the star to the jump points

// ---- governments ---------------------------------------------------------
// Seven nations, one to a people (docs/STORY_V2.md section 1), the pirates (outlaws of every people, no nation) and the
// independents (unaligned ports of every people). THE ONE TABLE OF NAMES: the interface, the writer and the story read it.
// `people` is the nation's own people (a key of PEOPLES / SPECIES); `adj` is the word for its ships and ports ("a Kessin wing");
// `seat` is what its capital is called. The first five rows keep their old order (the renderer takes the first five colours).
export const GOVS = {
  fed:    { name: 'Meridian Federation', short: 'Federation', adj: 'Federation', color: '#5aa7ff', lawful: true,  people: 'human',  seat: 'trade capital' },
  reb:    { name: 'Free Colonies',       short: 'Colonies',   adj: 'Colonial',   color: '#6ee08a', lawful: true,  people: 'lizard', seat: 'first farm' },
  aur:    { name: 'Aurelian Empire',     short: 'Aurelian',   adj: 'Aurelian',   color: '#ffb347', lawful: true,  people: 'avian',  seat: 'court aerie' },
  pir:    { name: 'Outer Rim Pirates',   short: 'Pirates',    adj: 'Rim',        color: '#ff5a5a', lawful: false, people: null,     seat: 'haven' },
  none:   { name: 'Independent',         short: 'Independent',adj: 'independent',color: '#b9c2d6', lawful: true,  people: null,     seat: 'free port' },
  kes:    { name: 'Kessin Concord',      short: 'Concord',    adj: 'Kessin',     color: '#b58cff', lawful: true,  people: 'insect', seat: 'first hive' },
  ool:    { name: 'Oolan Tide',          short: 'Tide',       adj: 'Oolan',      color: '#4fe0d8', lawful: true,  people: 'jelly',  seat: 'guild-hall' },
  rha:    { name: 'Rhask Ranges',        short: 'Ranges',     adj: 'Rhask',      color: '#ff7ad1', lawful: true,  people: 'raptor', seat: 'great nest' },
  tol:    { name: 'Tolm Holds',          short: 'Holds',      adj: 'Tolm',       color: '#d9d36a', lawful: true,  people: 'crust',  seat: 'deep yard' },
};
// The seven nations: they hold territory, keep patrols and keep a record on you. (The first three are the old three, in the old order.)
export const LAW_GOVS = ['fed', 'reb', 'aur', 'kes', 'ool', 'rha', 'tol'];
// Every row a standing list shows, in order: the seven nations, the independents, the pirates.
export const GOV_ORDER = [...LAW_GOVS, 'none', 'pir'];
// The seven peoples. `name` is what they call themselves, `nation` the nation that is theirs (standing with a people follows its
// individuals: help a Tolm merchant under any flag and the Holds hear of it).
export const PEOPLES = {
  human:  { name: 'humans',     adj: 'human',  nation: 'fed' },
  avian:  { name: 'the Sirren', adj: 'Sirren', nation: 'aur' },
  lizard: { name: 'the Mesket', adj: 'Mesket', nation: 'reb' },
  insect: { name: 'the Kessin', adj: 'Kessin', nation: 'kes' },
  jelly:  { name: 'the Oolan',  adj: 'Oolan',  nation: 'ool' },
  raptor: { name: 'the Rhask',  adj: 'Rhask',  nation: 'rha' },
  crust:  { name: 'the Tolm',   adj: 'Tolm',   nation: 'tol' },
};
// What each nation's ground, ports and patrols are like. Read by src/galaxy.js (the nation pass) and src/sim.js ("seven nations").
//  types    weights for the kind of world in its space (capType: its capital's own world); pop, danger: its worlds against the average
//  prices   commodity price multipliers at its ports (below 1: it makes the stuff and sells it cheap; above: it pays well for it)
//  yard     the least tech its capital's shipyard stocks (the Court sells the prestige hulls: the only yard sure to have a Leviathan)
//  deal     money back (below 1) or a surcharge (above 1) on what is bought there: all, bay (bay fittings and bay refits), hull { id }, outfit { id }
//  any      (humans) sells other nations' restricted gear to anybody, at this surcharge
//  customs  how hard the pad and the patrols look for contraband (times WORLD.customs / WORLD.scan); closeWanted: ports shut to the Wanted, not only to outlaws
//  bribe    what a closed port's pad costs to bribe, against WORLD.bribePort (0: cannot be bought)
//  rank     standing discounts and job bonuses count this many times over there; haggle false: the price is the price
//  patience job pay grows this much per jump of the contract (to patienceMax), and a rush job is never cut for lateness
//  patrol   its patrols fly as a group sized as ONE ship: n ships, the lead `lead` times a member, `split` as SPECIES_DOCTRINE.raptor.split; screen: the hull the others fly
//  backup   a losing squadron calls another in (the old Federation habit)
//  tribute  extra defence waves when one of its people's worlds is asked for tribute
//  traffic  what its merchants fly: [hauler, freighter, courier] shares (the rest liners; the old mix is 0.45 / 0.22 / 0.18)
//  desc / sells / patrols: the same in plain words, for the player (act.nations); note is the developer's line
export const NATION = {
  fed: { traffic: [0.4, 0.22, 0.18], desc: "Human trade capitals: busy terran worlds and stations where everything is for sale.", sells: "Anything, other nations' restricted gear included, at a markup of a twentieth (a quarter on the restricted gear). Its officials can be bribed cheaply.", patrols: "Single cutters, wardens and frigates that call for backup when a fight turns.",
         types: { terran: 4, ocean: 2, desert: 1, ice: 1, station: 3 }, capType: 'terran', pop: 1.2, danger: 0, prices: { lux: 1.1, equip: 1.05, food: 1.05 }, yard: 4,
         deal: { all: 1.05 }, any: 1.25, customs: 1, bribe: 0.5, backup: true,
         note: 'trade capitals: sells anything, at a markup; its officials take bribes' },
  reb: { traffic: [0.5, 0.32, 0.1], desc: "Mesket farm worlds, warm and dry, held by families that do not sell land.", sells: "Food and water cheap; machinery is dear there. Lax customs.", patrols: "Armed civilian hulls, militia more than navy. A Mesket world fights an extra wave before it pays tribute.",
         types: { desert: 4, terran: 4, volcanic: 1, ocean: 1 }, capType: 'terran', pop: 0.9, danger: 0.03, prices: { food: 0.7, water: 0.85, equip: 1.14, indust: 1.08 }, yard: 4,
         deal: {}, customs: 0.8, bribe: 1, tribute: 1,
         note: 'warm farm worlds: food is cheap, machinery is dear; a Mesket world does not yield land' },
  aur: { traffic: [0.25, 0.12, 0.33], desc: "Sirren aerie cities over gas giants and ice peaks, ruled from the Court.", sells: "The Court's yard is the one place sure to sell a Leviathan and the best gear. Rank counts double: discounts and job bonuses for standing are twice as large.", patrols: "Wasps that go for the biggest ship, and dreadnoughts.",
         types: { gas: 3, ice: 2, terran: 2, ocean: 1 }, capType: 'gas', pop: 1, danger: 0, prices: { lux: 1.18, metal: 1.08, food: 1.05 }, yard: 6,
         deal: {}, rank: 2, customs: 1.1, bribe: 1.5,
         note: 'aerie cities: the Court\'s yard sells the prestige hulls, and rank counts double' },
  kes: { traffic: [0.3, 0.45, 0.15], desc: "Kessin hives: crowded stations and burrowed rock, everything on a roster.", sells: "Industrial goods and electronics cheap, at exact prices: no haggling, no standing discounts, no bribes. Strict customs, and its ports close to a Wanted captain.", patrols: "Wings of three in formation, a gunboat or cruiser behind two small fighters, that do not break and call for backup.",
         types: { station: 4, barren: 3, desert: 2, terran: 1 }, capType: 'barren', pop: 1.6, danger: -0.03, prices: { indust: 0.8, elec: 0.9, food: 1.15 }, yard: 5,
         deal: {}, rank: 0, haggle: false, customs: 1.6, closeWanted: true, bribe: 0, backup: true, patrol: { n: 3, lead: 2.2, split: 0.42, screen: 'kes_worker', w: 0.5 },
         note: 'dense regulated hives: strict customs, exact prices, no haggling, no bribes; shut to the Wanted' },
  ool: { traffic: [0.35, 0.15, 0.1], desc: "Oolan guild-halls on ocean and gas worlds, with flooded floors and no hurry.", sells: "Water and medicine cheap. Jobs pay more the longer the contract (a twentieth a jump, up to a quarter), a late rush job is never cut, and nobody haggles.", patrols: "Couriers and shockers that drift, shock whatever crowds them and do not chase.",
         types: { ocean: 5, gas: 3, ice: 1 }, capType: 'ocean', pop: 1, danger: 0.03, prices: { water: 0.7, med: 0.86, metal: 1.14, lux: 1.05 }, yard: 4,
         deal: {}, haggle: false, patience: 0.05, patienceMax: 0.25, customs: 0.7, bribe: 1,
         note: 'ocean and gas worlds, flooded guild-halls: pays for patience (the longer the contract the better the price), never cuts a late fee, never haggles' },
  rha: { traffic: [0.4, 0.1, 0.42], desc: "Rhask hunting ranges: thinly settled worlds, a little wilder than most.", sells: "Fast hulls (Kestrel, Falcon) a tenth off, engines, missiles and boarding gear an eighth off, small arms cheap. Customs hardly look.", patrols: "Packs of three, darts early and pack hunters later, that run down anything that flees.",
         types: { desert: 3, terran: 3, ice: 2, volcanic: 1 }, capType: 'terran', pop: 0.6, danger: 0.07, prices: { arms: 0.8, food: 1.18, med: 1.1 }, yard: 5,
         deal: { hull: { kestrel: 0.9, falcon: 0.9 }, outfit: { thrust1: 0.88, turn1: 0.88, afterburn: 0.88, missile: 0.88, marines: 0.88, boarding: 0.88, scoop: 0.88 } }, customs: 0.5, bribe: 1,
         patrol: { n: 3, lead: 1.25, split: 0.85 },
         note: 'hunting ranges, thinly settled: fast hulls and hunters\' gear cheap; patrols are packs' },
  tol: { traffic: [0.55, 0.33, 0.07], desc: "Tolm reefs and salvage yards on barren rock.", sells: "Bay fittings and bay refits 15% off, salvaged; metal and equipment cheap. Nobody looks in the hold.", patrols: "Armed salvage boats and claws: slow, armoured, and drawn to wrecks.",
         types: { barren: 5, volcanic: 2, ice: 1, station: 2 }, capType: 'barren', pop: 0.7, danger: 0.08, prices: { metal: 0.72, equip: 0.86, food: 1.15, lux: 0.92 }, yard: 5,
         deal: { bay: 0.85 }, customs: 0.4, bribe: 1,
         note: 'barren reefs and salvage yards: salvaged bay fittings cheap; nobody looks in the hold' },
};
// The great stations (art/sprites/bigstation_<kind>_<n>.png, art/bigstations.json: the renderer reads sizes and docks from the json). src/galaxy.js (stationPass) puts
// one on a port record as `pl.big` (the sprite key), `pl.diameter` (world units) and `pl.bigKind`; it is a dockable port like any station.
//  capital: the keys a nation's capital system draws from (by seed); label: the word in the port's name; pop / tech / ship: what the kind of station is (a yard sells
//  hulls, an exchange has the deepest market, a refinery sells reactor fuel cheap); yards / refineries: how many more a galaxy has away from the capitals;
//  what a station gives that a planet does not: repair (dock time for repairs), jobs (more on the board), hangar (berths while it is the home port), move (the fee to move home there).
//  Each kind may set its own repair / jobs (else the defaults below) and `deal`: money back on a kind of purchase made there (hull, refit, bay = bay fittings and bay levels,
//  outfit = any other fitting), the same shape as NATION.deal and on top of it; `perk` is the player's line for it (act.portTerms(S).station, act.stationInfo(key)).
export const STATIONS = {
  capital: { fed: ['bigstation_fed_0', 'bigstation_fed_1'], reb: ['bigstation_reb_0', 'bigstation_reb_1'], aur: ['bigstation_aur_0', 'bigstation_aur_1'], kes: ['bigstation_hive_0'], tol: ['bigstation_crab_0'], ool: ['bigstation_none_0'], rha: ['bigstation_yard_0'] },
  haven: ['bigstation_pir_0', 'bigstation_pir_1'], yard: 'bigstation_yard_0', refinery: 'bigstation_none_1', nest: 'bigstation_nest_0', relay: 'bigstation_relay_0',
  kinds: {
    bigstation_fed_0: { label: 'Naval Yard', kind: 'naval yard', diameter: 1100, ship: true, repair: 0.4, jobs: 2, deal: { refit: 0.9, outfit: 0.95 }, perk: 'Navy docks: repairs in two fifths of the time, refits a tenth off, fittings a twentieth off' }, bigstation_fed_1: { label: 'Customs Ring', kind: 'customs ring', diameter: 900, repair: 0.75, jobs: 4, perk: 'The customs ring posts the longest cargo board in the Federation' },
    bigstation_reb_0: { label: 'Agri-Hub', kind: 'agri-hub', diameter: 850, prices: { food: 0.6 }, repair: 0.75, jobs: 3, perk: 'Food sold at farm prices; a long board of farm work' }, bigstation_reb_1: { label: 'Market Wheel', kind: 'market wheel', diameter: 900, pop: 1.5, repair: 0.75, jobs: 4, perk: 'Everyone trades at the wheel: a long job board' },
    bigstation_aur_0: { label: 'Court Station', kind: 'court-station', diameter: 1000, ship: true, repair: 0.5, jobs: 2, deal: { hull: 0.95, refit: 0.95 }, perk: 'The Court yard: hulls and refits a twentieth off, repairs in half the time' }, bigstation_aur_1: { label: 'Temple Station', kind: 'temple-station', diameter: 1000, repair: 0.6, jobs: 3, perk: 'Pilgrims and couriers: a long board, quick repairs' },
    bigstation_none_0: { label: 'Exchange', kind: 'guild exchange', diameter: 900, pop: 2.5, repair: 0.75, jobs: 5, perk: 'The guild exchange: the longest job board in the Reach' }, bigstation_none_1: { label: 'Refinery', kind: 'refinery and fuel depot', diameter: 1000, prices: { fuelc: 0.6 }, ship: false, repair: 0.6, jobs: 2, perk: 'Reactor fuel at refinery prices; quick repairs' },
    bigstation_pir_0: { label: 'Hulks', kind: 'haven of lashed hulks', diameter: 1000, repair: 0.6, jobs: 3, deal: { outfit: 0.92 }, perk: 'Hulks lashed together: fittings sold cheap, no questions' }, bigstation_pir_1: { label: 'Wreck', kind: 'haven in a broken capital ship', diameter: 1100, repair: 0.5, jobs: 3, deal: { bay: 0.9 }, perk: 'A dead capital ship\'s docks: repairs in half the time, bay work a tenth off' },
    bigstation_yard_0: { label: 'Shipyard', kind: 'commercial shipyard', diameter: 1400, ship: true, repair: 0.35, jobs: 2, deal: { hull: 0.93, refit: 0.85, bay: 0.9 }, perk: 'A commercial shipyard: repairs in a third of the time, hulls 7% off, refits 15% off, bay work a tenth off' }, bigstation_hive_0: { label: 'Hive', kind: 'hive-station', diameter: 1000, pop: 1.5, repair: 0.5, jobs: 4, perk: 'The hive keeps a long, exact roster of work; repairs in half the time' },
    bigstation_nest_0: { label: 'Nest', kind: 'nest-station', diameter: 900 }, bigstation_crab_0: { label: 'Reef', kind: 'salvage reef', diameter: 1000, ship: true, repair: 0.4, jobs: 2, deal: { bay: 0.9 }, perk: 'The reef strips and refits anything: repairs in two fifths of the time, bay work a tenth off' },
    bigstation_relay_0: { label: 'Light', kind: 'jump-point lighthouse', diameter: 500 },
  },
  yards: 2, refineries: 2, size: 170,
  repair: 0.5, jobs: 2, hangar: 1, move: 0.5,
};
// Relations between nations in a galaxy (S.gal.relations[a][b] = 'allied' | 'wary' | 'war', drawn per galaxy in src/galaxy.js). `allied`: [pair, chance];
// wars: how many pairs are at war in a quiet galaxy ([lo, hi]) and how many more in one with the `war` trait (there the Federation and the Colonies always are);
// `weight`: how readily a nation ends up in a war (the Tide underwrites everybody and fights nobody; the Empire hates everyone).
export const RELATIONS = {
  allied: [[['fed', 'kes'], 1], [['reb', 'rha'], 0.7], [['ool', 'tol'], 0.3]],
  wars: [1, 2], warTrait: 2,
  weight: { fed: 1, reb: 1, aur: 2, kes: 0.7, ool: 0, rha: 1.3, tol: 1 },
  raidWary: 0.2,            // a wary neighbour raids this often against one at war
  allyKill: 0.3,            // killing a nation's warship costs this share of WORLD.repKillLaw with each of its allies
  kin: 0.25,                // standing with a people for what is done to or for one of them under another flag, as a share of what the flag itself feels
  kinHelp: 1,               // ... and for helping one (a thanks hail, fuel, a rescue): this many points
};
// Standing with a government runs -100..100. `min` is the lowest standing that earns the name.
export const LEGAL = [
  { min: -100, id: 'outlaw',   name: 'Outlaw',   desc: 'Ports refuse you; patrols shoot on sight' },
  { min: -60,  id: 'wanted',   name: 'Wanted',   desc: 'Landing fees; patrols stop you for fines' },
  { min: -25,  id: 'suspect',  name: 'Suspect',  desc: 'Watched, and searched more often' },
  { min: -5,   id: 'neutral',  name: 'Neutral',  desc: 'Nobody knows your name' },
  { min: 10,   id: 'known',    name: 'Known',    desc: 'The first government contracts open' },
  { min: 25,   id: 'trusted',  name: 'Trusted',  desc: 'Better prices and pay; patrols come to your aid' },
  { min: 50,   id: 'honoured', name: 'Honoured', desc: 'Restricted gear; larger discounts' },
  { min: 75,   id: 'champion', name: 'Champion', desc: 'The best terms a government gives' },
];
export const LEGAL_PIR = [
  { min: -100, id: 'marked',    name: 'Marked',    desc: 'Every pirate crew wants your head' },
  { min: -60,  id: 'prey',      name: 'Prey',      desc: 'Pirates attack on sight' },
  { min: 20,   id: 'tolerated', name: 'Tolerated', desc: 'Pirates leave you alone; havens deal fairly' },
  { min: 50,   id: 'brethren',  name: 'Brethren',  desc: 'One of their own: haven discounts' },
];

// ---- commodities ---------------------------------------------------------
export const COMMODITIES = [
  { id: 'food',    name: 'Food',            base: 50,  tons: 1 },
  { id: 'indust',  name: 'Industrial Goods', base: 100, tons: 1 },
  { id: 'med',     name: 'Medical Supplies', base: 180, tons: 1 },
  { id: 'lux',     name: 'Luxury Goods',     base: 315, tons: 1 },
  { id: 'metal',   name: 'Metal',            base: 135, tons: 1 },
  { id: 'equip',   name: 'Equipment',        base: 235, tons: 1 },
  // added with the living-galaxy pass. `spread` narrows how far a port's price strays from base, so
  // the old six stay the big earners; `illegal` lists the governments that treat it as contraband.
  { id: 'water',   name: 'Purified Water',   base: 36,  tons: 1, spread: 0.6 },
  { id: 'fuelc',   name: 'Reactor Fuel',     base: 165, tons: 1, spread: 0.6 },
  { id: 'elec',    name: 'Electronics',      base: 420, tons: 1, spread: 0.55 },
  { id: 'arms',    name: 'Small Arms',       base: 520, tons: 1, spread: 0.9, illegal: ['fed', 'reb', 'kes'] },
  { id: 'stims',   name: 'Dreamleaf',        base: 840, tons: 1, spread: 0.95, illegal: ['fed', 'reb', 'aur', 'kes', 'ool', 'rha'] },
  { id: 'relics',  name: 'Aurelian Relics',  base: 1250,tons: 1, spread: 0.9, illegal: ['aur', 'kes'] },
];
export const COMM = Object.fromEntries(COMMODITIES.map(c => [c.id, c]));

// ---- ships ---------------------------------------------------------------
// space = tons free for outfits.  speed in world-units/s.  Weapons are outfits.
// `art` is the sprite key; `len` is on-screen length in world units.
export const SHIPS = {
  wren:     { name: 'Wren Shuttle',        cost: 0,       space: 38,  cargo: 8,   hull: 80,   shield: 40,  speed: 230, accel: 160, turn: 3.2, fuel: 400,  len: 70,  guns: 2, turrets: 1, role: 'player' },
  kestrel:  { name: 'Kestrel Courier',     cost: 14000,   space: 60,  cargo: 14,  hull: 120,  shield: 70,  speed: 300, accel: 210, turn: 3.6, fuel: 500,  len: 82,  guns: 3, turrets: 2, role: 'player' },
  mule:     { name: 'Mule Freighter',      cost: 52000,   space: 110, cargo: 56,  hull: 260,  shield: 90,  speed: 200, accel: 110, turn: 2.2, fuel: 700,  len: 120, guns: 2, turrets: 4, role: 'player' },
  falcon:   { name: 'Falcon Corvette',     cost: 135000,  space: 120, cargo: 50,  hull: 380,  shield: 220, speed: 330, accel: 260, turn: 3.8, fuel: 600,  len: 100, guns: 4, turrets: 4, role: 'player' },
  sentinel: { name: 'Sentinel Frigate',    cost: 480000,  space: 210, cargo: 90,  hull: 900,  shield: 520, speed: 280, accel: 190, turn: 2.6, fuel: 800,  len: 150, guns: 5, turrets: 8, role: 'player' },
  bulwark:  { name: 'Bulwark Hauler',      cost: 780000,  space: 300, cargo: 340, hull: 1200, shield: 450, speed: 210, accel: 120, turn: 1.8, fuel: 1200, len: 190, guns: 4, turrets: 6, role: 'player' },
  aegis:    { name: 'Aegis Cruiser',       cost: 3300000, rankCost: 2800000, space: 420, cargo: 300,  hull: 2600, shield: 1500,speed: 260, accel: 170, turn: 2.2, fuel: 1400, len: 220, guns: 7, turrets: 9, role: 'player' },
  leviathan:{ name: 'Leviathan Dreadnought',cost: 13000000,space: 700, cargo: 640, hull: 7000, shield: 4200,speed: 220, accel: 130, turn: 1.5, fuel: 2200, len: 320, guns: 10, turrets: 10,role: 'player' },
  // hostile & NPC hulls (role says who uses them; `bounty` is what a kill pays in galaxy 1)
  skiff:    { name: 'Raider Skiff',        cost: 9000,    space: 30,  cargo: 4,   hull: 55,   shield: 8,   speed: 290, accel: 220, turn: 3.4, fuel: 300,  len: 62,  guns: 2, turrets: 1, role: 'pirate', tier: 1, bounty: 1500 },
  marauder: { name: 'Marauder',            cost: 60000,   space: 80,  cargo: 14,  hull: 240,  shield: 120, speed: 280, accel: 200, turn: 3.0, fuel: 300,  len: 96,  guns: 3, turrets: 4, role: 'pirate', tier: 2, bounty: 5000 },
  corsair:  { name: 'Corsair',             cost: 280000,  space: 150, cargo: 30,  hull: 700,  shield: 380, speed: 300, accel: 210, turn: 2.8, fuel: 300,  len: 128, guns: 4, turrets: 5, role: 'pirate', tier: 3, bounty: 22000 },
  reaver:   { name: 'Reaver Warship',      cost: 1400000, space: 280, cargo: 40,  hull: 2200, shield: 1100,speed: 250, accel: 160, turn: 2.2, fuel: 300,  len: 180, guns: 6, turrets: 6, role: 'pirate', tier: 4, bounty: 42000 },
  warlord:  { name: 'Warlord Dreadnought', cost: 6000000, space: 500, cargo: 80,  hull: 6000, shield: 3000,speed: 210, accel: 120, turn: 1.4, fuel: 300,  len: 280, guns: 9, turrets: 10, role: 'pirate', tier: 5, bounty: 200000 },
  cutter:   { name: 'Federation Cutter',   cost: 40000,   space: 70,  cargo: 10,  hull: 220,  shield: 160, speed: 300, accel: 220, turn: 3.2, fuel: 300,  len: 90,  guns: 3, turrets: 4, role: 'fed' },
  warden:   { name: 'Federation Warden',   cost: 600000,  space: 220, cargo: 20,  hull: 1100, shield: 700, speed: 270, accel: 180, turn: 2.4, fuel: 300,  len: 160, guns: 5, turrets: 4, role: 'fed' },
  hauler:   { name: 'Merchant Hauler',     cost: 50000,   space: 40,  cargo: 40,  hull: 150,  shield: 40,  speed: 190, accel: 100, turn: 2.0, fuel: 300,  len: 110, guns: 0, turrets: 3, role: 'trader' },
  wasp:     { name: 'Aurelian Swift',      cost: 160000,  space: 100, cargo: 10,  hull: 340,  shield: 280, speed: 340, accel: 270, turn: 4.0, fuel: 300,  len: 92,  guns: 3, turrets: 1, role: 'aur' },
  // the living galaxy: more traffic, heavier warships, and a raider that preys on traders
  freighter:{ name: 'Bulk Freighter',      cost: 180000,  space: 60,  cargo: 160, hull: 420,  shield: 120, speed: 170, accel: 90,  turn: 1.6, fuel: 300,  len: 170, guns: 1, turrets: 5, role: 'trader' },
  liner:    { name: 'Star Liner',          cost: 320000,  space: 60,  cargo: 30,  hull: 300,  shield: 220, speed: 240, accel: 130, turn: 1.9, fuel: 300,  len: 180, guns: 0, turrets: 3, role: 'trader' },
  courier:  { name: 'Fast Courier',        cost: 30000,   space: 30,  cargo: 6,   hull: 90,   shield: 60,  speed: 380, accel: 300, turn: 4.0, fuel: 300,  len: 70,  guns: 1, turrets: 1, role: 'trader' },
  frigate:  { name: 'Federation Frigate',  cost: 2400000, space: 380, cargo: 30,  hull: 2400, shield: 1500,speed: 240, accel: 150, turn: 2.0, fuel: 300,  len: 200, guns: 6, turrets: 6, role: 'fed' },
  dreadnought:{ name: 'Aurelian Matriarch', cost: 9000000, space: 600, cargo: 40, hull: 6500, shield: 4500, speed: 200, accel: 110, turn: 1.3, fuel: 300, len: 300, guns: 9, turrets: 8, role: 'aur' },
  raider:   { name: 'Rim Raider',          cost: 120000,  space: 90,  cargo: 24,  hull: 380,  shield: 200, speed: 330, accel: 250, turn: 3.2, fuel: 300,  len: 104, guns: 3, turrets: 5, role: 'raider', bounty: 9000 },
  // round eight: sixteen pirate classes (type id p_<class>, sprite ship_p_<class>; `turrets` is the mount count the art supports). They are flown at the strength of the old five
  // hulls' tiers (spawnPirate sizes a crew, then cuts whichever hull it flies to that strength), so these figures set a ship's SHAPE: how much of it is hull, shield, speed and gun.
  // (len is the art's: a Tolm claw is wider than long, a Sirren tug's is its wingspan. art/hardpoints.json has named points for effects: ring, drop, bays, tow, emitters: fx carry `point`.)
  // role 'pclass' keeps them out of PIRATE_SHIPS (the five-step ladder the sizing and the bounty board are built on). What each is for is in PIRATE_CLASS.
  p_gnat:       { name: 'Gnat Swarm Fighter',   cost: 4000,    space: 12,  cargo: 0,   hull: 30,   shield: 5,    speed: 360, accel: 300, turn: 4.6, fuel: 300, len: 24,  guns: 1, turrets: 1,  role: 'pclass', tier: 1, bounty: 600 },
  p_dart:       { name: 'Dart Interceptor',     cost: 15000,   space: 30,  cargo: 2,   hull: 60,   shield: 30,   speed: 400, accel: 320, turn: 4.4, fuel: 300, len: 72,  guns: 2, turrets: 1,  role: 'pclass', tier: 1, bounty: 1800 },
  p_gunboat:    { name: 'Gunboat',              cost: 70000,   space: 80,  cargo: 8,   hull: 300,  shield: 100,  speed: 250, accel: 170, turn: 2.8, fuel: 300, len: 84,  guns: 2, turrets: 2,  role: 'pclass', tier: 2, bounty: 5500 },
  p_boarder:    { name: 'Boarding Cutter',      cost: 80000,   space: 80,  cargo: 20,  hull: 280,  shield: 140,  speed: 320, accel: 240, turn: 3.2, fuel: 300, len: 100,  guns: 2, turrets: 2,  role: 'pclass', tier: 2, bounty: 6000 },
  p_missileboat:{ name: 'Missile Boat',         cost: 220000,  space: 120, cargo: 10,  hull: 320,  shield: 200,  speed: 260, accel: 180, turn: 2.6, fuel: 300, len: 110, guns: 2, turrets: 4,  role: 'pclass', tier: 3, bounty: 16000 },
  p_minelayer:  { name: 'Minelayer',            cost: 200000,  space: 120, cargo: 30,  hull: 360,  shield: 220,  speed: 270, accel: 180, turn: 2.4, fuel: 300, len: 120, guns: 1, turrets: 3,  role: 'pclass', tier: 3, bounty: 15000 },
  p_bomber:     { name: 'Torpedo Bomber',       cost: 180000,  space: 90,  cargo: 4,   hull: 220,  shield: 120,  speed: 330, accel: 250, turn: 3.4, fuel: 300, len: 90,  guns: 1, turrets: 2,  role: 'pclass', tier: 3, bounty: 14000 },
  p_jammer:     { name: 'Jammer',               cost: 260000,  space: 110, cargo: 6,   hull: 260,  shield: 320,  speed: 290, accel: 200, turn: 2.8, fuel: 300, len: 110, guns: 1, turrets: 3,  role: 'pclass', tier: 3, bounty: 20000 },
  p_carrier:    { name: 'Drone Carrier',        cost: 1500000, space: 300, cargo: 40,  hull: 1800, shield: 900,  speed: 200, accel: 110, turn: 1.6, fuel: 300, len: 190, guns: 2, turrets: 6,  role: 'pclass', tier: 4, bounty: 48000 },
  p_hauler:     { name: 'Plunder Hauler',       cost: 320000,  space: 160, cargo: 200, hull: 1100, shield: 300,  speed: 190, accel: 100, turn: 1.7, fuel: 300, len: 150, guns: 1, turrets: 4,  role: 'pclass', tier: 3, bounty: 24000 },
  p_cruiser:    { name: 'Line Cruiser',         cost: 1600000, space: 320, cargo: 40,  hull: 2400, shield: 1200, speed: 240, accel: 150, turn: 2.0, fuel: 300, len: 220, guns: 5, turrets: 8,  role: 'pclass', tier: 4, bounty: 45000 },
  p_tyrant:     { name: 'Tyrant Dreadnought',   cost: 7000000, space: 560, cargo: 90,  hull: 6500, shield: 3200, speed: 200, accel: 110, turn: 1.3, fuel: 300, len: 340, guns: 6, turrets: 12, role: 'pclass', tier: 5, bounty: 220000 },
  p_rhask:      { name: 'Rhask Pack Hunter',    cost: 260000,  space: 110, cargo: 8,   hull: 420,  shield: 160,  speed: 350, accel: 270, turn: 3.6, fuel: 300, len: 100,  guns: 3, turrets: 3,  role: 'pclass', tier: 3, bounty: 20000 },
  p_tolm:       { name: 'Tolm Salvage Claw',    cost: 300000,  space: 150, cargo: 80,  hull: 900,  shield: 200,  speed: 230, accel: 150, turn: 2.2, fuel: 300, len: 130, guns: 2, turrets: 4,  role: 'pclass', tier: 3, bounty: 22000 },
  p_sirren:     { name: 'Sirren Nest-Tug',      cost: 300000,  space: 120, cargo: 20,  hull: 500,  shield: 320,  speed: 310, accel: 230, turn: 3.4, fuel: 300, len: 115, guns: 2, turrets: 3,  role: 'pclass', tier: 3, bounty: 22000 },
  // round twelve: each nation's line of four (light, line, heavy, capital: FLEETS.lines) and the seven titans (TITANS). role is the nation (the titans' 'titan').
  // Every class is built to its people: Mesket hulls stone-heavy with little shield, Oolan ones all field, Tolm ones all plate, Rhask ones fast, Sirren ones turret-only.
  fed_bastion:    { name: 'Federation Bastion',   cost: 9500000, space: 640, cargo: 40,  hull: 7600,  shield: 5000, speed: 190, accel: 100, turn: 1.2, fuel: 300, len: 330, guns: 8, turrets: 12, role: 'fed' },
  aur_lancer:     { name: 'Aurelian Lancer',      cost: 420000,  space: 140, cargo: 10,  hull: 800,   shield: 900,  speed: 320, accel: 250, turn: 3.4, fuel: 300, len: 140, guns: 0, turrets: 5,  role: 'aur' },
  aur_falconer:   { name: 'Aurelian Shrike',      cost: 2200000, space: 360, cargo: 60,  hull: 1900,  shield: 2000, speed: 270, accel: 190, turn: 2.4, fuel: 300, len: 210, guns: 0, turrets: 8,  role: 'aur' },
  reb_basker:     { name: 'Colonial Basker',      cost: 45000,   space: 70,  cargo: 10,  hull: 260,   shield: 80,   speed: 280, accel: 200, turn: 3.0, fuel: 300, len: 86,  guns: 3, turrets: 2,  role: 'reb' },
  reb_stillwater: { name: 'Colonial Stillwater',  cost: 560000,  space: 200, cargo: 20,  hull: 1150,  shield: 350,  speed: 250, accel: 170, turn: 2.4, fuel: 300, len: 150, guns: 4, turrets: 3,  role: 'reb' },
  reb_coldstone:  { name: 'Colonial Coldstone',   cost: 2300000, space: 380, cargo: 30,  hull: 2700,  shield: 800,  speed: 220, accel: 140, turn: 2.0, fuel: 300, len: 210, guns: 6, turrets: 5,  role: 'reb' },
  reb_sunwarden:  { name: 'Colonial Sunwarden',   cost: 9000000, space: 620, cargo: 40,  hull: 9000,  shield: 2600, speed: 170, accel: 90,  turn: 1.1, fuel: 300, len: 330, guns: 8, turrets: 8,  role: 'reb' },
  kes_worker:     { name: 'Kessin Worker',        cost: 9000,    space: 24,  cargo: 2,   hull: 140,   shield: 70,   speed: 340, accel: 300, turn: 4.2, fuel: 300, len: 56,  guns: 1, turrets: 1,  role: 'kes' },
  kes_soldier:    { name: 'Kessin Soldier',       cost: 480000,  space: 160, cargo: 10,  hull: 850,   shield: 550,  speed: 260, accel: 190, turn: 2.8, fuel: 300, len: 124, guns: 3, turrets: 3,  role: 'kes' },
  kes_warden:     { name: 'Kessin Broodtender',   cost: 2000000, space: 360, cargo: 30,  hull: 2000,  shield: 1400, speed: 230, accel: 150, turn: 2.2, fuel: 300, len: 200, guns: 4, turrets: 6,  role: 'kes' },
  kes_queenguard: { name: 'Kessin Queenguard',    cost: 8500000, space: 600, cargo: 40,  hull: 6800,  shield: 4200, speed: 190, accel: 100, turn: 1.3, fuel: 300, len: 310, guns: 6, turrets: 10, role: 'kes' },
  ool_drifter:    { name: 'Oolan Drifter',        cost: 60000,   space: 60,  cargo: 6,   hull: 110,   shield: 280,  speed: 270, accel: 200, turn: 3.0, fuel: 300, len: 84,  guns: 1, turrets: 2,  role: 'ool' },
  ool_lantern:    { name: 'Oolan Lantern',        cost: 520000,  space: 160, cargo: 10,  hull: 420,   shield: 950,  speed: 250, accel: 180, turn: 2.6, fuel: 300, len: 132, guns: 1, turrets: 3,  role: 'ool' },
  ool_manowar:    { name: "Oolan Man-o'-War",     cost: 2100000, space: 340, cargo: 20,  hull: 1000,  shield: 2300, speed: 220, accel: 150, turn: 2.0, fuel: 300, len: 210, guns: 2, turrets: 5,  role: 'ool' },
  ool_siphon:     { name: 'Oolan Siphon',         cost: 8000000, space: 560, cargo: 30,  hull: 3200,  shield: 8000, speed: 170, accel: 100, turn: 1.2, fuel: 300, len: 300, guns: 3, turrets: 8,  role: 'ool' },
  rha_runner:     { name: 'Rhask Courser',        cost: 30000,   space: 40,  cargo: 4,   hull: 120,   shield: 60,   speed: 400, accel: 330, turn: 4.4, fuel: 300, len: 72,  guns: 2, turrets: 1,  role: 'rha' },
  rha_stalker:    { name: 'Rhask Stalker',        cost: 400000,  space: 140, cargo: 8,   hull: 760,   shield: 360,  speed: 360, accel: 280, turn: 3.6, fuel: 300, len: 122, guns: 4, turrets: 3,  role: 'rha' },
  rha_rendfang:   { name: 'Rhask Rendfang',       cost: 1900000, space: 320, cargo: 20,  hull: 1750,  shield: 850,  speed: 330, accel: 240, turn: 3.0, fuel: 300, len: 172, guns: 5, turrets: 4,  role: 'rha' },
  rha_alpha:      { name: 'Rhask Pack-Lead',      cost: 8000000, space: 560, cargo: 30,  hull: 6000,  shield: 2600, speed: 280, accel: 190, turn: 2.0, fuel: 300, len: 270, guns: 8, turrets: 8,  role: 'rha' },
  tol_scuttler:   { name: 'Tolm Scuttler',        cost: 50000,   space: 70,  cargo: 30,  hull: 340,   shield: 60,   speed: 240, accel: 170, turn: 2.8, fuel: 300, len: 76,  guns: 2, turrets: 2,  role: 'tol' },
  tol_pincer:     { name: 'Tolm Pincer',          cost: 520000,  space: 200, cargo: 60,  hull: 1350,  shield: 260,  speed: 220, accel: 150, turn: 2.2, fuel: 300, len: 132, guns: 2, turrets: 4,  role: 'tol' },
  tol_hammershell:{ name: 'Tolm Hammershell',     cost: 2300000, space: 400, cargo: 120, hull: 3100,  shield: 600,  speed: 190, accel: 120, turn: 1.8, fuel: 300, len: 190, guns: 4, turrets: 6,  role: 'tol' },
  tol_reefholder: { name: 'Tolm Reefholder',      cost: 9000000, space: 700, cargo: 300, hull: 11000, shield: 1800, speed: 150, accel: 80,  turn: 1.0, fuel: 300, len: 320, guns: 6, turrets: 10, role: 'tol' },
  // the titans: one of each nation, unique. Their figures here are the art's and the sprite's; what they fight with is TITANS (their guns are hardpoints, not outfits).
  titan_fed:      { name: 'Federation Sovereign', cost: 60000000, space: 0, cargo: 0, hull: 80000,  shield: 45000, speed: 120, accel: 40, turn: 0.25, fuel: 300, len: 1100, guns: 0, turrets: 0, role: 'titan' },
  titan_aur:      { name: 'Aurelian Aerie Ark',   cost: 60000000, space: 0, cargo: 0, hull: 55000,  shield: 60000, speed: 140, accel: 45, turn: 0.3,  fuel: 300, len: 900,  guns: 0, turrets: 0, role: 'titan' },
  titan_reb:      { name: 'Colonial Long Sleeper', cost: 60000000, space: 0, cargo: 0, hull: 120000, shield: 15000, speed: 70, accel: 25, turn: 0.18, fuel: 300, len: 1000, guns: 0, turrets: 0, role: 'titan' },
  titan_kes:      { name: 'Kessin Hive Ship',     cost: 60000000, space: 0, cargo: 0, hull: 75000,  shield: 45000, speed: 100, accel: 35, turn: 0.22, fuel: 300, len: 1000, guns: 0, turrets: 0, role: 'titan' },
  titan_ool:      { name: 'Oolan Bloom',          cost: 60000000, space: 0, cargo: 0, hull: 35000,  shield: 95000, speed: 80,  accel: 30, turn: 0.2,  fuel: 300, len: 1200, guns: 0, turrets: 0, role: 'titan' },
  titan_rha:      { name: 'Rhask Packmother',     cost: 60000000, space: 0, cargo: 0, hull: 70000,  shield: 35000, speed: 150, accel: 50, turn: 0.3,  fuel: 300, len: 800,  guns: 0, turrets: 0, role: 'titan' },
  titan_tol:      { name: 'Tolm Shell-Fortress',  cost: 60000000, space: 0, cargo: 0, hull: 130000, shield: 20000, speed: 75,  accel: 25, turn: 0.18, fuel: 300, len: 950,  guns: 0, turrets: 0, role: 'titan' },
  p_oolan:      { name: 'Oolan Shocker',        cost: 300000,  space: 110, cargo: 10,  hull: 300,  shield: 600,  speed: 270, accel: 200, turn: 3.0, fuel: 300, len: 105, guns: 1, turrets: 3,  role: 'pclass', tier: 3, bounty: 22000 },
};
// The pirate classes: e.cls is the id, e.clsName the short name for a target panel. `tiers` = the strengths it is flown at (1 skiff .. 5 warlord); `bounty` multiplies what a ship of its strength pays;
// `power` trims a class flown at a given paper strength to the same real danger as the old hull of that strength (measured: a dart or a bomber at equal paper strength beat us several times as often); `tell` is what a watcher can learn to read (and what to do about it). Crews are composed from these in COMBAT.crews.
// (round nine: `power` is now fitted, not set by eye: `CLS=<class> node tests/fights.mjs curve 40 hunter falcon,sentinel,aegis` stages one ship of the class at exact paper ratios; power = the ratio
// at which it is even over the old hulls' 1.08. Measured: gnat 0.69, dart 0.68, gunboat 0.88, boarder 0.93, missile boat 0.80, minelayer 0.88, bomber 0.97, jammer 0.51, carrier 0.94, hauler 0.97, cruiser 0.82,
// tyrant 1.0, Rhask hunter 0.85, Tolm claw 1.0, Sirren tug 0.69, Oolan shocker 0.58. Four are set short of the fit: the bomber 0.8 (its torpedo does more to a real flagship in a real fight than to the
// staged one), the jammer 0.6 and the shocker 0.65 (so large a cut would make them paper), the tyrant and the claw 0.95. Every class is harder on an Aegis than on a Falcon (0.5 to 0.85 against 0.7 to 1.4).)
export const PIRATE_CLASS = {
  skiff: { name: 'Skiff', tiers: [1, 1], bounty: 1, tell: 'A small raider: comes straight in.' }, marauder: { name: 'Marauder', tiers: [2, 2], bounty: 1, tell: 'Circles and trades fire.' }, corsair: { name: 'Corsair', tiers: [3, 3], bounty: 1, tell: 'Circles and trades fire, harder.' },
  reaver: { name: 'Reaver', tiers: [4, 4], bounty: 1, tell: 'Holds the range with missiles.' }, warlord: { name: 'Warlord', tiers: [5, 5], bounty: 1, tell: 'A dreadnought: bears in, then turns broadside.' }, raider: { name: 'Raider', tiers: [2, 3], bounty: 1, tell: 'After merchants, not you: takes the cargo and runs.' },
  p_gnat:        { name: 'Gnat',         tiers: [1, 3], power: 0.69, bounty: 0.5, tell: 'Tiny and many, four to eight together. Each dies to a touch: flak, drones or an EMP clear them.' },
  p_dart:        { name: 'Dart',         tiers: [1, 3], power: 0.68, bounty: 0.9, tell: 'Fast passes and away again. Thin: it dies when it is caught.' },
  p_gunboat:     { name: 'Gunboat',      tiers: [2, 3], power: 0.88, bounty: 1,   tell: 'Stubby, two heavy cannon, circles close. Slow: stay out of its reach or out-turn it.' },
  p_boarder:     { name: 'Boarder',      tiers: [2, 4], power: 0.93, bounty: 1.1, tell: 'Hangs back until your shield is down and your hull is half gone, then comes alongside to grapple. Kill it before it leaves and you get the credits back.' },
  p_missileboat: { name: 'Missile boat', tiers: [3, 4], power: 0.8, bounty: 1.1, tell: 'Stands off and launches seekers in salvoes. Flak answers it; so does closing fast.' },
  p_minelayer:   { name: 'Minelayer',    tiers: [3, 4], power: 0.88, bounty: 1,   tell: 'Backs away dropping mines and wants you to follow through them. Go round, sweep with flak, or go fast.' },
  p_bomber:      { name: 'Bomber',       tiers: [3, 4], power: 0.8, bounty: 1.1, tell: 'A torpedo run, then it pulls away. The torpedo is slow: shoot it down, or shoot the bomber on the way in.' },
  p_jammer:      { name: 'Jammer',       tiers: [3, 5], power: 0.6, bounty: 1.3, tell: 'Stays behind the others, holds your hyperdrive and strips your shields with an EMP. Kill it first.' },
  p_carrier:     { name: 'Carrier',      tiers: [4, 5], power: 0.94, bounty: 1.2, tell: 'Stays back and launches drones. The drones die with it.' },
  p_hauler:      { name: 'Hauler',       tiers: [3, 4], power: 0.97, bounty: 0.9, tell: 'Slow, tough, and full of other people\'s cargo: it spills when she dies. She runs when hurt.' },
  p_cruiser:     { name: 'Cruiser',      tiers: [4, 5], power: 0.82, bounty: 1,   tell: 'A line ship with many turrets: bears in, then turns broadside. Its stern is the weak place.' },
  p_tyrant:      { name: 'Tyrant',       tiers: [5, 5], power: 0.95, bounty: 1.2, tell: 'A warlord\'s dreadnought, never alone. Deal with what it brought, then the stern.' },
  p_rhask:       { name: 'Rhask hunter', tiers: [2, 5], power: 0.82, bounty: 1,   tell: 'A pack of three to six with a lead: they flank wide, all fire on one ship, and run down anything that flees.' },
  p_tolm:        { name: 'Tolm claw',    tiers: [2, 5], power: 0.95, bounty: 1,   tell: 'Slow and armoured, goes for wrecks and the wounded. If it beats you it cuts fittings and plate off the ship.' },
  p_sirren:      { name: 'Sirren tug',   tiers: [2, 5], power: 0.72, bounty: 1,   tell: 'Goes for the biggest ship, disables it and tows the hulk to a nest. A ship in tow can be cut loose.' },
  p_oolan:       { name: 'Oolan shocker', tiers: [2, 5], power: 0.65, bounty: 1,  tell: 'Arcs knock out engines, guns or shields, worst up close. Fight it from range; with its field down it is fragile.' },
};
// (one name for a class everywhere: the hull's own; the short form is kept as `short`)
for (const k of Object.keys(PIRATE_CLASS)) if (k.startsWith('p_') && SHIPS[k]) { PIRATE_CLASS[k].short = PIRATE_CLASS[k].name; PIRATE_CLASS[k].name = SHIPS[k].name; }
// What the ships nobody buys are armed with (pirate fits are in sim.js, sized against the player).
export const NPC_LOADOUT = {
  hauler: ['turret_blaster_1'], liner: ['turret_blaster_1', 'turret_flak_1'], freighter: ['blaster', 'turret_blaster_1', 'turret_blaster_1'], courier: ['blaster', 'turret_blaster_1'],
  cutter: ['heavyblast', 'blaster', 'turret_blaster_1', 'turret_heavy_1'], warden: ['heavyblast', 'heavyblast', 'blaster', 'shield1', 'turret_heavy_1', 'turret_heavy_1', 'turret_flak_1'],
  frigate: ['ion', 'ion', 'heavyblast', 'shield2', 'turret_heavy_2', 'turret_ion_1', 'turret_flak_2', 'turret_missile_1'],
  wasp: ['heavyblast', 'blaster', 'turret_ion_1'],
  dreadnought: ['plasma', 'beam', 'ion', 'ion', 'shield3', 'armor2', 'turret_plasma_1', 'turret_plasma_1', 'turret_beam_1', 'turret_ion_2', 'turret_flak_2', 'turret_missile_2'],
  kestrel: ['heavyblast', 'blaster', 'turret_blaster_1', 'turret_blaster_1'], falcon: ['heavyblast', 'heavyblast', 'blaster', 'shield1', 'turret_heavy_1', 'turret_blaster_1', 'turret_flak_1'],
  sentinel: ['ion', 'heavyblast', 'heavyblast', 'shield2', 'turret_heavy_2', 'turret_ion_1', 'turret_flak_1', 'turret_missile_1'],
  aegis: ['plasma', 'ion', 'ion', 'shield3', 'turret_ion_2', 'turret_heavy_2', 'turret_beam_1', 'turret_flak_2', 'turret_missile_2'], mule: ['blaster', 'turret_blaster_1'], wren: ['blaster', 'turret_blaster_1'],
  raider: ['heavyblast', 'heavyblast', 'blaster', 'shield1', 'turret_heavy_1', 'turret_blaster_1', 'turret_blaster_1'],
  skiff: ['blaster', 'turret_blaster_1'], marauder: ['heavyblast', 'blaster', 'shield1', 'turret_blaster_1', 'turret_blaster_1', 'turret_blaster_1'],
  corsair: ['heavyblast', 'heavyblast', 'blaster', 'shield1', 'turret_heavy_1', 'turret_heavy_1', 'turret_blaster_1', 'turret_blaster_1', 'turret_blaster_1'],
  reaver: ['ion', 'heavyblast', 'heavyblast', 'missile', 'shield2', 'turret_heavy_1', 'turret_heavy_1', 'turret_blaster_1', 'turret_blaster_1', 'turret_blaster_1', 'turret_missile_1'],
  warlord: ['plasma', 'plasma', 'beam', 'beam', 'missile', 'missile', 'ion', 'shield3', 'armor3', 'turret_plasma_1', 'turret_plasma_1', 'turret_ion_1', 'turret_ion_1', 'turret_heavy_2', 'turret_heavy_2', 'turret_flak_1', 'turret_missile_1', 'turret_heavy_1'],
  p_gnat: ['blaster'], p_dart: ['blaster', 'blaster', 'turret_blaster_1'], p_gunboat: ['heavyblast', 'heavyblast', 'turret_heavy_1', 'turret_blaster_1'], p_boarder: ['heavyblast', 'blaster', 'boarding', 'turret_blaster_1', 'turret_flak_1'],
  p_missileboat: ['missile', 'missile', 'turret_missile_1', 'turret_missile_1', 'turret_blaster_1', 'turret_blaster_1'], p_minelayer: ['blaster', 'shield1', 'turret_blaster_1', 'turret_blaster_1', 'turret_flak_1'],
  p_bomber: ['blaster', 'turret_torpedo_1', 'turret_blaster_1'], p_jammer: ['blaster', 'shield2', 'turret_ion_1', 'turret_ion_1', 'turret_flak_1'],
  p_carrier: ['heavyblast', 'heavyblast', 'shield2', 'turret_flak_1', 'turret_flak_1', 'turret_heavy_1', 'turret_heavy_1', 'turret_blaster_1', 'turret_blaster_1'], p_hauler: ['heavyblast', 'armor2', 'turret_heavy_1', 'turret_heavy_1', 'turret_blaster_1', 'turret_flak_1'],
  p_cruiser: ['ion', 'heavyblast', 'heavyblast', 'heavyblast', 'missile', 'shield2', 'turret_heavy_2', 'turret_heavy_2', 'turret_heavy_1', 'turret_heavy_1', 'turret_ion_1', 'turret_blaster_1', 'turret_flak_1', 'turret_missile_1'],
  p_tyrant: ['plasma', 'plasma', 'beam', 'beam', 'missile', 'ion', 'shield3', 'armor3', 'turret_plasma_1', 'turret_plasma_1', 'turret_ion_1', 'turret_ion_1', 'turret_heavy_2', 'turret_heavy_2', 'turret_heavy_2', 'turret_flak_1', 'turret_flak_1', 'turret_missile_1', 'turret_torpedo_1', 'turret_heavy_1'],
  p_rhask: ['heavyblast', 'heavyblast', 'blaster', 'turret_heavy_1', 'turret_blaster_1', 'turret_blaster_1'], p_tolm: ['heavyblast', 'heavyblast', 'armor2', 'turret_heavy_1', 'turret_heavy_1', 'turret_flak_1', 'turret_blaster_1'],
  p_sirren: ['heavyblast', 'blaster', 'shield1', 'turret_ion_1', 'turret_ion_1', 'turret_blaster_1'], p_oolan: ['ion', 'shield2', 'turret_ion_1', 'turret_ion_1', 'turret_beam_1'],
  // round twelve: the nation lines (Sirren hulls carry no fixed guns: turrets only)
  fed_bastion: ['plasma', 'plasma', 'ion', 'ion', 'missile', 'missile', 'shield3', 'armor2', 'turret_plasma_1', 'turret_plasma_1', 'turret_heavy_2', 'turret_heavy_2', 'turret_ion_2', 'turret_ion_2', 'turret_flak_2', 'turret_flak_2', 'turret_missile_2', 'turret_missile_2', 'turret_torpedo_1', 'turret_beam_1'],
  aur_lancer: ['shield1', 'turret_ion_2', 'turret_ion_1', 'turret_beam_1', 'turret_heavy_1', 'turret_heavy_1'],
  aur_falconer: ['shield2', 'turret_ion_2', 'turret_ion_2', 'turret_beam_1', 'turret_beam_1', 'turret_heavy_2', 'turret_missile_1', 'turret_flak_1', 'turret_heavy_1'],
  reb_basker: ['heavyblast', 'blaster', 'armor1', 'turret_heavy_1', 'turret_blaster_1'], reb_stillwater: ['heavyblast', 'heavyblast', 'ion', 'turret_heavy_2', 'turret_heavy_1', 'turret_flak_1'],
  reb_coldstone: ['plasma', 'heavyblast', 'heavyblast', 'ion', 'armor2', 'turret_heavy_2', 'turret_heavy_2', 'turret_ion_1', 'turret_flak_1', 'turret_missile_1'],
  reb_sunwarden: ['plasma', 'plasma', 'plasma', 'beam', 'heavyblast', 'heavyblast', 'armor3', 'turret_plasma_1', 'turret_plasma_1', 'turret_heavy_2', 'turret_heavy_2', 'turret_ion_2', 'turret_flak_2', 'turret_missile_2', 'turret_torpedo_1'],
  kes_worker: ['blaster', 'turret_blaster_1'], kes_soldier: ['heavyblast', 'heavyblast', 'blaster', 'turret_heavy_2', 'turret_heavy_1', 'turret_flak_1'],
  kes_warden: ['ion', 'heavyblast', 'heavyblast', 'shield2', 'turret_heavy_2', 'turret_heavy_2', 'turret_flak_1', 'turret_flak_1', 'turret_missile_1', 'turret_heavy_1'],
  kes_queenguard: ['plasma', 'ion', 'ion', 'heavyblast', 'heavyblast', 'shield3', 'turret_plasma_1', 'turret_heavy_2', 'turret_heavy_2', 'turret_flak_2', 'turret_flak_2', 'turret_flak_1', 'turret_ion_2', 'turret_missile_2', 'turret_missile_1', 'turret_heavy_1'],
  ool_drifter: ['ion', 'turret_ion_1', 'turret_blaster_1'], ool_lantern: ['ion', 'shield1', 'turret_ion_2', 'turret_ion_1', 'turret_beam_1'],
  ool_manowar: ['ion', 'ion', 'shield2', 'turret_ion_2', 'turret_ion_2', 'turret_beam_1', 'turret_beam_1', 'turret_flak_1'],
  ool_siphon: ['ion', 'ion', 'beam', 'shield3', 'turret_ion_2', 'turret_ion_2', 'turret_ion_2', 'turret_beam_1', 'turret_beam_1', 'turret_beam_1', 'turret_flak_2', 'turret_flak_1'],
  rha_runner: ['heavyblast', 'turret_blaster_1'], rha_stalker: ['heavyblast', 'heavyblast', 'blaster', 'missile', 'turret_heavy_2', 'turret_heavy_1', 'turret_blaster_1'],
  rha_rendfang: ['plasma', 'heavyblast', 'heavyblast', 'missile', 'ion', 'shield1', 'turret_heavy_2', 'turret_heavy_2', 'turret_heavy_1', 'turret_missile_1'],
  rha_alpha: ['plasma', 'plasma', 'heavyblast', 'heavyblast', 'heavyblast', 'missile', 'missile', 'shield2', 'armor2', 'turret_heavy_2', 'turret_heavy_2', 'turret_heavy_2', 'turret_ion_2', 'turret_missile_2', 'turret_missile_2', 'turret_flak_2', 'turret_heavy_1'],
  tol_scuttler: ['heavyblast', 'armor1', 'turret_heavy_1', 'turret_flak_1'], tol_pincer: ['heavyblast', 'heavyblast', 'armor2', 'turret_heavy_2', 'turret_heavy_1', 'turret_flak_1', 'turret_heavy_1'],
  tol_hammershell: ['heavyblast', 'heavyblast', 'plasma', 'armor2', 'turret_heavy_2', 'turret_heavy_2', 'turret_heavy_1', 'turret_flak_1', 'turret_flak_1', 'turret_missile_1'],
  tol_reefholder: ['plasma', 'plasma', 'heavyblast', 'heavyblast', 'armor3', 'armor2', 'turret_plasma_1', 'turret_plasma_1', 'turret_heavy_2', 'turret_heavy_2', 'turret_heavy_2', 'turret_flak_2', 'turret_flak_2', 'turret_missile_2', 'turret_torpedo_1', 'turret_heavy_1'],
  titan_fed: [], titan_aur: [], titan_reb: [], titan_kes: [], titan_ool: [], titan_rha: [], titan_tol: [],
};
// Each power's warships, light to heavy. The Free Colonies fly armed civilian hulls.
// (round twelve: every nation flies its own line, FLEETS.lines without the capital, which keeps its own station: docs/FLEETS.md)
export const GOV_FLEET = {
  fed: ['cutter', 'warden', 'frigate'], reb: ['reb_basker', 'reb_stillwater', 'reb_coldstone'], aur: ['wasp', 'aur_lancer', 'aur_falconer'],
  none: ['kestrel', 'falcon', 'sentinel'], pir: ['skiff', 'marauder', 'corsair'],
  kes: ['kes_worker', 'kes_soldier', 'kes_warden'], ool: ['ool_drifter', 'ool_lantern', 'ool_manowar'], rha: ['rha_runner', 'rha_stalker', 'rha_rendfang'], tol: ['tol_scuttler', 'tol_pincer', 'tol_hammershell'],
};
// ---- round twelve: nation fleets (docs/FLEETS.md). lines: each nation's four classes, light to capital (sprite art/sprites/ship_<key>.png).
//  classes: the four words. FLEET_CLASS[key] = { gov, cls, i, short, tell }: what a watcher can learn about one (the class list a panel shows).
//  heavyDanger: in a system at least this rough a patrol flies the next class up at a greener crew (the same strength); heavyMin: only if the crew would be at least this share of the hull's own.
//  capital: a capital is flown at its own strength (capK times its paper, the galaxy's scale on top), never sized to the captain. on: chance one is on station when we arrive
//  in its nation's capital (home), in a border system while at war (war), in any other system of its own (any); cd seconds between two in one system; hailCd between two greetings.
//  dreadOdds: a capital (or a titan) that is hostile and against which our odds (fightOdds) are under this is dread: Teller runs from it (e.dread, the danger encounter).
//  action: a raid between nations at war is a fleet action this share of the time: both sides bring a line squadron (comp), a heavy each once the flagship's paper
//  strength is past heavyAt, and past capAt one side brings its capital capShare of the time. frac: what each side's squadron is sized to, of the flagship.
//  people: what each nation's own line does in a fight (sim.js fleetDoc; numbers below): volley (fed), tow (aur), cold (reb), hive (kes), field (ool), pack (rha), grapple (tol).
export const FLEETS = {
  classes: ['light', 'line', 'heavy', 'capital'],
  lines: {
    fed: ['cutter', 'warden', 'frigate', 'fed_bastion'], aur: ['wasp', 'aur_lancer', 'aur_falconer', 'dreadnought'], reb: ['reb_basker', 'reb_stillwater', 'reb_coldstone', 'reb_sunwarden'],
    kes: ['kes_worker', 'kes_soldier', 'kes_warden', 'kes_queenguard'], ool: ['ool_drifter', 'ool_lantern', 'ool_manowar', 'ool_siphon'], rha: ['rha_runner', 'rha_stalker', 'rha_rendfang', 'rha_alpha'],
    tol: ['tol_scuttler', 'tol_pincer', 'tol_hammershell', 'tol_reefholder'],
  },
  heavyDanger: 0.3, heavyMin: 0.75,
  capital: { capK: 0.8, on: { home: 0.12, war: 0.1, any: 0.015 }, cd: 1800, hailCd: 1200, bounty: 600000 },
  dreadOdds: 0.6,
  action: { share: 0.35, frac: 0.3, comp: [['line', 1.4], ['light', 0.8], ['light', 0.8]], heavyAt: 1200, capAt: 2600, capShare: 0.25, cd: 600 },
  // the people's ways, by nation. volley: every `every` s of a fight a Federation line fires together (rate x k for t s); tow: a Sirren heavy or capital pulls a ship it
  // has in reach (r) toward it for t s every `every` s and holds its drive; cold: a Mesket ship opens with first x damage for t s (the capital capFirst), and lies cold (holds fire
  // until in reach r) when it means us harm; hive: a Kessin heavy carries n drones, a capital launches waves of waveN every waveT s, `waves` times, each worth wavePower of it;
  // field: an Oolan capital's field reaches r and stuns (as a shock) everything hostile in it every `every` s, and drains drain of their shields; pack: a Rhask capital calls a pack of
  // n (the light and the line) worth power of it, once a fight, and its packs run down what runs; grapple: a Tolm heavy or capital closes and grapples a ship within r for t s,
  // tearing hit of its hull and shield, every `every` s (the flagship loses a fitting to a capital's grapple, once a fight).
  ways: {
    fed: { volley: { every: 10, t: 1.6, k: 1.7 } }, aur: { tow: { every: 16, t: 6, r: 1100, pull: 160 } }, reb: { cold: { first: 1.6, capFirst: 2.5, t: 4, r: 900 } },
    kes: { hive: { n: 6, waveN: 4, waveT: 20, waves: 4, wavePower: 0.06 } }, ool: { field: { every: 12, r: 900, drain: 0.25 } }, rha: { pack: { n: 4, power: 0.5 } },
    tol: { grapple: { every: 14, t: 3, r: 380, hit: 0.06 } },
  },
};
export const FLEET_CLASS = {};
{ const T = {
    cutter: ['Cutter', 'A light patrol in pairs: holds formation, calls a warden in when it turns.'], warden: ['Warden', 'The line: keeps station on its lead and fires on the call.'], frigate: ['Frigate', 'Stands off with missiles and ion; behind it the line closes.'],
    fed_bastion: ['Bastion', 'A Federation capital: its line fires together, every gun at once, every ten seconds. Break the line, then the stern.'],
    wasp: ['Swift', 'Fast, turrets only, goes for the biggest ship there is.'], aur_lancer: ['Lancer', 'Ion and beam turrets on a fast hull: disables, does not destroy.'],
    aur_falconer: ['Shrike', 'A Sirren tug-warship: takes a ship in reach on a line and drags it in. Kill it, or stay out of its reach.'], dreadnought: ['Matriarch', 'The Court\'s capital: turret batteries and a tow line for anything it beats.'],
    reb_basker: ['Basker', 'Lies cold near the star and opens with one hard pass.'], reb_stillwater: ['Stillwater', 'Waits without power until close, then strikes once, hard.'],
    reb_coldstone: ['Coldstone', 'Stone-heavy, little shield, a terrible first volley. Take it on full shields, far from the star.'], reb_sunwarden: ['Sunwarden', 'A Mesket capital: basks by the star and wakes with a volley that guts a cruiser.'],
    kes_worker: ['Worker', 'The screen: small, many, dies for the lead.'], kes_soldier: ['Soldier', 'Leads a wing of three that never breaks while it lives.'],
    kes_warden: ['Broodtender', 'Carries drones and lets them out when it closes.'], kes_queenguard: ['Queenguard', 'A Kessin capital: more drones every twenty seconds, and the wing does not break while it lives.'],
    ool_drifter: ['Drifter', 'Field and ion, drifts, shocks what crowds it.'], ool_lantern: ['Lantern', 'Arcs jump from it to ships nearby. Fight it from range.'],
    ool_manowar: ['Man-o\'-War', 'A long reach of arcs and a deep field; fragile once the field is down.'], ool_siphon: ['Siphon', 'An Oolan capital: its field stuns everything near it and drains their shields.'],
    rha_runner: ['Courser', 'A pack of three, fast, after anything that runs.'], rha_stalker: ['Stalker', 'Leads a pack: flanks wide, everyone on one ship.'],
    rha_rendfang: ['Rendfang', 'A heavy that keeps up with its pack.'], rha_alpha: ['Pack-Lead', 'A Rhask capital, fast for its size: calls a pack in when it engages, and runs down what flees.'],
    tol_scuttler: ['Scuttler', 'Armoured, slow, drawn to wrecks.'], tol_pincer: ['Pincer', 'Closes and cuts; backs down from a clearly bigger hull.'],
    tol_hammershell: ['Hammershell', 'Closes, grapples and tears plate. Stay fast and out of its reach.'], tol_reefholder: ['Reefholder', 'A Tolm capital: all plate. Its grapple cuts a fitting off whatever it holds.'],
  };
  for (const [gov, L] of Object.entries(FLEETS.lines)) L.forEach((k, i) => { FLEET_CLASS[k] = { gov, cls: FLEETS.classes[i], i, short: (T[k] || [k])[0], tell: (T[k] || [k, ''])[1] }; }); }
// ---- round twelve: the titans (docs/FLEETS.md). Seven unique ships, one to a nation, 2-4 Leviathans long. A titan comes into the galaxy now and then (every [lo, hi] s after the
//  last one left, none before `first`), tours its nation's territory for stay s (hop s in each system; nearK of the time its next system is the one nearest the captain), and goes.
//  It is hostile only to a captain its nation hates (hateRep and lower) or names an outlaw, at war with it (act.titanHostile, the story), or who fires on it; at loveRep and up it joins
//  her fights (at respectRep and up allyShare of the visits). Figures are galaxy one's (times the galaxy's scale): hull and shield, dps (paper, over hp hardpoints, range), speed.
//  oddsK: what its hull counts for in the captain's sums (it spreads its fire and lets a fleet break off: fightOdds); huntOdds: a bold captain hunts a hostile titan only at these odds or better.
//  launch: what it puts out once engaged (cls of its line, n a wave, every s, waves at most, power each of the titan's paper). sig: its people's signature (sim.js titanSig).
//  bounty: what killing it pays (times the galaxy's rich), rep: standing with its nation and with each nation at war with it; xp: rank XP (a single event is capped at RANK.capSecs).
export const TITANS = {
  first: 2700, every: [3600, 6000], stay: [1500, 2400], hop: [180, 300], nearK: 0.25, againT: 1200, regen: 0.0005, hopMend: 0.05,
  hpK: 1.5, dpsK: 0.8, // (tuning knobs on the figures in SHIPS and kinds: measured in tests/fleets.mjs)
  hateRep: -30, loveRep: 50, respectRep: 25, allyShare: 0.5, oddsK: 0.3, even: 2.9, // (round fourteen: even, the router's odds sum (oddsK) at which a staged fight is won half the time: a fitted Leviathan alone at 1.5-2.3 lost 9 of 9 against the Packmother, Sovereign and Bloom, at 3.0-3.5 won 4 of 6, at 4.2-4.8 won 6 of 6 (sim/r14/titan_even.txt). act.titans().odds and the fight's own odds are the sum / even, so 1 is an even fight; the router keeps the raw sum)
  huntOdds: 0.35, escortMax: 8,
  bounty: 5000000, rep: { own: -40, foe: 15, ally: -10 }, xp: 300,
  kinds: {
    sovereign:  { gov: 'fed', type: 'titan_fed', name: 'the Sovereign', dps: 220, hp: 14, range: 1500, launch: { cls: ['light', 'light', 'line'], n: 3, every: 40, waves: 3, power: 0.05 }, sig: { kind: 'barrage', every: 20, n: 10, k: 1.8 } },
    ark:        { gov: 'aur', type: 'titan_aur', name: 'the Aerie Ark', dps: 220, hp: 12, range: 1500, launch: { cls: ['light', 'line'], n: 2, every: 35, waves: 3, power: 0.05 }, sig: { kind: 'tow', every: 16, t: 6, r: 1500, pull: 180 } },
    sleeper:    { gov: 'reb', type: 'titan_reb', name: 'the Long Sleeper', dps: 160, hp: 8, range: 1400, launch: { cls: ['light', 'light'], n: 2, every: 45, waves: 2, power: 0.05 }, sig: { kind: 'strike', every: 28, amount: 1500, wakeR: 2200, wakeT: 6 } },
    hive:       { gov: 'kes', type: 'titan_kes', name: 'the Hive Ship', dps: 180, hp: 10, range: 1400, launch: { cls: ['light', 'light', 'line'], n: 3, every: 45, waves: 2, power: 0.04 }, sig: { kind: 'swarm', every: 18, n: 10, waves: 6, power: 0.05 } },
    bloom:      { gov: 'ool', type: 'titan_ool', name: 'the Bloom', dps: 140, hp: 8, range: 1500, launch: { cls: ['light', 'line'], n: 2, every: 45, waves: 2, power: 0.05 }, sig: { kind: 'pulse', every: 14, r: 1700, hit: 0.02 } },
    packmother: { gov: 'rha', type: 'titan_rha', name: 'the Packmother', dps: 200, hp: 10, range: 1400, launch: { cls: ['line', 'light', 'light', 'light'], n: 4, every: 30, waves: 4, power: 0.05 }, sig: { kind: 'pack', every: 30 } },
    shell:      { gov: 'tol', type: 'titan_tol', name: 'the Shell-Fortress', dps: 220, hp: 12, range: 1400, launch: { cls: ['light', 'line'], n: 2, every: 40, waves: 3, power: 0.05 }, sig: { kind: 'strip', every: 18, r: 900, hit: 0.04, salvage: 0.02 } },
  },
};
export const TITAN_OF = Object.fromEntries(Object.entries(TITANS.kinds).map(([k, T]) => [T.gov, k]));
export const PLAYER_SHIPS = Object.keys(SHIPS).filter(k => SHIPS[k].role === 'player');
export const PIRATE_SHIPS = Object.keys(SHIPS).filter(k => SHIPS[k].role === 'pirate')
  .sort((a, b) => SHIPS[a].tier - SHIPS[b].tier);

// ---- outfits -------------------------------------------------------------
// kind: 'weapon' | 'shield' | 'armor' | 'engine' | 'cargo' | 'fuel' | 'util'
// weapons: dmg per shot (shield+hull), reload s, range, speed (0 = beam), arc (rad)
//          turret = true  → tracks target regardless of facing
export const OUTFITS = {
  blaster:    { name: 'Pulse Blaster',      kind: 'weapon', cost: 3500,    mass: 5,  dmg: 9,   reload: 0.34, range: 650,  speed: 900, color: '#7fe3ff', shot: 'bolt' },
  heavyblast: { name: 'Heavy Blaster',      kind: 'weapon', cost: 18000,   mass: 10, dmg: 24,  reload: 0.40, range: 720,  speed: 900, color: '#ffe27a', shot: 'bolt' },
  ion:        { name: 'Ion Cannon',         kind: 'weapon', cost: 70000,   mass: 14, dmg: 18,  reload: 0.18, range: 700,  speed: 1100,color: '#c6a0ff', shot: 'bolt', shieldBonus: 1.6 },
  beam:       { name: 'Phase Beam',         kind: 'weapon', cost: 160000,  mass: 18, dmg: 14,  reload: 0.10, range: 560,  speed: 0,    color: '#6dffb0', shot: 'beam' },
  missile:    { name: 'Seeker Launcher',    kind: 'weapon', cost: 40000,   mass: 12, dmg: 90,  reload: 1.8,  range: 1100, speed: 520, color: '#ff9c4a', shot: 'missile', ammoMax: 12 },
  plasma:     { name: 'Plasma Lance',       kind: 'weapon', cost: 900000,  mass: 32, dmg: 120, reload: 0.55, range: 800,  speed: 1000,color: '#ff6ad5', shot: 'bolt' },
  nova:       { name: 'Nova Driver',        kind: 'weapon', cost: 6500000, mass: 60, dmg: 520, reload: 0.9,  range: 900,  speed: 1200,color: '#fff2b0', shot: 'bolt' },

  shield1:    { name: 'Shield Capacitor',   kind: 'shield', cost: 6000,    mass: 6,  shield: 60, max: 3 },
  shield2:    { name: 'Deflector Array',    kind: 'shield', cost: 45000,   mass: 12, shield: 240, max: 3 },
  shield3:    { name: 'Aegis Projector',    kind: 'shield', cost: 400000,  mass: 26, shield: 900, max: 2 },
  shield4:    { name: 'Bastion Matrix',     kind: 'shield', cost: 3000000, mass: 60, shield: 3600, max: 2 },
  armor1:     { name: 'Ablative Plating',   kind: 'armor',  cost: 5000,    mass: 8,  hull: 70, max: 4 },
  armor2:     { name: 'Ceramic Laminate',   kind: 'armor',  cost: 60000,   mass: 16, hull: 320, max: 4 },
  armor3:     { name: 'Neutronium Weave',   kind: 'armor',  cost: 600000,  mass: 34, hull: 1400, max: 3 },
  armor4:     { name: 'Singularity Plate',  kind: 'armor',  cost: 4000000, mass: 70, hull: 5400, max: 3 },
  regen:      { name: 'Shield Regenerator', kind: 'util',   cost: 90000,   mass: 10, regen: 0.6, max: 3, desc: '+60% shield recharge' },

  thrust1:    { name: 'Overdrive Thrusters',kind: 'engine', cost: 20000,   mass: 8,  speed: 0.12, accel: 0.15, max: 4 },
  turn1:      { name: 'Gimbal Stabilizers', kind: 'engine', cost: 16000,   mass: 5,  turn: 0.15, max: 3 },
  afterburn:  { name: 'Afterburner',        kind: 'util',   cost: 120000,  mass: 14, burst: 1, max: 1, desc: 'Burst speed when engaging or fleeing' },

  cargo1:     { name: 'Cargo Expansion',    kind: 'cargo',  cost: 8000,    mass: 6,  cargo: 6, max: 20 },
  tank1:      { name: 'Auxiliary Fuel Tank',kind: 'fuel',   cost: 12000,   mass: 5,  fuel: 100, max: 8 },
  scoop:      { name: 'Fuel Scoop',         kind: 'util',   cost: 35000,   mass: 6,  scoop: 1, max: 1, desc: 'Gather fuel from the star while cruising' },
  mapper:     { name: 'Deep Space Mapper',  kind: 'util',   cost: 150000,  mass: 6,  mapper: 1, max: 1, desc: 'Reveals neighbouring systems from afar' },
  pod:        { name: 'Escape Pod',         kind: 'util',   cost: 5000,    mass: 2,  pod: 1, max: 1, desc: 'Survive the loss of your ship' },
  autodoc:    { name: 'Autodoc Bay',        kind: 'util',   cost: 250000,  mass: 12, autodoc: 1, max: 1, desc: 'Armor repairs itself in flight' },
  bunks:      { name: 'Passenger Bunks',    kind: 'util',   cost: 30000,   mass: 5,  bunks: 4, max: 5, desc: '+4 passenger berths' },
  boarding:   { name: 'Boarding Pods',      kind: 'util',   cost: 60000,   mass: 6,  board: 1, max: 1, desc: 'Plunder disabled ships' },
  marines:    { name: 'Marine Detachment',  kind: 'util',   cost: 90000,   mass: 8,  marines: 1, max: 3, desc: 'Boarders who can capture a disabled ship (needs Boarding Pods)' },
  // restricted gear: sold only at the named government's ports, to captains of the standing in OUTFIT_GOV
  fedrail:    { name: 'Meridian Rail Battery', kind: 'weapon', cost: 260000, mass: 18, dmg: 34, reload: 0.2, range: 760, speed: 1300, color: '#9ad0ff', shot: 'bolt', max: 2 },
  rebhold:    { name: 'Colonial Blind Hold', kind: 'cargo',  cost: 30000,   mass: 6,  cargo: 10, conceal: 0.3, max: 3, desc: '+10 t, and hard for a customs scan to find' },
  aurlat:     { name: 'Aurelian Lattice',   kind: 'shield', cost: 320000,  mass: 14, shield: 620, max: 2 },
  // survey gear: every system entered yields survey data, sold at the next port. `scan` adds to the hull's 1.
  scan1:      { name: 'Survey Drones',      kind: 'util',   cost: 4000,    mass: 6,  scan: 1,   max: 2, desc: 'Survey yield +1' },
  scan2:      { name: 'Spectral Array',     kind: 'util',   cost: 40000,   mass: 12, scan: 18,  max: 2, desc: 'Survey yield +18' },
  scan3:      { name: 'Deep Field Observatory', kind: 'util', cost: 400000, mass: 26, scan: 95, max: 2, desc: 'Survey yield +95' },
  scan4:      { name: 'Rift Cartograph',    kind: 'util',   cost: 3500000, mass: 55, scan: 220, max: 2, desc: 'Survey yield +220' },
};

// ---- hardpoint bays --------------------------------------------------------
// Every hull has SHIPS[k].turrets bays: the visible, limited layer on top of internal outfits. A
// bay holds a turret (aims by itself through 360 degrees, at `trn` rad/s) or a module. Eight
// turret families and six module families, three marks each; the id is the sprite key.
// Bay outfits weigh nothing: the slot is the limit.
const MK = ['I', 'II', 'III'];
// With up to ten bays a hull, each fitting is worth less than when there were at most eight.
const ECON_BAY = { turret: 0.75 };
// Round ten (docs/PROGRESSION.md §2): the Armoury. One mark ladder for every family: Mk I / II / III cost x1 / x2.5 / x6.25 for damage x1 / x1.5 / x2.25,
// so each mark is 0.6 times as good per credit as the one before and the next family's Mk I beats the last one's Mk III. A family's `mount` is the
// smallest hull mount it fits (S Wren/Kestrel, M Mule/Falcon, H Sentinel/Bulwark, C Aegis/Leviathan); `needs` is the family whose Mk II opens it;
// `maker` is the nation whose standing opens its marks (Known: Mk II, Trusted: Mk III); `sig` marks a nation's signature (opened at Honoured or with its charter);
// `counters` are the pirate classes (PIRATE_CLASS ids) it answers. `dmg0` is the old figure: NPC loadouts keep it (derive and stepBays read it for npc ships).
export const MARK = { cost: [1, 2.5, 6.25], dmg: [1, 1.5, 2.25], old: [1, 1.5, 2.2] };
export const MOUNTS = ['S', 'M', 'H', 'C'];
const TURRET_FAM = {
  blaster: { name: 'Blaster Turret',  cost: 3000,    tech: 1, dmg: 8.2, dmg0: 8,   reload: 0.36, range: 620,  speed: 900,  trn: 4.5, color: '#8fe9ff', shot: 'bolt', desc: 'Cheap, quick to track',
    mount: 'S', line: 'kinetic', maker: 'fed', needs: null, counters: ['skiff', 'p_dart'] },
  heavy:   { name: 'Heavy Turret',    cost: 20000,   tech: 2, dmg: 26.4, dmg0: 22, reload: 0.44, range: 700,  speed: 900,  trn: 3.2, color: '#ffe89a', shot: 'bolt', desc: 'Hull-breaker',
    mount: 'M', line: 'kinetic', maker: 'fed', needs: 'blaster', counters: ['p_gunboat', 'marauder', 'p_hauler'] },
  flak:    { name: 'Flak Turret',     cost: 12000,   tech: 1, dmg: 5.2, dmg0: 9,   reload: 0.13, range: 480,  speed: 800,  trn: 6.0, color: '#ffd1f0', shot: 'bolt', pd: 1, small: 1.6, desc: 'Shoots down missiles; shreds small ships',
    mount: 'S', line: 'defence', maker: 'tol', needs: null, counters: ['p_bomber', 'p_missileboat', 'p_gnat', 'p_minelayer'] },
  missile: { name: 'Seeker Turret',   cost: 30000,   tech: 2, dmg: 101, dmg0: 85,  reload: 1.9,  range: 1100, speed: 520,  trn: 2.6, color: '#ffa860', shot: 'missile', ammoMax: 10, desc: 'Long-range homing bursts; reloads in port',
    mount: 'M', line: 'ordnance', maker: 'rha', needs: 'blaster', counters: ['p_minelayer', 'p_boarder'] },
  ion:     { name: 'Ion Turret',      cost: 25000,   tech: 2, dmg: 9.33, dmg0: 15, reload: 0.2,  range: 680,  speed: 1100, trn: 3.6, color: '#cfaeff', shot: 'bolt', shieldBonus: 1.8, desc: 'Strips shields',
    mount: 'M', line: 'energy', maker: 'ool', needs: 'blaster', counters: ['p_oolan', 'p_jammer', 'p_sirren'] },
  beam:    { name: 'Beam Turret',     cost: 70000,   tech: 3, dmg: 10, dmg0: 13,   reload: 0.1,  range: 540,  speed: 0,    trn: 3.0, color: '#7dffc0', shot: 'beam', desc: 'Instant hit, never misses',
    mount: 'M', line: 'energy', maker: 'aur', needs: 'ion', counters: ['p_dart', 'p_gnat', 'p_rhask'] },
  plasma:  { name: 'Plasma Turret',   cost: 150000,  tech: 4, dmg: 92, dmg0: 105,  reload: 0.6,  range: 780,  speed: 1000, trn: 2.2, color: '#ff7ade', shot: 'bolt', desc: 'Heavy capital gun',
    mount: 'H', line: 'kinetic', maker: 'kes', needs: 'heavy', counters: ['p_cruiser', 'p_tolm', 'corsair'] },
  nova:    { name: 'Nova Turret',     cost: 1200000, tech: 5, dmg: 380, dmg0: 470, reload: 0.95, range: 880,  speed: 1200, trn: 1.6, color: '#fff6c0', shot: 'bolt', desc: 'The heaviest gun there is',
    mount: 'C', line: 'kinetic', maker: 'aur', needs: 'plasma', counters: ['p_tyrant', 'warlord', 'reaver'] },
  // round eight. A torpedo is slow, turns badly and can be shot down by flak; it is for big ships (it will not launch at a hull under COMBAT.weapons.torp.minLen long).
  torpedo: { name: 'Torpedo Tube',    cost: 200000,  tech: 4, dmg: 1120, dmg0: 520, reload: 6,  range: 1500, speed: 250,  trn: 1.4, color: '#ff5a3c', shot: 'torpedo', ammoMax: 4, ammoStep: 2, fallback: 'missile', desc: 'Slow heavy torpedoes that break big ships; few shots, and flak can shoot them down; reloads in port',
    mount: 'H', line: 'ordnance', maker: 'tol', needs: 'missile', counters: ['p_carrier', 'p_cruiser', 'p_tyrant', 'p_hauler'] },
  // round ten: three nations' signatures that are turrets (sprites fall back to the family they grew from until the artist draws them)
  rail:    { name: 'Rail Turret',     cost: 60000,   tech: 3, dmg: 16, dmg0: 16,   reload: 0.2,  range: 900,  speed: 1300, trn: 3.4, color: '#9ad0ff', shot: 'bolt', fallback: 'heavy', desc: 'Federation rail: a fast slug that hits fast targets',
    mount: 'M', line: 'kinetic', maker: 'fed', sig: 'fed', needs: 'heavy', counters: ['p_dart', 'p_rhask', 'p_boarder'] },
  shock:   { name: 'Shock Emitter',   cost: 90000,   tech: 3, dmg: 13, dmg0: 13,   reload: 0.15, range: 380,  speed: 1400, trn: 4.0, color: '#7ff0ff', shot: 'bolt', shieldBonus: 2, shock: 1, fallback: 'ion', desc: 'Oolan arc: chains to ships near its target and can knock out their engines, guns or shields',
    mount: 'M', line: 'energy', maker: 'ool', sig: 'ool', needs: 'beam', counters: ['p_gnat', 'p_rhask', 'p_jammer'] },
  pack:    { name: 'Pack Seekers',    cost: 90000,   tech: 3, dmg: 42, dmg0: 42,   reload: 0.7,  range: 1000, speed: 560,  trn: 2.8, color: '#ffb070', shot: 'missile', ammoMax: 18, fallback: 'missile', desc: 'Rhask pack: small seekers in threes; flak has to stop every one',
    mount: 'M', line: 'ordnance', maker: 'rha', sig: 'rha', needs: 'missile', counters: ['p_minelayer', 'p_bomber', 'p_sirren'] },
};
const MODULE_FAM = {
  cargo:   { name: 'Storage Pod',   cost: [9000, 60000, 420000],    tech: [1, 3, 5], st: [{ cargo: 6 }, { cargo: 13 }, { cargo: 28 }], desc: m => `+${[6, 13, 28][m]} t of hold`, mount: 'S', line: 'support', maker: 'reb', needs: null, counters: [] },
  fuel:    { name: 'Fuel Pod',      cost: [8000, 45000, 240000],    tech: [1, 2, 4], st: [{ fuel: 100 }, { fuel: 200 }, { fuel: 400, scoop: 1 }], desc: m => `+${[1, 2, 4][m]} jump${m ? 's' : ''}${m === 2 ? ', with a scoop' : ''}`, mount: 'S', line: 'support', maker: 'ool', needs: null, counters: [] },
  boost:   { name: 'Turbo Bay',     cost: [22000, 150000, 900000],  tech: [2, 3, 5], st: [{ speed: 0.03, accel: 0.05 }, { speed: 0.05, accel: 0.08, burst: 1 }, { speed: 0.07, accel: 0.11, burst: 1 }], desc: m => `+${[3, 5, 7][m]}% speed${m ? ', afterburner' : ''}`, mount: 'S', line: 'support', maker: 'rha', needs: null, counters: [] },
  shield:  { name: 'Shield Bay',    cost: [12000, 120000, 1500000], tech: [1, 3, 5], st: [{ shield: 70, regen: 0.12 }, { shield: 340, regen: 0.24 }, { shield: 1600, regen: 0.36 }], desc: m => `+${[70, 340, 1600][m]} shield, faster recharge`, mount: 'S', line: 'support', maker: 'aur', needs: null, counters: [] },
  scanner: { name: 'Scanner Mast',  cost: [6000, 70000, 900000],    tech: [1, 3, 5], st: [{ scan: 1 }, { scan: 2 }, { scan: 9 }], desc: m => `Survey yield +${[1, 2, 9][m]}`, mount: 'S', line: 'support', maker: 'fed', needs: null, counters: [] },
  repair:  { name: 'Repair Bay',    cost: [15000, 150000, 1600000], tech: [2, 4, 5], st: [{ hull: 50, mend: 0.003 }, { hull: 250, mend: 0.004 }, { hull: 1200, mend: 0.006 }], desc: m => `+${[50, 250, 1200][m]} armour, mends in flight`, mount: 'S', line: 'support', maker: 'tol', needs: null, counters: [] },
  // round eight: the numbers that make them work are in COMBAT.weapons. `fallback` named the sprite drawn before a family had its own art; every family has art now (Dec 7), so it is ignored.
  mines:   { name: 'Minelayer Bay', cost: [30000, 220000, 1500000], tech: [2, 4, 5], st: [{ mines: 1, ammoMax: 6 }, { mines: 2, ammoMax: 10 }, { mines: 3, ammoMax: 16 }], fallback: 'cargo', desc: m => `Drops ${[6, 10, 16][m]} proximity mines astern when chased; reloads in port`, mount: 'M', line: 'defence', maker: 'reb', needs: 'flak', counters: ['p_rhask', 'p_boarder', 'p_dart'] },
  emp:     { name: 'EMP Projector', cost: [45000, 300000, 2200000], tech: [3, 4, 6], st: [{ emp: 1 }, { emp: 2 }, { emp: 3 }], fallback: 'shield', desc: m => `A pulse that strips ${[55, 70, 85][m]}% of enemy shields nearby, breaks missile locks and stuns drones; slow to recharge`, mount: 'M', line: 'defence', maker: 'ool', needs: 'flak', counters: ['p_jammer', 'p_carrier', 'p_missileboat'] },
  drones:  { name: 'Drone Bay',     cost: [40000, 280000, 2000000], tech: [2, 4, 5], st: [{ drones: 4, ammoMax: 4 }, { drones: 8, ammoMax: 8 }, { drones: 12, ammoMax: 12 }], fallback: 'repair', desc: m => `Launches ${[4, 8, 12][m]} small drones that harry enemies and intercept missiles; lost drones are replaced in port`, mount: 'H', line: 'defence', maker: 'kes', needs: 'emp', counters: ['p_bomber', 'p_missileboat', 'p_boarder'] },
  // round ten: four nations' signatures that are modules
  cold:    { name: 'Cold Running Bay', cost: [60000, 150000, 375000], tech: [3, 4, 5], st: [{ cold: 2, conceal: 0.2 }, { cold: 2.4, conceal: 0.3 }, { cold: 2.8, conceal: 0.4 }], fallback: 'boost', desc: m => `Starts a fight unseen: the first salvo hits ${[2, 2.4, 2.8][m]} times as hard; and customs find less`, mount: 'M', line: 'defence', maker: 'reb', sig: 'reb', needs: 'mines', counters: ['p_rhask', 'p_sirren'] },
  lattice: { name: 'Lattice Bay',   cost: [150000, 375000, 940000], tech: [4, 5, 6], st: [{ shield: 400, regen: 0.6 }, { shield: 800, regen: 0.9 }, { shield: 1700, regen: 1.2 }], fallback: 'shield', desc: m => `Aurelian lattice: +${[400, 800, 1700][m]} shield that comes back under fire`, mount: 'S', line: 'support', maker: 'aur', sig: 'aur', needs: 'shield', counters: ['p_missileboat', 'p_cruiser'] },
  hive:    { name: 'Hive Bay',      cost: [300000, 750000, 1900000], tech: [4, 5, 6], st: [{ drones: 6, ammoMax: 6, hive: 1 }, { drones: 10, ammoMax: 10, hive: 1 }, { drones: 14, ammoMax: 14, hive: 1 }], fallback: 'repair', desc: m => `Kessin hive: ${[6, 10, 14][m]} drones, rebuilt in flight`, mount: 'H', line: 'defence', maker: 'kes', sig: 'kes', needs: 'drones', counters: ['p_bomber', 'p_carrier', 'p_gnat'] },
  salvage: { name: 'Salvage Rig',   cost: [40000, 100000, 250000],  tech: [2, 3, 4], st: [{ salvage: 0.2 }, { salvage: 0.3 }, { salvage: 0.45 }], fallback: 'cargo', desc: m => `Tolm rig: strips what you kill for ${[20, 30, 45][m]}% more, and now and then a Mk I fitting`, mount: 'S', line: 'support', maker: 'tol', sig: 'tol', needs: 'repair', counters: [] },
};
export const BAY_FAMILIES = { turret: Object.keys(TURRET_FAM), module: Object.keys(MODULE_FAM) };
const BAYS = {}, BAY_TECH = {};
for (const [fam, f] of Object.entries(TURRET_FAM)) for (let m = 0; m < 3; m++) {
  const id = `turret_${fam}_${m + 1}`, { cost, tech, dmg, dmg0, name, desc, counters, ...rest } = f;
  BAYS[id] = { ...rest, name: `${name} Mk ${MK[m]}`, kind: 'turret', bay: 'turret', family: fam, mk: m + 1, sprite: id, spriteKey: id, mass: 0,
    cost: Math.round(cost * MARK.cost[m]), dmg: +(dmg * ECON_BAY.turret * MARK.dmg[m]).toFixed(2), dmg0: +(dmg0 * ECON_BAY.turret * MARK.old[m]).toFixed(1), range: Math.round(f.range * (1 + 0.05 * m)), desc };
  if (f.ammoMax) BAYS[id].ammoMax = f.ammoMax + (f.ammoStep ?? 4) * m;
  BAY_TECH[id] = Math.min(6, tech + m);
}
for (const [fam, f] of Object.entries(MODULE_FAM)) for (let m = 0; m < 3; m++) {
  const id = `bay_${fam}_${m + 1}`;
  BAYS[id] = { name: `${f.name} Mk ${MK[m]}`, kind: 'bay', bay: 'module', family: fam, mk: m + 1, sprite: id, spriteKey: id, mass: 0, cost: f.cost[m], ...f.st[m], desc: f.desc(m), mount: f.mount, line: f.line, maker: f.maker, ...(f.sig ? { sig: f.sig } : {}) };
  BAY_TECH[id] = f.tech[m];
}
// The Armoury's tree (round ten): one row a family. `kind` turret | module; the rest as in TURRET_FAM / MODULE_FAM. Signature families are left out of the
// mark-by-tech stock rule: they are sold only to a captain Honoured by their nation (or holding its string's charter). Read by act.armoury.
export const ARMOURY = {};
for (const [fam, f] of Object.entries(TURRET_FAM)) ARMOURY[fam] = { kind: 'turret', name: f.name, line: f.line, mount: f.mount, maker: f.maker, needs: f.needs, sig: f.sig || null, counters: f.counters || [], desc: f.desc };
for (const [fam, f] of Object.entries(MODULE_FAM)) ARMOURY[fam] = { kind: 'module', name: f.name, line: f.line, mount: f.mount, maker: f.maker, needs: f.needs, sig: f.sig || null, counters: f.counters || [], desc: f.desc(0) };
// Opening the marks (§2.4): Mk II at `proof[1]` of the family's own kills (modules: their own proof, support modules: minutes fitted) or the maker at `rep[1]`;
// Mk III at proof[2] or rep[2]; a signature at sigRep (or the charter). Proof resets at the Far Gate.
export const ARMOURY_RULE = { proof: [0, 10, 40], rep: [0, 10, 25], sigRep: 50, starMin: 0.04 }; // (proof 10 / 40, not the design's 15 / 50: a trader on her own orders kills about 20 an hour; starMin: a starred fitting adds at least this much to ln(value))
// What answers what (§4.3): a pirate class met lately, and the families that counter it. The store says "answers bombers (met 3 this hour)".
export const COVER = { p_bomber: ['flak', 'drones', 'emp', 'hive'], p_missileboat: ['flak', 'drones', 'emp', 'lattice'], p_jammer: ['ion', 'emp', 'shock'], p_gnat: ['flak', 'beam', 'shock'], p_minelayer: ['missile', 'flak', 'pack'],
  p_carrier: ['torpedo', 'emp', 'hive'], p_rhask: ['mines', 'beam', 'rail'], p_dart: ['beam', 'flak', 'rail'], p_oolan: ['ion', 'shock'], p_boarder: ['mines', 'drones', 'missile'], p_cruiser: ['torpedo', 'plasma'],
  p_tyrant: ['torpedo', 'nova'], p_tolm: ['plasma', 'heavy'], p_hauler: ['torpedo', 'heavy'], p_gunboat: ['heavy', 'missile'], p_sirren: ['ion', 'beam', 'pack'] };
Object.assign(OUTFITS, BAYS);
export const BAY_IDS = Object.keys(BAYS);
// What a captain of each order wants in the bays: at least `turrets` share of them armed (rounded
// up, when the hull has more than one), and only these module families.
export const BAY_PLAN = {
  trader:   { turrets: 0.3,  modules: ['cargo', 'fuel', 'shield', 'boost', 'mines', 'drones'] },
  explorer: { turrets: 0.4,  modules: ['scanner', 'fuel', 'boost', 'shield', 'mines', 'emp'] },
  hunter:   { turrets: 0.7,  modules: ['shield', 'repair', 'drones', 'emp', 'mines'] },
};

// Outfit tech gates by planet tech level (1..6): what the outfitter stocks.
export const OUTFIT_TECH = {
  blaster: 1, shield1: 1, armor1: 1, cargo1: 1, tank1: 1, pod: 1, bunks: 2,
  heavyblast: 2, shield2: 2, armor2: 2, thrust1: 2, turn1: 2, missile: 2, scoop: 2, boarding: 2,
  ion: 3, regen: 3, mapper: 3, afterburn: 4, autodoc: 4,
  beam: 4, shield3: 4, armor3: 4, plasma: 5, shield4: 5, armor4: 5, nova: 6,
  scan1: 1, scan2: 2, scan3: 4, scan4: 5,
  marines: 3, fedrail: 4, rebhold: 2, aurlat: 4,
};
Object.assign(OUTFIT_TECH, BAY_TECH);
// Restricted outfits: which government sells them, and the standing it asks.
export const OUTFIT_GOV = { fedrail: { gov: 'fed', rep: 40 }, rebhold: { gov: 'reb', rep: 30 }, aurlat: { gov: 'aur', rep: 40 } };
export const SHIP_TECH = {
  wren: 1, kestrel: 1, mule: 2, falcon: 3, sentinel: 4, bulwark: 4, aegis: 5, leviathan: 6,
};
// ---- round ten: progression (docs/PROGRESSION.md) -------------------------------------------------------
// A hull's mount class decides how far up a line a bay can go: a bay takes any family whose mount is the same size or smaller.
for (const [k, m] of Object.entries({ wren: 'S', kestrel: 'S', mule: 'M', falcon: 'M', sentinel: 'H', bulwark: 'H', aegis: 'C', leviathan: 'C' })) SHIPS[k].mount = m;
SHIPS.leviathan.cost = 13500000; SHIPS.leviathan.rankCost = 13000000; // (§4.1 raised her from 13M to 16M; round eleven, on the seeded harness: 13.5M puts the attended trader's at 250 min)
// Yard work (§4.4): the short set that replaced the five endless refit tracks and bay levels. It belongs to the hull (ship.yard, kept with her in the hangar);
// each costs `price` of the hull's list price; a hull has slots[type] of them. Masterwork (Leviathan only) is not built.
export const YARDWORK = {
  frame:   { name: 'Reinforced Frame', desc: '+15% hull and shield', hp: 0.15 },
  gundeck: { name: 'Gun-deck Rework',  desc: '+15% turret damage and tracking', dmg: 0.15 },
  holds:   { name: 'Restacked Holds',  desc: '+15% cargo space', cargo: 0.15 },
  drive:   { name: 'Tuned Drive',      desc: '+10% speed, thrust and turning', speed: 0.1 },
  mast:    { name: 'Sensor Mast',      desc: '+20% survey yield', scan: 0.2 },
};
// Round fourteen: yard work at Mk II and Mk III, the mid-game and late-game sink (PROGRESSION 4.4). A mark replaces the work in its own slot:
// Mk II on a Sentinel, Bulwark, Aegis or Leviathan, Mk III on an Aegis or Leviathan, at YARD.mkCost x the work's price, for YARD.mkK x its effect.
for (const [id, W] of Object.entries({ ...YARDWORK })) for (const mk of [2, 3]) {
  const k = [1, 1.6, 2.2][mk - 1], fx = {}; for (const f of ['hp', 'dmg', 'cargo', 'speed', 'scan']) if (W[f]) fx[f] = +(W[f] * k).toFixed(3);
  YARDWORK[id + mk] = { name: `${W.name} Mk ${mk === 2 ? 'II' : 'III'}`, desc: W.desc.replace(/\+(\d+)%/, (m, n) => `+${Math.round(+n * k)}%`), ...fx, mk, base: id };
}
export const YARD = { mkCost: [1, 2.5, 6.25], mkK: [1, 1.6, 2.2], mkHulls: { 2: ['sentinel', 'bulwark', 'aegis', 'leviathan', 'reaver'], 3: ['aegis', 'leviathan'] },
  price: 0.08, slots: { wren: 0, kestrel: 1, mule: 1, falcon: 2, sentinel: 2, bulwark: 2, aegis: 3, leviathan: 3 }, fit: 0.1, fitMin: 3000 }; // fit: a new hull's stock fit is worth at most this share of her price (and at least fitMin)
// The goal queue (owner's decision, round ten): the captain picks what Teller buys toward, in order. A hull goal is ANY hull the captain can buy:
// Teller saves straight for that hull and buys no hull in between (the ladder is the store's suggestion, not a prerequisite; a captain who wants
// stepping stones queues them as goals of their own). `stones` stays false for that reason. The Leviathan is sold only to the Aurelian Known
// (`leviathanRep`). doneShow: seconds a finished goal stays in the list; offerEvery: the shortest gap between two store offers when no goal is set.
export const GOALS = { max: 8, stones: false, doneShow: 120, offerEvery: 300, leviathanRep: 10, suggestEvery: 600,
  ladderName: 'Keep buying bigger ships', ladderFar: 900, ladderShare: 0.6, ladderTrust: 0.8, ladderCache: 5, armSuggest: true,
  grace: 300, repeatFall: 0.6, repeatShare: 0.25, plateauStarK: 0.5, coverW: 0.08, lossW: 1.5 }; // (round eleven: repeat outfits, see repeatK in sim.js)
// (round eleven) ladder*: the standing goal "Keep climbing" (key 'ladder'). Teller buys the next licensed hull on the order's ladder; while the licence is
// still to come it spends only what the purse will not need when it lands (the income over the licence's ETA x ladderTrust), and while the purse is more
// than ladderFar seconds from the hull it buys the store's starred item with up to ladderShare of the purse. grace: seconds a newly bought hull is flown
// cautiously and kept out of serious fights, or until every bay is fitted, whichever comes first. // suggestEvery: fx goalSuggest again this often while the queue is empty
// The Captain's Book (§3): earned per galaxy in Marks, reset at the Far Gate; Legacy Stars ink a node for good. Each branch: two T1 (1 Mark), two T2 (1, needs
// its T1), a T3 (2, needs three nodes of the branch) and a keystone pair (3, needs the T3; one of the two). At most two keystones a galaxy.
// Every node's effect is read in sim.js through has(S, id); `k` is its number.
// (round fourteen: `stat` on a node is what it does to the flagship's own numbers, a share each: hull, shield, dmg, speed (and thrust), cargo. Every
// branch has a stat node at tier 1 and tier 2; they stack with yard work. BOOK.statMax caps each stat's sum.)
export const BOOK = {
  statMax: 0.3,
  branches: { trader: 'Trader', explorer: 'Explorer', hunter: 'Hunter', command: 'Command', teller: 'Teller' },
  cost: { 1: 1, 2: 1, 3: 2, 4: 3 }, t3Needs: 3, keystonesMax: 2, ink: { 1: 2, 2: 2, 3: 4, 4: 8 }, undoSecs: 60, retrainSecs: 600,
  // Marks: a new hull rank, the combat ratings, four story beats (and fx markEarned from the story), first Known / Trusted / Honoured with anyone, charted shares
  marks: { ratings: [] /* (combat ratings give no Marks since the captain's rank) */, beats: ['1.3', '1.5', '1.6'] /* the day (1.9) pays its Mark through the story's own W.marks */, bands: [10, 25, 50], charted: [0.25, 0.5, 0.75, 1] },
  nodes: {
    ledger:        { branch: 'trader', tier: 1, name: 'Ledger', k: 2, stat: { cargo: 0.1 }, desc: 'Teller learns the markets twice as fast, and the ledger tops out at +30% on trade margins (not +20%). Teller packs the hold tighter: +10% cargo.' },
    readBuyer:     { branch: 'trader', tier: 1, name: 'Read the Buyer', desc: 'Haggle cards show the buyer\'s true odds and what each answer wins or loses.' },
    contracts:     { branch: 'trader', tier: 2, needs: ['ledger'], name: 'Contracts', k: 1.3, desc: 'Jobs from a nation that knows you (Known or better) pay 1.3 times as much.' },
    bulk:          { branch: 'trader', tier: 2, needs: ['readBuyer'], name: 'Bulk Broker', k: 0.5, stat: { cargo: 0.15 }, desc: 'Your lots move a market\'s prices half as much, so a big hold stays profitable. +15% cargo.' },
    factor:        { branch: 'trader', tier: 3, name: 'Factor', k: 2, desc: 'Hangar trade runs pay twice as much.' },
    merchantPrince:{ branch: 'trader', tier: 4, pair: 'freeTrader', name: 'Merchant Prince', k: 1.15, desc: 'At ports where you are Trusted every sale fetches 15% more, and there is no haggling.' },
    freeTrader:    { branch: 'trader', tier: 4, pair: 'merchantPrince', name: 'Free Trader', k: 0.5, desc: 'Customs fines and seizures cost you half.' },
    longSight:     { branch: 'explorer', tier: 1, name: 'Long Sight', k: 1.25, stat: { shield: 0.08 }, desc: 'Teller sees crews coming and slips by: raiders find you a fifth less often. +8% shield.' },
    pathfinder:    { branch: 'explorer', tier: 1, name: 'Pathfinder', k: 0.75, stat: { speed: 0.08 }, desc: 'Jumps burn a quarter less fuel; a blind jump never damages the hull. +8% speed and thrust.' },
    deepCharts:    { branch: 'explorer', tier: 2, needs: ['longSight'], name: 'Deep Charts', k: 1.25, desc: 'Survey data keeps its value: it sells for a quarter more.' },
    surveyWing:    { branch: 'explorer', tier: 2, needs: ['pathfinder'], name: 'Survey Wing', k: 1.5, stat: { speed: 0.07 }, desc: 'Survey passes take more: half as much data again from every system. +7% speed and thrust.' },
    salvor:        { branch: 'explorer', tier: 3, name: 'Salvor', k: 2, desc: 'Twice the finds on surveys.' },
    cartographer:  { branch: 'explorer', tier: 4, pair: 'wreckDiver', name: 'Cartographer', k: 3, desc: 'A first discovery pays three times over (not twice).' },
    wreckDiver:    { branch: 'explorer', tier: 4, pair: 'cartographer', name: 'Wreck Diver', k: 1.6, desc: 'Finds pay 60% more.' },
    provingGround: { branch: 'hunter', tier: 1, name: 'Proving Ground', k: 2, stat: { dmg: 0.08 }, desc: 'Kills count double toward Armoury unlocks. +8% damage from every gun.' },
    killOrder:     { branch: 'hunter', tier: 1, name: 'Kill Order', k: 1.2, desc: 'Teller shoots the dangerous ones first: +20% damage to jammers, bombers, carriers and missile boats.' },
    markedPrey:    { branch: 'hunter', tier: 2, needs: ['provingGround'], name: 'Marked Prey', k: 1.5, stat: { dmg: 0.07 }, desc: 'Named killers and old enemies pay half as much again. +7% damage from every gun.' },
    boardingMaster:{ branch: 'hunter', tier: 2, needs: ['killOrder'], name: 'Boarding Master', k: 0.15, stat: { hull: 0.06 }, desc: '+15% chance to capture a disabled ship. +6% hull.' },
    pursuit:       { branch: 'hunter', tier: 3, name: 'Pursuit', k: 1.3, desc: 'A crew that breaks off is caught more often: bounties on fleeing ships pay 30% more.' },
    privateer:     { branch: 'hunter', tier: 4, pair: 'duellist', name: 'Privateer', k: 2, desc: 'Pirate kills count double toward a nation\'s standing.' },
    duellist:      { branch: 'hunter', tier: 4, pair: 'privateer', name: 'Duellist', k: 2, desc: 'The rival\'s duels pay twice as much.' },
    secondInCommand:{ branch: 'command', tier: 1, name: 'Second in Command', k: 1, stat: { hull: 0.08 }, desc: 'One more escort in the fleet. +8% hull: a second runs damage control.' },
    hangarMaster:  { branch: 'command', tier: 1, name: 'Hangar Master', k: 1, stat: { cargo: 0.08 }, desc: 'One more berth in the hangar. +8% cargo.' },
    wingDoctrine:  { branch: 'command', tier: 2, needs: ['secondInCommand'], name: 'Wing Doctrine', desc: 'Escorts take your target first.' },
    quartermaster: { branch: 'command', tier: 2, needs: ['hangarMaster'], name: 'Quartermaster', k: 0.7, stat: { shield: 0.1 }, desc: 'Escort wages and refits cost 30% less. +10% shield.' },
    convoyCaptain: { branch: 'command', tier: 3, name: 'Convoy Captain', k: 1.5, desc: 'Convoy jobs pay half as much again.' },
    admiral:       { branch: 'command', tier: 4, pair: 'loneWolf', name: 'Admiral', k: 2, desc: 'Two more escorts in the fleet.' },
    loneWolf:      { branch: 'command', tier: 4, pair: 'admiral', name: 'Lone Wolf', k: 1.25, desc: 'With no escorts, the flagship does 25% more damage and is 25% tougher.' },
    allowance:     { branch: 'teller', tier: 1, name: 'Allowance', k: 0.25, desc: 'Teller may also buy the store\'s top pick with a quarter of what the ship earns.' },
    counsel:       { branch: 'teller', tier: 1, name: 'Standing Counsel', k: 2, stat: { shield: 0.06 }, desc: 'Teller offers to make an answer an order after two identical answers, not three. +6% shield.' },
    nightWatch:    { branch: 'teller', tier: 2, needs: ['allowance'], name: 'Night Watch', k: 0.6, desc: 'While you are away, the ship earns 60% of its normal rate (not 50%), and kills still count toward Armoury unlocks.' },
    spares:        { branch: 'teller', tier: 2, needs: ['counsel'], name: 'Spare Parts', k: 0.9, stat: { hull: 0.08 }, desc: 'A fitting taken out sells back for nine-tenths of its price (not six). +8% hull.' },
    tactician:     { branch: 'teller', tier: 3, name: 'Tactician', k: 0.5, desc: 'Seekers and torpedoes lock on in half the time.' },
    trustedHand:   { branch: 'teller', tier: 4, pair: 'captainsHand', name: 'Trusted Hand', k: 0.5, desc: 'While you are away, Teller gets half the bonus you get for flying by hand.' },
    captainsHand:  { branch: 'teller', tier: 4, pair: 'trustedHand', name: 'Captain\'s Hand', k: 30, desc: 'The bonus for flying by hand is doubled, and every choice you answer yourself pays 30 seconds of income.' },
  },
};
export const COUNSEL = { after: 3, retireAfter: { rumour: 2, fuel: 2 }, kinds: ['rumour', 'fuel', 'thanks', 'tribute', 'inspect', 'surrender', 'side', 'favour', 'taunt'] };
// The card budget (§6.2): at most one non-story card a real minute; the lowest-stake card expires into the orders' answer (sent quietly: fx `cardQuiet`).
// `every`: the shortest real gap (s) between two cards of a kind; `story` kinds are never held back.
export const CARDS = { gap: 60, every: { rumour: 1200, fuel: 900, thanks: 600, side: 600, favour: 900, taunt: 900, tribute: 240, surrender: 240, inspect: 300 }, story: ['tale', 'duel', 'contest', 'buyoff', 'rescue', 'prize', 'raise', 'dilemma'], distressK: 2.5 };
// Haggle moods (§6.3): each buyer has one; `press` and `hard` are [odds, gain, loss] as shares of the sale's profit. patience: a press at a port moves its
// next buyer one mood down for patienceT seconds. A card only when the sale is >= minSecs of income and the mood is steady (the others answer themselves).
export const HAGGLE = { moods: { eager: { name: 'Eager', press: [0.8, 0.2, 0.08], hard: [0.65, 0.35, 0.2] }, steady: { name: 'Steady', press: [0.55, 0.25, 0.15], hard: [0.45, 0.4, 0.25] }, hard: { name: 'Hard-nosed', press: [0.35, 0.3, 0.2], hard: [0.25, 0.45, 0.3] } },
  order: ['eager', 'steady', 'hard'], patienceT: 1200, minSecs: 180, glut: 0.25 };
// Teller's ledger (§6.1): trade margins up to +`cap` as Teller learns the markets (time constant tau seconds of this galaxy, flown or away at the offline share).
export const LEDGER = { cap: 0.2, tau: 3600 };
// The captain's rank (round ten, second slice; docs/PROGRESSION.md §10). XP is seconds of stage income earned (at most capSecs from one event), plus a kill's
// threat (killSecs x its tier), standing gained (repSecs a point) and a story beat (beatSecs). xp[n-1] is the XP rank n needs in galaxy 1 (galaxyK a galaxy after).
// Every rank-up is a Book Mark; hulls: the rank a hull's licence needs (the Leviathan also wants Aurelian Known: GOALS.leviathanRep); escort / berth: ranks
// that add one; orders: ranks that open a Teller order. bands / stipend: a nation's title at Known / Trusted / Honoured pays this many seconds of stage income a day.
// fame: the shares of the rank ladder at which a name is known / famed / a legend; flee: how likely a pirate who fears you is to break off when you arrive, at full fame.
export const RANK = {
  names: ['New Registry', 'Ticketed', 'Mate', 'Master', 'Shipmaster', 'Captain', 'Senior Captain', 'Line Captain', 'Commander', 'Commodore', 'Flag Captain', 'Lord of the Lanes', 'Far Gate Captain'],
  xp: [1000, 2400, 5300, 6500, 8000, 11000, 15000, 21000, 25000, 30000, 38000, 46000], // (round eleven, retuned on the seeded harness with the Bulwark at 780k and the Leviathan at 13.5M: attended trader B85 A145 L250)
  galaxyK: 0.6, // (round eleven: this key sat inside the comment of the line above, so every later galaxy had no ranks at all; measured, r10/x2: an attended trader has ~8.5k XP at 1 h, ~17k at 2 h, ~34k at 4 h)
  capSecs: 300, killSecs: 15, repSecs: 20, beatSecs: 240,
  hulls: { mule: 2, falcon: 3, sentinel: 5, bulwark: 5, aegis: 8, leviathan: 10 }, escort: [4, 9], berth: [6, 11], orders: { ship: 1 }, orderNames: { ship: 'the order "Save for the next ship"' },
  bands: [10, 25, 50], stipend: [2, 4, 8], fame: [0.25, 0.5, 0.8], flee: 0.35,
};
// Renown (docs/PROGRESSION.md §10): what a famous name does. Shares are of fame (0..1). lossT: seconds a defeat's lost fame takes to come back; loss: fame lost a
// defeat per unit of fame (x how outclassed the victor was, 1..3, halved when the captain has answered nothing for awayHalf real seconds), at most lossMax;
// repLoss: standing lost with the victor's people and the system's nation. deal: money back where loved / surcharge where hated. fearRaid: raids that much rarer
// at full fame where pirates fear you; drift: the Oolan come that much oftener; rhaskHunt: chance a minute a Rhask pack comes looking for a famed captain (rhaskCd
// between), glory: their bounty rises by it; nest: a Sirren tow that much likelier; hive: Kessin waves that much sooner; premium: what a human port that loves you
// adds to a sale; hireCut: off a hire where loved; scatter: merchants who leave where you are hated; salvage: what Tolm salvors who love you add to a kill;
// hunter: bounty hunters that much oftener where a nation hates you. Backup: call (chance a fight, at full fame), outclassed (the caller's power share of ours),
// callEta [s], callCd. nemBounty: a risen nemesis's bounty, per unit of the fame it took.
export const RENOWN = { lossT: 1500, loss: 0.06, lossMax: 0.3, repLoss: 3, deal: [0.03, 0.05], fearRaid: 0.3, drift: 0.2, rhaskHunt: 0.25, rhaskCd: 1200, glory: 0.5, nest: 0.5, hive: 0.3,
  premium: 0.04, hireCut: 0.2, scatter: 0.5, salvage: 0.1, hunter: 0.5, greetEvery: 7200, shell: 0.3, oolanCd: 30, awayHalf: 600, call: 0.5, outclassed: 0.6, callEta: [15, 25], callCd: 600, nemBounty: 1,
  volunteer: 0.5, aid: 0.5, aidSooner: 0.5, shadow: 0.25, shadowCd: 900, yield: 0.15, cold: 0.15, coldCd: 1500 }; // (round eleven: volunteers, patrols that come sooner, shadowing patrols, unasked surrenders, the Mesket cold ambush; each scaled by fame)
// Each nation's own words for Known / Trusted / Honoured (placeholders in the nation's manner; the writer may replace them).
export const NATION_TITLES = { // (round eleven: the writer's words, Known / Trusted / Honoured)
  fed: ['Listed Carrier', 'Bonded Carrier', 'Freeholder of the Meridian'], reb: ['Neighbour', 'Cousin', 'Kin of the First Farm'],
  aur: ['Heard at Court', 'Guest of the Aerie', 'Of the High Perch'], kes: ['On the Roster', 'Of Use to the Concord', 'Twelfth of the First Hive'],
  ool: ['Known in the Shallows', 'Guest of the Flooded Hall', 'Of the Deep Water'], rha: ['Known by Scent', 'Pack-mate', 'Nest-kin of the Ranges'], tol: ['Measured', 'Given a Wall', 'First Claim of the Deep Yard'],
};

// ---- ranks (EV "combat rating") -----------------------------------------
export const RATINGS = [
  // (round ten: our own words for the kill title; it gives no Marks: captain's rank-ups do, RANK)
  [0, 'Untried'], [3, 'Blooded'], [10, 'Scrapper'], [25, 'Gunhand'], [60, 'Seasoned'],
  [120, 'Hardened'], [250, 'Feared'], [500, 'Grim'], [1000, 'Terror of the Lanes'], [2200, 'Ruin'],
  [5000, 'Byword'], [12000, 'Myth'],
];
export function ratingName(kills) {
  let n = RATINGS[0][1];
  for (const [k, name] of RATINGS) if (kills >= k) n = name;
  return n;
}

// ---- legacy upgrades (the incremental layer) -----------------------------
// Bought with Legacy Stars earned by crossing the Rift to a new galaxy.
export const LEGACY = {
  purse:   { name: 'Old Money',        desc: 'Start each galaxy with more credits',      base: 3, mult: 1.9, max: 12 },
  // (round ten: the four percentage doctrines are gone; Legacy Stars ink Captain's Book nodes instead, BOOK.ink. LEGACY_GONE keeps their prices to refund old saves.)
  // capability unlocks (kind: 'unlock', one level each): things the next galaxy starts with, not multipliers
  wingman: { name: 'Old Comrade',      desc: 'An escort wingman is waiting for you in every new galaxy', base: 5, mult: 2, max: 1, kind: 'unlock' },
  heirloom:{ name: 'Heirloom Mount',   desc: 'Your best bay turret comes through the Far Gate with you',  base: 4, mult: 2, max: 1, kind: 'unlock' },
  tender:  { name: 'Second Keel',      desc: 'One ship from your hangar comes through the Far Gate with you', base: 5, mult: 2, max: 1, kind: 'unlock' },
  drone:   { name: 'Survey Drone',     desc: 'Charts the systems two jumps round every system you enter', base: 3, mult: 2, max: 1, kind: 'unlock' },
  letters: { name: 'Standing Letters', desc: 'Begin every galaxy already Known to the seven nations',  base: 4, mult: 2, max: 1, kind: 'unlock' },
  salvor:  { name: 'Salvor\'s Eye',    desc: 'Twice the chance of a derelict or artifact on every survey', base: 4, mult: 2, max: 1, kind: 'unlock' },
  drift:   { name: 'Time Dilation',    desc: 'Unlocks faster game speeds and +2% offline yield per level', base: 4, mult: 2.0, max: 10 },
};
export const LEGACY_GONE = { trade: { base: 2, mult: 1.7 }, gunnery: { base: 2, mult: 1.7 }, plating: { base: 2, mult: 1.7 }, pathfind: { base: 2, mult: 1.8 } };

export const GALAXY_NAMES = [
  'Vela Reach', 'The Corona Drift', 'Hesper Veil', 'Orrery Deep', 'Cinder Sweep', 'The Lantern Arm',
  'Tessaly', 'Obsidian Spur', 'Marrow Cluster', 'The Long Dusk', 'Halcyon Rim', 'Argent Wake',
];

// ---- economy tuning --------------------------------------------------------
// Every income source is tuned against one curve: stageRate = rate0 * (shipValue / 7000) ^ rateExp
// credits per second. Jobs pay from it directly; trade, bounties and survey data reach it through
// hold size, pirate tier and scanner strength.
export const ECON = {
  rate0: 25, rateExp: 0.64,
  richPerGalaxy: 0.35,      // every income source pays this much more per galaxy crossed
  enemyPerGalaxy: 0.4,      // pirate hull/shield per galaxy (damage scales at half this)
  jobK: 0.5,                // a cargo/passenger job pays stageRate * trip time * jobK
  jobPatience: 240,         // seconds before a trader stops waiting for a route that passes the job's port
  plunder: 1.4,             // boarding pays this multiple of the kill bounty
  bountyJob: 2.5,           // a bar bounty pays this multiple of the target's kill bounty on top
  satK: 0.0009,              // price move per ton traded, divided by the port's market depth
  surveyBase: 115,          // survey data per scan point for a fully stale system
  surveyStale: 600,         // seconds for a system's survey value to recover
  surveyDanger: 1.5,        // dangerous systems are worth up to this much more
  discoveryMult: 2,         // first survey of a system
  findChance: 0.07,         // chance per survey of a derelict or artifact
  dataHold: 150,            // an explorer lands to sell once it holds this many seconds of stage income in data
  explorerDock: 240,        // ... or after this long in space
  patrolT: 170,             // seconds a hunter works a system before putting in to port
  packOdds: 0.62, packDanger: 0.5, // a pirate joins a pack only while the player's odds stay above packOdds - packDanger * danger
  pirateMatch: 1.0,         // (0.72 before defeat stopped meaning death: now they are sized to have a chance)
  greenP: 400,              // below this combat power pirates go easier still (down to 60% of pirateMatch)
  grace: 150,               // seconds after an insurance payout during which no new pirates turn up
  vetMax: 2.4, vetTop: 5,     // how far a crew can be tuned up within a hull class (and in the galaxy's top class)
  vetBounty: 0.3,           // bounty grows with that tuning, to this power        // pirates are sized to about this share of the player's combat power
  aim: 0.6,                 // the captain's guns land about this share of their paper damage
  fleeOdds: 0.7, engageOdds: 1.2,
  insureHull: 0.2, insureOutfit: 0.08, insureOutfitPod: 0.04, noPodLoss: 0.25,
  hullBias: 0.5,            // buy an outfit before the next hull only if its value-per-credit beats the hull's by this factor
  hullReserve: 0.12,         // keep this share of a new hull's price back (insurance and a basic fit) when buying it
  chaseT: 18,               // seconds without landing a hit before the captain gives up on a target
  jobExpiry: 1500,          // an ordinary job nobody delivered is dropped after this long
  storyStart: 8,            // landings before the story is offered
  storyPay: [120, 900, 300, 2400], // each act pays this many seconds of stage income (never less than its flat fee)
  pocket: 0.2,              // while saving for a hull, anything under this share of the purse is still fair game
  offline: 0.5,              // round fourteen: the away share, of what the ship she is after each piece's buys earns attended (AWAY); was 0.45 of the departure rate
  bayLevels: 8,             // a Mk III fitting can be refitted this many times in its bay (bay.lvl, shown as pips)
  bayLvStat: 0.08,          // each level adds this share of the fitting's own figures
  bayLvCost: 0.3, bayLvSecs: 240, bayLvGrowth: 1.25, // a level costs this share of the fitting's price or this many seconds of stage income, whichever is more; each one after, this much more
  bayPocket: 0.5,           // ... and bay fittings only under this share of that
  bayWorth: 0.3,            // how much of a bay fitting's price counts toward the ship's worth (and so toward what jobs pay)
  bossHull: [1.8, 2.7],     // a story boss's hull against its class (act two, act four): turrets made flagships stronger, so the bosses are too
  spotter: 0.4,             // share of a bounty paid when a patrol kills a pirate that was on us, close by (round fourteen: ECON.spotterNear)
  spotterNear: 1600,        // how near the kill must be for the spotter's share
  assistMin: 0.1,           // round fourteen: share of a pirate's hull and shield our side must deal for an assist to be paid
  assistBase: 0.3,          // an assist pays assistBase + the share dealt of the bounty, up to assistMax
  assistMax: 0.8,
  bountyK: 1.25,         // all pirate bounties, against the hull table: turrets and escorts bring in more kills than the table was written for
};

// Repeatable shipyard refits: the late-game sink. Levels stay with the captain across hulls and
// insurance claims, and are left behind at the Rift.
export const REFITS = {
  arms:    { name: 'Weapons Tuning',     desc: '+8% weapon damage per level',            per: 0.08, base: 60000,  growth: 1.28 },
  hull:    { name: 'Structural Bracing', desc: '+8% hull and shields per level',         per: 0.08, base: 60000,  growth: 1.28 },
  holds:   { name: 'Hold Restacking',    desc: '+6% cargo space per level',              per: 0.06, base: 50000,  growth: 1.28 },
  sensors: { name: 'Sensor Calibration', desc: '+8% survey yield per level',             per: 0.08, base: 50000,  growth: 1.28 },
  drive:   { name: 'Drive Tuning',       desc: '+3% speed, thrust and turning per level', per: 0.03, base: 80000,  growth: 1.4,  max: 15 },
};

// The hulls each kind of captain saves for, in order.
export const HULL_PATH = {
  trader:   ['wren', 'kestrel', 'mule', 'falcon', 'bulwark', 'aegis', 'leviathan'],
  explorer: ['wren', 'kestrel', 'falcon', 'sentinel', 'aegis', 'leviathan'],
  hunter:   ['wren', 'kestrel', 'falcon', 'sentinel', 'aegis', 'leviathan'],
};
// Exponents the shopping AI uses to score a build: value = power^a * hold^b * speed^c * scan^d * fuel^e.
export const VALUE_W = {
  gear: { emp: [0.07, 0.015], mines: [0.04, 0.008] }, // what an EMP projector and a minelayer are worth to the shopping AI (they add no gun): the first one, and per mark
  trader:   { power: 0.45, cargo: 0.9,  speed: 0.45, scan: 0.04, fuel: 0.05, board: 0.02, scoop: 0.03, marines: 0 },
  explorer: { power: 0.45, cargo: 0.04, speed: 0.5,  scan: 0.9,  fuel: 0.15, board: 0.02, scoop: 0.12, marines: 0 },
  hunter:   { power: 1.0,  cargo: 0.03, speed: 0.35, scan: 0.03, fuel: 0.05, board: 0.15, scoop: 0.03, marines: 0.03 },
};
// Which bar jobs each kind of captain takes on their own (story jobs are always taken).
export const JOBS = {
  trader:   { cargo: 1, pass: 1, bounty: 0, rush: 1, convoy: 0, rescue: 0, max: 3 },
  explorer: { cargo: 0, pass: 1, bounty: 0, rush: 0, convoy: 0, rescue: 1, max: 1 },
  hunter:   { cargo: 0, pass: 0, bounty: 1, rush: 0, convoy: 1, rescue: 1, max: 2 },
};

// ---- the living galaxy: standing, traffic, fleets, hails, events -------------------------------
// Tuning for everything added in the "world systems" pass. Money amounts are in seconds of
// stageRate (what this ship is meant to earn), so they keep pace with the ship.
export const WORLD = {
  // standing
  repStart: { fed: 0, reb: 0, aur: 0, pir: -30, none: 0, kes: 0, ool: 0, rha: 0, tol: 0 },
  repKill: 0.35,            // per pirate killed in a government's space (times sqrt of its tier)
  repJob: 0.7, repBounty: 1.4, repString: 4, repSurvey: 0.25, repRescue: 3,
  repAttack: -8, repKillLaw: -20, repKillTrader: -12, repCaught: -9, repRun: -8,
  repDecay: 75,             // seconds per point a bad name recovers by itself (toward -5)
  pirFriend: 20,            // pirates stop attacking at this standing
  pirTributeCap: -8,        // paying tribute never buys more goodwill than this
  portFee: 8,               // landing fee for the Wanted, seconds of stage income
  havenCut: 5,              // what a pirate haven charges a stranger to dock
  discount: [[75, 0.04], [50, 0.03], [25, 0.015]], // standing -> money back on outfits, hulls and refits, and extra job pay
  pardon: 240,              // a pardon costs this many seconds of stage income per 10 points below Suspect
  bribePort: 60,            // one landing at a closed port
  // traffic
  maxAmbient: 11,           // traders, patrols, raiders and militia on screen at once (pirates and escorts are counted apart)
  ambientEvery: [9, 16],    // seconds between arrivals and departures
  warLevy: 0.12, plagueLevy: 0.05, sparsePirates: 0.6, // hulls and refits cost this much more in a galaxy at war, or one with the fever (yards short-handed)
  patrolScale: 1.25,        // patrol hull and guns against the galaxy's pirates
  raidChance: 0.22,         // a rival raid when entering a border system
  defenceCd: 80,            // seconds before a port launches its defence ships again
  strandChance: 0.07,       // a trader out of fuel
  // escorts
  fleetMax: 3,
  escortFee: 0.2,           // daily pay, as a share of a day's stage income, for an escort of the flagship's own strength
  hireDays: 2,              // signing-on cost in days of pay
  prizeFee: 0.5,            // a captured ship's crew costs this share of a hired one's
  fleetHull: 50000,         // the captain hires nobody until the flagship is worth this (a Mule)
  fleetBudget: 0.14,        // the captain keeps total escort pay under this share of income
  fleetWant: { trader: 1, explorer: 0, hunter: 2 },
  escortTiers: ['', 'Seasoned', 'Veteran', 'Elite'], escortTierScale: 1.22, escortTierFee: 1.15, escortTierCost: 8, // a refit: more ship, a little more pay, for this many days' pay times the new tier
  escortRepair: 0.5,        // credits per point of escort hull at a port (times its scale)
  // boarding and capture
  captureBase: 0.05, captureMarine: 0.13, captureMax: 0.85,
  prize: 1.7,               // a prize sells for this multiple of the bounty (plunder pays ECON.plunder)
  // hails
  hailT: 8,                 // real seconds to answer before the captain does
  hailCd: 45,               // game seconds between hails
  tributeChance: 0.3, tributeSecs: 25, tributeShare: 0.05,
  scan: 0.55, customs: 0.3, customsBlack: 0.08, fineShare: 0.7, // a patrol's scan finds contraband this often; so does customs on a lawful pad; the fine is this share of its worth
  aloneT: 9,                // seconds of empty space before a passing ship is sent across the flagship's track
  fuelTip: 14, fineSecs: 30, bribeMult: 1.6, bribeLuck: 0.75,
  rumourEvery: 420, rumourFee: 15, leadPay: [80, 130],
  // domination
  domPop: 30, tributeMax: 5,
  tributeRate: 0.008,       // a tributary pays this share of a day's stage income (at conquest), every day
  revolt: 0.012,            // chance per day a tributary throws you off
  domOdds: 1.6,             // the captain only tries a world whose defenders it out-matches by this
  domRep: -30, domRepNone: -9,
  // missions
  rushPay: 1.1, rushLate: 0.5, rushSlack: 1.35, convoyPay: 1.4, rescuePay: 1.0, smugglePay: 2.2,
  stringPay: [30, 55, 85, 170], stringRep: [8, 16, 26, 36], branchBonus: 1.5,
  rivalEvery: [1100, 1700], rivalStake: 60, rivalOdds: 0.8, rivalOddsOther: 2.0, rivalOther: 1, rivalWin: 1.15, rivalLose: 0.83, rivalStrike: 0.3, rivalYield: 0.22, // a hunter takes a duel at these solo odds, the others only near even; for them the rival comes this much smaller; his edge after each result
  // trade events
  eventsMax: 3, eventEvery: 200, eventLife: [480, 900],
  // the captain on the bridge
  haggleShare: 0.3, haggleLuck: 0.62, haggleLoss: 0.12, haggleMin: 20, haggleT: 45, // pressing a buyer after a big sale: this share of the profit more, at these odds; lose this share if he walks
  helmDmg: 0.35, helmEvade: 0.25, helmBoard: 0.15,
  blindRange: 300, blindFuel: 2, blindRisk: 0.3, blindSpool: 3,
  distressEvery: [500, 900], distressLife: 150, distressPay: [180, 260],
};
// ---- combat: how ships fly and fights swing -------------------------------------------------------
// The flying styles (sim.js, "pilots, squads and doctrine"). A hull has a style; a pilot has a
// personality drawn round its government's doctrine; some pilots have a quirk on top.
export const COMBAT = {
  // How the captain flies a fight against a ship as nimble as his own, by his hull's own style (sim.js captainStyle): [style, share], drawn once per opponent.
  captainStyles: { interceptor: [['interceptor', 0.4], ['ace', 0.35], ['brawler', 0.25]], brawler: [['brawler', 0.45], ['ace', 0.3], ['interceptor', 0.25]], sniper: [['brawler', 0.5], ['interceptor', 0.3], ['ace', 0.2]] },
  passNext: { reversal: 0.2, circle: 0.16 }, // an NPC making firing passes: after a pass, the share that turn about and fire flying away (times 0.4 + skill) or stay in and circle, instead of peeling off
  pace: 0.43,               // all weapon damage is multiplied by this: a fight lasts long enough to be flown (regeneration under fire is scaled the same, so the sums are the old ones)
  npcGun: 1.7,              // an NPC's guns hit this much harder: what it gives up by flying a pattern instead of sitting nose-on
  greenHp: [250, 900],      // ... but not against small ships: none of it under this much hull and shield, all of it over that
  // Small ships last longer for their size than big ones: damage taken is also multiplied by
  // (hull + shield at full) / toughHp, to the power toughExp, never under toughMin. An attacker of
  // more than overkill times the target's power is spared the bother: trash dies fast.
  toughHp: 12000, toughExp: 0.3, toughMin: 0.3, overkill: 3, toughBounty: 0.65, bountyGal: 0.25, patrolSpawnK: 1.1, // (... and this much more per galaxy crossed, where hulls are thicker; a hunter working a system waits this much longer again between crews) // (a small ship that takes longer to kill pays for the time: bounty times 1/toughness to this power)
  spawnK: 2.2, popK: 0.6,    // fewer, better fights: pirate reinforcements come this much slower, and this share of the old number wait in a system
  // Defeat is not death. A flagship beaten to nothing strikes: the victors take the cargo and a purse,
  // an escort may be lost covering the retreat, the drive is hurt (limpT seconds at limpSpeed) and the
  // ship makes for port. deathChance of the time (finishChance if beaten again inside a minute and a half) it is lost instead.
  deathChance: 0.2, finishChance: 0.2, beatenHull: 0.1, beatenPurse: 0.05, beatenSecs: 40, beatenEscort: 0.3, limpT: 60, limpSpeed: 0.65,
  fleeAt: { hunter: 0.35, explorer: 0.36, trader: 0.3 }, hurtAt: { hunter: [0.25, 0.9], explorer: [0.28, 1.2], trader: [0.3, 1.5] }, // ... and when hurt: below this share of hull, if the odds are under that // the captain stands his ground further than he did (ECON.fleeOdds was 0.7 for all): being beaten is survivable
  windShield: 0.4, windHull: 0.45, npcWind: 0.3, // second wind, once a fight: emergency power puts this share of the shield back when the hull passes windHull with the shield gone
  seriousShare: 0.5, serious: [0.8, 1.15], trash: [0.3, 0.6], deadlyShare: 0.13, deadly: [1.25, 1.6], // ... and a few are more than a match: named, announced (fx encounter kind 'danger', e.dread), and best run from
  skirmishOdds: 0.8, shy: 0.4, shyPower: 600, // a fight we are this sure of is a skirmish, not a fight (no S.fight); a crew this far under our strength will not start one with a healthy ship past the early hulls
  bayLoss: 0.25, beatenRep: -2, repairSecs: 12, repairMin: 0.08, // a beating may blow a fitting off its bay; word of it gets round; hull repair in port takes up to this long (none under repairMin of hull missing)
  portSecs: [30, 14], portBase: 6, jumpLen: 70, jumpSpool: [1.0, 7], bigShip: 0.45, // (jump spool is 1.5 s plus jumpSpool[0] times the square of hull length over 100, at most jumpSpool[1]) bossFitValue: 3.2, // (the last story boss is cut to fit an Aegis once the ship is worth this many bare Aegis hulls) // port stay: a second per this many tons across the dock (and 1.5 s a purchase), at most that many more; jump spool grows by hull length over jumpLen
  crossingQuiet: 17,        // seconds after a Rift crossing in which the sim takes nothing on (the renderer's crossing is 15)
  // The captain's nerve (S.nerve, act.setNerve): how far he stands. fleeK and hurtK scale the flee thresholds
  // (COMBAT.fleeAt, hurtAt); `serious` is the odds under which he runs from a serious crew on sight, `dread` the
  // same for a deadly one (0 = never runs from it); bold captains seek the deadly crews out for their bounties.
  NERVE: {
    // fleeK and hurtK scale the flee thresholds; serious / dread: the odds under which that kind of crew is run from on sight (0 = never);
    // reach scales how rough a system he will route through or work (safeLimit); cautionK how long a beating keeps him wary; duel: the measured chance he wants before taking the rival's duel (else COMBAT.duelAccept).
    cautious: { name: 'Cautious', fleeK: 1.45, hurtK: 1.8, serious: 0.7, duel: 0.6, dread: 99, reach: 0.85, cautionK: 1, breakK: 0.35, noConvoy: true, dreadK: 0.5, desc: 'Keeps to safe lanes and runs from anything that might win. Thinner pickings, fewer repair bills, the ship almost never lost.' },
    steady:   { name: 'Steady',   fleeK: 1.0, hurtK: 1.0, serious: 0, dread: 1.0, reach: 1, cautionK: 0.5, desc: 'Stands against an even fight and sees it through; runs from the named killers unless well ahead. The ship is lost now and then.' },
    bold:     { name: 'Bold',     fleeK: 0.4, hurtK: 0, serious: 0, dread: 0, reach: 1.3, cautionK: 0.15, hunt: true, dreadK: 2, desc: 'Works the rough systems, stands against anything short of hopeless and hunts the named killers for their bounties. Rich, and often beaten; the ship is lost every few hours.' },
  },
  breakaway: { base: 0.5, burst: 0.2, speed: 0.6, each: 0.08, min: 0.15, max: 0.9, hit: 0.08, fast: 0.25, order: { trader: -0.15, explorer: -0.15 } }, // breaking away from ships already on us: the chance, more with a cold afterburner and by how much faster we are, less per extra ship; failed, a stern salvo of `hit` of our hull and shield and the drive locked (S.cornered why 'caught')
  // (caughtT: how long a failed break keeps the drive locked, by order: a hauler or a survey ship run down stays run down)
  crewTrim: 0.9, crewPay: 0.6, // (... and, being that much easier to take apart ship by ship, a serious crew's bounties are this share of what they were: measured, they had doubled)
            // round eight: every crew sized to win is this share of what it was: the shocks, pulses, mines, torpedoes and drones it may now bring are the rest of it
  galCrew: 0.03,            // a real fight (a serious or deadly crew) is sized exactly, against the whole fleet; each galaxy crossed adds this much to it
  fastShare: { trader: 1, explorer: 1, hunter: 0.4 }, caughtT: { trader: 30, explorer: 30, hunter: 9 }, greenCrew: 0.75, crewOrder: { trader: 1.3, explorer: 1.15, hunter: 1 }, jamRange: 1000, // (greenCrew: a real crew is this share of its size against the first hulls, in full from seriousBountyP of flagship power) // this share of serious crews are fast (e.fast), as every deadly one is: they boost in pursuit, and inside jamRange they hold our hyperdrive (S.cornered why 'jam'): no jumping out from under them
  escortWeight: 0.55,       // what an escort's paper strength is worth in the fleet's sums (sizing and odds)
  seriousBounty: 3.5, seriousBountyP: 1500, // (in full from this much flagship power; a quarter of the premium on the first hulls)
        // a crew sized to win pays this much more than a quick one of its hull
  // The staged curve (tests/fights.mjs curve: one crew at a set paper ratio, favours off, no running) is meant to read 50% at 1.0, 20% at 1.4, 5% at 2.0
  // in every hull. `even` is what an NPC's guns do to the flagship, by order and hull (measured: the even point was 0.65-1.29 by hull); `form` is how
  // far a serious crew's day can be from its paper strength (e.form multiplies what it deals and divides what it takes; log-normal, cut at formMax sigmas).
  even: { hunter: { wren: 0.85, kestrel: 0.9, falcon: 0.78, sentinel: 0.76, aegis: 1.28, leviathan: 1.5 }, trader: { wren: 0.85, kestrel: 0.86, mule: 0.8, falcon: 0.76, bulwark: 0.54, aegis: 1.28, leviathan: 1.42 }, explorer: { wren: 0.85, kestrel: 0.92, falcon: 0.78, sentinel: 0.7, aegis: 1.25, leviathan: 1.5 } },
  form: 0.32, formMax: 1.8,
  dreadBounty: { hunter: 8, trader: 10, explorer: 15 },           // a deadly crew's bounty, against an ordinary one of its size
  corneredT: 9,             // seconds the drive is locked (no jump, no running) after an ion hit on the engines while fleeing, or an ambush sprung on arrival
  // A restful watch: a big hull cruises at 1 - cruise x (length over a Falcon's, up to a Leviathan's) of her speed in transit and does not
  // light the afterburner there; the trader and the explorer are paid for the slower round (restPay, on top of bigShip, by the same measure).
  laden: 0.6, ladenPay: 2.8, ladenSpool: 1, portBig: 30,
  cruise: 0.5, restPay: { trader: 0.8, explorer: 0.8, hunter: 0 },
  tradeReach: 5, loopLook: 6, loopTrust: 0.8, // the trader's planner: ports within this many jumps, the best loopLook of them judged as two-leg loops, the onward leg counted at loopTrust
  surveyBig: 6, surveyTwo: 0.2, // a survey pass lasts surveySecs plus surveyBig x that hull measure, and a hull past surveyTwo of it surveys two bodies a system
  bossFitValue: 3.2, bossFitOrder: { trader: 1.0, explorer: 1.5, hunter: 1.3 }, // the last story boss is cut to fit an Aegis once the ship is worth bossFitValue bare Aegis hulls, times this by order (bossFitValue used to sit inside a comment, so the rule never ran)
  // The rival. A duel is taken when our measured chance (duelOdds: even at duelEven times our power) is at least duelAccept; he comes sized by his edge, which
  // grows when he loses and shrinks when he wins, so accepted duels settle near three wins in five for every order.
  metMax: 60,               // S.met (people spoken with) keeps this many
  duelEven: 1.0, duelEvenBy: { trader: 1.15, explorer: 1.15, hunter: 1.15 }, duelSteep: 4.2, duelAccept: 0.42, duelEdge0: { trader: 0.9, explorer: 0.9, hunter: 0.9 }, // (his edge at the first meeting, by our order)
  // His other challenge, for traders and explorers (this share of meetings): a wager on trade cleared in wagerSecs, or a race to a port raceJumps away.
  // His result is our par (trade rate over the last minutes; the trip at cruise times raceK) times his edge and a day's luck (sigma).
  contest: { share: 0.65, wagerSecs: 300, wagerFloor: 0.25, raceJumps: [3, 4], raceK: 1.15, sigma: 0.22, steep: 4, accept: 0.4, edge0: 1.05, edge0By: { trader: 0.95, explorer: 1.08 }, win: 1.2, lose: 0.83, decline: 0.95 },
  surveySecs: 5, surveyPay: 1.5, // an explorer makes a pass at a body in each system before moving on: this long on station, and survey data worth this much more for it
  putInT: 280, putInData: 10, jamT: 45, jobMaxT: 330,
  // thanks (hail kind `thanks`): a ship we got a pirate off hails `delay` s after, if it had lost `hurt` of hull and shield, at most one per `every` s (else a merchant wires a tip, as before)
  // (round eight: it fires for anyone the flagship or her escorts materially helped: an attacker we did `share` of its hull and shield to, killed or driven off by anybody, whose quarry inside `recent` s was a third party.
  //  What the speaker offers is drawn from `kinds` by its people (law = any patrol), shifted by temperament and by what we need; jobPay is a thanks job against a bar job of the same run.)
  thanks: { share: 0.2, recent: 45, jobPay: 1.3, friendFrac: 0.3, commendEvery: 600,
    kinds: { law: { commend: 0.8, tip: 0.2 }, human: { gift: 0.3, tip: 0.15, job: 0.25, bill: 0.15, proud: 0.1, friend: 0.05 }, insect: { commend: 0.35, gift: 0.2, job: 0.35, tip: 0.1 }, jelly: { fuel: 0.3, repair: 0.2, gift: 0.2, friend: 0.2, tip: 0.1 },
      lizard: { tip: 0.35, friend: 0.25, gift: 0.15, job: 0.15, proud: 0.1 }, raptor: { proud: 0.5, friend: 0.25, job: 0.15, gift: 0.1 }, avian: { proud: 0.3, friend: 0.3, gift: 0.2, job: 0.2 }, crust: { repair: 0.35, gift: 0.25, job: 0.25, tip: 0.15 } },
    hurt: 0.15, delay: 4, wait: 45, every: 90, gift: [10, 18], tip: 0.3, proud: 0.12, proudAgg: 0.8, greed: 0.55, bill: 0.5, billSecs: 6, repair: 0.3, fuelJumps: 2, commendRep: 3, forgive: 3, waiveRep: 3 },
  emptyT: 35,               // a hunter leaves a system with no pirate in it after this long
  // ---- round eight: mines, torpedoes, EMP and drones (the fittings are in TURRET_FAM / MODULE_FAM; lists are by mark I, II, III)
  weapons: {
    // a mine arms armT s after it is laid; a hostile hull inside `trip` starts a fuse of `fuse` s; the blast reaches `blast` and falls off to nothing at its edge (so a fast ship is mostly clear of it);
    // a flak turret sweeps any mine in its range, any other turret of ours with nothing else to shoot has `sweep` chance a shot. dmg is a laid mine's (a seeker missile is 90).
    // Seeded fields: in a system at least seedDanger dangerous, seedChance of the time, seedN mines by a jump point, each worth seedHit of the hull and shield of whatever trips it (at the centre).
    mine: { armT: 1.5, trip: 110, fuse: 0.35, blast: 190, life: 100, max: 26, dmg: [70, 180, 520], layEvery: [3.2, 2.4, 1.8], layRange: 800, seedDanger: 0.45, seedChance: 0.4, seedN: [4, 6], seedHit: 0.09, seedLife: 900, sweep: 0.3, sweepRange: 600, npcShare: 0.22, npcStock: [3, 5], npcSecs: 2.5 },
    // a torpedo turns at `turn` rad/s (a seeker: 3.4), takes `hp` flak hits, hurts hostile ships within `blast` of the hit for blastK of it; pirates of npcTier and up carry a tube npcShare of the time
    torp: { turn: 0.9, accel: 60, top: 340, hp: 2, blast: 120, blastK: 0.4, minLen: 100, npcTier: 4, npcShare: 0.4 },
    // an EMP pulse reaches r, takes `strip` of every hostile shield in it (npcStrip when it is fired at us), drops missile locks, stuns drones for `stun` s, recharges in cd s. Armour is untouched: that is the counter.
    emp: { r: [420, 520, 640], strip: [0.55, 0.7, 0.85], cd: [26, 22, 18], stun: 5, npcTier: 3, npcShare: 0.15, npcStrip: 0.45, minShield: 0.25 },
    // a drone: dps and hull each; `weight` of their guns counts in the ship's paper strength (they die); they work within `reach` of the ship and come home after `recall` s of quiet; never more than `max` in a system.
    // Flak does `flak` times its damage to one. A pirate carrier (tier carrierTier up, carrierShare of them) holds carrierN drones worth carrierPower of its own strength, and is that much the weaker itself.
    drone: { dps: [9, 16, 26], hull: [30, 90, 260], speed: 380, weight: 0.6, reach: 950, recall: 6, max: 40, flak: 3, carrierTier: 3, carrierShare: 0.2, carrierN: [4, 8], carrierPower: 0.14 },
  },
  // Crews of mixed classes. A pirate that comes alone flies one of `solo` for its tier (the old hull among them); `swarm` of quick crews are four gnats instead; the people's own ship is flown `own` of the time
  // (species: which). `mix` of the crews that mean it (serious, deadly) at least minTier strong are a composition from `comps` for their tier: [class, weight] with the lead first, the whole sized as ONE crew
  // (each ship = the crew's strength x its weight over lead weight + escortWeight x the others'), so the danger is what it was and the fight asks something different.
  crews: { mix: 0.55, split: 0.42, minTier: 2, swarm: 0.15, own: 0.7, species: { raptor: 'p_rhask', crust: 'p_tolm', avian: 'p_sirren', jelly: 'p_oolan' },
    solo: { 1: ['skiff', 'skiff', 'p_dart'], 2: ['marauder', 'p_gunboat', 'p_boarder', 'p_dart'], 3: ['corsair', 'p_gunboat', 'p_missileboat', 'p_minelayer', 'p_bomber', 'p_boarder', 'p_hauler'], 4: ['reaver', 'p_cruiser', 'p_carrier', 'p_missileboat', 'p_bomber'], 5: ['warlord', 'p_tyrant', 'p_cruiser'] },
    comps: {
      1: [[['p_dart', 1], ['p_dart', 1]], [['p_gnat', 1], ['p_gnat', 1], ['p_gnat', 1], ['p_gnat', 1]], [['p_gunboat', 1.6], ['p_dart', 1]]],
      2: [[['p_gunboat', 1.5], ['p_dart', 1], ['p_dart', 1]], [['p_boarder', 1.5], ['p_dart', 1]], [['p_gnat', 1], ['p_gnat', 1], ['p_gnat', 1], ['p_gnat', 1], ['p_gnat', 1], ['p_gnat', 1]], [['p_gunboat', 1.4], ['p_gunboat', 1.4]]],
      3: [[['p_gunboat', 1.6], ['p_dart', 0.8], ['p_dart', 0.8], ['p_jammer', 1]], [['p_missileboat', 1.5], ['p_gunboat', 1.2]], [['p_minelayer', 1.4], ['p_dart', 0.8], ['p_dart', 0.8]], [['p_bomber', 1.2], ['p_bomber', 1.2], ['p_dart', 0.8]], [['p_hauler', 1.8], ['p_gunboat', 1.2], ['p_dart', 0.8]], [['p_boarder', 1.4], ['p_gunboat', 1.3], ['p_jammer', 1]]],
      4: [[['p_cruiser', 2.2], ['p_jammer', 0.9], ['p_dart', 0.7], ['p_dart', 0.7]], [['p_carrier', 2], ['p_gunboat', 1.2], ['p_gunboat', 1.2]], [['p_cruiser', 2], ['p_bomber', 1], ['p_bomber', 1]], [['p_cruiser', 2], ['p_minelayer', 1.1], ['p_missileboat', 1.1]]],
      5: [[['p_tyrant', 3], ['p_cruiser', 1.5], ['p_carrier', 1.3], ['p_gnat', 0.4], ['p_gnat', 0.4]], [['p_tyrant', 3], ['p_jammer', 0.9], ['p_bomber', 0.9], ['p_bomber', 0.9]], [['p_tyrant', 3], ['p_cruiser', 1.6], ['p_cruiser', 1.6]]],
    },
    // class gear: a minelayer's stock, a jammer's EMP mark, a carrier's drones; a boarder grapples a flagship with no shield and under boardHull of her hull for boardT s and takes boardPurse (of the purse, at most boardSecs of income); a hauler carries haulSecs of income in plunder
    mines: 8, jamEmp: 2, carrierN: [6, 9], boardHull: 0.6, boardShield: 0.25, boardT: 2.5, boardPurse: 0.04, boardSecs: 25, haulSecs: 8, haulRun: 0.4 },
  plateSecs: 20,            // new hull plate (stripped by Tolm salvagers: ship.plate, a share of the hull gone until a port replaces it) costs this many seconds of stage income
  bountyOther: 0.75, orderPay: { trader: 1.25, explorer: 1.1, hunter: 1 }, cautionT: 2400, caution: 2.5, cautionSize: 0.7, avoidT: 2400, beatWindow: 2400, beatEase: 0.2, dreadCd: 2400, // ... crews he meets while cautious are this much smaller and never deadly; he routes round the system for avoidT; each beating inside beatWindow eases what comes next by beatEase; one deadly crew per dreadCd, and never the same system inside an hour
  seriousTough: 0.72, leadBand: [0.46, 0.54], // in a real fight (S.fight) the flagship and the serious crews take this share of damage: only serious fights are longer; the lead is ours above the band and theirs below // after a beating the captain is this much quicker to run, for this long // a trader's or explorer's bounties are worth this share (they are not bounty hunters), and their own trade pays this much more
  decideT: 75,              // real seconds a decision that is the player's waits before the captain takes it (S.auto.decide skips the wait)
  haggleHard: { share: 0.45, luck: 0.5, loss: 0.25, sourT: 1500, sour: 0.9 }, // pressing a buyer hard: more to win, more to lose, and a port that remembers (prices there times `sour` for sourT seconds) if he walks
  flavourGap: 7200,         // the same ambient line is not logged twice inside this many seconds
 // a pirate crew is either a real fight (this share of them, sized to this range of ECON.pirateMatch times our power) or a quick one
  lateChance: 0.3, lateSerious: 0.6,          // a pirate pack that is losing may have a friend still on the way
  hopeless: 0.3,            // a squadron outmatched this badly from the start breaks as soon as its shields go
  restT: 4,                 // seconds without being hit before shields recharge at their resting rate
  npcRegen: 0.02,           // an NPC's shield recharge per second at rest, as a share of its shield (none under fire)
  breakT: 2.5,              // a shield beaten down to nothing stays down this long
  rear: 1.25,               // a hit from astern (within rearArc of the tail) does this much more
  rearArc: 0.9,
  heatUp: 1 / 9, heatDown: 1 / 8, heatResume: 0.45, // afterburner: seconds of burn to overheat, the cooling rate, and how cool before it relights. Heat builds only in a fight.
  ionNeed: 0.05, ionT: 2.4, ionImmune: 9, // ion damage to a bare hull, as a share of that hull, that knocks engines or weapons out for ionT seconds; then immune a while
  lockT: 0.6,               // a seeker needs the target in its arc this long before the first launch
  missileTurn: 3.4, missileLose: 230, // a seeker that overshoots inside this range with the target well off its nose has lost it
  boardT: 2.5, boardMarine: 0.5, // seconds alongside to board; each Marine Detachment makes it this much quicker
  spread: [0.02, 0.07],     // an NPC gunner's scatter, radians: an ace and a drunk
  ramDmg: 0.3,              // a fanatic that rams does this share of its own hull in damage (before pace)
  surrender: 0.9, surrenderChance: 0.3, // a crippled pirate may strike: its cargo is worth this share of the bounty
  stray: 0.3,               // chance a stray NPC shot that crosses a bystander's hull hits it
  ambush: 0.24,             // chance the pirates in a system are waiting at the jump point we arrive by
  lastStand: 0.6, lastStandCd: 240, lastStandRep: 10, // when the flagship is losing in lawful space where it is known, a patrol jumps in (this often, at most once per cd)
  backupCd: 200,            // a Federation squadron in trouble calls another cutter, at most this often per system
  bossEscort: 0.15, bossHullCut: 0.86, bossRage: 1.25, // a story boss brings two escorts of this share of our power each and gives up this much hull for them; at half hull it fires this much faster
  nemesisMax: 5, nemesisChance: 0.3, nemesisBounty: 1.5, friendsMax: 12, sagaMax: 40, controlMax: 8, podsMax: 6,
  huntEvery: [600, 1100], huntRep: -25, huntFrac: 0.5, // bounty hunters come for a captain this badly thought of, sized to this share of the fleet
  controlT: [480, 900],     // how long a raiding power holds a border system it has cleared
  podLife: 100, podShare: 0.6, lootSecs: [8, 16], // jettisoned cargo: how long it drifts, the finder's share, and its worth in seconds of stage income
  bountyK: 1,               // (see ECON.bountyK) kept at 1: fights are longer but kills per hour hold
};
// A hull's flying style.
//  interceptor  boom and zoom: a firing pass under boost, peel off, extend, come round again
//  brawler      circle-strafe: burn across the target's beam, snap round and fire while drifting, working toward its stern
//  sniper       missile boats and long guns: hold the range, back off when closed on, run from anything faster inside it
//  capital      bear with the heavy guns, then swing to a broadside and hold the range with turrets
//  gunner       (traders, and the old way) nose on, close to half gun range, sit and shoot
// Asteroid fields (sim.js, "asteroid fields"): rocks in the plane the ships fly in, in some systems. A rock stops shots and beams, ships steer
// and slide round it (touching one does no damage), and a ship with its shield down puts one between itself and the guns.
export const ROCKS = {
  share: 0.45,                 // of systems have a field (never the galaxy's start system)
  r: [62, 135],                // a rock's radius, world units
  belt: { share: 0.6, n: [16, 26], width: 360, orbit: [1100, 2800] },          // a ring of rocks between two worlds' orbits...
  clumps: { n: [2, 4], rocks: [4, 7], spread: 640, jpIn: [560, 1000], jpSide: [320, 600] }, // ...and clumps beside the way in from the jump points
  clear: { planet: 170, jump: 320, sun: 420, rock: 360 },                      // room kept round worlds, jump points and the star, and between rocks (any hull but a titan fits through: no walls, no pockets)
  look: 1.1,                   // seconds ahead a ship looks along its track for a rock
  push: 1.5,                   // of its drive, sideways, to clear one it sees
  skin: 12,                    // how far off the surface a hull is held
  maxLen: 400,                 // a hull longer than this (a titan) shoulders through
  cover: { near: 750, hull: 0.62, hold: [3.5, 6], cd: 14, behind: 50, maxLen: 200, captainNear: 1000 }, // who hides, how near a rock must be, for how long, how often
};
export const ARCH = {
  wren: 'interceptor', kestrel: 'interceptor', mule: 'gunner', falcon: 'brawler', sentinel: 'sniper', bulwark: 'capital', aegis: 'capital', leviathan: 'capital',
  skiff: 'interceptor', marauder: 'brawler', corsair: 'brawler', reaver: 'sniper', warlord: 'capital',
  cutter: 'interceptor', warden: 'brawler', frigate: 'sniper', wasp: 'interceptor', dreadnought: 'capital', raider: 'brawler',
  hauler: 'gunner', freighter: 'gunner', liner: 'gunner', courier: 'interceptor',
  p_gnat: 'interceptor', p_dart: 'interceptor', p_gunboat: 'brawler', p_boarder: 'brawler', p_missileboat: 'sniper', p_minelayer: 'sniper', p_bomber: 'interceptor', p_jammer: 'sniper', p_carrier: 'sniper', p_hauler: 'gunner',
  p_cruiser: 'capital', p_tyrant: 'capital', p_rhask: 'interceptor', p_tolm: 'brawler', p_sirren: 'interceptor', p_oolan: 'brawler',
  fed_bastion: 'capital', aur_lancer: 'interceptor', aur_falconer: 'sniper', reb_basker: 'interceptor', reb_stillwater: 'brawler', reb_coldstone: 'sniper', reb_sunwarden: 'capital',
  kes_worker: 'interceptor', kes_soldier: 'brawler', kes_warden: 'sniper', kes_queenguard: 'capital', ool_drifter: 'brawler', ool_lantern: 'brawler', ool_manowar: 'capital', ool_siphon: 'capital',
  rha_runner: 'interceptor', rha_stalker: 'interceptor', rha_rendfang: 'brawler', rha_alpha: 'capital', tol_scuttler: 'brawler', tol_pincer: 'brawler', tol_hammershell: 'brawler', tol_reefholder: 'capital',
  titan_fed: 'capital', titan_aur: 'capital', titan_reb: 'capital', titan_kes: 'capital', titan_ool: 'capital', titan_rha: 'capital', titan_tol: 'capital',
};
// A government's doctrine: the middle of its pilots (each is drawn within a quarter either side),
// how far a fight must turn against a squadron before it breaks (breakK: its strength against the
// enemy's, as a share of what it was when the fight began), and who it shoots first.
export const DOCTRINE = {
  fed:  { agg: 0.5,  disc: 0.85, greed: 0.1,  cow: 0.2,  skill: 0.7,  breakK: 0.35, pick: 'threat' },   // formations, target calls, backup
  reb:  { agg: 0.75, disc: 0.45, greed: 0.3,  cow: 0.3,  skill: 0.5,  breakK: 0.4,  pick: 'nearest' },  // a scrappy swarm, every pilot for himself
  aur:  { agg: 0.8,  disc: 0.7,  greed: 0.05, cow: 0.05, skill: 0.85, breakK: 0.2,  pick: 'flagship' }, // duellists: the biggest ship there is theirs
  pir:  { agg: 0.6,  disc: 0.3,  greed: 0.8,  cow: 0.4,  skill: 0.5,  breakK: 0.5,  pick: 'weakest' },  // gang up on the weak, run from the strong
  none: { agg: 0.5,  disc: 0.5,  greed: 0.4,  cow: 0.35, skill: 0.55, breakK: 0.4,  pick: 'nearest' },
  kes:  { agg: 0.5,  disc: 0.95, greed: 0.05, cow: 0.1,  skill: 0.7,  breakK: 0.15, pick: 'threat' },   // a wing turns as one, and does not drop a trail
  ool:  { agg: 0.25, disc: 0.5,  greed: 0.1,  cow: 0.45, skill: 0.6,  breakK: 0.5,  pick: 'nearest' },  // drifts, shocks what crowds it, never chases
  rha:  { agg: 0.9,  disc: 0.75, greed: 0.2,  cow: 0.1,  skill: 0.75, breakK: 0.25, pick: 'weakest' },  // the pack: all on one ship, and after anything that runs
  tol:  { agg: 0.55, disc: 0.5,  greed: 0.6,  cow: 0.3,  skill: 0.55, breakK: 0.45, pick: 'weakest' },  // sizes a fight up first; goes for the wounded
  player: { agg: 0.6, disc: 0.8, greed: 0.2,  cow: 0.2,  skill: 0.7,  breakK: 0.3,  pick: 'threat' },
};
// round fourteen: the epithets a posted warrant can carry; warrantName (sim.js) uses each once a galaxy before any comes round again
export const WARRANT_EPITHETS = ['the Cutthroat', 'the Red', 'Blackhand', 'the Mad', 'Ironjaw', 'the Knife', 'Saltmouth', 'the Gaunt', 'Two-Tongues', 'the Drowned', 'Hookhand', 'the Tinker', 'Ashface', 'the Smiler', 'Grinder', 'the Widow', 'Coalback', 'the Owl', 'Scrapper', 'the Quiet', 'Bonesaw', 'the Fox', 'Ratcatcher', 'the Pilgrim', 'Brasscheek', 'the Moth', 'Splitlip', 'the Hammer', 'Lantern', 'the Crow'];
export const EPITHETS = ['the Steady', 'Longshot', 'the Hound', 'Ironside', 'Quickhand', 'the Lucky', 'Hardcase', 'the Patient'];
export const NEMESIS_NAMES = ['One-Eye', 'the Jackal', 'Redwake', 'the Leech', 'Gravel', 'the Widowmaker', 'Coldhand', 'the Rook'];

export const EVENTS = {
  famine:   { name: 'Famine',          desc: 'Food and water fetch far more', mult: { food: 1.8, water: 1.7, med: 1.2 } },
  boom:     { name: 'Building boom',   desc: 'Industry is buying everything', mult: { indust: 1.5, metal: 1.5, equip: 1.45, elec: 1.3 } },
  festival: { name: 'Festival',        desc: 'Luxuries sell at a premium',     mult: { lux: 1.6, food: 1.25, water: 1.2 } },
  outbreak: { name: 'Outbreak',        desc: 'Medical supplies are short',     mult: { med: 2.0 } },
  glut:     { name: 'Bumper harvest',  desc: 'Food is going cheap',            mult: { food: 0.5, water: 0.7 } },
  shortage: { name: 'Fuel shortage',   desc: 'Reactor fuel is rationed',       mult: { fuelc: 1.9, elec: 1.2 } },
  blockade: { name: 'Pirate blockade', desc: 'Raiders ring the port: everything is dear, and so is the bounty on them', mult: { '*': 1.3 }, danger: 0.25, bounty: 1.25 },
};
// What makes one galaxy unlike the last. `S.gal.traits` holds the two (or none) in force.
export const TRAITS = {
  settled: { name: 'Settled space',   desc: 'Old lanes, steady patrols. The galaxy every captain learns in.' },
  war:     { name: 'Open war',        desc: 'The Federation and the Free Colonies are at war: battles on every border, convoys pay half again, arms and reactor fuel sell high at their ports, and every yard charges a war levy on hulls and refits.' },
  nebula:  { name: 'Dense nebulae',   desc: 'A third of the systems lie in nebula. Pirates wait unseen and strike from close in; survey data from the murk is worth a fifth more.' },
  plague:  { name: 'The grey fever',  desc: 'Plague worlds are quarantined (a fee to land) and medicine sells high everywhere; passengers pay well to get out, and short-handed yards charge more for hulls and refits.' },
  sparse:  { name: 'Thin lanes',      desc: 'The stars are far apart: every jump burns more fuel and takes longer, haulage pays for the distance, and fewer pirates make the crossing.' },
  lawless: { name: 'Pirate kingdoms', desc: 'More havens, fewer patrols. Tribute demands are common and every bounty is richer.' },
};
export const GALAXY_TRAITS = [['settled'], ['war', 'nebula'], ['plague', 'sparse'], ['lawless', 'nebula']];

// ---- stories -------------------------------------------------------------------------------------
// One arc per galaxy (they cycle). Every arc keeps the same shape, because the two boss fights are
// what pace the Rift: an errand, a tier-3 boss, an errand, a tier-5 boss.
// kind: cargo | pass | rescue | convoy | bounty.  rush: a bonus for speed.  hull: the boss's ship.
export const STORIES = [
  { name: 'The Warlord\'s Hand', acts: [
    { title: 'A Quiet Package', blurb: 'A sealed crate for a Federation intelligence officer. Do not open it.', kind: 'cargo' },
    { title: 'The Man Who Knew', blurb: 'Captain Harlan Voss sold the Federation\'s patrol routes to the pirates. Bring him to justice.', kind: 'bounty', boss: 'Captain Harlan Voss' },
    { title: 'Ghost Signal', blurb: 'A defector from the Rim carries the location of the pirate throne-world. Get them there alive.', kind: 'pass' },
    { title: 'The Warlord\'s Hand', blurb: 'Kael Vask rules the Rim from a dreadnought. End him, and the way beyond the Rift opens.', kind: 'bounty', boss: 'Warlord Kael Vask' },
  ] },
  { name: 'The Long Armistice', acts: [
    { title: 'Sealed Orders', blurb: 'A ceasefire offer, in a pouch that must reach the other side before the next offensive. Speed pays.', kind: 'cargo', rush: true },
    { title: 'The Envoy\'s Shadow', blurb: 'A privateer called Dace Orrin has been paid to see that the envoy never arrives. Find him first.', kind: 'bounty', boss: 'Dace Orrin', hull: 'raider' },
    { title: 'The Missing Envoy', blurb: 'The envoy\'s liner went dark inside a nebula. Find the wreck, take off the survivors, bring them home.', kind: 'rescue' },
    { title: 'The Admiral Without a Flag', blurb: 'Admiral Sera Quill wants the war to go on, and has taken a frigate squadron to make sure of it. Stop her, and the way beyond the Rift opens.', kind: 'bounty', boss: 'Admiral Sera Quill', hull: 'frigate' },
  ] },
  { name: 'The Quiet Fever', acts: [
    { title: 'Patient Zero', blurb: 'Dr. Imre Solenne thinks the fever was made, not born. Carry her to the first world it took.', kind: 'pass' },
    { title: 'The Fever Ship', blurb: 'A raider called Mother Ash has been selling false cures from a stolen hospital ship. End the trade.', kind: 'bounty', boss: 'Mother Ash', hull: 'raider' },
    { title: 'The Cure Fleet', blurb: 'Two freighters of real serum, and every pirate between here and the plague worlds knows what it is worth. Bring them through.', kind: 'convoy' },
    { title: 'The Quarantine Breaker', blurb: 'The fever was a weapon, and its maker sits in an Aurelian dreadnought waiting for the price to rise. End it, and the way beyond the Rift opens.', kind: 'bounty', boss: 'Archon Veyl', hull: 'dreadnought' },
  ] },
];

// ---- faction mission strings ---------------------------------------------------------------------
// Four linked jobs per government, offered at its bars once your standing reaches WORLD.stringRep.
// Step three is a choice: two jobs on the board, take one. Branch `a` is what the captain picks when
// left alone; `b` is the riskier or less loyal road, pays WORLD.branchBonus, and changes who likes you.
// kind as in STORIES; `foe` makes the bounty a named warship of another government.
export const STRINGS = {
  fed: { name: 'The Meridian Line', perk: 'Letter of Marque', steps: [
    [{ title: 'Customs Run', blurb: 'Tax ledgers for the sector office. Dull, and the Federation remembers who does dull work.', kind: 'cargo' }],
    [{ title: 'Clear the Lane', blurb: 'A raider has been taking convoys on the border run. The Navy is stretched; you are not.', kind: 'bounty' }],
    [{ id: 'a', title: 'The Defector (deliver her)', blurb: 'A Colonial officer wants to come over. Carry her to Naval Intelligence.', kind: 'pass' },
     { id: 'b', title: 'The Defector (let her run)', blurb: 'She has changed her mind and wants to go home. The Colonies would be grateful; the Federation would not.', kind: 'pass', rep: { reb: 10, fed: -6 }, to: 'reb' }],
    [{ need: 'a', title: 'The Line Holds', blurb: 'Her charts show where the raiders winter. Lead the strike on their flagship.', kind: 'bounty', up: 1 },
     { need: 'b', title: 'A Quiet Word', blurb: 'The Federation needs someone both sides will talk to. Bring the relief convoy across the border.', kind: 'convoy' }],
  ] },
  reb: { name: 'Free Stars', perk: 'Free Trader\'s Charter', steps: [
    [{ title: 'Seed Stock', blurb: 'Hydroponic seed for an outer colony that missed two harvests. It cannot wait.', kind: 'cargo', rush: true }],
    [{ title: 'Lost Shepherd', blurb: 'A colony transport stopped answering. Find her and bring the settlers in.', kind: 'rescue' }],
    [{ id: 'a', title: 'Militia Work', blurb: 'A pirate crew has been taxing the outer farms. The militia will pay to see them gone.', kind: 'bounty' },
     { id: 'b', title: 'Guns for the Farms', blurb: 'The farms would rather defend themselves. A hold of rifles, past Federation customs.', kind: 'cargo', contraband: 'arms', rep: { fed: -5, pir: 2 } }],
    [{ need: 'a', title: 'The Open Road', blurb: 'With the raiders gone, the first harvest convoy in years can sail. See it home.', kind: 'convoy' },
     { need: 'b', title: 'The Armed Road', blurb: 'An Aurelian wasp has been shadowing the armed farms. Persuade it to stop.', kind: 'bounty', foe: 'aur', rep: { aur: -6 } }],
  ] },
  aur: { name: 'The Gilded Court', perk: 'Imperial Writ', steps: [
    [{ title: 'An Audience', blurb: 'The Court does not hire strangers. Carry a minor courtier, and be judged.', kind: 'pass' }],
    [{ title: 'Tithe Ship', blurb: 'The tithe for the border temples, to be delivered whole and on the day.', kind: 'cargo', rush: true }],
    [{ id: 'a', title: 'The Heretic (for the Court)', blurb: 'A relic-thief preaches on the Rim. The Court wants him silenced.', kind: 'bounty' },
     { id: 'b', title: 'The Heretic (for a price)', blurb: 'The thief offers a share to carry his relics out instead. Collectors in the Federation pay very well.', kind: 'cargo', contraband: 'relics', rep: { aur: -8, fed: 3 }, to: 'fed' }],
    [{ need: 'a', title: 'Sword of the Court', blurb: 'A Federation frigate has crossed the line once too often. The Court asks; it does not ask twice.', kind: 'bounty', foe: 'fed', rep: { fed: -6 }, up: 1 },
     { need: 'b', title: 'The Last Reliquary', blurb: 'The thief was taken; his crew were not. Pull them off their dying ship before the Court finds it.', kind: 'rescue' }],
  ] },
};
// PLACEHOLDER TEXT (ph: true on the string): plain titles and blurbs until the writer's scenes exist. The writer fills lore STRING_TEXT[gov] (keys below) and may
// replace these rows whole through lore STRINGS_EXTRA[gov] / STRING_ALT_EXTRA[gov] (the sim swaps a `ph` string for the writer's).
// Text keys, per nation g in kes | ool | rha | tol: string.<g>.name, string.<g>.perk, string.<g>.contact, string.<g>.intro, string.<g>.finale,
// string.<g>.<step 0..3>.<x | a | b>.<telling 0 | 1>.{title, offer, accept, decline, done}, string.<g>.dilemma.<telling>.{text, a, b}.
Object.assign(STRINGS, {
  kes: { name: 'The Concord Roster', perk: 'Roster Seal', ph: true, steps: [
    [{ title: 'A Sealed Tally', blurb: 'Twelve crates of census tallies for a hive registry. Counted on loading, and counted again on arrival.', kind: 'cargo' }],
    [{ title: 'The Unlisted', blurb: 'A raider has been taking Concord couriers off the roster one at a time. The wing would like the count corrected.', kind: 'bounty' }],
    [{ id: 'a', title: 'The Audit (deliver the auditor)', blurb: 'An auditor is going out to a border hive to read its books. Carry her there.', kind: 'pass' },
     { id: 'b', title: 'The Audit (lose the ledger)', blurb: 'The hive\'s factor would pay well for the auditor\'s second ledger to reach a Federation market instead of the registry.', kind: 'cargo', rep: { kes: -8, fed: 3 }, to: 'fed' }],
    [{ need: 'a', title: 'In Formation', blurb: 'The audit found the shortfall: a supply wing that never arrived. Bring the replacement convoy in, in order.', kind: 'convoy' },
     { need: 'b', title: 'Off the Roster', blurb: 'The factor\'s crew have been struck from every roll and left adrift. Reach them before the Concord\'s wing does.', kind: 'rescue' }],
  ] },
  ool: { name: 'The Long Tide', perk: 'Guild Underwriting', ph: true, steps: [
    [{ title: 'A Slow Contract', blurb: 'A broker is travelling to finish a contract begun last season. There is no hurry, and no leaving early.', kind: 'pass' }],
    [{ title: 'Brine and Glass', blurb: 'Helmet glass and brine for a guild-hall out on the lanes. It need not be fast. It must not be cracked.', kind: 'cargo' }],
    [{ id: 'a', title: 'Dead in Space (bring them in)', blurb: 'A guild barge shocked a merchant by reflex and drifted on. The guild is sorry, and will pay to have her crew brought in.', kind: 'rescue' },
     { id: 'b', title: 'Dead in Space (the cargo first)', blurb: 'The merchant\'s hold is insured for more than her crew. A quieter broker would rather the hold came in.', kind: 'cargo', rep: { ool: -6, pir: 2 } }],
    [{ need: 'a', title: 'The Underwriter', blurb: 'The guild will underwrite the lane again if one convoy comes through whole. See that it does.', kind: 'convoy' },
     { need: 'b', title: 'A Claim Disputed', blurb: 'The salvors who reached the wreck second want the hold back, and have sent a claw to say so. Discourage it.', kind: 'bounty', foe: 'tol', rep: { tol: -6 } }],
  ] },
  rha: { name: 'The Long Hunt', perk: 'Pack Mark', ph: true, steps: [
    [{ title: 'First Blood', blurb: 'The pack does not hire a captain it has not seen hunt. There is a raider on the range. Bring proof.', kind: 'bounty' }],
    [{ title: 'Meat for the Nest', blurb: 'Fresh kill for a nest with hatchlings in it. It spoils.', kind: 'cargo', rush: true }],
    [{ id: 'a', title: 'The One Who Ran (run it down)', blurb: 'A pack-mate ran from a fight and took the pack\'s ship with him. The pack wants it settled.', kind: 'bounty' },
     { id: 'b', title: 'The One Who Ran (carry him out)', blurb: 'He would rather live among the Colonies than die on the range. The pack will know who carried him.', kind: 'pass', rep: { rha: -8, reb: 5 }, to: 'reb' }],
    [{ need: 'a', title: 'The Great Hunt', blurb: 'A warlord has been testing the range\'s fences. The pack hunts it, and asks you to run with them.', kind: 'bounty', up: 1 },
     { need: 'b', title: 'Nest-kin', blurb: 'His clutch were left behind when he ran, and the pack has turned them out. Find their boat.', kind: 'rescue' }],
  ] },
  tol: { name: 'The Bigger Shell', perk: 'Yard Claim', ph: true, steps: [
    [{ title: 'Plate', blurb: 'Hull plate cut from a wreck, for a yard that pays by the ton and weighs it twice.', kind: 'cargo' }],
    [{ title: 'First Claw', blurb: 'A salvage boat is overdue at a wreck. Find her before somebody else claims both.', kind: 'rescue' }],
    [{ id: 'a', title: 'The Claim (hold it)', blurb: 'A rival crew is working a wreck the Holds claimed first. Remove them from it.', kind: 'bounty' },
     { id: 'b', title: 'The Claim (sell it)', blurb: 'The wreck\'s best fittings would fetch more in a Federation market than the yard will pay.', kind: 'cargo', rep: { tol: -7, fed: 3 }, to: 'fed' }],
    [{ need: 'a', title: 'The Queue Moves Up', blurb: 'The Holds\' eldest is moving into a new hull, and every shell behind her moves up one. See the queue across.', kind: 'convoy' },
     { need: 'b', title: 'Soft Season', blurb: 'A captain you cheated is about to moult and cannot fight. She asks passage to a hole she can defend, and will forget the rest.', kind: 'pass' }],
  ] },
});
export const RIVAL_NAMES = ['Ilse Varga', 'Tomas Reyk', 'Oona Calder', 'Bram Sethi', 'Mirel Dance', 'Jaro Finch', 'Sabine Oko', 'Corin Hale'];

// A second telling of every string job, same shape (step, option): which telling a galaxy gets,
// the order of the first two jobs, and which rival power a branch turns on are drawn from its seed.
export const STRING_ALT = {
  fed: [
    [{ title: 'Census Rolls', blurb: 'Ten years of colony returns, on paper, for an archive that still insists on paper.' }],
    [{ title: 'The Toll-taker', blurb: 'Someone is charging merchants for the use of a Federation lane. The Navy would like the practice ended.' }],
    [{ title: 'The Cipher Clerk (deliver him)', blurb: 'A clerk who knows the other side\'s codes wants asylum. Bring him in.' },
     { title: 'The Cipher Clerk (send him back)', blurb: 'He was planted, and knows you know. His own people would pay to have him home before the Federation works it out.' }],
    [{ title: 'Broken Code', blurb: 'The codes gave up a raider flotilla\'s rendezvous. Be there first.' },
     { title: 'Back Channel', blurb: 'Both sides now owe you a favour. One of them wants a convoy walked across the line.' }],
  ],
  reb: [
    [{ title: 'Pump Parts', blurb: 'An aquifer pump has failed on a dry world. The replacement is in your hold; the reservoir is not waiting.' }],
    [{ title: 'Overdue', blurb: 'A settler ship is three weeks late and nobody official is looking. Look.' }],
    [{ title: 'The Tax Farmer', blurb: 'A pirate has been collecting the outer colonies\' taxes for himself. The militia has a counter-offer.' },
     { title: 'Powder and Shot', blurb: 'The colonies would rather be armed than protected. The cargo is illegal on every lane between here and there.' }],
    [{ title: 'Market Day', blurb: 'For the first time in years the outer worlds have something to sell. See their freighters in.' },
     { title: 'The Watcher', blurb: 'A warship has taken to counting the colonies\' new guns. Make the count difficult.' }],
  ],
  aur: [
    [{ title: 'The Petitioner', blurb: 'A provincial governor travels to Court to beg. Carry him, and say nothing of what you hear.' }],
    [{ title: 'Festival Wine', blurb: 'The Court\'s own vintage, for a temple feast that will not be held twice.' }],
    [{ title: 'The Forger (for the Court)', blurb: 'False relics are being sold as true. The Court wants the forger\'s ship, not his apology.' },
     { title: 'The Forger (for a share)', blurb: 'His fakes are good and his last crate is real. Collectors abroad cannot tell and will not ask.' }],
    [{ title: 'The Court\'s Displeasure', blurb: 'A foreign warship has been seen where the Court says no foreign warship may be. Correct the chart.' },
     { title: 'Sanctuary', blurb: 'The forger\'s apprentices are adrift and the Court is hunting them. Reach them first.' }],
  ],
};

// ---- species: who crews a ship (e.species, seeded per ship; fleet records and speakers carry it). The mix by flag, and how often a pack member
// takes its leader's species. SPECIES_DOCTRINE is how each people flies (round eight: read by "round eight" in src/sim.js; DESIGN.md "Round eight" says what each number does).
// hp / dmg / speed re-cut an armed ship of that people without changing its paper strength much; toll scales how readily its pirates ask for one; `echo` and `note` are for people.
export const SPECIES = ['human', 'insect', 'jelly', 'lizard', 'raptor', 'avian', 'crust'];
export const SPECIES_PACK = 0.7;
export const SPECIES_MIX = {
  // by nation: its own people, and a minority of others (the Colonies keep a fifth of humans: Harrow, Hobbs and Fallow are Colonial; Kessin clerk the Federation)
  fed: { human: 0.72, insect: 0.14, lizard: 0.05, avian: 0.05, crust: 0.04 }, reb: { lizard: 0.66, human: 0.2, raptor: 0.1, crust: 0.04 }, aur: { avian: 0.8, human: 0.12, insect: 0.08 },
  kes: { insect: 0.84, human: 0.1, avian: 0.06 }, ool: { jelly: 0.8, human: 0.08, lizard: 0.06, crust: 0.06 }, rha: { raptor: 0.8, lizard: 0.12, human: 0.08 }, tol: { crust: 0.8, human: 0.1, jelly: 0.05, lizard: 0.05 },
  none: { human: 0.22, jelly: 0.2, lizard: 0.18, crust: 0.12, insect: 0.1, avian: 0.1, raptor: 0.08 },
  // outlaws of every people. (Raptors were 0.3 and crabs 0.3: a raptor crew is three to six hulls, so two ships in five in the sky were Rhask. At 0.2 it is about one in three.)
  pir: { raptor: 0.2, crust: 0.24, human: 0.2, lizard: 0.12, insect: 0.09, avian: 0.08, jelly: 0.07 },
  trader: { human: 0.35, jelly: 0.2, lizard: 0.15, insect: 0.1, avian: 0.1, crust: 0.1 }, escort: { human: 0.4, lizard: 0.2, insect: 0.15, avian: 0.1, raptor: 0.1, crust: 0.05 },
};
// A merchant in a nation's space is one of that nation's mix this often; otherwise the galaxy-wide `trader` mix.
export const SPECIES_LOCAL = 0.65;
export const SPECIES_DOCTRINE = {
  // greed: buyoff = chance a losing fight brings an offer (price in seconds of stage income): pay to be let go, to turn a wingman, or to have the captain sold out; betray = a paid crew attacks anyway;
  // quitT / quitHp: a fight still not paying after quitT s (the quarry above quitHp) is left; raise = a hired human escort's price (days of fee) before a dangerous fight, desert = chance he goes if refused; bribe scales WORLD.bribeLuck
  human: { fights: "They ask for a toll or a ransom first, go for the richest ship, and leave a fight that stops paying. Pay them or hurt them early: either way they go home.", echo: 'greed', greed: 0.8, toll: 2.2, buyoff: 0.5, price: [14, 30], betray: 0.15, quitT: 22, quitHp: 0.65, raise: 3, raiseFee: 1.15, desert: 0.5, bribe: 1.3, note: 'a toll or a ransom before a fight; names a price for anything; breaks off when it stops paying; chases the richest ship; betrays' },
  // always a pack (pack = size, sized as ONE crew: each ship is the crew's strength over leadK + split x the others); scout = share of serious packs that send a scout first, the pack following in scoutT s; breakaway = harder to break from
  raptor: { fights: "Never one ship: a pack of three to six that flanks wide, puts all its guns on one target and runs down anything that flees. Hold your course and kill the lead first.", echo: 'the pack', greed: 0.2, toll: 0.3, pack: [3, 6], split: 0.85, leadK: 1.25, scout: 0.4, scoutT: [25, 55], breakaway: 0.15, hp: 0.9, dmg: 1.05, speed: 1.08, note: 'always a pack with a lead, sized as ONE serious or deadly crew; flank, focus fire, run down what flees' },
  // moult = share of crews that avoid every fight (and take `soft` times the damage); stripT s alongside a hulk to strip it, worth `salvage` s of stage income; a beaten flagship loses a bay fitting and `plate` of her hull instead of cargo
  crust: { fights: "Slow and armoured, they close on wrecks and wounded ships and cut the fittings off them. Stay fast and fight from range; they back down from a clearly bigger hull.", echo: 'salvage', greed: 0.3, toll: 0.6, moult: 0.15, soft: 1.5, hulk: 0.7, hp: 1.2, dmg: 0.72, speed: 0.85, stripT: 4, salvage: 6, plate: 0.15, plateMax: 0.3, note: 'converge on wrecks and battles; strip the disabled (bays and plate off a beaten flagship); slow, armoured, close range; a moulting crew avoids every fight' },
  // towSpeed = share of speed with a hulk in tow; nestR = how far from the star a nest lies; a hulk is eaten in consumeT s and leaves `hoard` s of stage income, `raid` of which a raider carries off;
  // towShip = chance a flagship they beat is towed; escape = chance a second she breaks free, more per escort alive (escapeEscort) or with a patrol near (escapeLaw); grudge = chance one we hurt comes back as a nemesis
  avian: { fights: "The flock mobs the biggest ship, disables it and tows the hulk to a nest. Keep escorts close: a tow can be cut, and killing the tug frees the ship.", echo: 'the nest', greed: 0.2, toll: 0.4, dmg: 0.9, towSpeed: 0.5, towShip: 0.6, escape: 0.04, escapeEscort: 0.03, escapeLaw: 0.05, nestR: [2300, 2900], consumeT: 300, hoard: 8, raid: 0.8, grudge: 0.85, note: 'mob the biggest ship; disable, do not destroy; tow the hulk to sys.nest; a towed ship can be rescued; grudges' },
  // a hive comes at `start` of its strength and launches a wave of waveN drones every waveT s of fighting, `waves` times, each worth wavePower of it; nobody breaks while the lead lives
  insect: { fights: "A lead ship behind a screen of small fighters that never breaks, with more arriving the longer it lasts. Flak or an EMP clears the screen; the wing breaks only when the lead dies.", echo: 'the hive', greed: 0.05, toll: 0.3, bribe: 0.6, start: 0.8, squad: 3, waveT: 22, waves: 3, waveN: 3, wavePower: 0.07, note: 'formations that never break; more arrive the longer it lasts; screens die for the lead; no morale short of the lead' },
  // lurk = share that lie cold on our lane for up to lurkT s; first = damage for firstT s after springing; cold..hot = speed, turn and rate of fire from the rim to the star; tail = how often dropping cargo at tailAt hull gets it away clean
  lizard: { fights: "They lie cold on your lane and open with one hard pass, quick near the star and sluggish at the rim, and drop their cargo to get away. Take the first pass on full shields and fight them far from the star.", echo: 'stillness', greed: 0.3, toll: 0.8, lurk: 0.7, lurkT: [40, 75], lurkK: 2.5, first: 1.6, firstT: 4, dmg: 0.88, cold: 0.82, hot: 1.16, tail: 0.75, tailAt: 0.35, tailPod: 0.35, note: 'ambush from a long lurk, hard first pass; sluggish far from the star, fierce near it; drops the tail (cargo) to escape' },
  // ring = reflex range beyond the hull, arc = reach of an aimed discharge; a shock lasts t s (longest at contact), cd apart, chains `chain` times to ships within chainR; after `stings` a crew leaves its quarry dead in space for `dead` s and drifts off,
  // and the next crew along is one of `next`; bare = damage to a jelly hull with its field (shield) down
  jelly: { fights: "Their arcs knock out engines, guns or shields, worst at close range, and jump to ships nearby; then they drift off. Fight from range and spread out: with its field down an Oolan hull is fragile.", echo: 'the sting', greed: 0.1, toll: 0.3, ring: 110, arc: 420, t: [1.5, 3.5], cd: 7, chain: 2, chainR: 320, stings: 3, dead: 8, hp: 0.75, shield: 1.5, dmg: 0.5, bare: 1.5, next: { crust: 0.6, avian: 0.4 }, note: 'electrical: arcs and a contact ring knock out engines, guns or shields (ionT / ionSys, why shock), chaining to ships nearby; disable and drift off; fragile once the field is down' },
};
// How a ship gets to its top speed and its turn rate (the hull's own figures, in SHIPS, are untouched).
// Read by the flight code in src/sim.js: turnToward, moveShip, steerTo, slotCourse, stepManual. Measured by tests/flight.mjs.
export const FLIGHT = {
  spinUp: [0.10, 0.42],  // seconds from rest to the full turn rate: for a hull of lenSpan[0] or shorter, and of lenSpan[1] or longer
  lenSpan: [60, 320],
  helmSpin: 0.6, helmStop: 2, // at the manual helm the turn answers in this share of that time, and on letting go it stops this many times quicker still
  turnBrake: 0.85,       // a turn plans its stop on this share of the turn acceleration, so it arrives without overshoot
  turnSettle: 2.5,       // how hard the last few degrees are closed (the linear end of the stop curve; higher is crisper)
  aimJump: 0.12,         // rad a tick: a wanted heading that moves faster than this is a new order, not a target being tracked
  hulkSpin: 0.2,         // a dead ship's rotation dies away at this share of its turn acceleration
  thrUp: 0.16, thrDown: 0.12, // seconds for the drive to come up to full throttle, and to cut
  drag: 0.316,           // coasting loses this share of speed a second (0.9^3, as it always did); under part throttle, the part not burning
  band: 0.12,            // throttle is proportional inside this share of top speed either side of the speed wanted
  bias: 0.3,             // how firmly the nose stays on the course when the speed error is small (share of top speed)
  brakeIn: 0.08, brakeOut: 0.3, // commit to the flip-and-burn when this far over the stopping curve (share of top speed); give it up when this far under
  kp: 1.5,               // the last stretch of an approach closes at this many units a second per unit left
  alignFull: 0.35, alignNone: 0.9, // rad off the wanted heading: full throttle inside the first, none beyond the second
  slotTurn: 0.6,         // rad/s: how fast a formation swings round to its leader's new course
  slotSpeed: 40,         // a leader slower than this has no course to speak of: the formation keeps the last one
  rangeBand: 0.08,       // fights: throttle ramps over this share either side of a holding range instead of switching at it
  kiteOut: 0.85,         // a sniper backing off keeps going until this share of its holding range (it starts at 0.7)
  bossIn: 1000, bossOut: 1250, // a boss behind its escorts backs away inside the first and stops backing beyond the second
  evadeRest: 0.6,        // seconds after a jink before the next: a sidestep, then a recovery
  hold: { slide: 1.3, drift: 1.3 }, // a circling ship holds each leg of the circle this much longer (and a big one longer again: wide.hold)
};

// ---- the home starport, the hangar and the ships that work from it (round seven) ----------------
// Stored ships earn by the day (a day is 90 s): a share of what a ship of that worth is meant to earn, scaled by her
// hold (trade) or her guns (patrol), with a chance each day of trouble that grows with the danger of the space round home.
export const HOME = {
  slots: 3,                 // hangar berths before any are built
  handoverT: 12,            // seconds the ship stays at the yard after a new hull (S.handover)
  offerEvery: 50, offerT: 30, // an upgrade offer at most this often; it stands this long (S.offer.until)
  offerMax: 2,              // the same upgrade is offered when it first comes within reach and reminded of once at a dock; not again until it has gone out of reach and come back
  stockFit: ['turret_blaster_1', 'blaster'], unarmedRisk: 1.6, // a ship kept when a new hull is bought is left this basic fit if every gun went across; an unarmed ship on a trade run meets this much more trouble
  moveSecs: 500,            // moving home costs this many seconds of stage income, and ...
  moveShip: 0.04,           // ... this share of the worth of each stored ship
  sellHull: 0.7, sellFit: 0.5, // what a stored ship fetches: the same as a trade-in
  wage: 0.5,                // a stored ship flown as escort is paid this share of a hired escort's fee (her crew only)
  deliverDays: 2,           // a ship bought or taken elsewhere reaches the hangar after this many days a jump (at least one)
  run: { trade: 0.36, patrol: 0.44 }, // share of what a ship of her worth would make flying as the flagship does (the flagship's own income, scaled down the stage curve)
  risk: { trade: 0.05, patrol: 0.11 }, // chance a day of an incident, times the danger round home (0..1) plus riskBase
  worthMin: 2000, cap: 0.24, // a stored ship is reckoned at least this many credits' worth; all runs together bring at most this share of the flagship's own income
  riskBase: 0.25, reach: 3, // danger is averaged over the systems within `reach` jumps of home
  hit: [0.15, 0.55], lost: 0.08, // an incident costs this share of her hull (at nothing she is lost), and this often she is simply not heard from again
  layUp: 0.35, mend: 0.2,   // below this she lies up at home; mended by this share of hull a day (plus the yard's)
  reportDays: 10,           // a summary `fleetReport` this often
  up: {
    slots:     { name: 'Hangar berth',    desc: 'One more berth in the hangar',                                   base: 40000, growth: 2.2, max: 9 }, // (round fourteen: 9 levels, from 5: berths 6-9 cost 2.1M-22M, a late sink that pays in hangar runs)
    office:    { name: 'Fleet office',    desc: 'Room for one more escort in the fleet, per level',                  base: 250000, growth: 3, max: 3 }, // round fourteen: 250k, 750k, 2.25M (x rich)
    yard:      { name: 'Repair yard',     desc: 'Stored ships mend faster, and the flagship is repaired here in half the time, per level', base: 30000, growth: 2.5, max: 3, mend: 0.2 },
    warehouse: { name: 'Warehouse',       desc: 'Room for 120 t of cargo per level, to sell when the price is right', base: 25000, growth: 2, max: 5, tons: 120 },
    battery:   { name: 'Defence battery', desc: 'Ships based here are attacked 15% less often, per level',          base: 50000, growth: 2.5, max: 3, cut: 0.15 },
  },
};
// course changes at speed (steerTo), patrol waypoints and launches
Object.assign(FLIGHT, {
  arc: 0.6,       // rad: a ship with way on swings the velocity it wants no further than this ahead of the velocity it has, so a new course is a curve, not a stop and a turn
  arcMin: 0.35,   // below this share of top speed there is no way on worth keeping: turn and go
  wpLeg: 1800, wpGround: 2300, // a patrol's next waypoint is a leg of this length or a little more, straight on if that stays within this of the star (the patrol ground)
  wpStep: 0.35, wpSteps: 4, // ...else turned this much at a time, up to this many times, either hand, until it does
  wpTries: 6,     // off the ground (just in from a jump point): the one most nearly ahead of this many, and at least wpLeg off if any is
  lead: 0.4,      // cruising, the nose is laid off the course by at most atan(this) (22 degrees) to take out drift across it
  arcClear: 2.5,  // ...and only for a destination further off than this many turn radii (speed squared over thrust): nearer, the curve would circle it
  astern: 1.7,    // rad off the track: a put-in or a survey that lies further round than this is behind her, and is left
  quarryStop: 350, // closing on a named target the autopilot holds this far off it rather than flying through it
  // arrivals nose first: a stop is planned on a curve of `approach` of the drive's thrust, flown by the manoeuvring thrusters (up to `retro` of it, any direction)
  // with the nose within `slip` rad of the way she is moving (above slipSpeed); the speed error is closed at kv a second. A flip-and-burn only when the stop
  // needs more than flipAt times what the thrusters and the drag can do (straight out of a jump onto a near world)
  approach: 0.4, retro: 0.45, slip: 0.5, slipSpeed: 30, kv: 2, flipAt: 1.3,
  foeHold: 6,     // s: a foe the flagship is fighting is not dropped (out to 1900) for this long after a pass has carried her out of her seek range, so she comes round instead of turning for her route and back
});
FLIGHT.wide = { len: [90, 200], rate: 0.5, hold: 0.5, joust: 0.25, aim: [0.4, 1.0], loop: [0.8, 1.6], loopLen: [90, 130], loopRate: 1.1, loopThr: 0.3 }; // hulls from a dart (len[0]) to a cruiser (len[1]): the big end turns onto a manoeuvre at this share of its turn rate and holds a circle leg (1 + hold) times as long; aim: rad off the nose over which coming round onto a target eases from the full rate to that share

// ---- round thirteen: floating cargo, real plunder, the pirate path (docs/PIRACY.md) ------------------------------------
// Money here is goods at their base price (canisters, holds) or seconds of stage income (bounties on the head, contracts).
export const PIRACY = {
  // canisters: S.cans (the renderer's list), each { id, x, y, vx, vy, goods, tons, fitting, kind, born, life, until, owner, hot }
  canLife: 90, canMax: 24, canMin: 2, canDrag: 0.25, scatter: [25, 70], keep: 0.85,
  spill: 0.6,               // share of a destroyed ship's hold that survives as canisters (the rest burns)
  canFit: 0.15,             // chance a wreck with bay fittings leaves one in a canister (kind 'fitting')
  scoop: 110,               // flagship scoop reach (plus half her length)
  detour: 1400, detourBold: 2200, detourSecs: 6, // how far Teller turns aside for a canister (no live fight near; bold: even with hostiles about)
  tolmReach: 3000, pirReach: 1600, traderReach: 900, traderStop: 0.3, take: 70, // others: who comes for a canister, from how far; a merchant stops for one this often
  // what ships carry (holdOf: rolled the first time anyone asks): a share of the hull's hold
  fill: { trader: [0.45, 0.95], pirate: [0.08, 0.3], hauler: [0.4, 0.85] }, hotShare: 0.3,
  // plunder: boarding takes what is aboard; a pirate's bounty is paid at PIRACY.board of the kill bounty; empty holds pay the old cash (ECON.plunder)
  board: 1.35, fitChance: 0.3, fitMarines: 'H', // a fitting off her bays this often; Heavy and Capital mounts need a Marine detachment to cut free
  // the raid order: Teller stops merchants only under standing.raid 'traders'
  cardSecs: 120, seek: 2600, freeMin: 0.25, odds: 1.5, spareRep: 25, witness: 2800, cd: 25, sellAt: 0.8, outlawGuard: -48, fightNear: 1300,
  purse: [120, 270], purseHull: { courier: 0.6, hauler: 0.8, liner: 1.2, freighter: 1.4 }, // a merchant's strongbox, seconds of stage income: part of it buys you off, boarders take it all, a kill burns it
  yield: [0.3, 0.45, 0.15], yieldMax: 0.88, yieldShare: [0.4, 0.7], // a merchant gives up part of her hold: base + fear (notoriety x fame) + odds; the share she offers
  repRob: -6, pirRob: 4, pirKill: 4, contractRep: 5,  // standing: the victim's nation (kin share by RELATIONS.kin), and the Table's (past the tribute cap)
  bountyRob: 0.4, bountySecs: { rob: 20, attack: 10, kill: 60, plunder: 30, prize: 40 }, bountyHalf: 2400, // the bounty on your head: seconds of stage income a crime, plus a share of what was taken; half-life in seconds
  huntAt: 60, huntK: 1800, huntBig: 1, // hunters come once the head is worth huntAt seconds of income; oftener and up to (1 + huntBig) bigger toward huntK
  lawHuntAt: 90, lawHuntEvery: [240, 420], lawHuntRep: -25, // patrols that come looking for you in the nation's own space
  customs: 0.3, customsNone: 0.15, fence: [0.04, 0.08, 0.14], // stolen goods: customs take this share at a lawful port (independent: the lower); havens fence them free, and better by your title
  titleBands: [20, 40, 65], workRep: -10, contractPay: 1.6, contractN: [2, 4], // the Table's titles (NATION_TITLES.pir); raid contracts on haven boards from workRep
};
NATION_TITLES.pir = ['Owed a Share', 'Chair at the Table', 'First Cut of the Table']; // (the writer's words: every title is about the share)

// Round fourteen: time away (sim.js offlineProgress). The share of the attended rate is ECON.offline (the Night Watch node and the Drift legacy raise it).
// Each piece is paid at K x the stage rate of the ship as she is after the last piece's purchases. K is what that hull earns attended against its
// stage rate: learned per hull while the captain watches (sim.js hullK), and until then kHull (measured, ladder trader, 5 seeds x 9 h, 15-minute
// windows; it swings 0.6-3 a window, so the learned figure is a slow average).
export const AWAY = {
  piece: 300, pieces: 96,   // five-minute pieces, at most 96 (8 h)
  kHull: { wren: 1.0, kestrel: 1.0, mule: 1.0, falcon: 1.15, sentinel: 1.2, bulwark: 1.9, aegis: 1.4, leviathan: 1.1, other: 1.2 },
  learnN: 40, kMin: 0.6, kMax: 2.5, depW: 0.5, // (depW: in the hull she left in, her departure rate / stage rate counts this much beside the learned ratio) // (learnN windows of the income average, 20 s each: about thirteen minutes in the hull before her own figure counts in full)
  xp: 1,                    // rank XP away, as a share of the attended rate from income (she flies the whole time; rank is flight, not money)
  rep: 0.45,                // standing earned away, as a share of the slow attended average with each nation
};

// Round fourteen: the Far Gate pays for the run as well as its depth (sim.js legacyParts). Each term is k x (amount / unit)^pow, money in the
// galaxy's own terms (divided by rich). Credits: 10M -> 2.2, 100M -> 4.6, 300M -> 6.7, 1B -> 10 stars. Ships owned: a Leviathan alone 1.4, with an
// Aegis and a Bulwark in the hangar 1.6. Titans: 1.5, 2.1, 2.6 for one, two, three.
export const PRESTIGE = {
  creditK: 1.0, creditUnit: 1e6, creditPow: 1 / 3,
  shipK: 0.6, shipUnit: 1e6, shipPow: 1 / 3,
  titanK: 1.5, titanPow: 0.5,
};

// Round fourteen (active review ISS-03): the first real fight. Once in the first galaxy, between `from` and `to` minutes, a named crew comes for a small
// ship (`hulls`), her guns x dmgK (not eased for a small hull), never taking the hull below `floor`; she breaks off when the hull is under `leave`,
// when she is hurt (under 45%) or after 150 s. Her bounty is x bounty.
export const FIRSTBLOOD = { from: 12, to: 28, hulls: ['wren', 'kestrel', 'mule'], dmgK: 2.2, floor: 0.25, leave: 0.4, bounty: 2, range: 750, speed: 1.35, // (range: she comes out of the dark this close, ahead; speed: x her hull's, and she holds the drive like any fast crew)
  names: ['the Lamplighter', 'Black Ledger', 'the Quiet Knife', 'Ninefingers', 'the Usher'] };
// Round fourteen: Masterwork (PROGRESSION 4.4), one to a bay on a Leviathan: +k of the fitting's own figures at `price` x its price (x rich).
export const MASTER = { k: 0.25, price: 1.5, hulls: ['leviathan'], minMk: 3 }; // (minMk: on a Mk III fitting, as the old bay levels were)
