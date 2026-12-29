// Procedural galaxies. A galaxy is a seed: same seed, same stars, same names.
import { COMMODITIES, COMM, GALAXY_NAMES, SHIP_TECH, OUTFIT_TECH, OUTFIT_GOV, TRAITS, GALAXY_TRAITS, GOVS, LAW_GOVS, NATION, RELATIONS, SPECIES, STATIONS } from './data.js';

export function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const hashStr = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

const SYL_A = ['Al', 'Ar', 'Be', 'Cas', 'Cor', 'Dra', 'El', 'Fen', 'Gal', 'Hel', 'Il', 'Kor', 'Lyr', 'Mar', 'Nov', 'Or', 'Pel', 'Qua', 'Ros', 'Sol', 'Tar', 'Ul', 'Vel', 'Wyn', 'Xan', 'Yor', 'Zen', 'Ae', 'Bra', 'Cyr'];
const SYL_B = ['a', 'e', 'i', 'o', 'u', 'ar', 'en', 'is', 'on', 'ur', 'ae', 'eo'];
const SYL_C = ['ra', 'lon', 'dis', 'tis', 'mar', 'nus', 'phon', 'rax', 'sia', 'thos', 'vek', 'ara', 'ion', 'oth', 'une', 'ia', 'os', 'eth'];
export function makeName(rng) {
  return SYL_A[(rng() * SYL_A.length) | 0] + SYL_B[(rng() * SYL_B.length) | 0] + SYL_C[(rng() * SYL_C.length) | 0];
}
const ROMAN = ['', 'II', 'III', 'IV', 'V'];

export const PLANET_TYPES = ['terran', 'ocean', 'desert', 'ice', 'volcanic', 'gas', 'barren'];
const STAR_COLORS = ['#fff4d6', '#ffd9a0', '#ffb070', '#a8c8ff', '#ffe8a8', '#ff9a78', '#d6e4ff'];
const NEBULA_HUES = [212, 268, 322, 8, 168, 38, 196];

// Seven nations, one to a people. Each has a capital and a few systems round it, joined by lanes (a territory is one piece of the
// map, so a border is a lane you can point at); what nobody holds is independent, and the worst of that goes to the pirates.
// Drawn from its own generator: the stars, names and lanes of a seed are what they were before the nations.
//  - the Federation's capital is the start: a well-connected system in the inner two thirds of the map;
//  - the other six capitals are put as far from it and from each other as the lanes allow; the nearest of them to the start is
//    the Colonies' (the opening stays human and Mesket), the next the Aurelian Court's (the one yard sure to sell a Leviathan
//    is then a middling trip from home, as the tech 6 yard used to be), the rest by lot;
//  - two systems two to four jumps from the start are kept independent (a free port to trade at, the story's small world and its bar);
//  - then the nations take turns claiming the unclaimed system on their border nearest their capital, up to their size.
export const TERRITORY = { share: 0.76, fedExtra: 1, min: 3, free: 2, capPop: 0.5, topTech: 'aur' };
function hopsFrom(systems, from) { const d = new Map([[from, 0]]), q = [from]; while (q.length) { const c = q.shift(); for (const l of systems[c].links) if (!d.has(l)) { d.set(l, d.get(c) + 1); q.push(l); } } return d; }
function assignGovs(systems, index, seed, W = 1000, H = 640) {
  const r = mulberry(hashStr('nations:' + seed)), n = systems.length;
  for (const s of systems) { s.gov = 'none'; s.capital = false; }
  const mid = s => Math.hypot(s.x - W / 2, s.y - H / 2);
  const inner = systems.filter(s => s.links.length >= 2).sort((a, b) => mid(a) - mid(b)), home = inner[(r() * Math.max(1, Math.ceil(inner.length * 0.66))) | 0] || systems[0];
  const sites = [home.id], D = [hopsFrom(systems, home.id)];
  while (sites.length < LAW_GOVS.length && sites.length < n) {
    let best = null, bv = -1;
    for (const s of systems) { if (sites.includes(s.id)) continue; const v = Math.min(...D.map(d => d.get(s.id) ?? 99)) + r() * 0.9 + Math.min(s.links.length, 3) * 0.3; if (v > bv) { bv = v; best = s; } }
    sites.push(best.id); D.push(hopsFrom(systems, best.id));
  }
  const rest = sites.slice(1).sort((a, b) => D[0].get(a) - D[0].get(b) || a - b), lot = ['kes', 'ool', 'rha', 'tol'];
  for (let i = lot.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [lot[i], lot[j]] = [lot[j], lot[i]]; }
  const caps = [{ gov: 'fed', i: home.id }, ...rest.map((i, k) => ({ gov: k === 0 ? 'reb' : k === 1 ? 'aur' : lot[k - 2], i }))];
  // kept free: the systems two to four jumps out that lie farthest from every capital
  const free = systems.filter(s => !sites.includes(s.id) && D[0].get(s.id) >= 2 && D[0].get(s.id) <= 4)
    .sort((a, b) => Math.min(...D.map(d => d.get(b.id) ?? 0)) - Math.min(...D.map(d => d.get(a.id) ?? 0)) || a.id - b.id).slice(0, TERRITORY.free).map(s => s.id);
  for (const id of free) systems[id].free = true;
  const base = n * TERRITORY.share / LAW_GOVS.length, own = new Map();
  for (const c of caps) { c.want = Math.max(TERRITORY.min, Math.round(base + (c.gov === 'fed' ? TERRITORY.fedExtra : (r() - 0.5) * 1.4))); c.have = [c.i]; own.set(c.i, c.gov); systems[c.i].gov = c.gov; systems[c.i].capital = true; }
  for (let grew = true; grew;) {
    grew = false;
    for (const c of caps) {
      if (c.have.length >= c.want) continue;
      const o = systems[c.i]; let best = null, bd = Infinity;
      for (const h of c.have) for (const l of systems[h].links) { if (own.has(l) || free.includes(l)) continue; const s = systems[l], d = Math.hypot(s.x - o.x, s.y - o.y); if (d < bd) { bd = d; best = s; } }
      if (!best) continue;
      own.set(best.id, c.gov); best.gov = c.gov; c.have.push(best.id); grew = true;
    }
  }
  return caps;
}
// How the nations stand to one another in this galaxy: rel[a][b] = 'allied' | 'wary' | 'war' (symmetric). Allies by RELATIONS.allied; wars are drawn among
// nations that share a border (else any pair), weighted by temper; a galaxy with the `war` trait has more, and the Federation and the Colonies are always in it.
export function relationsFor(systems, index, seed, traitIds) {
  const r = mulberry(hashStr('relations:' + seed)), rel = {}, N = LAW_GOVS;
  for (const a of N) { rel[a] = {}; for (const b of N) if (a !== b) rel[a][b] = 'wary'; }
  const set = (a, b, v) => { rel[a][b] = v; rel[b][a] = v; };
  const war = traitIds.includes('war');
  for (const [[a, b], p] of RELATIONS.allied) if (r() < p && !(war && ((a === 'fed' && b === 'reb') || (a === 'reb' && b === 'fed')))) set(a, b, 'allied');
  const adj = new Set(); for (const s of systems) for (const l of s.links) { const a = s.gov, b = systems[l].gov; if (a !== b && N.includes(a) && N.includes(b)) adj.add(a < b ? a + ':' + b : b + ':' + a); }
  const [lo, hi] = RELATIONS.wars; let want = lo + ((r() * (hi - lo + 1)) | 0) + (war ? RELATIONS.warTrait : 0);
  if (war) { set('fed', 'reb', 'war'); want--; }
  const wt = RELATIONS.weight, pairs = [];
  for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) { const a = N[i], b = N[j], k = a < b ? a + ':' + b : b + ':' + a; if (rel[a][b] === 'wary' && wt[a] * wt[b] > 0) pairs.push({ a, b, w: wt[a] * wt[b] * (adj.has(k) ? 1 : 0.08) }); }
  while (want-- > 0 && pairs.length) {
    let x = r() * pairs.reduce((s, p) => s + p.w, 0), i = 0; while (i < pairs.length - 1 && (x -= pairs[i].w) > 0) i++;
    const p = pairs.splice(i, 1)[0]; set(p.a, p.b, 'war');
    // (an ally of one side does not go to war with it over this: nothing else follows automatically)
  }
  return rel;
}
// The nation pass: a nation's worlds look like its people's (types), are as full as its people like (pop), and buy and sell what they do (prices).
// Independent ports and havens are somebody's too: `people` says whose (every people has unaligned ports). Own generators; no draw from the galaxy's.
function nationPass(sys, index, seed) {
  for (const s of sys) {
    const r = mulberry(hashStr('n' + seed + ':' + s.id)), N = NATION[s.gov] || null;
    s.people = N ? GOVS[s.gov].people : SPECIES[(r() * SPECIES.length) | 0];
    if (!N) { for (const p of s.planets) p.people = s.people; continue; }
    const types = Object.entries(N.types), total = types.reduce((a, [, w]) => a + w, 0);
    s.planets.forEach((p, i) => {
      p.people = s.people;
      let x = r() * total, type = types[0][0]; for (const [t, w] of types) { type = t; if ((x -= w) < 0) break; }
      if (s.capital && i === 0) type = N.capType;
      if (type === 'station' && (i === 0 || !p.inhabited)) type = types.find(([t]) => t !== 'station')[0];
      if (p.type !== type) { const big = p.type === 'gas' ? 120 : 0; p.size = type === 'station' ? 90 : Math.max(120, (p.type === 'station' ? 120 + r() * 150 : p.size - big)) + (type === 'gas' ? 120 : 0); p.type = type; }
      // (seven capitals, not three: the six that are not home are half as full as a capital used to be, so the galaxy's markets are about as deep as they were)
      if (p.inhabited) p.pop = Math.max(1, Math.round(p.pop * (N.pop || 1) * (s.capital && s.gov !== 'fed' ? TERRITORY.capPop : 1)));
      for (const [c, k] of Object.entries(N.prices || {})) if (p.prices[c] != null) p.prices[c] = +Math.max(0.5, Math.min(1.75, p.prices[c] * k)).toFixed(3);
    });
  }
}

export function buildGalaxy(index, seed) {
  const rng = mulberry(seed);
  const n = Math.min(34 + index * 10, 110);
  const W = 1000, H = 640;
  const sys = [];
  const minD = Math.max(58, 100 - index * 3);
  let guard = 0;
  while (sys.length < n && guard++ < 20000) {
    // gentle spiral bias: denser toward the middle
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng());
    const x = W / 2 + Math.cos(a) * r * (W * 0.47), y = H / 2 + Math.sin(a) * r * (H * 0.46);
    if (sys.every(s => Math.hypot(s.x - x, s.y - y) > minD)) sys.push({ x, y });
  }
  const used = new Set();
  sys.forEach((s, i) => {
    s.id = i;
    let name; do { name = makeName(rng); } while (used.has(name)); used.add(name);
    s.name = name;
    s.star = STAR_COLORS[(rng() * STAR_COLORS.length) | 0];
    s.starSize = 0.8 + rng() * 0.9;
    s.hue = NEBULA_HUES[(rng() * NEBULA_HUES.length) | 0] + (rng() * 30 - 15);
    s.nebSeed = (rng() * 1e9) | 0;
    s.links = [];
    s.visited = false; s.known = false;
  });
  // links: connect each to its 2-3 nearest, then bridge any islands
  const link = (a, b) => { if (a !== b && !sys[a].links.includes(b)) { sys[a].links.push(b); sys[b].links.push(a); } };
  sys.forEach((s, i) => {
    const near = sys.map((o, j) => [Math.hypot(o.x - s.x, o.y - s.y), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]);
    const k = 2 + (rng() < 0.45 ? 1 : 0);
    for (let q = 0; q < k; q++) if (near[q][0] < 175) link(i, near[q][1]);
  });
  // connect components
  for (;;) {
    const seen = new Set([0]), q = [0];
    while (q.length) { const c = q.pop(); for (const l of sys[c].links) if (!seen.has(l)) { seen.add(l); q.push(l); } }
    if (seen.size === sys.length) break;
    let best = [Infinity, 0, 0];
    for (const a of seen) for (let b = 0; b < sys.length; b++) if (!seen.has(b)) {
      const d = Math.hypot(sys[a].x - sys[b].x, sys[a].y - sys[b].y); if (d < best[0]) best = [d, a, b];
    }
    link(best[1], best[2]);
  }
  const caps0 = assignGovs(sys, index, seed, W, H);

  // planets
  for (const s of sys) {
    const count = s.capital ? 3 + ((rng() * 2) | 0) : 1 + ((rng() * 3) | 0);
    s.planets = [];
    const core = 1 - Math.hypot(s.x - W / 2, s.y - H / 2) / (W * 0.5);
    for (let p = 0; p < count; p++) {
      const type = PLANET_TYPES[(rng() * PLANET_TYPES.length) | 0];
      const station = !s.capital && p > 0 && rng() < 0.22;
      const inhabited = s.capital && p === 0 ? true : (station ? true : (type !== 'gas' && type !== 'volcanic' ? rng() < 0.72 : rng() < 0.18));
      const tech = Math.max(1, Math.min(6, Math.round(1 + core * 2.4 + rng() * 2.2 + (s.capital ? 1.5 : 0) + (s.gov === 'none' ? -0.6 : 0.3))));
      const prices = {};
      for (const c of COMMODITIES.slice(0, 6)) {
        const r = rng();
        prices[c.id] = r < 0.28 ? 0.55 + rng() * 0.25 : r > 0.68 ? 1.25 + rng() * 0.45 : 0.9 + rng() * 0.25;
      }
      const planet = {
        id: s.id * 10 + p, sys: s.id,
        name: p === 0 ? s.name + ' Prime' : s.name + ' ' + ROMAN[Math.min(p, 4)],
        type: station ? 'station' : type,
        orbit: 700 + p * 650 + rng() * 260, ang: rng() * Math.PI * 2, size: station ? 90 : 120 + rng() * 150 + (type === 'gas' ? 120 : 0),
        seed: (rng() * 1e9) | 0, inhabited, tech, prices, phase: rng() * 6.28,
        services: inhabited ? { trade: true, outfit: true, ship: tech >= 2 && rng() < 0.8 || s.capital, bar: true } : null,
        pop: inhabited ? Math.round((2 + rng() * 40) * (s.capital ? 4 : 1)) : 0,
      };
      planet.x = Math.cos(planet.ang) * planet.orbit; planet.y = Math.sin(planet.ang) * planet.orbit;
      s.planets.push(planet);
    }
    // never leave a system with nothing to land on in the core regions
    // (a nation holds worlds people live on: every system of one has a port)
    if (!s.planets.some(p => p.inhabited) && (rng() < 0.6 || s.gov !== 'none')) { const p = s.planets[0]; p.inhabited = true; p.services = { trade: true, outfit: true, ship: false, bar: true }; p.pop = 3; }
    // danger: rises with distance from the capitals, pirates love 'none' space
    s.danger = Math.max(0, Math.min(1, (s.gov === 'none' ? 0.42 : 0.06 + ((NATION[s.gov] || {}).danger || 0)) + Math.max(0, 1 - core) * 0.3 + index * 0.05 + rng() * 0.18 - (s.capital ? 0.3 : 0)));
  }
  // guarantee a start: a capital with a shipyard
  const start = sys.find(s => s.capital && s.gov === 'fed') || sys.find(s => s.capital);
  start.danger = 0; start.visited = true; start.known = true;
  start.planets.forEach((p, i) => { if (i === 0) { p.inhabited = true; p.tech = Math.max(p.tech, 3); p.services = { trade: true, outfit: true, ship: true, bar: true }; p.type = p.type === 'gas' || p.type === 'volcanic' ? 'terran' : p.type; p.prices.food = 0.62; p.prices.indust = 0.7; } });
  for (const l of start.links) sys[l].danger = Math.min(sys[l].danger, 0.22);
  for (const l of start.links) sys[l].known = true;
  // Guaranteed shipyards, so every hull tier is sold somewhere a captain can reach: every capital has a yard of at least its nation's
  // tech (NATION[gov].yard: home 4; the Concord, the Ranges and the Holds 5; the Aurelian Court 6, the prestige hulls). Capitals are
  // common knowledge (on the chart from the start). No rng is drawn here.
  const hops = hopsFrom(sys, start.id);
  const yard = (s, tech) => {
    const p = s.planets[0];
    p.inhabited = true; p.tech = Math.max(p.tech, tech); p.pop = Math.max(p.pop, 60);
    p.services = { trade: true, outfit: true, ship: true, bar: true };
    s.danger = Math.min(s.danger, 0.2); s.known = true; s.yard = p.tech;
  };
  for (const s of sys) if (s.capital) yard(s, NATION[s.gov].yard); start.danger = 0;
  // the two systems kept free near the start have a port each (the story's small world, and a bar that flies no flag), and are never havens
  for (const s of sys) if (s.free) { s.danger = Math.min(s.danger, 0.4); if (!s.planets.some(p => p.inhabited)) { const p = s.planets[0]; p.inhabited = true; p.services = { trade: true, outfit: true, ship: false, bar: true }; p.pop = 3; if (p.type === 'gas' || p.type === 'volcanic') p.type = 'barren'; } }
  nationPass(sys, index, seed);
  // the prestige hulls and the top of the gear (tech 6: the Leviathan) are the Aurelian Court's to sell: nobody else's yard goes past tech 5
  for (const s of sys) if (s.gov !== TERRITORY.topTech) { for (const p of s.planets) if (p.tech > 5) p.tech = 5; if (s.yard > 5) s.yard = 5; }
  const traits = worldPass(sys, index, seed, start);
  return {
    traits, traitIds: traits.map(t => t.id),
    relations: relationsFor(sys, index, seed, traits.map(t => t.id)), capitals: Object.fromEntries(caps0.map(c => [c.gov, c.i])),
    index, seed, name: GALAXY_NAMES[index % GALAXY_NAMES.length] + (index >= GALAXY_NAMES.length ? ' ' + ROMAN[Math.min(4, Math.floor(index / GALAXY_NAMES.length))] : ''),
    systems: sys, start: start.id, W, H,
  };
}

// The great stations. One port in a system becomes one (a port that was already a station, else the smallest port that is not the prime world, else a new one in a
// wide orbit), so the number of ports hardly moves: every capital gets its people's (a naval yard or customs ring, an agri-hub or market wheel, a court or temple
// station, a hive, a reef, a guild exchange for the Tide, a shipyard for the Ranges); every haven a haven of hulks; the two busiest yards away from the capitals a
// commercial shipyard; the two ports that sell reactor fuel cheapest a refinery. Capital systems also get a lighthouse at each jump point (`sys.landmarks`
// [{ kind: 'relay', big, diameter, x, y, to }]: not ports, nothing docks there; the sim adds one by the Far Gate). Own generator.
const SYSTEM_R = 3400;
function makeStation(s, key, r, seed) {
  const K = STATIONS.kinds[key], N = NATION[s.gov];
  let p = s.planets.find((q, i) => i > 0 && q.inhabited && q.type === 'station') || s.planets.filter((q, i) => i > 0 && q.inhabited).sort((a, b) => a.pop - b.pop)[0];
  if (!p) {
    const i = s.planets.length, prime = s.planets.find(q => q.inhabited) || s.planets[0], prices = {};
    for (const c of COMMODITIES.slice(0, 6)) { const q = r(); prices[c.id] = q < 0.28 ? 0.55 + r() * 0.25 : q > 0.68 ? 1.25 + r() * 0.45 : 0.9 + r() * 0.25; }
    if (N) for (const [c, k] of Object.entries(N.prices || {})) if (prices[c] != null) prices[c] = +Math.max(0.5, Math.min(1.75, prices[c] * k)).toFixed(3);
    p = { id: s.id * 10 + i, sys: s.id, name: '', type: 'station', orbit: 700 + i * 650 + r() * 260, ang: r() * Math.PI * 2, size: STATIONS.size, seed: (r() * 1e9) | 0, inhabited: true, tech: prime.tech || 2, prices, phase: r() * 6.28,
      services: { trade: true, outfit: true, ship: false, bar: true }, pop: Math.max(6, Math.round((prime.pop || 10) * 0.5)), people: s.people };
    p.x = Math.cos(p.ang) * p.orbit; p.y = Math.sin(p.ang) * p.orbit; s.planets.push(p);
  }
  p.type = 'station'; p.size = STATIONS.size; p.big = key; p.diameter = K.diameter; p.bigKind = K.kind; p.name = `${s.name} ${K.label}`;
  if (K.pop) p.pop = Math.round(p.pop * K.pop);
  if (K.ship != null) p.services.ship = K.ship;
  for (const [c, k] of Object.entries(K.prices || {})) p.prices[c] = k; p.bigPrices = K.prices || null;
  return p;
}
function stationPass(sys, index, seed, start) {
  const r = mulberry(hashStr('stations:' + seed));
  for (const s of sys) {
    if (s.capital && STATIONS.capital[s.gov]) { const list = STATIONS.capital[s.gov], p = makeStation(s, list[(r() * list.length) | 0], r, seed); p.tech = Math.max(p.tech, s.planets[0].tech); }
    else if (s.haven) makeStation(s, STATIONS.haven[(r() * STATIONS.haven.length) | 0], r, seed);
    if (s.capital) s.landmarks = s.links.map(l => { const a = Math.atan2(sys[l].y - s.y, sys[l].x - s.x), side = a + Math.PI / 2; return { kind: 'relay', big: STATIONS.relay, diameter: STATIONS.kinds[STATIONS.relay].diameter, to: l, x: Math.cos(a) * SYSTEM_R * 0.9 + Math.cos(side) * 320, y: Math.sin(a) * SYSTEM_R * 0.9 + Math.sin(side) * 320 }; });
  }
  const plain = sys.filter(s => !s.capital && !s.haven && s !== start);
  plain.filter(s => s.planets.some(p => p.inhabited && p.services && p.services.ship && p.tech >= 4)).sort((a, b) => Math.max(...b.planets.map(p => p.inhabited ? p.pop : 0)) - Math.max(...a.planets.map(p => p.inhabited ? p.pop : 0)) || a.id - b.id)
    .slice(0, STATIONS.yards).forEach(s => { const p = makeStation(s, STATIONS.yard, r, seed); p.tech = Math.max(p.tech, ...s.planets.map(q => q.inhabited ? q.tech : 0)); s.shipyard = true; });
}
// The refineries: the plain systems whose ports sell reactor fuel cheapest (the fuel exporters) get one. Runs after the world pass has drawn the prices; own generator.
function refineryPass(sys, seed, start) {
  const r = mulberry(hashStr('refinery:' + seed)), cheap = s => Math.min(...s.planets.filter(p => p.inhabited).map(p => p.prices.fuelc ?? 9));
  sys.filter(s => !s.capital && !s.haven && !s.shipyard && s !== start && s.planets.some(p => p.inhabited)).sort((a, b) => cheap(a) - cheap(b) || a.id - b.id).slice(0, STATIONS.refineries).forEach(s => {
    const n = s.planets.length, prime = s.planets.find(q => q.inhabited), p = makeStation(s, STATIONS.refinery, r, seed); s.refinery = true;
    if (s.planets.length > n) { p.gov = s.gov; p.black = false; p.plague = false; for (const c of COMMODITIES.slice(6)) if (p.prices[c.id] == null) p.prices[c.id] = prime.prices[c.id]; }
    Object.assign(p.prices, p.bigPrices || {});
  });
}

// The trait ids in force in galaxy `index` (the first four are fixed; after that, two by seed).
export function traitsFor(index, seed) {
  if (index < GALAXY_TRAITS.length) return GALAXY_TRAITS[index].slice();
  const pool = ['war', 'nebula', 'plague', 'sparse', 'lawless'], r = mulberry((seed ^ 0x51ed270b) + index * 131);
  const a = pool.splice((r() * pool.length) | 0, 1)[0], b = pool[(r() * pool.length) | 0];
  return [a, b];
}
// Everything the living-galaxy pass adds to a galaxy. It draws from its own generators, never the
// galaxy's, so a seed still builds the same stars, lanes, ports and old prices as before it.
function worldPass(sys, index, seed, start) {
  const ids = traitsFor(index, seed), has = id => ids.includes(id);
  // pirate havens: the worst independent systems with a port fly the black flag
  const nHaven = Math.min(7, 2 + index + (has('lawless') ? 3 : 0));
  sys.filter(s => s.gov === 'none' && s.danger >= 0.5 && !s.yard && !s.free && s !== start && !start.links.includes(s.id) && s.planets.some(p => p.inhabited))
    .sort((a, b) => b.danger - a.danger || a.id - b.id).slice(0, nHaven).forEach(s => { s.gov = 'pir'; s.haven = true; });
  stationPass(sys, index, seed, start);
  for (const s of sys) {
    const r = mulberry(hashStr('w' + seed + ':' + s.id));
    s.border = s.gov !== 'pir' && s.gov !== 'none' ? [...new Set(s.links.map(l => sys[l].gov).filter(g => g !== s.gov && g !== 'none' && g !== 'pir'))] : [];
    s.nebula = has('nebula') && !s.capital && s !== start && r() < 0.36;
    for (const p of s.planets) {
      p.gov = s.gov;
      for (const c of COMMODITIES.slice(6)) {
        const q = r(), raw = q < 0.28 ? 0.55 + r() * 0.25 : q > 0.68 ? 1.25 + r() * 0.45 : 0.9 + r() * 0.25;
        p.prices[c.id] = +(1 + (raw - 1) * (c.spread || 1)).toFixed(3);
      }
      // a black market: every haven, a third of independent ports, the odd seedy government dock
      const b = r();
      p.black = !!p.inhabited && (s.haven || (s.gov === 'none' ? b < 0.34 : !s.capital && b < 0.1));
      p.plague = has('plague') && !!p.inhabited && !s.capital && !s.yard && r() < 0.22;
      if (s.haven) { p.prices.stims = 0.62; p.prices.arms = 0.72; }
      if (p.bigPrices) Object.assign(p.prices, p.bigPrices);
    }
  }
  refineryPass(sys, seed, start);
  return ids.map(id => ({ id, name: TRAITS[id].name, desc: TRAITS[id].desc }));
}
// Does this port's market deal in the commodity at all? Contraband moves only through black
// markets, and openly where it is legal (arms in the Empire and independent space, relics outside it).
export function trades(pl, commId) {
  const c = COMM[commId]; if (!c || !pl.inhabited) return false;
  if (!c.illegal) return true;
  if (pl.black) return true;
  return commId !== 'stims' && pl.gov !== 'pir' && !c.illegal.includes(pl.gov) && (commId === 'arms' ? pl.gov !== 'none' || pl.tech >= 3 : pl.tech >= 4);
}
export const illegalAt = (gov, commId) => { const c = COMM[commId]; return !!(c && c.illegal && c.illegal.includes(gov)); };

export function bfsPath(g, from, to, ok = () => true) {
  if (from === to) return [from];
  const prev = new Map([[from, -1]]), q = [from];
  while (q.length) {
    const c = q.shift();
    for (const l of g.systems[c].links) {
      if (prev.has(l) || !ok(l)) continue;
      prev.set(l, c);
      if (l === to) { const out = [to]; let p = c; while (p !== -1) { out.push(p); p = prev.get(p); } return out.reverse(); }
      q.push(l);
    }
  }
  return null;
}

export const planetPrice = (pl, commId, day) => {
  const c = COMM[commId];
  return Math.max(10, Math.round(c.base * (pl.prices[commId] ?? 1) * (1 + 0.14 * Math.sin(day / 11 + pl.phase + commId.length))));
};
export const stocks = (pl, tab) => tab === 'ship'
  ? Object.keys(SHIP_TECH).filter(k => SHIP_TECH[k] <= pl.tech)
  : Object.keys(OUTFIT_TECH).filter(k => OUTFIT_TECH[k] <= pl.tech && (!OUTFIT_GOV[k] || OUTFIT_GOV[k].gov === pl.gov || !!(NATION[pl.gov] && NATION[pl.gov].any)));
